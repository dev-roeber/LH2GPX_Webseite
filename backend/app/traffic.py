"""Transferred bytes of the website, measured by the public Caddy.

Caddy sends one access-log line per finished request as a UDP datagram to the
loopback port of this process (deploy/enable-traffic.sh). Caddy has already removed
address, headers and everything after the first path segment. Here a line becomes
three numbers per hour and kind, the line itself is never stored or logged.
"""
import asyncio
import json
import logging
import os
import time
from collections import deque
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Request

log = logging.getLogger("lh2gpx")
ZONE = ZoneInfo("Europe/Berlin")
STEP = 10  # seconds per live bucket
KEEP = 3600 // STEP
KINDS = {
    "code": {"js", "mjs", "css", "webmanifest", "map"},
    "media": {"png", "jpg", "jpeg", "webp", "svg", "ico", "gif", "woff", "woff2", "mp4"},
    "page": {"html", "htm"},
}


def classify(uri):
    first = uri.split("?", 1)[0].lstrip("/").split("/", 1)[0]
    if first in {"api", "auth"}:
        return "api"
    if first == "geo":
        return "geo"
    name, dot, ext = first.rpartition(".")
    if not first:
        return "page"
    if not dot:
        return "other"
    return next((kind for kind, exts in KINDS.items() if ext.lower() in exts), "other")


