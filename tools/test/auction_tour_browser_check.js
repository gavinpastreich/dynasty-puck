// node tools/test/auction_tour_browser_check.js [phone small laptop tablet sideways zoomed own ways real]   (needs Playwright; PORT=8877; about three minutes; SHOTS_DIR=folder keeps a picture of every step)
// "Show me around the auction room" (assets/js/auction-tour.js), by its link #/auction-room?show=1. On a phone with every task done by hand, on a
// very small one without doing any, on a laptop with the keyboard alone, on a tablet, a phone held sideways, a browser at 200%, and in a room somebody put together. At every step: the box
// is whole on the screen, something is ringed and not under the box, the keyboard is in the box, no word about what a player would cost, and no
// clock has moved. What the steps say comes from the auction's settings. Every way out leaves nothing behind and lets the clocks run. A kept
// practice auction is only replaced after a question. Then a real server: somebody signed in is asked first, nothing is sent to it, and every end leads back.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process'), K = require('./page_kit.js'), onAsk = require('./ask_kit');
const PORT = +process.env.PORT || 8877, REPO = path.resolve(__dirname, '../..'), T0 = Date.now(), LINK = '#/auction-room?show=1', errs = [];
let n = 0, bad = 0, proc = null; const ok = (c, m, x) => { n++; if (!c) { bad++; console.log('✗ ' + m + (x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 700))); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), step = (p) => p.evaluate(() => (window.DP && DP.showStep ? DP.showStep() : null));
const until = (p, f, a, ms) => p.waitForFunction(f, a, { timeout: ms || 12000 }).then(() => true, () => false);
const on = (p, k) => until(p, (k) => window.DP && DP.showStep && (k ? DP.showStep() === k : DP.showStep()) && document.querySelector('#shm-h'), k || '');
const start = async (p) => { await p.evaluate((h) => { location.hash = h; }, LINK); return on(p, 'up'); };
// the box, the rings (once they stand still), and what it says
const see = (p) => p.evaluate(async () => {
  const now = () => [...document.querySelectorAll('.shm-r, #showme section, .modal')].map((x) => Object.values(x.getBoundingClientRect().toJSON()).join()).join('|'); let a = now(), same = 0;
  for (let i = 0; i < 40 && same < 3; i++) { await new Promise((r) => setTimeout(r, 60)); const b = now(); same = a === b ? same + 1 : 0; a = b; }
  const s = document.querySelector('#showme section'), b = s.getBoundingClientRect(), R = [...document.querySelectorAll('#showme .shm-r')].filter((x) => !x.hidden).map((x) => x.getBoundingClientRect()), W = document.documentElement.clientWidth;
  const f = document.activeElement, t = document.querySelector('#toast'), tr = t && getComputedStyle(t).display !== 'none' && t.classList.contains('show') ? t.getBoundingClientRect() : null;
  return { k: DP.showStep(), whole: b.left >= 0 && b.top >= 0 && b.right <= W + 0.5 && b.bottom <= innerHeight + 0.5, rings: R.length, hit: R.some((r) => b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top), small: R.some((r) => r.width < 20 || r.height < 20), focus: !!(f && f.closest('#showme section')) || !!(f && f.closest('.modal')),
    toast: tr && tr.left < b.right && tr.right > b.left && tr.top < b.bottom && tr.bottom > b.top, box: [b.left, b.top, b.right, b.bottom].map(Math.round), ring: R.map((r) => [r.left, r.top, r.right, r.bottom].map(Math.round)), h: document.querySelector('#shm-h').textContent, t: document.querySelector('#shm-t').innerText, next: (document.querySelector('.shm-f [data-a=next], .shm-f [data-a=done]') || {}).textContent, mini: s.classList.contains('mini') ? document.querySelector('.shm-m').textContent : '', side: document.documentElement.scrollWidth - W };
});
const BAN = /project(ed|ion)|estimat|\bworth\b|likely|HQ expects|suggest|bargain|overpa|undefined|NaN|\bnull\b|!|—/i;
const good = (w, s, noRing) => {
  ok(s.whole && !s.hit && !s.small && s.side <= 0 && !s.toast, w + s.k + ': the box is whole and beside what is ringed', s); ok(s.focus, w + s.k + ': the keyboard is in the box', s);
  ok(noRing || s.rings > 0, w + s.k + ': something is ringed', s); ok(!BAN.test(s.h + ' ' + s.t + ' ' + s.mini), w + s.k + ': its words', s.h + ' / ' + s.t); ok(s.t.length < 380, w + s.k + ': short', s.t.length);
};
const clocks = (p) => p.evaluate(() => { const v = DP.AU.v; return { now: DP.AU.now(), left: v ? Math.min(...v.lots.map((l) => l.ends)) - DP.AU.now() : 0, n: v ? v.lots.length : 0, paused: !!(v && v.paused) }; });
const runs = async (p) => { const a = await clocks(p); await sleep(700); const b = await clocks(p); return b.now - a.now > 400 && !b.paused; };
const clean = (p) => p.evaluate(() => [!document.querySelector('#showme'), !document.body.classList.contains('showing'), !document.querySelector('[inert]'), !document.querySelector('.modal-bg.open')].every(Boolean));
const ringed = (sel) => { const z = [...document.querySelectorAll('#showme .shm-r')].filter((x) => !x.hidden).map((x) => x.getBoundingClientRect()); return [...document.querySelectorAll(sel)].filter((e) => { const r = e.getBoundingClientRect(), x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2; return r.width && z.some((q) => x > q.left && x < q.right && y > q.top && y < q.bottom); })[0]; };
// (the room doesn't take a press for a moment after a card has moved: .aur-wait)
const free = (p) => until(p, () => ![...document.querySelectorAll('.aur-wait')].some((e) => e.getClientRects().length), null, 4000);
const press = async (p, sel) => { await free(p); const h = await p.evaluateHandle(ringed, sel), e = h.asElement(); if (!e) return false; await e.click(); return true; };
const shot = async (p, name) => { if (process.env.SHOTS_DIR) await p.screenshot({ path: path.join(process.env.SHOTS_DIR, 'tour-' + name + '.png') }); };
const STEPS = 'up,bid,out,max,money,roster,nom,home,feed,bell';

