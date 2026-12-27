/* Dynasty Puck HQ (staging) - the real auction room in the arrangement somebody put together in "Build your room" (#/try-rooms). A layout is
   pieces.js's code (R3...), sent here with that page's "Use it in the auction room" or in a link (#/auction-room?layout=mine&l=CODE&n=TEXTS);
   the room's menu goes back to the draft room. Where the room has a block for a piece (pages-auctionroom.js, pages-auctiondraft.js) that block
   is used, with everything it does; for the others there is one here (NEW). Every bid goes through the room's own buttons (data-quick,
   data-bidm) and its own form (AU.bidBox), so limits, questions and refusals are the same in every layout.
   What a layout leaves out can still be opened from the top bar (a drawer), and notices always have a line of their own above it.
   This file comes with the rooms' code (index.html, part rooms), in any order with the auction's: it takes AU when a room is built. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, esc = U.esc, P = DP.pieces, R = DP.rooms, AU, A, h, fm; if (!P || !R || !R.PIECES) return;
  // which of the room's blocks a piece is (no name: NEW below), and by which name the rest of the room asks for it
  var OLD = { a: 'lots', f: 'strip', g: 'money', h: 'roster', k: 'nominate', n: 'mylist', p: 'chat', q: 'activity' };
  var ASK = [['lots', 'a', 'Players up'], ['nominate', 'k', 'Nominate'], ['roster', 'h', 'Rosters'], ['chat', 'p', 'Chat']];
  var pick = '', aim = '', at = {}, was = {}, el = null, tree = null, dr = null;   // pick: the player the big card, the bid box and "Bids on him" are about

  // ------------------------------------------------------------------ whom it is about
  function sel(c) {
    if (at.v !== c.v.id) { at.v = c.v.id; pick = ''; at.gone = 0; }   // (another auction, a new practice one: its first player has the same number as the last one's)
    var L = AU.byTime(c.v.lots), l = L.filter(function (x) { return x.id === pick; })[0]; if (l) return l;
    // (sold while you looked at him: that stays there a moment, so the next one isn't under your fingers)
    if (pick) { var d = c.v.done.filter(function (x) { return x.id === pick; })[0]; if (!at.gone) at.gone = Date.now(); if (d && Date.now() - at.gone < 5000) { clearTimeout(at.t); at.t = setTimeout(AU.redraw, 5100 - (Date.now() - at.gone)); return { id: pick, pid: d.pid, sold: d }; } pick = ''; }
    at.gone = 0; if (!has('b')) return L[0] || null;
    // (whom the big card is set to: auction-big.js. off: a player somebody picked who isn't up)
    var w = DP.bigOne.who(c.S, L); return w.lot || (w.pid ? { id: '-' + w.pid, pid: w.pid, off: w } : null);
  }
  // he isn't up: what can be done about him until he is
  function offBtns(c, pid) { return (h.cantNom(c.S, c.me, c.now) || !c.me ? '' : '<button type="button" class="btn primary" data-nom="' + esc(pid) + '">Put him up</button>') + (c.me ? '<button type="button" class="btn" data-pre="' + esc(pid) + '">Set a max for then</button>' : ''); }
  function offTxt(w) { return w.sale ? 'Sold to ' + h.chip(w.sale.by) + ' for ' + fm(w.sale.bid) + '.' : 'He stands here, with his price and clock, the moment somebody puts him up.'; }
  function choose(id) { if (!h.lotOf(id)) return; pick = id; at.gone = 0; at.mine = id; AU.redraw(); }
  // another player stands where one stood a moment ago, and nobody asked for him: his button waits (AU.lotMoved, as with the cards)
  function moved(key, ids) { var w = was[key], n = Date.now(); was[key] = ids; if (w) ids.forEach(function (id, i) { if (w[i] !== id && id !== at.mine) { AU.lotMoved[id] = n; AU.lotHold[id] = 1500; } }); if (key === 'sel') at.mine = ''; }
  // (a line that came in above, or went, moves everything: no bid by one click for a moment)
  function hold() { var t = Date.now(); if (AU.v) AU.v.lots.forEach(function (L) { AU.lotMoved[L.id] = t; AU.lotHold[L.id] = 1500; }); h.fade(el); }
  function nm(pid) { var p = DP.E && DP.E.byId[pid]; return p ? h.plink(p, h.pn(pid)) : esc(h.pn(pid)); }
  // somebody who is up, in a list: his name is the button for the keyboard, and a click on it is about him here too, as on his card
  function up(L) { return '<button type="button" class="plink" data-pick="' + esc(L.id) + '">' + esc(h.pn(L.pid)) + '</button>'; }
  function state(c, L) { return L.by === c.me ? 'lead' : AU.lotOut(c, L) ? 'out' : ''; }
  var NOBODY = function (c) { return '<p class="muted small">' + h.nobodyUp(c) + '</p>'; };
  // players somebody was outbid on and let go: not listed under "Outbid" any more, until he bids on them again (this device's own list)
  function gone() { return U.store.get('aur_gone', {}) || {}; }
  function letGo(id, on) { var g = {}, o = gone(); (AU.v ? AU.v.lots : []).forEach(function (l) { if (o[l.id] && l.id !== id) g[l.id] = 1; }); if (on) g[id] = 1; U.store.set('aur_gone', g); AU.redraw(); }
  function line(c, L, btn, more) {
    return '<li class="' + state(c, L) + '" data-l="' + esc(L.id) + '"><span class="amy-n"><b>' + up(L) + '</b> <span class="small muted">' + (L.by === c.me ? 'you lead' : esc(h.tname(L.by))) + '</span></span><span class="amy-c">' + AU.lotClock(c, L) + '</span><b class="num">' + fm(L.bid) + '</b>' + (btn ? AU.lotBtn(c, L, AU.lotOut(c, L)) : '') + (more ? '<span class="amy-m"><button type="button" class="linkbtn small" data-bidm="' + esc(L.id) + '">Other amount</button><button type="button" class="linkbtn small" data-letgo="' + esc(L.id) + '">Let him go</button></span>' : '') + '</li>';
  }

  // ------------------------------------------------------------------ the pieces the room had no block for. Each: function (box, leaf) -> draw(c)
  var NEW = {
    // one player, big
    b: function (box, l) {
      return function (c) {
        // (on a TV only the words: nothing to press there, until the mouse is on it)
        var L = sel(c), tv = l.s === 1, B = DP.bigOne, m = B.get().m, mine = !!L && pick === L.id, top = '<div class="amy-sg' + (tv ? ' tv' : '') + '">' + B.seg(mine ? '' : L && L.off ? 'one' : B.who(c.S, AU.byTime(c.v.lots)).m) + '</div>', put = function (x) { h.paint(box, top + '<div class="amy-bw">' + x + '</div>'); };
        if (!L) { put(NOBODY(c)); return; }
        if (L.off) { moved('sel', [L.id]); put('<div class="amy-one off' + (tv ? ' tv' : '') + '"><p class="amy-ck"><b>' + (L.off.sale ? 'Sold' : 'Not up yet') + '</b></p><p class="amy-nm">' + nm(L.pid) + '</p><p class="amy-s muted">' + h.pline(L.pid) + '<br>' + esc(AU.lineSeason() + ': ' + AU.lineTxt(L.pid)) + '</p><p class="amy-s">' + offTxt(L.off) + '</p>' + (tv ? '' : '<p class="amy-b">' + (L.off.sale ? '' : offBtns(c, L.pid) + (c.me ? B.bell(L.pid, h.pn(L.pid)) : '')) + '</p>') + '</div>'); return; }
        if (L.sold) { put('<div class="amy-one"><p class="amy-s">Sold</p><p class="amy-nm">' + nm(L.pid) + '</p><p class="amy-pr"><b class="num">' + fm(L.sold.bid) + '</b></p><p>' + (L.sold.by === c.me ? '<b class="good">You won him</b>' : h.chip(L.sold.by)) + '</p></div>'); return; }
        moved('sel', [L.id]); var s = state(c, L);
        put('<div class="amy-one ' + s + (tv ? ' tv' : '') + '" data-l="' + esc(L.id) + '">' + (mine ? '<p class="amy-s muted">You tapped him · back to <button type="button" class="linkbtn" data-next="1">' + B.back(m) + '</button></p>' : tv ? '<p class="amy-s muted">' + B.word(m) + '</p>' : '') + '<p class="amy-ck">' + AU.lotClock(c, L) + '</p><p class="amy-nm">' + nm(L.pid) + '</p><p class="amy-s muted">' + h.pline(L.pid) + '<br>' + esc(AU.lineSeason() + ': ' + AU.lineTxt(L.pid)) + '</p>' +
          '<p class="amy-pr"><b class="num">' + fm(L.bid) + '</b> <span class="muted">' + h.years(A.term(c.S, L.bid)) + '</span></p><p>' + (s === 'lead' ? '<b class="good">You lead</b>' : (s === 'out' ? '<b class="bad">Outbid by</b> ' : '') + h.chip(L.by)) + '</p>' + (tv ? '' : '<p class="amy-b">' + AU.lotBtn(c, L, s === 'out') + (c.me && s !== 'lead' ? '<button type="button" class="btn" data-bidm="' + esc(L.id) + '">Another amount, a max</button>' : '') + (c.me ? B.bell(L.pid, h.pn(L.pid)) : '') + '</p>') + '</div>');
        h.fade(box);
      };
    },
    // the bid box: the room's own form, always open. Whoever types in it stays with that player
    c: function (box) {
      var on = '', d = null, of = ''; box.addEventListener('input', function () { if (on && h.lotOf(on)) pick = on; });
      box.addEventListener('focusin', function (e) { if (e.target.id === 'aur-bma' && on && h.lotOf(on)) pick = on; });
      return function (c) {
        var L = sel(c); if (of !== c.v.id) { of = c.v.id; on = ''; d = null; } if (!L) { on = ''; d = null; box.innerHTML = ''; h.paint(box, NOBODY(c)); return; }
        if (L.off) { on = ''; d = null; h.paint(box, '<h2 class="amy-h2">' + esc(h.pn(L.pid)) + '</h2><p>' + offTxt(L.off) + '</p><p class="controls">' + (L.off.sale ? '' : offBtns(c, L.pid)) + '</p>'); return; }
        if (L.id !== on) { if (L.sold) { on = L.id; d = null; h.paint(box, '<h2 class="amy-h2">' + esc(h.pn(L.pid)) + '</h2><p>' + (L.sold.by === c.me ? '<b class="good">You won him</b>' : 'Sold to ' + h.chip(L.sold.by)) + ' for ' + fm(L.sold.bid) + '.</p>'); return; } on = L.id; d = AU.bidBox(box, on); } else if (d) d();
        if (aim) { var i = aim === on && U.qs('#aur-bma', box); aim = ''; if (i && i.offsetParent) i.focus({ preventScroll: true }); }
      };
    },
    d: function (box) { return function (c) { var L = sel(c); h.paint(box, L ? '<p class="amy-who"><b>' + nm(L.pid) + '</b></p>' + (L.off && !L.off.sale ? '<p class="small muted">Not up yet, so no bids.</p>' : h.bidsHtml(L.off ? L.off.sale.id : L.id)) : NOBODY(c)); }; },
    // what needs me: the room's notices, then where I was outbid (a bid is one click), then where I lead
    e: function (box) {
      box.innerHTML = '<div id="aur-bar"></div><div class="amy-need"></div>'; var notes = AU.BLOCKS.notes(box.firstChild), b = box.lastChild;
      return function (c) {
        notes(c); if (!c.me) { h.paint(b, '<p class="small muted">Sign in as your team, and what needs you is here.</p>'); return; }
        var L = AU.byTime(c.v.lots), g = gone(), out0 = L.filter(function (l) { return AU.lotOut(c, l); }), out = out0.filter(function (l) { return !g[l.id]; }), lead = L.filter(function (l) { return l.by === c.me; }), want = L.filter(function (l) { return AU.want()[l.pid] && l.by !== c.me && out0.indexOf(l) < 0; });
        if (lead.some(function (l) { return g[l.id]; })) { lead.forEach(function (l) { delete g[l.id]; }); U.store.set('aur_gone', g); }   // (he bid on him again)
        moved('need', out.concat(want).map(function (l) { return l.id; }));
        var part = function (t, X, btn, more) { return X.length ? '<h3>' + t + ' <span class="faint">' + X.length + '</span></h3><ul class="amy-l">' + X.map(function (l) { return line(c, l, btn, more); }).join('') + '</ul>' : ''; };
        h.paint(b, (part('Outbid', out, 1, 1) || (!c.v.lots.length ? NOBODY(c) : out0.length ? '' : '<p class="small good">You\'re not outbid on anybody.</p>')) + (out0.length > out.length ? '<p class="small muted">' + (out0.length - out.length) + ' you let go · <button type="button" class="linkbtn" data-letgo="">Show</button></p>' : '') + part('On your list, no bid from you', want, 1) + part('You lead', lead)); h.fade(b);
      };
    },
    // a column for every team: what is left, who was won, who it leads on
    j: function (box, l) {
      box.classList.add('amy-cols'); box.tabIndex = 0; if (l.c) box.style.setProperty('--n', l.c);   // (the TV look: every team, nobody scrolls there)
      return function (c) {
        // (the first look has the bid buttons the builder shows. A column is a list of its own: one that shifts holds its buttons for a moment)
        var one = function (y) { return '<p class="amy-w up ' + state(c, y) + '" data-l="' + esc(y.id) + '"><b>' + up(y) + '</b><span class="small num">' + fm(y.bid) + (l.s ? '<span class="amy-t"> · leads</span>' : ' ' + AU.lotClock(c, y)) + '</span>' + (l.s ? '' : AU.lotBtn(c, y, AU.lotOut(c, y))) + '</p>'; };
        if (l.s && !l.c) box.style.setProperty('--n', c.v.teams.length); var T = c.v.teams.slice().sort(function (a, b) { return (b.t === c.me) - (a.t === c.me) || (a.name < b.name ? -1 : 1); });
        h.paint(box, T.map(function (x) {
          var won = c.v.done.filter(function (d) { return A.holder(d) === x.t && !d.ret && !d.void; }), lead = AU.byTime(c.v.lots.filter(function (y) { return y.by === x.t; })); if (!l.s) moved('j' + x.t, won.concat(lead).map(function (y) { return y.id; }));
          return '<section' + (x.t === c.me ? ' class="me"' : '') + '><h3' + h.tm(x.t) + '>' + h.badge(x.t) + ' ' + (x.t === c.me ? 'You' : esc(x.name)) + '</h3><p class="small"><b class="num' + (x.money < 0 ? ' bad' : '') + '">' + fm(x.money) + '</b> <span class="muted">' + Math.max(0, x.spotsLeft) + ' open</span></p>' +
            won.map(function (d) { return '<p class="amy-w"><b>' + nm(d.pid) + '</b><span class="small num">' + fm(d.pay) + '<span class="amy-t"> · ' + h.years(d.term) + '</span></span></p>'; }).join('') + lead.map(one).join('') + '</section>';
        }).join('')); if (!l.s) h.fade(box);
      };
    },
    // who can still put players up
    m: function (box) {
      return function (c) {
        var v = c.v, set = v.settings, why = c.me ? h.cantNom(c.S, c.me, c.now) : '', T = v.teams.slice(), turns = set.nomMode === 'turns', free = set.nomMode !== 'tokens' && !turns;
        if (!turns && !free) T.sort(function (a, b) { return (v.tok[b.t] || 0) - (v.tok[a.t] || 0) || (a.name < b.name ? -1 : 1); }); else if (turns && v.order) T = v.order.map(function (t) { return h.T(t); }).filter(Boolean);
        h.paint(box, (c.me && v.status === 'live' ? '<p>' + (why ? '<span class="small muted">' + esc(why) + '.</span>' : '<button type="button" class="btn primary sm" data-show="nominate">Put a player up</button>') + '</p>' : '') + (free ? '<p class="small muted">Every team can put players up at any time.</p>' : '<ul class="amy-l">' + T.map(function (x) {
          var n = v.tok[x.t] || 0, on = turns && v.turn && v.order[v.turn.i] === x.t; return '<li' + (x.t === c.me ? ' class="me"' : '') + '><span class="amy-n"' + h.tm(x.t) + '>' + h.badge(x.t) + ' ' + (x.t === c.me ? '<b>You</b>' : esc(x.name)) + '</span>' + (turns ? on ? '<b class="good">on the clock</b>' : '' : x.spotsLeft < 1 ? '<span class="small faint">roster full</span>' : '<b class="num' + (n ? '' : ' faint') + '">' + n + '</b>') + '</li>';
        }).join('') + '</ul>'));
      };
    },
    // the time ahead: who closes when
    r: function (box, l) {
      return function (c) {
        var v = c.v, L = AU.byTime(v.lots); if (!L.length) { h.paint(box, NOBODY(c)); return; } if (v.paused) { h.paint(box, '<p class="small muted">Paused: no clock runs, so there are no times yet.</p>'); return; }
        var slow = v.settings.openSecs >= 6 * 3600, H = [], G = {}, key = function (x) { if (!slow) { var m = Math.max(0, Math.floor((x.ends - c.now) / 6e4)); return m < 1 ? 'Within a minute' : m < 5 ? 'Within 5 minutes' : m < 60 ? 'Within the hour' : 'Later'; } var d = new Date(x.ends); d.setMinutes(0, 0, 0); return h.when(d.getTime()); };
        L.forEach(function (x) { var k = key(x); if (!G[k]) { G[k] = []; H.push(k); } G[k].push(x); });
        h.paint(box, '<div class="' + (l.s ? 'amy-day' : '') + '">' + H.map(function (k) { return '<section><h3>' + esc(k) + ' <span class="faint">' + G[k].length + '</span></h3><ul class="amy-l">' + G[k].map(function (x) { return line(c, x); }).join('') + '</ul></section>'; }).join('') + '</div>');
      };
    },
    // the roster next season, spot by spot, and season by season (auction-roster.js; the draft room has it in its roster bar)
    s: function (box) { var d = DP.nextRoster.mount(box, AU.nrOpts({ key: 'mine', fill: true, slim: function (own) { return own && has('f'); } })); return function (c) { d(c.S); }; },
    // how far along it is; for the commissioner the buttons too
    t: function (box) {
      box.innerHTML = '<div class="amy-t"></div><div class="amy-cm"></div>'; if (AU.isCm()) h.adminEvents(box);
      return function (c) {
        var v = c.v, D = v.done.filter(function (d) { return !d.ret && !d.void; }), open = v.teams.reduce(function (a, x) { return a + Math.max(0, x.spotsLeft); }, 0);
        h.paint(box.firstChild, '<div class="amy-nums">' + [[D.length, 'sold'], [v.lots.length, 'up now'], [open, 'open spots']].map(function (x) { return '<span><b class="num">' + x[0] + '</b><small>' + x[1] + '</small></span>'; }).join('') + '</div>');
        h.paint(box.lastChild, AU.isCm() ? h.controlsHtml() + (D.length ? '<p class="small"><a href="#/auction-results">Enter the sales on Fantrax</a></p>' : '') : D.length ? '<h3>Sold last</h3><ul class="amy-l">' + D.slice(-12).reverse().map(function (d) { return '<li><span class="amy-n"><b>' + nm(d.pid) + '</b> <span class="small muted">' + esc(d.by === c.me ? 'you' : h.tname(d.by)) + '</span></span><b class="num">' + fm(d.bid) + '</b></li>'; }).join('') + '</ul>' : '');
      };
    },
    x: function (box, l) { box.innerHTML = '<p class="amy-idea">' + esc(l.t || 'Your own idea') + '</p>'; return function () {}; }
  };
  // my money as large numbers (the one line is the room's own strip)
  function nums(box) { return function (c) { var x = c.me && h.T(c.me); h.paint(box, !x ? '<p class="small muted">Sign in as your team to see your money.</p>' : '<div class="amy-nums">' + [[fm(x.money), A.capsOn(c.S) && x.cap ? 'cap space' : 'left'], [Math.max(0, x.spotsLeft), 'open spots'], [x.spotsLeft < 1 ? '–' : fm(Math.max(0, x.maxNow)), 'most on one player'], [c.v.lots.filter(function (l) { return l.by === c.me; }).length, 'you lead'], [c.v.lots.filter(function (l) { return AU.lotOut(c, l); }).length, 'outbid']].map(function (y) { return '<span><b class="num">' + y[0] + '</b><small>' + y[1] + '</small></span>'; }).join('') + '</div>'); }; }
  function has(p) { return P.leaves(tree).some(function (l) { return l.p === p; }); }

  // ------------------------------------------------------------------ the layout itself
  DP.myRoom = {
    reads: function (x) { var t = P.read(x.l, R.PIECES, String(x.n || '').split('~')); return !!t && P.leaves(t).some(function (l) { return l.p !== '_'; }); },
    make: function (body, put, x) {
      AU = DP.AU; A = window.DPA; h = AU.h; fm = A.fmtM; el = body; dr = null; was = {}; css();
      var q = x.q || {}, own = x.own || (q.layout === 'mine' && q.l ? { l: q.l, n: q.n } : x.desk.mine || {}); tree = P.read(own.l, R.PIECES, String(own.n || '').split('~'));
      if (tree) P.leaves(tree).forEach(function (l) { if (l.p === '_') tree = P.take(tree, l.i); });   // (an empty place is a place to build on, not a hole in the room)
      if (!tree) { tree = P.read('R316C250k050g057C308f066a0w626R250p050q027s0', R.PIECES); if (own.l) U.toast('That layout can\'t be read: this is the one to start from', 4000); }
      body.innerHTML = '<div class="amy">' + (has('e') ? '' : '<div class="amy-top" id="aur-bar"></div>') + '<div class="amy-bd"></div></div>';
      var bd = U.qs('.amy-bd', body), top = U.qs('.amy-top', body), El = {}, topH = 0; if (top) put('notes', top); body.firstChild.classList.toggle('amy-nostrip', has('f') || !has('e'));   // (but a practice auction that stopped while nobody was here has its "Go on" in that line, and one where your roster is full its "Start a new one")
      P.leaves(tree).forEach(function (l) {
        var K = R.PIECES[l.p], s = document.createElement('section'), name = l.t || K.name, bare = K.bare; s.className = 'amy-i amy-' + l.p + (l.s ? ' amy-s' + l.s : '') + (bare ? ' bare' : ''); s.dataset.p = l.p; s.setAttribute('aria-label', name);
        s.innerHTML = (bare ? '' : '<h2 class="amy-hd">' + esc(name) + '</h2>') + '<div class="adr-p' + (OLD[l.p] ? ' adr-p-' + OLD[l.p] : '') + '"></div>'; bd.appendChild(s); El[l.i] = s; var b = s.lastChild;
        if (l.p === 'a') { b.className = 'adr-m-lots'; if (l.c) s.style.setProperty('--n', l.c); s.classList.toggle('across', !!l.c); }
        if (l.p === 'k') b.id = 'aur-nom'; if (l.p === 'q') b.id = 'aur-feed';
        if (l.p === 'f' && l.s) x.each(nums(b)); else if (OLD[l.p]) { if (l.p === 'f') b.className = 'adr-strip'; put(OLD[l.p], b, l.p === 'a' && l.s > 2 ? { all: true } : l.p === 'h' && has('s') ? { view: 'list' } : undefined); } else x.each(NEW[l.p](b, l));
      });
      // (nobody else notices a price that changed when the players' cards aren't there)
      if (!has('a')) x.each(function (c) { if (!dr || dr.k !== 'lots') h.guard(c.S, c.v.lots.map(function (l) { return [l, 0]; })); });
      // (a drawer begins under the top bar, which can be two lines high)
      function barH() { var t = U.qs('.adr-top', body.parentNode).offsetHeight; if (t !== topH) { topH = t; body.parentNode.style.setProperty('--amy-top', t + 'px'); } }
      function lay() {
        barH(); var w = bd.clientWidth, hh = bd.clientHeight; if (was.high && Math.abs(hh - was.high) > 8) hold(); was.high = hh; var O = P.place(tree, w, hh, 8, function (l) { var m = R.PIECES[l.p].min; return typeof m === 'function' ? m(l) : m; }); Object.keys(El).forEach(function (i) { var r = O.L[i]; El[i].style.cssText = (El[i].style.getPropertyValue('--n') ? '--n:' + El[i].style.getPropertyValue('--n') + ';' : '') + 'left:' + r.x + 'px;top:' + r.y + 'px;width:' + r.w + 'px;height:' + r.h + 'px'; });
      }
      lay(); if (window.ResizeObserver) new ResizeObserver(function () { if (bd.isConnected) lay(); }).observe(bd); else window.addEventListener('resize', function f() { if (!bd.isConnected) window.removeEventListener('resize', f); else lay(); });
      // a click on a player is about him in the big card, the bid box and "Bids on him"; without them it opens his window, as in the draft room
      body.addEventListener('click', function (e) {
        // (who stands on the big card, chosen: he may be bid on at once, he didn't come there by himself)
        var set = function () { pick = ''; at.gone = 0; var w = DP.bigOne.who(AU.state(), AU.byTime(AU.v.lots)); at.mine = (w.lot || {}).id || '-' + w.pid; AU.redraw(); };
        if (e.target.closest('[data-next]')) { set(); return; }
        var bg = e.target.closest('[data-big]'); if (bg) { e.stopPropagation(); DP.bigOne.press(bg, { S: function () { return AU.state(); }, stars: AU.want, done: set }); return; }
        var lg = e.target.closest('[data-letgo]'); if (lg) { var gid = lg.dataset.letgo, gl = h.lotOf(gid); e.stopPropagation(); if (!gid) { U.store.set('aur_gone', {}); AU.redraw(); } else { letGo(gid, true); U.undo('You let ' + (gl ? h.pn(gl.pid) : 'him') + ' go', function () { letGo(gid, false); }); } return; }
        var n = e.target.closest('[data-pick]'); if (n) { e.stopPropagation(); him(n.dataset.pick); return; }
        var b = e.target.closest('[data-bidm]'), k = e.target.closest('[data-l]'), id = b ? b.dataset.bidm : k && !e.target.closest('button, a, input, select, form, [data-tm]') ? k.dataset.l : ''; if (!id) return;
        if (b ? !has('c') : !(has('b') || has('c') || has('d'))) { if (!b && !k.classList.contains('adr-lot')) h.bidModal(id); return; }
        e.stopPropagation(); him(id);
      }, true);
      // what the rest of the room asks for by name: the piece if it's here, a drawer with it if not
      x.areas.push({ names: ['chat'], on: function () { return has('p') || !!dr && dr.k === 'chat'; }, show: show });
      x.each(function (c) { barH(); if (dr) { dr.d(c); land(); } });
      // (a piece drawn now is up to a second ahead of one that didn't change: every clock of a player says the same)
      x.each(function () { var n = AU.now(); U.qsa('.aur-clk[data-ends]', body).forEach(function (e) { h.setTxt(e, h.left(e.dataset.ends - n)); }); });
    },
    // the line in the last ten seconds (pages-auctionnight.js): is he on the screen with a button of his own; and its "Show"
    sees: function (id) {
      return U.qsa('.amy-one, .amy-need li, .amy-cols .up', el).some(function (e) { if (e.dataset.l !== id) return false; var r = e.getBoundingClientRect(), w = e.closest('.adr-p').getBoundingClientRect(); return r.height > 0 && r.top >= w.top - 20 && r.bottom <= w.bottom + 20 && r.left >= w.left - 20 && r.right <= w.right + 20; });
    },
    go: function (id) { if (has('a') && !(has('b') || has('c') || has('d'))) return false; him(id); return true; },
    // a team's name was clicked: the roster next season shows it, where that is the only roster in the room
    team: function (t) { if (!tree || has('h') || !has('s')) return false; DP.nextRoster.show('mine', t); return show('roster'); },
    // in the top bar: what this layout leaves out
    top: function (c) {
      if (!tree) return ''; return ASK.map(function (a) { if (has(a[1]) || a[0] === 'roster' && has('s') || (!c.me && a[0] === 'nominate')) return ''; var n = a[0] === 'chat' && !(dr && dr.k === 'chat') ? h.chatNew(c.v, '') : '', o = a[0] === 'lots' ? c.v.lots.filter(function (l) { return AU.lotOut(c, l); }).length : 0; return '<button type="button" class="btn sm" data-show="' + a[0] + '" aria-expanded="' + !!(dr && dr.k === a[0]) + '">' + a[2] + (n ? ' <b class="adr-n">' + n + '<span class="sr-only"> new</span></b>' : '') + (o ? ' <b class="bad">' + o + ' outbid</b>' : '') + '</button>'; }).join('');
    }
  };
  // it is about him now: in the pieces that show one player, or else in his window
  // (ready to type: once the bid box is about him, see there. In a busy room the drawing waits a moment, and the box that got the
  // keyboard right away was still the one of the player before: an amount typed there was a bid on somebody else)
  function him(id) { if (!(has('b') || has('c') || has('d'))) { h.bidModal(id); return; } AU.tapped = id; aim = h.lotOf(id) ? id : ''; choose(id); }
  function show(k) {
    var a = ASK.filter(function (y) { return y[0] === k; })[0], s = a && U.qs('.amy-i[data-p="' + a[1] + '"]', el); if (!a) return false;
    if (!s && k === 'roster') s = U.qs('.amy-i[data-p=s]', el);
    if (s) { s.classList.remove('amy-fl'); void s.offsetWidth; s.classList.add('amy-fl'); AU.redraw(); return true; }
    if (dr) { var same = dr.k === k; shut(k !== 'roster' && same); if (same && k !== 'roster') return true; }
    var root = el.closest('.adr'), b = document.createElement('aside'), by = document.activeElement; b.className = 'adr-cm amy-dr'; b.setAttribute('role', 'dialog'); b.setAttribute('aria-label', a[2]);
    b.innerHTML = '<div class="adr-ch"><h2 tabindex="-1">' + a[2] + '</h2><button type="button" class="btn sm" data-drx="1" aria-label="Close">✕</button></div><div class="adr-p adr-p-' + k + '"' + (k === 'nominate' ? ' id="aur-nom"' : '') + '></div>'; root.appendChild(b); if (k === 'lots') { b.lastChild.className = 'adr-p adr-m-lots'; AU.lotSig = null; b.addEventListener('click', function (e) { var c = e.target.closest('.adr-lot[data-l]'), n = e.target.closest('.adr-nm [data-bidm]'); if (c && (n || !e.target.closest('button, a, [data-tm]')) && (has('b') || has('c') || has('d'))) { e.stopPropagation(); shut(); him(c.dataset.l); } }, true); }   // (whoever was picked there is in the big card and the bid box, which the drawer covers)
    dr = { k: k, el: b, by: by, d: AU.BLOCKS[k](b.lastChild) };
    b.addEventListener('click', function (e) { if (e.target.closest('[data-drx]')) shut(true); }); b.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); shut(true); } });
    U.qs('h2', b).focus(); AU.redraw(); return true;
  }
  // (the keyboard goes to the first thing to do in it, once that is there: in a busy room the drawing waits, and what was typed was lost)
  function land() {
    var k = dr.k, f = !dr.at && U.qs(k === 'chat' ? '.aur-chat input' : k === 'nominate' ? '#aur-q' : k === 'lots' ? '#aur-lots' : 'select', dr.el); if (!f) return;
    dr.at = 1; if (document.activeElement === U.qs('h2', dr.el) || document.activeElement === document.body) f.focus();
  }
  function shut(back) { if (!dr) return; var o = dr; dr = null; o.el.remove(); if (o.k === 'lots') AU.lotSig = null; AU.redraw(); if (back) { var b = U.qs('.adr-top [data-show="' + o.k + '"]') || o.by; if (b && b.isConnected) b.focus(); } }

  function css() {
    if (document.getElementById('amy-css')) return; var s = document.createElement('style'); s.id = 'amy-css'; s.textContent =
      '.amy{height:100%;display:flex;flex-direction:column;gap:6px;padding:8px 10px}.amy-top{flex:none}.amy-top:not(:has(.adr-nl:not([hidden]),.adr-notes:not([hidden]),#aur-turn>*,.aur-awayl,.aur-again)){display:none}.amy-nostrip #aur-bar .adr-strip:not(:has(.aur-awayl,.aur-again)),.amy:has(.amy-f:not(.amy-s1)) #aur-bar .adr-strip{display:none}.amy-bd{position:relative;flex:1;min-height:0}' +
      '.amy-i{position:absolute;display:flex;flex-direction:column;background:var(--card);border:1px solid var(--line2);border-radius:var(--r-lg);overflow:hidden;box-sizing:border-box}.amy-hd{flex:none;margin:0;padding:5px 10px 4px;font-size:var(--fs-sm);font-weight:600;color:var(--ink2);border-bottom:1px solid var(--line2)}.amy-i>.adr-p{flex:1;min-height:0;height:auto}.amy-i>.adr-p>h2{display:none}.amy-i>.adr-p>.amy-h2{display:block}' +
      '.amy-i.amy-a{background:none;border:0;overflow:visible}.amy-a .amy-hd{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);padding:0;border:0}.amy-i.amy-f{justify-content:center}.amy-i.amy-f:not(.amy-s1){background:none;border:0}.amy-f .adr-strip .aur-me{min-height:44px}.amy-fl{animation:amy-fl 1.2s}@keyframes amy-fl{0%,60%{box-shadow:0 0 0 3px var(--accent)}}' +
      '.amy-a .adr-grid{grid-template-columns:repeat(auto-fill,minmax(7.7rem,1fr))}.amy-a.across .adr-grid{grid-template-columns:repeat(auto-fill,minmax(max(6.7rem,calc((100% - 6px * (var(--n) - 1)) / var(--n))),1fr))}' +
      // (narrow places: smaller letters on the cards, the roster's numbers and the money table)
      '.amy-a:not(.amy-s1,.amy-s2) .adr-lot{container-type:inline-size}@container (max-width:118px){.amy .adr-l1{gap:2px;letter-spacing:-.02em}.amy .adr-l1 .aur-clk{font-size:var(--fs-xs)}.amy .adr-nm{font-size:13px}.amy .adr-pr .aur-bid{font-size:var(--fs-lg)}}@container (max-width:95px){.amy .adr-l1{flex-wrap:wrap}.amy .adr-pr span{display:none}}' +
      '.amy :is(.adr-p-roster,.adr-p-money){container-type:inline-size}@container (max-width:225px){.adr .adr-big p{padding:4px}.adr .adr-big b{font-size:12px;letter-spacing:-.03em}.adr-mt td,.adr-mt thead th{font-size:12px;letter-spacing:-.02em}.adr-mt tr>:nth-child(4):not([scope=rowgroup]){display:none}}' +
      // the players as lines: a list, or the same without gaps
      '.amy-a:is(.amy-s1,.amy-s2) .adr-grid{grid-template-columns:minmax(0,1fr);gap:4px}.amy-a:is(.amy-s1,.amy-s2) .adr-lot{display:grid;grid-template-columns:8.8em minmax(0,1.5fr) minmax(0,1fr) 7.4em 8em;align-items:center;gap:0 10px;padding:3px 8px}.amy-a:is(.amy-s1,.amy-s2) :is(.adr-l1,.adr-nm,.adr-who1,.adr-pr){grid-row:1;min-height:0;margin:0}.amy-a:is(.amy-s1,.amy-s2) .adr-l1{grid-column:1;flex-direction:row-reverse;justify-content:space-between}.amy-a:is(.amy-s1,.amy-s2) .adr-nm{grid-column:2}.amy-a:is(.amy-s1,.amy-s2) .adr-who1{grid-column:3}.amy-a:is(.amy-s1,.amy-s2) .adr-pr{grid-column:4}.amy-a:is(.amy-s1,.amy-s2) .adr-pr .aur-bid{font-size:var(--fs-md)}.amy-a:is(.amy-s1,.amy-s2) .adr-lot>:is(.btn,.adr-no){grid-column:5;grid-row:1;margin:0;min-height:28px;padding:2px 6px}.amy-s2 .adr-grid.aur-lots{gap:0}.amy-s2 .adr-lot{border-radius:0;border-width:0 0 1px 3px}' +
      '.amy-a{container-type:inline-size}@container (max-width:600px){.amy-a:is(.amy-s1,.amy-s2) .adr-lot{grid-template-columns:8.8em minmax(0,1fr) auto 7.4em;gap:0 6px}.amy-a:is(.amy-s1,.amy-s2) .adr-nm{grid-column:2/4}.amy-a:is(.amy-s1,.amy-s2) .adr-l1{grid-row:1}.amy-a:is(.amy-s1,.amy-s2) .adr-who1{grid-row:2;grid-column:1/3}.amy-a:is(.amy-s1,.amy-s2) .adr-pr{grid-row:2;grid-column:3}.amy-a:is(.amy-s1,.amy-s2) .adr-lot>:is(.btn,.adr-no){grid-column:4;grid-row:1/3}}' +
      // the TV look: no buttons, and only whole cards (rows share the height, and in a team's column what doesn't fit goes into a line beside it, out of sight): nobody scrolls there
      '.amy-s4.amy-a :is(.adr-f,.adr-more,.adr-lot>.btn,.adr-lot>.adr-no){display:none}.amy-s4.amy-a :is(.adr-m-lots,#aur-lots){height:100%;min-height:0;box-sizing:border-box;overflow:hidden}.amy-s4.amy-a .adr-grid{height:100%;box-sizing:border-box;grid-template-rows:repeat(auto-fill,minmax(7.4rem,1fr));grid-auto-rows:0;row-gap:0;overflow:hidden;padding-bottom:0}.amy-s4.amy-a .adr-lot{overflow:hidden;margin-bottom:6px}.amy-j.amy-s1>.amy-cols{--min:62px;--gap:5px;gap:5px}.amy-j.amy-s1>.amy-cols{grid-template-rows:minmax(0,1fr)}.amy-j.amy-s1 .amy-cols section{padding:4px;max-height:100%;box-sizing:border-box;overflow:hidden;display:flex;flex-flow:column wrap;align-content:flex-start;column-gap:12px}.amy-j.amy-s1 .amy-cols section>*{width:100%;box-sizing:border-box}.amy-j.amy-s1 .amy-w{padding:2px 4px}' +
      // one line of cards, to the side
      '.amy-s3.amy-a :is(.adr-f,.adr-more){display:none}.amy-s3.amy-a .adr-grid{grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:minmax(8.4rem,calc((100% - 30px) / 6))}.amy-s3.amy-a.across .adr-grid{grid-auto-columns:minmax(6.7rem,calc((100% - 6px * (var(--n) - 1)) / var(--n)))}.amy-s3.amy-a .adr-scroll{overflow:auto hidden}' +
      '.amy .amy-l{list-style:none;margin:0;padding:0}.amy-l li{display:flex;align-items:center;gap:4px 8px;padding:3px 0 3px 7px;border-left:3px solid transparent;border-bottom:1px solid var(--line2);font-size:var(--fs-sm)}.amy-l li[data-l]{cursor:pointer}.amy-l .lead{border-left-color:var(--good)}.amy-l .out{border-left-color:var(--bad)}.amy-l .me{border-left-color:var(--accent)}.amy-n{flex:1;min-width:0;overflow-wrap:anywhere}.amy-c{flex:none}.amy-l li:has(.amy-m){flex-wrap:wrap}.amy-l .amy-m{flex:0 0 100%;display:flex;gap:14px;margin-top:-2px}.amy-l .btn{flex:none;min-height:28px;padding:2px 8px;font-size:var(--fs-sm)}.amy-e .aur-note{position:static}.amy-need h3:first-child{margin-top:4px}' +
      // the big card grows with its place
      '.amy-b>.adr-p{display:flex;flex-direction:column;padding:5px 10px 3px}.amy-bw{flex:1;min-height:0;container-type:size;display:grid;align-content:center;align-content:safe center}.amy-sg{flex:none;text-align:center}.amy-b>.adr-p:has(.amy-sg.tv){position:relative}.amy-sg.tv{position:absolute;z-index:1;inset:4px 10px auto;opacity:0}.amy-b:hover .amy-sg.tv,.amy-sg.tv:focus-within{opacity:1;background:var(--card)}.amy-one.off .amy-ck{font-size:1.5em;color:var(--muted)}@container (max-width:280px){.amy-one .big-bt{display:none}.amy-one .amy-b>[data-bidm]:not(:first-child){order:1}.amy-one .amy-b{gap:4px 6px;padding-top:0}}@container (max-width:280px) and (max-height:230px){.amy-one .amy-ck+.amy-nm+.amy-s{display:none}}.amy-one{text-align:center;font-size:clamp(12px,min(6.2cqh,5cqw),30px)}.amy .amy-one p{margin:0 0 .15em;line-height:1.2}.amy .amy-one .amy-s{font-size:max(12px,.8em)}.amy-one .amy-ck .aur-clk{font-size:2.1em;font-weight:700}.amy-one .amy-nm{font-size:1.6em;font-weight:700;line-height:1.05}.amy-one .amy-pr b{font-size:1.8em}.amy-one .amy-b{display:flex;gap:6px 8px;justify-content:center;flex-wrap:wrap;padding-top:.3em}.amy-one .amy-b .btn{font-size:max(13px,.85em);min-height:34px;padding-block:3px}.amy-one.tv{font-size:clamp(12px,min(8cqh,6cqw),60px)}@container (min-aspect-ratio:5/2){.amy-one{display:grid;grid-template-columns:1fr 1fr;column-gap:1.5em;align-items:center;font-size:clamp(12px,min(10.4cqh,3cqw),30px)}.amy-one.tv{font-size:clamp(12px,min(13cqh,3.6cqw),60px)}.amy-one>*{grid-column:1}.amy-one>.amy-ck{grid-column:2;grid-row:1/3}.amy-one>.amy-pr{grid-column:2;grid-row:3}.amy-one>.amy-pr+p{grid-column:2;grid-row:4}.amy-one>.amy-b{grid-column:1/-1}}' +
      '.amy-c .aur-bidm h2{font-size:var(--fs-md);display:block;padding:0}.amy-c .aur-bidm .aur-bmp{font-size:var(--fs-xs);margin:0 0 2px}.amy-c .aur-bidm #aur-bmt p{margin:2px 0 6px}.amy-c .aur-bidm #aur-bma{min-height:36px;font-size:1.1rem;width:100%}.amy-c .aur-bmb .btn{min-height:36px;padding:3px 6px}.amy-c .aur-bidm .aur-hint{min-height:0;margin-top:5px}.amy-c .aur-bmw{margin:4px 0;font-size:var(--fs-xs)}.amy-d .aur-bmhl{max-height:none}.amy-d h3{display:none}' +
      '.amy-j>.amy-cols{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(118px,1fr);gap:8px;overflow:auto}.amy-j>.amy-cols[style]{grid-auto-columns:max(var(--min,84px),calc((100% - var(--gap,8px) * (var(--n) - 1)) / var(--n)))}.amy-cols section{container-type:inline-size;min-width:0;border:1px solid var(--line2);border-radius:var(--r-md);padding:5px 7px;align-self:start;overflow-wrap:anywhere}.amy-cols .me{border-color:var(--accent)}.amy .amy-cols h3{margin:0 0 2px;line-height:1.2}.amy .amy-w{margin:4px 0 0;padding:3px 6px;border-radius:var(--r-sm);background:var(--card2);line-height:1.2}.amy-w>span{display:block;text-align:left}@container (max-width:102px){.amy .amy-w .amy-t{display:none}.amy .amy-cols h3{font-size:var(--fs-sm);letter-spacing:-.02em}.amy .amy-cols p{font-size:var(--fs-xs);letter-spacing:-.02em}}.amy .amy-w.up{background:none;outline:1px dashed var(--line);cursor:pointer}.amy .amy-w.up.out{outline-color:var(--bad)}.amy .amy-w.up.lead{outline-color:var(--good)}.amy-w .aur-clk{font-size:var(--fs-xs)}.amy-w .btn{width:100%;min-height:28px;margin-top:3px;padding:2px;font-size:var(--fs-sm);justify-content:center}@container (max-width:102px){.amy .amy-w{padding:3px}.amy .amy-w .btn{font-size:var(--fs-xs);letter-spacing:-.02em}}' +
      '.amy-day{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(210px,1fr);gap:12px}.amy-i.amy-s>.adr-p{container-type:size}' +
      '.amy-nums{display:flex;flex-wrap:wrap;gap:4px 22px}.amy-nums b{display:block;font-size:var(--fs-xl);line-height:1.15;text-align:left}.amy-nums small{color:var(--muted);font-size:var(--fs-xs)}.amy .amy-idea{display:grid;place-items:center;height:100%;margin:0;text-align:center;font-weight:700;color:var(--muted);overflow-wrap:anywhere}.amy .adr-p-money .adr-mt{max-width:520px}' +
      // (what the layout leaves out takes the place of the links to the other pages, which are in the menu then)
      '@media (max-width:1535px){.adr:is([data-layout=mine],[data-layout=league]) .adr-top:has([data-show]+[data-show]) .adr-links{display:none}.adr:is([data-layout=mine],[data-layout=league]) .adr-top:has([data-show]+[data-show]) .adr-l2{display:block}}.adr:is([data-layout=mine],[data-layout=league]) .adr-top{flex-wrap:wrap}.adr:is([data-layout=mine],[data-layout=league]) .adr-stt{flex:1 1 440px}.adr:is([data-layout=mine],[data-layout=league]) .adr-tb{margin-left:auto}.adr:is([data-layout=mine],[data-layout=league])>.adr-cm{top:var(--amy-top,42px)}.adr-cm.amy-dr{width:min(380px,100%)}.amy-dr .adr-p{flex:1;min-height:0;height:auto}.amy-dr .adr-p>h2{display:none}.amy-dr .adr-f{flex-wrap:wrap}.amy-dr .adr-f>:is(div,#adr-q){flex:1 1 100%}';
    document.head.appendChild(s);
  }
})();
