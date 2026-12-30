import asyncio
import gzip
import hashlib
import logging
import re
from collections import OrderedDict
from datetime import datetime, timedelta, timezone
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Query, Request, Response
from pydantic import AwareDatetime, BaseModel

from .ground import answer as ground_tile
from .yearcache import Cache, versions


class Interval(BaseModel):
    start: AwareDatetime = datetime(1,1,1,tzinfo=timezone.utc)
    end: AwareDatetime = datetime(9999,12,31,tzinfo=timezone.utc)


def way_level(z: int) -> int:
    """Stored detail for a zoom: the coarsest level that still looks exact there."""
    return next((level for level in LEVELS if z <= level), LEVELS[-1])


MAX_TILE = 512*1024

# The lines come ready-made from web1.ways (migration 033). One feature per colour: thousands of short ways
# would otherwise each cost a header. Of the ways smaller than a pixel only the newest stays.
VECTORS = """
WITH b AS (
    SELECT box, ST_Expand(box, (ST_XMax(box)-ST_XMin(box))*64.0/4096) AS near_box, (ST_XMax(box)-ST_XMin(box))/512 AS pixel
    FROM (SELECT ST_TileEnvelope(%(z)s, %(x)s, %(y)s) AS box) t
), w AS MATERIALIZED (
    SELECT cat, web1.day_colour((started AT TIME ZONE %(tz)s::text)::date) AS dcol, ended, geom,
           floor(ST_XMin(geom)/pixel) AS px, floor(ST_YMin(geom)/pixel) AS py,
           greatest(ST_XMax(geom)-ST_XMin(geom), ST_YMax(geom)-ST_YMin(geom)) < pixel AS tiny
    FROM web1.ways, b WHERE level=%(level)s AND geom && near_box AND ended > %(first)s AND started < %(last)s
), kept AS (
    SELECT cat, dcol, geom FROM w WHERE NOT tiny
    UNION ALL
    SELECT * FROM (SELECT DISTINCT ON (px, py) cat, dcol, geom FROM w WHERE tiny ORDER BY px, py, ended DESC) t
), mvt AS (
    SELECT cat, dcol, ST_AsMVTGeom(ST_Collect(geom), (SELECT box FROM b), 4096, 64, true) AS geom
    FROM kept GROUP BY cat, dcol
)
SELECT coalesce(ST_AsMVT(mvt, 'tracks', 4096, 'geom'), ''::bytea) FROM mvt WHERE geom IS NOT NULL
"""
LEVELS = (5, 8, 11, 13, 14)
LARGE = 100000  # points; from here on the map asks for these tiles (dist/geo.js)
log = logging.getLogger("lh2gpx.ways")


async def refresh(connect, uid, limit=None, span=(1, 9999)):
    """Bring the ways of the years in span up to date, newest first, each year in its own short transaction."""
    async def begin(db):
        await db.execute("SELECT set_config('web1.user_id',%s,true)", (str(uid),))
        await db.execute("SET LOCAL statement_timeout='60s'")
    async with await connect() as db:
        await begin(db)
        if limit and (await (await db.execute(
                "SELECT count(*) FROM (SELECT FROM web1.points LIMIT %s) p", (limit,))).fetchone())[0] < limit:
            return
        years = [r[0] for r in await (await db.execute("SELECT web1.stale_ways()")).fetchall() if span[0] <= r[0] <= span[1]]
    for year in years:
        async with await connect() as db:
            await begin(db)
            await db.execute("SELECT web1.refresh_ways(%s)", (year,))


# Years without up-to-date lines. "added": points only came in since (a live recording). Every other change
# (deleted, hidden, a privacy zone) also raises map_version.base.
STALE = """SELECT s.y, coalesce(w.base=coalesce((SELECT base FROM web1.map_version),0), false) AS added
    FROM web1.stale_ways() s(y) LEFT JOIN web1.way_years w ON w.year=s.y WHERE s.y BETWEEN %s AND %s"""
