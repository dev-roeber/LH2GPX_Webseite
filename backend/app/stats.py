"""Statistics engine: per local day (tz), split like library.SPANS and the web app
(segment changes, removed private points, gaps over 5 min, jumps over 1200 km/h,
lines through privacy zones, local midnight). Numbers only, no coordinates."""
import asyncio
from datetime import datetime, timedelta
from weakref import WeakValueDictionary
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Request

from .yearcache import Cache, versions

# Rows: local day, metres, seconds, climb, points, source, track, descent. Tracks are cut at every local midnight
# anyway, so rows of single years add up to the same result as one query over all of them.
# OFFSET 0 keeps the planner from copying the distance and zone checks into every sum below (four times the work).
DAYS = """
WITH p AS (
 SELECT track_id,segment_no,seq,recorded_at,position,bridge,still,coalesce(altitude_m,estimate) alt,
  lag(recorded_at) OVER w pt,lag(seq) OVER w ps,lag(position) OVER w pp,lag(coalesce(altitude_m,estimate)) OVER w pa
 FROM web1.clean WHERE recorded_at>=make_timestamptz(%(a)s,1,1,0,0,0,%(tz)s::text)
  AND recorded_at<make_timestamptz(%(b)s,1,1,0,0,0,%(tz)s::text)
 WINDOW w AS (PARTITION BY track_id,segment_no ORDER BY seq)
), d AS (
 SELECT *,ST_Distance(pp::geography,position::geography) metres,extract(epoch FROM recorded_at-pt) secs FROM p OFFSET 0
), b AS (
 SELECT track_id,(recorded_at AT TIME ZONE %(tz)s::text)::date AS on_day,metres,still,secs,alt,pa,
  CASE WHEN pt IS NULL OR seq<>ps+1 AND ps IS DISTINCT FROM bridge OR secs<0 OR secs>300 OR metres/greatest(secs,1)>1200/3.6
  OR (recorded_at AT TIME ZONE %(tz)s::text)::date<>(pt AT TIME ZONE %(tz)s::text)::date
  OR EXISTS(SELECT FROM web1.zones z WHERE ST_DWithin(z.center,ST_MakeLine(pp,position)::geography,z.radius))
  THEN 0 ELSE 1 END ok FROM d OFFSET 0
)
SELECT on_day,sum(CASE WHEN still THEN 0 ELSE metres*ok END),sum(secs*ok),sum(CASE WHEN ok=1 AND alt>pa THEN alt-pa ELSE 0 END),count(*),
 coalesce(i.source,'tracker'),b.track_id,sum(CASE WHEN ok=1 AND alt<pa THEN pa-alt ELSE 0 END)
FROM b LEFT JOIN web1.imports i ON i.id=b.track_id
GROUP BY on_day,i.source,b.track_id ORDER BY on_day
"""

PHOTOS = """
SELECT count(*) FROM web1.photos
WHERE coalesce(taken,created)>=make_timestamptz(%(a)s,1,1,0,0,0,%(tz)s::text)
 AND coalesce(taken,created)<make_timestamptz(%(b)s,1,1,0,0,0,%(tz)s::text)
"""

# Rows: first day of the year, degree square, points. Kept per year and added up in regions().
REGIONS = """
SELECT make_date(extract(year FROM recorded_at AT TIME ZONE %(tz)s::text)::int,1,1),floor(ST_X(position)),floor(ST_Y(position)),count(*)
FROM web1.visible
WHERE recorded_at>=make_timestamptz(%(a)s,1,1,0,0,0,%(tz)s::text) AND recorded_at<make_timestamptz(%(b)s,1,1,0,0,0,%(tz)s::text)
GROUP BY 1,2,3
"""

EVENTS = """
SELECT (started AT TIME ZONE %(tz)s::text)::date,kind,coalesce(nullif(mode,''),kind),coalesce(metres,0)
FROM web1.visible_events WHERE started>=make_timestamptz(%(a)s,1,1,0,0,0,%(tz)s::text)
 AND started<make_timestamptz(%(b)s,1,1,0,0,0,%(tz)s::text)
"""

