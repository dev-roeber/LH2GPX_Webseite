from .places import search as search_places
from .quality import track_quality
from .roads import lay
from datetime import datetime,time,timedelta,timezone
from uuid import UUID
from zoneinfo import ZoneInfo

import httpx
from fastapi import APIRouter,HTTPException,Query,Request
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse,Response

from .yearcache import Cache,versions

# One row per continuous stretch: split at segment changes, removed (private) points,
# time gaps over 5 minutes, jumps over 1200 km/h and lines crossing a privacy zone,
# like web1.legs() and the web app.
SPANS = """
WITH p AS (
 SELECT track_id,segment_no,seq,recorded_at,position,bridge,still,coalesce(altitude_m,estimate) alt,
  lag(recorded_at) OVER w pt,lag(seq) OVER w ps,lag(position) OVER w pp,lag(coalesce(altitude_m,estimate)) OVER w pa
 FROM web1.clean WHERE recorded_at>=make_timestamptz(%(y)s,1,1,0,0,0,%(tz)s::text)
  AND recorded_at<make_timestamptz(%(y)s+1,1,1,0,0,0,%(tz)s::text)
 WINDOW w AS (PARTITION BY track_id,segment_no ORDER BY seq)
), d AS (
 SELECT *,ST_Distance(pp::geography,position::geography) metres,extract(epoch FROM recorded_at-pt) secs FROM p OFFSET 0
), b AS (
 SELECT *,CASE WHEN pt IS NULL OR seq<>ps+1 AND ps IS DISTINCT FROM bridge OR secs<0 OR secs>300 OR metres/greatest(secs,1)>1200/3.6
  OR (recorded_at AT TIME ZONE %(tz)s::text)::date<>(pt AT TIME ZONE %(tz)s::text)::date
  OR EXISTS(SELECT FROM web1.zones z WHERE ST_DWithin(z.center,ST_MakeLine(pp,position)::geography,z.radius))
  THEN 1 ELSE 0 END brk FROM d
), s AS (
 SELECT *,sum(brk) OVER (PARTITION BY track_id,segment_no ORDER BY seq) span FROM b
), n AS (
 SELECT *,row_number() OVER (PARTITION BY track_id,segment_no,span ORDER BY seq) rn,
  count(*) OVER (PARTITION BY track_id,segment_no,span) cnt FROM s
)
SELECT n.track_id,segment_no,min(seq),max(seq),extract(epoch FROM min(recorded_at))*1000,
 extract(epoch FROM max(recorded_at))*1000,sum(CASE WHEN brk=0 AND NOT still THEN metres ELSE 0 END),
 sum(CASE WHEN brk=0 AND alt>pa THEN alt-pa ELSE 0 END),max(cnt),i.source,
 json_agg(json_build_array(round(ST_Y(position)::numeric,6),round(ST_X(position)::numeric,6),
  (extract(epoch FROM recorded_at)*1000)::bigint,round(alt::numeric,1)) ORDER BY seq)
  FILTER (WHERE rn=1 OR rn=cnt OR rn%%ceil(cnt/200.0)::int=0)
FROM n LEFT JOIN web1.imports i ON i.id=n.track_id
GROUP BY n.track_id,segment_no,span,i.source ORDER BY min(recorded_at)
"""

EVENTS = """
SELECT e.track_id,seq,kind,extract(epoch FROM started)*1000,extract(epoch FROM ended)*1000,
 ST_Y(e.position),ST_X(e.position),ST_Y(e.finish),ST_X(e.finish),e.name,e.mode,e.metres,i.source
FROM web1.visible_events e LEFT JOIN web1.imports i ON i.id=e.track_id
WHERE {}
ORDER BY started NULLS FIRST,seq
"""


COUNT_POINTS = """SELECT extract(year FROM recorded_at AT TIME ZONE %(tz)s::text)::int,count(*) FROM web1.visible
WHERE %(y)s::int IS NULL OR recorded_at>=make_timestamptz(%(y)s::int,1,1,0,0,0,%(tz)s::text)
 AND recorded_at<make_timestamptz(%(y)s::int+1,1,1,0,0,0,%(tz)s::text) GROUP BY 1"""

COUNT_EVENTS = """SELECT coalesce(extract(year FROM started AT TIME ZONE %(tz)s::text)::int,0),count(*)
FROM web1.visible_events GROUP BY 1"""


def zone(tz):
    try:
        ZoneInfo(tz)
    except Exception:
        raise HTTPException(422) from None


