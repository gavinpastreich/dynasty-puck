// Corsi projection: season weights and prior strength, backtested (the Cor half of tools/research/tk_proj.py).
//
// Only the four nightly seasons (2022-23 to 2025-26) have shot attempts, and they are in data/league.js (p.h rows:
// [season, gp, g, a, pim, sog, stp, hit, blk, tk, sat5v5, ppMin, shMin, team]) with Fantrax's real 2025-26 Cor in
// p.s25[10]. As in build_data.py project_tk_cor(): Fantrax Cor ~ a*SAT5v5 + b*PPmin + c*SHmin + d*GP, fitted on
// 2025-26, gives every season's Cor; the role prior is an OLS of Cor/GP on the other per-game categories (fitted on
// the season before the target, applied to the player's per-game line over the lag seasons); the blend is
// (sum w*Cor + K*prior) / (sum w*GP + K). Targets: 2025-26 (Fantrax's real Cor; lags 2024-25, 2023-24, 2022-23) and
// 2024-25 (estimated Cor; two lags). Skaters with 20+ GP in the target season and NHL games in a lag season,
// weighted by GP. Only players in today's data (the league universe), so it leans to players still around.
//
//   node tools/research/cor_proj.js
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
require(path.join(ROOT, 'tools', 'test', 'load.js'))(['data/league.js']);
const P = DP.players.filter((p) => p.pos !== 'G' && p.h && p.h.length);

function ols(X, y) {   // normal equations, small k
  const k = X[0].length, A = Array.from({ length: k }, () => new Array(k + 1).fill(0));
  X.forEach((x, n) => { for (let i = 0; i < k; i++) { for (let j = 0; j < k; j++) A[i][j] += x[i] * x[j]; A[i][k] += x[i] * y[n]; } });
  for (let i = 0; i < k; i++) {
    let m = i; for (let r = i + 1; r < k; r++) if (Math.abs(A[r][i]) > Math.abs(A[m][i])) m = r;
    [A[i], A[m]] = [A[m], A[i]];
    for (let r = 0; r < k; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c <= k; c++) A[r][c] -= f * A[i][c]; }
  }
  return A.map((row, i) => row[k] / row[i]);
}
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const row = (p, s) => p.h.find((r) => r[0] === s);

// 1. Cor translation on 2025-26
const fit = P.filter((p) => { const r = row(p, 20252026); return r && r[1] >= 10 && p.s25 && p.s25[0] >= 10 && Math.abs(r[1] - p.s25[0]) <= 2; });
const bc = ols(fit.map((p) => { const r = row(p, 20252026); return [r[10], r[11], r[12], r[1]]; }), fit.map((p) => p.s25[10]));
console.log('Cor translation (n=' + fit.length + '): ' + bc.map((v) => v.toFixed(3)).join(', '));
const cor = (p, r) => (r[0] === 20252026 && p.s25 && Math.abs(p.s25[0] - r[1]) <= 2 ? p.s25[10] : dot([r[10], r[11], r[12], r[1]], bc));
const isD = (p) => p.pos === 'D' || /^D/.test(p.pos || '');
const feat = (r) => [1, r[2] / r[1], r[3] / r[1], r[4] / r[1], r[7] / r[1], r[8] / r[1], r[5] / r[1], r[6] / r[1]];

// 2. role prior per target, fitted on the season before
const prior = {};
[20242025, 20252026].forEach((s) => {
  const p1 = s - 10001;
  ['F', 'D'].forEach((g) => {
    const rows = P.filter((p) => (isD(p) ? 'D' : 'F') === g).map((p) => [p, row(p, p1)]).filter((x) => x[1] && x[1][1] >= 20);
    prior[s + g] = ols(rows.map((x) => feat(x[1])), rows.map((x) => cor(x[0], x[1]) / x[1][1]));
  });
});

// 3. cases
const cases = [];
[20242025, 20252026].forEach((s) => {
  P.forEach((p) => {
    const t = row(p, s); if (!t || t[1] < 20) return;
    const lags = [1, 2, 3].map((k) => row(p, s - 10001 * k)).map((r) => (r && r[0] >= 20222023 && r[1] > 0 ? r : null));
    if (!lags.some(Boolean)) return;
    const ls = lags.filter(Boolean), gp = ls.reduce((a, r) => a + r[1], 0);
    const line = [1, 2, 3, 4, 7, 8, 5, 6].map((i) => (i === 1 ? 1 : ls.reduce((a, r) => a + r[i], 0) / gp));
    line[0] = 1;
    const pr = dot([1, line[1], line[2], line[3], line[4], line[5], line[6], line[7]], prior[s + (isD(p) ? 'D' : 'F')]);
    cases.push({ s, gp: t[1], y: cor(p, t) / t[1], lag: lags.map((r) => (r ? [r[1], cor(p, r)] : [0, 0])), pr });
  });
});
console.log('cases: ' + cases.length + ' (' + [20242025, 20252026].map((s) => s + ': ' + cases.filter((c) => c.s === s).length).join(', ') + ')');

function score(w, K, only) {
  let se = 0, ws = 0;
  cases.forEach((c) => {
    if (only && c.s !== only) return;
    const num = c.lag.reduce((a, l, i) => a + w[i] * l[1], 0), den = c.lag.reduce((a, l, i) => a + w[i] * l[0], 0);
    const pred = (num + K * c.pr) / (den + K);
    se += c.gp * (pred - c.y) ** 2; ws += c.gp;
  });
  return Math.sqrt(se / ws);
}
const cur = score([1, 0.8, 0.6], 40);
let best = null;
[0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].forEach((w2) => [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8].forEach((w3) => {
  if (w3 > w2) return;
  [5, 10, 20, 30, 40, 60, 80, 120, 160].forEach((K) => { const r = score([1, w2, w3], K); if (!best || r < best[0]) best = [r, w2, w3, K]; });
}));
console.log('RMSE per game: current (1/0.8/0.6, K 40) ' + cur.toFixed(3) + '; best 1/' + best[1] + '/' + best[2] + ', K ' + best[3] + ': ' + best[0].toFixed(3) +
  ' (' + (100 * (1 - best[0] / cur)).toFixed(1) + '% lower)');
[10, 20, 40, 60, 80, 120].forEach((K) => console.log('  K ' + K + ': current weights ' + score([1, 0.8, 0.6], K).toFixed(3) + ', best weights ' + score([1, best[1], best[2]], K).toFixed(3)));
[20242025, 20252026].forEach((s) => console.log('  ' + s + ': current ' + score([1, 0.8, 0.6], 40, s).toFixed(3) + ', best ' + score([1, best[1], best[2]], best[3], s).toFixed(3) +
  ', prior alone ' + Math.sqrt(cases.filter((c) => c.s === s).reduce((a, c) => a + c.gp * (c.pr - c.y) ** 2, 0) / cases.filter((c) => c.s === s).reduce((a, c) => a + c.gp, 0)).toFixed(3)));
