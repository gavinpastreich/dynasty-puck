// Goalie aging, backtested (2026-12-12): does the goalie age curve (E.AGE.G, a heuristic from public aging studies)
// predict how a goalie's value changes? Twenty NHL seasons, 2005-06 to 2025-26 (the NHL stats goalie summary and bios
// reports, cached in tools/cache by tools/nhl_api.py). Each goalie season valued like the engine values a projection
// (E.warOf: wins, shutouts, GAA and SV% against that season's replacement goalies, ranked 29-42 by value against the
// league average, counts scaled to 82-game seasons). Established goalies (25+ games in season s), age on Dec 31; target
// = his value 1, 2, 3 seasons later (0 if he played no NHL games), scored on max(0, .) like the dynasty value.
// pred = c_k x base x ratio, ratio = 1 + kappa x (m(age + k) / m(age) - 1) with kappa split at 29 (growth / decline);
// c_k is fitted per horizon (it soaks up regression to the mean, so kappa measures the age effect alone).
// Run: node tools/research/goalie_aging.js   (needs the cached reports; tools/nhl_api.py fetches them)
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..');
global.window = global; global.self = global;
for (const f of ['data/league.js', 'data/prospects.js', 'assets/js/engine.js']) vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });
const E = DP.E; E.init();
const C = path.join(ROOT, 'tools', 'cache'), rd = (f) => { const d = JSON.parse(fs.readFileSync(path.join(C, f))); return Array.isArray(d) ? d : d.data || []; };
const LEN = { 2012: 48, 2019: 70, 2020: 56 };
const dob = {};
const seasons = [];
for (let y = 2005; y <= 2025; y++) {
  const S = y * 10000 + y + 1;
  if (!fs.existsSync(path.join(C, `stats_goalie_summary_${S}_2.json`))) continue;
  const bios = `stats_goalie_bios_${S}_2.json`;
  if (fs.existsSync(path.join(C, bios))) rd(bios).forEach((b) => { if (b.birthDate) dob[b.playerId] = b.birthDate; });
  seasons.push(S);
}
const ageOn = (d, at) => (new Date(at) - new Date(d)) / (365.25 * 864e5);
const W = {};   // W[S][pid] = { war, gp, age }
seasons.forEach((S) => {
  const y = Math.floor(S / 10000), k = 82 / (LEN[y] || 82), rows = rd(`stats_goalie_summary_${S}_2.json`);
  const sa = rows.reduce((a, r) => a + (r.shotsAgainst || 0), 0), ga = rows.reduce((a, r) => a + (r.goalsAgainst || 0), 0), toi = rows.reduce((a, r) => a + (r.timeOnIce || 0), 0);
  const lg = { SV: 1 - ga / sa, GAA: ga * 3600 / toi };
  const tot = (r) => ({ gp: r.gamesPlayed * k, W: r.wins * k, SHO: r.shutouts * k, GA: r.goalsAgainst * k, SA: r.shotsAgainst * k, GAA: r.timeOnIce ? r.goalsAgainst * 3600 / r.timeOnIce : lg.GAA, SV: r.shotsAgainst ? 1 - r.goalsAgainst / r.shotsAgainst : lg.SV });
  const zero = { gp: 0, W: 0, SHO: 0, GAA: lg.GAA, SV: lg.SV };
  const list = rows.filter((r) => r.gamesPlayed > 0).map((r) => ({ r, t: tot(r) }));
  list.forEach((x) => { x.raw = E.warOf({ G: true }, x.t, zero).total; });
  list.sort((a, b) => b.raw - a.raw);
  const pool = list.slice(28, 42), rep = { gp: 0, W: 0, SHO: 0, GA: 0, SA: 0, toi: 0 };
  pool.forEach((x) => { rep.gp += x.t.gp; rep.W += x.t.W; rep.SHO += x.t.SHO; rep.GA += x.t.GA; rep.SA += x.t.SA; rep.toi += x.r.timeOnIce * k; });
  const n = pool.length;
  const R = { gp: rep.gp / n, W: rep.W / n, SHO: rep.SHO / n, GAA: rep.GA * 3600 / rep.toi, SV: 1 - rep.GA / rep.SA };
  W[S] = {};
  list.forEach((x) => { const d = dob[x.r.playerId]; W[S][x.r.playerId] = { war: E.warOf({ G: true }, x.t, R).total, gp: x.t.gp, age: d ? ageOn(d, y + '-12-31') : null }; });
});
console.log(`${seasons.length} seasons, ${Object.keys(dob).length} goalies with birthdates; mean WAR of the top 28 by season: ` + seasons.filter((_, i) => i % 5 === 0).map((S) => S + ' ' + (Object.values(W[S]).map((v) => v.war).sort((a, b) => b - a).slice(0, 28).reduce((a, b) => a + b, 0) / 28).toFixed(2)).join(', '));
const m = (a) => E.ageMult('G', a);
const rows = [];
seasons.forEach((S, i) => Object.keys(W[S]).forEach((pid) => {
  const v = W[S][pid]; if (v.gp < 25 || v.age === null) return;
  // Marcel-style base: this season and the two before, weighted 5/4/3 by games
  let num = 0, den = 0;
  [[0, 5], [1, 4], [2, 3]].forEach(([b, w]) => { const s = seasons[i - b]; const x = s && W[s][pid]; if (x) { num += w * x.war; den += w; } });
  const base = num / den;
  for (let k = 1; k <= 3; k++) { const t = seasons[i + k]; if (!t) continue; const x = W[t][pid]; rows.push({ k, age: v.age, base, last: v.war, tgt: Math.max(0, x ? x.war : 0), S }); }
}));
const ratio = (r, kg, kd) => { const q = m(r.age + r.k) / Math.max(0.2, m(r.age)); return 1 + (r.age + r.k <= 29 ? kg : kd) * (q - 1); };
function fit(sub, kg, kd, key) {   // c_k by least squares on max(0, base) x ratio, then the error
  let sxy = 0, sxx = 0;
  sub.forEach((r) => { const x = Math.max(0, r[key]) * ratio(r, kg, kd); sxy += x * r.tgt; sxx += x * x; });
  const c = sxx ? sxy / sxx : 0;
  return { c, mse: sub.reduce((a, r) => a + Math.pow(c * Math.max(0, r[key]) * ratio(r, kg, kd) - r.tgt, 2), 0) / sub.length };
}
const KS = [0, 0.5, 1, 1.5, 2, 2.5, 3];
for (const key of ['base', 'last']) {
  console.log(`\nbase = ${key === 'base' ? 'Marcel 5/4/3' : 'season s alone'}`);
  for (let k = 1; k <= 3; k++) {
    const sub = rows.filter((r) => r.k === k), cur = fit(sub, 1, 1, key);
    let best = null; KS.forEach((kg) => KS.forEach((kd) => { const f = fit(sub, kg, kd, key); if (!best || f.mse < best.mse) best = Object.assign({ kg, kd }, f); }));
    const none = fit(sub, 0, 0, key);
    // halves: fit kappa on seasons before 2016-17, test from it, and back
    const A = sub.filter((r) => r.S < 20162017), B = sub.filter((r) => r.S >= 20162017);
    const bestOn = (T) => { let b = null; KS.forEach((kg) => KS.forEach((kd) => { const f = fit(T, kg, kd, key); if (!b || f.mse < b.mse) b = { kg, kd, mse: f.mse }; })); return b; };
    const ba = bestOn(A), bb = bestOn(B);
    console.log(`  ${k} ahead (n ${sub.length}): mse no aging ${none.mse.toFixed(3)}, today's curve ${cur.mse.toFixed(3)}, best kappa growth ${best.kg} decline ${best.kd} ${best.mse.toFixed(3)} | halves: early best ${ba.kg}/${ba.kd}, late best ${bb.kg}/${bb.kd}`);
  }
}
// what the data say directly: mean value by age (established goalies), relative to 27-31, ratio of means k ahead
console.log('\nmean max(0, value) k seasons ahead / mean max(0, value) now, by age now (Marcel base, 25+ GP):');
for (const [lo, hi] of [[22, 25], [26, 28], [29, 30], [31, 32], [33, 34], [35, 36], [37, 41]]) {
  const out = [];
  for (let k = 1; k <= 3; k++) {
    const sub = rows.filter((r) => r.k === k && r.age >= lo && r.age < hi + 1), sb = sub.reduce((a, r) => a + Math.max(0, r.base), 0), st = sub.reduce((a, r) => a + r.tgt, 0);
    const mm = sub.reduce((a, r) => a + Math.max(0, r.base) * m(r.age + r.k) / Math.max(0.2, m(r.age)), 0);
    out.push(`${k}: real ${(st / sb).toFixed(2)} curve ${(mm / sb).toFixed(2)} (n ${sub.length})`);
  }
  console.log(`  ages ${lo}-${hi}: ` + out.join(' | '));
}

