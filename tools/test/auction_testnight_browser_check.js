#!/usr/bin/env node
/* A test night in the browser (Playwright): tools/auction-server/test-night.js started on this computer only (--no-tunnel), its
   printed link opened, the test auction created from the filled-in form, the group message, a manager on a phone trying the
   things on the checklist against the computer's teams, a problem report, and the commissioner reading it and starting over.
   And what a commissioner can get wrong on the way: the passwords box closed by accident, an announcement nobody saw, a
   resume that gives everyone an hour, the Start button out of sight.
   Usage: node tools/test/auction_testnight_browser_check.js [folder for pictures]   (PORT=, and the port after it; else 9640-9779) */
'use strict';
const onAsk = require('./ask_kit');
const { chromium } = require('playwright'), cp = require('child_process'), http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const REPO = path.resolve(__dirname, '../..'), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-tn-')), SHOT = process.argv[2] || DIR, PORT = +process.env.PORT || 9640 + Math.floor(Math.random() * 40);
let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); c ? pass++ : fail++; };
(async () => {
  let out = ''; const p = cp.spawn(process.execPath, [path.join(REPO, 'tools/auction-server/test-night.js'), '--no-tunnel', '--port', String(PORT), '--dir', path.join(DIR, 'data')]);
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; }); process.on('exit', () => { try { p.kill('SIGTERM'); } catch (e) { /* gone */ } });
  let link = null; for (let i = 0; i < 100 && !link; i++) { await new Promise((r) => setTimeout(r, 200)); link = (/(http:\/\/\S+test=1)/.exec(out) || [])[1]; }
  ok(!!link, 'test-night.js prints the setup link'); if (!link) { console.log(out); process.exit(1); }
  const b = await chromium.launch(), errs = [], mk = async (name, o) => { const c = await b.newContext(Object.assign({ viewport: { width: 1280, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] }, o)), g = await c.newPage(); g.on('pageerror', (e) => errs.push(name + ': ' + e.message)); g.on('console', (m) => { if (m.type() === 'error' && !/live-data/.test(m.location().url) && !/status of 409/.test(m.text())) errs.push(name + ': ' + m.text()); }); g.dlg = []; onAsk(g, (d) => { g.dlg.push([d.type(), d.message(), d.defaultValue()]); d.accept(d.type() === 'prompt' ? d.defaultValue() : undefined); }); return g; };
  const wide = (g) => g.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), snap = (g, n) => g.screenshot({ path: path.join(SHOT, n + '.png') });
  // ------------------------------------------------ the commissioner: one link, one button
  const cm = await mk('cm'); await cm.goto(link); await cm.waitForSelector('#aur-sf');
  const f = await cm.evaluate(() => { const e = document.querySelector('#aur-sf').elements, g = (n) => (e[n].value !== undefined ? e[n].value : ''); return { why: e.why.value, name: g('name'), key: document.querySelector('#aur-skey').value.length, url: document.querySelector('#aur-surl').value, open: g('openH') + (e.openHu ? e.openHu.value : ''), ext: g('extH'), lots: g('maxLots'), calls: document.querySelector('#aur-scalls').checked, bots: document.querySelector('#aur-sbots').checked, sleep: e.sleepOn.checked, det: document.querySelector('#aur-new details').open }; });
  console.log('    ', JSON.stringify(f));
  ok(f.why === 'test' && f.name === 'Test auction' && f.key > 10 && /localhost/.test(f.url) && f.det && f.bots && !f.calls && !f.sleep, 'the form opens filled in for a test: key, address, quick clocks, computer players, no contract calls');
  await cm.waitForTimeout(400); await snap(cm, 'tn-setup');
  const low = (sel) => cm.evaluate((x) => Math.round(document.querySelector(x).getBoundingClientRect().bottom + window.scrollY), sel);
  const at = await low('#aur-sf button.btn.primary'); ok(at <= 900, '"Create the auction" is on the first screen (' + at + ' px down)');
  const sees = (sel) => cm.locator(sel).isVisible();
  await cm.click('#aur-sf [name=why][value=real]'); const r1 = [await sees('.aur-sbots'), await cm.isChecked('#aur-scalls')]; await cm.click('#aur-srules > summary'); const r2 = [await sees('#aur-sf [name=tz]'), await sees('#aur-sf [name=nomPerTeam]'), await sees('#aur-sf [name=nomTU]')];
  await cm.click('#aur-sf [name=why][value=test]'); const r3 = [await sees('.aur-sbots'), await sees('#aur-sf [name=tz]')]; await cm.selectOption('#aur-sf [name=nomMode]', 'turns'); r3.push(await sees('#aur-sf [name=nomPerTeam]'), await sees('#aur-sf [name=nomTU]'), await sees('#aur-sf [name=sleepBids]')); await cm.selectOption('#aur-sf [name=nomMode]', 'tokens'); await cm.click('#aur-srules > summary');
  ok(r1.join() === 'false,true' && r2.join() === 'true,true,false' && r3.join() === 'true,false,false,true,false', 'the form shows only the boxes that apply: no computer players in the real auction, no overnight times without the pause, no turn clock without turns');
  const mine = await cm.$eval('#aur-smine', (e) => e.options[8].value); await cm.selectOption('#aur-smine', mine);
  await cm.click('#aur-sf button.btn.primary'); await cm.waitForSelector('#aur-pwgc');
  await snap(cm, 'tn-passwords');
  // closed by accident (Esc, a click beside it) before anything was saved: every page says so, and they can be shown again
  const pwAll = () => cm.$$eval('#modal-body .aur-pw', (l) => l.map((x) => x.textContent).join()), pw0 = await pwAll(); await cm.keyboard.press('Escape'); await cm.waitForSelector('#aur-bar [data-pwshow]');
  ok(/haven't saved the passwords/.test(await cm.textContent('#aur-bar')), 'the passwords box closed too soon: the page says they aren\'t saved'); await cm.click('#aur-bar [data-pwshow]'); await cm.waitForSelector('#aur-pwgc'); ok(pw0.split(',').length === 15 && await pwAll() === pw0, '... and shows the same 15 again');
  const leave = await cm.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
  await cm.click('[data-pwone="0"]'); const one = await cm.evaluate(() => navigator.clipboard.readText()); ok(/Sign in: http\S+team=/.test(one) && /Your password: \S+/.test(one) && /Copied/.test(await cm.textContent('[data-pwone="0"]')), 'one team\'s Copy makes a whole message, and its button says it\'s done');
  await cm.click('#aur-pwgc');
  const msg = await cm.evaluate(() => navigator.clipboard.readText()); console.log('    ' + msg.split('\n').slice(0, 6).join('\n    '));
  const pws = msg.split('\n').filter((l) => /^.+: \S+$/.test(l) && !/^http/.test(l) && !/Dynasty Puck/.test(l)).map((l) => l.match(/^(.+): (\S+)$/).slice(1));
  ok(pws.length === 14 && !/ommissioner/.test(msg) && /auction-setup\?server=/.test(msg), 'the group message has the link and 14 passwords, not the commissioner\'s (' + pws.length + ')');
  // set up with contract calls, the same message asks for them (it said a test has none)
  await cm.evaluate(() => { DP.AU.pw.calls = true; }); await cm.click('#aur-pwgc'); const msg2 = await cm.evaluate(() => { DP.AU.pw.calls = false; return navigator.clipboard.readText(); });
  ok(/no contract calls/.test(msg) && !/no contract calls/.test(msg2) && /say which of your players you keep/.test(msg2), 'the group message says whether this test has contract calls');
  const gl = (/http\S+\.pdf/.exec(msg) || [])[0], gp = gl ? await fetch(gl).then(async (r) => [r.status, (await r.arrayBuffer()).byteLength], () => [0, 0]) : [0, 0]; ok(gp[0] === 200 && gp[1] > 1e5, 'the group message links to the quick guide, and it opens (' + gp + ')');
  await cm.click('#aur-pwcp'); const all = await cm.evaluate(() => navigator.clipboard.readText()); ok(leave && /Commissioner: \S+/.test(all) && await cm.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return !e.defaultPrevented; }), 'leaving the page asks until the commissioner\'s password is copied too');
  // the same page as a QR code, for a room full of phones: what's drawn is the link in the message
  const qrIs = (g, sel, url) => g.evaluate(([s, u]) => { const e = document.querySelector(s + ' svg.qr'); if (!e) return 'no code'; const t = document.createElement('div'); t.innerHTML = DP.qr(u); const r = e.getBoundingClientRect(); return t.firstChild.outerHTML === e.outerHTML ? (r.width >= 120 ? 'ok' : r.width + ' px') : 'another link'; }, [sel, url]);
  const signIn = (/(http:\/\/\S+auction-setup\?server=\S+)/.exec(msg) || [])[1];
  ok(!await cm.locator('#modal-body [data-aqr], #modal-body svg.qr').count() && /shows it as a QR code/.test(await cm.textContent('#modal-body')), 'the passwords box has no code to hold up to a room (the passwords would show): it says where the code is');
  await cm.click('text=Done'); await cm.waitForSelector('#aur-ctest .card');
  ok(!cm.dlg.length && !/haven't saved/.test(await cm.textContent('#aur-bar')), 'then nothing asks any more'); ok(await cm.evaluate((t) => { const m = DP.AU.me(); return m.t === t && m.c; }, mine), 'the commissioner is signed in as their own team too, with the commissioner\'s tools');
  const st = await low('[data-cm=start]'); ok(st <= 900 && /plays the other 13/.test(await cm.textContent('.aur-test')), '"Start the auction now" is on the first screen (' + st + ' px down)'); await snap(cm, 'tn-admin');
  ok(/computer plays/.test(await cm.textContent('#aur-ctest')) && /None yet/.test(await cm.textContent('#aur-crep')), 'the commissioner\'s page has "This test" and "Problems reported"');
  await cm.click('[data-srv=devices]'); await cm.waitForSelector('#aur-notin'); ok(/^1 of 14 teams have signed in/.test(await cm.textContent('#aur-notin')) && await cm.locator('#aur-notin .teamchip').count() === 13, '"Who\'s signed in" names the 13 that aren\'t yet');
  await cm.click('[data-srv=signin]'); await cm.click('.aur-form [data-aqr], .card [data-aqr]'); const q2 = await qrIs(cm, '.aur-qr', signIn);
  const tv = await cm.context().newPage(); await tv.setViewportSize({ width: 1920, height: 1080 }); await tv.goto(cm.url().replace(/#.*$/, '') + '#/auction-board'); await tv.waitForSelector('.bd-join', { timeout: 15000 }); const q3 = await qrIs(tv, '.bd-join', signIn); await snap(tv, 'tn-board-join');
  ok(q2 === 'ok' && q3 === 'ok', 'the Commissioner page has the sign-in page and its code; the board shows the code until the auction opens (' + q2 + ', ' + q3 + ')');
  ok((await cm.evaluate(() => DP.AU.act({ type: 'cm.start' }))).ok, 'started');
  ok(await tv.waitForSelector('.bd-join', { state: 'detached', timeout: 15000 }).then(() => true, () => false), '... and takes it off once it opens');
  await tv.setViewportSize({ width: 1360, height: 900 }); await tv.waitForTimeout(300); const bd = await tv.evaluate(() => { const r = [...document.querySelectorAll('.bd-side tbody tr')].map((x) => Math.round(x.getBoundingClientRect().height)), d = document.documentElement; return [r.length, Math.max(...r), Math.max(...[...document.querySelectorAll('.bd-side .tn')].map((x) => x.scrollWidth - x.clientWidth)), d.scrollWidth - d.clientWidth]; });
  ok(bd[0] === 14 && bd[1] <= 32 && bd[2] <= 0 && bd[3] <= 0, 'on a laptop every team in "Cap space" has its name on one line, whole (' + bd + ')'); await tv.close();
  // ------------------------------------------------ a manager on a phone
  // (a team the computer hasn't left in the lead anywhere: that one signs in to a box about its bids, and to players with one
  // button. Picked with the auction paused, so the computer can't take the lead for it meanwhile; a team signed in is its own)
  await cm.waitForFunction(() => DP.AU.v.lots.length >= 2, null, { timeout: 40000 }); await cm.evaluate(() => DP.AU.act({ type: 'cm.pause' })); await cm.waitForFunction(() => DP.AU.v.paused);
  const free = await cm.evaluate(() => { const v = DP.AU.v, me = DP.AU.me().t; return v.teams.filter((t) => t.t !== me && !v.lots.concat(v.done).some((l) => l.by === t.t || l.nomBy === t.t)).map((t) => t.name); }), mp = pws.find((x, i) => i !== 5 && free.includes(x[0]));
  const m = await mk('phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await m.goto((/(http:\/\/\S+auction-setup\?server=\S+)/.exec(msg) || [])[1]); await m.waitForSelector('#aur-lt');
  // what the menu holds: the row at the top and the list under More, and only what there is a use for
  const menu = (g) => g.evaluate(() => { const L = (s) => [...document.querySelectorAll(s)].map((x) => x.getAttribute('href').replace('#/auction-', '')).join(' '), a = L('#famtabs .tabs1 a'), b = L('#nav .hubp a[href^="#/auction-"]'); return a === b ? a : 'the row: ' + a + ', the menu: ' + b; });
  const NIGHT = 'room plan market teams results rules', mn0 = await menu(m), mnc = await menu(cm); ok(mn0 === 'setup plan' && mnc === NIGHT + ' admin', 'before the sign-in the menu has the way in and My plan, the commissioner\'s all of it with Commissioner last (' + mn0 + '; ' + mnc + ')'); ok(await cm.locator('.aur-me a[href="#/auction-setup"] .teamchip').first().isVisible(), 'on a wide screen the team\'s name in the bar leads back to the sign-in');
  const team = await m.evaluate((n) => { const s = document.querySelector('#aur-lt'); const o = [...s.options].find((x) => x.textContent.trim() === n); s.value = o.value; return o.value; }, mp[0]);
  await m.fill('#aur-lp', mp[1]); await m.click('#aur-lf2 button'); await m.waitForSelector('.aur-test'); await m.waitForSelector('.aur-try'); await cm.evaluate(() => DP.AU.act({ type: 'cm.resume' })); await m.waitForFunction(() => !DP.AU.v.paused);
  ok(/Nothing counts/.test(await m.textContent('.aur-test')) && /2 of 14 teams signed in/.test(await cm.textContent('.aur-test')), 'the bar on every page: ' + (await cm.textContent('.aur-test')).trim());
  await m.waitForFunction(() => DP.AU.v.lots.length >= 2 && document.querySelectorAll('.aur-lot').length >= 2, null, { timeout: 40000 });
  ok(await menu(m) === NIGHT, 'a manager\'s menu once signed in: the room, my plan, the market, teams & cap, results and the rules, nothing else (' + await menu(m) + ')');
  // the first screen is for the players: the first one, with both his buttons, above the bar at the bottom, and the money line in view
  await m.waitForFunction(() => !/^(Connecting|Paused by)/.test((document.querySelector('.aur-bar') || document.body).innerText.trim()) && ![...document.querySelectorAll('.callout.warn')].some((x) => /^Paused by the commissioner/.test(x.innerText)), null, { timeout: 15000 }).catch(() => {});   // (going on again is on the screen, not only in the data)
  const fold = await m.evaluate(() => { const r = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect() : { top: 9999, bottom: 9999, height: 0 }; }; scrollTo(0, 0); return { card: Math.round(r('.aur-lot').top), act: Math.round(r('.aur-lot .aur-act').bottom), bar: Math.round(r('#aur-tabs').top), me: Math.round(r('.aur-me').bottom), btns: document.querySelectorAll('.aur-lot:first-child .aur-act button').length, h: Math.round(r('.aur-lot .aur-quick').height), site: getComputedStyle(document.querySelector('#tabbar')).display, off: document.querySelector('#aur-off').hidden ? 0 : document.querySelector('#aur-off').innerText }; });
  ok(fold.act <= fold.bar && fold.card < 420 && fold.me < fold.card && fold.btns === 2 && fold.h >= 40 && fold.site === 'none', 'a phone\'s first screen has a player with his two buttons, under the money line ' + JSON.stringify(fold) + (fold.card < 420 && fold.act <= fold.bar ? '' : ' above him: ' + await m.evaluate(() => { const b = document.querySelector('.aur-lot').getBoundingClientRect().top, box = (e) => e.getBoundingClientRect(), fits = (e) => box(e).height > 6 && box(e).bottom <= b + 1 && box(e).top >= -1; return [...document.querySelectorAll('body *')].filter((e) => fits(e) && !fits(e.parentElement)).map((e) => (e.id || e.className || e.tagName) + ' ' + Math.round(box(e).top) + '-' + Math.round(box(e).bottom) + ' "' + (e.innerText || '').replace(/\s+/g, ' ').slice(0, 60) + '"').join(' | '); })));
  await m.evaluate(() => scrollTo(0, 900)); await m.waitForTimeout(250);
  ok(await m.evaluate(() => { const r = document.querySelector('.aur-me').getBoundingClientRect(); return r.top > 40 && r.top < 70 && /Can bid up to \$/.test(document.querySelector('.aur-me').innerText); }), 'the most you can bid stays on the screen while scrolling'); await m.evaluate(() => scrollTo(0, 0));
  // a clock is red only near its own end (every clock of a quick test was red from the start)
  ok(await m.evaluate(() => { const ms = DP.AU.v.settings.openSecs * 1000; return Array.from(document.querySelectorAll('.aur-lot .aur-clk[data-ends]')).filter((x) => +x.dataset.ends - DP.AU.now() > ms * 0.5).every((x) => x.className === 'aur-clk'); }), 'clocks with more than half their time left aren\'t red or amber');
  // the group chat's link again, on a phone that's signed in: the room, not a sign-in form
  await m.goto('about:blank'); await m.goto((/(http:\/\/\S+auction-setup\?server=\S+)/.exec(msg) || [])[1]);
  ok(await m.waitForSelector('.aur-lot', { timeout: 15000 }).then(() => 1, () => 0) && /#\/auction-room$/.test(m.url()), 'the same link on a signed-in phone opens the room: ' + m.url().replace(/.*#/, '#'));
  await snap(m, 'tn-room-phone'); ok(await wide(m), 'no sideways scroll on a phone');
  const al = await m.$$eval('.aur-lot', (xs) => xs.map((c) => Math.round(c.querySelector('.aur-pline .aur-pos').getBoundingClientRect().left - c.querySelector('.aur-pl1').getBoundingClientRect().left)));
  ok(al.length && al.every((x) => Math.abs(x) <= 1), 'the position line starts right under the name (' + al + ')');
  // the Market's list with its buttons, and later the sales: whole on a 390 px screen (the hometown text once pushed the buttons off it)
  const fits = async (r, t) => { await m.evaluate((x) => { location.hash = '#/' + x; }, r); await m.waitForSelector(t, { timeout: 15000 }); await m.waitForTimeout(300); return m.$eval(t, (x) => x.parentNode.scrollWidth - x.parentNode.clientWidth); };
  const fm0 = await fits('auction-market', 'table.aur-best'); ok(fm0 <= 1, 'Market: the players left fit a phone, buttons and all (' + fm0 + ' px over)');
  // (one with a max set: "$13.25M" is the widest thing a button there says)
  await m.evaluate(() => { const b = document.querySelector('.aur-mb [data-pre]'); b.innerHTML = '<span class="m">Max</span> <span class="w">$13.25M</span>'; });
  const mr = await m.$$eval('table.aur-best tbody tr', (xs) => xs.map((r) => ({ h: Math.round(r.getBoundingClientRect().height), b: [...r.querySelectorAll('.aur-mb .btn')].map((x) => { const q = x.getBoundingClientRect(); return [Math.round(q.width), Math.round(q.height), Math.round(q.top), x.scrollWidth > x.clientWidth]; }) })));
  ok(mr.length && mr.every((r) => r.h <= 100 && r.b.length === 3 && r.b.every((x) => x[0] >= 40 && x[1] >= 40 && x[2] === r.b[0][2] && !x[3])), 'Market on a phone: short rows, the three buttons side by side and at least 40 px each way (' + JSON.stringify(mr[0]) + ')');
  await cm.evaluate(async (mine) => { const S = DP.AU.state(), p = Object.keys(S.pool).filter((x) => DPA.available(S, x)).sort((a, b) => S.pool[b].n.length - S.pool[a].n.length)[0]; return DP.AU.act({ type: 'cm.assign', pid: p, team: DP.AU.v.teams.filter((x) => x.t !== mine)[2].t, amt: 1250, why: 'test' }); }, team);   // (not to the phone's own team: a player won ticks one of its things to try)
  const fr0 = await fits('auction-results', 'table.aur-res'); ok(fr0 <= 1, 'Results: the sales fit a phone (' + fr0 + ' px over)');
  ok(await m.evaluate(() => { const v = DP.AU.v, r = document.querySelector('table.aur-res tbody tr'), d = v.done.filter((x) => !x.ret && !x.void)[0]; return r.innerText.includes(v.teams.find((x) => x.t === d.by).name); }), '... and name the team in full');
  await m.evaluate(() => { location.hash = '#/auction-calls'; }); await m.waitForSelector('#aur-cxs .card'); ok(/^Nothing to do here in this auction/.test(await m.innerText('#aur-cxs .card')), 'Contract calls in a test without them says there is nothing to do');
  // what left the menu is a tap away in the room: the way back to the sign-in (under My team), and the board
  await m.evaluate(() => { location.hash = '#/auction-room?s=team'; }); await m.waitForSelector('.aur-acc a', { state: 'visible' }); await m.click('.aur-acc a'); await m.waitForSelector('#aur-si [data-si=out]'); ok(/Signed in to/.test(await m.innerText('#aur-si')) && await menu(m) === NIGHT.replace('room', 'room setup'), 'My team leads back to the sign-in: change the password, sign out');
  await m.evaluate(() => { location.hash = '#/auction-room'; }); await m.waitForSelector('.aur-tv a'); await m.click('.aur-tv a'); await m.waitForSelector('.bd-lot'); ok(await menu(m) === 'room plan market board teams results rules', 'the room\'s button opens the TV board'); await m.evaluate(() => { location.hash = '#/auction-room'; }); await m.waitForSelector('.aur-lot'); ok(await menu(m) === NIGHT, '... and it\'s gone from the menu after it');
  // elsewhere on the site while it runs: a way back that says what's up
  await m.evaluate(() => { location.hash = '#/players'; }); await m.waitForSelector('#aur-back', { timeout: 8000 }).catch(() => {}); ok(/Back to the auction/.test(await m.innerText('#aur-back').catch(() => '')) && await m.evaluate(() => { const r = document.querySelector('#aur-back').getBoundingClientRect(), t = document.querySelector('#tabbar').getBoundingClientRect(); return r.bottom <= t.top && r.left >= 0 && r.right <= document.documentElement.clientWidth; }), 'on another page of the site: a button back to the auction, above the phone\'s bar'); await snap(m, 'tn-back-phone');
  await m.click('#aur-back'); await m.waitForSelector('.aur-lot'); ok(!(await m.$('#aur-back')), '... gone in the room');
  await m.evaluate(() => { location.hash = '#/auction-room'; }); await m.waitForSelector('.aur-lot');
  const act = (a) => m.evaluate((x) => DP.AU.act(x), a);
  const pid = await m.evaluate(() => { const S = DP.AU.state(); return Object.keys(S.pool).filter((x) => DPA.available(S, x)).sort((a, b) => (S.pool[b].v || 0) - (S.pool[a].v || 0))[0]; });
  const top1 = await m.evaluate(() => { const t = document.querySelector('.aur-try'), l = document.querySelector('.aur-lot'), y = (x) => Math.round(x.getBoundingClientRect().top), b = [...document.querySelectorAll('.aur-me > span:not(.aur-more), .aur-me > a')].filter((x) => x.offsetHeight); return { t: t && t.offsetHeight > 0 ? y(t) : 'none', l: l ? y(l) : 'none', cut: b.filter((x) => x.getClientRects().length !== 1 || getComputedStyle(x).whiteSpace !== 'nowrap').map((x) => x.className + ' ' + x.innerText + ' ' + x.getClientRects().length + ' ' + getComputedStyle(x).whiteSpace), tried: localStorage.getItem(Object.keys(localStorage).find((k) => /try/.test(k)) || '') }; });
  ok(top1.t !== 'none' && top1.l !== 'none' && top1.t < top1.l && !top1.cut.length, 'on a phone the checklist starts above the players, and the money line breaks between its parts only' + (top1.t < top1.l && !top1.cut.length ? '' : ': ' + JSON.stringify(top1)));
  const over = await m.evaluate((p) => { const S = DP.AU.state(); return DP.AU.act({ type: 'nominate', pid: p, amt: DPA.capFor(S, DP.AU.me().t, p) + 100 }); }, pid); ok(!over.ok, 'too much is refused: ' + over.err);
  const nr = await act({ type: 'nominate', pid, amt: await m.evaluate(() => DP.AU.v.settings.minBid) }); ok(nr.ok, 'the manager puts a player up: ' + (nr.err || 'ok'));
  await act({ type: 'max', pid, amt: 300 }); await act({ type: 'chat', text: 'hello from my phone' });
  await m.waitForFunction(() => ['nom', 'max', 'over', 'chat'].every((k) => { const i = document.querySelector('[data-try="' + k + '"]'); return i && i.checked; }), null, { timeout: 8000 }).catch(() => {});
  const t = await m.$$eval('[data-try]', (l) => l.filter((x) => x.checked).map((x) => x.dataset.try)); ok(['nom', 'max', 'over', 'chat'].every((k) => t.includes(k)), 'the checklist ticks itself: ' + t.join(', '));
  ok(!(await m.$eval('.aur-try', (x) => x.open)), 'on a phone the checklist is one line until it\'s opened');
  await m.evaluate(() => { document.querySelector('.aur-try').open = true; document.querySelector('.aur-try').scrollIntoView(); }); await snap(m, 'tn-try-phone');
  await m.click('[data-try="sleep"]'); await m.waitForTimeout(1200); ok(await m.isChecked('[data-try="sleep"]'), 'one can be ticked by hand, and stays ticked while bids come in');
  await m.click('.aur-bar [data-report]'); await m.fill('#aur-rt', 'The clock jumped when I came back\nfrom the other app'); await snap(m, 'tn-report-phone'); await m.click('#aur-rf button.primary');
  await cm.waitForFunction(() => /The clock jumped/.test(document.querySelector('#aur-crep').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(/The clock jumped when I came back/.test(await cm.textContent('#aur-crep')), 'the report shows on the commissioner\'s page by itself: ' + (await cm.textContent('#aur-crep li')).replace(/\s+/g, ' ').slice(0, 140));
  ok(/Auction room/.test(await cm.textContent('#aur-crep li')) && !/auction-room/.test(await cm.textContent('#aur-crep li')), '... with the page\'s name, not its code');
  await cm.evaluate(() => document.querySelector('#aur-ctest').scrollIntoView()); await snap(cm, 'tn-cards');
  // ticked off: out of the count, into a folded list; the manager sees it where they wrote it, and nothing new anywhere else
  const bar0 = await m.innerText('.aur-bar'); await m.click('.aur-bar [data-report]'); await m.waitForSelector('#aur-rmine li'); const sent = await m.innerText('#aur-rmine'); await m.keyboard.press('Escape');
  await cm.click('#aur-crep [data-repdone]'); await cm.waitForSelector('#aur-crep .aur-repd', { timeout: 8000 }).catch(() => {}); const cr = await cm.evaluate(() => { const c = document.querySelector('#aur-crep'), d = c.querySelector('.aur-repd'); return [c.querySelector('h2').innerText, d && d.innerText.trim(), d && d.open, /Nothing left to look at/.test(c.innerText)]; });
  ok(cr[0] === 'Problems reported' && cr[1] === 'Done (1)' && cr[2] === false && cr[3], '"Done" takes a report out of the count and into a closed list: ' + JSON.stringify(cr));
  await m.waitForFunction(() => !document.querySelector('#modal-bg').classList.contains('open')); await m.click('.aur-bar [data-report]'); await m.waitForSelector('#aur-rmine li'); const seen = await m.innerText('#aur-rmine'); await snap(m, 'tn-report-seen'); await m.keyboard.press('Escape'); await m.waitForFunction(() => !document.querySelector('#modal-bg').classList.contains('open'));
  ok(/^What you reported\s+Sent/.test(sent) && /^What you reported\s+Seen by the commissioner/.test(seen) && /The clock jumped/.test(seen) && !/Seen by/.test(await m.innerText('body')) && (await m.innerText('.aur-bar')) === bar0, 'the manager reads "Seen by the commissioner" in the Report box, and nowhere else');
  await cm.click('#aur-crep .aur-repd > summary'); await cm.click('#aur-crep .aur-repd [data-repdone]'); await cm.waitForSelector('#aur-crep .aur-repd', { state: 'detached', timeout: 8000 }).catch(() => {}); const hb = await cm.textContent('#aur-crep h2'); ok(hb === 'Problems reported (1)' && !await cm.$('#aur-crep .aur-repd'), '"Back on the list" counts it again: ' + hb);
  // ------------------------------------------------ an announcement, a pause and a resume
  await cm.fill('#aur-note input', 'Break at nine'); await cm.click('#aur-note button'); await m.waitForSelector('.aur-ann', { timeout: 8000 }).catch(() => {});
  ok(/From the commissioner: Break at nine/.test(await m.textContent('#aur-bar')) && !(await cm.$('.aur-ann')), 'an announcement is at the top of a manager\'s page'); await snap(m, 'tn-announce-phone');
  await m.click('[data-annok]'); await m.reload(); await m.waitForSelector('.aur-lots'); await m.waitForTimeout(500); ok(!(await m.$('.aur-ann')), '... until it\'s been read, and stays away after a reload');
  cm.dlg.length = 0; await cm.evaluate(() => DP.AU.act({ type: 'cm.pause', why: 'Paused by the commissioner' })); await m.waitForFunction(() => DP.AU.v.paused); await m.waitForTimeout(300);
  const pz = await m.textContent('#aur-bar'); ok(pz.split('Paused by the commissioner').length === 2 && /Paused by the commissioner\.\s+Clocks are stopped, and nobody can bid/.test(pz), 'the pause is said once');
  // (a pause longer than a player had left: his card said "closing…" and lost its buttons, with nothing closing)
  await m.evaluate(() => { window._now = DP.AU.now; DP.AU.now = () => window._now() + 36e5; DP.AU.redraw(); }); await m.waitForTimeout(300);
  const lg = await m.evaluate(() => Array.from(document.querySelectorAll('.aur-lot')).map((x) => /closing/.test(x.innerText) || !/paused/.test(x.innerText) || !x.querySelector('.aur-act button'))); ok(lg.length && !lg.some(Boolean), 'an hour into a pause every player is still "paused", with his buttons (' + lg.length + ')'); await snap(m, 'tn-pause-phone');
  await m.evaluate(() => { DP.AU.now = window._now; DP.AU.redraw(); });
  await cm.click('[data-cm=resume]'); await m.waitForFunction(() => !DP.AU.v.paused); ok(cm.dlg.length === 1 && cm.dlg[0][2] === '1', 'Resume starts from this auction\'s clocks, not an hour: ' + cm.dlg.map((d) => d[2]).join());
  // one the manager bid on goes to someone else: said, with the team and the price
  const L0 = await m.evaluate((x) => { const v = DP.AU.v, me = DP.AU.me().t, S = DP.AU.state(), l = v.lots.find((y) => y.pid === x); window._t = []; const f = DP.U.toast; DP.U.toast = function (s) { window._t.push(s); return f.apply(this, arguments); }; const r = v.teams.filter((t) => t.t !== me).sort((a, b) => b.maxNow - a.maxNow)[0]; return l ? { id: l.id, t: r.t, name: r.name, n: DP.AU.pool[x].n, amt: Math.max(DPA.nextBid(S, l), 600) } : null; }, pid);
  if (L0) { await cm.evaluate((x) => DP.AU.act({ type: 'cm.bid', team: x.t, lot: x.id, amt: x.amt }), L0); await cm.evaluate((x) => DP.AU.act({ type: 'cm.clock', lot: x.id, secs: 10 }), L0); await m.waitForFunction((x) => DP.AU.v.done.some((d) => d.id === x), L0.id, { timeout: 40000 }).catch(() => {}); await m.waitForTimeout(300); }
  const lost = await m.evaluate(() => window._t || []); ok(L0 && lost.some((x) => x.includes(L0.n + ' went to ')), 'a player the manager bid on went to another team: it says so (' + (lost.filter((x) => / went to /.test(x))[0] || lost.slice(-3).join(' / ')) + ')');
  await cm.click('[data-cm=end]'); await cm.waitForTimeout(300); ok(await cm.evaluate(() => DP.AU.v.status === 'live' && document.querySelector('#modal-bg').classList.contains('open') && /still up/.test(document.querySelector('#modal-body').textContent)), 'End the auction with players up says what to do first');
  await cm.keyboard.press('Escape'); await cm.waitForFunction(() => !document.querySelector('#modal-bg').classList.contains('open'));
  // ------------------------------------------------ a front that never lets the live stream through, as Cloudflare says of its quick tunnels
  const HP = PORT + (process.env.PORT ? 1 : 100), held = http.createServer((q, r) => {
    if (q.method === 'GET' && q.url.startsWith('/api/events')) return;   // never answered
    const u = http.request({ host: '127.0.0.1', port: PORT, path: q.url, method: q.method, headers: q.headers }, (x) => { r.writeHead(x.statusCode, x.headers); x.pipe(r); }); u.on('error', () => r.destroy()); q.pipe(u);
  }).listen(HP, '127.0.0.1');
  // signed out: what the room is and the way in, none of the controls
  const out0 = await mk('signedout', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await out0.goto('http://localhost:' + PORT + '/#/auction-room'); await out0.waitForSelector('.aur-door');
  const dr = await out0.evaluate(() => { const vis = (x) => x.getClientRects().length > 0; return [Array.from(document.querySelectorAll('.aur-door a')).map((x) => x.innerText.trim()), Array.from(document.querySelectorAll('#main button, #main input')).filter(vis).length, /open now|opens/i.test(document.querySelector('.aur-door').innerText)]; });
  ok(dr[0].join() === 'Sign in,Try the practice room' && dr[1] === 0, 'signed out, the room is one card with Sign in and the practice room, and no other controls: ' + JSON.stringify(dr)); await snap(out0, 'tn-door-phone');
  // every other page of the room says what will be on it, with the same two buttons
  const says = []; for (const r of ['room', 'calls', 'market', 'board', 'log', 'results', 'recap', 'teams', 'rules', 'admin']) { await out0.evaluate((x) => { location.hash = '#/auction-' + x; }, r); await out0.waitForTimeout(250); says.push(await out0.evaluate(() => { const d = document.querySelector('.aur-door'); return d ? [d.querySelector('h2').innerText, d.querySelector('p').innerText, Array.from(d.querySelectorAll('a')).map((x) => x.innerText.trim()).join()] : ['', '', '']; })); }
  ok(new Set(says.map((x) => x[0])).size === 10 && new Set(says.map((x) => x[1])).size === 10 && says.every((x) => x[2] === 'Sign in,Try the practice room' && x[1].length < 200), 'signed out, each page says in its own words what will be there: ' + says.map((x) => x[0]).join(' / ')); await out0.context().close();
  const w = await mk('held'); await w.goto('http://localhost:' + PORT + '/#/auction-setup?server=' + encodeURIComponent('http://localhost:' + HP)); await w.waitForSelector('#aur-lt');
  await w.selectOption('#aur-lt', { label: pws[5][0] }); await w.fill('#aur-lp', pws[5][1]); await w.click('#aur-lf2 button');
  const slow = await w.waitForFunction(() => /every few seconds/.test((document.querySelector('.aur-conn') || {}).textContent), null, { timeout: 25000 }).then(() => 1, () => 0);
  ok(slow, 'no live stream: the room says it checks every few seconds: ' + await w.textContent('.aur-conn').catch(() => ''));
  let worst = 0; for (let i = 0; i < 3; i++) { const x = 'late? ' + i; await act({ type: 'chat', text: x }); const t0 = Date.now(); await w.waitForFunction((y) => DP.AU.log.some((e) => e.x === y), x, { timeout: 25000 }).catch(() => {}); worst = Math.max(worst, Date.now() - t0); }
  ok(worst < 6000, 'and what others do shows within seconds (' + (worst / 1000).toFixed(1) + ' s)');
  await w.context().close(); held.close(); held.closeAllConnections();
  // ------------------------------------------------ the test started again: a new free address (two names here for the same server)
  // (says: what the server at the new address claims in its hello; keys: the addresses a sign-in was sent to)
  const at0 = (n) => 'https://' + n + '.trycloudflare.com', lk = (n) => 'http://localhost:' + PORT + '/#/auction-setup?server=' + encodeURIComponent(at0(n)), night = async (name) => {
    const N = await mk(name, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); N.up = 'one'; N.says = null; N.keys = new Set();
    await N.route('https://*.trycloudflare.com/**', async (r) => {
      const q = r.request(), u = new URL(q.url()); if (q.headers().authorization) N.keys.add(u.host.split('.')[0]);
      if (u.host !== N.up + '.trycloudflare.com' || u.pathname === '/api/events') return r.abort();
      const x = await r.fetch({ url: 'http://localhost:' + PORT + u.pathname + u.search }); return N.says && u.pathname === '/api/hello' ? r.fulfill({ response: x, json: Object.assign(await x.json(), N.says) }) : r.fulfill({ response: x });
    });
    N.open = async (n) => { await N.goto('about:blank'); N.keys.clear(); await N.goto(lk(n)); }; N.main = async () => (await N.innerText('#main')).replace(/\s+/g, ' ');
    N.signIn = async (t, pw) => { await N.open('one'); await N.waitForSelector('#aur-lt'); await N.selectOption('#aur-lt', { label: t }); await N.fill('#aur-lp', pw); await N.click('#aur-lf2 button'); await N.waitForFunction(() => /^#\/auction-room/.test(location.hash) && DP.AU.v, null, { timeout: 15000 }); return N.evaluate(() => DP.AU.me().t); };
    N.end = async () => { errs.splice(0, errs.length, ...errs.filter((x) => !x.startsWith(name + ': Failed to load resource'))); await N.context().close(); }; return N;
  };
  const N = await night('night'), T1 = await N.signIn(pws[5][0], pws[5][1]);
  N.up = 'two'; await N.open('one'); await N.waitForFunction(() => /Look for a newer link in the group chat/.test(document.querySelector('#main').innerText), null, { timeout: 15000 }).catch(() => {});
  ok(/Look for a newer link in the group chat/.test(await N.main()), 'a link from before the restart says to look for a newer one: ' + (await N.main()).slice(0, 160)); await snap(N, 'tn-oldlink-phone');
  N.says = { room: 'another-one' }; await N.open('two'); await N.waitForSelector('#aur-lt'); await N.waitForTimeout(700); const nw = await N.main(); ok(/new address each time/.test(nw) && !/different server|Can't reach/.test(nw) && !N.keys.has('two'), 'another test at a new address: sign in, no warning, and the old sign-in isn\'t sent there'); await snap(N, 'tn-newlink-phone');
  N.says = null; await N.open('two'); ok(await N.waitForFunction(() => /^#\/auction-room/.test(location.hash) && DP.AU.v, null, { timeout: 15000 }).then(() => 1, () => 0) && await N.evaluate(() => DP.AU.conn.url + ' ' + DP.AU.me().t) === at0('two') + ' ' + T1, '... the same test at a new address: straight into the room, still signed in'); await N.end();
  // the window's setup link clicked again, by the commissioner and on a device that isn't signed in: it's there already, and where to go
  const again = async (g, sel) => { await g.goto('about:blank'); await g.goto(link); await g.waitForSelector(sel, { timeout: 15000 }).catch(() => {}); return g.evaluate(() => { const a = document.querySelector('#aur-already'), d = document.querySelector('#aur-new > details'); return [a ? a.innerText.replace(/\s+/g, ' ') : '', d.open]; }); };
  const st0 = await mk('stranger'), a1 = await again(cm, '#aur-already a'), a2 = await again(st0, '#aur-already'); await snap(cm, 'tn-setuplink-again'); await st0.context().close();
  ok(/^Test auction is set up already.* To the Commissioner page$/.test(a1[0]) && /Sign in below/.test(a2[0]) && !a1[1] && !a2[1], 'the setup link again: "set up already", the way on, and the form closed: ' + a1[0]); await cm.click('#aur-already a'); await cm.waitForSelector('[data-test="reset"]');
  // ------------------------------------------------ over again
  const tk = () => m.evaluate(() => { const d = JSON.parse(localStorage.getItem('dp_aur_tried') || '{}'); return ['nom', 'max', 'over', 'chat', 'sleep'].filter((k) => d[k]); }), tk0 = await tk();
  await cm.click('[data-test="reset"]'); await m.waitForFunction(() => DP.AU.v && DP.AU.v.status === 'setup' && !DP.AU.v.lots.length, null, { timeout: 10000 }).catch(() => {});
  ok(await m.evaluate(() => DP.AU.v.status === 'setup' && !DP.AU.v.lots.length && !DP.AU.log.some((e) => e.k === 'open') && DP.AU.me().t) === team, 'started over: the phone follows by itself, still signed in');
  await m.waitForSelector('.aur-note', { timeout: 5000 }).catch(() => {}); ok(/started the test over/.test(await m.innerText('.aur-note').catch(() => '')) && !(await cm.$('.aur-note')), '... and says why everything is gone (the commissioner isn\'t told their own move)');
  await m.waitForTimeout(400); const tk1 = await tk(), bx = await m.$$eval('[data-try]', (l) => [l.length, l.filter((x) => x.checked).length]); ok(tk0.length === 5 && !tk1.length && bx[0] > 5 && bx[1] === 0, '... and "Things to try" starts again on the phone: ' + tk0.length + ' ticked before, ' + tk1.length + ' after, ' + bx.join(' boxes, ') + ' ticked');
  await cm.goto(link.replace(/#.*/, '#/auction-teams')); await cm.waitForSelector('.aur-test'); await cm.waitForTimeout(500); await snap(cm, 'tn-teams');
  // the practice room has the checklist too, without the server's items
  const pr = await mk('practice'); await pr.goto('http://localhost:' + PORT + '/#/auction-setup'); await pr.waitForSelector('#aur-pf'); await pr.click('#aur-pf button'); await pr.waitForSelector('.aur-try');
  ok(!(await pr.$('[data-try="alert"]')) && !(await pr.$('.aur-test')) && !(await pr.$('[data-report]')), 'practice room: a checklist without the server\'s items, no test bar or reports');
  await pr.waitForFunction(() => DP.AU.v && DP.AU.v.lots.length >= 2, null, { timeout: 40000 }).catch(() => {}); ok(await pr.evaluate(() => DP.AU.v.lots.length) >= 2, 'and its bots still play');
  ok(!errs.length, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 4).join(' | ') : ''));
  // the real auction, set up after the test on the same server: the phone is told the old password is done with, and the test's line about starting over stays behind
  const doc = JSON.parse(fs.readFileSync(path.join(DIR, 'data', 'setup.json'), 'utf8')); Object.assign(doc.settings, { test: false, bots: false, name: 'The real one' });
  const re = await cm.evaluate((x) => DP.AU.api('POST', '/api/setup', x), { key: decodeURIComponent((/[?&]key=([^&]+)/.exec(link) || [])[1] || ''), setup: doc, confirm: 'START OVER' }); ok(re.ok, 'the real auction replaces the test: ' + (re.err || 'set up'));
  await m.waitForSelector('.aur-door .warn', { timeout: 20000 }).catch(() => {}); const bye = await m.innerText('.aur-door .warn').catch(() => ''); ok(/new password the commissioner sends you/.test(bye), 'the phone signed out by it is told to use the new password: ' + bye);
  await m.evaluate(() => { location.hash = '#/auction-setup'; }); await m.waitForSelector('#aur-lp'); await m.selectOption('#aur-lt', team); await m.fill('#aur-lp', (re.passwords || {})[team] || ''); await m.click('#aur-lf2 button');
  ok(await m.waitForFunction(() => DP.AU.v && DP.AU.v.settings.name === 'The real one' && document.querySelector('#aur-bar .aur-me'), null, { timeout: 15000 }).then(() => 1, () => 0) && !/started the test over/.test(await m.innerText('body')), '... and in the real auction nothing says a test was started over');
  // a real auction on such an address (against the advice): a link to another one never gets the sign-in, whatever that server says it is
  const X = await night('real'), hi = await fetch('http://localhost:' + PORT + '/api/hello').then((x) => x.json()); await X.signIn(pws[5][0], re.passwords[hi.teams.find((x) => x.name === pws[5][0]).t]);
  X.up = 'two'; X.says = { test: true }; await X.open('two'); await X.waitForSelector('#aur-lt'); await X.waitForTimeout(1200); const xm = await X.main();
  ok(hi.test === false && hi.room && X.keys.size <= 1 && !X.keys.has('two') && /different server than the one this device used before/.test(xm) && !/new address each time/.test(xm), 'a real auction on such an address: no sign-in goes to the new one, and the warning stays (' + [...X.keys] + ')'); await X.end();
  // its backups: the test's are marked and can't be picked, and one sentence says so
  const c2 = await mk('commissioner'); await c2.goto('http://localhost:' + PORT + '/#/auction-setup'); await c2.waitForSelector('#aur-lp'); await c2.selectOption('#aur-lt', '*commish*'); await c2.fill('#aur-lp', re.commishPassword); await c2.click('#aur-lf2 button.primary'); await c2.waitForFunction(() => DP.AU.v && DP.AU.v.me && DP.AU.v.me.c);
  await c2.evaluate(async () => { await DP.AU.api('POST', '/api/backup-now', {}); location.hash = '#/auction-admin'; }); await c2.waitForSelector('[data-srv=backups]'); await c2.click('[data-srv=backups]'); await c2.waitForSelector('#aur-srv li');
  const bk = await c2.$$eval('#aur-srv li', (x) => x.map((l) => [/\btest\b/.test((l.querySelector('.badge') || {}).textContent || ''), !!l.querySelector('[data-srv=restore]')])); await c2.evaluate(() => document.querySelector('#aur-srv').scrollIntoView({ block: 'center' })); await snap(c2, 'tn-backups');
  ok(bk.length > 2 && !bk[0][0] && bk.some((x) => x[0]) && bk.every((x) => x[0] !== x[1]) && /One from a test can't be put back into the real auction; any other can\./.test(await c2.innerText('#aur-srv')), 'the real auction\'s backups: ' + bk.filter((x) => x[0]).length + ' of ' + bk.length + ' marked as a test\'s, without Restore, and it says why');
  await b.close(); console.log((fail ? '❌ ' : '✅ ') + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
