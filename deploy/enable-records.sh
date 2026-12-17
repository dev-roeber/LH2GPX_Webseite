#!/usr/bin/env bash
# Gibt die Webkonto-Lese-API (GET /api/v1/records, /records/JAHR, /tracks/ID/points) in Caddy frei.
# MUSS von Sebastian mit root ausgefuehrt werden:  sudo bash deploy/enable-records.sh
# Ablauf: Backup -> idempotente Aenderung -> caddy validate -> Neustart -> Smoke -> bei Fehler automatisch zurueck.
set -euo pipefail
CF=/etc/devroeber-caddy/Caddyfile
CADDY=/usr/local/libexec/devroeber-caddy/caddy
UNIT=caddy-devroeber-public.service
UUID='[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}'
OLD="imports/$UUID/status)\$"
NEW="imports/$UUID/status|records|records/[0-9]{1,4}|tracks/$UUID/points)\$"
[ "$(id -u)" -eq 0 ] || { echo "Bitte mit root/sudo ausfuehren." >&2; exit 1; }
if grep -qF "|records|" "$CF"; then echo "Schon freigegeben - nichts zu tun."; exit 0; fi
[ "$(grep -cF "$OLD" "$CF")" = 1 ] || { echo "imp_read-Zeile nicht eindeutig gefunden - Abbruch (nichts geaendert)." >&2; exit 1; }
TS=$(date +%Y%m%d-%H%M%S); BAK="$CF.before-lh2gpx-records-$TS"
cp -a "$CF" "$BAK"; echo "Backup: $BAK"
TMP=$(mktemp); cp -a "$CF" "$TMP"
python3 - "$TMP" "$OLD" "$NEW" <<'PY'
import sys
p,o,n=sys.argv[1:];s=open(p).read();open(p,'w').write(s.replace(o,n,1))
PY
"$CADDY" validate --config "$TMP" --adapter caddyfile >/dev/null 2>&1 || { echo "caddy validate fehlgeschlagen - Abbruch (nichts geaendert)." >&2; rm -f "$TMP"; exit 1; }
cat "$TMP" > "$CF"; rm -f "$TMP"
systemctl restart "$UNIT"; sleep 2
ok=1
code=$(curl -s -o /dev/null -w '%{http_code}' -H 'X-Web1: 1' --resolve lh2gpx.devroeber.de:443:88.99.160.117 https://lh2gpx.devroeber.de/api/v1/records || echo 000)
echo "/api/v1/records ohne Sitzung -> $code (erwartet 401)"; [ "$code" = 401 ] || ok=0
code=$(curl -s -o /dev/null -w '%{http_code}' --resolve lh2gpx.devroeber.de:443:88.99.160.117 https://lh2gpx.devroeber.de/ || echo 000)
echo "/ -> $code"; [ "$code" = 200 ] || ok=0
if [ "$ok" -ne 1 ]; then echo "Smoke fehlgeschlagen - stelle Backup wieder her." >&2; cp -a "$BAK" "$CF"; systemctl restart "$UNIT"; exit 1; fi
echo "Fertig."; echo "Rollback: cp -a $BAK $CF && systemctl restart $UNIT"
