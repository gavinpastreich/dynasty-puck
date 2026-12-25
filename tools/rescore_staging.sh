#!/bin/bash
# Scores the saved histories with THIS branch's engine: Market Movers, the Prospect Radar and the season simulation.
#   bash tools/rescore_staging.sh        (2-5 minutes, no network in a full clone; changes files, commits nothing)
# When: on the preview branch, after main's nightly data was merged in, for as long as assets/js/engine.js is not main's: main's
# files were scored with main's engine, so check_season.js and check_radar.js fail until this ran. Run it in the middle of the
# merge too: where data/ and raw/ conflict it takes main's side first (they are generated, a merge line by line mixes two nights).
# The matchup calls recorded as the live site made them (asCalled) stay main's. tools/go_live.sh prepare takes main's files
# again, so run this after it too (docs/GO_LIVE.md).
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
RAW=$(node -p "JSON.parse(require('fs').readFileSync('config/league.json', 'utf8')).rawFolder")
FILES=(data/values.js data/radar.js data/sim.js "$RAW/values/history.json" "$RAW/prospects/history.json")
VER=$(node -p "require('crypto').createHash('sha1').update(require('fs').readFileSync('assets/js/engine.js', 'utf8')).digest('hex').slice(0, 10)")
scored() { grep -m1 -oE '"engine": "[0-9a-f]+"' "$1" | cut -d'"' -f4; }

# every night's data file comes out of git: a shallow clone would leave a history of a few days
if [ "$(git rev-parse --is-shallow-repository)" = true ]; then echo "Shallow clone: fetching the history (about 250 MB)"; git fetch --quiet --unshallow origin; fi

taken=0 both=$(git diff --name-only --diff-filter=U)   # (the whole list first: git diff holds the index while it runs)
while IFS= read -r f; do
  case "$f" in data/*|raw/*) git checkout --quiet --theirs -- "$f"; git add -- "$f"; taken=$((taken + 1));; esac
done <<< "$both"
[ $taken = 0 ] || echo "Merge: took main's side of $taken generated file(s)"

echo "Engine $VER here; Market Movers' history was scored with $(scored "$RAW/values/history.json"), the Radar's with $(scored "$RAW/prospects/history.json")"
t0=$(date +%s); tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
export DP_PREVIEW=1   # tools/model_breaks.js: the night a change goes live is the live site's to write down
# the two histories side by side (--backfill: every night again, also those main added since), then the simulation
node tools/value_history.js --backfill > "$tmp/values" 2>&1 & v=$!
node tools/prospect_radar.js --backfill > "$tmp/radar" 2>&1 & r=$!
ok=0; wait $v || ok=1; wait $r || ok=1
node tools/presim.js > "$tmp/sim" 2>&1 || ok=1
cat "$tmp/values" "$tmp/radar" "$tmp/sim"
[ $ok = 0 ] || { echo "STOP: one of the three failed, see above" >&2; exit 1; }
for f in "$RAW/values/history.json" "$RAW/prospects/history.json"; do [ "$(scored "$f")" = "$VER" ] || { echo "STOP: $f was not scored with this engine" >&2; exit 1; }; done

echo "Done in $(($(date +%s) - t0)) s. Changed: $(git diff --name-only HEAD -- "${FILES[@]}" | tr '\n' ' ')"
echo "Next:  git add ${FILES[*]} && git commit"
