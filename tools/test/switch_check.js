// The day the preview becomes the live site (docs/GO_LIVE.md), and any later release: devices that already know the site.
//   node tools/test/switch_check.js            about a minute; exit 1 on a finding
// What a device kept under the live site of December 2026 (fixtures/kept_live_2026.json, written by that site's own pages) meets
// this code at the same address, behind a stand-in for GitHub Pages that can be slow, down, or a version back:
//   1. first visit: every list is there and means the same, on the pages that show it, and the news says what moved   2. a second visit: nothing written over
//   3. offline afterwards   4. the slow phone: an older page with newer code   5. the newer page after going a version back
//   6. settings made on the preview come along once   7. tools/assemble_site.sh: one bundle, one version stamp, /staging/ opens the live site
'use strict';
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const { chromium } = require(process.env.PW_PATH || 'playwright'), ROOT = path.resolve(__dirname, '..', '..');
const PORT = +(process.env.PORT || 26100), AT = 'http://localhost:' + PORT + '/dynasty-puck/';
const KEPT = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'kept_live_2026.json'), 'utf8')); delete KEPT._what;
let n = 0, bad = 0; const ok = (c, what, more) => { n++; if (!c) { bad++; console.log('  ✗ ' + what + (more === undefined ? '' : ': ' + JSON.stringify(more).slice(0, 500))); } };
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };

// the versions the server can hand out: "now" = this code as one file with a version (as published), "before" = the same code as
// separate files behind a page without the marks this one has (as the live site was until December 2026)
const PAGE = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), SRC = [...PAGE.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<script src="(assets\/js\/[^"]+)"><\/script>/g)].map((m) => m[1]);
const ALL = SRC.map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n;\n'), last = '<script src="' + SRC[SRC.length - 1] + '"></script>';
const NOW = SRC.reduce((h, f) => h.replace('<script src="' + f + '"></script>', (t) => (t === last ? '<script src="assets/app.min.js?v=test1"></script>' : '')), PAGE);
const cut = PAGE.indexOf('/* This page and its code belong together'), end = PAGE.indexOf('</script>', cut);
const BEFORE = PAGE.slice(0, cut) + PAGE.slice(end);
const GUARD = fs.readFileSync(path.join(ROOT, 'tools/old_page.js'), 'utf8');   // (in front of each separate script, as published: tools/bundle_site.py)
const S = { page: NOW, once: null, now: true,   // (once: the page a browser's own cache still gives, one time)
  mixed: '',   // (this script is still the older one, without the check for an older page)
  bare: false,   // (and so much older that the newer ones can't draw anything with it)
  slow: 0, down: false, log: [] };
const server = http.createServer((q, r) => {
  if (S.down) return q.socket.destroy();
  const u = new URL(q.url, AT), f = u.pathname.replace('/dynasty-puck/', '') || 'index.html';
  const send = (code, type, body) => { S.log.push(code + ' ' + f); r.writeHead(code, { 'content-type': type, 'cache-control': 'no-cache' }); r.end(body); };
  if (f === 'index.html') { const h = S.once || S.page; S.once = null; return setTimeout(() => send(200, TYPE['.html'], h), S.slow); }
  if (f === 'assets/app.min.js') return S.now ? send(200, TYPE['.js'], ALL) : send(404, TYPE['.html'], 'no');
  if (S.mixed && /^assets\/js\//.test(f) && fs.existsSync(path.join(ROOT, f))) { const js = fs.readFileSync(path.join(ROOT, f), 'utf8'); return send(200, TYPE['.js'], f === S.mixed ? S.bare ? '' : js.replace(/DP\.oldShell = [^\n]*/, '') : f === 'assets/js/util.js' ? js : GUARD + js); }
  const p = path.join(ROOT, f); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) return send(404, TYPE['.html'], 'no');
  send(200, TYPE[path.extname(p)] || 'application/octet-stream', fs.readFileSync(p));
});

