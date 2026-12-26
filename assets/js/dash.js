/* Dynasty Puck HQ - a page the way each reader wants it: its cards moved, or put away. Kept on this device, one key a page:
   { o: the cards in order, once something was moved, h: the cards put away }; a page in views (ui.views) keeps one of those for
   each view, { view: { o, h } }. A page declares itself once:
     var P = DP.dash.page('home', { key: 'dash', name: 'Dashboard', cards: [[key, name, needs a team], …], first: words on what stays first })
     var P = DP.dash.page('team', { key: 'dash_team', name: 'Team Hub', views: [[view, its name, cards], …] })
   cards: in the order the page has them. A new card is a line at its normal place; it shows there for everybody, also for
   somebody who arranged the page before. The page asks P.on(card, view) first, so a card that is put away isn't worked out at
   all. The arranging itself is the page with ?arrange=1 (P.edit). Settings and a setup taken along read DP.dash.pages.
   How it works: docs/BUILD_NOTES.md "A page your way". Test: tools/test/dash_check.js, hub_check.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, esc = U.esc, D = DP.dash = { pages: [] };
  var WORD = /^[a-z]{1,20}$/, obj = function (v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
  var list = function (x) { return (Array.isArray(x) ? x : []).filter(function (k, i, a) { return typeof k === 'string' && WORD.test(k) && a.indexOf(k) === i; }).slice(0, 40); };
  // one arrangement made safe, or null when it says nothing (a key the site doesn't have today is kept: the card may come back)
  var one = function (v) { v = obj(v); var x = { o: list(v.o), h: list(v.h) }; return x.o.length || x.h.length ? x : null; };

  D.page = function (route, spec) {
    var P = { route: route, key: spec.key, name: spec.name, href: '#/' + route + '?arrange=1' }, plain = !spec.views, V = spec.views || [['', '', spec.cards]];
    var view = function (v) { return V.filter(function (x) { return x[0] === v; })[0] || V[0]; }, cards = function (v) { return view(v)[2]; };
    var card = function (k, v) { return cards(v).filter(function (c) { return c[0] === k; })[0]; }, name = function (k, v) { return card(k, v)[1]; }, known = function (v) { return function (k) { return !!card(k, v); }; };
    P.views = V.map(function (x) { return [x[0], x[1]]; }); P.has = function (k, v) { return !!card(k, v); }; P.cardName = name;
    P.clean = function (v) {
      if (plain) return one(v) || {};
      var out = {}; Object.keys(obj(v)).slice(0, 20).forEach(function (k) { var x = WORD.test(k) && one(v[k]); if (x) out[k] = x; }); return out;
    };
    var all = function () { return P.clean(U.store.get(P.key, {})); };
    var keep = function (a) { if (Object.keys(a).length) return U.store.set(P.key, a) || (U.notKept(), false); U.store.del(P.key); if (DP.STAGING) U.store.set(P.key, {}); return true; };   // (the preview falls back to the live site's choice: say it out loud)
    var get = function (v) { var a = all(), x = plain ? a : a[view(v)[0]] || {}; return { o: x.o || [], h: x.h || [] }; };
    var put = function (v, x) { var a = all(); x = one(x); if (plain) a = x || {}; else if (x) a[view(v)[0]] = x; else delete a[view(v)[0]]; return keep(a); };
    P.on = function (k, v) { return get(v).h.indexOf(k) < 0; };
    // is anything other than it comes: in this view, or (no view given) anywhere on the page
    P.arranged = function (v) { return (v ? [view(v)] : V).some(function (w) { var x = get(w[0]); return x.o.length + x.h.filter(known(w[0])).length > 0; }); };
    // every card's key in this reader's order; one that is new since goes after the card it follows normally
    var order = function (v, x) { return DP.tset.order(cards(v).map(function (c) { return { k: c[0] }; }), 0, { o: x.o.filter(known(v)) }).map(function (c) { return c.k; }); };
    P.order = function (v, me) { return order(v, get(v)).filter(function (k) { return me || !card(k, v)[2]; }); };
    P.keys = function (v, me) { return P.order(v, me).filter(function (k) { return P.on(k, v); }); };   // the ones to show
    var off = function (v, me) { return P.order(v, me).filter(function (k) { return !P.on(k, v); }); };
    P.hiddenNames = function (me) { return [].concat.apply([], V.map(function (w) { return off(w[0], me).map(function (k) { return name(k, w[0]) + (plain ? '' : ' (' + w[1] + ')'); }); })); };

    P.foot = function (v, me) {
      var n = off(v, me).length, a = U.parseHash();
      return '<p class="dz-foot small noprint"><a href="' + U.hash(route, a.route === route ? a.arg : null, plain ? { arrange: 1 } : { arrange: 1, view: view(v)[0] }) + '" data-dz="in">Arrange this page</a>' + (n ? '<span class="muted"> · ' + n + (n === 1 ? ' card' : ' cards') + ' hidden</span>' : '') + '</p>';
    };
    // a page without views in one go. C = { card: its HTML, '' when there is nothing in it now }. pin: what isn't a card and shows
    // for a while only (the tour's invitation, "pick your team"): under the page's first card, or first when that isn't
    P.html = function (C, me, pin) {
      var L = P.keys('', me), first = cards('').filter(function (c) { return me || !c[2]; })[0][0], h = '';
      if (L[0] !== first) { h = pin; pin = ''; }
      L.forEach(function (k) { h += C[k] || ''; if (k === first) h += pin; });
      return h + P.foot('', me);
    };
    // while arranging: each card cut to its top, under a line with its name and what can be done with it
    P.edit = function (C, me, v) {
      var L = P.order(v, me), away = off(v, me), say = spec.first ? spec.first(me) : '';
      return '<div class="callout dz-top"><p class="u-mt0">Move a card with its arrows, or drag it by the dots.' + (say ? ' ' + say : '') + ' Kept on this device.</p><div class="controls u-mb0"><button type="button" class="btn primary" data-dz="out">Done</button><button type="button" class="btn" data-dz="reset"' + (P.arranged(view(v)[0]) ? '' : ' disabled') + '>Back to normal</button></div></div>' +
        '<ul class="dz">' + L.filter(function (k) { return P.on(k, v); }).map(function (k) {
          var n = esc(name(k, v)), b = function (at, t, l) { return '<button type="button" class="btn sm ghost" data-card="' + k + '" ' + at + ' aria-label="' + l + '">' + t + '</button>'; };
          return '<li data-k="' + k + '"><div class="dz-b"><span class="tc-h" aria-hidden="true" title="Drag to move">⠿</span><h2>' + n + '</h2>' + b('data-mv="-1"', '↑', 'Move ' + n + ' up') + b('data-mv="1"', '↓', 'Move ' + n + ' down') + b('data-dz="hide"', 'Hide', 'Hide ' + n) + '</div>' +
            (C[k] ? '<div class="dz-c" inert>' + C[k] + '</div>' : '<p class="small muted">Nothing in it right now. It shows when there is.</p>') + '</li>';
        }).join('') + '</ul><p class="sr-only" aria-live="polite" id="dz-say"></p>' +
        (away.length ? '<div class="card"><h2>Hidden</h2><div class="controls u-mb0">' + away.map(function (k) { return '<button type="button" class="btn" data-card="' + k + '" data-dz="show" aria-label="Show ' + esc(name(k, v)) + '">＋ ' + esc(name(k, v)) + '</button>'; }).join('') + '</div></div>' : '');
    };
    var redraw = function () { if (DP._route === route || DP._route === 'settings') DP.render(); };
    var save = function (a, msg) { var was = all(), ok = keep(a); redraw(); if (msg && ok) U.undo(msg, function () { keep(was); redraw(); }); };
    var set = function (v, x, msg) { var was = get(v), ok = put(v, x); redraw(); if (msg && ok) U.undo(msg, function () { put(v, was); redraw(); }); };
    P.reset = function () { save({}, 'The ' + P.name + ' is back to normal'); };   // all of it (Settings)
    // cur(): the view that is open, for a page that has views
    P.wire = function (el, me, cur) {
      var at = function () { return cur ? cur() : ''; }, ul = U.qs('.dz', el), top = function (sel) { window.scrollTo(0, 0); var b = U.qs(sel, U.qs('#main')); if (b) { if (b.tagName === 'H1') b.setAttribute('tabindex', '-1'); b.focus({ preventScroll: true }); } };
      // (in place, not as a new page: Back leaves the page, whichever way it stands)
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-dz]'), a = b && b.dataset.dz, k = b && b.dataset.card, v = at(), x = get(v); if (!b || e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        if (a === 'in') { U.setQuery(plain ? { arrange: '1' } : { arrange: '1', view: v }); DP.render(); top('[data-dz=out]'); }
        else if (a === 'out') { U.setQuery(plain ? { arrange: '' } : { arrange: '', view: '' }); DP.render(); top('h1'); }   // (the view stays open: ui.views remembers it)
        else if (a === 'reset') { if (plain) P.reset(); else set(v, {}, view(v)[1] + ' is back to normal'); }
        else if (a === 'hide') set(v, { o: x.o, h: x.h.concat([k]) }, 'Hidden: ' + name(k, v));
        else if (a === 'show') { set(v, { o: x.o, h: x.h.filter(function (y) { return y !== k; }) }); var s = U.qs('.dz [data-card="' + k + '"][data-dz=hide]'); if (s) { s.focus({ preventScroll: true }); s.closest('li').scrollIntoView({ block: 'nearest' }); } }
      });
      if (ul) DP.tset.sorter(ul, function (li) {
        var v = at(), x = get(v), k = li.dataset.k, L = order(v, x), prev = li.previousElementSibling, next = li.nextElementSibling, is = known(v);
        L.splice(L.indexOf(k), 1); L.splice(prev ? L.indexOf(prev.dataset.k) + 1 : next ? L.indexOf(next.dataset.k) : 0, 0, k);
        x.o.forEach(function (y, i) { if (!is(y)) L.splice(Math.min(i, L.length), 0, y); });   // a card the site doesn't have today keeps its place
        put(v, { o: L.filter(is).join() === cards(v).map(function (c) { return c[0]; }).join() ? [] : L, h: x.h });
        U.qs('[data-dz=reset]', el).disabled = !P.arranged(view(v)[0]);
        U.qs('#dz-say', el).textContent = name(k, v) + ' is number ' + (Array.prototype.indexOf.call(ul.children, li) + 1) + ' of ' + ul.children.length;
      });
    };
    D.pages.push(P);
    return P;
  };
  D.byKey = function (key) { return D.pages.filter(function (P) { return P.key === key; })[0] || null; };
  // two cards side by side need two that are half as wide as the page: one left without a neighbor (its partner was moved or
  // put away, or has nothing in it today) takes the whole row instead of leaving a hole
  D.pair = function (grid) {
    var lone = null, end = function () { if (lone) lone.classList.add('dz-w'); lone = null; };
    Array.prototype.slice.call(grid.children).forEach(function (c) {
      if (c.hidden) return; c.classList.remove('dz-w');
      if (c.classList.contains('span2')) end(); else lone = lone ? null : c;
    });
    end();
  };
})();
