"""Unified DB authentication, OIDC (Google/Apple), Passkeys (WebAuthn), profile & admin routes."""
import hmac
import json
import os
import shutil
import time
import urllib.parse
from secrets import token_urlsafe
from uuid import UUID

_BOOT_MONO = time.monotonic()

import psycopg
from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field

from .auth_core import (
    audit,
    b64u,
    build_oidc_authorize_url,
    check_password_async,
    exchange_oidc_code,
    hash_password_async,
    load_oidc_providers,
    mask_ip,
    normalize_email,
    oidc_metadata,
    pkce_pair,
    registration_open,
    safe_next,
    validate_password,
)
from .dedup import lock_account
from .mail import load_config
from .webauthn import verify_authentication, verify_registration

RP_ID = os.getenv("LH2GPX_RP_ID", "lh2gpx.devroeber.de")
SESSION_TTL_DAYS = 30
SESSION_TTL_SECONDS = SESSION_TTL_DAYS * 86400


class LoginBody(BaseModel):
    user: str
    password: str
    next: str | None = None


class RegisterBody(BaseModel):
    email: str
    password: str
    display_name: str = ""
    next: str | None = None


class PasskeyLoginOptionsBody(BaseModel):
    email: str | None = None


class PasskeyLoginVerifyBody(BaseModel):
    challenge_id: str
    credential: dict
    next: str | None = None


class PasskeyRegisterVerifyBody(BaseModel):
    challenge_id: str
    credential: dict
    label: str = "Passkey"


class ProfilePatchBody(BaseModel):
    display_name: str | None = Field(default=None, max_length=120)
    email: str | None = None


class PasswordChangeBody(BaseModel):
    current_password: str | None = None
    new_password: str


class AdminUserCreateBody(BaseModel):
    email: str
    password: str
    display_name: str = Field(default="", max_length=120)
    role: str = "user"
    quota_bytes: int = Field(default=1073741824, ge=0)
    email_verified: bool = True


class AdminUserPatchBody(BaseModel):
    role: str | None = None
    disabled: bool | None = None
    quota_bytes: int | None = Field(default=None, ge=0)
    display_name: str | None = Field(default=None, max_length=120)
    email_verified: bool | None = None


def _same_origin_post(request: Request, origin: str) -> None:
    req_origin = request.headers.get("origin")
    if req_origin is not None and req_origin != origin:
        raise HTTPException(403)


def _ua(request: Request) -> str:
    return (request.headers.get("user-agent") or "")[:240]


