#!/usr/bin/env bash
# Run as the rootless Web1 service user from an immutable git archive.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
sha=${1:?full commit SHA required}
[[ $sha =~ ^[0-9a-f]{40}$ && $EUID -ne 0 ]]
units=$HOME/.config/containers/systemd
stage=$HOME/.local/share/lh2gpx-web1-stage
exec 9>"$stage/release.lock"
flock -n 9
roles=(db api import export stage)
# Derive expected schema from the immutable release rather than a stale literal.
latest=$(printf "%s\n" backend/db/[0-9][0-9][0-9].sql | sort | tail -1)
latest=${latest##*/}; latest=$((10#${latest%.sql}))
image(){ echo "localhost/lh2gpx-web1-$1:$sha"; }
unit(){ echo "lh2gpx-web1-$1.service"; }
label=org.opencontainers.image.revision=$sha
dbquery(){
 podman exec --user postgres systemd-lh2gpx-web1-db psql -X -v ON_ERROR_STOP=1 -At -d web1 -c "$1"
}
build(){
 podman build --format docker --pull=never --label "$label" -t "$(image api)" backend
 for role in db stage; do
  dir=db
  [[ $role != stage ]] || dir=ops
  base=$(sed -n 's/^Image=//p' backend/$dir/lh2gpx-web1-$role.container)
  [[ $base =~ @sha256:[0-9a-f]{64}$ ]]
  # Keep the existing upstream filesystem and entrypoint. Only add the release label.
  extra=
  # The WAL spool must belong to postgres before the named volume is first created from it.
  [[ $role != db ]] || extra='RUN install -d -o 70 -g 70 -m 700 /var/lib/postgresql/wal'
  printf 'FROM %s\n%s\n' "$base" "$extra" | podman build --format docker --pull=never --network=none --label "$label" -t "$(image "$role")" -f - backend
 done
 podman run --rm --network none "$(image api)" python -c 'from app import api, worker, media, tracker, tiles, ownership, auth_routes, webauthn, ratelimit'
}
stop(){
 for role in stage api import export db; do systemctl --user stop "$(unit "$role")"; done
}
start(){
 systemctl --user daemon-reload
 systemctl --user start "$(unit db)"
 for i in {1..30}; do
  if [[ $(dbquery 'SELECT max(version) FROM web1.migrations') == "$latest" ]]; then break; fi
  sleep 1
 done
 [[ $(dbquery 'SELECT max(version) FROM web1.migrations') == "$latest" ]]
 for role in api import export stage; do systemctl --user start "$(unit "$role")"; done
 curl --retry 10 --retry-all-errors --retry-delay 1 -fsS http://127.0.0.1:18762/api/v1/ready
 for role in "${roles[@]}"; do systemctl --user is-active --quiet "$(unit "$role")"; done
}
restore(){
 trap - ERR INT TERM
 stop
 cp -p "$backup/"*.container "$units/"
 cp -p "$backup/Caddyfile" "$stage/"
 if [[ -d $backup/dist ]]; then
  if [[ -d $stage/dist ]]; then mv "$stage/dist" "$backup/failed-dist"; fi
  mv "$backup/dist" "$stage/dist"
 fi
 start
}
case ${2:-build} in
 build) build; exit ;;
 rollback) backup=$stage/before-$sha; [[ -f $backup/complete && -d $backup/dist ]]; restore; exit ;;
 activate) ;;
 *) exit 2 ;;
esac
for role in api db stage; do
 [[ $(podman image inspect "$(image "$role")" --format '{{index .Labels "org.opencontainers.image.revision"}}') == "$sha" ]]
done
cmp backend/db/web1-hba.conf "$HOME/.config/lh2gpx-web1/web1-hba.conf"
[[ $(dbquery 'SELECT max(version) FROM web1.migrations') == "$latest" ]]
[[ $(dbquery "SELECT count(*) FROM web1.imports WHERE state IN ('running','queued')") == 0 ]]
[[ $(dbquery "SELECT count(*) FROM web1.imports WHERE saving") == 0 ]]
[[ $(dbquery "SELECT count(*) FROM web1.exports WHERE state IN ('running','queued')") == 0 ]]
[[ -d $stage/dist && ! -L $stage/dist ]]
backup=$stage/before-$sha
mkdir -m 700 "$backup"
echo "Backup $backup"
for role in "${roles[@]}"; do cp -p "$units/lh2gpx-web1-$role.container" "$backup/"; done
cp -p "$stage/Caddyfile" "$backup/"
cp -r dist "$backup/new-dist"
touch "$backup/complete"
trap 'restore; exit 1' ERR INT TERM
stop
mv "$stage/dist" "$backup/dist"
mv "$backup/new-dist" "$stage/dist"
cp backend/ops/Caddyfile "$stage/"
for role in "${roles[@]}"; do
 file=lh2gpx-web1-$role.container
 dir=backend
 tag=api
 case $role in db) dir=backend/db; tag=db ;; stage) dir=backend/ops; tag=stage ;; esac
 sed "s|^Image=.*|Image=$(image "$tag")|" "$dir/$file" > "$units/$file"
done
start
cmp dist/sw.js <(curl -fsS http://127.0.0.1:18762/sw.js)
trap - ERR INT TERM
echo "Ready $sha"
