#!/usr/bin/env node
/* What people at a test night couldn't make out from the screen (errands walked through on Dec 23, 2026), in the browser
   (Playwright): somebody who signs in late is told what the computer did for their team; the pool search knows "goalie" and
   "defense"; a bid that came after the clock ran out says so by name, and the commissioner sees both times to the second;
   a sale put back up tells every team; an undo names the bid; the chat shows on the Commissioner page; a pause stands out.
   Usage: node tools/test/auction_people_browser_check.js [folder for pictures]   (PORT=, else 9780-9819) */
'use strict';
const onAsk = require('./ask_kit');
const { chromium } = require('playwright'), cp = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const REPO = path.resolve(__dirname, '../..'), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-people-')), SHOT = process.argv[2] || DIR, PORT = +process.env.PORT || 9780 + Math.floor(Math.random() * 40), URL0 = 'http://localhost:' + PORT;
let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); c ? pass++ : fail++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TEAMS = JSON.parse(fs.readFileSync(path.join(REPO, 'config/league.json'), 'utf8')).teams.slice(0, 5).map((x) => x.code);
const POS = ['C', 'D', 'G', 'LW'], NAMES = { C: 'Gordon', D: 'Adler', G: 'Dodd', LW: 'Agard' };   // "g" and "d" are in the names of other positions
const doc = { id: 'people', settings: { name: 'Test auction', openSecs: 600, extSecs: 60, nomPerTeam: 1, test: true, bots: true, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } },
  teams: TEAMS.map((t, i) => ({ t, name: 'Club ' + (i + 1), budget: 3000, spots: 5 })), pool: Array.from({ length: 48 }, (_, i) => ({ id: 'p' + i, n: NAMES[POS[i % 4]] + ' ' + 'ABCDEFGHIJKL'[i >> 2] + 'x', pos: POS[i % 4], nhl: 'TOR', age: 27, v: 900 - i * 10 })) };
