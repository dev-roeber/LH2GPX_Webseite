#!/usr/bin/env python3
"""LH2GPX Web · Zugangsschutz (forward_auth für Caddy).

Eigenständiger kleiner Dienst nur für lh2gpx.devroeber.de, unabhängig vom Dashboard.
- Passwort-Anmeldung (scrypt-Hashes) mit Sperre bei Fehlversuchen
- signierte, zustandslose Sitzungs-Cookies (HMAC-SHA256)
- OIDC-Anbieter nachrüstbar: Google (Standard-OIDC, Code-Flow + PKCE) und
  Apple (Code-Flow, response_mode=form_post, Client-Secret als ES256-JWT).
  Anbieter sind nur aktiv, wenn sie in der Konfiguration vollständig gesetzt sind.

Konfiguration: JSON-Datei (Pfad in LH2GPX_AUTH_CONFIG), Modus 0600, nie im Repository.
Start: python3 lh2gpx_auth.py serve
Passwort-Hash: python3 lh2gpx_auth.py hash
"""
import base64, getpass, hashlib, hmac, http.server, json, os, secrets, sys, threading, time, urllib.parse, urllib.request

COOKIE = "lh2gpx_session"
FLOW = "lh2gpx_oidc"
MAX_AGE = 30 * 86400

def b64u(b): return base64.urlsafe_b64encode(b).rstrip(b"=").decode()
def unb64u(s): return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))

def hash_password(pw, n=2**15, r=8, p=1):
    salt = os.urandom(16)
    dk = hashlib.scrypt(pw.encode(), salt=salt, n=n, r=r, p=p, maxmem=2**26, dklen=32)
    return f"scrypt${n}${r}${p}${b64u(salt)}${b64u(dk)}"

def check_password(pw, stored):
    try:
        _, n, r, p, salt, dk = stored.split("$")
        got = hashlib.scrypt(pw.encode(), salt=unb64u(salt), n=int(n), r=int(r), p=int(p), maxmem=2**26, dklen=32)
        return hmac.compare_digest(got, unb64u(dk))
    except Exception:
        return False

class Config:
    def __init__(self, path):
        with open(path, encoding="utf-8") as f:
            c = json.load(f)
        self.secret = unb64u(c["session_secret"])
        if len(self.secret) < 32: raise SystemExit("session_secret zu kurz (mind. 32 Byte)")
        # Konten: E-Mail -> {"hash": "scrypt$…", "features": [...]} (oder nur der Hash)
        self.default_features = list(c.get("default_features", ["member"]))
        self.users = {k.lower(): (v if isinstance(v, dict) else {"hash": v}) for k, v in c.get("users", {}).items()}
        # OIDC-Konten: E-Mail -> Funktionsliste (Liste statt Objekt = Standardfunktionen)
        ae = c.get("allowed_emails", {})
        self.allowed_emails = {e.lower(): self.default_features for e in ae} if isinstance(ae, list) else {k.lower(): v for k, v in ae.items()}
        self.public_url = c.get("public_url", "https://lh2gpx.devroeber.de").rstrip("/")
        self.providers = {k: v for k, v in c.get("providers", {}).items() if v.get("enabled")}
        self.bind = c.get("bind", "127.0.0.1")
        self.port = int(c.get("port", 8622))

# ---------- Sitzungen ----------
def sign(cfg, payload):
    body = b64u(json.dumps(payload, separators=(",", ":")).encode())
    mac = b64u(hmac.new(cfg.secret, body.encode(), hashlib.sha256).digest())
    return body + "." + mac

def verify(cfg, token):
    try:
        body, mac = token.split(".")
        if not hmac.compare_digest(mac, b64u(hmac.new(cfg.secret, body.encode(), hashlib.sha256).digest())): return None
        data = json.loads(unb64u(body))
        return data if data.get("exp", 0) > time.time() else None
    except Exception:
        return None

# ---------- Fehlversuche ----------
class Throttle:
    def __init__(self): self.lock, self.hits = threading.Lock(), {}
    def blocked(self, key):
        with self.lock:
            n, until = self.hits.get(key, (0, 0))
            return until > time.time()
    def fail(self, key):
        with self.lock:
            n, _ = self.hits.get(key, (0, 0)); n += 1
            wait = 0 if n < 5 else min(900, 2 ** (n - 4) * 15)
            self.hits[key] = (n, time.time() + wait)
    def ok(self, key):
        with self.lock: self.hits.pop(key, None)