# Favourite places: visits clustered within about 120 m (DBSCAN in Web Mercator, eps 200 m at ~53° N).
# Rows: name (most frequent, may be null), lat, lon, visits, hours, first and last local day.
PLACES = """
SELECT mode() WITHIN GROUP (ORDER BY nullif(name,'')),ST_Y(ST_Centroid(ST_Collect(position))),
 ST_X(ST_Centroid(ST_Collect(position))),count(*),
 round((sum(greatest(extract(epoch FROM coalesce(ended,started)-started),0))/3600)::numeric,1)::float8,
 min((started AT TIME ZONE %(tz)s::text)::date)::text,max((started AT TIME ZONE %(tz)s::text)::date)::text
FROM (SELECT name,position,started,ended,
  ST_ClusterDBSCAN(ST_Transform(position,3857),eps:=200,minpoints:=1) OVER () cluster
 FROM web1.visible_events WHERE kind='visit' AND started>=make_timestamptz(%(a)s,1,1,0,0,0,%(tz)s::text)
  AND started<make_timestamptz(%(b)s,1,1,0,0,0,%(tz)s::text)) v
GROUP BY cluster ORDER BY count(*) DESC,5 DESC LIMIT 12
"""

OUTLIERS = """
SELECT count(*) FROM web1.points WHERE outlier AND NOT hidden
 AND recorded_at>=make_timestamptz(%(a)s,1,1,0,0,0,%(tz)s::text) AND recorded_at<make_timestamptz(%(b)s,1,1,0,0,0,%(tz)s::text)
"""

# Rows: local day, country with at least two points or a stay there. A day on both sides of a border counts for both.
# Points between two hops over 350 km/h are taken from a plane and count for no country. Places at sea or on a pier
# belong to the nearest country within about 15 km. Rounded to 0.01° first: the borders are not finer than that.
COUNTRIES = """
WITH p AS (
 SELECT recorded_at,position,ST_DistanceSphere(position,lag(position) OVER w)/greatest(extract(epoch FROM recorded_at-lag(recorded_at) OVER w),1) v
 FROM web1.clean WHERE recorded_at>=make_timestamptz(%(a)s,1,1,0,0,0,%(tz)s::text)
  AND recorded_at<make_timestamptz(%(b)s,1,1,0,0,0,%(tz)s::text)
 WINDOW w AS (PARTITION BY track_id,segment_no ORDER BY seq)
), q AS (
 SELECT *,lead(v) OVER (ORDER BY recorded_at) next_v FROM p
), cells AS MATERIALIZED (
 SELECT (recorded_at AT TIME ZONE %(tz)s::text)::date AS on_day,round(ST_X(position)::numeric,2)::float8 x,
  round(ST_Y(position)::numeric,2)::float8 y,count(*) n FROM q
 WHERE NOT coalesce(v>350/3.6 AND next_v>350/3.6,false) GROUP BY 1,2,3
 UNION ALL
 SELECT d::date,round(ST_X(position)::numeric,2)::float8,round(ST_Y(position)::numeric,2)::float8,2
 FROM web1.visible_events,LATERAL generate_series((started AT TIME ZONE %(tz)s::text)::date,
  least((coalesce(ended,started) AT TIME ZONE %(tz)s::text)::date,(started AT TIME ZONE %(tz)s::text)::date+60),interval '1 day') d
 WHERE kind='visit' AND started>=make_timestamptz(%(a)s-1,1,1,0,0,0,%(tz)s::text)
  AND started<make_timestamptz(%(b)s,1,1,0,0,0,%(tz)s::text)
), codes AS MATERIALIZED (
 SELECT x,y,(SELECT code FROM web1.countries WHERE ST_DWithin(geom,ST_Point(x,y,4326),0.15)
  ORDER BY ST_Distance(geom,ST_Point(x,y,4326)) LIMIT 1) code FROM (SELECT DISTINCT x,y FROM cells) c
)
SELECT on_day,code FROM cells JOIN codes USING(x,y)
WHERE code IS NOT NULL AND on_day>=make_date(%(a)s,1,1) AND on_day<make_date(%(b)s,1,1)
GROUP BY 1,2 HAVING sum(n)>=2 ORDER BY 1,2
"""


