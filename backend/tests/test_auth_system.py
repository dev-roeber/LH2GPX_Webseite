import hashlib
import json
import os
import struct
import time

import jwt
import httpx
import pytest
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec, rsa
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


def test_lockout_remembers_slow_guessing(monkeypatch):
    from app import ratelimit
    now = [1000.0]
    monkeypatch.setattr(ratelimit.time, "monotonic", lambda: now[0])
    lock = FailureLockout(os.urandom(32), max_entries=3)
    who = ("email", "a@example.com")
    for _ in range(5):  # the cleanup task runs between the attempts
        lock.check(who)
        lock.fail(who)
        now[0] += 5.2
        lock.purge()
    with pytest.raises(HTTPException):
        lock.check(who)
    now[0] += 30
    lock.check(who)
    lock.fail(who)  # the next wait is longer, not a fresh start
    now[0] += 31
    with pytest.raises(HTTPException):
        lock.check(who)
    now[0] += 3601
    lock.purge()
    assert not lock._hits
    for i in range(9):
        lock.fail(("ip", str(i)))
    assert len(lock._hits) == 3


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
        "ch1", "nonce1",
    )
    assert "code_challenge=ch1" in url_g and "code_challenge_method=S256" in url_g

    url_a = build_oidc_authorize_url(
        "apple",
        {"client_id": "cid"},
        {"authorization_endpoint": "https://appleid.apple.com/auth/authorize"},
        "https://lh2gpx.devroeber.de/auth/oidc/apple/callback",
        "st2",
        "ch2", "nonce2",
    )
    assert "response_mode=form_post" in url_a and "nonce=nonce2" in url_a
    assert "nonce=nonce1" in url_g



@pytest.mark.anyio
@pytest.mark.parametrize("provider", ["google", "apple"])
async def test_signed_oidc(provider, monkeypatch):
    monkeypatch.setattr("app.auth_core.apple_client_secret", lambda cfg: "test")
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    jwk = json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(key.public_key()))
    now = int(time.time())
    issuer = "https://appleid.apple.com" if provider == "apple" else "https://accounts.google.com"
    claims = dict(iss=issuer, aud="client", exp=now+300, iat=now, sub="123", nonce="test",
                  email="Test@example.org", email_verified="true" if provider == "apple" else True)

    async def exchange(token):
        def handler(req):
            if req.url.path == "/token":
                return httpx.Response(200, json={"id_token": token, "access_token": "unused"})
            assert req.url.path == "/keys"
            return httpx.Response(200, json={"keys": [dict(jwk, kid="test")]})
        return await exchange_oidc_code(
            provider, {"client_id": "client"},
            {"token_endpoint": issuer+"/token", "jwks_uri": issuer+"/keys"},
            "code", "https://example.org/callback", "verifier", "test",
            transport=httpx.MockTransport(handler),
        )

    def sign(**changes):
        return jwt.encode({**claims, **changes}, key, algorithm="RS256", headers={"kid": "test"})

    valid = sign()
    assert await exchange(valid) == dict(subject="123", email="test@example.org",
                                          email_verified=True, display_name="")
    assert not (await exchange(sign(email_verified="false")))["email_verified"]
    header, _, signature = valid.split(".")
    for bad in [sign(iss="other"), sign(aud="other"), sign(exp=now-1), sign(sub=""),
                sign(nonce="other"), sign(azp="other"), sign(iat=now+3600),
                header+"."+sign(sub="changed").split(".")[1]+"."+signature]:
        with pytest.raises((jwt.InvalidTokenError, ValueError)):
            await exchange(bad)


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


@pytest.mark.parametrize("response", [
    None, "x", {"clientDataJSON": 5}, {"clientDataJSON": "W10"}, {"clientDataJSON": "e30", "attestationObject": "oA"},
])
def test_webauthn_malformed_input(response):
    with pytest.raises(ValueError):
        verify_registration({"response": response}, "c", "https://example.org", "example.org")
    with pytest.raises(ValueError):
        verify_authentication({"response": response}, "c", "https://example.org", "example.org", b"", 0)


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
        assert c.get("/api/v1/admin/traffic", headers={"X-Web1": "1"}).status_code in (401, 503)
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
