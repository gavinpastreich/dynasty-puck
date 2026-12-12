/* Weekly matchup calibration data (research tool, not part of the nightly).
   For every finished fantasy week: the data as it stood on the last night before that week's lineup lock (git history
   of data/league.js), scored with today's engine, and each matchup's category model (means, variances, goalie games)
   for two lineups: the optimizer's (what the site shows before the lock) and the lineup each team actually locked
   (raw/<season>/weekly/week_NN.json). Next to it, what happened (today's data/league.js, E.history()).
     node tools/research/calib_weeks.js [out.json]      needs a full clone (git fetch --unshallow)
   Analysis: tools/research/calib_weeks.py.
     --inj            score every night with today's injury return curves (see below)
     --al file.json   {week n: {nhl id: long-run share}}: p.al on nights built before it (see below)
     --opp file.json  {week n: {NHL team: {W: factor, ...}}} opponent factors as of that lock, merged into the night's
                      DP.nhl.opp (tools/research/opp_wins.py --weeks; nights before 2026-12-12 have none of their own)
     --av file.json   {week n: {nhl id: availability as of that lock}} to score older nights with the availability rule
                      (docs/BUILD_NOTES.md "Availability backtest"); nights built before it have no p.av of their own.
     SHRINK='{"Cor":0.8,...}' SHRINKG='{"SV":0.6}'   (environment) the ROS_SHRINK pull on older nights (BUILD_NOTES
                      "Projection spread"). */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..', '..');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'league.json'), 'utf8'));
const WEEKLY = path.join(ROOT, ...(cfg.rawFolder || 'raw/2026-27').split('/'), 'weekly');
const ENGINE = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'engine.js'), 'utf8');
const git = (c) => execSync('git ' + c, { cwd: ROOT, maxBuffer: 3e8 }).toString();

