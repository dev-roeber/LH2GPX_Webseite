"""Regression tests for exact, account-wide deduplication (synthetic locations)."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
import os
from pathlib import Path
from threading import Barrier
from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app import accounts
from app.api import create_app
from app.dedup import distinct_fixes

DB = pytest.mark.skipif(not os.getenv("WEB1_TEST_DB"), reason="requires disposable PostGIS")
F = {"lat": 41.0, "lon": -20.0, "time": "2023-02-01T10:00:00Z"}


def test_exact_batch_identity():
    fix = SimpleNamespace(time=datetime.now(timezone.utc), lat=41.0, lon=-20.0)
    near = SimpleNamespace(time=fix.time, lat=41.00000001, lon=-20.0)
    assert distinct_fixes([(3, fix), (4, fix), (5, near)]) == [(3, fix), (5, near)]


@pytest.fixture
def client(tmp_path, monkeypatch):
    file = tmp_path / "key"
    file.write_bytes(os.urandom(64))
    monkeypatch.setenv("WEB1_KEY", str(file))
    identity = uuid4().hex

    async def verify(token, since):
        return "password", identity, os.urandom(32)

    monkeypatch.setattr(accounts, "identity", verify)
    with TestClient(create_app(), base_url=accounts.ORIGIN) as c:
        c.headers.update({"Origin": accounts.ORIGIN, "X-Web1": "1", "Tus-Resumable": "1.0.0"})
        assert c.post("/api/v1/auth/challenge").is_success
        assert c.post("/api/v1/auth/link", json={"confirm": True}).is_success
        yield c


def pair(client):
    p = client.post("/api/v1/devices/pairings").json()
    token = client.post("/api/v1/devices/claim", json={"code": p["code"], "name": "synthetic"}).json()["token"]
    assert client.post("/api/v1/devices/pairings/"+p["id"]+"/confirm").is_success
    assert client.post("/api/v1/devices/1/tracking?enabled=true").is_success
    assert client.post("/api/v1/devices/1/sync?enabled=true").is_success
    return {"Authorization": "Bearer "+token}


def prepare(client, content):
    import psycopg
    from app.worker import process
    data = json.dumps(content).encode()
    res = client.post("/api/v1/uploads", headers={"Upload-Length": str(len(data))})
    assert res.status_code == 201
    job = res.json()["id"]
    assert client.patch("/api/v1/uploads/"+job, content=data, headers={
        "Content-Type": "application/offset+octet-stream", "Upload-Offset": "0"}).is_success
    with psycopg.connect(host=os.environ["WEB1_HOST"], dbname="web1", user="web1_api",
                         password=Path(os.environ["WEB1_PASSWORD"]).read_text().strip(), autocommit=True) as db:
        assert process(db)
    assert client.get("/api/v1/imports/"+job+"/status").json()["state"] == "preview"
    return job


def live(client, token, *fixes):
    r = client.post("/api/v1/live/ingest", headers=token,
                    json={"batch": str(uuid4()), "consent": True, "points": list(fixes)})
    assert r.is_success, r.text
    return r.json()


def sync(client, token, track, *fixes, start=0):
    r = client.put("/api/v1/sync/tracks/"+track, headers=token,
                   json={"start": start, "points": list(fixes)})
    assert r.is_success, r.text
    return r.json()


def used(client):
    return client.get("/api/v1/auth/me").json()["used"]


@DB
def test_same_point_concurrent_import_live_sync(client):
    token = pair(client)
    job = prepare(client, [F])
    track = str(uuid4())
    barrier = Barrier(3)

    def commit():
        barrier.wait(timeout=10)
        r = client.post("/api/v1/imports/"+job+"/commit")
        assert r.is_success, r.text
        return r.json()

    def track_live():
        barrier.wait(timeout=10)
        return live(client, token, F, F)

    def track_sync():
        barrier.wait(timeout=10)
        return sync(client, token, track, F, F)

    with ThreadPoolExecutor(max_workers=3) as pool:
        futures = [pool.submit(fn) for fn in (commit, track_live, track_sync)]
        results = [f.result(timeout=90) for f in futures]
    assert results[0]["points"]+(not results[1]["duplicate"])+results[2]["stored"] == 1
    assert client.get("/api/v1/records").json() == [[2023, 1, 0]]
    assert used(client) == 256

    # An almost identical position is a distinct measurement, not an exact duplicate.
    near = {**F, "lat": F["lat"]+0.00000001}
    assert not live(client, token, near, near)["duplicate"]
    assert used(client) == 512
    assert client.get("/api/v1/records").json() == [[2023, 2, 0]]
    assert live(client, token, near)["duplicate"]
    assert used(client) == 512

    # A sequence-slot conflict must neither claim a new stored point nor charge quota.
    track2 = str(uuid4())
    fix2 = {**F, "time": "2023-02-02T10:00:00Z"}
    r = sync(client, token, track2, fix2, fix2)
    assert r["stored"] == 1
    assert used(client) == 768
    assert sync(client, token, track2, {**fix2, "lat": 42.0})["stored"] == 0
    assert used(client) == 768
    assert client.get("/api/v1/sync/tracks/"+r["track"]+"/points", headers=token).json()[0][3] == F["lat"]
    assert client.delete("/api/v1/sync/tracks/"+r["track"], headers=token).json()["deleted"]
    assert used(client) == 512


@DB
def test_events_duplicates_and_different_destination(client):
    activity = {"startTime": "2023-02-01T08:00:00Z", "endTime": "2023-02-01T09:00:00Z",
                "activity": {"start": {"latLng": "41°, -20°"},
                             "end": {"latLng": "41.01°, -20.01°"},
                             "distanceMeters": 1400, "topCandidate": {"type": "WALKING"}}}
    other = {**activity, "activity": {**activity["activity"], "end": {"latLng": "41.02°, -20.02°"}}}
    data = {"semanticSegments": [activity, activity, other]}
    job = prepare(client, data)
    r = client.post("/api/v1/imports/"+job+"/commit")
    assert r.is_success, r.text
    assert (r.json()["events"], r.json()["duplicates"]) == (2, 1)
    assert used(client) == 512
    repeated = prepare(client, data)
    r = client.post("/api/v1/imports/"+repeated+"/commit")
    assert r.is_success, r.text
    assert (r.json()["events"], r.json()["duplicates"]) == (0, 3)
    assert used(client) == 512
    assert client.delete("/api/v1/imports/"+repeated, headers={"X-Confirm-Delete": repeated}).is_success
    assert used(client) == 512
    assert client.get("/api/v1/records").json() == [[2023, 0, 2]]



@DB
def test_overlapping_import_survives_original_deletion(client):
    second_fix = {**F, "time": "2023-02-01T10:01:00Z"}
    first = prepare(client, [F])
    assert client.post("/api/v1/imports/"+first+"/commit").json()["points"] == 1
    second = prepare(client, [F, second_fix])
    result = client.post("/api/v1/imports/"+second+"/commit").json()
    assert (result["points"], result["duplicates"]) == (1, 1)
    assert used(client) == 512
    refs = client.get("/api/v1/account/export").json()["point_references"]
    assert len(refs) == 1 and refs[0]["import_id"] == second and refs[0]["point_track"] == first

    # Delete the source which physically stored the overlap. Its reference in
    # the second file must retain the point, in the slot from that second file.
    assert client.delete("/api/v1/imports/"+first, headers={"X-Confirm-Delete":first}).is_success
    assert used(client) == 512
    assert client.get("/api/v1/account/export").json()["point_references"] == []
    rows = client.get("/api/v1/imports").json()
    assert [(r[0],r[3]) for r in rows] == [(second,2)]
    assert client.get("/api/v1/records").json() == [[2023,2,0]]
    assert len(client.get(f"/api/v1/tracks/{second}/points?segment=0&first=0&last=1").json()) == 2

    assert client.delete("/api/v1/imports/"+second, headers={"X-Confirm-Delete":second}).is_success
    assert used(client) == 0
    assert client.get("/api/v1/records").json() == []


@DB
def test_reference_becomes_import_owned_on_tracker_deletion(client):
    token = pair(client)
    original = live(client, token, F)["track"]
    job = prepare(client, [F])
    assert client.post("/api/v1/imports/"+job+"/commit").json()["duplicates"] == 1
    assert used(client) == 256
    assert client.delete("/api/v1/sync/tracks/"+original, headers=token).json()["deleted"]
    assert used(client) == 256
    assert client.get("/api/v1/records").json() == [[2023,1,0]]
    assert client.get("/api/v1/imports").json()[0][3] == 1
    assert client.delete("/api/v1/imports/"+job, headers={"X-Confirm-Delete":job}).is_success
    assert used(client) == 0


@DB
def test_duplicate_reference_budget_is_atomic(client, monkeypatch):
    from app import imports
    monkeypatch.setattr(imports, "MAX_POINT_REFERENCES", 1)
    original = prepare(client, [F])
    assert client.post("/api/v1/imports/"+original+"/commit").is_success
    second = prepare(client, [F])
    assert client.post("/api/v1/imports/"+second+"/commit").is_success
    third = prepare(client, [F])
    assert client.post("/api/v1/imports/"+third+"/commit").status_code == 413
    assert client.get("/api/v1/imports/"+third+"/status").json()["state"] == "preview"
    assert len(client.get("/api/v1/account/export").json()["point_references"]) == 1
    assert client.delete("/api/v1/imports/"+second, headers={"X-Confirm-Delete":second}).is_success
    assert client.post("/api/v1/imports/"+third+"/commit").is_success
    assert len(client.get("/api/v1/account/export").json()["point_references"]) == 1