// a curve of its own: growth exp(-g x (27 - age)) up to 27, flat to d0, then exp(-dl x (a - d0) - q x (a - d0)^2);
// c_k fitted per horizon; the three horizons weighted 0.85^k as the dynasty value weighs them. Held out: fit on the
// seasons before 2016-17 and score on the rest, and back.
const curveOf = (g, d0, dl, q) => (a) => a < 27 ? Math.exp(-g * (27 - a)) : a <= d0 ? 1 : Math.exp(-dl * (a - d0) - q * (a - d0) * (a - d0));
function score(sub, mf, cs) {   // cs: c_k from a fit (or null: fit them here); returns { err, cs }
  const out = { err: 0, cs: {} };
  for (let k = 1; k <= 3; k++) {
    const rk = sub.filter((r) => r.k === k), xs = rk.map((r) => Math.max(0, r.base) * mf(r.age + k) / Math.max(0.05, mf(r.age)));
    let c = cs ? cs[k] : null;
    if (c === null) { let sxy = 0, sxx = 0; rk.forEach((r, i) => { sxy += xs[i] * r.tgt; sxx += xs[i] * xs[i]; }); c = sxx ? sxy / sxx : 0; }
    out.cs[k] = c;
    out.err += Math.pow(E.DISCOUNT, k) * rk.reduce((a, r, i) => a + Math.pow(c * xs[i] - r.tgt, 2), 0) / Math.max(1, rk.length);
  }
  return out;
}
const today = (a) => m(a);
const grid = [];
for (const g of [0.05, 0.1, 0.15, 0.2, 0.25]) for (const d0 of [27, 28, 29, 30, 31]) for (const dl of [0, 0.04, 0.08, 0.12, 0.16, 0.2, 0.25]) for (const q of [0, 0.01, 0.02, 0.04]) grid.push({ g, d0, dl, q });
const bestOwn = (sub) => grid.reduce((b, p) => { const e = score(sub, curveOf(p.g, p.d0, p.dl, p.q), null).err; return !b || e < b.e ? Object.assign({ e }, p) : b; }, null);
const all = bestOwn(rows);
console.log('\nown curve, all seasons:', JSON.stringify(all), '| today\'s curve', score(rows, today, null).err.toFixed(3), '| no aging', score(rows, () => 1, null).err.toFixed(3));
const early = rows.filter((r) => r.S < 20162017), late = rows.filter((r) => r.S >= 20162017);
const fe = bestOwn(early), fl = bestOwn(late);
const held = (fit, train, test) => { const mf = curveOf(fit.g, fit.d0, fit.dl, fit.q), cs = score(train, mf, null).cs; return score(test, mf, cs).err; };
const heldToday = (train, test) => score(test, today, score(train, today, null).cs).err;
console.log('fit on early', JSON.stringify(fe), '| fit on late', JSON.stringify(fl));
console.log(`held out (err, lower is better): early->late own ${held(fe, early, late).toFixed(3)} vs today ${heldToday(early, late).toFixed(3)} | late->early own ${held(fl, late, early).toFixed(3)} vs today ${heldToday(late, early).toFixed(3)}`);
const mf = curveOf(all.g, all.d0, all.dl, all.q);
console.log('curve by age (own vs today, relative to 27):', [20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40].map((a) => `${a} ${mf(a).toFixed(2)}/${(m(a) / m(27)).toFixed(2)}`).join(', '));

