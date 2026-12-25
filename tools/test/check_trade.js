// Assertions for the trade / contention model and the cap rules. Exits non-zero on failure.
//   node tools/test/check_trade.js
const load = require('./load.js');
load(['data/league.js', 'data/prospects.js', 'assets/js/engine.js']);
const E = DP.E; E.init();
let fails = 0, n = 0;
const ok = (cond, msg) => { n++; if (!cond) { fails++; console.log('FAIL', msg); } };
const near = (a, b, tol) => Math.abs(a - b) <= (tol || 1e-6);
// the chances of 0, 1, 2 ... shutouts by hand: every way g starts can go (each a shutout with chance s), g as often as starts[g]
const shoHand = (starts, s) => { const out = starts.map(() => 0); starts.forEach((q, g) => { for (let z = 0; z < 1 << g; z++) { let k = 0; for (let i = 0; i < g; i++) k += z >> i & 1; out[k] += q * Math.pow(s, k) * Math.pow(1 - s, g - k); } }); return out; };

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
  const late = E.nextOnly();   // (after the deadline a deal does nothing for this season)
  ok(late ? uTop.now === 0 : uTop.now > 0, `${top} gains this season from ${vet.n}`);
  ok(uBot.total < 0, `${bottom} loses value when ${vet.n} leaves`);
  // this-season value scales with the win-now weight: a contender's now-gain per cat win beats the rebuilder's
  if (!late) ok(uTop.now / Math.max(1e-9, uTop.g0) > -uBot.now / Math.max(1e-9, -uBot.g0), 'contender weighs this season\'s wins more');
}
// later seasons of a skater (E.GP_NEXT, tools/research/next_share.py): his own games from his share of the season so far
// and a preseason share, the rest of 95% of the games at the replacement's per-game totals
{
  const short = E.P.filter((p) => p.r && p.war && !p.G && p.projGP > 0 && E.GP_SEASON * Math.max(p.avail, p.pre && p.pre[0] ? Math.min(1, p.pre[0] / E.GP_SEASON) : 0) > p.projGP + 1);
  ok(short.length > 10, `skaters short of their normal season to test (${short.length})`);
  const save = E.GP_FILL.S, W = E.W8, N = E.GP_NEXT, day = E.dataDay();
  const sk = E.P.filter((p) => p.r && p.war && !p.G && p.projGP > 0 && p.pre && typeof p.av === 'number');
  if (sk.length && sk.every((p) => E.nextShare(p) === null)) {   // model change 7 left out (docs/GO_LIVE.md): the rule until then, a share of the missed games carried and filled
    const noFill = (p) => { E.GP_FILL.S = 0; try { return E.futureWar(p); } finally { E.GP_FILL.S = save; } };
    const off = Math.max(...short.map((p) => {
      const a0 = p.pre && p.pre[0] ? Math.min(1, p.pre[0] / E.GP_SEASON) : 0, fill = E.GP_CARRY.S * (E.GP_SEASON * Math.max(p.avail, a0) - p.projGP), rep = E.repl[p.slot];
      return Math.abs(E.futureWar(p) - noFill(p) - E.CATS.filter((c) => c.grp === 'S').reduce((s, c) => s + W[c.k] * rep[c.k] / rep.gp * fill, 0));
    }));
    ok(off < 1e-9, `without model change 7: the fill adds exactly the replacement's value of the carried games (worst ${off})`);
  } else if (sk.length) {
    let worst = 0, better = 0;
    sk.forEach((p) => {
      const played = p.ytd ? p.ytd[0] : 0, T = p.nt26 ? Math.max(played, DP.nhl.sched[p.nt26].filter((r) => r[0] < day).length) : E.teamGP(p), rep = E.repl[p.slot], tot = E.seasonTotals(p);
      const perGame = (o, gp) => { const t = {}; Object.keys(o).forEach((k) => { t[k] = o[k] / gp; }); return t; }, his = perGame(tot, p.projGP), other = perGame(rep, rep.gp);
      const gain = E.CATS.filter((c) => c.grp === 'S').reduce((s, c) => s + W[c.k] * ((his[c.k] || 0) - other[c.k]), 0) > 0;   // a game of his is worth more than a replacement's
      const pre = Math.max((p.pre[0] || 0) / 84, 0.3, gain && T ? Math.min(0.9, played / T) : 0);
      const own = 84 * (0.2 * p.avail + 0.8 * (40 * Math.min(1, pre) + played) / (40 + T)), fill = Math.max(0, 84 * 0.95 - own), t2 = {};
      Object.keys(tot).forEach((k) => { t2[k] = his[k] * own + (E.CATS.some((c) => c.k === k && c.grp === 'S') ? other[k] * fill : 0); });
      worst = Math.max(worst, Math.abs(E.futureWar(p) - E.warOf(p, t2, rep).total));
      better += gain;
    });
    ok(worst < 1e-9, `a later season: his own games (preseason share, season so far, recent weeks) + the replacement's up to 95% (${sk.length} skaters, ${better} above a replacement a game; worst ${worst})`);
    // one missed game is one missed game: 0.1 less in how often he plays now moves a later season by 0.02 of the games
    const reg = sk.filter((p) => p.avail > 0.8 && p.ytd);
    ok(reg.every((p) => near(E.nextShare(p) - E.nextShare(Object.assign({}, p, { avail: p.avail - 0.1 })), 0.1 * N.now, 1e-12)) && N.now <= 0.3, `a missed game moves the later seasons by ${(8.4 * N.now).toFixed(1)} games, not by 5 to 8 (${reg.length} regulars)`);
  }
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
// th = share x the replacement's season against nothing; goalies age the WAR alone, from a value pulled toward the middle (E.G_KEEP)
{
  ok(E.repl.F.val > 8 && E.repl.D.val > 8, `replacement skaters' production against nothing is positive (F ${E.repl.F.val.toFixed(1)}, D ${E.repl.D.val.toFixed(1)})`);
  ok(E.AGE_PROD.S > 0 && E.AGE_PROD.S < 1 && E.AGE_PROD.G === 0, 'skaters age part of the production, goalies none');
  const nhl = E.P.filter((p) => p.r && p.war && p.projGP >= 20 && p.yWar && !p._pros);
  let worst = 0, n = 0;
  nhl.forEach((p) => {
    const m0 = E.ageMult(p.slot, p.age || 25), wF = E.futureWar(p), lg = E.laterGames(p), th = p.G ? 0 : E.AGE_PROD.S * E.repl[p.slot].val * (lg ? Math.min(1, lg.own / (84 * 0.95)) : 1);
    for (let y = 1; y < 7; y++) {
      let ratio = Math.min(1.8, E.ageMult(p.slot, (p.age || 25) + y) / Math.max(0.2, m0));
      if (p.G && ratio < 1) ratio = Math.max(0, 1 + E.G_DECLINE * (ratio - 1));   // goalies decline twice as fast
      worst = Math.max(worst, Math.abs(p.yWar[y] - (((p.G ? E.G_KEEP.to + E.G_KEEP.share * (wF - E.G_KEEP.to) : wF) + th) * ratio - th)));
      n++;
    }
  });
  ok(n > 1000 && worst < 1e-9, `later seasons: (WAR + share x replacement) x age ratio - share x replacement (${n} player-seasons, worst ${worst})`);
  // a young skater just under replacement climbs above it as he grows; a veteran declines by more than his surplus
  const young = { slot: 'F', G: false }, m20 = E.ageMult('F', 20), m25 = E.ageMult('F', 25);
  ok(E.ageWar(young, -1, 25, m20) > 0, 'a 20-year-old forward at -1 WAR is above replacement at 25');
  ok(E.ageWar(young, 5, 34, E.ageMult('F', 33)) < 5 * E.ageMult('F', 34) / E.ageMult('F', 33), 'a 33-year-old forward falls by more than his surplus x the curve');
  ok(near(E.ageWar(young, 3.7, 25, m25), 3.7, 1e-12), 'no change at the same point of the curve');
  const g = { slot: 'G', G: true }, pull = (w) => E.G_KEEP.to + E.G_KEEP.share * (w - E.G_KEEP.to);
  ok(near(E.ageWar(g, 4, 35, E.ageMult('G', 30)), pull(4) * (1 + E.G_DECLINE * (E.ageMult('G', 35) / E.ageMult('G', 30) - 1)), 1e-12), 'goalies: the pulled WAR x the curve, its decline doubled');
  ok(near(E.ageWar(g, 2, 26, E.ageMult('G', 24)), pull(2) * E.ageMult('G', 26) / E.ageMult('G', 24), 1e-12), 'goalies: growth as the curve');
  // what 21 seasons gave (tools/research/goalie_keep.js), one and four seasons later: a 24-year-old worth 8.9 wins now (Jesper Wallstedt, fifth
  // in the league with 11.5 a season) is a good goalie later, not the best of all of them, and a backup is worth a little, not nothing
  const later = (w, a, k) => E.ageWar(g, w, a + k, E.ageMult('G', a));
  if (E.G_KEEP.share === 1) console.log('  (change 9 of docs/MODEL_CHANGES.md is left out in engine.js)');
  else ok(later(8.9, 24, 1) < 7.5 && later(8.9, 24, 4) < 8 && later(8.9, 24, 1) > 5, 'a young goalie after a big season comes back to the pack (' + later(8.9, 24, 1).toFixed(1) + ', ' + later(8.9, 24, 4).toFixed(1) + ')');
  if (E.G_KEEP.share < 1) ok(later(7, 28, 1) < 5.5 && later(-1, 28, 1) > 0.5 && later(-1, 28, 1) < 2, 'a good goalie of 28 gives less next season than now, one just under a replacement a little');
  ok(E.ageWar({ slot: 'G', G: true }, 3, 40, E.ageMult('G', 34)) >= 0 && near(E.ageRatio('G', 30, 35), 1 + E.G_DECLINE * (E.ageMult('G', 35) / E.ageMult('G', 30) - 1), 1e-12) && E.ageRatio('F', 30, 35) === E.ageMult('F', 35) / E.ageMult('F', 30), 'E.ageRatio: goalie decline doubled, never below 0; skaters as the curve');
}
// a regular of last season with under 20 games in this one (hurt since October): his later seasons are the normal path times what is left of it
// at his age, not 0.0 for good (tools/research/short_season.py); from 10 games on everybody's grows into the path of the players with 20
if (!E.SHORT) {   // (the owner's no to it: as before, nothing later for anybody under 20 games)
  console.log('  (change 10 of docs/MODEL_CHANGES.md is left out in engine.js)');
  ok(E.P.every((p) => !(p.r && p.war && p.projGP < 20 && !p._pros) || p.yWar.slice(1).every((x) => x === 0)), 'without E.SHORT nobody under 20 games has a later season');
} else {
  const S = E.SHORT, was = (p) => p.s25[0] >= (p.G ? S.was.G : S.was.S), left = (p) => Math.max(0, Math.min(1, (S.none - E.prosAge(p)) / (S.none - S.full)));
  const few = E.P.filter((p) => p.r && p.war && p.projGP < 20 && !p._pros), far = (p) => Math.max(0, Math.min(1, (p.projGP - S.join) / (S.gp - S.join))), share = (p) => { const l = was(p) ? left(p) : 0; return l + (1 - l) * far(p); }, old = few.filter((p) => share(p) > 0);
  ok(E.P.every((p) => { const l = (p.h || []).find((x) => x[0] === DP.meta.seasonId - 10001); return (l ? l[1] : 0) === (p.s25[0] || 0); }), 'last season\'s games are the same in both places the data has them (p.s25 is there from the first page on, p.h comes later)');
  ok(few.every((p) => near(p.yWar[0], far(p) && far(p) * E.seasonWar(p), 1e-9)) && few.filter((p) => !old.includes(p)).every((p) => p.yWar.every((x) => x === 0)), `up to ${S.join} games and no regular last season, or ${S.none} and up: nothing later`);
  ok(old.every((p) => { const m0 = E.ageMult(p.slot, p.age), g = E.laterGames(p), w = p.G ? far(p) * E.futureWar(p) + (1 - far(p)) * E.futureWar(p, 0) : E.futureWar(p); return [1, 2, 3, 4, 5, 6].every((y) => near(p.yWar[y], share(p) * E.ageWar(p, w, p.age + y, m0, g ? g.part : 1), 1e-9)); }), `under 20 games: the share of the path that is left at his age, and by his games (${old.length})`);
  // the same good player with 8 games this season instead of his own, at three ages, and as a man without a last season
  const cut = (p, o, g) => { const f = (g || 8) / p.p26[0], q = Object.assign({}, p, { p26: p.p26.map((v, i) => (p.G && (i === 2 || i === 3) ? v : v * f)), ytd: p.ytd && [8].concat(p.ytd.slice(1)) }, o); E.revalue(q); return q; };
  const dob = (y) => (E.Y0 - y) + '-06-15', mid = Math.floor((S.full + S.none) / 2), good = ['F', 'D', 'G'].map((s) => E.P.filter((p) => p.gm && p.slot === s && was(p) && p.age > 25 && !p._pros).sort((a, b) => b.WAR - a.WAR)[0]);
  good.forEach((p) => { const y = cut(p, { dob: dob(S.full - 1) }), m = cut(p, { dob: dob(mid) }), o = cut(p, { dob: dob(35) }), n = cut(p, { dob: dob(S.full - 1), s25: p.s25.map(() => 0) });
    ok(y.yWar[0] === 0 && y.yWar[1] > 1 && m.yWar[1] > 0 && m.yWar[1] < y.yWar[1] && o.yWar.every((x) => x === 0) && n.yWar.every((x) => x === 0), `${p.slot} ${p.WAR.toFixed(1)} WAR, 8 games this season: ${y.yWar[1].toFixed(1)} next season at ${S.full - 1}, ${m.yWar[1].toFixed(1)} at ${mid}, nothing at 35 or without a season before`);
    ok(E.dvRange(y).hi >= y.DV && E.dvRange(y).lo <= y.DV, '... and his value is inside its range');
    // one game more or less around 20 (and around 10) moves nothing much, at any age: until 2026-12-25 up to 13.7 points of value
    [22, 26, 31, 35].forEach((a) => [S.join, S.gp].forEach((g) => { const x = cut(p, { dob: dob(a), age: p.age + a - E.prosAge(p) }, g - 0.1), z = cut(p, { dob: dob(a), age: p.age + a - E.prosAge(p) }, g + 0.1);
      ok(Math.abs(x.DV - z.DV) < 0.6 && Math.abs(E.dvRange(x).hi - E.dvRange(z).hi) < 3, `${p.slot} at ${a}, ${g - 0.1} and ${g + 0.1} games: worth ${x.DV.toFixed(1)} and ${z.DV.toFixed(1)}`); })); });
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
    if (u0.g0 > 1e-6) ok(u1.g0 < u0.g0, `${team} gains less from hitter ${hitter.n} when it punts hits + PIM (${u0.g0.toFixed(3)} -> ${u1.g0.toFixed(3)})`);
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
  ok(near(c[0].total, all0 - c[0].ir - c[0].mn + pen0, 1e-6), `this season's cap total = salaries - IR - minors + penalties for ${t}`);
  const onCap = E.rosters[t].filter((p) => p.fs === 'A' || p.fs === 'R').reduce((s, p) => s + (typeof p.cy[0] === 'number' ? p.cy[0] : 0), 0);
  ok(near(c[0].total, onCap + pen0, 1e-6), `this season's cap total = Active + Bench salaries + penalties for ${t}`);
  ok(c.slice(1).every((y, i) => near(y.total, E.rosters[t].reduce((s, p) => s + (typeof p.cy[i + 1] === 'number' ? p.cy[i + 1] : 0), 0) + E.penaltiesOf(t).reduce((s, d) => s + (d.amt[i + 1] || 0), 0), 1e-6)), `later seasons count every contract for ${t}`);
  ok(near(c[0].space, c[0].cap - c[0].total, 1e-9), `space = cap - total for ${t}`);
});

