/* Weekly matchup calibration data (research tool, not part of the nightly).
   For every finished fantasy week: the data as it stood on the last night before that week's lineup lock (git history
   of data/league.js), scored with today's engine, and each matchup's category model (means, variances, goalie games)
   for two lineups: the optimizer's (what the site shows before the lock) and the lineup each team actually locked
   (raw/<season>/weekly/week_NN.json). Next to it, what happened (today's data/league.js, E.history()).
     node tools/research/calib_weeks.js [out.json]      needs the season's history of data/league.js (a full clone)
   Analysis: tools/research/calib_weeks.py.
     --inj            score every night with today's injury return curves (see below)
     --al file.json   {week n: {nhl id: long-run share}}: p.al on nights built before it (see below)
     --opp file.json  {week n: {NHL team: {W: factor, ...}}} opponent factors as of that lock, merged into the night's
                      DP.nhl.opp (tools/research/opp_wins.py --weeks; nights before 2026-12-12 have none of their own)
     --av file.json   {week n: {nhl id: availability as of that lock}} to score older nights with the availability rule
                      (docs/BUILD_NOTES.md "Availability backtest"); nights built before it have no p.av of their own.
     --asof file.json from tools/research/asof_weeks.py: today's projection rules (rates, availability, long-run shares,
                      opponent factors) as they would have stood at each lock, laid over that night's rosters and lines.
                      With --inj this is today's whole weekly model on every finished week.
     DRAWS=<folder>   (environment, with --season) every later week drawn 4,000 times from each lock, for tools/research/season_sure.py
     --season         also the season simulation: from every lock night, each team's chance of being in a playoff spot
                      after the last finished week (E.simSeason on the matchups up to it), against who was. Needs the
                      real standings after that week (data/league.js). NOISE=0.05: another season-long team spread.
     SHRINK='{"Cor":0.8,...}' SHRINKG='{"SV":0.6}'   (environment) the ROS_SHRINK pull on older nights (BUILD_NOTES
                      "Projection spread"). */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..', '..');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'league.json'), 'utf8'));
const WEEKLY = path.join(ROOT, ...(cfg.rawFolder || 'raw/2026-27').split('/'), 'weekly');
const ENGINE = fs.readFileSync(process.env.ENGINE || path.join(ROOT, 'assets', 'js', 'engine.js'), 'utf8');   // ENGINE=<file>: another copy, for before / after
// DRAWS=<folder> (with --season): what tools/research/season_sure.py reads. From every lock, every later finished week drawn many
// times for each lasting spread of SPREADS, and each week's expected category points with the rosters of every earlier lock
const DRAWS = process.env.DRAWS, SPREADS = (process.env.SPREADS || '0,0.035,0.05,0.06,0.07,0.085,0.1,0.12,0.15').split(',').map(Number), ND = +process.env.ND || 4000;
const git = (c) => execSync('git ' + c, { cwd: ROOT, maxBuffer: 3e8 }).toString();

