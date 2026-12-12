// Backtest of the prospect model's scoring evidence on real drafts (step 2; step 1 = nhle_backtest.py).
// Runs the real engine's E.prospect on every 2005-2016 skater pick as of the end of his k-th season after the draft
// (only the league lines he had by then), and compares it with what he did in the NHL (draft_slot.py's outcomes):
//   - log error of the predicted peak points per 82 for those who became regulars (bias, RMSE), vs the slot prior alone;
//   - expected peak WAR per pick (busts 0): squared error over every pick, and by predicted decile.
// Options: --k 1|2 (seasons after the draft, default both), --tune (grid over E.NHLE_K and the age slope),
//          --lg (bias by the league that holds most of his evidence).
// node tools/research/nhle_backtest.js [--tune] [--lg]
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib');
const ROOT = path.join(__dirname, '..', '..');
global.window = global; global.self = global;
for (const f of ['data/league.js', 'data/prospects.js', 'assets/js/engine.js']) vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });
const E = DP.E; E.init();
const picks = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'nhle_backtest.json.gz'))).toString());
const arg = (k) => process.argv.indexOf(k) >= 0;
const SEASON0 = DP.meta.seasonId;

function asOf(q, k) { // the player as the model would have seen him at the end of his k-th season after the draft
  const yr = q.year + k - 1, S = yr * 10000 + yr + 1;   // k = 1: the season that starts in his draft year
  const car = q.car.filter((s) => s[0] <= S);
  const nhl = car.filter((s) => s[1] === 'NHL');
  const cgp = nhl.reduce((a, s) => a + s[3], 0);
  const h = nhl.map((s) => [s[0], s[3], s[4], s[5]]);
  const age = q.dob ? E.ageOn(q.dob, (yr + 1) + '-01-01') : 19 + k;
  return { S, p: { slot: q.slot, dr: [q.year, 0, q.ov], car, dob: q.dob, age, cgp, h, projGP: 0, n: q.name } };
}

function run(k, opts) {
  const out = [];
  picks.forEach((q) => {
    if (!q.dob || !('peak_war' in q)) return;
    const a = asOf(q, k);
    DP.meta.seasonId = a.S;
    const pr = E.prospect(a.p);
    const bare = E.prospect(Object.assign({}, a.p, { car: [], h: [], cgp: 0 }));
    out.push({ q, pr, bare, cgp: a.p.cgp });
  });
  DP.meta.seasonId = SEASON0;
  return out;
}

function score(rows) {
  const reg = rows.filter((r) => r.q.cgp >= 200 && r.q.peak_gp >= 82 && r.q.peak82 > 0);
  const le = (r, x) => Math.log(r.q.peak82) - Math.log(x);
  const st = (f) => { const v = reg.map(f), m = v.reduce((a, b) => a + b, 0) / v.length; return { bias: m, rmse: Math.sqrt(v.reduce((a, b) => a + b * b, 0) / v.length) }; };
  const ev = st((r) => le(r, r.pr.peakPts)), pri = st((r) => le(r, r.bare.peakPts));
  const corr = (xs, ys) => { const n = xs.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n; let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; } return sxy / Math.sqrt(sxx * syy); };
  const cEv = corr(reg.map((r) => Math.log(r.pr.peakPts)), reg.map((r) => Math.log(r.q.peak82)));
  const cPr = corr(reg.map((r) => Math.log(r.bare.peakPts)), reg.map((r) => Math.log(r.q.peak82)));
  const se = (f) => rows.reduce((a, r) => a + (f(r) - r.q.peak_war) ** 2, 0);
  return { n: rows.length, nReg: reg.length, ev, pri, cEv, cPr, seEv: se((r) => r.pr.peak), sePri: se((r) => r.bare.peak), sumReal: rows.reduce((a, r) => a + r.q.peak_war, 0), sumEv: rows.reduce((a, r) => a + r.pr.peak, 0), sumPri: rows.reduce((a, r) => a + r.bare.peak, 0) };
}

