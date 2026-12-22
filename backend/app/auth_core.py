"""Core helpers for unified DB authentication, OIDC (Google/Apple), passwords and audit logging."""
import asyncio
import base64
import hashlib
import hmac
import ipaddress
import json
import os
import re
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from secrets import token_urlsafe

import httpx
import jwt

EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]{1,255}\.[^@\s]{2,63}$")
APPLE_OIDC = {
    "authorization_endpoint": "https://appleid.apple.com/auth/authorize",
    "token_endpoint": "https://appleid.apple.com/auth/token",
    "issuer": "https://appleid.apple.com",
    "jwks_uri": "https://appleid.apple.com/auth/keys",
}
GOOGLE_DISCOVERY = "https://accounts.google.com/.well-known/openid-configuration"
_oidc_meta_cache: dict[str, tuple[dict, float]] = {}


def b64u(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def unb64u(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def normalize_email(email: str) -> str:
    cleaned = (email or "").strip().lower()
    if not cleaned or len(cleaned) > 254 or not EMAIL_RE.fullmatch(cleaned):
        raise ValueError("Invalid email address")
    return cleaned


def validate_password(password: str) -> str:
    if not isinstance(password, str) or len(password) < 10 or len(password) > 128:
        raise ValueError("Password must be 10-128 characters")
    return password


def hash_password(password: str, n: int = 2**15, r: int = 8, p: int = 1) -> str:
    salt = os.urandom(16)
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=n, r=r, p=p, maxmem=2**26, dklen=32)
    return f"scrypt${n}${r}${p}${b64u(salt)}${b64u(dk)}"


def check_password(password: str, stored: str) -> bool:
    try:
        scheme, n, r, p, salt, dk = stored.split("$")
        if scheme != "scrypt":
            return False
        got = hashlib.scrypt(
            password.encode("utf-8"),
            salt=unb64u(salt),
            n=int(n),
            r=int(r),
            p=int(p),
            maxmem=2**26,
            dklen=32,
        )
        return hmac.compare_digest(got, unb64u(dk))
    except Exception:
        return False


# scrypt needs about 0.1 s and 32 MB. Two workers keep the event loop free and the memory bounded.
_PASSWORDS = ThreadPoolExecutor(max_workers=2, thread_name_prefix="scrypt")
_NOBODY = hash_password("no account uses this password")


async def hash_password_async(password: str) -> str:
    return await asyncio.get_running_loop().run_in_executor(_PASSWORDS, hash_password, password)


async def check_password_async(password: str, stored: str | None) -> bool:
    """Without a stored hash the same work is done, so timing does not reveal which accounts exist."""
    ok = await asyncio.get_running_loop().run_in_executor(_PASSWORDS, check_password, password, stored or _NOBODY)
    return ok and bool(stored)


def safe_next(value: str | None) -> str:
    val = (value or "").strip()
    if val.startswith("/") and not val.startswith("//") and "\\" not in val and not val.startswith("/api/"):
        return val
    return "/"


def mask_ip(raw_ip: str) -> str:
    """Truncate IPv4 to /24 and IPv6 to /48 so session lists never store exact client IPs."""
    try:
        addr = ipaddress.ip_address((raw_ip or "").strip())
        if addr.version == 4:
            return str(ipaddress.ip_network(f"{addr}/24", strict=False).network_address)
        return str(ipaddress.ip_network(f"{addr}/48", strict=False).network_address)
    except ValueError:
        return ""


def registration_open() -> bool:
    return os.getenv("LH2GPX_ALLOW_REGISTRATION", "1").strip().lower() not in {"0", "false", "no"}


def load_oidc_providers() -> dict[str, dict]:
    """Load enabled OIDC providers (google, apple) from LH2GPX_OIDC_CONFIG JSON file."""
    path = os.getenv("LH2GPX_OIDC_CONFIG", "").strip()
    if not path:
        return {}
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    providers = data.get("providers") if isinstance(data, dict) else {}
    if not isinstance(providers, dict):
        return {}
    return {
        k: v for k, v in providers.items()
        if k in {"google", "apple"} and isinstance(v, dict) and v.get("enabled") and v.get("client_id")
    }


def apple_client_secret(provider_cfg: dict) -> str:
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature

    key_path = Path(provider_cfg["private_key_file"])
    if not key_path.exists():
        cfg_env = os.getenv("LH2GPX_OIDC_CONFIG", "").strip()
        if cfg_env:
            candidate = Path(cfg_env).parent / key_path.name
            if candidate.exists():
                key_path = candidate
    key_bytes = key_path.read_bytes()
    key = serialization.load_pem_private_key(key_bytes, password=None)
    now = int(time.time())
    head = b64u(json.dumps({"alg": "ES256", "kid": provider_cfg["key_id"]}).encode())
    body = b64u(json.dumps({
        "iss": provider_cfg["team_id"],
        "iat": now,
        "exp": now + 3000,
        "aud": "https://appleid.apple.com",
        "sub": provider_cfg["client_id"],
    }).encode())
    der = key.sign(f"{head}.{body}".encode(), ec.ECDSA(hashes.SHA256()))
    r, s = decode_dss_signature(der)
    return f"{head}.{body}.{b64u(r.to_bytes(32, 'big') + s.to_bytes(32, 'big'))}"


async def oidc_metadata(name: str, cfg: dict, transport=None) -> dict:
    if name == "apple":
        return APPLE_OIDC
    cached = _oidc_meta_cache.get(name)
    if cached and cached[1] > time.time():
        return cached[0]
    url = cfg.get("discovery") or GOOGLE_DISCOVERY
    async with httpx.AsyncClient(transport=transport, trust_env=False, timeout=8) as client:
        resp = await client.get(url)
        resp.raise_for_status()
        meta = resp.json()
    _oidc_meta_cache[name] = (meta, time.time() + 3600)
    return meta


def pkce_pair() -> tuple[str, str]:
    verifier = token_urlsafe(48)
    challenge = b64u(hashlib.sha256(verifier.encode("ascii")).digest())
    return verifier, challenge


def build_oidc_authorize_url(name: str, cfg: dict, meta: dict, redirect_uri: str, state: str, code_challenge: str, nonce: str) -> str:
    params = {
        "response_type": "code",
        "client_id": cfg["client_id"],
        "redirect_uri": redirect_uri,
        "scope": "openid email profile" if name == "google" else "name email",
        "state": state,
        "nonce": nonce,
    }
    if name == "google":
        params["code_challenge"] = code_challenge
        params["code_challenge_method"] = "S256"
    elif name == "apple":
        params["response_mode"] = "form_post"
    return meta["authorization_endpoint"] + "?" + urllib.parse.urlencode(params)


async def exchange_oidc_code(
    name: str,
    cfg: dict,
    meta: dict,
    code: str,
    redirect_uri: str,
    code_verifier: str | None,
    nonce: str,
    transport=None,
) -> dict:
    """Exchange authorization code for verified subject, email, email_verified and display_name."""
    form = {
        "grant_type": "authorization_code",
        "code": code,
        "redirect_uri": redirect_uri,
        "client_id": cfg["client_id"],
        "client_secret": apple_client_secret(cfg) if name == "apple" else cfg.get("client_secret", ""),
    }
    if code_verifier and name == "google":
        form["code_verifier"] = code_verifier

    async with httpx.AsyncClient(transport=transport, trust_env=False, timeout=10) as client:
        tok_resp = await client.post(meta["token_endpoint"], data=form)
        if tok_resp.status_code != 200:
            raise ValueError("OIDC token exchange failed")
        tokens = tok_resp.json()

        token = tokens["id_token"]
        header = jwt.get_unverified_header(token)
        kid = header.get("kid")
        if not isinstance(kid, str) or not kid or header.get("alg") != "RS256":
            raise ValueError("Invalid signing key reference")
        # Only trust provider configuration, never a URL supplied by the token.
        response = await client.get(meta["jwks_uri"])
        response.raise_for_status()
        key = jwt.PyJWKSet.from_dict(response.json())[kid]
        if key.algorithm_name != "RS256" or key.public_key_use not in (None, "sig"):
            raise ValueError("Invalid signing key")

    issuers = {"google": ["https://accounts.google.com", "accounts.google.com"],
               "apple": ["https://appleid.apple.com"]}
    claims = jwt.decode(token, key.key, algorithms=["RS256"], issuer=issuers[name],
                        audience=cfg["client_id"], options={
                            "require": ["iss", "aud", "exp", "iat", "sub", "nonce"],
                            "strict_aud": True,
                        })
    if not nonce or not hmac.compare_digest(claims["nonce"], nonce):
        raise ValueError("Invalid OIDC nonce")
    if claims.get("azp", cfg["client_id"]) != cfg["client_id"] or not claims["sub"].strip():
        raise ValueError("Invalid OIDC identity")
    verified = claims.get("email_verified")
    return {
        "subject": claims["sub"],
        "email": normalize_email(claims["email"]) if claims.get("email") else None,
        "email_verified": verified is True or (name == "apple" and verified == "true"),
        "display_name": (claims.get("name") or "").strip()[:120],
    }


async def audit(db, actor_uid, target_uid, action: str, detail: dict | None = None) -> None:
    await db.execute(
        "INSERT INTO web1.audit_log (actor_user_id, target_user_id, action, detail) VALUES (%s, %s, %s, %s::jsonb)",
        (actor_uid, target_uid, action[:80], json.dumps(detail or {})),
    )
