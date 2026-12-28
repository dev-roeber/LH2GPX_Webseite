import io
import json
import os

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app import accounts
from app.api import create_app
from app.sync import SYNC_HEAVY_LIMIT, SYNC_LIMIT, cursor

DB = pytest.mark.skipif(not os.getenv("WEB1_TEST_DB"), reason="requires disposable PostGIS")


@pytest.fixture
def client(tmp_path, monkeypatch):
    file = tmp_path / "key"
    file.write_bytes(os.urandom(64))
    monkeypatch.setenv("WEB1_KEY", str(file))
    with TestClient(create_app(), base_url=accounts.ORIGIN) as c:
        yield c


def test_cursor():
    assert SYNC_LIMIT >= 1200 and SYNC_HEAVY_LIMIT >= 1200
    assert cursor("")[0] == 0
    assert cursor("12.track.12345678-0000-0000-0000-000000000001")[:2] == (12, "track")
    for bad in ("x", "1.user.12345678-0000-0000-0000-000000000001", "a.track.x"):
        with pytest.raises(Exception):
            cursor(bad)


def fixes(start, n, lat=53.1):
    return [{"lat": lat+(start+i)/1e4, "lon": 8.2, "time": f"2026-05-01T10:{start+i:02d}:00Z"} for i in range(n)]


