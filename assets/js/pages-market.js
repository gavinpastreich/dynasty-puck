/* Dynasty Puck HQ - Fantrax ADP on player pages and My Page: our league's categories vs the Fantrax market (the page
   that listed everybody is put away: parked/adp.js). p.adp = Fantrax average draft position
   across Fantrax NHL drafts this season (public API getAdp, nightly; only players drafted on average before pick 280).
   Within that drafted pool, every player gets a Fantrax rank (by ADP) and our rank (by 2026-27 projected WAR, the
   category wins above replacement our 15 categories give him). Gap = Fantrax rank - our rank: positive = our categories
   like him more than the typical Fantrax drafter does. "Why" = the categories where he stands out most against the pool
   (z-score of his WAR in that category). ADP is what drafters paid before the season (a redraft price, one season);
   our rank uses the current projection, so part of a gap is the season so far. A market signal, not a model input. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var BIG = 30;

  DP.marketData = function () {
    var E = DP.E; if (DP._mk && DP._mk.v === E.version) return DP._mk.d;
    var pool = E.P.filter(function (p) { return p.adp > 0 && p.war && p.r; });
    if (!pool.length) return { rows: [], n: 0 };
    var byAdp = pool.slice().sort(function (a, b) { return a.adp - b.adp; }), byWar = pool.slice().sort(function (a, b) { return b.WAR - a.WAR; });
    var aR = {}, wR = {}; byAdp.forEach(function (p, i) { aR[p.id] = i + 1; }); byWar.forEach(function (p, i) { wR[p.id] = i + 1; });
    // per-category mean and sd over the pool (skaters and goalies separately: each only plays its own categories)
    var stat = {};
    ['S', 'G'].forEach(function (g) {
      var grp = pool.filter(function (p) { return (g === 'G') === !!p.G; }); stat[g] = {};
      E.CATS.forEach(function (c) {
        var v = grp.map(function (p) { return p.war[c.k] || 0; }), m = v.length ? E.sum(v) / v.length : 0;
        var sd = v.length > 1 ? Math.sqrt(E.sum(v.map(function (x) { return (x - m) * (x - m); })) / (v.length - 1)) : 0;
        stat[g][c.k] = { m: m, sd: sd };
      });
    });
    var rows = pool.map(function (p) {
      var st = stat[p.G ? 'G' : 'S'], z = E.CATS.filter(function (c) { return st[c.k].sd > 1e-9 && (c.grp === 'G') === !!p.G; }).map(function (c) { return { k: c.k, l: c.l, z: ((p.war[c.k] || 0) - st[c.k].m) / st[c.k].sd }; }).sort(function (a, b) { return b.z - a.z; });
      return { p: p, adp: p.adp, aR: aR[p.id], wR: wR[p.id], gap: aR[p.id] - wR[p.id], up: z.slice(0, 2).filter(function (x) { return x.z > 0.5; }), dn: z.slice(-2).reverse().filter(function (x) { return x.z < -0.5; }) };
    });
    DP._mk = { v: E.version, d: { rows: rows, n: pool.length } };
    return DP._mk.d;
  };

  // one line for the player page
  DP.adpLine = function (p) {
    if (!(p && p.adp > 0)) return '';
    var D = DP.marketData(), r = D.rows.filter(function (x) { return x.p === p; })[0]; if (!r) return '';
    return '<p class="u-mts small"><b>' + ui.icon('tag') + ' Fantrax ADP</b>: ' + U.fmt(p.adp, 1) + ' (#' + r.aR + ' of ' + D.n + ' drafted) · our categories rank him #' + r.wR + (Math.abs(r.gap) >= BIG ? ' <span class="' + (r.gap > 0 ? 'good' : 'bad') + '">' + (r.gap > 0 ? 'we like him more' : 'drafters like him more') + '</span>' : '') + '</p>';
  };
})();
