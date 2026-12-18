#!/usr/bin/env bash
# Gibt den iOS-App-Sync in Caddy frei: /api/v1/sync/* (nur mit Geraete-Token) und den
# Website-Schalter POST /api/v1/devices/N/sync.
# MUSS von Sebastian mit root ausgefuehrt werden:  sudo bash deploy/enable-sync.sh
# Ablauf: Backup -> idempotente Aenderung -> caddy validate -> Neustart -> Smoke -> bei Fehler automatisch zurueck.
set -euo pipefail
CF=/etc/devroeber-caddy/Caddyfile
CADDY=/usr/local/libexec/devroeber-caddy/caddy
UNIT=caddy-devroeber-public.service
REPO=$(cd "$(dirname "$0")/.." && pwd)
[ "$(id -u)" -eq 0 ] || { echo "Bitte mit root/sudo ausfuehren." >&2; exit 1; }
if grep -qF "@app_sync" "$CF"; then echo "Schon freigegeben - nichts zu tun."; exit 0; fi
OLD='path_regexp tracking ^/api/v1/devices/[1-3]/tracking$'
[ "$(grep -cF "$OLD" "$CF")" = 1 ] || { echo "tracking-Zeile nicht eindeutig gefunden - Abbruch (nichts geaendert)." >&2; exit 1; }
[ "$(grep -cF "    handle @web_ingest {" "$CF")" = 1 ] || { echo "web_ingest-Block nicht eindeutig - Abbruch (nichts geaendert)." >&2; exit 1; }
TS=$(date +%Y%m%d-%H%M%S); BAK="$CF.before-lh2gpx-sync-$TS"
cp -a "$CF" "$BAK"; echo "Backup: $BAK"
TMP=$(mktemp); cp -a "$CF" "$TMP"
python3 - "$TMP" "$REPO/deploy/subdomain.caddy" "$OLD" <<'PY'
import sys
p,ref,old=sys.argv[1:]
s=open(p).read(); r=open(ref).read()
block=r[r.index("    # iOS app sync"):r.index("    handle @web_ingest {")]
s=s.replace(old,old.replace("tracking$","(tracking|sync)$"),1)
s=s.replace("    handle @web_ingest {",block+"    handle @web_ingest {",1)
open(p,"w").write(s)
PY
"$CADDY" validate --config "$TMP" --adapter caddyfile >/dev/null 2>&1 || { echo "caddy validate fehlgeschlagen - Abbruch (nichts geaendert)." >&2; rm -f "$TMP"; exit 1; }
cat "$TMP" > "$CF"; rm -f "$TMP"
systemctl restart "$UNIT"; sleep 2
ok=1
code=$(curl -s -o /dev/null -w '%{http_code}' -H 'X-Web1: 1' -H 'Origin: https://lh2gpx.devroeber.de' -H 'Authorization: Bearer x' --resolve lh2gpx.devroeber.de:443:88.99.160.117 https://lh2gpx.devroeber.de/api/v1/sync/changes || echo 000)
echo "/api/v1/sync/changes mit falschem Token -> $code (erwartet 401)"; [ "$code" = 401 ] || ok=0
code=$(curl -s -o /dev/null -w '%{http_code}' --resolve lh2gpx.devroeber.de:443:88.99.160.117 https://lh2gpx.devroeber.de/ || echo 000)
echo "/ -> $code"; [ "$code" = 200 ] || ok=0
if [ "$ok" -ne 1 ]; then echo "Smoke fehlgeschlagen - stelle Backup wieder her." >&2; cp -a "$BAK" "$CF"; systemctl restart "$UNIT"; exit 1; fi
echo "Fertig."; echo "Rollback: cp -a $BAK $CF && systemctl restart $UNIT"
