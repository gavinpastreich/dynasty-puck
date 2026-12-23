/* Dynasty Puck HQ - two models built only from the weekly results: schedule luck (a card on the Power Rankings page) and
   Elo (the "Elo ratings" block on My Page; it was a page of its own with the luck table).
   Elo: every team starts at 1500; after each week a team gains K x (its share of the 15 categories - the share Elo
   expected), where expected = 1 / (1 + 10^((opponent - team) / 400)) and a tie counts half. K = 32. Results only: no
   projections, so it shows who has been winning, not who should.
   Schedule luck: the category points a team actually got (W + T/2) minus what its weekly totals would have earned on
   average against the other 13 teams that week (all-play). Positive = a kind schedule, negative = a cruel one. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  var K = 32, START = 1500;
  DP.ELO = { K: K, START: START };

  DP.eloData = function () {
    var E = DP.E, W = E.history().weeks.filter(function (w) { return w.games && w.games.length; }), R = {}, hist = {}, luck = {};
    E.teams.forEach(function (t) { R[t] = START; hist[t] = [START]; luck[t] = { act: 0, exp: 0, wk: [] }; });
    var log = [];
    W.forEach(function (w) {
      var nR = Object.assign({}, R);
      w.games.forEach(function (g) {
        var ea = 1 / (1 + Math.pow(10, (R[g.b] - R[g.a]) / 400)), sa = (g.sa.W + g.sa.T / 2) / E.NC;
        nR[g.a] = R[g.a] + K * (sa - ea); nR[g.b] = R[g.b] + K * ((1 - sa) - (1 - ea));
        log.push({ n: w.n, a: g.a, b: g.b, ea: ea, sa: sa, res: g.sa.W > g.sa.L ? 1 : g.sa.W < g.sa.L ? 0 : 0.5 });
        [[g.a, g.sa], [g.b, g.sb]].forEach(function (x) {
          var t = x[0], act = x[1].W + x[1].T / 2, exp = w.ap && w.ap[t] ? E.sum(w.ap[t]) : act;
          luck[t].act += act; luck[t].exp += exp; luck[t].wk.push({ n: w.n, act: act, exp: exp, d: act - exp });
        });
      });
      R = nR;
      E.teams.forEach(function (t) { hist[t].push(R[t]); });
    });
    var rows = E.teams.map(function (t) { var h = hist[t]; return { t: t, r: R[t], d1: h.length > 1 ? R[t] - h[h.length - 2] : 0, peak: Math.max.apply(null, h), low: Math.min.apply(null, h), luck: luck[t].act - luck[t].exp, act: luck[t].act, exp: luck[t].exp, wk: luck[t].wk }; }).sort(function (a, b) { return b.r - a.r; });
    rows.forEach(function (x, i) { x.rank = i + 1; });
    // how Elo would have called each week before it was played (matchups from week 2 on): favorite = higher rating
    var called = log.filter(function (x) { return x.n > 1 && x.res !== 0.5; }), right = called.filter(function (x) { return (x.ea >= 0.5) === (x.res === 1); }).length;
    return { rows: rows, by: rows.reduce(function (o, r) { o[r.t] = r; return o; }, {}), hist: hist, weeks: W.map(function (w) { return w.n; }), dates: [E.weeks[0].start].concat(W.map(function (w) { return E.weeks[w.n - 1].end; })), called: called.length, right: right, log: log };
  };
  // the card under the Power Rankings, or '' before the first week is in
  DP.luckCard = function () {
    var me = DP.state.team, D = DP.eloData(); if (!D.weeks.length) return '';
    return '<h2>Schedule luck</h2><div class="hint">Who has had a kind schedule: the category points a team got (a tie counts half) minus what the same weekly numbers would have earned against an average opponent, over ' + D.weeks.length + ' weeks.</div><div class="tbl-wrap"><table class="t small"><thead><tr><th>Team</th><th class="num">Got</th><th class="num">Expected</th><th class="num">Luck</th><th>Week by week</th></tr></thead><tbody>' +
      D.rows.slice().sort(function (a, b) { return b.luck - a.luck; }).map(function (r) {
        return '<tr class="' + (r.t === me ? 'mine' : '') + '"><td>' + U.teamChip(r.t, { link: 1 }) + '</td><td class="num">' + U.fmt(r.act, 1) + '</td><td class="num">' + U.fmt(r.exp, 1) + '</td><td class="num"><b>' + ui.delta(r.luck, 1) + '</b></td><td><span class="luckbars">' + r.wk.map(function (x) { var hgt = Math.min(14, Math.abs(x.d) * 3); return '<span class="lb ' + (x.d >= 0 ? 'up' : 'dn') + '" style="height:' + Math.max(1, hgt) + 'px" title="Week ' + x.n + ': got ' + x.act + ', expected ' + U.fmt(x.exp, 1) + ' (' + U.sgn(x.d, 1) + ')"></span>'; }).join('') + '</span></td></tr>';
      }).join('') + '</tbody></table></div>';
  };
})();
