#!/bin/bash
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
umask 077
file=/etc/devroeber-caddy/Caddyfile
caddy=/usr/local/libexec/devroeber-caddy/caddy
unit=caddy-devroeber-public.service
base=https://lh2gpx.devroeber.de
original(){
 echo "27ff0c251ce17a8d3267af0e41abaa4e523a036f4dad3f6048428773b77a6680  $file" | sha256sum --check
}
probe(){
 local host=$1 origin=$base
 check(){
  local want=$1 path=$2 got
  shift 2
  got=$(curl --noproxy '*' -sS --max-time 10 -o /dev/null -w '%{http_code}' -H 'X-Web1: 1' -H "Origin: $origin" -H 'Content-Type: application/json' "$@" "$host/api/v1/$path")
  echo "$path $got"
  [[ $got == "$want" ]]
 }
 check 401 devices
 check 401 devices/pairings -X POST
 check 401 devices/pairings/00000000-0000-0000-0000-000000000000/confirm -X POST
 check 401 devices/1 -X DELETE
 check 422 devices/claim --data '{}'
 check 403 auth/link --data '{"confirm":false}'
 check 401 auth/me
 check 401 live/stream -H 'Accept: text/event-stream'
 check 401 'devices/1/tracking?enabled=false' -X POST
 check 422 live/ingest --data '{}'
 check 404 live/stream
 check 404 devices/pair -X POST
 origin=https://example.invalid check 404 devices/claim --data '{}'
}
original
if [[ ${1:-} == --check ]]; then
 tmp=$(mktemp -d)
else
 [[ $EUID -eq 0 && $# == 0 ]]
 tmp=$(mktemp -d /etc/devroeber-caddy/.tracker.XXXXXXXX)
fi
trap 'rm -rf -- "$tmp"' EXIT
cat > "$tmp/routes" <<'ROUTES'
    @web_space {
        path /api/v1/auth/me
        method GET
        header X-Web1 1
    }
    @web_stream {
        path /api/v1/live/stream
        method GET
        header Accept *text/event-stream*
    }
    @web_device_tracking {
        path_regexp tracking ^/api/v1/devices/[1-3]/tracking$
        method POST
        header Origin https://lh2gpx.devroeber.de
        header X-Web1 1
    }
    @web_ingest {
        path /api/v1/live/ingest
        method POST
        header Origin https://lh2gpx.devroeber.de
        header X-Web1 1
        header Content-Type application/json
    }
    handle @web_space {
        request_body {
            max_size 4KiB
        }
        reverse_proxy 127.0.0.1:18761 {
            header_up -Authorization
            header_down Cache-Control "no-store"
        }
    }
    handle @web_stream {
        request_body {
            max_size 4KiB
        }
        reverse_proxy 127.0.0.1:18761 {
            header_up -Authorization
            header_down Cache-Control "no-store"
            flush_interval -1
        }
    }
    handle @web_device_tracking {
        request_body {
            max_size 4KiB
        }
        reverse_proxy 127.0.0.1:18761 {
            header_up -Authorization
            header_down Cache-Control "no-store"
        }
    }
    handle @web_ingest {
        request_body {
            max_size 64KiB
        }
        reverse_proxy 127.0.0.1:18761 {
            header_up -Cookie
            header_down Cache-Control "no-store"
        }
    }
ROUTES
[[ $(grep -Fc '    @lh2gpx_elevation {' "$file") == 1 ]]
awk -v routes="$tmp/routes" '$0=="    @lh2gpx_elevation {" {while ((getline line < routes)>0) print line; inserted++} {print} END{if(inserted!=1)exit 1}' "$file" > "$tmp/Caddyfile"
"$caddy" adapt --config "$tmp/Caddyfile" --adapter caddyfile > /dev/null
if [[ ${1:-} == --check ]]; then echo "Preflight OK";exit 0;fi
"$caddy" validate --config "$tmp/Caddyfile" --adapter caddyfile
systemctl is-active --quiet "$unit"
original
backup="$file.before-live.$(date -u +%Y%m%dT%H%M%SZ)"
cp -a "$file" "$backup"
chown --reference="$file" "$tmp/Caddyfile"
chmod --reference="$file" "$tmp/Caddyfile"
echo "Backup $backup"
rollback(){
 trap - ERR INT TERM
 cp -a "$backup" "$tmp/restore"
 mv -fT "$tmp/restore" "$file"
 systemctl restart "$unit"
 echo "Rollback $backup" >&2
 exit 1
}
set -E
trap rollback ERR INT TERM
mv -fT "$tmp/Caddyfile" "$file"
systemctl restart "$unit"
curl --noproxy '*' -fsS --max-time 10 --retry 5 --retry-all-errors "$base/" -o /dev/null
probe "$base"
curl --noproxy '*' -fsS --max-time 10 "$base/auth/providers" -o /dev/null
trap - ERR INT TERM
echo 'Live and storage routes OK'
