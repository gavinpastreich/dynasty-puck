/* Model breaks, shared by tools/value_history.js (Market Movers) and tools/prospect_radar.js (Prospect Radar).

   Projection-model changes in the data build (tools/build_data.py, not engine.js) move many values on the night they
   ship, and old nights can't be rebuilt with the new build. So every number on a page's trend (Market Movers: dynasty
   value and WAR; Prospect Radar: stock) before a break is shifted by that player's step from the night before the
   break to the break night: the lines stay continuous and the change is booked to the model, not to the player (that
   one night's real news goes with it). Both nights around a break survive thinning, each history.json keeps the raw
   numbers, and both pages show the break's note when it falls inside the window being compared.

   A change that waits on staging can't know its date yet: it has a `key` and `on(league)` (is it in this build's data?)
   instead of a date. The first nightly whose data has it is its date, kept in raw/<season>/values/model_breaks.json from
   then on (keep()). Going back to the older model: delete that file (docs/GO_LIVE.md). Test: check_why.js. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const LIST = [
  { date: '2026-12-12', note: 'Projection update: availability from recent weeks and tonight\'s lineup; takeaways, shots, blocks and goalie save % on this season\'s level; every category\'s rest-of-season rate pulled toward the average by how much it regressed in testing; Corsi from mostly last season' },
  // ROS_ICE in tools/build_data.py (docs/wip/model-changes.md)
  { key: 'ice', on: (L) => !!(L.ros && L.ros.ice), note: 'Projection update: points, goals, assists, shots, special-teams points and takeaways pulled toward players with the same ice time instead of the league average' },
  // ROS_K_NEW in tools/build_data.py
  { key: 'knew', on: (L) => !!(L.ros && L.ros.kNew), note: 'Projection update: the preseason projection counts for less for skaters with under 120 NHL games in the last three seasons' },
  // AV_PART in tools/build_data.py
  { key: 'avpart', on: (L) => !!(L.ros && L.ros.avPart), note: 'Projection update: a week that has just begun no longer counts as a whole one in how often a player plays' },
  // ROS_SOG_ATT in tools/build_data.py
  { key: 'sogatt', on: (L) => !!(L.ros && L.ros.sogAtt), note: 'Projection update: shots are projected from all of a skater\'s shot attempts so far, not only the ones on goal' },
];
/** The breaks with a date, given the dates on file ({key: date}) and tonight's data (its DP); new dates go into `known`. */
function dated(known, DP) {
  return LIST.map((b) => {
    if (b.date) return b;
    if (!known[b.key] && DP && DP.league && DP.meta && b.on(DP.league)) known[b.key] = String(DP.meta.built).slice(0, 10);
    return known[b.key] ? { date: known[b.key], note: b.note } : null;
  }).filter(Boolean).sort((a, b) => (a.date < b.date ? -1 : 1)).reduce((L, b) => {   // two that go live on one night are one step
    const w = L[L.length - 1];
    if (w && w.date === b.date) L[L.length - 1] = { date: b.date, note: w.note + '; ' + b.note.replace(/^Projection update: /, '') };
    else L.push(b);
    return L;
  }, []);
}
const ROOT = path.join(__dirname, '..'), cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'league.json'), 'utf8'));
const FILE = path.join(ROOT, ...(cfg.rawFolder || 'raw/2026-27').split('/'), 'values', 'model_breaks.json');
let known = {}, DP = null;
try { known = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { /* none yet */ }
const was = JSON.stringify(known);
if (LIST.some((b) => b.key && !known[b.key])) try { const w = {}; w.window = w; vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'data', 'league.js'), 'utf8'), w); DP = w.DP; } catch (e) { /* no build: no new date */ }
module.exports = dated(known, DP);
module.exports.dated = dated;
/** The nightly's two scripts call this: a date found tonight is kept (a check that only reads them writes nothing). */
module.exports.keep = () => { if (JSON.stringify(known) !== was) { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(known, null, 1) + '\n'); } };
