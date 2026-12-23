/* Model breaks, shared by tools/value_history.js (Market Movers) and tools/prospect_radar.js (Prospect Radar).

   Projection-model changes in the data build (tools/build_data.py, not engine.js) move many values on the night they
   ship, and old nights can't be rebuilt with the new build. So every number on a page's trend (Market Movers: dynasty
   value and WAR; Prospect Radar: stock) before a break is shifted by that player's step from the night before the
   break to the break night: the lines stay continuous and the change is booked to the model, not to the player (that
   one night's real news goes with it). Both nights around a break survive thinning, each history.json keeps the raw
   numbers, and both pages show the break's note when it falls inside the window being compared. */
module.exports = [
  { date: '2026-12-12', note: 'Projection update: availability from recent weeks and tonight\'s lineup; takeaways, shots, blocks and goalie save % on this season\'s level; every category\'s rest-of-season rate pulled toward the average by how much it regressed in testing; Corsi from mostly last season' },
  // to add with the date of the first nightly build on main that has ROS_ICE in tools/build_data.py (docs/wip/model-changes.md):
  // { date: 'YYYY-MM-DD', note: 'Projection update: points, goals, assists, shots, special-teams points and takeaways pulled toward players with the same ice time instead of the league average' },
];