def routes(app, connect, account, guard, ip_limits, lockout, session_cookie_name, set_cookie, digest, peer, origin):
    auth = APIRouter()
    v1 = APIRouter(prefix="/api/v1")

    async def require_admin(request: Request, db):
        uid, _ = await account(request, db)
        row = await (await db.execute("SELECT role FROM web1.accounts WHERE user_id = %s", (uid,))).fetchone()
        if not row or row[0] != "admin":
            raise HTTPException(403)
        return uid

    async def open_user_session(db, uid, request: Request, response: Response) -> str:
        token = token_urlsafe(32)
        await db.execute(
            "SELECT web1.open_session(%s, %s, interval '30 days', %s, %s)",
            (uid, digest(token), _ua(request), mask_ip(peer(request))),
        )
        set_cookie(response, session_cookie_name, token, SESSION_TTL_SECONDS)
        return token

    @auth.get("/auth/providers")
    async def providers():
        oidc = load_oidc_providers()
        return {
            "providers": [k for k in ("google", "apple") if k in oidc],
            "password": True,
            "passkey": True,
            "registration": registration_open(),
            "reset": load_config() is not None,
        }

    @auth.get("/auth/me")
    async def auth_me(request: Request):
        token = request.cookies.get(session_cookie_name, "")
        if not token:
            raise HTTPException(401)
        async with await connect() as db:
            row = await (await db.execute(
                """SELECT a.user_id, a.email, a.display_name, a.role, a.used_bytes, a.quota_bytes
                   FROM web1.sessions s
                   JOIN web1.accounts a USING (user_id)
                   WHERE s.digest = %s AND s.expires > now() AND NOT a.disabled""",
                (digest(token),),
            )).fetchone()
            if not row:
                raise HTTPException(401)
            await db.execute("UPDATE web1.sessions SET last_seen_at = now() WHERE digest = %s", (digest(token),))
            newest = None
            if row[3] == "admin":  # hint in the account menu, compared with the last visit to the error list
                newest = (await (await db.execute("SELECT max(first) FROM web1.errors")).fetchone())[0]
        return {
            **({"newest_error": newest} if newest else {}),
            "user": str(row[0]),
            "email": row[1],
            "display_name": row[2],
            "role": row[3],
            "used": row[4],
            "quota": row[5],
        }

    @auth.post("/auth/login")
    async def login(body: LoginBody, request: Request, response: Response):
        _same_origin_post(request, origin)
        client_ip = peer(request)
        ip_limits.take(client_ip, "auth_login", 20, 60)
        try:
            email = normalize_email(body.user)
        except ValueError:
            raise HTTPException(400, detail="Ungültige E-Mail-Adresse.") from None
        lockout.check(("ip", client_ip), ("email", email))

        async with await connect() as db:
            row = await (await db.execute(
                """SELECT i.user_id, i.secret_hash, a.disabled
                   FROM web1.auth_identities i
                   JOIN web1.accounts a USING (user_id)
                   WHERE i.provider = 'password' AND i.subject = %s""",
                (email,),
            )).fetchone()
        # The slow check runs without holding a database connection.
        if not await check_password_async(body.password, row[1] if row else None):
            lockout.fail(("ip", client_ip), ("email", email))
            raise HTTPException(401, detail="E-Mail oder Passwort falsch.")
        if row[2]:
            raise HTTPException(403, detail="Dieses Konto ist gesperrt.")
        uid = row[0]
        lockout.ok(("ip", client_ip), ("email", email))
        async with await connect() as db:
            await db.execute("UPDATE web1.auth_identities SET last_used_at = now() WHERE provider = 'password' AND subject = %s", (email,))
            await open_user_session(db, uid, request, response)
            await audit(db, uid, uid, "login.password", {"ip_hint": mask_ip(client_ip)})
        return {"ok": True, "next": safe_next(body.next)}

    @auth.post("/auth/register", status_code=201)
    async def register(body: RegisterBody, request: Request, response: Response):
        _same_origin_post(request, origin)
        if not registration_open():
            raise HTTPException(403, detail="Registrierung ist derzeit deaktiviert.")
        client_ip = peer(request)
        ip_limits.take(client_ip, "auth_register", 5, 60)
        try:
            email = normalize_email(body.email)
            pw = validate_password(body.password)
        except ValueError as exc:
            raise HTTPException(400, detail=str(exc)) from None

        pw_hash = await hash_password_async(pw)
        token = token_urlsafe(32)
        display_name = (body.display_name or "").strip()[:120]
        try:
            async with await connect() as db:
                uid = (await (await db.execute(
                    "SELECT web1.create_account_with_identity(%s, false, %s, 'password', %s, %s, '{}'::jsonb, %s, interval '30 days', %s, %s)",
                    (email, display_name, email, pw_hash, digest(token), _ua(request), mask_ip(client_ip)),
                )).fetchone())[0]
                await audit(db, uid, uid, "account.register", {"provider": "password"})
        except psycopg.errors.UniqueViolation:
            raise HTTPException(409, detail="Für diese E-Mail-Adresse existiert bereits ein Konto.") from None
        set_cookie(response, session_cookie_name, token, SESSION_TTL_SECONDS)
        return {"ok": True, "next": safe_next(body.next)}

    @auth.post("/auth/logout")
    async def auth_logout(request: Request, response: Response):
        _same_origin_post(request, origin)
        token = request.cookies.get(session_cookie_name, "")
        if token:
            async with await connect() as db:
                await db.execute("SELECT web1.logout(%s)", (digest(token),))
        set_cookie(response, session_cookie_name, "", 0)
        return {"signed_out": True}

    # ---------- OIDC (Google & Apple) ----------

    async def recent_session(db, session):
        row = await (await db.execute(
            """SELECT s.user_id FROM web1.sessions s JOIN web1.accounts a USING (user_id)
               WHERE s.digest = %s AND s.expires > now() AND NOT a.disabled
               AND s.created_at > now() - interval '5 minutes' FOR UPDATE OF s""",
            (session,),
        )).fetchone()
        if not row:
            raise HTTPException(401, detail="Bitte melde dich erneut an.")
        return str(row[0])

    @auth.get("/auth/oidc/{provider}/start")
    async def oidc_start(provider: str, request: Request, next: str | None = None, link: int = 0):
        client_ip = peer(request)
        ip_limits.take(client_ip, "oidc_start", 20, 60)
        providers_cfg = load_oidc_providers()
        cfg = providers_cfg.get(provider)
        if not cfg:
            raise HTTPException(404)
        meta = await oidc_metadata(provider, cfg)
        verifier, challenge = pkce_pair()
        state = token_urlsafe(24)

        nonce = token_urlsafe(32)
        binding = token_urlsafe(32)
        link_user_id = link_session = None
        if link:
            link_session = digest(request.cookies.get(session_cookie_name, ""))
            async with await connect() as db:
                try:
                    link_user_id = await recent_session(db, link_session)
                except HTTPException as exc:
                    if exc.status_code != 401:
                        raise
                    return RedirectResponse("/login.html?reauth=1&next=%2Faccount.html&error=" +
                                            urllib.parse.quote("Bitte erneut anmelden und dann den Anbieter verknüpfen."),
                                            status_code=302)
            link_session = link_session.hex()

        payload = {
            "nonce": nonce,
            "binding": digest(binding).hex(),
            "link_session": link_session,
            "provider": provider,
            "verifier": verifier,
            "next": safe_next(next),
            "link_user_id": link_user_id,
        }
        async with await connect() as db:
            await db.execute("DELETE FROM web1.auth_challenges WHERE expires <= now()")
            await db.execute(
                "INSERT INTO web1.auth_challenges (id, kind, payload, expires) VALUES (%s, 'oidc', %s::jsonb, now() + interval '10 minutes')",
                (digest(state), json.dumps(payload)),
            )
        redirect_uri = f"{origin}/auth/oidc/{provider}/callback"
        response = RedirectResponse(build_oidc_authorize_url(
            provider, cfg, meta, redirect_uri, state, challenge, nonce), status_code=302)
        # Apple's cross-site form POST needs SameSite=None. Keep the primary cookie strict.
        response.set_cookie("__Host-oidc-" + provider, binding, secure=True, httponly=True,
                            samesite="none", max_age=600)
        response.headers["Cache-Control"] = "no-store"
        return response

    async def _handle_oidc_callback(provider: str, code: str, state: str, error_param: str | None, request: Request):
        if error_param or not code or not state:
            return RedirectResponse("/login.html?error=" + urllib.parse.quote("Anmeldung abgebrochen."), status_code=302)
        providers_cfg = load_oidc_providers()
        cfg = providers_cfg.get(provider)
        if not cfg:
            raise HTTPException(404)

        async with await connect() as db:
            row = await (await db.execute(
                "DELETE FROM web1.auth_challenges WHERE id = %s AND kind = 'oidc' AND expires > now() RETURNING payload",
                (digest(state),),
            )).fetchone()
        if not row:
            return RedirectResponse("/login.html?error=" + urllib.parse.quote("Anmelde-Sitzung abgelaufen."), status_code=302)
        ch = row[0]
        binding = request.cookies.get("__Host-oidc-" + provider, "")
        if (ch.get("provider") != provider or not binding or
                not hmac.compare_digest(ch.get("binding", ""), digest(binding).hex())):
            raise HTTPException(400)

        meta = await oidc_metadata(provider, cfg)
        redirect_uri = f"{origin}/auth/oidc/{provider}/callback"
        try:
            info = await exchange_oidc_code(provider, cfg, meta, code, redirect_uri, ch.get("verifier"), ch["nonce"])
        except Exception:
            return RedirectResponse("/login.html?error=" + urllib.parse.quote("OIDC-Anmeldung fehlgeschlagen."), status_code=302)

        sub = info["subject"]
        email = info["email"]
        email_verified = info["email_verified"]
        display_name = info["display_name"]
        link_uid = ch.get("link_user_id")
        client_ip = peer(request)
        resp = RedirectResponse(safe_next(ch.get("next")), status_code=302)

        async with await connect() as db:
            if link_uid:
                if not email or not email_verified:
                    raise HTTPException(403, detail="Bestätigte E-Mail-Adresse erforderlich.")
                if await recent_session(db, bytes.fromhex(ch["link_session"])) != link_uid:
                    raise HTTPException(403)
                try:
                    await db.execute(
                        """INSERT INTO web1.auth_identities (user_id, provider, subject, email, last_used_at)
                           VALUES (%s::uuid, %s, %s, %s, now())""",
                        (link_uid, provider, sub, email),
                    )
                    await audit(db, link_uid, link_uid, f"identity.link.{provider}", {})
                except psycopg.errors.UniqueViolation:
                    return RedirectResponse("/account.html?error=" + urllib.parse.quote("Diese Anmeldung ist bereits verknüpft."), status_code=302)
                return RedirectResponse("/account.html?linked=" + urllib.parse.quote(provider), status_code=302)

            existing = await (await db.execute(
                """SELECT i.user_id, a.disabled
                   FROM web1.auth_identities i
                   JOIN web1.accounts a USING (user_id)
                   WHERE i.provider = %s AND i.subject = %s""",
                (provider, sub),
            )).fetchone()
            if existing:
                if existing[1]:
                    return RedirectResponse("/login.html?error=" + urllib.parse.quote("Dieses Konto ist gesperrt."), status_code=302)
                uid = existing[0]
                await db.execute("UPDATE web1.auth_identities SET last_used_at = now(), email = coalesce(%s, email) WHERE provider = %s AND subject = %s", (email, provider, sub))
                await open_user_session(db, uid, request, resp)
                await audit(db, uid, uid, f"login.{provider}", {"ip_hint": mask_ip(client_ip)})
                return resp

            # A matching email alone does not authorize linking to a local account.
            if not email or not email_verified:
                raise HTTPException(403, detail="Bestätigte E-Mail-Adresse erforderlich.")
            if await (await db.execute(
                "SELECT 1 FROM web1.accounts WHERE lower(email) = %s", (email,),
            )).fetchone():
                return RedirectResponse("/login.html?error=" + urllib.parse.quote(
                    "Bitte zuerst mit dem bestehenden Konto anmelden und den Anbieter verknüpfen."), status_code=302)

            if not registration_open():
                return RedirectResponse("/login.html?error=" + urllib.parse.quote("Kein passendes Konto gefunden."), status_code=302)

            token = token_urlsafe(32)
            uid = (await (await db.execute(
                "SELECT web1.create_account_with_identity(%s, %s, %s, %s, %s, NULL, '{}'::jsonb, %s, interval '30 days', %s, %s)",
                (email, email_verified, display_name, provider, sub, digest(token), _ua(request), mask_ip(client_ip)),
            )).fetchone())[0]
            await audit(db, uid, uid, "account.register", {"provider": provider})
            set_cookie(resp, session_cookie_name, token, SESSION_TTL_SECONDS)
            return resp

    @auth.get("/auth/oidc/{provider}/callback")
    async def oidc_callback_get(provider: str, request: Request, code: str = "", state: str = "", error: str | None = None):
        return await _handle_oidc_callback(provider, code, state, error, request)

    @auth.post("/auth/oidc/{provider}/callback")
    async def oidc_callback_post(provider: str, request: Request):
        raw = (await request.body()).decode("utf-8", "replace")
        form = urllib.parse.parse_qs(raw, keep_blank_values=True)
        get_val = lambda k: (form.get(k) or [""])[0]
        err_val = get_val("error") or None
        return await _handle_oidc_callback(provider, get_val("code"), get_val("state"), err_val, request)

    # ---------- Passkeys (WebAuthn) ----------

    @auth.post("/auth/passkey/login/options")
    async def passkey_login_options(body: PasskeyLoginOptionsBody, request: Request):
        _same_origin_post(request, origin)
        ip_limits.take(peer(request), "passkey_opts", 20, 60)
        challenge = b64u(os.urandom(32))
        challenge_id = token_urlsafe(24)
        allow_creds = []
        async with await connect() as db:
            if body.email:
                try:
                    email = normalize_email(body.email)
                except ValueError:
                    email = ""
                if email:
                    rows = await (await db.execute(
                        """SELECT i.subject, i.credential_data->>'transports'
                           FROM web1.auth_identities i
                           JOIN web1.accounts a USING (user_id)
                           WHERE i.provider = 'passkey' AND lower(a.email) = %s AND NOT a.disabled""",
                        (email,),
                    )).fetchall()
                    for subj, tr in rows:
                        item = {"type": "public-key", "id": subj}
                        if tr:
                            try:
                                item["transports"] = json.loads(tr)
                            except ValueError:
                                pass
                        allow_creds.append(item)
            await db.execute("DELETE FROM web1.auth_challenges WHERE expires <= now()")
            await db.execute(
                "INSERT INTO web1.auth_challenges (id, kind, payload, expires) VALUES (%s, 'webauthn_auth', %s::jsonb, now() + interval '5 minutes')",
                (digest(challenge_id), json.dumps({"challenge": challenge})),
            )
        return {
            "challenge_id": challenge_id,
            "options": {
                "challenge": challenge,
                "rpId": RP_ID,
                "timeout": 60000,
                "userVerification": "preferred",
                "allowCredentials": allow_creds,
            },
        }

    @auth.post("/auth/passkey/login/verify")
    async def passkey_login_verify(body: PasskeyLoginVerifyBody, request: Request, response: Response):
        _same_origin_post(request, origin)
        client_ip = peer(request)
        ip_limits.take(client_ip, "passkey_login", 20, 60)
        cred_id = str((body.credential or {}).get("id") or "")
        lockout.check(("ip", client_ip), ("passkey", cred_id))

        async with await connect() as db:
            ch_row = await (await db.execute(
                "DELETE FROM web1.auth_challenges WHERE id = %s AND kind = 'webauthn_auth' AND expires > now() RETURNING payload",
                (digest(body.challenge_id),),
            )).fetchone()
            if not ch_row:
                raise HTTPException(401, detail="Passkey-Anfrage abgelaufen.")
            expected_challenge = ch_row[0]["challenge"]

            row = await (await db.execute(
                """SELECT i.id, i.user_id, i.credential_data, a.disabled
                   FROM web1.auth_identities i
                   JOIN web1.accounts a USING (user_id)
                   WHERE i.provider = 'passkey' AND i.subject = %s""",
                (cred_id,),
            )).fetchone()
            if not row:
                lockout.fail(("ip", client_ip), ("passkey", cred_id))
                raise HTTPException(401, detail="Passkey nicht erkannt.")
            ident_id, uid, cred_data, disabled = row
            if disabled:
                raise HTTPException(403, detail="Dieses Konto ist gesperrt.")
            try:
                new_count = verify_authentication(
                    body.credential,
                    expected_challenge,
                    origin,
                    RP_ID,
                    cred_data["public_key"],
                    int(cred_data.get("sign_count", 0)),
                )
            except ValueError:
                lockout.fail(("ip", client_ip), ("passkey", cred_id))
                raise HTTPException(401, detail="Passkey-Prüfung fehlgeschlagen.") from None

            lockout.ok(("ip", client_ip), ("passkey", cred_id))
            cred_data["sign_count"] = new_count
            await db.execute(
                "UPDATE web1.auth_identities SET credential_data = %s::jsonb, last_used_at = now() WHERE id = %s",
                (json.dumps(cred_data), ident_id),
            )
            await open_user_session(db, uid, request, response)
            await audit(db, uid, uid, "login.passkey", {"ip_hint": mask_ip(client_ip)})
        return {"ok": True, "next": safe_next(body.next)}

    @auth.post("/auth/passkey/register/options")
    async def passkey_register_options(request: Request):
        guard(request)
        challenge = b64u(os.urandom(32))
        challenge_id = token_urlsafe(24)
        async with await connect() as db:
            uid, _ = await account(request, db)
            acc = await (await db.execute("SELECT email, display_name FROM web1.accounts WHERE user_id = %s", (uid,))).fetchone()
            existing = await (await db.execute(
                "SELECT subject FROM web1.auth_identities WHERE user_id = %s AND provider = 'passkey'",
                (uid,),
            )).fetchall()
            await db.execute("DELETE FROM web1.auth_challenges WHERE expires <= now()")
            await db.execute(
                "INSERT INTO web1.auth_challenges (id, kind, payload, expires) VALUES (%s, 'webauthn_reg', %s::jsonb, now() + interval '5 minutes')",
                (digest(challenge_id), json.dumps({"challenge": challenge, "user_id": str(uid)})),
            )
        user_name = (acc[0] if acc and acc[0] else str(uid))
        display = (acc[1] if acc and acc[1] else user_name)
        return {
            "challenge_id": challenge_id,
            "options": {
                "challenge": challenge,
                "rp": {"name": "LH2GPX", "id": RP_ID},
                "user": {"id": b64u(uid.bytes), "name": user_name, "displayName": display},
                "pubKeyCredParams": [
                    {"type": "public-key", "alg": -7},
                    {"type": "public-key", "alg": -257},
                ],
                "authenticatorSelection": {"residentKey": "preferred", "userVerification": "preferred"},
                "timeout": 60000,
                "excludeCredentials": [{"type": "public-key", "id": r[0]} for r in existing],
            },
        }

    @auth.post("/auth/passkey/register/verify", status_code=201)
    async def passkey_register_verify(body: PasskeyRegisterVerifyBody, request: Request):
        guard(request)
        async with await connect() as db:
            uid, _ = await account(request, db)
            ch_row = await (await db.execute(
                "DELETE FROM web1.auth_challenges WHERE id = %s AND kind = 'webauthn_reg' AND expires > now() RETURNING payload",
                (digest(body.challenge_id),),
            )).fetchone()
            if not ch_row or ch_row[0].get("user_id") != str(uid):
                raise HTTPException(401)
            try:
                parsed = verify_registration(body.credential, ch_row[0]["challenge"], origin, RP_ID)
            except ValueError as exc:
                raise HTTPException(400, detail=str(exc)) from None
            parsed["label"] = (body.label or "Passkey").strip()[:60] or "Passkey"
            try:
                ident_id = (await (await db.execute(
                    """INSERT INTO web1.auth_identities (user_id, provider, subject, credential_data)
                       VALUES (%s, 'passkey', %s, %s::jsonb) RETURNING id""",
                    (uid, parsed["credential_id"], json.dumps(parsed)),
                )).fetchone())[0]
            except psycopg.errors.UniqueViolation:
                raise HTTPException(409, detail="Dieser Passkey ist bereits registriert.") from None
            await audit(db, uid, uid, "passkey.add", {"label": parsed["label"]})
        return {"id": str(ident_id), "label": parsed["label"]}

    # ---------- Profile, Credentials & Sessions (/api/v1/account/*) ----------

    @v1.get("/account/profile")
    async def get_profile(request: Request):
        current_digest = digest(request.cookies.get(session_cookie_name, ""))
        async with await connect() as db:
            uid, _ = await account(request, db)
            acc = await (await db.execute(
                """SELECT email, email_verified, display_name, role, used_bytes, quota_bytes, created_at, last_login_at
                   FROM web1.accounts WHERE user_id = %s""",
                (uid,),
            )).fetchone()
            idents = await (await db.execute(
                """SELECT id, provider, email, credential_data->>'label', created_at, last_used_at
                   FROM web1.auth_identities WHERE user_id = %s ORDER BY created_at""",
                (uid,),
            )).fetchall()
            sessions = await (await db.execute(
                """SELECT id, digest = %s, created_at, last_seen_at, expires, user_agent, ip_hint
                   FROM web1.sessions WHERE user_id = %s AND expires > now()
                   ORDER BY last_seen_at DESC""",
                (current_digest, uid),
            )).fetchall()
        return {
            "user_id": str(uid),
            "email": acc[0],
            "email_verified": acc[1],
            "display_name": acc[2],
            "role": acc[3],
            "used_bytes": acc[4],
            "quota_bytes": acc[5],
            "created_at": acc[6].isoformat() if acc[6] else None,
            "last_login_at": acc[7].isoformat() if acc[7] else None,
            "identities": [
                {
                    "id": str(r[0]),
                    "provider": r[1],
                    "email": r[2],
                    "label": r[3] or r[1],
                    "created_at": r[4].isoformat() if r[4] else None,
                    "last_used_at": r[5].isoformat() if r[5] else None,
                }
                for r in idents
            ],
            "sessions": [
                {
                    "id": str(r[0]),
                    "current": bool(r[1]),
                    "created_at": r[2].isoformat() if r[2] else None,
                    "last_seen_at": r[3].isoformat() if r[3] else None,
                    "expires": r[4].isoformat() if r[4] else None,
                    "user_agent": r[5],
                    "ip_hint": r[6],
                }
                for r in sessions
            ],
        }

    @v1.patch("/account/profile")
    async def patch_profile(body: ProfilePatchBody, request: Request):
        guard(request)
        async with await connect() as db:
            uid, _ = await account(request, db)
            updates = []
            params = []
            if body.display_name is not None:
                updates.append("display_name = %s")
                params.append(body.display_name.strip()[:120])
            if body.email is not None:
                try:
                    email = normalize_email(body.email)
                except ValueError:
                    raise HTTPException(400, detail="Ungültige E-Mail-Adresse.") from None
                updates.append("email_verified = email_verified AND email IS NOT DISTINCT FROM %s")
                params.append(email)
                updates.append("email = %s")
                params.append(email)
            if updates:
                params.append(uid)
                try:
                    await db.execute(f"UPDATE web1.accounts SET {', '.join(updates)} WHERE user_id = %s", params)
                    if body.email is not None:
                        await db.execute(
                            "UPDATE web1.auth_identities SET subject = %s, email = %s WHERE user_id = %s AND provider = 'password'",
                            (email, email, uid),
                        )
                except psycopg.errors.UniqueViolation:
                    raise HTTPException(409, detail="E-Mail-Adresse wird bereits verwendet.") from None
                await audit(db, uid, uid, "account.profile.update", {})
        return {"updated": True}

    @v1.post("/account/password")
    async def change_password(body: PasswordChangeBody, request: Request):
        guard(request)
        try:
            new_pw = validate_password(body.new_password)
        except ValueError as exc:
            raise HTTPException(400, detail=str(exc)) from None
        async with await connect() as db:
            uid, _ = await account(request, db)
            acc = await (await db.execute("SELECT email FROM web1.accounts WHERE user_id = %s", (uid,))).fetchone()
            pw_row = await (await db.execute(
                "SELECT id, secret_hash FROM web1.auth_identities WHERE user_id = %s AND provider = 'password'",
                (uid,),
            )).fetchone()
            if pw_row:
                # A borrowed session must not be enough to guess the password.
                lockout.check(("password", str(uid)))
                if not body.current_password or not await check_password_async(body.current_password, pw_row[1]):
                    lockout.fail(("password", str(uid)))
                    raise HTTPException(401, detail="Aktuelles Passwort ist falsch.")
                await db.execute(
                    "UPDATE web1.auth_identities SET secret_hash = %s, last_used_at = now() WHERE id = %s",
                    (await hash_password_async(new_pw), pw_row[0]),
                )
                lockout.ok(("password", str(uid)))
            else:
                if not acc or not acc[0]:
                    raise HTTPException(400, detail="Bitte zuerst eine E-Mail-Adresse im Profil hinterlegen.")
                await db.execute(
                    "INSERT INTO web1.auth_identities (user_id, provider, subject, email, secret_hash) VALUES (%s, 'password', %s, %s, %s)",
                    (uid, acc[0].lower(), acc[0].lower(), await hash_password_async(new_pw)),
                )
            await db.execute("DELETE FROM web1.sessions WHERE user_id = %s AND digest <> %s",
                             (uid, digest(request.cookies.get(session_cookie_name, ""))))
            await audit(db, uid, uid, "account.password.change", {})
        return {"updated": True}

    @v1.delete("/account/identities/{identity_id}", status_code=204)
    async def delete_identity(identity_id: UUID, request: Request):
        guard(request)
        async with await connect() as db:
            uid, _ = await account(request, db)
            await lock_account(db, uid)
            providers = list(load_oidc_providers())
            remaining = await (await db.execute(
                """SELECT 1 FROM web1.auth_identities WHERE user_id = %s AND id <> %s
                   AND ((provider = 'password' AND secret_hash IS NOT NULL)
                        OR (provider = 'passkey' AND credential_data <> '{}'::jsonb)
                        OR provider = ANY(%s::text[])) LIMIT 1""",
                (uid, identity_id, providers),
            )).fetchone()
            if not remaining:
                raise HTTPException(409, detail="Der letzte Anmeldeweg kann nicht entfernt werden.")
            res = await db.execute(
                "DELETE FROM web1.auth_identities WHERE id = %s AND user_id = %s RETURNING provider",
                (identity_id, uid),
            )
            deleted = await res.fetchone()
            if not deleted:
                raise HTTPException(404)
            await audit(db, uid, uid, f"identity.remove.{deleted[0]}", {})
        return Response(status_code=204)

    @v1.delete("/account/sessions/{session_id}", status_code=204)
    async def revoke_session(session_id: UUID, request: Request):
        guard(request)
        async with await connect() as db:
            uid, _ = await account(request, db)
            res = await db.execute(
                "DELETE FROM web1.sessions WHERE id = %s AND user_id = %s RETURNING id",
                (session_id, uid),
            )
            if not await res.fetchone():
                raise HTTPException(404)
        return Response(status_code=204)

    @v1.post("/account/sessions/revoke-others")
    async def revoke_other_sessions(request: Request):
        guard(request)
        current_digest = digest(request.cookies.get(session_cookie_name, ""))
        async with await connect() as db:
            uid, _ = await account(request, db)
            res = await db.execute(
                "DELETE FROM web1.sessions WHERE user_id = %s AND digest <> %s",
                (uid, current_digest),
            )
            await audit(db, uid, uid, "sessions.revoke_others", {"count": res.rowcount})
        return {"revoked": res.rowcount}

    # ---------- Admin View (/api/v1/admin/*) ----------

    @v1.get("/admin/overview")
    async def admin_overview(request: Request):
        async with await connect() as db:
            await require_admin(request, db)
            acc_stats = await (await db.execute(
                """SELECT
                       count(*),
                       count(*) FILTER (WHERE NOT disabled),
                       count(*) FILTER (WHERE disabled),
                       count(*) FILTER (WHERE role = 'admin'),
                       count(*) FILTER (WHERE created_at > now() - interval '7 days'),
                       count(*) FILTER (WHERE last_login_at > now() - interval '24 hours'),
                       count(*) FILTER (WHERE last_login_at > now() - interval '7 days'),
                       coalesce(sum(used_bytes), 0)::bigint,
                       coalesce(sum(quota_bytes), 0)::bigint
                   FROM web1.accounts"""
            )).fetchone()
            sessions_active = (await (await db.execute(
                "SELECT count(*) FROM web1.sessions WHERE expires > now()"
            )).fetchone())[0]
            ident_rows = await (await db.execute(
                "SELECT provider, count(*) FROM web1.auth_identities GROUP BY provider"
            )).fetchall()
            activity_rows = await (await db.execute(
                """SELECT to_char(d::date, 'YYYY-MM-DD') AS day,
                          count(l.id) FILTER (WHERE l.action LIKE 'login.%%') AS logins,
                          count(l.id) AS total
                   FROM generate_series((now() - interval '6 days')::date, now()::date, interval '1 day') d
                   LEFT JOIN web1.audit_log l ON l.created_at::date = d::date
                   GROUP BY d::date
                   ORDER BY d::date"""
            )).fetchall()
            top_rows = await (await db.execute(
                """SELECT user_id, email, display_name, role, used_bytes, quota_bytes
                   FROM web1.accounts
                   ORDER BY used_bytes DESC, created_at ASC
                   LIMIT 5"""
            )).fetchall()
            sys_stats = (await (await db.execute("SELECT web1.admin_system_stats()")).fetchone())[0]
            db_size = (await (await db.execute("SELECT pg_database_size(current_database())::bigint")).fetchone())[0]
            db_ping_start = time.monotonic()
            await db.execute("SELECT 1")
            db_ping_ms = round((time.monotonic() - db_ping_start) * 1000, 1)
            db_connections, db_max_connections = await (await db.execute(
                "SELECT count(*)::int, current_setting('max_connections')::int FROM pg_stat_activity"
            )).fetchone()
            imp_active = (await (await db.execute("SELECT count(*) FROM web1.imports WHERE state IN ('running','queued')")).fetchone())[0]
            backups = await (await db.execute("SELECT kind,at,bytes FROM web1.backups")).fetchall()
            exp_active = (await (await db.execute("SELECT count(*) FROM web1.exports WHERE state IN ('running','queued')")).fetchone())[0]
        oidc = load_oidc_providers()
        try:
            du = shutil.disk_usage("/")
            disk_free, disk_total = du.free, du.total
        except OSError:
            disk_free, disk_total = 0, 0
        mem_rss = 0
        try:
            with open("/proc/self/statm", encoding="utf-8") as fh:
                mem_rss = int(fh.read().split()[1]) * os.sysconf("SC_PAGE_SIZE")
        except (OSError, ValueError, IndexError):
            pass
        try:
            load_1m = round(os.getloadavg()[0], 2)
        except (AttributeError, OSError):
            load_1m = None
        return {
            "accounts": {
                "total": acc_stats[0],
                "active": acc_stats[1],
                "disabled": acc_stats[2],
                "admins": acc_stats[3],
                "new_7d": acc_stats[4],
                "logins_24h": acc_stats[5],
                "logins_7d": acc_stats[6],
            },
            "storage": {
                "used_bytes": acc_stats[7],
                "quota_bytes": acc_stats[8],
            },
            "sessions_active": sessions_active,
            "identities_by_provider": dict(ident_rows),
            "activity_7d": [
                {"day": r[0], "logins": r[1], "events": r[2]}
                for r in activity_rows
            ],
            "top_storage": [
                {
                    "user_id": str(r[0]),
                    "email": r[1],
                    "display_name": r[2],
                    "role": r[3],
                    "used_bytes": r[4],
                    "quota_bytes": r[5],
                }
                for r in top_rows
            ],
            "auth_config": {
                "google": "google" in oidc,
                "apple": "apple" in oidc,
                "password": True,
                "passkey": True,
                "registration": registration_open(),
            },
            "system": sys_stats,
            "backups": {kind: {"at": at.isoformat(), "age_s": max(0, int(time.time()-at.timestamp())), "bytes": size}
                        for kind, at, size in backups},
            "runtime": {
                "uptime_s": max(0, int(time.monotonic() - _BOOT_MONO)),
                "db_size_bytes": db_size,
                "imports_active": imp_active,
                "exports_active": exp_active,
                "disk_free_bytes": disk_free,
                "disk_total_bytes": disk_total,
                "mem_rss_bytes": mem_rss,
                "load_1m": load_1m,
                "db_ping_ms": db_ping_ms,
                "db_connections": db_connections,
                "db_max_connections": db_max_connections,
            },
        }

    @v1.post("/admin/users", status_code=201)
    async def admin_create_user(body: AdminUserCreateBody, request: Request):
        guard(request)
        if body.role not in {"user", "admin"}:
            raise HTTPException(400, detail="Ungültige Rolle.")
        try:
            email = normalize_email(body.email)
            pw = validate_password(body.password)
        except ValueError as exc:
            raise HTTPException(400, detail=str(exc)) from None
        pw_hash = await hash_password_async(pw)
        dummy_digest = digest(token_urlsafe(32))
        try:
            async with await connect() as db:
                actor_uid = await require_admin(request, db)
                new_uid = (await (await db.execute(
                    "SELECT web1.create_account_with_identity(%s, %s, %s, 'password', %s, %s, '{}'::jsonb, %s, interval '1 second', '', '')",
                    (email, body.email_verified, body.display_name.strip()[:120], email, pw_hash, dummy_digest),
                )).fetchone())[0]
                await db.execute("DELETE FROM web1.sessions WHERE digest = %s", (dummy_digest,))
                await db.execute(
                    "UPDATE web1.accounts SET role = %s, quota_bytes = %s, last_login_at = NULL WHERE user_id = %s",
                    (body.role, body.quota_bytes, new_uid),
                )
                await audit(db, actor_uid, new_uid, "admin.user.create", {"role": body.role, "quota_bytes": body.quota_bytes})
        except psycopg.errors.UniqueViolation:
            raise HTTPException(409, detail="Für diese E-Mail-Adresse existiert bereits ein Konto.") from None
        return {"user_id": str(new_uid), "email": email}

    @v1.get("/admin/sessions")
    async def admin_sessions(request: Request, limit: int = 100):
        limit = max(1, min(limit, 200))
        current_digest = digest(request.cookies.get(session_cookie_name, ""))
        async with await connect() as db:
            await require_admin(request, db)
            rows = await (await db.execute(
                """SELECT s.id, s.user_id, a.email, a.display_name, a.role,
                          s.digest = %s, s.created_at, s.last_seen_at, s.expires, s.user_agent, s.ip_hint
                   FROM web1.sessions s
                   JOIN web1.accounts a USING (user_id)
                   WHERE s.expires > now()
                   ORDER BY s.last_seen_at DESC
                   LIMIT %s""",
                (current_digest, limit),
            )).fetchall()
        return {
            "sessions": [
                {
                    "id": str(r[0]),
                    "user_id": str(r[1]),
                    "email": r[2],
                    "display_name": r[3],
                    "role": r[4],
                    "current": bool(r[5]),
                    "created_at": r[6].isoformat() if r[6] else None,
                    "last_seen_at": r[7].isoformat() if r[7] else None,
                    "expires": r[8].isoformat() if r[8] else None,
                    "user_agent": r[9],
                    "ip_hint": r[10],
                }
                for r in rows
            ]
        }

    @v1.delete("/admin/sessions/{session_id}", status_code=204)
    async def admin_revoke_session(session_id: UUID, request: Request):
        guard(request)
        async with await connect() as db:
            actor_uid = await require_admin(request, db)
            row = await (await db.execute(
                "DELETE FROM web1.sessions WHERE id = %s RETURNING user_id",
                (session_id,),
            )).fetchone()
            if not row:
                raise HTTPException(404)
            await audit(db, actor_uid, row[0], "admin.session.revoke", {"session_id": str(session_id)})
        return Response(status_code=204)

    @v1.get("/admin/users")
    async def admin_users(
        request: Request,
        q: str = "",
        role: str = "all",
        status: str = "all",
        sort: str = "newest",
        limit: int = 50,
        offset: int = 0,
    ):
        limit = max(1, min(limit, 100))
        offset = max(0, offset)
        order_map = {
            "newest": "a.created_at DESC",
            "storage": "a.used_bytes DESC, a.created_at DESC",
            "login": "a.last_login_at DESC NULLS LAST, a.created_at DESC",
            "email": "lower(coalesce(a.email, a.user_id::text)) ASC",
        }
        order_sql = order_map.get(sort, order_map["newest"])
        where = ["1=1"]
        params: list = []
        if q.strip():
            pat = f"%{q.strip().lower()}%"
            where.append("(lower(coalesce(a.email,'')) LIKE %s OR lower(a.display_name) LIKE %s OR a.user_id::text LIKE %s)")
            params.extend([pat, pat, pat])
        if role in {"user", "admin"}:
            where.append("a.role = %s")
            params.append(role)
        if status == "active":
            where.append("NOT a.disabled")
        elif status == "disabled":
            where.append("a.disabled")

        where_sql = " AND ".join(where)
        async with await connect() as db:
            await require_admin(request, db)
            rows = await (await db.execute(
                f"""SELECT a.user_id, a.email, a.email_verified, a.display_name, a.role, a.disabled,
                           a.used_bytes, a.quota_bytes, a.created_at, a.last_login_at,
                           coalesce((SELECT array_agg(DISTINCT i.provider ORDER BY i.provider)
                                     FROM web1.auth_identities i WHERE i.user_id = a.user_id), ARRAY[]::text[]),
                           (SELECT count(*) FROM web1.sessions s WHERE s.user_id = a.user_id AND s.expires > now()),
                           coalesce(c.devices_count, 0),
                           coalesce(c.imports_count, 0)
                    FROM web1.accounts a
                    LEFT JOIN web1.admin_user_counts() c ON c.user_id = a.user_id
                    WHERE {where_sql}
                    ORDER BY {order_sql}
                    LIMIT %s OFFSET %s""",
                (*params, limit, offset),
            )).fetchall()
            filtered_total = (await (await db.execute(
                f"SELECT count(*) FROM web1.accounts a WHERE {where_sql}",
                params,
            )).fetchone())[0]
            totals = await (await db.execute(
                "SELECT count(*), coalesce(sum(used_bytes), 0)::bigint, coalesce(sum(quota_bytes), 0)::bigint FROM web1.accounts"
            )).fetchone()
        return {
            "total_users": totals[0],
            "filtered_users": filtered_total,
            "total_used_bytes": totals[1],
            "total_quota_bytes": totals[2],
            "users": [
                {
                    "user_id": str(r[0]),
                    "email": r[1],
                    "email_verified": r[2],
                    "display_name": r[3],
                    "role": r[4],
                    "disabled": r[5],
                    "used_bytes": r[6],
                    "quota_bytes": r[7],
                    "created_at": r[8].isoformat() if r[8] else None,
                    "last_login_at": r[9].isoformat() if r[9] else None,
                    "providers": list(r[10] or []),
                    "identities": len(r[10] or []),
                    "sessions": r[11],
                    "devices": r[12],
                    "imports": r[13],
                }
                for r in rows
            ],
        }

    @v1.get("/admin/users/{target_uid}")
    async def admin_user_detail(target_uid: UUID, request: Request):
        async with await connect() as db:
            await require_admin(request, db)
            acc = await (await db.execute(
                """SELECT user_id, email, email_verified, display_name, role, disabled,
                          used_bytes, quota_bytes, created_at, last_login_at
                   FROM web1.accounts WHERE user_id = %s""",
                (target_uid,),
            )).fetchone()
            if not acc:
                raise HTTPException(404)
            idents = await (await db.execute(
                """SELECT id, provider, email, credential_data->>'label', created_at, last_used_at
                   FROM web1.auth_identities WHERE user_id = %s ORDER BY created_at""",
                (target_uid,),
            )).fetchall()
            sessions = await (await db.execute(
                """SELECT id, created_at, last_seen_at, expires, user_agent, ip_hint
                   FROM web1.sessions WHERE user_id = %s AND expires > now()
                   ORDER BY last_seen_at DESC""",
                (target_uid,),
            )).fetchall()
            devices = await (await db.execute(
                "SELECT slot, label, enabled, sync FROM web1.admin_user_devices(%s)",
                (target_uid,),
            )).fetchall()
            logs = await (await db.execute(
                """SELECT id, created_at, actor_user_id, action, detail
                   FROM web1.audit_log
                   WHERE target_user_id = %s OR actor_user_id = %s
                   ORDER BY id DESC LIMIT 25""",
                (target_uid, target_uid),
            )).fetchall()
        return {
            "user_id": str(acc[0]),
            "email": acc[1],
            "email_verified": acc[2],
            "display_name": acc[3],
            "role": acc[4],
            "disabled": acc[5],
            "used_bytes": acc[6],
            "quota_bytes": acc[7],
            "created_at": acc[8].isoformat() if acc[8] else None,
            "last_login_at": acc[9].isoformat() if acc[9] else None,
            "identities": [
                {
                    "id": str(r[0]),
                    "provider": r[1],
                    "email": r[2],
                    "label": r[3] or r[1],
                    "created_at": r[4].isoformat() if r[4] else None,
                    "last_used_at": r[5].isoformat() if r[5] else None,
                }
                for r in idents
            ],
            "sessions": [
                {
                    "id": str(r[0]),
                    "created_at": r[1].isoformat() if r[1] else None,
                    "last_seen_at": r[2].isoformat() if r[2] else None,
                    "expires": r[3].isoformat() if r[3] else None,
                    "user_agent": r[4],
                    "ip_hint": r[5],
                }
                for r in sessions
            ],
            "devices": [
                {"slot": r[0], "label": r[1], "enabled": r[2], "sync": r[3]}
                for r in devices
            ],
            "audit": [
                {
                    "id": r[0],
                    "created_at": r[1].isoformat() if r[1] else None,
                    "actor_user_id": str(r[2]) if r[2] else None,
                    "action": r[3],
                    "detail": r[4],
                }
                for r in logs
            ],
        }

    @v1.patch("/admin/users/{target_uid}")
    async def admin_patch_user(target_uid: UUID, body: AdminUserPatchBody, request: Request):
        guard(request)
        async with await connect() as db:
            actor_uid = await require_admin(request, db)
            target = await (await db.execute(
                "SELECT role, disabled, used_bytes, quota_bytes FROM web1.accounts WHERE user_id = %s",
                (target_uid,),
            )).fetchone()
            if not target:
                raise HTTPException(404)
            updates = []
            params = []
            changes = {}
            if body.role is not None:
                if body.role not in {"user", "admin"}:
                    raise HTTPException(400)
                if target_uid == actor_uid and body.role != "admin":
                    raise HTTPException(409, detail="Eigene Admin-Rolle kann nicht entfernt werden.")
                updates.append("role = %s")
                params.append(body.role)
                changes["role"] = body.role
            if body.disabled is not None:
                if target_uid == actor_uid and body.disabled:
                    raise HTTPException(409, detail="Eigenes Konto kann nicht gesperrt werden.")
                updates.append("disabled = %s")
                params.append(body.disabled)
                changes["disabled"] = body.disabled
            if body.quota_bytes is not None:
                if body.quota_bytes < target[2]:
                    raise HTTPException(409, detail="Kontingent darf nicht unter belegtem Speicher liegen.")
                updates.append("quota_bytes = %s")
                params.append(body.quota_bytes)
                changes["quota_bytes"] = body.quota_bytes
            if body.display_name is not None:
                updates.append("display_name = %s")
                params.append(body.display_name.strip()[:120])
                changes["display_name"] = True
            if body.email_verified is not None:
                updates.append("email_verified = %s")
                params.append(body.email_verified)
                changes["email_verified"] = body.email_verified
            if updates:
                params.append(target_uid)
                await db.execute(f"UPDATE web1.accounts SET {', '.join(updates)} WHERE user_id = %s", params)
                if body.disabled:
                    await db.execute("DELETE FROM web1.sessions WHERE user_id = %s", (target_uid,))
                await audit(db, actor_uid, target_uid, "admin.user.update", changes)
        return {"updated": True}

    @v1.post("/admin/users/{target_uid}/revoke-sessions")
    async def admin_revoke_user_sessions(target_uid: UUID, request: Request):
        guard(request)
        async with await connect() as db:
            actor_uid = await require_admin(request, db)
            res = await db.execute("DELETE FROM web1.sessions WHERE user_id = %s", (target_uid,))
            await audit(db, actor_uid, target_uid, "admin.user.revoke_sessions", {"count": res.rowcount})
        return {"revoked": res.rowcount}

    @v1.delete("/admin/users/{target_uid}", status_code=204)
    async def admin_delete_user(target_uid: UUID, request: Request):
        guard(request)
        if request.headers.get("x-confirm-delete") != str(target_uid):
            raise HTTPException(403, detail="Löschbestätigung fehlt.")
        async with await connect() as db:
            actor_uid = await require_admin(request, db)
            if target_uid == actor_uid:
                raise HTTPException(409, detail="Eigenes Admin-Konto kann hier nicht gelöscht werden.")
            deleted = (await (await db.execute("SELECT web1.admin_delete_user(%s)", (target_uid,))).fetchone())[0]
            if not deleted:
                raise HTTPException(404)
            await audit(db, actor_uid, None, "admin.user.delete", {"deleted_uid": str(target_uid)})
        return Response(status_code=204)

    @v1.get("/admin/errors")
    async def admin_errors(request: Request, kind: str = "all", days: int = 14, limit: int = 80):
        days = max(1, min(days, 90))
        limit = max(1, min(limit, 200))
        async with await connect() as db:
            await require_admin(request, db)
            where = ["last > now() - (%s || ' days')::interval"]
            params: list = [days]
            if kind in {"client", "api"}:
                where.append("kind = %s")
                params.append(kind)
            rows = await (await db.execute(
                f"""SELECT fingerprint, kind, message, place, release, count, first, last
                    FROM web1.errors
                    WHERE {' AND '.join(where)}
                    ORDER BY last DESC
                    LIMIT %s""",
                (*params, limit),
            )).fetchall()
        return {
            "errors": [
                {
                    "fingerprint": r[0],
                    "kind": r[1],
                    "message": r[2],
                    "place": r[3],
                    "release": r[4],
                    "count": r[5],
                    "first": r[6].isoformat() if r[6] else None,
                    "last": r[7].isoformat() if r[7] else None,
                }
                for r in rows
            ]
        }

    @v1.delete("/admin/errors")
    async def admin_clear_errors(request: Request, kind: str = "all"):
        guard(request)
        async with await connect() as db:
            actor_uid = await require_admin(request, db)
            if kind in {"client", "api"}:
                res = await db.execute("DELETE FROM web1.errors WHERE kind = %s", (kind,))
            else:
                res = await db.execute("DELETE FROM web1.errors")
            await audit(db, actor_uid, None, "admin.error.clear_all", {"kind": kind, "count": res.rowcount})
        return {"deleted": res.rowcount}

    @v1.delete("/admin/errors/{fingerprint}", status_code=204)
    async def admin_delete_error(fingerprint: str, request: Request):
        guard(request)
        if len(fingerprint) != 64:
            raise HTTPException(400)
        async with await connect() as db:
            actor_uid = await require_admin(request, db)
            res = await db.execute("DELETE FROM web1.errors WHERE fingerprint = %s RETURNING fingerprint", (fingerprint,))
            if not await res.fetchone():
                raise HTTPException(404)
            await audit(db, actor_uid, None, "admin.error.resolve", {"fingerprint": fingerprint[:12]})
        return Response(status_code=204)

    @v1.get("/admin/audit")
    async def admin_audit(request: Request, action: str = "", limit: int = 100, offset: int = 0):
        limit = max(1, min(limit, 200))
        offset = max(0, offset)
        async with await connect() as db:
            await require_admin(request, db)
            if action.strip():
                rows = await (await db.execute(
                    """SELECT l.id, l.created_at, l.actor_user_id, l.target_user_id, l.action, l.detail,
                              a1.email, a2.email
                       FROM web1.audit_log l
                       LEFT JOIN web1.accounts a1 ON a1.user_id = l.actor_user_id
                       LEFT JOIN web1.accounts a2 ON a2.user_id = l.target_user_id
                       WHERE l.action LIKE %s
                       ORDER BY l.id DESC
                       LIMIT %s OFFSET %s""",
                    (action.strip() + "%", limit, offset),
                )).fetchall()
            else:
                rows = await (await db.execute(
                    """SELECT l.id, l.created_at, l.actor_user_id, l.target_user_id, l.action, l.detail,
                              a1.email, a2.email
                       FROM web1.audit_log l
                       LEFT JOIN web1.accounts a1 ON a1.user_id = l.actor_user_id
                       LEFT JOIN web1.accounts a2 ON a2.user_id = l.target_user_id
                       ORDER BY l.id DESC
                       LIMIT %s OFFSET %s""",
                    (limit, offset),
                )).fetchall()
        return {
            "entries": [
                {
                    "id": r[0],
                    "created_at": r[1].isoformat() if r[1] else None,
                    "actor_user_id": str(r[2]) if r[2] else None,
                    "target_user_id": str(r[3]) if r[3] else None,
                    "action": r[4],
                    "detail": r[5],
                    "actor_email": r[6],
                    "target_email": r[7],
                }
                for r in rows
            ]
        }

    from .traffic import traffic_routes
    v1.include_router(traffic_routes(app, connect, require_admin))
    return auth, v1
