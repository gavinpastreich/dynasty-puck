#!/usr/bin/env bash
# Builds the published site in _site/ (used by .github/workflows/deploy.yml and refresh-data.yml):
#  - the live app from this checkout (main);
#  - a preview at /staging/: the code from the preview branch with this checkout's data, so the preview always shows
#    tonight's numbers. The league can keep using the live site while changes are reviewed at .../dynasty-puck/staging/.
#    While the preview branch has nothing the live site doesn't have (right after it went live), /staging/ is one small page
#    that opens the same address on the live site instead of a second copy. It becomes a preview again by itself.
set -euo pipefail
PREVIEW_BRANCH="${PREVIEW_BRANCH:-claude/happy-lamport-cxojhx}"
# BUNDLE: which sites load the app as one minified file instead of ~95 separate scripts (none | staging | all).
BUNDLE="${BUNDLE:-all}"

# bundle_js <site dir>: assets/js/*.js, in index.html order, minified into assets/app.min.js, and the auction room's into a file
# that loads with its first page (tools/bundle_site.py): fewer requests, ~20% fewer bytes. The separate files stay
# published. If terser can't be fetched the site keeps its separate scripts.
bundle_js() { python3 "$(dirname "${BASH_SOURCE[0]}")/bundle_site.py" "$1" || echo "bundle_site.py stopped: $1 keeps its separate scripts"; }
# stamp_css <site dir>: index.html asks for the style sheet by its content, like the bundle, so a page and its looks always match
stamp_css() {
  local h; h=$(sha1sum "$1/assets/app.css" | cut -c1-10)
  sed -i "s|href=\"assets/app.css\"|href=\"assets/app.css?v=$h\"|" "$1/index.html"
}
# own_numbers: the preview's own stored numbers, not the live site's: its formulas may be other ones. The season odds are worked out here, on tonight's
# data (about 5 seconds; if that stops, each device works them out itself). The histories of values and prospects come from the preview
# branch when they go up to the same night (tools/rescore_staging.sh makes them); else the live site's stay
# own_players: the players as the preview's own build has them tonight (tools/preview_numbers.sh, in the nightly job). A deploy in between takes the
# files from the published preview. Used only when they were made from the very data/league.js that is published now
own_players() {
  local s=_site/staging d=tools/cache/preview w u f
  if [ ! -s "$d/preview.txt" ] && [ -n "${GITHUB_REPOSITORY:-}" ]; then
    d=$(mktemp -d); w=$(sha1sum data/league.js | cut -c1-40); u="https://${GITHUB_REPOSITORY%%/*}.github.io/${GITHUB_REPOSITORY#*/}/staging/data"
    curl -fsS --compressed -m 30 -o "$d/preview.txt" "$u/preview.txt?t=$w" 2>/dev/null || true
    if [ "$(head -n 1 "$d/preview.txt" 2>/dev/null)" = "$w" ]; then
      for f in $(sed 1d "$d/preview.txt" | grep -xE '[a-z]+\.js'); do curl -fsS --compressed -m 60 -o "$d/$f" "$u/$f?t=$w" || { rm -f "$d/preview.txt"; break; }; done
    fi
  fi
  if [ "$(head -n 1 "$d/preview.txt" 2>/dev/null)" = "$(sha1sum data/league.js | cut -c1-40)" ] && [ -s "$d/league.js" ]; then
    cp "$d"/* "$s/data/"; echo "Preview: its own numbers ($(sed 1d "$d/preview.txt" | tr '\n' ' '))"
  else echo "The preview shows the live site's player numbers this time"; fi
}
nights() { grep -o '"dates":\[[^]]*\]' | head -n 1; }
own_numbers() {
  local s=_site/staging f a
  own_players   # (first: the season odds are worked out from them)
  mkdir -p "$s/tools"; git show FETCH_HEAD:tools/presim.js > "$s/tools/presim.js"; rm -f "$s/data/sim.js"
  (cd "$s" && timeout 120 node tools/presim.js) || rm -f "$s/data/sim.js"
  [ -s "$s/data/sim.js" ] || printf 'window.DP=window.DP||{};\n' > "$s/data/sim.js"
  # the arrangement everybody's auction room opens in ("auctionLayout"): the preview's own setting, else the live site's. Settings changed on the
  # preview branch start no nightly run, so a deploy is enough to see it there
  git show FETCH_HEAD:tools/league_notes.py > "$s/tools/league_notes.py"; git show FETCH_HEAD:config/league.json > "$s/tools/league.json"
  python3 "$s/tools/league_notes.py" --into "$s/data/league.js" "$s/tools/league.json" config/league.json || echo "The preview's auction room opens as the last nightly run had it"
  rm -r "$s/tools"
  for f in values radar; do
    a=$(nights < "data/$f.js"); if [ -n "$a" ] && [ "$a" = "$(git show "FETCH_HEAD:data/$f.js" 2>/dev/null | nights)" ]; then git show "FETCH_HEAD:data/$f.js" > "$s/data/$f.js"; echo "Preview: its own data/$f.js"; fi
  done
}
rm -rf _site && mkdir -p _site
cp -r index.html manifest.json sw.js shinylive-sw.js assets data fa prospects _site/
touch _site/.nojekyll
# sheet/*.csv: the league's numbers at fixed addresses for a Google Sheet or Excel (tools/sheet_feeds.js). Without them the site
# is still whole, so a problem there never stops a deploy
node "$(dirname "${BASH_SOURCE[0]}")/sheet_feeds.js" _site || echo "sheet_feeds.js stopped: no files for spreadsheets this time"
# (one commit is enough where the checkout is one commit deep, as on GitHub; in a full clone --depth would cut its history off)
DEPTH=""; if [ "$(git rev-parse --is-shallow-repository)" = true ]; then DEPTH="--depth 1"; fi
# shellcheck disable=SC2086
if git fetch --quiet $DEPTH origin "$PREVIEW_BRANCH" 2>/dev/null; then
  mkdir -p _site/staging
  if git diff --quiet HEAD FETCH_HEAD -- index.html manifest.json assets; then
    cat > _site/staging/index.html <<'HTML'
<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex"><link rel="canonical" href="../">
<title>Dynasty Puck HQ</title>
<script>location.replace('../' + location.search + location.hash);</script>
<style>body{background:#0d1117;color:#e6edf3;font:15px system-ui,sans-serif;display:grid;place-items:center;min-height:90vh}a{color:#58a6ff}</style>
</head><body><p>The preview is now the live site: <a href="../">Dynasty Puck HQ</a>.</p></body></html>
HTML
    echo "Preview: $PREVIEW_BRANCH is the same as the live site: /staging/ opens the live site"
  else
    git archive FETCH_HEAD index.html manifest.json assets | tar -x -C _site/staging
    cp -r data _site/staging/
    own_numbers || echo "The preview shows the live site's stored odds and histories this time"
    echo "Preview: $(git rev-parse --short FETCH_HEAD) from $PREVIEW_BRANCH published at /staging/"
    if [ "$BUNDLE" = staging ] || [ "$BUNDLE" = all ]; then bundle_js _site/staging; fi
    stamp_css _site/staging
  fi
else
  echo "Preview branch $PREVIEW_BRANCH not found: no /staging/ this time"
fi
if [ "$BUNDLE" = all ]; then bundle_js _site; fi
stamp_css _site
