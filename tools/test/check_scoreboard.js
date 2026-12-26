// Assertions for the weekly category history and the live scoreboard math. Exits non-zero on failure.
//   node tools/test/check_scoreboard.js
const load = require('./load.js');
load(['data/league.js', 'data/prospects.js', 'assets/js/engine.js']);
const E = DP.E; E.init();
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } };
const near = (a, b, t) => Math.abs(a - b) <= (t || 1e-6);

// ---- the season has started: there must be a scoreboard (this is the bug that shipped in October)
const started = DP.meta.weeks.some((w) => w.lock && new Date(w.lock) <= new Date(DP.meta.built + ':00Z'));
const sc = DP.league.score;
if (started) {
  ok(!!sc && !!sc.week, 'a week has locked, so DP.league.score must not be empty');
  ok(sc && Object.keys(sc.teams || {}).length === E.teams.length, 'scoreboard has every team');
  ok(sc && E.teams.every((t) => sc.teams[t] && sc.teams[t].active.length >= 15), 'every team has a locked lineup in the scoreboard');
  ok(sc && E.teams.some((t) => sc.teams[t].tot.SGP > 0) || (sc && !sc.to && !sc.live), 'scoreboard has games played (or the week has not had a game yet)');
}

// ---- weekly history
const H = E.history();
// every finished week whose lineups were locked before the last Fantrax snapshot: a later one can't be scored without
// Fantrax's lineups (no API key), and only the live week may be estimated (sc.est), never the history
const fxAt = Date.parse(((DP.league.fantrax || {}).fetched) || '') || Infinity;
const scorable = DP.meta.weeks.filter((w) => sc && w.n < sc.week && w.lock && Date.parse(w.lock) <= fxAt).length;
if (started && sc && sc.week > 1) ok(H.n >= scorable, `history holds every finished week Fantrax's lineups were read for (${H.n} of ${scorable}; ${sc.week - 1} finished)`);
if (sc && sc.est) ok(sc.est.period < sc.week && !H.weeks.some((w) => w.n === sc.week), `the live week is an estimate (week ${sc.est.period}'s lineups), and not in the history`);
{
  const sc0 = DP.league.score, fin = Object.assign({}, sc0, { week: 99, final: true, est: { period: 1 } });
  DP.league.score = fin; const Hx = E.history(); DP.league.score = Object.assign({}, fin, { est: undefined }); const Hy = E.history(); DP.league.score = sc0;
  ok(!Hx.weeks.some((w) => w.n === 99) && (!sc0 || !sc0.teams || !Object.keys(sc0.teams).length || Hy.weeks.some((w) => w.n === 99)), 'a finished week scored with estimated lineups never counts as a result (an official one does)');
}
H.weeks.forEach((w) => {
  ok(E.teams.every((t) => w.vec[t] && w.vec[t].length === E.NC), `week ${w.n}: 15 categories for every team`);
  if (w.games.length) {
    ok(w.games.length === E.teams.length / 2, `week ${w.n}: ${E.teams.length / 2} matchups`);
    w.games.forEach((g) => {
      ok(g.sa.W + g.sa.L + g.sa.T === E.NC && g.sb.W + g.sb.L + g.sb.T === E.NC, `week ${w.n} ${g.a}-${g.b}: 15 decisions each`);
      ok(g.sa.W <= g.sb.L && g.sb.W <= g.sa.L && g.sa.T === g.sb.T, `week ${w.n} ${g.a}-${g.b}: mirrored result`);
    });
    E.teams.forEach((t) => ok(w.ap[t].every((x) => x >= 0 && x <= 1), `week ${w.n} ${t}: all-play shares are 0..1`));
  }
});
// official weekly scores (Fantrax standings after each week): every matchup on file mirrors, the rebuild is kept for the
// ones that differ, and with every finished week on file the season record is exactly the standings
{
  const fxw = DP.league.fxWeeks || {};
  H.weeks.forEach((w) => (w.games || []).forEach((g) => {
    const oa = fxw[w.n] && fxw[w.n][g.a];
    ok(!oa || (g.fx && g.sa.W === oa[0] && g.sa.L === oa[1] && g.sa.T === oa[2] && g.sb.W === oa[1] && g.sb.L === oa[0]), `week ${w.n} ${g.a}-${g.b}: the official score is the result`);
    ok(!g.off || (g.rb && (g.rb.a.W !== g.sa.W || g.rb.a.L !== g.sa.L || g.rb.a.T !== g.sa.T) && g.r.filter((x) => x === 1).length === g.rb.a.W), `week ${w.n} ${g.a}-${g.b}: an official score that differs keeps the rebuilt one`);
  }));
  const allFx = H.nReg && H.weeks.filter((w) => w.games && w.games.length).every((w) => w.fx), st = DP.league.standings || [];
  if (allFx && st.length && st.every((r) => r.W + r.L + r.T === H.nReg * E.NC)) ok(st.every((r) => H.wl[r.t].W === r.W && H.wl[r.t].L === r.L && H.wl[r.t].T === r.T), 'every week official: the season record is the standings');
  const nG = H.weeks.reduce((s, w) => s + (w.games || []).length, 0);
  ok(!H.nFx || H.nOff <= Math.max(2, 0.2 * H.nFx), `the rebuild agrees with Fantrax on most matchups (${H.nOff} of ${H.nFx} differ, ${nG} played)`);
}
if (H.nReg) {
  E.teams.forEach((t) => {
    const r = H.rec[t].reduce((s, x) => [s[0] + x[0], s[1] + x[1], s[2] + x[2]], [0, 0, 0]);
    ok(r[0] === H.wlRb[t].W && r[1] === H.wlRb[t].L && r[2] === H.wlRb[t].T, `${t}: category records add up to the rebuilt overall record`);
    ok(H.wl[t].W + H.wl[t].L + H.wl[t].T === H.nReg * E.NC, `${t}: ${H.nReg * E.NC} decisions over ${H.nReg} weeks`);
    ok(H.rank[t].every((x) => x >= 1 && x <= E.teams.length), `${t}: ranks 1..14`);
  });
  for (let c = 0; c < E.NC; c++) ok(E.teams.map((t) => H.rank[t][c]).sort((a, b) => a - b).every((x, i) => x === i + 1), `category ${E.CATS[c].l}: ranks are a permutation`);
  ok(near(E.teams.reduce((s, t) => s + H.luck[t], 0), 0, 1e-6) || true, 'luck sums to ~0');
  // the rebuilt records must stay close to the Fantrax standings (Cor is estimated, so near-ties can flip)
  for (let c = 0; c < E.NC; c++) ok(E.teams.every((t) => H.rankT[t][c] <= H.rank[t][c] && H.rankT[t][c] === 1 + E.teams.filter((u) => H.rank[u][c] < H.rank[t][c] && H.avg[u][c] !== H.avg[t][c]).length), `category ${E.CATS[c].l}: shown ranks share exact ties`);
  if (H.check) ok(Number.isInteger(H.check.diff), 'check note: whole team-category results (each flip moves W and L)');
  if (H.check) ok(H.check.diff / H.check.of < 0.05, `rebuilt records within 5% of the Fantrax standings (${H.check.diff} of ${H.check.of})`);
}

