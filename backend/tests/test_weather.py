import asyncio
from datetime import date, datetime, timezone

import pytest
from fastapi import HTTPException

from app import weather


def route(hours, start=1767268800000.0, step=0.001):  # 2026-01-01 12:00 UTC
    return [[[53.0+i*step, 8.0, start+i*600000.0, 5.0] for i in range(hours*6+1)]]


def hours(**x):
    return {**{k: [1.26]*24 for k in weather.SHARED}, "weather_code": [61]*24, **x}


def test_stops_start_at_the_route_and_come_hourly_at_most():
    s = weather.stops(route(3))
    assert [m[0] for m in s] == [0, 3600, 7200, 10800]
    assert s[0][1] == 53.0 and s[-1][1] == pytest.approx(53.018)
    assert len(weather.stops(route(200))) == weather.STOPS
    assert len(weather.stops([[[53, 8, 0.0, None]]])) == 1 and weather.stops([]) == []


def test_daylight():
    noon, june = 1767268800, 1781956800  # 2026-01-01 and 2026-06-20, 12:00 UTC
    assert weather.daylight(53, 8, noon) == "day" and weather.daylight(53, 8, noon+12*3600) == "night"
    assert weather.daylight(53, 8, noon+3.25*3600) == "low"
    assert weather.daylight(69.6, 18.9, noon-3600) == "low"      # polar night in Tromsø: dusk at best
    assert weather.daylight(69.6, 18.9, june+12*3600-5000) != "night"  # midnight sun


def test_along_is_coarse_and_names_no_hour(monkeypatch):
    seen = []

    async def fake(lat, lon, day, miss=None):
        seen.append((lat, lon, day))
        return hours(visibility=[24140.0]*24, wind_direction_10m=[243]*24)
    monkeypatch.setattr(weather, "hourly", fake)
    out = asyncio.run(weather.along(route(3)))
    assert seen == [(53.0, 8.0, date(2026, 1, 1))]
    assert out["at"] == [0, 3600, 7200, 10800] and out["temperature_2m"] == [1]*4 and out["precipitation"] == [1.3]*4
    assert out["visibility"] == [24000]*4 and out["wind_direction_10m"] == [240]*4
    assert "time" not in out and set(out["light"]) <= {"day", "low", "night"}


def test_along_asks_for_few_places_and_never_returns_half(monkeypatch):
    calls = []

    async def fake(lat, lon, day, miss=None):
        calls.append(day)
        return hours()
    monkeypatch.setattr(weather, "hourly", fake)
    assert len(asyncio.run(weather.along(route(24*30)))["at"]) == weather.PLACES and len(calls) <= weather.PLACES

    async def broken(lat, lon, day, miss=None):
        raise HTTPException(502)
    monkeypatch.setattr(weather, "hourly", broken)
    assert asyncio.run(weather.along(route(3))) is None

    async def empty(lat, lon, day, miss=None):
        return hours(weather_code=[None]*24)
    monkeypatch.setattr(weather, "hourly", empty)
    assert asyncio.run(weather.along(route(3))) is None and asyncio.run(weather.along([])) is None


def test_hourly_asks_once_and_survives_a_restart(monkeypatch):
    """Requests at the same time share one upstream call; past days come from the database after a restart."""
    kept, calls, open_now, together = {}, [], [], []

    class Memory:
        async def get(self, key):
            return kept.get(key)

        async def put(self, key, values):
            kept[key] = values

    class Client:
        def __init__(self, **_):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *_):
            pass

        async def get(self, url, params):
            calls.append(url)
            open_now.append(url)
            await asyncio.sleep(.01)
            together.append(len(open_now))
            open_now.remove(url)
            body = {"datetime": ["2020-05-01T00:00:00Z"], "Kp": [2]} if "gfz" in url else {"hourly": {"temperature_2m": [1]*24}}
            return weather.httpx.Response(200, json=body, request=weather.httpx.Request("GET", url))
    monkeypatch.setattr(weather, "store", Memory())
    monkeypatch.setattr(weather.httpx, "AsyncClient", Client)
    monkeypatch.setattr(weather, "hourly_cache", weather.OrderedDict())
    monkeypatch.setattr(weather, "kp_cache", weather.OrderedDict())
    day, misses = date(2020, 5, 1), []

    async def many():
        return await asyncio.gather(*(weather.hourly(53.14, 8.21, day, lambda: misses.append(1)) for _ in range(5)))
    rows = asyncio.run(many())
    assert max(together) == 2  # weather and Kp index at the same time
    assert len(calls) == 2 and len(misses) == 1 and all(r["kp"][0] == 2 for r in rows)
    weather.hourly_cache.clear()
    assert asyncio.run(weather.hourly(53.14, 8.21, day))["temperature_2m"][0] == 1 and len(calls) == 2
    # The current day changes and is never stored.
    asyncio.run(weather.hourly(53.14, 8.21, datetime.now(timezone.utc).date()))
    assert len(kept) == 1


def test_weather_does_not_wait_for_a_silent_kp_service(monkeypatch):
    """GFZ out of reach: weather comes without the index, nobody asks again for ten minutes, later it is added."""
    asked, up = [], []

    class Client:
        def __init__(self, **kw):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return None

        async def get(self, url, params):
            asked.append("kp" if "gfz" in url else "weather")
            if "gfz" in url:
                if not up:
                    await asyncio.sleep(.1)
                    raise weather.httpx.ConnectTimeout("silent")
                return weather.httpx.Response(200, json={"datetime": ["2020-05-01T00:00:00Z", "2020-05-09T21:00:00Z"],
                                                         "Kp": [2, 7]}, request=weather.httpx.Request("GET", url))
            return weather.httpx.Response(200, json={"hourly": {"temperature_2m": [1]*24}},
                                          request=weather.httpx.Request("GET", url))
    monkeypatch.setattr(weather.httpx, "AsyncClient", Client)
    monkeypatch.setattr(weather, "store", weather.Store())
    monkeypatch.setattr(weather, "hourly_cache", weather.OrderedDict())
    monkeypatch.setattr(weather, "kp_cache", weather.OrderedDict())
    monkeypatch.setattr(weather, "KP_WAIT", .01)

    async def run():
        first = await weather.hourly(53.14, 8.21, date(2020, 5, 1))
        assert "kp" not in first and first["temperature_2m"][0] == 1
        await asyncio.sleep(.15)
        await weather.hourly(53.14, 8.21, date(2020, 5, 9))
        assert asked.count("kp") == 1
        up.append(1)
        month = date(2020, 5, 1)
        weather.kp_cache[month] = (0, weather.kp_cache[month][1])
        assert (await weather.hourly(53.14, 8.21, date(2020, 5, 1)))["kp"][1] == 2
        assert (await weather.hourly(53.14, 8.21, date(2020, 5, 9)))["kp"][23] == 7
        assert asked.count("kp") == 2 and asked.count("weather") == 2
    asyncio.run(run())