class Traffic(asyncio.DatagramProtocol):
    def __init__(self, connect, clock=time.time):
        self.connect, self.clock = connect, clock
        self.pending = {}
        self.recent = deque()  # [bucket, sent, received, requests]
        self.last = None
        self.started = clock()
        self.transport = self.task = None
        self.lock = asyncio.Lock()

    def datagram_received(self, data, addr):
        try:
            entry = json.loads(data)
            sent, received = int(entry["size"]), int(entry.get("bytes_read", 0))
            kind = classify(str(entry["request"]["uri"]))
        except (ValueError, KeyError, TypeError):
            return
        if sent < 0 or received < 0:
            return
        now = self.clock()
        self.last = now
        row = self.pending.setdefault((int(now // 3600) * 3600, kind), [0, 0, 0])
        bucket = int(now // STEP)
        if not self.recent or self.recent[-1][0] != bucket:
            self.recent.append([bucket, 0, 0, 0])
            while self.recent[0][0] <= bucket - KEEP:
                self.recent.popleft()
        live = self.recent[-1]
        for i, value in enumerate((sent, received, 1)):
            row[i] += value
            live[i + 1] += value

    async def flush(self):
        async with self.lock:
            if not self.pending:
                return
            batch, self.pending = self.pending, {}
            try:
                async with await self.connect() as db:
                    for (hour, kind), row in sorted(batch.items()):
                        await db.execute(
                            """INSERT INTO web1.traffic AS t(hour, kind, sent, received, requests)
                               VALUES (to_timestamp(%s), %s, %s, %s, %s)
                               ON CONFLICT (hour, kind) DO UPDATE SET sent = t.sent + EXCLUDED.sent,
                                   received = t.received + EXCLUDED.received,
                                   requests = t.requests + EXCLUDED.requests""",
                            (hour, kind, *row),
                        )
            except BaseException:
                for key, row in batch.items():  # keep the numbers for the next attempt
                    kept = self.pending.setdefault(key, [0, 0, 0])
                    for i, value in enumerate(row):
                        kept[i] += value
                raise

    async def _loop(self):
        while True:
            await asyncio.sleep(STEP)
            try:
                await self.flush()
            except Exception:
                log.warning(json.dumps({"event": "traffic_flush_failed"}))

    async def start(self, port, host="0.0.0.0"):
        self.transport, _ = await asyncio.get_running_loop().create_datagram_endpoint(
            lambda: self, local_addr=(host, port))
        self.task = asyncio.create_task(self._loop())

    async def stop(self):
        if self.transport:
            self.transport.close()
        if self.task:
            self.task.cancel()
            await asyncio.gather(self.task, return_exceptions=True)
        try:
            await self.flush()
        except Exception:
            log.warning(json.dumps({"event": "traffic_flush_failed"}))

    def live(self):
        """Last 60 minutes and the rate over the last full minute, from memory only."""
        now = self.clock()
        bucket = int(now // STEP)
        minutes = [[0, 0, 0] for _ in range(60)]
        rate = [0, 0, 0]
        for b, *values in self.recent:
            age = bucket - b
            if age >= KEEP:
                continue
            for i, value in enumerate(values):
                minutes[59 - age * STEP // 60][i] += value
                if 1 <= age <= 60 // STEP:
                    rate[i] += value
        return {
            "sent_per_s": round(rate[0] / 60),
            "received_per_s": round(rate[1] / 60),
            "requests_per_min": rate[2],
            "minutes": minutes,
            # Minutes before this process started were not observed.
            "observed_minutes": min(60, int((now - self.started) // 60) + 1),
            "last": datetime.fromtimestamp(self.last, timezone.utc).isoformat() if self.last else None,
        }


def install(app, connect):
    app.state.traffic = Traffic(connect)


async def start(app):
    port = os.getenv("WEB1_TRAFFIC_PORT")
    if port and hasattr(app.state, "traffic"):
        try:
            await app.state.traffic.start(int(port))
        except OSError:  # measuring must never keep the API from starting
            log.warning(json.dumps({"event": "traffic_listen_failed"}))


def traffic_routes(app, connect, require_admin):
    v1 = APIRouter()

    @v1.get("/admin/traffic")
    async def admin_traffic(request: Request, day: date | None = None, live: bool = False):
        traffic = app.state.traffic
        if live:
            async with await connect() as db:
                await require_admin(request, db)
            return {"live": traffic.live()}
        today = datetime.now(ZONE).date()
        day = min(day or today, today)
        if day.year < 2020:
            raise HTTPException(422)
        async with await connect() as db:
            await require_admin(request, db)
        try:
            await traffic.flush()
        except Exception:
            log.warning(json.dumps({"event": "traffic_flush_failed"}))
        begin = datetime.combine(day - timedelta(days=6), datetime.min.time(), ZONE)
        end = datetime.combine(day + timedelta(days=1), datetime.min.time(), ZONE)
        async with await connect() as db:
            since = (await (await db.execute("SELECT min(hour) FROM web1.traffic")).fetchone())[0]
            days = await (await db.execute(
                """SELECT to_char(hour AT TIME ZONE 'Europe/Berlin', 'YYYY-MM-DD') AS d, kind,
                          sum(sent)::bigint, sum(received)::bigint, sum(requests)::bigint
                   FROM web1.traffic GROUP BY 1, 2 ORDER BY 1, 2"""
            )).fetchall()
            hours = await (await db.execute(
                """SELECT to_char(hour AT TIME ZONE 'Europe/Berlin', 'YYYY-MM-DD') AS d,
                          extract(hour FROM hour AT TIME ZONE 'Europe/Berlin')::int AS h,
                          sum(sent)::bigint, sum(received)::bigint, sum(requests)::bigint
                   FROM web1.traffic WHERE hour >= %s AND hour < %s GROUP BY 1, 2 ORDER BY 1, 2""",
                (begin, end),
            )).fetchall()
        grouped = {}
        for d, kind, *values in days:
            grouped.setdefault(d, {})[kind] = values
        return {
            "live": traffic.live(),
            "today": today.isoformat(),
            "day": day.isoformat(),
            "zone": "Europe/Berlin",
            "since": since.isoformat() if since else None,
            # value triples: sent, received, requests
            "days": [{"day": d, "kinds": kinds} for d, kinds in grouped.items()],
            "hours": [[d, h, *values] for d, h, *values in hours],
        }

    return v1
