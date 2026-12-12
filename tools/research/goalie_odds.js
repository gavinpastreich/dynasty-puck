// Goalie prospect odds on real drafts (2026-12-12): the 261 goalies of the 2005-2016 drafts. Needs ../goalie_picks.json
// (landing pages of draft_slot.py's goalie picks, built the way nhle_backtest.py builds the skaters'); run from the
// folder above the repository: node <repo>/tools/research/goalie_odds.js. Fits E.pNHLG and E.G_ODDS (docs/BUILD_NOTES.md).
const fs = require('fs'), vm = require('vm');
global.window = global; global.self = global;
for (const f of ['data/league.js', 'data/prospects.js', 'assets/js/engine.js']) vm.runInThisContext(fs.readFileSync(require('path').join(__dirname, '..', '..', f), 'utf8'));
const E = DP.E; E.init();
const A = DP.prospects.nhleAlias;
Object.assign(A, { CCHA: 'NCAA', ECAC: 'NCAA', NCHC: 'NCAA', 'Big Ten': 'NCAA', 'Hockey East': 'NCAA', 'H-East': 'NCAA', WCHA: 'NCAA', 'Rus-KHL': 'KHL', CzRep: 'Czechia', 'Fin-Jr.': 'U20 SM-sarja', Germany: 'DEL', 'Russia-2': 'VHL' });
const base = (lg) => E.G_BASE[lg] || E.G_BASE[A[lg]] || (A[lg] === 'Allsvenskan' ? E.G_BASE.HockeyAllsvenskan : undefined);
function form(car) { // E.goalieForm with league names resolved through the alias map
  const cur = Math.floor(DP.meta.seasonId / 10000); let num = 0, den = 0, games = 0;
  (car || []).forEach((s) => { const back = cur - Math.floor(s[0] / 10000), b = base(s[1]); if (back < 0 || back >= E.NHLE_W.length || !b || !(s[3] >= 3) || !(s[6] > 0.5)) return; const w = E.NHLE_W[back] * s[3]; num += w * Math.max(-1.5, Math.min(1.5, (s[6] - b) / 0.010)); den += w; games += w; });
  return den ? { score: num / den, rel: Math.min(1, games / 40), games } : null;
}
const G = JSON.parse(fs.readFileSync('goalie_picks.json')), S0 = DP.meta.seasonId;
const L = (p) => Math.log(p / (1 - p)), SG = (z) => 1 / (1 + Math.exp(-z));
const gTab = (ov) => !ov ? 0.08 : ov <= 64 ? 0.52 : ov <= 96 ? 0.35 : ov <= 128 ? 0.18 : 0.11;
const rows = [];
[1, 2].forEach((k) => G.forEach((q) => { const yr = q.year + k - 1; DP.meta.seasonId = yr * 10000 + yr + 1; const car = q.car.filter((s) => s[0] <= DP.meta.seasonId); rows.push({ k, q, gf: form(car), y: q.cgp >= 100 ? 1 : 0 }); }));
DP.meta.seasonId = S0;
console.log('with evidence:', rows.filter((r) => r.k === 1 && r.gf).length, '(k1),', rows.filter((r) => r.k === 2 && r.gf).length, '(k2) of', G.length);
const ll = (f) => rows.reduce((a, r) => { const p = Math.min(0.999, Math.max(0.001, f(r))); return a + (r.y ? Math.log(p) : Math.log(1 - p)); }, 0);
console.log('log-lik, slot table (skaters):', ll((r) => E.pNHL(r.q.ov)).toFixed(1), ' goalie table:', ll((r) => gTab(r.q.ov)).toFixed(1));
let best = null;
for (let a = -1.5; a <= 1.5; a += 0.05) for (let b = 0; b <= 3; b += 0.05) { const v = ll((r) => r.gf ? SG(L(gTab(r.q.ov)) + r.gf.rel * (a + b * r.gf.score)) : gTab(r.q.ov)); if (!best || v > best.ll) best = { a: +a.toFixed(2), b: +b.toFixed(2), ll: v }; }
console.log('goalie table + SV% evidence: a', best.a, 'b', best.b, 'log-lik', best.ll.toFixed(1));
[1, 2].forEach((k) => { const v = rows.filter((r) => r.k === k); const f = (r) => r.gf ? SG(L(gTab(r.q.ov)) + r.gf.rel * (best.a + best.b * r.gf.score)) : gTab(r.q.ov); const srt = v.slice().sort((x, y) => f(x) - f(y)); console.log(`k${k} quintiles pred/real: ` + [0, 1, 2, 3, 4].map((i) => { const g = srt.slice(Math.floor(i * srt.length / 5), Math.floor((i + 1) * srt.length / 5)); return `${(100 * g.reduce((a, r) => a + f(r), 0) / g.length).toFixed(0)}/${(100 * g.reduce((a, r) => a + r.y, 0) / g.length).toFixed(0)}`; }).join('  ')); });
// leave-one-class-out check of the evidence term
let llo = 0, llb = 0;
for (let y = 2005; y <= 2016; y++) {
  const tr = rows.filter((r) => r.q.year !== y), te = rows.filter((r) => r.q.year === y); let bb = null;
  for (let a = -1.5; a <= 1.5; a += 0.1) for (let b = 0; b <= 3; b += 0.1) { const v = tr.reduce((s, r) => { const p = r.gf ? SG(L(gTab(r.q.ov)) + r.gf.rel * (a + b * r.gf.score)) : gTab(r.q.ov); return s + (r.y ? Math.log(p) : Math.log(1 - p)); }, 0); if (!bb || v > bb.v) bb = { a, b, v }; }
  te.forEach((r) => { const p = r.gf ? SG(L(gTab(r.q.ov)) + r.gf.rel * (bb.a + bb.b * r.gf.score)) : gTab(r.q.ov), p0 = gTab(r.q.ov); llo += r.y ? Math.log(p) : Math.log(1 - p); llb += r.y ? Math.log(p0) : Math.log(1 - p0); });
}
console.log('held-out draft classes: log-lik goalie table', llb.toFixed(1), '-> with SV% evidence', llo.toFixed(1));
// residual by where the evidence came from: pro leagues vs junior / college
const PRO = new Set(['KHL', 'SHL', 'Liiga', 'AHL', 'VHL', 'HockeyAllsvenskan', 'Czechia', 'NL', 'ECHL', 'NHL']);
[1, 2].forEach((k) => {
  const g = { pro: [], jr: [] };
  rows.filter((r) => r.k === k && r.gf).forEach((r) => {
    const yr = r.q.year + k - 1, S = yr * 10000 + yr + 1, w = {};
    r.q.car.filter((s) => s[0] <= S && s[0] >= S - 10001).forEach((s) => { const b = base(s[1]); if (b) { const nm = E.G_BASE[s[1]] ? s[1] : (A[s[1]] === 'Allsvenskan' ? 'HockeyAllsvenskan' : A[s[1]]); w[nm] = (w[nm] || 0) + s[3]; } });
    const main = Object.keys(w).sort((a, b) => w[b] - w[a])[0];
    const p = SG(L(gTab(r.q.ov)) + r.gf.rel * (best.a + best.b * r.gf.score));
    (PRO.has(main) ? g.pro : g.jr).push({ p, y: r.y, s: r.gf.score });
  });
  Object.entries(g).forEach(([nm, v]) => console.log(`k${k} ${nm}: n ${v.length}, predicted ${(100 * v.reduce((a, x) => a + x.p, 0) / v.length).toFixed(0)}%, real ${(100 * v.reduce((a, x) => a + x.y, 0) / v.length).toFixed(0)}%, mean score ${(v.reduce((a, x) => a + x.s, 0) / v.length).toFixed(2)}`));
});
// joint fit with the share of his evidence (games-weighted) from pro leagues
function proShare(r) {
  const yr = r.q.year + r.k - 1, S = yr * 10000 + yr + 1; let pro = 0, all = 0;
  r.q.car.filter((s) => s[0] <= S && s[0] >= S - 10001).forEach((s) => { const b = base(s[1]); if (!b || !(s[3] >= 3) || !(s[6] > 0.5)) return; const nm = E.G_BASE[s[1]] ? s[1] : (A[s[1]] === 'Allsvenskan' ? 'HockeyAllsvenskan' : A[s[1]]); all += s[3]; if (PRO.has(nm)) pro += s[3]; });
  return all ? pro / all : 0;
}
rows.forEach((r) => { r.pro = r.gf ? proShare(r) : 0; });
const pf = (r, a, b, c) => r.gf ? SG(L(gTab(r.q.ov)) + r.gf.rel * (a + b * r.gf.score + c * r.pro)) : gTab(r.q.ov);
let b3 = null;
for (let a = -1.5; a <= 1; a += 0.05) for (let b = 0; b <= 2; b += 0.05) for (let c = 0; c <= 3; c += 0.1) { const v = ll((r) => pf(r, a, b, c)); if (!b3 || v > b3.ll) b3 = { a: +a.toFixed(2), b: +b.toFixed(2), c: +c.toFixed(1), ll: v }; }
console.log('with pro share: a', b3.a, 'b', b3.b, 'c', b3.c, 'log-lik', b3.ll.toFixed(1));
let lo3 = 0;
for (let y = 2005; y <= 2016; y++) {
  const tr = rows.filter((r) => r.q.year !== y), te = rows.filter((r) => r.q.year === y); let bb = null;
  for (let a = -1.5; a <= 1; a += 0.1) for (let b = 0; b <= 2; b += 0.1) for (let c = 0; c <= 3; c += 0.2) { const v = tr.reduce((s, r) => { const p = pf(r, a, b, c); return s + (r.y ? Math.log(p) : Math.log(1 - p)); }, 0); if (!bb || v > bb.v) bb = { a, b, c, v }; }
  te.forEach((r) => { const p = pf(r, bb.a, bb.b, bb.c); lo3 += r.y ? Math.log(p) : Math.log(1 - p); });
}
console.log('held-out classes with pro share:', lo3.toFixed(1));
[1, 2].forEach((k) => { ['pro', 'jr'].forEach((nm) => { const v = rows.filter((r) => r.k === k && r.gf && (nm === 'pro' ? r.pro >= 0.5 : r.pro < 0.5)); console.log(`  k${k} ${nm}: n ${v.length} pred ${(100 * v.reduce((a, r) => a + pf(r, b3.a, b3.b, b3.c), 0) / v.length).toFixed(0)}% real ${(100 * v.reduce((a, r) => a + r.y, 0) / v.length).toFixed(0)}%`); }); });
