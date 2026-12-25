/* Dynasty Puck HQ - the search box answers simple questions itself: "when do lineups lock", "who do I play next week", "cap space
   gators", "who has makar", "is hughes hurt". DP.answers(typed) gives up to three lines (kind 'ans' in jump.js), each with the page
   it came from behind it. A line is only given when every word typed is understood: the subject of the question, a team, a player,
   or a small word; anything else is left to the search as it was. Every number is one the site shows elsewhere, from the same
   function. Test: tools/test/answers_check.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui;

  var SMALL = {};
  ('what which when where who how much many long do does did is are am was will can could would i we my me mine our us the a an to of for on in at by it have has ' +
   'got get there left now currently this season year his he their they and still right show tell any next week be been player team roster every each all with against ' +
   'not no isnt ever about whose').split(' ').forEach(function (w) { SMALL[w] = 1; });

  var put = function (ic, label, run) { return { kind: 'ans', key: null, icon: ui.icon(ic), label: label, sub: '', s: -20, run: run }; };
  var team = function (t) { return U.teamName(t); };
  var go = function (r, q) { return function () { DP.go(r, null, q); }; };

  // ------------------------------------------------------------ about the league
  function lock() {
    var E = DP.E, wi = E.lockWeek(); if (wi === null) return [put('lock', 'No lineup locks left this season', go('matchup'))];
    return [put('lock', U.wk(E.weeks[wi]) + ' lineups ' + DP.lockText(wi).replace(/^locks /, 'lock '), go('matchup'))];
  }
  function deadline() {
    var E = DP.E, t = E.deadlineText(); if (!t) return null;
    var c = DP.countdown(new Date(E.RULES.tradeDeadline));
    return [put('deadline', c ? 'The trade deadline is ' + t + ' (in ' + c.text + ')' : E.tradesClosed() ? 'Trades have been closed since ' + t + ', until the season is over' : 'The trade deadline was ' + t, go('deadline'))];
  }
  var md = function (s) { return new Date(s + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }); };
  function week() {
    var E = DP.E, i = E.nowWeek(), w = E.weeks[i];
    if (E.seasonOver()) return [put('plan', 'The ' + DP.sy(0) + ' season is over', go('standings'))];
    if (!w) return [put('plan', 'The season starts ' + md(E.weeks[0].start), go('matchup'))];
    return [put('plan', U.wk(w) + (w.po ? '' : ' of ' + E.REG_WEEKS) + ': ' + md(w.start) + ' to ' + md(w.end), go('matchup'))];
  }
  function table() { var act = DP.E.actual(); return act && !act.odd ? act : null; }
  var wlt = function (r) { return r.W + '-' + r.L + '-' + r.T; };
  function first() {
    var act = table(); if (!act) return null;
    var L = act.list.map(function (r) { return [DP.standPlace(r.t), r]; }).sort(function (a, b) { return a[0] - b[0]; }).slice(0, 3);
    return [put('standings', L.map(function (x) { return U.ord(x[0]) + ': ' + team(x[1].t) + ' ' + wlt(x[1]); }).join(' · '), go('standings'))];
  }
  // the first season whose cap space can still be used: this one, or the coming one once the season is over
  function capYear() { return DP.E.seasonOver() ? 1 : 0; }
  function mostCap() {
    var E = DP.E, k = capYear(), L = E.teams.map(function (t) { return [E.teamCap(t)[k].space, t]; }).sort(function (a, b) { return b[0] - a[0]; }).slice(0, 3);
    return [put('cap', 'Most cap space' + (k ? ' in ' + DP.sy(k) : '') + ': ' + L.map(function (x) { return team(x[1]) + ' ' + U.m(x[0]); }).join(', '), go('cap', { view: 'cap' }))];
  }

  function ends() {
    var E = DP.E, a = E.weeks[E.REG_WEEKS], z = E.weeks[E.NW - 1], i = E.nowWeek(); if (!a || !z) return null;
    return [put('playoffs', (i >= E.REG_WEEKS ? 'The playoffs started ' : 'The playoffs start ') + md(a.start) + ' (' + U.wk(a, 'sh') + ') and end ' + md(z.end), go('playoffs'))];
  }

  // ------------------------------------------------------------ about a team
  function opp(t, S) {
    var E = DP.E, n = S.n, m = /\bweek (\d+)\b/.exec(n), wi = m ? m[1] - 1 : /\bnext\b/.test(n) ? Math.max(0, E.nowWeek() + 1) : DP.planWeek() - 1;
    var w = E.weeks[wi]; if (!m && E.seasonOver()) return week(); if (!w) return null;
    var o = E.opponent(t, wi); if (!o) return w.po ? [put('matchup', team(t) + ' has no matchup in ' + U.wk(w, 'in') + (E.poPairs(wi) ? '' : ' yet'), go('playoffs'))] : null;
    var sc = DP.league.score, live = sc && sc.teams && !sc.est && !sc.test && sc.week === wi + 1 && DP.liveNow && DP.liveNow(t, o), s = live ? DP.scoreNow(t, o, live) : null, r = table(), pl = r && r.rec[o] ? DP.standPlace(o) : null;
    var txt = U.wk(w) + ': ' + team(t) + ' vs ' + team(o) + (pl ? ' (' + U.ord(pl) + ', ' + wlt(r.rec[o]) + ')' : '');
    if (s && s[0] + s[1] > 0) txt += ', ' + (s[0] === s[1] ? 'level at ' + s[0] + '-' + s[1] : (s[0] > s[1] ? (sc.final ? 'won ' : 'ahead ') : (sc.final ? 'lost ' : 'behind ')) + s[0] + '-' + s[1]) + '-' + s[2];
    return [put('matchup', txt, t === DP.state.team ? go('matchup', { w: wi + 1 }) : go('fixtures'))];
  }
  function lastWeek(t) {
    // the team's last matchup, a playoff round too (in the playoffs it gave the last regular week's result)
    var E = DP.E, its = function (x) { return DP.weekResults(x).filter(function (y) { return y.a === t || y.b === t; })[0]; }, w = E.history().weeks.filter(its).slice(-1)[0], g = w && its(w); if (!g) return null;
    var a = g.a === t, m = a ? g.sa : g.sb;
    return [put('matchup', U.wk(E.weeks[w.n - 1]) + ': ' + team(t) + (m.W > m.L ? ' beat ' : m.W < m.L ? ' lost to ' : ' tied ') + team(a ? g.b : g.a) + ', ' + wlt(m), go('weekly', { w: w.n }))];
  }
  function cap(t) {
    var E = DP.E, c = E.teamCap(t), k = capYear(), sp = function (x, w) { return x < 0 ? U.m(-x) + ' over the cap' : U.m(x) + w; };
    return [put('cap', team(t) + ': ' + sp(c[k].space, ' cap space') + ' in ' + DP.sy(k) + ', ' + sp(c[k + 1].space, '') + ' in ' + DP.sy(k + 1) + ' with today\'s contracts', go('cap', { view: 'cap', team: t === DP.state.team ? undefined : t }))];
  }
  function place(t) {
    var act = table(), r = act && act.rec[t]; if (!r) return null;
    return [put('standings', team(t) + ': ' + U.ord(DP.standPlace(t)) + ' of ' + DP.E.teams.length + ', ' + wlt(r) + ' in categories', go('standings'))];
  }
  function odds(t) {
    var E = DP.E, st = DP.poStatus(t); if (st && (st.out || st.champ)) return [put('playoffs', team(t) + ' ' + st.text, go('playoffs'))];
    if (DP.early(0)) return [put('season', DP.earlyText(0, t), go('season'))];
    var r = E._bsim && E._bsim.v === E.version && E._bsim.res.filter(function (x) { return x.t === t; })[0]; if (!r) return null;   // (never simulated for a search: that takes a second)
    return [put('season', team(t) + ': ' + (st ? U.ord(st.seed) + ' seed' : DP.poPct(r.po) + ' to make the playoffs') + ', ' + DP.poPct(r.champ) + ' to win the title', go('season'))];
  }
  function picks(t, S) {
    var P = DP.E.picksOf(t), y = S.year || Math.min.apply(null, P.map(function (p) { return p.year; })), L = P.filter(function (p) { return p.year === y; }).sort(function (a, b) { return a.round - b.round || (a.orig === t ? -1 : b.orig === t ? 1 : 0); }); if (!P.length) return null;
    var more = S.year ? 0 : P.length - L.length;
    return [put('picks', U.poss(team(t)) + ' ' + y + ' picks: ' + (L.length ? L.map(function (p) { return 'R' + p.round + (p.orig !== t ? ' (' + team(p.orig) + ')' : ''); }).join(', ') : 'none') + (more ? ' · ' + more + ' in later years' : ''), go('picks'))];
  }

  // ------------------------------------------------------------ about a player (each gives one line; a last name can be several)
  var last = function (p) { var i = (p.cy || []).map(function (x) { return typeof x === 'number'; }).lastIndexOf(true); return i < 0 ? '' : ' through ' + DP.sy(i); };
  var where = function (p) { return p.gm ? team(p.gm) : p.wv ? 'on waivers' : 'free agent'; };
  var ABOUT = {
    who: function (p) { return p.n + (p.gm ? ' is on ' + team(p.gm) + (p.fs === 'IR' ? ', in an IR slot' : p.fs === 'M' ? ', in a Minors slot' : '') : p.wv ? ' is on waivers' : ' is a free agent'); },
    pay: function (p) { return p.n + ': ' + (p.gm ? (p.sal26 ? U.sal(p.sal26) : '$0') + (p.ct === 'MNR' ? '' : last(p)) + ' (' + p.ct + '), ' + team(p.gm) : where(p) + ', no contract'); },
    inj: function (p) { return p.n + (p.inj ? ': ' + [p.inj[4] ? 'contract holdout' : p.inj[0], p.inj[1], p.inj[2]].filter(Boolean).join(' · ') + ' (Daily Faceoff, ' + U.date(new Date(p.inj[3] + 'T12:00:00Z')) + ')' : ' is not on the injury report'); },
    val: function (p) { return p.n + ': dynasty value ' + U.fmt(p.DV, 1) + (DP.dvRankText(p) ? ', ' + DP.dvRankText(p) : ''); },
    age: function (p) { return p.age ? p.n + ' is ' + U.fmt(U.ageNow(p), 1) + (p.dob ? ' (born ' + new Date(p.dob + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) + ')' : '') : null; },
    games: function (p) {
      var E = DP.E, sc = p.nt26 && DP.nhl && DP.nhl.sched && DP.nhl.sched[p.nt26]; if (!sc) return null;
      if (DP.offNhl(p)) { var c = DP.clubNow(p); return p.n + ' is not on an NHL roster' + (c ? ': playing for ' + c[2] + ' (' + c[1] + ')' : ''); }
      var at = E.dayIndex(E.now().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })), g = sc.filter(function (r) { return r[0] >= at; }).slice(0, 3);
      return p.n + (p.inj ? ' (' + ui.injWord(p) + ')' : '') + (g.length ? ', next games: ' + g.map(function (r) {
        return new Date(E.seasonStart + r[0] * 864e5).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) + (r[2] ? ' vs ' : ' at ') + r[1]; }).join(' · ') : ' has no games left this season');
    }
  };
  function about(k) {
    return function (P) {
      return P.map(function (p) { var s = ABOUT[k](p); return s && put({ who: 'jersey', pay: 'cap', inj: 'injuries', val: 'values', age: 'jersey', games: 'plan' }[k], s, function () { if (DP.quickOpen) DP.quickOpen(p.id); else DP.openPlayer(p.id); }); }).filter(Boolean);
    };
  }

  // [the words that name the subject, what it is about: '' nobody, 't' a team, 'p' a player; the answer; on: the subject alone
  // asks about your own team ("cap space"), without "my"]
  var WHAT = [
    [/\b(what|which|current) week( is it| is this| are we in| it is)?\b|\bweek is it\b/, '', week],
    [/\b(set |change )?(line ?ups? )?(lock|locks|locked|lineup lock|lock time)\b|\bset (a |my |the )?line ?ups? by\b/, '', lock],
    [/\b(trade |trading )?deadline\b|\blast day (to|for) trades?\b|\btrades? (close|closes|end|ends)\b|\buntil when can (i|we) trade\b/, '', deadline],
    [/\b(playoffs?|season|regular season|final|finals)( week| weeks)? (start|starts|begin|begins|end|ends|over)\b/, '', ends],
    [/\b(in )?(first place|in first|on top|leading the league|in the lead)\b/, '', first],
    [/\bmost (cap|money)( space| room| left)?\b/, '', mostCap],
    [/\bwho (else )?has (any )?(cap space|cap room)( left)?\b/, '', mostCap],
    [/\blast week(s result|s score| result| score)?\b|\b(win|won|results?|scores?|beat|lose|lost)\b(?=.*\blast week)/, 't', lastWeek, /^(the )?last week/],
    [/\b(make |reach |win |get into |miss )?(the )?(playoffs?|title|championship|win it all|win the league)( odds| chances?)?\b|\bodds\b|\bchances?\b/, 't', odds, /\b(odds|chances?)\b/],
    [/\b(draft )?picks?\b/, 't', picks],
    [/\b(opponents?|play|plays|playing|face|faces|facing|match ?up|up against|vs)\b/, 't', opp, /\bopponent\b/],
    [/\b(salary )?cap( space| room| left)?\b|\bpayroll\b|\bmoney\b/, 't', cap, /\bcap (space|room)\b/],
    [/\b(place|rank|ranked|record|standings?|position)\b/, 't', place],
    [/^who\b|\bowners?\b|\bowns?\b|\bowned\b|\brostered\b|\bavailable\b|\b(a )?free agent\b|\bon waivers\b/, 'p', about('who')],
    [/\b(salary|salaries|contracts?|cap (?:hit|space|room)|costs?|paid|makes?|making|earns?|expires?|expiring|signed|term|cap)\b/, 'p', about('pay')],
    [/\b(hurt|injured|injury|injuries|out|back|returns?|returning|healthy|status|ok|playing tonight)\b/, 'p', about('inj')],
    [/\b(dynasty )?(value|worth|ranks?|ranked)\b/, 'p', about('val')],
    [/\b(games?|play|plays|playing|schedule|tonight|today|tomorrow)\b/, 'p', about('games')],
    [/\b(age|old|born|birthday)\b/, 'p', about('age')]
  ];
  var MINE = /\b(i|im|my|me|mine|we|our|us)\b/;

  DP.answers = function (typed) {
    var n = DP.jumpNorm(typed.replace(/['’]s\b/g, '')).replace(/\b(whats)\b/g, 'what').replace(/\b(whos)\b/g, 'who').replace(/\bwhens\b/g, 'when').replace(/\b(hows)\b/g, 'how'), S = { n: n, year: null };
    if (n.length < 3 || !DP.E || !DP.E.P) return [];
    var y = /\b(20\d\d)( \d\d)?\b/.exec(n), text = n; if (y) { S.year = +y[1]; text = n.replace(y[0], ' '); }
    for (var i = 0; i < WHAT.length; i++) {
      var W = WHAT[i], out = null; if (!W[0].test(text)) continue;
      var rest = text.replace(new RegExp(W[0].source, 'g'), ' ').replace(/\b(next )?week( \d+)?\b/g, W[2] === opp ? ' ' : '$&').split(' ').filter(function (w) { return w && !SMALL[w]; }).join(' ');
      if (!W[1]) out = rest ? null : W[2](S);
      else if (W[1] === 't') {
        var t = rest ? DP.jumpTeam(rest) : MINE.test(n) || (W[3] && W[3].test(n)) ? DP.state.team : null;
        out = t ? W[2](t, S) : null;
      } else { var P = rest ? DP.jumpPeople(rest) : []; out = P.length ? W[2](P) : null; }
      if (out && out.length) return out;
    }
    return [];
  };
})();