PATIENCE = 1  # seconds a tile waits for new points; then it shows the lines without them


class Ways:
    """Prepares the ways of large accounts in the background, once a change is a minute old. A recording in
    progress is thus left alone; whoever opens the map in between only waits for that one year."""
    def __init__(self, connect):
        self.connect, self.seen, self.done, self.task = connect, {}, {}, None

    async def start(self):
        self.task = asyncio.create_task(self._loop())

    async def stop(self):
        if self.task:
            self.task.cancel()
            await asyncio.gather(self.task, return_exceptions=True)

    async def _loop(self):
        while True:
            await asyncio.sleep(60)
            try:
                await self.round()
            except Exception as error:  # the next round tries again
                log.warning("ways not prepared: %s", type(error).__name__)

    async def round(self):
        async with await self.connect() as db:
            now = dict(await (await db.execute("SELECT * FROM web1.map_versions()")).fetchall())
        ready = [u for u, v in now.items() if self.seen.get(u, v) == v and self.done.get(u) != v]
        self.seen = now
        for uid in ready:
            await refresh(self.connect, uid, LARGE)
            self.done[uid] = now[uid]
        self.done = {u: v for u, v in self.done.items() if u in now}


def tile_routes(connect, account, ground=None, miss=lambda request: None):
    router = APIRouter(prefix="/api/v1/map")
    cache = OrderedDict()
    ready = Cache(96_000_000)  # bytes; finished tiles of all accounts
    jobs = {}  # one refresh per account and period, however many tiles ask at the same time

    def prepare(uid, years):
        # Only the years on the map: after a change all of them are out of date, and the others can wait.
        key = (uid, years)
        if key not in jobs:
            task = jobs[key] = asyncio.create_task(refresh(connect, uid, None, years))
            task.add_done_callback(lambda done: (jobs.pop(key, None), done.cancelled() or done.exception()))
        return jobs[key]

    @router.get("/tiles/{z}/{x}/{y}")
    async def tile(z:int,x:int,y:int,request:Request,start:AwareDatetime|None=None,end:AwareDatetime|None=None,
                   ground_kind:Literal["dem","photo","photo256"]|None=Query(default=None,alias="ground")):
        # Terrain and aerial photos share this path because the public Caddy only passes known ones on.
        if ground_kind:
            if ground is None:
                raise HTTPException(404)
            return await ground_tile(ground,ground_kind,z,x,y,lambda: miss(request))
        period = Interval(**{k:v for k,v in dict(start=start,end=end).items() if v})
        if not (0<=z<=22 and 0<=x<2**z and 0<=y<2**z and period.start<period.end):
            raise HTTPException(422)
        async with await connect() as db:
            await db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
            uid, _ = await account(request,db)
            await db.execute("SET LOCAL statement_timeout='15s'")
            version = await (await db.execute("SELECT version FROM web1.map_version")).fetchone()
            params = (z,x,y,period.start,period.end)
            key = (uid,version,params)
            tag = hashlib.blake2s(repr(key).encode(), digest_size=12).hexdigest()
            headers = {"ETag": f'W/"h{tag}-v{version[0] if version else 0}-"', "Cache-Control": "private, max-age=300",
                       "Vary": "Cookie"}
            if request.headers.get("if-none-match") == headers["ETag"]:
                return Response(status_code=304, headers=headers)
            if key not in cache:
                payload = (await (await db.execute("SELECT web1.tile(%s,%s,%s,%s,%s)",params)).fetchone())[0]
                if len(payload)>MAX_TILE:
                    raise HTTPException(413)
                cache[key] = payload
                if len(cache)>64:
                    cache.popitem(last=False)
            cache.move_to_end(key)
            return Response(cache[key],media_type="application/vnd.mapbox-vector-tile",headers=headers)

    @router.get("/vectors/{z}/{x}/{y}.mvt")
    async def vectors(
        z: int, x: int, y: int, request: Request,
        year: int | None = None,
        start: AwareDatetime | None = None,
        end: AwareDatetime | None = None,
        tz: str = Query(default="UTC", max_length=64),
    ):
        try:
            ZoneInfo(tz)
        except Exception:
            raise HTTPException(422) from None
        if year is not None:
            if not (1970 <= year <= 2100):
                raise HTTPException(422)
            p_start = datetime(year, 1, 1, tzinfo=timezone.utc)
            p_end = datetime(year + 1, 1, 1, tzinfo=timezone.utc)
        else:
            period = Interval(**{k: v for k, v in dict(start=start, end=end).items() if v})
            p_start, p_end = period.start, period.end
        if not (0 <= z <= 18 and 0 <= x < 2**z and 0 <= y < 2**z and p_start < p_end):
            raise HTTPException(422)
        years = (p_start.astimezone(timezone.utc).year if p_start.year > 1 else 1,
                 (p_end-timedelta(microseconds=1)).astimezone(timezone.utc).year if p_end.year < 9999 else 9999)
        for _ in range(3):  # a refresh already running may have started before the latest change
            async with await connect() as db:
                uid, _ = await account(request, db)
                stale = await (await db.execute(STALE, years)).fetchall()
            if not stale:
                break
            if all(added for _, added in stale):
                await asyncio.wait({prepare(uid, years)}, timeout=PATIENCE)
                break
            await asyncio.shield(prepare(uid, years))
        async with await connect() as db:
            await db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
            uid, _ = await account(request, db)
            await db.execute("SET LOCAL statement_timeout='15s'")
            stale = await (await db.execute(STALE, years)).fetchall()
            if not all(added for _, added in stale):
                raise HTTPException(503)  # never show what was just deleted or hidden
            # Only what can change this tile: new points of this year leave the tiles of earlier years as they are.
            base, marks = await versions(db)
            mark = repr((base, sorted((y, v) for y, v in marks.items() if years[0] <= y <= years[1])))
            ver = int.from_bytes(hashlib.blake2s(mark.encode(), digest_size=6).digest())
            # The validator names the content and the account; "-v" tells the browser which state of the data it has.
            user_tag = hashlib.blake2s(str(uid).encode(), digest_size=8).hexdigest()
            key = (uid, z, x, y, p_start, p_end, tz)
            tile = None if stale else ready.get(key, mark)
            if tile is None:
                # A very dense tile is drawn coarser instead of failing.
                level = way_level(z)
                for level in LEVELS[LEVELS.index(level)::-1]:
                    row = await (await db.execute(VECTORS, dict(
                        z=z, x=x, y=y, first=p_start, last=p_end, level=level, tz=tz))).fetchone()
                    payload = bytes(row[0]) if row and row[0] else b""
                    if len(payload) <= MAX_TILE:
                        break
                else:
                    raise HTTPException(413)
                tile = hashlib.blake2s(payload, digest_size=8).hexdigest(), payload, \
                    gzip.compress(payload, 5, mtime=0) if len(payload) > 1000 else None
                if not stale:
                    ready.put(key, mark, tile, len(payload)+len(tile[2] or b"")+300)
        tag, payload, packed = tile
        # "-p" for provisional: dist/geo.js asks again for these tiles a little later
        headers = {"ETag": f'W/"s4-u{user_tag}-v{ver}-{"p" if stale else "h"}{tag}"',
                   "Cache-Control": "private, max-age=300", "Vary": "Cookie, Accept-Encoding"}
        known = re.fullmatch(r'W/"s4-u([0-9a-f]{16})-v\d+-h([0-9a-f]{16})(?:-\w+)?"', request.headers.get("if-none-match", ""))
        if not stale and known and known.groups() == (user_tag, tag):
            return Response(status_code=304, headers=headers)
        if packed and re.search(r"\bgzip\b(?!;q=0(?:\.0*)?(?:,|$))", request.headers.get("accept-encoding", "")):
            payload, headers["Content-Encoding"] = packed, "gzip"
        return Response(payload, media_type="application/vnd.mapbox-vector-tile", headers=headers)

    return router
