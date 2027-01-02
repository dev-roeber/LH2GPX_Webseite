import json
import os
import time
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app import accounts, tracker
from app.api import create_app


@pytest.fixture
def client(tmp_path, monkeypatch):
    file = tmp_path / "key"
    file.write_bytes(os.urandom(64))
    monkeypatch.setenv("WEB1_KEY", str(file))
    with TestClient(create_app(), base_url=accounts.ORIGIN) as c:
        yield c


def test_consent(client):
    assert client.post("/api/v1/auth/challenge").status_code == 403
    client.headers.update({"Origin": accounts.ORIGIN, "X-Web1":"1"})
    assert client.post("/api/v1/elevation",json=[[1,2]]).status_code==403
    assert client.post("/api/v1/elevation",headers={"X-Elevation-Consent":"1"},json=[[1,2]]).json()==[[None,None]]
    assert client.post("/api/v1/auth/link", json={"confirm":False}).status_code == 403
    assert client.post("/api/v1/auth/link", json={"confirm":True}).status_code == 401
    assert client.post("/api/v1/guest/session").json()["ttl"] == 1800
    assert client.post("/api/v1/guest/session").status_code == 429
    data = b'[{"lat":1,"lon":1,"time":"2026-01-01T00:00:00Z"}]'
    assert client.post("/api/v1/guest/preview",content=data).json()=={"points":1}
    assert client.delete("/api/v1/guest/session").status_code == 200
    assert not client.app.state.guests.sessions


@pytest.mark.skipif(not os.getenv("WEB1_TEST_DB"), reason="requires disposable PostGIS")
def test_session(client, monkeypatch):
    async def verify(token, since):
        assert since <= time.time()
        return "password", "test", os.urandom(32)
    monkeypatch.setattr(accounts, "identity", verify)
    client.headers.update({"Origin": accounts.ORIGIN, "X-Web1":"1"})
    assert client.post("/api/v1/auth/challenge").status_code == 200
    assert client.post("/api/v1/auth/link", json={"confirm":True}).status_code == 200
    assert client.get("/api/v1/ready").status_code == 200
    assert client.get("/api/v1/auth/me").json()["quota"] == 2**30
    assert client.post("/api/v1/devices/pair").json()["ttl"] == 120
    assert client.delete("/api/v1/devices/1").status_code == 200
    import httpx
    seen = []
    def fake(*args, **kwargs):
        def fetch(req):
            seen.append(req.url.params["latitude"])
            return httpx.Response(200,json={"current":{"temperature_2m":10}})
        return original(transport=httpx.MockTransport(fetch))
    original = httpx.AsyncClient
    monkeypatch.setattr(httpx,"AsyncClient",fake)
    data = dict(lat=1.234,lon=2.345,consent=False)
    assert client.post("/api/v1/weather",json=data).status_code==403
    assert not seen
    for _i in range(2):
        assert client.post("/api/v1/weather",json={**data,"consent":True}).status_code==200
    assert seen==["1.2"]
    assert client.post("/api/v1/auth/logout").status_code == 200
    assert client.get("/api/v1/auth/me").status_code == 401


