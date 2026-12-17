#!/bin/bash
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
umask 077
file=/etc/devroeber-caddy/Caddyfile
caddy=/usr/local/libexec/devroeber-caddy/caddy
unit=caddy-devroeber-public.service
base=https://lh2gpx.devroeber.de
original(){
 echo "26d40dc390ae48e8be7b90f61914fba606c1c97f689aee9c5199a8c2463fc64d  $file" | sha256sum --check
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
    @tracker_read {
        path /api/v1/devices
        method GET
        header X-Web1 1
    }
    @tracker_write {
        path_regexp pairing ^/api/v1/(auth/(challenge|link|logout)|devices/(claim|pairings|pairings/[a-f0-9-]+/confirm))$
        method POST
        header Origin https://lh2gpx.devroeber.de
        header X-Web1 1
    }
    @tracker_revoke {
        path_regexp revoke ^/api/v1/devices/[1-3]$
        method DELETE
        header Origin https://lh2gpx.devroeber.de
        header X-Web1 1
    }
    handle @tracker_read {
        request_body {
            max_size 4KiB
        }
        reverse_proxy 127.0.0.1:18761 {
            header_up -Authorization
            header_down Cache-Control "no-store"
        }
    }
    handle @tracker_write {
        request_body {
            max_size 4KiB
        }
        reverse_proxy 127.0.0.1:18761 {
            header_up -Authorization
            header_down Cache-Control "no-store"
        }
    }
    handle @tracker_revoke {
        request_body {
            max_size 4KiB
        }
        reverse_proxy 127.0.0.1:18761 {
            header_up -Authorization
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
backup="$file.before-tracker.$(date -u +%Y%m%dT%H%M%SZ)"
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
echo 'Tracker routes OK'
