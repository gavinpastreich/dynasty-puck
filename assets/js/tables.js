/* Dynasty Puck HQ - tables the way each manager wants them. ui.table (ui.js) draws every sortable table; this file adds
   what a manager can change about one, all of it kept on this device:
     1. Columns: which show and in what order (dp_tcols). A table nobody changed never gets here past one lookup.
     2. Saved views: filters, search, order and columns under a name (dp_tviews), opened from a row of chips; as a link: tv=…
     3. The heading row stays in view on a table that scrolls sideways (one that fits its card does that in CSS alone).
   Test: tools/test/tableset_check.js. How it works: docs/BUILD_NOTES.md "Tables your way". */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, TS = DP.tset = {};
  var GRAB = '<div class="qv-grab" aria-hidden="true"></div>';
  var MIN = 7, MAXV = 12;   // a table with fewer columns than MIN has no Columns button; at most MAXV views a table
  var obj = function (x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }, list = function (x) { return Array.isArray(x) ? x.filter(function (k) { return typeof k === 'string'; }) : []; };
  var allCols = function () { return obj(U.store.get('tcols', {})); }, allViews = function () { return obj(U.store.get('tviews', {})); };
  var undo = function (msg, back) { if (U.undo) U.undo(msg, back); else U.toast(msg); };
  var no = function () { U.toast('This browser isn\'t keeping anything (a private window, or it\'s out of room)'); };

  // ------------------------------------------------------------ columns
  // A choice is { o: the keys in order (only once something was moved), h: the keys hidden, s: the keys shown that start
  // hidden (a column marked off) }. It is only ever read against the columns the site has today: a key that is gone is
  // passed over (and kept, it may come back), a new column shows where the site puts it.
  function tidy(c) { c = obj(c); var x = { o: list(c.o), h: list(c.h), s: list(c.s) }; return x.o.length || x.h.length || x.s.length ? x : null; }
  TS.order = function (all, lead, c) {
    var o = c && c.o && c.o.length ? c.o : null; if (!o) return all;
    var by = {}, out = []; all.forEach(function (x, i) { if (i >= lead) by[x.k] = x; });
    o.forEach(function (k) { if (by[k]) { out.push(by[k]); delete by[k]; } });
    for (var i = lead; i < all.length; i++) if (by[all[i].k]) {   // new since the choice was made: after its neighbor on the left
      var j = i > lead ? out.indexOf(all[i - 1]) : -1; out.splice(j + 1, 0, all[i]);
    }
    return all.slice(0, lead).concat(out);
  };
  var shows = function (x, c) { return x.off ? !!c && c.s.indexOf(x.k) >= 0 : !c || c.h.indexOf(x.k) < 0; };
  TS.cols = function (all, lead, c) { return TS.order(all, lead, c).filter(function (x, i) { return i < lead || shows(x, c); }); };

  // what ui.table asks once per table; null: nothing to choose on this one. ui.table adds: redraw(), get() and put(state) (sort, search,
  // filters), csv(all), row (the place of the views' chips)
  var onPage = {};   // the table drawn last under each name
  TS.attach = function (el, o, all, lead) {
    if (!el.id || all.length < MIN || !(o.search || o.filters || o.csv)) return null;
    var h = U.parseHash(), t = { el: el, o: o, all: all, lead: lead, page: h, base: h.route + '|' + el.id, view: null, c: null };
    t.key = t.base + (o.variant ? ':' + o.variant : '');
    t.c = tidy(allCols()[t.key]);
    return onPage[t.base] = t;
  };
  var list2 = function (x) { return Array.isArray(x) ? x.filter(function (v) { return v && v.id && v.n; }) : []; };
  // changed by hand: kept at once for the table, or, while a saved view is open, as a change to that view
  function setCols(t, c) {
    t.c = tidy(c);
    if (!t.view) { var A = allCols(); if (t.c) A[t.key] = t.c; else delete A[t.key]; if (!U.store.set('tcols', A)) no(); }
    t.redraw();
  }
  function hide(t, k, on) {
    var x = t.all.filter(function (y) { return y.k === k; })[0], c = tidy(t.c) || { o: [], h: [], s: [] }; if (!x) return;
    ['h', 's'].forEach(function (l) { c[l] = c[l].filter(function (y) { return y !== k; }); });
    if (x.off ? on : !on) c[x.off ? 's' : 'h'].push(k);
    setCols(t, c);
  }
  // the new order, with the keys this table doesn't have today (another team's columns, a column that was dropped) kept after
  // the one they followed
  function reorder(t, keys) {
    var c = tidy(t.c) || { o: [], h: [], s: [] }, old = c.o, out = keys.slice();
    old.forEach(function (k, i) { if (out.indexOf(k) < 0) out.splice(i ? out.indexOf(old[i - 1]) + 1 : 0, 0, k); });
    c.o = out.join() === t.all.slice(t.lead).map(function (x) { return x.k; }).join() ? [] : out;
    setCols(t, c);
  }
  var name = function (x) { return x.l && x.l !== '#' ? x.l : x.l === '#' ? 'Rank (#)' : x.name || 'Link'; };

  // a list whose rows go in another order: by their two arrows ([data-mv]), or dragged by the handle (.tc-h) with a finger or a
  // mouse (data-xy: two of them may stand side by side). moved(li) is called after each move; the arrow at an end is off, and the keyboard goes to the other one
  TS.sorter = function (ul, moved) {
    var ends = function () { var L = order(); L.forEach(function (l, i) { var b = U.qsa('[data-mv]', l); if (b[0]) { b[0].disabled = !i; b[1].disabled = i === L.length - 1; } }); }, order = function () { return Array.prototype.slice.call(ul.children); };
    ends();
    ul.addEventListener('click', function (e) {
      var m = e.target.closest('[data-mv]'); if (!m) return;
      var li = m.closest('li'), up = m.dataset.mv < 0, to = up ? li.previousElementSibling : li.nextElementSibling; if (!to) return;
      ul.insertBefore(li, up ? to : to.nextElementSibling); ends(); moved(li);
      (m.disabled ? U.qs('[data-mv="' + (up ? 1 : -1) + '"]', li) : m).focus();
    });
    ul.addEventListener('pointerdown', function (e) {
      var h = e.target.closest('.tc-h'), li = h && h.closest('li'), was = order(); if (!li || e.button) return;
      e.preventDefault(); li.classList.add('drag');   // (listened to on the document: a pointer held by the handle is let go when its row moves)
      var mv = function (ev) {
        var L = order(), at = L.indexOf(li), to = L.findIndex(function (l) { var r = l.getBoundingClientRect(); return ev.clientY >= r.top && ev.clientY < r.bottom && (!ul.dataset.xy || ev.clientX >= r.left && ev.clientX < r.right); }), box = ul.closest('.modal'), q = box ? box.getBoundingClientRect() : { top: ui.headH(), bottom: window.innerHeight - 40 }, by = ev.clientY > q.bottom - 40 ? 8 : ev.clientY < q.top + 60 ? -8 : 0;
        if (to >= 0 && to !== at) ul.insertBefore(li, to > at ? L[to].nextElementSibling : L[to]);
        if (by) { if (box) box.scrollTop += by; else window.scrollBy(0, by); }
      };
      var end = function () { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end); li.classList.remove('drag'); ends(); if (order().some(function (l, i) { return l !== was[i]; })) moved(li); };
      document.addEventListener('pointermove', mv); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
    });
    return ends;
  };
  function colsPanel(t) {
    var rows = function () {
      return TS.order(t.all, t.lead, t.c).map(function (x, i) {
        if (i < t.lead) return '';
        var n = esc(name(x)), on = shows(x, t.c), id = 'tc-' + i;
        return '<li data-k="' + esc(x.k) + '"><span class="tc-h" aria-hidden="true" title="Drag to move">⠿</span><label for="' + id + '"' + (x.title ? ' title="' + esc(x.title) + '"' : '') + '><input type="checkbox" id="' + id + '"' + (on ? ' checked' : '') + '> ' + n + '</label>' +
          '<button type="button" class="btn sm ghost" data-mv="-1" aria-label="Move ' + n + ' up">↑</button><button type="button" class="btn sm ghost" data-mv="1" aria-label="Move ' + n + ' down">↓</button></li>';
      }).join('');
    };
    var lead = t.all.slice(0, t.lead).map(name).join(', ');
    var b = DP.sidePanel(GRAB + '<div class="tc-w"><h2>Columns</h2><p class="small muted">Untick a column to hide it. Drag one, or use its arrows, to move it. ' + esc(lead) + ' always comes first. ' + (t.view ? 'These belong to the view you have open.' : 'Kept for this table, on this device.') + (t.o.csv ? ' The CSV download is at the end of this list.' : '') + '</p>' +
      '<ul class="tc-l">' + rows() + '</ul><p class="sr-only" aria-live="polite" id="tc-say"></p><div class="controls tc-b"><button type="button" class="btn" data-tc="reset">Back to normal</button>' + (t.o.csv ? '<button type="button" class="btn" data-tc="now">' + ui.icon('download') + 'CSV</button><button type="button" class="btn" data-tc="csv">' + ui.icon('download') + 'CSV with all columns</button>' : '') +
      (t.o.filters ? '<button type="button" class="btn" data-tc="save">' + ui.icon('star') + 'Save this view</button>' : '') + '</div>' + (t.o.filters ? '<p class="small muted">A view keeps the columns together with the filters and the order, under a name.</p>' : '') + '</div>');
    var ul = U.qs('.tc-l', b), say = U.qs('#tc-say', b), keys = function () { return U.qsa('li', ul).map(function (l) { return l.dataset.k; }); };
    var ends = function () { U.qs('[data-tc=reset]', b).disabled = !t.c; var a = U.qs('[data-tc=csv]', b); if (a) a.hidden = !t.c; };
    var moved = function (li) { reorder(t, keys()); ends(); say.textContent = li.children[1].textContent.trim() + ' is number ' + (keys().indexOf(li.dataset.k) + 1) + ' of ' + ul.children.length; };
    ends(); var again = TS.sorter(ul, moved), fill = function () { ul.innerHTML = rows(); ends(); again(); };
    ul.addEventListener('change', function (e) { hide(t, e.target.closest('li').dataset.k, e.target.checked); ends(); });
    U.qs('.tc-w', b).addEventListener('click', function (e) {
      var a = e.target.closest('[data-tc]');
      if (a && a.dataset.tc === 'reset') { var was = t.c; setCols(t, null); undo('Back to the normal columns', function () { setCols(t, was); if (ul.isConnected) fill(); }); fill(); say.textContent = 'Back to the normal columns'; U.qs('input', ul).focus(); }
      else if (a && t.o.csv && a.dataset.tc !== 'save') t.csv(a.dataset.tc === 'csv');
      else if (a) TS.save(t);
    });
  }
  TS.panel = colsPanel;

  // ------------------------------------------------------------ saved views
  // { id, n: name, q: the page's own address options (view=proj), v: the table's variant, s: sorted by, d: highest first, t: search,
  //   f: { a filter's name: its value }, c: the columns or null }
  // t.view: the open view's id ('link' for one that came in the address), t.vw: that view as it was saved
  var views = function (t) { return list2(allViews()[t.base]); };
  function put(t, V) { var A = allViews(); if (V.length) A[t.base] = V; else delete A[t.base]; if (!U.store.set('tviews', A)) { no(); return false; } return true; }
  // (view: which tab of the page is open. A table is on one of them, so it says nothing about the table)
  var plainQ = function (q) { q = Object.assign({}, q); delete q.tv; delete q.at; if (q.view && U.page && U.qs('.tviews', U.page)) delete q.view; return q; };
  var pageQ = function (t) { return plainQ(t.page.q); };
  var at = function (t, q) { return U.hash(t.page.route, t.page.arg, q); };
  var snap = function (t) { return Object.assign({ q: pageQ(t), v: t.o.variant || '', c: tidy(t.c) }, t.get()); };
  var sigOf = function (t, v) { return JSON.stringify([at(t, plainQ(v.q)), v.s, !!v.d, v.t || '', Object.keys(v.f || {}).sort().map(function (k) { return [k, v.f[k]]; }), tidy(v.c)]); };
  var changed = function (t) { return !!t.view && sigOf(t, t.vw) !== sigOf(t, snap(t)); };

  // the state a new table starts in: the view just picked on another part of the page, or the one in the address (tv=…)
  TS.start = function (t, old) {
    // (kept for the table it is for: another one on the page may be drawn first)
    var v = null, n = TS.next, its = n && n.base === t.base; if (its || n && n.at !== location.hash) TS.next = null;
    if (old) {   // Back, or drawn again: as it was left
      if (!old.view) return null;
      v = old.view === 'link' ? old.vw : views(t).filter(function (x) { return x.id === old.view; })[0]; if (v) { t.view = v.id; t.vw = v; t.c = tidy(old.vc); }
      return null;
    }
    if (its) v = n.v; else if (t.page.q.tv && (v = TS.read(t.page.q.tv, t.el.id))) {   // one that is among the saved views opens as that one; one a star opens has the star's name
      v = views(t).filter(function (x) { return sigOf(t, x) === sigOf(t, v); })[0] || v; if (!v.n && DP.starName) v.n = DP.starName();
    }
    if (v) { t.view = v.id; t.vw = v; t.c = tidy(v.c); lost(t, v); }
    return v;
  };
  // "Normal" is the page without options, but for the ones this table can't be there without (o.keepQ: the goalies' table on Hot & cold)
  var normQ = function (t) { var r = {}; (t.o.keepQ || []).forEach(function (k) { if (t.page.q[k] !== undefined) r[k] = t.page.q[k]; }); return r; };
  function open(t, v) {
    if (at(t, v ? plainQ(v.q) : normQ(t)) !== at(t, pageQ(t)) || (t.page.q.tv && (!v || v.id !== 'link'))) { var to = at(t, v ? v.q : normQ(t)); TS.next = v ? { base: t.base, v: v, at: to } : null; location.hash = to; return; }
    t.view = v ? v.id : null; t.vw = v; t.c = tidy(v ? v.c : allCols()[t.key]); t.put(v); if (v) lost(t, v);
  }
  // what a view asks for and this table doesn't have (a filter of last season's, a column that was dropped) is said: it looked complete
  function lost(t, v) {
    var F = t.o.filters || [], L = Object.keys(v.f || {}).filter(function (k) { var f = F.filter(function (x) { return x.l === k; })[0]; return !f || !f.opts.some(function (o) { return o[0] === v.f[k]; }); }).map(function (k) { return 'the filter “' + k + '”'; });
    if (v.s && !t.all.some(function (x) { return x.k === v.s; })) L.push('its order');
    if (L.length) setTimeout(function () { U.toast('Left out of this view: ' + L.join(', ') + '. This table doesn\'t have ' + (L.length > 1 ? 'them' : 'it'), 6000); }, 0);
  }
  // a name to start from: what the filters say, and the order
  var SLOT = { F: 'Forwards', D: 'Defensemen', G: 'Goalies' };
  TS.idea = function (t) { return t.view && t.vw.n && !changed(t) ? t.vw.n : idea(t); };
  function idea(t) {
    var s = t.get(), a = (t.o.filters || []).map(function (f) { var v = s.f[f.l], op = v === undefined ? null : f.opts.filter(function (x) { return x[0] === v; })[0]; return op ? SLOT[op[1]] || op[1] : ''; }).filter(Boolean), c = t.all.filter(function (x) { return x.k === s.s; })[0];
    return (a.join(', ') || (s.t ? '“' + s.t + '”' : '') || 'My view') + (c && c.l && (s.s !== t.o.sort || !a.length) ? ' by ' + c.l : '');
  }
  TS.save = function (t, name) {
    var V = views(t); if (V.length >= MAXV) { U.toast('That\'s ' + MAXV + ' views on this table: delete one first'); return; }
    ui.ask('Save this view? It keeps the filters, the order and the columns, on this device.', 'Save', { input: name || (t.view === 'link' && t.vw.n) || idea(t), label: 'Name' }).then(function (n) {
      n = String(n || '').trim().slice(0, 40); if (!n) return;
      var k = n, i = 2; while (V.some(function (x) { return x.n === k; })) k = n + ' ' + i++;
      var v = Object.assign(snap(t), { id: Date.now().toString(36), n: k });
      if (!put(t, V.concat(v))) return;
      if (ui.closeModal) ui.closeModal();
      t.view = v.id; t.vw = v; t.V = null; TS.sync(t); U.toast('Saved: ' + k);
    });
  };
  function change(t, fn) { var V = views(t), i = V.findIndex(function (x) { return x.id === t.view; }); if (i < 0) return null; V[i] = fn(V[i]); if (!put(t, V)) return null; t.vw = V[i]; t.V = null; TS.sync(t); return V[i]; }
  function keep(t) { var v = change(t, function (x) { return Object.assign(snap(t), { id: x.id, n: x.n }); }); if (v) U.toast('Kept in ' + v.n); }
  function edit(t) {
    var v = t.vw, ch = changed(t); if (!v) return;
    var b = DP.sidePanel(GRAB + '<h2>Saved view</h2><form class="controls"><label>Name <input type="text" maxlength="40" autocomplete="off"></label><button class="btn">Rename</button></form><div class="tc-e">' +
      (ch ? '<button type="button" class="btn" data-ve="keep">Keep what the table shows now</button><button type="button" class="btn" data-ve="new">Save that as a new view</button>' : '') +
      '<button type="button" class="btn" data-ve="link">' + ui.icon('link') + 'Copy a link to this view</button><button type="button" class="btn" data-ve="del">Delete this view</button></div><p class="small muted">Views are kept on this device. The link opens the same filters, order and columns for anyone.</p>');
    var inp = U.qs('input', b); inp.value = v.n;
    U.qs('form', b).addEventListener('submit', function (e) { e.preventDefault(); var n = inp.value.trim(); if (!n) return; if (change(t, function (x) { return Object.assign({}, x, { n: n }); })) { ui.closeModal(); U.toast('Renamed'); } });
    U.qs('.tc-e', b).addEventListener('click', function (e) {
      var a = e.target.closest('[data-ve]'); a = a && a.dataset.ve; if (!a) return;
      if (a === 'link') { send(t, v, 'Link copied'); return; }
      if (a === 'new') { TS.save(t, v.n); return; }
      ui.closeModal();
      if (a === 'keep') keep(t);
      else if (a === 'del') {
        var V = views(t), i = V.findIndex(function (x) { return x.id === v.id; }); if (i < 0) return;
        V.splice(i, 1); if (!put(t, V)) return; t.V = null; open(t, null);
        undo('Deleted: ' + v.n, function () { var W = views(t); W.splice(i, 0, v); if (put(t, W)) { var T = onPage[t.base]; T.V = null; TS.sync(T); } });   // (deleting it can have opened the page again)
      }
    });
  }
  // both stores as they may come in from outside (a setup taken along to another phone, pages-settings.js): what isn't one is left out
  var str = function (x, n) { return typeof x === 'string' && x.length <= n; }, keyOk = function (k) { return /^[\w-]{1,40}\|[\w:-]{1,60}$/.test(k) && k.indexOf('__') < 0; }, short = function (L) { return list(L).filter(function (k) { return k.length <= 40; }).slice(0, 80); };
  var colsOk = function (c) { c = tidy(c); return c && { o: short(c.o), h: short(c.h), s: short(c.s) }; }, words = function (o) { var r = {}; Object.keys(obj(o)).slice(0, 20).forEach(function (k) { if (k !== '__proto__' && str(k, 40) && str(o[k], 80)) r[k] = o[k]; }); return r; };
  TS.cleanCols = function (A) { var r = {}; Object.keys(obj(A)).slice(0, 200).forEach(function (k) { var c = keyOk(k) && colsOk(A[k]); if (c) r[k] = c; }); return r; };
  TS.cleanViews = function (A) {
    var r = {}; Object.keys(obj(A)).slice(0, 100).forEach(function (k) {
      var V = keyOk(k) ? list2(A[k]).filter(function (v) { return /^[a-z0-9]{1,16}$/.test(v.id) && v.id !== 'link' && str(v.n, 60); }).slice(0, MAXV) : [];
      if (V.length) r[k] = V.map(function (v) { return { q: words(v.q), v: str(v.v, 40) ? v.v : '', c: colsOk(v.c), s: str(v.s, 40) ? v.s : '', d: v.d ? 1 : 0, t: str(v.t, 80) ? v.t : '', f: words(v.f), id: v.id, n: v.n }; });
    });
    return r;
  };
  // the row of chips over the table, and "Save view" once a filter is on: called after every draw, and nearly always done at once
  TS.sync = function (t) {
    if (DP.starMark) DP.starMark();
    if (!t.o.filters) return;
    var V = t.V || (t.V = views(t)), sv = U.qs('.tv-s', t.el), cl = U.qs('[data-r=link]', t.el), on = !t.view && Object.keys(t.get().f).length > 0, now = !!TS.now(t);
    if (sv && sv.hidden === on) sv.hidden = !on;
    if (cl && cl.hidden === now) cl.hidden = !now;   // (the address bar knows nothing of the filters: a friend saw 911 players instead of eight)
    if (!t.row || (!V.length && !t.view && t.row.hidden)) return;
    var ch = changed(t), L = t.view === 'link' ? V.concat(t.vw) : V, h = '';
    if (L.length) h = '<button type="button" class="chip" data-vw="" aria-pressed="' + !t.view + '">Normal</button>' + L.map(function (v) { return '<button type="button" class="chip" data-vw="' + esc(v.id) + '" aria-pressed="' + (v.id === t.view) + '">' + esc(v.n || 'From a link') + '</button>'; }).join('') +
      (t.view === 'link' ? '<button type="button" class="btn sm ghost" data-va="save">Save this view</button>' : t.view ? (ch ? '<button type="button" class="btn sm ghost" data-va="keep">Keep changes</button>' : '') + '<button type="button" class="btn sm ghost" data-va="edit">Edit</button>' : '');
    if (h === t.rowH) return; t.rowH = h;
    var m = DP.focusMark && t.row.contains(document.activeElement) ? DP.focusMark(t.row) : null;
    t.row.innerHTML = h; t.row.hidden = !h;
    if (m && DP.focusBack) DP.focusBack(m, t.row);
  };
  TS.click = function (t, e) {
    var b = e.target.closest('[data-vw], [data-va], [data-r=save], [data-r=link], [data-r=cols]'); if (!b) return;
    if (b.dataset.r === 'cols') return colsPanel(t);
    if (b.dataset.r === 'link') { send(t, snap(t), 'Link copied. It opens this table as you see it'); return; }
    if (b.dataset.r === 'save' || b.dataset.va === 'save') return TS.save(t);
    if (b.dataset.va === 'keep') return keep(t);
    if (b.dataset.va === 'edit') return edit(t);
    var id = b.dataset.vw, v = id && id !== 'link' ? views(t).filter(function (x) { return x.id === id; })[0] : id ? t.vw : null;
    open(t, v || null);
  };

  // a view as a link: tv=<table>~n.name~s.column.1~t.search~f.filter.value~o.keys~h.keys~x.keys, each part escaped, so it can be
  // read by eye and a part this site doesn't know (an older link) is passed over
  var E1 = function (x) { return encodeURIComponent(x).replace(/\./g, '%2E').replace(/~/g, '%7E'); }, D1 = function (x) { try { return decodeURIComponent(x); } catch (e) { return ''; } };
  // (a star keeps one for each table that isn't as the page opens it, with "~~" in between, and its name apart: stars.js)
  function part(t, v, name) {
    var c = tidy(v.c), a = [E1(t.el.id)]; if (name !== undefined) a.push('n.' + E1(name));
    if (v.s) a.push('s.' + E1(v.s) + '.' + (v.d ? 1 : 0)); if (v.t) a.push('t.' + E1(v.t));
    Object.keys(v.f || {}).forEach(function (k) { a.push('f.' + E1(k) + '.' + E1(v.f[k])); });
    if (c) [['o', c.o], ['h', c.h], ['x', c.s]].forEach(function (x) { if (x[1].length) a.push(x[0] + '.' + x[1].map(E1).join('.')); });
    return a.join('~');
  }
  // for somebody else, so your team goes in by name: in the address of its page, and in a filter that lists the teams. In one that
  // only has "My team" it is the team of whoever opens it, and t.mine says so
  TS.link = function (t, v) {
    var on = U.qs('[data-tview].on', U.page), me = DP.state.team, f = Object.assign({}, v.f); t.mine = false;
    if (me) (t.o.filters || []).forEach(function (x) { if ((f[x.l] === undefined ? x.def : f[x.l]) !== 'mine') return; if (x.opts.some(function (o) { return o[0] === me; })) f[x.l] = me; else t.mine = true; });
    return location.href.split('#')[0] + U.hash(t.page.route, t.page.arg || (t.page.route === 'team' ? me : null), Object.assign({}, v.q, on ? { view: on.dataset.tview } : {}, { tv: part(t, Object.assign({}, v, { f: f }), v.n || '') }));
  };
  function send(t, v, msg) { var url = TS.link(t, v); U.copy(url, t.mine ? 'Link copied. “My team” in it is the team of whoever opens it' : msg); }
  // the table as it stands, in those words; '' when it stands as this address opens it
  TS.now = function (t) {
    var v = snap(t), same = function (x, c) { return JSON.stringify([x.s, !!x.d, x.t, x.f, tidy(c)]); };
    return same(v, v.c) === same(t.def, allCols()[t.key]) ? '' : part(t, v);
  };
  TS.read = function (s, id) {
    var a = (String(s).split('~~').filter(function (x) { return D1(x.split('~')[0]) === id; })[0] || '').split('~'), v = { id: 'link', n: '', f: {}, q: {}, c: { o: [], h: [], s: [] } }; if (D1(a.shift()) !== id) return null;
    a.forEach(function (p) {
      var x = p.split('.').map(D1), k = x.shift();
      if (k === 'n') v.n = (x[0] || '').slice(0, 40); else if (k === 's') { v.s = x[0]; v.d = x[1] !== '0'; } else if (k === 't') v.t = x[0]; else if (k === 'f' && x.length > 1) v.f[x[0]] = x[1];
      else if (k === 'o' || k === 'h') v.c[k] = x; else if (k === 'x') v.c.s = x;
    });
    v.q = plainQ(U.parseHash().q); return v;
  };

  // ------------------------------------------------------------ the heading row that stays
  // A table that fits its card keeps its heading in view with CSS (.tbl-wrap.fits). One that scrolls sideways, and every table
  // on a phone, sits in a scroll box of its own, where CSS can't: a copy of the heading row is laid under the site's header
  // while the table passes it. One copy for the whole site, out of the page's flow (nothing moves), hidden from screen
  // readers (the real one is there); a tap on it is a tap on the real heading.
  var wraps = [], box = null, cur = null, tick = 0, ro = null, mo = null;
  function headOff() { if (!cur) return; cur = null; box.hidden = true; if (ro) ro.disconnect(); if (mo) mo.disconnect(); }
  TS.headOff = function () { headOff(); wraps = []; };
  function copy() {
    if (!cur) return; var w = cur, tb = w.querySelector('table'), th = tb && tb.tHead; if (!th || !th.rows.length) return headOff();
    // the columns' widths come from the row with the most cells of one column each: the heading's own, or one under it when a
    // heading spans several. Only cells that are shown count (a phone hides some: their column moved every heading after it)
    var arr = function (x) { return Array.prototype.slice.call(x); }, seen = function (c) { return c.getClientRects().length > 0; }, cols = [];
    arr(th.rows).concat(tb.tBodies[0] ? arr(tb.tBodies[0].rows).slice(0, 6) : []).forEach(function (x) { var L = arr(x.cells).filter(seen); if (L.length > cols.length && L.every(function (c) { return c.colSpan === 1; })) cols = L; });
    var ws = cols.map(function (c) { return c.getBoundingClientRect().width; }), r = w.getBoundingClientRect(), tw = tb.getBoundingClientRect().width, hs = Array.prototype.map.call(th.rows, function (x) { return x.getBoundingClientRect().height; });
    var c = th.cloneNode(true); U.qsa('[id], [tabindex]', c).forEach(function (x) { x.removeAttribute('id'); x.removeAttribute('tabindex'); }); U.qsa('a, button', c).forEach(function (x) { x.tabIndex = -1; });
    hs.forEach(function (h, i) { c.rows[i].style.height = h + 'px'; arr(th.rows[i].cells).forEach(function (x, j) { if (!seen(x)) c.rows[i].cells[j].style.display = 'none'; }); });
    box.innerHTML = '<table class="' + esc(tb.className) + '" style="table-layout:fixed;width:' + tw + 'px"><colgroup>' + ws.map(function (x) { return '<col style="width:' + x + 'px">'; }).join('') + '</colgroup></table>';
    box.firstChild.appendChild(c); box.style.left = r.left + 'px'; box.style.width = r.width + 'px'; box._h = hs.reduce(function (a, b) { return a + b; }, 0);
    box.scrollLeft = w.scrollLeft;
  }
  function look() {
    tick = 0; if (!wraps.length && !cur) return;
    var H = DP.ui.headH(), hit = null, R = null;
    for (var i = 0; i < wraps.length && !hit; i++) {
      var w = wraps[i], r = w.isConnected && w.getBoundingClientRect();
      if (r && r.height && r.top < H - 1 && r.bottom > H + 60 && !w.closest('details:not([open])')) { hit = w; R = r; }   // (a closed card's table still has a place in some browsers)
    }
    if (!hit) return headOff();
    if (hit !== cur) {
      headOff(); cur = hit;
      if (!box) {
        box = document.createElement('div'); box.className = 'tbl-wrap fhead'; box.setAttribute('aria-hidden', 'true'); document.body.appendChild(box);
        box.addEventListener('click', function (e) { var a = e.target.closest('th, td'), tr = a && a.parentNode; if (!cur || !a) return; var r0 = U.qsa('thead tr', cur)[tr.rowIndex], c0 = r0 && r0.cells[a.cellIndex], lk = e.target.closest('a, button'); if (lk) { e.preventDefault(); c0 = U.qs('a, button', c0) || c0; } if (c0) c0.click(); });
      }
      box.hidden = false; copy(); if (!cur) return;
      var tb = cur.querySelector('table');
      if (window.ResizeObserver) { ro = ro || new ResizeObserver(function () { copy(); }); ro.observe(tb); }
      mo = mo || new MutationObserver(function () { copy(); }); mo.observe(tb, { childList: true, subtree: true });
    }
    box.style.top = Math.min(H, R.bottom - box._h) + 'px';
  }
  var soon = function () { if (!tick && (wraps.length || cur)) tick = requestAnimationFrame(look); };
  document.addEventListener('scroll', function (e) {
    if (cur && e.target === cur) box.scrollLeft = cur.scrollLeft; else if (e.target === document) soon();
  }, { capture: true, passive: true });
  window.addEventListener('resize', headOff);
  document.addEventListener('toggle', function (e) { if (e.target.nodeName === 'DETAILS' && e.target.closest('#main')) TS.heads(); }, true);
  // which tables need it, once the page has settled (app.js, after it has measured which tables fit)
  TS.heads = function () {
    var css = U.vw() > 860, b = document.body.classList;
    wraps = b.contains('aurapp') || b.contains('fxapp') ? [] : U.qsa('#main .tbl-wrap').filter(function (w) { return !(css && w.classList.contains('fits')) && !w.style.maxHeight && w.offsetHeight > 240 && w.querySelector('thead th'); });
    soon();
  };
})();
