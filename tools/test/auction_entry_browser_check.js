// node tools/test/auction_entry_browser_check.js   (needs Playwright; PORT=8861 by default)
// After the auction: the Results page's "Enter on Fantrax" checklist. Every contract won or kept, by team, ticked off by
// the commissioner on any device, checked against Fantrax's rosters once HQ reads the new season's league.
const onAsk = require('./ask_kit');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '../..'), SP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dp-auction-entry-'));
const SHOTS = process.env.SHOTS_DIR || SP, DIR = path.join(SP, 'data'); fs.mkdirSync(DIR);
const PORT = +process.env.PORT || 8861, URL0 = 'http://localhost:' + PORT;
let pass = 0, fail = 0, proc = null, no = false; const asks = [];   // asks: the site's own questions; no: the next ones are answered with Cancel
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
(async () => {
  const srv = spawn('node', [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '200'], { stdio: ['ignore', 'pipe', 'pipe'] });
  proc = srv; let out = ''; srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 300 && !/SETUP KEY: (\S+)/.test(out); i++) await new Promise((r) => setTimeout(r, 100));
  if (!/SETUP KEY: /.test(out)) throw new Error('the auction server did not start: ' + (out.slice(-500) || 'it said nothing in 30 seconds'));
  const key = /SETUP KEY: (\S+)/.exec(out)[1], browser = await chromium.launch(), errs = [];
  const mk = async (name, o) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }, o || {})); await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: URL0 }).catch(() => {});
    const pg = await ctx.newPage(); pg.setDefaultTimeout(12000);
    pg.on('console', (m) => { if (m.type() === 'error' && !/live-data/.test(m.location().url) && !/status of 40\d/.test(m.text())) errs.push(name + ': ' + m.text()); });
    pg.on('pageerror', (e) => errs.push(name + ' pageerror: ' + e.message)); onAsk(pg, (d) => { asks.push(d.message()); if (no) d.dismiss(); else d.accept(); }); return pg;
  };
  const go = async (pg, r, sel) => { await pg.evaluate((x) => { location.hash = '#/' + x; }, r); await pg.waitForSelector(sel); };
  const until = (pg, fn, arg) => pg.waitForFunction(fn, arg, { timeout: 8000 }).then(() => true, () => false);
  const text = (pg, sel) => pg.locator(sel).innerText(), act = (pg, a) => pg.evaluate((x) => DP.AU.act(x).then((r) => (r.ok ? '' : r.err)), a);
  const cm = await mk('cm');
  await cm.goto(URL0 + '/#/auction-setup?setup=1'); await cm.waitForSelector('#aur-scalls'); await cm.waitForFunction(() => document.querySelector('#aur-surl').value);
  // Create without the setup key: to its box, at the top of the long form (only a message said so, with the box out of sight)
  { const at = () => cm.evaluate(() => { const e = document.activeElement, r = e.getBoundingClientRect(); return [e.id, r.top > 60 && r.bottom < innerHeight]; }); await cm.click('#aur-sf button.btn.primary'); const a = await at(); await cm.fill('#aur-skey', 'not-the-key'); await cm.evaluate(() => { document.activeElement.blur(); scrollTo(0, 1e5); }); await cm.click('#aur-sf button.btn.primary'); await until(cm, () => document.activeElement.id === 'aur-skey'); ok(a.join() === 'aur-skey,true' && (await at()).join() === 'aur-skey,true', 'setting up without the key, or with a wrong one, goes to its box: ' + a + ' / ' + await at()); }
  await cm.fill('#aur-skey', key); await cm.fill('#aur-scp', 'commish-pass-1'); await cm.click('#aur-sf button.btn.primary'); await cm.waitForSelector('.aur-pw');
  const pws = await cm.$$eval('#modal-body tr', (rs) => rs.map((r) => [r.cells[0].textContent.trim(), r.cells[1].textContent.trim()])); // (every password copied at once is a safe copy, not a message to each team: all rows said "Copied", and nobody could tell who had theirs)
  await cm.click('#aur-pwcp'); await cm.click('[data-pwone="0"]'); const sent = await cm.$$eval('[data-pwone]', (b) => b.map((x) => (/Copied/.test(x.textContent) ? x.dataset.pwone : '')).join('')); ok(sent === '-10', '"Copy them all" marks no team as sent; a team\'s own Copy does: ' + sent); await cm.click('text=Done');
  // two teams with contracts kept, and three sales
  const st = await cm.evaluate(() => { const by = {}; DP.AU.v.calls.forEach((c) => { (by[c.t] = by[c.t] || []).push(c); }); const ts = DP.AU.v.teams.filter((x) => (by[x.t] || []).length >= 2 && x.money > 1500).map((x) => [x.t, x.name]);
    return { ts, calls: DP.AU.v.calls.map((c) => ({ id: c.id, t: c.t, opts: c.opts, kind: c.kind })), pool: Object.values(DP.AU.pool).filter((p) => DP.E.byId[p.id] && !p.htd).sort((a, b) => (b.v || 0) - (a.v || 0)).slice(0, 5).map((p) => p.id) }; });
  const [T1, T2] = st.ts.map((x) => x[0]), N1 = st.ts[0][1], N2 = st.ts[1][1], k1 = st.calls.filter((c) => c.t === T1), cheap = (c) => c.opts.slice().sort((a, b) => a[1] - b[1])[0];
  ok((await act(cm, { type: 'cm.call', pid: k1[0].id, y: cheap(k1[0])[0] })) === '', 'one contract kept for ' + N1);
  for (const c of k1.slice(1)) await act(cm, { type: 'cm.call', pid: c.id, y: 0 });
  await go(cm, 'auction-results', '#aur-rs .card');
  ok(!(await text(cm, '#aur-ent').catch(() => '')), 'no checklist before the auction opens');
  await act(cm, { type: 'cm.settings', patch: { sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } } });
  ok((await act(cm, { type: 'cm.start', force: true })) === '', 'the auction opens');
  const S = [[st.pool[0], T1, 500], [st.pool[1], T1, 300], [st.pool[2], T2, 200]];
  // a hometown discount the server turns down isn't shown as set
  { await go(cm, 'auction-admin', '#aur-cs'); await cm.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; })); const n = await cm.evaluate((id) => DP.AU.pool[id].n, st.pool[4]), sel = `[data-htd="${st.pool[4]}"]`;
    await cm.fill('#aur-pq', n); await cm.waitForSelector(sel); await cm.route('**/api/act', (q) => q.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":false,"err":"Not now"}' })); await cm.selectOption(sel, T1); await cm.waitForTimeout(500); const v1 = await cm.$eval(sel, (x) => x.value); await cm.unroute('**/api/act');
    await cm.selectOption(sel, T1); const saved = await until(cm, (x) => DP.AU.pool[x[0]].htd === x[1], [st.pool[4], T1]); ok(v1 === '' && saved && await cm.$eval(sel, (x) => x.value) === T1, 'a hometown team the server turns down isn\'t left on the list; one it takes is'); await cm.selectOption(sel, '');
    // a player added there has his hometown team, as those the setup puts in the pool (he went at full price to the team with a right to the discount, December 26, 2026)
    const H = await cm.evaluate(() => { const p = DP.E.P.filter((x) => x.gm && !DP.AU.pool[String(x.id)] && DP.E.htdTeam(x) === x.gm)[0]; return [String(p.id), p.n, p.gm]; });
    await cm.fill('#aur-pq', H[1]); await cm.click(`[data-pool=add][data-hq="${H[0]}"]`); const inP = await until(cm, (id) => !!DP.AU.pool[id], H[0]), hp = await cm.evaluate((id) => { const p = DP.AU.pool[id] || {}; return [p.from, p.htd]; }, H[0]);
    ok(inP && hp[0] === H[2] && hp[1] === H[2], 'a player added to the pool has his hometown team: ' + JSON.stringify([H, hp])); await act(cm, { type: 'cm.pool', pid: H[0], remove: true }); await go(cm, 'auction-results', '#aur-rs .card'); }
  // the pool's list follows its own buttons: the row said "available" after "Take out", and "Add by hand", pressed again because of that, put the same player in twice (December 26, 2026)
  { await go(cm, 'auction-admin', '#aur-cs'); const id = st.pool[3], n = await cm.evaluate((i) => DP.AU.pool[i].n, id), row = `#aur-pr li:has([data-ap="${id}"])`, says = (t) => until(cm, (x) => { const e = document.querySelector(x[0]); return e && e.textContent.includes(x[1]); }, [row, t]); await cm.fill('#aur-pq', n);
    await cm.click(row + ' [data-pool=remove]'); const o1 = await says('out of the pool'); if (!o1) await cm.evaluate((i) => DP.AU.act({ type: 'cm.pool', pid: i, restore: true }), id); else await cm.click(row + ' [data-pool=restore]'); ok(o1 && await says('available'), 'a player taken out of the pool, and put back, stands so in the list at once');
    const N = 'Handy Newguy', hand = () => cm.evaluate((x) => Object.values(DP.AU.pool).filter((p) => p.n === x).map((p) => p.pos), N), press = async () => { await cm.click('[data-pool=addnew]'); await cm.waitForTimeout(700); }; await cm.fill('#aur-pq', N); await press(); const h0 = await hand(); await cm.fill('#aur-addp', 'D'); await press(); const h1 = await hand(), li = await text(cm, '#aur-pr');
    no = true; asks.length = 0; await cm.fill('#aur-addp', 'D'); await press(); no = false; const h2 = await hand(); ok(!h0.length && h1.join() === 'D' && /Handy Newguy.*available/.test(li.replace(/\n/g, ' ')) && /^Add another Handy Newguy\?/.test(asks[0] || '') && h2.length === 1, 'added by hand: not without a position, there at once, and a second one of that name asks first: ' + JSON.stringify([h0, h1, asks, h2]));
    const H = await cm.evaluate(() => { const p = DP.E.P.filter((x) => x.gm && !DP.AU.pool[String(x.id)])[1]; return [String(p.id), p.n, DP.U.teamName(p.gm)]; });
    no = true; asks.length = 0; await cm.fill('#aur-pq', H[1]); await cm.fill('#aur-addp', 'D'); await press(); no = false; ok(asks.length === 1 && asks[0].startsWith('Add another ' + H[1] + '?') && asks[0].includes(H[2]) && !(await cm.evaluate((n) => Object.values(DP.AU.pool).some((p) => p.n === n), H[1])), 'by hand, somebody HQ has on a team\'s roster: asks first, or he could be sold while he is there: ' + JSON.stringify(asks)); no = true; asks.length = 0; await cm.fill('#aur-pq', H[1]); await cm.click(`[data-pool=add][data-hq="${H[0]}"]`); await cm.waitForTimeout(700); no = false;
    ok(asks.length === 1 && asks[0].includes(H[1]) && asks[0].includes(H[2]) && /stays on its books/.test(asks[0]) && !(await cm.evaluate((i) => !!DP.AU.pool[i], H[0])), 'a player on a team\'s roster asks first, and says that his salary stays there: ' + JSON.stringify(asks));
    // and by how much the team's cap sheet goes down: half his salary, the other half stays as dead cap (2026-12-26: it only said "his salary")
    const W = await cm.evaluate(() => { const p = DP.E.P.filter((x) => x.gm && x.ct === 'BID' && !DP.AU.pool[String(x.id)] && x.c && typeof x.c.y[1] === 'number' && typeof x.c.y[2] === 'number' && x.c.y[1] === x.c.y[2] && DP.AU.v.teams.some((t) => t.t === x.gm))[0]; const n = p.c.y.slice(1, 7).filter((y) => typeof y === 'number').length; return [String(p.id), p.n, DPA.fmtM(Math.round(p.c.y[1] * 100) - Math.round(Math.round(p.c.y[1] * 100) * DP.E.RULES.deadCapPct)), DP.sy(1), DP.sy(n)]; }); no = true; asks.length = 0; await cm.fill('#aur-pq', W[1]); await cm.click(`[data-pool=add][data-hq="${W[0]}"]`); await cm.waitForTimeout(700); no = false;
    ok(asks.length === 1 && asks[0].includes(`take ${W[2]} in each season from ${W[3]} to ${W[4]} off the books (the rest of his salary stays there as dead cap)`) && /one more open spot/.test(asks[0]), 'a player dropped while it runs: it says how much comes off the team\'s cap sheet, season by season: ' + JSON.stringify(asks));
    // "Enter a sale" sells at once: it asks, also at an ordinary price (taken for the form that puts him up, one tap sold him)
    await cm.fill('#aur-aq', n); await cm.selectOption('#aur-assign [name=pid]', id); await cm.selectOption('#aur-assign [name=team]', T1); await cm.fill('#aur-assign [name=amt]', '1.5'); no = true; asks.length = 0; await cm.click('#aur-assign button.primary'); await cm.waitForTimeout(700); no = false;
    ok(/^Sell .* for \$1\.5M\?\nHe's sold right away, without any bidding\. Contract: 1 year\./.test(asks[0] || '') && !(await cm.evaluate((i) => DP.AU.v.done.some((d) => d.pid === i), id)), 'a sale entered by hand asks first: ' + JSON.stringify(asks)); await cm.evaluate((i) => { const p = Object.values(DP.AU.pool).find((x) => x.n === i); return DP.AU.act({ type: 'cm.pool', pid: p.id, remove: true }); }, N); await go(cm, 'auction-results', '#aur-rs .card'); }
  for (const x of S) { const e = await act(cm, { type: 'cm.assign', pid: x[0], team: x[1], amt: x[2], force: true }); if (e) ok(false, 'sale: ' + e); }
  const login = async (t, name, o) => { const pg = await mk(t, o); await pg.goto(URL0 + '/#/auction-setup'); await pg.waitForSelector('#aur-lt'); await pg.selectOption('#aur-lt', t); await pg.fill('#aur-lp', pws.find((x) => x[0] === name)[1]); await pg.click('#aur-lf2 button'); await pg.waitForFunction(() => DP.AU.live === 'live'); return pg; };
  // the commissioner's password typed for a team says what it is
  { const w = await mk('w'); await w.goto(URL0 + '/#/auction-setup'); await w.waitForSelector('#aur-lt'); await w.selectOption('#aur-lt', T1); await w.fill('#aur-lp', 'abcd efgh jkmn pqrs'); await w.click('#aur-lf2 button.primary'); await w.waitForSelector('#aur-lerr:not([hidden])'); const t = await text(w, '#aur-lerr'); ok(/looks like the commissioner's password/.test(t), 'a password as long as the commissioner\'s, typed for a team, says so: ' + t); await w.context().close(); }
  const ph = await login(T1, N1, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await go(ph, 'auction-results', '#aur-rs .card'); ok(!(await text(ph, '#aur-ent')), 'a manager doesn\'t see it while the auction is open');
  await until(cm, () => /Enter on Fantrax/.test(document.querySelector('#aur-ent').textContent));
  const eo = await text(cm, '#aur-ent'); ok(/still open: more can be added/.test(eo), 'the commissioner does, with a note that it isn\'t over' + (/still open/.test(eo) ? '' : ': ' + JSON.stringify([eo.slice(0, 200), await cm.evaluate(() => [DP.AU.v.status, DP.AU.isCm()])])));
  // a manager's report: a number on its button at the top, and a line beside the auction's own buttons, until it's ticked off (it was a message of five seconds)
  { await go(cm, 'auction-admin', '#aur-cs'); await ph.evaluate(() => DP.AU.api('POST', '/api/report', { text: 'My button is grey', page: '#/auction-room' })); const got = await until(cm, () => document.querySelector('[data-cjump=aur-crep]').textContent === 'Reports (1)' && /1 problem reported/.test(document.querySelector('#aur-csaid').textContent)); await cm.click('[data-repdone]').catch(() => {}); ok(got && await until(cm, () => document.querySelector('[data-cjump=aur-crep]').textContent === 'Reports' && !document.querySelector('.aur-repn')), 'a manager\'s report stands at the top of the Commissioner page until it\'s done'); }
  await act(cm, { type: 'cm.end' }); await until(cm, () => DP.AU.v.status === 'done');
  // over: "Back up for bids" is one question for both (it said "press Reopen first"); no leaves everything as it was
  { asks.length = 0; no = true; await cm.click('[data-how=reopen]'); await cm.waitForTimeout(700); no = false; ok(asks.length === 1 && /back up for bids\?/.test(asks[0]) && /The auction is over: it opens again, and his sale is taken back\. He starts at his winning bid, \$/.test(asks[0]) && /Every team is told\./.test(asks[0]) && /end the auction again, and download the contract sheet and the record again if you have them already\./.test(asks[0]) && await cm.evaluate(() => DP.AU.v.status === 'done' && !DP.AU.v.lots.length), 'after the end, "Back up for bids" asks once, says that the auction opens again, and no changes nothing: ' + JSON.stringify(asks)); await go(cm, 'auction-results', '#aur-rs .card'); }
  ok(/HQ still reads Fantrax's 2026-27 league/.test(await text(cm, '#aur-ent')), 'with HQ on last season it says it can\'t check yet');
  const nL = await cm.evaluate(() => DP.AUC ? 0 : (DP.AU.v.calls || []).filter((c) => c.pick > 0).length + DP.AU.v.done.filter((d) => !d.ret && !d.void).length);
  ok(new RegExp('0 of 3 bought, 0 of ' + (nL - 3) + ' kept').test(await text(cm, '#aur-ent h2')) && new RegExp('3 bought here and ' + (nL - 3) + ' kept in a contract call\\. .*new salary and contract to enter').test(await text(cm, '#aur-ent')), nL + ' contracts to enter: 3 won and every one kept, counted apart');
  // ---- ticks: one, the rest of a team, and a second device
  const card = `#aur-ent [data-entt="${T1}"]`;
  await cm.click(card + ' summary'); await cm.waitForSelector(card + ' [data-ent]');
  const c0 = await cm.locator(card + ' [data-ent]').count(); ok(c0 === 3, N1 + ' has its two wins and the one kept contract (' + c0 + ')');
  await cm.check(`${card} [data-ent="${S[0][0]}"]`);
  ok(await until(cm, (n) => document.querySelector('#aur-ent h2').textContent.includes('1 of 3 bought, 0 of ' + (n - 3) + ' kept'), nL) && await cm.locator(card).evaluate((d) => d.open), 'a tick counts, and the team stays open');
  ok(await until(ph, (n) => /Enter on Fantrax/.test(document.querySelector('#aur-ent').textContent) && document.querySelector('#aur-ent h2').textContent.includes('1 of 3 bought, 0 of ' + (n - 3) + ' kept'), nL) && await ph.locator('#aur-ent [data-ent]').count() === 0, 'a manager follows it on a phone once the auction is over, without boxes to tick');
  // turned down or no answer: the tick goes back (it stayed, on a player nobody had entered, December 26, 2026)
  const refuse = (pg, on) => on ? pg.route('**/api/act', (q) => q.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":false,"err":"Not now"}' })) : pg.unroute('**/api/act');
  { const b = `${card} [data-ent="${S[1][0]}"]`; await cm.waitForTimeout(400); await refuse(cm, 1); await cm.click(b); await cm.waitForTimeout(500); const off = await cm.isChecked(b); await refuse(cm); ok(!off && await cm.isChecked(`${card} [data-ent="${S[0][0]}"]`), 'a tick the server turns down doesn\'t stay, and the one before it does'); }
  await cm.click(card + ' [data-enta]'); ok(await until(cm, (s) => /3 of 3/.test(document.querySelector(s + ' summary').textContent), card), '"Tick all" finishes a team');
  await cm.click('[data-act=entleft]'); ok(await cm.locator(card).count() === 0 && await cm.locator('#aur-ent [data-entt]').count() > 0, '"Only what\'s left" hides the finished team'); await cm.click('[data-act=entleft]');
  await cm.click('[data-act=entcopy]'); const clip = await cm.evaluate(() => navigator.clipboard.readText());
  ok(clip.split('\n').filter(Boolean).length === nL + 1 && clip.startsWith('Player\tFantasy team\tSalary\tContract\tYears\n') && clip.includes('\t' + N1 + '\t') && /\t5000000\tBID\t3/.test(clip), 'the list copies out: player, team, salary in dollars, contract, years');
  const d0 = await cm.evaluate((p) => DP.AU.v.done.find((d) => d.pid === p && !d.ret).id, S[1][0]);
  await act(cm, { type: 'cm.fixsale', lot: d0, amt: 350 }); ok(await until(cm, (s) => /2 of 3/.test(document.querySelector(s + ' summary').textContent), card), 'a sale corrected afterwards comes back unticked');
  // ---- HQ on the new season's league: it checks itself
  await cm.evaluate(({ S, T1, T2, kept, off }) => {
    const B = DP.E.byId, set = (id, t, sal, ct) => { B[id].gm = t; B[id].sal = sal; B[id].ct = ct; };
    DP.meta.season = '2027-28'; DP.league.fantrax.fetched = new Date(Date.now() + 6e4).toISOString();
    Object.keys(DP.AU.pool).forEach((id) => { if (B[id]) B[id].gm = null; });
    const pay = (id) => DP.AU.v.done.filter((d) => d.pid === id && !d.ret).pop().pay * 10000;
    set(S[0][0], T1, pay(S[0][0]), 'BID'); set(S[1][0], T1, 3000000, 'BID'); set(S[2][0], T1, pay(S[2][0]), 'BID');
    const k = DP.AU.v.calls.find((c) => c.id === kept); set(kept, T1, k.a * 10000, DPA.callCt(k)); set(off, T2, 1000000, 'BID');
    DP.AU.v.v++; location.hash = '#/auction-rules';
  }, { S, T1, T2, kept: k1[0].id, off: st.pool[4] });
  await cm.waitForTimeout(300); await go(cm, 'auction-results', card); await cm.click(card + ' summary');
  const t1 = await text(cm, card), row = (id) => cm.locator(`#aur-ent tr:has([data-ent="${id}"]) td:last-child`).innerText();
  ok(/Checked against Fantrax's rosters from/.test(await text(cm, '#aur-ent')) && /2 of 3/.test(t1), 'it now checks against Fantrax\'s rosters: 2 of 3 right for ' + N1);
  ok((await row(S[0][0])).trim() === '✓' && /salary \$3\.0M/.test(await row(S[1][0])), 'a right one is ✓, a wrong salary says what Fantrax has');
  await cm.click(`#aur-ent [data-entt="${T2}"] summary`); const r3 = await row(S[2][0]);
  ok(r3.includes('on ' + N1), 'a player on the wrong team says whose roster he\'s on: ' + r3);
  ok(/Still on this roster, not won or kept here/.test(await text(cm, `#aur-ent [data-entt="${T2}"]`)), 'a player whose deal ended but who is still on a roster is listed to take off');
  await cm.locator('#aur-ent').screenshot({ path: path.join(SHOTS, 'entry.png') });
  await ph.locator('#aur-ent details summary').first().click(); await ph.locator('#aur-ent').screenshot({ path: path.join(SHOTS, 'entry-phone.png') });
  ok(await ph.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), 'it fits a phone');
  ok(!errs.length, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 4).join(' | ') : ''));
  await browser.close(); console.log((fail ? '❌' : '✅') + ' the Fantrax entry list in the browser: ' + pass + ' passed, ' + fail + ' failed');
  srv.kill(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  ✗ stopped: ' + (e.stack || e.message)); if (proc) proc.kill(); process.exit(1); });
