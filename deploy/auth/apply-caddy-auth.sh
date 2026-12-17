#!/usr/bin/env bash
# Leitet /auth/* von https://lh2gpx.devroeber.de an den Anmeldedienst (127.0.0.1:8622).
# Die App selbst bleibt öffentlich. MUSS von Sebastian mit root ausgeführt werden:
#   sudo bash deploy/auth/apply-caddy-auth.sh
# Ablauf: Backup -> idempotente Änderung nur im lh2gpx-Block -> caddy validate -> Neustart -> Smoke -> bei Fehler zurück.
set -euo pipefail
CF=/etc/devroeber-caddy/Caddyfile
CADDY=/usr/local/libexec/devroeber-caddy/caddy
UNIT=caddy-devroeber-public.service
[ "$(id -u)" -eq 0 ] || { echo "Bitte mit root/sudo ausfuehren." >&2; exit 1; }
if grep -q 'reverse_proxy @auth 127.0.0.1:8622' "$CF"; then echo "Schon eingerichtet - nichts zu tun."; exit 0; fi
curl -sf -o /dev/null http://127.0.0.1:8622/auth/providers || { echo "Anmeldedienst laeuft nicht auf 127.0.0.1:8622 - zuerst starten." >&2; exit 1; }
TS=$(date +%Y%m%d-%H%M%S); BAK="$CF.before-lh2gpx-auth-$TS"
cp -a "$CF" "$BAK"; echo "Backup: $BAK"
TMP=$(mktemp); cp -a "$CF" "$TMP"
python3 - "$TMP" <<'PY'
import sys,re
p=sys.argv[1];s=open(p).read()
i=s.index('https://lh2gpx.devroeber.de {');j=s.index('    file_server',i)
assert s.count('https://lh2gpx.devroeber.de {')==1
add='    @auth path /auth/*\n    reverse_proxy @auth 127.0.0.1:8622 {\n        header_up X-Forwarded-Proto https\n    }\n'
open(p,'w').write(s[:j]+add+s[j:])
PY
"$CADDY" validate --config "$TMP" --adapter caddyfile >/dev/null 2>&1 || { echo "caddy validate fehlgeschlagen - Abbruch (nichts geaendert)." >&2; rm -f "$TMP"; exit 1; }
cat "$TMP" > "$CF"; rm -f "$TMP"
systemctl restart "$UNIT"; sleep 2
ok=1
for u in https://lh2gpx.devroeber.de/ https://lh2gpx.devroeber.de/web.js https://lh2gpx.devroeber.de/auth/providers; do
  code=$(curl -s -o /dev/null -w '%{http_code}' --resolve lh2gpx.devroeber.de:443:88.99.160.117 "$u" || echo 000); echo "$u -> $code"; [ "$code" = 200 ] || ok=0
done
code=$(curl -s -o /dev/null -w '%{http_code}' --resolve devroeber.de:443:88.99.160.117 https://devroeber.de/login || echo 000); echo "devroeber.de/login -> $code"; [ "$code" = 200 ] || ok=0
if [ "$ok" -ne 1 ]; then echo "Smoke fehlgeschlagen - stelle Backup wieder her." >&2; cp -a "$BAK" "$CF"; systemctl restart "$UNIT"; exit 1; fi
echo "Fertig."
