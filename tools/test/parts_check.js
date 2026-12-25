// The published site in parts (tools/bundle_site.py): the auction room's code comes with its first page, not with the site,
// and the long texts (Rules & Methods, all the news) with theirs.
//   node tools/test/parts_check.js            the bundles put together, not minified (about 20 s)
//   node tools/test/parts_check.js --min      minified as on the real site (needs terser from the network)
// 1. a first visit fetches the app and not the auction; the menu and the search still list the auction's pages
// 2. tapping one, a link straight to one, the Offseason Planner: its code comes, once, and the page is the one a checkout
//    shows; the keyboard is on the new page; Back brings the old one back
// 3. a slow connection says so and doesn't pull somebody back who has gone on; no connection says so, and Try again works
//    a link to one card of a page of several parts opens there even when they are slow; asked for twice, the code runs once
// 4. a page opened before a release: the new code opens the new site once, never in circles
// 5. a device that has been in the auction room has the code before it is asked for
// 6. the parts come in any order
// 7. the league's room ("auctionLayout") comes with the builder's code: only where one is set, never on a phone or for who picked the draft room
'use strict';
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), kit = require('./ask_kit');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const ROOT = path.resolve(process.env.DP_ROOT || path.join(__dirname, '..', '..')), PORT = +(process.env.PORT || (process.argv.find((a) => /^--port=/.test(a)) || '=8361').split('=')[1]), AT = 'http://localhost:' + PORT + '/';
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-parts-'));
let n = 0, bad = 0;
const AT_RULE = 'fx-panel';
const ok = (c, m, more) => { n++; if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (c || more === undefined ? '' : ': ' + JSON.stringify(more).slice(0, 600))); };
fs.copyFileSync(path.join(ROOT, 'index.html'), path.join(D, 'index.html')); fs.cpSync(path.join(ROOT, 'assets'), path.join(D, 'assets'), { recursive: true });
const b = cp.spawnSync('python3', [path.join(__dirname, '..', 'bundle_site.py'), D].concat(process.argv.includes('--min') ? [] : ['--plain']), { encoding: 'utf8' });
console.log(b.stdout.trim() + b.stderr);
const PAGE = fs.readFileSync(path.join(D, 'index.html'), 'utf8'), PART = fs.existsSync(path.join(D, 'assets/auction.min.js')) ? fs.readFileSync(path.join(D, 'assets/auction.min.js'), 'utf8') : '', APP = (/app\.min\.js\?v=(\w+)/.exec(PAGE) || [])[1];
const next = (s) => s.split(APP).join('ffffffffff');   // the same site, a release later
const S = { slow: 0, late: 0, down: false, part: PART, page: PAGE, log: [] }, TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => {
  const f = decodeURIComponent(new URL(q.url, AT).pathname).slice(1) || 'index.html', p = path.join(/^data\//.test(f) ? ROOT : D, f), part = f === 'assets/auction.min.js';
  if (q.method !== 'HEAD') S.log.push(f); if (part && S.down) return q.socket.destroy();
  if (part && S.gone || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
  setTimeout(() => { r.writeHead(200, { 'content-type': TYPE[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(part ? S.part : f === 'data/league.js' && S.room ? fs.readFileSync(p, 'utf8') + '\nDP.meta.auctionLayout={"l":"R260a040s0"};' : f === 'index.html' ? S.page : S.page !== PAGE && f === 'assets/rest.min.js' ? next(fs.readFileSync(p, 'utf8')) : fs.readFileSync(p)); }, part ? S.slow : f === 'assets/rest.min.js' ? S.late : 0);
});
(async () => {
  const t0 = Date.now(); await new Promise((f) => server.listen(PORT, f)); const browser = await chromium.launch(), errs = [];
  const parts = () => S.log.filter((f) => f === 'assets/auction.min.js').length;
  const device = async (kept, opts) => {
    const c = await browser.newContext(Object.assign({ viewport: { width: 1200, height: 900 }, serviceWorkers: 'block' }, opts)); await c.route((u) => /^http/.test(u.protocol) && !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), (r) => r.abort());
    await c.addInitScript((o) => { if (!localStorage.getItem('dp_team')) Object.keys(o).forEach((k) => localStorage.setItem(k, o[k])); }, Object.assign({ dp_team: '"SPG"', dp_newlook: '{"done":1}', dp_aur_link: '1' /* (this device knows the auction room; a quiet one loads the page again: joined_check) */ }, kept));
    const p = await c.newPage(); kit(p, (d) => d.accept()); p.on('pageerror', (e) => errs.push(e.message.split('\n')[0])); return p;
  };
  const up = (p, sel) => p.waitForSelector('#main .foot', { state: 'attached', timeout: 20000 }).then(() => (sel ? p.waitForSelector(sel, { timeout: 8000 }) : 0)).then(() => true, () => false);
  // go to a page (or do what leads there) and wait until it is drawn
  const go = async (p, x, how) => { await p.evaluate(() => { const f = document.querySelector('#main .foot'); if (f) f.className = 'was'; }); await (how || (() => p.evaluate((h) => { location.hash = '#/' + h; }, x)))(); return up(p); };
  const h1 = (p) => p.evaluate(() => (document.querySelector('#main h1') || { innerText: '' }).innerText.trim()), text = (p) => p.evaluate(() => document.querySelector('#main').innerText);

  ok(b.status === 0 && APP && PART && !/src="assets\/js\//.test(PAGE) && !/<!-- \/?part:/.test(PAGE), 'the site is one file for the app and one for the auction');
  const all = JSON.parse(/window\.dpParts = (\{.*?\});/.exec(PAGE)[1]), list = all.auction.pages; ok(list.length >= 11 && list.includes('auction-room') && list.includes('auction-recap'), 'the auction has ' + list.length + ' pages', list); ok(all.about.pages.join() === 'rules,data', 'and the long texts are Rules & Methods and Data & Updates', all.about.pages);
  const about = () => S.log.filter((f) => f === 'assets/about.min.js').length;

  let p = await device(); await p.goto(AT); ok(await up(p) && !parts() && !about() && await p.evaluate(() => !window.DPA && !DP.AU), 'a first visit opens without the auction\'s code or the long texts');
  const menu = await p.evaluate((l) => { const m = JSON.stringify(DP.HUBS); return l.filter((r) => !m.includes('"' + r + '"') && r !== 'auction-teams'); }, list); ok(!menu.length, 'the menu has its pages', menu);
  await p.keyboard.press('/'); await p.keyboard.type('contract calls'); await p.waitForTimeout(500);
  ok(await p.evaluate(() => /Contract calls/.test(document.body.innerText)), 'and the search finds one'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  ok(!parts(), 'still without the code');
  // a tap
  await go(p, 'players'); await p.waitForTimeout(900); await p.evaluate(() => window.scrollTo(0, 600)); await p.waitForTimeout(400);
  ok(await go(p, 0, () => p.evaluate(() => { const a = document.createElement('a'); a.href = '#/auction-room'; a.textContent = 'x'; a.style.cssText = 'position:fixed;top:0'; document.querySelector('#main').append(a); a.focus(); a.click(); })) && parts() === 1 && /Auction room/.test(await h1(p)), 'a tap on the auction room: the code comes and the page is there', await h1(p));
  ok(await p.evaluate(() => scrollY === 0 && document.activeElement.tagName === 'H1' && document.querySelector('#nav a.on, #nav [aria-current]').getAttribute('href').includes('auction')), 'at its top, with the keyboard on its heading and the menu on it', await p.evaluate(() => [scrollY, document.activeElement.tagName]));
  await p.goBack(); await up(p, '#main table'); await p.waitForTimeout(800); ok(/Players/.test(await h1(p)) && await p.evaluate(() => scrollY > 300), 'Back: the page before, where it was', [await h1(p), await p.evaluate(() => scrollY)]);
  for (const r of ['auction-market', 'auction-plan', 'offseason']) await go(p, r); ok(parts() === 1, 'the other pages need nothing more');
  await p.context().close();

  // every page of it and the planner, straight from a link, next to the same page of a checkout (separate scripts)
  const whole = await device(); await whole.goto('file://' + path.join(ROOT, 'index.html')); await up(whole);
  { S.log = []; p = await device({ dp_newsTop: '"Traded cap space"' }); await p.goto(AT + '#/home'); await up(p); const nw = await p.evaluate(() => [document.querySelectorAll('#newscard li').length, DP.NEWS.length]); ok(nw[0] === 3 && nw[1] >= 10 && nw[1] < 40 && !about(), 'the Dashboard shows the newest news without the rest of it', nw);
    await go(p, 'data?at=' + AT_RULE); await p.waitForTimeout(1200); const y = await p.evaluate((i) => { const e = document.getElementById(i); return e ? Math.round(e.getBoundingClientRect().top) : null; }, AT_RULE); ok(y !== null && y > 0 && y < 700 && about() === 1, 'a link to one card of a page in it opens there', y);
    await go(p, 'data'); await go(whole, 'data'); const c = await Promise.all([p, whole].map((x) => x.evaluate(() => DP.NEWS.map((n) => n[1]).join('|')))); ok(c[0] === c[1] && c[0].length > 2000 && about() === 1, 'Data & Updates has all of it'); await p.context().close(); }
  const diff = []; let k = 0;
  for (const r of list.filter((x) => x !== 'auction-recap').concat('offseason?tab=auction', 'offseason', 'rules', 'data')) {
    k++; S.log = []; p = await device(); await p.goto(AT + '#/' + r); const a = await up(p); await p.waitForTimeout(500); await go(whole, r); await whole.waitForTimeout(700);
    // (some cards fill in a moment after the page: both get up to 8 s to say the same)
    let x, y; for (let i = 0; i < 16; i++) { x = (await text(p)).replace(/\s+/g, ' '); y = (await text(whole)).replace(/\s+/g, ' '); if (x === y) break; await p.waitForTimeout(500); }
    if (!a || parts() + about() !== 1 || x !== y) { let j = 0; while (x[j] === y[j]) j++; diff.push([r, a, parts(), x.length, y.length, x.slice(Math.max(0, j - 40), j + 80), y.slice(Math.max(0, j - 40), j + 80)]); } await p.context().close();
  }
  ok(!diff.length, k + ' pages opened from a link are the same as without parts', diff); await whole.context().close();
  // the prospect draft's room is a part of its own (docs/wip/DRAFT_ROOM.md): nobody loads it who hasn't opened it, a link brings it, and a practice runs on it
  const room = () => S.log.filter((f) => f === 'assets/draftroom.min.js').length; S.log = []; p = await device(); await p.goto(AT + '#/draft?tab=day'); await up(p); await p.waitForTimeout(6500); ok(!room() && await p.evaluate(() => !window.DPD && !DP.draftRoom && DP.draftQuiet() && !document.querySelector('#dd-room')), 'a device that never opened the draft room doesn\'t load it');
  await p.evaluate(() => { location.hash = '#/draft-room'; }); await p.waitForSelector('#dr-go', { timeout: 15000 }).catch(() => {}); ok(!!(await p.$('#dr-go')) && room() >= 1, 'a link to it brings its code'); await p.click('#dr-go'); await p.waitForSelector('#dr-top .drr-big', { timeout: 8000 }).catch(() => {}); ok(await p.evaluate(() => !!(DP.draftRoom && DP.draftBell && DP.draftRoom.now().v.status === 'live')), 'and a practice draft starts'); await p.context().close();

  // slow, and gone on meanwhile
  S.log = []; S.slow = 1500; p = await device(null, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await p.goto(AT); await up(p);
  await p.evaluate(() => { document.querySelector('#nav').classList.add('open'); location.hash = '#/auction-room'; }); await p.waitForTimeout(500);
  ok(/^Loading the page…$/.test((await text(p)).trim()) && await p.evaluate(() => !document.querySelector('#nav').classList.contains('open')), 'on a slow connection it says so, and the menu is closed', await text(p));
  await go(p, 'rules'); await p.waitForTimeout(1800); ok(/Rules|How/.test(await h1(p)) && parts() === 1, 'somebody who has gone on stays where they went', await h1(p));
  await p.evaluate(() => { location.hash = '#/auction-room'; }); await p.waitForTimeout(250); ok(/Auction room/.test(await h1(p)) && parts() === 1, 'and the code that came meanwhile is used'); await p.context().close(); S.slow = 0;

  // no connection
  S.log = []; S.down = true; p = await device(); await p.goto(AT); await up(p); await p.evaluate(() => { location.hash = '#/auction-room'; }); await p.waitForSelector('#part-again');
  ok(/couldn.t be loaded/.test(await text(p)), 'no connection: it says so', await text(p));
  await p.evaluate(() => { window.same = 1; }); await p.click('#part-again'); await p.waitForTimeout(600);
  // (WebKit asks a server that hangs up a second and third time by itself before it gives up)
  ok(await p.waitForSelector('#part-again', { timeout: 9000 }).then(() => 1, () => 0), 'trying again without one says so again', (await text(p)).slice(0, 80));
  await p.waitForTimeout(1200); ok(await p.evaluate(() => window.same === 1 && !sessionStorage.getItem('dp_fresh') && !!document.querySelector('#part-again')) && S.log.filter((f) => f === 'index.html').length === 1, 'and the site isn\'t opened again for it', [await p.evaluate(() => [window.same, sessionStorage.getItem('dp_fresh'), !!document.querySelector('#part-again')]), S.log.filter((f) => f === 'index.html').length]);
  ok(await go(p, 'players') && await up(p, '#main table'), 'the rest of the site goes on');
  await p.evaluate(() => { location.hash = '#/auction-room'; }); await p.waitForSelector('#part-again'); S.down = false; await p.click('#part-again'); ok(await up(p) && /Auction room/.test(await h1(p)), 'with a connection, Try again opens it'); await p.context().close();

  // an answer that takes longer than the page waits: it says so, and opens the page when the code comes after all
  S.log = []; S.slow = 2500; p = await device(); await p.goto(AT); await up(p); await p.evaluate(() => { DP.partWait = 600; location.hash = '#/auction-room'; }); await p.waitForSelector('#part-again');
  ok(!/Auction room/.test(await h1(p).catch(() => '')) && parts() === 1, 'no answer for too long: it says so'); ok(await p.waitForFunction(() => !document.querySelector('#part-again') && /Auction room/.test((document.querySelector('#main h1') || {}).textContent || ''), null, { timeout: 8000 }).then(() => 1, () => 0) && parts() === 1, 'and the page opens when the code comes late'); await p.context().close(); S.slow = 0;

  S.log = []; S.slow = 1800; p = await device(); await p.goto(AT); await up(p); await p.evaluate(() => { let v = DP.pages['auction-room']; window.ran = 0; Object.defineProperty(DP.pages, 'auction-room', { get: () => v, set: (x) => { window.ran++; v = x; } }); DP.partWait = 500; location.hash = '#/auction-room'; });
  await p.click('#part-again'); await p.waitForFunction(() => /Auction room/.test((document.querySelector('#main h1') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => 0); await p.waitForTimeout(1500); ok(parts() === 2 && await p.evaluate(() => window.ran === 1 && /Auction room/.test(document.querySelector('#main h1').textContent)), 'asked for twice, both answers come: the code runs once', [parts(), await p.evaluate(() => window.ran)]); await p.context().close(); S.slow = 0;
  S.late = 5000; p = await device(); await p.goto(AT + '#/data?at=' + AT_RULE, { waitUntil: 'commit' }); await p.waitForFunction(() => /^Loading the page/.test(document.querySelector('#main').innerText), null, { timeout: 4000 }).catch(() => 0); await p.evaluate(() => DP.render()); await up(p); await p.waitForTimeout(900); { const y = await p.evaluate((i) => { const e = document.getElementById(i); return e ? Math.round(e.getBoundingClientRect().top) : null; }, AT_RULE); ok(y !== null && y > 0 && y < 300, 'a link to one card opens there when a part of its page takes 5 seconds, also when newer rosters come meanwhile', y); } await p.context().close(); S.late = 0;

  // the site went to a version without that file (tools/go_live.sh back): an open page opens that one, once, where it was
  const html = () => S.log.filter((f) => f === 'index.html').length, gone = async (t) => { S.log = []; S.gone = 1; S.page = PAGE; p = await device(); await p.goto(AT); await up(p); S.page = t; await p.evaluate(() => { window.__old = 1; location.hash = '#/auction-room'; }); await p.waitForFunction(() => !window.__old, null, { timeout: 6000 }).catch(() => 0); };
  await gone(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')); ok(await up(p) && await p.evaluate(() => !window.__old && !window.dpParts) && /Auction room/.test(await h1(p)) && html() === 2, 'the code is gone from the site: the version that is there now opens, on the page asked for', html()); await p.context().close();
  await gone(PAGE); await p.waitForSelector('#part-again'); await p.waitForTimeout(700); ok(html() === 2 && /couldn.t be loaded/.test(await text(p)), 'and when that one lacks it too, it says so instead of opening again and again', html()); await p.context().close(); S.gone = 0;

  // a release in between: this page is the older app
  S.log = []; p = await device(); await p.goto(AT); await up(p); S.part = next(PART); S.page = next(PAGE).replace('app.min.js?v=ffffffffff', 'app.min.js?v=' + APP);
  await p.evaluate(() => { window.__old = 1; location.hash = '#/auction-room'; }); await p.waitForFunction(() => !window.__old, null, { timeout: 8000 }).catch(() => 0);
  ok(await up(p) && await p.evaluate(() => !window.__old && window.dpApp === 'ffffffffff') && /Auction room/.test(await h1(p)) && S.log.filter((f) => f === 'index.html').length === 2, 'a page from before a release opens the new site once, on the page asked for', S.log.filter((f) => /index|auction/.test(f))); await p.context().close();
  S.page = PAGE; S.log = []; p = await device(); await p.goto(AT); await up(p); await p.evaluate(() => { location.hash = '#/auction-room'; }); await p.waitForTimeout(2500);
  ok(/Auction room/.test(await h1(p)) && S.log.filter((f) => f === 'index.html').length === 2, 'while the old page is all there is to get, it isn\'t opened again and again', [await h1(p), S.log.filter((f) => /index|auction/.test(f))]); await p.context().close(); S.part = PART;

  S.log = []; p = await device({ dp_aur_in: '"http://localhost:1"' }); await p.goto(AT); await up(p); const early = parts(); await p.waitForTimeout(4600);
  ok(!early && parts() === 1 && await p.evaluate(() => !!DP.AU && !!document.querySelector('#main .foot')), 'a device that has been in the auction room has its code a few seconds after the first page'); await p.context().close();

  const real = errs.filter((e) => !/earlier version of the site/.test(e)); ok(!real.length, 'no page errors', real);
  // 6. the parts a page needs come in any order: each of them is there with nothing but the Dashboard before it, and a page made of several
  //    opens when any one of them is the last (the rooms to try came before the auction's rules on the real site, and "couldn't be loaded")
  for (const k of Object.keys(all)) {
    const a = await device(); await a.route('**/assets/*.min.js*', (r) => (r.request().url().includes('/app.min.js') || r.request().url().includes('/' + k + '.min.js') ? r.continue() : new Promise(() => {}))); await a.goto(AT, { waitUntil: 'domcontentloaded' }); await a.waitForFunction(() => window.DP && DP.E && DP.loadPart);
    const e0 = errs.length, got = await a.evaluate((x) => new Promise((f) => { DP.loadPart(x, f); setTimeout(() => f('no answer'), 9000); }), k); ok(got === true && errs.length === e0, 'the part "' + k + '" loads by itself', [got, errs.slice(e0)]); await a.context().close();
  }
  for (const [r, sel] of [['try-rooms', '.pz'], ['try-rooms?r=draft', '.rk-draft'], ['offseason', '#main .card'], ['auction-setup', '#main .card'], ['rules', '#main .card'], ['draft', '#main .card'], ['try-cards', '.lk-all[data-done]']]) for (const last of ['auction', 'rooms', 'rest', 'about']) {
    if (!all[last]) continue; const a = await device(), e0 = errs.length; await a.route('**/assets/' + last + '.min.js*', async (x) => { await new Promise((f) => setTimeout(f, 1800)); await x.continue(); });
    await a.goto(AT + '#/' + r, { waitUntil: 'domcontentloaded' }); const there = await up(a, sel); ok(there && errs.length === e0 && !/couldn.t be loaded/.test(await text(a)), r + ' opens when "' + last + '" comes last', [there, errs.slice(e0), (await text(a)).slice(0, 80)]); await a.context().close();
  }
  // the league's room: what is fetched for it, and what the first drawing of the room is
  { const seen = []; for (const [what, on, kept, opts] of [['none set', 0], ['one set', 1], ['one set, the draft room picked', 1, { dp_aur_desk: '{"layout":"draft"}' }], ['one set, a phone', 1, null, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]]) {
    S.room = on; S.log = []; const a = await device(kept, opts); await a.goto(AT + '#/auction-setup'); await up(a); await a.evaluate(() => { DP.AU.practice('SPG', { each: 3, openSecs: 300, ahead: 270 }); }); await a.evaluate(() => { window.first = ''; new MutationObserver(() => { const r = document.querySelector('.adr, .aur-lot'); if (r && !window.first) window.first = r.dataset.layout || 'phone'; }).observe(document.body, { childList: true, subtree: true }); location.hash = '#/auction-room'; });
    await a.waitForFunction(() => window.first, null, { timeout: 9000 }).catch(() => 0); await a.waitForTimeout(400); seen.push(what + ': ' + await a.evaluate(() => window.first + (document.querySelector('.amy') ? ' ' + document.querySelectorAll('.amy-i').length : '')) + ', ' + S.log.filter((f) => f === 'assets/rooms.min.js').length); await a.context().close(); } S.room = 0;
    ok(seen.join(' | ') === 'none set: draft, 0 | one set: league 2, 1 | one set, the draft room picked: draft, 0 | one set, a phone: phone, 0', 'the league\'s room: its code comes before the room is drawn, and only for who opens in it', seen); }
  await browser.close(); server.close(); fs.rmSync(D, { recursive: true, force: true });
  console.log((bad ? '❌ ' : '✅ ') + (n - bad) + '/' + n + ' checks of the site in parts passed (' + Math.round((Date.now() - t0) / 1000) + ' s)'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
