// Multi-step user flows with expected outcomes (not just "no errors"):
//   PW_PATH=... node tools/test/flows_check.js
// The flows are split into 8 parts that don't depend on each other, run three at a time (all of them by default);
//   node tools/test/flows_check.js 3 runs part 3 alone.
const path = require('path');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const ROOT = process.env.DP_ROOT || path.join(__dirname, '..', '..'); // DP_ROOT: test a built site (e.g. _site/staging)
const URL = 'file://' + path.join(ROOT, 'index.html') + '#/';
const PARTS = 8, PART = +process.argv[2] || 0;
if (!PART) {
  const { spawn } = require('child_process'), todo = Array.from({ length: PARTS }, (_, i) => i + 1), res = [];
  const next = () => {
    const k = todo.shift(); if (!k) return Promise.resolve();
    return new Promise((done) => {
      const c = spawn(process.execPath, [__filename, String(k)], { stdio: ['ignore', 'pipe', 'pipe'] }); let out = '';
      c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
      c.on('exit', (code) => { process.stdout.write('== part ' + k + '\n' + out); const m = /(\d+)\/(\d+) flow checks passed/.exec(out); res.push({ k, code, a: m ? +m[1] : 0, b: m ? +m[2] : 0, died: !m }); done(); });
    }).then(next);
  };
  Promise.all([next(), next(), next()]).then(() => {
    const died = res.filter((r) => r.died).map((r) => r.k), bad = res.some((r) => r.code);
    console.log(res.reduce((x, r) => x + r.a, 0) + '/' + res.reduce((x, r) => x + r.b, 0) + ' flow checks passed in ' + PARTS + ' parts' + (died.length ? '; part ' + died.join(', ') + ' stopped before its end' : ''));
    process.exit(bad || died.length ? 1 : 0);
  });
}
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };

