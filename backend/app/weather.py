"""Hourly model weather for one place and UTC day, shared by the 3D map and public share links.

Only the server talks to Open-Meteo and GFZ Potsdam. Coordinates are rounded to
0.01° (about 1 km); answers are cached without any reference to an account."""
import asyncio
import math
import time
from collections import OrderedDict
from datetime import date, datetime, timedelta, timezone

import httpx
from fastapi import HTTPException

HOURLY = ("temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,rain,snowfall,snow_depth,"
          "wind_speed_10m,wind_gusts_10m,cloud_cover_low,cloud_cover_mid,cloud_cover_high,pressure_msl,visibility,"
          "wind_direction_10m,cloud_cover,weather_code")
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


async def hourly(lat, lon, day, miss=lambda: None):
    """Hourly values for one UTC day. miss() runs before an upstream call and may refuse it."""
    today = datetime.now(timezone.utc).date()
    if day > today+timedelta(days=14) or day < date(1940, 1, 1):
        raise HTTPException(422)
    key = (round(lat, 2), round(lon, 2), day)
    cached = hourly_cache.get(key)
    if cached and cached[0] > time.monotonic():
        hourly_cache.move_to_end(key)
        return cached[1]
    miss()
    archive = day < today-timedelta(days=6)
    url = ("https://archive-api.open-meteo.com/v1/archive" if archive else "https://api.open-meteo.com/v1/forecast")
    params = dict(latitude=key[0], longitude=key[1], start_date=day.isoformat(), end_date=day.isoformat(),
                  timezone="GMT", hourly=HOURLY)
    try:
        async with httpx.AsyncClient(timeout=12, trust_env=False) as client:
            response = await client.get(url, params=params)
            response.raise_for_status()
            values = response.json()["hourly"]
    except (httpx.HTTPError, ValueError, KeyError):
        raise HTTPException(502) from None
    if day <= today:
        kp = await kp_day(day)
        if kp:
            values = {**values, "kp": kp}
    # Past days do not change any more; recent and future ones are refreshed hourly.
    hourly_cache[key] = (time.monotonic()+(30*86400 if archive else 3600), values)
    if len(hourly_cache) > 5000:
        hourly_cache.popitem(last=False)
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
