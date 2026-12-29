import hashlib
from collections import OrderedDict
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import AwareDatetime, BaseModel


class Interval(BaseModel):
    start: AwareDatetime = datetime(1,1,1,tzinfo=timezone.utc)
    end: AwareDatetime = datetime(9999,12,31,tzinfo=timezone.utc)


def vector_simplify_tolerance(z: int) -> float:
    """Zoom-dependent simplification tolerance in EPSG:3857 meters."""
    if z <= 5:
        return 1200.0
    if z <= 8:
        return 300.0
    if z <= 11:
        return 60.0
    if z <= 13:
        return 15.0
    if z == 14:
        return 4.0
    return 0.0


MAX_TILE = 512*1024

# Lines of one tile. Only the points near the tile are read, then each run is extended by the point just
# before and just after it, so lines reach the tile border and never jump from an exit to the next entry.
# Same breaks as in the browser (Engine.gap): over 300 s, clock not advancing. Also at hidden points
# (privacy zones) and at the date line.
VECTORS = """
WITH bounds AS MATERIALIZED (
    SELECT box, ST_Transform(ST_Expand(box, (ST_XMax(box)-ST_XMin(box))*64.0/4096), 4326) AS near_box
    FROM (SELECT ST_TileEnvelope(%(z)s, %(x)s, %(y)s) AS box) t
), near AS MATERIALIZED (
    SELECT track_id, segment_no, seq, recorded_at, position,
           lag(seq) OVER w AS pseq, lag(recorded_at) OVER w AS ptime, lag(position) OVER w AS ppos,
           lead(seq) OVER w AS nseq
    FROM web1.visible, bounds
    WHERE position && near_box AND recorded_at >= %(first)s AND recorded_at < %(last)s
    WINDOW w AS (PARTITION BY track_id, segment_no ORDER BY seq)
), entries AS MATERIALIZED (
    SELECT n.track_id, n.segment_no, n.seq AS at, p.*
    FROM near n CROSS JOIN LATERAL (
        SELECT seq, recorded_at, position, hidden FROM web1.points q
        WHERE q.track_id=n.track_id AND q.segment_no=n.segment_no AND q.seq<n.seq ORDER BY seq DESC LIMIT 1) p
    WHERE n.pseq IS DISTINCT FROM n.seq-1
), exits AS (
    SELECT n.track_id, n.segment_no, p.*, n.recorded_at AS ptime, n.position AS ppos
    FROM near n CROSS JOIN LATERAL (
        SELECT seq, recorded_at, position, hidden FROM web1.points q
        WHERE q.track_id=n.track_id AND q.segment_no=n.segment_no AND q.seq>n.seq ORDER BY seq LIMIT 1) p
    WHERE n.nseq IS DISTINCT FROM n.seq+1 AND p.seq IS DISTINCT FROM n.nseq
), steps AS (
    SELECT n.track_id, n.segment_no, n.seq, 0 AS kind, n.recorded_at, n.position,
           CASE WHEN n.pseq=n.seq-1 THEN n.ptime WHEN NOT e.hidden THEN e.recorded_at END AS ptime,
           CASE WHEN n.pseq=n.seq-1 THEN n.ppos ELSE e.position END AS ppos
    FROM near n LEFT JOIN entries e ON e.track_id=n.track_id AND e.segment_no=n.segment_no AND e.at=n.seq
    UNION ALL
    SELECT track_id, segment_no, seq, 1, recorded_at, position, ptime, ppos FROM exits
    WHERE NOT hidden AND recorded_at >= %(first)s AND recorded_at < %(last)s
    UNION ALL
    SELECT e.track_id, e.segment_no, e.seq, 2, e.recorded_at, e.position, NULL, NULL FROM entries e
    JOIN near n ON n.track_id=e.track_id AND n.segment_no=e.segment_no AND n.seq=e.at
    WHERE NOT e.hidden AND e.seq IS DISTINCT FROM n.pseq
      AND e.recorded_at >= %(first)s AND e.recorded_at < %(last)s
), runs AS (
    SELECT *, count(*) FILTER (WHERE (recorded_at>ptime AND recorded_at<=ptime+interval '300 s'
               AND abs(ST_X(position)-ST_X(ppos))<180) IS NOT TRUE)
           OVER (PARTITION BY track_id, segment_no ORDER BY seq, kind) AS run
    FROM steps
), lines AS (
    SELECT track_id::text AS track_id, segment_no,
           extract(year FROM min(recorded_at) AT TIME ZONE 'UTC')::int AS year, count(*)::int AS pts,
           ST_MakeLine(ST_Transform(position, 3857) ORDER BY seq, kind) AS geom
    FROM runs GROUP BY runs.track_id, segment_no, run HAVING count(*) >= 2
), mvt AS (
    SELECT track_id, segment_no, year, pts,
           ST_AsMVTGeom(CASE WHEN %(tol)s > 0 THEN ST_Simplify(geom, %(tol)s, true) ELSE geom END,
                        box, 4096, 64, true) AS geom
    FROM lines, bounds WHERE ST_Intersects(geom, box)
)
SELECT coalesce(ST_AsMVT(mvt, 'tracks', 4096, 'geom'), ''::bytea) FROM mvt WHERE geom IS NOT NULL
"""


def tile_routes(connect, account):
    router = APIRouter(prefix="/api/v1/map")
    cache = OrderedDict()
    vec_cache = OrderedDict()

    @router.get("/tiles/{z}/{x}/{y}")
    async def tile(z:int,x:int,y:int,request:Request,start:AwareDatetime|None=None,end:AwareDatetime|None=None):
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
    ):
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
        tol = vector_simplify_tolerance(z)
        async with await connect() as db:
            await db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
            uid, _ = await account(request, db)
            await db.execute("SET LOCAL statement_timeout='15s'")
            ver_row = await (await db.execute("SELECT version FROM web1.map_version")).fetchone()
            ver = ver_row[0] if ver_row else 0
            user_tag = hashlib.blake2s(str(uid).encode(), digest_size=8).hexdigest()
            # Include both ends of a custom interval: the tile cache key already
            # does, and HTTP validators must distinguish the same start with a
            # different end. Bind the validator to the account too: tenant-local
            # map versions can match across accounts while their data differs.
            etag = f'W/"s2-u{user_tag}-v{ver}-{z}-{x}-{y}-{year or 0}-{int(p_start.timestamp()) if year is None and start else 0}-{int(p_end.timestamp()) if year is None and end else 0}"'
            headers = {"ETag": etag, "Cache-Control": "private, max-age=300", "Vary": "Cookie"}
            if request.headers.get("if-none-match") == etag:
                return Response(status_code=304, headers=headers)
            key = (uid, ver, z, x, y, p_start, p_end)
            if key not in vec_cache:
                # A very dense tile is drawn coarser instead of failing.
                for tolerance in (tol, max(tol, 1.0)*4, max(tol, 1.0)*16):
                    row = await (await db.execute(VECTORS, dict(
                        z=z, x=x, y=y, first=p_start, last=p_end, tol=tolerance))).fetchone()
                    payload = bytes(row[0]) if row and row[0] else b""
                    if len(payload) <= MAX_TILE:
                        break
                else:
                    raise HTTPException(413)
                vec_cache[key] = payload
                if len(vec_cache) > 128:
                    vec_cache.popitem(last=False)
            vec_cache.move_to_end(key)
            return Response(vec_cache[key], media_type="application/vnd.mapbox-vector-tile", headers=headers)

    return router
