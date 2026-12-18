"""Public share links for single tracks and the yearly review ("Wrapped").

A share stores a frozen snapshot: privacy zones are already removed by
web1.legs(), the first and last TRIM metres are cut so start and end (often
home) are not revealed, timestamps become offsets from the start and only the
date stays. The review holds numbers only, never coordinates."""
import hashlib
import hmac
import json
import math
import re
import time
from datetime import date, timedelta
from secrets import token_urlsafe
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from .accounts import peer
from .stats import summarize

TRIM = 300
MAX_POINTS = 4000
TOKEN = re.compile(r"^[A-Za-z0-9_-]{32}$")


class Create(BaseModel):
    kind: Literal["track", "wrapped"]
    track: UUID | None = None
    year: int | None = Field(default=None, ge=1001, le=9998)
    days: Literal[1, 7, 30, 365] = 30
    title: str = Field(default="", max_length=80)


def metres(a, b):
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    dp, dl = p2-p1, math.radians(b[1]-a[1])
    h = math.sin(dp/2)**2+math.cos(p1)*math.cos(p2)*math.sin(dl/2)**2
    return 12742000*math.asin(math.sqrt(min(1, h)))


def trim(groups, cut=TRIM):
    """Drop the first and last `cut` metres of the whole route."""
    flat = [(g, p) for g, seg in enumerate(groups) for p in seg]
    if len(flat) < 2:
        return []
    along, total = [0.0], 0.0
    for (g, a), (h, b) in zip(flat, flat[1:], strict=False):
        total += metres(a, b) if g == h else 0
        along.append(total)
    if total <= 2*cut:
        return []
    out = {}
    for (g, p), d in zip(flat, along, strict=True):
        if cut <= d <= total-cut:
            out.setdefault(g, []).append(p)
    return [seg for _, seg in sorted(out.items()) if len(seg) > 1]


def snapshot(groups):
    """groups: [[lat, lon, epoch_ms, height], ...] per segment, privacy-filtered."""
    groups = trim([[p for p in seg if p[0] is not None] for seg in groups])
    if not groups:
        return None
    count = sum(map(len, groups))
    step = max(1, math.ceil(count/MAX_POINTS))
    start = groups[0][0][2]
    day = time.strftime("%Y-%m-%d", time.gmtime(start/1000))
    distance = climb = 0.0
    out = []
    for seg in groups:
        for a, b in zip(seg, seg[1:], strict=False):
            distance += metres(a, b)
            if a[3] is not None and b[3] is not None and b[3] > a[3]:
                climb += b[3]-a[3]
        kept = seg[::step]
        if kept[-1] is not seg[-1]:
            kept.append(seg[-1])
        out.append([[round(p[0], 5), round(p[1], 5), round((p[2]-start)/1000),
                     None if p[3] is None else round(p[3])] for p in kept])
    seconds = (groups[-1][-1][2]-start)/1000
    return dict(day=day, segments=out, metres=round(distance), seconds=round(seconds), climb=round(climb))


def review(rows, year):
    data = summarize(rows, year)
    days = {k: v for k, v in data["days"].items() if k.startswith(f"{year}-")}
    if not days:
        return None
    longest = data["wrapped"]["longest_day"]
    ordered = sorted(days)
    streak = best = 0
    previous = None
    for key in ordered:
        current = date.fromisoformat(key)
        streak = streak+1 if previous and current-previous == timedelta(days=1) else 1
        best = max(best, streak)
        previous = current
    months = [round(data["months"].get(f"{year}-{m:02d}", {}).get("metres", 0)) for m in range(1, 13)]
    return dict(year=year, metres=round(sum(v["metres"] for v in days.values())),
                seconds=round(sum(v["seconds"] for v in days.values())), active_days=len(days),
                longest_day=dict(day=longest, metres=round(days[longest]["metres"])) if longest else None,
                streak=best, months=months)


