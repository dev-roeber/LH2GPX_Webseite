"""Outgoing account mail over SMTP. Off until LH2GPX_SMTP_CONFIG names a complete JSON file (mode 0600).

{"host": "smtp.example.org", "port": 587, "security": "starttls", "username": "…", "password": "…",
 "from": "LH2GPX <noreply@example.org>"}
security: "starttls" (587) or "tls" (465). Unencrypted delivery is not offered.
"""
import json
import logging
import os
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formatdate, make_msgid, parseaddr
from pathlib import Path

log = logging.getLogger("lh2gpx.mail")


def load_config() -> dict | None:
    path = os.getenv("LH2GPX_SMTP_CONFIG", "").strip()
    if not path:
        return None
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
        port = int(data.get("port", 587))
    except (OSError, ValueError, TypeError, AttributeError):
        return None
    if not all(isinstance(data.get(k), str) and data[k] for k in ("host", "username", "password", "from")):
        return None
    if data.get("security", "starttls") not in {"starttls", "tls"} or "@" not in parseaddr(data["from"])[1]:
        return None
    return {**data, "port": port}


def send(cfg: dict, to: str, subject: str, text: str) -> bool:
    """Blocking; call from a worker thread. Never logs the recipient or the content."""
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = cfg["from"], to, subject
    msg["Date"] = formatdate()
    msg["Message-ID"] = make_msgid(domain=parseaddr(cfg["from"])[1].rpartition("@")[2])
    msg["Auto-Submitted"] = "auto-generated"
    msg.set_content(text)
    context = ssl.create_default_context()
    try:
        if cfg.get("security", "starttls") == "tls":
            client = smtplib.SMTP_SSL(cfg["host"], cfg["port"], timeout=15, context=context)
        else:
            client = smtplib.SMTP(cfg["host"], cfg["port"], timeout=15)
        with client:
            if cfg.get("security", "starttls") == "starttls":
                client.starttls(context=context)
            client.login(cfg["username"], cfg["password"])
            client.send_message(msg)
        return True
    except (OSError, smtplib.SMTPException) as exc:
        log.warning("mail delivery failed: %s", type(exc).__name__)
        return False
