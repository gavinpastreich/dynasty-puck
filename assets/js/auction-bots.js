/* Dynasty Puck auction room: the computer players. The practice room uses them for the 13 other teams; the server, in a test
   auction only (settings.test with settings.bots), for every team nobody has signed in to. They go by the pool's own price
   estimates, each team with its own taste, and play by the same rules as everyone (every move goes through DPA.apply).

     DPA.botStep(S, now, teams, mem, doIt)   at most one move; mem is the caller's own {} between calls; doIt(team, action)
                                             makes the move and answers whether it counted */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./auction-core.js'));
  else if (root.DPA) factory(root.DPA);
})(typeof self !== 'undefined' ? self : this, function (A) {
  'use strict';
  function hash01(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; }
  // what a team would pay for him: HQ's estimate, give or take a quarter, its own taste
  function val(S, t, pid) {
    var p = S.pool[pid], base = p.v || S.settings.minBid;
    return Math.max(S.settings.minBid, Math.round(base * (0.72 + 0.56 * hash01(S.id + t + pid)) / 10) * 10);
  }
  A.botStep = function (S, now, teams, mem, doIt) {
    if (S.status !== 'live' || S.paused || !teams.length || now < (mem.at || 0)) return false;
    // as quick as the clocks ask for: a move every second or so with 2-minute clocks, every few minutes with 24-hour ones
    var pace = Math.max(1, Math.min(120, S.settings.openSecs / 180));
    mem.at = now + (600 + Math.random() * 1400) * pace;
    var did = false, set = S.settings, B = S.teams.filter(function (x) { return teams.indexOf(x.t) >= 0; });
    // a lot that's been up a little while: a team that likes him sets its max (the room bids for it, only as far as it must)
    S.lots.slice().forEach(function (L) {
      if (did) return;
      B.forEach(function (x) {
        if (did || L.by === x.t || now - L.at < (2500 + 9000 * hash01(x.t + L.id)) * pace) return;
        var v = val(S, x.t, L.pid), cur = A.myMax(S, x.t, L.pid), nx = A.nextBid(S, L);
        if (set.maxBid) v = Math.min(v, set.maxBid);
        if (cur >= v || v < nx || A.capFor(S, x.t, L.pid) < nx) return;
        if (hash01(x.t + L.pid + 'w') < 0.55) return;       // not every team wants every player
        did = doIt(x.t, { type: 'max', pid: L.pid, amt: v - v % (set.unit || 1) }) || did;
      });
    });
    if (did) return true;
    // a team that can nominate puts up the best player left (by its own taste), now and then
    if (Math.random() < 0.35) {
      var x = B[Math.floor(Math.random() * B.length)], turn = set.nomMode === 'turns' && S.turn ? S.order[S.turn.i] : null;
      if (turn) x = B.filter(function (y) { return y.t === turn; })[0];   // in turns, only the team on the clock can
      if (x && !A.canNominate(S, x.t, now)) {
        var best = null, bv = -1;
        Object.keys(S.pool).forEach(function (pid) { if (!A.available(S, pid)) return; var v0 = val(S, x.t, pid) * (0.8 + 0.4 * Math.random()); if (v0 > bv) { bv = v0; best = pid; } });
        if (best) return !!doIt(x.t, { type: 'nominate', pid: best, amt: set.minBid });
      }
      // (a full board is no reason to pass: its turn waits until somebody is sold. One player at a time, the computer's teams all
      // passed while he was up, and it was the same manager's turn again and again)
      if (x && turn && !(set.maxLots && S.lots.length >= set.maxLots)) return !!doIt(x.t, { type: 'pass' });
    }
    return false;
  };
  return A.botStep;
});
