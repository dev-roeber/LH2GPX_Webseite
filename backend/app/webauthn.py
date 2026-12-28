"""Minimal WebAuthn (Passkey) registration and assertion verifier (ES256 & RS256)."""
import base64
import hashlib
import hmac
import json
import struct
from functools import wraps

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec, padding, rsa
from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature


def b64u_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def b64u_decode(value: str) -> bytes:
    if not isinstance(value, str) or not value:
        raise ValueError("Invalid base64url")
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def _cbor_read(buf: bytes, pos: int) -> tuple[object, int]:
    if pos >= len(buf):
        raise ValueError("Unexpected end of CBOR")
    initial = buf[pos]
    pos += 1
    major = initial >> 5
    info = initial & 0x1F

    def read_uint(n: int, p: int) -> tuple[int, int]:
        if n < 24:
            return n, p
        if n == 24:
            return buf[p], p + 1
        if n == 25:
            return struct.unpack_from(">H", buf, p)[0], p + 2
        if n == 26:
            return struct.unpack_from(">I", buf, p)[0], p + 4
        if n == 27:
            return struct.unpack_from(">Q", buf, p)[0], p + 8
        raise ValueError("Unsupported CBOR integer")

    if major == 0:
        return read_uint(info, pos)
    if major == 1:
        val, pos = read_uint(info, pos)
        return -1 - val, pos
    if major == 2:
        length, pos = read_uint(info, pos)
        end = pos + length
        if end > len(buf):
            raise ValueError("Truncated CBOR bytes")
        return buf[pos:end], end
    if major == 3:
        length, pos = read_uint(info, pos)
        end = pos + length
        if end > len(buf):
            raise ValueError("Truncated CBOR text")
        return buf[pos:end].decode("utf-8"), end
    if major == 4:
        count, pos = read_uint(info, pos)
        items = []
        for _ in range(count):
            item, pos = _cbor_read(buf, pos)
            items.append(item)
        return items, pos
    if major == 5:
        count, pos = read_uint(info, pos)
        mapping = {}
        for _ in range(count):
            k, pos = _cbor_read(buf, pos)
            v, pos = _cbor_read(buf, pos)
            mapping[k] = v
        return mapping, pos
    if major == 7:
        if info == 20:
            return False, pos
        if info == 21:
            return True, pos
        if info == 22:
            return None, pos
    raise ValueError(f"Unsupported CBOR major type {major}")


def cbor_decode(buf: bytes) -> object:
    val, _ = _cbor_read(buf, 0)
    return val


def _check_client_data(client_data_b64: str, expected_type: str, expected_challenge: str, expected_origin: str) -> bytes:
    raw = b64u_decode(client_data_b64)
    data = json.loads(raw)
    if data.get("type") != expected_type:
        raise ValueError("Invalid WebAuthn ceremony type")
    if not hmac.compare_digest(data.get("challenge", ""), expected_challenge):
        raise ValueError("WebAuthn challenge mismatch")
    if data.get("origin") != expected_origin:
        raise ValueError("WebAuthn origin mismatch")
    return hashlib.sha256(raw).digest()


def _parse_auth_data(auth_data: bytes, rp_id: str) -> tuple[int, int, bytes]:
    if len(auth_data) < 37:
        raise ValueError("Truncated authenticatorData")
    rp_hash = auth_data[:32]
    if not hmac.compare_digest(rp_hash, hashlib.sha256(rp_id.encode("utf-8")).digest()):
        raise ValueError("WebAuthn rpIdHash mismatch")
    flags = auth_data[32]
    if not (flags & 0x01):  # User Present (UP)
        raise ValueError("User presence required")
    sign_count = struct.unpack_from(">I", auth_data, 33)[0]
    return flags, sign_count, auth_data[37:]


def _cose_to_stored_key(cose: dict) -> dict:
    kty = cose.get(1)
    alg = cose.get(3)
    if kty == 2 and alg == -7:  # EC2 P-256 ES256
        if cose.get(-1) != 1:
            raise ValueError("Unsupported EC curve")
        x = cose.get(-2)
        y = cose.get(-3)
        if not (isinstance(x, bytes) and isinstance(y, bytes) and len(x) == 32 and len(y) == 32):
            raise ValueError("Invalid EC2 public key coordinates")
        return {"alg": -7, "kty": "EC2", "x": b64u_encode(x), "y": b64u_encode(y)}
    if kty == 3 and alg == -257:  # RSA RS256
        n = cose.get(-1)
        e = cose.get(-2)
        if not (isinstance(n, bytes) and isinstance(e, bytes)):
            raise ValueError("Invalid RSA public key")
        return {"alg": -257, "kty": "RSA", "n": b64u_encode(n), "e": b64u_encode(e)}
    raise ValueError(f"Unsupported COSE key type/alg ({kty}, {alg})")


