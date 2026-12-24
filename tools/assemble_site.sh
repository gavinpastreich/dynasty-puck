#!/usr/bin/env bash
# Builds the published site in _site/ (used by .github/workflows/deploy.yml and refresh-data.yml):
#  - the live app from this checkout (main);
#  - a preview at /staging/: the code from the preview branch with this checkout's data, so the preview always shows
#    tonight's numbers. The league can keep using the live site while changes are reviewed at .../dynasty-puck/staging/.
set -euo pipefail
PREVIEW_BRANCH="${PREVIEW_BRANCH:-claude/happy-lamport-cxojhx}"
# BUNDLE: which sites load the app as one minified file instead of ~70 separate scripts (none | staging | all).
# Tried on the preview first; set to "all" once the preview is approved.
BUNDLE="${BUNDLE:-staging}"

# bundle_js <site dir>: assets/js/*.js, in index.html order, minified into assets/app.min.js, and the auction room's into a file
# that loads with its first page (tools/bundle_site.py): fewer requests, ~20% fewer bytes. The separate files stay
# published. If terser can't be fetched the site keeps its separate scripts.
bundle_js() { python3 "$(dirname "${BASH_SOURCE[0]}")/bundle_site.py" "$1" || echo "bundle_site.py stopped: $1 keeps its separate scripts"; }
# own_numbers: the preview's own stored numbers, not the live site's: its formulas may be other ones. The season odds are worked out here, on tonight's
# data (about 5 seconds; if that stops, each device works them out itself). The histories of values and prospects come from the preview
# branch when they go up to the same night (tools/rescore_staging.sh makes them); else the live site's stay
nights() { grep -o '"dates":\[[^]]*\]' | head -n 1; }
own_numbers() {
  local s=_site/staging f a
  mkdir -p "$s/tools"; git show FETCH_HEAD:tools/presim.js > "$s/tools/presim.js"; rm -f "$s/data/sim.js"
  (cd "$s" && timeout 120 node tools/presim.js) || rm -f "$s/data/sim.js"
  [ -s "$s/data/sim.js" ] || printf 'window.DP=window.DP||{};\n' > "$s/data/sim.js"
  rm -r "$s/tools"
  for f in values radar; do
    a=$(nights < "data/$f.js"); if [ -n "$a" ] && [ "$a" = "$(git show "FETCH_HEAD:data/$f.js" 2>/dev/null | nights)" ]; then git show "FETCH_HEAD:data/$f.js" > "$s/data/$f.js"; echo "Preview: its own data/$f.js"; fi
  done
}
rm -rf _site && mkdir -p _site
cp -r index.html manifest.json sw.js shinylive-sw.js assets data fa prospects _site/
touch _site/.nojekyll
# (one commit is enough where the checkout is one commit deep, as on GitHub; in a full clone --depth would cut its history off)
DEPTH=""; if [ "$(git rev-parse --is-shallow-repository)" = true ]; then DEPTH="--depth 1"; fi
# shellcheck disable=SC2086
if git fetch --quiet $DEPTH origin "$PREVIEW_BRANCH" 2>/dev/null; then
  mkdir -p _site/staging
  git archive FETCH_HEAD index.html manifest.json assets | tar -x -C _site/staging
  cp -r data _site/staging/
  own_numbers || echo "The preview shows the live site's stored odds and histories this time"
  echo "Preview: $(git rev-parse --short FETCH_HEAD) from $PREVIEW_BRANCH published at /staging/"
  if [ "$BUNDLE" = staging ] || [ "$BUNDLE" = all ]; then bundle_js _site/staging; fi
else
  echo "Preview branch $PREVIEW_BRANCH not found: no /staging/ this time"
fi
if [ "$BUNDLE" = all ]; then bundle_js _site; fi
