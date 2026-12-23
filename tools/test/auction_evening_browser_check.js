#!/usr/bin/env node
/* The end of an evening and a few things people asked for after walking through a test night (Dec 23, 2026), in the browser
   (Playwright): "Last players" (from End too; told to everyone, nobody new goes up, taken back, over by itself, reopened), also
   in the practice room; a cheap defenseman found in two taps on a phone, and what's remembered; an undone bid isn't "outbid"; a
   max set on one device is told on the team's other one.
   Usage: node tools/test/auction_evening_browser_check.js [folder for pictures]   (PORT=, else 9820-9859) */
'use strict';
const onAsk = require('./ask_kit');
const { chromium } = require('playwright'), cp = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const REPO = path.resolve(__dirname, '../..'), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-evening-')), SHOT = process.argv[2] || DIR, PORT = +process.env.PORT || 9820 + Math.floor(Math.random() * 40), URL0 = 'http://localhost:' + PORT;
let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); c ? pass++ : fail++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TEAMS = JSON.parse(fs.readFileSync(path.join(REPO, 'config/league.json'), 'utf8')).teams.slice(0, 5).map((x) => x.code), POS = ['C', 'D', 'G', 'LW'];
const doc = { id: 'evening', settings: { name: 'Test auction', openSecs: 600, extSecs: 60, nomPerTeam: 1, maxLots: 4, test: true, bots: true, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } },
  teams: TEAMS.map((t, i) => ({ t, name: 'Club ' + (i + 1), budget: 3000, spots: 6 })), pool: Array.from({ length: 60 }, (_, i) => ({ id: 'p' + i, n: 'Player ' + String.fromCharCode(65 + i % 26) + (i > 25 ? String.fromCharCode(65 + (i - 26) % 26) + (i > 51 ? 'x' : '') : ''), pos: POS[i % 4], nhl: 'TOR', age: 27, v: i === 57 ? 0 : 900 - i * 14 })) };   // p57: a defenseman with no estimate
