// Assertions for the Prospect Radar: the pool, the nightly history (data/radar.js) and the headlines. Exits non-zero
// on failure.   node tools/test/check_radar.js
const fs = require('fs'), path = require('path');
const load = require('./load.js');
const ROOT = path.join(__dirname, '..', '..');
const haveRadar = fs.existsSync(path.join(ROOT, 'data', 'radar.js'));
load(['data/league.js', 'data/prospects.js'].concat(haveRadar ? ['data/radar.js'] : []).concat(['assets/js/engine.js']));
const E = DP.E; E.init();
let fails = 0, n = 0;
const ok = (cond, msg) => { n++; if (!cond) { fails++; if (fails <= 25) console.log('FAIL', msg); } };

// ---- the pool
const pool = E.prospectPool();
const mnr = E.P.filter((p) => p.gm && p.ct === 'MNR').length;
ok(pool.length >= 250, `pool has ${pool.length} prospects`);
ok(pool.filter((x) => x.owned).length === mnr, `every rostered MNR player is in the pool (${pool.filter((x) => x.owned).length} of ${mnr})`);
ok(pool.every((x) => isFinite(x.stock)), 'every stock value is a number');
ok(pool.every((x, i) => x.rank === i + 1 && (i === 0 || pool[i - 1].stock >= x.stock)), 'ranks follow stock');
ok(new Set(pool.map((x) => x.key)).size === pool.length, 'pool keys are unique');
ok(pool.every((x) => (x.p.age >= 25 && !x.pros) || (x.pros && x.pros.p > 0 && x.pros.p < 1)), 'every prospect under 25 has career odds in (0, 1)');
ok(pool.every((x) => !x.p.dob || (x.p.age > 16 && x.p.age < 30)), 'no prospect has an impossible age (a wrong name match in the draft data)');
ok(pool.filter((x) => x.owned).every((x) => Math.abs(x.stock - (x.p.DV + x.p.yVal[0] * (1 - E.remFrac()))) < 1e-6), 'stock of a rostered MNR player = his dynasty value with the full season counted');
ok(E.gPeak > 0.5 && E.gPeak < 5, `goalie base value in range (${E.gPeak.toFixed(2)})`);
// goalie comps (data/gcomps.js, tools/research/goalie_comps.js): the data's shape, and DP.gcompsFor on today's goalies
if (fs.existsSync(path.join(ROOT, 'data', 'gcomps.js'))) {
  load(['data/gcomps.js']);
  const C = DP.gcomps;
  ok(C && C.g.length >= 200 && C.K === 20 && C.W && C.W.ov > 0 && Array.isArray(C.lgs), `goalie comps data loads (${C ? C.g.length : 0} goalies)`);
  let bad = 0;
  C.g.forEach((q) => {
    if (!(q[1] >= 2005 && q[1] <= 2016 && q[2] >= 1 && q[2] <= 300 && q[3] >= 0 && (q[4] === null || (q[4] > 0 && q[4] <= 1 && (q[3] < 10 || q[4] > 0.85))) && q[5].length >= 1)) bad++;
    q[5].forEach((sn, i) => { if (!(sn.length === 7 && sn[0] >= 1 && sn[0] <= 6 && (i === 0 || sn[0] > q[5][i - 1][0]) && sn[1] > 16 && sn[1] < 28 && Math.abs(sn[2]) <= 1.5 && sn[3] >= 0 && sn[4] >= 0 && sn[4] <= 1 && sn[5] >= 0 && sn[5] < C.lgs.length && sn[6] >= 0 && sn[6] < 100 && sn[6] <= q[3])) bad++; });
  });
  ok(bad === 0, `goalie comps rows are well formed (${bad} bad)`);
  global.DP.U = global.DP.U || { esc: (x) => x }; global.DP.ui = global.DP.ui || {};
  load(['assets/js/pages-comps.js']);
  let shown = 0, sane = 0;
  pool.filter((x) => x.pros && x.p.slot === 'G').forEach((x) => {
    const R = DP.gcompsFor(x.p, x.pros, C);
    const want = !!x.pros.form && x.pros.gEnd < DP.GCOMP.maxGP && E.prosAge(x.p) <= DP.GCOMP.maxAge;
    ok(!!R === want, `goalie comps shown only under ${DP.GCOMP.maxGP} NHL games and ${DP.GCOMP.maxAge} (${x.p.n})`);
    if (!R) return;
    shown++;
    if (R.nb.length === C.K && R.made + R.some + R.none === C.K && R.nb.every((y, i) => i === 0 || y.d >= R.nb[i - 1].d) && new Set(R.nb.map((y) => y.q[0] + y.q[1])).size === C.K) sane++;
  });
  ok(shown >= 15 && sane === shown, `goalie comps: ${C.K} distinct nearest, sorted, counts add up (${sane} of ${shown})`);
  ok(pool.filter((x) => x.pros && x.p.slot !== 'G').every((x) => DP.gcompsFor(x.p, x.pros, C) === null), 'no goalie comps for skaters');
}
// career odds: never below the draft-slot rate, never falling as NHL games accumulate
[null, 1, 12, 40, 90, 200].forEach((ov) => [false, true].forEach((g) => {
  let prev = 0;
  const slot = g ? E.pNHLG(ov) : E.pNHL(ov);
  for (let gp = 0; gp <= 160; gp += 2) { const o = E.careerOdds(ov, gp, g); ok(o >= prev - 1e-12 && o >= slot - 1e-12 && o < 1, `career odds monotone (pick ${ov}, ${gp} GP, goalie ${g})`); prev = o; }
  ok(E.careerOdds(ov, 0, g) === slot, `no NHL games: the draft-slot rate (pick ${ov}, goalie ${g})`);
  ok(E.careerOdds(ov, 1, g) - slot < 0.1, `one NHL game doesn't jump the odds (pick ${ov}, goalie ${g})`);
}));
// measured on the 2005-2016 drafts after each of a pick's first six seasons (tools/research/career_age.js): a pick from
// rounds 3-7 with 40 NHL games made 200 about 60% of the time at 20-21; past 21 the odds fall with age, with or without
// NHL games; a top-ten pick at 40 games 93%+; goalies (100 games, no age term) 86% at 40
ok(Math.abs(E.careerOdds(100, 40, false, null, 20.5) - 0.6) < 0.06, `late pick at 40 games, age 20, near measured (${E.careerOdds(100, 40, false, null, 20.5).toFixed(2)})`);
ok(E.careerOdds(5, 40) > 0.93 && Math.abs(E.careerOdds(60, 40, true) - 0.86) < 0.06, 'top-ten pick at 40 games and goalie at 40 games near measured');
[0, 20, 60, 120].forEach((g) => {
  let prev = 1;
  [19, 20, 21, 22, 23, 24].forEach((a) => { const o = E.careerOdds(64, g, false, null, a); ok(o <= prev + 1e-12, `career odds don't rise with age (${g} GP, age ${a})`); prev = o; });
  ok(E.careerOdds(64, g, false, null, 20) === E.careerOdds(64, g, false, null, 21) && E.careerOdds(64, g, false, null, 21) === E.careerOdds(64, g), `no age effect up to ${E.CAREER.age0} (${g} GP)`);
  ok(E.careerOdds(64, g, true, null, E.CAREER.ageG0) === E.careerOdds(64, g, true) && E.careerOdds(64, g, true, null, 23) < E.careerOdds(64, g, true, null, 21), `goalies: an age term past ${E.CAREER.ageG0} (${g} GP)`);
});
ok(E.careerOdds(100, 0, false, null, 23) < 0.1 && E.careerOdds(100, 0, false, null, 23) < E.pNHL(100) / 2 && E.careerOdds(100, 40, false, null, 23) < E.careerOdds(100, 40, false, null, 20.5) - 0.1, 'a 23-year-old: low odds without NHL games, well below a 20-year-old with the same 40');
ok(pool.filter((x) => x.pros).every((x) => Math.abs(x.pros.ageJ - E.prosAge(x.p)) < 1e-12), 'prospects (goalies too) carry their Jan 1 age');
// goalie arrival (E.G_ARRIVE, tools/research/goalie_eta.js): a goalie prospect's later seasons follow the measured curve
pool.filter((x) => x.pros && x.p.slot === 'G').forEach((x) => {
  const a = x.pros.arr, g = x.pros.arrGP, n = x.p;
  ok(Array.isArray(a) && a.length === 7 && a[0] === 0 && a.every((v, i) => v >= 0 && v <= 1 && (i < 2 || x.pros.gEnd >= 10 || v >= a[i - 1])) && g.length === 7 && Math.abs(g[3] / E.G_ARRIVE.peakGP - a[3] / Math.min(1, E.G_ARRIVE.peakGP / E.gPeakGP)) < 1e-9, `goalie arrival curve well formed (${n.n})`);
  if (n.yWar && !(n.r && n.projGP >= 20)) ok(n.yWar.slice(1).every((w, i) => Math.abs(w - x.pros.peak * a[i + 1]) < 1e-9), `a goalie prospect's later seasons = odds x E.gPeak x the arrival curve (${n.n})`);
});
ok(E.gPeakGP > 30 && E.gPeakGP < 60 && E.gArrive(0)[1] < 0.2 && E.gArrive(0)[6] > 0.6 && E.gArrive(20)[1] > 0.6, `goalie arrival: slow without NHL games, quick with some (top-64 goalies ${E.gPeakGP.toFixed(1)} games)`);
// goalies by age (tools/research/goalie_age.js, 2005-2016 goalie picks): 22-24 with no NHL games, 6-10% made it
ok(E.careerOdds(64, 0, true, null, 23) < 0.2 && E.careerOdds(64, 0, true, null, 23) < E.pNHLG(64) / 2 && E.careerOdds(100, 0, true, null, 23.5) < 0.06, 'a goalie of 23 without NHL games: low odds');
ok(E.careerOdds(64, 40, true, null, 23) > 0.7 && E.careerOdds(64, 40, true, null, 23) < E.careerOdds(64, 40, true, null, 20), 'a goalie of 23 with 40 NHL games: below a 20-year-old with the same');
ok(pool.filter((x) => x.pros).every((x) => x.pros.gEnd === Math.round((x.p.cgp || 0) + (x.p.projGP > 0 ? E.remGP(x.p) : 0)) && x.pros.gEnd >= (x.p.cgp || 0)), 'career odds count NHL games to the end of the season (so far + expected from here)');
// draft-slot prior: falls with the slot; defensemen have their own (flatter) table; the spread narrows with evidence
[1, 3, 5, 10, 20, 32, 64, 128, 200].reduce((a, ov) => { ['F', 'D'].forEach((s) => ok(E.slotPriorPts(ov, s) <= E.slotPriorPts(a, s), `prior falls with the slot (${s} ${a} -> ${ov})`)); return ov; }, 1);
ok(E.slotPriorPts(1, 'D') / E.slotPriorPts(150, 'D') < E.slotPriorPts(1, 'F') / E.slotPriorPts(150, 'F'), 'defensemen prior is flatter by slot than forwards');
ok(E.prosSig(2, 0, 0) < E.prosSig(4, 0, 0) && E.prosSig(4, 0, 0) < E.prosSig(50, 0, 0) && E.prosSig(50, 200, 0) === E.prosSig(50, 0, 0) && E.prosSig(50, 0, 90) === 0.22, 'prospect spread: narrower for top picks and after 82 NHL games, not with junior evidence');
// goalies: their own slot table; save % against the league moves the odds; the value if he makes it is E.gPeak
ok(E.pNHLG(40) === 0.52 && E.pNHLG(100) === 0.18 && E.goalieOdds(40, null) === 0.52, 'goalie slot table');
ok(E.goalieOdds(80, { score: 1.2, rel: 1 }) > E.goalieOdds(80, { score: 0, rel: 1 }) && E.goalieOdds(80, { score: 1.2, rel: 0.5 }) < E.goalieOdds(80, { score: 1.2, rel: 1 }) && E.goalieOdds(80, { score: 0, rel: 1, pro: 1 }) > E.goalieOdds(80, { score: 0, rel: 1, pro: 0 }), 'goalie odds rise with save %, its weight and pro-league play');
ok(Math.abs(E.goalieForm([[DP.meta.seasonId, 'KHL', 'x', 20, 0, 0, 0.922, 0], [DP.meta.seasonId, 'MHL', 'y', 20, 0, 0, 0.925, 0]]).pro - 0.5) < 1e-9, 'pro share of a goalie\'s games');
ok(E.gBase('H-East') === E.G_BASE.NCAA && E.gBase('Sweden') === E.G_BASE.SHL && E.gBase('Sweden-2') === E.G_BASE.HockeyAllsvenskan && E.gBase('NCAA') === E.G_BASE.NCAA, 'goalie league bases read through league aliases');
pool.filter((x) => x.pros && x.p.slot === 'G').forEach((x) => ok(Math.abs(x.pros.peak - x.pros.peakRaw * x.pros.p) < 1e-12 && x.pros.peakRaw === E.gPeak && Math.abs(x.pros.p - E.careerOdds(x.p.dr ? x.p.dr[2] : null, x.pros.gEnd, true, E.goalieOdds(x.p.dr ? x.p.dr[2] : null, x.pros.form), x.pros.ageJ)) < 1e-12, `goalie prospect value = his odds x E.gPeak (${x.p.n})`));
// evidence-aware career odds: the slot rate with no evidence, rising with scoring, the fitted logistic in between
{
  const bl = (n, peak) => ({ n, peak }), L = (p) => Math.log(p / (1 - p));
  ok(E.evidenceOdds(50, null, 38) === E.pNHL(50), 'no evidence: the slot rate');
  let prev = 0; [1, 5, 10, 20, 30, 40, 60, 90].forEach((pk) => { const o = E.evidenceOdds(50, bl(60, pk), 38); ok(o > prev && o < 1, `career odds rise with scoring (${pk} pts)`); prev = o; });
  const o = E.evidenceOdds(50, bl(E.NHLE_K, 38), 38);
  ok(Math.abs(L(o) - (L(E.pNHL(50)) + 0.5 * E.EV_ODDS.a)) < 1e-9, 'evidence at the prior with half weight: logit + a / 2');
  ok(E.evidenceOdds(50, bl(60, 0), 38) === E.evidenceOdds(50, bl(60, E.EV_ODDS.floor), 38), 'evidence peak floored');
  ok(E.careerOdds(50, 0, false, 0.6) === 0.6 && E.careerOdds(50, 40, false, 0.6) > 0.6, 'career odds start from the evidence rate when given');
  const x = pool.find((y) => y.pros && y.p.slot !== 'G' && y.pros.blend);
  ok(x && Math.abs(x.pros.p - E.careerOdds(x.p.dr ? x.p.dr[2] : null, x.pros.gEnd, false, E.evidenceOdds(x.p.dr ? x.p.dr[2] : null, x.pros.blend, x.pros.prior), x.pros.ageJ)) < 1e-12, 'prospect odds = career odds from the evidence rate, at his age');
}
{ // a skater prospect's peak = games share x E[max(0, WAR)] over his spread
  const x = pool.find((y) => y.pros && y.p.slot === 'F' && y.pros.peakPts > 0), fit = E.ptsWar.F;
  ok(x && Math.abs(x.pros.peakRaw - E.PROS_GP * E.expWarFromPts(fit, x.pros.peakPts, x.pros.sig)) < 1e-9, 'prospect peak = games share x expected WAR over the spread');
}
// season lines are league play the model can read
pool.slice(0, 120).forEach((x) => E.seasonLines(x.p).forEach((l) => ok(l[2] > 0 && typeof l[0] === 'string', `season line for ${x.p.n}`)));

