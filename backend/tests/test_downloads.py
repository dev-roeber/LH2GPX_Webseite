import asyncio

import pytest
from fastapi import HTTPException

from app import downloads
from app.downloads import Download

SCOPE = {"type": "http", "asgi": {"version": "3.0", "spec_version": "2.4"}}


def test_slots_and_stalled_client(monkeypatch):
    monkeypatch.setattr(downloads, "STALL", .05)
    closed = []

    async def body(n):
        try:
            while True:
                yield b"x"
        finally:
            closed.append(n)

    async def run():
        async def receive():
            await asyncio.sleep(60)

        async def stalled(message):
            if message["type"] == "http.response.body":
                await asyncio.sleep(60)
        first, second = Download("a", body(1)), Download("a", body(2))
        with pytest.raises(HTTPException) as err:
            Download("a", body(3))
        assert err.value.status_code == 429 and err.value.headers["Retry-After"]
        others = [Download("b", body(4)), Download("c", body(5))]
        with pytest.raises(HTTPException):
            Download("d", body(6))
        for item in (first, second, *others):
            with pytest.raises(BaseException):  # noqa: B017 - TimeoutError, or a group around it
                await asyncio.wait_for(item(SCOPE, receive, stalled), 5)
        assert closed == [1, 2, 4, 5]
        assert not downloads._active
    asyncio.run(run())