// ---- in-season proration: this season's value shrinks as weeks lock; later seasons don't
{
  const vet2 = E.P.filter((p) => p.gm && p.yVal && p.yVal[0] > 2).sort((a, b) => b.yVal[0] - a.yVal[0])[0];
  const remNow = E.remFrac(), dv0 = vet2.DV, later0 = vet2.yVal.slice(1).reduce((s, v, i) => s + Math.pow(E.DISCOUNT, i + 1) * v, 0);
  ok(near(E.remFrac(), 1, 1e-9) || E.lockWeek() !== 0, 'full season ahead before week 1 locks');
  DP.nowOverride = (E.Y0 + 1) + '-01-28T15:00:00Z'; E.init();
  const v2 = E.byId[vet2.id], rem = E.remFrac();
  ok(rem > 0.1 && rem < 0.5, `about a quarter of the season left at the deadline (${rem.toFixed(2)})`);
  if (rem < remNow) ok(v2.DV < dv0, `${v2.n}: market value lower at the deadline (${dv0.toFixed(1)} → ${v2.DV.toFixed(1)})`);   // (less is left than today: not from the deadline on)
  ok(near(v2.DV, later0 + v2.yVal[0] * rem, 1e-6), 'DV = remaining share of this season + later seasons');
  DP.nowOverride = (E.Y0 + 1) + '-05-01T15:00:00Z'; E.init();
  ok(near(E.remFrac(), 0), 'nothing left after the last lock');
  ok(E.teams.every((t) => near(E.gain(t, [E.rosters[t][0]], []).total, 0)), 'no this-season gain after the last lock');
  DP.nowOverride = null; E.init();
}

