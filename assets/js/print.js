/* Dynasty Puck HQ - printing. Any page prints on white with dark text whatever look is on, without menus, buttons and boxes to
   type in, and with a line on top that says what it is and how old the numbers are (assets/app.css, "On paper").
     DP.printPage()   the browser's print window; from "Jump to" ("Print this page") and Ctrl+P / Cmd+P */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, esc = U.esc, root = document.documentElement, was = null, opened = [], folds = [];
  DP.printPage = function () { setTimeout(function () { window.print(); }, 60); };   // after the search list has closed
  function before() {
    if (was !== null) return; was = root.dataset.theme || 'dark'; if (window.dpLook) window.dpLook('paper'); root.dataset.theme = 'light';
    var m = U.qs('#main'), h = m && m.querySelector('h1'), d = document.createElement('div'); if (!m) return;
    d.className = 'prt-h'; d.innerHTML = '<b>Dynasty Puck HQ</b><span>' + esc([h ? h.textContent.trim() : '', DP.state.team ? U.teamName(DP.state.team) : ''].filter(Boolean).join(' · ')) + '</span><span>Printed ' + esc(U.date(new Date(U.today() + 'T12:00:00Z'))) + (DP.meta && DP.meta.built ? ' · data of ' + esc(U.builtText()) : '') + '</span>';
    m.insertBefore(d, m.firstChild);
    // a list folded on the screen that belongs on paper (<details data-prt>)
    folds = [].slice.call(m.querySelectorAll('details[data-prt]:not([open])')); folds.forEach(function (x) { x.open = true; });
    // a chosen value reads as text: a dropdown on paper is only its value (one that only adds something, "+ Add player, pick, cap", has none)
    opened = [].slice.call(m.querySelectorAll('select')).filter(function (s) { return s.offsetParent && s.selectedIndex >= 0 && !(s.value === '' && /^\s*[+＋]/.test(s.options[s.selectedIndex].text)); }).map(function (s) { var t = document.createElement('span'); t.className = 'prt-v'; t.textContent = s.options[s.selectedIndex].text; s.parentNode.insertBefore(t, s); return t; }).concat([d]);
  }
  function after() { if (was === null) return; root.dataset.theme = was; was = null; opened.forEach(function (e) { e.remove(); }); opened = []; folds.forEach(function (x) { x.open = false; }); folds = []; if (window.dpLook) window.dpLook(); }
  window.addEventListener('beforeprint', before); window.addEventListener('afterprint', after);
})();
