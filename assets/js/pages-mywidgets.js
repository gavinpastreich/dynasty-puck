/* Dynasty Puck HQ - more widgets for My Page (registered through DP.regWidget from pages-mypage.js). */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  if (!DP.regWidget) return;
  var H = DP.myWidgetHelpers, reg = DP.regWidget;

  reg('feed', { name: 'League feed', ic: '📣', cat: 'league', team: 1, anyTeam: 1, ns: [6, 10, 20], n: 8, size: 2, desc: 'The latest trades, moves, line changes, value swings and results, for your team or everyone.', link: function () { return '#/feed'; },
    render: function (box, o, t) {
      box.innerHTML = '<p class="small muted">Loading…</p>';
      DP.loadFeed(function (items) { if (!H.alive(box)) return; box.innerHTML = DP.feedHtml(o.team === '*' ? DP.feedFold(items) : DP.feedFilter(items, { team: t }), o.n || 8); });
    } });
  reg('catprofile', { name: 'Category profile', ic: '🧩', cat: 'team', team: 1, desc: 'Your average weekly starter totals in each category against the league, with your rank.', link: function () { return '#/cats'; },
    render: function (box, o, t) { var s = DP.teamSummary()[t]; box.innerHTML = s && DP.C ? DP.C.catProfile(s.z, s.rank) : ''; } });
  reg('ranges', { name: 'Next week\'s ranges', ic: '📏', cat: 'week', team: 1, size: 2, desc: 'What your lineup should put up next week in each category (the middle 80% of outcomes), next to your opponent\'s.', link: function () { return '#/matchup'; },
    render: function (box, o, t) {
      var E = DP.E, wi = E.lockWeek(); if (wi === null) { box.innerHTML = '<p class="small muted">No lineup locks left.</p>'; return; }
      var g = DP.E.weekGames(wi + 1).filter(function (m) { return (m[1] === t || m[2] === t); })[0], opp = g ? (g[1] === t ? g[2] : g[1]) : null;
      var A = E.catVec(DP.weekLu(t, wi)), B = opp ? E.catVec(DP.weekLu(opp, wi)) : null, z = 1.2816;
      var f = function (c, v) { return c === 12 ? U.fmt(v, 2) : c === 13 ? U.rate(Math.min(1, v)) : U.fmt(Math.max(0, v), 0); };
      var q = function (p, x) { for (var k = 0, s = 0; k < p.length - 1; k++) { s += p[k]; if (s >= x) return k; } return k; };   // shutouts are counted: cv.sho
      var rng = function (cv, c) { if (E.CATS[c].k === 'SHO') return q(cv.sho.p, 0.1) + '–' + q(cv.sho.p, 0.9); var m = cv.mu[c], s = Math.sqrt(Math.max(0, cv.va[c])); return f(c, m - z * s) + '–' + f(c, m + z * s); };
      box.innerHTML = '<p class="u-mt0 u-mbs small muted">' + U.wk(E.weeks[wi]) + (opp ? ' vs ' + esc(U.teamName(opp)) : '') + ' · projected, optimal lineups · goalie categories assume the goalie minimum is met</p><div class="tbl-wrap"><table class="t small"><thead><tr><th>Cat</th><th class="num">' + U.teamShort(t) + ' expected</th><th class="num">range</th>' + (B ? '<th class="num">' + U.teamShort(opp) + ' expected</th><th class="num">range</th>' : '') + '</tr></thead><tbody>' +
        E.CATS.map(function (cat, c) { return '<tr><td><b>' + esc(cat.l) + '</b></td><td class="num">' + f(c, A.mu[c]) + '</td><td class="num muted">' + rng(A, c) + '</td>' + (B ? '<td class="num">' + f(c, B.mu[c]) + '</td><td class="num muted">' + rng(B, c) + '</td>' : '') + '</tr>'; }).join('') + '</tbody></table></div>';
    } });
  reg('upcoming', { name: 'Next four opponents', ic: '📆', cat: 'week', team: 1, desc: 'Your next four matchups with the projected chance to win each.', link: function () { return '#/matchup'; },
    render: function (box, o, t) {
      var E = DP.E, wi = E.lockWeek(); if (wi === null) { box.innerHTML = '<p class="small muted">No lineup locks left.</p>'; return; }
      var G = DP.meta.h2h.filter(function (m) { return m[0] > wi && (m[1] === t || m[2] === t); }).slice(0, 4);
      box.innerHTML = H.list(G.map(function (g) {
        var w = g[0] - 1, opp = g[1] === t ? g[2] : g[1], mc = DP.bestOdds(w, t);   // the Weekly Preview's number
        return H.li('Wk ' + g[0] + ' ' + U.teamChip(opp, { link: 1 }), '<b>' + U.odds(mc.win) + '</b> to win' + (mc.tie > 0.08 ? ' · ' + U.odds(mc.tie) + ' tie' : ''));
      }), 'No regular-season matchups left.');
    } });
  reg('outlook', { name: 'Games outlook', ic: '🗓️', cat: 'week', team: 1, desc: 'Expected skater games from your optimal lineup in each of the next four weeks, against the league average.', link: function () { return '#/schedule?tab=sos'; },
    render: function (box, o, t) {
      var E = DP.E, w0 = E.openFrom(), ws = []; for (var w = w0; w < Math.min(E.REG_WEEKS || 24, w0 + 4); w++) ws.push(w);
      if (!ws.length) { box.innerHTML = '<p class="small muted">No regular-season weeks left.</p>'; return; }
      var sg = function (tm, w) { var lu = DP.weekLu(tm, w).lu; return E.sum(lu.F.concat(lu.D).map(function (x) { return E.games(x.p, w).m; })); };
      box.innerHTML = H.list(ws.map(function (w) {
        var mine = sg(t, w), avg = E.sum(E.teams.map(function (tm) { return sg(tm, w); })) / E.teams.length, d = mine - avg;
        return H.li('Week ' + (w + 1), '<b class="num">' + U.fmt(mine, 1) + '</b> games · league ' + U.fmt(avg, 1) + ' (' + ui.delta(d, 1) + ')');
      }));
    } });
  reg('rivals', { name: 'Who has my number', ic: '⚔️', cat: 'league', team: 1, desc: 'Your category record against every team across the weeks played (all-play), best and worst.', link: function () { return '#/rivals'; },
    render: function (box, o, t) {
      var E = DP.E, W = H.finished(), rec = {};
      E.teams.forEach(function (x) { if (x !== t) rec[x] = { W: 0, L: 0, T: 0 }; });
      W.forEach(function (w) { E.teams.forEach(function (x) { if (x === t) return; E.catResults(w.vec[t], w.vec[x]).forEach(function (r) { if (r === 1) rec[x].W++; else if (r === 0) rec[x].T++; else rec[x].L++; }); }); });
      var rows = Object.keys(rec).map(function (x) { var r = rec[x], n = r.W + r.L + r.T; return { t: x, r: r, p: n ? (r.W + r.T / 2) / n : 0.5 }; }).sort(function (a, b) { return b.p - a.p; });
      if (!W.length) { box.innerHTML = '<p class="small muted">After week 1.</p>'; return; }
      var row = function (x) { return H.li(U.teamChip(x.t, { link: 1 }), '<span class="num">' + x.r.W + '-' + x.r.L + '-' + x.r.T + '</span> · ' + U.pct(x.p)); };
      // (the same line as on Rivalries: only teams on that side of even)
      var own = rows.filter(function (x) { return x.p > 0.5; }).slice(0, 3), foe = rows.filter(function (x) { return x.p < 0.5; }).slice(-3).reverse(), nobody = '<p class="small muted">Nobody so far.</p>';
      box.innerHTML = '<h3 class="mw-h">You own</h3>' + (own.length ? H.list(own.map(row)) : nobody) + '<h3 class="mw-h">They have your number</h3>' + (foe.length ? H.list(foe.map(row)) : nobody);
    } });
  reg('topassets', { name: 'My most valuable assets', ic: '💎', cat: 'team', team: 1, ns: [5, 8, 12], n: 6, desc: 'Your players and picks by dynasty value, with the 30-day trend.', link: function () { return '#/values'; },
    render: function (box, o, t) {
      var E = DP.E, P = H.roster(t).map(function (p) { return { p: p, v: p.DV || 0 }; }).concat(E.picksOf(t).map(function (pk) { return { pk: pk, v: E.pickValue(pk) }; })).sort(function (a, b) { return b.v - a.v; }).slice(0, o.n || 6);
      box.innerHTML = H.list(P.map(function (x) { return H.li(x.p ? ui.plink(x.p) + ' <span data-vt="' + esc(x.p.id) + '"></span>' : esc(E.pickLabel(x.pk)) + ' pick', '<b class="num">' + U.fmt(x.v, 1) + '</b>'); }));
      if (DP.fillValueTrends) DP.fillValueTrends(box);
    } });
  reg('trophies', { name: 'Trophy case', ic: '🏅', cat: 'team', team: 1, desc: 'The badges your team has earned this season (perfect weeks, streaks, records, heists...).', link: function () { return '#/records?view=badges'; },
    render: function (box, o, t) { box.innerHTML = '<p class="small muted">Loading…</p>'; if (DP.loadTrophies) DP.loadTrophies(function (T) { if (H.alive(box)) box.innerHTML = DP.trophyHtml(T[t] || []); }); } });
  reg('carriers', { name: 'Category carriers', ic: '🏋️', cat: 'team', team: 1, ns: [1, 2, 3], n: 2, size: 2, desc: 'Who produced your totals in each category this season (locked lineups).', link: function (t) { return '#/team/' + encodeURIComponent(t); },
    render: function (box, o, t) { var ns = H.finished().map(function (w) { return w.n; }); DP.loadWeeks(ns, function (details) { if (H.alive(box) && DP.carriers) box.innerHTML = DP.carriersHtml(DP.carriers(t, details), o.n || 2); }); } });
  reg('magic', { name: 'Clinch & elimination', ic: '🔢', cat: 'league', ns: [8, 14], n: 14, desc: 'Who has clinched, who is out, and the points that guarantee each team a place.', link: function () { return '#/playoffs'; },
    render: function (box, o) {
      var M = DP.playoffMath ? DP.playoffMath() : null; if (!M) { box.innerHTML = '<p class="small muted">After the first week.</p>'; return; }
      var rows = DP.E.teams.map(function (t) { return { t: t, m: M[t] }; }).sort(function (a, b) { return b.m.pts - a.m.pts; });
      box.innerHTML = H.list(rows.slice(0, o.n || 14).map(function (r) { var m = r.m; return H.li(U.teamChip(r.t, { link: 1 }) + (m.st === 'in' ? ' <span class="badge good">clinched</span>' : m.st === 'out' ? ' <span class="badge bad">out</span>' : ''), U.fmt(m.pts, 1) + ' pts' + (m.st === 'alive' ? ' · ' + U.fmt(m.need, 1) + ' more guarantee a place' : ''), r.t === DP.state.team ? 'mine' : ''); }));
    } });
  reg('rounds', { name: 'Odds by round', ic: '🎟️', cat: 'league', ns: [8, 14], n: 8, desc: 'Each team\'s chance to make the playoffs, the semifinal, the final and win it all.', link: function () { return '#/playoffs'; },
    render: function (box, o) {
      if (DP.early(0)) { box.innerHTML = '<p class="small muted">' + esc(DP.earlyText(0)) + '</p>'; return; }
      box.innerHTML = '<p class="small muted">Simulating the season…</p>';
      DP.getSim(function (res) {
        if (!H.alive(box)) return;
        box.innerHTML = '<div class="tbl-wrap"><table class="t small"><thead><tr><th>Team</th><th class="num">Playoffs</th><th class="num" title="Chance to reach round 2 (the last four)">Round 2</th><th class="num">Final</th><th class="num">Title</th></tr></thead><tbody>' + res.slice().sort(function (a, b) { return b.champ - a.champ || b.po - a.po; }).slice(0, o.n || 8).map(function (r) { return '<tr class="' + (r.t === DP.state.team ? 'mine' : '') + '"><td>' + U.teamChip(r.t, { link: 1 }) + '</td><td class="num">' + DP.poPct(r.po) + '</td><td class="num">' + DP.poPct(r.r2) + '</td><td class="num">' + DP.poPct(r.fin) + '</td><td class="num"><b>' + DP.poPct(r.champ, 1) + '</b></td></tr>'; }).join('') + '</tbody></table></div>';
      });
    } });
  reg('random', { name: 'Did you know?', ic: '💡', cat: 'custom', desc: 'A different fact from this season every time you open the page: records, streaks, carriers, close calls.', link: function () { return '#/records'; },
    render: function (box, o, t) {
      var E = DP.E, facts = [], R = DP.recordData ? DP.recordData() : null;
      if (R) R.cats.forEach(function (c) { if (c.best) facts.push('The season\'s best week in ' + E.CATS[c.c].name + ' belongs to ' + U.teamName(c.best.t) + ' (week ' + c.best.n + ').'); });
      if (R) R.streaks.forEach(function (x) { if (x.bestW >= 3) facts.push(U.teamName(x.t) + ' has won ' + x.bestW + ' matchups in a row this season.'); });
      if (DP.catStreaks) DP.catStreaks().cur.filter(function (x) { return x.n >= 4; }).forEach(function (x) { facts.push(U.teamName(x.t) + ' has ' + (x.k === 'W' ? 'won' : 'lost') + ' ' + E.CATS[x.c].name + ' ' + x.n + ' weeks running.'); });
      var lw = H.lastWeek(); if (lw && DP.closeCalls) DP.closeCalls(lw).slice(0, 3).forEach(function (x) { facts.push('Week ' + x.n + ' was decided by a hair in ' + E.CATS[x.c].name + ': ' + U.teamName(x.win) + ' over ' + U.teamName(x.lose) + '.'); });
      if (DP.tradePairs) { var N = DP.tradePairs(); if (N.pairs[0]) facts.push(U.teamName(N.pairs[0].a) + ' and ' + U.teamName(N.pairs[0].b) + ' have traded ' + N.pairs[0].n + ' times since 2025-26, more than any other pair.'); }
      if (!facts.length) { box.innerHTML = '<p class="small muted">After week 1.</p>'; return; }
      var f = facts[Math.floor(Math.random() * facts.length)];
      box.innerHTML = '<p class="u-m0">' + esc(f) + '</p><p class="u-mts u-mb0 small muted">' + facts.length + ' facts in the hat. Reload for another.</p>';
    } });
  reg('gmin', { name: 'Goalie minimum watch', ic: '🥅', cat: 'week', desc: 'Teams below the goalie minimum this week and the starts they have left.', link: function () { return '#/live'; },
    render: function (box) {
      var W = DP.goalieWatch ? DP.goalieWatch(DP.league.score) : [];
      box.innerHTML = W.length ? H.list(W.map(function (x) { return H.li(U.teamChip(x.t, { link: 1 }) + (x.risk === 'high' ? ' <span class="badge bad">at risk</span>' : x.risk === 'some' ? ' <span class="badge warn">tight</span>' : ''), x.gp + ' GP · needs ' + x.need + ' · ~' + U.fmt(x.left, 1) + ' left', x.t === DP.state.team ? 'mine' : ''); })) : '<p class="small muted">Every team in a live matchup has met the minimum (or no week is being played).</p>';
    } });
  reg('upside', { name: 'Biggest upside', ic: '🎯', cat: 'players', team: 1, anyTeam: 1, ns: [5, 8, 12], n: 6, desc: 'Players whose good-case dynasty value (ceiling) is furthest above their expected value, on your roster or anywhere.', link: function () { return '#/values'; },
    render: function (box, o, t) {
      var E = DP.E, R = E.P.filter(function (p) { return (o.team === '*' ? (p.gm || p.DV > 1) : p.gm === t); }).map(function (p) { var r = E.dvRange(p); return { p: p, r: r, up: r.hi - p.DV }; }).sort(function (a, b) { return b.up - a.up; });
      box.innerHTML = H.list(R.slice(0, o.n || 6).map(function (x) { return H.li(ui.plink(x.p) + ' <span class="faint small">' + Math.floor(x.p.age || 0) + 'y' + (o.team === '*' ? ' · ' + esc(x.p.gm ? U.teamName(x.p.gm) : 'FA') : '') + '</span>', U.fmt(x.r.lo, 0) + ' / <b>' + U.fmt(x.p.DV, 1) + '</b> / ' + U.fmt(x.r.hi, 0)); }));
    } });
})();
