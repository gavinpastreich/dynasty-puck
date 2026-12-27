/* Model breaks, shared by tools/value_history.js (Market Movers) and tools/prospect_radar.js (Prospect Radar).

   Projection-model changes in the data build (tools/build_data.py, not engine.js) move many values on the night they
   ship, and old nights can't be rebuilt with the new build. So every number on a page's trend (Market Movers: dynasty
   value and WAR; Prospect Radar: stock) before a break is shifted by that player's step from the night before the
   break to the break night: the lines stay continuous and the change is booked to the model, not to the player (that
   one night's real news goes with it). Both nights around a break survive thinning, each history.json keeps the raw
   numbers, and both pages show the break's note when it falls inside the window being compared.

   A change that waits on staging can't know its date yet: it has a `key` and `on(league)` (is it in this build's data?)
   instead of a date. The first nightly whose data has it is its date, kept in raw/<season>/values/model_breaks.json from
   then on (keep()). Going back to the older model: delete that file (docs/GO_LIVE.md). Test: check_why.js.

   A change of the formulas (engine.js) needs no shift: every night on file is scored again with it, so it is in nobody's
   change. But a value can stand somewhere else than the day before, and somebody remembers the old one. So such a change
   (RULES) gets a note as well, with the players it moves most (tools/value_history.js updates()). */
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
// the formula changes the league hasn't seen yet. `on`: is it in this engine.js (its switch, docs/MODEL_CHANGES.md); `off`: code that takes it out.
// With all of them off, engine.js values everybody as the old site's did (on the same data, to 0.005). No '; ' inside a note:
// the pages list them one by one. The first four came with the new version (December 26), the last two after it: each gets the date of its own first night
const RULES = [
  { key: 'sho', on: /E\.SHO_COUNT = true/, off: 'DP.E.SHO_COUNT = false;', note: 'Projection update: most weeks neither team has a shutout, so that category counts as level more often and goalies are worth a little less' },
  { key: 'free', on: /E\.FREE_GRAD = true/, off: 'DP.E.FREE_GRAD = false;', note: 'Projection update: a prospect nobody would keep is worth zero, not less, since his team can let him go when he graduates' },
  { key: 'noise', on: /E\.SEASON_NOISE = 0\.06/, off: 'DP.E.SEASON_NOISE = 0.035;', note: 'Projection update: the playoff odds leave more room for trades, pickups and long injuries, so they are a little less sure (this one moves no player\'s value)' },
  { key: 'next', on: /E\.nextShare = function \([^)]*\) \{\s*(?!return null;)\S/, off: 'DP.E.nextShare = function () { return null; };', note: 'Projection update: how often a skater plays in the seasons to come goes mostly by his whole season so far, not by his last few weeks, so one missed game hardly moves them' },
  { key: 'gkeep', on: /E\.G_KEEP = \{[^}]*share: 0?\.\d/, off: 'DP.E.G_KEEP.share = 1;', note: 'Projection update: a goalie\'s later seasons start closer to the average starter, since the best and the worst both come back to the pack' },
  { key: 'short', on: /E\.SHORT = \{/, off: 'DP.E.SHORT = null;', note: 'Projection update: a regular of last season who plays under 20 games in this one keeps later seasons, fewer the older he is' },
];
/** The formula changes in `engine` with a date: [{ date, note, off }], those of one night together. A new one gets tonight's (`day`), into `known`. */
function rules(known, day, engine) {
  const L = [];
  RULES.filter((r) => r.on.test(engine)).forEach((r) => {
    if (!known[r.key] && day) known[r.key] = day;
    if (!known[r.key]) return;
    const w = L.find((x) => x.date === known[r.key]);
    if (w) { w.note += '; ' + r.note.replace(/^Projection update: /, ''); w.off += r.off; } else L.push({ date: known[r.key], note: r.note, off: r.off });
  });
  return L.sort((a, b) => (a.date < b.date ? -1 : 1));
}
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
if (LIST.concat(RULES).some((b) => b.key && !known[b.key])) try { const w = {}; w.window = w; vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'data', 'league.js'), 'utf8'), w); DP = w.DP; } catch (e) { /* no build: no new date */ }
module.exports = dated(known, DP);
module.exports.dated = dated;
module.exports.rules = rules;
module.exports.tonight = rules(known, DP && DP.meta ? String(DP.meta.built).slice(0, 10) : null, fs.readFileSync(path.join(ROOT, 'assets', 'js', 'engine.js'), 'utf8'));
/** The nightly's two scripts call this: a date found tonight is kept (a check that only reads them writes nothing, nor does tools/rescore_staging.sh:
    the preview's night isn't the live site's). */
module.exports.keep = () => { if (!process.env.DP_PREVIEW && JSON.stringify(known) !== was) { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(known, null, 1) + '\n'); } };