function report(k, rows) {
  const s = score(rows);
  console.log(`\nAs of the end of season ${k} after the draft: ${s.n} skater picks, ${s.nReg} became regulars`);
  console.log(`  peak pts/82 of the regulars, log error (actual - predicted): with evidence bias ${s.ev.bias.toFixed(3)} rmse ${s.ev.rmse.toFixed(3)} corr ${s.cEv.toFixed(3)} | slot prior only bias ${s.pri.bias.toFixed(3)} rmse ${s.pri.rmse.toFixed(3)} corr ${s.cPr.toFixed(3)}`);
  console.log(`  expected peak WAR per pick, squared error summed over picks: with evidence ${s.seEv.toFixed(0)}, slot prior only ${s.sePri.toFixed(0)}; totals real ${s.sumReal.toFixed(0)} / model ${s.sumEv.toFixed(0)} / prior ${s.sumPri.toFixed(0)}`);
  const srt = rows.slice().sort((a, b) => a.pr.peak - b.pr.peak), D = 10;
  console.log('  by predicted decile:   predicted  realized  share regular  mean career odds');
  for (let d = 0; d < D; d++) {
    const g = srt.slice(Math.floor(d * srt.length / D), Math.floor((d + 1) * srt.length / D));
    const m = (f) => g.reduce((a, r) => a + f(r), 0) / g.length;
    console.log(`    ${String(d + 1).padStart(2)}  ${m((r) => r.pr.peak).toFixed(2).padStart(9)} ${m((r) => r.q.peak_war).toFixed(2).padStart(9)} ${(100 * m((r) => r.q.cgp >= 200 ? 1 : 0)).toFixed(0).padStart(12)}% ${(100 * m((r) => r.pr.p)).toFixed(0).padStart(14)}%`);
  }
  return s;
}

const ks = process.argv.indexOf('--k') >= 0 ? [+process.argv[process.argv.indexOf('--k') + 1]] : [1, 2];
if (!arg('--tune')) ks.forEach((k) => report(k, run(k)));

if (arg('--lg')) { // where the evidence comes from: bias of the regulars' log error by the league with most of his weight
  ks.forEach((k) => {
    const rows = run(k).filter((r) => r.q.cgp >= 200 && r.q.peak_gp >= 82 && r.q.peak82 > 0 && r.pr.blend);
    const by = {};
    rows.forEach((r) => {
      const w = {};
      r.pr.blend.seasons.forEach((s) => { w[s.lg] = (w[s.lg] || 0) + s.gp; });
      const lg = Object.keys(w).sort((a, b) => w[b] - w[a])[0];
      const e = Math.log(r.q.peak82) - Math.log(r.pr.peakPts), ev = r.pr.blend.n / (r.pr.blend.n + E.NHLE_K);
      (by[lg] = by[lg] || []).push({ e, ev, raw: Math.log(r.q.peak82) - Math.log(r.pr.blend.peak) });
    });
    console.log(`\nk=${k}: by main league (regulars): n, bias of the blended peak, bias of the evidence alone (actual / evidence peak)`);
    Object.keys(by).sort((a, b) => by[b].length - by[a].length).forEach((lg) => {
      const v = by[lg]; if (v.length < 8) return;
      const m = (f) => v.reduce((a, x) => a + f(x), 0) / v.length;
      console.log(`  ${lg.padEnd(14)} ${String(v.length).padStart(4)}  ${m((x) => x.e).toFixed(3).padStart(7)}  ${m((x) => x.raw).toFixed(3).padStart(7)}  (x${Math.exp(m((x) => x.raw)).toFixed(2)})`);
    });
  });
}

if (arg('--tune')) {
  const K0 = E.NHLE_K, src = E.nhleBlend.toString();
  [1, 2].forEach((k) => {
    console.log(`\nk=${k}: E.NHLE_K grid (log rmse of regulars' peak; squared error of expected peak WAR)`);
    [12, 24, 36, 48, 72, 96, 144].forEach((K) => { E.NHLE_K = K; const s = score(run(k)); console.log(`  K ${String(K).padStart(3)}  rmse ${s.ev.rmse.toFixed(3)} bias ${s.ev.bias.toFixed(3)} corr ${s.cEv.toFixed(3)}  SE ${s.seEv.toFixed(0)}`); });
    E.NHLE_K = K0;
  });
}

