import os

import pytest
from fastapi.testclient import TestClient

from app import accounts
from app.api import create_app
from app.tiles import vector_simplify_tolerance

DB = pytest.mark.skipif(not os.getenv("WEB1_TEST_DB"), reason="requires disposable PostGIS")


@pytest.fixture
def client(tmp_path, monkeypatch):
    file = tmp_path / "key"
    file.write_bytes(os.urandom(64))
    monkeypatch.setenv("WEB1_KEY", str(file))
    with TestClient(create_app(), base_url=accounts.ORIGIN) as c:
        yield c


def test_vector_simplify_tolerance():
    assert vector_simplify_tolerance(3) > vector_simplify_tolerance(7)
    assert vector_simplify_tolerance(7) > vector_simplify_tolerance(10)
    assert vector_simplify_tolerance(10) > vector_simplify_tolerance(13)
    assert vector_simplify_tolerance(14) > 0
    assert vector_simplify_tolerance(15) == 0.0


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
        {"lat": 53.080, "lon": 8.800, "time": "2026-06-01T10:30:00Z"},
        {"lat": 53.550, "lon": 9.990, "time": "2026-06-01T11:30:00Z"},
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

    # Different year returns empty MVT.
    r_empty = client.get("/api/v1/map/vectors/6/33/20.mvt?year=2025")
    assert r_empty.status_code == 200 and r_empty.content == b""
