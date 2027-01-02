import asyncio
from .accounts import routes, cleanup
from .apm import install_apm
from .traffic import start as start_traffic
from .version import VERSION
import json
import logging
import os
from contextlib import asynccontextmanager
from time import monotonic
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

log = logging.getLogger("lh2gpx")


@asynccontextmanager
async def lifespan(app):
    app.state.ready = True
    task = asyncio.create_task(cleanup(app)) if hasattr(app.state, "guests") else None
    await start_traffic(app)
    if hasattr(app.state, "saver"):
        await app.state.saver.start()
        await app.state.ways.start()
        await app.state.roads.start()
        await app.state.ground.start()
    try:
        yield
    finally:
        app.state.ready = False
        if hasattr(app.state, "live_events"):
            await app.state.live_events.close()
        if hasattr(app.state, "saver"):
            await app.state.ground.stop()
            await app.state.roads.stop()
            await app.state.ways.stop()
            await app.state.saver.stop()
        if hasattr(app.state, "traffic"):
            await app.state.traffic.stop()
        if task:
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)


def error(status, code, headers=None):
    return JSONResponse({"error": code}, status_code=status, headers=headers)


def create_app():
    env = os.getenv("LH2GPX_ENV", "development")
    if env not in {"development", "staging", "production"}:
        raise ValueError("Invalid LH2GPX_ENV")
    api = FastAPI(title="LH2GPX", version=VERSION, lifespan=lifespan,
                  docs_url=None, redoc_url=None,
                  openapi_url="/api/v1/openapi.json" if env == "development" else None)
    api.state.ready = False
    install_apm(api)

    @api.middleware("http")
    async def audit(request: Request, call_next):
        start = monotonic()
        rid = uuid4().hex
        try:
            response = await call_next(request)
        except Exception as exc:
            request.state.cause = type(exc).__name__
            response = error(500, "internal_error")
        response.headers["X-Request-ID"] = rid
        response.headers["Cache-Control"] = "no-store"
        ms = round((monotonic()-start)*1000, 2)
        # Route template and error class only: the address itself may carry coordinates.
        entry = dict(event="request", request_id=rid, env=env, method=request.method,
                     route=getattr(request.scope.get("route"), "path", None), status=response.status_code, ms=ms)
        if cause := getattr(request.state, "cause", None):
            entry["cause"] = cause
        if ms > 2000:
            entry["slow"] = True
        log.log(logging.WARNING if cause or ms > 2000 else logging.INFO, json.dumps(entry))
        return response

    @api.exception_handler(HTTPException)
    async def http_error(request, exc):
        return error(exc.status_code, "http_error", exc.headers)

    @api.exception_handler(RequestValidationError)
    async def invalid(request, exc):
        return error(422, "invalid_request")

    @api.get("/api/v1/health")
    async def health():
        return {"status": "ok", "version": VERSION}

    @api.get("/api/v1/ready", responses={503: {"description": "Not ready"}})
    async def ready():
        if not api.state.ready:
            return error(503, "not_ready")
        if hasattr(api.state, "database_ready") and not await api.state.database_ready():
            return error(503, "not_ready")
        return {"status": "ready"}

    if os.getenv("WEB1_KEY"):
        routes(api)
    return api
