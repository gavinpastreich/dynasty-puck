/* Dynasty Puck HQ - League History, "Report cards": every GM graded against the others on five things the site already measures.
   Results (season all-play), Lineup calls (category points the best single bench swap would have added, from the lineup
   regrets), Waiver wire (pickups' value now if kept + 0.6 per week started, minus value lost on drops that got away),
   Trades (net dynasty value today from this league year's trades, model lens) and Value change (of the roster, since the first
   night on file). Grades are ranks among the teams graded (no trades = no trade grade), turned into letters; the
   overall grade is the average. Luck (category points vs what the projections expected) is shown, not graded. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var LET = [[0.15, 'A', 4], [0.25, 'A-', 3.7], [0.4, 'B+', 3.3], [0.55, 'B', 3], [0.7, 'B-', 2.7], [0.8, 'C+', 2.3], [0.9, 'C', 2], [1.01, 'D', 1]];
  var GPA = [[3.85, 'A'], [3.5, 'A-'], [3.15, 'B+'], [2.85, 'B'], [2.5, 'B-'], [2.15, 'C+'], [1.85, 'C'], [-1, 'D']];
  var KEYS = [['res', 'Results', 'trophy'], ['lin', 'Lineup calls', 'users'], ['wav', 'Waiver wire', 'useradd'], ['trd', 'Trades', 'swap'], ['val', 'Value change', 'updown']];   // ("Roster value B-" stood beside "Dynasty value 83, 14th in league": it is the change that is graded)
  DP.GRADE_KEYS = KEYS;
  var WEEK_START = 0.6, YEAR0 = (DP.yr ? DP.yr(0) : '2026') + ' offseason';

  DP.tradeNets = function () { // per trade: net value by team under the model lens (a used pick = the player taken with it, U.draftee)
    var E = DP.E;
    return ((DP.league && DP.league.trades) || []).map(function (tr) {
      var net = {};
      tr.teams.forEach(function (t) { net[t] = 0; });
      tr.moves.forEach(function (m) {
        var dp, v = m.kind === 'player' ? (m.id && E.byId[m.id] ? E.dvWith(E.byId[m.id]) : 0) : m.kind === 'pick' ? (m.year > DP.E.Y0 ? E.pickValue({ year: m.year, round: m.round, orig: m.orig }) : (dp = U.draftee(m.year, m.round, m.orig)) ? E.dvWith(dp) : 0)
          : m.kind === 'cap' && tr.season === DP.meta.season ? E.assetValue({ kind: 'cap', amt: m.amt, cur: true }) : 0; // cap space from a past season is used up
        if (net[m.to] !== undefined) net[m.to] += v; if (net[m.from] !== undefined) net[m.from] -= v;
      });
      return { tr: tr, net: net };
    });
  };
  // actual category points (W + T/2) vs what the odds expected before each lock in the weeks already played: each
  // week's call as the site made it (DP.weekCall, Model Scorecard: that night's rosters and injuries, the model live
  // then), loaded with data/values.js. A week with no recorded call falls back to today's model on today's rosters
  // (E.baseline), which is what every week used until 2026-12-18: it read last October's matchups with December's
  // rosters (eighth data audit: BHHC +12.5 by that, about even by the calls made at the time). r.nNow = such weeks.
  DP.luckMeter = function () {
    var E = DP.E, act = E.actual(); if (!act || act.odd || !act.done) return null;
    var exp = {}, nNow = 0, wk = {}; E.teams.forEach(function (t) { exp[t] = 0; });
    DP.meta.h2h.forEach(function (g) {
      if (g[0] - 1 >= act.done) return;
      var C = DP.weekCall ? DP.weekCall(g[0]) : null, c = C && C.g.filter(function (x) { return (x[0] === g[1] && x[1] === g[2]) || (x[0] === g[2] && x[1] === g[1]); })[0];
      if (c) { var mine = c[0] === g[1]; exp[g[1]] += mine ? c[4] : DP.callExB(c); exp[g[2]] += mine ? DP.callExB(c) : c[4]; return; }
      wk[g[0]] = 1;
      var pr = E.matchupProbs(E.baseline[g[1]][g[0] - 1], E.baseline[g[2]][g[0] - 1]);
      exp[g[1]] += E.sum(pr.map(function (x) { return x.w + x.t / 2; })); exp[g[2]] += E.sum(E.flipProbs(pr).map(function (x) { return x.w + x.t / 2; }));
    });
    nNow = Object.keys(wk).length;
    var out = E.teams.map(function (t) { var a = act.rec[t] || { W: 0, T: 0 }; return { t: t, act: a.W + a.T / 2, exp: exp[t], luck: a.W + a.T / 2 - exp[t] }; }).sort(function (a, b) { return b.luck - a.luck; });
    out.nNow = nNow; out.weeks = act.done;
    return out;
  };

  // the cut-offs in words: a grade's letter comes from its rank's place between first (0) and last (1) among the teams
  // with a number (the footnote said "top 15% A", but with 11 teams in Trades ranks 1-2 get an A: eighth data audit)
  function letterRule() {
    var n = DP.E.teams.length, out = [], lo = 1;
    LET.forEach(function (x) { var hi = lo; while (hi + 1 <= n && (hi) / (n - 1) < x[0]) hi++; if (hi >= lo && (lo - 1) / (n - 1) < x[0]) { out.push((hi > lo ? lo + '–' + hi : String(lo)) + ' ' + x[1]); lo = hi + 1; } });
    return 'letters by rank, from first to last among the teams with a number: with all ' + n + ', ranks ' + out.join(', ') + ' (with fewer, as in Trades, the same cut-offs at 15%, 25%, 40%, 55%, 70%, 80% and 90% of the way down)';
  }
  // letter grades by rank among the teams that have a number (ties share the better rank)
  function grade(rows, k, lowGood) {
    var has = rows.filter(function (r) { return r[k] !== null && r[k] !== undefined; });
    var sorted = has.slice().sort(function (a, b) { return lowGood ? a[k] - b[k] : b[k] - a[k]; }), n = sorted.length;
    if (n > 1 && Math.abs(sorted[0][k] - sorted[n - 1][k]) < 1e-9) return;   // everybody level tells nobody apart: a new season gave all 14 an A for the waiver wire on no adds
    sorted.forEach(function (r) {
      var rank = 1 + sorted.filter(function (o) { return lowGood ? o[k] < r[k] - 1e-9 : o[k] > r[k] + 1e-9; }).length, p = n > 1 ? (rank - 1) / (n - 1) : 0;
      var L = LET.filter(function (x) { return p < x[0]; })[0];
      r.g[k] = { l: L[1], pts: L[2], rank: rank, of: n };
    });
  }
  DP.letterFromGpa = function (x) { return GPA.filter(function (g) { return x >= g[0]; })[0][1]; };
  function inYear(tr) { return tr.season === DP.meta.season || tr.season === YEAR0 || (tr.date || '') >= DP.yr(0) + '-07-01'; }

  // the whole report: needs data/values.js (DP.values) and the week files (details) loaded
  DP.gmReport = function (details) {
    var E = DP.E, H = E.history(), done = H.weeks.filter(function (w) { return w.games && w.games.length; }), V = DP.values;
    var rows = E.teams.map(function (t) { return { t: t, g: {}, notes: [] }; }), by = {};
    rows.forEach(function (r) { by[r.t] = r; });
    // results: season all-play strength and record
    var st = DP._weekly ? DP._weekly.standingsAfter(H, done.length ? done[done.length - 1].n : 0).by : {};
    rows.forEach(function (r) {
      var a = done.map(function (w) { var x = w.ap && w.ap[r.t]; return x ? E.sum(x) / x.length : null; }).filter(function (x) { return x !== null; });
      r.res = a.length ? E.sum(a) / a.length : null; r.rec = st[r.t] || null;
    });
    // lineup calls: category points the best single swap would have added, per week played
    var nW = 0;
    rows.forEach(function (r) { r.linTot = 0; r.linFlip = 0; r.linWorst = null; });
    done.forEach(function (w) {
      var R = DP.lineupRegrets ? DP.lineupRegrets(w.n) : null; if (!R) return;
      nW++;
      R.forEach(function (x) {
        var r = by[x.t]; if (!r) return;
        r.linTot += x.gain / 2; if (x.flip) r.linFlip++;
        if (!r.linWorst || x.flip > r.linWorst.flip || (x.flip === r.linWorst.flip && x.gain > r.linWorst.gain)) r.linWorst = x;
      });
    });
    rows.forEach(function (r) { r.linWeeks = nW; r.lin = nW ? r.linTot / nW : null; });
    // waiver wire: pickups (value now if still here, weeks started) and the drops that got away
    var X = V && DP.transactions ? DP.transactions(details) : null;
    rows.forEach(function (r) { r.wav = X ? 0 : null; r.adds = 0; r.addWk = 0; r.addVal = 0; r.lost = 0; r.bestAdd = null; r.worstDrop = null; });
    if (X) {
      DP.goodPickups(X.adds).forEach(function (a) { var r = by[a.m.to]; if (r && !r.bestAdd) r.bestAdd = a; });
      X.adds.forEach(function (a) {
        var r = by[a.m.to]; if (!r) return;
        var s = (a.kept && a.v1 !== null ? a.v1 : 0) + WEEK_START * (a.st ? a.st.wk : 0);
        r.adds++; r.addWk += a.st ? a.st.wk : 0; r.addVal += a.kept && a.v1 !== null ? a.v1 : 0; r.wav += s;
      });
      X.drops.forEach(function (d) {
        var r = by[d.m.from]; if (!r || d.d === null || d.d <= 0 || d.gm === d.m.from) return;
        r.lost += d.d; r.wav -= d.d;
        if (!r.worstDrop || d.d > r.worstDrop.d) r.worstDrop = d;
      });
    }
    // trades this league year: net value today (model lens)
    rows.forEach(function (r) { r.trd = null; r.nTr = 0; r.bestTr = null; r.worstTr = null; });
    DP.tradeNets().forEach(function (x) {
      if (!inYear(x.tr)) return;
      Object.keys(x.net).forEach(function (t) {
        var r = by[t]; if (!r) return;
        r.trd = (r.trd || 0) + x.net[t]; r.nTr++;
        var o = { tr: x.tr, v: x.net[t] };
        if (!r.bestTr || o.v > r.bestTr.v) r.bestTr = o;
        if (!r.worstTr || o.v < r.worstTr.v) r.worstTr = o;
      });
    });
    // roster value since the first night on file
    rows.forEach(function (r) { var v = V && V.teams && V.teams[r.t]; r.val = v && v.length > 1 ? v[v.length - 1] - v[0] : null; r.val0 = V ? V.dates[0] : null; });
    // luck (not graded)
    var L = DP.luckMeter();
    (L || []).forEach(function (x) { if (by[x.t]) by[x.t].luck = x.luck; });

    grade(rows, 'res'); grade(rows, 'lin', true); grade(rows, 'wav'); grade(rows, 'trd'); grade(rows, 'val');
    rows.forEach(function (r) {
      var gs = KEYS.map(function (k) { return r.g[k[0]]; }).filter(Boolean);
      r.gpa = gs.length ? E.sum(gs.map(function (g) { return g.pts; })) / gs.length : null;
      r.overall = r.gpa !== null ? DP.letterFromGpa(r.gpa) : '–';
    });
    rows.sort(function (a, b) { return (b.gpa || 0) - (a.gpa || 0) || (b.res || 0) - (a.res || 0); });
    rows.forEach(function (r, i) { r.rank = i + 1; r.notes = notes(r); });
    return { rows: rows, by: by, weeks: nW, from: V ? V.dates[0] : null };
  };

  // the weekly lines of the weeks ns, then the report card. It weighs every team's lineups, 0.13 s in one go on a phone-speed
  // CPU: a week at a time first (the Team Hub does the same)
  DP.gmWeeks = function (ns, cb, alive) {
    DP.loadWeeks(ns, function (details) { U.inTurns(ns, function (n) { if (DP.lineupRegrets) DP.lineupRegrets(n); }, function () {
      DP.withOdds(function () { if (!alive || alive()) cb(DP.gmReport(details)); });   // (it prices picks by the season odds: with rosters newer than those it worked them out in one go, on the page opened meanwhile)
    }, alive); });
  };

  function dt(d) { return U.date(new Date(d + 'T12:00:00Z')); }
  function others(tr, t) { return tr.teams.filter(function (x) { return x !== t; }).map(function (x) { return esc(U.teamName(x)); }).join(' and '); }
  // a few lines per GM, all from the numbers above
  function notes(r) {
    var out = [];
    if (r.bestAdd) { var a = r.bestAdd; out.push('Best pickup: ' + ui.plink(a.p) + ' (' + U.moveDate(a.m) + ', value ' + U.fmt(a.v0, 1) + ' then and ' + U.fmt(a.v1, 1) + ' now' + (a.st && a.st.wk ? ', started ' + a.st.wk + ' week' + (a.st.wk > 1 ? 's' : '') : '') + ').' + (a.kept ? '' : DP.pickupGone(a).replace(/^./, function (c) { return ' ' + c.toUpperCase(); }) + '.')); }
    if (r.worstDrop && r.worstDrop.d >= 0.5) out.push('Got away: ' + (r.worstDrop.p ? ui.plink(r.worstDrop.p) : esc(r.worstDrop.m.n)) + ', dropped ' + U.moveDate(r.worstDrop.m) + ', up ' + U.fmt(r.worstDrop.d, 1) + ' in value since.');
    if (r.bestTr && r.bestTr.v >= 0.5) out.push('Best trade: ' + U.moveDate(r.bestTr.tr) + ' with ' + others(r.bestTr.tr, r.t) + ' (what came back is worth ' + U.fmt(r.bestTr.v, 1) + ' more today than what went out).');
    if (r.worstTr && r.worstTr.v <= -0.5 && r.worstTr !== r.bestTr) out.push('Costliest trade: ' + U.moveDate(r.worstTr.tr) + ' with ' + others(r.worstTr.tr, r.t) + ' (what came back is worth ' + U.fmt(-r.worstTr.v, 1) + ' less today than what went out).');
    if (r.linWorst) out.push('Costliest lineup call: week ' + r.linWorst.n + ', ' + DP.regretText(r.linWorst, { team: false }));
    else if (r.linWeeks) out.push('No week where a bench swap would have helped. A clean sheet.');
    if (r.luck !== undefined && Math.abs(r.luck) >= 2) out.push('Luck vs projections: ' + U.fmt(Math.abs(r.luck), 1) + ' category points ' + (r.luck > 0 ? 'above' : 'below') + ' what the projections expected (not graded).');
    return out;
  }
  function num(r, k) {
    if (k === 'res') return r.res === null ? '–' : U.pct(r.res) + (r.rec ? ' <span class="faint">' + r.rec.W + '-' + r.rec.L + '-' + r.rec.T + '</span>' : '');
    if (k === 'lin') return r.lin === null ? '–' : U.fmt(r.lin, 2) + '<span class="faint">/wk</span>' + (r.linFlip ? ' <span class="faint">' + r.linFlip + ' flip' + (r.linFlip > 1 ? 's' : '') + '</span>' : '');
    if (k === 'wav') return r.wav === null ? '–' : U.sgn(r.wav, 1) + ' <span class="faint">' + r.adds + ' add' + (r.adds === 1 ? '' : 's') + '</span>';
    if (k === 'trd') return r.trd === null ? '<span class="faint">no trades</span>' : U.sgn(r.trd, 1) + ' <span class="faint">' + r.nTr + ' trade' + (r.nTr === 1 ? '' : 's') + '</span>';
    if (k === 'val') return r.val === null ? '–' : U.sgn(r.val, 1);
    return '';
  }
  function gl(g) { return g ? '<span class="gr gr-' + g.l.charAt(0) + '" title="' + U.ord(g.rank) + ' of ' + g.of + '">' + esc(g.l) + '</span>' : '<span class="gr gr-none">–</span>'; }
  DP.gradeChip = function (l) { return '<span class="gr gr-' + esc(String(l).charAt(0)) + '">' + esc(l) + '</span>'; };

  DP.pages.grades = {
    title: 'Report cards',
    render: function (el) {
      var E = DP.E, me = DP.state.team;
      var h = '<div class="page-head"><h1>' + DP.pageHead('grades') + '</h1><p class="sub">Every GM graded against the other ' + U.rule('others') + ' on five things the site measures: results, lineup calls, the waiver wire, trades and the change in roster value. Grades are ranks, not opinions (how each is measured is under the table and on Rules & Methods). Luck is shown but not graded.</p></div>';
      el.innerHTML = h + '<div class="lz"><p class="muted small">Loading the value history and the weekly lines…</p></div>';
      var weeks = E.history().weeks.map(function (w) { return w.n; });
      DP.loadValues(function () {
        DP.gmWeeks(weeks, function (G) {
          var box = U.qs('.lz', el); if (!box) return;
          var hh = '<div class="controls"><button class="btn sm" id="gr-img">' + ui.icon('image') + 'Share as image</button><button class="btn sm" id="gr-copy">' + ui.icon('copy') + 'Copy for the chat</button><span class="small muted">' + G.weeks + ' week' + (G.weeks === 1 ? '' : 's') + ' played' + (G.from ? ' · values since ' + dt(G.from) : '') + '</span></div>';
          hh += '<div class="card flush"><div class="tbl-wrap"><table class="t grtab"><thead><tr><th>#</th><th>GM</th><th>Overall</th>' + KEYS.map(function (k) { return '<th>' + esc(k[1]) + '</th>'; }).join('') + '<th title="Category points (W + ½T) vs what the weekly projections expected: luck plus projection misses; not graded. Schedule luck on Power Rankings is a different measure.">Luck vs proj.</th></tr></thead><tbody>' +
            G.rows.map(function (r) {
              return '<tr class="' + (r.t === me ? 'mine' : '') + '"><td class="num">' + r.rank + '</td><td>' + U.teamChip(r.t, { link: 1, b: 1 }) + '</td><td>' + DP.gradeChip(r.overall) + ' <span class="small muted num">' + (r.gpa !== null ? U.fmt(r.gpa, 2) : '') + '</span></td>' +
                KEYS.map(function (k) { return '<td class="nw">' + gl(r.g[k[0]]) + ' <span class="small num">' + num(r, k[0]) + '</span></td>'; }).join('') +
                '<td class="num small">' + (r.luck !== undefined ? ui.delta(r.luck, 1) : '–') + '</td></tr>';
            }).join('') + '</tbody></table></div></div>';
          hh += '<details class="fine"><summary>How it is measured</summary><p><b>Results</b> = season all-play (the share of the other teams each week\'s 15 category totals would have beaten). <b>Lineup calls</b> = category points per week the best single bench or minors swap would have added (lower is better; see Lineup regrets on the Team Hub, Season). <b>Waiver wire</b> = dynasty value of pickups still on the roster + ' + WEEK_START + ' per week a pickup started, minus value gained since the drop by players who got away. <b>Trades</b> = net dynasty value today from trades since the ' + DP.yr(0) + ' offseason (the site\'s model; teams with no trades aren\'t graded). <b>Value change</b> = how much the team\'s total dynasty value has gone up or down since ' + (G.from ? U.date(new Date(G.from + 'T12:00:00Z')) + ', ' : '') + 'the first night on file, not how high it is. ' + letterRule().replace('letters', 'Letters') + '; overall = the average.</p></details>';
          var keep = function (r, i) { return me ? r.t === me : i < 2; }, nHid = G.rows.filter(function (r, i) { return !keep(r, i); }).length;
          hh += '<div data-xbox><div class="u-mt grid g2">' + G.rows.map(function (r, i) {
            return '<div class="card grcard' + (r.t === me ? ' mine' : '') + (keep(r, i) ? '' : ' xrow') + '" id="gr-' + esc(r.t) + '" style="--tc:' + U.teamColor(r.t) + '"><h2>' + U.teamChip(r.t, { link: 1, b: 1 }) + '<span class="u-right">' + DP.gradeChip(r.overall) + '</span></h2>' +
              '<div class="grrow">' + KEYS.map(function (k) { return '<div class="grcell"><span class="small muted">' + esc(k[1]) + '</span>' + gl(r.g[k[0]]) + '<span class="small num">' + num(r, k[0]) + '</span></div>'; }).join('') + '</div>' +
              (r.notes.length ? '<ul class="small grnotes">' + r.notes.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' : '') + '</div>';
          }).join('') + '</div>' + (nHid ? '<div class="tbl-more"><button class="btn sm" data-xrows>Every GM\'s card (' + nHid + ' more)</button></div>' : '') + '</div>';
          box.innerHTML = hh;
          var txt = function () { return 'Dynasty Puck GM report cards (' + G.weeks + ' week' + (G.weeks === 1 ? '' : 's') + ')\n' + G.rows.map(function (r) { return r.rank + '. ' + U.teamName(r.t) + ': ' + r.overall + ' (' + KEYS.map(function (k) { return k[1] + ' ' + (r.g[k[0]] ? r.g[k[0]].l : '–'); }).join(', ') + ')'; }).join('\n') + '\n' + location.href; };
          U.qs('#gr-copy', el).addEventListener('click', function () { U.copy(txt(), 'Report cards copied. Paste them in the league chat.'); });
          U.qs('#gr-img', el).addEventListener('click', function () {
            DP.shareCard({ title: 'Report cards', sub: 'results · lineup calls · waiver wire · trades · value change', rows: G.rows.map(function (r) { return { kind: 'team', t: r.t, text: r.rank + '. ' + U.teamName(r.t), right: r.overall + '  ' + KEYS.map(function (k) { return r.g[k[0]] ? r.g[k[0]].l : '–'; }).join(' ') }; }), foot: ((DP.meta.alerts || {}).siteUrl || '') + '#/grades' }, 'dynasty-puck-report-cards.png');
          });
        }, function () { return !!U.qs('.lz', el); });
      });
    }
  };
})();
