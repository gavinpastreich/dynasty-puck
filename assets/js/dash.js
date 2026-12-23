/* Dynasty Puck HQ - the Dashboard the way each reader wants it: cards moved, or put away. Kept on this device (dp_dash):
   { o: the cards in order, once something was moved, h: the cards put away }. pages-overview.js draws the cards and asks
   D.on(card) first, so a card that is put away isn't worked out at all. "What needs me today" isn't a card here: it stays
   first. The arranging itself is the page at #/home?arrange=1. A new card: a line in ALL, at its normal place; it shows
   there for everybody, also for somebody who arranged the page before. Test: tools/test/dash_check.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, D = DP.dash = {};
  // [key, name, needs a team], in the order the page has them
  var ALL = [['week', 'Your week', 1], ['tiles', 'Your numbers', 1], ['news', 'New on the site'], ['since', 'Since your last visit'], ['board', 'Around the league'], ['activity', 'League activity']];
  var list = function (x) { return (Array.isArray(x) ? x : []).filter(function (k, i, a) { return typeof k === 'string' && /^[a-z]{1,20}$/.test(k) && a.indexOf(k) === i; }).slice(0, 40); };
  var name = function (k) { return ALL.filter(function (x) { return x[0] === k; })[0][1]; }, known = function (k) { return ALL.some(function (x) { return x[0] === k; }); };
  D.clean = function (v) { v = v && typeof v === 'object' ? v : {}; var x = { o: list(v.o), h: list(v.h) }; return x.o.length || x.h.length ? x : {}; };   // (a key the site doesn't have today is kept: the card may come back)
  var get = function () { var x = D.clean(U.store.get('dash', {})); return { o: x.o || [], h: x.h || [] }; };
  var put = function (x) { x = D.clean(x); if (x.o) U.store.set('dash', x); else { U.store.del('dash'); if (DP.STAGING) U.store.set('dash', {}); } };
  D.on = function (k) { return get().h.indexOf(k) < 0; };
  D.arranged = function () { var x = get(); return x.o.length + x.h.filter(known).length > 0; };
  // every card's key in this reader's order; one that is new since goes after the card it follows normally
  function order(x) { return DP.tset.order(ALL.map(function (c) { return { k: c[0] }; }), 0, x).map(function (c) { return c.k; }); }
  function cards(me) { return order(get()).filter(function (k) { return me || !ALL.filter(function (c) { return c[0] === k; })[0][2]; }); }
  D.hiddenNames = function (me) { return cards(me).filter(function (k) { return !D.on(k); }).map(name); };

  // C = { card: its HTML, '' when there is nothing in it now }. pin: what isn't a card and shows for a while only (the tour's
  // invitation, "pick your team"): under your week, or first
  D.html = function (C, me, pin) {
    var L = cards(me).filter(D.on), n = D.hiddenNames(me).length, first = me ? 'week' : 'news', h = '';
    if (L[0] !== first) { h = pin; pin = ''; }
    L.forEach(function (k) { h += C[k] || ''; if (k === first) h += pin; });
    return h + '<p class="dz-foot small"><a href="#/home?arrange=1" data-dz="in">Arrange this page</a>' + (n ? '<span class="muted"> · ' + n + (n === 1 ? ' card' : ' cards') + ' hidden</span>' : '') + '</p>';
  };
  // while arranging: each card cut to its top, under a line with its name and what can be done with it
  D.edit = function (C, me) {
    var L = cards(me), off = L.filter(function (k) { return !D.on(k); });
    return '<div class="callout dz-top"><p class="u-mt0">Move a card with its arrows, or drag it by the dots.' + (me ? ' “What needs me today” always stays first.' : '') + ' Kept on this device.</p><div class="controls u-mb0"><button type="button" class="btn primary" data-dz="out">Done</button><button type="button" class="btn" data-dz="reset"' + (D.arranged() ? '' : ' disabled') + '>Back to normal</button></div></div>' +
      '<ul class="dz">' + L.filter(D.on).map(function (k) {
        var n = esc(name(k)), b = function (at, t, l) { return '<button type="button" class="btn sm ghost" data-card="' + k + '" ' + at + ' aria-label="' + l + '">' + t + '</button>'; };
        return '<li data-k="' + k + '"><div class="dz-b"><span class="tc-h" aria-hidden="true" title="Drag to move">⠿</span><h2>' + n + '</h2>' + b('data-mv="-1"', '↑', 'Move ' + n + ' up') + b('data-mv="1"', '↓', 'Move ' + n + ' down') + b('data-dz="hide"', 'Hide', 'Hide ' + n) + '</div>' +
          (C[k] ? '<div class="dz-c" inert>' + C[k] + '</div>' : '<p class="small muted">Nothing in it right now. It shows when there is.</p>') + '</li>';
      }).join('') + '</ul><p class="sr-only" aria-live="polite" id="dz-say"></p>' +
      (off.length ? '<div class="card"><h2>Hidden</h2><div class="controls u-mb0">' + off.map(function (k) { return '<button type="button" class="btn" data-card="' + k + '" data-dz="show" aria-label="Show ' + esc(name(k)) + '">＋ ' + esc(name(k)) + '</button>'; }).join('') + '</div></div>' : '');
  };
  function redraw() { if (DP._route === 'home' || DP._route === 'settings') DP.render(); }
  function save(x, msg) { var was = get(); put(x); redraw(); if (msg) U.undo(msg, function () { put(was); redraw(); }); }
  D.reset = function () { save({}, 'The Dashboard is back to normal'); };
  D.wire = function (el, me) {
    var ul = U.qs('.dz', el), top = function (sel) { window.scrollTo(0, 0); var b = U.qs(sel, U.qs('#main')); if (b) { if (b.tagName === 'H1') b.setAttribute('tabindex', '-1'); b.focus({ preventScroll: true }); } };
    // (in place, not as a new page: Back leaves the Dashboard, whichever way it stands)
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-dz]'), a = b && b.dataset.dz, k = b && b.dataset.card, x = get(); if (!b || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      if (a === 'in') { U.setQuery({ arrange: '1' }); DP.render(); top('[data-dz=out]'); }
      else if (a === 'out') { U.setQuery({ arrange: '' }); DP.render(); top('h1'); }
      else if (a === 'reset') D.reset();
      else if (a === 'hide') save({ o: x.o, h: x.h.concat([k]) }, 'Hidden: ' + name(k));
      else if (a === 'show') { save({ o: x.o, h: x.h.filter(function (y) { return y !== k; }) }); var s = U.qs('.dz [data-card="' + k + '"][data-dz=hide]'); if (s) { s.focus({ preventScroll: true }); s.closest('li').scrollIntoView({ block: 'nearest' }); } }
    });
    if (ul) DP.tset.sorter(ul, function (li) {
      var x = get(), k = li.dataset.k, L = order(x), prev = li.previousElementSibling, next = li.nextElementSibling;
      L.splice(L.indexOf(k), 1); L.splice(prev ? L.indexOf(prev.dataset.k) + 1 : next ? L.indexOf(next.dataset.k) : 0, 0, k);
      x.o.forEach(function (y, i) { if (!known(y)) L.splice(Math.min(i, L.length), 0, y); });   // a card the site doesn't have today keeps its place
      put({ o: L.filter(known).join() === ALL.map(function (c) { return c[0]; }).join() ? [] : L, h: x.h });
      U.qs('[data-dz=reset]', el).disabled = !D.arranged();
      U.qs('#dz-say', el).textContent = name(k) + ' is number ' + (Array.prototype.indexOf.call(ul.children, li) + 1) + ' of ' + ul.children.length;
    });
  };
})();
