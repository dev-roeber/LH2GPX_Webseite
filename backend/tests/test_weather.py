import asyncio
from datetime import date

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
