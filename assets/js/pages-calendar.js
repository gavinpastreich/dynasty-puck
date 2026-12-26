/* Dynasty Puck HQ - Schedule, "My week": a team's players day by day for one fantasy week, from the NHL schedule
   (DP.nhl.sched): each game with the opponent (vs = home, @ = away), back-to-backs marked, games per player and the
   number of the team's starters playing each night. Starters = the lineup that locked (DP.lockedWeek), else the optimal
   lineup by weekly value (games × per-game value)
   (DP.bestWeek), the same one the Team Hub shows. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};

  // days of a fantasy week with no NHL games at all (from the schedule data: Dec 23-25 this season, the holiday break;
  // fourth HQ usability test: the empty columns had no label), and a sentence for them
  var idle = null;
  DP.idleDays = function (wi) {
    var E = DP.E, w = E.weeks[wi]; if (!w) return [];
    if (!idle) { idle = {}; Object.keys(DP.nhl.sched || {}).forEach(function (t) { (DP.nhl.sched[t] || []).forEach(function (r) { idle[r[0]] = 1; }); }); }
    var out = [], d0 = E.dayIndex(w.start), d1 = E.dayIndex(w.end);
    for (var d = d0; d <= d1; d++) if (!idle[d]) out.push(d);
    return out;
  };
  DP.idleText = function (wi) {
    var E = DP.E, D = DP.idleDays(wi); if (!D.length) return '';
    var lab = function (d) { return new Date(E.seasonStart + d * 864e5).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }); };
    var runs = [], a = D[0], b = D[0];
    D.slice(1).concat([null]).forEach(function (d) { if (d === b + 1) b = d; else { runs.push(a === b ? lab(a) : lab(a) + ' – ' + lab(b)); a = b = d; } });
    var xmas = D.some(function (d) { var x = new Date(E.seasonStart + d * 864e5); return x.getUTCMonth() === 11 && x.getUTCDate() >= 23 && x.getUTCDate() <= 26; });
    return 'No NHL games ' + runs.join(', ') + (xmas ? ' (holiday break)' : '');
  };
  // the lineup a team locked for a week, {bench, minors} beside it for one that is over, or null: the live scoreboard's while the week is
  // being played, the week's own file (DP.loadWeek) after it. Never today's roster: from the lock on Fantrax shows the NEXT lineup, with
  // the players a trade brought in the middle of the week, and without the ones who still count for their old team until the lock
  // (2026-12-24: Philip Broberg, traded on a Thursday, plays for his old team to the end of the week)
  DP.lockedWeek = function (t, wi) {
    var w = DP.E.weeks[wi], n = w && (w.n || wi + 1), D = DP.scoreWeek ? DP.scoreWeek(n) : (DP.weekDetail || {})[n], sc = DP.league.score;
    var T = D && D.teams ? D.teams[t] : sc && sc.week === n && sc.teams ? sc.teams[t] : null;
    return T && T.active && T.active.length ? T : null;
  };
  var tried = {};   // finished weeks whose file was asked for
  DP.calendarData = function (t, wi) {
    var E = DP.E, w = E.weeks[wi]; if (!w) return null;
    var d0 = E.dayIndex(w.start), d1 = E.dayIndex(w.end), days = []; for (var d = d0; d <= d1; d++) days.push(d);
    var lu = E.baseline[t] && E.baseline[t][wi] ? DP.bestWeek(t, wi).lu : null, start = {};
    // a week that has locked: the starters are the lineup that locked (without the scoreboard: the one in Fantrax, when it was read
    // after the lock); otherwise the optimal lineup (fourth HQ usability test)
    var lt = E.lockTime(wi), on = !!lt && lt.getTime() <= E.now().getTime(), past = E.dayIndex(etNow()) > d1, T = on ? DP.lockedWeek(t, wi) : null, fd = U.fxDate();
    var set = T ? {} : on && !past && fd && fd.getTime() >= lt.getTime() ? E.setLineupIds(t) : null, ros = E.rosters[t] || [];
    if (T) {
      T.active.forEach(function (id) { set[id] = 1; });
      var was = Object.keys(set).concat(past ? Object.keys(T.bench || {}).concat(Object.keys(T.minors || {})) : []).map(function (id) { return E.byId[id]; }).filter(Boolean);
      ros = past ? was : ros.concat(was.filter(function (p) { return ros.indexOf(p) < 0; }));   // (a week that is over: the players it was played with)
    }
    if (set) start = set;
    else if (lu) lu.F.concat(lu.D, lu.G).forEach(function (x) { start[x.p.id] = 1; });
    var rows = ros.map(function (p) {
      // no projection = not in the NHL (a junior or minor-league prospect): his NHL club's games aren't his (eighth HQ
      // usability test: an 18-year-old in junior had 4 games), as E.games counts them
      var sc = p.nt26 && p.r && DP.nhl.sched[p.nt26], by = {}, has = {};
      (sc || []).forEach(function (r) { has[r[0]] = 1; if (r[0] >= d0 && r[0] <= d1) by[r[0]] = r; });
      var g = days.filter(function (d) { return by[d]; });
      return { p: p, start: !!start[p.id], out: !past && E.injuredOut(p, wi), ir: p.fs === 'IR' && !start[p.id] && !past, gone: p.gm !== t, by: by, b2b: g.filter(function (d) { return has[d - 1]; }), n: g.length };
    }).sort(function (a, b) { return (b.start - a.start) || ((a.p.G ? 2 : a.p.pos === 'D' ? 1 : 0) - (b.p.G ? 2 : b.p.pos === 'D' ? 1 : 0)) || b.n - a.n || (b.p.WAR || 0) - (a.p.WAR || 0); });
    // one who is out (E.injuredOut, the lineups' own rule) has no game from today on: "11 of your starting skaters have a game" counted Elias Pettersson, OUT
    var td = E.dayIndex(etNow()), plays = function (r, d) { return !!r.by[d] && !(r.out && d >= td); };
    var perDay = days.map(function (d) { return rows.filter(function (r) { return r.start && !r.p.G && plays(r, d); }).length; });   // skaters, like the GP total beside them (the days counted goalies too, so they added up to more: third HQ usability test)
    return { w: w, wi: wi, days: days, rows: rows, plays: plays, perDay: perDay, set: !!set, past: past, asPlayed: !!T, starts: E.sum(perDay), gStarts: E.sum(rows.filter(function (r) { return r.start && r.p.G; }).map(function (r) { return r.n; })) };
  };

  function etNow() { return DP.E.now().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }); }

  DP.pages.calendar = {
    title: 'Schedule',
    render: function (el, hsh) {
      // after the final no week is "now" (the calendar opened on "Playoffs 3 (now)" ten days after it: fifth HQ usability test)
      var over = !!(DP.E.seasonEnd() && DP.E.now() > DP.E.seasonEnd());
      var E = DP.E, t = hsh.q.team || DP.state.team, wi0 = over ? -1 : DP.weekAhead(), wi = hsh.q.w ? +hsh.q.w - 1 : DP.planWeek() - 1;
      var h = '<div class="page-head"><h1>' + DP.pageHead('calendar') + '</h1><p class="sub">A team\'s players night by night for one fantasy week, from the NHL schedule: who plays when, back-to-backs (' + ui.icon('bolt') + ' the second night, when goalies often sit) and how many of the projected starters play each night.</p></div>';
      h += '<div class="controls"><label>Team ' + ui.teamSelect('cl-team', t, 'Choose a team…') + '</label><label>Week <select id="cl-w">' + E.weeks.map(function (w, i) { return '<option value="' + (i + 1) + '"' + (i === wi ? ' selected' : '') + '>' + (w.po ? 'Playoffs ' + w.po : 'Week ' + w.n) + (i === wi0 ? ' (now)' : '') + '</option>'; }).join('') + '</select></label></div>';
      var dates = DP.leagueDatesHtml ? DP.leagueDatesHtml() : '';   // the commissioner's own (league-notes.js)
      if (!t) { el.innerHTML = h + dates + ui.teamAsk('who plays when', true); U.qs('#cl-team', el).addEventListener('change', function (e) { DP.go('calendar', null, { team: e.target.value }); }); return; }
      var C = DP.calendarData(t, wi);
      if (C.past && !C.asPlayed && DP.loadWeek && !tried[wi]) {   // a finished week's lineups are in a file of their own
        tried[wi] = 1; el.innerHTML = h + '<p class="muted small">Loading that week\'s lineups…</p>';
        DP.loadWeek(C.w.n || wi + 1, function () { if (document.body.contains(el) && U.qs('#cl-w', el) && location.hash.indexOf('calendar') > 0) DP.pages.calendar.render(el, hsh); }); return;
      }
      var idleD = DP.idleDays(wi), off = function (d) { return idleD.indexOf(d) >= 0; };
      var dayLab = function (d) { var x = new Date(E.seasonStart + d * 864e5); return '<span>' + x.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }) + '</span><b>' + (x.getUTCMonth() + 1) + '/' + x.getUTCDate() + '</b>' + (off(d) ? '<span class="faint" title="No NHL games this day">off</span>' : ''); };
      var today = Math.round((Date.parse(E.now().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })) - E.seasonStart) / 864e5), next = C.days.indexOf(today) < 0 ? null : C.days.filter(function (d) { return d >= today && !off(d); })[0];   // (a day off isn't where to start looking)
      // the bench and the minors by the games they have; those without one are a line of names under the table (a deep farm was 15 empty rows)
      var rest = C.rows.filter(function (r) { return !r.start; }), idle = rest.filter(function (r) { return !r.n; }), busy = rest.filter(function (r) { return r.n; });
      var row = function (r) {
        return '<tr class="' + (r.start ? '' : 'cal-bench') + '"><td class="nw">' + ui.pos(r.p) + ui.plink(r.p) + (r.p.inj ? ' ' + ui.injBadge(r.p) : '') + (r.start ? r.gone && !C.past ? ' <span class="faint small">left, still counts</span>' : '' : ' <span class="faint small">' + (C.past ? 'didn\'t start' : r.ir ? 'IR slot' : r.p.fs === 'M' ? 'minors' : C.asPlayed && r.p.fs === 'A' ? 'in the next lineup' : 'bench') + '</span>') + '</td><td class="num"><b>' + r.n + '</b></td>' +
          C.days.map(function (d) { var g = r.by[d]; return g ? '<td class="cal-g' + (C.plays(r, d) ? '' : ' cal-out') + (r.b2b.indexOf(d) >= 0 ? ' b2b' : '') + '" title="' + esc((g[2] ? 'vs ' : '@ ') + g[1]) + (r.b2b.indexOf(d) >= 0 ? ' (second night of a back-to-back)' : '') + (C.plays(r, d) ? '' : ', out') + '">' + (g[2] ? '' : '@') + esc(g[1]) + (r.b2b.indexOf(d) >= 0 ? ui.icon('bolt') : '') + '</td>' : '<td class="cal-x"></td>'; }).join('') + '</tr>';
      };
      if (idleD.length) {   // the whole NHL off: say so, with the range of games teams play that week
        var gs = Object.keys(E.wg).map(function (k) { return E.wg[k][wi]; }), gmin = Math.min.apply(null, gs), gmax = Math.max.apply(null, gs);
        h += '<div class="u-mb callout info small">' + esc(DP.idleText(wi)) + '. NHL teams play ' + (gmin === gmax ? gmin : gmin + ' to ' + gmax) + ' games this week (' + esc(String(Object.keys(E.wg).filter(function (k) { return E.wg[k][wi] === gmin; }).length)) + ' teams have ' + gmin + ').</div>';
      }
      // when lineups lock: the first place a tester looked for it was this page
      var lkW = E.lockWeek(), lkN = function (x) { return U.wk(E.weeks[x]); };
      if (lkW !== null) h += '<p class="small" id="cal-lock">' + ui.icon('lock') + ' ' + (E.weekLocked(wi) ? esc(lkN(wi)) + '\'s lineups are locked. ' : '') + '<b>' + esc(lkN(wi > lkW ? wi : lkW)) + '</b> ' + esc(DP.lockText(wi > lkW ? wi : lkW)) + '.</p>';
      h += dates + '<div class="card flush"><div class="tbl-wrap"><table class="t small cal"><thead><tr><th>' + U.teamBadge(t) + ' ' + esc(U.teamName(t)) + '</th><th class="num">GP</th>' + C.days.map(function (d) { return '<th class="cal-d' + (d === today ? ' wk-now' : '') + (d === next ? ' wk-at' : '') + '"' + (d === today ? ' title="Today"' : '') + '>' + dayLab(d) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        '<tr class="cal-sum"><td><b>' + (C.set ? 'Starters playing' : 'Projected starters playing') + '</b>' + (C.gStarts ? ' <span class="faint small">skaters</span>' : '') + '</td><td class="num"><b>' + C.starts + '</b></td>' + C.perDay.map(function (n) { return '<td class="num"><b>' + n + '</b></td>'; }).join('') + '</tr>' +
        C.rows.filter(function (r) { return r.start; }).map(row).join('') + (busy.length ? '<tr><td class="small muted" style="padding-top:10px">' + (C.past ? 'Bench and minors, with a game that week' : 'Bench, minors and IR') + '</td><td colspan="' + (C.days.length + 1) + '"></td></tr>' + busy.map(row).join('') : '') + '</tbody></table></div></div>' +
        (idle.length ? '<p class="small u-mts"><span class="muted">No NHL games that week for ' + idle.length + ' on the bench, in the minors or on IR:</span> ' + idle.map(function (r) { return ui.plink(r.p); }).join(', ') + '.</p>' : '');
      h += '<p class="small muted">GP in the starters row = skater games from the ' + (C.set ? '' : 'projected ') + 'starters; goalies are left out of it' + (C.gStarts ? ' (the starting goalies\' teams have ' + C.gStarts + ' games between them)' : '') + ', since goalies play only the nights they start. Players in a Fantrax IR slot are listed with their NHL team\'s games, but they do not play while hurt. ' + (C.rows.some(function (r) { return r.start && r.out; }) ? 'A starter who is out isn\'t counted from today on (his games are pale). ' : '') + (C.set ? 'Starters = the lineup that locked for this week in Fantrax.' : 'Starters = the optimal lineup by weekly value (games × per-game value), as on the Team Hub; your Fantrax lineup may differ.') + '</p>';
      el.innerHTML = h;
      ui.toNow(U.qs('.tbl-wrap', el));
      U.qs('#cl-team', el).addEventListener('change', function (e) { DP.go('calendar', null, { team: e.target.value, w: hsh.q.w }); });
      U.qs('#cl-w', el).addEventListener('change', function (e) { DP.go('calendar', null, { team: hsh.q.team, w: +e.target.value === DP.planWeek() ? undefined : e.target.value }); });
    }
  };
})();
