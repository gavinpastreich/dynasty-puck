/* Dynasty Puck HQ - Schedule, "The league's season": every team's 24-week schedule on one screen. Played weeks show the result (W/L/T and
   the category score, from the weekly results); weeks ahead show the projected chance to win (DP.bestOdds: the Weekly
   Preview's own number, both teams' best lineups, 3,000 weeks each). Remaining schedule strength = the average
   projected chance to win the matchups left. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, esc = U.esc;
  DP.pages = DP.pages || {};
  var cache = {};

  var gridKey = function () { return DP.E.version + '|' + ((DP.league.score || {}).asOf || ''); };   // live score changes redraw it
  // one week-ahead matchup's chance to win, the Weekly Preview's (it ran its own 1,000 weeks, a few points off), kept per key
  function odds(n, t, o, key) {
    var key2 = n + '|' + [t, o].sort().join('|');
    if (!cache[key2] || cache[key2].v !== key) {
      var a = [t, o].sort(), mc = DP.bestOdds(n - 1, a[0]);
      cache[key2] = { v: key, a: a[0], win: mc.win, loss: mc.loss };
    }
    return cache[key2];
  }
  // works out the weeks ahead one week per turn, then calls done (all of them at once froze a phone-speed CPU for most
  // of a second); alive() false stops it. DP.gridData() after it finds them all ready. step() after each week.
  DP.gridWarm = function (done, alive, step) {
    var E = DP.E, key = gridKey(), from = E.openFrom(), sc = DP.league.score, by = {}, live = function (n) { return sc && sc.week === n && sc.teams && DP.liveOdds; };
    DP.meta.h2h.forEach(function (m) {
      var n = m[0];
      if (live(n)) { if (!sc.final) (by[n] = by[n] || []).push(m); return; }
      if (n - 1 < from || !E.baseline[m[1]] || !E.baseline[m[1]][n - 1] || !E.baseline[m[2]] || !E.baseline[m[2]][n - 1]) return;
      (by[n] = by[n] || []).push(m);
    });
    var ns = Object.keys(by), i = 0;
    (function next() {
      if (alive && !alive()) return;
      if (i >= ns.length) return done();
      var t0 = Date.now(), wk = i;   // matchups for about 40 ms a turn
      do { var L = by[ns[i]], m = L.shift(); if (live(m[0])) DP.liveOdds(m[1], m[2]); else odds(m[0], m[1], m[2], key); if (!L.length) i++; } while (i < ns.length && Date.now() - t0 < 40);
      if (step && i > wk && i < ns.length) step();
      setTimeout(next, 0);
    })();
  };
  // ready: only the weeks ahead already worked out (the page draws at once and fills them in); the rest are `wait` cells
  DP.gridData = function (ready) {
    var E = DP.E, key = gridKey(); if (cache.k === key) return cache.d;
    var H = E.history(), played = {}, out = {};
    H.weeks.forEach(function (w) { (w.games || []).forEach(function (g) { played[w.n + '|' + g.a] = { o: g.b, s: E.seat(g, g.a) }; played[w.n + '|' + g.b] = { o: g.a, s: E.seat(g, g.b) }; }); });
    var from = E.openFrom();
    E.teams.forEach(function (t) { out[t] = []; });
    DP.meta.h2h.forEach(function (m) {
      var n = m[0];
      [[m[1], m[2]], [m[2], m[1]]].forEach(function (pr) {
        var t = pr[0], o = pr[1], p = played[n + '|' + t], cell = { n: n, o: o };
        var sc = DP.league.score;
        if (p) { cell.s = p.s; cell.res = p.s.W > p.s.L ? 'W' : p.s.W < p.s.L ? 'L' : 'T'; }
        else if (sc && sc.week === n && sc.teams && DP.liveOdds) {   // the week being played: the live score, from the Live Scoreboard
          var od = ready ? DP.liveNow(m[1], m[2]) : DP.liveOdds(m[1], m[2]), ls = od ? E.liveScore(od) : null;   // ready: the score at once, its odds when simulated
          if (ls) { var mine = t === m[1]; cell.live = { W: mine ? ls[0] : ls[1], L: mine ? ls[1] : ls[0], p: od.final || od.win === undefined ? null : (mine ? od.win : od.loss) }; if (!od.final && od.win === undefined) cell.wait = 1; }
        }
        else if (n - 1 >= from && !DP.early(0) && E.baseline[t] && E.baseline[t][n - 1]) {
          var k2 = n + '|' + [t, o].sort().join('|');
          if (ready && (!cache[k2] || cache[k2].v !== key)) cell.wait = 1;
          else { var c = odds(n, t, o, key); cell.p = c.a === t ? c.win : c.loss; }
        }
        out[t].push(cell);
      });
    });
    var rows = E.teams.map(function (t) {
      var cells = out[t].sort(function (a, b) { return a.n - b.n; }), fut = cells.filter(function (c) { return c.p !== undefined; });
      var rec = cells.reduce(function (r, c) { if (c.res) r[c.res]++; return r; }, { W: 0, L: 0, T: 0 });
      return { t: t, cells: cells, rec: rec, sos: fut.length && !cells.some(function (c) { return c.wait; }) ? E.sum(fut.map(function (c) { return c.p; })) / fut.length : null, left: fut.length };
    });
    var d = { rows: rows, weeks: E.REG_WEEKS || 24 };
    if (!rows.some(function (r) { return r.cells.some(function (c) { return c.wait; }); })) { cache.k = key; cache.d = d; }
    return d;
  };

  // expected skater games of each team's best lineup (games x how often he plays) in every week from the one being
  // played on, the playoff weeks included: more games = more counting stats
  DP.starterGames = function (me) {
    var E = DP.E, C = DP.C, w0 = DP.weekAhead(), wks = [], i;
    for (i = w0; i < E.NW; i++) wks.push(i);
    if (!wks.length) return '<p class="small muted">No weeks left this season.</p>';
    var rows = E.teams.map(function (t) {
      var g = wks.map(function (wi) { var lu = E.baseline[t][wi].lu; return E.sum(lu.F.concat(lu.D).map(function (x) { return E.games(x.p, wi).m; })); });
      return { t: t, g: g, all: E.sum(g) };
    }).sort(function (a, b) { return b.all - a.all; });
    var all = [].concat.apply([], rows.map(function (r) { return r.g; })), lo = Math.min.apply(null, all), hi = Math.max.apply(null, all);
    return '<div class="hint">How many games the skaters in each team\'s best lineup should play each week (NHL games × how often each player is in the lineup). P1-P3 are our playoff weeks. More games means more goals, shots and hits.</div><div class="tbl-wrap" tabindex="0" role="region" aria-label="Starter games by week"><table class="t heat"><thead><tr><th>Team</th><th class="num">Left</th>' +
      wks.map(function (wi) { var w = E.weeks[wi]; return '<th class="num hc">' + (w.po ? 'P' + w.po : w.n) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) {
        return '<tr class="' + (r.t === me ? 'mine' : '') + '"><td>' + U.teamChip(r.t) + '</td><td class="num"><b>' + Math.round(r.all) + '</b></td>' + r.g.map(function (x) { var k = (x - lo) / (hi - lo || 1); return '<td class="hc" style="background:' + C.heat(k) + ';color:' + C.heatInk(k) + '">' + Math.round(x) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  };
  DP.pages.fixtures = {
    title: 'Schedule',
    render: function (el, hsh) {
      var me = DP.state.team, sort = hsh.q.sort || 'rec';
      var h = '<div class="page-head"><h1>' + DP.pageHead('fixtures') + '</h1><p class="sub">Every team\'s whole regular season on one screen: results for the weeks played (' + U.hue('green') + ' won, ' + U.hue('red') + ' lost, grey tied, with the category score), the week being played with its live score (●) and the projected chance to win each week still ahead (darker = better odds). Projections use today\'s rosters with optimal lineups.</p></div>';
      h += '<div class="controls">' + DP.ui.choice('fx-sort', 'Order', [['rec', 'By record'], ['sos', 'Easiest schedule left'], ['name', 'By name']], sort) + '</div>';
      el.innerHTML = h + DP.earlyHtml(0, me) + '<div class="lz"><p class="muted small">Projecting the weeks ahead…</p></div><details class="u-mt card fold" id="fx-starts"><summary><h2>Starter games in the weeks ahead</h2></summary><div></div></details>';
      var fold = U.qs('#fx-starts', el), startsIn = function () { if (fold.open && !fold.dataset.in) { fold.dataset.in = 1; fold.lastElementChild.innerHTML = DP.starterGames(me); } };
      fold.addEventListener('toggle', startsIn);
      U.qs('#fx-sort', el).addEventListener('change', function (e) { DP.go('fixtures', null, { sort: e.target.value === 'rec' ? undefined : e.target.value }); });
      var box = U.qs('.lz', el);
      // drawn at once with the weeks played, then the weeks ahead fill in as they are simulated (three times the weeks a
      // matchup than before: waiting for all of them would have made the page slower)
      var cell = function (r, i) {   // by week number: a week without a matchup leaves its own cell empty
        var c = r.cells.filter(function (x) { return x.n === i + 1; })[0]; if (!c) return '<td class="sg"></td>';
        var ab = esc(U.teamAbbr(c.o)), w = c.wait ? ' data-w="' + esc(r.t) + '|' + i + '"' : '', tip = esc('Week ' + c.n + ' vs ' + U.teamName(c.o) + (c.res ? ': ' + (c.res === 'W' ? 'won ' : c.res === 'L' ? 'lost ' : 'tied ') + c.s.W + '-' + c.s.L + '-' + c.s.T : c.p !== undefined ? ': ' + U.odds(c.p) + ' to win (projected)' : ''));
        if (c.live) return '<td class="sg LV"' + w + ' title="' + tip + ': live ' + c.live.W + '-' + c.live.L + (c.live.p !== null ? ', ' + U.odds(c.live.p) + ' to win' : '') + '"><a href="#/live"><b>' + ab + '</b><span>' + c.live.W + '-' + c.live.L + ' ●</span></a></td>';
        if (c.res) return '<td class="sg ' + c.res + '" title="' + tip + '"><a href="#/weekly?w=' + c.n + '"><b>' + ab + '</b><span>' + c.s.W + '-' + c.s.L + '</span></a></td>';
        if (c.p !== undefined) return '<td class="sg P" style="--p:' + c.p.toFixed(2) + '" title="' + tip + '"><b>' + ab + '</b><span>' + U.odds(c.p) + '</span></td>';
        return '<td class="sg"' + w + ' title="' + tip + '"><b>' + ab + '</b>' + (c.wait ? '<span>…</span>' : '') + '</td>';
      };
      // after each week only its own cells change; the whole table is drawn again once, when the last week is in
      var fill = function () {
        var T = {}; DP.gridData(true).rows.forEach(function (r) { T[r.t] = r; });
        U.qsa('td[data-w]', box).forEach(function (td) { var k = td.dataset.w.split('|'), i = +k.pop(), r = T[k.join('|')]; if (r && !r.cells.some(function (c) { return c.n === i + 1 && c.wait; })) td.outerHTML = cell(r, i); });
      };
      var draw = function () {
        if (!document.body.contains(box)) return;
        var G = DP.gridData(true), rows = G.rows.slice(), wait = rows.some(function (r) { return r.cells.some(function (c) { return c.wait; }); });
        rows.sort(sort === 'sos' ? function (a, b) { return (b.sos === null ? -1 : b.sos) - (a.sos === null ? -1 : a.sos); } : sort === 'name' ? function (a, b) { return U.teamName(a.t).localeCompare(U.teamName(b.t)); } : function (a, b) { return (b.rec.W - b.rec.L) - (a.rec.W - a.rec.L) || b.rec.W - a.rec.W; });
        var hh = '<div class="card flush"><div class="tbl-wrap"><table class="t small sgrid"><thead><tr><th>Team</th><th class="num fxc-ph" title="Matchups won, lost and tied (the standings count categories)">Matchups W-L-T</th><th class="num fxc-ph" title="Average projected chance to win the matchups left">Avg. odds</th>' + Array.apply(null, { length: G.weeks }).map(function (_, i) { return '<th class="num">' + (i + 1) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          rows.map(function (r) {
            return '<tr class="' + (r.t === me ? 'mine' : '') + '"><td class="sgn">' + U.teamChip(r.t, { link: 1 }) + '<span class="ph-only muted">' + r.rec.W + '-' + r.rec.L + '-' + r.rec.T + (wait || r.sos === null ? '' : ' · <span class="nw">avg. odds ' + U.pct(r.sos) + '</span>') + '</span></td><td class="num nw fxc-ph">' + r.rec.W + '-' + r.rec.L + '-' + r.rec.T + '</td><td class="num fxc-ph">' + (wait ? '…' : r.sos === null ? '–' : U.pct(r.sos)) + '</td>' +
              Array.apply(null, { length: G.weeks }).map(function (_, i) { return cell(r, i); }).join('') + '</tr>';
          }).join('') + '</tbody></table></div></div>';
        hh += '<p class="small muted">Point at or tap a cell for the details; click a played week for its recap. Beside a team: the matchups it has won, lost and tied. "Avg. odds" = its average chance to win the matchups still to play; higher = an easier road from here. The chances are The Weekly\'s: both teams\' best lineups, 3,000 simulated weeks a matchup.</p>';
        var sw = U.qs('.tbl-wrap', box), x = sw ? sw.scrollLeft : 0;
        box.innerHTML = hh;
        // a phone shows six weeks at a time, a tablet about a dozen: start at last week's results and the week being played, not at week 1
        var now = !sw && U.vw() <= 860 && U.qs('td.LV, td.P', box) || !sw && U.vw() <= 860 && U.qs('td.sg:not(.W):not(.L):not(.T):not(:empty)', box);
        if (now) x = now.offsetLeft - now.parentNode.firstElementChild.offsetWidth - now.offsetWidth;
        if (x) U.qs('.tbl-wrap', box).scrollLeft = x;
      };
      draw();
      DP.gridWarm(draw, function () { return document.body.contains(box); }, fill);
    }
  };
})();