// ---- the nightly history
if (!haveRadar) { console.log('data/radar.js is missing: run node tools/prospect_radar.js'); fails++; }
else {
  const R = DP.radar, nd = R.dates.length;
  ok(R.model === E.PROSPECT_MODEL && !R.stale, `history is scored with the current prospect model (${R.model} vs ${E.PROSPECT_MODEL}); if not, run node tools/prospect_radar.js --backfill`);
  ok(nd >= 1 && R.dates.every((d, i) => /^\d{4}-\d\d-\d\d$/.test(d) && (i === 0 || R.dates[i - 1] < d)), 'history dates are sorted and unique');
  const age = (new Date(DP.meta.built.slice(0, 10)) - new Date(R.dates[nd - 1])) / 864e5;
  ok(age >= 0 && age <= 1, `history ends at the data build date (${R.dates[nd - 1]} vs ${DP.meta.built.slice(0, 10)})`);
  ok(R.ref.length === 2 + R.windows.length && R.ref[0] === nd - 1 && R.ref.every((i) => i >= 0 && i < nd), 'comparison dates are valid');
  let miss = 0, off = 0, rankOff = 0;
  pool.forEach((x) => {
    const h = R.p[x.key];
    if (!h) { miss++; return; }
    if (h.v.length !== nd || h.r.length !== nd || h.m.length !== R.ref.length) off++;
    else if (age === 0 && Math.abs(h.v[nd - 1] - x.stock) > 0.011) off++;
    if (age === 0 && h.r[nd - 1] !== x.rank && Math.abs(h.v[nd - 1] - x.stock) > 0.011) rankOff++;
  });
  ok(miss === 0, `every prospect has a history row (${miss} missing)`);
  ok(off === 0, `history's last night matches the live model (${off} off)`);
  ok(rankOff === 0, `ranks in the history match the live model (${rankOff} off)`);
  // ranks at each date are 1..k without gaps among the players tracked that night (players who left the pool aside)
  for (let i = 0; i < nd; i++) {
    const rs = Object.values(R.p).map((h) => h.r[i]).filter((r) => r !== null);
    ok(rs.length > 200 && new Set(rs).size === rs.length && Math.min(...rs) >= 1, `ranks on ${R.dates[i]} are distinct (${rs.length} players)`);
  }
  // games and points never go backwards within a season
  let back = 0;
  Object.values(R.p).forEach((h) => { for (let j = 1; j < h.m.length; j++) if (h.m[0] && h.m[j] && (h.m[0][0] < h.m[j][0] - 1 || h.m[0][2] < h.m[j][2])) back++; });
  ok(back <= 3, `season games don't run backwards (${back} cases)`);

  // ---- headlines
  const today = new Date().toISOString().slice(0, 10);
  let items = 0;
  Object.keys(R.news).forEach((k) => {
    ok(!!R.p[k], `headlines are filed under a tracked prospect (${k})`);
    const seen = new Set();
    R.news[k].forEach((it) => {
      items++;
      ok(/^\d{4}-\d\d-\d\d$/.test(it.d) && it.d <= today && it.t && it.s && /^https?:\/\//.test(it.u) && Array.isArray(it.k), `headline is complete (${k}: ${String(it.t).slice(0, 40)})`);
      ok(!seen.has(it.u), `no duplicate headline under one player (${it.u})`); seen.add(it.u);
    });
  });
  ok(R.sources.length >= 5 && R.sources.filter((s) => s.ok).length >= R.sources.length / 2, `most news sources were reachable (${R.sources.filter((s) => s.ok).length} of ${R.sources.length})`);
  console.log(`  ${pool.length} prospects, ${nd} nights, ${items} headlines from ${R.sources.filter((s) => s.ok).length}/${R.sources.length} sources`);
}
console.log(`${n - fails}/${n} checks passed`);
process.exit(fails ? 1 : 0);