(async () => {
  const srv = cp.spawn(process.execPath, [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '200'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; }); process.on('exit', () => { try { srv.kill('SIGTERM'); } catch (e) { /* gone */ } });
  for (let i = 0; i < 150 && !/SETUP KEY: (\S+)/.test(out); i++) await sleep(100);
  const call = async (m, p, tok, b) => (await fetch(URL0 + p, { method: m, headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: b ? JSON.stringify(b) : undefined })).json();
  const su = await call('POST', '/api/setup', null, { key: (/SETUP KEY: (\S+)/.exec(out) || [])[1], setup: doc, commishPassword: 'commish-pass-1' }); ok(su.ok, 'a test auction is set up' + (su.ok ? '' : ': ' + su.err));
  const act = (a) => call('POST', '/api/act', su.token, { a }), view = async () => (await call('GET', '/api/state', su.token)).view, nm = (pid) => doc.pool.find((x) => x.id === pid).n;
  await act({ type: 'cm.start' });
  const browser = await chromium.launch(), errs = [];
  const mk = async (name, o) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }, o || {})), pg = await ctx.newPage(); pg.setDefaultTimeout(15000); pg._asked = [];
    pg.on('pageerror', (e) => errs.push(name + ' pageerror: ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/live-data/.test(m.location().url) && !/status of 4\d\d/.test(m.text())) errs.push(name + ': ' + m.text()); });
    onAsk(pg, (d) => { pg._asked.push(d.message()); d.accept(d.defaultValue()); });
    await pg.addInitScript(() => { window.__t = []; new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { const e = n.nodeType === 1 ? n : n.parentElement; if (e && e.closest && e.closest('#toast, .toast, .toasts')) window.__t.push(e.textContent); }))).observe(document, { childList: true, subtree: true }); });
    return pg;
  };
  const until = (pg, fn, arg, ms) => pg.waitForFunction(fn, arg, { timeout: ms || 12000 }).then(() => true, () => false);
  const heard = (pg, re, ms) => until(pg, (x) => window.__t.some((y) => new RegExp(x).test(y)), re.source, ms), said = (pg) => pg.evaluate(() => window.__t.splice(0));
  const phone = { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true }, shot = (pg, n) => pg.screenshot({ path: path.join(SHOT, n + '.png') });
  const login = async (t, o) => { const pg = await mk(t, o); await pg.goto(URL0 + '/#/auction-setup?server=' + encodeURIComponent(URL0)); await pg.waitForSelector('#aur-lt'); await pg.selectOption('#aur-lt', t); await pg.fill('#aur-lp', t === '*commish*' ? 'commish-pass-1' : su.passwords[t]); await pg.click('#aur-lf2 button.primary'); await pg.waitForFunction(() => DP.AU.live === 'live' && DP.AU.v); return pg; };
  const go = async (pg, r, sel) => { await pg.evaluate((x) => { location.hash = '#/' + x; }, r); await pg.waitForSelector(sel); };

  const cm = await login('*commish*'), a = await login(TEAMS[0], phone); await go(cm, 'auction-admin', '[data-cm=end]');
  // ---- the computer keeps the board full; End can't end it, and says what to do instead
  for (const [i, t] of [TEAMS[1], TEAMS[3]].entries()) await act({ type: 'cm.nominate', team: t, pid: 'p' + (2 + i * 2), amt: 100 }); let v = await view(); ok(v.lots.length >= 2, 'players are up');
  await a.evaluate(() => DP.AU.queueSet([{ pid: 'p40' }], '', null)); await said(a); await cm.waitForSelector('[data-cm=last]'); await cm.click('[data-cm=end]'); await cm.waitForSelector('#aur-lpf');
  const dlg = await cm.innerText('#modal-body'); ok(/players are still up, so it can't end yet\. Call the last players, and it ends once they're sold/.test(dlg) && /by the computer/.test(dlg) && /Pause/.test(dlg), 'End, with players up, offers the way to end it'); await shot(cm, 'evening-dialog');
  await cm.click('#aur-lpok'); ok(await heard(cm, /Last players called: every team is told/) && await until(cm, () => document.querySelector('#aur-clast')), 'called, and the Commissioner page shows it');
  ok(await heard(a, /The commissioner called the last players: nobody new goes up, and the auction ends when the ones who are up are sold/), 'a manager is told');
  ok(/Last players\. Nobody new goes up, and the auction ends when the \d who are up are sold\./.test(await a.innerText('#aur-bar')), 'and it stays at the top of the room'); await shot(a, 'evening-phone');
  await a.tap('[data-sec=nom]'); await a.waitForTimeout(300); const nomT = await a.innerText('.aur-side'); ok(/No new players: the commissioner called the last ones/.test(nomT) && /the commissioner called the last players\. Your list stays/.test(nomT) && !(await a.isVisible('#aur-nom [data-nom]')), 'Nominate and the queue say why nobody goes up');
  const seq = (await view()).seq; await sleep(9000); v = await view(); const lg = (await call('GET', '/api/log?after=' + seq, su.token)).log; ok(!lg.some((e) => e.k === 'open') && v.status === 'live', 'the computer\'s teams put nobody up either (' + lg.length + ' moves meanwhile)');
  // ---- taken back, then again with only one up: over by itself
  await said(a); await cm.click('[data-cm=lastoff]'); ok(await heard(a, /Teams can put players up again/) && await until(cm, () => !DP.AU.v.last && !document.querySelector('#aur-clast')), 'taken back: every team is told, and it goes on');
  await act({ type: 'cm.settings', patch: { bots: false } }); v = await view(); for (const l of v.lots.slice(1)) await act({ type: 'cm.void', lot: l.id }); const L = v.lots[0];

  // ---- a cheap defenseman on a phone: two taps
  await a.waitForTimeout(400); await a.tap('[data-nomp=D]'); await a.tap('[data-nomup]'); await a.waitForTimeout(300);
  const list = () => a.$$eval('#aur-nom .aur-pl li', (x) => x.map((y) => [/ · /.test(y.textContent) ? (/\b(C|D|G|LW) · /.exec(y.textContent) || [])[1] : '', parseFloat((/HQ estimate \$([\d.]+)M/.exec(y.textContent) || [])[1])]));
  let l1 = await list(); const cheap = doc.pool.filter((p) => p.pos === 'D' && p.v && p.id !== L.pid).map((p) => p.v / 100).sort((x, y) => x - y);
  ok(l1.length && l1.every((x) => x[0] === 'D') && Math.abs(l1[0][1] - cheap[0]) < 0.06 && l1.every((x, i) => !i || x[1] >= l1[i - 1][1]), 'two taps: defensemen, the cheapest first (' + JSON.stringify(l1.slice(0, 3)) + ')');
  const row = await a.evaluate(() => { const b = document.querySelector('.aur-nomf').getBoundingClientRect(), k = [...document.querySelectorAll('.aur-nomf .btn, .aur-nomf label')].map((x) => x.getBoundingClientRect()); return { n: k.length, one: k.every((r) => Math.abs((r.top + r.bottom) / 2 - (b.top + b.bottom) / 2) < 6), fits: k.every((r) => r.right <= b.right + 1 && r.left >= b.left - 1), tall: Math.min(...k.map((r) => r.height)) }; }); ok(row.n === 5 && row.one && row.fits && row.tall >= 32, 'in one row on a 360 px phone: ' + JSON.stringify(row)); await shot(a, 'evening-nominate');
  await a.tap('[data-nomup]'); await a.fill('#aur-nmax', '3'); await a.waitForTimeout(300); l1 = await list(); ok(l1.length > 2 && l1.every((x) => x[1] <= 3 || isNaN(x[1])) && l1[0][1] > l1[1][1] && isNaN(l1[l1.length - 1][1]), 'up to $3M, the dearest first, one without an estimate at the end (' + JSON.stringify(l1) + ')');
  await a.fill('#aur-q', 'Player A'); await a.waitForTimeout(300); ok(/No available player matches with these filters/.test(await a.innerText('#aur-nom')), 'a search the filters hide says so'); await a.tap('[data-act=nomall]'); await a.waitForTimeout(300); ok(/Player A/.test(await a.innerText('#aur-nom .aur-pl')), 'and shows him in one tap'); await a.fill('#aur-q', '');
  await a.tap('[data-nomup]'); await a.fill('#aur-nmax', '3.5'); await a.waitForTimeout(200); await a.reload(); await a.waitForFunction(() => DP.AU && DP.AU.live === 'live' && DP.AU.v); await a.waitForSelector('#aur-nmax', { state: 'attached' });
  ok(await a.evaluate(() => document.querySelector('#aur-nmax').value === '3.5' && document.querySelector('[data-nomup]').getAttribute('aria-pressed') === 'true' && document.querySelector('[data-nomp=D]').getAttribute('aria-pressed') === 'false'), 'the order and the price are kept on this device, the position isn\'t');

  // ---- a bid the commissioner undid isn't "outbid"
  const T1 = TEAMS.find((t) => t !== L.by && t !== TEAMS[0]), b = await login(T1), b2 = await login(T1, phone); if (await b.locator('[data-act=botseen]').count()) await b.click('[data-act=botseen]');
  const p2 = doc.pool.map((p) => p.id).find((x) => x !== L.pid && !v.done.some((d) => d.pid === x)); await act({ type: 'cm.nominate', team: TEAMS.find((t) => t !== T1 && t !== L.by), pid: p2, amt: 100 }); v = await view(); const L2 = v.lots.find((l) => l.pid === p2).id;
  await until(b, (id) => DP.AU.v.lots.some((l) => l.id === id), L2); const mine0 = await b.innerText('[data-filter=mine]'); await b.evaluate((x) => DP.AU.act(x), { type: 'bid', lot: L2, pid: p2, amt: 110 }); await until(b, () => /My bids/.test(document.querySelector('[data-filter=mine]').textContent)); await act({ type: 'cm.undo', lot: L2, why: 'a slip' }); await until(b, (id) => DP.AU.v.lots.find((l) => l.id === id).bid === 100, L2); await b.waitForTimeout(400);
  ok(await b.innerText('[data-filter=mine]') === mine0, '"My bids" is as it was before the undone bid: ' + JSON.stringify([mine0, await b.innerText('[data-filter=mine]')]));
  // ---- a slow auction's card: "closes tomorrow 10:40 AM" goes to a second line, not over the player's team and age
  const tmr = new Date(); tmr.setDate(tmr.getDate() + 1); tmr.setHours(10, 40, 0, 0);
  await act({ type: 'cm.clock', lot: L2, secs: Math.round((tmr - Date.now()) / 1000) }); await until(b, (id) => /closes tomorrow/.test((document.querySelector('.aur-lot[data-l="' + id + '"] .aur-clkw') || {}).textContent), L2);
  const over = await b.evaluate((id) => { const c = document.querySelector('.aur-lot[data-l="' + id + '"]'), r = document.createRange(); r.selectNodeContents(c.querySelector('.aur-pline')); const x = r.getBoundingClientRect(), y = c.querySelector('.aur-clkw').getBoundingClientRect(); return { gap: Math.round(y.left - x.right), out: Math.round(y.right - c.getBoundingClientRect().right), txt: c.querySelector('.aur-clkw').innerText }; }, L2);
  ok(/tomorrow/.test(over.txt) && over.gap >= 4 && over.out <= 0, 'a clock that runs into tomorrow keeps off the player\'s line: ' + JSON.stringify(over)); await shot(b, 'evening-slowcard');
  // ---- two devices, one team
  await said(b); await said(b2); await b.evaluate((x) => DP.AU.act(x), { type: 'max', pid: 'p30', amt: 250 });
  ok(await heard(b2, new RegExp('Your team\'s max on ' + nm('p30') + ' is now \\$2\\.5M, set on another device')), 'a max set on one device is told on the team\'s other one'); await said(b2); await b2.evaluate((x) => DP.AU.act(x), { type: 'max', pid: 'p30', amt: 0 }); ok(await heard(b, new RegExp('max on ' + nm('p30') + ' was cleared on another device')), '... and when it\'s cleared, the other way round');
  await said(b); await said(b2); await b.evaluate((x) => DP.AU.act(x), { type: 'bid', lot: L2, pid: p2, amt: 110 }); await until(b2, (id) => DP.AU.v.lots.find((l) => l.id === id).bid === 110, L2); await b2.waitForTimeout(500); ok(!(await said(b)).concat(await said(b2)).some((x) => /another device/.test(x)), 'not for a plain bid, nor on the device that did it'); await act({ type: 'cm.void', lot: L2 });
  // (sold with no time on the block in between, entered by the commissioner or while the phone was asleep: the sale took the max, no device did)
  await b.evaluate((x) => DP.AU.act(x), { type: 'max', pid: 'p31', amt: 250 }); await until(b2, () => DP.AU.v.my.maxes.p31 === 250); await b2.waitForTimeout(300); await said(b2); await act({ type: 'cm.assign', team: TEAMS.find((t) => t !== T1 && t !== L.by), pid: 'p31', amt: 300 });
  ok(await heard(b2, new RegExp(nm('p31') + ' went to ')) && !(await said(b2)).concat(await said(b)).some((x) => /another device/.test(x)), 'a max that went with a sale isn\'t "cleared on another device"');

  // ---- the last player: over by itself, and reopened to put something right
  await said(a); await cm.click('[data-cm=last]'); await cm.waitForSelector('#aur-lpf'); await cm.click('#aur-lpok'); await until(cm, () => DP.AU.v.last && document.querySelector('[data-cm=laststay]')); await cm.click('[data-cm=laststay]'); ok(await until(cm, () => DP.AU.v.last.end === 0 && document.querySelector('[data-cm=lastend]')), 'it can stay open instead'); await cm.click('[data-cm=lastend]'); await until(cm, () => DP.AU.v.last.end === 1);
  await b.evaluate(() => { location.hash = '#/auction-board'; }); ok(await until(b, () => /Last players: nobody new goes up/.test((document.querySelector('.bd-st.warn') || {}).textContent)), 'the board says it too'); await shot(b, 'evening-board');
  await act({ type: 'cm.clock', lot: L.id, secs: 10 }); ok(await until(cm, () => DP.AU.v.status === 'done', null, 20000) && await heard(a, /The auction is over: every sale is on Results/), 'the last one is sold and the auction is over, with nobody pressing anything');
  cm._asked.length = 0; await cm.click('[data-cm=reopen]'); await until(cm, () => DP.AU.v.status === 'live'); await sleep(800); v = await view(); ok(v.status === 'live' && v.last && !v.last.end && /You can put a sale back up; teams can't put new players up until you let them/.test(cm._asked[0]), 'reopened: it stays open, still with nobody new: ' + JSON.stringify(cm._asked[0])); await shot(cm, 'evening-reopened');
  await cm.click('[data-unsell="' + L.id + '"][data-how=reopen]'); ok(await until(cm, (id) => DP.AU.v.lots.some((l) => l.id === id), L.id), 'and the sale can go back up for bids');

  // ---- the practice room: the same rules, on this device
  const p = await mk('practice'); await p.goto(URL0 + '/#/auction-setup'); await p.waitForFunction(() => window.DP && DP.AU && DP.AU.practice && DP.E); await p.evaluate((t) => { DP.AU.practice(t, {}); location.hash = '#/auction-room'; }, TEAMS[1]); await until(p, () => DP.AU.v && DP.AU.v.status === 'live');
  await until(p, () => DP.AU.v.lots.length > 1, null, 40000); await p.evaluate(() => DP.AU.act({ type: 'cm.last' })); const n0 = await p.evaluate(() => DP.AU.log.filter((e) => e.k === 'open').length); await sleep(6000); const n1 = await p.evaluate(() => DP.AU.log.filter((e) => e.k === 'open').length);
  await p.evaluate(async () => { for (const l of DP.AU.v.lots.slice(1)) await DP.AU.act({ type: 'cm.void', lot: l.id }); await DP.AU.act({ type: 'cm.clock', lot: DP.AU.v.lots[0].id, secs: 10 }); }); ok(n0 === n1 && await until(p, () => DP.AU.v.status === 'done', null, 90000), 'in the practice room nobody new goes up either, and it ends by itself');
  ok(!errs.length, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 4).join(' | ') : ''));
  await browser.close(); console.log((fail ? '❌' : '✅') + ' the end of an evening: ' + pass + ' passed, ' + fail + ' failed'); srv.kill(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  ✗ stopped: ' + (e.stack || e.message)); process.exit(1); });
