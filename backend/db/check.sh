#!/bin/sh
set -eu
runtime=${RUNTIME:-docker}
id=$("$runtime" run -d --tmpfs /var/lib/postgresql/data:size=512m --network none -e POSTGRES_HOST_AUTH_METHOD=trust docker.io/postgis/postgis@sha256:894f570c0cf0664ed5576a8fd5d5bfb8fb1b19d592885b686c3a88c8bd90c41f)
trap '"$runtime" rm -fv "$id" >/dev/null' EXIT
for i in $(seq 1 60); do
    "$runtime" exec "$id" pg_isready -h 127.0.0.1 -U postgres >/dev/null && break
    sleep 1
done
"$runtime" exec "$id" createdb -U postgres web1
for f in 001.sql test.sql 002.sql accounts.sql 003.sql 004.sql 005.sql 006.sql 007.sql 008.sql 009.sql 010.sql 011.sql 012.sql 013.sql 014.sql 015.sql 016.sql 017.sql 018.sql 019.sql 020.sql 021.sql 022.sql 023.sql 024.sql 025.sql 026.sql 027.sql 028.sql 029.sql 030.sql 031.sql 032.sql 033.sql 034.sql 035.sql 036.sql 037.sql 038.sql 039.sql 040.sql admin.sql share.sql sync.sql dedup.sql years.sql ways.sql outliers.sql still.sql roads.sql notices.sql names.sql; do
    "$runtime" exec -i "$id" psql -X -U postgres -d web1 -v ON_ERROR_STOP=1 < "$f"
done

# Restore a synthetic backup in the disposable cluster, never on a host database.
"$runtime" exec "$id" pg_dump -U postgres -Fc -f /tmp/web1.dump web1
"$runtime" exec "$id" createdb -U postgres restored
"$runtime" exec "$id" pg_restore -U postgres --single-transaction --exit-on-error -d restored /tmp/web1.dump
for database in web1 restored; do
    versions=$("$runtime" exec "$id" psql -XAt -U postgres -d "$database" -v ON_ERROR_STOP=1 \
        -c "SELECT string_agg(version::text, ',' ORDER BY version) FROM web1.migrations")
    test "$versions" = "$(seq -s, 1 40)"
done
for test in admin.sql share.sql sync.sql dedup.sql years.sql ways.sql outliers.sql still.sql roads.sql notices.sql names.sql; do
    "$runtime" exec -i "$id" psql -X -U postgres -d restored -v ON_ERROR_STOP=1 < "$test"
done
