import hashlib
import json
import os
import struct
import time

import httpx
import pytest
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app import accounts
from app.api import create_app
from app.auth_core import (
    build_oidc_authorize_url,
    check_password,
    exchange_oidc_code,
    hash_password,
    mask_ip,
    normalize_email,
    safe_next,
    validate_password,
)
from app.ratelimit import AccountLimits, FailureLockout, IpLimits
from app.webauthn import b64u_encode, verify_authentication, verify_registration


def _cbor_bytes(b: bytes) -> bytes:
    n = len(b)
    if n < 24:
        return bytes([0x40 | n]) + b
    if n < 256:
        return bytes([0x58, n]) + b
    return bytes([0x59]) + struct.pack(">H", n) + b


def _cbor_int(v: int) -> bytes:
    if v >= 0:
        if v < 24:
            return bytes([v])
        return bytes([0x18, v])
    n = -1 - v
    if n < 24:
        return bytes([0x20 | n])
    return bytes([0x38, n])


def _cbor_map(pairs: list[tuple[bytes, bytes]]) -> bytes:
    assert len(pairs) < 24
    return bytes([0xA0 | len(pairs)]) + b"".join(k + v for k, v in pairs)


def test_ratelimit_and_lockout():
    key = os.urandom(32)
    ip_lim = IpLimits(key)
    for _ in range(3):
        ip_lim.take("192.0.2.1", "login", 3, 60)
    with pytest.raises(HTTPException) as exc:
        ip_lim.take("192.0.2.1", "login", 3, 60)
    assert exc.value.status_code == 429
    # Different IP is unaffected
    ip_lim.take("192.0.2.2", "login", 3, 60)

    acc_lim = AccountLimits()
    acc_lim.take("u1", "admin", 1, 60)
    with pytest.raises(HTTPException):
        acc_lim.take("u1", "admin", 1, 60)

    lock = FailureLockout(key, free_attempts=3)
    for _ in range(3):
        lock.fail(("ip", "192.0.2.1"), ("email", "a@example.com"))
    with pytest.raises(HTTPException) as exc2:
        lock.check(("email", "a@example.com"))
    assert exc2.value.status_code == 429
    lock.ok(("ip", "192.0.2.1"), ("email", "a@example.com"))
    lock.check(("ip", "192.0.2.1"), ("email", "a@example.com"))


def test_password_email_ip_and_next():
    h = hash_password("super-secret-passphrase", n=2**12)
    assert check_password("super-secret-passphrase", h)
    assert not check_password("wrong-passphrase", h)

    assert normalize_email("  User@Example.COM ") == "user@example.com"
    with pytest.raises(ValueError):
        normalize_email("not-an-email")
    with pytest.raises(ValueError):
        validate_password("short")
    assert validate_password("1234567890") == "1234567890"

    assert mask_ip("192.0.2.42") == "192.0.2.0"
    assert mask_ip("2001:db8:1234:5678::9") == "2001:db8:1234::"
    assert safe_next("/#karte") == "/#karte"
    assert safe_next("//evil.example") == "/"
    assert safe_next("/api/v1/admin/users") == "/"


@pytest.mark.anyio
async def test_oidc_url_and_exchange():
    url_g = build_oidc_authorize_url(
        "google",
        {"client_id": "cid"},
        {"authorization_endpoint": "https://accounts.google.com/o/oauth2/v2/auth"},
        "https://lh2gpx.devroeber.de/auth/oidc/google/callback",
        "st1",
        "ch1",
    )
    assert "code_challenge=ch1" in url_g and "code_challenge_method=S256" in url_g

    url_a = build_oidc_authorize_url(
        "apple",
        {"client_id": "cid"},
        {"authorization_endpoint": "https://appleid.apple.com/auth/authorize"},
        "https://lh2gpx.devroeber.de/auth/oidc/apple/callback",
        "st2",
        "ch2",
    )
    assert "response_mode=form_post" in url_a

    def handler(req: httpx.Request) -> httpx.Response:
        if "token" in str(req.url):
            return httpx.Response(200, json={"access_token": "tok1", "id_token": "a.b.c"})
        return httpx.Response(200, json={"sub": "g-123", "email": "seb@example.com", "email_verified": True, "name": "Seb"})

    info = await exchange_oidc_code(
        "google",
        {"client_id": "cid", "client_secret": "sec"},
        {"token_endpoint": "https://oauth2.googleapis.com/token", "userinfo_endpoint": "https://openidconnect.googleapis.com/v1/userinfo"},
        "code1",
        "https://lh2gpx.devroeber.de/auth/oidc/google/callback",
        "ver1",
        transport=httpx.MockTransport(handler),
    )
    assert info == {"subject": "g-123", "email": "seb@example.com", "email_verified": True, "display_name": "Seb"}