if (arg('--odds')) { // does the scoring evidence say who makes it? regular share by slot band and evidence tercile
  [1, 2].forEach((k) => {
    const rows = run(k).filter((r) => r.pr.blend && r.pr.blend.n >= 20);
    console.log(`\nk=${k}: share who became regulars by slot band and evidence (log of evidence peak / slot prior), terciles`);
    [[1, 10], [11, 32], [33, 64], [65, 128], [129, 999]].forEach(([lo, hi]) => {
      const g = rows.filter((r) => r.q.ov >= lo && r.q.ov <= hi).map((r) => ({ x: Math.log(r.pr.blend.peak / r.pr.prior), y: r.q.cgp >= 200 ? 1 : 0, pr: E.pNHL(r.q.ov) })).sort((a, b) => a.x - b.x);
      const t = [0, 1, 2].map((i) => g.slice(Math.floor(i * g.length / 3), Math.floor((i + 1) * g.length / 3)));
      console.log(`  ${String(lo).padStart(3)}-${String(hi).padEnd(3)} n ${String(g.length).padStart(4)}  ` + t.map((s) => `x ${(s.reduce((a, r) => a + r.x, 0) / s.length).toFixed(2).padStart(5)}: ${(100 * s.reduce((a, r) => a + r.y, 0) / s.length).toFixed(0).padStart(3)}%`).join('   '));
    });
    // logistic: logit P = logit(slot rate) + beta x (x - xbar of his band), fit beta by likelihood
    const L = (p) => Math.log(p / (1 - p)), S = (z) => 1 / (1 + Math.exp(-z));
    const d = rows.map((r) => ({ x: Math.log(r.pr.blend.peak / r.pr.prior), w: r.pr.blend.n / (r.pr.blend.n + E.NHLE_K), y: r.q.cgp >= 200 ? 1 : 0, l0: L(E.pNHL(r.q.ov)) }));
    let best = null;
    for (let a = -1; a <= 0.6; a += 0.05) for (let b = 0; b <= 3; b += 0.05) {
      let ll = 0; d.forEach((r) => { const p = S(r.l0 + a + b * r.x); ll += r.y ? Math.log(p) : Math.log(1 - p); });
      if (!best || ll > best.ll) best = { a, b, ll };
    }
    let ll0 = 0; d.forEach((r) => { const p = S(r.l0); ll0 += r.y ? Math.log(p) : Math.log(1 - p); });
    console.log(`  logistic on ${d.length} picks with 20+ weighted games: logit P = logit(slot rate) + ${best.a.toFixed(2)} + ${best.b.toFixed(2)} x log(evidence / prior); log-lik ${ll0.toFixed(1)} -> ${best.ll.toFixed(1)}`);
  });
}

