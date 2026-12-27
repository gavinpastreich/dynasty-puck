/* Auction price model, backtested on the 2026 auction (research tool, not part of the nightly).
   E.auctionPrice prices a player at 1 + k x his three-season value (k fitted on the 2026 BID signings still on a roster).
   This checks, leaving one signing out at a time: the straight line against a curve (1 + k x value^a), and values from
   today's data against values from an older snapshot (closer to what managers knew at the auction).
     node tools/research/auction_backtest.js [snapshot commit, default: the first nightly build 359f7c2]   full clone
   Rerun after the 2027 auction: the signings of that summer (signed === 2027) can be added the same way. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..', '..'), REV = process.argv[2] || '359f7c2';
const git = (c) => execSync('git ' + c, { cwd: ROOT, maxBuffer: 4e8 }).toString();
const ENGINE = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'engine.js'), 'utf8');
const load = (lg, pr) => { const c = vm.createContext({ console }); c.window = c; c.self = c; vm.runInContext(lg, c); vm.runInContext(pr, c); vm.runInContext(ENGINE, c); c.DP.E.init(); return c.DP.E; };
const v26 = (E, p) => { const w = p.yWar || []; if (!w.length) return 0; const w0 = p.r && p.war && (p.projGP >= 20 || E.wasRegular(p)) ? E.futureWar(p, 0) : w[0]; return Math.max(0, w0 || 0) + E.DISCOUNT * Math.max(0, w[1] || 0) + E.DISCOUNT * E.DISCOUNT * Math.max(0, w[2] || 0); };
const now = load(fs.readFileSync(path.join(ROOT, 'data', 'league.js'), 'utf8'), fs.readFileSync(path.join(ROOT, 'data', 'prospects.js'), 'utf8'));
const old = load(git('show ' + REV + ':data/league.js'), git('show ' + REV + ':data/prospects.js')), byId = {};
old.P.forEach((p) => { byId[p.id] = p; });
const R = now.P.filter((p) => p.gm && p.ct === 'BID' && p.c && p.c.signed === 2026 && byId[p.id])
  .map((p) => ({ sal: p.sal26, age: p.age, G: !!p.G, vNow: v26(now, p), vOld: v26(old, byId[p.id]) }));
const fitLin = (rows, key) => { let sv = 0, svv = 0; rows.forEach((r) => { sv += r[key] * (r.sal - 1); svv += r[key] * r[key]; }); return svv ? sv / svv : 0; };
const fitPow = (rows, key) => {
  let best = null;
  for (let a = 0.3; a <= 2.001; a += 0.05) {
    let sv = 0, svv = 0; rows.forEach((r) => { const x = Math.pow(r[key], a); sv += x * (r.sal - 1); svv += x * x; });
    const k = svv ? sv / svv : 0; let sse = 0; rows.forEach((r) => { sse += Math.pow(1 + k * Math.pow(r[key], a) - r.sal, 2); });
    if (!best || sse < best.sse) best = { sse, a, k };
  }
  return best;
};
const loo = (pred) => { let ae = 0, le = 0; R.forEach((r, i) => { const p = Math.max(1, pred(R.filter((_, j) => j !== i), r)); ae += Math.abs(p - r.sal); le += Math.abs(Math.log(p / r.sal)); }); return 'MAE $' + (ae / R.length).toFixed(2) + 'M, log error ' + (le / R.length).toFixed(3); };
const mean = R.reduce((s, r) => s + r.sal, 0) / R.length;
console.log(R.length + ' signings (2026 auction, still rostered), mean $' + mean.toFixed(2) + 'M; snapshot ' + REV);
console.log('  everyone at the mean: ' + loo((tr) => tr.reduce((s, r) => s + r.sal, 0) / tr.length));
['vNow', 'vOld'].forEach((key) => {
  const f = fitPow(R, key);
  console.log(key === 'vNow' ? "today's values" : 'snapshot values');
  console.log('  line   k ' + fitLin(R, key).toFixed(3) + ': ' + loo((tr, r) => 1 + fitLin(tr, key) * r[key]));
  console.log('  curve  a ' + f.a.toFixed(2) + ' k ' + f.k.toFixed(3) + ': ' + loo((tr, r) => { const g = fitPow(tr, key); return 1 + g.k * Math.pow(r[key], g.a); }));
});
const k = fitLin(R, 'vNow');
[['goalies', (r) => r.G], ['skaters', (r) => !r.G], ['under 27', (r) => r.age < 27], ['27-30', (r) => r.age >= 27 && r.age < 31], ['31+', (r) => r.age >= 31]].forEach(([lab, sel]) => {
  const g = R.filter(sel); if (!g.length) return;
  console.log('  ' + lab.padEnd(9) + ' n ' + String(g.length).padStart(2) + '  paid minus the line: ' + (g.reduce((s, r) => s + r.sal - (1 + k * r.vNow), 0) / g.length >= 0 ? '+' : '') + (g.reduce((s, r) => s + r.sal - (1 + k * r.vNow), 0) / g.length).toFixed(2) + 'M');
});
