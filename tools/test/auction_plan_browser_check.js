// node tools/test/auction_plan_browser_check.js   (needs Playwright; PORT=8819 by default)
// Before and around the auction, on a real server with a commissioner, a manager on a computer and one on a phone:
// contract calls (made, changed, entered by the commissioner, pasted from a sheet, defaults at the start), the clocks
// changed on one device and followed on the others (open settings form included), HQ's changes brought in, the
// nomination queue (private, and working with the manager's page closed), the market page, the kept contracts' export.
const onAsk = require('./ask_kit');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '../..'), SP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dp-auction-plan-'));
const DIR = path.join(SP, 'data'); fs.mkdirSync(DIR);
const PORT = +process.env.PORT || 8819, URL0 = 'http://localhost:' + PORT;
let pass = 0, fail = 0, proc = null;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
(async () => {
  const srv = spawn('node', [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '200'], { stdio: ['ignore', 'pipe', 'pipe'] });
  proc = srv; let out = ''; srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 300 && !/SETUP KEY: (\S+)/.test(out); i++) await new Promise((r) => setTimeout(r, 100));
  if (!/SETUP KEY: /.test(out)) throw new Error('the auction server did not start: ' + (out.slice(-500) || 'it said nothing in 30 seconds'));
  const key = /SETUP KEY: (\S+)/.exec(out)[1];
  const browser = await chromium.launch(), errs = [], dialogs = [];
  const mk = async (name, o) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 900 }, acceptDownloads: true, serviceWorkers: 'block' }, o || {}));
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: URL0 }).catch(() => {});
    const pg = await ctx.newPage(); pg.setDefaultTimeout(12000);
    pg.on('console', (m) => { if (m.type() === 'error' && !/live-data/.test(m.location().url) && !/status of 409/.test(m.text())) errs.push(name + ': ' + m.text()); });
    pg.on('pageerror', (e) => errs.push(name + ' pageerror: ' + e.message));
    onAsk(pg, (d) => { dialogs.push(d.message()); d.accept(); });
    return pg;
  };
  const go = async (pg, r, sel) => { await pg.evaluate((x) => { location.hash = '#/' + x; }, r); await pg.waitForSelector(sel); };
  const until = (pg, fn, arg) => pg.waitForFunction(fn, arg, { timeout: 8000 }).then(() => true, () => false);
  const fits = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

  // ---- set up with contract calls
  const cm = await mk('cm');
  await cm.goto(URL0 + '/#/auction-setup?setup=1');
  await cm.waitForSelector('#aur-scalls');
  await cm.waitForFunction(() => document.querySelector('#aur-surl').value);
  ok(await cm.isChecked('#aur-scalls'), 'contract calls are on in the setup form');
  await cm.fill('#aur-skey', key); await cm.fill('#aur-scp', 'commish-pass-1');
  await cm.click('#aur-sf button.btn.primary');
  await cm.waitForSelector('.aur-pw');
  const pws = await cm.$$eval('.modal-body tr, #modal-body tr', (rs) => rs.map((r) => [r.cells[0].textContent.trim(), r.cells[1].textContent.trim()]));
  await cm.click('text=Done');
  const st = await cm.evaluate(() => ({ teams: DP.AU.v.teams.map((x) => [x.t, x.name, x.money, x.spotsLeft]), calls: DP.AU.v.calls.map((c) => ({ id: c.id, t: c.t, n: c.n, kind: c.kind, opts: c.opts, proj: c.proj, pick: c.pick })), base: DP.AU.v.calls.some((c) => c.base || c.row) }));
  ok(st.calls.length > 20 && st.calls.every((c) => c.pick === null || c.pick === undefined) && !st.base, st.calls.length + ' contract calls to make, none made yet');
  const cnt = (t) => st.calls.filter((c) => c.t === t), byN = st.teams.map((x) => [x[0], cnt(x[0]).length]).sort((a, b) => b[1] - a[1]);
  const T1 = byN[0][0], T2 = byN[1][0], T3 = byN[2][0];
  const login = async (t, o) => {
    const pg = await mk(t, o), name = st.teams.find((x) => x[0] === t)[1];
    await pg.goto(URL0 + '/#/auction-setup'); await pg.waitForSelector('#aur-lt');
    await pg.selectOption('#aur-lt', t); await pg.fill('#aur-lp', pws.find((x) => x[0] === name)[1]); await pg.click('#aur-lf2 button');
    await pg.waitForFunction(() => DP.AU.live === 'live');
    return pg;
  };
  const [a, b] = await Promise.all([login(T1), login(T2, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })]);

  // ---- calls made by the teams, seen by everyone as they're made
  await go(a, 'auction-calls', '.aur-call'); await go(b, 'auction-calls', '.aur-call'); await go(cm, 'auction-calls', '[data-cx=paste]');
  ok(await a.locator('.aur-call').count() === cnt(T1).length && await b.locator('.aur-call').count() === cnt(T2).length, 'each team sees its own calls (' + cnt(T1).length + ' and ' + cnt(T2).length + ')');
  ok(await fits(b), 'the calls page fits a phone');
  // who hasn't played his 84 NHL games (a goalie 42) yet isn't called a graduate, and the page says what happens if he doesn't get there
  { const w = await cm.evaluate(() => { const g = DP.AU.v.calls.filter((c) => c.kind === 'grad' && DP.E.byId[c.id]), rows = [...document.querySelectorAll('#main table.t tr')]; return g.map((c) => { const p = DP.E.byId[c.id], r = rows.find((x) => x.querySelector('[data-pid="' + c.id + '"]')); return { n: c.n, few: p.ct === 'MNR' && p.cgp < p.gradThr, t: r ? r.textContent : null, want: 'Prospect, ' + p.cgp + ' of ' + p.gradThr + ' NHL games so far' }; }).filter((x) => x.t !== null); });
    const bad = w.filter((x) => x.few ? !x.t.includes(x.want) || /Graduated/.test(x.t) : !x.t.includes('Graduated prospect')); ok(w.length > 0 && !bad.length, 'contract calls: a prospect still short of his games reads how many he has, the others "Graduated prospect" (' + w.filter((x) => x.few).length + ' of ' + w.length + ' still short)' + (bad.length ? ': ' + JSON.stringify(bad[0]) : '')); }
  const inMenu = (g) => g.evaluate(() => DP.inSeason('auction-calls') && !!document.querySelector('#famtabs a[href="#/auction-calls"]') && !!document.querySelector('#nav .hubp a[href="#/auction-calls"]'));
  ok(await inMenu(b) && await inMenu(cm), 'Contract calls are in the menu while they can be made');

  // ---- the Offseason Planner on the phone of a manager signed in to this auction: its picks are suggested here, sent on a
  // tap, and then stand on the planner as made (tools/test/summer_check.js has the planner itself)
  const T4 = byN[3][0], L4 = cnt(T4), d = await login(T4, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const planner = async () => { await go(d, 'rules', '#main .card'); await go(d, 'offseason?team=' + T4, '#os-step a'); return (await d.innerText('#os-step')).replace(/\s+/g, ' ').trim(); };
  const pickOf = (id) => cm.evaluate((x) => DP.AU.v.calls.find((c) => c.id === x).pick, id), callsN = (n) => n + ' contract call' + (n === 1 ? '' : 's');
  let sp = await planner();
  ok(sp.indexOf('make your ' + callsN(L4.length) + ' in the auction room. Contract calls') >= 0, 'the planner of a manager signed in says what the auction waits for: "' + sp + '"');
  const p4 = L4.filter((c) => c.opts.some((o) => o[0] > 0)).slice(0, 2).map((c) => ({ id: c.id, n: c.n, y: c.opts[c.opts.length - 1][0] }));
  for (const x of p4) { await d.selectOption(`select[data-plan="${x.id}"]`, String(x.y)); await d.waitForTimeout(250); }
  sp = await planner(); ok(/It suggests what you picked here/.test(sp), '... picks made there are offered to the auction: "' + sp + '"');
  await d.click('#os-step a'); await d.waitForSelector('[data-cx=ideas]');
  ok(await pickOf(p4[0].id) == null && await pickOf(p4[1].id) == null, '... and the server has none of them until the tap');
  dialogs.length = 0; await d.click('[data-cx=ideas]');
  ok(await until(cm, (L) => L.every((x) => DP.AU.v.calls.find((c) => c.id === x.id).pick === x.y), p4) && p4.every((x) => dialogs[0].indexOf(x.n + ': ' + x.y + ' yr') > 0), 'one tap and a yes: both are on the commissioner\'s page');
  sp = await planner();
  ok(sp.indexOf('make your ' + callsN(L4.length - 2)) >= 0 && await d.locator('.aur-call', { hasText: 'Made in the auction room' }).count() === 2, 'the planner shows them as made in the auction room: "' + sp + '"');
  // the room and the planner say the same money, and a call the commissioner changes reaches the planner
  const same = () => d.evaluate((t) => { const m = DP.auctionMoney(t), r = DPA.room(DP.AU.state(), t); return [m.space, m.open, r.money, r.spotsLeft]; }, T4), s4 = await same();
  ok(s4[0] === s4[2] && s4[1] === s4[3], 'with the same cap space and open spots as the room (' + s4.join(' ') + ')');
  await cm.evaluate((id) => DP.AU.act({ type: 'cm.call', pid: id, y: 0 }), p4[0].id);
  const chg = await until(d, (id) => (DP.AU.v.calls.find((c) => c.id === id) || {}).pick === 0, p4[0].id); await planner(); const s5 = await same();
  ok(chg && /Let go/i.test(await d.locator('.aur-call', { hasText: p4[0].n }).first().innerText()) && s5[0] === s5[2] && s5[1] === s5[3] && s5[0] !== s4[0], 'a call the commissioner changes is changed on the planner too (' + s5.join(' ') + ')');
  await cm.evaluate(() => DP.AU.act({ type: 'cm.settings', patch: { callsBy: Date.now() + 3 * 864e5 } })); await until(d, () => DP.AU.v.settings.callsBy > 0);
  sp = await planner(); ok(/in the auction room by \w{3}/.test(sp), '... and the day they close is on it: "' + sp + '"');
  // both dates in a manager's own calendar: from the calls page, the bar on top, and the page of a phone that hasn't signed in
  const open9 = Math.floor(Date.now() / 6e4) * 6e4 + 9 * 864e5, stampT = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, '');
  await cm.evaluate((x) => DP.AU.act({ type: 'cm.settings', patch: { startAt: x } }), open9); await until(d, () => DP.AU.v.settings.startAt > 0);
  await go(d, 'auction-calls', '#main .card [data-cal]'); await d.click('#main .card [data-cal]'); await d.waitForSelector('#modal-body a[href*="dates.ics"]');
  const goog = await d.$$eval('#modal-body a[href*="calendar.google.com"]', (L) => L.map((x) => decodeURIComponent(x.href))), file = await d.evaluate(() => fetch(document.querySelector('#modal-body a[href*="dates.ics"]').href).then((r) => r.text().then((t) => [r.headers.get('content-type'), t])));
  ok(goog.length === 2 && /contract calls close/.test(goog[0]) && goog[1].indexOf('dates=' + stampT(open9) + '/' + stampT(open9 + 36e5)) > 0 && /#\/auction-room/.test(goog[1]), 'add to calendar: the close of the calls and the opening, for Google Calendar');
  ok(/^text\/calendar/.test(file[0]) && file[1].split('BEGIN:VEVENT').length === 3 && file[1].indexOf('DTSTART:' + stampT(open9)) > 0 && await fits(d), '... and one file with both for the other calendars');
  await d.keyboard.press('Escape'); ok(await d.locator('.aur-bar [data-cal]').count() === 1, '... also in the bar on top of every auction page');
  const nobody = await mk('nobody', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await nobody.goto(URL0 + '/#/auction-setup'); await nobody.waitForSelector('#aur-lt');
  await nobody.click('#aur-si [data-cal]');
  ok(await until(nobody, () => document.querySelectorAll('#modal-body a[href*="calendar.google.com"]').length === 1) && await fits(nobody), '... and on the sign-in page, before anyone signs in: the opening');
  await nobody.context().close();
  await cm.evaluate(() => DP.AU.act({ type: 'cm.settings', patch: { callsBy: 0, startAt: 0 } }));
  ok(await until(d, () => !document.querySelector('[data-cal]')), 'with no date set there is nothing to add');
  const price = (c, y) => (c.opts.find((o) => o[0] === y) || [0, 0])[1], c1 = cnt(T1).find((c) => c.opts.some((o) => o[1] !== price(c, c.proj))), y1 = c1.opts.filter((o) => o[1] !== price(c1, c1.proj)).pop(), c2 = cnt(T2)[0];
  const m0 = await a.evaluate((t) => DP.AU.v.teams.find((x) => x.t === t).money, T1);
  await a.click(`.aur-call [data-call="${c1.id}"][data-y="${y1[0]}"]`);
  ok(await until(cm, (id) => DP.AU.v.calls.find((c) => c.id === id).pick > 0, c1.id), 'a call one team makes shows on the commissioner\'s page');
  await b.click(`.aur-call [data-call="${c2.id}"][data-y="0"]`);
  ok(await until(a, (id) => DP.AU.v.calls.find((c) => c.id === id).pick === 0 && !!DP.AU.pool[id], c2.id), 'a player let go is in the auction pool on every device');
  const m1 = await a.evaluate((t) => DP.AU.v.teams.find((x) => x.t === t).money, T1), was = price(c1, c1.proj);
  ok(m1 === m0 + was - y1[1] && m1 !== m0, `the team's cap space follows the call (${m0} -> ${m1})`);
  ok(/✍️/.test(await a.locator('#aur-cxr').innerText()) || await a.locator('#aur-cxr tbody tr').count() === 15, 'the league list shows the first 15, with the rest behind a button');
  await a.click(`.aur-call .linkbtn[data-call="${c1.id}"]`);
  ok(await until(cm, (id) => DP.AU.v.calls.find((c) => c.id === id).pick == null, c1.id), 'a call can be taken back');
  dialogs.length = 0; await a.click('[data-cx=rest]');
  ok(await until(a, (t) => DP.AU.v.calls.filter((c) => c.t === t).every((c) => c.pick != null), T1) && /the default call/.test(dialogs[0]), 'the default for the rest, after a list to confirm');

  // ---- from a shared sheet: the league's "Offseason Action" shape, years asked where the sheet can't say
  const L3 = cnt(T3), keep = L3.filter((c) => c.opts.length)[0], drop = L3.filter((c) => c !== keep)[0];
  const sheet = 'Player\tTeam\tDecision\n' + keep.n + '\tNHL\tResign\n' + drop.n + '\tNHL\tDrop\nNobody Atall\tNHL\tDrop\n';
  await cm.click('[data-cx=paste]'); await cm.fill('#aur-pxt', sheet); await cm.click('#aur-px button.primary');
  await cm.waitForSelector('#aur-pxok');
  ok(await cm.locator('[data-need]').count() === 1 && /Nobody Atall/.test(await cm.locator('#aur-pxr').innerText()), 'the paste asks how many years for "Resign", and names a player with no call');
  await cm.selectOption('[data-need]', String(keep.opts[0][0])); await cm.click('#aur-pxok');
  ok(await until(b, (x) => { const g = (id) => DP.AU.v.calls.find((c) => c.id === id); return g(x[0]).pick === x[2] && g(x[1]).pick === 0; }, [keep.id, drop.id, keep.opts[0][0]]), 'the pasted decisions reach every device');
  // a sheet whose own price columns are another formula's (the league sheet's 2027 tab was): said before anything is entered
  const L3p = L3.filter((c) => c !== keep && c !== drop && c.opts.length)[0];
  await cm.click('[data-cx=paste]'); await cm.fill('#aur-pxt', 'Player\tDecision\t' + L3p.opts[0][0] + '-Yr\n' + L3p.n + '\tResign ' + L3p.opts[0][0] + '\t' + (L3p.opts[0][1] / 100 + 0.5).toFixed(2)); await cm.click('#aur-px button.primary'); await cm.waitForSelector('#aur-pxok');
  ok(/The sheet's prices aren't this auction's for 1 player: .* is \$[\d.]+M on the sheet and \$[\d.]+M here/.test((await cm.locator('#aur-pxr').innerText()).replace(/\s+/g, ' ')), 'a sheet with other prices for the same contract: the paste says so'); await cm.click('#modal-close');
  // as Google Sheets really copies it: a blank first row and column, quotes round cells with a line break in them, other
  // headings, "Last, First", no accents
  const L3b = L3.filter((c) => c !== keep && c !== drop && c.opts.length && / /.test(c.n)).slice(0, 2), noAcc = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const lf = noAcc(L3b[1].n).replace(/^(\S+) (.*)$/, '$2, $1');
  await cm.click('[data-cx=paste]');
  await cm.fill('#aur-pxt', '\t\t\t\t\n\t"Player\nName"\tNotes\tDecision:\t# of years\t\n\t\t\t\t\n\t' + noAcc(L3b[0].n) + '\t"asked twice\nsaid ""yes"""\t"Resign\n"\t' + L3b[0].opts[0][0] + ' yrs\t\n\t' + lf + '\t\tDrop\t\t\n\t\t\t\t\n');
  await cm.click('#aur-px button.primary'); await cm.waitForSelector('#aur-pxok');
  const px = await cm.locator('#aur-pxr').innerText();
  ok(await cm.locator('[data-need]').count() === 0 && await cm.locator('#aur-pxr tbody tr').count() === 2 && !/No contract call here/.test(px) && px.indexOf(lf) > 0, 'a paste with line breaks in cells, blank rows and columns, other headings and "' + lf + '" is read whole');
  await cm.click('#aur-pxok');
  ok(await until(b, (x) => { const g = (id) => DP.AU.v.calls.find((c) => c.id === id); return g(x[0]).pick === x[2] && g(x[1]).pick === 0; }, [L3b[0].id, L3b[1].id, L3b[0].opts[0][0]]), '... and entered');
  await cm.click('[data-cx=copy]');
  const clip = await cm.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  ok(clip.split('\n').length === st.calls.length + 2 && clip.indexOf(keep.n) > 0, 'copied back out for the sheet: a row for every call');
  // the commissioner enters one for a team, and closes the calls: the team's buttons go off
  const c3 = cnt(T2)[1];
  await cm.click('#aur-cxr [data-cx=more]').catch(() => {});
  // a team whose name ends in s ("Milwaukee Musketeers's call")
  const cs = await cm.evaluate(() => { const v = DP.AU.v, x = v.calls.map((c) => ({ id: c.id, n: c.n, name: v.teams.find((t) => t.t === c.t).name })).filter((c) => /s$/.test(c.name) && document.querySelector('[data-centry="' + c.id + '"]'))[0]; if (x) document.querySelector('[data-centry="' + x.id + '"]').click(); return x || null; });
  await cm.waitForSelector('#aur-cey'); const ch = await cm.locator('#modal-body h2').first().innerText(); ok(!!cs && ch === cs.n + ': ' + cs.name + '\' call', 'a team name that ends in s: "' + ch + '"'); await cm.keyboard.press('Escape'); await cm.waitForFunction(() => !document.querySelector('#modal-bg').classList.contains('open'));
  await cm.click(`[data-centry="${c3.id}"]`); await cm.selectOption('#aur-cey', String(c3.opts[0][0])); await cm.click('#aur-ceok');
  ok(await until(b, (id) => { const c = DP.AU.v.calls.find((x) => x.id === id); return c.pick > 0 && c.by === 'c'; }, c3.id), 'the commissioner enters a call for a team');
  await cm.click('[data-cx=close]');
  ok(await until(b, () => [].every.call(document.querySelectorAll('.aur-opts button'), (x) => x.disabled)), 'calls closed: the phone\'s buttons are off at once');
  await cm.click('[data-cx=open]');
  ok(await until(b, () => [].some.call(document.querySelectorAll('.aur-opts button'), (x) => !x.disabled)), '... and on again when they\'re reopened');

  // ---- the clocks: changed on one device, followed on the others, a half-filled form included
  const cm2 = await mk('cm2', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await cm2.goto(URL0 + '/#/auction-setup'); await cm2.waitForSelector('#aur-lt');
  await cm2.selectOption('#aur-lt', '*commish*'); await cm2.fill('#aur-lp', 'commish-pass-1'); await cm2.click('#aur-lf2 button');
  await cm2.waitForFunction(() => DP.AU.live === 'live');
  // "N contract calls not made yet: See them" goes to the league's list, not to the commissioner's own calls above it
  await go(cm, 'auction-admin', '.aur-pre a[href*="auction-calls"]'); await cm.click('.aur-pre a[href*="auction-calls"]');
  ok(await until(cm, () => { const x = document.querySelector('#aur-cxl .card'), t = x && x.getBoundingClientRect().top; return x && t > -20 && t < innerHeight / 2 && document.querySelector('#aur-cfs').value === 'todo'; }), '"See them" opens the calls not made yet, at the league\'s list');
  await go(cm, 'auction-admin', '#aur-setd'); await cm.click('#aur-setd > summary'); await go(cm2, 'auction-admin', '[data-cm=clocks]'); await go(a, 'auction-room', '#aur-nom'); await go(b, 'auction-rules', '#main .card');
  await cm.fill('#aur-set [name=minBid]', '1.2');   // typed, not saved, on the computer
  await cm2.click('[data-cm=clocks]'); await cm2.waitForSelector('#aur-ckf');
  await cm2.fill('#aur-ckf [name=openH]', '6'); await cm2.selectOption('#aur-ckf [name=openHU]', 'h');
  await cm2.selectOption('#aur-ckf [name=extMode]', 'add'); await cm2.fill('#aur-ckf [name=extH]', '20'); await cm2.selectOption('#aur-ckf [name=extHU]', 'm');
  const lim = () => cm2.evaluate(() => { const e = document.querySelector('#aur-ckf').elements; return [e.extMax.value + e.extMaxU.value, document.querySelector('#aur-ckf .aur-exn').textContent, document.querySelector('#aur-ckf .aur-exn').className.split(' ').pop()]; });
  const l1 = await lim(); ok(l1[0] === '12h' && /never holds more than 12 h/.test(l1[1]) && l1[2] === 'muted', 'bids that add time come with a limit, twice a new lot\'s clock: ' + l1.join(' | '));
  await cm2.fill('#aur-ckf [name=extMax]', ''); const l2 = await lim(); ok(/With no limit, a bidding war .* ten new high bids in a row add 3 h 20 min/.test(l2[1]) && l2[2] === 'warn', '... emptied on purpose, the form says what that means');
  await cm2.fill('#aur-ckf [name=extH]', '30'); ok((await lim())[0] === 'h' && /add 5 h/.test((await lim())[1]), '... and it isn\'t filled in again'); await cm2.fill('#aur-ckf [name=extH]', '20');
  ok(await cm2.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), '... on a phone\'s width');
  await cm2.click('#aur-ckok');
  ok(await until(a, () => { const s = DP.AU.v.settings; return s.openSecs === 21600 && s.extSecs === 1200 && s.extMode === 'add'; }), 'the commissioner\'s phone sets 6 hours a player and 20 minutes added per bid: a manager\'s room has it');
  ok(await until(b, () => /adds 20 min/.test(document.querySelector('#main').textContent)), '... the rules page on another phone says so');
  const f = await cm.evaluate(() => { const e = document.querySelector('#aur-set').elements; return [e.openH.value, e.openHU.value, e.extMode.value, e.extH.value, e.extHU.value, e.minBid.value]; });
  ok(f.join() === '6,h,add,20,m,1.2', 'the settings form open on the computer follows, and keeps what was typed there (' + f.join(' ') + ')');
  dialogs.length = 0; await cm.click('#aur-set button.btn.primary');
  ok(await until(a, () => DP.AU.v.settings.minBid === 120 && DP.AU.v.settings.openSecs === 21600), 'saving that form changes only what was typed in it');
  await cm.evaluate(() => DP.AU.act({ type: 'cm.settings', patch: { minBid: 100, nomPerTeam: 1, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } } }));

  // who has signed in, and the message for the rest
  const inN = await cm.evaluate(() => DP.AU.v.teams.length), wText = () => cm.evaluate(() => document.querySelector('.aur-pre').innerText);
  ok(await cm.waitForFunction(() => /[1-9]\d* of \d+ teams have signed in\. Not yet: /.test(document.querySelector('.aur-pre').innerText), null, { timeout: 14000 }).then(() => true, () => false), 'the checks before the start say who has signed in: "' + (/.*teams have signed in/.exec(await wText()) || [''])[0] + '"');
  // the room in the site's menu for all: a setting in config/league.json, not one of the auction's own
  ok(/isn't in everybody's menu yet/.test(await wText()) === await cm.evaluate(() => DP.meta.auctionRoom !== 'menu') && await cm.evaluate(() => { const was = DP.meta.auctionRoom; DP.meta.auctionRoom = 'menu'; const all = DP.AU.beforeHtml(); DP.meta.auctionRoom = 'link'; const few = DP.AU.beforeHtml(); DP.meta.auctionRoom = was; return /The room is in everybody's menu/.test(all) && /isn't in everybody's menu yet/.test(few); }), 'they say whether the room is in everybody\'s menu on the site');
  await cm.click('#aur-cs [data-cm=startat]'); await cm.fill('#aur-sat', await cm.evaluate((x) => DP.AU.dtl(x), open9)); await cm.click('#aur-sak');
  ok(await until(cm, (x) => DP.AU.v.settings.startAt === x && /Opens on its own/.test(document.querySelector('#aur-cs').innerText) && !document.querySelector('#aur-sa').offsetParent, open9), '"Set a start time", beside the Start button, sets when it opens');
  // (it only copies: the same mark as the button that sends the commissioner's reminder from the server had that one going off with it, and its "This auction
  // has no reminders" was all the commissioner read)
  let sentRem = 0; const onRem = (r) => { if (/\/api\/remind$/.test(r.url())) sentRem++; }; cm.on('request', onRem);
  await cm.click('[data-remindcopy]'); await cm.waitForTimeout(400); cm.off('request', onRem);
  const saidRem = await cm.evaluate(() => (document.querySelector('#toast') || {}).textContent || ''); ok(!sentRem && /^Copied: paste it in the group chat/.test(saidRem), '"Copy a reminder for the group" copies, says so and sends nothing: ' + saidRem);
  const rem = await cm.evaluate(() => navigator.clipboard.readText()), notIn = (/Not signed in yet: (.*)/.exec(rem) || ['', ''])[1].split(', ');
  ok(/ opens \w{3}, \w{3} \d+, .+\s\w+\.\n/.test(rem) && rem.indexOf('#/auction-setup?server=') > 0 && notIn.length > 0 && notIn.length < inN && notIn.indexOf(await cm.evaluate((t) => DP.AU.h.tname(t), T1)) < 0 && /Contract calls still to make: .+ \(\d+\)/.test(rem), 'a message for the group: when it opens, where to sign in, who hasn\'t, and the calls still to make');
  await cm.click('#aur-cs [data-cm=startat]'); await cm.click('#aur-sax'); ok(await until(cm, () => DP.AU.v.settings.startAt === 0 && /Opens when you start it/.test(document.querySelector('#aur-cs').innerText)), '... and takes it back');

  // no limit: the warning is on the Commissioner page and in the checklist before the start, and only a warning
  ok(await until(cm, () => /With no limit/.test(document.querySelector('.aur-ckl').innerText) && /with no limit/.test(document.querySelector('.aur-pre').innerText)) && await cm.evaluate(() => DP.AU.v.settings.extMax) === 0, 'saved with no limit: the Commissioner page and the checklist warn about it');
  await cm.click('.aur-pre [data-cm=clocks]'); await cm.fill('#aur-ckf [name=extMax]', '12'); await cm.click('#aur-ckok');
  ok(await until(cm, () => DP.AU.v.settings.extMax === 43200 && !/no limit/.test(document.querySelector('.aur-pre').innerText)), '... until a limit is set');
  await cm.evaluate(() => { const s = document.querySelector('#aur-set'); s.elements.extMode.value = 'least'; s.elements.extMode.dispatchEvent(new Event('change', { bubbles: true })); }); await cm.click('[data-reload]');

  // ---- HQ's changes: a budget the commissioner set by hand stays
  await cm.click('[data-cm=sync]'); await cm.waitForSelector('#aur-syk');
  const says = await cm.locator('#aur-sy').innerText();
  ok(/Nothing differs/.test(says), 'right after setup, HQ and the auction match: ' + says.split('\n').filter(Boolean)[1].slice(0, 60));
  await cm.click('#aur-syk'); await cm.waitForSelector('#aur-syk', { state: 'hidden' });
  ok(await cm.evaluate((id) => DP.AU.v.calls.find((c) => c.id === id).pick === 0, c2.id), 'bringing them in anyway keeps the calls already made');
  // a budget set by hand, then HQ's own number for that team moves (a salary traded away) and its cap number with it: every
  // budget before and after is shown first, and comes out as shown
  const hb = await cm.evaluate(async () => { const v = DP.AU.v, t = v.teams[3], u = v.teams[4], b = t.budget - 300; await DP.AU.act({ type: 'cm.team', team: t.t, budget: b });
    const real = DP.AU.hqSetup; DP.AU.hqSetup = (o) => { const x = real(o); x.teams.find((y) => y.t === t.t).cap.com[0] -= 250; x.teams.find((y) => y.t === u.t).spots -= 1; x.settings.caps[0] += 150; return x; }; return { t: t.t, u: u.t, b, ub: u.budget, us: u.spots, n: v.teams.length }; });
  await cm.click('[data-cm=sync]'); await cm.waitForSelector('#aur-syt');
  const syt = () => cm.evaluate(() => [...document.querySelectorAll('#aur-syt tbody tr')].map((r) => [r.dataset.t].concat([...r.cells].slice(1).map((c) => c.textContent.trim()))));
  const M = (x) => '$' + (x / 100).toFixed(x % 10 ? 2 : 1) + 'M', s1 = await syt();
  ok(JSON.stringify(s1) === JSON.stringify([[hb.t, M(hb.b), M(hb.b + 250), s1[0][3]], [hb.u, M(hb.ub), 'same', hb.us + ' → ' + (hb.us - 1)]]) && /Set by hand, and it moves/.test(await cm.locator('#aur-syt').innerText()), 'bringing in HQ\'s changes shows every budget and open spot it moves, a hand-set one named ' + JSON.stringify(s1));
  await cm.check('#aur-syc'); const s2 = await syt();
  ok(s2.length === hb.n && s2.find((r) => r[0] === hb.t)[2] === M(hb.b + 400), '... and with HQ\'s new cap ticked, every team\'s');
  await cm.setViewportSize({ width: 390, height: 844 }); const syw = await cm.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]); await cm.setViewportSize({ width: 1280, height: 900 }); ok(syw[0] <= syw[1] + 1, '... and it fits a phone ' + syw);
  await cm.click('#aur-syk'); await cm.waitForSelector('#aur-syk', { state: 'hidden' });
  const s3 = await cm.evaluate((x) => { const g = (t) => DP.AU.v.teams.find((y) => y.t === t); return [g(x.t).budget, g(x.u).budget, g(x.u).spots]; }, hb);
  ok(s3.join() === [hb.b + 400, hb.ub + 150, hb.us - 1].join(), '... and they come out as shown ' + s3);
  await cm.evaluate(async (x) => { const v = DP.AU.v; await DP.AU.act({ type: 'cm.settings', patch: { caps: v.settings.caps.map((c, i) => (i ? c : c - 150)) } }); await DP.AU.act({ type: 'cm.team', team: x.t, budget: x.b + 300 }); await DP.AU.act({ type: 'cm.team', team: x.u, spots: x.us }); }, hb);

  // ---- the queue: private, and it works with the page closed
  await a.waitForSelector('#aur-nom [data-q]');
  const q = await a.$$eval('#aur-nom [data-q]', (x) => x.slice(0, 2).map((y) => y.dataset.q));
  await a.click(`#aur-nom [data-q="${q[0]}"]`); await a.click('[data-qm=now]');
  await until(a, () => (DP.AU.queue().items || []).length === 1);
  await a.click(`#aur-nom [data-q="${q[1]}"]`);
  ok(await until(a, () => DP.AU.v.my.nq && DP.AU.v.my.nq.items.length === 2), 'two players queued before the auction opens');
  const other = await b.evaluate((id) => JSON.stringify(DP.AU.v).indexOf('"nq"') < 0 && !JSON.stringify(DP.AU.log).includes('queue'), q[0]);
  ok(other, 'nobody else\'s device is told');
  await a.close();
  dialogs.length = 0;
  const left = await cm.evaluate(() => DP.AU.v.calls.filter((c) => c.pick == null).length);
  await cm.click('[data-cm=start]');
  ok(await until(b, () => DP.AU.v.status === 'live') && dialogs.some((d) => new RegExp(left + ' contract call').test(d)), 'the start says ' + left + ' calls aren\'t made, then opens');
  ok(await until(cm, () => !document.querySelector('#famtabs a[href="#/auction-calls"]')) && !(await inMenu(cm)) && await b.evaluate(() => !DP.inSeason('auction-calls')), '... and leave it as the auction opens, on a page that was open too');
  ok(await cm.evaluate(() => DP.AU.v.calls.every((c) => c.pick != null && (c.by !== 'd' || c.pick === c.proj))), 'the ones nobody made go by the default');
  ok(await until(b, (x) => DP.AU.v.lots.some((l) => l.pid === x[0] && l.nomBy === x[1]) && !DP.AU.v.lots.some((l) => l.pid === x[2]), [q[0], T1, q[1]]), 'the first queued player went up with that manager\'s page closed; the second waits for a nomination');

  // ---- a bid adds 20 minutes on every device; the market and the kept contracts
  const e0 = await b.evaluate((p) => DP.AU.v.lots.find((l) => l.pid === p).ends, q[0]);
  const rb = await b.evaluate((p) => DP.AU.act({ type: 'bid', lot: DP.AU.v.lots.find((l) => l.pid === p).id, amt: 150 }), q[0]);
  ok(rb.ok && await until(cm, (x) => DP.AU.v.lots.find((l) => l.pid === x[0]).ends === x[1] + 12e5, [q[0], e0]), 'a new high bid adds 20 minutes to the clock, on every device');
  await go(b, 'auction-market', '#aur-mk .stats');
  ok(await fits(b) && await b.locator('#aur-mk table').count() === 3, 'the market page fits a phone');
  // ---- his card from the room, with a bid on it; the board through a view-only link
  const a2 = await login(T1); await go(a2, 'auction-room', '.aur-lot button[data-bidm]');
  await require('./room_kit').open(a2, q[0]); await a2.click('.aur-bidm .plink'); await a2.waitForSelector('.aur-pcard [data-cbid]');
  ok(/Up for bids/.test(await a2.locator('.aur-pcard').innerText()) && await a2.locator('#modal-body h2').count() > 0, 'a name in the room opens the larger view, and from there his card: where he stands here, then his seasons');
  // (the league's line has points by defensemen there: a forward's card said "P 0" beside his goals and assists)
  const pts = await a2.evaluate(() => DP.E.P.filter((x) => !x.G && x.ytd && x.ytd[0] && x.ytd[2] + x.ytd[3] > 9 && DP.AU.pool[x.id]).map((x) => { const d = document.createElement('div'); d.innerHTML = DP.AU.playerHtml(x); const v = (k) => { const y = [...d.querySelector('.qv-s').children].find((z) => z.querySelector('dt').textContent === k); return y ? +y.querySelector('dd').textContent.replace(/\D/g, '') : NaN; }; return [x.n, x.pos, v('P'), v('G') + v('A')]; }));
  ok(pts.length > 20 && pts.some((x) => x[1] !== 'D') && pts.every((x) => x[2] === x[3]), 'the points on a card are goals and assists, a forward\'s too (' + pts.length + ' players): ' + JSON.stringify(pts.find((x) => x[2] !== x[3]) || pts[0]));
  await a2.click('.aur-pcard [data-cbid]');
  ok(await until(a2, () => /you lead/.test((document.querySelector('.aur-pcard') || {}).textContent || '')), 'a bid from the card counts, and the card follows it');
  await a2.evaluate(() => DP.ui.closeModal());
  await go(cm, 'auction-admin', '[data-srv=watch]'); await cm.click('[data-srv=watch]'); await cm.click('[data-srv=watchnew]'); await cm.waitForSelector('#aur-wl input');
  const link = await cm.inputValue('#aur-wl input'), [tv, wp] = await Promise.all([mk('tv', { viewport: { width: 1920, height: 1080 } }), mk('watch phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })]);
  await Promise.all([tv.goto(link), wp.goto(link)]); await Promise.all([tv.waitForSelector('.bd-lot'), wp.waitForSelector('.bd-lot')]);
  ok(await tv.locator('.bd-lot').count() === await cm.evaluate(() => DP.AU.v.lots.length) && await tv.locator('.bd-side tbody tr').count() === 14 && await fits(tv) && await fits(wp), 'the view-only link opens the board, on a TV and on a phone');
  ok(await tv.evaluate(() => !/watch=/.test(location.href)), 'the link\'s key leaves the address bar');
  const bdA = await tv.locator('.bd-lot .bd-a').first().innerText(); await b.evaluate((p) => { const L = DP.AU.v.lots.find((l) => l.pid === p); return DP.AU.act({ type: 'bid', lot: L.id, amt: L.bid + 100 }); }, q[0]);
  ok(await until(tv, (x) => document.querySelector('.bd-lot .bd-a').innerText !== x, bdA), 'a bid shows on the board by itself');
  await go(wp, 'auction-room', '.aur-lot');
  ok(await wp.locator('.aur-lot [data-bid], .aur-lot button.primary').count() === 0 && /view-only/.test(await wp.locator('#aur-bar').innerText()), 'a watcher\'s room has no bid buttons, and says it\'s view only');
  await cm.evaluate((p) => DP.AU.act({ type: 'cm.close', lot: DP.AU.v.lots.find((l) => l.pid === p).id }), q[0]).catch(() => {});
  await go(cm, 'auction-results', '[data-cpk]');
  const kept = await cm.evaluate(() => DP.AU.v.calls.filter((c) => c.pick > 0).length);
  const rt = (await cm.locator('#main').innerText()).replace(/\s+/g, ' ');
  ok(kept > 0 && rt.indexOf('Kept before the auction (' + kept + ')') >= 0, kept + ' contracts kept before the auction are on the results page');
  await cm.click('[data-cpk]');
  const kc = await cm.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  ok(kc.trim().split('\n').length === kept, 'and copy out as contract sheet rows');
  // ---- HQ on a season that hasn't started (the summer's move made too early): no setup, no sync
  const early = await mk('early'); await early.clock.setSystemTime(new Date('2026-08-10T15:00:00Z'));
  await early.goto(URL0 + '/#/auction-setup?setup=1'); await early.waitForSelector('#aur-sf');
  const wrong = await early.locator('#aur-new .callout.bad').innerText();
  await early.fill('#aur-skey', 'k'); await early.click('#aur-sf button.btn.primary');
  ok(/wrong season/i.test(wrong) && await until(early, () => /Not yet/.test(document.querySelector('#modal-body').innerText)), 'with HQ already on the new season, the setup says so and won\'t build the auction a year late');
  await cm.evaluate(() => { DP.AU.v.settings.firstSeason = '2031-32'; DP.AU.syncModal(); });
  ok(await until(cm, () => /Not the same season/.test((document.querySelector('#aur-sy') || {}).innerText || '')) && await cm.locator('#aur-syk').count() === 0, 'HQ\'s changes from another season can\'t be brought in');
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 5).join(' | ') : ''));
  await browser.close(); srv.kill();
  await new Promise((r) => srv.once('exit', r));
  const vf = require('child_process').spawnSync('node', [path.join(REPO, 'tools/auction-server/server.js'), '--dir', DIR, '--verify'], { encoding: 'utf8' });
  ok(vf.status === 0, 'replaying the records rebuilds the same auction');
  fs.rmSync(SP, { recursive: true, force: true });
  console.log((fail ? '❌' : '✅') + ' auction planning in the browser: ' + pass + ' checks passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); if (proc) proc.kill(); process.exit(1); });
