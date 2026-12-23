/* Dynasty Puck HQ - Pickup Planner: the free agents that most raise your expected category wins against next week's
   opponent (NHL games that week, your lineup re-optimized with him in it), who to drop for the roster spot, and the cap. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};

  function expCats(P) { return DP.E.sum(P.map(function (x) { return x.w + x.t / 2; })); }
  // what a free agent costs: Fantrax's listed salary for him (the league minimum when it lists none)
  DP.faSalary = function (p) { return p.sal ? p.sal / 1e6 : (DP.E.RULES.minSalary || 1); };

  // the dead cap a drop leaves, in words
  DP.deadText = function (p) {
    var dc = DP.E.deadCap(p).filter(function (v) { return v > 0; });
    return dc.length ? U.m(dc[0]) + ' dead cap this season' + (dc.length > 1 ? ', ' + U.m(DP.E.sum(dc)) + ' over ' + dc.length + ' seasons' : '') : 'no dead cap';
  };
  // what a week's lineup (ids) asks of a team's roster, the one count for the Pickup Planner and Try a lineup: the players in
  // it from outside (add) and the ones it calls up from a Minors or IR slot (up), how many Active + Bench would hold with
  // them (n), how many have to go for that (over), this season's cap space with their salaries on it (cap), the ways to make
  // room without touching the lineup, cheapest first (moves), and who can't be moved at all (stuck: a graduated MNR player).
  // all: E.roomMoves(team, wi) when many lineups are asked about. (The planner used to count the pickup alone, so a best
  // lineup that calls up two of its own needed one spot there and three here)
  DP.lineupRoom = function (team, wi, list, all) {
    var E = DP.E, keep = {}, ps = list.map(function (id) { keep[id] = 1; return E.byId[id]; }), on = function (p) { return p.fs === 'A' || p.fs === 'R'; };
    var ar = E.rosters[team].filter(on), add = ps.filter(function (p) { return p.gm !== team; }), up = ps.filter(function (p) { return p.gm === team && (p.fs === 'M' || p.fs === 'IR'); }), lim = E.rosterLimit(), n = ar.length + add.length + up.length;
    var sal = E.sum(up.map(function (p) { return E.offCap(p) && typeof p.cy[0] === 'number' ? p.cy[0] : 0; })) + E.sum(add.map(DP.faSalary)), any = all || E.roomMoves(team, wi);
    return { add: add, up: up, now: ar.length, n: n, lim: lim, over: add.length + up.length ? Math.max(0, n - lim) : 0, sal: sal, cap: E.teamCap(team)[0].space - sal, moves: any.filter(function (x) { return !keep[x.p.id]; }),
      stuck: ar.filter(function (p) { return !keep[p.id] && !any.some(function (x) { return x.p === p; }); }) };
  };
  // the cap one of those moves frees, and the space left once the cheapest of them have made the room
  DP.roomFrees = function (x) { return x.how === 'minors' ? 0 : x.free; };
  DP.roomCap = function (R) { return R.cap + DP.E.sum(R.moves.slice(0, R.over).map(DP.roomFrees)); };

  // the free agents worth a look for a week: healthy, with NHL games in it, the n with the most weekly value (without the
  // categories given up), plus the best quarter of n (10 at least) at defense and in goal even when no skater ranks below them
  // (the top 80 were all forwards and D, so "Pos: G" listed nobody while a team risked the goalie minimum. HQ usability test)
  DP.faPool = function (wi, punt, n) {
    var E = DP.E, get = function () { return E.P.filter(function (p) { return !p.gm && p.r && !E.injuredOut(p, wi) && (E.games(p, wi).N || 0) > 0; }).map(function (p) { return { p: p, wv: E.weeklyValue(p, wi) }; }); };
    var pool = (punt.length ? E.withWeights(DP.mycats.zero(punt), get) : get()).sort(function (a, b) { return b.wv - a.wv; }).map(function (x) { return x.p; }), out = pool.slice(0, n), per = Math.max(10, Math.round(n / 4));
    [function (p) { return p.slot === 'D' || p.fd; }, function (p) { return p.G; }].forEach(function (is) { pool.filter(is).slice(0, per).forEach(function (p) { if (out.indexOf(p) < 0) out.push(p); }); });
    return out;
  };

  // punt: the categories you're giving up (mycats.js, your own team only). They count for nothing in what a free agent adds
  // (gain) and in who starts with him (E.withWeights); the expected categories now (e0) and the win chances count them all
  DP.pickupData = function (me, wi, n) {
    var E = DP.E, punt = DP.mycats ? DP.mycats.on(me) : [], P = punt.length, opp = E.opponent(me, wi); if (!opp) return null;
    var oppSet = E.setLineupIds(opp), B = oppSet ? E.teamWeek(E.rosters[opp], wi, { only: oppSet, injuries: true }) : E.teamWeek(E.rosters[opp], wi, { injuries: true });
    var ros = E.rosters[me], A0 = E.teamWeek(ros, wi, { injuries: true }), P0 = E.matchupProbs(A0, B), e0 = expCats(P0);
    var keep = P ? function (fn) { return E.withWeights(DP.mycats.zero(punt), fn); } : function (fn) { return fn(); };
    var week = function (list) { return E.teamWeek(list, wi, { injuries: true }); }, exp = function (Q) { return P ? DP.mycats.kept(Q.map(function (x) { return x.w + x.t / 2; }), punt) : expCats(Q); };
    var K0 = P ? keep(function () { return week(ros); }) : A0, Q0 = P ? E.matchupProbs(K0, B) : P0, k0 = P ? exp(Q0) : e0;   // the lineup to compare with
    var who = function (A) { return A.lu.F.concat(A.lu.D, A.lu.G).map(function (x) { return x.p.id; }); };
    // a roster spot, cheapest first: the Team Hub's list (E.roomMoves): an injured player to IR (the weekly injury rule,
    // E.injuredOut: this page had its own status-only test, so a day-to-day / week-to-week listing was a drop here and an
    // IR move there. Tenth data audit), an MNR player who hasn't graduated to a Minors slot, then the active-roster
    // non-starter who costs least to lose: dynasty value plus the dead cap a drop leaves (E.dropKey). A graduated MNR
    // player can't go back down and dropping one gives away a prospect, so those are never suggested. How many spots, and
    // whose: DP.lineupRoom for the best lineup with him in it (on the bench when that has no place for him), as Try a lineup
    // opens: one for him when the roster is full, one for each player the lineup calls up from a Minors or IR slot, and one
    // for each player already over the limit
    var all = E.roomMoves(me, wi);
    var N = n || 80, per = Math.max(10, Math.round(N / 4));
    var rows = DP.faPool(wi, punt, N).map(function (p) {
      var A1 = keep(function () { return week(ros.concat([p])); }), P1 = E.matchupProbs(A1, B), e1 = exp(P1), full = P ? week(ros.concat([p])) : A1, l = who(full), R = DP.lineupRoom(me, wi, l.indexOf(p.id) < 0 ? l.concat(p.id) : l, all);
      var starts = A1.lu.F.concat(A1.lu.D, A1.lu.G).some(function (x) { return x.p === p; });
      var bumped = starts ? K0.lu.F.concat(K0.lu.D, K0.lu.G).map(function (x) { return x.p; }).filter(function (q) { return !A1.lu.F.concat(A1.lu.D, A1.lu.G).some(function (x) { return x.p === q; }); })[0] : null;
      var by = P1.map(function (x, k) { return (x.w + x.t / 2) - (Q0[k].w + Q0[k].t / 2); });
      return { p: p, g: E.games(p, wi).N || 0, gain: e1 - k0, starts: starts, bumped: bumped, by: by, sal: DP.faSalary(p), R: R, room: DP.roomCap(R), A1: A1, best: full };
    }).sort(function (a, b) { return b.gain - a.gain; });
    return { me: me, opp: opp, wi: wi, punt: punt, best: function (r) { return r.best; }, B: B, A0: A0, e0: e0, oppSet: !!oppSet, rows: rows, nTop: N, per: per, space: E.teamCap(me)[0].space };
  };

  DP.pages.pickup = {
    title: 'Pickup Planner',
    render: function (el, hsh) {
      var E = DP.E, q = hsh.q, me = q.team || DP.state.team;
      var h = '<div class="page-head"><h1>' + ui.icon('pickup') + 'Pickup Planner</h1><p class="sub">The free agents that most raise your expected category wins against your opponent in the week you choose (it opens on the next one to lock): his NHL games that week, your lineup re-optimized with him in it, against their lineup. Plus the roster spot and the cap. Projections are model estimates; season-long fit is on the <a href="#/fa">Free Agents</a> page.</p></div>';
      if (!me) { el.innerHTML = h; ui.needTeam(el.appendChild(document.createElement('div')), 'pickups for your team'); return; }
      var lw = E.lockWeek(), wi = q.w ? +q.w - 1 : lw;
      if (wi === null || wi === undefined) { el.innerHTML = h + '<div class="callout">No lineup locks left this season.</div>'; return; }
      var weeks = E.weeks.map(function (w, i) { return i; }).filter(function (i) { return i >= lw && E.opponent(me, i); }).slice(0, 4);
      h += '<div class="controls"><label>Team ' + ui.teamSelect('pk-team', me) + '</label><label>Week <select id="pk-w">' + weeks.map(function (i) { var w = E.weeks[i]; return '<option value="' + (i + 1) + '"' + (i === wi ? ' selected' : '') + '>' + (w.po ? 'Playoffs R' + w.po : 'Week ' + w.n) + ' · vs ' + esc(U.teamName(E.opponent(me, i))) + '</option>'; }).join('') + '</select></label>' +
        '<label>Focus on <select id="pk-cat"><option value="">All categories</option>' + E.CATS.map(function (c, k) { return '<option value="' + k + '"' + (String(k) === q.cat ? ' selected' : '') + '>' + esc(c.l) + ' (' + esc(c.name) + ')</option>'; }).join('') + '</select></label></div>';
      var X = DP.pickupData(me, wi);
      if (!X) { el.innerHTML = h + '<div class="callout">' + DP.noOppText(me, wi) + '</div>'; return; }
      h += DP.mycats.line(me, { say: 'Δ cats leaves them out; win chances count all ' + E.NC + '.' });
      var w = E.weeks[wi], best = X.rows.filter(function (r) { return r.gain > 0.01; }).slice(0, 5);
      h += '<div class="hero" style="--tc:' + U.teamColor(X.opp) + '"><div class="hero-id">' + U.teamBadge(X.opp, 'xl') + '<div class="hero-tx"><h2 class="hero-h">vs ' + esc(U.teamName(X.opp)) + '</h2><p class="sub">' + (w.po ? 'Playoffs round ' + w.po : 'Week ' + w.n) + ' · ' + esc(DP.lockText(wi)) + '</p></div></div>' +
        '<div class="hero-rec"><div class="big num">' + U.fmt(X.e0, 1) + '</div><div class="small">expected cats now · <span data-pk-o0>…</span> to win the week</div><div class="small">vs <b>' + esc(X.oppSet ? U.oppSetText() : 'their best lineup') + '</b></div>' + (X.oppSet && DP.bestOdds ? '<div class="u-mts small" title="' + esc(DP.bestOddsNote) + '">Both teams\' best lineups, as on the Weekly Matchup: <b data-pk-best>…</b></div>' : '') + '</div>' +
        '<div class="hero-sel small"><a href="' + U.hash('matchup', null, { w: wi + 1 }) + '">' + ui.icon('eye') + ' The whole matchup →</a></div></div>';
      // straight into Try a lineup with that player in it (pages-trylineup.js), while the week's lineups can still change
      var tryIt = function (r) { return DP.tryLu && lw !== null && wi >= lw ? '<a class="btn sm pk-try" href="' + DP.tryLu.href(r.p.id, wi, X.oppSet ? 'set' : 'best', me) + '" title="See the week with ' + esc(r.p.n) + ' in the lineup">' + ui.icon('swap') + '<span>Try in ' + (me === DP.state.team ? 'my' : 'this') + ' lineup</span></a>' : ''; };
      if (best.length) {
        h += '<div class="grid g2"><div class="card"><h2>Best adds for ' + (w.po ? 'playoffs round ' + w.po : 'week ' + w.n) + '</h2><div class="hint">Win chance with each one added (' + U.fmt(DP.WEEK_SIMS) + ' simulated weeks against their lineup).</div><ul class="list-plain" id="pk-best">' +
          best.map(function (r, k) {
            return '<li>' + ui.pcell(r.p, { pos: 1 }) + '<span class="small muted" style="margin-left:auto;text-align:right">' + r.g + ' games · <b class="good">' + U.sgn(r.gain, 2) + ' cats</b><br>win <span data-pk-o0>…</span> → <b data-pk-o="' + k + '">…</b>' + (tryIt(r) ? '<br>' + tryIt(r) : '') + '</span></li>';
          }).join('') + '</ul></div>';
        // the room the first of them needs, with the players his lineup calls up (DP.lineupRoom)
        var top = best[0], R = top.R, nmT = esc(top.p.n), and = function (a) { return a.join(', ').replace(/, ([^,]*)$/, ' and $1'); }, ups = and(R.up.map(function (p) { return esc(p.n); }));
        h += '<div class="card" id="pk-room"><h2>Making room for ' + nmT + '</h2><div class="hint">' + (R.over ? 'Your Active + Bench ' + (R.now === R.lim ? 'is full (' + R.now + ' of ' + R.lim + ')' : 'has ' + R.now + ' of ' + R.lim + (R.now > R.lim ? ', already over the limit' : '')) + (ups ? ', and the lineup with ' + nmT + ' also calls up ' + ups : '') + ', so ' + (R.over > 1 ? R.over + ' players have' : 'one player has') + ' to go.' + (R.moves.length < R.over ? ' Only ' + R.moves.length + ' of those outside that lineup can.' : R.over > 1 ? ' The first ' + R.over + ' here are the cheapest.' : '') + ' The order: IR, then a Minors slot, then the drop that costs least (his dynasty value plus any dead cap it leaves).'
            : 'Active + Bench has ' + R.now + ' of ' + R.lim + ': there is room for ' + nmT + (ups ? ', and for ' + ups + ', who' + (R.up.length > 1 ? ' are' : ' is') + ' called up in that lineup' : '') + '.') + '</div>' +
          (R.over ? '<ul class="list-plain">' + R.moves.slice(0, Math.max(4, R.over)).map(function (d) {
            var inj = d.p.inj && d.p.inj[0];
            return '<li>' + ui.pcell(d.p, { pos: 1 }) + '<span class="small muted" style="margin-left:auto;text-align:right">' + (d.how === 'IR' ? 'injured: move to IR' + (inj && !/OUT|IR|Injured/i.test(inj) ? ' (listed ' + esc(inj) + ': if Fantrax lets him into an IR slot)' : '') : d.how === 'minors' ? 'MNR: move to a Minors slot' : 'drop (' + esc(d.p.ct) + ' ' + U.m(d.p.sal26) + ')') + '<br>frees ' + U.m(DP.roomFrees(d)) + (d.how === 'drop' ? ' · ' + DP.deadText(d.p) : '') + '</span></li>';
          }).join('') + '</ul>' : '') + '<p class="small u-mb0">Cap space now ' + U.m(X.space) + ', <b' + (top.room < 0 ? ' class="bad"' : '') + '>' + U.m(top.room) + '</b> after all of that <span class="muted">(a free agent costs his Fantrax salary, ' + U.m(E.RULES.minSalary || 1) + ' at least)</span></p></div></div>';
      } else h += '<div class="callout">No free agent with games that week raises your expected category wins against ' + esc(U.teamName(X.opp)) + '. Your lineup is already as good as the pool allows.</div>';
      h += '<div class="u-mt card flush"><h2>Free agents with games that week</h2><div class="hint">The ' + X.nTop + ' with the most weekly value, plus the best ' + X.per + ' defensemen and ' + X.per + ' goalies. Δ cats = change in expected category wins against ' + esc(U.teamName(X.opp)) + ' ' + (X.punt.length ? 'without ' + DP.mycats.names(X.punt) + ', ' : '') + 'with him added and your lineup re-optimized (0 = he wouldn\'t crack your lineup). "Cap after" is your cap space with him signed, whoever that lineup calls up back on the cap, and the cheapest moves made that it needs room for.</div><div id="pk-t" class="u-pad u-padb"></div></div>';
      el.innerHTML = h;
      var fc = q.cat !== undefined && q.cat !== '' && E.CATS[+q.cat] ? +q.cat : null;
      var focusCol = fc === null ? [] : [{ k: 'fc', l: 'Δ ' + E.CATS[fc].l, title: 'Change in your expected result in ' + E.CATS[fc].name + ' with him added (a win counts 1, a tie ½), in percentage points', cls: 'num', v: function (r) { return r.by[fc]; }, f: function (r) { return Math.abs(r.by[fc]) >= 0.005 ? '<b>' + ui.delta(r.by[fc] * 100, 0) + '%</b>' : '<span class="faint">0</span>'; } }];
      ui.table(U.qs('#pk-t', el), {
        rows: X.rows, sort: fc === null ? 'gain' : 'fc', csv: 'pickups-week-' + w.n + '.csv', search: function (r) { return r.p.n + ' ' + r.p.t; },
        filters: [{ l: 'Pos', opts: [['', 'All'], ['F', 'F'], ['D', 'D'], ['G', 'G']], fn: function (r, v) { return r.p.slot === v || (v === 'D' && r.p.fd); } }, { l: 'Show', opts: [['', 'All'], ['in', 'Would start'], ['wv', 'On waivers']], fn: function (r, v) { return v === 'in' ? r.starts : r.p.wv; } }],
        cols: [
          { k: 'n', l: 'Player', v: function (r) { return r.p.n; }, f: function (r) { return ui.pcell(r.p, { pos: 1 }); } },
          { k: 'g', l: 'Games', cls: 'num', title: 'NHL games this week (▲ soft / ▼ tough opponents)', v: function (r) { return r.g; }, f: function (r) { return r.g + DP.oppTag(r.p, E.games(r.p, wi)); } },
          { k: 'gain', l: 'Δ cats', cls: 'num', title: 'How many more categories your best lineup can expect to win that week with him in it', v: function (r) { return r.gain; }, f: function (r) { return r.gain > 0.005 ? '<b>' + ui.delta(r.gain, 2) + '</b>' : '<span class="faint">0</span>'; } }].concat(focusCol).concat(DP.tryLu && lw !== null && wi >= lw ? [{ k: 'try', l: 'Try', title: 'See the week with this player in the lineup, and who makes room', cls: 'nw', v: null, f: tryIt }] : []).concat([
          // what it replaces and the cap after it come before the category moves: on a phone they were off the screen
          // and the moves wrapped one to a line (third HQ usability test)
          { k: 'bump', l: 'Replaces', cls: 'nw', title: 'Who leaves your best lineup for him', v: null, f: function (r) { return r.bumped ? '<span class="small">' + esc(r.bumped.n) + '</span>' : '<span class="faint small">–</span>'; } },
          { k: 'room', l: 'Cap after', cls: 'num', v: function (r) { return r.room; }, f: function (r) { return '<span class="' + (r.room < 0 ? 'bad' : '') + '" title="' + (r.R.over ? 'After: ' + r.R.moves.slice(0, r.R.over).map(function (d) { return DP.roomMoveText(d); }).join(', ') : 'Nobody has to go') + '">' + U.m(r.room) + '</span>'; } },
          { k: 'sal', l: 'Salary', cls: 'num', v: function (r) { return r.sal; }, f: function (r) { return U.m(r.sal); } },
          { k: 'helps', l: 'Moves', cls: 'cw-m', title: 'The categories he moves most: the change in your expected result in each (a win counts 1, a tie ½), in percentage points', v: null, f: function (r) { return '<span class="small pk-moves">' + r.by.map(function (x, k) { return [k, x]; }).filter(function (x) { return Math.abs(x[1]) >= 0.02 && X.punt.indexOf(E.CATS[x[0]].k) < 0; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 3).map(function (x) { return '<span class="' + (x[1] > 0 ? 'good' : 'bad') + '">' + esc(E.CATS[x[0]].l) + ' ' + U.sgn(x[1] * 100, 0) + '%</span>'; }).join(' · ') + '</span>'; } },
          { k: 'war', l: 'Season WAR', cls: 'num', v: function (r) { return r.p.WAR; }, f: function (r) { return ui.warCell(r.p.WAR, r.p); } }
        ])
      });
      // the win chances (DP.weekSim: the same seeded weeks for each, so the same numbers in any order) are filled in
      // after the page is drawn, a few per turn: six of them in the first draw froze a phone-speed CPU for 0.25-0.3 s
      var box = U.qs('#pk-t', el), sims = [X.A0].concat(best.map(X.best)).concat(U.qs('[data-pk-best]', el) ? ['best'] : []);
      U.inTurns(sims, function (A, k) {
        if (A === 'best') { var bo = DP.bestOdds(wi, me); U.qsa('[data-pk-best]', el).forEach(function (x) { x.textContent = bo ? U.odds(bo.win) : '–'; }); return; }
        var o = DP.weekSim(me, X.opp, A, X.B, wi + 1);
        U.qsa(k ? '[data-pk-o="' + (k - 1) + '"]' : '[data-pk-o0]', el).forEach(function (x) { x.textContent = U.odds(o.win); });
      }, null, function () { return document.body.contains(box); });
      U.qs('#pk-cat', el).addEventListener('change', function (e) { DP.go('pickup', null, { team: q.team, w: q.w, cat: e.target.value || undefined }); });
      U.qs('#pk-team', el).addEventListener('change', function (e) { DP.go('pickup', null, { team: e.target.value === DP.state.team ? undefined : e.target.value }); });
      U.qs('#pk-w', el).addEventListener('change', function (e) { DP.go('pickup', null, { team: q.team, w: e.target.value, cat: q.cat }); });
    }
  };
})();
