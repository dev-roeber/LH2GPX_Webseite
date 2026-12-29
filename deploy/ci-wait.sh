#!/usr/bin/env bash
# ExecCondition of lh2gpx-web-deploy.service, installed to ~/.local/libexec/lh2gpx-web/ci-wait.sh.
# Exit 1: tests for the newest main commit are still running, or their failure was already reported once;
#         systemd skips this round without an error.
# Exit 0: run publish.sh, which decides on its own and fails when tests failed or GitHub is unreachable.
set -uo pipefail
origin=https://github.com/dev-roeber/LH2GPX_Webseite.git
api=https://api.github.com/repos/dev-roeber/LH2GPX_Webseite
sha=$(git ls-remote "$origin" refs/heads/main | cut -f1)
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || exit 0
[[ "$(readlink /var/www/lh2gpx/current)" != "releases/$sha" ]] || exit 0
get(){ curl -fsS --max-time 25 -H 'Accept: application/vnd.github+json' "$api/$1"; }
runs=$(get "actions/workflows/ci.yml/runs?event=push&head_sha=$sha&per_page=20") || exit 0
state=$(python3 -c 'import json,sys
runs=[r for r in json.load(sys.stdin)["workflow_runs"] if r["head_sha"]==sys.argv[1] and r["head_branch"]=="main"]
print("none" if not runs else "done" if any(r["status"]=="completed" and r["conclusion"]=="success" for r in runs) else
 "failed "+" ".join(sorted("%s:%s"%(r["id"],r["run_attempt"]) for r in runs)) if all(r["status"]=="completed" for r in runs) else "running")' "$sha" <<<"$runs") || exit 0
if [[ "$state" = none ]]; then
 # GitHub needs a moment to create the run. Later a missing run is a real problem.
 age=$(get "commits/$sha" | python3 -c 'import json,sys,datetime as d
t=json.load(sys.stdin)["commit"]["committer"]["date"].replace("Z","+00:00")
print(int((d.datetime.now(d.timezone.utc)-d.datetime.fromisoformat(t)).total_seconds()))') || exit 0
 (( age < 900 )) && state=running
fi
if [[ "$state" = failed* ]]; then
 # Report a failed run once (publish.sh fails), then stay quiet until a re-run or a new commit.
 seen="${XDG_STATE_HOME:-$HOME/.local/state}/lh2gpx-web-auto/ci-failed"
 if [[ "$(cat "$seen" 2>/dev/null)" = "$sha $state" ]]; then
  echo "Tests for $sha failed (already reported); waiting for a re-run or a new commit"
  exit 1
 fi
 mkdir -p -m 700 "${seen%/*}" && echo "$sha $state" >"$seen"
 exit 0
fi
[[ "$state" = running ]] || exit 0
echo "Tests for $sha still running; next check with the next timer run"
exit 1
