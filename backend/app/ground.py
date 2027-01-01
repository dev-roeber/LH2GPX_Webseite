"""Terrain heights and aerial photos kept on our own server, for the 3D map (dist/terrain.js, dist/mapx.js).

Heights: Mapzen Terrain Tiles on AWS (terrarium PNG, zoom 0-14), unchanged since 2017. A stored tile is compared
with the source again after a week. Photos: DOP20 of the LGLN (Lower Saxony, CC BY 4.0), zoom 12-19, always stored
with 512 px. The LGLN takes seconds per picture, so a stored one is shown at once and, if older than a day, fetched
again in the background: whoever looks next sees the newest. The LGLN needs about as long for four tiles as for one,
so photos are always asked for in blocks of two by two, and the newest question goes first: it belongs to what is on
the screen now. For the home region the photos are fetched ahead, sixteen at a time.

Nothing here belongs to an account. The files may be deleted at any time; they come back by themselves."""
import asyncio
import contextlib
import hashlib
import heapq
import io
import logging
import math
import os
import time
from pathlib import Path

import httpx
from fastapi import HTTPException, Response
from PIL import Image

log = logging.getLogger("lh2gpx.ground")
DAY = 86400
HEIGHTS = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium"
PHOTOS = "https://opendata.lgln.niedersachsen.de/doorman/noauth/dop_wms"
AREA = (6.6, 51.28, 11.6, 53.9)     # Lower Saxony, as in dist/region.js
HOME = (7.69, 53.05, 8.67, 53.73)   # Oldenburg, Ammerland, Wesermarsch
AHEAD = range(12, 18)
SIDE = 512
MONTH = 30*DAY
LIMITS = {"dem": 5*1024**3, "photo": 20*1024**3}
FRESH = {"dem": 7*DAY, "photo": DAY}
WAITING = 80  # questions under way; beyond that the browser asks the source itself
BLOCK = 2


def column(lon, z):
    return int((lon+180)/360*2**z)


def row(lat, z):
    return int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*2**z)


def span(box, z):
    west, south, east, north = box
    return column(west, z), row(north, z), column(east, z), row(south, z)


def covers(kind, z, x, y):
    if not (0 <= x < 2**z and 0 <= y < 2**z):
        return False
    if kind == "dem":
        return 0 <= z <= 14
    if not 12 <= z <= 19:
        return False
    x0, y0, x1, y1 = span(AREA, z)
    return x0 <= x <= x1 and y0 <= y <= y1


def bbox(z, x, y, n=1):
    """Web Mercator corners of n by n tiles, for the WMS."""
    size = 40075016.68557849/2**z
    west, north = x*size-20037508.342789244, 20037508.342789244-y*size
    return ",".join(f"{v:.4f}" for v in (west, north-n*size, west+n*size, north))


def photo_query(z, x, y, n=1):
    return dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS="ni_dop20", STYLES="", CRS="EPSG:3857",
                BBOX=bbox(z, x, y, n), WIDTH=SIDE*n, HEIGHT=SIDE*n, FORMAT="image/jpeg")


def cut(data, n):
    """The n by n single tiles of one large picture, row by row."""
    with Image.open(io.BytesIO(data)) as image:
        image = image.convert("RGB")
        if image.size != (SIDE*n, SIDE*n):
            raise ValueError("unexpected picture size")
        tiles = []
        for j in range(n):
            for i in range(n):
                out = io.BytesIO()
                image.crop((i*SIDE, j*SIDE, (i+1)*SIDE, (j+1)*SIDE)).save(out, "JPEG", quality=85)
                tiles.append(out.getvalue())
        return tiles


def shrink(data):
    with Image.open(io.BytesIO(data)) as image:
        out = io.BytesIO()
        image.convert("RGB").resize((256, 256), Image.LANCZOS).save(out, "JPEG", quality=88)
        return out.getvalue()