// ---- variants: evidence scale on non-NHL factors, spread, evidence-aware career odds
const LG = (p) => Math.log(p / (1 - p)), SG = (z) => 1 / (1 + Math.exp(-z));
const F0 = E.nhleFactor, SIG0 = E.prosSig, PROS0 = E.prospect, AGE0 = Object.assign({}, E.NHLE_AGE);
function variant(C) {
  E.nhleFactor = (lg) => { const f = F0(lg); return f === null || f === undefined || lg === 'NHL' ? f : f * (C.scale || 1); };
  E.NHLE_K = C.K || 48;
  E.NHLE_AGE = Object.assign({}, AGE0, C.age || {});
  E.prosSig = C.flatSig ? (ov, n, cgp) => ((cgp || 0) >= 82 ? 0.22 : !ov || ov > 5 ? 0.48 : ov <= 3 ? 0.30 : 0.40) : SIG0;
  E.prospect = C.odds ? function (p) {
    const r = PROS0(p);
    if (!r.blend || p.slot === 'G') return r;
    const w = r.blend.n / (r.blend.n + E.NHLE_K), x = Math.log(Math.max(C.floor || 3, r.blend.peak) / r.prior);
    const base = SG(LG(E.pNHL(p.dr ? p.dr[2] : null)) + w * (C.odds.a + C.odds.b * x));
    const g = p.cgp || 0, q = base + E.CAREER.lift * (1 - base) * Math.min(1, g / E.CAREER.ramp), pr = g ? q + (1 - q) * (1 - Math.exp(-g / E.CAREER.tauS)) : base;
    return Object.assign({}, r, { p: pr, peak: r.peakRaw * pr });
  } : PROS0;
}
function fitOdds(k, C) { // logistic coefficients for the evidence-aware odds under variant C (without odds)
  variant(Object.assign({}, C, { odds: null }));
  const d = run(k).filter((r) => r.pr.blend).map((r) => ({ w: r.pr.blend.n / (r.pr.blend.n + E.NHLE_K), x: Math.log(Math.max(C.floor || 3, r.pr.blend.peak) / r.pr.prior), y: r.q.cgp >= 200 ? 1 : 0, l0: LG(E.pNHL(r.q.ov)) }));
  let best = null;
  for (let a = -1.5; a <= 1.5; a += 0.05) for (let b = 0; b <= 4; b += 0.05) {
    let ll = 0; d.forEach((r) => { const p = SG(r.l0 + r.w * (a + b * r.x)); ll += r.y ? Math.log(p) : Math.log(1 - p); });
    if (!best || ll > best.ll) best = { a: +a.toFixed(2), b: +b.toFixed(2), ll };
  }
  let ll0 = 0; d.forEach((r) => { const p = SG(r.l0); ll0 += r.y ? Math.log(p) : Math.log(1 - p); });
  return Object.assign(best, { ll0, n: d.length });
}
function evalVariant(C, ks) {
  variant(C);
  const res = ks.map((k) => { const rows = run(k), s = score(rows); const reg = rows.filter((r) => r.q.cgp >= 200 && r.q.peak_gp >= 82 && r.q.peak82 > 0); s.ratio = reg.reduce((a, r) => a + r.q.peak82, 0) / reg.reduce((a, r) => a + r.pr.peakPts, 0); s.rows = rows; return s; });
  return res;
}
if (arg('--grid')) {
  // older player pages name NCAA conferences and some leagues differently: read them as the league they are
  Object.assign(DP.prospects.nhleAlias, { CCHA: 'NCAA', ECAC: 'NCAA', NCHC: 'NCAA', 'Big Ten': 'NCAA', 'Hockey East': 'NCAA', 'Rus-KHL': 'KHL', CzRep: 'Czechia', 'Fin-Jr.': 'U20 SM-sarja', Germany: 'DEL', 'Russia-2': 'VHL' });
  const show = (name, C) => {
    const r = evalVariant(C, [1, 2]);
    console.log(`${name.padEnd(34)} ` + r.map((s, i) => `k${i + 1}: SE ${s.seEv.toFixed(0)} tot ${s.sumEv.toFixed(0)}/${s.sumReal.toFixed(0)} logrmse ${s.ev.rmse.toFixed(3)} bias ${s.ev.bias.toFixed(3)} mean-ratio ${s.ratio.toFixed(2)}`).join(' | '));
    return r;
  };
  show('slot prior only (reference)', { scale: 0, K: 48 });
  show('current', { scale: 1, K: 48 });
  [1, 1.15, 1.3, 1.45].forEach((sc) => [24, 48, 96].forEach((K) => show(`scale ${sc} K ${K} flat sigma`, { scale: sc, K, flatSig: true })));
  const best = JSON.parse(process.env.BEST || '{"scale":1.3,"K":48,"flatSig":true}');
  [1, 2].forEach((k) => { const o = fitOdds(k, best); console.log(`odds fit k${k} (${o.n} picks): a ${o.a} b ${o.b}, log-lik ${o.ll0.toFixed(1)} -> ${o.ll.toFixed(1)}`); });
  if (process.env.ODDS) {
    const C = Object.assign({}, best, { odds: JSON.parse(process.env.ODDS) });
    const r = show('with evidence odds ' + process.env.ODDS, C);
    r.forEach((s, i) => {
      const srt = s.rows.slice().sort((a, b) => a.pr.peak - b.pr.peak);
      console.log(`  k${i + 1} deciles (pred / real / odds / regular share): ` + [...Array(10).keys()].map((d) => { const g = srt.slice(Math.floor(d * srt.length / 10), Math.floor((d + 1) * srt.length / 10)), m = (f) => g.reduce((a, x) => a + f(x), 0) / g.length; return `${m((x) => x.pr.peak).toFixed(2)}/${m((x) => x.q.peak_war).toFixed(2)}/${(100 * m((x) => x.pr.p)).toFixed(0)}/${(100 * m((x) => x.q.cgp >= 200)).toFixed(0)}`; }).join('  '));
    });
  }
}

