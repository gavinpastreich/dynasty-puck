/* The auction room on a laptop or a larger screen: three columns that fill the window and scroll by themselves, so nothing pushes
   anything else out of view (docs/AUCTION_ROOM.md "The room's layouts"). The blocks (AU.BLOCKS) each fill one box and keep it up to date; the
   table AU.LAYOUTS says which block stands where. A phone has its own arrangement (phoneRoom in pages-auctionroom.js) */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, A = window.DPA, AU = DP.AU, h = AU.h, fm = A.fmtM, BLOCKS = AU.BLOCKS;

  // ------------------------------------------------------------------ which block stands where
  // left, right: the bars beside the players; mid: above and around them, in this order; foot: the strip under them. More than one block in a
  // bar or the strip: tabs. Another layout is another line here: { name, left, mid, foot, right }, or { name, make: function (box, put) } that
  // builds its own frame in box and calls put('lots', someBox) for each block it wants. Shown when the address says ?layout=<key> or the
  // room's menu was set to it on this device. mine: what somebody put together in "Build your room" (#/try-rooms; pages-auctionmine.js, which
  // comes with that page's code), there once a layout was sent here, or in a link (?layout=mine&l=CODE). league: such a layout as everybody's
  // ("auctionLayout" in config/league.json, DP.leagueRoom): the room opens in it for whoever hasn't picked another one. A code nobody can read
  // is as good as none: the draft room
  AU.LAYOUTS = {
    league: { name: 'The league\'s room', has: function () { var x = DP.leagueRoom(); return !!x && (!DP.myRoom || DP.myRoom.reads(x)); }, make: function (box, put, X) { X.own = DP.leagueRoom(); DP.myRoom.make(box, put, X); }, top: function (c) { return DP.myRoom.top(c); }, menu: function () { var x = DP.leagueRoom(); return '<a href="' + U.hash('try-rooms', null, { l: x.l, n: x.n || undefined }) + '">Change it for yourself</a>'; } },
    draft: { name: 'Draft room', left: ['nominate', 'mylist'], mid: ['notes', 'lots'], foot: ['activity', 'chat', 'sold'], right: ['roster', 'money'] },
    mine: { name: 'The one I built', has: function (q) { return !!((q && q.layout === 'mine' && q.l) || desk.mine); }, make: function (box, put, X) { DP.myRoom.make(box, put, X); }, top: function (c) { return DP.myRoom.top(c); }, menu: function (q) { var l = q && q.layout === 'mine' && q.l ? q : (desk.mine || {}).link ? desk.mine : null; return '<a href="' + (l ? U.hash('try-rooms', null, { l: l.l, n: l.n || undefined }) : '#/try-rooms') + '">Change my layout</a>'; } }   // (link: it came with a link and isn't kept as mine there: that page would open with another one)
  };
  var TAB = { nominate: 'Nominate', mylist: 'Queue & list', roster: 'Roster', money: 'All teams', activity: 'Activity', chat: 'Chat', sold: 'Sold', lots: 'Up for bids' };
  var ID = { nominate: 'aur-nom', mylist: 'adr-list', roster: 'adr-ros', money: 'adr-mon', activity: 'aur-feed', chat: 'adr-chat', sold: 'aur-done', lots: 'adr-up', notes: 'aur-bar' };
  var AREA = { left: 'Nominate', right: 'Rosters', foot: 'Activity and chat', side: 'Nominate and rosters' };

  // what this device keeps of the room: { layout, left, right, foot, side: the tab shown, leftf, rightf, footf, sidef: folded, footh: the strip's height }
  var KEY = 'aur_desk', desk = U.store.get(KEY, null) || {};
  // (into what is kept by now: a tab open since before, where a bar was folded, threw away the layout another one had sent from the builder)
  function keep(k, x) { desk[k] = x; var o = Object.assign({}, desk, U.store.get(KEY, {})); o[k] = x; U.store.set(KEY, o); }
  AU.deskKeep = keep;
  function can(k, q) { var l = AU.LAYOUTS[k]; return !!l && (!l.has || l.has(q) && !!DP.myRoom); }   // (its code couldn't be fetched: the draft room)
  function layoutKey(q) { return q && can(q.layout, q) ? q.layout : can(desk.layout, q) ? desk.layout : can('league', q) ? 'league' : 'draft'; }

  // ------------------------------------------------------------------ my own line, and what has to be known now
  // the strip never moves. What there is to know stands under it on one line: a single short notice as it is, more of them as "2 notices: the
  // first one", which opens (and stays as it was left on this device). Somebody's turn to nominate and a pause (.aur-pz) always stand there
  BLOCKS.strip = function (box) { return function () { var P = h.barParts(); h.paint(box, P.me || '<div class="adr-who">' + (AU.me().c ? '<b>Commissioner</b>, without a team. To bid as well, <a href="#/auction-setup">sign in as your team</a> and unlock the tools there.' : P.low) + '</div>'); }; };
  BLOCKS.notes = function (box) {
    box.innerHTML = '<div class="adr-strip"></div><div id="aur-turn"></div><button type="button" class="adr-nl" aria-controls="adr-nts" hidden></button><div class="adr-notes" id="adr-nts"><div class="adr-n1"></div><div class="adr-n2"></div><div id="aur-since"></div><div id="aur-alhint"></div><div id="aur-try"></div></div>';
    var q = function (s) { return U.qs(s, box); }, strip = BLOCKS.strip(q('.adr-strip')), turn = BLOCKS.turn(q('#aur-turn')), since = BLOCKS.since(q('#aur-since')), al = BLOCKS.alerts(q('#aur-alhint'));
    var line = q('.adr-nl'), all = q('.adr-notes'), RANK = { bad: 4, 'aur-ann': 3, warn: 2, 'aur-try': 1 };   // (what the commissioner says before what can wait)
    // (of the things to try, the first one that's still to do)
    var said = function (e) { var x = e.cloneNode(true); U.qsa('li input[checked]', x).forEach(function (b) { b.closest('li').remove(); }); U.qsa('button, input, select, .sr-only, li:not(:first-child), ul ~ p', x).forEach(function (b) { b.remove(); }); U.qsa('span + ul', x).forEach(function (u) { u.before(': '); }); U.qsa('summary, li, p, div', x).forEach(function (b) { b.append(b.tagName === 'SUMMARY' ? ': ' : ' '); }); return x.textContent.replace(/\s+/g, ' ').trim(); };
    var rank = function (e) { return Object.keys(RANK).reduce(function (n, k) { return Math.max(n, e.classList.contains(k) ? RANK[k] : 0); }, 0); };
    function sum() {
      var L = U.qsa('.adr-notes > div > *', box).filter(function (e) { return e.textContent.trim() && !e.hidden && !e.classList.contains('aur-pz'); }).map(function (e) { return { x: said(e), k: rank(e) }; }).sort(function (a, b) { return b.k - a.k; });
      var own = !L.length || (L.length === 1 && L[0].x.length < 105), open = own || !!desk.notes;   // (one short one needs no line for it)
      all.classList.toggle('one', own); all.classList.toggle('shut', !open); all.hidden = !U.qs('.aur-pz', all) && (!L.length || !open); line.hidden = own; if (own) return;
      line.className = 'adr-nl' + (L[0].k ? L[0].k > 3 ? ' bad' : ' warn' : ''); line.setAttribute('aria-expanded', String(open));
      h.paint(line, '<b>' + h.plural(L.length, 'notice') + '</b><span>' + (open ? '' : esc(L.map(function (x) { return x.x; }).join(' · '))) + '</span><i aria-hidden="true">' + (open ? 'Close ▴' : 'Open ▾') + '</i>');
    }
    line.addEventListener('click', function () { keep('notes', desk.notes ? 0 : 1); sum(); });
    return function (c) {
      var P = h.barParts(); strip(c); turn(c); h.paint(q('.adr-n1'), P.top); h.paint(q('.adr-n2'), P.me ? P.low : ''); since(c); al(c);
      if (AU.tryHtml) h.paint(q('#aur-try'), AU.tryHtml(c.v)); sum();
    };
  };

  // ------------------------------------------------------------------ the players up, six across
  // one player: who he is, his clock, the price and its years, who has it, and one button. Everything else (another amount, a private max, every bid)
  // is a click on the card away. Green: you have the high bid; red: you were outbid
  function mini(c, L, gone) {
    var S = c.S, me = c.me, p = AU.pool[L.pid] || { n: L.pid }, id = esc(L.id), pos = '<span class="adr-pos">' + (AU.want()[L.pid] ? '<span class="adr-st" title="On your list">★</span>' : '') + esc([p.pos, p.nhl].filter(Boolean).join(' · ')) + '</span>';
    var who = function (t, w) { return '<div class="adr-who1"' + h.tm(t) + '>' + h.badge(t) + ' <span class="adr-tn" title="' + esc(h.tname(t)) + '">' + w + '</span></div>'; };
    if (gone) return '<div class="aur-lot adr-lot gone"><div class="adr-l1">' + pos + '</div><div class="adr-nm">' + esc(p.n) + '</div><div class="adr-pr"><b class="aur-bid">' + (gone.by ? fm(gone.bid) : '–') + '</b></div>' + (gone.by ? who(gone.by, 'Sold') : '<div class="adr-who1">Taken down</div>') + '</div>';
    var out = isOut(c, L), lead = L.by === me;
    var o = '<div class="aur-lot adr-lot' + (lead ? ' lead' : out ? ' out' : '') + '" data-l="' + id + '"><div class="adr-l1">' + pos + clock(c, L) + '</div>' +
      '<div class="adr-nm" role="heading" aria-level="3"><button type="button" data-bidm="' + id + '" title="' + esc(p.n) + ': every bid' + (me ? ', another amount, a max' : '') + '">' + esc(p.n) + '</button></div>' +
      '<div class="adr-pr"><b class="aur-bid">' + fm(L.bid) + '</b> <span>' + h.years(A.term(S, L.bid)) + '</span></div>' + who(L.by, lead ? 'You lead' : out ? 'Outbid' : esc(h.tname(L.by)));
    return o + button(c, L, out) + '</div>';
  }
  function isOut(c, L) { return !!c.me && L.by !== c.me && AU.FILT.out(L, c); }
  function closed(c, L) { return !c.v.paused && L.ends <= c.now; }
  function clock(c, L) { var v = c.v, night = v.status === 'live' && A.asleep(v.settings, c.now); return closed(c, L) ? '<span class="aur-clk now">closing…</span>' : h.clk(L.ends, v.paused || v.status !== 'live', night && A.wakeAt(v.settings, c.now)); }
  // the one button on a player: the next bid, or a max where you lead already
  function button(c, L, out) {
    var v = c.v, S = c.S, me = c.me, p = AU.pool[L.pid] || { n: L.pid }, id = esc(L.id); if (!me || v.status !== 'live' || closed(c, L)) return '';
    var mx = h.myMax(v, L, me); if (L.by === me) return '<button type="button" class="btn adr-mx" data-bidm="' + id + '" aria-label="' + (mx ? 'Your max, ' + fm(mx) + ', on ' : 'Set a max on ') + esc(p.n) + '">' + (mx ? 'Max ' + fm(mx) : 'Set a max') + '</button>';
    if (A.room(S, me).spotsLeft < 1) return '<span class="adr-no">Roster full</span>';
    var next = A.nextBid(S, L), shut = h.shutTxt(v, c.now), can = !shut && A.capFor(S, me, L.pid) >= next, plan = AU.planLine ? AU.planLine(S, L) : '', after = plan.indexOf('aur-gpc bad') < 0 && (out || !!plan || !!AU.want()[L.pid]);
    return '<button type="button" class="btn ' + (after ? 'primary ' : '') + 'aur-quick" data-quick="' + id + '" data-amt="' + next + '"' + (can ? '' : ' disabled title="' + esc(shut || h.capText(S, me, L.pid)) + '"') + ' aria-label="Bid ' + fm(next) + ' on ' + esc(p.n) + '">Bid ' + fm(next) + '</button>';
  }
  AU.miniCard = mini; AU.lotBtn = button; AU.lotClock = clock; AU.lotOut = isOut; AU.byTime = byTime;
  function byTime(L) { return L.slice().sort(function (a, b) { return a.ends - b.ends || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); }); }

  // o.all: a place without the filters (one line of cards, a TV: pages-auctionmine.js), so one chosen elsewhere doesn't leave players out there
  BLOCKS.lots = function (box, o) {
    box.innerHTML = '<h2 class="sr-only">Up for bids</h2><div class="adr-f"><div id="aur-filter"></div><input type="search" id="adr-q" placeholder="Find a player up" aria-label="Find a player who is up" autocomplete="off"></div><div class="adr-scroll" id="aur-lots" tabindex="0" role="region" aria-label="Players up for bids, the least time left first"></div><div class="adr-more"></div>';
    var grid = U.qs('#aur-lots', box), more = U.qs('.adr-more', box), qi = U.qs('#adr-q', box), shown = [], hold = null, holdT = null, moved = 0, top0 = null;
    // while a mouse is over the players they keep their places: somebody sold stays as a card that says so, a new one goes to the end. It
    // ends when the mouse leaves, or lies still for 8 seconds
    function still() { return hold && Date.now() - moved < 8000; }
    function let1() { hold = null; clearTimeout(holdT); AU.redraw(); }
    function again() { clearTimeout(holdT); holdT = setTimeout(function () { if (hold && !still()) let1(); else if (hold) again(); }, 8200 - (Date.now() - moved)); }
    grid.addEventListener('pointermove', function (e) { if (e.pointerType !== 'mouse') return; moved = Date.now(); if (!hold) { hold = shown.slice(); again(); } });
    grid.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse' && hold) let1(); });
    // (a click anywhere on a card opens him: his name is the button for the keyboard)
    grid.addEventListener('click', function (e) { var k = e.target.closest('.adr-lot[data-l]'); if (!k || e.target.closest('button, a, [data-tm]')) return;
      // (his name has the keyboard when the window closes: after an amount and Enter it was the whole list, with an orange frame around it)
      var nb = U.qs('.adr-nm [data-bidm]', k); if (nb) nb.focus({ preventScroll: true }); h.bidModal(k.dataset.l); });
    qi.addEventListener('input', function () { AU.redraw(); });
    function below() {
      var y = grid.scrollTop + grid.clientHeight + 4, n = 0, all = U.qsa('.adr-lot[data-l]', grid); all.forEach(function (k) { if (k.offsetTop + k.offsetHeight * 0.6 > y) n++; });
      h.paint(more, !shown.length ? '' : '<span>' + (h.plural(all.length, 'player') + (all.length === AU.v.lots.length ? ' up' : ' of ' + AU.v.lots.length)) + ', the least time left first</span>' + (n ? '<button type="button" class="linkbtn" data-down="1">' + n + ' more below ↓</button>' : ''));
    }
    var sf = 0; grid.addEventListener('scroll', function () { if (!sf) sf = requestAnimationFrame(function () { sf = 0; if (AU.v) below(); }); }, { passive: true });
    more.addEventListener('click', function (e) { if (e.target.dataset.down) grid.scrollBy({ top: grid.clientHeight * 0.8, behavior: U.glide() }); });
    return function (c) {
      var v = c.v, me = c.me, every = !!(o && o.all), f = !every && (me || AU.filter === 'soon') ? AU.filter || 'all' : 'all', pos = every ? '' : AU.deskPos || '', ql = qi.value.trim().toLowerCase(), hid = {};
      if (f === 'mine') f = v.lots.some(function (L) { return AU.FILT.out(L, c); }) ? 'out' : 'lead';
      var cnt = function (k) { return v.lots.filter(function (L) { return AU.FILT[k](L, c); }).length; };
      h.paint(U.qs('#aur-filter', box), v.status === 'done' || !v.lots.length ? '' : '<div class="aur-chips" role="group" aria-label="Which players to show">' + [['all', 'All', v.lots.length]].concat(me ? [['lead', 'I\'m high', cnt('lead')], ['out', 'Outbid', cnt('out')]] : [], [['soon', 'Ending soon', cnt('soon')]], me ? [['none', 'No bid from me', cnt('none')], ['list', '★', cnt('list')]] : []).map(function (x) {
        return '<button type="button" class="btn sm' + (f === x[0] ? ' on' : '') + (x[0] === 'out' && x[2] ? ' adr-red' : '') + '" data-filter="' + x[0] + '" aria-pressed="' + (f === x[0]) + '"' + (x[0] === 'soon' ? ' title="Under ' + esc(A.secsTxt(AU.soonMs(v) / 1000)) + ' left"' : x[0] === 'list' ? ' title="My list" aria-label="My list, ' + x[2] + '"' : '') + '>' + x[1] + ' <span class="adr-c">' + x[2] + '</span></button>';
      }).join('') + '<select data-dpos="1" aria-label="Position">' + [['', 'Position'], ['F', 'Forwards'], ['D', 'Defense'], ['G', 'Goalies']].map(function (x) { return '<option value="' + x[0] + '"' + (pos === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></div>');
      qi.hidden = v.lots.length < 7 && !qi.value;
      var lots = byTime(v.lots).filter(function (L) { var p = AU.pool[L.pid] || { n: L.pid }; return AU.FILT[f](L, c) && (!pos || A.sheetPos(p.pos) === pos) && (!ql || h.matches(p, ql)); });
      lots.forEach(function (L) { if (AU.isHid(v, L, me)) hid[L.id] = 1; });
      var away = lots.filter(function (L) { return hid[L.id]; }); lots = lots.filter(function (L) { return !hid[L.id]; }).concat(AU.hidOpen ? away : []);
      var rows = lots.map(function (L) { return { id: L.id, L: L }; });
      if (still()) {
        var at = {}; rows.forEach(function (r) { at[r.id] = r; });
        rows = hold.map(function (id) { var r = at[id]; if (r) { delete at[id]; return r; } var d = v.done.filter(function (x) { return x.id === id; })[0]; return v.lots.some(function (l) { return l.id === id; }) ? null : { id: id, gone: d && !d.void && !d.ret ? d : { pid: d && d.pid } }; }).filter(function (r) { return r && (r.L || r.gone.pid); }).concat(rows.filter(function (r) { return at[r.id]; }));
        hold = rows.map(function (r) { return r.id; });
      }
      h.guard(c.S, rows.map(function (r, i) { return [r.L, i]; }).filter(function (r) { return r[0]; }));
      var was = shown, ids = rows.map(function (r) { return r.id; }), slide = was.length && was.join() !== ids.join() && !matchMedia('(prefers-reduced-motion: reduce)').matches && document.visibilityState !== 'hidden', from = {};
      if (slide) U.qsa('.adr-lot[data-l]', grid).forEach(function (k) { from[k.dataset.l] = [k.offsetLeft, k.offsetTop]; });
      shown = ids;
      var post = away.length ? '<p class="aur-hidn"><button type="button" class="linkbtn" data-act="hid" aria-expanded="' + !!AU.hidOpen + '">' + away.length + ' hidden, ' + (AU.hidOpen ? 'put away' : 'show') + '</button></p>' : '';
      if (rows.length) h.paintRows(grid, '.adr-grid', '<div class="aur-lots adr-grid">', rows.map(function (r) { return [r.id, r.L ? mini(c, r.L) : mini(c, { id: r.id, pid: r.gone.pid }, r.gone)]; }), '</div>' + post);
      else h.paint(grid, '<div class="card muted">' + (!v.lots.length ? h.nobodyUp(c) : away.length ? 'Everybody here is hidden.' : 'Nobody who is up fits that. <button type="button" class="btn sm" data-filter="all">Show all</button>') + '</div>' + post);
      if (slide) U.qsa('.adr-lot[data-l]', grid).forEach(function (k) { var a = from[k.dataset.l]; if (!a || !k.animate) return; var x = a[0] - k.offsetLeft, y = a[1] - k.offsetTop; if (x || y) k.animate([{ transform: 'translate(' + x + 'px,' + y + 'px)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' }); });
      h.fade(box);
      h.soon(function () {
        if (!grid.isConnected) return;
        // (a line that came in above pushed all of them down: no bid for a moment, as after any move)
        var y = Math.round(grid.getBoundingClientRect().top); if (top0 !== null && Math.abs(y - top0) > 8) { var t = Date.now(); AU.v.lots.forEach(function (L) { AU.lotMoved[L.id] = t; AU.lotHold[L.id] = 1500; }); h.fade(box); } top0 = y;
        below(); if (AU.nightMark) AU.nightMark();
      });
    };
  };

  // ------------------------------------------------------------------ the queue, with my list and my waiting maxes under it
  BLOCKS.mylist = function (box) {
    box.innerHTML = '<div id="aur-queue"></div><div id="aur-mine"></div>'; var a = BLOCKS.queue(box.firstChild), b = BLOCKS.list(box.lastChild);
    return function (c) { if (!c.me) { h.paint(box.firstChild, '<h2>Queue and list</h2><p class="small muted">Sign in as your team to line players up.</p>'); box.lastChild.hidden = true; return; } a(c); b(c); };
  };

  // ------------------------------------------------------------------ one team's roster: money, spots and the most it can bid first
  var rosT = '';   // the team shown ('': my own)
  function rosTeam(c) { return h.T(rosT) ? rosT : c.me || c.v.teams[0].t; }
  // every player on a team's books, in the auction's own numbers: { p, n, a: this season, end: the last signed one, sp: takes a spot, w: won here }
  function books(c, t) {
    var x = h.T(t), by = {}; ((x.cap || {}).sheet || []).forEach(function (r) { by[r.id] = r; });
    return A.tradable(c.S, t).map(function (r) {
      var s = by[r.p], end = -1; r.c.forEach(function (a, k) { if (a > 0 && !(s && s.est && !r.w && s.ek <= k)) end = k; });
      return { p: r.p, n: r.n, pos: A.sheetPos(r.pos), a: r.a, end: end, sp: r.sp, w: r.w, est: !!(s && !r.w && s.est && s.ek === 0) };
    });
  }
  function short(S, k) { return k < 0 ? '–' : A.season(S, k).slice(2); }
  // three faces of the same roster: every spot as a tile (where it starts), the list with whole names, and season by season (auction-roster.js draws
  // the first and the last). Which one is shown stays as it was left on this device. o.view: where a layout wants it to start
  var FACES = [['spots', 'Spots'], ['list', 'List'], ['years', 'Seasons']];
  BLOCKS.roster = function (box, o) {
    var face = function () { var f = desk.rosv || (o && o.view) || 'spots'; return FACES.some(function (x) { return x[0] === f; }) ? f : 'spots'; };
    box.innerHTML = '<div class="adr-rh"><h2 class="sr-only">Roster</h2><button type="button" class="btn sm" data-rgo="-1" aria-label="The team before">‹</button><select data-rteam="1" aria-label="Whose roster"></select><button type="button" class="btn sm" data-rgo="1" aria-label="The next team">›</button></div><div class="adr-rb"><div class="adr-r0"></div><div class="nr-seg adr-rf" role="group" aria-label="How to show the roster">' + FACES.map(function (x) { return '<button type="button" data-rosv="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div><div class="adr-r1"></div><div class="adr-r3"></div></div>';
    var sel = U.qs('select', box), body = U.qs('.adr-rb', box), head = U.qs('.adr-r0', box), list = U.qs('.adr-r1', box), pic = U.qs('.adr-r3', box), now = null;
    var nr = DP.nextRoster.mount(pic, AU.nrOpts({ key: 'bar', slim: true, team: function () { return rosTeam(now); }, face: face }));
    var order = function (c) { return (c.me ? [c.me] : []).concat(c.v.teams.map(function (x) { return x.t; }).filter(function (t) { return t !== c.me; }).sort(function (a, b) { return h.tname(a).localeCompare(h.tname(b)); })); };
    var pick = function (t) { rosT = t; body.scrollTop = 0; AU.redraw(); };
    sel.addEventListener('change', function () { pick(sel.value); });
    box.addEventListener('click', function (e) { var f = e.target.closest('[data-rosv]'); if (f) { keep('rosv', f.dataset.rosv); body.scrollTop = 0; AU.redraw(); return; } var b = e.target.closest('[data-rgo]'), c = AU.ctx(); if (!b || !c) return; var o = order(c); pick(o[(o.indexOf(rosTeam(c)) + (+b.dataset.rgo) + o.length) % o.length]); });
    return function (c) {
      var v = c.v, S = c.S, t = rosTeam(c), x = h.T(t), caps = A.capsOn(S) && x.cap, over = v.status === 'done';
      h.paint(sel, order(c).map(function (k) { return '<option value="' + esc(k) + '">' + esc(h.tname(k)) + (k === c.me ? ' (my team)' : '') + '</option>'; }).join('')); if (sel.value !== t) sel.value = t;
      var B = books(c, t), leads = byTime(v.lots.filter(function (l) { return l.by === t; })), free = Math.max(0, x.spotsLeft), nx = caps ? A.seasonRoom(S, t, 1) : null;
      var row = function (r) { return '<li' + (r.w ? ' class="won"' : '') + '><span class="adr-rn">' + (r.w ? '<b class="adr-new" title="Won in this auction">Won</b> ' : '') + h.pl(r.p, r.n) + '</span><span class="num">' + (r.est ? '~' : '') + fm(r.a) + '</span><span class="num adr-ry">' + short(S, r.end) + '</span></li>'; };
      var group = function (k, name) { var L = B.filter(function (r) { return r.sp && r.pos === k; }); return '<h3>' + name + ' <span class="faint">' + L.length + '</span></h3>' + (L.length ? '<ul>' + L.map(row).join('') + '</ul>' : ''); };
      h.paint(head, '<div class="adr-big"><p><span>' + (caps ? 'Cap space' : 'Money left') + '</span><b' + (x.money < 0 ? ' class="bad"' : '') + '>' + fm(x.money) + '</b></p><p><span title="Open roster spots">Spots</span><b>' + free + '</b></p><p><span>' + (over ? 'Won' : 'Max bid') + '</span><b>' + (over ? B.filter(function (r) { return r.w; }).length : fm(Math.max(0, x.maxNow))) + '</b></p></div>' +
        '<p class="small muted adr-r2">' + (nx == null ? '' : esc(A.season(S, 1)) + ': <b' + (nx < 0 ? ' class="bad"' : '') + '>' + fm(nx) + '</b> · ') + '<a href="#/auction-teams?team=' + encodeURIComponent(t) + '">Every season</a></p>');
      var f = face(); now = c; U.qsa('[data-rosv]', box).forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.rosv === f)); }); list.hidden = f !== 'list'; pic.hidden = f === 'list'; if (f !== 'list') { nr(S); return; }
      var mn = DP.nextRoster.minors(S, t);   // (at $0, on nobody's roster count)
      h.paint(list, '<div class="adr-rl"><p class="adr-rk"><span>Player</span><span>Salary</span><span>Until</span></p>' +
        (leads.length ? '<h3>High bids now <span class="faint">' + leads.length + '</span></h3><ul>' + leads.map(function (l) { return '<li class="lead"><span class="adr-rn">' + h.pl(l.pid) + '</span><span class="num">' + fm(A.payFor(S, t, l.pid, l.bid)) + '</span><span class="num adr-ry">' + short(S, A.term(S, l.bid) - 1) + '</span></li>'; }).join('') + '</ul>' : '') +
        group('F', 'Forwards') + group('D', 'Defense') + group('G', 'Goalies') +
        (free && !over ? '<h3>Open spots <span class="faint">' + free + '</span></h3><ul class="adr-free">' + new Array(free + 1).join('<li>Open spot</li>') + '</ul>' : '') +
        (mn.length ? '<details><summary>In the minors, not counted <span class="faint">' + mn.length + '</span></summary><p class="small">' + mn.map(esc).join(', ') + '</p></details>' : '') + '</div>');
    };
  };
  // what the picture of the spots (auction-roster.js) needs of this room, wherever it stands in it
  AU.nrOpts = function (o) { return Object.assign({ tapped: function () { return AU.tapped; }, me: function () { return AU.me().t; }, name: function (pid, t) { var p = DP.E && DP.E.byId[pid]; return p ? h.plink(p, t) : esc(t); } }, o); };
  // every team's money in one table: a tap on a team opens its roster
  BLOCKS.money = function (box) {
    return function (c) {
      var v = c.v, S = c.S, by = {}; v.lots.forEach(function (l) { var o = by[l.by] = by[l.by] || { n: 0, a: 0 }; o.n++; o.a += A.payFor(S, l.by, l.pid, l.bid); });
      var caps = A.capsOn(S), row = function (x) {
        var o = by[x.t]; return '<tbody' + (x.t === c.me ? ' class="me"' : '') + '><tr><th colspan="4" scope="rowgroup"><button type="button" class="linkbtn"' + h.tm(x.t) + '>' + h.badge(x.t) + ' ' + esc(x.name) + '</button></th></tr><tr><td' + (x.money < 0 ? ' class="bad"' : '') + '><b>' + fm(x.money) + '</b></td><td>' + (x.spotsLeft < 1 ? '–' : fm(Math.max(0, x.maxNow))) + '</td><td>' + Math.max(0, x.spotsLeft) + '</td><td' + (o ? ' title="High bids now: ' + fm(o.a) + '"' : '') + '>' + (o ? o.n : 0) + '</td></tr></tbody>';
      };
      h.paint(box, '<h2 class="sr-only">All teams</h2><table class="adr-mt"><thead><tr><th scope="col">' + (caps ? 'Space' : 'Money') + '</th><th scope="col">Max bid</th><th scope="col">Spots</th><th scope="col">Leads</th></tr></thead>' + v.teams.slice().sort(function (a, b) { return b.money - a.money || (a.name < b.name ? -1 : 1); }).map(row).join('') + '</table><p class="small muted">' + (caps ? 'Space: cap space for ' + esc(v.settings.firstSeason) : 'Money: what is left') + ' after the players won and the high bids now. Max bid: the most one bid can be. A team\'s name opens its roster.</p>');
    };
  };

  // ------------------------------------------------------------------ a bar or the strip: its tabs, folding it away, what is new
  // what came in on a tab that isn't on the screen; seen: up to where it was
  var seen = {};
  function seenIn(c) { if (seen.id !== c.v.id) seen = { id: c.v.id }; return seen; }   // (each auction its own: after a practice auction the real one's new sales weren't counted)
  var NEWS = {
    chat: function (c) { return h.chatNew(c.v, ''); },
    activity: function (c) { var s = seenIn(c).activity, n = 0; if (s == null) { if (AU.seq && AU.seq >= c.v.seq) seen.activity = AU.seq; return ''; } for (var i = AU.log.length - 1; i >= 0 && AU.log[i].s > s; i--) if (AU.log[i].k !== 'chat' && AU.log[i].k !== 'note') n++; return n || ''; },
    sold: function (c) { var n = c.v.done.filter(function (d) { return !d.ret && !d.void; }).length, s = seenIn(c).sold; if (s == null) { seen.sold = n; return ''; } return n > s ? n - s : ''; }
  };
  function sawIt(k, c) { seenIn(c); if (k === 'activity') seen.activity = AU.seq; else if (k === 'sold') seen.sold = c.v.done.filter(function (d) { return !d.ret && !d.void; }).length; }
  // on a laptop's screen the strip starts as its line of tabs, with what is new counted and the latest thing that happened written beside
  // them: that is a row of players more. Once somebody opened or folded it, it stays that way on this device
  var LOW = 960;
  // key: left, right, foot or side (the two bars in one, on a narrower window); all: every block side by side, no tabs
  function area(box, key, names, all) {
    var cur = names.indexOf(desk[key]) >= 0 ? desk[key] : key === 'right' && !AU.me().t && names.indexOf('money') >= 0 ? 'money' : names[0], fold = desk[key + 'f'] == null ? key === 'foot' && window.innerHeight < LOW : !!desk[key + 'f'], D = {}, name = AREA[key];
    box.innerHTML = '<div class="adr-ah"><div class="adr-tabs" role="tablist" aria-label="' + name + '">' + names.map(function (k) { return '<button type="button" role="tab" id="t-' + k + '" data-tab="' + k + '" aria-controls="' + ID[k] + '">' + esc(TAB[k]) + '<b class="adr-n" hidden></b></button>'; }).join('') + '</div>' + (key === 'foot' ? '<div class="adr-last"></div>' : '') + '<button type="button" class="adr-fold" data-foldb="' + key + '"></button></div>' +
      '<div class="adr-ps">' + names.map(function (k) { return '<div class="adr-p adr-p-' + k + '" id="' + ID[k] + '"' + (all ? ' role="region" aria-label="' + esc(TAB[k]) + '"' : ' role="tabpanel" aria-labelledby="t-' + k + '"') + '></div>'; }).join('') + '</div>';
    names.forEach(function (k) { D[k] = BLOCKS[k](U.qs('#' + ID[k], box), key === 'foot' && k === 'sold' ? 40 : undefined); });
    var fb = U.qs('.adr-fold', box), last = U.qs('.adr-last', box);
    function on(k) { return !fold && (!!all || k === cur); }
    function look() {
      box.classList.toggle('folded', fold); box.classList.toggle('all', !!all && !fold);
      names.forEach(function (k) { var t = U.qs('#t-' + k, box); t.setAttribute('aria-selected', String(k === cur)); t.tabIndex = k === cur ? 0 : -1; U.qs('#' + ID[k], box).hidden = !on(k); });
      fb.setAttribute('aria-expanded', String(!fold)); fb.setAttribute('aria-label', (fold ? 'Open: ' : 'Fold away: ') + name); fb.title = fold ? 'Open' : 'Fold away';
      fb.innerHTML = key === 'foot' ? '<span aria-hidden="true">' + (fold ? '▴' : '▾') + '</span>' : (fold ? '<span class="adr-v">' + name + '</span>' : '') + '<span aria-hidden="true">' + ((key === 'left') === fold ? '»' : '«') + '</span>';
    }
    var X = {
      key: key, names: names, on: on,
      show: function (k) { if (names.indexOf(k) < 0) return false; fold = false; cur = k; keep(key, k); keep(key + 'f', 0); look(); AU.redraw(); return true; },
      draw: function (c) {
        if (last) { var e = AU.log[AU.log.length - 1]; h.paint(last, fold && e ? h.feedRow(e).replace(/^<li[^>]*>|<\/li>$/g, '') : ''); }
        names.forEach(function (k) {
          if (on(k)) { D[k](c); sawIt(k, c); }
          var n = !NEWS[k] || on(k) && k !== 'chat' ? '' : NEWS[k](c), b = U.qs('#t-' + k + ' .adr-n', box), t = n ? n + '<span class="sr-only"> new</span>' : ''; if (b._t !== t) { b._t = t; b.innerHTML = t; b.hidden = !n; }
        });
      }
    };
    box.addEventListener('click', function (e) {
      var t = e.target.closest('[data-tab]'); if (t && box.contains(t)) { X.show(t.dataset.tab); return; }
      if (e.target.closest('[data-foldb]')) { fold = !fold; keep(key + 'f', fold ? 1 : 0); look(); AU.redraw(); if (AU.deskFit) AU.deskFit(); }
    });
    U.qs('.adr-tabs', box).addEventListener('keydown', function (e) {
      var i = names.indexOf(cur), j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: names.length - 1 }[e.key]; if (j === undefined) return;
      e.preventDefault(); X.show(names[(j + names.length) % names.length]); U.qs('#t-' + cur, box).focus();
    });
    look(); return X;
  }

  // ------------------------------------------------------------------ the line at the top: the auction, its other pages, the room's menu
  var LINKS = [['auction-plan', 'My plan'], ['auction-teams', 'Teams & cap'], ['auction-results', 'Results'], ['auction-rules', 'Rules']];
  function topBar(box, key, lay, q) {
    box.innerHTML = '<h1 class="sr-only">Auction room</h1><div class="adr-stt"></div><nav class="adr-links" aria-label="The auction\'s other pages">' + LINKS.map(function (x) { return '<a href="#/' + x[0] + '">' + esc(x[1]) + '</a>'; }).join('') + '</nav><div class="adr-tb"></div>' +
      '<details class="adr-menu"><summary class="btn sm">' + ui.icon('menu') + ' Room menu</summary><div class="adr-mp"><label>Layout <select data-lay="1">' + Object.keys(AU.LAYOUTS).filter(function (k) { var l = AU.LAYOUTS[k]; return !l.has || l.has(q); }).map(function (k) { return '<option value="' + esc(k) + '"' + (k === key ? ' selected' : '') + '>' + esc(AU.LAYOUTS[k].name) + '</option>'; }).join('') + '</select></label><div class="adr-ml">' + (lay.menu ? lay.menu(q) : '') + LINKS.map(function (x) { return '<a class="adr-l2" href="#/' + x[0] + '">' + esc(x[1]) + '</a>'; }).join('') + '<a href="#/auction-log">Every bid</a><a href="#/auction-setup">Sign-in and devices</a></div></div></details>';
    var menu = U.qs('.adr-menu', box);
    U.qs('[data-lay]', box).addEventListener('change', function (e) { keep('layout', e.target.value); if (/layout=/.test(location.hash)) location.hash = '#/auction-room'; else DP.render(); });
    menu.addEventListener('keydown', function (e) { if (e.key === 'Escape' && menu.open) { menu.open = false; U.qs('summary', menu).focus(); e.stopPropagation(); } });
    return function (c) {
      h.paint(U.qs('.adr-stt', box), h.barParts().bar);
      h.paint(U.qs('.adr-tb', box), (lay.top ? lay.top(c) : '') + '<button type="button" class="btn sm" data-board="1">' + ui.icon('screen') + ' Board for a second screen</button>' + (AU.isCm() && AU.conn.mode === 'server' ? '<button type="button" class="btn sm" data-cmo="1" aria-expanded="' + !!U.qs('.adr-cm') + '">' + ui.icon('guard') + ' Commissioner</button>' : AU.isCm() ? '<a class="btn sm" href="#/auction-admin">' + ui.icon('guard') + ' Commissioner</a>' : ''));   // (a practice auction has the page only)
    };
  }
  document.addEventListener('click', function (e) { var m = U.qs('.adr-menu[open]'); if (m && !m.contains(e.target)) m.open = false; });
  // the board in a window of its own, to drag to the other screen, with nothing of the site around it (alone=1). (A practice auction lives in
  // this window: there it opens here)
  function openBoard() {
    if (AU.conn && AU.conn.mode === 'practice') { location.hash = '#/auction-board'; return; }
    var w = window.open(location.href.replace(/#.*$/, '') + '#/auction-board?alone=1', 'dp-board', 'popup=1,width=1280,height=760'); if (w) w.focus(); else location.hash = '#/auction-board';
  }

  // ------------------------------------------------------------------ the commissioner's tools, over the page
  var cmDraw = null;
  function cmPanel(root) {
    var box = U.qs('.adr-cm', root), by = U.qs('[data-cmo]', root); if (box) { box.remove(); cmDraw = null; AU.redraw(); if ((by = U.qs('[data-cmo]', root))) by.focus(); return; }
    box = document.createElement('aside'); box.className = 'adr-cm'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Commissioner tools');
    box.innerHTML = '<div class="adr-ch"><h2 tabindex="-1">Commissioner tools</h2><a class="btn sm ghost" href="#/auction-admin">Everything else</a><button type="button" class="btn sm" data-cmo="1" aria-label="Close the commissioner tools">✕</button></div><div class="adr-cb"><div id="aur-cs"></div><form id="aur-note" class="aur-chat"><input type="text" maxlength="500" placeholder="Tell every team something" aria-label="Announcement to every team"><button class="btn sm">Announce</button></form><div id="aur-csaid"></div><h3>Players up</h3><div id="aur-cl"></div><h3>Sales</h3><p id="aur-cdq" hidden><input type="search" placeholder="Find a sale by player or team" aria-label="Find a sale by player or team" autocomplete="off" value="' + esc(h.saleQ()) + '"></p><div id="aur-cd"></div></div>';
    root.appendChild(box); h.adminEvents(box);
    cmDraw = function () { if (!box.isConnected) { cmDraw = null; return; } h.paint(U.qs('#aur-cs', box), h.controlsHtml()); h.paint(U.qs('#aur-csaid', box), h.saidHtml()); h.paint(U.qs('#aur-cl', box), h.lotsAdminHtml()); h.paint(U.qs('#aur-cd', box), h.salesAdminHtml()); };
    box.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cmPanel(root); } });   // (preventDefault: Firefox empties a search box on Escape, also one that has just left the page, and the sales' search was forgotten)
    AU.redraw(); U.qs('h2', box).focus();
  }

  // ------------------------------------------------------------------ the page
  AU.wideRoom = function (el, hsh) {
    if (AU.FILT[hsh.q.show]) { AU.filter = hsh.q.show; AU.findOff(); }
    var key = layoutKey(hsh.q), lay = AU.LAYOUTS[key], L = [], areas = [], built = '', want = hsh.q.nom ? 'nominate' : { nom: 'nominate', team: 'roster', chat: 'chat' }[hsh.q.s] || '';
    var size = function () { var w = window.innerWidth; return w < 1200 ? 'two' : w < 1536 ? 'three' : 'full'; };
    function show(k) { return areas.some(function (a) { return a.show(k); }); }
    // ready to type a name in: as soon as the search is there (in a busy room the drawing waits a moment, and what was typed until then was lost)
    function toSearch() {
      var n = 0, at = document.activeElement, go = function () { var q = U.qs('#aur-q', el), a = document.activeElement; if (a !== at && a !== document.body) return; if (q && q.getClientRects().length) q.focus(); else if (++n < 40 && document.contains(el)) setTimeout(go, 50); }; go();
    }
    function put(name, box, o) { var d = BLOCKS[name](box, o); L.push(d); return d; }
    // the frame of a layout given as a table
    function frame(root) {
      var two = built === 'two', side = two ? ['side'] : ['left', 'right'], names = { left: lay.left || [], right: lay.right || [], foot: lay.foot || [] }; names.side = names.left.concat(names.right);
      root.innerHTML = '<div class="adr-cols">' + (two || !names.left.length ? '' : '<section class="adr-col adr-left" aria-label="' + AREA.left + '"></section>') + '<div class="adr-mid">' + (lay.mid || ['notes', 'lots']).map(function (k) { return '<section class="adr-m adr-m-' + k + '" id="' + (ID[k] || 'adr-' + k) + '" aria-label="' + esc(TAB[k] || 'My team, and news') + '"></section>'; }).join('') + (names.foot.length ? '<section class="adr-foot" aria-label="' + AREA.foot + '"></section>' : '') + '</div>' +
        (two ? names.side.length ? '<section class="adr-col adr-side" aria-label="' + AREA.side + '"></section>' : '' : names.right.length ? '<section class="adr-col adr-right" aria-label="' + AREA.right + '"></section>' : '') + '</div>';
      (lay.mid || ['notes', 'lots']).forEach(function (k) { put(k, U.qs('#' + (ID[k] || 'adr-' + k), root)); });
      side.concat('foot').forEach(function (k) { if (names[k].length) { var a = area(U.qs('.adr-' + k, root), k, names[k], k === 'foot' && built === 'full'); areas.push(a); L.push(a.draw); } });
      grip(U.qs('.adr-foot', root), root);
    }
    // the strip's height: its upper edge is dragged, or moved with the arrow keys
    function grip(foot, root) {
      if (!foot) return; var g = document.createElement('div'), put1 = function (y) { var hh = Math.max(96, Math.min(Math.round(root.clientHeight * 0.6), y)); foot.style.setProperty('--fh', hh + 'px'); g.setAttribute('aria-valuenow', hh); return hh; }, y0 = 0, h0 = 0;
      g.className = 'adr-grip'; g.tabIndex = 0; ['role:separator', 'aria-orientation:horizontal', 'aria-label:Height of activity and chat', 'aria-valuemin:96', 'aria-valuemax:600'].forEach(function (x) { x = x.split(':'); g.setAttribute(x[0], x[1]); }); foot.insertBefore(g, foot.firstChild);
      if (desk.footh) put1(desk.footh);
      g.addEventListener('pointerdown', function (e) { g.setPointerCapture(e.pointerId); y0 = e.clientY; h0 = foot.offsetHeight; e.preventDefault(); });
      g.addEventListener('pointermove', function (e) { if (h0) put1(h0 + y0 - e.clientY); });
      ['pointerup', 'pointercancel'].forEach(function (t) { g.addEventListener(t, function () { if (h0) keep('footh', foot.offsetHeight); h0 = 0; }); });
      g.addEventListener('keydown', function (e) { var d = { ArrowUp: 24, ArrowDown: -24 }[e.key]; if (d) { e.preventDefault(); keep('footh', put1(foot.offsetHeight + d)); } });
    }
    function build(room) {
      L = []; areas = []; built = room ? size() : 'door'; AU.lotSig = null; cmDraw = null; document.body.classList.toggle('inroom', room);
      if (!room) { el.innerHTML = h.pageHead('🔨 Auction room'); return; }
      el.innerHTML = '<div class="adr" data-layout="' + esc(key) + '" data-size="' + built + '"><div class="adr-top"></div><div id="aur-off" class="aur-off" role="status" hidden></div><div class="adr-body"></div><div id="aur-goaway"></div><div id="aur-gosay" class="sr-only" role="status"></div></div>';
      L.push(topBar(U.qs('.adr-top', el), key, lay, hsh.q));
      if (lay.make) lay.make(U.qs('.adr-body', el), put, { areas: areas, each: function (d) { L.push(d); }, q: hsh.q, desk: desk }); else frame(U.qs('.adr-body', el));
      if (want) { show(want); if (want === 'nominate') setTimeout(toSearch, 50); want = ''; }
    }
    AU.chatOn = function () { var a = areas.filter(function (x) { return x.names.indexOf('chat') >= 0; })[0]; return a ? a.on('chat') : !!U.qs('.adr'); };
    function draw() {
      var c = AU.ctx(), cm = U.qs('.adr-cm', el), note = cm && U.qs('#aur-note input', cm), at = document.activeElement; if ((built !== 'door') !== !!c || !built || (c && built !== size())) build(!!c);
      // (a window made wider or narrower: the commissioner's tools stay open, with the announcement being typed)
      if (cm && c && !cm.isConnected) { cmPanel(U.qs('.adr', el)); var ni = U.qs('#aur-note input', el); ni.value = note.value; if (at === note) ni.focus(); else if (at.isConnected && at !== document.body) at.focus(); }
      if (!c) { h.paint(U.qs('#aur-bar', el), h.barHtml()); return; }
      L.forEach(function (d) { d(c); }); if (cmDraw) cmDraw();
    }
    // a team's name anywhere in the room opens its roster in the bar
    AU.showTeam = function (t) { if (!h.T(t)) return; rosT = t; if (!(lay.make && DP.myRoom.team(t)) && !show('roster')) { location.hash = '#/auction-teams?team=' + encodeURIComponent(t); return; } U.say(h.tname(t) + ': roster'); };
    AU.alertsOnce(function () { if (document.contains(el)) draw(); });
    draw(); h.live(el, draw);
    window.addEventListener('resize', function rs() { if (!document.contains(el)) { window.removeEventListener('resize', rs); return; } if (built !== 'door' && built !== size() && !h.narrow()) draw(); });
    el.addEventListener('change', function (e) { if (e.target.dataset.dpos) { AU.deskPos = e.target.value; AU.lotSig = null; draw(); } });
    el.addEventListener('click', function (e) {
      var b = e.target.closest('button, a, [data-tm]'), root = U.qs('.adr', el); if (!b || !root) return; var d = b.dataset, href = b.getAttribute('href') || '';
      if (d.tm) { AU.showTeam(d.tm); return; }
      if (d.board) openBoard(); else if (d.cmo) cmPanel(root); else if (d.show) show(d.show);
      // (links to parts of this very room)
      else if (/^#\/auction-room\?(nom=1|s=nom)$/.test(href) && !(e.ctrlKey || e.metaKey || e.shiftKey)) { e.preventDefault(); if (show('nominate')) toSearch(); }
      else if (href === '#/auction-room?show=lead' && !(e.ctrlKey || e.metaKey || e.shiftKey)) { e.preventDefault(); AU.filter = 'lead'; AU.findOff(); if (!U.qs('#aur-lots', el)) show('lots'); draw(); }
    });
    h.roomEvents(el, { draw: draw, filter: function (k, b) { AU.filter = k; if (!b.closest('#aur-filter')) AU.findOff(); AU.lotSig = null; draw(); } });   // ("Show all", and "Show my bids" after a time away: a position or a name still chosen would leave some of them out)
  };
})();