class Gate:
    """Lets a few through at a time. Questions someone waits for go before renewals, and the newest goes first."""
    def __init__(self, free):
        self.free, self.count, self.waiting = free, 0, []

    @contextlib.asynccontextmanager
    async def enter(self, later=False):
        if self.free > 0:
            self.free -= 1
        else:
            self.count += 1
            place = [later, -self.count, asyncio.get_running_loop().create_future()]
            heapq.heappush(self.waiting, place)
            try:
                await place[2]
            except asyncio.CancelledError:
                if place[2].done() and not place[2].cancelled():  # it was just let in
                    self.leave()
                raise
        try:
            yield
        finally:
            self.leave()

    def leave(self):
        while self.waiting:
            turn = heapq.heappop(self.waiting)[2]
            if not turn.done():
                turn.set_result(None)
                return
        self.free += 1


class Ground:
    def __init__(self, folder=None, transport=None):
        folder = folder or os.getenv("WEB1_GROUND")
        self.root = Path(folder) if folder else None
        self.client = httpx.AsyncClient(timeout=httpx.Timeout(45, connect=8), trust_env=False, transport=transport,
                                        limits=httpx.Limits(max_connections=40, keepalive_expiry=60))
        self.gates = {"dem": Gate(24), "photo": Gate(6)}
        self.jobs, self.used, self.tasks = {}, {}, []

    @property
    def on(self):
        return self.root is not None and os.access(self.root, os.W_OK)

    def path(self, kind, z, x, y):
        return self.root/kind/str(z)/str(x)/(str(y)+(".png" if kind == "dem" else ".jpg"))

    # ---- files -------------------------------------------------------------------------------------------------
    def read(self, path):
        try:
            return path.read_bytes(), time.time()-path.stat().st_mtime
        except OSError:
            return None, 0

    def write(self, kind, path, data):
        before = path.stat().st_size if path.exists() else 0
        path.parent.mkdir(parents=True, exist_ok=True)
        part = path.with_name(f".{path.name}.{os.getpid()}-{time.monotonic_ns()}")
        try:
            part.write_bytes(data)
            os.replace(part, path)
        finally:
            part.unlink(missing_ok=True)
        if kind in self.used:
            self.used[kind] += len(data)-before

    def trim(self, kind):
        """Counts what is stored. Above the limit, the closest zooms and among them the oldest files go first."""
        files = []
        for path in (self.root/kind).glob("*/*/*"):
            try:
                info = path.stat()
            except OSError:
                continue
            if path.name.startswith("."):  # left over from a crash
                if time.time()-info.st_mtime > 3600:
                    path.unlink(missing_ok=True)
                continue
            files.append((int(path.parts[-3]) <= AHEAD[-1], info.st_mtime, info.st_size, path))
        total = sum(f[2] for f in files)
        if total > LIMITS[kind]:
            for _, _, size, path in sorted(files, key=lambda f: f[:2]):
                path.unlink(missing_ok=True)
                total -= size
                if total <= LIMITS[kind]*.95:
                    break
        self.used[kind] = total

    # ---- sources -----------------------------------------------------------------------------------------------
    async def fetch_heights(self, z, x, y, old=None):
        async with self.gates["dem"].enter(old is not None):
            # The source names each file by its MD5: an unchanged tile costs no download.
            same = {"If-None-Match": '"'+hashlib.md5(old, usedforsecurity=False).hexdigest()+'"'} if old else {}
            answer = await self.client.get(f"{HEIGHTS}/{z}/{x}/{y}.png", headers=same)
        path = self.path("dem", z, x, y)
        if answer.status_code == 304 and old:
            await asyncio.to_thread(os.utime, path)
            return {(x, y): old}
        if answer.status_code != 200 or not answer.content.startswith(b"\x89PNG"):
            raise ValueError(f"dem answered {answer.status_code}")
        try:
            await asyncio.to_thread(self.write, "dem", path, answer.content)
        except OSError as error:
            log.warning("ground not stored: %s", type(error).__name__)
        return {(x, y): answer.content}

    async def fetch_photos(self, z, x, y, old=None):
        """A block of BLOCK by BLOCK tiles; x, y is its north-west corner."""
        async with self.gates["photo"].enter(old is not None):
            answer = await self.client.get(PHOTOS, params=photo_query(z, x, y, BLOCK))
        # a WMS reports errors as XML with status 200
        if answer.status_code != 200 or not answer.content.startswith(b"\xff\xd8"):
            raise ValueError(f"photo answered {answer.status_code}")
        tiles = await asyncio.to_thread(cut, answer.content, BLOCK)
        found = {(x+k % BLOCK, y+k//BLOCK): tile for k, tile in enumerate(tiles)}

        def store():
            for (i, j), tile in found.items():
                self.write("photo", self.path("photo", z, i, j), tile)
        try:
            await asyncio.to_thread(store)
        except OSError as error:
            log.warning("ground not stored: %s", type(error).__name__)
        return found

    def job(self, kind, z, x, y, old=None):
        if kind == "photo":
            x, y = x-x % BLOCK, y-y % BLOCK
        key = (kind, z, x, y)
        if key not in self.jobs:
            work = self.fetch_photos if kind == "photo" else self.fetch_heights
            task = self.jobs[key] = asyncio.create_task(work(z, x, y, old))
            task.add_done_callback(lambda done: (self.jobs.pop(key, None), done.cancelled() or done.exception()))
        return self.jobs[key]

    def running(self, kind, z, x, y):
        return ((kind, z, x-x % BLOCK, y-y % BLOCK) if kind == "photo" else (kind, z, x, y)) in self.jobs

    async def tile(self, kind, z, x, y, miss=lambda: None):
        if not self.on or not covers(kind, z, x, y):
            raise HTTPException(404)
        data, age = await asyncio.to_thread(self.read, self.path(kind, z, x, y))
        if data:
            if age > FRESH[kind] and len(self.jobs) < WAITING//2:
                self.job(kind, z, x, y, data)
            return data
        if not self.running(kind, z, x, y):
            if len(self.jobs) >= WAITING:
                raise HTTPException(503)
            miss()
        try:  # whoever leaves early does not cancel it for the others
            return (await asyncio.shield(self.job(kind, z, x, y)))[x, y]
        except (httpx.HTTPError, ValueError, OSError):
            raise HTTPException(502) from None

    # ---- background --------------------------------------------------------------------------------------------
    def missing(self, z, x, y, n):
        for i in range(n):
            for j in range(n):
                try:
                    if time.time()-self.path("photo", z, x+i, y+j).stat().st_mtime > MONTH:
                        return True
                except OSError:
                    return True
        return False

    def store(self, z, x, y, n, data):
        for k, tile in enumerate(cut(data, n)):
            self.write("photo", self.path("photo", z, x+k % n, y+k//n), tile)

    async def ahead(self, n=4):
        """One large picture after the other, coarse zooms first."""
        for z in AHEAD:
            x0, y0, x1, y1 = span(HOME, z)
            for y in range(y0-y0 % n, y1+1, n):
                for x in range(x0-x0 % n, x1+1, n):
                    if not await asyncio.to_thread(self.missing, z, x, y, n):
                        continue
                    if self.used["photo"] > LIMITS["photo"]*.9:
                        return
                    try:
                        answer = await self.client.get(PHOTOS, params=photo_query(z, x, y, n))
                        answer.raise_for_status()
                        await asyncio.to_thread(self.store, z, x, y, n, answer.content)
                        await asyncio.sleep(1)
                    except (httpx.HTTPError, ValueError, OSError) as error:
                        log.warning("photos not fetched ahead: %s", type(error).__name__)
                        await asyncio.sleep(60)

    async def _loop(self, work, pause):
        while True:
            try:
                await work()
            except Exception as error:  # the next round tries again
                log.warning("ground: %s", type(error).__name__)
            await asyncio.sleep(pause)

    async def count(self):
        for kind, limit in LIMITS.items():
            if self.used.get(kind, limit+1) > limit:
                await asyncio.to_thread(self.trim, kind)

    async def start(self):
        if not self.on:
            return

        async def fill():
            while "photo" not in self.used:
                await asyncio.sleep(1)
            await self.ahead()
        self.tasks = [asyncio.create_task(self._loop(self.count, 1800)), asyncio.create_task(self._loop(fill, 6*3600))]

    async def stop(self):
        running = [*self.tasks, *self.jobs.values()]
        for task in running:
            task.cancel()
        await asyncio.gather(*running, return_exceptions=True)
        await self.client.aclose()


async def answer(ground, kind, z, x, y, miss):
    """kind: "dem", "photo" (512 px) or "photo256"."""
    data = await ground.tile("photo" if kind == "photo256" else kind, z, x, y, miss)
    if kind == "photo256":
        data = await asyncio.to_thread(shrink, data)
    return Response(data, media_type="image/png" if kind == "dem" else "image/jpeg")
