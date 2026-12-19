import asyncio
import math
import time
from collections import OrderedDict
from datetime import date, datetime, timedelta, timezone
from io import BytesIO
from uuid import UUID

import httpx
from fastapi import APIRouter, HTTPException, Query, Request
from PIL import Image
from pydantic import BaseModel, Field, StrictBool

from .accounts import peer


class Weather(BaseModel):
    consent: StrictBool
    lat: float = Field(ge=-90,le=90)
    lon: float = Field(ge=-180,le=180)


class Tile(BaseModel):
    consent: StrictBool
    z: int = Field(ge=0,le=14)
    x: int = Field(ge=0)
    y: int = Field(ge=0)


def terrain(data, tile):
    with Image.open(BytesIO(data),formats=["PNG"]) as img:
        if img.size!=(256,256):
            raise ValueError
        rgb = img.convert("RGB")
    grid = []
    for y in range(0,256,8):
        row = []
        for x in range(0,256,8):
            r,g,b = rgb.getpixel((x,y))
            row.append(r*256+g+b/256-32768)
        grid.append(row)

    def coordinates(x,y):
        n = 2**tile.z
        return [360*(tile.x+(8*x+.5)/256)/n-180,
                math.degrees(math.atan(math.sinh(math.pi*(1-2*(tile.y+(8*y+.5)/256)/n))))]

    lines = []
    for y in range(31):
        for x in range(31):
            pts = [(x,y),(x+1,y),(x+1,y+1),(x,y+1)]
            heights = [grid[j][i] for i,j in pts]
            for level in range(math.ceil(min(heights)/100)*100,math.ceil(max(heights)/100)*100,100):
                crossings = []
                for i in range(4):
                    a,b = heights[i-1],heights[i]
                    if (a<=level<b) or (b<=level<a):
                        f = (level-a)/(b-a)
                        crossings.append(coordinates(*(v+f*(w-v) for v,w in zip(pts[i-1],pts[i], strict=False))))
                for i in range(0,len(crossings),2):
                    lines.append([level,*crossings[i:i+2]])
                    if len(lines)>6000:
                        raise ValueError
    return dict(metres=grid,corners=[coordinates(0,0),coordinates(31,31)],contours=lines)


