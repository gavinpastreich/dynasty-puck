// Assertions for the trade / contention model and the cap rules. Exits non-zero on failure.
//   node tools/test/check_trade.js
const load = require('./load.js');
load(['data/league.js', 'data/prospects.js', 'assets/js/engine.js']);
const E = DP.E; E.init();
let fails = 0, n = 0;
const ok = (cond, msg) => { n++; if (!cond) { fails++; console.log('FAIL', msg); } };
const near = (a, b, tol) => Math.abs(a - b) <= (tol || 1e-6);

// ---- contention
const C = E.contention();
ok(E.teams.every((t) => C[t] && C[t].k.length === E.YEARS.length), 'every team has a win-now weight per season');
E.YEARS.forEach((_, y) => {
  const m = E.teams.reduce((s, t) => s + C[t].k[y], 0) / E.teams.length;
  ok(near(m, 1, 1e-6), `win-now weights average 1 in season ${y} (got ${m})`);
});
ok(E.teams.every((t) => C[t].k[0] >= E.CONTEND.floor - 1e-9), 'win-now weight never below the floor');
const tiers = E.teams.map((t) => C[t].tier);
ok(tiers.filter((x) => x === 'contender').length >= 1, 'at least one contender');
// how many teams rate as contenders depends on how even the top of the league is (six teams near 12-18% title odds
// all count), so check what must hold: contenders fit in the playoff field, each has better than average title odds,
// and a team with no title chance is never above "out"
const nPO = DP.meta.playoffs.teams;
ok(tiers.filter((x) => x === 'contender').length <= nPO, `no more contenders than playoff spots (${nPO})`);
ok(E.teams.every((t) => C[t].tier !== 'contender' || C[t].champ > 1 / E.teams.length), 'every contender has better than average title odds');
ok(E.teams.every((t) => C[t].champ > 0.001 || C[t].tier === 'out'), 'a team with no title chance is rated out');
ok(tiers.filter((x) => x === 'out').length >= 1, 'at least one team out of it');
// weight is increasing in title odds (below 50%)
const byChamp = E.teams.slice().sort((a, b) => C[a].champ - C[b].champ);
for (let i = 1; i < byChamp.length; i++) if (C[byChamp[i]].champ < 0.5) ok(C[byChamp[i]].k[0] >= C[byChamp[i - 1]].k[0] - 1e-9, `k0 monotone in title odds (${byChamp[i - 1]} → ${byChamp[i]})`);
ok(C._beta > 0 && C._beta < 0.5, 'fitted softmax slope in range');
// the cached sim is what the pages show
ok(E.baseSim() === E.baseSim(), 'base sim is cached');
ok(E.baseSim().every((r) => r.champ >= 0 && r.champ <= 1), 'title odds are probabilities');
ok(near(E.baseSim().reduce((s, r) => s + r.champ, 0), 1, 1e-9), 'title odds sum to 1');

