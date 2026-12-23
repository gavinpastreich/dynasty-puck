/* Dynasty Puck HQ - Scouting the opponent, on the Weekly Matchup page (it was a page of its own): a lineup tuned to beat this
   one team rather than the league in general, the odds with other lineups, and what they do well. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;

  function expCats(P) { return DP.E.sum(P.map(function (x) { return x.w + x.t / 2; })); }
  function kept(P, punt) { return punt.length ? DP.mycats.kept(P.map(function (x) { return x.w + x.t / 2; }), punt) : expCats(P); }
  // The usual lineup optimizer values a stat by what it's worth in an even matchup. Against one known opponent a
  // category you'll win or lose by a mile is worth little, and a close one is worth a lot: weight each category by how
  // likely one more unit is to flip it (the normal density at the projected margin), then re-optimize. Two passes.
  // opts.punt: categories the team gives up (mycats.js): no weight in choosing, and not counted in eBase and eTuned.
  // Call-ups have to be worth more than a wash, and more when they cost a drop, as in the lineup check (E.upFloor)
  DP.tunedLineup = function (team, wi, B, opts) {
    var E = DP.E, ros = E.rosters[team], punt = (opts && opts.punt) || [], T = tune(ros, wi, B, punt), S;
    var on = Object.keys(ids(T.tuned.lu));
    if (E.spots(team, on).up.length) S = tune(ros.filter(function (p) { return p.fs === 'A' || p.fs === 'R'; }), wi, B, punt);
    return S && S.eTuned > T.eTuned - E.upFloor(team, wi, on, Object.keys(ids(S.tuned.lu))) ? S : T;
  };
  function tune(ros, wi, B, punt) {
    var expCats = function (P) { return kept(P, punt); };
    var E = DP.E, base = E.teamWeek(ros, wi, { injuries: true }), best = base, bestE = expCats(E.matchupProbs(base, B)), cur = base;
    for (var it = 0; it < 2; it++) {
      var a = E.catVec(cur), b = E.catVec(B), mult = {};
      E.CATS.forEach(function (cat, c) {
        if (punt.indexOf(cat.k) >= 0) { mult[cat.k] = 0; return; }
        if (a.mu[c] === null || b.mu[c] === null) { mult[cat.k] = 1; return; }
        if (cat.k === 'SHO') { mult.SHO = Math.max(0.1, E.shoGain(a.sho.p, b.sho.p) / E.W8.SHO); return; }
        var sd = Math.sqrt(Math.max(1e-9, a.va[c] + b.va[c])), z = (a.mu[c] - b.mu[c]) / sd;
        mult[cat.k] = Math.max(0.1, Math.exp(-0.5 * z * z));
      });
      cur = E.withWeights(mult, function () { return E.teamWeek(ros, wi, { injuries: true }); });
      var e = expCats(E.matchupProbs(cur, B));
      if (e > bestE + 1e-6) { best = cur; bestE = e; }
    }
    return { base: base, tuned: best, eBase: expCats(E.matchupProbs(base, B)), eTuned: bestE };
  }
  function ids(lu) { var o = {}; lu.F.concat(lu.D, lu.G).forEach(function (x) { o[x.p.id] = x.p; }); return o; }
  function later(o, k, f) { Object.defineProperty(o, k, { configurable: true, enumerable: true, get: function () { var v = f(); Object.defineProperty(o, k, { value: v, enumerable: true }); return v; } }); }
  DP.scoutData = function (me, wi) {
    var E = DP.E, opp = E.opponent(me, wi); if (!opp) return null;
    var oppSet = E.setLineupIds(opp), B = oppSet ? E.teamWeek(E.rosters[opp], wi, { only: oppSet, injuries: true }) : E.teamWeek(E.rosters[opp], wi, { injuries: true });
    var punt = DP.mycats ? DP.mycats.on(me) : [], T = DP.tunedLineup(me, wi, B, { punt: punt }), mySet = E.setLineupIds(me), A = mySet ? E.teamWeek(E.rosters[me], wi, { only: mySet, injuries: true }) : null;
    var P = E.matchupProbs(T.tuned, B), a = E.catVec(T.tuned), b = E.catVec(B);
    // Start / Sit: the changes from the lineup as set in Fantrax (what to change there), as on the Team Hub; with no
    // lineup set, from the best lineup against the league. (Compared with the best-vs-league lineup it could say "start
    // X, sit Y" while the Team Hub said the opposite about the same near-tie. HQ usability test)
    var ti = ids(T.tuned.lu), bi = ids(T.base.lu), ref = bi;
    if (mySet) { ref = {}; E.rosters[me].forEach(function (p) { if (mySet[p.id]) ref[p.id] = p; }); }
    var start = Object.keys(ti).filter(function (k) { return !ref[k]; }).map(function (k) { return ti[k]; });
    var sit = Object.keys(ref).filter(function (k) { return !ti[k]; }).map(function (k) { return ref[k]; });
    var games = function (agg) { return E.sum(agg.lu.F.concat(agg.lu.D).map(function (x) { return E.games(x.p, wi).N || 0; })); };
    var H = E.history();
    // their lineup as set can leave good players out (benched, back from injury): the odds if they put their best one
    // in, and who that starts. With only "as set", this page read 74% while the sim said 60% (third HQ usability test)
    var oChk = oppSet ? DP.lineupChk(opp, wi) : null, oFix = oChk && oChk.start && oChk.start.length ? oChk.start.map(function (x) { return x.p; }) : [];
    var X = { me: me, opp: opp, wi: wi, B: B, oppSet: !!oppSet, oFix: oFix, T: T, P: P, a: a, b: b, start: start, sit: sit, set: A, punt: punt, eSet: A ? kept(E.matchupProbs(A, B), punt) : null,
      gMe: games(T.tuned), gOpp: games(B), hist: H, rows: DP.seasonRows ? DP.seasonRows(opp) : [] };
    // the win chances are 3,000 simulated weeks each: worked out when asked for, so the page can show the lineup first
    later(X, 'odds', function () { return DP.weekSim(me, opp, T.tuned, B, wi + 1); });
    later(X, 'best', function () { return DP.bestOdds ? DP.bestOdds(wi, me) : null; });
    later(X, 'oddsFix', function () { return oFix.length ? DP.weekSim(me, opp, T.tuned, E.teamWeek(E.rosters[opp], wi, { injuries: true }), wi + 1) : null; });
    return X;
  };

  // why a team has no opponent in a week: only the playoffs do that (Weekly Matchup, Pickup Planner)
  DP.noOppText = function (t, wi) {
    var E = DP.E, w = E.weeks[wi], S = DP.poStatus ? DP.poStatus(t) : null;
    if (S && S.out) return esc(U.teamName(t)) + ' ' + esc(S.text) + ', so no matchup is left.';
    if (w && w.po && !E.poPairs(wi)) return 'The opponent for playoffs round ' + w.po + ' is settled by ' + (w.po > 1 ? 'round ' + (w.po - 1) : 'the final standings') + '. The <a href="#/playoffs">Playoff Picture</a> has the bracket as it looks now.';
    return 'No opponent that week.';
  };
  // the parts of the Weekly Matchup page that need a real matchup still to lock: X = DP.scoutData(us, wi)
  // the same week with other lineups, one line each, under the page's own number (both best lineups)
  DP.scoutOdds = function (X) {
    var them = esc(U.teamName(X.opp)), li = [], same = X.T.eTuned - X.T.eBase <= 0.005, mine = X.me === DP.state.team, who = mine ? 'your' : esc(U.poss(U.teamName(X.me))), set = esc(mine ? U.oppSetText() : U.oppSetText().replace('their', U.poss(U.teamName(X.opp))));
    var tuned = same ? who + ' best lineup' : who + ' lineup tuned for ' + them + ' (below)', full = X.oddsFix || X.odds;
    if (!same && (X.oddsFix || !X.oFix.length)) li.push('<li><b>' + U.odds(full.win) + '</b> with ' + tuned + '</li>');
    if (X.oddsFix) li.push('<li><b>' + U.odds(X.odds.win) + '</b> with ' + (same ? tuned : 'that lineup') + ' against ' + set + ', which leaves out ' + X.oFix.slice(0, 3).map(function (p) { return ui.plink(p) + (p.inj ? ' ' + ui.injBadge(p) : ''); }).join(', ') + (X.oFix.length > 3 ? ' and ' + (X.oFix.length - 3) + ' more' : '') + '</li>');
    return li.length ? '<ul class="list-plain small mu-alt">' + li.join('') + '</ul>' : '';
  };
  DP.scoutLineup = function (X) {
    var E = DP.E, opp = X.opp, wi = X.wi, mine = X.me === DP.state.team, gain = X.T.eTuned - X.T.eBase, n1 = function (v) { return '<b>' + U.fmt(v, 1) + '</b>'; };
    var nm = function (p) { return '<li>' + ui.pcell(p, { pos: 1 }) + ' <span class="faint small">' + (E.games(p, wi).N || 0) + 'G</span></li>'; };
    var hurt = E.rosters[opp].filter(function (p) { return p.fs === 'A' && E.injuredOut(p, wi); });
    var h = '<h2>Lineup to beat ' + esc(U.teamName(opp)) + '</h2><div class="hint">The close categories count most here, and the ones ' + (mine ? 'you' : 'they') + '\'ll win or lose by a mile hardly at all. Injured players are left out. Lineups lock ' + esc(DP.lockText(wi).replace(/^locks /, '')) + '.</div>';
    if (DP.mycats) h += DP.mycats.line(X.me, { say: 'This lineup leaves them out; the odds count all ' + E.NC + '.' });
    h += '<p class="small">Against ' + esc(X.oppSet ? U.oppSetText() : 'their best lineup') + ' it is worth ' + n1(X.T.eTuned) + ' of ' + (X.punt.length ? 'the ' + (E.NC - X.punt.length) + ' categories you keep' : E.NC + ' categories') + (gain > 0.005 ? ', ' + n1(X.T.eBase) + ' with the best lineup against the whole league' : '') + (X.eSet === null ? '' : U.fmt(X.eSet, 1) === U.fmt(X.T.eTuned, 1) ? ', about the same as the one set in Fantrax now' : ' and ' + n1(X.eSet) + ' with the one set in Fantrax now') + '.</p>';
    // changes that add up to a wash are no reason to touch the lineup, as in the lineup check (unless a starter can't play)
    if (X.start.length && X.eSet !== null && X.T.eTuned - X.eSet < E.WASH && !X.sit.some(function (p) { return E.injuredOut(p, wi) || !E.games(p, wi).N; })) h += '<div class="callout good">✓ The lineup set in Fantrax is as good: the changes below would be a wash (under ' + E.WASH + ' expected categories).</div>';
    if (X.start.length) h += '<p class="u-mbs small muted">' + (X.set ? 'Changes from the lineup set in Fantrax.' : 'No lineup set in Fantrax yet: changes from the best lineup against the league.') + (mine ? ' The Team Hub\'s lineup check aims at the whole league' + (X.punt.length ? ' and all ' + E.NC + ' categories, so it can prefer other players.' : ', so on a near-tie it can prefer the other player.') : '') + '</p><div class="grid g2"><div><h3 class="small">Start</h3><ul class="list-plain">' + X.start.map(nm).join('') + '</ul></div><div><h3 class="small">Sit</h3><ul class="list-plain">' + X.sit.map(nm).join('') + '</ul></div></div>';
    else h += '<div class="callout good">' + '✓ ' + (X.set ? 'The lineup set in Fantrax is already the one to beat this team.' : 'The best lineup against the league is also the best against this team.') + '</div>';
    if (mine && DP.tryLu) h += '<p class="u-mts"><a class="btn sm" href="' + U.hash('matchup', null, { view: 'try', w: wi + 1, from: gain > 0.005 || Object.keys(ids(X.T.tuned.lu)).sort().join() !== Object.keys(ids(E.baseline[X.me][wi].lu)).sort().join() ? 'beat' : 'best', vs: X.oppSet ? 'set' : 'best' }) + '">' + ui.icon('swap') + 'Try your own changes to it</a></p>';
    if (DP.minorsNote && DP.minorsNote(X.start)) h += '<p class="small warn">' + DP.minorsNote(X.start) + '</p>';
    var R = DP.lineupRoom(X.me, wi, Object.keys(ids(X.T.tuned.lu)), []);
    if (R.over && R.up.length) h += '<p class="small warn">That makes ' + R.n + ' players on Active + Bench, and ' + R.lim + ' is the most: ' + (R.over > 1 ? R.over + ' have' : 'one has') + ' to go. The <a href="' + U.hash('team', X.me, { view: 'week' }) + '">Team Hub</a> has the cheapest ways.</p>';
    if (hurt.length) h += '<p class="small">Hurt but still active for them in Fantrax: ' + hurt.map(function (p) { return ui.plink(p) + ' (' + esc(p.inj[0]) + ')'; }).join(', ') + '.</p>';
    if (X.B.r.gFail > 0.12) h += '<p class="small warn">With the goalies they have set, they have a ' + U.odds(X.B.r.gFail) + ' chance of fewer than ' + E.RULES.goalieMinGP + ' goalie games, which would hand ' + (mine ? 'you' : esc(U.teamName(X.me))) + ' ' + esc(E.gMinLabel()) + '.</p>';
    return h;
  };
  // what they do well this season (real weekly results), or '' before the first week is in
  DP.scoutSeason = function (X) {
    var E = DP.E, H = X.hist, opp = X.opp; if (!H.nReg || !H.rank[opp]) return '';
    var r = (H.rankT || H.rank)[opp], best = r.map(function (x, c) { return [x, c]; }).sort(function (a, b) { return a[0] - b[0]; }), l = function (x) { return esc(E.CATS[x[1]].l); };
    var last = X.rows.slice(-3).map(function (z) { return '<span class="wkchip ' + z.res + '"><span class="wk">W' + z.n + '</span><b>' + z.res + '</b> <span class="num">' + z.W + '-' + z.L + '-' + z.T + '</span> ' + U.teamBadge(z.opp, 'sm') + '</span>'; }).join('');
    var act = E.actual(), rec = act && !act.odd ? act.rec[opp] : null;
    return '<h2>' + U.teamBadge(opp) + ' ' + esc(U.poss(U.teamName(opp))) + ' season so far</h2><div class="hint">Rank of ' + E.teams.length + ' in weekly averages from the ' + H.nReg + ' weeks played (real results), and their record in the category.</div>' +
      '<p class="small">' + (rec ? '<b>' + rec.W + '-' + rec.L + '-' + rec.T + '</b> · ' + (DP.withWeekText(opp) ? DP.withWeekText(opp) + ' · ' : '') : '') + DP.tierBadge(opp) + ' · <a href="#/team/' + encodeURIComponent(opp) + '">Their Team Hub</a></p>' + (last ? '<div class="wkchips u-mbs">' + last + '</div>' : '') +
      '<div class="catgrid">' + best.map(function (x) { var c = x[1], rc = H.rec[opp][c]; return '<div class="catcell ' + (x[0] <= 4 ? 'hi' : x[0] >= 11 ? 'lo' : '') + '"><b>' + l(x) + '</b><span class="num">' + U.ord(x[0]) + '</span><span class="small muted num">' + rc[0] + '-' + rc[1] + '-' + rc[2] + '</span></div>'; }).join('') + '</div>' +
      '<p class="small">Strongest: ' + best.slice(0, 3).map(l).join(', ') + ' · weakest: ' + best.slice(-3).reverse().map(l).join(', ') + '.</p>';
  };
})();
