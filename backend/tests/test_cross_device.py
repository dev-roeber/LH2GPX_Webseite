"""Contract smoke test for two approved device tokens and one web session."""

import os
import io
from datetime import datetime, timezone, timedelta
from uuid import uuid4

import pytest
from PIL import Image
from fastapi.testclient import TestClient
from app import accounts
from app.api import create_app


@pytest.mark.skipif(not os.getenv("WEB1_TEST_DB"), reason="requires disposable PostGIS")
def test_two_devices(tmp_path, monkeypatch):
    async def verify(token, since):
        return "password", "cross-check", os.urandom(32)

    monkeypatch.setattr(accounts, "identity", verify)
    key = tmp_path / "key"
    key.write_bytes(os.urandom(64))
    monkeypatch.setenv("WEB1_KEY", str(key))
    with TestClient(create_app(), base_url=accounts.ORIGIN) as web:
        web.headers.update({"Origin": accounts.ORIGIN, "X-Web1": "1"})
        web.post("/api/v1/auth/challenge")
        assert web.post("/api/v1/auth/link", json={"confirm": True}).status_code == 200

        def device(slot, name):
            code = web.post("/api/v1/devices/pairings").json()
            claimed = web.post(
                "/api/v1/devices/claim", json={"code": code["code"], "name": name}
            ).json()
            web.post(
                "/api/v1/devices/pairings/" + code["id"] + "/confirm"
            ).raise_for_status()
            headers = {"Authorization": "Bearer " + claimed["token"]}
            assert web.get("/api/v1/sync/changes", headers=headers).status_code == 401
            web.post(f"/api/v1/devices/{slot}/sync?enabled=true").raise_for_status()
            return headers

        android = device(1, "Android")
        ios = device(2, "iPhone")
        url = "/api/v1/sync/"
        start = datetime(2026, 5, 1, tzinfo=timezone.utc)
        points = [
            dict(
                lat=52 + i / 100000,
                lon=13,
                time=(start + timedelta(seconds=i)).isoformat(),
            )
            for i in range(1001)
        ]
        path = url + "tracks/" + str(uuid4())
        for offset, size, expected in [(0, 1000, 1000), (0, 1000, 0), (1000, 1, 1)]:
            out = web.put(
                path,
                headers=android,
                json={"start": offset, "points": points[offset : offset + size]},
            )
            out.raise_for_status()
            assert out.json()["stored"] == expected
        track = out.json()["track"]
        page = web.get(url + "changes", headers=ios).json()
        assert page["changes"][0]["points"] == 1001
        data = url + "tracks/" + track + "/points"
        assert len(web.get(data + "?limit=1000", headers=ios).json()) == 1000
        assert (
            web.get(data + "?after_segment=0&after_seq=999", headers=ios).json()[0][1]
            == 1000
        )
        web.put(
            url + "settings", headers=ios, json={"theme": "dark"}
        ).raise_for_status()
        web.put(
            url + "settings", headers=android, json={"units": "mi"}
        ).raise_for_status()
        assert web.get("/api/v1/settings").json()["data"] == {
            "theme": "dark",
            "units": "mi",
        }
        jpeg = io.BytesIO()
        Image.new("RGB", (50, 30), "green").save(jpeg, "JPEG")
        photo = web.post(
            url + "photos/" + str(uuid4()),
            headers=android,
            params={"taken": start.isoformat(), "lat": 52, "lon": 13},
            content=jpeg.getvalue(),
        ).json()
        assert (
            web.get(url + "photos/" + photo["id"], headers=ios).headers["content-type"]
            == "image/jpeg"
        )
        # Web sharing must use the same track as the device clients. A zone
        # created on either device invalidates previously shared track snapshots.
        def share():
            response = web.post("/api/v1/shares", json={
                "kind": "track", "track": track, "title": "Test", "days": 7,
            })
            response.raise_for_status()
            link = response.json()
            assert link["url"] == "/share.html#" + link["token"]
            assert web.get("/api/v1/shares").json()[0]["id"] == link["id"]
            public = "/api/v1/public/shares/" + link["token"]
            assert web.get(public).json()["title"] == "Test"
            return link["id"], public

        share_id, public = share()
        web.delete("/api/v1/shares/" + share_id).raise_for_status()
        assert web.get(public).status_code == 404
        _, public = share()
        zone = web.post(
            url + "zones", headers=ios, json={"lat": 52, "lon": 13, "radius": 100}
        ).json()
        assert web.get(public).status_code == 404
        assert web.get("/api/v1/shares").json() == []
        assert web.get("/api/v1/privacy").json()[0]["id"] == zone["id"]
        changed = web.get(
            url + "changes", headers=android, params={"after": page["cursor"]}
        ).json()
        by_kind = {item["kind"]: item for item in changed["changes"]}
        assert by_kind["photo"]["lat"] is None
        assert 0 < by_kind["track"]["points"] < 1001
        assert len(web.get(data, headers=android).json()) == by_kind["track"]["points"]
        web.delete(url + "tracks/" + track, headers=ios).raise_for_status()
        tombstones = web.get(
            url + "changes", headers=android, params={"after": changed["cursor"]}
        ).json()
        assert any(c["id"] == track and c["deleted"] for c in tombstones["changes"])
        web.post("/api/v1/devices/1/sync?enabled=false").raise_for_status()
        assert web.get(url + "changes", headers=android).status_code == 401
        assert web.get(url + "changes", headers=ios).status_code == 200
