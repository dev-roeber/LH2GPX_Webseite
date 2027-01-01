"""Hourly model weather for one place and UTC day, shared by the 3D map and public share links.

Only the server talks to Open-Meteo and GFZ Potsdam. Coordinates are rounded to
0.01° (about 1 km); answers are cached without any reference to an account."""
import asyncio
import math
import random
import time
from collections import OrderedDict
from datetime import date, datetime, timedelta, timezone

import httpx
import psycopg
from fastapi import HTTPException
from psycopg.types.json import Jsonb
from psycopg_pool import PoolTimeout

HOURLY = ("temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,rain,snowfall,snow_depth,"
          "wind_speed_10m,wind_gusts_10m,cloud_cover_low,cloud_cover_mid,cloud_cover_high,pressure_msl,visibility,"
          "wind_direction_10m,cloud_cover,weather_code")
hourly_cache = OrderedDict()
kp_cache = OrderedDict()  # first of the month: (valid until, {day: 24 values})
kp_running = {}
KP_WAIT = 1.5
running = {}  # one upstream request per place and day, however many ask at the same time
KEEP = 100000  # stored days, about 2 kB each


class Store:
    """Past days in the database (web1.weather), so that a restart does not ask for them again. Weather must
    also work without it: any database trouble only means asking Open-Meteo."""
    connect = None

    async def get(self, key):
        if not self.connect:
            return None
        try:
            async with await self.connect() as db:
                row = await (await db.execute("""SELECT values,used<current_date FROM web1.weather
                    WHERE lat=%s::real AND lon=%s::real AND day=%s""", key)).fetchone()
                if row and row[1]:
                    await db.execute("""UPDATE web1.weather SET used=current_date
                        WHERE lat=%s::real AND lon=%s::real AND day=%s""", key)
                return row and row[0]
        except (psycopg.Error, PoolTimeout, HTTPException, RuntimeError):
            return None

    async def put(self, key, values):
        if not self.connect:
            return
        try:
            async with await self.connect() as db:
                await db.execute("""INSERT INTO web1.weather(lat,lon,day,values) VALUES(%s,%s,%s,%s)
                    ON CONFLICT DO NOTHING""", (*key, Jsonb(values)))
                if random.random() < .01:  # the longest unused go first
                    await db.execute("""DELETE FROM web1.weather WHERE ctid IN
                        (SELECT ctid FROM web1.weather ORDER BY used DESC OFFSET %s)""", (KEEP,))
        except (psycopg.Error, PoolTimeout, HTTPException, RuntimeError):
            pass


store = Store()


