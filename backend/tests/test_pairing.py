"""Pairing that moves on by itself: long polls for the page and the app, check number, permissions, declining,
taking back. Older apps send only code and name and keep working."""

import os
import time
from threading import Thread

import pytest
from fastapi.testclient import TestClient
from app import accounts
from app.api import create_app

ME = "/api/v1/sync/settings"


@pytest.mark.skipif(not os.getenv("WEB1_TEST_DB"), reason="requires disposable PostGIS")
def test_pairing(tmp_path, monkeypatch):
    async def verify(token, since):
        return "password", "pairing-check", os.urandom(32)

    monkeypatch.setattr(accounts, "identity", verify)
    key = tmp_path / "key"
    key.write_bytes(os.urandom(64))
    monkeypatch.setenv("WEB1_KEY", str(key))
    with TestClient(create_app(), base_url=accounts.ORIGIN) as web:
        base = {"Origin": accounts.ORIGIN, "X-Web1": "1"}
        web.headers.update(base)
        web.post("/api/v1/auth/challenge")
        assert web.post("/api/v1/auth/link", json={"confirm": True}).status_code == 200

        def code():
            out = web.post("/api/v1/devices/pairings").json()
            assert out["ttl"] == 300 and out["url"].endswith("/pair#" + out["code"])
            return out

        def claim(pin, **more):
            return web.post("/api/v1/devices/claim", json=dict(code=pin, name="Gerät", **more))

        def bearer(token):
            return {"Authorization": "Bearer " + token}

        def later(call):
            out = []

            def run():
                begin = time.monotonic()
                out.extend([call().json(), time.monotonic() - begin])

            thread = Thread(target=run)
            thread.start()
            time.sleep(1)
            assert not out, "answered although nothing changed"
            return thread, out

        # The page waits and sees the request as soon as the app sends it.
        first = code()
        empty = web.get("/api/v1/devices").json()
        assert empty["devices"] == [] and empty["pending"] == []
        thread, out = later(lambda: web.get(f"/api/v1/devices?wait=15&have={empty['rev']}"))
        claimed = claim(first["code"], platform="ios", model="iPhone 17").json()
        thread.join(10)
        seen, took = out
        assert took < 5
        request = seen["pending"][0]
        assert request[:4] == [first["id"], "Gerät", "ios", "iPhone 17"]
        assert request[4] == claimed["check"] and len(claimed["check"]) == 2
        assert 290 < request[5] <= 300 and claimed["expires_in"] == 300 and claimed["state"] == "pending"
        # Why a code does not work.
        assert [claim(x).json()["detail"] for x in (first["code"], "A" * 20)] == ["used", "unknown"]
        assert claim(first["code"]).status_code == 409

        # The app waits for the owner.
        me = bearer(claimed["token"])
        now = web.get(ME, headers=me).json()
        assert (now["state"], now["check"], now["label"]) == ("pending", claimed["check"], "Gerät")
        thread, out = later(lambda: web.get(ME + "?wait=15&have=pending", headers=me))
        done = web.post(f"/api/v1/devices/pairings/{first['id']}/confirm", json={"sync": True}).json()
        assert done == {"slot": 1, "enabled": False, "sync": True}
        thread.join(10)
        assert out[1] < 5 and (out[0]["state"], out[0]["sync"], out[0]["tracking"]) == ("ready", True, False)
        # Last sync of the device appears after its first request.
        assert web.get("/api/v1/devices").json()["devices"][0][8] is None
        assert web.get("/api/v1/sync/changes", headers=me).status_code == 200
        row = web.get("/api/v1/devices").json()["devices"][0]
        assert row[:2] == [1, "Gerät"] and row[4:7] == [True, "ios", "iPhone 17"] and row[7] and row[8]

        # Declined: the request is gone for the app, no device appears.
        other = code()
        token = claim(other["code"]).json()["token"]
        assert web.post(f"/api/v1/devices/pairings/{other['id']}/confirm", json={"accept": False}).json() == {"declined": True}
        assert web.get(ME, headers=bearer(token)).json()["state"] == "gone"
        assert len(web.get("/api/v1/devices").json()["devices"]) == 1

        # Taken back in the app.
        other = code()
        token = claim(other["code"]).json()["token"]
        assert web.delete(ME, headers=bearer(token)).json() == {"state": "gone"}
        assert web.get("/api/v1/devices").json()["pending"] == []

        # Apps 2.0 and 2.1: confirm without a body allows nothing, both switches follow on the website.
        old = code()
        token = claim(old["code"]).json()["token"]
        assert web.get("/api/v1/devices").json()["pending"][0][2] is None
        assert web.post(f"/api/v1/devices/pairings/{old['id']}/confirm").json()["enabled"] is False
        assert web.get("/api/v1/sync/changes", headers=bearer(token)).status_code == 401
        web.post("/api/v1/devices/2/sync?enabled=true").raise_for_status()
        assert web.get("/api/v1/sync/changes", headers=bearer(token)).status_code == 200

        # Three devices are the limit, and the app is told so.
        third, fourth = code(), None
        token = claim(third["code"]).json()["token"]
        web.post(f"/api/v1/devices/pairings/{third['id']}/confirm").raise_for_status()
        fourth = code()
        assert claim(fourth["code"]).json()["detail"] == "full"
        # Disconnecting in the app removes the device from the account, others stay.
        assert web.delete(ME, headers=bearer(token)).status_code == 200
        assert [d[0] for d in web.get("/api/v1/devices").json()["devices"]] == [1, 2]
        assert web.get(ME, headers={"Authorization": "Basic x"}).status_code == 401
        web.headers.clear()
        assert web.get(ME, headers=me).status_code == 403
