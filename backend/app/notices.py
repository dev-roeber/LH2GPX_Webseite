"""Notices of the account: the same list on the website and in the apps (contract: docs/SYNC-API.md).

A key says what a notice is about and is worked out alike by server and devices, so nothing appears twice.
Read and dismissed are only ever set. "Heute vor einem Jahr" is stored a week ahead, so that a device
without network can still show it in time."""
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from pydantic import AwareDatetime, BaseModel, Field, field_validator

from .stats import recorded_years, year_rows, zone
from .yearcache import Cache, versions

KEEP = timedelta(days=90)
MOST = 500  # per account, the oldest go first
AHEAD = 7  # days
HOUR = 9  # local time at which look back and monthly report are due
LEAST = 300  # metres, as on the card of the website (Rhythm.memories)
MONTHS = ("Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober",
          "November", "Dezember")
WEEKDAYS = ("Mo", "Di", "Mi", "Do", "Fr", "Sa", "So")
YEARS_AGO = ("", "einem Jahr", "zwei Jahren", "drei Jahren", "vier Jahren", "fünf Jahren", "sechs Jahren",
             "sieben Jahren", "acht Jahren", "neun Jahren", "zehn Jahren", "elf Jahren", "zwölf Jahren")
DONE = Cache(2000)


class Notice(BaseModel):
    key: str = Field(pattern=r"^[a-z][a-z_]{0,19}:[A-Za-z0-9:._-]{1,80}$")
    title: str | None = Field(default=None, min_length=1, max_length=120)
    body: str = Field(default="", max_length=500)
    link: str | None = Field(default=None, max_length=120)
    due: AwareDatetime | None = None
    read: bool = False
    dismissed: bool = False

    @field_validator("title", "body", "link")
    @classmethod
    def printable(cls, value):
        if value and "\x00" in value:
            raise ValueError
        return value


class Notices(BaseModel):
    notices: list[Notice] = Field(default=[], max_length=50)


def distance(metres, units):
    value = metres/(1609.344 if units == "mi" else 1000)
    text = f"{value:.1f}" if value < 100 else f"{value:,.0f}".replace(",", ".")
    return (text.replace(".", ",") if value < 100 else text)+(" mi" if units == "mi" else " km")


def memory(days, on, units):
    """Notice for one day from {day: metres}, or None without a way on this date in an earlier year."""
    found = sorted((d for d, m in days.items() if m >= LEAST and d.year < on.year
                    and (d.month, d.day) == (on.month, on.day)), reverse=True)
    if not found:
        return None
    first, ago = found[0], on.year-found[0].year
    body = f"{WEEKDAYS[first.weekday()]}, {first:%d.%m.%Y}: {distance(days[first], units)} unterwegs."
    if len(found) > 1:
        body += f" Wege von diesem Tag gibt es aus {len(found)} Jahren."
    return dict(key=f"memory:{on}", title="Heute vor "+(YEARS_AGO[ago] if ago < len(YEARS_AGO) else f"{ago} Jahren"),
                body=body, link=f"day={first}", day=on)


def month(days, on, units):
    """Report of the month before `on`, due on the first."""
    last = on.replace(day=1)-timedelta(days=1)
    before = last.replace(day=1)-timedelta(days=1)

    def of(m):
        return [v for d, v in days.items() if (d.year, d.month) == (m.year, m.month) and v > 0]
    ways, old = of(last), sum(of(before))
    if not ways:
        return None
    total = sum(ways)
    body = f"{distance(total, units)} an {len(ways)} {'Tag' if len(ways) == 1 else 'Tagen'}."
    change = round(abs(total/old-1)*100) if old else 0
    if change:
        body += f" {change} % {'mehr' if total > old else 'weniger'} als im {MONTHS[before.month-1]}."
    return dict(key=f"month:{last:%Y-%m}", title=f"Dein Monatsbericht für {MONTHS[last.month-1]}", body=body,
                link=f"month={last:%Y-%m}", day=on.replace(day=1))


def today(tz):
    return datetime.now(ZoneInfo(tz)).date()