// a way through: o.hand does the tasks with a finger or a mouse, o.keys with the keyboard, else they are skipped
async function walk(p, w, o) {
  ok(await on(p, 'up'), w + 'the link starts it'); const c0 = await clocks(p), steps = await p.evaluate(() => document.querySelectorAll('#showme select option').length); ok(steps === STEPS.split(',').length, w + 'ten steps', steps);
  const S = await p.evaluate(() => { const A = window.DPA, s = DP.AU.v.settings; return { open: s.openSecs / 60, bands: s.bands, min: A.fmtM(s.minBid), pct: s.htdPct, first: s.firstSeason, team: DP.U.teamName(DP.AU.me().t), prac: DP.AU.conn.mode, late: s.extSecs }; }), went = [], tab = async (sel) => { await free(p); for (let i = 0; i < 60; i++) { await p.keyboard.press('Tab'); if (await p.evaluate((q) => document.activeElement.matches(q), sel)) return true; } return false; };
  ok(S.prac === 'practice', w + 'on a practice auction', S); const go = async () => { const k = await step(p); if (o.keys) await p.keyboard.press('ArrowRight'); else await p.click('#showme .shm-f [data-a=next], #showme .shm-f [data-a=done]'); await until(p, (k) => DP.showStep() !== k, k); };
  for (;;) {
    const k = await step(p); if (!k || went.includes(k)) break; went.push(k); let s = await see(p); good(w, s, k === 'money' && o.own); await shot(p, o.name + '-' + went.length + '-' + k);
    if (k === 'up') ok(s.t.includes(S.open + ' minutes') && s.t.includes('24 hours') && s.t.includes(S.team), w + 'the clocks and the team are the room\'s own', s.t);
    if (k === 'bid') {
      const x = await p.evaluate(() => { const A = window.DPA, S = DP.AU.state(), id = (document.querySelector('.aur-lot[data-l], [data-l]') || { dataset: {} }).dataset.l, bs = DP.AU.v.lots.map((l) => [l.id, A.nextBid(S, l), A.fmtM(A.nextBid(S, l)), A.term(S, A.nextBid(S, l))]); return { id, bs }; });
      ok(x.bs.some((b) => s.t.includes(b[2] + ' is ' + b[3] + ' year')) && s.next === 'Skip', w + 'the next bid and its years, and a way on without it', s);
      ok(!!(await p.evaluateHandle(ringed, '[data-quick]')).asElement(), w + 'with the button it is about in the ring', s);
      if (o.hand) { const b0 = await clocks(p); ok(await press(p, '[data-quick]'), w + 'the button is there to press'); ok(await until(p, () => document.querySelector('#shm-h').textContent === 'You lead'), w + 'a bid is noticed', await see(p)); const b1 = await clocks(p); ok(b1.now === b0.now, w + 'and time still stands', [b0, b1]); }
      if (o.keys) { ok(await tab('[data-quick]'), w + 'Tab reaches the button on his card'); await p.keyboard.press('Enter'); ok(await until(p, () => document.querySelector('#shm-h').textContent === 'You lead'), w + 'Enter bids'); }
      if (o.hand || o.keys) { s = await see(p); good(w + 'after the bid, ', s); ok(s.next === 'Next' && s.focus, w + 'the box says so, and Next', s); }
    }
    if (k === 'out') ok(/bid more/.test(s.h) && await p.evaluate(() => DP.AU.v.lots.some((l) => l.by !== DP.AU.me().t && DP.AU.h.myTop(l, DP.AU.me().t) > 0)) && s.t.includes(S.late + ' seconds'), w + 'somebody has bid more, on the player the reader led', s);
    if (k === 'max' && (o.hand || o.keys)) {
      if (o.keys) { ok(await tab('[data-bidm]'), w + 'Tab reaches Max or other bid'); await p.keyboard.press('Enter'); } else ok(await press(p, '[data-bidm]'), w + 'Max or other bid is there to press');
      if (!o.own) {
        ok(await until(p, () => document.querySelector('#modal-bg.open') && document.querySelector('#showme section.mini')), w + 'his window opens, the box is a line beside it'); s = await see(p); good(w + 'his window: ', s, true); await shot(p, o.name + '-4-window');
        ok(await p.evaluate(() => { const b = document.querySelector('#showme section').getBoundingClientRect(), m = document.querySelector('.modal').getBoundingClientRect(); return b.bottom <= m.top || b.top >= m.bottom || b.left >= m.right || b.right <= m.left; }), w + 'not over the window', s);
        if (o.keys) { await p.keyboard.press('Escape'); ok(await until(p, () => !document.querySelector('#modal-bg.open')) && await step(p) === 'max', w + 'Escape closes the window, not the tour'); await sleep(200); await tab('[data-bidm]'); await p.keyboard.press('Enter'); await until(p, () => document.querySelector('#modal-bg.open')); }
      }
      const amt = (/([\d.]+), then “Set my max”/.exec((await see(p)).mini || s.t) || [])[1]; ok(+amt > 0, w + 'it names an amount', amt); await p.fill('#aur-bma', amt || '9'); await sleep(150);
      if (o.keys) { await tab('#aur-bmx'); await p.keyboard.press('Enter'); } else await p.click('#aur-bmx');
      ok(await until(p, () => !document.querySelector('#modal-bg.open') && /The room bids for you/.test(document.querySelector('#shm-h').textContent)), w + 'a max is noticed', await see(p)); s = await see(p); good(w + 'after the max, ', s); ok(s.t.includes('$' + amt + 'M'), w + 'and it says which', s.t);
    }
    if (k === 'money') { const x = await p.evaluate(() => { const A = window.DPA; return A.fmtM(A.capFor(DP.AU.state(), DP.AU.me().t, '')); }); ok(s.t.includes('up to ' + x + ' on one player') && s.t.includes(S.min + ' back'), w + 'the most to bid is the room\'s own number', [x, s.t]); }
    if (k === 'roster') ok(s.t.includes(S.first), w + 'the coming season by its name', s.t);
    if (k === 'nom' && (o.hand || o.keys)) {
      if (o.keys) { ok(await tab('[data-nom]'), w + 'Tab reaches Nominate'); await p.keyboard.press('Enter'); } else ok(await press(p, '#aur-nom [data-nom]'), w + 'Nominate is there to press');
      ok(await until(p, () => document.querySelector('#modal-bg.open #aur-nok')), w + 'the window to put him up'); await sleep(350); good(w + 'to put him up: ', await see(p), true); if (o.keys) { await p.focus('#aur-nok'); await p.keyboard.press('Enter'); } else await p.click('#aur-nok');
      ok(await until(p, () => document.querySelector('#shm-h').textContent === 'He is up'), w + 'a nomination is noticed', await see(p)); good(w + 'after it, ', await see(p));
    }
    if (k === 'home') ok(s.t.includes(S.pct + '%') && await p.evaluate(() => document.querySelector('[data-nomp=Y]').getAttribute('aria-pressed') === 'true'), w + 'the discount\'s percent, with "Yours" pressed', s.t);
    if (k === 'feed') ok(await p.evaluate(() => { const b = document.querySelector('[data-nomp=Y]'); return !b || !b.getClientRects().length || b.getAttribute('aria-pressed') !== 'true'; }), w + 'and let go again');
    if (k === 'bell') { ok(s.next === 'Done' && /The rules/.test(await p.innerText('.shm-x')), w + 'the last one ends it and names the rules', s); const c1 = await clocks(p); ok(c1.now === c0.now && c1.n >= c0.n, w + 'no clock has moved from the first step to the last, and nobody was sold', [c0, c1]); }
    if (k === 'bell' && o.keys) { await tab('#showme [data-a=done]'); await p.keyboard.press('Enter'); await until(p, () => !document.querySelector('#showme')); } else await go();
  }
  ok(went.join() === STEPS, w + 'every step, in order', went); ok(await until(p, () => !document.querySelector('#showme')) && await clean(p) && await runs(p), w + 'Done leaves nothing behind, and the clocks run'); const e = await clocks(p); ok(e.left > 40000, w + 'with time left on every clock', e);
}

