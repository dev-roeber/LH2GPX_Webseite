#!/bin/bash
# LH2GPX: eigene Fehlerseite (dist/404.html) statt einer leeren Antwort. API, Anmeldung und Kartenkacheln bleiben unverändert.
# Backup, Validierung, Rollback.
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
umask 077
file=/etc/devroeber-caddy/Caddyfile
caddy=/usr/local/libexec/devroeber-caddy/caddy
unit=caddy-devroeber-public.service
base=https://lh2gpx.devroeber.de
[[ $EUID -eq 0 ]]
site=/var/www/lh2gpx/current
[[ -f $site/404.html ]] || { echo "404.html ist noch nicht veröffentlicht"; exit 1; }
if grep -q 'rewrite \* /404.html' "$file"; then echo "Fehlerseite schon aktiv"; exit 0; fi
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
cat > "$tmp/block" <<'BLOCK'
    handle_errors 404 {
        @page not path /api/* /auth/* /geo/*
        handle @page {
            root * /var/www/lh2gpx/current
            rewrite * /404.html
            file_server
        }
    }
BLOCK
# Nur in den Block der HTTPS-Seite, direkt vor dessen schließende Klammer.
awk -v f="$tmp/block" '/^https:\/\/lh2gpx\.devroeber\.de \{$/{in_site=1} in_site&&/^\}$/{while((getline l<f)>0)print l; in_site=0} {print}' "$file" > "$tmp/Caddyfile"
[[ $(grep -c 'rewrite \* /404.html' "$tmp/Caddyfile") == 1 ]]
"$caddy" validate --config "$tmp/Caddyfile" --adapter caddyfile
backup="$file.before-404.$(date -u +%Y%m%dT%H%M%SZ)"
cp -a "$file" "$backup"; chown --reference="$file" "$tmp/Caddyfile"; chmod --reference="$file" "$tmp/Caddyfile"
echo "Backup $backup"
rollback(){ trap - ERR INT TERM; cp -a "$backup" "$tmp/restore"; mv -fT "$tmp/restore" "$file"; systemctl restart "$unit"; echo "Rollback $backup" >&2; exit 1; }
set -E; trap rollback ERR INT TERM
mv -fT "$tmp/Caddyfile" "$file"
systemctl restart "$unit"
code(){ curl --noproxy '*' -sS --max-time 20 --retry 5 --retry-all-errors -o /dev/null -w '%{http_code}' "$@"; }
start=$(code "$base/")
echo "Startseite: $start (erwartet 200)"; [[ $start == 200 ]]
miss=$(code "$base/gibt-es-nicht"); text=$(curl --noproxy '*' -sS --max-time 20 "$base/gibt-es-nicht")
echo "Unbekannte Seite: $miss (erwartet 404)"; [[ $miss == 404 && $text == *"Hier endet der Weg"* ]]
health=$(code "$base/auth/providers")
echo "Anmeldung: $health (erwartet 200)"; [[ $health == 200 ]]
trap - ERR INT TERM
echo 'Fehlerseite OK.'