(async () => {
  const t0 = Date.now(); await new Promise((d) => server.listen(PORT, d));
  const browser = await chromium.launch(), errs = [];
  const device = async (kept) => {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } }); await ctx.route((u) => u.hostname !== 'localhost', (r) => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', (e) => { const m = e.message.split('\n')[0]; if (!/^(TypeError: )?Load failed$|^\/localhost:\d+\/\S+\.$/.test(m)) errs.push(m); });   // (Safari calls a file it can't fetch offline an error of the page)
    // (a file of the site that starts no app: only to put the settings there)
    await p.goto(AT + 'manifest.json'); await p.evaluate((o) => Object.keys(o).forEach((k) => localStorage.setItem(k, o[k])), kept || {});
    // a second tab that has the saved files open: these test browsers run in private mode, and Safari's engine forgets the offline copy there as soon as no page of
    // the site has it open (12 files, then none: this failed every other time on GitHub). On a real device it is on the disk; the line in part 3 says whether it still does that.
    // (Its address is outside the site's folder: a page inside belongs to the offline copy's worker, which then can't be taken off again further down)
    const q = await ctx.newPage(); await q.goto(AT.replace('dynasty-puck/', 'held')); await q.evaluate(async () => { window.held = await caches.open('dp-v1'); });
    return { ctx, p };
  };
  const up = (p, ms) => p.waitForFunction(() => window.DP && DP.E && DP.E.P && !DP.oldShell && document.querySelector('#main .foot'), null, { timeout: ms || 20000 }).then(() => true, () => false);
  let said = ''; const visit = async (p, h) => { await p.goto('about:blank'); said = ''; await p.goto(AT + (h ? '#/' + h : '')).catch((e) => { said = e.message.split('\n')[0]; }); return up(p); };
  const to = async (p, h) => { await p.evaluate((x) => { location.hash = '#/' + x; }, h); await p.waitForTimeout(450); return p.evaluate(() => document.querySelector('#main').innerText); };
  const broke = (t) => /Something went wrong|There is no page called/.test(t) || t.length < 60;
  const saved = async (p) => p.evaluate(async () => { const c = await caches.open('dp-v1'); return (await c.keys()).map((x) => x.url.split('/dynasty-puck/')[1]); });
  // the site only does this over https (assets/js/app.js); then every file of a visit is on the device
  const offlineCopy = async (p) => { await p.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise((d) => navigator.serviceWorker.addEventListener('controllerchange', d)); }); };

  // ---- 1. first visit
  const A = await device(Object.assign({ dp_visitAt: String(Date.now() - 36e5) }, KEPT)), p = A.p; ok(await visit(p), 'the site opens with what the live site kept');
  const got = await p.evaluate((KEPT) => {
    const o = { changed: [], lost: [], unread: [] }, val = (k) => JSON.parse(KEPT[k]), eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    Object.keys(KEPT).forEach((k) => { if (localStorage.getItem(k) !== KEPT[k]) o.changed.push([k, localStorage.getItem(k)]); });
    // the Settings page's own list says what is a valid value of each: all of it must be
    Object.keys(KEPT).forEach((k) => { const s = k.slice(3), d = DP.SETUP.find((x) => (typeof x.k === 'string' ? x.k === s : x.k.test(s))); if (!d) { o.unread.push(s); return; }
      const v = val(k), w = d.ok(v, s); if (w === undefined || (Array.isArray(v) ? v.length !== w.length : v && v.w ? v.w.length !== w.w.length : v && typeof v === 'object' ? Object.keys(v).length !== Object.keys(w).length : !eq(v, w))) o.lost.push([s, w]); });
    const now = (r) => DP.routeNow(r), favs = val('dp_favs'), tabs = val('dp_tabs');
    o.team = DP.state.team; o.theme = document.documentElement.dataset.theme; o.on = DP._navCur; o.live = DP.live.state;
    o.favs = DP.favs().length === new Set(favs.map(now)).size && favs.every((r) => DP.favs().includes(now(r)) && DP.pageInfo(now(r)));
    o.tabs = DP.tabRoutes().length === 4 && tabs.every((r) => DP.tabRoutes().includes(now(r)));
    const M = val('dp_mypage').w.map((x) => x.k); o.widgets = M.filter((k) => !DP.MYPAGE_WIDGETS[k]); o.cards = document.querySelectorAll('#main .mp-w, #main [data-w]').length; o.want = M.length;
    return o;
  }, KEPT);
  ok(!got.changed.length, 'nothing kept is written over by the first visit', got.changed);
  ok(await p.evaluate(() => localStorage.getItem('dp_previewIn') === null), 'nobody who never tried the preview gets its mark');
  ok(!got.lost.length, 'every value is still a valid one, whole', got.lost);
  ok(got.team === 'SPG' && got.theme === 'light' && got.on === 'mypage' && got.live === 'off', 'team, theme, start page and live sync', got);
  ok(got.favs && got.tabs && !got.widgets.length, 'favorites, the phone bar and every My Page widget', got);
  // on the pages: the names the lists hold (a player who has left the data since is left out)
  const names = await p.evaluate((K) => { const v = (k) => JSON.parse(K[k]), nm = (id) => { const x = DP.E.byId[id]; return x ? x.n : null; };
    return { watch: Object.values(v('dp_watch')).map((x) => x.n).filter((x) => DP.E.P.some((q) => q.n === x) || (DP.prospects || []).some((q) => q.n === x)), cmp: v('dp_cmp').map(nm).filter(Boolean), sign: v('dp_sign_SPG').adds.map((a) => nm(a.id)).filter(Boolean), give: [nm(v('dp_finder_give'))].filter(Boolean), get: [nm(v('dp_finder_get'))].filter(Boolean), plan: v('dp_plan_SPG') }; }, KEPT);
  for (const [route, list, what] of [['radar?tab=watch', names.watch, 'the watch list'], ['compare', names.cmp, 'the players to compare'], ['offseason?tab=try', names.sign, 'the signing plan'], ['finder?mode=give', names.give, 'the finder: the player to trade away'], ['finder?mode=get', names.get, 'the finder: the target']]) {
    const t = await to(p, route), vals = await p.evaluate(() => [...document.querySelectorAll('#main input, #main select')].map((x) => x.value + ' ' + ((x.selectedOptions || [])[0] || {}).text).join(' ')), all = /^finder/.test(route) ? vals : t + vals;
    ok(!broke(t) && list.length > 0 && list.every((x) => all.includes(x)), what + ' on #/' + route, { want: list, missing: list.filter((x) => !all.includes(x)) });
  }
  // the watchlist's "Since starred" is his own move, not the old site's formulas against today's (Victor Eklund: +10.6 on the day he was starred)
  await to(p, 'radar?tab=watch'); const moved = await p.evaluate((K) => { const W = JSON.parse(K.dp_watch), R = DP.radar, c = [...document.querySelectorAll('#wl-t thead th')].findIndex((x) => /Since starred/.test(x.textContent));
    return Object.keys(W).filter((k) => R.p[k] && W[k].d >= R.dates[0]).map((k) => { const v = R.p[k].v, i = R.dates.filter((d) => d <= W[k].d).length - 1, tr = [...document.querySelectorAll('#wl-t tbody tr')].find((x) => x.textContent.includes(W[k].n)); return [W[k].n, Math.round((v[v.length - 1] - v[i]) * 10) / 10, tr ? parseFloat(tr.cells[c].innerText.replace('−', '-')) : null]; }); }, KEPT);
  ok(moved.length && moved.every((x) => Math.abs(x[1] - x[2]) < 0.11), 'the watchlist: how far each moved since he was starred, both nights by today\'s formulas', moved);
  await to(p, 'offseason');
  // "win him back" is a target on My plan now; the other calls stay calls (a player no longer on the team is left out)
  const plan = await p.evaluate(() => ({ calls: DP.planOf('SPG'), mine: DP.myPlan.of('SPG').all.map((x) => x.id), here: DP.E.rosters.SPG.map((x) => x.id) })), old = Object.keys(names.plan).filter((id) => plan.here.includes(id));
  ok(old.length > 2 && old.every((id) => (names.plan[id].rebuy ? plan.mine.includes(id) : JSON.stringify(plan.calls[id]) === JSON.stringify(names.plan[id]))), 'the offseason plan\'s calls', plan);
  ok(await p.evaluate((q) => JSON.stringify(DP.U.store.get('mockq_SPG')) === q, KEPT.dp_mockq_SPG), 'the mock draft queue');
  // one box says what changed and where the pages went; the ordinary news waits, and doesn't come up afterwards
  await to(p, 'home'); const box = () => p.evaluate(() => [...document.querySelectorAll('#newlook, #newscard')].map((x) => x.id + ' ' + [...x.querySelectorAll('a')].map((a) => a.hash).join(' '))); const b1 = await box();
  ok(b1.length === 1 && /^newlook .*#\/tour\?at=went-list/.test(b1[0]), 'the Dashboard says once what changed, with where the pages went', b1);
  await p.click('#newlook [data-act="look-seen"]'); await to(p, 'rules'); await to(p, 'home'); const b2 = await box(); ok(!b2.length, 'and neither box is there after Got it', b2);
  for (const r of ['home', 'mypage', 'matchup', 'players', 'team/SPG', 'trade', 'cap', 'live', 'mock']) { const t = await to(p, r); ok(!broke(t), 'opens: #/' + r, t.slice(0, 120)); }
  ok(!errs.length, 'no page errors on the first visit', errs.splice(0));

  // ---- 2. a second visit, now with the offline copy
  await offlineCopy(p); await p.evaluate(async () => { const c = await caches.open('dp-v1'); for (const f of ['assets/js/util.js', 'assets/js/app.js', 'assets/app.min.js?v=test0']) await c.put(f, new Response('// an older version')); });
  ok(await visit(p, 'home') && await visit(p, 'home'), 'a second visit opens');
  const ch = await p.evaluate((K) => Object.keys(K).filter((k) => localStorage.getItem(k) !== K[k]), KEPT), may = ['dp_visitSince', 'dp_newsTop', 'dp_recent', 'dp_plan_SPG'];   // (its season is added to a plan)
  ok(ch.every((k) => may.includes(k)), 'a second visit writes over nothing', ch);
  const c1 = await saved(p); ok(c1.filter((x) => /app\.min/.test(x)).length === 1 && !c1.some((x) => /^assets\/js\//.test(x)), 'the offline copy holds the code once', c1.filter((x) => /^assets/.test(x)));

  // ---- 3. offline
  S.down = true; let off = await visit(p, 'matchup');
  // (Safari's engine in private mode can forget the whole copy even so, files that were there a moment ago (c1): then it's filled once more, by a visit with a connection)
  if (!off && c1.length > 10 && browser.browserType().name() === 'webkit' && !(await saved(p).catch(() => [])).length) { console.log('  (this browser forgot the offline copy, all ' + c1.length + ' files of it: filled once more)'); S.down = false; await visit(p, 'home'); await visit(p, 'home'); S.down = true; off = await visit(p, 'matchup'); }
  // what was missing, when it doesn't open: Safari's engine failed here every other time on GitHub, and nothing said why
  const why = off ? '' : await p.evaluate(async () => { const c = await caches.open('dp-v1'), k = (await c.keys()).map((x) => x.url), need = [...document.querySelectorAll('script[src],link[rel=stylesheet]')].map((x) => x.src || x.href).filter((u) => u.indexOf(location.origin) === 0); return { at: location.href, worker: !!navigator.serviceWorker.controller, saved: k.length, page: k.some((u) => /\/dynasty-puck\/$/.test(u)), notSaved: need.filter((u) => !k.includes(u)).map((u) => u.split('/dynasty-puck/')[1]), app: !!window.DP, text: document.body.innerText.slice(0, 160) }; }).catch((e) => String(e).slice(0, 200));
  ok(off, 'opens without a connection', off ? undefined : [said, why, c1]); for (const r of ['home', 'team/SPG', 'trade']) ok(!broke(await to(p, r)), 'offline: #/' + r); S.down = false;
  { const c = await browser.newContext(), q = await c.newPage(); await q.goto(AT + 'manifest.json'); await q.evaluate(async () => { const x = await caches.open('dp-v1'); await x.put('a', new Response('a')); }); await q.goto('about:blank'); await q.waitForTimeout(3000); await q.goto(AT + 'manifest.json');
    const n = (await saved(q)).length; console.log('  (one file saved, the site closed for three seconds: ' + n + ' left' + (n ? ')' : '. This browser forgets the offline copy when nothing holds it: see device())')); await c.close(); }
  ok(!errs.length, 'no page errors on a second visit or offline', errs.splice(0)); await A.ctx.close();

  // ---- 4. the slow phone. Its offline copy has the older page; the new one takes longer than sw.js waits
  { const B = await device(Object.assign({ dp_visitAt: String(Date.now() - 36e5) }, KEPT)), q = B.p; S.page = BEFORE; S.now = false; await q.goto(AT + 'manifest.json'); await offlineCopy(q);
    await q.evaluate(async (h) => { const c = await caches.open('dp-v1'); await c.put(location.href.replace('manifest.json', ''), new Response(h, { headers: { 'content-type': 'text/html' } })); }, BEFORE);
    S.page = NOW; S.now = true; S.slow = 4600; await q.goto(AT + '#/matchup').catch(() => {});
    const said = await q.waitForFunction(() => /Getting the new version/.test((document.querySelector('#main') || {}).innerText || ''), null, { timeout: 9000 }).then(() => true, () => false);
    S.slow = 0; ok(said && await up(q, 15000) && await q.evaluate(() => window.dpShell >= 1 && location.hash === '#/matchup'), 'an older page with newer code says so, then opens the new page at the same place', { said });
    ok(!broke(await to(q, 'home')) && !errs.length, 'and works', errs.splice(0));
    // the browser's own cache keeps each file its own ten minutes: an older page with its older util.js and newer scripts after it stayed at "Loading" for good
    S.once = BEFORE; S.mixed = 'assets/js/util.js'; errs.length = 0; await q.evaluate(async () => { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); }); await q.goto('about:blank'); await q.goto(AT + '#/matchup').catch(() => {});
    ok(await q.waitForFunction(() => window.dpShell >= 1, null, { timeout: 8000 }).then(() => true, () => false) && await up(q, 15000) && await q.evaluate(() => location.hash === '#/matchup'), 'an older page with its older util.js and newer scripts opens the new page too');
    // and when the page that belongs to them doesn't come (12 seconds, hurried here), it says so with a way on: it said "Getting the new version" for good
    { const r = await B.ctx.newPage(); await r.addInitScript(() => { const T = window.setTimeout; window.setTimeout = (f, ms, ...a) => T(f, ms === 1500 ? 40 : ms, ...a); }); S.page = BEFORE; S.bare = true; await r.goto(AT + '#/matchup').catch(() => {});
      const told = await r.waitForFunction(() => /couldn't get it yet/.test(document.querySelector('#main').innerText) && document.querySelector('#main a'), null, { timeout: 8000 }).then(() => true, () => false); S.page = NOW; S.bare = false; await r.click('#main a').catch(() => {});
      ok(told && await up(r, 15000), 'the new page doesn\'t come: it says so, and "try again" opens it once it is there', { told }); await r.close(); }
    S.mixed = ''; S.once = null; errs.length = 0; await offlineCopy(q);
    // ---- 5. a version back: the page on the device is the newer one, its code is gone from the site
    await visit(q, 'home'); await visit(q, 'home'); S.now = false; S.page = PAGE; S.slow = 4600; await q.goto('about:blank'); await q.goto(AT + '#/home').catch(() => {});
    ok(await up(q, 15000), 'a version back, on a slow connection: the copy on the device answers'); S.slow = 0;
    await q.evaluate(async () => { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k); });
    S.once = NOW; errs.length = 0; await q.goto('about:blank'); S.log.length = 0; await q.goto(AT + '#/home').catch(() => {});
    ok(await up(q, 15000), 'a version back, without a copy on the device: the page is fetched again and opens', S.log.filter((x) => /index|app\.min/.test(x))); S.now = true; S.page = NOW; errs.length = 0; await B.ctx.close(); }

  // ---- 6. the preview's settings
  { const C = await device(Object.assign({}, KEPT, { dps_notes: '{"*05w9c*":{"g":"keep","t":"mine","d":"2026-12-20","n":"X"}}', dps_team: '"CGN"', dps_look: '{"text":"l"}', dps_aur_link: '1', dps_dr_link: '1' })), q = C.p; await visit(q, 'home');
    const x = await q.evaluate(() => [DP.U.store.get('notes'), DP.state.team, document.documentElement.dataset.text]);
    ok(x[0] && x[0]['*05w9c*'].t === 'mine' && x[1] === 'SPG' && x[2] === 'l', 'notes and look made on the preview come along, the live site\'s team stays', x);
    // the auction room was open on the preview, where everybody has it in the menu: the live site still keeps quiet about it, until a link to it is opened there
    const au = () => q.evaluate(() => [...document.querySelectorAll('#nav a')].filter((a) => /^#\/(auction-(?!plan)|try-rooms)/.test(a.hash)).length), a1 = await au(), quiet = await q.evaluate(() => (DP.meta || {}).auctionRoom !== 'menu');
    ok(await q.evaluate(() => (DP.meta || {}).draftRoom === 'menu' || DP.draftQuiet() && !document.querySelector('#nav a[href="#/draft-room"]')), 'nor does having seen the draft room there put that one in it');
    if (quiet) { await q.evaluate(() => { location.hash = '#/auction-room'; }); await q.waitForTimeout(600); await up(q); const a2 = await au(); ok(a1 === 0 && a2 > 0, 'having seen the auction room on the preview doesn\'t put it in the live site\'s menu, a link opened there does', [a1, a2]); }
    await q.evaluate(() => localStorage.removeItem('dp_notes')); await visit(q, 'home'); ok(await q.evaluate(() => localStorage.getItem('dp_notes') === null), 'only once: what is deleted later stays deleted');
    await C.ctx.close(); }
  await browser.close(); server.closeAllConnections(); server.close();

  // ---- 7. what is published, from a small copy of the repository (nothing is fetched: terser is a stand-in)
  { const T = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-switch-')), g = (dir, ...a) => cp.execFileSync('git', ['-C', dir, '-c', 'user.name=test', '-c', 'user.email=test@example.invalid', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    try {
      const w = path.join(T, 'site'); fs.mkdirSync(w); for (const f of ['index.html', 'manifest.json', 'sw.js', 'shinylive-sw.js', 'assets', 'fa', 'prospects', 'tools/assemble_site.sh', 'tools/bundle_site.py', 'tools/old_css.py', 'tools/old_page.js']) fs.cpSync(path.join(ROOT, f), path.join(w, f), { recursive: true });
      fs.mkdirSync(path.join(w, 'data')); fs.writeFileSync(path.join(w, 'data/x.js'), '1');
      const bin = path.join(T, 'bin'); fs.mkdirSync(bin); fs.writeFileSync(path.join(bin, 'npx'), '#!/bin/bash\nout=""; files=()\nwhile [ $# -gt 0 ]; do case "$1" in -o|--output) out="$2"; shift;; *.js) [ -f "$1" ] && files+=("$1");; esac; shift; done\n[ -n "$out" ] && cat "${files[@]}" > "$out" || cat "${files[@]}"\n', { mode: 0o755 });
      g(w, 'init', '-q', '-b', 'site'); g(w, 'add', '-A'); g(w, 'commit', '-qm', 'one'); g(w, 'branch', 'preview'); g(w, 'remote', 'add', 'origin', 'file://' + w);
      const run = () => cp.execFileSync('bash', ['tools/assemble_site.sh', 'tools/bundle_site.py'], { cwd: w, encoding: 'utf8', env: Object.assign({}, process.env, { PATH: bin + ':' + process.env.PATH, PREVIEW_BRANCH: 'preview' }), stdio: ['ignore', 'pipe', 'pipe'] });
      run(); const root = fs.readFileSync(w + '/_site/index.html', 'utf8'), st = fs.readFileSync(w + '/_site/staging/index.html', 'utf8');
      ok(/app\.min\.js\?v=\w+/.test(root) && !/src="assets\/js\//.test(root) && /app\.css\?v=\w{10}/.test(root), 'the live site: one bundle and a style sheet, each with its version');
      const leads = (f) => fs.readFileSync(w + '/_site/assets/js/' + f, 'utf8').includes('window.dpGet = 1; m.innerHTML'); ok(leads('engine.js') && leads('app.js') && leads('pages-trade.js') && !leads('util.js'), 'the separate scripts it keeps lead an older page to the new one');
      ok(/location\.replace\('\.\.\/' \+ location\.search \+ location\.hash\)/.test(st) && /noindex/.test(st) && !fs.existsSync(w + '/_site/staging/data'), 'no changes to preview: /staging/ is one page that opens the live site');
      const st8 = (n) => fs.readFileSync(w + '/_site/staging/data/' + n + '.js', 'utf8'), two = (msg) => { g(w, 'add', 'data', 'tools', 'assets'); g(w, 'commit', '-qm', msg); g(w, 'checkout', '-q', 'site'); };
      for (const n of ['sim', 'values', 'radar']) fs.writeFileSync(path.join(w, 'data', n + '.js'), 'live:{"dates":["a","b"],"n":"' + n + '"}'); two('stored');
      g(w, 'checkout', '-q', 'preview'); fs.appendFileSync(w + '/assets/app.css', '\n/* x */\n'); fs.writeFileSync(w + '/tools/presim.js', 'require("fs").writeFileSync("data/sim.js", "preview:sim");'); fs.mkdirSync(w + '/data', { recursive: true });
      fs.writeFileSync(w + '/data/values.js', 'preview:{"dates":["a","b"]}'); fs.writeFileSync(w + '/data/radar.js', 'preview:{"dates":["a"]}'); two('two'); run();
      ok(/app\.min\.js\?v=/.test(fs.readFileSync(w + '/_site/staging/index.html', 'utf8')) && fs.existsSync(w + '/_site/staging/data/x.js'), 'the next change on the preview branch: /staging/ is a preview again');
      ok(st8('sim') === 'preview:sim' && /^preview/.test(st8('values')) && /^live/.test(st8('radar')) && !fs.existsSync(w + '/_site/staging/tools') && /^live/.test(fs.readFileSync(w + '/_site/data/sim.js', 'utf8')), 'the preview has its own odds, and its own histories when they go up to the same night', [st8('sim'), st8('values'), st8('radar')]);
      g(w, 'checkout', '-q', 'preview'); fs.writeFileSync(w + '/tools/presim.js', 'process.exit(1)'); two('three'); run(); ok(st8('sim') === 'window.DP=window.DP||{};\n', 'odds that can\'t be worked out there: none, so each device does it, never the live site\'s', st8('sim'));
      // the arrangement everybody's auction room opens in: set on the preview branch, it is there with the next deploy, on the preview only
      const CODE = 'R250a050g0', cfg = (x) => { fs.mkdirSync(w + '/config', { recursive: true }); fs.writeFileSync(w + '/config/league.json', JSON.stringify({ auctionLayout: x })); }, lay = (d) => (/"auctionLayout":\{[^}]*\}/.exec(fs.readFileSync(w + '/_site/' + d + 'data/league.js', 'utf8')) || [''])[0];
      cfg(''); fs.writeFileSync(w + '/data/league.js', 'window.DP=window.DP||{};\nDP.meta={"built":"x","cap":104.0};\n'); g(w, 'add', 'config'); two('a season');
      g(w, 'checkout', '-q', 'preview'); cfg('https://example.test/#/try-rooms?l=' + CODE); fs.copyFileSync(path.join(ROOT, 'tools/league_notes.py'), w + '/tools/league_notes.py'); g(w, 'add', 'config'); two('four'); run();
      ok(lay('staging/') === '"auctionLayout":{"l":"' + CODE + '"}' && !lay('') && !fs.existsSync(w + '/_site/staging/tools'), 'an auction room set on the preview branch opens there after a deploy, without a nightly run, and not on the live site', [lay('staging/'), lay('')]);
    } catch (e) { ok(false, 'the assembly runs', String(e.stderr || e.message).slice(0, 400)); } finally { fs.rmSync(T, { recursive: true, force: true }); } }
  console.log((n - bad) + '/' + n + ' checks of a release on devices that know the site passed (' + Math.round((Date.now() - t0) / 1000) + ' s)');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('  ✗ ' + e.message); process.exit(1); });
