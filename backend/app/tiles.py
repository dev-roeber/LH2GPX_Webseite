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
            if key not in cache:
                payload = (await (await db.execute("SELECT web1.tile(%s,%s,%s,%s,%s)",params)).fetchone())[0]
                if len(payload)>512*1024:
                    raise HTTPException(413)
                cache[key] = payload
                if len(cache)>64:
                    cache.popitem(last=False)
            cache.move_to_end(key)
            return Response(cache[key],media_type="application/vnd.mapbox-vector-tile")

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
            etag = f'W/"u{user_tag}-v{ver}-{z}-{x}-{y}-{year or 0}-{int(p_start.timestamp()) if year is None and start else 0}-{int(p_end.timestamp()) if year is None and end else 0}"'
            headers = {"ETag": etag, "Cache-Control": "private, max-age=300", "Vary": "Cookie"}
            if request.headers.get("if-none-match") == etag:
                return Response(status_code=304, headers=headers)
            key = (uid, ver, z, x, y, p_start, p_end)
            if key not in vec_cache:
                row = await (await db.execute("""
                    WITH tile AS (
                        SELECT ST_TileEnvelope(%s, %s, %s) AS box
                    ), bounds AS (
                        SELECT box,
                               ST_Expand(box, (ST_XMax(box) - ST_XMin(box)) * 64.0 / 4096) AS query_box
                        FROM tile
                    ),
                    lines AS (
                        SELECT track_id::text AS track_id,
                               segment_no,
                               extract(year FROM min(recorded_at) AT TIME ZONE 'UTC')::int AS year,
                               count(*)::int AS pts,
                               ST_MakeLine(ST_Transform(position, 3857) ORDER BY seq) AS geom
                        FROM web1.visible, bounds
                        WHERE position && ST_Transform(bounds.query_box, 4326)
                          AND recorded_at >= %s AND recorded_at < %s
                        GROUP BY track_id, segment_no
                        HAVING count(*) >= 2
                    ),
                    mvt AS (
                        SELECT track_id, segment_no, year, pts,
                               ST_AsMVTGeom(
                                   CASE WHEN %s > 0 THEN ST_SimplifyPreserveTopology(geom, %s) ELSE geom END,
                                   bounds.box, 4096, 64, true
                               ) AS geom
                        FROM lines, bounds
                        WHERE ST_Intersects(geom, bounds.box)
                    )
                    SELECT coalesce(ST_AsMVT(mvt, 'tracks', 4096, 'geom'), ''::bytea)
                    FROM mvt WHERE geom IS NOT NULL
                """, (z, x, y, p_start, p_end, tol, tol))).fetchone()
                payload = bytes(row[0]) if row and row[0] else b""
                if len(payload) > 512 * 1024:
                    raise HTTPException(413)
                vec_cache[key] = payload
                if len(vec_cache) > 128:
                    vec_cache.popitem(last=False)
            vec_cache.move_to_end(key)
            return Response(vec_cache[key], media_type="application/vnd.mapbox-vector-tile", headers=headers)

    return router