@pytest.mark.skipif(not os.getenv("WEB1_TEST_DB"), reason="requires disposable PostGIS")
def test_import(client, monkeypatch):
    from pathlib import Path
    import psycopg
    from app.worker import process
    async def verify(token, since):
        return "password", "import", os.urandom(32)
    monkeypatch.setattr(accounts, "identity", verify)
    client.headers.update({"Origin": accounts.ORIGIN, "X-Web1":"1","Tus-Resumable":"1.0.0"})
    client.post("/api/v1/auth/challenge")
    assert client.post("/api/v1/auth/link", json={"confirm":True}).status_code == 200
    point = b'{"lat":1,"lon":2,"timestamp":"2020-01-01T10:00:00Z"}'
    data = b'['+point+b','+b' '*65536+point+b']'
    res = client.post("/api/v1/uploads", headers={"Upload-Length":str(len(data))})
    assert res.status_code == 201
    url = res.headers["location"]
    job = "/api/v1/imports/"+res.json()["id"]
    headers = {"Content-Type":"application/offset+octet-stream","Upload-Offset":"0"}
    assert client.patch(url,content=data[:65536],headers=headers).status_code==204
    assert client.patch(url,content=data[:65536],headers=headers).status_code==409
    headers["Upload-Offset"] = client.head(url).headers["upload-offset"]
    assert client.patch(url,content=data[65536:],headers=headers).status_code==204
    with psycopg.connect(host=os.environ["WEB1_HOST"],dbname="web1",user="web1_api",
                          password=Path(os.environ["WEB1_PASSWORD"]).read_text().strip(),autocommit=True) as db:
        claim = db.execute("SELECT * FROM web1.claim()").fetchone()
        assert claim
        with db.transaction():
            db.execute("SELECT set_config('web1.user_id',%s,true)",(str(claim[0]),))
            db.execute("UPDATE web1.imports SET lease=now()-interval '1 second' WHERE id=%s",(claim[1],))
        assert process(db)
        assert not process(db)
    assert client.get(job+"/status").json()["points"] == 1
    assert client.get("/api/v1/tracks").json()==[]
    assert client.post(job+"/commit").status_code==200
    assert client.post(job+"/commit").status_code==409
    replayed = client.post(job+"/commit?retry=1").json()
    assert replayed["replayed"] and replayed["points"] == 1 and replayed["duplicates"] == 0
    used = client.get("/api/v1/auth/me").json()["used"]
    new = client.post("/api/v1/uploads", headers={"Upload-Length":"1024"}).json()["id"]
    with psycopg.connect(host=os.environ["WEB1_HOST"],dbname="web1",user="web1_api",
                          password=Path(os.environ["WEB1_PASSWORD"]).read_text().strip()) as db:
        db.execute("SELECT set_config('web1.user_id',%s,true)",(str(claim[0]),))
        db.execute("UPDATE web1.imports SET touched=now()-interval '8 days'")
        db.execute("SELECT web1.expire_uploads()")
    assert client.get("/api/v1/imports/"+new+"/status").status_code == 404
    assert client.get(job+"/status").json()["state"] == "done"
    assert client.get("/api/v1/auth/me").json()["used"] == used
    assert client.get("/api/v1/tracks/"+res.json()["id"]+"/profile").json()==[[0,None,True,None]]
    path = "/api/v1/tracks/"+res.json()["id"]+"/analysis"
    circle = {"lat":1,"lon":2,"radius":100}
    assert client.post(path,json={"area":circle}).json()["segments"] == 1
    tile = "/api/v1/map/tiles/0/0/0"
    assert client.get(tile).content.startswith(b"\x1a")
    assert client.get(tile).headers["cache-control"]=="no-store"
    assert client.get(tile+"?start=2024-01-01T00:00:00Z").content==b""
    assert client.get("/api/v1/map/tiles/1/2/0").status_code==422
    zone = client.post("/api/v1/privacy",json=circle).json()["id"]
    assert client.get(tile).content==b""
    assert client.post(path,json={}).json()["segments"] == 0
    assert client.delete("/api/v1/privacy/"+zone).status_code==200
    with psycopg.connect(host=os.environ["WEB1_HOST"],dbname="web1",user="web1_api",
                          password=Path(os.environ["WEB1_PASSWORD"]).read_text().strip()) as db:
        db.execute("SELECT set_config('web1.user_id',%s,true)",(str(claim[0]),))
        db.execute("""INSERT INTO web1.points
            SELECT user_id,track_id,segment_no,1,recorded_at+interval '60 seconds',
            ST_Point(2.01,1,4326),NULL FROM web1.points""")
    assert client.post(path,json={}).json()["days"]["2020-01-01"]["metres"] > 1000
    from app.media import process as export_one
    job_id = client.post("/api/v1/exports/"+res.json()["id"]+"/gpx").json()["id"]
    with psycopg.connect(host=os.environ["WEB1_HOST"],dbname="web1",user="web1_api",
                          password=Path(os.environ["WEB1_PASSWORD"]).read_text().strip()) as db:
        assert export_one(db)
    assert b"<trkpt" in client.get("/api/v1/exports/"+job_id).content
    stats = client.get("/api/v1/stats/2020").json()
    assert stats["wrapped"]["active_days"]==1
    assert stats["months"][0]>1000 and stats["days"]["2020-01"]["metres"]>1000
    assert stats["regions"][0][2]==2
    total = client.get("/api/v1/stats/0000").json()
    assert total["years"] == {"2020": stats["metres"]} and total["delta_metres"] == total["metres"]
    client.post("/api/v1/privacy",json={**circle,"lon":2.005})
    assert client.post(path,json={}).json()["days"] == {}
    assert client.get("/api/v1/stats/2020").json()["wrapped"]["active_days"]==0
    assert len(client.get("/api/v1/tracks/"+res.json()["id"]).json())==2
    assert client.get("/api/v1/exports/"+job_id).status_code==404