@DB
def test_sync(client, monkeypatch):
    async def verify(token, since):
        return "password", "sync", os.urandom(32)
    monkeypatch.setattr(accounts, "identity", verify)
    client.headers.update({"Origin": accounts.ORIGIN, "X-Web1": "1"})
    client.post("/api/v1/auth/challenge")
    assert client.post("/api/v1/auth/link", json={"confirm": True}).status_code == 200
    pair = client.post("/api/v1/devices/pairings").json()
    token = client.post("/api/v1/devices/claim", json={"code": pair["code"], "name": "phone"}).json()["token"]
    client.post("/api/v1/devices/pairings/"+pair["id"]+"/confirm")
    app = {"Authorization": "Bearer "+token}

    def pull(after=""):
        r = client.get("/api/v1/sync/changes", params={"after": after}, headers=app)
        assert r.status_code == 200, r.text
        return r.json()

    # Pairing alone does not allow sync; the owner switches it on per device.
    assert client.get("/api/v1/sync/changes", headers=app).status_code == 401
    assert client.post("/api/v1/devices/1/sync?enabled=true").json() == {"sync": True}
    first = pull()
    assert first["changes"] == [] and first["more"] is False
    assert client.get("/api/v1/sync/changes?include_imports=true",headers=app).json()["imports"] == []

    # Upload is idempotent: a resent part stores nothing new.
    client_id = "12345678-0000-0000-0000-0000000000a1"
    up = client.put("/api/v1/sync/tracks/"+client_id, headers=app, json={"start": 0, "points": fixes(0, 3)}).json()
    assert up["stored"] == 3
    assert client.put("/api/v1/sync/tracks/"+client_id, headers=app,
                      json={"start": 0, "points": fixes(0, 3)}).json() == {"track": up["track"], "stored": 0}
    assert client.put("/api/v1/sync/tracks/"+client_id, headers=app,
                      json={"start": 3, "points": fixes(3, 2)}).json()["stored"] == 2
    # A fix without a satellite time never blocks the rest of the batch.
    odd = [{**fixes(9, 1)[0], "time": t} for t in ("0001-01-01T00:00:00Z", "2999-01-01T00:00:00Z")]
    assert client.put("/api/v1/sync/tracks/"+client_id, headers=app,
                      json={"start": 5, "points": odd}).json()["stored"] == 0
    conflict = fixes(0, 3)
    conflict[0]["lat"] += 0.01
    assert client.put("/api/v1/sync/tracks/"+client_id+"?strict=true", headers=app,
                      json={"start":0,"points":conflict}).status_code == 409
    assert client.put("/api/v1/sync/tracks/"+client_id+"?strict=true", headers=app,
                      json={"start":0,"points":fixes(0,3)}).json()["stored"] == 0
    feed = pull(first["cursor"])
    [track] = feed["changes"]
    assert track["kind"] == "track" and track["client"] == client_id and track["points"] == 5
    assert pull(feed["cursor"])["changes"] == []
    pts = client.get("/api/v1/sync/tracks/"+up["track"]+"/points", headers=app).json()
    assert [p[1] for p in pts] == [0, 1, 2, 3, 4]
    bulk = client.get("/api/v1/sync/tracks/00000000-0000-0000-0000-000000000000/points", headers=app)
    assert bulk.headers["content-encoding"] == "gzip"
    raw = client.get("/api/v1/sync/tracks/00000000-0000-0000-0000-000000000000/points",
                     headers={**app, "Accept-Encoding": "gzip;q=0"})
    assert "content-encoding" not in raw.headers and raw.content == bulk.content
    [line] = [json.loads(x) for x in bulk.text.splitlines()]
    assert line["track"] == up["track"] and [p[1] for p in line["points"]] == [0, 1, 2, 3, 4]

    # Photo taken in the app, with its location; the website sees it too.
    jpeg = io.BytesIO()
    Image.new("RGB", (40, 30), "red").save(jpeg, "JPEG")
    url = "/api/v1/sync/photos/12345678-0000-0000-0000-0000000000b1"
    params = {"taken": "2026-05-01T10:02:00+02:00", "lat": 53.1, "lon": 8.2}
    shot = client.post(url, params=params, content=jpeg.getvalue(), headers=app).json()
    assert shot["duplicate"] is False
    assert client.post(url, params=params, content=jpeg.getvalue(), headers=app).json()["duplicate"]
    assert client.get("/api/v1/sync/photos/"+shot["id"], headers=app).headers["content-type"] == "image/jpeg"
    located = client.get("/api/v1/photos", params={"located": True}).json()
    assert [(p["id"], p["lat"], p["lon"]) for p in located] == [(shot["id"], 53.1, 8.2)]

    # Consume the photo first, so that only a zone change can re-emit it.
    feed = pull(feed["cursor"])
    assert [entry["kind"] for entry in feed["changes"]] == ["photo"]
    before_zone = feed["cursor"]
    # Settings merge and a privacy zone made in the app.
    assert client.put("/api/v1/sync/settings", headers=app, json={"units": "km"}).status_code == 200
    assert client.put("/api/v1/settings", json={"theme": "dark"}).status_code == 200
    assert client.get("/api/v1/settings").json()["data"] == {"units": "km", "theme": "dark"}
    zone = client.post("/api/v1/sync/zones", headers=app, json={"lat": 53.1, "lon": 8.2, "radius": 25}).json()
    circle = {"lat": 53.1, "lon": 8.2, "radius": 25}
    assert client.post("/api/v1/sync/zones", headers=app, json=circle).json() == zone
    assert client.post("/api/v1/privacy", json=circle).json() == zone
    assert len(client.get("/api/v1/privacy").json()) == 1
    assert client.get("/api/v1/photos", params={"located": True}).json() == []  # hidden by privacy zone on map too
    feed = pull(feed["cursor"])
    after = before_zone
    collected = []
    for _ in range(6):
        page = client.get("/api/v1/sync/changes", params={"after": after, "limit": 1}, headers=app).json()
        assert len(page["changes"]) <= 1
        collected.extend(page["changes"])
        after = page["cursor"]
        if not page["more"]:
            break
    assert collected == feed["changes"]
    kinds = {c["kind"]: c for c in feed["changes"]}
    assert set(kinds) == {"photo", "settings", "zone", "track"}  # the zone hides points of the track
    assert kinds["photo"]["lat"] is None  # photo lies in the zone: no location leaves the server
    assert kinds["settings"]["data"] == {"units": "km", "theme": "dark"}
    assert kinds["track"]["points"] == 2

    # Deletions reach the app as tombstones, also when made on the website; photo location returns.
    client.delete("/api/v1/privacy/"+zone["id"])
    assert client.delete("/api/v1/sync/tracks/"+up["track"], headers=app).json() == {"deleted": True}
    feed = pull(feed["cursor"])
    gone = {c["kind"]: c["deleted"] for c in feed["changes"]}
    assert gone["zone"] is True and gone["track"] is True
    assert any(c["kind"] == "photo" and c["lat"] == 53.1 and c["lon"] == 8.2 for c in feed["changes"])
    assert len(client.get("/api/v1/photos", params={"located": True}).json()) == 1

    # Statistics come from the server engine.
    assert "zone" in client.get("/api/v1/sync/stats/2026", headers=app).json()

    # Points across the date line and near the equator must invalidate cached tracks.
    for i, (lat, lon, center) in enumerate([(0, -179.9998, 179.9998), (0.0009, 0, 0)]):
        payload = {"start": 5+i, "points": [{"lat": lat, "lon": lon, "time": f"2026-06-0{i+1}T00:00:00Z"}]}
        assert client.put("/api/v1/sync/tracks/"+client_id, headers=app, json=payload).status_code == 200
        cursor = pull()["cursor"]
        circle = {"lat": 0, "lon": center, "radius": 100}
        zid = client.post("/api/v1/privacy", json=circle).json()["id"]
        changed = pull(cursor)
        assert any(c["kind"] == "track" for c in changed["changes"])
        assert client.delete("/api/v1/privacy/"+zid).status_code == 200
        assert any(c["kind"] == "track" for c in pull(changed["cursor"])["changes"])

    # Revoking sync, or the device, locks the app out again.
    client.post("/api/v1/devices/1/sync?enabled=false")
    assert client.get("/api/v1/sync/changes", headers=app).status_code == 401
