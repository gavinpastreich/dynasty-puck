/* Dynasty Puck HQ - Dashboard, and what it shares with the Team Hub (pages-team.js) and other pages. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};

  // ------------------------------------------------------------ shared: which week a page is about
  function currentWeek() { // the week in progress, or week 1 before the season
    var nw = DP.E.nowWeek(); return nw < 0 ? 1 : nw + 1;
  }
  DP.currentWeek = currentWeek;
  // the week the next lineup lock applies to (1-based; the last week after the final lock)
  DP.lockWeekNo = function () { var lw = DP.E.lockWeek(); return lw === null ? DP.E.NW : lw + 1; };
  // the last day of week n (1-based) has gone by in the league's time zone: it can still be E.nowWeek() until the next lock
  // the first week (0-based) with a day left in it: on the Monday before a lock that is the next one, not the one just finished (E.nowWeek);
  // the number of weeks when the season has none left
  DP.weekAhead = function () { var E = DP.E, w = Math.max(0, E.nowWeek() || 0); while (w < E.NW && DP.weekPast(w + 1)) w++; return w; };
  // a score whose week is over without a final one: no refresh came through, or it is the copy kept offline. (Sunday's late games end after midnight: not before 8 AM)
  DP.scoreOld = function (sc) { var w = sc && !sc.final && DP.E.weeks[sc.week - 1]; return !!w && new Date(DP.E.now() - 8 * 36e5).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) > w.end; };
  DP.weekPast = function (n) { var w = DP.E.weeks[n - 1]; return !!w && DP.E.now().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) > w.end; };
  // the week to plan for: the week in progress, but on its last day (Sunday, Eastern) the next one, whose lock is hours away
  DP.planWeek = function () {
    var E = DP.E, nw = E.nowWeek(), wk = nw >= 0 ? E.weeks[nw] : null;
    if (!wk) return currentWeek();
    var today = E.now().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
    return wk.end && today >= wk.end ? DP.lockWeekNo() : nw + 1;
  };
  function catFmt(c, v) {
    if (v === null || v === undefined) return '–';
    if (c === 12) return v.toFixed(2);
    if (c === 13) return U.rate(v);
    return U.fmt(v, v < 10 ? 1 : 0);
  }
  DP.muFmt = catFmt;

  // ------------------------------------------------------------ shared: Monte Carlo cache (async)
  // the playoff round being played: {wi, key, pairs [[higher seed, lower seed]]}, null when there is none (or no score yet)
  DP.liveRound = function () {
    var E = DP.E, sc = DP.league.score, wi = sc && sc.teams && !sc.test ? sc.week - 1 : -1;
    if (wi < E.REG_WEEKS || !DP.liveOdds || E.poWeeks()[wi]) return null;
    var pr = E.poPairs(wi); return pr ? { wi: wi, key: E.version + '|' + sc.week + '|' + sc.asOf, pairs: pr } : null;
  };
  // title odds during such a round start from its live score: the season simulation only knows last night's projection of the
  // whole week, so a team 1-10 down was still the title favorite, beside a bracket that gave it 22% to go through
  var RD = null, rdWait = null;
  // a run that breaks off half way (an error in it) tells whoever waits, at once: o.fail. A page's own part says so in a line at the foot
  // of the screen; a page that was waiting to be drawn (DP.simFirst) is drawn, and says itself what is wrong
  function run(o) { try { DP.E.simSeason(o); } catch (e) { o.fail(e); throw e; } }
  function noSim() { if (!DP.simNo()) U.toast('The season odds couldn\'t be worked out. Reload the page to try again.', 8000); }
  // the line that stands where a simulation's numbers will be. When it breaks off, or nothing has been heard of it for DP.partWait, simNo() has it say so, with a button
  // to try again (it went on saying "Simulating the season…" for good). quiet: another place on the same page that waits for the same numbers
  DP.simWait = function (say, quiet) { return '<p class="muted small" data-simw="' + (quiet ? 'q' : '') + '">' + (say || 'Simulating the season…') + '</p>'; };
  DP.simNo = function (late) {
    var L = U.qsa('[data-simw]'), say = late ? 'The season simulation isn\'t answering.' : 'The season simulation broke off, so there are no odds here.';
    L.forEach(function (e) { e.outerHTML = e.dataset.simw ? '<p class="muted small" data-simno="q">–</p>' : '<p class="small" data-simno>' + say + ' <button type="button" class="btn sm" data-simagain>Try again</button></p>'; });
    U.qsa('[data-simrun]').forEach(function (e) { var b = U.qs(e.dataset.simrun); if (b) b.disabled = false; delete e.dataset.simrun; e.textContent = 'The simulation broke off. Press the button to try again.'; });   // (a run with a button of its own)
    U.qsa('#po-me b, #st-me b').forEach(function (b) { if (b.textContent === '…') b.textContent = '–'; });   // (DP.oddsLine)
    if (L.length) U.say(say); return L.length || U.qsa('[data-simno]').length;
  };
  DP.simBusy = function () { return !!(simWait || rdWait); };
  // (a late answer still comes through: whoever asked draws over the line. A page in the background, or a run that still gets on, isn't late)
  function watch(w) { setTimeout(function () { if (w.over) return; if (document.hidden || Date.now() - w.at < DP.partWait) watch(w); else DP.simNo(true); }, DP.partWait); }
  if (document.addEventListener) document.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('[data-simagain]')) return;
    if (simWait) simWait.over = 1; if (rdWait) rdWait.over = 1; simWait = rdWait = simTried = null; runs = {};
    U.qsa('[data-simno]').forEach(function (x) { x.outerHTML = DP.simWait('', x.dataset.simno); }); DP.renderSoon();
  });
  function roundSim(R, cb, no) {
    if (RD && RD.key === R.key) return cb(RD.res);
    var over = U.hold(), ask = function (res) { over(); if (res) cb(res); else no(); };   // (the page isn't finished until then)
    if (rdWait && rdWait.key === R.key) { rdWait.cbs.push(ask); return; }
    var w = rdWait = { key: R.key, cbs: [ask], at: Date.now() }, p = {}, fail = function () { w.over = 1; if (rdWait === w) rdWait = null; w.cbs.splice(0).forEach(function (f) { f(null); }); }; watch(w);
    U.inTurns(R.pairs, function (m) { try { var o = DP.liveOdds(m[0], m[1]); if (o) p[m[0] + '|' + m[1]] = 1 - o.loss; } catch (e) { fail(); throw e; } }, function () {   // level goes to the higher seed
      run({ n: 1500, stakes: false, round: { wi: R.wi, p: p }, alive: function () { w.at = Date.now(); return true; }, then: function (res) {
        RD = { key: w.key, res: res, round: { wi: R.wi, p: p } }; w.over = 1; if (rdWait === w) rdWait = null;
        w.cbs.forEach(function (f) { f(res); });
      }, fail: fail });
    });
  }
  // the same for a run of one's own (the Season Sim's button), once getSim has worked the round out
  DP.roundOpt = function () { var R = DP.liveRound(); return R && RD && RD.key === R.key ? RD.round : null; };
  // the season simulation (E.baseSim). When it isn't there yet (a move came in since the nightly run, an offline copy of an older day)
  // it runs a slice at a time: in one piece a phone stood still for a second. Whoever asks meanwhile waits for the same run, and when
  // the data changes under it, it starts again
  var simWait = null;
  // the season sim's result is there already, so whatever reads it (E.contention, DP.strategy) answers at once
  DP.oddsReady = function () { var E = DP.E; return !!E._bsim && E._bsim.v === E.version; };
  // (no: called instead of cb when the run breaks off)
  DP.getSim = function (cb, no) {
    if (typeof no !== 'function') no = noSim;   // (Standings and Free Agents still passed a number of seasons here: with that, nobody was told)
    var E = DP.E, R = DP.liveRound(), v = E.version, w = simWait; if (R) return roundSim(R, cb, no);
    var got = function () { return E._bsim && E._bsim.v === E.version; }; if (got()) return cb(E.baseSim());
    var ask = { cb: cb, no: no, over: U.hold() };
    if (w && w.v === v) { w.asks.push(ask); return; }
    w = simWait = { v: v, asks: [ask], at: Date.now() }; watch(w);
    var end = function (bad) { w.over = 1; if (simWait === w) simWait = null; w.asks.splice(0).forEach(function (a) { setTimeout(function () { a.over(); if (bad) a.no(); else DP.getSim(a.cb, a.no); }, 0); }); };
    setTimeout(function () {
      run({ n: 1500, alive: function () { w.at = Date.now(); if (E.version === v && !got()) return true; end(); return false; },
        then: function (res) { if (E.version === v && !got()) E._bsim = { v: v, n: 1500, res: res }; end(); }, fail: function () { end(true); } });
    }, 20);
  };

  // what the trade and pick pages read while they draw (E.baseSim, and once a playoff week is over E.openSim), worked out before they
  // do (app.js, partsOf): in one piece a slow phone stood still for two seconds, eight in the Trade Finder (December 24)
  var simTried = null;
  DP.simDue = function () {
    var E = DP.E, v = E.version; if (DP.early(0) || simTried === v) return false;
    return !DP.oddsReady() || !(E._osim && E._osim.v === v) && Object.keys(E.poWeeks()).length > 0;
  };
  DP.withOdds = function (fn) { if (DP.simDue()) DP.simFirst(fn); else fn(); };   // the same for a part of a page that comes a moment later
  // one run of a kind at a time: whoever asks meanwhile waits for it (during a playoff round, each page opened while it was under way started
  // the same run again). then() comes when it is there, or when the data has changed under it; no() when it breaks off
  var runs = {};
  function oneRun(k, o, put, then, no) {
    var E = DP.E, v = E.version, w = runs[k], ask = [then, no]; if (w && w.v === v) { w.asks.push(ask); return; }
    w = runs[k] = { v: v, asks: [ask] }; var end = function (bad) { if (runs[k] === w) delete runs[k]; w.asks.splice(0).forEach(function (a) { a[bad ? 1 : 0](); }); };
    o.n = 1500; o.alive = function () { if (E.version === v) return true; end(); return false; }; o.then = function (r) { if (E.version === v) put(r); end(); }; o.fail = function () { end(true); }; run(o);
  }
  DP.simFirst = function (done) {
    var E = DP.E, v = E.version, over = false, again = function () { if (!over) { over = true; clearTimeout(late); setTimeout(function () { DP.simFirst(done); }, 0); } }, end = function () { if (over) return; over = true; clearTimeout(late); simTried = v; done(true); },
      late = setTimeout(end, DP.partWait),   // (one that never answers; one that breaks off ends it at once. The page is drawn without it, and says itself what is wrong)
      open = function () { if (E.version !== v) return again(); if (!Object.keys(E.poWeeks()).length || E._osim && E._osim.v === v) return end(); oneRun('open', { poOpen: true }, function (r) { E._osim = { v: v, res: r }; }, open, end); };
    setTimeout(function () {
      try {
        if (DP.oddsReady()) open();
        else if (!DP.liveRound()) DP.getSim(open, end);   // (the run the newer rosters asked for, if it's under way)
        else oneRun('base', {}, function (r) { E._bsim = { v: v, n: 1500, res: r }; }, open, end);
      } catch (e) { end(); }
    }, 20);
  };

  // team summaries (payroll, DV, prospects, age) - cached per engine version
  // E.graduation's word, for people. Not projected to get there isn't "won't": the chance stands beside it ("won't graduate this season" stood next
  // to 41%, and one who graduates while he is up can't go back down). "Won't" is only for one whose club has too few games left
  var MOVE = 4;   // games in hand another club can have over his, if he is traded
  DP.gradCant = function (p, g) {
    var E = DP.E, d0 = E.dataDay(); if (g.need <= 0) return false; if (E.seasonOver()) return true;
    return !!p.nt26 && (DP.nhl.sched[p.nt26] || []).filter(function (x) { return x[0] >= d0; }).length + MOVE < g.need;
  };
  DP.gradOdds = function (g) { return U.odds(g.prob, 0, g.status === 'graduated'); };
  DP.gradSay = function (p, g) {
    return g.status !== 'stays MNR' ? g.status : DP.E.seasonOver() ? 'didn\'t graduate this season' : DP.gradCant(p, g) ? 'can\'t graduate this season' : 'not projected to graduate this season (' + DP.gradOdds(g) + ' chance)';
  };
  // a recommended starter in a Fantrax Minors slot has to be moved up first, and an MNR player on the active roster when
  // he graduates can't go back down (eighth HQ usability test: "start Gridin" with neither said on the Dashboard or Scouting)
  // (p: the player, for one whose club has too few games left: "not projected to graduate (<1% chance)" stood beside pages that say he can't)
  DP.gradText = function (g, p) {
    var E = DP.E;
    return g.cgp + '/' + g.thr + ' career GP' + (g.status === 'graduated' ? ', already past the threshold' : g.status === 'projected' ? ', projected to graduate week ' + E.weeks[g.week].n : g.status === 'stays MNR' ? (p && !E.seasonOver() && DP.gradCant(p, g) ? ', can\'t graduate this season' : ', not projected to graduate this season (' + DP.gradOdds(g) + ' chance)') : ', no NHL games projected');
  };
  // the same words for a place where they stand in brackets themselves: "38/84 career GP, not projected to graduate this season, 29% chance"
  DP.gradIn = function (g, p) { return DP.gradText(g, p).replace(/ \(([^()]*)\)$/, ', $1'); };
  // this season's dead cap in a stat tile: " · incl. $1.40M dead cap (Olivier)" (it was only a color in the cap chart. HQ usability test 10)
  DP.deadNote = function (team) {
    var E = DP.E, ps = E.penaltiesOf(team).filter(function (d) { return (d.amt[0] || 0) > 0.0005; }); if (!ps.length) return '';
    var tot = E.sum(ps.map(function (d) { return d.amt[0]; })), nm = ps.map(function (d) { return String(d.n || '').split(' ').slice(-1)[0]; });
    return ' · incl. ' + U.m(tot) + ' dead cap (' + (nm.length > 2 ? nm.slice(0, 2).join(', ') + ' +' + (nm.length - 2) : nm.join(', ')) + ')';
  };
  // the cap tile of the Dashboard and the Team Hub: the space today, and what is left of it once the IR players the projection has
  // back this season are up again (E.capWithIR, as on Contracts & Cap): $22.7M was $0.00M then. It opens the cap table, or Make
  // room when they wouldn't fit. Once the season is over, next season's (pages-planner.js)
  DP.capTile = function (t) {
    var E = DP.E, c = E.teamCap(t)[0], ir = E.capWithIR(t), two = E.lockWeek() !== null && Math.abs(ir.low - ir.space) > 0.005, over = two && ir.low < -0.0005, tm = t === DP.state.team ? undefined : t;
    var stay = c.ir - (ir.space - ir.low);   // (out for the season: his salary isn't in "with IR back", and the three numbers didn't add up)
    return (DP.capNextTile ? DP.capNextTile(t) : '') || DP.statTile('Cap space', '<span class="' + (c.space < -0.0005 ? 'bad' : '') + '">' + U.m(c.space) + '</span>' + (two ? ' <span class="unit">today</span> <span class="v2"><b' + (over ? ' class="bad"' : '') + '>' + U.m(ir.low) + '</b> with IR back</span>' : ''),
      U.m(c.total) + ' of ' + U.m(c.cap, c.adj || c.cap % 1 ? 1 : 0) + (c.adj ? ' (' + U.sm(c.adj, 1) + ' traded)' : '') + (c.ir ? ' · ' + U.m(c.ir) + ' on IR, off the cap' + (two && stay > 0.005 ? ' (' + U.m(stay) + ' of it for the season)' : '') : '') + DP.deadNote(t),
      two ? 'Once ' + ir.back.map(function (x) { return x.p.n + ' (' + U.sal(x.sal) + ')'; }).join(', ') + (ir.back.length > 1 ? ' are' : ' is') + ' back from IR' : '', over ? U.hash('cap', null, { view: 'room', for: 'back', team: tm }) : U.hash('cap', null, { view: 'cap', team: tm }));
  };
  // this week's score of a team in one line, linked to Live: "Week 13 so far: 6–7 vs Upper Darby Rats · 2 tied · 34% to win" (od: the odds,
  // once they are worked out). Nothing without a score, nor once the season is over (the two teams of the final had it there all summer)
  DP.scoreLine = function (t, od) {
    var sc = DP.league.score, g = sc && sc.week && sc.teams && DP.liveNow && !DP.E.seasonOver() ? DP.E.weekGames(sc.week).filter(function (m) { return m[1] === t || m[2] === t; })[0] : null; if (!g) return '';
    var lo = g[1] === t ? g[2] : g[1], nw = DP.liveNow(t, lo); if (!nw) return '';
    var ls = DP.scoreNow(t, lo, nw), w = DP.weekName(sc.week - 1), old = DP.scoreOld(sc); od = od || (nw.win === undefined ? null : nw);
    return (DP.scoreFeed && DP.scoreFeed.nLive() ? '<span class="badge bad"><span class="livedot" aria-hidden="true"></span> LIVE</span> ' : '') + U.wkIs(w.charAt(0).toUpperCase() + w.slice(1), sc.final, old) + U.scEst(sc) + U.scGap(sc) + ': <a href="#/live"><b class="num">' + ls[0] + '–' + ls[1] + '</b> vs ' + esc(U.teamName(lo)) + '</a>' +
      (ls[2] ? ' · ' + ls[2] + ' tied' : '') + (od && !sc.final && !old ? ' · ' + U.odds(od.win) + ' to win' : '');
  };
  // Two that "What needs me today" on the Dashboard asks for before the later code is there (part:rest in index.html): a team over the cap,
  // and five of the fourteen that were out of the race, had no such card there at all (2026-12-24; firstpage_check.js)
  // - the way to Make room (pages-makeroom.js has the rest of it) from wherever something doesn't fit under this season's cap today:
  //   short = $M missing, on top of what there is
  DP.makeRoom = { href: function (t, short) { return U.hash('cap', null, { view: 'room', for: 'now', need: Math.max(0, Math.ceil(Math.round((DP.E.teamCap(t)[0].space + (short || 0)) * 1e4) / 100) / 100), team: t === DP.state.team ? undefined : t }); } };
  // - a contract that ends this season with no rights left: an RFA or ELC whose team can re-sign him (his first decision is
  //   next summer and not the 27+ age rule) isn't a rental, even when the model's call is to let him walk (fifth HQ usability test)
  DP.pendingUFA = function (p) {
    if (!(p.yStatus && p.yStatus[1] === 'UFA' && p.ct !== 'MNR')) return false;
    var d = DP.E.nextDecision(p); return !(d && d.y === 1 && d.why !== 'age');
  };
  // the page behind each of the other tiles, on the spot where the tile's number stands (tools/test/tiles_check.js): the table's column, the
  // team's own line at the top of the page (team= when it isn't yours) or its card
  DP.tileTo = function (k, t) {
    var tm = t === DP.state.team ? undefined : t;
    return k === 'power' || k === 'value' ? '#/power?at=pw-all&col=' + (k === 'power' ? 'dp' : 'dv') : k === 'pool' ? U.hash('prospects', null, { tab: 'pipes', at: 'pp-' + t }) : U.hash(k === 'finish' ? 'standings' : 'playoffs', null, { team: tm });
  };
  // what a lineup's starters add up to, and the Team Hub's (DP.bestWeek, util.js)
  DP.starterSum = function (lu) { var E = DP.E, L = lu.F.concat(lu.D, lu.G).map(function (x) { return x.p; }); return { n: L.length, war: E.sum(L.map(function (p) { return p.WAR; })), age: E.sum(L.map(function (p) { return p.age || 27; })) / Math.max(1, L.length) }; };
  DP.hubLineup = function (t) { return DP.starterSum(DP.bestWeek(t, DP.planWeek() - 1).lu); };
  // a team's league draft picks in words: the ones it owns by year (whose they were, when not its own) and its own picks
  // traded away. The picks grid shows one year on a phone and the Team Hub had none (HQ usability test 10)
  // full: on Draft Picks itself, with what each is worth and the way to who might be there (a tester looked for both in this card)
  // the Dashboard's tile for a team that is out of it: where its two best picks of the next draft are expected, for its playoff odds of 0%
  DP.picksTile = function (t, po) {
    var y = DP.E.Y0 + 1, L = DP.E.picksOf(t).filter(function (p) { return p.year === y; }).map(function (p) { return { o: DP.E.pickOverall(p), s: DP.pickAt(p) }; }).sort(function (a, b) { return a.o - b.o; }), n = L.length - 2;
    return !L.length ? '' : DP.statTile('Your ' + y + ' picks', L.slice(0, 2).map(function (x) { return x.s; }).join(', '), (n > 0 ? 'and ' + n + ' more · ' : '') + 'round and pick on average, as the season looks now · playoff odds ' + DP.poPct(po), '', '#/picks');
  };
  DP.picksSummary = function (t, full) {
    var worth = function (p) { return full ? ' <b>' + U.fmt(DP.E.pickValue(p), 1) + '</b>' : ''; }, mine, P = ((DP.league || {}).picks || []).filter(function (p) { return p.year > DP.E.Y0; });
    var yrs = U.uniq(P.map(function (p) { return p.year; })).sort(), byR = function (a, b) { return a.round - b.round; };
    // one line a season: who owns what in 2029 was in the middle of a run-on line
    var line = function (y, l, say) { return ' <span class="pk-y"><b>' + y + '</b> <span>' + (l.length ? l.sort(byR).map(say).join(', ') : 'none') + '</span></span>'; }, at = function (y, f) { return P.filter(function (p) { return p.year === y && f(p); }); };
    var own = yrs.map(function (y) { return line(y, at(y, function (p) { return p.owner === t; }), function (p) { return 'R' + p.round + (p.orig !== t ? ' (from ' + esc(U.teamName(p.orig)) + ')' : '') + (full && y === DP.E.Y0 + 1 && !DP.early(0) ? ' at about ' + DP.pickAt(p) + ':' : '') + worth(p); }); });
    var gone = yrs.map(function (y) { var l = at(y, function (p) { return p.orig === t && p.owner !== t; }); return l.length ? line(y, l, function (p) { return 'R' + p.round + ' to ' + esc(U.teamName(p.owner)); }) : ''; }).join('');
    mine = full ? DP.E.picksOf(t) : []; var pp = mine.length && DP.pickPremium ? DP.pickPremium() : null;
    return '<p class="small"><b>Draft picks owned' + (mine.length ? ' and what each is worth, ' + U.fmt(DP.E.sum(mine.map(function (p) { return DP.E.pickValue(p); })), 1) + ' in all' : '') + ':</b>' + own.join('') + (gone ? '<b class="pk-g">Own picks traded away:</b>' + gone : '') + ' ' +
      (pp && (pp.x >= 1.5 || pp.x <= 0.67) ? '<span class="pk-pp">Our own ' + pp.n + ' trades paid about ' + (pp.x < 1 ? U.fmt(pp.x, 1) + ' times' : Math.round(pp.x) === 2 ? 'twice' : Math.round(pp.x) + ' times') + ' that for a pick, next to players (<a href="#/values">Trade Values</a>).</span> ' : '') +
      (full ? '<a class="nw" href="#/draft?at=dc-mine">Who might be there →</a>' : '<a href="#/picks">All picks →</a>') + '</p>';
  };
  DP.minorsNote = function (ps) {
    var m = (ps || []).filter(function (p) { return p && p.fs === 'M'; }); if (!m.length) return '';
    var could = m.filter(function (p) { var g = p.ct === 'MNR' && DP.E.graduation(p); return g && g.status !== 'graduated' && !DP.gradCant(p, g); }).length;
    // a player already past the line stays on the active roster for good once moved up (tenth HQ usability test: the
    // note warned only about graduating later)
    var done = m.filter(function (p) { return p.ct === 'MNR' && DP.E.graduation(p).status === 'graduated'; });
    return m.map(function (p) { return esc(p.n) + (p.ct === 'MNR' ? ' (' + DP.gradIn(DP.E.graduation(p), p) + ')' : ''); }).join(', ') + (m.length > 1 ? ' are' : ' is') + ' in a Minors slot: move ' + (m.length > 1 ? 'them' : 'him') + ' up in Fantrax first.' +
      (done.length ? ' ' + done.map(function (p) { return esc(p.n); }).join(' and ') + (done.length > 1 ? ' have' : ' has') + ' already graduated, so once moved up ' + (done.length > 1 ? 'they stay' : 'he stays') + ' on the active roster for good (no going back to the minors).' : '') +
      (could ? ' A player on the active roster when he graduates can\'t be moved back down to the minors.' : '');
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
  // bringing in the team's own players from outside Active + Bench, in words: up from a Minors slot, off an IR slot ("calling up
  // Zach Hyman" was said of a star coming off IR). how: 'Ing', 's' or ''; fmt(p) = his name
  DP.callUps = function (ps, how, fmt) {
    var on = function (ir) { return ps.filter(function (p) { return (p.fs === 'IR') === ir; }).map(fmt).join(', ').replace(/, ([^,]*)$/, ' and $1'); }, M = on(false), I = on(true);
    var v = how === 'Ing' ? ['Calling up ', M ? 'taking ' : 'Taking '] : how === 's' ? ['calls up ', 'takes '] : ['call up ', 'take '];
    return (M ? v[0] + M : '') + (M && I ? ' and ' : '') + (I ? v[1] + I + ' off IR' : '');
  };
  // this season's cap space with a lineup check's call-ups in and the moves under Roster room made: an injured player who goes to IR for one who
  // comes off it takes his salary along ("clear $0.50M of cap first" beside "cap space after all of it: $1.00M". 2026-12-24)
  DP.callUpCap = function (team, chk) { return Math.round(1e4 * ((chk.irCap ? chk.irCap.space : DP.E.teamCap(team)[0].space) + (chk.room ? DP.E.sum(chk.room.moves.map(function (x) { return x.how === 'minors' ? 0 : x.free; })) : 0))) / 1e4; };
  // the roster-room line for a lineup check whose call-ups go past the Active + Bench limit (tenth HQ usability test:
  // "4 changes" that made it 25 of 23 with 5 on a 3-man bench, the 2 moves to make room never named)
  DP.roomText = function (chk, html) {
    var R = chk && chk.room; if (!R) return '';
    var up = chk.start.map(function (x) { return x.p; }).filter(function (p) { return p.fs === 'M' || p.fs === 'IR'; });
    var after = DP.callUpCap(R.team || DP.state.team, chk);
    // no call-ups: the roster itself is over the limit
    return (up.length ? DP.callUps(up, 'Ing', function (p) { return html ? ui.plink(p) : esc(p.n); }) + ' puts ' + (R.now + R.up) + ' players on Active + Bench' : 'Active + Bench holds ' + R.now + ' players') + ' (max ' + R.lim + '), so ' + R.over + ' more ' + (R.over > 1 ? 'have' : 'has') + ' to go: ' +
      R.moves.map(function (x) { return DP.roomMoveText(x, html); }).join(', ') + (R.short ? ' (and ' + R.short + ' more with no free option)' : '') + '. ' + DP.sy(0) + ' cap space after all of it: ' + U.m(after) + '. ' +
      (R.alt.length ? 'Other options: ' + R.alt.map(function (x) { return DP.roomMoveText(x, html); }).join(', ') + '. ' : '') +
      (up.length ? 'Without ' + (up.length > 2 ? 'those ' + up.length : up.map(function (p) { return esc(p.n); }).join(' and ')) + ', the best lineup projects ' + U.fmt(R.eStay, 2) + ' expected cats (vs ' + U.fmt(chk.eOpt, 2) + ').' : '');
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
      var o = DP.liveNow(g[2], g[1]), ls = DP.scoreNow(g[2], g[1], o); if (!ls) return; if (ls[0] + ls[1]) played = true;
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
  // the weeks its category ranks are about, in words: once the last regular lineups have locked none is to come, and they are the
  // average week of today's roster (E.teamCats)
  DP.catsOver = function () { return DP.E.openFrom() < DP.E.REG_WEEKS ? 'over the regular-season weeks still to come' : 'in an average week of the regular season'; };
  DP.teamSummary = function () {
    var E = DP.E;
    // categories: the weeks still to come, as the pages that show them say, and as Category Insights' "Rest of season" (they
    // counted every week from the first: a team was 11th in SV% here and 8th there)
    var from = E.openFrom(); if (DP._ts && DP._ts.v === E.version && DP._ts.f === from) return DP._ts.d;
    var cats = E.teamCats(null, from), out = {};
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
    // power score: 55% this season (expected cat win%), 35% dynasty value, 10% prospect pool (z-scores); this season
    // doesn't count while its auction is to come (DP.early)
    var z = function (k) {
      var vals = E.teams.map(function (t) { return k === 'pct' ? out[t].exp.pct : out[t][k]; });
      var m = E.sum(vals) / vals.length, sd = Math.sqrt(E.sum(vals.map(function (v) { return (v - m) * (v - m); })) / vals.length) || 1;
      E.teams.forEach(function (t, i) { out[t]['z_' + k] = (vals[i] - m) / sd; });
    };
    ['pct', 'dv', 'pros'].forEach(z); var now = !DP.early(0);
    E.teams.forEach(function (t) { var o = out[t]; o.power = (now ? 0.55 * o.z_pct : 0) + 0.35 * o.z_dv + 0.10 * o.z_pros; });
    var order = E.teams.slice().sort(function (a, b) { return out[b].power - out[a].power; });
    order.forEach(function (t, i) { out[t].prank = i + 1; });
    var pOrder = E.teams.slice().sort(function (a, b) { return out[b].pros - out[a].pros; });
    pOrder.forEach(function (t, i) { out[t].prosRank = i + 1; out[t].prosGrade = ui.gradeOf(1 - i / (E.teams.length - 1)); });
    DP._ts = { v: E.version, f: from, d: out, order: order };
    return out;
  };

  // what the dynasty power rank adds up
  DP.powerOf = function () { return (DP.early(0) ? '' : 'now + ') + 'dynasty + prospects'; };

  function nextMatch(team) { // the matchup your lineup changes apply to now (next lock)
    var E = DP.E, lw = E.lockWeek(); if (lw === null) return null;
    for (var n = lw + 1; n <= E.NW; n++) { var g = E.weekGames(n).filter(function (m) { return m[1] === team || m[2] === team; })[0]; if (g) return g; }
    return null;
  }

  // ------------------------------------------------------------ shared: Fantrax lineup lock + lineup check
  DP.lockText = function (wi) {
    var E = DP.E, t = E.lockTime(wi); if (!t) return '';
    var s = U.leagueTime(t, { weekday: 'short', month: 'short', day: 'numeric' }) + U.ownTime(t);
    var ms = t - E.now(); if (ms <= 0) return 'locked ' + s;
    var d = Math.floor(ms / 864e5), hh = Math.floor(ms % 864e5 / 36e5), mm = Math.floor(ms % 36e5 / 6e4);
    return 'locks ' + s + ' (in ' + (d ? d + 'd ' + hh + 'h' : hh ? hh + 'h ' + mm + 'm' : mm + 'm') + ')';
  };
  // the day a week's lineups lock, "Mon, Jan 4": the last chance to send a graduating player down is the lock of the week he gets there
  // in, not the day he does (his page under Prospects, What needs me today, Commissioner Checks)
  DP.lockDay = function (w) { return DP.E.lockTime(w).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'America/New_York' }); };
  DP.fsTag = function (p) {
    return p && p.gm && p.fs && p.fs !== 'A' ? '<span class="fs ' + esc(p.fs) + '" title="Slot in Fantrax right now' + (DP.E.offCap(p) === 'IR' ? ': off the ' + DP.sy(0) + ' cap while on IR' : DP.E.offCap(p) === 'M' && p.sal26 > 0 ? ': off the ' + DP.sy(0) + ' cap while in the minors' : '') + '">' + (p.fs === 'IR' ? 'IR slot' : esc((DP.SLOT_NAME || {})[p.fs] || p.fs)) + '</span>' : '';   // (IR alone is the injury badge)
  };
  // over: the card it stands under ("What needs me today"), if that has said when this week locks: said once on a page
  DP.lineupCheckHtml = function (team, compact, over) {
    var E = DP.E, wi = E.lockWeek();
    if (wi === null) return '<p class="muted small">No lineup locks left this season.</p>';
    var S0 = DP.poStatus ? DP.poStatus(team) : null;
    if (S0 && S0.out) return '<p class="muted small">No lineups left to set: ' + esc(U.teamName(team)) + ' ' + esc(S0.text) + '.</p>';
    var chk = DP.lineupChk(team, wi), w = E.weeks[wi], lab = U.wk(w);
    var lock = DP.lockText(wi), head = '<b>' + lab + '</b>' + (over && lock && over.textContent.indexOf(lock.replace(/^locks | \(in .*/g, '')) >= 0 ? '' : ' ' + esc(lock)) + (chk && chk.opp ? ' · vs ' + esc(U.teamName(chk.opp)) : '');
    if (!chk) return compact ? '' : '<p class="small">' + head + '</p><p class="small muted">No Fantrax lineup found for this team yet (no players in Active slots).</p>';
    var gap = chk.eOpt - chk.eSet, fine = gap < 0.05 && !chk.hurt.length && !chk.dead.length;
    // (a day-to-day player counts as healthy until the lock, so his number is said as what it is: "about 3.1 expected" stood
    // here and "~1.7" for the same games in the lineup below it)
    var gamesNote = function (p, m, N) {
      var iw = p.inj && E.injWeek ? E.injWeek(p, wi) : null; if (!p.inj || m === undefined || m === null) return '';
      if (iw && m - iw.curve >= 0.2) return ', about ' + U.fmt(m, 1) + ' if he\'s back; players listed like him played ' + U.fmt(iw.curve, 1);
      return m < N - 0.2 ? ', about ' + U.fmt(m, 1) + ' expected' : '';
    };
    // a listed injury (DTD too) shows on the suggestion, with the games the model expects him to play: the expected cats
    // already count it, but a manager deciding needs to see it (third HQ usability test: a DTD player suggested bare)
    var nm = function (x) { var p = x.p || x, g = E.games(p, wi), N = g.N || 0, m = g.m; return ui.plink(p) + DP.fsTag(p) + (p.inj ? ' ' + ui.injBadge(p) : '') + ' <span class="faint small">' + N + (N === 1 ? ' game' : ' games') + gamesNote(p, m, N) + '</span>'; };
    var why = function (p) { return E.injuredOut(p, wi) ? ' <span class="bad small">' + esc(p.inj[0]) + '</span>' : !E.games(p, wi).N ? ' <span class="bad small">no games</span>' : !p.r ? ' <span class="bad small">no projection</span>' : ''; };
    if (compact) {
      if (fine) return '<div class="callout good">✓ Your Fantrax lineup for ' + head + ' needs no change (' + U.fmt(chk.eSet, 1) + ' expected cats' + (chk.start.length ? '; ' + chk.start.length + ' swap' + (chk.start.length > 1 ? 's' : '') + ' would be a wash' : '') + ').</div>';
      return '<div class="callout warn"><b>Lineup check</b>, ' + head + ': as set in Fantrax' + esc(U.fxAsOf()) + ' you project <b>' + U.fmt(chk.eSet, 2) + '</b> cats, the best lineup <b>' + U.fmt(chk.eOpt, 2) + '</b>.' +
        (chk.start.length ? ' Start ' + chk.start.slice(0, 3).map(nm).join(', ') + (chk.start.length > 3 ? ' +' + (chk.start.length - 3) + ' more' : '') + (chk.sit.length ? ' over ' + chk.sit.slice(0, 3).map(function (x) { return ui.plink(x.p) + why(x.p); }).join(', ') + (chk.sit.length > 3 ? ' +' + (chk.sit.length - 3) + ' more' : '') : '') + '.' : '') +
        (chk.irCap && DP.callUpCap(team, chk) < 0 ? ' <span class="bad">Activating from IR or the minors puts you ' + U.m(-DP.callUpCap(team, chk)) + ' over the cap.</span>' : '') +
        (chk.room ? ' ' + DP.roomText(chk, true) : '') +
        ' <a href="#/team/' + encodeURIComponent(team) + '">Details →</a></div>';
    }
    var shape = DP.lineupShape(team);
    var h = '<p class="small">' + head + '</p>' + (shape ? '<div class="callout warn small">The lineup in Fantrax has <b>' + shape + '</b>: it has to be set again before the lock.</div>' : '') + '<div class="stats" style="margin:6px 0 10px">' +
      DP.statTile('As set in Fantrax', U.fmt(chk.eSet, 2), 'expected cats of 15') + DP.statTile('Optimal', U.fmt(chk.eOpt, 2), 'best ' + U.rule('lineup')) +
      DP.statTile('Left on the table', U.fmt(DP.lineupGain(chk), 2), 'expected category wins') + '</div>';
    if (fine) h += '<div class="callout good">✓ ' + (chk.start.length ? 'The swaps below would be a wash (under 0.05 expected cats)' : 'No change to this lineup gets you more than a wash (0.05 expected cats)') + '.</div>';
    if (chk.start.length) h += '<div class="grid g2"><div><h3 class="small">Start</h3><ul class="list-plain">' + chk.start.map(function (x) { return '<li>' + ui.pos(x.p) + '<span>' + nm(x) + '</span></li>'; }).join('') + '</ul></div>' +
      (chk.sit.length ? '<div><h3 class="small">Sit</h3><ul class="list-plain">' + chk.sit.map(function (x) { return '<li>' + ui.pos(x.p) + '<span>' + nm(x) + (x.p.inj && E.injuredOut(x.p, wi) ? '' : why(x.p)) + '</span></li>'; }).join('') + '</ul></div>' : '') + '</div>';   // nm has the injury badge; nobody sits for a starting spot that was empty
    if (chk.room) h += '<div class="u-mts callout warn small"><b>Roster room.</b> ' + DP.roomText(chk, true) + '</div>';
    var extra = chk.hurt.concat(chk.dead).filter(function (p, i, a) { return a.indexOf(p) === i && !chk.sit.some(function (x) { return x.p === p; }); });
    if (extra.length) h += '<p class="small warn">Active in Fantrax but not expected to play: ' + extra.map(function (p) { return ui.plink(p) + why(p); }).join(', ') + '.</p>';
    if (chk.gFailSet > 0.12) h += '<p class="small bad">Goalie minimum: your set lineup has ' + U.an(U.odds(chk.gFailSet)) + ' chance of fewer than ' + (E.RULES.goalieMinGP || 2) + ' goalie GP (optimal: ' + U.odds(chk.gFailOpt) + ').</p>';
    var capL = chk.irCap ? DP.callUpCap(team, chk) : 0;
    if (chk.irCap) h += '<p class="small ' + (capL < 0 ? 'bad' : 'muted') + '">Moving the suggested starters up from IR or the minors puts ' + U.sal(chk.irCap.sal) + ' back on the ' + DP.sy(0) + ' cap: space drops from ' + U.m(chk.irCap.space + chk.irCap.sal) + ' to ' + U.m(chk.irCap.space) + (chk.room ? ', before the moves under Roster room' : '') + (capL < 0 ? '. That doesn\'t fit, so clear room first (only Active and Bench slots count against the cap). <a class="nw" href="' + DP.makeRoom.href(team, -chk.irCap.space) + '">Cheapest ways →</a>' : chk.room ? '.' : ' (only Active and Bench slots count against the cap).') + '</p>';
    if (chk.gradRisk && chk.gradRisk.length) h += '<p class="small warn">Graduation watch: ' + chk.gradRisk.map(function (x) { return ui.plink(x.p) + ' (' + DP.gradIn(x.g, x.p) + ')'; }).join(', ') + '. A player on the active roster when he graduates can\'t be moved back down to the minors.</p>';
    if (chk.start.some(function (x) { return x.p.fs === 'M'; })) h += '<p class="small muted">Players in Minors slots have to be moved up in Fantrax first (Active + Bench max ' + DP.E.rosterLimit() + ').</p>';
    if (DP.mycats && DP.mycats.on(team).length) h += '<p class="small">This check counts all ' + E.NC + ' categories, ' + DP.mycats.names(DP.mycats.on(team)) + ' too. The lineup without the ones you\'re giving up is on the <a href="' + U.hash('matchup', null, { w: wi + 1 }) + '">Weekly Matchup</a>.</p>';
    var own = team === DP.state.team, url = own && (DP.league.fantrax || {}).url;
    if (chk.opp || url) h += '<p class="u-mts controls">' + (chk.opp ? '<a class="btn sm" href="' + U.hash('matchup', null, { view: 'try', w: wi + 1, from: 'set', team: own ? '' : team }) + '">' + ui.icon('swap') + (own ? 'Try your own changes' : 'Try other lineups') + '</a>' : '') + (url ? '<a class="btn sm" href="' + esc(url) + '" target="_blank" rel="noopener">Set it in Fantrax ↗</a>' : '') + '</p>';
    h += '<p class="small muted">Lineups ' + (DP.live.state === 'ok' ? 'as Fantrax had them at ' + esc(U.tie(DP.live.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))) : 'from the nightly Fantrax sync (' + esc(U.fxText() || ((DP.league.fantrax || {}).fetched || '').slice(0, 16).replace('T', ' ') + ' UTC') + ')') + '. Opponent uses their Fantrax lineup too. Injuries from Daily Faceoff.</p>';
    return h;
  };

  // ------------------------------------------------------------ shared: traded cap space
  // 'own cap $108.0M: league $104M +$4.0M from Bethesda Bullies (Nov 12)' for a team whose cap isn't the league cap, else ''. As HTML: names are escaped here, not again where it's used
  DP.capTradeNote = function (team) {
    var E = DP.E, adj = E.capAdj(team)[0] || 0;
    if (Math.abs(adj) < 0.001) return '';
    var mv = E.capMoves(team), sum = E.sum(mv.map(function (m) { return m.amt; }));
    // the log's own entry carries the snapshot times U.moveDate reads (E.capMoves keeps the day only)
    var logged = function (m) { return (DP.league.moves || []).filter(function (x) { return x.type === 'cap' && x.d === m.d && (x.to === team || x.from === team); })[0] || m; };
    var parts = mv.map(function (m) { return (m.amt > 0 ? '+' : '-') + U.m(Math.abs(m.amt), 1) + (m.other ? (m.amt > 0 ? ' from ' : ' to ') + esc(U.teamName(m.other)) : '') + ' (' + esc(U.moveDate(logged(m))) + ')'; });
    if (Math.abs(sum - adj) > 0.001) parts = [(adj > 0 ? '+' : '-') + U.m(Math.abs(adj), 1) + ' of traded cap space']; // the log doesn't add up to Fantrax's figure: state the figure
    return 'own cap ' + U.m(E.capOf(team, 0), 1) + ': league $' + E.capY(0) + 'M ' + parts.join(' ');
  };

  // ------------------------------------------------------------ shared: league activity (nightly Fantrax diffs + live changes)
  // who got what in a trade, one line; name(team code) = how a team is written
  DP.tradeGot = function (tr, name, link) {
    return (link ? '<a href="' + DP.tradeHref(tr) + '" title="What it is worth today">Trade</a>: ' : '<b>Trade</b>: ') + tr.teams.map(function (t) {
      var got = tr.moves.filter(function (m) { return m.to === t; });
      return name(t) + ' got ' + (got.length ? got.map(function (m) { var p = m.id && DP.E.byId[m.id]; return p ? ui.plink(p) : m.kind === 'cap' ? U.m(m.amt) + ' of cap space' : esc(U.fxLabel(m.label)).replace(/^\d+ R\d+/, '<span class="nw">$&</span>'); }).join(', ') : 'nothing listed');
    }).join('; ');
  };
  // a trade's own address: its date and teams (a number behind them when the same teams traded twice that day)
  DP.tradeKey = function (tr) {
    var of = function (x) { return x.date + '-' + x.teams.slice().sort().join('-'); }, k = of(tr), same = ((DP.league && DP.league.trades) || []).filter(function (x) { return of(x) === k; }), i = same.indexOf(tr);
    return k + (i > 0 ? '-' + (i + 1) : '');
  };
  DP.tradeHref = function (tr) { return U.hash('history', null, { trade: DP.tradeKey(tr) }); };
  DP.activityHtml = function (limit) {
    var E = DP.E, L = DP.league, items = [];
    // (changes since the nightly build are in the log too, marked live: assets/js/live.js, live.log)
    var now = E.now().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), day = function (m) { return m.live ? '<span class="badge good">' + (U.moveDay(m) === now && !U.moveSpan(m) ? 'today' : esc(U.moveDate(m))) + '</span> ' : '<span class="faint small">' + esc(U.moveDate(m)) + '</span> '; };
    var told = [];   // a trade is one line, not one for every player and pick in it
    (L.moves || []).slice().reverse().forEach(function (m) {
      var tr = E.tradeOf(m);
      if (tr) { if (told.indexOf(tr) < 0) { told.push(tr); items.push('<li>' + day(m) + '<span>' + DP.tradeGot(tr, function (t) { return esc(U.teamName(t)); }, true) + '</span></li>'); } return; }
      var p = m.type === 'pick' || m.type === 'cap' ? null : E.byId[m.id], who = p ? ui.plink(p) : esc(m.n || m.id), money = m.ct === 'MNR' ? 'MNR' : esc(m.ct) + ' ' + U.sal(m.sal / 1e6);
      var txt = m.type === 'cap' ? '<span class="pos">$</span> Cap space ' + U.m(m.amt / 1e6) + ': ' + (m.from && m.to ? esc(U.teamName(m.from)) + ' → ' + esc(U.teamName(m.to)) : m.to ? 'added to ' + esc(U.poss(U.teamName(m.to))) + ' cap' : 'taken off ' + esc(U.poss(U.teamName(m.from))) + ' cap')
        : m.type === 'add' ? esc(U.teamName(m.to)) + ' added ' + who + ' (' + money + ')' : m.type === 'drop' ? esc(U.teamName(m.from)) + ' dropped ' + who + (m.ct && m.ct !== 'MNR' ? ' (' + money + ')' : '')
        : m.type === 'move' || m.type === 'pick' ? (m.type === 'pick' ? esc(U.fxLabel(m.n)) : who) + ': ' + esc(U.teamName(m.from)) + ' → ' + esc(U.teamName(m.to)) : who + ' (' + esc(U.teamName(m.to)) + '): ' + esc(m.was[0]) + ' ' + U.m(m.was[1] / 1e6) + ' → ' + money;
      items.push('<li>' + day(m) + '<span>' + txt + '</span></li>');
    });
    if (!items.length) return '<p class="small muted">No roster moves logged yet. From ' + ((L.fantrax || {}).fetched ? U.date(new Date(L.fantrax.fetched.slice(0, 10) + 'T12:00:00Z')) : 'the first refresh') + ' on, every add, drop, trade and contract change in Fantrax is logged here each night (and changes since then show up live).</p>';
    return '<ul class="list-plain small act-l">' + items.slice(0, limit || 12).join('') + '</ul>' + (items.length > (limit || 12) ? '<p class="small muted u-mts">' + (items.length - (limit || 12)) + ' older moves in the <a href="#/feed?view=moves">League Feed</a>.</p>' : '');
  };

  // ------------------------------------------------------------ Dashboard
  // its cards, in the order it has them (dash.js). "What needs me today" isn't one: it stays first
  var PICK = {};   // the "Best pickup" line as last worked out: {k: team|week, t: its text, '' when nobody helps enough}
  var HOME = DP.dash.page('home', { key: 'dash', name: 'Dashboard', cards: [['week', 'Your week', 1], ['since', 'Since your last visit'], ['tiles', 'Your numbers', 1], ['news', 'New on the site'], ['board', 'Around the league'], ['activity', 'League activity']],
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
      // the playoff round being played; on the Monday before the lock, when the week before it is over, the round to come
      var wk0 = E.weeks[E.nowWeek()], next = wk0 && Date.parse(wk0.end) / 864e5 < etDay(E.now()) ? E.weeks[E.nowWeek() + 1] : null, po = next || wk0;
      // with a team, this week's score is the line under the title: it's what somebody who comes back every day looks for first, and on a
      // phone its card is a swipe down, under what needs doing (errand test of December 24)
      var sLine = me && !edit && on('week') ? DP.scoreLine(me) : '';
      if (sLine && !DP.league.score.final && !DP.scoreOld(DP.league.score) && !/ to win$/.test(sLine)) sLine += '<span style="visibility:hidden"> · 50% to win</span>';   // the odds come a moment later: their place, or everything below moves down a line on a phone
      h += '<div class="page-head"><h1>Dynasty Puck HQ</h1><p class="sub"' + (sLine ? '><span id="home-score">' + sLine + '</span>' + (next && next.po ? ' · ' + U.wk(next, 'in') + ' is next' : '') : '>' + esc(DP.meta.season) + ' · ' + E.teams.length + ' teams · 15 weekly H2H categories · weekly lineup lock · ' +
        (days > 0 ? 'Week 1 starts ' + U.date(new Date(E.weeks[0].start + 'T12:00:00Z')) + ' (' + days + ' day' + (days === 1 ? '' : 's') + ')' : E.seasonEnd() && E.now() > E.seasonEnd() ? 'season over' : po && po.po ? U.wk(po, 'in') + (next ? ' is next' : ' this week') : 'season underway') +
        (dlDays !== null ? ' · trade deadline ' + esc(E.deadlineText()) : '')) + '</p></div>';
      // what this team needs from its manager now, first thing on the page (needs.js); the week panel below keeps the rest
      var needs = !me || !DP.needsCard ? '' : edit ? ' ' : DP.needsCard(me);
      if (!edit && DP.noticeHtml) h += DP.noticeHtml();   // the commissioner's line, before anything else (league-notes.js)
      var top = h; h += needs;
      // with a team picked, your week comes first and these two follow it: the tour nudge right under your team's card (until
      // the tour is opened or hidden; a new manager who picked a team first used to get only the changelog: HQ usability test
      // 10), the site news after the numbers
      var due = !!(DP.newLookDue && DP.newLookDue()), nudge = ''; if (DP.newsCard && !due && on('news')) C.news = DP.newsCard();   // due: "what's different" is on this page now (pages-tour.js)
      if (me && !due && !U.store.get('tourSeen', false)) nudge = '<div class="callout info pl-step" id="tour-nudge"><span>New to the site? <button type="button" class="btn sm primary" data-act="showme">Show me around</button> goes over the real pages in two or three minutes. <a href="#/tour">Start Here</a> has it in writing, then <a href="#/rules">the league rules</a> (roster slots, contract types, the cap). <a href="#/yours">Pick your colors</a>, too.</span> <button type="button" class="btn sm ghost" data-tourhide>Hide</button></div>';
      if (nudge && DP.newHere && DP.newHere()) { h = top + nudge + needs; nudge = ''; }   // the first visits on this device: before anything else (it stood three screens down on a phone)
      if (!me && !due) pin += '<div class="callout info">New here? <button type="button" class="btn sm primary" data-act="showme">Show me around</button> goes over the real pages in two or three minutes; <a href="#/tour">Start Here</a> has it in writing.</div>';
      var sc = DP.league.score, scGames = sc && sc.week && sc.teams ? DP.E.weekGames(sc.week) : [], fin = !!sc && (sc.final || DP.scoreOld(sc));   // fin: no odds for a week whose days are over, scored to the end or not
      // categories each side leads right now (the scoreboard's own count) and the odds with the rest of the week simulated
      // the score is drawn at once (DP.liveNow); the win odds simulate the rest of each week 3,000 times a matchup (a
      // quarter of a second for the seven on a phone-speed CPU), so they are added a matchup per turn once the page is up
      // (od null until then), unless they are already worked out
      var wkT = function (n) { var s = DP.weekName(n - 1); return s.charAt(0).toUpperCase() + s.slice(1); };   // "Week 14", "Playoffs round 1"
      var pickText = null, pickKey = '', oddsLater = [], yOdds = null, stakesLine = function () {};
      var mpText = function (g, lv) {   // the mini-board line under a matchup: categories tied, the favourite's odds; a finished playoff matchup: who goes on
        var x = lv ? lv.ls : [0, 0, E.NC], odds = lv && lv.od && !fin ? esc(DP.oddsText(g[1], g[2], lv.od)) : '';
        var up = sc.final && E.weeks[sc.week - 1].po ? DP.poThrough(g[1], g[2], sc.week) : null;
        return [x[2] ? x[2] + ' tied' : '', odds, up ? '<b>' + esc(U.teamName(up)) + '</b> ' + (E.champion() ? 'won the title' : 'goes through') + (x[0] === x[1] ? ' as the higher seed (the site\'s assumption)' : '') : ''].filter(Boolean).join(' · ') + '&nbsp;';
      };
      var liveOf = function (a, b) { var nw = DP.liveNow ? DP.liveNow(a, b) : null; return nw ? { od: nw.win === undefined ? null : nw, ls: DP.scoreNow(a, b, nw) } : null; };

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
            var probs = E.matchupProbs(DP.weekLu(me, nm[0] - 1), DP.weekLu(opp, nm[0] - 1));
            pr = E.sum(probs.map(function (x) { return x.w + x.t / 2; }));
          }
          // this week, live
          var live = '';
          if (lg && DP.liveOdds) {
            var lo = lg[1] === me ? lg[2] : lg[1], lv = liveOf(me, lo), od = lv && lv.od, ls = lv ? lv.ls : [0, 0, E.NC], nLv = DP.scoreFeed ? DP.scoreFeed.nLive() : 0;
            yOdds = function (od) { return od && !fin ? '<div class="yw-bar" title="Chance to win the week (the rest of it simulated)"><span style="width:' + (od.win * 100).toFixed(0) + '%"></span></div><div class="small muted">' + DP.oddsText(me, lo, od, true) + '</div>' + gmLine(sc, me) : ''; };
            if (lv && !od && !fin) oddsLater.push({ a: me, b: lo, hero: 1 });
            live = '<div class="yw-live"><a class="yw-in" href="#/live"><div class="yw-k">' + (nLv ? '<span class="badge bad"><span class="livedot" aria-hidden="true"></span> LIVE</span> ' : '') + U.wkIs(wkT(sc.week), sc.final, fin) + U.scEst(sc) + U.scGap(sc) + '</div>' +
              '<div class="yw-score">' + U.teamBadge(me) + '<b class="num">' + ls[0] + '</b><span class="muted">–</span><b class="num">' + ls[1] + '</b>' + U.teamBadge(lo) + '</div>' +
              '<div class="small">vs ' + esc(U.teamName(lo)) + (ls[2] ? ' · ' + ls[2] + ' tied' : '') + '</div>' +
              '<div data-yodds>' + yOdds(od) + '</div>' +
              '</a><a class="yw-flow" href="#/live?flow=1" data-ywf="' + sc.week + '|' + esc(me) + '|' + esc(lo) + '"></a><div class="small" data-stakes></div></div>';
          }
          // the week that has locked and has no score yet (until the first live score, or all evening when none comes): whom it is against stood nowhere
          var nwk = E.nowWeek(), vsNow = !E.seasonOver() && nwk >= 0 && !DP.weekPast(nwk + 1) && !(sc && sc.week > nwk) ? E.opponent(me, nwk) : null;
          // next lock + to-do list
          var chk = needs || wiL === null ? null : DP.lineupChk(me, wiL), todo = [];
          if (wiL !== null && !needs) {
            var wl = E.weeks[wiL], wlab = U.wk(wl);
            if (!chk) todo.push(['warn', '🔒', 'No Fantrax lineup found for ' + wlab + ' yet.', '#/team/' + encodeURIComponent(me)]);
            // swaps worth less than 0.05 expected cats are a wash, not changes (fourth HQ usability test: "3 changes worth
            // 0.0"); every change is named, three at most and then a count (the third went unnamed)
            else if (chk.start.length && chk.eOpt - chk.eSet >= 0.05) todo.push([chk.eOpt - chk.eSet > 0.3 ? 'bad' : 'warn', '🔒', wlab + ' lineup: ' + chk.start.length + ' change' + (chk.start.length > 1 ? 's' : '') + ' worth ' + U.sgn(DP.lineupGain(chk), 2) + ' expected cats (' + U.fmt(chk.eSet, 2) + ' → ' + U.fmt(chk.eOpt, 2) + (chk.opp ? ' vs ' + esc(U.oppSetText()) : '') + '; start ' + chk.start.slice(0, 3).map(function (x) { return esc(x.p.n); }).join(', ') + (chk.start.length > 3 ? ' +' + (chk.start.length - 3) + ' more' : '') + ')', '#/team/' + encodeURIComponent(me)]);
            if (chk && chk.start.length && chk.eOpt - chk.eSet >= 0.05) { var mn = DP.minorsNote(chk.start.map(function (x) { return x.p; })); if (mn) todo.push(['warn', '⬆', mn, '#/team/' + encodeURIComponent(me)]); if (chk.room) todo.push(['warn', '📋', DP.roomText(chk), '#/team/' + encodeURIComponent(me)]); }
            else if (chk) todo.push(['good', '✓', wlab + ' lineup needs no change (' + U.fmt(chk.eSet, 1) + ' expected cats' + (chk.opp ? ' vs ' + esc(U.oppSetText()) : '') + (chk.start.length ? '; ' + chk.start.length + ' swap' + (chk.start.length > 1 ? 's' : '') + ' would be a wash' : '') + ')', '#/team/' + encodeURIComponent(me)]);
            if (chk && chk.irCap && DP.callUpCap(me, chk) < 0) todo.push(['bad', '💰', 'Activating those players puts you ' + U.m(-DP.callUpCap(me, chk)) + ' over the cap: clear room first', '#/team/' + encodeURIComponent(me)]);
            if (chk && chk.gFailSet > 0.12) todo.push(['bad', '🥅', wlab + ': ' + U.odds(chk.gFailSet) + ' chance of missing the ' + (E.RULES.goalieMinGP || 2) + '-goalie-GP minimum with your set lineup', '#/team/' + encodeURIComponent(me)]);
          }
          if (DP.irTodo && !needs) todo = todo.concat(DP.irTodo(me));
          if (DP.wjcTodo && !needs) { var wj = DP.wjcTodo(me); if (wj) todo.push(wj); }
          if (DP.calendarData && E.nowWeek() !== null && E.nowWeek() >= 0 && !(PS && !lg)) { // who plays today (Eastern date), during a fantasy week
            var tdt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(E.now()), tday = E.dayIndex(tdt);
            var tnt = sc && sc.live && sc.live.date === tdt ? sc.live.games : [], tdone = tnt.length > 0 && tnt.every(function (g) { return g.st === 'final'; });   // the night's games are over: nobody has one still to come
            var cal = DP.calendarData(me, E.nowWeek()), di = cal ? cal.days.indexOf(tday) : -1, st = di >= 0 ? cal.perDay[di] : 0;   // skaters, as the calendar counts them
            var stw = cal && cal.set ? 'starting skaters' : 'projected starting skaters';
            var off = !tnt.length && DP.idleDays && DP.idleDays(E.nowWeek()).indexOf(tday) >= 0 ? DP.idleText(E.nowWeek()) : '';   // the holiday break: "none of your skaters has a game" read as bad news
            if (di >= 0 && !tdone) todo.push(['', '🌙', off ? off : 'Today: ' + (st ? st + ' of your ' + stw + (st === 1 ? ' has' : ' have') + ' a game' : 'none of your ' + stw + ' has a game'), U.hash('calendar', null, { w: E.nowWeek() + 1 })]);   // this week (the calendar alone opens on the week being planned)
          }
          if (DP.pickupData && wiL !== null && E.opponent(me, wiL) && !DP.early(0)) {   // (not before the auction: it fills the lineup first)
            // the best free-agent add for the next lock, when it really helps. It tries some sixty of them, so the line comes after the
            // first look (put, below); until then its place is kept (two lines, as it mostly takes), with the last answer in it when there is one
            var pickFor = 'Best pickup for ' + (E.weeks[wiL].po ? 'the playoffs' : 'week ' + E.weeks[wiL].n) + ': '; pickKey = me + '|' + wiL;
            pickText = function () {
              var pk = DP.pickupData(me, wiL, 40), top = pk && pk.good[0], nGo = top ? DP.roomDrops(top.R) : 0;
              return top && top.gain >= 0.15 && top.net >= E.WASH ? pickFor + esc(top.p.n) + ' (' + top.g + ' games, ' + U.sgn(top.gain, 1) + ' expected cats vs ' + esc(U.teamName(pk.opp)) + (pk.punt.length ? ', without ' + DP.mycats.names(pk.punt) : '') + ')' + (nGo ? '. ' + (nGo > 1 ? nGo + ' players' : 'One player') + ' would have to be dropped' + (top.R.up.length ? ': that lineup also ' + DP.callUps(top.R.up, 's', function (p) { return esc(p.n); }) : '') : '') + (top.room < 0 ? '. ' + U.m(-top.room) + ' over the cap after it' : '') : '';
            };
            var pk0 = edit ? pickText() : PICK.k === pickKey ? PICK.t : pickFor + '…<br>&nbsp;'; todo.push(['', '📥', pk0, '#/pickup', 'data-pick' + (pk0 ? '' : ' hidden')]);
          }
          var mine = E.rosters[me].filter(function (p) { return p.ct === 'MNR'; }).map(function (p) { return [p, E.graduation(p)]; })
            .filter(function (x) { return x[1].week !== null && x[1].week < 10; }).sort(function (a, b) { return a[1].week - b[1].week; });
          if (mine.length && !needs) todo.push(['warn', '🎓', 'Graduation watch: ' + mine.slice(0, 3).map(function (x) { return esc(x[0].n) + ' ' + x[1].cgp + '/' + x[1].thr + ' GP (~wk ' + (x[1].week + 1) + ')'; }).join(', ') + (mine.length > 3 ? ' +' + (mine.length - 3) : ''), '#/offseason']);
          // the next day of the league's year, with its own page (Start Here has all of it). The last two weeks before the deadline "What needs me today" has it
          var nx = DP.nextLeagueDate ? DP.nextLeagueDate() : null, near = nx && nx.k === 'deadline' && dlDays <= 14;
          if (nx && !(needs && near)) todo.push([near ? 'warn' : '', '⏳', esc(nx.name) + ' ' + nx.away + ' (' + nx.text + ')' + (nx.k === 'deadline' ? '<span data-lean>' + esc(DP.leanText ? DP.leanText(me) : '') + '</span>' : ''), nx.href || '#/tour?at=league-year']);
          var said = wiL !== null && needs && needs.indexOf(esc(DP.lockText(wiL))) >= 0;   // the card above has said when it locks
          C.week = '<div class="hero yw" style="' + U.heroTc(me) + '"><div class="yw-id">' + U.teamBadge(me, 'xl') + '<div class="hero-tx"><h2>' + esc(U.teamName(me)) + '</h2>' +
            (arec ? '<p class="sub"><b class="num">' + arec.W + '-' + arec.L + '-' + arec.T + '</b> · ' + U.ord(aRank) + ' of ' + E.teams.length + (DP.withWeekText(me) ? ' · ' + DP.withWeekText(me) : '') + '</p>' : '') +
            (vsNow ? '<p class="sub" data-note="noscore">' + wkT(nwk + 1) + ' <a href="#/live">vs ' + esc(U.teamName(vsNow)) + '</a> is under way, its scores aren\'t in yet</p>' : '') +
            '<p class="sub">' + (PS && (PS.out || PS.champ) ? esc(PS.text.charAt(0).toUpperCase() + PS.text.slice(1)) : wiL !== null ? (said ? 'Next: ' + U.wk(E.weeks[wiL], 'sh') : ui.icon('lock') + ' ' + U.wk(E.weeks[wiL], 'sh') + ' ' + esc(DP.lockText(wiL))) + (opp ? (said ? ' ' : ' · ') + '<a href="#/matchup">vs ' + esc(U.teamName(opp)) + '</a>' + (pr !== null && !DP.early(0) ? ' (expected ' + U.fmt(pr, 1) + ' of 15 cats, both best lineups)' : '') : '') : 'No lineup locks left this season') + '</p></div></div>' +
            live + (todo.some(function (x) { return x[2]; }) ? '<ul class="yw-todo">' : '<ul class="yw-todo" hidden>') + todo.map(function (x) { return '<li class="' + x[0] + '"' + (x[4] ? ' ' + x[4] : '') + '><a href="' + x[3] + '"><span class="ic" aria-hidden="true">' + ui.em(x[1]) + '</span><span>' + x[2] + '</span></a></li>'; }).join('') + '</ul>' +
            '<p class="yw-links small"><a href="#/team/' + encodeURIComponent(me) + '">Team Hub →</a>' + (done ? '<a href="#/playoffs">Playoff bracket</a><a href="#/records?view=review">The season in review</a><a href="#/offseason">Offseason Planner</a>' : '<a href="#/matchup">' + (!E.weekGames(DP.lockWeekNo()).length ? 'Your matchup' : DP.lockWeekNo() === 1 ? 'Week 1\'s matchup' : Date.parse(E.weeks[DP.lockWeekNo() - 1].start) / 864e5 <= etDay(E.now()) ? 'This week\'s matchup' : 'Next week\'s matchup') + '</a>') + (PS && !done ? '<a href="#/playoffs">Playoff bracket</a>' : '') + (E.history().n ? '<a href="#/weekly">Last week\'s recap</a>' : '') + '<a href="#/fa">Best FA fits</a>' + (E.tradesClosed() ? '' : '<a href="#/finder">Trade ideas</a><a href="#/luck">Buy low, sell high</a>') + '<a href="#/alerts">Alerts</a></p></div>';
        }
        if (on('tiles')) C.tiles = '<div class="stats stats6">' +
          DP.statTile('Dynasty power', '#' + s.prank, DP.powerOf(), '', DP.tileTo('power', me)) + (DP.early(0) ? DP.earlyTile(me) :
          DP.statTile(PS ? 'Final standing' : 'Projected finish', U.ord(PS ? aRank : s.exp.rank), U.wlt(PS && arec ? arec : s.exp) + ' cats', '', DP.tileTo('finish', me)) +
          (PS && (PS.out || PS.champ) ? DP.statTile('Playoffs', PS.short, PS.made ? U.ord(PS.seed) + ' seed' + (PS.by ? ' · lost to ' + U.teamName(PS.by) : '') : U.rule('po') + ' made it', '', DP.tileTo('odds', me))
            : PS ? DP.statTile('Title odds', '…', U.ord(PS.seed) + ' seed' + (DP.liveRound() ? ' · with the score so far' : ''), '', DP.tileTo('odds', me), 'data-sim="champ" data-t="' + esc(me) + '"')
            : DP.statTile('Playoff odds', '…', U.rule('po') + ' make it', '', DP.tileTo('odds', me), 'data-sim="po" data-t="' + esc(me) + '"'))) +
          DP.capTile(me) +
          DP.statTile('Dynasty value', U.fmt(s.dv, 0), U.ord(Object.keys(TS).filter(function (k) { return TS[k].dv > s.dv; }).length + 1) + ' in league · players, all seasons', '', DP.tileTo('value', me)) +
          DP.statTile('Prospect pool', s.prosGrade, '#' + s.prosRank + ' of ' + E.teams.length + ' · ' + s.nMnr + ' MNR', '', DP.tileTo('pool', me)) + '</div>';
      }
      if (!me) pin += '<div class="callout">Welcome! <button class="btn sm primary" data-act="pick-team">Pick your team</button> to get your matchup, needs and targets. Everything else works without it.</div>';
      if (DP.sinceCard && on('since')) C.since = DP.sinceCard(me);
      // every matchup this week, at a glance
      if (scGames.length && on('board')) {
        C.board = '<div class="u-mb card"><h2>' + wkT(sc.week) + (sc.final ? (scGames.length > 1 ? ' final' : ': the result') : scGames.length > 1 ? ' around the league' : '') + ' <a class="u-right btn sm" href="' + U.hash('live', null, { w: sc.week }) + '">Scoreboard →</a></h2><div class="mini-board">' + scGames.map(function (g, i) {
          var lv = liveOf(g[1], g[2]), x = lv ? lv.ls : [0, 0, E.NC], mine2 = g[1] === me || g[2] === me;
          if (lv && !lv.od && !fin) oddsLater.push({ a: g[1], b: g[2] });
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
      // "Best pickup", after the first look: Back and a reload in place find it there already
      var pick = pickText && !edit && U.qs('[data-pick]', el);
      if (pick) {
        var alive = function () { return document.body.contains(pick); }, over = U.hold(alive), put = function () {
          over(); if (!alive()) return; PICK = { k: pickKey, t: pickText() };
          if (PICK.t) U.qs('a > span:last-child', pick).innerHTML = PICK.t; pick.hidden = !PICK.t; pick.parentNode.hidden = !U.qsa('li:not([hidden])', pick.parentNode).length;
        };
        if (ui.restore) put(); else U.afterLook(put);
      }
      if (edit) oddsLater = [];
      // your week's card reads every matchup's odds (the goalie minimum, the stakes), so without the board they still come a
      // matchup per turn, not all at once
      else if (yOdds && !on('board') && !fin) scGames.forEach(function (g) { var lv = liveOf(g[1], g[2]); if (lv && !lv.od) oddsLater.push({ a: g[1], b: g[2] }); });
      // the win odds left out above: a matchup per turn, yours first (the same odds and cache as before, only later). The
      // card at the top goes last: its goalie-minimum line (DP.goalieWatch) reads every matchup's odds
      var mineFirst = function (x) { return x.hero ? 2 : x.a === me || x.b === me ? 0 : 1; };
      oddsLater.sort(function (x, y) { return mineFirst(x) - mineFirst(y); });
      var next = function () {
        var pr = oddsLater.shift(); if (!pr || !document.body.contains(el)) return;
        var od = DP.liveOdds(pr.a, pr.b), lv = od ? { od: od, ls: DP.scoreNow(pr.a, pr.b, od) } : null;
        if (pr.hero) { var yo = U.qs('[data-yodds]', el), hs = U.qs('#home-score', el); if (yo) yo.innerHTML = yOdds(od); if (hs) hs.innerHTML = DP.scoreLine(me, od); }
        else U.qsa('[data-mg]', el).forEach(function (a) { if (a.dataset.mg === pr.a + '|' + pr.b) U.qs('.mp', a).innerHTML = mpText([0, pr.a, pr.b], lv); });
        if (oddsLater.length) setTimeout(next, 0); else stakesLine();
      };
      if (oddsLater.length) U.afterLook(next);
      // what this week is worth: playoff odds if you win it vs lose it (season sim). It reads every matchup's win odds, so
      // it comes after them (the odds chain above calls it when done)
      var stb = !edit && U.qs('[data-stakes]', el);
      stakesLine = function () { if (stb && DP.stakes && (sc.final || !fin)) DP.getSim(function (sim) {
        if (!document.body.contains(stb)) return;
        var ST = DP.stakes(sim), g = ST && ST.games.filter(function (x) { return x.a.t === me || x.b.t === me; })[0], x = g && (g.a.t === me ? g.a : g.b);
        if (x && ST.n === sc.week && x.sw >= 0.03 && x.over !== 'level') stb.innerHTML = x.over ? 'The ' + (x.over === 'won' ? 'win' : 'loss') + ' leaves you with <b class="' + (x.over === 'won' ? 'good' : 'bad') + '">' + DP.poPct(x.over === 'won' ? x.poW : x.poL) + '</b> playoff odds (a ' + (x.over === 'won' ? 'loss' : 'win') + ': ' + DP.poPct(x.over === 'won' ? x.poL : x.poW) + ')' : 'Stakes: win → <b class="good">' + DP.poPct(x.poW) + '</b> playoff odds, lose → <b class="bad">' + DP.poPct(x.poL) + '</b>';
        // the playoff tile plays this week out from the nightly whole-week projection; under it, the odds with the live score
        var pt = x && typeof x.poLive === 'number' && ST.n === sc.week ? U.qs('[data-sim=po][data-t="' + me + '"]', el) : null, ptd = pt && pt.parentNode && U.qs('.d', pt.parentNode);
        var wl = ptd && DP.poWithScore(x.po, x.poLive, ' with week ' + ST.n + '\'s live score');
        if (wl) { ptd.textContent = wl; ptd.title = 'The odds above play week ' + ST.n + ' out from the nightly whole-week projection, not the score so far. This one weights your odds if you win, tie or lose it by the live chances (This week\'s race).'; }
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
              pts.map(function (q) { return '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="2.4" fill="var(--tc, var(--accent))"/>'; }).join('') + '</svg><span class="small nw">day by day →</span>';
          }, function () { return document.body.contains(ywf); });
        });
      }

      if (U.qs('[data-sim], [data-lean]', el)) DP.getSim(function (sim) {
        var by = {}; sim.forEach(function (r) { by[r.t] = r; });
        U.qsa('[data-sim=po]', el).forEach(function (n) {
          var po = by[n.dataset.t].po, tile = po < 0.01 && n.closest('.stat'), h = tile ? DP.picksTile(n.dataset.t, po) : '';
          if (h) tile.outerHTML = h; else n.textContent = DP.poPct(po);
        });
        U.qsa('[data-sim=champ]', el).forEach(function (n) { n.textContent = DP.poPct(by[n.dataset.t].champ, 1); });
        // the season wasn't simulated yet when the page was drawn, or the later code (pages-trade.js) isn't there yet
        var lean = function () { U.qsa('[data-lean]', el).forEach(function (n) { if (!n.textContent && DP.leanText) n.textContent = DP.leanText(me); }); };
        if (U.qs('[data-lean]', el) && !DP.waitParts(['rest'], lean, true)) lean();
      });
    }
  };
})();
