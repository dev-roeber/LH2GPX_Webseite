#!/bin/bash
# LH2GPX: Datenverkehr messen. Caddy meldet je Abruf nur Bytes und die Art der Datei an die API (UDP, nur lokal).
# Adresse, Header und Pfad ab der zweiten Ebene entfernt Caddy vorher. Außerdem Route /api/v1/admin/traffic.
# Backup, Validierung, Rollback.
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
umask 077
file=/etc/devroeber-caddy/Caddyfile
caddy=/usr/local/libexec/devroeber-caddy/caddy
unit=caddy-devroeber-public.service
base=https://lh2gpx.devroeber.de
[[ $EUID -eq 0 ]]
if grep -q 'log lh2gpx_traffic' "$file"; then echo "Messung schon aktiv"; exit 0; fi
[[ $(grep -c '^    log_skip /api/v1/\*$' "$file") == 1 ]]
[[ $(grep -cF '|errors(/[0-9a-f]{64})?|audit))$' "$file") == 1 ]]
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
cat > "$tmp/block" <<'BLOCK'
    log lh2gpx_traffic {
        output net udp/127.0.0.1:18763 {
            soft_start
        }
        format filter {
            wrap json
            fields {
                request>uri regexp ^/(api/v1|auth|geo|[^/?]*).*$ /$1
                request>remote_ip delete
                request>remote_port delete
                request>client_ip delete
                request>headers delete
                request>tls delete
                resp_headers delete
                user_id delete
            }
        }
    }
BLOCK
awk -v f="$tmp/block" '/^    log_skip \/api\/v1\/\*$/{while((getline l<f)>0)print l; next} {print}' "$file" |
 sed 's/|errors(\/\[0-9a-f\]{64})?|audit))\$$/|errors(\/[0-9a-f]{64})?|audit|traffic))$/' > "$tmp/Caddyfile"
[[ $(grep -c '|audit|traffic))\$$' "$tmp/Caddyfile") == 1 ]]
"$caddy" validate --config "$tmp/Caddyfile" --adapter caddyfile
backup="$file.before-traffic.$(date -u +%Y%m%dT%H%M%SZ)"
cp -a "$file" "$backup"; chown --reference="$file" "$tmp/Caddyfile"; chmod --reference="$file" "$tmp/Caddyfile"
echo "Backup $backup"
rollback(){ trap - ERR INT TERM; cp -a "$backup" "$tmp/restore"; mv -fT "$tmp/restore" "$file"; systemctl restart "$unit"; echo "Rollback $backup" >&2; exit 1; }
set -E; trap rollback ERR INT TERM
mv -fT "$tmp/Caddyfile" "$file"
systemctl restart "$unit"
code(){ curl --noproxy '*' -sS --max-time 20 --retry 5 --retry-all-errors -o /dev/null -w '%{http_code}' "$@"; }
start=$(code "$base/")
echo "Startseite: $start (erwartet 200)"; [[ $start == 200 ]]
route=$(code -H 'X-Web1: 1' "$base/api/v1/admin/traffic")
echo "Datenverkehr: $route (erwartet 401 nach dem Backend-Release, vorher 404)"; [[ $route == 401 || $route == 404 ]]
trap - ERR INT TERM
echo 'Messung OK. Mit laufendem Backend-Release erscheinen Werte nach wenigen Sekunden im Admin-Cockpit unter „Datenverkehr“.'
