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

# bundle_js <site dir>: assets/js/*.js, in index.html order, minified into assets/app.min.js (fewer requests, ~20%
# fewer bytes); index.html then loads that one file (?v=<hash> so browsers fetch a new build). The separate files
# stay published. If terser can't be fetched the site keeps its separate scripts.
bundle_js() {
  local d="$1" files h
  files=$(grep -o 'src="assets/js/[^"]*"' "$d/index.html" | sed 's/^src="//;s/"$//')
  [ -n "$files" ] || return 0
  # shellcheck disable=SC2086
  if (cd "$d" && npx --yes terser@5.36.0 $files --compress --mangle --comments false -o assets/app.min.js >/dev/null 2>&1); then
    h=$(sha1sum "$d/assets/app.min.js" | cut -c1-10)
    python3 - "$d/index.html" "assets/app.min.js?v=$h" <<'PY'
import re, sys
p, src = sys.argv[1], sys.argv[2]
s = open(p).read()
tags = re.findall(r'[ \t]*<script src="assets/js/[^"]*"></script>\n', s)
s = s.replace(tags[0], '  <script src="%s"></script>\n' % src, 1)
for t in tags[1:]:
    s = s.replace(t, '', 1)
open(p, 'w').write(s)
PY
    echo "Bundled $(echo "$files" | wc -l) scripts into $d/assets/app.min.js ($h)"
  else
    echo "terser unavailable: $d keeps its separate scripts"
  fi
}
# stamp_css <site dir>: index.html asks for the style sheet by its content, like the bundle, so a page and its looks always match
stamp_css() {
  local h; h=$(sha1sum "$1/assets/app.css" | cut -c1-10)
  sed -i "s|href=\"assets/app.css\"|href=\"assets/app.css?v=$h\"|" "$1/index.html"
}
rm -rf _site && mkdir -p _site
cp -r index.html manifest.json sw.js shinylive-sw.js assets data fa prospects _site/
touch _site/.nojekyll
if git fetch --quiet --depth 1 origin "$PREVIEW_BRANCH" 2>/dev/null; then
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
    echo "Preview: $(git rev-parse --short FETCH_HEAD) from $PREVIEW_BRANCH published at /staging/"
    if [ "$BUNDLE" = staging ] || [ "$BUNDLE" = all ]; then bundle_js _site/staging; fi
    stamp_css _site/staging
  fi
else
  echo "Preview branch $PREVIEW_BRANCH not found: no /staging/ this time"
fi
if [ "$BUNDLE" = all ]; then bundle_js _site; fi
stamp_css _site