@pytest.mark.skipif(not os.getenv("WEB1_TEST_DB"), reason="requires disposable PostGIS")
def test_pair(client,monkeypatch):
    async def verify(token,since):
        return "password","tracker",os.urandom(32)
    monkeypatch.setattr(accounts,"identity",verify)
    client.headers.update({"Origin":accounts.ORIGIN,"X-Web1":"1"})
    client.post("/api/v1/auth/challenge")
    assert client.post("/api/v1/auth/link",json={"confirm":True}).status_code==200
    pair = client.post("/api/v1/devices/pairings").json()
    data = {"code":pair["code"],"name":"phone"}
    claim = client.post("/api/v1/devices/claim",json=data).json()
    assert claim["token"] not in pair["url"]
    assert client.post("/api/v1/devices/claim",json=data).status_code==409
    assert client.get("/api/v1/devices").json()["pending"][0][1]=="phone"
    assert client.post("/api/v1/devices/pairings/"+pair["id"]+"/confirm").json()["enabled"] is False
    def send():
        return client.post("/api/v1/live/ingest",headers={"Authorization":"Bearer "+claim["token"]},
            json={"consent":True,"battery_percent":72,"batch":"12345678-0000-0000-0000-000000000001",
                  "points":[{"lat":1,"lon":2,"accuracy_m":5,"time":"2026-01-01T00:00:00Z"}]})
    assert send().status_code==401
    assert client.post("/api/v1/devices/1/tracking?enabled=true").status_code==200
    # Exercise the actual streaming response, stopping after the first event.
    monkeypatch.setattr(tracker, "STREAM_LIFETIME", .05)
    def latest(query=""):
        response = client.get("/api/v1/live/stream"+query)
        assert response.headers["content-type"].startswith("text/event-stream")
        assert response.text.endswith("\n\n")
        return json.loads(next(line[6:] for line in response.text.splitlines() if line.startswith("data: ")))
    assert latest() is None
    # Real PostgreSQL LISTEN receives only a routing hash after commit.
    import psycopg
    from pathlib import Path
    from app.live_events import routing_key
    with psycopg.connect(host=os.environ["WEB1_HOST"], dbname="web1", user="web1_api",
                         password=Path(os.environ["WEB1_PASSWORD"]).read_text().strip(), autocommit=True) as db:
        owner = db.execute("SELECT uid FROM web1.resolve_session(%s)", (accounts.digest(client.cookies.get(accounts.SESSION)),)).fetchone()[0]
        db.execute("LISTEN web1_live")
        assert not send().json()["duplicate"]
        notices = list(db.notifies(timeout=2, stop_after=1))
        assert len(notices) == 1 and notices[0].payload == routing_key(owner)
        assert str(owner) not in notices[0].payload
        assert send().json()["duplicate"]
        assert list(db.notifies(timeout=.1, stop_after=1)) == []
    assert latest()[1:3] == [1, 2]
    assert len(latest()) == 5
    info = latest("?details=true&slot=1")[5]
    assert info["battery"] == 72 and info["accuracy"] == 5 and info["points"] == 1
    assert info["trail"][0][:2] == [1,2]
    # The website loads the whole way with this id; no other device has sent anything.
    assert client.get("/api/v1/tracks/"+info["track"]).json()[0][0][:2] == [1,2] and info["others"] == []
    assert latest("?details=true&slot=2") is None
    zone = client.post("/api/v1/privacy",json={"lat":1,"lon":2,"radius":100}).json()["id"]
    assert latest("?details=true&slot=1") is None
    assert latest() is None
    assert client.delete("/api/v1/privacy/"+zone).is_success
    assert latest()[1:3] == [1, 2]
    assert client.get("/api/v1/devices").json()["devices"][0][3]==1
    # A second device: each one sees where the other was last, but never inside a privacy zone.
    pair = client.post("/api/v1/devices/pairings").json()
    other = client.post("/api/v1/devices/claim",json={"code":pair["code"],"name":"watch"}).json()
    assert client.post("/api/v1/devices/pairings/"+pair["id"]+"/confirm").json()["slot"] == 2
    assert client.post("/api/v1/devices/2/tracking?enabled=true").is_success
    now = datetime.now(timezone.utc)
    for token, lat, age in ((claim["token"],10,60),(other["token"],20,30)):
        assert client.post("/api/v1/live/ingest",headers={"Authorization":"Bearer "+token},
            json={"consent":True,"batch":str(uuid4()),"points":[{"lat":lat,"lon":2,"time":(now-timedelta(seconds=age)).isoformat()}]}).is_success
    found = latest("?details=true")
    assert found[1] == 20 and [(o["slot"],o["label"],o["lat"]) for o in found[5]["others"]] == [(1,"phone",10)]
    zone = client.post("/api/v1/privacy",json={"lat":10,"lon":2,"radius":100}).json()["id"]
    assert latest("?details=true")[5]["others"] == []
    assert client.delete("/api/v1/privacy/"+zone).is_success
    assert client.delete("/api/v1/devices/2").is_success
    assert client.post("/api/v1/devices/1/tracking?enabled=false").is_success
    assert latest() is None
    assert client.delete("/api/v1/devices/1").status_code==200
    assert send().status_code==401
    assert latest() is None
    assert client.post("/api/v1/auth/logout").is_success
    assert client.get("/api/v1/live/stream").status_code==401


def test_account_limit():
    from app.ownership import AccountLimits
    from fastapi import HTTPException
    limits = AccountLimits()
    limits.take("a","export",1)
    limits.take("b","export",1)
    with pytest.raises(HTTPException) as exc:
        limits.take("a","export",1)
    assert exc.value.status_code == 429


@pytest.mark.skipif(not os.getenv("WEB1_TEST_DB"), reason="requires disposable PostGIS")
def test_gpx_controls(client, monkeypatch):
    from pathlib import Path
    import psycopg
    from app.worker import process
    async def verify(token, since):
        return "password", os.urandom(16).hex(), os.urandom(32)
    monkeypatch.setattr(accounts,"identity",verify)
    client.headers.update({"Origin":accounts.ORIGIN,"X-Web1":"1","Tus-Resumable":"1.0.0"})
    api = "/api/v1/"
    def login():
        client.cookies.clear()
        assert client.post(api+"auth/challenge").is_success
        assert client.post(api+"auth/link",json={"confirm":True}).is_success
    login()
    data = Path(__file__).with_name("fixtures").joinpath("walk.gpx").read_bytes()+b" "*512
    for attempt in range(2):
        res = client.post(api+"uploads",headers={"Upload-Length":str(len(data))})
        url = res.headers["location"]
        uid = res.json()["id"]
        job = api+"imports/"+uid
        headers = {"X-Confirm-Delete":uid}
        assert client.options(url).status_code==204
        assert client.head(url).headers["upload-offset"]=="0"
        assert client.patch(url,content=data,headers={"Content-Type":"application/offset+octet-stream","Upload-Offset":"0"}).status_code==204
        with psycopg.connect(host=os.environ["WEB1_HOST"],dbname="web1",user="web1_api",
                              password=Path(os.environ["WEB1_PASSWORD"]).read_text().strip(),autocommit=True) as db:
            assert process(db)
        preview = client.get(job+"/status").json()
        assert preview["state"]=="preview" and preview["points"]==2
        assert client.get(api+"tracks").json()==[]
        assert client.post(job+"/commit").is_success
        assert str(client.get(api+"tracks").json()[0][0])==uid
        assert client.delete(url).status_code==409
        assert client.get(api+"auth/me").json()["used"]==512
        assert client.get(api+"imports").json()[0][0]==uid
        assert len(client.get(api+"account/export").json()["points"])==2
        if attempt:
            break
        session = dict(client.cookies)
        login()
        assert client.get(api+"imports").json()==[]
        assert client.get(api+"tracks").json()==[]
        assert client.delete(job,headers=headers).status_code==404
        assert client.get(api+"account/export").json()["points"]==[]
        client.cookies.clear()
        client.cookies.update(session)
        assert client.delete(job).status_code==403
        assert client.delete(job,headers=headers).status_code==204
        assert client.get(api+"auth/me").json()["used"]==0
    assert client.delete(api+"account").status_code==403
    assert client.delete(api+"account",headers={"X-Confirm-Delete":"account"}).status_code==204
    assert client.get(api+"auth/me").status_code==401


