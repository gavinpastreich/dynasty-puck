/* Dynasty Puck HQ - the menu the way each person wants it, on this device: hide a page or a whole section, put the sections in
   another order, add pages at the top (those are the stars, stars.js). Nothing hidden is lost: it stands under "Hidden" at the
   bottom of the menu, one tap from being opened and one from coming back. Kept as dp_menu { hide: [keys], order: [sections] };
   a key is a page (the first address of one with several buttons), "h:players" a section, "x:went" a line that is no page.
   app.js draws the menu (navHtml), this file says what is in it and draws it while it is being changed.
   How it works: docs/BUILD_NOTES.md "The menu your way". Test: tools/test/menu_check.js */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, KEY = 'menu', editing = false, at = null;
  DP.MENU_MORE = { 'x:show': ['pointer', 'Show me around', '#/tour?show=1'], 'x:film': ['play', 'Watch the video', '#/tour?film=1'], 'x:guide': ['download', 'League guide (PDF)', 'assets/Dynasty-Puck-HQ-Guide.pdf'], 'x:went': ['tour', 'Where did it go?', '#/tour?at=went-list'] };
  var joined = function (r) { return (DP.JOINED || []).filter(function (J) { return J.r.indexOf(r) >= 0; })[0]; };
  // a page of several buttons is one line in the menu, so one key: its first address
  DP.menuKey = function (r) { var J = joined(r); return J ? J.r[0] : r; };
  var hub = function (k) { return DP.HUBS.filter(function (h) { return h[0] === k; })[0]; }, uniq = function (x, i, a) { return x && a.indexOf(x) === i; };
  // as it may be kept, or come in from outside (a setup taken along): only what the menu knows. Settings and Make it yours always stay: the way back is there
  var stays = function (k) { return k === 'yours' || k === DP.menuKey('settings'); };
  DP.menuClean = function (v) {
    var o = {}, str = function (x) { return typeof x === 'string' && x.length < 60; }; if (!v || typeof v !== 'object') return o;
    var hide = (Array.isArray(v.hide) ? v.hide : []).slice(0, 200).filter(str).map(function (x) {
      if (Object.prototype.hasOwnProperty.call(DP.MENU_MORE, x)) return x;
      if (/^h:/.test(x)) return hub(x.slice(2)) ? x : null;
      x = DP.routeNow(x); return DP.pageInfo(x) && !stays(DP.menuKey(x)) ? DP.menuKey(x) : null;
    }).filter(uniq);
    var order = (Array.isArray(v.order) ? v.order : []).filter(str).filter(hub).filter(uniq);
    if (hide.length) o.hide = hide; if (order.length && order.join() !== DP.HUBS.map(function (h) { return h[0]; }).filter(function (k) { return order.indexOf(k) >= 0; }).join()) o.order = order;
    return o;
  };
  // { hide: { key: 1 }, hubs: the sections in their order }
  DP.menuNow = function () {
    var v = DP.menuClean(U.store.get(KEY, null)), hide = {}, O = v.order || [];
    (v.hide || []).forEach(function (k) { hide[k] = 1; });
    return { hide: hide, hubs: O.length ? O.map(hub).concat(DP.HUBS.filter(function (h) { return O.indexOf(h[0]) < 0; })) : DP.HUBS, own: !!(v.hide || v.order) };
  };
  DP.menuHidden = function () { return (DP.menuClean(U.store.get(KEY, null)).hide || []).map(nameOf); };   // their names (Settings)
  function nameOf(k) { return DP.MENU_MORE[k] ? DP.MENU_MORE[k][1] : /^h:/.test(k) ? hub(k.slice(2))[2] : DP.pageName(k); }
  function put(o) {
    o = DP.menuClean(o); if ((Object.keys(o).length ? U.store.set(KEY, o) : (U.store.del(KEY), true)) === false) { U.toast('This browser isn\'t keeping anything (a private window, or it\'s out of room)'); return false; }
    DP.menuDraw(); return true;
  }
  var raw = function () { var v = DP.menuClean(U.store.get(KEY, null)); return { hide: v.hide || [], order: v.order || [] }; };
  DP.menuHide = function (k, off) { var v = raw(); v.hide = v.hide.filter(function (x) { return x !== k; }).concat(off ? [k] : []); return put(v); };

  // ------------------------------------------------------------ while it is being changed
  // (a page change ends it: the menu is for going somewhere again)
  DP.menuEditing = function (cur) { if (editing && cur !== undefined && cur !== at) editing = false; return editing; };
  var btn = function (a, k, ic, label, more) { return '<button type="button" class="mn-b" data-mn="' + a + '" data-k="' + esc(k) + '" aria-label="' + esc(label) + '" title="' + esc(label) + '"' + (more || '') + '>' + ic + '</button>'; };
  var arrows = function (what, k, n, i, len) { return len < 2 ? '' : btn(what + 'up', k, '↑', 'Move ' + n + ' up', i ? '' : ' disabled') + btn(what + 'dn', k, '↓', 'Move ' + n + ' down', i < len - 1 ? '' : ' disabled'); };
  var eye = function (k, n, hid) { return '<button type="button" class="mn-b mn-eye" data-mn="eye" data-k="' + esc(k) + '" aria-pressed="' + !hid + '" aria-label="' + esc(n) + ' in the menu" title="' + (hid ? 'Hidden: put it back' : 'Hide it') + '">' + ui.icon(hid ? 'eyeoff' : 'eye') + '</button>'; };
  var row = function (ic, n, hid, buttons, cls) { return '<div class="mn-r' + (hid ? ' off' : '') + (cls || '') + '"><span class="i" aria-hidden="true">' + (ic || '•') + '</span><span class="mn-n">' + esc(n) + '</span>' + buttons + '</div>'; };
  DP.menuEditHtml = function () {
    var M = DP.menuNow(), S = DP.stars(), last = null;
    return '<div class="mn-ed" role="group" aria-labelledby="mn-h"><div class="mn-top"><b id="mn-h" tabindex="-1">Change the menu</b><button type="button" class="btn sm primary" data-mn="done">Done</button></div>' +
      '<p class="small muted">The eye hides a page or a whole section. It goes to “Hidden” at the bottom of the menu, never away. Only on this device.</p>' +
      '<div class="grp">At the top</div>' + S.map(function (x, i) { return row(ui.icon(x.r), x.n, false, arrows('s', x.h, x.n, i, S.length) + btn('unstar', x.h, '✕', 'Take ' + x.n + ' off the top')); }).join('') +
      '<select id="mn-add" aria-label="Add a page at the top"><option value="">Add a page…</option>' + DP.NAV_PICK.map(function (g) { return '<optgroup label="' + esc(g[0]) + '">' + g[1].filter(function (p) { return DP.favs().indexOf(p[0]) < 0; }).map(function (p) { return '<option value="' + esc(p[0]) + '">' + esc(p[2]) + '</option>'; }).join('') + '</optgroup>'; }).join('') + '</select>' +
      '<div class="grp">Sections</div>' + M.hubs.map(function (h, i) {
        var hid = !!M.hide['h:' + h[0]], pages = DP.NAV[DP.HUBS.indexOf(h)][1];
        return row(ui.icon(h[0]), h[2], hid, arrows('h', h[0], h[2], i, M.hubs.length) + eye('h:' + h[0], h[2], hid), ' mn-hub') +
          (hid ? '' : '<div class="hubp">' + pages.filter(function (p) { return DP.inSeason(p[0]); }).map(function (p) {
            var k = DP.menuKey(p[0]); if (k === last || stays(k)) return ''; last = k;   // (once, however many buttons it has)
            return row(ui.icon(k), DP.pageName(k), M.hide[k], eye(k, DP.pageName(k), M.hide[k]));
          }).join('') + '</div>');
      }).join('') +
      '<div class="grp">Below them</div>' + Object.keys(DP.MENU_MORE).map(function (k) { var x = DP.MENU_MORE[k]; return row(ui.icon(x[0]), x[1], M.hide[k], eye(k, x[1], M.hide[k])); }).join('') + ['yours', 'settings'].map(function (k) { return row(ui.icon(k), DP.pageName(k), false, '<span class="small muted">always there</span>'); }).join('') +
      '<div class="mn-end"><button type="button" class="btn sm primary" data-mn="done">Done</button>' + (M.own ? '<button type="button" class="btn sm ghost" data-mn="reset">Back to normal</button>' : '') + '</div></div>';
  };
  // the menu in its place, or out from the side on a phone
  DP.menuEdit = function (on) {
    var n = U.qs('#nav'), b = U.qs('#menubtn'), phone = b && b.getClientRects().length; if (on === editing) return;
    editing = on; at = DP._navCur; if (on && phone) DP.menuOpen(true, b);
    DP.menuDraw(); n.scrollTop = 0;
    var f = on ? U.qs('#mn-h') : U.qs('#nav [data-act="menu-edit"]'); if (f && (on || !phone || n.classList.contains('open'))) f.focus({ preventScroll: true });
  };
  var again = function (a, k) { var L = U.qsa('#nav [data-mn]').filter(function (x) { return x.dataset.k === k; }), f = L.filter(function (x) { return x.dataset.mn === a && !x.disabled; })[0] || L.filter(function (x) { return !x.disabled; })[0]; if (f) f.focus({ preventScroll: true }); };
  var step = function (L, k, d) { var i = L.indexOf(k), j = i + d; if (i < 0 || j < 0 || j >= L.length) return L; L = L.slice(); L[i] = L[j]; L[j] = k; return L; };
  function act(b) {
    var a = b.dataset.mn, k = b.dataset.k, v = raw();
    if (a === 'done') { DP.menuEdit(false); if (/^(settings|yours)$/.test(DP._navCur)) DP.render(); return; }
    if (a === 'reset') { put({}); again('eye', 'h:' + DP.HUBS[0][0]); U.undo('The menu is back to normal', function () { put(v); }); return; }
    if (a === 'back') { if (DP.menuHide(k, false)) { U.toast(nameOf(k) + ' is back in the menu'); var h = U.qs('#nav [data-hub="hidden"]') || U.qs('#nav [data-act="menu-edit"]'); if (h) h.focus({ preventScroll: true }); } return; }
    if (a === 'eye') DP.menuHide(k, b.getAttribute('aria-pressed') === 'true');
    else if (a === 'hup' || a === 'hdn') { v.order = step(DP.menuNow().hubs.map(function (h) { return h[0]; }), k, a === 'hup' ? -1 : 1); put(v); }
    else if (a === 'sup' || a === 'sdn') { var S = DP.stars(), o = step(S.map(function (x) { return x.h; }), k, a === 'sup' ? -1 : 1); DP.setFavs(S.sort(function (x, y) { return o.indexOf(x.h) - o.indexOf(y.h); }).map(function (x) { return x.raw; })); }
    else if (a === 'unstar') { DP.flipFav(k); var s = U.qs('#mn-add'); if (s) s.focus({ preventScroll: true }); return; }
    again(a, k);
  }
  DP.menuWire = function (n) {   // (n: the menu. Redrawn under the tap: without the stop a phone's menu took it for a tap beside it and closed)
    n.addEventListener('click', function (e) { var b = e.target.closest('[data-mn], [data-act="menu-edit"]'); if (!b) return; e.stopPropagation(); if (b.dataset.mn) act(b); else DP.menuEdit(true); });
    n.addEventListener('change', function (e) { if (e.target.id !== 'mn-add' || !e.target.value) return; DP.flipFav(e.target.value); var s = U.qs('#mn-add'); if (s) s.focus({ preventScroll: true }); });
    document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-act="menu-edit"]')) setTimeout(function () { DP.menuEdit(true); }); });   // from Settings or the search
  };
})();
