// node tools/test/auction_guard_browser_check.js   (needs Playwright; PORT=8829 by default)
// What stops a costly mistake, or tells people what really happened (the fixes from the Dec 22, 2026 usability test):
// calls that leave a team over the cap, calls nobody made, a bid far past the next one, times like 1:30, decisions in
// people's own words, sales corrected in one move, undone bids and taken-back sales announced as that, clock changes
// since the last visit, the view-only link, and the Nominate list on a computer.
const onAsk = require('./ask_kit');
const R = require('./room_kit');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '../..'), SP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dp-auction-guard-'));
const SHOTS = process.env.SHOTS_DIR || SP, DIR = path.join(SP, 'data'); fs.mkdirSync(DIR);
const PORT = +process.env.PORT || 8829, URL0 = 'http://localhost:' + PORT;
let pass = 0, fail = 0, proc = null;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
(async () => {
  const srv = spawn('node', [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '200'], { stdio: ['ignore', 'pipe', 'pipe'] });
  proc = srv; let out = ''; srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 300 && !/SETUP KEY: (\S+)/.test(out); i++) await new Promise((r) => setTimeout(r, 100));
  if (!/SETUP KEY: /.test(out)) throw new Error('the auction server did not start: ' + (out.slice(-500) || 'it said nothing in 30 seconds'));
  const key = /SETUP KEY: (\S+)/.exec(out)[1], browser = await chromium.launch(), errs = [], dialogs = [];
  const mk = async (name, o) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }, o || {})), pg = await ctx.newPage(); pg.setDefaultTimeout(12000);
    pg.on('console', (m) => { if (m.type() === 'error' && !/live-data/.test(m.location().url) && !/status of 40\d/.test(m.text())) errs.push(name + ': ' + m.text()); });
    pg.on('pageerror', (e) => errs.push(name + ' pageerror: ' + e.message));
    onAsk(pg, (d) => { dialogs.push(d.message()); if (pg._no) { pg._no = 0; d.dismiss(); } else d.accept(pg._say === undefined ? d.defaultValue() : pg._say); });
    // every pop-up line the page showed
    await pg.addInitScript(() => { window.__t = []; new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { const e = n.nodeType === 1 ? n : n.parentElement; if (e && e.closest && e.closest('#toast, .toast, .toasts')) window.__t.push(e.textContent); }))).observe(document, { childList: true, subtree: true }); });
    return pg;
  };
  const go = async (pg, r, sel) => { await pg.evaluate((x) => { location.hash = '#/' + x; }, r); await pg.waitForSelector(sel); };
  const until = (pg, fn, arg, ms) => pg.waitForFunction(fn, arg, { timeout: ms || 8000 }).then(() => true, () => false);
  const text = (pg, sel) => pg.locator(sel).innerText();
  const act = (pg, a) => pg.evaluate((x) => DP.AU.act(x), a);
  const toasts = (pg) => pg.evaluate(() => window.__t.splice(0));

  const cm = await mk('cm');
  await cm.goto(URL0 + '/#/auction-setup?setup=1');
  await cm.waitForSelector('#aur-scalls'); await cm.waitForFunction(() => document.querySelector('#aur-surl').value);
  await cm.fill('#aur-skey', key); await cm.fill('#aur-scp', 'commish-pass-1');
  // ---- times: 1:30 is an hour and a half; half a number is refused
  await cm.click('#aur-srules > summary'); await cm.fill('#aur-sf [name=openH]', '1:3'); await cm.click('#aur-sf button.btn.primary'); await cm.waitForTimeout(300);
  ok(await cm.locator('.aur-pw').count() === 0, 'a time it can\'t read ("1:3") is refused, not half read');
  await cm.fill('#aur-sf [name=openH]', '1:30');
  await cm.click('#aur-sf button.btn.primary'); await cm.waitForSelector('.aur-pw');
  { const [d] = await Promise.all([cm.waitForEvent('download'), cm.click('#aur-pwdl')]), t = fs.readFileSync(await d.path(), 'utf8'), pw = await cm.$$eval('.aur-pw', (x) => x.map((e) => e.textContent));   // (the first is the commissioner's own)
    ok(d.suggestedFilename() === 'auction-passwords.txt' && pw.length === 15 && new Set(pw).size === 15 && pw.every((x) => t.includes(': ' + x + '\n')) && t.includes('/#/auction-setup?server='), '"Save them all to a file" has every team\'s password, the commissioner\'s and the link (' + pw.length + ')'); }
  const pws = await cm.$$eval('#modal-body tr', (rs) => rs.map((r) => [r.cells[0].textContent.trim(), r.cells[1].textContent.trim()]));
  await cm.click('text=Done');
  ok(await cm.evaluate(() => DP.AU.v.settings.openSecs) === 5400, '"1:30" hours is saved as 90 minutes');
  await go(cm, 'auction-admin', '[data-cm=clocks]'); await cm.click('[data-cm=clocks]'); await cm.fill('#aur-ckf [name=openH]', '0'); await cm.click('#aur-ckok');
  ok(await until(cm, () => window.__t.some((x) => /Clock for a new player can be from 10 seconds to 30 days/.test(x))), 'a clock out of range is refused in words');
  await cm.click('#aur-ckf .ghost');
  // another device sets one clock while the window is open, this one changes the other: both count (saving put the first one back, December 26, 2026)
  { const ck = () => cm.evaluate(() => { const s = DP.AU.v.settings; return [s.openSecs, s.extSecs, s.extMode, s.extMax]; }), was = await ck(); await cm.click('[data-cm=clocks]'); await cm.waitForSelector('#aur-ckf');
    await act(cm, { type: 'cm.settings', patch: { openSecs: 7200 } }); await cm.fill('#aur-ckf [name=extH]', '7'); const n = await cm.evaluate(() => { const f = document.querySelector('#aur-ckf').elements; return f.extHU.value; }); await cm.click('#aur-ckok');
    await until(cm, (x) => DP.AU.v.settings.extSecs !== x, was[1]); const now = await ck(); ok(now[0] === 7200 && now[1] !== was[1] && now[2] === was[2] && now[3] === was[3], 'a clock another device sets while the Clocks window is open isn\'t put back by saving the other one: ' + JSON.stringify([was, now, n]));
    await act(cm, { type: 'cm.settings', patch: { openSecs: was[0], extSecs: was[1] } }); }
  const st = await cm.evaluate(() => ({ teams: DP.AU.v.teams.map((x) => [x.t, x.name]), calls: DP.AU.v.calls.map((c) => ({ id: c.id, t: c.t, n: c.n, kind: c.kind, opts: c.opts, proj: c.proj })) }));
  const of = (t) => st.calls.filter((c) => c.t === t), order = st.teams.map((x) => x[0]).sort((a, b) => of(b).length - of(a).length), [T1, T2, T3] = order, nameOf = (t) => st.teams.find((x) => x[0] === t)[1];
  const login = async (t, o) => {
    const pg = await mk(t, o); await pg.goto(URL0 + '/#/auction-setup'); await pg.waitForSelector('#aur-lt');
    await pg.selectOption('#aur-lt', t); await pg.fill('#aur-lp', pws.find((x) => x[0] === nameOf(t))[1]); await pg.click('#aur-lf2 button'); await pg.waitForFunction(() => DP.AU.live === 'live'); return pg;
  };
  const [a, b] = await Promise.all([login(T1), login(T2, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })]);

  // ---- decisions in people's own words, with the sheet's words beside what was read
  const p3 = of(T1).slice(0, 3), rows = ['Player\tDecision\tYears', p3[0].n + '\tNot keeping\t2', p3[1].n + '\tdo not resign\t', p3[2].n + '\tTBD\t'].join('\n');
  await go(cm, 'auction-calls', '[data-cx=paste]'); await cm.click('[data-cx=paste]'); await cm.fill('#aur-pxt', rows); await cm.click('#aur-px button.primary'); await cm.waitForSelector('#aur-pxok');
  const read = await cm.$$eval('#aur-pxr tbody tr', (rs) => rs.map((r) => [r.cells[2].textContent.trim(), r.cells[3].textContent.trim()]));
  ok(read.length === 2 && read[0][0] === 'Not keeping, 2' && /^Let go/.test(read[0][1]) && read[1][0] === 'do not resign' && /^Let go/.test(read[1][1]), '"Not keeping" and "do not resign" are read as let go, beside the sheet\'s own words: ' + JSON.stringify(read));
  await cm.click('#modal-bg .ghost');

  // ---- over the cap with its calls: told it can't bid, and so is the commissioner before the start
  await act(cm, { type: 'cm.team', team: T1, budget: -96, force: true });
  await go(a, 'auction-calls', '.aur-call'); await until(a, (t) => DP.AU.v.teams.find((x) => x.t === t).money < 0, T1);
  ok(/won't be able to bid on anyone/.test(await text(a, '#aur-bar')) && /can't bid on or nominate anyone/.test(await text(a, '#aur-cxm')), 'a team over the cap with its calls is told it can\'t bid on anyone');
  await go(cm, 'auction-admin', '[data-cm=start]');
  ok(new RegExp('Over the cap, so it can\'t bid on anyone: ' + nameOf(T1).replace(/[^\w ]/g, '.')).test(await text(cm, '#aur-cpre')), 'the commissioner\'s checks say who can\'t bid');
  await act(cm, { type: 'cm.settings', patch: { callsBy: Date.now() - 1000 } });
  ok(await until(b, () => /contract calls? you didn't make in time/.test(document.querySelector('#aur-bar').textContent)), 'once calls close, a team that missed some is told which and what happens to each');
  dialogs.length = 0; cm._no = 1; await cm.click('[data-cm=start]'); await cm.waitForTimeout(200);
  ok(/One team won't be able to bid on anyone:/.test(dialogs[0]) && /over the 2027-28 cap/.test(dialogs[0]) && await cm.evaluate(() => DP.AU.v.status) === 'setup', 'the start asks first, naming the team that can\'t bid');
  await act(cm, { type: 'cm.team', team: T1, budget: 6000, force: true });
  // ---- a full roster going in: told before the auction opens, with who could go; the commissioner's checks, the reminder and the start name it
  const sp0 = await a.evaluate((t) => DP.AU.v.teams.find((x) => x.t === t).spots, T1);
  await act(cm, { type: 'cm.team', team: T1, spots: -1, force: true }); await until(a, (t) => DP.AU.v.teams.find((x) => x.t === t).spots === -1, T1);
  ok(await until(a, () => ['#aur-bar', '#aur-cxm'].every((x) => /1 player over the roster limit/.test(document.querySelector(x).textContent))), 'a team over the roster limit is told so before the start');
  await act(cm, { type: 'cm.team', team: T1, spots: 0, force: true }); await until(a, (t) => DP.AU.v.teams.find((x) => x.t === t).spots === 0, T1);
  ok(await until(a, () => /won't be able to bid on anyone: you're at the roster limit, with no open spot/.test(document.querySelector('#aur-bar').textContent)), 'and one that is exactly full');
  await a.click('#aur-bar [data-spot]'); await a.waitForSelector('#aur-spt');
  const who = await a.evaluate((t) => { const S = DP.AU.state(), T = S.teams.find((x) => x.t === t), W = DP.AU.spotWho(DP.AU.v.teams.find((x) => x.t === t)), pct = DP.E.RULES.deadCapPct; return { txt: document.querySelector('#modal-body').innerText, rows: document.querySelectorAll('#aur-spt tbody tr').length, n: W.drops.length, up: W.drops.every((d, i) => !i || W.drops[i - 1].sum <= d.sum),
    sums: W.drops.every((d) => { const r = T.cap.sheet.find((z) => z.id === d.id), k = ['BID', 'ELC1', 'RFA1'].indexOf(r.ct) >= 0 ? pct : 0; return d.frees === r.c[0] - Math.round(r.c[0] * k) && d.sum === r.c.reduce((s, c) => s + Math.round((c || 0) * k), 0); }) }; }, T1);
  ok(/One player has to go/.test(who.txt) && who.rows === who.n && who.n > 8 && who.up && who.sums, `"Who could go?" lists its ${who.n} contracts, the least dead cap first, with what a drop frees`); ok(!/estimate|worth|value/i.test(who.txt), 'and nothing of what a player is worth');
  await a.screenshot({ path: path.join(SHOTS, 'full.png') }); await a.keyboard.press('Escape');
  const T1n = nameOf(T1).replace(/[^\w ]/g, '.'); ok(await until(cm, (n) => new RegExp('One team has no open spot, so it can.t nominate or bid until somebody goes: ' + n + '\\. Nobody has to wait for it').test(document.querySelector('#aur-cpre').textContent.replace(/\s+/g, ' ')), T1n), 'the commissioner\'s checks name the full team');
  dialogs.length = 0; cm._no = 1; await cm.click('[data-cm=start]'); await cm.waitForTimeout(200); ok(new RegExp(T1n + ': at the roster limit, with no open spot').test(dialogs[0]) && /Nobody else has to wait for it/.test(dialogs[0]), 'and so does the start, which asks first');
  await act(cm, { type: 'cm.team', team: T1, spots: sp0, force: true });
  await act(cm, { type: 'cm.settings', patch: { sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } } });
  await cm.click('[data-cm=start]'); await until(b, () => DP.AU.v.status === 'live');
  await go(b, 'auction-calls', '#aur-cxm h2');
  ok(!/All made/.test(await text(b, '#aur-cxm')) && /You didn't make/.test(await text(b, '#aur-cxm')), 'after the start, calls it never made aren\'t shown as "All made"');
  await go(cm, 'auction-calls', '#aur-cxs b'); ok(/\d+ calls nobody made/.test(await text(cm, '#aur-cxs')), 'the commissioner sees how many calls nobody made: ' + (await text(cm, '#aur-cxs')).slice(0, 90));

  // ---- the Nominate list on a computer: a name on one or two lines, never in pieces
  for (const w of [1280, 1920]) {
    await a.setViewportSize({ width: w, height: 900 }); await go(a, 'auction-room', '#aur-nom [data-nom]');
    const g = await a.$$eval('#aur-nom .aur-pl li', (ls) => ls.slice(0, 25).map((l) => { const n = l.querySelector('.plink'), r = document.createRange(); r.selectNodeContents(n); return new Set(Array.from(r.getClientRects()).map((x) => Math.round(x.top))).size; }));
    ok(g.length >= 5 && g.every((x) => x <= 1), 'Nominate at ' + w + ' px: every name on one line');
  }
  await a.locator('#aur-nom').screenshot({ path: path.join(SHOTS, 'nominate.png') }).catch(() => 0);   // (drawn again just then: Safari's engine on a slow machine, nearly every time)

  // ---- a bid far past the next one asks, and offers a max
  const p1 = await cm.evaluate(([ts, V]) => Object.values(DP.AU.pool).filter((p) => V[p.id] >= 150 && V[p.id] <= 700 && ts.indexOf(p.htd) < 0).sort((x, y) => V[y.id] - V[x.id]).slice(0, 4).map((p) => ({ id: p.id, n: p.n, v: V[p.id] })), [[T1, T2, T3], require('./auction_bots').prices()]);
  await act(a, { type: 'nominate', pid: p1[0].id, amt: 100 }); await go(b, 'auction-room', '.aur-lot');
  // (on a phone: in the bid box, with the max as the first button)
  await b.tap('.aur-lot [data-bidm]'); await b.fill('#aur-bma', '8'); await b.tap('#aur-bmn'); await b.waitForTimeout(300);
  ok(/\$1\.1M takes the lead now/.test(await text(b, '#aur-bmh')) && await b.evaluate(() => DP.AU.v.lots[0].bid) === 100, 'a phone: bidding 8 at $1.0M asks first, saying $1.1M takes the lead');
  await b.screenshot({ path: path.join(SHOTS, 'jump.png') });
  await b.tap('#aur-bmx'); await until(b, (t) => DP.AU.v.lots[0].by === t, T2);
  ok(await b.evaluate((pid) => DP.AU.v.lots[0].bid === 110 && DP.AU.v.my.maxes[pid] === 800, p1[0].id), '"Set my max" beside it leads at $1.1M, up to $8.0M');
  await b.waitForFunction(() => !document.querySelector('#modal-bg').classList.contains('open'));

  // ---- his card: how he stands in the auction first, and "Your max" only for a real one
  await R.open(a); await a.click('.aur-bidm .plink'); await a.waitForSelector('.aur-pcard');
  ok(/^Up for bids: \$1\.1M/.test((await text(a, '.aur-pcard')).trim()), 'his card starts with how he stands in the auction');
  ok(/^Set max$/.test((await text(a, '.aur-pcard [data-pre]')).trim()), 'the team that only nominated him has no "Your max" there');
  await a.screenshot({ path: path.join(SHOTS, 'card.png') }); await a.keyboard.press('Escape');

  // ---- the commissioner undoes a bid: said as that, not "Outbid"
  // on a computer the same slip is asked about in the same window, with the max beside it
  // (a double click on the button, and Enter held down, are one press: they were the question and its answer in one, and the bid was in, December 26, 2026)
  await go(a, 'auction-room', '.aur-lot [data-bidm]'); await R.open(a); await R.type(a, 8.5); await a.dblclick('#aur-bmn'); await a.waitForTimeout(400);
  ok(/Tap again/.test(await text(a, '#aur-bmh')) && await a.evaluate(() => DP.AU.v.lots[0].bid) === 110, 'a double click on "Bid $8.5M now" at $1.1M only asks'); await R.type(a, 30); await a.focus('#aur-bma');
  for (let i = 0; i < 10; i++) { await a.keyboard.down('Enter'); await a.waitForTimeout(80); } await a.keyboard.up('Enter'); await a.waitForTimeout(300); ok(await a.evaluate((pid) => DP.AU.v.my.maxes[pid] !== 3000, p1[0].id) && /Tap again/.test(await text(a, '#aur-bmh')), 'Enter held down on a wild max only asks, too'); await R.shut(a);
  await R.open(a); await R.type(a, 8.5); await a.click('#aur-bmn'); await a.waitForTimeout(200);
  ok(/takes the lead now/.test(await text(a, '#aur-bmh')) && await a.evaluate(() => DP.AU.v.lots[0].bid) === 110, 'a computer: typing 8.5 at $1.1M asks first'); await a.click('#aur-bmx'); await until(b, (t) => DP.AU.v.lots[0].by === t, T1); await toasts(a); await toasts(b);
  await go(cm, 'auction-admin', '[data-undo]'); await cm.click('[data-undo]'); await until(a, (t) => DP.AU.v.lots[0].by === t, T2);
  await a.waitForTimeout(300); let ta = await toasts(a);
  ok(ta.some((x) => /The commissioner undid the last bid on/.test(x)) && !ta.some((x) => /Outbid/.test(x)), 'the team whose bid is undone reads that, not "Outbid": ' + JSON.stringify(ta));

  // ---- clocks changed while a manager is away: in "Since you were last here"
  await b.waitForTimeout(400); const home = b.url(); await b.goto('about:blank');
  await act(cm, { type: 'cm.settings', patch: { openSecs: 60, extSecs: 15 } });
  await b.goto(home); await b.waitForSelector('#aur-since .aur-since');
  ok(/The commissioner changed the clocks: now 60 sec for a new player|The commissioner changed the clocks: now 1 min for a new player/.test(await text(b, '#aur-since')), 'a manager who was away is told the clocks changed: ' + (await text(b, '#aur-since')).replace(/\n/g, ' ').slice(0, 170));

  // ---- a sale: a $25M slip asks, a wrong team is put right in one move, and the teams are told
  await cm.fill('#aur-aq', p1[1].n); await cm.waitForFunction((id) => Array.from(document.querySelectorAll('#aur-assign [name=pid] option')).some((o) => o.value === id), p1[1].id);
  await cm.selectOption('#aur-assign [name=pid]', p1[1].id); await cm.selectOption('#aur-assign [name=team]', T1); await cm.fill('#aur-assign [name=amt]', '25');
  dialogs.length = 0; cm._no = 1; await cm.click('#aur-assign button.primary'); await cm.waitForTimeout(300);
  ok(/^Sell .* for \$25\.0M\?[^]*without any bidding[^]*\d-year deal/.test(dialogs[0] || '') && !(await cm.evaluate((id) => DP.AU.v.done.some((d) => d.pid === id), p1[1].id)), 'a $25M sale typed by the commissioner is questioned');
  await cm.waitForFunction(() => !document.querySelector('dialog.ask'));   // (typed while the question was still closing, the 4 went behind the 25: $254M, refused)
  await cm.fill('#aur-assign [name=amt]', '4'); await cm.click('#aur-assign button.primary'); await cm.waitForSelector('[data-fixs]');
  await act(b, { type: 'queue', items: [{ pid: p1[1].id }], on: 'now' }).catch(() => {});
  await until(a, (id) => DP.AU.v.done.some((d) => d.pid === id), p1[1].id); await toasts(a); await toasts(b);
  await cm.click('[data-fixs]'); const fy = await cm.evaluate(() => window.scrollY); await cm.selectOption('#aur-fxt', T3); await cm.fill('#aur-fxa', '3.5'); await cm.click('#aur-fxk');
  ok(await until(cm, (x) => DP.AU.v.done.some((d) => d.pid === x[0] && !d.ret && d.by === x[1] && d.bid === 350) && !DP.AU.v.lots.some((l) => l.pid === x[0]), [p1[1].id, T3]), 'the sale moves to the right team and price in one step');
  await until(cm, () => document.activeElement && !!document.activeElement.dataset.fixs, null, 5000); const fz = await cm.evaluate(() => [window.scrollY, document.activeElement.textContent.trim(), !!document.activeElement.dataset.fixs]); ok(Math.abs(fz[0] - fy) < 60 && fz[2], 'and the page stays at that sale, not at the first team\'s Save button: ' + fy + ' to ' + fz.join(', '));
  await until(a, (x) => DP.AU.v.done.some((d) => d.pid === x[0] && !d.ret && d.by === x[1]), [p1[1].id, T3]); await a.waitForTimeout(300); ta = await toasts(a);
  ok(ta.some((x) => /The commissioner corrected the sale of/.test(x)), 'the team that lost him is told: ' + JSON.stringify(ta));

  // ---- a hometown player won for $0.9M, his team's money down to what is kept for its open spots: without him it can't bid. Each way he can go says so first, by how much and what helps, and does it all the same
  const hm = await cm.evaluate(async () => {
    const S = DP.AU.state(), p = Object.values(DP.AU.pool).find((x) => x.htd && window.DPA.available(S, x.id) && window.DPA.capFor(S, x.htd, x.id) >= 100 && window.DPA.room(S, x.htd).spotsLeft >= 3), t = p.htd, b0 = DP.AU.v.teams.find((x) => x.t === t).budget, r1 = await DP.AU.act({ type: 'cm.assign', pid: p.id, team: t, amt: 100 });
    const d = DP.AU.v.done.find((x) => x.pid === p.id && !x.ret), r = window.DPA.room(DP.AU.state(), t), r2 = await DP.AU.act({ type: 'cm.team', team: t, budget: b0 - r.money + r.spotsLeft * 100 }); return { pid: p.id, n: p.n, t, name: DP.AU.v.teams.find((x) => x.t === t).name, pay: d.pay, id: d.id, left: r.spotsLeft, b0, ok: r1.ok && r2.ok, other: DP.AU.v.teams.find((x) => x.t !== t && window.DPA.capFor(DP.AU.state(), x.t, p.id) >= 100).t };
  });
  const short = (n) => hm.name + ' will then be $0.1M short of the $1.0M the room keeps for each of its ' + (hm.left + 1) + ' open spots' + n + ', so it can\'t bid (on a hometown player at most). To put that right, add $0.1M to its budget under Teams, or take an open spot away.', sale = (f) => cm.evaluate(([p, x]) => { const d = DP.AU.v.done.filter((y) => y.pid === p && !y.ret); return x ? d.some((y) => y.by === x) : d.length; }, [hm.pid, f]), press = async (how) => { dialogs.length = 0; await cm.click('[data-unsell="' + (await cm.evaluate((p) => DP.AU.v.done.find((d) => d.pid === p && !d.ret).id, hm.pid)) + '"][data-how=' + how + ']'); await cm.waitForTimeout(400); };
  await cm.waitForSelector('[data-fixs="' + hm.id + '"]'); cm._no = 1; await press('reopen');
  ok(hm.ok && hm.pay === 90 && dialogs.length === 1 && dialogs[0].endsWith(short(', his included')) && await sale(), 'back up for bids: the question says his team would be short, by how much and what helps; Cancel leaves the sale: ' + (dialogs[0] || '').slice(-260));
  cm._no = 1; await press('pool'); ok(dialogs.length === 1 && dialogs[0].endsWith(short('')) && await sale(), 'given back: the same');
  dialogs.length = 0; cm._no = 1; await cm.click('[data-fixs="' + hm.id + '"]'); await cm.selectOption('#aur-fxt', hm.other); await cm.click('#aur-fxk'); await cm.waitForTimeout(400);
  ok(dialogs.length === 1 && /^Move .+ to .+\?/.test(dialogs[0]) && dialogs[0].endsWith(short('')) && await sale(hm.t), 'another team in "Correct the sale": the same, and Cancel leaves the window as it was');
  await cm.click('#aur-fxk'); ok(await until(cm, ([p, t]) => DP.AU.v.done.some((d) => d.pid === p && !d.ret && d.by === t), [hm.pid, hm.other]), '... and with "Save it" he moves: nothing is refused');
  await cm.waitForFunction(() => !document.querySelector('#modal-bg').classList.contains('open')); await press('pool'); const gone = await until(cm, (p) => !DP.AU.v.done.some((d) => d.pid === p && !d.ret), hm.pid); ok(dialogs.length === 1 && !/short of/.test(dialogs[0]) && gone, 'a team that isn\'t left short: the question as it was' + (gone ? '' : ': ' + JSON.stringify(dialogs)));
  await act(cm, { type: 'cm.team', team: hm.t, budget: hm.b0 }); await toasts(a); await toasts(b);

  // ---- the view-only link: said to be one, and not replaced by accident
  await cm.click('[data-srv=watch]'); await cm.waitForFunction(() => /No link is on/.test(document.querySelector('#aur-wls').textContent)); await cm.click('[data-srv=watchnew]'); await cm.waitForSelector('#aur-wl input');
  const link = await cm.inputValue('#aur-wl input'), tv = await mk('tv');
  await tv.goto(link); await tv.waitForFunction(() => DP.AU.live === 'live' && DP.AU.v);
  await go(tv, 'auction-setup', '#aur-si');
  await tv.waitForSelector('#aur-lt');
  ok(/with a view-only link/.test(await text(tv, '#aur-si')) && !/Signed in to|Sign out everywhere/.test(await text(tv, '#aur-si')), 'a guest on the view-only link is told so (not "Commissioner"), with the team sign-in right there');
  await go(tv, 'auction-room', '.aur-who a[href="#/auction-setup"]'); ok(await tv.evaluate(() => [...document.querySelectorAll('#famtabs .tabs1 a')].map((x) => x.getAttribute('href').replace('#/auction-', '')).join(' ')) === 'room setup plan market teams results rules', 'a guest\'s menu keeps Practice & sign in, and has no Commissioner page');
  await cm.click('[data-srv=devices]'); await cm.waitForSelector('#aur-srv table');
  ok(/(Linux|Windows|Mac), (Chrome|Safari|Firefox)/.test(await text(cm, '#aur-srv table')) && !/Mozilla/.test(await text(cm, '#aur-srv table')), 'devices are named in words');
  await cm.click('[data-srv=watch]'); await cm.waitForSelector('#aur-wl input');
  ok(await cm.inputValue('#aur-wl input') === link && /1 device/.test(await text(cm, '#aur-wls')), 'the commissioner\'s device shows the link again, and how many use it');
  dialogs.length = 0; cm._no = 1; await cm.click('[data-srv=watchnew]'); await cm.waitForTimeout(300);
  ok(/stops working, and 1 device/.test(dialogs[0] || '') && await tv.evaluate(() => DP.AU.live) === 'live', 'a new link asks first, and "Cancel" leaves the TV on');

  // ---- "My cap" on a phone: the team's own sheet, not the top of the 14
  await go(b, 'auction-room?s=team', '#aur-mine a[href*="auction-teams"]'); await b.tap('#aur-mine a[href*="auction-teams"]'); await b.waitForSelector('#aur-tp .card'); await b.waitForTimeout(500);
  const y = await b.evaluate(() => document.querySelector('#aur-tp').getBoundingClientRect().top);
  ok(y > -20 && y < 300, '"My cap" on a phone opens at the team\'s own sheet (' + Math.round(y) + ' px from the top)');
  // ---- short of money, with maxes on two players: each setting, and what a phone says about the max that didn't answer
  const two = async (how, S) => {
    for (const l of await cm.evaluate(() => DP.AU.v.lots.map((x) => x.id))) await act(cm, { type: 'cm.void', lot: l });
    await act(cm, { type: 'cm.settings', force: true, patch: { outbid: how, openSecs: 5400, extSecs: 60 } });
    const me = await cm.evaluate((t) => { const x = DP.AU.v.teams.find((y) => y.t === t); return [x.paid, x.won]; }, T2); await act(cm, { type: 'cm.team', team: T2, budget: me[0] + 800, spots: me[1] + 2, force: true });
    const e = []; for (const [pg, a1] of [[cm, { type: 'cm.nominate', team: T3, pid: S[0], amt: 300 }], [cm, { type: 'cm.nominate', team: T2, pid: S[1], amt: 500 }]]) { const r = await act(pg, a1); if (!r.ok) e.push(r.err); }
    await until(b, (x) => x.every((p) => DP.AU.v.lots.some((l) => l.pid === p)), S);
    for (const a1 of [{ type: 'max', pid: S[1], amt: 800 }, { type: 'max', pid: S[0], amt: 700 }]) { const r = await act(b, a1); if (!r.ok) e.push(r.err); }
    const L = await cm.evaluate((x) => x.map((p) => DP.AU.v.lots.find((l) => l.pid === p).id), S); await act(cm, { type: 'cm.clock', lot: L[0], secs: 900 }); await b.waitForTimeout(400); await toasts(b);
    const r = await act(cm, { type: 'cm.bid', lot: L[1], team: T1, amt: 600 }); if (!r.ok) e.push(r.err); await until(b, (id) => DP.AU.v.lots.find((l) => l.id === id).bid >= 600, L[1]); await b.waitForTimeout(500);
    return { e, L, said: await toasts(b), by: await b.evaluate((x) => x.map((id) => DP.AU.v.lots.find((l) => l.id === id)).map((l) => l.by + ' ' + l.bid), L), card: await b.evaluate((x) => x.map((id) => document.querySelector('.aur-lot[data-l="' + id + '"]').innerText.replace(/\s+/g, ' ')), L) };
  };
  await go(b, 'auction-room', '#aur-bar'); const free4 = await cm.evaluate(() => { const S = DP.AU.state(); return Object.keys(DP.AU.pool).filter((p) => !DP.AU.pool[p].htd && DPA.available(S, p)).slice(0, 4); }), pnm = (p) => cm.evaluate((x) => DP.AU.pool[x].n, p);
  let tw = await two('same', free4.slice(0, 2));
  ok(!tw.e.length && tw.by[0] === T3 + ' 300' && tw.by[1] === T2 + ' 610' && !tw.said.length, 'money for one of two maxes: it answers where it was outbid, and nothing alarms the manager: ' + JSON.stringify([tw.by, tw.said, tw.e]));
  ok(/Your max: \$7\.0M, waiting/.test(tw.card[0]) && /The most you can bid on him is \$1\.9M \(\$1\.9M left\)\. Your max bids again by itself once it can/.test(tw.card[0]), '... the other card says that the max waits, why, and what happens then: ' + tw.card[0]);
  await b.screenshot({ path: path.join(SHOTS, 'guard-twomax-same.png'), fullPage: true });
  tw = await two('clock', free4.slice(2)); const [n4, n5] = [await pnm(free4[2]), await pnm(free4[3])];
  ok(!tw.e.length && tw.by[0] === T2 + ' 310' && tw.by[1] === T1 + ' 600', 'with "the clock that ends first" the money goes to the other max: ' + JSON.stringify([tw.by, tw.e]));
  ok(tw.said.join(' ').includes('Outbid on ' + n5 + ': $6.0M, ' + nameOf(T1) + '. Your max of $8.0M stopped: the most you can bid on him now is $4.9M. Your max on ' + n4 + ' took the lead: $3.1M'), '... and the pop-up says all three: outbid, why the max stopped, and who it leads on now: ' + JSON.stringify(tw.said));
  ok(/Outbid/.test(tw.card[1]) && /Your max: \$8\.0M, waiting/.test(tw.card[1]) && /You lead/.test(tw.card[0]), '... as do the cards: ' + tw.card[1]); await b.screenshot({ path: path.join(SHOTS, 'guard-twomax-clock.png'), fullPage: true });
  await b.tap('.aur-lot[data-l="' + tw.L[1] + '"] [data-bidm]'); await b.waitForSelector('#aur-bmo:not([hidden])'); ok(/Your max is \$8\.0M, waiting\. The next bid is \$6\.1M\. The most you can bid on him is \$4\.9M/.test(await text(b, '#aur-bmh')), 'the bid box too: ' + await text(b, '#aur-bmh')); await b.screenshot({ path: path.join(SHOTS, 'guard-twomax-box.png') }); await b.keyboard.press('Escape');
  // ---- a hometown player led at the minimum: what is kept, said the same way on every page
  const htp = await cm.evaluate(() => { const S = DP.AU.state(), P = DP.AU.pool, by = {}; Object.keys(P).forEach((p) => { if (P[p].htd && DPA.available(S, p)) by[P[p].htd] = p; }); return by; });
  if (htp[T2]) {
    for (const l of tw.L) await act(cm, { type: 'cm.void', lot: l }); const me = await cm.evaluate((t) => { const x = DP.AU.v.teams.find((y) => y.t === t); return [x.paid, x.won]; }, T2); await act(cm, { type: 'cm.team', team: T2, budget: me[0] + 400, spots: me[1] + 3, force: true });
    await act(cm, { type: 'cm.nominate', team: T2, pid: htp[T2], amt: 100 }); await until(b, (p) => DP.AU.v.lots.some((l) => l.pid === p), htp[T2]); await go(b, 'auction-room?s=team', '#aur-mine .muted'); await b.waitForTimeout(300); const kept = (await text(b, '#aur-mine')).replace(/\s+/g, ' ');
    ok(/You can bid up to \$2\.0M: \$1\.0M is kept back for your other open spot, and \$0\.1M in case you're outbid on a hometown player you lead, since his spot would then need the full \$1\.0M\. The players you lead count as bought\./.test(kept), 'a hometown player led at $1.0M: My team says what is kept, and why: ' + (/You can bid up to.*?bought\./.exec(kept) || [kept.slice(0, 300)])[0]);
    // My plan adds it up the same way: a $2.1M target leaves the $1.0M for the other spot, and not the $0.1M
    await b.evaluate(([p, n]) => { const k = 'aur_plan_' + DP.AU.v.id + '_' + DP.AU.me().t; window.__pk = [k, DP.U.store.get(k, null)]; DP.U.store.set(k, { L: [{ id: p, n, t: 210, s: null }], B: {}, at: Date.now() }); window.dispatchEvent(new StorageEvent('storage', { key: 'dp_' + k })); }, [free4[0], await pnm(free4[0])]);
    await go(b, 'auction-plan', '#aur-gps .aur-gpf'); const gp = (await text(b, '#aur-gps')).replace(/\s+/g, ' '); await b.evaluate(() => { const [k, was] = window.__pk; if (was) DP.U.store.set(k, was); else DP.U.store.del(k); window.dispatchEvent(new StorageEvent('storage', { key: 'dp_' + k })); });
    ok(/It fits, but only just\. The room keeps \$1\.0M of your .+ for each other open spot, and \$0\.1M in case you're outbid on a hometown player you lead/.test(gp), 'My plan keeps the same money back as the room: ' + (/It fits.*/.exec(gp) || [gp])[0].slice(0, 260));
    const rf = await b.evaluate(() => DPA.room(DP.AU.state(), DP.AU.me().t).low); const over = await act(b, { type: 'nominate', pid: free4[0], amt: 250 }), en = over.err || '';
    ok(rf === 10 && /it has \$3\.1M left and keeps \$1\.0M for its other open spot and \$0\.1M in case it's outbid/.test(en), 'the server refuses a bid over it, with the same sums: ' + en);
    await go(b, 'auction-teams', '#aur-tt table'); const tt = await text(b, '#aur-tt .muted'); await go(b, 'auction-rules', '.aur-rules'); const rl = (await b.locator('.aur-rules').allInnerTexts()).join(' ');
    ok(/less \$1\.0M for each other open spot \(and the \$0\.1M saved on a hometown player/.test(tt) && /While you lead a hometown player who'd cost you less than \$1\.0M, the difference stays kept too/.test(rl) && /one whose clock ends first gets it\. The other max waits/.test(rl), 'Teams & cap and the Rules page say it too'); await cm.evaluate((p) => { const l = DP.AU.v.lots.find((x) => x.pid === p); return l && DP.AU.act({ type: 'cm.void', lot: l.id }); }, htp[T2]);
  } else ok(false, 'no hometown player for the team on the phone');
  await act(cm, { type: 'cm.team', team: T2, budget: 9000, spots: 14, force: true }); await act(cm, { type: 'cm.nominate', team: T3, pid: free4[0], amt: 100 }); await go(b, 'auction-room', '.aur-lot');
  // ---- paused: Set max is off with the bids
  await act(cm, { type: 'cm.pause', why: 'test' }); await go(b, 'auction-room', '.aur-lot'); await until(b, () => DP.AU.v.paused);
  ok(await until(b, () => Array.from(document.querySelectorAll('.aur-lot .aur-act button')).every((x) => x.disabled) && document.querySelectorAll('.aur-lot .aur-act button').length > 0), 'while paused, Set max is off too');
  // ---- many sales: the commissioner sees the last eight and finds the rest; the number a manager wants is in sight on a phone
  const extra = await cm.evaluate(async () => { const v = DP.AU.v, S = DP.AU.state(), P = Object.keys(DP.AU.pool).filter((p) => DP.AUC ? DP.AUC.available(S, p) : DPA.available(S, p)).slice(0, 11), T = v.teams.filter((x) => x.spotsLeft > 1), out = [];
    for (let i = 0; i < P.length; i++) { const r = await DP.AU.act({ type: 'cm.assign', pid: P[i], team: T[i % T.length].t, amt: 100, force: true }); if (!r.ok) out.push(r.err); } return { err: out, first: DP.AU.pool[P[0]].n, by: T[0].name }; });
  await go(cm, 'auction-admin', '#aur-cd .aur-adm'); await until(cm, () => document.querySelectorAll('#aur-cd .aur-adm > li').length === 8 && /The last 8 of/.test(document.querySelector('#aur-cd').textContent));
  ok(!extra.err.length && await cm.locator('#aur-cd .aur-adm > li').count() === 8 && /The last 8 of \d+/.test(await cm.locator('#aur-cd').innerText()), 'the last eight sales, not all of them' + (extra.err[0] ? ': ' + extra.err[0] : ''));
  const vc = cm.viewportSize(), cut = []; for (const w of [320, 360, 375, 390, 412]) { await cm.setViewportSize({ width: w, height: 700 }); /* (looked at in one go: the sales just made are still coming in) */ cut.push(...await cm.evaluate((w1) => [...document.querySelectorAll('#aur-cd .aur-adm > li > div:first-child')].filter((d) => { const s = [...d.querySelectorAll('.nw')]; return !s.length || !/\d yrs?$/.test(s.pop().innerText) || [...d.querySelectorAll('.nw')].some((n) => n.getClientRects().length !== 1); }).map((d) => w1 + ': ' + d.innerText + ' (lines: ' + [...d.querySelectorAll('.nw')].map((n) => n.getClientRects().length) + ')'), w)); }
  await cm.setViewportSize(vc); ok(!cut.length, 'a sale\'s price and its years stay on one line on any phone' + (cut.length ? ': ' + cut.length + ', ' + cut.slice(0, 3).join(' | ') : ''));
  await cm.fill('#aur-cdq input', extra.first.split(' ').pop().toUpperCase()); ok((await cm.locator('#aur-cd').innerText()).includes(extra.first), 'an older one by name'); await act(cm, { type: 'chat', text: 'hello', note: true }); await cm.waitForTimeout(400);
  ok(await cm.inputValue('#aur-cdq input') === extra.first.split(' ').pop().toUpperCase() && (await cm.locator('#aur-cd').innerText()).includes(extra.first), 'the search stays while the room moves on'); await cm.fill('#aur-cdq input', 'zzz'); ok(/No sale matches/.test(await cm.locator('#aur-cd').innerText()), 'and says when nothing matches');
  await go(b, 'auction-teams', '#aur-tt table'); await b.waitForTimeout(300);
  ok(await b.evaluate(() => { const w = document.querySelector('#aur-tt .tbl-wrap').getBoundingClientRect(), t = document.querySelector('#aur-tt tbody tr').cells[1].getBoundingClientRect(); return /Can bid up to/.test(document.querySelector('#aur-tt thead tr').cells[1].textContent) && t.right <= w.right + 1; }), 'Teams on a phone: "Can bid up to" is in sight without scrolling');
  // ---- the Teams table on a phone: Save beside the boxes, standing out once something is typed, and a budget saved with it
  await cm.setViewportSize({ width: 390, height: 844 }); await go(cm, 'auction-admin', '.aur-tadm [data-tsave]'); await cm.waitForTimeout(300);
  const tb = '[data-tb="' + T3 + '"]', ts = '[data-tsave="' + T3 + '"]', bud = await cm.inputValue(tb); await cm.locator(tb).scrollIntoViewIfNeeded(); const bud1 = Math.ceil(+bud) + 1; await cm.fill(tb, String(bud1));   // ("25" comes back as "25.0")
  const lay = await cm.evaluate(([x, y]) => { const i = document.querySelector(x).getBoundingClientRect(), b = document.querySelector(y), r = b.getBoundingClientRect(); return { right: r.right <= document.documentElement.clientWidth, line: Math.abs(r.bottom - i.bottom) < 8, on: b.classList.contains('primary'), others: document.querySelectorAll('.aur-tadm .primary').length, wide: document.documentElement.scrollWidth <= document.documentElement.clientWidth }; }, [tb, ts]);
  ok(lay.right && lay.line && lay.on && lay.others === 1 && lay.wide, 'on a phone a team\'s Save button is beside its budget, and stands out once something is typed (' + JSON.stringify(lay) + ')');
  // ... on every phone and with every text size: no box's name over the next one, no budget cut short, both buttons under their team
  { const bad = []; for (const [w, tx] of [[320, ''], [360, ''], [320, 'l'], [375, 'l'], [320, 'xl'], [390, 'xl'], [430, 'xl']]) { await cm.setViewportSize({ width: w, height: 800 }); await cm.evaluate((t) => { if (t) document.documentElement.dataset.text = t; else delete document.documentElement.dataset.text; }, tx); await cm.waitForTimeout(200);
      bad.push(...await cm.evaluate(([w, tx]) => { const c = document.createElement('canvas').getContext('2d'), out = [], wd = (s, t) => { c.font = s.fontWeight + ' ' + s.fontSize + ' ' + s.fontFamily; return c.measureText(t).width; };
        document.querySelectorAll('.aur-tadm td[data-l]').forEach((d) => { const i = d.querySelector('input'), s = getComputedStyle(i); if (wd(getComputedStyle(d, '::before'), d.dataset.l) > d.clientWidth + 6) out.push(d.dataset.l); if (i.type === 'text' && wd(s, i.value) + parseFloat(s.paddingLeft) + parseFloat(s.paddingRight) + 2 > i.getBoundingClientRect().width + 1) out.push(i.value + ' cut'); });
        document.querySelectorAll('.aur-tadm tbody tr').forEach((r) => { const b = [...r.querySelectorAll('button, input')].map((x) => x.getBoundingClientRect()); if (b.some((x, i) => x.right > r.getBoundingClientRect().right + 1 || b.slice(i + 1).some((y) => Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1))) out.push('buttons'); });
        return [...new Set(out)].map((x) => w + (tx && ' ' + tx) + ': ' + x); }, [w, tx])); }
    await cm.evaluate(() => { delete document.documentElement.dataset.text; }); await cm.setViewportSize({ width: 390, height: 844 }); ok(!bad.length, 'the Teams card fits on every phone, with larger text too' + (bad.length ? ': ' + bad.slice(0, 6).join(' | ') : '')); }
  await cm.click(ts); ok(await until(cm, ([t, x]) => Math.abs(DP.AU.v.teams.find((y) => y.t === t).budget - x) < 0.001 || Math.abs(DP.AU.v.teams.find((y) => y.t === t).budget / 100 - x) < 0.001, [T3, bud1]) && await until(cm, () => !document.querySelector('.aur-tadm .primary')), '... and saves it');
  // ---- "set its open spots to 0" (the commissioner's guide): the page asks, and sends what the team has already won and leads
  const has = await cm.evaluate((t) => { const x = DP.AU.v.teams.find((y) => y.t === t); return { won: x.won, leads: x.leads, spots: x.spots }; }, T3), n0 = has.won + has.leads, sp3 = (t) => { const x = DP.AU.v.teams.find((y) => y.t === t); return [x.spots, x.spotsLeft, x.maxNow]; };
  dialogs.length = 0; cm._no = 1; await cm.fill('[data-ts="' + T3 + '"]', '0'); await cm.click(ts); await cm.waitForTimeout(600); const q0 = (dialogs[0] || '').replace(/\n/g, ' '), no0 = await cm.evaluate(sp3, T3);
  ok(n0 > 0 && has.spots > n0 && q0.indexOf(nameOf(T3) + ' has ' + has.won + ' player') === 0 && q0.indexOf('Stop it bidding? (open spots: ' + n0 + ')') > 0 && no0[0] === has.spots, 'open spots 0 for a team with players asks, and Cancel changes nothing: ' + q0);
  await cm.fill('[data-ts="' + T3 + '"]', '0'); await cm.click(ts); const got0 = await until(cm, ([t, n]) => { const x = DP.AU.v.teams.find((y) => y.t === t); return x.spots === n && !x.spotsLeft; }, [T3, n0]); ok(got0 && dialogs.length === 2, '... and yes leaves it no open spot: ' + JSON.stringify(await cm.evaluate(sp3, T3)));
  await act(cm, { type: 'cm.team', team: T3, spots: has.spots, force: true }); await cm.setViewportSize({ width: 1280, height: 900 }); await go(cm, 'auction-admin', '[data-bidfor]');
  // ---- two teams in one browser: signed in as the other one in a second tab, the first tab follows. A bid window open there was the first team's, and
  // its button bid for the second (December 26, 2026): it closes, and a line says who this is now
  { const d = await login(T1), d2 = await d.context().newPage(); await go(d, 'auction-room', '.aur-lot [data-bidm]');
    // (the first team was here before, an hour ago: "Since you were last here". The second never was)
    await d.evaluate(() => { const v = DP.AU.v; DP.AU.seenSet(); const k = 'aur_seen_' + v.id + '_' + v.me.t, x = DP.U.store.get(k, null); x.s = 1; x.at -= 36e5; DP.U.store.set(k, x); DP.AU.redraw(); }); const sb = await d.waitForSelector('.aur-since', { state: 'attached' }).then(() => true, () => false);
    await R.open(d); await R.type(d, 9);
    await d2.goto(URL0 + '/#/auction-setup'); await d2.click('[data-si=out]'); await d2.waitForSelector('#aur-lt'); await d2.selectOption('#aur-lt', T2); await d2.fill('#aur-lp', pws.find((x) => x[0] === nameOf(T2))[1]); await d2.click('#aur-lf2 button');
    ok(await until(d, (t) => DP.AU.v && DP.AU.me().t === t, T2), 'the first tab follows'); await d.waitForTimeout(300); const x = await d.evaluate(() => [document.querySelector('#modal-bg').classList.contains('open'), [...document.querySelectorAll('.toast, #toast')].map((e) => e.textContent).join(' ')]);
    ok(!x[0] && x[1].indexOf('signed in as ' + nameOf(T2)) > 0, 'and its open bid window is closed, with a line that says why: ' + JSON.stringify(x)); await d.waitForSelector('.aur-lot'); await d.waitForTimeout(500); ok(sb && !await d.locator('.aur-since').count(), '"Since you were last here" was the first team\'s, not the second\'s: ' + sb);
    // the same when the first tab hears of it from the server ("not signed in") before the browser tells it: the window stayed open there, and bid for the other team
    const out2 = async () => { await d2.goto(URL0 + '/#/auction-setup'); await d2.click('[data-si=out]'); await d2.waitForSelector('#aur-lt'); }, kept = (pg) => pg.evaluate(() => (DP.U.store.get('aur_conn', null) || {}).token || '');
    // (the browser's own message is held back: its listener has to be there before the page's)
    await d.context().addInitScript(() => { window.addEventListener('storage', (e) => { if (window.HOLD) e.stopImmediatePropagation(); }); }); await d.reload(); await d.waitForSelector('.aur-lot [data-bidm]'); await until(d, () => DP.AU.live === 'live'); await d.click('.aur-lot [data-bidm]'); await d.waitForSelector('#modal-bg.open'); await d.evaluate(() => { window.HOLD = 1; });
    let free; const gate = new Promise((r) => { free = r; }), hold = async (r) => { await gate; await r.continue().catch(() => {}); }; await d.route('**/api/**', hold);
    await out2(); await d2.selectOption('#aur-lt', T1); await d2.fill('#aur-lp', pws.find((x) => x[0] === nameOf(T1))[1]); await d2.click('#aur-lf2 button'); await until(d2, (t) => DP.AU.v && DP.AU.me().t === t, T1); free();
    ok(await until(d, (t) => DP.AU.v && DP.AU.me().t === t, T1, 12000) && !await d.locator('#modal-bg.open').count(), 'told by the server first: it follows too, and its bid window is closed');
    // signed out in the second tab, the first one goes out too and leaves what is kept alone: it wrote "signed out" there, over the sign-in made in that very moment
    await d.unroute('**/api/**', hold); await d.evaluate(() => { const f = Storage.prototype.setItem; window.WROTE = []; Storage.prototype.setItem = function (k, x) { if (/aur_conn$/.test(k)) window.WROTE.push(x); return f.call(this, k, x); }; }); await out2();
    ok(await until(d, () => DP.AU.live === 'out', null, 12000) && !(await d.evaluate(() => window.WROTE)).length && !await kept(d2), 'signed out in one tab: the other one goes out and writes nothing over the next sign-in: ' + JSON.stringify(await d.evaluate(() => window.WROTE))); await d.context().close(); }
  // ---- a message taken off by the commissioner: gone from the pages that are open, one opened later, the count of new messages and the downloads; put back for a slip
  { const RUDE = 'something rude', seen = (pg) => pg.evaluate((x) => [document.body.textContent.includes(x), JSON.stringify(DP.AU.log).includes(x)].join(), RUDE), n = (pg) => pg.evaluate(() => { const t = document.querySelector('#aur-tabs [data-sec=chat]'); return t ? +(/\d+/.exec(t.textContent) || [0])[0] : -1; });
    await go(b, 'auction-room?s=bids', '#aur-tabs'); await go(a, 'auction-log?show=chat', '#aur-lt li.k-chat, #aur-lt .aur-feed'); const n0_ = await n(b); await act(a, { type: 'chat', text: RUDE }); await until(b, (x) => JSON.stringify(DP.AU.log).includes(x), RUDE); await b.waitForTimeout(400); const n1_ = await n(b);
    await go(cm, 'auction-admin', '.aur-said [data-msg]'); ok(!await b.locator('[data-msg]').count() && !await a.locator('[data-msg]').count(), 'only the commissioner has a button to take a message off'); dialogs.length = 0; await cm.locator('.aur-said li', { hasText: RUDE }).locator('[data-msg]').click();
    ok(await until(cm, () => /The commissioner took a message off/.test(document.querySelector('.aur-said').textContent)) && /^Take this message off the chat\?/.test(dialogs[0]) && dialogs[0].includes(RUDE), 'the commissioner takes a message off, from "Latest in the chat": it asks first');
    await until(a, (x) => !JSON.stringify(DP.AU.log).includes(x), RUDE); await a.waitForTimeout(400); const csv = await a.evaluate(() => DPA.historyCsv(DP.AU.state()));
    ok(await seen(a) === 'false,false' && await seen(b) === 'false,false' && /The commissioner took a message off/.test(await text(a, '#aur-lt')) && !(await text(a, '#aur-lt li:first-child')).includes(nameOf(T1)) && !csv.includes(RUDE), 'it goes from the pages that are open, its writer\'s too: a line in its place, without the name'); ok(n1_ === n0_ + 1 && await n(b) === n0_, 'and from the count of new messages: ' + [n0_, n1_, await n(b)]);
    { const d = await login(T2); await go(d, 'auction-log?show=all', '#aur-lt li'); ok(await seen(d) === 'false,false' && /The commissioner took a message off/.test(await text(d, '#aur-lt')), 'a page opened later has the line as well'); await d.context().close(); }
    await cm.click('.aur-said [data-back]'); ok(await until(a, (x) => document.querySelector('#aur-lt').textContent.includes(x), RUDE), 'put back, everybody has it again'); await go(cm, 'auction-admin', '[data-bidfor]'); }
  // ---- "Bid for a team" up to a max: the window, the team's page, and what everybody else gets to see (nothing, until it bids)
  { const pz = await cm.evaluate(() => !!DP.AU.v.paused); if (pz) await act(cm, { type: 'cm.resume', minSecs: 600 });
    const px = await cm.evaluate(() => { const S = DP.AU.state(); return Object.keys(DP.AU.pool).filter((p) => DPA.available(S, p)).pop(); }), nomd = await act(cm, { type: 'cm.nominate', team: T3, pid: px, amt: 100 }); if (!nomd.ok) ok(false, 'a player up for it: ' + nomd.err);
    await until(cm, (p) => DP.AU.v.lots.some((l) => l.pid === p), px); await toasts(cm); const L = await cm.evaluate((p) => DP.AU.v.lots.find((l) => l.pid === p), px), nx = await cm.evaluate((id) => DPA.nextBid(DP.AU.state(), DP.AU.v.lots.find((l) => l.id === id)), L.id), top = nx + 200, M2 = (x) => String(x / 100);
    await go(a, 'auction-room', '.aur-lot'); await go(cm, 'auction-admin', '[data-bidfor="' + L.id + '"]'); await toasts(a); await toasts(b); await cm.click('[data-bidfor="' + L.id + '"]'); await cm.waitForSelector('#aur-bff'); await cm.selectOption('#aur-bft', T1); const one = [await text(cm, '#aur-bfok'), await text(cm, '#aur-bfh')];
    await cm.check('#aur-bff [value=max]'); const say0 = await text(cm, '#aur-bfh'), v0 = await cm.inputValue('#aur-bfa'); ok(one[0] === 'Bid' && !one[1] && !v0 && await text(cm, '#aur-bfok') === 'Set the max' && say0.includes('No other team is told. ' + nameOf(T1) + ' sees it') && !/You have a team/.test(say0), '"Up to a max" in the window: an empty box, and who sees it: ' + say0);
    await cm.fill('#aur-bfa', '95'); const over = await text(cm, '#aur-bfh'); dialogs.length = 0; cm._no = 1; await cm.click('#aur-bfok'); await cm.waitForTimeout(400); ok(over.includes(nameOf(T1) + ' can bid up to $') && /^Set a max of \$95\.0M on .+ for /.test(dialogs[0]) && !await a.evaluate((p) => DP.AU.v.my.maxes[p], L.pid), 'a wild number says where it stops, and asks; Cancel sets nothing: ' + (dialogs[0] || '').split('\n')[0]);
    await until(b, (x) => DP.AU.v.v === x, await cm.evaluate(() => DP.AU.v.v)); const bv = await b.evaluate(() => DP.AU.v.v); await cm.fill('#aur-bfa', M2(top)); await cm.click('#aur-bfok'); await cm.waitForFunction(() => !document.querySelector('#aur-bff') || !document.querySelector('#aur-bff').offsetParent); const said = (await toasts(cm)).join(' | ');
    ok(await until(a, ([p, x]) => DP.AU.v.my.maxes[p] === x, [L.pid, top]) && said.includes('Max set for ' + nameOf(T1) + ': '), 'one tap on "Set the max" sets it, and says so: ' + said); await a.waitForTimeout(500); const ta = (await toasts(a)).join(' | '); ok(/The commissioner set a max for your team on /.test(ta) && !/another device/.test(ta), 'the team\'s open page says who set it: ' + ta);
    ok(await until(b, ([v, t, id]) => DP.AU.v.v === v + 1 && DP.AU.v.lots.find((l) => l.id === id).by === t, [bv, T1, L.id]) && await b.evaluate(([x, id]) => !new RegExp(':' + x + '[,}]').test(JSON.stringify([DP.AU.v.lots.find((l) => l.id === id), DP.AU.v.my || 0, DP.AU.log.slice(-2)])), [top, L.id]), 'another team sees the bid it made, not the max'); const row = await a.evaluate((id) => { const e = DP.AU.log.filter((x) => x.l === id).pop(); return DP.AU.h.feedRow(e); }, L.id); ok(/\(max bid, entered by the commissioner\)/.test(row), 'the history says it: ' + row.replace(/<[^>]+>/g, ''));
    // with the team leading: another number, and nobody else hears of it
    await cm.click('[data-bidfor="' + L.id + '"]'); await cm.waitForSelector('#aur-bff'); await cm.check('#aur-bff [value=max]'); await cm.selectOption('#aur-bft', T1); const v1 = await b.evaluate(() => DP.AU.v.v + '/' + DP.AU.seq); await cm.fill('#aur-bfa', M2(top + 100)); await cm.click('#aur-bfok');
    ok(await until(a, ([p, x]) => DP.AU.v.my.maxes[p] === x, [L.pid, top + 100]) && await b.evaluate(() => DP.AU.v.v + '/' + DP.AU.seq) === v1 && await cm.evaluate(() => DP.AU.v.v + '/' + DP.AU.seq) === v1, 'the team that leads can have one too, and then no other page moves');
    await act(a, { type: 'max', pid: L.pid, amt: top + 200 }); ok(await until(a, () => !DP.AU.v.my.mc), 'the team changes it: from then on it\'s its own'); await act(cm, { type: 'cm.max', team: T1, lot: L.id, amt: 0 }); await until(a, (p) => !DP.AU.v.my.maxes[p], L.pid); if (pz) await act(cm, { type: 'cm.pause' });
    await go(b, 'auction-rules', '#aur-rl .aur-rules'); const rl = await text(b, '#aur-rl'); ok(/Every change is in the public history with the reason given\. Only a max entered for a team isn't, until it bids: that team alone sees it\./.test(rl), 'the Rules page says the one thing the commissioner enters that isn\'t in the public history'); }
  // ---- the reminder about unused nominations: it names the teams it got to, and says how many it didn't (the server's part is in check_auction_alerts.js)
  await cm.route('**/api/remind', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, teams: [T1], miss: 2, free: {} }) }));
  // (all of it again until the message is there: what the server sends next puts the real state back, and a page drawn a moment ago draws again a moment later)
  const sent = (x) => [...document.querySelectorAll('#toast, .toast, .toasts')].some((e) => e.textContent.includes('Reminder sent to ' + x + '. 2 more teams have no alerts on, or switched reminders off: write to them yourself'));
  for (let i = 0; i < 6 && !await cm.evaluate(sent, nameOf(T1)); i++) {
    await cm.evaluate(([x, y]) => { const v = DP.AU.v, o = { at: DP.AU.now() - 5 * 36e5, n: 1 }; Object.assign(v.settings, { remind: true, openSecs: 7200, nomMode: 'tokens' }); v.status = 'live'; v.paused = null; v.last = null; v.free = { [x]: o, [y]: o }; DP.AU.redraw(); }, [T1, T3]);
    await cm.waitForFunction(() => { const b = document.querySelector('#aur-cfree [data-remind]'); if (b) b.click(); return !!b; }, null, { timeout: 2000 }).catch(() => {});
    await cm.waitForFunction(sent, nameOf(T1), { timeout: 1500 }).catch(() => {});
  }
  ok(await cm.evaluate(sent, nameOf(T1)), 'a reminder names the team it got to, and how many it didn\'t: ' + await cm.evaluate(() => [...document.querySelectorAll('#toast, .toast, .toasts')].map((e) => e.textContent).join(' | ').slice(0, 200)));
  ok(!errs.length, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 4).join(' | ') : ''));
  await browser.close();
  console.log((fail ? '❌' : '✅') + ' auction guards in the browser: ' + pass + ' passed, ' + fail + ' failed');
  srv.kill(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  ✗ stopped: ' + (e.stack || e.message)); if (proc) proc.kill(); process.exit(1); });
