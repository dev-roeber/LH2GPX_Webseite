"""Background saving, stored privacy marks and "When was I here?" (synthetic locations)."""
import asyncio
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import UUID, uuid4

import psycopg
import pytest

from app import saving
from app.library import merge_visits
from tests.test_dedup import DB, client, live, pair, prepare, sync, used  # noqa: F401

T = datetime(2023, 5, 1, 10, tzinfo=timezone.utc)


def fixes(n, lat=41.0, step=30, start=T):
    return [{"lat": lat+i*.0001, "lon": 7.0, "time": (start+timedelta(seconds=i*step)).isoformat()} for i in range(n)]


def admin():
    return psycopg.connect(host=os.environ["WEB1_HOST"], port=os.getenv("PGPORT", "15432"), dbname="web1", user="web1_api",
                           password=Path(os.environ["WEB1_PASSWORD"]).read_text().strip(), autocommit=True)


def test_merge_visits():
    rows = [(T, T+timedelta(hours=1), 5, None), (T+timedelta(minutes=80), T+timedelta(hours=2), 0, "Café"),
            (T+timedelta(days=1), T+timedelta(days=1), 1, None)]
    out = merge_visits(rows)
    assert out["total"] == 2 and out["seconds"] == 7200 and out["first"] == T
    assert out["visits"][1]["name"] == "Café" and out["visits"][1]["points"] == 5
    assert [(d["seconds"], d["name"]) for d in out["days"]] == [(0, None), (7200, "Café")] and out["day_count"] == 2
    far = [(datetime(y, 1, 1, tzinfo=timezone.utc), datetime(y, 12, 31, 23, tzinfo=timezone.utc), 2, None) for y in (1, 9999)]
    assert merge_visits(rows+far) == out
    assert merge_visits([]) == dict(total=0, seconds=0, first=None, visits=[], day_count=0, days=[])
    # Two nights in Berlin: three local days, together exactly as long as the stay.
    late = T.replace(hour=20, minute=0)
    nights = merge_visits([(late, late+timedelta(hours=36), 2, None)], "Europe/Berlin")
    assert nights["total"] == 1 and [d["seconds"] for d in nights["days"]] == [10*3600, 86400, 2*3600]
    ends_at_midnight = merge_visits([(late, late+timedelta(hours=2), 2, None)], "Europe/Berlin")
    assert ends_at_midnight["day_count"] == 1


@DB
def test_interrupted_save_resumes_and_other_writers_get_through(client, monkeypatch):  # noqa: F811
    monkeypatch.setattr(saving, "BATCH", 10)
    token = pair(client)
    points = fixes(35)
    job = prepare(client, points)
    saver = client.app.state.saver
    batch, seen = saver._batch, []

    async def flaky(db, uid, item, start):
        if start == 20 and not seen:
            seen.append(start)
            raise psycopg.OperationalError("lost connection")
        await batch(db, uid, item, start)
    monkeypatch.setattr(saver, "_batch", flaky)
    assert client.post(f"/api/v1/imports/{job}/commit").status_code == 503
    # 20 points are stored; the import cannot be cancelled now and stays a preview for clients.
    assert client.get("/api/v1/records").json() == [[2023, 20, 0]]
    status = client.get(f"/api/v1/imports/{job}/status").json()
    assert status["state"] == "preview" and status["phase"] == "save" and status["progress"] > 0
    assert client.delete(f"/api/v1/uploads/{job}").status_code == 409
    assert client.delete(f"/api/v1/sync/tracks/{job}", headers=token).status_code == 409
    # Another writer stores a new point and one that the rest of the import also contains.
    assert not live(client, token, points[30], fixes(1, lat=50)[0])["duplicate"]
    result = client.post(f"/api/v1/imports/{job}/commit?retry=1").json()
    assert (result["points"], result["duplicates"]) == (34, 1)
    assert client.get("/api/v1/records").json() == [[2023, 36, 0]]
    assert used(client) == 36*256
    assert client.post(f"/api/v1/imports/{job}/commit?retry=1").json()["replayed"]


@DB
def test_restart_continues_without_a_request(client, monkeypatch):  # noqa: F811
    job = prepare(client, fixes(5))
    with admin() as db:
        uid = client.portal.call(_uid, client, job)
        db.execute("SELECT set_config('web1.user_id',%s,false)", (uid,))
        db.execute("UPDATE web1.imports SET saving=true WHERE id=%s", (job,))
        assert (UUID(uid), UUID(job)) in db.execute("SELECT * FROM web1.saving_imports()").fetchall()
    saver = client.app.state.saver

    async def restart():
        await saver.stop()
        await saver.start()
        for _ in range(100):
            await asyncio.sleep(.05)
            if not saver.tasks:
                break
    client.portal.call(restart)
    assert client.get(f"/api/v1/imports/{job}/status").json()["state"] == "done"


async def _uid(client, job):  # noqa: F811
    from app.accounts import SESSION, digest
    async with await client.app.state.saver.connect() as db:
        return str((await (await db.execute("SELECT * FROM web1.resolve_session(%s)",
                                            (digest(client.cookies[SESSION]),))).fetchone())[0])