async def kp_days(first):
    """Planetary Kp index (GFZ Potsdam, CC BY 4.0) for one month in a single question: 24 hourly values per UTC day.
    Kp is global, so one answer serves every place. GFZ sends no CORS header, hence the server fetch."""
    now = datetime.now(timezone.utc)
    after = (first+timedelta(days=31)).replace(day=1)
    params = dict(start=first.strftime("%Y-%m-%dT00:00:00Z"), end=(after-timedelta(days=1)).strftime("%Y-%m-%dT21:00:00Z"),
                  index="Kp")
    days = {}
    try:
        async with httpx.AsyncClient(timeout=12, trust_env=False) as client:
            response = await client.get("https://kp.gfz.de/app/json/", params=params)
            response.raise_for_status()
            body = response.json()
        for stamp, kp in zip(body.get("datetime", []), body.get("Kp", [])):
            if isinstance(kp, (int, float)) and 0 <= kp <= 9:
                days.setdefault(date.fromisoformat(stamp[:10]), {})[int(stamp[11:13])//3] = round(float(kp), 2)
    except (httpx.HTTPError, ValueError, KeyError, TypeError, IndexError, AttributeError):
        days = {}
    # While the source is out of reach nobody asks it again for ten minutes.
    final = days and after < now.date()-timedelta(days=30)
    kp_cache[first] = (time.monotonic()+(30*86400 if final else 3600 if days else 600),
                       {day: [slots.get(h//3) for h in range(24)] for day, slots in days.items()})
    if len(kp_cache) > 400:
        kp_cache.popitem(last=False)


async def kp_day(day):
    """Hourly Kp values for one UTC day, or None. Weather never waits long for it: GFZ was out of reach for a day
    on 31 December 2026, and every new place and day took six seconds."""
    first = day.replace(day=1)
    cached = kp_cache.get(first)
    if not cached or cached[0] <= time.monotonic():
        task = kp_running.get(first)
        if task is None:
            task = kp_running[first] = asyncio.create_task(kp_days(first))
            task.add_done_callback(lambda done: (kp_running.pop(first, None), done.cancelled() or done.exception()))
        await asyncio.wait({task}, timeout=KP_WAIT)
        cached = kp_cache.get(first)
    return cached[1].get(day) if cached else None


async def with_kp(day, values):
    """Adds the Kp index to stored weather that was fetched while GFZ did not answer."""
    if "kp" in values or day > datetime.now(timezone.utc).date():
        return values
    kp = await kp_day(day)
    return {**values, "kp": kp} if kp else values


async def hourly(lat, lon, day, miss=lambda: None):
    """Hourly values for one UTC day. miss() runs before an upstream call and may refuse it."""
    today = datetime.now(timezone.utc).date()
    if day > today+timedelta(days=14) or day < date(1940, 1, 1):
        raise HTTPException(422)
    key = (round(lat, 2), round(lon, 2), day)
    cached = hourly_cache.get(key)
    if cached and cached[0] > time.monotonic():
        hourly_cache.move_to_end(key)
        return await with_kp(day, cached[1])
    task = running.get(key)
    if task is None:
        archive = day < today-timedelta(days=6)
        values = await store.get(key) if archive else None
        if values:
            keep(key, 30*86400, values)
            return await with_kp(day, values)
        task = running.get(key)  # another request may have started while the database answered
    if task is None:
        miss()
        task = running[key] = asyncio.create_task(fetch(key, archive, today))
        task.add_done_callback(lambda done: (running.pop(key, None), done.cancelled() or done.exception()))
    # Whoever leaves early does not cancel the request for the others.
    return await asyncio.shield(task)


def keep(key, seconds, values):
    hourly_cache[key] = (time.monotonic()+seconds, values)
    if len(hourly_cache) > 5000:
        hourly_cache.popitem(last=False)


async def fetch(key, archive, today):
    lat, lon, day = key
    url = ("https://archive-api.open-meteo.com/v1/archive" if archive else "https://api.open-meteo.com/v1/forecast")
    params = dict(latitude=lat, longitude=lon, start_date=day.isoformat(), end_date=day.isoformat(),
                  timezone="GMT", hourly=HOURLY)
    async def weather():
        async with httpx.AsyncClient(timeout=12, trust_env=False) as client:
            response = await client.get(url, params=params)
            response.raise_for_status()
            return response.json()["hourly"]
    # Two services at the same time instead of one after the other.
    values, kp = await asyncio.gather(weather(), with_kp(day, {}), return_exceptions=True)
    if isinstance(values, (httpx.HTTPError, ValueError, KeyError)):
        raise HTTPException(502) from None
    for result in (values, kp):
        if isinstance(result, BaseException):
            raise result
    values = {**values, **kp}
    # Past days do not change any more; recent and future ones are refreshed hourly, and so are days the archive
    # does not have yet. A missing Kp index is added later by with_kp().
    complete = archive and any(v is not None for v in values.get("temperature_2m", []))
    keep(key, 30*86400 if complete else 3600, values)
    if complete:
        await store.put(key, values)
    return values


# What a shared route shows, and how coarsely: nobody should read the hour from it.
SHARED = {"temperature_2m": 0, "precipitation": 1, "snowfall": 1, "snow_depth": 2, "wind_speed_10m": 0,
          "wind_gusts_10m": 0, "wind_direction_10m": -1, "cloud_cover": -1, "cloud_cover_low": -1,
          "cloud_cover_mid": -1, "cloud_cover_high": -1, "visibility": -3, "weather_code": 0}
STOPS, PLACES = 24, 8


def daylight(lat, lon, epoch):
    """'day', 'low' (sun near the horizon) or 'night' at a place; good to about a degree."""
    days = epoch/86400-10957.5  # days since 2000-01-01 12:00 UTC
    mean = math.radians((357.529+.98560028*days) % 360)
    sun = math.radians((280.459+.98564736*days+1.915*math.sin(mean)+.02*math.sin(2*mean)) % 360)
    tilt = math.radians(23.439)
    height = math.asin(math.sin(tilt)*math.sin(sun))
    right = math.atan2(math.cos(tilt)*math.sin(sun), math.cos(sun))
    hour = math.radians((280.46061837+360.98564736629*days+lon) % 360)-right
    phi = math.radians(lat)
    up = math.degrees(math.asin(math.sin(phi)*math.sin(height)+math.cos(phi)*math.cos(height)*math.cos(hour)))
    return "day" if up > 10 else "low" if up > -4 else "night"


def stops(groups):
    """Up to STOPS moments along a route ([[lat, lon, epoch_ms, ...], ...] per segment), at most one per hour."""
    points = [p for seg in groups for p in seg]
    if not points:
        return []
    start, end = points[0][2], points[-1][2]
    count = max(1, min(STOPS, math.ceil((end-start)/3600000)+1))
    out, at = [], 0
    for k in range(count):
        want = start+(end-start)*k/max(1, count-1)
        while at < len(points)-1 and points[at+1][2] <= want:
            at += 1
        out.append((round((want-start)/1000), points[at][0], points[at][1], want/1000))
    return out


async def along(groups):
    """Frozen weather for a shared route, or None when any part is missing: never half a day of guesses."""
    moments = stops(groups)
    if not moments:
        return None

    def place(m):
        return round(m[1], 1), round(m[2], 1), datetime.fromtimestamp(m[3], timezone.utc).date()
    if len({place(m) for m in moments}) > PLACES:
        moments = [moments[round(k*(len(moments)-1)/(PLACES-1))] for k in range(PLACES)]
    wanted = {}
    for m in moments:
        wanted.setdefault(place(m), (m[1], m[2], place(m)[2]))
    try:
        found = dict(zip(wanted, await asyncio.gather(*(hourly(*w) for w in wanted.values())), strict=True))
        out = {"at": [m[0] for m in moments], "light": [daylight(*m[1:]) for m in moments]}
        # The nearest full hour, but never one of the next day: that would need another request.
        hours = [min(23, round(m[3] % 86400/3600)) for m in moments]
        for name, digits in SHARED.items():
            row = [found[place(m)][name][h] for m, h in zip(moments, hours, strict=True)]
            out[name] = [None if v is None else round(v, digits) if digits > 0 else int(round(v, digits)) for v in row]
    except (HTTPException, KeyError, IndexError, TypeError):
        return None
    if all(v is None for v in out["weather_code"]):
        return None
    return out
