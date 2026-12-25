/* Dynasty Puck HQ - your categories (plan 9.5): the ones you're giving up on purpose, said once per team and kept on this
   device only. They count for nothing in what the site suggests to YOU; league-wide numbers (values, ranks, standings, odds,
   other teams' pages) never read this.
     store  dp_mycats = { team code: [category keys, in E.CATS order] }
     DP.mycats.on(team)        what counts now: the list while that is your own team, else []
     DP.mycats.set(team, L)
     DP.mycats.kept(byCat, L)  the sum of a by-category list without them, as E.useValue counts this season's category wins
     DP.mycats.zero(L)         the weights for E.withWeights that make them worth nothing in choosing a lineup
     DP.mycats.names(L)        "PIM, Hit"
     DP.mycats.line(team, o)   the line that says so, with Change and an off switch. Nothing while all 15 count, unless
                               o.always; o.say = what it does here; o.bare = without its name; o.link = a link's own list
   Used by the Trade Finder both ways, "Search every team", the Value Chart's "Worth to you", Free Agents, the Pickup Planner (and the home page's best pickup),
   the Team Hub's strategy and weaknesses, Category Insights (My team, trade partners) and the lineup to beat an opponent.
   Test: tools/test/mycats_check.js */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, MAX = 5;   // the four goalie categories and one more
  var MEM = null, open = false, due = null;
  function all() { return MEM || (MEM = clean(U.store.get('mycats', {}))); }
  function pick(L) { return Array.isArray(L) ? DP.E.CATS.map(function (c) { return c.k; }).filter(function (k) { return L.indexOf(k) >= 0; }).slice(0, MAX) : []; }
  function clean(x) {
    var o = {}; if (!x || typeof x !== 'object') return o;
    DP.meta.gms.forEach(function (g) { var L = Object.prototype.hasOwnProperty.call(x, g.code) ? pick(x[g.code]) : []; if (L.length) o[g.code] = L; });
    return o;
  }
  // another setup, or an undo, puts its own in place (pages-settings.js)
  ['set', 'put', 'del'].forEach(function (f) { var was = U.store[f]; U.store[f] = function (k, v) { if (k === 'mycats') MEM = null; return was(k, v); }; });

  var C = DP.mycats = {
    MAX: MAX, clean: clean, pick: pick,
    on: function (team) { return (team && team === DP.state.team && all()[team]) || []; },
    set: function (team, L) {
      var A = Object.assign({}, all()); L = pick(L); if (L.length) A[team] = L; else delete A[team];
      if (!U.store.set('mycats', A)) U.toast('This browser won\'t keep it: its storage is full or switched off', 6000);
    },
    kept: function (byCat, L) { return DP.E.sum(byCat.filter(function (_, c) { return L.indexOf(DP.E.CATS[c].k) < 0; })); },
    zero: function (L) { var o = {}; L.forEach(function (k) { o[k] = 0; }); return o; },
    names: function (L) { return DP.E.CATS.filter(function (c) { return L.indexOf(c.k) >= 0; }).map(function (c) { return esc(c.l); }).join(', '); },
    line: function (team, o) {
      o = o || {}; var E = DP.E, L = C.on(team), link = o.link, W;
      if (!team || team !== DP.state.team || !(L.length || link || o.always || open)) return '';
      W = link ? null : wins(team);
      var b = function (k, t, more) { return '<button type="button" class="btn sm" data-mc="' + k + '"' + (more || '') + '>' + t + '</button>'; };
      return '<div class="mycats small"' + (link ? ' data-link="' + esc(link.join()) + '"' : '') + '><span>' + ui.icon('target') + ' ' + (o.bare ? '' : '<b>Your categories:</b> ') + '<span class="mc-t">' + (link ? 'this link gives up ' + C.names(link) : say(L)) + '</span>.' + (o.say && (L.length || link) ? ' <span class="muted">' + o.say + '</span>' : '') + '</span>' +
        (link ? b('drop', L.length ? 'Use mine' : 'Count all ' + E.NC) + b('keep', 'Make them mine')
          : b('open', open ? 'Done' : 'Change', ' aria-expanded="' + open + '"') + (L.length ? b('off', 'Count all ' + E.NC) : '')) +
        (link ? '' : '<div class="mc-p"' + (open ? '' : ' hidden') + '><div class="nb-r" role="group" aria-label="Categories you are giving up">' + E.CATS.map(function (c) {
          var on = L.indexOf(c.k) >= 0; return '<button type="button" class="chip' + (on ? ' on' : '') + '" data-mck="' + esc(c.k) + '" aria-pressed="' + on + '" title="' + esc(c.name + (W ? ': you win it in about ' + share(W, c.k) + ' of the weeks left' : '')) + '">' + face(c.k, on, W) + '</button>'; }).join('') + '</div>' +
          (W ? '<p class="muted">The % is your projected chance to win each category in an average week still to come. <span class="mc-k">' + stake(team, W) + '</span></p>' : '') + '<p class="muted">Tap what you give up on purpose, up to ' + MAX + ': pickups, trade ideas and the lineup to beat an opponent then go by the rest. It only pays if the rest gains more than these lose, because the standings count all ' + E.NC + '. So do win chances, player values and the Fantrax lineup check.</p></div>') + '</div>';
    }
  };
  function face(k, on, W) { return (on ? ui.icon('ban') + ' ' : '') + C.names([k]) + (W ? ' <span class="mc-w">' + share(W, k) + '</span>' : ''); }
  // what each category is still worth to the team: the expected wins in it over the weeks not locked yet, as everywhere else on
  // the site (E.baseWins: best lineups, a tie counts half), and as a share of those weeks. Null when no week is left
  function wins(team) {
    var E = DP.E, from = E.openFrom(), n = DP.meta.h2h.filter(function (m) { return m[0] - 1 >= from && (m[1] === team || m[2] === team); }).length;
    return n && E.rosters[team] ? { n: n, B: E.baseWins(team) } : null;
  }
  function worth(W, k) { return W.B.byCat[DP.E.CATS.map(function (c) { return c.k; }).indexOf(k)]; }
  function share(W, k) { return U.pct(worth(W, k) / W.n); }
  function stake(team, W) {
    var L = C.on(team); if (!L.length) return '';
    return C.names(L) + ': still worth ' + U.fmt(DP.E.sum(L.map(function (k) { return worth(W, k); })), 1) + ' of the ' + U.fmt(W.B.total, 1) + ' category wins you can expect in those ' + W.n + ' weeks.';
  }
  function say(L) { return L.length ? 'giving up ' + C.names(L) : 'all ' + DP.E.NC + ' count'; }

  // Changed by one tap, seen at once; the page's own numbers follow when the tapping stops. The buttons stay where they are on
  // the screen while the page draws itself again (some cards are filled in a moment later), until the reader does something
  // else, and the one pressed keeps the focus
  var hand = 0; ['pointerdown', 'touchstart', 'wheel', 'keydown'].forEach(function (e) { window.addEventListener(e, function () { hand++; }, { capture: true, passive: true }); });
  function chips() { return U.qs('#main .mc-p:not([hidden])'); }
  function top(g) { return g.getBoundingClientRect().top; }
  function still(fn) { var g = chips(), y = g && top(g); fn(); if (g) window.scrollBy(0, top(g) - y); }
  function again(ms, key) {
    clearTimeout(due); due = setTimeout(function () {
      var g = chips(), y = g && top(g), h0 = hand, n = 0, main = U.qs('#main'); due = null;
      main.style.minHeight = main.offsetHeight + 'px';   // (the redrawn page's <main> keeps its style)
      DP.render(); var m2 = U.qs('#main'); setTimeout(function () { m2.style.minHeight = U.qs('#main').style.minHeight = ''; }, 3000);   // (m2: left for another page by then, and kept for Back)
      if (g) (function seek() {
        if (hand !== h0) return;
        var c = chips(), a = document.activeElement; if (n++ < 25) setTimeout(seek, 100);
        if (c && Math.abs(top(c) - y) > 1) window.scrollBy(0, top(c) - y);
        if (c && key && (!a || a === document.body)) U.qs('[data-mck="' + key + '"]', c).focus({ preventScroll: true });
      })();
    }, ms);
  }
  window.addEventListener('hashchange', function () { open = false; clearTimeout(due); });   // before the new page is drawn (app.js listens after this)
  window.addEventListener('storage', function (e) { if (!e.key || /mycats$/.test(e.key)) { MEM = null; if (U.qs('#main .mycats')) DP.renderSoon(); } });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.mycats [data-mc], .mycats [data-mck]'); if (!b) return;
    var box = b.closest('.mycats'), me = DP.state.team, k = b.dataset.mc, was = U.store.raw('mycats'), L = C.on(me).slice();
    var back = function () { U.store.put('mycats', was); DP.render(); };
    if (b.dataset.mck) {
      var i = L.indexOf(b.dataset.mck), on = i < 0;
      if (on && L.length >= MAX) { U.toast(MAX + ' is the most: take one back first'); return; }
      if (on) L.push(b.dataset.mck); else L.splice(i, 1);
      C.set(me, L); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); still(function () { var W = wins(me), k2 = U.qs('.mc-k', box); b.innerHTML = face(b.dataset.mck, on, W); if (k2) k2.innerHTML = W ? stake(me, W) : ''; U.qs('.mc-t', box).innerHTML = say(C.on(me)); });
      again(600, b.dataset.mck); return;
    }
    if (k === 'open') {
      open = !open; U.qs('.mc-p', box).hidden = !open; b.textContent = open ? 'Done' : 'Change'; b.setAttribute('aria-expanded', String(open));
      if (!open && due) again(0);
    } else if (k === 'off') { open = false; C.set(me, []); again(0); U.undo('All ' + DP.E.NC + ' categories count again', back); }
    else {   // a link's own list: this team's from now on, or left aside
      if (k === 'keep') { C.set(me, box.dataset.link.split(',')); U.undo('Giving up ' + C.names(C.on(me)) + ' from now on', back); }
      U.setQuery({ punt: '' }); again(0);
    }
  });
})();
