/* Dynasty Puck HQ - "What if these teams win?" on the Playoff Race (it was the Scenario Builder page): pick winners for upcoming matchups and see every team's playoff and title odds
   re-simulated. The season simulation (E.simSeason) takes the picks as `force`: a picked matchup is re-drawn until the
   picked team wins it (so the categories it wins come from the same model, only conditioned on the result). Compared
   with tonight's season odds (E.baseSim: 1,500 seasons, its seed), the picks run with the same size and seed, and the
   re-draws of a picked matchup use a random stream of their own, so the other games are drawn exactly as without the pick
   (ninth data audit: this page ran its own 2,000 seasons with another seed, so with no picks it disagreed with the
   other pages by up to 2 points, and its "changes" carried about 1 point of noise). Picks live in the link, so a scenario can be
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

  // a table's sort and search are kept under the page's address (ui.table), for Back and a reload. A card that changes the
  // address after the page's tables are drawn copies them to the new one; `was` = the address they were drawn under
  DP.tablesTo = function (was) {
    var T = ui._tstate, now = location.hash; if (!T || was === now) return;
    Object.keys(T).forEach(function (k) { if (k.indexOf(was + '|') === 0) T[now + k.slice(was.length)] = T[k]; });
  };

  // the last card of the Playoff Race. A pick redraws this card only, not the page, and is kept in the address (f=)
  DP.whatIfHead = function () { return '<h2>' + ui.icon('scenarios') + 'What if these teams win?</h2>'; };
  DP.whatIfCard = function (card, f) {
    var me = DP.state.team, P = DP.decodePicks(f), weeks = DP.scenarioWeeks(), sc = DP.league.score, cur = null;   // cur: the run in progress; pressing Simulate again starts over
    card.insertAdjacentHTML('beforeend', '<div></div>');   // the card's heading (DP.whatIfHead) stays through a redraw: on a phone it holds the button that closes the card
    var draw = function () {
      var np = Object.keys(P).length;
      var h = '<div class="hint">Pick winners in the next matchups and see every team\'s playoff and title odds with those results. The link keeps your picks, so you can send them to the chat.</div>';
      h += '<div class="scn-ws">' + weeks.map(function (n) {
        var G = DP.meta.h2h.filter(function (g) { return g[0] === n; }), live = sc && sc.week === n && sc.teams && DP.liveOdds;
        return '<div><h3>Week ' + n + (!live ? '' : sc.final ? ' <span class="badge" title="Not in the standings yet, so a pick still counts here">over</span>' : ' <span class="badge warn">being played</span>') + '</h3><div class="scn">' + G.map(function (g) {
          var k = n + '|' + g[1] + '|' + g[2], v = P[k] || 0, od = live ? DP.liveOdds(g[1], g[2]) : null, over = DP.liveOver(od);
          var mc = od ? { win: od.win, loss: od.loss } : DP.bestOdds(n - 1, g[1]);   // the Weekly Preview's number
          var btn = function (val, t, pct) { return '<button class="scn-b' + (v === val ? ' on' : '') + '" data-k="' + esc(k) + '" data-v="' + val + '" aria-pressed="' + (v === val) + '"' + (t ? ' title="' + esc(U.teamName(t)) + ' wins"' : ' title="No pick: simulated"') + '>' + (t ? U.teamBadge(t) + ' <span class="scn-nm">' + esc(U.teamName(t)) + '</span> <span class="faint small">' + U.odds(pct, 0, over) + '</span>' : '<span class="small">no pick</span>') + '</button>'; };
          return '<div class="scn-g' + (g[1] === me || g[2] === me ? ' mine' : '') + '">' + btn(1, g[1], mc.win) + btn(0) + btn(-1, g[2], mc.loss) + '</div>';
        }).join('') + '</div></div>';
      }).join('') + '</div>';
      h += '<div class="controls u-mt">' + (np ? '<button class="btn sm ghost" id="sc-clear">Clear picks</button><button class="btn sm" id="sc-copy">' + ui.icon('link') + 'Copy link</button>' : '<span class="small muted">Pick a winner above to start.</span>') + '</div><div id="sc-out"></div>';
      card.lastElementChild.innerHTML = h;
      if (np) run(np);
    };
    var set = function (P2, k, v) {
      var was = location.hash; P = P2; U.setQuery({ f: Object.keys(P).length ? DP.encodePicks(P) : '' }); DP.tablesTo(was);
      draw();
      var b = k && U.qsa('.scn-b', card).filter(function (x) { return x.dataset.k === k && x.dataset.v === v; })[0]; if (b) b.focus({ preventScroll: true });   // the button pressed is a new one now
    };
    var run = function (np) {
      var out = U.qs('#sc-out', card), my = cur = {}; out.innerHTML = '<p class="small muted">Simulating…</p>';
      DP.runScenario(P, null, function (R) {
        out.innerHTML = '<div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th class="num">Playoffs</th><th class="num">Change</th><th class="num">Title</th><th class="num">Change</th><th class="num">Avg seed</th></tr></thead><tbody>' + R.map(function (r) {
          return '<tr class="' + (r.t === me ? 'mine' : '') + '"><td>' + U.teamChip(r.t, { link: 1 }) + '</td><td class="num"><b>' + DP.poPct(r.po) + '</b></td><td class="num">' + ui.delta(Math.round(r.dPo * 100) || 0, 0) + '</td><td class="num">' + DP.poPct(r.ch, 1) + '</td><td class="num">' + ui.delta(Math.round(r.dCh * 1000) / 10 || 0, 1) + '</td><td class="num">' + U.fmt(r.seed, 1) + '</td></tr>';
        }).join('') + '</tbody></table></div><p class="small muted">With your ' + (np === 1 ? 'pick' : np + ' picks') + ' against tonight\'s odds, in the same ' + N.toLocaleString('en-US') + ' simulated seasons; only the picked matchups are drawn again, so the picked team wins them. Changes under about 1 point (2 for the teams you picked) are noise. The percentage on a button is that team\'s chance to win the matchup: with the score so far in the week being played (its result once it is over), with both best lineups in the next.</p>';
      }, function () { return cur === my && document.body.contains(out); });
    };
    card.addEventListener('click', function (e) {
      var b = e.target.closest('.scn-b');
      if (b) { var P2 = Object.assign({}, P); if (+b.dataset.v) P2[b.dataset.k] = +b.dataset.v; else delete P2[b.dataset.k]; return set(P2, b.dataset.k, b.dataset.v); }
      if (e.target.closest('#sc-clear')) set({});
      else if (e.target.closest('#sc-copy')) U.copy(location.href.replace(/([?&])at=[^&]*&?/, '$1').replace(/#\/race\??/, function (m) { return '#/race?at=rc-whatif' + (m.slice(-1) === '?' ? '&' : ''); }), 'Link to your picks copied.');
    });
    draw();
  };
})();