SEMANTIC = {"HOME": "Zuhause", "WORK": "Arbeit", "INFERRED_HOME": "Zuhause", "INFERRED_WORK": "Arbeit"}
NEAREST = """
SELECT DISTINCT ON (q.i) q.i,g.name FROM unnest(%s::float8[],%s::float8[]) WITH ORDINALITY q(lat,lon,i)
JOIN web1.geonames g ON g.name<>'' AND g.lat BETWEEN q.lat-0.0015 AND q.lat+0.0015
 AND g.lon BETWEEN q.lon-0.0025 AND q.lon+0.0025
ORDER BY q.i,(g.lat-q.lat)^2+((g.lon-q.lon)*cos(radians(q.lat)))^2
"""


async def name_places(db, places):
    """Fill missing or semantic-only names (HOME, UNKNOWN …) from the local Photon cache (nearest within ~150 m)."""
    wanted = [p for p in places if not p["name"] or p["name"].upper() == p["name"]]
    if not wanted:
        return
    rows = await (await db.execute(NEAREST, ([p["lat"] for p in wanted], [p["lon"] for p in wanted]))).fetchall()
    for i, label in rows:
        p = wanted[i-1]
        prefix = SEMANTIC.get((p["name"] or "").upper(), "")
        p["name"] = f"{prefix} · {label}" if prefix else label


def named(places):
    """False while names may still arrive from the geocoder."""
    return all(p["name"] and p["name"].upper() != p["name"] for p in places)


def zone(tz):
    try:
        ZoneInfo(tz)
    except Exception:
        raise HTTPException(422) from None


def streaks(days, today=None):
    """Longest run of consecutive active days and the run that ends today (or yesterday)."""
    best = run = 0
    previous = None
    for day in sorted(days):
        run = run+1 if previous and day-previous == timedelta(days=1) else 1
        best, previous = max(best, run), day
    current = 0
    if today and previous and today-previous <= timedelta(days=1):
        current = run
    return best, current


def span(year):
    """Query bounds: one year, or all time for year 0."""
    return {"a": 1971, "b": 9999} if year == 0 else {"a": year, "b": year+1}


def mode(metres, seconds):
    """Means of transport from average moving speed, for tracks without Google activities."""
    kmh = metres/seconds*3.6
    return ("WALKING" if kmh < 7 else "CYCLING" if kmh < 25 else
            "IN_PASSENGER_VEHICLE" if kmh < 200 else "FLYING")


