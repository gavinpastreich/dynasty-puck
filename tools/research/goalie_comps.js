// Goalie prospect comps: the 261 goalies of the 2005-2016 drafts (goalie_picks.json, from nhle_backtest.py --goalies:
// the landing pages goalie_odds.js reads) as the prospect model saw them after each of their first six seasons after the draft: age on
// Jan 1, save % against his leagues' bases (E.goalieForm: score, how many games that is, the pro-league share) and NHL
// games so far, plus what he became (career NHL games through 2025-26, NHL save % weighted by games). Writes
// data/gcomps.js (DP.gcomps), read by the goalie prospects' player pages and Prospect Radar cards, and checks the comps
// on past drafts: the share of the 20 closest (other draft classes only) who reached 100 NHL games, against draft slot
// alone and against the model's odds (E.goalieOdds). Run from the folder holding goalie_picks.json:
//   node <repo>/tools/research/goalie_comps.js            (writes data/gcomps.js)
//   node <repo>/tools/research/goalie_comps.js --check    (the backtest only, with a few weightings)
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..');
global.window = global; global.self = global;
for (const f of ['data/league.js', 'data/prospects.js', 'assets/js/engine.js']) vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });
const E = DP.E; E.init();
// older landing pages name leagues differently (the same map goalie_odds.js uses)
Object.assign(DP.prospects.nhleAlias, { CCHA: 'NCAA', ECAC: 'NCAA', NCHC: 'NCAA', 'Big Ten': 'NCAA', 'Hockey East': 'NCAA', 'H-East': 'NCAA', WCHA: 'NCAA', 'Rus-KHL': 'KHL', CzRep: 'Czechia', 'Fin-Jr.': 'U20 SM-sarja', Germany: 'DEL', 'Russia': 'KHL', 'Sweden': 'SHL', 'Finland': 'Liiga', 'Sweden-2': 'Allsvenskan', 'Sweden-Jr.': 'J20 Nationell' });
const G = JSON.parse(fs.readFileSync('goalie_picks.json'));
const S0 = DP.meta.seasonId, r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100;
const lgs = [], lgIdx = {}, li = (lg) => { if (!(lg in lgIdx)) { lgIdx[lg] = lgs.length; lgs.push(lg); } return lgIdx[lg]; };
const out = [];
G.forEach((q) => {
  if (!q.dob) return;
  const snaps = [];
  for (let k = 1; k <= 6; k++) {
    const yr = q.year + k - 1, S = yr * 10000 + yr + 1, car = q.car.filter((s) => s[0] <= S);
    const cgp = car.filter((s) => s[1] === 'NHL').reduce((a, s) => a + s[3], 0);
    if (cgp >= 100) break;   // a 100-game NHL goalie by then: no longer a prospect
    DP.meta.seasonId = S;
    const gf = E.goalieForm(car);
    if (!gf) continue;
    const now = car.filter((s) => s[0] === S).sort((a, b) => b[3] - a[3])[0];
    snaps.push([k, r1(E.ageOn(q.dob, (yr + 1) + '-01-01')), r2(gf.score), Math.round(gf.games), r2(gf.pro), li(now ? now[1] : ''), cgp]);
  }
  DP.meta.seasonId = S0;
  if (!snaps.length) return;
  // NHL save % through 2025-26, the same span as the career games (the landing pages also hold this season's lines)
  const nhl = q.car.filter((s) => s[0] <= 20252026 && s[1] === 'NHL' && s[3] > 0 && s[6] > 0.5), gp = nhl.reduce((a, s) => a + s[3], 0);
  const sv = gp ? Math.round(1000 * nhl.reduce((a, s) => a + s[3] * s[6], 0) / gp) / 1000 : null;
  out.push([q.name, q.year, q.ov, q.cgp || 0, sv, snaps, q.id]);
});

