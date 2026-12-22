import asyncio
import json
import os
import socket
from datetime import datetime, timedelta, timezone

import psycopg
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.traffic import Traffic, classify, install, traffic_routes


def line(uri, size, read=0):
    return json.dumps({"request": {"uri": uri}, "size": size, "bytes_read": read, "status": 200}).encode()


@pytest.mark.parametrize("uri,kind", [
    ("/", "page"), ("/index.html", "page"), ("/web.js", "code"), ("/tokens.css", "code"),
    ("/icon.png", "media"), ("/DM.woff2", "media"), ("/geo", "geo"), ("/api/v1", "api"), ("/auth", "api"),
    ("/data.json", "other"), ("/.env", "other"), ("/wp-admin", "other"),
])
def test_classify(uri, kind):
    assert classify(uri) == kind


class Db:
    """Collects upserts like the table would; `fail` simulates an unreachable database."""
    def __init__(self):
        self.rows, self.fail = {}, False

    async def __call__(self):
        if self.fail:
            raise OSError
        return self

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_):
        pass

    async def execute(self, _, values):
        hour, kind, *numbers = values
        old = self.rows.get((hour, kind), [0, 0, 0])
        self.rows[hour, kind] = [a + b for a, b in zip(old, numbers)]


def test_counts_live_and_survives_database_outage():
    now, db = [1_800_000_000.0], Db()
    t = Traffic(db, lambda: now[0])
    t.datagram_received(line("/web.js", 6000, 0), None)
    t.datagram_received(line("/api/v1", 600, 1200), None)
    for junk in (b"", b"{", b"[]", b'{"size":1}', line("/x", -5), b"\xff"):
        t.datagram_received(junk, None)
    now[0] += 10
    live = t.live()
    assert (live["sent_per_s"], live["received_per_s"], live["requests_per_min"]) == (110, 20, 2)
    assert live["minutes"][59] == [6600, 1200, 2] and live["observed_minutes"] == 1
    db.fail = True
    with pytest.raises(OSError):
        asyncio.run(t.flush())
    t.datagram_received(line("/web.js", 4), None)
    db.fail = False
    asyncio.run(t.flush())
    asyncio.run(t.flush())
    assert db.rows == {(1_800_000_000, "code"): [6004, 0, 2], (1_800_000_000, "api"): [600, 1200, 1]}
    now[0] += 3600
    t.datagram_received(line("/", 1), None)
    assert sum(m[2] for m in t.live()["minutes"]) == 1 and len(t.recent) == 1


def test_receives_datagrams():
    async def run():
        db = Db()
        t = Traffic(db)
        await t.start(0, "127.0.0.1")
        port = t.transport.get_extra_info("sockname")[1]
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.sendto(line("/geo", 77), ("127.0.0.1", port))
        for _ in range(50):
            if t.last:
                break
            await asyncio.sleep(.02)
        await t.stop()
        return list(db.rows.items())
    [((_, kind), row)] = asyncio.run(run())
    assert kind == "geo" and row == [77, 0, 1]


@pytest.mark.skipif(os.getenv("WEB1_TEST_DB") != "1", reason="isolated PostGIS only")
def test_history_against_database():
    async def connect():
        return await psycopg.AsyncConnection.connect(
            host=os.environ["WEB1_HOST"], dbname="web1", user="web1_api",
            password=open(os.environ["WEB1_PASSWORD"]).read().strip())

    async def admin(request, db):
        return None

    app = FastAPI()
    install(app, connect)
    app.include_router(traffic_routes(app, connect, admin), prefix="/api/v1")
    t = app.state.traffic
    # 23:00 UTC in winter belongs to the next day in Germany.
    late = datetime(2025, 1, 10, 23, tzinfo=timezone.utc)
    url = "/api/v1/admin/traffic?day=2025-01-11"

    def read(c):
        r = c.get(url).json()
        days = {d["day"]: d["kinds"] for d in r["days"]}
        hours = {(d, h): values for d, h, *values in r["hours"]}
        none = [0, 0, 0]
        return r, [days.get("2025-01-11", {}).get("api", none), days.get("2025-01-10", {}).get("code", none),
                   hours.get(("2025-01-11", 0), none), hours.get(("2025-01-10", 23), none)]

    with TestClient(app) as c:
        _, before = read(c)  # rows only ever add up, so repeated runs compare the difference
        t.pending = {(int(late.timestamp()), "api"): [100, 5, 1],
                     (int((late - timedelta(hours=1)).timestamp()), "code"): [40, 0, 2]}
        r, after = read(c)
        assert [[y - x for x, y in zip(a, b)] for a, b in zip(before, after)] == [
            [100, 5, 1], [40, 0, 2], [100, 5, 1], [40, 0, 2]]
        assert r["since"] and r["day"] == "2025-01-11"
        assert c.get("/api/v1/admin/traffic?day=2999-01-01").json()["day"] == r["today"]
        assert c.get("/api/v1/admin/traffic?day=x").status_code == 422
        assert set(c.get("/api/v1/admin/traffic?live=1").json()) == {"live"}
