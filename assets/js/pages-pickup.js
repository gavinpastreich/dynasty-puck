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
  // all: DP.roomMoves(team, wi) when many lineups are asked about. (The planner used to count the pickup alone, so a best
  // lineup that calls up two of its own needed one spot there and three here)
  DP.lineupRoom = function (team, wi, list, all) {
    var E = DP.E, S = E.spots(team, list), keep = {}; list.forEach(function (id) { keep[id] = 1; });
    var sal = E.sum(S.up.map(function (p) { return E.offCap(p) && typeof p.cy[0] === 'number' ? p.cy[0] : 0; })) + E.sum(S.add.map(DP.faSalary)), any = all || DP.roomMoves(team, wi);
    return { add: S.add, up: S.up, now: S.now, n: S.n, lim: S.lim, over: S.add.length + S.up.length ? S.over : 0, sal: sal, cap: E.teamCap(team)[0].space - sal, moves: any.filter(function (x) { return !keep[x.p.id]; }),
      stuck: E.rosters[team].filter(function (p) { return (p.fs === 'A' || p.fs === 'R') && !keep[p.id] && !any.some(function (x) { return x.p === p; }); }) };
  };
  // the cap one of those moves frees, and the space left once the cheapest of them have made the room
  DP.roomFrees = function (x) { return x.how === 'minors' ? 0 : x.free; };
  DP.roomCap = function (R) { return R.cap + DP.E.sum(R.moves.slice(0, R.over).map(DP.roomFrees)); };

  // a team's week with a free agent on the roster (or p left out: without one), two ways: big = the best lineup, which may
  // also call up the team's own players from a Minors or IR slot, each of them worth it by himself (E.earned; when none is,
  // the best one with them all), and small = the best one from Active + Bench and him, when
  // big calls anybody up. small is the one to set when the call-ups are worth no more than a wash against B, their lineup, or
  // not enough for the players who have to be dropped for them (E.upFloor, as in the lineup check, DP.lineupChk). The optimizer picks by weekly value, so a call-up can be worth nothing
  // against this opponent, or less. The one choice for the Pickup Planner and for the way from
  // it into Try a lineup. -> { small: chosen?, A: that lineup, K: the same with the categories given up (punt) weighing nothing,
  // e: what it can expect in the others, and both ways as ways.big / ways.small (small null when nobody is called up) }
  DP.pickupWeek = function (team, wi, p, B, punt) {
    var E = DP.E, off = {}, ros = p ? E.rosters[team].concat([p]) : E.rosters[team], P = punt && punt.length;
    ros.forEach(function (x) { if (x !== p && (x.fs === 'M' || x.fs === 'IR')) off[x.id] = 1; });
    var val = function (Q) { return P ? DP.mycats.kept(Q.map(function (x) { return x.w + x.t / 2; }), punt) : expCats(Q); }, forK = function (f) { return P ? E.withWeights(DP.mycats.zero(punt), f) : f(); };
    var way = function (o) {
      var week = function () { return E.teamWeek(ros, wi, o); }, A = week(), K = P ? forK(week) : A, Q = E.matchupProbs(K, B);
      return { A: A, K: K, Q: Q, e: val(Q) };
    };
    var ids = function (A) { return A.lu.F.concat(A.lu.D, A.lu.G).map(function (x) { return x.p.id; }); }, up = function (A) { return ids(A).some(function (id) { return off[id]; }); };
    var inn = function (A) { var l = ids(A); return p && l.indexOf(p.id) < 0 ? l.concat(p.id) : l; };   // (he takes a spot on the bench too)
    var big = way({ injuries: true }), small = up(big.A) || (P && up(big.K)) ? way({ injuries: true, exclude: off }) : null, none = false;
    if (small) {
      var was = {}, no = Object.assign({}, off); ros.forEach(function (x) { if (!off[x.id]) was[x.id] = 1; });
      var L = E.earned(team, wi, big.K, was, function (sit) { return forK(function () { return E.teamWeek(ros, wi, { injuries: true, sit: sit }); }); }, function (A) { return val(E.matchupProbs(A, B)); }, p && p.id);
      ids(L).forEach(function (id) { delete no[id]; });
      none = !up(L);
      if (!none && Object.keys(off).some(function (id) { return no[id] && (ids(big.A).indexOf(id) >= 0 || ids(big.K).indexOf(id) >= 0); })) big = way({ injuries: true, exclude: no });
    }
    var s = !!small && (none || small.e > big.e - E.upFloor(team, wi, inn(big.A), inn(small.A))), w = s ? small : big;
    return { small: s, A: w.A, K: w.K, Q: w.Q, e: w.e, ways: { big: big, small: small } };
  };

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
    var E = DP.E, punt = DP.mycats ? DP.mycats.on(me) : [], opp = E.opponent(me, wi); if (!opp) return null;
    var oppSet = E.setLineupIds(opp), B = oppSet ? E.teamWeek(E.rosters[opp], wi, { only: oppSet, injuries: true }) : E.teamWeek(E.rosters[opp], wi, { injuries: true });
    var W0 = DP.pickupWeek(me, wi, null, B, punt), A0 = W0.A, e0 = expCats(E.matchupProbs(A0, B)), start = function (A) { return A.lu.F.concat(A.lu.D, A.lu.G).map(function (x) { return x.p; }); };   // the week to compare with
    // a roster spot, cheapest first: the Team Hub's list (E.roomMoves): an injured player to IR (the weekly injury rule,
    // E.injuredOut: this page had its own status-only test, so a day-to-day / week-to-week listing was a drop here and an
    // IR move there. Tenth data audit), an MNR player who hasn't graduated to a Minors slot, then the active-roster
    // non-starter who costs least to lose: dynasty value plus the dead cap a drop leaves (E.dropKey). A graduated MNR
    // player can't go back down and dropping one gives away a prospect, so those are never suggested. How many spots, and
    // whose: DP.lineupRoom for the best lineup with him in it (on the bench when that has no place for him), as Try a lineup
    // opens: one for him when the roster is full, one for each player the lineup calls up from a Minors or IR slot, and one
    // for each player already over the limit. alt: the other way (DP.pickupWeek), when the best lineup with him in it calls
    // somebody up: what it adds, its spots and its cap
    var all = DP.roomMoves(me, wi);
    var N = n || 80, per = Math.max(10, Math.round(N / 4));
    var rows = DP.faPool(wi, punt, N).map(function (p) {
      var W = DP.pickupWeek(me, wi, p, B, punt), inn = start(W.K), starts = inn.indexOf(p) >= 0;
      var need = function (w) { var l = start(w.A).map(function (x) { return x.id; }), R = DP.lineupRoom(me, wi, l.indexOf(p.id) < 0 ? l.concat(p.id) : l, all); return { gain: w.e - W0.e, R: R, room: DP.roomCap(R) }; };
      var r = need(W), bw = W0.ways[W.small ? 'small' : 'big'] || W0.ways.big, o = W.ways[W.small ? 'big' : 'small'], alt = o ? need(o) : null;
      if (alt && !(W.small ? alt : r).R.up.length) alt = null;
      return { p: p, g: E.games(p, wi).N || 0, gain: r.gain, starts: starts, bumped: starts ? start(bw.K).filter(function (q) { return inn.indexOf(q) < 0; })[0] || null : null,
        by: W.Q.map(function (x, k) { return (x.w + x.t / 2) - (W0.Q[k].w + W0.Q[k].t / 2); }), sal: DP.faSalary(p), R: r.R, room: r.room, small: W.small, alt: alt, best: W.A };
    }).sort(function (a, b) { return b.gain - a.gain; });
    var good = DP.notes && me === DP.state.team ? rows.filter(function (r) { return !DP.notes.off(r.p); }) : rows;   // the ones to name: without a player you tagged Not interested (the table has them all)
    return { me: me, opp: opp, wi: wi, punt: punt, good: good, best: function (r) { return r.best; }, B: B, A0: A0, e0: e0, oppSet: !!oppSet, rows: rows, nTop: N, per: per, space: E.teamCap(me)[0].space };
  };

  DP.pages.pickup = {
    title: 'Pickup Planner',
    render: function (el, hsh) {
      var E = DP.E, q = hsh.q, me = q.team || DP.state.team;
      var h = '<div class="page-head"><h1>' + ui.icon('pickup') + 'Pickup Planner</h1><p class="sub">The free agents who would win you the most categories in the week you choose, by the model\'s projections, with your best lineup around them. For the whole season: <a href="#/fa">Free Agents</a>.</p></div>';
      if (!me) { el.innerHTML = h; ui.needTeam(el.appendChild(document.createElement('div')), 'pickups for your team'); return; }
      var lw = E.lockWeek(), wi = lw !== null && +q.w - 1 > lw ? +q.w - 1 : lw;   // (an old link to a week that has locked: the next one)
      if (wi === null || wi === undefined) { el.innerHTML = h + '<div class="callout">No lineup locks left this season.</div>'; return; }
      var weeks = E.weeks.map(function (w, i) { return i; }).filter(function (i) { return i >= lw && E.opponent(me, i); }); weeks = weeks.filter(function (i, k) { return k < 4 || i === wi; });
      h += '<div class="controls"><label>Team ' + ui.teamSelect('pk-team', me) + '</label><label>Week <select id="pk-w">' + weeks.map(function (i) { var w = E.weeks[i]; return '<option value="' + (i + 1) + '"' + (i === wi ? ' selected' : '') + '>' + U.wk(w, 'sh') + ' · vs ' + esc(U.teamName(E.opponent(me, i))) + '</option>'; }).join('') + '</select></label>' +
        '<label>Focus on <select id="pk-cat"><option value="">All categories</option>' + E.CATS.map(function (c, k) { return '<option value="' + k + '"' + (String(k) === q.cat ? ' selected' : '') + '>' + esc(c.l) + ' (' + esc(c.name) + ')</option>'; }).join('') + '</select></label></div>';
      var X = DP.pickupData(me, wi);
      if (!X) { el.innerHTML = h + '<div class="callout">' + DP.noOppText(me, wi) + '</div>'; return; }
      h += DP.mycats.line(me, { say: 'Δ cats leaves them out; win chances count all ' + E.NC + '.' });
      // "Focus on" a category: these adds and the room for them follow it too, not only the table two screens down (errand test)
      var fc = q.cat !== undefined && q.cat !== '' && E.CATS[+q.cat] ? +q.cat : null, fcN = fc === null ? '' : esc(E.CATS[fc].name);
      var w = E.weeks[wi], top5 = function (L) { return (fc === null ? L.filter(function (r) { return r.gain > 0.01; }) : L.filter(function (r) { return r.by[fc] >= 0.005; }).sort(function (a, b) { return b.by[fc] - a.by[fc]; })).slice(0, 5); }, best = top5(X.good), nOff = top5(X.rows).filter(function (r) { return X.good.indexOf(r) < 0; }).length;
      h += '<div class="hero" style="' + U.heroTc(X.opp) + '"><div class="hero-id">' + U.teamBadge(X.opp, 'xl') + '<div class="hero-tx"><h2 class="hero-h">vs ' + esc(U.teamName(X.opp)) + '</h2><p class="sub">' + U.wk(w) + ' · ' + esc(DP.lockText(wi)) + '</p></div></div>' +
        '<div class="hero-rec"><div class="big num">' + U.fmt(X.e0, 1) + '</div><div class="small">expected cats now · <span data-pk-o0>…</span> to win the week</div><div class="small">vs <b>' + esc(X.oppSet ? U.oppSetText() : 'their best lineup') + '</b></div>' + (X.oppSet && DP.bestOdds ? '<div class="u-mts small" title="' + esc(DP.bestOddsNote) + '">Both teams\' best lineups, as on the Weekly Matchup: <b data-pk-best>…</b></div>' : '') + '</div>' +
        '<div class="hero-sel small"><a href="' + U.hash('matchup', null, { w: wi + 1 }) + '">' + ui.icon('eye') + ' The whole matchup →</a></div></div>';
      // straight into Try a lineup with that player in it (pages-trylineup.js), while the week's lineups can still change
      var tryIt = function (r) { return DP.tryLu && lw !== null && wi >= lw ? '<a class="btn sm pk-try" href="' + DP.tryLu.href(r.p.id, wi, X.oppSet ? 'set' : 'best', me) + '" title="See the week with ' + esc(r.p.n) + ' in the lineup">' + ui.icon('swap') + '<span>Try in ' + (me === DP.state.team ? 'my' : 'this') + ' lineup</span></a>' : ''; };
      if (best.length) {
        // on a phone "Making room" is a screen further down: who goes, in a line above the list (one for all of them when it's the same)
        var goes = function (r) { return r.R.over ? r.R.moves.length < r.R.over ? '' : r.R.moves.slice(0, r.R.over).map(function (d) { return DP.roomMoveText(d, true); }).join(', ') : 'nobody has to go'; }, g0 = goes(best[0]);
        var room1 = g0 ? '<p class="small pk-go"><b>Room for ' + (best.every(function (r) { return goes(r) === g0; }) && best.length > 1 ? 'any of them' : esc(best[0].p.n)) + ':</b> ' + g0 + '.</p>' : '';
        h += '<div class="grid g2"><div class="card"><h2>Best adds for ' + (fc === null ? '' : fcN + ' in ') + U.wk(w, 'in') + '</h2><div class="hint">' + (fc === null ? '' : esc(E.CATS[fc].l) + ' % = how much likelier you are to win that category with him (a tie counts ½). ') + 'Win chance with each one added (' + U.fmt(DP.WEEK_SIMS) + ' simulated weeks against their lineup).</div>' + room1 + '<ul class="list-plain" id="pk-best">' +
          best.map(function (r, k) {
            return '<li>' + ui.pcell(r.p, { pos: 1 }) + '<span class="small muted pk-say">' + r.g + ' games · ' + (fc === null ? '' : '<b class="good">' + esc(E.CATS[fc].l) + ' ' + U.sgn(r.by[fc] * 100, 0) + '%</b> · ') + '<b class="' + (r.gain < 0 ? 'bad' : 'good') + '">' + U.sgn(r.gain, 2) + ' cats</b><br>win <span data-pk-o0>…</span> → <b data-pk-o="' + k + '">…</b></span>' + tryIt(r) + '</li>';
          }).join('') + '</ul>' + (nOff ? '<p class="u-mb0">' + DP.notes.leftOut(nOff, '"not interested" player') + '</p>' : '') + '</div>';
        // the room the first of them needs, with the players his lineup calls up (DP.lineupRoom)
        var top = best[0], R = top.R, nmT = esc(top.p.n), and = function (a) { return a.join(', ').replace(/, ([^,]*)$/, ' and $1'); }, ups = and(R.up.map(function (p) { return esc(p.n); }));
        // the other way: without the call-ups when they're worth it, and what they would get when they aren't
        var alt = top.alt, one = function (n) { return n ? (n > 1 ? n + ' players have' : 'one player has') + ' to go' : 'nobody has to go'; }, cats = function (g, w) { return '<b class="nw">' + U.sgn(g, 2) + '</b>' + (w ? ' expected categories' : ''); }, other = '';
        if (alt && !top.small && alt.gain < -0.005) other = '<b>If you do only one of the two, call up ' + ups + '</b>: that does more for this week than bringing in ' + nmT + '.';   // (the lineup now, against only him in it)
        else if (alt && !top.small) other = '<b>Or bring in only ' + nmT + '</b>, and leave ' + ups + ' where ' + (R.up.length > 1 ? 'they are' : 'he is') + ': ' + cats(alt.gain, 1) + ' instead of ' + cats(top.gain) + ', ' + (alt.R.over === R.over ? '' : one(alt.R.over) + ' instead of ' + R.over + ', ') + 'and ' + U.m(alt.room) + ' of cap space after it.';
        else if (alt) other = 'Calling up ' + and(alt.R.up.map(function (p) { return esc(p.n); })) + ' as well gets ' + (U.sgn(alt.gain, 2) === U.sgn(top.gain, 2) ? 'no more (' + cats(top.gain, 1) + ' either way)' : (alt.gain > top.gain ? (alt.gain - top.gain < E.WASH ? 'hardly more: ' : 'a little more: ') : 'less: ') + cats(alt.gain, 1) + ' instead of ' + cats(top.gain)) + (alt.R.over > R.over ? ', and then ' + one(alt.R.over) : '') + '.';
        h += '<div class="card" id="pk-room"><h2>Making room for ' + nmT + '</h2><div class="hint">' + (R.over ? 'Your Active + Bench ' + (R.now === R.lim ? 'is full (' + R.now + ' of ' + R.lim + ')' : 'has ' + R.now + ' of ' + R.lim + (R.now > R.lim ? ', already over the limit' : '')) + (ups ? ', and the lineup with ' + nmT + ' also calls up ' + ups : '') + ', so ' + (R.over > 1 ? R.over + ' players have' : 'one player has') + ' to go.' + (R.moves.length < R.over ? ' Only ' + R.moves.length + ' of those outside that lineup can.' : R.over > 1 ? ' The first ' + R.over + ' here are the cheapest.' : '') + ' The order: IR, then a Minors slot, then the drop that costs least (his dynasty value plus any dead cap it leaves).'
            : 'Active + Bench has ' + R.now + ' of ' + R.lim + ': there is room for ' + nmT + (ups ? ', and for ' + ups + ', who' + (R.up.length > 1 ? ' are' : ' is') + ' called up in that lineup' : '') + '.') + '</div>' +
          (R.over ? '<ul class="list-plain">' + R.moves.filter(function (d, k) { return k < R.over || k < 4 && !(d.how === 'drop' && DP.notes.off(d.p)); }).map(function (d) {
            var inj = d.p.inj && d.p.inj[0];
            return '<li>' + ui.pcell(d.p, { pos: 1 }) + '<span class="small muted" style="margin-left:auto;text-align:right">' + (d.how === 'IR' ? 'injured: move to IR' + (inj && !/OUT|IR|Injured/i.test(inj) ? ' (listed ' + esc(inj) + ': if Fantrax lets him into an IR slot)' : '') : d.how === 'minors' ? 'MNR: move to a Minors slot' : 'drop (' + esc(d.p.ct) + ' ' + U.m(d.p.sal26) + ')') + '<br>frees ' + U.m(DP.roomFrees(d)) + (d.how === 'drop' ? ' · ' + DP.deadText(d.p) : '') + '</span></li>';
          }).join('') + '</ul>' : '') + '<p class="small u-mb0">Cap space now ' + U.m(X.space) + ', <b' + (top.room < 0 ? ' class="bad"' : '') + '>' + U.m(top.room) + '</b> after all of that <span class="muted">(a free agent costs his Fantrax salary, ' + U.m(E.RULES.minSalary || 1) + ' at least)</span></p>' + (other ? '<p class="small u-mb0" id="pk-alt">' + other + '</p>' : '') + '</div></div>';
      } else if (nOff) h += '<div class="callout">Everyone who would help you that week is a player you aren\'t interested in. ' + DP.notes.leftOut(nOff, 'player') + '</div>';
      else if (fc !== null) h += '<div class="callout">No free agent with games that week would crack your lineup and raise your chance in ' + fcN + ' against ' + esc(U.teamName(X.opp)) + '.</div>';
      else h += '<div class="callout">No free agent with games that week raises your expected category wins against ' + esc(U.teamName(X.opp)) + '. Your lineup is already as good as the pool allows.</div>';
      h += '<div class="u-mt card flush"><h2>Free agents with games that week</h2><div class="hint">The ' + X.nTop + ' with the most weekly value, plus the best ' + X.per + ' defensemen and ' + X.per + ' goalies. Δ cats = change in expected category wins against ' + esc(U.teamName(X.opp)) + ' ' + (X.punt.length ? 'without ' + DP.mycats.names(X.punt) + ', ' : '') + 'with him added and your lineup re-optimized (0 = he wouldn\'t crack your lineup). "Cap after" is your cap space with him signed, whoever that lineup calls up back on the cap, and the cheapest moves made that it needs room for.</div><div id="pk-t" class="u-pad u-padb"></div></div>';
      el.innerHTML = h;
      var focusCol = fc === null ? [] : [{ k: 'fc', l: 'Δ ' + E.CATS[fc].l, title: 'Change in your expected result in ' + E.CATS[fc].name + ' with him added (a win counts 1, a tie ½), in percentage points', cls: 'num', v: function (r) { return r.by[fc]; }, f: function (r) { return Math.abs(r.by[fc]) >= 0.005 ? '<b>' + ui.delta(r.by[fc] * 100, 0) + '%</b>' : '<span class="faint">0</span>'; } }];
      ui.table(U.qs('#pk-t', el), {
        rows: X.rows, sort: fc === null ? 'gain' : 'fc', phPage: 12, csv: 'pickups-week-' + w.n + '.csv', search: function (r) { return r.p.n + ' ' + r.p.t; },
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