// the simple change: keep the curve, scale its decline (ratio < 1) by kappa; growth unchanged. Held out by halves.
const ratK = (kd) => (r) => { const q = m(r.age + r.k) / Math.max(0.2, m(r.age)); return q < 1 ? Math.max(0, 1 + kd * (q - 1)) : q; };
function errK(sub, kd, cs) {
  const out = { err: 0, cs: {} };
  for (let k = 1; k <= 3; k++) {
    const rk = sub.filter((r) => r.k === k), xs = rk.map((r) => Math.max(0, r.base) * ratK(kd)(r));
    let c = cs ? cs[k] : null;
    if (c === null) { let sxy = 0, sxx = 0; rk.forEach((r, i) => { sxy += xs[i] * r.tgt; sxx += xs[i] * xs[i]; }); c = sxx ? sxy / sxx : 0; }
    out.cs[k] = c; out.err += Math.pow(E.DISCOUNT, k) * rk.reduce((a, r, i) => a + Math.pow(c * xs[i] - r.tgt, 2), 0) / Math.max(1, rk.length);
  }
  return out;
}
const KD = [1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 3, 3.5];
const bk = (sub) => KD.reduce((b, kd) => { const e = errK(sub, kd, null).err; return !b || e < b.e ? { kd, e } : b; }, null);
const ka = bk(rows), kE = bk(early), kL = bk(late);
console.log(`\ndecline kappa: all ${ka.kd} (err ${ka.e.toFixed(3)} vs ${errK(rows, 1, null).err.toFixed(3)} today) | early ${kE.kd}, late ${kL.kd}`);
const hk = (kd, tr, te) => errK(te, kd, errK(tr, kd, null).cs).err;
console.log(`held out: early->late kappa ${kE.kd} ${hk(kE.kd, early, late).toFixed(3)} vs today ${hk(1, early, late).toFixed(3)} | late->early kappa ${kL.kd} ${hk(kL.kd, late, early).toFixed(3)} vs today ${hk(1, late, early).toFixed(3)}`);
for (const kd of [1, 2, 2.5]) {
  const cs = errK(rows, kd, null).cs;
  console.log(`  kappa ${kd}: predicted / real, by age now (k 1 | 2 | 3): ` + [[22, 25], [26, 28], [29, 30], [31, 32], [33, 34], [35, 36], [37, 41]].map(([lo, hi]) => `${lo}-${hi} ` + [1, 2, 3].map((k) => { const s = rows.filter((r) => r.k === k && r.age >= lo && r.age < hi + 1); return (s.reduce((a, r) => a + cs[k] * Math.max(0, r.base) * ratK(kd)(r), 0) / Math.max(1e-9, s.reduce((a, r) => a + r.tgt, 0))).toFixed(2); }).join('/')).join(', '));
}

