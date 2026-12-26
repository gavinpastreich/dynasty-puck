// node tools/test/auction_night_browser_check.js   (needs Playwright; PORT=8835 by default; SHOTS_DIR=<folder> keeps pictures; DP_NO_AUDIO=1 the stand-in for sound)
// Auction night with the room open (assets/js/pages-auctionnight.js): sounds and buzzes off until switched on, one for each
// moment and never two, none for old news, one after a gap, one from two tabs, the "Tap to turn sound on" line, the last
// ten seconds on a card (nothing moves; pauses; reduced motion; another part of the room), the screen kept on, and times in the
// server's own notes said in the reader's zone. The page's notes, buzzes and screen locks are counted by wrapping the
// browser's own AudioContext, vibrate and wakeLock; the commissioner's moves go straight to the server.
const onAsk = require('./ask_kit');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '../..'), SP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dp-auction-night-'));
const DIR = path.join(SP, 'data'), SHOTS = process.env.SHOTS_DIR || ''; fs.mkdirSync(DIR);
const PORT = +process.env.PORT || 8835, URL0 = 'http://localhost:' + PORT, T0 = Date.now();
let pass = 0, fail = 0, proc = null;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// in the page before its own scripts: what it plays (one entry a sound, told by its notes), buzzes and locks; and a screen to switch off
const WRAP = (standIn) => {
  window.__snd = []; window.__buzz = []; window.__ctx = 0; window.__lock = { on: 0, asked: 0 };
  const names = { '784,523': 'out', '659,659': 'turn', 1175: 'up', '880,880,880': 'go', '523,659,784,1047': 'won' };
  // Firefox's and Safari's engines on a machine with no sound card never get their audio going, so there the page is given a
  // stand-in with the browser's own rule: silent until the person has clicked, tapped or typed on this page
  let used = false; ['pointerdown', 'keydown', 'click', 'touchend'].forEach((k) => window.addEventListener(k, () => { used = true; }, true));
  class Quiet extends EventTarget {
    constructor() { super(); this.state = used ? 'running' : 'suspended'; this.destination = {}; this.onstatechange = null; }
    get currentTime() { return performance.now() / 1000; }
    resume() { return used ? Promise.resolve().then(() => { if (this.state === 'suspended') { this.state = 'running'; const e = new Event('statechange'); this.dispatchEvent(e); if (this.onstatechange) this.onstatechange(e); } }) : new Promise(() => {}); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); } close() { this.state = 'closed'; return Promise.resolve(); }
    part() { const n = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} }); return { type: 'sine', frequency: n(), gain: n(), connect() {}, disconnect() {}, start() {}, stop() {} }; }
    createOscillator() { return this.part(); } createGain() { return this.part(); }
  }
  const A0 = standIn ? Quiet : window.AudioContext; let notes = [];
  window.AudioContext = class extends A0 {
    constructor() { super(); window.__ctx++; }
    createOscillator() { const o = super.createOscillator(), s = o.start.bind(o); o.start = (t) => { notes.push(Math.round(o.frequency.value)); if (notes.length === 1) queueMicrotask(() => { window.__snd.push(names[notes.join()] || notes.join()); notes = []; }); return s(t); }; return o; }
  };
  Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value: (p) => { window.__buzz.push(p.join()); return true; } });
  let vis = 'visible'; Object.defineProperty(Document.prototype, 'visibilityState', { configurable: true, get: () => vis }); Object.defineProperty(Document.prototype, 'hidden', { configurable: true, get: () => vis === 'hidden' });
  const locks = new Set();
  window.__screen = (on) => { vis = on ? 'visible' : 'hidden'; if (!on) [...locks].forEach((l) => l.release()); document.dispatchEvent(new Event('visibilitychange')); };
  Object.defineProperty(Navigator.prototype, 'wakeLock', { configurable: true, value: { request: async () => { const l = new EventTarget(); locks.add(l); window.__lock.on++; window.__lock.asked++; l.release = async () => { if (locks.delete(l)) { window.__lock.on--; l.dispatchEvent(new Event('release')); } }; return l; } } });
};
(async () => {
  const srv = spawn('node', [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '100'], { stdio: ['ignore', 'pipe', 'pipe'] });
  proc = srv; process.on('exit', () => { try { srv.kill(); } catch (e) { /* gone */ } });
  let out = ''; srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 300 && !/SETUP KEY: (\S+)/.test(out); i++) await wait(100);
  if (!/SETUP KEY: /.test(out)) throw new Error('the auction server did not start: ' + (out.slice(-500) || 'it said nothing in 30 seconds'));
  const key = /SETUP KEY: (\S+)/.exec(out)[1], browser = await chromium.launch(), errs = [];
  const mk = async (name, o, ctx0) => {
    const ctx = ctx0 || await browser.newContext(Object.assign({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }, o || {})), pg = await ctx.newPage(); pg.setDefaultTimeout(12000);
    if (!ctx0) await ctx.addInitScript(WRAP, !!(process.env.DP_BROWSER && process.env.DP_BROWSER !== 'chromium') || !!process.env.DP_NO_AUDIO);
    pg.on('console', (m) => { if (m.type() === 'error' && !/live-data/.test(m.location().url) && !/status of 40\d|ERR_INTERNET_DISCONNECTED|ERR_FAILED|WebKit encountered an internal error|Load failed|NetworkError/.test(m.text())) errs.push(name + ': ' + m.text()); });
    pg.on('pageerror', (e) => errs.push(name + ' pageerror: ' + e.message));
    onAsk(pg, (d) => d.accept()); return pg;
  };
  const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  const until = (pg, fn, arg, ms) => pg.waitForFunction(fn, arg, { timeout: ms || 8000, polling: 50 }).then(() => true, () => false);
  const snap = async (pg, n) => { if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  // ---------------------------------------------------------------- an auction, quick clocks, everyone with nominations to spare
  const cm = await mk('cm'); await cm.goto(URL0 + '/#/auction-setup?setup=1'); await cm.waitForSelector('#aur-scalls'); await cm.waitForFunction(() => document.querySelector('#aur-surl').value);
  await cm.fill('#aur-skey', key); await cm.fill('#aur-scp', 'commish-pass-1'); await cm.uncheck('#aur-scalls'); await cm.click('#aur-sf button.btn.primary'); await cm.waitForSelector('.aur-pw');
  const pws = await cm.$$eval('#modal-body tr', (rs) => rs.map((r) => [r.cells[0].textContent.trim(), r.cells[1].textContent.trim()])); await cm.click('text=Done');
  const S0 = await cm.evaluate(() => ({ tok: DP.AU.conn.token, teams: DP.AU.v.teams.map((x) => [x.t, x.name]), pool: Object.keys(DP.AU.pool).filter((p) => DPA.available(DP.AU.state(), p)).sort((a, b) => DP.AU.pool[b].v - DP.AU.pool[a].v) }));
  await cm.context().close();
  const act = async (a) => { const r = await (await fetch(URL0 + '/api/act', { method: 'POST', headers: { Authorization: 'Bearer ' + S0.tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ a, mid: 'm' + Math.random().toString(36).slice(2) }) })).json(); if (!r.ok) console.log('    refused: ' + JSON.stringify(a) + ' ' + r.err); return r; };
  const OFF = { on: false, from: 0, to: 480, tz: 'America/New_York' }, [T1, T2, T3, R] = S0.teams.map((x) => x[0]); let np = 0;
  const put = async (team, amt) => { const pid = S0.pool[np++], r = await act({ type: 'cm.nominate', team, pid, amt: amt || 100 }); return { pid, id: r.view.lots.find((l) => l.pid === pid).id }; };
  const bid = (L, team, amt) => act({ type: 'cm.bid', lot: L.id, team, amt }), clock = (L, secs) => act({ type: 'cm.clock', lot: L.id, secs });
  await act({ type: 'cm.settings', patch: { nomMode: 'tokens', nomPerTeam: 1, maxLots: 0, openSecs: 900, extSecs: 8, extMode: 'least', sleep: OFF } }); await act({ type: 'cm.start', force: 1 });
  const login = async (t, o, ctx) => {
    const pg = await mk(t, o, ctx); if (ctx) { await pg.goto(URL0 + '/#/auction-room'); await until(pg, () => DP.AU.live === 'live'); return pg; }
    await pg.goto(URL0 + '/#/auction-setup'); await pg.waitForSelector('#aur-lt'); await pg.selectOption('#aur-lt', t); await pg.fill('#aur-lp', pws.find((x) => x[0] === S0.teams.find((y) => y[0] === t)[1])[1]); await pg.click('#aur-lf2 button'); await pg.waitForFunction(() => DP.AU.live === 'live'); return pg;
  };
  const [a, b, c] = await Promise.all([login(T1, PHONE), login(T2, Object.assign({ reducedMotion: 'reduce' }, PHONE)), login(T3)]);
  const got = (pg) => pg.evaluate(() => window.__snd.splice(0).join()), buzzed = (pg) => pg.evaluate(() => window.__buzz.splice(0).length);
  const has = (pg, L, by) => until(pg, (x) => !!DP.AU.v && DP.AU.v.lots.some((l) => l.id === x[0] && (!x[1] || l.by === x[1])), [L.id, by]);
  // ---------------------------------------------------------------- off by default
  let L = await put(R); await bid(L, T1, 110); await has(a, L, T1); await bid(L, R, 120); await has(a, L, R); await wait(500);
  ok(await a.evaluate(() => window.__ctx) === 0 && await got(a) === '' && await buzzed(a) === 0, 'off by default: an outbid makes no sound and no buzz, and the page never asks for audio');
  ok(await until(a, () => /Hear it when you're outbid/.test(document.querySelector('#aur-alhint').textContent)), 'with short clocks the room suggests the sounds'); await snap(a, 'hint-phone');
  await a.click('#aur-alhint [data-alerts]'); await a.waitForSelector('[data-snd]'); await a.waitForSelector('#aur-al [data-al=close]');
  const box = await a.evaluate(() => ({ n: document.querySelectorAll('[data-snd]').length, on: document.querySelectorAll('[data-snd]:checked').length, awake: document.querySelector('[data-awake]').checked, wide: document.querySelector('#modal-body').scrollWidth - document.querySelector('#modal-body').clientWidth }));
  ok(box.n === 5 && box.on === 0 && box.awake && box.wide <= 0, 'the Alerts window has a switch for each of the five, all off ' + JSON.stringify(box)); await snap(a, 'window-phone');
  for (const k of ['out', 'turn', 'up', 'go', 'won']) { await a.click(`[data-sndtry="${k}"]`); await until(a, (n) => window.__snd.length === n, 1 + ['out', 'turn', 'up', 'go', 'won'].indexOf(k)); }
  ok(await got(a) === 'out,turn,up,go,won' && await a.evaluate(() => new Set(window.__buzz.splice(0)).size) === 5, '"Try it" plays each one\'s own sound and buzz, switched on or not');
  await a.click('[data-snd=out]'); await until(a, () => window.__snd.length === 1); ok(await got(a) === 'out' && await a.isChecked('[data-snd=out]'), 'switching one on plays it');
  await a.click('[data-sndall="1"]'); await until(a, () => window.__snd.length === 1); await got(a); await buzzed(a); ok(await a.locator('[data-snd]:checked').count() === 5 && /Turn all off/.test(await a.textContent('[data-sndall]')), '"Turn all on" switches on all five');
  await a.click('#aur-al [data-al=close]'); ok(await until(a, () => !document.querySelector('#aur-alhint').textContent), 'and the room stops suggesting them');
  for (const pg of [b, c]) { await pg.click('#aur-bar [data-alerts]'); await pg.click('[data-sndall="1"]'); await until(pg, () => window.__snd.length === 1); await pg.evaluate(() => DP.ui.closeModal()); await got(pg); }
  // ---------------------------------------------------------------- team 3 loses its connection here, and misses things for over 20 seconds
  const M = await put(R); await bid(M, T3, 110); await has(c, M, T3); await c.context().setOffline(true); const gone = Date.now(); await bid(M, R, 120);
  // ---------------------------------------------------------------- once each
  await bid(L, T1, 130); await has(a, L, T1); await bid(L, R, 140); await until(a, () => window.__snd.length > 0); await wait(300);
  ok(await got(a) === 'out' && await buzzed(a) === 1, 'outbid: one sound, one buzz');
  const mx = await a.evaluate((p) => DP.AU.act({ type: 'max', pid: p, amt: 400 }), L.pid); await has(a, L, T1); await bid(L, R, 200); await until(a, (id) => DP.AU.v.lots.find((l) => l.id === id).bid > 200, L.id); await wait(500);
  ok(mx.ok && await got(a) === '', 'a rival your max answers at once isn\'t an outbid');
  const star = S0.pool[np]; await a.evaluate((p) => DP.AU.wantToggle(p), star); await wait(150); await put(R); await until(a, () => window.__snd.length > 0); await wait(300);
  ok(await got(a) === 'up', 'a player on the ★ list goes up: one sound');
  const plan = S0.pool[np]; await a.evaluate((p) => DP.AU.planToggle(p), plan); await put(R); await until(a, () => window.__snd.length > 0); ok(await got(a) === 'up', '... and one in My plan'); await put(R); await wait(500); ok(await got(a) === '', '... and nobody else\'s');
  // ---------------------------------------------------------------- the last ten seconds: team 1 leads, team 2 was outbid, on phones
  const N = await put(T1);   // (with its only nomination)
  await bid(N, T2, 110); await bid(N, T1, 120); await has(b, N, T1); await until(b, () => window.__snd.length > 0); await got(b); await wait(1400); await got(a);
  await clock(N, 12); await a.evaluate(() => scrollTo(0, 0));
  const card = (pg) => pg.evaluate((id) => { const x = document.querySelector('.aur-lot[data-l="' + id + '"]'), r = (e) => { const q = e.getBoundingClientRect(); return [q.left, q.top + scrollY, q.width, q.height].map(Math.round).join(); }, g = x.querySelector('.aur-go'); return { at: [r(x)].concat([...x.querySelectorAll('.aur-act .btn, .aur-bid, .aur-foot')].map(r)).join(' '), say: g ? g.innerText.trim() : '', cls: x.className, an: getComputedStyle(x, '::before').animationName, clk: x.querySelector('.aur-clk').textContent, h: document.documentElement.scrollHeight }; }, N.id);
  await until(a, (id) => /^11s|^10s/.test(document.querySelector('.aur-lot[data-l="' + id + '"] .aur-clk').textContent), N.id); const pre = await card(a); await snap(a, 'before10-phone');
  await until(a, () => document.querySelector('.aur-lot .aur-go')); await until(a, () => window.__snd.length > 0); await wait(700); const mid = await card(a), midB = await card(b); await snap(a, 'last10-lead-phone'); await snap(b, 'last10-out-phone');
  ok(pre.say === '' && /^✓ \d seconds left: you lead$/.test(mid.say) && /going g-lead/.test(mid.cls) && mid.clk === mid.say.slice(2, 3) + 's', 'ten seconds left on a player you lead: his card says so in words, with the same count as his clock (' + mid.say + ')');
  ok(/seconds left: you're outbid$/.test(midB.say) && /g-out/.test(midB.cls), '... and a team that was outbid reads that (' + midB.say + ')');
  ok(pre.at === mid.at && pre.h === mid.h, 'nothing on the page moves when it starts');
  ok(mid.an === 'aur-go' && midB.an === 'none', 'the ring pulses, and stays still for someone who asked for less motion');
  const g10 = [await got(a), await got(b)]; ok(g10.join() === 'go,go', 'one "10 seconds left" sound each ' + JSON.stringify(g10));
  // on another part of the room, or another page, it follows
  await b.tap('#aur-tabs [data-sec=team]'); await until(b, () => document.querySelector('.aur-goa')); const aw = await b.locator('.aur-goa').innerText(); await snap(b, 'last10-away-phone');
  // a message ("You won ...") stands over that line, not on it: on a phone, on a computer, and with big buttons, where both are at the top
  const over = () => b.evaluate(() => { DP.U.toast('You won a player with a long name for $12.5M: 4 years, through the season after next, and this goes on for a second line on a phone'); const r = (s) => { const x = document.querySelector(s); return x && x.getClientRects().length ? x.getBoundingClientRect() : null; }, t = r('#toast'), g = r('.aur-goa'); return !t || !g ? 'missing' : t.bottom <= g.top || t.top >= g.bottom ? '' : 'over it by ' + Math.round(Math.min(t.bottom, g.bottom) - Math.max(t.top, g.top)) + ' px'; });
  // (a computer shows the players all the time: there the line is for the other pages, or a list scrolled away from him)
  const clear = [await over()]; await b.evaluate(() => { location.hash = '#/auction-results'; }); await b.setViewportSize({ width: 1100, height: 800 }); await until(b, () => /auction-results/.test(location.hash) && document.querySelector('.aur-goa')); clear.push(await over()); await b.setViewportSize(PHONE.viewport);
  await b.evaluate(() => { const i = document.createElement('i'); i.id = 'bigx'; i.className = 'aur-isbig'; i.dataset.sec = 'bids'; document.body.appendChild(i); }); clear.push(await over()); await b.evaluate(() => document.querySelector('#bigx').remove());
  ok(clear.every((x) => !x), 'a message on top of the last ten seconds leaves the line in sight: ' + JSON.stringify(clear)); await b.evaluate(() => { document.querySelector('#toast').style.display = 'none'; });
  await b.evaluate(() => { location.hash = '#/auction-market'; }); const aw2 = await until(b, () => /auction-market/.test(location.hash) && document.querySelector('.aur-goa')); await b.click('.aur-goa');
  ok(/seconds? left, you're outbid/.test(aw) && aw2 && await until(b, (id) => { const x = document.querySelector('.aur-lot[data-l="' + id + '"]'), r = x && x.getBoundingClientRect(); return !!r && r.top > 0 && r.bottom < innerHeight; }, N.id), 'from another part of the room or another auction page, one line says it, and a tap goes to him: ' + aw.replace(/\s+/g, ' '));
  // a bid in the last seconds leaves 8 on the clock each time: outbid is said, "10 seconds left" isn't again
  await bid(N, T2, 130); await has(a, N, T2); await until(a, () => window.__snd.length > 0, null, 3000); await wait(300); const s1 = await got(a); await wait(1200); await bid(N, T1, 140); await has(b, N, T1); await wait(1700);
  const s2 = [await got(a), await got(b)]; ok(s1 === 'out' && s2[0] === '' && s2[1] === 'out', 'bids that leave 8 seconds each time: outbid once each, and "10 seconds left" isn\'t said again ' + JSON.stringify([s1].concat(s2)));
  // ---------------------------------------------------------------- the commissioner's pause in the last seconds, and overnight
  await act({ type: 'cm.pause' }); await until(a, () => DP.AU.v.paused); await wait(300); ok((await card(a)).say === '' && !/going/.test((await card(a)).cls), 'a pause takes it off');
  await act({ type: 'cm.resume' }); await until(a, () => !DP.AU.v.paused); await until(a, () => document.querySelector('.aur-lot .aur-go')); ok(/seconds? left: you lead/.test((await card(a)).say), '... and it\'s back with the clock when bidding goes on'); await wait(400);
  const min = Math.floor(Date.now() / 60000) % 1440; await act({ type: 'cm.settings', patch: { sleep: { on: true, from: (min + 1435) % 1440, to: (min + 120) % 1440, tz: 'UTC' } } }); await until(a, () => /Overnight pause/.test(document.querySelector('#aur-bar').textContent)); await wait(400);
  ok((await card(a)).say === '' && await until(a, () => window.__lock.on === 0), 'overnight there is no countdown, and the screen may go off'); await act({ type: 'cm.settings', patch: { sleep: OFF } });
  await wait(300); await got(a); await until(a, () => window.__snd.length > 0, null, 12000); await wait(300); ok(await got(a) === 'won', 'the player won: one sound for it, also with a nomination coming back at the same time');
  // ---------------------------------------------------------------- by turns: your turn, once
  await wait(1200); await act({ type: 'cm.settings', patch: { nomMode: 'turns', nomSecs: 0 } }); await act({ type: 'cm.turn', team: R }); await wait(300); await got(a); await act({ type: 'cm.turn', team: T1 }); await until(a, () => window.__snd.length > 0); await wait(300);
  ok(await got(a) === 'turn', 'your turn to nominate: one sound');
  // ---------------------------------------------------------------- the screen stays on
  ok(await until(a, () => window.__lock.on === 1), 'the screen is kept on while clocks are short'); await a.evaluate(() => { location.hash = '#/'; }); const l1 = await until(a, () => window.__lock.on === 0); await a.evaluate(() => { location.hash = '#/auction-room'; }); const l2 = await until(a, () => window.__lock.on === 1);
  ok(l1 && l2, 'not on the site\'s other pages, and again back in the room');
  // ---------------------------------------------------------------- the phone sleeps: three things in the last seconds before it wakes
  await a.waitForSelector('.aur-lot'); await a.evaluate((p) => DP.AU.act({ type: 'max', pid: p, amt: 0 }), L.pid); const K = await put(R); await bid(K, T1, 110); await has(a, K, T1); await wait(1400); await got(a); await buzzed(a);
  await a.evaluate(() => window.__screen(false)); await a.context().setOffline(true); const lockOff = await a.evaluate(() => window.__lock.on);
  await a.evaluate((p) => DP.AU.wantToggle(p), S0.pool[np]).catch(() => {}); await bid(K, R, 120); await bid(L, R, 450); await put(R); await wait(1000);
  await a.context().setOffline(false); await a.evaluate(() => window.__screen(true)); await until(a, () => window.__snd.length > 0, null, 9000); await wait(2500);
  const g1 = await got(a), bz = await buzzed(a); ok(g1 === 'out' && bz === 1, 'back from sleep with three things missed: one sound and one buzz (' + g1 + ', ' + bz + ')');
  ok(lockOff === 0 && await until(a, () => window.__lock.on === 1), 'the phone let go of the screen while it slept, and it\'s kept on again after');
  // ---------------------------------------------------------------- two tabs, one noise
  const a2 = await login(T1, null, a.context()); await a2.mouse.click(2, 400);   /* a tap anywhere lets the browser play sound: at the edge, where nothing is */ await until(a2, () => window.__ctx > 0); await wait(400); await got(a); await got(a2);
  await bid(K, T1, 130); await has(a2, K, T1); await bid(K, R, 140); await wait(1500); const both = [await got(a), await got(a2)];
  ok(both.filter((x) => x === 'out').length === 1 && both.join('').length === 3, 'two tabs of one browser: one of them makes the sound ' + JSON.stringify(both)); await a2.close();
  // ---------------------------------------------------------------- news that comes with your own move's answer (the live updates are late)
  const d = await login(T2, null, b.context()); await b.goto('about:blank'); await d.goto('about:blank'); await act({ type: 'cm.settings', patch: { extSecs: 60 } });
  const J = await put(R), J2 = await put(R); await bid(J, T2, 110); await d.route(/\/api\/(events|ticket|since)/, (r) => r.abort());
  await d.goto(URL0 + '/#/auction-room'); await has(d, J, T2); await d.waitForSelector('.aur-lot[data-l="' + J.id + '"]'); await bid(J, R, 120); await wait(700);
  const late = await d.evaluate((id) => DP.AU.v.lots.find((l) => l.id === id).by, J.id), saidIt = (n) => until(d, (x) => [...document.querySelectorAll('.toast, #toast')].some((e) => e.textContent.includes('Outbid on ' + x)), n, 3000);
  const nm = await d.evaluate((p) => DP.AU.pool[p].n, J.pid); await d.evaluate((id) => DP.AU.act({ type: 'bid', lot: id, amt: 110 }), J2.id);
  ok(late === T2 && await saidIt(nm), 'outbid on one player while you bid on another: the answer to your own bid says so');
  const J3 = await put(R); await d.evaluate(() => document.querySelectorAll('.toast, #toast').forEach((e) => { e.textContent = ''; })); await d.evaluate((id) => DP.AU.act({ type: 'bid', lot: id, amt: 110 }), J3.id); await wait(500);
  ok(!(await d.evaluate(() => [...document.querySelectorAll('.toast, #toast')].some((e) => /Outbid/.test(e.textContent)))), '... once'); await d.close();
  // ---------------------------------------------------------------- old news is silent
  await wait(Math.max(0, 21500 - (Date.now() - gone))); await got(c); await c.context().setOffline(false); await has(c, M, R); await wait(2500);
  ok(await got(c) === '' && await c.evaluate((id) => /Outbid/.test(document.querySelector('.aur-lot[data-l="' + id + '"]').innerText), M.id), 'an outbid from over 20 seconds before the connection came back shows, without a sound');
  // ---------------------------------------------------------------- after a reload the browser wants a tap
  await a.reload(); await until(a, () => DP.AU.live === 'live'); const blocked = await until(a, () => document.querySelector('#aur-snd')); await snap(a, 'blocked-phone');
  if (blocked) { await bid(K, T1, 150); await has(a, K, T1); await bid(K, R, 160); await has(a, K, R); await wait(500); }
  ok(blocked && await got(a) === '', 'after a reload the browser holds the sound back, and the page says "Tap to turn sound on"');
  await a.tap('#aur-snd'); ok(await until(a, () => !document.querySelector('#aur-snd')), '... a tap ends it'); await wait(300); await got(a); await bid(K, T1, 170); await has(a, K, T1); await bid(K, R, 180); await until(a, () => window.__snd.length > 0); ok(await got(a) === 'out', '... and the next one is heard');
  // ---------------------------------------------------------------- a slow auction: calm, and the phone may sleep
  await act({ type: 'cm.settings', patch: { openSecs: 86400, extSecs: 7200 } }); ok(await until(a, () => window.__lock.on === 0), 'with day-long clocks the screen isn\'t kept on');
  await a.click('#aur-bar [data-alerts]'); await act({ type: 'cm.settings', patch: { openSecs: 600 } }); const back = await until(a, () => window.__lock.on === 1); await a.click('[data-awake]'); ok(back && await until(a, () => window.__lock.on === 0), '... nor when the switch is off'); await a.evaluate(() => DP.ui.closeModal());
  // ---------------------------------------------------------------- the server's notes give UTC: read in the reader's own time
  const z = await c.evaluate(async () => { DP.AU.v.paused = { at: Date.now(), rem: {}, auto: 1, why: 'The auction server\'s clock jumped ahead 4 minutes (2027-07-05 23:58 to 00:02 UTC). Clocks stopped when it did.' }; DP.AU.log.push({ s: DP.AU.seq, k: 'pause', at: Date.now(), x: DP.AU.v.paused.why }, { s: DP.AU.seq, k: 'note', at: Date.now(), x: 'Scheduled to open ' + new Date(Date.UTC(2027, 6, 5, 23, 58)).toISOString() }); DP.AU.redraw(); const tb = document.querySelector('#aur-tabs [data-sec=chat]'); if (tb && tb.offsetParent) tb.click(); const ac = document.querySelector('#t-activity'); if (ac) ac.click(); await new Promise((r) => setTimeout(r, 600)); const f = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); let said = document.querySelector('#aur-bar').innerText + document.querySelector('.aur-feed').innerText; const ct = document.querySelector('#t-chat'); if (ct) { ct.click(); await new Promise((r) => setTimeout(r, 400)); said += document.querySelector('#adr-chat').innerText; } const a0 = new Date(Date.UTC(2027, 6, 5, 23, 58)), b0 = new Date(Date.UTC(2027, 6, 6, 0, 2)); return [said, f(a0) + ' to ' + (a0.getDate() === b0.getDate() ? '' : b0.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) + ', ') + f(b0) + ', your time'].map((x) => x.replace(/\s/g, ' ')); });   // (a time has no-break spaces in it: U.tie)
  ok(!/:\d\d UTC|T\d\d:\d\d:\d\d/.test(z[0]) && /Scheduled to open .+, your time/.test(z[0]) && z[0].split(z[1]).length === 3, 'an automatic pause\'s times are the reader\'s, in the note and the feed: ' + z[1] + (z[0].split(z[1]).length === 3 ? '' : ' in: ' + z[0].slice(0, 700)));
  // off for days, or over midnight: the end says its day too (2026-12-26: "down for 55d 0h (Tue, Apr 20, 6:37 PM to 7:30 PM)")
  const z2 = await c.evaluate(async () => { const now = new Date(), b = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 30).getTime(), a = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 23, 7).getTime(), iso = (t) => new Date(t).toISOString().slice(0, 16).split('T'), out = [];
    for (const from of [a, b - 7 * 36e5]) { DP.AU.v.paused = { at: from, back: b, rem: {}, auto: 1, why: 'The auction server was down for 10 hours (x UTC). Clocks stopped when it went down.' }; DP.AU.redraw(); await new Promise((r) => setTimeout(r, 300)); out.push(document.querySelector('#aur-bar').innerText); }
    DP.AU.log.push({ s: DP.AU.seq, k: 'note', at: Date.now(), x: 'Off (' + iso(a - 3 * 864e5).join(' ') + ' to ' + iso(b).join(' ') + ' UTC).' }); DP.AU.redraw(); await new Promise((r) => setTimeout(r, 300)); out.push(document.querySelector('.aur-feed').innerText + (document.querySelector('#adr-chat') || { innerText: '' }).innerText + document.querySelector('#aur-bar').innerText);
    return out.concat(new Date(b).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }), new Date(a).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })).map((x) => x.replace(/\s/g, ' ')); });
  ok(z2[0].includes('(' + z2[4] + ', 11:07 PM to ' + z2[3] + ', 9:30 AM '), 'off over midnight: the day it came back is there too: ' + (/\([^)]*your time\)/.exec(z2[0]) || [])[0]); ok(z2[1].includes('(' + z2[3] + ', 2:30 AM to 9:30 AM '), '... and only the time when it was the same day: ' + (/\([^)]*your time\)/.exec(z2[1]) || [])[0]);
  ok(new RegExp('Off \\([^)]*, 11:07 PM to ' + z2[3] + ', 9:30 AM, your time\\)').test(z2[2]), '... and in the history: ' + (/Off \([^)]*\)/.exec(z2[2]) || [])[0]);
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 5).join(' | ') : ''));
  await browser.close(); srv.kill(); await new Promise((r) => srv.once('exit', r)); fs.rmSync(SP, { recursive: true, force: true });
  console.log((fail ? '❌' : '✅') + ' auction night in the browser: ' + pass + ' checks passed, ' + fail + ' failed (' + Math.round((Date.now() - T0) / 1000) + ' s)');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); if (proc) proc.kill(); process.exit(1); });
