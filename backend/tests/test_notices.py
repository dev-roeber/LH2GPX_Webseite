import os
from datetime import date, datetime, timedelta, timezone

import pytest

from app import accounts, notices
from tests.test_sync import DB, client  # noqa: F401


def test_texts():
    days = {date(2025, 12, 31): 12345, date(2023, 12, 31): 900, date(2024, 12, 31): 200, date(2025, 12, 1): 100000,
            date(2025, 11, 3): 50000}
    note = notices.memory(days, date(2026, 12, 31), "km")
    assert note["title"] == "Heute vor einem Jahr" and note["key"] == "memory:2026-12-31"
    assert note["body"] == "Mi, 31.12.2025: 12,3 km unterwegs. Wege von diesem Tag gibt es aus 2 Jahren."
    assert note["link"] == "day=2025-12-31"
    assert notices.memory(days, date(2026, 12, 30), "km") is None
    report = notices.month(days, date(2026, 1, 1), "mi")
    assert report["key"] == "month:2025-12" and report["body"] == "69,8 mi an 2 Tagen. 125 % mehr als im November."
    assert notices.month(days, date(2026, 3, 1), "km") is None
    assert notices.distance(1234567, "km") == "1.235 km"


@DB
def test_notices(client, monkeypatch):  # noqa: F811
    async def verify(token, since):
        return "password", "notices", os.urandom(32)
    monkeypatch.setattr(accounts, "identity", verify)
    monkeypatch.setattr(notices, "today", lambda tz: date(2027, 1, 2))
    client.headers.update({"Origin": accounts.ORIGIN, "X-Web1": "1"})
    client.post("/api/v1/auth/challenge")
    assert client.post("/api/v1/auth/link", json={"confirm": True}).status_code == 200
    apps = []
    for slot in (1, 2):
        pair = client.post("/api/v1/devices/pairings").json()
        token = client.post("/api/v1/devices/claim", json={"code": pair["code"], "name": "phone"}).json()["token"]
        client.post("/api/v1/devices/pairings/"+pair["id"]+"/confirm")
        assert client.post(f"/api/v1/devices/{slot}/sync?enabled=true").status_code == 200
        apps.append({"Authorization": "Bearer "+token})
    phone, tablet = apps
    url, web = "/api/v1/sync/changes?tz=Europe/Berlin", "/api/v1/settings?tz=Europe/Berlin"
    assert client.post(url, json={"notices": []}).status_code == 401
    ways = [{"lat": 53.1+i/100, "lon": 8.2, "time": f"{day}T10:{i:02d}:00Z"}
            for day in ("2025-01-04", "2026-12-05") for i in range(3)]
    client.put("/api/v1/sync/tracks/12345678-0000-0000-0000-0000000000a7", headers=phone, json={"start": 0, "points": ways})

    def push(who, *items):
        r = client.post(url, headers=who, json={"notices": list(items)})
        assert r.status_code == 200, r.text
        return {n["key"]: n for n in r.json()["notices"]}
    first = push(phone)
    assert set(first) == {"memory:2027-01-04", "month:2026-12"}
    ahead = first["memory:2027-01-04"]
    assert ahead["kind"] == "memory" and ahead["title"] == "Heute vor zwei Jahren" and not ahead["read"]
    assert datetime.fromisoformat(ahead["due"]) == datetime(2027, 1, 4, 8, tzinfo=timezone.utc)

    # A device adds its own notice once; read and dismissed hold everywhere and are never taken back.
    own = {"key": "recording:12345678-0000-0000-0000-0000000000a7", "title": "Aufnahme unterbrochen", "body": "Kein GPS."}
    assert not push(phone, own)[own["key"]]["read"]
    assert push(tablet, {"key": own["key"], "read": True})[own["key"]]["read"]
    again = push(phone, {**own, "title": "Anderer Text"})[own["key"]]
    assert again["read"] and not again["dismissed"] and again["title"] == own["title"]
    shown = client.post(web, json={"notices": [{"key": "month:2026-12", "dismissed": True}]}).json()["notices"]
    assert [n["dismissed"] for n in shown if n["key"] == "month:2026-12"] == [True]
    feed = client.get(url+"&include_notices=true", headers=tablet).json()
    assert [n["read"] for n in feed["notices"] if n["kind"] == "month"] == [True]
    assert "notices" not in client.get(url, headers=tablet).json()
    assert "unknown:1" not in push(phone, {"key": "unknown:1", "read": True})

    # Switched off for the account: what was planned goes, what was dismissed stays.
    client.put("/api/v1/settings", json={"notice_memory": False})
    assert set(push(phone)) == {"month:2026-12", own["key"]}
    late = (datetime.now(timezone.utc)-timedelta(days=100)).isoformat()
    for bad in ({"key": "x"}, {"key": "a:b", "title": ""}, {"key": "a:b", "title": "x\x00"}, {"key": "a:b", "title": "x", "due": late}):
        assert client.post(url, headers=phone, json={"notices": [bad]}).status_code == 422
    # A track name reaches the other devices, by either id, and can be taken back.
    def names(*items):
        return client.post(url, headers=phone, json={"names": [dict(track=t, name=n) for t, n in items]})
    mine, other = "12345678-0000-0000-0000-0000000000a7", "12345678-0000-0000-0000-0000000000ff"
    assert names((mine, " Heimweg "), (other, "fehlt")).json()["renamed"] == [mine]
    start = client.get(url, headers=tablet).json()
    track = next(c for c in start["changes"] if c["kind"] == "track" and c["client"] == mine)
    assert track["name"] == "Heimweg"
    # The website shows the name at once and can change it, although the points of the year are cached.
    def year():
        return client.get("/api/v1/records/2025?tz=Europe/Berlin").json()["names"]
    assert year() == {track["id"]: "Heimweg"}
    assert client.post(web, json={"names": [{"track": track["id"], "name": "Zur Arbeit"}]}).json()["renamed"] == [track["id"]]
    assert year() == {track["id"]: "Zur Arbeit"}
    assert names((track["id"], "")).json()["renamed"] == [track["id"]]
    assert year() == {}
    later = client.get(url+"&after="+start["cursor"], headers=tablet).json()["changes"]
    assert [c["name"] for c in later if c["kind"] == "track"] == [None]
    assert names((mine, "x"*81)).status_code == 422 and names((mine, "a\nb")).status_code == 422
    assert client.post("/api/v1/sync/changes?tz=Mars/Base", headers=phone, json={}).status_code == 422
