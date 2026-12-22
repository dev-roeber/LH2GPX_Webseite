import json
import os
import time
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app import accounts, mail
from app.api import create_app
from app.auth_core import b64u, unb64u
from app.password_reset import TTL, make_token, read_token, verify

GOOD = {"host": "smtp.example.org", "username": "u", "password": "p", "from": "LH2GPX <noreply@example.org>"}


@pytest.fixture
def client(tmp_path, monkeypatch):
    key = tmp_path / "key"
    key.write_bytes(os.urandom(64))
    monkeypatch.setenv("WEB1_KEY", str(key))
    monkeypatch.delenv("LH2GPX_SMTP_CONFIG", raising=False)
    with TestClient(create_app(), base_url=accounts.ORIGIN, headers={"Origin": accounts.ORIGIN}) as c:
        yield c


def configure(tmp_path, monkeypatch, data):
    file = tmp_path / "smtp.json"
    file.write_text(json.dumps(data))
    monkeypatch.setenv("LH2GPX_SMTP_CONFIG", str(file))


def test_token_is_bound_to_key_hash_account_and_time():
    key, uid = os.urandom(32), uuid4()
    token = make_token(key, uid, "hash-1")
    parts = read_token(token)
    assert parts and parts[0] == uid
    assert verify(key, parts, "hash-1")
    assert not verify(key, parts, "hash-2")  # used once: the stored hash has changed
    assert not verify(os.urandom(32), parts, "hash-1")
    assert read_token(token, time.time() + TTL + 1) is None
    raw = bytearray(unb64u(token))
    raw[23] ^= 1  # extended expiry
    forged = read_token(b64u(bytes(raw)))
    assert forged and not verify(key, forged, "hash-1")
    for bad in ("", "x", "ä" * 20, token + "AAAA", "*" * 75):
        assert read_token(bad) is None


def test_mail_config(tmp_path, monkeypatch):
    monkeypatch.delenv("LH2GPX_SMTP_CONFIG", raising=False)
    assert mail.load_config() is None
    configure(tmp_path, monkeypatch, GOOD)
    assert mail.load_config()["port"] == 587
    for change in ({"host": ""}, {"password": None}, {"security": "none"}, {"from": "ohne Adresse"}, {"port": "x"}):
        configure(tmp_path, monkeypatch, {**GOOD, **change})
        assert mail.load_config() is None
    (tmp_path / "smtp.json").write_text("[]")
    assert mail.load_config() is None


def test_send_uses_tls_and_reports_failure(monkeypatch):
    steps = []

    class Client:
        def __init__(self, host, port, timeout): steps.append((host, port))
        def __enter__(self): return self
        def __exit__(self, *_): return False
        def starttls(self, context): steps.append(("tls", context.check_hostname))
        def login(self, user, password): steps.append("login")
        def send_message(self, msg): steps.append(msg)

    monkeypatch.setattr(mail.smtplib, "SMTP", Client)
    assert mail.send({**GOOD, "port": 587}, "a@example.org", "Betreff", "Grüße")
    assert steps[:3] == [("smtp.example.org", 587), ("tls", True), "login"]
    assert steps[3]["To"] == "a@example.org" and "Grüße" in steps[3].get_content()

    def refuse(*_, **__):
        raise ConnectionRefusedError
    monkeypatch.setattr(mail.smtplib, "SMTP", refuse)
    assert not mail.send({**GOOD, "port": 587}, "a@example.org", "x", "y")


def test_off_without_mail(client, tmp_path, monkeypatch):
    assert client.get("/auth/providers").json()["reset"] is False
    assert client.post("/auth/password/forgot", json={"email": "a@example.org"}).status_code == 404
    configure(tmp_path, monkeypatch, GOOD)
    assert client.get("/auth/providers").json()["reset"] is True


def test_reset_rejects_bad_input(client):
    post = lambda body, **kw: client.post("/auth/password/reset", json=body, **kw)
    assert post({"token": "x", "password": "kurz"}).status_code == 400
    assert post({"token": "x", "password": "lang-genug-123"}).status_code == 400
    assert post({"token": "x", "password": "lang-genug-123"}, headers={"Origin": "https://evil.example"}).status_code == 403


@pytest.mark.skipif(not os.getenv("WEB1_TEST_DB"), reason="requires disposable PostGIS")
def test_full_reset(client, tmp_path, monkeypatch):
    configure(tmp_path, monkeypatch, GOOD)
    sent = []
    monkeypatch.setattr(mail, "send", lambda cfg, to, subject, text: sent.append((to, text)) or True)
    email = f"reset-{uuid4().hex}@example.org"
    assert client.post("/auth/register", json={"email": email, "password": "altes-passwort"}).status_code == 201
    assert client.get("/auth/me").status_code == 200
    known = client.post("/auth/password/forgot", json={"email": email.upper()})
    unknown = client.post("/auth/password/forgot", json={"email": "niemand@example.org"})
    assert (known.status_code, known.json()) == (unknown.status_code, unknown.json()) == (202, {"ok": True})
    assert [to for to, _ in sent] == [email]
    token = sent[0][1].split("#reset=")[1].split()[0]
    body = {"token": token, "password": "neues-passwort"}
    assert client.post("/auth/password/reset", json=body).status_code == 200
    assert client.get("/auth/me").status_code == 401  # every session has ended
    assert client.post("/auth/password/reset", json=body).status_code == 400  # one use only
    assert client.post("/auth/login", json={"user": email, "password": "altes-passwort"}).status_code == 401
    assert client.post("/auth/login", json={"user": email, "password": "neues-passwort"}).status_code == 200
