#!/usr/bin/env bash
# Liefert das amtliche Gelaende und die amtlichen Gebaeude (tools/ni_geo.py) unter https://lh2gpx.devroeber.de/geo/ aus.
# MUSS von Sebastian mit root ausgefuehrt werden:  sudo bash deploy/enable-geo.sh
# Ablauf: Backup -> idempotente Aenderung -> caddy validate -> Neustart -> Smoke -> bei Fehler automatisch zurueck.
set -euo pipefail
CF=/etc/devroeber-caddy/Caddyfile
CADDY=/usr/local/libexec/devroeber-caddy/caddy
UNIT=caddy-devroeber-public.service
GEO=/var/www/lh2gpx/geo
[ "$(id -u)" -eq 0 ] || { echo "Bitte mit root/sudo ausfuehren." >&2; exit 1; }
[ -s "$GEO/index.json" ] || { echo "$GEO/index.json fehlt - erst die Daten erzeugen." >&2; exit 1; }
if grep -q "root \* $GEO" "$CF"; then echo "Schon eingerichtet - nichts zu tun."; exit 0; fi
TS=$(date +%Y%m%d-%H%M%S); BAK="$CF.before-lh2gpx-geo-$TS"
cp -a "$CF" "$BAK"; echo "Backup: $BAK"
TMP=$(mktemp); cp -a "$CF" "$TMP"
# Nur im Block von lh2gpx.devroeber.de, direkt vor @static_assets.
awk -v geo="$GEO" '
 /^https:\/\/lh2gpx\.devroeber\.de \{/ {inside=1}
 inside && !done && /^    @static_assets \{/ {
  print "    handle_path /geo/* {"; print "        root * " geo; print "        header Cache-Control \"public, max-age=86400\""; print "        file_server"; print "    }"; done=1 }
 /^}/ {inside=0}
 {print}' "$CF" > "$TMP"
[ "$(grep -c "root \* $GEO" "$TMP")" = 1 ] || { echo "Stelle nicht eindeutig gefunden - Abbruch (nichts geaendert)." >&2; rm -f "$TMP"; exit 1; }
"$CADDY" validate --config "$TMP" --adapter caddyfile >/dev/null 2>&1 || { echo "caddy validate fehlgeschlagen - Abbruch (nichts geaendert)." >&2; rm -f "$TMP"; exit 1; }
cat "$TMP" > "$CF"; rm -f "$TMP"
systemctl restart "$UNIT"; sleep 2
ok=1
curl -s --resolve lh2gpx.devroeber.de:443:88.99.160.117 https://lh2gpx.devroeber.de/geo/index.json | cmp -s - "$GEO/index.json" || ok=0
for u in https://lh2gpx.devroeber.de/ https://lh2gpx.devroeber.de/web.js; do
  code=$(curl -s -o /dev/null -w '%{http_code}' --resolve lh2gpx.devroeber.de:443:88.99.160.117 "$u" || echo 000); echo "$u -> $code"; [ "$code" = 200 ] || ok=0
done
if [ "$ok" -ne 1 ]; then echo "Smoke fehlgeschlagen - stelle Backup wieder her." >&2; cp -a "$BAK" "$CF"; systemctl restart "$UNIT"; exit 1; fi
echo "Fertig."; echo "Rollback: cp -a $BAK $CF && systemctl restart $UNIT"
