"""Password reset by mail link.

The link carries a signed token instead of a database row: account, expiry and an HMAC over the
current password hash. Setting a new password changes that hash, so each link works at most once.
"""
import base64
import binascii
import hmac
import os
import time
from pathlib import Path
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, HTTPException, Request
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from . import mail
from .auth_core import audit, b64u, hash_password_async, normalize_email, validate_password
from .auth_routes import _same_origin_post

TTL = 30 * 60
TEXT = """Hallo,

für dein LH2GPX-Konto wurde ein neues Passwort angefordert. Über diesen Link legst du es fest:

{link}

Der Link gilt 30 Minuten und nur einmal. Danach bist du auf allen Geräten abgemeldet.

Du hast nichts angefordert? Dann ignoriere diese E-Mail, dein Passwort bleibt unverändert.
"""


def _mac(key: bytes, uid: UUID, exp: int, secret_hash: str) -> bytes:
    return hmac.digest(key, b"password-reset\0" + uid.bytes + exp.to_bytes(8, "big") + secret_hash.encode(), "sha256")


def make_token(key: bytes, uid: UUID, secret_hash: str, now: float | None = None) -> str:
    exp = int(time.time() if now is None else now) + TTL
    return b64u(uid.bytes + exp.to_bytes(8, "big") + _mac(key, uid, exp, secret_hash))


def read_token(token: str, now: float | None = None) -> tuple[UUID, int, bytes] | None:
    """Split a token. The MAC is only checked by verify(), once the stored hash is known."""
    try:
        raw = base64.b64decode(token + "=" * (-len(token) % 4), altchars=b"-_", validate=True)
    except (ValueError, binascii.Error):
        return None
    if len(raw) != 56:
        return None
    exp = int.from_bytes(raw[16:24], "big")
    if exp <= (time.time() if now is None else now):
        return None
    return UUID(bytes=raw[:16]), exp, raw[24:]


def verify(key: bytes, parts: tuple[UUID, int, bytes], secret_hash: str) -> bool:
    uid, exp, mac = parts
    return hmac.compare_digest(mac, _mac(key, uid, exp, secret_hash))


class ForgotBody(BaseModel):
    email: str = Field(max_length=320)


class ResetBody(BaseModel):
    token: str = Field(max_length=200)
    password: str = Field(max_length=1000)


def routes(app, connect, ip_limits, lockout, peer, origin):
    router = APIRouter(prefix="/auth/password")
    key = Path(os.environ["WEB1_KEY"]).read_bytes().strip()

    @router.post("/forgot", status_code=202)
    async def forgot(body: ForgotBody, request: Request, tasks: BackgroundTasks):
        _same_origin_post(request, origin)
        cfg = mail.load_config()
        if not cfg:
            raise HTTPException(404)
        ip_limits.take(peer(request), "password_forgot", 5, 600)
        try:
            email = normalize_email(body.email)
        except ValueError:
            raise HTTPException(400, detail="Ungültige E-Mail-Adresse.") from None

        async def deliver():
            # After the response: neither its content nor its timing reveals whether the account exists.
            try:
                ip_limits.take(email, "password_forgot_mail", 3, 3600)
            except HTTPException:
                return
            async with await connect() as db:
                row = await (await db.execute(
                    """SELECT i.user_id, i.secret_hash FROM web1.auth_identities i
                       JOIN web1.accounts a USING (user_id)
                       WHERE i.provider = 'password' AND i.subject = %s
                         AND i.secret_hash IS NOT NULL AND NOT a.disabled""",
                    (email,),
                )).fetchone()
                if not row:
                    return
                await audit(db, row[0], row[0], "account.password.reset.request", {})
            # The fragment never reaches server logs or the Referer header.
            link = f"{origin}/login.html#reset={make_token(key, row[0], row[1])}"
            await run_in_threadpool(mail.send, cfg, email, "Neues Passwort für LH2GPX", TEXT.format(link=link))

        tasks.add_task(deliver)
        return {"ok": True}

    @router.post("/reset")
    async def reset(body: ResetBody, request: Request):
        _same_origin_post(request, origin)
        ip_limits.take(peer(request), "password_reset", 10, 600)
        expired = HTTPException(400, detail="Der Link ist abgelaufen oder wurde schon benutzt.")
        try:
            password = validate_password(body.password)
        except ValueError:
            raise HTTPException(400, detail="Das Passwort muss 10 bis 128 Zeichen lang sein.") from None
        parts = read_token(body.token)
        if not parts:
            raise expired
        uid = parts[0]
        async with await connect() as db:
            row = await (await db.execute(
                """SELECT i.id, i.secret_hash, i.subject FROM web1.auth_identities i
                   JOIN web1.accounts a USING (user_id)
                   WHERE i.user_id = %s AND i.provider = 'password' AND NOT a.disabled FOR UPDATE OF i""",
                (uid,),
            )).fetchone()
            if not row or not row[1] or not verify(key, parts, row[1]):
                raise expired
            await db.execute("UPDATE web1.auth_identities SET secret_hash = %s WHERE id = %s",
                             (await hash_password_async(password), row[0]))
            await db.execute("DELETE FROM web1.sessions WHERE user_id = %s", (uid,))
            await audit(db, uid, uid, "account.password.reset", {})
        lockout.ok(("email", row[2]))
        return {"ok": True}

    app.include_router(router)
