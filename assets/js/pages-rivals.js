/* Dynasty Puck HQ - Rivalries: two teams side by side (pages-tape.js) and the all-play head-to-head matrix (each team's
   weekly category totals against every other team's, every week played: who has whose number). Also the standings race chart
   (every team's place week by week), drawn on Standings and My Page.
   Everything comes from the real weekly results (E.history()). */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, esc = U.esc;
  DP.pages = DP.pages || {};

  function weeksPlayed() { var H = DP.E.history(); return { H: H, W: H.weeks.filter(function (w) { return w.games && w.games.length; }) }; }

  // place after each week for every team (from the weekly results, Fantrax's official scores where on file, like The Weekly)
  DP.raceData = function () {
    var X = weeksPlayed(), E = DP.E;
    var place = {}; E.teams.forEach(function (t) { place[t] = []; });
    X.W.forEach(function (w) { var S = DP._weekly.standingsAfter(X.H, w.n); E.teams.forEach(function (t) { place[t].push(S.by[t].rank); }); });
    return { weeks: X.W.map(function (w) { return w.n; }), place: place };
  };
  DP.bumpChart = function (me, w) {   // w = the room it has (default: a card as wide as the page)
    var R = DP.raceData(), E = DP.E, n = R.weeks.length, nT = E.teams.length;
    if (n < 2) return '<p class="muted small">The race chart starts after week 2.</p>';
    var W = w ? Math.max(270, Math.round(w)) : DP.C.full(), ph = W < 400, H = ph ? 340 : 420, padL = ph ? 24 : 34, padR = ph ? 62 : 176, padT = 14, padB = 26, every = ph ? Math.ceil(n * 26 / (W - padL - padR)) : 1;
    var px = function (i) { return padL + i / (n - 1) * (W - padL - padR); }, py = function (r) { return padT + (r - 1) / (nT - 1) * (H - padT - padB); };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="bump" role="img" aria-label="Standings place by week, every team">';
    for (var r = 1; r <= nT; r++) s += '<text class="axis" x="' + (padL - 8) + '" y="' + (py(r) + 4) + '" text-anchor="end">' + r + '</text>';
    var po = (DP.meta.playoffs || {}).teams || 8;
    s += '<line class="gridl" x1="' + padL + '" x2="' + (W - padR) + '" y1="' + ((py(po) + py(po + 1)) / 2) + '" y2="' + ((py(po) + py(po + 1)) / 2) + '" stroke-dasharray="5 4"/>';
    R.weeks.forEach(function (wn, i) { if ((n - 1 - i) % every) return; s += '<text class="axis" x="' + px(i) + '" y="' + (H - 6) + '" text-anchor="middle">W' + wn + '</text>'; });
    // my team last, so it is drawn on top
    E.teams.slice().sort(function (a, b) { return (a === me) - (b === me); }).forEach(function (t) {
      var col = U.teamColor(t), pl = R.place[t], d = pl.map(function (rk, i) { return (i ? 'L' : 'M') + px(i).toFixed(1) + ',' + py(rk).toFixed(1); }).join('');
      var tip = '<div class="tv">' + esc(U.teamName(t)) + '</div><div class="tl">' + pl.map(function (rk, i) { return 'W' + R.weeks[i] + ' ' + U.ord(rk); }).join(' · ') + '</div>';
      s += '<g class="bl' + (t === me ? ' me' : '') + '" data-tip="' + esc(tip) + '"><path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="' + (t === me ? 3.5 : 2) + '" stroke-linejoin="round" stroke-linecap="round"/>' +
        pl.map(function (rk, i) { return '<circle cx="' + px(i).toFixed(1) + '" cy="' + py(rk).toFixed(1) + '" r="' + (t === me ? 4.5 : 3) + '" fill="' + col + '"/>'; }).join('') +
        '<text x="' + (W - padR + 10) + '" y="' + (py(pl[n - 1]) + 4) + '" class="bl-l">' + esc(U.ord(pl[n - 1]) + ' ' + (ph ? U.teamAbbr(t) : trunc(U.teamName(t), 22))) + '</text></g>';
    });
    return '<div class="chart">' + s + '</svg></div>';
  };
  function trunc(x, k) { x = String(x); return x.length > k ? x.slice(0, k - 1) + '…' : x; }

  // the four teams that beat me most often and the four I beat most often, on the right side of even only: Wags8210 stood under "Whose number you
  // have" at 74-89, and the league's best team was told that four teams it beats had its number. opp: every other team, the hardest first
  DP.whoseNumber = function (me) {
    var M = DP.allPlayH2H().M[me], opp = DP.E.teams.filter(function (t) { return t !== me; }).map(function (t) { return { t: t, c: M[t] }; }).sort(function (a, b) { return a.c.pct - b.c.pct; });
    return { opp: opp, foe: opp.filter(function (x) { return x.c.pct < 0.5; }).slice(0, 4), own: opp.filter(function (x) { return x.c.pct > 0.5; }).slice(-4).reverse() };
  };
  // all-play head to head: for each pair, every week played, each team's 15 category totals against the other's
  DP.allPlayH2H = function () {
    var X = weeksPlayed(), E = DP.E, T = E.teams, M = {};
    T.forEach(function (a) { M[a] = {}; T.forEach(function (b) { if (a !== b) M[a][b] = { W: 0, L: 0, T: 0, wk: [0, 0, 0] }; }); });
    X.W.forEach(function (w) {
      T.forEach(function (a) {
        T.forEach(function (b) {
          if (a >= b) return;
          var r = E.catResults(w.vec[a], w.vec[b]), x = [0, 0, 0, 0];   // W, L, T, lost by both (goalie minimum)
          r.forEach(function (v) { if (v === 1) x[0]++; else if (v === -1) x[1]++; else if (v === 0) x[2]++; else x[3]++; });
          var A = M[a][b], B = M[b][a];
          A.W += x[0]; A.L += x[1] + x[3]; A.T += x[2]; B.W += x[1]; B.L += x[0] + x[3]; B.T += x[2];
          var k = x[0] > x[1] ? 0 : x[0] < x[1] ? 1 : 2; A.wk[k]++; B.wk[k === 2 ? 2 : 1 - k]++;
        });
      });
    });
    T.forEach(function (a) { T.forEach(function (b) { if (a !== b) { var c = M[a][b], n = c.W + c.L + c.T; c.pct = n ? (c.W + c.T / 2) / n : null; } }); });
    // the meetings that really happened
    var real = []; X.W.forEach(function (w) { w.games.forEach(function (g) { real.push({ n: w.n, a: g.a, b: g.b, sa: g.sa, sb: g.sb }); }); });
    return { M: M, weeks: X.W.length, real: real };
  };

  DP.pages.rivals = {
    title: 'Rivalries',
    render: function (el, hsh) {
      var E = DP.E, me = DP.state.team, A = DP.allPlayH2H(), T = E.teams, q = (hsh && hsh.q) || {}, pr = DP.tapePair(q);
      var h = '<div class="page-head"><h1>' + DP.pageHead('rivals') + '</h1><p class="sub">Any two teams side by side, and which teams have each other\'s number, over the weeks of ' + DP.sy(0) + ' so far. All-play = as if two teams had met every week: their real category totals compared, whoever they really played.</p></div><details class="card fold" id="rv-all"' + (q.view === 'all' ? ' open' : '') + '><summary><h2>Who has whose number <span class="small muted">' + (me ? 'yours, and ' : '') + 'every pair at once</span></h2></summary>';
      if (!A.weeks) h += '<div class="callout">This starts after week 1.</div>';
      else {
      if (me) {
        var N = DP.whoseNumber(me);
        var row = function (x) { return '<li>' + U.teamChip(x.t, { link: 1 }) + '<span class="u-right nw small muted" style="text-align:right"><a href="' + U.hash('rivals', null, { a: me, b: x.t }) + '" title="Side by side"><b class="num ' + (x.c.pct >= 0.5 ? 'good' : 'bad') + '">' + x.c.W + '-' + x.c.L + '-' + x.c.T + '</b></a><br>' + x.c.wk[0] + '-' + x.c.wk[1] + '-' + x.c.wk[2] + ' in weeks</span></li>'; };
        var side = function (ti, l, hint, near, none) { return '<div><h3>' + U.teamBadge(me) + ' ' + ti + '</h3><div class="hint">' + (l.length ? hint : none) + '</div><ul class="list-plain">' + (l.length ? l : near).map(row).join('') + '</ul></div>'; };
        h += '<div class="u-mb grid g2">' + side('Who has your number', N.foe, 'Your weekly totals vs theirs, every week played: the teams you\'d lose to most.', N.opp.slice(0, 3), 'Nobody: your weekly totals hold their own against every team\'s, every week played. The closest:') +
          side('Whose number you have', N.own, 'The teams you\'d beat most often.', N.opp.slice(-3).reverse(), 'Nobody\'s so far: no team loses more categories to your totals than it wins. The closest:') + '</div>';
      }
      // the matrix
      var order = T.slice().sort(function (a, b) { var s = function (t) { return E.sum(T.filter(function (u) { return u !== t; }).map(function (u) { return A.M[t][u].pct; })); }; return s(b) - s(a); });
      h += '<div><h3>Every pair: all-play head-to-head</h3><div class="hint">Row team\'s category record against the column team over every week played (W-L in the tooltip). ' + U.hue('Green') + ' = the row team wins that pairing; ' + U.hue('red') + ' = it loses. Teams ordered by overall all-play record.</div><div class="tbl-wrap"><table class="t heat h2hmx"><thead><tr><th><span class="sr-only">Team</span></th>' +
        order.map(function (t) { return '<th class="c" title="' + esc(U.teamName(t)) + '">' + U.teamBadge(t, 'sm') + '</th>'; }).join('') + '</tr></thead><tbody>' +
        order.map(function (a) {
          return '<tr class="' + (a === me ? 'mine' : '') + '"><td>' + U.teamChip(a, { link: 1 }) + '</td>' + order.map(function (b) {
            if (a === b) return '<td class="hc self"></td>';
            var c = A.M[a][b], x = c.pct, col = U.tint(x >= 0.5 ? 'good' : 'bad', Math.round(Math.min(1, Math.abs(x - 0.5) * 2.6) * 55));
            return '<td class="hc" style="background:' + col + '" data-tip="' + esc('<div class="tv">' + U.teamName(a) + ' vs ' + U.teamName(b) + '</div><div class="tl">' + c.W + '-' + c.L + '-' + c.T + ' in categories · weeks ' + c.wk[0] + '-' + c.wk[1] + '-' + c.wk[2] + '</div>') + '">' + Math.round(x * 100) + '</td>';
          }).join('') + '</tr>';
        }).join('') + '</tbody></table></div><p class="small muted">Cell = category win % (ties count half). Built from each week\'s locked-lineup totals; ties and goalie-minimum rules as in the real scoring.</p></div>';
      }
      el.innerHTML = h + '</details><div class="u-mt" id="rv-two"></div>';
      DP.tapeView(U.qs('#rv-two', el), pr[0], pr[1]);
    }
  };
})();