def terrain_routes(connect, account, guard):
    router = APIRouter(prefix="/api/v1")
    cache = OrderedDict()
    terrain_lock = asyncio.Semaphore(2)
    elevation_lock = asyncio.Semaphore(4)

    async def external(request, query, weather):
        guard(request)
        if not query.consent:
            raise HTTPException(403)
        async with await connect() as db:
            uid, _ = await account(request,db)
        if weather:
            params = dict(latitude=round(query.lat,1),longitude=round(query.lon,1),
                          current="temperature_2m,weather_code,wind_speed_10m")
            url = "https://api.open-meteo.com/v1/forecast"
        else:
            if max(query.x,query.y)>=2**query.z:
                raise HTTPException(422)
            params = {}
            url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{query.z}/{query.x}/{query.y}.png"
        key = (uid,url,tuple(params.items()))
        cached = cache.get(key)
        if cached and cached[0]>time.monotonic():
            return cached[1]
        try:
            async with httpx.AsyncClient(timeout=6,trust_env=False) as client:
                async with client.stream("GET",url,params=params) as response:
                    response.raise_for_status()
                    data = bytearray()
                    async for chunk in response.aiter_bytes():
                        data.extend(chunk)
                        if len(data)>1024**2:
                            raise ValueError
            if weather:
                import json
                result = {"current":json.loads(data)["current"],"source":"Open-Meteo"}
            else:
                async with terrain_lock:
                    result = await asyncio.to_thread(terrain,data,query)
        except (httpx.HTTPError,ValueError,KeyError,OSError):
            raise HTTPException(502) from None
        cache[key] = (time.monotonic()+900,result)
        if len(cache)>12:
            cache.popitem(last=False)
        return result

    hourly_cache = OrderedDict()
    kp_cache = OrderedDict()

    async def kp_day(day):
        """Planetary Kp index (GFZ Potsdam, CC BY 4.0) for one UTC day as 24 hourly values; None when unavailable.
        Kp is global, so one answer serves every place. GFZ sends no CORS header, hence the server fetch."""
        cached = kp_cache.get(day)
        if cached and cached[0] > time.monotonic():
            return cached[1]
        start = datetime(day.year, day.month, day.day, tzinfo=timezone.utc)
        params = dict(start=start.strftime("%Y-%m-%dT%H:%M:%SZ"),
                      end=(start+timedelta(hours=21)).strftime("%Y-%m-%dT%H:%M:%SZ"), index="Kp")
        values = None
        try:
            async with httpx.AsyncClient(timeout=6, trust_env=False) as client:
                response = await client.get("https://kp.gfz.de/app/json/", params=params)
                response.raise_for_status()
                body = response.json()
            slots = {}
            for stamp, kp in zip(body.get("datetime", []), body.get("Kp", [])):
                if isinstance(kp, (int, float)) and 0 <= kp <= 9:
                    slots[int(stamp[11:13])//3] = round(float(kp), 2)
            if slots:
                values = [slots.get(h//3) for h in range(24)]
        except (httpx.HTTPError, ValueError, KeyError, TypeError, IndexError):
            values = None
        old = day < datetime.now(timezone.utc).date()-timedelta(days=30)
        kp_cache[day] = (time.monotonic()+(30*86400 if old and values else 3600), values)
        if len(kp_cache) > 2000:
            kp_cache.popitem(last=False)
        return values
    HOURLY = ("temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,rain,snowfall,snow_depth,"
              "wind_speed_10m,wind_gusts_10m,cloud_cover_low,cloud_cover_mid,cloud_cover_high,pressure_msl,visibility,"
              "wind_direction_10m,cloud_cover,weather_code")

    @router.get("/weather/day")
    async def weather_day(request: Request, lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180),
                          day: date = Query()):
        """Hourly model values for one UTC day, fetched by the server so Open-Meteo never sees the visitor.
        Coordinates are rounded to 0.01° (about 1 km); answers are shared and cached."""
        if request.headers.get("x-web1") != "1":
            raise HTTPException(403)
        today = datetime.now(timezone.utc).date()
        if day > today+timedelta(days=14) or day < date(1940, 1, 1):
            raise HTTPException(422)
        key = (round(lat, 2), round(lon, 2), day)
        cached = hourly_cache.get(key)
        if cached and cached[0] > time.monotonic():
            hourly_cache.move_to_end(key)
            return cached[1]
        limit(request)
        archive = day < today-timedelta(days=6)
        url = ("https://archive-api.open-meteo.com/v1/archive" if archive else "https://api.open-meteo.com/v1/forecast")
        params = dict(latitude=key[0], longitude=key[1], start_date=day.isoformat(), end_date=day.isoformat(),
                      timezone="GMT", hourly=HOURLY)
        try:
            async with httpx.AsyncClient(timeout=12, trust_env=False) as client:
                response = await client.get(url, params=params)
                response.raise_for_status()
                hourly = response.json()["hourly"]
        except (httpx.HTTPError, ValueError, KeyError):
            raise HTTPException(502) from None
        if day <= today:
            kp = await kp_day(day)
            if kp:
                hourly = {**hourly, "kp": kp}
        # Past days do not change any more; recent and future ones are refreshed hourly.
        hourly_cache[key] = (time.monotonic()+(30*86400 if archive else 3600), hourly)
        if len(hourly_cache) > 5000:
            hourly_cache.popitem(last=False)
        return hourly

    calls = {}

    def limit(request):
        # Upstream calls per client IP (cache hits are free): 60 a minute.
        now = time.monotonic()
        source = peer(request)
        if len(calls) >= 4096 and source not in calls:
            for k in [k for k, v in calls.items() if v[1] <= now]:
                del calls[k]
            if len(calls) >= 4096:
                raise HTTPException(429)
        count, expiry = calls.get(source, (0, 0))
        if now >= expiry:
            count, expiry = 0, now+60
        if count >= 60:
            raise HTTPException(429)
        calls[source] = (count+1, expiry)

    @router.post("/weather")
    async def weather(request:Request, query:Weather):
        return await external(request,query,True)

    @router.post("/terrain")
    async def dem(request:Request, query:Tile):
        return await external(request,query,False)

    @router.get("/tracks/{track}/profile")
    async def profile(request:Request, track:UUID):
        async with await connect() as db:
            await account(request,db)
            rows = await (await db.execute("SELECT l.metres,l.height,l.reason,p.dem_source FROM web1.legs(%s) l JOIN web1.points p ON p.track_id=%s AND p.segment_no=l.n AND p.seq=l.seqno ORDER BY l.n,l.seqno LIMIT 50001",(track,track))).fetchall()
        if len(rows)>50000:
            raise HTTPException(413)
        offset = 0
        result = []
        for d,h,reason,source in rows:
            offset += d
            result.append([offset,h,bool(reason),source])
        return result

    @router.post("/elevation")
    async def heights(request:Request):
        guard(request)
        if request.headers.get("x-elevation-consent") != "1":
            raise HTTPException(403)
        import json
        from .elevation import batch
        data = bytearray()
        async for part in request.stream():
            if len(data)+len(part)>128*1024:
                raise HTTPException(413)
            data.extend(part)
        try:
            async with elevation_lock:
                return await asyncio.to_thread(batch,json.loads(data))
        except (ValueError,TypeError,RecursionError):
            raise HTTPException(422) from None

    return router
