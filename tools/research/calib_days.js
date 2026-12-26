/* Mid-week matchup odds, backtested (research tool, not part of the nightly).
   For every finished week: the data as it stood on the last night before that week's lineup lock (git history of
   data/league.js), the lineups each team locked (raw/<season>/weekly/week_NN.json) and the real day-by-day totals
   (data/weeks/dNN.js). At the start and after each day of the week, E.liveOdds (the Live page's odds: totals so far plus
   a simulation of the rest of the week from the locked lineup) is scored against the final result.
     node tools/research/calib_days.js [--n 2000] [--json out.json]     needs the season's history of data/league.js (a full clone)
   Environment (what-ifs; the engine itself is unchanged): REST_SD=1.2 scales the rest-of-week standard deviations;
   REST_V='{"Blk":0.5,"GA":0.4}' scales the variance of single rest-of-week totals (keys of E.restWeek().v). */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..', '..');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'league.json'), 'utf8'));
const WEEKLY = path.join(ROOT, ...(cfg.rawFolder || 'raw/2026-27').split('/'), 'weekly');
const ENGINE = fs.readFileSync(process.env.ENGINE || path.join(ROOT, 'assets', 'js', 'engine.js'), 'utf8');   // ENGINE=<file>: another copy, for before / after
const git = (c) => execSync('git ' + c, { cwd: ROOT, maxBuffer: 3e8 }).toString();
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const NSIM = +arg('--n', 2000), JOUT = arg('--json', null), RS = +(process.env.REST_SD || 1), RV = JSON.parse(process.env.REST_V || '{}');

