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
rm -rf _site && mkdir -p _site
cp -r index.html manifest.json sw.js shinylive-sw.js assets data fa prospects _site/
touch _site/.nojekyll
if git fetch --quiet --depth 1 origin "$PREVIEW_BRANCH" 2>/dev/null; then
  mkdir -p _site/staging
  git archive FETCH_HEAD index.html manifest.json assets | tar -x -C _site/staging
  cp -r data _site/staging/
  echo "Preview: $(git rev-parse --short FETCH_HEAD) from $PREVIEW_BRANCH published at /staging/"
  if [ "$BUNDLE" = staging ] || [ "$BUNDLE" = all ]; then bundle_js _site/staging; fi
else
  echo "Preview branch $PREVIEW_BRANCH not found: no /staging/ this time"
fi
if [ "$BUNDLE" = all ]; then bundle_js _site; fi
