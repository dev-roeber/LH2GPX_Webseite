#!/bin/bash
# LH2GPX: POST /api/v1/errors (Fehlerberichte aus dem Browser, max 4 KiB) freigeben. Backup, Validierung, Rollback.
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
umask 077
file=/etc/devroeber-caddy/Caddyfile
caddy=/usr/local/libexec/devroeber-caddy/caddy
unit=caddy-devroeber-public.service
base=https://lh2gpx.devroeber.de
[[ $EUID -eq 0 ]]
if grep -q '@error_write' "$file"; then echo "Route schon aktiv"; exit 0; fi
[[ $(grep -c '^    @photo_write {$' "$file") == 1 ]]
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
cat > "$tmp/block" <<'BLOCK'
    @error_write {
        path /api/v1/errors
        method POST
        header Origin https://lh2gpx.devroeber.de
        header X-Web1 1
    }
    handle @error_write {
        request_body {
            max_size 4KiB
        }
        reverse_proxy 127.0.0.1:18761 {
            header_up -Cookie
            header_up -Authorization
            header_down Cache-Control no-store
        }
    }
BLOCK
awk -v f="$tmp/block" '/^    @photo_write \{$/{while((getline l<f)>0)print l} {print}' "$file" > "$tmp/Caddyfile"
"$caddy" validate --config "$tmp/Caddyfile" --adapter caddyfile
backup="$file.before-errors.$(date -u +%Y%m%dT%H%M%SZ)"
cp -a "$file" "$backup"; chown --reference="$file" "$tmp/Caddyfile"; chmod --reference="$file" "$tmp/Caddyfile"
echo "Backup $backup"
rollback(){ trap - ERR INT TERM; cp -a "$backup" "$tmp/restore"; mv -fT "$tmp/restore" "$file"; systemctl restart "$unit"; echo "Rollback $backup" >&2; exit 1; }
set -E; trap rollback ERR INT TERM
mv -fT "$tmp/Caddyfile" "$file"
systemctl restart "$unit"
code=$(curl --noproxy '*' -sS --max-time 20 --retry 5 --retry-all-errors -o /dev/null -w '%{http_code}' -X POST \
 -H 'Origin: https://lh2gpx.devroeber.de' -H 'X-Web1: 1' -H 'Content-Type: application/json' \
 -d '{"message":"enable-errors.sh Test","place":"deploy"}' "$base/api/v1/errors")
echo "Fehlerbericht: $code (erwartet 204 nach Backend-Release, vorher 404)"; [[ $code == 204 || $code == 404 ]]
trap - ERR INT TERM
echo 'Fehler-Route OK'