// ---- the matching (the same as DP.gcompsFor in pages-comps.js): one snapshot per past goalie, the nearest
const UND = 230;
function near(cur, pool, W, K) {
  const sq = (x) => x * x, all = [];
  pool.forEach((q) => {
    let bd = null;
    const dq = sq((Math.log(q[2] || UND) - Math.log(cur.ov || UND)) / W.ov);
    q[5].forEach((sn) => {
      const d = dq + sq((sn[1] - cur.age) / W.age) + sq((sn[2] - cur.score) / W.sc) + sq((Math.log(1 + sn[3]) - Math.log(1 + cur.games)) / W.gm) +
        sq((sn[4] - cur.pro) / W.pro) + sq((Math.log(1 + sn[6]) - Math.log(1 + cur.cgp)) / W.cg);
      if (bd === null || d < bd) bd = d;
    });
    all.push({ d: bd, q });
  });
  all.sort((a, b) => a.d - b.d);
  return all.slice(0, K);
}
function backtest(W, K, m) {
  let llc = 0, lls = 0, llm = 0, n = 0;
  out.forEach((q) => q[5].filter((sn) => sn[0] <= 2).forEach((sn) => {
    const y = q[3] >= 100 ? 1 : 0, pool = out.filter((x) => x[1] !== q[1]);
    const nb = near({ ov: q[2], age: sn[1], score: sn[2], games: sn[3], pro: sn[4], cgp: sn[6] }, pool, W, K);
    const hit = nb.filter((x) => x.q[3] >= 100).length, prior = E.pNHLG(q[2]);
    const pc = (hit + m * prior) / (K + m);
    const pm = E.goalieOdds(q[2], { score: sn[2], rel: Math.min(1, sn[3] / 40), pro: sn[4] });
    const L = (p) => { p = Math.min(0.995, Math.max(0.005, p)); return y ? Math.log(p) : Math.log(1 - p); };
    llc += L(pc); lls += L(prior); llm += L(pm); n++;
  }));
  return { n, comps: llc, slot: lls, model: llm };
}
const W0 = { ov: 0.35, age: 1.0, sc: 0.35, gm: 0.7, pro: 0.35, cg: 1.0 };   // the best of the --check weightings (2026-12-12)
if (process.argv.includes('--check')) {
  [[W0, 20, 4], [Object.assign({}, W0, { ov: 0.5, sc: 0.5 }), 20, 4], [Object.assign({}, W0, { ov: 0.5 }), 20, 4], [Object.assign({}, W0, { sc: 0.5 }), 20, 4], [Object.assign({}, W0, { age: 0.7 }), 20, 4], [W0, 30, 4], [W0, 20, 8]].forEach(([W, K, m]) => {
    const r = backtest(W, K, m);
    console.log(JSON.stringify(W), 'K', K, 'm', m, '| snapshots', r.n, '| log-lik: comps', r.comps.toFixed(1), ' slot only', r.slot.toFixed(1), ' model (in-sample fit)', r.model.toFixed(1));
  });
  process.exit(0);
}
const doc = {
  v: 1, built: new Date().toISOString().slice(0, 10), drafts: [2005, 2016], careerThrough: '2025-26', W: W0, K: 20, undrafted: UND,
  note: 'Goalie draft picks 2005-2016 as the prospect model saw them after each of their first six seasons after the draft (age on Jan 1, save % vs league bases as E.goalieForm scores it, evidence games, pro-league share, main league that season, NHL games then), and what they became (career NHL games through 2025-26, NHL save % weighted by games). Source: NHL.com player pages (api-web landing).',
  fields: ['name', 'draftYear', 'overall', 'careerGP', 'nhlSvPct', 'snaps: [seasonAfterDraft, age, svScore, evidenceGames, proShare, leagueIdx, nhlGPthen]', 'nhlId (a re-drafted goalie has two rows: the page keeps his nearer one)'],
  lgs, g: out
};
const txt = 'window.DP = window.DP || {}; DP.gcomps = ' + JSON.stringify(doc) + ';\n';
fs.writeFileSync(path.join(ROOT, 'data', 'gcomps.js'), txt);
const bt = backtest(W0, 20, 4);
console.log(`${out.length} goalies, ${out.reduce((a, q) => a + q[5].length, 0)} snapshots, ${lgs.length} leagues, ${(txt.length / 1024).toFixed(0)} KB -> data/gcomps.js`);
console.log(`check (k = 1, 2; other draft classes only): log-lik comps ${bt.comps.toFixed(1)}, slot only ${bt.slot.toFixed(1)}, model ${bt.model.toFixed(1)} (n ${bt.n})`);