@pytest.mark.skipif(not os.getenv("WEB1_TEST_DB"), reason="requires disposable PostGIS")
def test_import_events_and_reasons(client, monkeypatch):
    from pathlib import Path
    import psycopg
    from app.worker import process
    async def verify(token, since):
        return "password", "events", os.urandom(32)
    monkeypatch.setattr(accounts, "identity", verify)
    client.headers.update({"Origin": accounts.ORIGIN, "X-Web1":"1","Tus-Resumable":"1.0.0"})
    client.post("/api/v1/auth/challenge")
    assert client.post("/api/v1/auth/link", json={"confirm":True}).status_code == 200
    def run(data):
        job = client.post("/api/v1/uploads", headers={"Upload-Length":str(len(data))}).json()["id"]
        assert client.patch("/api/v1/uploads/"+job, content=data, headers={
            "Content-Type":"application/offset+octet-stream","Upload-Offset":"0"}).status_code == 204
        with psycopg.connect(host=os.environ["WEB1_HOST"],dbname="web1",user="web1_api",
                             password=Path(os.environ["WEB1_PASSWORD"]).read_text().strip(),autocommit=True) as db:
            assert process(db)
        return job, client.get("/api/v1/imports/"+job+"/status").json()
    _, info = run(b"not a location file")
    assert info["state"] == "failed" and info["error"] == "format"
    data = b'''{"semanticSegments":[
      {"startTime":"2021-05-01T08:00:00Z","endTime":"2021-05-01T09:00:00Z",
       "visit":{"topCandidate":{"semanticType":"HOME","placeLocation":{"latLng":"53.1\xc2\xb0, 8.2\xc2\xb0"}}}},
      {"startTime":"2021-05-01T09:00:00Z","endTime":"2021-05-01T09:20:00Z",
       "activity":{"start":{"latLng":"53.1\xc2\xb0, 8.2\xc2\xb0"},"end":{"latLng":"53.11\xc2\xb0, 8.21\xc2\xb0"},
       "distanceMeters":1400,"topCandidate":{"type":"WALKING"}}},
      {"startTime":"2021-05-01T09:00:00Z","endTime":"2021-05-01T09:20:00Z","timelinePath":[
       {"point":"53.1\xc2\xb0, 8.2\xc2\xb0","time":"2021-05-01T09:00:00Z"},
       {"point":"53.105\xc2\xb0, 8.205\xc2\xb0","time":"2021-05-01T09:01:00Z"},
       {"point":"53.11\xc2\xb0, 8.21\xc2\xb0","time":"2021-05-01T09:02:00Z"},
       {"point":"91\xc2\xb0, 8.21\xc2\xb0","time":"2021-05-01T09:03:00Z"}]}]}''' + b" "*70000
    job, info = run(data)
    assert (info["state"], info["points"], info["events"], info["skipped"], info["source"]) == ("preview", 3, 2, 1, "google")
    assert client.post("/api/v1/imports/"+job+"/commit").status_code == 200
    assert client.get("/api/v1/records").json() == [[2021, 3, 2]]
    assert client.get("/api/v1/records").json() == [[2021, 3, 2]]  # from the cache
    assert client.get("/api/v1/records/2021").content == client.get("/api/v1/records/2021").content
    year = client.get("/api/v1/records/2021").json()
    (track,) = year["tracks"]
    assert track[0] == job and track[2:4] == [0, 2] and track[8] == 3 and track[9] == "google"
    assert 1000 < track[6] < 2000 and len(track[10]) == 3
    assert [e[2] for e in year["events"]] == ["visit", "activity"] and year["events"][1][10] == "WALKING"
    (place,) = client.get("/api/v1/stats/2021").json()["places"]
    assert place["visits"] == 1 and place["hours"] == 1.0 and place["first"] == "2021-05-01" and abs(place["lat"]-53.1) < 1e-6
    full = client.get(f"/api/v1/tracks/{job}/points?segment=0&first=0&last=2").json()
    assert len(full) == 3 and full[0][:2] == [53.1, 8.2]
    assert client.get("/api/v1/tracks").json()[0][2] == 3
    rows = client.get("/api/v1/imports").json()
    assert any(r[0] == job and r[5] == 2 for r in rows) and any(r[6] == "format" for r in rows)
    zone = client.post("/api/v1/privacy", json={"lat":53.1,"lon":8.2,"radius":100}).json()["id"]
    year = client.get("/api/v1/records/2021").json()
    assert year["events"] == [] and track[8] > year["tracks"][0][8]
    assert client.delete("/api/v1/privacy/"+zone).status_code == 200
    used = client.get("/api/v1/auth/me").json()["used"]
    assert used == 5*256+19  # the failed upload keeps its reservation until removed
    assert client.delete("/api/v1/imports/"+job, headers={"X-Confirm-Delete":job}).status_code == 204
    assert client.get("/api/v1/auth/me").json()["used"] == 19
    assert client.get("/api/v1/records").json() == []


