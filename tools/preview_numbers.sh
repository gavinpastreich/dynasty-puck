#!/usr/bin/env bash
# The preview's own player numbers: tonight's data built once more, by the preview branch's code. Every file of data/ that comes out
# another way than the live site's goes to tools/cache/preview/ (league.js, prospects.js, aging.js ...), with preview.txt: which
# data/league.js of the live site they were made from, and the files' names.
# .github/workflows/refresh-data.yml runs it after the live site's data is saved; tools/assemble_site.sh puts them
# under /staging/ (a later deploy takes them from the published preview, as long as the live site's data is still the same).
# It downloads next to nothing (the night's downloads are in tools/cache) and never touches the live site's files: if anything goes
# wrong here the preview shows the live site's numbers, as it did before December 24, 2026. It also means the new version's nightly
# build runs on GitHub every night before the switch. Once the preview is the live site there is nothing to do.
set -euo pipefail
PREVIEW_BRANCH="${PREVIEW_BRANCH:-claude/happy-lamport-cxojhx}"
cd "$(dirname "${BASH_SOURCE[0]}")/.."
rm -rf tools/cache/preview
DEPTH=""; if [ "$(git rev-parse --is-shallow-repository)" = true ]; then DEPTH="--depth 1"; fi
# shellcheck disable=SC2086
git fetch --quiet $DEPTH origin "$PREVIEW_BRANCH"
if git diff --quiet HEAD FETCH_HEAD -- tools/build_data.py tools/scoreboard.py assets/js/engine.js; then echo "The preview builds its data as the live site does: nothing to do"; exit 0; fi
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
git archive FETCH_HEAD -- tools config assets/js index.html | tar -x -C "$W"
cp -r raw data "$W/"
# what the night collected is the live site's: injuries, depth charts, the World Juniors
for f in injuries depth wjc; do if [ -f "tools/research/$f.json" ]; then cp "tools/research/$f.json" "$W/tools/research/"; fi; done
mkdir -p "$W/tools/cache"; if [ -d tools/cache ]; then cp -r tools/cache/. "$W/tools/cache/"; fi
# the league's settings are the live site's; the preview's file only adds the ones the live site doesn't know yet
node -e 'const fs = require("fs"), r = (f) => JSON.parse(fs.readFileSync(f, "utf8")); fs.writeFileSync(process.argv[2], JSON.stringify(Object.assign(r(process.argv[2]), r(process.argv[1])), null, 2));' config/league.json "$W/config/league.json"
(cd "$W" && env -u FANTRAX_API_KEY timeout -k 10 "${PREVIEW_BUILD_SECS:-240}" python3 -u tools/build_data.py --no-fantrax > tools/cache/build.log 2>&1) || { tail -n 5 "$W/tools/cache/build.log"; echo "The preview's build stopped: it shows the live site's numbers"; exit 1; }
# a file only the preview has so far: how the NHL's lines have done (MoneyPuck's listed season file, one download)
if [ -f "$W/tools/research/mp_lines.py" ]; then (cd "$W" && timeout 120 python3 tools/research/mp_lines.py) || echo "No lines file for the preview this time"; fi
# the same league, the same rosters, whole numbers: else the live site's file is the better one
mkdir -p tools/cache/preview
node - data "$W/data" tools/cache/preview <<'JS'
const fs = require('fs'), vm = require('vm'), [live, mine, out] = process.argv.slice(2);
const load = (f) => { const c = {}; c.window = c; vm.createContext(c); vm.runInContext(fs.readFileSync(f, 'utf8'), c, { filename: f }); return c.window.DP; };
const A = load(live + '/league.js'), B = load(mine + '/league.js'), by = new Map(B.players.map((p) => [p.id, p])), bad = [];
if (B.players.length < 0.97 * A.players.length) bad.push(B.players.length + ' players, the live site has ' + A.players.length);
for (const p of A.players) if (p.gm) { const q = by.get(p.id); if (!q || q.gm !== p.gm || q.ct !== p.ct || q.sal !== p.sal) bad.push(p.n + ' isn\'t on the same roster and contract'); else if (!q.p26 || q.p26.some((x) => typeof x !== 'number' || !isFinite(x))) bad.push(p.n + ' has no projection'); }
if (bad.length) { console.log('Not used: ' + bad.slice(0, 5).join('; ')); process.exit(1); }
// (dated like the live site's data: the other files, the live rosters and the stored odds are compared with that)
fs.writeFileSync(mine + '/league.js', fs.readFileSync(mine + '/league.js', 'utf8').replace('"built":"' + B.meta.built + '"', '"built":"' + A.meta.built + '"'));
const other = (f) => !fs.existsSync(live + '/' + f) || !fs.readFileSync(live + '/' + f).equals(fs.readFileSync(mine + '/' + f));
const files = fs.readdirSync(mine).filter((f) => /^[a-z]+\.js$/.test(f) && other(f));
files.forEach((f) => fs.copyFileSync(mine + '/' + f, out + '/' + f));
fs.writeFileSync(out + '/preview.txt', [require('crypto').createHash('sha1').update(fs.readFileSync(live + '/league.js')).digest('hex'), ...files].join('\n') + '\n');
console.log('The preview\'s own numbers: ' + B.players.length + ' players, ' + A.players.filter((p) => p.gm && JSON.stringify(p.p26) !== JSON.stringify(by.get(p.id).p26)).length + ' owned ones with another projection than on the live site (' + files.join(', ') + ')');
JS