(async () => {
  const B = await K.chromium.launch(), dev = async (o) => { const S = await K.open(Object.assign({ browser: B, team: 'ROO', first: 'rules' }, o)); S.page.setDefaultTimeout(15000); errs.push([o.w || '', S.errs]); return S; };
  // ---- the way through, on every kind of screen
  const ONLY = process.argv.slice(2), want = (x) => !ONLY.length || ONLY.includes(x);
  for (const o of [{ name: 'phone', phone: true, hand: 1 }, { name: 'small', phone: true, size2: { width: 320, height: 568 }, theme: 'light' }, { name: 'laptop', size: { width: 1280, height: 720 }, keys: 1 }, { name: 'tablet', size: { width: 768, height: 1024 }, theme: 'light' }, { name: 'sideways', phone: true, size2: { width: 844, height: 390 } }, { name: 'zoomed', size: { width: 683, height: 384 } }, { name: 'own', size: { width: 1366, height: 768 }, own: '&layout=mine&l=R262C262b038d038C250c050n0', hand: 1 }].filter((o) => want(o.name))) {
    const S = await dev(Object.assign({ w: o.name }, o)), p = S.page; if (o.size2) await p.setViewportSize(o.size2);
    await p.evaluate((h) => { location.hash = h; }, LINK + (o.own || '')); await walk(p, o.name + ': ', o); ok(await p.evaluate((own) => !/show=/.test(location.hash) && (!own || /layout=mine/.test(location.hash)), !!o.own), o.name + ': the address no longer starts it');

    if (o.name === 'phone') {
      // ---- the ways out, and Back through the steps
      const c = await clocks(p); await p.evaluate(() => { location.hash = '#/rules'; }); await K.settle(p); ok(await start(p), 'phone: again, on the practice auction that is there'); ok((await clocks(p)).n >= Math.min(c.n, 2), 'phone: the same one', c);
      await p.selectOption('#showme select', '4'); ok(await on(p, 'money'), 'phone: a step from the list'); await sleep(200); await p.click('#showme [data-a=back]'); ok(await on(p, 'max'), 'phone: Back'); good('phone, Back: ', await see(p));
      await p.click('#showme [data-a=end]'); ok(await clean(p) && await runs(p), 'phone: End tour'); await start(p); await p.keyboard.press('Escape'); ok(await until(p, () => !document.querySelector('#showme')) && await runs(p), 'phone: Escape');
      await p.evaluate(() => { location.hash = '#/rules'; }); await K.settle(p); await start(p); await p.evaluate(() => { location.hash = '#/standings'; }); ok(await until(p, () => !document.querySelector('#showme')) && await clean(p), 'phone: another page ends it');
      await start(p); await p.goBack(); ok(await until(p, () => !document.querySelector('#showme')) && await clean(p), 'phone: so does the browser\'s Back'); await start(p); await sleep(300); await p.reload(); await until(p, () => window.DP && DP.AU && DP.AU.v); await sleep(500);
      ok(await clean(p) && await p.evaluate(() => /auction-room$/.test(location.hash) && DP.AU.v.lots.length > 0), 'phone: a reload in the middle keeps the practice auction, without the tour'); await K.go(p, 'rules'); await p.evaluate(() => DP.U.store.set('aur_big', true)); await start(p); await sleep(200); const aside = await p.evaluate(() => DP.U.store.get('aur_big', null)); await p.reload(); await until(p, () => window.DP && DP.AU && DP.AU.v);
      ok(aside === false && await p.evaluate(() => DP.U.store.get('aur_big', null)) === true, 'phone: Big buttons, set aside for the tour, are on again after a reload in the middle', aside); await p.evaluate(() => DP.U.store.set('aur_big', false)); await sleep(100); await p.reload(); await until(p, () => window.DP && DP.AU && DP.AU.v); await K.go(p, 'rules'); await start(p);
      // ---- a practice auction that is over: asked first, and only then a new one
      await p.keyboard.press('Escape'); await until(p, () => !document.querySelector('#showme')); await p.evaluate(async () => { for (const l of DP.AU.v.lots.slice()) await DP.AU.act({ type: 'cm.void', lot: l.id }); return DP.AU.act({ type: 'cm.end' }); }); await until(p, () => DP.AU.v.status === 'done'); const id = await p.evaluate(() => DP.AU.v.id); await K.go(p, 'rules'); await p.evaluate((h) => { location.hash = h; }, LINK);
      ok(await until(p, () => document.querySelector('dialog.ask')) && /thrown away/.test(await p.innerText('dialog.ask')), 'phone: one that is over is only thrown away after a question'); await until(p, () => !document.querySelector('dialog.ask')); await sleep(400); ok(!(await step(p)) && await p.evaluate(() => DP.AU.v.id) === id, 'phone: "Not now" leaves it as it was');
    }
    if (o.name === 'laptop') {
      // ---- the settings say what the steps say
      const r = await p.evaluate(async () => { const a = await DP.AU.act({ type: 'cm.settings', patch: { openSecs: 300, extSecs: 60, htdPct: 0 } }); return a.ok || a.err; }); ok(r === true, 'laptop: settings changed', r); await K.go(p, 'rules'); await start(p); const s = await see(p), L = await p.evaluate(() => [...document.querySelectorAll('#showme option')].map((x) => x.textContent).join());
      ok(/5 minutes/.test(s.t) && !/Discount/.test(L), 'laptop: another clock and no discount: the steps know', [s.t, L]); await p.selectOption('#showme select', '2'); await on(p, 'out'); await sleep(300); ok(/60 seconds|1 minute/.test((await see(p)).t), 'laptop: and another late-bid time', (await see(p)).t);
      await p.setViewportSize({ width: 390, height: 800 }); await sleep(900); ok(!(await step(p)) || (await see(p)).whole, 'laptop: a window made narrow meanwhile');
    }
    await S.ctx.close();
  }

  // ---- the ways in: no team picked yet, a device that knows nothing of the room, and every link
  if (want('ways')) {
  { const S = await dev({ w: 'no team', team: null, phone: true }), p = S.page; await p.evaluate((h) => { location.hash = h; }, LINK); ok(await until(p, () => document.querySelector('#picker-bg.open')), 'no team picked: the picker first'); await p.click('#picker-teams button >> nth=3'); const go = await on(p, 'up');
    ok(go && await p.evaluate(() => DP.AU.me().t === DP.state.team), 'and the tour with that team', await p.evaluate(() => [DP.state.team, document.querySelector('#picker-bg').className])); await S.ctx.close(); }
  { const S = await dev({ w: 'quiet', quiet: true }), p = S.page, has = (q) => p.evaluate((q) => DP.jumpFind(q).some((x) => x.key === 'act:aurshow'), q); ok(!(await has('how do i bid')) && !(await has('tour')), 'a device without the room: the search box says nothing of it'); await K.go(p, 'tour'); ok(!(await p.$('#main a[href*="show=1"]')), 'nor Start Here');
    await p.goto(p.url().split('#')[0] + LINK); ok(await on(p, 'up'), 'and the link starts the tour there too'); await p.keyboard.press('Escape'); await S.ctx.close(); }
  { const S = await dev({ w: 'ways in', phone: true }), p = S.page, A = '#main a[href="' + LINK + '"]'; for (const r of ['auction-room', 'auction-rules', 'auction-setup?practice=1', 'tour']) { await K.go(p, r); ok(await p.locator(A).first().isVisible(), 'the way in on ' + r); }
    for (const q of ['how do i bid', 'how to bid', 'show me around auction']) ok(await p.evaluate((q) => (DP.jumpFind(q)[0] || {}).key === 'act:aurshow', q), 'the search box: ' + q); ok(await p.evaluate(() => DP.jumpFind('show me around')[0].key === 'act:showme'), 'the site\'s own tour by its name');
    await K.go(p, 'auction-room'); await p.locator(A).first().click(); ok(await on(p, 'up'), 'pressed on the room\'s first page'); await p.keyboard.press('Escape'); await sleep(300); await p.evaluate(() => { const d = document.querySelector('.aur-try'); if (d) d.open = true; }); ok(await p.locator('.aur-try a[href="' + LINK + '"]').isVisible(), 'and beside Things to try'); await S.ctx.close(); }
  }

  // ---- signed in to a real auction
  if (want('real')) {
  const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-auction-tour-')), URL0 = 'http://localhost:' + PORT; let out = '';
  proc = spawn('node', [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '200'], { stdio: ['ignore', 'pipe', 'pipe'] }); proc.stdout.on('data', (d) => { out += d; }); proc.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 300 && !/SETUP KEY: (\S+)/.test(out); i++) await sleep(100);
  const key = (/SETUP KEY: (\S+)/.exec(out) || [])[1]; if (!key) throw new Error('the auction server did not start: ' + out.slice(-400));
  const sent = [], asked = []; let yes = false;
  const mk = async (size, phone) => { const c = await B.newContext({ viewport: size, isMobile: !!phone, hasTouch: !!phone, serviceWorkers: 'block' }), p = await c.newPage(), E = []; errs.push(['server', E]); p.setDefaultTimeout(15000); p.on('pageerror', (e) => E.push(e.message)); p.on('request', (r) => { if (r.method() === 'POST' && /\/api\//.test(r.url())) sent.push(r.url().replace(URL0, '')); }); onAsk(p, (d) => { asked.push(d.message()); return yes ? d.accept() : d.dismiss(); }); return p; };
  const cm = await mk({ width: 1280, height: 900 }); yes = true; await cm.goto(URL0 + '/#/auction-setup?setup=1'); await cm.waitForSelector('#aur-scalls'); await cm.waitForFunction(() => document.querySelector('#aur-surl').value); await cm.fill('#aur-skey', key); await cm.fill('#aur-scp', 'commish-pass-1'); await cm.click('#aur-sf button.btn.primary'); await cm.waitForSelector('.aur-pw');
  const pws = await cm.$$eval('#modal-body tr', (rs) => rs.map((r) => [r.cells[0].textContent.trim(), r.cells[1].textContent.trim()])); await cm.click('text=Done'); const act = (a) => cm.evaluate((x) => DP.AU.act(x).then((r) => (r.ok ? '' : r.err)), a);
  await act({ type: 'cm.settings', patch: { sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } } }); ok((await act({ type: 'cm.start', force: true })) === '', 'the real auction is open'); const T = await cm.evaluate(() => DP.AU.v.teams.filter((x) => x.money > 1500).map((x) => [x.t, x.name]));
  ok((await cm.evaluate((t) => { const x = Object.values(DP.AU.pool)[0]; return DP.AU.act({ type: 'cm.nominate', pid: x.id, team: t, bid: 100 }).then((r) => r.ok || r.err); }, T[1][0])) !== undefined, 'somebody is up in it');
  for (const phone of [false, true]) {
    const w = 'signed in, ' + (phone ? 'phone: ' : 'laptop: '), p = await mk(phone ? { width: 390, height: 844 } : { width: 1366, height: 768 }, phone), t = T[0]; yes = false; await p.goto(URL0 + '/#/auction-setup'); await p.waitForSelector('#aur-lt'); await p.selectOption('#aur-lt', t[0]); await p.fill('#aur-lp', pws.find((x) => x[0] === t[1])[1]); await p.click('#aur-lf2 button'); await p.waitForFunction(() => DP.AU.live === 'live');
    const who = () => p.evaluate(() => { const c = DP.AU.conn; return [c.mode, c.token || '', c.me && c.me.t, DP.AU.live].join(); }), was = await who(), log = await cm.evaluate(() => DP.AU.seq); asked.length = 0;
    await p.evaluate((h) => { location.hash = h; }, LINK); for (let i = 0; i < 80 && !asked.length; i++) await sleep(100); await sleep(700); ok(/practice auction/.test(asked[0] || '') && asked.length === 1, w + 'asked first', asked); ok(!(await step(p)) && await who() === was, w + '"Not now" leaves everything as it was', [was, await who()]);
    yes = true; sent.length = 0; await p.evaluate(() => { location.hash = '#/auction-rules'; }); await sleep(300); ok(await start(p), w + 'yes: it starts'); ok(/^practice/.test(await who()), w + 'in the practice room', await who()); await p.click('#showme [data-a=next]'); await on(p, 'bid'); await sleep(300); ok(await press(p, '[data-quick]') && await until(p, () => document.querySelector('#shm-h').textContent === 'You lead'), w + 'a bid counts there');
    while (await step(p) !== 'bell') { const k = await step(p); await p.click('#showme [data-a=next]'); await until(p, (k) => DP.showStep() !== k, k); } const s = await see(p); ok(/back to the real auction/.test(s.t) && s.whole && !s.hit, w + 'the last step says where Done leads', s); await shot(p, 'real-' + (phone ? 'phone' : 'laptop')); await p.click('#showme [data-a=done]');
    ok(await until(p, () => DP.AU.live === 'live') && await who() === was && await clean(p), w + 'Done: back, signed in as before', [was, await who()]); await p.evaluate(() => { location.hash = '#/auction-rules'; }); await sleep(300); await start(p); await p.keyboard.press('Escape'); ok(await until(p, () => DP.AU.live === 'live') && await who() === was, w + 'Escape as well');
    await p.evaluate(() => { location.hash = '#/auction-rules'; }); await sleep(300); await start(p); await p.evaluate(() => { location.hash = '#/standings'; }); ok(await until(p, () => !document.querySelector('#showme')) && await until(p, () => DP.AU.conn.mode === 'server'), w + 'and leaving by a link', await who());
    ok(!sent.some((x) => /\/api\/act/.test(x)) && await cm.evaluate(() => DP.AU.seq) === log, w + 'nothing pressed in the tour went to the real auction', sent);
    await start(p); await p.selectOption('#showme select', '9'); await on(p, 'bell'); await sleep(300); await p.click('#showme [data-a=stay]'); await sleep(500); ok(await clean(p) && /^practice/.test(await who()) && await runs(p), w + '"Go on practicing" stays'); await p.locator('[data-auback]').first().click(); ok(await until(p, () => DP.AU.live === 'live') && await who() === was, w + 'with the way back at the top'); await p.context().close();
  }
  await new Promise((r) => { proc.once('exit', r); proc.kill(); }); fs.rmSync(DIR, { recursive: true, force: true });   // (it saves once more as it goes)
  }
  const E = errs.filter((x) => x[1].length); ok(!E.length, 'no errors in the console', E);
  await B.close();
  console.log((bad ? '❌ ' : '✅ ') + (n - bad) + '/' + n + ' checks: Show me around the auction room (' + Math.round((Date.now() - T0) / 1000) + ' s)'); process.exit(bad ? 1 : 0);
})().catch((e) => { if (proc) proc.kill(); console.log('✗ it stopped: ' + (e.stack || e)); process.exit(1); });