@pytest.mark.skipif(not os.getenv("WEB1_TEST_DB"), reason="requires disposable PostGIS")
def test_shares(client, monkeypatch):
    from pathlib import Path
    import psycopg
    from app.worker import process
    async def verify(token, since):
        return "password", os.urandom(16).hex(), os.urandom(32)
    monkeypatch.setattr(accounts,"identity",verify)
    client.headers.update({"Origin":accounts.ORIGIN,"X-Web1":"1","Tus-Resumable":"1.0.0"})
    api = "/api/v1/"
    client.post(api+"auth/challenge")
    assert client.post(api+"auth/link",json={"confirm":True}).is_success
    points = [{"lat":53.1+i*.001,"lon":8.2,"timestamp":"2026-05-01T10:%02d:00Z"%i} for i in range(30)]
    data = json.dumps(points).encode()+b" "*1024
    res = client.post(api+"uploads",headers={"Upload-Length":str(len(data))})
    uid = res.json()["id"]
    client.patch(res.headers["location"],content=data,headers={"Content-Type":"application/offset+octet-stream","Upload-Offset":"0"})
    with psycopg.connect(host=os.environ["WEB1_HOST"],dbname="web1",user="web1_api",
                          password=Path(os.environ["WEB1_PASSWORD"]).read_text().strip(),autocommit=True) as db:
        assert process(db)
    assert client.post(api+"imports/"+uid+"/commit").is_success
    assert client.post(api+"shares",json={"kind":"track"}).status_code==422
    body = {"kind": "track", "track": uid, "title": "Preview"}
    dates = {"first_day":"2026-05-02", "last_day":"2026-05-02", "tz":"Europe/Berlin"}
    assert client.post(api+"shares", json={**body, **dates, "preview":True}).status_code == 404
    preview = client.post(api+"shares", json={**body, "preview": True}).json()
    assert client.get(api+"shares").json() == []
    assert client.post(api+"shares", json={**body, "revision": "0"*64}).status_code == 412
    protected = client.post(api+"shares", json={
        **body, "revision": preview["revision"], "password": "test-only-password",
    }).json()
    url = api+"public/shares/"+protected["token"]
    assert client.get(url).status_code == 401
    assert client.get(url, headers={"X-Share-Password": "wrong"}).status_code == 404
    assert client.get(url, headers={"X-Share-Password": "test-only-password"}).json()["data"] == preview["data"]
    assert client.delete(api+"shares/"+protected["id"]).is_success
    # Weather is asked for only with consent, frozen into the snapshot and part of the checked revision.
    from app import shares as module
    asked = []

    async def sky(groups):
        asked.append(groups)
        return {"at": [0], "light": ["day"], "weather_code": [61]}
    monkeypatch.setattr(module, "along", sky)
    wet = client.post(api+"shares", json={**body, "weather": True, "preview": True}).json()
    assert wet["data"]["weather"]["weather_code"] == [61] and wet["revision"] != preview["revision"]
    assert len(asked) == 1 and asked[0][0][0][0] > 53.1025  # only the visible part leaves the server
    assert client.post(api+"shares", json={**body, "revision": wet["revision"]}).status_code == 412
    made = client.post(api+"shares", json={**body, "weather": True, "revision": wet["revision"]}).json()
    assert client.get(api+"public/shares/"+made["token"]).json()["data"] == wet["data"]
    assert client.delete(api+"shares/"+made["id"]).is_success
    share = client.post(api+"shares",json={"kind":"track","track":uid,"days":7,"title":"Runde"}).json()
    year = client.post(api+"shares",json={"kind":"wrapped","year":2026}).json()
    assert client.post(api+"shares",json={"kind":"wrapped","year":2020}).status_code==404
    assert len(client.get(api+"shares").json())==2
    public = client.get(api+"public/shares/"+share["token"]).json()
    seg = public["data"]["segments"][0]
    assert public["title"]=="Runde" and seg[0][2]==0 and seg[0][0]>53.1025
    assert "segments" not in client.get(api+"public/shares/"+year["token"]).json()["data"]
    assert client.get(api+"public/shares/x").status_code==404
    assert client.delete(api+"shares/"+share["id"]).is_success
    assert client.get(api+"public/shares/"+share["token"]).status_code==404
    # Hold the share transaction open while a second request creates a zone.
    import asyncio
    import threading
    from concurrent.futures import ThreadPoolExecutor
    from app import shares, geo
    locked, attempted = threading.Event(), threading.Event()
    lock = shares.lock_account

    async def hold(db, owner):
        await lock(db, owner)
        locked.set()
        assert await asyncio.to_thread(attempted.wait, 5)

    async def signal(db, owner):
        attempted.set()
        await lock(db, owner)

    monkeypatch.setattr(shares, "lock_account", hold)
    monkeypatch.setattr(geo, "lock_account", signal)
    with ThreadPoolExecutor() as pool:
        pending = pool.submit(client.post, api+"shares", json=body)
        assert locked.wait(5)
        assert client.post(api+"privacy",json={"lat":53.115,"lon":8.2,"radius":100}).is_success
        concurrent = pending.result().json()
    assert client.get(api+"public/shares/"+concurrent["token"]).status_code == 404
    assert client.post(api+"shares",json={**body,"revision":preview["revision"]}).status_code == 412
    assert client.get(api+"public/shares/"+year["token"]).status_code==200