// ---- use value
E.teams.forEach((t) => { const u = E.useValue(t, [], []); ok(near(u.total, 0), `no-op use value is 0 for ${t}`); });
const top = E.teams.slice().sort((a, b) => C[b].k[0] - C[a].k[0])[0];
const bottom = E.teams.slice().sort((a, b) => C[a].k[0] - C[b].k[0])[0];
// (the best one who would get into the contender's lineup: a deep roster can have no room for the very best on some nights)
const vet = E.rosters[bottom].filter((p) => p.yVal && p.yVal[0] > 1).sort((a, b) => b.yVal[0] - a.yVal[0]).find((p) => E.useValue(top, [p], []).g0 > 0);
if (vet) {
  ok(E.valueGap(vet, top) > 0, `${vet.n} is worth more to contender ${top} than to ${bottom}`);
  const uTop = E.useValue(top, [vet], []), uBot = E.useValue(bottom, [], [vet]);
  ok(uTop.now > 0, `${top} gains this season from ${vet.n}`);
  ok(uBot.total < 0, `${bottom} loses value when ${vet.n} leaves`);
  // this-season value scales with the win-now weight: a contender's now-gain per cat win beats the rebuilder's
  ok(uTop.now / Math.max(1e-9, uTop.g0) > -uBot.now / Math.max(1e-9, -uBot.g0), 'contender weighs 2026-27 wins more');
}
// future seasons: a skater's carried-over missed games are filled at the replacement's per-game totals (IR + pickup)
{
  const short = E.P.filter((p) => p.r && p.war && !p.G && p.projGP > 0 && E.GP_SEASON * Math.max(p.avail, p.pre && p.pre[0] ? Math.min(1, p.pre[0] / E.GP_SEASON) : 0) > p.projGP + 1);
  ok(short.length > 10, `skaters short of their normal season to test (${short.length})`);
  const save = E.GP_FILL.S, W = E.W8;
  const noFill = (p) => { E.GP_FILL.S = 0; try { return E.futureWar(p); } finally { E.GP_FILL.S = save; } };
  let worst = 0;
  short.forEach((p) => {
    const a0 = p.pre && p.pre[0] ? Math.min(1, p.pre[0] / E.GP_SEASON) : 0, full = E.GP_SEASON * Math.max(p.avail, a0);
    const fill = E.GP_CARRY.S * (full - p.projGP), rep = E.repl[p.slot];
    const want = E.CATS.filter((c) => c.grp === 'S').reduce((s, c) => s + W[c.k] * rep[c.k] / rep.gp * fill, 0);
    worst = Math.max(worst, Math.abs(E.futureWar(p) - noFill(p) - want));
  });
  ok(worst < 1e-9, `the fill adds exactly the replacement's value of the carried games (worst ${worst})`);
  ok(short.every((p) => { E.GP_FILL.S = 0; const v = E.futureWar(p, 0); E.GP_FILL.S = save; return near(v, E.futureWar(p, 0), 1e-12); }), 'a normal season (carry 0) has nothing to fill');
  // this season in the dynasty path: his games plus the filled shortfall (futureWar with all of it carried)
  ok(short.every((p) => E.seasonWar(p) >= p.WAR - 1e-9), 'the filled season WAR is never below the season ranking WAR');
  ok(E.P.filter((p) => p.r && p.war && p.projGP >= 20 && p.yWar && !p._pros).every((p) => near(p.yWar[0], E.seasonWar(p), 1e-9)), 'year 0 of the dynasty path is the filled season WAR (not aged, at any age)');
  // goalies: a smaller role carries at the goalie rate, unfilled; games lost to injury listings (p.ig) carry and fill
  // like a skater's, the fill at the replacement's wins and shutouts per game
  const gk = E.P.filter((p) => p.r && p.war && p.G && p.projGP > 0), saveG = E.GP_FILL.G;
  const gFull = (p) => E.GP_SEASON * Math.max(p.avail, p.pre && p.pre[0] ? Math.min(1, p.pre[0] / E.GP_SEASON) : 0);
  const gNoFill = (p, c) => { E.GP_FILL.G = 0; try { return E.futureWar(p, c); } finally { E.GP_FILL.G = saveG; } };
  const noInj = gk.filter((p) => !(p.ig > 0));
  ok(noInj.length > 20 && noInj.every((p) => near(E.seasonWar(p), p.WAR, 1e-9) && near(gNoFill(p), E.futureWar(p), 1e-12)),
    `goalies with no injury games: nothing filled (a smaller role is not an IR stint; ${noInj.length})`);
  const hurtG = gk.filter((p) => p.ig > 0 && gFull(p) > p.projGP + 1);
  ok(hurtG.length >= 3, `goalies with injury games short of their normal season to test (${hurtG.length})`);
  let worstG = 0, worstF = 0;
  hurtG.forEach((p) => {
    const short = gFull(p) - p.projGP, out = Math.min(short, p.ig), role = short - out, rep = E.repl.G;
    const want = (W.W * rep.W + W.SHO * rep.SHO) / rep.gp * E.GP_CARRY.S * out;
    worstG = Math.max(worstG, Math.abs(E.futureWar(p) - gNoFill(p) - want));
    // independently: his own games after the carried shortfall (injury at the skater rate, the rest at the goalie rate)
    const f = (p.projGP + (1 - E.GP_CARRY.S) * out + (1 - E.GP_CARRY.G) * role) / p.projGP, t = E.seasonTotals(p), t2 = {};
    Object.keys(t).forEach((k) => { t2[k] = k === 'GAA' || k === 'SV' ? t[k] : t[k] * f; });
    t2.W += rep.W / rep.gp * E.GP_CARRY.S * out; t2.SHO += rep.SHO / rep.gp * E.GP_CARRY.S * out;
    worstF = Math.max(worstF, Math.abs(E.warOf(p, t2, rep).total - E.futureWar(p)));
  });
  ok(worstG < 1e-9, `an injured goalie's fill adds exactly the replacement's wins and shutouts for the carried injury games (worst ${worstG})`);
  ok(worstF < 1e-9, `an injured goalie's next season: injury games carry at the skater rate, the rest at the goalie rate (worst ${worstF})`);
  ok(hurtG.every((p) => near(E.futureWar(p, 0), gNoFill(p, 0), 1e-12)), 'a normal goalie season (carry 0) has nothing to fill');
  ok(hurtG.every((p) => E.seasonWar(p) >= p.WAR - 1e-9), 'an injured goalie\'s filled season WAR is never below his season ranking WAR');
}
// future seasons age part of the production (E.AGE_PROD, tools/research/age_war.py): year y = (w + th) x ratio - th,
// th = share x the replacement's season against nothing; goalies age the WAR alone
{
  ok(E.repl.F.val > 8 && E.repl.D.val > 8, `replacement skaters' production against nothing is positive (F ${E.repl.F.val.toFixed(1)}, D ${E.repl.D.val.toFixed(1)})`);
  ok(E.AGE_PROD.S > 0 && E.AGE_PROD.S < 1 && E.AGE_PROD.G === 0, 'skaters age part of the production, goalies none');
  const nhl = E.P.filter((p) => p.r && p.war && p.projGP >= 20 && p.yWar && !p._pros);
  let worst = 0, n = 0;
  nhl.forEach((p) => {
    const m0 = E.ageMult(p.slot, p.age || 25), wF = E.futureWar(p), th = p.G ? 0 : E.AGE_PROD.S * E.repl[p.slot].val;
    for (let y = 1; y < 7; y++) {
      let ratio = Math.min(1.8, E.ageMult(p.slot, (p.age || 25) + y) / Math.max(0.2, m0));
      if (p.G && ratio < 1) ratio = Math.max(0, 1 + E.G_DECLINE * (ratio - 1));   // goalies decline twice as fast
      worst = Math.max(worst, Math.abs(p.yWar[y] - ((wF + th) * ratio - th)));
      n++;
    }
  });
  ok(n > 1000 && worst < 1e-9, `later seasons: (WAR + share x replacement) x age ratio - share x replacement (${n} player-seasons, worst ${worst})`);
  // a young skater just under replacement climbs above it as he grows; a veteran declines by more than his surplus
  const young = { slot: 'F', G: false }, m20 = E.ageMult('F', 20), m25 = E.ageMult('F', 25);
  ok(E.ageWar(young, -1, 25, m20) > 0, 'a 20-year-old forward at -1 WAR is above replacement at 25');
  ok(E.ageWar(young, 5, 34, E.ageMult('F', 33)) < 5 * E.ageMult('F', 34) / E.ageMult('F', 33), 'a 33-year-old forward falls by more than his surplus x the curve');
  ok(near(E.ageWar(young, 3.7, 25, m25), 3.7, 1e-12), 'no change at the same point of the curve');
  ok(near(E.ageWar({ slot: 'G', G: true }, 4, 35, E.ageMult('G', 30)), 4 * (1 + E.G_DECLINE * (E.ageMult('G', 35) / E.ageMult('G', 30) - 1)), 1e-12), 'goalies: WAR x the curve, its decline doubled');
  ok(near(E.ageWar({ slot: 'G', G: true }, 2, 26, E.ageMult('G', 24)), 2 * E.ageMult('G', 26) / E.ageMult('G', 24), 1e-12), 'goalies: growth as the curve');
  ok(E.ageWar({ slot: 'G', G: true }, 3, 40, E.ageMult('G', 34)) >= 0 && near(E.ageRatio('G', 30, 35), 1 + E.G_DECLINE * (E.ageMult('G', 35) / E.ageMult('G', 30) - 1), 1e-12) && E.ageRatio('F', 30, 35) === E.ageMult('F', 35) / E.ageMult('F', 30), 'E.ageRatio: goalie decline doubled, never below 0; skaters as the curve');
}
// dynasty range (floor / ceiling): additive width per season ahead, one z for every season (tools/research/age_war.py)
{
  const sd = E.rangeSd, R = E.RANGE;
  ok(near(sd(0, 1, 1e9), R.a, 1e-12) && near(sd(5, 1, 1e9), R.a + 5 * R.b, 1e-12) && near(sd(50, 1, 1e9), R.a + R.cap * R.b, 1e-12), 'range width: a + b x WAR, capped');
  ok(sd(5, 3, 300) > sd(5, 2, 300) && sd(5, 2, 300) > sd(5, 1, 300), 'range width grows with seasons ahead');
  ok(sd(5, 1, 0) > sd(5, 1, 150) && sd(5, 1, 150) > sd(5, 1, 600), 'range width is wider with little NHL track record');
  const nhl = E.P.filter((p) => p.gm && p.r && p.war && p.projGP >= 20 && !p._pros);
  const rs = nhl.map((p) => [p, E.dvRange(p)]);
  ok(rs.every(([p, r]) => r.lo <= p.DV + 1e-9 && r.hi >= p.DV - 1e-9), 'every rostered NHL player\'s value sits inside his range');
  // a good player's range is wide in absolute terms: at least about 1.5 x the width a year ahead (not a few % of his value)
  const good = rs.filter(([p]) => p.yWar[1] > 5 && p.ct !== 'FA' && (p.yrs || 2) >= 2);
  ok(good.length > 20 && good.filter(([p, r]) => r.hi - r.lo > 1.5 * 1.2816 * sd(p.yWar[1], 1, p.cgp)).length / good.length > 0.8, `good players' ranges span at least ~1.5 x one season's band (${good.length})`);
}
// punt lens (Trade Finder): punted categories count for nothing on that team's side
{
  const ks = E.CATS.map((c) => c.k), withWar = E.P.filter((p) => p.war);
  ok(withWar.every((p) => E.puntShare(p, []) === 1), 'no punt leaves every player as is');
  ok(withWar.every((p) => ks.every((k) => { const f = E.puntShare(p, [k]); return f >= -1e-9 && f <= 2 + 1e-9; })), 'punt factor stays in [0, 2] for every player and category');
  ok(withWar.filter((p) => p.G).every((p) => near(E.puntShare(p, ['Hit', 'PIM', 'SOG']), 1)), 'punting skater categories leaves goalies alone');
  ok(withWar.filter((p) => ks.every((k) => !(p.war[k] < 0))).every((p) => near(E.puntShare(p, ['G']), p.war.total > 1e-9 ? (p.war.total - (p.war.G || 0)) / p.war.total : 1, 1e-9)), 'for a player at or above replacement in every category the factor is the plain share');
  const team = top, ws0 = E.windowStrength(team);
  ok(JSON.stringify(E.windowStrength(team, null, [])) === JSON.stringify(ws0), 'window strength with an empty punt is unchanged');
  ok(E.windowStrength(team, null, ['GAA', 'SV', 'W', 'SHO']).every((v) => Number.isFinite(v) && v >= 0), 'window strength with a goalie punt is finite');
  // the player whose value leans most on hits: a team punting hits + PIM gains less from him this season
  const hitter = E.P.filter((p) => !p.gm && p.war && !p.G && p.war.total > 0.5).sort((a, b) => (b.war.Hit + b.war.PIM) / b.war.total - (a.war.Hit + a.war.PIM) / a.war.total)[0];
  if (hitter) {
    const P = ['Hit', 'PIM'], g = E.gain(team, [hitter], []), u0 = E.useValue(team, [hitter], []), u1 = E.useValue(team, [hitter], [], null, P);
    const kept = g.byCat.reduce((s, v, i) => s + (P.indexOf(E.CATS[i].k) < 0 ? v : 0), 0);
    ok(near(u1.g0, kept, 1e-9), `punt this-season gain = the kept categories' wins (${hitter.n})`);
    ok(u1.g0 < u0.g0, `${team} gains less from hitter ${hitter.n} when it punts hits + PIM (${u0.g0.toFixed(3)} -> ${u1.g0.toFixed(3)})`);
    ok(near(E.useValue(team, [hitter], [], null, []).total, u0.total, 1e-12), 'an empty punt list changes nothing');
  }
}
// picks are zero-sum between the two teams
const pk = E.picksOf(bottom)[0];
if (pk) {
  const tu = E.tradeUse([{ asset: { kind: 'pick', pk }, from: bottom, to: top }]);
  ok(near(tu[top].picks + tu[bottom].picks, 0), 'pick value is zero-sum');
  ok(near(tu[top].picks, E.pickValue(pk)), 'pick counted at market value');
}
// a round trip is a no-op
if (vet) {
  const rt = E.tradeUse([{ asset: { kind: 'player', p: vet }, from: bottom, to: bottom }]);
  ok(near(rt[bottom].total, E.useValue(bottom, [vet], [vet]).total), 'self-trade consistent');
}