function load(leagueSrc, prospectsSrc, pin, av, al, opp, asof) {
  const ctx = vm.createContext({ console });
  ctx.window = ctx; ctx.self = ctx;
  vm.runInContext(leagueSrc, ctx); vm.runInContext(prospectsSrc, ctx); vm.runInContext(DRAWS ? ENGINE.replace('  function won(r)', '  E._draw = { setup: drawSetup, from: drawFrom, week: drawWeek, score: weekScore, normals: normals, stream: stream, unif: unif };\n  function won(r)') : ENGINE, ctx);
  // --opp: opponent factors as of that lock ({team: {W: f, ...}}), merged into the night's own DP.nhl.opp (if any)
  if (opp) {
    const N = ctx.DP.nhl, O = (N.opp = N.opp || { t: {} }).t;
    Object.keys(opp).forEach((t) => { O[t] = Object.assign({}, O[t] || {}, opp[t]); });
  }
  if (av) ctx.DP.players.forEach((p) => { if (p.nhl && av[p.nhl] !== undefined) p.av = av[p.nhl]; });
  if (al) ctx.DP.players.forEach((p) => { if (p.nhl && al[p.nhl] !== undefined && p.al === undefined) p.al = al[p.nhl]; });
  if (asof) {
    ctx.DP.nhl.opp = ctx.DP.nhl.opp || { t: {} }; ctx.DP.nhl.opp.t = asof.opp;
    const charts = {}; ctx.DP.players.forEach((p) => { if (p.dep && p.dep.ln) charts[p.nt || p.t] = 1; });
    ctx.DP.players.forEach((p) => {
      const r = p.nhl && asof.rates[p.nhl], gp = p.p26 && p.p26[0], a = p.nhl && asof.av[p.nhl];
      if (r && gp > 0) p.p26 = p.pos === 'G' ? [gp, r[0] * gp, r[1], r[2], r[3] * gp] : [gp].concat(r.map((x) => x * gp));
      if (a) {
        const out = p.inj && /\b(IR|LTIR|OUT|Injured)\b/i.test(p.inj[0]), ln = p.pos !== 'G' && charts[p.nt || p.t] && !out ? 1 : 0;
        p.av = (a[2] * a[3] + a[0] + (ln && p.dep && p.dep.ln ? 1 : 0)) / (a[2] + a[1] + ln);
        p.al = asof.al[p.nhl];
      }
    });
  }
  // SHRINK / SHRINKG (env, JSON {category: s}): pull each night's rest-of-season rates toward the category average, as
  // ROS_SHRINK in tools/build_data.py does from 2026-12-12 (nights built before it don't have it)
  const SH = JSON.parse(process.env.SHRINK || '{}'), IX = { PtD: 1, G: 2, A: 3, PIM: 4, SOG: 5, STP: 6, Hit: 7, Blk: 8, Tk: 9, Cor: 10 };
  Object.keys(SH).forEach((k) => {
    const c = IX[k], sk = ctx.DP.players.filter((p) => p.pos !== 'G' && p.p26 && p.p26[0] > 0 && (k !== 'PtD' || p.pos === 'D'));
    const w = sk.filter((p) => p.ytd && p.ytd[0] > 0), W = w.reduce((s, p) => s + p.ytd[0], 0);
    if (!W) return;
    const mu = w.reduce((s, p) => s + p.p26[c] / p.p26[0] * p.ytd[0], 0) / W;
    sk.forEach((p) => { p.p26[c] = (mu + SH[k] * (p.p26[c] / p.p26[0] - mu)) * p.p26[0]; });
  });
  const SG = JSON.parse(process.env.SHRINKG || '{}'), GI = { W: [1, 1], GAA: [2, 0], SV: [3, 0], SHO: [4, 1] };
  Object.keys(SG).forEach((k) => {
    const [c, tot] = GI[k], gs = ctx.DP.players.filter((p) => p.pos === 'G' && p.p26 && p.p26[0] > 0);
    const w = gs.filter((p) => p.ytd && p.ytd[0] > 0), W = w.reduce((s, p) => s + p.ytd[0], 0);
    if (!W) return;
    const rate = (p) => { const v = c === 3 && p.p26[3] > 1 ? p.p26[3] / 1000 : p.p26[c]; return tot ? v / p.p26[0] : v; };
    const mu = w.reduce((s, p) => s + rate(p) * p.ytd[0], 0) / W;
    gs.forEach((p) => { const r = mu + SG[k] * (rate(p) - mu); p.p26[c] = tot ? r * p.p26[0] : r; });
  });
  if (pin) ctx.DP.nowOverride = ctx.DP.meta.built + ':00Z';
  if (INJ && ctx.DP.league) { ctx.DP.league.ros = ctx.DP.league.ros || {}; ctx.DP.league.ros.inj = INJ; }
  ctx.DP.E.init();
  return ctx;
}
const r4 = (x) => (x === null || x === undefined || isNaN(x) ? null : Math.round(x * 1e4) / 1e4);
function cv(E, agg) { const c = E.catVec(agg); return { mu: c.mu.map(r4), va: c.va.map(r4), gFail: r4(c.gFail), gpmf: c.gpmf.map(r4), ggp: r4(agg.m.GGP) }; }

