#!/usr/bin/env bash
# Erlaubt das DWD-Regenradar (WMS maps.dwd.de, DWD Open Data, Quelle: Deutscher Wetterdienst) in der CSP von https://lh2gpx.devroeber.de.
# MUSS von Sebastian mit root ausgefuehrt werden:  sudo bash deploy/apply-csp-dwd.sh
# Ablauf: Backup -> idempotente Aenderung -> caddy validate -> Neustart -> Smoke -> bei Fehler automatisch zurueck.
set -euo pipefail
CF=/etc/devroeber-caddy/Caddyfile
CADDY=/usr/local/libexec/devroeber-caddy/caddy
UNIT=caddy-devroeber-public.service
HOST=https://maps.dwd.de
CHECK="connect-src[^;]*maps[.]dwd[.]de"
[ "$(id -u)" -eq 0 ] || { echo "Bitte mit root/sudo ausfuehren." >&2; exit 1; }
if grep -qE "$CHECK" "$CF"; then echo "Schon erweitert - nichts zu tun."; exit 0; fi
TS=$(date +%Y%m%d-%H%M%S); BAK="$CF.before-lh2gpx-dwd-$TS"
cp -a "$CF" "$BAK"; echo "Backup: $BAK"
TMP=$(mktemp); cp -a "$CF" "$TMP"
sed -i "/img-src[^;]*tiles[.]openfreemap[.]org/ { s#img-src 'self'#img-src 'self' $HOST#; s#connect-src 'self'#connect-src 'self' $HOST# }" "$TMP"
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
if [ "$ok" -ne 1 ]; then echo "Smoke fehlgeschlagen - stelle Backup wieder her." >&2; cp -a "$BAK" "$CF"; systemctl restart "$UNIT"; exit 1; fi
echo "Fertig."; echo "Rollback: cp -a $BAK $CF && systemctl restart $UNIT"