// ---- cap: IR players are off this season's cap only
E.teams.forEach((t) => {
  const c = E.teamCap(t), ir = E.rosters[t].filter((p) => p.fs === 'IR' && typeof p.cy[0] === 'number');
  const irSal = ir.reduce((s, p) => s + p.cy[0], 0);
  ok(near(c[0].ir, E.RULES.irCapExempt === false ? 0 : irSal, 1e-6), `IR relief matches IR salaries for ${t}`);
  const all0 = E.rosters[t].reduce((s, p) => s + (typeof p.cy[0] === 'number' ? p.cy[0] : 0), 0);
  const pen0 = E.penaltiesOf(t).reduce((s, d) => s + (d.amt[0] || 0), 0);
  const mn = E.rosters[t].filter((p) => p.fs === 'M' && typeof p.cy[0] === 'number').reduce((s, p) => s + p.cy[0], 0);
  ok(near(c[0].mn, E.RULES.minorsCapExempt === false ? 0 : mn, 1e-6), `minors relief matches Minors-slot salaries for ${t}`);
  ok(near(c[0].total, all0 - c[0].ir - c[0].mn + pen0, 1e-6), `2026-27 cap total = salaries - IR - minors + penalties for ${t}`);
  const onCap = E.rosters[t].filter((p) => p.fs === 'A' || p.fs === 'R').reduce((s, p) => s + (typeof p.cy[0] === 'number' ? p.cy[0] : 0), 0);
  ok(near(c[0].total, onCap + pen0, 1e-6), `2026-27 cap total = Active + Bench salaries + penalties for ${t}`);
  ok(c.slice(1).every((y, i) => near(y.total, E.rosters[t].reduce((s, p) => s + (typeof p.cy[i + 1] === 'number' ? p.cy[i + 1] : 0), 0) + E.penaltiesOf(t).reduce((s, d) => s + (d.amt[i + 1] || 0), 0), 1e-6)), `later seasons count every contract for ${t}`);
  ok(near(c[0].space, c[0].cap - c[0].total, 1e-9), `space = cap - total for ${t}`);
});