@DB
def test_removed_track_hands_points_to_a_partly_saved_import(client, monkeypatch):  # noqa: F811
    monkeypatch.setattr(saving, "BATCH", 5)
    token = pair(client)
    points = fixes(12)
    other = sync(client, token, str(uuid4()), points[0], points[1])["track"]
    job = prepare(client, points)
    saver = client.app.state.saver
    batch = saver._batch

    async def stop_at_5(db, uid, item, start):
        if start == 5:
            raise psycopg.OperationalError("lost connection")
        await batch(db, uid, item, start)
    monkeypatch.setattr(saver, "_batch", stop_at_5)
    assert client.post(f"/api/v1/imports/{job}/commit").status_code == 503
    assert client.delete(f"/api/v1/sync/tracks/{other}", headers=token).json()["deleted"]
    assert client.get("/api/v1/records").json() == [[2023, 5, 0]]
    monkeypatch.setattr(saver, "_batch", batch)
    assert client.post(f"/api/v1/imports/{job}/commit").json()["points"] == 12
    assert used(client) == 12*256
    # Given up after a failure: cancelling removes the stored part and the whole charge.
    again = prepare(client, fixes(12, lat=45))
    monkeypatch.setattr(saver, "_batch", stop_at_5)
    monkeypatch.setattr(saving, "TRIES", 1)
    assert client.post(f"/api/v1/imports/{again}/commit").status_code == 503
    assert client.delete(f"/api/v1/uploads/{again}").status_code == 204
    assert client.get("/api/v1/records").json() == [[2023, 12, 0]]
    assert used(client) == 12*256


REFERENCE = """SELECT count(*) FROM web1.points p WHERE p.hidden IS DISTINCT FROM EXISTS(
 SELECT FROM web1.zones z WHERE z.user_id=p.user_id AND ST_DWithin(z.center,p.position::geography,z.radius))"""


@DB
def test_privacy_marks_always_match_the_zones(client):  # noqa: F811
    token = pair(client)
    uid = client.portal.call(_uid, client, None)

    def wrong():
        with admin() as db:
            db.execute("SELECT set_config('web1.user_id',%s,false)", (uid,))
            hidden = db.execute("SELECT count(*) FROM web1.points WHERE hidden").fetchone()[0]
            return db.execute(REFERENCE).fetchone()[0], hidden

    def zone(lat, radius, lon=7.0):
        return client.post("/api/v1/privacy", json={"lat": lat, "lon": lon, "radius": radius}).json()["id"]
    job = prepare(client, fixes(100))
    assert client.post(f"/api/v1/imports/{job}/commit").is_success
    assert wrong() == (0, 0)
    a, b = zone(41.0, 300), zone(41.004, 300)  # overlapping
    bad, hidden = wrong()
    assert bad == 0 and 0 < hidden < 100
    assert client.delete(f"/api/v1/privacy/{a}").is_success
    assert wrong()[0] == 0 and wrong()[1] < hidden
    # New points of every writer are marked on arrival, also across the antimeridian.
    zone(10, 5000, 179.99)
    live(client, token, {"lat": 10, "lon": -179.99, "time": "2023-06-01T10:00:00Z"})
    sync(client, token, str(uuid4()), {"lat": 41.004, "lon": 7.0, "time": "2023-06-02T10:00:00Z"})
    second = prepare(client, fixes(50, start=T+timedelta(days=60)))
    assert client.post(f"/api/v1/imports/{second}/commit").is_success
    bad, hidden = wrong()
    assert bad == 0
    assert client.get("/api/v1/records").json() == [[2023, 152-hidden, 0]]
    for item in client.get("/api/v1/privacy").json():
        client.delete("/api/v1/privacy/"+item["id"])
    assert wrong() == (0, 0) and b
    assert client.get("/api/v1/records").json() == [[2023, 152, 0]]


@DB
def test_visits_near(client):  # noqa: F811
    points = fixes(3) + fixes(3, start=T+timedelta(days=2)) + fixes(1, lat=41.1, start=T+timedelta(hours=5))
    job = prepare(client, points)
    assert client.post(f"/api/v1/imports/{job}/commit").is_success
    url = "/api/v1/tracks?lat=41.0001&lon=7.0"
    out = client.get(url).json()
    assert out["total"] == 2 and out["seconds"] == 120
    assert out["visits"][0]["start"].startswith("2023-05-03T10:00:00") and out["visits"][0]["points"] == 3
    assert client.get("/api/v1/tracks?lat=42&lon=7").json()["total"] == 0
    assert client.get("/api/v1/tracks?lat=42").status_code == 422
    assert client.get(url+"&radius=5").status_code == 422
    assert client.get(url+"&place=x").status_code == 422
    assert client.get(url+"&place=Oldenburg").status_code == 503  # no Photon here
    assert client.get(url+"&tz=Nirgendwo").status_code == 422
    client.post("/api/v1/privacy", json={"lat": 41.0001, "lon": 7.0, "radius": 200})
    assert client.get(url).json()["total"] == 0
    client.post("/api/v1/auth/logout")
    assert client.get(url).status_code == 401
    assert client.get(url+"&place=Oldenburg").status_code == 401
