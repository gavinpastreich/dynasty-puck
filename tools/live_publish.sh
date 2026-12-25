#!/usr/bin/env bash
# Publish the live files on the one-commit 'live-data' branch (force-pushed, so it never grows): score.json (the given
# file) and, when it sits next to it, fx.json (fresh Fantrax rosters and standings for the site, written by
# tools/scoreboard.py only when the job has a Fantrax API key) and wjc.json (the World Juniors' scores of the day, only while
# they are on). Used by the "Live scoreboard" workflow.
# Needs GH_TOKEN and GITHUB_REPOSITORY (both set by GitHub Actions).
set -euo pipefail
src="$1"
fx="$(dirname "$src")/fx.json"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
n=0
if [ -f "$src" ]; then cp "$src" "$work/score.json"; n=$((n + 1)); fi
if [ -f "$fx" ]; then cp "$fx" "$work/fx.json"; n=$((n + 1)); fi
if [ -f "$(dirname "$src")/wjc.json" ]; then cp "$(dirname "$src")/wjc.json" "$work/wjc.json" || rm -f "$work/wjc.json"; fi
if [ "$n" -eq 0 ]; then echo "live_publish: nothing to publish" >&2; exit 1; fi
cd "$work"
git init -q -b live-data
git config user.name "dynasty-puck-bot"
git config user.email "dynasty-puck-bot@users.noreply.github.com"
printf 'Live data for the Dynasty Puck site: score.json (the live scoreboard), fx.json (Fantrax rosters and standings) and, during the World Juniors, wjc.json (their scores).\nRewritten every few minutes by .github/workflows/live-score.yml on main. Do not edit.\n' > README.md
git add -A
git commit -q -m "Live scoreboard $(date -u +%Y-%m-%dT%H:%MZ)"
timeout 120 git push -q -f "https://x-access-token:${GH_TOKEN}@github.com/${GITHUB_REPOSITORY}.git" live-data
