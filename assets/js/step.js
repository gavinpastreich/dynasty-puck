/* Dynasty Puck HQ - one step at a time (plan 9.10).
   1. Weeks and teams: a ‹ and a › beside a page's main list (LISTS below), and the left and right arrow keys when nothing
      else is using them.
   2. Players: a name tapped in a list remembers that list, so the quick view and the player page have ‹ 3 of 48 › to the
      next one: a tap, the arrow keys, or a sideways swipe on the quick view. The list lives in this tab only
      (sessionStorage dp_trail) and holds what was on the screen: the rows left by the filters, in the order shown.
   Test: tools/test/step_check.js */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, esc = U.esc;
  var LISTS = ['m-w', 'lv-week', 'wk-n', 'cl-w', 'pk-w', 't-week', 'pw-w', 'wjd-d', 'tsel', 'yr-sel'];

  // ------------------------------------------------------------ weeks and teams
  // the option one step on: by number when the list is numbered (some lists run newest first), else as listed
  function next(s, d) {
    var o = [].filter.call(s.options, function (x) { return !x.disabled && x.value !== '' && x.value !== 'all'; }), cur = s.value;
    if (o.every(function (x) { return /^\d+$/.test(x.value); })) o.sort(function (a, b) { return a.value - b.value; });
    var i = o.findIndex(function (x) { return x.value === cur; });
    return i < 0 ? null : o[i + d] || null;
  }
  function set(b, s, d) { var o = next(s, d); b.disabled = !o; b.setAttribute('aria-label', (d < 0 ? 'Previous' : 'Next') + (o ? ': ' + o.textContent.trim() : '')); }
  function fresh(s) { var w = s.parentNode; U.qsa('.stepb', w).forEach(function (b) { set(b, s, +b.dataset.step); }); }
  DP.steppers = function () {
    // (runs after every change on the page; by id, since one search for the ten of them reads the whole page each time)
    LISTS.forEach(function (id) {
      var s = document.getElementById(id); if (!s || s.dataset.st) return; s.dataset.st = '1';
      if (s.options.length < 2) return;
      var w = document.createElement('span'), l = s.closest('label'); w.className = 'stepper';
      if (l && !l.htmlFor) l.htmlFor = s.id;   // the word beside it still means the list, not the first button
      // and is the list's whole name: the buttons land inside the label, so it read "Week Previous: Week 13 Next: Week 15"
      if (l && !s.getAttribute('aria-label')) { var c = l.cloneNode(true); U.qsa('select', c).forEach(function (x) { x.remove(); }); if (c.textContent.trim()) s.setAttribute('aria-label', c.textContent.trim()); }
      var had = document.activeElement === s;
      s.parentNode.insertBefore(w, s); w.appendChild(s); if (had) s.focus({ preventScroll: true });
      [-1, 1].forEach(function (d) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'stepb'; b.dataset.step = d; b.textContent = d < 0 ? '‹' : '›';
        w.insertBefore(b, d < 0 ? s : null); set(b, s, d);
      });
      s.addEventListener('change', function () { fresh(s); });
    });
  };
  var want = null;   // the button to have the focus back after the page it changed is drawn again
  function step(s, d, byButton) {
    var o = next(s, d); if (!o) return false;
    want = byButton ? { id: s.id, d: d, at: Date.now() } : null;
    s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); refocus(); setTimeout(refocus, 60); setTimeout(refocus, 400);
    return true;
  }
  function refocus() {
    if (!want || Date.now() - want.at > 1500) return;
    var a = document.activeElement; if (a && a !== document.body && a.id !== 'main' && document.body.contains(a) && !/^(H1|SELECT)$/.test(a.tagName)) return;
    var s = document.getElementById(want.id), w = s && s.closest('.stepper'), b = w && (U.qs('.stepb[data-step="' + want.d + '"]:not(:disabled)', w) || s); if (b) b.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------ the list a player was opened from
  var T = null;
  function load() { try { return JSON.parse(sessionStorage.getItem('dp_trail') || 'null'); } catch (e) { return null; } }
  function save() { try { sessionStorage.setItem('dp_trail', JSON.stringify(T)); } catch (e) { /* private window: this page only */ } }
  // a player's id, or for a prospect's report 'radar:<key>' / 'draft:<key>' (quick.js)
  function idOf(a) { return a.dataset.pid || (DP.prosId && DP.prosId(a)); }
  function who(id) { return id.indexOf(':') > 0 ? DP.quickPros(id, true) : DP.E && DP.E.byId[id]; }
  // the names shown with this one: its column in a table, else its list or its card
  function around(a) {
    var td = a.closest('td, th'), box = a.closest('tbody'), L;
    if (td && box) { var c = td.cellIndex; L = U.qsa('tr', box).filter(function (r) { return r.offsetParent !== null; }).map(function (r) { return r.cells[c] && U.qsa('a.plink', r.cells[c]).filter(idOf)[0]; }); }
    else { box = a.closest('.lineup, ul, ol, .card'); L = box ? U.qsa('a.plink', box).filter(function (x) { return idOf(x) && x.offsetParent !== null; }) : []; }
    var ids = []; L.forEach(function (x) { if (x && ids.indexOf(idOf(x)) < 0) ids.push(idOf(x)); });
    return ids.length > 1 && ids.indexOf(idOf(a)) >= 0 ? ids : null;
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a.plink'); if (!a || !idOf(a)) return;
    if (a.closest('#modal-bg')) return;   // a name inside a card: the list stays what it was, and has it or not
    var ids = around(a); T = ids ? { ids: ids } : null; save();
  }, true);
  function at(id) { if (!T) T = load(); return T && T.ids ? T.ids.indexOf(id) : -1; }
  function near(id, d) { var i = at(id), j, q; if (i < 0) return null; for (j = i + d; j >= 0 && j < T.ids.length; j += d) if ((q = who(T.ids[j]))) return q; return null; }
  DP.trailBar = function (p) {
    var i = at(p.id); if (i < 0 || T.ids.length < 2) return '';
    var b = function (d) { var q = near(p.id, d), w = d < 0 ? 'Previous' : 'Next'; return '<button type="button" class="btn" data-trail="' + d + '"' + (q ? ' aria-label="' + w + ' player: ' + esc(q.n) + '"' : ' disabled aria-label="' + w + ' player"') + '>' + (d < 0 ? '‹ ' : '') + '<span class="tr-n">' + (q ? esc(q.n) : '') + '</span>' + (d > 0 ? ' ›' : '') + '</button>'; };
    return '<div class="trail" data-of="' + esc(p.id) + '">' + b(-1) + '<span class="small muted nw">' + (i + 1) + ' of ' + T.ids.length + '</span>' + b(1) + '</div>';
  };
  function move(bar, d, byKey) {
    var q = near(bar.dataset.of, d); if (!q) return false;
    if (bar.closest('#modal-bg')) {
      DP.quickView(q.id);
      if (!byKey) { var n = U.qs('#modal-bg .trail [data-trail="' + d + '"]:not(:disabled)') || U.qs('#modal-bg .trail button:not(:disabled)'); if (n) n.focus({ preventScroll: true }); }
    } else { DP.stepping = 1; location.replace(q.href || '#/player/' + encodeURIComponent(q.id)); }   // Back still goes to the list, not through everyone seen
    return true;
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.stepb, [data-trail]'); if (!b || b.disabled) return;
    if (b.dataset.trail) move(b.closest('.trail'), +b.dataset.trail);
    else step(U.qs('select', b.closest('.stepper')), +b.dataset.step, true);
  });
  // the arrow keys, when nothing else has them: not in a box, a list, a row of tabs or a table being scrolled
  document.addEventListener('keydown', function (e) {
    if (!/^Arrow(Left|Right)$/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.defaultPrevented) return;
    var a = document.activeElement, d = e.key === 'ArrowLeft' ? -1 : 1, open = U.qs('#modal-bg.open');
    if (a && a.closest('input, textarea, select, [contenteditable], [role=tab], [role=slider], [role=listbox], svg')) return;
    if (open) { var q = open.classList.contains('qv') && U.qs('.trail', open); if (q && move(q, d, true)) e.preventDefault(); return; }
    if (U.qs('#picker-bg.open')) return;
    if (a && a !== document.body && a.id !== 'main' && !a.closest('.stepper, .trail, h1')) return;
    var bar = U.qs('#main > .trail, #main .trail'), s = bar ? null : U.qsa('#main .stepper').filter(function (x) { return x.offsetParent !== null; })[0];
    if (bar ? move(bar, d, true) : s && step(U.qs('select', s), d)) e.preventDefault();
  });
  // a sideways swipe on the quick view (not from the screen's edge, which is the phone's own Back, nor on something that scrolls)
  var t0 = null;
  document.addEventListener('touchstart', function (e) {
    var m = e.target.closest && e.target.closest('#modal-bg.qv .modal'), t = e.touches[0], x = e.target; t0 = null;
    if (!m || e.touches.length !== 1 || t.clientX < 24 || t.clientX > window.innerWidth - 24) return;
    for (; x && x !== m; x = x.parentNode) if (x.scrollWidth > x.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(x).overflowX)) return;
    t0 = { x: t.clientX, y: t.clientY, at: Date.now() };
  }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (!t0) return; var t = e.changedTouches[0], dx = t.clientX - t0.x, dy = t.clientY - t0.y, ms = Date.now() - t0.at; t0 = null;
    var bar = U.qs('#modal-bg.qv.open .trail');
    if (bar && ms < 700 && Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) move(bar, dx < 0 ? 1 : -1, true);
  }, { passive: true });
})();
