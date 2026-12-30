import asyncio
import math
import os
import re
import time
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app import accounts, tiles, weather
from app.api import create_app
from app.tiles import way_level

DB = pytest.mark.skipif(not os.getenv("WEB1_TEST_DB"), reason="requires disposable PostGIS")


@pytest.fixture
def client(tmp_path, monkeypatch):
    file = tmp_path / "key"
    file.write_bytes(os.urandom(64))
    monkeypatch.setenv("WEB1_KEY", str(file))
    with TestClient(create_app(), base_url=accounts.ORIGIN) as c:
        yield c


def test_way_level():
    assert [way_level(z) for z in (0, 5, 6, 9, 12, 14, 18)] == [5, 5, 8, 11, 13, 14, 14]


def lines(tile):
    """Lines of a vector tile as lists of (x, y) in tile units of 0..4096."""
    def fields(data):
        i = 0

        def varint():
            nonlocal i
            value = shift = 0
            while True:
                byte = data[i]
                i += 1
                value |= (byte & 127) << shift
                shift += 7
                if byte < 128:
                    return value
        while i < len(data):
            tag = varint()
            if tag & 7 == 2:
                size = varint()
                i += size
                yield tag >> 3, data[i-size:i]
            else:
                yield tag >> 3, varint()

    def numbers(data):
        value = shift = 0
        for byte in data:
            value |= (byte & 127) << shift
            shift += 7
            if byte < 128:
                yield value
                value = shift = 0
    out = []
    for _, layer in fields(tile):
        for name, feature in fields(layer):
            if name != 2:
                continue
            for part, data in fields(feature):
                if part != 4:
                    continue
                nums, x, y = numbers(data), 0, 0
                for command in nums:
                    if command & 7 == 1:
                        out.append([])
                    for _ in range(command >> 3):
                        dx, dy = next(nums), next(nums)
                        x += (dx >> 1) ^ -(dx & 1)
                        y += (dy >> 1) ^ -(dy & 1)
                        out[-1].append((x, y))
    return out


@DB
def test_vector_tiles_privacy_and_etag(client, monkeypatch):
    async def verify(token, since):
        return "password", "tiles", os.urandom(32)
    monkeypatch.setattr(accounts, "identity", verify)
    client.headers.update({"Origin": accounts.ORIGIN, "X-Web1": "1"})
    client.post("/api/v1/auth/challenge")
    assert client.post("/api/v1/auth/link", json={"confirm": True}).status_code == 200

    # Invalid zoom / year rejected before DB query.
    assert client.get("/api/v1/map/vectors/19/0/0.mvt").status_code == 422
    assert client.get("/api/v1/map/vectors/0/0/0.mvt?year=1800").status_code == 422

    # Pair device and upload a 3-point track Oldenburg -> Bremen -> Hamburg (2026).
    pair = client.post("/api/v1/devices/pairings").json()
    token = client.post("/api/v1/devices/claim", json={"code": pair["code"], "name": "mvt"}).json()["token"]
    client.post("/api/v1/devices/pairings/" + pair["id"] + "/confirm")
    assert client.post("/api/v1/devices/1/sync?enabled=true").status_code == 200
    app_hdr = {"Authorization": "Bearer " + token}
    pts = [
        {"lat": 53.140, "lon": 8.210, "time": "2026-06-01T10:00:00Z"},
        {"lat": 53.080, "lon": 8.800, "time": "2026-06-01T10:04:00Z"},
        {"lat": 53.550, "lon": 9.990, "time": "2026-06-01T10:08:00Z"},
    ]
    assert client.put("/api/v1/sync/tracks/12345678-0000-0000-0000-0000000000b1",
                      headers=app_hdr, json={"start": 0, "points": pts}).status_code == 200

    # Tile z=6, x=33, y=20 covers northern Germany (Oldenburg/Bremen/Hamburg).
    r = client.get("/api/v1/map/vectors/6/33/20.mvt?year=2026")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("application/vnd.mapbox-vector-tile")
    assert len(r.content) > 0
    etag = r.headers["etag"]

    # Conditional GET returns 304 Not Modified.
    r304 = client.get("/api/v1/map/vectors/6/33/20.mvt?year=2026", headers={"If-None-Match": etag})
    assert r304.status_code == 304

    # Whoever accepts it gets the same tile packed. A changed content is never "not modified".
    raw = client.get("/api/v1/map/vectors/6/33/20.mvt?year=2026", headers={"Accept-Encoding": "identity"})
    assert "content-encoding" not in raw.headers and raw.content == r.content
    assert client.get("/api/v1/map/vectors/6/33/20.mvt?year=2026",
                      headers={"If-None-Match": re.sub(r"-h\w+", "-h"+"0"*16, etag)}).status_code == 200

    # New points of this year leave the tiles of earlier years as they are, also their "-v".
    earlier = client.get("/api/v1/map/vectors/6/33/20.mvt?year=2024").headers["etag"]
    more = [{**p, "time": p["time"].replace("06-01", "06-02")} for p in pts]
    assert client.put("/api/v1/sync/tracks/12345678-0000-0000-0000-0000000000b2",
                      headers=app_hdr, json={"start": 0, "points": more}).status_code == 200
    assert client.get("/api/v1/map/vectors/6/33/20.mvt?year=2024").headers["etag"] == earlier
    assert client.get("/api/v1/map/vectors/6/33/20.mvt?year=2026").headers["etag"] != etag

    # Different year returns empty MVT.
    r_empty = client.get("/api/v1/map/vectors/6/33/20.mvt?year=2025")
    assert r_empty.status_code == 200 and r_empty.content == b""


