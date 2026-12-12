// Career odds by age: does the chance of an NHL career (200+ games) depend on age once NHL games and scoring are known?
// Every 2005-2016 skater pick (tools/research/nhle_backtest.json.gz, from nhle_backtest.py) as the prospect model saw
// him after each of his first six seasons after the draft, while still under 200 NHL games: the model's odds against
// whether he got to 200, by NHL games so far, by age and by decile. --fit refits E.CAREER's skater terms (base, lift,
// ramp, tau and their age slopes past age0) by maximum likelihood, on all draft years and on even / odd years tested on
// the other half. Result (2026-12-12): log-likelihood 4952 (no age) -> 4670, held-out 4674; in the engine since.
//   node tools/research/career_age.js [--fit]
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib');
const ROOT = path.join(__dirname, '..', '..');
global.window = global; global.self = global;
for (const f of ['data/league.js', 'data/prospects.js', 'assets/js/engine.js']) vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });
const E = DP.E; E.init();
const picks = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'nhle_backtest.json.gz'))).toString());
const S0 = DP.meta.seasonId, C0 = Object.assign({}, E.CAREER);

const rows = [];
picks.forEach((q) => {
  if (!q.dob || (q.slot !== 'F' && q.slot !== 'D')) return;
  for (let k = 1; k <= 6; k++) {
    const yr = q.year + k - 1, S = yr * 10000 + yr + 1;
    const car = q.car.filter((s) => s[0] <= S), nhl = car.filter((s) => s[1] === 'NHL');
    const cgp = nhl.reduce((a, s) => a + s[3], 0);
    if (cgp >= 200) break;
    DP.meta.seasonId = S;
    const age = E.ageOn(q.dob, (yr + 1) + '-01-01');
    const p = { slot: q.slot, dr: [q.year, 0, q.ov], car, dob: q.dob, age, cgp, h: nhl.map((s) => [s[0], s[3], s[4], s[5]]), projGP: 0, n: q.name };
    const pr = E.prospect(p);
    rows.push({ yr: q.year, ov: q.ov, k, age: pr.ageJ, cgp, pEv: pr.pEv, y: q.cgp >= 200 ? 1 : 0 });
  }
});
DP.meta.seasonId = S0;
const odds = (r, C) => { E.CAREER = C; const v = E.careerOdds(r.ov, r.cgp, false, r.pEv, r.age); E.CAREER = C0; return v; };
const ll = (rs, C) => rs.reduce((a, r) => { const p = Math.min(1 - 1e-6, Math.max(1e-6, odds(r, C))); return a - (r.y * Math.log(p) + (1 - r.y) * Math.log(1 - p)); }, 0);
const OLD = Object.assign({}, C0, { lift: 0.3, ramp: 10, tauS: 110, ageBase: 0, ageLift: 0, ageTau: 0 });
console.log(`${rows.length} looks at ${new Set(rows.map((r) => r.yr + '-' + r.ov)).size} skaters. -log-likelihood: no age (old) ${ll(rows, OLD).toFixed(1)}, engine ${ll(rows, C0).toFixed(1)}`);
const table = (title, key, keys) => {
  console.log('\n' + title + '                n   old    now   actual');
  const g = {}; rows.forEach((r) => { const k = key(r); if (k !== null) (g[k] = g[k] || []).push(r); });
  keys.forEach((k) => { const rs = g[k] || []; if (!rs.length) return; const m = (f) => rs.reduce((a, r) => a + f(r), 0) / rs.length; console.log(`  ${String(k).padEnd(28)} ${String(rs.length).padStart(5)} ${m((r) => odds(r, OLD)).toFixed(3)} ${m((r) => odds(r, C0)).toFixed(3)} ${m((r) => r.y).toFixed(3)}`); });
};
const band = (g) => g === 0 ? '0' : g < 20 ? '1-19' : g < 60 ? '20-59' : g < 120 ? '60-119' : '120-199';
const ab = (a) => a < 20 ? '<20' : a < 21 ? '20' : a < 22 ? '21' : a < 23 ? '22' : a < 24 ? '23' : '24+';
table('NHL games so far', (r) => band(r.cgp), ['0', '1-19', '20-59', '60-119', '120-199']);
table('Age, with NHL games', (r) => r.cgp > 0 ? ab(r.age) : null, ['<20', '20', '21', '22', '23', '24+']);
table('Age, without', (r) => r.cgp === 0 ? ab(r.age) : null, ['<20', '20', '21', '22', '23', '24+']);

if (process.argv.includes('--fit')) {
  const keys = ['lift', 'ramp', 'tauS', 'ageLift', 'ageTau', 'ageBase'];
  const mk = (x) => Object.assign({}, C0, { lift: Math.max(0, Math.min(1, x[0])), ramp: Math.max(1, x[1]), tauS: Math.max(10, x[2]), ageLift: Math.max(0, x[3]), ageTau: Math.max(0, x[4]), ageBase: Math.max(0, x[5]) });
  const nm = (f, x0, steps) => { // Nelder-Mead
    const n = x0.length; let s = [x0.slice()]; for (let i = 0; i < n; i++) { const x = x0.slice(); x[i] = x[i] * 1.2 + (x[i] === 0 ? 0.1 : 0); s.push(x); }
    let v = s.map(f);
    for (let it = 0; it < steps; it++) {
      const idx = v.map((_, i) => i).sort((a, b) => v[a] - v[b]); s = idx.map((i) => s[i]); v = idx.map((i) => v[i]);
      const c = Array(n).fill(0); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) c[j] += s[i][j] / n;
      const xr = c.map((ci, j) => 2 * ci - s[n][j]), fr = f(xr);
      if (fr < v[0]) { const xe = c.map((ci, j) => 3 * ci - 2 * s[n][j]), fe = f(xe); if (fe < fr) { s[n] = xe; v[n] = fe; } else { s[n] = xr; v[n] = fr; } }
      else if (fr < v[n - 1]) { s[n] = xr; v[n] = fr; }
      else { const xc = c.map((ci, j) => (ci + s[n][j]) / 2), fc = f(xc); if (fc < v[n]) { s[n] = xc; v[n] = fc; } else for (let i = 1; i <= n; i++) { s[i] = s[i].map((x, j) => (s[0][j] + x) / 2); v[i] = f(s[i]); } }
    }
    const i0 = v.indexOf(Math.min(...v)); return { x: s[i0], v: v[i0] };
  };
  const x0 = [0.3, 10, 110, 0.2, 0.2, 0.2], fit = (rs) => nm((x) => ll(rs, mk(x)), x0, 600);
  const all = fit(rows), ev = rows.filter((r) => r.yr % 2 === 0), od = rows.filter((r) => r.yr % 2 === 1);
  const fe = fit(ev), fo = fit(od);
  console.log('\nfit (all drafts):', keys.map((k, i) => k + ' ' + all.x[i].toFixed(3)).join(', '), '-LL', all.v.toFixed(1));
  console.log('held out (even -> odd + odd -> even): -LL', (ll(od, mk(fe.x)) + ll(ev, mk(fo.x))).toFixed(1));
}