# ---------- OIDC ----------
DISCOVERY = {"google": "https://accounts.google.com/.well-known/openid-configuration"}
APPLE = {"authorization_endpoint": "https://appleid.apple.com/auth/authorize", "token_endpoint": "https://appleid.apple.com/auth/token", "issuer": "https://appleid.apple.com"}
_meta = {}

def provider_meta(name, p):
    if name == "apple": return APPLE
    url = p.get("discovery") or DISCOVERY.get(name)
    if name not in _meta:
        with urllib.request.urlopen(url, timeout=10) as r: _meta[name] = json.load(r)
    return _meta[name]

def apple_client_secret(p):
    """ES256-JWT für Apple; benötigt das Paket „cryptography“."""
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
    key = serialization.load_pem_private_key(open(p["private_key_file"], "rb").read(), None)
    now = int(time.time())
    head = b64u(json.dumps({"alg": "ES256", "kid": p["key_id"]}).encode())
    body = b64u(json.dumps({"iss": p["team_id"], "iat": now, "exp": now + 3000, "aud": "https://appleid.apple.com", "sub": p["client_id"]}).encode())
    der = key.sign(f"{head}.{body}".encode(), ec.ECDSA(hashes.SHA256()))
    r, s = decode_dss_signature(der)
    return f"{head}.{body}.{b64u(r.to_bytes(32, 'big') + s.to_bytes(32, 'big'))}"

def safe_next(n):
    n = n or "/"
    return n if n.startswith("/") and not n.startswith("//") and "\\" not in n else "/"

