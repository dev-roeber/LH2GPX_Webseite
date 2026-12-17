import json
import os
import time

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
    for i in range(2):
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
            SELECT user_id,track_id,segment_no,100,recorded_at+interval '60 seconds',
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
    assert stats["months"]["2020-01"]["metres"]>1000
    assert stats["regions"][0][2]==2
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
            json={"consent":True,"batch":"12345678-0000-0000-0000-000000000001",
                  "points":[{"lat":1,"lon":2,"time":"2026-01-01T00:00:00Z"}]})
    assert send().status_code==401
    assert client.post("/api/v1/devices/1/tracking?enabled=true").status_code==200
    # Exercise the actual streaming response, stopping after the first event.
    monkeypatch.setattr(tracker, "range", lambda _: range(1), raising=False)
    def latest():
        response = client.get("/api/v1/live/stream")
        assert response.headers["content-type"].startswith("text/event-stream")
        assert response.text.endswith("\n\n")
        return json.loads(response.text.removeprefix("data: "))
    assert latest() is None
    assert not send().json()["duplicate"]
    assert latest()[1:3] == [1, 2]
    assert send().json()["duplicate"]
    assert client.get("/api/v1/devices").json()["devices"][0][3]==1
    assert client.delete("/api/v1/devices/1").status_code==200
    assert send().status_code==401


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
    client.post(api+"privacy",json={"lat":0,"lon":0,"radius":10})
    assert client.get(api+"public/shares/"+year["token"]).status_code==200
