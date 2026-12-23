/* Dynasty Puck HQ - the 32 NHL clubs' records and team stats (data/nhlteams.js from tools/research/nhl_teams.py, NHL
   standings + stats API, nightly), loaded when a player's page asks for his club's line. The NHL Standings page that
   listed them all is put away: parked/nhlteams.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};

  var wait = null;
  DP.loadNhlTeams = function (done) {
    if (DP.nhlteams) return done(DP.nhlteams);
    if (wait) { wait.push(done); return; }
    wait = [done];
    var end = function () { var w = wait || []; wait = null; w.forEach(function (f) { f(DP.nhlteams || null); }); };
    var s = document.createElement('script');
    s.src = 'data/nhlteams.js?v=' + encodeURIComponent((DP.meta && DP.meta.built) || '');
    s.onload = end; s.onerror = end;
    document.head.appendChild(s);
  };
})();