// ---- in-season proration: this season's value shrinks as weeks lock; later seasons don't
{
  const vet2 = E.P.filter((p) => p.gm && p.yVal && p.yVal[0] > 2).sort((a, b) => b.yVal[0] - a.yVal[0])[0];
  const remNow = E.remFrac(), dv0 = vet2.DV, later0 = vet2.yVal.slice(1).reduce((s, v, i) => s + Math.pow(E.DISCOUNT, i + 1) * v, 0);
  ok(near(E.remFrac(), 1, 1e-9) || E.lockWeek() !== 0, 'full season ahead before week 1 locks');
  DP.nowOverride = '2027-01-28T15:00:00Z'; E.init();
  const v2 = E.byId[vet2.id], rem = E.remFrac();
  ok(rem > 0.1 && rem < 0.5, `about a quarter of the season left at the deadline (${rem.toFixed(2)})`);
  if (rem < remNow) ok(v2.DV < dv0, `${v2.n}: market value lower at the deadline (${dv0.toFixed(1)} → ${v2.DV.toFixed(1)})`);   // (less is left than today: not from the deadline on)
  ok(near(v2.DV, later0 + v2.yVal[0] * rem, 1e-6), 'DV = remaining share of this season + later seasons');
  DP.nowOverride = '2027-05-01T15:00:00Z'; E.init();
  ok(near(E.remFrac(), 0), 'nothing left after the last lock');
  ok(E.teams.every((t) => near(E.gain(t, [E.rosters[t][0]], []).total, 0)), 'no this-season gain after the last lock');
  DP.nowOverride = null; E.init();
}