if (arg('--grid2')) {
  Object.assign(DP.prospects.nhleAlias, { CCHA: 'NCAA', ECAC: 'NCAA', NCHC: 'NCAA', 'Big Ten': 'NCAA', 'Hockey East': 'NCAA', 'Rus-KHL': 'KHL', CzRep: 'Czechia', 'Fin-Jr.': 'U20 SM-sarja', Germany: 'DEL', 'Russia-2': 'VHL' });
  const res = [];
  [0.5, 0.6, 0.7, 0.8, 0.9].forEach((slope) => [3.3, 4, 5].forEach((cap) => [1, 1.1, 1.2].forEach((scale) => [48, 96].forEach((K) => {
    const C = { scale, K, flatSig: true, age: { slope, cap } }, r = evalVariant(C, [1, 2]);
    res.push({ C, r, obj: r.reduce((a, s) => a + s.ev.rmse + Math.abs(Math.log(s.ratio)), 0) });
  }))));
  res.sort((a, b) => a.obj - b.obj).slice(0, 12).forEach((x) => console.log(JSON.stringify(x.C.age), 'scale', x.C.scale, 'K', x.C.K, x.r.map((s, i) => `k${i + 1}: logrmse ${s.ev.rmse.toFixed(3)} corr ${s.cEv.toFixed(3)} ratio ${s.ratio.toFixed(2)} tot ${s.sumEv.toFixed(0)} SE ${s.seEv.toFixed(0)}`).join(' | ')));
}

if (arg('--odds2')) { // one evidence-odds model for both evaluation points: weight n / (n + Ko), Ko on a grid
  Object.assign(DP.prospects.nhleAlias, { CCHA: 'NCAA', ECAC: 'NCAA', NCHC: 'NCAA', 'Big Ten': 'NCAA', 'Hockey East': 'NCAA', 'Rus-KHL': 'KHL', CzRep: 'Czechia', 'Fin-Jr.': 'U20 SM-sarja', Germany: 'DEL', 'Russia-2': 'VHL' });
  const C = JSON.parse(process.env.BEST || '{"scale":1,"K":96,"flatSig":true,"age":{"slope":0.6,"cap":4}}');
  variant(Object.assign({}, C, { odds: null }));
  const rows = [1, 2].flatMap((k) => run(k).filter((r) => r.pr.blend).map((r) => ({ k, n: r.pr.blend.n, x: Math.log(Math.max(3, r.pr.blend.peak) / r.pr.prior), y: r.q.cgp >= 200 ? 1 : 0, l0: LG(E.pNHL(r.q.ov)) })));
  let ll0 = 0; rows.forEach((r) => { const p = SG(r.l0); ll0 += r.y ? Math.log(p) : Math.log(1 - p); });
  [12, 24, 48, 96, 192, 1e9].forEach((Ko) => {
    let best = null;
    for (let a = -1; a <= 2; a += 0.05) for (let b = 0; b <= 5; b += 0.05) {
      let ll = 0, l1 = 0, l2 = 0; rows.forEach((r) => { const w = Ko > 1e8 ? 1 : r.n / (r.n + Ko), p = SG(r.l0 + w * (a + b * r.x)), v = r.y ? Math.log(p) : Math.log(1 - p); ll += v; if (r.k === 1) l1 += v; else l2 += v; });
      if (!best || ll > best.ll) best = { a: +a.toFixed(2), b: +b.toFixed(2), ll, l1, l2 };
    }
    console.log(`Ko ${Ko > 1e8 ? 'none' : Ko}: a ${best.a} b ${best.b}  pooled log-lik ${ll0.toFixed(1)} -> ${best.ll.toFixed(1)} (k1 ${best.l1.toFixed(1)}, k2 ${best.l2.toFixed(1)})`);
  });
}

if (arg('--final')) { // the chosen variant against today's model: calibration of odds and of expected peak WAR
  Object.assign(DP.prospects.nhleAlias, { CCHA: 'NCAA', ECAC: 'NCAA', NCHC: 'NCAA', 'Big Ten': 'NCAA', 'Hockey East': 'NCAA', 'Rus-KHL': 'KHL', CzRep: 'Czechia', 'Fin-Jr.': 'U20 SM-sarja', Germany: 'DEL', 'Russia-2': 'VHL' });
  const C = JSON.parse(process.env.BEST), cur = { scale: 1, K: 48 };
  [['today', cur], ['new', C]].forEach(([name, V]) => {
    const r = evalVariant(V, [1, 2]);
    r.forEach((s, i) => {
      const rows = s.rows;
      let ll = 0; rows.forEach((x) => { const p = Math.min(0.999, Math.max(0.001, x.pr.p)); ll += x.q.cgp >= 200 ? Math.log(p) : Math.log(1 - p); });
      console.log(`${name} k${i + 1}: odds log-lik ${ll.toFixed(1)}; peak WAR SE ${s.seEv.toFixed(0)}, total ${s.sumEv.toFixed(0)} vs real ${s.sumReal.toFixed(0)}; regulars' peak log rmse ${s.ev.rmse.toFixed(3)}, mean ratio ${s.ratio.toFixed(2)}`);
      const by = (f, lab) => { const srt = rows.slice().sort((a, b) => f(a) - f(b)); console.log(`   ${lab}: ` + [...Array(10).keys()].map((d) => { const g = srt.slice(Math.floor(d * srt.length / 10), Math.floor((d + 1) * srt.length / 10)), m = (h) => g.reduce((a, x) => a + h(x), 0) / g.length; return lab === 'odds' ? `${(100 * m((x) => x.pr.p)).toFixed(0)}/${(100 * m((x) => x.q.cgp >= 200)).toFixed(0)}` : `${m((x) => x.pr.peak).toFixed(2)}/${m((x) => x.q.peak_war).toFixed(2)}`; }).join('  ')); };
      by((x) => x.pr.p, 'odds');
      by((x) => x.pr.peak, 'peak WAR');
    });
  });
}