def summarize(rows, year, events=(), today=None):
    """rows: (day, metres, seconds[, climb, points, source]). Old 3-column rows still work.
    year 0 means all years: no comparison year, plus metres per year."""
    def within(d):
        return year == 0 or d.year == year
    days, sources, guessed, tracks = {}, {}, {}, set()
    for row in rows:
        day, m, s = row[0], float(row[1] or 0), float(row[2] or 0)
        climb = float(row[3] or 0) if len(row) > 3 else 0.0
        down = float(row[7] or 0) if len(row) > 7 else 0.0
        item = days.setdefault(day, dict(metres=0.0, seconds=0.0, climb=0.0, down=0.0, points=0))
        item["metres"] += m
        item["seconds"] += s
        item["climb"] += climb
        item["down"] += down
        item["points"] += int(row[4]) if len(row) > 4 else 0
        if len(row) > 5 and within(day):
            sources[row[5]] = sources.get(row[5], 0.0)+m
            if len(row) > 6:
                tracks.add(row[6])
                if row[5] != "google" and m > 50 and s > 60:
                    guessed[mode(m, s)] = guessed.get(mode(m, s), 0.0)+m
    this = {d: v for d, v in days.items() if within(d) and v["metres"] > 0}
    last = {} if year == 0 else {d: v for d, v in days.items() if d.year == year-1}
    months, weeks, weekdays, legacy, years = [0.0]*12, {}, [0.0]*7, {}, {}
    for d, v in this.items():
        months[d.month-1] += v["metres"]
        years[d.year] = years.get(d.year, 0.0)+v["metres"]
        iso = d.isocalendar()
        key = f"{iso[0]}-W{iso[1]:02d}"
        weeks[key] = weeks.get(key, 0.0)+v["metres"]
        weekdays[d.weekday()] += v["metres"]
    for d, v in days.items():
        for label in (d.isoformat(), d.isoformat()[:7], d.isoformat()[:4]):
            item = legacy.setdefault(label, dict(metres=0, seconds=0))
            item["metres"] += v["metres"]
            item["seconds"] += v["seconds"]
    total = sum(v["metres"] for v in this.values())
    longest = max(this, key=lambda d: this[d]["metres"], default=None)
    steepest = max(this, key=lambda d: this[d]["climb"], default=None)
    best, current = streaks([d for d, v in this.items() if v["metres"] > 0], today)
    modes, visits = dict(guessed), 0
    for row in events:
        if row[1] == "visit":
            visits += 1
        else:
            modes[row[2]] = modes.get(row[2], 0.0)+float(row[3] or 0)
    return dict(
        year=year, metres=round(total), seconds=round(sum(v["seconds"] for v in this.values())),
        climb=round(sum(v["climb"] for v in this.values())),
        down=round(sum(v["down"] for v in this.values())),
        points=sum(v["points"] for v in this.values()),
        tracks=len(tracks),
        active_days=len(this),
        per_active_day=round(total/len(this)) if this else 0,
        delta_metres=round(total-sum(v["metres"] for v in last.values())),
        longest_day=dict(day=longest.isoformat(), metres=round(this[longest]["metres"])) if longest else None,
        steepest_day=dict(day=steepest.isoformat(), climb=round(this[steepest]["climb"])) if steepest and this[steepest]["climb"] else None,
        streak=best, current_streak=current,
        months=[round(m) for m in months], weeks={k: round(v) for k, v in sorted(weeks.items())},
        weekdays=[round(v) for v in weekdays],
        best_month=max(range(12), key=lambda i: months[i])+1 if total else None,
        sources={k: round(v) for k, v in sources.items()}, years={str(k): round(v) for k, v in sorted(years.items())},
        modes={k: round(v) for k, v in sorted(modes.items(), key=lambda x: -x[1])}, visits=visits,
        # Kept for older clients of /stats.
        days=legacy, wrapped=dict(active_days=len(this), longest_day=longest.isoformat() if longest else None))


YEARS = """SELECT extract(year FROM min(recorded_at) AT TIME ZONE %(tz)s::text)::int,
 extract(year FROM max(recorded_at) AT TIME ZONE %(tz)s::text)::int FROM web1.points"""


async def year_rows(db, uid, wanted, tz, base, marks, query=DAYS, name="days"):
    """Rows of a query per year. Finished years come from memory: live tracking only changes the current one."""
    parts = {y: ROWS.get((str(uid), name, y, tz), (base, marks.get(y))) for y in wanted}
    missing = [y for y in wanted if parts[y] is None]
    if missing:
        fresh = {y: [] for y in range(missing[0], missing[-1]+1)}
        for row in await (await db.execute(query, {"a": missing[0], "b": missing[-1]+1, "tz": tz})).fetchall():
            fresh[row[0].year].append(row)
        for y, rows in fresh.items():
            parts[y] = rows
            # The version decides whether they still hold, not their age. After a day without it, everything was counted again.
            ROWS.put((str(uid), name, y, tz), (base, marks.get(y)), rows, len(rows)+1, 30*86400)
    return [row for y in wanted for row in parts[y]]


async def recorded_years(db, tz):
    first, last = await (await db.execute(YEARS, {"tz": tz})).fetchone()
    return range(first, last+1) if first is not None else range(0)