async def generate(db, uid, tz):
    """Look back for today and the next week, report of the last month. At most once an hour while old years rest."""
    row = await (await db.execute("SELECT data FROM web1.settings")).fetchone()
    prefs = row[0] if row and isinstance(row[0], dict) else {}
    units, wanted = prefs.get("units"), [prefs.get(k) is not False for k in ("notice_memory", "notice_month")]
    base, marks = await versions(db)
    on = today(tz)
    version = (base, tuple(sorted((y, v) for y, v in marks.items() if y < on.year)), on,
               datetime.now(ZoneInfo(tz)).hour, units, *wanted)
    if DONE.get((str(uid), tz), version):
        return
    out = []
    if any(wanted):
        await db.execute("SET LOCAL statement_timeout='30s'")
        days = {}
        years = await recorded_years(db, tz)
        for r in await year_rows(db, uid, years, tz, base, marks) if len(years) else []:
            days[r[0]] = days.get(r[0], 0)+float(r[1] or 0)
        if wanted[0]:
            out += [memory(days, on+timedelta(days=i), units) for i in range(AHEAD+1)]
        if wanted[1] and on.day <= AHEAD:
            out.append(month(days, on, units))
        out = [n for n in out if n]
    # Text and time still follow the data until a notice was due or seen; what no longer holds disappears.
    await db.execute("""DELETE FROM web1.notices WHERE due<now()-%s OR (dismissed_at IS NULL AND NOT key=ANY(%s) AND (
        key=ANY(%s) OR key LIKE 'month:%%' AND due>=%s))""",
        (KEEP, [n["key"] for n in out], [f"memory:{on+timedelta(days=i)}" for i in range(AHEAD+1)],
         datetime.combine(on-timedelta(days=AHEAD), time(), ZoneInfo(tz))))
    for n in out:
        await db.execute("""INSERT INTO web1.notices AS n(user_id,key,title,body,link,due) VALUES(%s,%s,%s,%s,%s,%s)
            ON CONFLICT(user_id,key) DO UPDATE SET title=excluded.title,body=excluded.body,link=excluded.link,due=excluded.due
            WHERE n.due>now() AND n.read_at IS NULL AND n.dismissed_at IS NULL""",
            (uid, n["key"], n["title"], n["body"], n["link"], datetime.combine(n["day"], time(HOUR), ZoneInfo(tz))))
    DONE.put((str(uid), tz), version, True, 1)


async def listed(db, uid, tz):
    zone(tz)
    await generate(db, uid, tz)
    rows = await (await db.execute("""SELECT key,title,body,link,created,due,read_at IS NOT NULL,dismissed_at IS NOT NULL
        FROM web1.notices ORDER BY due DESC,key LIMIT 200""")).fetchall()
    names = ("key", "title", "body", "link", "created", "due", "read", "dismissed")
    return [dict(zip(names, r, strict=True), kind=r[0].split(":")[0]) for r in rows]


async def store(db, uid, notices):
    """New notices of a device and what was read or dismissed there. Sending it again changes nothing."""
    now = datetime.now(ZoneInfo("UTC"))
    for n in notices:
        due = n.due or now
        if n.title and not now-KEEP < due < now+timedelta(days=366):
            raise HTTPException(422)
        if n.title:
            await db.execute("""INSERT INTO web1.notices(user_id,key,title,body,link,due) VALUES(%s,%s,%s,%s,%s,%s)
                ON CONFLICT DO NOTHING""", (uid, n.key, n.title, n.body, n.link, due))
        if n.read or n.dismissed:
            await db.execute("""UPDATE web1.notices SET read_at=coalesce(read_at,now()),
                dismissed_at=CASE WHEN %s THEN coalesce(dismissed_at,now()) ELSE dismissed_at END WHERE key=%s""",
                (n.dismissed, n.key))
    await db.execute("""DELETE FROM web1.notices WHERE key IN(SELECT key FROM web1.notices
        ORDER BY due DESC OFFSET %s)""", (MOST,))
