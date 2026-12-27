/* Dynasty Puck HQ - Trade Machine, Trade Finder, Past trades, Draft Picks. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, C = DP.C;
  DP.pages = DP.pages || {};

  // ------------------------------------------------------------ lenses
  // deal: for judging a trade that could be made now, so without this season once it can't help it (E.tradeL)
  DP.lenses = function (q, deal) {
    var E = DP.E, fit = E.fitLeagueLens();
    var custom = { key: 'custom', name: 'Custom', lam: q && q.lam !== undefined ? +q.lam : 0.5, disc: q && q.disc !== undefined ? +q.disc : 0.85, pick: q && q.pick !== undefined ? +q.pick : 1, now: q && +q.now ? +q.now : 1 };   // (now=0: a link made after the deadline; the slider starts at 0.25)
    var nm = function (L, name) { return Object.assign({}, L, { name: name }); };
    var M = nm(E.LENS_MODEL, 'The site\'s model'), F = nm(fit, fit.n === 1 ? 'What our one trade paid' : 'What our ' + fit.n + ' trades paid');
    return deal ? { model: E.tradeL(M), league: E.tradeL(F), custom: E.tradeL(custom) } : { model: M, league: F, custom: custom };
  };
  function lensText(L) {
    return 'cap cost counted ' + Math.round(L.lam * 100) + '% · future discount ' + Math.round((1 - L.disc) * 100) + '%/yr · picks ×' + L.pick + ' · ' + DP.sy(0) + (DP.E.nextOnly() && !L.now ? ' left out (a deal now can\'t help it)' : ' season ×' + L.now);
  }
  DP.lensText = lensText;

  // ------------------------------------------------------------ team context: contention status + strategy
  // where a team stands for a deal made now: this season, or, once a deal can only help the next one, that one (after the deadline a team
  // out of the playoffs stood there as "Not contending" beside "projects a 65% title share for 2027-28, so buy")
  DP.dealTier = function (t) { var E = DP.E, c = E.contention()[t]; return c && c.at(c.y0 || (E.nextOnly() && E.YEARS[1] ? 1 : 0)); };
  // deal: on a page about trades, by dealTier; anywhere else the team's status this season
  DP.tierBadge = function (t, deal) {
    var E = DP.E, c = E.contention()[t]; if (!c) return '';
    var x = deal ? DP.dealTier(t) : c.at(c.y0), D = x.tier === 'early' && DP.early(x.y);
    if (D) return '<span class="badge info" title="' + esc('Starting places with a player signed for ' + DP.sy(x.y) + '. Its auction is still to come, so nobody is a contender yet') + '">' + D.by[t] + ' of ' + D.one + ' signed</span>';
    return '<span class="badge ' + (x.tier === 'contender' ? 'good' : x.tier === 'bubble' ? 'warn' : 'info') + '" title="' + esc(DP.sy(x.y) + (x.y ? ' projected title share ' : ' title odds ') + DP.poPct(x.odds, 1) + ' · win-now weight ×' + U.fmt(x.k, 2)) + '">' + esc(E.TIER[x.tier]) + '</span>';
  };
  // Contention Windows: the seasons whose projected title share beats an average team's (1 in n), as ranges
  // ("2026-27 to 2028-29", "2030-31 on"). Stated rule instead of the old labels' unstated z-score cut-offs (ninth data audit).
  DP.windowLabel = function (share) {
    var E = DP.E, Y = E.YEARS, bar = 1 / E.teams.length, runs = [], a = -1;
    for (var y = 0; y <= Y.length; y++) {
      var on = y < Y.length && share[y] >= bar;
      if (on && a < 0) a = y;
      if (!on && a >= 0) { runs.push([a, y - 1]); a = -1; }
    }
    if (!runs.length) return 'No season above average';
    if (runs.length === 1 && runs[0][0] === 0 && runs[0][1] === Y.length - 1) return 'Every season shown';
    return runs.map(function (r) { return r[1] === Y.length - 1 && r[0] > 0 ? Y[r[0]] + ' on' : r[0] === r[1] ? Y[r[0]] : Y[r[0]] + ' to ' + Y[r[1]]; }).join('; ');
  };
  DP.deadlineNote = function (opts) {
    var E = DP.E, dl = E.RULES.tradeDeadline ? new Date(E.RULES.tradeDeadline) : null, end = E.seasonEnd(), now = E.now();
    if (E.tradesClosed()) return '<div class="callout warn">The trade deadline (' + esc(E.deadlineText()) + ') has passed. Trades reopen after the season; anything built here is an offseason idea, and this-season value no longer counts for a deal made then.</div>';
    if (!dl || isNaN(dl)) return '';
    var ms = dl - now;
    // the last two days: say so on the trade pages too, not only on the Deadline page and the dashboard
    if (ms > 0 && ms < 2 * 864e5 && !(opts && opts.noSoon)) {
      var hh = Math.floor(ms / 36e5), mm = Math.floor(ms % 36e5 / 6e4);
      return '<div class="callout warn">' + ui.icon('hourglass') + ' The trade deadline is <b>' + esc(E.deadlineText()) + '</b>, in ' + (hh ? hh + ' hour' + (hh === 1 ? '' : 's') + ' ' : '') + mm + ' minute' + (mm === 1 ? '' : 's') + '. A deal has to go through in Fantrax by then; after it, trades wait until the season is over. <a href="#/deadline">Trade Deadline</a></div>';
    }
    if (end && now > end) return '<div class="callout info">The ' + esc(E.YEARS[0]) + ' season is over and trades are open again. The hometown discount goes only to a team that held a player from the deadline (' + esc(E.deadlineText()) + ') until he became a free agent, so a pending free agent traded now carries none.</div>';
    return '';
  };
  // Past trades: a side ahead on the model's values (the grade) and behind on the league lens, or the other way round: why, in a
  // few words. sides = [{m, gm, l, gl}] (got and gave on each lens); '' when the two agree on who is ahead
  DP.lensNote = function (sides) {
    var split = sides.some(function (s) { var a = s.m - s.gm, b = s.l - s.gl; return a * b < 0 && Math.abs(a) >= 0.5 && Math.abs(b) >= 0.5; });
    return split ? '<p class="small muted lens-note">The grade and our league\'s own prices don\'t agree here: the grade goes by the site\'s model today, the other by what teams in this league have paid for such pieces.</p>' : '';
  };
  // A team on the edge (in the mix, the playoffs not sure): which way it leans, from numbers the site has already. Buy small when the playoffs
  // are likely (LIKELY) and next season doesn't look clearly better; sell what ends this season when it misses them more often than not; level
  // in between, and then what would tip it. lead = the lean itself, text = with its reason. A season looks clearly better with half as much
  // title share again and 3 points more (both numbers move by a point or two from one night to the next)
  var LIKELY = 0.6, EVEN = 0.5;
  DP.leanRule = function () { return 'A team in the mix leans to small upgrades while the playoffs are likely (' + U.pct(LIKELY, 0) + ' or more) and to selling once they are less likely than not and the deadline is at most ' + U.DEAL_SEASON / 7 + ' weeks away; in between there is no lean yet.'; };
  function onTheEdge(t, c) {
    var E = DP.E, po = c.po, P = DP.poPct(po), n = E.YEARS.length > 1 ? c.at(1).odds : 0, yn = E.YEARS[1], better = n >= 1.5 * c.champ && n - c.champ >= 0.03, d = U.deadlineIn();
    var ends = E.rosters[t].filter(function (p) { return DP.pendingUFA && DP.pendingUFA(p); }).length;
    var o = function (lean, short, lead, rest) { return { key: 'decide', lean: lean, short: short, lead: lead, text: lead + rest }; };
    if (po >= LIKELY && !better) return o('buy', 'Leaning to small upgrades', 'Lean: small upgrades now, no first-round pick', ', because the playoffs are likely (' + P + ')' + (!yn ? '.' : c.champ >= n ? ' and this year looks better than next: ' + DP.poPct(c.champ, 1) + ' title odds now, ' + DP.poPct(n, 1) + ' projected for ' + yn + '.' : ' and next year doesn\'t look clearly better: ' + DP.poPct(c.champ, 1) + ' title odds now, ' + DP.poPct(n, 1) + ' projected for ' + yn + '.'));
    if (po >= LIKELY) return o('even', 'No lean yet', 'No lean yet', ': the playoffs are likely (' + P + '), but next year looks better: ' + DP.poPct(c.champ, 1) + ' title odds now, ' + DP.poPct(n, 1) + ' projected for ' + yn + '. So buy only players signed past this season. If the playoffs drop under ' + U.pct(EVEN, 0) + ', sell the contracts that end this season.');
    if (po < EVEN && d !== null && d > U.DEAL_SEASON) return o('even', 'No lean yet', 'No lean yet', ': the playoffs are less likely than not (' + P + '), but the trade deadline is still ' + d + ' days away. If that is still so in its last six weeks, sell the contracts that end this season.');
    if (po < EVEN) return o('sell', 'Leaning to selling', 'Lean: sell ' + (ends ? 'the contract' + (ends === 1 ? ' that ends' : 's that end') + ' this season' : 'a veteran or two') + ', keep the young ones', ', because the playoffs are less likely than not (' + P + ')' + (ends ? ' and ' + (ends === 1 ? 'that player leaves' : 'those ' + ends + ' players leave') + ' for nothing in the summer' : '') + '.' + (better ? ' Next year looks better too: ' + DP.poPct(c.champ, 1) + ' title odds now, ' + DP.poPct(n, 1) + ' projected for ' + yn + '.' : ''));
    // level: this week's result can tip it (the same seasons, split by who won the week)
    var r = E.openSim().filter(function (x) { return x.t === t; })[0], s = r && r.stakes, wk = s && E.weeks[s.wk] ? U.wk(E.weeks[s.wk], 'in') : '', L = wk && s.poL < EVEN, W = wk && s.poW >= LIKELY;
    return o('even', 'No lean yet', 'No lean yet', ': the playoffs are close to a coin flip (' + P + '). ' + (L || W ? (L ? 'A loss in ' + wk + ' would tip it to selling (' + DP.poPct(s.poL) + ')' : '') + (L && W ? ', a win' : W ? 'A win in ' + wk + ' would tip it' : '') + (W ? ' to small upgrades (' + DP.poPct(s.poW) + ')' : '') + '.' : 'Under ' + U.pct(EVEN, 0) + ' it is time to sell, from ' + U.pct(LIKELY, 0) + ' on small upgrades fit.'));
  }
  DP.PO_IN = 0.85;   // from here on a team is "in": the Team Hub's advice and the reasons beside a deal ("Fighting for a playoff spot (97%)" stood there)
  DP.strategy = function (t) {
    var E = DP.E, C = E.contention(), c = C[t], D = DP.early(c.y0), my = DP.state && DP.state.team, own = !my || my === t, yu = own ? 'you' : 'this team', yr = own ? 'your' : 'its';   // (another team's Team Hub said "to you" of that team)
    // before the auction nobody is a buyer or a seller: what a team has signed, and what is still to be won
    if (D) return { key: 'early', short: 'Auction to come', text: 'Too early to buy or sell on title odds: ' + U.teamName(t) + ' has players signed for ' + D.by[t] + ' of its ' + D.one + ' starting places in ' + DP.sy(D.y) + ' (the league: ' + D.have + ' of ' + D.need + '), and the auction fills the rest.' };
    if (E.nextOnly() && E.YEARS.length > 1) {   // trades closed or the season over: a deal can only help next season's team
      var n = c.at(1), yn = E.YEARS[1], open = !E.tradesClosed(), when = open ? '' : ' once trades reopen after the season';
      var pre = (open ? 'With' : 'Trades are closed, so for this season only free agents can still help. For the summer: with') + ' the players already under contract for ' + yn + ', this roster projects ' + U.an(DP.poPct(n.odds, 1)) + ' title share that season (an even share is ' + U.pct(1 / E.teams.length, 1) + '). ';
      if (n.tier === 'contender') return { key: 'buy', short: 'Buy for ' + yn, text: pre + 'Each ' + yn + ' category win is worth ×' + U.fmt(n.k, 2) + ' the league average to ' + yu + ', so trading picks and prospects for players signed for ' + yn + ' makes sense' + when + '.' };
      if (n.tier === 'bubble') return { key: 'decide', short: 'Pick a lane for ' + yn, text: pre + 'That is close to the middle: the auction and a big move can lift it into the title race' + when + ', or ' + yr + ' veterans signed past ' + E.YEARS[0] + ' can fetch younger pieces.' };
      return { key: 'sell', short: n.rise ? 'Build for ' + E.YEARS[n.rise] : 'Sell & build', text: pre + 'Players whose value comes in ' + yn + ' should fetch more in picks and young players than they add here' + when + '.' + (n.rise ? ' The core already under contract stacks up well against the league by ' + E.YEARS[n.rise] + ', so build toward that.' : '') };
    }
    if (c.tier === 'contender') return { key: 'buy', short: 'Buy for this season', text: 'A real title shot (' + DP.poPct(c.champ, 1) + ' title odds). Each ' + DP.sy(0) + ' category win is worth ×' + U.fmt(c.k[0], 2) + ' the league average to ' + yu + ', so trading picks, prospects and later-year value for help this season makes sense.' };
    // nearly sure of the playoffs, but not among the title favorites: there is no lane to pick
    if (c.tier === 'bubble' && c.po >= DP.PO_IN) return { key: 'in', short: 'In, but not a title favorite', text: (c.po === 1 ? 'In the playoffs' : DP.poPct(c.po) + ' playoff odds') + ', with ' + DP.poPct(c.champ, 1) + ' title odds. Small upgrades fit: they cost little and help the seed. A rental by itself isn\'t worth a first-round pick or one of ' + yr + ' best prospects.' };
    if (c.tier === 'bubble') return onTheEdge(t, c);
    // still well below average next season too: say so, since the sell list then includes young regulars whose value
    // is mostly next season's (the text said "veterans" above a list led by 22-year-olds. HQ usability test)
    var two = E.YEARS.length > 1 && c.k[1] < 0.9 && E.teams.some(function (x) { return C[x].k[1] > c.k[1]; });
    return { key: 'sell', short: c.rise ? 'Build for ' + E.YEARS[c.rise] : 'Sell & build', text: 'Not a title team this season (' + DP.poPct(c.champ, 1) + ' title odds)' + (two ? ' and not projected to be one in ' + E.YEARS[1] : '') + '. ' +
      (two ? 'What a player adds in those two seasons counts far more for a contender than for ' + yu + ', so the ones whose value comes then (veterans, and young regulars on deals that end by then) should fetch more in picks and prospects than they add here.'
        : 'What a player adds this season counts far more for a contender than for ' + yu + ', so veterans on short deals should fetch more in picks and young players than they add here.') + (c.rise ? ' The core already under contract stacks up well against the league by ' + E.YEARS[c.rise] + ', so build toward that.' : '') };
  };
  // the same in two or three words, for a team that isn't out of it (Trade Deadline: a team at 98% of the playoffs was told to pick a lane)
  DP.laneText = function (t) { var s = DP.strategy(t); return { buy: 'buying', in: 'small upgrades' }[s.key] || { buy: 'small upgrades', sell: 'leaning to selling', even: 'no lean yet' }[s.lean] || (s.key === 'sell' ? 'selling' : 'pick a lane'); };
  // which way a team on the edge leans, after a line about the deadline (Dashboard, What needs me today); '' for every other team. Only once the
  // season sim's numbers are there (DP.oddsReady): it is asked for on pages that don't wait for them
  DP.leanText = function (t) { var s = DP.oddsReady() && !DP.E.nextOnly() ? DP.strategy(t) : {}; return s.lean ? ': ' + s.short.charAt(0).toLowerCase() + s.short.slice(1) : ''; };
  // "Team context" card for a trade: use value (roster fit x window) for each team
  // the deal in a line for one team, in the parts Team context adds up: category wins this season (g0, the Δ of Impact by team), what
  // this season's salary and cap space add to that or take off it (the rest of u.now), and the later seasons with the picks (u.later).
  // u = its part of E.tradeUse, f = what one category win this season is worth to it ("About even for Worcester Gators: more category wins
  // this season, little change after" said why only to who knows that a team out of the race gains little by them: the Trade Finder's words)
  // room: what the deal does to its cap room this season with the injured back ($M). The money is only named when that moves the same way: cap
  // space and a salary of the same size aren't worth the same (Stamkos and the $3.5M he counts was "more cap room" for the team that got both)
  function inShort(t, u, f, late, room) {
    var sg = function (x, m) { return x >= m ? 1 : x <= -m ? -1 : 0; }, this0 = !late && typeof u.g0 === 'number';
    var n = this0 ? sg(u.g0, 0.3) : 0, m = this0 ? sg(u.now - f * u.g0, 0.5) : 0, l = sg(u.later, 0.5), T = sg(u.total, 0.5), you = t === DP.state.team;
    if (room !== undefined && m * room < 0.05) m = 0;
    // (the money last where both seasons go the same way: "more category wins this season for more salary and more long-term value" priced the value too)
    var w = (n ? (n > 0 ? 'more' : 'fewer') + ' category wins' : 'little change') + ' this season' + (n && f < 0.6 && T !== n ? ' that hardly count for ' + (you ? 'you' : 'them') : ''), b = (l > 0 ? 'more' : 'less') + ' long-term value', a = w + (m < 0 ? (n > 0 ? ' for' : ' and') + ' more salary' : m > 0 ? (n < 0 ? ' but' : ' and') + ' more cap room' : '');
    var both = w + ' and ' + b + (m < 0 ? (n > 0 ? ', for' : ', with') + ' more salary' : m > 0 ? (n < 0 ? ', but' : ', with') + ' more cap room' : '');
    var why = late ? (l ? b : '') : n && l ? (n === l ? both : a + ', ' + b + (T ? (T === n ? '; this season counts for more' : '; the later seasons count for more') : '; the two about cancel out')) : l ? a + ', ' + b : n ? a + ', little change after' : m ? a : '';
    return '<li>' + U.teamBadge(t, 'sm') + ' <span><b' + (T ? ' class="' + (T > 0 ? 'good' : 'bad') + '"' : '') + '>' + (T > 0 ? 'Helps ' : T < 0 ? 'Costs ' : 'About even for ') + (you ? 'you' : esc(U.teamName(t))) + '</b>' + (why ? ': ' + why : '') + '.</span></li>';
  }
  DP.tradeShort = inShort;
  // Active + Bench after a deal, everybody in the slot he is in now (a prospect in a Minors slot or a player on IR takes none), against the
  // most a team may hold: { n, was, lim, over: how many have to go }. null when Fantrax's slots aren't in the data,
  // or no lineup is left to lock, or trades are closed (a deal for the summer meets the summer's roster)
  DP.tradeSpots = function (t, inP, outP) {
    var E = DP.E, on = function (p) { return p.fs === 'A' || p.fs === 'R'; }, was = E.rosters[t].filter(on).length, lim = E.rosterLimit();
    if (!was || E.lockWeek() === null || E.nextOnly()) return null;
    var n = was + inP.filter(on).length - outP.filter(on).length;
    return { n: n, was: was, lim: lim, over: n > was ? Math.max(0, n - lim) : 0 };
  };
  // over the cap after a deal; of next season's (y = 1) only a deal that makes it worse, as in the Trade Finder (DP.tradeCap)
  function overBy(t, space, y) { return space < -0.0005 && !(y && space >= DP.E.teamCap(t)[y].space - 0.0005); }
  // the players in a deal between two teams who are probably not for sale (DP.core), when what comes back is less than an offer their team can't refuse
  function heldBack(teams, moves, L, rows) {
    var E = DP.E, LL = L.key === 'league' ? null : E.tradeL(E.fitLeagueLens());
    return [].concat.apply([], teams.map(function (t) {
      var ps = moves.filter(function (m) { return m.from === t && m.asset.kind === 'player'; }).map(function (m) { return m.asset.p; }), core = ps.filter(DP.core); if (!core.length) return [];
      var of = function (lens) { return ['from', 'to'].map(function (k) { return E.sum(moves.filter(function (m) { return m[k] === t; }).map(function (m) { return E.assetValue(m.asset, lens); })); }); };
      return DP.noRefuse(of(L), LL && of(LL), rows.filter(function (r) { return r.t === t; })[0].u.total, ps) ? [] : core;
    }));
  }
  function contextCard(teams, moves, L, marketBal, out, note) {   // note: what "In short" says besides: not legal, legal only for now, a hometown discount that moves, good for everybody
    var E = DP.E, UV = E.tradeUse(moves, L);
    var rows = teams.map(function (t) { return { t: t, u: UV[t] || { now: 0, later: 0, picks: 0, total: 0, k: E.contention()[t].k }, c: E.contention()[t] }; });
    if (out) rows.forEach(function (r) { out[r.t] = r.u; });
    var good = rows.filter(function (r) { return r.u.total > 0.5; }), bad = rows.filter(function (r) { return r.u.total < -0.5; });
    var hasCap = moves.some(function (m) { return m.asset.kind === 'cap'; });
    // how the 2026-27 cell is built from the Impact table's raw change in expected category wins
    var nowWhy = function (r) {
      var u = r.u, g0 = u.g0, f = r.c.k[0] * ((L && L.now) || 1);
      if (typeof g0 !== 'number' || !f) return '';
      var dc = g0 - (u.now - (u.cap || 0)) / f;
      return 'Change in expected category wins this season ' + U.sgn(g0, 1) + ' (the Δ in Impact by team)' +
        (Math.abs(dc) >= 0.05 ? ', ' + (dc > 0 ? 'minus ' : 'plus ') + U.fmt(Math.abs(dc), 1) + ' for the salary it ' + (dc > 0 ? 'takes on' : 'sheds') + ' for the rest of the season' : '') +
        ', × win-now weight ' + U.fmt(f, 2) + (u.cap ? ', plus ' + U.sgn(u.cap, 1) + ' for the cap space' : '') + ' = ' + U.sgn(u.now, 1);
    };
    var win = !bad.length && good.length === rows.length;
    var fairMkt = marketBal !== null && marketBal !== undefined && Math.abs(marketBal) < 0.1; // same line as the "Fair" badge above
    var late = E.nextOnly();   // this season's columns are left out: the deal can't touch it
    var h = '<div class="u-mt card" data-fold="Each team\'s status, this season and later"><h2>Team context</h2><div class="hint">What the deal is worth to <b>each team</b>, given its roster and window. ' + (late ? '' : DP.sy(0) + ' = the change in expected category wins, with the best lineups after the deal, × the team\'s win-now weight. ') + 'Later seasons = the change in its best projected lineup. Both count the cap cost; picks are at trade value' + (hasCap ? ', and cap space is the salary room it adds or gives up for the rest of this season' : '') + '. <a href="#/windows">Who is contending →</a></div>' +
      '<div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th>Status</th>' + (late ? '' : '<th class="num" title="What one ' + DP.sy(0) + ' category win is worth to this team vs the league average (from its title odds)">Win-now weight</th><th class="num" title="The change in expected category wins this season (the Δ in Impact by team), net of the salary taken on or shed, × the win-now weight. Point at or tap a cell for the steps.">' + DP.sy(0) + '</th>') + (hasCap && !late ? '<th class="num" title="Cap space in the deal: what that much salary room is worth to this team for the rest of ' + DP.sy(0) + ' (already inside the ' + DP.sy(0) + ' column)">of which cap space</th>' : '') + '<th class="num">Later seasons</th><th class="num">Picks</th><th class="num">Worth to the team</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td>' + U.teamChip(r.t, { b: 1 }) + '</td><td>' + DP.tierBadge(r.t, 1) + (DP.dealTier(r.t).tier === 'early' ? '' : ' <span class="faint small">' + DP.poPct(DP.dealTier(r.t).odds, 1) + ' title' + (DP.dealTier(r.t).y ? ' share ' + DP.sy(DP.dealTier(r.t).y) : '') + '</span>') + '</td>' + (late ? '' : '<td class="num">×' + U.fmt(r.c.k[0], 2) + '</td><td class="num" title="' + esc(nowWhy(r)) + '">' + ui.delta(r.u.now, 1) + '</td>') + (hasCap && !late ? '<td class="num">' + ui.delta(r.u.cap || 0, 1) + '</td>' : '') + '<td class="num">' + ui.delta(r.u.later - (r.u.picks || 0), 1) + '</td><td class="num">' + ui.delta(r.u.picks || 0, 1) + '</td><td class="num"><b>' + ui.delta(r.u.total, 1) + '</b></td></tr>';
      }).join('') + '</tbody></table></div>';
    // legality: the cap this season (IR relief and traded cap space included) for every team after the deal; once trades are
    // closed or the season is over, next season's with the contracts signed for it, as "In short" and Impact by team have it
    var y0 = late && E.YEARS[1] ? 1 : 0, ros = E.applyMoves(moves.filter(function (m) { return m.asset.kind === 'player'; }).map(function (m) { return { id: m.asset.p.id, to: m.to }; }));
    var capIn = capNet(moves);
    var after = teams.map(function (t) { return { t: t, c: E.teamCap(t, ros[t], null, capIn[t] || 0)[y0] }; });
    var over = after.filter(function (x) { return overBy(x.t, x.c.space, y0); });
    if (over.length) {
      // a one-click fix when another team in the deal has the room to send the missing cap space along, once its injured players
      // are back too, and isn't sending cap space to a third team already (a team sends one amount). Traded cap space is this
      // season's only, so it can't help next season's cap
      var need = !y0 && over.length === 1 ? Math.ceil(-over[0].c.space * 10 - 1e-6) / 10 : 0, cur = U.parseHash().q, roomWith = function (x) { return E.capWithIR(x.t, ros[x.t], (capIn[x.t] || 0) - need).low; };
      var fix = need ? after.filter(function (x) { return x.t !== over[0].t && !moves.some(function (m) { return m.asset.kind === 'cap' && m.from === x.t && m.to !== over[0].t; }) && roomWith(x) >= -0.0005; }).sort(function (a, b) { return roomWith(b) - roomWith(a); })[0] : null;
      var prev = fix ? moves.filter(function (m) { return m.asset.kind === 'cap' && m.from === fix.t && m.to === over[0].t; })[0] : null;
      var rest = fix ? moves.filter(function (m) { return !(m.asset.kind === 'cap' && m.from === fix.t); }) : [];
      note.bad = '<div class="callout bad"><b>Not legal as built</b>: ' + over.map(function (x) { return esc(U.teamName(x.t)) + ' would be ' + U.m(-x.c.space) + ' over its ' + DP.sy(y0) + ' cap' + (x.c.adj ? ' (' + U.m(x.c.cap) + ' after cap trades)' : ''); }).join('; ') + (y0 ? ' with the contracts already signed for it. Add salary going back, or clear room first.' : fix ? '. Add salary going back, clear room first, or:' : '. Add salary going back, send cap space with the deal, or clear room first.') +
        (fix ? ' <a class="btn sm" href="' + U.hash('trade', null, Object.assign({}, cur, { t: teams.join(','), p: '', a: encode(rest.concat([{ asset: { kind: 'cap', amt: +(need + (prev ? prev.asset.amt : 0)).toFixed(1) }, from: fix.t, to: over[0].t }])) })) + '">＋ ' + esc(U.teamName(fix.t)) + ' sends ' + U.m(need + (prev ? prev.asset.amt : 0), 1) + ' of cap space</a>' : '') + '</div>';
    }
    // legal today but over once the IR players its own projection brings back are activated (the odds count on them)
    var irOver = y0 ? [] : after.filter(function (x) { return x.c.space >= -0.0005; }).map(function (x) { return { t: x.t, ir: E.capWithIR(x.t, ros[x.t], capIn[x.t] || 0), was: E.capWithIR(x.t) }; }).filter(function (x) { return x.ir.low < -0.0005; });
    note.li = irOver.map(function (x) {
      var n = x.ir.back.length, b0 = x.ir.back[0], alone = x.ir.back.filter(function (b) { return x.ir.space - b.sal < -0.0005; })[0], one = n > 1 ? alone : b0, you = x.t === DP.state.team;
      var less = x.was.low < x.ir.low - 0.0005;   // (over then without the deal too, and by more: it helps)
      return '<li>' + ui.icon('money') + ' <span>' + (less ? '<b>Helps the cap once injured players return, but not all the way</b>: ' : '<b class="warn">Legal today, but not once injured players return</b>: ') + (you ? 'you' : esc(U.teamName(x.t))) + ' would be ' + U.m(-x.ir.low) + ' over the cap once ' +
        (n > 1 ? n + ' IR players are back' + (one ? ' (' + esc(one.p.n) + ' alone is enough, ' + esc(DP.irBackWhen(one)) + ')' : '') : esc(b0.p.n) + ' is (' + U.sal(b0.sal) + ', ' + esc(DP.irBackWhen(b0)) + ')') +
        (x.was.low < -0.0005 ? '. Without the deal ' + (you ? 'you are ' : 'it is ') + U.m(-x.was.low) + ' over then' : '') + '.</span></li>';
    });
    // a pending free agent traded before the deadline takes his hometown discount to the new team (ninth HQ usability
    // test: a deadline sale with nothing said about it)
    var pend = U.htdIf() && DP.pendingUFA ? moves.filter(function (m) { return m.asset.kind === 'player' && DP.pendingUFA(m.asset.p); }) : [];
    // (one line for each team that gets some: three rentals in one deal said it three times)
    var htd = E.RULES.htdPct || 0, and = function (l) { return l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0]; };
    teams.forEach(function (t) {
      var P = pend.filter(function (m) { return m.to === t; }).map(function (m) { return m.asset.p; }), n = P.length, you = t === DP.state.team;
      if (!n) return;
      var A = P.map(function (p) { return E.auctionPrice(p, 1); });
      note.li.push('<li>' + ui.icon('home') + ' <span title="' + esc('The team that has him at the trade deadline (' + E.deadlineText() + ') and keeps him until he becomes a free agent pays that much less than its winning bid') + '"><b>' + (n > 1 ? 'Their hometown discounts go along' : 'His hometown discount goes along') + '</b>: ' + (n > 1 ? 'the contracts of ' + and(P.map(function (p) { return esc(p.n); })) + ' end' : esc(P[0].n) + '\'s contract ends') + ' this season, and ' + (you ? 'you' : esc(U.teamName(t))) + ' would pay ' + Math.round(htd * 100) + '% less than ' + (you ? 'your' : 'its') + ' winning bid' + (n > 1 ? 's' : '') + ' at the ' + DP.yr(1) + ' auction' + (A.every(Boolean) ? ' (about ' + and(A.map(function (x) { return U.m(x.mid * htd); })) + ' a year)' : '') + '.</span></li>');
    });
    // good for both on paper, but it takes somebody who is probably not for sale at that price: as the Trade Finder says it (it called the same deal
    // "probably not a thing", and this page "the kind of deal that gets accepted")
    var held = teams.length === 2 && win && DP.core ? heldBack(teams, moves, L, rows) : [];
    if (held.length) note.li.unshift('<li>' + ui.icon('alert') + ' <span><b class="warn">Good for both on paper, but ' + (held.some(function (p) { return p.gm === DP.state.team; }) ? 'probably not a thing' : 'hard to get') + '</b>: ' + held.map(function (p) { return esc(p.n) + ' is ' + DP.holdSay(p).replace(/^(you|they) sent/, 'on ' + (p.gm === DP.state.team ? 'your' : 'their') + ' team since $1 sent'); }).join('; ') + '.</span></li>');
    else if (teams.length === 2 && win) note.li.unshift('<li>' + ui.icon('check') + ' <span>' + (fairMkt ? '<b class="good">Fair, and good for both</b>: the kind of deal that gets accepted.' : '<b class="good">Good for both</b>, even though the trade value isn\'t even: the team getting less on paper may still say yes.') + '</span></li>');
    h += '</div>';
    return h;
  }
  // Which more pieces a deal still has room for, by the cap: fits(list of {p} from one team, to the other). A team that is over it with the deal as it
  // stands (today, or once its injured are back) may stay so, not get worse. The first tester was offered a $9M player for a team with $2M left
  function capRoom(moves) {
    var E = DP.E, y = E.nextOnly() && E.YEARS[1] ? 1 : 0, of = function (list, t) { return list.filter(function (m) { return m.asset.kind === 'player'; }).map(function (m) { return { id: m.asset.p.id, to: m.to }; }); };
    var capIn = function (t) { return E.sum(moves.map(function (m) { return m.asset.kind !== 'cap' || y ? 0 : m.to === t ? m.asset.amt : m.from === t ? -m.asset.amt : 0; })); };
    var at = function (t, r) { if (!y) return E.capWithIR(t, r, capIn(t)); var s = E.teamCap(t, r)[y].space; return { space: s, low: s }; }, was = {}, ros = E.applyMoves(of(moves));
    return function (ps, from, to) {
      if (!ps.length) return true;
      var out = {}; ps.forEach(function (p) { out[p.id] = 1; });
      return [[to, ros[to].concat(ps)], [from, ros[from].filter(function (p) { return !out[p.id]; })]].every(function (x) {
        var b = was[x[0]] = was[x[0]] || at(x[0], ros[x[0]]), c = at(x[0], x[1]); return c.space >= Math.min(0, b.space) - 0.0005 && c.low >= Math.min(0, b.low) - 0.0005;
      });
    };
  }
  // Why the page wouldn't put a piece (a player or a pick) on top of a deal for a team, by the Trade Finder's rules (pages-dealkit.js), '' when nothing is wrong
  // with it: 'core' = probably not for sale (three in ten pieces of "Balance it" were, and nearly half of the counteroffers': "TommyG1095 adds Jacob Fowler"),
  // 'soon' = 28 or older, or gone after this season, for a team that isn't contending, 'first' = a first-round pick for the first-round pick it sends itself
  function notAdd(a, to, moves) {
    var r1 = function (m) { return m.asset.kind === 'pick' && +m.asset.pk.round === 1; };
    if (!a.orig) return DP.core && DP.core(a) ? 'core' : DP.tooSoon && DP.tooSoon(a, to) ? 'soon' : '';
    return +a.round === 1 && moves.some(function (m) { return r1(m) && m.from === to; }) && !moves.some(function (m) { return r1(m) && m.to === to; }) && moves.every(function (m) { return m.asset.kind !== 'player' || m.asset.p.ct === 'MNR'; }) ? 'first' : '';
  }
  // the reason in words, for the one piece that would do when no other does
  function notAddSay(a, no, to) {
    return no === 'core' ? DP.holdSay(a) : no === 'first' ? 'a first-round pick each way' : (a.age && U.ageNow(a) >= 28 ? Math.floor(U.ageNow(a)) : 'gone after this season') + ', and ' + (to === DP.state.team ? 'you aren\'t' : esc(U.teamName(to)) + ' isn\'t') + ' contending';
  }
  // the ones that would have been named but for that. L: [{a, no}]
  function notAdded(L, to, also) {
    var of = function (no) { var l = L.filter(function (x) { return x.no === no; }).map(function (x) { return esc(x.a.n); }); return !l.length ? '' : l.length > 3 ? l.length + ' players' : l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0]; }, c = of('core'), s = of('soon');
    return !c && !s ? '' : ' <span class="faint">' + (also ? 'Also left out: ' : 'Left out: ') + [c && c + ' (probably not for sale)', s && s + ' (28 or older, or gone after this season, and ' + (to === DP.state.team ? 'you aren\'t' : esc(U.teamName(to)) + ' isn\'t') + ' contending)'].filter(Boolean).join('; ') + '.</span>';
  }
  // after "only X would do, and that is probably not a thing": the others of the same kind (it said "only" with four more left out unnamed)
  function noMore(L) { var l = L.slice(1).map(function (x) { return esc(x.a.orig ? DP.E.pickLabel(x.a) + ' pick' : x.a.n); }); return !l.length ? '' : ' The same goes for ' + (l.length > 3 ? l.length + ' others' : l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0]) + '.'; }
  // Counteroffer: when one side loses for its situation, the single extra piece from the other side that turns the deal
  // into a gain for it while costing the giver the least (both sides scored on use value: roster fit x window); two when no single one does.
  function counterFor(teams, UV) {   // who loses and who could add something; null when the deal needs no counteroffer
    var u = function (t) { return (UV[t] || { total: 0 }).total; }, loser = u(teams[0]) < u(teams[1]) ? teams[0] : teams[1], giver = loser === teams[0] ? teams[1] : teams[0];
    return u(loser) >= -0.3 || u(giver) <= 0 ? null : { loser: loser, giver: giver, gap: -u(loser) };
  }
  // its text; with then(html), worked out a few pieces a turn (all of them in the page's first draw held it up on a phone)
  function counterOffer(teams, moves, L, UV, then, alive) {
    var E = DP.E, who = counterFor(teams, UV); if (!who) return '';
    var loser = who.loser, giver = who.giver, gap = who.gap;
    var used = {}, nOff = 0, nCap = 0, nNew = [], fits = capRoom(moves); moves.forEach(function (m) { used[key(m)] = 1; });
    var cands = E.rosters[giver].filter(function (p) { return p.r || p.ct === 'MNR'; }).map(function (p) { return { a: { kind: 'player', p: p }, k: 'p:' + p.id, v: E.dvWith(p, L), lab: p.n }; })
      .concat(E.picksOf(giver).map(function (pk) { return { a: { kind: 'pick', pk: pk }, k: 'k:' + E.pickKey(pk), v: E.pickValue(pk, L), lab: E.pickLabel(pk) + ' pick' }; }))
      .filter(function (c) { if (used[c.k] || c.v <= 0.2 || c.v > gap * 3 + 2) return false; if (newly(c.a.p || c.a.pk, loser, nNew)) return false; if (c.a.p && DP.notes && DP.notes.off(c.a.p)) { nOff++; return false; } if (!c.a.p || fits([c.a.p], giver, loser)) return true; nCap++; return false; })   // (your own tags: a player you called Untouchable was the first one it offered)
      .sort(function (x, y) { return x.v - y.v; }); // each check re-optimizes both lineups (~1-2 ms; a team has under 50
      // pieces worth trying). Only the 36 cheapest used to be tried, which missed real counteroffers and printed a false
      // "none" (eleventh data audit: Sergachev for M.M in a Gauthier deal)
    var use = function (l) { var U2 = E.tradeUse(moves.concat(l.map(function (c) { return { asset: c.a, from: giver, to: loser }; })), L); return { l: (U2[loser] || {}).total || 0, g: (U2[giver] || {}).total || 0 }; };
    var all = [], duo = [], one = function (c) { all.push(Object.assign({ c: [c], a: c.a.p || c.a.pk, no: notAdd(c.a.p || c.a.pk, loser, moves) }, use([c]))); };
    // the pieces that turn the deal. Not one that costs the giver more than the deal costs the loser now ("(+4.9 / -11.0)"), and beside one that is about even
    // for the giver at least none that isn't ("Yegor Surin (+1.5 / +0.6), or Anton Frondell (+6.4 / -7.5)")
    var best = function (l) { l = l.filter(function (x) { return x.l >= 0.3 && x.g >= -gap; }).sort(function (a, b) { return b.g - a.g; }); return l.length && l[0].g > -0.5 ? l.filter(function (x) { return x.g > -0.5; }) : l; };
    var free = function (x) { return !x.no; };
    // no single one does it: two together, out of the ones that may be named and help the loser. What two do together is about what each does alone, so only
    // the 40 that promise most to the giver are worked out in full
    var pairs = function () {
      if (best(all.filter(free)).length) return [];
      var g0 = (UV[giver] || { total: 0 }).total, l = all.filter(function (x) { return free(x) && x.l < 0.3 && x.l + gap > 0.15 && x.g >= -gap; }), P = [];
      l.forEach(function (x, i) { for (var j = i + 1; j < l.length; j++) { var y = l[j], g = x.g + y.g - g0; if (x.l + y.l + gap >= 0.3 && g >= -gap) P.push({ x: x.l < y.l ? y : x, y: x.l < y.l ? x : y, g: g }); } });
      return P.sort(function (a, b) { return b.g - a.g; }).filter(function (q) { return fits([q.x.a, q.y.a].filter(function (z) { return !z.orig; }), giver, loser); }).slice(0, 40);
    };
    // (each of the two has to count: not a player who nearly does it alone, and somebody for show)
    var two = function (q) { var u = use([q.x.c[0], q.y.c[0]]); if (u.l - q.x.l >= Math.max(0.15, (gap + 0.3) / 10)) duo.push(Object.assign({ c: [q.x.c[0], q.y.c[0]] }, u)); };
    var say = function () {
    var does = all.filter(function (x) { return x.l >= 0.3; }), ok = best(all.filter(free)).slice(0, 3), held = does.filter(function (x) { return x.no && x.g >= -gap; }).sort(function (a, b) { return b.g - a.g; }), seen = {};
    var twos = best(duo).filter(function (x) { return !x.c.some(function (c) { return seen[c.k]; }) && x.c.every(function (c) { return (seen[c.k] = 1); }); }).slice(0, 2);   // (two pairs without a piece in common)
    // (named as left out: who would have stood among the three)
    var out = held.filter(function (x) { return ok.length && (ok.length < 3 || x.g > ok[ok.length - 1].g) && (ok[0].g <= -0.5 || x.g > -0.5); });
    var cur = U.parseHash().q, base = cur.a && !cur.p ? cur.a : encode(moves), off = (nOff && giver === DP.state.team ? ' ' + DP.notes.leftOut(nOff, 'untouchable') : '') + (nNew.length ? ' ' + DP.leftNew(nNew) : '') + notAdded(out, loser, nNew.length) + capOut(nCap);
    var you = DP.state.team, L1 = loser === you ? 'you' : esc(U.teamName(loser)), G1 = giver === you ? 'you' : esc(U.teamName(giver)), adds = G1 + (giver === you ? ' add ' : ' adds ');
    var one1 = function (x) { return '<a href="' + U.hash('trade', null, Object.assign({}, cur, { a: base + x.c.map(function (c) { return '|' + c.k + '>' + loser; }).join(''), p: '' })) + '">' + x.c.map(function (c) { return esc(c.lab); }).join(' + ') + '</a> <span class="faint nw">(' + U.sgn(x.l, 1) + ' / ' + U.sgn(x.g, 1) + ')</span>'; };
    var note = ' In brackets: what the whole deal is then worth to ' + L1 + ' / ' + G1 + '.', loss = function (l) { return l[0].g <= -0.05 ? ' <b>But ' + (l.length > 1 ? 'each of them' : 'that') + ' makes it a loss for ' + G1 + '</b>' : ''; };
    if (!ok.length && held.length) return '<p class="small"><b>Counteroffer:</b> only ' + one1(held[0]) + ' would make this a gain for ' + L1 + ', and that is probably not a thing: ' + notAddSay(held[0].a, held[0].no, loser) + '.' + noMore(held) +
      (twos.length ? ' Two pieces together do it too: ' + adds + twos.map(one1).join(', or ') + '.' : '') + note + (twos.length && loss(twos) ? loss(twos) + '.' : '') + off + '</p>';
    if (twos.length) return '<p class="small"><b>Counteroffer ' + L1 + ' could say yes to:</b> no single extra piece from ' + G1 + ' does it' + (does.length ? ' without costing ' + G1 + ' more than the deal costs ' + L1 + ' now' : '') + ', but two together do. ' + adds.charAt(0).toUpperCase() + adds.slice(1) + twos.map(one1).join(', or ') + '.' + note + (loss(twos) ? loss(twos) + '.' : '') + off + '</p>';
    if (!ok.length) return '<p class="small"><b>Counteroffer:</b> no single extra piece from ' + G1 + ' makes this a gain for ' + L1 + (does.length ? ' without costing ' + G1 + ' more than the deal costs ' + L1 + ' now' : '') + ', nor do two together. It needs a bigger reshuffle.' + off + '</p>';
    return '<p class="small"><b>Counteroffer ' + L1 + ' could say yes to:</b> ' + adds + ok.map(one1).join(', or ') + '.' + note +
      // ok[0] costs the giver least: when even that one turns the deal into a loss, the line must not read as advice
      (loss(ok) ? loss(ok) + ': ' + (out.some(function (x) { return x.g > -0.05 && x.no !== 'first'; }) ? 'only somebody left out here would leave both teams better off.' : 'no single extra piece leaves both teams better off.') : '') + off + '</p>';
    };
    if (!then) { cands.forEach(one); pairs().forEach(two); return say(); }
    U.inTurns(cands, one, function () { if (!alive || alive()) U.inTurns(pairs(), two, function () { then(say()); }, alive); }, alive);
  }

  // a piece the page adds by itself: nobody who came by trade days ago (kept in L, for the line that says so), and nothing back to the team it came from (notes.js)
  function newly(a, to, L) { if (!DP.justGot) return false; if (a.gm && DP.justGot(a)) { L.push(a); return true; } return DP.sentBack(a, to); }

  DP._counterOffer = counterOffer;   // for tools/test/check_season.js

  // net cap space each team takes in (+) or sends (-) this season in a set of moves
  function capNet(moves) {
    var out = {};
    moves.forEach(function (m) { if (m.asset.kind === 'cap') { out[m.to] = (out[m.to] || 0) + m.asset.amt; out[m.from] = (out[m.from] || 0) - m.asset.amt; } });
    return out;
  }
  var WORTH = '<span class="sr-only">value </span>';   // the number at the end of a row, for a screen reader
  function named(a) { return a.kind === 'player' ? a.p.n : a.kind === 'pick' ? DP.E.pickLabel(a.pk) + ' pick' : 'Cap space'; }
  function assetHtml(a, L) {
    var E = DP.E, v = E.assetValue(a, L);
    if (a.kind === 'player') {
      var p = a.p;
      return ui.pos(p) + '<span>' + ui.plink(p) + ui.injBadge(p) + ' <span class="faint small">' + esc(p.t) + ' · ' + Math.floor(U.ageNow(p) || 0) + 'y</span><br><span class="small muted">' + ui.pill(p.ct) + ' ' + U.sal(p.sal26) + ' · WAR ' + (p.WAR < 0 ? ui.warCell(p.WAR, p) : U.fmt(p.WAR, 1)) + ' <span data-vt="' + esc(p.id) + '"></span></span></span><span class="u-right num">' + WORTH + '<b>' + U.fmt(v, 1) + '</b></span>';
    }
    if (a.kind === 'pick') return '<span class="pos">PK</span><span>' + esc(E.pickLabel(a.pk)) + '<br><span class="small muted">~#' + E.pickOverall(a.pk) + ' overall</span></span><span class="u-right num">' + WORTH + '<b>' + U.fmt(v, 1) + '</b></span>';
    return '<span class="pos">$</span><span>Cap space <span class="nw">$<input type="number" class="capamt" data-cap="' + esc(a.from || '') + '" value="' + a.amt + '" min="0.1" max="60" step="0.1" inputmode="decimal" aria-label="Cap space sent, $ millions">M</span><br><span class="small muted">' + DP.sy(0) + ' cap room · no salary moves</span></span><span class="u-right num">' + WORTH + '<b>' + U.fmt(v, 1) + '</b></span>';
  }

  // encode / decode trade assets in the URL: p:ID>TO | k:YEAR-RD-ORIG>TO | c:AMOUNT($M):FROM>TO (cap space)
  // a player or pick that no longer has an owner (dropped since the link was made) is left out; lost gets his name
  // lost: names of players on no team any more; done: assets already on the team this link sends them to
  // used: picks of a draft that is over
  function decode(str, lost, done, used) {
    var E = DP.E, out = (str || '').split('|').filter(Boolean).map(function (s) {
      var m = s.split('>'), to = m[1], id = m[0]; if (to in {}) return null;   // (a name every object has, like "constructor", isn't a team: it stopped the page)
      if (id.indexOf('p:') === 0) { var p = E.byId[id.slice(2)]; return p ? { asset: { kind: 'player', p: p }, from: p.gm, to: to } : null; }
      if (id.indexOf('k:') === 0) { var pk = E.pickByKey(id.slice(2)), no = used && (!pk || pk.year <= E.Y0) && /^(\d{4})-(\d)-/.exec(id.slice(2)); if (no) { used.push(no[1] + ' R' + no[2]); return null; } return pk ? { asset: { kind: 'pick', pk: pk }, from: pk.owner, to: to } : null; }
      if (id.indexOf('c:') === 0) {
        var c = id.slice(2).split(':'), amt = Math.round(+c[0] * 100) / 100, from = c.slice(1).join(':');
        return amt > 0 && !(from in {}) && E.rosters[from] && E.rosters[to] && from !== to ? { asset: { kind: 'cap', amt: Math.min(amt, 60), cur: true, from: from }, from: from, to: to } : null;
      }
      return null;
    }).filter(function (m) {
      if (!m) return false;
      if (E.rosters[m.from] && E.rosters[m.to]) { if (done && m.from === m.to) done.push(m.asset.p ? m.asset.p.n : E.pickLabel(m.asset.pk)); return m.from !== m.to; }
      if (lost && !E.rosters[m.from] && m.asset.p) lost.push(m.asset.p.n); return false;
    });
    // every player and pick in it has changed teams: the cap space went with them (it has no owner to tell that by, and
    // stayed behind as "You give $3.0M of cap space" under a deal that was done)
    return done && done.length && !(lost && lost.length) && out.every(function (m) { return m.asset.kind === 'cap'; }) ? [] : out;
  }
  function encode(moves) {
    return moves.map(function (m) { return key(m, true) + '>' + m.to; }).join('|');
  }

  DP.tradeCode = { decode: decode, encode: encode, key: key };   // for the deals somebody keeps (deals.js)

  // ------------------------------------------------------------ Trade Machine
  var own = 0, tell = '';   // when the page last changed its own deal (a piece added, or one of the pieces its answer offers), and what to say of it
  function myMove(say) { own = Date.now() + (DP.simDue() ? DP.partWait : 0); tell = say || ''; }   // (newer rosters just came: the page is drawn once the season odds are there, seconds later on a slow phone, and went to its top)
  DP.pages.trade = {
    title: 'Trade Machine',
    render: function (el, hsh) {
      var E = DP.E, q = hsh.q, me = DP.state.team;
      var teams = (q.t || '').split(',').filter(function (t) { return E.teams.indexOf(t) >= 0; });
      // "Trade for" one of your own (an old link, or he has joined you since): what the button on him does now, Trade away
      if (q.p && me && E.byId[q.p] && E.byId[q.p].gm === me) {
        var away = U.hash('finder', null, { mode: 'give', p: q.p });
        try { history.replaceState(history.state, '', away); setTimeout(DP.render, 0); } catch (e) { location.hash = away; } return;
      }
      var lost = [], done = [], used = [], moves = decode(q.a, lost, done, used), asked = teams.slice();
      if (q.p && E.byId[q.p] && E.byId[q.p].gm) { // "trade for this player"
        var tp = E.byId[q.p], mine = me || null;
        teams = U.uniq([mine || E.teams.find(function (t) { return t !== tp.gm; }), tp.gm]);
        moves = [{ asset: { kind: 'player', p: tp }, from: tp.gm, to: teams[0] }];
      }
      if (!teams.length) teams = me ? [me] : [];
      moves.forEach(function (m) { if (teams.indexOf(m.from) < 0) teams.push(m.from); if (teams.indexOf(m.to) < 0) teams.push(m.to); });
      // nobody named to trade with: the team you built the last deal with here (Clear forgets it), else the first one
      if (teams.length === 1 && teams[0] === me) { var last = U.store.get('tradeWith', ''); if (last !== me && E.rosters[last]) teams.push(last); }
      while (teams.length < 2) teams.push(E.teams.find(function (t) { return teams.indexOf(t) < 0; }));
      // four at most, unless a link's deal has more in it: a fifth team counted in every sum here and had no column of its own
      if (teams.length > 4) { var inIt = teams.filter(function (t) { return moves.some(function (m) { return m.from === t || m.to === t; }); }); teams = inIt.concat(teams.filter(function (t) { return inIt.indexOf(t) < 0; })).slice(0, Math.max(4, inIt.length)); }
      var LS = DP.lenses(q, true), lensKey = q.lens || 'model', L = LS[lensKey] || LS.model;
      var state = function (o) { return Object.assign({ t: teams.join(','), a: encode(moves), lens: lensKey }, lensKey === 'custom' ? { lam: L.lam, disc: L.disc, pick: L.pick, now: L.now || +q.now || 1 } : {}, o || {}); };   // (once trades are closed L.now is 0: the link keeps the weight that was chosen)
      // say: what was just done, for a screen reader; the page is drawn again, and what the deal comes to is said with it
      var go = function (o, say) { myMove(say); if (!moves.length && DP.deals) DP.deals.forget(); if (teams.length === 2 && teams[0] === me) U.store.set('tradeWith', teams[1]); DP.go('trade', null, state(o)); };
      // "Trade for" a player: the address spells the deal out from here on. Shared as it was (#/trade?p=…) it opened as another deal: the
      // reader's own team trading for him
      if (q.p && moves.length) { try { U.setQuery(state({ p: '' })); } catch (e) { /* the page still works */ } }
      // another deal opened from somewhere else while this page was scrolled ("Trade for" in a player's quick view, the search box, a deal
      // you keep): from the top, where the deal is. app.js only does that for another page
      if (!ui._again && Date.now() - own > 3000) window.scrollTo(0, 0);
      var told = Date.now() - own < 3000 ? tell : ''; own = 0; tell = '';

      var h = '<div class="page-head"><h1>' + ui.icon('trade') + 'Trade Machine</h1><p class="sub">Any 2–4 teams: players, draft picks and cap space. See what a deal does for each, then share the link.</p></div>'; h += DP.deadlineNote();
      if (lost.length) h += '<div class="callout">' + lost.map(function (n) { return '<b>' + esc(n) + '</b>'; }).join(', ') + (lost.length > 1 ? ' aren\'t' : ' isn\'t') + ' on a team any more, so this trade is shown without ' + (lost.length > 1 ? 'them' : 'that player') + '.</div>';
      // an old link from the chat: the deal went through (it opened as an empty page), or a player has moved on since (his new team joined the deal without a word)
      var many = function (x) { return x.map(function (n) { return '<b>' + esc(n) + '</b>'; }).join(', ').replace(/, ([^,]*)$/, ' and $1'); };
      if (done.length) h += '<div class="callout">' + (moves.some(function (m) { return m.asset.kind !== 'cap'; }) ? 'Part of this deal has' : 'This deal has') + ' gone through: ' + many(done) + (done.length > 1 ? ' are' : ' is') + ' already on the team it sends them to. <a href="#/history">Past trades →</a></div>';
      if (used.length) h += '<div class="callout">' + many(used) + (used.length > 1 ? ' have' : ' has') + ' been used, so this trade is shown without ' + (used.length > 1 ? 'them' : 'that pick') + '.</div>';
      if (asked.length > 1) moves.filter(function (m) { return m.asset.p && asked.indexOf(m.from) < 0; }).forEach(function (m) { h += '<div class="callout warn"><b>' + esc(m.asset.p.n) + '</b> is on ' + esc(U.teamName(m.from)) + ' now, so this isn\'t the deal the link was made for any more.</div>'; });
      h += '<div class="controls">' + teams.map(function (t, i) { return '<label>Team ' + (i + 1) + ' <select data-team="' + i + '">' + U.teamOptions(t) + '</select></label>'; }).join('') +
        (teams.length < 4 ? '<button class="btn sm" id="tr-addteam">＋ Add team</button>' : '') + (teams.length > 2 ? '<button class="btn sm ghost" id="tr-rmteam">− Remove last team</button>' : '') +
        '<button class="btn sm ghost" id="tr-clear">Clear</button>';
      var lensS = '<label class="tr-px" title="' + esc(lensText(L)) + '">Prices from <select id="tr-lens">' + ['model', 'league', 'custom'].map(function (k) { return '<option value="' + k + '"' + (k === lensKey ? ' selected' : '') + '>' + esc(LS[k].name) + '</option>'; }).join('') + '</select></label>', lensH = '';
      if (lensKey === 'custom') {
        lensH = '<div class="controls">' + slider('lam', 'Cap cost counted', L.lam, 0, 1, 0.05, function (v) { return Math.round(v * 100) + '%'; }) + slider('disc', 'Patience (yearly keep)', L.disc, 0.6, 0.99, 0.01, function (v) { return Math.round(v * 100) + '%'; }) +
          slider('pick', 'Pick weight', L.pick, 0.25, 10, 0.25, function (v) { return '×' + v; }) + (E.nextOnly() ? '' : slider('now', 'Win-now weight', L.now, 0.25, 3, 0.25, function (v) { return '×' + v; })) + '</div>';
      }
      h += (C.phone() ? '' : lensS) + '</div>' + (C.phone() ? '' : lensH);
      h += '<h2 class="sr-only">Who sends what</h2><div class="grid" style="grid-template-columns:repeat(' + (teams.length > 4 ? 3 : teams.length) + ',minmax(0,1fr))" id="tr-cols">';
      teams.forEach(function (t) {
        var out = moves.filter(function (m) { return m.from === t; });
        var roster = E.rosters[t].slice().sort(U.by(function (p) { return E.dvWith(p, L); }, true));
        var picks = E.picksOf(t);
        h += '<div class="tradecol"><h3>' + U.teamBadge(t) + ' ' + esc(U.teamName(t)) + ' <span class="faint small">sends</span></h3>';
        h += out.map(function (m) {
          var dest = teams.length > 2 ? '<select class="small" data-dest="' + esc(key(m)) + '" aria-label="Where ' + esc(named(m.asset)) + ' goes">' + teams.filter(function (x) { return x !== t; }).map(function (x) { return '<option value="' + esc(x) + '"' + (x === m.to ? ' selected' : '') + '>→ ' + esc(U.teamName(x)) + '</option>'; }).join('') + '</select>' : '';
          return '<div class="pl' + (dest ? ' to' : '') + '">' + assetHtml(m.asset, L) + dest + '<button class="btn sm ghost" data-rm="' + esc(key(m)) + '" aria-label="Remove ' + esc(named(m.asset)) + '">✕</button></div>';
        }).join('') || '<p class="small muted">Nothing yet.</p>';
        h += '<select data-add="' + esc(t) + '" style="width:100%;margin-top:8px" aria-label="Add a player' + (E.nextOnly() ? ' or pick' : ', pick or cap space') + ' from ' + esc(U.teamName(t)) + '"><option value="">＋ Add player' + (E.nextOnly() ? ' or pick' : ', pick, cap') + '…</option><optgroup label="Players (by value)">' +
          roster.map(function (p) { return '<option value="p:' + esc(p.id) + '">' + esc(p.n + ' · ' + p.slot + ' · ' + p.ct + ' ' + U.sal(p.sal26) + ' · value ' + U.fmt(E.dvWith(p, L), 1)) + '</option>'; }).join('') +
          '</optgroup><optgroup label="Draft picks">' + picks.map(function (pk) { return '<option value="k:' + esc(E.pickKey(pk)) + '">' + esc(E.pickLabel(pk) + ' · ~#' + E.pickOverall(pk) + ' · value ' + U.fmt(E.pickValue(pk, L), 1)) + '</option>'; }).join('') + '</optgroup>' +
          (E.nextOnly() || out.some(function (m) { return m.asset.kind === 'cap'; }) ? '' : '<optgroup label="Cap space (' + DP.sy(0) + ')"><option value="c:1:' + esc(t) + '">Cap space: starts at $1.0M, then set the amount (' + U.m(Math.max(0, E.teamCap(t)[0].space)) + ' free now)</option></optgroup>') + '</select></div>';
      });
      // on a phone the lens comes after the answer: with it on top, somebody opening a deal from the chat saw no result on the first screen
      h += '</div><div id="tr-res" class="u-mt"></div>' + (C.phone() ? '<div class="u-mt controls">' + lensS + '</div>' + lensH : '');
      h += '<div id="tr-deals"></div><div class="u-mt card fold-w" data-fold="What its own trades have paid"><h2>How this league values things</h2><div id="tr-league"></div><p class="small"><a href="#/history">Every past trade at both prices →</a></p></div>';
      el.innerHTML = h;
      if (DP.fillValueTrends) DP.fillValueTrends(el);

      U.qsa('[data-team]', el).forEach(function (s) {
        s.addEventListener('change', function () {
          var i = +s.dataset.team, old = teams[i], nt = s.value;
          if (teams.indexOf(nt) >= 0 && teams.indexOf(nt) !== i) { U.toast('That team is already in the trade.'); s.value = old; return; }
          teams[i] = nt; moves = moves.filter(function (m) { return m.from !== old && m.to !== old; }); go(null, moves.length ? 'Now with ' + U.teamName(nt) : '');
        });
      });
      var addT = U.qs('#tr-addteam', el); if (addT) addT.addEventListener('click', function () { teams.push(E.teams.find(function (x) { return teams.indexOf(x) < 0; })); go(); });
      var rmT = U.qs('#tr-rmteam', el); if (rmT) rmT.addEventListener('click', function () { var t = teams.pop(); moves = moves.filter(function (m) { return m.from !== t && m.to !== t; }); go(); });
      U.qs('#tr-clear', el).addEventListener('click', function () { moves = []; go(null, 'Cleared'); U.store.set('tradeWith', ''); });
      U.qs('#tr-lens', el).addEventListener('change', function (e) { lensKey = e.target.value; L = LS[lensKey]; go(); });
      U.qsa('input[data-lens]', el).forEach(function (inp) {
        inp.addEventListener('input', function () { U.qs('#lv-' + inp.dataset.lens, el).textContent = inp.dataset.fmt === 'pct' ? Math.round(inp.value * 100) + '%' : '×' + inp.value; });
        inp.addEventListener('change', function () { L = Object.assign({}, L); L[inp.dataset.lens] = +inp.value; go(); });
      });
      U.qsa('[data-add]', el).forEach(function (s) {
        s.addEventListener('change', function () {
          var from = s.dataset.add, v = s.value; if (!v) return;
          var to = teams.find(function (x) { return x !== from; });
          var m = decode(v + '>' + to)[0];
          if (m && !moves.some(function (x) { return key(x) === key(m); })) moves.push(m);
          go(null, m ? (m.asset.kind === 'cap' ? U.m(m.asset.amt, 1) + ' of cap space' : named(m.asset)) + ' added' : '');
        });
      });
      el.addEventListener('click', function (e) { var r = e.target.closest('[data-rm]'); if (e.target.closest('#tr-res a[href^="#/trade"]')) myMove('The deal is changed'); if (r) { var gone = moves.filter(function (m) { return key(m) === r.dataset.rm; })[0]; moves = moves.filter(function (m) { return m !== gone; }); go(null, gone ? named(gone.asset) + ' taken out' : ''); } });
      U.qsa('[data-dest]', el).forEach(function (s) { s.addEventListener('change', function () { moves.forEach(function (m) { if (key(m) === s.dataset.dest) m.to = s.value; }); go(); }); });
      U.qsa('input[data-cap]', el).forEach(function (inp) {
        inp.addEventListener('change', function () {
          var v = Math.round(+inp.value * 100) / 100;
          if (!(v > 0)) { moves = moves.filter(function (m) { return !(m.asset.kind === 'cap' && m.from === inp.dataset.cap); }); go(null, 'Cap space taken out'); return; }
          moves.forEach(function (m) { if (m.asset.kind === 'cap' && m.from === inp.dataset.cap) m.asset.amt = Math.min(v, 60); });
          go(null, 'Cap space ' + U.m(Math.min(v, 60), 1));
        });
      });

      var sum = results(U.qs('#tr-res', el), teams, moves, L, LS); if (told) U.say(told + (sum ? '. ' + sum : ''));
      DP.deals.fill(U.qs('#tr-deals', el), moves.length);
      leaguePanel(U.qs('#tr-league', el));
    }
  };
  // one cap entry per sending team; full = with the amount, as written in the link
  function key(m, full) { return m.asset.kind === 'player' ? 'p:' + m.asset.p.id : m.asset.kind === 'cap' ? 'c:' + (full ? m.asset.amt + ':' : '') + m.from : 'k:' + DP.E.pickKey(m.asset.pk); }
  function slider(k, label, v, min, max, step, fmt) {
    var isPct = k === 'lam' || k === 'disc';
    return '<label>' + esc(label) + ' <input type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v + '" data-lens="' + k + '" data-fmt="' + (isPct ? 'pct' : 'x') + '" aria-label="' + esc(label) + '"><b id="lv-' + k + '">' + fmt(v) + '</b></label>';
  }

  function results(box, teams, moves, L, LS) {
    var E = DP.E;
    if (!moves.length) { box.innerHTML = (DP.deals && DP.deals.again()) || '<div class="callout">Add players, picks or cap space from each team above. Tip: open any player and click <b>Trade</b>, or use the <a href="#/finder">Trade Finder</a> for ideas.</div>'; return ''; }
    var val = E.tradeValue(moves.map(function (m) { return { asset: m.asset, from: m.from, to: m.to }; }), L);
    var valM = E.tradeValue(moves, LS.model), valL = E.tradeValue(moves, LS.league);
    var rosters = E.applyMoves(moves.filter(function (m) { return m.asset.kind === 'player'; }).map(function (m) { return { id: m.asset.p.id, to: m.to }; }));
    var weeksA = E.weeksFor(rosters, teams), stA = E.expectedStandings(weeksA);
    var h = '\u0001SHORT\u0001', USE = {}, NOTE = { li: [] };
    // one player of another team and nothing for him yet (his "Trade" button): the offers that suit both teams are a tap away
    if (moves.length === 1 && moves[0].asset.p && moves[0].to === DP.state.team) h = '<div class="callout tr-one">Nothing goes back for ' + esc(moves[0].asset.p.n) + ' yet. <a class="btn sm" href="' + U.hash('finder', null, { mode: 'get', p: moves[0].asset.p.id }) + '">See offers that suit both teams</a></div>' + h;
    // fairness
    if (teams.length === 2) {
      var a = teams[0], b = teams[1], ia = (val[a] || {}).in || 0, ib = (val[b] || {}).in || 0, bal = lean(ia, ib);
      var verdict = Math.abs(bal) < 0.1 ? 'Fair' : Math.abs(bal) < 0.3 ? 'Leans ' + U.teamName(bal > 0 ? a : b) : 'Lopsided toward ' + U.teamName(bal > 0 ? a : b);
      h += '<div class="card"><h2>Trade value <span class="badge ' + (Math.abs(bal) < 0.1 ? 'good' : Math.abs(bal) < 0.3 ? 'warn' : 'bad') + '">' + esc(verdict) + '</span></h2><div class="hint">The needle leans to the team that gets more, priced by ' + esc((L.name || 'custom').replace(/^(What|The)/, function (x) { return x.toLowerCase(); }).replace(/^Custom$/, 'your own settings')) + '.</div>' +
        '<div class="fair-t small"><span>' + esc(U.teamName(a)) + '</span><span>' + esc(U.teamName(b)) + '</span></div><div class="fair" role="meter" aria-valuemin="-1" aria-valuemax="1" aria-valuenow="' + (-bal).toFixed(2) + '" aria-valuetext="' + esc(verdict) + '" aria-label="Trade balance"><div class="needle" style="left:' + (50 - U.clamp(bal, -1, 1) * 50).toFixed(1) + '%"></div></div>' +
        '<p class="u-mts small muted">By the site\'s model: ' + balTxt(valM, a, b) + '. By what our own trades paid: ' + balTxt(valL, a, b) + '.</p>' + balancer(teams, moves, L, ia, ib) + '\u0001CO\u0001</div></div>';   // (the .grid opened by the card before it, "In short")
    }
    h += contextCard(teams, moves, L, teams.length === 2 ? (function () { var ia = (val[teams[0]] || {}).in || 0, ib = (val[teams[1]] || {}).in || 0; return lean(ia, ib); })() : null, USE, NOTE);
    // the counteroffer stands with "Balance it": two answers to the same question (filled in after the page is drawn)
    h = h.replace('\u0001CO\u0001', teams.length === 2 && counterFor(teams, USE) ? '<div id="tr-co"><p class="small muted">Searching for a counteroffer…</p></div>' : '');
    // per-team impact table (this season's columns only while the deal could still help it)
    var late = E.nextOnly(), y0 = late && E.YEARS[1] ? 1 : 0;   // y0: the season the deal's cap is counted in (a deal made after the deadline is next season's)
    h += '<div class="u-mt card" data-fold="' + (late ? 'Value in and out, payroll and roster size' : 'Categories, value in and out, payroll') + '"><h2>Impact by team</h2><div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th>' + (late ? '' : '<th class="num">Δ exp. cat wins (' + DP.sy(0) + ')</th><th>Biggest category changes</th>') + '<th class="num" title="' + (y0 ? 'Cap room in ' + E.YEARS[1] : 'This season\'s cap room') + ' after the deal: the team\'s cap (league cap plus or minus traded cap space) minus ' + (y0 ? 'the contracts already signed for it' : 'payroll') + '">Cap space ' + (y0 ? E.YEARS[1] : 'after') + '</th><th class="num">Value in</th><th class="num">Value out</th><th class="num">Payroll ' + DP.sy(y0).slice(2) + ' after</th><th class="num">Roster</th></tr></thead><tbody>';
    var capRows = [], capIn = capNet(moves), SUM = [];
    teams.forEach(function (t) {
      var v = val[t] || { in: 0, out: 0, net: 0 };
      var adds = moves.filter(function (m) { return m.to === t && m.asset.kind === 'player'; }).map(function (m) { return m.asset.p; });
      var rems = moves.filter(function (m) { return m.from === t && m.asset.kind === 'player'; }).map(function (m) { return m.asset.p; });
      var g = E.gain(t, adds, rems);
      var rb = E.expStandings.find(function (r) { return r.t === t; }), ra = stA.find(function (r) { return r.t === t; });
      var capB = E.teamCap(t), capA = E.teamCap(t, rosters[t], null, capIn[t] || 0);
      capRows.push({ t: t, b: capB, a: capA });
      var irA = E.capWithIR(t, rosters[t], capIn[t] || 0);
      SUM.push({ t: t, net: v.net, cats: g.total, fin: [rb.rank, ra.rank], space: capA[y0].space, ir: y0 ? { back: [] } : irA, room: irA.low - E.capWithIR(t).low, sp: DP.tradeSpots(t, adds, rems), out: rems });
      var top = g.byCat.map(function (x, c) { return [c, x]; }).filter(function (x) { return Math.abs(x[1]) > 0.15; }).sort(function (x, y) { return Math.abs(y[1]) - Math.abs(x[1]); }), more = top.slice(4); top = top.slice(0, 4);
      // four changes, the biggest: but never four losses without the best gain, nor the other way round (a deal that helps in Hits opened with four losses)
      if (more.length && top.every(function (x) { return x[1] < 0 === top[0][1] < 0; })) { var other = more.filter(function (x) { return x[1] < 0 !== top[0][1] < 0; })[0]; if (other) top[3] = other; }
      h += '<tr><td>' + U.teamChip(t, { b: 1 }) + '</td>' + (late ? '' : '<td class="num">' + ui.delta(g.total, 1) + '</td><td class="small">' + (top.map(function (x) { return ui.delta(x[1], 1) + ' ' + esc(E.CATS[x[0]].l); }).join(' · ') || '<span class="faint">none over 0.15</span>') + '</td>') + '<td class="num ' + (capA[y0].space < -0.0005 ? 'bad' : '') + '"><b>' + U.m(capA[y0].space) + '</b> <span class="faint small">(was ' + U.m(capB[y0].space) + ')</span>' + (y0 ? '' : DP.irBackNote(irA)) + '</td>' +
        '<td class="num">' + U.fmt(v.in, 1) + '</td><td class="num">' + U.fmt(v.out, 1) + '</td><td class="num">' + U.m(capA[y0].total) + ' <span class="faint small">(' + U.sm(capA[y0].total - capB[y0].total) + ')</span></td><td class="num">' + rosters[t].length + '</td></tr>';
    });
    h += '</tbody></table></div><p class="small muted">Value = dynasty value at the prices chosen above' + (late ? ', from ' + DP.sy(1) + ' on: a deal made now can\'t help the ' + DP.sy(0) + ' season any more. ' : '. Δ exp. cat wins = over the weeks still to lock, with each team\'s best lineups. ') + 'Cap space = the team\'s own ' + DP.sy(y0) + ' cap minus ' + (y0 ? 'the contracts already signed for it.' : 'payroll, IR salaries left out; "with IR back" = once the injured players expected back this season count again.') + ' In red: over the cap.</p></div>';
    // the whole of it in one look, on top: a line for each team and the numbers behind it (they stand in three cards below, and on a
    // phone most of them were off the side)
    var line = function (l, f, title) { return '<tr><td' + (title ? ' title="' + esc(title) + '"' : '') + '>' + l + '</td>' + SUM.map(function (x) { return '<td class="num">' + f(x) + '</td>'; }).join('') + '</tr>'; };
    var money = function (v) { return '<span class="' + (v < -0.0005 ? 'bad' : '') + '">' + U.m(v) + '</span>'; }, CT = E.contention();
    // more players than roster spots: how many have to go, and the cheapest way (the Team Hub's list, E.roomMoves)
    var crowd = function (x) {
      if (!x.sp || !x.sp.over) return '';
      var you = x.t === DP.state.team, keep = {}; x.out.forEach(function (p) { keep[p.id] = 1; });
      var mv = DP.roomMoves(x.t, E.lockWeek(), keep).slice(0, x.sp.over);
      return '<li>' + ui.icon('users') + ' <span><b>' + (x.sp.over > 1 ? x.sp.over + ' players have' : 'One player has') + ' to go</b>: ' + (you ? 'you' : esc(U.teamName(x.t))) + ' would have ' + x.sp.n + ' on Active + Bench, and ' + x.sp.lim + ' is the most.' + (mv.length ? ' Cheapest: ' + mv.map(function (m) { return DP.roomMoveText(m, true); }).join(', ') + '.' : '') + '</span></li>';
    };
    h = h.replace('\u0001SHORT\u0001', function () {
      return (teams.length === 2 ? '<div class="grid g2">' : '') + '<div class="card tr-short' + (teams.length > 2 ? ' many' : '') + '"><h2>In short</h2>' + (NOTE.bad || '') + '<ul class="list-plain">' + teams.slice().sort(function (a, b) { return (b === DP.state.team) - (a === DP.state.team); }).map(function (t) { return inShort(t, USE[t], CT[t].k[0] * ((L && L.now) || 1), late, SUM.filter(function (x) { return x.t === t; })[0].room); }).join('') + NOTE.li.join('') + SUM.map(crowd).join('') + '</ul>' +
        '<div class="tbl-wrap"><table class="t"><thead><tr><th></th>' + teams.map(function (t) { return '<th class="num" title="' + esc(U.teamName(t)) + '">' + (DP.C.phone() ? U.teamShort(t) : esc(U.teamName(t))) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        line('Worth to the team', function (x) { return '<b>' + ui.delta(USE[x.t].total, 1) + '</b>'; }, 'What the deal is worth to this team with its roster and window (Team context below)') +
        line('Trade value', function (x) { return ui.delta(x.net, 1); }, 'What it gets minus what it gives, the same for every team (at the prices chosen above)') +
        (late ? '' : line('Category wins this season', function (x) { return ui.delta(x.cats, 1); }, 'Change in expected category wins over the weeks still to lock') +
          (DP.early(0) ? '' : line('Projected finish', function (x) { return x.fin[0] === x.fin[1] ? '<span class="faint">stays</span> <b>' + U.ord(x.fin[1]) + '</b>' : U.ord(x.fin[0]) + ' → <b>' + U.ord(x.fin[1]) + '</b>'; }))) +
        line(y0 ? 'Cap space ' + E.YEARS[1] : 'Cap space after', function (x) { return '<b>' + money(x.space) + '</b>'; }, y0 ? 'After the deal, with the contracts already signed for ' + E.YEARS[1] : '') +
        (SUM.some(function (x) { return x.ir.back.length; }) ? line('… once IR is back', function (x) { return money(x.ir.back.length ? x.ir.low : x.space); }, 'The space left once the IR players the projection has playing again this season are activated') : '') +
        (SUM.some(function (x) { return x.sp && x.sp.n !== x.sp.was; }) ? line('Active + Bench', function (x) { return x.sp ? '<span class="' + (x.sp.over ? 'bad' : '') + '">' + x.sp.n + '</span> <span class="faint small">of ' + x.sp.lim + '</span>' : '–'; }, 'Players on Active + Bench after the deal, with everybody in the slot they have now, and the most a team may have') : '') +
        '</tbody></table></div><div class="tr-acts"><div>' + (late || DP.early(0) ? '' : '<button class="btn sm" id="tr-odds">' + ui.icon('dice') + 'Odds before/after</button>') + DP.deals.button(moves) + '</div><div><button class="btn sm" id="tr-share">' + ui.icon('link') + 'Copy link</button><button class="btn sm" id="tr-text">' + ui.icon('copy') + 'Copy as text</button><button class="btn sm" id="tr-img">' + ui.icon('image') + 'Image</button></div></div><div id="tr-odds-out" class="small"></div></div>';
    });
    // multi-year cap
    h += '<div class="u-mt card" data-fold="Committed salary, season by season"><h2>Multi-year cap impact</h2><div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th>' + E.YEARS.map(function (y) { return '<th class="num">' + y + '</th>'; }).join('') + '</tr></thead><tbody>' +
      capRows.map(function (r) {
        return '<tr><td><b>' + esc(U.teamName(r.t)) + '</b></td>' + r.a.map(function (y, i) { var d = y.total - r.b[i].total; return '<td class="num ' + (y.space < -0.0005 ? 'bad' : '') + '">' + U.m(y.total, 1) + (Math.abs(d) > 0.001 ? '<br><span class="small ' + (d > 0 ? 'bad' : 'good') + '">' + U.sm(d, 1) + '</span>' : '') + (i === 0 && Math.abs(y.adj) > 0.001 ? '<br><span class="small muted" title="This team\'s own ' + DP.sy(0) + ' cap after traded cap space">cap ' + U.m(y.cap, 1) + '</span>' : '') + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div><p class="small muted">Committed salary after the trade (league cap $' + E.capY(0) + 'M, $' + E.capY(1) + 'M next season, $' + E.capY(2) + 'M projected after). Expiring RFA/UFA seasons are not counted.' +
      (capRows.some(function (r) { return Math.abs(r.a[0].adj) > 0.001; }) ? ' Traded cap space moves a team\'s ' + DP.sy(0) + ' cap only (shown under its payroll); every team is back at the league cap next season.' : '') + '</p></div>';
    // dynasty value by year
    var y1 = late ? 1 : 0, yearsVal = teams.map(function (t) {
      return E.YEARS.slice(y1).map(function (_, yi) {
        var y = yi + y1;
        var s = 0;
        moves.forEach(function (m) {
          if (m.asset.kind !== 'player') return;
          var v = (m.asset.p.yVal[y] || 0);
          if (m.to === t) s += v; if (m.from === t) s -= v;
        });
        return +s.toFixed(2);
      });
    });
    if (moves.some(function (m) { return m.asset.kind === 'player'; })) h += '<div class="u-mt card" data-fold="Which team gets more player value in which season"><h2>Who wins when?</h2><div class="hint">What the players coming in are worth each season, minus the ones going out (model, before discounting; without picks and cap space). Above zero = that team gets more. Whether they would start for it isn\'t counted here: Team context above has that.</div>' +
      C.lines(E.YEARS.slice(y1).map(function (y) { return y.slice(2); }), teams.map(function (t, i) { return { name: U.teamName(t), values: yearsVal[i], color: U.teamColor(t) }; }), { height: 230, width: C.full(), zero: true, title: 'Net value by season' }) + '</div>';
    box.innerHTML = h; DP.deals.wire(box, teams, moves);
    var co = U.qs('#tr-co', box), here = function () { return document.body.contains(co); };
    if (co) setTimeout(function () { if (here()) counterOffer(teams, moves, L, USE, function (t) { co.innerHTML = t; }, here); }, 0);
    U.qs('#tr-share', box).addEventListener('click', function () {
      U.copy(location.href, 'Link copied. Paste it in the league chat.');
    });
    U.qs('#tr-text', box).addEventListener('click', function () { DP.chat.copy(DP.chat.trade(teams, moves, location.href)); });
    U.qs('#tr-img', box).addEventListener('click', function () {
      var rows = [];
      teams.forEach(function (t) {
        var got = moves.filter(function (m) { return m.to === t; });
        if (!got.length) return;
        rows.push({ kind: 'head', text: U.teamName(t) + ' gets' });
        got.forEach(function (m) {
          var a = m.asset;
          rows.push(a.kind === 'player' ? { kind: 'team', t: m.from, text: a.p.n + (ui.injWord(a.p) ? ' (' + ui.injWord(a.p) + ')' : '') + ' · ' + (a.p.fd ? 'F/D' : a.p.pos) + ' · ' + (a.p.t || ''), right: a.p.ct + ' ' + U.sal(a.p.sal26) }
            : a.kind === 'pick' ? { kind: 'team', t: m.from, text: a.pk.year + ' R' + a.pk.round + ' pick (' + U.poss(U.teamName(a.pk.orig)) + ')', right: '~#' + E.pickOverall(a.pk) }
            : { kind: 'team', t: m.from, text: 'Cap space, ' + DP.sy(0), right: U.m(a.amt, 1) });
        });
      });
      DP.shareCard({ title: 'Trade proposal', sub: teams.map(U.teamName).join(' · '), rows: rows, chat: DP.chat.trade(teams, moves, location.href), foot: location.href.length < 110 ? location.href : ((DP.meta.alerts || {}).siteUrl || '') + ' · Trade Machine' }, 'dynasty-puck-trade.png');
    });
    var oddsRun = null;
    if (!late && !DP.early(0)) U.qs('#tr-odds', box).addEventListener('click', function () {
      // the two seasons a slice at a time (in one go a phone-speed CPU froze for nearly two seconds; same numbers)
      var o = U.qs('#tr-odds-out', box), mine = oddsRun = {}, alive = function () { return oddsRun === mine && document.body.contains(o); };
      // "before" is the site's own run (E.baseSim: 1,500 seasons, the same odds every page shows) and "after" the same
      // 1,500 seasons on the same random draws with the trade made (sixth HQ usability test: a separate 1,000-season
      // "before" started Cake Eaters at 14.8% title odds while the row above showed 12.0%)
      var base = E._bsim && E._bsim.v === E.version ? E._bsim.res : null;
      o.textContent = base ? 'Simulating 1,500 seasons with the trade…' : 'Simulating 1,500 seasons twice…'; U.say('Simulating');
      var withTrade = function (before) { E.simSeason({ n: 1500, weeks: weeksA, alive: alive, then: function (after) {
        // two more rows of the table above
        var row = function (l, k, d) { return '<tr class="tr-od"><td>' + l + '</td>' + teams.map(function (t) { var x = [before, after].map(function (R) { return R.find(function (r) { return r.t === t; })[k]; }); return '<td class="num">' + DP.poPct(x[0], d) + (DP.oddsMove(k, x[0], x[1], 1500).same || DP.poPct(x[0], d) === DP.poPct(x[1], d) ? ' <span class="muted">about the same</span>' : ' → <b>' + DP.poPct(x[1], d) + '</b>') + '</td>'; }).join('') + '</tr>'; };
        U.qsa('.tr-od', box).forEach(function (r) { r.remove(); });
        U.qs('.tr-short tbody', box).insertAdjacentHTML('beforeend', row('Playoff odds', 'po') + row('Title odds', 'champ', 1));
        U.say(U.qsa('.tr-od', box).map(function (r) { return r.cells[0].textContent + ': ' + teams.map(function (t, i) { return U.teamName(t) + ' ' + r.cells[i + 1].textContent.replace(' → ', ' to '); }).join(', '); }).join('. '));
        o.innerHTML = '<div class="small muted">Before: the odds every page shows (1,500 simulated seasons). After: the same 1,500 seasons, on the same random draws, with the trade made. "About the same": the change is too small to show, or no more than the simulation\'s own noise.</div>';
        // the deal moves the teams' windows too, and Team context weighs this season at each team's weight before it
        // (seventh HQ usability test: "costs Wags" next to +15 points of playoff odds). Its 2026-27 part scales with the
        // weight, so show it at the midpoint of before and after (the deal is worth somewhere between the two)
        var C = E.contention(), kA = E.winNowWeights(E.teams.map(function (t) { var r = after.find(function (x) { return x.t === t; }); return r ? r.champ : 0; }));
        var UV = E.tradeUse(moves, L), shift = teams.map(function (t) {
          var k0 = C[t].k[0], k1 = kA[E.teams.indexOf(t)], u = UV[t];
          if (!u || !k0 || Math.abs(k1 - k0) < 0.1) return null;
          var km = (k0 + k1) / 2, now2 = u.now * km / k0;
          return esc(U.poss(U.teamName(t))) + ' win-now weight goes from ×' + U.fmt(k0, 2) + ' to ×' + U.fmt(k1, 2) + '; at the midpoint (×' + U.fmt(km, 2) + ') its ' + DP.sy(0) + ' part of Team context is ' + U.sgn(now2, 1) + ' instead of ' + U.sgn(u.now, 1) + ', total ' + U.sgn(u.total - u.now + now2, 1) + ' instead of ' + U.sgn(u.total, 1);
        }).filter(Boolean);
        if (shift.length) o.insertAdjacentHTML('beforeend', '<details class="u-mts small"><summary>The deal moves the windows too</summary>' + shift.join('; ') + '. Team context weighs ' + DP.sy(0) + ' at each team\'s weight before the deal; one that changes a team\'s title odds is worth somewhere between the two.</details>');
      } }); };
      if (base) withTrade(base);
      else E.simSeason({ n: 1500, alive: alive, then: function (b) { if (!E._bsim || E._bsim.v !== E.version) E._bsim = { v: E.version, n: 1500, res: b }; withTrade(b); } });
    });
    // what the deal comes to in one breath, for a screen reader: the value, the cap and the roster spots (nothing yet while one side sends nothing)
    if (teams.some(function (t) { return !moves.some(function (m) { return m.from === t; }); })) return '';
    var over = SUM.filter(function (x) { return overBy(x.t, x.space, y0); }), back = SUM.filter(function (x) { return x.ir.back.length && x.ir.low < -0.0005; }), full = SUM.filter(function (x) { return x.sp && x.sp.over; }), who = function (Q) { return Q.map(function (x) { return U.teamName(x.t); }).join(' and '); };
    return (verdict ? 'Trade value: ' + verdict + '. ' : '') + (over.length ? 'Over the cap: ' + who(over) : 'Everybody fits the cap' + (back.length ? ' today, but not once the injured are back: ' + who(back) : '')) + (full.length ? '. Too many players: ' + who(full) : '');
  }
  // What evens out a 2-team trade: a piece of the side that gets more which makes the deal Fair by the badge above; when no single one
  // does, two of them; when no two do either, the closest there is and what is still missing (testers: "could add one of 16.9, 16.4, 15.6
  // to cover the 27.4 gap": anything from half the gap up used to be on the list)
  function balancer(teams, moves, L, ia, ib) {
    var E = DP.E, gap = Math.abs(ia - ib), low = Math.min(ia, ib), top = Math.max(ia, ib);
    if (Math.abs(lean(ia, ib)) < 0.1) return '';
    var giver = ia > ib ? teams[0] : teams[1], getter = giver === teams[0] ? teams[1] : teams[0], you = giver === DP.state.team, who = you ? 'You' : esc(U.teamName(giver));
    var used = {}, nOff = 0, nCap = 0, nNew = [], fits = capRoom(moves); moves.forEach(function (m) { used[key(m)] = 1; });
    var one = E.rosters[giver].map(function (p) { return { k: 'p:' + p.id, p: p, v: E.dvWith(p, L), lab: p.n }; })
      .concat(E.picksOf(giver).map(function (pk) { return { k: 'k:' + E.pickKey(pk), pk: pk, v: E.pickValue(pk, L), lab: E.pickLabel(pk) + ' pick' }; }))
      .filter(function (c) { if (used[c.k] || c.v <= 0.3 || newly(c.p || c.pk, getter, nNew)) return false; if (c.p && DP.notes && DP.notes.off(c.p)) { nOff++; return false; } if (!c.p || fits([c.p], giver, getter)) return true; nCap++; return false; }).map(function (c) { return { l: [c], v: c.v, a: c.p || c.pk, no: notAdd(c.p || c.pk, getter, moves) }; }), held = one.filter(function (x) { return x.no; }); one = one.filter(function (x) { return !x.no; });
    var fair = function (c) { return Math.abs(lean(low + c.v, top)) < 0.1; }, near = function (x, y) { return Math.abs(x.v - gap) - Math.abs(y.v - gap); }, two = [];
    var ok = one.filter(fair).sort(near).slice(0, 5), best;
    if (!ok.length) {
      one.forEach(function (x, i) { for (var j = i + 1; j < one.length; j++) two.push({ l: x.v < one[j].v ? [one[j].l[0], x.l[0]] : [x.l[0], one[j].l[0]], v: x.v + one[j].v }); });
      two.sort(near); best = one.concat(two).sort(near).find(function (c) { return c.l.length < 2 || fits(c.l.map(function (x) { return x.p; }).filter(Boolean), giver, getter); }); var seen = {};   // (the closest two that fit the cap: a pair that put the other team over it stood there)
      two = two.filter(fair).filter(function (c) { if (c.l.some(function (x) { return seen[x.k]; }) || !fits(c.l.map(function (x) { return x.p; }).filter(Boolean), giver, getter)) return false; c.l.forEach(function (x) { seen[x.k] = 1; }); return true; }).slice(0, 3);   // (three pairs without a piece in common)
    }
    // (nothing at all: also who would close it in twos, or "nothing Milwaukee has" wasn't so: Cutter Gauthier and a pick)
    var alone = held.filter(fair).sort(near), last = ok.length || two.length ? null : alone[0];
    held = ok.length || two.length || last ? alone : held.filter(function (h) { return one.concat(held).some(function (y) { return y !== h && fair({ v: h.v + y.v }) && fits([h.l[0].p, y.l[0].p].filter(Boolean), giver, getter); }); }).sort(function (x, y) { return y.v - x.v; });
    var cur = U.parseHash().q, base = cur.a && !cur.p ? cur.a : encode(moves);
    var a = function (c) {
      return '<a href="' + U.hash('trade', null, Object.assign({}, cur, { t: teams.join(','), a: base + c.l.map(function (x) { return '|' + x.k + '>' + getter; }).join(''), p: '' })) + '">' + c.l.map(function (x) { return esc(x.lab) + ' (' + U.fmt(x.v, 1) + ')'; }).join(' + ') + '</a>' + (c.l.length > 1 ? ' <span class="faint">= ' + U.fmt(c.v, 1) + '</span>' : '');
    };
    // cap space as the sweetener: only when the giver isn't already sending or receiving cap and has the room, its injured
    // players back included (more than half the offers left it over the cap the day they came off IR)
    var per = E.assetValue({ kind: 'cap', amt: 1, cur: true }, L), capAmt = per > 0 ? Math.round(gap / per * 10) / 10 : 0, capTxt = '';
    if (capAmt >= 0.3 && !moves.some(function (m) { return m.asset.kind === 'cap'; })) {
      var ros = E.applyMoves(moves.filter(function (m) { return m.asset.kind === 'player'; }).map(function (m) { return { id: m.asset.p.id, to: m.to }; }));
      if (E.capWithIR(giver, ros[giver], -capAmt).low >= -0.0005) capTxt = '<a href="' + U.hash('trade', null, Object.assign({}, cur, { t: teams.join(','), a: base + '|c:' + capAmt + ':' + giver + '>' + getter, p: '' })) + '">' + U.m(capAmt, 1) + ' of cap space</a>';
    }
    nNew = nNew.filter(function (p) { return E.dvWith(p, L) >= gap * 0.8; });   // (the ones worth naming: about the gap or more)
    var off = (nOff && you ? ' ' + DP.notes.leftOut(nOff, 'untouchable') : '') + (nNew.length ? ' ' + DP.leftNew(nNew) : '') + (last ? '' : notAdded(held, getter, nNew.length)) + capOut(nCap), g = U.fmt(gap, 1);
    if (ok.length) return '<p class="small"><b>Balance it:</b> ' + who + ' could add ' + (ok.length > 1 ? 'one of ' : '') + ok.map(a).join(', ') + (capTxt ? ', or ' + capTxt : '') + '. The gap is ' + g + '; ' + (ok.length > 1 || capTxt ? 'each of them' : 'that') + ' makes it a fair deal.' + off + '</p>';
    if (two.length) return '<p class="small"><b>Balance it:</b> no single piece closes the gap of ' + g + '. ' + who + ' could add ' + (two.length > 1 ? 'two: ' : '') + two.map(a).join(', or ') + (capTxt ? ', or ' + capTxt : '') + '. ' + (two.length > 1 || capTxt ? 'Each of those' : 'That') + ' makes it a fair deal.' + off + '</p>';
    if (last) return '<p class="small"><b>Balance it:</b> only ' + a(last) + ' closes the gap of ' + g + ', and that is probably not a thing: ' + notAddSay(last.a, last.no, getter) + '.' + noMore(held) + (capTxt ? ' Or ' + capTxt + '.' : '') + off + '</p>';
    var left = best ? gap - best.v : 0;
    return '<p class="small"><b>Balance it:</b> nothing ' + (you ? 'you have' : who + ' has') + ' closes the gap of ' + g + ', alone or in twos.' + (best ? ' The closest is ' + a(best) + ', ' + U.fmt(Math.abs(left), 1) + (left > 0 ? ' short' : ' too much') + '.' : '') + (capTxt ? ' Or ' + capTxt + '.' : '') + off + '</p>';
  }
  DP._balancer = balancer;   // for tools/test/tradepages_check.js
  function capOut(n) { return n ? ' <span class="faint">' + (n === 1 ? 'One player' : n + ' players') + ' left out: over the cap with ' + (n === 1 ? 'him' : 'any of them') + '.</span>' : ''; }
  // which way a deal leans, from -1 (all of it to the second team) to 1. Over the two sides' size, not their sum: a contract nobody wants has a
  // value below zero, and two of those traded for each other pointed at the wrong team (and one for a good player read "+203%")
  function lean(ia, ib) { return (ia - ib) / (Math.abs(ia) + Math.abs(ib) || 1); }
  DP._lean = lean;   // tools/test/check_trade.js
  function balTxt(v, a, b) {
    var bal = lean((v[a] || {}).in || 0, (v[b] || {}).in || 0), t = esc(U.teamName(bal > 0 ? a : b));
    return Math.abs(bal) < 0.1 ? 'fair' : Math.abs(bal) > 0.99 ? 'everything to ' + t : t + ' +' + Math.round(Math.abs(bal) * 100) + '%';
  }

  function leaguePanel(box) {   // (the fit itself: the lens a deal is priced with leaves this season out once trades are closed, and it read "weighted ×0")
    var f = DP.E.fitLeagueLens(), ds = ((DP.league && DP.league.trades) || []).filter(function (t) { return !t.live; }).map(function (t) { return t.date; }).sort();
    var mon = function (d) { return new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }); };
    var apart = function (err) { return Math.round(Math.sqrt(2 * err / Math.max(1, f.n)) * 100) + '%'; };   // err = the sum over deals of each side's squared distance from an even split; back to the gap between two sides
    var pp = DP.pickPremium(), h = '<p>The prices that make the league\'s <b>' + f.n + ' actual trades</b> (' + (ds.length ? mon(ds[0]) + ' – ' + mon(ds[ds.length - 1]) : 'none yet') + ') look most even, with today\'s projections. How this league has paid so far, not a rule:</p><ul>' +
      // (the fitted weight itself is x4, but it weighs this season's production too: next to a player a pick costs the 2.2 times Trade Values and Draft Picks have)
      (pp ? '<li><b>Draft picks:</b> about <b>' + U.fmt(pp.x, 1) + ' times</b> what the site\'s model says, next to a player. ' + (pp.x >= 1.5 ? 'Selling picks is a good way to buy players who help now.' : '') + '</li>' : '') +
      '<li><b>Cap hit:</b> ' + (f.lam <= 0.25 ? 'hardly counts' : f.lam >= 0.75 ? 'counts nearly in full' : 'counts in part') + ' (<b>' + Math.round(f.lam * 100) + '%</b>; the model takes 50%). ' + (f.lam <= 0.25 ? 'Teams here trade for talent and take little off for an expensive deal.' : '') + '</li>' +
      '<li><b>Later seasons:</b> each counts about <b>' + Math.round((1 - f.disc) * 100) + '% less</b> than the one before (model 15%).' + (f.disc >= 0.9 ? ' A patient league.' : '') + '</li>' +
      '<li><b>This season:</b> weighted <b>×' + f.now + '</b> (model ×1).</li></ul>' +
      '<p class="small muted">By the model\'s values the two sides of these deals are typically ' + apart(f.base) + ' apart, by these prices ' + apart(f.err) + ' (100% = one side got everything). With only ' + f.n + (f.n === 1 ? ' trade' : ' trades') + ', and players valued as of today instead of the day of the trade, take it as a hint.</p>';
    box.innerHTML = h;
  }

  // ------------------------------------------------------------ Trade Finder
  DP.pages.finder = {
    title: 'Trade Finder',
    render: function (el, hsh) {
      var E = DP.E, q = hsh.q, me = DP.state.team;
      var h = '<div class="page-head"><h1>' + ui.icon('finder') + 'Trade Finder</h1><p class="sub">Deals of about even value that help <b>both</b> teams, now or later, whichever each is playing for.</p></div>'; h += DP.deadlineNote();
      if (!me) { el.innerHTML = h; ui.needTeam(el.appendChild(document.createElement('div')), 'trade ideas'); return; }
      var target = q.p && E.byId[q.p] ? E.byId[q.p] : null;
      var mode = q.mode || (target ? target.gm !== me ? 'get' : 'give' : DP.dealSearchUi ? 'all' : 'give');
      // the categories I'm giving up count for nothing in my side of every deal (mycats.js); a link's own list wins
      var own = DP.mycats.on(me), punt = q.punt ? DP.mycats.pick(q.punt.split(',')) : [], link = punt.length && punt.join() !== own.join() ? punt : null;
      if (!punt.length) punt = own;
      var cats = DP.mycats.line(me, { always: true, link: link, say: 'Your side of a deal leaves them out; odds and the Trade Machine count all ' + E.NC + '.' });
      if (mode === 'all') {   // no player picked: the best deals across the league (pages-dealkit.js)
        el.innerHTML = h + '<div class="controls"><div class="seg" role="group"><button data-mode="all" class="on">Search every team</button><button data-mode="give">Trade away</button><button data-mode="get">Acquire</button></div></div>' + cats + '<div id="f-all"></div>';
        U.qsa('[data-mode]', el).forEach(function (b) { b.addEventListener('click', function () { DP.go('finder', null, { mode: b.dataset.mode, punt: link ? q.punt : undefined }); }); });
        DP.dealSearchUi(U.qs('#f-all', el), me, punt, q.want, !!q.keep); return;   // (want: a link from a category you need, #/finder?want=cat:Hit)
      }
      var LS = DP.lenses(q, true), lensKey = q.lens || 'model', L = LS[lensKey] || LS.model;
      var nav = function (o) { o = o || {}; DP.go('finder', null, { mode: o.mode || mode, p: o.p === undefined ? q.p : o.p || undefined, lens: o.lens || lensKey, punt: link ? q.punt : undefined }); };
      // your own tags (notes.js): would trade and targets come first in the lists; untouchables and not interested stay out
      var N = DP.notes, tagged = function (l) { return l.filter(N.first).concat(l.filter(function (p) { return !N.first(p); })); }, tg = function (p) { var g = N.tag(p); return g ? ' · ' + N.TAGS[g].l.toLowerCase() : ''; };
      var best = E.rosters[me].slice().sort(U.by(function (p) { return E.dvWith(p, L); }, true)), mine = tagged(best);
      h += '<div class="controls"><div class="seg" role="group"><button data-mode="all">Search every team</button><button data-mode="give" class="' + (mode === 'give' ? 'on' : '') + '">Trade away</button><button data-mode="get" class="' + (mode === 'get' ? 'on' : '') + '">Acquire</button></div>' +
        '\u0001WHO\u0001<label>Prices from <select id="f-lens">' + ['model', 'league'].map(function (k) { return '<option value="' + k + '"' + (k === lensKey ? ' selected' : '') + '>' + esc(LS[k].name) + '</option>'; }).join('') + '</select></label></div>' +
        cats;
      var who = function (label, l, text) { h = h.replace('\u0001WHO\u0001', function () { return '<label class="f-who">' + label + ' <select id="f-p">' + l + '</select></label>'; }) + text; };
      // no player in the link, or one who has moved since (said on top): the one picked last time on this device, else a sensible first choice
      var gone = function (p) { return !target || target === p ? '' : '<div class="callout"><b>' + esc(target.n) + '</b> ' + (!target.gm ? 'is a free agent now, so there is nobody to trade with for him.' : target.gm === me ? 'is on your team now.' : 'is with ' + esc(U.teamName(target.gm)) + ' now.') + ' This is for ' + esc(p.n) + '.</div>'; };
      var last = E.byId[U.store.get('finder_' + mode, '')];
      if (mode === 'give') {
        // (the ones probably not for sale stand in a group of their own, and the page opens with one only when he was the last one picked here)
        var hard = function (p) { return N.tag(p) === 'keep' || DP.core(p); }, held = mine.filter(hard), open = mine.filter(function (p) { return !hard(p); }), x = target && target.gm === me ? target : last && last.gm === me && N.tag(last) !== 'keep' ? last : open[0] || mine[0];
        var opt = function (p) { return '<option value="' + esc(p.id) + '"' + (p === x ? ' selected' : '') + '>' + esc(p.n + ' · ' + p.slot + ' · value ' + U.fmt(E.dvWith(p, L), 1) + tg(p)) + '</option>'; };
        who('My player', held.length && open.length ? open.map(opt).join('') + '<optgroup label="Probably not for sale">' + held.map(opt).join('') + '</optgroup>' : mine.map(opt).join(''), gone(x) + '<div id="f-out"><p class="muted">Searching the league…</p></div>');
        el.innerHTML = h;
        setTimeout(function () { give(U.qs('#f-out', el), x, me, L, punt); }, 30);
      } else {
        var others = tagged(E.P.filter(function (p) { return p.gm && p.gm !== me; }).sort(U.by(function (p) { return E.dvWith(p, L); }, true)));
        // first look: the best player a package of two of my assets could match (the league's very best never is)
        var reach = (E.sum(best.slice(0, 2).map(function (p) { return Math.max(0, E.dvWith(p, L)); })) || 1) * 1.2;
        var y = target && target.gm && target.gm !== me ? target : last && last.gm && last.gm !== me ? last : others.find(function (p) { return E.dvWith(p, L) <= reach; }) || others[0];
        who('Target', others.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p === y ? ' selected' : '') + '>' + esc(p.n + ' (' + U.teamName(p.gm) + ') · value ' + U.fmt(E.dvWith(p, L), 1) + tg(p)) + '</option>'; }).join(''), gone(y) + '<div id="f-out"><p class="muted">Building packages…</p></div>');
        el.innerHTML = h;
        setTimeout(function () { get(U.qs('#f-out', el), y, me, L, punt); }, 30);
      }
      U.qsa('[data-mode]', el).forEach(function (b) { b.addEventListener('click', function () { nav({ mode: b.dataset.mode, p: '' }); }); });
      N.watch(function () { var o = U.qs('#f-out', el); if (!o || !document.body.contains(o)) return false; if (mode === 'give') give(o, x, me, L, punt); else get(o, y, me, L, punt); });
      U.qs('#f-p', el).addEventListener('change', function (e) { U.store.set('finder_' + mode, e.target.value); nav({ p: e.target.value }); });
      U.qs('#f-lens', el).addEventListener('change', function (e) { nav({ lens: e.target.value }); });
    }
  };
  // Trade Finder scoring: each side's use value (roster fit x window). Mutual fit rewards deals where the worse-off
  // side still gains; trade value keeps the deals realistic.
  // a deal that is worse for both teams, as the page rounds it: kept out of the list until asked for (unless there is nothing else)
  function worse(c) { return Math.round(c.mine * 10) < 0 && Math.round(c.theirs * 10) < 0; }
  function rest(box, n, more, what) {
    var b = U.qs('.f-rest', box); if (b) b.remove(); if (!n) return;
    box.insertAdjacentHTML('beforeend', '<p class="f-rest small">' + (n === 1 ? 'One more is' : n + ' more are') + ' ' + (what || 'worse for both teams') + '. <button type="button" class="btn sm ghost">Show the rest</button></p>');
    U.qs('.f-rest button', box).addEventListener('click', function () { more(); rest(box, 0); var t = U.qs('table', box); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } });
  }
  function mutual(mine, theirs) { return Math.min(mine, theirs) + 0.25 * (mine + theirs); }
  // This season's cap for one team after it gets inn and sends out: the space on the day, and what is left once the IR players the
  // projection brings back return (the Team Hub's sell list and the Trade Machine count it that way). ok: a deal can't put a team over on
  // the day, nor leave it over once they are back, unless it is over then without the deal too and the deal doesn't make that
  // worse (still): a team with a star on IR had no deals at all, a swap of two $0 prospects included (testers, Colganites)
  // (Once trades are closed or the season is over: next season's cap, with the contracts signed for it, as on the Trade Machine; c.y = which.
  // Nobody has to be under that one today, so a team already over it is held to the same: not worse)
  DP.tradeCap = function (t, inn, out) {
    var E = DP.E, x = {}, y = E.nextOnly() && E.YEARS[1] ? 1 : 0; out.forEach(function (p) { x[p.id] = 1; });
    var cap = function (r) { if (!y) return E.capWithIR(t, r); var s = E.teamCap(t, r)[y].space; return { space: s, back: [], low: s }; };
    var was = cap(E.rosters[t]).low, c = cap(E.rosters[t].filter(function (p) { return !x[p.id]; }).concat(inn)), over = c.low < -0.0005;
    c.y = y; c.was = was; c.still = over && (y || c.space >= -0.0005) && c.low >= was - 0.0005; c.ok = c.still || !over && c.space >= -0.0005;
    return c;
  };
  function capFit(me, them, inP, outP) { return { mine: DP.tradeCap(me, inP, outP), theirs: DP.tradeCap(them, outP, inP) }; }
  // a line of its own under the pieces (.capb): in every other row, a filled tag shouted louder than the deal
  // over the cap once your own injured are back, deal or no deal: said once, over the list (it stood on nearly every deal in it)
  // any: a list that shows deals over the cap too, each with its own line about it (Trade away, Acquire)
  DP.capMine = function (me, any) {
    var c = DP.tradeCap(me, [], []); if (!c.still) return '';
    return '<p class="small muted cap-mine">You are <b>' + U.m(-c.low) + ' over the ' + (c.y ? DP.sy(c.y) + ' cap</b>' : 'cap</b> once your injured players are back') + ', with or without a deal. ' + (any ? 'A deal that makes it worse says so.' : 'Nothing here makes that worse.') + '</p>';
  };
  function capBadge(f, them) {
    return [['You', f.mine], [U.teamName(them), f.theirs]].map(function (x) { if (x[0] === 'You' && x[1].still && x[1].low - x[1].was < 0.005) return '';
      var c = x[1], you = x[0] === 'You', today = c.space < -0.0005, by = today ? -c.space : -c.low; if (!today && c.low >= -0.0005) return '';
      return '<span class="badge capb ' + (today ? 'bad' : 'warn') + '" title="' + esc(x[0] + ' would be ' + U.m(by) + ' over the ' + DP.sy(c.y) + ' cap after this deal' + (today ? '' : ' once ' + (you ? 'your' : 'their') + ' injured players come back from IR (it fits today, with ' + U.m(c.space) + ' to spare)') +
        (c.still ? '. Without the deal it is ' + (c.low - c.was < 0.005 ? 'the same' : U.m(-c.was)) + '.' : c.y ? '.' : '. Cap space can be part of a trade: open it in the Trade Machine to add some.')) + '">' + (you ? 'you' : 'they') + (c.still ? ' still ' : ' ') + U.m(by, by < 0.095 ? 2 : 1) + ' over' + (today ? ' cap' : ' with IR back') + '</span>';
    }).join('');
  }
  // Even by the league's own prices too (the lens fitted to its trades, which prices a first-round pick at about four times the model's): "Search
  // every team" has asked for both from the start, these two lists only for the model's, and most of what they put on top was a return this
  // league doesn't pay (2026-12-24). what: the player's worth on that lens. of(v): how far off v is, ok: within 25%, as in the search.
  // With five of those or more only they are listed; with fewer the others are there too and say it. Nothing to say on the league's lens itself, nor for a player worth little
  var ENOUGH = 5;
  function usual(p, L) {
    var E = DP.E, LL = L.key === 'league' ? null : E.tradeL(E.fitLeagueLens()), vl = LL ? E.dvWith(p, LL) : 0, on = !!LL && vl >= 1.5 && E.dvWith(p, L) >= 1.5;
    return { on: on, n: LL && LL.n, vl: vl, val: function (a) { return !on ? 0 : a.pk ? E.pickValue(a.pk, LL) : E.dvWith(a.p, LL); }, ok: function (v) { return !on || Math.abs(v - vl) <= 0.25 * Math.max(v, vl); },
      badge: function (v) { return this.ok(v) ? '' : ' <span class="badge warn f-us" title="' + esc('By what this league\'s own ' + LL.n + (LL.n === 1 ? ' trade' : ' trades') + ' paid, this is worth ' + U.fmt(v, 0) + ' against ' + U.fmt(vl, 0) + ' for ' + p.n + '.') + '">' + (v > vl ? 'more' : 'less') + ' than trades pay</span>'; } };
  }
  // the player a search names: when he came, if that was by a trade days ago (or this season, and one team is left out for it), and whether his team is built around him
  function cameLine(p) {
    var h = DP.core(p), own = p.gm === DP.state.team, came = DP.cameText(p), say = h ? DP.holdSay(p) : '', pd = h && DP.holdPaid(p); if (came) say = say.replace(/( for him\b.*) on [A-Z][a-z]+ \d+$/, '$1');   // (the date stands in the line before)
    var t = [came, !h ? '' : own ? '<b>Probably not a thing:</b> ' + esc(p.n) + ' is ' + say.replace(/^(you|they) sent/, 'on your team since $1 sent') + '. ' + (pd ? 'What you sent' + (pd.too.length ? ', less what came with him,' : '') + ' is worth about <b>' + U.fmt(pd.v, 1) + '</b> today, so it would take at least that to move him.' : 'Only an offer you can\'t refuse would do: ' + DP.noRefuseText() + '.') + ' The returns here are about even, a place to start from.' :
      '<b>Hard to get:</b> ' + say + '. Expect to pay ' + (pd ? 'about what they did' + (pd.too.length ? ', less what came with him' : '') + ', <b>' + U.fmt(pd.v, 1) + '</b> by today\'s trade values' : 'at least ' + Math.round(DP.CORE_PAY * 100) + '% more than his trade value') + '.'].filter(Boolean).join(' ');
    return t ? '<p class="small f-came">' + t + '</p>' : '';
  }
  // what counts as about the same trade value: within a quarter of the larger one, or 1.5. The same from both sides: a deal one manager finds under
  // Trade away is there for the other under Acquire (30% one way and 20% the other until 2026-12-24)
  function near(v) { return [Math.min(v - 1.5, 0.75 * v), Math.max(v + 1.5, v / 0.75)]; }
  DP.nearValue = near;
  // the band in words. Somebody worth less than nothing: as it is (it said "Returns worth 0.0 to -10.2")
  function bandText(r) { return U.fmt(r[1] > 0.05 ? Math.max(0, r[0]) : r[0], 1) + ' to ' + U.fmt(r[1], 1); }
  function give(box, x, me, L, punt) {
    var E = DP.E, vx = E.dvWith(x, L), nr = near(vx), like = function (v) { return v >= nr[0] && v <= nr[1]; };
    var loseX = E.useValue(me, [], [x], L, punt).total, useX = {};
    var useOf = function (t) { return useX[t] || (useX[t] = E.useValue(t, [x], [], L)); }, getX = function (t) { return useOf(t).total; };
    // player-for-player swaps within the value band
    var cands = E.P.filter(function (p) { return p.gm && p.gm !== me; }).map(function (p) { return { kind: 'player', p: p, t: p.gm, v: E.dvWith(p, L) }; })
      .filter(function (c) { return like(c.v); }), nOff = cands.length, nNew;
    var offs = {}; cands = cands.filter(function (c) { if (!DP.notes.off(c.p)) return true; offs[c.p.id] = 1; return false; }); nOff -= cands.length;
    // nobody who came to his team by trade days ago, or was yours before; and x doesn't go back to the team he came from (notes.js)
    var no = function (t) { return DP.sentBack(x, t); };
    nNew = cands.filter(function (c) { return DP.justGot(c.p); }).length; cands = cands.filter(function (c) { return !DP.notFor(c.p, me) && !no(c.t); });
    var us = usual(x, L); cands.forEach(function (c) { c.u = us.val({ p: c.p }); });
    // the 60 nearest in value, and of every team its first five, so a team that wants him isn't missing for want of a look
    var seen = {}; cands = cands
      .sort(function (a, b) { return us.ok(b.u) - us.ok(a.u) || Math.abs(a.v - vx) - Math.abs(b.v - vx); }).filter(function (c, i) { seen[c.t] = (seen[c.t] || 0) + 1; return i < 60 || seen[c.t] <= 5; });
    cands.forEach(function (c) { c.mine = E.useValue(me, [c.p], [x], L, punt).total; c.theirs = E.useValue(c.t, [x], [c.p], L).total; });
    // picks for the player: one or two of a team's picks within the same band
    E.teams.forEach(function (t) {
      if (t === me || no(t)) return;
      var pks = E.picksOf(t).filter(function (pk) { return !DP.sentBack(pk, me); }).map(function (pk) { return { pk: pk, v: E.pickValue(pk, L) }; }).filter(function (a) { return a.v > 0.05; }), opts = [];
      pks.forEach(function (a, i) {
        if (like(a.v)) opts.push([a]);
        for (var j = i + 1; j < pks.length; j++) if (like(a.v + pks[j].v)) opts.push([a, pks[j]]);
      });
      var pu = function (l) { return E.sum(l.map(us.val)); };
      opts.sort(function (a, b) { return us.ok(pu(b)) - us.ok(pu(a)) || Math.abs(E.sum(a.map(function (z) { return z.v; })) - vx) - Math.abs(E.sum(b.map(function (z) { return z.v; })) - vx); }).slice(0, 2).forEach(function (list) {
        var pv = E.sum(list.map(function (z) { return z.v; }));
        cands.push({ kind: 'picks', picks: list.map(function (z) { return z.pk; }), t: t, v: pv, u: pu(list), mine: loseX + pv, theirs: getX(t) - pv });
      });
    });
    // a player worth less than him and one of the same team's picks to even it out: the most common trade in this league (one for a player and a
    // pick: 10 of the first 28), and never on this list until 2026-12-24. Within 15% of his value; of a team's picks the one that suits both best
    if (vx > 1) {
      var made = {}; cands.forEach(function (c) { if (c.kind === 'player') made[c.p.id] = c; });
      E.P.filter(function (p) { var v = p.gm && p.gm !== me && !DP.notFor(p, me) && !no(p.gm) ? E.dvWith(p, L) : 0; return v > 0.3 * vx && v < vx; }).map(function (p) { return { p: p, v: E.dvWith(p, L), k: E.picksOf(p.gm).filter(function (pk) { return !DP.sentBack(pk, me); }).map(function (pk) { return { pk: pk, v: E.pickValue(pk, L) }; }) }; })
        .map(function (c) {
          var u = us.val(c); c.k = c.k.filter(function (a) { a.u = u + us.val(a); return a.v > 0.3 && Math.abs(c.v + a.v - vx) <= 0.15 * vx; });
          var f = c.k.filter(function (a) { return us.ok(a.u); }); c.ok = f.length ? 1 : 0; if (f.length) c.k = f; return c;
        }).filter(function (c) { if (!c.k.length || !DP.notes.off(c.p)) return c.k.length > 0; if (!offs[c.p.id]) { offs[c.p.id] = 1; nOff++; } return false; })   // (one of those you aren't interested in counts as left out here too)
        .sort(function (a, b) { return b.ok - a.ok || b.v - a.v; }).slice(0, 40).forEach(function (c) {
          var t = c.p.gm, m = made[c.p.id], mine = m ? m.mine : E.useValue(me, [c.p], [x], L, punt).total, theirs = m ? m.theirs : E.useValue(t, [x], [c.p], L).total, by = null;
          c.k.forEach(function (a) { var s = mutual(mine + a.v, theirs - a.v); if (!by || s > by.s) by = { s: s, a: a }; });
          cands.push({ kind: 'player', p: c.p, plus: by.a.pk, t: t, v: c.v + by.a.v, u: by.a.u, mine: mine + by.a.v, theirs: theirs - by.a.v });
        });
      // (he is on the list once: alone or with the pick, whichever suits both teams better)
      cands = cands.filter(function (c) { return c.kind !== 'player' || !cands.some(function (d) { return d !== c && d.kind === 'player' && d.p === c.p && (us.ok(d.u) - us.ok(c.u) || mutual(d.mine, d.theirs) - mutual(c.mine, c.theirs) || (d.plus ? -1 : 1)) > 0; }); });
    }
    cands = cands.filter(function (c) { return c.kind !== 'player' || c.plus || !DP.hurtOnly([c.p], [x]); });   // (nobody gives a healthy player for one who is out)
    if (cands.filter(function (c) { return us.ok(c.u); }).length >= ENOUGH) cands = cands.filter(function (c) { return us.ok(c.u); });
    // somebody his team probably won't give (young and theirs for years, or got for a haul), for less than an offer it can't refuse: after the others, with the reason
    cands.forEach(function (c) { c.built = c.kind === 'player' && DP.core(c.p) && !DP.noRefuse([c.v, vx], us.on ? [c.u, us.vl] : null, c.theirs, [c.p]) ? c.p : null; });
    cands.forEach(function (c) { c.score = mutual(c.mine, c.theirs); c.fit = capFit(me, c.t, c.kind === 'player' ? [c.p] : [], [x]); });
    var last = function (c) { return c.built && !DP.core(x) ? 1 : 0; };   // (one hard to get for another one is how such a deal looks)
    cands.sort(function (a, b) { return last(a) - last(b) || b.score - a.score; });
    var nameOf = function (c) { return c.kind === 'player' ? esc(c.p.n) + (c.plus ? ' + ' + esc(E.pickLabel(c.plus)) : '') : c.picks.map(function (pk) { return esc(E.pickLabel(pk)); }).join(' + '); }, linkOf = function (c) { return U.hash('trade', null, { t: me + ',' + c.t, lens: L.key === 'league' ? 'league' : undefined, a: ['p:' + x.id + '>' + c.t].concat(c.kind === 'player' ? ['p:' + c.p.id + '>' + me].concat(c.plus ? ['k:' + E.pickKey(c.plus) + '>' + me] : []) : c.picks.map(function (pk) { return 'k:' + E.pickKey(pk) + '>' + me; })).join('|') }); };
    // who could want him, team by team, with reasons (pages-suitors.js): the table below had one team's names at the top four times over
    var byT = {}; cands.forEach(function (c) { (byT[c.t] = byT[c.t] || []).push(c); });
    var suit = vx > 0 ? DP.suitorsHtml(DP.suitors(x, me, { L: L, use: useOf, deals: byT }), x, me, { name: nameOf, link: linkOf }) : '';
    var none = !cands.length || cands[0].score <= 0;
    box.innerHTML = '<p class="small muted">' + esc(x.n) + ' is worth <b>' + U.fmt(vx, 1) + '</b> by trade value' + (vx > 0 ? '' : (vx < -0.05 ? ': his salary is more than his projected play is worth' : ', no more than a free agent') + ', so there is no list of teams that could want him') + '. Your team: ' + DP.tierBadge(me, 1) + '.</p>' + cameLine(x) + DP.capMine(me, 1) + suit + (suit ? '<h2>Every return</h2>' : '') + '<p class="small muted">Returns worth ' + bandText(nr) + ': a player, a player and a pick, or one or two picks' + (us.on ? ', about even by what this league\'s own ' + us.n + (us.n === 1 ? ' trade' : ' trades') + ' paid too' : '') + '. The best fit for <b>both</b> teams comes first.' + (cands.some(last) ? ' <b>Hard to get</b> stands after the others: young players their teams have for years, or paid a lot for.' : '') + '</p>' + (none ? '<div class="callout warn">No return in this range clearly helps both teams. ' + (vx < -0.05 ? 'Moving him usually means adding a pick or a prospect' : esc(x.n) + ' may be worth more to you than to anyone else right now' + (DP.dealTier(me).tier === 'out' && x.yVal && x.yVal[0] >= 0 && E.sum(x.yVal.slice(1)) > 0.5 && x.yVal[0] < 0.4 * E.sum(x.yVal.slice(1)) ? ' (most of his value is in later seasons, which count about the same for every team)' : '')) + '.</div>' : '') + (nOff ? '<p>' + DP.notes.leftOut(nOff, '"not interested" player') + '</p>' : '') + (nNew ? '<p>' + DP.leftNew([], nNew) + '</p>' : '') + '<div id="f-t"></div>';
    var top = cands.slice(0, 50), good = top.filter(function (c) { return !worse(c); }), all = !good.length || good.length === top.length;
    var draw = function () { ui.table(U.qs('#f-t', box), {
      rows: all ? top : good, sort: 'score', page: 25,
      cols: [
        { k: 'n', l: 'You get', v: function (c) { return c.kind === 'player' ? c.p.n : E.pickLabel(c.picks[0]); }, f: function (c) { return c.kind === 'player' ? ui.pcell(c.p) + (c.plus ? '<div class="small f-plus">+ ' + esc(E.pickLabel(c.plus)) + ' <span class="faint">~#' + E.pickOverall(c.plus) + '</span></div>' : '') + us.badge(c.u) + (c.built ? ' <span class="badge warn f-built" title="' + esc(U.teamName(c.t)) + ': ' + DP.holdSay(c.p) + '. They would want ' + esc(DP.noRefuseText(c.p)) + '.">hard to get</span>' : '') + capBadge(c.fit, c.t) : '<span class="pos">PK</span> ' + c.picks.map(function (pk) { return esc(E.pickLabel(pk)) + ' <span class="faint small">~#' + E.pickOverall(pk) + '</span>'; }).join(' + ') + us.badge(c.u) + capBadge(c.fit, c.t); } },
        { k: 't', ph: 1, l: 'From', v: function (c) { return c.t; }, f: function (c) { return C.phone() ? U.teamLabel(c.t) + '<br>' + DP.tierBadge(c.t, 1).replace('class="badge ', 'style="white-space:normal;min-width:0" class="badge ') : '<span class="nw">' + U.teamLabel(c.t) + ' ' + DP.tierBadge(c.t, 1) + '</span>'; } },   // (stacked on a phone, and in two lines, so Open is on the screen)
        { k: 'v', l: 'Trade value', cls: 'num', v: function (c) { return c.v; }, f: function (c) { return U.fmt(c.v, 1); } },
        { k: 'war', l: 'WAR', cls: 'num', v: function (c) { return c.kind === 'player' ? c.p.WAR : null; }, f: function (c) { return c.kind !== 'player' ? '' : c.p.WAR < 0 ? ui.warCell(c.p.WAR, c.p) : U.fmt(c.p.WAR, 1); } },
        { k: 'sal', l: 'Salary', cls: 'num', v: function (c) { return c.kind === 'player' ? c.p.sal26 : 0; }, f: function (c) { return c.kind === 'player' ? ui.pill(c.p.ct) + ' ' + U.sal(c.p.sal26) : ''; } },
        { k: 'mine', l: 'For you', cls: 'num', title: 'Your use value: roster fit x your win-now weight, all seasons', v: function (c) { return c.mine; }, f: function (c) { return ui.delta(c.mine, 1); } },
        { k: 'theirs', l: 'For them', cls: 'num', title: 'Their use value: roster fit x their win-now weight, all seasons', v: function (c) { return c.theirs; }, f: function (c) { return ui.delta(c.theirs, 1); } },
        { k: 'score', ph: 1, l: C.phone() ? 'Fit' : 'Good for both', cls: 'num', title: 'What the deal gives both teams in their own situation: the higher, the likelier both say yes', v: function (c) { return c.score - 100 * last(c); }, f: function (c) { return '<b>' + U.fmt(c.score, 1) + '</b>'; } },   // (hard to get: after the others)
        { k: 'go', ph: 1, l: '', v: null, f: function (c) { return '<a class="btn sm" href="' + linkOf(c) + '">Open</a>'; } }
      ]
    }); rest(box, all ? 0 : top.length - good.length, function () { all = true; draw(); }); };
    draw();
  }
  function get(box, y, me, L, punt) {
    var E = DP.E, vy = E.dvWith(y, L), nr = near(vy), like = function (v) { return v >= nr[0] && v <= nr[1]; }, ph = C.phone();   // (a phone: what it does for both and the way in, without a swipe)
    var give = E.rosters[me].filter(function (p) { return !DP.notes.off(p); }), nOff = E.rosters[me].length - give.length, fresh = [];
    give = give.filter(function (p) { if (DP.justGot(p)) { if (E.dvWith(p, L) > 0.05) fresh.push(p); return false; } return !DP.sentBack(p, y.gm); });   // (notes.js: just came by trade, or came from that team)
    var assets = give.map(function (p) { return { kind: 'player', p: p, v: E.dvWith(p, L) }; })
      .concat(E.picksOf(me).filter(function (pk) { return !DP.sentBack(pk, y.gm); }).map(function (pk) { return { kind: 'pick', pk: pk, v: E.pickValue(pk, L) }; }))
      .filter(function (a) { return a.v > 0.05; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 30);
    var pk = [];
    for (var i = 0; i < assets.length; i++) {
      if (like(assets[i].v)) pk.push([assets[i]]);
      for (var j = i + 1; j < assets.length; j++) {
        var s = assets[i].v + assets[j].v;
        if (like(s)) pk.push([assets[i], assets[j]]);
      }
    }
    pk = pk.filter(function (l) { return l.some(function (a) { return a.kind === 'pick'; }) || !DP.hurtOnly(l.map(function (a) { return a.p; }), [y]); });
    var us = usual(y, L), pu = function (l) { return E.sum(l.map(us.val)); }, even = pk.filter(function (l) { return us.ok(pu(l)); }); if (even.length >= ENOUGH) pk = even;
    pk = pk.map(function (list) {
      var players = list.filter(function (a) { return a.kind === 'player'; }).map(function (a) { return a.p; });
      var pv = E.sum(list.filter(function (a) { return a.kind === 'pick'; }).map(function (a) { return a.v; }));
      var mine = E.useValue(me, [y], players, L, punt).total - pv, theirs = E.useValue(y.gm, players, [y], L).total + pv;
      return { list: list, u: pu(list), v: E.sum(list.map(function (a) { return a.v; })), mine: mine, theirs: theirs, score: mutual(mine, theirs), fit: capFit(me, y.gm, [y], players), built: players.filter(DP.core)[0] };
    });
    // a player you build around, for less than an offer you can't refuse: after the packages without one that help both teams, and it says so
    pk.forEach(function (x) { if (x.built && DP.noRefuse([x.v, vy], us.on ? [x.u, us.vl] : null, x.mine, x.list.filter(function (a) { return a.p; }).map(function (a) { return a.p; }))) x.built = null; x.grp = x.score <= 0 ? 2 : x.built ? 1 : 0; });
    pk = pk.sort(function (a, b) { return a.grp - b.grp || b.score - a.score; }).slice(0, 25);
    var allPk = pk.every(worse) || !pk.some(worse), short = pk.length > 4 && pk[0].score <= 0;   // (nothing helps both: three rows that show by how much, the rest on request; it was a page of deals nobody makes)
    if (short) pk = pk.filter(function (x) { return !worse(x); }).concat(pk.filter(worse));
    box.innerHTML = '<p class="small muted">' + esc(y.n) + ' is worth <b>' + U.fmt(vy, 1) + '</b> by trade value' + (nr[1] <= 0.05 ? ' (his salary is more than his projected play is worth), so nothing of yours has to match that: his team would usually have to add a pick or a prospect to move him.' : '.') + ' His team: ' + DP.tierBadge(y.gm, 1) + '. Your team: ' + DP.tierBadge(me, 1) + '.</p>' + cameLine(y) + DP.capMine(me, 1) + DP.getHtml(y, me, { L: L, punt: punt }) + (nOff ? '<p>' + DP.notes.leftOut(nOff, 'untouchable') + '</p>' : '') + (fresh.length ? '<p>' + DP.leftNew(fresh) + '</p>' : '') +
      (pk.length ? '<h2>What you could offer</h2>' + '<p class="small muted">' + (nr[1] <= 0.05 ? '' : 'One or two of your pieces worth ' + bandText(nr) + ' together' + (us.on ? ', about even by what this league\'s own ' + us.n + (us.n === 1 ? ' trade' : ' trades') + ' paid too' : '') + '. The best fit for <b>both</b> teams comes first.') + (pk.some(function (x) { return x.built; }) ? '<span id="f-nt"' + (pk.some(function (x) { return x.built && (short ? pk.indexOf(x) < 3 : allPk || !worse(x)); }) ? '' : ' hidden') + '> "Probably not a thing" beside a deal: it takes a young player you have for years, or one you paid a lot for.</span>' : '') + '</p>' : '') +
      // as "Who could I get for X?" says it (seventh HQ usability test): no package helps both sides
      (pk.length && pk[0].score <= 0 ? '<div class="callout warn">No package in this range clearly helps both teams. ' + esc(y.n) + ' may be worth more to ' + esc(U.teamName(y.gm)) + ' than anything here is, or worth less to you than his trade value; ' + (short ? 'the three that come closest' : 'the best rows') + ' show which side comes up short.</div>' : '') +
      (pk.length ? '<div class="tbl-wrap" id="f-get"><table class="t"><thead><tr><th>You give</th>' + (ph ? '' : '<th class="num">Trade value</th>') + '<th class="num">For you</th><th class="num">For them</th>' + (ph ? '' : '<th class="num">Good for both</th>') + '<th><span class="sr-only">Actions</span></th></tr></thead><tbody>' + pk.map(function (x, i) {
        var hid = short ? i > 2 : !allPk && worse(x), link = U.hash('trade', null, { t: me + ',' + y.gm, lens: L.key === 'league' ? 'league' : undefined, a: ['p:' + y.id + '>' + me].concat(x.list.map(function (a) { return (a.kind === 'player' ? 'p:' + a.p.id : 'k:' + E.pickKey(a.pk)) + '>' + y.gm; })).join('|') });
        return '<tr' + (hid ? ' hidden' : '') + '><td>' + x.list.map(function (a) { return a.kind === 'player' ? ui.plink(a.p) : esc(E.pickLabel(a.pk)); }).join(' + ') + us.badge(x.u) + (x.built ? ' <span class="badge warn f-built" title="' + esc(x.built.n) + ': ' + DP.holdSay(x.built) + '. An offer you can&#39;t refuse would be ' + esc(DP.noRefuseText(x.built)) + '.">probably not a thing</span>' : '') + capBadge(x.fit, y.gm) + '</td>' + (ph ? '' : '<td class="num">' + U.fmt(x.v, 1) + '</td>') + '<td class="num">' + ui.delta(x.mine, 1) + '</td><td class="num">' + ui.delta(x.theirs, 1) + '</td>' + (ph ? '' : '<td class="num"><b>' + U.fmt(x.score, 1) + '</b></td>') + '<td><a class="btn sm" href="' + link + '">Open</a></td></tr>';
      }).join('') + '</tbody></table></div>' : '<p class="muted">' + (nr[1] <= 0.05 ? 'Try the other prices above, or build the deal in the Trade Machine.' : 'No one- or two-asset package matches that value. Try the other prices above, or build a bigger deal in the Trade Machine.') + '</p>');
    if (short || !allPk) rest(box, short ? pk.length - 3 : pk.filter(worse).length, function () { U.qsa('tr[hidden], #f-nt', box).forEach(function (r) { r.hidden = false; }); }, short && 'further apart');
  }

  // ------------------------------------------------------------ Trade History
  // what a team did next with something it got in a trade: {tr, to, got} = traded on (the first later trade in which the team
  // gives it up; a pick used since counts as the player taken with it, too), {drop: the move} = dropped, null = nothing (yet)
  DP.tradeNext = function (tr, m) {
    var T = DP.league.trades || [], at = T.indexOf(tr), t = m.to, dp = m.kind === 'pick' && m.year <= DP.E.Y0 ? U.draftee(m.year, m.round, m.orig) : null, id = m.kind === 'player' ? m.id : dp && dp.id, best = null;
    if (m.kind === 'cap') return null;
    T.forEach(function (x, i) {
      if (x === tr || x.date < tr.date || (x.date === tr.date && i > at) || (best && (x.date > best.tr.date || (x.date === best.tr.date && i < best.i)))) return;   // (the log is newest first)
      if (x.moves.some(function (y) { return y.from === t && (y.kind === 'player' ? !!id && y.id === id : y.kind === 'pick' && m.kind === 'pick' && y.year === m.year && y.round === m.round && y.orig === m.orig); })) best = { tr: x, i: i };
    });
    var d = id ? (DP.league.moves || []).filter(function (x) { return x.type === 'drop' && x.id === id && x.from === t && x.d >= tr.date && (!best || x.d <= best.tr.date); }).sort(function (a, b) { return a.d < b.d ? -1 : 1; })[0] : null;
    if (d) return { drop: d };
    if (!best) return null;
    var mv = best.tr.moves.filter(function (y) { return y.from === t && (y.kind === 'player' ? y.id === id : y.kind === 'pick' && y.year === m.year && y.round === m.round && y.orig === m.orig); })[0];
    return { tr: best.tr, to: mv.to, got: best.tr.moves.filter(function (y) { return y.to === t; }), with: best.tr.moves.filter(function (y) { return y.from === t && y !== mv; }) };
  };
  var thing = function (m) { var p = m.kind === 'player' && DP.E.byId[m.id]; return p ? ui.plink(p) : m.kind === 'cap' ? U.m(m.amt) + ' of cap space' : esc(m.kind === 'pick' ? U.fxLabel(m.label) : m.label); };
  var when = function (m) { return esc(U.moveDate(m) + ', ' + U.moveDay(m).slice(0, 4)); };
  // the pieces of a trade that moved again, one line each ('' when all are where the trade put them)
  function became(tr) {
    var L = tr.moves.map(function (m) {
      var n = DP.tradeNext(tr, m); if (!n) return '';
      var dp = m.kind === 'pick' && m.year <= DP.E.Y0 && U.draftee(m.year, m.round, m.orig), who = '<b>' + thing(m) + '</b>' + (dp ? ' (' + ui.plink(dp) + ')' : '') + ': ';
      if (n.drop) return '<li>' + who + 'dropped by ' + esc(U.teamName(m.to)) + ' on ' + when(n.drop) + '</li>';
      return '<li>' + who + '<a href="' + DP.tradeHref(n.tr) + '">traded on</a> by ' + esc(U.teamName(m.to)) + ' on ' + when(n.tr) + ' to ' + esc(U.teamName(n.to)) + (n.with.length ? ', with ' + n.with.map(thing).join(', ') + ',' : '') + ' for ' + (n.got.map(thing).join(', ') || 'nothing') + '</li>';
    }).filter(Boolean);
    return L.length ? '<div class="small u-mts th-next"><b>What became of it</b><ul class="tight">' + L.join('') + '</ul></div>' : '';
  }
  DP.pages.history = {
    title: 'Past trades',
    render: function (el, hsh) {
      var one = hsh.q.trade || '';   // #/history?trade=…: a trade opened from the feed, on top
      var E = DP.E, T = (DP.league && DP.league.trades) || [], LS = DP.lenses(), me = DP.state.team, ft = hsh.q.team || '';
      var SE = T.map(function (tr) { return tr.season; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).sort().reverse(), fs = SE.indexOf(hsh.q.season) >= 0 ? hsh.q.season : '', big = hsh.q.sort === 'big';
      var h = '<div class="page-head"><h1>' + DP.pageHead('history') + '</h1><p class="sub">Every trade in the Fantrax log (' + T.length + (T.length === 1 ? ' trade' : ' trades') + '), judged with <b>today\'s</b> projections. Teams go by the names they have now.</p></div>';
      // scoreboard
      var score = {}; E.teams.forEach(function (t) { score[t] = { t: t, n: 0, m: 0, l: 0 }; });
      var cards = T.map(function (tr) {
        var assets = tr.moves.map(function (m) {
          var a = null;
          if (m.kind === 'player') a = m.id && E.byId[m.id] ? { kind: 'player', p: E.byId[m.id] } : { kind: 'gone', label: m.label };
          else if (m.kind === 'pick') a = m.year > DP.E.Y0 ? { kind: 'pick', pk: { year: m.year, round: m.round, orig: m.orig, owner: m.to } } : { kind: 'usedpick', label: m.label, round: m.round, dp: U.draftee(m.year, m.round, m.orig) };
          else a = { kind: 'cap', amt: m.amt, cur: tr.season === DP.meta.season };
          return { m: m, a: a };
        });
        var v = function (x, L) {
          if (x.a.kind === 'gone') return 0;
          if (x.a.kind === 'usedpick') { if (x.a.dp) return E.assetValue({ kind: 'player', p: x.a.dp }, L); var c = E.pickCurve(), n = E.teams.length; return c[Math.round((x.a.round - 1) * n + n / 2)] * L.pick; }   // the player taken with it, else a mid-round slot
          return E.assetValue(x.a, L);
        };
        // a side: what it got (items, worth m and l) and what it gave (gave, worth gm and gl), under the model's and the league's lens
        // (the league's on the model's scale, as on Trade Values: k)
        var sides = {}, k = (DP.ourPrices() || { k: 1 }).k, side = function (t) { return sides[t] = sides[t] || { items: [], m: 0, l: 0, gave: [], gm: 0, gl: 0 }; };
        assets.forEach(function (x) { var s = side(x.m.to); s.items.push(x); s.m += v(x, LS.model); s.l += k * v(x, LS.league); });
        assets.forEach(function (x) { if (!x.m.from) return; var s = side(x.m.from); s.gave.push(x); s.gm += v(x, LS.model); s.gl += k * v(x, LS.league); });
        // (what it gave itself, as the GM report cards count it: with three teams it was the average of what the other two got)
        Object.keys(sides).forEach(function (t) { if (score[t]) { score[t].n++; score[t].m += sides[t].m - sides[t].gm; score[t].l += sides[t].l - sides[t].gl; } });
        return { tr: tr, sides: sides, v: v };
      });
      // on a phone the newest trade comes first: the scoreboard is one line that opens
      var fold = DP.C.phone(), lead = Object.keys(score).map(function (t) { return score[t]; }).sort(function (a, b) { return b.m - a.m; })[0];
      h += (fold ? '<details class="card fold th-sb"><summary><h2>Trade scoreboard' + (lead ? ' <span class="small muted">' + 'led by ' + esc(U.teamName(lead.t)) + ' (' + U.sgn(lead.m, 1) + ')</span>' : '') + '</h2></summary>' : '<div class="card"><h2>Trade scoreboard</h2>') + '<div class="hint">Net value gained across all trades (value received minus value given), using today\'s projections. A ' + DP.yr(0) + ' pick is valued as the player drafted with it (an average pick in that round if nobody was).</div><div id="h-score"></div>' + (fold ? '</details>' : '</div>');
      h += '<div class="u-mt controls"><label>Team <select id="h-team"><option value="">All teams</option>' + U.teamOptions(ft) + '</select></label>' + (SE.length > 1 ? '<label>Season <select id="h-season"><option value="">All seasons</option>' + SE.map(function (x) { return '<option' + (x === fs ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select></label>' : '') +
        ui.choice('h-sort', 'Order', [['', 'Newest first'], ['big', 'Biggest first']], big ? 'big' : '') + '</div>' +
        '<p class="small muted">' + (big ? 'Biggest = the most value moved: everything all sides got, at today\'s values. ' : '') + 'The letter is got minus gave at today\'s values, as a share of the deal\'s size (2 at least): A = 40% or more ahead, B = 15%, C = about even, D = 15% behind, F = 40%.</p><div id="h-list"></div>';
      el.innerHTML = h;
      // how each team deals: picks and cap space it got minus gave, and whom it trades with most (the same count twice: none)
      var how = {}; cards.forEach(function (c) {
        c.tr.teams.forEach(function (t) { var o = how[t] = how[t] || { pk: [0, 0], cap: 0, w: {} }; c.tr.teams.forEach(function (x) { if (x !== t && c.tr.moves.some(function (m) { return (m.from === t && m.to === x) || (m.from === x && m.to === t); })) o.w[x] = (o.w[x] || 0) + 1; }); });
        c.tr.moves.forEach(function (m) { [[m.to, 0, 1], [m.from, 1, -1]].forEach(function (z) { var o = how[z[0]]; if (!o) return; if (m.kind === 'pick') o.pk[z[1]]++; else if (m.kind === 'cap') o.cap += z[2] * (m.amt || 0); }); });
      });
      var hw = function (t) { return how[t] || { pk: [0, 0], cap: 0, w: {} }; }, pal = function (t) { var w = hw(t).w, L = Object.keys(w).sort(function (a, b) { return w[b] - w[a]; }); return L.length && w[L[0]] > 1 && w[L[0]] !== w[L[1]] ? { t: L[0], n: w[L[0]] } : null; };
      ui.table(U.qs('#h-score', el), {
        rows: Object.keys(score).map(function (t) { return score[t]; }), sort: 'm',
        rowCls: function (r) { return r.t === me ? 'mine' : ''; },
        cols: [{ k: 't', l: 'Team', v: function (r) { return U.teamName(r.t); }, f: function (r) { return U.teamChip(r.t, { b: 1 }); } }, { k: 'n', l: 'Trades', cls: 'num' },
          { k: 'm', l: 'Net (model)', cls: 'num', v: function (r) { return r.m; }, f: function (r) { return ui.delta(r.m, 1); } }, { k: 'l', l: 'Net (our trades)', cls: 'num', v: function (r) { return r.l; }, f: function (r) { return ui.delta(r.l, 1); } },
          { k: 'pk', l: 'Picks', cls: 'num', title: 'Draft picks it got minus the ones it gave, in all its trades', v: function (r) { var p = hw(r.t).pk; return p[0] - p[1]; }, f: function (r) { var p = hw(r.t).pk, d = p[0] - p[1]; return p[0] + p[1] ? '<span title="got ' + p[0] + ', gave ' + p[1] + '">' + (d ? U.sgn(d, 0) : '0') + '</span>' : '–'; } },
          { k: 'cap', l: 'Cap space', cls: 'num', title: 'Cap space it got minus what it gave, in all its trades', v: function (r) { return hw(r.t).cap; }, f: function (r) { var c = hw(r.t).cap; return Math.abs(c) < 0.005 ? '–' : (c > 0 ? '+' : '') + U.m(c); } },
          { k: 'pal', l: 'Most with', title: 'The team it has traded with most, two trades or more', v: function (r) { var x = pal(r.t); return x ? x.n : 0; }, f: function (r) { var x = pal(r.t); return x ? U.teamChip(x.t, { b: 1 }) + ' <span class="muted">' + x.n + '</span>' : '–'; } }]
      });
      // a letter per side: net value today (received minus given, model lens) as a share of the deal's size (the average
      // value a side gave up); +40% or more A, +15% B, within 15% C, -15% D, -40% or worse F
      DP.tradeGrades = function (c) {
        var ts = Object.keys(c.sides), out = {}, size = Math.max(2, DP.E.sum(ts.map(function (t) { return c.sides[t].gm; })) / ts.length);
        ts.forEach(function (t) { var net = c.sides[t].m - c.sides[t].gm, r = net / size; out[t] = { net: net, r: r, l: r >= 0.4 ? 'A' : r >= 0.15 ? 'B' : r > -0.15 ? 'C' : r > -0.4 ? 'D' : 'F' }; });
        return out;
      };
      var list = cards.filter(function (c) { return (!ft || c.tr.teams.indexOf(ft) >= 0) && (!fs || c.tr.season === fs); }), moved = function (c) { return E.sum(Object.keys(c.sides).map(function (t) { return c.sides[t].m; })); };
      if (big) list.sort(function (a, b) { return moved(b) - moved(a); });
      var card = function (c) {
        var tr = c.tr, ts = Object.keys(c.sides);
        var two = ts.length === 2, grade = DP.tradeGrades ? DP.tradeGrades(c) : {};
        return '<div class="u-mb card"><h3>' + esc(U.moveDate(tr)) + ', ' + esc(U.moveDay(tr).slice(0, 4)) + ' <span class="faint small">' + esc(tr.season) + (tr.obj ? ' · ' + tr.obj + ' objection' + (tr.obj > 1 ? 's' : '') : '') + (big ? ' · <span class="nw">value moved <b class="num">' + U.fmt(moved(c), 1) + '</b></span>' : '') + '</span></h3><div class="grid" style="grid-template-columns:repeat(' + ts.length + ',minmax(0,1fr))">' +
          ts.map(function (t) {
            var s = c.sides[t], net = +U.fmt(s.m, 1) - +U.fmt(s.gm, 1);   // (of the two numbers as shown: 2.6 - 21.1 read -18.4)
            return '<div class="tradecol"><h3 class="small th-h">' + U.teamBadge(t) + ' <span>' + esc(U.teamName(t)) + ' received</span> ' + (grade[t] ? '<span class="u-right" title="Net ' + U.sgn(net, 1) + ' in dynasty value today (the site\'s model), ' + U.sgn(grade[t].r * 100, 0) + '% of the deal\'s size">' + DP.gradeChip(grade[t].l) + '</span>' : '') + '</h3>' +
              '<div class="small th-net">Got <b>' + U.fmt(s.m, 1) + '</b>, gave <b>' + U.fmt(s.gm, 1) + '</b>: ' + ui.delta(net, 1) + '</div>' + s.items.map(function (x) {
              var a = x.a, val = c.v(x, DP.E.LENS_MODEL), frm = ts.length > 2 && x.m.from ? 'from ' + U.teamName(x.m.from) : '';
              var now = a.kind === 'player' ? (a.p.gm === t ? '' : a.p.gm ? 'now ' + U.teamName(a.p.gm) : 'now a free agent') : '';
              var sub = function (bits) { bits = bits.filter(Boolean); return bits.length ? ' <span class="faint small">' + esc(bits.join(' · ')) + '</span>' : ''; };
              var name = a.kind === 'player' ? ui.plink(a.p) + sub([frm, now]) : a.kind === 'pick' ? esc(U.fxLabel(x.m.label)) + sub([frm]) : a.kind === 'usedpick' ? esc(U.fxLabel(x.m.label)) + (a.dp ? ' → ' + ui.plink(a.dp) + sub([frm, a.dp.gm === t ? '' : a.dp.gm ? 'now ' + U.teamName(a.dp.gm) : 'now a free agent']) : sub([frm, 'used'])) : a.kind === 'cap' ? '<span class="pos">$</span> Cap space ' + U.m(a.amt) + sub([frm, tr.season === DP.meta.season ? DP.sy(0) + ' cap' : 'that season\'s cap']) : esc(U.fxLabel(x.m.label)) + sub([frm, 'no longer in data']);
              return '<div class="pl"><span>' + name + '</span><span class="u-right num">' + U.fmt(val, 1) + '</span></div>';
            }).join('') +
              // with three teams nobody's list is what another one gave
              (ts.length > 2 && s.gave.length ? '<div class="u-mts small"><span class="muted">Gave</span> ' + s.gave.map(function (x) { return thing(x.m) + ' <span class="faint">' + U.fmt(c.v(x, DP.E.LENS_MODEL), 1) + '</span>'; }).join(', ') + '</div>' : '') +
              (two ? '' : '<div class="u-mts small muted">At our own trades\' prices: got <b>' + U.fmt(s.l, 1) + '</b>, gave <b>' + U.fmt(s.gl, 1) + '</b></div>') + '</div>';
          }).join('') + '</div>' +
          // (between two teams one side's numbers are the other's turned round: once)
          (two ? '<div class="u-mts small muted">At our own trades\' prices: ' + esc(U.teamName(ts[0])) + ' got <b>' + U.fmt(c.sides[ts[0]].l, 1) + '</b>, gave <b>' + U.fmt(c.sides[ts[0]].gl, 1) + '</b></div>' : '') + DP.lensNote(ts.map(function (t) { return c.sides[t]; })) + '<div class="small h-since" data-since="' + T.indexOf(tr) + '"></div>' + became(tr) + '</div>';
      };
      var top = one && cards.filter(function (c) { return DP.tradeKey(c.tr) === one; })[0];
      // (a link made before the night's build: a trade seen live late in the evening is dated the next day in the log)
      if (one && !top) top = cards.filter(function (c) { return Math.abs(Date.parse(c.tr.date) - Date.parse(one.slice(0, 10))) <= 2 * 864e5 && one.slice(11) === c.tr.teams.slice().sort().join('-'); })[0];
      if (top) list = list.filter(function (c) { return c !== top; });
      if (one) U.qs('.page-head', el).insertAdjacentHTML('afterend', top ? '<div id="h-one">' + card(top) + '</div><h2 class="u-mt">All trades</h2>' : '<div class="callout warn">That trade isn\'t in the log any more. All the others are below.</div>');
      var first = DP.C.phone() ? 3 : 6;   // the newest six (three on a phone); the rest are drawn when they're asked for (the list ran 20 screens on a phone)
      U.qs('#h-list', el).innerHTML = list.slice(0, first).map(card).join('') || '<p class="muted">No ' + (top ? 'other ' : '') + 'trades' + (ft ? ' for this team' : '') + (fs ? ' in ' + esc(fs) : '') + '.</p>';
      if (list.length > first) {
        var nOld = list.length - first, hl = U.qs('#h-list', el);
        hl.insertAdjacentHTML('afterend', '<p><button type="button" class="btn" id="h-more">Show ' + nOld + (big ? ' smaller' : ' older') + ' trade' + (nOld === 1 ? '' : 's') + '</button></p>');
        U.qs('#h-more', el).addEventListener('click', function () { hl.insertAdjacentHTML('beforeend', list.slice(first).map(card).join('')); this.parentNode.remove(); if (since) since(); });
      }
      // (a trade opened from the feed stays on top while the list under it is narrowed)
      var pick = function (k) { return function (e) { var o = { trade: one || undefined, team: ft || undefined, season: fs || undefined, sort: big ? 'big' : undefined }; o[k] = e.target.value || undefined; DP.go('history', null, o); }; };
      U.qs('#h-team', el).addEventListener('change', pick('team')); if (SE.length > 1) U.qs('#h-season', el).addEventListener('change', pick('season')); U.qs('#h-sort', el).addEventListener('change', pick('sort'));
      // since the trade: each side's players, valued the night of the trade vs tonight (Market Movers history)
      var since = null;
      if (DP.loadValues && DP.valueAt) DP.loadValues(function (V) {
        if (!V) return;
        since = function () { U.qsa('[data-since]:empty', el).forEach(function (box) {
          var c = cards[+box.dataset.since]; if (!c || c.tr.date < V.dates[0] || c.tr.date >= V.dates[V.dates.length - 1]) return;   // (made today: nothing since)
          var n = V.dates.length - 1, parts = Object.keys(c.sides).map(function (t) {
            var v0 = 0, v1 = 0, k = 0;
            c.sides[t].items.forEach(function (x) {
              if (x.a.kind !== 'player') return;
              var o = V.p[x.a.p.id], a = DP.valueAt(x.a.p.id, c.tr.date); if (!o || a === null || o.v[n] === null) return;
              v0 += a; v1 += DP.valueNow(x.a.p.id); k++;
            });
            return k ? { t: t, v0: v0, v1: v1 } : null;
          }).filter(Boolean);
          if (!parts.length) return;
          box.innerHTML = '<b>Since the trade</b> (players received, value that night → tonight): ' + parts.map(function (x) { return U.teamLabel(x.t) + ' ' + U.fmt(x.v0, 1) + ' → ' + U.fmt(x.v1, 1) + ' (' + ui.delta(x.v1 - x.v0, 1) + ')'; }).join(' · ') + ' <a href="#/movers?w=s">What moved</a>';
        }); }; since();
      });
    }
  };

  // ------------------------------------------------------------ Draft Picks
  DP.pages.picks = {
    title: 'Draft Picks',
    render: function (el) {
      var E = DP.E, me = DP.state.team, P = (DP.league.picks || []).filter(function (p) { return p.year > DP.E.Y0; });
      if (!P.length) { el.innerHTML = '<div class="page-head"><h1>' + ui.icon('picks') + 'League Draft Picks</h1></div><div class="callout warn">The list of draft picks isn\'t in the data right now.</div>'; return; }
      var years = U.uniq(P.map(function (p) { return p.year; })).sort(), rds = U.uniq(P.map(function (p) { return p.round; })).sort(), curve = E.pickCurve();
      var h = '<div class="page-head"><h1>' + ui.icon('picks') + 'Draft Picks</h1><p class="sub">Who picks where, who owns every pick through ' + years[years.length - 1] + ', and what they are worth. ' + (DP.league.rounds || 3) + ' rounds, worst team first, the champion last. Owners come from Fantrax every night.</p></div>';
      if (me && DP.picksSummary) h += '<div class="u-mb callout"><b>' + esc(U.teamName(me)) + '</b>' + DP.picksSummary(me, true) + '</div>';
      if (DP.pickRaceHtml && DP.early(0)) h += '<div class="u-mb card" id="p-race"><h2>Who gets the top picks in ' + DP.yr(1) + '?</h2>' + DP.earlyHtml(0, me) + '<p class="small muted">Until then every pick counts as one in the middle of its round.</p></div>';
      else if (DP.pickRaceHtml) h += '<div class="u-mb card" id="p-race"><h2>Who gets the top picks in ' + DP.yr(1) + '?</h2><div class="hint">Every team\'s chance at each first-round pick, from the season simulation. ' + (E.poSeeds() ? 'The teams that missed the playoffs pick first, worst record on top; then the playoff teams, in the order they go out. The champion picks last.' : 'Every loss moves a team up.') + '</div><div class="p-race" style="min-height:' + (E.teams.length * 38 + 60) + 'px">' + DP.simWait() + '</div></div>';
      h += '<div class="grid g2"><div class="card span2" id="p-own" data-fold="All ' + E.teams.length + ' teams, every round; traded picks marked"><h2>Who owns each team\'s pick</h2><div class="hint">Rows = original team. A highlighted cell = traded; it shows the current owner. Hover or tap a cell for its value.</div><div class="tbl-wrap"><table class="t"><thead><tr><th>Original team</th>' + years.map(function (y) { return rds.map(function (r) { return '<th class="num">' + y + ' R' + r + '</th>'; }).join(''); }).join('') + '</tr></thead><tbody>';
      E.teams.forEach(function (t) {
        h += '<tr class="' + (t === me ? 'mine' : '') + '"><td>' + U.teamChip(t, { b: 1 }) + '</td>';
        years.forEach(function (y) {
          rds.forEach(function (r) {
            var pk = P.find(function (p) { return p.year === y && p.round === r && p.orig === t; });
            if (!pk) { h += '<td class="num faint">–</td>'; return; }   // (one Fantrax left out took the whole page down)
            var moved = pk.owner !== t, v = E.pickValue(pk);
            h += '<td class="num" style="' + (moved ? 'background:var(--warn-bg)' : '') + '" data-tip="' + esc('<div class="tv">' + U.fmt(v, 2) + ' value</div><div class="tl">' + y + ' R' + r + ' of ' + U.teamName(t) + ' · ~#' + E.pickOverall(pk) + ' · owner ' + U.teamName(pk.owner) + '</div>') + '">' + (moved ? U.teamLabel(pk.owner) : '<span class="faint">own</span>') + '</td>';
          });
        });
        h += '</tr>';
      });
      h += '</tbody></table></div></div>';
      h += '<div class="card span2" data-fold="How many picks each team has and what they add up to"><h2>Pick inventory & value</h2><div class="hint">Value = expected dynasty value of the prospect taken at the projected slot (the ' + E.curveYear() + ' league draft sets the curve), discounted per year out. ' + (DP.early(0) ? '' : DP.yr(1) + ' slots come from the season simulation.') + '</div><div id="p-inv"></div></div>';
      h += '<details class="card fold span2" id="p-curve"><summary><h2>Pick value curve <span class="small muted">what each spot from 1 to ' + curve.length + ' is worth</span></h2></summary><div class="hint">Model value by overall pick (1–' + curve.length + '), ' + DP.yr(1) + ' draft. The first ~8 picks carry most of the value in this format.</div>' +
        C.lines(curve.map(function (_, i) { return String(i + 1); }), [{ name: 'Value', values: curve.map(function (v) { return +v.toFixed(2); }), area: true }], { width: C.full(), height: 200, maxLabels: 14, title: 'Pick value curve' }) + '</details></div>';
      el.innerHTML = h;
      var rc = U.qs('.p-race', el);
      if (rc) DP.getSim(function (sim) { if (!document.body.contains(rc)) return; rc.innerHTML = DP.pickRaceHtml(sim); rc.style.minHeight = ''; });
      var inv = E.teams.map(function (t) {
        var own = E.picksOf(t);
        return { t: t, n: own.length, r1: own.filter(function (p) { return p.round === 1; }).length, v: E.sum(own.map(function (p) { return E.pickValue(p); })), list: own };
      });
      ui.table(U.qs('#p-inv', el), {
        rows: inv, sort: 'v', rowCls: function (r) { return r.t === me ? 'mine' : ''; },
        cols: [{ k: 't', l: 'Team', v: function (r) { return U.teamName(r.t); }, f: function (r) { return U.teamChip(r.t, { b: 1 }); } }, { k: 'n', l: 'Picks', cls: 'num' }, { k: 'r1', l: '1sts', cls: 'num' },
          { k: 'v', l: 'Total value', cls: 'num', v: function (r) { return r.v; }, f: function (r) { return U.fmt(r.v, 1); } },
          { k: 'list', l: 'Picks owned', cls: 'cw-l nw-ph', v: null, f: function (r) { return '<span class="small">' + r.list.map(function (p) { return esc(E.pickLabel(p)).replace(/^\d+ R\d+/, '<span class="nw">$&</span>'); }).join(', ') + '</span>'; } }]
      });
    }
  };
})();