def merge_visits(rows, tz="UTC", limit=200):
    """rows: (start, end, points, name). Join stays that overlap or follow within 30 minutes, then sum them up
    per local day. Sparse recordings leave thousands of short stays at home, a day is what people look for."""
    out = []
    rows = [r for r in rows if r[0].year > 1 and r[1].year < 9999]  # impossible years break the day arithmetic
    for start, end, points, name in sorted(rows, key=lambda r: r[0]):
        end = max(start, end)
        if out and (start-out[-1]["end"]).total_seconds() <= 1800:
            last = out[-1]
            last["end"] = max(last["end"], end)
            last["points"] += points
            last["name"] = last["name"] or name
        else:
            out.append(dict(start=start, end=end, points=points, name=name))
    days, local = {}, ZoneInfo(tz)
    for v in out:
        start = v["start"]
        while True:  # stays over midnight count on every day they touch
            day = start.astimezone(local).date()
            midnight = datetime.combine(day+timedelta(days=1), time(), local).astimezone(timezone.utc)
            end = min(v["end"], midnight)
            d = days.setdefault(day, dict(day=day, start=start, end=end, seconds=0, name=None))
            d["end"], d["name"] = max(d["end"], end), d["name"] or v["name"]
            d["seconds"] += round((end-start).total_seconds())
            if v["end"] <= midnight:
                break
            start = midnight
    return dict(total=len(out), seconds=round(sum((v["end"]-v["start"]).total_seconds() for v in out)),
                first=out[0]["start"] if out else None, visits=out[::-1][:limit],
                day_count=len(days), days=list(days.values())[::-1][:limit])