// ---- in-season calendar: injuries and graduation are counted from today, not from opening night
{
  const mid = '2026-11-10T15:00:00Z';
  DP.nowOverride = mid; E.init();
  const lw = E.lockWeek(), guy = E.P.find((p) => p.gm && p.r && !p.inj && p.projGP > 60);
  ok(lw > 3, `mid-November is past week 4 (lock week index ${lw})`);
  guy.inj = ['IR', 'test', 'Week-to-week', '2026-11-07', 0];
  ok(E.injuredOut(guy, lw - 1) && E.injuredOut(guy, lw) && E.injuredOut(guy, lw + 1) && !E.injuredOut(guy, lw + 2), 'week-to-week in November = out this week and the next two lineup weeks, back after');
  guy.inj = ['OUT', 'test', '', '2026-11-09', 0];
  ok(E.injuredOut(guy, lw) && !E.injuredOut(guy, lw + 1), 'out with no timeline = out for the week being set only');
  guy.inj = ['DTD', 'test', '', '2026-11-09', 0];
  ok(!E.injuredOut(guy, lw), 'day-to-day is not treated as out');
  guy.inj = ['IR', 'test', 'Season', '2026-11-09', 0];
  ok(E.injuredOut(guy, E.NW - 1), 'out for the season = out every week');
  delete guy.inj;
  E.teams.forEach((t) => {
    const c = E.lineupCheck(t, lw);
    if (c) ok(c.start.every((x) => !E.injuredOut(x.p, lw)) && c.opt.lu.F.concat(c.opt.lu.D, c.opt.lu.G).every((x) => !E.injuredOut(x.p, lw)), `lineup check never suggests an injured player (${t})`);
  });
  const d0 = E.dataDay();
  E.P.filter((p) => p.gm && p.ct === 'MNR').forEach((p) => {
    const g = E.graduation(p);
    if (g.week !== null) ok(g.week >= lw - 1 && g.date && E.dayIndex(g.date.toISOString().slice(0, 10)) >= d0, `${p.n}: projected graduation is not in the past (week ${g.week + 1})`);
    ok(g.prob >= 0 && g.prob <= 1, `${p.n}: graduation probability is a probability`);
  });
  // the contract model graduates a player this season only if the games still to come get him there, and the graduation
  // tracker finds a week exactly then too
  E.P.filter((p) => p.gm && p.ct === 'MNR' && p.gradThr - (p.cgp || 0) > 0).forEach((p) => {
    const need = p.gradThr - (p.cgp || 0), rem = E.remGP(p), g = E.graduation(p);
    ok((p.grad === 0) === (rem >= need), `${p.n}: graduates this season exactly when remaining games (${rem.toFixed(1)}) cover the ${need} needed`);
    if (p.pre && Math.abs(rem - need) > 1e-6) ok((g.week !== null) === (rem >= need), `${p.n}: graduation tracker agrees (${rem.toFixed(1)} games left, ${need} needed, week ${g.week})`);
  });
  // games left are counted from the data build's night, so they fit inside the season projection (games so far + his
  // availability x his team's games left) only on that night: check it there, within the projection's 0.1 rounding and
  // one game (an evening build's date in New York can still count that night's finished game as one to play)
  DP.nowOverride = null; E.init();
  E.P.filter((p) => p.gm && p.ct === 'MNR' && p.gradThr - (p.cgp || 0) > 0).forEach((p) => {
    ok(E.remGP(p) <= p.projGP + p.avail + 0.1, `${p.n}: games left never exceed the season projection`);
  });
  // in season the games left are the build's own (season projection minus games so far); a player on the injury list
  // first loses the games his listing usually costs (p.mis, tools/research/injury_return.json), so he plays at most the rest
  const inSeason = E.P.filter((p) => p.pre && p.nt26);
  ok(inSeason.length > 300 && inSeason.every((p) => near(E.remGP(p), Math.max(0, p.projGP - (p.ytd ? p.ytd[0] : 0)), 1e-9)),
    `in season, games left = season projection - games so far (${inSeason.length} players)`);
  const listed = inSeason.filter((p) => p.mis);
  ok(listed.length > 20 && listed.every((p) => p.inj && p.mis > 0), `injury absences only for listed players (${listed.length})`);
  listed.forEach((p) => {
    const left = (DP.nhl.sched[p.nt26] || []).filter((r) => r[0] >= E.dataDay()).length;
    ok(p.mis <= left + 1.05 && E.remGP(p) <= Math.max(0, left - p.mis) + 1.15,
      `${p.n} (${p.inj[0]} ${p.inj[2] || ''}): ${E.remGP(p).toFixed(1)} games left after missing ${p.mis} of ${left}`);
  });
  // before the season there is no availability from games yet (the build adds p.av, p.pre and p.ytd once games are played)
  const avs = E.P.map((p) => [p, p.av, p.pre, p.ytd]); E.P.forEach((p) => { delete p.av; delete p.pre; delete p.ytd; });
  DP.nowOverride = '2026-09-20T12:00:00Z'; E.init();
  ok(E.P.filter((p) => p.r && p.nt26).every((p) => near(E.remGP(p), p.projGP, 1e-6)), 'before the season, games left = the full projection');
  guy.inj = ['IR', 'test', 'Week-to-week', '2026-09-18', 0];
  ok(E.lockWeek() === 0 && E.injuredOut(guy, 0) && E.injuredOut(guy, 1) && !E.injuredOut(guy, 2), 'before the season the count starts at week 1');
  delete guy.inj;
  avs.forEach(([p, a, pre, ytd]) => { if (a !== undefined) p.av = a; if (pre !== undefined) p.pre = pre; if (ytd !== undefined) p.ytd = ytd; });
  DP.nowOverride = null; E.init();
}

