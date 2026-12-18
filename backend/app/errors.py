"""Lean error monitoring: browser and API errors, aggregated, no personal data."""
import hashlib, re, time, traceback
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from .accounts import peer

UPSERT = """INSERT INTO web1.errors(fingerprint,kind,message,place,release)
VALUES(%s,%s,%s,%s,%s)
ON CONFLICT(fingerprint) DO UPDATE SET count=web1.errors.count+1,last=now(),release=EXCLUDED.release"""
SCRUB = [(re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+"), "<mail>"),
         (re.compile(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}", re.I), "<id>"),
         (re.compile(r"-?\d{1,3}\.\d{3,}"), "<n>"),
         (re.compile(r"[?#].*$"), "")]

def clean(text, size):
    text = str(text or "")[:size*2]
    for pattern, repl in SCRUB:
        text = pattern.sub(repl, text)
    return text.strip()[:size]

async def record(connect, kind, message, place="", release=""):
    message, place, release = clean(message, 500) or "?", clean(place, 300), clean(release, 40)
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
        if len(calls) > 4096:
            calls.clear()
        count, expiry = calls.get(source, (0, now+600))
        if now >= expiry:
            count, expiry = 0, now+600
        if count >= 20:  # 20 reports per 10 minutes and client IP
            raise HTTPException(429)
        calls[source] = (count+1, expiry)
        await record(connect, "client", body.message, body.place, body.release)

    @app.middleware("http")
    async def crashes(request, call_next):
        try:
            return await call_next(request)
        except Exception as exc:
            frame = traceback.extract_tb(exc.__traceback__)[-1]
            route = request.scope.get("route")
            where = f"{getattr(route, 'path', request.url.path)} {frame.filename.rsplit('/', 1)[-1]}:{frame.lineno}"
            await record(connect, "api", f"{type(exc).__name__}: {exc}", where)
            raise
    return router
