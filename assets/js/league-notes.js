/* Dynasty Puck HQ - what the commissioner writes for everybody in config/league.json (docs/COMMISSIONER.md): the notice on top of the
   Dashboard and of your own Team Hub. The build reads and checks it (tools/league_notes.py); without it nothing is shown. The text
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
})();