def test_webauthn_es256_roundtrip():
    priv = ec.generate_private_key(ec.SECP256R1())
    nums = priv.public_key().public_numbers()
    x = nums.x.to_bytes(32, "big")
    y = nums.y.to_bytes(32, "big")
    cose = _cbor_map([
        (_cbor_int(1), _cbor_int(2)),
        (_cbor_int(3), _cbor_int(-7)),
        (_cbor_int(-1), _cbor_int(1)),
        (_cbor_int(-2), _cbor_bytes(x)),
        (_cbor_int(-3), _cbor_bytes(y)),
    ])
    cred_id = b"cred-id-12345678"
    rp_id = "lh2gpx.devroeber.de"
    origin = "https://lh2gpx.devroeber.de"
    rp_hash = hashlib.sha256(rp_id.encode()).digest()
    auth_data = rp_hash + bytes([0x41]) + struct.pack(">I", 1) + (b"\x00" * 16) + struct.pack(">H", len(cred_id)) + cred_id + cose
    att_obj = _cbor_map([
        (bytes([0x68]) + b"authData", _cbor_bytes(auth_data)),
    ])
    challenge = b64u_encode(b"test-challenge-1")
    client_data_reg = b64u_encode(json.dumps({
        "type": "webauthn.create",
        "challenge": challenge,
        "origin": origin,
    }).encode())
    parsed = verify_registration(
        {"response": {"clientDataJSON": client_data_reg, "attestationObject": b64u_encode(att_obj), "transports": ["internal"]}},
        challenge,
        origin,
        rp_id,
    )
    assert parsed["credential_id"] == b64u_encode(cred_id)
    assert parsed["sign_count"] == 1

    # Now authenticate
    auth_challenge = b64u_encode(b"test-challenge-2")
    client_data_auth = json.dumps({
        "type": "webauthn.get",
        "challenge": auth_challenge,
        "origin": origin,
    }).encode()
    auth_data_2 = rp_hash + bytes([0x01]) + struct.pack(">I", 2)
    sig = priv.sign(auth_data_2 + hashlib.sha256(client_data_auth).digest(), ec.ECDSA(hashes.SHA256()))
    new_count = verify_authentication(
        {
            "response": {
                "clientDataJSON": b64u_encode(client_data_auth),
                "authenticatorData": b64u_encode(auth_data_2),
                "signature": b64u_encode(sig),
            }
        },
        auth_challenge,
        origin,
        rp_id,
        parsed["public_key"],
        1,
    )
    assert new_count == 2

    # Replay / signCount rollback fails
    with pytest.raises(ValueError):
        verify_authentication(
            {
                "response": {
                    "clientDataJSON": b64u_encode(client_data_auth),
                    "authenticatorData": b64u_encode(auth_data_2),
                    "signature": b64u_encode(sig),
                }
            },
            auth_challenge,
            origin,
            rp_id,
            parsed["public_key"],
            2,
        )


def test_auth_endpoints_without_db(tmp_path, monkeypatch):
    file = tmp_path / "key"
    file.write_bytes(os.urandom(64))
    monkeypatch.setenv("WEB1_KEY", str(file))
    with TestClient(create_app(), base_url=accounts.ORIGIN) as c:
        prov = c.get("/auth/providers")
        assert prov.status_code == 200
        data = prov.json()
        assert data["password"] is True
        assert data["passkey"] is True
        assert c.get("/auth/me").status_code == 401
        assert c.post("/auth/login", json={"user": "bad", "password": "x"}).status_code == 400
        assert c.get("/api/v1/admin/users", headers={"X-Web1": "1"}).status_code in (401, 503)
        assert c.get("/api/v1/admin/overview", headers={"X-Web1": "1"}).status_code in (401, 503)
        assert c.get("/api/v1/admin/errors", headers={"X-Web1": "1"}).status_code in (401, 503)
        assert c.get("/api/v1/admin/audit", headers={"X-Web1": "1"}).status_code in (401, 503)
        apple_cb = c.post(
            "/auth/oidc/apple/callback",
            content="error=user_cancelled_authorize&state=abc",
            headers={"Content-Type": "application/x-www-form-urlencoded"},
            follow_redirects=False,
        )
        assert apple_cb.status_code == 302
        assert "/login.html?error=" in apple_cb.headers["location"]