async def day_rows(db, uid, year, tz, base, marks):
    """Rows of DAYS for a year and the one before, or for all years."""
    wanted = await recorded_years(db, tz) if year == 0 else range(year-1, year+1)
    return await year_rows(db, uid, wanted, tz, base, marks)


def regions(rows, limit=10):
    """The degree squares with the most points: [x, y, points]."""
    total = {}
    for _, x, y, n in rows:
        total[x, y] = total.get((x, y), 0)+n
    return [[x, y, n] for (x, y), n in sorted(total.items(), key=lambda i: (-i[1], i[0]))[:limit]]


def country_months(rows):
    """{year: {country: days in each of the twelve months}}, most days first."""
    out = {}
    for day, code in rows:
        out.setdefault(str(day.year), {}).setdefault(code, [0]*12)[day.month-1] += 1
    return {y: dict(sorted(c.items(), key=lambda x: (-sum(x[1]), x[0]))) for y, c in sorted(out.items(), reverse=True)}


async def compute(db, uid, year, tz, today=None):
    await db.execute("SET LOCAL statement_timeout='30s'")
    base, marks = await versions(db)
    rows = await day_rows(db, uid, year, tz, base, marks)
    events = await (await db.execute(EVENTS, {**span(year), "tz": tz})).fetchall()
    return summarize(rows, year, events, today)


CACHE = Cache(400)  # entries
ROWS = Cache(60_000)  # rows of day_rows, about 12 MB
BUSY = WeakValueDictionary()  # running computations, gone with the last one waiting


async def cached(db, uid, year, tz):
    """report() from memory while the data of the account is unchanged, for website and app."""
    base, marks = await versions(db)
    # A year compares itself with the one before, year 0 covers everything.
    version = (base, tuple(sorted(marks.items())) if year == 0 else (marks.get(year-1), marks.get(year)))
    key = (str(uid), year, tz, datetime.now(ZoneInfo(tz)).date())
    result = CACHE.get(key, version)
    if result:
        return result
    # Website and app often ask for the same year at once: one computes, the others wait for its result.
    lock = BUSY.setdefault(key, asyncio.Lock())
    async with lock:
        result = CACHE.get(key, version)
        if result:
            return result
        result = await report(db, uid, year, tz)
        CACHE.put(key, version, result, 1, 86400 if named(result["places"]) else 60)
        return result


def stats_routes(connect, account):
    router = APIRouter(prefix="/api/v1")

    @router.get("/stats/{year}")
    async def stats(request: Request, year: int, tz: str = "UTC"):
        if year != 0 and not 1971 <= year <= 9998:
            raise HTTPException(422)
        zone(tz)
        async with await connect() as db:
            await db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ")
            uid, _ = await account(request, db)
            return await cached(db, uid, year, tz)

    return router


async def report(db, uid, year, tz):
    """Full yearly statistics as the website shows them; also served to the iOS app."""
    result = await compute(db, uid, year, tz, datetime.now(ZoneInfo(tz)).date())
    result["zone"] = tz
    result["photos"] = (await (await db.execute(PHOTOS, {**span(year), "tz": tz})).fetchone())[0]
    base, marks = await versions(db)
    wanted = await recorded_years(db, tz) if year == 0 else range(year, year+1)
    result["regions"] = regions(await year_rows(db, uid, wanted, tz, base, marks, REGIONS, "regions"))
    result["countries"] = country_months(await year_rows(db, uid, wanted, tz, base, marks, COUNTRIES, "countries"))
    result["outliers"] = (await (await db.execute(OUTLIERS, {**span(year), "tz": tz})).fetchone())[0]
    # Points never change the stays, so the clustering survives live tracking.
    key = (str(uid), "places", year, tz)
    places = ROWS.get(key, base)
    if places is None:
        keys = ("name", "lat", "lon", "visits", "hours", "first", "last")
        places = [dict(zip(keys, row, strict=True))
                  for row in await (await db.execute(PLACES, {**span(year), "tz": tz})).fetchall()]
        await name_places(db, places)
        ROWS.put(key, base, places, len(places)+1, 86400 if named(places) else 60)
    result["places"] = places
    return result
