/* Dynasty Puck HQ - team dynasty range: each roster's total dynasty value with a floor and a ceiling, built from every
   player's own range (E.dvRange: the 10th and 90th percentile of the model's outcomes). Player outcomes are treated as
   independent: each player's spread below and above his expected value is read as a normal spread (gap / 1.2816,
   separately for the downside and the upside, since prospects are skewed), the variances add up, and the team's 10th
   and 90th percentile are the total ∓ 1.2816 x the combined spread. So a roster with many long shots has a wide range,
   and one built on established players a narrow one. Shown on Contention Windows. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, esc = U.esc;
  var Z = 1.2816;

  DP.teamRange = function (t) {
    var E = DP.E, R = E.rosters[t] || [], v = 0, vlo = 0, vhi = 0, ups = [];
    R.forEach(function (p) {
      var r = E.dvRange(p), dv = p.DV || 0, sl = Math.max(0, dv - r.lo) / Z, sh = Math.max(0, r.hi - dv) / Z;
      v += dv; vlo += sl * sl; vhi += sh * sh; ups.push({ p: p, up: r.hi - dv, lo: r.lo, hi: r.hi });
    });
    ups.sort(function (a, b) { return b.up - a.up; });
    return { t: t, v: v, lo: v - Z * Math.sqrt(vlo), hi: v + Z * Math.sqrt(vhi), n: R.length, top: ups.slice(0, 3) };
  };
})();