if (arg('--top')) { // where the top of the predictions misses: split by NHL games at the evaluation point
  Object.assign(DP.prospects.nhleAlias, { CCHA: 'NCAA', ECAC: 'NCAA', NCHC: 'NCAA', 'Big Ten': 'NCAA', 'Hockey East': 'NCAA', 'Rus-KHL': 'KHL', CzRep: 'Czechia', 'Fin-Jr.': 'U20 SM-sarja', Germany: 'DEL', 'Russia-2': 'VHL' });
  const C = JSON.parse(process.env.BEST);
  evalVariant(C, [1, 2]).forEach((s, i) => {
    const srt = s.rows.slice().sort((a, b) => b.pr.peak - a.pr.peak).slice(0, Math.round(s.rows.length / 10));
    [[0, 0], [1, 39], [40, 9999]].forEach(([lo, hi]) => {
      const g = srt.filter((x) => x.cgp >= lo && x.cgp <= hi); if (!g.length) return;
      const m = (h) => g.reduce((a, x) => a + h(x), 0) / g.length;
      console.log(`k${i + 1} top decile, NHL GP ${lo}-${hi}: n ${g.length}, predicted ${m((x) => x.pr.peak).toFixed(2)} real ${m((x) => x.q.peak_war).toFixed(2)}; peak pts ${m((x) => x.pr.peakPts).toFixed(1)} vs regulars' real ${(g.filter((x) => x.q.peak82 > 0 && x.q.cgp >= 200).reduce((a, x) => a + x.q.peak82, 0) / Math.max(1, g.filter((x) => x.q.peak82 > 0 && x.q.cgp >= 200).length)).toFixed(1)}; odds ${(100 * m((x) => x.pr.p)).toFixed(0)}% vs ${(100 * m((x) => x.q.cgp >= 200)).toFixed(0)}%`);
    });
  });
}

if (arg('--nhl')) { // the NHL-pace growth (E.NHLE_AGE.nhlSlope) for young NHLers, top decile and overall
  Object.assign(DP.prospects.nhleAlias, { CCHA: 'NCAA', ECAC: 'NCAA', NCHC: 'NCAA', 'Big Ten': 'NCAA', 'Hockey East': 'NCAA', 'Rus-KHL': 'KHL', CzRep: 'Czechia', 'Fin-Jr.': 'U20 SM-sarja', Germany: 'DEL', 'Russia-2': 'VHL' });
  const B = JSON.parse(process.env.BEST);
  [0.12, 0.09, 0.06, 0.04, 0.02, 0].forEach((ns) => {
    const C = Object.assign({}, B, { age: Object.assign({}, B.age, { nhlSlope: ns }) });
    const r = evalVariant(C, [1, 2]);
    console.log(`nhlSlope ${ns}: ` + r.map((s, i) => { const g = s.rows.filter((x) => x.cgp >= 40), m = (h) => g.reduce((a, x) => a + h(x), 0); const reg = g.filter((x) => x.q.cgp >= 200 && x.q.peak82 > 0); return `k${i + 1} 40+ GP (${g.length}): pred ${(m((x) => x.pr.peak) / g.length).toFixed(2)} real ${(m((x) => x.q.peak_war) / g.length).toFixed(2)} pts ratio ${(reg.reduce((a, x) => a + x.q.peak82, 0) / reg.reduce((a, x) => a + x.pr.peakPts, 0)).toFixed(2)}; all SE ${s.seEv.toFixed(0)} tot ${s.sumEv.toFixed(0)}`; }).join(' | '));
  });
}
