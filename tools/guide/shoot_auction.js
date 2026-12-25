// Screenshots for the auction quick guide (tools/guide/build_auction_guide.py runs this).
//   node tools/guide/shoot_auction.js <outdir>     PORT=8961 by default; needs Playwright (PW_PATH to point at it)
// Starts its own auction server on a throwaway folder, sets up an auction from HQ's data, signs two managers in on phones
// and the commissioner on another, plays a few moves and captures each card. No password or key is ever on screen in a
// shot: the setup and password lists are never captured, and the sign-in form is captured empty.
const onAsk = require('../test/ask_kit');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const REPO = path.resolve(__dirname, '../..'), OUT = path.resolve(process.argv[2] || 'shots'), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-aqg-'));
const PORT = +process.env.PORT || 8961, URL0 = 'http://localhost:' + PORT, PRICES = require('../test/auction_bots').prices();
let srv = null;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  srv = spawn('node', [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '200'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 300 && !/SETUP KEY: (\S+)/.test(out) && srv.exitCode === null; i++) await new Promise((r) => setTimeout(r, 100));
  if (!/SETUP KEY: (\S+)/.test(out)) throw new Error('the auction server did not start: ' + (out.trim() || 'no output in 30 seconds'));
  const key = /SETUP KEY: (\S+)/.exec(out)[1], browser = await chromium.launch();
  const PHONE = { width: 390, height: 844 };
  const phone = async (o) => {
    const ctx = await browser.newContext(Object.assign({ viewport: PHONE, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block', timezoneId: 'America/New_York' }, o || {}));
    const pg = await ctx.newPage(); pg.setDefaultTimeout(12000); onAsk(pg, (d) => d.accept(d.defaultValue())); return pg;
  };
  const go = async (pg, r, sel) => { await pg.evaluate((x) => { location.hash = '#/' + x; }, r); await pg.waitForSelector(sel); await pg.waitForTimeout(300); };
  const until = (pg, fn, arg) => pg.waitForFunction(fn, arg, { timeout: 9000 });
  const act = async (pg, a) => { const r = await pg.evaluate((x) => DP.AU.act(x), a); if (r && r.ok === false) console.log('  ! ' + a.type + ': ' + r.err); return r; };
  // one element, at most h CSS pixels of it (from y0 down; pad = with that much of its card around it), with the site's fixed bars and pop-ups out of the way
  const shot = async (pg, sel, name, h, y0, pad) => {
    const el = typeof sel === 'string' ? pg.locator(sel).first() : sel;
    await pg.evaluate((inModal) => document.querySelectorAll('body *').forEach((e) => { const p = getComputedStyle(e).position; if (p === 'sticky') e.style.position = 'static'; else if (p === 'fixed' && !(inModal && e.id === 'modal-bg')) { e.dataset.v = 1; e.style.visibility = 'hidden'; } }), sel === '#modal-body');
    await el.scrollIntoViewIfNeeded(); await pg.waitForTimeout(250);
    const b = await el.evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; });
    const g = pad || 0, c = { x: Math.max(0, b.x - g), y: b.y + (y0 || 0) - g, width: Math.min(b.w + 2 * g, 390), height: Math.min(b.h - (y0 || 0), h || 1e5) + 2 * g };
    await pg.screenshot({ path: path.join(OUT, name + '.png'), clip: c, fullPage: true });
    await pg.evaluate(() => document.querySelectorAll('[data-v]').forEach((e) => { e.style.visibility = ''; delete e.dataset.v; }));
    console.log('shot', name, Math.round(c.width) + 'x' + Math.round(c.height));
  };
  const tryShot = (...a) => shot(...a).catch((e) => { console.log('  ! ' + a[2] + ': ' + e.message.split('\n')[0]); });

  const cm = await phone({ viewport: { width: 1280, height: 900 }, hasTouch: false, isMobile: false }); // set up on a computer, then used at phone width
  await cm.goto(URL0 + '/#/auction-setup?setup=1'); await cm.waitForSelector('#aur-scalls'); await until(cm, () => document.querySelector('#aur-surl').value);
  await cm.fill('#aur-skey', key); await cm.fill('#aur-scp', 'guide-shots-only'); await cm.click('#aur-sf button.btn.primary'); await cm.waitForSelector('.aur-pw');
  const pws = await cm.$$eval('#modal-body tr', (rs) => rs.map((r) => [r.cells[0].textContent.trim(), r.cells[1].textContent.trim()]));
  await cm.click('text=Done'); await cm.setViewportSize(PHONE);
  const st = await cm.evaluate((V) => ({ teams: DP.AU.v.teams.map((x) => [x.t, x.name, x.money]), calls: DP.AU.v.calls.map((c) => ({ id: c.id, t: c.t, n: c.n, kind: c.kind })), pool: Object.values(DP.AU.pool).filter((p) => V[p.id] >= 100).sort((a, b) => V[b.id] - V[a.id]).map((p) => ({ id: p.id, n: p.n, v: V[p.id], htd: p.htd })) }), PRICES);
  const nameOf = (t) => st.teams.find((x) => x[0] === t)[1], callsOf = (t) => st.calls.filter((c) => c.t === t).length;
  // the team on the phone: one with a hometown player worth bidding on and calls to make; the rival: the most cap space left
  const htds = st.pool.filter((p) => p.htd && p.v <= 900 && callsOf(p.htd) >= 2), H = htds[0] || st.pool.find((p) => p.htd), T1 = H.htd;
  const [T2, T3] = st.teams.filter((x) => x[0] !== T1).sort((a, b) => b[2] - a[2]).map((x) => x[0]);
  const login = async (t) => {
    const pg = await phone(); await pg.goto(URL0 + '/#/auction-setup'); await pg.waitForSelector('#aur-lt'); await pg.selectOption('#aur-lt', t);
    if (t === T1) { await pg.addStyleTag({ content: '#aur-lf2 ~ p { visibility: hidden; }' }); await tryShot(pg, '#aur-lf2', 'signin', 520, 0, 12); }   // (the small print under it would be cut in half)
    await pg.fill('#aur-lp', pws.find((x) => x[0] === nameOf(t))[1]); await pg.click('#aur-lf2 button'); await until(pg, () => DP.AU.live === 'live'); return pg;
  };
  // the rules as set up from HQ (config/league.json and the room's defaults), for the guide's numbers
  fs.writeFileSync(path.join(OUT, 'facts.json'), JSON.stringify(await cm.evaluate(() => { const s = DP.AU.v.settings; return Object.assign({ nCalls: DP.AU.v.calls.length }, s); })));
  const a = await login(T1), b = await login(T2);
  await go(a, 'auction-calls', '.aur-call'); await tryShot(a, '.aur-call', 'calls', 420);
  for (const c of await a.evaluate((t) => DP.AU.v.calls.filter((x) => x.t === t).map((x) => ({ id: x.id, proj: x.proj })), T1)) await act(a, { type: 'call', pid: c.id, y: c.proj });
  await go(cm, 'auction-admin', '#aur-cpre'); await tryShot(cm, '#aur-cpre', 'precheck', 520, 0, 10);
  await act(cm, { type: 'cm.settings', patch: { sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } } });
  await go(cm, 'auction-admin', '[data-cm=start]'); await cm.click('[data-cm=start]'); await until(a, () => DP.AU.v.status === 'live');

  const others = st.pool.filter((p) => p.id !== H.id && p.htd !== T1 && p.v >= 150 && p.v <= 700), P = others[0], Q = others[1], R = others[2], W = others[3];
  await go(a, 'auction-room?s=nom', '#aur-nom [data-nom]'); await tryShot(a, '#aur-nom', 'nominate', 310);
  await act(b, { type: 'nominate', pid: H.id, amt: 100 }); await act(a, { type: 'nominate', pid: P.id, amt: 100 }); await act(b, { type: 'nominate', pid: Q.id, amt: 150 });
  await until(a, () => DP.AU.v.lots.length >= 3);
  const lot = (pg, n) => pg.locator('.aur-lot', { hasText: n }).first();
  await go(a, 'auction-room', '.aur-lot');
  await tryShot(a, '#aur-bar .aur-me', 'bar', 260);
  // a bid over what the team can afford: the room says why
  const most = await a.evaluate((t) => DP.AU.v.teams.find((x) => x.t === t).maxNow, T1);
  await lot(a, Q.n).locator('[data-bidm]').click(); await a.fill('#aur-bma', String((most + 500) / 100)); await a.waitForTimeout(300); await tryShot(a, '#modal-body', 'refused', 312);
  await a.evaluate(() => DP.ui.closeModal()); await a.waitForTimeout(400);
  // a max, then a rival's bid it answers
  await act(a, { type: 'max', pid: H.id, amt: Math.max(400, Math.round(H.v / 10) * 10) }); await until(a, (id) => DP.AU.v.my.maxes[id], H.id); await act(b, { type: 'bid', lot: await b.evaluate((id) => DP.AU.v.lots.find((l) => l.pid === id).id, H.id), amt: 200 }); await a.waitForTimeout(500);
  // outbid: the two buttons the guide talks about, the first one orange
  const lq = await b.evaluate((id) => DP.AU.v.lots.find((l) => l.pid === id).id, Q.id); await act(a, { type: 'bid', lot: lq, amt: 160 }); await act(b, { type: 'bid', lot: lq, amt: 170 }); await a.waitForTimeout(500); await a.evaluate(() => document.activeElement.blur()); await a.mouse.move(1, 1);
  await tryShot(a, lot(a, Q.n), 'lotbid', 420);
  // my list
  await go(a, 'auction-room?s=nom', '#aur-nom [data-want]');
  for (const p of [P, R, W]) { await a.fill('#aur-q', p.n); await a.waitForTimeout(300); const s = a.locator('[data-want="' + p.id + '"]').first(); if (await s.count()) { await s.evaluate((x) => x.click()); /* a phone shows one part of the room at a time: his star may be on another */ await a.waitForTimeout(250); } }
  await go(a, 'auction-room?s=team', '#aur-mine .aur-want'); await a.waitForTimeout(400); await a.$eval('#aur-mine .aur-want', (x) => { x.style.padding = '8px 12px'; }); await tryShot(a, '#aur-mine .aur-want', 'mylist', 160);
  // the commissioner: two sales, the correction form, Enter on Fantrax
  await act(cm, { type: 'cm.assign', pid: R.id, team: T2, amt: 520 }); await act(cm, { type: 'cm.assign', pid: W.id, team: T1, amt: 310 });
  await go(cm, 'auction-admin', '[data-fixs]');
  await cm.locator('[data-fixs]').first().click(); await cm.waitForSelector('#aur-fxf'); await cm.waitForTimeout(200); await tryShot(cm, '#modal-body', 'fixsale', 520); await cm.click('#modal-bg .ghost').catch(() => {});
  await cm.keyboard.press('Escape');
  await go(cm, 'auction-results', '#aur-ent .aur-ent'); await cm.locator('#aur-ent details summary').first().click(); await cm.waitForTimeout(300);
  await cm.locator('#aur-ent [data-ent]').first().click(); await cm.waitForTimeout(500); await tryShot(cm, '#aur-ent details[open]', 'fantrax', 276, 0, 10);
  // the auction out of reach: the server stopped under an open room
  await go(a, 'auction-room', '#aur-bar .aur-bar');
  srv.kill(); srv = null; await until(a, () => DP.AU.live === 'reconnecting' || DP.AU.live === 'down').catch(() => {}); await a.waitForTimeout(300);
  console.log('offline:', await a.evaluate(() => DP.AU.live)); await tryShot(a, '#aur-bar .aur-bar', 'offline', 60, 0, 6);
  // on a laptop: a full room of its own (auction_busy.js, made-up bids), a player's window, and the board
  const B = await require('../test/auction_busy')({ port: PORT + 1 });
  try {
    const d = await B.page(browser, B.teams[0], { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2, timezoneId: 'America/New_York' }), save = async (pg, name, o) => { await pg.evaluate(() => document.querySelectorAll('#toast, .toast, .toasts').forEach((e) => { e.style.visibility = 'hidden'; })); await pg.screenshot(Object.assign({ path: path.join(OUT, name + '.png') }, o || {})); console.log('shot', name); };
    await d.waitForSelector('.adr-lot'); await d.waitForTimeout(5000); await save(d, 'desk');
    await d.click('.adr-lot:not(.lead) .adr-l1'); await d.waitForSelector('.aur-bidm'); await d.waitForTimeout(400); { const b = await d.locator('#modal-bg > *').last().boundingBox(); await save(d, 'deskbid', { clip: { x: b.x, y: b.y, width: b.width, height: Math.min(b.height, 430) } }); }
    const t = await B.page(browser, B.teams[1], { viewport: { width: 1920, height: 1080 }, timezoneId: 'America/New_York' }, '#/auction-board?alone=1'); await t.waitForSelector('.bd-lot'); await t.waitForTimeout(5000); await save(t, 'board');
  } finally { B.stop(); }
  await browser.close();
})().catch((e) => { console.log('stopped: ' + (e.stack || e.message)); process.exitCode = 1; }).finally(() => { if (srv) srv.kill(); process.exit(); });
