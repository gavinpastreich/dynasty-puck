// node tools/test/auction_rules_browser_check.js   (needs Playwright; PORT=8817 by default; screenshots go to a temp folder)
// bid rules set before the start, the cap going in, results and exports: against a real auction server serving the site
const onAsk = require('./ask_kit');
const R = require('./room_kit');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '../..'), SP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dp-auction-rules-'));
const DIR = path.join(SP, 'data'); fs.mkdirSync(DIR);
const PORT = +process.env.PORT || 8817, URL0 = 'http://localhost:' + PORT;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
(async () => {
  const srv = spawn('node', [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '300'], { stdio: ['ignore', 'pipe', 'pipe'] }); process.on('exit', () => srv.kill());
  let out = ''; srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 300 && !/SETUP KEY: (\S+)/.test(out); i++) await new Promise((r) => setTimeout(r, 100));
  if (!/SETUP KEY: /.test(out)) throw new Error('the auction server did not start: ' + (out.slice(-500) || 'it said nothing in 30 seconds'));
  const key = /SETUP KEY: (\S+)/.exec(out)[1];
  const browser = await chromium.launch();
  const errs = [], dialogs = [];
  const mk = async (name, vp) => {
    const ctx = await browser.newContext({ viewport: vp || { width: 1280, height: 900 }, acceptDownloads: true });
    const pg = await ctx.newPage();
    // a refused move (a rule said no) comes back 409: expected here, the test makes some on purpose
    pg.on('console', (m) => { if (m.type() === 'error' && !/live-data/.test(m.location().url) && !/status of 409/.test(m.text())) errs.push(name + ': ' + m.text()); });
    pg.on('pageerror', (e) => errs.push(name + ' pageerror: ' + e.message));
    onAsk(pg, (d) => { dialogs.push(d.message()); if (pg._hold) return; d.accept(d.type() === 'prompt' ? (d.defaultValue() || 'x') : undefined); });
    return pg;
  };
  const cm = await mk('cm');
  await cm.goto(URL0 + '/#/auction-setup?setup=1');
  await cm.waitForSelector('#aur-sf');
  await cm.waitForFunction(() => document.querySelector('#aur-surl').value);
  const hq = await cm.evaluate(() => { const s = DP.AU.hqSetup(); return { caps: s.settings.caps, teams: s.teams.map((x) => [x.t, x.budget, x.cap.com[0], x.cap.adj[0]]), roo: DP.E.leagueSpace(1).byTeam }; });
  console.log('HQ caps', hq.caps.join(' '), 'first team', hq.teams[0]);
  ok(hq.teams.every((x) => x[1] === hq.caps[0] + x[3] - x[2]), 'every setup budget = cap + traded cap - on the books');
  const ls = hq.roo, t0 = hq.teams.find((x) => x[0] === 'ROO') || hq.teams[0];
  if (ls && ls[t0[0]] != null) ok(Math.abs(t0[1] / 100 - (ls[t0[0]])) < 0.02, t0[0] + ' budget ' + t0[1] / 100 + ' matches HQ next-season space ' + JSON.stringify(ls[t0[0]]).slice(0, 80));
  // the bid rules, set in the setup form before the auction exists
  await cm.click('#aur-srules > summary');
  // settings that don't go together are said under the rules as they are picked, and go away again
  const caut = () => cm.$$eval('#aur-sf .aur-caut p', (x) => x.map((y) => y.textContent).join(' ')), kind = (x) => cm.selectOption('#aur-sf [name=nomMode]', x), c0 = await caut();
  await kind('turns'); const c1 = await caut(); await cm.fill('#aur-sf [name=maxLots]', '1'); const c2 = await caut(); await cm.fill('#aur-sf [name=maxLots]', '0'); await kind('tokens');
  ok(c0 === '' && /no time limit/.test(c1) && /One player at a time with a clock of 24 h/.test(c2) && (await caut()) === '', 'setup: warns about turns with no limit and one player at a time on a day-long clock');
  // what another choice switches off is put away: the caps without cap space, the discount's floor without a discount, the calls' time and the calls
  const seen = () => cm.evaluate(() => [['cap0'], ['futureCap'], ['minSalary'], ['callsBy'], ['callsDef']].map(([n]) => +!!document.querySelector('#aur-sf [name=' + n + ']').offsetParent).join('') + (document.querySelector('#aur-sf .aur-capn').offsetParent ? ' budget' : ''));
  const s0 = await seen(); await cm.uncheck('#aur-sf [name=capsOn]'); await cm.fill('#aur-sf [name=htdPct]', '0'); await cm.selectOption('#aur-sf [name=callsWho]', 'cm'); const s1 = await seen(); await cm.uncheck('#aur-scalls'); const s2 = await seen();
  await cm.check('#aur-scalls'); await cm.selectOption('#aur-sf [name=callsWho]', 'teams'); await cm.fill('#aur-sf [name=htdPct]', '10'); await cm.check('#aur-sf [name=capsOn]'); ok([s0, s1, s2, await seen()].join(' | ') === '11111 budget | 00001 | 00000 | 11111 budget', 'setup: boxes another choice switches off are put away, and come back: ' + [s0, s1, s2].join(' | '));
  await cm.fill('#aur-sf [name=unit]', '0.1');
  await cm.fill('#aur-sf [name=maxBid]', '30');
  await cm.click('#aur-sf [data-rows=tiers]');
  const tr = '#aur-sf [data-rowsof=tiers] tbody tr:last-child input';
  await cm.locator(tr).nth(0).fill('5');
  await cm.locator(tr).nth(1).fill('0.5');
  const b0 = await cm.$eval('#aur-sf [data-sb]', (i) => i.value);
  await cm.fill('#aur-sf [name=cap0]', String(hq.caps[0] / 100 + 6.5));
  await cm.$eval('#aur-sf [name=cap0]', (i) => i.dispatchEvent(new Event('change', { bubbles: true })));
  const b1 = await cm.$eval('#aur-sf [data-sb]', (i) => i.value);
  ok(Math.abs(+b1 - +b0 - 6.5) < 0.001, `a higher first-season cap moves the budgets with it (${b0} -> ${b1})`);
  await cm.selectOption('#aur-sf [name=futureCap]', 'block');
  await cm.check('#aur-sf [name=lockRules]');
  // the last players at a set time, next to the start time: read back in words, checked, and in the folded rules' line
  const box = (ms) => cm.evaluate((x) => DP.AU.dtl(x), ms), lat = (sel) => cm.$eval('#aur-sf ' + sel, (e) => (e.offsetParent ? e.textContent : '')), hr = (n) => Math.ceil(Date.now() / 36e5 + n) * 36e5, T1 = hr(48), T2 = T1 + 3 * 36e5;
  ok((await lat('.aur-lastn')) === '' && !(await cm.isVisible('#aur-sf [name=lastEnd]')) && !/last players/.test(await lat('.aur-rsum')), 'setup: no time for the last players unless one is picked');
  await cm.fill('#aur-sf [name=startAt]', await box(T1)); await cm.fill('#aur-sf [name=lastAt]', await box(T1 - 36e5));
  ok(/isn't open by then: it opens \w{3}, \w{3} \d+/.test(await lat('.aur-lastn')) && /isn't open by then/.test(await caut()), 'setup: before the start time says so, under the box and above the button');
  await cm.fill('#aur-skey', 'k'); await cm.click('#aur-sf button.btn.primary'); await cm.waitForTimeout(300); ok(await cm.evaluate(() => !DP.AU.pw && !!document.querySelector('#aur-sf')), '... and isn\'t sent');
  await cm.fill('#aur-sf [name=lastAt]', await box(T2)); await cm.selectOption('#aur-sf [name=lastEnd]', '0'); const lw = await cm.evaluate((t) => DP.AU.h.when(t), T2), ow = await cm.evaluate((t) => DP.AU.h.when(t), T1);
  ok((await lat('.aur-lastn')).startsWith(lw + ', in 2d') && (await caut()) === '' && (await lat('.aur-rsum')).startsWith('opens ' + ow + ' · last players ' + lw + ' · bids from'), 'setup: a good one is read back, and both times lead the folded line: ' + (await lat('.aur-rsum')).slice(0, 90));
  await cm.setViewportSize({ width: 390, height: 844 }); await cm.locator('#aur-sf [name=lastAt]').scrollIntoViewIfNeeded(); await cm.waitForTimeout(150); ok(await cm.evaluate(() => { const r = [...document.querySelectorAll('#aur-sf [name=lastAt], #aur-sf [name=lastEnd], #aur-sf [name=startAt]')].map((x) => x.getBoundingClientRect()); return r.every((x) => x.left >= 0 && x.right <= document.documentElement.clientWidth) && document.documentElement.scrollWidth <= document.documentElement.clientWidth; }), 'setup: both fit a phone'); await cm.screenshot({ path: path.join(SP, 'aur-setup-last-phone.png') }); await cm.setViewportSize({ width: 1280, height: 900 });
  await cm.screenshot({ path: path.join(SP, 'aur-setup-rules.png'), fullPage: true });
  // another page and back (a tester lost a changed bid time that way): everything typed is still there, the setup key is not kept
  await cm.fill('#aur-skey', 'not-to-be-kept'); await cm.selectOption('#aur-sf [name=extHU]', 'h'); await cm.fill('#aur-sf [name=extH]', '6'); await cm.uncheck('#aur-scalls');
  const formNow = () => cm.evaluate(() => { const f = document.querySelector('#aur-sf'), v = (n) => f.elements[n].value; return { last: v('startAt') + ' ' + v('lastAt') + ' ' + v('lastEnd'), ext: v('extH') + v('extHU'), unit: v('unit'), max: v('maxBid'), cap: v('cap0'), b: f.querySelector('[data-sb]').value, fc: v('futureCap'), lock: f.elements.lockRules.checked, calls: f.querySelector('#aur-scalls').checked, tiers: [...f.querySelectorAll('[data-rowsof=tiers] tbody tr')].map((r) => [...r.querySelectorAll('input')].map((i) => i.value).join('/')).join() }; });
  const was = await formNow(); await cm.waitForTimeout(100);
  await cm.evaluate(() => { location.hash = '#/standings'; }); await cm.waitForFunction(() => !document.querySelector('#aur-sf'));
  await cm.reload(); await cm.evaluate(() => { location.hash = '#/auction-setup?setup=1'; }); await cm.waitForSelector('#aur-sf'); await cm.waitForFunction(() => document.querySelector('#aur-surl').value);
  const back = await formNow();
  ok(was.ext === '6h' && JSON.stringify(was) === JSON.stringify(back), 'setup: what was typed is still there after another page and a reload: ' + JSON.stringify(back));
  ok(await cm.evaluate(() => /Your changes from before are still here[^]*the setup key are never kept: open the server's link again/.test(document.querySelector('.aur-kept').innerText) && !document.querySelector('.aur-kept').hidden && !document.querySelector('#aur-skey').value && !/not-to-be-kept/.test(JSON.stringify(Object.assign({}, localStorage)))), 'setup: says so, and the setup key isn\'t kept on the device');
  // the server's link fills the key in: the form says beforehand that a reload loses it, and not that it's gone
  await cm.evaluate(() => { location.hash = '#/standings'; }); await cm.waitForFunction(() => !document.querySelector('#aur-sf'));
  await cm.evaluate((u) => { location.hash = '#/auction-setup?setup=1&server=' + encodeURIComponent(u) + '&key=from-the-link'; }, URL0); await cm.waitForSelector('#aur-sf');
  const lk = await cm.evaluate(() => [document.querySelector('#aur-skey').value, document.querySelector('#aur-ssrv > summary').innerText, document.querySelector('.aur-kept').innerText, location.href]);
  ok(lk[0] === 'from-the-link' && /isn't kept on this device: after a reload, open the server's link again/.test(lk[1]) && !/setup key/.test(lk[2]) && !/from-the-link/.test(lk[3]), 'setup: a key from the link is filled in, and the form says it isn\'t kept: ' + lk[1].slice(0, 120));
  await cm.click('#aur-srules > summary');
  await cm.selectOption('#aur-sf [name=extHU]', 'h'); await cm.fill('#aur-sf [name=extH]', '12'); await cm.check('#aur-scalls');
  // "Try it as a manager": a practice room with these rules, and the form as it was afterwards
  await cm.click('[data-si=formtry]'); await cm.waitForFunction(() => DP.AU.conn && DP.AU.conn.mode === 'practice' && DP.AU.state());
  const tr1 = await cm.evaluate(() => { const S = DP.AU.state().settings; return [S.unit, S.maxBid, JSON.stringify(S.stepTiers), S.futureCap, S.openSecs, S.sleep.on, S.caps[0]]; });
  ok(await cm.evaluate(() => !DP.AU.state().lastAt), 'setup: the practice room leaves the two times out');
  ok(JSON.stringify(tr1) === JSON.stringify([10, 3000, '[[500,50]]', 'block', 120, false, hq.caps[0] + 650]), 'setup: a practice room with the rules on the form and short clocks: ' + JSON.stringify(tr1));
  await cm.evaluate(() => { location.hash = '#/auction-setup?setup=1'; }); await cm.waitForSelector('#aur-sf'); await cm.waitForFunction(() => document.querySelector('#aur-surl').value);
  ok(JSON.stringify(await formNow()) === JSON.stringify(Object.assign({}, was, { ext: '12h', calls: true })), 'setup: and the form is still as it was after trying it');
  await cm.evaluate(() => { document.querySelector('#aur-ssrv').open = true; });   // (the link had filled the server in, so its part is folded)
  await cm.fill('#aur-skey', key);
  await cm.fill('#aur-scp', 'commish-pass-1');
  await cm.click('#aur-sf button.btn.primary');
  await cm.waitForSelector('.aur-pw');
  ok(await cm.evaluate(() => localStorage.getItem('dp_aur_form') === null), 'setup: the kept form is gone once the auction is made');
  const pws = await cm.$$eval('.modal-body tr, #modal-body tr', (rs) => rs.map((r) => [r.cells[0].textContent.trim(), r.cells[1].textContent.trim()]));
  await cm.click('text=Done');
  const st = await cm.evaluate(() => { const S = DP.AU.state(); return { set: S.settings, b: S.teams.map((x) => [x.t, x.budget]) }; });
  ok(st.set.unit === 10 && st.set.maxBid === 3000 && JSON.stringify(st.set.stepTiers) === '[[500,50]]', 'the server has the bid rules: units of $0.1M, top bid $30M, $0.5M steps from $5M');
  ok(await cm.evaluate((x) => { const v = DP.AU.v; return v.settings.startAt === x[0] && v.lastAt.at === x[1] && v.lastAt.end === 0; }, [T1, T2]), 'the server has both times, and what comes after the last one');
  ok(st.set.caps[0] === hq.caps[0] + 650 && st.set.futureCap === 'block' && st.set.lockRules === true, 'the server has the cap, the future-season rule and the lock');
  ok(st.b[0][1] === hq.teams[0][1] + 650, `first team's budget on the server follows the new cap (${st.b[0][1]})`);
  // the commissioner page before the start: Start first, the rules folded with a line that says them
  await cm.goto(URL0 + '/#/auction-admin');
  await cm.waitForSelector('[data-cm="start"]');
  ok(await cm.evaluate(() => !!document.querySelector('#aur-cm .card').querySelector('[data-cm=start]') && !document.querySelector('#aur-setd').open && /steps of \$0\.1M.*locked at the start/.test(document.querySelector('#aur-setl').textContent)), 'before the start, the first card has the Start button, and the folded rules say what they are');
  ok((await cm.innerText('#aur-clat')).includes('Last players') && !(await cm.$('#aur-set [name=lastAt]')), 'before the start: the last players\' time is on the first card, with its own buttons');
  { const T = await cm.evaluate(async (x) => { await DP.AU.act({ type: 'cm.settings', patch: { startAt: x + 36e5 } }); await new Promise((z) => setTimeout(z, 300)); return [document.querySelector('#aur-clat').innerText, (await DP.AU.act({ type: 'cm.settings', patch: { startAt: x - 36e5 } })).ok]; }, T2);
    ok(/comes before the auction opens, so it won't count/.test(T[0]) && T[1], 'an opening moved past it: said, not dropped without a word: ' + T[0].split('\n')[0]); }
  await cm.click('.aur-pre [data-cm=rules]'); ok(await cm.isVisible('#aur-set [name=minBid]'), '... "Change them" opens the rules');
  await cm.screenshot({ path: path.join(SP, 'aur-admin-setup.png'), fullPage: true });
  let r = await cm.evaluate(() => DP.AU.act({ type: 'cm.settings', patch: { sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' }, openSecs: 3600, extSecs: 60, nomPerTeam: 2 } }));
  ok(r && r.ok, 'settings change before the start (not locked yet)');
  await cm.click('[data-cm="start"]');
  await cm.waitForSelector('[data-cm="pause"]');
  // locked now: a change asks, then goes through with "anyway" and the history says so
  await cm.goto(URL0 + '/#/auction-teams'); await cm.goto(URL0 + '/#/auction-admin');
  await cm.waitForSelector('#aur-setd'); await cm.click('#aur-setd > summary'); await cm.waitForSelector('#aur-set [name=force]');
  ok(true, 'after the start the settings form says the rules are locked');
  await cm.fill('#aur-set [name=minBid]', '1.1');
  dialogs.length = 0;
  await cm.click('#aur-set button.btn.primary');
  await cm.waitForTimeout(1500);
  const minNow = await cm.evaluate(() => DP.AU.v.settings.minBid);
  ok(dialogs.some((d) => /locked/.test(d)) && minNow === 110, `a locked-rules change asks first, then goes through (min bid ${minNow}; asked: ${dialogs[0] && dialogs[0].slice(0, 70)})`);
  ok(await cm.evaluate(() => DP.AU.log.some((e) => e.k === 'set' && /after the start/.test(e.x || ''))), 'the history says the rules changed after the start');
  // the cap sheet editor: $1M less on the books = $1M more budget
  const T0 = st.b[0][0], bud0 = await cm.evaluate((t) => DP.AU.v.teams.find((x) => x.t === t).budget, T0);
  await cm.click(`[data-tcap="${T0}"]`);
  await cm.waitForSelector('#aur-capf');
  ok(await cm.$eval('#modal-body a[href*="auction-teams"]', (x) => x.getAttribute('href')) === '#/auction-teams?team=' + encodeURIComponent(T0), 'the cap sheet leads to that team\'s contracts, one by one');
  const com0 = await cm.$eval('[data-ccom="0"]', (i) => i.value);
  await cm.fill('[data-ccom="0"]', String((+com0 - 1).toFixed(2)));
  await cm.click('#aur-capok');
  await cm.waitForTimeout(1200);
  const bud1 = await cm.evaluate((t) => DP.AU.v.teams.find((x) => x.t === t).budget, T0);
  ok(bud1 === bud0 + 100, `cap sheet: $1M less on the books gives $1M more budget (${bud0} -> ${bud1})`);
  // the Teams table takes a team over its cap ("-2.5") and refuses an emptied box, which was read as none
  const TN = st.b[5][0], row = `tr:has([data-tb="${TN}"]) `, tm = () => cm.evaluate((t) => { const x = DP.AU.v.teams.find((y) => y.t === t); return [x.budget, x.spots]; }, TN), sp0 = (await tm())[1];
  await cm.evaluate((t) => DP.AU.act({ type: 'cm.team', team: t, budget: -250, force: true }), TN); await cm.waitForFunction((t) => document.querySelector(`[data-tb="${t}"]`).value === '-2.5', TN);
  await cm.fill(row + '[data-ts]', String(sp0 + 1)); await cm.click(row + '[data-tsave]'); await cm.waitForTimeout(700);
  ok((await tm()).join() === [-250, sp0 + 1].join(), `Teams table: a team over its cap: its open spots saved, the budget as it was (${await tm()})`);
  await cm.fill(row + '[data-tb]', '-1.5'); await cm.click(row + '[data-tsave]'); await cm.waitForTimeout(700); const tm2 = await tm();
  await cm.fill(row + '[data-ts]', ''); await cm.click(row + '[data-tsave]'); await cm.waitForTimeout(700);
  ok(tm2[0] === -150 && (await tm()).join() === [-150, sp0 + 1].join(), `Teams table: a budget under zero typed, and an emptied box isn't "no open spots" (${tm2}; ${await tm()})`);
  await cm.evaluate(([t, b, s]) => DP.AU.act({ type: 'cm.team', team: t, budget: b, spots: s, force: true }), [TN, st.b[5][1], sp0]);
  // a manager: hints while typing, and the rules show
  const teams = await cm.evaluate(() => DP.AU.v.teams.map((x) => [x.t, x.name]));
  const pwOf = (name) => pws.filter((x) => x[0] === name)[0][1];
  const mgr = async (i, vp) => {
    const pg = await mk(teams[i][0], vp);
    await pg.goto(URL0 + '/#/auction-setup');
    await pg.waitForSelector('#aur-lt');
    await pg.selectOption('#aur-lt', teams[i][0]);
    await pg.fill('#aur-lp', pwOf(teams[i][1]));
    await pg.click('#aur-lf2 button');
    await pg.waitForSelector('.aur-me');
    await pg.waitForFunction(() => DP.AU.live === 'live');
    return pg;
  };
  const a = await mgr(0), b = await mgr(1, { width: 390, height: 844 });
  // a max set before he's up is in the box: a lower one typed there replaces it (B leads at $5.6M below, not under $7.0M)
  ok(await a.evaluate(() => DP.AU.act({ type: 'max', pid: document.querySelector('#aur-nom [data-nom]').dataset.nom, amt: 700 }).then((x) => x.ok)), 'A sets a max of $7.0M on a player nobody has put up');
  await a.click('#aur-nom [data-nom]');
  await a.waitForSelector('#aur-nomf');
  ok(await a.inputValue('#aur-nm') === '7.0', 'the nomination box shows the max already set: ' + await a.inputValue('#aur-nm'));
  await a.fill('#aur-nm', '5.05');
  await a.waitForTimeout(200);
  const hint1 = await a.evaluate(() => (document.querySelector('#aur-nt') || {}).textContent || '');
  console.log('    hint at 5.05:', hint1);
  await a.click('#aur-nok');
  await a.waitForTimeout(800);
  ok(await a.evaluate(() => !DP.AU.v.lots.length), 'an opening bid off the $0.1M units is refused');
  await a.fill('#aur-nm', '5.1');
  await a.waitForTimeout(200);
  const hint2 = await a.evaluate(() => (document.querySelector('#aur-nt') || {}).textContent || '');
  console.log('    hint at 5.1:', hint2);
  ok(/yr|year/.test(hint2), 'the bid hint gives the contract years');
  ok(/whole steps of \$0\.1M/.test(hint1), 'the hint at $5.05M says bids go in $0.1M steps');
  await a.fill('#aur-nm', '$5,100,000');
  await a.waitForTimeout(200);
  const hintD = await a.evaluate(() => (document.querySelector('#aur-nt') || {}).textContent || '');
  ok(/^At \$5\.1M/.test(hintD), 'typed in dollars ($5,100,000), the hint reads it as $5.1M: ' + hintD.slice(0, 40));
  await a.fill('#aur-nm', '5..1');
  await a.waitForTimeout(200);
  const hintS = await a.evaluate(() => (document.querySelector('#aur-nt') || {}).textContent || '');
  ok(/Can't read "5\.\.1"/.test(hintS), 'a slip ("5..1") says it can\'t be read (not $51M, not the opening bid\'s hint): ' + hintS);
  await a.fill('#aur-nm', '5.1');
  await a.click('#aur-nok');
  await a.waitForSelector('.aur-lot');
  await b.waitForSelector('.aur-lot');
  r = await b.evaluate(() => DP.AU.act({ type: 'max', pid: DP.AU.v.lots[0].pid, amt: 600 }));
  await b.waitForTimeout(600);
  const lt = await b.evaluate(() => [DP.AU.v.lots[0].bid, DP.AU.v.lots[0].by, DP.AU.me().t]);
  ok(r.ok && lt[0] === 560 && lt[1] === lt[2], `B's $6M max over A's $5.1M max leads at $5.6M with the $0.5M step (${lt})`);
  // on a phone the amount is typed in the bid box, opened from the card
  await b.click('.aur-lot [data-bidm]'); await b.waitForSelector('#aur-bma');
  await b.fill('#aur-bma', '5.6'); await b.waitForTimeout(250);
  const hint3 = await b.evaluate(() => (document.querySelector('#aur-bmh') || {}).textContent || '');
  console.log('    lot hint at 5.6:', hint3);
  ok(/yr/.test(hint3), 'a phone\'s bid box says what the typed bid means');
  await b.evaluate(() => DP.ui.closeModal());
  // B raises the max to $8M (still leads at $5.6M: nobody else bid). A types "6,1" (a decimal comma): $6.1M, not $61M;
  // B's max answers at once at $6.6M and A is told so, not "Bid in"
  r = await b.evaluate(() => DP.AU.act({ type: 'max', pid: DP.AU.v.lots[0].pid, amt: 800 }));
  await R.bid(a, '', '6,1');
  await a.waitForFunction(() => /Outbid at once|Bid in/.test(document.body.innerText), null, { timeout: 5000 }).catch(() => {});
  const ob = await a.evaluate(() => [DP.AU.v.lots[0].bid, DP.AU.v.lots[0].by, (document.body.innerText.match(/(Outbid at once|Bid in)[^\n]*/) || [''])[0]]);
  console.log('    after 6,1:', ob[2]);
  ok(r.ok && ob[0] === 660 && ob[1] === lt[2], `"6,1" is read as $6.1M and B's $8M max answers at $6.6M (${ob.slice(0, 2)})`);
  ok(/^Outbid at once: .* still leads at \$6\.6M/.test(ob[2]), 'A is told at once that B still leads, not "Bid in"');
  // a bid far over the current one (a slip like 25 for 2.5) asks first, in the window it was typed in; not pressing again sends
  // nothing. One over what the team can spend can't be sent, and the line under it says why
  const wild = await a.evaluate(() => { const L = DP.AU.v.lots[0]; return { amt: Math.ceil(3 * L.bid / 50) * 50, cap: window.DPA.capFor(DP.AU.state(), DP.AU.me().t, L.pid) }; });
  dialogs.length = 0; await R.open(a); await R.type(a, wild.cap / 100 + 5); const no0 = [await a.locator('#aur-bmn').isDisabled(), await a.innerText('#aur-bmh')];
  ok(no0[0] && /most you can bid/i.test(no0[1]), 'a bid over what the team can spend can\'t be sent, with why, and no question: ' + no0[1].slice(0, 120));
  await R.type(a, wild.amt / 100); await a.click('#aur-bmn'); await a.waitForTimeout(400); const q0 = await a.innerText('#aur-bmh');
  ok(wild.amt <= wild.cap && q0.indexOf('$' + (wild.amt / 100).toFixed(1)) >= 0 && /takes the lead now/.test(q0) && /\d-year deal/.test(q0) && /Tap again if you mean it/.test(q0) && await a.evaluate(() => DP.AU.v.lots[0].bid) === 660, 'a bid of $' + wild.amt / 100 + 'M where he goes for $6.6M asks first (with the years): ' + q0);
  await R.type(a, wild.amt / 100 - 0.5); ok(!/Tap again/.test(await a.innerText('#aur-bmh')), 'another amount takes the question back'); await R.shut(a);
  ok(await a.evaluate(() => DP.AU.v.lots[0].bid) === 660 && !dialogs.length, 'closing the window sends nothing');
  // "Always ask before a bid", on for this device: the site's own question. The page behind it goes on (clocks), "Cancel" has the keyboard,
  // a held or second Enter doesn't say yes, Escape says no
  await a.evaluate(() => DP.U.store.set('aur_ask', true)); a._hold = 1;   // (the question stays open: answered by hand here)
  const quick = () => a.locator('.aur-lot [data-quick]').first().click();
  const q = () => a.evaluate(() => { const d = document.querySelector('dialog.ask'), c = document.querySelector('.aur-lot .aur-clk'); return { open: !!(d && d.open), foc: document.activeElement.value, clk: c && c.textContent, named: !!d && (document.getElementById(d.getAttribute('aria-labelledby')) || {}).textContent, said: d ? d.textContent : '', modal: !!d && d.matches(':modal') }; });
  await a.waitForTimeout(1600); await quick(); await a.waitForSelector('dialog.ask'); const q1 = await q(); await a.waitForTimeout(1300); const q2 = await q();
  ok(q1.open && q1.modal && q1.foc === 'no' && /^Bid \$/.test(q1.named) && /\d years?, through/.test(q1.said) && q2.open && q1.clk !== q2.clk, 'the question is on top with "Cancel" under the keyboard, and the clocks behind it go on (' + q1.clk + ' → ' + q2.clk + ')');
  await a.keyboard.press('Escape'); await a.waitForTimeout(150); ok(!(await q()).open, 'Escape closes the question');
  await quick(); await a.waitForSelector('dialog.ask'); await a.evaluate(() => document.querySelector('dialog.ask [value=ok]').click());
  ok((await q()).open && await a.evaluate(() => DP.AU.v.lots[0].bid) === 660, 'a yes in the first moment (the second tap of a double tap) isn\'t taken');
  await a.evaluate(() => { location.hash = '#/auction-rules'; }); await a.waitForTimeout(400); ok(!(await q()).open, 'leaving the page takes the question away');
  await a.evaluate(() => { DP.U.store.set('aur_ask', false); location.hash = '#/auction-room'; }); await a.waitForSelector('.aur-lot [data-quick]'); a._hold = 0;
  r = await b.evaluate(() => DP.AU.act({ type: 'max', pid: DP.AU.v.lots[0].pid, amt: 3100 }));
  ok(r && !r.ok && /most anyone can bid/.test(r.err), 'a max over the $30M top bid is refused: ' + (r && r.err));
  // two sales: one entered by the commissioner, one run down
  const pool = await cm.evaluate(() => Object.keys(DP.AU.pool).filter((p) => window.DPA.available(DP.AU.state(), p)).slice(0, 3));
  // sold to a team without his hometown discount, so the sheet shows the full $12M (which player is first depends
  // on tonight's data)
  const htd0 = await cm.evaluate((p) => window.DPA.htdTeam(DP.AU.state(), p), pool[0]);
  const saleT = teams.slice(2).map((x) => x[0]).find((t) => t !== htd0);
  r = await cm.evaluate(([p, t]) => DP.AU.act({ type: 'cm.assign', pid: p, team: t, amt: 1200, why: 'test' }), [pool[0], saleT]);
  ok(r && r.ok, 'commissioner enters a $12M sale');
  const lid = await cm.evaluate(() => DP.AU.v.lots[0].id);
  await cm.evaluate((l) => DP.AU.act({ type: 'cm.clock', lot: l, secs: 10 }), lid);
  await cm.waitForFunction(() => DP.AU.v.done.filter((d) => !d.ret && !d.void).length >= 2, null, { timeout: 20000 });
  // results page
  await a.goto(URL0 + '/#/auction-results');
  await a.waitForSelector('#aur-rs table');
  const rows = await a.$$eval('#aur-rs .card:first-child tbody tr', (rs) => rs.map((r) => Array.from(r.cells).map((c) => c.textContent.trim())));
  console.log('    results rows', JSON.stringify(rows));
  ok(rows.length === 2 && rows.some((x) => /12\.0|12\.00/.test(x[3]) && x[5] === '5'), 'Results: the $12M sale shows 5 years');
  const [dl] = await Promise.all([a.waitForEvent('download'), a.click('[data-dl=sheet]')]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  console.log('    contract sheet CSV:\n' + csv.split('\n').slice(0, 3).map((l) => '      ' + l).join('\n'));
  ok(/^Player,Team,Position,GM,Age,Salary,Contract,Contract Signed,Term Length,28 Offseason Action Required,2026-27,2027-28,2028-29,2029-30,2030-31,2031-32,2032-33,2033-34\n/.test(csv), 'contract-sheet CSV has the new sheet\'s columns (seasons 2026-27 to 2033-34)');
  ok(/,12000000,BID,2027,5,,,12,12,12,12,12,UFA \| BID,\n/.test(csv), 'the $12M deal: blank before 2027-28, 5 seasons at $12M, then UFA | BID in 2032-33');
  ok(/,6600000,BID,2027,3,,,6\.6,6\.6,6\.6,UFA \| BID,,/.test(csv), 'the $6.6M deal: 3 seasons, then UFA | BID');
  const [dl2] = await Promise.all([a.waitForEvent('download'), a.click('[data-dl=results]')]);
  ok(/Winning bid/.test(fs.readFileSync(await dl2.path(), 'utf8')), 'results CSV downloads');
  await a.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: URL0 });
  await a.click('[data-cp=sheet]'); await a.waitForTimeout(400);
  const clip = await a.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  ok(clip.split('\n').filter(Boolean).length === 2 && clip.indexOf('\t12000000\tBID\t2027\t5\t\t\t12\t') > 0 && !/^Player/.test(clip), 'copy for Google Sheets: 2 tab-separated rows, no header');
  await a.screenshot({ path: path.join(SP, 'aur-results.png'), fullPage: true });
  // teams & cap
  await a.goto(URL0 + '/#/auction-teams'); await a.waitForTimeout(700);
  await a.screenshot({ path: path.join(SP, 'aur-teams-cap.png'), fullPage: true });
  // phone width: no sideways scroll on any auction page
  for (const rt of ['auction-room', 'auction-results', 'auction-log', 'auction-teams', 'auction-rules', 'auction-admin', 'auction-setup']) {
    await b.goto(URL0 + '/#/' + rt); await b.waitForTimeout(700);
    const o2 = await b.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    ok(o2[0] <= o2[1], `phone ${rt}: no sideways scroll (${o2})`);
  }
  // the browser's own text at 200% on a phone, every folded part open: nothing off the side but inside a box that scrolls
  await cm.setViewportSize({ width: 390, height: 844 });
  for (const [who, pg, rts] of [['team', b, ['auction-room', 'auction-teams', 'auction-rules', 'auction-results']], ['commissioner', cm, ['auction-admin', 'auction-setup?setup=1']]]) {
    if (process.env.DP_BROWSER && !/^(chromium|http)$/.test(process.env.DP_BROWSER)) break;   // (only Chrome lets a test change its text size)
    const cdp = await pg.context().newCDPSession(pg); await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } });
    for (const rt of rts) {
      await pg.goto(URL0 + '/#/' + rt); await pg.waitForTimeout(700);
      const off = await pg.evaluate(async () => {
        document.querySelectorAll('#main details').forEach((d) => { d.open = true; }); await new Promise((r) => setTimeout(r, 200));
        const W = document.documentElement.clientWidth, rolls = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) return true; return false; };
        return [document.documentElement.scrollWidth - W, [...document.querySelectorAll('#main *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && r.right > W + 1.5 && !e.closest('svg, .sr-only') && ([...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || /^(INPUT|SELECT|BUTTON)$/.test(e.tagName)) && !rolls(e); }).map((e) => e.tagName + ' ' + (e.name || e.className || '') + ' "' + (e.textContent || '').trim().slice(0, 30) + '"')];
      });
      ok(off[0] <= 0 && !off[1].length, `text at 200%, ${who}, ${rt}: all of it on the screen (${off[0]} ${off[1].slice(0, 4).join(', ')})`);
    }
    await cdp.send('Page.setFontSizes', { fontSizes: { standard: 16, fixed: 13 } });
    // the setup form's teams at the usual size: a name with its two boxes under it, nothing to swipe for and no number cut off
    if (who === 'commissioner') { const tb = await pg.evaluate(async () => { await new Promise((r) => setTimeout(r, 200)); const w = document.querySelector('#aur-steams .tbl-wrap'), W = w.getBoundingClientRect(); return [w.scrollWidth <= w.clientWidth, [...w.querySelectorAll('tbody tr')].filter((r) => { const n = r.cells[0].getBoundingClientRect(), I = [...r.querySelectorAll('input')], b = I.map((i) => i.getBoundingClientRect()); return I.length === 2 && b.every((x) => x.top >= n.bottom && x.right <= W.right + 1 && x.width >= 60) && Math.abs(b[0].top - b[1].top) < 2 && I.every((i) => i.scrollWidth <= i.clientWidth) && [...r.cells].slice(1).every((c) => c.dataset.l); }).length]; }); ok(tb[0] && tb[1] === 14, 'phone setup: every team\'s budget and open spots stand under its name, on the screen: ' + tb); }
  }
  await b.goto(URL0 + '/#/auction-results'); await b.waitForTimeout(600);
  await b.screenshot({ path: path.join(SP, 'aur-results-phone.png'), fullPage: true });
  await b.goto(URL0 + '/#/auction-rules'); await b.waitForTimeout(600);
  ok(/A wrong bid\? Tap Report at the top.*only the commissioner can take a bid back/.test(await b.innerText('#aur-rl')) && await b.locator('#aur-bar [data-report]').count() === 1, 'the Rules page says what to do about a wrong bid, and the button is there');
  await b.screenshot({ path: path.join(SP, 'aur-rules-phone.png'), fullPage: true });
  // the practice room (rules run in this browser, no server): a player the commissioner adds by hand goes into the same
  // pool, and Nominate (which keeps the pool sorted between bids) shows him at once
  const pr = await mk('practice');
  await pr.goto(URL0 + '/#/auction-room'); await pr.waitForFunction(() => window.DP && DP.AU && DP.AU.practice && DP.E && DP.E.P && DP.E.P.length);
  await pr.evaluate(() => DP.AU.practice());
  await pr.waitForSelector('#aur-q');
  await pr.fill('#aur-q', 'Practiceman'); await pr.waitForTimeout(300);
  const pr0 = await pr.$$eval('#aur-nom .aur-pl li', (xs) => xs.length);
  const pa = await pr.evaluate(() => DP.AU.act({ type: 'cm.pool', add: { id: 'xpractice1', n: 'Zed Practiceman', pos: 'C', nhl: 'TST' } }));
  await pr.fill('#aur-q', ''); await pr.fill('#aur-q', 'Practiceman'); await pr.waitForTimeout(300);
  const pr1 = await pr.$$eval('#aur-nom .aur-pl li', (xs) => xs.map((x) => x.innerText));
  ok(pa && pa.ok && pr0 === 0 && pr1.length === 1 && /Zed Practiceman/.test(pr1[0]), 'practice room: a player added by hand can be nominated at once (' + (pa && pa.err ? pa.err : pr0 + ' before, ' + pr1.length + ' after') + ')');
  ok(!errs.length, 'no console errors' + (errs.length ? ':\n' + errs.join('\n') : ''));
  console.log(`\n${fail ? '❌' : '✅'} ${pass} passed, ${fail} failed`);
  await browser.close(); srv.kill();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