// ---- league draft order for the mock draft
const picks27 = (DP.league.picks || []).filter((p) => p.year === 2027);
ok(picks27.length === E.teams.length * (DP.league.rounds || 3), `2027 has ${E.teams.length * 3} picks (got ${picks27.length})`);
ok(picks27.every((p) => E.rosters[p.owner] && E.rosters[p.orig]), 'every 2027 pick has a valid owner and original team');

// ---- traded cap space: each team's own cap (Fantrax), cap as a trade asset
{
  const adj = (t) => E.capAdj(t)[0] || 0;
  ok(near(E.teams.reduce((s, t) => s + adj(t), 0), 0, 1e-6), 'cap sent and cap received cancel out across the league');
  E.teams.forEach((t) => {
    const c = E.teamCap(t);
    ok(near(c[0].cap, E.capY(0) + adj(t), 1e-9) && near(c[0].cap, E.capOf(t, 0), 1e-9), `own cap = league cap + traded cap for ${t}`);
    ok(c.slice(1).every((y, i) => near(y.cap, E.capY(i + 1), 1e-9)), `later seasons are at the league cap for ${t}`);
    const logged = E.capMoves(t).reduce((s, m) => s + m.amt, 0);
    ok(near(logged, adj(t), 1e-6), `logged cap moves add up to Fantrax's cap for ${t} (${logged} vs ${adj(t)})`);
    // a what-if: cap coming in or going out moves this season's cap and space one for one, nothing else
    const up = E.teamCap(t, null, null, 2.5), dn = E.teamCap(t, null, null, -2.5);
    ok(near(up[0].space - c[0].space, 2.5, 1e-9) && near(dn[0].space - c[0].space, -2.5, 1e-9), `what-if cap moves space one for one (${t})`);
    ok(near(up[0].total, c[0].total, 1e-9) && near(up[1].cap, c[1].cap, 1e-9), `what-if cap leaves payroll and next season alone (${t})`);
  });
  // every cap move in the trade list is between two teams of that trade, and this season's add up to the caps
  const net = {}; E.teams.forEach((t) => { net[t] = 0; });
  (DP.league.trades || []).forEach((tr) => tr.moves.filter((m) => m.kind === 'cap').forEach((m) => {
    ok(tr.teams.indexOf(m.from) >= 0 && tr.teams.indexOf(m.to) >= 0 && m.amt > 0, `cap in the ${tr.date} trade moves between its teams`);
    if (tr.season === DP.meta.season) { net[m.to] += m.amt; net[m.from] -= m.amt; }
  }));
  E.teams.forEach((t) => ok(near(net[t], adj(t), 1e-6), `cap in this season's trades matches ${t}'s cap (${net[t]} vs ${adj(t)})`));
  // value: this season's cap space is weighted like this season's salary; nothing under a lens that ignores cap
  const L = E.LENS_MODEL, v1 = E.assetValue({ kind: 'cap', amt: 1, cur: true }, L), v4 = E.assetValue({ kind: 'cap', amt: 4, cur: true }, L);
  ok(near(v1, L.lam / E.dollarPerWAR * L.now * E.remFrac(), 1e-9) && near(v4, 4 * v1, 1e-9), 'cap space value is linear and prorated to the season left');
  ok(E.assetValue({ kind: 'cap', amt: 4, cur: true }, Object.assign({}, L, { lam: 0 })) === 0, 'cap space is worth nothing to a lens that ignores cap');
  const big = E.P.filter((p) => p.gm && p.ct === 'BID' && p.sal26 >= 4 && p.fs !== 'IR')[0];
  if (big) { // $X of cap space offsets $X of this season's salary in the lens (above the league minimum, which the model nets out)
    const noCost = Object.assign({}, L, { lam: 0 }), d0 = (E.dvWith(big, noCost) - E.dvWith(big, L));
    ok(d0 >= -1e-9, 'salary never adds value');
  }
  // use value: the receiver gains, the sender gives up, in proportion to each one's win-now weight
  const a = E.teams[0], b = E.teams[1], u = E.tradeUse([{ asset: { kind: 'cap', amt: 3, cur: true }, from: a, to: b }]);
  ok(u[b].cap > 0 && u[a].cap < 0 && near(u[b].capIn, 3) && near(u[a].capIn, -3), 'cap-only trade: receiver up, sender down');
  ok(near(u[b].cap / u[b].k[0], -u[a].cap / u[a].k[0], 1e-9), 'cap use value scales with the win-now weight');
  ok(near(u[b].total, u[b].cap, 1e-9) && near(u[a].total, u[a].cap, 1e-9), 'cap-only trade moves nothing else');
  const tv = E.tradeValue([{ asset: { kind: 'cap', amt: 3, cur: true }, from: a, to: b }]);
  ok(near(tv[a].net, -tv[b].net, 1e-9) && tv[b].net > 0, 'market value of cap is zero-sum');
}

