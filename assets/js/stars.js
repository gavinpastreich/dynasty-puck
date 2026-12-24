/* Dynasty Puck HQ - stars: what a person keeps at the top of the menu (dp_favs) and in a phone's bottom bar (dp_tabs).
   An entry is a page ("feed") or a page as it stood when it was starred: { h: its address, n: a name }. The address says all
   of it (feed?view=moves), a table's filters, order and columns included: tv=…, the way a link to a saved view does
   (tables.js). So there is no second record of what a page shows: DP.viewNow() reads it, the address opens it again.
   A week isn't kept (DROP): a star opens on the week that is on. How it works: docs/BUILD_NOTES.md "Stars that keep the
   view". Test: tools/test/stars_check.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, MAX = 40, LEN = 40;
  var page = function (r) { return DP.pageInfo(r); }, isV = function (x) { return typeof x === 'object'; };
  // not part of a star: what only leads to a spot (at), a week or a day (it would be last week's next week), one evening's what-ifs
  var DROP = { home: ['arrange'], team: ['arrange'], mypage: ['edit', 'l'], settings: ['c'], race: ['f'], matchup: ['w', 'x', 'inj', 'set'] };
  ['calendar', 'pickup', 'live', 'weekly', 'power', 'cats', 'schedule'].forEach(function (r) { DROP[r] = ['w']; });
  var FRONT = { records: 'teams' };   // the tab a page opens on, where that isn't its first one
  var drops = function (r, k) { return k === 'at' || (DROP[r] || []).indexOf(k) >= 0; };
  // one address for one view: always in the same order, without the "#/"
  function addr(r, arg, q) { var o = {}; Object.keys(q).sort().forEach(function (k) { if (!drops(r, k)) o[k] = q[k]; }); return U.hash(r, arg, o).slice(2); }
  function base(h) { var a = U.parseHash('#/' + h); delete a.q.tv; return addr(a.route, a.arg, a.q); }
  var named = function (n) { return typeof n === 'string' ? n.replace(/[\u0000-\u001f\u2028\u2029]+/g, ' ').trim().slice(0, LEN) : ''; };

  // an entry as it may be kept, or come in from outside (a setup taken along): made safe, or null when it isn't one
  function clean(x) {
    if (typeof x === 'string') { x = x.length < 60 ? DP.routeNow(x) : ''; return page(x) ? x : null; }
    if (!x || typeof x !== 'object' || typeof x.h !== 'string' || x.h.length > 1500) return null;
    var a = U.parseHash(DP.linkNow(x.h)), pg = page(a.route), h = pg && addr(a.route, a.arg, a.q); if (!pg) return null;
    return h === a.route ? h : { h: h, n: named(x.n) || pg[2] };
  }
  var key = function (x) { return isV(x) ? x.h : x; };
  function tidy(a) { var o = [], had = {}; (Array.isArray(a) ? a : []).slice(0, 200).forEach(function (x) { x = clean(x); if (x && !had[' ' + key(x)]) { had[' ' + key(x)] = 1; o.push(x); } }); return o.slice(0, MAX); }
  DP.starClean = clean;
  // { h: address, r: its page, n: name, view: more than the page itself, raw: as it is kept }
  DP.starItem = function (x) { var v = isV(x), r = v ? U.parseHash('#/' + x.h).route : x; return { h: key(x), r: r, n: v ? x.n : page(x)[2], view: v, raw: x }; };
  // (a page by its name; two buttons of one page each by its own: "Free Agents: for next week", "Free Agents: for good")
  DP.stars = function () {
    var L = tidy(U.store.get('favs', [])).map(DP.starItem), of = function (r) { return (DP.JOINED || []).filter(function (J) { return J.r.indexOf(r) >= 0; })[0]; };
    L.forEach(function (x) { var J = !x.view && of(x.r); if (J && L.some(function (y) { return !y.view && y.r !== x.r && of(y.r) === J; })) x.n = DP.pageLong(x.r); });
    return L;
  };
  DP.favs = function () { return DP.stars().filter(function (x) { return !x.view; }).map(function (x) { return x.r; }); };   // the pages starred as they open
  // the bar's four places. A page that went into another one keeps its place under that page's name; a place that isn't
  // anything (any more) goes to one of the usual four
  DP.tabList = function () {
    var a = U.store.get('tabs', null); if (!Array.isArray(a) || a.length !== 4) return DP.TAB_DEFAULT.slice();
    a = tidy(a); DP.TAB_DEFAULT.forEach(function (r) { if (a.length < 4 && a.indexOf(r) < 0) a.push(r); });
    return a;
  };
  DP.tabRoutes = function () { return DP.tabList().map(function (x) { return DP.starItem(x).r; }); };
  var raws = function () { return DP.stars().map(function (x) { return x.raw; }); }, find = function (h) { return DP.stars().filter(function (x) { return x.h === h; })[0]; };
  function show(L) { if (DP.setFavs(L) === false) { U.toast('This browser isn\'t keeping anything (a private window, or it\'s out of room)'); return false; } if (DP._navCur === 'settings') DP.render(); return true; }

  // on or off, with a way back: a page by its name, a starred view by its address
  DP.flipFav = function (h) {
    var was = raws(), L = was.slice(), i = was.findIndex(function (x) { return key(x) === h; });
    if (i < 0) { if (page(h)) add(h, 'Pinned to Favorites at the top of the menu'); return; }
    L.splice(i, 1); if (show(L)) U.undo('Removed from favorites' + (isV(was[i]) ? ': ' + was[i].n : ''), function () { show(was); });
  };
  function add(x, msg) { var L = raws(); if (L.length >= MAX) { U.toast('That\'s ' + MAX + ' favorites: remove one first'); return; } if (show(L.concat([x]))) U.toast(msg, 4000); }
  // the same star in the menu, in the bar and as the page the site opens on
  function change(h, fn) {
    var T = DP.tabList(), f = function (x) { return isV(x) && x.h === h ? fn(x) : x; };
    if (T.some(function (x) { return key(x) === h; })) DP.setTabs(T.map(f));
    if (key(DP.startStar()) === h) U.store.set('startPage', f(DP.startStar()));
    return show(raws().map(f));
  }
  var rename = function (h, n) { n = named(n); return !!n && change(h, function (x) { return { h: x.h, n: n }; }); };
  DP.starRename = function (h) {
    var x = find(h); if (!x) return;
    ui.ask('Another name for this star? It opens ' + page(x.r)[2] + ' as you starred it.', 'Rename', { input: x.n, label: 'Name' }).then(function (n) { if (n && rename(h, n)) U.toast('Renamed'); });
  };

  // ------------------------------------------------------------ what the page shows now
  function tables(m) { return U.qsa('.tbl-wrap', m).map(function (w) { var a = w.parentNode._table; return a && a.T && !w.closest('.tv-off') ? a.T : null; }).filter(Boolean); }
  // { r: page, h: its address as a star, base: the same without the tables, from: the address it was opened with, plain: just
  //   the page, lost: something in the address isn't kept }
  DP.viewNow = function () {
    var a = U.parseHash(), r = DP._route || a.route, m = U.qs('#main'); if (a.route !== r) a = { route: r, arg: null, q: {} };
    if (r === 'team' && a.arg === DP.state.team) a.arg = null;   // your own Team Hub, by its long address
    var q = Object.assign({}, a.q), on = U.qs('[data-tview].on', m), T = DP.tset && DP.tset.now, came = addr(r, a.arg, q), n;
    delete q.tv; if (on) q.view = on.dataset.tview;
    if (q.view && m && m._front === q.view && (DP.JOINED || []).some(function (J) { return J.b.some(function (b) { return b[0] === r; }); })) delete q.view;   // the page's first button, by the long address a link may have (rules?view=rules)
    n = Object.keys(q).filter(function (k) { return !drops(r, k) && (k !== 'view' || !on || !front(r, on)); }).length;
    var b = addr(r, a.arg, q), tv = T ? tables(m).map(T).filter(Boolean).join('~~') : '', plain = !a.arg && !n && !tv;
    return { r: r, q: q, arg: a.arg, base: plain ? r : b, h: plain ? r : tv ? addr(r, a.arg, Object.assign(q, { tv: tv })) : b, from: came, plain: plain, lost: Object.keys(a.q).some(function (k) { return k === 'w' && drops(r, k); }) };
  };
  function front(r, on) { return FRONT[r] ? on.dataset.tview === FRONT[r] : !on.previousElementSibling; }
  // in words, for the name to start from: the open tab, the choices in the address, the table's filters
  var said = function (e) { return e ? (e.textContent || '').replace(/\s+/g, ' ').trim() : ''; };
  function word(m, k, v) {
    if (DP.E.teamName[v]) return U.teamName(v);
    var L = U.qsa('button, a, [role=tab]', m).filter(function (e) { return (e.classList.contains('on') || /true|page/.test((e.getAttribute('aria-pressed') || '') + (e.getAttribute('aria-selected') || '') + (e.getAttribute('aria-current') || ''))) && Object.keys(e.dataset).some(function (d) { return e.dataset[d] === v; }); }).map(said).filter(function (t) { return t && t.length <= 30; });
    if (L[0]) return L[0];
    var s = U.qsa('select', m).filter(function (x) { return x.value === v && x.options[x.selectedIndex]; })[0], t = s && said(s.options[s.selectedIndex]);
    return t && t.length <= 40 ? t : '';
  }
  function parts(V) {
    var m = U.qs('#main'), on = U.qs('[data-tview].on', m), L = [];
    Object.keys(V.q).forEach(function (k) { if (k !== 'tv' && !(k === 'view' && on) && !drops(V.r, k)) L.push([word(m, k, String(V.q[k])), DP.E.teamName[V.q[k]] ? 't' : '']); });
    tables(m).forEach(function (t) { if (DP.tset.now(t)) { var own = t.view && t.vw.n, n = DP.tset.idea(t); L.push(own === n ? [n, ''] : [n.replace(/^My view ?/, ''), 't']); } });
    if (on && (!front(V.r, on) || !L.length && !V.arg)) L.unshift([said(on), '']);
    if (V.arg) L.unshift([word(m, 'arg', V.arg), DP.E.teamName[V.arg] ? 't' : '']);
    return L.filter(function (x) { return x[0]; });
  }
  // a page's name; one that isn't in the menu (a player's own page) goes by its heading
  function called(r) { var h = !page(r) && U.qs('#main h1'); return page(r) ? page(r)[2] : named(h ? h.innerText : '') || 'This page'; }
  function idea(V) {
    var J = DP.inRow && ['view', 'tab'].some(DP.inRow) && DP.viewName(V.r, V.q);
    if (J && J !== called(V.r) && V.h === V.base) return named(J.length > LEN ? J.charAt(J.indexOf(': ') + 2).toUpperCase() + J.slice(J.indexOf(': ') + 3) : J);   // one of the buttons under the tabs, as it is (a long one without the page's name: it was cut off)
    var P = parts(V), n = P.map(function (x) { return x[0]; }).join(', '), nm = called(V.r), long;
    if (!P.length) return nm;
    if (P.length === 1 && /^by /.test(n)) return named(nm + ' ' + n);   // only the order was changed: "Players by Age"
    long = P.every(function (x) { return x[1] === 't' || x[0].length < 4; }) ? nm + ': ' + n : n;   // a team or "Goalies" alone doesn't say which page
    while (P.length > 1 && n.length > LEN) { P.pop(); n = P.map(function (x) { return x[0]; }).join(', '); }
    return named(long.length > LEN ? n : long);
  }
  DP.starIdea = function () { return idea(DP.viewNow()); };
  // a table opened by a star has its name (tables.js)
  DP.starName = function () { var a = U.parseHash(), h = addr(a.route, a.arg, a.q), x = find(h) || DP.tabList().map(DP.starItem).filter(function (y) { return y.h === h; })[0]; return x && x.view ? x.n : ''; };

  // ------------------------------------------------------------ the star next to a page's title
  // At the page's front door one tap stars the page. On a tab, a team or a filtered table it asks: this view, or the page
  DP.starPanel = function () {
    var V = DP.viewNow(); if (V.plain) { DP.flipFav(V.r); return; }
    var nm = called(V.r), on = find(V.h), came = !on && find(V.from), own = find(V.r), P = parts(V).map(function (x) { return x[0]; }), btn = function (k, t) { return '<button type="button" class="btn" data-st="' + k + '">' + t + '</button>'; };
    if (came && !came.view) came = null;
    var b = DP.sidePanel('<div class="qv-grab" aria-hidden="true"></div><h2>' + (on ? 'Your star' : 'Add to favorites') + '</h2><form class="controls st-f"><label>Name <input type="text" maxlength="' + LEN + '" autocomplete="off"></label><button class="btn' + (on ? '' : ' primary') + '">' + (on ? 'Rename' : ui.icon('star') + 'Star this view') + '</button></form>' +
      '<p class="small muted">It opens ' + esc(nm) + ' as it is now' + (P.length ? ': ' + esc(P.join(', ')) : '') + '. ' + (V.lost ? 'The week isn\'t part of it: it opens on the current one. ' : '') + 'Kept on this device, at the top of the menu.</p><div class="tc-e">' +
      (came ? btn('keep', 'Keep what the page shows now in “' + esc(came.n) + '”') : '') + (on ? btn('off', 'Remove this star') : '') + btn('page', own ? 'Remove the page itself from favorites' : 'Star the page itself, as it opens') +
      '<a class="btn ghost" href="#/settings?at=set-favs">Order, and a phone\'s bottom bar: Settings</a></div>');
    var inp = U.qs('input', b); inp.value = on ? on.n : idea(V);
    U.qs('form', b).addEventListener('submit', function (e) {
      e.preventDefault(); var n = named(inp.value); if (!n) { inp.focus(); return; }
      ui.closeModal(); if (on) { if (rename(on.h, n)) U.toast('Renamed'); } else add({ h: V.h, n: n }, 'Starred: ' + n + '. It\'s at the top of the menu.');
    });
    U.qs('.tc-e', b).addEventListener('click', function (e) {
      var a = e.target.closest('[data-st]'); a = a && a.dataset.st; if (!a) return;
      ui.closeModal();
      if (a === 'keep') { var was = raws(), tb = DP.tabList(); if (change(came.h, function (x) { return { h: V.h, n: x.n }; })) U.undo('Kept in ' + came.n, function () { DP.setTabs(tb); show(was); }); }
      else DP.flipFav(a === 'off' ? on.h : V.r);
    });
  };
  document.addEventListener('click', function (e) {
    if (!e.target.closest) return; if (e.target.closest('.pg-star')) { DP.starPanel(); return; }
    // a starred view pressed again after its tab or table was changed: the address is still the same, so the browser does nothing
    var a = e.target.closest('#nav [data-star], #tabbar [data-star]'), h = a && a.dataset.star; if (!h || !/[?/]/.test(h) || '#/' + h !== location.hash || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault(); Object.keys(ui._tstate).forEach(function (k) { if (k.indexOf(location.hash + '|') === 0) delete ui._tstate[k]; });   // (its tables from the start, not as they were left)
    DP.render(); window.scrollTo(0, 0);
  });

  // which of these addresses is the one on screen: the same view; else the star it was opened by, while only its table was
  // changed since; else the same tab; else the page itself. Never two
  function at(L, V) {
    var i = L.indexOf(V.h); if (i >= 0) return i;
    i = L.indexOf(V.from); if (i >= 0 && base(L[i]) === V.base) return i;
    i = L.indexOf(V.base); return i >= 0 ? i : L.indexOf(V.r);
  }
  var due = 0;
  function mark() {
    due = 0; var r = DP._route, any = U.qs('#nav [data-star*="?"], #nav [data-star*="/"], #tabbar [data-star*="?"], #tabbar [data-star*="/"]'), h1 = U.qs('#main .page-head h1, #main .hero-tx h1'), V = null;
    // (not on the dashboard, which is one tap away already, and not in the auction room, which has its own heading)
    if (h1 && r !== 'home' && page(r) && !/^(auction|app)-|^app$/.test(r)) {
      V = DP.viewNow(); var b = h1.nextElementSibling, S = DP.stars(), on = S.some(function (x) { return x.h === V.h; }), t = V.plain ? (on ? 'Remove this page from favorites' : 'Add this page to favorites') : on ? 'Your star for this view' : 'Star this view, or the page';
      if (!b || !b.classList.contains('pg-star')) { h1.insertAdjacentHTML('afterend', '<button type="button" class="pg-star noprint">' + ui.icon('star') + '</button>'); b = h1.nextElementSibling; }
      if (b.title !== t) {
        b.title = t; b.setAttribute('aria-label', t); b.classList.toggle('on', on);
        if (V.plain) { b.setAttribute('aria-pressed', String(on)); b.removeAttribute('aria-haspopup'); } else { b.removeAttribute('aria-pressed'); b.setAttribute('aria-haspopup', 'dialog'); }
      }
    }
    if (!any || !page(r)) return;   // only pages: the menu has them right as it is drawn
    V = V || DP.viewNow();
    ['#nav', '#tabbar'].forEach(function (s) {
      var L = U.qsa(s + ' [data-star]'), i = at(L.map(function (a) { return a.dataset.star; }), V);
      L.forEach(function (a, j) { a.classList.toggle('on', i === j); if (i === j) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    });
  }
  // after a page is drawn (now), and whenever a tab or a table on it changes (before the next paint)
  DP.starMark = function (now) { if (now) mark(); else if (!due) due = requestAnimationFrame(function () { try { mark(); } catch (e) { console.error(e); } }); };

  // ------------------------------------------------------------ for Settings and My Page
  // the choices for one place in the bar: your starred views first, then every page
  DP.tabOpts = function (cur) {
    var c = key(cur), L = raws().filter(isV), o = function (v, n) { return '<option value="' + esc(v) + '"' + (v === c ? ' selected' : '') + '>' + esc(n) + '</option>'; };
    if (isV(cur) && !L.some(function (x) { return x.h === c; })) L.push(cur);
    return (L.length ? '<optgroup label="Your stars">' + L.map(function (x) { return o(x.h, x.n); }).join('') + '</optgroup>' : '') + DP.NAV_PICK.map(function (g) { return '<optgroup label="' + esc(g[0]) + '">' + g[1].map(function (p) { return o(p[0], p[2]); }).join('') + '</optgroup>'; }).join('');
  };
  DP.tabPut = function (i, v) {   // one that is in the bar already changes places
    var a = DP.tabList(), j = a.map(key).indexOf(v), s = find(v); if (j === i) return;
    var x = j >= 0 ? a[j] : s ? s.raw : v; if (j >= 0) a[j] = a[i]; a[i] = x; DP.setTabs(a);
  };
  DP.startPut = function (v) { var s = find(v); U.store.set('startPage', v === 'home' ? '' : s ? s.raw : v); };   // the site opens on it
  DP.starRows = function () {
    var S = DP.stars(); if (!S.length) return '';
    return '<ul class="tc-l st-l">' + S.map(function (x) {
      var n = esc(x.n), h = esc(x.h);
      return '<li data-h="' + h + '">' + (S.length > 1 ? '<span class="tc-h" aria-hidden="true" title="Drag to move">⠿</span>' : '') + '<span class="st-n">' + (x.view ? '<a href="#/' + h + '">' + n + '</a> <span class="small muted">' + esc(page(x.r)[2]) + '</span>' : '<a href="#/' + h + '">' + n + '</a>') + '</span>' +
        '<span class="st-b">' + (x.view ? '<button type="button" class="btn sm ghost" data-stname="' + h + '" aria-label="Rename ' + n + '" title="Rename">' + ui.icon('pen') + '</button>' : '') +
        (S.length > 1 ? '<button type="button" class="btn sm ghost" data-mv="-1" aria-label="Move ' + n + ' up">↑</button><button type="button" class="btn sm ghost" data-mv="1" aria-label="Move ' + n + ' down">↓</button>' : '') +
        '<button type="button" class="btn sm ghost" data-unfav="' + h + '" aria-label="Remove ' + n + ' from favorites" title="Remove">✕</button></span></li>';
    }).join('') + '</ul><p class="sr-only" aria-live="polite" id="st-say"></p>';
  };
  DP.starWire = function (el) {
    var ul = U.qs('.st-l', el); if (!ul) return;
    DP.tset.sorter(ul, function (li) {
      var o = U.qsa('li', ul).map(function (l) { return l.dataset.h; }), S = raws(); DP.setFavs(S.sort(function (a, b) { return o.indexOf(key(a)) - o.indexOf(key(b)); }));
      U.qs('#st-say', el).textContent = U.qs('.st-n a', li).textContent + ' is number ' + (o.indexOf(li.dataset.h) + 1) + ' of ' + o.length;
    });
    ul.addEventListener('click', function (e) { var b = e.target.closest('[data-stname], [data-unfav]'); if (b) { if (b.dataset.stname) DP.starRename(b.dataset.stname); else DP.flipFav(b.dataset.unfav); } });
  };
})();
