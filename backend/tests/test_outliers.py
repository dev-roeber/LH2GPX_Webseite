import os
from datetime import date, datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app import accounts
from app.api import create_app
from app.stats import country_months


@pytest.fixture
def client(tmp_path, monkeypatch):
    file = tmp_path / "key"
    file.write_bytes(os.urandom(64))
    monkeypatch.setenv("WEB1_KEY", str(file))
    with TestClient(create_app(), base_url=accounts.ORIGIN) as c:
        yield c


def test_country_months():
    rows = [(date(2025, 1, 1), "DE"), (date(2026, 1, 1), "DE"), (date(2026, 1, 1), "NL"), (date(2026, 3, 1), "NL")]
    assert list(country_months(rows)["2026"].items()) == [("NL", [1, 0, 1]+[0]*9), ("DE", [1]+[0]*11)]
    assert list(country_months(rows)) == ["2026", "2025"]


@pytest.mark.skipif(not os.getenv("WEB1_TEST_DB"), reason="requires disposable PostGIS")
def test_outliers_and_countries(client, monkeypatch):
    async def verify(token, since):
        return "password", "outliers", os.urandom(32)
    monkeypatch.setattr(accounts, "identity", verify)
    client.headers.update({"Origin": accounts.ORIGIN, "X-Web1": "1"})
    client.post("/api/v1/auth/challenge")
    assert client.post("/api/v1/auth/link", json={"confirm": True}).status_code == 200
    pair = client.post("/api/v1/devices/pairings").json()
    token = client.post("/api/v1/devices/claim", json={"code": pair["code"], "name": "jump"}).json()["token"]
    client.post("/api/v1/devices/pairings/" + pair["id"] + "/confirm")
    assert client.post("/api/v1/devices/1/sync?enabled=true").status_code == 200
    app = {"Authorization": "Bearer " + token}

    def send(track, places, hour, gap=60):
        pts = [{"lat": lat, "lon": lon, "time": (datetime(2026, 6, 1, hour, tzinfo=timezone.utc)+timedelta(seconds=gap*i)).isoformat()}
               for i, (lat, lon) in enumerate(places)]
        return client.put("/api/v1/sync/tracks/12345678-0000-0000-0000-0000000000c"+track, headers=app, json={"start": 0, "points": pts}).json()["track"]
    # Walk in Oldenburg with one fix in Groningen (NL), then a day trip over the border.
    walk = [(53.14+i*.0005, 8.21) for i in range(8)]
    walk[4] = (53.22, 6.57)
    track = send("1", walk, 8)
    send("2", [(53.2, 7.0), (53.2, 7.01), (53.2, 7.4), (53.2, 7.41)], 15, 1500)
    # A flight over Belgium and France, seen on the way.
    send("3",
         [(53.05, 8.79), (53.05, 8.79)]+[(53-i*2.2, 8-i*1.2) for i in range(1, 6)]+[(39.55, 2.73), (39.55, 2.73)], 19, 1000)

    s = client.get("/api/v1/stats/2026").json()
    assert s["outliers"] == 1
    assert s["days"]["2026-06-01"]["metres"] < 1000
    assert s["countries"] == {"2026": {c: [0]*5+[1]+[0]*6 for c in ("DE", "ES", "NL")}}
    (row,) = [r for r in client.get("/api/v1/records/2026").json()["tracks"] if r[0] == track]
    assert row[2:4] == [0, 7] and row[8] == 7  # one unbroken stretch without the wrong fix
    assert len(client.get(f"/api/v1/tracks/{track}/points?segment=0&first=0&last=7").json()) == 7
    assert len(client.get(f"/api/v1/sync/tracks/{track}/points", headers=app).json()["points"]) == 8

    assert client.put("/api/v1/settings", json={"outliers": True}).status_code == 200
    shown = client.get("/api/v1/stats/2026").json()
    assert shown["outliers"] == 1 and len(client.get(f"/api/v1/tracks/{track}/points?segment=0&first=0&last=7").json()) == 8
    assert client.get("/api/v1/stats/0").json()["countries"] == shown["countries"]
