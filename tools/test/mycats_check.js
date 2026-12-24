// The categories you're giving up (assets/js/mycats.js), about a minute:
//   node tools/test/mycats_check.js        needs Playwright
// 1. said once on the Categories page on a phone: kept per team, there after a reload, five at most
// 2. every page that uses it leaves them out by the engine's own sums: the Trade Finder both ways, "Search every team", Free Agents,
//    the Pickup Planner, the Team Hub, trade partners, the lineup to beat an opponent; a link's own list wins there
// 3. what counts for the league never moves: values, ranks, odds, another team's page; and with nothing given up every page is as before
// 4. one tap to count all again, and Undo; Settings shows it, a setup code carries it; a broken store stops nothing; nothing is sent
const K = require('./page_kit.js');
let n = 0, fails = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 500)); } else console.log('ok  ', m); };
const ME = 'BHHC', L = ['PIM', 'Hit'], near = (a, b, d) => Math.abs(a - b) <= (d || 0.0501);
(async () => {
  const S = await K.open({ phone: true, team: ME, first: 'cats?view=mine', ask: (d) => d.accept() }), { page, errs, browser } = S, sent = [];
  page.on('request', (r) => { if (/^https?:/.test(r.url()) && !(r.method() === 'GET' && /^http:\/\/127\.0\.0\.1:\d+\/[^?]*(\?v=\d{4}-\d\d-\d\d[T0-9%A:]*)?$/.test(r.url()))) sent.push(r.url() + ' ' + (r.postData() || '')); });
  const go = (r) => K.go(page, r, 30000), store = () => page.evaluate(() => JSON.parse(localStorage.getItem('dp_mycats') || '{}')), wide = () => page.evaluate(() => document.documentElement.scrollWidth > 391);
  const put = (o) => page.evaluate((x) => { DP.U.store.set('mycats', x); DP.render(); }, o), line = () => page.evaluate(() => ((document.querySelector('#main .mycats > span') || {}).textContent || '').trim());
  // the page's words without the line itself and the initials that stand in for a photo (they come when its request fails, sooner or later) (and, for the league view of a page with views, without the closed "My team" view)
  const full = () => page.waitForFunction(() => ![...document.querySelectorAll('#main td')].some((x) => /…$/.test(x.textContent.trim()) && x.textContent.trim().length < 8), null, { timeout: 20000 });   // (cells that are filled in after the page)
  // (the countdown to the lock goes on while this runs: left out)
  const text = async () => (await full(), page.evaluate(() => { const c = document.querySelector('#main').cloneNode(true); c.querySelectorAll('.mycats, .foot, .av' + (/view=league/.test(location.hash) ? ', [data-tv=mine]' : '')).forEach((x) => x.remove()); return c.textContent.replace(/\s+/g, ' ').replace(/\(in \d+[^)]*\)/g, '(in …)'); }));
  const fit = async () => { await go('fa'); await page.waitForFunction(() => /Worked out for all/.test(document.querySelector('#fa-status').textContent), null, { timeout: 60000 }); };
  const rows = (sel, cols) => page.evaluate(([s, C]) => { const t = document.querySelector(s + ' table'), h = [...t.querySelectorAll('thead th')].map((x) => x.textContent.trim()); return [...t.querySelectorAll('tbody tr')].map((r) => { const a = r.querySelector('a.plink[data-pid]'); return [a && a.dataset.pid].concat(C.map((c) => { const i = h.findIndex((x) => x.startsWith(c)); return i < 0 ? null : r.cells[i].textContent.trim().replace('−', '-'); })); }); }, [sel, cols]);
  const league = () => page.evaluate(() => { const E = DP.E, wi = E.lockWeek(), o = {}; E.teams.forEach((t) => { const s = DP.teamSummary()[t]; o[t] = [s.exp.rank, s.dv, s.war, s.rank, wi === null ? 0 : DP.bestOdds(wi, t)]; }); return JSON.stringify([o, E.P.slice(0, 400).map((p) => [p.WAR, p.DV, p.mkt])]); });

  const same = async (was, m) => { const t = await text(), i = [...t].findIndex((c, j) => c !== was[j]); ok(t === was, m, [was.slice(Math.max(0, i - 60), i + 120), t.slice(Math.max(0, i - 60), i + 120)]); };
  // Now and then Chromium starts a reloaded file:// page with an empty localStorage: every key gone, not only ours. A key of the check's own
  // tells that apart from a choice the site lost, and only then is the reload done again
  const again = async (set) => { for (let i = 0; i < 4; i++) { await page.evaluate(() => localStorage.setItem('check_control', '1')); await set(); await page.waitForTimeout(200); await page.reload(); await K.settle(page, 30000); if (await page.evaluate(() => localStorage.getItem('check_control'))) return; } throw new Error('the browser kept losing its storage on a reload'); };

  // the Value Chart: every column but "Worth to you" as text, and that column's first 60 numbers against the engine's own (with, and without the list)
  const chart = async () => { await go('values'); await page.waitForFunction(() => !/…/.test([...document.querySelectorAll('#v-t tbody td')].map((x) => x.textContent).join('')), null, { timeout: 60000 }); return page.evaluate(() => {
    const E = DP.E, T = document.querySelector('#v-t table'), at = [...T.querySelectorAll('thead th')].findIndex((x) => /Worth to you/.test(x.textContent)), L = DP.lenses({}, true).model, me = DP.state.team, P = DP.mycats.on(me);
    const v = (p, q) => Math.round((p.gm === me ? -E.useValue(me, [], [p], L, q).total : E.useValue(me, [p], [], L, q).total) * 10) / 10, rows = [...T.querySelectorAll('tbody tr')];
    return { rest: rows.map((r) => [...r.cells].filter((c, i) => i !== at).map((c) => c.innerText.replace(/^([A-Z]{2,3})\n/, '').replace(/\s+/g, ' ')).join('|')).join('\n'), you: rows.slice(0, 60).map((r) => { const a = r.querySelector('a.plink'), p = a && E.byId[a.dataset.pid]; return p ? [+r.cells[at].textContent.replace('−', '-'), v(p, P), v(p, [])] : null; }).filter(Boolean), head: T.querySelectorAll('thead th')[at].title }; }); };
  // ---- with nothing given up: what the pages say
  const before = {}; for (const r of ['cats?view=mine', 'cats?view=league', 'pickup', 'matchup']) { await go(r); before[r] = await text(); } before.values = await chart(); await fit(); before.fa = await text();
  const lg0 = await league(); ok(/all 15 count/.test(await line()), 'nothing given up: all 15 count');

  // ---- 1. said once
  await go('cats?view=mine'); await page.tap('.mycats [data-mc=open]'); await page.waitForTimeout(150);
  ok(!(await wide()) && await page.evaluate(() => [...document.querySelectorAll('.mycats [data-mck]')].length === 15 && [...document.querySelectorAll('.mycats [data-mck]')].every((b) => b.getBoundingClientRect().height >= 40)), 'the 15 categories fit a phone, with buttons a thumb can hit');
  for (const k of ['Hit', 'PIM']) await page.tap('.mycats [data-mck=' + k + ']');
  ok(JSON.stringify(await store()) === JSON.stringify({ [ME]: L }) && /giving up PIM, Hit\./.test(await line()), 'two taps: kept at once, for this team', await store());
  await page.waitForTimeout(900); await K.settle(page, 20000);
  const mt = await page.evaluate(() => ({ open: !document.querySelector('.mc-p').hidden, giving: [...document.querySelectorAll('[data-tv=mine] tbody tr')].filter((r) => /Giving up/.test(r.cells[1].textContent)).map((r) => r.querySelector('b').textContent), get: [...document.querySelectorAll('[data-tv=mine] .card:last-child tbody tr')].flatMap((r) => [...r.cells[2].querySelectorAll('.catchip b')].map((b) => b.textContent)) }));
  ok(mt.open && mt.giving.join() === 'PIM,Hit' && mt.get.length > 0 && !mt.get.some((x) => x === 'PIM' || x === 'Hit'), 'the page follows with the picker still open: not a need, and no partner is picked for them', mt);
  for (const k of ['W', 'GAA', 'SV', 'SHO']) await page.tap('.mycats [data-mck=' + k + ']');
  ok((await store())[ME].length === 5 && /5 is the most/.test(await page.innerText('#toast')), 'five at most, and it says so');
  await again(() => put({ [ME]: L, CGN: ['SOG'] })); ok(/giving up PIM, Hit/.test(await line()), 'there after a reload');
  ok(await page.evaluate(() => { const C = DP.mycats, a = [C.on('BHHC').join(), C.on('CGN').join()]; DP.state.team = 'CGN'; a.push(C.on('BHHC').join(), C.on('CGN').join()); DP.state.team = 'BHHC'; return a.join('|') === 'PIM,Hit|||SOG'; }), 'each team has its own, and only your team\'s counts');

  // ---- 2. every page that uses it, against the engine's own sums
  await go('finder?mode=give'); await page.waitForSelector('#f-t table');
  const sum = await page.evaluate(() => { const E = DP.E, x = E.byId[document.querySelector('#f-p').value], o = {}; E.P.forEach((p) => { if (p.gm && p.gm !== 'BHHC') o[p.id] = 1; }); window.__mine = (id, P) => E.useValue('BHHC', [E.byId[id]], [x], E.LENS_MODEL, P).total; return x.n; });
  // (a player with a pick next to him: "For you" has the pick's value too, tradepages_check.js looks at those)
  const bare = () => page.evaluate(() => document.querySelectorAll('#f-t .f-plus').forEach((x) => { x.closest('tr').querySelector('a.plink[data-pid]').removeAttribute('data-pid'); }));
  await bare(); let R = (await rows('#f-t', ['For you'])).filter((r) => r[0]).slice(0, 12), W = await page.evaluate(([ids, P]) => ids.map((i) => [window.__mine(i, P), window.__mine(i, [])]), [R.map((r) => r[0]), L]);
  ok(R.length > 5 && R.every((r, i) => near(+r[1], W[i][0])) && R.some((r, i) => !near(+r[1], W[i][1])), 'Trade Finder, ' + sum + ' away: "For you" is E.useValue without them', R.slice(0, 3).map((r, i) => [r, W[i]]));
  await go('finder?mode=give&punt=SOG,Cor'); await page.waitForSelector('#f-t table');
  await bare(); R = (await rows('#f-t', ['For you'])).filter((r) => r[0]).slice(0, 12); W = await page.evaluate(([ids, P]) => ids.map((i) => window.__mine(i, P)), [R.map((r) => r[0]), ['SOG', 'Cor']]);
  ok(/this link gives up SOG, Cor/.test(await line()) && R.every((r, i) => near(+r[1], W[i])), 'a link\'s own list wins, and says so');
  await page.tap('.mycats [data-mc=drop]'); await page.waitForTimeout(400); ok(/giving up PIM, Hit/.test(await line()) && !/punt/.test(page.url()) && (await store())[ME].join() === 'PIM,Hit', '"Use mine" goes back to yours');
  await go('finder?mode=all'); await page.waitForSelector('#ds-out .deal, #ds-out .callout', { timeout: 60000 });
  const D = await page.evaluate(async (P) => {
    const E = DP.E, S1 = await new Promise((r) => DP.dealSearch('BHHC', { punt: P, then: r })), out = DP.dealPick(S1, { n: 8 }), pl = (l) => l.filter((a) => a.kind === 'player').map((a) => a.p), pk = (l) => E.sum(l.filter((a) => a.kind === 'pick').map((a) => a.v));
    return { page: [...document.querySelectorAll('#ds-out .deal')].map((c) => [...c.querySelectorAll('a.plink')].map((a) => a.dataset.pid).join()), calc: out.map((d) => d.r.concat(d.g).filter((a) => a.kind === 'player').map((a) => a.p.id).join()),
      ok: out.every((d) => Math.abs(d.mine.total - (E.useValue('BHHC', pl(d.r), pl(d.g), S1.L, P).total + pk(d.r) - pk(d.g))) < 1e-6 && Math.abs(d.theirs.total - E.tradeUse(d.moves, S1.L)[d.t].total) < 1e-9 && d.mine.total > 0.2), why: out.map((d) => DP.dealWhy(d, 'BHHC')) }; }, L);
  ok(D.page.length > 0 && D.page.join('|') === D.calc.join('|') && D.ok && D.why.every((w) => !/categories you keep/.test(w.theirs) && !/[\d] category wins/.test(w.mine)), 'Search every team: ' + D.page.length + ' deals that help you without them, the other side with all 15', D);
  await fit(); R = (await rows('#fa-t', ['Wins added', 'Categories helped'])).slice(0, 15);
  W = await page.evaluate(([ids, P]) => ids.map((i) => { const g = DP.E.gain('BHHC', [DP.E.byId[i]], []); return [g.byCat.reduce((s, x, c) => s + (P.includes(DP.E.CATS[c].k) ? 0 : x), 0), g.total]; }), [R.map((r) => r[0]), L]);
  ok(R.every((r, i) => near(+r[1], W[i][0]) && !/PIM|Hit/.test(r[2])) && R.some((r, i) => !near(+r[1], W[i][1])) && R.every((r, i) => !i || +R[i - 1][1] >= +r[1]), 'Free Agents: the wins added and "Categories helped" without them, best first', R.slice(0, 3));
  await go('pickup'); const pk = await page.evaluate((P) => {
    const E = DP.E, wi = E.lockWeek(), X = DP.pickupData('BHHC', wi), r = X.rows[0], ids = (A) => A.lu.F.concat(A.lu.D, A.lu.G).map((x) => x.p.id).sort().join(), kept = (A) => E.matchupProbs(A, X.B).reduce((s, x, c) => s + (P.includes(E.CATS[c].k) ? 0 : x.w + x.t / 2), 0);
    return { n: r.p.n, gain: r.gain, calc: kept(X.best(r)) - kept(X.A0), same: ids(X.A0) === ids(DP.scoutData('BHHC', wi).T.tuned), e0: X.e0, all: E.sum(E.matchupProbs(X.A0, X.B).map((x) => x.w + x.t / 2)), w8: E.W8.PIM > 0, top: (document.querySelector('#pk-t tbody a.plink') || {}).textContent, moves: [...document.querySelectorAll('.pk-moves')].some((x) => /PIM|Hit/.test(x.textContent)) }; }, L);
  ok(pk.same && pk.gain > 0 && Math.abs(pk.gain - pk.calc) < 1e-9 && Math.abs(pk.e0 - pk.all) < 1e-9 && pk.w8 && pk.top === pk.n && !pk.moves && /leave them out/.test(await line()), 'Pickup Planner: from the lineup to beat them, category wins added without those two, the expected categories now with all 15', pk);
  await go('matchup'); await page.waitForFunction(() => /Against their/.test((document.querySelector('#m-beat') || {}).textContent || ''), null, { timeout: 30000 });
  const mu = await page.evaluate((P) => { const E = DP.E, wi = E.lockWeek(), was = E.withWeights, W = [], X = DP.scoutData('BHHC', wi); E.withWeights = (m, fn) => { W.push(Object.assign({}, m)); return was(m, fn); }; try { DP.tunedLineup('BHHC', wi, X.B, { punt: X.punt }); } finally { E.withWeights = was; } const k = (A) => E.matchupProbs(A, X.B).reduce((s, x, c) => s + (P.includes(E.CATS[c].k) ? 0 : x.w + x.t / 2), 0), all = DP.tunedLineup('BHHC', wi, X.B); return { w: W.length > 1 && W.every((m) => P.every((c) => m[c] === 0)) && W.slice(0, 2).every((m) => Object.keys(m).some((c) => m[c] > 0)), t: [k(X.T.tuned), k(all.tuned), k(all.base), X.T.eTuned], txt: document.querySelector('#m-beat').textContent, them: DP.scoutData(X.opp, wi).punt.length }; }, L);
  ok(mu.w && Math.abs(mu.t[0] - mu.t[3]) < 1e-9 && mu.t[0] >= mu.t[2] - 0.15 && /of the 13 categories you keep/.test(mu.txt) && mu.them === 0, 'the lineup to beat them: chosen with no weight on those two, and as good in the 13 as the best lineup against the league (but for a wash or two left alone)', mu);
  const tiles = await page.evaluate(() => document.querySelector('#main .stats').textContent); ok(before.matchup.replace(/\s+/g, ' ').includes(tiles.replace(/\s+/g, ' ')), '... and the matchup\'s own odds are what they were', tiles);
  await go('team?view=strat'); await page.waitForFunction(() => /Value gap = /.test(document.querySelector('#t-strat').textContent), null, { timeout: 60000 });
  const bd = await page.$('#t-strat details[data-late=buy]'); if (bd) { await bd.$eval('summary', (x) => x.click()); await page.waitForFunction((x) => !/Working it out/.test(x.textContent), bd, { timeout: 60000 }); }   // (behind a line for a team that leans to small upgrades)
  const hub = await page.evaluate((P) => { const E = DP.E, b = [...document.querySelectorAll('#t-strat h3')].filter((h) => /Buy/.test(h.textContent))[0], li = b ? [...(b.closest('details') || b.parentNode).querySelectorAll('li')] : []; return { weak: (/weaknesses:(.*?)Giving up:(.*?)The best lineup from today\x27s roster/.exec(document.querySelector('#recs').textContent.replace(/\s+/g, ' ')) || []).slice(1), rows: li.map((x) => { const p = E.byId[x.querySelector('a.plink').dataset.pid]; return [x.querySelector('.u-right.num').textContent.replace('−', '-'), E.useValue('BHHC', [p], [], undefined, P).total + E.useValue(p.gm, [], [p]).total]; }) }; }, L);
  ok(hub.weak.length === 2 && !/PIM|Hit/.test(hub.weak[0]) && /PIM.*Hit/.test(hub.weak[1]) && hub.rows.every((r) => near(+r[0], r[1])), 'Team Hub: not a weakness, and the buy list weighs the rest', hub);

  // ---- 3. the league's numbers
  ok(await league() === lg0, 'values, ranks and odds of all 14 teams are what they were'); for (const r of ['cats?view=league']) { await go(r); await same(before[r], r + ': word for word the same'); }
  const V1 = await chart(); ok(before.values.rest.length > 1200 && V1.rest === before.values.rest, 'Value Chart: every column of the market is word for word the same', [before.values.rest.length, V1.rest.length, V1.rest.split('\n').filter((x, i) => x !== before.values.rest.split('\n')[i]).slice(0, 2), before.values.rest.split('\n').slice(0, 2)]);
  ok(before.values.you.length > 15 && before.values.you.every((r) => near(r[0], r[2])) && V1.you.every((r) => near(r[0], r[1])) && V1.you.some((r) => !near(r[1], r[2])) && /PIM, Hit/.test(V1.head), '... and "Worth to you" leaves the two out', [before.values.you.length, before.values.you.filter((r) => !near(r[0], r[2])).slice(0, 4), V1.you.filter((r) => !near(r[0], r[1])).slice(0, 4), V1.head]);
  await go('pickup?team=CGN'); ok((await line()) === '', 'another team\'s page has none of it');

  // ---- 4. off, undo, settings
  await go('cats?view=mine'); await page.tap('.mycats [data-mc=off]'); await page.waitForTimeout(300); ok(!(await store())[ME] && /all 15 count/.test(await line()) && await text() === before['cats?view=mine'], 'one tap counts all 15 again');
  await page.tap('#undo'); await page.waitForTimeout(200); ok((await store())[ME].join() === 'PIM,Hit' && (await store()).CGN.join() === 'SOG' && /giving up PIM, Hit/.test(await line()), 'and Undo brings them back');
  await go('settings'); ok(/giving up PIM, Hit/.test(await line()) && /the categories you're giving up \(PIM, Hit; SOG for /.test(await page.evaluate(() => document.querySelector('#set-move').textContent)), 'Settings shows it, and a setup takes it along');
  const code = await page.evaluate(async () => { const c = await DP.setupCode(DP.setupNow()), r = await DP.readSetup(c); return JSON.stringify(r.ok.mycats); }); ok(code === JSON.stringify({ BHHC: L, CGN: ['SOG'] }), 'the setup code brings it back exactly', code);
  await page.tap('[data-reset=you]'); await page.waitForTimeout(200); ok(!(await store())[ME], '"Back to normal" clears it'); await page.tap('#undo'); await page.waitForTimeout(200); ok((await store())[ME].length === 2, '... and Undo brings it back');
  const bad = []; for (const v of ['null', '[]', '"x"', '{"BHHC":"PIM"}', '{"BHHC":["__proto__","<b>",5,"PIM","PIM"],"zz":["PIM"],"__proto__":["Hit"]}', '{broken']) { await again(() => page.evaluate((x) => localStorage.setItem('dp_mycats', x), v)); const g = await page.evaluate(() => [DP.mycats.on('BHHC').join(), !!document.querySelector('.mycats')]); if (!g[1] || g[0] !== (/__proto__","<b>/.test(v) ? 'PIM' : '')) bad.push([v, g]); }
  ok(!bad.length, 'a broken store never stops a page', bad);
  // the share on each button: expected wins in it over the open weeks, by the engine; and the line below adds up what is given up
  const wk = await page.evaluate(() => { const me = DP.state.team, was = DP.U.store.raw('mycats'); DP.mycats.set(me, ['PIM', 'Hit']); const E = DP.E, d = document.createElement('div'); d.innerHTML = DP.mycats.line(me, { always: true });
    const from = E.openFrom(), W = DP.meta.h2h.filter((m) => m[0] - 1 >= from && m.indexOf(me) > 0), S = E.CATS.map(() => 0); W.forEach((m) => { const o = m[1] === me ? m[2] : m[1], i = m[0] - 1; E.matchupProbs(E.teamWeek(E.rosters[me], i, E.weekOpts(i)), E.baseline[o][i]).forEach((x, c) => { S[c] += x.w + x.t / 2; }); });
    const got = [...d.querySelectorAll('[data-mck]')].map((b) => b.querySelector('.mc-w').textContent), want = S.map((v) => DP.U.pct(v / W.length)), k = d.querySelector('.mc-k').textContent, sum = E.CATS.reduce((a, c, i) => a + (['PIM', 'Hit'].includes(c.k) ? S[i] : 0), 0);
    DP.U.store.put('mycats', was); return { got, want, k, say: DP.U.fmt(sum, 1) + ' of the ' + DP.U.fmt(E.sum(S), 1) }; });
  ok(wk.got.join() === wk.want.join() && wk.k.indexOf(wk.say) > 0, 'each button says how often the category is won in the weeks left, and what giving it up is worth', wk);
  await put({}); for (const r of ['pickup', 'matchup']) { await go(r); await same(before[r], r + ' with nothing given up: word for word as before'); } await fit(); await same(before.fa, 'fa with nothing given up: word for word as before');
  ok(!sent.filter((u) => /mycats|PIM/i.test(u)).length, 'nothing about it was sent anywhere'); ok(!errs.length, 'no page errors', errs);
  console.log(`your categories: ${n - fails} checks passed, ${fails} failed`); await browser.close(); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
