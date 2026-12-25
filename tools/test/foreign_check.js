// Can text from outside run as code on the site? Names, clubs, headlines, injury notes and team names come from the NHL,
// Tankathon, news feeds and Fantrax, and anybody can write a link to the site. So:
//  - every free text in the published data gets a tail that would start a script or open a tag where it isn't escaped, and every
//    page, some players' pages, the quick view and the search are drawn with it; contract and slot names from the live feed too
//  - every page is opened with such values in each address parameter pages read, all at once, and as its argument
// The data is copied to a folder of its own first; nothing outside is asked for.
//   node tools/test/foreign_check.js        (about two minutes; exit 1 on a finding)
const fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.resolve(process.env.DP_ROOT || path.join(__dirname, '..', '..')), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-foreign-'));
process.on('exit', () => fs.rmSync(TMP, { recursive: true, force: true }));
const TAIL = ` "><img src=x onerror=window.__ran=1><i zqat="' zqa2=1 x='`;

// Runs in the page around each data file: before it, what is there already is remembered (labels in the site's own code
// may hold HTML); after it, what the file brought gets the tail
function before() { const a = window.__was = {}; if (window.DP) for (const k in DP) a[k] = [DP[k], DP[k] && typeof DP[k] === 'object' ? Object.assign({}, DP[k]) : {}]; }
function after(TAIL) {
  const seen = window.__seen = window.__seen || new WeakSet(), was = window.__was, OWN = /^(U|E|pages|ui)$/;
  const KEYS = /^(n|t|s|name|label|note|detail|injury|status|source|src|lg|league|club|style|cats|stock|comp|ceiling|tier|last_season|title|text|sum|why|fromName|toName|origName|corNote|desc|nm|team|to|from|cat|v|k|g|venue|st|inj)$/;
  const gms = {}; ((window.DP && DP.meta && DP.meta.gms) || []).forEach((g) => { gms[g.code] = 1; });
  // words the site compares with, codes, dates and addresses stay as they are
  const free = (v) => !gms[v] && v.indexOf('zqat') < 0 && /[a-z]{3,}/i.test(v) && !/^[*#]|^\d{4}-|^[A-Z0-9.+/-]{1,5}$|^https?:|^(player|pick|cap|trade|add|drop|move|skaters|goalies|config|nightly|up|down|stable|down_big|up_big|live|pre|final|fantrax|sheet|season|week)$/.test(v);
  const walk = (o, d) => {
    if (!o || typeof o !== 'object' || seen.has(o) || d > 9) return; seen.add(o);
    for (const k of Object.keys(o)) { const v = o[k]; if (typeof v !== 'string') walk(v, d + 1); else if ((/ /.test(v) || (!Array.isArray(o) && KEYS.test(k))) && free(v)) { o[k] = v + TAIL; window.__n = (window.__n || 0) + 1; } }
  };
  for (const k in (window.DP || {})) { if (OWN.test(k) || !DP[k] || typeof DP[k] !== 'object') continue; const w = was[k] || [null, {}]; if (w[0] !== DP[k]) walk(DP[k], 0); else for (const m in DP[k]) if (w[1][m] !== DP[k][m]) walk(DP[k][m], 1); }
}
(function copy(from, to) {
  fs.mkdirSync(to, { recursive: true });
  fs.readdirSync(from, { withFileTypes: true }).forEach((e) => {
    const a = path.join(from, e.name), b = path.join(to, e.name);
    if (e.isDirectory()) copy(a, b); else if (/\.js$/.test(e.name)) fs.writeFileSync(b, `(${before})();\n${fs.readFileSync(a, 'utf8')}\n;(${after})(${JSON.stringify(TAIL)});`); else fs.copyFileSync(a, b);
  });
})(path.join(ROOT, 'data'), path.join(TMP, 'data'));
fs.readdirSync(ROOT).filter((f) => f === 'assets' || /\.(html|json|js)$/.test(f)).forEach((f) => fs.cpSync(path.join(ROOT, f), path.join(TMP, f), { recursive: true }));
process.env.DP_ROOT = TMP;
const K = require('./page_kit.js');

(async () => {
  let n = 0, shown = 0; const bad = [], t0 = Date.now();
  const S = await K.open({ team: 'SPG', first: 'home' }), page = S.page;
  const look = async (where) => {
    n++;
    const r = await page.evaluate(() => {
      const out = [], at = (e) => (e.parentElement || e).outerHTML.replace(/\s+/g, ' ').slice(0, 200);
      if (window.__ran) out.push('a script ran'); window.__ran = 0;
      document.querySelectorAll('img[src="x"],[zqat],[zqa2]').forEach((e) => out.push('not escaped: ' + at(e)));
      document.querySelectorAll('[href^="javascript:" i]').forEach((e) => out.push('a link that runs: ' + at(e)));
      return { out: out.slice(0, 2), shown: /zqat=/.test(document.body.textContent) };
    });
    if (r.shown) shown++; r.out.forEach((x) => bad.push(where + ': ' + x));
  };
  const go = async (r, name) => { await K.go(page, r, 4000); await look(name || r); };
  const routes = await K.routes(page);
  const ids = await page.evaluate(() => { const R = DP.E.rosters.SPG, f = (g) => (DP.E.P.find((p) => p.gm && g(p)) || R[0]).id; return [R[0].id, f((p) => p.inj), f((p) => p.ct === 'MNR'), f((p) => p.G)]; });
  for (const r of routes.concat(ids.map((i) => 'player/' + encodeURIComponent(i)), ['draft?tab=board', 'draft?tab=later', 'draft?tab=league', 'radar?tab=news', 'team/ROO?view=roster', 'team/ROO?view=season', 'team/ROO?view=future'])) await go(r);
  for (const i of ids) { await page.evaluate((i) => DP.quickOpen && DP.quickOpen(i), i); await K.settle(page, 2000); await look('quick view of ' + i); }
  for (const q of ['celebrini', 'draft', 'trade']) { await page.evaluate(() => { if (document.querySelector('#modal-bg.open')) DP.ui.closeModal(true); }); await page.fill('#gsearch', q); await page.waitForTimeout(350); await look('search: ' + q); }
  const said = shown;

  // addresses
  const src = fs.readdirSync(path.join(ROOT, 'assets/js')).filter((f) => /\.js$/.test(f) && !/^fx-/.test(f)).map((f) => fs.readFileSync(path.join(ROOT, 'assets/js', f), 'utf8')).join('\n');
  const names = [...new Set([...src.matchAll(/\bq\.([a-z][A-Za-z]*)\b/g)].map((m) => m[1]))].filter((k) => !/^(length|forEach|map|filter|push|replace|split|slice|test|server|key)$/.test(k));   // (server: a room on another machine, auction checks)
  for (const r of routes.filter((r) => !/\?/.test(r))) {
    for (const v of ['"' + TAIL, `' onmouseover='window.__ran=1' x='`]) await go(r + '?' + names.map((k) => k + '=' + encodeURIComponent(v)).join('&'), r + ' with a hostile address');
    await go(r + '/' + encodeURIComponent(TAIL), r + '/ with a hostile argument');
  }
  // what the live feed can name: a slot or a contract Fantrax calls something new
  await page.evaluate((T) => { DP.E.P.filter((p) => p.gm).forEach((p, i) => { if (i % 3 === 0) p.fs = 'Slot' + T; if (i % 3 === 1) p.ct = 'Deal' + T; }); }, TAIL);
  for (const r of ['team', 'team/ROO?view=roster', 'players', 'cap', 'trade', 'offseason', 'prospects', 'player/' + encodeURIComponent(ids[0])]) await go(r, r + ' with new slot and contract names');

  const strings = await page.evaluate(() => window.__n || 0);
  if (strings < 5000 || said < 25) bad.push('the check itself: ' + strings + ' texts with a tail, seen on ' + said + ' pages');
  if (names.length < 20) bad.push('the check itself: only ' + names.length + ' address parameters found');
  S.errs.forEach((e) => bad.push('error: ' + e.slice(0, 200)));
  [...new Set(bad)].slice(0, 40).forEach((x) => console.log('FAIL', x));
  console.log((bad.length ? bad.length + ' findings' : '✅ no text from outside runs') + ': ' + strings + ' texts, ' + n + ' pages drawn, ' + names.length + ' address parameters, ' + Math.round((Date.now() - t0) / 1000) + ' s');
  await S.browser.close(); process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
