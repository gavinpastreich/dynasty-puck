// The Trade Finder's "Search every team" (assets/js/pages-dealkit.js): every deal it lists is fair, legal and good for both
// sides by the same functions the Trade Machine uses, and the filters do what they say. About 20 s for all 14 teams.
//   node tools/test/check_deals.js [TEAM ...]
const load = require('./load.js');
global.document = { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, createElement() { return { getContext() { return null; } }; }, head: { appendChild() {} }, documentElement: { dataset: {} } };
global.addEventListener = global.addEventListener || (() => {});
load(['data/league.js', 'data/prospects.js', 'assets/js/engine.js', 'assets/js/util.js', 'assets/js/charts.js', 'assets/js/ui.js', 'assets/js/dash.js', 'assets/js/notes.js', 'assets/js/pages-overview.js', 'assets/js/pages-season.js', 'assets/js/pages-trade.js', 'assets/js/pages-dealkit.js']);
const E = DP.E, U = DP.U; E.init(); DP.state = DP.state || {};
let n = 0, fails = 0; const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } };
// after the trade deadline (January 29) a deal counts from next season on: no weight on winning now, and next season's cap
const L = E.tradeL(E.LENS_MODEL), LL = E.tradeL(E.fitLeagueLens()), capOn = (t, r) => { if (!E.nextOnly()) return E.capWithIR(t, r); const s = E.teamCap(t, r || E.rosters[t])[1].space; return { space: s, low: s }; }, gap = (a, b) => Math.abs(a - b) / Math.max(a, b, 1e-9);
const teams = process.argv.slice(2).length ? process.argv.slice(2) : E.teams;
// what no list may offer, worked out here again: somebody who came to his team by trade in the last 21 days, anybody back to the team that sent him this season,
// and a player who is probably not for sale (under 25, worth 3 or more, 10 on a contender, his team's past this season; or got since July for 1.5 times his value and
// a first-round pick's worth) for less than 10% more by trade value, or than what he cost, no less by the league's prices and a win. In your own list such deals come last
const DAY = 864e5, cameTo = (id, t) => DP.league.trades.flatMap((x) => x.moves.filter((m) => m.to === t && (m.kind === 'pick' ? [m.year, m.round, m.orig].join('-') : m.id) === id).map((m) => ({ d: x.date, from: m.from }))).sort((a, b) => (a.d < b.d ? 1 : -1))[0];
const who = (a) => (a.kind === 'pick' ? [a.pk.year, a.pk.round, a.pk.orig].join('-') : a.p.id), days = (d) => Math.round((Date.parse(U.today()) - Date.parse(d)) / DAY);
const fresh = (a, from) => { const x = a.kind === 'player' && cameTo(who(a), from); return !!x && days(x.d) < 21; }, back = (a, from, to) => { const x = cameTo(who(a), from); return !!x && x.from === to && (x.d >= E.Y0 + '-07-01' || fresh(a, from)); };
const cost = (p) => { const x = cameTo(p.id, p.gm); if (!x || x.d < E.Y0 + '-07-01') return 0; const T = DP.league.trades.find((t) => t.date === x.d && t.moves.some((m) => m.id === p.id && m.to === p.gm)), LT = E.tradeL(L); const w = (m) => m.kind === 'cap' ? 0 : Math.max(0, m.kind === 'pick' ? (E.pickByKey(E.pickKey(m)) ? E.pickValue(E.pickByKey(E.pickKey(m)), LT) : 0) : E.byId[m.id] ? E.dvWith(E.byId[m.id], LT) : 0);
  const v = E.sum(T.moves.filter((m) => m.from === p.gm).map(w)) - E.sum(T.moves.filter((m) => m.to === p.gm && m.id !== p.id).map(w)); return v >= 3 && v >= 1.5 * E.dvWith(p, LT) ? v : 0; };
const kid = (p) => U.ageNow(p) < 25 && !DP.pendingUFA(p) && E.dvWith(p, E.tradeL(L)) >= (E.contention()[p.gm].at(E.nextOnly() ? 1 : 0).tier === 'contender' ? 10 : 3);
const star = (a) => a.kind === 'player' && !!a.p.age && (kid(a.p) || cost(a.p) > 0);
const val = (l, x) => E.sum(l.map((a) => E.assetValue(a.asset, x))), more = (g) => E.sum(g.filter((a) => star(a) && cost(a.p)).map((a) => Math.max(0, cost(a.p) - Math.max(0, E.dvWith(a.p, E.tradeL(L)))))), dear = (g, r, gain) => !g.some(star) || (val(r, L) >= Math.max(1.1 * val(g, L), val(g, L) + more(g)) - 1e-9 && val(r, LL) >= val(g, LL) - 1e-9 && gain >= 1);
const may = (d, me) => !d.g.some((a) => fresh(a, me) || back(a, me, d.t)) && !d.r.some((a) => fresh(a, d.t) || back(a, d.t, me)) && dear(d.g, d.r, d.mine.total) && dear(d.r, d.g, d.theirs.total), rank = (d, aim) => d.s - late(d, aim);
// what stands after the others, and only in a list of five or fewer: 100 with one of mine who is probably not for sale, 50 with one of theirs, 60 for the deals below
const best1 = (l) => l.reduce((a, b) => (b.v > a.v ? b : a)), noOdds = () => E.nextOnly() || !!DP.early(0), late = (d, aim) => (d.g.some(star) ? 100 : 0) + (d.r.some(star) ? 50 : 0) + (why(d, aim).length ? 60 : 0);
// - a team that isn't contending gets mostly players of 28 and up (by trade value): nothing else but picks worth less, or for its own player under 28, signed past this season and 3 years younger
const tooSoon = (t, l, g) => { if (noOdds() || E.contention()[t].tier !== 'out') return false; const P = l.filter((a) => a.p), O = P.filter((a) => U.ageNow(a.p) >= 28), v = (x) => E.sum(x.map((a) => E.assetValue(a.asset, L))), x = best1(g).p; if (!O.length || v(O) <= v(l) - v(O)) return false;
  return P.length === O.length || (!!x && U.ageNow(x) < 28 && !DP.pendingUFA(x) && U.ageNow(best1(O).p) >= U.ageNow(x) + 3); };
