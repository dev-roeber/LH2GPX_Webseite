"""Ways on roads: keeps web1.roads (migration 036) up to date in the background. The matching itself is done by our own
Valhalla (backend/ops/roads.py) behind a Unix socket; no position leaves the server. Without the socket the map
simply keeps the ways as recorded."""
import asyncio
import json
import logging
import os

import httpx

SOCKET = "/run/roads/roads.sock"
PARALLEL = 3
SHARE = 0.6  # of the recorded metres of an hour have to fit the roads, else it stays as recorded (trains, fields)
log = logging.getLogger("lh2gpx.roads")


def lines(legs):
    """Matched legs -> one line per hour, as the rows of web1.ways: [first_ms, last_ms, WKT]."""
    hours = {}
    for ok, line in legs:
        hours.setdefault(line[0][2]//3_600_000, []).append((ok, line))
    out = []
    for part in hours.values():
        total = good = 0
        points = [part[0][1][0]]
        for ok, line in part:
            size = sum(((b[0]-a[0])**2+(b[1]-a[1])**2)**.5 for a, b in zip(line, line[1:]))
            total += size
            good += size if ok else 0
            points += line[1:]
        if total and good/total >= SHARE:
            out.append([points[0][2], points[-1][2],
                        "LINESTRING M("+",".join(f"{lon:.6f} {lat:.6f} {ms}" for lat, lon, ms in points)+")"])
    return out


def lay(rows, laid):
    """Recorded rows [lat, lon, ms, height, source] with the laid lines in between, heights interpolated."""
    if not rows:
        return rows
    first, last = rows[0][2], rows[-1][2]
    out, i = [], 0
    for start, end, points in laid:
        while i < len(rows) and rows[i][2] < start:
            out.append(rows[i])
            i += 1
        part = [p for p in points if first <= p[2] <= last and (not out or p[2] > out[-1][2])]
        if not part:  # nothing of this line falls into the stretch: keep what was recorded
            continue
        for lat, lon, ms in part:
            while i+1 < len(rows) and rows[i+1][2] <= ms:
                i += 1
            a, b = rows[i], rows[min(i+1, len(rows)-1)]
            height = a[3]
            if height is not None and b[3] is not None and b[2] > a[2]:
                height = round(a[3]+(b[3]-a[3])*min(1, max(0, (ms-a[2])/(b[2]-a[2]))), 1)
            out.append((round(lat, 6), round(lon, 6), int(ms), height, a[4]))
        while i < len(rows) and rows[i][2] <= end:
            i += 1
    return out+rows[i:]


class Roads:
    """One round a minute, for accounts whose data has been quiet that long."""
    def __init__(self, connect):
        self.connect, self.seen, self.done, self.task = connect, {}, {}, None

    async def start(self):
        self.task = asyncio.create_task(self._loop())

    async def stop(self):
        if self.task:
            self.task.cancel()
            await asyncio.gather(self.task, return_exceptions=True)

    async def _loop(self):
        while True:
            await asyncio.sleep(60)
            try:
                await self.round()
            except Exception as error:  # the next round tries again
                log.warning("roads not laid: %s", type(error).__name__)

    async def round(self):
        path = os.getenv("WEB1_ROADS", SOCKET)
        if not os.path.exists(path):
            return
        async with await self.connect() as db:
            now = dict(await (await db.execute("SELECT * FROM web1.map_versions()")).fetchall())
        ready = [u for u, v in now.items() if self.seen.get(u, v) == v and self.done.get(u) != v]
        self.seen = now
        self.done = {u: v for u, v in self.done.items() if u in now}
        if not ready:
            return
        transport = httpx.AsyncHTTPTransport(uds=path)
        async with httpx.AsyncClient(transport=transport, trust_env=False, timeout=300, base_url="http://roads") as client:
            net = (await client.get("/")).raise_for_status().json()["net"]
            for uid in ready:  # one account that fails must not keep the others waiting
                try:
                    await self.account(client, uid, net)
                    self.done[uid] = now[uid]
                except Exception as error:
                    log.warning("roads of an account not laid: %s", type(error).__name__)

    async def query(self, uid, sql, args):
        async with await self.connect() as db:
            await db.execute("SELECT set_config('web1.user_id',%s,true)", (str(uid),))
            await db.execute("SET LOCAL statement_timeout='60s'")
            return await (await db.execute(sql, args)).fetchall()

    async def account(self, client, uid, net):
        for year, base, version in await self.query(uid, "SELECT * FROM web1.stale_roads(%s)", (net,)):
            work = await self.query(uid, "SELECT * FROM web1.road_work(%s,%s)", (year, net))
            gate = asyncio.Semaphore(PARALLEL)

            async def piece(digest, cat, track, segment, points):
                async with gate:
                    try:
                        answer = await client.post("/match", json=dict(mode=cat, points=points))
                        legs = answer.raise_for_status().json()["legs"]
                    except (httpx.ReadTimeout, httpx.RemoteProtocolError):  # too much for Valhalla: stays as recorded
                        legs = []
                    await self.query(uid, "SELECT web1.road_save(%s,%s,%s,%s,%s::json)",
                                     (year, digest, track, segment, json.dumps(lines(legs))))

            async with asyncio.TaskGroup() as group:
                for row in work:
                    if row[4]:
                        group.create_task(piece(*row))
            await self.query(uid, "SELECT web1.road_finish(%s,%s,%s,%s,%s)", (year, base, version, net, [r[0] for r in work]))
