/* Dynasty Puck HQ - Playoff Race: this week, for the teams near the cut line. Who is in and out as the standings are now and
   how far apart, which of this week's other matchups help the chosen team and by how much, what is riding on each matchup, and
   who can clinch or be eliminated this week.
   Cheer for: E.simSeason({cheer: 1}) re-decides each of the week's matchups both ways inside every simulated season with
   everything else held. Settled this week: DP.raceWeek, on the exact tests behind the Playoff Picture's "clinched" and
   "eliminated" (DP.poExact), so nothing here is a guess. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var N = 1500;

  // ---------------------------------------------------------------- the line: today's order, as the league seeds it
  // rows best first: {t, pts, seed, in, gap (points clear of the first team out, or behind the last one in)}
  DP.raceLine = function () {
    var E = DP.E, act = E.actual(); if (!act || act.odd || !act.done) return null;
    var PO = DP.meta.playoffs || {}, nPO = PO.teams || 8, divs = (DP.league.fantrax || {}).divisions || {};
    var pts = {}; E.teams.forEach(function (t) { var r = act.rec[t] || { W: 0, T: 0 }; pts[t] = r.W + r.T / 2; });
    var W = function (t) { return (act.rec[t] || {}).W || 0; };
    var fx = act.list.map(function (r) { return r.t; });   // exact ties in Fantrax's order, as on every other page (two teams at 87-75-18 went by their team codes here)
    var order = E.teams.slice().sort(function (a, b) { return pts[b] - pts[a] || W(b) - W(a) || fx.indexOf(a) - fx.indexOf(b); });
    if (PO.divisionWinnersTopSeeds) {
      var seen = {}, win = order.filter(function (t) { var d = divs[t]; if (!d || seen[d]) return false; seen[d] = 1; return true; });
      order = win.concat(order.filter(function (t) { return win.indexOf(t) < 0; }));
    }
    var lastIn = order[nPO - 1], firstOut = order[nPO];
    return { done: act.done, nPO: nPO, lastIn: lastIn, firstOut: firstOut, rows: order.map(function (t, i) {
      return { t: t, pts: pts[t], seed: i + 1, in: i < nPO, gap: i < nPO ? (firstOut ? pts[t] - pts[firstOut] : null) : pts[t] - pts[lastIn], rec: act.rec[t] };
    }) };
  };

  // ---------------------------------------------------------------- settled this week (exact)
  // DP.firstSettle: the earliest week anyone could clinch / be out at all (an upper bound: 15-0 wins with every rival held to 0).
  // Before the first of those weeks "clinched", "eliminated" and the points for it say nothing: Playoff odds leaves them out till then
  DP.firstSettle = function () {
    var E = DP.E, act = E.actual(); if (!act || act.odd || act.done >= E.REG_WEEKS) return null;
    var wk = act.done + 1, o = { wk: wk, in: null, out: null }, nPO = (DP.meta.playoffs || {}).teams || 8, divs = (DP.league.fantrax || {}).divisions || {}, T = E.teams, ix = {}, full = 2 * E.NC;
    var p2 = T.map(function (t) { var r = act.rec[t] || { W: 0, T: 0 }; return Math.round(2 * r.W + r.T); }), key = wk + '|' + p2.join();
    if (DP._settle && DP._settle.key === key) return DP._settle.o;   // (every page of the race asks; about 30 ms on a laptop)
    var before = DP.playoffMath(), sure = T.map(function (t) { return DP.missAbove(t, divs, nPO); }); T.forEach(function (t, i) { ix[t] = i; });
    var all = DP.meta.h2h.filter(function (g) { return g[0] >= wk && g[0] <= E.REG_WEEKS && ix[g[1]] !== undefined && ix[g[2]] !== undefined; });
    for (var w = wk; w <= E.REG_WEEKS && (o.in === null || o.out === null); w++) {
      var span = w - wk + 1, tail = all.filter(function (g) { return g[0] > w; }).map(function (g) { return [ix[g[1]], ix[g[2]]]; });
      T.forEach(function (t, x) {
        if (before[t].st !== 'alive') return;
        var a = p2.slice(), b = p2.map(function (v) { return v + full * span; }); a[x] += full * span; b[x] -= full * span;
        if (o.in === null && DP.poExact(t, a, tail, divs, nPO, sure[x]) === 'in') o.in = w;
        if (o.out === null && DP.poExact(t, b, tail, divs, nPO, sure[x]) === 'out') o.out = w;
      });
    }
    DP._settle = { key: key, o: o }; return o;
  };
  // For the first unplayed week: which teams can clinch a playoff place or be eliminated in it.
  //   inAt: category points (W + T/2) in its own matchup that clinch a place whatever the other results are
  //   outAt: with this many or fewer it is out whatever the other results are
  //   inHelp / outHelp: possible this week, but only with other results going one way (example = those results)
  DP.raceWeek = function () {
    var E = DP.E, act = E.actual(); if (!act || act.odd) return null;
    var wk = act.done + 1; if (wk > E.REG_WEEKS) return null;
    var PO = DP.meta.playoffs || {}, nPO = PO.teams || 8, divs = (DP.league.fantrax || {}).divisions || {}, T = E.teams, ix = {};
    T.forEach(function (t, i) { ix[t] = i; });
    var full = 2 * E.NC;   // half-points in a matchup
    var p2 = T.map(function (t) { var r = act.rec[t] || { W: 0, T: 0 }; return Math.round(2 * r.W + r.T); });
    var all = DP.meta.h2h.filter(function (g) { return g[0] >= wk && g[0] <= E.REG_WEEKS && ix[g[1]] !== undefined && ix[g[2]] !== undefined; }).map(function (g) { return [g[0], ix[g[1]], ix[g[2]]]; });
    var pairs = function (f) { return all.filter(f).map(function (g) { return [g[1], g[2]]; }); };
    var later = pairs(function (g) { return g[0] > wk; }), now = pairs(function (g) { return g[0] === wk; });
    var test = function (x, pts, games) { return DP.poExact(T[x], pts, games, divs, nPO, DP.missAbove(T[x], divs, nPO)); };
    var out = { wk: wk, teams: {}, firstIn: null, firstOut: null };
    var before = DP.playoffMath();
    T.forEach(function (t, x) {
      if (before[t].st !== 'alive') { out.teams[t] = { st: before[t].st }; return; }
      var mine = now.filter(function (g) { return g[0] === x || g[1] === x; })[0], o = { st: 'alive', inAt: null, outAt: null, inHelp: null, outHelp: null };
      out.teams[t] = o; if (!mine) return;
      var y = mine[0] === x ? mine[1] : mine[0], rest = now.filter(function (g) { return g !== mine; }), open = rest.concat(later);
      var after = function (h) { var p = p2.slice(); p[x] += h; p[y] += full - h; return p; };
      // its own matchup alone: more points never hurt, so halve the interval
      if (test(x, after(full), open) === 'in') { var lo = 0, hi = full; while (lo < hi) { var m = (lo + hi) >> 1; if (test(x, after(m), open) === 'in') hi = m; else lo = m + 1; } o.inAt = lo / 2; }
      if (test(x, after(0), open) === 'out') { lo = 0; hi = full; while (lo < hi) { m = (lo + hi + 1) >> 1; if (test(x, after(m), open) === 'out') lo = m; else hi = m - 1; } o.outAt = lo / 2; }
      // with help: first a bound (every other team held to nothing / given everything), then real results: each of the
      // other matchups swept by one side, the other, or split
      var help = function (h, want, others) {
        var b = after(h); rest.forEach(function (g) { b[g[0]] += others; b[g[1]] += others; });
        if (test(x, b, later) !== want) return null;
        var opts = [[full, 0], [0, full], [full / 2, full / 2]], n = rest.length, tot = Math.pow(3, n);
        for (var c = 0; c < tot; c++) {
          var p = after(h), k = c, ex = [];
          for (var i = 0; i < n; i++) { var r = opts[k % 3]; k = (k - k % 3) / 3; p[rest[i][0]] += r[0]; p[rest[i][1]] += r[1]; ex.push([T[rest[i][0]], T[rest[i][1]], r[0] / 2, r[1] / 2]); }
          if (test(x, p, later) === want) return ex;
        }
        return null;
      };
      if (o.inAt === null) o.inHelp = help(full, 'in', 0);
      if (o.outAt === null) o.outHelp = help(0, 'out', full);
    });
    var F = DP.firstSettle(); out.firstIn = F.in; out.firstOut = F.out;   // the earliest week it could happen to anybody
    return out;
  };

  // ---------------------------------------------------------------- cheer for
  // each of the week's matchups the team isn't in: {a, b, want (the side whose win helps), d (points of playoff odds between the
  // two results), pw (chance that side wins)}, biggest first
  DP.cheerFor = function (cheer, t) {
    return cheer.filter(function (g) { return g.a !== t && g.b !== t; }).map(function (g) {
      var d = g.poA[t] - g.poB[t], live = DP.liveOdds && DP.league.score && DP.league.score.week === g.wk + 1 && DP.league.score.teams ? DP.liveOdds(g.a, g.b) : null;
      var pa = live ? live.win : g.pA, pb = live ? live.loss : g.pB;
      return { a: g.a, b: g.b, want: d >= 0 ? g.a : g.b, over: d >= 0 ? g.b : g.a, d: Math.abs(d), pw: d >= 0 ? pa : pb, live: !!live, done: DP.liveOver(live) ? DP.overText(d >= 0 ? pa : pb, live.tie) : null, hi: d >= 0 ? g.poA[t] : g.poB[t], lo: d >= 0 ? g.poB[t] : g.poA[t] };
    }).sort(function (x, y) { return y.d - x.d; });
  };
  var CH = null;
  function getCheer(alive, cb) {
    var E = DP.E; if (CH && CH.v === E.version) return cb(CH.c);
    // after the page's first draw: the first slice of seasons used to hold it up
    setTimeout(function () { E.simSeason({ n: N, cheer: 1, alive: alive, then: function (res) { CH = { v: E.version, c: res.cheer || [] }; cb(CH.c); } }); }, 60);
  }

  // this week's stakes, a row per team grouped by matchup (moved here from the Playoff Picture)
  DP.stakesTable = function (sim, me) {
    var ST = DP.stakes(sim), E = DP.E, wl = function (x) { return DP.poWithScore(x.po, x.poLive, ' with the score'); };
    if (!ST || !ST.games.length) return '<p class="small muted">No regular-season week left to decide.</p>';
    return '<p class="small">Week ' + ST.n + (ST.final ? ' (over, not in the standings yet: chances to win are its results)' : DP.scoreOld(DP.league.score) && ST.live ? ' (over, but its last days aren\'t in here yet: chances to win are the last ones seen)' : ST.live ? ' (in progress: chances to win are the live odds)' : '') + '.</p><div class="tbl-wrap"><table class="t hasstick"><thead><tr><th>Matchup</th><th class="stick">Team</th><th class="num">Chance to win</th><th class="num">Playoff odds</th><th class="num" title="Playoff odds if they win the week / if they lose it">If win / lose</th><th class="num" title="Playoff odds if they win minus if they lose, in points">Swing</th><th class="num">Title win / lose</th></tr></thead><tbody>' +
      ST.games.map(function (g, i) {
        return [g.a, g.b].map(function (x, k) {
          return '<tr class="' + (x.t === me ? 'mine' : '') + '">' + (k ? '' : '<td rowspan="2" class="small po-m">' + (i === 0 ? '<span class="badge warn">Matchup of the week</span>' : '#' + (i + 1)) + (g.tie >= 0.005 ? '<div class="faint">tie ' + U.odds(g.tie) + '</div>' : '') + '</td>') + '<td class="stick">' + U.teamChip(x.t, { link: 1 }) + '</td><td class="num">' + U.odds(x.pw, 0, ST.live && DP.liveOver(DP.liveOdds(g.a.t, g.b.t))) + '</td><td class="num">' + DP.poPct(x.po) + (wl(x) ? '<br><span class="small nw" title="With the week\'s live score: the odds if they win, tie or lose it, weighted by the live chances">' + wl(x) + '</span>' : '') + '</td><td class="num nowrap">' + (x.sure ? '<span class="faint" title="One side wins this matchup in every simulated season, so there is no other result to compare with">–</span>' : '<span class="good">' + DP.poPct(x.poW) + '</span> / <span class="bad">' + DP.poPct(x.poL) + '</span>') + '</td><td class="num"><b>' + (x.sw >= 0.005 ? '±' + U.fmt(x.sw * 100, 0) : '0') + '</b></td><td class="num small">' + (x.chW + x.chL > 0.002 ? DP.poPct(x.chW, 1) + ' / ' + DP.poPct(x.chL, 1) : '–') + '</td></tr>';
        }).join('');
      }).join('') + '</tbody></table></div><p class="small muted">Swing = playoff odds if they win minus if they lose, in points. From ' + (E._bsim ? E._bsim.n : 1500).toLocaleString('en-US') + ' simulated seasons, so small differences are noise.' + (ST.live ? ' Playoff odds play week ' + ST.n + ' out from the nightly whole-week projection (not the score so far), as everywhere on the site. "With the score" under them, where it changes the number, weights the odds if they win, tie or lose by the live chances, so it counts how the matchup stands (the other matchups as projected).' : '') + '</p>';
  };

  function settled(me) {
    var X = DP.raceWeek(); if (!X) return '<p class="small muted">The regular season is over.</p>';
    var E = DP.E, li = [], pt = function (v) { return U.fmt(v, v % 1 ? 1 : 0); }, nm = function (t) { return U.teamChip(t, { link: 1 }); };
    var games = function (ex) { return ex.map(function (g) { return g[2] === g[3] ? esc(U.teamName(g[0])) + ' and ' + esc(U.teamName(g[1])) + ' split' : esc(U.teamName(g[2] > g[3] ? g[0] : g[1])) + ' sweep ' + esc(U.teamName(g[2] > g[3] ? g[1] : g[0])); }).join('; '); };
    var done = E.teams.filter(function (t) { return X.teams[t].st !== 'alive'; });
    E.teams.slice().sort(function (a, b) { return (b === me) - (a === me); }).forEach(function (t) {
      var o = X.teams[t]; if (o.st !== 'alive') return;
      if (o.inAt !== null) li.push('<li>' + nm(t) + ' <span class="badge good">can clinch</span> <span>with at least <b>' + pt(o.inAt) + ' of ' + E.NC + '</b> category points this week, whatever else happens.</span></li>');
      else if (o.inHelp) li.push('<li>' + nm(t) + ' <span class="badge good">can clinch with help</span> <span class="small">It needs a big win and other results too, for example: ' + games(o.inHelp) + '.</span></li>');
      if (o.outAt !== null) li.push('<li>' + nm(t) + ' <span class="badge bad">can be eliminated</span> <span>with <b>' + pt(o.outAt) + ' or fewer</b> category points this week, whatever else happens.</span></li>');
      else if (o.outHelp) li.push('<li>' + nm(t) + ' <span class="badge bad">could be eliminated</span> <span class="small">Only with a heavy loss and other results too, for example: ' + games(o.outHelp) + '.</span></li>');
    });
    var wkTxt = function (w) { return w === null ? 'not before the season\'s last week' : 'week ' + w + ' at the earliest'; }, some = function (st) { return done.some(function (t) { return X.teams[t].st === st; }); };
    return (done.length ? '<p class="small">Already settled: ' + done.map(function (t) { return nm(t) + ' ' + (X.teams[t].st === 'in' ? 'in' : 'out'); }).join(', ') + '.</p>' : '') +
      (li.length ? '<ul class="list-plain racelist">' + li.join('') + '</ul>' : done.length === E.teams.length ? '<p>Every team is in or out: nothing is left to settle.</p>' :
        '<p>Nobody can clinch a place or be eliminated in week ' + X.wk + '. The ' + (some('in') ? 'next' : 'first') + ' clinch: ' + wkTxt(X.firstIn) + '; the ' + (some('out') ? 'next' : 'first') + ' elimination: ' + wkTxt(X.firstOut) + '.</p>');
  }

  var LAST = null;   // the page drawn last, and for whom: a new live score draws it again where it stands
  DP.pages.race = {
    title: 'This week\'s race',
    render: function (el, hsh) {
      var E = DP.E, me = (hsh && hsh.q && E.rosters[hsh.q.team] ? hsh.q.team : null) || DP.state.team, L = DP.raceLine(), act = E.actual(), wk = act && !act.odd ? act.done + 1 : null;
      var h = '<div class="page-head"><h1>' + DP.pageHead('race') + '</h1><p class="sub">How far every team is from the last playoff place, which other results help you this week, and what can be settled.</p></div>';
      if (DP.early(0)) { el.innerHTML = h + DP.earlyHtml(0, me); return; }
      var wif = DP.whatIfCard && DP.scenarioWeeks().length ? '<details class="u-mt card fold" id="rc-whatif"' + (hsh && hsh.q && hsh.q.f ? ' open' : '') + '><summary>' + DP.whatIfHead() + '</summary></details>' : '';
      // closed, and its odds are only worked out once somebody opens it (every matchup of the next weeks)
      var whatIf = function () {
        var c = U.qs('#rc-whatif', el), done = false; if (!c) return;
        var run = function () { if (c.open && !done) { done = true; DP.whatIfCard(c, hsh && hsh.q && hsh.q.f); } };
        c.addEventListener('toggle', run); run();
      };
      if (!L || wk > E.REG_WEEKS) { el.innerHTML = h + '<div class="card"><p>' + (L ? 'The regular season is over: the bracket is under <a href="#/playoffs">Playoff odds</a>.' : 'The race starts with the first week\'s results.') + '</p></div>' + (L ? '' : wif); if (!L) whatIf(); return; }
      // a week that is over and not in the standings yet: nobody is left to cheer for, and what "can" be settled has been
      var sc = DP.league.score, old = DP.scoreOld(sc) && sc.week === wk, over = old || !!(sc && sc.final && sc.teams && sc.week === wk);   // (old: this copy is older than the end of that week)
      if (old) h += '<div class="callout"><b>Week ' + wk + ' is over</b>, but its last days aren\'t in here yet: this page moves on with the next refresh. What it says about week ' + wk + ' is from the last score seen.</div>';
      else if (over) h += '<div class="callout"><b>Week ' + wk + ' is over</b> and its results are on the <a href="#/live">Live Scoreboard</a>, but they aren\'t in the standings yet. This page moves on to the next week as soon as they are.</div>';
      h += '<div class="card" id="rc-cheer-card"><h2>Who to cheer for in week ' + wk + '</h2><div class="controls"><label>Team ' + ui.teamSelect('rc-team', me, 'Choose a team…') + '</label></div><div id="rc-cheer">' + (me ? '<div class="rc-wait">' + DP.simWait('Re-deciding this week\'s matchups in ' + N.toLocaleString('en-US') + ' simulated seasons…') + '</div>' : '<p class="small muted">Choose a team to see which of this week\'s other results help it.</p>') + '</div></div>';
      h += '<div class="card flush"><h2>Around the line</h2><div class="hint">The standings after ' + L.done + ' week' + (L.done === 1 ? '' : 's') + ', seeded as the playoffs would be (' + ((DP.meta.playoffs || {}).divisionWinnersTopSeeds ? 'division leaders first, ' : '') + L.nPO + ' teams). Points = category wins plus half the ties. ' + (DP.midWeekNote() ? 'Week ' + wk + (over ? ' is over but isn\'t in the points yet; the odds still' : ' is in progress and isn\'t in the points yet; the odds') + ' play it from ' + (old ? 'the last refresh\'s' : 'last night\'s') + ' projection.' : '') + '</div><div id="rc-line" class="u-pad u-padb">' + DP.simWait('…', 1) + '</div><p class="small muted u-pad u-padb" id="rc-why" hidden></p></div>';
      h += '<div class="card"><h2>Can be settled this week</h2><div id="rc-set"><p class="muted small">Working through the results…</p></div><p class="small muted">Exact, from the schedule and the standings: no simulation in this one.</p></div>';
      h += '<div class="card" data-fold="Every team\'s playoff odds with a win and with a loss this week"><h2>What is riding on each matchup</h2><div class="hint">Both teams\' playoff odds if they win the week and if they lose it, and the title odds for teams that have any. The order goes by how much those odds can still move, title odds counted three times, and by how open the matchup still is.</div><div id="po-stakes">' + DP.simWait() + '</div></div>' + wif;
      el.innerHTML = h;
      // drawn again in place: what was on the screen stays until the new odds are worked out (the table was
      // empty for a moment with each new score)
      var was = ui._again && !ui.restore && LAST && LAST.me === me && LAST.wk === wk ? LAST.el : null; LAST = { el: el, me: me, wk: wk };
      if (was) ['rc-cheer', 'rc-set', 'rc-line', 'rc-why', 'po-stakes'].forEach(function (id) { var a = U.qs('#' + id, was), b = U.qs('#' + id, el); if (a && b && a._table) ui.tableStay(a, b); else if (a && b && a.innerHTML) { b.innerHTML = a.innerHTML; b.hidden = a.hidden; } });
      setTimeout(whatIf, 60);   // the last card, with every matchup's odds to work out: after the page's first draw
      var alive = function () { return document.body.contains(U.qs('#rc-cheer', el)) && U.qs('#rc-cheer', el) !== null; };
      U.qs('#rc-team', el).addEventListener('change', function (e) { DP.go('race', null, { team: e.target.value !== DP.state.team ? e.target.value : undefined, f: U.parseHash().q.f }); });
      setTimeout(function () { var b = U.qs('#rc-set', el); if (b && alive()) b.innerHTML = settled(me); }, 30);
      DP.getSim(function (sim) { DP.warmOdds(function () {
        if (!alive()) return;
        var by = {}; sim.forEach(function (r) { by[r.t] = r; });
        U.qs('#po-stakes', el).innerHTML = DP.stakesTable(sim, me);
        var opp = {}; DP.meta.h2h.filter(function (g) { return g[0] === wk; }).forEach(function (g) { opp[g[1]] = g[2]; opp[g[2]] = g[1]; });
        var ST = DP.stakes(sim), st = {}; if (ST) ST.games.forEach(function (g) { st[g.a.t] = g.a; st[g.b.t] = g.b; });
        var line = function () {
          if (!alive()) return;
          var V = DP.values, od = V && V.odds, tr = function (t) { var v = od && od[t] && od[t].po, j = V && V.ref ? V.ref[2] : null; return v && j !== null && v[j] !== null && v[j] !== undefined ? v[v.length - 1] - v[j] : null; };
          ui.table(U.qs('#rc-line', el), {
            rows: L.rows, sort: 'seed', desc: false, csv: 'playoff-race.csv', rowCls: function (r) { return (r.t === me ? 'mine' : '') + (r.seed === L.nPO ? ' cutline' : ''); },
            cols: [
              { k: 'seed', l: 'Seed', cls: 'num', v: function (r) { return r.seed; }, f: function (r) { return r.in ? String(r.seed) : '<span class="faint">' + r.seed + '</span>'; } },
              { k: 't', ph: 1, l: 'Team', v: function (r) { return U.teamName(r.t); }, f: function (r) { return U.teamChip(r.t, { link: 1, b: 1 }); } },
              { k: 'pts', l: 'Points', cls: 'num', v: function (r) { return r.pts; }, f: function (r) { return U.fmt(r.pts, 1); } },
              { k: 'gap', ph: 1, l: 'To the line', cls: 'num', v: function (r) { return r.gap; }, f: function (r) { return r.gap === null ? '–' : r.in ? '<span class="good">' + U.fmt(Math.max(0, r.gap), 1) + ' clear</span>' : r.gap === 0 ? 'level' : '<span class="bad">' + U.fmt(-r.gap, 1) + ' back</span>'; }, title: 'Points clear of the best team outside, or behind the last team inside' },
              { k: 'po', ph: 1, l: 'Playoffs', cls: 'num', v: function (r) { return by[r.t].po; }, f: function (r) { return '<b>' + DP.poPct(by[r.t].po) + '</b>'; } }
            ].concat(od ? [{ k: 'tr', l: DP.valueWin ? 'Odds, ' + DP.valueWin(2) : 'Trend', cls: 'num', v: function (r) { return tr(r.t); }, f: function (r) { var d = tr(r.t); return d === null ? '–' : Math.abs(d) < 0.005 ? '<span class="faint">steady</span>' : ui.delta(d * 100, 0); }, title: 'Change in playoff odds, in points' }] : [], [
              { k: 'opp', l: 'Week ' + wk, v: function (r) { return opp[r.t] ? U.teamName(opp[r.t]) : ''; }, f: function (r) { var x = st[r.t], c = opp[r.t] ? U.teamChip(opp[r.t], { link: 1 }) : ''; return !c ? '–' : x && x.over ? '<span class="small muted">' + { won: 'beat', lost: 'lost to', level: 'level with' }[x.over] + '</span> ' + c : (x ? '<span class="small">' + U.odds(x.pw) + ' to beat</span> ' : '<span class="small muted">vs</span> ') + c; }, cls: 'nowrap', title: 'This team\'s opponent in the week, and its chance to win' }
            ])
          });
        };
        var wb = U.qs('#rc-why', el), why = DP.oddsWhy ? DP.oddsWhy(sim, true) : ''; if (wb) { wb.innerHTML = why; wb.hidden = !why; }
        line(); if (DP.loadValues && !DP.values) DP.loadValues(function () { line(); });
        if (me) getCheer(alive, function (C) {
          var box = U.qs('#rc-cheer', el); if (!box) return;
          var rows = DP.cheerFor(C, me), big = rows.filter(function (r) { return r.d >= 0.01; }), x = st[me], own = x ? Math.abs(x.poW - x.poL) : 0, who = me === DP.state.team ? 'You' : esc(U.teamName(me));
          var head = by[me].po > 0.995 ? '<p>' + who + (who === 'You' ? ' are' : ' is') + ' all but in (' + DP.poPct(by[me].po, 1) + '): other results hardly matter for a place.</p>' : by[me].po < 0.005 ? '<p>' + who + (who === 'You' ? ' are' : ' is') + ' all but out (' + DP.poPct(by[me].po, 1) + '): other results hardly matter for a place.</p>' :
            '<p>Playoff odds <b>' + DP.poPct(by[me].po) + '</b>' + (x && x.sure ? '. The matchup with ' + esc(U.teamName(opp[me])) + ' ends the same way in every simulated season, so these odds already count it.' : x ? ': <b>' + DP.poPct(x.poW) + '</b> if ' + (who === 'You' ? 'you' : 'they') + ' beat ' + esc(U.teamName(opp[me])) + ', <b>' + DP.poPct(x.poL) + '</b> if ' + (who === 'You' ? 'you' : 'they') + ' lose.' + (own < 0.01 ? ' It hardly changes either way.' : !big.length || own >= big[0].d ? ' That matters most.' : '') : '.') + (big.length ? (own < 0.01 ? ' The other results, in order:' : ' Then the other results, in order:') : ' None of the other results moves them by a full point.') + '</p>';
          // nothing in it matters: a table of "nothing" helps nobody (settled either way: a link to what does)
          if (!rows.some(function (r) { return r.d >= 0.005; })) {
            box.innerHTML = head + (by[me].po <= 0.995 && by[me].po >= 0.005 ? '' : '<p class="small"><a href="' + (by[me].po < 0.005 ? U.hash('picks', null, { at: 'p-race' }) : U.hash('playoffs')) + '">' + (by[me].po < 0.005 ? 'What losing and winning mean for ' + (who === 'You' ? 'your' : 'their') + ' pick: Draft Picks' : 'Who ' + (who === 'You' ? 'you' : 'they') + ' could meet: the bracket') + '</a></p>');
            return;
          }
          box.innerHTML = head + (rows.length ? '<div class="tbl-wrap"><table class="t"><thead><tr><th>Cheer for</th><th class="num" title="Your playoff odds if they win minus if they lose, in points">Worth</th><th class="fxc-ph">Against</th><th class="num po-od">' + (who === 'You' ? 'Your' : esc(U.poss(U.teamName(me)))) + ' playoff odds if they win / lose</th><th class="num no-ph">Chance they win</th></tr></thead><tbody>' + rows.map(function (r) {
            var none = r.d < 0.005;   // (one number then: "nothing" stood beside 96% / 95%, 95.5 and 95.4 before rounding)
            return '<tr' + (r.d < 0.01 ? ' class="faint"' : '') + '><td>' + U.teamChip(r.want, { link: 1, b: 1 }) + '<div class="ph-only small muted po-over">' + (r.done ? 'over ' + esc(U.teamName(r.over)) + ': ' + r.done : U.odds(r.pw) + ' to beat ' + esc(U.teamName(r.over)) + (r.live ? ', live' : '')) + '</div></td><td class="num nowrap">' + (none ? 'nothing' : '<b>+' + U.fmt(r.d * 100, 1) + '</b>') + '</td><td class="fxc-ph">' + U.teamChip(r.over, { link: 1 }) + '</td><td class="num">' + (none ? DP.poPct((r.hi + r.lo) / 2) + ' either way' : DP.poPct(r.hi) + ' / ' + DP.poPct(r.lo)) + '</td><td class="num no-ph">' + (r.done ? '<b>' + r.done + '</b>' : U.odds(r.pw) + (r.live ? ' <span class="faint">live</span>' : '')) + '</td></tr>';
          }).join('') + '</tbody></table></div><p class="small muted">Each matchup is re-decided both ways in ' + N.toLocaleString('en-US') + ' simulated seasons with everything else the same. Differences under about half a point are noise.' + (rows.some(function (r) { return r.live && !r.done; }) ? ' "Live" is the chance with this week\'s score so far; the odds play the week from the nightly projection.' : '') + '</p>' : '');
        });
      }, alive); });
    }
  };
})();
