import asyncio
from io import BytesIO

import pytest
from fastapi import HTTPException
from PIL import Image

from app import rainpast


def picture(pixels):
    img = Image.new("RGBA", (256, 256), (0, 0, 0, 0))
    for at, colour in pixels.items():
        img.putpixel(at, colour)
    out = BytesIO()
    img.save(out, "PNG")
    return out.getvalue()


def test_colours_become_level_and_kind():
    def colour(table, i):
        return (*bytes.fromhex(table[i*6:i*6+6]), 255)
    # 40 steps per decade from 0.1 mm/h: step 40 is 1 mm/h (level 4), step 80 is 10 mm/h (level 9)
    data = rainpast.convert(picture({(3, 0): colour(rainpast.RAIN_COLOURS, 0), (4, 0): colour(rainpast.RAIN_COLOURS, 40),
                                     (5, 7): colour(rainpast.SNOW_COLOURS, 80), (6, 7): (191, 191, 191, 0)}))
    with Image.open(BytesIO(data)) as img:
        assert img.mode == "L" and img.size == (256, 256)
        assert [img.getpixel(p) for p in ((3, 0), (4, 0), (5, 7), (6, 7), (9, 9))] == [1, 4, 9 | 3 << 4, 0, 0]
    with pytest.raises((ValueError, OSError)):
        rainpast.convert(picture({})[:40])


def test_only_full_half_hours_and_two_zoom_levels(monkeypatch):
    asked = []

    async def fetch(key):
        asked.append(key)
        return b"x"
    monkeypatch.setattr(rainpast, "fetch", fetch)
    noon = 1720612800//60  # 2024-07-10 12:00 UTC
    assert asyncio.run(rainpast.tile(noon, 5, 16, 8)) == b"x" and asked == [(noon, 5, 16, 8)]
    for wrong in ((noon+10, 5, 16, 8), (noon, 6, 16, 8), (noon, 5, 32, 8), (noon, 3, 0, -1), (900000000//60, 5, 1, 1), (10**8, 5, 1, 1)):
        with pytest.raises(HTTPException) as e:
            asyncio.run(rainpast.tile(*wrong))
        assert e.value.status_code == 422
