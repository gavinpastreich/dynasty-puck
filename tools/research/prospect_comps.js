// Prospect comps: every 2005-2016 skater draft pick (tools/research/nhle_backtest.json.gz, from nhle_backtest.py) as
// the prospect model saw him at the end of each of his first six seasons after the draft: age, the model's
// age-adjusted NHL-equivalent scoring (E.nhleBlend: this season and last), how much evidence that is, his main league
// and his NHL games so far. Plus what he became (draft_slot.py's outcomes: career NHL GP through 2025-26, peak points
// per 82 at peak ages, scaled to 2023-26 scoring). Writes data/pcomps.js (DP.pcomps), read by the player page and the
// Prospect Radar to list the past prospects most like a current one. Rebuild by hand after a change to the NHLe
// factors or E.nhleBlend:
//   python tools/research/draft_slot.py --json /tmp/draft_slot.json
//   python tools/research/nhle_backtest.py /tmp/draft_slot.json
//   node tools/research/prospect_comps.js
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib');
const ROOT = path.join(__dirname, '..', '..');
global.window = global; global.self = global;
for (const f of ['data/league.js', 'data/prospects.js', 'assets/js/engine.js']) vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });
const E = DP.E; E.init();
const picks = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'nhle_backtest.json.gz'))).toString());
const SEASON0 = DP.meta.seasonId;
const r1 = (x) => Math.round(x * 10) / 10;
// careers ended by death, not by how they played: left out of the comps so they don't read as busts (Alexei Cherepanov
// died in a KHL game in 2008; Vitaly Anikeyenko, Alexander Vasyunov and Daniil Sobchenko in the 2011 Lokomotiv
// Yaroslavl plane crash). Four of 2,551 picks: the draft-slot and career-age tables keep them (no visible effect).
const ENDED = new Set([8474193, 8471732, 8473605, 8476318]);

const lgs = [], lgIdx = {};
const li = (lg) => { if (!(lg in lgIdx)) { lgIdx[lg] = lgs.length; lgs.push(lg); } return lgIdx[lg]; };
const out = [];
let nSnap = 0;
picks.forEach((q) => {
  if (!q.dob || (q.slot !== 'F' && q.slot !== 'D') || ENDED.has(q.id)) return;
  const snaps = [];
  for (let k = 1; k <= 6; k++) {
    const yr = q.year + k - 1, S = yr * 10000 + yr + 1;
    const car = q.car.filter((s) => s[0] <= S);
    const cgp = car.filter((s) => s[1] === 'NHL').reduce((a, s) => a + s[3], 0);
    if (cgp >= 200) break;   // an NHL regular by then: no longer a prospect
    DP.meta.seasonId = S;
    const age = E.ageOn(q.dob, (yr + 1) + '-01-01');
    const bl = E.nhleBlend(car, q.dob, age);
    if (!bl || !(bl.peak > 0)) continue;
    // this season's main league (E.nhleBlend lists seasons by how far back, this season first); the season before only
    // when he has no counted line this season
    const last = bl.seasons.find((x) => x.back === 0) || bl.seasons[0];
    snaps.push([k, r1(age), r1(bl.peak), Math.round(bl.n), li(last.lg), cgp]);
  }
  DP.meta.seasonId = SEASON0;
  if (!snaps.length) return;
  nSnap += snaps.length;
  out.push([q.name, q.slot, q.year, q.ov, q.cgp || 0, q.peak_gp >= 82 && q.peak82 > 0 ? r1(q.peak82) : null, snaps, q.id]);
});
const doc = {
  v: 1, built: new Date().toISOString().slice(0, 10), drafts: [2005, 2016], careerThrough: '2025-26',
  note: 'Skater draft picks 2005-2016 as the prospect model saw them after each of their first six seasons after the draft (age on Jan 1, NHL-equivalent points per 82 age-adjusted from this season and last, evidence games, main league, NHL games so far), and what they became: career NHL games through 2025-26 and peak points per 82 at ages 24-28 (F) / 25-29 (D), scaled to 2023-26 scoring (null: under 82 games at those ages). tools/research/prospect_comps.js',
  fields: ['name', 'pos', 'draftYear', 'overall', 'careerGP', 'peakPts82', 'snaps: [seasonAfterDraft, age, nhlePeak, evidenceGames, leagueIdx, nhlGPthen]', 'nhlId (a re-drafted player has two rows: the page keeps his nearer one)'],
  lgs, p: out
};
const txt = 'window.DP = window.DP || {}; DP.pcomps = ' + JSON.stringify(doc) + ';\n';
fs.writeFileSync(path.join(ROOT, 'data', 'pcomps.js'), txt);
console.log(`${out.length} players, ${nSnap} snapshots, ${lgs.length} leagues, ${(txt.length / 1024).toFixed(0)} KB -> data/pcomps.js`);
