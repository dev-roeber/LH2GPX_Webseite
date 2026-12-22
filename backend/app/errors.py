"""Bounded technical error monitoring. Never store raw exception or client text."""
import hashlib
import re
import time
import traceback

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from .accounts import peer

UPSERT = """INSERT INTO web1.errors(fingerprint,kind,message,place,release)
VALUES(%s,%s,%s,%s,%s)
ON CONFLICT(fingerprint) DO UPDATE SET count=web1.errors.count+1,last=now(),release=EXCLUDED.release"""
CATEGORIES = frozenset(("Error", "TypeError", "ReferenceError", "RangeError", "SyntaxError",
                        "URIError", "EvalError", "AbortError", "NetworkError", "DOMException",
                        "ValueError", "RuntimeError", "KeyError", "AttributeError", "IndexError",
                        "AssertionError", "TimeoutError", "ArithmeticError", "ZeroDivisionError",
                        "OSError", "OperationalError", "IntegrityError"))
CLIENT_FILES = frozenset("""
web.js motion.js tier.js relief.js lod2.js shade.js camera.js playback.js wxsky.js flight.js region.js geo.js storage.js statlab.js tripcmp.js journey.js insights.js engine.js terrain.js my-data.js gps.js extras.js
atlas.js kit.js core.js cloud.js import-worker.js maplibre-gl-csp.js maplibre-gl-csp-worker.js
tour.js scene3d.js ui.js live.js weather3d.js login.js login3d.js mapx.js report.js redirect.js
""".split())
PLACE = re.compile(r"([a-z0-9_.-]+\.js):(\d{1,5})(?::(\d{1,5}))?", re.I)


def category(text):
    # Old clients might still send free-form messages. Extract only a fixed
    # class name, never persist the remainder or hash it.
    name = str(text or "").split(":", 1)[0].strip()
    return name if name in CATEGORIES else "UnknownError"


def client_place(text):
    match = PLACE.fullmatch(str(text or ""))
    if not match or match[1] not in CLIENT_FILES:
        return "unknown"
    return f"{match[1]}:{int(match[2])}:{int(match[3] or 0)}"


def release_id(text):
    return text if re.fullmatch(r"(?:ui|webkonto)-\d{1,4}", text or "") else "unknown"


async def record(connect, kind, message, place="", release=""):
    message = category(message)
    # Client values are untrusted; allow only known files / numeric code positions.
    if kind == "client":
        place, release = client_place(place), release_id(release)
    key = hashlib.sha256(f"{kind}\0{message}\0{place}".encode()).hexdigest()
    try:
        async with await connect() as db:
            await db.execute(UPSERT, (key, kind, message, place, release))
    except Exception:
        pass  # monitoring must never break the request


class Report(BaseModel):
    message: str = Field(max_length=2000)
    place: str = Field("", max_length=1000)
    release: str = Field("", max_length=80)


def routes(app, connect, guard):
    router = APIRouter(prefix="/api/v1")
    calls = {}

    @router.post("/errors", status_code=204)
    async def report(body: Report, request: Request):
        guard(request)
        now, source = time.monotonic(), peer(request)
        if len(calls) >= 4096:
            for address in [k for k, (_, expiry) in calls.items() if expiry <= now]:
                calls.pop(address)
            if source not in calls and len(calls) >= 4096:
                raise HTTPException(429)
        count, expiry = calls.get(source, (0, now+600))
        if now >= expiry:
            count, expiry = 0, now+600
        if count >= 20:
            raise HTTPException(429)
        calls[source] = (count+1, expiry)
        await record(connect, "client", body.message, body.place, body.release)

    @app.middleware("http")
    async def crashes(request, call_next):
        try:
            return await call_next(request)
        except Exception as exc:
            # Use only the server-defined route template, never the actual URL.
            route = getattr(request.scope.get("route"), "path", "unknown")
            frames = traceback.extract_tb(exc.__traceback__)
            frame = frames[-1] if frames else None
            where = route
            if frame:
                filename = frame.filename.rsplit("/", 1)[-1]
                if re.fullmatch(r"[a-z0-9_]+\.py", filename):
                    where += f" {filename}:{frame.lineno}"
            await record(connect, "api", type(exc).__name__, where[:300])
            raise

    return router