// - a team in the race gives a player who plays for a prospect or a pick, and loses 0.3 category wins or more this season (its own idea when it asks to build for later)
const inLine = (a) => !!a.p && !!a.p.r && E.seasonWar(a.p) > 0, sellsNow = (t, u, l, g) => !noOdds() && inIt(t) && u.g0 <= -0.3 && inLine(best1(g)) && !inLine(best1(l));
// - a first-round pick each way with nobody but prospects on minors contracts beside them (when picks are asked for they are there)
const R1s = (l) => l.filter((a) => a.pk && String(a.pk.round) === '1').length, swap1 = (d) => R1s(d.g) > 0 && R1s(d.r) > 0 && !d.g.concat(d.r).some((a) => a.p && a.p.ct !== 'MNR');
//   (help in one category asked for: only the other team's reasons count)
let ME = '', WANT = ''; const inCat = () => WANT.indexOf('cat:') === 0, why = (d, aim) => [(!inCat() && tooSoon(ME, d.r, d.g)) || tooSoon(d.t, d.g, d.r) ? 'mostly players of 28 and up for a team that isn\'t contending' : '', (aim !== 'later' && !inCat() && sellsNow(ME, d.mine, d.r, d.g)) || sellsNow(d.t, d.theirs, d.g, d.r) ? 'a team in the race sells' : '', WANT !== 'pick' && !inCat() && swap1(d) ? 'a first for a first' : ''].filter(Boolean);
// to build for later: a deal brings something of what was asked for that is there after this season, and not mostly players of 28 and up to a team that isn't contending
const lasts = (d, me, wanted) => d.r.some((a) => (!wanted || wanted(a)) && (!!a.pk || !DP.pendingUFA(a.p))) && !tooSoon(me, d.r, d.g);
// a team in the race for the playoffs (a contender, or in the mix at 60% or more) loses at most 1.5 category wins this season, unless it asked to build for later
const inIt = (t) => { const c = E.contention()[t]; return c.tier === 'contender' || (c.tier === 'bubble' && c.po >= 0.6); }, stays = (d, me, aim) => E.nextOnly() || !!DP.early(0) || ((aim === 'later' || d.mine.g0 >= -1.5 || !inIt(me)) && (d.theirs.g0 >= -1.5 || !inIt(d.t)));
const txt = (d) => d.t + ': ' + d.r.map((a) => a.k).join('+') + ' for ' + d.g.map((a) => a.k).join('+');
(async () => {
  let deals = 0, nCat = 0, nCatLate = 0, nPk = 0; const nLate = {};
  // the page's words about it name what the rule leaves alone (a list with six other ideas had Eberle and a first for a first, under "only when there are fewer than 5")
  for (const f of ['pages-dealkit.js', 'pages-about.js']) ok(/a first-round pick for a first-round pick with nobody but prospects beside them,/i.test(require('fs').readFileSync(require('path').join(__dirname, '../../assets/js', f), 'utf8')), f + ': which firsts for firsts come last');
  const H = DP.tradesWithPick(); ok([[1, 8, 'One of these has a draft pick in it, '], [1, 1, 'This one has a draft pick in it, '], [4, 8, '4 of these have a draft pick in them, '], [3, 3, 'All of these have a draft pick in them, ']].every((x) => DP.pickSay(x[0], x[1], H).indexOf(x[2]) === 0), 'how many have a draft pick in them: one, some, all');
  { let n1 = 0; for (const t of DP.league.trades) for (const m of t.moves) if (m.kind === 'pick') { n1++; break; } ok(H.n === n1 && H.of === DP.league.trades.length && H.usual === (H.of >= 10 && 2 * n1 > H.of), `trades with a draft pick in them: ${H.n} of ${H.of}`); }
  // how often two teams have dealt: every pair, counted by the pairs in each trade's moves
  { const w = {}, all = {}, bad = [], T = DP.league.trades; for (const t of T) { const ps = new Set(), ts = new Set(); for (const m of t.moves) { ps.add([m.from, m.to].sort().join()); ts.add(m.from).add(m.to); } ps.forEach((p) => { w[p] = (w[p] || 0) + 1; }); ts.forEach((x) => { all[x] = (all[x] || 0) + 1; }); }
    for (const a of E.teams) for (const b of E.teams) if (a !== b) { const o = DP.dealt(a, b), us = w[[a, b].sort().join()] || 0, h = DP.dealtText(a, b).replace(/<[^>]+>/g, ''); if (o.us !== us || o.all !== (all[b] || 0) || o.of !== T.length || (T.length >= 10 && h !== (us ? `${us} trade${us > 1 ? 's' : ''} with you` : !all[b] ? 'no trade on file' : all[b] > 1 ? `${all[b]} trades, none with you` : '1 trade, not with you'))) bad.push([a, b, o, us, h]); }
    ok(!bad.length, 'how often two teams have dealt, all pairs: ' + JSON.stringify(bad.slice(0, 3))); }
  for (const me of teams) {
    ME = me;
    const S = await new Promise((r) => DP.dealSearch(me, { then: r })), D = DP.dealPick(S, { n: 8 });
    { const D2 = await new Promise((r) => DP.dealPick(S, { n: 8 }, r)); ok(JSON.stringify(D2.map((d) => [d.t, d.s, d.g.map((a) => a.k), d.r.map((a) => a.k)])) === JSON.stringify(D.map((d) => [d.t, d.s, d.g.map((a) => a.k), d.r.map((a) => a.k)])), `${me}: worked out in slices, the same deals`); }
    deals += D.length;
    const nT = {}, nR = {};
    D.forEach((d) => {
      const vg = E.sum(d.g.map((a) => E.assetValue(a.asset, L))), vr = E.sum(d.r.map((a) => E.assetValue(a.asset, L)));
      ok(gap(vg, vr) <= 0.1501, `${me} ${txt(d)}: fair by trade value (${vg.toFixed(1)} for ${vr.toFixed(1)})`);
      ok(gap(E.sum(d.g.map((a) => E.assetValue(a.asset, LL))), E.sum(d.r.map((a) => E.assetValue(a.asset, LL)))) <= 0.2501, `${me} ${txt(d)}: fair on the league's lens`);
      { const weeks = (p) => !p.inj || !(/OUT|IR|Injured/i.test(p.inj[0]) || p.inj[4] || /Week-to-week|Months|Season/.test(p.inj[2])) ? 0 : ({ Season: 99, Months: 8, 'Week-to-week': 2 })[p.inj[2]] || 1, long = (l) => l.length && l.every((a) => a.kind === 'player' && weeks(a.p) > 1), well = (l) => l.some((a) => a.kind === 'player' && weeks(a.p) <= 1);
        ok(E.lockWeek() === null || !((long(d.r) && well(d.g)) || (long(d.g) && well(d.r))), `${me} ${txt(d)}: no healthy player for only injured ones`); }
      ok(may(d, me), `${me} ${txt(d)}: nobody who just came by trade, nobody back where he came from, and nobody who is probably not for sale for less than an offer his team can't refuse`);
      ok(stays(d, me, ''), `${me} ${txt(d)}: no team in the race loses much this season (${d.mine.g0.toFixed(1)} / ${d.theirs.g0.toFixed(1)} category wins)`);
      const u = E.tradeUse(d.moves, L);
      ok(Math.abs(u[me].total - d.mine.total) < 1e-9 && u[me].total > 0.2 && u[d.t].total > 0.1, `${me} ${txt(d)}: helps both, by the Trade Machine's own numbers`);
      ok(d.g.every((a) => a.kind === 'pick' ? a.pk.owner === me : a.p.gm === me) && d.r.every((a) => a.kind === 'pick' ? a.pk.owner === d.t : a.p.gm === d.t), `${me} ${txt(d)}: each side owns what it sends`);
      const ros = E.applyMoves(d.moves.filter((m) => m.asset.kind === 'player').map((m) => ({ id: m.asset.p.id, to: m.to })));
      [me, d.t].forEach((t) => { const c = capOn(t, ros[t]), was = capOn(t).low;
        ok(c.space >= (E.nextOnly() ? Math.min(0, was) : 0) - 0.0005, `${me} ${txt(d)}: ${t} under the cap on the day`); ok(c.low >= Math.min(0, was) - 0.001, `${me} ${txt(d)}: ${t} not worse off once its injured players are back (${was.toFixed(2)} to ${c.low.toFixed(2)})`); });
      nT[d.t] = (nT[d.t] || 0) + 1; const top = d.r.slice().sort((a, b) => b.v - a.v)[0].k; ok(!nR[top], `${me}: ${top} is the target once`); nR[top] = 1;
      const w = DP.dealWhy(d, me); ok(!/undefined|NaN|\+-|better now \([-−]/.test(w.mine + w.theirs), `${me} ${txt(d)}: readable reasons (${w.mine} / ${w.theirs})`);
      ok([[me, w.mine], [d.t, w.theirs]].every((x) => !/title race/.test(x[1]) || E.contention()[x[0]].tier === 'contender'), `${me} ${txt(d)}: "a team in the title race" is said of a Contender only (${w.mine} / ${w.theirs})`);
    });
    ok(Object.keys(nT).every((t) => nT[t] <= 2), `${me}: at most two deals with one team`);
    { // as this league trades: when most of its trades have a draft pick in them, half of the list does, or every deal that could still be listed; the best deal stays first
      const pk = (d) => d.g.concat(d.r).some((a) => a.kind === 'pick'), top = (l) => l.slice().sort((a, b) => b.v - a.v)[0].k, ok1 = S.all.filter((d) => d.ok && may(d, me) && stays(d, me, '')).sort((a, b) => rank(b) - rank(a)), nG = {}; D.forEach((d) => { nG[top(d.g)] = (nG[top(d.g)] || 0) + 1; });
      const room = ok1.filter((d) => pk(d) && D.indexOf(d) < 0 && (nT[d.t] || 0) < 2 && (nG[top(d.g)] || 0) < 2 && !nR[top(d.r)] && !late(d, '') && !D.some((x) => x.t === d.t && top(x.g) === top(d.g)) && !d.g.some((a) => D.filter((x) => x.g.some((b) => b.k === a.k)).length >= 3) && ok1.find((x) => top(x.r) === top(d.r)).mine.total - d.mine.total < 0.5); nPk += D.filter(pk).length;
      const inFor = (d) => !pk(d) && ok1.some((x) => pk(x) && top(x.r) === top(d.r) && d.mine.total - x.mine.total >= 0.5), fine = D.filter((d) => pk(d) || inFor(d)).length;   // (or one without, at a clearly better price for the same player)
      ok(!H.usual || fine >= D.length / 2 || !room.length, `${me}: half of the deals have a draft pick in them (${D.filter(pk).length} of ${D.length}, ${room.length} more there: ${room.slice(0, 2).map(txt).join('; ')})`); ok(!D.length || (D[0] === ok1[0] && D.every((d, i) => !i || rank(d) <= rank(D[i - 1]) + 1e-9)), `${me}: the best deal first, then in order`); ok1.forEach((d) => why(d, '').concat(d.r.some(star) ? 'one of theirs who is probably not for sale' : []).forEach((w) => { nLate[w] = (nLate[w] || 0) + 1; })); }
    // what an experienced manager wouldn't send: such deals only fill a list up to five; a piece of mine goes to one team once and is in three deals at most, unless that would leave fewer than five.
    // And no list is short for it: five deals or more, or not one is left that the older limits (a target once, a team and my best piece twice) would let in
    { const top = (l) => best1(l).k, bad = [], short = [], same = [], order = [], gone = [];
      ['', 'F', 'D', 'G', 'young', 'pick'].forEach((want) => ['', 'now', 'later'].forEach((aim) => { WANT = want; const N = !want && !aim ? D : DP.dealPick(S, { n: 8, want, aim }), nm = `${want || 'any'}/${aim || 'any'}`, cnt = (f) => { const o = {}; N.forEach((d) => [].concat(f(d)).forEach((k) => { o[k] = (o[k] || 0) + 1; })); return o; }, cT = cnt((d) => d.t), cG = cnt((d) => top(d.g)), cR = cnt((d) => top(d.r));
        if (N.length > 5) { N.filter((d) => late(d, aim)).forEach((d) => bad.push(nm + ' ' + txt(d) + ': ' + (why(d, aim).join() || 'probably not for sale'))); const x = Object.values(cnt((d) => d.t + ' ' + top(d.g))), y = Object.values(cnt((d) => d.g.map((a) => a.k))); if (Math.max(...x) > 1 || Math.max(...y) > 3) same.push(nm + ' ' + N.map(txt).join('; ')); }
        const asked = (a) => !want || (want === 'pick' ? !!a.pk : !!a.p && (want === 'young' ? a.p.age !== null && a.p.age <= 23 : a.p.slot === want || (!!a.p.fd && want !== 'G'))); if (aim === 'later') N.filter((d) => !lasts(d, me, asked)).forEach((d) => gone.push(nm + ' ' + txt(d)));
        const fits = (d) => (aim !== 'now' || d.mine.g0 >= 0.5) && (aim !== 'later' || (d.mine.later >= 0.3 && lasts(d, me, asked))) && (!want || d.r.some((a) => want === 'pick' ? !!a.pk : !!a.p && (want === 'young' ? a.p.age !== null && a.p.age <= 23 : (a.p.slot === want || (a.p.fd && want !== 'G')) && (aim !== 'now' || E.useValue(me, [a.p], [], S.L).g0 >= 0.2))));
        const F = S.all.filter((d) => d.ok && may(d, me) && stays(d, me, aim) && fits(d)), first = Math.max(...F.map((d) => rank(d, aim))); if (N.length !== 0 && (rank(N[0], aim) < first - 1e-9 || N.some((d, i) => i && rank(d, aim) > rank(N[i - 1], aim) + 1e-9))) order.push(nm);
        if (N.length < 5) { const more = F.filter((d) => (cT[d.t] || 0) < 2 && (cG[top(d.g)] || 0) < 2 && !cR[top(d.r)]); more.filter((d) => !S.all.some((x) => x !== d && x.ok && top(x.r) === top(d.r) && x.mine.total - d.mine.total >= 0.5)).slice(0, 1).forEach((d) => short.push(`${nm}: ${N.length}, without ${txt(d)}`)); } })); WANT = '';
      ok(!bad.length, `${me}: no deal nobody would send while there are five others (${bad.slice(0, 3).join('; ')})`); ok(!gone.length, `${me}: "build for later" brings what is there later (${gone.slice(0, 2).join('; ')})`); ok(!same.length, `${me}: a piece of mine to a team once, and in three deals at most (${same[0]})`); ok(!order.length, `${me}: every choice has its best deal first, then in order (${order.join(', ')})`); ok(!short.length, `${me}: a list under five has everything there is (${short.slice(0, 3).join('; ')})`); }
    // a player to get stands there at his best price (the first of his deals), or one hardly worse: not at a worse one because the best asks for a
    // piece that is in two deals already, or has no draft pick in it. And still no list of one piece
    { const top = (l) => l.slice().sort((a, b) => b.v - a.v)[0].k;
      [['', (d) => true], ['now', (d) => d.mine.g0 >= 0.5], ['later', (d) => d.mine.later >= 0.3 && lasts(d, me)]].forEach(([aim, fits]) => {
        const N = aim ? DP.dealPick(S, { n: 8, aim }) : D, all1 = S.all.filter((d) => d.ok && may(d, me) && stays(d, me, aim) && fits(d)).sort((a, b) => rank(b, aim) - rank(a, aim)), nP = {}; N.forEach((d) => { nP[top(d.g)] = (nP[top(d.g)] || 0) + 1; });
        const bad = N.map((d) => [d, all1.find((x) => top(x.r) === top(d.r))]).filter(([d, b]) => b.mine.total - d.mine.total >= 0.5); ok(!bad.length, `${me}/${aim || 'any'}: every target at his best price (${bad.map(([d, b]) => txt(d) + ', but ' + txt(b)).join('; ')})`);
        ok(Object.values(nP).every((x) => x <= 4), `${me}/${aim || 'any'}: not one piece over and over (${JSON.stringify(nP)})`); }); }
    if (D.length) {
      const k = D[0].g[0].k; ok(DP.dealPick(S, { n: 8, keep: { [k]: 1 } }).every((d) => d.g.every((a) => a.k !== k)), `${me}: a player not on offer stays out`);
    }
    // "Anything" has whatever a narrower choice finds: its best deal is at least as good, and a list with room left has them all
    ['', 'F', 'D', 'G', 'young', 'pick'].forEach((want) => ['', 'now', 'later'].forEach((aim) => { const N = DP.dealPick(S, { n: 8, want, aim }), A = aim && !want ? D : DP.dealPick(S, { n: 8, aim });
      // (what "build for later" may bring and the plain list may not, a team in the race losing this season, isn't held against the plain list: two teams at 79% to make the playoffs failed here on December 21, 2026.
      // Nor is a target that stands in the wider list at a price clearly better for me)
      const N1 = (aim && !want ? N.filter((d) => stays(d, me, '') && !late(d, '')) : N)[0], T1 = N1 && best1(N1.r).k;
      ok(!N1 || (A.length && rank(A[0], aim) >= rank(N1, aim) - 1e-9) || A.some((d) => best1(d.r).k === T1 && d.mine.total - N1.mine.total >= 0.5), `${me}: "Anything" is never behind ${want || 'any'}/${aim || 'any'} (${A.length ? rank(A[0], aim).toFixed(2) : 'none'} against ${N1 ? rank(N1, aim).toFixed(2) : 'none'})`); }));
    ok(DP.dealPick(S, { n: 5, want: 'D' }).every((d) => d.r.some((a) => a.kind === 'player' && (a.p.slot === 'D' || a.p.fd))), `${me}: looking for a defenseman finds one in every deal`);
    ok(DP.dealPick(S, { n: 5, want: 'pick' }).every((d) => d.r.some((a) => a.kind === 'pick')), `${me}: looking for picks`);
    E.CATS.forEach((c, i) => { WANT = 'cat:' + c.k; const N = DP.dealPick(S, { n: 8, want: WANT }), lt = N.map((d) => late(d, '')), g = N.map((d) => E.gain(me, d.r.filter((a) => a.kind === 'player').map((a) => a.p), d.g.filter((a) => a.kind === 'player').map((a) => a.p)).byCat[i]);
      nCat += N.length; ok(g.every((x, j) => x > 0.15 && (!j || lt[j] > lt[j - 1] || (lt[j] === lt[j - 1] && x <= g[j - 1] + 1e-9))) && (!N.length || D.length > 0), `${me}: help in ${c.l}, the most first (${g.map((x) => x.toFixed(2)).join(', ')})`);
      // (somebody probably not for sale, or little in it for the other team: after those, and in no list of more than five)
      ok(N.length <= 5 || lt.every((x) => !x), `${me}: help in ${c.l}, nothing nobody would send while there are five others (${N.filter((d) => late(d, '')).slice(0, 2).map(txt).join('; ')})`); if (lt.some(Boolean)) nCatLate++; }); WANT = '';
    ok(DP.dealPick(S, { n: 5, aim: 'now' }).every((d) => d.mine.g0 >= 0.5), `${me}: "win more this season" gains category wins this season`);
    // ... and its reason says so, whatever the rest is ("a small gain over the seasons ahead" stood alone over +1.0 category wins this season)
    if (!E.nextOnly()) { const B = ['', 'D'].flatMap((want) => DP.dealPick(S, { n: 8, want, aim: 'now' })).map((d) => DP.dealWhy(d, me).mine).filter((w) => !/better now \(|category wins the rest of this season|about as good now/.test(w)); ok(!B.length, `${me}: "win more this season": the reason names this season (${B[0]})`); }
    ['F', 'D', 'G'].forEach((want) => ok(DP.dealPick(S, { n: 200, want, aim: 'now' }).every((d) => d.r.some((a) => a.kind === 'player' && (a.p.slot === want || (a.p.fd && want !== 'G')) && E.useValue(me, [a.p], [], S.L).g0 >= 0.2)), `${me}: a ${want} to win more this season is one who helps this season`));
    ok(DP.dealPick(S, { n: 5, aim: 'later' }).every((d) => d.mine.later >= 0.3), `${me}: "build for later" gains later`);
  }
  { // the two rules by themselves, on made-up trades: a team's best piece in a deal came by trade today, in a trade the live feed saw, three weeks ago, last season
    const list = async (t) => DP.dealPick(await new Promise((r) => DP.dealSearch(t, { then: r })), { n: 60 }), gives = (D, p) => D.filter((d) => d.g.some((a) => a.p === p)), T0 = DP.league.trades, day = (n) => new Date(Date.parse(U.today()) - n * DAY).toISOString().slice(0, 10); let n1 = 0;
    for (const me of teams.slice(0, 5)) {
      const D = await list(me), p = (D.flatMap((d) => d.g).find((a) => a.kind === 'player' && !cameTo(a.p.id, me) && new Set(gives(D, a.p).map((d) => d.t)).size > 1) || {}).p;   // (with two teams or more: one of them becomes the team that sent him)
      if (!p) continue; const from = gives(D, p)[0].t; n1++;
      const on = async (d, live) => { DP.league.trades = [Object.assign({ date: d, teams: [from, me], moves: [{ from, to: me, kind: 'player', id: p.id, label: p.n }] }, live ? { live: 1 } : {})].concat(T0); return gives(await list(me), p); };
      const now = await on(day(0)), was = [DP.justGot(p), DP.cameText(p)], live = await on(day(1), 1), w20 = await on(day(20)), w21 = await on(day(21)), said = DP.cameText(p), old = await on((E.Y0 - 1) + '-11-01'), none = DP.cameText(p); DP.league.trades = T0;
      ok(!now.length && !live.length && !w20.length && was[0].from === from && was[0].d === day(0), `${me}: ${p.n}, got by trade today, yesterday or 20 days ago, is not offered`);
      ok(w21.length && w21.every((d) => d.t !== from) && old.some((d) => d.t === from), `${me}: ${p.n}, three weeks after the trade, is offered again, to ${from} not before next season`);
      ok(was[1].includes(' came by trade on ') && was[1].includes(U.esc(U.teamName(from))) && said && !none, `${me}: a search for ${p.n} says when he came (${was[1]})`);
      const tag = DP.notes.tag, st = DP.state.team; DP.league.trades = [{ date: day(0), teams: [from, me], moves: [{ from, to: me, kind: 'player', id: p.id }] }].concat(T0); DP.notes.tag = (q) => (q === p ? 'shop' : ''); DP.state.team = me;
      const shop = gives(await list(me), p); DP.notes.tag = tag; DP.state.team = st; DP.league.trades = T0; ok(shop.length && shop.every((d) => d.t !== from), `${me}: marked "Would trade" ${p.n} is offered all the same, not to ${from}`);
      const line = DP.leftNew([p], 2).replace(/<[^>]+>/g, ''); ok(/^Left out: /.test(line) && line.includes(p.n) && / and 2 players other teams got by trade in the last three weeks\.$/.test(line), `${me}: the line (${line})`);
    }
    ok(n1 || teams.length < 5, 'somebody to try the rules on'); ok(DP.leftNew([], 0) === '', 'nobody left out: no line');
    ok(E.P.filter((p) => p.gm).every((p) => DP.core(p) === !!star({ kind: 'player', p })), 'who is probably not for sale'); ok(E.P.filter((p) => p.gm && DP.core(p)).every((p) => { const t = DP.holdSay(p); return t && !/undefined|NaN/.test(t) && kid(p) === /under team control/.test(t) && !!cost(p) === / for him\b.* on /.test(t); }), 'and each with the reason'); ok(DP.noRefuse([10, 11], [10, 10], 1) && !DP.noRefuse([10, 10.9], [10, 10], 3) && !DP.noRefuse([10, 11.5], [10, 9.9], 3) && !DP.noRefuse([10, 11.5], null, 0.9) && DP.noRefuse([10, 11.5], null, 1), 'an offer you can\'t refuse: a tenth more by trade value, no less by the league\'s prices, a category win better off');
  }
  ok(deals > 0 || teams.length < 3, 'deals exist somewhere in the league'); ok(nCat > 0 || teams.length < 3, 'and some of them help in a category');
  // a team whose injured players will put it over the cap, deal or no deal: the ones that don't make that worse stay
  const hurt = E.nextOnly() ? null : teams.slice(0, -1).map((t) => ({ t, c: E.capWithIR(t) })).filter((x) => x.c.back.length && x.c.space - x.c.low >= 2).sort((a, b) => (b.c.space - b.c.low) - (a.c.space - a.c.low))[0];
  if (hurt) {
    const adj = DP.league.capAdj = DP.league.capAdj || {}, was = adj[hurt.t]; adj[hurt.t] = ((was || []).length ? was.slice() : E.YEARS.map(() => 0)); adj[hurt.t][0] = (adj[hurt.t][0] || 0) - hurt.c.low - 1;   // $1M short once they are back
    const S = await new Promise((r) => DP.dealSearch(hurt.t, { then: r })), D = DP.dealPick(S, { n: 8 }), swap = DP.tradeCap(hurt.t, [], []);
    ok(Math.abs(swap.low + 1) < 0.001 && swap.space >= 0 && swap.ok && swap.still, `${hurt.t} $1M over once its injured players are back: a deal that changes nothing is fine`);
    ok(D.length > 0 && D.every((d) => d.capMe.low >= -1.001), `${hurt.t}: and it still finds deals (${D.length})`);
    ok(!DP.tradeCap(hurt.t, [Object.assign({}, E.rosters[E.teams.find((t) => t !== hurt.t)].find((p) => p.fs === 'A' && p.cy[0] >= 1))], []).ok, `${hurt.t}: one that makes it worse is out`);
    if (was) adj[hurt.t] = was; else delete adj[hurt.t];
  }
  // once only next season's cap counts: a team already over it (contracts signed at an auction) isn't left without a single deal
  {
    const t = teams[0], other = E.teams.find((u) => u !== t), next = E.nextOnly, p = E.rosters[t].find((q) => q.cy[1] > 0), was = p.cy; E.nextOnly = () => true;
    p.cy = was.slice(); p.cy[1] += E.teamCap(t)[1].space + 1; const y = E.rosters[other].find((q) => q.cy[1] >= 1), same = DP.tradeCap(t, [], []), less = DP.tradeCap(t, [], [p]), more = DP.tradeCap(t, [y], []);
    ok(same.y === 1 && Math.abs(same.space + 1) < 0.001 && same.ok && same.still && less.ok && !less.still && !more.ok, `${t} $1M over next season's cap: only a deal that makes it worse is out (${[same, less, more].map((c) => c.ok + ' ' + c.space.toFixed(2)).join(', ')})`);
    const D = DP.dealPick(await new Promise((r) => DP.dealSearch(t, { then: r })), { n: 8 }), still = D.filter((d) => d.capMe.still);
    ok(D.length > 0 && D.every((d) => d.capMe.low >= -1.001), `${t}: and it still finds deals (${D.length}, ${still.length} of them still over)`);
    p.cy = was; E.nextOnly = next;
  }
  // "Balance it" under a deal in the Trade Machine: no piece it names, alone or two together, puts a team over the cap that was under it ("The closest
  // is Evan Bouchard + Will Cuylle" did). One team's best players for another's lesser ones, every pair of teams
  {
    const ph = U.parseHash, LT = E.tradeL(L), top = (t) => E.rosters[t].filter((p) => p.r).sort((a, b) => E.dvWith(b, LT) - E.dvWith(a, LT)), bad = [], dumb = [], no = (p, to) => star({ kind: 'player', p }) ? 'probably not for sale' : !noOdds() && E.contention()[to].tier === 'out' && (U.ageNow(p) >= 28 || DP.pendingUFA(p)) ? 'too old, or gone after this season' : ''; let links = 0, two = 0, nOnly = 0, nCo = 0, nCoOnly = 0, nNone = 0, nMore = 0, nCoTwo = 0; const untrue = []; U.parseHash = () => ({ q: {} });
    try { E.teams.forEach((a) => E.teams.forEach((b) => { if (a !== b) [[0, 5], [1, 7], [2, 12]].forEach(([i, j]) => {
      const x = top(a)[i], y = top(b)[j]; if (!x || !y) return; const mv = [{ asset: { kind: 'player', p: x }, from: a, to: b }, { asset: { kind: 'player', p: y }, from: b, to: a }], v = E.tradeValue(mv, LT);
      const bal = DP._balancer([a, b], mv, LT, v[a].in, v[b].in), only = /and that is probably not a thing: /.test(bal); nOnly += only;
      for (const m of bal.matchAll(/a=([^"&]+)/g)) {
        const P = decodeURIComponent(m[1]).split('|').slice(2).map((z) => /^p:(.*)>(.*)$/.exec(z)).filter(Boolean); if (!P.length) continue; links++; two += P.length > 1; const to = P[0][2], got = P.map((z) => E.byId[z[1]]), gets = to === a ? y : x, gives = to === a ? x : y;
        if (DP.tradeCap(to, [gets], [gives]).ok && !DP.tradeCap(to, [gets].concat(got), [gives]).ok) bad.push(`${to}: ${got.map((p) => p.n).join(' + ')} on top of ${gets.n} for ${gives.n}`);
        if (!only) got.filter((p) => no(p, to)).forEach((p) => dumb.push(`${p.n} to ${to} (${no(p, to)}) on top of ${gets.n} for ${gives.n}`));
      }
      // "nothing Milwaukee has closes the gap, alone or in twos" and "only Logan Cooley would make this a gain" are only said when that is so: the others who would are named as left out
      // (what fits the cap is the page's own rule, capRoom: a team that is over it with the deal as it stands may stay so, not get worse. By the rule for a whole deal,
      // not worse than without it, a pair fitted on December 23, 2026 that the page rightly left out: CGN gets $3.65M of room out of the deal, is under the cap with it, and over it again with Will Cuylle)
      const V = (p) => E.dvWith(p, LT), more = v[a].in > v[b].in ? a : b, less = more === a ? b : a, worse = (t, inn, out, more) => { const c0 = DP.tradeCap(t, inn, out), c1 = more(t); return c1.space < Math.min(0, c0.space) - 0.0005 || c1.low < Math.min(0, c0.low) - 0.0005; },
        fitsIn = (from, to, ps) => { const [g, s] = from === a ? [y, x] : [x, y]; return !worse(to, [s], [g], (t) => DP.tradeCap(t, [s].concat(ps), [g])) && !worse(from, [g], [s], (t) => DP.tradeCap(t, [g], [s].concat(ps))); }, free = (from, to) => E.rosters[from].filter((p) => p !== x && p !== y && V(p) > 0.3 && !DP.justGot(p) && !DP.sentBack(p, to));
      if (/<b>Balance it:<\/b> nothing /.test(bal)) { nNone++; const F = free(more, less), h = F.find((p) => no(p, less) && F.some((q) => q !== p && Math.abs(DP._lean(v[less].in + V(p) + V(q), v[more].in)) < 0.099 && fitsIn(more, less, [p, q]))); if (h && !/ft out: [^.]*(probably not for sale|isn't contending)/.test(bal)) untrue.push(`${h.n} and another of ${more} close it: ${bal.replace(/<[^>]+>/g, '')}`); }
      // the counteroffer keeps to the same rules, and says it when only such a piece would do
      if (i === 1) { const h = DP._counterOffer([a, b], mv, LT, E.tradeUse(mv, LT)), one = /<b>Counteroffer:<\/b> only /.test(h), Q = [...h.matchAll(/a=([^"&]+)/g)].map((m) => decodeURIComponent(m[1]).split('|').slice(2)), P = Q.filter((z) => z.length === 1).map((z) => /^p:(.*)>(.*)$/.exec(z[0])).filter(Boolean); if (h) nCo++; const G = [...h.matchAll(/\([^()\/]+ \/ ([^()]+)\)<\/span>/g)].map((m) => +m[1].replace('−', '-')).slice(one ? 1 : 0); if (Q.length > +one && !G.length || G.some((g) => !isFinite(g)) || (G[0] > -0.45 && G.some((g) => g < -0.55))) dumb.push('a loss beside a deal that suits both: ' + G.join(', ')); if (one) { nCoOnly++; if (!/that is probably not a thing: [^.\s]/.test(h)) dumb.push('no reason: ' + h.slice(0, 200)); }
        if (one && P.length) { const to = P[0][2], from = to === a ? b : a, use = E.tradeUse(mv, LT), lose = -use[to].total, W = free(from, to).filter((p) => (p.r || p.ct === 'MNR') && V(p) <= lose * 3 + 2 && no(p, to)).filter((p) => { const u = E.tradeUse(mv.concat([{ asset: { kind: 'player', p }, from, to }]), LT); return u[to].total >= 0.31 && u[from].total >= 0.01 - lose && fitsIn(from, to, [p]); }); if (W.length > 1) { nMore++; if (!/The same goes for /.test(h)) untrue.push(`${W.map((p) => p.n).join(', ')}: ${h.replace(/<[^>]+>/g, '').slice(0, 160)}`); } }
        if (P.length && one !== !!no(E.byId[P[0][1]], P[0][2])) dumb.push(`counteroffer ${a}/${b}: ${h.replace(/<[^>]+>/g, '').slice(0, 160)}`); if (!one) P.filter((z) => no(E.byId[z[1]], z[2])).forEach((z) => dumb.push(`counteroffer: ${E.byId[z[1]].n} to ${z[2]}`));
        // two pieces only when no single one does it (or only one that is probably not for sale): each may be named, both count, and the caps hold
        Q.filter((z) => z.length > 1).forEach((z) => { nCoTwo++; const A = z.map((c) => { const m = /^([pk]):(.*)>(.*)$/.exec(c), p = m[1] === 'p' ? E.byId[m[2]] : null; return { from: p ? p.gm : E.pickByKey(m[2]).owner, to: m[3], asset: p ? { kind: 'player', p } : { kind: 'pick', pk: E.pickByKey(m[2]) } }; }), to = A[0].to, u = (l) => E.tradeUse(mv.concat(l), LT)[to].total, both = u(A), say = `two together: ${A.map((x) => (x.asset.p || { n: 'a pick' }).n).join(' + ')} to ${to}: `, ps = A.map((x) => x.asset.p).filter(Boolean);
          if (Q.some((y) => y.length === 1) !== one || z.length > 2 || z[0] === z[1]) dumb.push(say + 'beside a single one'); if (both < 0.29 || A.some((x) => u([x]) >= 0.3 || both - u([x]) < 0.14)) dumb.push(say + 'one of them doesn\'t count'); ps.filter((p) => no(p, to)).forEach((p) => dumb.push(say + no(p, to)));
          const gets = to === a ? y : x, gives = to === a ? x : y; if (ps.length && DP.tradeCap(to, [gets], [gives]).ok && !DP.tradeCap(to, [gets].concat(ps), [gives]).ok) bad.push(say + 'over the cap'); }); }
      }); })); } finally { U.parseHash = ph; }
    ok(links > 100 && two > 5 && !bad.length, `Balance it: ${links} offers (${two} of two players), ${bad.length} over the cap: ${bad.slice(0, 3).join('; ')}`);
    // "Bethesda Bullies adds Ryan Leonard": half of the pieces both lines named were players nobody sells, or 30-year-olds for a team starting over
    ok(!dumb.length && nCo > 5 && nCoTwo > 5, `Balance it and counteroffers: nobody who is probably not for sale and nobody too old for a team that isn't contending, unless it says so (${nOnly} and ${nCoOnly} of ${nCo} say so; ${nCoTwo} times two pieces together): ${dumb.slice(0, 3).join('; ')}`);
    // (5, 9 and 16 of the second kind on three nights in December 2026)
    ok(!untrue.length && nNone > 5 && nMore > 0, `"nothing closes the gap" (${nNone}) and "only he would" (${nMore} where others would too) are so, or say who was left out: ${untrue.length} aren't: ${untrue.slice(0, 2).join('; ')}`);
  }
  console.log(`${n - fails}/${n} checks passed (${deals} deals, ${nPk} with a draft pick; held back: ${Object.keys(nLate).map((k) => nLate[k] + ' ' + k).join(', ')})`); process.exit(fails ? 1 : 0);
})();
