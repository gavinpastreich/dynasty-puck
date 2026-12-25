/* Dynasty Puck HQ - "Your picks", the first card of the Draft Center: each pick a team owns in the next league draft, where it should
   fall, what it is worth and who is likely still there; the later years in a closed line under it. Nothing new is worked out: the
   order and the share of drafts a player is still there come from the 300 mock drafts the page runs for its "League pick" column
   (DP.mockProjection), the range and the average from the season simulation (E.slotDist, E.pickOverall: the "~#9" in trades), the worth from E.pickValue, as on Draft Picks.
   The place named is the average (DP.pickAt), as on Draft Picks and the Dashboard; until December 24 it was the place in the mock draft's order, one pick off now and then.
     DP.yourPicks.list(t)        [{ pk, i: place in the order (0 = first), lo, hi: 80% range of the slot, v }] in the next draft
     DP.yourPicks.there(P, i)    [{ x: prospect, s: share of the mock drafts in which he is still there at that pick }], best value first
   Test: tools/test/check_draft.js, tools/test/makeroom_check.js */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, M = DP.yourPicks = {};

  M.range = function (orig) {
    var d = DP.E.slotDist(orig), c = 0, lo = null, hi = null; if (!d) return null;
    d.forEach(function (p, k) { c += p; if (lo === null && c >= 0.1) lo = k + 1; if (hi === null && c >= 0.9) hi = k + 1; });
    return { lo: lo, hi: hi === null ? d.length : hi };
  };
  M.list = function (t) {
    var E = DP.E, out = [];
    DP._mock.order().forEach(function (o, i) {
      if (o.owner !== t) return;
      var pk = E.pickByKey((E.Y0 + 1) + '-' + o.r + '-' + o.orig), r = M.range(o.orig) || {};
      out.push({ pk: pk, i: i, lo: r.lo, hi: r.hi, v: E.pickValue(pk) });
    });
    return out;
  };
  M.there = function (P, i) {
    return P.pool.map(function (x) { var a = (P.by[x.key] || {}).at || [], n = 0; while (n < a.length && a[n] <= i) n++; return { x: x, s: 1 - n / P.N }; });
  };

  function names(L) { return L.map(function (o) { return '<span class="nw"><a class="plink" href="' + esc(o.x.href) + '">' + esc(o.x.name) + '</a> <span class="faint">' + esc(o.x.pos) + '</span> ' + U.odds(o.s) + '</span>'; }).join(', '); }
  M.html = function (t) {
    var E = DP.E, L = M.list(t), own = t === DP.state.team, n = E.teams.length, late = E.picksOf(t).filter(function (k) { return k.year > E.Y0 + 1; }), ys = U.uniq(late.map(function (k) { return k.year; })).sort(), set = E.seasonOver(), open = L.length && !L[0].lo;   // (open: the auction is still to come, so nobody knows who finishes last)
    var from = function (k) { return k.orig === t ? '' : ' from ' + esc(U.teamName(k.orig)); }, gone = (DP.league.picks || []).filter(function (k) { return k.year === E.Y0 + 1 && k.orig === t && k.owner !== t; }).sort(function (a, b) { return a.round - b.round; });
    // (the mock draft stands above the picks: under them it was below the first screen)
    var mock = '<p class="small"><a class="btn sm" id="dc-mock" href="#/mock">' + ui.icon('mock') + ' Try a mock draft</a></p>', h = '<div class="u-mb card" id="dc-mine"><h2>' + (own ? 'Your picks' : 'The picks of ' + esc(U.teamName(t))) + '</h2>';
    if (!L.length) h += '<p>' + (own ? 'You have' : 'This team has') + ' no pick in the ' + DP.yr(1) + ' draft' + (gone.length ? ': ' + gone.map(function (k) { return 'round ' + k.round + ' went to ' + esc(U.teamName(k.owner)); }).join(', ') : '') + '.</p>' + mock;
    else h += '<div class="hint">Where each one ' + (set ? 'falls' : 'should fall') + ' in the ' + DP.yr(1) + ' draft, what it is worth, and how often a prospect was still there in 300 mock drafts.' + (open ? ' The order can be told once the ' + DP.sy(0) + ' auction has filled the rosters; until then a pick counts as one in the middle of its round.' : '') + '</div>' + mock + '<ul class="list-plain mr">' + L.map(function (o) {
      return '<li><div class="mr-p"><b>' + (open ? 'Round ' + o.pk.round : (o.lo && o.lo !== o.hi ? 'About ' : 'Pick ') + DP.pickAt(o.pk)) + '</b><div class="small muted">' + (open ? (from(o.pk) ? 'F' + from(o.pk).slice(2) + '.' : (own ? 'Your own.' : 'Its own.')) : 'Round ' + o.pk.round + from(o.pk) + '. ') + (o.lo && o.lo !== o.hi ? 'Likely ' + DP.pickLabel((o.pk.round - 1) * n + o.lo) + ' to ' + DP.pickLabel((o.pk.round - 1) * n + o.hi) + '.' : set ? 'The order is set.' : '') + '</div></div>' +
        '<div class="mr-x"><span title="Expected dynasty value of the prospect taken there, as on Draft Picks and in trades">Worth <b>' + U.fmt(o.v, 1) + '</b></span>' + (open ? '' : '<div class="small" data-pk="' + o.i + '"><span class="muted">Running the mock drafts…</span></div>') + '</div></li>'; }).join('') + '</ul>';
    if (late.length) h += '<details class="fine"><summary>Later years: ' + late.length + (late.length === 1 ? ' pick' : ' picks') + ', worth ' + U.fmt(E.sum(late.map(function (k) { return E.pickValue(k); })), 1) + (late.length === 1 ? '' : ' in all') + '</summary>' + ys.map(function (y) {
      return '<p><b>' + y + '</b> ' + late.filter(function (k) { return k.year === y; }).sort(function (a, b) { return a.round - b.round || E.pickOverall(a) - E.pickOverall(b); }).map(function (k) { return '<span class="nw">R' + k.round + from(k) + ' <span class="faint">(' + U.fmt(E.pickValue(k), 1) + ')</span></span>'; }).join(', ') + '</p>'; }).join('') + '</details>';
    return h + '<p class="small u-mb0"><a class="nw" href="#/picks">Who owns every pick →</a></p></div>';
  };
  // the names, once the mock drafts are run
  M.fill = function (box, P) {
    U.qsa('#dc-mine [data-pk]', box).forEach(function (el) {
      var L = M.there(P, +el.dataset.pk), sure = L.filter(function (o) { return o.s >= 0.5; }).slice(0, 3), top = sure.length ? sure[0].x.v : 0, luck = L.filter(function (o) { return o.s >= 0.1 && o.s < 0.5 && o.x.v >= top; }).slice(-2);
      el.innerHTML = (sure.length ? 'Likely still there: ' + names(sure) : 'Nobody is there in half of them') + (luck.length ? '<br><span class="muted">With some luck: ' + names(luck) + '</span>' : '');
    });
  };
})();
