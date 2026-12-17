#!/usr/bin/env bash
# Gibt die Freigabe-API (Links teilen) in Caddy frei:
#   GET /api/v1/public/shares/TOKEN (oeffentlich, ohne Cookies) und GET/POST/DELETE /api/v1/shares (Webkonto).
# MUSS von Sebastian mit root ausgefuehrt werden:  sudo bash deploy/enable-shares.sh
# Ablauf: Backup -> idempotente Aenderung -> caddy validate -> Neustart -> Smoke -> bei Fehler automatisch zurueck.
set -euo pipefail
CF=/etc/devroeber-caddy/Caddyfile
CADDY=/usr/local/libexec/devroeber-caddy/caddy
UNIT=caddy-devroeber-public.service
ANCHOR='    @lh2gpx_elevation {'
[ "$(id -u)" -eq 0 ] || { echo "Bitte mit root/sudo ausfuehren." >&2; exit 1; }
if grep -qF "@share_public" "$CF"; then echo "Schon freigegeben - nichts zu tun."; exit 0; fi
[ "$(grep -cF "$ANCHOR" "$CF")" = 1 ] || { echo "Elevation-Block nicht eindeutig gefunden - Abbruch (nichts geaendert)." >&2; exit 1; }
TS=$(date +%Y%m%d-%H%M%S); BAK="$CF.before-lh2gpx-shares-$TS"
cp -a "$CF" "$BAK"; echo "Backup: $BAK"
TMP=$(mktemp); cp -a "$CF" "$TMP"
python3 - "$TMP" "$ANCHOR" <<'PY'
import sys
p,anchor=sys.argv[1:]
block="""    @share_public {
        path_regexp share_public ^/api/v1/public/shares/[A-Za-z0-9_-]{32}$
        method GET
    }
    handle @share_public {
        request_body {
            max_size 1KiB
        }
        reverse_proxy 127.0.0.1:18761 {
            header_up -Cookie
            header_up -Authorization
            header_down Cache-Control no-store
            header_down X-Robots-Tag noindex
        }
    }
    @share_own {
        path_regexp share_own ^/api/v1/shares(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})?$
        method GET POST DELETE
        header X-Web1 1
    }
    handle @share_own {
        request_body {
            max_size 4KiB
        }
        reverse_proxy 127.0.0.1:18761 {
            header_up -Authorization
            header_down Cache-Control no-store
        }
    }
"""
s=open(p).read();open(p,'w').write(s.replace(anchor,block+anchor,1))
PY
"$CADDY" validate --config "$TMP" --adapter caddyfile >/dev/null 2>&1 || { echo "caddy validate fehlgeschlagen - Abbruch (nichts geaendert)." >&2; rm -f "$TMP"; exit 1; }
cat "$TMP" > "$CF"; rm -f "$TMP"
systemctl restart "$UNIT"; sleep 2
ok=1
R=(--resolve lh2gpx.devroeber.de:443:88.99.160.117)
code=$(curl -s -o /dev/null -w '%{http_code}' "${R[@]}" https://lh2gpx.devroeber.de/api/v1/public/shares/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA || echo 000)
echo "/api/v1/public/shares/unbekannt -> $code (erwartet 404)"; [ "$code" = 404 ] || ok=0
code=$(curl -s -o /dev/null -w '%{http_code}' -H 'X-Web1: 1' "${R[@]}" https://lh2gpx.devroeber.de/api/v1/shares || echo 000)
echo "/api/v1/shares ohne Sitzung -> $code (erwartet 401)"; [ "$code" = 401 ] || ok=0
code=$(curl -s -o /dev/null -w '%{http_code}' "${R[@]}" https://lh2gpx.devroeber.de/ || echo 000)
echo "/ -> $code"; [ "$code" = 200 ] || ok=0
if [ "$ok" -ne 1 ]; then echo "Smoke fehlgeschlagen - stelle Backup wieder her." >&2; cp -a "$BAK" "$CF"; systemctl restart "$UNIT"; exit 1; fi
echo "Fertig."; echo "Rollback: cp -a $BAK $CF && systemctl restart $UNIT"