def routes(connect, account, guard, key):
    router = APIRouter(prefix="/api/v1")
    seen = {}

    def throttle(request):
        source = hmac.digest(key, peer(request).encode(), "sha256")
        now = time.time()
        if len(seen) >= 4096:
            # Forget expired windows so new visitors are not locked out until restart.
            for k in [k for k, v in seen.items() if v[1] <= now]:
                del seen[k]
        count, expiry = seen.get(source, (0, 0))
        if now >= expiry:
            count, expiry = 0, now+60
        if count >= 60 or (len(seen) >= 4096 and source not in seen):
            raise HTTPException(429)
        seen[source] = (count+1, expiry)

    @router.post("/shares")
    async def create(request: Request, body: Create):
        guard(request)
        if (body.kind == "track") != (body.track is not None) or (body.kind == "wrapped") != (body.year is not None):
            raise HTTPException(422)
        async with await connect() as db:
            uid, _ = await account(request, db)
            await db.execute("SET LOCAL statement_timeout='15s'")
            await db.execute("SELECT web1.expire_shares()")
            if (await (await db.execute("SELECT count(*) FROM web1.shares")).fetchone())[0] >= 50:
                raise HTTPException(409)
            if body.kind == "track":
                rows = await (await db.execute("""SELECT reason,ST_Y(geom),ST_X(geom),
                   extract(epoch FROM stamp)*1000,height FROM web1.legs(%s)
                   ORDER BY n,seqno LIMIT 50001""", (body.track,))).fetchall()
                if len(rows) > 50000:
                    raise HTTPException(413)
                groups = []
                for reason, y, x, t, h in rows:
                    if reason or not groups:
                        groups.append([])
                    groups[-1].append([y, x, float(t), h])
                payload = snapshot(groups)
            else:
                await db.execute("SELECT web1.refresh_daily()")
                rows = await (await db.execute("""SELECT day,metres,seconds FROM web1.daily
                   WHERE day>=make_date(%s,1,1) AND day<make_date(%s,1,1) ORDER BY day""",
                   (body.year-1, body.year+1))).fetchall()
                payload = review(rows, body.year)
            if not payload:
                raise HTTPException(404)
            token = token_urlsafe(24)
            row = await (await db.execute("""INSERT INTO web1.shares(user_id,digest,kind,track_id,year,title,payload,expires_at)
               VALUES(%s,%s,%s,%s,%s,%s,%s,now()+%s*interval '1 day') RETURNING id,expires_at""",
               (uid, hashlib.sha256(token.encode()).digest(), body.kind, body.track, body.year,
                body.title.strip(), json.dumps(payload), body.days))).fetchone()
        return dict(id=row[0], token=token, url="/share.html#"+token, expires=row[1])

    @router.get("/shares")
    async def mine(request: Request):
        async with await connect() as db:
            await account(request, db)
            rows = await (await db.execute("""SELECT id,kind,track_id,year,title,created_at,expires_at
               FROM web1.shares WHERE expires_at>now() ORDER BY created_at DESC LIMIT 50""")).fetchall()
        return [dict(id=r[0], kind=r[1], track=r[2], year=r[3], title=r[4], created=r[5], expires=r[6]) for r in rows]

    @router.delete("/shares/{share}")
    async def revoke(request: Request, share: UUID):
        guard(request)
        async with await connect() as db:
            await account(request, db)
            gone = await db.execute("DELETE FROM web1.shares WHERE id=%s", (share,))
        if not gone.rowcount:
            raise HTTPException(404)
        return {"revoked": True}

    @router.get("/public/shares/{token}")
    async def public(request: Request, token: str):
        throttle(request)
        if not TOKEN.match(token):
            raise HTTPException(404)
        async with await connect() as db:
            row = await (await db.execute("SELECT * FROM web1.shared(%s)",
                                          (hashlib.sha256(token.encode()).digest(),))).fetchone()
        if not row:
            raise HTTPException(404)
        return dict(kind=row[0], title=row[1], data=row[2], created=row[3], expires=row[4])

    return router