class Handler(http.server.BaseHTTPRequestHandler):
    server_version = "lh2gpx-auth"
    def log_message(self, fmt, *a): sys.stderr.write("%s %s\n" % (self.client_ip(), fmt % a))
    def client_ip(self): return (self.headers.get("X-Forwarded-For") or self.client_address[0]).split(",")[0].strip()
    def cookies(self):
        out = {}
        for part in (self.headers.get("Cookie") or "").split(";"):
            if "=" in part: k, v = part.strip().split("=", 1); out[k] = v
        return out
    def session(self): return verify(self.server.cfg, self.cookies().get(COOKIE, ""))
    def send(self, code, body=b"", ctype="application/json", headers=()):
        if isinstance(body, (dict, list)): body = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype); self.send_header("Cache-Control", "no-store")
        for k, v in headers: self.send_header(k, v)
        self.send_header("Content-Length", str(len(body))); self.end_headers()
        if self.command != "HEAD": self.wfile.write(body)
    def set_session(self, who, how, features):
        cfg = self.server.cfg
        tok = sign(cfg, {"sub": who, "via": how, "f": sorted(set(features)), "iat": int(time.time()), "exp": int(time.time()) + MAX_AGE, "n": secrets.token_hex(6)})
        return ("Set-Cookie", f"{COOKIE}={tok}; Path=/; Max-Age={MAX_AGE}; HttpOnly; Secure; SameSite=Lax")
    def body(self):
        n = min(int(self.headers.get("Content-Length") or 0), 16384)
        raw = self.rfile.read(n).decode("utf-8", "replace")
        if "json" in (self.headers.get("Content-Type") or ""): return json.loads(raw or "{}")
        return {k: v[0] for k, v in urllib.parse.parse_qs(raw).items()}
    def same_origin(self):
        o = self.headers.get("Origin")
        return o is None or o == self.server.cfg.public_url

    # forward_auth von Caddy: GET/HEAD mit X-Forwarded-Uri
    def do_GET(self):
        u = urllib.parse.urlparse(self.path); q = dict(urllib.parse.parse_qsl(u.query))
        if u.path == "/auth/check":
            s = self.session()
            need = urllib.parse.parse_qs(u.query).get("feature", [None])[0]
            if s and (not need or need in s.get("f", [])): return self.send(204, headers=[("X-LH2GPX-User", s["sub"]), ("X-LH2GPX-Features", ",".join(s.get("f", [])))])
            if s: return self.send(403, {"error": "Funktion nicht freigeschaltet"})
            orig = self.headers.get("X-Forwarded-Uri", "/")
            if self.headers.get("X-Forwarded-Method", "GET") == "GET" and "text/html" in (self.headers.get("Accept") or ""):
                return self.send(302, b"", "text/plain", [("Location", "/login.html?next=" + urllib.parse.quote(safe_next(orig)))])
            return self.send(401, {"error": "Anmeldung erforderlich"})
        if u.path == "/auth/me":
            s = self.session()
            return self.send(200, {"user": s["sub"], "via": s["via"], "features": s.get("f", [])}) if s else self.send(401, {"error": "Nicht angemeldet"})
        if u.path == "/auth/providers":
            return self.send(200, {"password": bool(self.server.cfg.users), "providers": sorted(self.server.cfg.providers), "signed_in": bool(self.session())})
        if u.path.startswith("/auth/oidc/") and u.path.endswith("/start"):
            return self.oidc_start(u.path.split("/")[3], safe_next(q.get("next")))
        if u.path.startswith("/auth/oidc/") and u.path.endswith("/callback"):
            return self.oidc_callback(u.path.split("/")[3], q)
        return self.send(404, {"error": "Unbekannt"})
    do_HEAD = do_GET

    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        if not self.same_origin() and not u.path.endswith("/callback"): return self.send(403, {"error": "Ursprung abgelehnt"})
        if u.path == "/auth/login": return self.password_login()
        if u.path == "/auth/logout":
            return self.send(200, {"ok": True}, headers=[("Set-Cookie", f"{COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax")])
        if u.path.startswith("/auth/oidc/") and u.path.endswith("/callback"):  # Apple: form_post
            return self.oidc_callback(u.path.split("/")[3], self.body())
        return self.send(404, {"error": "Unbekannt"})

    def password_login(self):
        cfg, ip = self.server.cfg, self.client_ip()
        if self.server.throttle.blocked(ip): return self.send(429, {"error": "Zu viele Versuche. Bitte kurz warten."})
        try: data = self.body()
        except Exception: return self.send(400, {"error": "Ungültige Anfrage"})
        user, pw = str(data.get("user", "")).strip().lower(), str(data.get("password", ""))
        acct = cfg.users.get(user); stored = acct and acct.get("hash")
        ok = check_password(pw, stored) if stored else (check_password(pw, hash_password("x", n=2**14)) and False)
        if not ok:
            self.server.throttle.fail(ip); time.sleep(.4)
            return self.send(401, {"error": "E-Mail oder Passwort falsch."})
        self.server.throttle.ok(ip)
        return self.send(200, {"ok": True, "next": safe_next(data.get("next"))}, headers=[self.set_session(user, "password", acct.get("features", cfg.default_features))])

    def oidc_start(self, name, nxt):
        p = self.server.cfg.providers.get(name)
        if not p: return self.send(404, {"error": "Anbieter nicht eingerichtet"})
        meta = provider_meta(name, p)
        state, nonce, verifier = secrets.token_urlsafe(24), secrets.token_urlsafe(24), secrets.token_urlsafe(48)
        challenge = b64u(hashlib.sha256(verifier.encode()).digest())
        params = {"client_id": p["client_id"], "response_type": "code", "redirect_uri": self.redirect_uri(name), "scope": "openid email" + (" name" if name == "apple" else ""), "state": state, "nonce": nonce}
        if name == "apple": params["response_mode"] = "form_post"
        else: params.update(code_challenge=challenge, code_challenge_method="S256")
        flow = sign(self.server.cfg, {"p": name, "s": state, "nn": nonce, "v": verifier, "next": nxt, "exp": int(time.time()) + 600})
        # Apple liefert per POST von appleid.apple.com zurück: Cookie braucht SameSite=None.
        cookie = f"{FLOW}={flow}; Path=/auth/oidc/; Max-Age=600; HttpOnly; Secure; SameSite=None"
        return self.send(302, b"", "text/plain", [("Location", meta["authorization_endpoint"] + "?" + urllib.parse.urlencode(params)), ("Set-Cookie", cookie)])

    def redirect_uri(self, name): return f"{self.server.cfg.public_url}/auth/oidc/{name}/callback"

    def oidc_callback(self, name, q):
        cfg, p = self.server.cfg, self.server.cfg.providers.get(name)
        flow = verify(cfg, self.cookies().get(FLOW, ""))
        fail = lambda why: self.send(302, b"", "text/plain", [("Location", "/login.html?error=" + urllib.parse.quote(why))])
        if not p or not flow or flow.get("p") != name or not hmac.compare_digest(str(q.get("state", "")), flow["s"]): return fail("Anmeldung abgelaufen. Bitte erneut versuchen.")
        if q.get("error") or not q.get("code"): return fail("Anmeldung abgebrochen.")
        meta = provider_meta(name, p)
        form = {"grant_type": "authorization_code", "code": q["code"], "redirect_uri": self.redirect_uri(name), "client_id": p["client_id"]}
        try:
            form["client_secret"] = apple_client_secret(p) if name == "apple" else p["client_secret"]
            if name != "apple": form["code_verifier"] = flow["v"]
            req = urllib.request.Request(meta["token_endpoint"], urllib.parse.urlencode(form).encode(), {"Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=10) as r: tok = json.load(r)
            # ID-Token kommt direkt per TLS vom Token-Endpunkt (OIDC Core 3.1.3.7): Claims prüfen.
            claims = json.loads(unb64u(tok["id_token"].split(".")[1]))
        except Exception as e:
            self.log_message("oidc %s: %s", name, e); return fail("Anbieter nicht erreichbar.")
        aud = claims.get("aud"); aud = aud if isinstance(aud, list) else [aud]
        email = str(claims.get("email", "")).lower()
        if claims.get("iss") not in (meta.get("issuer"), meta.get("issuer", "").replace("https://", "")) or p["client_id"] not in aud or claims.get("exp", 0) < time.time() or claims.get("nonce") != flow["nn"]:
            return fail("Antwort des Anbieters ungültig.")
        if str(claims.get("email_verified", "true")).lower() != "true" or email not in cfg.allowed_emails:
            return fail("Dieses Konto ist nicht freigeschaltet.")
        return self.send(302, b"", "text/plain", [("Location", safe_next(flow.get("next"))), self.set_session(email, name, cfg.allowed_emails[email]), ("Set-Cookie", f"{FLOW}=; Path=/auth/oidc/; Max-Age=0; HttpOnly; Secure; SameSite=None")])

def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else "serve"
    if cmd == "hash":
        a, b = getpass.getpass("Passwort: "), getpass.getpass("Wiederholen: ")
        if a != b or len(a) < 10: raise SystemExit("Passwörter verschieden oder kürzer als 10 Zeichen.")
        print(hash_password(a)); return
    if cmd == "secret": print(b64u(os.urandom(48))); return
    if cmd == "adduser":
        # python3 lh2gpx_auth.py adduser name@example.com [funktion …]  → fragt Passwort ab, schreibt Konfiguration
        if len(sys.argv) < 3 or "@" not in sys.argv[2]: raise SystemExit("Aufruf: adduser E-Mail [Funktion …]")
        path = os.environ.get("LH2GPX_AUTH_CONFIG", os.path.expanduser("~/.config/lh2gpx-auth/config.json"))
        with open(path, encoding="utf-8") as f: c = json.load(f)
        a, b = getpass.getpass("Passwort: "), getpass.getpass("Wiederholen: ")
        if a != b or len(a) < 10: raise SystemExit("Passwörter verschieden oder kürzer als 10 Zeichen.")
        feats = sys.argv[3:] or c.get("default_features", ["member"])
        c.setdefault("users", {})[sys.argv[2].lower()] = {"hash": hash_password(a), "features": feats}
        tmp = path + ".tmp"
        with open(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f: json.dump(c, f, indent=2)
        os.replace(tmp, path)
        print(f"Konto {sys.argv[2].lower()} gespeichert ({', '.join(feats)}). Dienst neu starten: systemctl --user restart lh2gpx-auth"); return
    cfg = Config(os.environ.get("LH2GPX_AUTH_CONFIG", os.path.expanduser("~/.config/lh2gpx-auth/config.json")))
    srv = http.server.ThreadingHTTPServer((cfg.bind, cfg.port), Handler)
    srv.cfg, srv.throttle = cfg, Throttle()
    print(f"lh2gpx-auth auf {cfg.bind}:{cfg.port} · Anbieter: password={bool(cfg.users)} {sorted(cfg.providers)}", flush=True)
    srv.serve_forever()

if __name__ == "__main__":
    main()
