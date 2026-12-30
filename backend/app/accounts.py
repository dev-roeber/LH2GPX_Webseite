import asyncio
import hashlib
import hmac
import json
import os
import time
from pathlib import Path
from secrets import token_urlsafe

import psycopg
from psycopg_pool import AsyncConnectionPool
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, StrictBool

from .apm import trace_connection
from .guests import Guests, LIMITS
from .identity import identity
from .ratelimit import AccountLimits, FailureLockout, IpLimits

ORIGIN = "https://lh2gpx.devroeber.de"
SESSION = "__Host-web1"
CHALLENGE = "__Host-link"
GUEST = "__Host-guest"


def digest(value):
    return hashlib.sha256(value.encode()).digest()


def peer(req):
    """Client IP. The API port is published on 127.0.0.1 only, so every request comes
    through Caddy, which replaces X-Forwarded-For with the real client address."""
    forwarded = req.headers.get("x-forwarded-for", "").split(",")[-1].strip()
    return forwarded or req.client.host


def cookie(response, name, value, ttl):
    response.set_cookie(name, value, max_age=ttl, httponly=True, secure=True,
                        samesite="strict", path="/")


class Consent(BaseModel):
    confirm: StrictBool


def routes(app):
    router = APIRouter(prefix="/api/v1")
    guests = app.state.guests = Guests()
    pending = app.state.pending = {}
    attempts = app.state.attempts = {}
    pairs = app.state.pairs = {}
    key = Path(os.environ["WEB1_KEY"]).read_bytes().strip()
    if len(key) < 32:
        raise ValueError("Invalid identity key")

    from .ownership import routes as ownership_routes
    limits = app.state.account_limits = AccountLimits()
    ip_limits = app.state.ip_limits = IpLimits(key)
    lockout = app.state.lockout = FailureLockout(key)

    def guard(req):
        if req.headers.get("origin") != ORIGIN or req.headers.get("x-web1") != "1":
            raise HTTPException(403)
        # Authenticated writes and device-limited endpoints are limited by verified user/device ID below.
        if req.url.path.startswith(("/api/v1/uploads", "/api/v1/imports/", "/api/v1/account", "/api/v1/admin", "/api/v1/photos", "/api/v1/sync/", "/api/v1/live/ingest", "/api/v1/privacy", "/api/v1/settings", "/auth/passkey/register")):
            return
        # One bucket per client IP (from Caddy), not one for all users behind the proxy.
        return ip_limits.take(peer(req), "guard", 30, 60)

    pools = app.state.pools = {}

    def database_kwargs():
        if not os.getenv("WEB1_HOST"):
            raise HTTPException(503)
        return dict(host=os.environ["WEB1_HOST"], dbname="web1", user="web1_api",
                    password=Path(os.environ["WEB1_PASSWORD"]).read_text().strip(),
                    # JIT compilation costs 200-350 ms on sync queries that run in a few ms.
                    connect_timeout=3, options="-c statement_timeout=3000 -c jit=off")

    async def connect_listener():
        # A single dedicated autocommit LISTEN connection per API process;
        # never occupy a pooled transaction during an idle SSE stream.
        try:
            return await psycopg.AsyncConnection.connect(**database_kwargs(), autocommit=True)
        except HTTPException as exc:
            raise RuntimeError("database unavailable") from exc

    async def connect():
        """Pooled connection, used as `async with await connect() as db`. Like a plain
        connection it commits on success and rolls back on error; all settings the
        routes make are transaction-local (SET LOCAL, set_config(..., true))."""
        if not os.getenv("WEB1_HOST"):
            raise HTTPException(503)
        loop = asyncio.get_running_loop()
        pool = pools.get(loop)
        if pool is None:
            pool = AsyncConnectionPool(kwargs=database_kwargs(),
                min_size=1, max_size=12, timeout=5, open=False, name="web1")
            pools[loop] = pool
        await pool.open()  # idempotent and locked: safe for concurrent first requests
        return trace_connection(pool.connection())

    async def account(req, db):
        session = digest(req.cookies.get(SESSION, ""))
        row = await (await db.execute("SELECT * FROM web1.resolve_session(%s)", (session,))).fetchone()
        if not row:
            raise HTTPException(401)
        path = req.url.path
        if not getattr(req.state, "metered", False):
            if path == "/api/v1/account/export":
                limits.take(row[0], "export", 3)
            elif path.startswith("/api/v1/admin"):
                limits.take(row[0], "admin", 60)
            elif path == "/api/v1/uploads" or path.endswith("/commit"):
                limits.take(row[0], "create", 12)
            elif path.startswith(("/api/v1/uploads/", "/api/v1/imports", "/api/v1/tracks", "/api/v1/account", "/api/v1/photos", "/api/v1/privacy", "/api/v1/settings")):
                limits.take(row[0], "transfer", 300)
            req.state.metered = True
        await db.execute("SELECT set_config('web1.user_id',%s,true)", (str(row[0]),))
        return row

    @router.post("/auth/challenge")
    async def challenge(request: Request, response: Response):
        guard(request)
        if len(pending) >= 512:
            raise HTTPException(429)
        value = token_urlsafe(32)
        pending[digest(value)] = time.time()
        cookie(response, CHALLENGE, value, 300)
        return {"reauthenticate": True}

    @router.post("/auth/link")
    async def link(request: Request, response: Response, consent: Consent):
        guard(request)
        if not consent.confirm:
            raise HTTPException(403)
        since = pending.pop(digest(request.cookies.get(CHALLENGE, "")), None)
        if since is None:
            raise HTTPException(401)
        provider, subject, proof = await identity(request.cookies.get("lh2gpx_session", ""), since)
        identifier = hmac.digest(key, json.dumps([provider, subject]).encode(), "sha256")
        value = token_urlsafe(32)
        try:
            async with await connect() as db:
                await db.execute("SELECT web1.link_account(%s,%s,%s)", (identifier, proof, digest(value)))
        except psycopg.errors.UniqueViolation:
            raise HTTPException(409) from None
        cookie(response, SESSION, value, 43200)
        cookie(response, CHALLENGE, "", 0)
        return {"linked": True}

    @router.get("/auth/me")
    async def me(request: Request):
        async with await connect() as db:
            uid, used = await account(request, db)
            info = await (await db.execute(
                "SELECT email, display_name, role, quota_bytes FROM web1.accounts WHERE user_id = %s",
                (uid,),
            )).fetchone()
            slots = await (await db.execute("SELECT slot FROM web1.devices ORDER BY slot")).fetchall()
            # Storage by origin, in the units the quota counts (256 bytes per point or stay).
            parts = dict(await (await db.execute("""SELECT kind,sum(bytes)::bigint FROM (
                SELECT CASE WHEN state<>'done' THEN 'pending' ELSE coalesce(source,'other') END kind,
                 CASE WHEN state='done' THEN (total::bigint+events)*256 ELSE size END bytes FROM web1.imports
                UNION ALL SELECT 'tracker',points::bigint*256 FROM web1.receipts) s GROUP BY kind""")).fetchall())
        quota = info[3] if info else 2**30
        return dict(
            plan="free",
            used=used,
            quota=quota,
            email=info[0] if info else None,
            display_name=info[1] if info else "",
            role=info[2] if info else "user",
            device_limit=3,
            devices=[x[0] for x in slots],
            parts=parts,
        )

    @router.post("/auth/logout")
    async def logout(request: Request, response: Response):
        guard(request)
        session = digest(request.cookies.get(SESSION, ""))
        async with await connect() as db:
            await db.execute("SELECT web1.logout(%s)", (session,))
        pairs.pop(session, None)
        cookie(response, SESSION, "", 0)
        return {"signed_out": True}

    @router.post("/devices/pair")
    async def pair(request: Request):
        guard(request)
        async with await connect() as db:
            uid, _ = await account(request, db)
            if (await (await db.execute("SELECT count(*) FROM web1.devices")).fetchone())[0] >= 3:
                raise HTTPException(409)
        value = token_urlsafe(32)
        pairs[digest(request.cookies[SESSION])] = (uid, digest(value), time.time()+120)
        return {"challenge": value, "ttl": 120}

    @router.delete("/devices/{slot}")
    async def revoke(request: Request, slot: int):
        guard(request)
        async with await connect() as db:
            await account(request, db)
            await db.execute("DELETE FROM web1.devices WHERE slot=%s", (slot,))
        return {"revoked": True}

    @router.post("/guest/session")
    async def guest(request: Request, response: Response):
        value = guests.open(guard(request))
        cookie(response, GUEST, value, LIMITS["ttl"])
        return LIMITS

    @router.delete("/guest/session")
    async def forget(request: Request, response: Response):
        guard(request)
        guests.close(request.cookies.get(GUEST, ""))
        cookie(response, GUEST, "", 0)
        return {"deleted": True}

    @app.exception_handler(psycopg.Error)
    async def unavailable(request, exc):
        from fastapi.responses import JSONResponse
        request.state.cause = type(exc).__name__
        if isinstance(exc, psycopg.DataError):  # such as a NUL byte in a text field
            return JSONResponse({"error":"invalid_request"}, status_code=422)
        return JSONResponse({"error":"database_unavailable"}, status_code=503)

    async def database_ready():
        async with await connect() as db:
            return bool(await (await db.execute("SELECT web1.tenant() IS NULL")).fetchone())

    app.state.database_ready = database_ready
    from .guest_api import install
    install(router, guests, guard, GUEST)
    app.include_router(router)
    app.include_router(ownership_routes(connect, account, guard))
    from .imports import upload_routes
    from .saving import Saver
    app.state.saver = Saver(connect)
    app.include_router(upload_routes(connect, account, guard, app.state.saver))
    from .geo import geo_routes
    app.include_router(geo_routes(connect, account, guard))
    from .roads import Roads
    from .tiles import Ways, tile_routes
    app.state.ways = Ways(connect)
    app.state.roads = Roads(connect)
    from .weather import store
    store.connect = connect
    from .ground import Ground
    app.state.ground = Ground()
    app.include_router(tile_routes(connect, account, app.state.ground,
                                   lambda req: ip_limits.take(peer(req), "ground", 1200, 60)))
    from .terrain import terrain_routes
    app.include_router(terrain_routes(connect, account, guard))
    from .errors import routes as error_routes
    app.include_router(error_routes(app, connect, guard))
    from .stats import stats_routes
    app.include_router(stats_routes(connect, account))
    from .media import routes as media_routes
    app.include_router(media_routes(connect, account, guard))
    from .tracker import routes as tracker_routes
    from .live_events import LiveEvents
    app.state.live_events = LiveEvents(connect_listener)
    app.include_router(tracker_routes(connect, account, guard, app.state.live_events))
    from .library import routes as library_routes
    app.include_router(library_routes(connect, account))
    from .shares import routes as share_routes
    app.include_router(share_routes(connect, account, guard, key))
    from .sync import sync_routes
    app.include_router(sync_routes(connect, account, guard))
    from .traffic import install as install_traffic
    install_traffic(app, connect)
    from .auth_routes import routes as auth_routes
    auth_router, account_admin_router = auth_routes(
        app, connect, account, guard, ip_limits, lockout, SESSION, cookie, digest, peer, ORIGIN
    )
    app.include_router(auth_router)
    app.include_router(account_admin_router)
    from .password_reset import routes as reset_routes
    reset_routes(app, connect, ip_limits, lockout, peer, ORIGIN)


async def cleanup(app):
    import asyncio
    while True:
        await asyncio.sleep(5)
        app.state.guests.purge()
        if hasattr(app.state, "ip_limits"):
            app.state.ip_limits.purge()
        if hasattr(app.state, "lockout"):
            app.state.lockout.purge()
        if hasattr(app.state, "account_limits"):
            app.state.account_limits.purge()
        now = time.time()
        for mapping, expiry in [(app.state.pending, lambda x: x+300),
                                (app.state.attempts, lambda x: x[1]),
                                (app.state.pairs, lambda x: x[2])]:
            for k, value in list(mapping.items()):
                if expiry(value) <= now:
                    del mapping[k]