(async () => {
  const srv = cp.spawn(process.execPath, [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '200'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; }); process.on('exit', () => { try { srv.kill('SIGTERM'); } catch (e) { /* gone */ } });
  for (let i = 0; i < 150 && !/SETUP KEY: (\S+)/.test(out); i++) await sleep(100);
  const call = async (m, p, tok, b) => (await fetch(URL0 + p, { method: m, headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: b ? JSON.stringify(b) : undefined })).json();
  const su = await call('POST', '/api/setup', null, { key: (/SETUP KEY: (\S+)/.exec(out) || [])[1], setup: doc, commishPassword: 'commish-pass-1' }); ok(su.ok, 'a test auction is set up' + (su.ok ? '' : ': ' + su.err));
  const act = (a) => call('POST', '/api/act', su.token, { a }), view = async () => (await call('GET', '/api/state', su.token)).view, nm = (pid) => doc.pool.find((x) => x.id === pid).n, club = (t) => 'Club ' + (TEAMS.indexOf(t) + 1);
  await act({ type: 'cm.start' });
  // the computer's teams put players up and bid
  let v = null, late = null; for (let i = 0; i < 200 && !late; i++) { await sleep(300); v = await view(); const L = v.lots.find((l) => l.n > 1 && l.ends - v.now > 60000) || (i > 100 && v.lots[0]); late = L && L.by;
    if (late) { await act({ type: 'cm.pause' }); v = await view(); if (!v.lots.some((l) => l.by === late)) { late = null; await act({ type: 'cm.resume' }); } } }   // (paused until the team is signed in: a slow browser start gave the computer time to outbid it)
  ok(!!late, 'the computer leads somebody');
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
  const phone = { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true };
  const login = async (t, o) => { const pg = await mk(t, o); await pg.goto(URL0 + '/#/auction-setup?server=' + encodeURIComponent(URL0)); await pg.waitForSelector('#aur-lt'); await pg.selectOption('#aur-lt', t); await pg.fill('#aur-lp', t === '*commish*' ? 'commish-pass-1' : su.passwords[t]); await pg.click('#aur-lf2 button.primary'); await pg.waitForFunction(() => DP.AU.live === 'live' && DP.AU.v); return pg; };

  // ---- late to the evening: the computer played this team until now
  const a = await login(late, phone); await a.waitForSelector('#aur-since .aur-since').catch(() => {});
  v = await view(); const led = v.lots.concat(v.done).filter((l) => l.by === late).map((l) => nm(l.pid)), note = await a.innerText('#aur-since');
  ok(/The computer played your team until you signed in/.test(note) && led.length && led.every((n) => note.includes(n)), 'somebody who signs in late reads what the computer did for the team: ' + JSON.stringify(note.replace(/\s+/g, ' ')));
  ok(!(await a.evaluate(() => { const c = document.querySelector('[data-try=nom]'); return c && c.checked; })) && !(await a.evaluate(() => (JSON.parse(localStorage.getItem('dp_aur_tried') || '{}').win))), 'and nothing on the list to try is ticked for what the computer did');
  await act({ type: 'cm.resume' });
  await a.screenshot({ path: path.join(SHOT, 'people-late.png') });
  await a.click('[data-act=botseen]'); await a.waitForTimeout(300); await a.reload(); await a.waitForFunction(() => DP.AU && DP.AU.live === 'live' && DP.AU.v); await a.waitForTimeout(500);
  ok(!/The computer played/.test(await a.innerText('#aur-since')), '"Got it" keeps it away, also after a reload');

  // ---- from here on nobody but the people here: the computer's teams stop, and its players come down
  await act({ type: 'cm.settings', patch: { bots: false } }); v = await view(); for (const l of v.lots) await act({ type: 'cm.void', lot: l.id });
  const T = TEAMS.filter((t) => t !== late), cm = await login('*commish*'), b = await login(T[0]);
  // ---- the commissioner on a new device: that page isn't in the menu there yet, and the sign-in page says where it is (nothing did)
  { const n = await mk('new', phone), sign = async () => { await n.evaluate(() => { location.hash = '#/auction-setup'; }); await n.waitForSelector('#aur-si .aur-iscm a'); return n.innerText('#aur-si .aur-iscm'); };
    await n.goto(URL0 + '/#/auction-setup?server=' + encodeURIComponent(URL0)); await n.waitForSelector('#aur-lt'); const t0 = await n.innerText('#aur-si .aur-iscm'), box = []; for (const t of ['*commish*', T[2]]) { await n.selectOption('#aur-lt', t); box.push((await n.innerText('#aur-lpn')).trim()); }
    ok(box.join('|') === 'The commissioner\'s password|Its password, from the commissioner', 'the password box says whose password it wants: ' + box.join('|')); await n.fill('#aur-lp', su.passwords[T[2]]); await n.click('#aur-lf2 button.primary'); await n.waitForFunction(() => DP.AU.v && DP.AU.v.me.t);
    await n.click('#aur-tabs [data-sec=team]'); const foot = await n.waitForSelector('.aur-acc').then((x) => x.textContent()), in0 = await n.evaluate(() => DP.inSeason('auction-admin')), t1 = await sign(); await n.screenshot({ path: path.join(SHOT, 'people-iscm.png') });
    await n.click('#aur-si .aur-iscm a'); await n.fill('#aur-cpw', 'commish-pass-1'); await n.click('#aur-elev button'); await n.waitForSelector('[data-cm]'); await until(n, () => DP.inSeason('auction-admin')); const in1 = await n.evaluate(() => DP.inSeason('auction-admin')); await n.evaluate(() => { location.hash = '#/auction-setup'; }); await n.waitForSelector('#aur-si [data-si=out]');
    ok(/Sign in as your own team first[\s\S]+Commissioner page[\s\S]+No team/.test(t0) && /Running the auction\? Commissioner page/.test(foot) && /opens the Commissioner page on this device/.test(t1) && !in0 && in1 && !await n.$('.aur-iscm'), 'the commissioner on a new device: told where that page is before and after signing in, and once it\'s open it\'s in the menu: ' + JSON.stringify([t0, foot, t1, in0, in1])); await n.context().close();
    // the team's next phone: the page is in its menu before the password was typed there, in nobody else's; and a tick at the sign-in goes straight to it
    const n2 = await login(T[2], phone), it = (pg) => pg.evaluate(() => [DP.inSeason('auction-admin'), !!DP.AU.v.me.c]); await until(n2, () => DP.inSeason('auction-admin')); const has = [await it(n2), await it(b)]; await n2.evaluate(() => { location.hash = '#/auction-room'; }); await n2.waitForSelector('#aur-tabs [data-act=menu]'); await n2.tap('#aur-tabs [data-act=menu]'); await n2.tap('#nav a[href="#/auction-admin"]'); await n2.waitForSelector('#aur-cpw'); await n2.context().close();
    const n3 = await mk('tick', phone); await n3.goto(URL0 + '/#/auction-setup?server=' + encodeURIComponent(URL0)); await n3.waitForSelector('#aur-lcm'); await n3.selectOption('#aur-lt', T[0]); await n3.fill('#aur-lp', su.passwords[T[0]]); await n3.tap('.aur-cmn'); const th = await n3.$eval('.aur-cmn', (x) => Math.round(x.getBoundingClientRect().height)); await n3.tap('#aur-lf2 button.primary');
    ok(JSON.stringify(has) === '[[true,false],[false,false]]' && th >= 40 && await until(n3, () => /^#\/auction-admin/.test(location.hash) && document.querySelector('#aur-cpw')), 'the commissioner\'s other phone: that page is two taps away in the menu, in no other team\'s; a tick at the sign-in goes straight to its password: ' + JSON.stringify([has, th])); await n3.context().close(); }
  // ---- a commissioner who has a team too: what a tool of their own does to that team is said with the tool's own answer (nothing did: their own moves aren't news to them)
  { v = await view(); const p = doc.pool.map((x) => x.id).find((x) => !v.done.some((d) => d.pid === x)), who = nm(p), n4 = await login(T[0]); await n4.evaluate(() => DP.AU.h.api('POST', '/api/elevate', { password: 'commish-pass-1' })); await n4.reload(); await n4.waitForFunction(() => window.DP && DP.AU && DP.AU.v && DP.AU.v.me.c && DP.AU.v.me.t);
    await act({ type: 'cm.nominate', team: T[0], pid: p, amt: 100 }); v = await view(); const L = v.lots.find((l) => l.pid === p).id; await n4.evaluate(() => { location.hash = '#/auction-admin'; }); await n4.waitForSelector('[data-bidfor="' + L + '"]'); await said(n4);
    await n4.click('[data-bidfor="' + L + '"]'); await n4.selectOption('#aur-bft', T[1]); await n4.fill('#aur-bfa', '1.5'); await n4.click('#aur-bfok'); const all = [await heard(n4, /Bid entered for .+: \$1\.5M\. Your own team doesn't lead on .+ any more$/), (await said(n4)).pop()];
    await act({ type: 'cm.bid', team: T[0], lot: L, pid: p, amt: 200 }); await until(n4, (l) => DP.AU.v.lots.find((x) => x.id === l).bid === 200, L); await n4.waitForTimeout(500); await said(n4); await n4.click('[data-undo="' + L + '"]');
    all.push(await heard(n4, /Bid undone: now \$1\.5M, .+ leads\. Your own team doesn't lead on .+ any more$/), (await said(n4)).pop()); await n4.click('[data-undo="' + L + '"]'); await heard(n4, /Bid undone: now \$1\.0M/); const back = (await said(n4)).pop();
    ok(all[0] && all[2] && String(all[1]).includes(who) && !/own team/.test(back), 'a commissioner with a team hears it when a tool of their own costs that team its lead: ' + JSON.stringify(all.concat(back))); await act({ type: 'cm.void', lot: L }); await n4.context().close(); }
  // ---- the pool by position, in words
  const find = async (q) => { await b.fill('#aur-q', q); await b.waitForTimeout(400); return b.evaluate(() => { return { t: document.querySelector('#aur-nom').innerText }; }); };
  const g = await find('goalie'), d = await find('d'); ok(/Dodd/.test(g.t) && !/Gordon|Adler|Agard/.test(g.t), '"goalie" finds the goalies'); ok(/Adler/.test(d.t) && !/Gordon|Dodd|Agard/.test(d.t), '"d" finds the defensemen, not every name with a d in it'); await b.fill('#aur-q', '');

  // ---- a bid that comes too late
  v = await view(); const taken = v.done.map((x) => x.pid), free = doc.pool.map((x) => x.id).filter((x) => !taken.includes(x)), p1 = free[0], p2 = free[1];
  await act({ type: 'cm.nominate', team: T[1], pid: p1, amt: 100 }); v = await view(); const L1 = v.lots.find((l) => l.pid === p1).id;
  await b.waitForSelector('[data-quick="' + L1 + '"]'); await said(b); await b.route('**/api/act', async (r) => { await sleep(4500); r.continue().catch(() => {}); });
  await act({ type: 'cm.clock', lot: L1, secs: 10 }); await until(b, (id) => { const l = DP.AU.v.lots.find((x) => x.id === id); return l && l.ends - DP.AU.now() < 2500; }, L1); await b.click('[data-quick="' + L1 + '"]');
  ok(await heard(b, /Too late: your \$1\.1M bid on .+ got there after his clock ran out, so it doesn't count\. Club \d has him for \$1\.0M/), 'a bid that got there too late says whose, how much and who has him: ' + JSON.stringify(await said(b)));
  await b.unroute('**/api/act');
  // ---- the commissioner settles it: the chat beside the buttons, the refused bid with both times
  await b.evaluate((x) => DP.AU.act({ type: 'chat', text: x }), 'I bid on him in time');
  await cm.evaluate(() => { location.hash = '#/auction-admin'; }); await cm.waitForSelector('[data-refused], #aur-crep button'); ok(await until(cm, () => /I bid on him in time/.test((document.querySelector('#aur-csaid') || {}).textContent)), 'what a manager wrote in the chat is on the Commissioner page');
  await cm.evaluate(() => { const x = [...document.querySelectorAll('#aur-crep button, #aur-ctest button')].find((y) => /refused/i.test(y.textContent)); if (x) x.click(); }); await until(cm, () => /His clock ran out at/.test(document.body.innerText), null, 6000);
  const ref = await cm.evaluate(() => { const r = [...document.querySelectorAll('tr')].find((x) => /His clock ran out at/.test(x.textContent)); return r ? r.innerText.replace(/\s+/g, ' ') : ''; }); ok(/His clock ran out at \d+:\d\d:\d\d [AP]M, (\d+ seconds?|less than a second) before/.test(ref), 'the refused bid shows when it came and when his clock ran out: ' + JSON.stringify(ref));
  await cm.screenshot({ path: path.join(SHOT, 'people-refused.png'), fullPage: true });
  await b.evaluate(() => { location.hash = '#/auction-log'; }); await b.waitForSelector('.aur-feed-l li'); ok(await b.evaluate(() => [...document.querySelectorAll('.aur-feed-l li')].slice(0, 5).every((x) => /\d:\d\d:\d\d\s[AP]M/.test(x.textContent))), 'the bid history shows seconds');
  // ---- put back up: everyone hears it, with the price and the time left
  await b.evaluate(() => { location.hash = '#/auction-room'; }); await b.waitForSelector('#aur-lots'); await said(b); await said(a); await said(cm); cm._asked.length = 0;
  await cm.click('[data-unsell="' + L1 + '"][data-how=reopen]');
  ok(await heard(b, /The commissioner put .+ back up for bids: \$1\.0M, Club \d leads, (1m 00s|\d+s) left/) && await heard(a, /back up for bids/), 'a sale put back up is told to every team: ' + JSON.stringify(await said(b)));
  ok(/starts at his winning bid, \$1\.0M, with Club \d in the lead and 1 min on his clock/.test(cm._asked[0] || ''), 'and the commissioner reads what it does first: ' + JSON.stringify(cm._asked[0])); ok(await heard(cm, /is back up for bids: every team is told/), 'not just "Done"');
  await act({ type: 'cm.clock', lot: L1, secs: 600 });
  // ---- an undo names the bid
  await act({ type: 'cm.nominate', team: T[1], pid: p2, amt: 100 }); v = await view(); const L2 = v.lots.find((l) => l.pid === p2).id; await b.waitForSelector('[data-quick="' + L2 + '"]'); await b.waitForTimeout(1800); /* (a card that has just appeared holds a tap back) */ await b.click('[data-quick="' + L2 + '"]');
  cm._asked.length = 0; await cm.waitForSelector('[data-undo="' + L2 + '"]:not([disabled])'); await cm.click('[data-undo="' + L2 + '"]'); await until(cm, (id) => DP.AU.v.lots.find((l) => l.id === id).bid === 100, L2);
  ok(new RegExp('^Undo ' + club(T[0]) + '\'s \\$1\\.1M bid on ' + nm(p2) + '\\?').test(cm._asked[0] || ''), 'the undo question names the team and the price: ' + JSON.stringify(cm._asked[0]));
  // ---- his history on a phone: every column on the screen, and how a wrong bid is taken back
  await a.waitForSelector('[data-hist="' + L2 + '"]'); await a.evaluate((id) => { document.querySelector('[data-hist="' + id + '"]').click(); }, L2); await a.waitForSelector('#modal-body table');
  const hist = await a.evaluate(() => { const t = document.querySelector('#modal-body table').getBoundingClientRect(); return { fits: t.right <= document.documentElement.clientWidth + 1, text: document.querySelector('#modal-body').innerText }; });
  ok(hist.fits && /put him up/.test(hist.text) && /only be taken back by the commissioner: press Report at once/.test(hist.text) && await a.$('#modal-body [data-report]'), 'one player\'s history fits a phone and says who can take a bid back' + (hist.fits ? '' : ' (wider than the screen)')); await a.screenshot({ path: path.join(SHOT, 'people-history.png') });
  // Report from there: his name is in the box, the cursor after it, and his name alone isn't a report
  await a.click('#modal-body [data-report]'); await a.waitForSelector('#aur-bugt'); const who = await a.evaluate((id) => DP.AU.pool[DP.AU.v.lots.find((l) => l.id === id).pid].n, L2);
  const rb = () => a.evaluate(() => { const t = document.querySelector('#aur-bugt'); return t ? [t.value, document.activeElement === t && t.selectionStart === t.value.length] : 'sent'; }), r0 = await rb(); await a.click('#aur-bugf .btn.primary'); const r1 = await rb();
  await a.keyboard.type('the last bid was a slip'); await a.click('#aur-bugf .btn.primary'); await a.waitForFunction(() => !document.querySelector('#modal-bg.open #aur-bugt'));
  const sent = await cm.evaluate(() => DP.AU.api('GET', '/api/reports').then((j) => (j.reports || []).map((x) => x.text)));
  ok(JSON.stringify([r0, r1]) === JSON.stringify([[who + ': ', true], [who + ': ', true]]) && sent.indexOf(who + ': the last bid was a slip') >= 0, 'Report from a player\'s history has his name already, and asks for more than that: ' + JSON.stringify([r0, sent]));
  // ---- away for a while: what it cost comes first, then what the commissioner changed
  const p3 = free[2]; await act({ type: 'cm.nominate', team: late, pid: p3, amt: 100 }); await a.evaluate(() => DP.ui.closeModal()); await until(a, (p) => DP.AU.v.lots.some((l) => l.pid === p), p3); await a.waitForTimeout(500); await a.goto('about:blank');
  await act({ type: 'cm.settings', patch: { extSecs: 45 } }); v = await view(); const L3 = v.lots.find((l) => l.pid === p3).id; await b.waitForSelector('[data-quick="' + L3 + '"]'); await b.waitForTimeout(1800); await b.click('[data-quick="' + L3 + '"]'); await until(b, (id) => DP.AU.v.lots.find((l) => l.id === id).bid === 110, L3);
  await a.goto(URL0 + '/#/auction-room'); await a.waitForSelector('#aur-since .aur-since li').catch(() => {}); const back = await a.$$eval('#aur-since li', (x) => x.map((y) => y.textContent));
  ok(back[0] && back[0].startsWith('Outbid on ' + nm(p3)) && back.findIndex((x) => /changed the clocks/.test(x)) > 0, '"Since you were last here" starts with what it cost, the new clocks come after: ' + JSON.stringify(back)); await a.screenshot({ path: path.join(SHOT, 'people-back.png') });
  // (on a laptop the notices are folded into one line: its words ran into each other, "(9:12 PM CST)Outbid on")
  await a.setViewportSize({ width: 1280, height: 800 }); await until(a, () => { const n = document.querySelector('.adr-nl'); return n && !n.hidden && /Since you were/.test(n.textContent); }, null, 6000); const fold = await a.evaluate(() => (document.querySelector('.adr-nl') || {}).textContent || ''); ok(/Since you were last here \([^)]+\): Outbid on /.test(fold), 'folded into one line, the notices still read: ' + JSON.stringify(fold.slice(0, 160))); await a.setViewportSize(phone.viewport); await a.waitForTimeout(400); await act({ type: 'cm.void', lot: L3 });
  // ---- paused: each clock's time on the Commissioner page, and the word stands out on the board
  await act({ type: 'cm.pause', why: 'Pizza is here' }); ok(await until(cm, () => /paused, .+ to go/.test(document.querySelector('#aur-cl').textContent)), 'while it\'s paused the Commissioner page says how long each player has left');
  await b.evaluate(() => { location.hash = '#/auction-board'; }); ok(await until(b, () => { const x = document.querySelector('.bd-st.warn'); return x && /Paused: Pizza is here/.test(x.textContent); }), 'and the board shows the pause in amber'); ok(await b.evaluate(() => { const o = [...document.querySelectorAll('.bd-how ol')]; return o.length === 2 && o.every((x) => x.children.length === 1); }), 'its bids are bids: not the sale, the sale put back up or the undo as well'); await b.screenshot({ path: path.join(SHOT, 'people-board.png') });
  ok(!errs.length, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 4).join(' | ') : ''));
  await browser.close(); console.log((fail ? '❌' : '✅') + ' what people see at a test night: ' + pass + ' passed, ' + fail + ' failed'); srv.kill(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  ✗ stopped: ' + (e.stack || e.message)); process.exit(1); });
