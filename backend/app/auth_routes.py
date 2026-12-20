"""Unified DB authentication, OIDC (Google/Apple), Passkeys (WebAuthn), profile & admin routes."""
import json
import os
import time
import urllib.parse
from secrets import token_urlsafe
from uuid import UUID

import psycopg
from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field

from .auth_core import (
    audit,
    b64u,
    build_oidc_authorize_url,
    check_password,
    exchange_oidc_code,
    hash_password,
    load_oidc_providers,
    mask_ip,
    normalize_email,
    oidc_metadata,
    pkce_pair,
    registration_open,
    safe_next,
    validate_password,
)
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


class AdminUserPatchBody(BaseModel):
    role: str | None = None
    disabled: bool | None = None
    quota_bytes: int | None = Field(default=None, ge=0)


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
        return {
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
            if not row or not row[1] or not check_password(body.password, row[1]):
                lockout.fail(("ip", client_ip), ("email", email))
                raise HTTPException(401, detail="E-Mail oder Passwort falsch.")
            if row[2]:
                raise HTTPException(403, detail="Dieses Konto ist gesperrt.")
            uid = row[0]
            lockout.ok(("ip", client_ip), ("email", email))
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

        pw_hash = hash_password(pw)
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

        link_user_id = None
        if link:
            tok = request.cookies.get(session_cookie_name, "")
            if tok:
                async with await connect() as db:
                    row = await (await db.execute("SELECT uid FROM web1.resolve_session(%s)", (digest(tok),))).fetchone()
                    if row:
                        link_user_id = str(row[0])

        payload = {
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
        return RedirectResponse(build_oidc_authorize_url(provider, cfg, meta, redirect_uri, state, challenge), status_code=302)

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
        if ch.get("provider") != provider:
            raise HTTPException(400)

        meta = await oidc_metadata(provider, cfg)
        redirect_uri = f"{origin}/auth/oidc/{provider}/callback"
        try:
            info = await exchange_oidc_code(provider, cfg, meta, code, redirect_uri, ch.get("verifier"))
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

            # Match verified email to existing account if present
            if email and email_verified:
                by_email = await (await db.execute(
                    "SELECT user_id, disabled FROM web1.accounts WHERE lower(email) = %s",
                    (email,),
                )).fetchone()
                if by_email:
                    if by_email[1]:
                        return RedirectResponse("/login.html?error=" + urllib.parse.quote("Dieses Konto ist gesperrt."), status_code=302)
                    uid = by_email[0]
                    await db.execute(
                        "INSERT INTO web1.auth_identities (user_id, provider, subject, email, last_used_at) VALUES (%s, %s, %s, %s, now())",
                        (uid, provider, sub, email),
                    )
                    await open_user_session(db, uid, request, resp)
                    await audit(db, uid, uid, f"login.{provider}", {"auto_linked": True})
                    return resp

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
                updates.append("email = %s")
                updates.append("email_verified = false")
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
                if not body.current_password or not check_password(body.current_password, pw_row[1] or ""):
                    raise HTTPException(401, detail="Aktuelles Passwort ist falsch.")
                await db.execute(
                    "UPDATE web1.auth_identities SET secret_hash = %s, last_used_at = now() WHERE id = %s",
                    (hash_password(new_pw), pw_row[0]),
                )
            else:
                if not acc or not acc[0]:
                    raise HTTPException(400, detail="Bitte zuerst eine E-Mail-Adresse im Profil hinterlegen.")
                await db.execute(
                    "INSERT INTO web1.auth_identities (user_id, provider, subject, email, secret_hash) VALUES (%s, 'password', %s, %s, %s)",
                    (uid, acc[0].lower(), acc[0].lower(), hash_password(new_pw)),
                )
            await audit(db, uid, uid, "account.password.change", {})
        return {"updated": True}

    @v1.delete("/account/identities/{identity_id}", status_code=204)
    async def delete_identity(identity_id: UUID, request: Request):
        guard(request)
        async with await connect() as db:
            uid, _ = await account(request, db)
            total = (await (await db.execute(
                "SELECT count(*) FROM web1.auth_identities WHERE user_id = %s",
                (uid,),
            )).fetchone())[0]
            has_legacy = (await (await db.execute(
                "SELECT identity_hash IS NOT NULL FROM web1.accounts WHERE user_id = %s",
                (uid,),
            )).fetchone())[0]
            if total <= 1 and not has_legacy:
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

    @v1.get("/admin/users")
    async def admin_users(request: Request, q: str = "", limit: int = 50, offset: int = 0):
        limit = max(1, min(limit, 100))
        offset = max(0, offset)
        async with await connect() as db:
            await require_admin(request, db)
            pattern = f"%{q.strip().lower()}%" if q.strip() else "%"
            rows = await (await db.execute(
                """SELECT a.user_id, a.email, a.display_name, a.role, a.disabled,
                          a.used_bytes, a.quota_bytes, a.created_at, a.last_login_at,
                          (SELECT count(*) FROM web1.auth_identities i WHERE i.user_id = a.user_id),
                          (SELECT count(*) FROM web1.devices d WHERE d.user_id = a.user_id)
                   FROM web1.accounts a
                   WHERE (%s = '%%' OR lower(coalesce(a.email,'')) LIKE %s OR lower(a.display_name) LIKE %s OR a.user_id::text LIKE %s)
                   ORDER BY a.created_at DESC
                   LIMIT %s OFFSET %s""",
                (pattern, pattern, pattern, pattern, limit, offset),
            )).fetchall()
            totals = await (await db.execute(
                "SELECT count(*), coalesce(sum(used_bytes), 0)::bigint FROM web1.accounts"
            )).fetchone()
        return {
            "total_users": totals[0],
            "total_used_bytes": totals[1],
            "users": [
                {
                    "user_id": str(r[0]),
                    "email": r[1],
                    "display_name": r[2],
                    "role": r[3],
                    "disabled": r[4],
                    "used_bytes": r[5],
                    "quota_bytes": r[6],
                    "created_at": r[7].isoformat() if r[7] else None,
                    "last_login_at": r[8].isoformat() if r[8] else None,
                    "identities": r[9],
                    "devices": r[10],
                }
                for r in rows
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
            if updates:
                params.append(target_uid)
                await db.execute(f"UPDATE web1.accounts SET {', '.join(updates)} WHERE user_id = %s", params)
                if body.disabled:
                    await db.execute("DELETE FROM web1.sessions WHERE user_id = %s", (target_uid,))
                await audit(db, actor_uid, target_uid, "admin.user.update", changes)
        return {"updated": True}

    @v1.get("/admin/audit")
    async def admin_audit(request: Request, limit: int = 100):
        limit = max(1, min(limit, 200))
        async with await connect() as db:
            await require_admin(request, db)
            rows = await (await db.execute(
                """SELECT id, created_at, actor_user_id, target_user_id, action, detail
                   FROM web1.audit_log
                   ORDER BY id DESC
                   LIMIT %s""",
                (limit,),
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
                }
                for r in rows
            ]
        }

    return auth, v1