if (PART) (async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('dp_team')) localStorage.setItem('dp_team', JSON.stringify('ROO')); } catch (e) {} });
  await ctx.route('https://www.fantrax.com/**', (r) => r.abort());
  await ctx.route('https://api.github.com/**', (r) => r.abort());   // the live feed's fallback: no answer to file:// pages behind a proxy
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|live-data' from origin 'null' has been blocked by CORS/.test(m.text())) errs.push(m.text()); });   // (GitHub's answer without the header: over its hourly limit, or kept away from a page opened as a file)
  const go = async (r, w) => { await page.goto(URL + r); await page.waitForTimeout(w || 1200); };
  const q = (sel) => page.evaluate((s) => document.querySelectorAll(s).length, sel);
  const pickOpt = (sel, i) => page.evaluate(([s, i]) => { const e = document.querySelector(s); e.selectedIndex = i; e.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, i]);

  await go('home', 1500); // each part starts from a loaded page
  if (PART === 1) {
  // ---- Trade Machine: build, edit and read a trade
  await go('trade?t=ROO,SPG');
  await pickOpt('[data-add="ROO"]', 2); await page.waitForTimeout(900);
  await pickOpt('[data-add="SPG"]', 3); await page.waitForTimeout(900);
  ok(await q('#tr-cols .pl') === 2, 'trade: two assets added (one per side)');
  ok(await page.evaluate(() => /Team context/.test(document.querySelector('#tr-res').innerText)), 'trade: team-context card shown');
  // "In short", on top: one line per team that says the same as the numbers under it, and those the same as the cards below
  const short = await page.evaluate(() => { const c = document.querySelector('.tr-short'), n = (x) => parseFloat(x.replace('−', '-').replace('+', '')), rows = [...c.querySelectorAll('tbody tr')].map((r) => [...r.cells].map((d) => d.innerText.trim())), row = (k) => rows.find((r) => r[0].startsWith(k));
    const ctx = [...document.querySelectorAll('#tr-res .card')].find((x) => /^Team context/.test(x.querySelector('h2').innerText)), tot = [...ctx.querySelectorAll('tbody tr')].map((r) => r.cells[r.cells.length - 1].innerText.trim());
    const imp = [...document.querySelectorAll('#tr-res .card')].find((x) => /^Impact by team/.test(x.querySelector('h2').innerText)), hd = [...imp.querySelectorAll('th')].map((x) => x.innerText.trim()), it = [...imp.querySelectorAll('tbody tr')].map((r) => [...r.cells].map((d) => d.innerText.trim())), col = (k) => it.map((r) => r[hd.findIndex((x) => x.startsWith(k))]);
    return { li: [...c.querySelectorAll('li b')].map((x) => x.innerText), worth: row('Worth to the team').slice(1), tot, mkt: row('Trade value').slice(1), wins: row('Category').slice(1), net: col('Value in').map((x, i) => n(x) - n(col('Value out')[i])), dc: col('Δ'), bad: rows.length < 4, acts: !!c.querySelector('#tr-odds') && !!c.querySelector('#tr-share'), say: row('Worth to the team').slice(1).map((x) => n(x) > 0.55 ? 'Helps' : n(x) < -0.55 ? 'Costs' : Math.abs(n(x)) < 0.45 ? 'About' : null) }; });
  ok(!short.bad && short.acts && short.worth.join() === short.tot.join() && short.mkt.every((x, i) => Math.abs(parseFloat(x.replace('−', '-')) - short.net[i]) < 0.11) && short.wins.join() === short.dc.join(), 'trade: "In short" has the numbers of the cards below ' + JSON.stringify(short));
  ok(short.say.every((w, i) => !w || short.li[i].startsWith(w)), 'trade: "In short" says what its numbers say: ' + short.li.join(' | '));
  // its words against Team context: a rental changes this season and its salary, not the long term; a player for a pick does both. And the roster spots
  for (const kind of ['rental', 'pick']) {
    const a = await page.evaluate((k) => { const E = DP.E, p = E.P.filter((x) => x.gm && x.gm !== 'ROO' && x.r && (x.fs === 'A' || x.fs === 'R') && DP.pendingUFA(x)).sort((x, y) => y.WAR - x.WAR)[0], pk = E.picksOf('ROO').find((x) => x.round === 1); return { t: 'ROO,' + p.gm, a: 'p:' + p.id + '>ROO' + (k === 'pick' ? '|k:' + E.pickKey(pk) + '>' + p.gm : '') }; }, kind);
    await go('trade?t=' + encodeURIComponent(a.t) + '&a=' + encodeURIComponent(a.a));
    const r = await page.evaluate(() => { const n = (x) => parseFloat(x.replace('−', '-').replace('+', '')), c = document.querySelector('.tr-short'), ctx = [...document.querySelectorAll('#tr-res .card')].find((x) => /^Team context/.test(x.querySelector('h2').innerText)), hd = [...ctx.querySelectorAll('th')].map((x) => x.innerText.trim()), at = (k) => hd.findIndex((x) => x === k);
      const E = DP.E, lim = E.rosterLimit(), now = E.rosters.ROO.filter((p) => p.fs === 'A' || p.fs === 'R').length, li = [...c.querySelectorAll('li')].map((x) => x.innerText.replace(/\s+/g, ' '));
      return { li, late: [...ctx.querySelectorAll('tbody tr')].map((x) => n(x.cells[at('Later seasons')].innerText) + n(x.cells[at('Picks')].innerText)), full: now + 1 > lim, told: li.some((x) => /One player has to go: you would have/.test(x)), row: [...c.querySelectorAll('tbody tr')].some((x) => /^Active \+ Bench/.test(x.innerText) && x.innerText.includes((now + 1) + ' of ' + lim)) }; });
    ok(r.late.every((v, i) => (v > 0.6 ? /more long-term/ : v < -0.6 ? /less long-term/ : Math.abs(v) < 0.4 ? /^(?!.*long-term)/ : /./).test(r.li[i])), 'trade: a ' + kind + ': the long term in "In short" is Team context\'s ' + JSON.stringify(r.late) + ' ' + r.li.slice(0, 2).join(' | '));
    ok(r.row && r.told === r.full, 'trade: a ' + kind + ': the roster spot he needs is counted' + (r.told ? ', and who could go is named' : ''));
  }
  await page.click('#tr-odds'); await page.waitForSelector('.tr-short .tr-od', { timeout: 30000 }).catch(() => {});
  ok(await page.evaluate(() => { const r = [...document.querySelectorAll('.tr-short .tr-od')]; return r.length === 2 && r.every((x) => [...x.cells].slice(1).every((c) => /% → .*%|% about the same/.test(c.innerText))); }), 'trade: the odds before and after join the numbers on top');
  // an old link: a deal that went through says so, and so does a player who has moved on since
  const old = await page.evaluate(() => { const E = DP.E, p = E.rosters.SPG[0], q = E.rosters.TommyG10[0]; return { n: p.n, a: 'trade?t=ROO,SPG&a=' + encodeURIComponent('p:' + p.id + '>SPG'), m: q.n, b: 'trade?t=ROO,SPG&a=' + encodeURIComponent('p:' + q.id + '>SPG') }; });
  const says = () => page.evaluate(() => [...document.querySelectorAll('#main .callout')].map((x) => x.innerText).join(' '));
  await go(old.a); ok((await says()).includes('This deal has gone through: ' + old.n + ' is already on the team'), 'trade: the link of a deal that went through says so');
  await go(old.b); ok((await says()).includes(old.m + ' is on ') && /isn't the deal the link was made for/.test(await says()), 'trade: a link whose player has moved on says so');
  await go('trade?t=ROO,SPG'); await pickOpt('[data-add="ROO"]', 2); await page.waitForTimeout(900); await pickOpt('[data-add="SPG"]', 3); await page.waitForTimeout(900);
  await page.click('#tr-cols [data-rm]'); await page.waitForTimeout(900);
  ok(await q('#tr-cols .pl') === 1, 'trade: one click removes exactly one asset');
  await page.click('#tr-addteam'); await page.waitForTimeout(900);
  ok(await q('[data-team]') === 3, 'trade: third team added');
  await pickOpt('#tr-lens', 2); await page.waitForTimeout(900);
  ok(await q('input[data-lens]') === 4, 'trade: custom lens sliders');
  await page.evaluate(() => { const s = document.querySelector('input[data-lens="pick"]'); s.value = 3; s.dispatchEvent(new Event('change', { bubbles: true })); }); await page.waitForTimeout(900);
  ok(/pick=3/.test(await page.evaluate(() => location.hash)), 'trade: slider change kept in the link');
  await page.click('#tr-clear'); await page.waitForTimeout(900);
  ok(await q('#tr-cols .pl') === 0, 'trade: clear');

  // ---- Trade Machine: cap space as an asset (add, set the amount, legality, one-click fix)
  await go('trade?t=ROO,SPG');
  const space = () => page.evaluate(() => { const o = {}; ['ROO', 'SPG'].forEach((t) => { o[t] = DP.E.teamCap(t)[0].space; }); return o; });
  const sp0 = await space();
  await page.evaluate(() => { const e = document.querySelector('[data-add="ROO"]'); e.value = [...e.options].find((o) => o.value.indexOf('c:') === 0).value; e.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(900);
  ok(await q('#tr-cols input.capamt') === 1 && /c:1:ROO>SPG/.test(decodeURIComponent(await page.evaluate(() => location.hash))), 'trade: cap space added from the menu ($1.0M to start)');
  ok(await page.evaluate(() => ![...document.querySelector('[data-add="ROO"]').options].some((o) => o.value.indexOf('c:') === 0)), 'trade: one cap entry per sending team');
  await page.evaluate(() => { const i = document.querySelector('#tr-cols input.capamt'); i.value = '2.5'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await page.waitForTimeout(900);
  ok(/c:2\.5:ROO>SPG/.test(decodeURIComponent(await page.evaluate(() => location.hash))), 'trade: amount edit kept in the link');
  const capCells = await page.evaluate(() => { const t = [...document.querySelectorAll('#tr-res .card:not(.tr-short) table')].find((x) => /Cap space after/.test(x.innerText)); const i = [...t.querySelectorAll('th')].findIndex((h) => /Cap space after/.test(h.textContent)); return [...t.querySelectorAll('tbody tr')].map((r) => r.children[i].innerText); });
  const usd = (x) => +x.replace(/[^0-9.\-]/g, '');
  const shown = (want) => (Math.abs(want) >= 10 ? 0.051 : 0.0051) + 1e-9; // U.m shows 1 decimal from $10M up, 2 below
  ok(Math.abs(usd(capCells[0].split('(')[0]) - (sp0.ROO - 2.5)) <= shown(sp0.ROO - 2.5) && Math.abs(usd(capCells[1].split('(')[0]) - (sp0.SPG + 2.5)) <= shown(sp0.SPG + 2.5), 'trade: cap space after = before -/+ the cap sent (' + capCells.join(' | ') + ')');
  ok(await page.evaluate(() => /of which cap space/.test(document.querySelector('#tr-res').innerText) && !/Who wins when/.test(document.querySelector('#tr-res').innerText)), 'trade: cap shown in team context; no empty player chart');
  await go('trade?t=ROO,SPG&a=' + encodeURIComponent('c:60:ROO>SPG'));
  ok(await page.evaluate(() => /Not legal as built/.test(document.querySelector('#tr-res').innerText)), 'trade: sending more cap than a team has room for is flagged');
  await page.click('#tr-res .callout.bad a.btn'); await page.waitForTimeout(1200);
  ok(await page.evaluate(() => !/Not legal as built/.test(document.querySelector('#tr-res').innerText) && document.querySelectorAll('#tr-cols input.capamt').length === 2), 'trade: the one-click cap fix makes the deal legal');
  await page.evaluate(() => { const i = document.querySelector('#tr-cols input.capamt'); i.value = '0'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await page.waitForTimeout(900);
  ok(await q('#tr-cols input.capamt') === 1, 'trade: setting the amount to 0 removes the cap entry');
  await go('history', 1500); const few = await page.evaluate(() => { const n = document.querySelectorAll('#h-list .card').length; document.querySelector('#h-more').click(); return [n, document.querySelectorAll('#h-list .card').length, DP.league.trades.length, !document.querySelector('#h-more')]; });
  ok(few[0] === 6 && few[1] === few[2] && few[3], 'history: the newest six, the others at a click (' + few + ')');
  // (between two teams the sender is the other side of the card, so only a deal of three or more names it)
  ok(await page.evaluate(() => { const at = (min, max) => [...document.querySelectorAll('#h-list .card')].filter((c) => { const n = c.querySelectorAll('.tradecol').length; return n >= min && n <= max; }).map((c) => c.innerText.replace(/\s+/g, ' ')); return at(2, 2).some((t) => /Cap space \$[\d.]+M 2026-27 cap/.test(t)) && !at(2, 2).some((t) => /Cap space \$[\d.]+M from /.test(t)) && at(3, 9).some((t) => /Cap space \$[\d.]+M from [^·]+ · 2026-27 cap/.test(t)); }), 'history: this season\'s traded cap is listed, with its sender where there are three teams');
  const oneT = await page.evaluate(() => { const T = DP.league.trades, tr = T[Math.min(5, T.length - 1)], K = T.map(DP.tradeKey); return { own: new Set(K).size === K.length, k: DP.tradeKey(tr), href: DP.tradeHref(tr).slice(2), n: T.length }; });
  await go(oneT.href, 1500); await page.evaluate(() => { document.querySelector('#h-more') && document.querySelector('#h-more').click(); });
  const oneP = await page.evaluate((k) => { const box = document.querySelector('#h-one'); return { on: !!box && box.querySelectorAll('.card').length === 1 && box.getBoundingClientRect().top < 700, rest: document.querySelectorAll('#h-list .card').length }; }, oneT.k);
  ok(oneT.own && oneP.on && oneP.rest === oneT.n - 1, 'history: a trade opened from the feed stands on top, the others below');
  await go('feed?k=trade&days=all&view=all', 2500);
  ok(await page.evaluate(() => [...document.querySelectorAll('#main a')].some((a) => /history\?trade=/.test(a.getAttribute('href') || ''))), 'feed: a trade links to its own entry');

  // ---- Offseason Planner: decisions move the grid, next season's cap and the roster count; reset returns to the model
  {
    const T = await page.evaluate(() => DP.E.teams.find((t) => { const r = DP.planFor(t, {}).rows, has = (k) => r.some((x) => x.ch && x.ch.kind === k && x.ch.y === 1); return has('elc') && has('dec') && has('rebuy'); }));
    ok(!!T, 'planner: a team with an ELC to sign, a re-sign call and a UFA next summer (' + T + ')');
    await page.evaluate((t) => { DP.U.store.del('plan_' + t); DP.U.store.del('aur_plan_dp-' + DP.E.YEARS[1] + '_' + t); }, T);
    await go('offseason?team=' + encodeURIComponent(T), 1500);
    const PL = () => page.evaluate((t) => { const y = DP.planFor(t, DP.planOf(t), DP.myPlan.won(t)).yrs; return { space: y[1].space, n: y[1].n, space2: y[2].space, tile: document.querySelector('#os-body .stat .v').textContent, chg: document.querySelectorAll('select.plsel.chg').length, reset: !!document.querySelector('#pl-reset') }; }, T);
    // set the first select of a kind (summer 2027) to a value, or to the first value that isn't the model's call
    const setPlan = async (kind, val) => { const r = await page.evaluate(([kind, val]) => { const s = document.querySelector('select[data-plan][data-kind="' + kind + '"][data-y="1"]'); const v = val !== null ? val : [...s.options].map((o) => o.value).find((x) => x && x !== s.dataset.model); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); return { id: s.dataset.plan, v: v, model: s.dataset.model }; }, [kind, val]); await page.waitForTimeout(700); return r; };
    const cells = (id) => page.evaluate((id) => { const s = document.querySelector('table.plan [data-tocall="' + id + '"], table.plan [data-gpadd="' + id + '"]'); return [...s.closest('tr').querySelectorAll('td.yc')].map((c) => c.innerText.replace(/\s+/g, ' ').trim()); }, id);
    ok(await page.evaluate(() => { const c = [...document.querySelectorAll('table.plan td.yc')], rows = [...document.querySelectorAll('table.plan tbody tr')]; return c.length > 20 && c.every((x) => getComputedStyle(x).display === 'table-cell') && Math.max(...rows.map((r) => r.offsetHeight)) < 90; }), 'planner: each season is its own column (rows stay one line tall)');
    const p0 = await PL();
    ok(p0.chg === 0 && !p0.reset && await q('table.plan tbody tr') > 20, 'planner: starts on the model\'s calls, a row per player');
    ok(await page.evaluate((t) => { const c = DP.E.teamCap(t)[0], y = DP.planFor(t, {}).yrs[0]; return Math.abs(c.total - y.total) < 1e-6 && Math.abs(c.space - y.space) < 1e-6 && y.n <= 23; }, T), 'planner: 2026-27 matches the cap page and the Fantrax roster');
    const e1 = await setPlan('elc', '1'), c1 = await cells(e1.id), p1 = await PL();
    ok(c1.filter((x) => /ELC$/.test(x)).length === 1 && Math.abs(p1.space - p0.space) < 1e-6 && p1.chg === 1 && p1.reset, 'planner: a 1-year ELC shows one ELC season, same cap next season, and is marked as a change (' + c1.join(' | ') + ')');
    await setPlan('elc', '0'); const c2 = await cells(e1.id), p2 = await PL();
    ok(c2.indexOf('released') >= 0 && Math.abs(p2.space - (p0.space + 1.5)) < 1e-6 && p2.n === p0.n - 1, 'planner: releasing him frees $1.5M and a roster spot next season');
    ok(p2.tile === await page.evaluate((x) => (x < 0 ? '-' : '') + DPA.fmtM(Math.round(Math.abs(x) * 100)), p2.space), 'planner: the cap-space tile shows the plan (' + p2.tile + ')');
    const d1 = await setPlan('dec', null), p3 = await PL();
    ok(d1.v !== d1.model && Math.abs(p3.space - p2.space) > 0.01 && p3.chg === 2, 'planner: changing a re-sign call moves next season\'s cap (' + d1.model + ' -> ' + d1.v + ')');
    const b1 = await page.evaluate(() => { const b = [...document.querySelectorAll('table.plan [data-gpadd]')].find((x) => x.getAttribute('aria-pressed') === 'false'); b.click(); return b.dataset.gpadd; }); await page.waitForTimeout(700);
    const c4 = await cells(b1), p4 = await PL();
    ok(c4.some((x) => /auction$/.test(x)) && p4.n === p3.n + 1 && p4.space < p3.space && p4.tile === p3.tile, 'planner: a UFA put on the plan to win back adds a roster spot at his target price, and the money going into the auction stays what it is');
    await page.evaluate((id) => document.querySelector('table.plan [data-gpadd="' + id + '"]').click(), b1); await page.waitForTimeout(700);
    await page.click('#pl-reset'); await page.waitForTimeout(700);
    const p5 = await PL();
    ok(p5.chg === 0 && !p5.reset && Math.abs(p5.space - p0.space) < 1e-6 && p5.n === p0.n && Math.abs(p5.space2 - p0.space2) < 1e-6, 'planner: reset returns to the model\'s calls');
    await go('offseason?tab=league', 1500);
    ok(await q('#lg-cap tbody tr') === 14 && await q('#lg-exp tbody tr') === 14 && await q('#lg-ev tbody tr') > 5, 'planner: league outlook lists every team and next summer\'s contract events');
    // the whole table (one team can project the same space either way when it has no re-signs to make)
    const sp = () => page.evaluate(() => document.querySelector('#lg-cap tbody').innerText);
    const m1 = await sp(); await page.click('#os-body [data-mode="signed"]'); await page.waitForTimeout(900);
    ok(/mode=signed/.test(await page.evaluate(() => location.hash)) && await sp() !== m1, 'planner: "signed deals only" changes the outlook and is kept in the link');
    await page.click('#os-body [data-s="2"]'); await page.waitForTimeout(900);
    ok(await page.evaluate(() => document.querySelector('#os-body [data-s="2"]').classList.contains('on') && /2028/.test(document.querySelector('#lg-ev').closest('.card').innerText)), 'planner: summer picker switches the event list');
    await go('offseason?tab=dec', 1500);
    ok(await page.evaluate(() => /Decisions for summer 2027/.test(document.querySelector('#os-body').innerText) && document.querySelectorAll('#main .page-head').length === 1), 'planner: the summer-2027 tables live under their own tab');
    ok(await page.evaluate(() => { const S = DP.sheetCalls(); return !S.sheetOnly.length && !S.planOnly.length; }), 'planner: the decisions are the players on the contract sheet\'s own list');
    await go('offseason?tab=dec&team=', 1500);
    ok(await page.evaluate(() => { const n = DP.E.P.filter((p) => { const d = DP.E.nextDecision(p); return p.gm && d && d.y === 1; }).length, r = [...document.querySelectorAll('#os-dec tbody tr')]; return !n || (r.length === n && r.some((x) => /\dy \$/.test(x.innerText))); }), 'planner: every team\'s decisions, with the price of each contract length');
  }

  // ---- Trade Finder: both modes produce ranked results with an Open link into the machine
  await go('finder', 1000); await page.waitForFunction(() => document.querySelectorAll('.deal').length || /No deal of this size/.test((document.querySelector('#ds-out') || {}).innerText || ''), null, { timeout: 40000 }).catch(() => {});
  ok(await page.evaluate(() => document.querySelectorAll('.deal').length >= 1 || /No deal of this size/.test((document.querySelector('#ds-out') || {}).innerText || '')), 'finder: the best deals across the league');
  await go('finder?mode=give', 2500);
  ok(await q('#f-t tbody tr') >= 1, 'finder give: results'); // how many deals exist depends on the player and that night's values
  const href = await page.evaluate(() => (document.querySelector('#f-t a.btn') || {}).getAttribute && document.querySelector('#f-t a.btn').getAttribute('href'));
  await page.goto(URL + href.replace(/^#\//, '')); await page.waitForTimeout(1500);
  ok(await q('#tr-cols .pl') >= 2, 'finder → trade machine opens the deal');
  await go('finder?mode=get', 3000);
  ok(await page.evaluate(() => /Good for both|No one- or two-asset package/.test(document.querySelector('#f-out').innerText)), 'finder get: packages or a clear message');

  // ---- Signing sim: add / drop / remove / reset
  await page.evaluate(() => localStorage.removeItem('dp_sign_ROO'));
  await go('offseason?tab=try&team=ROO', 1500);
  { const L = () => page.evaluate(() => { const o = [...document.querySelectorAll('#g-fa option')], P = o.map((x) => DP.E.byId[x.value]); return { n: P.length, no: P.filter((p) => !p || !p.r || !(p.projGP > 0)).length, war: P.every((p, i) => !i || P[i - 1].WAR >= p.WAR), txt: o.length && o[0].textContent, first: document.querySelector('#g-fa').value }; });
    const a = await L(), nm = await page.evaluate(() => { const p = DP.E.P.filter((x) => !x.gm && !(x.r && x.projGP > 0))[0]; return p ? [p.n, p.id] : null; }); ok(a.n > 100 && !a.no && a.war, 'signing: the free agents with a projection, best first, none without NHL games between them ' + JSON.stringify(a));
    if (nm) { await page.fill('#g-fa-q', nm[0].toLowerCase()); const b = await L(); ok(b.n < 10 && b.first === nm[1] && !/WAR/.test(b.txt), 'signing: ... those by name ' + JSON.stringify(b)); await page.fill('#g-fa-q', 'zzzz'); await page.click('#g-fa-add'); await page.fill('#g-fa-q', ''); const c = await L(); ok(c.n === a.n && c.first === a.first && await page.evaluate(() => !document.querySelectorAll('#g-out [data-rm]').length), 'signing: ... a name nobody has adds nobody ' + JSON.stringify(c)); } }
  // the ranks it starts from are the Team Hub's (rest of the season): counted from week 1 they weren't, for six teams of seven (SV% 6th here, 11th there)
  { const r = await page.evaluate(() => [[...document.querySelectorAll('#g-out table tbody tr')].map((x) => x.cells[1].textContent).join(), DP.teamSummary().ROO.rank.map(DP.U.ord).join()]); ok(r[0] === r[1] && r[0], 'signing: the category ranks before are the Team Hub\'s ' + JSON.stringify(r)); }
  await page.click('#g-fa-add'); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => document.querySelectorAll('#g-out [data-rm]').length) === 1, 'signing: one FA added');
  await page.click('#g-drop-add'); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => document.querySelectorAll('#g-out [data-rm]').length) === 2, 'signing: one drop added');
  await page.click('#g-out [data-rm]'); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => document.querySelectorAll('#g-out [data-rm]').length) === 1, 'signing: remove one');
  const capTxt = await page.evaluate(() => document.querySelector('#g-out .stats').innerText);
  ok(/space/.test(capTxt) && !/NaN/.test(capTxt), 'signing: cap tile');
  await page.click('#g-reset'); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => document.querySelectorAll('#g-out [data-rm]').length) === 0, 'signing: reset');

  // ---- Draft Center: 2027 class (live board), a report, the news wire, risers/fallers windows
  await go('draft', 1800);
  ok(await q('#c27 tbody tr') >= 30 && await page.evaluate(() => /Tankathon/.test(document.querySelector('#dc-body').innerText)), 'draft: the 2027 class is listed from the live board');
  const firstName = await page.evaluate(() => document.querySelector('#c27 tbody tr a.plink').textContent);
  await page.evaluate(() => document.querySelector('#c27 tbody tr a.plink').click()); await page.waitForTimeout(600);
  ok(await page.evaluate((n) => { const m = document.querySelector('.qv-b a.btn.primary'); return !!m && m.closest('[role=dialog], dialog, .modal').innerText.includes(n); }, firstName), 'draft: a name opens his quick view');
  await page.evaluate(() => document.querySelector('.qv-b a.btn.primary').click()); await page.waitForTimeout(1200);
  ok(await page.evaluate((n) => document.querySelector('#main h1').textContent === n && /Tankathon rank/.test(document.querySelector('#main').innerText) && /League pick/.test(document.querySelector('#main').innerText), firstName), 'draft: ...and Full page his report (rank, production, league pick)');
  await page.goBack(); await page.waitForTimeout(1200);
  await page.click('#dc-body [data-w="30"]'); await page.waitForTimeout(900);
  ok(/w=30/.test(await page.evaluate(() => location.hash)) && await page.evaluate(() => document.querySelector('[data-w="30"]').classList.contains('on')), 'draft: the movement window is kept in the link');
  await go('draft?tab=news', 1500);
  ok(await page.evaluate(() => document.querySelectorAll('#dc-body .newsitem').length > 0 || /No headlines/.test(document.querySelector('#dc-body').innerText)), 'draft: news wire lists headlines (or says there are none)');
  ok(await page.evaluate(() => { const li = [...document.querySelectorAll('#dc-body .newsitem')], v = li.filter((e) => e.offsetHeight > 0).length; return li.length <= 50 ? v === li.length : v === 50 && !!document.querySelector('#dc-body [data-xrows]'); }), 'draft: the news wire shows 50 headlines, then "Show all"');
  await go('draft?tab=b2028', 2500); await page.setViewportSize({ width: 390, height: 900 }); await page.waitForTimeout(1200);
  const cut = () => page.evaluate(() => { const all = [...document.querySelectorAll('#main .tclamp')].filter((s) => s.offsetHeight), c = all.filter((s) => !s.classList.contains('open') && s.scrollHeight > s.clientHeight + 1), no = c.filter((s) => !(s.nextElementSibling && s.nextElementSibling.classList.contains('tcl-more')));
    return { notes: all.length, cut: c.length, noButton: no.length, first: no.slice(0, 2).map((s) => s.className + ' ' + s.scrollHeight + '/' + s.clientHeight + ' wide ' + s.offsetWidth + ' ' + getComputedStyle(s).display + ' ' + s.textContent.slice(0, 60)) }; });
  let cn = await cut(); for (let i = 0; i < 10 && (!cn.cut || cn.noButton); i++) { await page.waitForTimeout(500); cn = await cut(); }
  ok((cn.cut > 0 || page.context().browser().browserType().name() !== 'chromium') && !cn.noButton, 'draft: notes cut off after the window narrows get their "more" button ' + JSON.stringify(cn));
  await page.setViewportSize({ width: 1360, height: 900 });
  if (await q('#dc-body [data-cls="2026"]')) { await page.click('#dc-body [data-cls="2026"]'); await page.waitForTimeout(900); ok(/cls=2026/.test(await page.evaluate(() => location.hash)), 'draft: news wire filters by class'); }

  // ---- Mock draft: queue, odds at my next pick, auto-pick by queue
  await page.evaluate(() => localStorage.removeItem('dp_mockq_M.M'));
  await go('mock?team=M.M', 1500);
  const qk = await page.evaluate(() => { const b = document.querySelectorAll('#mk-avail [data-star]'); b[4].click(); return b[4].dataset.star; }); await page.waitForTimeout(600);
  ok(await page.evaluate((k) => JSON.parse(localStorage.getItem('dp_mockq_M.M') || '[]')[0] === k && /My queue/.test(document.querySelector('#main').innerText), qk), 'mock: ★ puts a player in my queue');
  await page.click('#mk-odds'); await page.waitForTimeout(3500);
  ok(await page.evaluate(() => [...document.querySelectorAll('#mk-avail thead th')].some((t) => /Still there at/.test(t.textContent)) || /No more picks/.test(document.querySelector('#main').innerText)), 'mock: odds add a "still there at my next pick" column');
  await page.click('#mk-auto'); await page.waitForTimeout(1500);
  ok(await page.evaluate((k) => { const s = [...document.querySelectorAll('#mk-log tbody tr.mine')][0]; return s && s.querySelector('a') && s.querySelector('a').getAttribute('href').indexOf(k.split(':')[1] || k) >= 0; }, qk), 'mock: auto-pick takes the queued player at my first pick');
  ok(await page.evaluate(() => /Draft complete/.test(document.querySelector('#main').innerText) && /vs slot value/.test(document.querySelector('#main').innerText)), 'mock: grades at the end');
  await page.evaluate(() => localStorage.removeItem('dp_mockq_M.M'));

  // ---- Buy or Sell, Buy low, sell high: filters, cards, links into the Trade Finder
  await go('luck', 1500);
  ok(await page.evaluate(() => /MoneyPuck\.com/.test(document.querySelector('#lk-mp').innerText) && [...document.querySelectorAll('#lk-t th')].some((t) => /vs chances/.test(t.innerText))), 'luck: the shot-model columns, with the credit under the table');
  ok(await q('#lk-t tbody tr') > 3 && await page.evaluate(() => /Sell high on your roster|Buy-low targets/.test(document.querySelector('#main').innerText)), 'luck: flagged players and the cards for my team');
  ok(await page.evaluate(() => [...document.querySelectorAll('.lk-cards > .card')].every((e) => e.getBoundingClientRect().bottom - Math.max(...[...e.children].map((x) => x.getBoundingClientRect().bottom)) < 110)), 'luck: none of the three cards ends in an empty half');
  await page.selectOption('#lk-k', 'G'); await page.waitForTimeout(900);
  ok(/k=G/.test(await page.evaluate(() => location.hash)) && await page.evaluate(() => [...document.querySelectorAll('#lk-t thead th')].some((t) => /SV%/.test(t.textContent))), 'luck: goalie view');
  await page.evaluate(() => { const s = document.querySelector('#lk-sig'); s.value = 'all'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await page.waitForTimeout(900);
  ok(/sig=all/.test(await page.evaluate(() => location.hash)) && await q('#lk-t tbody tr') > 10, 'luck: "everyone" shows unflagged goalies too');
  const fl = await page.evaluate(() => { const a = document.querySelector('#main .card a.btn[href*="finder"]'); return a ? a.getAttribute('href') : null; });
  ok(!fl || /mode=(give|get)/.test(fl), 'luck: card buttons open the Trade Finder in the right mode');

  }
  if (PART === 2) {
  // ---- The Weekly: a finished week's recap, week switch, players of the week, copy for the chat
  await go('weekly', 2500);
  ok(await page.evaluate(() => /Results/.test(document.querySelector('#main').innerText) && /Team of the week/.test(document.querySelector('#main').innerText) && document.querySelectorAll('#main table.t tbody tr').length === 14), 'weekly: results, story and standings');
  ok(await page.evaluate(() => /Players of the week|aren't published/.test(document.querySelector('#wk-stars').innerText)), 'weekly: players of the week load from the week file');
  await page.evaluate(() => { const s = document.querySelector('#wk-n'); s.value = s.options[s.options.length - 1].value; s.dispatchEvent(new Event('change', { bubbles: true })); }); await page.waitForTimeout(1500);
  ok(/w=1/.test(await page.evaluate(() => location.hash)) && await page.evaluate(() => /Week 1 recap ·/.test(document.querySelector('#main').innerText) && !/What to watch/.test(document.querySelector('#main').innerText)), 'weekly: an older week, without the "what to watch" section');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await page.click('#wk-copy'); await page.waitForTimeout(500);
  const txt = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  ok(!txt || (/^THE WEEKLY/.test(txt) && /def\.|tied/.test(txt) && /#\/weekly\?w=1/.test(txt)), 'weekly: copy for the chat gives the plain-text recap');

  // ---- Share as image: The Weekly, the scoreboard and a trade draw a picture in a preview card
  await page.click('#wk-img'); await page.waitForTimeout(600);
  ok(await page.evaluate(() => { const i = document.querySelector('#modal-body img'); return !!(i && /^data:image\/png/.test(i.src) && i.naturalWidth === 1080 && document.querySelector('#modal-body a[download]')); }), 'share: The Weekly as a 1080px picture with Download');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await go('live', 2500);
  await page.click('#lv-img'); await page.waitForTimeout(600);
  ok(await page.evaluate(() => { const i = document.querySelector('#modal-body img'); return !!(i && i.naturalHeight > 400); }), 'share: the scoreboard as a picture');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // with a team picked, the other matchups start folded (yours open); "Open all matchups" opens them
  await go('live', 2500);
  const lvs = () => page.evaluate(() => { const c = [...document.querySelectorAll('.lv-card')]; return [c.length, c.filter((x) => x.querySelector('.lv-body').offsetHeight > 0).length, !!document.querySelector('.lv-card.mine-card')]; });
  const lv0 = await lvs();
  if (lv0[0] > 1 && lv0[2] && await q('[data-lvall]')) {
    ok(lv0[1] === (lv0[0] === 2 ? 2 : 1) && await page.evaluate(() => document.querySelector('.lv-card.mine-card .lv-body').offsetHeight > 0), 'live scoreboard: your matchup open, the others folded (' + lv0 + ')');
    // (while games are on a line between the two says who is on the ice: there the button does have its own row)
    const low = await page.evaluate(() => [...document.querySelectorAll('.lv-fold > .lv-card:not(.mine-card, .lv-open)')].filter((c) => !c.querySelector(':scope > p')).filter((c) => { const b = c.querySelector('.lv-tg').getBoundingClientRect(), t = c.querySelector('.lv-tag').getBoundingClientRect(); return b.top > t.bottom - 4 || t.right > b.left; }).map((c) => c.querySelector('h2').textContent));
    ok(!low.length, 'live scoreboard: a folded matchup\'s button stands beside its odds, not on a row of its own ' + low.join(', '));
    { // a game night: "On the ice now: ..." ends beside that button, not under it
      const vp = page.viewportSize(), under = [], odds = []; for (const w of [1000, 1100, 1366]) { await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(250);
        // (the longest line there is, whatever the week: "nebsnave 92% to win, 6 more games left" ran 76 px under the button at 1000 on 2026-12-27)
        odds.push(await page.evaluate(() => [...document.querySelectorAll('.lv-fold > .lv-card:not(.mine-card, .lv-open)')].filter((c) => { const g = c.querySelector('.lv-tag > .badge'); if (!g) return false; const was = g.textContent; g.textContent = 'Milwaukee Musketeers 92% to win, 16 more games left'; const b = c.querySelector('.lv-tg').getBoundingClientRect(), r = g.getBoundingClientRect(), bad = r.right > b.left || r.height > 60; g.textContent = was; return bad; }).length));
        under.push(await page.evaluate(() => { const C = [...document.querySelectorAll('.lv-fold > .lv-card:not(.mine-card, .lv-open)')], n = C.filter((c) => { const p = document.createElement('p'); p.className = 'u-mt0 u-mbs small'; p.textContent = '● On the ice now: Milwaukee Musketeers 10, Kalamazoo Kangaroo 10 players.'; c.querySelector('.lv-h').after(p); const r = document.createRange(); r.selectNodeContents(p); const b = c.querySelector('.lv-tg').getBoundingClientRect(), bad = [...r.getClientRects()].some((q) => q.right > b.left + 1 && q.bottom > b.top + 1 && q.top < b.bottom - 1); p.remove(); return bad; }).length; return C.length ? n : -1; })); }
      await page.setViewportSize(vp); await page.waitForTimeout(250); ok(under.join() === '0,0,0', 'live scoreboard: who is on the ice now is told beside the button, not under it (' + under + ')'); ok(odds.join() === '0,0,0', 'live scoreboard: nor do long odds run under it (' + odds + ')'); }
    if (lv0[0] === 7) { // a laptop: the other six stand beside your matchup, where its card had an empty lower half
      // (Monday until the lock the week is final: a line about that above them all, and a table without the projection's columns)
      const vp = page.viewportSize(), side = () => page.evaluate(() => { const r = (e) => e.getBoundingClientRect(), m = r(document.querySelector('.lv-fold > .mine-card')), O = [...document.querySelectorAll('.lv-fold > :not(.mine-card, .callout:first-child)')].map(r), end = Math.max(...O.map((q) => q.bottom)); return { beside: O.every((q) => q.left >= m.right && q.top >= m.top - 1), over: O.filter((q, i) => i && q.top < O[i - 1].bottom).length, gap: Math.round(m.bottom - end), wide: document.documentElement.scrollWidth - innerWidth, tbl: (() => { const t = document.querySelector('.mine-card .lv-body table'); return t.scrollWidth - t.parentElement.clientWidth; })() }; });
      for (const w of [1280, 1366, 1920]) { await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(200); const x = await side(); ok(x.beside && !x.over && Math.abs(x.gap) < 300 && x.wide <= 0 && x.tbl <= 1, 'live scoreboard at ' + w + ': the other matchups beside your own, neither side much longer ' + JSON.stringify(x)); }
      await page.click('[data-lvall]'); await page.waitForTimeout(200); const x = await side(); ok(!x.beside && x.gap < 0, 'live scoreboard: all of them open stand under your own ' + JSON.stringify(x)); await page.click('[data-lvall]');
      // the playoff final: nobody to stand beside it, so the goalie minimum watch is as wide as your card (it stood under its right half)
      const fin = await page.evaluate(() => { const m = document.querySelector('.lv-fold > .mine-card'), f = m.parentNode, was = [...f.childNodes], g = document.createElement('div'), r = (e) => { const q = e.getBoundingClientRect(); return [Math.round(q.left), Math.round(q.right)].join(); }; g.className = 'callout gwatch small'; g.textContent = 'x'; f.replaceChildren(m, g); const o = [r(m), r(g)]; f.replaceChildren(...was); return o; });
      ok(fin[0] === fin[1], 'live scoreboard: one matchup and the goalie minimum watch stand under each other ' + JSON.stringify(fin)); await page.setViewportSize(vp); await page.waitForTimeout(200); }
    await page.click('[data-lvall]'); await page.waitForTimeout(200);
    const lv1 = await lvs();
    ok(lv1[1] === lv1[0], 'live scoreboard: "Open all matchups" opens every matchup (' + lv1 + ')');
    await page.click('[data-lvall]'); await page.waitForTimeout(200);
  }

  // ---- Dashboard: your week, the to-do list, every matchup this week
  await go('home', 3500);
  ok(await page.evaluate(() => !!document.querySelector('.hero.yw') && document.querySelectorAll('.needs .needs-l li, .needs .needs-ok').length >= 1), 'dashboard: your-week panel, and what needs you today');
  ok(await page.evaluate(() => { const n = document.querySelectorAll('.mini-board .mg').length; return n === 0 || n === DP.E.teams.length / 2; }), 'dashboard: one card per matchup this week');
  // ---- Team Hub: header, season strip, section buttons
  await go('team', 3500);
  ok(await page.evaluate(() => !!document.querySelector('.hero .tbadge.xl') && document.querySelectorAll('.stats.stats6 .stat').length === 6), 'team hub: team header and six tiles');
  await page.click('[data-tview="roster"]'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => document.querySelector('#tj-roster').offsetHeight > 0 && document.querySelector('#tj-lineup').offsetHeight === 0 && JSON.parse(localStorage.getItem('dp_teamView')) === 'roster'), 'team hub: a view shows its cards only, and is remembered');
  await page.click('[data-tview="season"]'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => document.querySelectorAll('#tj-season .wkchip').length === DP.seasonRows(DP.state.team).length), 'team hub: one chip per week played');
  // ---- Menu: nine hubs; the hub you're in lists its pages, others open with their arrow (remembered)
  ok(await page.evaluate(() => document.querySelectorAll('#nav .hub').length === DP.HUBS.length && !document.querySelector('#nav .hubp a[href="#/radar"]')), 'menu: one line per hub, other hubs closed');
  await page.click('#nav [data-hub="prospects"]'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => !!document.querySelector('#nav .hubp a[href="#/radar"]') && JSON.parse(localStorage.getItem('dp_navOpen') || '{}').prospects === true), 'menu: a hub opens and stays open');
  await page.click('#nav [data-hub="prospects"]'); await page.waitForTimeout(300);
  await go('radar', 1500);
  ok(await page.evaluate(() => !!document.querySelector('#nav a[href="#/radar"].on') && /Prospects$/.test(document.querySelector('#nav .hub.here .hubl').innerText.trim())), 'menu: the hub of the page you are on lists its pages');
  await page.evaluate(() => localStorage.removeItem('dp_navOpen'));
  await go('trade', 1500);
  ok(await page.evaluate(() => document.querySelectorAll('#famtabs .tabs1 a').length >= 5 && !!document.querySelector('#famtabs .tabs1 a.on[href="#/trade"]') && !document.querySelector('#famtabs .subtabs')), 'menu: the Trades hub tab row');
  await go('movers', 2000);
  ok(await page.evaluate(() => document.querySelector('#famtabs .tabs1 a.on').innerText === 'Values' && [...document.querySelectorAll('#famtabs .subtabs a')].map((a) => a.getAttribute('href')).join() === '#/values,#/movers,#/history' && !!document.querySelector('#famtabs .subtabs a.on[href="#/movers"]')), 'menu: a page made of several has one row of buttons');
  await go('compare', 1500);
  ok(await page.evaluate(() => document.querySelector('#famtabs .tabs1 a.on').innerText === 'Players' && !!document.querySelector('#famtabs .subtabs a.on[href="#/compare"]')), 'menu: Compare is a button of Players');
  // ---- Trade Machine: counteroffer for a lopsided deal, picture of the trade
  const lop = await page.evaluate(() => { const E = DP.E, a = E.rosters['M.M'].slice().sort((x, y) => y.WAR - x.WAR)[2], b = E.rosters.ROO.slice().sort((x, y) => y.WAR - x.WAR)[5]; return encodeURIComponent('p:' + a.id + '>ROO|p:' + b.id + '>M.M'); });
  await go('trade?t=M.M,ROO&a=' + lop, 3500);
  ok(await page.evaluate(() => /Counteroffer/.test(document.querySelector('#tr-res').innerText)), 'trade: counteroffer line for a deal one side loses');
  const coLink = await page.evaluate(() => { const a = [...document.querySelectorAll('#tr-res p.small a')].find((x) => /a=/.test(x.getAttribute('href') || '') && x.closest('p').innerText.indexOf('Counteroffer') === 0); return a ? a.getAttribute('href') : null; });
  if (coLink) { await go(coLink.slice(2), 3000); ok(await q('#tr-cols .pl') === 3, 'trade: the counteroffer link adds the piece'); }
  await page.click('#tr-img'); await page.waitForTimeout(600);
  ok(await page.evaluate(() => !!document.querySelector('#modal-body img')), 'share: the trade as a picture');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // ---- New pages render their main pieces
  await go('deadline', 2500);
  ok(await page.evaluate(() => document.querySelectorAll('#dl-teams tbody tr').length === 14 && (!!document.querySelector('.countdown') || /deadline/.test(document.querySelector('#main').innerText))), 'deadline: buyers and sellers, countdown');
  await go('playoffs', 4000);
  ok(await page.evaluate(() => document.querySelectorAll('.bracket .bcol').length === 4 && document.querySelectorAll('#po-tbl tbody tr').length === 14), 'playoffs: bracket and odds table');
  await go('commish', 2500);
  ok(await page.evaluate(() => document.querySelectorAll('#cm-cap tbody tr').length === 14), 'commissioner checks: every team');
  await go('matchup', 2500);
  ok(await page.evaluate(() => document.querySelectorAll('#main .probrow').length === DP.E.NC && /^Lineup to beat /.test(document.querySelector('#m-beat').innerText) && /season so far/.test(document.querySelector('#m-them').innerText) && document.querySelectorAll('#m-them .catcell').length === DP.E.NC), 'weekly matchup: every category, the lineup to beat them and their season');
  ok(await page.evaluate(() => { const b = document.querySelector('#m-beat'), a = [...b.querySelectorAll('a.btn')].find((x) => /Set it in Fantrax/.test(x.textContent)), some = [...b.querySelectorAll('h3')].some((x) => x.textContent === 'Start'), mine = /Try your own changes/.test(b.textContent); return mine && some && DP.league.fantrax.url ? !!a && a.href === DP.league.fantrax.url && a.target === '_blank' : !a; }), 'weekly matchup: with a change to make, the way on to Fantrax');
  // without the colors: each team's name is on its side of the bars, and the side ahead has the bold number
  ok(await page.evaluate(() => { const K = [...document.querySelectorAll('.probkey > span')], B = document.querySelector('.probbar').getBoundingClientRect(), mid = (B.left + B.right) / 2, N = [document.querySelector('#m-a').value, document.querySelector('#m-b').value].map(DP.U.teamName), at = (e) => { const r = e.getBoundingClientRect(); return (r.left + r.right) / 2; };
    return K.length === 3 && K[0].textContent === N[0] && K[2].textContent === N[1] && at(K[0]) < mid && at(K[2]) > mid && [...document.querySelectorAll('.probrow')].every((r) => { const v = (q) => parseFloat(r.querySelector(q).textContent.replace(/^<1/, '0.5').replace(/^>99/, '99.5')), a = v('.pa'), b = v('.pb'), up = [...r.querySelectorAll('.up')]; return a === b ? !up.length : up.length === 1 && up[0].matches(a > b ? '.pa' : '.pb') && +getComputedStyle(up[0]).fontWeight >= 700; }); }), 'weekly matchup: whose side is whose, and who is ahead, can be read without the colors');
  await go('aging', 1500);
  ok(await page.evaluate(() => { const S = [...document.querySelectorAll('.lvl svg')]; return S.length === 2 && S.every((s) => { const L = [...s.querySelectorAll('text:not(.axis)')], y = L.map((e) => +e.getAttribute('y')); return L.length >= 5 && y.every((v, i) => !i || v - y[i - 1] >= 12.9) && L.every((e) => e.getBoundingClientRect().right <= s.getBoundingClientRect().right + 1); }) && !document.querySelector('.lvl .legend') && /PIM/.test(S[1].getAttribute('aria-label')); }), 'aging curves: each line has its name at its end, one under the other');
  await go('matchup', 2500);
  ok(await page.evaluate(() => { const E = DP.E, wi = E.lockWeek(), t = DP.state.team, X = DP.scoutData(t, wi), pct = DP.U.pct(DP.bestOdds(wi, t).win), tile = document.querySelector('#main .stats .stat').innerText; return tile.indexOf(pct) >= 0 && !/%/.test(document.querySelector('#m-alt').textContent) && !!DP.scoutMore(X) === !!document.querySelector('.mu-more'); }), 'weekly matchup: one headline chance (both best lineups), the others behind a line');
  if (await page.$('.mu-more')) { await page.click('.mu-more summary'); await page.waitForFunction(() => document.querySelector('.mu-more div[data-done]'), null, { timeout: 15000 }); ok(await page.evaluate(() => { const t = DP.state.team, X = DP.scoutData(t, DP.E.lockWeek()); return document.querySelector('.mu-more').innerText.indexOf(DP.U.odds(X.odds.win)) >= 0; }), 'weekly matchup: ... which has them'); }
  // text at twice the size on a phone (a font size set on the page, not the browser's own setting: a11y_check.js has that one)
  await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await page.waitForTimeout(300);
  const big = await page.evaluate(() => [document.documentElement.scrollWidth - document.documentElement.clientWidth, Math.max(...[...document.querySelectorAll('#main .probrow > *')].map((x) => Math.round(x.getBoundingClientRect().right))), Math.min(...[...document.querySelectorAll('#main .probbar')].map((x) => Math.round(x.getBoundingClientRect().width)))]);
  ok(big[0] <= 0 && big[1] <= 390 && big[2] >= 24, 'weekly matchup: with text at 200% every category fits the phone, its bar too (' + big + ')');
  await go('mypage', 1500); await page.evaluate(() => { for (let d = document.querySelector('.mp-tabs').parentElement; d; d = d.parentElement) if (d.tagName === 'DETAILS') d.open = true; });
  const mps = await page.evaluate(() => [...document.querySelectorAll('.mp-tabs select')].map((x) => Math.round(x.getBoundingClientRect().right))); ok(mps.length === 4 && Math.max(...mps) <= 390, 'my page: at that size the four lists for the phone\'s tab bar are on the screen too (' + mps + ')');
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; }); await page.setViewportSize({ width: 1360, height: 900 });
  await go('matchup?a=M.M&b=SPG&w=' + await page.evaluate(() => DP.E.weeks.findIndex((w, i) => DP.E.opponent('M.M', i) !== 'SPG') + 1), 2000);
  ok(await page.evaluate(() => !document.querySelector('#m-beat') && document.querySelectorAll('#main .probrow').length === DP.E.NC), 'weekly matchup: two teams that do not meet that week: no lineup advice');
  await go('wjc', 2500);
  ok(await page.evaluate(() => document.querySelectorAll('#wj-t tbody tr').length > 10), 'world juniors: watch list');

  }
  if (PART === 3) {
  // ---- Pickup Planner, Hot & Cold, Rivalries, Record Book
  await go('pickup', 3000);
  ok(await page.evaluate(() => document.querySelectorAll('#pk-t tbody tr').length > 10 && /Making room|No free agent/.test(document.querySelector('#main').innerText)), 'pickup planner: free agents for next week and the roster spot');
  await go('form', 2500);
  ok(await page.evaluate(() => { const d = document.querySelector('#fm-all'), shut = d && !d.open && !document.querySelector('#fm-t tbody'); if (d) d.querySelector('summary').click(); return !DP.league.form || (shut && document.querySelectorAll('.fmlist li').length >= 10); }), 'hot & cold: hottest and coldest, the full table closed');
  await page.waitForTimeout(400); ok(await page.evaluate(() => !DP.league.form || document.querySelectorAll('#fm-t tbody tr').length > 10), 'hot & cold: the full table when it is opened');
  ok(await page.evaluate(() => !DP.streaks || /in a row with a point.*\d+% of the time \(\d+% projected\)/.test(document.querySelector('#fm-do').textContent)), 'hot & cold: whether streaks carry on, in one sentence');
  // a second visit: the streaks file is here already, so its rows are ready before the table is (the page failed to draw)
  await page.evaluate(() => { location.hash = '#/rater'; }); await page.waitForTimeout(900);
  await page.evaluate(() => { location.hash = '#/form'; }); await page.waitForTimeout(1500); await page.evaluate(() => { const d = document.querySelector('#fm-all'); if (d) d.open = true; }); await page.waitForTimeout(400);
  ok(await page.evaluate(() => !DP.league.form || !DP.streaks || (document.querySelectorAll('#fm-t tbody tr').length > 10 && /with a point|without/.test(document.querySelector('#fm-t tbody').innerText))), 'hot & cold: opens a second time, with its streaks');
  await go('rivals', 2500);
  ok(await page.evaluate(() => !!document.querySelector('.tp-head') && document.querySelector('#rv-all').open === false), 'rivalries: two teams side by side, every pair in a closed card');
  ok(await page.evaluate(() => { const a = document.querySelector('#tp-all'); return document.querySelector('#tp-since').textContent.includes(DP.sy(0)) && (!DP.E.history().nReg || /^If they had met in every week so far: .*not games they played/.test(a.textContent)); }), 'rivalries: says which season its meetings start with, and what all-play is');
  await page.click('#rv-all > summary'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => DP.raceData().weeks.length < 2 || (document.querySelectorAll('.h2hmx tbody tr').length === DP.E.teams.length && document.querySelector('#rv-all').open)), 'rivalries: the all-play matrix, one tap away');
  await go('records', 3500);
  ok(await page.evaluate(() => document.querySelector('.recgrid').querySelectorAll('.rec').length === 15 && !document.querySelector('#rb-ind')), 'records: 15 category records, and only the open list is worked out');
  await page.selectOption('#rb-kind', 'players'); await page.waitForTimeout(3500);
  ok(await page.evaluate(() => /view=players/.test(location.hash) && document.querySelectorAll('#rb-ind li').length > 8), 'records: the players\' weekly highs');
  // ---- Market Movers, Line & PP Changes, Tale of the Tape, Start Here
  await go('movers', 2500);
  ok(await page.evaluate(() => !DP.values || (document.querySelectorAll('.fmlist li').length >= 10 && !document.querySelector('#main .tbl-wrap') && !!document.querySelector('.foot'))), 'what moved: risers and fallers, no table (footer kept)');
  if (await page.evaluate(() => !!DP.values && !!DP.state.team)) {
    await page.selectOption('#mv-o', 'mine'); await page.waitForTimeout(1200);
    ok(await page.evaluate(() => /who=mine/.test(location.hash) && [...document.querySelectorAll('.fmlist .fml')].every((x) => x.innerText.indexOf(DP.U.teamName(DP.state.team)) >= 0)), 'what moved: my team only');
    await page.selectOption('#mv-o', ''); await page.waitForTimeout(1200);
  }
  await page.selectOption('#mv-w', '30'); await page.waitForTimeout(1500);
  ok(/w=30/.test(await page.evaluate(() => location.hash)) && await page.evaluate(() => document.querySelector('#mv-w').value === '30'), 'what moved: 30-day window');
  ok(await page.evaluate(() => !DP.values || !DP.values.teams || document.querySelectorAll('svg.bump g.bl').length === DP.E.teams.length), 'what moved: team value chart, one line per team');
  await go('team/ROO', 3500); if (await page.$('#hub-more:not([open])')) { await page.click('#hub-more summary'); await page.waitForTimeout(200); }   // (your own team's tiles are the numbers alone until then)
  ok(await page.evaluate(() => !DP.values || [...document.querySelectorAll('.stat')].find((x) => /Dynasty value/.test(x.innerText)).innerText.indexOf(DP.valueWin(3)) >= 0), 'team hub: dynasty value tile shows the change since the night on file nearest 30 days back');
  await page.evaluate(() => { const p = DP.E.P.filter((x) => DP.values && DP.values.p[x.id])[0]; if (p) DP.openPlayer(p.id); }); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => !DP.values || /Value/.test((document.querySelector('#modal-bg .pc-trend.on') || {}).innerText || '')), 'player card: value trend');
  ok(await page.evaluate(() => /Next 7 days/.test((document.querySelector('#modal-bg .pc-next') || {}).innerText || '')), 'player card: next 7 days');
  await page.evaluate(() => DP.ui.closeModal());
  // day-by-day flow on a finished week and the comeback line in The Weekly
  const lastWk = await page.evaluate(() => { const H = DP.E.history().weeks; return H.length ? H[H.length - 1].n : 0; });
  if (lastWk) {
    await go('live?w=' + lastWk, 2500);
    await page.click('[data-flowbtn]'); await page.waitForTimeout(3000);
    ok(await page.evaluate(() => document.querySelectorAll('svg.flow circle').length >= 3), 'live scoreboard: day-by-day chart for a finished week');
    await go('weekly?w=' + lastWk, 5000);
    ok(await page.evaluate(() => /Comeback|Upset|No real comebacks/.test(document.querySelector('#wk-swing').innerText)), 'the weekly: comeback / upset line');
    ok(await page.evaluate(() => { const R = DP.lineupRegrets(DP.E.history().weeks.slice(-1)[0].n) || [], li = document.querySelector('#wk-regret'); return R.length && R[0].gain >= 2 ? !li.hidden && /Lineup regret of the week/.test(li.innerText) && /instead of/.test(li.innerText) : li.hidden; }), 'the weekly: lineup regret of the week');
  }
  await page.evaluate(() => { location.hash = '#/player/' + encodeURIComponent(DP.E.P.filter((p) => p.gm && !p.G).sort((a, b) => b.DV - a.DV)[0].id); }); await page.waitForTimeout(3500);
  ok(await page.evaluate(() => [...document.querySelectorAll('.card h2')].some((h) => /This season in Dynasty Puck/.test(h.innerText)) && /Total/.test(document.querySelector('#main').innerText)), 'player page: this season in the league');
  await go('fa', 2500);
  ok(await page.evaluate(() => [...document.querySelectorAll('th')].some((t) => /Last 14 days/.test(t.innerText))), 'free agents: last 14 days column');
  await go('trade?t=M.M,ROO&a=p:*04lc0*>M.M', 3500);
  ok(await page.evaluate(() => !DP.values || new RegExp(' in ' + DP.valueWin(3) + '|steady').test((document.querySelector('#tr-cols [data-vt]') || {}).innerText || '')), 'trade machine: 30-day value trend on each player (its real span)');
  await go('pickup?cat=7', 3500);
  ok(await page.evaluate(() => [...document.querySelectorAll('#pk-t th')].some((x) => /Hit win chance/.test(x.innerText) && /expected result in Hits/.test(x.title))), 'pickup planner: category focus column (its header says it is the expected result, a tie counting half)');
  await go('standings', 4000);
  ok(await page.evaluate(() => !DP.values || !DP.values.odds || [...document.querySelectorAll('#st-table th')].some((t) => /Odds, 30 days/.test(t.innerText)) && document.querySelectorAll('#st-table tbody svg.spark').length === DP.E.teams.length), 'standings: 30-day odds trend for every team');
  await go('playoffs', 4500);
  // who is in or out is a column only once the math can settle anything; till then the hint says from which week, and Columns has it
  { const t = await page.evaluate(() => { const F = DP.firstSettle(), M = DP.playoffMath(), from = F ? Math.min(F.in || 99, F.out || 99) : 0, L = [...document.querySelectorAll('#main table.t thead')].map((h) => [...h.querySelectorAll('th')].map((x) => x.textContent.replace(/[▾▴]/g, '').trim())).find((h) => h.some((x) => /^Title/.test(x))) || []; return { early: !!F && from > F.wk && DP.E.teams.every((x) => M[x].st === 'alive'), cols: L.filter((x) => /Settled|Points that guarantee/.test(x)).length, said: new RegExp('before week ' + from + '\\.').test(document.querySelector('#main').textContent), F }; }); ok(t.early ? !t.cols && t.said : t.cols === 2, 'playoff odds: "Settled" from the first week that can settle anything ' + JSON.stringify(t)); }
  // Graduation: the ones with no NHL games in sight behind one line, nobody lost
  await go('prospects', 2500);
  { const t = await page.evaluate(() => { const E = DP.E, me = DP.state.team, L = E.P.filter((p) => p.gm === me && p.ct === 'MNR'), no = L.filter((p) => E.graduation(p).status === 'not projected').length, rows = document.querySelectorAll('#gt tbody tr').length, far = document.querySelector('#gt-far'); return { n: L.length, no, rows, far: far ? far.querySelectorAll('a.plink').length : 0, shut: !far || !far.open, words: /stays MNR|not projected(?! to graduate this season \([<>]?\d+% chance\))/.test(document.querySelector('#gt').textContent) }; }); ok(t.rows + t.far === t.n && (t.no === t.n || t.far === t.no) && t.shut && !t.words, 'graduation: the ' + t.no + ' with no NHL games in sight behind a line ' + JSON.stringify(t)); }
  // How the numbers are made: chapters by subject, closed, none left out; the "methods" link of a page opens its own; every page's chapter is there
  await go('rules?view=methods', 1500);
  { const t = await page.evaluate(() => { const G = [...document.querySelectorAll('details.mgrp')], S = [...document.querySelectorAll('details.msec')], R = ['matchup', 'live', 'cats', 'playoffs', 'power', 'trade', 'radar', 'draft', 'offseason', 'cap', 'form', 'records', 'data', 'fa', 'fixtures', 'rater', 'windows'].map((r) => DP.methodOf(r, {}).split('at=')[1]); return { g: G.length, s: S.length, shut: !G.concat(S).some((d) => d.open), out: S.filter((d) => !d.closest('.mgrp')).map((d) => d.querySelector('summary').textContent), bad: R.filter((x) => !x || !document.getElementById(x)), sect: (document.querySelector('[data-tv=methods]').textContent.match(/\bsections? \d+/g) || []) }; }); ok(t.g > 6 && t.g < 11 && t.s > 60 && t.shut && t.out.join() === 'Known limits' && !t.bad.length && !t.sect.length, 'how the numbers are made: grouped, closed, the pages lead to their own chapter ' + JSON.stringify(t)); }
  // a long chapter starts with "In short.": one or two plain sentences, 45 words at most, before the formulas
  { const t = await page.evaluate(() => { const out = { long: 0, none: [], bad: [] }; document.querySelectorAll('details.msec').forEach((d) => {
      const k = [...d.children].slice(1), p = k[0], has = !!p && p.tagName === 'P' && /^<b>In short\.<\/b> \S/.test(p.innerHTML), s = has ? p.textContent.trim() : '', name = d.querySelector('summary').textContent;
      if (k.slice(has ? 1 : 0).map((x) => x.textContent).join(' ').length > 900) { out.long++; if (!has) out.none.push(name); }
      if (has && (s.split(/\s+/).length > 45 || /[—–]|regress|shr[iu]nk|\bprior\b|z-score|standard dev|log loss|Brier|lognormal|\blogit/i.test(s))) out.bad.push(name + ': ' + s); }); return out; });
    ok(t.long > 20 && !t.none.length && !t.bad.length, 'how the numbers are made: every long chapter starts with a plain "In short" ' + JSON.stringify(t)); }
  await go('playoffs', 1500); await page.click('#main .foot a[href*="methods"]'); await page.waitForTimeout(1200);
  ok(await page.evaluate(() => { const d = document.querySelector('#m-16'), r = d.querySelector('summary').getBoundingClientRect(); return d.open && d.closest('.mgrp').open && r.top > 0 && r.top < innerHeight / 2 && document.querySelectorAll('details.msec[open]').length === 1; }), 'the "methods" link under Playoff odds opens the chapter on them');
  // the Dashboard of a team that is out of it: its two best picks of the next draft for odds of 0%, as Draft Picks has them
  { const was = await page.evaluate(() => DP.state.team), T = await page.evaluate(() => new Promise((r) => DP.getSim((sim) => { const s = sim.slice().sort((a, b) => a.po - b.po); r([s[0], s[s.length - 1]].map((x) => ({ t: x.t, po: x.po, picks: DP.E.picksOf(x.t).filter((p) => p.year === DP.E.Y0 + 1).sort((a, b) => DP.E.pickOverall(a) - DP.E.pickOverall(b)).slice(0, 2).map(DP.pickAt) }))); }))), out = [];
    for (const x of T) { await page.evaluate((t) => DP.setTeam(t), x.t); await go('home', 2500); out.push(await page.evaluate(() => { const L = [...document.querySelectorAll('#main .stats6 .stat')], a = L.find((e) => /picks$/.test(e.querySelector('.l').textContent)); return { n: L.length, odds: L.some((e) => /^Playoff odds/.test(e.querySelector('.l').textContent)), picks: a ? a.querySelector('.v').textContent : null, to: a && a.getAttribute('href') }; })); }
    ok(T.every((x, i) => out[i].n === 6 && (x.po < 0.01 && x.picks.length ? out[i].picks === x.picks.join(', ') && out[i].to === '#/picks' && !out[i].odds : out[i].odds && !out[i].picks)), 'Dashboard: picks for a team out of it, playoff odds for the others ' + JSON.stringify([T, out])); await page.evaluate((t) => DP.setTeam(t), was); }
  await go('playoffs', 4500);
  ok(await page.evaluate(() => !DP.values || !DP.values.odds || document.querySelectorAll('#po-hist svg g.bl').length === DP.E.teams.length), 'playoff picture: odds through the season');
  await go('race', 5000);
  ok(await page.evaluate(() => document.querySelectorAll('#rc-line tbody tr').length === DP.E.teams.length || /regular season is over|starts with the first/.test(document.querySelector('#main').innerText)), 'playoff race: every team around the line');
  ok(await page.evaluate(() => { const r = document.querySelectorAll('#po-stakes tbody tr').length; return r === 0 ? /No regular-season week/.test(document.querySelector('#po-stakes').innerText) : r === DP.E.teams.length; }), "playoff race: this week's stakes for every team");
  { // a new live score draws the page again: what was there stays until the new odds are ready, then the table is a live one again
    const r = await page.evaluate(() => { const n = () => ['#rc-line', '#po-stakes', '#rc-cheer', '#rc-set'].map((s) => { const e = document.querySelector(s); return !e ? 'gone' : /Simulating the season|Re-deciding this week|Working through/.test(e.innerText) ? 'waiting' : e.innerHTML ? 'filled' : 'empty'; }).join(); const was = document.querySelector('#main'), a = n(); window.__line = document.querySelector('#rc-line'); DP.liveOddsCache = {}; DP.render(); return { a, b: n(), other: document.querySelector('#main') !== was }; });
    ok(r.a === r.b && r.other, `playoff race: a redraw doesn't empty the tables (${r.a} -> ${r.b})`);
    await page.waitForTimeout(3000); const th = await page.evaluate(() => { const t = [...document.querySelectorAll('#rc-line th.sortable')][1]; if (!t) return null; t.click(); return (document.querySelector('#rc-line') === window.__line ? 'still the old one: ' : '') + [...document.querySelectorAll('#rc-line th.sorted')].map((x) => x.textContent.trim()).join(); });
    ok(th === null || /^Team/.test(th), `playoff race: and the new table sorts (${th})`);
  }
  await page.evaluate(() => { location.hash = '#/weekly?w=next'; }); await page.waitForTimeout(6000);
  // the text for the chat: two short lines a matchup, no more, and the link to the rest
  { const t = await page.evaluate(() => { const L = document.querySelector('#pv-text').value.split('\n'), i = L.map((x, k) => /^\d\. /.test(x) ? k : -1).filter((k) => k >= 0); return { n: i.length, games: DP.E.weekGames(+/Week (\d+)/.exec(L[0])[1]).length, two: i.every((k, j) => /^ {3}\S/.test(L[k + 1]) && (j === i.length - 1 ? L[k + 2] === '' : i[j + 1] === k + 2)), long: Math.max(...i.map((k) => L[k].length)), end: L[L.length - 1] }; }); ok(t.n === t.games && t.two && t.long < 100 && /#\/weekly\?w=\d+$/.test(t.end), 'weekly preview: two lines a matchup in the text for the chat ' + JSON.stringify(t)); }
  // who each side misses is on its card, named with the team; and the text for the chat has no pointer to a page of the commissioner
  ok(await page.evaluate(() => { const t = document.querySelector('#pv-text').value, wi = +(/Week (\d+)/.exec(t) || [])[1] - 1; return wi >= 0 && !/Commissioner Checks/.test(t) && DP.E.weekGames(wi + 1).every((g) => { const c = [...document.querySelectorAll('.pv-c')].find((x) => [g[1], g[2]].every((q) => x.querySelector('h3').textContent.includes(DP.U.teamName(q)))), l = c ? ([...c.querySelectorAll('li')].map((x) => x.textContent).find((x) => /Out, would start/.test(x)) || '') : ''; return [g[1], g[2]].every((q) => { const m = DP.missing(q, wi); return !m.length || (m.every((p) => l.includes(p.n)) && l.includes('(' + DP.U.teamName(q) + ')')); }); }); }), 'weekly preview: everybody out who would start is named, on both sides');
  await go('power', 3500);
  ok(await page.evaluate(() => document.querySelectorAll('.pwlist li').length === DP.E.teams.length && [...document.querySelectorAll('.pw-blurb')].every((b) => b.innerText.length > 10)), 'power rankings: every team with a line');
  await go('grades', 6000);
  ok(await page.evaluate(() => document.querySelectorAll('.grtab tbody tr').length === DP.E.teams.length && document.querySelectorAll('.grcard').length === DP.E.teams.length && [...document.querySelectorAll('.grtab tbody tr')].every((tr) => tr.querySelectorAll('.gr').length >= 5)), 'report cards: a row and a card for every team');
  ok(await page.evaluate(() => (!DP.state.team || !!document.querySelector('.grtab tr.mine')) && /Lineup calls/.test(document.querySelector('#main').innerText)), 'report cards: my team highlighted');
  await page.evaluate(() => { location.hash = '#/player/' + encodeURIComponent('*04dwk*'); }); await page.waitForTimeout(3000);
  ok(await page.evaluate(() => [...document.querySelectorAll('.card h2')].some((h) => /Moves in Dynasty Puck/.test(h.innerText)) && /Traded from/.test(document.querySelector('.pmoves').innerText)), 'player page: moves in the league');
  // Splits draws the game log again: its chip still finds it
  ok(await page.evaluate(async () => { const w = (n) => new Promise((r) => setTimeout(r, n)), s = document.querySelector('[data-glmode="splits"]'), c = [...document.querySelectorAll('[data-jump]')].find((x) => x.textContent === 'Games'); if (!s || !c) return 'not there';
    let bad = ''; const on = (e) => { bad = e.message; }; window.addEventListener('error', on); s.click(); await w(200); window.scrollTo(0, 0); c.click(); await w(900); window.removeEventListener('error', on);
    const t = document.querySelector('[data-glmode="splits"]').closest('.card').getBoundingClientRect().top; return bad || (t > -5 && t < 400 ? 'ok' : 'at ' + t); }) === 'ok', 'player page: "Games" goes to the game log after Splits');
  await go('scorecard', 4000);
  ok(await page.evaluate(() => !DP.values || !DP.values.calls || (document.querySelectorAll('#sc-t tbody tr').length + +(((document.querySelector('#sc-t .tbl-more') || {}).innerText || '').match(/\((\d+) left/) || [0, 0])[1] === DP.modelCalls().length && !!document.querySelector('svg.calib') && /Favorites won/.test(document.querySelector('#main').innerText))), 'model scorecard: tiles, calibration and every call');
  await go('records?view=review&team=SPG', 4000);
  ok(await page.evaluate(() => document.querySelectorAll('#yr-team .stat').length === 6 && document.querySelector('#yr-sel').selectedOptions[0].text === 'South Philly Gravy' && document.querySelectorAll('.yr-card').length >= 8), 'record book, the season so far: every card, and the team asked for');
  // My Page: the default layout, add a widget, edit (move, remove, settings), share link round trip, every widget renders
  await page.evaluate(() => { try { localStorage.removeItem('dp_mypage'); } catch (e) {} });
  await go('mypage', 4000);
  ok(await page.evaluate(() => document.querySelectorAll('#mp-grid .mw').length === DP.MYPAGE_PRESETS.starter.w.length), 'my page: the starter layout');
  ok(await page.evaluate(() => { const L = [...document.querySelectorAll('.mw-cat.W, .mw-cat.L')]; return L.every((x) => (x.matches('.W') ? /^▲.*ahead/ : /^▼.*behind/).test(x.textContent)); }), 'my page: who leads a category is said by more than a color');
  await page.click('#mp-add'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => document.querySelectorAll('#mp-gal .mp-wg').length === Object.keys(DP.WIDGETS).length), 'my page: the widget gallery lists every widget');
  {
    // every widget key in the source (reg('k', ...) / regWidget ... ('k', ...)) must be registered in the browser
    const fsx = require('fs'), px = require('path'), dir = px.join(__dirname, '..', '..', 'assets', 'js'), keys = new Set();
    fsx.readdirSync(dir).filter((f) => f.endsWith('.js')).forEach((f) => { const src = fsx.readFileSync(px.join(dir, f), 'utf8'); (src.match(/\breg\('([a-z0-9]+)',\s*\{/g) || []).concat(src.match(/\}\)\('([a-z0-9]+)',\s*\{/g) || []).forEach((m) => keys.add(m.match(/'([a-z0-9]+)'/)[1])); });
    const missing = await page.evaluate((ks) => ks.filter((k) => !DP.WIDGETS[k]), [...keys]);
    ok(keys.size > 60 && !missing.length && await page.evaluate(() => !DP._wq), `my page: all ${keys.size} widgets in the source are registered in the browser` + (missing.length ? ' (missing: ' + missing.join(', ') + ')' : ''));
  }
  await page.click('#mp-gal [data-add="grades"]'); await page.waitForTimeout(3500);
  ok(await page.evaluate(() => { const L = JSON.parse(localStorage.getItem('dp_mypage')); return L.w.length === DP.MYPAGE_PRESETS.starter.w.length + 1 && L.w[L.w.length - 1].k === 'grades' && document.querySelectorAll('#mp-grid .mw').length === L.w.length; }), 'my page: adding a widget saves it');
  await go('mypage?edit=1', 3000);
  const first0 = await page.evaluate(() => JSON.parse(localStorage.getItem('dp_mypage')).w[0].k);
  await page.click('#mp-grid .mw[data-i="0"] [data-mv="1"]'); await page.waitForTimeout(1500);
  ok(await page.evaluate((f) => JSON.parse(localStorage.getItem('dp_mypage')).w[1].k === f, first0), 'my page: moving a widget');
  const nBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('dp_mypage')).w.length);
  await page.click('#mp-grid .mw:last-child [data-rm]'); await page.waitForTimeout(1500);
  ok(await page.evaluate((n) => JSON.parse(localStorage.getItem('dp_mypage')).w.length === n - 1, nBefore), 'my page: removing a widget');
  const si = await page.evaluate(() => JSON.parse(localStorage.getItem('dp_mypage')).w.findIndex((x) => x.k === 'standings'));
  if (si >= 0) {
    await page.click('#mp-grid .mw[data-i="' + si + '"] [data-set]'); await page.waitForTimeout(300);
    await page.selectOption('#mp-grid .mw[data-i="' + si + '"] select[data-o="n"]', '5');
    await page.click('#mp-grid .mw[data-i="' + si + '"] [data-done]'); await page.waitForTimeout(1500);
    ok(await page.evaluate((i) => document.querySelectorAll('#mp-grid .mw[data-i="' + i + '"] .mwlist li').length === 5, si), 'my page: widget settings (show 5)');
  }
  { const days = await page.evaluate(() => { const po = DP.E.weeks.find((w) => w.po).start, was = DP.nowOverride, o = [[-1, 20], [0, 9], [1, 9]].map(([d, h]) => { DP.nowOverride = Date.parse(po + 'T00:00:00Z') + (d * 24 + h) * 36e5; const x = document.createElement('div'); DP.WIDGETS.countdown.render(x, {}); return x.lastElementChild.lastElementChild.textContent.replace(/.*· /, ''); }); DP.nowOverride = was; return o; });
    ok(days.join() === '1 day,today,done', 'my page: the countdowns go by the day in the league, not by noon in Greenwich (' + days + ')'); }
  const all = await page.evaluate(() => DP.encodeLayout({ w: Object.keys(DP.WIDGETS).map((k) => ({ k, s: DP.WIDGETS[k].size, o: {} })) }));
  await page.evaluate((l) => { location.hash = '#/mypage?l=' + l.slice(0, 41); }, all); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => /This link's layout couldn't be read/.test(document.querySelector('#main').innerText)), 'my page: a share link that was cut off says so');
  await page.evaluate((l) => { location.hash = '#/mypage?l=' + l; }, all); await page.waitForTimeout(9000);
  ok(await page.evaluate(() => /A shared layout/.test(document.querySelector('#main').innerText) && document.querySelectorAll('#mp-grid .mw').length === Object.keys(DP.WIDGETS).length && ![...document.querySelectorAll('.mw-body')].some((b) => /could not load/.test(b.innerText))), 'my page: a shared layout with every widget renders');
  { const vp = page.viewportSize(); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(400);   // (a sentence in a list's flex row fell into columns, a word or two wide, and made the page a third wider than a phone)
    const w = await page.evaluate(() => ({ page: document.documentElement.scrollWidth - innerWidth, L: [...document.querySelectorAll('#mp-grid .mw')].filter((c) => c.scrollWidth > c.clientWidth + 1).map((c) => c.querySelector('.mw-head').innerText.split('\n')[0]), one: (document.querySelector('#mp-grid').innerText.match(/(?<![\d.,-])1\s+(?:games|weeks|players|trades|moves|days)\b/g) || []).length, cols: [...document.querySelectorAll('#mp-grid .mwlist > li')].filter((l) => [...l.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim()) && l.children.length).length })); await page.setViewportSize(vp);
    ok(w.page <= 1 && !w.L.length && !w.cols && !w.one, 'my page: every widget fits a phone, a sentence stays a sentence, and nobody has "1 games" ' + JSON.stringify(w)); }
  await page.click('#mp-use'); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem('dp_mypage')).w.length === Object.keys(DP.WIDGETS).length && !/A shared layout/.test(document.querySelector('#main').innerText)), 'my page: "use it" saves the shared layout');
  await page.evaluate(() => { try { localStorage.removeItem('dp_mypage'); } catch (e) {} });
  await go('feed', 4000);
  ok(await page.evaluate(() => document.querySelectorAll('.feed li').length > 10 && document.querySelectorAll('.feed-day').length >= 2), 'league feed: items grouped by day');
  // Home's list: a trade the nightly log saw is one line, its players and picks not listed one by one as well
  const act = await page.evaluate(() => { const b = document.createElement('div'); b.innerHTML = DP.activityHtml(999); const li = [...b.querySelectorAll('li')].map((x) => x.innerText || x.textContent), T = DP.league.trades.filter((t) => /nightly log/.test(t.src || ''));
    return { want: T.length, got: li.filter((x) => / Trade: /.test(x)).length, twice: T.flatMap((t) => t.moves).filter((m) => m.kind === 'player' && li.some((x) => x.includes(m.label + ': ') && x.includes(DP.E.teamName[m.from] + ' → ' + DP.E.teamName[m.to]))).length }; });
  ok(act.want > 0 && act.got >= act.want && act.twice === 0, 'home: league activity has each trade as one line ' + JSON.stringify(act));
  await go('feed?team=ROO&days=all&k=trade', 4000);
  ok(await page.evaluate(() => [...document.querySelectorAll('.feed li')].every((li) => li.classList.contains('feed-trade')) && document.querySelectorAll('.feed li').length === (DP.league.trades || []).filter((t) => t.teams.includes('ROO')).length), 'league feed: team and kind filters');
  }
  if (PART === 4) {
  await go('records?view=badges', 5000);
  ok(await page.evaluate(() => document.querySelectorAll('#rb-badges[open] .grid .card').length === DP.E.teams.length && document.querySelectorAll('#rb-badges .tro').length > 10), 'this season, badges: a card per team with badges, open from the old address');
  await go('history', 3500);
  ok(await page.evaluate(() => [...document.querySelectorAll('#h-list .tradecol h3')].every((h) => !!h.querySelector('.gr'))), 'trade history: a grade for every side');
  await go('team/ROO?view=season', 7000);
  ok(await page.evaluate(() => /Carried by/.test(document.querySelector('#t-carry').innerText) && document.querySelectorAll('#t-carry tbody tr').length === 14), 'team hub: category carriers');
  ok(await page.evaluate(() => !DP.values || !!document.querySelector('#t-troph .tro') || document.querySelector('#t-troph').hidden), 'team hub: trophy case line');
  ok(await page.evaluate(() => !DP.simPreFor || !DP.simPreFor(DP.simPre) || DP.E.version > 1 || !!(DP.E._bsim && DP.E._bsim.pre)), 'boot: the precomputed season simulation is used when it matches');
  await go('power', 7000);
  ok(await page.evaluate(() => { const n = DP.E.teams.length; return document.querySelectorAll('.pwlist li').length === n && document.querySelectorAll('#pw-luck .luckbars').length === n && document.querySelectorAll('#pw-all .rkhub tbody tr').length === n && document.querySelectorAll('.rkhub .rk-n.top').length >= 9; }), 'power rankings: the list, every ranking side by side, schedule luck');
  // the Dashboard's two dynasty tiles, on a phone: their number is in the team's own row, on the screen
  const vp = page.viewportSize(); await page.setViewportSize({ width: 390, height: 844 });
  for (const [k, l] of [['prank', 'Dynasty power'], ['dv', 'Dynasty value']]) {
    await go('home', 2500); await page.evaluate((x) => [...document.querySelectorAll('#main a.stat')].find((a) => a.querySelector('.l').textContent === x).click(), l);
    const see = await page.waitForFunction(([key, x]) => { const v = DP.teamSummary()[DP.state.team][key], n = key === 'dv' ? DP.U.fmt(v, 0) : String(v), i = [...document.querySelectorAll('.rkhub thead th')].findIndex((h) => h.textContent === x), c = (document.querySelectorAll('.rkhub tr.mine td')[i] || {}), r = c.getBoundingClientRect && c.getBoundingClientRect(); return r && r.width && r.left > 60 && r.right <= innerWidth && r.top > 0 && r.bottom < innerHeight && c.innerText.trim().split(/\s+/).pop() === n ? c.innerText.trim() : ''; }, [k, l], { timeout: 15000 }).then((x) => x.jsonValue(), () => '');
    ok(see, 'dashboard: the tile ' + l + ' opens the table with its number on the screen (' + see + ')');
  }
  await page.setViewportSize(vp);
  await page.evaluate(() => { location.hash = '#/player/' + encodeURIComponent(DP.E.P.filter((p) => p.gm && p.ct === 'MNR').sort((a, b) => b.DV - a.DV)[0].id); }); await page.waitForTimeout(3000);
  ok(await page.evaluate(() => !!document.querySelector('.dvr .dvr-r') && /Floor/.test(document.querySelector('.dvr').innerText) && /Ceiling/.test(document.querySelector('.dvr').innerText)), 'player page: dynasty floor and ceiling');
  await page.evaluate(() => { location.hash = '#/player/' + encodeURIComponent(DP.E.P.filter((p) => p.gm && !p.G && p.age < 22 && DP.devCurve(p)).sort((a, b) => b.DV - a.DV)[0].id); }); await page.waitForTimeout(3000);
  ok(await page.evaluate(() => [...document.querySelectorAll('.card h3')].some((h) => /Development curve/.test(h.innerText)) && /curve|jump/i.test(document.querySelector('#main').innerText)), 'player page: development curve for a young skater');
  // whole careers: data/career.js (lines before 2023-24) merged in, and the career table shows them
  const oldId = await page.evaluate(() => { const O = DP.careerOld || {}; const p = DP.E.P.filter((q) => q.gm && O[q.id] && O[q.id].length >= 3 && q.car && q.car[0][0] < 20232024).sort((a, b) => b.DV - a.DV)[0]; return p ? p.id : null; });
  ok(!!oldId && await page.evaluate(() => DP.careerMerged === true), 'career.js: loaded and merged on a player page (' + oldId + ')');
  if (oldId) {
    await page.evaluate((id) => { location.hash = '#/player/' + encodeURIComponent(id); }, oldId); await page.waitForTimeout(2500);
    ok(await page.evaluate((id) => { const c = [...document.querySelectorAll('.card')].find((x) => /Career by league/.test((x.querySelector('h3') || {}).textContent || '')); const p = DP.E.byId[id]; return !!c && c.querySelectorAll('tbody tr').length === p.car.length && [...c.querySelectorAll('tbody tr td:first-child')].some((td) => /^20(0|1|2[0-2])/.test(td.textContent)); }, oldId), 'player page: career table includes the seasons before 2023-24');
  }
  await go('values?lens=model', 4000);
  ok(await page.evaluate(() => [...document.querySelectorAll('#v-t th')].some((t) => /Floor – ceiling/.test(t.innerText))), 'trade values: floor and ceiling column');
  ok(await page.evaluate(async () => { for (let i = 0; i < 60 && document.querySelector('#v-t') && !/%/.test(document.querySelector('#v-t tbody').innerText); i++) await new Promise((f) => setTimeout(f, 200)); const c = [...document.querySelectorAll('#v-t th')].findIndex((t) => /30 days/.test(t.innerText)), x = [...document.querySelectorAll('#v-t tbody tr')].map((r) => r.cells[c].innerText.trim()); return !DP.values || (c > 0 && x.filter((t) => /^[+-]?\d+%$/.test(t)).length > x.length / 2); }), 'trade values: the change of the last 30 days, filled in after the table');
  await go('cats?v=next', 4000);
  ok(await page.evaluate(() => document.querySelectorAll('.olk tbody tr').length === DP.E.teams.length && document.querySelectorAll('#ct-next .olk tbody td.hc').length === DP.E.teams.length * 15), 'category insights: next week, every team by category');
  await go('breakout', 4000);
  ok(await page.evaluate(() => document.querySelectorAll('#bo-t tbody tr').length > 10), 'breakout watch: the table');
  ok(await page.evaluate(() => [...document.querySelectorAll('#bo-t th')].some((t) => /Ice vs LY/.test(t.innerText))), 'breakout watch: the ice time column');
  ok(await page.evaluate(() => { const th = [...document.querySelectorAll('#bo-t th')].map((t) => t.innerText.replace(/[▾▴]/g, '').trim()), i = th.indexOf('History'); return i > 0 && [...document.querySelectorAll('#bo-t tbody tr')].some((r) => /^\d\/\d$/.test(r.children[i].innerText.trim())); }), 'breakout watch: history column from the comps');
  await go('lines?view=ice', 3000);
  ok(await page.evaluate(() => document.querySelectorAll('#us-t tbody tr').length > 10 && document.querySelectorAll('.uslist li').length >= 10), 'ice time: lists and the table');
  ok(await page.evaluate(() => { const h = [...document.querySelectorAll('#main h2')].find((x) => /Underused scorers/.test(x.textContent)); return h && h.closest('.card').querySelectorAll('li').length === Math.min(12, DP.underused().length) && [...document.querySelectorAll('#us-t th')].some((t) => /P\/60/.test(t.innerText)); }), 'ice time: underused scorers and the P/60 column');
  await go('cats', 3000);
  ok(await page.evaluate(() => [...document.querySelectorAll('.card h2')].some((h) => /What wins each category/.test(h.innerText))), 'category insights: what wins each category');
  await go('compare?ids=' + encodeURIComponent(await page.evaluate(() => DP.E.P.filter((p) => p.ice && p.gm).slice(0, 2).map((p) => p.id).join(','))), 3000);
  ok(await page.evaluate(() => /Ice time a game/.test(document.querySelector('#main').innerText) && /Dynasty ceiling/.test(document.querySelector('#main').innerText)), 'compare: ice time and floor/ceiling rows');
  await go('home', 4000);
  ok(await page.evaluate(() => DP.E.nowWeek() === null || DP.E.nowWeek() < 0 || [...document.querySelectorAll('.yw-todo li')].some((li) => /^(🌙\s*)?Today:/.test(li.innerText.trim()) || DP.idleText && li.innerText.indexOf(DP.idleText(DP.E.nowWeek())) >= 0) || !document.querySelector('.yw-todo')), 'dashboard: who plays today');
  await go('fa', 4000);
  ok(await page.evaluate(() => document.querySelectorAll('#fa-rise .uslist li').length > 0), 'free agents: on the rise');
  await go('player/' + encodeURIComponent(await page.evaluate(() => DP.E.P.find((p) => !p.G && p.dep && p.dep.ln === 'F1' && DP.linemates(p).line.length === 2).id)), 2000);
  ok(await page.evaluate(() => [...document.querySelectorAll('#main p')].some((x) => /Linemates/.test(x.textContent) && x.querySelectorAll('a').length >= 2)), 'player page: linemates from the depth chart');
  await page.waitForTimeout(2600);
  ok(await page.evaluate(() => document.querySelectorAll('.pjump .chip').length >= 4), 'player page: section chips');
  await page.evaluate(() => scrollTo(0, 0)); await page.click('.pjump .chip >> nth=-1'); await page.waitForTimeout(1200);
  ok(await page.evaluate(() => scrollY > 300 && /#\/player\//.test(location.hash)), 'player page: a section chip scrolls to its card and keeps the page');
  ok(await page.evaluate(() => { const id = decodeURIComponent(location.hash.split('/')[2] || ''), c = DP.comps && DP.comps.by[id]; const h = [...document.querySelectorAll('#main h2')].find((x) => /seasons like his/.test(x.textContent)); return c ? !!h && h.closest('.card').querySelectorAll('tbody tr').length === c.c.length : !h; }), 'player page: historical comps');
  ok(await page.evaluate(() => { const d = document.createElement('div'); d.className = 'lz'; d.textContent = 'Loading the test…'; document.querySelector('#main').prepend(d); DP.stuckError('test error'); return /Something went wrong/.test(d.innerText) && !!d.querySelector('button'); }), 'a page stuck on "Loading" after an error shows a message and a reload button');
  ok(await page.evaluate(() => { document.querySelectorAll('#main .lz').forEach((x) => { x.className = ''; }); const say = (f, m) => { const d = document.createElement('div'); d.className = 'lz'; d.textContent = 'Loading the test…'; document.querySelector('#main').prepend(d); window.dispatchEvent(new window.ErrorEvent('error', { filename: f, message: m })); const r = /Something went wrong/.test(d.innerText); d.remove(); return r; }, o = location.origin + '/assets/js/x.js'; return [say('chrome-extension://abc/x.js', 'nope'), location.protocol !== 'file:' && say('', 'Script error.'), say(o, 'ResizeObserver loop limit exceeded'), say(o, 'x is not defined')].join(); }) === 'false,false,false,true', '... after an error of its own, not one of a browser extension or the browser\'s note about sizes');
  await go('picks', 5000);
  ok(await page.evaluate(() => { const n = DP.E.teams.length; return document.querySelectorAll('#p-race .dr-t tbody tr').length === n && document.querySelectorAll('.dr-heat i').length === n * n && document.querySelectorAll('#p-own tbody tr').length === n && document.querySelectorAll('#p-inv tbody tr').length === n; }), 'draft picks: every team\'s chance at each pick, the owners and the inventory');
  await go('player/' + encodeURIComponent(await page.evaluate(() => DP.E.P.find((p) => !p.G && p.age >= 29 && p.age < 33 && p.gm).id)), 4000);
  ok(await page.evaluate(() => [...document.querySelectorAll('.pgrid .tbl-wrap')].every((w) => w.scrollWidth <= w.clientWidth + 1) && [...document.querySelectorAll('.pstat .pbar > span')].length > 5), 'player: the stat table and the outlook fit side by side at 1360 px (percentile numbers in view)');
  ok(await page.evaluate(() => /Age outlook/.test((document.querySelector('.pc-ageout') || {}).innerText || '')), 'player page: age outlook');
  await go('aging', 3500);
  ok(await page.evaluate(() => document.querySelectorAll('.olk tbody tr').length >= 12 && document.querySelectorAll('.lz svg').length >= 2 && /goals peak at/.test(document.querySelector('.lz .callout').innerText)), 'aging curves: findings, charts and heatmap');
  ok(await page.evaluate(() => document.querySelectorAll('td.agd').length === DP.E.teams.length * (DP.AGEDRIFT_MAP.length + 1)), 'aging curves: age drift for every team');
  ok(await page.evaluate(() => { const a = document.querySelector('.lz a[href*="at=tj-age"]'); return a ? a.getAttribute('href').indexOf('#/team/' + DP.state.team + '?') === 0 : !DP.state.team; }), 'aging curves: your veterans are one tap away, on the Team Hub');
  await page.click('[data-pos="D"]'); await page.waitForTimeout(2000);
  ok(await page.evaluate(() => /pos=D/.test(location.hash) && /Defensemen/.test(document.querySelector('.lz .callout').innerText)), 'aging curves: defense');
  const gBefore = await page.evaluate(() => [...document.querySelectorAll('.olk tbody tr')].find((r) => /^Goals/.test(r.innerText)).innerText);
  await page.click('#ag-surv'); await page.waitForTimeout(1800);
  ok(await page.evaluate((b) => /surv=1/.test(location.hash) && document.querySelector('#ag-surv').checked && [...document.querySelectorAll('.olk tbody tr')].find((r) => /^Goals/.test(r.innerText)).innerText !== b, gBefore), 'aging curves: counting players who leave the NHL changes the curves');
  await page.click('[data-pos="G"]'); await page.waitForTimeout(2000);
  ok(await page.evaluate(() => /pos=G/.test(location.hash) && /save % peaks at/.test(document.querySelector('.lz .callout').innerText) && document.querySelectorAll('.lz svg').length >= 2 && document.querySelectorAll('.olk tbody tr').length === 4), 'aging curves: goalies');
  await go('rater', 3000);
  ok(await page.evaluate(() => [...document.querySelectorAll('#rt-t th')].some((t) => /vs preseason/.test(t.innerText))), 'player rater: vs preseason column');
  await go('scenarios', 3000);   // the old address: a card of This week's race now
  await page.click('.scn-b[data-v="1"]'); await page.waitForFunction(() => document.querySelectorAll('#sc-out tbody tr').length > 0, null, { timeout: 40000 }).catch(() => 0);   // (the simulation takes as long as the machine is busy)
  ok(await page.evaluate(() => /^#\/race\?f=/.test(location.hash) && document.querySelectorAll('#sc-out tbody tr').length === DP.E.teams.length && document.querySelectorAll('.scn-b.on[data-v="1"]').length === 1), 'playoff race, what if: a pick re-simulates the season and stays in the link');
  { // the pick changed the address under the table: sorted by hand before or after it, a reload shows it the same way
    const head = (p = page) => p.evaluate(() => { const t = document.querySelector('#rc-line th.sorted'); return t ? t.textContent.trim() : ''; }), tap = (k, p = page) => p.waitForFunction((x) => { const t = [...document.querySelectorAll('#rc-line th.sortable')].find((y) => y.textContent.trim().startsWith(x)); if (t) t.click(); return !!t; }, k, { timeout: 15000 });   // (found and pressed in one go: the table can be drawn again at any moment, and a press on the one before it says nothing)
    await tap('Points'); await page.click('.scn-b[data-v="-1"]'); await page.waitForTimeout(300); const a = await head();
    await page.reload();
    // (the page draws it once without the column that needs the value history: the sort comes with the second drawing)
    await page.waitForFunction(() => { const t = document.querySelector('#rc-line th.sorted'); return t && /^Points/.test(t.textContent.trim()); }, null, { timeout: 15000 }).catch(() => 0); const b = await head();
    ok(/^Points/.test(a) && a === b, `playoff race: the table stays sorted through a pick and a reload (${a} -> ${b})`);
    // ... and sorted again after the pick, before the value history is there: its column (Odds, 7 days) comes with a second drawing,
    // which threw the order away, now or after a reload. A slow browser met that by luck: in this tab the file waits for __go()
    const late = await ctx.newPage(); late.on('pageerror', (e) => errs.push(e.message));
    await late.addInitScript(() => {
      let W = []; const put = Node.prototype.appendChild;
      Node.prototype.appendChild = function (n) { if (W && /data\/(values|mp)\.js/.test(n.src || '')) { W.push(() => put.call(this, n)); return n; } return put.call(this, n); };
      window.__go = () => { const w = W; W = null; w.forEach((f) => f()); };
    });
    const cols = (more) => late.waitForFunction((x) => { const T = [...document.querySelectorAll('#rc-line th')].map((t) => t.textContent); return T.length && T.some((t) => /^(Odds,|Trend)/.test(t)) === x; }, more, { timeout: 20000 }).then(() => 1, () => 0);
    const come = async () => { await late.evaluate(() => window.__go()); return await cols(true) ? head(late) : 'its last column never came'; }, again = async () => { await late.reload(); return await cols(false) ? head(late) : 'its last column was there at once'; };
    const pick = async (v) => { await late.waitForFunction((x) => { const b = document.querySelector(`.scn-b.on[data-v="${x}"]`) || document.querySelector(`.scn-b[data-v="${x}"]`); if (b) b.click(); return !!b; }, v); await late.waitForTimeout(300); };   // (the what-if card comes after the page's first draw, by now often later than the table)
    await late.goto(URL + 'race?at=rc-whatif'); await cols(false); await pick(1); await tap('Team', late); const c = await head(late), c2 = await come();
    ok(/^Team/.test(c) && c === c2, `playoff race: sorted after the pick, still so when the last column comes (${c} -> ${c2})`);
    await again(); await tap('Points', late); const d = await head(late), d2 = await again(), d3 = await come();
    ok(/^Points/.test(d) && d === d2 && d === d3, `playoff race: sorted before the last column was there, the same after a reload, without it and with it (${d} -> ${d2} -> ${d3})`);
    await tap('Odds', late); const o1 = await head(late); await again(); await pick(-1); await again(); const o2 = await come();
    ok(/^Odds/.test(o1) && o1 === o2, `playoff race: sorted by the last column, the order waits for it through a pick and two reloads (${o1} -> ${o2})`);
    // ... and while the odds are worked out again (a new score): the table that stays on the screen meanwhile can be sorted, and the new one follows
    await late.evaluate(() => { const g = DP.getSim, W = []; DP.getSim = function (...a) { W.push(() => g.apply(DP, a)); }; window.__sim = () => { DP.getSim = g; W.forEach((f) => f()); }; DP.render(); document.querySelector('#rc-line').dataset.old = '1'; });
    await tap('Team', late); const r1 = await head(late); await late.evaluate(() => window.__sim()); await late.waitForSelector('#rc-line:not([data-old]) tbody tr', { timeout: 15000 }).catch(() => 0); const r2 = await head(late), gone = await late.evaluate(() => DP.ui._tk.filter((x) => !x.el.isConnected).length);
    ok(/^Team/.test(r1) && r1 === r2 && !gone, `playoff race: sorted while the odds are worked out again, the same after (${r1} -> ${r2}, ${gone} tables gone and still followed)`);
    // ... and Buy Low, Sell High, which is drawn again with MoneyPuck's columns: also the search, and the place in the box
    await late.goto('about:blank'); await late.goto(URL + 'luck'); await late.waitForSelector('#lk-t tbody tr'); await late.evaluate(() => [...document.querySelectorAll('#lk-t th.sortable')].find((t) => /^SOG/.test(t.textContent)).click());
    await late.focus('#lk-t [data-r=q]'); await late.keyboard.type('an'); const n1 = await late.evaluate(() => document.querySelectorAll('#lk-t th').length); await late.evaluate(() => window.__go()); await late.waitForFunction((x) => document.querySelectorAll('#lk-t th').length > x, n1, { timeout: 15000 }).catch(() => 0);
    await late.keyboard.type('d'); const lk = await late.evaluate((x) => [document.querySelectorAll('#lk-t th').length > x, document.querySelector('#lk-t th.sorted').textContent.trim(), document.querySelector('#lk-t [data-r=q]').value].join(' '), n1);
    ok(/^true SOG\s▾ and$/.test(lk), `buy low: sorted and typing when the last columns come, it goes on (${lk})`);
    await late.close();
    // ... and on the page Back puts back as it was, which draws no table: its tables follow the address all the same, and no table is followed twice
    await go('values', 1500); await page.goBack(); await page.waitForFunction(() => /^#\/race/.test(location.hash) && document.querySelector('#rc-line th.sorted') && document.querySelector('.scn-b')); await page.waitForTimeout(300);
    await page.evaluate(() => document.querySelector('.scn-b[data-v="-1"]').click()); await page.waitForTimeout(300); await tap('Points'); const e = await head(), tk = await page.evaluate(() => DP.ui._tk.filter((x) => !x.el.isConnected).length); await page.reload();
    await page.waitForFunction(() => { const t = document.querySelector('#rc-line th.sorted'); return t && /^Points/.test(t.textContent.trim()); }, null, { timeout: 15000 }).catch(() => 0); const f = await head();
    ok(/^Points/.test(e) && e === f && !tk, `playoff race: sorted on the page Back put back, the same (${e} -> ${f}, ${tk} tables gone and still followed)`);
  }
  await go('calendar', 3000);
  ok(await page.evaluate(() => document.querySelectorAll('.cal th.cal-d').length >= 6 && document.querySelectorAll('.cal td.cal-g').length > 20), 'weekly calendar: players by night');
  await go('rater', 3000);
  ok(await page.evaluate(() => document.querySelectorAll('#rt-t tbody tr').length > 50 && /Value/.test(document.querySelector('#rt-t thead').innerText)), 'player rater: the table');
  await go('rater?per=1&pos=G', 3000);
  ok(await page.evaluate(() => /Value \/ game/.test(document.querySelector('#rt-t thead').innerText) && document.querySelectorAll('#rt-t tbody tr').length > 10), 'player rater: goalies per game');
  await go('fixtures', 6000);
  ok(await page.evaluate(() => document.querySelectorAll('.sgrid tbody tr').length === DP.E.teams.length && document.querySelectorAll('.sgrid td.sg.W').length === document.querySelectorAll('.sgrid td.sg.L').length), 'season grid: a row per team, wins and losses balance');
  { // the weeks ahead fill in cell by cell: the table is drawn at first and once more at the end, not after every week (a fifth of the page's work), and ends as a table drawn in one go
    const gp = await ctx.newPage(); gp.on('pageerror', (e) => errs.push(e.message)); const gu = page.url().split('#')[0]; await gp.goto(gu + '#/rules'); await gp.waitForFunction(() => window.DP && DP.E && DP.E.P && document.querySelector('#main .foot'));
    await gp.evaluate(() => { window.__g = { tables: new Set(), cells: 0, one: null }; new MutationObserver((L) => { const t = document.querySelector('.sgrid'); if (t) __g.tables.add(t); L.forEach((m) => m.addedNodes.forEach((x) => { if (x.tagName === 'TD' && m.target.tagName === 'TR' && document.contains(x)) __g.cells++; })); }).observe(document.body, { childList: true, subtree: true }); location.hash = '#/fixtures'; });
    await gp.waitForFunction(() => document.querySelector('.sgrid') && !document.querySelector('.sgrid td[data-w]') && !/…/.test(document.querySelector('.sgrid tbody').textContent), null, { timeout: 60000 }).catch(() => 0); await gp.waitForTimeout(300);
    const r = await gp.evaluate(() => { const G = DP.gridData(), ts = [...document.querySelectorAll('.sgrid tbody tr')], bad = [], n = G.rows.reduce((q, x) => q + x.cells.filter((c) => c.p !== undefined).length, 0);
      const byT = {}; G.rows.forEach((x) => { byT[x.t] = x; });
      ts.forEach((tr) => { const x = byT[((/team\/([^"?]+)/.exec(tr.querySelector('.sgn').innerHTML) || [])[1])], c0 = tr.cells.length - G.weeks; if (!x) return bad.push('no row');
        for (let i = 0; i < G.weeks; i++) { const c = x.cells.find((y) => y.n === i + 1), t = tr.cells[c0 + i].textContent, w = !c ? '' : DP.U.teamAbbr(c.o) + (c.live ? c.live.W + '-' + c.live.L + ' ●' : c.res ? c.s.W + '-' + c.s.L : c.p !== undefined ? Math.round(c.p * 100) + '%' : ''); if (t !== w) bad.push(i + 1 + ': ' + t + ' / ' + w); } });
      return { tables: __g.tables.size, cells: __g.cells, ahead: n, bad: bad.slice(0, 4), nb: bad.length, rows: ts.length, teams: G.rows.length }; });
    ok(r.rows > 1 && r.rows === r.teams && !r.nb && r.tables <= 2 && (!r.ahead || r.cells > 0), `season grid: the weeks ahead fill in cell by cell (${r.tables} tables drawn, ${r.cells} cells filled of ${r.ahead} ahead${r.nb ? '; wrong: ' + r.bad.join(', ') : ''})`);
    await gp.close();
  }
  // favorites: star a page in the menu, it shows in Favorites at the top; the phone tab bar can be changed
  await page.evaluate(() => { try { localStorage.removeItem('dp_favs'); localStorage.removeItem('dp_tabs'); localStorage.setItem('dp_toured', '1'); } catch (e) {} });   // (until the tour was seen, its two lines stand above everything)
  await go('home', 1500);
  await page.evaluate(() => { const b = document.querySelector('#nav [data-fav="feed"]'); b.click(); });
  await page.waitForTimeout(400);
  ok(await page.evaluate(() => /favorites/i.test(document.querySelector('#nav .grp').innerText) && document.querySelector('#nav .navi a').getAttribute('href') === '#/feed' && JSON.parse(localStorage.getItem('dp_favs'))[0] === 'feed'), 'menu: a starred page is pinned to Favorites');
  await page.evaluate(() => { DP.setTabs(['home', 'mypage', 'live', 'feed']); });
  ok(await page.evaluate(() => [...document.querySelectorAll('#tabbar a')].map((a) => a.getAttribute('href')).join() === '#/home,#/mypage,#/live,#/feed'), 'phone tab bar: the chosen pages');
  await page.evaluate(() => { DP.setFavs([]); DP.setTabs(DP.TAB_DEFAULT.slice()); });
  }
  if (PART === 5) {
  await go('path?n=500', 2500);
  await page.click('#pt-go'); await page.waitForFunction(() => /Done:/.test((document.querySelector('#pt-prog') || {}).innerText || ''), null, { timeout: 120000 }).catch(() => {});
  // 12 free agents, 24 players on other teams and up to 8 more whose salary fits the cap space, each with a cap-fit cell
  ok(await page.evaluate(() => { const n = DP.pathCandidates(DP.state.team, 12, 24, 8).length, rows = [...document.querySelectorAll('#pt-tab tbody tr')]; return n >= 36 && rows.length === n && rows.every((r) => /fits|over/.test(r.cells[4].innerText)) && /Baseline:/.test(document.querySelector('#pt-prog').innerText); }), 'trade deadline, which one player: the search runs and ranks every candidate, with salary and cap fit');
  // (the cap with the injured players back: "fits" was said against the space of a team that has none left once they are)
  { const F = await page.evaluate(() => { const c = DP.E.capWithIR(DP.state.team), bad = []; document.querySelectorAll('#pt-tab tbody tr').forEach((r) => { const s = +/\$([\d.]+)M/.exec(r.cells[3].innerText)[1], t = r.cells[4].innerText.trim(), w = s <= c.low + 0.005 ? /^fits$/ : s <= c.space - 0.05 ? /^fits today, \$[\d.]+M over with IR back$/ : s > c.space + 0.05 ? /^\$[\d.]+M over$/ : /./; if (!w.test(t)) bad.push([r.cells[0].innerText, s, t]); }); return { low: c.low, space: c.space, bad, core: DP.pathCandidates(DP.state.team, 12, 24, 8).filter((p) => p.gm && DP.core(p)).length }; }); ok(!F.bad.length && !F.core, 'which one player: "fits" counts the injured players back, and nobody is probably not for sale', F); }
  await go('feed?view=moves', 4500);
  ok(await page.evaluate(() => document.querySelectorAll('.fmlist li').length >= 3 && document.querySelectorAll('#mv-log tbody tr').length > 10), 'league feed, pickups and drops: the best pickups and the full log');
  await go('history', 3500);
  ok(await page.evaluate(() => !DP.values || [...document.querySelectorAll('.h-since')].some((x) => /Since the trade/.test(x.innerText))), 'trade history: value since the trade');
  await go('records?view=days', 6000);
  ok(await page.evaluate(() => !DP.weekDays || document.querySelectorAll('#rb-days .rec').length === 13), 'records: best single days');
  await go('records?view=players', 5000);
  ok(await page.evaluate(() => document.querySelectorAll('#rb-mvp li').length >= 12), 'records: MVP race');
  ok(await page.evaluate(() => /instead of|aren't published/.test(document.querySelector('#rb-regret').innerText)), 'records: biggest lineup regrets');
  await go('team/ROO?view=season', 7000);
  ok(await page.evaluate(() => document.querySelectorAll('.wkchip .wkflow svg').length >= Math.min(3, DP.E.history().weeks.length)), 'team hub: day-by-day line in each week');
  ok(await page.evaluate(() => { const g = document.querySelector('#t-grade'); return !!g && !g.hidden && /GM report card/.test(g.innerText) && g.querySelectorAll('.gr').length === 6; }), 'team hub: GM report card line');
  ok(await page.evaluate(() => { const b = document.querySelector('#t-regret'); return !!b && /weeks had|clean sheet|After the first week/.test(b.innerText) && document.querySelectorAll('#t-regret li').length === DP.teamRegrets('ROO', DP.E.history().weeks.map((w) => w.n)).length; }), 'team hub: lineup regrets');
  ok(await page.evaluate(() => !document.querySelector('#tj-season h3')), 'team hub: the odds night by night are on the Playoff Picture only');
  await page.evaluate(() => { location.hash = '#/compare?ids=' + encodeURIComponent(DP.E.P.filter((p) => p.gm).slice(0, 2).map((p) => p.id).join(',')); }); await page.waitForTimeout(2500);
  ok(await page.evaluate(() => !DP.values || !!document.querySelector('#cmp-vt svg')), 'compare: value through the season');
  await go('lines?view=moves', 2500);
  ok(await page.evaluate(() => !DP.depthLog || (document.querySelectorAll('#ln-t tbody tr').length > 10 && !!document.querySelector('.foot'))), 'line changes: one row per player who moved');
  const netRows = await page.evaluate(() => document.querySelector('#ln-t').innerText.match(/(\d+) rows/));
  await go('lines?all=1', 2500);
  const allRows = await page.evaluate(() => document.querySelector('#ln-t').innerText.match(/(\d+) rows/));
  ok(netRows && allRows && +allRows[1] >= +netRows[1], 'line changes: every nightly change >= one row per player');
  await go('rivals?a=ROO&b=SPG', 2500);
  ok(await page.evaluate(() => document.querySelectorAll('.tp-row.cat').length === 15 && document.querySelectorAll('.tp-pl li').length === 20), 'tale of the tape: 15 categories and both top tens');
  await page.click('#tp-swap'); await page.waitForTimeout(1200);
  ok(/a=SPG&b=ROO/.test(await page.evaluate(() => location.hash)), 'tale of the tape: swap sides');
  await page.evaluate(() => { const e = document.querySelector('#tp-b'); e.value = 'SPG'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await page.waitForTimeout(1200);
  ok(/a=ROO&b=SPG/.test(await page.evaluate(() => location.hash)), 'tale of the tape: picking the same team on both sides swaps instead');
  await go('tour', 1500);
  ok(await page.evaluate(() => document.querySelectorAll('.tour-step').length === 6 && document.querySelectorAll('#league-year li').length > 5 && [...document.querySelectorAll('a.tour-item, #league-year li a')].every((a) => DP.pages[a.getAttribute('href').slice(2).split('?')[0]])), 'start here: every step and link works');

  // ---- the jobs a manager does over and over on a phone: what was picked is remembered, and the way on is on the screen
  const jc = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await jc.addInitScript(() => { try { if (!localStorage.getItem('dp_team')) { localStorage.setItem('dp_team', JSON.stringify('ROO')); localStorage.setItem('dp_tourSeen', 'true'); localStorage.setItem('dp_visitSince', String(Date.now() - 8 * 864e5)); localStorage.setItem('dp_visitAt', String(Date.now())); } } catch (e) {} });
  await jc.route(/^https?:/, (r) => r.abort()); const J = await jc.newPage(); J.on('pageerror', (e) => errs.push(e.message));
  const jgo = async (r) => { await J.goto(URL + r); await J.waitForTimeout(1500); }, top = (sel) => J.evaluate((x) => { const e = [...document.querySelectorAll(x)].filter((y) => y.offsetHeight)[0]; return e ? Math.round(e.getBoundingClientRect().top + scrollY) : null; }, sel);
  await jgo('home'); ok(await top('.since') < await top('.stats6') && await J.evaluate(() => { const a = document.querySelector('.hero.yw .hero-tx a[href="#/matchup"]'); return !!a && a.innerText.includes(DP.U.teamName(DP.E.opponent('ROO', DP.E.lockWeek()))); }), 'phone, Dashboard: what changed since the last visit comes before the numbers, next week\'s opponent is a link');
  ok(await J.evaluate(() => { const t = document.querySelector('#main').innerText, k = DP.lockText(DP.E.lockWeek()).replace(/ \(in .*/, ''); return t.split(k).length === 2; }), 'phone, Dashboard: when the lineups lock is said once');
  ok(await J.evaluate(() => { const b = [...document.querySelectorAll('button, .btn, summary')], us = (e) => { const c = getComputedStyle(e); return c.userSelect || c.webkitUserSelect; }; return matchMedia('(pointer: coarse)').matches && b.length > 5 && b.every((e) => us(e) === 'none') && us(document.querySelector('#main p')) !== 'none'; }), 'phone: a button held a moment too long is pressed, its words aren\'t selected (an iPhone did); a sentence still can be');
  await jgo('team/ROO'); ok(await top('.tviews') < await top('.needs') && await top('.tviews') < 700, 'phone, Team Hub: the four views are on the first screen'); await J.tap('[data-tview=roster]'); await J.waitForTimeout(500);
  { const z = await J.evaluate(() => { const r = document.querySelector('#tj-roster').getBoundingClientRect(), p = document.querySelector('#tj-roster tbody a.plink').getBoundingClientRect(); return [r.top, p.top, p.bottom, document.getElementById('tabbar').getBoundingClientRect().top + ((document.querySelector('#main > .fxstale') || {}).offsetHeight || 0)].map(Math.round); });   // (while Fantrax is out of reach a note about it stands above every page)
    ok(z[0] > 60 && z[1] > z[0] && z[2] < z[3] - 8, '... and a tap on Roster shows the roster, its first player on the same screen ' + z); }
  await jgo('team/ROO?view=week'); ok(await J.evaluate(() => { const a = [...document.querySelectorAll('#tj-lineup a')].filter((x) => /Set it in Fantrax/.test(x.innerText))[0]; return !!a && a.href === DP.league.fantrax.url; }), '... the lineup check links to Fantrax, where it is set');
  await jgo('live'); ok(await J.evaluate(() => { const L = [...document.querySelectorAll('.lv-card')].map((c) => [c.querySelector('.lv-swing'), c.querySelector('.lv-cats')]).filter((x) => x[0]); window._lvn = L.length; return document.querySelectorAll('.lv-card').length > 0 && L.every((x) => x[1] && x[0].compareDocumentPosition(x[1]) === 4); }), 'phone, Live: the categories up for grabs stand above the table (' + await J.evaluate(() => window._lvn) + ' matchups have some)');
  await jgo('form'); ok(await J.evaluate(() => (() => { const h = [...document.querySelectorAll('#main .fmlist')].map((u) => [u.parentNode.querySelector('h2').innerText, [...u.querySelectorAll('.fmr b')].map((b) => +b.innerText.replace('−', '-'))]), down = (L, k) => L.every((v, i) => !i || k * (L[i - 1] - v) >= 0); return h.length === 4 && /Your hottest/.test(h[0][0]) && /Your coldest/.test(h[1][0]) && [0, 2].every((i) => down(h[i][1], 1)) && [1, 3].every((i) => down(h[i][1], -1)) && h[1][1][0] < 0; })()), 'phone, Hot & Cold: your own hottest and coldest first, every list in the order of its number');
  // (inside the table's own box, not only the window; whatever players come first: the longest status is put on the first page)
  await jgo('injuries'); const I1 = await J.evaluate(() => { const L = DP.research.injuries.items, me = L.filter((x) => x.p && x.p.gm)[0], was = me.status; me.status = 'Game-time decision'; DP.pages.injuries.render(document.querySelector('#main')); me.status = was; const h = [...document.querySelectorAll('#inj th')], t = h.filter((x) => /return/i.test(x.innerText))[0], b = document.querySelector('#inj table').parentElement.getBoundingClientRect(); return { cols: h.length, right: t ? Math.round(t.getBoundingClientRect().right) : null, box: Math.round(b.right), rows: document.querySelectorAll('#inj tbody tr').length, back: [...document.querySelectorAll('#inj tbody tr')].filter((r) => /Day-to-day|Week-to-week|Months|Season|Practicing/.test(r.innerText)).length }; });
  ok(I1.right !== null && I1.right <= I1.box && I1.rows > 5 && I1.back > 0, 'phone, Injuries: the expected return is in sight without scrolling sideways ' + JSON.stringify(I1));
  await jgo('fa'); await J.evaluate(() => document.querySelector('#fa-t tbody a.plink').click()); await J.waitForSelector('#modal-bg.open [data-cmp]'); await J.tap('#modal-bg.open [data-cmp]'); await J.tap('#toast a'); await J.waitForTimeout(900);
  ok(await J.evaluate(() => location.hash === '#/compare' && !document.querySelector('#modal-bg.open') && document.querySelectorAll('.cmp-h').length === 1), 'phone, + Compare: the message leads to the comparison');
  const C1 = await J.evaluate(() => [[...document.querySelectorAll('.cmp-add [data-addc]')].map((b) => b.dataset.addc), DP.E.roomMoves('ROO', DP.E.lockWeek()).filter((x) => x.how === 'drop').slice(0, 4).map((x) => x.p.id)]); await J.tap('.cmp-add [data-addc]'); await J.waitForTimeout(700);
  ok(C1[0].length > 0 && C1[0].join() === C1[1].join() && await J.evaluate(() => document.querySelectorAll('.cmp-h').length === 2 && /^Like/.test(document.querySelector('.cmp-add').innerText)), '... beside a free agent it offers the ones you could drop for him, one tap each');
  const K1 = await J.evaluate(() => DP.E.rosters.ROO.filter((p) => p.ct === 'BID' && p.r).sort((a, b) => b.sal26 - a.sal26)[0].id); await jgo('team/ROO?view=roster'); await J.evaluate((k) => document.querySelector('#t-roster a.plink[data-pid="' + k + '"]').click(), K1); await J.waitForSelector('#modal-bg.open.qv a[href*="at=pc-cy"]'); await J.tap('#modal-bg.open.qv a[href*="at=pc-cy"]'); await J.waitForTimeout(1500);
  ok(await J.evaluate((k) => { const r = document.querySelector('#main #pc-cy').getBoundingClientRect(); return DP.U.parseHash().arg === k && r.top > 50 && r.top < 500; }, K1), 'phone, a player\'s quick view: his salary leads to what he costs each season');
  // Free Agents: no list in the wrong order while the fits are worked out (a name changed under the finger), and none to wait for the second time
  await jgo('rules'); const F1 = await J.evaluate(async () => {
    const see = async () => { const seen = [], first = () => { const a = document.querySelector('#fa-t tbody tr:nth-child(1) a.plink'); return a && getComputedStyle(a).visibility === 'visible' ? a.innerText : ''; }, t0 = performance.now(); let early = 0; location.hash = '#/fa';
      while (performance.now() - t0 < 20000) { await new Promise((r) => requestAnimationFrame(r)); const n = first(), st = (document.querySelector('#fa-status') || {}).textContent || ''; if (/Working out/.test(st) && document.querySelector('#fa-t tbody tr')) early++; if (n && seen[seen.length - 1] !== n) seen.push(n); if (/Worked out for all/.test(st) && n) { if (performance.now() - t0 > 600) break; } } return { seen, early }; };
    DP._faFits = null; const a = await see(); location.hash = '#/rules'; await new Promise((r) => setTimeout(r, 700)); const b = await see(), E = DP.E, best = E.P.filter((p) => !p.gm && p.r && p.projGP >= 5).sort((x, y) => E.gain('ROO', [y], []).total - E.gain('ROO', [x], []).total)[0].n; return { a, b, best };
  });
  ok(F1.a.early > 0 && F1.a.seen.join() === F1.best && F1.b.early === 0 && F1.b.seen.join() === F1.best, 'phone, Free Agents: the first name seen is the best fit and stays it; the second visit has no wait ' + JSON.stringify(F1));
  // who makes room is named above the best adds: the first ones of "Making room", a screen further down; a wide window has the two side by side
  const G1 = await J.evaluate(() => { const wi = DP.E.lockWeek(); return DP.E.teams.filter((t) => { const X = DP.pickupData(t, wi, 20), r = X && X.good[0]; return r && r.net >= DP.E.WASH && r.R.over > 0 && r.R.moves.length >= r.R.over; })[0] || null; });
  if (G1) {
    await jgo('pickup?team=' + G1); await J.waitForSelector('#pk-room'); const go1 = () => J.evaluate(() => { const g = document.querySelector('.pk-go'), n = g ? g.querySelectorAll('a.plink').length : 0, ids = (x) => [...x.querySelectorAll('a.plink')].map((a) => a.dataset.pid); return { h: g ? g.offsetHeight : 0, up: !!g && g.getBoundingClientRect().bottom <= document.querySelector('#pk-best').getBoundingClientRect().top, mine: g ? ids(g).join() : '', room: ids(document.querySelector('#pk-room ul')).slice(0, n).join(), over: +(/so (\d+) players have/.exec(document.querySelector('#pk-room').innerText) || [0, 1])[1], n }; });
    const g1 = await go1(); await J.setViewportSize({ width: 1200, height: 844 }); const g2 = await go1(); await J.setViewportSize({ width: 390, height: 844 });
    ok(g1.h > 0 && g1.up && g1.n === g1.over && g1.n > 0 && g1.mine === g1.room && g2.h === 0, 'phone, Pickup Planner: who makes room stands above the best adds, the same as in Making room ' + JSON.stringify([G1, g1, g2.h]));
  } else console.log('–    no team needs room for a pickup this week');
  await jgo('trade'); const T1 = await J.$eval('[data-team="1"]', (e) => e.value); await J.selectOption('[data-team="1"]', 'SPG'); await J.waitForTimeout(700); await jgo('home'); await jgo('trade');
  ok(T1 !== 'SPG' && await J.$eval('[data-team="1"]', (e) => e.value) === 'SPG', 'phone, Trade Machine: it opens with the team of the last deal'); await jgo('trade?t=ROO,CGN'); ok(await J.$eval('[data-team="1"]', (e) => e.value) === 'CGN', '... a link says otherwise');
  await jgo('trade'); await J.tap('#tr-clear'); await J.waitForTimeout(500); await jgo('home'); await jgo('trade'); ok(await J.$eval('[data-team="1"]', (e) => e.value) === T1, '... and Clear forgets it');
  await jgo('radar'); await J.selectOption('#rd-scope', 'mine'); await J.waitForTimeout(700); await jgo('home'); await jgo('radar'); ok(await J.$eval('#rd-scope', (e) => e.value) === 'mine', 'phone, Radar: it opens on the prospects looked at the last time');
  await jgo('radar?scope=fa'); ok(await J.$eval('#rd-scope', (e) => e.value) === 'fa', '... a link says otherwise'); await J.selectOption('#rd-scope', ''); await J.waitForTimeout(500); await jgo('home'); await jgo('radar'); ok(await J.$eval('#rd-scope', (e) => e.value) === '', '... and All prospects is kept too');
  await jc.close();
  }
  if (PART === 6) {
  // ---- Watchlist: star a prospect from the rankings, it shows on the Watchlist tab
  await go('radar?tab=rank', 2500);
  await page.click('#rd-body button[data-watch]'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('dp_watch') || '{}')).length === 1), 'watchlist: a star saves the prospect on this device');
  await go('radar?tab=watch', 2000);
  ok(await page.evaluate(() => document.querySelectorAll('#wl-t tbody tr').length === 1), 'watchlist: the tab lists him');
  await page.evaluate(() => localStorage.removeItem('dp_watch'));

  // ---- Mock draft: draft for a team to the end
  await go('mock?team=M.M');
  for (let i = 0; i < 10; i++) { const b = await page.$('[data-draft]'); if (!b) break; await b.click(); await page.waitForTimeout(250); }
  ok(await page.evaluate(() => /Draft complete/.test(document.querySelector('#main').innerText)), 'mock: draft completes');
  ok(await page.evaluate(() => [...document.querySelectorAll('#mk-log tbody tr')].every((r) => r.children[2].innerText.trim())), 'mock: every pick filled');

  // ---- Auction plan (a tab of the Offseason Planner). Back to it keeps the pool's sort and search (its fits are worked out over a few turns the first time).
  // Another team's page, not the same address again: a page.goto to the address already open replaces its history entry
  await go('offseason?tab=auction&team=M.M', 1500); await page.waitForSelector('#ap-pool table', { timeout: 20000 });
  ok(await page.evaluate(() => document.querySelectorAll('#au-bud tbody tr').length === DP.E.teams.length && document.querySelectorAll('#ap-pool tbody tr').length > 20 && !document.querySelector('[data-sell]') && document.querySelectorAll('#os-body .pl-money .stat').length === 4 && document.querySelectorAll('#au-plan [data-gpadd]').length > 3), 'auction plan: a budget for every team, the pool, and the plan for the team');
  ok(await page.evaluate(() => DP.E.teams.every((t) => { const P = DP.planFor(t, {}).yrs[1]; return Math.abs(P.space - DP.E.leagueSpace(1).byTeam[t]) < 0.005; })), 'auction plan: every budget is the roster planner\'s cap space');
  await go('offseason?tab=auction&team=ROO', 1500);
  await page.waitForSelector('#ap-pool table', { timeout: 20000 });
  await page.click('#ap-pool th:has-text("Fit for")'); await page.fill('#ap-pool input[type=search]', 'a'); await page.waitForTimeout(400);
  const wrState = () => page.evaluate(() => ({ sort: [...document.querySelectorAll('#ap-pool th')].map((t) => t.getAttribute('aria-sort')).join(','), q: (document.querySelector('#ap-pool input[type=search]') || {}).value, first: ((r) => { if (!r) return ''; r = r.cloneNode(true); r.querySelectorAll('.av').forEach((x) => x.remove()); return r.textContent; })(document.querySelector('#ap-pool tbody tr')) }));   // (without the initials that stand in for a photo: they come when its request fails, sooner or later)
  const wr1 = await wrState();
  await page.evaluate(() => { location.hash = '#/home'; }); await page.waitForTimeout(1200);
  await page.evaluate(() => { DP.E.version++; });   // fits not cached: the late draw must still restore the table
  await page.goBack(); await page.waitForSelector('#ap-pool table', { timeout: 20000 }); await page.waitForTimeout(300);
  const wr2 = await wrState();
  ok(wr1.sort === wr2.sort && /ending/.test(wr2.sort) && wr2.q === 'a' && wr1.first.length > 20 && wr1.first === wr2.first, 'auction: Back keeps the pool table\'s sort, search and rows');
  // ---- Global search → player page
  await go('home', 2000);
  await page.fill('#gsearch', 'McAvoy'); await page.waitForTimeout(500);
  await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => { const m = document.querySelector('#modal-bg.open'); return !!m && /McAvoy/.test(m.innerText); }), 'search: Enter opens the player card');
  const full = await page.evaluate(() => { const a = document.querySelector('#modal-bg a[href^="#/player/"]'); return a ? a.getAttribute('href') : null; });
  ok(!!full, 'player card links to the full page');
  await page.evaluate(() => DP.ui.closeModal());
  await page.goto(URL + (full || '').replace(/^#\//, '')); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => !!document.querySelector('#p-market')), 'player: trade market card');
  await page.waitForTimeout(1500);
  ok(await page.evaluate(() => { const m = document.querySelector('#p-market'); return !!m && /Worth to them/.test(m.innerText); }), 'player: trade market filled');

  // ---- Team picker and theme
  await page.click('#teambtn'); await page.waitForTimeout(400);
  await page.click('#picker-teams [data-team="CGN"]'); await page.waitForTimeout(1200);
  ok(await page.evaluate(() => DP.state.team === 'CGN'), 'picker: team switched');
  const th0 = await page.evaluate(() => document.documentElement.dataset.theme || '');
  await page.click('#themebtn'); await page.click('.pal-b [data-set="theme"][data-v="' + (th0 === 'light' ? 'dark' : 'light') + '"]'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.documentElement.dataset.theme || '') !== th0, 'theme toggles');
  await page.click('.pal-b [data-lk="undo"]'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);

  // ---- Commissioner Checks: upload a real Fantrax export, then reset
  await go('commish', 1500); await page.click('#cm-tools > summary');
  await page.setInputFiles('#up-file', path.join(__dirname, '..', '..', 'raw', '2026-27', 'Fantrax-Players-Dynasty Puck_Skaters_Projected2627.csv'));
  await page.waitForTimeout(2500);
  const log = await page.evaluate(() => document.querySelector('#up-log').innerText);
  ok(/✓/.test(log), 'data: projections CSV accepted (' + log.trim().slice(0, 80) + ')');
  await go('home', 2500);
  ok(await page.evaluate(() => !/Something went wrong/.test(document.querySelector('#main').innerText)), 'data: app renders with the override');
  await go('data', 1200);
  const rs = await page.$('#ov-reset'); if (rs) { await rs.click(); await page.waitForTimeout(2500); }
  ok(await page.evaluate(() => !localStorage.getItem('dp_overrides_v1')), 'data: reset clears the override');

  }
  if (PART === 7) {
  // ---- the same record and playoff odds for every team on Standings and the Playoff Picture
  {
    const T = await page.evaluate(() => { const E = DP.E, A = E.actual(); return E.teams.map((t) => { const d = document.createElement('div'); d.innerHTML = DP.U.teamChip(t); d.querySelectorAll('.tbadge').forEach((x) => x.remove()); const r = A.rec[t], s = E.baseSim().find((x) => x.t === t); return { t, nm: d.textContent.trim(), rec: r.W + '-' + r.L + '-' + r.T, po: s.po * 100 }; }); });
    const pct = (v) => [Math.round(v) + '%', v.toFixed(1) + '%'].concat(v < 1 ? ['<1%', '0%'] : []).concat(v > 99 ? ['>99%', '100%'] : []);
    const rows = {};
    for (const r of ['standings', 'playoffs']) { await go(r, 3000); rows[r] = await page.evaluate(() => [...document.querySelectorAll('#main tr, #main li')].map((x) => x.innerText.replace(/\s+/g, ' '))); }
    const has = (pg, nm, wants) => rows[pg].some((r) => r.includes(nm) && wants.some((w) => r.includes(w)));
    const gaps = T.filter((x) => !(has('standings', x.nm, [x.rec]) && has('standings', x.nm, pct(x.po)) && has('playoffs', x.nm, pct(x.po)))).map((x) => x.t);
    ok(T.length === 14 && !gaps.length, 'every team: the same record and playoff odds on Standings and the Playoff Picture' + (gaps.length ? ' (' + gaps.join(', ') + ')' : ''));
  }

  // ---- Source check card (data/qc.js) and how a mismatch reads
  await go('data', 1500);
  ok(await page.evaluate(() => !DP.qc || (!document.querySelector('#qc-card').hidden && /Do the numbers match\?/.test(document.querySelector('#qc-card').innerText) && DP.qc.checks.length === 3)), 'data: source check card');
  ok(await page.evaluate(() => { const h = DP.qcHtml({ at: '2026-12-11T06:00', built: DP.meta.built, checks: [{ k: 'nhl', label: 'NHL stats', src: 'NHL game logs', n: 2, ok: 1, skip: 0, bad: [{ who: 'A Player', site: '1 GP', src: '2 GP' }] }] }); return /needs a look/.test(h) && /1 of 2 owned players/.test(h) && /A Player: site 1 GP, source 2 GP/.test(h); }), 'data: a source mismatch is listed');

  // ---- Phone: menu opens, a nav link navigates and closes it
  const ph = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ph.route('https://www.fantrax.com/**', (r) => r.abort());
  await ph.addInitScript(() => { try { localStorage.setItem('dp_team', JSON.stringify('BHHC')); } catch (e) {} }); // first visit opens the team picker
  const pp = await ph.newPage();
  pp.on('pageerror', (e) => errs.push('phone: ' + e.message));
  await pp.goto(URL + 'home'); await pp.waitForTimeout(2000);
  await pp.tap('#menubtn'); await pp.waitForTimeout(300);
  ok(await pp.evaluate(() => document.querySelector('#nav').classList.contains('open')), 'phone: menu opens');
  await pp.tap('#nav [data-hub="league"]'); await pp.waitForTimeout(300);
  ok(await pp.evaluate(() => document.querySelector('#nav').classList.contains('open') && !!document.querySelector('#nav a[href="#/power"]')), 'phone: a hub opens inside the menu');
  await pp.tap('#nav a[href="#/power"]'); await pp.waitForTimeout(2500);
  ok(await pp.evaluate(() => location.hash === '#/power' && !document.querySelector('#nav').classList.contains('open')), 'phone: nav link navigates and closes the menu');
  await pp.tap('#famtabs .subtabs a[href="#/windows"]'); await pp.waitForTimeout(2500);
  ok(await pp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth <= 2), 'phone: no sideways scroll on This year or later'); // clientWidth: an emulated phone's document.documentElement.clientWidth grows with the page
  // tables that scroll sideways can be reached from the keyboard (tabindex, role=region, named after their card)
  await pp.goto(URL + 'aging'); await pp.waitForTimeout(2500);
  await pp.evaluate(() => document.querySelectorAll('#main .card[data-fold]:not(.fo) .fold-b').forEach((b) => b.click())); await pp.waitForTimeout(600);   // a card closed on a phone has nothing to scroll yet
  ok(await pp.evaluate(() => { const w = [...document.querySelectorAll('#main .tbl-wrap')].filter((x) => x.scrollWidth > x.clientWidth + 1 && !x.querySelector('a[href], button, input, select, textarea, summary, [tabindex]'));
    return w.length > 0 && w.every((x) => x.getAttribute('tabindex') === '0' && x.getAttribute('role') === 'region' && / \(scrolls\)$/.test(x.getAttribute('aria-label') || '')); }), 'phone: sideways-scrolling tables are keyboard-focusable regions');
  // phone-only "show all": Hot & Cold lists show 5, the button opens the rest of that card only
  await pp.goto(URL + 'form'); await pp.waitForTimeout(2000);
  const vis = () => pp.evaluate(() => [...document.querySelectorAll('.fmlist')].map((u) => [...u.children].filter((li) => li.offsetHeight > 0).length));
  const v0 = await vis();
  ok(v0.length >= 2 && v0.every((n) => n <= 5) && await pp.evaluate(() => [...document.querySelectorAll('.fmlist')].some((u) => u.children.length > 5)), 'phone: Hot & Cold lists start at five');
  if (await pp.$('.card .xm [data-xrows]')) { await pp.tap('.card .xm [data-xrows]'); await pp.waitForTimeout(200); }
  const v1 = await vis();
  ok(v1[0] === await pp.evaluate(() => document.querySelector('.fmlist').children.length) && v1.slice(1).every((n, i) => n === v0[i + 1]), 'phone: "Show all" opens one list');
  // the dashboard on a phone: three matchups plus yours
  await pp.goto(URL + 'home'); await pp.waitForTimeout(3500);
  const dash = () => pp.evaluate(() => { const v = (e) => e.offsetHeight > 0, mg = [...document.querySelectorAll('.mini-board .mg')];
    return { mg: mg.filter(v).length, mgAll: mg.length, mineMg: mg.filter((e) => e.classList.contains('mine')).every(v) }; });
  const d0 = await dash();
  ok((d0.mgAll <= 3 || d0.mg <= 4) && d0.mineMg && d0.mineMg, 'phone: the dashboard starts with a few matchups (' + JSON.stringify(d0) + ')');
  for (const b of await pp.$$('#main .card .xm [data-xrows]')) if (await b.isVisible()) await b.tap();
  await pp.waitForTimeout(200);
  const d1 = await dash();
  ok(d1.mg === d1.mgAll, 'phone: the dashboard\'s "Show all" button opens the matchups');
  // news wires start at 20 headlines on a phone; long text columns keep rows short (the 2026 draft table was 15 screens)
  await pp.goto(URL + 'radar?tab=news'); await pp.waitForTimeout(3000);
  const nw = await pp.evaluate(() => { const li = [...document.querySelectorAll('#main li.newsitem')]; return [li.filter((e) => e.offsetHeight > 0).length, li.length]; });
  ok(nw[1] <= 20 || nw[0] === 20, 'phone: the Radar news wire starts at 20 headlines (' + nw + ')');
  await pp.goto(URL + 'draft?tab=nhl26'); await pp.waitForTimeout(3000);
  const rh = await pp.evaluate(() => { const r = [...document.querySelectorAll('#main table.t tbody tr')].filter((e) => e.offsetHeight > 0); return r.length ? Math.round(r.reduce((a, e) => a + e.offsetHeight, 0) / r.length) : 0; });
  ok(rh > 0 && rh < 120, 'phone: 2026 NHL Draft rows stay short (' + rh + ' px on average)');
  const cl = await pp.evaluate(async () => { const b = document.querySelector('#main .tcl-more'); if (!b) return null; const tr = b.previousElementSibling, h0 = tr.offsetHeight; b.click(); await new Promise((r) => setTimeout(r, 150)); const h1 = tr.offsetHeight, t1 = b.textContent; b.click(); await new Promise((r) => setTimeout(r, 150)); return [h0, h1, t1, tr.offsetHeight, b.getAttribute('aria-expanded')]; });
  ok(cl && cl[1] > cl[0] && cl[2] === 'less' && cl[3] === cl[0] && cl[4] === 'false', 'phone: a long scouting note shows three lines, "more" opens it and "less" closes it (' + cl + ')');
  // player page on a phone: "seasons like his" starts at four rows; the contract options at the model's best
  const pid = await pp.evaluate(() => { const P = DP.E.P.filter((q) => q.gm && !q.G && q.sal26 && q.yDec && DP.E.nextDecision(q) && DP.E.nextDecision(q).pick && DP.E.nextDecision(q).opts.length > 3); return P.length ? P[0].id : null; });
  if (pid) {
    await pp.goto(URL + 'player/' + pid); await pp.waitForTimeout(3500);
    const rows = () => pp.evaluate(() => [...document.querySelectorAll('#main .card')].filter((c) => /seasons like his|Next contract decision/.test((c.querySelector('h2,h3') || {}).textContent || '')).map((c) => [c.querySelectorAll('tbody tr').length, [...c.querySelectorAll('tbody tr')].filter((t) => t.offsetHeight > 0).length]));
    const r0 = await rows();
    ok(r0.length >= 2 && r0.every((x) => x[0] <= 4 || x[1] <= 4), 'phone: player page tables start short (' + JSON.stringify(r0) + ')');
    const btn = await pp.$('#main .card .xm [data-xrows]');
    if (btn) { await btn.tap(); await pp.waitForTimeout(200); }
    const r1 = await rows();
    ok(!!btn && r1.some((x, i) => x[1] === x[0] && r0[i][1] < x[0]), 'phone: a player-page "Show all" opens its table');
  }
  await pp.goto(URL + 'rules?view=methods'); await pp.waitForTimeout(1200);
  ok(await pp.evaluate(() => document.querySelector('[data-tv="methods"]').offsetHeight > 0 && document.querySelector('[data-tv="rules"]').offsetHeight === 0 && document.querySelectorAll('details.msec').length > 50), 'rules: the methods view');
  await pp.goto(URL + 'rules?find=aging'); await pp.waitForTimeout(1200);
  ok(await pp.evaluate(() => document.querySelector('[data-tv="methods"]').offsetHeight > 0 && [...document.querySelectorAll('details.msec')].some((d) => d.open && /Aging/.test(d.textContent))), 'rules: a find link opens the methods');
  await ph.close();
  // desktop: the same lists in full
  await go('form', 1500);
  ok(await page.evaluate(() => [...document.querySelectorAll('.fmlist')].every((u) => [...u.children].every((li) => li.offsetHeight > 0)) && !document.querySelector('.xm button').offsetHeight), 'desktop: Hot & Cold lists in full, no "Show all"');

  }
  if (PART === 8) {
  // ---- Getting around: search (pages, teams, players), Back with a card open, scroll kept, phone bar and pinned column
  {
    const nc = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await nc.route('https://www.fantrax.com/**', (r) => r.abort()); await nc.route('https://api.github.com/**', (r) => r.abort()); await nc.route('https://raw.githubusercontent.com/**', (r) => r.abort());
    // (somebody who has been here before: a first visit has no "New on the site", newlook_check.js)
    await nc.addInitScript(() => { try { localStorage.setItem('dp_team', JSON.stringify('ROO')); if (!localStorage.getItem('dp_newsTop')) localStorage.setItem('dp_newsTop', JSON.stringify('Traded cap space')); } catch (e) {} });
    const np = await nc.newPage(); const nerr = []; np.on('pageerror', (e) => nerr.push(e.message));
    const S = () => np.evaluate(() => ({ hash: location.hash, card: document.querySelector('#modal-bg').classList.contains('open'), y: Math.round(scrollY), h1: (document.querySelector('#main h1') || {}).textContent }));
    await np.goto(URL + 'home'); await np.waitForTimeout(2000);
    ok(await np.evaluate(() => !!document.querySelector('#newscard') && document.querySelector('#newscard').innerText.indexOf(DP.news()[0][1]) >= 0), 'dashboard: "new on the site" card shown');
    await np.tap('#newscard [data-act="news-seen"]'); await np.waitForTimeout(200);
    ok(await np.evaluate(() => !document.querySelector('#newscard') && JSON.parse(localStorage.getItem('dp_newsTop')) === DP.news()[0][1] && DP.newsCard() === ''), 'dashboard: "Got it" hides the card and remembers');
    ok(await np.evaluate(() => { localStorage.setItem('dp_newsTop', JSON.stringify(DP.news()[1][1])); const one = (DP.newsCard().match(/<li>/g) || []).length; localStorage.removeItem('dp_newsTop'); localStorage.setItem('dp_newsSeen', JSON.stringify('2026-11-13')); const old = DP.newsCard(); localStorage.setItem('dp_newsTop', JSON.stringify(DP.news()[0][1])); const idx = DP.news().findIndex((x) => x[1] === 'Traded cap space'), want = DP.news().slice(0, idx < 0 ? 3 : Math.min(idx, 3)).map((x) => x[1]); return one === 1 && want.length > 0 && want.every((t) => old.indexOf(DP.U.esc(t)) >= 0) && (old.match(/<li>/g) || []).length === want.length && !/Easier to get around/.test(old); }), 'dashboard: only entries added since the last "Got it" come back (same-day additions included), the newest three at most');   // (who knew the old menu gets "what is different" instead: newlook_check.js)
    ok(await np.evaluate(() => getComputedStyle(document.querySelector('#tabbar')).display === 'flex' && document.querySelectorAll('#tabbar a, #tabbar button').length === 5), 'phone: bottom bar with five entries');
    await np.tap('#tabbar a[href="#/live"]'); await np.waitForTimeout(1500);
    ok((await S()).hash === '#/live' && await np.evaluate(() => document.querySelector('#tabbar a.on').getAttribute('href') === '#/live'), 'phone: bottom bar navigates and marks the page');
    await np.tap('#tabbar button[data-act="menu"]'); await np.waitForTimeout(300);
    ok(await np.evaluate(() => document.querySelector('#nav').classList.contains('open')), 'phone: More opens the full menu');
    await np.touchscreen.tap(350, 420); await np.waitForTimeout(300); // right of the 240px drawer
    ok(await np.evaluate(() => !document.querySelector('#nav').classList.contains('open')), 'phone: tapping outside closes the menu');
    // search
    const res = async (q2) => { await np.fill('#gsearch', q2); await np.waitForTimeout(250); return np.evaluate(() => [...document.querySelectorAll('#gresults > *')].map((e) => e.className === 'shead' ? '[' + e.textContent + ']' : e.innerText.replace(/\s+/g, ' ')).join(' | ')); };
    ok(/\[Pages\] \| .*Contracts & Cap/.test(await res('cap')) && !/Awards/.test(await res('cap')), 'search: "cap" finds the Contracts & Cap page (word starts only)');
    ok(/\[Teams\] \| .*Kalamazoo Kangaroo/.test(await res('kalam')), 'search: finds a team by name');
    ok(/Live Scoreboard/.test(await res('score')) && /Free Agents/.test(await res('waiv')), 'search: finds pages by what people call them');
    // the phone's keyboard put away (the box loses focus, the list stays to pick from): nothing hangs off the screen
    await res('mc'); await np.evaluate(() => document.querySelector('#gsearch').blur()); await np.waitForTimeout(200);
    const gr = await np.evaluate(() => { const b = document.querySelector('#gresults'), r = b.getBoundingClientRect(); return { open: b.classList.contains('open'), l: Math.round(r.left), r: Math.round(r.right), w: document.documentElement.clientWidth, page: document.documentElement.scrollWidth }; });
    ok(gr.open && gr.l >= 0 && gr.r <= gr.w && gr.page <= gr.w, 'phone search: the list stays on screen when the keyboard is put away ' + JSON.stringify(gr));
    await np.evaluate(() => { location.hash = '#/cap'; }); await np.waitForTimeout(700);
    ok(await np.evaluate(() => !document.querySelector('#gresults').classList.contains('open')), 'search: the list closes when the page changes');
    await np.focus('#gsearch'); await res('kalam'); await np.keyboard.press('Enter'); await np.waitForTimeout(1500);
    ok((await S()).hash === '#/team/ROO', 'search: Enter on a team opens its Team Hub');
    // Back with a card open, and scroll kept on the way back
    await np.goto(URL + 'players'); await np.waitForTimeout(1800);
    await np.evaluate(() => window.scrollTo(0, 900)); await np.waitForTimeout(300);
    const name = await np.evaluate(() => { const a = document.querySelector('#main a.plink'); a.click(); return a.textContent; }); await np.waitForTimeout(500);
    ok((await S()).card, 'player card opens');
    await np.goBack(); await np.waitForTimeout(800);
    let s1 = await S();
    ok(!s1.card && s1.hash === '#/players' && s1.y === 900, 'Back closes the card and stays on the page at the same spot (' + JSON.stringify(s1) + ')');
    await np.evaluate(() => { document.querySelector('#gsearch').focus(); }); await np.waitForTimeout(300);
    ok(await np.evaluate((nm) => /Recently opened/i.test(document.querySelector('#gresults').innerText) && document.querySelector('#gresults').innerText.indexOf(nm) >= 0, name), 'search: empty box lists the players opened last');
    await np.evaluate(() => { document.querySelector('#gsearch').blur(); location.hash = '#/cap'; }); await np.waitForTimeout(1500);
    ok((await S()).y === 0, 'a new page starts at the top');
    await np.goBack(); await np.waitForTimeout(1500);
    s1 = await S();
    ok(s1.hash === '#/players' && s1.y === 900, 'Back to a list returns to where you were (' + s1.y + ')');
    await np.evaluate(() => document.querySelector('#main a.plink').click()); await np.waitForTimeout(500);
    await np.evaluate(() => [...document.querySelectorAll('#modal-body a.btn')].find((a) => /Trade$/.test(a.textContent)).click()); await np.waitForTimeout(1500);
    s1 = await S();
    ok(!s1.card && /^#\/trade/.test(s1.hash), 'a link inside the card closes it and goes there');
    await np.goBack(); await np.waitForTimeout(1500); s1 = await S();
    ok(s1.hash === '#/players' && !s1.card, 'Back from there: the list, no card');
    await np.goBack(); await np.waitForTimeout(1500); s1 = await S();
    ok(s1.hash !== '#/players', 'Back again leaves the list (no dead press on the card\'s old entry): ' + s1.hash);
    // Back to a list: the table is as it was left (sort, filter, search, rows shown); a fresh visit starts clean
    await np.goto(URL + 'players'); await np.waitForTimeout(1800);
    const T = () => np.evaluate(() => { const t = document.querySelector('#main table.t'), th = t.querySelector('th.sorted'); return [th ? th.textContent.replace(/[^A-Za-z%+]/g, '') : '', t.querySelectorAll('tbody tr').length, document.querySelector('#main [data-r=q]').value, document.querySelector('#main .tbl-tools select').value].join('|'); });
    const t0 = await T();
    await np.evaluate(() => { [...document.querySelectorAll('#main table.t th')].find((h) => /^GP/.test(h.textContent)).click(); const s2 = document.querySelector('#main .tbl-tools select'); s2.selectedIndex = 2; s2.dispatchEvent(new Event('change', { bubbles: true })); });
    await np.fill('#main [data-r=q]', 'an'); await np.waitForTimeout(300);
    await np.evaluate(() => document.querySelector('#main .tbl-more [data-more=page]').click()); await np.waitForTimeout(300);
    const t1 = await T();
    await np.evaluate(() => { location.hash = '#/cap'; }); await np.waitForTimeout(1500);
    await np.goBack(); await np.waitForTimeout(1500);
    ok(t1 !== t0 && await T() === t1, 'Back to a list: sort, filter, search and rows shown are as you left them (' + t1 + ')');
    await np.evaluate(() => { location.hash = '#/home'; }); await np.waitForTimeout(1200);
    await np.evaluate(() => { location.hash = '#/players'; }); await np.waitForTimeout(1500);
    ok(await T() === t0, 'a fresh visit to the list starts clean (' + t0 + ')');
    // pinned name column
    await np.goto(URL + 'players'); await np.waitForTimeout(1800);
    const pin = await np.evaluate(() => { const w = document.querySelector('#main .tbl-wrap'); w.scrollLeft = 300; const c = w.querySelector('tbody td.stick'), r = c.getBoundingClientRect(), wr = w.getBoundingClientRect(); return { left: Math.round(r.left - wr.left), scrolled: w.scrollLeft, bg: getComputedStyle(c).backgroundColor }; });
    ok(pin.scrolled > 100 && Math.abs(pin.left) <= 1 && !/rgba\(0, 0, 0, 0\)|transparent/.test(pin.bg), 'phone: the name column stays in view when the table scrolls sideways (' + JSON.stringify(pin) + ')');
    ok(await np.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth <= 2), 'phone: no sideways page scroll on Players');
    ok(nerr.length === 0, 'getting around: no page errors (' + nerr.slice(0, 2).join(' | ') + ')');
    await nc.close();
  }

  // ---- Live Scoreboard feed: GitHub's API first (fresh), the cached file when the API refuses, then stay off the API
  {
    const lc = await browser.newContext({ viewport: { width: 1360, height: 900 } });
    await lc.addInitScript(() => { try { localStorage.setItem('dp_team', JSON.stringify('ROO')); } catch (e) {} });
    await lc.route('https://www.fantrax.com/**', (r) => r.abort());
    let apiCalls = 0, fileCalls = 0, apiStatus = 200, apiBody = null, fileBody = null;
    await lc.route('https://api.github.com/**', (r) => { apiCalls++; r.fulfill({ status: apiStatus, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: apiStatus === 200 ? apiBody : '{"message":"API rate limit exceeded"}' }); });
    await lc.route('https://raw.githubusercontent.com/**', (r) => { fileCalls++; r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: fileBody }); });
    const lp = await lc.newPage(); const lerr = []; lp.on('pageerror', (e) => lerr.push(e.message));
    // the page's first automatic pull gets "nothing newer" (the build's own score), so the test controls what follows
    const seed = await (async () => { const t = await browser.newPage(); await t.goto(URL + 'rules'); await t.waitForTimeout(600); const v = await t.evaluate(() => JSON.stringify(DP.league.score)); await t.close(); return v; })();
    apiBody = fileBody = seed;
    await lp.goto(URL + 'live'); await lp.waitForTimeout(2500);
    const base = JSON.parse(seed), later = (min) => JSON.stringify(Object.assign({}, base, { asOf: new Date(Date.parse(base.asOf) + min * 60000).toISOString().slice(0, 16) + '+00:00' }));
    const pull = () => lp.evaluate(() => new Promise((res) => DP.scoreFeed.pull((changed) => res({ changed, via: DP.scoreFeed.via, asOf: DP.league.score.asOf, off: DP.scoreFeed.apiOff > Date.now() }))));
    apiCalls = fileCalls = 0; apiBody = later(9); fileBody = later(3);
    let r1 = await pull();
    ok(r1.changed && r1.via === 'api' && r1.asOf === JSON.parse(apiBody).asOf && apiCalls === 1 && fileCalls === 0, 'live feed: takes the fresh copy from the GitHub API and leaves the cached file alone');
    apiStatus = 403; fileBody = later(12);
    let r2 = await pull();
    ok(r2.changed && r2.via === 'file' && r2.asOf === JSON.parse(fileBody).asOf && r2.off, 'live feed: API refuses (rate limit) -> uses the cached file and backs off the API');
    const before = apiCalls; fileBody = later(15);
    let r3 = await pull();
    ok(r3.changed && r3.via === 'file' && apiCalls === before, 'live feed: stays off the API while backed off');
    fileBody = later(1);
    let r4 = await pull();
    ok(!r4.changed && r4.asOf === JSON.parse(later(15)).asOf, 'live feed: an older copy never replaces a newer one');
    ok(lerr.length === 0, 'live feed: no page errors (' + lerr.slice(0, 2).join(' | ') + ')');
    await lc.close();
  }

  // ---- Live: tonight's listed starting goalies (live.sg from the live job) show on the matchup card, on a phone
  {
    const t = await browser.newPage(); await t.goto(URL + 'rules'); await t.waitForTimeout(600);
    const mod = await t.evaluate(() => {
      const E = DP.E, sc = JSON.parse(JSON.stringify(DP.league.score || null)); if (!sc || !sc.teams || !sc.teams.ROO) return null;
      const g = (sc.teams.ROO.active || []).map((id) => E.byId[id]).find((p) => p && p.G && p.nt26 && p.nhl);
      if (!g) return null;
      sc.final = false; sc.asOf = new Date(Date.parse(sc.asOf || '2026-12-12T12:00:00Z') + 3600e3).toISOString().slice(0, 16) + '+00:00';
      sc.live = { date: sc.to || sc.from, games: [{ id: 1, a: g.nt26, h: 'ZZZ', st: 'pre', start: null }], left: {}, on: [], sg: { [g.nt26]: [['2026-12-12T16:00Z', g.n, 'C', g.nhl]] } };
      return { body: JSON.stringify(sc), name: g.n };
    });
    await t.close();
    ok(!!mod, 'starting goalies: a ROO goalie in the locked lineup to test with');
    if (mod) {
      const gc = await browser.newContext({ viewport: { width: 390, height: 844 } });
      await gc.addInitScript(() => { try { localStorage.setItem('dp_team', JSON.stringify('ROO')); } catch (e) {} });
      await gc.route('https://www.fantrax.com/**', (r) => r.abort());
      for (const u of ['https://api.github.com/**', 'https://raw.githubusercontent.com/**']) await gc.route(u, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: mod.body }));
      const gp = await gc.newPage(); const gerr = []; gp.on('pageerror', (e) => gerr.push(e.message));
      await gp.goto(URL + 'live'); await gp.waitForTimeout(3500);
      const txt = await gp.$$eval('.lv-net', (els) => els.map((e) => e.innerText).join(' | '));
      ok(txt.indexOf(mod.name) >= 0 && /confirmed starter/.test(txt) && /Daily Faceoff/.test(txt) && txt.indexOf('Kalamazoo Kangaroo: ') >= 0, 'starting goalies: the live card shows the confirmed starter, his team by its name and the source (' + txt.slice(0, 140) + ')');
      ok(await gp.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), 'starting goalies: no sideways scroll on a phone');
      ok(gerr.length === 0, 'starting goalies: no page errors (' + gerr.slice(0, 2).join(' | ') + ')');
      await gc.close();
    }
  }

  // ---- Live sync: a team's cap changing in Fantrax (cap space traded today) is applied on the visit
  {
    const fc = await browser.newContext({ viewport: { width: 1360, height: 900 } });
    await fc.addInitScript(() => { try { localStorage.setItem('dp_team', JSON.stringify('ROO')); } catch (e) {} });
    // the live job's fx.json (Fantrax rosters, published next to score.json) rebuilt from the build's own data, with
    // $2.0M of cap moved from ROO to SPG; the page itself must never call Fantrax
    let fxBody = null; const fxCalls = [];
    await fc.route('https://api.github.com/**', (r) => r.abort());
    await fc.route('https://raw.githubusercontent.com/**', (r) => /\/fx\.json(\?|$)/.test(r.request().url()) && fxBody ? r.fulfill({ status: 200, contentType: 'application/json', body: fxBody }) : r.abort());
    // as after a nightly build that read Fantrax with the key (the page only looks for fx.json then); the site is
    // opened from files here, which a route can't rewrite, so the flag goes on as data/league.js sets DP.league
    await fc.addInitScript(() => { window.DP = window.DP || {}; let L; Object.defineProperty(window.DP, 'league', { configurable: true, enumerable: true, get: () => L, set: (v) => { if (v && v.fantrax) v.fantrax.keyed = true; L = v; } }); });
    const mock = await (async () => {
      const t = await browser.newPage(); await t.route(/^https:/, (r) => r.abort());   // the nightly rosters: with the live ones, a real pickup since then counted as a third change
      await t.goto(URL + 'rules'); await t.waitForTimeout(800);
      const v = await t.evaluate(() => {
        const ids = DP.league.fantrax.teamIds, ST = { A: 'ACTIVE', R: 'RESERVE', M: 'MINORS', IR: 'INJURED_RESERVE' }, lw = DP.E.lockWeek(), out = { at: new Date().toISOString(), period: lw === null ? DP.E.NW : lw + 1, rosters: {}, standings: null };
        Object.keys(ids).forEach((tid) => {
          const gm = ids[tid];
          out.rosters[tid] = { teamName: gm, salaryCap: (DP.E.capOf(gm, 0) + (gm === 'ROO' ? -2 : gm === 'SPG' ? 2 : 0)) * 1e6,
            rosterItems: DP.players.filter((p) => p.gm === gm).map((p) => ({ id: p.id.replace(/\*/g, ''), contract: { name: p.ct }, salary: p.sal, status: ST[p.fs] || 'ACTIVE', position: p.pos })) };
        });
        return { body: JSON.stringify(out), roo: DP.E.teamCap('ROO')[0], spg: DP.E.teamCap('SPG')[0] };
      });
      await t.close(); return v;
    })();
    fxBody = mock.body;
    await fc.route('https://www.fantrax.com/**', (r) => { fxCalls.push(r.request().url()); r.abort(); });
    const fp = await fc.newPage(); const ferr = []; fp.on('pageerror', (e) => ferr.push(e.message));
    await fp.goto(URL + 'home'); await fp.waitForTimeout(3500);
    const lv = await fp.evaluate(() => ({ state: DP.live.state, ch: DP.live.changes.map((c) => c.type + ':' + c.to), roo: DP.E.teamCap('ROO')[0], spg: DP.E.teamCap('SPG')[0], txt: document.querySelector('#main').innerText }));
    ok(lv.state === 'ok' && lv.ch.length === 2 && lv.ch.every((c) => /^cap:(ROO|SPG)$/.test(c)), 'live sync: a cap trade in Fantrax shows up as two cap changes and nothing else (' + lv.ch.join(',') + ')');
    ok(Math.abs(lv.roo.cap - (mock.roo.cap - 2)) < 1e-6 && Math.abs(lv.spg.cap - (mock.spg.cap + 2)) < 1e-6 && Math.abs(lv.roo.space - (mock.roo.space - 2)) < 1e-6, 'live sync: both teams\' caps and cap space move by the traded amount');
    ok(/Cap space \$2\.00M: Kalamazoo Kangaroo → South Philly Gravy/.test(lv.txt), 'live sync: the dashboard activity card says who sent and who took in cap');
    ok(ferr.length === 0, 'live sync: no page errors (' + ferr.slice(0, 2).join(' | ') + ')');
    ok(fxCalls.length === 0, 'live sync: the page never calls Fantrax itself (' + fxCalls.slice(0, 2).join(' | ') + ')');
    await fc.close();
  }

  }
  ok(errs.length === 0, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  await browser.close();
  console.log(`${n - fails}/${n} flow checks passed`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