@pytest.mark.skipif(not os.getenv("WEB1_TEST_DB"), reason="requires disposable PostGIS")
def test_simplified_spans_and_zone_crossing(client, monkeypatch):
    from pathlib import Path
    import psycopg
    from app.worker import process
    async def verify(token, since):
        return "password", "spans", os.urandom(32)
    monkeypatch.setattr(accounts, "identity", verify)
    client.headers.update({"Origin": accounts.ORIGIN, "X-Web1":"1","Tus-Resumable":"1.0.0"})
    client.post("/api/v1/auth/challenge")
    assert client.post("/api/v1/auth/link", json={"confirm":True}).status_code == 200
    # 450 points, 0.009° (~1 km) apart in longitude, 10 s apart: one continuous stretch.
    pts = "".join(f'<trkpt lat="0" lon="{i*0.009:.3f}"><time>2022-03-01T00:{i*10//60%60:02d}:{i*10%60:02d}Z</time></trkpt>'
                  for i in range(360))
    data = ("<gpx><trk><trkseg>"+pts+"</trkseg></trk></gpx>").encode()
    data += b" " * max(0, 65536-len(data))
    job = client.post("/api/v1/uploads", headers={"Upload-Length":str(len(data))}).json()["id"]
    assert client.patch("/api/v1/uploads/"+job, content=data, headers={
        "Content-Type":"application/offset+octet-stream","Upload-Offset":"0"}).status_code == 204
    with psycopg.connect(host=os.environ["WEB1_HOST"],dbname="web1",user="web1_api",
                         password=Path(os.environ["WEB1_PASSWORD"]).read_text().strip(),autocommit=True) as db:
        assert process(db)
    from app import saving
    saving.BATCH = 100  # several save batches
    assert client.post("/api/v1/imports/"+job+"/commit").status_code == 200
    saving.BATCH = 50000
    assert client.get("/api/v1/imports/"+job+"/status").json()["phase"] is None
    (track,) = client.get("/api/v1/records/2022").json()["tracks"]
    assert track[8] == 360 and len(track[10]) <= 202
    # Zone between point 100 and 101 (no point inside): the line crossing it must split the stretch.
    client.post("/api/v1/privacy", json={"lat":0,"lon":100.5*0.009,"radius":100})
    tracks = client.get("/api/v1/records/2022").json()["tracks"]
    assert [t[8] for t in tracks] == [101, 259]
    # Uploading the same file again stores nothing new.
    job2 = client.post("/api/v1/uploads", headers={"Upload-Length":str(len(data))}).json()["id"]
    client.patch("/api/v1/uploads/"+job2, content=data, headers={
        "Content-Type":"application/offset+octet-stream","Upload-Offset":"0"})
    with psycopg.connect(host=os.environ["WEB1_HOST"],dbname="web1",user="web1_api",
                         password=Path(os.environ["WEB1_PASSWORD"]).read_text().strip(),autocommit=True) as db:
        assert process(db, db)
    checked = client.get("/api/v1/imports/"+job2+"/status").json()
    assert (checked["phase"], checked["progress"], checked["points"]) == (None, 1, 360)
    res = client.post("/api/v1/imports/"+job2+"/commit").json()
    assert (res["points"], res["duplicates"]) == (0, 360)
    assert sum(t[8] for t in client.get("/api/v1/records/2022").json()["tracks"]) == 360
    # Stretches end at local midnight; storage parts by origin; file names from tus metadata.
    assert client.get("/api/v1/records/2022?tz=../etc").status_code == 422
    assert len(client.get("/api/v1/records/2022?tz=Asia/Tokyo").json()["tracks"]) >= 2
    me = client.get("/api/v1/auth/me").json()
    assert me["parts"]["gpx"] == 360*256
    import base64
    meta = "filename "+base64.b64encode("Zeitachse.json".encode()).decode()
    named = client.post("/api/v1/uploads", headers={"Upload-Length":"10","Upload-Metadata":meta}).json()["id"]
    assert [r[7] for r in client.get("/api/v1/imports").json() if r[0] == named] == ["Zeitachse.json"]
    assert client.get("/api/v1/auth/me").json()["parts"]["pending"] == 10


@pytest.mark.skipif(not os.getenv("WEB1_TEST_DB"), reason="requires disposable PostGIS")
def test_photos(client, monkeypatch):
    import io
    from PIL import Image
    async def verify(token, since):
        return "password", os.urandom(16).hex(), os.urandom(32)
    monkeypatch.setattr(accounts, "identity", verify)
    client.headers.update({"Origin": accounts.ORIGIN, "X-Web1": "1"})
    client.post("/api/v1/auth/challenge")
    assert client.post("/api/v1/auth/link", json={"confirm": True}).is_success
    out = io.BytesIO()
    Image.new("RGB", (40, 30), "red").save(out, format="JPEG")
    api = "/api/v1/photos"
    assert client.post(api+"?name="+"x"*201, content=out.getvalue()).status_code == 422
    item = client.post(api+"?day=2026-05-01&name=a.jpg&taken=2026-05-01T10:00:00Z&track=t1&dist=12",
                       content=out.getvalue()).json()["id"]
    client.post(api, content=out.getvalue())
    assert len(client.get(api).json()) == 2
    day = client.get(api+"?day=2026-05-01").json()
    assert [p["id"] for p in day] == [item] and day[0]["track"] == "t1" and day[0]["dist"] == 12
    assert client.get(api+"/"+item).content[:2] == b"\xff\xd8"
    assert client.delete(api+"/"+item).is_success
    assert client.get(api+"?day=2026-05-01").json() == []


def test_weather_day_proxy(client, monkeypatch):
    import httpx
    calls = []
    def answer(request):
        calls.append(request.url)
        if "gfz" in request.url.host:
            return httpx.Response(200, json={"datetime": ["2020-05-01T00:00:00Z", "2020-05-01T03:00:00Z"], "Kp": [2.333, 5.0]})
        return httpx.Response(200, json={"hourly": {"time": ["2020-05-01T00:00"], "temperature_2m": [9.5]}})
    real = httpx.AsyncClient
    monkeypatch.setattr(httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(answer)))
    url = "/api/v1/weather/day?lat=53.14321&lon=8.21456&day=2020-05-01"
    assert client.get(url).status_code == 403
    client.headers["X-Web1"] = "1"
    body = client.get(url).json()
    assert body["temperature_2m"] == [9.5]
    assert body["kp"][0] == 2.33 and body["kp"][4] == 5.0 and body["kp"][7] is None and len(body["kp"]) == 24
    assert client.get(url.replace("53.14321", "53.14")).status_code == 200  # same ~1 km cell: cached
    assert len(calls) == 2 and "archive-api" in calls[0].host and calls[0].params["latitude"] == "53.14" and "gfz" in calls[1].host
    assert client.get("/api/v1/weather/day?lat=53&lon=8&day=2999-01-01").status_code == 422


