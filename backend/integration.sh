#!/bin/sh
set -eu
dir=$(mktemp -d)
openssl rand -hex 32 > "$dir/password"
id=$(docker run -d --tmpfs /var/lib/postgresql/data:size=512m -p 127.0.0.1:15432:5432 -e POSTGRES_PASSWORD="$(openssl rand -hex 32)" -e POSTGRES_DB=web1 docker.io/postgis/postgis@sha256:894f570c0cf0664ed5576a8fd5d5bfb8fb1b19d592885b686c3a88c8bd90c41f)
trap 'docker rm -fv "$id" >/dev/null; rm -rf "$dir"' EXIT
for i in $(seq 1 60); do
    docker exec "$id" pg_isready -h 127.0.0.1 -U postgres >/dev/null && break
    sleep 1
done
for file in db/0*.sql; do
    docker exec -i "$id" psql -X -U postgres -d web1 -v ON_ERROR_STOP=1 < "$file"
done
printf "ALTER ROLE web1_api PASSWORD '%s';\n" "$(cat "$dir/password")" | docker exec -i "$id" psql -U postgres -d web1 -v ON_ERROR_STOP=1
PGPORT=15432 WEB1_HOST=127.0.0.1 WEB1_PASSWORD="$dir/password" WEB1_TEST_DB=1 python -m pytest -q "$@"
