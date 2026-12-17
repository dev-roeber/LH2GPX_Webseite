import os
import time

import pytest
from fastapi.testclient import TestClient

from app import accounts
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
    assert client.post("/api/v1/auth/link", json={"confirm":False}).status_code == 403
    assert client.post("/api/v1/auth/link", json={"confirm":True}).status_code == 401
    assert client.post("/api/v1/guest/session").json()["ttl"] == 1800
    assert client.post("/api/v1/guest/session").status_code == 429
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
    assert client.post("/api/v1/auth/logout").status_code == 200
    assert client.get("/api/v1/auth/me").status_code == 401
