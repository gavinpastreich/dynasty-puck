// The site without a connection (sw.js): what was opened before still opens, and what can't says so.
//   node tools/test/offline_check.js            about 40 s
// Built like the published site (tools/bundle_site.py, not minified) and served under /dynasty-puck/ from this machine. The
// site itself turns the worker on only over https, so the check does it the same way by hand.
// 1. one visit is enough: the home page, then no connection, and it opens again with the same numbers
// 2. every page of the menu opens from there: drawn, or a plain word that it needs the internet; no page errors
// 3. a connection that hangs (a rink with one bar): the saved copy after a few seconds
// 4. the site itself is out of order (an error page from GitHub): the saved copy too; a browser that can't open its saved
//    files at all: straight from the internet
// 5. the connection is back: tonight's numbers right away
// 6. a part of the site that came with the second try is kept under the name the next visit asks for
'use strict';
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), kit = require('./ask_kit');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const ROOT = path.resolve(process.env.DP_ROOT || path.join(__dirname, '..', '..')), PORT = +(process.env.PORT || (process.argv.find((a) => /^--port=/.test(a)) || '=8362').split('=')[1]), BASE = '/dynasty-puck/', AT = 'http://localhost:' + PORT + BASE;
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-offline-')); let n = 0, bad = 0;
const ok = (c, m, more) => { n++; if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (c || more === undefined ? '' : ': ' + JSON.stringify(more).slice(0, 900))); };
['index.html', 'sw.js', 'manifest.json'].forEach((f) => fs.copyFileSync(path.join(ROOT, f), path.join(D, f))); fs.cpSync(path.join(ROOT, 'assets'), path.join(D, 'assets'), { recursive: true }); fs.cpSync(path.join(ROOT, 'data'), path.join(D, 'data'), { recursive: true });
const b = cp.spawnSync('python3', [path.join(__dirname, '..', 'bundle_site.py'), D, '--plain'], { encoding: 'utf8' }); if (b.status) console.log(b.stdout + b.stderr);
{ const f = path.join(D, 'index.html'), v = require('crypto').createHash('sha1').update(fs.readFileSync(path.join(D, 'assets/app.css'))).digest('hex').slice(0, 10); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('href="assets/app.css"', 'href="assets/app.css?v=' + v + '"')); }   // (stamp_css in tools/assemble_site.sh)
const S = { mode: 'up', built: null }, TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => {
  if (S.mode === 'down') return q.socket.destroy(); if (S.mode === 'hang') return; if (S.mode === 'sick') { r.writeHead(503); return r.end('Service Unavailable'); }
  const f = decodeURIComponent(new URL(q.url, AT).pathname).replace(BASE, '') || 'index.html', p = path.join(D, f);
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
  let t = fs.readFileSync(p); if (f === 'data/start.js' && S.built) t = t.toString().replace(/(["']?built["']?\s*:\s*)"2[^"]*"/, '$1"' + S.built + '"');
  r.writeHead(200, { 'content-type': TYPE[path.extname(p)] || 'application/octet-stream', 'cache-control': 'max-age=0' }); r.end(t);
});
(async () => {
  const t0 = Date.now(); await new Promise((f) => server.listen(PORT, f)); const browser = await chromium.launch(), errs = [];
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await c.addInitScript(() => { if (!localStorage.getItem('dp_team')) { localStorage.setItem('dp_team', '"SPG"'); localStorage.setItem('dp_newlook', '{"done":1}'); } });
  const p = await c.newPage(); kit(p, (d) => d.accept()); // (Safari's engine reports a file the saved copy doesn't have as a page error, in two lines: the check of each page covers it)
  p.on('pageerror', (e) => { const m = e.message.split('\n')[0]; if (!/^(TypeError: )?Load failed$|^\/localhost:\d+\/dynasty-puck\/(?:data\/[\w/]+\.js|assets\/\w+\.min\.js|sheet\/index\.json)(\?v=[\w%.&=-]*?)?\.?$/.test(m)) errs.push(m); });
  await p.route((u) => /^http/.test(u.protocol) && u.hostname !== 'localhost', (r) => r.abort());
  const up = (ms) => p.waitForSelector('#main .foot', { state: 'attached', timeout: ms || 20000 }).then(() => true, () => false), cut = (m) => { S.mode = m; server.closeAllConnections(); };
  const h1 = () => p.evaluate(() => (document.querySelector('#main h1') || { innerText: '' }).innerText.trim());

  await p.goto(AT); await up(); await p.evaluate(() => DP.offlineOn(1500)); await p.waitForTimeout(3500);
  const first = await p.evaluate(() => document.querySelector('#main').innerText.length), kept = await p.evaluate(() => caches.open('dp-v1').then((x) => x.keys()).then((k) => k.map((r) => r.url.replace(/^.*dynasty-puck\//, ''))));
  cut('down'); await p.goto(AT).catch(() => 0); ok(await up() && Math.abs(await p.evaluate(() => document.querySelector('#main').innerText.length) - first) < first * 0.1, 'one visit, then no connection: the home page opens as it was', { kept });
  const routes = await p.evaluate(() => [...new Set(DP.NAV.flatMap((g) => g[1] ? [].concat(...[g[1]].flat(1)) : []).filter((x) => typeof x === 'string' && DP.pages[x]))]).catch(() => []), all = routes.length ? routes : await p.evaluate(() => Object.keys(DP.pages));
  const odd = [], needs = []; for (const r of all.filter((x) => !/^(app|fx)(-|$)/.test(x))) {
    await p.evaluate((h) => { const f = document.querySelector('#main .foot'); if (f) f.className = 'was'; location.hash = '#/' + h; }, r);
    const drawn = await p.waitForFunction(() => document.querySelector('#main .foot') || /couldn't be loaded|needs the internet/.test(document.querySelector('#main').innerText), null, { timeout: 9000 }).then(() => true, () => false); await p.waitForTimeout(150);
    const t = await p.evaluate(() => document.querySelector('#main').innerText); if (/needs the internet|couldn't be loaded/.test(t)) needs.push(r); else if (!drawn || t.length < 150 || /undefined|NaN|Loading the page/.test(t)) odd.push([r, drawn, t.length, t.slice(0, 80)]);
  }
  // the cards that fetch a file of their own (game logs, shot numbers, career lines): not one left on "Loading…"
  const id = await p.evaluate(() => { const g = DP.players.filter((x) => x.gm === 'SPG' && !x.mnr), s = g.filter((x) => !/G/.test(x.pos || x.p || ''))[0], k = g.filter((x) => /^G/.test(x.pos || x.p || ''))[0]; return [s, k].filter(Boolean).map((x) => x.id); }), stuck = [];
  for (const r of all.filter((x) => !/^(app|fx|auction)(-|$)/.test(x)).concat(id.map((x) => 'player/' + x), 'team/ROO', 'matchup?view=try', 'records?view=review', 'draft?tab=day')) {
    await p.evaluate((h) => { const f = document.querySelector('#main .foot'); if (f) f.className = 'was'; location.hash = '#/' + h; }, r); await up(9000);
    await p.evaluate(async () => { document.querySelectorAll('#main details:not([open]) > summary').forEach((x) => x.click()); for (let y = 0; y < document.body.scrollHeight; y += 1500) { scrollTo(0, y); await new Promise((f) => setTimeout(f, 25)); } });
    const w = () => p.evaluate(() => [...document.querySelectorAll('#main *')].filter((e) => !e.children.length && e.getClientRects().length && /^(Loading|Working|Fetching|Simulating)|(…|\.\.\.)$/.test(e.textContent.trim()) && /load|fetch|work|simul|comput/i.test(e.textContent)).map((e) => e.textContent.trim().slice(0, 60)));
    let x = await w(); for (let i = 0; i < 12 && x.length; i++) { await p.waitForTimeout(500); x = await w(); } if (x.length) stuck.push([r].concat(x.slice(0, 3)));
  }
  ok(id.length === 2 && !stuck.length, 'no card is left loading', stuck);
  console.log('    ' + all.length + ' pages; needing the internet: ' + (needs.join(', ') || 'none')); ok(!odd.length, 'every page opens without a connection, or says that it needs one', odd);
  ok(needs.every((r) => /^(auction-|try-rooms)/.test(r)), 'only the auction room\'s pages need one', needs);
  ok(!errs.length, 'no page errors', errs.slice(0, 4));
  cut('hang'); const t1 = Date.now(); await p.goto(AT + '#/standings', { timeout: 60000 }).catch(() => 0); await p.reload({ timeout: 60000, waitUntil: 'commit' }).catch(() => 0); const got = await up(45000), took = Math.round((Date.now() - t1) / 1000); ok(got && /Standings/.test(await h1()), 'a connection that hangs: the saved copy opens (' + took + ' s)');
  cut('sick'); await p.goto(AT + '?sick#/rules').catch(() => 0); await p.goto(AT + '#/standings').catch(() => 0); ok(await up(15000) && /Standings/.test(await h1()), 'the site answers with an error: the saved copy opens', await p.evaluate(() => document.body.innerText.slice(0, 60)));
  { const on = {}, w = { self: { addEventListener: (k, f) => { on[k] = f; }, location: { origin: 'https://x.y' } }, caches: { open: () => Promise.reject(new Error('UnknownError')) }, fetch: () => Promise.resolve('from the internet'), URL, setTimeout, clearTimeout, Promise }; require('vm').runInNewContext(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), w);
    const a = await new Promise((f) => on.fetch({ request: { method: 'GET', url: 'https://x.y/a.js' }, respondWith: (x) => x.then(f, (e) => f(e.message)) })); ok(a === 'from the internet', 'a browser that can\'t open its saved files still gets the site', a); }
  { const on = {}, had = new Map([['https://x.y/assets/rest.min.js?v=old', 1]]), nm = (r) => r.url || r, w = { self: { addEventListener: (k, f) => { on[k] = f; }, location: { origin: 'https://x.y' } }, caches: { open: () => Promise.resolve({ put: async (r, x) => { had.set(nm(r), x); }, match: async (r) => had.get(nm(r)), keys: async () => [...had.keys()].map((url) => ({ url })), delete: async (r) => had.delete(nm(r)) }) }, fetch: () => Promise.resolve({ ok: true, status: 200, type: 'basic', clone: () => 'code' }), URL, setTimeout, clearTimeout, Promise }; require('vm').runInNewContext(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), w);
    await new Promise((f) => on.fetch({ request: { method: 'GET', url: 'https://x.y/assets/rest.min.js?v=new&try=1' }, respondWith: (x) => x.then(f, f) })); await new Promise((f) => setTimeout(f, 50)); ok([...had.keys()].join() === 'https://x.y/assets/rest.min.js?v=new', 'a part that came with the second try is kept under its own name, for the next visit', [...had.keys()]); }
  S.built = '2031-01-02T03:04:05Z'; cut('up'); await p.reload(); await up(); ok(await p.evaluate(() => DP.meta.built) === S.built, 'the connection is back: tonight\'s numbers right away', await p.evaluate(() => DP.meta.built));
  await browser.close(); server.closeAllConnections(); server.close(); fs.rmSync(D, { recursive: true, force: true, maxRetries: 4 });
  console.log((n - bad) + '/' + n + ' offline checks passed in ' + Math.round((Date.now() - t0) / 1000) + ' s'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
