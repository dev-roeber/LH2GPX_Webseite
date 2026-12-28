#!/usr/bin/env bash
# Only grant the normal deploy user control of this dedicated static webroot.
set -euo pipefail
[[ "$(id -un)" = sebastian ]] || { echo 'Run as sebastian in normal admin SSH'; exit 1; }
cd -- "$(dirname -- "$0")"
base=/var/www/lh2gpx
[[ -d "$base" && ! -L "$base" && -d "$base/releases" && ! -L "$base/releases" && -L "$base/current" ]]
grep -q 'root \* /var/www/lh2gpx/current' /etc/devroeber-caddy/Caddyfile
# Existing release files remain root-owned. Only these two directories need write access.
sudo chown sebastian:sebastian "$base" "$base/releases"
sudo chmod 0755 "$base" "$base/releases"
sudo install -d -o root -g root -m 0755 /usr/local/libexec/lh2gpx-web
sudo install -o root -g root -m 0755 publish.sh /usr/local/libexec/lh2gpx-web/publish.sh
install -D -m 0755 ci-wait.sh "$HOME/.local/libexec/lh2gpx-web/ci-wait.sh"
install -d -m 0700 "$HOME/.config/systemd/user"
for unit in lh2gpx-web-deploy.service lh2gpx-web-deploy.timer; do
 target="$HOME/.config/systemd/user/$unit"
 if [[ -e "$target" ]]; then cmp "$unit" "$target" || { echo "Existing unit differs: $target"; exit 1; }; else install -m 0644 "$unit" "$target"; fi
done
systemctl --user daemon-reload
systemctl --user enable --now lh2gpx-web-deploy.timer
systemctl --user list-timers lh2gpx-web-deploy.timer --no-pager
