/* Dynasty Puck HQ - the 32 NHL clubs' records and team stats (data/nhlteams.js from tools/research/nhl_teams.py, NHL
   standings + stats API, nightly), loaded when a player's page asks for his club's line. The NHL Standings page that
   listed them all is put away: parked/nhlteams.js. */
(function () {
  'use strict';
  var DP = window.DP;
  DP.pages = DP.pages || {};

  var wait = null;
  DP.loadNhlTeams = function (done) {
    if (DP.nhlteams && +DP.nhlteams.season === +DP.meta.seasonId) return done(DP.nhlteams);
    if (wait) { wait.push(done); return; }
    wait = [done];
    var end = function () { var w = wait || [], N = DP.nhlteams; wait = null; w.forEach(function (f) { f(N && +N.season === +DP.meta.seasonId ? N : null); }); };   // (last season's table until the new one has games: none)
    var s = document.createElement('script');
    s.src = 'data/nhlteams.js?v=' + encodeURIComponent((DP.meta && DP.meta.built) || '');
    s.onload = end; s.onerror = end;
    document.head.appendChild(s);
  };
})();