def routes(connect,account):
    router = APIRouter(prefix="/api/v1")
    lists,bodies = Cache(1_000_000),Cache(48_000_000)  # bytes; the API may use 512 MB in total

    @router.get("/tracks")
    async def library(request:Request,offset:int=Query(default=0,ge=0,le=100000),
                      lat:float|None=Query(default=None,ge=-90,le=90),lon:float|None=Query(default=None,ge=-180,le=180),
                      radius:int=Query(default=100,ge=20,le=2000),tz:str=Query(default="UTC",max_length=64),
                      place:str|None=Query(default=None,min_length=2,max_length=120),wide:bool=False):
        """Newest first, 100 per page: page with ?offset=100, 200, ... until fewer than 100 come back.
        With lat and lon: all stays within the radius ("When was I here?"), without private places.
        With place: places and addresses of that name, near lat and lon first (Germany, own server), or with wide
        from anywhere. It shares this path because the public Caddy only passes known ones on."""
        if (lat is None) != (lon is None):
            raise HTTPException(422)
        zone(tz)
        async with await connect() as db:
            await account(request,db)
            if lat is not None and place is None:
                await db.execute("SET LOCAL statement_timeout='15s'")
                return merge_visits(await (await db.execute(
                    "SELECT * FROM web1.visits_near(%s,%s,%s)",(lat,lon,radius))).fetchall(),tz)
            if place is None:
                return await (await db.execute("""SELECT track_id,min(first),sum(n)::bigint FROM (
                    SELECT track_id,min(recorded_at) first,count(*) n FROM web1.clean GROUP BY track_id
                    UNION ALL SELECT track_id,min(started),0 FROM web1.visible_events GROUP BY track_id) s
                    GROUP BY track_id ORDER BY 2 DESC NULLS LAST,1 LIMIT 100 OFFSET %s""",(offset,))).fetchall()
        # The database connection is back in the pool while Photon answers.
        try:
            return await search_places(place,lat,lon,wide)
        except (httpx.HTTPError,ValueError,KeyError):
            raise HTTPException(503) from None

    @router.get("/tracks/{track}")
    async def geometry(request:Request,track:UUID,quality:bool=False,segment:int|None=None,first:int|None=None,last:int|None=None):
        async with await connect() as db:
            await account(request,db)
            if quality:
                rows = await (await db.execute("""SELECT reason,ST_Y(geom),ST_X(geom),stamp,
                    p.altitude_m,p.estimate,p.dem_source,p.accuracy_m FROM web1.legs(%s) l
                    JOIN web1.points p ON p.track_id=%s AND p.segment_no=l.n AND p.seq=l.seqno
                    WHERE (%s::int IS NULL OR l.n=%s) AND (%s::int IS NULL OR l.seqno>=%s)
                    AND (%s::int IS NULL OR l.seqno<=%s)
                    ORDER BY n,seqno LIMIT 50001""",(track,track,segment,segment,first,first,last,last))).fetchall()
                if len(rows)>50000:
                    raise HTTPException(413)
                has_zones = (await (await db.execute("SELECT EXISTS(SELECT FROM web1.zones)")).fetchone())[0]
                return track_quality(rows, not has_zones)
            rows = await (await db.execute("""SELECT reason,ST_Y(geom),ST_X(geom),
               extract(epoch FROM stamp)*1000,height,dem_source FROM web1.legs(%s) l
               JOIN web1.points p ON p.track_id=%s AND p.segment_no=l.n AND p.seq=l.seqno
               ORDER BY n,seqno LIMIT 50001""",(track,track))).fetchall()
        if len(rows)>50000:
            raise HTTPException(413)
        groups = []
        for reason,y,x,t,h,source in rows:
            if reason or not groups:
                groups.append([])
            groups[-1].append([y,x,int(t),h,source])
        return groups

    @router.get("/records")
    async def years(request:Request,tz:str="UTC"):
        """Years with data (local years in tz), newest first: [year, points, events].
        Year 0 holds undated stays. Points in privacy zones are not counted."""
        zone(tz)
        async with await connect() as db:
            uid,_ = await account(request,db)
            await db.execute("SET LOCAL statement_timeout='30s'")
            base,marks = await versions(db)
            known = lists.get((uid,tz),base)
            if known:
                old,points,events = known
                points = dict(points)
                changed = [y for y in marks if marks[y]!=old.get(y)]
            else:
                points,changed = {},[None]
                events = dict(await (await db.execute(COUNT_EVENTS,{"tz":tz})).fetchall())
            for y in changed:
                points.update(await (await db.execute(COUNT_POINTS,{"y":y,"tz":tz})).fetchall())
        lists.put((uid,tz),base,(marks,points,events),2000)
        # Only years that /records/{year} serves: one impossible date must not stop the page from loading.
        return [[y,points.get(y,0),events.get(y,0)] for y in sorted(points.keys()|events.keys(),reverse=True)
                if y==0 or 1970<=y<=9998]

    @router.get("/records/{year}")
    async def year_records(request:Request,year:int,tz:str="UTC"):
        """Simplified stretches (max. 200 points each) and stays/activities of one local year in tz."""
        if year != 0 and not 1970<=year<=9998:
            raise HTTPException(422)
        # Stretches end at local midnight, so day, week and year totals use exact server distances.
        zone(tz)
        async with await connect() as db:
            uid,_ = await account(request,db)
            base,marks = await versions(db)
            # A new name must show at once but leaves the points alone, so it is no reason to drop the map's ways.
            names = {str(t):n for t,n in await (await db.execute(
                "SELECT track_id,name FROM web1.tracks WHERE name IS NOT NULL ORDER BY track_id")).fetchall()}
            version = (base,marks.get(year),tuple(names.items()))
            body = bodies.get((uid,year,tz),version)
            if body:
                return Response(body,media_type="application/json")
            await db.execute("SET LOCAL statement_timeout='60s'")
            tracks = [] if year==0 else await (await db.execute(SPANS,{"y":year,"tz":tz})).fetchall()
            events = await (await db.execute(EVENTS.format("started IS NULL" if year==0 else
                "started>=make_timestamptz(%(y)s,1,1,0,0,0,%(tz)s::text) AND started<make_timestamptz(%(y)s+1,1,1,0,0,0,%(tz)s::text)"),
                {"y":year,"tz":tz})).fetchall()
        body = JSONResponse(jsonable_encoder({"tracks":tracks,"events":events,
            "names":{t:names[t] for t in {str(row[0]) for row in tracks} if t in names}})).body
        bodies.put((uid,year,tz),version,body,len(body))
        return Response(body,media_type="application/json")

    @router.get("/tracks/{track}/points")
    async def points(request:Request,track:UUID,segment:int=Query(ge=0),first:int=Query(ge=0),last:int=Query(ge=0),
                     roads:bool=False):
        """Full resolution of one stretch for details, replay and export. With roads: laid onto the roads as the map
        shows it, with more points in between; the original where nothing fits."""
        if last<first or last-first>200000:
            raise HTTPException(413)
        async with await connect() as db:
            await account(request,db)
            await db.execute("SET LOCAL statement_timeout='20s'")
            rows = await (await db.execute("""SELECT ST_Y(position),ST_X(position),
               (extract(epoch FROM recorded_at)*1000)::bigint,coalesce(altitude_m,estimate),dem_source
               FROM web1.clean WHERE track_id=%s AND segment_no=%s AND seq BETWEEN %s AND %s
               ORDER BY seq""",(track,segment,first,last))).fetchall()
            if roads and rows:
                rows = lay(rows,await (await db.execute("SELECT * FROM web1.roads_of(%s,%s,%s,%s)",
                                                        (track,segment,rows[0][2],rows[-1][2]))).fetchall())
            return rows

    return router
