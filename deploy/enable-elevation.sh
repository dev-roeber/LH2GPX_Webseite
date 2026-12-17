#!/bin/bash
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
umask 077
file=/etc/devroeber-caddy/Caddyfile
caddy=/usr/local/libexec/devroeber-caddy/caddy
unit=caddy-devroeber-public.service
base=https://lh2gpx.devroeber.de
route=/api/v1/elevation
check_original(){
 echo "b776fdf636a65c02c72a31fc9adc60500b1549cdfc1c73b8cbf247943b9599f6  $file" | sha256sum --check
}
probe(){
 curl -fsS --noproxy '*' --max-time 25 -H "Origin: $base" -H 'X-Web1: 1' -H 'X-Elevation-Consent: 1' -H 'Content-Type: application/json' --data '[[52.99,10.01]]' "$1$route" | grep -Fq '[[103.1,"GLO-30"]]'
}
check_original
probe http://127.0.0.1:18761
if [[ ${1:-} == --check ]]; then
 tmp=$(mktemp -d)
else
 [[ $EUID -eq 0 && $# == 0 ]] || { echo "Run with sudo in an administrative login shell."; exit 1; }
 tmp=$(mktemp -d /etc/devroeber-caddy/.elevation.XXXXXXXX)
fi
trap 'rm -rf -- "$tmp"' EXIT
cp "$file" "$tmp/Caddyfile"
cat > "$tmp/change.patch" <<'PATCH'
--- Caddyfile
+++ Caddyfile
@@ -151,2 +151,19 @@
     }
+    @lh2gpx_elevation {
+        path /api/v1/elevation
+        method POST
+        header Origin https://lh2gpx.devroeber.de
+        header X-Web1 1
+        header X-Elevation-Consent 1
+        header Content-Type application/json
+    }
+    handle @lh2gpx_elevation {
+        request_body {
+            max_size 128KiB
+        }
+        reverse_proxy 127.0.0.1:18761 {
+            header_up -Cookie
+            header_up -Authorization
+        }
+    }
     @auth path /auth/*
PATCH
echo "4ddda5df087616b9fbc3f2916f35f7a9076a0d8f7a95e681a0f1bc21d576547e  $tmp/change.patch" | sha256sum --check
patch --batch --forward --fuzz=0 -p0 -d "$tmp" < "$tmp/change.patch"
"$caddy" adapt --config "$tmp/Caddyfile" --adapter caddyfile > "$tmp/adapted.json"
if [[ ${1:-} == --check ]]; then echo "Preflight OK"; exit 0; fi
"$caddy" validate --config "$tmp/Caddyfile" --adapter caddyfile
systemctl is-active --quiet "$unit"
check_original
backup="$file.before-elevation.$(date -u +%Y%m%dT%H%M%SZ)"
cp -a "$file" "$backup"
chown --reference="$file" "$tmp/Caddyfile"
chmod --reference="$file" "$tmp/Caddyfile"
echo "Backup $backup"
rollback(){
 trap - ERR INT TERM
 echo "Restoring $backup" >&2
 cp -a "$backup" "$tmp/restore"
 mv -fT "$tmp/restore" "$file"
 systemctl restart "$unit"
 exit 1
}
trap rollback ERR INT TERM
mv -fT "$tmp/Caddyfile" "$file"
systemctl restart "$unit"
curl --noproxy '*' -fsS --max-time 10 --retry 5 --retry-all-errors "$base/" -o /dev/null
probe "$base"
status=$(curl --noproxy '*' -sS --max-time 10 -o /dev/null -w '%{http_code}' -X POST "$base$route")
[[ $status =~ ^(403|404|405)$ ]]
trap - ERR INT TERM
echo "Elevation OK. Without consent HTTP $status"