// --inj: give every night today's injury return curves (league.ros.inj, from 2026-12-12), so the weekly model's
// injury curves can be scored on weeks built before them (the curves were fit on this season's lists: some look-ahead)
let INJ = null;
const injArg = process.argv.includes('--inj');
// --al file.json: {week n: {nhl id: long-run share}} for nights built before the build had p.al (2026-12-12), e.g. from
// the same rule as injury_weeks.py's long-run availability
const alArg = process.argv.indexOf('--al'), ALH = alArg > 0 ? JSON.parse(fs.readFileSync(process.argv[alArg + 1], 'utf8')) : null;
if (alArg > 0) process.argv.splice(alArg, 2);
const opArg = process.argv.indexOf('--opp'), OPH = opArg > 0 ? JSON.parse(fs.readFileSync(process.argv[opArg + 1], 'utf8')) : null;
if (opArg > 0) process.argv.splice(opArg, 2);
const avArg = process.argv.indexOf('--av'), AVH = avArg > 0 ? JSON.parse(fs.readFileSync(process.argv[avArg + 1], 'utf8')) : null;
if (avArg > 0) process.argv.splice(avArg, 2);
const asArg = process.argv.indexOf('--asof'), ASH = asArg > 0 ? JSON.parse(fs.readFileSync(process.argv[asArg + 1], 'utf8')) : null;
if (asArg > 0) process.argv.splice(asArg, 2);
const SEASON = process.argv.includes('--season'), SZ = [], FW = [];
const SCORE = process.argv.includes('--score'), SC = { ll: 0, br: 0, n: 0, exp: 0, won: 0, bins: [] };
const out = process.argv.filter((a) => !a.startsWith('--'))[2] || path.join(ROOT, 'calib_weeks.json');
const now = load(fs.readFileSync(path.join(ROOT, 'data', 'league.js'), 'utf8'), fs.readFileSync(path.join(ROOT, 'data', 'prospects.js'), 'utf8'), false);
const H = now.DP.E.history();
if (injArg) { INJ = now.DP.league.ros && now.DP.league.ros.inj; if (!INJ) { console.error('--inj: data/league.js has no ros.inj'); process.exit(1); } }
const nights = [];
git('log --format=%H_%cI -- data/league.js').trim().split('\n').forEach((l) => { const [h, d] = l.split('_'); nights.push({ h, t: Date.parse(d) }); });
nights.sort((a, b) => a.t - b.t);
if (!nights.length || nights[0].t > now.DP.E.lockTime(0).getTime()) { console.error('the history of data/league.js starts after week 1: run git fetch --unshallow first'); process.exit(1); }
const rows = [], OLD = {}, RV = [];
function expPts(E, W, g) { const pr = E.matchupProbs(W[g[1]][g[0] - 1], W[g[2]][g[0] - 1]), ex = (q) => q.reduce((x, y) => x + y.w + y.t / 2, 0); return [ex(pr), ex(E.flipProbs(pr))]; }
function drawAhead(ctx, k, last) {
  const E = ctx.DP.E, X = E._draw, nt = E.teams.length, ix = {}, gs = ctx.DP.meta.h2h.filter((g) => g[0] >= k), VA = new Float64Array(16), VB = new Float64Array(16);
  E.teams.forEach((t, i) => { ix[t] = i; });
  // this week's lineups from the rosters of each earlier lock (players who left the league's lists that night drop out)
  OLD[k] = {}; E.teams.forEach((t) => { OLD[k][t] = E.rosters[t].map((p) => p.id); });
  Object.keys(OLD).forEach((j) => {
    const ros = {}; E.teams.forEach((t) => { ros[t] = OLD[j][t].map((id) => E.byId[id]).filter(Boolean); });
    const W = +j === k ? E.baseline : E.leagueWeeks(ros);
    gs.forEach((g) => { const e = expPts(E, W, g); RV.push([+j, k, g[0], ix[g[1]], r4(e[0])], [+j, k, g[0], ix[g[2]], r4(e[1])]); });
  });
  X.setup(); const P = E.teams.map((t) => E.baseline[t].map((a, w) => (w + 1 >= k && w < last ? X.from(a) : null)));
  const nw = last - k + 1, z = new Float64Array(nt), eps = new Float64Array(nt), buf = new Uint8Array(SPREADS.length * ND * nw * nt);
  SPREADS.forEach((s, si) => {
    const R = X.stream(k * 7919 + 5);
    for (let i = 0; i < ND; i++) {
      X.normals(R, z, nt); for (let t = 0; t < nt; t++) eps[t] = s * z[t];
      gs.forEach((g) => {
        const a = ix[g[1]], b = ix[g[2]], q = ((si * ND + i) * nw + g[0] - k) * nt;
        X.week(P[a][g[0] - 1], eps[a], R, VA, false); X.week(P[b][g[0] - 1], eps[b], R, VB, false);
        const r = X.score(VA, VB, E.RULES.goalieMinGP), t = r & 31; buf[q + a] = 2 * (r >> 10) + t; buf[q + b] = 2 * (r >> 5 & 31) + t;   // twice the category points
      });
    }
  });
  fs.writeFileSync(path.join(DRAWS, 'lock' + k + '.bin'), buf);
}
H.weeks.forEach((w) => {
  const f = path.join(WEEKLY, 'week_' + String(w.n).padStart(2, '0') + '.json');
  if (!fs.existsSync(f)) return;
  const wk = JSON.parse(fs.readFileSync(f, 'utf8'));
  const lock = now.DP.E.lockTime(w.n - 1).getTime();
  const night = nights.filter((x) => x.t < lock).pop();
  if (!night) { console.log('week ' + w.n + ': no data before the lock'); return; }
  const ctx = load(git('show ' + night.h + ':data/league.js'), git('show ' + night.h + ':data/prospects.js'), true, AVH && (AVH[w.n] || {}), ALH && (ALH[w.n] || {}), OPH && OPH[w.n], ASH && ASH[w.n]), E = ctx.DP.E, wi = w.n - 1;
  let missing = 0;
  if (SEASON) {
    const last = H.weeks[H.weeks.length - 1].n, all = ctx.DP.meta.h2h, act = E.actual();
    if (!act || !act.odd) {
      ctx.DP.meta.h2h = all.filter((g) => g[0] <= last);
      // each later week's expected category points from this lock's rosters (tools/research/season_noise.py)
      ctx.DP.meta.h2h.forEach((g) => {
        if (g[0] < w.n) return;
        const pr = E.matchupProbs(E.baseline[g[1]][g[0] - 1], E.baseline[g[2]][g[0] - 1]), ex = (q) => q.reduce((x, y) => x + y.w + y.t / 2, 0);
        const a = H.weeks.find((x) => x.n === g[0]).games.find((x) => (x.a === g[1] && x.b === g[2]) || (x.a === g[2] && x.b === g[1])), sw = a.a !== g[1];
        const pt = (q) => q.W + q.T / 2;
        FW.push([w.n, g[0], g[1], r4(ex(pr)), pt(sw ? a.sb : a.sa)], [w.n, g[0], g[2], r4(ex(E.flipProbs(pr))), pt(sw ? a.sa : a.sb)]);
      });
      if (DRAWS) drawAhead(ctx, w.n, last);
      const o = { n: 6000 }; if (process.env.NOISE) o.noise = +process.env.NOISE;
      // the spread the sim gives a team's category points: NS single seasons
      const sq = {}, NS = +process.env.NSD || 300; for (let i = 0; i < NS; i++) E.simSeason({ n: 1, seed: 1000 + i, noise: o.noise }).forEach((r) => { const v = r.W + r.T / 2, q = sq[r.t] = sq[r.t] || [0, 0]; q[0] += v; q[1] += v * v; });
      E.simSeason(o).forEach((r) => SZ.push({ n: w.n, t: r.t, po: r.po, pts: r.W + r.T / 2, sd: Math.sqrt(Math.max(1e-6, sq[r.t][1] / NS - (sq[r.t][0] / NS) ** 2)), now: act && act.rec[r.t] ? act.rec[r.t].W + act.rec[r.t].T / 2 : 0 }));
      ctx.DP.meta.h2h = all;
    } else console.log('week ' + w.n + ': standings part-way through a week that night, season odds skipped');
  }
  w.games.forEach((g) => {
    const side = (t) => {
      const ros = E.rosters[t] || [];
      const opt = E.teamWeek(ros, wi, { injuries: true });
      const act = (wk.teams[t] && wk.teams[t].active) || [];
      const only = {}; act.forEach((id) => { only[id] = 1; });
      const pool = act.map((id) => E.byId[id]).filter(Boolean); missing += act.length - pool.length;
      const lock = E.teamWeek(pool, wi, { only: only, locked: true });
      const sgp = (agg, set) => agg.lu.F.concat(agg.lu.D).reduce((q, x) => q + E.games(x.p, wi, set).m, 0), tot = (wk.teams[t] || {}).tot || {};
      return { opt: Object.assign(cv(E, opt), { sgp: r4(sgp(opt, false)) }), act: Object.assign(cv(E, lock), { sgp: r4(sgp(lock, true)) }), nAct: pool.length,
        gp: [tot.SGP || 0, tot.GGP || 0, tot.GA || 0, tot.SA || 0], _: [opt, lock] };
    };
    const SA = side(g.a), SB = side(g.b);
    const pr = [0, 1].map((k) => E.matchupProbs(SA._[k], SB._[k]).map((x) => [r4(x.w), r4(x.t)]));   // category chances (a wins, tie)
    if (SCORE) {   // the engine's own weekly sim on the optimizer's lineups (what the site shows before the lock)
      const A = E.teamWeek(E.rosters[g.a] || [], wi, { injuries: true }), B = E.teamWeek(E.rosters[g.b] || [], wi, { injuries: true });
      const mc = E.simWeek(A, B, 4000, wi * 31 + 7), p = Math.min(0.995, Math.max(0.005, mc.win + mc.tie / 2));
      const y = g.sa.W > g.sb.W ? 1 : g.sa.W < g.sb.W ? 0 : 0.5;
      SC.ll -= y * Math.log(p) + (1 - y) * Math.log(1 - p); SC.br += (p - y) * (p - y); SC.n++;
      SC.exp += Math.max(p, 1 - p); SC.won += p >= 0.5 ? y : 1 - y; g._p = r4(p);
      const b = Math.min(4, Math.floor((Math.max(p, 1 - p) - 0.5) * 10)); SC.bins[b] = SC.bins[b] || [0, 0, 0]; SC.bins[b][0]++; SC.bins[b][1] += Math.max(p, 1 - p); SC.bins[b][2] += p >= 0.5 ? y : 1 - y;
      // the same sim on the lineups each team locked (what the site shows once lineups are set)
      const setOf = (t) => { const act = (wk.teams[t] && wk.teams[t].active) || [], only = {}; act.forEach((id) => { only[id] = 1; }); return E.teamWeek(act.map((id) => E.byId[id]).filter(Boolean), wi, { only: only, locked: true }); };
      const ms = E.simWeek(setOf(g.a), setOf(g.b), 4000, wi * 31 + 7), q = Math.min(0.995, Math.max(0.005, ms.win + ms.tie / 2));
      SC.llSet = (SC.llSet || 0) - (y * Math.log(q) + (1 - y) * Math.log(1 - q)); SC.brSet = (SC.brSet || 0) + (q - y) * (q - y); g._q = r4(q);
    }
    rows.push({ n: w.n, night: new Date(night.t).toISOString().slice(0, 16), a: g.a, b: g.b, A: { opt: SA.opt, act: SA.act, nAct: SA.nAct, gp: SA.gp }, B: { opt: SB.opt, act: SB.act, nAct: SB.nAct, gp: SB.gp }, pc: { opt: pr[0], act: pr[1] },
      va_: w.vec[g.a].map(r4), vb_: w.vec[g.b].map(r4), r: g.r, sa: g.sa, sb: g.sb, p: g._p, q: g._q });
  });
  console.log('week ' + w.n + ': night of ' + new Date(night.t).toISOString().slice(0, 16) + ', ' + w.games.length + ' matchups' + (missing ? ', ' + missing + ' locked players unknown that night' : ''));
});
fs.writeFileSync(out, JSON.stringify({ cats: now.DP.E.CATS.map((c) => ({ k: c.k, l: c.l, low: !!c.low, ratio: !!c.ratio, grp: c.grp })), minGP: now.DP.E.RULES.goalieMinGP, rows, season: SEASON ? SZ : undefined, ahead: SEASON ? FW : undefined }));
if (DRAWS) {
  const E = now.DP.E, got = {}; H.weeks.forEach((w) => { w.games.forEach((g) => { got[w.n] = got[w.n] || {}; got[w.n][g.a] = [g.b, g.sa.W + g.sa.T / 2]; got[w.n][g.b] = [g.a, g.sb.W + g.sb.T / 2]; }); });
  fs.writeFileSync(path.join(DRAWS, 'draws.json'), JSON.stringify({ teams: E.teams, spreads: SPREADS, nd: ND, last: H.weeks[H.weeks.length - 1].n, got: got, rev: RV,
    div: E.teams.map((t) => ((now.DP.league.fantrax || {}).divisions || {})[t] || ''), top: !!now.DP.meta.playoffs.divisionWinnersTopSeeds, spots: now.DP.meta.playoffs.teams, locks: [...new Set(RV.map((r) => r[1]))] }));
}
console.log(rows.length + ' matchups -> ' + out);
if (SCORE) {
  console.log('engine weekly sim, optimizer lineups: log loss ' + (SC.ll / SC.n).toFixed(4) + ', Brier ' + (SC.br / SC.n).toFixed(4) + ', favorites expected ' + SC.exp.toFixed(1) + ', won ' + SC.won + ' of ' + SC.n);
  console.log('engine weekly sim, locked lineups: log loss ' + (SC.llSet / SC.n).toFixed(4) + ', Brier ' + (SC.brSet / SC.n).toFixed(4));
  SC.bins.forEach((b, i) => { if (b) console.log('  favorite ' + (50 + i * 10) + '-' + (60 + i * 10) + '%: ' + b[0] + ' matchups, predicted ' + (b[1] / b[0] * 100).toFixed(0) + '%, won ' + (b[2] / b[0] * 100).toFixed(0) + '%'); });
}
if (SEASON) {
  // who holds a playoff spot now, seeded as the site does, and each night's chances for it
  const E = now.DP.E; E.simSeason({ n: 1 });   // (defines E.seedTeams)
  const act = E.actual(), codes = E.teams.slice().sort((a, b) => { const v = (t) => act.rec[t].W + act.rec[t].T / 2 + act.rec[t].W * 1e-6; return v(b) - v(a); });
  const inPO = {}; E.seedTeams(codes).slice(0, now.DP.meta.playoffs.teams).forEach((t) => { inPO[t] = 1; });
  console.log('season sim: chance of a playoff spot after week ' + H.weeks[H.weeks.length - 1].n + ' (' + act.done + ' weeks in the standings), ' + Object.keys(inPO).length + ' of ' + codes.length + ' teams');
  const base = Object.keys(inPO).length / codes.length;
  [...new Set(SZ.map((x) => x.n))].forEach((n) => {
    const x = SZ.filter((r) => r.n === n), b = (f) => x.reduce((q, r) => q + (f(r) - (inPO[r.t] || 0)) ** 2, 0) / x.length;
    const nowTop = {}; x.slice().sort((p, q) => q.now - p.now).slice(0, 8).forEach((r) => { nowTop[r.t] = 1; });
    const err = x.map((r) => act.rec[r.t].W + act.rec[r.t].T / 2 - r.pts), rm = Math.sqrt(err.reduce((q, e) => q + e * e, 0) / err.length), sd = Math.sqrt(x.reduce((q, r) => q + r.sd * r.sd, 0) / x.length);
    console.log('  from the week ' + n + ' lock: Brier ' + b((r) => r.po).toFixed(3) + ' (everyone at ' + (base * 100).toFixed(0) + '%: ' + b(() => base).toFixed(3) + (n > 1 ? ', whoever is in now: ' + b((r) => nowTop[r.t] || 0).toFixed(3) : '') + '); category points off by ' + rm.toFixed(1) + ' (RMSE), the sim expected ' + sd.toFixed(1));
  });
  const bins = [0, 0.1, 0.3, 0.5, 0.7, 0.9, 1.01];
  for (let i = 0; i + 1 < bins.length; i++) { const x = SZ.filter((r) => r.po >= bins[i] && r.po < bins[i + 1]); if (x.length) console.log('  said ' + (bins[i] * 100).toFixed(0) + '-' + Math.min(100, bins[i + 1] * 100).toFixed(0) + '%: ' + x.length + ' team-nights, average ' + (x.reduce((q, r) => q + r.po, 0) / x.length * 100).toFixed(0) + '%, in a spot ' + (x.reduce((q, r) => q + (inPO[r.t] || 0), 0) / x.length * 100).toFixed(0) + '%'); }
}