@pytest.mark.skipif(not os.getenv("WEB1_TEST_DB"), reason="requires disposable PostGIS")
def test_import_resumes_after_crash(client, monkeypatch):
    from pathlib import Path
    import psycopg
    from app import worker
    class Crash(BaseException):
        pass
    async def verify(token, since):
        return "password", os.urandom(16).hex(), os.urandom(32)
    monkeypatch.setattr(accounts, "identity", verify)
    client.headers.update({"Origin": accounts.ORIGIN, "X-Web1": "1", "Tus-Resumable": "1.0.0"})
    client.post("/api/v1/auth/challenge")
    assert client.post("/api/v1/auth/link", json={"confirm": True}).is_success
    points = [{"lat": 53.1+i*.001, "lon": 8.2, "timestamp": "2026-06-01T10:%02d:00Z" % i} for i in range(5)]
    data = json.dumps(points).encode()+b" "*1024
    job = client.post("/api/v1/uploads", headers={"Upload-Length": str(len(data))}).json()["id"]
    client.patch("/api/v1/uploads/"+job, content=data,
                 headers={"Content-Type": "application/offset+octet-stream", "Upload-Offset": "0"})
    monkeypatch.setattr(worker, "BATCH", 2)
    calls = []
    def crash(lat, lon, alt):
        calls.append(lat)
        if len(calls) == 3:
            raise Crash
        return None, None
    with psycopg.connect(host=os.environ["WEB1_HOST"], dbname="web1", user="web1_api",
                         password=Path(os.environ["WEB1_PASSWORD"]).read_text().strip(), autocommit=True) as db:
        claim = db.execute("SELECT * FROM web1.claim()").fetchone()
        monkeypatch.setattr(worker, "sample", crash)
        with pytest.raises(Crash):
            worker.run(db, None, *claim)
        # A release stops the worker between two transactions: the import is free again at once.
        monkeypatch.setattr(worker, "stopping", [True])
        worker.run(db, None, *claim)
        monkeypatch.setattr(worker, "stopping", [])
        claim = db.execute("SELECT * FROM web1.claim()").fetchone()
        assert str(claim[1]) == job and claim[2] == 1
        calls.clear()
        monkeypatch.setattr(worker, "sample", lambda lat, lon, alt: calls.append(lat) or (None, None))
        worker.run(db, None, *claim)
    assert len(calls) == 3  # the first batch of two points was not processed again
    info = client.get("/api/v1/imports/"+job+"/status").json()
    assert info["state"] == "preview" and info["points"] == 5


def test_error_metadata():
    from app.errors import category, client_place, release_id
    assert category("TypeError: password=private token abc") == "TypeError"
    assert category("arbitrary secret or coordinate") == "UnknownError"
    assert category("NoWebGL") == "NoWebGL"
    assert client_place("web.js:42:2") == "web.js:42:2"
    assert client_place("https://example.test/secret?token=abc") == "unknown"
    assert client_place("private_file.js:42:2") == "unknown"
    assert release_id("ui-32") == "ui-32"
    assert release_id("ui-aa176d0e") == "ui-aa176d0e"
    assert release_id("ui-aa176d0e0f") == "unknown"
    assert client_place("statpage.js:3:1") == "statpage.js:3:1"
    assert release_id("user@example.test") == "unknown"


@pytest.mark.skipif(not os.getenv("WEB1_TEST_DB"), reason="requires disposable PostGIS")
def test_error_reports(client):
    from pathlib import Path
    import psycopg
    body = {"message": "TypeError: private password or location", "place": "core.js:10:2", "release": "ui-32"}
    assert client.post("/api/v1/errors", json=body).status_code == 403
    client.headers.update({"X-Web1": "1", "Origin": accounts.ORIGIN})
    for _ in range(2):
        assert client.post("/api/v1/errors", json=body).status_code == 204
    malicious = {"message": "arbitrary private text", "place": "https://x.test/private?token=secret", "release":"private"}
    assert client.post("/api/v1/errors", json=malicious).status_code == 204
    with psycopg.connect(host=os.environ["WEB1_HOST"],dbname="web1",user="web1_api",
                         password=Path(os.environ["WEB1_PASSWORD"]).read_text().strip()) as db:
        row = db.execute("SELECT kind,count FROM web1.errors WHERE message='TypeError' AND place='core.js:10:2'").fetchone()
        assert row == ("client", 2)
        assert db.execute("SELECT message,place,release FROM web1.errors WHERE message='UnknownError'").fetchone() == ("UnknownError","unknown","unknown")
        assert not db.execute("SELECT FROM web1.errors WHERE message LIKE '%private%' OR place LIKE '%secret%' OR release LIKE '%private%'").fetchone()


