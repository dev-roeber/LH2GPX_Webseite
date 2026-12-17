#!/bin/bash
set -euo pipefail
# No database or production container name is accepted as a restore target.
test -r "$1"
test -r "$2"
id=$(podman run --pull=never -d --network none --cpus=1 --memory=2g \
 -e POSTGRES_HOST_AUTH_METHOD=trust docker.io/postgis/postgis@sha256:894f570c0cf0664ed5576a8fd5d5bfb8fb1b19d592885b686c3a88c8bd90c41f)
trap 'podman rm -fv "$id" >/dev/null' EXIT
for i in $(seq 1 45);do
 podman exec "$id" pg_isready -U postgres -h 127.0.0.1 >/dev/null && break
 sleep 1
done
podman exec "$id" createdb -U postgres restore_check
podman exec "$id" psql -U postgres -d restore_check -X -v ON_ERROR_STOP=1 \
 -c 'CREATE ROLE web1_runtime NOLOGIN; CREATE ROLE web1_api NOLOGIN; GRANT web1_runtime TO web1_api;'
age -d -i "$2" "$1" | podman exec -i "$id" pg_restore --exit-on-error --single-transaction -U postgres -d restore_check
podman exec "$id" psql -U postgres -d restore_check -X -v ON_ERROR_STOP=1 -Atc \
 "SELECT max(version),count(*) FROM web1.migrations;
 SELECT count(*) FROM web1.users;
 SELECT count(*) FROM web1.points;
 SET ROLE web1_api;
 SELECT 1/CASE WHEN EXISTS (SELECT FROM web1.points) THEN 0 ELSE 1 END;"
