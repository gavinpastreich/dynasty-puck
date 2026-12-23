// node tools/test/auction_game_browser_check.js   (needs Playwright; PORT=8823 by default)
// "My plan" (assets/js/pages-auctiongame.js): made on a phone before there is an auction (HQ's projected pool), what it adds
// up to, then the same plan in a real room: the line on a target's card, the one question past the stop, a target lost and
// one won, the practice room's own copy, the code for a second device. And nothing about the plan in any request.
const onAsk = require('./ask_kit');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '../..'), SP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dp-auction-game-'));
const DIR = path.join(SP, 'data'); fs.mkdirSync(DIR);
const PORT = +process.env.PORT || 8823, URL0 = 'http://localhost:' + PORT;
let pass = 0, fail = 0, proc = null;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
(async () => {
  const srv = spawn('node', [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '200'], { stdio: ['ignore', 'pipe', 'pipe'] });
  proc = srv; let out = ''; srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 300 && !/SETUP KEY: (\S+)/.test(out); i++) await new Promise((r) => setTimeout(r, 100));
  if (!/SETUP KEY: /.test(out)) throw new Error('the auction server did not start: ' + (out.slice(-500) || 'it said nothing in 30 seconds'));
  const key = /SETUP KEY: (\S+)/.exec(out)[1];
  const browser = await chromium.launch(), errs = [], dialogs = [], sent = []; let accept = true;
  const mk = async (name, o) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }, o || {}));
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: URL0 }).catch(() => {});
    const pg = await ctx.newPage(); pg.setDefaultTimeout(12000);
    pg.on('console', (m) => { if (m.type() === 'error' && !/live-data/.test(m.location().url) && !/status of 409/.test(m.text())) errs.push(name + ': ' + m.text()); });
    pg.on('pageerror', (e) => errs.push(name + ' pageerror: ' + e.message));
    onAsk(pg, (d) => { dialogs.push(d.message()); if (accept) d.accept(); else d.dismiss(); });
    pg.on('request', (r) => sent.push(name + ' ' + r.method() + ' ' + r.url() + ' ' + (r.postData() || '')));
    return pg;
  };
  const go = async (pg, r, sel) => { await pg.evaluate((x) => { location.hash = '#/' + x; }, r); await pg.waitForSelector(sel); };
  const until = (pg, fn, arg) => pg.waitForFunction(fn, arg, { timeout: 8000 }).then(() => true, () => false);
  const fits = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
  const text = async (pg, sel) => (await pg.locator(sel).innerText()).replace(/\s+/g, ' ');
  const cardOf = (pg, n) => pg.locator('.aur-lot', { hasText: n });

  // ---- on a phone, before the auction exists
  const ph = await mk('phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ph.goto(URL0 + '/#/auction-plan'); await ph.waitForSelector('#aur-gpm');
  const T = await ph.evaluate(() => { const s = DPA.create(DP.AU.hqSetup(), Date.now()), x = s.teams.slice().sort((a, b) => a.budget - b.budget).find((t) => t.spots > 4 && t.budget > 1200); return { t: x.t, name: x.name, budget: x.budget, spots: x.spots }; });
  await ph.selectOption('#aur-gpm', T.t); await ph.waitForSelector('[data-gp=add]');
  ok(/isn't open on this device yet/.test(await text(ph, '#aur-gpn')) && /HQ's projection/.test(await text(ph, '#aur-gps')), 'before the auction it works from HQ\'s projected pool, and says so');
  const key0 = await ph.evaluate(() => 'aur_plan_' + DP.AU.hqSetup().id), plan = (pg, k, t) => pg.evaluate((x) => DP.U.store.get(x, null), k + '_' + (t || T.t));
  for (let i = 0; i < 4; i++) await ph.locator('[data-gp=add]').first().tap();
  await ph.fill('#aur-gpq', 'zzzz'); ok(/No player in the pool matches/.test(await text(ph, '#aur-gpa')), 'a search with no match says so');
  const g = await ph.evaluate(() => { const s = DPA.create(DP.AU.hqSetup(), Date.now()); return Object.keys(s.pool).map((k) => s.pool[k]).filter((p) => !p.out && p.pos === 'G').sort((a, b) => b.v - a.v).map((p) => ({ id: p.id, n: p.n }))[1]; });
  await ph.fill('#aur-gpq', g.n.toLowerCase().slice(0, -1)); await ph.locator('[data-gp=add]').first().tap();
  let P = await plan(ph, key0);
  ok(P.L.length === 5 && P.L[4].id === g.id && P.L.every((r) => r.t === null && r.s === null), 'players go on the list from the pool\'s best and from the search, with HQ\'s prices as suggestions only');
  ok(await until(ph, () => !/Working out/.test(document.querySelector('#aur-gpl').textContent) && /category wins? a season|adds little/.test(document.querySelector('#aur-gpl').textContent)), 'each has a fit for the team');
  // a team that has nobody yet: its starting spots count as filled at the lowest price, so a player there adds nothing and a star less than a whole empty spot
  const fs0 = await ph.evaluate(() => { const E = DP.E, f = DP.AU.fillSpots([]), n = (k) => f.filter((p) => p.slot === k).length, full = E.rosters[E.teams[0]].concat(f), wk = (r) => E.teamWeek(r, 3), one = E.P.filter((p) => p.G && p.r).sort((a, b) => b.WAR - a.WAR)[0], w = (r) => E.matchupProbs(wk(r), E.baseline[E.teams[1]][3]).reduce((s, x) => s + x.w + x.t / 2, 0), no = f.filter((p) => !p.G); return { n: [n('F'), n('D'), n('G')], top: Math.max(...f.map((p) => Math.abs(p.WAR))), same: DP.AU.fillSpots(full).length === full.length, full: w(f.concat([one])) - w(f), empty: w(no.concat([one])) - w(no) }; });
  ok(fs0.n.join() === '12,6,2' && fs0.top < 0.5 && fs0.same && fs0.full < fs0.empty, 'the fit counts an empty starting spot as filled at the lowest price: ' + JSON.stringify(fs0));
  const r0 = await text(ph, '.aur-gpr >> nth=0');
  ok(/HQ estimate \$[\d.]+M, half go for \$[\d.]+M to \$[\d.]+M/.test(r0) && /\d yrs? through 20\d\d-\d\d/.test(r0), 'a target shows HQ\'s estimate with its range, and the years the price means');
  await ph.locator('.aur-gpr').nth(1).locator('[data-gp=up]').tap();
  const P2 = await plan(ph, key0); ok(P2.L[0].id === P.L[1].id && P2.L[1].id === P.L[0].id, 'the order is the manager\'s: up and down');
  await ph.locator('.aur-gpr').nth(3).locator('[data-gp=off]').tap(); ok((await plan(ph, key0)).L.length === 4, 'one can be taken off');
  ok(await ph.evaluate(() => document.activeElement.dataset.gp === 'undo'), '... with "Put back" next for a keyboard'); await ph.locator('[data-gp=undo]').tap(); ok(JSON.stringify((await plan(ph, key0)).L) === JSON.stringify(P2.L), '... and put back where it was');
  // what it adds up to
  const rows = ph.locator('.aur-gpr'), price = async (i, t, s) => { await rows.nth(i).locator('[data-gpi=t]').fill(t); await rows.nth(i).locator('[data-gpi=s]').fill(s); };
  for (let i = 0; i < 5; i++) await price(i, '2', '3');
  ok(/\$10\.0M of \$/.test(await text(ph, '#aur-gps')) && /Leaves \$/.test(await text(ph, '#aur-gps')), 'the plan adds up as it\'s typed ($10.0M for 5 at $2.0M), and what that leaves');
  await price(0, String(T.budget / 100), String(T.budget / 100 + 1)); await rows.nth(0).locator('[data-gpi=s]').blur();
  await until(ph, () => /Not covered/.test(document.querySelector('#aur-gpl').textContent));
  let s = await text(ph, '#aur-gps'); ok(/\$8\.0M over your cap space/.test(s) && /Not covered/.test(await text(ph, '#aur-gpl')), 'too much money for one: how far over, and who it no longer covers');
  await price(0, '14', '15'); ok(/Your target is over the|through 20/.test(await text(ph, '.aur-gpr >> nth=0')), 'and a target over what the team can bid is marked');
  await price(0, '5', '4'); ok(/Your stop is under your target/.test(await text(ph, '.aur-gpr >> nth=0')), 'a stop under the target is pointed out');
  await price(0, '4', '5.2'); await ph.locator('[data-gpi=B][data-ap=G]').fill('1'); await ph.locator('[data-gpi=B][data-ap=G]').blur();
  const gl = /Goalies: \$([\d.]+)M over/.exec(await text(ph, '#aur-gpb'));
  const gw = await ph.evaluate((k) => { const s2 = DPA.create(DP.AU.hqSetup(), Date.now()), t = k.split('_').pop(); return DP.U.store.get(k).L.filter((x) => s2.pool[x.id].pos === 'G').reduce((x, y) => x + DPA.payFor(s2, t, y.id, y.t), 0); }, key0 + '_' + T.t);
  ok(gl && Math.round(gl[1] * 100) === gw - 100, 'a budget by position: ' + (gl ? gl[0] : 'the goalies'));
  const many = await ph.evaluate((x) => { const s2 = DPA.create(DP.AU.hqSetup(), Date.now()), k = 'aur_plan_' + s2.id + '_' + x.t, p = DP.U.store.get(k), was = JSON.stringify(p); Object.keys(s2.pool).slice(-(x.spots + 1)).forEach((id) => p.L.push({ id, n: s2.pool[id].n, t: 100, s: null })); DP.U.store.set(k, p); window.dispatchEvent(new StorageEvent('storage', { key: 'dp_' + k })); const o = document.querySelector('#aur-gps').innerText; DP.U.store.set(k, JSON.parse(was)); window.dispatchEvent(new StorageEvent('storage', { key: 'dp_' + k })); return o; }, T);
  ok(/more players than you have spots for/.test(many), 'more targets than open spots is said in words');
  ok(await fits(ph), 'the page fits a phone');
  ok(await ph.evaluate(() => [...document.querySelectorAll('#main input, #main button, #main select')].every((x) => (x.getAttribute('aria-label') || x.textContent || (x.labels && x.labels[0] && x.labels[0].textContent) || '').trim().length > 1 || x.offsetParent === null)), 'every button and box has a name a screen reader can say');
  const mine = await plan(ph, key0), n0 = mine.L[0].n, n1 = mine.L[1].n;
  // on paper: a page of its own with the prices as typed (boxes to type in don't print), and the page as it was afterwards
  await ph.emulateMedia({ media: 'print' }); await ph.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  const pp = await ph.evaluate(() => { const o = document.querySelector('.aur-paper'), v = (e) => !!e && e.getClientRects().length > 0; return { on: v(o), t: o.innerText.replace(/\s+/g, ' '), rows: o.querySelectorAll('.aur-ppl tbody tr').length, one: o.querySelector('.aur-ppl tbody tr').innerText.replace(/\s+/g, ' '), rest: v(document.querySelector('.aur-gpg')) || v(document.querySelector('#aur-gpn')), lists: [...o.querySelectorAll('.aur-prest ul')].map((x) => x.children.length) }; });
  ok(pp.on && !pp.rest && pp.rows === mine.L.length && pp.one.includes(n0) && /\$4\.0M \$5\.2M/.test(pp.one), 'on paper: the list with the prices as typed, and nothing else of the page');
  ok(/Went to For/.test(pp.t) && /Budget by position/.test(pp.t) && pp.lists.length === 3 && pp.lists.every((x) => x > 3) && !/undefined|NaN/.test(pp.t), '... with room to write, the budget and the best of the rest by position');
  // a long plan still fits one page: fewer of the rest (Chromium only: the others can't write a PDF)
  const page19 = await ph.evaluate((t) => { const s2 = DPA.create(DP.AU.hqSetup(), Date.now()), k = 'aur_plan_' + s2.id + '_' + t, p = DP.U.store.get(k), was = JSON.stringify(p), has = p.L.map((x) => x.id); window.__was = [k, was]; Object.keys(s2.pool).filter((id) => has.indexOf(id) < 0 && !s2.pool[id].out).slice(0, 19 - p.L.length).forEach((id) => p.L.push({ id, n: s2.pool[id].n, t: 100, s: null })); DP.U.store.set(k, p); window.dispatchEvent(new StorageEvent('storage', { key: 'dp_' + k })); window.dispatchEvent(new Event('beforeprint')); return document.querySelectorAll('.aur-ppl tbody tr').length; }, T.t);
  // (on both papers, and in the widest letters around: a printer's computer has its own)
  const wide = await ph.addStyleTag({ content: '.aur-paper, .aur-paper * { font-family: "DejaVu Sans", Verdana, sans-serif !important }' }); let sheets = 1;
  for (const format of ['Letter', 'A4']) sheets = Math.max(sheets, await ph.pdf({ format }).then((x) => (x.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length, () => 1)); await wide.evaluate((x) => x.remove());
  ok(page19 === 19 && sheets === 1, '... 19 players on one page (' + page19 + ', ' + sheets + ')');
  await ph.evaluate(() => { DP.U.store.set(__was[0], JSON.parse(__was[1])); window.dispatchEvent(new StorageEvent('storage', { key: 'dp_' + __was[0] })); });
  await ph.evaluate(() => window.dispatchEvent(new Event('afterprint'))); await ph.emulateMedia({ media: null });
  ok(await ph.evaluate(() => { window.__pr = 0; window.print = () => { window.__pr++; }; return !document.querySelector('.aur-paper').getClientRects().length; }), '... and only on paper'); await ph.locator('[data-gp=print]').tap(); ok(await until(ph, () => window.__pr === 1), '"Print this plan" opens the print window');

  // ---- the auction is set up; the same phone signs in: the plan is there
  const cm = await mk('cm');
  await cm.goto(URL0 + '/#/auction-setup?setup=1'); await cm.waitForSelector('#aur-sf'); await cm.waitForFunction(() => document.querySelector('#aur-surl').value);
  await cm.fill('#aur-skey', key); await cm.fill('#aur-scp', 'commish-pass-1'); await cm.click('#aur-sf button.btn.primary'); await cm.waitForSelector('.aur-pw');
  const pws = await cm.$$eval('.modal-body tr, #modal-body tr', (rs) => rs.map((r) => [r.cells[0].textContent.trim(), r.cells[1].textContent.trim()])); await cm.click('text=Done');
  const act = (pg, a) => pg.evaluate((x) => DP.AU.act(x), a), pw = (n) => pws.find((x) => x[0] === n)[1];
  await ph.evaluate(() => { location.hash = '#/auction-setup'; }); await ph.waitForSelector('#aur-lt');
  await ph.selectOption('#aur-lt', T.t); await ph.fill('#aur-lp', pw(T.name)); await ph.click('#aur-lf2 button'); await ph.waitForFunction(() => DP.AU.live === 'live');
  await go(ph, 'auction-plan', '.aur-gpr');
  ok(await rows.count() === 5 && await rows.nth(0).locator('[data-gpi=s]').inputValue() === '5.2' && /as it stands/.test(await text(ph, '#aur-gps')) && !/isn't open/.test(await text(ph, '#aur-gpn')), 'signed in to the real auction, the plan made before it is there');
  // on paper the team is called what the auction calls it, also a name the commissioner changed there
  const odd = 'Los Niños & "Co" <b>'; await act(cm, { type: 'cm.team', team: T.t, name: odd }); await until(ph, (x) => DP.AU.v.teams.some((t) => t.name === x), odd);
  await ph.evaluate(() => window.dispatchEvent(new Event('beforeprint'))); const hd = await ph.evaluate(() => { const h = document.querySelector('.aur-paper h2'); return h ? h.textContent : ''; }); await ph.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  ok(hd.startsWith(odd + ', '), 'on paper: the team\'s name in this auction, as it was typed: ' + hd); await act(cm, { type: 'cm.team', team: T.t, name: T.name }); await until(ph, (x) => DP.AU.v.teams.some((t) => t.name === x), T.name);
  // (no overnight stop, or nothing sells when this runs between midnight and 8 AM Eastern)
  const day = await act(cm, { type: 'cm.settings', patch: { sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } } }); if (!day.ok) console.log('  (overnight: ' + day.err + ')');
  const st = await act(cm, { type: 'cm.start' }); if (!st.ok) await act(cm, { type: 'cm.start', force: true });
  const R = await cm.evaluate((t) => { const S = DP.AU.state(); return S.teams.filter((x) => x.t !== t).sort((a, b) => DPA.capFor(S, b.t, '') - DPA.capFor(S, a.t, ''))[0]; }, T.t);
  const rv = await mk('rival'); await rv.goto(URL0 + '/#/auction-setup'); await rv.waitForSelector('#aur-lt');
  await rv.selectOption('#aur-lt', R.t); await rv.fill('#aur-lp', pw(R.name)); await rv.click('#aur-lf2 button'); await rv.waitForFunction(() => DP.AU.live === 'live');
  const lot = (pid) => cm.evaluate((p) => (DP.AU.v.lots.find((l) => l.pid === p) || {}).id, pid), bid = async (pg, pid, amt) => act(pg, { type: 'bid', lot: await lot(pid), amt });
  const sell = async (pid) => { const q = await act(cm, { type: 'cm.clock', lot: await lot(pid), secs: 1 }); if (!q.ok) console.log('  (clock: ' + q.err + ')'); return until(ph, (x) => DP.AU.v.done.some((d) => d.pid === x), pid); };
  const p0 = mine.L[0].id, p1 = mine.L[1].id;
  let r = await act(rv, { type: 'nominate', pid: p0, amt: 200 }); ok(r.ok, 'a rival puts the first target up' + (r.ok ? '' : ': ' + r.err));

  // ---- in the room
  await go(ph, 'auction-room', '.aur-lot'); const card = cardOf(ph, n0), line = card.locator('.aur-gpc');
  ok(/Your plan: target \$4\.0M, stop at \$5\.2M/.test(await line.innerText()) && !(await line.getAttribute('class')).match(/warn|bad/), 'on the card: "' + (await line.innerText()).trim() + '"');
  ok(new RegExp('Next: ' + n0).test(await text(ph, '.aur-gps')), 'and one line above the players says who is next in the plan');
  ok(await fits(ph), 'the room still fits the phone');
  // (the room ignores a tap on a card that changed in the last 1.5 s)
  const lead = (t) => until(ph, (x) => DP.AU.v.lots[0].by === x, t), settled = () => ph.waitForFunction(() => Date.now() - (DP.AU.lotMoved[DP.AU.v.lots[0].id] || 0) > 1550), quick = async () => { await settled(); await card.locator('.aur-quick').tap(); return lead(T.t); }, isUp = async (amt) => { const q = await bid(rv, p0, amt); if (!q.ok) console.log('  (rival: ' + q.err + ')'); return lead(R.t); };
  dialogs.length = 0; await quick(); await isUp(400); await until(ph, () => /past your \$4\.0M target/.test((document.querySelector('.aur-gpc') || {}).textContent || ''));
  ok(/warn/.test(await line.getAttribute('class')) && /stop at \$5\.2M/.test(await line.innerText()), 'past the target it turns amber: "' + (await line.innerText()).trim() + '"');
  ok(await quick() && dialogs.length === 0, 'a bid under the stop isn\'t asked about');
  await isUp(520); await until(ph, () => /past the \$5\.2M you planned to stop at/.test((document.querySelector('.aur-gpc') || {}).textContent || ''));
  ok(/bad/.test(await line.getAttribute('class')), 'past the stop it turns red: "' + (await line.innerText()).trim() + '"');
  accept = false; await settled(); await card.locator('.aur-quick').tap(); await ph.waitForTimeout(300);
  ok(dialogs.length === 1 && /past the \$5\.2M you planned to stop at/.test(dialogs[0]) && await ph.evaluate((x) => DP.AU.v.lots[0].by === x, R.t), 'a bid past the stop asks first, and "no" sends nothing');
  accept = true; await quick(); await isUp(560);
  ok(await quick() && dialogs.length === 2, 'after a yes, the next bid on the same player goes straight through');
  await isUp(600); await sell(p0);
  // ---- lost, then the next
  await until(ph, () => /went to/.test((document.querySelector('.aur-gps') || {}).textContent || ''));
  s = await text(ph, '.aur-gps'); ok(s.indexOf(n0 + ' went to ' + R.name + ' for $6.0M') > 0 && s.indexOf('Next: ' + n1) > 0, 'sold to someone else: "' + s.trim() + '"');
  await go(ph, 'auction-plan', '.aur-gpz');
  ok(new RegExp('went to ' + R.name + ' for \\$6\\.0M').test(await text(ph, '#aur-gpn')) && /past your \$5\.2M stop/.test(await text(ph, '.aur-gpz')) && await rows.count() === 4, 'My plan says who won and for how much, and moves on');
  await rows.nth(0).locator('[data-gp=nom]').tap(); await ph.waitForSelector('#modal-bg.open'); await ph.keyboard.press('Escape');
  await act(ph, { type: 'nominate', pid: p1, amt: 100 }); await sell(p1);
  await until(ph, () => /You won/.test(document.querySelector('#aur-gpn').textContent));
  ok(/Yours for \$1\.0M/.test(await text(ph, '.aur-gpz')) && /under your \$2\.0M target/.test(await text(ph, '.aur-gpz')), 'one won is counted as won, against its target');
  // ---- the Market page adds and takes off
  await go(ph, 'auction-market', '[data-gpadd]'); const mb = ph.locator('[data-gpadd][aria-pressed=false]').first(), mid = await mb.getAttribute('data-gpadd'); await mb.tap();
  P = await plan(ph, key0); ok(P.L.some((x) => x.id === mid) && await ph.locator(`[data-gpadd="${mid}"]`).getAttribute('aria-pressed') === 'true' && await fits(ph), 'the Market page adds a target with one tap');
  const sid = await ph.evaluate((ids) => { const id = Object.keys(DP.AU.pool).find((x) => !DP.AU.pool[x].out && ids.indexOf(x) < 0); DP.AU.wantToggle(id); return id; }, P.L.map((x) => x.id));
  await go(ph, 'auction-plan', '[data-gp=star]'); await ph.locator('[data-gp=star]').tap(); ok((await plan(ph, key0)).L.pop().id === sid, 'the ★ list goes in with one tap');
  // ---- the browser's own text at 200%: every row's arrows and ✕ on the screen, and the words in the bottom bar whole
  if (!process.env.DP_BROWSER || /^(chromium|http)$/.test(process.env.DP_BROWSER)) {   // (only Chrome lets a test change its text size)
  const cdp = await ph.context().newCDPSession(ph); await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } }); const wide = await ph.addStyleTag({ content: '* { font-family: "DejaVu Sans", Verdana, sans-serif !important; }' }); await ph.waitForTimeout(200);   // (a font wider than most phones' own)
  const big = await ph.evaluate(() => [Math.max(...[...document.querySelectorAll('.aur-gpr .btn, .aur-gpr input')].map((x) => Math.round(x.getBoundingClientRect().right))) - document.documentElement.clientWidth, [...document.querySelectorAll('.aur-tabs a, .aur-tabs button')].filter((x) => x.getClientRects().length && x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent)]);
  ok(await fits(ph) && big[0] <= 0 && !big[1].length, 'with text at 200% My plan still fits the phone, buttons and bottom bar too (' + JSON.stringify(big) + ')'); await cdp.send('Page.setFontSizes', { fontSizes: { standard: 16, fixed: 13 } }); await wide.evaluate((x) => x.remove()); await ph.waitForTimeout(100);
  }
  // ---- a price being typed isn't lost when the room changes
  await go(ph, 'auction-plan', '.aur-gpr'); const typing = rows.nth(0).locator('[data-gpi=t]'); await typing.fill('2.'); await act(rv, { type: 'nominate', pid: mid, amt: 100 }); await ph.waitForTimeout(500);
  ok(await typing.inputValue() === '2.' && await typing.evaluate((x) => x === document.activeElement), 'a half-typed price survives a change in the room'); await typing.fill('2'); await typing.blur();

  // ---- a second device: the code; and the practice room's own copy
  await ph.evaluate(() => { document.querySelector('#aur-gpmv').open = true; }); await ph.locator('[data-gp=copy]').tap();
  const code = await ph.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  const pc = await mk('second'); await pc.goto(URL0 + '/#/auction-plan?team=' + T.t); await pc.waitForSelector('#aur-gpc', { state: 'attached' }); await pc.evaluate(() => { document.querySelector('#aur-gpmv').open = true; });
  await pc.fill('#aur-gpc', code.slice(0, 40)); await pc.press('#aur-gpc', 'Enter'); ok(await plan(pc, key0) === null, 'half a code is refused');
  dialogs.length = 0; await pc.fill('#aur-gpc', 'My plan: ' + code); await pc.press('#aur-gpc', 'Enter'); await pc.waitForSelector('.aur-gpr');
  const strip = (p) => JSON.stringify([p.L.map((x) => [x.id, x.n, x.t, x.s]), p.B]), real = await plan(ph, key0); ok(/^PLAN1\./.test(code) && strip(await plan(pc, key0)) === strip(real) && !dialogs.length, 'the code carries the whole plan to a second device');
  await pc.evaluate((t) => { DP.AU.practice(t, { openSecs: 600 }); location.hash = '#/auction-plan'; }, T.t); await until(pc, () => /practice room/.test((document.querySelector('#aur-gpn') || {}).textContent || ''));
  ok(/shows your real plan/.test(await text(pc, '#aur-gpn')), 'the practice room starts from the real plan'); await pc.locator('.aur-gpr').nth(0).locator('[data-gpi=t]').fill('9'); await pc.locator('.aur-gpr').nth(0).locator('[data-gpi=t]').blur();
  ok(strip(await plan(pc, key0)) === strip(real) && (await plan(pc, 'aur_plan_practice')).L.some((x) => x.t === 900), 'and a change there leaves the real one alone');

  // ---- private
  const words = [code.slice(0, 30), 'PLAN1', 'aur_plan', '"s":' + 520, 'stop at'], leak = sent.filter((x) => words.some((w) => decodeURIComponent(x.replace(/%(?![0-9a-f]{2})/gi, '%25')).indexOf(w) >= 0));
  const quiet = mine.L.slice(2).map((x) => x.id), posts = sent.filter((x) => /^(phone|second) POST/.test(x)); ok(posts.length > 3 && !posts.some((x) => quiet.some((id) => x.indexOf(id) >= 0)), 'the targets not bid on are never named in anything this manager\'s devices send (' + posts.length + ' messages)');
  ok(sent.length > 50 && leak.length === 0, 'nothing about the plan in any of ' + sent.length + ' requests' + (leak.length ? ': ' + leak[0].slice(0, 200) : ''));
  const files = fs.readdirSync(DIR, { recursive: true }).map((f) => path.join(DIR, String(f))).filter((f) => fs.statSync(f).isFile() && !/\.gz$/.test(f)).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  ok(!/aur_plan|PLAN1/.test(files) && !await rv.evaluate(() => Object.keys(localStorage).some((k) => /aur_plan/.test(k))), 'nor in the server\'s records, nor on a rival\'s device');
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 5).join(' | ') : ''));
  await browser.close(); srv.kill(); await new Promise((r2) => srv.once('exit', r2));
  fs.rmSync(SP, { recursive: true, force: true });
  console.log((fail ? '❌' : '✅') + ' My plan in the browser: ' + pass + ' checks passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); if (proc) proc.kill(); process.exit(1); });