function load(leagueSrc, prospectsSrc, pin, av, al, opp) {
  const ctx = vm.createContext({ console });
  ctx.window = ctx; ctx.self = ctx;
  vm.runInContext(leagueSrc, ctx); vm.runInContext(prospectsSrc, ctx); vm.runInContext(ENGINE, ctx);
  // --opp: opponent factors as of that lock ({team: {W: f, ...}}), merged into the night's own DP.nhl.opp (if any)
  if (opp) {
    const N = ctx.DP.nhl, O = (N.opp = N.opp || { t: {} }).t;
    Object.keys(opp).forEach((t) => { O[t] = Object.assign({}, O[t] || {}, opp[t]); });
  }
  if (av) ctx.DP.players.forEach((p) => { if (p.nhl && av[p.nhl] !== undefined) p.av = av[p.nhl]; });
  if (al) ctx.DP.players.forEach((p) => { if (p.nhl && al[p.nhl] !== undefined && p.al === undefined) p.al = al[p.nhl]; });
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
const SCORE = process.argv.includes('--score'), SC = { ll: 0, br: 0, n: 0, exp: 0, won: 0, bins: [] };
const out = process.argv.filter((a) => !a.startsWith('--'))[2] || path.join(ROOT, 'calib_weeks.json');
if (git('rev-parse --is-shallow-repository').trim() === 'true') { console.error('shallow clone: run git fetch --unshallow first'); process.exit(1); }
const now = load(fs.readFileSync(path.join(ROOT, 'data', 'league.js'), 'utf8'), fs.readFileSync(path.join(ROOT, 'data', 'prospects.js'), 'utf8'), false);
const H = now.DP.E.history();
if (injArg) { INJ = now.DP.league.ros && now.DP.league.ros.inj; if (!INJ) { console.error('--inj: data/league.js has no ros.inj'); process.exit(1); } }
const nights = [];
git('log --format=%H_%cI -- data/league.js').trim().split('\n').forEach((l) => { const [h, d] = l.split('_'); nights.push({ h, t: Date.parse(d) }); });
nights.sort((a, b) => a.t - b.t);
const rows = [];
H.weeks.forEach((w) => {
  const f = path.join(WEEKLY, 'week_' + String(w.n).padStart(2, '0') + '.json');
  if (!fs.existsSync(f)) return;
  const wk = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (!wk.final) return;
  const lock = now.DP.E.lockTime(w.n - 1).getTime();
  const night = nights.filter((x) => x.t < lock).pop();
  if (!night) { console.log('week ' + w.n + ': no data before the lock'); return; }
  const ctx = load(git('show ' + night.h + ':data/league.js'), git('show ' + night.h + ':data/prospects.js'), true, AVH && (AVH[w.n] || {}), ALH && (ALH[w.n] || {}), OPH && OPH[w.n]), E = ctx.DP.E, wi = w.n - 1;
  let missing = 0;
  w.games.forEach((g) => {
    const side = (t) => {
      const ros = E.rosters[t] || [];
      const opt = E.teamWeek(ros, wi, { injuries: true });
      const act = (wk.teams[t] && wk.teams[t].active) || [];
      const only = {}; act.forEach((id) => { only[id] = 1; });
      const pool = act.map((id) => E.byId[id]).filter(Boolean); missing += act.length - pool.length;
      const lock = E.teamWeek(pool, wi, { only: only });
      return { opt: cv(E, opt), act: cv(E, lock), nAct: pool.length };
    };
    if (SCORE) {   // the engine's own weekly sim on the optimizer's lineups (what the site shows before the lock)
      const A = E.teamWeek(E.rosters[g.a] || [], wi, { injuries: true }), B = E.teamWeek(E.rosters[g.b] || [], wi, { injuries: true });
      const mc = E.simWeek(A, B, 4000, wi * 31 + 7), p = Math.min(0.995, Math.max(0.005, mc.win + mc.tie / 2));
      const y = g.sa.W > g.sb.W ? 1 : g.sa.W < g.sb.W ? 0 : 0.5;
      SC.ll -= y * Math.log(p) + (1 - y) * Math.log(1 - p); SC.br += (p - y) * (p - y); SC.n++;
      SC.exp += Math.max(p, 1 - p); SC.won += p >= 0.5 ? y : 1 - y; g._p = r4(p);
      const b = Math.min(4, Math.floor((Math.max(p, 1 - p) - 0.5) * 10)); SC.bins[b] = SC.bins[b] || [0, 0, 0]; SC.bins[b][0]++; SC.bins[b][1] += Math.max(p, 1 - p); SC.bins[b][2] += p >= 0.5 ? y : 1 - y;
      // the same sim on the lineups each team locked (what the site shows once lineups are set)
      const setOf = (t) => { const act = (wk.teams[t] && wk.teams[t].active) || [], only = {}; act.forEach((id) => { only[id] = 1; }); return E.teamWeek(act.map((id) => E.byId[id]).filter(Boolean), wi, { only: only }); };
      const ms = E.simWeek(setOf(g.a), setOf(g.b), 4000, wi * 31 + 7), q = Math.min(0.995, Math.max(0.005, ms.win + ms.tie / 2));
      SC.llSet = (SC.llSet || 0) - (y * Math.log(q) + (1 - y) * Math.log(1 - q)); SC.brSet = (SC.brSet || 0) + (q - y) * (q - y); g._q = r4(q);
    }
    rows.push({ n: w.n, night: new Date(night.t).toISOString().slice(0, 16), a: g.a, b: g.b, A: side(g.a), B: side(g.b),
      va_: w.vec[g.a].map(r4), vb_: w.vec[g.b].map(r4), r: g.r, sa: g.sa, sb: g.sb, p: g._p, q: g._q });
  });
  console.log('week ' + w.n + ': night of ' + new Date(night.t).toISOString().slice(0, 16) + ', ' + w.games.length + ' matchups' + (missing ? ', ' + missing + ' locked players unknown that night' : ''));
});
fs.writeFileSync(out, JSON.stringify({ cats: now.DP.E.CATS.map((c) => ({ k: c.k, l: c.l, low: !!c.low, ratio: !!c.ratio, grp: c.grp })), minGP: now.DP.E.RULES.goalieMinGP, rows }));
console.log(rows.length + ' matchups -> ' + out);
if (SCORE) {
  console.log('engine weekly sim, optimizer lineups: log loss ' + (SC.ll / SC.n).toFixed(4) + ', Brier ' + (SC.br / SC.n).toFixed(4) + ', favorites expected ' + SC.exp.toFixed(1) + ', won ' + SC.won + ' of ' + SC.n);
  console.log('engine weekly sim, locked lineups: log loss ' + (SC.llSet / SC.n).toFixed(4) + ', Brier ' + (SC.brSet / SC.n).toFixed(4));
  SC.bins.forEach((b, i) => { if (b) console.log('  favorite ' + (50 + i * 10) + '-' + (60 + i * 10) + '%: ' + b[0] + ' matchups, predicted ' + (b[1] / b[0] * 100).toFixed(0) + '%, won ' + (b[2] / b[0] * 100).toFixed(0) + '%'); });
}
