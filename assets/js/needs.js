/* Dynasty Puck HQ - "What needs me today": the first card on the home page and on your own Team Hub. One line per thing
   that needs a decision, most urgent first, each a link to the part of the site that sorts it out. Everything is read
   from the helpers those pages use (DP.lineupChk, DP.irCheck, E.teamCap, E.graduation, DP.wjcTodo), so the card can't
   disagree with them. Things nobody can act on now (the week in progress is locked, a player already past the
   graduation line) are left out or listed apart under "Nothing to do now". Test: tools/test/quick_check.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  var DAY = 864e5, GMIN_RISK = 0.12, SWAP_MIN = DP.E.WASH;   // the Team Hub's own cut-offs (DP.lineupCheckHtml)

  // a player's name opens his card, as everywhere else (row() below keeps it out of the line's own link)
  var nm = function (p) { return '<b>' + ui.plink(p) + '</b>'; };
  function names(ps, n, f) {
    f = f || nm;
    n = ps.length === n + 1 ? n + 1 : n;   // never "+1 more" where the name itself fits
    var a = ps.slice(0, n).map(f), rest = ps.length - n;
    if (rest > 0) return a.join(', ') + ' and ' + rest + ' more';
    return a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a.join('');
  }
  var inj = function (p) { return nm(p) + ' (' + esc(p.inj ? (p.inj[4] ? 'holdout' : p.inj[0]) : 'injured') + ')'; };
  var pl = function (n, one, many) { return n + ' ' + (n === 1 ? one : many || one + 's'); };
  var etDay = function (d) { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); };
  DP.weekName = DP.weekName || function (wi) { var w = DP.E.weeks[wi]; return U.wk(w, 'in'); };

  // how many contracts that end this season a team out of the race could still sell; 0 when it's in the race, when none of them is worth a call
  // to anybody, before the auction and until the season's odds are there (odds() below draws the card again then)
  function toSell(team) {
    var E = DP.E, C = !DP.early(0) && DP.oddsReady && DP.oddsReady() && !E.nextOnly() ? E.contention()[team] : null;
    var L = C && C.tier === 'out' ? E.rosters[team].filter(function (p) { return DP.pendingUFA(p) && !(DP.notes && team === DP.state.team && DP.notes.off(p)); }) : [];
    return L.some(function (p) { return p.yVal && p.yVal[0] > 0.5; }) ? L.length : 0;
  }

  // {wi, chk, items: [{k, lvl: 'bad'|'warn'|'', ic, html, href, sec}], notes: [the same], next: text}
  // sec = the card on the Team Hub the line is about: the page opens on it
  DP.needs = function (team) {
    // S: the playoffs are on or over (DP.poStatus). A team that is out has no lineup left to set
    var S = DP.poStatus ? DP.poStatus(team) : null, E = DP.E, wi = S && S.out ? null : E.lockWeek(), now = E.now(), ros = E.rosters[team] || [], items = [], notes = [], over = E.seasonOver();
    var hub = function (view) { return U.hash('team', team, { view: view }); };
    var add = function (rank, k, lvl, ic, html, href, sec) { items.push({ rank: rank, k: k, lvl: lvl, ic: ic, html: html, href: href, sec: sec || null }); };
    // wkA: the week in front of a noun ("your playoff final lineup"); ifIn: a round this team has to win the one before it for
    var chk = wi !== null ? DP.lineupChk(team, wi) : null, wk = wi !== null ? DP.weekName(wi) : '', wkA = wk.replace(/^the /, ''), ifIn = S && E.weeks[wi] && E.weeks[wi].po > 1 && !E.poWeeks()[wi - 1] ? ', if you go through' : '', X = DP.irCheck(team), cap = E.teamCap(team)[0];
    var L = E.RULES.lineup, spots = L.F + L.D + L.G;

    // ---- the lineup for the next lock. More than four days before it, a better lineup is worth knowing but nothing to hurry for:
    // no color, and it isn't counted on the menu (right after Monday's lock every team had an orange line about next week)
    var early = wi !== null && E.lockTime(wi) - now > 4 * DAY, soon = function (lvl) { return early ? '' : lvl; };
    if (wi !== null && !(early && DP.early(0))) {   // (before the auction "7 starting spots are empty" is what the auction is for)
      if (!chk) add(20, 'nolineup', 'bad', 'lock', 'No starters are set in Fantrax for ' + wk + ' yet.', hub('week'), 'tj-slots');
      else {
        // starting, but not expected to play that week: on the injury list, no NHL games, or no NHL projection
        var idle = chk.dead.filter(function (p) { return chk.hurt.indexOf(p) < 0; }), waste = chk.hurt.length + idle.length, empty = Math.max(0, spots - chk.nAct);
        var gap = chk.eOpt - chk.eSet, up = chk.start.map(function (x) { return x.p; }), worth = up.length && gap >= SWAP_MIN;
        // call-ups that don't fit as things stand are said so: the Team Hub lists the moves. An injured player who only has to
        // go to an IR slot isn't one who has to move out (a day-to-day listing Fantrax may refuse there still counts as one)
        var toIR = chk.room && !chk.room.short && chk.room.moves.every(function (x) { return x.how === 'IR' && x.p.inj && /OUT|IR|Injured/i.test(x.p.inj[0]); });
        // (no IR slot is open for him until the one who starts has left his)
        var left = chk.irCap ? DP.callUpCap(team, chk) : 0, fit = left < 0 ? '; clear ' + U.m(-left) + ' of cap first' : toIR ? '; put ' + names(chk.room.moves.map(function (x) { return x.p; }), 2) + (chk.room.moves.length > DP.irOpen(team) ? ' in the IR slot' + (chk.room.moves.length > 1 ? 's' : '') + ' that opens up' : ' on IR first') : chk.room ? '; ' + pl(chk.room.over, 'player') + ' ' + (chk.room.over === 1 ? 'has' : 'have') + ' to move out first' : '';
        // one brought up from a Minors slot who has graduated, or does that week, can't go back down (the Team Hub said so, this line didn't)
        var stay = up.filter(function (p) { return E.upForGood(p, wi); });
        if (stay.length) fit += '; after that ' + names(stay, 2) + ' can\'t go back to the minors';
        // who goes out for them is named too: the ones the line opens with are, the others here (Colganites: two to start, and only
        // Pettersson, OUT, named; the Team Hub sat McKenna as well)
        var out = chk.sit.map(function (x) { return x.p; }).filter(function (p) { return chk.hurt.indexOf(p) < 0 && idle.indexOf(p) < 0; }).reverse();
        var swap = worth ? 'start ' + names(up, 3, function (p) { return p.inj ? inj(p).replace(/\)$/, ', if he\'s back)') : nm(p); }) + (out.length ? ', sit ' + names(out, 3) : '') + ' (' + U.sgn(DP.lineupGain(chk), 2) + ' expected categories vs the lineup set now' + fit + ')' : '';
        // more players set than there are spots for a position: a trade does it, and the line below names the changes
        var shape = DP.lineupShape(team);
        if (shape) add(19, 'shape', soon('bad') || 'warn', 'users', 'Your ' + wkA + ' lineup in Fantrax doesn\'t fit: <b>' + shape + '</b>. Set it again there before it locks.', hub('week'), 'tj-lineup');
        if (empty && !shape) add(21, 'empty', soon('bad'), 'users', '<b>' + pl(empty, 'starting spot') + '</b> ' + (empty === 1 ? 'is' : 'are') + ' empty for ' + wk + ifIn + (swap && !waste ? ': ' + swap : '') + '.', hub('week'), 'tj-lineup');
        if (waste) {
          var who = names(chk.hurt.concat(idle), 3, function (p) { return chk.hurt.indexOf(p) >= 0 ? inj(p) : nm(p) + ' (' + (E.games(p, wi).N ? 'no NHL projection' : 'no games') + ')'; });
          add(22, 'waste', soon('bad'), 'cross', who + (waste === 1 ? ' is' : ' are') + ' in your ' + wkA + ' lineup and not expected to play' + (swap ? ': ' + swap : '. Nobody on your roster does better, so look for a pickup') + '.', swap ? hub('week') : '#/pickup', swap ? 'tj-lineup' : null);
        } else if (worth && !empty) add(30, 'swap', soon(gap > 0.3 ? 'warn' : ''), 'swap', '<b>' + pl(up.length, 'lineup change') + '</b> for ' + wk + ifIn + ': ' + swap + '.', hub('week'), 'tj-lineup');
        // fewer than the minimum goalie games loses the goalie categories: the fix is another goalie on the roster, or a pickup
        if (chk.gFailSet > GMIN_RISK) {
          var better = chk.gFailSet - chk.gFailOpt >= 0.05, g = better ? up.filter(function (p) { return p.G; }) : [];
          var risk = '<b>' + U.odds(chk.gFailSet) + '</b> chance your ' + wkA + ' goalies play fewer than ' + (E.RULES.goalieMinGP || 2) + ' games, which loses ' + esc(E.gMinLabel()), lvl = soon(chk.gFailSet > 0.3 ? 'bad' : 'warn');
          // the goalie who cuts it is one of the changes just listed: one thing to do, so one line
          var same = g.length ? items.filter(function (x) { return x.sec === 'tj-lineup' && swap && x.html.indexOf(swap) >= 0; })[0] : null;
          if (same) { same.html += ' As set there is a ' + risk + ' (' + U.odds(chk.gFailOpt) + ' with ' + names(g, 2) + ').'; if (same.lvl !== 'bad' && lvl) same.lvl = lvl; }
          else add(25, 'gmin', lvl, 'net', risk + ': ' + (g.length ? 'start ' + names(g, 2) + ' (' + U.odds(chk.gFailOpt) + ')' : 'a goalie pickup is the way to cut it') + '.', g.length ? hub('week') : '#/pickup', g.length ? 'tj-lineup' : null);
        }
        tonight(team, wi, now, ros).forEach(function (h) { add(5, 'goalie', 'warn', 'net', h, hub('week'), 'tj-lineup'); });
      }
    }

    // ---- limits: the cap and Active + Bench
    if (cap.space < -0.0005 && !over) add(10, 'cap', 'bad', 'money', 'You are <b>' + U.m(-cap.space) + ' over</b> the ' + DP.sy(0) + ' cap: clear room.', DP.makeRoom.href(team, -cap.space));
    if (X.n > X.lim) add(11, 'roster', 'bad', 'list', 'Your Active + Bench holds <b>' + X.n + ' players</b>, ' + (X.n - X.lim) + ' over the limit of ' + X.lim + '.', hub('week'), 'tj-lineup');

    // ---- IR slots: injured players outside one, healthy players still in one
    if (X.toIR.length && !over) {
      var free = E.sum(X.toIR.map(function (o) { return o.free; }));
      add(41, 'toir', 'warn', 'cross', names(X.toIR.map(function (o) { return o.p; }), 3, inj) + ' could go to an IR slot in Fantrax: that frees ' + pl(X.toIR.length, 'roster spot') + (free > 0.0005 ? ' and ' + U.m(free) + ' of cap' : '') + '.', hub('week'), 'tj-ir');
    }
    // listed day-to-day and still out for weeks: worth a try, no more (X.irMay)
    if (X.irMay.length && !over) {
      var m1 = X.irMay.length === 1, mf = E.sum(X.irMay.map(function (o) { return o.free; }));
      add(42, 'irmay', '', 'cross', names(X.irMay.map(function (o) { return o.p; }), 3, function (p) { return nm(p) + ' (' + DP.injLong(p) + ')'; }) + (m1 ? ' is' : ' are') + ' on your active roster. If Fantrax lets ' + (m1 ? 'him' : 'them') + ' into an IR slot, that frees ' + pl(X.irMay.length, 'roster spot') + (mf > 0.0005 ? ' and ' + U.m(mf) + ' of cap' : '') + '.', hub('week'), 'tj-ir');
    }
    X.rows.forEach(function (r) {
      if (r.st === 'out' || r.st === 'none' || over) return;
      // a day-to-day player the lineup line already says to start needs no second line
      if (r.st === 'soon' && chk && chk.eOpt - chk.eSet >= SWAP_MIN && chk.start.some(function (x) { return x.p === r.p; })) return;
      // every IR slot is taken and an injured player waits outside: one line for the two of them, since the one makes way for the other
      var s = X.swaps.filter(function (x) { return x.r === r; })[0];
      if (s) {
        add(r.st === 'healthy' ? 40 : 60, r.st === 'healthy' ? 'irhealthy' : 'irsoon', r.st === 'healthy' ? 'warn' : '', 'cross', nm(r.p) + ' is ' + (r.st === 'healthy' ? 'in an IR slot but not on the injury report' : 'day-to-day and in an IR slot') + ', and all ' + DP.irSlots() + ' are taken: activate him and ' + inj(s.o.p) + ' can have it. That needs no roster spot and ' + (s.after < -0.0005 ? U.m(-s.after) + ' more cap room' : 'leaves ' + U.m(s.after) + ' of cap space (' + U.m(X.space) + ' now)') + '.', hub('week'), 'tj-ir'); return;
      }
      var cost = r.after < -0.0005 ? 'activating needs ' + U.m(-r.after) + ' more cap room' + (X.full ? ' and a roster spot' : '') : 'activating uses ' + U.m(r.add) + ' of cap (' + U.m(r.after) + ' left)' + (X.full ? ' and needs a roster spot' : '');
      if (r.st === 'healthy') add(40, 'irhealthy', 'warn', 'cross', nm(r.p) + ' is in an IR slot but not on the injury report: ' + cost + '.', hub('week'), 'tj-ir');
      else add(60, 'irsoon', '', 'cross', nm(r.p) + ' is day-to-day and in an IR slot: ' + cost + '.', hub('week'), 'tj-ir');
    });

    var wait = X.noSlot.filter(function (o) { return !X.swaps.some(function (s) { return s.o === o; }); }).map(function (o) { return o.p; });
    if (wait.length && !over) notes.push({ k: 'irfull', ic: 'cross', html: names(wait, 3, inj) + (wait.length === 1 ? ' takes up a roster spot' : ' take up roster spots') + ': all ' + DP.irSlots() + ' IR slots are taken, by players who are still out.', href: hub('week'), sec: 'tj-ir' });

    // ---- minor leaguers near or past the graduation limit
    var past = [];
    ros.filter(function (p) { return p.ct === 'MNR'; }).forEach(function (p) {
      var g = E.graduation(p), on = p.fs === 'A' || p.fs === 'R';
      if (g.status === 'graduated') { past.push(p); return; }
      if (g.week === null || !g.date || g.date - now > 28 * DAY) return;
      var who = nm(p) + ' (' + g.cgp + '/' + g.thr + ' career games)', when = 'around ' + U.date(g.date);
      // lineups are set by the week, so the date to act by is a lock's: the one of the week he graduates in (it said "move down before Jan 7"
      // of a player whose last lock before that is January 4, and "until then" of one who gets there in the week of the next lock)
      var before = wi !== null && g.week < wi, lock = DP.lockDay(g.week);
      if (on) add(45, 'grad', 'warn', 'check', who + ' graduates ' + when + (before ? ', before lineups can change again, and can\'t go back to the minors after that.' : ' and can\'t go back to the minors after that. To keep the choice, send him down by the ' + (g.week === wi ? 'next lock, ' + lock : 'lock on ' + lock) + '.'), U.hash('prospects', null, { team: team, at: 'callup' }));
      else add(65, 'grad', '', 'check', who + ' graduates ' + when + (before ? ', before lineups can change again: a call-up is for good.' : g.week === wi ? ': a call-up at the next lock, ' + lock + ', is for good.' : ': called up, he can go back down until lineups lock on ' + lock + ', after that he is up for good.'), U.hash('prospects', null, { team: team, at: 'callup' }));
    });
    // starters who are hurt but may play: nothing to decide today (the projections count them), something to look up before the lock.
    // One the lineup line already says to sit is left out (errand test: "sit Michael Misa", and below it "check the news on Misa")
    var sits = chk && chk.start.length && chk.eOpt - chk.eSet >= SWAP_MIN ? chk.sit.map(function (x) { return x.p; }) : [];
    var maybe = chk ? ros.filter(function (p) { return p.fs === 'A' && p.r && p.inj && !E.injuredOut(p, wi) && E.games(p, wi).N && sits.indexOf(p) < 0; }).sort(function (a, b) { return b.WAR - a.WAR; }) : [];
    if (maybe.length) notes.push({ k: 'dtd', ic: 'cross', html: names(maybe, 4) + (maybe.length === 1 ? ' is' : ' are') + ' day-to-day and in your ' + wkA + ' lineup: check the news before it locks.', href: hub('week'), sec: 'tj-slots' });
    if (past.length && !over) notes.push({ k: 'past', ic: 'check', html: names(past, 3, function (p) { return ui.plink(p); }) + (past.length === 1 ? ' is' : ' are') + ' past the graduation limit: ' + (E.nowWeek() < 0 ? 'an ELC (' + U.m(E.RULES.elcSalary || 1.5) + ') or a drop before the season.' : '$0 for the rest of the season, then an ELC (' + U.m(E.RULES.elcSalary || 1.5) + ') or a drop in the summer.'), href: '#/offseason' });

    // ---- the season is over: the summer's next step, as the Offseason Planner says it (calls, targets, prices, the auction itself)
    var sum = over && DP.summerStep ? DP.summerStep(team) : null;
    if (sum) add(35, 'summer', sum.hot ? 'warn' : '', 'check', sum.who.length ? sum.html.replace('.', ': ' + names(sum.who, 4) + '.') : sum.html, sum.href);
    if (S && (S.out || S.champ || over)) notes.unshift({ k: 'season', ic: 'playoffs', html: esc(U.teamName(team)) + ' ' + esc(S.text) + '. ' + (over ? 'Trades are open again. The season in review has the rest.' : 'Contracts, re-signings and next season\'s cap are in the Offseason Planner.'), href: over ? '#/records?view=review' : '#/offseason' });
    // ---- dates
    var dl = E.RULES.tradeDeadline ? new Date(E.RULES.tradeDeadline) : null, dates = [];
    if (dl && !isNaN(dl) && dl > now) {
      var dd = Math.round((Date.parse(etDay(dl)) - Date.parse(etDay(now))) / DAY);
      // a team out of the race, in the last weeks before it: its pending free agents ("8 contracts end" left out the 3 it can re-sign) leave for nothing in the summer. In the last two
      // weeks that is part of the deadline's own line. Those marked Untouchable aren't counted, and when nobody left is worth a call there is no line
      var is = 'the trade deadline is ' + (dd === 0 ? 'today' : dd === 1 ? 'tomorrow' : 'in ' + dd + ' days'), at = ' (' + esc(E.deadlineText()) + ')', go = dd <= U.DEAL_SEASON ? toSell(team) : 0, who = '<b>' + pl(go, 'player') + '</b> ' + (go === 1 ? 'becomes a free agent' : 'become free agents') + ' after this season', T = 'T' + is.slice(1);
      if (dd <= 14) add(dd <= 3 ? 12 : 50, 'deadline', 'warn', 'hourglass', T + at + (go ? ': ' + who + ', see who to sell.' : '<span data-lean>' + esc(DP.leanText ? DP.leanText(team) : '') + '</span>.'), go ? hub('strat') : '#/deadline', go ? 'tj-strat' : null);
      else if (go) add(70, 'sell', '', 'trade', who + ', and ' + is + '. See who to sell: the ones worth more to another team.', hub('strat'), 'tj-strat');
      dates.push([+dl, 'the trade deadline, ' + esc(E.deadlineText())]);
    }
    var wj = DP.wjcTodo ? DP.wjcTodo(team, true) : null, mine = wj ? DP.wjcMine(team).rows.filter(function (r) { return r.named; }).length : 0;
    if (wj && mine) notes.push({ k: 'wjc', ic: wj[1], html: wj[2], href: wj[3] });
    if (team === DP.state.team && DP.deals) DP.deals.news(team).slice(0, 3).forEach(function (x) { notes.push({ k: 'deal', ic: 'trade', html: x.html, href: x.href }); });
    // the league's own dates (config/league.json): the next one, and a line of its own from three days before
    (DP.leagueDates ? DP.leagueDates() : []).forEach(function (x) {
      var dd = Math.round((Date.parse(x.on) - Date.parse(etDay(now))) / DAY); if (x.at && x.t < now) return;
      dates.push([x.t, esc(x.name) + ', ' + esc(DP.leagueDateText(x))]);
      if (dd <= 3) notes.push({ k: 'date', ic: 'calendar', html: '<b>' + esc(x.name) + '</b> is ' + (dd === 0 ? 'today' : dd === 1 ? 'tomorrow' : 'in ' + dd + ' days') + ' (' + esc(DP.leagueDateText(x)) + ')' + (x.note ? ': ' + esc(x.note) : '') + (/[.!?]$/.test(x.note) ? '' : '.'), href: '#/calendar?at=league-dates' });
    });
    if (wi !== null) dates.push([+E.lockTime(wi), wk.charAt(0).toUpperCase() + wk.slice(1) + ' lineups ' + esc(DP.lockText(wi).replace(/^locks /, 'lock '))]);
    dates.sort(function (a, b) { return a[0] - b[0]; });
    // what can't wait (red and orange) first: a lineup tip worth 0.05 of a category stood above a player about to graduate
    items.sort(function (a, b) { return !a.lvl - !b.lvl || a.rank - b.rank; });
    if (team === DP.state.team) count(team, items);
    return { team: team, wi: wi, chk: chk, items: items, notes: notes, wait: over && !DP.summerStep, next: dates.length ? dates[0][1] : null };
  };

  // how many of them can't wait (red and orange lines), as a number on the phone's My team tab. Kept from the last time the
  // list was made; when no page has made it, once the phone has nothing else to do
  var cnt = null, sig = function () { var t = DP.state.team; return t ? t + '|' + DP.E.version + '|' + etDay(DP.E.now()) : null; };
  function count(team, items) { cnt = { k: sig(), n: items.filter(function (x) { return x.lvl; }).length }; paint(); icon(cnt.n); }
  // the same number on the app's icon, for somebody who put the site on the home screen (iPhones show it only when the site may
  // send notifications; Android and browsers without it: nothing happens). It is as old as the last visit
  function icon(n) { try { if (navigator.setAppBadge && window.matchMedia('(display-mode: standalone)').matches) (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(function () {}); } catch (e) { /* no badge */ } }
  DP.needBadge = function () { return cnt && cnt.n && cnt.k === sig() ? '<span class="tab-n"><span aria-hidden="true">' + (cnt.n > 9 ? '9+' : cnt.n) + '</span><span class="sr-only">' + pl(cnt.n, 'thing') + ' to look at: </span></span>' : ''; };
  function paint() { var a = U.qs('#tabbar a[href="#/team"] .i'), b; if (!a) return; if ((b = U.qs('.tab-n', a.parentNode))) b.remove(); a.insertAdjacentHTML('afterend', DP.needBadge()); }
  var idle = function (f, ms) { setTimeout(function () { if (window.requestIdleCallback) requestIdleCallback(f, { timeout: 6000 }); else f(); }, ms); };
  function later() { if (DP.state.team && (DP.E.rosters || {})[DP.state.team] && !document.hidden && U.qs('#tabbar a[href="#/team"]') && getComputedStyle(U.qs('#tabbar')).display !== 'none' && !(cnt && cnt.k === sig())) DP.needs(DP.state.team); }
  window.addEventListener('load', function () { idle(later, 3500); });
  window.addEventListener('hashchange', function () { if (!(cnt && cnt.k === sig())) idle(later, 2500); });

  // lineups lock today and a goalie in the lineup plays tonight without being confirmed (Daily Faceoff's listings from
  // the live job). On every other day the week is locked, or the listing is days away: nothing to say
  function tonight(team, wi, now, ros) {
    var E = DP.E, sc = DP.league.score, V = sc && sc.live, today = etDay(now), lock = E.lockTime(wi);
    if (!V || !V.sg || V.date !== today || !Object.keys(V.sg).length || !lock || etDay(lock) !== today) return [];
    var d = E.dayIndex(today);
    return ros.filter(function (p) { return p.G && p.fs === 'A' && p.nt26 && (DP.nhl.sched[p.nt26] || []).some(function (r) { return r[0] === d; }); }).map(function (p) {
      var h = V.sg[p.nt26], e = h && h.length ? h[h.length - 1] : null, own = e && e[3] !== null && e[3] !== undefined && String(e[3]) === String(p.nhl);
      if (e && e[2] === 'C' && own) return '';
      var at = U.leagueTime(lock);
      return nm(p) + ' ' + (e && e[2] === 'C' ? 'is not starting tonight (' + esc(e[1]) + ' is confirmed)' : 'isn\'t confirmed to start tonight') + ': lineups lock at ' + at + '.';
    }).filter(Boolean);
  }

  // x.ic: an icon's name (ui.icon) or, from DP.wjcTodo, the emoji it stands for (ui.em)
  // A line with players in it: their names are links to their cards, so the line's own link lies over the whole row, behind them
  var row = function (x) {
    var ic = '<span class="ic" aria-hidden="true">' + (ui.icon(x.ic) || ui.em(x.ic)) + '</span>', at = ' href="' + x.href + '"' + (x.sec ? ' data-needsec="' + x.sec + '"' : ''), nd = /class="plink"/.test(x.html);
    return '<li class="' + (x.lvl || '') + (nd ? ' nd' : '') + '" data-need="' + x.k + '">' + (nd ? '<a class="nd-go"' + at + ' aria-label="Go to ' + esc(DP.pageName(U.parseHash(x.href).route)) + '"></a>' + ic + '<span>' + x.html + '</span>' : '<a' + at + '>' + ic + '<span>' + x.html + '</span></a>') + '</li>';
  };
  DP.needsHtml = function (team) {
    var N = DP.needs(team), n = N.items.length, stale = U.fxStale(), url = (DP.league.fantrax || {}).url;
    var h = n ? '<ul class="yw-todo needs-l">' + N.items.map(row).join('') + '</ul>'
      : '<p class="u-m0 needs-ok">' + (N.wait ? '' : '<span class="good">' + ui.icon('check') + '</span> ') + (N.wait ? 'Your list for the summer (contract calls, targets) hasn\'t loaded yet: it needs a better connection.' : 'Nothing needs you today.') + (N.next ? ' Next: ' + N.next + '.' : DP.E.seasonOver() ? ' The ' + esc(DP.sy(0)) + ' season is over.' : ' No lineups left to set this season.') + '</p>';
    if (N.notes.length) h += '<h3 class="small">Nothing to do now, good to know</h3><ul class="yw-todo needs-l needs-n">' + N.notes.map(row).join('') + '</ul>';
    h += '<p class="u-mts u-mb0 small muted">' + (n && N.wi !== null ? U.esc(DP.weekName(N.wi)).replace(/^[a-z]/, function (c) { return c.toUpperCase(); }) + ' ' + esc(DP.lockText(N.wi)) + '. ' : '') +
      (stale ? '<b class="warn">Your roster here is from ' + esc(U.fxText()) + ', the last time Fantrax answered: check it there first.</b> ' : '') +
      (n && url ? 'Lineup, IR and roster moves are made in <a href="' + esc(url) + '" target="_blank" rel="noopener">Fantrax ↗</a>.' : '') + '</p>';
    return h;
  };
  // how your World Juniors prospects did yesterday comes from a file only loaded while the tournament is on
  // (pages-wjcday.js): the cards on the page are drawn again when it's there
  function wjc(team) {
    var D = !DP.wjcLog && DP.loadWjcLog ? DP.wjcOn() : null;
    if (!D || DP.E.now() - Date.parse(D.W.end) > 3 * DAY) return;
    DP.loadWjcLog(function (L) { if (L) redraw(team); });
  }
  function redraw(team) { if (DP.state.team === team) U.qsa('.needs').forEach(function (b) { if (b.tagName === 'SECTION') b.outerHTML = DP.needsCard(team); else b.innerHTML = DP.needsHtml(team); }); }
  // what is said before the trade deadline goes by the season's odds: when they aren't worked out yet, the cards are drawn again once they are
  var asked = null;
  function odds(team) {
    var E = DP.E, d = U.deadlineIn(); if (d === null || d > U.DEAL_SEASON || DP.early(0) || !DP.getSim || DP.oddsReady() || asked === E.version) return;
    asked = E.version; DP.getSim(function () { asked = null; if (DP.oddsReady()) redraw(team); });
  }
  // your own team only: nobody can act on another team's list
  DP.needsCard = function (team) {
    if (!team || team !== DP.state.team || !DP.E.rosters[team]) return '';
    wjc(team); odds(team);
    var body;
    try { body = DP.needsHtml(team); } catch (e) { console.error(e); return ''; }
    return '<section class="card needs" id="needs-c" aria-labelledby="needs-t"><h2 id="needs-t">What needs me today</h2>' + body + '</section>';
  };

  // the same in a line, for the Team Hub's views that are about something else; the link opens the whole list (show() below)
  DP.needsLine = function (team) {
    var N; try { N = DP.needs(team); } catch (e) { console.error(e); return ''; }
    var a = N.items.filter(function (x) { return x.lvl; }).length, b = N.items.length - a, n = N.notes.length, th = function (k) { return k + ' thing' + (k === 1 ? '' : 's'); };
    return (a ? '<b>' + th(a) + (a === 1 ? ' needs' : ' need') + ' you today</b>' + (b ? ', ' + b + ' can wait' : '') : b ? 'Nothing urgent today, ' + th(b) + ' you could do' : 'Nothing needs you today') +
      (a || b || n ? ' <a class="nw" href="#/team" data-needsec="needs-c">See ' + (a + b === 1 ? 'it' : a + b ? 'them' : 'what is coming up') + ' →</a>' : '.');
  };

  // a line about a card on the Team Hub opens the page on that card (its view first: the Hub shows one view at a time)
  function show(sec, tries) {
    var c = ui.bring(sec);
    if (!c) { if (tries > 0) setTimeout(function () { show(sec, tries - 1); }, 60); return; }
    if (DP.unfold) DP.unfold(c);
    var h = U.qs('h2', c);
    var top = c.getBoundingClientRect().top + window.scrollY - ui.headH(c) - 10;
    window.scrollTo({ top: top, behavior: tries < 0 ? 'auto' : U.glide() });
    if (h) { h.setAttribute('tabindex', '-1'); try { h.focus({ preventScroll: true }); } catch (e) { h.focus(); } }
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-needsec]'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    var sec = a.dataset.needsec;
    if (ui.bring(sec)) { e.preventDefault(); show(sec, 0); } else setTimeout(function () { show(sec, 20); }, 80);
  });

  (DP.regWidget || function (k, w) { (DP._wq = DP._wq || []).push([k, w]); })('needs', { name: 'What needs me today', ic: '📝', cat: 'week', size: 2, desc: 'What your team needs from you now: lineup, IR, cap, goalies and graduations, most urgent first.', link: function (t) { return '#/team/' + encodeURIComponent(t || DP.state.team || ''); },
    render: function (box) { if (DP.state.team) { wjc(DP.state.team); odds(DP.state.team); } box.innerHTML = DP.state.team ? '<div class="needs">' + DP.needsHtml(DP.state.team) + '</div>' : '<p class="small muted">Pick your team first.</p>'; } });
})();
