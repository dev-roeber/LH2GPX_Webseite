"""Rain of the past, worldwide, every 30 minutes since June 2000 (NASA GPM IMERG through NASA GIBS, CC0).

Only the server talks to NASA, so NASA never sees who looks at which day and place. Tiles are about 1250 km
(zoom 5) or 5000 km (zoom 3) wide and cached without any reference to an account."""
import asyncio
import struct
import time
import zlib
from bisect import bisect_right
from collections import OrderedDict
from datetime import datetime, timezone
from io import BytesIO

import httpx
from fastapi import HTTPException
from PIL import Image

URL = ("https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/IMERG_Precipitation_Rate_30min/default/"
       "%Y-%m-%dT%H:%M:00Z/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png")
START, STEP = 959817600//60, 30  # 2000-06-01, minutes
STEPS = (.1, .2, .4, 1, 2, 3, 5, 7.5, 10, 15, 30, 45, 75, 100)  # mm/h, as in dist/radar.js
SNOW = 3
# Colours of NASA's scale "GPM_Precipitation_Rate" (v1.3): 110 steps from 0.1 mm/h, 40 per decade; first rain, then snow.
RAIN_COLOURS = (
    "00764e00784b007b48007e4500814200833e00863a008936008c32008e2e00912900942400971f00991a009c14009f0f00a20900a503"
    "03a70009aa0010ad0017b0001eb20026b5002db80035bb003dbd0045c0004ec30056c6005fc80068cb0072ce007bd10085d4008fd600"
    "99d900a3dc00aedf00b8e100c3e400cfe700daea00e6ec00efed00f2e600f5e000f7d900fad200fdca00ffc201ffb904ffb006ffa809"
    "ffa00cff980fff9011ff8814ff8117ff7a1aff731cff6c1fff6522ff5f25ff5927ff532aff4d2dff4730ff4233ff342cff2626ff2020"
    "ff1a1aff1313ff0d0dff0707ff0101fa0000f30000ed0000e70000e10000da0000d40000ce0000c80000c20000bb0000b50000af0000"
    "a90000a200009c00009600009000008a00008300007d00007700007100006a00006400005e00005800005200004b00004500003f0000"
    "390000330000")
SNOW_COLOURS = (
    "b1faeeaefaefaaf9efa7f8f0a4f8f1a1f7f29ef6f39bf5f498f4f495f1f392eef28febf18ce7f089e4ef86e0ee84dded81d9ec7ed5ea"
    "7cd1e979cde876c9e674c5e571c1e46fbde26db8e16ab4df68b0dd66abdc63a7da61a2d85f9ed75d99d55b95d35990d1578ccf5587cd"
    "5383cb517ec94f7ac74d75c54f73c44d70c54c6dc64b6ac74a66c94963ca485fcb465ccc4558cd4454ce4350d0424cd14048d23f44d3"
    "3e40d43f3dd5413cd7433bd84539d94838da4a37db4d36dc5035de5334df5632e05931e15c30e25f2fe4632ee5662de66a2be76a25e8"
    "6a1fe86b19e96d14e96f12e57010e1720fdd740dd9750cd5770bd1780acc790ac77a0ac17a09bc7b09b77b09b27b09ac7a08a77a08a2"
    "79089d78089877079276078d74078872068370067d6e06786c067369056e6605696305635e045d59045654044f4f044849034244033c"
    "3f03363a0330")
CODES = {bytes.fromhex(colours[i*6:i*6+6]): bisect_right(STEPS, 10**(i/40-1)+1e-9) | kind << 4
         for colours, kind in ((RAIN_COLOURS, 0), (SNOW_COLOURS, SNOW)) for i in range(110)}
tiles = OrderedDict()  # finished pictures, about 5 kB each
running = {}


def convert(data):
    """NASA's coloured tile as grey values: level in the low four bits, kind above, 15 = no measurement."""
    with Image.open(BytesIO(data), formats=["PNG"]) as img:
        if img.size != (256, 256):
            raise ValueError("size")
        rgba = img.convert("RGBA").tobytes()
    memo, out = {}, bytearray()
    for i in range(0, len(rgba), 4):
        if i % 1024 == 0:
            out.append(0)  # PNG filter of the row
        pixel = rgba[i:i+4]
        code = memo.get(pixel)
        if code is None:
            code = memo[pixel] = CODES.get(pixel[:3], 0) if pixel[3] else 0
        out.append(code)

    def part(kind, body):
        return struct.pack(">I", len(body))+kind+body+struct.pack(">I", zlib.crc32(kind+body))
    return (b"\x89PNG\r\n\x1a\n"+part(b"IHDR", struct.pack(">IIBBBBB", 256, 256, 8, 0, 0, 0, 0))
            + part(b"IDAT", zlib.compress(bytes(out), 6))+part(b"IEND", b""))


async def tile(minute, z, x, y, miss=lambda: None):
    """One converted tile, or None when NASA has no picture for that time. miss() runs before an upstream call."""
    now = time.time()//60
    if minute % STEP or not START <= minute <= now or z not in (3, 5) or not (0 <= x < 2**z and 0 <= y < 2**z):
        raise HTTPException(422)
    key = (minute, z, x, y)
    cached = tiles.get(key)
    if cached and cached[0] > time.monotonic():
        tiles.move_to_end(key)
        return cached[1]
    task = running.get(key)
    if task is None:
        miss()
        task = running[key] = asyncio.create_task(fetch(key))
        task.add_done_callback(lambda done: (running.pop(key, None), done.cancelled() or done.exception()))
    return await asyncio.shield(task)


async def fetch(key):
    minute, z, x, y = key
    url = datetime.fromtimestamp(minute*60, timezone.utc).strftime(URL).format(z=z, x=x, y=y)
    try:
        async with httpx.AsyncClient(timeout=12, trust_env=False) as client:
            response = await client.get(url)
            if response.status_code == 404:
                picture = None
            else:
                response.raise_for_status()
                if len(response.content) > 400_000:
                    raise ValueError("size")
                picture = await asyncio.to_thread(convert, response.content)
    except (httpx.HTTPError, ValueError, OSError):
        raise HTTPException(502) from None
    # NASA replaces the first estimate within some days; missing pictures may still arrive.
    old = minute < time.time()//60-7*1440
    tiles[key] = (time.monotonic()+(7*86400 if old else 1800), picture)
    if len(tiles) > 6000:
        tiles.popitem(last=False)
    return picture
