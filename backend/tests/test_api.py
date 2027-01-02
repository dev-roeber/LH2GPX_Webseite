import json
import logging

import pytest
from fastapi.testclient import TestClient

from app.api import create_app
from app.version import VERSION


def test_lifecycle():
    api = create_app()
    with TestClient(api) as client:
        assert client.get("/api/v1/health").json() == {"status": "ok", "version": VERSION}
        assert client.get("/api/v1/ready").json() == {"status": "ready"}
        api.state.ready = False
        assert client.get("/api/v1/ready").status_code == 503
        assert client.get("/api/v1/health").status_code == 200
    assert not api.state.ready


@pytest.mark.parametrize("env,status", [("production",404),("staging",404),("development",200)])
def test_schema(monkeypatch, env, status):
    monkeypatch.setenv("LH2GPX_ENV", env)
    assert TestClient(create_app()).get("/api/v1/openapi.json").status_code == status


def test_config(monkeypatch):
    monkeypatch.setenv("LH2GPX_ENV", "other")
    with pytest.raises(ValueError):
        create_app()


def test_privacy(caplog):
    api = create_app()

    @api.get("/failure")
    async def failure(point: int):
        raise RuntimeError("PRIVATE")

    caplog.set_level(logging.INFO, logger="lh2gpx")
    with TestClient(api) as client:
        for path, status in [("/PRIVATE",404),("/failure?point=PRIVATE",422),
                             ("/failure?point=1",500)]:
            res = client.get(path, headers={"Authorization":"Bearer PRIVATE"})
            event = [r.message for r in caplog.records if r.name == "lh2gpx"][-1]
            assert "PRIVATE" not in event + res.text
            assert res.status_code == status == json.loads(event)["status"]
            assert json.loads(event)["route"] == (None if status == 404 else "/failure")
            assert json.loads(event).get("cause") == ("RuntimeError" if status == 500 else None)
            assert res.headers["x-request-id"] == json.loads(event)["request_id"]
            assert res.headers["cache-control"] == "no-store"
        assert client.post("/api/v1/health").status_code == 405
