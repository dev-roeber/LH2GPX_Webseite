import importlib.util
import json
import os
import socketserver
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import accounts
from app.api import create_app
from app.roads import Roads, lay, lines

spec = importlib.util.spec_from_file_location("ops_roads", Path(__file__).parents[1]/"ops/roads.py")
ops = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ops)
NOON = 1717243200000  # 2024-06-01 12:00Z


def encode(line):
    out, last = "", [0, 0]
    for point in line:
        for k in (0, 1):
            value = round(point[k]*1e6)
            d, last[k] = value-last[k], value
            d = ~(d << 1) if d < 0 else d << 1
            while d >= 32:
                out += chr((32 | d & 31)+63)
                d >>= 5
            out += chr(d+63)
    return out


class Valhalla:
    """A single road around a corner: east along 53.0, then north along 8.01."""
    road = [(53.0, 8.0), (53.0, 8.005), (53.0, 8.01), (53.005, 8.01), (53.01, 8.01)]

    def trace_attributes(self, text):
        shape = json.loads(text)["shape"]
        if shape[0]["lat"] > 60:
            raise RuntimeError("no road")
        points = []
        for p in shape:
            lat, lon = (53.0, p["lon"]) if p["lat"] < 53.002 else (p["lat"], 8.01)
            points.append(dict(type="matched", lat=lat, lon=lon, edge_index=0 if lat == 53.0 else 1,
                               distance_from_trace_point=ops.metres((p["lat"], p["lon"]), (lat, lon))))
        return json.dumps(dict(shape=encode(self.road), matched_points=points, edges=[
            dict(begin_shape_index=0, end_shape_index=2), dict(begin_shape_index=2, end_shape_index=4)]))


def test_decode_and_simplify():
    road = [(53.123456, -8.5), (-10.0, 179.999999)]
    assert ops.decode(encode(road)) == road
    assert ops.simplify([(53, 8), (53, 8.001), (53.0000001, 8.002), (53.001, 8.002)]) == [(53, 8), (53.0000001, 8.002), (53.001, 8.002)]


def test_legs_follow_the_corner():
    points = [[53.0001, 8.002, NOON], [53.008, 8.0101, NOON+60000], [53.009, 8.03, NOON+120000]]
    (ok, line), (off, rest) = ops.match(Valhalla(), "car", points)
    assert ok and not off  # the last point is far from the road
    assert [p[:2] for p in line] == [[53.0, 8.002], [53.0, 8.01], [53.008, 8.01]]
    assert line[0][2] == NOON and NOON+20000 < line[1][2] < NOON+30000 and line[2][2] == NOON+60000
    assert rest == [[53.008, 8.01, NOON+60000], [53.009, 8.03, NOON+120000]]
    # Nobody walks that far in ten seconds; and no road at all.
    assert not ops.match(Valhalla(), "walk", [[53, 8.002, NOON], [53.008, 8.01, NOON+10000]])[0][0]
    assert ops.match(Valhalla(), "car", [[61, 8, 0], [61, 9, 1]]) == [[False, [[61, 8, 0], [61, 9, 1]]]]


def test_lines_by_hour():
    a, b, c = [53, 8, NOON-60000], [53, 8.01, NOON], [53, 8.02, NOON+60000]
    assert lines([[True, [a, b]], [False, [b, c]]]) == [[NOON-60000, NOON, f"LINESTRING M(8.000000 53.000000 {NOON-60000},8.010000 53.000000 {NOON})"]]


def test_lay_keeps_times_and_heights():
    rows = [(53, 8+i*.01, i*60000, 100+i*10, None) for i in range(5)]
    laid = [(60000, 180000, [[53.1, 8.01, 60000], [53.1, 8.015, 90000], [53.1, 8.02, 120000], [53.1, 8.03, 180000]])]
    out = lay(rows, laid)
    assert [r[2] for r in out] == [0, 60000, 90000, 120000, 180000, 240000]
    assert [r[3] for r in out] == [100, 110, 115, 120, 130, 140] and out[2][0] == 53.1
    assert [r[2] for r in lay(rows[2:], laid)] == [120000, 180000, 240000]  # the day begins within an hour
    assert lay(rows, []) == rows


