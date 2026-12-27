// Which players do the teams of this league hold on to? For the line under which a trade idea calls somebody "probably not for sale"
// (DP.HOLD_AGE in assets/js/pages-dealkit.js: under 25), asked when Matt Boldy, 25, stood in a deal for two players of 30 and 35.
// Every owned player worth a first-round pick or more (DP.HOLD) and signed past this season: his age, and whether he was in one of the
// trades on file. Values are today's; age is the one at the trade, for the others the one halfway through the trades.
//   1. how many were traded, by age
//   2. the rules: two chances to be traded, one for the held and one for the others, tried on each player with the rates of all
//      others (log score against no rule at all; under about 2 the difference is luck)
//   3. what came back for the ones under 28, against what the first eight trade ideas of the 14 teams ask for them
//   node tools/research/hold_age.js     (no network, about 10 s)
global.document = { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, createElement() { return { getContext() { return null; } }; }, head: { appendChild() {} }, documentElement: { dataset: {} } };
global.addEventListener = global.addEventListener || (() => {});
require('../test/load.js')(['data/league.js', 'data/prospects.js', 'assets/js/engine.js', 'assets/js/util.js', 'assets/js/charts.js', 'assets/js/ui.js', 'assets/js/dash.js', 'assets/js/notes.js', 'assets/js/pages-overview.js', 'assets/js/pages-season.js', 'assets/js/pages-trade.js', 'assets/js/pages-dealkit.js']);
const E = DP.E, U = DP.U; E.init(); DP.state = DP.state || {};
const T = DP.league.trades, model = E.tradeL(E.LENS_MODEL), league = E.tradeL(E.fitLeagueLens()), clip = (x) => Math.max(0, Math.min(1, x)), pct = (a, b) => `${a} of ${b} (${Math.round(100 * a / Math.max(1, b))}%)`;
const ageOn = (p, d) => (p.dob ? (Date.parse(d) - Date.parse(p.dob)) / 864e5 / 365.25 : p.age), days = T.map((t) => Date.parse(t.date)), mid = new Date((Math.min(...days) + Math.max(...days)) / 2).toISOString().slice(0, 10), went = {};
T.forEach((t) => t.moves.forEach((m) => { if (m.kind === 'player') went[m.id] = went[m.id] || t.date; }));
// the league's own prices run higher: there the line is the one that leaves about as many players
[['the site\'s trade value', model, DP.HOLD, 10], ['the league\'s own prices', league, 2 * DP.HOLD, 20]].forEach(([name, L, low, high]) => {
  const X = E.P.filter((p) => p.gm && (p.dob || p.age) && !DP.pendingUFA(p) && E.dvWith(p, L) >= low).map((p) => ({ a: ageOn(p, went[p.id] || mid), w: E.dvWith(p, L), y: went[p.id] ? 1 : 0 })), all = X.filter((x) => x.y).length;
  console.log(`\nBy ${name}: ${X.length} players worth ${low} or more, ${pct(all, X.length)} traded in ${T.length} trades`);
  console.log('  ' + [[0, 22], [22, 24], [24, 25], [25, 26], [26, 28], [28, 30], [30, 60]].map(([a, b]) => { const g = X.filter((x) => x.a >= a && x.a < b); return `${a}-${b - 1}: ${pct(g.filter((x) => x.y).length, g.length)}`; }).join(', '));
  const score = (h) => X.reduce((s, x, i) => { let A = 0, B = 0, a = 0, b = 0; X.forEach((z, j) => { if (j === i) return; const u = h(z); A += u; a += u * z.y; B += 1 - u; b += (1 - u) * z.y; }); const m = (all - x.y) / (X.length - 1), u = h(x), q = u * (a + 2 * m) / (A + 2) + (1 - u) * (b + 2 * m) / (B + 2); return s + Math.log(x.y ? q : 1 - q); }, 0), none = score(() => 0);
  const R = { 'under 23': (x) => +(x.a < 23), 'under 24': (x) => +(x.a < 24), 'under 25 (the rule)': (x) => +(x.a < 25), 'under 26': (x) => +(x.a < 26), 'under 27': (x) => +(x.a < 27), 'full to 24, gone by 27': (x) => clip((27 - x.a) / 3), 'full to 23, gone by 29': (x) => clip((29 - x.a) / 6),
    'value needed rises from 24 to 27': (x) => +(x.a < 24 || (x.a < 27 && x.w >= low + (x.a - 24) * (high - low) / 3)), [`under 24, under 27 if worth ${high}`]: (x) => +(x.a < 24 || (x.a < 27 && x.w >= high)), [`worth ${high} at any age`]: (x) => +(x.w >= high) };
  Object.keys(R).forEach((k) => { const h = X.filter((x) => R[k](x) >= 0.5), o = X.filter((x) => R[k](x) < 0.5), n = (l) => pct(l.filter((x) => x.y).length, l.length); console.log(`  ${k.padEnd(34)} ${(score(R[k]) - none).toFixed(1).padStart(5)}   held: ${n(h)} traded, others: ${n(o)}`); });
});
const worth = (m) => (m.kind === 'player' ? (E.byId[m.id] ? Math.max(0, E.dvWith(E.byId[m.id], model)) : 0) : m.kind === 'pick' && E.pickByKey(E.pickKey(m)) ? E.pickValue(E.pickByKey(E.pickKey(m)), model) : 0);
const real = { signed: [0, 0], minors: [0, 0] }, ideas = { signed: [0, 0], minors: [0, 0] }, add = (o, p, back) => { const c = o[p.ct === 'MNR' ? 'minors' : 'signed']; c[1]++; if (E.sum(back.filter((x) => x.a >= 30).map((x) => x.v)) > E.sum(back.map((x) => x.v)) / 2) c[0]++; };
T.forEach((t) => t.moves.forEach((m) => { const p = m.kind === 'player' && E.byId[m.id]; if (!p || worth(m) < DP.HOLD || ageOn(p, t.date) >= 28 || DP.pendingUFA(p)) return; add(real, p, t.moves.filter((x) => x.to === m.from).map((x) => ({ v: worth(x), a: x.kind === 'player' && E.byId[x.id] ? ageOn(E.byId[x.id], t.date) : 0 }))); }));
(async () => {
  for (const me of E.teams) {
    DP.state.team = me; const S = await new Promise((r) => DP.dealSearch(me, { then: r }));
    DP.dealPick(S, { n: 8 }).forEach((d) => [[d.g, d.r], [d.r, d.g]].forEach(([g, r]) => g.forEach((a) => { if (a.p && a.v >= DP.HOLD && U.ageNow(a.p) < 28 && !DP.pendingUFA(a.p)) add(ideas, a.p, r.map((x) => ({ v: x.v, a: x.p ? U.ageNow(x.p) : 0 }))); })));
  }
  console.log(`\nUnder 28 and worth ${DP.HOLD} or more, gone for a return mostly 30 and up: signed players ${pct(...real.signed)} in the league's trades, ${pct(...ideas.signed)} in the ideas; on minors contracts ${pct(...real.minors)}, ${pct(...ideas.minors)}`);
  process.exit(0);
})();
