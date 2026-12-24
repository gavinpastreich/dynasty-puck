#!/usr/bin/env node
/* One team, two devices at once, the way people have them (Playwright): a laptop open on the table and a phone in the hand. A
   bid on one with the bid box open on the other, a max changed on one with the max's window open on the other, both tapping at the
   same moment, the ★ list and the nomination queue changed on both, one without a network while the other goes on, one asleep
   through a sale and woken up. After each: both say the same, nothing counted twice, nothing lost, and no advice that is wrong by now.
   Usage: node tools/test/auction_devices_browser_check.js [folder for pictures]   (PORT=, else 9780-9819; about a minute) */
'use strict';
const onAsk = require('./ask_kit');
const { chromium } = require('playwright'), cp = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const REPO = path.resolve(__dirname, '../..'), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-devices-')), SHOT = process.argv[2] || process.env.SHOTS_DIR || DIR, PORT = +process.env.PORT || 9780 + Math.floor(Math.random() * 40), URL0 = 'http://localhost:' + PORT;
let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); c ? pass++ : fail++; }, J = JSON.stringify;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TEAMS = JSON.parse(fs.readFileSync(path.join(REPO, 'config/league.json'), 'utf8')).teams.slice(0, 4).map((x) => x.code), [ME, R, Q] = TEAMS;
const doc = { id: 'devices', settings: { name: 'Two devices', openSecs: 3600, extSecs: 600, nomPerTeam: 6, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } },
  teams: TEAMS.map((t, i) => ({ t, name: 'Club ' + (i + 1), budget: 4000, spots: 12 })), pool: Array.from({ length: 40 }, (_, i) => ({ id: 'p' + i, n: 'Player ' + String.fromCharCode(65 + i % 26) + (i > 25 ? 'x' : ''), pos: ['C', 'D', 'G', 'LW'][i % 4], nhl: 'TOR', age: 27, v: 900 - i * 14 })) };
