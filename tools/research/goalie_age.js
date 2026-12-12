// Goalie career odds by age (2026-12-12): do the goalie odds (E.goalieOdds -> E.careerOdds) need an age term, as the
// skaters' did (career_age.js)? The 2005-2016 goalie picks (goalie_picks.json, from nhle_backtest.py --goalies) as
// the model saw each after each of his first six seasons after the draft, while still under 100 NHL games: age on Jan 1,
// save % against his leagues (E.goalieForm), NHL games so far; outcome = 100+ career NHL games. Fit on even draft
// years, tested on odd and back. Run from the folder holding goalie_picks.json: node <repo>/tools/research/goalie_age.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..');
global.window = global; global.self = global;
for (const f of ['data/league.js', 'data/prospects.js', 'assets/js/engine.js']) vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });
const E = DP.E; E.init();
Object.assign(DP.prospects.nhleAlias, { CCHA: 'NCAA', ECAC: 'NCAA', NCHC: 'NCAA', 'Big Ten': 'NCAA', 'Hockey East': 'NCAA', 'H-East': 'NCAA', WCHA: 'NCAA', 'Rus-KHL': 'KHL', CzRep: 'Czechia', 'Fin-Jr.': 'U20 SM-sarja', Germany: 'DEL', 'Russia': 'KHL', 'Sweden': 'SHL', 'Finland': 'Liiga', 'Sweden-2': 'Allsvenskan', 'Sweden-Jr.': 'J20 Nationell' });
const G = JSON.parse(fs.readFileSync('goalie_picks.json')), S0 = DP.meta.seasonId;
const rows = [];
G.forEach((q) => {
  if (!q.dob) return;
  for (let k = 1; k <= 6; k++) {
    const yr = q.year + k - 1, S = yr * 10000 + yr + 1, car = q.car.filter((s) => s[0] <= S);
    const cgp = car.filter((s) => s[1] === 'NHL').reduce((a, s) => a + s[3], 0);
    if (cgp >= 100) break;
    DP.meta.seasonId = S;
    rows.push({ k, yr: q.year, ov: q.ov, age: E.ageOn(q.dob, (yr + 1) + '-01-01'), gf: E.goalieForm(car), cgp, y: (q.cgp || 0) >= 100 ? 1 : 0 });
  }
});
DP.meta.seasonId = S0;
const SG = (z) => 1 / (1 + Math.exp(-z)), LG = (p) => Math.log(p / (1 - p));
// the odds with an age shift on the base (log-odds -c a year past a0) and, optionally, slower NHL-games credit
function odds(r, c, a0, t) {
  let b = E.goalieOdds(r.ov, r.gf);
  const ex = Math.max(0, r.age - a0);
  if (c && ex) b = SG(LG(b) - c * ex);
  const C = E.CAREER, g = r.cgp;
  if (!g) return b;
  const q = b + C.liftG * (1 - b) * Math.min(1, g / C.rampG);
  return q + (1 - q) * (1 - Math.exp(-g / (C.tauG * Math.exp(t * ex))));
}
const ll = (R, f) => R.reduce((s, r) => { const p = Math.min(0.995, Math.max(0.005, f(r))); return s + (r.y ? Math.log(p) : Math.log(1 - p)); }, 0);
console.log(`${rows.length} looks at ${new Set(rows.map((r) => r.yr + '|' + r.ov)).size} goalies; ${rows.filter((r) => r.y).length} looks at goalies who made it`);
console.log('current model, all looks: log-lik', ll(rows, (r) => odds(r, 0, 21, 0)).toFixed(1));
const grid = [];
for (const a0 of [19, 19.5, 20, 20.5, 21]) for (let c = 0; c <= 1.2001; c += 0.05) for (const t of [0, 0.1, 0.2]) grid.push({ a0, c: +c.toFixed(2), t });
const fit = (R) => grid.reduce((b, g) => { const v = ll(R, (r) => odds(r, g.c, g.a0, g.t)); return !b || v > b.v ? Object.assign({ v }, g) : b; }, null);
const best = fit(rows);
console.log('best on all:', JSON.stringify(best));
const ev = rows.filter((r) => r.yr % 2 === 0), od = rows.filter((r) => r.yr % 2 === 1), fe = fit(ev), fo = fit(od);
const held = ll(od, (r) => odds(r, fe.c, fe.a0, fe.t)) + ll(ev, (r) => odds(r, fo.c, fo.a0, fo.t));
console.log('even-year fit', JSON.stringify(fe), '| odd-year fit', JSON.stringify(fo));
console.log('held out (fit one half, test the other): current', ll(rows, (r) => odds(r, 0, 21, 0)).toFixed(1), '-> with age', held.toFixed(1));
// calibration by age band and NHL games, current vs fitted
const band = (r) => (r.age < 21 ? '<21' : r.age < 22 ? '21' : r.age < 23 ? '22' : r.age < 24 ? '23' : '24+') + (r.cgp ? ' NHL' : ' none');
const B = {};
rows.forEach((r) => { const k = band(r); (B[k] = B[k] || []).push(r); });
Object.keys(B).sort().forEach((k) => { const v = B[k], m = (f) => (100 * v.reduce((a, r) => a + f(r), 0) / v.length).toFixed(0); console.log(`  age ${k.padEnd(10)} n ${String(v.length).padStart(4)}  real ${m((r) => r.y).padStart(3)}%  model now ${m((r) => odds(r, 0, 21, 0)).padStart(3)}%  with age ${m((r) => odds(r, best.c, best.a0, best.t)).padStart(3)}%`); });
