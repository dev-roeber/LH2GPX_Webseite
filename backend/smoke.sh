#!/bin/sh
set -eu
id=$(docker run -d --read-only --cap-drop ALL -e LH2GPX_ENV=production -p 127.0.0.1:18761:8000 web1)
trap 'docker rm -f "$id" >/dev/null' EXIT
base=http://127.0.0.1:18761/api/v1
curl -fsS --retry 6 --retry-all-errors "$base/ready" | grep ready
curl -fsS "$base/health?token=PRIVATE" | grep ok
test "$(curl -s -o /dev/null -w '%{http_code}' "$base/openapi.json")" = 404
docker logs "$id" 2>&1 | grep '"event": "request"'
if docker logs "$id" 2>&1 | grep PRIVATE; then exit 1; fi
