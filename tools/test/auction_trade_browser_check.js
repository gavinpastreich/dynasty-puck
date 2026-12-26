// node tools/test/auction_trade_browser_check.js   (needs Playwright; PORT=8846 by default)
// "Enter a trade" (docs/AUCTION_ROOM.md, "A trade while the auction is on"), from the commissioner's form to every page that has to agree
// with it: both teams now and after before the button, "do it anyway", the two managers told, the history, Teams & cap, My team, Results,
// Enter on Fantrax, the plan page, the recap, the contract sheet, and taking it back. The form on a phone too.
const onAsk = require('./ask_kit');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path'), X = require('./auction_bots.js');
const REPO = path.resolve(__dirname, '../..'), SP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dp-auction-trade-'));
const SHOTS = process.env.SHOTS_DIR || SP, DIR = path.join(SP, 'data'); fs.mkdirSync(DIR);
const PORT = +process.env.PORT || 8846, URL0 = 'http://localhost:' + PORT, PHONE = { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true };
let pass = 0, fail = 0, proc = null;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
(async () => {
  const srv = spawn('node', [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '200'], { stdio: ['ignore', 'pipe', 'pipe'] });
  proc = srv; let out = ''; srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 300 && !/SETUP KEY: \S+/.test(out); i++) await new Promise((r) => setTimeout(r, 100));
  if (!/SETUP KEY: /.test(out)) throw new Error('the auction server did not start: ' + (out.slice(-500) || 'it said nothing in 30 seconds'));
  const call = async (p, tok, b) => { const r = await fetch(URL0 + p, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(b) }); return r.json(); };
  const doc = X.setupNext(); Object.assign(doc.settings, { name: 'Trade check', openSecs: 24 * 3600, extSecs: 3600, nomPerTeam: 4, startAt: 0, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } });
  const su = await call('/api/setup', null, { key: /SETUP KEY: (\S+)/.exec(out)[1], setup: doc, commishPassword: 'commish-pass-1' }); if (!su.ok) throw new Error(su.err);
  const must = async (tok, a) => { const r = await call('/api/act', tok, { a }); if (!r.ok) ok(false, 'expected to go through: ' + JSON.stringify(a) + ': ' + r.err); return r; };

  const browser = await chromium.launch(), errs = [];
  const sign = async (t, o) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }, o || {})), pg = await ctx.newPage(), who = t || 'commissioner'; if (process.env.DP_WIDE) await ctx.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'body, body * { font-family: "DejaVu Sans", Verdana, sans-serif !important; }'; document.head.appendChild(s); })); pg.setDefaultTimeout(12000); pg.asked = []; pg.yes = true;
    pg.on('console', (m) => { if (m.type() === 'error' && !/live-data/.test(m.location().url) && !/status of 40\d/.test(m.text())) errs.push(who + ': ' + m.text()); }); pg.on('pageerror', (e) => errs.push(who + ' pageerror: ' + e.message));
    onAsk(pg, (d) => { pg.asked.push(d.message()); if (pg.yes) d.accept(d.defaultValue()); else d.dismiss(); });
    await pg.addInitScript(() => { window.__or = []; new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeName === 'DIALOG' && n.classList.contains('ask')) setTimeout(() => window.__or.push(!!n.querySelector('[value="ok"].primary')), 0); }))).observe(document, { childList: true, subtree: true }); });
    await pg.addInitScript(() => { window.__t = []; new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { const e = n.nodeType === 1 ? n : n.parentElement; if (e && e.closest && e.closest('#toast')) window.__t.push(e.textContent); }))).observe(document, { childList: true, subtree: true }); });
    await pg.goto(URL0 + '/#/auction-setup'); await pg.waitForSelector('#aur-lt'); await pg.selectOption('#aur-lt', t || '*commish*'); await pg.fill('#aur-lp', t ? su.passwords[t] : 'commish-pass-1'); await pg.click('#aur-lf2 button'); await pg.waitForFunction(() => window.DP && DP.AU && DP.AU.live === 'live'); return pg;
  };
  const go = async (pg, r, sel) => { await pg.evaluate((x) => { location.hash = '#/' + x; }, r); await pg.waitForSelector(sel); await pg.waitForTimeout(150); };
  const until = (pg, fn, arg) => pg.waitForFunction(fn, arg, { timeout: 8000 }).then(() => true, () => false), text = (pg, sel) => pg.locator(sel).first().innerText().then((x) => x.replace(/\s+/g, ' '));
  const shot = (pg, n) => pg.screenshot({ path: path.join(SHOTS, 'trade-' + n + '.png') });

  // two teams with cap space and a contract to give
  const cm = await sign(null), pick = await cm.evaluate((V) => {
    const v = DP.AU.v, A = DPA, S = DP.AU.state(), T = v.teams.map((x) => ({ t: x.t, name: x.name, money: x.money, spots: x.spotsLeft, own: A.tradable(S, x.t).filter((y) => y.sp && y.a > 100 && !A.call(S, y.p)) })).filter((x) => x.money > 2500 && x.spots > 3 && x.own.length > 2).sort((a, b) => b.money - a.money);
    const F = Object.values(DP.AU.pool).filter((p) => !p.out).sort((a, b) => (V[b.id] || 0) - (V[a.id] || 0)).map((p) => ({ id: p.id, n: p.n })); return { T: T.slice(0, 3), F: F.slice(0, 8) };
  }, require('./auction_bots').prices());
  const [ta, tb, tc] = pick.T, [w1, w2, up] = pick.F, k1 = ta.own[0], k2 = tb.own[tb.own.length - 1];
  const a = await sign(ta.t), b = await sign(tb.t, PHONE), TR = '#aur-trd';

  console.log('before the auction opens');
  await go(cm, 'auction-admin', TR); ok(!await cm.$eval(TR, (d) => d.open) && !await cm.$('#aur-trf'), 'one closed line in the Teams card: ' + await text(cm, TR + ' summary'));
  await cm.click(TR + ' summary'); await cm.waitForSelector(TR + ' [data-cm=sync]'); ok(/count twice/.test(await text(cm, '#aur-tr')) && !await cm.$('#aur-trf'), 'before the start there is no form, but the way to do it: ' + await text(cm, '#aur-tr')); await shot(cm, 'before');
  await must(su.token, { type: 'cm.start', force: 1 }); await must(su.token, { type: 'cm.assign', pid: w1.id, team: ta.t, amt: 600 }); await must(su.token, { type: 'cm.assign', pid: w2.id, team: tb.t, amt: 300 });
  const atok = (await call('/api/login', null, { team: ta.t, password: su.passwords[ta.t] })).token, btok = (await call('/api/login', null, { team: tb.t, password: su.passwords[tb.t] })).token;
  await must(atok, { type: 'nominate', pid: up.id, amt: 100 });

  console.log('the form');
  const sel = (d, i) => TR + ' [data-tr="' + d + '"][data-i="' + i + '"]';
  ok(await until(cm, () => document.querySelector('#aur-trf')), 'once it opens, the form is there'); await cm.selectOption(sel('t', 0), ta.t); await cm.selectOption(sel('t', 1), tb.t);
  ok(!await cm.$(sel('t', 1) + ' option[value="' + ta.t + '"]') && /Pick both teams/.test(await text(cm, '#aur-trs')), 'the other list leaves out the first team; nothing said yet');
  const opts = await cm.$$eval(sel('p', 0) + ' option', (L) => L.map((o) => o.textContent)); ok(opts.some((x) => x.indexOf(w1.n + ' · $6.0M') === 0) && opts.some((x) => x.indexOf(k1.n) === 0), 'it gives what it has: the player won here and its contracts: ' + opts.slice(1, 3).join('; '));
  // the years beside a name are the contract's: what the cap sheet counts for the deal after it (est, from season ek on) is none
  { const bad = [], est = []; for (const t of [ta.t, tb.t]) { const o2 = await cm.evaluate((u) => { const S = DP.AU.state(), T = DPA.team(S, u); return DPA.tradable(S, u).filter((x) => x.a && !x.w).map((x) => { const r = T.cap.sheet.find((y) => y.id === x.p), ek = r.est && r.ek != null ? r.ek : 99; let e = -1; r.c.forEach((v, k) => { if (v && k < ek) e = k; }); return [x.p, ek < 99, e < 0 ? 'contract not signed yet' : ' through ' + DPA.season(S, e)]; }); }, t);
      const L = await cm.$$eval(sel('p', t === ta.t ? 0 : 1) + ' option', (l) => l.map((o) => [o.value, o.textContent])); o2.forEach((x) => { const h = L.find((y) => y[0] === x[0]); if (x[1]) est.push(h && h[1]); if (!h || !h[1].endsWith(x[2])) bad.push([h, x[2]]); }); }
    ok(!bad.length, 'the years beside a name end with his contract, ' + est.length + ' with a next one counted among them' + (est.length ? ' (' + est[0] + ')' : '') + (bad.length ? ': ' + JSON.stringify(bad.slice(0, 3)) : '')); }
  await cm.selectOption(sel('p', 0), w1.id); await cm.selectOption(sel('p', 0), k1.p); await cm.selectOption(sel('p', 1), k2.p); await cm.fill(sel('c', 0), '1.5'); await cm.fill(TR + ' [data-tr=n]', 'a 2028 2nd');
  await cm.click(TR + ' [data-tr=more][data-i="1"]'); await cm.waitForSelector(sel('c', 1) + '[data-j="1"]'); await cm.fill(sel('c', 1) + '[data-j="1"]', '2,5');
  const act = { type: 'cm.trade', sides: [{ t: ta.t, pids: [w1.id, k1.p], cap: [150] }, { t: tb.t, pids: [k2.p], cap: [0, 250] }], note: 'a 2028 2nd' };
  const look = await cm.evaluate((q) => { const A = DPA, L = A.tradeLook(DP.AU.state(), q); return { x: L.x, short: L.short, m: L.teams.map((t) => t.money.map(A.fmtM)), s: L.teams.map((t) => t.spots) }; }, act), said = await text(cm, '#aur-trp');
  ok(said.indexOf(look.x) === 0 && look.m.every((m) => said.indexOf(m[0] + ' → ' + m[1]) > 0) && look.s[0][0] + 1 === look.s[0][1] && said.indexOf(look.s[0].join(' → ')) > 0 && said.indexOf(look.s[1].join(' → ')) > 0, 'both teams now and after, before the button: ' + said); await shot(cm, 'form');
  // a bid somewhere else doesn't touch what's typed
  await must(btok, { type: 'bid', lot: await cm.evaluate((p) => DP.AU.v.lots.find((l) => l.pid === p).id, up.id), amt: 200 }); await cm.waitForTimeout(500);
  ok(await cm.inputValue(sel('c', 0)) === '1.5' && await cm.inputValue(TR + ' [data-tr=n]') === 'a 2028 2nd' && /Now → after/.test(await text(cm, '#aur-trp')), 'a bid comes in: what\'s typed stays, the numbers follow'); 
  const after = await cm.evaluate((q) => DPA.tradeLook(DP.AU.state(), q).teams.map((t) => [t.money[1], t.spots[1]]), act);
  await cm.evaluate(() => { window.__t = []; }); await cm.click('#aur-trk'); ok(await until(cm, () => document.querySelector('#aur-trh [data-trback]')), 'entered: ' + await text(cm, '#aur-trh'));
  ok(await cm.evaluate(([x, y, w]) => JSON.stringify([x, y].map((t) => { const r = DPA.room(DP.AU.state(), t); return [r.money, r.spotsLeft]; })) === w, [ta.t, tb.t, JSON.stringify(after)]), 'both teams are where the form said: ' + JSON.stringify(after));
  ok(!await cm.inputValue(sel('t', 0)) && !cm.asked.length, 'the form is empty again, and nothing was asked');

  console.log('everybody else');
  ok(await until(a, () => window.__t.some((x) => /The commissioner entered your trade: /.test(x))) && await until(b, () => window.__t.some((x) => /The commissioner entered your trade: /.test(x))), 'both managers are told');
  await go(a, 'auction-room', '#t-activity'); await a.click('#t-activity'); ok(await until(a, () => [...document.querySelectorAll('.aur-feed li.k-trade')].length === 1), 'in the room\'s own list: ' + await text(a, '.aur-feed li.k-trade'));
  await go(a, 'auction-teams?team=' + ta.t, '#aur-tp .card'); const pa = await text(a, '#aur-tp'); ok(pa.indexOf('Won and traded since: ' + w1.n + ' (now with ' + tb.name + ')') > 0 && !await a.$$eval('.aur-sheet tbody tr', (R, n) => R.some((r) => r.textContent.indexOf(n) >= 0), k1.n), 'Teams & cap: gone from the one team');
  ok(/before the auction, with the trades made since\./.test(await text(a, '#aur-tt')), '"Going in" says it counts the trades');
  await go(a, 'auction-teams?team=' + tb.t, '#aur-tp .card'); await a.waitForFunction((n) => document.querySelector('#aur-tp h2').textContent.indexOf(n) >= 0, tb.name).catch(() => {}); await a.evaluate((t) => { const x = document.querySelector('#aur-tt [data-team="' + t + '"]'); x.click(); }, tb.t); await a.waitForTimeout(200);
  const pb = await text(a, '#aur-tp'); ok(pb.indexOf('won by ' + ta.name + ', then a trade') > 0 && /From the auction/i.test(pb) && await a.$$eval('.aur-sheet tbody tr', (R, n) => R.some((r) => r.textContent.indexOf(n) >= 0), k1.n), 'and with the other, contract and all'); await shot(a, 'teams');
  // the contracts that aren't signed yet (an ELC or RFA decision, at the default) in "Contracts", season by season, against HQ's own numbers
  await a.evaluate((t) => document.querySelector('#aur-tt [data-team="' + t + '"]').click(), tc.t); await a.waitForTimeout(200); const pj = await a.evaluate((t) => { const E = DP.E, S = DP.AU.state(), n = Math.min(S.settings.caps.length, 6), o = []; for (let k = 0; k < n; k++) o.push((E.rosters[t] || []).filter((p) => !DPA.call(S, String(p.id)) && p.yStatus && !/^(contract|MNR)$/.test(p.yStatus[1 + k]) && typeof p.yCost[1 + k] === 'number').reduce((x, p) => x + Math.round(p.yCost[1 + k] * 100), 0));
    const r = document.querySelector('#aur-tp .aur-proj'); return { want: o.map((x) => x ? DPA.fmtM(x) : '–'), got: r ? [...r.cells].slice(1).map((c) => c.textContent) : [], says: r ? r.cells[0].textContent : '' }; }, tc.t);
  ok(pj.want.some((x) => x !== '–') && pj.got.join() === pj.want.join() && /not signed yet/.test(pj.says), 'its "Contracts" says how much of it isn\'t signed yet, by season: ' + pj.says + ' ' + pj.got.join(' ') + (pj.got.join() === pj.want.join() ? '' : ' (HQ: ' + pj.want.join(' ') + ')')); await shot(a, 'teams-projected');
  await go(b, 'auction-room?s=team', '#aur-mine table'); const my = await text(b, '#aur-mine'); ok(my.indexOf(w1.n + ' in a trade') > 0 && my.indexOf(w2.n) > 0, 'My team, on a phone');
  // what came and what went, and with whom, without opening the cap sheet
  const mt = await text(b, '#aur-mytr').catch(() => '(no trades part)'), ma = my.indexOf('You got'), mg = my.indexOf('You gave');
  ok(mt.indexOf('With ' + ta.name) === 0 && ma > 0 && mg > ma && [w1.n + ' ($6.0M)', k1.n, '$1.5M of '].every((x) => my.indexOf(x, ma) > ma && my.indexOf(x, ma) < mg) && [k2.n, '$2.5M of '].every((x) => my.indexOf(x, mg) > mg) && /Also: a 2028 2nd/.test(mt), '... with the trade: who it got and who it gave: ' + mt);
  ok(await b.evaluate(() => { const x = document.querySelector('#aur-mytr'); return !!x && x.scrollWidth <= x.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth; }), '... all of it inside the phone\'s width'); await b.evaluate(() => { document.querySelector('#toast').style.display = 'none'; document.querySelector('#aur-mytr').scrollIntoView({ block: 'center' }); }).catch(() => {}); await shot(b, 'mine');
  await go(a, 'auction-results', '.aur-res'); ok((await text(a, '.aur-res')).indexOf('then traded to ' + tb.name) > 0 && await a.$('#aur-ent .aur-ent') === null, 'Results: who won him, then who has him'); await shot(a, 'results');
  await a.selectOption('#aur-rt', tb.t); await a.waitForTimeout(150); ok((await text(a, '.aur-res')).indexOf(w1.n) > 0, 'found under either team');
  await go(b, 'auction-results', '.aur-res'); ok(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && (await text(b, '.aur-res')).indexOf('then traded to ' + tb.name) > 0, 'Results on a phone'); await shot(b, 'results-phone');
  await go(a, 'auction-log', '#aur-lt li'); ok(await a.$('#aur-lt li.k-trade') !== null, 'Every bid has it, without asking for the commissioner\'s changes'); await a.fill('#aur-fq', w1.n.split(' ').pop()); await a.waitForTimeout(150); ok(await a.$('#aur-lt li.k-trade') !== null, 'and by the player\'s name'); await a.fill('#aur-fq', ''); await a.selectOption('#aur-ft', tb.t); await a.waitForTimeout(150); ok(await a.$('#aur-lt li.k-trade') !== null, 'and under the other team');
  await go(a, 'auction-market', 'main .card'); await go(a, 'auction-plan', 'main .card'); await go(a, 'auction-recap', 'main .card'); ok(/Traded while it ran/i.test(await text(a, 'main')), 'How it went says there was a trade'); await shot(a, 'recap');

  console.log('Enter on Fantrax');
  await go(cm, 'auction-results', '#aur-ent .aur-tre'); const ent = '#aur-ent .aur-tre input'; ok(/Then the trades/.test(await text(cm, '#aur-ent')) && !await cm.isChecked(ent), 'the trade has its own box after the contracts: ' + await text(cm, '.aur-tre'));
  ok(await cm.evaluate(([n, t]) => [...document.querySelectorAll('#aur-ent .aur-ent')].some((d) => d.dataset.entt === t && d.textContent.indexOf(n) >= 0), [w1.n, ta.t]), 'the player is typed in for the team that won him'); await cm.locator('.aur-tre').scrollIntoViewIfNeeded(); await shot(cm, 'enter');
  await cm.click('.aur-tre label'); ok(await until(cm, () => DPA.tradeEntries(DP.AU.state())[0].ok), 'ticked'); 

  console.log('over the line, traded on, taken back');
  await go(cm, 'auction-admin', TR); if (!await cm.$eval(TR, (d) => d.open)) await cm.click(TR + ' summary'); await cm.waitForSelector('#aur-trf');
  const big = await cm.evaluate((t) => DPA.room(DP.AU.state(), t).money + 200, ta.t);
  await cm.selectOption(sel('t', 0), ta.t); await cm.selectOption(sel('t', 1), tb.t); await cm.fill(sel('c', 0), 'x'); ok(/Can't read "x"/.test(await text(cm, '#aur-trs')), 'an amount it can\'t read is said'); await cm.fill(sel('c', 0), String(big / 100));
  ok(/would then be \$2\.0M over its .* cap/.test(await text(cm, '#aur-trs')), 'a team it would leave over its cap is said before the button: ' + (await text(cm, '#aur-trs .callout'))); await shot(cm, 'over');
  // the same in a later season, which this auction allows with a warning: it was a red number and nothing in words
  const late = await cm.evaluate((t) => DPA.seasonRoom(DP.AU.state(), t, 1) + 355, ta.t); await cm.selectOption(sel('k', 0), '1'); await cm.fill(sel('c', 0), String(late / 100));
  ok(/would then be \$3\.55M over the \d{4}-\d\d cap\. That is allowed here/.test(await text(cm, '#aur-trs')), 'over a later season\'s cap: said too: ' + await text(cm, '#aur-trs')); await shot(cm, 'over-later');
  await cm.fill(sel('c', 0), String((late - 355) / 100)); ok(!await text(cm, '#aur-trs'), 'all of that season\'s room is not over it');
  await cm.selectOption(sel('k', 0), '0'); await cm.fill(sel('c', 0), String(big / 100));
  cm.yes = false; await cm.click('#aur-trk'); await cm.waitForTimeout(400); ok(/^Do it anyway\?/.test(cm.asked[0]) && await cm.evaluate(() => DPA.tradesOn(DP.AU.state()).length) === 1, 'the button asks, and Cancel enters nothing: ' + cm.asked[0]);
  cm.yes = true; await cm.click('#aur-trk'); ok(await until(cm, () => DPA.tradesOn(DP.AU.state()).length === 2), 'do it anyway'); ok(await until(cm, () => document.querySelectorAll('#aur-trh [data-trback]').length === 2), 'both are listed');
  // it goes against a rule: its yes isn't the page's orange button (the ones before were, the plain questions still are)
  const or1 = await cm.evaluate(() => window.__or.slice(-2)); ok(or1.length === 2 && !or1[0] && !or1[1], '"Do it anyway" isn\'t the orange button: ' + or1.join());
  // a team over its cap: red, and in words, in Teams & cap, on its cap sheet and in the commissioner's list
  await go(a, 'auction-teams?team=' + ta.t, '#aur-tt [data-team="' + ta.t + '"]'); await a.waitForTimeout(200);
  const ov = (pg, f, x) => pg.evaluate(([f1, x1]) => { const e = new Function('t', 'return ' + f1)(x1), r = e && e.querySelector('.bad'); return r ? r.innerText.replace(/\s+/g, ' ') + (getComputedStyle(r).color !== getComputedStyle(document.querySelector('main')).color ? ', in red' : '') : e ? 'plain: ' + e.innerText : 'none'; }, [f, x]);
  const o3 = [await ov(a, 'document.querySelector(\'#aur-tt [data-team="\' + t + \'"]\').closest("tr").cells[2]', ta.t), await ov(a, 'document.querySelector("#aur-tp .aur-room").cells[1]', 0), await ov(cm, 'document.querySelector(\'[data-tb="\' + t + \'"]\').closest("tr").querySelector(".aur-tleft")', ta.t)];
  ok(o3.every((x) => x === '-$2.0M over the cap, in red'), 'a team over its cap: red, and in words, in Teams & cap, on its sheet and in the commissioner\'s list: ' + o3.join(' / ')); await shot(a, 'teams-over');
  // the player on to a third team: the first trade can't be taken back before that one
  await must(su.token, { type: 'cm.trade', sides: [{ t: tb.t, pids: [w1.id] }, { t: tc.t }], force: 1 }); ok(await until(cm, () => document.querySelectorAll('#aur-trh [data-trback]').length === 3), 'traded on to a third team'); cm.asked.length = 0;
  await cm.evaluate(() => { window.__t = []; }); await cm.click('[data-trback=T1]'); ok(await until(cm, (n) => window.__t.some((x) => x.indexOf(n + ' was traded again after that: take that trade back first') >= 0), w1.n) && !cm.asked.length, 'a trade under a later one: said, not asked');
  ok(await until(cm, (n) => document.querySelector('#aur-cd').textContent.indexOf(n) >= 0, tc.name) && !await cm.$('#aur-cd [data-ap="' + w1.id + '"]') && await cm.$('#aur-cd [data-ap="' + w2.id + '"]') !== null, 'his sale can\'t be corrected meanwhile, and says why');
  const left = () => cm.evaluate((L) => { const S = DP.AU.state(); return L.map((t) => S.settings.caps.map((c, k) => k ? DPA.seasonRoom(S, t, k) : DPA.room(S, t).money)); }, [ta.t, tb.t]); let was = null;
  for (const id of ['T3', 'T2', 'T1']) { was = await left(); const n = await cm.evaluate(() => DPA.tradesOn(DP.AU.state()).length); await cm.click('[data-trback=' + id + ']'); await cm.waitForFunction((k) => DPA.tradesOn(DP.AU.state()).length === k, n - 1).catch(() => ok(false, id + ' taken back')); }
  ok(/^Take this trade back\?/.test(cm.asked[0]) && cm.asked[2].indexOf(look.x) > 0, 'asked first, with what it was and what both teams then have: ' + cm.asked[2].replace(/\s+/g, ' '));
  // each season whose money changes, by name, with what the team then has in it
  const nowL = await left(), want = await cm.evaluate(([w, n]) => w.map((x, i) => x.map((v, k) => v === n[i][k] ? '' : DPA.fmtM(n[i][k]) + ' in ' + DPA.season(DP.AU.state(), k)).filter(Boolean)), [was, nowL]);
  ok(want.every((x) => x.length > 1 && x.every((y) => cm.asked[2].indexOf(y) > 0)), '... in every season it changes: ' + JSON.stringify(want));
  ok((await cm.evaluate(() => window.__or.slice(-3))).every(Boolean), 'taking back a trade that puts nobody over is a plain question, with the orange button');
  ok(await cm.evaluate(([x, y]) => DPA.holder(DPA.sale(DP.AU.state(), y)) === x, [ta.t, w1.id]) && !await cm.$('#aur-trh [data-trback]') && await cm.$('#aur-cd [data-ap="' + w1.id + '"]') !== null, 'all three back: he\'s with the team that won him, and his sale can be corrected again');
  await go(a, 'auction-room', '.aur-feed'); ok(await until(a, () => document.querySelectorAll('.aur-feed li.k-untrade').length === 3 && [...document.querySelectorAll('.aur-feed li.k-trade')].every((x) => x.classList.contains('undone'))), 'the history has every one struck out, and why it says so: ' + await text(a, '.aur-feed li.k-untrade'));

  console.log('on a phone');
  const ph = await sign(null, PHONE); await go(ph, 'auction-admin', TR); await ph.locator(TR + ' summary').scrollIntoViewIfNeeded(); await ph.tap(TR + ' summary'); await ph.waitForSelector('#aur-trf'); await ph.selectOption(sel('t', 0), tb.t); await ph.selectOption(sel('t', 1), ta.t); await ph.selectOption(sel('p', 0), w2.id); await ph.fill(sel('c', 1), '1');
  const wide = await ph.evaluate(() => [document.documentElement, ...document.querySelectorAll('#aur-trd .tbl-wrap')].filter((x) => x.scrollWidth > x.clientWidth).map((x) => (x.id || x.className || x.tagName) + ' ' + x.scrollWidth + ' > ' + x.clientWidth)); // (what sticks out, by name: the machine that sees it may be the only one with that browser)
  const stick = !wide.length ? [] : await ph.evaluate(() => { const W = document.documentElement.clientWidth, held = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return true; return false; }; return [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > W + 0.5 || e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).overflowX === 'visible' && r.left + e.scrollWidth > W) && !held(e); }).slice(-6).map((e) => e.tagName + (e.id ? '#' + e.id : '') + '.' + String(e.className.baseVal || e.className).split(' ').join('.') + ' ' + Math.round(e.getBoundingClientRect().left) + '-' + Math.round(e.getBoundingClientRect().right) + '/' + e.scrollWidth); });
  ok(!wide.length, 'no sideways scrolling, and both teams\' numbers in sight' + (wide.length ? ': ' + wide.concat(stick).join(', ') : ''));
  const edge = await ph.$$eval('.aur-trt tr', (R) => R.map((r) => [...r.querySelectorAll('.num')].map((c) => { const g = document.createRange(); g.selectNodeContents(c); return Math.round(g.getBoundingClientRect().left); }))); ok(edge.length > 1 && edge.every((x) => Math.abs(x[0] - edge[0][0]) < 2 && Math.abs(x[1] - edge[0][1]) < 2), 'each team\'s name stands over its own numbers: ' + JSON.stringify(edge)); await ph.evaluate(() => document.querySelector('#aur-trd').scrollIntoView()); await shot(ph, 'phone'); await ph.evaluate(() => document.querySelector('#aur-trp').scrollIntoView()); await shot(ph, 'phone2');
  // (text at 200%: a setting only Chromium lets a test change)
  const cdp = process.env.DP_BROWSER && process.env.DP_BROWSER !== 'chromium' ? null : await ph.context().newCDPSession(ph), size = async (n) => { if (!cdp) return; await cdp.send('Page.setFontSizes', { fontSizes: { standard: n, fixed: Math.round(n * 0.8) } }); await ph.waitForTimeout(150); }; await size(32);
  const off = await ph.evaluate(() => [...document.querySelectorAll('#aur-trd *')].filter((x) => { const r = x.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).map((x) => x.tagName + '.' + x.className + ' ' + (x.dataset.tr || '') + ' ' + Math.round(x.getBoundingClientRect().right))); await shot(ph, 'phone-200'); await size(16);
  ok(!off.length, 'with the browser\'s text at 200% nothing of the form is off the side' + (off.length ? ': ' + off.slice(0, 6).join(', ') : ''));
  await ph.tap(sel('x', 0)); await ph.waitForTimeout(200); ok(!await ph.$(sel('x', 0)) && await ph.inputValue(sel('c', 1)) === '1', 'a player taken out again'); await ph.selectOption(sel('p', 0), w2.id); await ph.locator('#aur-trk').scrollIntoViewIfNeeded(); await ph.tap('#aur-trk'); ok(await until(ph, () => DPA.tradesOn(DP.AU.state()).length === 1), 'entered from the phone');

  // the answers get lost on the way back: the trade is in, and once the page knows, the form is empty (a second tap would enter it twice)
  await go(cm, 'auction-admin', TR); if (!await cm.$eval(TR, (d) => d.open)) await cm.click(TR + ' summary'); await cm.waitForSelector('#aur-trf'); await cm.selectOption(sel('t', 0), ta.t); await cm.selectOption(sel('t', 1), tc.t); await cm.fill(sel('c', 0), '0.35');
  const n0 = await cm.evaluate(() => DPA.tradesOn(DP.AU.state()).length), lost = async (r) => { await r.fetch().catch(() => {}); await r.abort().catch(() => {}); }; await cm.route('**/api/**', lost); await cm.click('#aur-trk');
  ok(await cm.waitForFunction(() => /isn't sure your change got through/.test(window.__t.join()), null, { timeout: 30000 }).then(() => true, () => false), 'no answer: it says it isn\'t sure'); await cm.unroute('**/api/**', lost);
  ok(await cm.waitForFunction((n) => DPA.tradesOn(DP.AU.state()).length === n + 1 && document.querySelector('[data-tr=t][data-i="0"]').value === '', n0, { timeout: 20000 }).then(() => true, () => false), 'and the form is empty once the trade is there after all'); errs.splice(0, errs.length, ...errs.filter((x) => !/net::ERR_FAILED/.test(x)));
  // the same trade of cap space typed in two windows (players can't go twice, cap space could): the second one is asked first
  await cm.selectOption(sel('t', 0), tc.t); await cm.selectOption(sel('t', 1), ta.t); await cm.fill(sel('c', 1), '0.45'); await must(su.token, { type: 'cm.trade', sides: [{ t: ta.t, pids: [], cap: [45] }, { t: tc.t, pids: [] }], note: 'from the other window' });
  const trades = () => cm.evaluate(() => DPA.tradesOn(DP.AU.state()).length); await until(cm, (n) => DPA.tradesOn(DP.AU.state()).length === n, n0 + 2); const yes0 = cm.yes; cm.asked.length = 0; cm.yes = false; await cm.click('#aur-trk'); await cm.waitForTimeout(700);
  ok(/entered already/.test(cm.asked.join()) && await trades() === n0 + 2, 'the same cap space entered in another window: asked before it counts twice: ' + cm.asked.join().replace(/\s+/g, ' ')); cm.yes = true; if (await cm.inputValue(sel('t', 0))) await cm.click('#aur-trk'); ok(await until(cm, (n) => DPA.tradesOn(DP.AU.state()).length === n, n0 + 3), '... and a second one that is meant goes in');
  await cm.selectOption(sel('t', 0), tc.t); await cm.selectOption(sel('t', 1), ta.t); await cm.fill(sel('c', 1), '0.4'); cm.asked.length = 0; await cm.click('#aur-trk'); ok(await until(cm, (n) => DPA.tradesOn(DP.AU.state()).length === n, n0 + 4) && !cm.asked.length, 'another amount isn\'t asked about'); cm.yes = yes0;
  // a cap sheet left open on one device while the trade is entered on another: Save changes the box that was changed, no more
  const adj = () => cm.evaluate((t) => DP.AU.v.teams.find((x) => x.t === t).cap.adj.slice(0, 2), ta.t); await go(cm, 'auction-admin', '[data-tcap="' + ta.t + '"]'); await cm.evaluate((t) => document.querySelector('[data-tcap="' + t + '"]').click(), ta.t); await cm.waitForSelector('#aur-capf'); const adj0 = await adj();
  await must(su.token, { type: 'cm.trade', sides: [{ t: ta.t, pids: [], cap: [125] }, { t: tb.t, pids: [] }], force: 1 }); await until(cm, (n) => DP.AU.v.teams.find((x) => x.t === n[0]).cap.adj[0] === n[1], [ta.t, adj0[0] - 125]);
  await cm.fill('#aur-capf [data-cadj="1"]', '2'); await cm.click('#aur-capok'); await until(cm, () => !document.querySelector('#modal-bg.open')); ok(JSON.stringify(await adj()) === JSON.stringify([adj0[0] - 125, 200]), 'a cap sheet open meanwhile doesn\'t undo the trade: ' + JSON.stringify([adj0, await adj()]));

  // the leader's own max, over what a trade leaves him: it said "bids up to your limit, $1.5M now" on a player he led at $2.0M
  const lim = (n) => b.evaluate((p) => DPA.capFor(DP.AU.state(), DP.AU.me().t, p), up.id), upL = await cm.evaluate((p) => DP.AU.v.lots.find((l) => l.pid === p).id, up.id), card = '.aur-lot[data-l="' + upL + '"]';
  await must(btok, { type: 'max', pid: up.id, amt: Math.min(900, await lim()) }); await go(b, 'auction-room?s=up', card); ok(await until(b, (c) => /You lead/.test(document.querySelector(c).innerText) && /Your max: \$[\d.]+M$/m.test(document.querySelector(c).innerText), card), 'the leader\'s max, with room for it: ' + (await text(b, card + ' .aur-lb')));
  const give = await b.evaluate((p) => { const S = DP.AU.state(), t = DP.AU.me().t; return DPA.payFor(S, t, p, DPA.capFor(S, t, p)) - DPA.payFor(S, t, p, 150); }, up.id);   // (he may pay the hometown price)
  await must(su.token, { type: 'cm.trade', sides: [{ t: tb.t, pids: [], cap: [give] }, { t: tc.t, pids: [] }], force: 1 }); await until(b, (p) => DPA.capFor(DP.AU.state(), DP.AU.me().t, p) < 200, up.id); const l1 = await lim(), lt = await text(b, card + ' .aur-lb');
  ok(l1 < 200 && l1 >= 100 && lt.indexOf('(it can\'t go higher: your limit is $' + (l1 / 100).toFixed(l1 % 10 ? 2 : 1) + 'M now)') > 0, '... and once a trade puts his limit under his own bid: ' + lt); await shot(b, 'leader-limit');
  await must(atok, { type: 'bid', lot: upL, amt: 250 }); ok(await until(b, (n) => { const l = DP.AU.v.lots.find((x) => x.pid === n[0]); return l.by === n[1] && l.bid === 250; }, [up.id, ta.t]) && await until(b, (c) => /waiting/.test(document.querySelector(c).innerText), card), 'true: the next bid takes him, his max doesn\'t answer: ' + (await text(b, card)).slice(0, 260));

  const r = await call('/api/act', btok, { a: act }); ok(!r.ok && /commissioner/i.test(r.err), 'a manager can\'t send one: ' + r.err); await go(b, 'auction-admin', '#aur-elev'); ok(!await b.$(TR), 'and has no form for it');
  ok(!errs.length, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 5).join(' | ') : ''));
  await browser.close();
})().catch((e) => { console.error(e); fail++; }).finally(() => { if (proc) proc.kill(); console.log((fail ? '❌' : '✅') + ' auction trades: ' + pass + ' passed, ' + fail + ' failed' + (process.env.SHOTS_DIR ? '' : '  (screenshots in ' + SP + ')')); process.exit(fail ? 1 : 0); });