@pytest.mark.skipif(not os.getenv("WEB1_TEST_DB"), reason="requires disposable PostGIS")
def test_oidc_binding_and_explicit_link(client, monkeypatch):
    from urllib.parse import parse_qs, urlsplit
    from app import auth_routes

    email = os.urandom(8).hex()+"@example.org"
    client.headers.update({"Origin": accounts.ORIGIN, "X-Web1":"1"})
    monkeypatch.setattr(auth_routes, "load_oidc_providers", lambda: {"google":{"client_id":"test"}})

    async def metadata(*args):
        return {"authorization_endpoint":"https://example.org/login"}

    async def exchange(*args):
        return dict(subject=email, email=email, email_verified=True, display_name="Test")

    monkeypatch.setattr(auth_routes, "oidc_metadata", metadata)
    monkeypatch.setattr(auth_routes, "exchange_oidc_code", exchange)

    def start(link=0):
        response = client.get("/auth/oidc/google/start", params={"link":link}, follow_redirects=False)
        query = parse_qs(urlsplit(response.headers["location"]).query)
        assert query["nonce"]
        return query["state"][0]

    def callback(state):
        return client.get("/auth/oidc/google/callback", params={"code":"test","state":state},
                          follow_redirects=False)

    assert client.post("/auth/register", json={"email":email,"password":"test-only-password"}).status_code == 201
    profile = "/api/v1/account/profile"
    identity = client.get(profile).json()["identities"][0]["id"]
    assert client.delete("/api/v1/account/identities/"+identity).status_code == 409
    wrong = start()
    state = start()
    assert callback(wrong).status_code == 400
    assert callback(state).headers["location"].startswith("/login.html?error=")
    assert len(client.get(profile).json()["identities"]) == 1
    state = start(1)
    assert callback(state).headers["location"] == "/account.html?linked=google"
    assert callback(state).headers["location"].startswith("/login.html?error=")
    assert len(client.get(profile).json()["identities"]) == 2
    export = client.get("/api/v1/account/export").json()
    assert export["account"][0]["email"] == email
    assert len(export["identities"]) == 2
    assert all(set(item) == {"provider","email","created_at","last_used_at"} for item in export["identities"])


@pytest.mark.skipif(not os.getenv("WEB1_TEST_DB"), reason="requires disposable PostGIS")
def test_password_change_stops_guessing(client):
    client.headers.update({"Origin": accounts.ORIGIN, "X-Web1": "1"})
    assert client.post("/auth/register", json={"email": os.urandom(8).hex()+"@example.org",
                                               "password": "test-only-password"}).status_code == 201

    def change(old):
        return client.post("/api/v1/account/password",
                           json={"current_password": old, "new_password": "another-test-password"}).status_code

    assert [change("wrong-password") for _ in range(6)] == [401]*5+[429]
    assert change("test-only-password") == 429


def test_year_cache():
    from app.yearcache import Cache
    cache = Cache(100)
    cache.put("a", (1, 1), b"x", 20)
    cache.put("b", (1, None), b"y", 20)
    assert cache.get("a", (1, 1)) == b"x" and cache.get("a", (1, 2)) is None and cache.get("a", (2, 1)) is None
    cache.put("big", (1, 1), b"z", 30)
    assert cache.get("big", (1, 1)) is None  # one answer may use a quarter at most
    for i in range(4):
        cache.put(i, 1, b"", 20)
    assert cache.get("a", (1, 1)) == b"x" and cache.get("b", (1, None)) is None and cache.size == 100
    cache.put("a", 2, b"", 20, ttl=-1)
    assert cache.get("a", 2) is None and cache.size == 100


@pytest.mark.skipif(not os.getenv("WEB1_TEST_DB"), reason="requires disposable PostGIS")
def test_admin_sees_new_errors(client):
    from pathlib import Path
    import psycopg
    email = os.urandom(8).hex()+"@example.org"
    client.headers.update({"Origin": accounts.ORIGIN, "X-Web1": "1"})
    assert client.post("/auth/register", json={"email": email, "password": "test-only-password"}).status_code == 201
    assert client.post("/api/v1/errors", json={"message": "RangeError", "place": "web.js:7:7", "release": "ui-32"}).status_code == 204
    assert "newest_error" not in client.get("/auth/me").json()
    with psycopg.connect(host=os.environ["WEB1_HOST"], dbname="web1", user="web1_api",
                         password=Path(os.environ["WEB1_PASSWORD"]).read_text().strip()) as db:
        db.execute("UPDATE web1.accounts SET role='admin' WHERE email=%s", (email,))
    assert client.get("/auth/me").json()["newest_error"].startswith("20")


@pytest.mark.skipif(not os.getenv("WEB1_TEST_DB"), reason="requires disposable PostGIS")
def test_stats_of_all_years_reuse_finished_years(client):
    from uuid import uuid4
    from app import stats
    client.headers.update({"Origin": accounts.ORIGIN, "X-Web1": "1"})
    assert client.post("/auth/register", json={"email": os.urandom(8).hex()+"@example.org",
                                               "password": "test-only-password"}).status_code == 201
    pairing = client.post("/api/v1/devices/pairings").json()
    token = client.post("/api/v1/devices/claim", json={"code": pairing["code"], "name": "Test"}).json()["token"]
    slot = client.post(f"/api/v1/devices/pairings/{pairing['id']}/confirm").json()["slot"]
    assert client.post(f"/api/v1/devices/{slot}/tracking?enabled=true").status_code == 200

    def record(*days):
        for day in days:
            points = [dict(lat=53+i/1000, lon=8, time=f"{day}T{h}:{m}:00Z")
                      for i, (h, m) in enumerate((("22", "58"), ("22", "59"), ("23", "01"), ("23", "02")))]
            assert client.post("/api/v1/live/ingest", headers={"Authorization": "Bearer "+token},
                               json=dict(batch=str(uuid4()), consent=True, points=points)).status_code == 200

    def total(cold=False):
        if cold:
            stats.ROWS.items.clear()
            stats.CACHE.items.clear()
        return client.get("/api/v1/stats/0", params={"tz": "Europe/Berlin"}).json()

    # 31 December: local midnight of Berlin (23:00 UTC) lies between the points, so both years get a part.
    record("2023-06-01", "2024-12-31")
    first = total()
    assert set(first["years"]) == {"2023", "2024", "2025"} and first["years"]["2024"] == first["years"]["2025"]
    record("2026-05-01")
    second = total()
    assert second["years"].items() > first["years"].items() and second["points"] == 12
    assert second == total(cold=True)
    year = client.get("/api/v1/stats/2025", params={"tz": "Europe/Berlin"}).json()
    assert year["metres"] == first["years"]["2025"] and year["delta_metres"] == 0