// ---- Offseason Planner: a plan overrides the model's contract calls, and nothing else
{
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // no plan = the model's own path (what every page already shows)
  ok(E.P.filter((p) => p.gm).every((p) => { const cp = E.costPath(p, p.yWar); return same(cp.cost, p.yCost) && same(cp.status, p.yStatus); }), 'costPath without a plan reproduces every rostered player\'s path');
  // MNR graduates: the ELC is 2 years unless the plan says 1, or he is released
  const grads = E.P.filter((p) => p.gm && p.ct === 'MNR' && p.grad !== null && p.grad !== undefined && p.grad + 3 <= 6);
  ok(grads.length > 0, 'there are MNR players projected to sign an ELC in the window');
  grads.slice(0, 40).forEach((p) => {
    const y = p.grad + 1, two = E.costPath(p, p.yWar, { elc: 2 }), one = E.costPath(p, p.yWar, { elc: 1 }), rel = E.costPath(p, p.yWar, { elc: 0 });
    ok(same(two.cost, p.yCost), `2-year ELC is the default for ${p.n}`);
    ok(two.status[y] === 'ELC' && two.status[y + 1] === 'ELC' && two.cost[y] === E.RULES.elcSalary, `2-year ELC: two seasons at the ELC salary for ${p.n}`);
    ok(one.status[y] === 'ELC' && one.status[y + 1] !== 'ELC', `1-year ELC: one season, then the ELC-up decision a year sooner for ${p.n}`);
    ok(one.cost.slice(0, y).every((v) => v === 0) && rel.cost.slice(0, y).every((v) => v === 0), `still $0 until he graduates (${p.n})`);
    ok(rel.cost.slice(y).every((v) => v === null) && rel.status[y] === 'UFA', `released: nothing on the books after graduation for ${p.n}`);
    if (one.dec.length && two.dec.length) ok(one.dec[0].y === two.dec[0].y - 1, `ELC-up decision moves up a year with a 1-year ELC (${p.n})`);
  });
  // re-sign decisions: any listed term can be forced, or the player let go
  const decs = E.P.filter((p) => p.gm && p.ct !== 'MNR' && p.yDec && p.yDec[0] && p.yDec[0].opts);
  ok(decs.length > 0, 'there are re-sign decisions in the window');
  decs.slice(0, 60).forEach((p) => {
    const d = p.yDec[0], y = d.y;
    const go = E.costPath(p, p.yWar, { dec: { [y]: 0 } });
    ok(go.cost.slice(y).every((v) => v === null) && same(go.cost.slice(0, y), p.yCost.slice(0, y)), `let go: off the books from the decision on, unchanged before it (${p.n})`);
    d.opts.forEach((o) => {
      const cp = E.costPath(p, p.yWar, { dec: { [y]: o.L } });
      const yrs = cp.cost.slice(y, Math.min(7, y + o.L));
      ok(yrs.length > 0 && yrs.every((v) => near(v, o.price, 1e-9)), `forcing ${o.L} yr(s) puts ${o.price} on the books for that term (${p.n})`);
    });
    const m = d.model || d.pick;
    ok(same(E.costPath(p, p.yWar, { dec: { [y]: m ? m.L : 0 } }).cost, p.yCost), `forcing the model's own call changes nothing (${p.n})`);
  });
  // ELC lengths come from the contract sheet: every current ELC has 1 or 2 seasons left
  const elcs = E.P.filter((p) => p.gm && p.ct === 'ELC1');
  ok(elcs.every((p) => { const left = p.cy.filter((v) => typeof v === 'number').length; return left >= 1 && left <= 2; }), 'every current ELC has 1 or 2 seasons left on the sheet');
  const ends = (p) => p.cy.filter((v) => typeof v === 'number').length, ufa = elcs.filter((p) => p.cy[ends(p)] === 'UFA');
  ok(elcs.filter((p) => !ufa.includes(p)).every((p) => p.yDec && p.yDec[0] && p.yDec[0].kind === 'elcUp' && p.yDec[0].y === ends(p)), 'the ELC-up decision falls the summer the sheet says the ELC ends');
  ok(ufa.every((p) => !p.yDec.length && p.yStatus[ends(p)] === 'UFA'), 'an ELC the sheet ends in free agency has no re-sign options: ' + ufa.map((p) => p.n).join(', '));
  // the one-year $1.75M extension: written on next season's sheet as ELC1, then UFA
  const x = Object.assign({}, elcs[0], { cy: [1.75, 'UFA', null, null, null, null, null] }), cx = E.costPath(x, elcs[0].yWar);
  ok(cx.dec.length === 0 && cx.cost[0] === 1.75 && cx.status.slice(1).every((v) => v === 'UFA'), 'a one-year ELC extension ends in free agency, with no second set of ELC options');
}

