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
                        # Reasons named and explained by report.js
                        "NoWebGL", "NameClash", "ForeignScript", "LoadFailed", "PlainRejection",
                        "NotSupportedError", "InvalidStateError", "QuotaExceededError", "NotAllowedError",
                        "SecurityError", "NotFoundError", "NotReadableError", "DataCloneError", "EncodingError",
                        "ValueError", "RuntimeError", "KeyError", "AttributeError", "IndexError",
                        "AssertionError", "TimeoutError", "ArithmeticError", "ZeroDivisionError",
                        "OSError", "OperationalError", "IntegrityError",
                        "QueryCanceled", "PoolTimeout", "SlowRequest"))
SLOW = 5  # seconds; uploads and other writes may take longer and are not reported
CLIENT_FILES = frozenset("""
account.js admin-traffic.js admin.js analytics.js atlas.js aura.js book.js boot.js camera.js camguard.js cloud.js compare.js convert.js core.js daybar.js devices.js pair.js memory.js notices.js radar.js warn.js dayspage.js
demo-week-routes.js demo-week.js demo-world.js demo-year.js demo.js engine.js extras.js flight.js freigaben.js gate.js geo.js gps.js import-worker.js
insights.js home.js kit.js flatmap.js landing-app.js landing.js lang-en.js lang.js lifefilm.js live.js livetrack.js lod2.js nature3d.js town.js login.js login3d.js maplibre-gl-worker.js maplibre-gl.js maplibre.js maptools.js mapx.js
mediabunny.js monthly.js yearly.js motion.js my-data.js pdf.js perf.js places.js playback.js quick.js redirect.js region.js relief.js reliefview.js report.js rhythm.js scene3d.js settings.js
shade.js share.js sharefly.js showmap.js stage3d.js statlab.js statpage.js storage.js terrain.js theme-sync.js tier.js tour.js tripcmp.js journey.js trips.js ui.js visits.js weather3d.js
web.js wxfx.js wxsky.js wxvol.js wxcast.js fireworks.js year3d.js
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
    # scripts/cache-release.cjs stamps report.js with the first 8 digits of the release hash.
    return text if re.fullmatch(r"ui-[0-9a-f]{8}|(?:ui|webkonto)-\d{1,4}", text or "") else "unknown"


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
        started = time.monotonic()
        # Use only the server-defined route template, never the actual URL.
        route = lambda: getattr(request.scope.get("route"), "path", "unknown")
        try:
            response = await call_next(request)
        except Exception as exc:
            frames = traceback.extract_tb(exc.__traceback__)
            frame = frames[-1] if frames else None
            where = route()
            if frame:
                filename = frame.filename.rsplit("/", 1)[-1]
                if re.fullmatch(r"[a-z0-9_]+\.py", filename):
                    where += f" {filename}:{frame.lineno}"
            await record(connect, "api", type(exc).__name__, where[:300])
            raise
        # Database errors answered with 503 and slow reads would otherwise go unnoticed.
        cause = getattr(request.state, "cause", None)
        if not cause and request.method == "GET" and time.monotonic()-started > SLOW:
            cause = "SlowRequest"
        if cause:
            await record(connect, "api", cause, route()[:300])
        return response

    return router
