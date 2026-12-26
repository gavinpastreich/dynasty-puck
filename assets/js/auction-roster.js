/* Dynasty Puck HQ (staging) - the roster a team carries into the auction's season, as a picture of its spots: every spot of the league's lineup
   and bench is a tile (under contract, won in this auction, led on right now, a decision still open, or empty), with the money line above it.
   A second face is the same roster season by season against each season's cap. The same piece everywhere: "Build your room" (rooms-build.js),
   the room in a layout of your own (pages-auctionmine.js), the roster bar of the draft room (pages-auctiondraft.js) and "My team" on a phone
   (pages-auctionroom.js). It counts nothing itself: money, spots and the most one bid can be are A.room, A.capFor and A.seasonRoom
   (auction-core.js), so it can't say anything else than the rest of the room; how many spots there are comes from the league's settings.
     DP.nextRoster.mount(box, o) -> draw(S)   o.key: which place it is (what is chosen there is kept by it), o.me(): my team, o.name(pid, text):
       his name as a button; and if wanted o.team(): the team, when something else picks it (no picker here), o.face(): the
       same for the face, o.slim (or a function: of my own team?): without the numbers that stand beside it already, o.fill: the spots share the height of the box, o.tapped(): the id of the player somebody tapped, o.order(): the teams for the picker
   "What if I win him" lives in here too: a copy of the auction in which he is led by me at that price, read by the same functions. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, esc = U.esc, A = window.DPA, fm = A.fmtM, NR = DP.nextRoster = {}, ST = {}, KEY = 'aur_nr';
  var POS = { F: ['Forwards', 'forward', 'F'], D: ['Defense', 'defenseman', 'D'], G: ['Goalies', 'goalie', 'G'] };
  var many = function (n, w, ws) { return n + ' ' + (n === 1 ? w : ws || w + 's'); };
  function lineup() { return ((DP.E || {}).RULES || {}).lineup || { F: 12, D: 6, G: 2, bench: 3 }; }
  function yr(S, k) { return A.season(S, k).slice(2); }   // 28-29
  // "C. McDavid": a spot is small. The whole name is on his card
  function short(n) { return String(n).replace(/^(\S)\S*\s+(?=\S)/, '$1. '); }

  // ------------------------------------------------------------------ what a team has
  // on: who takes a spot, each { p, n, pos, a: what he costs that season, end: his last signed season, st: 'on' under contract, 'won', 'lead',
  // 'call' (his next deal isn't signed: counted at what the room counts it at) or 'if' (what if I win him) }; off: decisions that count as let go
  function data(S, t, ifId) {
    var T = A.team(S, t), r = A.room(S, t), by = {}, caps = A.capsOn(S) && T.cap, set = S.settings; ((T.cap || {}).sheet || []).forEach(function (x) { by[x.id] = x; });
    var all = A.tradable(S, t).map(function (x) {
      var s = x.w ? null : by[x.p], end = -1; x.c.forEach(function (a, k) { if (a > 0 && !(s && s.est && s.ek <= k)) end = k; });
      return { p: x.p, n: x.n, pos: A.sheetPos(x.pos) || 'F', a: x.a, c: x.c, end: end, sp: x.sp, ek: s && s.est ? s.ek || 0 : 99, st: x.w ? 'won' : s && s.est && !s.ek ? 'call' : 'on' };
    });
    var lead = S.lots.filter(function (l) { return l.by === t; }).map(function (l) {
      var p = S.pool[l.pid] || { n: l.pid }, a = A.payFor(S, t, l.pid, l.bid), n = A.term(S, l.bid), c = []; for (var k = 0; k < n; k++) c.push(a);
      return { p: l.pid, n: p.n, pos: A.sheetPos(p.pos) || 'F', a: a, c: c, end: n - 1, sp: 1, ek: 99, st: l.id === ifId ? 'if' : 'lead' };
    });
    var off = A.callsOpen(S).filter(function (c) { return c.t === t && !A.callNow(c).sp; });
    return { T: T, r: r, all: all, lead: lead, on: all.filter(function (x) { return x.sp; }).concat(lead), farm: all.filter(function (x) { return !x.sp; }), off: off, list: !!(T.cap && T.cap.sheet), caps: !!caps, cap: caps ? set.caps[0] + (T.cap.adj[0] || 0) : T.budget, open: Math.max(0, r.spotsLeft), max: A.capFor(S, t, '') };
  }
  // who stands where: the lineup's spots by position, the dearest first and the ones only led on after them; who is left over sits on the bench. An
  // open spot is shown where somebody is missing, as far as there are that many; the rest of them can be anybody
  function place(d) {
    var L = lineup(), o = { F: [], D: [], G: [], B: [], miss: {}, any: 0 }, open = d.open, RANK = { on: 0, won: 0, call: 0, lead: 1, if: 2 }, SHOW = { on: 0, call: 1, won: 2, lead: 3, if: 4 };
    var dear = function (R) { return function (x, y) { return R[x.st] - R[y.st] || y.a - x.a || (x.n < y.n ? -1 : 1); }; };
    ['F', 'D', 'G'].forEach(function (k) {
      var P = d.on.filter(function (x) { return x.pos === k; }).sort(dear(RANK)); o[k] = P.slice(0, L[k]); o.B = o.B.concat(P.slice(L[k])); o.miss[k] = 0;
    });
    while (open > 0) {
      var w = ['G', 'D', 'F'].map(function (k) { return [k, (L[k] - o[k].length - o.miss[k]) / L[k]]; }).sort(function (x, y) { return y[1] - x[1]; })[0]; if (w[1] <= 0) break;
      o.miss[w[0]]++; open--;
    }
    o.any = open; ['F', 'D', 'G', 'B'].forEach(function (k) { o[k].sort(dear(SHOW)); }); return o;
  }
  // his names in the minors at $0, on nobody's roster count (HQ knows all of them, the auction's own sheet only those with a deal coming). Who graduated stands
  // in a spot, or is still to decide, or was let go: not in the minors as well (the list beside this picture had 13 teams' kept graduates twice, December 25, 2026)
  function minors(S, d) {
    var there = {}; d.on.concat(d.off).forEach(function (x) { there[x.p || x.id] = 1; });
    var hq = d.list ? ((DP.E.rosters || {})[d.T.t] || []).filter(function (p) { var c = A.call(S, String(p.id)); return p.ct === 'MNR' && !there[p.id] && (!c || c.pick === -1); }).map(function (p) { return p.n; }) : [];
    return hq.length ? hq : d.farm.map(function (x) { return x.n; });
  }
  NR.data = data; NR.place = place; NR.minors = function (S, t) { return minors(S, data(S, t)); };

  // ------------------------------------------------------------------ the picture
  // each state has its own edge, ground, sign and word: none of it is told by its color alone
  var SIGN = { won: '✓', lead: '▲', call: '?', if: '+' };
  function words(st, mine) { return { won: 'won here', lead: mine ? 'you lead' : 'leads now', call: 'to decide', if: 'if I win him' }[st]; }
  function tile(S, x, o, mine, bench) {
    var w = words(x.st, mine), end = x.st === 'call' ? '' : x.end >= 0 ? '<span class="nr-u"><span class="sr-only">through </span><i aria-hidden="true">to </i>' + yr(S, x.end) + '</span>' : '';
    return '<li class="nr-s ' + x.st + '" data-st="' + x.st + '"><span class="nr-n">' + (bench ? '<span class="nr-p">' + x.pos + '</span> ' : '') + o.name(x.p, short(x.n)) + '</span>' + (w ? '<span class="nr-g" title="' + w[0].toUpperCase() + w.slice(1) + '"><b aria-hidden="true">' + SIGN[x.st] + '</b><span class="nr-w">' + w + '</span></span>' : '') + '<span class="nr-m"><b class="num">' + (x.st === 'call' ? '~' : '') + fm(x.a) + '</b>' + end + '</span></li>';
  }
  function spots(S, d, o, mine) {
    var L = lineup(), P = place(d), free = function (n, w) { return new Array(n + 1).join('<li class="nr-s open" data-st="open"><span>' + w + '</span></li>'); }, any = function (st) { return d.on.filter(function (x) { return x.st === st; }).length; };
    var sec = function (k, name, X, open, of, w) { return X.length + open || k !== 'B' ? '<section class="nr-' + k + '"><h3>' + name + ' <span class="nr-c">' + X.length + ' of ' + Math.max(of, X.length) + '</span>' + (k !== 'B' && X.length + open < of ? ' <span class="nr-sh" title="No open spot is left for ' + (of - X.length - open === 1 ? 'him' : 'them') + '">' + (of - X.length - open) + ' short</span>' : '') + '</h3><ul>' + X.map(function (x) { return tile(S, x, o, mine, k === 'B'); }).join('') + free(open, w) + '</ul></section>' : ''; };
    var ir = DP.irSlots(), farm = minors(S, d);
    // (the league's count is of everybody who isn't in the minors: an IR slot only helps once the season is on)
    var key = [['on', 'under contract'], ['won', words('won', mine)], ['lead', mine ? 'you lead right now' : 'leads right now'], ['call', 'deal not signed yet, at what the room counts'], ['if', 'if I win him'], ['open', 'open spot']].filter(function (x) { return x[0] === 'open' ? d.open : any(x[0]); });
    var last = d.on.filter(function (x) { return x.end >= 0 && x.st !== 'call'; })[0];   // (a small tile says "30-31", a wide one "to 30-31")
    return '<div class="nr-pic">' + sec('F', POS.F[0], P.F, P.miss.F, L.F, 'Open') + sec('D', POS.D[0], P.D, P.miss.D, L.D, 'Open') + sec('G', POS.G[0], P.G, P.miss.G, L.G, 'Open') + sec('B', 'Bench', P.B, P.any, Math.max(L.bench || 0, P.B.length + P.any), 'Open') + '</div>' +
      '<p class="nr-key">' + key.map(function (x) { return '<span><i class="nr-k ' + x[0] + '" aria-hidden="true">' + (SIGN[x[0]] || '') + '</i>' + x[1] + '</span>'; }).join('') + (last ? '<span class="nr-ku">' + 'Years like ' + yr(S, last.end) + ': the last season of his deal</span>' : '') + '</p>' +
      (d.off.length ? '<p class="nr-x warn">Still to decide, counted as let go: ' + d.off.map(function (c) { return esc(c.n); }).join(', ') + '.</p>' : '') +
      (d.list ? (farm.length ? '<details class="nr-x"><summary>In the minors, not counted <span class="nr-c">' + farm.length + '</span></summary><p>' + farm.map(esc).join(', ') + '</p></details>' : '') + (ir ? '<p class="nr-x">' + many(ir, 'IR slot') + ' on top of these once the season is on.</p>' : '') : '<p class="nr-x">This auction has no list of contracts, only money and open spots.</p>');
  }
  // "1 D and 2 more": what is open, by position as far as somebody has to play there
  function openTxt(d) { var P = place(d), X = ['F', 'D', 'G'].filter(function (k) { return P.miss[k]; }).map(function (k) { return P.miss[k] + ' ' + k; }); if (P.any) X.push(P.any + (X.length ? ' any' : ' for anybody')); return X.join(', '); }
  // the line above it. was: the same without the player somebody asks about, so what he changes stands beside it
  function nums(S, d, was, slim) {
    var on = d.on.length, of = on + d.r.spotsLeft, ch = function (a, b) { return b == null || a === b ? '' : ' <small class="nr-was">now ' + b + '</small>'; };
    var X = [['<b class="num">' + on + '</b> of ' + Math.max(of, 0) + ch(on, was && was.on.length), (d.r.spotsLeft < 0 ? '<span class="bad">' + -d.r.spotsLeft + ' over the limit</span>' : 'spots filled') + (d.r.leads ? ', ' + d.r.leads + ' by a lead' : '')], ['<b class="num">' + d.open + '</b> open', d.open ? openTxt(d) : 'the roster is full']];
    X.push(['<b class="num">' + fm(d.cap - d.r.money) + '</b>' + ch(fm(d.cap - d.r.money), was && fm(was.cap - was.r.money)), (d.caps ? 'committed of ' : 'spent of ') + fm(d.cap)]);
    if (!slim) X.push(['<b class="num' + (d.r.money < 0 ? ' bad' : '') + '">' + fm(d.r.money) + '</b>' + ch(fm(d.r.money), was && fm(was.r.money)), 'left'], ['<b class="num">' + (d.open ? fm(d.max) : '–') + '</b>' + ch(d.open ? fm(d.max) : '–', was && (was.open ? fm(was.max) : '–')), 'most on one player']);
    return X.map(function (x) { return '<li><span>' + x[0] + '</span> <small>' + x[1] + '</small></li>'; }).join('');
  }

  // ------------------------------------------------------------------ season by season
  function years(S, d, o, mine) {
    var t = d.T.t, set = S.settings, deals = d.all.filter(function (x) { return x.st === 'won'; }).concat(d.lead), n = d.caps ? Math.min(6, set.caps.length) : deals.reduce(function (m, x) { return Math.max(m, x.end + 1); }, 2), h = '', sum = function (L, k) { return L.reduce(function (a, x) { return a + (x.c[k] || 0); }, 0); };
    var dead0 = d.caps && d.T.cap.dead || [], notYet = false;
    for (var k = 0; k < n; k++) {
      var P = d.all.filter(function (x) { return x.c[k] > 0; }), old = P.filter(function (x) { return x.st !== 'won'; }), sure = old.filter(function (x) { return x.ek > k; }), est = old.filter(function (x) { return x.ek <= k; }), won = P.filter(function (x) { return x.st === 'won'; }), L = d.lead.filter(function (x) { return x.c[k] > 0; });
      var dead = dead0[k] || 0, W = sum(won, k), Z = sum(L.filter(function (x) { return x.st === 'lead'; }), k), I = sum(L.filter(function (x) { return x.st === 'if'; }), k), E = sum(est, k), com = d.caps ? d.T.cap.com[k] || 0 : 0, cap = d.caps ? set.caps[k] + (d.T.cap.adj[k] || 0) : 0, room = !d.caps ? null : k ? A.seasonRoom(S, t, k) : d.r.money;
      var part = function (cls, a) { return a > 0 ? '<i class="' + cls + '" style="flex-grow:' + a + '"></i>' : ''; }, own = Math.max(0, com - dead - E), bits = [], used = com + W + Z + I;
      if (est.length) { notYet = true; bits.push(many(est.length, 'deal') + ' not signed yet, counted at ' + fm(E)); } if (dead) bits.push(fm(dead) + ' dead cap');
      if (won.length) bits.push('<b>won here ' + fm(W) + '</b> (' + won.length + ')'); if (Z) bits.push('<b>' + (mine ? 'you lead on ' : 'leads on ') + fm(Z) + '</b> (' + L.filter(function (x) { return x.st === 'lead'; }).length + ')'); if (I) bits.push('<b>if I win him ' + fm(I) + '</b>');
      h += '<li><p class="nr-yh"><b>' + A.season(S, k) + '</b>' + (room == null ? '<span><b class="num">' + fm(used) + '</b></span>' : '<span' + (room < 0 ? ' class="bad"' : '') + '><b class="num">' + fm(Math.abs(room)) + '</b> ' + (room < 0 ? 'over the cap' : 'left') + '</span>') + '</p>' +
        (d.caps ? '<div class="nr-bar" aria-hidden="true">' + part('on', own) + part('call', E) + part('dead', dead) + part('won', W) + part('lead', Z) + part('if', I) + (room > 0 ? '<i class="room" style="flex-grow:' + room + '"></i>' : '') + '</div>' : '') +
        '<p class="nr-yp">' + (d.list ? (sure.length ? many(sure.length, 'player') : 'Nobody') + ' under contract' : many(won.length, 'player') + ' won') + (d.caps ? ' · ' + fm(used) + ' of ' + fm(cap) : '') + '</p>' + (bits.length ? '<p class="nr-yb">' + bits.join(' · ') + '</p>' : '') + '</li>';
    }
    // what each winning bid costs, and in which of those seasons
    var rows = deals.sort(function (a, b) { return (a.st === 'won' ? 0 : 1) - (b.st === 'won' ? 0 : 1) || b.a - a.a; }).map(function (x) {
      var c = ''; for (var k = 0; k < n; k++) c += '<i' + (k <= x.end ? ' class="' + x.st + '"' : '') + '></i>';
      return '<li><span class="nr-n">' + (x.st === 'won' ? '' : '<span class="nr-g"><b aria-hidden="true">' + SIGN[x.st] + '</b> <span class="nr-wo">' + words(x.st, mine) + '</span></span> ') + o.name(x.p, x.n) + '</span><span class="nr-t" aria-hidden="true" style="--n:' + n + '">' + c + '</span><span class="nr-m"><b class="num">' + fm(x.a) + '</b> a season, ' + many(x.end + 1, 'year') + ', to ' + yr(S, x.end) + '</span></li>';
    }).join('');
    var key = d.caps ? '<p class="nr-key">' + [['on', 'signed'], ['call', 'not signed yet', notYet], ['dead', 'dead cap', dead0.some(function (x) { return x; })], ['won', words('won', mine), deals.some(function (x) { return x.st === 'won'; })], ['lead', words('lead', mine), deals.some(function (x) { return x.st === 'lead'; })], ['if', 'if I win him', deals.some(function (x) { return x.st === 'if'; })]].filter(function (x) { return x.length < 3 || x[2]; }).map(function (x) { return '<span><i class="nr-k bar ' + x[0] + '" aria-hidden="true"></i>' + x[1] + '</span>'; }).join('') + '</p>' : '';
    return '<div class="nr-yrs"><div><ol class="nr-ys">' + h + '</ol>' + key + (d.caps && n > 1 ? '<p class="nr-x">The caps are the auction\'s settings. The ones past ' + A.season(S, 0) + ' aren\'t announced yet.</p>' : '') + '</div><div class="nr-dl"><h3>From this auction</h3>' + (rows ? '<ul>' + rows + '</ul>' : '<p class="nr-x">Nobody won, and nobody led on, so far.</p>') + '</div></div>';
  }

  // ------------------------------------------------------------------ what if I win him
  // the auction as it would be then: he is led by me at that price. Nothing else changes, and nothing is sent anywhere
  function then(S, t, id, amt) { return Object.assign({}, S, { lots: S.lots.map(function (l) { return l.id === id ? Object.assign({}, l, { by: t, bid: amt }) : l; }) }); }
  NR.then = then;
  function up(S, me) { return S.lots.filter(function (l) { return l.by !== me; }).sort(function (a, b) { return a.ends - b.ends || (a.id < b.id ? -1 : 1); }); }
  function askHtml(S, me, q, L) {
    if (!q.on) return '<button type="button" class="nr-ask" data-nr="if" data-k="nrif">What if I win somebody?</button>';
    var l = L.filter(function (x) { return x.id === q.id; })[0], nx = A.nextBid(S, l), cap = A.capFor(S, me, l.pid), full = A.room(S, me).spotsLeft < 1, term = A.term(S, q.amt), pay = A.payFor(S, me, l.pid, q.amt);
    return '<div class="nr-if" role="group" aria-label="What if I win him"><label>If I win <select data-nr="who" data-k="nrwho">' + L.slice().sort(function (a, b) { return (S.pool[a.pid] || {}).n < (S.pool[b.pid] || {}).n ? -1 : 1; }).map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === q.id ? ' selected' : '') + '>' + esc((S.pool[x.pid] || { n: x.pid }).n) + '</option>'; }).join('') + '</select></label>' +
      '<span class="nr-am">at <button type="button" class="btn sm" data-nr="less" data-k="nrl" aria-label="Less"' + (q.amt <= nx ? ' disabled' : '') + '>−</button><b class="num" aria-live="polite">' + fm(q.amt) + '</b><button type="button" class="btn sm" data-nr="more" data-k="nrm" aria-label="More">+</button></span><button type="button" class="btn sm" data-nr="if" data-k="nrif">✕ End</button>' +
      '<span class="nr-it">' + (full ? '<b class="bad">No open spot for him.</b>' : q.amt > cap ? '<b class="bad">More than you can bid: ' + fm(cap) + ' at most.</b>' : many(term, 'year') + ', to ' + yr(S, term - 1) + (pay < q.amt ? ', and you pay ' + fm(pay) + ' (hometown discount)' : '') + '. Nothing is bid.') + '</span></div>';
  }

  // ------------------------------------------------------------------ in its place
  function kept() { return U.store.get(KEY, {}) || {}; }
  function put(el, html) { if (el._nr === html || (DP.AU && DP.AU.listOpen && DP.AU.listOpen(el))) return; el._nr = html; var y = el.scrollTop, D = U.qsa('details', el).map(function (d) { return d.open; }), sel = U.qs('select', el), f = sel && document.activeElement === sel; (DP.keepFocus || function (r, fn) { fn(); })(el, function () { el.innerHTML = html; }); U.qsa('details', el).forEach(function (d, i) { if (D[i]) d.open = true; }); if (y) el.scrollTop = y; if (f && (sel = U.qs('select', el))) sel.focus({ preventScroll: true }); }
  // somebody picked a team elsewhere in the room (its line in "Everybody's money"): the picture kept under that key shows it with its next drawing
  NR.show = function (key, t) { (ST[key] = ST[key] || { q: {} }).t = t; };
  NR.mount = function (box, o) {
    css(); var st = ST[o.key] = ST[o.key] || { q: {} }, face = function () { return o.face ? o.face() : st.f || (st.f = kept()[o.key] === 'years' ? 'years' : 'spots'); };
    box.innerHTML = '<div class="nr' + (o.fill ? ' fill' : '') + '" data-nrk="' + esc(o.key) + '"><div class="nr-top">' + (o.team ? '' : '<select data-nr="team" data-k="nrt" aria-label="Whose roster"></select>') + (o.face ? '' : '<span class="nr-seg" role="group" aria-label="How to show it"><button type="button" data-nr="face" data-v="spots" data-k="nrs">Spots</button><button type="button" data-nr="face" data-v="years" data-k="nry">Seasons</button></span>') + '</div><ul class="nr-nums"></ul><div class="nr-w"></div><div class="nr-b"></div></div>';
    var root = box.firstChild, top = root.children[0], N = root.children[1], W = root.children[2], B = root.children[3], S = null, me = '', pick = U.qs('select', top), tap = null; if (o.team && o.face) top.hidden = true;
    var team = function () { var t = o.team ? o.team() : st.t; return t && A.team(S, t) ? t : me || S.teams[0].t; };
    root.addEventListener('change', function (e) {
      var k = e.target.dataset.nr; if (k === 'team') { st.t = e.target.value; draw(S); } else if (k === 'who') { ask(e.target.value); draw(S); }
    });
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-nr]'), k = b && b.dataset.nr; if (!b || b.tagName !== 'BUTTON' || !S) return;
      if (k === 'face') { st.f = b.dataset.v; var m = kept(); m[o.key] = st.f; U.store.set(KEY, m); B.scrollTop = 0; }
      else if (k === 'if') { if (st.q.on) st.q = {}; else ask(o.tapped && o.tapped()); }
      else if (k === 'less' || k === 'more') { var L = A.lot(S, st.q.id); if (L) st.q.amt = Math.max(A.nextBid(S, L), st.q.amt + (k === 'more' ? 1 : -1) * S.settings.step); }
      draw(S);
    });
    // (somebody I lead on is in the picture already)
    function ask(id) { var L = up(S, me), l = L.filter(function (x) { return x.id === id; })[0] || L[0]; st.q = l ? { on: 1, id: l.id, amt: A.nextBid(S, l) } : {}; tap = o.tapped ? o.tapped() : null; }
    // (what is pressed in here changes nothing else, so only this is drawn again, at once: the room's own drawing waits a moment when it's busy)
    function draw(now) {
      S = now; me = o.me() || ''; var t = team(), mine = !!me && t === me, q = st.q, L = mine && S.status !== 'done' ? up(S, me) : [], was, d, f = face();
      if (q.on) {   // (he follows the player somebody taps; sold, or mine by now: it ends by itself)
        var tp = o.tapped ? o.tapped() : null; if (tp && tp !== tap && L.some(function (l) { return l.id === tp; })) ask(tp); tap = tp; q = st.q;
        var l = L.filter(function (x) { return x.id === q.id; })[0]; if (!l) q = mine ? (st.q = {}) : {}; else q.amt = Math.max(q.amt, A.nextBid(S, l));
      }
      was = data(S, t); d = q.on ? data(then(S, t, q.id, q.amt), t, q.id) : was;
      if (pick) put(pick, (o.order ? o.order() : S.teams.map(function (x) { return x.t; }).sort(function (a, b) { return (b === me) - (a === me) || (A.name(S, a) < A.name(S, b) ? -1 : 1); })).map(function (x) { return '<option value="' + esc(x) + '">' + esc(A.name(S, x)) + (x === me ? ' (my team)' : '') + '</option>'; }).join('')); if (pick && pick.value !== t) pick.value = t;
      U.qsa('[data-nr=face]', top).forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === f)); });
      var slim = !q.on && (typeof o.slim === 'function' ? o.slim(mine) : !!o.slim); root.classList.toggle('slim', slim);
      root.classList.toggle('iffy', !!q.on); put(N, nums(S, d, q.on ? was : null, slim)); W.hidden = !L.length; put(W, L.length ? askHtml(S, me, q, L) : ''); put(B, f === 'years' ? years(q.on ? then(S, t, q.id, q.amt) : S, d, o, mine) : spots(S, d, o, mine));
    }
    return draw;
  };

  function css() {
    if (document.getElementById('nr-css')) return; var s = document.createElement('style'); s.id = 'nr-css';
    var hatch = function (c, a, b) { return 'repeating-linear-gradient(135deg,color-mix(in srgb,var(--' + c + ') ' + a + '%,var(--card)) 0 4px,color-mix(in srgb,var(--' + c + ') ' + b + '%,var(--card)) 4px 8px)'; };
    s.textContent =
      // (its letters grow with the place it has, up to a TV; where the box around it has a height of its own, not past that either)
      '.nr{container-type:inline-size}.nr>*{font-size:clamp(.75rem,min(1.45cqw,2.15cqh),1.9rem)}.nr p,.nr ul,.nr ol,.nr h3{margin:0;padding:0;list-style:none}.nr [hidden]{display:none}.nr .num{font-variant-numeric:tabular-nums}' +
      // (overflow: Safari counts a team's name that is longer than the picker as something to scroll to; the 4px are for the ring around what has the focus)
      '.nr-seg.adr-rf{display:flex;margin:0 0 7px}.nr-seg.adr-rf button{flex:1;padding-left:4px;padding-right:4px}.nr>.nr-top{display:flex;flex-wrap:wrap;gap:5px 8px;margin:-4px -4px 3px;padding:4px;overflow:hidden}.nr>.nr-top[hidden]{display:none}.nr-top select{flex:1 1 10em;min-width:0;max-width:22em;min-height:32px;padding:2px 6px;font-size:1em;font-weight:600}.nr-seg{display:inline-flex;flex:0 1 auto;border:1px solid var(--line);border-radius:var(--r-md);overflow:hidden}.nr-seg button{border:0;border-left:1px solid var(--line);background:none;color:var(--ink2);font:inherit;padding:4px 9px;min-height:30px;cursor:pointer}.nr-seg button:first-child{border-left:0}.nr-seg [aria-pressed=true]{background:var(--accent);color:var(--on-accent);font-weight:700}.nr-seg button:focus-visible{outline-offset:-3px}' +
      '.nr>.nr-nums{display:grid;grid-template-columns:repeat(5,minmax(0,auto));justify-content:space-between;gap:4px 14px;margin-bottom:7px}.nr-nums li>span{display:block;color:var(--ink2);line-height:1.2}.nr-nums b{font-size:1.35em;color:var(--ink)}.nr-nums b.bad{color:var(--bad)}.nr-nums small{color:var(--muted);font-size:max(.75rem,.85em);line-height:1.2;display:block}.nr-nums .nr-was{display:inline;text-decoration:none;white-space:nowrap}.nr.iffy .nr-nums{background:var(--info-bg);border-radius:var(--r-md);box-shadow:0 0 0 4px var(--info-bg)}' +
      // (beside numbers that say the rest already: one sentence)
      '.nr.slim>.nr-nums{display:block;color:var(--muted);line-height:1.35;margin-bottom:2px}.nr.slim .nr-nums :is(li,span,small){display:inline;font-size:1em;color:inherit;line-height:inherit}.nr.slim .nr-nums b{font-size:1em}.nr.slim .nr-nums li+li::before{content:" · "}.nr.slim .nr-nums li:nth-child(2)>span::after{content:":"}' +
      '.nr>.nr-w{margin-bottom:7px}.nr-ask{background:none;border:0;padding:3px 0;min-height:28px;color:var(--info);font:inherit;text-decoration:underline;text-underline-offset:2px;cursor:pointer}.nr-if{overflow:hidden;display:flex;flex-wrap:wrap;align-items:center;gap:5px 10px;padding:6px 8px;border:2px dotted var(--accent);border-radius:var(--r-md)}.nr-if label{display:flex;flex:1 1 12em;align-items:center;gap:6px;min-width:0;white-space:nowrap}.nr-if select{flex:1;min-width:0;min-height:30px;padding:2px 4px;font-size:1em}.nr-am{display:inline-flex;align-items:center;gap:6px}.nr-am .btn{min-width:30px;padding-left:4px;padding-right:4px;justify-content:center}.nr-am b{min-width:3.6em;text-align:center}.nr-it{flex:1 1 100%;color:var(--ink2)}' +
      '.nr-pic{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:7px 5px}.nr-pic section{grid-column:1/-1;display:flex;flex-direction:column;min-width:0}.nr-pic .nr-G{grid-column:span 2}.nr-pic .nr-B{grid-column:span 4}.nr .nr-pic h3,.nr .nr-dl h3{font-size:1em;font-weight:600;color:var(--ink2);margin:0 0 3px}.nr-c{color:var(--muted);font-weight:400}.nr-sh{color:var(--warn);font-weight:600}.nr-pic ul{flex:1;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));grid-auto-rows:1fr;gap:5px}.nr-pic .nr-G ul{grid-template-columns:repeat(2,minmax(0,1fr))}.nr-pic .nr-B ul{grid-template-columns:repeat(4,minmax(0,1fr))}' +
      '.nr-s{position:relative;display:flex;flex-direction:column;justify-content:space-between;gap:1px;min-width:0;min-height:3.05em;box-sizing:border-box;padding:.28em .4em;border:1px solid var(--axis);border-radius:var(--r-sm);background:var(--card2);line-height:1.2;overflow-wrap:anywhere}.nr-n{font-weight:700}.nr .nr-n .plink{display:inline;font:inherit;font-weight:700;padding:0;margin:0;text-align:left;white-space:normal;overflow-wrap:anywhere;color:inherit}.nr-s .plink::after{content:"";position:absolute;inset:-1px}.nr-s:has(.plink:focus-visible){outline:2px solid var(--accent);outline-offset:1px}.nr-s:has(.plink):hover{border-color:var(--ink2)}.nr-p{color:var(--muted);font-weight:400}.nr-m{display:flex;flex-wrap:wrap;justify-content:space-between;gap:0 5px;color:var(--ink2)}.nr-m b{font-weight:600;color:var(--ink)}.nr-u{color:var(--muted);white-space:nowrap}.nr-u i{font-style:normal;display:none}.nr-s:is(.won,.lead,.if) .nr-u,.nr-s:is(.won,.lead,.if) .nr-p{color:var(--ink2)}' +
      '.nr-s:has(.nr-g) .nr-n::before{content:"";float:right;width:.9em;height:1.1em}.nr-g b{color:var(--good)}.nr-s .nr-g{position:absolute;right:.3em;top:.2em;line-height:1}.nr-s .nr-w{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}' +
      '.nr-s.won,.nr-k.won{border:2px solid var(--good);background:color-mix(in srgb,var(--good) 17%,var(--card))}.nr-s.lead,.nr-k.lead{border:1px solid var(--good);border-left-width:4px;background:' + hatch('good', 17, 5) + '}.nr-s.call,.nr-k.call{border:2px dotted var(--warn);background:var(--card)}.nr-s.if,.nr-k.if{border:2px dotted var(--accent);background:' + hatch('accent', 24, 8) + '}.nr-s.call .nr-g b,.nr-k.call{color:var(--warn)}.nr-s.if .nr-g b,.nr-k.if{color:var(--accent)}.nr-s.open,.nr-k.open{border:1.5px dashed var(--faint);background:none;color:var(--muted)}.nr-s.open{align-items:center;justify-content:center}' +
      '.nr-key{display:flex;flex-wrap:wrap;gap:3px 12px;color:var(--muted);font-size:max(.75rem,.88em)}.nr .nr-key{margin-top:7px}.nr-key span{display:inline-flex;align-items:center;gap:5px}.nr-k{display:inline-grid;place-items:center;flex:none;width:1.6em;height:1.25em;box-sizing:border-box;border:1px solid var(--axis);border-radius:3px;background:var(--card2);font-style:normal;font-weight:700;font-size:max(.75rem,.8em);line-height:1;color:var(--good)}.nr .nr-x{margin-top:5px;color:var(--muted);font-size:max(.75rem,.88em)}.nr .nr-x.warn{color:var(--warn)}.nr-x summary{cursor:pointer;min-height:24px}' +
      // (the spots share the height, as far as that helps: past that they'd only be tall and empty)
      '.nr.fill{min-height:100%;display:flex;flex-direction:column}.nr.fill>.nr-b{flex:1;display:flex;flex-direction:column}.nr.fill .nr-pic{flex:1 0 auto;min-height:min-content;max-height:38em;grid-template-rows:minmax(auto,2fr) minmax(auto,1fr) minmax(auto,1fr)}' +
      // season by season
      '.nr-yrs{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:10px 26px;align-items:start}.nr-ys{display:grid;gap:9px}.nr-yh{display:flex;justify-content:space-between;gap:8px;line-height:1.3}.nr-yh>b,.nr-yh span>b{font-size:1.12em}.nr-yp{color:var(--ink2)}.nr-yb{color:var(--muted)}.nr-yb b{color:var(--ink2);font-weight:600}' +
      '.nr-bar{display:flex;height:1.15em;margin:2px 0 3px;border:1px solid var(--axis);border-radius:4px;overflow:hidden;background:var(--card)}.nr-bar i{flex:0 1 0;min-width:0;box-sizing:border-box}.nr-bar .on,.nr-k.bar.on{background:color-mix(in srgb,var(--ink2) 62%,var(--card))}.nr-bar .call,.nr-k.bar.call{border:0;background:' + hatch('ink2', 52, 12) + '}.nr-bar .dead,.nr-k.bar.dead{background:repeating-linear-gradient(90deg,var(--muted) 0 1px,var(--card) 1px 4px)}.nr-bar .won,.nr-k.bar.won{border:0;background:var(--good)}.nr-bar .lead,.nr-k.bar.lead{border:0;background:' + hatch('good', 75, 18) + '}.nr-bar .if,.nr-k.bar.if{border:0;background:' + hatch('accent', 85, 22) + '}.nr-bar i+i:not(.room){box-shadow:inset 1px 0 0 var(--card)}.nr-bar i:nth-last-child(2):not(.room),.nr-bar i:last-child:not(.room){border-right:2px solid var(--ink)}' +
      '.nr-dl li{display:grid;gap:2px;padding:5px 0;border-top:1px solid var(--line2)}.nr-dl .nr-m{display:block}.nr-dl .nr-g{font-weight:400;color:var(--muted)}.nr-t{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:2px;height:.45em}.nr-t i{border-radius:2px;background:var(--line2)}.nr-t .won{background:var(--good)}.nr-t .lead{background:' + hatch('good', 75, 18) + '}.nr-t .if{background:' + hatch('accent', 85, 22) + '}' +
      // narrower: three across, then two; the two things of the season face under each other
      '@container (min-width:760px){.nr-u i{display:inline}.nr-key .nr-ku{display:none}}@container (min-width:900px){.nr-s .nr-w{position:static;width:auto;height:auto;clip-path:none;font-size:max(.75rem,.8em);color:var(--ink2)}.nr-s .nr-g{position:static;display:flex;gap:.3em;align-items:baseline;line-height:1.2}.nr-s:has(.nr-g) .nr-n::before{content:none}}' +
      '@container (max-width:599px){.nr-yrs{grid-template-columns:minmax(0,1fr)}.nr.fill .nr-pic{max-height:56em;display:flex;flex-direction:column}.nr.fill .nr-pic section{flex:1 0 auto}.nr.fill .nr-pic .nr-F{flex-grow:4}.nr.fill .nr-pic .nr-D{flex-grow:2}.nr-pic ul{grid-auto-rows:auto}.nr-pic{grid-template-columns:repeat(3,minmax(0,1fr))}.nr-pic ul,.nr-pic .nr-B ul{grid-template-columns:repeat(3,minmax(0,1fr))}.nr-pic :is(.nr-G,.nr-B){grid-column:1/-1}.nr-pic .nr-G ul{grid-template-columns:repeat(3,minmax(0,1fr))}.nr>.nr-nums{grid-template-columns:repeat(3,minmax(0,auto))}}' +
      '.aur-ros{margin:10px 0}.aur-ros>summary{cursor:pointer;font-weight:700;min-height:32px;display:list-item;padding:5px 0}@container (max-width:329px){.nr>.nr-nums{display:block}.nr:not(.slim)>.nr-nums>li{display:flex;flex-direction:row-reverse;align-items:baseline;gap:8px;padding:1px 0}.nr:not(.slim)>.nr-nums>li>small{flex:1 1 0;min-width:0}.nr:not(.slim)>.nr-nums>li>span{text-align:right}.nr:not(.slim)>.nr-nums b{font-size:1.15em}.nr-top select{max-width:none;flex-basis:7em}.nr-top .nr-seg button{padding-left:7px;padding-right:7px}.nr-pic{gap:6px 4px}.nr-pic ul{gap:4px}.nr-s{padding:.22em .28em}.nr-s :is(.nr-n,.nr-m){letter-spacing:-.035em}.nr-m{column-gap:2px}.nr-s.call:has(.nr-g) .nr-n::before{content:none}.nr-s.lead{border-left-width:3px}.nr-s.call .nr-g{top:auto;bottom:.2em}}' +
      '@container (max-width:264px){.nr-top .nr-seg{flex:1 1 100%}.nr-seg button{flex:1}.nr.fill .nr-pic{max-height:none}.nr-pic{grid-template-columns:minmax(0,1fr)}.nr-pic ul,.nr-pic .nr-B ul,.nr-pic .nr-G ul{grid-template-columns:repeat(2,minmax(0,1fr))}}@container (max-width:164px){.nr-pic ul,.nr-pic .nr-B ul,.nr-pic .nr-G ul{grid-template-columns:minmax(0,1fr)}}' +
      '@media (pointer:coarse){.nr-seg button,.nr-top select,.nr-if select,.nr-if .btn,.nr-ask{min-height:40px}.nr-s{min-height:44px}}';
    document.head.appendChild(s);
  }
})();