function load(leagueSrc, prospectsSrc, pin) {
  const ctx = vm.createContext({ console });
  ctx.window = ctx; ctx.self = ctx;
  vm.runInContext(leagueSrc, ctx); vm.runInContext(prospectsSrc, ctx); vm.runInContext(ENGINE, ctx);
  if (pin) ctx.DP.nowOverride = ctx.DP.meta.built + ':00Z';
  ctx.DP.E.init();
  if (process.env.LIVE_GS === '0') ctx.DP.E.LIVE_GS = false;
  if (RS !== 1 || Object.keys(RV).length) {   // what-if: scale the rest-of-week spread (all, or REST_V per total)
    const E = ctx.DP.E, rw = E.restWeek;
    E.restWeek = function () { const r = rw.apply(E, arguments); const v = {}; Object.keys(r.v).forEach((k) => { v[k] = r.v[k] * RS * RS * (RV[k] === undefined ? 1 : RV[k]); }); r.v = v; return r; };
  }
  return ctx;
}
const now = load(fs.readFileSync(path.join(ROOT, 'data', 'league.js'), 'utf8'), fs.readFileSync(path.join(ROOT, 'data', 'prospects.js'), 'utf8'), false);
const H = now.DP.E.history();
const nights = [];
git('log --format=%H_%cI -- data/league.js').trim().split('\n').forEach((l) => { const [h, d] = l.split('_'); nights.push({ h, t: Date.parse(d) }); });
nights.sort((a, b) => a.t - b.t);
if (!nights.length || nights[0].t > now.DP.E.lockTime(0).getTime()) { console.error('the history of data/league.js starts after week 1: run git fetch --unshallow first'); process.exit(1); }
const rows = [];
H.weeks.forEach((w) => {
  const f = path.join(WEEKLY, 'week_' + String(w.n).padStart(2, '0') + '.json'), df = path.join(ROOT, 'data', 'weeks', 'd' + String(w.n).padStart(2, '0') + '.js');
  if (!fs.existsSync(f) || !fs.existsSync(df)) return;
  const wk = JSON.parse(fs.readFileSync(f, 'utf8'));
  const dctx = vm.createContext({}); dctx.window = dctx; vm.runInContext(fs.readFileSync(df, 'utf8'), dctx);
  const D = dctx.DP.weekDays[w.n], byD = {}; D.days.forEach((x) => { byD[x.d] = x.teams; });
  const lock = now.DP.E.lockTime(w.n - 1).getTime();
  const night = nights.filter((x) => x.t < lock).pop();
  if (!night) return;
  const ctx = load(git('show ' + night.h + ':data/league.js'), git('show ' + night.h + ':data/prospects.js'), true), E = ctx.DP.E, wi = w.n - 1;
  const W = E.weeks[wi], dates = [];
  for (let i = 0; i < W.days; i++) dates.push(new Date(Date.parse(W.start + 'T12:00:00Z') + i * 864e5).toISOString().slice(0, 10));
  w.games.forEach((g) => {
    const act = (t) => (wk.teams[t] && wk.teams[t].active) || [];
    const ca = {}, cb = {}, add = (c, x) => { Object.keys(x || {}).forEach((k) => { c[k] = (c[k] || 0) + x[k]; }); };
    const y = g.sa.W > g.sb.W ? 1 : g.sa.W < g.sb.W ? 0 : 0.5;
    const pts = [];
    const at = (k, to) => {
      const sc = { week: w.n, to: to, final: false, live: null, hist: true, teams: {} };
      sc.teams[g.a] = { tot: Object.assign({}, ca), active: act(g.a) }; sc.teams[g.b] = { tot: Object.assign({}, cb), active: act(g.b) };
      const o = E.liveOdds(g.a, g.b, sc, NSIM);
      pts.push({ k: k, p: o.win + o.tie / 2, win: o.win, tie: o.tie, c: o.cats.map((x) => [Math.round(x.pw * 1e3) / 1e3, Math.round(x.pt * 1e3) / 1e3]) });
    };
    at(0, null);
    dates.slice(0, -1).forEach((d, i) => { add(ca, (byD[d] || {})[g.a]); add(cb, (byD[d] || {})[g.b]); at(i + 1, d); });
    rows.push({ n: w.n, a: g.a, b: g.b, y: y, r: g.r, days: W.days, pts: pts });
  });
  process.stderr.write('week ' + w.n + ' (' + W.days + ' days) ');
});
process.stderr.write('\n');
if (JOUT) fs.writeFileSync(JOUT, JSON.stringify(rows));
// score by day, and by share of the week gone (start, ~1/4, ~1/2, ~3/4, last day to play)
const clip = (p) => Math.min(0.995, Math.max(0.005, p));
const score = (sel, lab) => {
  let ll = 0, br = 0, n = 0, exp = 0, won = 0; const bins = [];
  rows.forEach((r) => r.pts.forEach((q) => {
    if (!sel(r, q)) return;
    const p = clip(q.p), yv = r.y; ll -= yv * Math.log(p) + (1 - yv) * Math.log(1 - p); br += (p - yv) * (p - yv); n++;
    exp += Math.max(p, 1 - p); won += p >= 0.5 ? yv : 1 - yv;
    const b = Math.min(4, Math.floor((Math.max(p, 1 - p) - 0.5) * 10)); bins[b] = bins[b] || [0, 0, 0]; bins[b][0]++; bins[b][1] += Math.max(p, 1 - p); bins[b][2] += p >= 0.5 ? yv : 1 - yv;
  }));
  if (!n) return;
  console.log(lab.padEnd(26) + ' n ' + String(n).padStart(4) + '  log loss ' + (ll / n).toFixed(4) + '  Brier ' + (br / n).toFixed(4) + '  favorites expected ' + (exp / n * 100).toFixed(1) + '%, won ' + (won / n * 100).toFixed(1) + '%');
  return bins;
};
console.log('mid-week odds (E.liveOdds, locked lineups, data as of each lock), REST_SD ' + RS + ', ' + rows.length + ' matchups');
score((r, q) => q.k === 0, 'start of week');
[[0.01, 0.3, 'first ~quarter'], [0.3, 0.55, 'about halfway'], [0.55, 0.8, 'about three quarters'], [0.8, 1, 'last days']].forEach(([lo, hi, lab]) => score((r, q) => q.k > 0 && q.k / r.days > lo && q.k / r.days <= hi, lab));
const all = score((r, q) => q.k > 0, 'all mid-week points');
if (all) all.forEach((b, i) => { if (b) console.log('  favorite ' + (50 + i * 10) + '-' + (60 + i * 10) + '%: ' + b[0] + ' points, predicted ' + (b[1] / b[0] * 100).toFixed(1) + '%, won ' + (b[2] / b[0] * 100).toFixed(1) + '%'); });
// calibration slopes (y ~ logistic(b * logit p); 1 = right, above 1 = too unsure), with a 90% range from resampling
// whole matchups (points within a matchup are not independent): the matchup odds by phase, then each category mid-week
const fitB = (pts) => {
  let b = 1;
  for (let it = 0; it < 60; it++) {
    let g = 0, h = 0;
    pts.forEach(([p, yv]) => { const x = Math.log(clip(p) / (1 - clip(p))), q = 1 / (1 + Math.exp(-b * x)); g += (yv - q) * x; h += q * (1 - q) * x * x; });
    if (!h) break; b += g / h;
  }
  return b;
};
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const boots = []; for (let i = 0; i < 300; i++) boots.push(rows.map(() => rows[Math.floor(rnd() * rows.length)]));
const slope = (lab, get) => {
  const b = fitB(get(rows)), bs = boots.map((rs) => fitB(get(rs))).sort((x, y) => x - y);
  console.log('  ' + lab.padEnd(22) + ' slope ' + b.toFixed(2) + '  (90% ' + bs[15].toFixed(2) + '-' + bs[284].toFixed(2) + ')');
};
console.log('calibration slopes (300 matchup resamples)');
[['start of week', (r, q) => q.k === 0], ['mid-week', (r, q) => q.k > 0], ['first half', (r, q) => q.k > 0 && q.k <= r.days / 2], ['second half', (r, q) => q.k > r.days / 2]]
  .forEach(([lab, sel]) => slope('matchup, ' + lab, (rs) => { const o = []; rs.forEach((r) => r.pts.forEach((q) => { if (sel(r, q)) o.push([q.p, r.y]); })); return o; }));
now.DP.E.CATS.forEach((cat, c) => slope(cat.l + ' mid-week', (rs) => {
  const o = [];
  rs.forEach((r) => { const res = r.r && r.r[c]; if (res === -2 || res === undefined || res === null) return; const yv = res === 1 ? 1 : res === -1 ? 0 : 0.5; r.pts.forEach((q) => { if (q.k > 0) o.push([q.c[c][0] + q.c[c][1] / 2, yv]); }); });
  return o;
}));
