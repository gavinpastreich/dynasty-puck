// node tools/test/auction_big_browser_check.js   (needs Playwright; PORT=8829 by default)
// The fixes from the evening played with a full league (docs/wip/auction-evening.md): the big-button view on a phone (one
// player, one big Bid button, every guard of the normal room), cards that stay put while the clocks are live, the sign-in's
// answer beside the box, one orange Bid button on My plan, small words big enough to tap, the commissioner's "Bid for a
// team" that keeps up with the price, and "I bid in time" answered from the server's own record.
const onAsk = require('./ask_kit');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '../..'), SP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dp-auction-big-'));
const SHOTS = process.env.SHOTS_DIR || SP, DIR = path.join(SP, 'data'); fs.mkdirSync(DIR);
const PORT = +process.env.PORT || 8829, URL0 = 'http://localhost:' + PORT;
let pass = 0, fail = 0, proc = null;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
(async () => {
  const srv = proc = spawn('node', [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '200'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 300 && !/SETUP KEY: (\S+)/.test(out); i++) await new Promise((r) => setTimeout(r, 100));
  if (!/SETUP KEY: /.test(out)) throw new Error('the auction server did not start: ' + (out.slice(-500) || 'it said nothing in 30 seconds'));
  const key = /SETUP KEY: (\S+)/.exec(out)[1], browser = await chromium.launch(), errs = [], asked = [];
  const mk = async (name, o) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }, o || {})), pg = await ctx.newPage(); pg.setDefaultTimeout(12000);
    pg.on('console', (m) => { if (m.type() === 'error' && !/live-data/.test(m.location().url) && !/status of 40\d/.test(m.text())) errs.push(name + ': ' + m.text()); });
    pg.on('pageerror', (e) => errs.push(name + ' pageerror: ' + e.message));
    onAsk(pg, (d) => { asked.push(d.message()); if (pg._no) { pg._no = 0; d.dismiss(); } else d.accept(d.defaultValue()); });
    return pg;
  };
  const go = async (pg, r, sel) => { await pg.evaluate((x) => { location.hash = '#/' + x; }, r); await pg.waitForSelector(sel); };
  const until = (pg, fn, arg, ms) => pg.waitForFunction(fn, arg, { timeout: ms || 8000 }).then(() => true, () => false);
  const text = (pg, sel) => pg.locator(sel).first().innerText();
  const act = (pg, a) => pg.evaluate((x) => DP.AU.act(x), a);
  const toast = (pg) => pg.evaluate(() => { const t = document.querySelector('#toast'); return t && t.style.display !== 'none' ? t.textContent : ''; });
  const lot = (pg, pid) => pg.evaluate((p) => DP.AU.v.lots.find((l) => l.pid === p), pid);
  // how tall a small word really is under a finger: where a tap still lands on it
  const tall = (pg, sel) => pg.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent).slice(0, 6).map((e) => {
    e.scrollIntoView({ block: 'center' }); const r = e.getClientRects()[0], x = r.left + Math.min(r.width / 2, 20); let n = 0; for (let y = r.top - 30; y < r.bottom + 30; y++) { const h = document.elementFromPoint(x, y); if (h && (h === e || e.contains(h))) n++; } return [e.textContent.trim().slice(0, 24), n]; }), sel);

  const cm = await mk('cm');
  await cm.goto(URL0 + '/#/auction-setup?setup=1'); await cm.waitForSelector('#aur-scalls'); await cm.waitForFunction(() => document.querySelector('#aur-surl').value);
  await cm.fill('#aur-skey', key); await cm.fill('#aur-scp', 'commish-pass-1'); await cm.click('#aur-sf button.btn.primary'); await cm.waitForSelector('.aur-pw');
  const pws = await cm.$$eval('#modal-body tr', (rs) => rs.map((r) => [r.cells[0].textContent.trim(), r.cells[1].textContent.trim()])); await cm.click('text=Done');
  await act(cm, { type: 'cm.settings', patch: { openSecs: 600, extSecs: 30, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' }, nomPerTeam: 3, callsWho: 'cm' } });
  const teams = await cm.evaluate(() => DP.AU.v.teams.map((x) => [x.t, x.name, x.money])), by = teams.slice().sort((x, y) => y[2] - x[2]), [A, B, C] = by.map((x) => x[0]), nameOf = (t) => teams.find((x) => x[0] === t)[1], pw = (t) => pws.find((x) => x[0] === nameOf(t))[1];

  // ---- the sign-in: the answer is in the form, not only at the foot of the screen under the keyboard
  const b = await mk('b', PHONE); await b.goto(URL0 + '/#/auction-setup'); await b.waitForSelector('#aur-lt');
  await b.selectOption('#aur-lt', B); await b.fill('#aur-lp', 'AAAA-BBBB'); await b.tap('#aur-lf2 button');
  ok(await until(b, () => /Wrong password for .*The commissioner makes you a new one/.test((document.querySelector('#aur-lerr') || {}).textContent || '')) && await b.isVisible('#aur-lerr'), 'a wrong password is answered under the box, with who to ask');
  await b.tap('#aur-lshow'); ok(await b.getAttribute('#aur-lp', 'type') === 'text' && await b.inputValue('#aur-lp') === 'AAAA-BBBB', '"Show it" shows what was typed');
  await b.fill('#aur-lp', pw(B)); await b.tap('#aur-lf2 button'); ok(await until(b, () => DP.AU.live === 'live'), 'then the right one signs in');
  const a = await mk('a'); await a.goto(URL0 + '/#/auction-setup'); await a.waitForSelector('#aur-lt'); await a.selectOption('#aur-lt', A); await a.fill('#aur-lp', pw(A)); await a.click('#aur-lf2 button'); await until(a, () => DP.AU.live === 'live');

  await act(cm, { type: 'cm.team', team: B, budget: 2000, force: true }); await act(cm, { type: 'cm.start', force: 1 }); await until(b, () => DP.AU.v.status === 'live');
  const ps = await cm.evaluate(([ts, V]) => Object.values(DP.AU.pool).filter((p) => V[p.id] >= 200 && V[p.id] <= 700 && ts.indexOf(p.htd) < 0).sort((x, y) => V[y.id] - V[x.id]).slice(0, 4).map((p) => p.id), [[A, B, C], require('./auction_bots').prices()]);
  for (const p of ps.slice(0, 3)) await act(a, { type: 'nominate', pid: p, amt: 100 });
  await until(b, () => DP.AU.v.lots.length === 3); await go(b, 'auction-room', '.aur-lot'); const ids = await b.evaluate((q) => q.map((p) => DP.AU.v.lots.find((l) => l.pid === p).id), ps.slice(0, 3));

  // ---- live clocks: a bid doesn't shuffle the cards under anyone's thumb
  const order = () => b.$$eval('.aur-lot[data-l]', (c) => c.map((x) => x.dataset.l)); await until(b, () => document.querySelectorAll('.aur-lot[data-l]').length === 3); const o1 = await order();
  await act(cm, { type: 'cm.bid', team: C, lot: ids[0], amt: 150 }); await until(b, (p) => DP.AU.v.lots.find((l) => l.pid === p).bid === 150, ps[0]);
  await act(cm, { type: 'cm.clock', lot: ids[2], secs: 45 }); await b.waitForTimeout(400);
  ok(JSON.stringify(o1) === JSON.stringify(ids) && JSON.stringify(await order()) === JSON.stringify(ids), 'with live clocks the players stay in the order they were put up, whoever is next to close');

  // ---- small words: 40 px of tap on a phone
  const small = (await tall(b, '.aur-foot .linkbtn')).concat(await tall(b, '.aur-me a:not(.btn)')); ok(small.length > 2 && small.every((x) => x[1] >= 40), '"5 bids" and the money line\'s links can be tapped over 40 px: ' + JSON.stringify(small));

  // ---- a laptop's choice of who stands on the big card is not a phone's Big buttons: the same browser made narrow opened with those
  await b.evaluate(() => { DP.bigOne.set('new'); DP.AU.redraw(); }); await b.waitForTimeout(400); const wasBig = await b.evaluate(() => { const n = document.querySelectorAll('.aur-big').length; DP.U.store.set('aur_big', { m: 'new', p: '' }); DP.AU.redraw(); return n; }); await b.waitForTimeout(400);
  ok(wasBig === 0 && await b.locator('.aur-big').count() === 0 && await b.evaluate(() => DP.bigOne.get().m) === 'new', 'the choice made on a laptop, also one kept under the old name, doesn\'t switch Big buttons on'); await b.evaluate(() => DP.U.store.set('aur_big', false));

  // ---- the big-button view: one tap in
  await b.tap('.aur-bigin'); await b.waitForSelector('.aur-big');
  const big = () => b.evaluate(() => ({ l: document.querySelector('.aur-big1').dataset.l, t: document.querySelector('.aur-big1').innerText, n: document.querySelectorAll('.aur-lot').length, amt: +(document.querySelector('.aur-bigb').dataset.amt || 0), h: document.querySelector('.aur-bigb').getBoundingClientRect().height, bot: document.querySelector('.aur-bigs').getBoundingClientRect().bottom, wide: document.documentElement.scrollWidth, primary: [...document.querySelectorAll('#main .btn.primary')].filter((x) => x.offsetParent).length }));
  await b.tap('[data-bigl="' + ids[0] + '"]'); await b.waitForFunction((l) => document.querySelector('.aur-big1').dataset.l === l, ids[0]); let g = await big();
  const gt = g.t; ok(g.n === 1 && g.primary === 1 && g.h >= 60 && g.bot <= 844 && g.wide <= 390 && g.amt === 160, 'one player, one big Bid button at the thumb: ' + JSON.stringify(Object.assign(g, { t: 0 })));
  ok(/\$1\.5M/.test(gt) && await b.$$eval('.aur-big .aur-clk', (c) => c.length) >= 1 && /Can bid up to \$[\d.]+M\s+Spots \d+/.test(await text(b, '.aur-me')), 'with the price, who leads, the clock, and the team\'s money and spots: ' + (await text(b, '.aur-me')).replace(/\s+/g, ' '));
  await b.screenshot({ path: path.join(SHOTS, 'big.png') });
  await b.waitForTimeout(1600); await b.tap('.aur-bigb'); await until(b, (x) => DP.AU.v.lots.find((l) => l.id === x[0]).by === x[1], [ids[0], B]);
  ok((await lot(b, ps[0])).bid === 160 && /You lead at \$1\.6M/.test(await text(b, '.aur-bigb')), 'one tap bids the next amount, and the button says it leads');
  // the tap guard: the price changed as the thumb came down
  await act(cm, { type: 'cm.bid', team: C, lot: ids[0], amt: 200 }); await b.waitForFunction(() => { const x = document.querySelector('.aur-bigb'); return x && +x.dataset.amt === 210; });
  ok(await b.locator('.aur-bigb.aur-wait').count() === 1, 'a button whose price just changed shows it is held for a moment');
  await b.evaluate(() => document.querySelector('.aur-bigb').click()); ok(/just changed.*again if you still want to/.test(await toast(b)) && (await lot(b, ps[0])).bid === 200, 'a tap in that second bids nothing and says so: ' + await toast(b));
  ok(await until(b, () => !document.querySelector('.aur-bigb.aur-wait')), 'then it counts again');
  // +1, a jump, and more than the team has
  await b.tap('.aur-bigs [data-amt="300"]'); ok(await until(b, (x) => DP.AU.v.lots.find((l) => l.id === x).bid === 300, ids[0]), '"+1" bids a million more than the price');
  await act(cm, { type: 'cm.settings', patch: { step: 200 } });
  await b.tap('[data-bigl="' + ids[1] + '"]'); await b.waitForFunction((l) => document.querySelector('.aur-big1').dataset.l === l, ids[1]); await act(cm, { type: 'cm.settings', patch: { step: 10 } });
  await b.waitForFunction(() => +document.querySelector('.aur-bigb').dataset.amt === 110); await b.waitForTimeout(1600);
  await b.evaluate((l) => { const x = document.querySelector('.aur-bigb'); x.dataset.amt = 500; x.click(); }, ids[1]); if (!await b.waitForSelector('#aur-jm', { timeout: 4000 }).then(() => 1, () => 0)) console.log('no question: ' + await toast(b) + ' ' + await b.evaluate(() => DPA.capFor(DP.AU.state(), DP.AU.me().t, DP.AU.v.lots[1].pid)));
  ok(/takes the lead now/.test(await text(b, '#modal-body')) && (await lot(b, ps[1])).bid === 100, 'a far bigger bid asks first, here too'); await b.keyboard.press('Escape'); await b.waitForTimeout(200);
  await b.evaluate(() => { const x = document.querySelector('.aur-bigb'); x.dataset.amt = 9000; x.click(); }); ok(/more than|at most|\$/.test(await toast(b)) && (await lot(b, ps[1])).bid === 100, 'more than the team has is turned down in words: ' + await toast(b));
  await b.tap('.aur-bigs [data-bidm]'); await b.waitForSelector('#aur-bma'); await b.fill('#aur-bma', '4'); await b.tap('#aur-bmx');
  ok(await until(b, (x) => DP.AU.v.my.maxes[x] === 400, ps[1]) && await until(b, () => /Your max:\s*\$4\.0M/.test(document.querySelector('.aur-big1').innerText)), '"Max or other" sets a max, and the view shows it');
  // paused and asleep
  await act(cm, { type: 'cm.pause' }); await b.tap('[data-bigl="' + ids[2] + '"]'); await b.waitForFunction((l) => document.querySelector('.aur-big1').dataset.l === l, ids[2]);
  ok(await b.locator('.aur-bigz button:not([disabled])').count() === 0 && /paused/i.test(await text(b, '.aur-bigz')), 'paused: nothing can be tapped, and it says why');
  await go(cm, 'auction-admin', '[data-bidfor]'); await until(cm, () => /auction-admin/.test(location.hash) && DP.AU.v.paused && !document.querySelector('[data-bidfor]:not([disabled])')); const freeB = await cm.evaluate(() => [...document.querySelectorAll('[data-bidfor]:not([disabled])')].map((x) => [x.dataset.bidfor, x.closest('.card, section, div').className, location.hash, DP.AU.v.paused, DP.AU.v.v, DP.AU.live].join(' ')));
  ok(!freeB.length, 'the commissioner\'s "Bid for a team" waits for the pause too' + (freeB.length ? ': ' + freeB.join(' | ') : '')); await act(cm, { type: 'cm.resume' });
  // kept on this phone, and out again with one tap
  await b.reload(); ok(await b.waitForSelector('.aur-big').then(() => true, () => false), 'the choice is kept after a reload');
  await b.tap('.aur-bigt [data-act=big]'); ok(await until(b, () => !document.querySelector('.aur-big') && document.querySelectorAll('.aur-lot').length === 3), 'one tap back to the full room');

  // ---- My plan: two of its players up, one orange Bid button
  await b.evaluate((q) => q.forEach((x) => DP.AU.planToggle(x)), [ps[2], ps[1], ps[0], ps[3]]); await go(b, 'auction-plan', '.aur-gpr'); await b.waitForTimeout(500);
  const pr = await b.evaluate(() => [document.querySelectorAll('.aur-gpol [data-gp=card]').length, document.querySelectorAll('.aur-gpol .btn.primary').length]); ok(pr[0] >= 2 && pr[1] <= 1, 'My plan: ' + pr[0] + ' of its players are up, ' + pr[1] + ' orange button');
  await b.screenshot({ path: path.join(SHOTS, 'plan.png') });

  // ---- the commissioner bids for a team while others bid: the price and the amount keep up, unless one was typed
  await cm.click('[data-bidfor="' + ids[2] + '"]'); await cm.waitForSelector('#aur-bfa'); const v1 = await cm.inputValue('#aur-bfa');
  await act(a, { type: 'max', pid: ps[2], amt: 100 }).catch(() => {}); await act(b, { type: 'bid', lot: ids[2], amt: 130 });
  ok(await until(cm, () => /1\.3M/.test(document.querySelector('#aur-bfn').textContent) && document.querySelector('#aur-bfa').value === '1.4'), '"Bid for a team" follows the price while it\'s open: ' + v1 + ' to ' + await cm.inputValue('#aur-bfa'));
  // whoever leads can't be picked, and a team that has just been outbid can (the list stood as it was when it opened, without the team that led then, December 26, 2026)
  const canPick = () => cm.evaluate((T) => T.map((t) => { const o = document.querySelector('#aur-bft option[value="' + t + '"]'); return !!o && !o.disabled; }), [A, B]); await cm.waitForTimeout(150); const can1 = await canPick();
  await cm.fill('#aur-bfa', '2'); await act(a, { type: 'bid', lot: ids[2], amt: 150 }); await until(cm, () => /1\.5M/.test(document.querySelector('#aur-bfn').textContent)); ok(await cm.inputValue('#aur-bfa') === '2', 'an amount already typed is left alone');
  await cm.waitForTimeout(150); const can2 = await canPick(); ok(can1.join() === 'true,false' && can2.join() === 'false,true', 'the team that leads can\'t be picked, the one just outbid can: ' + can1 + ' / ' + can2);
  // no team is filled in for them, and a bid that a private max tops at once says so
  await act(a, { type: 'max', pid: ps[2], amt: 400 }); await cm.fill('#aur-bfa', '1.6'); await cm.click('#aur-bfok'); const t0 = await toast(cm); await cm.waitForTimeout(300);
  ok(/Pick the team first/.test(t0) && (await lot(cm, ps[2])).bid === 150, 'no bid goes in before a team is picked: ' + t0);
  await cm.selectOption('#aur-bft', C); await cm.click('#aur-bfok'); await until(cm, (p) => DP.AU.v.lots.find((l) => l.pid === p).bid === 170, ps[2]); await cm.waitForTimeout(200); const t1 = await toast(cm);
  ok(t1.indexOf('Bid entered for ' + nameOf(C) + ': $1.6M, but ' + nameOf(A) + ' still leads at $1.7M') === 0 && !await cm.locator('#aur-bff').isVisible(), 'the commissioner is told who still leads: ' + t1); await act(a, { type: 'max', pid: ps[2], amt: 0 });
  // each team in that list with the most it can bid; a bid over it goes to the room, which says why it can't be, with no question before it
  await cm.click('[data-bidfor="' + ids[2] + '"]'); await cm.waitForSelector('#aur-bfa'); const lim = await cm.evaluate(([t, p]) => { const c = DPA.capFor(DP.AU.state(), t, p); return { cap: c, say: DPA.fmtM(c), n: document.querySelector('#aur-bft option[value="' + t + '"]').textContent }; }, [B, ps[2]]);
  ok(lim.cap > 0 && lim.n === nameOf(B) + ' · up to ' + lim.say, 'each team in that list has the most it can bid beside it: ' + lim.n);
  // the same beside each team in "Put a player up for a team" (nobody picked yet: on any player)
  const lp = await cm.evaluate((t) => { const f = document.querySelector('#aur-assign'); return [f.querySelector('[name=team] option[value="' + t + '"]').textContent, DPA.fmtM(DPA.capFor(DP.AU.state(), t, ''))]; }, B);
  ok(lp[0] === nameOf(B) + ' · up to ' + lp[1], '... and in "Put a player up for a team": ' + lp[0]);
  asked.length = 0; await cm.selectOption('#aur-bft', B); await cm.fill('#aur-bfa', String((lim.cap + 500) / 100)); await cm.click('#aur-bfok'); await cm.waitForTimeout(700); const t2 = await toast(cm);
  ok(!asked.length && /That is over the most this team can bid/.test(t2) && (await lot(cm, ps[2])).bid === 170, 'a bid over it is turned down at once, with no "are you sure" first: ' + t2 + (asked[0] ? ' / asked: ' + asked[0] : '')); await cm.keyboard.press('Escape');

  // ---- "I bid in time": the server's own record of what it turned down
  await act(b, { type: 'bid', lot: ids[2], amt: 140 }); await cm.click('[data-refused]'); await cm.waitForSelector('#aur-ref');
  const rf = await text(cm, '#aur-ref tbody tr'); ok(rf.indexOf(nameOf(B)) >= 0 && /\d:\d\d:\d\d/.test(rf) && /\$1\.4M/.test(rf), 'the commissioner sees the refused bid, to the second and why: ' + rf.replace(/\s+/g, ' ').slice(0, 150));
  const rc = (await cm.locator('#aur-ref tbody tr').nth(1).innerText()).replace(/\s+/g, ' '); ok(rc.indexOf(nameOf(B)) >= 0 && /\(by the commissioner\)/.test(rc) && !/\(by the commissioner\)/.test(rf), 'the one they made for a team is under it, marked as theirs: ' + rc.slice(0, 150));
  await cm.locator('#aur-crep').screenshot({ path: path.join(SHOTS, 'refused.png') });

  // ---- an announcement on a TV: nobody is there to press Got it, so it goes after ten minutes
  await act(cm, { type: 'chat', text: 'Ten more minutes, then a break', note: 1 }); await go(a, 'auction-board', '.aur-ann'); const old = () => a.evaluate(() => { DP.AU.log.forEach((e) => { if (e.k === 'note') e.at -= 11 * 60000; }); DP.AU.redraw(); });
  await old(); ok(await until(a, () => !document.querySelector('.aur-ann')), 'on the Board an announcement goes away after ten minutes'); await go(a, 'auction-room', '.adr-grid'); ok(await until(a, () => [...document.querySelectorAll('.adr-nl > span, .aur-ann')].some((e) => e.offsetParent && /^\W*From the commissioner: Ten more minutes/.test(e.textContent))), '...and stays in the room until it\'s read, first of the notices');

  // ---- what a screen reader is told: bids while few players are up, and a clock about to run out (nothing of it on the screen)
  await b.evaluate(() => { window.__said = []; const x = document.querySelector('#say'); new MutationObserver(() => { if (x.textContent) window.__said.push(x.textContent); }).observe(x, { childList: true, characterData: true, subtree: true }); });
  await go(b, 'auction-room', '#aur-bar'); await act(cm, { type: 'cm.resume' });
  const sl = await b.evaluate((x) => { const L = DP.AU.v.lots.filter((l) => l.by !== x[0] && l.by !== x[1])[0]; return L ? { id: L.id, pid: L.pid, bid: L.bid, n: DP.AU.v.lots.length } : null; }, [B, C]);
  const said = (re, ms) => until(b, (r) => window.__said.some((x) => new RegExp(r).test(x)), re, ms || 6000), nm = (pid) => b.evaluate((p) => DP.AU.pool[p].n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), pid);
  await act(cm, { type: 'cm.bid', team: C, lot: sl.id, amt: sl.bid + 20 });
  ok(await said('^' + await nm(sl.pid) + ': \\$[\\d.]+M, '), 'a screen reader hears a new bid while three players are up');
  await act(cm, { type: 'cm.clock', lot: sl.id, secs: 12 });
  ok(await said('^Ten seconds left on ' + await nm(sl.pid) + ': \\$[\\d.]+M, .+ leads$'), 'and that ten seconds are left');
  await act(cm, { type: 'cm.clock', lot: sl.id, secs: 62 });
  ok(await said('^One minute left on ' + await nm(sl.pid)), 'and that a minute is left');
  await act(cm, { type: 'cm.clock', lot: sl.id, secs: 600 });
  ok(await b.evaluate(() => { const r = document.querySelector('#say').getBoundingClientRect(), t = document.querySelector('#toast'); return r.width <= 1 && r.height <= 1 && !t.hasAttribute('role') && (t.style.display === 'none' || !/seconds left/.test(t.textContent)); }), 'without a word of it on the screen: ' + JSON.stringify(await b.evaluate(() => window.__said)));

  ok(!errs.length, 'no errors in any browser' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await browser.close(); proc.kill();
  console.log(`\nauction_big_browser_check: ${pass} ok, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log(e); if (proc) proc.kill(); process.exit(1); });