// constrained shapes: today's curve up to d0, then exp(-dl x (a - d0) - q x (a - d0)^2) times m(d0); held out by halves
const shape = (d0, dl, q) => (a) => a <= d0 ? m(a) : m(d0) * Math.exp(-dl * (a - d0) - q * (a - d0) * (a - d0));
const errM = (sub, mf, cs) => score(sub, mf, cs);
const DL = [0, 0.04, 0.08, 0.12, 0.16, 0.2, 0.25, 0.3], Q = [0, 0.01, 0.02, 0.03];
for (const d0 of [28, 29, 30]) {
  const fitOn = (sub) => { let b = null; DL.forEach((dl) => Q.forEach((q) => { const e = errM(sub, shape(d0, dl, q), null).err; if (!b || e < b.e) b = { dl, q, e }; })); return b; };
  const fa = fitOn(rows), f1 = fitOn(early), f2 = fitOn(late);
  const ho = (f, tr, te) => { const mf = shape(d0, f.dl, f.q); return errM(te, mf, errM(tr, mf, null).cs).err; };
  console.log(`d0 ${d0}: all dl ${fa.dl} q ${fa.q} err ${fa.e.toFixed(3)} | early fit ${f1.dl}/${f1.q}, late fit ${f2.dl}/${f2.q} | held out: early->late ${ho(f1, early, late).toFixed(3)}, late->early ${ho(f2, late, early).toFixed(3)}`);
}
console.log(`reference held out: today early->late ${heldToday(early, late).toFixed(3)}, late->early ${heldToday(late, early).toFixed(3)}; decline x2: ${errK(late, 2, errK(early, 2, null).cs).err.toFixed(3)}, ${errK(early, 2, errK(late, 2, null).cs).err.toFixed(3)}`);
