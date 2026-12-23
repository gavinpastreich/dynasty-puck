/* Does the lens fitted to the league's own trades (E.fitLeagueLens: how much cap space, future years, picks and this season
   count) say anything about a trade it hasn't seen? The error of a lens on a trade is how far apart its two sides are,
   as a share of everything in the deal, squared (0 = even, 0.5 = one side got everything).
     node tools/research/lens_check.js [--asof] [--wide] [--json file]
       --asof   also this season's trades with the data of the night before each (needs the git history)
       --wide   this season up to x4 and later years up to x1, past the edges of the site's grid
       --json   the leave-one-out error of every trade, to compare two runs trade by trade
   1. leave one trade out: fit on the others, score the one left out, against the model lens and the fit on all trades
   2. forward: fit on every trade before a date, score the ones after it
   3. how sure each setting is: refit on 2,000 resamples of the trades
   Ranges: 90%, trades resampled. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..', '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const git = (c) => execSync('git ' + c, { cwd: ROOT, maxBuffer: 4e8 }).toString();
const WIDE = process.argv.includes('--wide'), ENGINE = WIDE ? read('assets/js/engine.js').replace('NOWS = [0.5, 1, 1.5, 2]', 'NOWS = [0.5, 1, 1.5, 2, 3, 4]').replace('0.9, 0.95], PICKS', '0.9, 0.95, 1], PICKS') : read('assets/js/engine.js');
const load = (lg, pr) => { const c = vm.createContext({ console }); c.window = c; c.self = c; vm.runInContext(lg, c); vm.runInContext(pr, c); vm.runInContext(ENGINE, c); c.DP.E.init(); return c.DP; };
const DP = load(read('data/league.js'), read('data/prospects.js')), F = DP.E.fitLeagueLens(true);
const T = F.trades, G = F.grid, n = T.length, name = (L) => `cap ${L.lam}, future years x${L.disc}, picks x${L.pick}, this season x${L.now}`;
const model = G.findIndex((g) => g.L.lam === 0.5 && g.L.disc === 0.85 && g.L.pick === 1 && g.L.now === 1);
const fit = (ix) => { let b = -1, e = Infinity; for (let g = 0; g < G.length; g++) { let s = 0; for (const i of ix) s += G[g].by[i]; if (s < e) { e = s; b = g; } } return b; };
let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const range = (d) => { const b = []; for (let k = 0; k < 4000; k++) { let s = 0; for (let i = 0; i < d.length; i++) s += d[Math.floor(rnd() * d.length)]; b.push(s / d.length); } b.sort((x, y) => x - y); return `${b[200].toFixed(3)} to ${b[3800].toFixed(3)}`; };
const show = (lab, a, b) => { const d = a.map((x, i) => x - b[i]); console.log(`  ${lab}: ${mean(a).toFixed(3)} per trade, the model lens ${mean(b).toFixed(3)}, difference ${mean(d).toFixed(3)} (${range(d)}), closer to even on ${d.filter((x) => x < -1e-9).length} of ${d.length}`); };
const all = T.map((_, i) => i), best = fit(all);
console.log(`${n} trades, ${T.map((t) => t.date).sort()[0]} to ${T.map((t) => t.date).sort().pop()}; the fit: ${name(G[best].L)}`);
show('same trades it was fitted on', G[best].by, G[model].by);
const loo = all.map((i) => fit(all.filter((j) => j !== i)));
show('leave one out', loo.map((g, i) => G[g].by[i]), G[model].by);
const JI = process.argv.indexOf('--json'); if (JI > 0) fs.writeFileSync(process.argv[JI + 1], JSON.stringify(loo.map((g, i) => G[g].by[i])));
const uni = {}; loo.forEach((g) => { const k = name(G[g].L); uni[k] = (uni[k] || 0) + 1; }); console.log('    lenses picked: ' + Object.keys(uni).map((k) => `${k} (${uni[k]})`).join(' | '));
[['2026-06-01', 'last season\'s trades -> this summer and season'], ['2026-09-01', 'before this season -> this season']].forEach(([d, lab]) => {
  const tr = all.filter((i) => T[i].date < d), te = all.filter((i) => T[i].date >= d); if (tr.length < 5 || !te.length) return;
  const g = fit(tr); show(`${lab} (${tr.length} -> ${te.length}; ${name(G[g].L)})`, te.map((i) => G[g].by[i]), te.map((i) => G[model].by[i]));
});
const cnt = { lam: {}, disc: {}, pick: {}, now: {} };
for (let k = 0; k < 2000; k++) { const L = G[fit(all.map(() => Math.floor(rnd() * n)))].L; Object.keys(cnt).forEach((x) => { cnt[x][L[x]] = (cnt[x][L[x]] || 0) + 1; }); }
console.log('  refitted on resampled trades, share of the time each setting wins:');
Object.keys(cnt).forEach((x) => console.log('    ' + { lam: 'cap space', disc: 'each later year', pick: 'picks', now: 'this season' }[x].padEnd(16) + Object.keys(cnt[x]).map(Number).sort((a, b) => a - b).map((v) => `x${v} ${Math.round(cnt[x][v] / 20)}%`).join('  ')));
if (process.argv.includes('--asof')) {
  console.log('  this season\'s trades with the data of the night before each:');
  T.filter((t) => t.season === DP.meta.season).forEach((t) => {
    const c = git(`log --until=${t.date}T00:00:00Z -1 --format=%H -- data/league.js`).trim(); if (!c) return;
    const D = load(git(`show ${c}:data/league.js`), git(`show ${c}:data/prospects.js`)); D.league.trades = [t];
    const g = D.E.fitLeagueLens(true); if (!g.grid[0].by.length) return;
    const e = fit(all.filter((i) => T[i].date < t.date));
    console.log(`    ${t.date}: lens fitted on the trades before it ${g.grid[e].by[0].toFixed(3)}, model lens ${g.grid[model].by[0].toFixed(3)}`);
  });
}
