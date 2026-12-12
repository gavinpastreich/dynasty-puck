// When skater prospects who make it produce (2026-12-12): the 2005-2014 skater picks who became NHL regulars (200+
// games; tools/research/nhle_backtest.json.gz from nhle_backtest.py), looked at from each Jan 1 age 19-23 while under
// 40 NHL games. Each later NHL season's value in our categories ~ max(0, a + b x points per 82) x games / 82 (E.ptsWar,
// points scaled to today's scoring, games to 82-game seasons), as a share of their mean value at peak ages (forwards
// 24-28, defensemen 25-29): ratio of means, so players who never clear replacement count as 0 rather than breaking a
// ratio. Against the model's E.prospect rule: arrival (eta) 1 if he played 10+ NHL games that season or mostly in the
// AHL/NHL, else round(20.5 (21 in a European pro league) - his Fantrax age), a top-ten pick one sooner; then 0.55 /
// 0.8 / 1 times the age curve relative to 26 (E.AGE). Run: node tools/research/skater_eta.js
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib');
const ROOT = path.join(__dirname, '..', '..');
global.window = global; global.self = global;
for (const f of ['data/league.js', 'data/prospects.js', 'assets/js/engine.js']) vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });
const E = DP.E; E.init();
const picks = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'nhle_backtest.json.gz'))).toString());
// league scoring by season (skater points per game, cached NHL stats reports), relative to 2023-26
const rate = {};
for (let y = 2005; y <= 2025; y++) {
  const S = y * 10000 + y + 1, f = path.join(ROOT, 'tools', 'cache', `stats_skater_summary_${S}_2.json`);
  if (!fs.existsSync(f)) continue;
  const rows = JSON.parse(fs.readFileSync(f)); const R = Array.isArray(rows) ? rows : rows.data || [];
  rate[S] = R.reduce((a, r) => a + r.points, 0) / Math.max(1, R.reduce((a, r) => a + r.gamesPlayed, 0));
}
const ref = (rate[20232024] + rate[20242025] + rate[20252026]) / 3;
const LEN = { 2012: 48, 2019: 70, 2020: 56 };
const ageOn = (dob, d) => (new Date(d) - new Date(dob)) / (365.25 * 864e5);
const EURO = new Set(['KHL', 'SHL', 'Liiga', 'NL', 'Czechia', 'DEL', 'Sweden', 'Finland', 'Rus-KHL', 'CzRep', 'Swiss', 'Germany', 'Russia']);
const players = picks.filter((q) => q.dob && (q.slot === 'F' || q.slot === 'D') && q.year <= 2014 && q.cgp >= 200).map((q) => {
  const fit = E.ptsWar[q.slot], val = {}, gpA = {}, lgA = {};
  q.car.forEach((s) => {
    const a = Math.floor(ageOn(q.dob, (Math.floor(s[0] / 10000) + 1) + '-01-01'));
    if (s[1] === 'NHL') {
      const len = LEN[Math.floor(s[0] / 10000)] || 82, gp82 = s[3] * 82 / len, era = rate[s[0]] ? ref / rate[s[0]] : 1;
      const p82 = s[3] ? s[6] / s[3] * 82 * era : 0;
      val[a] = (val[a] || 0) + Math.max(0, fit.a + fit.b * p82) * gp82 / 82;
      gpA[a] = (gpA[a] || 0) + s[3];
    }
    if (s[3] > 0) { lgA[a] = lgA[a] || {}; lgA[a][s[1]] = (lgA[a][s[1]] || 0) + s[3]; }
  });
  const pa = q.slot === 'D' ? [25, 26, 27, 28, 29] : [24, 25, 26, 27, 28];
  return { q, val, gpA, lgA, peak: pa.reduce((s, a) => s + (val[a] || 0), 0) / pa.length };
});
console.log(`${players.length} skaters of the 2005-2014 drafts who became regulars; scoring scaled to 2023-26 (${Object.keys(rate).length} seasons)`);
const groups = {};
players.forEach((r) => {
  for (const A of [19, 20, 21, 22, 23]) {
    let cg = 0; for (let a = 15; a <= A; a++) cg += r.gpA[a] || 0;
    if (cg >= 40) continue;
    const lgs = r.lgA[A] || {}, main = Object.keys(lgs).sort((x, y) => lgs[y] - lgs[x])[0] || '';
    const fa = A - 0.3, euro = EURO.has(main);
    let eta = (r.gpA[A] || 0) >= 10 || main === 'AHL' || main === 'NHL' ? 1 : Math.max(1, Math.round((euro ? 21 : 20.5) - fa));
    if (r.q.ov <= 10 && eta > 1) eta = Math.max(1, eta - 1);
    const key = (main === 'AHL' || main === 'NHL' || (r.gpA[A] || 0) >= 10 ? 'pro-NA' : euro ? 'Europe' : 'junior/college') + ' ' + A;
    (groups[key] = groups[key] || []).push({ r, A, eta, fa });
  }
});
const model = (g, y) => { const ramp = y < g.eta ? 0 : Math.min(1, 0.55 + 0.25 * (y - g.eta)); return ramp * E.ageMult(g.r.q.slot, g.fa + y) / Math.max(E.ageMult(g.r.q.slot, 26), 0.5); };
const f2 = (a) => a.map((x) => x.toFixed(2)).join(' ');
const tot = { m: 0, o: 0, n: 0 };
Object.keys(groups).sort().forEach((k) => {
  const G = groups[k]; if (G.length < 12) return;
  const pk = G.reduce((s, g) => s + g.r.peak, 0);
  const meas = [1, 2, 3, 4, 5, 6].map((y) => G.reduce((s, g) => s + (g.r.val[g.A + y] || 0), 0) / pk);
  const mod = [1, 2, 3, 4, 5, 6].map((y) => G.reduce((s, g) => s + model(g, y) * g.r.peak, 0) / pk);
  const disc = (a) => a.reduce((s, x, i) => s + x * Math.pow(E.DISCOUNT, i + 1), 0);
  tot.m += disc(meas) * G.length; tot.o += disc(mod) * G.length; tot.n += G.length;
  console.log(`${k.padEnd(18)} n ${String(G.length).padStart(3)} | measured ${f2(meas)} | model ${f2(mod)} | discounted sums ${disc(meas).toFixed(2)} / ${disc(mod).toFixed(2)}`);
});
console.log(`all groups, discounted 6-season sums (x ${E.DISCOUNT}/yr): measured ${(tot.m / tot.n).toFixed(2)}, model ${(tot.o / tot.n).toFixed(2)}`);
