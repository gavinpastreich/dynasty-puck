/* Injured players managers locked in (research tool, not part of the nightly). For every finished week: each player in
   a lineup a team locked who was on the injury list the night before the lock, his games as the weekly model has them
   with no curves ("rule": his share of every game) and with today's return curves before the lock and in a set lineup,
   next to the NHL games he played (raw/<season>/gamelog). docs/BUILD_NOTES.md "Injuries week by week".
     node tools/research/injlocked.js [out.json]      needs a full clone (the git history of data/league.js) */
const fs = require('fs'), path = require('path'), vm = require('vm'), { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..', '..');
const ENGINE = fs.readFileSync(path.join(ROOT, 'assets/js/engine.js'), 'utf8');
const git = (c) => execSync('git ' + c, { cwd: ROOT, maxBuffer: 3e8 }).toString();
function load(src, psrc, pin, INJ) { const ctx = vm.createContext({ console }); ctx.window = ctx; ctx.self = ctx; vm.runInContext(src, ctx); vm.runInContext(psrc, ctx); vm.runInContext(ENGINE, ctx); if (pin) ctx.DP.nowOverride = ctx.DP.meta.built + ':00Z'; if (INJ) { ctx.DP.league.ros = ctx.DP.league.ros || {}; ctx.DP.league.ros.inj = INJ; } ctx.DP.E.init(); return ctx; }
const now = load(fs.readFileSync(path.join(ROOT, 'data/league.js'), 'utf8'), fs.readFileSync(path.join(ROOT, 'data/prospects.js'), 'utf8'), false);
const INJ = now.DP.league.ros.inj, H = now.DP.E.history();
const nights = git('log --format=%H_%cI -- data/league.js').trim().split('\n').map((l) => { const [h, d] = l.split('_'); return { h, t: Date.parse(d) }; }).sort((a, b) => a.t - b.t);
const GL = path.join(ROOT, 'raw/2026-27/gamelog');
const rows = [];
H.weeks.forEach((w) => {
  const f = path.join(ROOT, 'raw/2026-27/weekly/week_' + String(w.n).padStart(2, '0') + '.json'); if (!fs.existsSync(f)) return;
  const wk = JSON.parse(fs.readFileSync(f, 'utf8')); if (!wk.final) return;
  const lock = now.DP.E.lockTime(w.n - 1).getTime(), night = nights.filter((x) => x.t < lock).pop(); if (!night) return;
  const src = git('show ' + night.h + ':data/league.js'), ps = git('show ' + night.h + ':data/prospects.js');
  const c0 = load(src, ps, true, null), c1 = load(src, ps, true, INJ), E0 = c0.DP.E, E1 = c1.DP.E, wi = w.n - 1;
  const W = E1.weeks[wi], days = []; for (let d = W.d0; d < W.d0 + W.days; d++) days.push(E1.dateOfDay(d).toISOString().slice(0, 10));
  const gp = {}; days.forEach((d) => { const fp = path.join(GL, d + '.json'); if (!fs.existsSync(fp)) return; const j = JSON.parse(fs.readFileSync(fp, 'utf8')); Object.keys(j.s || {}).forEach((id) => { gp[id] = (gp[id] || 0) + 1; }); Object.keys(j.g || {}).forEach((id) => { if (j.g[id][3]) gp[id] = (gp[id] || 0) + 1; }); });
  Object.keys(wk.teams).forEach((t) => (wk.teams[t].active || []).forEach((id) => {
    const p1 = E1.byId[id], p0 = E0.byId[id]; if (!p1 || !p1.nhl || !E1.injGroup(p1)) return;
    const g0 = E0.games(p0, wi), g1 = E1.games(p1, wi), gs = E1.games(p1, wi, true);
    rows.push({ n: w.n, name: p1.n, grp: E1.injGroup(p1), G: !!p1.G, N: g1.N, rule: g0.m, curve: g1.m, set: gs.m, act: gp[p1.nhl] || 0, out: E0.injuredOut(p0, wi) });
  }));
});
const agg = {}, K = ['rule', 'curve', 'set'];
rows.forEach((r) => { [r.grp, 'ALL'].forEach((k) => { const a = agg[k] = agg[k] || { n: 0, act: 0 }; a.n++; a.act += r.act; K.forEach((x) => { a[x] = (a[x] || 0) + r[x]; a['se' + x] = (a['se' + x] || 0) + (r[x] - r.act) ** 2; }); }); });
console.log('locked players on the injury list: mean games (squared error) — rule = share of every game, curve = before the lock, set = in a set lineup');
Object.keys(agg).forEach((k) => { const a = agg[k]; console.log(k.padEnd(20), ('n ' + a.n).padEnd(6), K.map((x) => x + ' ' + (a[x] / a.n).toFixed(2) + ' (' + (a['se' + x] / a.n).toFixed(2) + ')').join('  '), ' actual ' + (a.act / a.n).toFixed(2)); });
const out = process.argv[2]; if (out) fs.writeFileSync(out, JSON.stringify(rows));
