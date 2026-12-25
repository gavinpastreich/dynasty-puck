/* Dynasty Puck HQ - "Every ranking side by side", on the Power Rankings page (it was the Rankings Hub): standings (the
   weekly category results), Power Rankings, playoff and title odds (season simulation), the GM report card, total dynasty
   value, schedule luck and the schedule left (Season Grid). Consensus = the average of the three "how good is this team
   this season" ranks: standings, power and playoff odds. The headings link to the pages behind them. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, esc = U.esc;
  var rankBy = function (rows, k, asc) { rows.slice().sort(function (a, b) { var x = a[k], y = b[k]; if (x === null || x === undefined) return 1; if (y === null || y === undefined) return -1; return asc ? x - y : y - x; }).forEach(function (r, i) { r[k + 'R'] = r[k] === null || r[k] === undefined ? null : i + 1; }); };

  DP.rankingsData = function (sim, report, ready) {   // ready: see DP.gridData
    var E = DP.E, H = E.history(), fin = H.weeks.filter(function (w) { return w.games && w.games.length; }), last = fin.length ? fin[fin.length - 1].n : 0;
    var st = last && DP._weekly ? DP._weekly.standingsAfter(H, last).by : {}, P = last && DP.powerAfter ? DP.powerAfter(last) : null, EL = DP.eloData ? DP.eloData() : null, TS = DP.teamSummary(), G = DP.gridData ? DP.gridData(ready) : null;
    var S = {}; (sim || []).forEach(function (r) { S[r.t] = r; });
    var rows = E.teams.map(function (t) {
      var g = G ? G.rows.filter(function (r) { return r.t === t; })[0] : null;
      return { t: t, pts: st[t] ? st[t].W + st[t].T / 2 : null, rec: st[t] || null, pw: P && P.by[t] ? -P.by[t].rank : null, po: S[t] ? S[t].po : null, ch: S[t] ? S[t].champ : null,
        gpa: report && report.by[t] ? report.by[t].gpa : null, grade: report && report.by[t] ? report.by[t].overall : null, dp: TS[t] ? -TS[t].prank : null, dv: TS[t] ? TS[t].dv : null, luck: EL ? EL.by[t].luck : null, sos: g ? g.sos : null };
    });
    rankBy(rows, 'pts'); rows.forEach(function (r) { if (r.rec) r.ptsR = r.rec.rank; });   // (level teams in the order of the standings: by their own order here, 8th stood here and 7th on every other page)
    rankBy(rows, 'pw'); rankBy(rows, 'po'); rankBy(rows, 'ch'); rankBy(rows, 'gpa'); rankBy(rows, 'dp'); rankBy(rows, 'dv'); rankBy(rows, 'luck'); rankBy(rows, 'sos');
    rows.forEach(function (r) { var ks = ['ptsR', 'pwR', 'poR'].map(function (k) { return r[k]; }).filter(function (x) { return x !== null; }); r.cons = ks.length ? E.sum(ks) / ks.length : null; });
    rows.sort(function (a, b) { return (a.cons === null ? 99 : a.cons) - (b.cons === null ? 99 : b.cons) || (b.po || 0) - (a.po || 0); });
    rows.forEach(function (r, i) { r.consR = i + 1; });
    return rows;
  };

  // the Dashboard's and the Team Hub's "Dynasty power", in words (DP.teamSummary)
  function POWER() { return 'Dynasty power (the Dashboard\'s and the Team Hub\'s number) = ' + (DP.early(0) ? 'the players\' dynasty value 78%, prospects 22%' : 'this season 55%, dynasty value 35%, prospects 10%'); }
  // before week 1 there is nothing to rank by results: what the Dashboard's tiles say, for every team
  DP.dynastyTable = function (me) {
    var TS = DP.teamSummary(), L = DP.E.teams.slice().sort(function (a, b) { return TS[a].prank - TS[b].prank; }), by = L.slice().sort(function (a, b) { return TS[b].dv - TS[a].dv; });
    return '<div class="u-mt card flush" id="pw-all"><h2>Dynasty power</h2><div class="hint">' + esc(POWER()) + '.</div><div class="tbl-wrap"><table class="t rkhub"><thead><tr><th class="num">#</th><th>Team</th><th class="num"><a href="#/movers">Dynasty value</a></th><th class="num"><a href="#/prospects?tab=pipes">Prospects</a></th></tr></thead><tbody>' + L.map(function (t) {
      return '<tr class="' + (t === me ? 'mine' : '') + '"><td class="num"><b>' + TS[t].prank + '</b></td><td>' + U.teamChip(t, { link: 1 }) + '</td><td class="num">' + U.fmt(TS[t].dv, 0) + ' <span class="faint small">' + U.ord(by.indexOf(t) + 1) + '</span></td><td class="num">' + TS[t].prosGrade + ' <span class="faint small">' + U.ord(TS[t].prosRank) + '</span></td></tr>';
    }).join('') + '</tbody></table></div></div>';
  };

  // fills a card with the table: every ranking side by side, today
  // col: the column to bring into sight ('dp', 'dv': the Dashboard's tiles; on a phone they are two swipes to the right)
  DP.rankingsTable = function (box, col) {
    var E = DP.E, me = DP.state.team, wrap = function () { return U.qs('.tbl-wrap', box); };
    var see = function (n) {
      var w = wrap(), c = w && /^\w+$/.test(col || '') && U.qs('[data-c="' + col + '"]', w); if (!c) return;
      if (!w.clientWidth) { if (n) setTimeout(function () { see(n - 1); }, 100); return; }   // (the card is still closed)
      w.scrollLeft = c.offsetLeft + c.offsetWidth - w.clientWidth + 16; col = '';
    };
    var ns = E.history().weeks.filter(function (w) { return w.games && w.games.length; }).map(function (w) { return w.n; });
    DP.getSim(function (sim) { DP.loadValues(function () { DP.gmWeeks(ns, function (rep) {
      if (!document.body.contains(box)) return;
      // drawn at once; "Easiest left" fills in when the weeks ahead are simulated (DP.gridWarm, a slice at a time)
      var draw = function () {
      if (!document.body.contains(box)) return;
      var R = DP.rankingsData(sim, rep, true);
      var rk = function (r, k) { var v = r[k + 'R']; return v === null || v === undefined ? '<span class="faint">–</span>' : '<span class="rk-n' + (v <= 3 ? ' top' : v >= E.teams.length - 2 ? ' bot' : '') + '">' + v + '</span>'; };
      var th = function (l, href, title, c) { return '<th class="num' + (/ /.test(l) ? ' hw' : '') + '"' + (c ? ' data-c="' + c + '"' : '') + '><a href="' + href + '" title="' + esc(title) + '">' + l + '</a></th>'; };
      var x = wrap() ? wrap().scrollLeft : 0;   // (drawn again when "Easiest left" is in: the table stays where it was swiped to)
      box.innerHTML = '<div class="tbl-wrap"><table class="t rkhub"><thead><tr><th class="num">#</th><th>Team</th><th class="num" title="Average of the standings, power and playoff-odds ranks">Consensus</th>' +
        th('Standings', '#/standings', 'Category points (W + ½T) from the weekly results') + '<th class="num" title="The list above">Power</th>' + th('Playoffs', '#/playoffs', 'Playoff odds, season simulation') + th('Title', '#/playoffs', 'Title odds') +
        th('Report card', '#/grades', 'GM report card') + '<th class="num hw" data-c="dp" title="' + esc(POWER()) + '">Dynasty power</th>' + th('Dynasty value', '#/movers', 'Total dynasty value of the roster', 'dv') + '<th class="num" title="Schedule luck: the points they got minus what their numbers earn against an average opponent (the table below)">Luck</th>' + th('Easiest left', '#/fixtures', 'Average projected chance to win the matchups left') + '</tr></thead><tbody>' +
        R.map(function (r) {
          return '<tr class="' + (r.t === me ? 'mine' : '') + '"><td class="num">' + r.consR + '</td><td>' + U.teamChip(r.t, { link: 1 }) + '</td><td class="num"><b>' + (r.cons === null ? '–' : U.fmt(r.cons, 1)) + '</b></td>' +
            '<td class="num">' + rk(r, 'pts') + (r.rec ? ' <span class="faint small rk-v rk-w">' + r.rec.W + '-' + r.rec.L + '-' + r.rec.T + '</span>' : '') + '</td><td class="num">' + rk(r, 'pw') + '</td>' +
            '<td class="num">' + rk(r, 'po') + (r.po !== null ? ' <span class="faint small rk-v">' + DP.poPct(r.po) + '</span>' : '') + '</td><td class="num">' + rk(r, 'ch') + (r.ch !== null ? ' <span class="faint small rk-v">' + DP.poPct(r.ch, 1) + '</span>' : '') + '</td>' +
            '<td class="num">' + rk(r, 'gpa') + (r.grade ? ' ' + DP.gradeChip(r.grade) : '') + '</td><td class="num">' + rk(r, 'dp') + '</td><td class="num">' + rk(r, 'dv') + (r.dv !== null ? ' <span class="faint small rk-v">' + U.fmt(r.dv, 0) + '</span>' : '') + '</td><td class="num">' + rk(r, 'luck') + (r.luck !== null ? ' <span class="faint small rk-v">' + U.sgn(r.luck, 1) + '</span>' : '') + '</td><td class="num">' + rk(r, 'sos') + (r.sos !== null ? ' <span class="faint small rk-v">' + U.pct(r.sos) + '</span>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div><p class="small muted">1 = best (for luck, the luckiest; for the schedule left, the easiest). ' + U.hue('Green') + ' = top three, ' + U.hue('red') + ' = bottom three. Tap a heading for its page. ' + esc(POWER()) + '.</p>';
        if (x) wrap().scrollLeft = x; see(20);
      };
      draw();
      DP.gridWarm(draw, function () { return document.body.contains(box); });
    }, function () { return document.body.contains(box); }); }); });
  };
})();