def _verify_signature(stored_key: dict, signed_data: bytes, signature: bytes) -> None:
    alg = stored_key.get("alg")
    if alg == -7:
        x = int.from_bytes(b64u_decode(stored_key["x"]), "big")
        y = int.from_bytes(b64u_decode(stored_key["y"]), "big")
        pub = ec.EllipticCurvePublicNumbers(x, y, ec.SECP256R1()).public_key()
        try:
            pub.verify(signature, signed_data, ec.ECDSA(hashes.SHA256()))
        except InvalidSignature as exc:
            raise ValueError("Invalid ES256 signature") from exc
        return
    if alg == -257:
        n = int.from_bytes(b64u_decode(stored_key["n"]), "big")
        e = int.from_bytes(b64u_decode(stored_key["e"]), "big")
        pub = rsa.RSAPublicNumbers(e, n).public_key()
        try:
            pub.verify(signature, signed_data, padding.PKCS1v15(), hashes.SHA256())
        except InvalidSignature as exc:
            raise ValueError("Invalid RS256 signature") from exc
        return
    raise ValueError("Unsupported stored key algorithm")


def sign_es256_raw(private_key: ec.EllipticCurvePrivateKey, payload: bytes) -> bytes:
    """Helper for tests or raw ES256 signing."""
    return private_key.sign(payload, ec.ECDSA(hashes.SHA256()))


def raw_rs_to_der(r: int, s: int) -> bytes:
    return encode_dss_signature(r, s)


# What malformed input from the browser side raises while it is taken apart.
MALFORMED = (AttributeError, IndexError, KeyError, RecursionError, TypeError, struct.error)


def strict(check):
    """Turn malformed input into the ValueError that the routes answer, instead of an internal error."""
    @wraps(check)
    def run(*args, **kwargs):
        try:
            return check(*args, **kwargs)
        except MALFORMED as exc:
            raise ValueError("Malformed credential") from exc
    return run


@strict
def verify_registration(credential: dict, expected_challenge: str, expected_origin: str, rp_id: str) -> dict:
    """Verify navigator.credentials.create() payload and return credential metadata."""
    response = credential.get("response") or {}
    _check_client_data(response.get("clientDataJSON", ""), "webauthn.create", expected_challenge, expected_origin)
    att_obj = cbor_decode(b64u_decode(response.get("attestationObject", "")))
    if not isinstance(att_obj, dict):
        raise ValueError("Invalid attestationObject")
    auth_data = att_obj.get("authData")
    if not isinstance(auth_data, bytes):
        raise ValueError("Missing authData")
    flags, sign_count, rest = _parse_auth_data(auth_data, rp_id)
    if not (flags & 0x40):  # Attested credential data (AT)
        raise ValueError("Missing attested credential data")
    if len(rest) < 18:
        raise ValueError("Truncated attested credential data")
    aaguid = rest[:16]
    cred_len = struct.unpack_from(">H", rest, 16)[0]
    if len(rest) < 18 + cred_len:
        raise ValueError("Truncated credential ID")
    cred_id = rest[18:18 + cred_len]
    cose_raw = rest[18 + cred_len:]
    cose = cbor_decode(cose_raw)
    if not isinstance(cose, dict):
        raise ValueError("Invalid COSE key")
    stored_key = _cose_to_stored_key(cose)
    transports = [t for t in (response.get("transports") or []) if isinstance(t, str)][:8]
    return {
        "credential_id": b64u_encode(cred_id),
        "public_key": stored_key,
        "sign_count": sign_count,
        "aaguid": b64u_encode(aaguid),
        "transports": transports,
    }


@strict
def verify_authentication(
    credential: dict,
    expected_challenge: str,
    expected_origin: str,
    rp_id: str,
    stored_key: dict,
    prev_sign_count: int,
) -> int:
    """Verify navigator.credentials.get() assertion and return updated sign_count."""
    response = credential.get("response") or {}
    client_hash = _check_client_data(response.get("clientDataJSON", ""), "webauthn.get", expected_challenge, expected_origin)
    auth_data = b64u_decode(response.get("authenticatorData", ""))
    _, sign_count, _ = _parse_auth_data(auth_data, rp_id)
    signature = b64u_decode(response.get("signature", ""))
    _verify_signature(stored_key, auth_data + client_hash, signature)
    if prev_sign_count > 0 and sign_count > 0 and sign_count <= prev_sign_count:
        raise ValueError("Cloned authenticator signCount")
    return sign_count
