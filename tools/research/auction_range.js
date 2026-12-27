/* How far off is a modeled auction price, by price level? (E.auctionPrice: $1M + k x three-season value; E.auction.lo/hi)
     node tools/research/auction_range.js [--list]
   1. last summer's auction: every signing priced by a model fitted on the others, against the range the pages show
   3. the shape of the range: the spread of (paid - modeled) taken as proportional to modeled^a (a = 1: one multiplier at
      every price, what the pages showed until 2026-12-23; a = 0: the same dollars at every price), chosen on one auction
      and scored on the other with the interval score (width + 2/miss-rate x how far outside; lower is better)
   2. the auction before it, the league's first, when every team bid with a whole cap: the contracts signed that year and
      still on the sheet. Values are rebuilt from what was known then: the three NHL seasons before (weights 5/4/3, 40 games
      of a regular at his position added), a year younger, nothing after. Contracts of one year have run out, so only
      deals of $2.5M and up are left: a test of the top end and of the shape of the curve, not of cheap players. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const LIST = process.argv.includes('--list');
const load = (edit) => {
  const c = vm.createContext({ console }); c.window = c; c.self = c;
  ['data/league.js', 'data/prospects.js'].forEach((f) => vm.runInContext(read(f), c));
  if (edit) edit(c.DP);
  vm.runInContext(read('assets/js/engine.js'), c); c.DP.E.init(); return c.DP.E;
};
// the value the build's model prices (value26 in engine.js): this season as a normal one and the two after it
const value = (E, p) => {
  const w = p.yWar || []; if (!w.length) return 0;
  const w0 = p.r && p.war && (p.projGP >= 20 || E.wasRegular(p)) ? E.futureWar(p, 0) : w[0], D = E.DISCOUNT;
  return Math.max(0, w0 || 0) + D * Math.max(0, w[1] || 0) + D * D * Math.max(0, w[2] || 0);
};
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const q = (a, f) => { a = a.slice().sort((x, y) => x - y); const i = f * (a.length - 1), j = Math.floor(i), n = j + 1 < a.length ? a[j + 1] : a[j]; return a[j] + (i - j) * (n - a[j]); };
const fit = (r) => { let a = 0, b = 0; r.forEach((x) => { a += x.v * (x.s - 1); b += x.v * x.v; }); return a / b; };
const inside = (z, a, b) => (mean(z.map((x) => (x.s >= x[a] - 0.005 && x.s <= x[b] + 0.005 ? 1 : 0))) * 100).toFixed(0) + '%';

const now = load(), Y0 = now.Y0;
const sales = (E, y) => E.P.filter((p) => p.gm && p.ct === 'BID' && p.c && p.c.signed === y).map((p) => ({ n: p.n, G: p.G, s: p.sal26, v: value(E, p) }));

function report(R, lab, edges) {
  R.forEach((x) => {                                   // leave one out: his price and range from the others
    const o = R.filter((y) => y !== x), k = fit(o), r = o.map((y) => y.s / (1 + k * y.v));
    x.p = 1 + k * x.v;
    x.lo = Math.max(1, x.p * q(r, 0.25)); x.hi = Math.max(1, x.p * q(r, 0.75));
    x.lo8 = Math.max(1, x.p * q(r, 0.1)); x.hi8 = Math.max(1, x.p * q(r, 0.9));
  });
  const m = mean(R.map((x) => x.s));
  console.log(`\n${lab}: ${R.length} contracts, $${(m * R.length).toFixed(0)}M, k ${fit(R).toFixed(3)}; off by $${mean(R.map((x) => Math.abs(x.s - x.p))).toFixed(2)}M on average (everyone at the mean: $${mean(R.map((x) => Math.abs(x.s - m))).toFixed(2)}M)`);
  console.log(`  inside the middle-half range the pages show: ${inside(R, 'lo', 'hi')}; inside an 80% range: ${inside(R, 'lo8', 'hi8')}`);
  for (let i = 0; i + 1 < edges.length; i++) {
    const z = R.filter((x) => x.p >= edges[i] && x.p < edges[i + 1]); if (z.length < 3) continue;
    const d = z.map((x) => x.s - x.p), r = z.map((x) => x.s / x.p), s = (v) => (v < 0 ? '-' : '+') + Math.abs(v).toFixed(1);
    console.log(`  modeled $${edges[i]}-${edges[i + 1]}M (${z.length}): paid ${mean(z.map((x) => x.s)).toFixed(2)} against ${mean(z.map((x) => x.p)).toFixed(2)}, off by $${mean(d.map(Math.abs)).toFixed(2)}M; `
      + `half within ${s(q(d, 0.25))} to ${s(q(d, 0.75))}M, 8 in 10 within ${s(q(d, 0.1))} to ${s(q(d, 0.9))}M (x${q(r, 0.1).toFixed(2)}-${q(r, 0.9).toFixed(2)}); in the range ${inside(z, 'lo', 'hi')}, in the 80% range ${inside(z, 'lo8', 'hi8')}`);
  }
  if (LIST) R.slice().sort((a, b) => b.p - a.p).forEach((x) => console.log('   ', x.n.padEnd(24), x.s.toFixed(2).padStart(6), x.p.toFixed(2).padStart(6), x.lo.toFixed(1) + '-' + x.hi.toFixed(1)));
}
report(sales(now, Y0), `${Y0} auction, today's values`, [1, 1.3, 2, 3, 4, 20]);

// the league's first auction: values from the seasons before it only
const cut = (Y0 - 2) * 10001 + 1;                       // the last season played before it
const then = load((DP) => {
  const rows = [], avg = {}, W = { 0: 1, 10001: 0.8, 20002: 0.6 };
  DP.players.forEach((p) => {
    const G = p.pos === 'G', key = G ? 'G' : p.pos === 'D' ? 'D' : 'F', h = (p.h || []).filter((x) => W[cut - x[0]]), t = new Array(G ? 4 : 10).fill(0);
    let g = 0;
    h.forEach((x) => {
      const w = W[cut - x[0]], n = x[1] * w; g += n;
      if (G) { t[0] += x[2] * w; t[1] += x[3] * n; t[2] += (x[4] <= 1 ? x[4] : x[4] / 1000) * n; t[3] += x[5] * w; return; }
      if (key === 'D') t[0] += (x[2] + x[3]) * w;
      for (let c = 0; c < 9; c++) t[c + 1] += x[c + 2] * w;
    });
    const gpOf = (s) => (h.find((x) => x[0] === s) || [0, 0])[1], a = gpOf(cut), b = gpOf(cut - 10001) || a;
    rows.push({ p, key, g, t, gp: h.length ? Math.min(G ? 60 : 82, 0.85 * (5 * a + 4 * b) / 9 + (G ? 5 : 10)) : 0 });
  });
  ['F', 'D', 'G'].forEach((k) => {
    const r = rows.filter((x) => x.key === k && x.g > 40), n = r.reduce((s, x) => s + x.g, 0);
    avg[k] = r[0].t.map((_, c) => r.reduce((s, x) => s + x.t[c], 0) / n);
  });
  rows.forEach(({ p, key, g, t, gp }) => {
    const r = t.map((v, c) => (v + 40 * avg[key][c]) / (g + 40));
    p.p26 = key === 'G' ? [gp, r[0] * gp, r[1], r[2], r[3] * gp] : [gp].concat(r.map((x) => x * gp));
    ['pre', 'ytd', 'inj', 'av', 'al', 'mis', 'l14'].forEach((k) => { p[k] = undefined; });
    p.h = (p.h || []).filter((x) => x[0] <= cut);
    if (typeof p.age === 'number') p.age -= 1;
  });
  DP.league.ros = null;
});
const EDGES = [1, 4, 6, 8, 10, 13, 40], S25 = sales(then, Y0 - 1), R25 = S25.filter((x) => x.v > 0), v0 = {};
report(R25, `${Y0 - 1} auction, values from the seasons before it (${S25.length - R25.length} with no value then left out)`, EDGES);
sales(now, Y0 - 1).forEach((x) => { v0[x.n] = x.v; });
report(R25.map((x) => ({ n: x.n, s: x.s, v: v0[x.n] })), `${Y0 - 1} auction, today's values (with hindsight)`, EDGES);

// ---- 3. the shape of the range
const AS = [0, 0.25, 0.5, 0.75, 1];
function shape(R, a, tail) {                            // per contract: interval score of the range with tails `tail`, leave one out
  return R.map((x) => {
    const o = R.filter((y) => y !== x), r = o.map((y) => (y.s - y.p) / Math.pow(y.p, a)), g = Math.pow(x.p, a);
    const lo = Math.max(1, x.p + q(r, tail) * g), hi = Math.max(1, x.p + q(r, 1 - tail) * g);
    x['in' + tail + '_' + a] = x.s >= lo - 0.005 && x.s <= hi + 0.005 ? 1 : 0;
    return (hi - lo) + (1 / tail) * (Math.max(0, lo - x.s) + Math.max(0, x.s - hi));
  });
}
const S26 = sales(now, Y0), sets = [[Y0, S26], [Y0 - 1, R25]];
sets.forEach(([, R]) => R.forEach((x) => { x.p = 1 + fit(R.filter((y) => y !== x)) * x.v; }));
let seed = 11; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
console.log('\nshape of the range, spread proportional to price^a; interval score of the middle half / of the 80% range:');
const best = {};
sets.forEach(([, R]) => { R._1 = shape(R, 1, 0.25); });
sets.forEach(([y, R]) => {
  const t = AS.map((a) => [mean(shape(R, a, 0.25)), mean(shape(R, a, 0.1))]);
  best[y] = AS[t.map((x) => x[0] + x[1]).reduce((b, v, i, z) => (v < z[b] ? i : b), 0)];
  console.log(`  ${y} auction: ` + AS.map((a, i) => `a ${a}: ${t[i][0].toFixed(2)} / ${t[i][1].toFixed(2)}`).join('  ') + `  -> best a ${best[y]}`);
});
sets.forEach(([y, R], i) => {
  const a = best[sets[1 - i][0]], d = shape(R, a, 0.25).map((v, j) => v - R._1[j]);
  const b = []; for (let k = 0; k < 4000; k++) { let t = 0; for (let j = 0; j < d.length; j++) t += d[Math.floor(rnd() * d.length)]; b.push(t / d.length); } b.sort((x, z) => x - z);
  const base = mean(R._1);
  console.log(`  a ${a} (chosen on the ${sets[1 - i][0]} auction) on the ${y} one, middle half: ${(base + mean(d)).toFixed(2)} against ${base.toFixed(2)} for one multiplier: ${mean(d).toFixed(2)} (90% ${b[200].toFixed(2)} to ${b[3800].toFixed(2)})`);
});
sets.forEach(([y, R]) => {
  const E2 = y === Y0 ? [1, 1.3, 2, 3, 20] : [1, 5, 7, 10, 40];
  [0.25, 0.1].forEach((t) => console.log(`  ${y}, share of prices inside the ${t === 0.25 ? 'middle half' : '80% range'} by modeled price: ` + E2.slice(0, -1).map((lo, i) => {
    const z = R.filter((x) => x.p >= lo && x.p < E2[i + 1]); return `$${lo}-${E2[i + 1]}M (${z.length}) ` + [1, 0.5].map((a) => `a ${a}: ${(mean(z.map((x) => x['in' + t + '_' + a])) * 100).toFixed(0)}%`).join(', ');
  }).join(' | ')));
});

// what the pages need: a spread measured on last summer's cheap auction, used for prices far above it. Quantiles from the
// 2026 auction's errors, scored on the 2025 auction's (its own k); then from both auctions together, on each
const span = (from, R, a, tail) => { const r = from.map((y) => (y.s - y.p) / Math.pow(y.p, a)), l = q(r, tail), h = q(r, 1 - tail);
  let sc = 0, inn = 0; R.forEach((x) => { const g = Math.pow(x.p, a), lo = Math.max(1, x.p + l * g), hi = Math.max(1, x.p + h * g); inn += x.s >= lo - 0.005 && x.s <= hi + 0.005 ? 1 : 0; sc += (hi - lo) + (1 / tail) * (Math.max(0, lo - x.s) + Math.max(0, x.s - hi)); }); return [sc / R.length, inn / R.length, l, h]; };
console.log(`\nquantiles from the ${Y0} auction, scored on the ${Y0 - 1} one (score of the middle half, share inside; the same for the 80% range):`);
[0, 0.25, 0.5, 0.6, 0.75, 1].forEach((a) => { const m = span(S26, R25, a, 0.25), e = span(S26, R25, a, 0.1); console.log(`  a ${a}: ${m[0].toFixed(2)}, ${(m[1] * 100).toFixed(0)}% | ${e[0].toFixed(2)}, ${(e[1] * 100).toFixed(0)}%`); });
console.log('quantiles from both auctions, half the contracts for the other half (400 splits, equal weight to each auction):');
[0, 0.25, 0.5, 0.6, 0.75, 1].forEach((a) => {
  const t = [[0, 0, 0, 0], [0, 0, 0, 0]], N = 400; seed = 5;
  for (let k = 0; k < N; k++) { const h = [[], []], g = [[], []]; sets.forEach(([, R], i) => R.forEach((x) => (rnd() < 0.5 ? h : g)[i].push(x)));
    const n = Math.min(h[0].length, h[1].length), pool = h[0].slice(0, n).concat(h[1].sort(() => rnd() - 0.5).slice(0, n));
    [0, 1].forEach((i) => { const m = span(pool, g[i], a, 0.25), e = span(pool, g[i], a, 0.1); t[i][0] += m[0] / N; t[i][1] += m[1] / N; t[i][2] += e[0] / N; t[i][3] += e[1] / N; }); }
  console.log(`  a ${a}: ` + sets.map(([y], i) => `${y} ${t[i][0].toFixed(2)}, ${(t[i][1] * 100).toFixed(0)}% | ${t[i][2].toFixed(2)}, ${(t[i][3] * 100).toFixed(0)}%`).join('   ')); });
