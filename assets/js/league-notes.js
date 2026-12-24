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
})();
