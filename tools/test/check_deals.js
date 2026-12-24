// The Trade Finder's "Search every team" (assets/js/pages-dealkit.js): every deal it lists is fair, legal and good for both
// sides by the same functions the Trade Machine uses, and the filters do what they say. About 20 s for all 14 teams.
//   node tools/test/check_deals.js [TEAM ...]
const load = require('./load.js');
global.document = { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, createElement() { return { getContext() { return null; } }; }, head: { appendChild() {} }, documentElement: { dataset: {} } };
load(['data/league.js', 'data/prospects.js', 'assets/js/engine.js', 'assets/js/util.js', 'assets/js/charts.js', 'assets/js/ui.js', 'assets/js/dash.js', 'assets/js/pages-overview.js', 'assets/js/pages-season.js', 'assets/js/pages-trade.js', 'assets/js/pages-dealkit.js']);
const E = DP.E; E.init(); DP.state = DP.state || {};
let n = 0, fails = 0; const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } };
const L = E.LENS_MODEL, LL = E.fitLeagueLens(), gap = (a, b) => Math.abs(a - b) / Math.max(a, b, 1e-9);
const teams = process.argv.slice(2).length ? process.argv.slice(2) : E.teams;
const txt = (d) => d.t + ': ' + d.r.map((a) => a.k).join('+') + ' for ' + d.g.map((a) => a.k).join('+');
(async () => {
  let deals = 0, nCat = 0, nPk = 0;
  const H = DP.tradesWithPick(); { let n1 = 0; for (const t of DP.league.trades) for (const m of t.moves) if (m.kind === 'pick') { n1++; break; } ok(H.n === n1 && H.of === DP.league.trades.length && H.usual === (H.of >= 10 && 2 * n1 > H.of), `trades with a draft pick in them: ${H.n} of ${H.of}`); }
  // how often two teams have dealt: every pair, counted by the pairs in each trade's moves
  { const w = {}, all = {}, bad = [], T = DP.league.trades; for (const t of T) { const ps = new Set(), ts = new Set(); for (const m of t.moves) { ps.add([m.from, m.to].sort().join()); ts.add(m.from).add(m.to); } ps.forEach((p) => { w[p] = (w[p] || 0) + 1; }); ts.forEach((x) => { all[x] = (all[x] || 0) + 1; }); }
    for (const a of E.teams) for (const b of E.teams) if (a !== b) { const o = DP.dealt(a, b), us = w[[a, b].sort().join()] || 0, h = DP.dealtText(a, b).replace(/<[^>]+>/g, ''); if (o.us !== us || o.all !== (all[b] || 0) || o.of !== T.length || (T.length >= 10 && h !== (us ? `${us} trade${us > 1 ? 's' : ''} with you` : !all[b] ? 'no trade on file' : all[b] > 1 ? `${all[b]} trades, none with you` : '1 trade, not with you'))) bad.push([a, b, o, us, h]); }
    ok(!bad.length, 'how often two teams have dealt, all pairs: ' + JSON.stringify(bad.slice(0, 3))); }
  for (const me of teams) {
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
      const u = E.tradeUse(d.moves, L);
      ok(Math.abs(u[me].total - d.mine.total) < 1e-9 && u[me].total > 0.2 && u[d.t].total > 0.1, `${me} ${txt(d)}: helps both, by the Trade Machine's own numbers`);
      ok(d.g.every((a) => a.kind === 'pick' ? a.pk.owner === me : a.p.gm === me) && d.r.every((a) => a.kind === 'pick' ? a.pk.owner === d.t : a.p.gm === d.t), `${me} ${txt(d)}: each side owns what it sends`);
      const ros = E.applyMoves(d.moves.filter((m) => m.asset.kind === 'player').map((m) => ({ id: m.asset.p.id, to: m.to })));
      [me, d.t].forEach((t) => { const c = E.capWithIR(t, ros[t]), was = E.capWithIR(t).low;
        ok(c.space >= -0.0005, `${me} ${txt(d)}: ${t} under the cap on the day`); ok(c.low >= Math.min(0, was) - 0.001, `${me} ${txt(d)}: ${t} not worse off once its injured players are back (${was.toFixed(2)} to ${c.low.toFixed(2)})`); });
      nT[d.t] = (nT[d.t] || 0) + 1; const top = d.r.slice().sort((a, b) => b.v - a.v)[0].k; ok(!nR[top], `${me}: ${top} is the target once`); nR[top] = 1;
      const w = DP.dealWhy(d, me); ok(!/undefined|NaN|\+-|better now \([-−]/.test(w.mine + w.theirs), `${me} ${txt(d)}: readable reasons (${w.mine} / ${w.theirs})`);
    });
    ok(Object.keys(nT).every((t) => nT[t] <= 2), `${me}: at most two deals with one team`);
    { // as this league trades: when most of its trades have a draft pick in them, half of the list does, or every deal that could still be listed; the best deal stays first
      const pk = (d) => d.g.concat(d.r).some((a) => a.kind === 'pick'), top = (l) => l.slice().sort((a, b) => b.v - a.v)[0].k, ok1 = S.all.filter((d) => d.ok).sort((a, b) => b.s - a.s), nG = {}; D.forEach((d) => { nG[top(d.g)] = (nG[top(d.g)] || 0) + 1; });
      const room = ok1.filter((d) => pk(d) && D.indexOf(d) < 0 && (nT[d.t] || 0) < 2 && (nG[top(d.g)] || 0) < 2 && !nR[top(d.r)]); nPk += D.filter(pk).length;
      const inFor = (d) => !pk(d) && ok1.some((x) => pk(x) && top(x.r) === top(d.r) && d.mine.total - x.mine.total >= 0.5), fine = D.filter((d) => pk(d) || inFor(d)).length;   // (or one without, at a clearly better price for the same player)
      ok(!H.usual || fine >= D.length / 2 || !room.length, `${me}: half of the deals have a draft pick in them (${D.filter(pk).length} of ${D.length}, ${room.length} more there)`); ok(!D.length || (D[0] === ok1[0] && D.every((d, i) => !i || d.s <= D[i - 1].s + 1e-9)), `${me}: the best deal first, then in order`); }
    // a player to get stands there at his best price (the first of his deals), or one hardly worse: not at a worse one because the best asks for a
    // piece that is in two deals already, or has no draft pick in it. And still no list of one piece
    { const top = (l) => l.slice().sort((a, b) => b.v - a.v)[0].k;
      [['', (d) => true], ['now', (d) => d.mine.g0 >= 0.5], ['later', (d) => d.mine.later >= 0.3]].forEach(([aim, fits]) => {
        const N = aim ? DP.dealPick(S, { n: 8, aim }) : D, all1 = S.all.filter((d) => d.ok && fits(d)).sort((a, b) => b.s - a.s), nP = {}; N.forEach((d) => { nP[top(d.g)] = (nP[top(d.g)] || 0) + 1; });
        const bad = N.map((d) => [d, all1.find((x) => top(x.r) === top(d.r))]).filter(([d, b]) => b.mine.total - d.mine.total >= 0.5); ok(!bad.length, `${me}/${aim || 'any'}: every target at his best price (${bad.map(([d, b]) => txt(d) + ', but ' + txt(b)).join('; ')})`);
        ok(Object.values(nP).every((x) => x <= 4), `${me}/${aim || 'any'}: not one piece over and over (${JSON.stringify(nP)})`); }); }
    if (D.length) {
      const k = D[0].g[0].k; ok(DP.dealPick(S, { n: 8, keep: { [k]: 1 } }).every((d) => d.g.every((a) => a.k !== k)), `${me}: a player not on offer stays out`);
    }
    // "Anything" has whatever a narrower choice finds: its best deal is at least as good, and a list with room left has them all
    ['', 'F', 'D', 'G', 'young', 'pick'].forEach((want) => ['', 'now', 'later'].forEach((aim) => { const N = DP.dealPick(S, { n: 8, want, aim }), A = aim && !want ? D : DP.dealPick(S, { n: 8, aim });
      ok(!N.length || (A.length && A[0].s >= N[0].s - 1e-9), `${me}: "Anything" is never behind ${want || 'any'}/${aim || 'any'} (${A.length ? A[0].s.toFixed(2) : 'none'} against ${N.length ? N[0].s.toFixed(2) : 'none'})`); }));
    ok(DP.dealPick(S, { n: 5, want: 'D' }).every((d) => d.r.some((a) => a.kind === 'player' && (a.p.slot === 'D' || a.p.fd))), `${me}: looking for a defenseman finds one in every deal`);
    ok(DP.dealPick(S, { n: 5, want: 'pick' }).every((d) => d.r.some((a) => a.kind === 'pick')), `${me}: looking for picks`);
    E.CATS.forEach((c, i) => { const N = DP.dealPick(S, { n: 4, want: 'cat:' + c.k }), g = N.map((d) => E.gain(me, d.r.filter((a) => a.kind === 'player').map((a) => a.p), d.g.filter((a) => a.kind === 'player').map((a) => a.p)).byCat[i]);
      nCat += N.length; ok(g.every((x, j) => x > 0.15 && (!j || x <= g[j - 1] + 1e-9)) && (!N.length || D.length > 0), `${me}: help in ${c.l}, the most first (${g.map((x) => x.toFixed(2)).join(', ')})`); });
    ok(DP.dealPick(S, { n: 5, aim: 'now' }).every((d) => d.mine.g0 >= 0.5), `${me}: "win more this season" gains category wins this season`);
    ['F', 'D', 'G'].forEach((want) => ok(DP.dealPick(S, { n: 200, want, aim: 'now' }).every((d) => d.r.some((a) => a.kind === 'player' && (a.p.slot === want || (a.p.fd && want !== 'G')) && E.useValue(me, [a.p], [], S.L).g0 >= 0.2)), `${me}: a ${want} to win more this season is one who helps this season`));
    ok(DP.dealPick(S, { n: 5, aim: 'later' }).every((d) => d.mine.later >= 0.3), `${me}: "build for later" gains later`);
  }
  ok(deals > 0 || teams.length < 3, 'deals exist somewhere in the league'); ok(nCat > 0 || teams.length < 3, 'and some of them help in a category');
  // a team whose injured players will put it over the cap, deal or no deal: the ones that don't make that worse stay
  const hurt = teams.slice(0, -1).map((t) => ({ t, c: E.capWithIR(t) })).filter((x) => x.c.back.length && x.c.space - x.c.low >= 2).sort((a, b) => (b.c.space - b.c.low) - (a.c.space - a.c.low))[0];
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
  console.log(`${n - fails}/${n} checks passed (${deals} deals, ${nPk} with a draft pick)`); process.exit(fails ? 1 : 0);
})();
