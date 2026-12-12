// When goalie prospects who make it play (2026-12-12): the goalie picks of the 2005-2014 drafts who reached 100 NHL
// games (goalie_picks.json, from nhle_backtest.py --goalies), looked at from each Jan 1 age 19-23. For those with under
// 10 NHL games by then (and 10-49), their NHL games in each of the next six seasons (scaled to 82-game seasons) as a
// share of their own peak workload (mean games at 26-29). Also: save % by age against their own 26-29 (do young NHL
// goalies stop pucks worse?), each half of the draft classes on its own, and the model's old arrival ramp for
// comparison. Sets E.G_ARRIVE in engine.js. Run from the folder holding goalie_picks.json:
//   node <repo>/tools/research/goalie_eta.js
const fs = require('fs');
const G = JSON.parse(fs.readFileSync('goalie_picks.json'));
const ageOn = (dob, d) => (new Date(d) - new Date(dob)) / (365.25 * 864e5);
const LEN = { 2012: 48, 2019: 70, 2020: 56 };   // season start year -> games per team (2019-20 ended early, ~70)
const norm = (S, gp) => gp * 82 / (LEN[Math.floor(S / 10000)] || 82);
const byAge = (q) => {
  const gp = {}, sv = {};
  q.car.filter((s) => s[1] === 'NHL').forEach((s) => {
    const a = Math.floor(ageOn(q.dob, (Math.floor(s[0] / 10000) + 1) + '-01-01'));
    gp[a] = (gp[a] || 0) + norm(s[0], s[3]);
    if (s[6] > 0.5 && s[3] > 0) { sv[a] = sv[a] || [0, 0]; sv[a][0] += s[3] * s[6]; sv[a][1] += s[3]; }
  });
  return { yr: q.year, gp, sv };
};
const made = (last) => G.filter((q) => q.dob && q.cgp >= 100 && q.year <= last).map(byAge);
const M12 = made(2012), M14 = made(2014);
let pk = 0, pn = 0;
M12.forEach((r) => [26, 27, 28, 29].forEach((a) => { pk += r.gp[a] || 0; pn++; }));
const PEAK = pk / pn;
console.log(`goalies who reached 100 NHL games: ${M14.length} (2005-2014 drafts), ${M12.length} (2005-2012); peak workload (2005-2012, mean NHL games at 26-29, 82-game seasons) ${PEAK.toFixed(1)}`);
const curve = (R, sel) => {
  const out = [];
  for (let y = 1; y <= 6; y++) {
    let num = 0, den = 0;
    for (const A of [19, 20, 21, 22, 23]) R.forEach((r) => { let s = 0; for (let a = 17; a <= A; a++) s += r.gp[a] || 0; if (!sel(s)) return; num += Math.min(1.3, (r.gp[A + y] || 0) / PEAK); den++; });
    out.push(num / den);
  }
  return out;
};
const f = (a) => a.map((x) => x.toFixed(2)).join(' ');
const none = (s) => s < 10, some = (s) => s >= 10 && s < 50;
console.log('share of peak in each of the next six seasons, from ages 19-23 pooled:');
console.log('  under 10 NHL games, 2005-2014:', f(curve(M14, none)), '| even classes', f(curve(M14.filter((r) => r.yr % 2 === 0), none)), '| odd', f(curve(M14.filter((r) => r.yr % 2 === 1), none)));
console.log('  10-49 NHL games,    2005-2012:', f(curve(M12, some)), '| even classes', f(curve(M12.filter((r) => r.yr % 2 === 0), some)), '| odd', f(curve(M12.filter((r) => r.yr % 2 === 1), some)));
console.log('  under 10, by starting age (2005-2012):');
for (const A of [19, 20, 21, 22, 23]) {
  const grp = M12.filter((r) => { let s = 0; for (let a = 17; a <= A; a++) s += r.gp[a] || 0; return s < 10; });
  const real = [1, 2, 3, 4, 5, 6].map((y) => grp.reduce((s, r) => s + (r.gp[A + y] || 0), 0) / grp.length / PEAK);
  // the old model: arrival eta = max(1, round(23.5 - Fantrax age)), Fantrax age ~ Jan 1 age - 0.3; ramp 0.55 / 0.8 / 1
  // times the goalie age curve relative to 26 (E.AGE.G), in units of a top-64 goalie (42.5 games)
  const AG = { 20: .32, 21: .43, 22: .55, 23: .67, 24: .78, 25: .87, 26: .94, 27: 1, 28: 1, 29: 1 }, eta = Math.max(1, Math.round(23.8 - A));
  const old = [1, 2, 3, 4, 5, 6].map((y) => (y < eta ? 0 : Math.min(1, 0.55 + 0.25 * (y - eta))) * (AG[Math.min(29, A + y)] || 1) / 0.94);
  const wk = PEAK / 42.5;
  console.log(`    age ${A} (n ${String(grp.length).padStart(2)}): measured ${f(real)} | sum in top-64 goalie seasons: measured ${(real.reduce((s, x) => s + Math.min(1.3, x), 0) * wk).toFixed(2)}, old model ${old.reduce((s, x) => s + x, 0).toFixed(2)}`);
}
console.log('save % at each age minus his own at 26-29 (2005-2012, games-weighted):');
const rows = [];
for (let a = 20; a <= 30; a++) {
  let d = 0, w = 0;
  M12.forEach((r) => { const p = [26, 27, 28, 29].map((x) => r.sv[x]).filter(Boolean); if (!p.length || !r.sv[a]) return; const ps = p.reduce((s, x) => s + x[0], 0) / p.reduce((s, x) => s + x[1], 0); d += r.sv[a][1] * (r.sv[a][0] / r.sv[a][1] - ps); w += r.sv[a][1]; });
  if (w) rows.push(`${a}: ${(d / w >= 0 ? '+' : '') + (d / w).toFixed(4)} (${w} GP)`);
}
console.log('  ' + rows.join(', '));