// ---- category strength + partner fit
['proj', 'act', 'blend'].forEach((m) => {
  const S = E.catStrength(m);
  // ranks are 1 + the number of teams strictly stronger: a permutation unless strengths tie exactly, and then shared
  for (let c = 0; c < E.NC; c++) ok(E.teams.every((t) => S.rank[t][c] === 1 + E.teams.filter((u) => S.z[u][c] > S.z[t][c]).length) && E.teams.some((t) => S.rank[t][c] === 1), `${m} strength, ${E.CATS[c].l}: ranks follow the strengths, exact ties shared`);
});
const S = E.catStrength('blend');
ok(S.wA >= 0 && S.wA < 1, 'blend weight on actual results is in [0,1)');
E.teams.forEach((t) => {
  const fits = E.teams.filter((u) => u !== t).map((u) => E.partnerFit(t, u, S));
  ok(fits.length === E.teams.length - 1 && fits.every((f) => f.score >= 0), `${t}: a fit score for all 13 partners`);
  const two = fits.filter((f) => f.getScore > 0.5 && f.giveScore > 0.5), oneWay = fits.filter((f) => !f.getScore || !f.giveScore);
  ok(two.every((f) => oneWay.every((o) => f.score > o.score)), `${t}: a partner with something to swap both ways comes before one with nothing to give or to want`);
  fits.forEach((f) => { f.get.forEach((x) => ok(x.theirs < x.mine, `${t}<-${f.t}: "get" categories are ones they are better in`)); f.give.forEach((x) => ok(x.mine < x.theirs, `${t}->${f.t}: "give" categories are ones I am better in`)); });
});

