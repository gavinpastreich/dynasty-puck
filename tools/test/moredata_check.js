// The published site fetches part of the nightly data (data/more.js: career and season lines, the Radar's history, the draft
// class) right after its first page (tools/bundle_site.py). Does any page read some of it without waiting?
//   node tools/test/moredata_check.js            (about 40 s)      --pages=home,values  only these
// 1. start.js + more.js hold exactly what the separate files hold, and the values of all players come out the same without more.js
// 2. every page of the menu, with more.js held back: whoever touches a missing field is named, with the line of code
// 3. with it back: the pages that wait for it open, a card opened early waits for it, nothing is fetched twice,
//    a page loaded again comes back as it was left, and an old link says where its page went
'use strict';
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), vm = require('vm'), kit = require('./ask_kit'), K = require('./page_kit.js');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const ROOT = path.resolve(process.env.DP_ROOT || path.join(__dirname, '..', '..')), arg = (k) => (process.argv.find((a) => a.startsWith('--' + k + '=')) || '=').split('=').slice(1).join('=');
const PORT = +(process.env.PORT || arg('port') || 8371), AT = 'http://localhost:' + PORT + '/', ONLY = arg('pages').split(',').filter(Boolean);
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-more-')); let n = 0, bad = 0;
const ok = (c, m, more) => { n++; if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (c || more === undefined ? '' : ': ' + (typeof more === 'string' ? more : JSON.stringify(more)).slice(0, 3000))); };
fs.copyFileSync(path.join(ROOT, 'index.html'), D + '/index.html'); for (const x of ['assets', 'data']) fs.cpSync(path.join(ROOT, x), path.join(D, x), { recursive: true });
const b = cp.spawnSync('python3', [path.join(__dirname, '..', 'bundle_site.py'), D, '--plain'], { encoding: 'utf8' }); console.log((b.stdout + b.stderr).trim());
const S = { hold: true, log: [] }, TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' }, held = [];
const server = http.createServer((q, r) => {
  const f = decodeURIComponent(new URL(q.url, AT).pathname).slice(1) || 'index.html', p = path.join(D, f); S.log.push(f);
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
  const send = () => { r.writeHead(200, { 'content-type': TYPE[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(fs.readFileSync(p)); };
  if (f === 'data/more.js' && S.hold) held.push(send); else send();
});
// ---- 1. the same data, and the same values without the later part
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), files = [...HTML.matchAll(/<script src="(data\/[\w-]+\.js)"/g)].map((m) => m[1]);
const world = (list) => { const w = { console, setTimeout, Date, Math }; w.window = w; const c = vm.createContext(w); list.forEach((f) => vm.runInContext(fs.readFileSync(path.join(D, f), 'utf8'), c, f)); return (x) => vm.runInContext(x, c); };
ok(b.status === 0 && /data\/start\.js\?v=/.test(fs.readFileSync(D + '/index.html', 'utf8')), 'the data is published in two files', b.stdout);
const same = (x, y) => { try { require('assert').deepStrictEqual(x, y); return true; } catch (e) { return e.message.slice(0, 400); } }, J = (w) => JSON.parse(w('JSON.stringify(DP)'));
{ const a = J(world(files)), c = J(world(['data/start.js', 'data/more.js'])); delete c.dataMore; const r = same(c, a); ok(r === true, 'together they are the nightly data, to the last number (' + Object.keys(a).length + ' lists, ' + a.players.length + ' players)', r); }
{ const eng = ['assets/js/util.js', 'assets/js/engine.js'].filter((f) => fs.existsSync(path.join(D, f))), val = 'DP.E.init();JSON.stringify(DP.E.P.map(function(p){return [p.id,p.WAR,p.DV,p.surplus,p.projGP,p.prRank,p.age,(p.yWar||[]).slice()]}))';
  const g = 'var document={addEventListener:function(){},querySelector:function(){return null},getElementById:function(){return null},documentElement:{}},localStorage={getItem:function(){return null},setItem:function(){}},location={hash:"",pathname:"",search:""},navigator={};window.addEventListener=function(){};';
  const go = (l) => { const w = world([]); w(g); l.concat(eng).forEach((f) => w(fs.readFileSync(path.join(D, f), 'utf8'))); return JSON.parse(w(val)); };
  const a = go(files), c = go(['data/start.js']), r = same(c, a); ok(r === true && a.filter((p) => p[2] > 0).length > 300, 'every player is worth the same without the later part', r); }
const DCL = { waitUntil: 'domcontentloaded' };   // (while a World Juniors game is on, Home asks for the tournament's log at once, and that for more.js: 'load' waits for what is held back here)
(async () => {
  const t0 = Date.now(); await new Promise((f) => server.listen(PORT, f)); const browser = await chromium.launch(), errs = [];
  const device = async () => {
    const c = await browser.newContext({ viewport: { width: 1200, height: 900 }, serviceWorkers: 'block' }); await c.route((u) => /^http/.test(u.protocol) && !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), (r) => r.abort());
    await c.addInitScript(() => { localStorage.setItem('dp_team', '"SPG"'); localStorage.setItem('dp_newlook', '{"done":1}'); localStorage.setItem('dp_dr_link', '1'); /* (or the draft room's first visit opens the site anew) */ localStorage.setItem('dp_watch', '{"n8484801":{"n":"x"}}'); });
    const p = await c.newPage(); kit(p, (d) => d.accept()); p.on('pageerror', (e) => errs.push(e.message.split('\n')[0])); return p;
  };
  const up = (p) => p.waitForFunction(() => document.querySelector('#main .foot:not(.was)'), null, { timeout: 20000, polling: 60 }).then(() => true, () => false);
  const go = async (p, x) => { await p.evaluate((h) => { const f = document.querySelector('#main .foot'); if (f) f.className = 'was'; window.__at = h; location.hash = '#/' + h; }, x); return up(p); };
  // ---- 2. who reads what isn't there
  const gone = (() => { const a = J(world(['data/start.js'])).players, c = J(world(files)).players, o = {}; a.forEach((p, i) => { const k = Object.keys(c[i]).filter((x) => !(x in p)); if (k.length) o[p.id] = k; }); return o; })();
  const spy = (p) => p.addInitScript((gone) => {
    window.__reads = {}; const hit = (k) => { const L = (new Error().stack || '').split('\n').slice(3, 6).map((s) => s.replace(/^\s*at\s*/, '').replace(/\(?http:\/\/localhost:\d+\/assets\/(\w+)\.min\.js\?v=\w+/, '$1').replace(/\)$/, '')).join(' < '); const x = k + ' by ' + L; (window.__reads[x] = window.__reads[x] || new Set()).add(window.__at || location.hash); };
    const lay = (o, k, name) => { if (o && !Object.getOwnPropertyDescriptor(o, k)) Object.defineProperty(o, k, { configurable: true, enumerable: false, get() { hit(name || k); }, set(v) { Object.defineProperty(o, k, { value: v, writable: true, enumerable: true, configurable: true }); } }); };
    addEventListener('DOMContentLoaded', () => 0); let D; Object.defineProperty(window, 'DP', { configurable: true, get() { return D; }, set(v) { D = v; if (D.__spy) return; D.__spy = 1; Object.defineProperty(D, '__spy', { enumerable: false }); let P; Object.defineProperty(D, 'players', { configurable: true, enumerable: true, get() { return P; }, set(x) { P = x; P.forEach((p) => (gone[p.id] || []).forEach((k) => lay(p, k, 'p.' + k))); } }); lay(D, 'radar', 'DP.radar'); lay(D, 'draft', 'DP.draft'); let R; Object.defineProperty(D, 'prospects', { configurable: true, enumerable: true, get() { return R; }, set(x) { R = x; lay(R, 'draft' + (D.meta ? D.meta.season.slice(0, 4) : ''), 'last draft'); } }); } });
  }, gone);
  const first = await device(); await first.goto(AT, DCL); await up(first); S.log = [];
  const routes = ONLY.length ? ONLY : (await K.routes(first)).filter((r) => r !== 'styleguide');
  await first.context().close();
  const queue = ONLY.length ? routes.slice() : routes.concat(['team/ROO?view=season', 'team/ROO?view=strat', 'team/ROO?view=roster', 'matchup?view=try', 'draft?tab=day', 'draft?tab=mock', 'records?view=review', 'offseason?tab=auction', 'offseason?tab=contracts', 'cats?view=mine', 'trade']), wait = [], reads = {}, not = [];
  await Promise.all([0, 1, 2].map(async () => {
    const p = await device(); await spy(p); await p.goto(AT, DCL); await up(p);
    while (queue.length) {
      const r = queue.shift(); await p.evaluate((h) => { const f = document.querySelector('#main .foot'); if (f) f.className = 'was'; window.__at = h; location.hash = '#/' + h; }, r);
      const s = await p.waitForFunction(() => (document.querySelector('#main .foot:not(.was)') ? 'up' : /^Loading the page/.test(document.querySelector('#main').innerText.trim()) ? 'waits' : false), null, { timeout: 15000, polling: 60 }).then((h) => h.jsonValue(), () => 'nothing');
      if (s === 'waits') wait.push(r); else if (s !== 'up') not.push(r); else { await p.evaluate(() => window.scrollTo(0, 1e6)); await p.waitForTimeout(700); }
    }
    for (const [k, v] of await p.evaluate(() => Object.entries(window.__reads).map(([k, v]) => [k, [...v]]))) (reads[k] = reads[k] || new Set()), v.forEach((x) => reads[k].add(x)); await p.context().close();
  }));
  ok(!not.length, routes.length + ' pages open without it, or wait', not); console.log('    waiting for it: ' + wait.join(', '));
  // (Home and Team Hub count the World Juniors among the players a team owns: all of those are there; compared below)
  // (who the reader is comes from the error text, and only Chromium's names every function: asked there; the code is the same)
  const R = !/^(|chromium)$/.test(process.env.DP_BROWSER || '') ? [] : Object.entries(reads).filter(([k]) => !/< DP\.wjcRows /.test(k)).map(([k, v]) => k + '   on ' + [...v].slice(0, 6).join(', ')); ok(!R.length, 'none of the others reads what hasn\'t come', '\n      ' + R.join('\n      '));
  // ---- 3. and with it
  if (!ONLY.length) {
    S.log = []; const p = await device(); await p.goto(AT, DCL); await up(p); await p.waitForTimeout(400); ok(S.log.filter((f) => f === 'data/more.js').length === 1 && S.log.indexOf('data/more.js') > S.log.indexOf('assets/app.min.js'), 'it is asked for right after the first page');
    const whole = await device(); await whole.goto('file://' + path.join(ROOT, 'index.html')); await up(whole); const diff = [], tx = (x) => x.evaluate(() => { const w = [...document.querySelectorAll('#main .needs li')].filter((e) => /World Juniors/.test(e.textContent)); w.forEach((e) => { e.style.display = 'none'; }); const t = document.querySelector('#main').innerText.replace(/\s+/g, ' ').replace(/\b\d+[dhm] \d+[hms]\b/g, '~'); w.forEach((e) => { e.style.display = ''; }); return t; });
    // (the clocks of the rooms to try run on: ~. While the World Juniors are on, how our prospects did yesterday comes with the later part, on purpose: loadWjcLog)
    const both = async (r) => { await Promise.all([go(p, r), go(whole, r)]); let x, y; for (let k = 0; k < 12 && (k < 2 || x !== y); k++) { await p.waitForTimeout(450); [x, y] = await Promise.all([tx(p), tx(whole)]); } let i = 0;   // (photos and later columns: until both have them)
      while (i < x.length && x[i] === y[i]) i++; if (x !== y || x.length < 120) diff.push([r, x.length, y.length, x.slice(i - 30, i + 60), y.slice(i - 30, i + 60)]); };
    for (const r of ['home', 'values', 'trade', 'standings']) await both(r); ok(!diff.length, 'Home and three others are complete without it', diff); diff.length = 0;
    await p.evaluate(() => DP.openPlayer(DP.E.P.find((x) => /McDavid/.test(x.n)).id)); await p.waitForTimeout(300); const early = await p.evaluate(() => document.querySelector('#modal-body').innerText); held.splice(0).forEach((f) => f()); S.hold = false;
    await p.waitForFunction(() => /Edmonton Oilers/.test(document.querySelector('#modal-body').innerText), null, { timeout: 6000 }).catch(() => 0);
    const late = await p.evaluate(() => document.querySelector('#modal-body').innerText); ok(/McDavid/.test(late) && /Edmonton Oilers/.test(late), 'a player card opened before it came has everything once it is there', [early.slice(0, 120), late.slice(0, 200)]); await p.keyboard.press('Escape');
    for (const r of wait.concat('team/ROO?view=roster')) await both(r);
    ok(!diff.length && S.log.filter((f) => f === 'data/more.js').length === 1, 'the ' + wait.length + ' pages that waited and Team Hub are the ones a checkout shows, from one download', diff);
    // loaded again while it is on its way, longer than the first tries to scroll take: the page comes back as it was left
    const q = await device(), at = () => q.evaluate(() => [Math.round(scrollY), [...document.querySelectorAll('#main th[aria-sort$="ending"]')].map((t) => t.innerText.trim()).join()]); await q.goto(AT + '#/draft', DCL); await up(q); await q.waitForTimeout(500); const plain = await at();
    await q.evaluate(() => { const t = [...document.querySelectorAll('#main th[aria-sort]')].filter((x) => x.offsetWidth && !/ending/.test(x.getAttribute('aria-sort')))[2]; (t.querySelector('button') || t).click(); }); await q.waitForTimeout(200); await q.evaluate(() => scrollTo(0, 700)); await q.waitForTimeout(300); const left = await at();
    S.hold = true; await q.reload({ waitUntil: 'domcontentloaded' }); await q.waitForTimeout(1500); const shown = await tx(q); held.splice(0).forEach((f) => f()); await up(q); await q.waitForTimeout(400); const back = await at(); ok(/^Loading the page/.test(shown) && left[1] !== plain[1] && left[0] === 700 && back.join() === left.join(), 'a page loaded again that waits for it keeps its sorting and its place', [shown.slice(0, 40), plain, left, back]);
    // and an address from before the page moved still says where it went
    await q.evaluate(() => localStorage.setItem('dp_newlook', JSON.stringify({ done: 1, at: Date.now() - 864e5 }))); await q.goto(AT + '?again#/preview', { waitUntil: 'domcontentloaded' }); await q.waitForTimeout(400); held.splice(0).forEach((f) => f()); await up(q); await q.waitForTimeout(200); S.hold = false;
    const note = await q.evaluate(() => document.body.innerText.match(/Weekly Preview is part of [^.]+\./)); ok(note && await q.evaluate(() => location.hash) === '#/weekly?w=next', 'an old link to one of them says where the page went', note);
  }
  ok(!errs.length, 'no page errors', errs.slice(0, 5)); await browser.close(); server.closeAllConnections(); server.close(); fs.rmSync(D, { recursive: true, force: true });
  console.log((bad ? '❌ ' : '✅ ') + (n - bad) + '/' + n + ' checks of the data in two parts passed (' + Math.round((Date.now() - t0) / 1000) + ' s)'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
