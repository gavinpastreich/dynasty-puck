/* Dynasty Puck HQ - what the commissioner writes for everybody in config/league.json (docs/COMMISSIONER.md): the notice on top of the
   Dashboard and of your own Team Hub, the list "What changed in the rules, and when" on Rules & Methods, and the
   league's own dates (rookie draft, calls due, auction ...) on the Weekly Calendar. The build reads and checks it (tools/league_notes.py); without it nothing is shown. The text
   is plain: it goes through U.esc here. Kept on this device: dp_noticeOff, the text somebody has hidden (a new text shows again).
   Test: tools/test/quick_check.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;

  /** The notice that stands now: {text, link}, or null (none, its last day is over, or hidden on this device). */
  DP.noticeNow = function () {
    var n = (DP.meta || {}).notice; if (!n || typeof n.text !== 'string' || !n.text) return null;
    var end = Date.parse(n.until); return end > +DP.E.now() && U.store.get('noticeOff', null) !== n.text ? n : null;
  };
  DP.noticeHtml = function () {
    var n = DP.noticeNow(); if (!n) return '';
    var own = /^#\/([\w-]*)/.exec(n.link || ''), pi = own && DP.pageInfo && DP.pageInfo(DP.routeNow(own[1] || 'home')), out = /^https:\/\//.test(n.link || '');
    return '<div class="notice small" role="note" data-notice>' + ui.icon('news') + '<span><b>From the commissioner:</b> ' + esc(n.text) +
      (own || out ? ' <a href="' + esc(n.link) + '"' + (out ? ' target="_blank" rel="noopener">Open the link ↗' : '>' + (pi ? esc(pi[2]) : 'Open the page') + ' →') + '</a>' : '') + '</span>' +
      '<button type="button" class="btn sm ghost" data-noticehide>Hide</button></div>';
  };
  document.addEventListener('click', function (e) {
    if (!(e.target.closest && e.target.closest('[data-noticehide]'))) return;
    if (!U.store.set('noticeOff', DP.meta.notice.text)) U.notKept(); else U.undo('Hidden until there is a new notice', function () { U.store.del('noticeOff'); DP.render(); });
    U.qsa('[data-notice]').forEach(function (x) { x.remove(); }); var m = U.qs('#main'); if (m) m.focus({ preventScroll: true });
  });

  // ------------------------------------------------------------ the rule changes, newest first
  var YMD = /^\d{4}-\d\d-\d\d$/, day = function (d) { return new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }); };
  DP.ruleChanges = function () {
    var L = (DP.meta || {}).ruleChanges; return (Array.isArray(L) ? L : []).filter(function (x) { return x && YMD.test(x.date) && typeof x.text === 'string' && x.text; });
  };
  DP.ruleChangesHtml = function () {
    var L = DP.ruleChanges(); if (!L.length) return '';
    return '<details class="u-mt card fold" id="rl-changes"><summary><h2>What changed in the rules, and when <span class="faint small">last ' + day(L[0].date) + '</span></h2></summary>' +
      '<div class="hint">Changes, and questions the commissioner has settled, newest first. The rules above already have them.</div><dl class="rl-ch">' +
      L.map(function (x, i) { return (i && L[i - 1].date === x.date ? '' : '<dt>' + day(x.date) + '</dt>') + '<dd>' + esc(x.text) + '</dd>'; }).join('') + '</dl></details>';
  };

  // ------------------------------------------------------------ the league's dates (they are in the calendar feeds too: write_calendars in the build)
  // {on: the day, by the Eastern calendar, t: its moment for the order and the "is it over", at: true with a clock time, name, note}
  var et = function (d) { return d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' }); };
  var order = function (a, b) { return a.on < b.on ? -1 : a.on > b.on ? 1 : a.t - b.t; };
  /** The league's dates from today on, in their order. */
  DP.leagueDates = function () {
    var L = (DP.meta || {}).dates, today = et(DP.E.now());
    return (Array.isArray(L) ? L : []).filter(function (x) { return x && YMD.test(x.date) && x.date >= today && typeof x.name === 'string' && x.name; })
      .map(function (x) { var t = Date.parse(x.at); return { on: x.date, t: t || Date.parse(x.date + 'T12:00:00Z'), at: !!t, name: x.name, note: typeof x.note === 'string' ? x.note : '' }; })
      .sort(order);
  };
  /** The same with the trade deadline (a setting of its own) in its place, for any list of what is coming up. */
  DP.leagueDatesAll = function () {
    var L = DP.leagueDates(), dl = DP.E.RULES.tradeDeadline ? new Date(DP.E.RULES.tradeDeadline) : null;
    return dl && dl > DP.E.now() ? L.concat({ on: et(dl), t: +dl, at: true, name: 'Trade deadline', note: '' }).sort(order) : L;
  };
  var o = { weekday: 'short', month: 'short', day: 'numeric' };
  /** "Tue, Jun 15" or "Sat, Aug 14, 7:00 PM ET" */
  DP.leagueDateText = function (x) { return x.at ? U.leagueTime(new Date(x.t), o) + U.ownTime(new Date(x.t)) : new Date(x.t).toLocaleDateString('en-US', Object.assign({ timeZone: 'UTC' }, o)); };
  var away = function (x) { var n = Math.round((Date.parse(x.on) - Date.parse(et(DP.E.now()))) / 864e5); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : 'in ' + n + ' days'; };
  DP.leagueDatesHtml = function () {
    var L = DP.leagueDates(); if (!L.length) return '';
    L = DP.leagueDatesAll();   // the trade deadline stands among them, as in the feeds
    return '<section class="lg-d" id="league-dates" data-xbox aria-labelledby="lg-d-h"><h2 class="small" id="lg-d-h">The league\'s dates</h2><ul class="list-plain small">' + L.map(function (x, i) {
      return '<li class="' + ui.xm2(i, 3, 6).trim() + '"><span class="lg-w">' + esc(DP.leagueDateText(x)) + '</span><span><b>' + esc(x.name) + '</b> <span class="muted">' + away(x) + '</span>' + (x.note ? '<br><span class="muted">' + esc(x.note) + '</span>' : '') + '</span></li>';
    }).join('') + '</ul>' + ui.xmore2(L.length, 3, 6, 'dates') + '<p class="small muted u-mb0">They are in the <a href="#/alerts">calendar for your phone</a> too, with the lineup locks.</p></section>';
  };

  // ------------------------------------------------------------ the league's year: what is due when, and the page for it (Start Here;
  // the next one stands on the Dashboard). The days come from the season's weeks, the trade deadline, the World Juniors file and
  // the league's own dates: one with "auction", "call" or "draft" in its name is that step's day, any other gets a line of its own
  // {k, name, t: its moment or null (no day set yet), end, x: a league date (for its words), due, href, go: what the link says}
  DP.leagueYear = function () {
    var E = DP.E, R = E.RULES, W = E.weeks || [], M = DP.meta || {}, L = R.lineup, now = +E.now(), noon = function (d) { return Date.parse(d + 'T16:00:00Z'); }, out = [], used = [];
    if (!W.length) return out;
    var po = W.filter(function (w) { return w.po; }), wi = E.lockWeek(), dl = R.tradeDeadline ? new Date(R.tradeDeadline) : null, end = E.seasonEnd(), J = (DP.research || {}).wjc, over = E.seasonOver();
    var own = (Array.isArray(M.dates) ? M.dates : []).filter(function (x) { return x && YMD.test(x.date) && typeof x.name === 'string' && x.name; })
      .map(function (x) { var t = Date.parse(x.at); return { on: x.date, t: t || Date.parse(x.date + 'T12:00:00Z'), at: !!t, name: x.name, note: typeof x.note === 'string' ? x.note : '' }; }).sort(order);
    // the first league date about a step that isn't over, else the last one that is
    var find = function (re, not) { var a = own.filter(function (x) { return re.test(x.name) && !(not && not.test(x.name)); }), x = a.filter(function (y) { return done(y) === false; })[0] || a[a.length - 1] || null; if (x) used.push(x); return x; };
    var done = function (x) { return x.at ? x.t < now : x.on < et(E.now()); };
    var add = function (k, name, t, due, href, go, o) { out.push(Object.assign({ k: k, name: name, t: t, due: due, href: href, go: go, over: t !== null && t < now }, o)); };
    var step = function (k, name, x, due, href, go) { add(k, x ? x.name : name, x ? x.t : null, due + (x && x.note ? ' ' + x.note : ''), href, go, x ? { x: x, over: done(x) } : {}); };
    add('start', 'The season starts', +E.lockTime(0), 'The first lineup lock.', '#/matchup', 'Weekly Matchup');
    if (wi) add('locks', 'Lineups lock, every week', +E.lockTime(wi), 'Start ' + L.F + ' forwards, ' + L.D + ' defensemen and ' + L.G + ' goalies. Whoever sits stays out all week, so pickups and call-ups come before the lock too.', '#/matchup', 'Weekly Matchup', { every: 1 });
    if (J && J.start && J.end) add('wjc', 'World Juniors', noon(J.start), 'Your prospects, and next summer\'s draft class, on one stage.', '#/wjc', 'World Juniors', { end: noon(J.end), over: noon(J.end) + 864e5 / 2 < now });
    if (dl && !isNaN(dl)) add('deadline', 'Trade deadline', +dl, 'The last trades of the season.' + (R.htdPct ? ' The team that has a player at that moment and keeps him until he is a free agent pays ' + U.rule('htd') + ' less for him in the auction.' : ''), '#/deadline', 'Trade Deadline');
    if (po.length) add('playoffs', 'The playoffs start', noon(po[0].start), U.rule('po') + ' teams, ' + po.length + ' weeks. If you\'re out, next season has begun: contracts, picks and prospects.', '#/playoffs', 'Playoff odds');
    if (end) add('end', 'The season ends', +end, 'Trades open again, and contracts that have run out make free agents.', '#/offseason', 'Offseason Planner', { day: 1 });
    var own1 = find(/\bcalls?\b|\bELC|\bRFA/i), own2 = find(/auction/i, /\bcalls?\b|test/i), own3 = find(/draft/i, /NHL/i), rounds = (DP.league || {}).rounds || 3;
    var S = [['calls', 'Contract calls', own1, 'Every entry-level or RFA deal that is up, and every prospect who graduated: sign him, and for how long, or let him go.', '#/offseason?tab=dec', 'Your calls'],
      ['auction', 'Free-agent auction', own2, 'Fill the open spots under next season\'s cap. The winning bid sets the years.', '#/offseason?tab=auction', 'Auction plan'],
      ['draft', 'Rookie draft', own3, rounds + ' rounds, the worst record picks first.', '#/draft?tab=day', 'Draft day']];
    S.forEach(function (s) { step.apply(null, s); });
    own.forEach(function (x) { if (used.indexOf(x) < 0) add('own', x.name, x.t, x.note, '', '', { x: x, over: done(x) }); });
    // in the order they come; a step without a day keeps its place behind the season's end
    var last = Math.max.apply(null, out.filter(function (x) { return x.k === 'end'; }).map(function (x) { return x.t; }).concat(0)), key = function (x, i) { return x.t === null ? last + 1 + i : x.t; };
    out.forEach(function (x, i) { x.s = key(x, i); });
    return out.sort(function (a, b) { return a.s - b.s; }).filter(function (x) { return !(over && x.k === 'wjc'); });
  };
  var when = function (x) {
    if (x.t === null) return '<span class="faint">no date set yet</span>';
    if (x.x) return esc(DP.leagueDateText(x.x));
    if (x.end) return esc(U.date(new Date(x.t)).replace(/,? \d{4}$/, '')) + ' to ' + esc(U.date(new Date(x.end)).replace(/,? \d{4}$/, ''));
    return esc(x.k === 'start' || x.k === 'locks' || x.k === 'deadline' ? U.leagueTime(new Date(x.t), o) + U.ownTime(new Date(x.t)) : new Date(x.t).toLocaleDateString('en-US', Object.assign({ timeZone: x.day ? 'America/New_York' : 'UTC' }, o)));
  };
  var dayOf = function (x) { return x.x ? x.x.on : et(new Date(x.t)); };
  /** The next day something is due (not the weekly lock, which stands on every page about it, nor a tournament to watch): {k, name, text, away, href: its page or ''}, or null. */
  DP.nextLeagueDate = function () {
    var x = DP.leagueYear().filter(function (y) { return !y.over && y.t !== null && !y.every && y.k !== 'wjc'; })[0];
    return x ? { k: x.k, name: x.name, text: when(x), away: away({ on: dayOf(x) }), href: x.href } : null;
  };
  /** The day the commissioner has set for a step of the summer ('calls', 'auction', 'draft'), in words, or null while there is none. */
  DP.leagueDay = function (k) { var x = DP.leagueYear().filter(function (y) { return y.k === k; })[0]; return x && x.x ? DP.leagueDateText(x.x) : null; };
  DP.leagueYearHtml = function () {
    var L = DP.leagueYear(); if (!L.length) return '';
    var next = null, past = L.filter(function (x) { return x.over; }), todo = L.filter(function (x) { return !x.over; }), row = function (x, i) {
      if (x.over) return '<li><span class="ly-w">' + when(x) + '</span><b>' + esc(x.name) + '</b></li>';
      var on = x.end && x.t < +DP.E.now(), first = !next && x.t !== null && !on; if (first) next = x;   // (the first one still to come, whatever it is: the tag stood on the trade deadline, under the World Juniors and Monday's lock)
      return '<li class="' + (first ? 'on' : '') + ui.xm(i, 5) + '"><span class="ly-w">' + when(x) + (x.t === null ? '' : '<br><span class="muted">' + (x.every && !first ? 'next: ' : '') + (on ? 'on now' : away({ on: dayOf(x) })) + '</span>') + '</span><span><b>' + esc(x.name) + '</b>' + (first ? ' <span class="badge info">next</span>' : '') + (x.due ? '<br><span class="muted">' + esc(x.due) + '</span>' : '') + (x.href ? ' <a href="' + x.href + '">' + esc(x.go) + ' →</a>' : '') + '</span></li>';
    }, unset = L.some(function (x) { return x.t === null; });
    return '<div class="card" id="league-year"><h2>The league\'s year</h2><div class="hint">What is due, when, and the page for it.</div><ul class="list-plain ly small">' + todo.map(row).join('') + '</ul>' + ui.xmore(todo.length, 5, '') +
      (past.length ? '<details class="fine"><summary>Behind us: ' + past.length + (past.length === 1 ? ' date' : ' dates') + '</summary><ul class="list-plain ly small">' + past.map(row).join('') + '</ul></details>' : '') +
      '<p class="small muted u-mb0">' + (unset ? 'The commissioner sets the days of the summer. Once one is set it stands here, on the Dashboard and in the calendar' : 'All of them are in the calendar') + ' <a href="#/alerts">for your phone</a>.</p></div>';
  };
})();