(async () => {
  const srv = cp.spawn(process.execPath, [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '200'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; }); process.on('exit', () => { try { srv.kill('SIGTERM'); } catch (e) { /* gone */ } });
  for (let i = 0; i < 150 && !/SETUP KEY: (\S+)/.test(out); i++) await sleep(100);
  const call = async (m, p, tok, b) => (await fetch(URL0 + p, { method: m, headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: b ? J(b) : undefined })).json();
  const su = await call('POST', '/api/setup', null, { key: (/SETUP KEY: (\S+)/.exec(out) || [])[1], setup: doc, commishPassword: 'commish-pass-1' }); ok(su.ok, 'an auction is set up' + (su.ok ? '' : ': ' + su.err));
  const act = async (a, tok) => { const r = await call('POST', '/api/act', tok || su.token, { a }); if (!r.ok) console.log('    (refused: ' + J(a) + ': ' + r.err + ')'); return r; }, nm = (pid) => doc.pool.find((x) => x.id === pid).n;
  const rt = (await call('POST', '/api/login', null, { team: R, password: su.passwords[R] })).token, qt = (await call('POST', '/api/login', null, { team: Q, password: su.passwords[Q] })).token, view = async () => (await call('GET', '/api/state', su.token)).view, log = async (s) => (await call('GET', '/api/log?after=' + (s || 0), su.token)).log;
  await act({ type: 'cm.start' }); const up = async (pid, tok, amt) => { await act({ type: 'nominate', pid, amt: amt || 100 }, tok || rt); return (await view()).lots.find((l) => l.pid === pid).id; };
  const browser = await chromium.launch(), errs = [];
  const login = async (name, o) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }, o || {})), pg = await ctx.newPage(); pg.setDefaultTimeout(15000); pg._n = name; pg._asked = [];
    pg.on('pageerror', (e) => errs.push(name + ' pageerror: ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/live-data/.test(m.location().url) && !/status of 4\d\d|ERR_INTERNET_DISCONNECTED|ERR_NETWORK_CHANGED|WebKit encountered an internal error|Load failed|NetworkError/.test(m.text())) errs.push(name + ': ' + m.text()); });
    onAsk(pg, (d) => { pg._asked.push(d.message()); d.accept(d.defaultValue()); });
    await pg.addInitScript(() => {
      window.__t = []; new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { const e = n.nodeType === 1 ? n : n.parentElement; if (e && e.closest && e.closest('#toast, .toast, .toasts')) window.__t.push(e.textContent); }))).observe(document, { childList: true, subtree: true });
      let vis = 'visible'; Object.defineProperty(document, 'visibilityState', { get: () => vis }); Object.defineProperty(document, 'hidden', { get: () => vis === 'hidden' }); window.__screen = (on) => { vis = on ? 'visible' : 'hidden'; document.dispatchEvent(new Event('visibilitychange')); };
    });
    await pg.goto(URL0 + '/#/auction-setup?server=' + encodeURIComponent(URL0)); await pg.waitForSelector('#aur-lt'); await pg.selectOption('#aur-lt', ME); await pg.fill('#aur-lp', su.passwords[ME]); await pg.click('#aur-lf2 button.primary'); await pg.waitForFunction(() => DP.AU.live === 'live' && DP.AU.v);
    await pg.evaluate(() => { location.hash = '#/auction-room'; }); await pg.waitForSelector('#aur-bar'); return pg;
  };
  const until = (pg, fn, arg, ms) => pg.waitForFunction(fn, arg, { timeout: ms || 12000 }).then(() => true, () => false), said = (pg) => pg.evaluate(() => window.__t.splice(0)), shot = (pg, n) => pg.screenshot({ path: path.join(SHOT, n + '.png') });
  const heard = (pg, re, ms) => until(pg, (x) => window.__t.some((y) => new RegExp(x).test(y)), re.source, ms);
  // what a page shows of the team's own things: how it stands on every player up, its maxes, its list, its queue, its money, who it won
  const shows = (pg) => pg.evaluate(() => {
    const t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : ''), q = (s, r) => [...(r || document).querySelectorAll(s)], mine = document.querySelector('#aur-mine'), A = DP.AU;
    return { lots: q('.aur-lot').map((c) => [c.dataset.l, (/\$[\d.]+M/.exec(t(c.querySelector('.aur-bid'))) || [''])[0], c.classList.contains('lead') ? 'lead' : c.classList.contains('out') ? 'out' : '', (/Your max: (\$[\d.]+M)/.exec(t(c)) || ['', ''])[1]].join(' ')).sort(),
      money: q('.aur-nums li', mine).map(t), want: q('.aur-want .aur-pn', mine).map((x) => t(x)).sort(), max: q('.aur-pl:not(.aur-want) li', mine).map(t).sort(), queue: q('.aur-ql li').map((x) => (/Player \w+/.exec(t(x)) || [''])[0]), won: q('table tr', mine).map(t), n: A.v.lots.length };
  });
  const same = async (what) => { let x, y; for (let i = 0; i < 30; i++) { [x, y] = [await shows(lap), await shows(ph)]; if (J(x) === J(y)) break; await sleep(150); } ok(J(x) === J(y), what + (J(x) === J(y) ? '' : ':\n      laptop ' + J(x) + '\n      phone  ' + J(y))); return x; };
  const lap = await login('laptop'), ph = await login('phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const card = (l) => '.aur-lot[data-l="' + l + '"]', settle = (ms) => sleep(ms || 1700);   // (a card that just changed holds a tap back for a second and a half)

  // ---- a bid on the laptop, with the phone's bid box open on the same player
  const L1 = await up('p1'); await until(ph, (s) => document.querySelector(s), card(L1) + ' [data-bidm]'); await settle(); await said(lap); await said(ph);
  await ph.tap(card(L1) + ' [data-bidm]'); await ph.waitForSelector('#aur-bma'); await ph.fill('#aur-bma', '3'); await lap.click(card(L1) + ' [data-quick]');
  ok(await until(ph, () => /You lead/.test((document.querySelector('#aur-bmt') || {}).textContent)) && await ph.isHidden('#aur-bmn') && /Set my max to \$3\.0M/.test(await ph.innerText('#aur-bmx')) && await ph.inputValue('#aur-bma') === '3', 'a bid on the laptop: the phone\'s open box says "You lead", keeps what was typed and offers only the max'); await shot(ph, 'devices-bidbox');
  await ph.tap('#aur-bmx'); ok(await until(lap, (s) => /Your max: \$3\.0M/.test((document.querySelector(s) || {}).textContent), card(L1)) && await heard(lap, /Your team's max on Player B is now \$3\.0M, set on another device/), 'the max set there is on the laptop\'s card, and said'); await until(ph, () => !document.querySelector('#modal-bg.open'));
  let s = await same('both say the same after it'); ok(/lead \$3\.0M/.test(s.lots[0]) && (await log()).filter((e) => e.t === ME && e.l === L1).length === 1, '... and one bid was made: ' + J(s.lots));
  ok(!(await said(ph)).some((x) => /another device/.test(x)), 'the phone isn\'t told of its own max');

  // ---- both tap at the same moment: one bid counts, the other hears why not
  const L2 = await up('p2'); await until(ph, (x) => document.querySelector(x), card(L2) + ' [data-quick]'); await until(lap, (x) => document.querySelector(x), card(L2) + ' [data-quick]'); await settle(); await said(lap); await said(ph);
  const tapBid = (pg) => pg.evaluate((x) => document.querySelector(x).click(), card(L2) + ' [data-quick]'); await Promise.all([tapBid(lap), tapBid(ph)]); await until(ph, (x) => document.querySelector(x), card(L2) + '.lead'); await sleep(700);
  const both = (await said(lap)).concat(await said(ph)), n2 = (await log()).filter((e) => e.t === ME && e.l === L2); ok(n2.length === 1 && n2[0].a === 110 && both.filter((x) => /Bid in: \$1\.1M/.test(x)).length === 1 && both.some((x) => /already lead|You lead/i.test(x)), 'both tap Bid at once: one bid at $1.1M, and the other device hears the team leads already: ' + J(both)); await same('both the same');

  // ---- the max's window open on the laptop while the phone changes it: nothing old is put back
  await ph.evaluate(() => DP.AU.act({ type: 'max', pid: 'p20', amt: 250 })); await until(lap, () => DP.AU.v.my.maxes.p20 === 250); await lap.click('#aur-mine [data-pre=p20]'); await lap.waitForSelector('#aur-mx'); ok(await lap.inputValue('#aur-mx') === '2.5', 'the window starts with the max as it is');
  await ph.evaluate(() => DP.AU.act({ type: 'max', pid: 'p20', amt: 400 })); ok(await until(lap, () => (document.querySelector('#aur-mx') || {}).value === '4.0') && /max on him was changed to \$4\.0M while this was open/.test(await lap.innerText('#aur-mxh')), 'changed on the phone: the untouched box follows, and says so'); await shot(lap, 'devices-maxwindow');
  await lap.click('#aur-mxok'); await until(lap, () => !document.querySelector('#modal-bg.open')); ok((await shows(lap)).max.some((x) => /4\.0M/.test(x)) && await lap.evaluate(() => DP.AU.v.my.maxes.p20 === 400), 'Save then keeps $4.0M (it put $2.5M back)');
  await lap.click('#aur-mine [data-pre=p20]'); await lap.waitForSelector('#aur-mx'); await lap.fill('#aur-mx', '3'); await ph.evaluate(() => DP.AU.act({ type: 'max', pid: 'p20', amt: 0 })); ok(await until(lap, () => /was cleared while this was open/.test((document.querySelector('#aur-mxh') || {}).textContent)) && await lap.inputValue('#aur-mx') === '3', 'a number being typed stays, with word of the change'); await lap.keyboard.press('Escape'); await until(lap, () => !document.querySelector('#modal-bg.open'));
  // putting him up with a max that was set on the other device after the window opened
  await lap.evaluate(() => { document.querySelector('#aur-nom [data-nom=p4]').click(); }); await lap.waitForSelector('#aur-nm'); await ph.evaluate(() => DP.AU.act({ type: 'max', pid: 'p4', amt: 700 })); ok(await until(lap, () => (document.querySelector('#aur-nm') || {}).value === '7.0') && /changed to \$7\.0M/.test(await lap.innerText('#aur-nt')), 'the same in Nominate: the max in it is the one that will bid');
  await lap.fill('#aur-nm', ''); await lap.click('#aur-nok'); await until(lap, () => DP.AU.v.lots.some((l) => l.pid === 'p4')); await sleep(300); const L4 = (await view()).lots.find((l) => l.pid === 'p4').id; ok(await lap.evaluate(() => (DP.AU.v.my.maxes.p4 || 0) <= 100), 'emptied, and nothing bids for the team unseen'); await same('both the same'); await act({ type: 'cm.void', lot: L4 });

  // ---- the ★ list
  const stars = (pg) => pg.evaluate(() => Object.keys(DP.AU.want()).sort().join()); await lap.evaluate(() => { DP.AU.wantToggle('p10'); DP.AU.wantToggle('p11'); }); ok(await until(ph, () => DP.AU.want().p10 && DP.AU.want().p11 && /Player K/.test((document.querySelector('#aur-mine .aur-want') || {}).textContent)), 'two stars on the laptop are on the phone\'s list at once, with no reload');
  await Promise.all([ph.evaluate(() => DP.AU.wantToggle('p10')), lap.evaluate(() => DP.AU.wantToggle('p12'))]); let k; for (let i = 0; i < 40; i++) { k = [await stars(lap), await stars(ph)]; if (k[0] === 'p11,p12' && k[1] === k[0]) break; await sleep(100); } ok(k[0] === 'p11,p12' && k[1] === k[0], 'one taken off here and one put on there in the same moment: both count on both (' + k.join(' | ') + ')'); await same('both the same');

  // the phone hears of a change and can't fetch the list just then: it asks again with the next thing it hears (it kept the old list until the page was loaded again)
  const deaf = (r) => (r.request().method() === 'GET' ? r.fulfill({ status: 429, contentType: 'application/json', body: '{"ok":false,"err":"later"}' }) : r.continue()); let asked = 0; await ph.route('**/api/alerts', (r) => { asked++; return deaf(r); }); await lap.evaluate(() => DP.AU.wantToggle('p13')); for (let i = 0; i < 40 && !asked; i++) await sleep(100);
  await sleep(300); const k0 = await stars(ph); await ph.unroute('**/api/alerts'); await act({ type: 'chat', text: 'anyone here?' }); ok(asked === 1 && k0 === 'p11,p12' && await until(ph, () => Object.keys(DP.AU.want()).sort().join() === 'p11,p12,p13'), 'the list not fetched when it changed (one try) is fetched with the next news: ' + J([asked, k0, await stars(ph)]));
  await lap.evaluate(() => DP.AU.wantToggle('p13')); await until(ph, () => !DP.AU.want().p13); await same('both the same');

  // ---- the queue, with the phone out of network for a few seconds: what each changed counts
  await lap.evaluate(() => DP.AU.queueSet([{ pid: 'p30' }, { pid: 'p31' }, { pid: 'p32' }], '', null)); await until(ph, () => DP.AU.v.my.nq && DP.AU.v.my.nq.items.length === 3);
  await ph.context().setOffline(true); await ph.evaluate(() => { const q = DP.AU.queue(); DP.AU.queueSet([q.items[1], q.items[0], q.items[2], { pid: 'p33' }], q.on, null); });   // (moved one up, added one)
  await lap.evaluate(() => { const q = DP.AU.queue(); DP.AU.queueSet(q.items.filter((x) => x.pid !== 'p32').concat([{ pid: 'p34' }]), q.on, null); }); await sleep(1500); await ph.context().setOffline(false);
  const q1 = () => ph.evaluate(() => DP.AU.v.my.nq.items.map((x) => x.pid).join()); await until(ph, () => DP.AU.v.my.nq.items.some((x) => x.pid === 'p34') && DP.AU.v.my.nq.items.some((x) => x.pid === 'p33'), null, 15000); ok(await q1() === 'p31,p30,p33,p34', 'the queue changed on both, one of them offline: nobody lost, nobody back who was taken out (' + await q1() + ')'); await same('both the same');

  // ---- a bid from a phone without a network, never sent; the laptop bids meanwhile
  await act({ type: 'bid', lot: L2, amt: 150 }, rt); await until(ph, (id) => DP.AU.v.lots.find((l) => l.id === id).bid === 150, L2); await settle(); await said(ph); await ph.context().setOffline(true); await ph.evaluate((x) => { DP.AU.act(x); }, { type: 'bid', lot: L2, pid: 'p2', amt: 160 });
  ok(await until(ph, () => !document.querySelector('#aur-off').hidden, null, 12000), 'offline, the phone says it isn\'t up to date'); await sleep(8500); await lap.evaluate((x) => DP.AU.act(x), { type: 'bid', lot: L2, pid: 'p2', amt: 180 }); await ph.context().setOffline(false);
  ok(await until(ph, () => DP.AU.notes.length > 0, null, 20000), 'back, it hears what became of its bid'); const note = await ph.evaluate(() => DP.AU.notes.join(' ')); ok(/never reached the server, so it didn't count\. Your team leads on him now at \$1\.8M/.test(note) && !/Make it again/.test(note), 'not "make it again" when the laptop has him: ' + note); await shot(ph, 'devices-offline');
  ok((await log()).filter((e) => e.l === L2 && e.a === 160).length === 0, 'and the lost bid isn\'t in the history'); await ph.evaluate(() => { DP.AU.notes.length = 0; DP.AU.redraw(); }); await same('both the same');

  // ---- the phone asleep (screen off, its connection gone) while the laptop goes on: outbid and back in, one won, a max changed, a star, somebody else's sale
  const L5 = await up('p5'), L6 = await up('p6', qt); await until(ph, (id) => DP.AU.v.lots.some((l) => l.id === id), L6); await ph.evaluate(() => DP.AU.act({ type: 'max', pid: 'p6', amt: 300 })); await until(lap, () => DP.AU.v.my.maxes.p6 === 300); await sleep(300); await said(ph); await ph.evaluate(() => window.__screen(false)); await ph.context().setOffline(true); await ph.evaluate(() => { const es = DP.AU.es; if (es) es.close(); });
  await lap.evaluate((x) => DP.AU.act(x), { type: 'bid', lot: L5, pid: 'p5', amt: 200 }); await act({ type: 'cm.clock', lot: L5, secs: 10 }); await act({ type: 'bid', lot: L6, amt: 350 }, qt); await sleep(200); await lap.evaluate((x) => DP.AU.act(x), { type: 'max', pid: 'p6', amt: 500 }); await lap.evaluate(() => { DP.AU.act({ type: 'max', pid: 'p21', amt: 220 }); DP.AU.wantToggle('p11'); });
  await until(lap, () => DP.AU.v.done.some((d) => d.pid === 'p5'), null, 20000); await act({ type: 'cm.assign', team: R, pid: 'p12', amt: 300 }); await sleep(300);
  await ph.evaluate(() => { DP.AU.redraw(); const k = Object.keys(localStorage).find((x) => /aur_seen_/.test(x)), s = JSON.parse(localStorage[k]); s.at -= 6e5; localStorage[k] = JSON.stringify(s); });   // (as if it had been ten minutes)
  await ph.context().setOffline(false); const t0 = Date.now(); await ph.evaluate(() => window.__screen(true));
  ok(await until(ph, () => DP.AU.v.done.some((d) => d.pid === 'p12') && DP.AU.current(), null, 8000) && Date.now() - t0 < 5000, 'woken up, the phone has it all within seconds (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)'); await sleep(500); s = await same('and shows what the laptop shows');
  ok(s.lots.some((x) => new RegExp('^' + L6 + ' \\$3\\.6M lead \\$5\\.0M').test(x)) && s.won.length === 1 && s.want.length === 1, '... as it is: ' + J([s.lots, s.won, s.want]));
  const woke = await said(ph), since = await ph.evaluate(() => (document.querySelector('.aur-since') || {}).innerText || ''); ok(woke.length && /You won Player F for \$2\.0M/.test(woke.join(' ')) && !/Outbid on Player G/.test(woke.join(' ') + since) && /You won Player F/.test(since) && /Went to other teams: Player M/.test(since), 'it says what happened, and not "outbid" where the laptop has answered already: ' + J([woke, since])); await shot(ph, 'devices-awake');
  // only glanced at, and away again for hours: what happened then is in the box too, with what was there
  await ph.evaluate(() => window.__screen(false)); await lap.evaluate(() => DP.AU.wantToggle('p14')); await until(ph, () => DP.AU.want().p14); await act({ type: 'cm.assign', team: R, pid: 'p14', amt: 200 }); await act({ type: 'cm.assign', team: R, pid: 'p21', amt: 300 }); await until(ph, () => DP.AU.v.done.some((d) => d.pid === 'p21')); await ph.evaluate(() => window.__screen(true));
  ok(await until(ph, () => /You won Player F[\s\S]*Went to other teams: [^\n]*Player V[^\n]*Player M[^\n]*Player O/.test((document.querySelector('.aur-since') || {}).innerText)), 'a glance at it and away again: back, it has what happened since as well, a player it only had a max on too: ' + J(await ph.evaluate(() => (document.querySelector('.aur-since') || {}).innerText || '')));
  await ph.tap('.aur-since [data-act=seen]'); await until(ph, () => !document.querySelector('.aur-since')); await ph.evaluate(() => window.__screen(false)); await lap.evaluate(() => DP.AU.act({ type: 'chat', text: 'hello' })); await sleep(400); await ph.evaluate(() => window.__screen(true)); await sleep(1200); ok(!await ph.$('.aur-since'), 'a glance at another app brings no such box');
  // ---- the last word: a max taken off on one while the other has the box open to change it
  await ph.evaluate(() => { location.hash = '#/auction-room'; }); await settle(); await ph.tap(card(L6) + ' [data-bidm]'); await ph.waitForSelector('#aur-bmo:not([hidden])'); await lap.evaluate(() => DP.AU.act({ type: 'max', pid: 'p6', amt: 0 })); ok(await until(ph, () => document.querySelector('#aur-bmo').hidden && !/Your max is/.test((document.querySelector('#aur-bmh') || {}).textContent)), 'a max taken off on the laptop: the phone\'s box doesn\'t offer to take it off again'); await ph.evaluate(() => DP.ui.closeModal()); await same('both the same at the end');
  // ---- asleep while the commissioner puts a backup back: the history goes on from there with lower numbers, and what happened after it is still said
  const bk = (await call('POST', '/api/backup-now', su.token, {})).file; await lap.evaluate(() => DP.AU.wantToggle('p16')); await until(ph, () => DP.AU.want().p16); for (let i = 0; i < 8; i++) await act({ type: 'chat', text: 'line ' + i }); const top = (await view()).seq; await until(ph, (n) => DP.AU.seq >= n, top);
  await ph.evaluate(() => { window.__screen(false); const k = Object.keys(localStorage).find((x) => /aur_seen_/.test(x)), s = JSON.parse(localStorage[k]); s.at -= 61e3; localStorage[k] = JSON.stringify(s); }); const rb = await call('POST', '/api/restore', su.token, { file: bk }); await act({ type: 'cm.assign', team: R, pid: 'p16', amt: 200 }); const n9 = (await view()).seq; await until(ph, (n) => DP.AU.seq === n, n9); await ph.evaluate(() => window.__screen(true));
  ok(rb.ok && n9 < top && await until(ph, () => /Went to other teams:[^\n]*Player Q/.test((document.querySelector('.aur-since') || {}).innerText)), 'a backup put back and a sale after it (line ' + n9 + ' of the history, ' + top + ' seen before): in the box ' + J(await ph.evaluate(() => (document.querySelector('.aur-since') || {}).innerText || ''))); await same('both the same');
  // signed out: the mark of the last visit stays, the players the team had a max on don't
  const mark = () => ph.evaluate(() => { const k = Object.keys(localStorage).find((x) => /aur_seen_/.test(x)); return JSON.parse(localStorage[k] || 'null'); }); await lap.evaluate(() => DP.AU.act({ type: 'max', pid: 'p22', amt: 150 })); await until(ph, () => DP.AU.v.my.maxes.p22 === 150); await ph.evaluate(() => { DP.AU.seenSet(); location.hash = '#/auction-setup'; });
  const m0 = await mark(); await ph.click('[data-si=out]'); await until(ph, () => !DP.AU.v); const m1 = await mark(); ok(m0.m.includes('p22') && m1.s === m0.s && !('m' in m1), 'signed out: which players it had a max on isn\'t kept on the phone');
  const A = require(path.join(REPO, 'assets/js/auction-core.js')), st = JSON.parse(fs.readFileSync(path.join(DIR, 'state.json'), 'utf8')); ok(!A.audit(st.S || st).length, 'the auction\'s own sums are right');
  ok(!errs.length, 'no errors on either page' + (errs.length ? ': ' + errs.slice(0, 4).join(' | ') : ''));
  await browser.close(); srv.kill('SIGTERM'); console.log('\n' + (fail ? '❌' : '✅') + ` two devices, one team: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
