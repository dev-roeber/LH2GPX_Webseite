#!/usr/bin/env bash
# Stable, locally installed publisher: never execute code from the fetched repo.
set -euo pipefail
umask 022
[[ "$(id -un)" = sebastian ]] || { echo 'Run as sebastian, never root'; exit 1; }
base=/var/www/lh2gpx
origin=https://github.com/dev-roeber/LH2GPX_Webseite.git
host=https://lh2gpx.devroeber.de
state="$HOME/.local/state/lh2gpx-web-auto"
caddy=/etc/devroeber-caddy/Caddyfile
check_caddy(){ [[ -r "$caddy" ]] && grep -q 'https://lh2gpx\.devroeber\.de' "$caddy" && grep -q 'root \* /var/www/lh2gpx/current' "$caddy"; }
mkdir -p -m 700 "$state"
exec 9>"$state/lock"; flock -n 9 || exit 0
[[ -d "$base" && ! -L "$base" && -d "$base/releases" && ! -L "$base/releases" && -L "$base/current" ]]
check_caddy || { echo 'Live Caddy config missing lh2gpx block; no deploy'; exit 1; }
old=$(readlink "$base/current")
[[ "$old" =~ ^releases/[0-9a-f]{40}$ && -d "$base/$old" && ! -L "$base/$old" ]]
repo="$state/source.git"
if [[ ! -e "$repo" ]]; then git init --bare "$repo"; fi
git -C "$repo" fetch --no-tags "$origin" '+refs/heads/main:refs/heads/main'
sha=$(git -C "$repo" rev-parse refs/heads/main)
[[ "$sha" =~ ^[0-9a-f]{40}$ ]]
if [[ "$old" = "releases/$sha" ]]; then echo "Already live $sha"; exit 0; fi
if [[ $# = 0 ]]; then
 # Check completed push workflow for the exact immutable commit. Fail closed on API errors.
 curl -fsS --max-time 25 -H 'Accept: application/vnd.github+json' \
  "https://api.github.com/repos/dev-roeber/LH2GPX_Webseite/actions/workflows/ci.yml/runs?event=push&head_sha=$sha&per_page=20" |
  python3 -c 'import json,sys; j=json.load(sys.stdin); sha=sys.argv[1]; ok=any(r.get("head_sha")==sha and r.get("event")=="push" and r.get("status")=="completed" and r.get("conclusion")=="success" and r.get("head_branch")=="main" for r in j.get("workflow_runs",[])); sys.exit(0 if ok else 1)' "$sha" ||
  { echo "No successful GitHub CI for $sha; keeping existing release"; exit 1; }
elif [[ $# = 2 && "$1" = --approved-sha && "$2" = "$sha" ]]; then
 echo "Manual approval of locally tested exact commit $sha"
else
 echo 'Invalid manual approval or GitHub main moved'; exit 1
fi
git -C "$repo" cat-file -e "${old#releases/}^{commit}" || git -C "$repo" fetch --no-tags "$origin" "${old#releases/}"
work=$(mktemp -d "$state/check.XXXXXX")
staging=''
switched=0
rollback(){
 local rc=$?
 trap - EXIT
 if [[ "$switched" = 1 ]]; then
  ln -s "$old" "$base/.rollback-$$"
  mv -Tf "$base/.rollback-$$" "$base/current"
  echo "Rolled back to $old"
 fi
 [[ -z "$staging" ]] || rm -rf -- "$staging"
 rm -rf -- "$work"
 exit "$rc"
}
trap rollback EXIT
trap 'exit 143' TERM
trap 'exit 130' INT
# Reject symlinks, submodules, unsafe names and unexpected non-static file types.
validate_tree(){
 git -C "$repo" ls-tree -rz "$1" dist | python3 -c 'import sys,re
rows=sys.stdin.buffer.read().split(b"\0"); files=[]
for row in rows:
 if not row:continue
 meta,p=row.split(b"\t",1)
 if meta.split()[0] not in (b"100644",b"100755") or not re.fullmatch(rb"dist/[A-Za-z0-9][A-Za-z0-9._-]*",p):raise SystemExit("Unsafe release path")
 if p.rsplit(b".",1)[-1] not in (b"html",b"js",b"css",b"webmanifest",b"png",b"woff",b"woff2",b"webp",b"txt",b"json",b"svg",b"ico"):raise SystemExit("Unexpected file type")
 files.append(p)
assert b"dist/index.html" in files and b"dist/sw.js" in files and b"dist/web.js" in files'
}
validate_tree "${old#releases/}"
validate_tree "$sha"
mkdir "$work/old"
git -C "$repo" archive "${old#releases/}" dist | tar -xf - --strip-components=1 -C "$work/old"
diff -qr --no-dereference "$work/old" "$base/$old" || { echo 'Live file drift; abort'; exit 1; }
check_public(){
 local path=$1
 while IFS= read -r -d '' f; do
  curl -fsS --max-time 15 "$host/${f##*/}" -o "$work/http"
  cmp "$f" "$work/http"
 done < <(find "$path" -maxdepth 1 -type f -print0)
 curl -fsS --max-time 10 "$host/" -o "$work/http"
 cmp "$path/index.html" "$work/http"
}
check_public "$base/$old"
# Recheck active release, main and Caddy site block immediately before promotion.
[[ "$(readlink "$base/current")" = "$old" ]]
[[ "$(git ls-remote "$origin" refs/heads/main | cut -f1)" = "$sha" ]]
check_caddy
staging=$(mktemp -d "$base/releases/.stage.XXXXXX")
git -C "$repo" archive "$sha" dist | tar -xf - --strip-components=1 -C "$staging"
chmod 0755 "$staging"; find "$staging" -type f -exec chmod 0644 {} +
if [[ -e "$base/releases/$sha" ]]; then
 [[ ! -L "$base/releases/$sha" ]]
 diff -qr --no-dereference "$staging" "$base/releases/$sha"
 rm -rf -- "$staging"
else
 mv -T "$staging" "$base/releases/$sha"
fi
staging=''
ln -s "releases/$sha" "$base/.next-$$"
switched=1; mv -Tf "$base/.next-$$" "$base/current"
check_public "$base/releases/$sha"
hdr=$(curl -fsSI --max-time 10 "$host/")
grep -iq '^content-security-policy:' <<<"$hdr"
grep -iq '^x-content-type-options:.*nosniff' <<<"$hdr"
switched=0
printf '%s\t%s\t%s\n' "$(date -Iseconds)" "$sha" "$old" >> "$state/releases.log"
echo "LIVE $host — $sha"