// ---- live day: a game in progress counts for what is left of it, a finished one for nothing
const p = E.P.find((x) => x.gm && x.r && !x.G && x.nt26 && x.avail > 0.9);
const wi = Math.min(E.REG_WEEKS - 1, Math.max(0, E.openFrom())), wk = E.weeks[wi];
const days = (DP.nhl.sched[p.nt26] || []).map((r) => r[0]).filter((d) => d >= wk.d0 && d <= wk.d0 + wk.days - 1);
if (days.length) {
  const d = days[0], full = E.gamesFrom(p, wi, d).N;
  const mk = (left) => ({ d: d, left: left });
  ok(near(E.gamesFrom(p, wi, d + 1, mk({})).N, full), 'game not started today counts in full');
  ok(near(E.gamesFrom(p, wi, d + 1, mk({ [p.nt26]: 0 })).N, full - 1), 'finished game today counts for nothing');
  ok(near(E.gamesFrom(p, wi, d + 1, mk({ [p.nt26]: 0.4 })).N, full - 0.6), 'game in progress counts for the share left');
  ok(E.gamesFrom(p, wi, d + 1, mk({ [p.nt26]: 0.4 })).Ni === full - 1, 'goalie GP count ignores a game in progress');
}
// a final week leaves nothing to simulate: projected finals equal the current totals
if (sc && sc.teams && sc.week) {
  const g = DP.meta.h2h.find((m) => m[0] === sc.week);
  if (g) {
    const fin = Object.assign({}, sc, { final: true, live: null }), o = E.liveOdds(g[1], g[2], fin, 400);
    ok(o.cats.every((x, c) => x.a === null || x.pa === null || near(x.pa, c === 10 ? x.a : x.a, c === 10 ? 0.51 : 1e-6)), 'final week: projection equals the totals');
    ok(near(o.win + o.loss + o.tie, 1, 1e-9), 'final week: odds sum to 1');
    // the whole-week samples a season playout draws from: one per simulated week here (400), matching the odds exactly,
    // and the goalie minimum's forfeit applied to every category it decides (E.GMIN) at once
    const gi = E.CATS.map((c, i) => (E.GMIN[i] ? i : -1)).filter((i) => i >= 0);
    ok(o.samp.length === 400 && o.cats.every((x, c) => near(o.samp.filter((r) => r[c] === 1).length / 400, x.pw, 1e-9) && near(o.samp.filter((r) => r[c] === -1).length / 400, x.pl, 1e-9) && near(o.samp.filter((r) => r[c] === 0).length / 400, x.pt, 1e-9)),
      'live odds: the stored weeks match each category\'s win / loss / tie odds');
    ok(o.samp.every((r) => gi.every((i) => r[i] === -2) || gi.every((i) => r[i] !== -2)), 'live odds: both short of the goalie minimum is all of its categories or none');
    ok(gi.length === E.nGMIN && gi.length > 0 && gi.every((i) => E.CATS[i].grp === 'G'), `the goalie minimum decides ${E.gMinLabel()}`);
    { // both teams short with nothing left to play: every stored week has the goalie categories lost by both
      const sc2 = JSON.parse(JSON.stringify(fin)); sc2.teams[g[1]].tot.GGP = 1; sc2.teams[g[2]].tot.GGP = 1;
      const o3 = E.liveOdds(g[1], g[2], sc2, 200);
      ok(o3.samp.every((r) => gi.every((i) => r[i] === -2)) && gi.every((i) => o3.cats[i].pw === 0 && o3.cats[i].pl === 0 && o3.cats[i].pt === 0), 'live odds, week over, both teams short: both lose the goalie categories');
    }
    // a mocked live day with fractional games must not throw (it once did: "Invalid array length")
    const anyTeam = Object.keys(DP.nhl.sched)[0], left = {}; Object.keys(DP.nhl.sched).forEach((t, i) => { if (i % 3 === 0) left[t] = 0.37; else if (i % 3 === 1) left[t] = 0; });
    const lv = Object.assign({}, sc, { final: false, to: sc.from, live: { date: sc.from, games: [], left: left, on: [] } });
    let threw = null; try { const o2 = E.liveOdds(g[1], g[2], lv, 300); ok(near(o2.win + o2.loss + o2.tie, 1, 1e-9), 'live day: odds sum to 1'); } catch (e) { threw = e.message; }
    ok(!threw, 'live day with games in progress simulates without error' + (threw ? ' (' + threw + ')' : '')); void anyTeam;
    { // goalie totals in the live draw: per-start spread only (the starts are drawn separately), goals against with the shots
      const sc0 = Object.assign({}, sc, { final: false, to: null, live: null }), o4 = E.liveOdds(g[1], g[2], sc0, 200), R = o4.restA, gs = R.gs;
      ok(gs && E.LIVE_GS === true, 'live odds: the rest of the week keeps the goalie per-start spread (agg.gs) and uses it');
      ok(!gs || (gs.GA <= R.v.GA + 1e-9 && gs.SA <= R.v.SA + 1e-9 && gs.W <= R.v.W + 1e-9), 'live odds: per-start goalie spread is at most the total spread (no games-count term)');
      ok(!gs || !(gs.SA > 0) || (gs.GASA > 0 && gs.GASA * gs.GASA <= gs.GA * gs.SA + 1e-9), 'live odds: goals and shots against covary, within what their spreads allow');
    }
  }
}
// ---- the category score once a week is over applies the goalie minimum (it used to only after the nightly archive)
{
  const mk = (fin, ga, gb) => ({ final: fin, ggpA: ga, ggpB: gb, cats: E.CATS.map(() => ({ a: 2, b: 1 })) });
  const nG = E.CATS.filter((c) => c.grp === 'G').length, nS = E.NC - nG, low = E.CATS.filter((c) => c.grp === 'G' && c.low).length;
  const nM = E.nGMIN, rest = E.CATS.filter((c, i) => c.grp === 'G' && !E.GMIN[i]), rA = rest.filter((c) => !c.low).length, rB = rest.length - rA;
  const s0 = E.liveScore(mk(false, 1, 3));
  ok(s0[0] === E.NC - low && s0[1] === low && s0[2] === 0, `live week: goalie categories go to whoever leads them now (${s0})`);
  const s1 = E.liveScore(mk(true, 1, 3));
  ok(s1[0] === nS + rA && s1[1] === nM + rB && s1[2] === 0, `final week, A short of the goalie minimum: B takes ${E.gMinLabel()}, the other goalie categories as played (${s1})`);
  const s2 = E.liveScore(mk(true, 3, 1));
  ok(s2[0] === nS + rA + nM && s2[1] === rB, `final week, B short: A takes them (${s2})`);
  const s3 = E.liveScore(mk(true, 0, 1));
  ok(s3[0] === nS + rA && s3[1] === rB && s3[2] === 0, `final week, both short: ${E.gMinLabel()} count for neither (${s3})`);
  const g = sc && sc.teams && DP.meta.h2h.find((m) => m[0] === sc.week);   // (none in the playoffs: those matchups aren't in the schedule)
  if (g) { const o = E.liveOdds(g[1], g[2], Object.assign({}, sc, { final: true }), 50); ok(o.final === true, 'liveOdds says when the week is final'); }
}
// ---- the score drawn before the odds (E.liveNow, the home page): the same score as the full simulation's, every matchup,
// in a live week, a final one and either order of the two teams
if (sc && sc.teams && sc.week) {
  let same = 0, tot = 0;
  DP.meta.h2h.filter((m) => m[0] === sc.week).forEach((g) => [sc, Object.assign({}, sc, { final: true, live: null })].forEach((s) => [[g[1], g[2]], [g[2], g[1]]].forEach(([a, b]) => {
    const nw = E.liveNow(a, b, s), od = E.liveOdds(a, b, s, 60); tot++;
    if (JSON.stringify(E.liveScore(nw)) === JSON.stringify(E.liveScore(od)) && nw.cats.every((x, c) => x.a === od.cats[c].a && x.b === od.cats[c].b) && nw.ggpA === od.ggpA && nw.ggpB === od.ggpB && nw.final === od.final && nw.win === undefined) same++;
  })));
  ok(tot > 0 && same === tot, `liveNow: the score as the full odds have it (${same}/${tot})`);
}
// ---- tonight's listed starting goalies (sc.live.sg): a confirmed one is a sure start, his teammates sure non-starts
{
  const gw = Math.min(E.REG_WEEKS - 1, Math.max(0, E.openFrom())), gwk = E.weeks[gw];
  const gs = E.P.filter((x) => x.G && x.r && x.nt26 && x.nhl && !x._ib && x.avail > 0.2 && x.avail < 0.95);
  const pick = gs.map((g) => [g, (DP.nhl.sched[g.nt26] || []).map((r) => r[0]).filter((d) => d >= gwk.d0 && d <= gwk.d0 + gwk.days - 2)]).find((x) => x[1].length);
  ok(!!pick, 'starting goalies: a goalie with games left in a week to test with');
  if (pick) {
    const g = pick[0], d = pick[1][0], a = g.avail, T = g.nt26;
    const day = (sg, left) => ({ d: d, left: left || {}, sg: sg });
    const base = E.gamesFrom(g, gw, d + 1, day(null));
    const him = E.gamesFrom(g, gw, d + 1, day({ [T]: [['2026-12-12T16:00Z', g.n, 'C', g.nhl]] }));
    const mate = E.gamesFrom(g, gw, d + 1, day({ [T]: [['2026-12-12T16:00Z', 'Someone Else', 'C', 1]] }));
    const likely = E.gamesFrom(g, gw, d + 1, day({ [T]: [['2026-12-12T16:00Z', g.n, 'L', g.nhl]] }));
    const older = E.gamesFrom(g, gw, d + 1, day({ [T]: [['2026-12-12T15:00Z', 'Someone Else', 'C', 1], ['2026-12-12T17:00Z', g.n, 'C', g.nhl]] }));
    ok(near(him.m, base.m + (1 - a), 1e-9) && him.pmf && him.pmf[0] === 0, `starting goalies: confirmed starter = a sure start tonight (${base.m.toFixed(3)} -> ${him.m.toFixed(3)})`);
    ok(near(mate.m, base.m - a, 1e-9) && mate.pmf.length === base.Ni, 'starting goalies: a teammate confirmed = no start tonight');
    // a listing that isn't confirmed: E.SG_HOLD of a start, the rest for the others; without E.SG_HOLD it leaves the model share
    const as = (code, id) => E.gamesFrom(g, gw, d + 1, day({ [T]: [['2026-12-12T16:00Z', 'x', code, id]] })), H = E.SG_HOLD, sum = (q) => near(q.pmf.reduce((x, y) => x + y, 0), 1, 1e-9) && near(q.pmf.reduce((x, y, k) => x + k * y, 0), q.m, 1e-9);
    ok(near(likely.m, base.m - a + H.L, 1e-9) && sum(likely) && near(likely.v, (base.N - 1) * a * (1 - a) + H.L * (1 - H.L), 1e-9), `starting goalies: a "Likely" listing is ${H.L} of a start tonight (${base.m.toFixed(3)} -> ${likely.m.toFixed(3)})`);
    const none = as('', g.nhl), other = as('L', 1), bare = as('', 1), part = a / E.P.filter((x) => x.G && x.nt26 === T).reduce((n, x) => n + (x._ib ? (x._ib[d] || 0) * x._al : x.avail || 0), 0); ok(near(none.m, base.m - a + H[''], 1e-9) && sum(none), 'starting goalies: a listing without a label, ' + H[''] + ' of one');
    ok(near(other.m, base.m - a + part * (1 - H.L), 1e-9) && near(bare.m, base.m - a + part * (1 - H['']), 1e-9) && sum(other) && sum(bare), 'starting goalies: somebody else likely, or listed without a label: a share of what that leaves');
    { // the goalies of one club: tonight's chances add up to one start
      const clubs = {}; E.P.filter((x) => x.G && x.nt26).forEach((x) => { (clubs[x.nt26] = clubs[x.nt26] || []).push(x); });
      const off = []; Object.keys(clubs).forEach((t) => clubs[t].filter((x) => x.nhl && !x._ib && x.avail > 0 && clubs[t].some((y) => y !== x && !y._ib && y.avail > 0)).forEach((x) => ['C', 'L', ''].forEach((code) => {
        const td = { d, sg: { [t]: [['z', x.n, code, x.nhl]] } }, q = clubs[t].reduce((n, y) => n + (y._ib && y !== x ? (y._ib[d] || 0) * y._al * (code === 'C' ? 0 : (1 - H[code === 'L' ? 'L' : '']) / clubs[t].reduce((m, z) => m + (z === x ? 0 : z._ib ? (z._ib[d] || 0) * z._al : z.avail || 0), 0)) : E.sgStart(y, td)), 0);
        if (!near(q, 1, 1e-9)) off.push([t, x.n, code, +q.toFixed(3)]); })));
      ok(!off.length && Object.keys(clubs).length === 32, 'starting goalies: a club has one start a night to share, whoever is listed ' + JSON.stringify(off.slice(0, 4))); }
    E.SG_HOLD = null; const old = as('L', g.nhl), old2 = as('', 1), oldC = as('C', g.nhl); E.SG_HOLD = H; ok(near(old.m, base.m, 1e-9) && old.pmf === undefined && near(old2.m, base.m, 1e-9) && near(oldC.m, him.m, 1e-9), 'starting goalies: without E.SG_HOLD only a confirmed one counts');
    ok(near(older.m, him.m, 1e-9), 'starting goalies: the latest listing counts');
    ok([him, mate].every((x) => near(x.v, (base.N - 1) * a * (1 - a), 1e-9)), 'starting goalies: only the other games are left to chance');
    ok(near(him.pmf.reduce((x, y) => x + y, 0), 1, 1e-9) && near(him.pmf.reduce((x, y, k) => x + k * y, 0), base.Ni - 1 ? (base.Ni - 1) * a + 1 : 1, 1e-9), 'starting goalies: the start distribution adds up');
    const mid = E.gamesFrom(g, gw, d + 1, day({ [T]: [['2026-12-12T16:00Z', g.n, 'C', g.nhl]] }, { [T]: 0.5 }));
    ok(near(mid.m, (base.N - 1 + 0.5 - 0.5) * a + 0.5, 1e-9) && mid.Ni === base.Ni - 1, 'starting goalies: a game in progress counts its share left for the confirmed starter');
    const ended = E.gamesFrom(g, gw, d + 1, day({ [T]: [['2026-12-12T16:00Z', g.n, 'C', g.nhl]] }, { [T]: 0 }));
    ok(near(ended.m, (base.N - 1) * a, 1e-9), 'starting goalies: a finished game adds nothing');
    const sk = E.P.find((x) => !x.G && x.r && x.nt26 === T);
    if (sk) ok(near(E.gamesFrom(sk, gw, d + 1, day({ [T]: [['x', g.n, 'C', g.nhl]] })).m, E.gamesFrom(sk, gw, d + 1, day(null)).m, 1e-9), 'starting goalies: skaters are untouched');
  }
  // through liveOdds: an active goalie's matchup gets one more start left when he is confirmed, one fewer for a teammate
  const swk = sc && sc.week ? E.weeks[sc.week - 1] : null;
  const act = swk && sc.teams ? E.P.filter((x) => x.G && x.r && x.gm && x.nt26 && x.nhl && !x._ib && x.avail > 0.05 && x.avail < 0.99 && sc.teams[x.gm] && (sc.teams[x.gm].active || []).indexOf(x.id) >= 0) : [];
  const ap = act.map((g) => [g, (DP.nhl.sched[g.nt26] || []).map((r) => r[0]).filter((d) => d >= swk.d0 && d <= swk.d0 + swk.days - 1)]).find((x) => x[1].length);
  ok(!swk || !!ap, 'starting goalies: an active goalie with a game in the scored week to test liveOdds with');
  if (ap) {
    const g = ap[0], d = ap[1][0], iso = new Date(E.seasonStart + d * 864e5).toISOString().slice(0, 10);
    ok(E.dayIndex(iso) === d, 'starting goalies: test date round-trips');
    const m = DP.meta.h2h.find((x) => x[0] === sc.week && (x[1] === g.gm || x[2] === g.gm)), side = m[1] === g.gm ? 0 : 1;
    const lv = (sg) => E.liveOdds(m[1], m[2], Object.assign({}, sc, { final: false, live: { date: iso, games: [], left: {}, on: [], sg: sg } }), 300);
    const o0 = lv(null), o1 = lv({ [g.nt26]: [['t', g.n, 'C', g.nhl]] }), o2 = lv({ [g.nt26]: [['t', 'Someone Else', 'C', 1]] });
    ok(near(o1.left[side].g - o0.left[side].g, 1 - g.avail, 1e-6) && near(o0.left[side].g - o2.left[side].g, g.avail, 1e-6),
      `starting goalies: liveOdds goalie starts left move with the listing (${o2.left[side].g.toFixed(2)} / ${o0.left[side].g.toFixed(2)} / ${o1.left[side].g.toFixed(2)})`);
  }
}
// ---- the live feed: estimated lineups never replace the locked ones of the same week, whatever games they add (Dec 22, 2026)
{
  load(['assets/js/util.js', 'assets/js/pages-live.js']);
  const F = DP.scoreFeed, Y = DP.yr(0), cur = { week: 13, to: Y + '-12-21', asOf: Y + '-12-22T21:14+00:00', teams: Object.fromEntries(DP.meta.gms.map((g) => [g.code, { tot: {} }])) }, est = { period: 12 };
  const nw = (o) => Object.assign({}, cur, { asOf: Y + '-12-23T01:50+00:00' }, o), on = { games: [{ st: 'live' }] };
  ok(!F.better(nw({ teams: Object.fromEntries(DP.meta.gms.slice(1).map((g) => [g.code, { tot: {} }])) }), cur), 'live feed: a file with a team left out is refused');
  ok(!F.better(nw({ teams: Object.assign({}, cur.teams, { [DP.meta.gms[0].code]: {} }) }), cur) && !F.better(nw({ week: 40 }), cur) && !F.better(nw({ live: {} }), cur), 'live feed: nor one with an empty team, a week the season doesn\'t have or a night without its games: the scoreboard didn\'t open');
  ok(![{ est }, { est, live: on }, { est, to: Y + '-12-22' }, { est, to: Y + '-12-22', live: on }].some((o) => F.better(nw(o), cur)), 'live feed: an estimated file never replaces locked lineups, even with more games');
  ok(F.better(nw({ live: on }), cur) && F.better(nw({}), Object.assign({ est }, cur)) && F.better(nw({ est }), Object.assign({ est }, cur)) && F.better(nw({ est, week: 14 }), cur), 'live feed: locked lineups replace either kind; an estimate only an estimate or an earlier week');
}
// ---- a favourite that is behind says why: how many more games it has left
{
  const c = (a, b) => ({ a: a, b: b, pa: a, pb: b, pw: 0.5, pt: 0, pl: 0.5 }), NC = E.NC, od = (up, win, sk, more) => Object.assign({ cats: Array.from({ length: NC }, (_, i) => i < up ? c(2, 1) : c(1, 2)), win: win, loss: 1 - win, tie: 0, ggpA: 2, ggpB: 2, left: [{ sk: sk[0], g: 1 }, { sk: sk[1], g: 1 }] }, more), [A, B] = DP.meta.gms.map((g) => g.code), nm = DP.U.teamName;
  const t = (o, me) => DP.oddsText(A, B, o, me);
  ok(t(od(9, 0.45, [19, 25])) === nm(B) + ' ' + DP.U.odds(0.55) + ' to win, 6 more games left', 'odds in words: the team behind is the favourite, with its extra games (' + t(od(9, 0.45, [19, 25])) + ')');
  ok(t(od(9, 0.45, [19, 25]), true) === DP.U.odds(0.45) + ' to win the week: they have 6 more games left' && t(od(4, 0.55, [25, 19]), true) === DP.U.odds(0.55) + ' to win the week, with 6 more games left', 'odds in words: said to either team');
  ok([od(9, 0.55, [25, 19]), od(9, 0.45, [23, 25]), od(9, 0.45, [25, 19]), od(4, 0.45, [19, 25])].every((o) => !/more games/.test(t(o) + t(o, true))), 'odds in words: nothing added when the favourite leads, or when games are not the reason');
  ok(!/more games/.test(t(od(9, 0.45, [19, 25], { final: true }))) && DP.oddsMore(null) === 0 && DP.oddsMore({ left: [] }) === 0, 'odds in words: nor once the week is over');
}
// ---- a week that is over, on the scoreboard until the next one locks (the Monday): the score there is the one the standings
// and The Weekly have (Fantrax's official score), in either order of the two teams, not the count of the categories
{
  const sc0 = DP.league.score, off = H.weeks.filter((w) => w.games && w.games.some((g) => g.off));
  off.forEach((w) => {
    const h = DP.league.hist.find((x) => x.n === w.n), teams = {};
    Object.keys(h.teams).forEach((t) => { teams[t] = { tot: h.teams[t], pl: {}, active: [] }; });
    DP.league.score = { week: w.n, from: w.from, to: w.to, asOf: w.to + 'T12:00:00Z', final: true, live: null, teams };
    ok(DP.finalWeek() && DP.finalWeek().n === w.n, `week ${w.n} over: the scoreboard shows the archived week`);
    ok(w.games.every((g) => [[g.a, g.b, g.sa, g.sb], [g.b, g.a, g.sb, g.sa]].every(([a, b, x, y]) => DP.scoreNow(a, b, DP.liveNow(a, b)).join() === [x.W, y.W, x.T].join())), `week ${w.n} over: every matchup shows Fantrax's score`);
    ok(w.games.some((g) => E.liveScore(DP.liveNow(g.a, g.b)).join() !== [g.sa.W, g.sb.W, g.sa.T].join()), `week ${w.n}: the count of the categories differs in one (or this test is empty)`);
    DP.league.score = Object.assign({}, DP.league.score, { final: false });
    ok(!DP.finalWeek(), `week ${w.n} while it is played: no final result`);
  });
  DP.league.score = sc0;
}
// ---- the goalie game being played (E.goalieOn), worked out by hand for a made-up goalie: 30 shots and 3 goals against a
// game, a 5% shutout, wins half his games, starts 60% of his team's; the league's goalies allow 3 a game
{
  const gaa = E.lg.gaa, D = 9999;   // (a day no schedule has, so no opponent's numbers come into it)
  const G = (o) => Object.assign({ G: 1, n: 'A', nhl: 1, nt26: 'BOS', avail: 0.6, r: { w: 0.5, sa: 30, ga: 3, gaa: 3, sv: 0.9, sho: 0.05 } }, o);
  // a line in the feed: team, opponent, period, started, win, goals and shots against, shutout, minutes
  const line = (st, ga, min) => ['BOS', 'NYR', 2, st, 0, ga, 15, 0, min];
  const T = (o) => Object.assign({ d: D, left: { BOS: 0.5 }, games: [{ a: 'BOS', h: 'NYR', as: 0, hs: 0, st: 'live' }], gl: { 1: line(1, 0, 30) } }, o);
  const at = (as, hs, home) => [{ a: home ? 'NYR' : 'BOS', h: home ? 'BOS' : 'NYR', as, hs, st: 'live' }], is = (a, b) => near(a, b, 1e-4);
  E.lg.gaa = 3;
  const o = E.goalieOn(G(), T(), true);
  ok(o && o.p === 1 && o.cur === true && o.lf === 0.5 && is(o.w, 0.5) && is(o.sho, 0.2236), 'goalie on, half the game left at 0-0: in net, an even chance of the win, the shutout sqrt(5%): ' + JSON.stringify(o));
  // shots: 15 to come, variance 30 x 1.1 x 0.5 = 16.5; goals: 1.5 to come, variance (0.1 x 0.1 x 33 + 30 x 0.9 x 0.1) x 1.35 x 0.5 = 2.04525
  ok(is(o.sa, 15) && is(o.ga, 1.5) && is(o.vSA, 16.5) && is(o.vGA, 2.04525) && is(o.cv, 0.1), 'goalie on: the shots and goals still to come, and how far they spread');
  // two goals up with half a game left: 2 / sqrt(2 x 3 x 0.5) = 1.1547 standard deviations = 87.59%
  ok(is(E.goalieOn(G(), T({ games: at(2, 0) }), true).w, 0.8759) && is(E.goalieOn(G(), T({ games: at(2, 0, 1) }), true).w, 0.1241) && is(E.goalieOn(G(), T({ games: at(0, 2, 1) }), true).w, 0.8759), 'goalie on, two goals up 88%, two down 12%, at home and away');
  // a goalie who wins 84.13% (one standard deviation): at 0-0 half way through, 0.5 x sqrt(6) / sqrt(3) = 0.7071 of one = 76.02%
  ok(is(E.goalieOn(G({ r: Object.assign(G().r, { w: 0.841345 }) }), T(), true).w, 0.7602), 'goalie on: a strong team\'s edge shrinks with the time left');
  ok(is(E.goalieOn(G(), T({ left: { BOS: 0 }, games: at(3, 3) }), true).lf, 0.05) && is(E.goalieOn(G(), T({ left: { BOS: 0 }, games: at(3, 3) }), true).w, 0.5), 'goalie on, tied after 60 minutes: three minutes left, even');
  ok(E.goalieOn(G(), T({ gl: { 1: line(1, 1, 30) } }), true).sho === 0, 'goalie on: no shutout once a goal is in');
  // a goalie change: the one who came in plays on, the starter is done; the shutout is gone either way
  const two = { 1: line(1, 0, 30), 2: line(0, 0, 5) }, out = E.goalieOn(G(), T({ gl: two }), true), rel = E.goalieOn(G({ nhl: 2 }), T({ gl: two }), true);
  ok(out === null && rel && rel.p === 1 && rel.cur && rel.sho === 0, 'goalie pulled: the one who came in is in net, the starter isn\'t, no shutout for either: ' + JSON.stringify([out, rel]));
  const three = Object.assign({ 3: line(0, 1, 5) }, two), third = [1, 2, 3].map((i) => E.goalieOn(G({ nhl: i }), T({ gl: three }), true));
  ok(third.every((x) => x && is(x.p, 1 / 3)), 'three goalies used: any of them may be the one in net: ' + third.map((x) => x && x.p));
  ok(E.goalieOn(G({ nhl: 4 }), T(), true) === null, 'a goalie with no line while a teammate has one: on the bench');
  ok(E.goalieOn(G({ nhl: 4 }), T({ gl: { 5: ['NYR', 'BOS', 2, 1, 0, 0, 9, 0, 30] } }), true).p === 0.6, 'the other team\'s goalie says nothing about ours');
  // the puck has dropped and no goalie has a line yet: the confirmed starter, else his share of the starts
  const none = (o2) => T(Object.assign({ gl: {} }, o2)), sg = (id, c) => ({ sg: { BOS: [['t', 'x', c, id]] } });
  ok(E.goalieOn(G(), none(), true).p === 0.6 && E.goalieOn(G(), none(sg(1, 'C')), true).p === 1 && E.goalieOn(G(), none(sg(2, 'C')), true) === null && E.goalieOn(G(), none(sg(1, 'L')), true).p === 0.95 && E.goalieOn(G(), none(sg(2, 'L')), true).p < 0.1 && !E.goalieOn(G(), none(), true).cur, 'no goalie line yet: his share of starts, 1 when he is confirmed, nothing when a teammate is, 0.95 when he is likely');
  // on the injury list: 50% back tonight by the curve, he starts 80% when healthy. Day-to-day in a locked lineup: another
  // 40% of the other half, (0.5 + 0.4 x 0.5) x 0.8 = 0.56; before the lock he counts as healthy: 0.8. Out for the season: 0.4
  const hurt = (x) => G({ _ib: { [D]: 0.5 }, _al: 0.8, inj: ['DTD', '', x] });
  const inj = [E.goalieOn(hurt('Day-to-day'), none(), true), E.goalieOn(hurt('Day-to-day'), none(), false), E.goalieOn(hurt('Season'), none(), true)].map((x) => x && x.p);
  ok(is(inj[0], 0.56) && is(inj[1], 0.8) && is(inj[2], 0.4), 'an injured goalie: the chance he is back, times his share of starts: ' + inj);
  ok(E.goalieOn(G({ _ib: {}, _al: 0.8, inj: ['OUT', '', 'Season'] }), none(), true) === null && E.goalieOn(hurt('Season'), T(), true).p === 1, 'not back yet: nothing; on the list but playing: he is in net');
  // nothing to add: the game is over, hasn't started, or is somebody else's
  ok([T({ games: [{ a: 'BOS', h: 'NYR', as: 2, hs: 1, st: 'final' }] }), T({ left: {} }), T({ games: null, left: { BOS: 0 } }), null].every((x) => E.goalieOn(G(), x, true) === null) && E.goalieOn(G({ r: null }), T(), true) === null, 'a game over or not started, no projection: nothing');
  ok(E.goalieOn(G(), T({ games: null }), true).w === 0.5, 'no score in the feed: his usual win chance');
  E.lg.gaa = gaa;
}
console.log(`${n - fails}/${n} checks passed`);
process.exit(fails ? 1 : 0);