// ---- in-season calendar: injuries and graduation are counted from today, not from opening night
{
  const Y = E.Y0, mid = Y + '-11-10T15:00:00Z';
  DP.nowOverride = mid; E.init();
  const lw = E.lockWeek(), guy = E.P.find((p) => p.gm && p.r && !p.inj && p.projGP > 60);
  ok(lw > 3, `mid-November is past week 4 (lock week index ${lw})`);
  guy.inj = ['IR', 'test', 'Week-to-week', Y + '-11-07', 0];
  ok(E.injuredOut(guy, lw - 1) && E.injuredOut(guy, lw) && E.injuredOut(guy, lw + 1) && !E.injuredOut(guy, lw + 2), 'week-to-week in November = out this week and the next two lineup weeks, back after');
  guy.inj = ['OUT', 'test', '', Y + '-11-09', 0];
  ok(E.injuredOut(guy, lw) && !E.injuredOut(guy, lw + 1), 'out with no timeline = out for the week being set only');
  guy.inj = ['DTD', 'test', '', Y + '-11-09', 0];
  ok(!E.injuredOut(guy, lw), 'day-to-day is not treated as out');
  guy.inj = ['IR', 'test', 'Season', Y + '-11-09', 0];
  ok(E.injuredOut(guy, E.NW - 1), 'out for the season = out every week');
  delete guy.inj;
  E.teams.forEach((t) => {
    const c = E.lineupCheck(t, lw);
    // someone hurt keeps his place only when nobody healthy on the bench can take it (a short roster in September)
    const io = c ? c.opt.lu.F.concat(c.opt.lu.D, c.opt.lu.G).map((x) => x.p) : [], can = (a, b) => (a.G || b.G ? !!a.G === !!b.G : ['F', 'D'].some((k) => a.pos.includes(k) && b.pos.includes(k)));
    const spare = E.rosters[t].filter((p) => p.r && p.fs === 'R' && !io.includes(p) && !E.injuredOut(p, lw) && E.games(p, lw).N);
    if (c) ok(c.start.every((x) => !E.injuredOut(x.p, lw)) && io.every((p) => !E.injuredOut(p, lw) || (p.fs === 'A' && !spare.some((q) => can(p, q)))), `lineup check never suggests an injured player (${t})`);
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
  DP.nowOverride = Y + '-09-20T12:00:00Z'; E.init();
  ok(E.P.filter((p) => p.r && p.nt26).every((p) => near(E.remGP(p), p.projGP, 1e-6)), 'before the season, games left = the full projection');
  guy.inj = ['IR', 'test', 'Week-to-week', Y + '-09-18', 0];
  ok(E.lockWeek() === 0 && E.injuredOut(guy, 0) && E.injuredOut(guy, 1) && !E.injuredOut(guy, 2), 'before the season the count starts at week 1');
  delete guy.inj;
  avs.forEach(([p, a, pre, ytd]) => { if (a !== undefined) p.av = a; if (pre !== undefined) p.pre = pre; if (ytd !== undefined) p.ytd = ytd; });
  DP.nowOverride = null; E.init();
}

// ---- league draft order for the mock draft
const YN = E.Y0 + 1, next = (DP.league.picks || []).filter((p) => p.year === YN);
ok(next.length === E.teams.length * (DP.league.rounds || 3), `${YN} has ${E.teams.length * 3} picks (got ${next.length})`);
ok(next.every((p) => E.rosters[p.owner] && E.rosters[p.orig]), `every ${YN} pick has a valid owner and original team`);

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
  const a = E.teams[0], b = E.teams[1], mv = [{ asset: { kind: 'cap', amt: 3, cur: true }, from: a, to: b }], now0 = DP.nowOverride, dl = Date.parse(E.RULES.tradeDeadline); E.contention();
  if (dl) DP.nowOverride = new Date(dl - 864e5).toISOString();   // while deals can still be made (after the deadline this season's cap is worth nothing in one)
  const u = E.tradeUse(mv);
  ok(u[b].cap > 0 && u[a].cap < 0 && near(u[b].capIn, 3) && near(u[a].capIn, -3), 'cap-only trade: receiver up, sender down');
  ok(near(u[b].cap / u[b].k[0], -u[a].cap / u[a].k[0], 1e-9), 'cap use value scales with the win-now weight');
  ok(near(u[b].total, u[b].cap, 1e-9) && near(u[a].total, u[a].cap, 1e-9), 'cap-only trade moves nothing else');
  const tv = E.tradeValue(mv);
  ok(near(tv[a].net, -tv[b].net, 1e-9) && tv[b].net > 0, 'market value of cap is zero-sum');
  // a lens that leaves this season out leaves its cap space out, as everywhere else: the one after the deadline (it still counted
  // in full until the last regular week locked, 2026-12-23) and the custom one set to 0
  const w0 = E.tradeUse(mv, Object.assign({}, E.LENS_MODEL, { now: 0 })), w2 = E.tradeUse(mv, Object.assign({}, E.LENS_MODEL, { now: 2 }));
  ok(w0[b].total === 0 && w0[a].total === 0 && near(w2[b].total, 2 * u[b].total, 1e-9), 'cap in a deal: counted by the lens\'s weight on this season, none at 0');
  if (vet) { const n = (now) => Object.assign({}, E.LENS_MODEL, { now }), u1 = E.useValue(top, [vet], [], n(1)), v0 = E.valueGap(vet, top, n(0)); ok(E.useValue(top, [vet], [], n(0)).now === 0 && near(E.useValue(top, [vet], [], n(2)).now, 2 * u1.now, 1e-9) && near(E.valueGap(vet, top, n(2)) - v0, 2 * (E.valueGap(vet, top, n(1)) - v0), 1e-9) && Math.abs(E.valueGap(vet, top, n(1)) - v0) > 1e-6, 'a player in a deal: this season by the lens\'s weight on it'); }
  if (dl) { DP.nowOverride = new Date(dl + 864e5).toISOString(); const x = E.tradeUse(mv); ok(x[b].total === 0 && x[a].total === 0, 'cap in a deal: this season\'s is worth nothing once trades are closed'); }
  DP.nowOverride = now0;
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
  // the team may release him at graduation: his value never goes below zero for an ELC nobody has to sign, and the path
  // (cap space, planner, contracts) still has the ELC teams really sign
  const mnr = E.P.filter((p) => p.gm && p.ct === 'MNR'), later = (p) => p.yVal.reduce((s, v, y) => s + Math.pow(E.DISCOUNT, y) * v * (y ? 1 : E.remFrac()), 0);
  ok(mnr.every((p) => p.DV > -1e-9), 'no MNR player is worth less than nothing: ' + mnr.filter((p) => p.DV <= -1e-9).map((p) => p.n).join(', '));
  ok(mnr.every((p) => near(p.DV, later(p), 1e-6)), 'an MNR player\'s value is the sum of his seasons');
  ok(mnr.filter((p) => p.grad !== null && p.grad < 6).every((p) => p.yStatus[p.grad + 1] === 'ELC' && p.yCost[p.grad + 1] === E.RULES.elcSalary), 'every graduate has his ELC on the books');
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
  rf.forEach((p) => ok(near(p.yVal[0], want(p, 0)), `${p.n}: this season of a signed RFA deal is ${want(p, 0).toFixed(3)}, not ${p.yVal[0].toFixed(3)}`));
  all.forEach((p) => {
    // a prospect's team may release him when he graduates: his seasons from the ELC on count together, and never under 0
    const first = p.ct === 'MNR' ? p.yStatus.findIndex((q) => q !== 'MNR') : -1, part = (yes) => E.YEARS.reduce((s, _, y) => s + (yes(y) ? Math.pow(L.disc, y) * want(p, y) * (y === 0 ? E.remFrac() : 1) : 0), 0);
    const dv = first < 0 ? part(() => true) : part((y) => y < first) + Math.max(0, part((y) => y >= first));
    if (E.YEARS.length === 7) ok(near(p.DV, dv), `${p.n}: dynasty value worked out by hand from his WAR and contract path (${dv.toFixed(3)}, engine ${p.DV.toFixed(3)})`);
    ok(near(E.dvWith(p, L), p.DV), `${p.n}: the default lens gives the same value`);
  });
}

// ---- the rules worked out by hand on made-up contracts, rosters and settings (2026-12-23, from tools/test/mutate.js: small
// bugs planted in these sums got past every check above, which compare the site with itself). Real players are only used for
// their place in the league; the settings are put back at the end
{
  const R0 = E.RULES, C0 = DP.meta.capByYear, Y = E.Y0, near2 = (a, b) => near(a, b, 1e-9), eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')');
  const pad = (a) => a.concat(new Array(7).fill(null)).slice(0, 7), t0 = E.teams[0], t1 = E.teams[1];
  E.RULES = Object.assign({}, R0, { minSalary: 1, deadCapPct: 0.5, deadCapContracts: ['BID', 'ELC1', 'RFA1'], irCapExempt: true, minorsCapExempt: true, elcSalary: 1.5, elcYears: 2, elcExt: 1.75, elcMenu: { 2: 2.5, 3: 4, 4: 5.5, 5: 7, 6: 9 },
    rfaPrem: [1, 1.5, 1.5, 1.5, 1.75, 1.75], rfaAge: 27, initFormula: { base: [1, 1, 2, 3, 4, 5], mult: [1, 1.5, 1.5, 1.5, 1.75, 1.75] }, htdPct: 0.1, gradSkater: 84, gradGoalie: 42,
    bands: { [Y - 1]: { bands: [[1, 2.4, 1], [2.5, null, 6]] }, [Y]: { bands: [[1, 2.9, 1], [3, 4.4, 2], [4.5, 7.4, 3], [7.5, 9.9, 4], [10, 13.9, 5], [14, null, 6]] }, [Y + 2]: { bands: [[1, 4.9, 1], [5, null, 3]] } } });
  DP.meta.capByYear = [100, 110, 120];
  try {
    // auction bands: the bid sets the years; each set holds from its summer until a newer one
    eq([1, 2.9, 2.95, 3, 4.4, 4.5, 7.4, 7.5, 9.9, 10, 13.9, 14, 30].map((x) => E.bandTerm(x, 0)), [1, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6], 'bands: years by winning bid, at both ends of every band');
    eq([-1, 0, 1, 2, 3].map((y) => E.bandTerm(5, y)), [3, 3, 3, 3, 3], 'bands: $5M is 3 years under either set');
    eq([0, 1, 2, 5].map((y) => E.bandTerm(3, y)), [2, 2, 1, 1], 'bands: a newer set counts from its own summer on');
    eq([Y - 5, Y - 1, Y, Y + 1, Y + 9].map((y) => E.bandsFor(y).length), [1, 2, 6, 6, 2], 'bands: the set of a given summer');
    // the cap by season; the last one known goes on
    eq([-1, 0, 1, 2, 3, 6].map(E.capY), [100, 100, 110, 120, 120, 120], 'cap by season, the last one carried on');
    ok(near2(E.dpwY(2), E.dollarPerWAR * 1.2) && near2(E.dpwY(0), E.dollarPerWAR), 'dollars per win grow with the cap');
    // re-sign prices
    const pr = (st) => E.resignOptions(st).map((o) => [o.L, o.price, o.next]);
    eq(pr({ kind: 'elcUp' }), [[1, 1.75, 'ufa'], [2, 2.5, 'rfa'], [3, 4, 'rfa'], [4, 5.5, 'rfa'], [5, 7, 'rfa'], [6, 9, 'rfa']], 'an ELC that is up: the menu, or one more year at $1.75M and then free agency');
    eq(pr({ kind: 'rfa', base: 4 }), [[2, 6, 'rfa'], [3, 6, 'rfa'], [4, 8.25, 'rfa'], [5, 12.25, 'rfa'], [6, 15.75, 'rfa']], 'a post-ELC deal that is up: base x 1.5 or 1.75, the base the bigger of his own and the menu\'s');
    eq(E.resignOptions({ kind: 'rfa', base: 4 }).map((o) => o.base), [4, 4, 5.5, 7, 9], '... and the base never goes down');
    eq(pr({ kind: 'rfaInit', sal: 4 }), [[1, 5, 'rfa'], [2, 7, 'rfa'], [3, 8, 'rfa'], [4, 9, 'rfa'], [5, 11, 'rfa'], [6, 12, 'rfa']], 'an auction contract that is up: the sheet\'s formula (multiple x salary + add-on)');
    eq(E.extPrices(4), [5, 7, 8, 9, 11, 12], 'the same prices on the extension table');
    eq(E.extPrices(2.33, { base: [1, 0.5], mult: [1.5, 1.75] }), [4.5, 4.58], '... on a formula given, to the cent, half a cent up');
    // whole cents, half a cent up, as the auction room asks for them: 1.75 x $2.9M + $4M read $9.07M in the planner and $9.08M in the auction
    eq([pr({ kind: 'rfaInit', sal: 2.9 })[4][1], E.extPrices(2.9)[4], E.htdPrice(1.65), E.htdPrice(9.05)], [9.08, 9.08, 1.49, 8.15], 'prices are whole cents where they are worked out, half a cent up');
    { const bad = [], c100 = (x) => Math.round(+(x * 100).toFixed(4)), whole = (x) => c100(x) / 100 === x; for (let c = 100; c <= 1500; c += 5) { pr({ kind: 'rfaInit', sal: c / 100 }).forEach((o, i) => { const M = E.initFormula(), w = Math.floor((M.mult[i] * 100 * c + M.base[i] * 1e4) / 100 + 0.5); if (!whole(o[1]) || c100(o[1]) !== w) bad.push([c, o[0], o[1], w]); }); const h = Math.floor(c * Math.round(100 * (1 - E.RULES.htdPct)) / 100 + 0.5); if (c100(E.htdPrice(c / 100)) !== h) bad.push(['htd', c, E.htdPrice(c / 100), h]); }
      ok(!bad.length, '... for every salary and bid up to $15M, as counted in whole cents', bad.slice(0, 5)); }
    // the value of an option: (minimum salary + wins above 0 x dollars per win that season - price), discounted by season
    {
      const d = E.DISCOUNT, w = [9, 2, -1, 3, 4, 5, 6], v = (y, k) => Math.pow(d, k) * (1 + Math.max(0, w[y]) * E.dollarPerWAR * E.capY(y) / 100 - 2);
      ok(near2(E.optionValue({ yWar: w }, { L: 3, price: 2 }, 1), v(1, 0) + v(2, 1) + v(3, 2)), 'the value of a re-sign option, season by season');
      ok(near2(E.optionValue({ yWar: [] }, { L: 3, price: 2 }, 5, w), v(5, 0) + v(6, 1) + v(6, 2)), '... seasons past the window count as the last one');
    }
    // what a contract costs by season and what happens when it ends
    const man = (o) => Object.assign({ gm: t0, ct: 'BID', slot: 'F', pos: 'F', dob: (Y - 20) + '-01-15', age: 20.7, cgp: 300, gradThr: 84, sal26: 4, yWar: [5, 5, 5, 5, 5, 5, 5] }, o, { cy: pad(o.cy || [4, 'RFA']) });
    const path = (o, plan) => { const p = man(o), c = E.costPath(p, p.yWar, plan); return [c.cost, c.status, c.dec.map((d) => [d.y, d.kind, d.pick ? d.pick.L : null])]; };
    eq(path({ cy: [4, 4, 'UFA'] }), [[4, 4, null, null, null, null, null], ['BID', 'contract', 'UFA', 'UFA', 'UFA', 'UFA', 'UFA'], []], 'a contract that ends in free agency');
    eq(path({ ct: 'BID', cy: [4, 'RFA'] }, { dec: { 1: 2, 3: 2, 5: 6 } }), [[4, 7, 7, 11.5, 11.5, 25.13, 25.13], ['BID', 'RFA 2yr', 'RFA 2yr', 'RFA 2yr', 'RFA 2yr', 'RFA 6yr', 'RFA 6yr'], [[1, 'rfaInit', 2], [3, 'rfaInit', 2], [5, 'rfaInit', 6]]], 'an auction contract re-signed and re-signed again: the formula on the salary before it');
    eq(path({ ct: 'ELC1', cy: [1.5, 'RFA'], sal26: 1.5 }, { dec: { 1: 3, 4: 2, 6: 0 } }), [[1.5, 4, 4, 4, 6, 6, null], ['ELC1', 'RFA 3yr', 'RFA 3yr', 'RFA 3yr', 'RFA 2yr', 'RFA 2yr', 'UFA'], [[1, 'elcUp', 3], [4, 'rfa', 2], [6, 'rfa', null]]], 'an ELC re-signed for 3 years at $4M, then 2 more at 1.5 x $4M');
    eq(path({ ct: 'ELC1', cy: [1.5, 1.5, 'RFA'], sal26: 1.5 }, { dec: { 2: 1 } }), [[1.5, 1.5, 1.75, null, null, null, null], ['ELC1', 'contract', 'ELC ext', 'UFA', 'UFA', 'UFA', 'UFA'], [[2, 'elcUp', 1]]], 'one more ELC year, then free agency');
    // the age line: 27 on June 30 before the season is a free agent, 27 the day after is not; an ELC that is up has no age line
    const dec1 = (o) => { const p = man(o), c = E.costPath(p, p.yWar, { dec: { 1: 2, 3: 0 } }); return [c.dec[0].why || '', c.cost[1]]; };
    eq([dec1({ dob: (Y - 26) + '-06-30' }), dec1({ dob: (Y - 26) + '-07-01' }), dec1({ dob: (Y - 27) + '-03-01', ct: 'ELC1', sal26: 1.5, cy: [1.5, 'RFA'] })], [['age', null], ['', 7], ['', 2.5]], 'RFA rights: under 27 on June 30, the birthday itself included');
    // the $0 prospect: free through the season he reaches the line, the ELC the summer after, then the ELC menu
    const kid = (o) => Object.assign(man({ ct: 'MNR', cy: [0], sal26: 0, cgp: 60, projGP: 60, pre: [82], ytd: [36], yWar: [1, 1, 1, 1, 1, 1, 1], _pros: { p: 0.9, eta: 2, arrGP: [0, 10, 20, 30, 40, 50, 60] } }), o);
    eq([kid({}), kid({ cgp: 59 }), kid({ cgp: 50 }), kid({ cgp: 49 }), kid({ cgp: 90 }), kid({ cgp: 84 }), kid({ G: true, gradThr: 42, cgp: 18 }), kid({ ct: 'BID' }), kid({ cgp: -200 })].map(E.gradYear), [0, 1, 1, 2, 0, 0, 0, null, null], 'the season he reaches the games line: with the games left this season, then the projected ones');
    eq([kid({ cgp: 0, _pros: { p: 0.9, eta: 2 } }), kid({ cgp: 24, _pros: { p: 0.9, eta: 2 } }), kid({ cgp: 23, _pros: { p: 0.9, eta: 2 } }), kid({ cgp: 0, _pros: { p: 0.2, eta: 2 } }), kid({ cgp: 0, G: true, gradThr: 42, _pros: { p: 0.9, eta: 1 } })].map(E.gradYear), [3, 2, 3, 4, 1], '... without games by season: 60% of 60 (30 for a goalie) the season he arrives, then 80%, half of it for a long shot');
    const mk = (o, plan) => { const p = kid(o), c = E.costPath(p, p.yWar, plan); return [c.grad, c.cost, c.status.slice(0, 5)]; };
    eq(mk({}, { dec: { 3: 0 } }), [0, [0, 1.5, 1.5, null, null, null, null], ['MNR', 'ELC', 'ELC', 'UFA', 'UFA']], 'a prospect who gets there this season: $0 now, two ELC years from next season');
    eq(mk({ cgp: 50 }, { elc: 1, dec: { 3: 2, 5: 0 } }), [1, [0, 0, 1.5, 2.5, 2.5, null, null], ['MNR', 'MNR', 'ELC', 'RFA 2yr', 'RFA 2yr']], '... next season, a one-year ELC, then 2 years at $2.5M');
    eq(mk({ cgp: -200 }), [null, [0, 0, 0, 0, 0, 0, 0], ['MNR', 'MNR', 'MNR', 'MNR', 'MNR']], '... never in the window: $0 throughout');
    eq(path({ gm: null, cy: [4, 4] }), [pad([]), new Array(7).fill('FA'), []], 'a free agent has no contract to follow');
    ok(near2(E.ageJune30({ age: 26 }, 1), 26.79) && E.ageJune30({ dob: Y - 26 + '-06-30' }, 1) === 27 && near(E.ageJune30({ dob: Y - 26 + '-01-01' }, 1), 27.5, 0.01), 'age on June 30, by birthday or, without one, by the age on file in mid-September');
    ok(['-07-01', '-07-02', '-07-15'].every((d) => { const a = E.ageJune30({ dob: Y - 26 + d }, 1); return a.toFixed(1) === '26.9' && a > 26.9; }), 'born in July: 26.9 on June 30, not "27.0" beside "RFA"');
    // dead cap: half of every season left, for an auction, RFA or ELC deal; nothing for the rest
    eq(['BID', 'RFA1', 'ELC1', 'FA', 'MNR'].map((ct) => E.deadCap({ ct, cy: pad([10, 8, 'UFA']) }).slice(0, 3)), [[5, 4, 0], [5, 4, 0], [5, 4, 0], [0, 0, 0], [0, 0, 0]], 'dead cap: 50% of each season left on BID, RFA1 and ELC contracts only');
    E.RULES.deadCapContracts = ['FA']; eq(['BID', 'FA'].map((ct) => E.deadCap({ ct, cy: pad([10]) })[0]), [0, 5], '... or whichever contracts the league file lists'); E.RULES.deadCapContracts = ['BID', 'ELC1', 'RFA1'];
    {
      const rem = E.remFrac(), want = 2 + E.LAMBDA * (5 / E.dpwY(0) * rem + E.DISCOUNT * 4 / E.dpwY(1)), p = { ct: 'BID', DV: 2, cy: pad([10, 8, 'UFA']), yVal: [1, 1, 0, 0, 0, 0, 0] };
      const way = (lo, hi) => { p._rng = { v: E.version, path: { lo: { yVal: lo }, hi: { yVal: hi } } }; return p; }, d = E.DISCOUNT; way(p.yVal, p.yVal);
      ok(near2(E.dropCost(p), want) && near2(E.dropCost({ ct: 'FA', DV: 2, cy: p.cy }), 2), 'the cost of a drop: his value plus the dead cap, this season\'s for the part left');
      eq(E.dropKey(p, 3), [Math.floor(want / 0.5), 900, 3, 2], '... and the order of the drops');
      // what he may still become: 0.3 of the good path and of the bad one, 0.4 of the expected; the next season's list counts from there
      ok(near2(E.dropUp(way([-1, -1, 0, 0, 0, 0, 0], [1, 3, 4, 0, 0, 0, 0])), 0.3 * ((2 + 0) * d - 2 * d + (0 - 2) * 1 + 4 * d * d)) && near2(E.dropUp(p, 1), 0.3 * 4 * d * d), 'the upside a drop gives away, from this season or a later one');
      ok(E.dropUp(way([-3, -3, 0, 0, 0, 0, 0], [2, 2, 0, 0, 0, 0, 0])) === 0 && E.dropUp(way([0, 0, 0, 0, 0, 0, 0], [2, 2, 0, 0, 0, 0, 0])) < 1e-9, '... never below nothing, and none when he can go down as far as up');
      const lost = { ct: 'RFA1', DV: -2.1, cy: pad([3.8, 3.8, 3.8, 'UFA']), yVal: [-0.2, -0.9, -0.8, 0, 0, 0, 0], _rng: { v: E.version, path: { lo: { yVal: [-0.2, -0.9, -0.8, 0, 0, 0, 0] }, hi: { yVal: [-0.2, 1.5, 2.6, 0, 0, 0, 0] } } } };
      const none = Object.assign({}, lost, { _rng: { v: E.version, path: { lo: { yVal: lost.yVal }, hi: { yVal: lost.yVal } } } }), free = { ct: 'FA', DV: 0.9, cy: pad([1, 'UFA']), yVal: [0.9, 0, 0, 0, 0, 0, 0], _rng: { v: E.version, path: { lo: { yVal: [0.9] }, hi: { yVal: [0.9] } } } };
      ok(E.cmpKeys(E.dropKey(lost, 7), E.dropKey(free, 9)) > 0 && E.cmpKeys(E.dropKey(none, 7), E.dropKey(free, 9)) < 0, 'a 22-year-old on a bad deal who may still turn out well goes after a man without dead cap (Mateychuk, Kartye); one who won\'t, before him');
    }
    // a team's cap: IR and Minors slots off this season only, dead cap and traded cap on
    {
      const L0 = DP.league.penalties, A0 = DP.league.capAdj, pl = (fs, ct, cy, more) => Object.assign({ fs, ct, cy: pad(cy) }, more);
      DP.league.penalties = [{ gm: t0, amt: [2, 1, 0, 0, 0, 0, 0] }, { gm: t1, amt: [50, 50, 0, 0, 0, 0, 0] }]; DP.league.capAdj = { [t0]: [3, 0, 0, 0, 0, 0, 0] };
      const ros = [pl('A', 'BID', [10, 9, 'RFA']), pl('R', 'FA', [1]), pl('IR', 'RFA1', [6, 6, 6]), pl('M', 'ELC1', [1.5, 1.5]), pl('M', 'MNR', [0, 1.5], { yStatus: ['MNR', 'ELC'] })];
      const c = E.teamCap(t0, ros), f = (x) => [x.base, x.adj, x.cap, x.total, x.space, x.n, x.ir, x.mn];
      eq(c.slice(0, 4).map(f), [[100, 3, 103, 13, 90, 5, 6, 1.5], [110, 0, 110, 19, 91, 4, 0, 0], [120, 0, 120, 6, 114, 1, 0, 0], [120, 0, 120, 0, 120, 0, 0, 0]], 'a team\'s cap by season, by hand');
      eq([c[0].byType, c[1].byType, c[0].irP.length, c[0].mnP.length], [{ BID: 10, FA: 1, Dead: 2 }, { BID: 9, RFA1: 6, ELC1: 3, Dead: 1 }, 1, 1], '... by kind of contract (the prospect\'s next season is his ELC)');
      eq(E.teamCap(t0, ros, [{ amt: [4, 0, 5] }], -2).slice(0, 3).map(f), [[100, 1, 101, 17, 84, 5, 6, 1.5], [110, 0, 110, 19, 91, 4, 0, 0], [120, 0, 120, 11, 109, 1, 0, 0]], '... with a what-if drop and cap sent in a trade');
      eq([E.capOf(t0), E.capOf(t0, 1), E.capOf(t1, 0)], [103, 110, 100], 'a team\'s own cap line');
      E.RULES.irCapExempt = false; E.RULES.minorsCapExempt = false; eq(E.teamCap(t0, ros)[0].total, 20.5, '... with both rules off everyone counts'); E.RULES.irCapExempt = true; E.RULES.minorsCapExempt = true;
      eq(['IR', 'M', 'A', 'R', undefined].map((fs) => E.offCap({ fs })), ['IR', 'M', null, null, null], 'the slots off this season\'s cap');
      DP.league.penalties = L0; DP.league.capAdj = A0;
    }
    ok(near2(E.htdPrice(3.1), 2.79), 'hometown discount: a $3.1M bid costs $2.79M');
    // the auction price: $1M + k x three seasons of value x the market's scale, its band's years
    {
      const A0 = E.auction, d = E.DISCOUNT; E.auction = { k: 0.2, scale27: 1.5, lo: 0.6, hi: 1.2 };
      const p = { yWar: [8, 2, -3, 4, 50, 0, 0] }, v0 = 8 + d * 2, v1 = 2 + d * d * 4, a = E.auctionPrice(p), b = E.auctionPrice(p, 0), late = E.auctionPrice({ yWar: [0, 0, 0, 0, 0, 0, 0] }, 1);
      ok(near2(a.mid, 1 + 0.3 * v1) && near2(a.lo, a.mid * 0.6) && near2(a.hi, a.mid * 1.2) && near2(b.mid, 1 + 0.2 * v0) && b.scale === 1 && a.scale === 1.5 && a.term === E.bandTerm(a.mid, 1), 'auction price: next summer\'s and this one\'s');
      eq([late.mid, late.lo, late.term], [1, 1, 1], '... never under the minimum'); ok(near2(E.auctionValue(p, 5), 0) && near2(E.auctionValue(p, 4), 50), '... seasons past the window add nothing');
      E.auction = A0;
    }
    // a player's value on a lens, season by season: wins less the counted cost above the minimum; no option taken at a loss,
    // and never worse than dropping him
    {
      const L = { lam: 0.5, disc: 0.8, pick: 2, now: 1.5 }, rem = E.remFrac(), D = (y) => E.dpwY(y), P = (o) => Object.assign({ gm: t0, ct: 'BID', yWar: [3, 2, 0, 1, 4, 5, 6], yCost: [5, 5, 9, null, null, null, null], yStatus: ['BID', 'contract', 'RFA 2yr', 'UFA', 'UFA', 'UFA', 'UFA'] }, o);
      ok(near2(E.dvWith(P({}), L), (3 - 0.5 * 4 / D(0)) * 1.5 * rem + 0.8 * (2 - 0.5 * 4 / D(1))), 'value on a lens: a contract, an option not worth taking, then free agency');
      ok(near2(E.dvWith(P({ yWar: [0, 0, 0, 0, 0, 0, 0] }), L), -(0.5 * 0.5 * 5 / D(0)) * 1.5 * rem - 0.8 * 0.5 * 0.5 * 5 / D(1)), '... a bad contract costs its dead cap, not its salary');
      ok(E.dvWith(P({ ct: 'FA', yStatus: ['FA', 'contract'], yCost: [5, 5, null, null, null, null, null], yWar: [0, -1, 0, 0, 0, 0, 0] }), L) === 0, '... a contract without dead cap can be dropped: never under 0');
      ok(near2(E.dvWith(P({ gm: null, ct: 'FA', yCost: pad([]), yStatus: new Array(7).fill('FA') }), L), 3 * 1.5 * rem), '... a free agent: this season only, at the minimum');
      ok(near2(E.dvWith(P({ yCost: [0, 1.5, 1.5, null, null, null, null], yStatus: ['MNR', 'ELC', 'ELC'], ct: 'MNR' }), L), 3 * 1.5 * rem + 0.8 * (2 - 0.25 / D(1)) - 0.64 * 0.25 / D(2)), '... a prospect: $0 now, then his ELC');
      // picks: the slot odds next year, half and a quarter of the way to an average slot after that, discounted by year
      const pc = E.pickCurve, sd = E.slotDist, n = E.teams.length, curve = Array.from({ length: 3 * n }, (_, i) => 100 - i * i / 20), avg = (r) => E.sum(curve.slice((r - 1) * n, r * n)) / n;
      E.pickCurve = () => curve; E.slotDist = (t) => (t === t0 ? Array.from({ length: n }, (_, i) => (i === 2 ? 0.75 : i === 5 ? 0.25 : 0)) : undefined);
      const pk = (y, r, o) => ({ year: Y + y, round: r, orig: o || t0, owner: t1 }), at = (r) => 0.75 * curve[(r - 1) * n + 2] + 0.25 * curve[(r - 1) * n + 5];
      ok([[1, 1, 1], [1, 3, 1], [2, 2, 0.5], [3, 1, 0.25], [4, 1, 0.25]].every(([y, r, w]) => near2(E.pickValue(pk(y, r), L), (w * at(r) + (1 - w) * avg(r)) * Math.pow(0.8, y) * 2)) && near2(E.pickValue(pk(1, 2, t1), L), avg(2) * 0.8 * 2), 'a pick\'s value: its slot odds, closer to an average slot each year, discounted');
      eq([1, 2, 3].map((y) => E.expSlot(t0, Y + y)).concat(E.expSlot(t1, Y + 1)).map((x) => +x.toFixed(9)), [3.75, 0.5 * 3.75 + 0.25 * (n + 1), 0.25 * 3.75 + 0.375 * (n + 1), (n + 1) / 2], '... and the slot expected'); eq(E.pickOverall(pk(1, 2)), n + 4, '... as an overall pick');
      E.pickCurve = pc; E.slotDist = sd;
      const P0 = DP.league.picks; DP.league.picks = [pk(0, 1), pk(1, 1), pk(2, 3, 'a-b')]; eq([E.picksOf(t1).length, E.picksOf(t0).length, E.pickByKey(E.pickKey(DP.league.picks[2])) === DP.league.picks[2], E.pickByKey((Y + 1) + '-1-' + t0) === DP.league.picks[1], !E.pickByKey((Y + 1) + '-2-' + t0)], [2, 0, true, true, true], 'picks: a team\'s, from next summer on, found by year, round and first owner'); DP.league.picks = P0;
      // a trade under a lens: what each side gets less what it gives
      const a = { kind: 'cap', amt: 2, cur: true }, b = { kind: 'cap', amt: 3 }, tv = E.tradeValue([{ asset: a, from: t0, to: t1 }, { asset: b, from: t1, to: t0 }], L), va = 0.5 * 2 / E.dollarPerWAR * 1.5 * rem, vb = 0.5 * 3 / E.dollarPerWAR;
      ok(near2(tv[t0].in, vb) && near2(tv[t0].out, va) && near2(tv[t0].net, vb - va) && near2(tv[t1].net, va - vb), 'a trade: in, out and net for each side, cap of this season and of a past one');
    }
    // the chances of one matchup: normal differences, a tie for the counts, the lower number for GAA, the goalie minimum
    {
      const phi = (z) => { let q = 0; const n = 4000, h = (z + 8) / n; for (let i = 0; i <= n; i++) q += Math.exp(-0.5 * Math.pow(-8 + i * h, 2)) * (i === 0 || i === n ? 1 : i % 2 ? 4 : 2); return q * h / 3 / Math.sqrt(2 * Math.PI); };
      const key = { PtD: 0, G: 1, A: 2, GA2: 3, PIM: 4, SOG: 5, STP: 6, Hit: 7, Blk: 8, Tk: 9, Cor: 10, W: 11, SHO: 14 };
      const agg = (mu, va, gaa, sv, gFail, starts, shut) => { const m = {}, v = {}; Object.keys(key).forEach((k) => { m[k] = mu + key[k]; v[k] = va + key[k]; }); if (starts) { m.GGP = starts.reduce((q, w, g) => q + w * g, 0); m.SHO = shut * m.GGP; } return { m, v, gpmf: starts || [0, 0, 1], r: { GAA: gaa, SV: sv, GAAv: 0.09, SVv: 0.0001, gFail } }; };
      const G0 = E.GMIN, n0 = E.nGMIN, st = [[0.1, 0.2, 0.4, 0.3], [0, 0.5, 0.5]], x = agg(10, 5, 2.5, 0.91, 0.2, st[0], 0.15), y = agg(9, 4, 2.8, 0.9, 0.5, st[1], 0.08); E.GMIN = E.CATS.map((c) => c.k === 'GAA' || c.k === 'SV');
      const p = E.matchupProbs(x, y), q = E.matchupProbs(y, x), is = (r, w, t, l, bl) => Math.abs(r.w - w) < 1e-6 && Math.abs(r.t - t) < 1e-6 && Math.abs(r.l - l) < 1e-6 && Math.abs(r.bl - (bl || 0)) < 1e-6;
      ok(Object.values(key).filter((c) => c !== 14).every((c) => { const sd = Math.sqrt(9 + 2 * c), w = phi(0.5 / sd), l = phi(-1.5 / sd); return is(p[c], w, 1 - w - l, l) && is(q[c], l, 1 - w - l, w); }), 'matchup odds: ahead by one on average, a win from half a unit up, a tie in between');
      { const a = shoHand(st[0], 0.15), b = shoHand(st[1], 0.08), at = (f) => a.reduce((s, u, i) => s + b.reduce((t, v, j) => t + (f(i, j) ? u * v : 0), 0), 0), w = at((i, j) => i > j), t = at((i, j) => i === j), l = at((i, j) => i < j);
        ok(is(p[14], w, t, l) && is(q[14], l, t, w) && Math.abs(w + t + l - 1) < 1e-9, `... shutouts are counted, start by start: ${[w, t, l].map((v) => v.toFixed(4)).join(' ')} (engine ${[p[14].w, p[14].t, p[14].l].map((v) => v.toFixed(4)).join(' ')})`); }
      const wg = phi(0.3 / Math.sqrt(0.18)), ws = phi(0.01 / Math.sqrt(0.0002)), both = 0.8 * 0.5;
      ok(is(p[12], both * wg + 0.8 * 0.5, 0, 0.2 + both * (1 - wg), 0.1) && is(p[13], both * ws + 0.4, 0, 0.2 + both * (1 - ws), 0.1), 'matchup odds: GAA (lower wins) and SV%, short of the goalie minimum = lost, both short = lost by both');
      ok(E.flipProbs(p).every((r, c) => is(r, q[c].w, q[c].t, q[c].l, q[c].bl)), '... and the same from the other side');
      { const none = agg(9, 4, null, null, 1, [1], 0), g = E.matchupProbs(x, none), h = E.matchupProbs(none, x); ok([12, 13].every((c) => is(g[c], 0.8, 0, 0.2, 0.2) && is(h[c], 0, 0, 1, 0.2)), '... against a team with nobody in goal: won unless the minimum is missed, then lost by both ' + JSON.stringify([g[12], g[13], h[12], h[13]])); }
      const none = agg(10, 5, null, null, 0), z = E.matchupProbs(none, agg(9, 4, 2.8, 0.9, 0)), z2 = E.matchupProbs(agg(9, 4, 2.8, 0.9, 0), none); ok(is(z[12], 0, 0, 1) && is(z2[13], 1, 0, 0), '... nobody in goal: no GAA or SV% to win with');
      // the results of a week: more wins, fewer goals against, level is a tie
      const v = (o) => Object.assign([5, 5, 5, 15, 5, 5, 5, 5, 5, 5, -3, 2, 2.5, 0.91, 0], { ggp: 2 }, o), res = (a, b) => E.catResults(v(a), v(b)).join('');
      eq([res({}, {}), res({ 0: 6, 10: -2, 11: 3, 12: 2.4, 13: 0.92 }, {}), res({}, { 0: 6, 10: -2, 11: 3, 12: 2.4, 13: 0.92 }), res({ ggp: 1, 11: 3, 12: 1 }, {}), res({ 11: 1 }, { ggp: 1, 12: 1 }), res({ ggp: 1 }, { ggp: 0 }), res({ 12: null }, {})],
        ['0'.repeat(15), '10000000001' + '1110', '-1000000000-1' + '-1-1-10', '00000000000' + '1-1-10', '00000000000' + '-1110', '00000000000' + '0-2-20', '0'.repeat(15)], 'the results of a week, category by category');
      E.GMIN = G0;
    }
    // the best lineup: against every possible one, on small made-up rosters (dual F/D players, goalies, injured, taken out)
    {
      const WV = E.weeklyValue, IO = E.injuredOut, rnd = E.rng(20), int = (n) => Math.floor(rnd() * n); let bad = 0, fdUsed = 0;
      E.RULES.lineup = { F: 3, D: 2, G: 1, bench: 2 }; E.weeklyValue = (p) => p.v; E.injuredOut = (p) => !!p.hurt;
      const sumV = (a) => a.reduce((s, x) => s + (x.v || 0), 0);
      const best = (P) => { let top = 0; const go = (i, f, d, g, s) => { if (i === P.length) { if (s > top) top = s; return; } const p = P[i]; go(i + 1, f, d, g, s); if (p.G) { if (g) go(i + 1, f, d, g - 1, s + p.v); return; } if ((p.D || p.fd) && d) go(i + 1, f, d - 1, g, s + p.v); if ((!p.D || p.fd) && f) go(i + 1, f - 1, d, g, s + p.v); }; go(0, 3, 2, 1, 0); return top; };
      for (let k = 0; k < 300; k++) {
        const P = Array.from({ length: 8 + int(3) }, (_, i) => { const t = int(10); return { id: 'x' + i, r: 1, G: t === 0, D: t > 5, fd: t > 0 && int(6) === 0 ? 1 : 0, v: 1 + int(90) / 10, fs: ['A', 'R', 'M', 'IR'][int(4)], hurt: int(8) === 0 }; });
        const off = { ['x' + int(8)]: 1 }, inj = k % 3 > 0, l = E.lineup(P, 0, { exclude: off, injuries: inj }), st = l.F.concat(l.D, l.G), fit = P.filter((p) => !off[p.id] && !(inj && p.hurt)), ids = st.map((x) => x.p.id);
        const healthy = st.filter((x) => !inj || !x.p.hurt), hurtIn = st.filter((x) => inj && x.p.hurt), gap = best(fit) - sumV(healthy);
        if (l.F.length > 3 || l.D.length > 2 || l.G.length > 1 || new Set(ids).size !== ids.length || off[ids.find((i) => off[i])] || hurtIn.some((x) => x.p.fs !== 'A') || l.F.some((x) => x.p.D && !x.p.fd) || l.D.some((x) => !x.p.D && !x.p.fd) || l.G.some((x) => !x.p.G) || Math.abs(gap) > 1e-9 && !hurtIn.length) bad++;
        if (st.some((x) => x.p.fd)) fdUsed++;
        if (l.bench.length > 2 || l.bench.some((x) => ids.indexOf(x.p.id) >= 0 || off[x.p.id] || x.p.fs === 'M' || x.p.fs === 'IR')) bad++;
      }
      ok(bad === 0 && fdUsed > 50, 'the best lineup is the best of every possible one (' + bad + ' of 300 small rosters off, ' + fdUsed + ' with a dual player)');
      E.weeklyValue = WV; E.injuredOut = IO; E.RULES.lineup = R0.lineup;
    }
  } finally { E.RULES = R0; DP.meta.capByYear = C0; }
}
// ---- the calendar, the playoffs and what comes of the results: a made-up end of the season
{
  const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'), now0 = DP.nowOverride, R = E.REG_WEEKS, T = E.teams, n = T.length, M = DP.meta, LG = DP.league;
  const at = (ms) => { DP.nowOverride = new Date(ms).toISOString(); }, lk = (i) => E.lockTime(i).getTime();
  // a week's lineups lock at its lock time to the second; the week in progress is the last one locked
  const seen = [lk(0) - 1000, lk(0), lk(3) - 1000, lk(3), lk(E.NW - 1) - 1000, lk(E.NW - 1), lk(E.NW - 1) + 9e8].map((ms) => { at(ms); return [E.lockWeek(), E.nowWeek(), E.weekLocked(3), E.openFrom()]; });
  eq(seen, [[0, -1, false, 0], [1, 0, false, 1], [3, 2, false, 3], [4, 3, true, 4], [E.NW - 1, E.NW - 2, true, E.NW - 1], [null, E.NW - 1, true, E.NW], [null, E.NW - 1, true, E.NW]], 'the calendar: the week being set and the week being played, a second either side of the lock');
  {
    // the season's share still to play counts NHL games in the regular weeks from the next lock on
    const g = E.avgWeekGames.slice(0, R); at(lk(4)); ok(near(E.remFrac(), E.sum(g.slice(5)) / E.sum(g), 1e-12), 'the share of the season left: the regular weeks not locked yet'); at(lk(R) + 1000); ok(E.remFrac() === 0, '... none once the last regular week has locked');
    // trades: closed from the deadline to the end of the final week
    const d = Date.parse(E.RULES.tradeDeadline), end = E.seasonEnd().getTime(), L = E.LENS_MODEL, st = (ms) => { at(ms); return [E.tradesClosed(), E.seasonOver(), E.nextOnly(), E.tradeL(L).now, E.tradeL().lam]; };
    ok(E.seasonEnd().toISOString().slice(0, 10) > E.weeks[E.NW - 1].end, 'the season ends the night of its last day');
    if (d) eq([st(d - 1000), st(d + 1000), st(end - 1000), st(end + 1000)], [[false, false, false, 1, L.lam], [true, false, true, 0, L.lam], [true, false, true, 0, L.lam], [false, true, true, 0, L.lam]], 'trades: open, closed after the deadline, closed to the last night, open again; this season counts for nothing in a deal from the deadline on');
  }
  DP.nowOverride = now0;
  // the playoffs, from the standings and the results on file
  const st0 = LG.standings, live0 = DP.live, fx0 = LG.fantrax, hist0 = LG.hist, sc0 = LG.score, v0 = E.version, po0 = M.playoffs, hh0 = M.h2h, div = {}; T.forEach((t, i) => { div[t] = i % 2 ? 'East' : 'West'; });
  try {
    DP.live = {}; LG.score = null; M.playoffs = { teams: 8, divisionWinnersTopSeeds: true, bracket: [[1, 8], [4, 5], [3, 6], [2, 7]] }; LG.fantrax = { divisions: div };
    // finishing order: T0 T2 T4 T1 T3 T5 T6 ... (the East's best is fourth: seed 2); T6 and T7 level, Fantrax has T7 first
    const fin = [0, 2, 4, 1, 3, 5, 7, 6].concat(Array.from({ length: n - 8 }, (_, i) => i + 8)).map((i) => T[i]), W = [220, 210, 200, 190, 180, 170, 160, 160].concat(Array.from({ length: n - 8 }, (_, i) => 150 - 5 * i));
    const ties = (i) => (i === 3 ? 80 : i === 4 ? 0 : 20), table = (tot) => fin.map((t, i) => ({ t, rank: i + 1, W: W[i] - ties(i) / 2, T: ties(i), L: tot - W[i] - ties(i) / 2 })), full = R * E.NC, S = [0, 1, 2, 4, 3, 5, 7, 6].map((i) => T[i]);
    LG.standings = table(full); LG.hist = []; E.version = v0 + '-po0';
    eq(E.poSeeds().slice(0, 8), S, 'playoff seeds: division winners first, then category win %, level teams in Fantrax\'s order');
    eq(E.poSeeds().slice(8), fin.slice(8), '... everyone else by record');
    LG.standings = table(full).reverse().map((r) => Object.assign({}, r, { rank: r.rank })); eq(E.poSeeds().slice(0, 8), S, '... whatever order the file lists them in');
    M.playoffs = Object.assign({}, M.playoffs, { divisionWinnersTopSeeds: false }); eq(E.poSeeds().slice(0, 8), [0, 2, 4, 1, 3, 5, 7, 6].map((i) => T[i]), '... by record alone when the league says so'); M.playoffs = Object.assign({}, M.playoffs, { divisionWinnersTopSeeds: true });
    LG.standings = table(full - E.NC); eq([E.poSeeds(), E.poPairs(R), E.weekGames(R + 1), E.poOut(T[n - 1]), E.champion(), E.actual().done], [null, null, [], false, null, R - 1], 'no seeds or matchups with a week still to play');
    LG.standings = []; eq([E.actual(), E.poSeeds(), E.poPairs(R), E.weekGames(R + 1), E.poOut(T[0]), E.champion(), E.poWeeks()], [null, null, null, [], false, null, {}], 'nothing played yet: none of it, and nothing breaks');
    LG.standings = table(full).map((r, i) => (i ? r : Object.assign({}, r, { W: r.W + 1 }))); { const x = E.actual(); eq([x.done, x.odd, Object.keys(x.rec).length], [0, true, 0], 'standings caught between two weeks: no week counts as played'); }
    LG.standings = table(full); eq(E.actual().done, R, 'weeks played: from the standings\' totals');
    const pairs1 = [[S[0], S[7]], [S[3], S[4]], [S[2], S[5]], [S[1], S[6]]];
    eq([E.poPairs(R), E.poPairs(R + 1), E.poPairs(R - 1), E.weekGames(R + 1)[1], E.opponent(S[5], R), E.opponent(S[2], R), E.opponent(T[n - 1], R)], [pairs1, null, null, [R + 1, S[3], S[4]], S[2], S[5], null], 'the first round: 1-8, 4-5, 3-6, 2-7');
    // results: seed 8 beats 1, 4-5 level (the higher seed goes on), 6 beats 3, 2 beats 7; then 8 loses to 4, 2 beats 6; the final: 4 beats 2
    const tot = (g) => ({ PtD: 1, G: g, A: g, GA2: 3 * g, PIM: 1, SOG: 1, STP: 1, Hit: 1, Blk: 1, Tk: 1, Cor: 0, W: 1, GA: 5, SA: 50, SHO: 0, GGP: 2, GTOI: 120 });
    const wk = (no, up) => ({ n: no, from: E.weeks[no - 1].start, to: E.weeks[no - 1].end, final: true, teams: Object.fromEntries(T.map((t) => [t, tot(up[t] || 1)])) }), run = (weeks, k) => { LG.hist = weeks; E.version = v0 + '-po' + k; };
    const w1 = wk(R + 1, { [S[7]]: 3, [S[5]]: 3, [S[1]]: 2 }), w2 = wk(R + 2, { [S[3]]: 2, [S[1]]: 2 }), w3 = wk(R + 3, { [S[3]]: 4 });
    run([w1], 1);
    eq([E.poScore(S[0], S[7], R), E.poScore(S[3], S[4], R), E.poWinner(S[0], S[7], R), E.poWinner(S[3], S[4], R), E.poWinner(S[2], S[5], R), E.poWinner(S[1], S[6], R), E.poWinner(S[0], S[7], R + 1)], [[0, 3], [0, 0], S[7], S[3], S[5], S[1], null], 'a playoff matchup: more categories wins, level goes to the higher seed');
    eq([E.poPairs(R + 1), E.poPairs(R + 2), E.champion()], [[[S[3], S[7]], [S[1], S[5]]], null, null], 'the second round: the winners meet, the higher seed first');
    eq(S.map(E.poOut).concat(E.poOut(fin[8])), [true, false, true, false, true, false, true, false, true], 'who is out: the first round\'s losers and everyone outside the eight');
    { const o = {}; E.openSim().forEach((x) => { o[x.t] = x; }); const b = {}; E.simSeason({ n: 40 }).forEach((x) => { b[x.t] = x; }); ok(b[S[0]].champ === 0 && b[S[7]].r2 === 1 && o[S[0]].champ > 0 && o[S[0]].r2 < 1 && o[fin[8]].champ === 0, 'title odds with the first round played, and as if it were still to come (what a deal is worth by)'); }
    run([w1, w2, w3], 2);
    eq([E.poPairs(R + 2), E.champion(), S.map(E.poOut).filter((x) => !x).length, E.poOut(S[1]), E.poOut(S[3])], [[[S[1], S[3]]], S[3], 1, true, false], 'the final and the champion: the only one never beaten');
    const H = E.history(); eq([H.weeks[0].po.length, H.weeks[0].po[0].sa, H.weeks[0].po[0].win, H.weeks[2].po[0].win, H.nReg], [4, { W: 0, L: 3, T: E.NC - 3 }, S[7], S[3], 0], 'playoff results kept apart from the season\'s');
    // the average week: seven days' worth of the regular season (a two-week week isn't one big week), the playoff weeks not in it
    { const L2 = E.weeks.findIndex((w) => !w.po && w.days > 7), wks = [0, 1].concat(L2 > 1 ? [L2] : []), reg = wks.map((i) => { const w = wk(i + 1, {}); Object.values(w.teams).forEach((x) => { x.SOG = 30 * E.weeks[i].days / 7; }); return w; });
      run(reg.concat([w1, w2, w3]), 3); const H3 = E.history(); ok(H3.n === wks.length + 3 && H3.nReg === wks.length && T.every((t) => near(H3.avg[t][5], 30, 1e-9)) && near(H3.avg[S[7]][1], 7 * wks.length / wks.reduce((q, i) => q + E.weeks[i].days, 0), 1e-9), 'the average week so far: per 7 days, regular season only', H3.avg[S[7]].slice(0, 6)); run([w1, w2, w3], 2); E.history(); }
    // the simulation starts from all of that: the champion is certain, the draft order is the reverse of the finish
    const sim = E.simSeason({ n: 40 }), by = {}; sim.forEach((r) => { by[r.t] = r; }); const slot = (t) => by[t].slot.indexOf(1) + 1, out8 = fin.slice(8).reverse();
    eq([by[S[3]].champ, by[S[1]].fin, by[S[1]].champ, by[S[5]].r2, by[S[0]].r2, by[fin[8]].po, by[S[6]].po], [1, 1, 0, 1, 0, 0, 1], 'the simulation after the season: what happened, every time');
    eq(out8.map(slot).concat([S[6], S[4], S[2], S[0]].map(slot), [S[7], S[5]].map(slot), [slot(S[1]), slot(S[3])]), Array.from({ length: n }, (_, i) => i + 1), 'the draft order: worst record first, then by the round they went out in (worse record first), the champion last');
    eq(S.map((t) => by[t].seed.indexOf(1) + 1), [1, 2, 3, 4, 5, 6, 7, 8], '... and the seeds'); eq([by[fin[0]].first, by[fin[n - 1]].last, by[T[1]].first], [1, 1, 0], '... first and last in the standings');
    ok(near(by[fin[0]].W, 210, 1e-9) && near(by[fin[0]].pct, 220 / full, 1e-9) && near(by[S[1]].avgSeed, 2, 1e-9), '... and the records as they ended');
    const es = E.expectedStandings(E.baseline); ok(es.every((r, i) => r.t === fin[i] || (W[i] === W[i ^ 1])) && es[0].rank === 1 && es.every((r) => near(r.W + r.L + r.T, full, 1e-9)), 'the expected standings of a finished season are the standings');
  } finally { LG.standings = st0; DP.live = live0; LG.fantrax = fx0; LG.hist = hist0; LG.score = sc0; M.playoffs = po0; M.h2h = hh0; E.version = v0; E._hist = null; E._osim = null; E._bsim = null; E._cont = null; E._slots = null; DP.nowOverride = now0; if (live0 === undefined) delete DP.live; }
}
// ---- room on a roster, worked out by hand on a made-up team: who can go where, the order to do it in, players coming back from IR
{
  const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'), t0 = E.teams[0], t1 = E.teams[1], L = DP.league, M = DP.meta, R = E.REG_WEEKS;
  const kp = { ros: E.rosters[t0], bl: E.baseline, by: E.byId, io: E.injuredOut, gr: E.graduation, ga: E.games, fx: L.fantrax, mv: L.moves, pen: L.penalties, adj: L.capAdj, RU: E.RULES, now: DP.nowOverride, cap: M.capByYear };
  const pad = (a) => a.concat(new Array(7).fill(null)).slice(0, 7), man = (id, fs, ct, cy, o) => Object.assign({ id, n: id, gm: t0, r: 1, fs, ct, cy: pad(cy), sal26: cy[0], DV: 1, yStatus: [], _rng: { v: E.version, path: { lo: {}, hi: {} } } }, o);   // (no upside: E.dropUp)
  try {
    E.RULES = Object.assign({}, E.RULES, { deadCapPct: 0.5, deadCapContracts: ['BID', 'ELC1', 'RFA1'], irCapExempt: true, minorsCapExempt: true, lineup: { F: 12, D: 6, G: 2, bench: 3 } });
    M.capByYear = [100, 110, 120, 120, 120, 120, 120]; L.penalties = []; L.capAdj = {}; DP.nowOverride = new Date(E.lockTime(4).getTime() + 1000).toISOString();
    const P = [man('hurt', 'A', 'BID', [6, 6], { hurt: 1, DV: 9 }), man('kid', 'R', 'MNR', [0], { g: 'on' }), man('grad', 'A', 'MNR', [0], { g: 'graduated' }), man('gradHurt', 'R', 'MNR', [0], { g: 'graduated', hurt: 1, DV: 3 }), man('fa', 'R', 'FA', [1], { DV: 0.2 }),
      man('bad', 'A', 'BID', [5, 5], { DV: 0.2 }), man('good', 'A', 'RFA1', [4], { DV: 20 }), man('keep', 'A', 'FA', [1], { DV: 0 }), man('down', 'M', 'ELC1', [1.5, 1.5]), man('ir1', 'IR', 'BID', [3, 3]), man('ir2', 'IR', 'BID', [8], { _ib: 1, back: 7, _al: 0.9 }), man('ir3', 'IR', 'FA', [2]), man('ir4', 'IR', 'MNR', [0])];
    E.rosters[t0] = P; E.byId = Object.assign(Object.create(kp.by), Object.fromEntries(P.map((p) => [p.id, p]))); E.injuredOut = (p) => !!p.hurt; E.graduation = (p) => ({ status: p.g || 'on', week: null }); E.games = (p, w) => ({ N: 4, m: (w >= p.back ? 2 : 1.9) * (p._al || 1) });
    const wk = (ids) => ({ lu: { F: ids.map((id) => ({ p: E.byId[id] })), D: [], G: [], bench: [] } }); E.baseline = Object.assign({}, kp.bl, { [t0]: Array.from({ length: E.NW }, (_, w) => wk(w < 7 ? ['good', 'bad'] : w < R ? ['good', 'fa'] : ['keep'])) });
    const rm = E.roomMoves(t0, 5, { keep: 1 }).map((x) => [x.p.id, x.how, x.dead, x.dead0, x.free, x.use, x.of]), n = R - 5;
    eq(rm, [['gradHurt', 'IR', 0, 0, 0, 0, n], ['hurt', 'IR', 0, 0, 6, 0, n], ['kid', 'minors', 0, 0, 0, 0, n], ['fa', 'drop', 0, 0, 1, n - 2, n], ['bad', 'drop', 5, 2.5, 2.5, 2, n], ['good', 'drop', 2, 2, 2, n, n]], 'making room: hurt to IR, a prospect to the minors, then the cheapest drops; a graduated prospect stays');
    eq(E.roomMoves(t0).map((x) => x.p.id + ' ' + x.how).filter((x) => !/drop/.test(x)), ['kid minors'], '... with no week given nobody is hurt');
    L.fantrax = { roster: { maxTotalPlayers: 9 } }; eq([E.rosterLimit(), (L.fantrax = {}, E.rosterLimit()), (L.fantrax = null, E.rosterLimit())], [9, 23, 23], 'the active + bench limit: Fantrax\'s, else the lineup and the bench');
    L.fantrax = { roster: { maxTotalPlayers: 9 } }; const oth = E.rosters[t1][0], sp = (ids) => { const s = E.spots(t0, ids); return [s.lim, s.now, s.add.map((p) => p.id), s.up.map((p) => p.id), s.n, s.over]; };
    eq([sp([]), sp(['good', 'fa', 'down']), sp(['down', 'ir1', oth.id])], [[9, 8, [], [], 8, 0], [9, 8, [], ['down'], 9, 0], [9, 8, [oth.id], ['down', 'ir1'], 11, 2]], 'spots: active and bench with the call-ups and pickups, against the limit');
    // the cap as players come back from IR: one not on the injury list at the next lock, one on it when he is likelier than not to play
    eq(['good', 'down', 'ir1', 'ir2'].map((id) => E.irBack(E.byId[id])), [null, null, 5, 7], 'back from IR: the week'); const c = E.capWithIR(t0);
    eq([c.space, c.low, c.back.map((x) => [x.p.id, x.w, x.sal, x.after])], [83, 70, [['ir1', 5, 3, 80], ['ir3', 5, 2, 78], ['ir2', 7, 8, 70]]], 'the cap space now and as they come back');
    DP.nowOverride = new Date(E.lockTime(R).getTime() - 1000).toISOString(); eq(['ir1', 'ir2'].map((id) => E.irBack(E.byId[id])), [null, null], '... no more once the last regular week has locked'); DP.nowOverride = new Date(E.lockTime(4).getTime() + 1000).toISOString();
    const y0 = E.YEARS[0].slice(0, 4); L.moves = [{ type: 'cap', d: y0 + '-07-01', to: t0, from: t1, amt: 2e6 }, { type: 'cap', d: y0 + '-10-01', to: t1, from: t0, amt: 5e5 }, { type: 'cap', d: y0 + '-06-30', to: t0, from: t1, amt: 9e6 }, { type: 'trade', d: y0 + '-10-01', to: t0, from: t1, amt: 9e6 }];
    eq(E.capMoves(t0).map((m) => [m.other, m.amt]), [[t1, 2], [t1, -0.5]], 'cap traded this season: in is plus, out is minus, from July 1');
  } finally { E.rosters[t0] = kp.ros; E.baseline = kp.bl; E.byId = kp.by; E.injuredOut = kp.io; E.graduation = kp.gr; E.games = kp.ga; L.fantrax = kp.fx; L.moves = kp.mv; L.penalties = kp.pen; L.capAdj = kp.adj; E.RULES = kp.RU; DP.nowOverride = kp.now; M.capByYear = kp.cap; }
}
// ---- a team's week worked out by hand: two skaters and two goalies with made-up rates, opponents and games
{
  const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'), cl = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
  const kp = { lu: E.lineup, ga: E.games, RU: E.RULES, now: DP.nowOverride, wg: E.wg, om: E.om, sch: DP.nhl.sched, w: E.weeks[5], ia: E.INJ_ADJ };
  try {
    E.RULES = Object.assign({}, E.RULES, { goalieMinGP: 2 });
    const k = { SOG: 1.1, Hit: 0.9, Blk: 1.2, G: 0.8, SF: 1.05, GF: 1.3, W: 0.9 }, D = E.DISP, S1 = { PtD: 0.5, G: 0.2, A: 0.4, PIM: 0.6, SOG: 2.5, STP: 0.3, Hit: 1.5, Blk: 1.4, Tk: 0.5, Cor: 1.5 }, S2 = { PtD: 0, G: 0.5, A: 0.6, PIM: 0.3, SOG: 3.5, STP: 0.4, Hit: 0.5, Blk: 0.3, Tk: 0.7, Cor: -2 };
    const G1 = { w: 0.5, ga: 2.7, sa: 28, sho: 0.06, sv: 1 - 2.7 / 28, gaa: 2.7 }, G2 = { w: 0.6, ga: 2.4, sa: 27, sho: 0.08, sv: 1 - 2.4 / 27, gaa: 2.4 };
    const p = [{ id: 'a', r: S1 }, { id: 'b', r: S2 }, { id: 'g', G: true, r: G1, avail: 0.6 }, { id: 'h', G: true, r: G2, avail: 0.5 }], gm = { a: { m: 2.7, v: 0.27, N: 3, k }, b: { m: 3.6, v: 0.36, N: 4, k: null }, g: { m: 1.8, v: 0.72, N: 3, k }, h: { m: 1, v: 0.5, N: 2, k: null } };
    E.games = (x) => gm[x.id]; E.lineup = () => ({ F: [{ p: p[1] }], D: [{ p: p[0] }], G: [{ p: p[2] }, { p: p[3] }], bench: [] });
    const w = E.teamWeek([], 5), by = { SOG: 1.1, Hit: 0.9, Blk: 1.2, G: 0.8, A: 0.8, PtD: 0.8, STP: 0.8 };
    ok(['PtD', 'G', 'A', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor'].every((c) => { const x = S1[c] * (by[c] || 1), y = S2[c]; return cl(w.m[c], 2.7 * x + 3.6 * y) && cl(w.v[c], (c === 'Cor' ? 6.3 * E.COR_VAR : D[c] * (2.7 * x + 3.6 * y)) + 0.27 * x * x + 0.36 * y * y); }), 'a week by hand: the skaters\' totals and spreads, with the opponents');
    const g1 = 0.8 * (2 * 0.2 + 0.4), g2 = 2 * 0.5 + 0.6; ok(cl(w.m.GA2, 2.7 * g1 + 3.6 * g2) && cl(w.v.GA2, 2.7 * 0.8 * (4 * 0.2 * D.G + 0.4 * D.A) + 3.6 * (4 * 0.5 * D.G + 0.6 * D.A) + 0.27 * g1 * g1 + 0.36 * g2 * g2), '... and 2G+A');
    // goalies: the rates against these opponents, then totals, spreads and the ratios (delta method)
    const r1 = { w: 0.45, sa: 28 * 1.05, ga: 2.7 * 1.3, sho: 0.06 * Math.exp(-2.7 * 0.3) }, L = [[r1, 1.8, 0.72], [G2, 1, 0.5]], tot = (f) => L.reduce((s, [r, m, v]) => s + f(r, m, v), 0), q = (r) => r.ga / r.sa, vs = (r) => r.sa * E.SA_DISP, vg = (r) => (q(r) * q(r) * vs(r) + r.ga * (1 - q(r))) * E.GA_VAR;
    ok([['W', 'w'], ['SHO', 'sho']].every(([c, f]) => cl(w.m[c], tot((r, m) => m * r[f])) && cl(w.v[c], tot((r, m, v) => m * r[f] * (1 - r[f]) + v * r[f] * r[f]))) && cl(w.m.SA, tot((r, m) => m * r.sa)) && cl(w.v.SA, tot((r, m, v) => m * vs(r) + v * r.sa * r.sa)) && cl(w.m.GA, tot((r, m) => m * r.ga)) && cl(w.v.GA, tot((r, m, v) => m * vg(r) + v * r.ga * r.ga)) && cl(w.m.GGP, 2.8) && cl(w.v.GGP, 1.22), '... the goalies\' totals and spreads');
    const R = w.m.GA / 2.8, Q = w.m.GA / w.m.SA, c1 = tot((r, m, v) => v * r.ga), c2 = tot((r, m, v) => m * q(r) * vs(r) + v * r.ga * r.sa);
    ok(cl(w.r.GAA, R) && cl(w.r.SV, 1 - Q) && cl(w.r.GAAv, (w.v.GA - 2 * R * c1 + R * R * 1.22) / 7.84) && cl(w.r.SVv, (w.v.GA - 2 * Q * c2 + Q * Q * w.v.SA) / (w.m.SA * w.m.SA)), '... GAA, SV% and their spreads');
    const bin = (n, a) => Array.from({ length: n + 1 }, (_, i) => [1, n, n * (n - 1) / 2, 1][i] * Math.pow(a, i) * Math.pow(1 - a, n - i)), x = bin(3, 0.6), y = bin(2, 0.5), pm = Array.from({ length: 6 }, (_, i) => x.reduce((s, v, j) => s + v * (y[i - j] || 0), 0));
    ok(w.gpmf.length === 6 && w.gpmf.every((v, i) => cl(v, pm[i])) && cl(w.r.gFail, pm[0] + pm[1]), '... the goalie starts, game by game, and the chance to fall short of the minimum');
    ok(cl(w.gs.W, 1.8 * 0.45 * 0.55 + 0.24) && cl(w.gs.SA, tot((r, m) => m * vs(r))) && cl(w.gs.GA, tot((r, m) => m * vg(r))) && cl(w.gs.GASA, tot((r, m) => m * q(r) * vs(r))), '... and per start, for the live odds');
    const cv = E.catVec(w), sh = shoHand(pm, tot((r, m) => m * r.sho) / 2.8); ok(cv.sho.p.length === 6 && cv.sho.p.every((v, i) => cl(v, sh[i])), '... the chances of 0, 1, 2 ... shutouts, start by start');
    eq([cv.mu, cv.va], [['PtD', 'G', 'A', 'GA2', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor', 'W'].map((c) => w.m[c]).concat(w.r.GAA, w.r.SV, w.m.SHO), ['PtD', 'G', 'A', 'GA2', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor', 'W'].map((c) => w.v[c]).concat(w.r.GAAv, w.r.SVv, w.v.SHO)], '... in the order of the categories');
    E.lineup = () => ({ F: [], D: [], G: [], bench: [] }); const none = E.teamWeek([], 5); eq([none.r.GAA, none.r.SV, none.r.gFail], [null, null, 1], '... nobody in goal: no GAA, no SV%, short of the minimum');
    // a player's games: his team's games x how often he plays; on the injury list, each game x the chance he is back by then
    E.games = kp.ga; E.wg = Object.assign({}, E.wg, { ZZZ: E.weeks.map((_, i) => (i === 5 ? 3 : 2)) }); E.om = Object.assign({}, E.om, { ZZZ: E.weeks.map(() => null) }); const d0 = E.weeks[5].d0; DP.nhl.sched = Object.assign({}, DP.nhl.sched, { ZZZ: [[d0 - 1, 'X'], [d0, 'X'], [d0 + 2, 'X'], [d0 + 4, 'X'], [d0 + 7, 'X']] });
    const h = { r: 1, nt26: 'ZZZ', avail: 0.8 }, hg = E.games(h, 5); ok(cl(hg.m, 2.4) && cl(hg.v, 0.48) && hg.N === 3, 'games by hand: 3 at 80%');
    const ib = { [d0 - 1]: 0, [d0]: 0.2, [d0 + 2]: 0.5, [d0 + 4]: 0.9, [d0 + 7]: 1 }, sick = (inj) => ({ r: 1, G: true, nt26: 'ZZZ', avail: 0.1, _al: 0.8, _ib: ib, _igc: {}, inj }), run = (bs, a) => { // every way it can go: back before game i, then each game played or not
      let m = 0, m2 = 0; const n = bs.length, pmf = new Array(n + 1).fill(0); for (let i = 0; i <= n; i++) { const pb = (i < n ? bs[i] : 1) - (i ? bs[i - 1] : 0); for (let z = 0; z < 1 << (n - i); z++) { let c = 0, pr = pb; for (let j = 0; j < n - i; j++) { const on = z >> j & 1; c += on; pr *= on ? a : 1 - a; } m += pr * c; m2 += pr * c * c; pmf[c] += pr; } } return [m, m2 - m * m, pmf]; };
    E.INJ_ADJ = { set: { 'IR (no estimate)': 0.4 }, pre: { 'Day-to-day': 1 } };
    const same = (x, [m, v, pmf], w) => ok(cl(x.m, m) && cl(x.v, v) && x.pmf.every((q2, i) => cl(q2, pmf[i])), w + ' (' + JSON.stringify([x.m, x.v, x.pmf, m, v, pmf]) + ')'), ir = sick(['IR', 'x', '', '2026-01-01', 0]);
    same(E.games(ir, 5), run([0.2, 0.5, 0.9], 0.8), 'on the injury list: his games, by every way it can go'); same(E.games(ir, 5, true), run([0.52, 0.7, 0.94], 0.8), '... in a lineup already locked he is likelier to be back'); same(E.games(sick(['DTD', 'x', 'Day-to-day', '2026-01-01', 0]), 5), run([1, 1, 1], 0.8), '... day-to-day before the lock counts as healthy');
    { const dd = E.dataDay; E.dataDay = () => d0 + 1; const x = E.injWeek(ir, 5), y = run([0.5, 0.9], 0.8), z = run([0.7, 0.94], 0.8); E.dataDay = dd; ok(x.N === 2 && x.wi === 5 && cl(x.curve, y[0]) && cl(x.set, z[0]) && E.injWeek(h, 5) === null, '... his week from today on, by the list and in a locked lineup'); }
    eq([['IR', '', ''], ['LTIR', '', ''], ['OUT', '', ''], ['DTD', '', ''], ['IR', '', 'Season'], ['OUT', '', 'Months'], ['DTD', '', 'Week-to-week'], ['Day', '', 'Day-to-day'], ['IR', '', '', '', 1], ['Fine', '', '']].map((inj) => E.injGroup({ inj })).concat(E.injGroup({})), ['IR (no estimate)', 'IR (no estimate)', 'OUT (no estimate)', 'DTD (no estimate)', 'Season', 'Months', 'Week-to-week', 'Day-to-day', null, null, null], 'the injury list\'s kinds');
    DP.nowOverride = new Date(E.lockTime(3).getTime() + 1000).toISOString(); const out = (...a) => [3, 4, 5, 6, 11, 12, E.NW - 1].filter((wi) => E.injuredOut({ inj: a }, wi)).length;
    eq([out('IR', '', 'Season'), out('IR', '', 'Months'), out('IR', '', 'Week-to-week'), out('IR', '', ''), out('OUT', '', ''), out('DTD', '', 'Day-to-day'), out('DTD', '', ''), out('DTD', '', 'Week-to-week'), out('', '', '', '', 1)], [7, 5, 3, 2, 2, 0, 0, 3, 2], 'out this week and how many more: season all, months 8, week-to-week 2, else 1');
  } finally { E.lineup = kp.lu; E.games = kp.ga; E.RULES = kp.RU; DP.nowOverride = kp.now; E.wg = kp.wg; E.om = kp.om; DP.nhl.sched = kp.sch; E.INJ_ADJ = kp.ia; }
}
// ---- a team's category strength by hand: the average of its weeks (a 7-day week's worth of each count), rank and z
{
  const cl = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), NW = E.NW, R = E.REG_WEEKS, T = E.teams, n = T.length;
  const wk = (x, g) => ({ m: { PtD: x, G: x, A: x, GA2: 3 * x, PIM: x, SOG: x, STP: x, Hit: x, Blk: x, Tk: x, Cor: -x, W: x / 10, SHO: x / 100 }, v: {}, r: { GAA: g, SV: g === null ? null : 1 - g / 30, GAAv: 1, SVv: 1, gFail: 0 }, gpmf: [1] });
  const by = {}; T.forEach((t, i) => { by[t] = Array.from({ length: NW }, (_, w) => wk((10 + i + (w >= 4 ? i : 0)) * E.weeks[w].days / 7, i === 1 ? null : i === 2 && w % 2 ? null : 2 + i / 10)); });
  const a = E.teamCats(by), b = E.teamCats(by, 4), x0 = (i) => 10 + i + i * (R - 4) / R, col = (S, c) => T.map((t) => S.rank[t][c]);
  ok(T.every((t, i) => [1, 1, 1, 3, 1, 1, 1, 1, 1, 1, -1, 0.1, 0, 0, 0.01].every((k, c) => !k || cl(a.avg[t][c], k * x0(i)) && cl(b.avg[t][c], k * (10 + 2 * i)))), 'category strength: the average week, from the first one or from the next lock');
  ok(T.every((t, i) => i === 1 || cl(a.avg[t][12], 2 + i / 10)) && cl(a.avg[T[1]][12], 2 + (n - 1) / 10) && cl(a.avg[T[1]][13], 1 - (2 + (n - 1) / 10) / 30), '... GAA and SV% only over the weeks with a goalie; a team that never has one gets the worst');
  ok([0, 1, 14].every((c) => JSON.stringify(col(a, c)) === JSON.stringify(T.map((_, i) => n - i))) && JSON.stringify(col(a, 12)) === JSON.stringify(T.map((_, i) => (i === 1 ? n : i ? i : 1))) && JSON.stringify(col(a, 13)) === JSON.stringify(col(a, 12)) && JSON.stringify(col(b, 10)) === JSON.stringify(T.map((_, i) => i + 1)), '... ranked: most first, the lowest GAA first, no goalie last');
  const m = (n - 1) / 2, sd = Math.sqrt(T.reduce((s, _, i) => s + (i - m) * (i - m), 0) / n); ok(T.every((t, i) => cl(b.z[t][1], (i - m) / sd)) && b.z[T[0]][12] > 0 && b.z[T[n - 1]][12] < 0, '... and in standard deviations from the average team');
}
// ---- roster what-ifs, a team's best lineup by season, who fits whom and the likely slip in an official score, by hand
{
  const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'), cl = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), T = E.teams, [t0, t1, t2] = T;
  const a = E.rosters[t0][0], b = E.rosters[t1][0], fa = E.P.find((p) => !p.gm), n0 = E.rosters[t0].length, R = E.applyMoves([{ id: a.id, to: t1 }, { id: b.id, to: null }, { id: fa.id, to: t0 }, { id: 'nobody', to: t0 }]);
  ok(R[t0].length === n0 && !R[t0].includes(a) && R[t0].includes(fa) && R[t1].includes(a) && !R[t1].includes(b) && R[t2].length === E.rosters[t2].length && R[t2] !== E.rosters[t2] && E.rosters[t0].length === n0 && E.rosters[t0][0] === a, 'moves on paper: out of one roster, into the other, the real ones untouched');
  { const tw = E.teamWeek, seen = []; E.teamWeek = (r, wi, o) => { seen.push([r, wi, !!o]); return wi; }; const W = E.weeksFor(R, [t1]), from = E.lockWeek() === null ? E.NW : E.lockWeek(); E.teamWeek = tw;
    ok(W[t0] === E.baseline[t0] && W[t1].length === E.NW && W[t1].every((x, i) => x === (i < from ? E.baseline[t1][i] : i)) && seen.length === E.NW - from && seen.every(([r, wi, o]) => r === R[t1] && wi >= from && o), 'the weeks of the teams that changed, on their new rosters: from the next lock on, by the injury rule; a locked week stays as it was played'); }
  // the best 12 F, 6 D and 2 G by season; a player whose rights end counts until then; nobody counts under zero
  { const P = (slot, w, c, gm) => ({ slot, gm: gm === undefined ? t0 : gm, yWar: E.YEARS.map((_, y) => w - y), yCost: E.YEARS.map((_, y) => (y < c ? 1 : null)) }), many = (n, slot, f, c, gm) => Array.from({ length: n }, (_, i) => P(slot, f(i), c, gm));
    const L = many(14, 'F', (i) => 20 - i, 7).concat(many(8, 'D', (i) => 10 - i, 2), many(3, 'G', (i) => 5 - 2 * i, 7), [P('F', 30, 1), P('D', 9.5, 1, null), { slot: 'F' }]), s = (w, y) => w.map((x) => Math.max(0, x - y)).reduce((q, x) => q + x, 0), f = Array.from({ length: 14 }, (_, i) => 20 - i), d = [10, 9.5, 9, 8, 7, 6, 5, 4, 3], g = [5, 3, 1];
    const want = E.YEARS.map((_, y) => s((y < 1 ? [30] : []).concat(f).slice(0, 12), y) + s(y < 2 ? d.slice(0, 6) : [9.5], y) + s(g.slice(0, 2), y)); ok(E.windowStrength(t0, L).every((x, y) => cl(x, want[y])), 'a team\'s best lineup by season ' + JSON.stringify([E.windowStrength(t0, L), want])); }
  { const p = { war: { total: 5, G: 4, Hit: 2, PIM: -1, Blk: 0 } }; const w = Object.assign({}, p.war); delete w.total; ok(cl(E.puntShare({ war: w }, ['Hit', 'PIM']), 1 - 1 / 7) && cl(E.puntShare({ war: w }, ['PIM']), 1 + 1 / 7) && E.puntShare({ war: { G: 0 } }, ['G']) === 1 && E.puntShare({}, ['G']) === 1, 'the part of a player a punt leaves'); }
  // what one more of a category buys: the slope of the win chances over the schedule
  { const wk = (x) => ({ m: { PtD: x, G: x, A: x, GA2: x, PIM: x, SOG: x, STP: x, Hit: x, Blk: x, Tk: x, Cor: x, W: x, SHO: x / 20, GGP: 3 }, v: { PtD: 2, G: 2, A: 2, GA2: 2, PIM: 2, SOG: 2, STP: 2, Hit: 2, Blk: 2, Tk: 2, Cor: 2, W: 2, SHO: 2 }, r: { GAA: 3 - x / 10, SV: x === 5 ? null : 0.9, GAAv: 0.1, SVv: 0.001 }, gpmf: [0, 0, 0, 1] }), W = {}; T.forEach((t, i) => { W[t] = Array.from({ length: E.NW }, (_, w) => wk(5 + ((i + w) % 3))); });
    const g = E.catGradient(t2, W), want = [0, 0, 0, 0]; DP.meta.h2h.forEach(([n, x, y]) => { if (x !== t2 && y !== t2) return; const A = W[t2][n - 1], B = W[x === t2 ? y : x][n - 1], bell = (z) => Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI); want[0] += bell((A.m.G - B.m.G) / 2) / 2; want[1] += bell((B.r.GAA - A.r.GAA) / Math.sqrt(0.2)) / Math.sqrt(0.2); if (A.r.SV && B.r.SV) want[2] += bell(0) / Math.sqrt(0.002);
      const u = shoHand(A.gpmf, A.m.SHO / 3), o = shoHand(B.gpmf, B.m.SHO / 3); o.forEach((q, j) => { want[3] += q * (u[j] + (u[j - 1] || 0)) / 2; }); });   // one more shutout: a loss to level, or level to a win
    ok(cl(g[1], want[0]) && cl(g[12], want[1]) && cl(g[13], want[2]) && cl(g[14], want[3]), 'what one more goal, a lower GAA, a better SV% or one more shutout buys over the schedule'); }
  // trade partners: what one is strong in and the other short of, both ways
  { const n = T.length, mid = (n + 1) / 2, rk = (o) => E.CATS.map((_, c) => (o[c] === undefined ? mid : o[c])), S = { rank: { [t0]: rk({ 0: 1, 1: n, 2: n - 1, 3: 3 }), [t1]: rk({ 0: n, 1: 1, 2: 2, 3: 4 }), [t2]: rk({ 0: 2, 1: n, 2: n, 3: n }) } }, x = E.partnerFit(t0, t1, S), y = E.partnerFit(t0, t2, S), q = (n - 1 - mid) / (n - mid) * (mid - 2) / (mid - 1);
    ok(cl(x.getScore, 10 * (1 + q)) && cl(x.giveScore, 10) && cl(x.score, 10 * (Math.sqrt(1 + q) + 0.0005 * (2 + q))) && JSON.stringify([x.get.map((c) => c.c), x.give.map((c) => c.c), y.get.length, y.give.map((c) => c.c)]) === '[[1,2],[0],0,[3]]' && cl(y.getScore, 0), 'trade partners by hand'); }
  // an official score one category off the rebuilt one: the closest call that explains it (Cor counts a third)
  { const v = {}; T.forEach((t, i) => { v[t] = E.CATS.map((_, c) => (c === 12 ? 2 + i / 10 : i * 10)); }); const vec = Object.assign({}, v, { [t0]: v[t0].slice(), [t1]: v[t1].slice() }); vec[t1][5] = 1; vec[t1][7] = 3; vec[t1][10] = 4; const sdOf = (c) => { const x = T.map((t) => vec[t][c]), m = x.reduce((s, q) => s + q, 0) / x.length; return Math.sqrt(x.reduce((s, q) => s + (q - m) * (q - m), 0) / x.length); };
    const r = E.CATS.map((_, c) => (c === 12 ? 1 : -1)), rb = { W: 1, L: 14, T: 0 }, at = (W, L, t) => E.offGuess({ vec }, { a: t0, b: t1, r, off: 1, rb: { a: rb }, sa: { W, L, T: t } }), x = at(2, 13, 0), y = at(0, 15, 0), z = at(1, 13, 1);
    eq([x.c, x.list.map((q) => q.c), y.c, y.list.length, z.c, at(3, 12, 0), at(1, 14, 0), E.offGuess({ vec }, { a: t0, b: t1, r, sa: rb })], [5, [5, 10], 12, 1, 5, null, null, null], 'a score one category off: which one it probably was'); ok(cl(x.z, 1 / sdOf(5)) && cl(x.list[1].z, 4 / sdOf(10) / 3), '... and how close it was'); }
  // the cap space the league brings to an auction: contracts and options taken, dead cap and traded cap; a team over its cap brings none
  { const L = DP.league, kp = [E.rosters, L.penalties, L.capAdj, DP.meta.capByYear], P = (...c) => ({ yCost: c }); let x, y;
    try { E.rosters = Object.fromEntries(T.map((t) => [t, []])); E.rosters[t0] = [P(10, 20), P(5, null), P(1)]; E.rosters[t1] = [P(10, 130)]; L.penalties = [{ gm: t0, amt: [1, 3] }, { gm: t0, amt: [9] }]; L.capAdj = { [t0]: [0, 2], [t2]: [0, -4] }; DP.meta.capByYear = [100, 110]; x = E.leagueSpace(1); y = E.leagueSpace(0); } finally { [E.rosters, L.penalties, L.capAdj, DP.meta.capByYear] = kp; }
    eq([x.byTeam[t0], x.byTeam[t1], x.byTeam[t2], x.total, y.byTeam[t0]], [89, -20, 106, 89 + 106 + 110 * (T.length - 3), 74], 'the league\'s cap space before an auction'); }
}
// ---- and with the league as it is: sums that have to come out the same another way
{
  const cl = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')');
  // expected standings: every category still to play is a win, a loss or a tie, and a team's categories add up to its record
  const act = E.actual(), done = act ? act.done : 0, st = E.expectedStandings(E.baseline), r0 = (t) => (act && act.rec[t]) || { W: 0, L: 0, T: 0 };
  ok(st.every((r) => near(r.cats.reduce((s, x) => s + x, 0), r.W + r.T / 2 - r0(r.t).W - r0(r.t).T / 2, 1e-6) && near(r.W + r.L + r.T, E.REG_WEEKS * E.NC, 1e-6) && r.cats.every((x) => x >= -1e-9 && x <= E.REG_WEEKS - done + 1e-9)) && st.every((r, i) => !i || st[i - 1].pct >= r.pct), 'expected standings: each team\'s categories add up to its record');
  // the quick estimate of what a player adds is the slope of each category times what he brings a week
  const g = E.catGradient(E.teams[0]), pick = E.P.filter((p) => p.r && p.nt26 && p.projGP > 20), some = pick.filter((p, i) => p.G ? i % 3 === 0 : i % 29 === 0);
  ok(some.length > 15 && some.some((p) => p.G) && some.every((p) => { let wk = 0; for (let w = 0; w < E.REG_WEEKS; w++) wk += E.wg[p.nt26][w] / E.REG_WEEKS; const m = wk * p.avail, r = p.r, v = p.G ? m * (r.w * g[11] + r.sho * g[14] + (E.lg.gaa - r.gaa) / E.lg.avgTeamGGP * g[12] + (r.sv - E.lg.sv) * r.sa / E.lg.avgTeamSA * g[13]) : m * [r.PtD, r.G, r.A, 2 * r.G + r.A, r.PIM, r.SOG, r.STP, r.Hit, r.Blk, r.Tk, r.Cor].reduce((s, x, c) => s + x * g[c], 0); return Math.abs(E.quickGain(E.teams[0], p) - v) < 1e-9; }), 'a player\'s quick estimate, category by category (' + some.length + ')');
  const from = Math.min(E.openFrom(), E.REG_WEEKS - 1); ok(some.every((p) => { const c = E.catContrib(p), r = p.r; let n = 0; for (let w = from; w < E.REG_WEEKS; w++) n += E.wg[p.nt26][w]; const m = n / (E.REG_WEEKS - from) * p.avail, v = p.G ? [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, r.w * m, r.gaa, r.sv, r.sho * m] : [r.PtD * m, r.G * m, r.A * m, (2 * r.G + r.A) * m, r.PIM * m, r.SOG * m, r.STP * m, r.Hit * m, r.Blk * m, r.Tk * m, r.Cor * m, 0, null, null, 0]; return cl(c.g, m) && c.v.every((x, i) => (v[i] === null ? x === null : cl(x, v[i]))); }), 'what a player brings a week, rest of the season');
  const T0 = { PtD: 1, G: 2, A: 3, GA2: 7, PIM: 4, SOG: 5, STP: 6, Hit: 8, Blk: 9, Tk: 10, Cor: -11.4, W: 2, SHO: 1, GA: 6, SA: 80, SVx: 1, GTOI: 180, GGP: 3 }, v = E.weekVec(T0); eq([v.slice(), v.ggp, E.weekVec({}).slice(11, 15), E.weekVec({}).ggp], [[1, 2, 3, 7, 4, 5, 6, 8, 9, 10, -11, 2, 2, 1 - 5 / 80, 1], 3, [0, null, null, 0], 0], 'a week\'s totals as the 15 categories');
  // the auction's price line worked out again from the contracts it was fitted on: dollars over $1M per win of value (least squares), the spread of
  // the prices around it, and how much money meets how much value next summer against last
  { const A = E.auction, add = (x) => x.reduce((q, y) => q + y, 0), val = (p) => [p.r && p.war && (p.projGP >= 20 || E.wasRegular(p)) ? E.futureWar(p, 0) : p.yWar[0], p.yWar[1], p.yWar[2]].reduce((q, w, k) => q + Math.pow(E.DISCOUNT, k) * Math.max(0, w || 0), 0), sold = E.P.filter((p) => p.gm && p.ct === 'BID' && p.c && p.c.signed === E.Y0), v = sold.map(val), pay = sold.map((p) => p.sal26);
    const k = v.some((x) => x > 0) ? add(v.map((x, i) => x * (pay[i] - 1))) / add(v.map((x) => x * x)) : 0.3, r = v.map((x, i) => pay[i] / (1 + k * x)).sort((a, b) => a - b), q = (f) => (r.length ? r[Math.floor(f * (r.length - 1))] : 1); ok(k > 0 && cl(A.k, k) && A.n === r.length && cl(A.spent, add(pay)) && cl(A.lo, q(0.25)) && cl(A.hi, q(0.75)) && cl(A.lo10, q(0.1)) && cl(A.hi90, q(0.9)) && (r.length < 10 || (A.lo < 1 && A.hi > 1)), 'the auction\'s price line and its spread, fitted again (' + k.toFixed(4) + ', engine ' + A.k.toFixed(4) + ')');
    const free = E.P.filter((p) => !p.gm && p.r), room = E.teams.length * E.capY(0) - add(E.P.filter((p) => p.gm && p.ct !== 'FA' && !sold.includes(p)).map((p) => p.sal26)), up = E.P.filter((p) => p.gm && p.yStatus && p.yStatus[1] === 'UFA'), next = add(up.concat(free).map((p) => E.auctionValue(p, 1))), sp = E.leagueSpace(1).total / room, sc = sp / (next / (add(v) + add(free.map(val))));
    ok(cl(A.space26, room) && A.n27 === up.length && cl(A.scale27, Math.max(0.6, Math.min(2, sc))), 'the money and the players of the next auction against the last one (' + sc.toFixed(3) + ', engine ' + A.scale27.toFixed(3) + ')');
    ok(some.concat(sold.slice(0, 20)).every((p) => [0, 1, 2, undefined].every((y) => { const z = y === undefined ? 1 : Math.min(1, y), x = E.auctionPrice(p, y), m = Math.max(1, 1 + k * [0, 1, 2].reduce((t, i) => t + Math.pow(E.DISCOUNT, i) * Math.max(0, p.yWar[z + i] || 0), 0) * (z ? A.scale27 : 1)); return cl(x.mid, m) && cl(x.lo, Math.max(1, m * A.lo)) && cl(x.hi, Math.max(1, m * A.hi)) && x.term === E.bandTerm(m, z); })), 'a player\'s price at the next auction, and at the last'); }
  // the injury list: the first game from the night of the list on is the curve's first, and so on, the last value carried
  const cur = ((DP.league.ros || {}).inj || {}).curves, hurt = cur ? E.P.filter((p) => p._ib && E.injGroup(p)) : []; const built = E.dayIndex(new Date(String(DP.meta.built).slice(0, 16) + ':00Z').toLocaleDateString('en-CA', { timeZone: 'America/New_York' }));
  ok(hurt.every((p) => { const cv = cur[E.injGroup(p)], days = DP.nhl.sched[p.nt26].map((r) => r[0]).filter((d) => d >= built); return Object.keys(p._ib).length === days.length && days.every((d, j) => cl(p._ib[d], 1 - (j < cv.length ? cv[j] : cv[cv.length - 1]))); }), 'the chance a listed player is back by each game (' + hurt.length + ' on the list)');
  // one week played out: with everything level but one category, the week goes as that category does
  { const K = ['PtD', 'G', 'A', 'GA2', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor', 'W'], Phi = (z) => { let q = 0; const h = (z + 8) / 800; for (let i = 0; i <= 800; i++) q += Math.exp(-Math.pow(-8 + i * h, 2) / 2) * (i === 0 || i === 800 ? 1 : i % 2 ? 4 : 2); return q * h / 3 / Math.sqrt(2 * Math.PI); };
    const wk = (o) => { const m = { SHO: 0, GGP: 3 }, v = { SHO: 0 }; K.forEach((k) => { m[k] = 30; v[k] = 0; }); m.GA2 = 90; const w = { m, v, r: { GAA: 2.5, SV: 0.9, GAAv: 0, SVv: 0, gFail: 0 }, gpmf: [0, 0, 0, 1] }; Object.keys(o || {}).forEach((k) => { if (k[0] === 'v') v[k.slice(1)] = o[k]; else if (k in w.r) w.r[k] = o[k]; else if (k === 'gpmf') w.gpmf = o[k]; else m[k] = o[k]; }); return w; };
    const n = 3000, off = [], say = (nm, a, b, W, L) => { const s = E.simWeek(a, b, n, 5); if (Math.abs(s.win - W) > 0.035 || Math.abs(s.loss - L) > 0.035 || Math.abs(s.win + s.loss + s.tie - 1) > 1e-9 || Math.round(Object.values(s.dist).reduce((q, x) => q + x, 0)) !== n) off.push([nm, s.win, W, s.loss, L]); }, round = (mu, sd, x) => Phi((x + 0.5 - mu) / sd) - Phi((x - 0.5 - mu) / sd);
    K.filter((k) => k !== 'GA2').forEach((k, i) => { const sd = 1 + i / 4; let W = 0, L = 0; for (let x = 0; x <= 60; x++) { const q = round(31, sd, x); W += x > 30 ? q : 0; L += x < 30 ? q : 0; } say(k, wk({ [k]: 31, ['v' + k]: sd * sd }), wk(), W, L); });   // (2G+A is made of G and A: it goes the same way)
    say('GAA', wk({ GAA: 2.4, GAAv: 0.04 }), wk(), Phi(0.5), Phi(-0.5)); say('SV%', wk({ SV: 0.905, SVv: 0.0001 }), wk(), Phi(0.5), Phi(-0.5)); { const w = shoHand([0, 0, 0, 1], 0.2), l = shoHand([0, 0, 0, 1], 0.1); say('shutouts', wk({ SHO: 0.6 }), wk({ SHO: 0.3 }), w[1] * l[0] + w[2] * (l[0] + l[1]) + w[3] * (l[0] + l[1] + l[2]), l[1] * w[0] + l[2] * (w[0] + w[1]) + l[3] * (w[0] + w[1] + w[2])); }
    { const none = [0.3, 0, 0, 0.7]; say('no goalie played', wk({ gpmf: none }), wk(), 0, 0.3); const R = E.RULES; E.RULES = Object.assign({}, R, { goalieMinGP: 2 }); try { say('one start, two needed: GAA and SV% lost', wk({ gpmf: [0, 0.3, 0, 0.7], GAA: 2 }), wk({ W: 0 }), 0.7, 0.3); } finally { E.RULES = R; } }
    eq(off, [], 'one week played out: who wins it, category by category'); }
  // the live odds: the week so far plus what is left. With nothing left to chance the projected finals are plain sums, for both teams
  { const [a, b] = E.teams, k0 = [E.restWeek, E.RULES], K = ['PtD', 'G', 'A', 'GA2', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor', 'W'], ones = (f) => Object.fromEntries(K.map((k, i) => [k, f(i, k)])), cat = (k) => E.CATS.findIndex((c) => c.k === k);
    const cur = (f, g) => Object.assign(ones(f), { GA2: 2 * f(1) + f(2), GA: 5, SA: 60, SVx: 1, SHO: 1, GTOI: 120, GGP: 2 }, g), rest = (f, o) => Object.assign({ m: Object.assign(ones(f), { W: 1, GA: 4, SA: 50, SHO: 0, GGP: 2 }), v: ones(() => 0), gs: { W: 0, SA: 0, GA: 0, GASA: 0 }, gpmf: [0, 0, 1], on: [], lu: { F: [], D: [], G: [] } }, o);
    const run = (ca, cb, ra, rb, n) => { E.restWeek = (t) => (t === a ? ra : rb); return E.liveOdds(a, b, { week: 2, teams: { [a]: { tot: ca, active: ['x'] }, [b]: { tot: cb, active: ['y'] } } }, n || 50); };
    try {
      E.RULES = Object.assign({}, k0[1], { goalieMinGP: 2 });
      const o = run(cur((i) => 10 + i), cur((i) => 30 - i, { GA: 9 }), rest((i) => 3 + i), rest((i) => 5, { on: [{ p: 1, w: 1, sho: 0, ga: 1.5, sa: 15, vGA: 0, vSA: 0, cv: 0.1, lf: 0.5 }] }));
      const A = K.map((k, i) => (k === 'W' ? 21 + 1 : 10 + i + 3 + i)), B = K.map((k, i) => (k === 'W' ? 19 + 1 + 1 : 30 - i + 5)); A[3] = 2 * A[1] + A[2]; B[3] = 2 * B[1] + B[2]; A.push(9 / 4, 1 - 8 / 110, 1); B.push(14.5 / 4.5, 1 - 13.5 / 125, 1);
      const nowA = K.map((_, i) => 10 + i).concat(2.5, 1 - 4 / 60, 1), nowB = K.map((_, i) => 30 - i).concat(4.5, 1 - 8 / 60, 1); nowA[3] = 2 * 11 + 12; nowB[3] = 2 * 29 + 28;
      ok(o.cats.every((x, c) => cl(x.pa, A[c]) && cl(x.pb, B[c]) && cl(x.a, nowA[c]) && cl(x.b, nowB[c]) && [x.pw, x.pt, x.pl].join() === (Math.abs(A[c] - B[c]) < 1e-9 ? '0,1,0' : (E.CATS[c].low ? A[c] < B[c] : A[c] > B[c]) ? '1,0,0' : '0,0,1')) && o.ggpA === 2 && o.ggpB === 2 && cl(o.left[0].g, 2) && cl(o.left[1].g, 2.5), 'live odds: the week so far plus the rest, both teams, with a goalie at work ' + JSON.stringify([o.cats.map((x) => x.pa), A, o.cats.map((x) => x.pb), B]));
      // one category left to chance: its odds, and with everything else level the week's; the starts a goalie minimum still needs
      const off = []; K.filter((k) => k !== 'GA2' && k !== 'W').forEach((k, i) => { const v = ones(() => 0), sd = 2 + i / 3; v[k] = sd * sd; const c = cat(k), x = run(cur(() => 30), cur(() => 30), rest(() => 21, { v }), rest(() => 20), 3000), y = x.cats[c]; let W = 0; if (k === 'Cor') W = E.Phi(1 / sd); else for (let q = 21; q <= 80; q++) W += E.Phi((q + 0.5 - 21) / sd) - E.Phi((q - 0.5 - 21) / sd); if (Math.abs(y.pw - W) > 0.035 || Math.abs(y.pw + y.pt + y.pl - 1) > 1e-9 || Math.abs(y.pa - (cur(() => 30)[k] + 21)) > 0.25) off.push([k, y, W]); });
      eq(off, [], 'live odds: one category left to chance'); const z = run(cur(() => 30, { GGP: 1 }), cur(() => 30), rest(() => 20, { gpmf: [0.4, 0.6], m: Object.assign(ones(() => 20), { GGP: 0.6, GA: 1, SA: 15, W: 0, SHO: 0 }) }), rest(() => 20), 3000);
      ok(z.cats.every((y, c) => !E.GMIN[c] || y.pl > 0.36), 'live odds: a goalie start short four times in ten');
    } finally { [E.restWeek, E.RULES] = k0; } }
  // what a player is worth to a team when he goes: the season without him, less the season with him
  { const t = E.teams[0], p = E.lineup(E.rosters[t], E.REG_WEEKS - 1).F[0].p, x = E.gain(t, [], [p]), y = E.seasonCatWins(t, E.rosters[t].filter((q) => q !== p)), z = E.seasonCatWins(t, E.rosters[t]); ok(cl(x.total, y.total - z.total) && x.byCat.every((q, c) => cl(q, y.byCat[c] - z.byCat[c])) && (E.lockWeek() === null || E.lockWeek() >= E.REG_WEEKS || x.total < 0), 'a player who goes: the category wins that go with him'); }
  // the weeks played: a category's strength is the distance from the league's average, in spreads, and more is better
  { const H = E.history(); if (H.n) ok(E.CATS.every((cat, c) => { const a = E.teams.map((t) => H.avg[t][c]), s = E.teams.map((t) => H.z[t][c]); if (a.some((x) => x === null)) return true; const m = a.reduce((q, x) => q + x, 0) / a.length, sd = Math.sqrt(a.reduce((q, x) => q + (x - m) * (x - m), 0) / a.length) || 1; return s.every((z, i) => cl(z, (cat.low ? -1 : 1) * (a[i] - m) / sd)) && E.teams.every((t, i) => H.rankT[t][c] === 1 + s.filter((z) => z > s[i] + 1e-12).length); }), 'the weeks played: how far each team is from the average, by category'); }
  ok(E.P.filter((p) => p.gm && p.ct === 'MNR').every((p) => p.cy[0] === 0 && p.yCost[0] === 0), 'a minor leaguer costs nothing this season');
  { const two = E.P.filter((p) => p.yDec && p.yDec.length > 1); ok(two.every((p) => E.nextDecision(p).y === Math.min(...p.yDec.map((d) => d.y))) && E.nextDecision({}) === null && E.nextDecision({ yDec: [] }) === null, 'the next contract decision is the first one (' + two.length + ' players with two or more)'); }
  // how much this season counts for a team: the slope p(1 - p) of its title odds over the league's average slope, with the floor; later seasons the
  // same on each roster's strength, on the scale (beta) that fits this season's title odds best, drawn in toward 1
  { const K = E.CONTEND, lev = (p) => { const g = p.map((x) => x * (1 - x)), m = g.reduce((q, x) => q + x, 0) / g.length; return g.map((x) => K.floor + (1 - K.floor) * (m ? x / m : 0)); }, w = E.winNowWeights([0.5, 0.3, 0.2, 0]); ok([0.25, 0.21, 0.16, 0].every((x, i) => cl(w[i], K.floor + (1 - K.floor) * x / 0.155)), 'win-now weights: steepest at a 50% title chance, the floor at none');
    const C = E.contention(), S = E.teams.map((t) => E.windowStrength(t)), soft = (y, be) => { const e = S.map((x) => Math.exp(be * (x[y] - S[0][y]))), z = e.reduce((q, x) => q + x, 0); return e.map((x) => x / z); }, c0 = E.teams.map((t) => C[t].share[0]), ll = (be) => soft(0, be).reduce((q, p, i) => q + c0[i] * Math.log(p), 0), B = C._beta;
    ok(ll(B) >= ll(B * 0.98) && (B > 0.49 || ll(B) >= ll(B * 1.02)) && E.YEARS.every((_, y) => { const p = y ? soft(y, B) : c0, k = lev(p); return E.teams.every((t, i) => cl(C[t].share[y], p[i]) && cl(C[t].k[y], y ? 1 + Math.pow(K.shrink, y) * (k[i] - 1) : k[i])); }), 'contention: title shares and weights by season, worked out again'); }
  { const free = E.P.filter((p) => !p.gm && p.r && p.yWar), rem = E.remFrac(); ok(free.length > 50 && free.some((p) => p.yVal[0] > 0.5) && free.every((p) => cl(p.yVal[0], Math.max(0, p.yWar[0])) && p.yVal.slice(1).every((v) => v === 0) && cl(p.DV, p.yVal[0] * rem)), 'a free agent is worth what he does in the season still to play, and nothing later (' + free.length + ')'); }
  // a team's category wins still to come: its own weeks against its own opponents, from the next lock on
  { const t = E.teams[1], x = E.seasonCatWins(t, E.rosters[t]), w = E.CATS.map(() => 0); DP.meta.h2h.forEach(([n, a, b]) => { if ((a === t || b === t) && n - 1 >= E.openFrom()) E.matchupProbs(E.baseline[t][n - 1], E.baseline[a === t ? b : a][n - 1]).forEach((q, c) => { w[c] += q.w + q.t / 2; }); }); ok(w.every((q, c) => near(q, x.byCat[c], 1e-9)) && near(x.total, w.reduce((q, y) => q + y, 0), 1e-9), 'category wins still to come, week by week'); }
  // category strength: the weeks played count for n / (n + E.CAT_BLEND_K) of it, the projection for the rest; what trade partners are matched on
  { const H = E.history(), P = E.teamCats(null, E.openFrom()), S = E.catStrength('blend'), w = H.nReg / (H.nReg + E.CAT_BLEND_K); ok(cl(S.wA, w) && E.teams.every((t) => S.z[t].every((x, c) => cl(x, w * H.z[t][c] + (1 - w) * P.z[t][c]) && S.rank[t][c] === 1 + E.teams.filter((u) => S.z[u][c] > S.z[t][c]).length)) && E.teams.slice(1).every((t) => JSON.stringify(E.partnerFit(E.teams[0], t)) === JSON.stringify(E.partnerFit(E.teams[0], t, S))), 'category strength: the weeks played and the projection, ' + w.toFixed(2) + ' to ' + (1 - w).toFixed(2)); }
  { const bad = []; ['blend', 'act', 'proj'].forEach((m) => { const S = E.catStrength(m); E.CATS.forEach((cat, c) => { const T = E.teams.slice().sort((a, b) => S.rank[a][c] - S.rank[b][c]); T.slice(1).forEach((t, i) => { const d = (S.avg[t][c] - S.avg[T[i]][c]) * (cat.low ? -1 : 1); if (d > 1e-9 || (d < -1e-9) !== (S.rank[t][c] > S.rank[T[i]][c])) bad.push(m + ' ' + cat.l + ' ' + t); }); }); });
    ok(!bad.length, 'the number shown with a category rank puts the teams in the order of the ranks, in all 15 and all three ways of counting' + (bad.length ? ': ' + bad.slice(0, 5) : '')); }
  // the trade a logged move belongs to, and how many each team made
  const L = DP.league, k0 = [L.trades, L.moves], [a, b, c] = E.teams, y0 = E.YEARS[0].slice(0, 4), pk = { year: +y0 + 1, round: 2, orig: a };
  try {
    L.trades = [{ date: y0 + '-11-10', teams: [a, b], moves: [{ kind: 'player', id: 'x', from: a, to: b }, Object.assign({ kind: 'pick', from: b, to: a }, pk), { kind: 'cap', amt: 1.5, from: b, to: a }] }];
    const M = (o) => Object.assign({ d: y0 + '-11-12', from: a, to: b }, o), P = M(Object.assign({ type: 'pick', from: b, to: a }, pk)), list = [M({ type: 'move', id: 'x' }), P, M({ type: 'cap', amt: 1.5e6, from: b, to: a }), M({ type: 'move', id: 'x', d: y0 + '-11-14' }), M({ type: 'move', id: 'x', d: y0 + '-11-15' }), M({ type: 'move', id: 'x', d: y0 + '-11-05' }), M({ type: 'move', id: 'z' }), M({ type: 'move', id: 'x', to: c }), Object.assign({}, P, { round: 3 }), Object.assign({}, P, { year: +y0 + 2 }), Object.assign({}, P, { orig: c }), M({ type: 'cap', amt: 2e6, from: b, to: a }), M({ type: 'add', id: 'x' }), M({ type: 'move', id: 'x', from: null })];
    eq(list.map((m) => (E.tradeOf(m) ? 1 : 0)).join(''), '11110000000000', 'the trade a move belongs to: the same thing between the same teams within four days');
    L.moves = [list[0], list[1], list[2], M({ type: 'move', id: 'q', d: y0 + '-12-01' }), M({ type: 'move', id: 'r', d: y0 + '-12-01', from: b, to: c }), M({ type: 'drop', id: 's', d: y0 + '-12-02', to: null })]; const n = E.tradeCount(); eq([n[a], n[b], n[c]], [2, 2, 1], 'trades made: one trade once, whatever nights its parts were seen on');
  } finally { [L.trades, L.moves] = k0; }
}
// the bar under a deal leans to the better side, also when both sides lose by it (it named the wrong team then)
{ const src = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'assets', 'js', 'pages-trade.js'), 'utf8'), m = src.match(/(?:function lean\(ia, ib\) \{ return (.*?); \}|lean = function \(ia, ib\) \{ return (.*?); \})/), lean = m && Function('ia', 'ib', 'return ' + (m[1] || m[2]));
  ok(!!lean && lean(4, 1) > 0 && lean(1, 4) < 0 && lean(-1, -4) > 0 && lean(-4, -1) < 0 && lean(3, -2) === 1 && lean(-2, 3) === -1 && lean(2, 2) === 0 && lean(0, 0) === 0, 'the balance bar leans to the side that gains more, or loses less'); }
console.log(`${n - fails}/${n} checks passed`);
process.exit(fails ? 1 : 0);
