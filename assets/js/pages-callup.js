/* Dynasty Puck HQ - "Call him up or keep him down?" on Prospects (Graduation): for one team, what each minor leaguer (MNR) who can
   play now adds to the lineup of the next lock and over the weeks left, against what calling him up takes: the Active + Bench spot,
   and the way back (one who has graduated can't go down again: E.upForGood). And the other way round: who is up, about to graduate,
   and better sent down before he does. The verdict for the next lock is the lineup check's own (DP.lineupChk), so it can't tell
   somebody to call up a player the Team Hub leaves down.
     DP.callUp.list(team)      { wi, chk, rows: [{ p, g, up, inn, good, use, of, next }], stuck, none }, without the numbers
                               (none: in the minors, projected to graduate this season, and in no lineup still to come)
     DP.callUp.week(L, r)      expected categories he adds next week; DP.callUp.rest(L, r) category wins over the weeks left
     DP.callUp.verdict(L, r)   { k: 'up' | 'stay' | 'keep' | 'send' | 'late', l, cls, why }
   Test: tools/test/check_season.js, tools/test/makeroom_check.js */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, M = DP.callUp = {};
  M.KEEP = 0.5;   // set by hand: a graduating player who starts in at least this share of the weeks left is worth staying up for good

  M.list = function (t) {
    var E = DP.E, wi = E.lockWeek(); if (wi === null) return null;
    var chk = DP.lineupChk(t, wi), lu = chk ? chk.opt.lu : E.baseline[t][wi].lu, inn = {}, use = DP.lineupUsage(t), rows = [], stuck = [], none = [];
    lu.F.concat(lu.D, lu.G).forEach(function (x) { inn[x.p.id] = 1; });
    E.rosters[t].forEach(function (p) {
      if (p.ct !== 'MNR' || !p.r) return;
      var g = E.graduation(p), up = p.fs === 'A' || p.fs === 'R', r = { p: p, g: g, up: up, inn: !!inn[p.id], use: use[p.id] || 0, of: use._n, next: null };
      if (!up && p.fs !== 'M') return;   // on IR: nothing to call up
      if (up && g.status === 'graduated') { stuck.push(p); return; }
      if (up && (g.week === null || E.seasonOver())) return;   // not projected to graduate, so nothing to decide
      // no lineup of the weeks left has him: nothing to work out, but one who is about to graduate is named (the Dashboard's line about him leads here,
      // and the card said "the ones about to graduate" without him)
      if (!up && !r.inn && !r.use) { if (g.status === 'projected') none.push(r); return; }
      r.good = !up ? E.upForGood(p, wi) : g.week <= wi;
      for (var w = wi + 1; w < E.REG_WEEKS && r.next === null; w++) { var b = E.baseline[t][w].lu; if (b.F.concat(b.D, b.G).some(function (x) { return x.p === p; })) r.next = w; }
      rows.push(r);
    });
    none.sort(function (a, b) { return a.g.date - b.g.date; });
    return { t: t, wi: wi, chk: chk, rows: rows, stuck: stuck, none: none };
  };
  function swap(t, ros, fn) { var E = DP.E, was = E.rosters[t]; E.rosters[t] = ros; try { return fn(); } finally { E.rosters[t] = was; } }
  // next week's lineup check with him against the same without him. One the check leaves down is measured as the only call-up
  M.week = function (L, r) {
    if (!L.chk) return null;
    var E = DP.E, ros = E.rosters[L.t], act = function (p) { return p.fs === 'A' || p.fs === 'R'; }, val = function (list) { return swap(L.t, list, function () { var c = E.lineupCheck(L.t, L.wi); return c ? c.eOpt : null; }); }, a, b;
    if (r.inn) { a = L.chk.eOpt; b = val(ros.filter(function (p) { return p !== r.p; })); }
    else { b = val(ros.filter(act)); a = val(ros.filter(act).map(function (p) { return p; }).concat(r.up ? [] : [Object.assign(Object.create(r.p), { fs: 'R' })])); }
    return a === null || b === null ? null : Math.max(0, a - b);
  };
  M.answer = answer; M.row = row;   // for the check
  M.rest = function (L, r) {
    var E = DP.E, P = DP.mycats ? DP.mycats.on(L.t) : [], g; if (L.wi >= E.REG_WEEKS) return null;
    g = E.gain(L.t, [], [r.p]); return Math.max(0, -(P.length ? DP.mycats.kept(g.byCat, P) : g.total));
  };
  // the last lock he can be sent down at: the one of the week he graduates in (lineups are set by the week)
  function and(L) { return L.length > 1 ? L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1] : L.join(''); }
  function lockDay(w) { return DP.lockDay(w); }
  M.verdict = function (L, r) {
    var wk = DP.weekName(L.wi), gw = r.g.week, by = gw !== null ? lockDay(gw) : '', now = gw !== null && gw < L.wi, often = r.of ? r.use >= M.KEEP * r.of : r.inn, one = r.of === 1,
      has = one ? (r.use ? 'has him' : 'doesn\'t have him') + ' in the one week left' : 'has him in ' + (r.use ? 'only ' + r.use : 'none') + ' of the ' + r.of + ' weeks left';
    // (now: he gets there in the week that is running, before the next lock. r.of is 0 in the playoffs: the next lineup decides)
    if (!r.up) {
      var back = gw !== null ? (r.inn ? 'He can' : 'Called up, he could') + ' go back down until lineups lock on ' + by + ': he should graduate that week.' : DP.gradCant(r.p, r.g) ? 'He can go up and down all season: he can\'t graduate in it.' :
        (r.inn ? 'He can' : 'Called up, he could') + ' go back down until he graduates, which isn\'t projected for this season (' + DP.gradOdds(r.g) + ' chance).';
      if (r.inn) return { k: 'up', l: 'Call him up', cls: 'good', why: r.good ? 'After that he can\'t go back down, so he keeps an Active or Bench spot for the rest of the season' + (r.of && !often ? ', and the best lineup ' + has + '.' : '.') : back };
      return { k: 'stay', l: often ? 'Not this week' : 'Keep him down', cls: '', why: (r.next !== null ? 'The best lineup first has him in ' + DP.weekName(r.next) + '. ' : 'He would help in ' + wk + ', but not enough. ') + (r.good ? 'A call-up is for good, so wait until you want him for the rest of the season.' : back) };
    }
    var grad = now ? 'He should graduate this week' : r.good ? 'He should graduate in ' + wk : 'He should graduate about ' + U.date(r.g.date);
    if (often) return { k: 'keep', l: 'Keep him up', cls: 'good', why: grad + ' and can\'t go down after that. The best lineup ' + (one ? has : r.of ? 'has him in ' + r.use + ' of the ' + r.of + ' weeks left' : 'for ' + wk + ' has him') + ', so he is wanted up anyway.' };
    var few = r.of ? ', and the best lineup ' + has : ', and the best lineup for ' + wk + ' doesn\'t have him';
    if (now) return { k: 'late', l: 'Up for good after this week', cls: 'warn', why: grad + ', before lineups can change again: then he can\'t go down any more and keeps the spot' + few + '. If he hasn\'t by the lock on ' + lockDay(L.wi) + ', send him down then.' };
    return { k: 'send', l: 'Send him down by ' + by, cls: 'warn', why: grad + '. If he is up then, he can\'t go down any more and keeps the spot' + few + '. Down in a Minors slot, the choice stays open.' };
  };

  // the answer in a line, over the list
  function answer(L, own) {
    var by = function (k) { return L.rows.filter(function (r) { return r.v.k === k; }); }, nm = function (a) { return and(a.map(function (r) { return ui.plink(r.p); })); }, wk = DP.weekName(L.wi);
    var up = by('up'), down = by('send'), h = (up.length ? '<b>Call up ' + nm(up) + ' for ' + wk + '.</b>' : '<b>Nobody to call up for ' + wk + '.</b>') + ' It ' + esc(DP.lockText(L.wi)) + '.';
    if (down.length) h += ' <b>Send ' + and(down.map(function (r) { return ui.plink(r.p) + ' down by ' + lockDay(r.g.week); })) + '</b>.';
    var R = L.chk && L.chk.room;
    if (up.length && R) h += ' Your Active + Bench is full, so to make room: ' + R.moves.map(function (x) { return DP.roomMoveText(x, true); }).join(', ') + '.';
    return '<p>' + (own ? h : h.replace('Your Active', 'Their Active')) + '</p>';
  }
  function row(L, r) {
    var E = DP.E, d = [], elc = r.g.status === 'stays MNR' ? '$0 next season too' + (DP.gradCant(r.p, r.g) ? '' : ', unless he graduates') : 'ELC (' + U.m(E.RULES.elcSalary || 1.5) + ') next summer, up or down';
    // (two questions, two numbers, so each says which: what he adds to the best lineup, and what the whole change adds to the lineup
    // set in Fantrax, which is the one on the Dashboard and the Team Hub. The first +0.12, the second +0.19 looked like an error)
    var ch = L.chk && L.chk.start.some(function (x) { return x.p === r.p; }) ? L.chk.start.length : 0, a = U.sgn(r.wk, 2), b = ch ? U.sgn(DP.lineupGain(L.chk), 2) : a, set = 'vs the lineup set now';
    if (r.wk !== null && r.v.k !== 'stay') d.push(r.wk < 0.005 ? 'next week nothing worth a change' : 'next week <b>' + a + '</b> expected categories ' + (ch === 1 && a === b ? set : 'vs the best lineup without him' +
      (ch ? ' (' + (ch > 2 ? 'all ' + ch + ' lineup changes' : ch > 1 ? 'both lineup changes' : 'the lineup change') + ': ' + b + ' ' + set + ')' : '')));
    if (r.rest !== null && r.of) d.push('weeks left <b>' + U.sgn(r.rest, 1) + '</b> category wins', 'starts ' + r.use + ' of ' + r.of + ' week' + (r.of === 1 ? '' : 's'));
    d.push(r.g.status === 'graduated' ? r.g.cgp + ' NHL games, graduated' : r.g.cgp + ' of ' + r.g.thr + ' NHL games', elc);
    return '<li><div class="mr-p">' + ui.pcell(r.p, { pos: 1, more: r.up ? (r.p.fs === 'A' ? 'Active now' : 'on your bench now') : 'in the minors now' }) + '</div><div class="mr-x"><span class="badge ' + r.v.cls + '">' + r.v.l + '</span><div class="small">' + r.v.why + '</div><div class="small muted">' + ui.facts(d) + '</div></div></li>';
  }
  // "Keep down: Ville Koivunen (80 of 84 NHL games, should graduate about Jan 3). No best lineup still to come has him."
  M.noneText = function (L) {
    return !L.none.length ? '' : '<p class="small muted cu-none">Keep down: ' + and(L.none.map(function (r) { return ui.plink(r.p) + ' (' + r.g.cgp + ' of ' + r.g.thr + ' NHL games, should graduate about ' + U.date(r.g.date) + ')'; })) + '. No best lineup still to come has ' + (L.none.length > 1 ? 'them' : 'him') + '.</p>';
  };
  M.html = function (t) { return '<div class="u-mb card" id="callup"><h2>Call him up or keep him down?</h2><div class="hint">' + (t === DP.state.team ? 'Your' : esc(U.poss(U.teamName(t)))) + ' minor leaguers who would start for ' + (t === DP.state.team ? 'you' : 'this team') + ' in the weeks left, and the ones about to graduate.</div><div class="cu-out"><p class="muted small">Checking each of them…</p></div></div>'; };
  M.run = function (card, t) {
    var L = M.list(t), box = card && U.qs('.cu-out', card), own = t === DP.state.team; if (!box) return;
    if (!L) { box.innerHTML = '<p class="small muted">The last lineups of the season are locked, so there is nobody left to call up.</p>'; return; }
    if (DP.early(0)) { box.innerHTML = '<p class="small muted">Too early: who starts depends on the ' + DP.sy(0) + ' auction.</p>'; return; }
    U.inTurns(L.rows, function (r) { r.wk = M.week(L, r); r.rest = M.rest(L, r); r.v = M.verdict(L, r); }, function () {
      var at = { up: 0, send: 1, late: 1, keep: 2, stay: 3 }; L.rows.sort(function (a, b) { return at[a.v.k] - at[b.v.k] || (b.rest || 0) - (a.rest || 0) || (b.wk || 0) - (a.wk || 0); });
      box.innerHTML = answer(L, own) + (own && DP.mycats && L.wi < DP.E.REG_WEEKS ? DP.mycats.line(t, { say: '"Weeks left" leaves them out; the verdict and next week count all ' + DP.E.NC + '.' }) : '') + (L.rows.length ? '<ul class="list-plain mr">' + L.rows.map(function (r, i) { return row(L, r).replace('<li>', i >= 5 ? '<li class="xrow">' : '<li>'); }).join('') + '</ul>' + ui.xmore(L.rows.length, 5, 'players') : '') +
        (L.stuck.length ? '<p class="small muted">Up for good: ' + L.stuck.map(function (p) { return ui.plink(p); }).join(', ') + ' (graduated).</p>' : '') + M.noneText(L) +
        '<details class="fine"><summary>How this is worked out</summary><p>The verdict for the next lock is the lineup check\'s on the Team Hub: a call-up has to add more than ' + DP.E.WASH + ' expected categories, and ' + DP.E.DROP_WORTH + ' for each player dropped for him and when he can\'t go back down. Next week = the best lineup with him against the best one without him: what somebody already on the Active + Bench would add in his place isn\'t counted for him. "Vs the lineup set now" is the Dashboard\'s number: the whole change, next to the starters in Fantrax today. Weeks left = the best lineups of those weeks with and without him. ' +
        'Before he graduates, the question is whether he starts in at least half of the weeks left: then he is worth a spot for good. Calling him up doesn\'t change his contract: he plays at $0 this season, and it is his NHL games that bring the ELC.</p></details>';
    }, function () { return document.body.contains(box); });
  };
})();