// ---- a signed RFA deal ('RFA1' on file) is valued like any other contract: an overpaid season costs at least the dead cap of
// dropping him. Only a season the model re-signs him for ('RFA 3yr', 'ELC ext') can be declined for nothing (it counted as 0
// too until 2026-12-23: Zegras was 1.1 too high)
{
  const L = E.LENS_MODEL, want = (p, y) => {
    const c = p.yCost[y], w = Math.max(0, p.yWar[y]), st = p.yStatus[y], dy = E.dpwY(y);
    if (c === null) return 0;
    const v = w - L.lam * Math.max(0, c - E.RULES.minSalary) / dy;
    if (st === 'contract' || st === p.ct) return Math.max(v, E.deadCapCounts(p) ? -L.lam * E.RULES.deadCapPct * c / dy : 0);
    return /^RFA \d|^ELC ext/.test(st) ? Math.max(0, v) : v;
  };
  const rf = E.P.filter((p) => p.gm && p.ct === 'RFA1' && p.yVal), all = E.P.filter((p) => p.gm && p.yVal && p.yWar);
  ok(rf.length > 0 && rf.some((p) => want(p, 0) < 0), 'there are RFA1 deals, some overpaid this season');
  rf.forEach((p) => ok(near(p.yVal[0], want(p, 0)), `${p.n}: this season of a signed RFA deal is ${want(p, 0).toFixed(3)}, not ${p.yVal[0].toFixed(3)}`));
  all.forEach((p) => {
    const dv = E.YEARS.reduce((s, _, y) => s + Math.pow(L.disc, y) * want(p, y) * (y === 0 ? E.remFrac() : 1), 0);
    if (E.YEARS.length === 7) ok(near(p.DV, dv), `${p.n}: dynasty value worked out by hand from his WAR and contract path (${dv.toFixed(3)}, engine ${p.DV.toFixed(3)})`);
    ok(near(E.dvWith(p, L), p.DV), `${p.n}: the default lens gives the same value`);
  });
}

// ---- a team's category strength by hand: the average of its weeks (a 7-day week's worth of each count), rank and z
{
  const cl = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), NW = E.NW, R = E.REG_WEEKS, T = E.teams, n = T.length;
  const wk = (x, g) => ({ m: { PtD: x, G: x, A: x, GA2: 3 * x, PIM: x, SOG: x, STP: x, Hit: x, Blk: x, Tk: x, Cor: -x, W: x / 10, SHO: x / 100 }, v: {}, r: { GAA: g, SV: g === null ? null : 1 - g / 30, GAAv: 1, SVv: 1, gFail: 0 }, gpmf: [1] });
  const by = {}; T.forEach((t, i) => { by[t] = Array.from({ length: NW }, (_, w) => wk((10 + i + (w >= 4 ? i : 0)) * E.weeks[w].days / 7, i === 1 ? null : i === 2 && w % 2 ? null : 2 + i / 10)); });
  const a = E.teamCats(by), b = E.teamCats(by, 4), x0 = (i) => 10 + i + i * (R - 4) / R, col = (S, c) => T.map((t) => S.rank[t][c]);
  ok(T.every((t, i) => cl(a.avg[t][1], x0(i)) && cl(a.avg[t][3], 3 * x0(i)) && cl(b.avg[t][1], 10 + 2 * i) && cl(b.avg[t][10], -10 - 2 * i)), 'category strength: the average week, from the first one or from the next lock');
  ok(T.every((t, i) => i === 1 || cl(a.avg[t][12], 2 + i / 10)) && cl(a.avg[T[1]][12], 2 + (n - 1) / 10) && cl(a.avg[T[1]][13], 1 - (2 + (n - 1) / 10) / 30), '... GAA and SV% only over the weeks with a goalie; a team that never has one gets the worst');
  ok(JSON.stringify(col(a, 1)) === JSON.stringify(T.map((_, i) => n - i)) && JSON.stringify(col(a, 12)) === JSON.stringify(T.map((_, i) => (i === 1 ? n : i ? i : 1))) && JSON.stringify(col(a, 13)) === JSON.stringify(col(a, 12)) && JSON.stringify(col(b, 10)) === JSON.stringify(T.map((_, i) => i + 1)), '... ranked: most first, the lowest GAA first, no goalie last');
  const m = (n - 1) / 2, sd = Math.sqrt(T.reduce((s, _, i) => s + (i - m) * (i - m), 0) / n); ok(T.every((t, i) => cl(b.z[t][1], (i - m) / sd)) && b.z[T[0]][12] > 0 && b.z[T[n - 1]][12] < 0, '... and in standard deviations from the average team');
}

console.log(`${n - fails}/${n} checks passed`);
process.exit(fails ? 1 : 0);
