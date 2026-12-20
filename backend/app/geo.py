from datetime import datetime, time, timedelta, timezone
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field


class Circle(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    radius: int = Field(ge=1, le=100000)


class Filter(BaseModel):
    zone: str = "UTC"
    area: Circle | None = None


def analyse(rows, zone):
    days = {}
    idle = 0
    visits = gaps = jumps = segments = 0
    for stamp, metres, seconds, reason in rows:
        if reason:
            segments += 1
            gaps += reason == "gap"
            jumps += reason == "jump"
            idle = 0
            continue
        speed = metres/seconds
        if speed <= .4:
            if idle < 300 <= idle+seconds:
                visits += 1
            idle += seconds
        else:
            idle = 0
        mode = "still" if speed<=.4 else "slow" if speed<=2 else "medium" if speed<=8 else "fast"
        end = stamp.astimezone(timezone.utc)
        start = end - timedelta(seconds=seconds)
        while start < end:
            day = start.astimezone(zone).date()
            midnight = datetime.combine(day+timedelta(days=1), time.min, zone).astimezone(timezone.utc)
            stop = min(end,midnight) if midnight>start else end
            delta = (stop-start).total_seconds()
            record = days.setdefault(day.isoformat(),dict(metres=0,seconds=0,activity={}))
            record["metres"] += speed*delta
            record["seconds"] += delta
            activity = record["activity"]
            activity[mode] = activity.get(mode,0)+delta
            start = stop
    return dict(days=days,visits=visits,gaps=gaps,jumps=jumps,segments=segments)


async def ensure_zone(db, uid, circle):
    """Serialise web and app writers. A lost response must not consume another slot."""
    await db.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", (str(uid),))
    existing = await (await db.execute("""SELECT id FROM web1.zones
        WHERE user_id=%s AND radius=%s AND ST_Equals(center::geometry,ST_Point(%s,%s,4326))
        ORDER BY id LIMIT 1""", (uid, circle.radius, circle.lon, circle.lat))).fetchone()
    if existing:
        return {"id": existing[0]}
    if (await (await db.execute("SELECT count(*) FROM web1.zones")).fetchone())[0] >= 50:
        raise HTTPException(409, detail="zone_limit")
    row = await (await db.execute("""INSERT INTO web1.zones(user_id,center,radius)
        VALUES(%s,ST_Point(%s,%s,4326)::geography,%s) RETURNING id""",
        (uid, circle.lon, circle.lat, circle.radius))).fetchone()
    return {"id": row[0]}


def geo_routes(connect, account, guard):
    router = APIRouter(prefix="/api/v1")

    @router.get("/privacy")
    async def list_zones(request: Request):
        async with await connect() as db:
            await account(request, db)
            rows = await (await db.execute("""SELECT id,ST_Y(center::geometry),ST_X(center::geometry),radius
                FROM web1.zones ORDER BY id""")).fetchall()
        return [dict(id=r[0], lat=r[1], lon=r[2], radius=r[3]) for r in rows]

    @router.post("/privacy")
    async def create(request: Request, circle: Circle):
        guard(request)
        async with await connect() as db:
            uid, _ = await account(request, db)
            return await ensure_zone(db, uid, circle)

    @router.delete("/privacy/{zone}")
    async def remove(request: Request, zone: UUID):
        guard(request)
        async with await connect() as db:
            await account(request, db)
            await db.execute("DELETE FROM web1.zones WHERE id=%s",(zone,))
        return {"removed":True}

    @router.post("/tracks/{track}/analysis")
    async def analysis(request: Request, track: UUID, options: Filter):
        guard(request)
        try:
            tz = ZoneInfo(options.zone)
        except (ValueError,ZoneInfoNotFoundError):
            raise HTTPException(422) from None
        async with await connect() as db:
            await account(request, db)
            query = "SELECT stamp,metres,seconds,reason FROM web1.legs(%s)"
            params = [track]
            if options.area:
                a = options.area
                query = """WITH selected AS (SELECT *,ST_DWithin(geom::geography,
                  ST_Point(%s,%s,4326)::geography,%s) inside FROM web1.legs(%s)),
                  marked AS (SELECT *,lag(inside) OVER(PARTITION BY n ORDER BY seqno) before FROM selected)
                  SELECT stamp,metres,seconds,CASE WHEN before THEN reason ELSE 'start' END
                  FROM marked WHERE inside ORDER BY n,seqno"""
                params = [a.lon,a.lat,a.radius,track]
            rows = await (await db.execute(query+" LIMIT 50001",params)).fetchall()
            if len(rows)>50000:
                raise HTTPException(413)
            return analyse(rows,tz)

    return router
