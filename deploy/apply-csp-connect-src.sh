#!/usr/bin/env bash
# Erweitert die CSP von https://lh2gpx.devroeber.de um connect-src fuer die Kartenkachel-Server.
# MapLibre laedt Kacheln per fetch(); img-src allein reicht dafuer nicht.
# MUSS von Sebastian mit root ausgefuehrt werden:  sudo bash deploy/apply-csp-connect-src.sh
# Ablauf: Backup -> idempotente Aenderung -> caddy validate -> Neustart -> Smoke -> bei Fehler automatisch zurueck.
set -euo pipefail
CF=/etc/devroeber-caddy/Caddyfile
CADDY=/usr/local/libexec/devroeber-caddy/caddy
UNIT=caddy-devroeber-public.service
INFRA=/home/sebastian/services/.ai-toolbox-sync/devroeber_ai_toolbox/config/caddy/Caddyfile.devroeber-public
OLD="connect-src 'self' https://api.open-meteo.com https://archive-api.open-meteo.com;"
NEW="connect-src 'self' data: https://api.open-meteo.com https://archive-api.open-meteo.com https://tile.openstreetmap.org https://tiles.maps.eox.at https://tile.opentopomap.org;"
CHECK="connect-src[^;]*https://tile.opentopomap.org"
[ "$(id -u)" -eq 0 ] || { echo "Bitte mit root/sudo ausfuehren." >&2; exit 1; }
if grep -qE "$CHECK" "$CF"; then echo "Schon erweitert - nichts zu tun."; exit 0; fi
TS=$(date +%Y%m%d-%H%M%S); BAK="$CF.before-lh2gpx-csp-$TS"
cp -a "$CF" "$BAK"; echo "Backup: $BAK"
TMP=$(mktemp); cp -a "$CF" "$TMP"
sed -i "/img-src[^;]*tile[.]opentopomap[.]org/ s#$OLD#$NEW#" "$TMP"
[ "$(grep -cE "$CHECK" "$TMP")" = 1 ] || { echo "CSP-Zeile nicht eindeutig gefunden - Abbruch (nichts geaendert)." >&2; rm -f "$TMP"; exit 1; }
"$CADDY" validate --config "$TMP" --adapter caddyfile >/dev/null 2>&1 || { echo "caddy validate fehlgeschlagen - Abbruch (nichts geaendert)." >&2; rm -f "$TMP"; exit 1; }
cat "$TMP" > "$CF"; rm -f "$TMP"
systemctl restart "$UNIT"; sleep 2
ok=1
csp=$(curl -sI --resolve lh2gpx.devroeber.de:443:88.99.160.117 https://lh2gpx.devroeber.de/ | grep -i '^content-security-policy' || true)
echo "$csp" | grep -qE "$CHECK" || ok=0
for u in https://lh2gpx.devroeber.de/ https://lh2gpx.devroeber.de/web.js; do
  code=$(curl -s -o /dev/null -w '%{http_code}' --resolve lh2gpx.devroeber.de:443:88.99.160.117 "$u" || echo 000); echo "$u -> $code"; [ "$code" = 200 ] || ok=0
done
code=$(curl -s -o /dev/null -w '%{http_code}' --resolve devroeber.de:443:88.99.160.117 https://devroeber.de/login || echo 000); echo "devroeber.de/login -> $code"; [ "$code" = 200 ] || ok=0
if [ "$ok" -ne 1 ]; then echo "Smoke fehlgeschlagen - stelle Backup wieder her." >&2; cp -a "$BAK" "$CF"; systemctl restart "$UNIT"; exit 1; fi
cat "$CF" > "$INFRA"
echo "Fertig. Neuer SHA-256:"; sha256sum "$CF"
echo "Rollback: cp -a $BAK $CF && systemctl restart $UNIT   (danach auch $INFRA zuruecksetzen)"
