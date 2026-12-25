// The trade pages as a manager meets them on a phone (testers who only saw the screen, December 2026): about 20 seconds.
//   node tools/test/tradepages_check.js        needs Playwright
// Search every team for a team whose injured players put it over the cap, and for help in one category; the same cap rule in the Trade Finder's lists; what the Trade
// Machine offers to even out a deal; the trade buttons on a player, and
// where the page is when one of them is tapped halfway down; what each side of an old trade got and gave; and what four testers stumbled over
// on the pages next to them (section 9: cap space, free drops, pickups for one category, odds next to the right team, prospects who can be added)
const K = require('./page_kit.js');
let n = 0, fails = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 500)); } else console.log('ok  ', m); };
(async () => {
  const S = await K.open({ phone: true, team: 'CGN', first: 'rules' }), { page, errs, browser } = S, go = (r) => K.go(page, r, 30000);
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth > 391);

  // ---- 1. a team that is over the cap once its injured players are back, deal or no deal ($2M over, made here if it isn't so today)
  await page.evaluate(() => {
    const E = DP.E, A = DP.league.capAdj;
    if (!E.capWithIR('CGN').back.length) { const p = E.rosters.CGN.filter((x) => x.cy[0] >= 3)[0]; p.fs = 'IR'; p.inj = null; p._ib = null; }
    A.CGN = (A.CGN || []).length ? A.CGN.slice() : E.YEARS.map(() => 0); A.CGN[0] -= E.capWithIR('CGN').low + 2;
  });
  const cap = await page.evaluate(() => { const c = DP.E.capWithIR('CGN'); return [c.space, c.low]; });
  await go('finder?mode=all'); await page.waitForSelector('#ds-out .deal', { timeout: 30000 }).catch(() => {});
  const D = await page.$$eval('#ds-out .deal', (l) => l.map((x) => x.innerText.replace(/\s+/g, ' ')));
  ok(cap[0] >= 0 && Math.abs(cap[1] + 2) < 0.001 && D.length > 0, '$2M over the cap once injured players are back: "Anything" still finds deals', [cap, D.length]);
  ok(D.every((x) => {
    const m = /You'd be \$(\d+\.\d\d)M over the cap once your injured players are back, (the same as without this deal|and \$2\.00M without this deal)\./.exec(x), s = /Your cap space after (-?)\$([\d.]+)M/.exec(x);
    return s && (s[1] ? s[2] === '2.00' && !m || m && m[1] === s[2] && +m[1] < 2 && /^and/.test(m[2]) : !m || false);
  }), 'each card has the space after it; only one that makes it better says so', D[0]);
  { const T = await page.$$eval('#ds-out .cap-mine', (l) => l.map((x) => x.textContent)); ok(T.length === 1 && /^You are \$2\.00M over the cap once your injured players are back, with or without a deal\. Nothing here makes that worse\.$/.test(T[0]), 'that the team is over without a deal too stands once, over the deals', T); }
  for (const w of ['F', 'D', 'G', 'young', 'pick']) {
    await page.selectOption('#ds-want', w); await K.settle(page, 8000);
    const c = (await page.$$('#ds-out .deal')).length; if (c) ok(D.length > 0, 'a narrower choice (' + w + ') finds ' + c + ', and so does "Anything"');
  }
  ok(!(await wide()), 'nothing runs off the side');
  // help in a category: weakest first, by the ranks the Team Hub uses; the gain on the card is the Trade Machine's own
  const O = await page.$$eval('#ds-want optgroup option', (l) => l.map((x) => [x.value, x.textContent])), rk = await page.evaluate(() => DP.E.CATS.map((c, i) => [c.k, c.name.replace(/ \(.*?\)/, ''), DP.teamSummary().CGN.rank[i], c.l]));
  ok(O.length === 15 && O.every((o, i) => { const c = rk.filter((x) => 'cat:' + x[0] === o[0])[0], num = +/\((\d+)/.exec(o[1])[1]; return c && num === c[2] && o[1].indexOf(c[1] + ' (') === 0 && (!i || num <= +/\((\d+)/.exec(O[i - 1][1])[1]); }), 'Looking for: all 15 categories, the weakest first', O.slice(0, 4));
  const RS = await page.evaluate(() => { const r = DP.E.catStrength('proj').rank; return DP.E.teams.filter((t) => DP.teamSummary()[t].rank.join() !== r[t].join()); }); ok(!RS.length, 'and they are Category Insights\' ranks for the rest of the season', RS);
  await page.selectOption('#ds-want', 'cat:' + rk[13][0]); await K.settle(page, 8000); const W = await page.evaluate(() => { const E = DP.E, b = document.querySelector('#ds-cat'), n = [...b.querySelectorAll('b')].map((x) => parseInt(x.textContent, 10)); return { n, want: [E.catStrength('proj').rank.CGN[13]].concat(E.history().nReg ? [E.history().rankT.CGN[13]] : []), a: b.querySelector('a').getAttribute('href') }; });
  ok(W.n.join() === W.want.join() && /^#\/cats\?/.test(W.a) && /cat=13/.test(W.a) && /v=proj/.test(W.a) && /view=drill/.test(W.a), 'a category picked: where you stand in it, projected and so far, and who has it', W);
  // Category Insights, One category: on a phone the number in sight is the one the teams stand in order of (it was "So far" under an order by both)
  const dr = []; for (const v of ['blend', 'proj', 'act']) for (const c of [0, 6, 9, 12, 13]) {
    await go('cats?view=drill&v=' + v + '&cat=' + c); const x = await page.evaluate(() => [...document.querySelector('#ct-drill table').querySelectorAll('tbody tr')].map((r) => { const q = r.querySelectorAll('td.num'), b = q[1].getBoundingClientRect(); return [+q[0].textContent, parseFloat(q[1].textContent.replace(',', '')), b.left >= 0 && b.right <= innerWidth]; }));
    if (x.length !== 14 || x.some((r, i) => !r[2] || (i && (r[0] < x[i - 1][0] || (c === 12 ? r[1] < x[i - 1][1] : r[1] > x[i - 1][1]))))) dr.push([v, c, x]);
  }
  { const vp = page.viewportSize(), t = await page.evaluate(() => DP.E.teams.find((x) => DP.strategy(x).lean === 'buy' && DP.E.contention()[x].tier === 'bubble')); if (t) { await page.setViewportSize({ width: 1366, height: 768 }); await go('team/' + t + '?view=strat'); await page.waitForFunction(() => document.querySelector('#t-strat details.st-late[open] li'), null, { timeout: 30000 }).catch(() => {});
    const r = await page.evaluate(() => [...document.querySelectorAll('#t-strat .grid > div')].map((c) => c.querySelectorAll('li').length)); ok(r.length === 2 && r.every((n) => n > 1), 'Strategy on a laptop: no empty half', [t, r]); await page.setViewportSize(vp); } }
  { const vp = page.viewportSize(); await page.setViewportSize({ width: 1366, height: 768 }); await go('cats?view=drill&v=blend&cat=4'); const cut = await page.evaluate(() => [...document.querySelectorAll('#ct-drill .tbl-wrap')].map((x) => x.scrollWidth - x.clientWidth)); ok(cut.length > 1 && cut.every((x) => x < 3), 'and on a laptop its tables fit beside each other', cut); await page.setViewportSize(vp); }
  ok(!dr.length, 'One category: the order can be read from the number in sight, whatever it goes by', dr[0]); await go('finder?mode=all'); await page.waitForSelector('#ds-want');
  let hit = null, none = null;
  for (const o of O) {
    if (hit && none) break;
    await page.selectOption('#ds-want', o[0]); await K.settle(page, 8000); const c = rk.filter((x) => 'cat:' + x[0] === o[0])[0], l = c[3];
    const g = await page.$$eval('#ds-out .deal', (c) => c.map((x) => [x.querySelector('.deal-n').innerText.replace(/\s+/g, ' '), x.querySelector('a.btn').getAttribute('href')]));
    if (g.length && !hit) { hit = { l, g }; ok(g.every((x) => x[0].indexOf(l + ' +') === 0) && (await page.innerText('#ds-out')).includes('The most help in ' + c[1] + ' first'), 'help in ' + c[1] + ': every deal says how much', g[0]); }
    if (!g.length && !none) { none = l; ok((await page.innerText('#ds-out')).includes('adds much in your category this season: ' + c[1] + '. Category Insights has the teams'), 'a category no deal helps with (' + c[1] + ') says so and leads on', await page.innerText('#ds-out')); }
  }
  if (hit) {
    await go(hit.g[0][1].slice(2)); const big = await page.evaluate(() => { const r = [...document.querySelectorAll('#tr-res table')].filter((t) => /Biggest category changes/.test(t.textContent))[0]; return [...r.querySelectorAll('tbody tr')].filter((x) => /Colganites/.test(x.textContent))[0].children[2].textContent.replace(/−/g, '-'); });
    const w = /\+[\d.]+/.exec(hit.g[0][0])[0]; // (it lists four, the biggest, one of them a gain if there is any: another category may have gained more)
    const L4 = big.split(' · '); ok(big.includes(w + ' ' + hit.l) || (!L4.some((x) => x.endsWith(' ' + hit.l)) && L4.length === 4 && L4.some((x) => parseFloat(x) >= +w)), 'and the Trade Machine shows the same gain under "Biggest category changes"', [w + ' ' + hit.l, big]);
  }
  await go('finder?mode=give'); await page.waitForSelector('#f-t table');
  const B = await page.evaluate(() => [...document.querySelectorAll('#f-t .badge')].map((b) => [b.textContent.trim(), b.title, b.className]).filter((b) => / over /.test(b[0])));
  ok(B.length && B.every((b) => (/over cap$/.test(b[0]) ? /bad/.test(b[2]) : / over with IR back$/.test(b[0]) && /warn/.test(b[2]) && /it fits today, with/.test(b[1]))) && B.every((b) => !/^you still/.test(b[0]) || /Without the deal it is \$/.test(b[1])) && !B.some((b) => /^you still/.test(b[0]) && /Without the deal it is the same/.test(b[1])) && (await page.$$('#f-out .cap-mine')).length === 1,
    'Trade away: over today and over once players are back are told apart, and what the team has anyway is called that', B.slice(0, 4));

  { const T = await page.innerText('#f-out .cap-mine'); ok(/with or without a deal\. A deal that makes it worse says so\.$/.test(T), 'and this list, which has deals that make it worse, doesn\'t say that none does', T); }

  // every return on the list (a player, a player with a pick to even it out, one or two picks): both numbers are the Trade Machine's for the deal
  // its Open button opens, it is about even, and nobody is on it twice
  const GV = await page.evaluate(() => { const E = DP.E, L = E.LENS_MODEL, col = [...document.querySelectorAll('#f-t th')].map((h) => h.textContent.trim()), at = (n) => col.findIndex((c) => c.indexOf(n) === 0), num = (x) => +x.replace('−', '-').replace(/[^-\d.]/g, ''), bad = [], seen = {}; let mix = 0;
    [...document.querySelectorAll('#f-t tbody tr')].forEach((r) => { const u = new URLSearchParams(r.querySelector('a.btn').getAttribute('href').split('?')[1]), mv = u.get('a').split('|').map((m) => { const [k, to] = m.split('>'), p = k[0] === 'p' ? E.byId[k.slice(2)] : null, pk = p ? null : E.pickByKey(k.slice(2)); return { asset: p ? { kind: 'player', p } : { kind: 'pick', pk }, from: p ? p.gm : pk.owner, to }; });
      const me = DP.state.team, th = mv[0].to, U2 = E.tradeUse(mv, L), got = mv.filter((m) => m.to === me), v = got.reduce((s, m) => s + E.assetValue(m.asset, L), 0), vx = E.assetValue(mv[0].asset, L), plus = !!r.querySelector('.f-plus'), who = got.map((m) => (m.asset.p ? m.asset.p.id : 'pick')).filter((x) => x !== 'pick')[0];
      if (plus) mix++; if (Math.abs(num(r.cells[at('For you')].textContent) - U2[me].total) > 0.051 || Math.abs(num(r.cells[at('For them')].textContent) - U2[th].total) > 0.051) bad.push([r.cells[0].innerText, U2[me].total, U2[th].total]);
      if (Math.abs(v - vx) > (plus ? 0.15 * vx : Math.max(1.5, 0.25 * Math.max(v, vx))) + 1e-6 || plus !== (got.length === 2 && !!who) || got.some((m) => m.from !== th) || (who && seen[who])) bad.push(['uneven, someone else\'s, or twice', r.cells[0].innerText, v, vx]); if (who) seen[who] = 1; });
    return { n: document.querySelectorAll('#f-t tbody tr').length, mix, bad }; });
  ok(GV.n > 5 && GV.mix > 0 && !GV.bad.length, 'Trade away: a player with a pick is on the list, and every row is worth what the Trade Machine says of it', GV);

  // both lists: even by the league's own prices as well (its trades price a first-round pick far above the model). Five such or more: only those; fewer: the others say so
  const usual = () => page.evaluate(() => { const E = DP.E, LL = E.tradeL(E.fitLeagueLens()), L = E.LENS_MODEL, me = DP.state.team, w = (k) => (k[0] === 'p' ? E.dvWith(E.byId[k.slice(2)], LL) : E.pickValue(E.pickByKey(k.slice(2)), LL)), bad = []; let even = 0, said = 0, n = 0;
    const x = E.byId[document.querySelector('#f-p').value], on = E.dvWith(x, LL) >= 1.5 && E.dvWith(x, L) >= 1.5;
    [...document.querySelectorAll('#f-out tbody tr')].forEach((r) => { n++; const mv = new URLSearchParams(r.querySelector('a.btn').getAttribute('href').split('?')[1]).get('a').split('|').map((m) => m.split('>')), vx = w('p:' + x.id), v = mv.filter((m) => m[0] !== 'p:' + x.id).reduce((s, m) => s + w(m[0]), 0), ok = !on || Math.abs(v - vx) <= 0.25 * Math.max(v, vx) + 1e-9, b = r.querySelector('.f-us');
      if (ok) even++; if (b) said++; if (ok === !!b || (b && (v > vx) !== /^more than trades pay$/.test(b.textContent))) bad.push([r.cells[0].innerText, v, vx]); });
    return { who: x.n, n, even, said, on, text: /about even by what this league's own \d+ trades paid too/.test(document.querySelector('#f-out').innerText), bad }; });
  const pick = await page.evaluate(() => { const E = DP.E, me = DP.state.team, by = (l) => l.sort((a, b) => b.DV - a.DV); return { give: by(E.rosters[me].filter((p) => p.DV > 3)).filter((p, i) => i % 3 === 0).slice(0, 4).map((p) => p.id), get: by(E.P.filter((p) => p.gm && p.gm !== me && p.DV > 3 && p.DV < 18)).filter((p, i) => i % 17 === 0).slice(0, 4).map((p) => p.id) }; }), US = [];
  for (const m of ['give', 'get']) for (const id of pick[m]) { await go('finder?mode=' + m + '&p=' + encodeURIComponent(id)); await page.waitForSelector('#f-out .card, #f-out table, #f-out .muted:not(:empty)'); await page.waitForFunction(() => !/^(Searching the league|Building packages)/.test(document.querySelector('#f-out').innerText)); US.push(Object.assign({ m }, await usual())); }
  ok(US.every((u) => !u.bad.length && u.text === u.on && (u.even < 5 || !u.on || !u.said)) && US.filter((u) => u.n && !u.said).length >= 4, 'Trade away and Acquire: returns this league\'s own trades call uneven are left out, or say so', US.filter((u) => u.bad.length || (u.even >= 5 && u.said)).concat(US.map((u) => [u.m, u.who, u.n, u.even, u.said])));

  { const vp = page.viewportSize(), cut = [];   // (the way into the Trade Machine was cut off at the edge, or a swipe away)
    for (const w of [390, 360]) { await page.setViewportSize({ width: w, height: 800 }); for (const m of ['give', 'get']) for (const id of pick[m].slice(0, 2)) { await go('finder?mode=' + m + '&p=' + encodeURIComponent(id)); await page.waitForFunction(() => !/^(Searching the league|Building packages)/.test(document.querySelector('#f-out').innerText)); const b = await page.evaluate(() => { const W = document.documentElement.clientWidth, box = document.querySelector('#f-out .tbl-wrap'), R = box ? box.getBoundingClientRect().right : W; return [...document.querySelectorAll('#f-out a.btn')].filter((x) => x.getBoundingClientRect().right > Math.min(W, R) + 0.5).length; }); if (b) cut.push([w, m, id, b]); } }
    await page.setViewportSize(vp); ok(!cut.length, 'Trade away and Acquire: Open is on a phone\'s screen, whole', cut); }

  // Draft Picks: what the league's trades paid for a pick next to a player, worked out here from the two lenses for every pick and every player worth something
  { await go('picks'); const r = await page.evaluate(() => { const E = DP.E, L = E.LENS_MODEL, f = E.fitLeagueLens(), LL = E.tradeL(f), mid = (a) => a.sort((x, y) => x - y)[a.length >> 1], pk = DP.league.picks.filter((p) => p.year > E.Y0 && E.pickValue(p, L) > 0.2).map((p) => E.pickValue(p, LL) / E.pickValue(p, L)), pl = E.P.filter((p) => p.gm && E.dvWith(p, L) >= 3).map((p) => E.dvWith(p, LL) / E.dvWith(p, L)), e = document.querySelector('.pk-pp'); return { x: mid(pk) / mid(pl), n: f.n, said: e ? e.innerText : '' }; });
    const w = r.x >= 1.5 && r.x < 2.5 ? 'twice' : r.x >= 2.5 ? Math.round(r.x) + ' times' : null; ok(w ? r.said.indexOf('Our own ' + r.n + ' trades paid about ' + w + ' that for a pick') === 0 : r.x <= 0.67 || !r.said, 'Draft Picks says what this league\'s trades paid for a pick', r); }
  // Trade Values: one price for a player (the one on his page and in the Trade Machine), and what our trades paid on the same scale: worked
  // out here from the seasons' values, the typical owned player the same in both columns
  { await go('values'); await page.waitForTimeout(300); const r = await page.evaluate(() => { const E = DP.E, T = document.querySelector('#v-t table'), H = [...T.querySelectorAll('thead th')].map((x) => x.innerText.replace(/[▲▼]/g, '').trim()), c = H.indexOf('Value'), d = H.indexOf('Our trades paid'), F = E.fitLeagueLens(), LL = E.tradeL(F), lm = E.tradeL(E.LENS_MODEL);
      const q = E.P.filter((p) => p.gm && E.dvWith(p, lm) >= 3).map((p) => E.dvWith(p, LL) / E.dvWith(p, lm)).sort((a, b) => a - b), k = 1 / q[Math.floor(q.length / 2)], num = (x) => +x.innerText.replace('−', '-'), bad = []; let n = 0, pk = 0, more = 0;
      [...T.querySelectorAll('tbody tr')].forEach((x) => { const a = x.querySelector('a.plink'), p = a && E.byId[a.dataset.pid]; if (!p) { pk++; return; } n++; const v = num(x.cells[c]), o = num(x.cells[d]); if (Math.abs(v - E.dvWith(p, lm)) > 0.051 || (lm.now && Math.abs(v - p.DV) > 0.051) || Math.abs(o - E.dvWith(p, LL) * k) > 0.051) bad.push([p.n, v, p.DV, o, E.dvWith(p, LL) * k]); if (o > v) more++; });
      return { H, n, pk, more, bad: bad.slice(0, 4), x: DP.pickPremium().x, own: ((q) => q[q.length >> 1])(DP.league.picks.filter((y) => y.year > E.Y0 && E.pickValue(y, lm) > 0.2).map((y) => E.pickValue(y, LL) / E.pickValue(y, lm)).sort((a, b) => a - b)) * k, sub: document.querySelector('.page-head .sub').textContent }; });
    ok(r.n > 20 && !r.bad.length && r.more > r.n / 5 && r.more < 4 * r.n / 5, 'Trade Values: his dynasty value, and what our trades paid on the same scale', r);
    ok(Math.abs(r.x - r.own) < 1e-6 && (r.x <= 1.25 || r.sub.indexOf('a draft pick counts ' + r.x.toFixed(1) + ' times') > 0) && !(await page.$('#v-lens')), '... with the same premium for a pick as Draft Picks', [r.x, r.own, r.sub]);
    await go('values?lens=league'); ok(await page.evaluate(() => /Our trades paid/.test((document.querySelector('#v-t th.sorted') || {}).innerText)), '... an old link to the league\'s prices opens sorted by them'); }

  // Past trades: how each team deals, counted again from the log; picks and cap space only change hands, so each column adds up to nothing
  { await go('history'); const r = await page.evaluate(() => { const T = DP.league.trades, E = DP.E, d = document.querySelector('.th-sb'); if (d) d.open = true; const col = {}; [...document.querySelectorAll('#h-score thead th')].forEach((x, i) => { col[x.innerText.replace(/[▴▾]/g, '').trim()] = i; }); let pk = 0, cap = 0; const bad = [];
      const nm = (s) => E.teams.find((t) => s.indexOf(DP.U.teamName(t)) >= 0), num = (s) => (/^–$/.test(s.trim()) ? 0 : +s.replace(/[$M+\s]/g, '').replace('−', '-'));
      const rows = [...document.querySelectorAll('#h-score tbody tr')]; rows.forEach((tr) => { const c = [...tr.cells].map((x) => x.innerText), t = nm(c[0]), mv = [].concat(...T.map((x) => x.moves)), p = mv.filter((m) => m.kind === 'pick' && m.to === t).length - mv.filter((m) => m.kind === 'pick' && m.from === t).length, $ = mv.filter((m) => m.kind === 'cap').reduce((s, m) => s + (m.to === t ? m.amt : m.from === t ? -m.amt : 0), 0);
        const w = E.teams.filter((x) => x !== t).map((x) => [x, T.filter((q) => q.moves.some((m) => (m.from === t && m.to === x) || (m.from === x && m.to === t))).length]).sort((a, b) => b[1] - a[1]), top = w[0][1] > 1 && w[0][1] !== w[1][1] ? w[0] : null, pal = c[col['Most with']];
        pk += num(c[col.Picks]); cap += num(c[col['Cap space']]); if (num(c[col.Picks]) !== p || Math.abs(num(c[col['Cap space']]) - $) > 0.006 || (top ? nm(pal) !== top[0] || !new RegExp('\\b' + top[1] + '\\s*$').test(pal) : pal.trim() !== '–')) bad.push([t, c.slice(1), p, $, top]); });
      return { n: rows.length, pk, cap: Math.round(cap * 100) / 100, bad }; });
    ok(r.n > 0 && !r.bad.length && r.pk === 0 && Math.abs(r.cap) < 0.05, 'Past trades: picks, cap space and the team dealt with most, as in the log', r); }

  // ---- 2. "Balance it": what it offers closes the gap, and what doesn't is called that
  const R = await page.evaluate(() => {
    const E = DP.E, L = E.tradeL(E.LENS_MODEL), out = [], top = (t) => E.rosters[t].slice().sort((a, b) => b.DV - a.DV), box = document.createElement('div');
    E.teams.forEach((t, i) => { const u = E.teams[(i + 3) % E.teams.length], X = top(t), Y = top(u);
      [[X[0]], [X[1]], [X[4]], [X[0], Y[9]], [X[2], Y[5]], [X[3], Y[3]]].forEach((ps) => {
        const mv = ps.map((p) => ({ asset: { kind: 'player', p }, from: p.gm, to: p.gm === t ? u : t })), v = E.tradeValue(mv, L), ia = (v[u] || {}).in || 0, ib = (v[t] || {}).in || 0; if (ia < 0 || ib < 0) return;
        const fair = (m, by) => { const w = E.tradeValue(m, L), a = (w[u] || {}).in || 0, b = (w[t] || {}).in || 0; return Math.abs(a - b) / (a + b) < (by || 0.1001); };
        box.innerHTML = DP._balancer([u, t], mv, L, ia, ib); const txt = box.innerText || box.textContent;
        if (!txt) { out.push({ k: fair(mv) ? 'none' : 'bad', txt: 'nothing said' }); return; }
        const links = [...box.querySelectorAll('a[href*="a="]')].map((a) => new URLSearchParams(a.getAttribute('href').split('?')[1]).get('a')), no = /nothing .* closes the gap of/.test(txt), good = links.map((a) => fair(DP.tradeCode.decode(a), no ? 0.0999 : 0));   // (one that just misses it is "the closest")
        out.push({ k: no ? 'no' : /no single piece/.test(txt) ? 'two' : 'one', ok: no ? !good[0] : good.length > 0 && good.every(Boolean), txt });
      }); });
    return out;
  });
  const of = (k) => R.filter((x) => x.k === k), badR = R.filter((x) => x.k === 'bad' || x.ok === false);
  ok(!badR.length && of('one').length && of('two').length + of('no').length, 'Balance it, ' + R.length + ' deals: ' + of('one').length + ' closed by one piece, ' + of('two').length + ' by two, ' + of('no').length + ' by nothing; every piece offered makes the deal fair', badR.slice(0, 2));
  ok(of('no').every((x) => /The closest is .*\(\d.*, \d+\.\d (short|too much)\./.test(x.txt)) && of('two').every((x) => / \+ .* = \d/.test(x.txt)), 'the closest there is, and what is missing', [of('no')[0], of('two')[0]]);
  if (process.env.SAY) ['one', 'two', 'no'].forEach((k) => of(k).slice(0, 3).forEach((x) => console.log('   ', k, x.txt)));

  // ---- 2b. a player whose salary is more than he's worth: why there is no list of teams that could want him, once; and on his page no "worth most to" when
  // he costs every team more than he adds (Bedard, December 25: a page of returns and not a word why)
  const low = await page.evaluate(() => { const r = DP.E.rosters.CGN.slice().sort((a, b) => a.DV - b.DV); return [r[0], r[r.length - 1]].map((p) => [p.id, p.DV]); });
  for (const [id, v] of low) {
    await go('finder?mode=give&p=' + encodeURIComponent(id)); await page.waitForSelector('#f-t table'); const t = (await page.innerText('#f-out')).replace(/\s+/g, ' '), why = (t.match(/his salary is more than his projected play is worth/g) || []).length;
    ok(v > 0 ? /Who could want /.test(t) && !/there is no list of teams/.test(t) : !/Who could want /.test(t) && /so there is no list of teams that could want him\. Your team/.test(t) && why === (v < -0.05 ? 1 : 0), 'Trade away, a player worth ' + v.toFixed(1) + ': ' + (v > 0 ? 'who could want him' : 'why there is no list of who could want him'), t.slice(0, 700));
  }
  await go('player/' + encodeURIComponent(low[0][0])); await page.waitForFunction(() => /Worth to them/.test((document.querySelector('#p-market') || {}).textContent), null, { timeout: 20000 });
  const mk = await page.evaluate(() => { const b = document.querySelector('#p-market'); return [[...b.querySelectorAll('tbody tr')].map((r) => +r.cells[1].textContent.replace('−', '-')), b.textContent]; });
  ok(mk[0][1] > mk[0][0] + 0.55 ? mk[0][1] < -0.05 === /costs every team more than he adds/.test(mk[1]) && mk[0][1] < -0.05 === !/Worth most to/.test(mk[1]) : true, 'his page: worth most to somebody only when somebody has a use for him', [mk[0], mk[1].slice(-300)]);

  // ---- 3. the trade buttons on a player: the quick view, the full card and his page say and do the same
  const P = await page.evaluate(() => { const r = (t) => DP.E.rosters[t].slice().sort((a, b) => b.DV - a.DV)[2].id; return { mine: r('CGN'), his: r('M.M'), free: DP.E.P.filter((p) => !p.gm)[0].id }; });
  for (const k of ['mine', 'his', 'free']) {
    const get = (id) => page.evaluate((x) => { const f = (h) => { const d = document.createElement('div'); d.innerHTML = h; return [...d.querySelectorAll('a.btn')].filter((a) => /^Trade$/.test(a.textContent.trim())).map((a) => a.textContent.trim() + ' ' + a.getAttribute('href')).join(); }; return [f(DP.quickHtml(DP.E.byId[x])), f(document.querySelector('#main').innerHTML)]; }, id);
    await go('player/' + encodeURIComponent(P[k])); const b = await get(P[k]);
    ok(b[0] === b[1] && (k === 'mine' ? /^Trade #\/finder\?mode=give&p=/ : k === 'his' ? /^Trade #\/trade\?p=/ : /^$/).test(b[0]), { mine: 'your own player: "Trade" opens what he could bring, on his page as in the quick view', his: 'another team\'s: "Trade" opens a deal with him, on both', free: 'a free agent: neither' }[k], b);
  }

  // a deal with one side leads on to offers; the deals that are worse for both teams wait for a tap
  await go('trade?p=' + encodeURIComponent(P.his)); ok(await page.evaluate(() => /^#\/finder\?.*mode=get/.test((document.querySelector('.tr-one a') || { getAttribute: () => '' }).getAttribute('href'))), 'nothing goes back yet: the way to offers for him');
  // (or the ones that are further apart: when no offer is close to even for both, the three closest stand there and the rest waits)
  for (const [m, id] of [['get', P.his], ['give', P.mine]]) {
    await go('finder?mode=' + m + '&p=' + encodeURIComponent(id)); const R = () => page.evaluate(() => { const T = document.querySelector('#f-get table, #f-t table'), H = [...T.querySelectorAll('thead th')].map((x) => x.textContent.replace(/[▾▴]/g, '').trim()), i = H.indexOf('For you'), j = H.indexOf('For them'), n = (x) => +x.textContent.replace('−', '-').replace('+', ''); const L = [...T.querySelectorAll('tbody tr')].filter((r) => r.getClientRects().length && r.cells.length > j).map((r) => [n(r.cells[i]), n(r.cells[j])]); return { n: L.length, bad: L.filter((x) => x[0] < 0 && x[1] < 0).length, more: !!document.querySelector('.f-rest'), far: /further apart/.test((document.querySelector('.f-rest') || {}).textContent) }; });
    const a = await R(); if (a.more) await page.tap('.f-rest button'); const b = await R(); ok(a.n > 0 && (a.more ? (a.far || !a.bad && b.bad > 0) && b.n > a.n && !b.more : a.bad === 0 || a.bad === a.n), m + ': a deal worse for both teams only after "Show the rest"', [a, b]);
  }

  // ---- 4. another deal opened while the page is scrolled shows from the top; a change to the deal on it leaves the page where it is
  const y = () => page.evaluate(() => [Math.round(scrollY), Math.round(document.querySelector('#tr-cols').getBoundingClientRect().top)]), down = async () => { await page.evaluate(() => window.scrollTo(0, 1500)); await page.waitForTimeout(3100); };
  const X = await page.evaluate(() => { const r = (t, i) => DP.E.rosters[t].slice().sort((a, b) => b.DV - a.DV)[i]; return { a: r('CGN', 9).id, b: r('M.M', 2).id, c: r('M.M', 4).id }; });
  await go('trade?t=CGN,M.M&a=' + encodeURIComponent('p:' + X.a + '>M.M|p:' + X.b + '>CGN')); await down(); const y0 = (await y())[0];
  await page.evaluate((id) => DP.quickView(id), X.c); await page.tap('.qv-b a:has-text("Trade")'); await page.waitForTimeout(1200); let Y = await y();
  ok(y0 > 1000 && Y[0] === 0 && Y[1] > 0 && Y[1] < 700, '"Trade" from further down the page: the new deal is on the screen', [y0, Y]);
  await go('trade?t=CGN,M.M&a=' + encodeURIComponent('p:' + X.a + '>M.M|p:' + X.b + '>CGN')); await down();
  await page.evaluate(() => document.querySelector('#tr-res a[href*="#/trade"]').click()); await K.settle(page, 8000); Y = await y();
  ok(Y[0] > 400, 'a piece from "Balance it" is added where the reader is', Y); await down();
  await page.selectOption('[data-add="CGN"]', { index: 3 }); await K.settle(page, 8000); ok((await y())[0] > 400, 'and so is one from the list');
  await down(); await page.evaluate(() => history.back()); await page.waitForTimeout(1200); ok((await y())[0] > 400, 'Back goes to the deal before it, at its place', await y());

  // ---- 5. Trade History: each side says what it got and gave, and the letter follows from the two
  await go('history'); await page.evaluate(() => { const b = document.querySelector('#h-more'); if (b) b.click(); const d = document.querySelector('.th-sb'); if (d) d.open = true; });
  const H = await page.evaluate(() => {
    const num = (x) => +x.replace('−', '-').replace('+', ''), ab = {}; DP.E.teams.forEach((t) => { ab[DP.U.teamName(t)] = t; });
    return { cards: [...document.querySelectorAll('#h-list > .card')].map((c) => [...c.querySelectorAll('.tradecol')].map((x) => {
      const m = /Got (-?[\d.]+), gave (-?[\d.]+): ([-+−]?[\d.]+)/.exec(x.innerText); const it = [...x.querySelectorAll('.pl .num')].map((y) => num(y.innerText));
      return { t: ab[/^(?:\S+\s+)?(.*) received/.exec(x.querySelector('h3').innerText.replace(/\s+/g, ' '))[1]], got: m && +m[1], gave: m && +m[2], net: m && num(m[3]), sum: it.reduce((a, b) => a + b, 0), n: it.length, gr: x.querySelector('.gr').textContent, three: /\nGave /.test(x.innerText) }; })),
    score: [...document.querySelectorAll('#h-score tbody tr')].map((x) => { const d = x.querySelectorAll('td'); return [ab[d[0].innerText.trim().split('\n').pop().trim()], +d[1].innerText, num(d[2].innerText)]; }) };
  });
  const S0 = H.cards.flat(), badS = S0.filter((x) => !x.t || x.got === null || Math.abs(x.sum - x.got) > 0.05 * x.n + 0.051 || Math.abs(x.got - x.gave - x.net) > 0.001);
  ok(S0.length >= 2 * H.cards.length && !badS.length, H.cards.length + ' trades: what each side got is the sum of its list, and got minus gave is the number after it', badS.slice(0, 3));
  const lim = { A: [0.4, 1e9], B: [0.15, 0.4], C: [-0.15, 0.15], D: [-0.4, -0.15], F: [-1e9, -0.4] }, off = [];
  H.cards.forEach((c) => { const size = Math.max(2, c.reduce((a, x) => a + x.gave, 0) / c.length), e = 0.11 / size; c.forEach((x) => { const v = x.net / size, l = lim[x.gr]; if (v < l[0] - e || v > l[1] + e) off.push([x, size]); }); });
  ok(!off.length, 'and the letter is the one the line above the list gives for them', off[0]);
  ok(H.cards.every((c) => Math.abs(c.reduce((a, x) => a + x.net, 0)) < 0.11 * c.length && (c.length < 3 ? c.every((x) => !x.three) : c.every((x) => x.three))), 'what one side gets another gives; with three teams each says what it gave', H.cards.filter((c) => c.length > 2)[0]);
  ok(H.score.length === 14 && H.score.every((r) => { const L = S0.filter((x) => x.t === r[0]); return L.length === r[1] && Math.abs(L.reduce((a, x) => a + x.net, 0) - r[2]) < 0.1 * L.length + 0.06; }), 'the scoreboard adds up the same numbers', H.score.filter((r) => Math.abs(S0.filter((x) => x.t === r[0]).reduce((a, x) => a + x.net, 0) - r[2]) > 1));
  ok(!(await wide()), 'nothing runs off the side');

  // the biggest first, one season's: the order is the value it says, and a season's list has only its own
  const more = () => page.evaluate(() => { const b = document.querySelector('#h-more'); if (b) b.click(); });
  await page.selectOption('#h-sort', 'big'); await K.settle(page, 8000); await more(); const B1 = await page.$$eval('#h-list > .card > h3 b.num', (l) => l.map((x) => +x.textContent)), SE = await page.$$eval('#h-season option', (l) => l.map((x) => x.value).filter(Boolean));
  ok(B1.length === H.cards.length && B1.every((v, i) => !i || v <= B1[i - 1]) && Math.abs(B1[0] - Math.max(...H.cards.map((c) => c.reduce((a, x) => a + x.got, 0)))) < 0.21, 'past trades, biggest first: in the order of the value that moved', B1.slice(0, 4));
  await page.selectOption('#h-season', SE[SE.length - 1]); await K.settle(page, 8000); await more(); const B2 = await page.evaluate((s) => [[...document.querySelectorAll('#h-list > .card > h3')].map((x) => x.innerText.includes(s)), location.hash, DP.league.trades.filter((t) => t.season === s).length], SE[SE.length - 1]);
  ok(SE.length > 1 && B2[0].length === B2[2] && B2[0].every(Boolean) && /sort=big/.test(B2[1]) && /season=/.test(B2[1]), 'and one season of them, both in the address', B2); ok(!(await wide()), 'nothing runs off the side');

  // ---- 6. what the Trade Machine offers on its own: never a player tagged Untouchable, never cap space a team only has while somebody is on IR
  const Z = await page.evaluate(() => {
    const E = DP.E, L = E.tradeL(E.LENS_MODEL), R = { deals: 0, cap: 0, short: [], tag: null }, top = (t) => E.rosters[t].filter((p) => p.r).sort((a, b) => b.DV - a.DV), box = document.createElement('div');

    E.teams.forEach((a, i) => { for (let k = 1; k < E.teams.length; k++) { const b = E.teams[(i + k) % E.teams.length]; [[1, 6], [3, 9], [6, 14]].forEach((s) => {
      const x = top(a)[s[0]], y = top(b)[s[1]]; if (!x || !y) return; const mv = [{ asset: { kind: 'player', p: x }, from: a, to: b }, { asset: { kind: 'player', p: y }, from: b, to: a }], v = E.tradeValue(mv, L); R.deals++;
      box.innerHTML = DP._balancer([a, b], mv, L, v[a].in, v[b].in);
      const m = [...box.querySelectorAll('a')].map((l) => /c:([\d.]+):(.+?)>/.exec(decodeURIComponent(l.getAttribute('href')))).filter(Boolean)[0]; if (!m) return; R.cap++;
      const ros = E.applyMoves([{ id: x.id, to: b }, { id: y.id, to: a }]), low = E.capWithIR(m[2], ros[m[2]], -m[1]).low; if (low < -0.0005) R.short.push([m[2], +m[1], low]);
    }); } });
    // the first counteroffer there is that names one of the reader's own players: tag him, ask again
    const me = 'CGN';
    for (const u of E.teams) { if (R.tag || u === me) continue; for (let s = 0; s < 12 && !R.tag; s++) {
      const x = top(me)[s + 4], y = top(u)[s], mv = [{ asset: { kind: 'player', p: x }, from: me, to: u }, { asset: { kind: 'player', p: y }, from: u, to: me }], t = E.tradeUse(mv, L);
      box.innerHTML = DP._counterOffer([me, u], mv, L, t) || ''; const l = [...box.querySelectorAll('a')].map((q) => ({ n: q.textContent, id: (/.*\|p:([^>]+)>/.exec(decodeURIComponent(q.getAttribute('href'))) || [])[1] })).filter((q) => q.id && E.byId[q.id] && E.byId[q.id].gm === me)[0]; if (!l) continue;
      const p = E.byId[l.id]; DP.notes.set(p.id, 'keep'); box.innerHTML = DP._counterOffer([me, u], mv, L, t) || ''; R.tag = { n: p.n, off: DP.notes.off(p), still: [...box.querySelectorAll('a')].some((q) => q.textContent.includes(p.n)), txt: box.textContent.slice(0, 600) }; DP.notes.set(p.id, '');
    } }
    return R;
  });
  ok(Z.cap > 10 && !Z.short.length, 'Balance it: cap space offered in ' + Z.cap + ' of ' + Z.deals + ' deals, never more than the team has once its injured players are back', Z.short.slice(0, 3));
  ok(Z.tag && Z.tag.off && !Z.tag.still && /left out/.test(Z.tag.txt), 'Counteroffer: a player you tag Untouchable is not offered, and it says somebody was left out', Z.tag);

  // ---- 7. links to somebody who has moved: "Trade for" your own player, a target who is a free agent, one of yours who has left
  await go('trade?p=' + encodeURIComponent(P.mine)); await page.waitForSelector('#f-p');
  ok(await page.evaluate((id) => location.hash.startsWith('#/finder?mode=give&p=') && document.querySelector('#f-p').value === id, P.mine), 'an old "Trade for" link to your own player opens "Trade away" with him', await page.evaluate(() => location.hash));
  await go('trade?p=' + encodeURIComponent(P.his)); ok(await page.evaluate((id) => /[?&]a=p%3A/.test(location.hash) && !/[?&]p=/.test(location.hash) && decodeURIComponent(location.hash).includes('p:' + id + '>CGN'), P.his), '"Trade for" another team\'s player: the address holds the whole deal, to share', await page.evaluate(() => location.hash));
  const N7 = await page.evaluate((o) => [DP.E.byId[o.free].n, DP.E.byId[o.his].n], P);
  await go('finder?mode=get&p=' + encodeURIComponent(P.free)); await page.waitForSelector('#f-out table, #f-out .muted'); ok((await page.innerText('#main')).includes(N7[0] + ' is a free agent now'), 'a target who is a free agent: it says so');
  await go('finder?mode=give&p=' + encodeURIComponent(P.his)); await page.waitForSelector('#f-t table'); ok((await page.innerText('#main')).includes(N7[1] + ' is with '), 'one of yours who has left: it says where he is');

  // ---- 8. a need in Category Insights leads to the trades that help with it
  await go('cats?view=mine'); const need = await page.$$eval('#main a[href*="want=cat"]', (l) => l.map((a) => [a.getAttribute('href'), a.closest('tr').innerText.replace(/\s+/g, ' ')]));
  ok(need.length && need.every((x) => /Need/.test(x[1])), need.length + ' needs, each with "Find trades"', need[0]);
  if (need.length) { await go(need[0][0].slice(2)); ok(await page.evaluate((w) => document.querySelector('#ds-want').value === w, decodeURIComponent(/want=([^&]+)/.exec(need[0][0])[1])), 'and it opens the search with that category chosen'); }
  await go('finder?mode=all&want=cat:nonsense'); ok(await page.evaluate(() => document.querySelector('#ds-want').value === ''), 'a category that isn\'t one: anything that helps');

  // ---- 9. Trade Deadline: "Buyers with room" counts a team's room with its own injured players back, as the Trade Finder does
  if (await page.evaluate(() => !DP.E.nextOnly())) {
    await go('deadline'); await page.waitForSelector('#dl-rent table');
    const F = await page.evaluate(() => {
      const E = DP.E, C = E.contention(), cs = E.teams.filter((t) => C[t].tier !== 'out'), i = [...document.querySelectorAll('#dl-rent thead th')].findIndex((x) => /Buyers with room/.test(x.textContent)), out = { n: 0, bad: [], all: /Every rental here/.test(document.querySelector('#main').textContent) };
      document.querySelectorAll('#dl-rent tbody tr').forEach((r) => { const l = r.querySelector('[data-pid]'), p = l && E.byId[l.dataset.pid]; if (!p) return; out.n++; const want = cs.filter((t) => E.capWithIR(t).low >= p.sal26 - 0.0005).length, got = i < 0 ? cs.length : +r.children[i].textContent; if (want !== got) out.bad.push([p.n, got, want]); });
      return out;
    });
    ok(F.n > 5 && !F.bad.length, 'Trade Deadline: the contenders with room for a rental, their injured players back included (' + F.n + ' rentals)', F.bad.slice(0, 4));
    // and a contender's "Help for this season" says what has to go back by the same room
    const t = await page.evaluate(() => { const C = DP.E.contention(); return DP.E.teams.filter((x) => C[x].tier === 'contender').sort((a, b) => DP.E.capWithIR(a).low - DP.E.capWithIR(b).low)[0]; });
    if (t) {
      await go('team/' + encodeURIComponent(t) + '?view=strat'); await page.waitForFunction(() => /Help for this season/.test(document.querySelector('#main').textContent), null, { timeout: 30000 }).catch(() => {});
      const B = await page.evaluate((x) => { const E = DP.E, low = Math.max(0, E.capWithIR(x).low), h = [...document.querySelectorAll('#main h3')].filter((y) => /Help for this season/.test(y.textContent))[0]; return h ? [...h.parentNode.querySelectorAll('li')].map((l) => { const p = E.byId[l.querySelector('[data-pid]').dataset.pid], m = /send back \$([\d.]+)M/.exec(l.textContent), w = p.sal26 - low; return [p.n, m ? +m[1] : 0, w > 0.0005 ? +w.toFixed(2) : 0]; }) : null; }, t);
      ok(B && B.length && B.every((x) => Math.abs(x[1] - x[2]) < 0.06), 'Team Hub, help for a contender: what has to go back for the cap counts its injured players too', [t, B]);
      // ... and the line of contenders under the lists gives the same room (it read $22.7M for a team with $0.00M once its three are back)
      const G = await page.evaluate((x) => { const E = DP.E, C = E.contention(), p = document.querySelector('#t-strat .st-how'); return E.teams.filter((u) => u !== x && C[u].tier === 'contender').filter((u) => !p || p.textContent.indexOf(DP.U.teamName(u) + ' ' + DP.poPct(C[u].odds, 0) + ' · ' + DP.U.m(E.capWithIR(u).low) + ' space') < 0); }, t);
      ok(!G.length, 'Team Hub: the contenders named under the lists, with their room once their injured players are back', G);
    }
  }
  // ---- 9b. Team Hub, Strategy: a team nearly sure of the playoffs gets help for this season, not whom to sell; a seller's list names the
  // team ahead of it that really gains most among those with the room, and every contract that ends this season
  if (await page.evaluate(() => !DP.E.nextOnly())) {
    const V = await page.evaluate(() => ({ i: DP.E.teams.filter((t) => DP.strategy(t).key === 'in')[0], s: DP.E.teams.filter((t) => DP.strategy(t).key === 'sell') }));
    const heads = async (t, re) => { await go('team/' + encodeURIComponent(t) + '?view=strat'); await page.waitForFunction((r) => [...document.querySelectorAll('#t-strat h3')].some((h) => new RegExp(r).test(h.textContent)), re, { timeout: 30000 }).catch(() => {}); return page.evaluate(() => [...document.querySelectorAll('#t-strat h3')].map((h) => h.textContent)); };
    if (V.i) { const H = await heads(V.i, 'Buy targets|Sell candidates'); ok(H.includes('Help for this season') && !H.includes('Sell candidates'), 'Team Hub: nearly sure of the playoffs = small upgrades, nobody to sell', [V.i, H]); }
    for (const t of V.s.slice(0, 2)) {
      const H = await heads(t, 'Sell candidates');
      const L = await page.evaluate((me) => {
        const E = DP.E, C = E.contention(), h = [...document.querySelectorAll('#t-strat h3')].filter((x) => x.textContent === 'Sell candidates')[0], box = document.querySelector('#t-strat'); if (!h) return null;
        const out = { n: 0, bad: [] }, ahead = E.teams.filter((u) => u !== me && C[u].tier !== 'out' && C[u].k[0] > C[me].k[0]);
        box.querySelectorAll('ul:not(.st-no) > li').forEach((l) => { const p = E.byId[l.querySelector('[data-pid]').dataset.pid], lose = E.useValue(me, [], [p]).total, fit = ahead.filter((u) => !DP.sentBack(p, u) && E.capWithIR(u).low >= p.sal26 - 0.0005 && E.useValue(u, [p], []).total + lose >= DP.DEAL_MIN); out.n++;
          const g = (fit.length ? fit : ahead).map((u) => [E.useValue(u, [p], []).total, u]).sort((a, b) => b[0] - a[0]); if (!g.some((x) => x[0] > g[0][0] - 0.05 && l.textContent.includes('best for ' + DP.U.teamName(x[1])))) out.bad.push([p.n, g[0][1]]); });
        return out;
      }, t);
      ok(H.includes('Sell candidates') && L && !L.bad.length, 'Team Hub, sell candidates: the best fit is the team that gains most with the room (' + t + ', ' + (L ? L.n : 0) + ' players)', L && L.bad);
      const tall = await page.$$eval('#t-strat li', (l) => l.map((x) => [x.querySelector('.plink').textContent, Math.round(x.getBoundingClientRect().height)]).filter((x) => x[1] > 98)); ok(!tall.length, '... in rows of four lines at most on a phone', tall);
    }
  }
  // ---- 9b2. who came by trade days ago (made up here: a trade today for the first player each list names) is not offered, a line says so, and a search
  // that names him says when he came and has nothing for the team he came from
  if (await page.evaluate(() => !DP.E.nextOnly())) {
    const t = await page.evaluate(() => { const E = DP.E, C = E.contention(); return E.teams.filter((x) => C[x].tier === 'out')[0]; });
    const trade = (id, from, to) => page.evaluate(([i, a, b]) => { if (!window.__tr) window.__tr = DP.league.trades; DP.league.trades = [{ date: DP.U.today(), teams: [a, b], moves: [{ from: a, to: b, kind: 'player', id: i, label: 'x' }] }].concat(DP.league.trades); }, [id, from, to]);
    const undo = () => page.evaluate(() => { if (window.__tr) DP.league.trades = window.__tr; window.__tr = null; });
    const main = async (sel) => (await page.innerText(sel || '#main')).replace(/\s+/g, ' '), day = await page.evaluate(() => new Date(DP.U.today() + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }));
    if (t) {
      const strat = async () => { await go('home'); await go('team/' + encodeURIComponent(t) + '?view=strat'); await page.waitForFunction(() => [...document.querySelectorAll('#t-strat h3')].some((h) => h.textContent === 'Sell candidates'), null, { timeout: 30000 }).catch(() => {}); return page.evaluate(() => ({ ids: [...document.querySelectorAll('#t-strat li [data-pid]')].map((a) => a.dataset.pid), line: [...document.querySelectorAll('#t-strat .left-new')].map((x) => x.textContent).join(' ') })); };
      const A = await strat(), id = A.ids[0], from = await page.evaluate(([x, me]) => DP.E.teams.filter((u) => u !== me && !DP.sentBack(DP.E.byId[x], u))[0], [id, t]), nm = await page.evaluate((x) => DP.E.byId[x].n, id);
      await trade(id, from, t); const B = await strat(); await undo();
      ok(A.ids.length > 1 && !B.ids.includes(id) && B.ids.length >= A.ids.length - 2 && B.line.includes(nm) && B.line.includes(day), 'Team Hub, sell candidates: not one who came by trade today, and a line names him', [nm, B]);
      const c = await page.evaluate((me) => DP.E.rosters[me].filter((p) => p.ct !== 'MNR' && p.r && p.yStatus && (p.yStatus[1] === 'UFA' || p.yStatus[2] === 'UFA')).sort((a, b) => b.WAR - a.WAR).filter((p) => !DP.justGot(p))[0], t);
      await trade(c.id, from, t); await go('home'); await go('deadline'); await page.waitForSelector('#dl-teams table'); const R = await page.evaluate((x) => ({ chips: [...document.querySelectorAll('#dl-teams [data-pid]')].map((a) => a.dataset.pid).includes(x), line: (document.querySelector('#main .left-new') || {}).textContent || '' }), c.id); await undo();
      ok(!R.chips && R.line.startsWith('Left out of the chips: ') && R.line.includes(c.n), 'Trade Deadline: he is not among the sellers\' chips either', R);
    }
    const me = await page.evaluate(() => DP.state.team), all = async () => { await go('home'); await go('finder?mode=all'); await page.waitForSelector('#ds-out .deal', { timeout: 60000 }).catch(() => {}); return page.evaluate(() => ({ ids: [...document.querySelectorAll('#ds-out .deal-s > div:last-child [data-pid]')].map((a) => a.dataset.pid), line: (document.querySelector('#ds-out .left-new') || {}).textContent || '' })); };
    const A = await all(), id = A.ids[0], X = await page.evaluate(([x, m]) => { const E = DP.E, p = E.byId[x]; return { n: p.n, from: E.teams.filter((u) => u !== m && !DP.sentBack(p, u))[1] }; }, [id, me]);
    await trade(id, X.from, me); const B = await all(); ok(!B.ids.includes(id) && B.ids.length > 0 && B.line.includes(X.n) && B.line.includes('by trade'), 'Trade Finder: nor in what "Search every team" has you give', [X, B.line]);
    await go('finder?mode=give&p=' + encodeURIComponent(id)); await page.waitForSelector('#f-t table'); const G = await main('#f-out'), rows = await page.evaluate((u) => [...document.querySelectorAll('#f-t tbody tr')].filter((r) => r.textContent.includes(DP.U.teamName(u))).length, X.from); await undo();
    ok(G.includes(X.n + ' came by trade on ' + day + ', from ') && G.includes('no deal here sends him back there') && !rows && /You get/i.test(G), 'a search that names him works, says when he came, and has nothing for the team he came from', [rows, G.slice(0, 500)]);
    // whom the team is built around: the Team Hub and the Trade Finder go by one rule and give the same words for the offer
    const k = await page.evaluate(() => DP.E.P.filter((p) => p.gm && !DP.cameText(p) && DP.core(p) && /under team control/.test(DP.holdSay(p))).map((p) => [p.id, p.gm, p.n, DP.holdSay(p).split(';')[0]])[0]); if (k) {
      await page.evaluate((x) => DP.setTeam(x), k[1]); await go('finder?mode=give&p=' + encodeURIComponent(k[0])); await page.waitForSelector('#f-t table');
      ok((await main('#f-out')).includes('Probably not a thing: ' + k[2] + ' is ' + k[3]), 'a search for a player who is probably not for sale says so, with the reason', k); await page.evaluate((x) => DP.setTeam(x), me);
    }
  }
  // one deal, one answer: what "Acquire" calls probably not a thing isn't "the kind of deal that gets accepted" once it is opened, and the other way round
  { const was = await page.evaluate(() => DP.state.team), seen = {}, T = await page.evaluate(() => DP.E.teams.slice().sort((a, b) => (b === DP.state.team) - (a === DP.state.team)).slice(0, 5));
    for (const t of T) { if (seen.true && seen.false) break; await page.evaluate((x) => DP.setTeam(x), t);
      for (const id of await page.evaluate((x) => DP.E.P.filter((p) => p.gm && p.gm !== x && DP.E.dvWith(p, DP.E.LENS_MODEL) < 22).sort((a, b) => b.DV - a.DV).filter((p, i) => i % 3 === 0).slice(0, 6).map((p) => p.id), t)) {
        if (seen.true && seen.false) break; await go('finder?mode=get&p=' + encodeURIComponent(id)); await page.waitForFunction(() => { const o = document.querySelector('#f-out'); return o && o.innerText && !/^(Searching the league|Building packages)/.test(o.innerText); });
        const R = await page.evaluate(() => { const L = [...document.querySelectorAll('#f-get tbody tr')].map((r) => { const d = r.querySelectorAll('td.num'), v = [...d].slice(-2).map((x) => +x.textContent.replace('−', '-')); return [!!r.querySelector('.f-built'), Math.min(...v), r.querySelector('a.btn').getAttribute('href')]; }).filter((x) => x[1] >= 0.6); return { L, say: /"Probably not a thing" beside a deal: it takes a young player/.test(document.querySelector('#f-out').innerText), any: [...document.querySelectorAll('#f-get .f-built')].some((b) => b.offsetParent), hard: DP.core(DP.E.byId[document.querySelector('#f-p').value]) }; });
        if (R.say !== R.any) ok(false, 'Acquire: what "probably not a thing" means stands over the list when a deal has it', id);
        for (const x of R.L) { if (!x[0] && R.hard) x[0] = 'hard'; if (seen[x[0]]) continue; await go(x[2].slice(2)); await page.waitForSelector('#tr-res h2'); seen[x[0]] = [x[2], await page.innerText('#tr-res')]; } } }
    if (seen.true) ok(/Good for both on paper, but probably not a thing: .+ (is|sent) /.test(seen.true[1]) && !/gets accepted|may still say yes/.test(seen.true[1]), 'Trade Machine: a deal the Trade Finder calls probably not a thing is called that, with the reason', [seen.true[0], seen.true[1].slice(0, 400)]);
    if (seen.false) ok(/Good for both|good for both/.test(seen.false[1]) && !/on paper, but/.test(seen.false[1]), '... and one it has nothing against is not', [seen.false[0], seen.false[1].slice(0, 400)]);
    if (seen.hard) ok(/Good for both on paper, but hard to get: .+ (is|sent) /.test(seen.hard[1]) && !/gets accepted|may still say yes/.test(seen.hard[1]), '... and one for a player the list calls hard to get says that', [seen.hard[0], seen.hard[1].slice(0, 400)]);
    ok(seen.true || seen.false, 'a deal good for both was there to look at'); await page.evaluate((x) => DP.setTeam(x), was); }
  // Acquire: both halves of "could it work", and three rows with a button for the rest when nothing helps both teams
  { const ids = await page.evaluate(() => DP.E.P.filter((p) => p.gm && p.gm !== DP.state.team).sort((a, b) => b.DV - a.DV).filter((p, i) => i < 4 || i % 25 === 0).map((p) => p.id)); let few = 0, full = 0;   // (nine players, and on until both kinds have been there)
    for (const [k, id] of ids.entries()) { if (k >= 9 && few && full) break; await go('finder?mode=get&p=' + encodeURIComponent(id)); await page.waitForFunction(() => { const o = document.querySelector('#f-out'); return o && o.innerText && !/^(Searching the league|Building packages)/.test(o.innerText); });
      const R = () => page.evaluate(() => { const o = document.querySelector('#f-out'), h = [...o.querySelectorAll('.su-c .su')], r = [...o.querySelectorAll('#f-get tbody tr')]; return { h: h.map((x) => [x.querySelector('.su-h').innerText.replace(/\s+/g, ' ').trim(), x.querySelectorAll('li').length + x.querySelectorAll('p').length]), rows: r.filter((x) => x.offsetParent).length, all: r.length, none: /No package in this range/.test(o.innerText), three: /the three that come closest/.test(o.innerText), more: (o.querySelector('.f-rest') || {}).innerText || '', side: document.documentElement.scrollWidth - innerWidth }; });
      const a = await R(); ok(a.h.length === 2 && /^Would .+ let him go\?$/.test(a.h[0][0]) && a.h[1][0] === 'What he would do for you' && a.h.every((x) => x[1] > 0) && a.side <= 0, 'Acquire: would they, and what for, each with something to say', a.h);
      if (a.none && a.all > 4) { few++; ok(a.rows === 3 && a.three && a.more.startsWith(a.all - 3 === 1 ? 'One more is further apart' : a.all - 3 + ' more are further apart'), 'nothing helps both: the three closest', a); await page.click('.f-rest button'); const b = await R(); ok(b.rows === b.all && !b.more, '... and the rest on request', b); } else if (!a.none && a.all) { full++; ok(!a.three, 'a deal that helps both: the whole list', a); } }
    ok(few && full, 'both kinds were there to look at', [few, full]); }
  // somebody worth less than nothing: no "worth 0.0 to -10.2", and nothing of mine asked for him
  { const low = await page.evaluate(() => { const E = DP.E, L = DP.E.LENS_MODEL, by = (own) => E.P.filter((p) => p.gm && (p.gm === DP.state.team) === own).map((p) => [E.dvWith(p, L), p]).sort((a, b) => a[0] - b[0])[0]; return [true, false].map((o) => { const x = by(o); return { id: x[1].id, v: x[0], n: x[1].n }; }); });
    const say = async (h) => { await go(h); await page.waitForFunction(() => { const o = document.querySelector('#f-out'); return o && o.innerText && !/^(Searching the league|Building packages)/.test(o.innerText); }); return (await page.innerText('#f-out')).replace(/\s+/g, ' '); };
    if (low[0].v < -1.55) { const t = await say('finder?mode=give&p=' + encodeURIComponent(low[0].id)), m = /Returns worth (-?[\d.]+) to (-?[\d.]+):/.exec(t); ok(m && +m[1] < +m[2] && Math.abs(+m[2] - low[0].v - 1.5) < 0.06, 'Trade away, for a player worth less than nothing: the range is one', [low[0], t.slice(0, 260)]); }
    if (low[1].v < -1.55) { const t = await say('finder?mode=get&p=' + encodeURIComponent(low[1].id)); ok(/his salary is more than his projected play is worth\), so nothing of yours has to match that/.test(t) && !/pieces worth/.test(t), 'Acquire, for one: his team would have to add something', [low[1], t.slice(0, 260)]); }
    // the reason beside "probably not a thing" and "hard to get", with a name that has an apostrophe (it read "K&#39;Andre")
    await page.evaluate(() => { window.__h = [DP.core, DP.holdSay, DP.noRefuse]; DP.core = (p) => p.gm === DP.state.team; DP.noRefuse = () => false; DP.holdSay = () => 'you sent K&#39;Andre &amp; more for him'; });
    const id = await page.evaluate(() => DP.E.P.filter((p) => p.gm && p.gm !== DP.state.team && !DP.cameBy(p)).map((p) => [Math.abs(DP.E.dvWith(p, DP.E.LENS_MODEL) - 6), p.id]).sort((a, b) => a[0] - b[0])[0][1]); await say('finder?mode=get&p=' + encodeURIComponent(id)); const T = await page.evaluate(() => [...document.querySelectorAll('.f-built')].map((e) => e.title));
    await page.evaluate(() => { DP.core = (p) => p.gm !== DP.state.team; }); const own = await page.evaluate(() => DP.E.rosters[DP.state.team].filter((p) => !DP.cameBy(p)).map((p) => [Math.abs(DP.E.dvWith(p, DP.E.LENS_MODEL) - 6), p.id]).sort((a, b) => a[0] - b[0])[0][1]); await say('finder?mode=give&p=' + encodeURIComponent(own)); const G = await page.evaluate(() => [...document.querySelectorAll('.f-built')].map((e) => e.title));
    await page.evaluate(() => { [DP.core, DP.holdSay, DP.noRefuse] = window.__h; }); ok(T.length && G.length && T.concat(G).every((x) => x.includes("K'Andre & more") && !/&[#a]/.test(x)), 'the reason in a tooltip reads as it is written', [T.length, G.length, T[0], G[0]]); }
  // ---- 9c. a team on the edge: its lean in a sentence, the list that goes with it open and the others behind a line that fills when it is opened;
  // the Trade Deadline and the Dashboard say the same. All three leans, made here when no team has one
  if (await page.evaluate(() => !DP.E.nextOnly() && !DP.early(0))) {
    for (const [lean, po] of [['buy', 0.78], ['sell', 0.42], ['even', 0.55]]) {
      const t = await page.evaluate(([l, p]) => {
        const E = DP.E, C = E.contention(), has = E.teams.find((t) => DP.strategy(t).lean === l); if (has) return has;
        const t = E.teams.find((x) => C[x].tier === 'bubble') || E.teams[6], c = C[t], at = c.at; window.__was = [t, c.tier, c.po, c.champ, c.at, E.RULES.tradeDeadline]; c.tier = 'bubble'; c.po = p; c.champ = 0.05; c.at = (y) => Object.assign({}, at(y), y ? { odds: 0.05 } : { tier: 'bubble' }); if (l === 'sell') E.RULES.tradeDeadline = new Date(+E.now() + 20 * 864e5).toISOString(); return DP.strategy(t).lean === l ? t : null;
      }, [lean, po]);
      if (!t) { ok(false, 'a team with the lean ' + lean); continue; }
      await page.evaluate((x) => DP.setTeam(x), t); await go('team?view=strat'); await page.waitForFunction(() => document.querySelector('#t-strat h3'), null, { timeout: 30000 }).catch(() => {});
      const X = await page.evaluate((x) => { const s = DP.strategy(x), box = document.querySelector('#t-strat'); return { s, b: (box.querySelector('p b') || {}).textContent, tx: box.textContent, open: [...box.querySelectorAll('h3')].filter((h) => !h.closest('details')).map((h) => h.textContent), shut: [...box.querySelectorAll('details.st-late')].map((d) => [d.open, d.querySelector('h3').textContent, d.querySelectorAll('li').length]) }; }, t);
      ok(X.s.lean === lean && X.b === X.s.lead && X.tx.includes(X.s.text) && !/Pick a lane/.test(X.tx), 'Strategy, on the edge: ' + X.s.text, X.b);
      ok(X.open.join() === { buy: 'Help for this season', sell: 'Sell candidates', even: 'Buy targets,Sell candidates' }[lean] && X.shut.map((d) => d[1]).join() === { buy: 'Buy targets,Sell candidates', sell: 'Signed for longer,Buy targets', even: '' }[lean] && X.shut.every((d) => !d[0] && !d[2]), '... what is open and what is behind a line (' + lean + ')', [X.open, X.shut]);
      for (let i = 0; i < X.shut.length; i++) { await page.click('#t-strat details.st-late >> nth=' + i + ' >> summary'); await page.waitForFunction((k) => !/Working it out/.test(document.querySelectorAll('#t-strat details.st-late')[k].textContent), i, { timeout: 30000 }).catch(() => {}); }
      const Y = await page.evaluate(() => [...document.querySelectorAll('#t-strat details.st-late')].map((d) => [d.querySelectorAll('li').length, d.lastElementChild.innerText.slice(0, 90)])); ok(Y.every((d) => d[0] || /Nobody|None/.test(d[1])) && !(await wide()), '... and it fills when it is opened', Y);
      if (lean === 'sell') ok(await page.evaluate((x) => { const L = [...document.querySelectorAll('#t-strat > .grid li')].filter((l) => !l.closest('details')).map((l) => DP.E.byId[l.querySelector('[data-pid]').dataset.pid]); return L.length > 0 && L.every((p) => DP.pendingUFA(p) && p.gm === x); }, t), '... whom to sell first: contracts that end this season, and only those');
      // four short lines a row on a phone, the name and the club among them
      const tall = await page.$$eval('#t-strat li', (l) => l.map((x) => [x.querySelector('.plink').textContent, Math.round(x.getBoundingClientRect().height)]).filter((x) => x[1] > 98)); ok(!tall.length, '... no row over four lines on a phone', tall);
      await go('deadline'); const D9 = await page.innerText('#main'); ok(D9.includes(X.s.short) && D9.includes({ buy: 'Who to buy, and from whom', sell: 'Who to sell, and to whom', even: 'Who to buy or sell' }[lean]) && !/pick a lane/i.test(D9), 'Trade Deadline: the same lean', X.s.short);
      await go('home'); await page.waitForFunction(() => { const l = document.querySelector('[data-lean]'); return !l || l.textContent; }, null, { timeout: 30000 }).catch(() => {}); const H9 = await page.innerText('#main'); if (/trade deadline/i.test(H9)) ok(H9.includes(X.s.short.charAt(0).toLowerCase() + X.s.short.slice(1)), 'Dashboard: the same lean beside the trade deadline', (/[^\n]*trade deadline[^\n]*/i.exec(H9) || [])[0]);
      await page.evaluate(() => { const w = window.__was; if (w) { const c = DP.E.contention()[w[0]]; [c.tier, c.po, c.champ, c.at] = w.slice(1, 5); DP.E.RULES.tradeDeadline = w[5]; window.__was = null; } });
    }
    // Buy targets, every contender: players who can be had, and at the end two at most who are probably not for sale (young and under control, or got for a haul), who
    // say so. Five contenders were told to buy the league's untouchable kids, 23 of 30 names (Dec 25, 2026)
    const bad = []; let nAll = 0; for (const t of await page.evaluate(() => DP.E.teams.filter((t) => DP.E.contention()[t].tier === 'contender'))) {
      await go('team/' + encodeURIComponent(t) + '?view=strat'); await page.waitForFunction(() => /Buy targets/.test((document.querySelector('#t-strat') || {}).textContent) && !/Working it out/.test(document.querySelector('#t-strat').textContent), null, { timeout: 30000 }).catch(() => {});
      const R = await page.evaluate((me) => { const E = DP.E, L = E.tradeL(E.LENS_MODEL), h = [...document.querySelectorAll('#t-strat h3')].find((x) => x.textContent === 'Buy targets'), young = (p) => DP.U.ageNow(p) < 25 && !DP.pendingUFA(p) && E.dvWith(p, L) >= (E.contention()[p.gm].tier === 'contender' ? 10 : 3);
        return !h ? [] : [...h.parentNode.querySelectorAll('.st-l')].pop().querySelectorAll('li').values().map((l) => { const p = E.byId[l.querySelector('[data-pid]').dataset.pid]; return { n: p.n, own: p.gm === me, star: young(p) || !!DP.holdPaid(p), says: /probably not a thing/.test(l.textContent), g: parseFloat(l.querySelector('.u-right.num').textContent.replace('\u2212', '-')), v: E.useValue(me, [p], []).total + E.useValue(p.gm, [], [p]).total, h: Math.round(l.getBoundingClientRect().height) }; }).toArray(); }, t);
      const no = R.filter((x) => !x.star), st = R.filter((x) => x.star), ord = (l) => l.every((x, i) => !i || x.v <= l[i - 1].v + 1e-9); nAll += no.length;
      if (!R.length || R.length > 6 || st.length > 2 || R.slice(0, no.length).some((x) => x.star) || R.some((x) => x.own || x.star !== x.says || Math.abs(x.g - x.v) > 0.051 || x.h > 98) || !ord(no) || !ord(st)) bad.push([t, R]); }
    ok(!bad.length && nAll > 5, 'Buy targets of every contender: who can be had first, then two at most who probably can\'t, and it says so', bad);
    await page.evaluate(() => DP.setTeam('CGN'));
  }
  // ---- 10. an errand test on the other pages: the answer is where the question is asked
  await go('cap?view=cap'); const C9 = await page.evaluate(() => ({ t: document.querySelector('#cap-me').innerText.replace(/\s+/g, ' '), top: Math.round(document.querySelector('#cap-me').getBoundingClientRect().bottom + scrollY), w: DP.E.teamCap('CGN').slice(0, 3).map((c, i) => DP.U.m(c.space) + ' left in ' + DP.E.YEARS[i]).concat(DP.U.m(DP.E.capWithIR('CGN').low) + ' with IR back') }));
  ok(C9.w.every((x) => C9.t.includes(x)) && C9.top < 844 && !(await wide()), 'Contracts & Cap: your own space, three seasons and with IR back, on the first screen', C9);
  await go('cap?view=tools'); const F9 = await page.evaluate(() => { const E = DP.E, f = document.querySelector('#dc-free'), l = E.rosters.CGN.filter((p) => p.ct !== 'MNR' && p.sal26 > 0 && !E.sum(E.deadCap(p))).map((p) => p.n).sort(); return { l, s: f ? [...f.querySelectorAll('a')].map((a) => a.textContent).sort() : [] }; });
  ok(F9.l.join() === F9.s.join(), 'and who can go without dead cap: ' + F9.l.length, F9);
  const P9 = await page.evaluate(() => { const E = DP.E, wi = E.lockWeek(), X = wi === null ? null : DP.pickupData('CGN', wi), c = X ? E.CATS.map((_, i) => i).filter((i) => X.rows.some((r) => r.by[i] >= 0.005))[0] : undefined; return c === undefined ? null : { c, n: E.CATS[c].name, l: X.rows.filter((r) => r.by[c] >= 0.005).sort((a, b) => b.by[c] - a.by[c]).slice(0, 5).map((r) => r.p.n) }; });
  if (P9) { await go('pickup?cat=' + P9.c); const g = await page.evaluate(() => [document.querySelector('#pk-best').closest('.card').querySelector('h2').textContent, [...document.querySelectorAll('#pk-best .plink')].map((a) => a.textContent)]); ok(g[0].includes('Best adds for ' + P9.n + ' in ') && P9.l.every((n, i) => g[1][i].includes(n)), 'Pickup Planner, focus on ' + P9.n + ': the best adds are the best for it', [P9, g]); }
  await go('race'); await page.waitForSelector('#rc-line table', { timeout: 30000 }).catch(() => {}); const R9 = await page.$$eval('#rc-line tbody tr', (l) => l.map((r) => r.lastElementChild.innerText.replace(/\s+/g, ' ').trim()));
  ok(!R9.length || R9.every((x) => /^(\S+% to beat|vs|beat|lost to|level with) \S|^–$/.test(x)), 'Playoff Race: a chance to win says whom it beats', R9.slice(0, 3));
  await go('radar?tab=rank&scope=fa'); const A9 = await page.evaluate(() => [...document.querySelectorAll('#rk tbody tr')].map((r) => /not in Fantrax/.test(r.innerText))); ok(A9.length > 5 && !A9.some(Boolean), 'Prospect Radar, free agents: nobody Fantrax hasn\'t got', A9.length);
  await go('draft'); ok(await page.evaluate(() => { const a = document.querySelector('#dc-mock'), r = a && a.getBoundingClientRect(); return !!r && r.width > 0 && r.bottom < innerHeight && a.getAttribute('href') === '#/mock'; }), 'Draft Center: the mock draft is a button on the first screen');

  // ---- 10. a link with five teams in it: each has its own column (the fifth was in the sums and nowhere on the page); one that does nothing goes first
  const five = await page.evaluate(() => { const E = DP.E, T = E.teams.slice(0, 6), mv = T.slice(1).map((t, i) => 'p:' + E.rosters[t].filter((p) => p.r)[3].id + '>' + T[1 + (i + 1) % 5]); return { q: 'trade?t=' + encodeURIComponent(T.slice(0, 4).join(',')) + '&a=' + encodeURIComponent(mv.join('|')), T: T.slice(1).map((t) => DP.U.teamName(t)) }; });
  await go(five.q); const col = await page.$$eval('#tr-cols > .tradecol', (l) => l.map((x) => [x.querySelector('h3').innerText.replace(/\s+/g, ' '), x.querySelectorAll('.pl').length]));
  ok(col.length === 5 && five.T.every((t) => col.some((c) => c[0].includes(t) && c[1] === 1)) && !(await wide()), 'a link with five teams shows what each of the five sends', [five.T, col]);

  // ---- 11. what counts as about the same value is the same from both sides: a deal one manager finds is there for the other one, too
  await go('trade?view=finder'); const NR = await page.evaluate(() => { const V = DP.E.P.filter((p) => p.gm).map((p) => DP.E.dvWith(p)), R = V.map(DP.nearValue); let off = 0, both = 0; V.forEach((v, i) => V.forEach((w, j) => { const a = w >= R[i][0] - 1e-9 && w <= R[i][1] + 1e-9, b = v >= R[j][0] - 1e-9 && v <= R[j][1] + 1e-9; if (a) both++; if (a !== b) off++; })); return { off, share: both / V.length / V.length }; });
  ok(!NR.off && NR.share > 0.05 && NR.share < 0.9, 'Trade Finder: about the same value, from both sides', NR);

  // ---- 12. Trade Deadline: nobody his team sent a haul for this season is a seller's chip, however long ago that was (every trade on file a month older; last,
  // because it changes the league's trades in this browser)
  await page.evaluate(() => { DP.league.trades = DP.league.trades.map((t) => Object.assign({}, t, { date: new Date(Math.max(Date.parse(t.date) - 30 * 864e5, Math.min(Date.parse(t.date), Date.parse(DP.E.Y0 + '-07-02')))).toISOString().slice(0, 10) })); });
  await go('deadline'); const CH = await page.evaluate(() => { const E = DP.E, C = E.contention(), would = [], got = [...document.querySelectorAll('#dl-teams td.cw-l a.plink, #dl-teams td.cw-l .plink')].map((a) => a.textContent.trim());
    E.teams.filter((t) => C[t].tier === 'out').forEach((t) => E.rosters[t].filter((p) => p.ct !== 'MNR' && p.r && p.yStatus && (p.yStatus[1] === 'UFA' || p.yStatus[2] === 'UFA')).sort((a, b) => b.WAR - a.WAR).slice(0, 2).filter(DP.core).forEach((p) => would.push(p.n))); return { got, would, core: got.filter((n) => E.P.some((p) => p.gm && p.n === n && DP.core(p))) }; });
  ok(CH.got.length > 3 && !CH.core.length, 'Trade Deadline: no chip who is probably not for sale (' + (CH.would.join(', ') || 'nobody') + ' would have been)', CH);
  ok(!errs.length, 'no errors', errs); await browser.close();
  console.log((fails ? '✗ ' : '✅ ') + (n - fails) + '/' + n + ' checks: the trade pages'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('✗ ' + (e && e.stack || e)); process.exit(1); });