@DB
def test_vector_lines_reach_borders_and_never_jump(client, monkeypatch):
    monkeypatch.setattr(tiles, "PATIENCE", 60)  # complete lines first, the short wait has its own part below
    async def verify(token, since):
        return "password", "borders", os.urandom(32)
    monkeypatch.setattr(accounts, "identity", verify)
    client.headers.update({"Origin": accounts.ORIGIN, "X-Web1": "1"})
    client.post("/api/v1/auth/challenge")
    assert client.post("/api/v1/auth/link", json={"confirm": True}).status_code == 200
    pair = client.post("/api/v1/devices/pairings").json()
    token = client.post("/api/v1/devices/claim", json={"code": pair["code"], "name": "mvt"}).json()["token"]
    client.post("/api/v1/devices/pairings/" + pair["id"] + "/confirm")
    assert client.post("/api/v1/devices/1/sync?enabled=true").status_code == 200

    # Tile 14/8565/5359: x 8.19580..8.21777 east. The way enters at the bottom from the west, leaves to the
    # west again, comes back further north 40 s later and stops there for an hour before it goes on.
    n = 2**14
    west, east = 8565/n*360-180, 8566/n*360-180
    north, south = (math.degrees(math.atan(math.sinh(math.pi*(1-2*y/n)))) for y in (5359, 5360))
    width, height = east-west, north-south
    way = [(-.5, .2, 0), (.5, .2, 100), (-.5, .3, 200), (-.5, .7, 300), (.5, .8, 400), (.6, .8, 4060), (1.5, .8, 4160)]
    pts = [{"lat": south+b*height, "lon": west+a*width,
            "time": (datetime(2026, 6, 1, 10, tzinfo=timezone.utc)+timedelta(seconds=t)).isoformat()} for a, b, t in way]
    sent = client.put("/api/v1/sync/tracks/12345678-0000-0000-0000-0000000000b2",
                      headers={"Authorization": "Bearer " + token}, json={"start": 0, "points": pts})
    assert sent.status_code == 200
    r = client.get("/api/v1/map/vectors/14/8565/5359.mvt")
    assert r.status_code == 200
    found = sorted(lines(r.content), key=lambda way: -way[0][1])
    # In and out at the bottom, in again further up, out to the east. Each part ends in the tile margin.
    edges = [sorted({p[0] for p in way}) for way in found]
    assert len(found) == 3, found
    assert edges[0][0] < 0 and 2000 < edges[0][-1] < 2100
    assert edges[1][0] < 0 and 2000 < edges[1][-1] < 2100
    assert 2400 < edges[2][0] < 2500 and edges[2][-1] > 4096
    # No straight line from the exit to the next entry, and none across the stop of an hour.
    assert max(y for _, y in found[1]) < min(y for _, y in found[0])

    # A track of thousands of short runs with pauses between them stays small: one feature, thinned per pixel.
    pts = []
    for i in range(6000):
        for step in (0, 60):
            pts.append({"lat": 48+(i % 80)*.0004+step*1e-6, "lon": 11+(i//80)*.0004+step*1e-6,
                        "time": (datetime(2026, 7, 1, tzinfo=timezone.utc)+timedelta(seconds=i*600+step)).isoformat()})
    for start in range(0, len(pts), 2000):
        sent = client.put("/api/v1/sync/tracks/12345678-0000-0000-0000-0000000000b3",
                          headers={"Authorization": "Bearer " + token}, json={"start": start, "points": pts[start:start+2000]})
        assert sent.status_code == 200, sent.text
    n = 2**8
    x, y = int((11+180)/360*n), int((1-math.asinh(math.tan(math.radians(48)))/math.pi)/2*n)
    r = client.get(f"/api/v1/map/vectors/8/{x}/{y}.mvt")
    assert r.status_code == 200 and 0 < len(lines(r.content)) < 1000 and len(r.content) < 20_000

    # The heat tiles carry a validator with the state of the data as well.
    heat = client.get("/api/v1/map/tiles/14/8565/5359")
    assert heat.status_code == 200 and "-v" in heat.headers["etag"]
    assert client.get("/api/v1/map/tiles/14/8565/5359",
                      headers={"If-None-Match": heat.headers["etag"]}).status_code == 304

    # A tile that a fast way crosses without a point in it shows the line: from 10:00 to 10:01, 10 tiles further.
    far = [{"lat": south+.5*height, "lon": west+a*width, "time": (datetime(2026, 6, 3, 10, tzinfo=timezone.utc)
            + timedelta(seconds=t)).isoformat()} for a, t in ((-20.5, 0), (-.5, 200), (-2.5, 220))]
    assert client.put("/api/v1/sync/tracks/12345678-0000-0000-0000-0000000000b4",
                      headers={"Authorization": "Bearer " + token}, json={"start": 0, "points": far}).status_code == 200
    r = client.get("/api/v1/map/vectors/14/8555/5359.mvt")
    assert r.status_code == 200 and len(lines(r.content)) == 1
    assert b"air" in r.content and b"cat" in r.content and b"dcol" in r.content
    # Period and time zone: the third of June only, unknown zones are refused.
    q = "?start=2026-06-04T00:00:00Z"
    assert client.get("/api/v1/map/vectors/14/8555/5359.mvt"+q).content == b""
    assert client.get("/api/v1/map/vectors/14/8555/5359.mvt?tz=Europe/Berlin").content
    assert client.get("/api/v1/map/vectors/14/8555/5359.mvt?tz=Nowhere").status_code == 422
    # A new privacy zone on the way takes the line out at once.
    zone = client.post("/api/v1/privacy", json={"lat": south+.5*height, "lon": west-10*width, "radius": 200})
    assert zone.status_code == 200
    assert client.get("/api/v1/map/vectors/14/8555/5359.mvt").content == b""

    # A live recording: new points do not hold up the map. It shows the lines so far and asks again soon.
    assert client.delete("/api/v1/privacy/"+zone.json()["id"]).status_code == 200
    url = "/api/v1/map/vectors/14/8555/5359.mvt"
    before = client.get(url)
    assert before.content and "-p" not in before.headers["etag"]
    real, runs = tiles.refresh, []

    async def slow(*args):
        runs.append(1)
        await asyncio.sleep(.6)
        await real(*args)
    monkeypatch.setattr(tiles, "refresh", slow)
    monkeypatch.setattr(tiles, "PATIENCE", .1)

    def record(track, day):
        points = [{**p, "time": p["time"].replace("2026-06-03", day)} for p in far]
        assert client.put("/api/v1/sync/tracks/12345678-0000-0000-0000-0000000000"+track,
                          headers={"Authorization": "Bearer " + token}, json={"start": 0, "points": points}).status_code == 200
    record("b5", "2026-06-04")
    # Another year does not wait at all.
    assert "-p" not in client.get(url+"?year=2025").headers["etag"] and not runs
    for _ in range(2):
        early = client.get(url, headers={"If-None-Match": before.headers["etag"]})
        assert early.status_code == 200 and early.content == before.content
        assert re.search(r"-v\d+-p[0-9a-f]{16}\"$", early.headers["etag"])
    assert len(runs) == 1
    for _ in range(100):  # the refresh goes on by itself
        time.sleep(.1)
        after = client.get(url, headers={"If-None-Match": early.headers["etag"]})
        if "-p" not in after.headers["etag"]:
            break
    assert after.status_code == 200 and len(lines(after.content)) == 2 and "-p" not in after.headers["etag"]
    # Hiding something is never put off, not even while a refresh for new points is running.
    record("b6", "2026-06-05")
    assert client.get(url).content == after.content
    zone = client.post("/api/v1/privacy", json={"lat": south+.5*height, "lon": west-10*width, "radius": 200})
    assert zone.status_code == 200 and client.get(url).content == b""
    monkeypatch.setattr(tiles, "refresh", real)

    # The background worker waits until an account has been quiet for a round, then leaves nothing to do.
    async def stale():
        async with await worker.connect() as db:
            await db.execute("SELECT set_config('web1.user_id',%s,true)", (str(owner),))
            return (await (await db.execute("SELECT count(*) FROM web1.stale_ways()")).fetchone())[0]

    async def owners():
        found = {}
        async with await worker.connect() as db:
            for (uid,) in await (await db.execute("SELECT owner_id FROM web1.map_versions()")).fetchall():
                await db.execute("SELECT set_config('web1.user_id',%s,true)", (str(uid),))
                found[uid] = (await (await db.execute("SELECT count(*) FROM web1.points")).fetchone())[0]
        return found
    worker = client.app.state.ways
    monkeypatch.setattr(tiles, "LARGE", 10000)
    assert client.delete("/api/v1/privacy/"+zone.json()["id"]).status_code == 200
    counts = client.portal.call(owners)
    owner = max(counts, key=counts.get)
    assert client.portal.call(stale) == 1
    worker.seen = {owner: -1}
    client.portal.call(worker.round)
    assert client.portal.call(stale) == 1
    client.portal.call(worker.round)
    assert client.portal.call(stale) == 0

    # Weather of past days is stored once per place and day.
    from datetime import date
    key = (53.14, 8.21, date(1999, 5, 1))
    assert client.portal.call(weather.store.get, key) is None
    client.portal.call(weather.store.put, key, {"temperature_2m": [1.5]})
    client.portal.call(weather.store.put, key, {"temperature_2m": [9]})
    assert client.portal.call(weather.store.get, key) == {"temperature_2m": [1.5]}
