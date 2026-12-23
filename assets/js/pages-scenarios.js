/* Dynasty Puck HQ - Scenario Builder: pick winners for upcoming matchups and see every team's playoff and title odds
   re-simulated. The season simulation (E.simSeason) takes the picks as `force`: a picked matchup is re-drawn until the
   picked team wins it (so the categories it wins come from the same model, only conditioned on the result). Compared
   with the Season Sim itself (E.baseSim: 1,500 seasons, its seed), the picks run with the same size and seed, and the
   re-draws of a picked matchup use a random stream of their own, so the other games are drawn exactly as without the pick
   (ninth data audit: this page ran its own 2,000 seasons with another seed, so with no picks it disagreed with the Season
   Sim by up to 2 points, and its "changes" carried about 1 point of noise). Picks live in the link, so a scenario can be
   shared. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var N = 1500;   // = E.baseSim's size; its seed is the simulation's default

  DP.scenarioWeeks = function () {
    var E = DP.E, act = E.actual(), done = act && !act.odd ? act.done : 0;
    return [done + 1, done + 2].filter(function (n) { return n <= (E.REG_WEEKS || 24); });
  };
  // picks: { 'n|a|b': 1 (a wins) or -1 (b wins) }, in the link as n.a.b.r joined by '~' (team codes can contain dots, so
  // they are URI-encoded)
  DP.encodePicks = function (P) { return Object.keys(P).map(function (k) { var x = k.split('|'); return [x[0], encodeURIComponent(x[1]), encodeURIComponent(x[2]), P[k]].join('!'); }).join('~'); };
  DP.decodePicks = function (s) { var P = {}; String(s || '').split('~').forEach(function (x) { var y = x.split('!'); if (y.length === 4 && (+y[3] === 1 || +y[3] === -1)) P[y[0] + '|' + decodeURIComponent(y[1]) + '|' + decodeURIComponent(y[2])] = +y[3]; }); return P; };
  // done(result) given: both seasons are simulated a slice at a time (in one go a phone-speed CPU froze for about five
  // seconds; the numbers are the same), and alive() false stops it. Without done it answers at once.
  DP.runScenario = function (P, n, done, alive) {
    var E = DP.E, o1 = { n: n || N }, o2 = { n: n || N, force: P }, base0 = !n || n === N ? E.baseSim() : null;
    var fin = function (base, sc) {
      var by = {};
      base.forEach(function (r) { by[r.t] = { t: r.t, po0: r.po, ch0: r.champ, seed0: r.avgSeed }; });
      sc.forEach(function (r) { var o = by[r.t]; o.po = r.po; o.ch = r.champ; o.seed = r.avgSeed; o.dPo = r.po - o.po0; o.dCh = r.champ - o.ch0; });
      return E.teams.map(function (t) { return by[t]; }).sort(function (a, b) { return b.po - a.po || b.ch - a.ch; });
    };
    if (!done) return fin(base0 || E.simSeason(o1), Object.keys(P).length ? E.simSeason(o2) : base0 || E.simSeason(o1));
    o1.alive = o2.alive = alive;
    var second = function (base) { if (!Object.keys(P).length) return done(fin(base, base)); o2.then = function (sc) { done(fin(base, sc)); }; E.simSeason(o2); };
    if (base0) return second(base0);
    o1.then = second;
    E.simSeason(o1);
  };

  DP.pages.scenarios = {
    title: 'Scenario Builder',
    render: function (el, hsh) {
      var E = DP.E, me = DP.state.team, P = DP.decodePicks(hsh.q.f), weeks = DP.scenarioWeeks();
      var h = '<div class="page-head"><h1>' + ui.icon('scenarios') + 'Scenario Builder</h1><p class="sub">Pick the winners of the next matchups and see what it does to every team\'s playoff and title odds. Each picked matchup is simulated so the picked team wins it (its categories still come from the model), and the rest of the season is played out ' + N.toLocaleString() + ' times. The link keeps your picks, so you can send a scenario to the chat.</p></div>';
      if (!weeks.length) { el.innerHTML = h + '<div class="callout">No regular-season weeks left to pick.</div>'; return; }
      var sc = DP.league.score;
      h += weeks.map(function (n) {
        var G = DP.meta.h2h.filter(function (g) { return g[0] === n; }), live = sc && sc.week === n && sc.teams && DP.liveOdds;
        return '<div class="u-mb card"><h2>Week ' + n + (live ? ' <span class="badge warn">being played</span>' : '') + '</h2>' + (live ? '<div class="hint">The percentages are the Live Scoreboard\'s chances with the week so far. The season simulation plays this week out from the projections, so pick the result you expect.</div>' : '') + '<div class="scn">' + G.map(function (g) {
          var k = n + '|' + g[1] + '|' + g[2], v = P[k] || 0, od = live ? DP.liveOdds(g[1], g[2]) : null;
          var mc = od ? { win: od.win, loss: od.loss } : DP.bestOdds(n - 1, g[1]);   // the Weekly Preview's number
          var btn = function (val, t, pct) { return '<button class="scn-b' + (v === val ? ' on' : '') + '" data-k="' + esc(k) + '" data-v="' + val + '"' + (t ? ' title="' + esc(U.teamName(t)) + ' wins"' : ' title="No pick: simulated"') + '>' + (t ? U.teamBadge(t) + ' <span class="scn-nm">' + esc(U.teamName(t)) + '</span> <span class="faint small">' + U.pct(pct) + '</span>' : '<span class="small">no pick</span>') + '</button>'; };
          return '<div class="scn-g' + (g[1] === me || g[2] === me ? ' mine' : '') + '">' + btn(1, g[1], mc.win) + btn(0) + btn(-1, g[2], mc.loss) + '</div>';
        }).join('') + '</div></div>';
      }).join('');
      var np = Object.keys(P).length;
      h += '<div class="controls"><button class="btn" id="sc-go">▶ Simulate ' + (np ? 'with ' + np + ' pick' + (np === 1 ? '' : 's') : 'the season') + '</button>' + (np ? '<button class="btn sm ghost" id="sc-clear">Clear picks</button><button class="btn sm" id="sc-copy">' + ui.icon('link') + 'Copy link</button>' : '') + '<span class="small muted">' + N.toLocaleString() + ' seasons with and without the picks, about ' + Math.max(2, Math.round(N / 700)) + ' seconds.</span></div><div id="sc-out"></div>';
      el.innerHTML = h;
      var set = function (P2) { DP.go('scenarios', null, { f: Object.keys(P2).length ? DP.encodePicks(P2) : undefined }); };
      U.qsa('.scn-b', el).forEach(function (b) { b.addEventListener('click', function () { var P2 = Object.assign({}, P); if (+b.dataset.v) P2[b.dataset.k] = +b.dataset.v; else delete P2[b.dataset.k]; set(P2); }); });
      if (U.qs('#sc-clear', el)) U.qs('#sc-clear', el).addEventListener('click', function () { set({}); });
      if (U.qs('#sc-copy', el)) U.qs('#sc-copy', el).addEventListener('click', function () { U.copy(location.href, 'Scenario link copied.'); });
      var cur = null;   // the run in progress: pressing Simulate again starts over
      var run = function () {
        var out = U.qs('#sc-out', el), me2 = cur = {}; out.innerHTML = '<p class="small muted">Simulating…</p>';
        DP.runScenario(P, null, function (R) {
          out.innerHTML = '<div class="u-mt card flush"><div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th class="num">Playoffs</th><th class="num">change</th><th class="num">Title</th><th class="num">change</th><th class="num">Avg seed</th></tr></thead><tbody>' + R.map(function (r) {
            return '<tr class="' + (r.t === me ? 'mine' : '') + '"><td>' + U.teamChip(r.t, { link: 1 }) + '</td><td class="num"><b>' + U.pct(r.po) + '</b></td><td class="num">' + (np ? ui.delta(Math.round(r.dPo * 100) || 0, 0) : '') + '</td><td class="num">' + U.pct(r.ch, 1) + '</td><td class="num">' + (np ? ui.delta(Math.round(r.dCh * 1000) / 10 || 0, 1) : '') + '</td><td class="num">' + U.fmt(r.seed, 1) + '</td></tr>';
          }).join('') + '</tbody></table></div></div><p class="small muted">Changes = with your picks minus without them, the same ' + N.toLocaleString() + ' simulated seasons as the Season Sim with only the picked matchups re-drawn; changes under about 1 point (2 for the teams in a picked matchup) are noise. The percentages on each pick are that team\'s projected chance to win the matchup: the Live Scoreboard\'s for the week being played, the Weekly Preview\'s (both best lineups) for the next one.</p>';
        }, function () { return cur === me2 && document.body.contains(out); });
      };
      U.qs('#sc-go', el).addEventListener('click', run);
      if (np) run();
    }
  };
})();