@pytest.mark.skipif(not os.getenv("WEB1_TEST_DB"), reason="requires disposable PostGIS")
def test_roads(tmp_path, monkeypatch):
    key, sock = tmp_path/"key", str(tmp_path/"r.sock")
    key.write_bytes(os.urandom(64))
    monkeypatch.setenv("WEB1_KEY", str(key))
    monkeypatch.setenv("WEB1_ROADS", sock)

    async def verify(token, since):
        return "password", "roads", os.urandom(32)
    monkeypatch.setattr(accounts, "identity", verify)
    monkeypatch.setattr(ops.Handler, "actor", Valhalla())
    monkeypatch.setattr(ops.Handler, "net", "test")
    server = socketserver.UnixStreamServer(sock, ops.Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        with TestClient(create_app(), base_url=accounts.ORIGIN) as client:
            client.headers.update({"Origin": accounts.ORIGIN, "X-Web1": "1"})
            client.post("/api/v1/auth/challenge")
            assert client.post("/api/v1/auth/link", json={"confirm": True}).status_code == 200
            pair = client.post("/api/v1/devices/pairings").json()
            token = client.post("/api/v1/devices/claim", json={"code": pair["code"], "name": "road"}).json()["token"]
            client.post("/api/v1/devices/pairings/"+pair["id"]+"/confirm")
            assert client.post("/api/v1/devices/1/sync?enabled=true").status_code == 200
            start = datetime(2024, 6, 1, 12, tzinfo=timezone.utc)
            points = [dict(lat=lat, lon=lon, time=(start+timedelta(minutes=i)).isoformat())
                      for i, (lat, lon) in enumerate([(53.0001, 8.001), (53.0001, 8.006), (53.006, 8.0101), (53.0095, 8.0101)])]
            sent = client.put("/api/v1/sync/tracks/12345678-0000-0000-0000-0000000000d1", headers={"Authorization": "Bearer "+token},
                              json={"start": 0, "points": points})
            assert sent.status_code == 200
            row = client.get("/api/v1/records/2024").json()["tracks"][0]
            url = f"/api/v1/tracks/{row[0]}/points?segment={row[1]}&first={row[2]}&last={row[3]}"
            raw = client.get(url).json()
            assert client.get(url+"&roads=true").json() == raw
            roads = Roads(client.app.state.roads.connect)
            client.portal.call(roads.round)
            laid = client.get(url+"&roads=true").json()
            assert len(laid) == len(raw)+1 and [53.0, 8.01] in [p[:2] for p in laid]
            assert client.get(url).json() == raw and client.get("/api/v1/records/2024").json()["tracks"][0] == row
            assert client.put("/api/v1/settings", json={"roads": False}).status_code == 200
            assert client.get(url+"&roads=true").json() == raw
    finally:
        server.shutdown()


def test_lay_keeps_recorded_points_when_no_laid_point_falls_into_the_stretch():
    rows = [(53.0, 8.0, 1000, 5.0, "gps"), (53.1, 8.1, 2000, 6.0, "gps")]
    assert lay(rows, [(0, 9000, [(53.0, 8.0, 0), (53.2, 8.2, 9000)])]) == rows


def test_one_failing_account_does_not_hold_up_the_others(monkeypatch, tmp_path):
    import asyncio
    sock = tmp_path/"roads.sock"
    sock.touch()
    monkeypatch.setenv("WEB1_ROADS", str(sock))
    done = []

    class Db:
        async def __aenter__(self): return self
        async def __aexit__(self, *_): return None
        async def execute(self, *_): return self
        async def fetchall(self): return [("a", 1), ("b", 1)]

    class Net:
        def __init__(self, **_): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *_): return None
        async def get(self, _): return self
        def raise_for_status(self): return self
        def json(self): return {"net": "test"}

    async def connect(): return Db()

    async def account(client, uid, net):
        if uid == "a":
            raise ValueError
        done.append(uid)

    monkeypatch.setattr("app.roads.httpx.AsyncClient", Net)
    monkeypatch.setattr("app.roads.httpx.AsyncHTTPTransport", lambda **_: None)
    roads = Roads(connect)
    monkeypatch.setattr(roads, "account", account)
    asyncio.run(roads.round())
    assert done == ["b"] and roads.done == {"b": 1}
