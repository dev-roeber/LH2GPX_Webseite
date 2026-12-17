#!/bin/bash
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
umask 077
file=/etc/devroeber-caddy/Caddyfile
caddy=/usr/local/libexec/devroeber-caddy/caddy
unit=caddy-devroeber-public.service
base=https://lh2gpx.devroeber.de
original(){
 echo "f8fcb03acef3f039494212b8c56a52eddf52aed1b167ec196f5c919410e03791  $file" | sha256sum --check
}
probe(){
 local host=$1 origin=$base
 check(){
  local want=$1 path=$2 got
  shift 2
  got=$(curl --noproxy '*' -sS --max-time 10 -o /dev/null -w '%{http_code}' -H 'X-Web1: 1' -H "Origin: $origin" -H "Content-Type: ${ctype:-application/json}" "$@" "$host/api/v1/$path")
  echo "$path $got"
  [[ $got == "$want" ]]
 }
 local id=00000000-0000-0000-0000-000000000000
 check 204 uploads -X OPTIONS
 check 204 uploads/$id -X OPTIONS
 check 401 uploads -X POST -H 'Tus-Resumable: 1.0.0' -H 'Upload-Length: 42'
 check 401 uploads/$id -I
 ctype=application/offset+octet-stream check 401 uploads/$id -X PATCH -H 'Tus-Resumable: 1.0.0' -H 'Upload-Offset: 0'
 check 401 uploads/$id -X DELETE -H 'Tus-Resumable: 1.0.0'
 check 401 imports/$id/status
 check 401 imports/$id/commit -X POST
 check 401 tracks
 check 401 imports
 check 401 account/export
 check 403 account -X DELETE
 check 403 imports/$id -X DELETE
 origin=https://example.invalid check 404 uploads -X POST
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
 tmp=$(mktemp -d /etc/devroeber-caddy/.imports.XXXXXXXX)
fi
trap 'rm -rf -- "$tmp"' EXIT
cat > "$tmp/routes" <<'ROUTES'
    log_skip /api/v1/*
    @imp_options {
        path_regexp imp_options ^/api/v1/uploads(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})?$
        method OPTIONS
    }
    handle @imp_options {
        request_body {
            max_size 4KiB
        }
        reverse_proxy 127.0.0.1:18761 {
            header_up -Authorization
            header_down Cache-Control no-store
        }
    }
    @imp_create {
        path_regexp imp_create ^/api/v1/(uploads|imports/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/commit)$
        method POST
        header Origin https://lh2gpx.devroeber.de
        header X-Web1 1
    }
    handle @imp_create {
        request_body {
            max_size 4KiB
        }
        reverse_proxy 127.0.0.1:18761 {
            header_up -Authorization
            header_down Cache-Control no-store
        }
    }
    @imp_head {
        path_regexp imp_head ^/api/v1/uploads/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$
        method HEAD
        header X-Web1 1
    }
    handle @imp_head {
        request_body {
            max_size 4KiB
        }
        reverse_proxy 127.0.0.1:18761 {
            header_up -Authorization
            header_down Cache-Control no-store
        }
    }
    @imp_append {
        path_regexp imp_append ^/api/v1/uploads/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$
        method PATCH
        header Origin https://lh2gpx.devroeber.de
        header X-Web1 1
        header Content-Type application/offset+octet-stream
    }
    handle @imp_append {
        request_body {
            max_size 4MiB
        }
        reverse_proxy 127.0.0.1:18761 {
            header_up -Authorization
            header_down Cache-Control no-store
        }
    }
    @imp_delete {
        path_regexp imp_delete ^/api/v1/(uploads/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}|imports/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}|account)$
        method DELETE
        header Origin https://lh2gpx.devroeber.de
        header X-Web1 1
    }
    handle @imp_delete {
        request_body {
            max_size 4KiB
        }
        reverse_proxy 127.0.0.1:18761 {
            header_up -Authorization
            header_down Cache-Control no-store
        }
    }
    @imp_read {
        path_regexp imp_read ^/api/v1/(tracks|imports|imports/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/status)$
        method GET
        header X-Web1 1
    }
    handle @imp_read {
        request_body {
            max_size 4KiB
        }
        reverse_proxy 127.0.0.1:18761 {
            header_up -Authorization
            header_down Cache-Control no-store
        }
    }
    @imp_export {
        path_regexp imp_export ^/api/v1/account/export$
        method GET
    }
    handle @imp_export {
        request_body {
            max_size 4KiB
        }
        reverse_proxy 127.0.0.1:18761 {
            header_up -Authorization
            header_down Cache-Control no-store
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
backup="$file.before-imports.$(date -u +%Y%m%dT%H%M%SZ)"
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
echo 'Import routes OK'

