#!/usr/bin/env bash
# Aktualisiert die Caddy-Routen fuer den vollstaendigen Web<->iOS-Sync:
# - @app_sync akzeptiert Gross-/Kleinbuchstaben-UUIDs ([0-9a-fA-F])
# - @web_ingest akzeptiert Content-Type application/json* (inkl. charset)
# - @web_privacy_read / @web_privacy_write fuer /api/v1/privacy und /api/v1/settings
# MUSS von Sebastian mit root ausgefuehrt werden:  sudo bash deploy/enable-sync-v2.sh
# Ablauf: Backup -> idempotente Aenderung -> caddy validate -> Neustart -> Smoke -> Auto-Rollback bei Fehler.
set -euo pipefail
CF=/etc/devroeber-caddy/Caddyfile
CADDY=/usr/local/libexec/devroeber-caddy/caddy
UNIT=caddy-devroeber-public.service
REPO=$(cd "$(dirname "$0")/.." && pwd)
[ "$(id -u)" -eq 0 ] || { echo "Bitte mit root/sudo ausfuehren." >&2; exit 1; }
if grep -qF "@web_privacy_read" "$CF"; then echo "Schon freigegeben - nichts zu tun."; exit 0; fi
TS=$(date +%Y%m%d-%H%M%S); BAK="$CF.before-lh2gpx-sync-v2-$TS"
cp -a "$CF" "$BAK"; echo "Backup: $BAK"
TMP=$(mktemp); cp -a "$CF" "$TMP"
python3 - "$TMP" "$REPO/deploy/subdomain.caddy" <<'PY'
import sys
p, ref = sys.argv[1:]
s = open(p).read()
r = open(ref).read()

old_ingest = "        header Content-Type application/json\n    }\n    handle @web_space"
new_ingest = "        header Content-Type application/json*\n    }\n    handle @web_space"
if old_ingest in s:
    s = s.replace(old_ingest, new_ingest, 1)

old_sync_re = "^/api/v1/sync/(changes|settings|zones|stats/[0-9]{4}|(tracks|photos|zones)/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}|tracks/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/points)$"
new_sync_re = "^/api/v1/sync/(changes|settings|zones|stats/[0-9]{4}|(tracks|photos|zones)/[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}|tracks/[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}/points)$"
assert old_sync_re in s, "Erwartete @app_sync Regex nicht gefunden"
s = s.replace(old_sync_re, new_sync_re, 1)

marker = "    # Web account privacy zones and synced settings"
block = r[r.index(marker):r.index("    handle @web_ingest {")]
assert s.count("    handle @web_ingest {") == 1, "handle @web_ingest nicht eindeutig"
s = s.replace("    handle @web_ingest {", block + "    handle @web_ingest {", 1)
open(p, "w").write(s)
PY
"$CADDY" validate --config "$TMP" --adapter caddyfile >/dev/null 2>&1 || { echo "caddy validate fehlgeschlagen - Abbruch (nichts geaendert)." >&2; rm -f "$TMP"; exit 1; }
cat "$TMP" > "$CF"; rm -f "$TMP"
systemctl restart "$UNIT"; sleep 2
ok=1
for ep in /api/v1/privacy /api/v1/settings; do
 code=$(curl -s -o /dev/null -w '%{http_code}' -H 'X-Web1: 1' --resolve lh2gpx.devroeber.de:443:88.99.160.117 "https://lh2gpx.devroeber.de$ep" || echo 000)
 echo "$ep ohne Sitzung -> $code (erwartet 401)"; [ "$code" = 401 ] || ok=0
done
code=$(curl -s -o /dev/null -w '%{http_code}' -H 'X-Web1: 1' -H 'Origin: https://lh2gpx.devroeber.de' -H 'Authorization: Bearer x' --resolve lh2gpx.devroeber.de:443:88.99.160.117 https://lh2gpx.devroeber.de/api/v1/sync/tracks/12345678-AAAA-BBBB-CCCC-1234567890AB/points || echo 000)
echo "Uppercase-UUID /api/v1/sync/... mit falschem Token -> $code (erwartet 401)"; [ "$code" = 401 ] || ok=0
code=$(curl -s -o /dev/null -w '%{http_code}' --resolve lh2gpx.devroeber.de:443:88.99.160.117 https://lh2gpx.devroeber.de/ || echo 000)
echo "/ -> $code"; [ "$code" = 200 ] || ok=0
if [ "$ok" -ne 1 ]; then echo "Smoke fehlgeschlagen - stelle Backup wieder her." >&2; cp -a "$BAK" "$CF"; systemctl restart "$UNIT"; exit 1; fi
echo "Fertig."; echo "Rollback: cp -a $BAK $CF && systemctl restart $UNIT"
