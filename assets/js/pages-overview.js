/* Dynasty Puck HQ - Dashboard and Team Hub. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, C = DP.C;
  DP.pages = DP.pages || {};

  // ------------------------------------------------------------ shared: Monte Carlo cache (async)
  DP.simCache = null;
  // the playoff round being played: {wi, key, pairs [[higher seed, lower seed]]}, null when there is none (or no score yet)
  DP.liveRound = function () {
    var E = DP.E, sc = DP.league.score, wi = sc && sc.teams && !sc.test ? sc.week - 1 : -1;
    if (wi < E.REG_WEEKS || !DP.liveOdds || E.poWeeks()[wi]) return null;
    var pr = E.poPairs(wi); return pr ? { wi: wi, key: E.version + '|' + sc.week + '|' + sc.asOf, pairs: pr } : null;
  };
  // title odds during such a round start from its live score: the season simulation only knows last night's projection of the
  // whole week, so a team 1-10 down was still the title favorite, beside a bracket that gave it 22% to go through
  var RD = null, rdWait = null;
  function roundSim(R, cb) {
    if (RD && RD.key === R.key) return cb(RD.res);
    if (rdWait && rdWait.key === R.key) { rdWait.cbs.push(cb); return; }
    var w = rdWait = { key: R.key, cbs: [cb] }, E = DP.E, p = {};
    U.inTurns(R.pairs, function (m) { var o = DP.liveOdds(m[0], m[1]); if (o) p[m[0] + '|' + m[1]] = 1 - o.loss; }, function () {   // level goes to the higher seed
      E.simSeason({ n: 1500, stakes: false, round: { wi: R.wi, p: p }, then: function (res) {
        RD = { key: w.key, res: res, round: { wi: R.wi, p: p } }; if (rdWait === w) rdWait = null;
        w.cbs.forEach(function (f) { f(res); });
      } });
    });
  }
  // the same for a run of one's own (the Season Sim's button), once getSim has worked the round out
  DP.roundOpt = function () { var R = DP.liveRound(); return R && RD && RD.key === R.key ? RD.round : null; };
  DP.getSim = function (cb, n) {
    var E = DP.E, R = DP.liveRound(); if (R) return roundSim(R, cb);
    if (DP.simCache && DP.simCache.v === E.version && DP.simCache.n >= (n || 1500)) return cb(DP.simCache.res);
    if ((n || 1500) <= 1500 && E._bsim && E._bsim.v === E.version) return cb(E.baseSim());
    setTimeout(function () {
      var res = (n || 1500) <= 1500 ? E.baseSim() : E.simSeason({ n: n });
      DP.simCache = { v: E.version, n: n || 1500, res: res };
      cb(res);
    }, 20);
  };

  // team summaries (payroll, DV, prospects, age) - cached per engine version
  // a recommended starter in a Fantrax Minors slot has to be moved up first, and an MNR player on the active roster when
  // he graduates can't go back down (eighth HQ usability test: "start Gridin" with neither said on the Dashboard or Scouting)
  DP.gradText = function (g) {
    var E = DP.E;
    return g.cgp + '/' + g.thr + ' career GP' + (g.status === 'graduated' ? ', already past the threshold' : g.status === 'projected' ? ', projected to graduate week ' + E.weeks[g.week].n : g.status === 'stays MNR' ? ', not projected to graduate this season' : ', no NHL games projected');
  };
  // this season's dead cap in a stat tile: " · incl. $1.40M dead cap (Olivier)" (it was only a color in the cap chart. HQ usability test 10)
  DP.deadNote = function (team) {
    var E = DP.E, ps = E.penaltiesOf(team).filter(function (d) { return (d.amt[0] || 0) > 0.0005; }); if (!ps.length) return '';
    var tot = E.sum(ps.map(function (d) { return d.amt[0]; })), nm = ps.map(function (d) { return String(d.n || '').split(' ').slice(-1)[0]; });
    return ' · incl. ' + U.m(tot) + ' dead cap (' + (nm.length > 2 ? nm.slice(0, 2).join(', ') + ' +' + (nm.length - 2) : nm.join(', ')) + ')';
  };
  // a team's league draft picks in words: the ones it owns by year (whose they were, when not its own) and its own picks
  // traded away. The picks grid shows one year on a phone and the Team Hub had none (HQ usability test 10)
  DP.picksSummary = function (t) {
    var P = ((DP.league || {}).picks || []).filter(function (p) { return p.year > DP.E.Y0; });
    var yrs = U.uniq(P.map(function (p) { return p.year; })).sort(), byR = function (a, b) { return a.round - b.round; };
    var own = yrs.map(function (y) {
      var l = P.filter(function (p) { return p.year === y && p.owner === t; }).sort(byR);
      return '<b>' + y + '</b> ' + (l.length ? l.map(function (p) { return 'R' + p.round + (p.orig !== t ? ' (from ' + esc(U.teamName(p.orig)) + ')' : ''); }).join(', ') : 'none');
    });
    var gone = P.filter(function (p) { return p.orig === t && p.owner !== t; }).sort(function (a, b) { return a.year - b.year || a.round - b.round; })
      .map(function (p) { return p.year + ' R' + p.round + ' to ' + esc(U.teamName(p.owner)); });
    return '<p class="small"><b>Draft picks owned:</b> ' + own.join(' · ') + (gone.length ? '<br><b>Own picks traded away:</b> ' + gone.join(' · ') : '') + ' <a href="#/picks">All picks →</a></p>';
  };
  DP.minorsNote = function (ps) {
    var m = (ps || []).filter(function (p) { return p && p.fs === 'M'; }); if (!m.length) return '';
    var mnr = m.filter(function (p) { return p.ct === 'MNR'; }).length;
    // a player already past the line stays on the active roster for good once moved up (tenth HQ usability test: the
    // note warned only about graduating later)
    var done = m.filter(function (p) { return p.ct === 'MNR' && DP.E.graduation(p).status === 'graduated'; });
    return m.map(function (p) { return esc(p.n) + (p.ct === 'MNR' ? ' (' + DP.gradText(DP.E.graduation(p)) + ')' : ''); }).join(', ') + (m.length > 1 ? ' are' : ' is') + ' in a Minors slot: move ' + (m.length > 1 ? 'them' : 'him') + ' up in Fantrax first.' +
      (done.length ? ' ' + done.map(function (p) { return esc(p.n); }).join(' and ') + (done.length > 1 ? ' have' : ' has') + ' already graduated, so once moved up ' + (done.length > 1 ? 'they stay' : 'he stays') + ' on the active roster for good (no going back to the minors).' : '') +
      (mnr > done.length ? ' A player on the active roster when he graduates can\'t be moved back down to the minors.' : '');
  };
  // one way to free an Active/Bench spot (E.roomMoves), in words: "Lindholm to IR", "drop Norris ($1.40M dead cap, 1 season)"
  DP.roomMoveText = function (x, html) {
    var E = DP.E, nm = html ? ui.plink(x.p) : esc(x.p.n), dc = E.deadCap(x.p).filter(function (v) { return v > 0; });
    // a day-to-day listing that the model still counts out for the week: whether Fantrax takes him in IR depends on the
    // league's IR settings, so the line says so
    if (x.how === 'IR') return nm + ' to IR' + (x.p.inj && !/OUT|IR|Injured/i.test(x.p.inj[0]) ? ' (listed ' + esc(x.p.inj[0]) + ': if Fantrax lets him into an IR slot)' : '');
    if (x.how === 'minors') return nm + ' to a Minors slot';
    return 'drop ' + nm + ' (' + (dc.length ? U.m(E.sum(dc)) + ' dead cap' + (dc.length > 1 ? ' over ' + dc.length + ' seasons' : '') : x.p.ct + ' contract, no dead cap') + ')';
  };
  // the roster-room line for a lineup check whose call-ups go past the Active + Bench limit (tenth HQ usability test:
  // "4 changes" that made it 25 of 23 with 5 on a 3-man bench, the 2 moves to make room never named)
  DP.roomText = function (chk, html) {
    var R = chk && chk.room; if (!R) return '';
    var E = DP.E, up = chk.start.filter(function (x) { return x.p.fs === 'M' || x.p.fs === 'IR'; }).map(function (x) { return html ? ui.plink(x.p) : esc(x.p.n); });
    var cap = chk.irCap ? chk.irCap.space : E.teamCap(chk.room.team || DP.state.team)[0].space;
    var after = cap + E.sum(R.moves.map(function (x) { return x.how === 'minors' ? 0 : x.free; }));
    // no call-ups: the roster itself is over the limit
    return (up.length ? 'Calling up ' + up.join(' and ') + ' puts ' + (R.now + R.up) + ' players on your Active + Bench' : 'Your Active + Bench holds ' + R.now + ' players') + ' (max ' + R.lim + '), so ' + R.over + ' more ' + (R.over > 1 ? 'have' : 'has') + ' to go: ' +
      R.moves.map(function (x) { return DP.roomMoveText(x, html); }).join(', ') + (R.short ? ' (and ' + R.short + ' more with no free option)' : '') + '. ' + DP.sy(0) + ' cap space after all of it: ' + U.m(after) + '. ' +
      (R.alt.length ? 'Other options: ' + R.alt.map(function (x) { return DP.roomMoveText(x, html); }).join(', ') + '. ' : '') +
      (up.length ? 'Without calling anyone up, the best lineup projects ' + U.fmt(R.eStay, 1) + ' expected cats (vs ' + U.fmt(chk.eOpt, 1) + ').' : '');
  };
  // a team's place in the real standings, the same on every page: by category win %, exact ties in Fantrax's order (two
  // teams at 87-75-18 were both "7th" on Home and their Team Hubs, 7th and 8th on every other page)
  DP.standPlace = function (t) {
    var act = DP.E.actual(); if (!act || act.odd || !act.rec[t]) return null;
    var pct = function (r) { return (r.W + r.T / 2) / Math.max(1, r.W + r.L + r.T); };
    return 1 + act.list.slice().sort(function (x, y) { return pct(y) - pct(x); }).map(function (r) { return r.t; }).indexOf(t);
  };
  // the standings with the week that isn't in them yet: each team's official record plus its matchup's score as it stands on the
  // Live Scoreboard (Fantrax and the nightly refresh file a week hours after its last game: on Sunday night every page still
  // showed the old record). {wk, final, rec: {team: {W, L, T, pct, place, was, wk: [W, L, T] of the week}}}, or null when there is
  // no such week: nothing played yet, a playoff week, estimated lineups (U.scEstText: they never count), or it is in already. A category both teams lose (goalie minimum) is a loss each
  DP.withWeek = function () {
    var E = DP.E, sc = DP.league.score, act = E.actual(), w = sc && sc.week ? E.weeks[sc.week - 1] : null; if (!act || act.odd || !sc || !sc.teams || sc.est || !w || w.po || sc.week !== act.done + 1 || !DP.liveNow) return null;
    var k = [sc.asOf, sc.week, sc.final, act.done, E.version].join('|'), c = DP.withWeek; if (c.k === k) return c.v;
    var rec = {}, played = false, G = E.weekGames(sc.week);
    G.forEach(function (g) {
      var o = DP.liveNow(g[2], g[1]), ls = o ? E.liveScore(o) : null; if (!ls) return; if (ls[0] + ls[1]) played = true;
      [[g[2], ls[0]], [g[1], ls[1]]].forEach(function (x) { var a = act.rec[x[0]], s = [x[1], E.NC - x[1] - ls[2], ls[2]]; if (a) rec[x[0]] = { W: a.W + s[0], L: a.L + s[1], T: a.T + s[2], wk: s, was: DP.standPlace(x[0]) }; });
    });
    var L = act.list.map(function (r) { return r.t; }).filter(function (t) { return rec[t]; });
    L.forEach(function (t) { var r = rec[t]; r.pct = (r.W + r.T / 2) / (r.W + r.L + r.T); });
    L.sort(function (x, y) { return rec[y].pct - rec[x].pct || rec[x].was - rec[y].was; }).forEach(function (t, i) { rec[t].place = i + 1; });
    c.k = k; return (c.v = played && L.length === E.teams.length ? { wk: sc.week, final: !!sc.final, rec: rec } : null);
  };
  // "with week 13: 118-86-21, 3rd", once the week is over and until the standings have it
  DP.withWeekText = function (t) { var X = DP.withWeek(), r = X && X.final ? X.rec[t] : null; return r ? 'with week ' + X.wk + ': <b class="num">' + r.W + '-' + r.L + '-' + r.T + '</b>, ' + U.ord(r.place) : ''; };
  // a team's weakest / strongest categories, the same on every page (Team Hub, Trade Deadline): by projected rank of 14,
  // only from the bottom / top half, closer calls by z-score (eighth usability test: the Hub sorted by z, the Deadline by
  // rank, and they named different categories)
  DP.weakCats = function (s, k) {
    var half = DP.E.teams.length / 2;
    return DP.E.CATS.map(function (c, i) { return i; }).filter(function (c) { return s.rank[c] > half; }).sort(function (a, b) { return s.rank[b] - s.rank[a] || s.z[a] - s.z[b]; }).slice(0, k);
  };
  DP.strongCats = function (s, k) {
    var half = DP.E.teams.length / 2;
    return DP.E.CATS.map(function (c, i) { return i; }).filter(function (c) { return s.rank[c] <= half; }).sort(function (a, b) { return s.rank[a] - s.rank[b] || s.z[b] - s.z[a]; }).slice(0, k);
  };
  DP.teamSummary = function () {
    var E = DP.E;
    if (DP._ts && DP._ts.v === E.version) return DP._ts.d;
    var cats = E.teamCats(), out = {};
    E.teams.forEach(function (t) {
      var ros = E.rosters[t], cap = E.teamCap(t);
      var wk = DP.planWeek ? DP.planWeek() - 1 : 0, lu = (E.baseline[t][wk] || E.baseline[t][0]).lu, starters = lu.F.concat(lu.D, lu.G).map(function (x) { return x.p; });
      var mnr = ros.filter(function (p) { return p.ct === 'MNR'; });
      out[t] = {
        t: t, n: ros.length, pay: cap[0].total, space: cap[0].space, ir: cap[0].ir, nIR: cap[0].irP.length, cap: cap,
        // every contract counts as it is, bad ones included (they carry dead cap if dropped), as on Contention Windows
        // and Market Movers (sixth HQ usability test: negatives counted as zero here moved some teams up a place)
        dv: E.sum(ros.map(function (p) { return p.DV || 0; })),
        war: E.sum(starters.map(function (p) { return p.WAR; })),
        pros: E.sum(mnr.map(function (p) { return Math.max(0, p.DV); })), nMnr: mnr.length,
        age: E.sum(starters.map(function (p) { return p.age || 27; })) / Math.max(1, starters.length),
        cats: cats.avg[t], rank: cats.rank[t], z: cats.z[t]
      };
    });
    var st = {}; E.expStandings.forEach(function (r) { st[r.t] = r; });
    E.teams.forEach(function (t) { out[t].exp = st[t]; });
    // power score: 55% this season (expected cat win%), 35% dynasty value, 10% prospect pool (z-scores)
    var z = function (k) {
      var vals = E.teams.map(function (t) { return k === 'pct' ? out[t].exp.pct : out[t][k]; });
      var m = E.sum(vals) / vals.length, sd = Math.sqrt(E.sum(vals.map(function (v) { return (v - m) * (v - m); })) / vals.length) || 1;
      E.teams.forEach(function (t, i) { out[t]['z_' + k] = (vals[i] - m) / sd; });
    };
    ['pct', 'dv', 'pros'].forEach(z);
    E.teams.forEach(function (t) { var o = out[t]; o.power = 0.55 * o.z_pct + 0.35 * o.z_dv + 0.10 * o.z_pros; });
    var order = E.teams.slice().sort(function (a, b) { return out[b].power - out[a].power; });
    order.forEach(function (t, i) { out[t].prank = i + 1; });
    var pOrder = E.teams.slice().sort(function (a, b) { return out[b].pros - out[a].pros; });
    pOrder.forEach(function (t, i) { out[t].prosRank = i + 1; out[t].prosGrade = ui.gradeOf(1 - i / (E.teams.length - 1)); });
    DP._ts = { v: E.version, d: out, order: order };
    return out;
  };

  function nextMatch(team) { // the matchup your lineup changes apply to now (next lock)
    var E = DP.E, lw = E.lockWeek(); if (lw === null) return null;
    for (var n = lw + 1; n <= E.NW; n++) { var g = E.weekGames(n).filter(function (m) { return m[1] === team || m[2] === team; })[0]; if (g) return g; }
    return null;
  }

  // ------------------------------------------------------------ shared: Fantrax lineup lock + lineup check
  DP.lockText = function (wi) {
    var E = DP.E, t = E.lockTime(wi); if (!t) return '';
    var s = U.leagueTime(t, { weekday: 'short', month: 'short', day: 'numeric' });
    var ms = t - E.now(); if (ms <= 0) return 'locked ' + s;
    var d = Math.floor(ms / 864e5), hh = Math.floor(ms % 864e5 / 36e5), mm = Math.floor(ms % 36e5 / 6e4);
    return 'locks ' + s + ' (in ' + (d ? d + 'd ' + hh + 'h' : hh ? hh + 'h ' + mm + 'm' : mm + 'm') + ')';
  };
  DP.fsTag = function (p) {
    return p && p.gm && p.fs && p.fs !== 'A' ? '<span class="fs ' + p.fs + '" title="Slot in Fantrax right now' + (DP.E.offCap(p) === 'IR' ? ': off the ' + DP.sy(0) + ' cap while on IR' : DP.E.offCap(p) === 'M' && p.sal26 > 0 ? ': off the ' + DP.sy(0) + ' cap while in the minors' : '') + '">' + (DP.SLOT_NAME || {})[p.fs] + '</span>' : '';
  };
  DP.lineupCheckHtml = function (team, compact) {
    var E = DP.E, wi = E.lockWeek();
    if (wi === null) return '<p class="muted small">No lineup locks left this season.</p>';
    var S0 = DP.poStatus ? DP.poStatus(team) : null;
    if (S0 && S0.out) return '<p class="muted small">No lineups left to set: ' + esc(U.teamName(team)) + ' ' + esc(S0.text) + '.</p>';
    var chk = DP.lineupChk(team, wi), w = E.weeks[wi], lab = U.wk(w);
    var head = '<b>' + lab + '</b> ' + esc(DP.lockText(wi)) + (chk && chk.opp ? ' · vs ' + esc(U.teamName(chk.opp)) : '');
    if (!chk) return compact ? '' : '<p class="small">' + head + '</p><p class="small muted">No Fantrax lineup found for this team yet (no players in Active slots).</p>';
    var gap = chk.eOpt - chk.eSet, fine = gap < 0.05 && !chk.hurt.length && !chk.dead.length;
    // a listed injury (DTD too) shows on the suggestion, with the games the model expects him to play: the expected cats
    // already count it, but a manager deciding needs to see it (third HQ usability test: a DTD player suggested bare)
    var nm = function (x) { var p = x.p || x, g = E.games(p, wi), N = g.N || 0, m = g.m; return ui.plink(p) + DP.fsTag(p) + (p.inj ? ' ' + ui.injBadge(p) : '') + ' <span class="faint small">' + N + 'G' + (p.inj && m !== undefined && m !== null && m < N - 0.2 ? ', about ' + U.fmt(m, 1) + ' expected' : '') + '</span>'; };
    var why = function (p) { return E.injuredOut(p, wi) ? ' <span class="bad small">' + esc(p.inj[0]) + '</span>' : !E.games(p, wi).N ? ' <span class="bad small">no games</span>' : !p.r ? ' <span class="bad small">no projection</span>' : ''; };
    if (compact) {
      if (fine) return '<div class="callout good">✓ Your Fantrax lineup for ' + head + ' matches the optimal lineup (' + U.fmt(chk.eSet, 1) + ' expected cats' + (chk.start.length ? '; ' + chk.start.length + ' swap' + (chk.start.length > 1 ? 's' : '') + ' would be a wash' : '') + ').</div>';
      return '<div class="callout ' + (gap > 0.3 ? 'bad' : 'warn') + '"><b>Lineup check</b>, ' + head + ': as set in Fantrax' + esc(U.fxAsOf()) + ' you project <b>' + U.fmt(chk.eSet, 2) + '</b> cats, the best lineup <b>' + U.fmt(chk.eOpt, 2) + '</b>.' +
        (chk.start.length ? ' Start ' + chk.start.slice(0, 3).map(nm).join(', ') + (chk.start.length > 3 ? ' +' + (chk.start.length - 3) + ' more' : '') + (chk.sit.length ? ' over ' + chk.sit.slice(0, 3).map(function (x) { return ui.plink(x.p) + why(x.p); }).join(', ') + (chk.sit.length > 3 ? ' +' + (chk.sit.length - 3) + ' more' : '') : '') + '.' : '') +
        (chk.irCap && chk.irCap.space < 0 ? ' <span class="bad">Activating from IR or the minors puts you ' + U.m(-chk.irCap.space) + ' over the cap.</span>' : '') +
        (chk.room ? ' ' + DP.roomText(chk, true) : '') +
        ' <a href="#/team/' + encodeURIComponent(team) + '">Details →</a></div>';
    }
    var h = '<p class="small">' + head + '</p><div class="stats" style="margin:6px 0 10px">' +
      DP.statTile('As set in Fantrax', U.fmt(chk.eSet, 1), 'expected cats of 15') + DP.statTile('Optimal', U.fmt(chk.eOpt, 1), 'best 12F / 6D / 2G') +
      DP.statTile('Left on the table', U.fmt(Math.max(0, gap), 2), 'expected category wins') + '</div>';
    if (fine) h += '<div class="callout good">✓ Your Fantrax lineup is optimal for this week' + (chk.start.length ? ': the swaps below would be a wash (under 0.05 expected cats)' : '') + '.</div>';
    if (chk.start.length) h += '<div class="grid g2"><div><h3 class="small">Start</h3><ul class="list-plain">' + chk.start.map(function (x) { return '<li>' + ui.pos(x.p) + '<span>' + nm(x) + '</span></li>'; }).join('') + '</ul></div>' +
      '<div><h3 class="small">Sit</h3><ul class="list-plain">' + chk.sit.map(function (x) { return '<li>' + ui.pos(x.p) + '<span>' + nm(x) + (x.p.inj && E.injuredOut(x.p, wi) ? '' : why(x.p)) + '</span></li>'; }).join('') + '</ul></div></div>';   // nm has the injury badge
    if (chk.room) h += '<div class="u-mts callout warn small"><b>Roster room.</b> ' + DP.roomText(chk, true) + '</div>';
    var extra = chk.hurt.concat(chk.dead).filter(function (p, i, a) { return a.indexOf(p) === i && !chk.sit.some(function (x) { return x.p === p; }); });
    if (extra.length) h += '<p class="small warn">Active in Fantrax but not expected to play: ' + extra.map(function (p) { return ui.plink(p) + why(p); }).join(', ') + '.</p>';
    if (chk.gFailSet > 0.12) h += '<p class="small bad">Goalie minimum: your set lineup has a ' + U.odds(chk.gFailSet) + ' chance of fewer than ' + (E.RULES.goalieMinGP || 2) + ' goalie GP (optimal: ' + U.odds(chk.gFailOpt) + ').</p>';
    if (chk.irCap) h += '<p class="small ' + (chk.irCap.space < 0 ? 'bad' : 'muted') + '">Moving the suggested starters up from IR or the minors puts ' + U.m(chk.irCap.sal) + ' back on your ' + DP.sy(0) + ' cap: space drops from ' + U.m(chk.irCap.space + chk.irCap.sal) + ' to ' + U.m(chk.irCap.space) + (chk.irCap.space < 0 ? '. That doesn\'t fit, so clear room first (only Active and Bench slots count against the cap).' : ' (only Active and Bench slots count against the cap).') + '</p>';
    if (chk.gradRisk && chk.gradRisk.length) h += '<p class="small warn">Graduation watch: ' + chk.gradRisk.map(function (x) { return ui.plink(x.p) + ' (' + DP.gradText(x.g) + ')'; }).join(', ') + '. A player on your active roster when he graduates can\'t be moved back down to the minors.</p>';
    if (chk.start.some(function (x) { return x.p.fs === 'M'; })) h += '<p class="small muted">Players in Minors slots have to be moved up in Fantrax first (Active + Bench max ' + ((DP.league.fantrax && DP.league.fantrax.roster && DP.league.fantrax.roster.maxTotalPlayers) || 23) + ').</p>';
    if (DP.mycats && DP.mycats.on(team).length) h += '<p class="small">This check counts all ' + E.NC + ' categories, ' + DP.mycats.names(DP.mycats.on(team)) + ' too. The lineup without the ones you\'re giving up is on the <a href="' + U.hash('matchup', null, { w: wi + 1 }) + '">Weekly Matchup</a>.</p>';
    if (chk.opp && DP.tryLu) h += '<p class="u-mts"><a class="btn sm" href="' + U.hash('matchup', null, { view: 'try', w: wi + 1, from: 'set', team: team === DP.state.team ? '' : team }) + '">' + ui.icon('swap') + (team === DP.state.team ? 'Try your own changes' : 'Try other lineups') + '</a></p>';
    h += '<p class="small muted">Lineups ' + (DP.live.state === 'ok' ? 'as Fantrax had them at ' + esc(DP.live.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })) : 'from the nightly Fantrax sync (' + esc(U.fxText() || ((DP.league.fantrax || {}).fetched || '').slice(0, 16).replace('T', ' ') + ' UTC') + ')') + '. Opponent uses their Fantrax lineup too. Injuries from Daily Faceoff.</p>';
    return h;
  };

  // ------------------------------------------------------------ shared: traded cap space
  // 'own cap $108.0M: league $104M +$4.0M from Bethesda Bullies (Nov 12)' for a team whose cap isn't the league cap, else ''
  DP.capTradeNote = function (team) {
    var E = DP.E, adj = E.capAdj(team)[0] || 0;
    if (Math.abs(adj) < 0.001) return '';
    var mv = E.capMoves(team), sum = E.sum(mv.map(function (m) { return m.amt; }));
    // the log's own entry carries the snapshot times U.moveDate reads (E.capMoves keeps the day only)
    var logged = function (m) { return (DP.league.moves || []).filter(function (x) { return x.type === 'cap' && x.d === m.d && (x.to === team || x.from === team); })[0] || m; };
    var parts = mv.map(function (m) { return (m.amt > 0 ? '+' : '−') + U.m(Math.abs(m.amt), 1) + (m.other ? (m.amt > 0 ? ' from ' : ' to ') + esc(U.teamName(m.other)) : '') + ' (' + esc(U.moveDate(logged(m))) + ')'; });
    if (Math.abs(sum - adj) > 0.001) parts = [(adj > 0 ? '+' : '−') + U.m(Math.abs(adj), 1) + ' of traded cap space']; // the log doesn't add up to Fantrax's figure: state the figure
    return 'own cap ' + U.m(E.capOf(team, 0), 1) + ': league $' + E.capY(0) + 'M ' + parts.join(' ');
  };

  // ------------------------------------------------------------ shared: league activity (nightly Fantrax diffs + live changes)
  // who got what in a trade, one line; name(team code) = how a team is written
  DP.tradeGot = function (tr, name, link) {
    return (link ? '<a href="' + DP.tradeHref(tr) + '" title="What it is worth today">Trade</a>: ' : '<b>Trade</b>: ') + tr.teams.map(function (t) {
      var got = tr.moves.filter(function (m) { return m.to === t; });
      return name(t) + ' got ' + (got.length ? got.map(function (m) { var p = m.id && DP.E.byId[m.id]; return p ? ui.plink(p) : m.kind === 'cap' ? U.m(m.amt) + ' of cap space' : esc(U.fxLabel(m.label)); }).join(', ') : 'nothing listed');
    }).join('; ');
  };
  // a trade's own address: its date and teams (a number behind them when the same teams traded twice that day)
  DP.tradeKey = function (tr) {
    var of = function (x) { return x.date + '-' + x.teams.slice().sort().join('-'); }, k = of(tr), same = ((DP.league && DP.league.trades) || []).filter(function (x) { return of(x) === k; }), i = same.indexOf(tr);
    return k + (i > 0 ? '-' + (i + 1) : '');
  };
  DP.tradeHref = function (tr) { return U.hash('history', null, { trade: DP.tradeKey(tr) }); };
  // the trade a logged move belongs to: the same asset between the same teams within four days (as the build matches them)
  function moveTrade(m) {
    if ((m.type !== 'move' && m.type !== 'pick' && m.type !== 'cap') || !m.from || !m.to) return null;
    return (DP.league.trades || []).filter(function (tr) {
      return Math.abs(Date.parse(tr.date) - Date.parse(m.d)) <= 4 * 864e5 && tr.moves.some(function (x) {
        return x.from === m.from && x.to === m.to && (m.type === 'cap' ? x.kind === 'cap' && Math.abs(x.amt - m.amt / 1e6) < 0.0005 : m.type === 'pick' ? x.kind === 'pick' && x.year === m.year && x.round === m.round && x.orig === m.orig : x.kind === 'player' && x.id === m.id);
      });
    })[0] || null;
  }
  DP.activityHtml = function (limit) {
    var E = DP.E, L = DP.league, items = [];
    // live changes came since the nightly build's Fantrax copy: "today" only when that copy is a day old at most
    var fd = U.fxDate(), old = fd && DP.live.at && DP.live.at - fd > 1.5 * 864e5;
    (DP.live.changes || []).forEach(function (c) { items.push('<li><span class="badge good">' + (old ? 'since ' + esc(U.date(fd)) : 'today') + '</span> ' + DP.live.describe(c) + '</li>'); });
    var told = [];   // a trade is one line, not one for every player and pick in it
    (L.moves || []).slice().reverse().forEach(function (m) {
      var tr = moveTrade(m);
      if (tr) { if (told.indexOf(tr) < 0) { told.push(tr); items.push('<li><span class="faint small">' + esc(U.moveDate(m)) + '</span> ' + DP.tradeGot(tr, function (t) { return esc(U.teamName(t)); }, true) + '</li>'); } return; }
      var p = m.type === 'pick' || m.type === 'cap' ? null : E.byId[m.id], who = p ? ui.plink(p) : esc(m.n || m.id), money = m.ct === 'MNR' ? 'MNR' : esc(m.ct) + ' ' + U.m(m.sal / 1e6);
      var txt = m.type === 'cap' ? '<span class="pos">$</span> Cap space ' + U.m(m.amt / 1e6) + ': ' + (m.from && m.to ? esc(U.teamName(m.from)) + ' → ' + esc(U.teamName(m.to)) : m.to ? 'added to ' + esc(U.poss(U.teamName(m.to))) + ' cap' : 'taken off ' + esc(U.poss(U.teamName(m.from))) + ' cap')
        : m.type === 'add' ? esc(U.teamName(m.to)) + ' added ' + who + ' (' + money + ')' : m.type === 'drop' ? esc(U.teamName(m.from)) + ' dropped ' + who + (m.ct && m.ct !== 'MNR' ? ' (' + money + ')' : '')
        : m.type === 'move' || m.type === 'pick' ? (m.type === 'pick' ? esc(U.fxLabel(m.n)) : who) + ': ' + esc(U.teamName(m.from)) + ' → ' + esc(U.teamName(m.to)) : who + ' (' + esc(U.teamName(m.to)) + '): ' + esc(m.was[0]) + ' ' + U.m(m.was[1] / 1e6) + ' → ' + money;
      items.push('<li><span class="faint small">' + esc(U.moveDate(m)) + '</span> ' + txt + '</li>');
    });
    if (!items.length) return '<p class="small muted">No roster moves logged yet. From ' + esc(((L.fantrax || {}).fetched || '2026-09-26').slice(0, 10)) + ' on, every add, drop, trade and contract change in Fantrax is logged here each night (and changes since then show up live).</p>';
    return '<ul class="u-ul small">' + items.slice(0, limit || 12).join('') + '</ul>' + (items.length > (limit || 12) ? '<p class="small muted">' + (items.length - (limit || 12)) + ' older moves in the <a href="#/feed?view=moves">League Feed</a>.</p>' : '');
  };

  // ------------------------------------------------------------ Dashboard
  // its cards, in the order it has them (dash.js). "What needs me today" isn't one: it stays first
  var HOME = DP.dash.page('home', { key: 'dash', name: 'Dashboard', cards: [['week', 'Your week', 1], ['tiles', 'Your numbers', 1], ['news', 'New on the site'], ['since', 'Since your last visit'], ['board', 'Around the league'], ['activity', 'League activity']],
    first: function (me) { return me ? '“What needs me today” always stays first.' : ''; } });
  DP.pages.home = {
    title: 'Dashboard',
    render: function (el, hsh) {
      // the cards: C[key] = its HTML, in the order and with the ones left out that this reader chose (dash.js). A card that is
      // put away isn't worked out: ask on(key) before doing anything for it, here and further down
      var E = DP.E, me = DP.state.team, h = '', C = {}, pin = '', edit = !!(hsh && hsh.q.arrange), on = HOME.on;
      var dl = E.RULES.tradeDeadline ? new Date(E.RULES.tradeDeadline) : null, etDay = function (d) { return Date.parse(d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' })) / 864e5; },
        // calendar days to the deadline's day in Eastern time, as the countdown on the Trade Deadline page reads (it said 43 days
        // beside that page's 42 days 18 hours: fourth HQ usability test)
        dlDays = dl && dl > E.now() ? Math.round(etDay(dl) - etDay(E.now())) : null, days = Math.round(Date.parse(E.weeks[0].start) / 864e5 - etDay(E.now()));   // both in Eastern days, whatever the visitor's time zone
      h += '<div class="page-head"><h1>Dynasty Puck HQ</h1><p class="sub">' + esc(DP.meta.season) + ' · 14 teams · 15 weekly H2H categories · weekly lineup lock · ' +
        (days > 0 ? 'Week 1 starts ' + U.date(new Date(E.weeks[0].start + 'T12:00:00Z')) + ' (' + days + ' day' + (days === 1 ? '' : 's') + ')' : E.seasonEnd() && E.now() > E.seasonEnd() ? 'season over' : (E.weeks[E.nowWeek()] || {}).po ? U.wk(E.weeks[E.nowWeek()], 'in') + ' this week' : 'season underway') +
        (dlDays !== null ? ' · trade deadline ' + esc(E.deadlineText()) : '') + '</p></div>';
      // what this team needs from its manager now, first thing on the page (needs.js); the week panel below keeps the rest
      var needs = !me || !DP.needsCard ? '' : edit ? ' ' : DP.needsCard(me);
      var top = h; h += needs;
      // with a team picked, your week comes first and these two follow it: the tour nudge right under your team's card (until
      // the tour is opened or hidden; a new manager who picked a team first used to get only the changelog: HQ usability test
      // 10), the site news after the numbers
      var due = !!(DP.newLookDue && DP.newLookDue()), nudge = ''; if (DP.newsCard && !due && on('news')) C.news = DP.newsCard();   // due: "what's different" is on this page now (pages-tour.js)
      if (me && !due && !U.store.get('tourSeen', false)) nudge = '<div class="callout info" id="tour-nudge">New to the site or to this team? <a href="#/tour"><b>Start here</b></a>: a two-minute tour of what each page is for, then <a href="#/rules">the league rules</a> (roster slots, contract types, the cap). <button type="button" class="btn sm ghost" data-tourhide>Hide</button></div>';
      if (nudge && DP.newHere && DP.newHere()) { h = top + nudge + needs; nudge = ''; }   // the first visits on this device: before anything else (it stood three screens down on a phone)
      if (!me && !due) pin += '<div class="callout info">New here? <a href="#/tour"><b>Start here</b></a>: a two-minute tour of what the site does and when to use each page. Then pick your team at the top right.</div>';
      var sc = DP.league.score, scGames = sc && sc.week && sc.teams ? DP.E.weekGames(sc.week) : [];
      // categories each side leads right now (the scoreboard's own count) and the odds with the rest of the week simulated
      // the score is drawn at once (DP.liveNow); the win odds simulate the rest of each week 3,000 times a matchup (a
      // quarter of a second for the seven on a phone-speed CPU), so they are added a matchup per turn once the page is up
      // (od null until then), unless they are already worked out
      var wkT = function (n) { var s = DP.weekName(n - 1); return s.charAt(0).toUpperCase() + s.slice(1); };   // "Week 14", "Playoffs round 1"
      var oddsLater = [], yOdds = null, stakesLine = function () {};
      var mpText = function (g, lv) {   // the mini-board line under a matchup: categories tied, the favourite's odds; a finished playoff matchup: who goes on
        var x = lv ? lv.ls : [0, 0, E.NC], odds = lv && lv.od && !sc.final ? esc(DP.oddsText(g[1], g[2], lv.od)) : '';
        var up = sc.final && E.weeks[sc.week - 1].po ? DP.poThrough(g[1], g[2], sc.week) : null;
        return [x[2] ? x[2] + ' tied' : '', odds, up ? '<b>' + esc(U.teamName(up)) + '</b> ' + (E.champion() ? 'won the title' : 'goes through') + (x[0] === x[1] ? ' as the higher seed' : '') : ''].filter(Boolean).join(' · ') + '&nbsp;';
      };
      var liveOf = function (a, b) { var nw = DP.liveNow ? DP.liveNow(a, b) : null; return nw ? { od: nw.win === undefined ? null : nw, ls: E.liveScore(nw) } : null; };

      if (me && (on('week') || on('tiles'))) {
        var TS = DP.teamSummary(), s = TS[me], wiL = E.lockWeek();
        var act = E.actual(), arec = act && !act.odd ? act.rec[me] : null, aRank = DP.standPlace(me), PS = DP.poStatus ? DP.poStatus(me) : null, done = wiL === null || (PS && PS.out);
        var lg = scGames.filter(function (m) { return m[1] === me || m[2] === me; })[0];   // this week's matchup, once it has a score
        if (on('week')) {
          // why the odds are what they are when the goalie minimum is in doubt (fourth HQ usability test: BULLIES at 8% with
          // no reason given; Live had it)
          var gmLine = function (sc, t) {
            var w = DP.goalieWatch ? DP.goalieWatch(sc).filter(function (x) { return x.t === t && x.risk !== 'low'; })[0] : null;
            return w ? '<div class="small ' + (w.risk === 'high' ? 'bad' : 'warn') + '">' + ui.icon('net') + ' ' + w.gp + ' goalie GP so far, needs ' + w.need + ' more (' + esc(E.gMinLabel()) + ' lost if short); ' + (w.left < 0.05 ? 'no more starts projected' : 'about ' + U.fmt(w.left, 1) + ' more projected') + '</div>' : '';
          };
          var nm = nextMatch(me), opp = nm ? (nm[1] === me ? nm[2] : nm[1]) : null, pr = null;
          if (nm) {
            var probs = E.matchupProbs(E.baseline[me][nm[0] - 1], E.baseline[opp][nm[0] - 1]);
            pr = E.sum(probs.map(function (x) { return x.w + x.t / 2; }));
          }
          // this week, live
          var live = '';
          if (lg && DP.liveOdds) {
            var lo = lg[1] === me ? lg[2] : lg[1], lv = liveOf(me, lo), od = lv && lv.od, ls = lv ? lv.ls : [0, 0, E.NC], nLv = DP.scoreFeed ? DP.scoreFeed.nLive() : 0;
            yOdds = function (od) { return od && !sc.final ? '<div class="yw-bar" title="Chance to win the week (the rest of it simulated)"><span style="width:' + (od.win * 100).toFixed(0) + '%"></span></div><div class="small muted">' + DP.oddsText(me, lo, od, true) + '</div>' + gmLine(sc, me) : ''; };
            if (lv && !od && !sc.final) oddsLater.push({ a: me, b: lo, hero: 1 });
            live = '<a class="yw-live" href="#/live"><div class="yw-k">' + (nLv ? '<span class="badge bad"><span class="livedot" aria-hidden="true"></span> LIVE</span> ' : '') + wkT(sc.week) + (sc.final ? ' final' : ' so far') + U.scEst(sc) + '</div>' +
              '<div class="yw-score">' + U.teamBadge(me) + '<b class="num">' + ls[0] + '</b><span class="muted">–</span><b class="num">' + ls[1] + '</b>' + U.teamBadge(lo) + '</div>' +
              '<div class="small">vs ' + esc(U.teamName(lo)) + (ls[2] ? ' · ' + ls[2] + ' tied' : '') + '</div>' +
              '<div data-yodds>' + yOdds(od) + '</div>' +
              '<div class="yw-flow" data-ywf="' + sc.week + '|' + esc(me) + '|' + esc(lo) + '"></div><div class="small" data-stakes></div></a>';
          }
          // next lock + to-do list
          var chk = needs || wiL === null ? null : DP.lineupChk(me, wiL), todo = [];
          if (wiL !== null && !needs) {
            var wl = E.weeks[wiL], wlab = U.wk(wl);
            if (!chk) todo.push(['warn', '🔒', 'No Fantrax lineup found for ' + wlab + ' yet.', '#/team/' + encodeURIComponent(me)]);
            // swaps worth less than 0.05 expected cats are a wash, not changes (fourth HQ usability test: "3 changes worth
            // 0.0"); every change is named, three at most and then a count (the third went unnamed)
            else if (chk.start.length && chk.eOpt - chk.eSet >= 0.05) todo.push([chk.eOpt - chk.eSet > 0.3 ? 'bad' : 'warn', '🔒', wlab + ' lineup: ' + chk.start.length + ' change' + (chk.start.length > 1 ? 's' : '') + ' worth ' + U.sgn(chk.eOpt - chk.eSet, 2) + ' expected cats (' + U.fmt(chk.eSet, 2) + ' → ' + U.fmt(chk.eOpt, 2) + (chk.opp ? ' vs ' + esc(U.oppSetText()) : '') + '; start ' + chk.start.slice(0, 3).map(function (x) { return esc(x.p.n); }).join(', ') + (chk.start.length > 3 ? ' +' + (chk.start.length - 3) + ' more' : '') + ')', '#/team/' + encodeURIComponent(me)]);
            if (chk && chk.start.length && chk.eOpt - chk.eSet >= 0.05) { var mn = DP.minorsNote(chk.start.map(function (x) { return x.p; })); if (mn) todo.push(['warn', '⬆', mn, '#/team/' + encodeURIComponent(me)]); if (chk.room) todo.push(['warn', '📋', DP.roomText(chk), '#/team/' + encodeURIComponent(me)]); }
            else if (chk) todo.push(['good', '✓', wlab + ' lineup is optimal (' + U.fmt(chk.eSet, 1) + ' expected cats' + (chk.opp ? ' vs ' + esc(U.oppSetText()) : '') + (chk.start.length ? '; ' + chk.start.length + ' swap' + (chk.start.length > 1 ? 's' : '') + ' would be a wash' : '') + ')', '#/team/' + encodeURIComponent(me)]);
            if (chk && chk.irCap && chk.irCap.space < 0) todo.push(['bad', '💰', 'Activating those players puts you ' + U.m(-chk.irCap.space) + ' over the cap: clear room first', '#/team/' + encodeURIComponent(me)]);
            if (chk && chk.gFailSet > 0.12) todo.push(['bad', '🥅', wlab + ': ' + U.odds(chk.gFailSet) + ' chance of missing the ' + (E.RULES.goalieMinGP || 2) + '-goalie-GP minimum with your set lineup', '#/team/' + encodeURIComponent(me)]);
          }
          if (DP.irTodo && !needs) todo = todo.concat(DP.irTodo(me));
          if (DP.wjcTodo && !needs) { var wj = DP.wjcTodo(me); if (wj) todo.push(wj); }
          if (DP.calendarData && E.nowWeek() !== null && E.nowWeek() >= 0 && !(PS && !lg)) { // who plays today (Eastern date), during a fantasy week
            var tdt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(E.now()), tday = E.dayIndex(tdt);
            var tnt = sc && sc.live && sc.live.date === tdt ? sc.live.games : [], tdone = tnt.length > 0 && tnt.every(function (g) { return g.st === 'final'; });   // the night's games are over: nobody has one still to come
            var cal = DP.calendarData(me, E.nowWeek()), di = cal ? cal.days.indexOf(tday) : -1, st = di >= 0 ? cal.perDay[di] : 0;   // skaters, as the calendar counts them
            var stw = cal && cal.set ? 'starting skaters' : 'projected starting skaters';
            if (di >= 0 && !tdone) todo.push(['', '🌙', 'Today: ' + (st ? st + ' of your ' + stw + (st === 1 ? ' has' : ' have') + ' a game' : 'none of your ' + stw + ' has a game'), U.hash('calendar', null, { w: E.nowWeek() + 1 })]);   // this week (the calendar alone opens on the week being planned)
          }
          if (DP.pickupData && wiL !== null && E.opponent(me, wiL)) { // the best free-agent add for the next lock, when it really helps
            var pk = DP.pickupData(me, wiL, 40), top = pk && pk.rows[0];
            if (top && top.gain >= 0.15) todo.push(['', '📥', 'Best pickup for ' + (E.weeks[wiL].po ? 'the playoffs' : 'week ' + E.weeks[wiL].n) + ': ' + esc(top.p.n) + ' (' + top.g + ' games, ' + U.sgn(top.gain, 1) + ' expected cats vs ' + esc(U.teamName(pk.opp)) + (pk.punt.length ? ', without ' + DP.mycats.names(pk.punt) : '') + ')' + (top.R.over > 1 ? '. ' + top.R.over + ' players would have to go' + (top.R.up.length ? ': that lineup also calls up ' + esc(top.R.up.map(function (p) { return p.n; }).join(' and ')) : '') : '') + (top.room < 0 ? '. ' + U.m(-top.room) + ' over the cap after it' : ''), '#/pickup']);
          }
          var mine = E.rosters[me].filter(function (p) { return p.ct === 'MNR'; }).map(function (p) { return [p, E.graduation(p)]; })
            .filter(function (x) { return x[1].week !== null && x[1].week < 10; }).sort(function (a, b) { return a[1].week - b[1].week; });
          if (mine.length && !needs) todo.push(['warn', '🎓', 'Graduation watch: ' + mine.slice(0, 3).map(function (x) { return esc(x[0].n) + ' ' + x[1].cgp + '/' + x[1].thr + ' GP (~wk ' + (x[1].week + 1) + ')'; }).join(', ') + (mine.length > 3 ? ' +' + (mine.length - 3) : ''), '#/offseason']);
          if (dlDays !== null && dlDays <= 75 && !(needs && dlDays <= 14)) todo.push([dlDays <= 14 ? 'warn' : '', '⏳', (dlDays === 0 ? 'Trade deadline today' : 'Trade deadline in ' + dlDays + ' day' + (dlDays === 1 ? '' : 's')) + ' (' + esc(E.deadlineText()) + ')', '#/finder']);
          C.week = '<div class="hero yw" style="--tc:' + U.teamColor(me) + '"><div class="yw-id">' + U.teamBadge(me, 'xl') + '<div class="hero-tx"><h2>' + esc(U.teamName(me)) + '</h2>' +
            '<p class="sub">' + (arec ? '<b class="num">' + arec.W + '-' + arec.L + '-' + arec.T + '</b> · ' + U.ord(aRank) + ' of 14 · ' + (DP.withWeekText(me) ? DP.withWeekText(me) + ' · ' : '') : '') + 'dynasty power #' + s.prank + ' <span class="faint">(now + dynasty + prospects; the weekly Power Rankings go by this season\'s results)</span></p>' +
            '<p class="sub">' + (PS && (PS.out || PS.champ) ? esc(PS.text.charAt(0).toUpperCase() + PS.text.slice(1)) : wiL !== null ? ui.icon('lock') + ' ' + U.wk(E.weeks[wiL], 'sh') + ' ' + esc(DP.lockText(wiL)) + (opp ? ' · vs ' + esc(U.teamName(opp)) + (pr !== null ? ' (expected ' + U.fmt(pr, 1) + ' of 15 cats, both best lineups)' : '') : '') : 'No lineup locks left this season') + '</p></div></div>' +
            live + (todo.length ? '<ul class="yw-todo">' : '<ul class="yw-todo" hidden>') + todo.map(function (x) { return '<li class="' + x[0] + '"><a href="' + x[3] + '"><span class="ic" aria-hidden="true">' + ui.em(x[1]) + '</span><span>' + x[2] + '</span></a></li>'; }).join('') + '</ul>' +
            '<p class="yw-links small"><a href="#/team/' + encodeURIComponent(me) + '">Team Hub →</a>' + (done ? '<a href="#/playoffs">Playoff bracket</a><a href="#/records?view=review">The season in review</a><a href="#/offseason">Offseason Planner</a>' : '<a href="#/matchup">' + (E.weekGames(DP.lockWeekNo()).length ? 'Next week\'s matchup' : 'Your matchup') + '</a>') + (PS && !done ? '<a href="#/playoffs">Playoff bracket</a>' : '') + '<a href="#/weekly">Last week\'s recap</a><a href="#/fa">Best FA fits</a>' + (E.tradesClosed() ? '' : '<a href="#/finder">Trade ideas</a><a href="#/luck">Buy low / sell high</a>') + '<a href="#/alerts">Alerts</a></p></div>';
        }
        if (on('tiles')) C.tiles = '<div class="stats stats6">' +
          DP.statTile('Dynasty power', '#' + s.prank, 'now + dynasty + prospects') +
          DP.statTile(PS ? 'Final standing' : 'Projected finish', U.ord(PS ? aRank : s.exp.rank), U.wlt(PS && arec ? arec : s.exp) + ' cats') +
          (PS && (PS.out || PS.champ) ? DP.statTile('Playoffs', PS.short, PS.made ? U.ord(PS.seed) + ' seed' + (PS.by ? ' · lost to ' + U.teamName(PS.by) : '') : '8 of 14 made it')
            : PS ? '<div class="stat"><div class="l">Title odds</div><div class="v" data-sim="champ" data-t="' + esc(me) + '">…</div><div class="d">' + U.ord(PS.seed) + ' seed' + (DP.liveRound() ? ' · with the score so far' : '') + '</div></div>'
            : '<div class="stat"><div class="l">Playoff odds</div><div class="v" data-sim="po" data-t="' + esc(me) + '">…</div><div class="d">8 of 14 make it</div></div>') +
          (DP.capNextTile(me) || DP.statTile('Cap space', U.m(s.space), U.m(s.pay) + ' of ' + U.m(s.cap[0].cap, s.cap[0].adj ? 1 : 0) + (s.cap[0].adj ? ' (' + U.sm(s.cap[0].adj, 1) + ' traded)' : '') + (s.ir ? ' · IR relief ' + U.m(s.ir) : '') + DP.deadNote(s.t))) +
          DP.statTile('Dynasty value', U.fmt(s.dv, 0), U.ord(Object.keys(TS).filter(function (k) { return TS[k].dv > s.dv; }).length + 1) + ' in league · players, all seasons') +
          DP.statTile('Prospect pool', s.prosGrade, '#' + s.prosRank + ' of 14 · ' + s.nMnr + ' MNR') + '</div>';
      }
      if (!me) pin += '<div class="callout">Welcome! <button class="btn sm primary" data-act="pick-team">Pick your team</button> to get your matchup, needs and targets. Everything else works without it.</div>';
      if (DP.sinceCard && on('since')) C.since = DP.sinceCard(me);
      // every matchup this week, at a glance
      if (scGames.length && on('board')) {
        C.board = '<div class="u-mb card"><h2>' + wkT(sc.week) + (sc.final ? (scGames.length > 1 ? ' final' : ': the result') : scGames.length > 1 ? ' around the league' : '') + ' <a class="u-right btn sm" href="' + U.hash('live', null, { w: sc.week }) + '">Scoreboard →</a></h2><div class="mini-board">' + scGames.map(function (g, i) {
          var lv = liveOf(g[1], g[2]), x = lv ? lv.ls : [0, 0, E.NC], mine2 = g[1] === me || g[2] === me;
          if (lv && !lv.od && !sc.final) oddsLater.push({ a: g[1], b: g[2] });
          return '<a class="mg' + (mine2 ? ' mine' : ui.xm(i, 3)) + '" href="' + U.hash('live', null, { w: sc.week }) + '" data-mg="' + esc(g[1] + '|' + g[2]) + '">' +
            '<span class="mt' + (x[0] > x[1] ? ' lead' : '') + '">' + U.teamBadge(g[1], 'sm') + '<span class="tn">' + esc(U.teamName(g[1])) + '</span><b class="num">' + x[0] + '</b></span>' +
            '<span class="mt' + (x[1] > x[0] ? ' lead' : '') + '">' + U.teamBadge(g[2], 'sm') + '<span class="tn">' + esc(U.teamName(g[2])) + '</span><b class="num">' + x[1] + '</b></span>' +
            '<span class="mp small muted">' + mpText(g, lv) + '</span></a>';
        }).join('') + '</div>' + ui.xmore(scGames.length, 3, 'matchups') + '</div>';
      }

      if (on('activity')) C.activity = '<div class="card"><h2>League activity <a class="u-right btn sm" href="#/feed">League Feed →</a></h2><div class="hint">Adds, drops, trades and contract changes from Fantrax.' + (U.fxStale() ? ' Nothing after ' + esc(U.fxDate().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })) + ', the last time Fantrax answered, so later moves are missing for now.' : '') + '</div>' + DP.activityHtml(6) + '</div>';
      el.innerHTML = h + (edit ? HOME.edit(C, me) : HOME.html(C, me, nudge + pin)); HOME.wire(el, me);
      var tn = U.qs('[data-tourhide]', el); if (tn) tn.addEventListener('click', function () { U.store.set('tourSeen', true); var c = U.qs('#tour-nudge', el); if (c) c.remove(); });
      if (DP.fillSinceLines) DP.fillSinceLines(el, me);
      if (edit) oddsLater = [];
      // your week's card reads every matchup's odds (the goalie minimum, the stakes), so without the board they still come a
      // matchup per turn, not all at once
      else if (yOdds && !on('board') && !sc.final) scGames.forEach(function (g) { var lv = liveOf(g[1], g[2]); if (lv && !lv.od) oddsLater.push({ a: g[1], b: g[2] }); });
      // the win odds left out above: a matchup per turn, yours first (the same odds and cache as before, only later). The
      // card at the top goes last: its goalie-minimum line (DP.goalieWatch) reads every matchup's odds
      var mineFirst = function (x) { return x.hero ? 2 : x.a === me || x.b === me ? 0 : 1; };
      oddsLater.sort(function (x, y) { return mineFirst(x) - mineFirst(y); });
      var next = function () {
        var pr = oddsLater.shift(); if (!pr || !document.body.contains(el)) return;
        var od = DP.liveOdds(pr.a, pr.b), lv = od ? { od: od, ls: E.liveScore(od) } : null;
        if (pr.hero) { var yo = U.qs('[data-yodds]', el); if (yo) yo.innerHTML = yOdds(od); }
        else U.qsa('[data-mg]', el).forEach(function (a) { if (a.dataset.mg === pr.a + '|' + pr.b) U.qs('.mp', a).innerHTML = mpText([0, pr.a, pr.b], lv); });
        if (oddsLater.length) setTimeout(next, 0); else stakesLine();
      };
      if (oddsLater.length) setTimeout(next, 0);
      // what this week is worth: playoff odds if you win it vs lose it (season sim). It reads every matchup's win odds, so
      // it comes after them (the odds chain above calls it when done)
      var stb = !edit && U.qs('[data-stakes]', el);
      stakesLine = function () { if (stb && DP.stakes) DP.getSim(function (sim) {
        if (!document.body.contains(stb)) return;
        var ST = DP.stakes(sim), g = ST && ST.games.filter(function (x) { return x.a.t === me || x.b.t === me; })[0], x = g && (g.a.t === me ? g.a : g.b);
        if (x && ST.n === sc.week && x.sw >= 0.03 && x.over !== 'level') stb.innerHTML = x.over ? 'The ' + (x.over === 'won' ? 'win' : 'loss') + ' leaves you with <b class="' + (x.over === 'won' ? 'good' : 'bad') + '">' + DP.poPct(x.over === 'won' ? x.poW : x.poL) + '</b> playoff odds (a ' + (x.over === 'won' ? 'loss' : 'win') + ': ' + DP.poPct(x.over === 'won' ? x.poL : x.poW) + ')' : 'Stakes: win → <b class="good">' + DP.poPct(x.poW) + '</b> playoff odds, lose → <b class="bad">' + DP.poPct(x.poL) + '</b>';
        // the playoff tile plays this week out from the nightly whole-week projection; under it, the odds with the live score
        var pt = x && typeof x.poLive === 'number' && ST.n === sc.week ? U.qs('[data-sim=po][data-t="' + me + '"]', el) : null, ptd = pt && pt.parentNode && U.qs('.d', pt.parentNode);
        if (ptd) { ptd.textContent = DP.poPct(x.poLive) + ' with week ' + ST.n + '\'s live score'; ptd.title = 'The odds above play week ' + ST.n + ' out from the nightly whole-week projection, not the score so far. This one weights your odds if you win, tie or lose it by the live chances (Playoff Picture, This week\'s stakes).'; }
      }); };
      if (!oddsLater.length) stakesLine();
      // your matchup day by day (win chance after each day, from data/weeks/dNN.js)
      var ywf = !edit && U.qs('[data-ywf]', el);
      if (ywf && DP.loadDays && DP.matchFlow) {
        var yp = ywf.dataset.ywf.split('|');
        DP.loadDays(+yp[0], function (D) {
          if (!D || !document.body.contains(ywf)) return;
          DP.matchFlow(+yp[0], yp[1], yp[2], 600, function (F) {
            if (!F || F.pts.length < 3 || !document.body.contains(ywf)) return;
            var w = 150, hh = 34, k = F.pts.length - 1, pts = F.pts.map(function (p, i) { return [(4 + i / k * (w - 8)).toFixed(1), (3 + (1 - p.win - p.tie / 2) * (hh - 6)).toFixed(1)]; });
            ywf.innerHTML = '<svg width="' + w + '" height="' + hh + '" viewBox="0 0 ' + w + ' ' + hh + '" aria-label="Win chance after each day"><line x1="0" x2="' + w + '" y1="' + (hh / 2) + '" y2="' + (hh / 2) + '" stroke="var(--line)" stroke-dasharray="3 3"/><polyline points="' + pts.map(function (q) { return q.join(','); }).join(' ') + '" fill="none" stroke="var(--tc, var(--accent))" stroke-width="2"/>' +
              pts.map(function (q) { return '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="2.4" fill="var(--tc, var(--accent))"/>'; }).join('') + '</svg><span class="small muted">win chance day by day</span>';
          }, function () { return document.body.contains(ywf); });
        });
      }

      if (U.qs('[data-sim]', el)) DP.getSim(function (sim) {
        var by = {}; sim.forEach(function (r) { by[r.t] = r; });
        U.qsa('[data-sim=po]', el).forEach(function (n) { n.textContent = DP.poPct(by[n.dataset.t].po); });
        U.qsa('[data-sim=champ]', el).forEach(function (n) { n.textContent = DP.poPct(by[n.dataset.t].champ, 1); });
      });
    }
  };

  // ------------------------------------------------------------ Team Hub
  // four views, each with its cards in the order it has them (dash.js): one arrangement for all teams. The card's id is
  // "tj-" + its key, for a link to it (needs.js, at=). Only the open view is built, the others when their tab is opened
  var HUB = DP.dash.page('team', { key: 'dash_team', name: 'Team Hub', first: function (me) { return 'Each view has its own order, the same for every team.' + (me ? ' “What needs me today” always stays on top.' : ''); }, views: [
    ['week', 'This week', [['lineup', 'Fantrax lineup check'], ['slots', 'Roster by slot'], ['ir', 'IR slots and the cap']]],
    ['season', 'Season', [['season', 'Season so far'], ['regret', 'Lineup regrets'], ['carry', 'Category carriers'], ['cats', 'Category profile'], ['usage', 'Lineup usage by week']]],
    ['strat', 'Strategy', [['strat', 'Trade strategy'], ['cats', 'Category profile'], ['recs', 'Strengths and contract notes']]],
    ['roster', 'Roster', [['pipe', 'Age profile and pipeline'], ['radar', 'Prospect Radar'], ['roster', 'Full roster']]]
  ] });
  DP.pages.team = {
    title: 'Team Hub',
    render: function (el, hsh) {
      var E = DP.E, t = hsh.arg || DP.state.team, edit = !!hsh.q.arrange;
      if (!t || !E.rosters[t]) {
        el.innerHTML = '<div class="page-head"><h1>' + ui.icon('team') + 'Team Hub</h1></div><div class="controls"><label>Team ' + ui.teamSelect('tsel', null, 'Choose a team…') + '</label></div>' + ui.teamAsk('its lineup, needs, contracts and next matchup', true);
        U.qs('#tsel', el).addEventListener('change', function (e) { DP.go('team', e.target.value); });
        return;
      }
      var TS = DP.teamSummary(), s = TS[t], ros = E.rosters[t], h = '', wk0 = E.lockWeek() === null ? 0 : E.lockWeek();
      // once the season is over there is no lineup to set: no "This week", and what to do with the team first (the choice is kept
      // apart, so in autumn the page opens where it used to)
      var off = E.seasonOver(), VW = off ? ['strat', 'roster', 'season'].map(function (k) { return HUB.views.filter(function (v) { return v[0] === k; })[0]; }) : HUB.views;
      var TV = ui.views(VW, hsh.q.view, off ? 'teamViewOff' : 'teamView', 'Team Hub views');   // one at a time (remembered on this device): the page used to be 16 cards long
      var wait = function (say) { return edit ? '' : '<p class="small muted">' + say + '</p>'; };   // (while arranging nothing is on its way)

      // ---- the cards: CARD[key](view) = its HTML ('' when there is nothing in it now), FILL[key]() = what goes in after it is on the page
      var CARD = {
        lineup: function () { return '<div class="card span2" id="tj-lineup"><h2>Fantrax lineup check</h2><div class="hint">The lineup set in Fantrax (Active slots) ' + (U.fxStale() ? esc(U.fxAsOf().trim().slice(1, -1)) + ',' : 'right now') + ' against the optimal weekly-lock lineup, for the next lock.</div>' + DP.lineupCheckHtml(t) + '</div>'; },
        season: function () { return '<div class="card span2" id="tj-season"><h2>Season so far <a class="u-right btn sm" href="#/weekly">The Weekly →</a></h2><p class="small" id="t-grade" hidden></p><div class="small" id="t-troph" hidden></div><div class="hint">Place in the standings after each week (rebuilt from the weekly category results) and each matchup. Dot color: won / lost / tied the week. The small line in each week = your chance to win it after each day. Click a week for its recap.</div>' + (DP.seasonStrip ? DP.seasonStrip(t) : '') + '</div>'; },
        regret: function () { return '<div class="card span2" id="tj-regret"><h2>Lineup regrets</h2><div class="hint">Each week played, the one swap that would have helped most: a bench player (or a minor-leaguer who played NHL games) in place of a starter at the same position, with the week re-scored like the standings.</div><div id="t-regret">' + wait('Loading the weekly lines…') + '</div></div>'; },
        carry: function () { return '<div class="card span2" id="tj-carry"><h2>Category carriers</h2><div class="hint">Who produced this team\'s totals in each category this season: the players in its locked lineups, from their weekly lines. Goalies: wins, shutouts and saves. Cor shows each player\'s own total (it can be negative).</div><div id="t-carry">' + wait('Loading the weekly lines…') + '</div></div>'; },
        strat: function () { return '<div class="card span2" id="tj-strat"><h2>Trade strategy <span id="t-tier"></span></h2>' + DP.mycats.line(t, { say: 'Your side of the lists below leaves them out.' }) + '<div id="t-strat">' + (edit ? '<p>' + esc(DP.strategy(t).text) + '</p>' : '<p class="muted">Sizing up the market…</p>') + '</div></div>'; },
        // in two views, a card in each (one id can only be on the page once)
        cats: function (v) {
          return '<div class="card" id="tj-cats' + (v === 'strat' ? '' : '-' + v) + '"><h2>Category profile</h2><div class="hint">Projected, not this season\'s results: the average weekly totals of your best lineup each regular-season week (today\'s roster and projections) vs the other teams\' (rank of 14). Blue = strength, orange = weakness. This season\'s actual results by category are on <a href="#/cats">Category Insights</a>.</div>' + C.catProfile(s.z, s.rank) + (function () {
            if (!DP.catStreaks) return '';
            var cs = DP.catStreaks().cur.filter(function (x) { return x.t === t && x.n >= 3; }).slice(0, 5);
            return cs.length ? '<p class="u-mts small">' + ui.icon('sliders') + ' Streaks: ' + cs.map(function (x) { return (x.k === 'W' ? '<span class="good">won ' : '<span class="bad">lost ') + esc(E.CATS[x.c].l) + ' ' + x.n + ' straight</span>'; }).join(' · ') + ' <a href="#/records">Record Book →</a></p>' : '';
          })() + '</div>';
        },
        recs: function () { return '<div class="card" id="tj-recs"><h2>Strengths and contract notes</h2><div id="recs"></div></div>'; },
        slots: function () { return '<div class="card span2" id="tj-slots"><h2>Roster by slot</h2><div class="hint">Optimal weekly-lock lineup for the selected week (12F / 6D / 2G + 3 bench); it opens on the next week to lock' + (E.lockWeek() === null ? '' : ' (Week ' + (E.lockWeek() + 1) + ')') + '. Every owned player is eligible, MNR included. G = NHL games that week. Tags show a player\'s current Fantrax slot when it isn\'t Active.</div><div class="controls"><label>Week <select id="t-week">' + E.weeks.map(function (w, i) { return '<option value="' + i + '"' + (i === wk0 ? ' selected' : '') + '>' + U.wk(w, 'sh') + ' (' + U.date(new Date(w.start + 'T12:00:00Z')) + ')</option>'; }).join('') + '</select></label></div><div id="t-lineup"></div></div>'; },
        pipe: function () { return '<div class="card" id="tj-pipe"><h2>Age profile & pipeline</h2><div id="t-age"></div>' + DP.picksSummary(t) + '</div>'; },
        ir: function () { return DP.irCard ? DP.irCard(t) : ''; },
        // a turn later: the first one builds the whole radar (a tenth of a second on a phone)
        radar: function () { return !DP.radarTeamCard ? '' : edit ? DP.radarTeamCard(t) : '<div id="t-radar" hidden></div>'; },
        usage: function () { return '<div class="card" id="tj-usage"><h2>Lineup usage by week</h2><div class="hint">How often each player makes the optimal weekly lineup (24 regular-season weeks). Part-time starters are your streaming and trade chips.</div><div id="t-usage"></div></div>'; },
        roster: function () { return '<div class="card span2" id="tj-roster"><h2>Full roster <a class="u-right btn sm" href="' + U.hash('cap', null, { view: 'cap', team: t === DP.state.team ? undefined : t }) + '">Cap by season →</a></h2><div class="hint">Contracts: ' + ['BID', 'RFA1', 'ELC1', 'MNR', 'FA'].map(function (k) { return '<b>' + k + '</b> ' + esc(ui.CT_DESC[k]); }).join(' · ') + '. <b>Thru</b> = last season of the deal.</div><div id="t-roster"></div></div>'; }
      };
      // a box of a card just built, once: a card that is put in later finds its own, not the ones that are full already
      var take = function (id) { var b = U.qs(id, el); if (!b || b._took) return null; b._took = true; return b; };
      var here = function (x) { return x && document.body.contains(x); };
      var weeks = function () {   // what comes from the weekly lines: three cards, read once
        // the boxes this render made: the page frame stays when the route changes, so a look-up by id after the week
        // files load could find the next team's page and fill it with this team's numbers
        var rbox = take('#t-regret'), cbx = take('#t-carry'), tbx = take('#t-troph'), gbx = take('#t-grade');
        if (!(rbox || cbx || tbx) || !DP.teamRegrets || !DP.loadWeeks) return;
        var rns = E.history().weeks.map(function (w) { return w.n; });
        DP.loadWeeks(rns, function (details) {
          if (!here(rbox || cbx || tbx)) return;
          if (cbx && DP.carriers) cbx.innerHTML = DP.carriersHtml(DP.carriers(t, details));
          // the trophy case and the GM report card a turn each: both look at every team's season, and with the regrets
          // in the same turn it froze a phone-speed CPU for 0.15 s
          if (tbx && DP.trophies && DP.loadValues && rns.length) DP.loadValues(function () { setTimeout(function () {
            if (!here(tbx)) return;
            var T = DP.trophies(details, t)[t] || []; if (!T.length) return;
            tbx.hidden = false; tbx.innerHTML = '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:4px 0 8px"><span>' + ui.icon('medal') + ' Trophy case:</span>' + DP.trophyHtml(T) + '<a href="#/records?view=badges">All teams →</a></div>';
          }, 0); });
          // (the report card weighs every team's lineups: a week at a time first, then the card itself)
          if (gbx && DP.gmReport && DP.loadValues && rns.length) DP.loadValues(function () { U.inTurns(rns, function (n) { if (DP.lineupRegrets) DP.lineupRegrets(n); }, function () { setTimeout(function () {
            if (!here(gbx)) return;
            var G = DP.gmReport(details), r = G.by[t]; if (!r || r.gpa === null) return;
            gbx.hidden = false;
            gbx.innerHTML = 'GM report card: ' + DP.gradeChip(r.overall) + ' <span class="muted">(' + U.ord(r.rank) + ' of ' + G.rows.length + ')</span> · ' + DP.GRADE_KEYS.map(function (k) { return esc(k[1]) + ' ' + (r.g[k[0]] ? DP.gradeChip(r.g[k[0]].l) : '–'); }).join(' · ') + ' <a href="#/grades">All report cards →</a>';
          }, 0); }, function () { return here(gbx); }); });
          if (!rbox) return;
          var nChk = details.filter(function (W) { return !W.noBench; }).length;   // weeks with bench lines to check
          var RR = DP.teamRegrets(t, rns).sort(function (a, b) { return b.n - a.n; });
          var flips = RR.filter(function (x) { return x.flip; }).length, cats = E.sum(RR.map(function (x) { return x.gain / 2; }));
          rbox.innerHTML = !nChk ? '<p class="small muted">After the first week.</p>' : !RR.length ? '<p class="small">No week where a bench swap would have helped. A clean sheet.</p>' :
            '<p class="small"><b>' + RR.length + '</b> of ' + nChk + ' weeks had a better option on the bench or in the minors; one swap would have flipped <b>' + flips + '</b> matchup' + (flips === 1 ? '' : 's') + ' (about ' + U.fmt(cats, 1) + ' categories in all).</p><ul class="list-plain">' +
            RR.map(function (x) { return '<li><span class="wkchip ' + (x.flip ? 'L' : 'T') + '"><span class="wk">W' + x.n + '</span>' + (x.flip ? '<b>flip</b>' : '+' + U.fmt(x.gain / 2, 1)) + '</span><span class="small">' + DP.regretText(x, { team: false }) + '</span></li>'; }).join('') + '</ul>';
        });
      };
      // the strategy card weighs a lot of players: after the page is up, the notes first and then the market in a turn of its own
      // (together they were most of a second's freeze on a phone-speed CPU), a slice at a time (a third of a second apiece on a phone)
      var market = function () {
        var rb = take('#recs'), sb = take('#t-strat'); if (!rb && !sb) return;
        setTimeout(function () { recs(t, s, rb, function () { setTimeout(function () { strategyCard(t, s, sb); }, 0); }); }, 30);
      };
      var FILL = {
        regret: weeks, carry: weeks, recs: market, strat: market,
        season: function () {
          var sc = U.qs('#tj-season', el); if (DP.fillWeekFlows) DP.fillWeekFlows(sc); weeks();
          // the season's line under the season strip, from the nightly odds history (Playoff Picture chart); not once this team's playoffs are over
          if (DP.loadValues && U.qs('#t-champ', el)) DP.loadValues(function (V) {
            var o = V && V.odds && V.odds[t]; if (!o || !here(sc) || V.dates.length <= 2) return;
            sc.insertAdjacentHTML('beforeend', '<h3 class="u-mt small">Playoff odds through the season</h3>' +
              C.lines(V.dates.map(function (d) { return U.date(new Date(d + 'T12:00:00Z')).replace(/,.*/, ''); }), [{ name: 'Playoff odds', values: o.po.map(function (p) { return p === null ? null : Math.round(p * 1000) / 10; }), color: U.teamColor(t), area: true, dots: false }], { height: 150, width: DP.C.full(), min: 0, max: 100, maxLabels: 8, tickFmt: function (v) { return v + '%'; }, title: 'Playoff odds through the season' }) +
              '<p class="small muted">The season simulation re-run on each night\'s standings, rosters and projections. <a href="#/playoffs">Every team</a></p>');
          });
        },
        slots: function () { lineup(wk0); U.qs('#t-week', el).addEventListener('change', function (e) { lineup(+e.target.value); }); },
        radar: function () {   // (its lists are in the part of the data that comes after the first page)
          (DP.loadPart || function (k, f) { f(); })('more', function () { setTimeout(function () {
            var rb = U.qs('#t-radar', el); if (!rb) return;
            var w = document.createElement('div'), g = rb.parentNode; w.innerHTML = DP.radarTeamCard(t); var c = w.firstElementChild;
            if (c) { c.id = 'tj-radar'; c.dataset.hc = 'radar'; rb.replaceWith(c); } else rb.remove();
            DP.dash.pair(g);
          }, 0); });
        },
        pipe: function () {   // age & pipeline
          var buckets = [['≤21', 0, 21.99], ['22-24', 22, 24.99], ['25-27', 25, 27.99], ['28-30', 28, 30.99], ['31-33', 31, 33.99], ['34+', 34, 99]];
          var ageData = buckets.map(function (b) { return { label: b[0], value: ros.filter(function (p) { return p.age >= b[1] && p.age <= b[2]; }).length }; });
          var pipe = ros.filter(function (p) { return p.ct === 'MNR'; }).sort(U.by(function (p) { return p.DV; }, true));
          U.qs('#t-age', el).innerHTML = C.hbars(ageData, { title: 'Players by age', labelW: 60, fmt: function (v) { return v + ' players'; }, rowH: 22 }) +
            '<h3 class="u-mt">Top MNR prospects</h3><ul class="list-plain">' + pipe.slice(0, 8).map(function (p) {
              var g = E.graduation(p);
              return '<li>' + ui.pcell(p, { pos: 1, more: (p.cgp || 0) + '/' + p.gradThr + ' GP · ' + (g.week !== null ? 'grad ~wk ' + (g.week + 1) : g.status) }) + '<span class="u-right num">DV <b>' + U.fmt(p.DV, 1) + '</b></span></li>';
            }).join('') + '</ul><p><a href="' + U.hash('prospects', null, { team: t }) + '">Graduation tracker (' + pipe.length + ' MNR) →</a> · <a href="' + U.hash('radar', null, { tab: 'rank', scope: t }) + '">Prospect Radar →</a></p>';
        },
        roster: function () { DP.rosterTable(U.qs('#t-roster', el), ros, { csv: 'roster-' + t + '.csv', owner: false, team: true }); },
        usage: function () {
          var starts = {}, benchW = {};
          for (var wi2 = 0; wi2 < E.REG_WEEKS; wi2++) {
            var lu2 = E.baseline[t][wi2].lu, on = {};
            lu2.F.concat(lu2.D, lu2.G).forEach(function (x) { starts[x.p.id] = (starts[x.p.id] || 0) + 1; on[x.p.id] = 1; });
            ros.forEach(function (p) { if (p.r && !on[p.id]) (benchW[p.id] = benchW[p.id] || []).push(wi2 + 1); });
          }
          var usage = ros.filter(function (p) { return p.r && starts[p.id]; }).sort(function (a, b) { return (starts[b.id] || 0) - (starts[a.id] || 0); });
          U.qs('#t-usage', el).innerHTML = '<div class="tbl-wrap" style="max-height:360px;overflow:auto"><table class="t"><thead><tr><th>Player</th><th class="num">Starts</th><th>Sits in weeks</th></tr></thead><tbody>' + usage.map(function (p) {
            var n = starts[p.id], bw = benchW[p.id] || [];
            return '<tr><td>' + ui.pcell(p, { pos: 1, av: false }) + '</td><td class="num">' + n + '/' + E.REG_WEEKS + '</td><td class="small muted">' + (n === E.REG_WEEKS ? 'every week' : bw.length > 10 ? bw.length + ' weeks' : bw.join(', ')) + '</td></tr>';
          }).join('') + '</tbody></table></div>';
        }
      };
      function lineup(wi) {
        var chk = wi === E.lockWeek() ? DP.lineupChk(t, wi) : null, agg = chk ? chk.opt : E.baseline[t][wi], lu = agg.lu;   // the next lock: the lineup the check above suggests
        var slot = function (x) { var g = E.games(x.p, wi); return '<div class="slot">' + ui.pos(x.p) + ui.plink(x.p) + DP.fsTag(x.p) + ' ' + (x.p.ct === 'MNR' ? ui.pill('MNR') : '') + '<span class="gms" title="NHL games this week × availability">' + (g.N || 0) + 'G</span>' + DP.avTag(x.p, wi) + DP.oppTag(x.p, g) + '</div>'; };
        var starters = {}; lu.F.concat(lu.D, lu.G, lu.bench).forEach(function (x) { starters[x.p.id] = 1; });
        var rest = ros.filter(function (p) { return !starters[p.id]; });
        DP.chat.make.lineup = function () { return DP.chat.lineup(t, lu, wi, 'Best lineup, projected'); };
        U.qs('#t-lineup', el).innerHTML = '<h3 class="small muted">Forwards (12)</h3><div class="lineup">' + lu.F.map(slot).join('') + '</div>' +
          '<h3 class="u-mts small muted">Defense (6)</h3><div class="lineup">' + lu.D.map(slot).join('') + '</div>' +
          '<h3 class="u-mts small muted">Goalies (2)</h3><div class="lineup">' + lu.G.map(slot).join('') + '</div>' +
          '<p class="small ' + (agg.r.gFail > 0.1 ? 'bad' : 'muted') + '">Goalie minimum: ' + U.odds(1 - agg.r.gFail) + ' chance of reaching ' + (E.RULES.goalieMinGP || 2) + ' goalie GP in ' + DP.weekName(wi) + ' (expected ' + U.fmt(agg.m.GGP, 1) + ').</p>' +
          '<h3 class="u-mts small muted">Bench (3)</h3><div class="lineup">' + lu.bench.map(slot).join('') + '</div>' +
          '<p class="u-mts">' + DP.chat.btn('lineup', '') + '</p>' +
          (lu.F.concat(lu.D, lu.G, lu.bench).some(function (x) { return DP.oppTag(x.p, E.games(x.p, wi)); }) ? '<p class="small muted"><span class="good">▲</span>/<span class="bad">▼</span> soft or tough opponents this week compared with the player\'s usual schedule (hover for the numbers). <a href="#/schedule?tab=opp">All teams</a></p>' : '') +
          '<details class="u-mts"><summary>Reserves / minors (' + rest.length + ')</summary><div class="u-mts lineup">' + rest.map(function (p) { return '<div class="slot">' + ui.pos(p) + ui.plink(p) + ' ' + ui.pill(p.ct) + '<span class="gms">' + (p.projGP ? p.projGP + ' GP proj' : 'no NHL proj') + '</span></div>'; }).join('') + '</div></details>';
      }

      // ---- arranging: the open view's cards, cut to their top, and nothing above them but the tabs
      if (edit) {
        var EC = {}; HUB.keys(TV.cur).forEach(function (k) { EC[k] = CARD[k](TV.cur); });
        el.innerHTML = '<div class="page-head"><h1>' + ui.icon('team') + 'Team Hub</h1><p class="sub">Shown with the cards of ' + esc(U.teamName(t)) + '.</p></div>' + TV.html + HUB.edit(EC, DP.state.team, TV.cur);
        ['recs', 'pipe', 'usage'].forEach(function (k) { if (EC[k]) (k === 'recs' ? recs(t, s, U.qs('#recs', el)) : FILL[k]()); });
        var open = TV.cur; TV.wire(el, function (v) { if (v !== open) { U.setQuery({ view: v }); DP.render(); } });
        HUB.wire(el, DP.state.team, function () { return open; });
        return;
      }

      // header: the team's color, its official record and place (Fantrax), then six tiles
      var act = E.actual(), arec = act && !act.odd ? act.rec[t] : null, divs = (DP.league.fantrax || {}).divisions || {}, aRank = DP.standPlace(t);
      h += '<div class="hero" style="--tc:' + U.teamColor(t) + '"><div class="hero-id">' + U.teamBadge(t, 'xl') + '<div class="hero-tx"><h1>' + esc(U.teamName(t)) + '</h1>' +
        '<p class="sub">' + (U.teamName(t) !== t ? 'GM ' + esc(t) + ' · ' : '') + (divs[t] ? esc(divs[t]) + ' division · ' : '') + ros.length + ' players (' + s.nMnr + ' MNR) · dynasty power #' + s.prank + ' <span class="faint">(now + dynasty + prospects)</span></p></div></div>' +
        '<div class="hero-rec">' + (arec ? '<div class="big num">' + arec.W + '-' + arec.L + '-' + arec.T + '</div><div class="small">' + U.ord(aRank) + ' of ' + E.teams.length + ' · ' + act.done + ' week' + (act.done === 1 ? '' : 's') + ' played</div>' + (DP.withWeekText(t) ? '<div class="small">' + DP.withWeekText(t) + '</div>' : '') : '<div class="small muted">Season not started</div>') + '</div>' +
        '<label class="hero-sel small muted">Team ' + ui.teamSelect('tsel', t) + '</label></div>';
      if (DP.needsCard) h += DP.needsCard(t);   // your own team only (needs.js)
      h += TV.html.replace('tviews', 'tviews stay');
      var PS = DP.poStatus ? DP.poStatus(t) : null;   // the playoffs are on or over: the result, not odds
      h += '<div id="hub-now" data-tvph="1"><div class="stats stats6">' +
        DP.statTile(PS ? 'Final standing' : 'Projected finish', U.ord(PS ? aRank : s.exp.rank), U.wlt(PS && arec ? arec : s.exp) + ' category record') +
        (PS && !PS.out && !PS.champ ? '<div class="stat"><div class="l">Playoffs</div><div class="v">' + PS.short + '</div><div class="d">' + U.ord(PS.seed) + ' seed · <span id="t-champ">title odds …</span></div></div>'
          : PS ? DP.statTile('Playoffs', PS.short, PS.made ? U.ord(PS.seed) + ' seed' + (PS.by ? ' · lost to ' + U.teamName(PS.by) : '') : '8 of 14 made it')
          : '<div class="stat"><div class="l">Playoff odds</div><div class="v" id="t-po">…</div><div class="d" id="t-champ">title odds …</div></div>') +
        (DP.capNextTile(t) || DP.statTile('Cap space', U.m(s.space), 'payroll ' + U.m(s.pay) + (s.cap[0].adj ? ' of a ' + U.m(s.cap[0].cap, 1) + ' cap' : '') + (s.ir ? ' · ' + U.m(s.ir) + ' on IR, off the cap' : '') + DP.deadNote(s.t))) +
        DP.statTile('Starters', U.fmt(s.war, 1) + ' <span class="unit">WAR</span>', 'average age ' + U.fmt(s.age, 1) + ' · optimal lineup, week ' + (DP.planWeek ? DP.planWeek() : 1) + (DP.planWeek && DP.lockWeekNo && DP.planWeek() < DP.lockWeekNo() ? ' (under way)' : '')) +
        DP.statTile('Dynasty value', U.fmt(s.dv, 0), U.ord(Object.keys(TS).filter(function (k) { return TS[k].dv > s.dv; }).length + 1) + ' in league · players, all seasons') +
        DP.statTile('Prospect pool', s.prosGrade, '#' + s.prosRank + ' of 14 · ' + s.nMnr + ' MNR') + '</div>';
      h += '<details class="small muted" style="margin:-4px 0 10px"><summary>What WAR and dynasty value mean</summary><b>WAR</b> = projected ' + DP.sy(0) + ' category wins above replacement level (the players just outside the league\'s 14 starting lineups, about what the waiver wire offers): a 3.0 WAR player adds about three category wins over the season compared with one of them. <b>Dynasty value</b> = WAR in every season from now to ' + DP.sy(6) + ', less what his contract costs, with later seasons counting less (Rules &amp; Methods, section 4). A team\'s dynasty value adds up its players\'.</details>' +
        '<details class="small muted" id="t-why" hidden style="margin:-4px 0 12px"><summary>Why the title odds are where they are</summary><span></span></details></div>';
      h += '<div id="hub-v"></div>';
      el.innerHTML = h;
      U.qs('#tsel', el).addEventListener('change', function (e) { DP.go('team', e.target.value); });

      var grids = {};
      var add = function (v, k) {   // one card in its place among the ones that are there
        var d = document.createElement('div'); d.innerHTML = CARD[k](v); var c = d.firstElementChild, O = HUB.order(v); if (!c) return null;
        c.dataset.hc = k; grids[v].insertBefore(c, U.qsa('[data-hc]', grids[v]).filter(function (x) { return O.indexOf(x.dataset.hc) > O.indexOf(k); })[0] || null); return c;
      };
      var fill = function (k) { if (FILL[k]) FILL[k](); };
      // a view in steps: each card, all of them onto the page, then what fills each one. steps[v] = what is left of it;
      // build(v) does the rest at once
      var hub = U.qs('#hub-v', el), steps = {}, start = function (v) {
        var w = document.createElement('div'), L = []; w.dataset.tv = v; w.innerHTML = '<div class="grid g2"></div>' + HUB.foot(v, DP.state.team); grids[v] = w.firstElementChild;
        steps[v] = HUB.keys(v).map(function (k) { return function () { if (add(v, k)) L.push(k); }; }).concat(function () {
          DP.dash.pair(grids[v]); w.classList.toggle('tv-off', v !== TV.cur); hub.appendChild(w); steps[v] = L.map(function (k) { return function () { fill(k); }; });
        });
      };
      var build = function (v) { if (!grids[v]) start(v); while (steps[v].length) steps[v].shift()(); delete grids[v].parentNode.dataset.ahead; };
      // Season is the one view with work to wait for (every week's lines, the report card: 0.4 s after the tap on a phone). It is
      // made ready behind the one being read, a step at a time and only while the phone has nothing else to do; not when it
      // asks to save data or is on a very slow line, nor once the page is out of sight or gone
      var ahead = function () {
        var net = navigator.connection || {}, idle = window.requestIdleCallback || function (f) { setTimeout(f, 60); };
        if (net.saveData || /2g/.test(net.effectiveType || '')) return;
        setTimeout(function next() {
          idle(function () {
            if (document.hidden || !here(hub) || (grids.season && !grids.season.parentNode.dataset.ahead)) return;   // (or it has been opened meanwhile)
            if (!grids.season) { start('season'); grids.season.parentNode.dataset.ahead = '1'; files(el); }
            if (steps.season.length) steps.season.shift()(); if (steps.season.length) next();
          });
        }, 1200);
      };
      // the page is left before that view was ever opened: without it the page is finished, and Back finds it as it was
      // (the files asked for since it was begun were for it)
      var files = function (who) { U.qsa('head script[src*="data/"]').forEach(function (x) { if (!x._pg) x._pg = who; }); };
      el._leave = function () { var w = grids.season && grids.season.parentNode; if (w && w.dataset.ahead) { w.remove(); files(w); delete grids.season; delete steps.season; } };
      // on a phone the tiles belong to the first view: they were 700 px between the buttons and what the button had changed
      TV.wire(el, function (v) { U.qs('#hub-now', el).classList.toggle('no-ph', v !== VW[0][0]); build(v); });
      HUB.wire(el, DP.state.team, function () { return TV.cur; }); if (HUB.keys('season').length) ahead();
      // a link names a card (ui.bring): its view is built now, and a card that was put away is there for this visit
      el._bring = function (id) {
        var k = (/^tj-([a-z]+)$/.exec(id) || [])[1], V = VW.filter(function (x) { return HUB.has(k, x[0]); }).map(function (x) { return x[0]; }), v = V.indexOf(TV.cur) >= 0 ? TV.cur : V[0]; if (!v) return null;
        build(v); if (k === 'radar') return grids[v].querySelector('[data-hc=radar]');
        var c = U.qs('[data-hc="' + k + '"]', grids[v]); if (c || HUB.on(k, v)) return c;
        if ((c = add(v, k))) { c.insertAdjacentHTML('beforeend', '<p class="small muted u-mts u-mb0">You have put this card away. It is here because you followed a link to it.</p>'); DP.dash.pair(grids[v]); fill(k); }
        return c;
      };
      if (DP.teamValueTrend) { var dvTile = U.qsa('.stat', el).filter(function (x) { return /Dynasty value/.test((U.qs('.l', x) || {}).textContent || ''); })[0]; if (dvTile && U.qs('.d', dvTile)) { var dvBox = document.createElement('span'); U.qs('.d', dvTile).appendChild(dvBox); DP.teamValueTrend(t, dvBox); } }

      DP.getSim(function (sim) {
        var r = sim.find(function (x) { return x.t === t; });
        var a = U.qs('#t-po', el), b = U.qs('#t-champ', el);
        if (a) a.textContent = DP.poPct(r.po); if (b) b.textContent = 'title odds ' + DP.poPct(r.champ, 1) + (a ? ' · avg seed ' + U.fmt(r.avgSeed, 1) : '');
        // why the title odds sit where they do: ~30 ms (a playoff-week all-play and one simulated final), after this draw
        var why = U.qs('#t-why', el);
        if (why && DP.titleWhy) setTimeout(function () { if (!document.body.contains(why)) return; var wt = DP.titleWhy(t, sim); if (wt) { U.qs('span', why).innerHTML = wt + ' <a href="#/playoffs">Playoff Picture →</a>'; why.hidden = false; } }, 0);
        // mid-week: the same odds with this week's live score (the sim plays the week out from the nightly whole-week projection);
        // after the first draw, since it simulates the rest of the matchup
        // (el._live: a new score came in while the page is open; the line is worked out again and nothing else moves)
        if (b && DP.poLive) setTimeout(el._live = function () {
          if (!document.body.contains(b)) return;
          var Lv = DP.poLive(t, sim), was = U.qs('.t-live', b); if (was) { was.nextSibling.remove(); was.remove(); }
          if (Lv && Math.abs(Lv.live - Lv.po) >= 0.005) b.insertAdjacentHTML('afterbegin', '<span class="t-live" title="The odds above play week ' + Lv.wk + ' out from the nightly whole-week projection, not the score so far. This weights the odds if you win, tie or lose it by the Live Scoreboard\'s chances (' + U.odds(Lv.pw) + ' to win).">' + DP.poPct(Lv.live) + ' with week ' + Lv.wk + '\'s live score</span><br>');
        }, 0);
        // 30 days ago, from the nightly odds history (Playoff Picture chart)
        if (b && DP.loadValues) DP.loadValues(function (V) {
          var o = V && V.odds && V.odds[t]; if (!o || !document.body.contains(b)) return;
          var x = o.po[V.ref[3]]; if (a && x !== null && x !== undefined) b.insertAdjacentHTML('beforeend', '<br><a href="#/playoffs">' + (DP.valueWin ? DP.valueWin(3) : '30 days') + ' ago ' + DP.poPct(x) + '</a>' + (Math.abs(r.po - x) < 0.005 ? '' : ' ' + ui.delta((r.po - x) * 100, 0) + ' pts'));
        });
      });
    }
  };

  function recs(t, s, box, then) {
    if (!box) return then && then();
    var E = DP.E, h = '';
    // only categories in the right half of the league (a strong team's four lowest can all be in the top half: seventh
    // HQ usability test, Blk and SV% "weaknesses" at 5th and 6th), by rank as on the Trade Deadline (DP.weakCats)
    var gone = DP.mycats.on(t), given = function (c) { return gone.indexOf(E.CATS[c].k) >= 0; };   // the ones you give up aren't a weakness
    var weak = DP.weakCats(s, gone.length ? E.NC : 4).filter(function (c) { return !given(c); }).slice(0, 4), strong = DP.strongCats(s, 4);
    var cl = function (c) { return E.CATS[c].l + ' (' + U.ord(s.rank[c]) + ')'; };
    h += '<p><b>Strengths:</b> ' + (strong.map(cl).join(', ') || 'none in the top half') + '<br><b>Weaknesses:</b> ' + (weak.map(cl).join(', ') || 'none in the bottom half') + (gone.length ? '<br><b>Giving up:</b> ' + E.CATS.map(function (_, c) { return c; }).filter(given).map(cl).join(', ') : '') + ' <span class="faint small">(projected, rank of 14)</span></p>';
    // cap / contract flags
    var flags = [];
    var ros = E.rosters[t];
    var nextYr = s.cap[1];
    if (s.space < 0) flags.push('<span class="bad">Over the cap by ' + U.m(-s.space) + ' in ' + DP.sy(0) + '.</span>');
    flags.push(DP.sy(1) + ' commitments ' + U.m(nextYr.total) + ' of a $' + E.capY(1) + 'M cap (' + U.m(nextYr.space) + ' space before re-signings and ELCs).');
    var acts = ros.filter(function (p) { return p.act27; });
    if (acts.length) flags.push(acts.length + ' player' + (acts.length > 1 ? 's' : '') + ' on the ' + DP.yr(1) + ' offseason action list: ' + acts.map(function (p) { var d = DP.nextLabel ? DP.nextLabel(p) : null; return ui.plink(p) + (d && /^UFA/.test(d.t) ? ' <span class="faint small" title="No RFA rights (27 or older on June 30, or the deal ends in UFA): the Offseason Planner lists this player under the UFA auction, not the decisions">(UFA, no decision)</span>' : ''); }).join(', ') + '. <a href="#/offseason">Plan it →</a>');
    // graduated already or projected to this season: each signs an ELC next summer (the graduated ones were left out,
    // so this said 1 where the Offseason Planner listed 2-5. HQ usability test)
    var grads = ros.filter(function (p) { return p.ct === 'MNR'; }).map(function (p) { return [p, E.graduation(p)]; }).filter(function (x) { return x[1].status === 'graduated' || x[1].week !== null; });
    var nDone = grads.filter(function (x) { return x[1].status === 'graduated'; }).length, elc = E.RULES.elcSalary || 1.5;
    if (grads.length) flags.push(grads.length + ' MNR player' + (grads.length > 1 ? 's' : '') + ' ' + (nDone === grads.length ? (grads.length > 1 ? 'have' : 'has') + ' graduated' : nDone ? 'graduated (' + nDone + ') or projected to graduate this season (' + (grads.length - nDone) + ')' : 'projected to graduate this season') + ': each signs an ELC next summer at ' + U.m(elc) + ', ' + U.m(grads.length * elc) + ' total.');
    var dead = ros.filter(function (p) { return p.gm && p.r && p.ct === 'BID' && p.surplus < -3; });
    if (dead.length) flags.push('Salary well above this season\'s market value: ' + dead.map(function (p) { return ui.plink(p) + ' (by ' + U.m(-p.surplus) + ')'; }).join(', ') + '.');
    h += '<h3>Cap & contract notes</h3><ul>' + flags.map(function (f) { return '<li class="small">' + f + '</li>'; }).join('') + '</ul>';
    box.innerHTML = h;
    if (then) then();
  }

  // Trade strategy: status from the title odds, then the players whose value differs most between this team and the
  // rest of the league (exact roster-fit use value for the shortlist)
  function strategyCard(t, s, box) {
    if (!box) return;
    var E = DP.E, C = E.contention(), st = DP.strategy(t), me = t, tb = box.closest('.card') && box.closest('.card').querySelector('#t-tier');
    if (tb) tb.innerHTML = DP.tierBadge(t);
    // the season a deal can still help: this one, or the next once trades are closed or it is over
    var ky = E.nextOnly() && E.YEARS.length > 1 ? 1 : 0, sy = E.teams.reduce(function (o, u) { o[u] = C[u].at(ky); return o; }, {});
    var h = DP.deadlineNote({ noSoon: 1 }) + '<p>' + esc(st.text) + '</p>';
    var li = function (x, side) {
      var p = x.p, who = side === 'buy' ? p.gm : x.to;
      var link = side === 'buy' ? U.hash('finder', null, { mode: 'get', p: p.id }) : U.hash('finder', null, { mode: 'give', p: p.id });
      return '<li>' + ui.pcell(p, { pos: 1, more: (side === 'buy' ? 'on ' : 'best fit: ') + esc(U.teamName(who)) + ' ' + DP.tierBadge(who) + (x.over > 0.0005 ? ' <span class="bad">· ' + U.m(x.over) + ' has to come back for the cap</span>' : '') + ' · ' + U.m(p.sal26) + ' ' + esc(p.ct) + ' · dynasty value ' + U.fmt(p.DV, 1) +
        (typeof x.now === 'number' ? ' · gap ' + (ky ? '' : U.sgn(x.now, 1) + ' this season, ') + U.sgn(x.gap - x.now, 1) + ' later' + drive(x, side) : '') }) + '<span class="u-right num" title="How much more he is worth in the new team\'s roster and window than in the old one (use value)">' + ui.delta(x.gap, 1) + '</span><a class="btn sm" href="' + link + '" aria-label="Deals for ' + esc(p.n) + '">Deals</a></li>';
    };
    // the later season that drives most of the gap, with both teams' win-now weights for it (seventh HQ usability test: a
    // prospect's "+16.3 later" came almost all from one team's x2.12 weight for 2027-28, which nothing on the line said)
    var drive = function (x, side) {
      if (!x.by) return '';
      var later = x.gap - x.now, iy = 0;
      for (var y = 1; y < x.by.length; y++) if (!iy || x.by[y] > x.by[iy]) iy = y;
      if (!iy || later <= 0.5 || x.by[iy] < 0.5 * later) return '';
      (wts[side][iy] = wts[side][iy] || {})[side === 'buy' ? x.p.gm : x.to] = 1;
      return ' (mostly ' + esc(E.YEARS[iy]) + ')';
    };
    // the weights themselves once, under the list: "2027-28 counts x2.36 for Cake Eaters, x0.88 for you" (they stood on every line)
    var wts = { buy: {}, sell: {} };
    var wline = function (side) {
      var ys = Object.keys(wts[side]); if (!ys.length) return '';
      return '<p class="small muted">' + ys.map(function (iy) {
        var L = Object.keys(wts[side][iy]).sort(function (a, b) { return C[b].k[iy] - C[a].k[iy]; });
        return esc(E.YEARS[iy]) + ' counts ×' + U.fmt(C[me].k[iy], 2) + ' for ' + (own ? 'you' : esc(U.teamName(me))) + ', ' + L.map(function (u) { return '×' + U.fmt(C[u].k[iy], 2) + ' for ' + esc(U.teamName(u)); }).join(', ');
      }).join('; ') + ' (win-now weight: more for a team closer to a title that season).</p>';
    };
    var byY = function (a, m) { return a.byYear.map(function (v, i) { return v + (m.byYear[i] || 0); }); };
    var alive = function () { return document.body.contains(box); }, own = me === DP.state.team, punt = DP.mycats.on(me);   // own: your tags and the categories you give up count on your own page only
    var buy = function (done) {
      var shortlist = E.P.filter(function (p) { return p.gm && p.gm !== me && p.yVal && p.yVal[ky] > 0.5 && sy[p.gm].k < sy[me].k && !(own && DP.notes.off(p)); })
        .map(function (p) { return { p: p, q: E.valueGap(p, me) }; }).sort(function (a, b) { return b.q - a.q; }).slice(0, punt.length ? 48 : 24);   // (the quick order counts every category)
      U.inTurns(shortlist, function (x) { var a = E.useValue(me, [x.p], [], undefined, punt), m = E.useValue(x.p.gm, [], [x.p]); x.gap = a.total + m.total; x.now = a.now + m.now; x.by = byY(a, m); }, function () {
        done(shortlist.filter(function (x) { return x.gap > 0; }).sort(function (a, b) { return b.gap - a.gap; }).slice(0, 6));
      }, alive);
    };
    var young = function (p) { var a = U.ageNow(p); return !!a && a < 23; };
    var sell = function (done) {
      var buyers = E.teams.filter(function (u) { return u !== me && sy[u].k > sy[me].k; });
      // the best fit is a buyer that can take his salary with nothing coming back, counting the cap space left once its IR
      // players are back (ninth HQ usability test: all six pointed at one team that was over the cap with its IR back);
      // when none can, the best buyer, with the salary that has to come back
      var room = {}; buyers.forEach(function (u) { room[u] = E.capWithIR(u).low; });
      var salOf = function (p) { var v = p.cy && p.cy[0]; return typeof v === 'number' ? v : (p.sal26 || 0); };
      var shortlist = E.rosters[me].filter(function (p) { return p.yVal && p.yVal[ky] > 0.5 && !(own && DP.notes.off(p)); }).map(function (p) {
        var best = null, bestFit = null, s = salOf(p);
        buyers.forEach(function (u) { var g = E.valueGap(p, u); if (!best || g > best.q) best = { u: u, q: g }; if (room[u] >= s - 0.0005 && (!bestFit || g > bestFit.q)) bestFit = { u: u, q: g }; });
        var b = bestFit || best;
        return b ? { p: p, to: b.u, q: -b.q, over: bestFit ? 0 : s - room[b.u] } : null;
      }).filter(Boolean).sort(function (a, b) { return a.q - b.q; });
      // under 23 apart: a contender's window puts the highest price on the best young players, and a list of whom to sell that
      // opened with a 20-year-old on an entry deal was no advice (the deadline days, lived)
      shortlist = shortlist.filter(function (x) { return !young(x.p); }).slice(0, 14).concat(shortlist.filter(function (x) { return young(x.p); }).slice(0, 4));
      U.inTurns(shortlist, function (x) { var a = E.useValue(x.to, [x.p], []), m = E.useValue(me, [], [x.p], undefined, punt); x.gap = a.total + m.total; x.now = a.now + m.now; x.by = byY(a, m); }, function () {
        var L = shortlist.filter(function (x) { return x.gap > 0; }).sort(function (a, b) { return b.gap - a.gap; }), out = L.filter(function (x) { return !young(x.p); }).slice(0, 6);
        out.young = L.filter(function (x) { return young(x.p) && x.gap >= 1; });
        done(out);
      }, alive);
    };
    // a contender before the deadline: who helps most this season for a small price. The buy targets are ranked over every season, so
    // they are the league's young stars, most of them for next year. Small = no more, at market value, than your best pick
    var best = E.picksOf(me).map(function (pk) { return { pk: pk, v: E.pickValue(pk) }; }).sort(function (x, y) { return y.v - x.v; })[0];
    var help = function (done) {
      if (ky || sy[me].tier !== 'contender' || !best) return done(null);
      var L = E.P.filter(function (p) { return p.gm && p.gm !== me && p.r && sy[p.gm].tier === 'out' && p.yVal && p.yVal[0] > 0.5 && p.DV <= best.v && !(own && DP.notes.off(p)); }).map(function (p) { return { p: p }; }), sp = E.teamCap(me)[0].space;
      U.inTurns(L, function (x) { var a = E.useValue(me, [x.p], [], undefined, punt); x.g = a.g0; x.now = a.now; x.over = x.p.sal26 - sp; }, function () {
        done(L.filter(function (x) { return x.g >= 0.3 && x.now > 0; }).sort(function (a, b) { return b.now - a.now; }).slice(0, 6));
      }, alive);
    };
    var b = null, sl = null, now = null, cols = [];
    var finish = function () {
      if (now) cols.push('<div><h3>Help for this season</h3><p class="small muted">On teams not contending, for a small price: at market value no more than your best pick (' + esc(E.pickLabel(best.pk)) + ', ' + U.fmt(best.v, 1) + '). Ranked by what each adds to your lineups this season, less his salary.</p>' + (now.length ? '<ul class="list-plain">' + now.map(function (x) {
        var p = x.p;
        return '<li>' + ui.pcell(p, { pos: 1, more: 'on ' + esc(U.teamName(p.gm)) + ' · ' + U.m(p.sal26) + ' ' + esc(p.ct) + (DP.pendingUFA(p) ? ', contract ends this season' : '') + ' · dynasty value ' + U.fmt(p.DV, 1) + (x.over > 0.0005 ? ' <span class="bad">· ' + U.m(x.over) + ' has to go back for the cap</span>' : '') }) +
          '<span class="u-right num" title="Expected category wins he adds over the weeks still to lock">' + ui.delta(x.g, 1) + ' <span class="faint small">wins</span></span><a class="btn sm" href="' + U.hash('finder', null, { mode: 'get', p: p.id }) + '" aria-label="Deals for ' + esc(p.n) + '">Deals</a></li>';
      }).join('') + '</ul><p class="small muted">Wins = expected category wins over the weeks still to lock. All rentals: <a href="#/deadline">Trade Deadline</a>.</p>' : '<p class="small muted">Nobody at that price adds much to your lineups.</p>') + '</div>');
      if (b) { cols.push('<div><h3>Buy targets</h3><p class="small muted">Worth more on your roster and in your window than to their current team.</p>' + (b.length ? '<ul class="list-plain">' + b.map(function (x) { return li(x, 'buy'); }).join('') + '</ul>' + wline('buy') : '<p class="small muted">No clear value gaps right now.</p>') + '</div>'); }
      if (sl) { cols.push('<div><h3>Sell candidates</h3><p class="small muted">Worth more to a team ahead of you in the race than to you, ' + (ky ? 'from ' + esc(E.YEARS[1]) + ' on' : 'over every season he is signed or projected') + '. Best fit = the team ahead of you that gains most and has the cap room for him once its IR players are back (if none has: the salary that has to come back).' + (ky ? '' : ' Rentals: <a href="#/deadline">Deadline hub</a>.') + '</p>' + (sl.length ? '<ul class="list-plain">' + sl.map(function (x) { return li(x, 'sell'); }).join('') + '</ul>' + wline('sell') : '<p class="small muted">' + (sl.young.length ? 'Nobody of 23 or older' : 'Nothing on this roster') + ' is worth much more elsewhere.</p>') +
        (sl.young.length ? '<p class="small"><b>Under 23, and worth more to a team ahead of you:</b> ' + sl.young.map(function (x) { return ui.plink(x.p) + ' <span class="faint">(' + U.sgn(x.gap, 1) + ' for ' + esc(U.teamName(x.to)) + ')</span>'; }).join(', ') + '. A team is built around players like these: only for an offer you can\'t refuse.</p>' : '') + '</div>'); }
      h += '<div class="grid g2">' + cols.join('') + '</div>';
      var others = E.teams.filter(function (u) { return u !== me; });
      var contenders = others.filter(function (u) { return sy[u].tier === 'contender'; }).sort(function (a, b) { return sy[b].odds - sy[a].odds; }), sellers = others.filter(function (u) { return sy[u].tier === 'out'; });
      h += '<p class="small muted">Contenders ' + (ky ? 'for ' + esc(E.YEARS[1]) + ' (projected title share)' : '(buyers)') + ': ' + (contenders.map(function (u) { return esc(U.teamName(u)) + ' ' + DP.poPct(sy[u].odds, 0) + ' · ' + U.m(DP.teamSummary()[u].space) + ' space'; }).join(', ') || 'none') + '. Not contending' + (ky ? '' : ' (sellers)') + ': ' + (sellers.map(function (u) { return esc(U.teamName(u)); }).join(', ') || 'none') + '. Value gap = the player\'s use value to the new team minus what he is worth to the old one (roster fit × win-now weight, all seasons, in discounted category wins). <a href="#/windows">How status is set →</a></p>';
      box.innerHTML = h;
    };
    var doSell = function () { if (sy[me].tier === 'contender') return help(function (r) { now = r; finish(); }); sell(function (r) { sl = r; finish(); }); };
    if (sy[me].tier !== 'out') buy(function (r) { b = r; doSell(); }); else doSell();
  }

  // shared roster table (Team Hub, Players)
  DP.rosterTable = function (el, rows, o) {
    var E = DP.E, lead = o && o.sort && o.sort !== 'DV' ? o.sort : null;   // on a phone the column in use comes up next to the name
    o = o || {};
    return ui.table(el, {
      rows: rows, sort: o.sort || 'DV', desc: o.desc, start: o.start, search: function (p) { return p.n + ' ' + p.t + ' ' + (p.gm || ''); }, csv: o.csv || 'players.csv', page: o.page || 60, extra: o.extra,
      filters: o.filters || [
        { l: 'Pos', opts: [['', 'All'], ['F', 'F'], ['D', 'D'], ['G', 'G']], fn: function (p, v) { return p.slot === v || (v === 'D' && p.fd); } },
        { l: 'Contract', opts: [['', 'All'], ['BID', 'BID'], ['RFA1', 'RFA1'], ['ELC1', 'ELC1'], ['MNR', 'MNR'], ['FA', 'FA']], fn: function (p, v) { return p.ct === v; } }
      ].concat(o.extraFilters || [], DP.notes ? DP.notes.filter() : []),
      rowCls: function (p) { return DP.state.team && p.gm === DP.state.team && o.mark !== false ? 'mine' : ''; },
      cols: [
        { k: 'n', l: 'Player', v: function (p) { return p.n; }, f: function (p) { return ui.pcell(p); }, asc: true },
        { k: 'pos', l: 'Pos', v: function (p) { return p.slot; }, f: function (p) { return ui.pos(p); } },
        o.owner === false ? null : { k: 'gm', l: 'Owner', v: function (p) { return p.gm || 'zz'; }, f: ui.owner },
        { k: 'age', l: 'Age', cls: 'num', v: function (p) { return p.age; }, f: function (p) { return p.age ? U.fmt(U.ageNow(p), 1) : '–'; } },
        { k: 'ct', l: 'Contract', v: function (p) { return p.ct; }, f: function (p) { return ui.pill(p.ct); } },
        // phones: on a team's own roster the contract columns come up next to the name (the owner column, the same team on
        // every row, is left out); elsewhere the dynasty value does. HQ usability test 10
        { k: 'sal', ph: o.team ? 1 : 0, l: 'Salary', cls: 'num', v: function (p) { return p.gm ? p.sal26 : null; }, f: function (p) { return p.gm ? U.m(p.sal26) : '–'; } },
        { k: 'thru', ph: o.team ? 1 : 0, l: 'Thru', cls: 'num', title: 'Last season under the current contract', v: function (p) { var i = p.cy.map(function (x) { return typeof x === 'number'; }).lastIndexOf(true); return p.gm ? i : null; }, f: function (p) { var i = p.cy.map(function (x) { return typeof x === 'number'; }).lastIndexOf(true); if (!p.gm || i < 0) return '–'; var nx = p.cy[i + 1]; return E.YEARS[i].slice(5) + (nx === 'RFA' && p.ct === 'ELC1' ? ' <span class="small warn" title="The ELC ends: re-sign from the league\'s ELC menu, one more ELC year, or let him go">ELC up</span>' : nx === 'RFA' ? ' <span class="small warn">RFA</span>' : nx === 'UFA' ? ' <span class="small muted">UFA</span>' : ''); } },
        { k: 'gp', l: 'GP', cls: 'num', title: 'Projected ' + DP.sy(0) + ' GP', v: function (p) { return p.projGP; } },
        { k: 'WAR', l: 'WAR', cls: 'num', title: 'Projected ' + DP.sy(0) + ' category wins above replacement', v: function (p) { return p.r ? p.WAR : null; }, f: function (p) { return p.r ? ui.warCell(p.WAR, p) : '–'; } },
        { k: 'mkt', l: 'Worth $', cls: 'num', title: 'What his ' + DP.sy(0) + ' WAR is worth in cap dollars (the minimum salary + WAR × the league\'s $ per WAR); compare with his salary. Not a trade value.', v: function (p) { return p.mkt; }, f: function (p) { return U.m(p.mkt); } },
        { k: 'sur', l: 'Surplus', cls: 'num', v: function (p) { return p.surplus; }, f: function (p) { return ui.delta(p.surplus, 1); } },
        { k: 'DV', ph: 1, l: 'Dynasty', cls: 'num', title: 'Dynasty value: discounted wins over 7 seasons net of cap cost', v: function (p) { return p.DV; }, f: function (p) { return '<b>' + U.fmt(p.DV, 1) + '</b>'; } },
        { k: 'cgp', l: 'Career GP', cls: 'num', v: function (p) { return p.cgp || 0; }, f: function (p) { return p.ct === 'MNR' ? (p.cgp || 0) + '<span class="faint">/' + p.gradThr + '</span>' : U.fmt(p.cgp || 0); } }
      ].filter(Boolean).map(function (c) { if (lead && !o.team) c.ph = c.k === lead ? 1 : 0; return c; })
    });
  };
})();
