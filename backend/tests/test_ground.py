import asyncio
import io
import os
import time

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from PIL import Image

from app import accounts, ground
from app.api import create_app

PNG = b"\x89PNG\r\n\x1a\nheights"


def jpeg(side, colour=(200, 30, 30)):
    out = io.BytesIO()
    Image.new("RGB", (side, side), colour).save(out, "JPEG")
    return out.getvalue()


def setup(folder, reply):
    asked = []

    def handler(request):
        asked.append(request)
        return reply(request)
    return ground.Ground(folder, httpx.MockTransport(handler)), asked


def age(g, kind, z, x, y, seconds):
    then = time.time()-seconds
    os.utime(g.path(kind, z, x, y), (then, then))


def test_area_and_box():
    assert ground.covers("dem", 14, 8555, 5359) and not ground.covers("dem", 15, 0, 0) and not ground.covers("dem", 2, 4, 0)
    assert ground.covers("photo", 17, *ground.span((8.2, 53.1, 8.2, 53.1), 17)[:2])
    assert not ground.covers("photo", 17, *ground.span((13.4, 52.5, 13.4, 52.5), 17)[:2])
    assert not ground.covers("photo", 11, 1071, 664) and not ground.covers("photo", 20, 548000, 340000)
    assert ground.bbox(0, 0, 0) == "-20037508.3428,-20037508.3428,20037508.3428,20037508.3428"


def test_heights_are_kept_and_compared(tmp_path):
    g, asked = setup(tmp_path, lambda r: httpx.Response(304) if "if-none-match" in r.headers else httpx.Response(200, content=PNG))

    async def run():
        same = await asyncio.gather(*(g.tile("dem", 3, 4, 2) for _ in range(5)))
        assert same == [PNG]*5 and len(asked) == 1  # one question for all
        assert await g.tile("dem", 3, 4, 2) == PNG and len(asked) == 1
        age(g, "dem", 3, 4, 2, ground.FRESH["dem"]+60)
        assert await g.tile("dem", 3, 4, 2) == PNG
        await asyncio.gather(*g.jobs.values())
        assert len(asked) == 2 and time.time()-g.path("dem", 3, 4, 2).stat().st_mtime < 60
        with pytest.raises(HTTPException) as e:
            await g.tile("dem", 15, 1, 1)
        assert e.value.status_code == 404
    asyncio.run(run())


def test_photo_shows_at_once_and_renews(tmp_path):
    now = {"body": jpeg(1024)}
    g, asked = setup(tmp_path, lambda r: httpx.Response(200, content=now["body"]))
    z, (x, y) = 17, ground.span((8.2, 53.1, 8.2, 53.1), 17)[:2]
    x, y = x-x % 2, y-y % 2

    def red(tile):
        return Image.open(io.BytesIO(tile)).getpixel((256, 256))[0] > 128

    async def run():
        # Four neighbours at the same time cost one question.
        four = await asyncio.gather(*(g.tile("photo", z, x+i, y+j) for j in range(2) for i in range(2)))
        assert len(asked) == 1 and asked[0].url.params["WIDTH"] == "1024" and all(red(t) for t in four)
        now["body"] = jpeg(1024, (20, 200, 20))
        assert await g.tile("photo", z, x, y) == four[0] and len(asked) == 1
        age(g, "photo", z, x, y, ground.DAY+60)
        assert await g.tile("photo", z, x, y) == four[0]
        await asyncio.gather(*g.jobs.values())
        assert not red(await g.tile("photo", z, x+1, y+1)) and len(asked) == 2
        # An error of the source never replaces a picture.
        now["body"] = b"<?xml version='1.0'?><ServiceExceptionReport/>"
        age(g, "photo", z, x, y, ground.DAY+60)
        good = await g.tile("photo", z, x, y)
        await asyncio.gather(*g.jobs.values(), return_exceptions=True)
        assert await g.tile("photo", z, x, y) == good
        with pytest.raises(HTTPException) as e:
            await g.tile("photo", z, x+2, y)
        assert e.value.status_code == 502
        small = await ground.answer(g, "photo256", z, x, y, lambda: None)
        assert Image.open(io.BytesIO(small.body)).size == (256, 256)
    asyncio.run(run())


def test_newest_question_first_and_renewals_last():
    async def run():
        gate, order = ground.Gate(1), []

        async def one(name, later=False):
            async with gate.enter(later):
                order.append(name)
                await asyncio.sleep(0)
        tasks = []
        for name, later in (("first", False), ("renewal", True), ("old", False), ("gone", False), ("new", False)):
            tasks.append(asyncio.create_task(one(name, later)))
        await asyncio.sleep(0)
        tasks[3].cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        assert order == ["first", "new", "old", "renewal"] and gate.free == 1
    asyncio.run(run())


def test_ahead_cuts_large_pictures(tmp_path, monkeypatch):
    big = Image.new("RGB", (2048, 2048))
    big.paste((250, 0, 0), (512, 0, 1024, 512))
    out = io.BytesIO()
    big.save(out, "JPEG", quality=95)
    g, asked = setup(tmp_path, lambda r: httpx.Response(200, content=out.getvalue()))
    monkeypatch.setattr(ground, "HOME", (8.2, 53.1, 8.2, 53.1))
    monkeypatch.setattr(ground, "AHEAD", range(14, 15))
    real = asyncio.sleep
    monkeypatch.setattr(ground.asyncio, "sleep", lambda s: real(0))

    async def run():
        await g.count()
        await g.ahead()
        assert len(asked) == 1 and asked[0].url.params["WIDTH"] == "2048"
        await g.ahead()
        assert len(asked) == 1  # nothing older than a month
    asyncio.run(run())
    files = sorted((tmp_path/"photo").glob("14/*/*.jpg"))
    assert len(files) == 16 and g.used["photo"] == sum(f.stat().st_size for f in files)
    x, y = ground.span(ground.HOME, 14)[:2]
    x, y = x-x % 4, y-y % 4
    red = [Image.open(g.path("photo", 14, x+i, y+j)).getpixel((256, 256))[0] > 200 for j in range(4) for i in range(4)]
    assert red == [k == 1 for k in range(16)]


def test_limit_drops_close_zooms_first(tmp_path, monkeypatch):
    g, _ = setup(tmp_path, lambda r: httpx.Response(500))
    for z, x in ((13, 1), (19, 1), (19, 2)):
        g.write("photo", g.path("photo", z, x, 1), b"x"*100)
    age(g, "photo", 19, 1, 1, 500)
    age(g, "photo", 13, 1, 1, 900)
    monkeypatch.setitem(ground.LIMITS, "photo", 210)
    g.trim("photo")
    assert g.used["photo"] <= 200 and g.path("photo", 13, 1, 1).exists() and not g.path("photo", 19, 1, 1).exists()


def test_route(tmp_path, monkeypatch):
    key = tmp_path/"key"
    key.write_bytes(os.urandom(64))
    monkeypatch.setenv("WEB1_KEY", str(key))
    with TestClient(create_app(), base_url=accounts.ORIGIN) as c:
        assert c.get("/api/v1/map/tiles/3/4/2?ground=dem").status_code == 404  # no folder: the browser asks the source
        c.app.state.ground.root = tmp_path/"g"
        (tmp_path/"g").mkdir()
        c.app.state.ground.write("dem", c.app.state.ground.path("dem", 3, 4, 2), PNG)
        r = c.get("/api/v1/map/tiles/3/4/2?ground=dem")  # without an account
        assert r.status_code == 200 and r.content == PNG and r.headers["content-type"] == "image/png"
        assert c.get("/api/v1/map/tiles/3/4/2?ground=other").status_code == 422
