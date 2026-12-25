/* Dynasty Puck HQ (staging) - Rooms to try: the same auction drawn in different ways, for the commissioner and the managers to
   click through and compare before one of them is built for real. Every room runs the real rules (auction-core.js) in this browser,
   against the computer, with practice money. A room says whom it was drawn for; the same five short things to do in each, timed, and
   three questions make the rooms comparable. The answers stay on the device until somebody copies them; "Everybody's answers" adds
   up what people sent. No room shows what a player is projected to cost (the owner, December 24, 2026).
   The rooms themselves: rooms-kinds.js (DP.rooms.add). What a room gets to draw with: `c` below. Docs: docs/AUCTION_ROOMS_TO_TRY.md */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, E = DP.E, A, fm;
  // (this file is a part of the site of its own and can be here before the auction's rules: they are taken when a room is drawn)
  function rules() { A = window.DPA; fm = c.fm = A.fmtM; }
  var R = DP.rooms = { list: [], by: {} }, KEY = 'rooms', X = null, box = null, timer = null, sheet = null, seen = -1;
  R.add = function (r) { R.list.push(r); R.by[r.k] = r; };
  var many = function (n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); };

  // ================================================================== the practice auction behind every room
  // slow: 24 hours a player, three up per team, as our auctions usually run; it starts a day and a half in, and time runs 60 times as
  // fast unless somebody says otherwise. live: an evening, a minute and a half a player
  var KINDS = {
    slow: { n: 'Our usual one: 24 hours a player', set: { openSecs: 86400, extSecs: 12 * 3600, nomPerTeam: 3, maxLots: 0 }, warm: 37 * 3600, step: 600, speed: 60, away: 8 * 3600 },
    live: { n: 'One evening: 90 seconds a player', set: { openSecs: 90, extSecs: 20, nomPerTeam: 1, maxLots: 10 }, warm: 240, step: 2, speed: 1, away: 60 }
  };
  // the same auction for everybody who tries: numbers from a fixed start, not from chance
  function dice(seed) { var a = seed; return function () { a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function hash01(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; }
  // what a computer team would pay (its own taste); nobody sees it
  function taste(S, t, pid) { return Math.max(100, Math.round((S.pool[pid].v || 100) * (0.7 + 0.55 * hash01('r' + t + pid)) / 10) * 10); }
  var by = function (t) { return { t: t }; }, CM = { t: null, c: 1 };
  // real ("Build your room"): every team with its own cap space, contracts and open spots, as the auction of the summer would begin if it began
  // today; decisions nobody has made yet stay open, so the roster piece has them to show
  function make(kind, me, real) {
    var K = KINDS[kind], hq = DP.AU.hqSetup(), set = hq.settings, now = Date.now(), t0 = now - K.warm * 1000, rnd = dice(20261224), k;
    for (k in K.set) set[k] = K.set[k];
    set.name = 'Practice auction'; set.extMode = 'least'; set.sleep.on = false; set.startAt = 0; set.nomSecs = 0; set.nomMode = 'tokens'; if (!real) set.caps = []; set.stepTiers = []; set.step = 10; set.unit = 10;
    // practice money, the same for every team, in the example rooms: it's the room that is being tried, not a team's real cap
    var teams = real ? hq.teams : hq.teams.map(function (t) { return { t: t.t, name: t.name, abbr: t.abbr, color: t.color, budget: 4500, spots: 9 }; });
    var S = A.create({ id: 'rooms-' + kind, settings: set, teams: teams, pool: hq.pool.slice(0, 190) }, t0);
    A.apply(S, { at: t0, by: CM, a: { type: 'cm.start', force: 1 } });
    A.apply(S, { at: t0 + 1000, by: CM, a: { type: 'chat', text: kind === 'slow' ? 'We\'re on. Three players up per team, 24 hours each. A new high bid leaves at least 12 hours.' : 'We\'re on. One player up per team, 90 seconds each. A new high bid leaves at least 20 seconds.' } });
    // (a real team can have two open spots: whoever tries it has at least one, and half of them, still to fill)
    var had = Math.max(1, Math.ceil(A.room(S, me).spotsLeft / 2)), mayI = function () { return !real || A.room(S, me).spotsLeft > had; };
    for (var t = t0 + K.step * 1000, said = 0; t <= now; t += K.step * 1000) {
      A.tick(S, t); said = tally(S, t, said);
      for (var i = 0; i < teams.length; i++) {
        var x = teams[i].t; if (rnd() > (kind === 'slow' ? 0.07 : 0.12) || A.canNominate(S, x, t)) continue;
        if (x === me && !mayI()) continue;
        if (x === me && A.openBy(S, me) >= set.nomPerTeam - (kind === 'slow' ? 1 : 0)) continue;   // (one is left for the person trying)
        var L = Object.keys(S.pool).filter(function (p) { return A.available(S, p); }).sort(function (a, b) { return taste(S, x, b) - taste(S, x, a); }), pid = L[Math.floor(rnd() * Math.min(14, L.length))];
        if (pid) A.apply(S, { at: t, by: by(x), a: { type: 'nominate', pid: pid, amt: 100 } });
      }
      for (var j = 0; j < 2; j++) if (S.lots.length && rnd() < 0.5) { var L1 = S.lots[Math.floor(rnd() * S.lots.length)], w1 = teams[Math.floor(rnd() * teams.length)].t; if (w1 !== me || mayI()) bot(S, t, L1, w1, rnd, real && w1 === me); }
    }
    // (you looked last a while ago: what happened since is there to be told, and the chat has something new)
    return { S: S, me: me, kind: kind, own: !!real, base: now, real: Date.now(), speed: K.speed, mem: 0, rnd: rnd, t0: Date.now(), said: said, looked: now - K.away * 1000, read: now - K.away * 1000 };
  }
  // the commissioner says in the chat how far along it is, every ten sales: what the numbers say, so there's something to read
  function tally(S, t, said) {
    var n = S.done.length; if (n < said + 10) return said;
    var open = S.teams.reduce(function (a, x) { return a + Math.max(0, A.room(S, x.t).spotsLeft); }, 0);
    A.apply(S, { at: t, by: CM, a: { type: 'chat', text: n + ' players sold so far. ' + many(open, 'spot') + ' still open in the league.' } }); return n;
  }
  // a computer team's move on one player: a max up to its taste, or the next bid
  function bot(S, t, L, who, rnd, plain) {   // plain: only the next bid (a max goes on by itself, into the last open spot)
    if (L.by === who) return false;
    var v = taste(S, who, L.pid), nx = A.nextBid(S, L); if (v < nx || hash01(who + L.pid) < 0.4) return false;
    var a = rnd() < 0.5 && !plain ? { type: 'max', pid: L.pid, amt: v } : { type: 'bid', lot: L.id, pid: L.pid, amt: nx };
    return A.apply(S, { at: t, by: by(who), a: a }).ok;
  }
  function now() { return X ? Math.round(X.base + (Date.now() - X.real) * X.speed) : Date.now(); }
  function speed(n) { X.base = now(); X.real = Date.now(); X.speed = n; }
  function tick() {
    if (!X || !box || !box.isConnected) { stop(); if (ROOT.classList.contains('rm-full')) full(false); return; }   // (somebody went to another page)
    if (document.visibilityState === 'hidden') { X.base = now() - X.speed * 500; X.real = Date.now(); return; }   // (nothing runs away while nobody looks)
    var t = now(), S = X.S, r = X.rnd, had = S.done.length; A.tick(S, t); X.said = tally(S, t, X.said);
    S.done.slice(had).forEach(function (d) { if (d.by === X.me) U.toast('You won ' + c.P(d.pid).n + ' for ' + fm(d.bid) + ', ' + many(d.term, 'year'), 5000); });
    if (Date.now() >= X.mem) {
      X.mem = Date.now() + 1400 + r() * 2600;
      var T = S.teams.map(function (x) { return x.t; }).filter(function (x) { return x !== X.me; });
      if (r() < 0.3) { var w = T[Math.floor(r() * T.length)]; if (!A.canNominate(S, w, t)) { var L = Object.keys(S.pool).filter(function (p) { return A.available(S, p); }).sort(function (a, b) { return taste(S, w, b) - taste(S, w, a); }); if (L.length) A.apply(S, { at: t, by: by(w), a: { type: 'nominate', pid: L[Math.floor(r() * Math.min(8, L.length))], amt: 100 } }); } }
      else if (S.lots.length) for (var i = 0; i < 6; i++) if (bot(S, t, S.lots[Math.floor(r() * S.lots.length)], T[Math.floor(r() * T.length)], r)) break;
    }
    if (S.v !== seen) draw(); else clocks();
    task(t);
  }
  function stop() { if (timer) clearInterval(timer); timer = null; }

  // ================================================================== what a room draws with
  var c = R.c = {
    get S() { return X.S; }, get me() { return X.me; }, get kind() { return X.kind; }, now: now, fm: fm, esc: esc, many: many, icon: ui.icon,
    set: function (k, v) { X.st = X.st || {}; X.st[k] = v; }, get: function (k, d) { return X.st && X.st[k] !== undefined ? X.st[k] : d; },   // what's open or picked in this room
    lots: function () { return X.S.lots.slice().sort(function (a, b) { return a.ends - b.ends || (a.id < b.id ? -1 : 1); }); },
    P: function (pid) { return X.S.pool[pid] || { n: pid }; },
    pos: function (pid) { return A.sheetPos((X.S.pool[pid] || {}).pos); },
    nm: function (pid, short) { var p = c.P(pid), n = short ? p.n.replace(/^(\S)\S*\s+/, '$1. ') : p.n; return E && E.byId[pid] ? ui.plink(E.byId[pid], n) : esc(n); },
    sub: function (pid, short) { var p = c.P(pid); return esc([p.pos, p.nhl, p.age && !short ? 'age ' + p.age : ''].filter(Boolean).join(' · ')); },
    // his real numbers this season: what happened, no projection
    line: function (pid) { var p = E && E.byId[pid], y = p && p.ytd, G = c.pos(pid) === 'G'; if (!y || !y[0]) return ''; return G ? y[0] + ' GP, ' + y[1] + ' W, ' + (+y[3]).toFixed(3).replace(/^0/, '') : y[0] + ' GP, ' + y[2] + ' G, ' + y[3] + ' A'; },
    // the same with the rest of the league's categories, for the bid box
    nums: function (pid) { var y = ((E && E.byId[pid]) || {}).ytd, l = c.line(pid); if (!l) return 'No NHL games this season'; return 'This season: ' + (c.pos(pid) === 'G' ? l + ', ' + (+y[2]).toFixed(2) + ' GAA, ' + y[4] + ' SHO' : l + ', ' + y[5] + ' SOG, ' + y[6] + ' STP, ' + y[7] + ' Hit, ' + y[8] + ' Blk, ' + y[9] + ' Tk, ' + y[4] + ' PIM'); },
    // what a bid would cost you: less with your hometown discount on him
    pay: function (pid, bid) { return A.payFor(X.S, X.me, pid, bid); }, home: function (pid) { return A.htdTeam(X.S, pid) === X.me && X.S.settings.htdPct > 0; },
    team: function (t) { return A.team(X.S, t) || { t: t, name: t, abbr: t }; },
    tn: function (t) { return t === X.me ? 'You' : esc(c.team(t).name); },
    badge: function (t) { var x = c.team(t); return U.roomBadge(Object.assign({ t: t }, x), 'sm').replace('<span ', '<span title="' + esc(x.name) + '" ') || '<span class="tbadge sm" style="--tc:' + esc(x.color || '#555') + '" title="' + esc(x.name) + '" aria-hidden="true">' + esc(x.abbr) + '</span>'; },
    who: function (t, short) { return '<span class="rm-who">' + c.badge(t) + ' <span>' + (short && t !== X.me ? esc(c.team(t).abbr) : c.tn(t)) + '</span></span>'; },
    // on this player you lead ('lead'), were outbid ('out'), or neither ('')
    at: function (L) { return L.by === X.me ? 'lead' : X.S.log.some(function (e) { return e.l === L.id && e.t === X.me && (e.k === 'bid' || e.k === 'auto' || e.k === 'open'); }) ? 'out' : ''; },
    left: function (ms) { if (ms <= 0) return 'closing'; var s = Math.ceil(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return d ? d + 'd ' + h + 'h' : h ? h + 'h ' + (m < 10 ? '0' : '') + m + 'm' : m ? m + 'm ' + (s % 60 < 10 ? '0' : '') + s % 60 + 's' : s + 's'; },
    clk: function (L) { return '<span class="rm-clk num" data-end="' + L.ends + '">' + c.left(L.ends - now()) + '</span>'; },
    soon: function (L) { return L.ends - now() < X.S.settings.openSecs * 1000 / (X.kind === 'slow' ? 12 : 6); },
    when: function (ms) { var d = new Date(ms), n = new Date(now()); return (d.toDateString() === n.toDateString() ? '' : d.toLocaleDateString([], { weekday: 'short' }) + ' ') + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); },
    ago: function (ms) { var s = (now() - ms) / 1000; return s < 60 ? 'now' : s < 3600 ? Math.floor(s / 60) + 'm ago' : s < 86400 ? Math.floor(s / 3600) + 'h ago' : Math.floor(s / 86400) + 'd ago'; },
    next: function (L) { return A.nextBid(X.S, L); },
    can: function (L) { return A.capFor(X.S, X.me, L.pid) >= A.nextBid(X.S, L); },
    // one tap: the next bid. more: the box with an amount, a max and what it does to the money
    btn: function (L, small) {
      if (L.by === X.me) return '<button type="button" class="btn sm rm-lead" data-more="' + L.id + '" data-k="b' + L.id + '">' + (small ? '✓ ' + fm(L.bid) : '✓ You lead at ' + fm(L.bid)) + '</button>';
      return c.can(L) ? '<button type="button" class="btn sm' + (X.room.calm && c.at(L) !== 'out' ? '' : ' primary') + '" data-bid="' + L.id + '" data-k="b' + L.id + '" aria-label="Bid ' + fm(c.next(L)) + ' on ' + esc(c.P(L.pid).n) + '">' + (small ? '' : 'Bid ') + fm(c.next(L)) + '</button>' : '<span class="small muted">' + (A.room(X.S, X.me).spotsLeft < 1 ? 'roster full' : 'over your money') + '</span>';
    },
    more: function (L, t) { return '<button type="button" class="btn sm ghost" data-more="' + L.id + '" data-k="m' + L.id + '" aria-label="Bid another amount on ' + esc(c.P(L.pid).n) + '">' + (t || '…') + '</button>'; },
    put: function (t, cls) { var why = A.canNominate(X.S, X.me, now()); return '<button type="button" class="btn sm ' + (cls || '') + '" data-put="1" data-k="put"' + (why ? ' aria-disabled="true" title="' + esc(why) + '"' : '') + '>' + (t || 'Put a player up') + '</button>'; },
    noms: function () { return Math.max(0, X.S.tok[X.me] || 0); },
    // a team's money: m left, s open spots, max the most it can bid on one player, won and leads (lists)
    money: function (t) { var r = A.room(X.S, t); return { m: r.money, s: r.spotsLeft, max: A.capFor(X.S, t, ''), won: X.S.done.filter(function (d) { return A.holder(d) === t && !d.ret; }), leads: X.S.lots.filter(function (l) { return l.by === t; }), budget: c.team(t).budget }; },
    teams: function () { return X.S.teams.map(function (x) { return x.t; }); },
    term: function (bid) { var n = A.term(X.S, bid); return many(n, 'year'); },
    // what happened, newest first: {at, k, t, pid, html}
    feed: function (n, f) {
      var out = [], G = X.S.log;
      for (var i = G.length - 1; i >= 0 && out.length < n; i--) {
        var e = G[i], h = '';
        if (e.k === 'open') h = c.who(e.t) + ' put up ' + c.nm(e.p);
        else if (e.k === 'bid' || e.k === 'auto') h = c.who(e.t) + ' bid <b class="num">' + fm(e.a) + '</b> on ' + c.nm(e.p);
        else if (e.k === 'sold') h = '<b>Sold:</b> ' + c.nm(e.p) + ' to ' + c.who(e.t) + ' for <b class="num">' + fm(e.a) + '</b>, ' + many(e.term, 'year') + (e.pay != null && e.pay !== e.a ? ' (pays ' + fm(e.pay) + ', hometown discount)' : '');
        else if (e.k === 'chat') h = (e.t ? c.who(e.t) : '<b>Commissioner</b>') + ': ' + esc(e.x);
        else continue;
        var x = { at: e.at, k: e.k, t: e.t, pid: e.p, a: e.a, l: e.l, html: h }; if (!f || f(x)) out.push(x);
      }
      return out;
    },
    // what happened to you since you last looked: won, went to another team although you had bid, outbid on, messages. {at, won, lost, out, msgs}
    since: function () {
      var o = { at: X.looked, won: [], lost: [], msgs: 0 }, mine = {}, up = {};
      X.S.log.forEach(function (e) { var b = e.k === 'bid' || e.k === 'auto' || e.k === 'open'; if (b && e.t === X.me) mine[e.l] = 1; if (e.at <= X.looked) return; if (b && e.t !== X.me) up[e.l] = 1; if (e.k === 'sold') { if (e.t === X.me) o.won.push(e); else if (mine[e.l]) o.lost.push(e); } else if (e.k === 'chat' && e.t !== X.me) o.msgs++; });
      o.out = c.lots().filter(function (l) { return up[l.id] && c.at(l) === 'out'; }); return o;
    },
    // messages you haven't seen; when the chat is on the screen they're read (read, below)
    unread: function () { return X.S.log.filter(function (e) { return e.k === 'chat' && e.t !== X.me && e.at > X.read; }).length; },
    avail: function () { return Object.keys(X.S.pool).filter(function (p) { return A.available(X.S, p); }).sort(function (a, b) { return c.P(a).n < c.P(b).n ? -1 : 1; }); },
    act: act, bid: bidNow, held: held, redraw: function () { draw(1); }
  };
  function act(a, okMsg) {
    var r = A.apply(X.S, { at: now(), by: by(X.me), a: a }), t; if (!r.ok) U.toast(r.err); else if (okMsg) { t = typeof okMsg === 'function' ? okMsg() : okMsg; U.toast(t, t.length > 60 ? 5000 : 2200); }
    if (r.ok) { X.did = X.did || {}; X.did[a.type] = Date.now(); if (a.type !== 'chat') tapped = Date.now(); }
    draw(); return r.ok;
  }
  function lot(id) { return X.S.lots.filter(function (l) { return l.id === id; })[0]; }
  function sold(id) { var d = X.S.done.filter(function (x) { return x.id === id; })[0]; return d ? (d.by === X.me ? 'You won ' + c.P(d.pid).n : c.P(d.pid).n + ' is sold: ' + c.team(d.by).name) + ', ' + fm(d.bid) : 'He isn\'t up any more'; }
  // a bid: the next one, or this amount. typed: written out, so not a tap that may have missed; then: when it's in
  function bidNow(id, amt, typed, then) {
    var L = lot(id); if (!L) { U.toast(sold(id)); return; } if (!typed && held(id)) return;
    var a = amt || c.next(L), nx = c.next(L), t = A.term(X.S, a), go = function () { put(id, L.pid, a, then); };
    // (far over the next bid, 15 for 1.5: the real room's limit, isJump in pages-auctionroom.js, and it asks there too)
    if (L.by !== X.me && a >= 2 * nx && a >= nx + 200 && a <= A.capFor(X.S, X.me, L.pid)) ui.ask(fm(a) + ' on ' + c.P(L.pid).n + '? ' + fm(nx) + ' takes the lead now. A bid of ' + fm(a) + ' makes that his price right away, ' + (t === 8 || t === 11 ? 'an ' : 'a ') + t + '-year deal, even if nobody else wants him.', 'Bid ' + fm(a), { careful: true, no: 'Go back' }).then(function (yes) { if (yes && X) go(); });
    else go();
  }
  function put(id, pid, a, then) {
    if (act({ type: 'bid', lot: id, pid: pid, amt: a }, function () { return told(id, pid, 'You bid ' + fm(a) + ' on ' + c.P(pid).n); }) && then) then();
  }
  // what a bid or a max did: another team's private max can answer in the same moment, so it's read after, not taken for granted
  function told(id, pid, what, max) {
    var L = lot(id), n = c.P(pid).n; if (!L) return what; if (L.by === X.me) return max ? what + '. You lead at ' + fm(L.bid) : 'You lead on ' + n + ' at ' + fm(L.bid);
    return (max ? what + ', but ' : 'Outbid at once on ' + n + ': ') + c.team(L.by).name + ' still leads at ' + fm(L.bid) + '. Their private max is higher, or as high and set first';
  }

  // A tap is for the player it was aimed at (the real room's rule: guard in pages-auctionroom.js). For 1.5 seconds after a drawing, a tap on
  // a spot where something else stood just before is no bid; nor is one for 1 second after the price or the leader changed; and it says why.
  // own: you moved them yourself (a filter, a tab), so only a double tap is stopped. The second tap of a double tap is no bid anywhere, and
  // says nothing: the message of the first one stays
  var WAS = [], SHOWN = {}, FRESH = {}, TAP = null, tapped = 0;
  function spots() {
    return U.qsa('button,a,select,input,summary', box).map(function (b) { var r = b.getBoundingClientRect(), d = b.dataset; return { id: d.bid || d.id || d.let || d.more || d.k || b.textContent, x: r.left, y: r.top, r: r.right, b: r.bottom }; }).filter(function (p) { return p.r > p.x && p.b > 0 && p.y < window.innerHeight; });
  }
  function still(change, own) {
    var n = Date.now(), P = {}; WAS = WAS.filter(function (w) { return n - w.t < 1500; }); WAS.push({ t: n, own: own, at: spots() }); change();
    X.S.lots.forEach(function (L) { var p = P[L.id] = L.bid + ':' + L.by; if (SHOWN[L.id] && SHOWN[L.id] !== p) FRESH[L.id] = n; }); SHOWN = P;
  }
  function held(id) {
    var n = Date.now(), L = lot(id), moved; if (n - tapped < 400) return true; if (!L) return false;
    if (n - (FRESH[id] || 0) < 1000 || SHOWN[id] && SHOWN[id] !== L.bid + ':' + L.by) { U.toast('The bid on ' + c.P(L.pid).n + ' just changed: ' + fm(L.bid) + ', ' + (L.by === X.me ? 'you lead' : c.team(L.by).name + ' leads') + '. Tap again if you still want to', 4000); return true; }
    if (TAP) WAS.forEach(function (w) { if (n - w.t < (w.own ? 400 : 1500) && w.at.some(function (p) { return p.id !== id && TAP[0] >= p.x && TAP[0] <= p.r && TAP[1] >= p.y && TAP[1] <= p.b; })) moved = Math.max(moved || 0, w.own ? 1 : 2); });
    if (moved === 2) U.toast('The players just moved, and this is ' + c.P(L.pid).n + '. Tap again if you still want to', 4000);
    return !!moved;
  }

  // draws the room again, without taking away what somebody is typing, where they scrolled or which button the keyboard is on
  // (not between a finger going down and coming up: the button under it would be another one by then, and the tap would be lost)
  function draw(own) { if (!X || !box || !box.isConnected) return; if (!own && Date.now() - down < 1500) seen = -1; else still(paint, own); }
  var down = 0; window.addEventListener('pointerup', function () { down = 0; }, true); window.addEventListener('pointercancel', function () { down = 0; }, true);
  function paint() {
    seen = X.S.v; var r = X.room; if (r.paint) { r.paint(c); clocks(); if (sheet) sheetNow(); return; }
    var talk = U.qs('[data-talk]', box), end = !talk || !talk.clientHeight || talk.scrollHeight - talk.scrollTop - talk.clientHeight < 40;   // (the newest message in sight, unless somebody is reading further up)
    repaint(box, r.draw(c), function (scr) { if (end && (talk = U.qs('[data-talk]', box))) talk.scrollTop = talk.scrollHeight; if (r.after) r.after(box, c, scr); });
    clocks(); if (sheet) sheetNow();
  }
  // other HTML in an element: what somebody typed, where they scrolled and what the keyboard is on stay
  function repaint(el, html, after) {
    var f = document.activeElement, k = f && el.contains(f) ? f.getAttribute('data-k') : null, val = {}, scr = {}, sel = f && f.selectionStart !== undefined && f.type !== 'range' ? f.selectionStart : null;
    U.qsa('input[data-k],textarea[data-k]', el).forEach(function (i) { val[i.getAttribute('data-k')] = i.value; });
    U.qsa('[data-scr]', el).forEach(function (s) { scr[s.getAttribute('data-scr')] = [s.scrollLeft, s.scrollTop]; });
    el.innerHTML = html;
    U.qsa('input[data-k],textarea[data-k]', el).forEach(function (i) { var v = val[i.getAttribute('data-k')]; if (v !== undefined && !i.hasAttribute('data-own')) i.value = v; });
    U.qsa('[data-scr]', el).forEach(function (s) { var p = scr[s.getAttribute('data-scr')]; if (p) { s.scrollLeft = p[0]; s.scrollTop = p[1]; } if (/^(bd|cols|hrs)$/.test(s.getAttribute('data-scr'))) DP.rowFade(s); });
    if (after) after(scr);
    if (k) { var g = U.qsa('[data-k]', el).filter(function (e) { return e.getAttribute('data-k') === k; })[0]; if (g) { g.focus({ preventScroll: true }); if (sel !== null && g.setSelectionRange) try { g.setSelectionRange(sel, sel); } catch (e) { /* a number box has no caret to set */ } } }
  }
  function clocks() {
    var n = now(); U.qsa('[data-end]', box).concat(sheet ? U.qsa('[data-end]', sheet.el) : []).forEach(function (e) { var ms = +e.getAttribute('data-end') - n, t = c.left(ms); if (e.textContent !== t) e.textContent = t; e.classList.toggle('hot', ms < X.S.settings.openSecs * 1000 / (X.kind === 'slow' ? 24 : 6)); });
    U.qsa('[data-pct]', box).forEach(function (e) { e.style.width = Math.max(0, Math.min(100, (+e.getAttribute('data-pct') - n) / (X.S.settings.openSecs * 10))) + '%'; });
    if (X.room.tick) X.room.tick(box, c);
    var tk = U.qs('[data-talk]', box), q = tk && tk.clientHeight ? tk.getBoundingClientRect() : null; if (q && q.top < window.innerHeight - 40 && q.bottom > 90 && !document.hidden) X.read = n;
    var k = c.unread(); U.qsa('[data-unread]', box).forEach(function (e) { var t = k ? k + ' new' : ''; if (e.textContent !== t) e.textContent = t; });
  }

  // ------------------------------------------------------------------ the bid box, and putting a player up: the same in every room
  function open(html, L) {
    var body = ui.modal(html); body.classList.add('rm-box'); sheet = { at: Date.now(), el: body, id: L ? L.id : null, top: body.querySelector('h2') };
    body.onclick = onClick; body.oninput = function (e) { closed(); if (e.target.id === 'rm-amt') sheetNow(); if (e.target.id === 'rm-find') found(); };
    body.onkeydown = function (e) { if (e.key === 'Enter' && e.target.id === 'rm-amt') { e.preventDefault(); var b = U.qs('[data-say=bid]', body); if (b) b.click(); } };
  }
  // a rival's roster and money, kept up to date while it's open
  function teamNow() { var e = U.qs('#rm-tm', sheet.el), h = R.roster(c, sheet.team), k = h.replace(/(data-end="\d+">)[^<]*/g, '$1'); if (sheet.was !== k) { sheet.was = k; e.innerHTML = h; } }
  // another part of the room: from its beginning, when the page was scrolled down in the one before
  function top() { var t = U.qs('.rm-tabs', box), p = U.qsa('.rm-in', box).filter(function (e) { return e.offsetParent; })[0]; if (!t || !p) return; var d = p.getBoundingClientRect().top - t.getBoundingClientRect().bottom - 8; if (d >= 0) d = Math.min(p.getBoundingClientRect().bottom + 64 - window.innerHeight, t.getBoundingClientRect().top - 60); if (d < 0 || d > 8 && window.innerWidth < 1100) window.scrollBy(0, d); }
  // on a phone what you opened can stand above the screen, or below it
  function show(q, far) { var e = q && U.qs(q, box); if (!e) return; var r = e.getBoundingClientRect(); if (far || r.top < 60 || r.top > window.innerHeight - 80) e.scrollIntoView({ block: far ? 'center' : 'start' }); }
  // shut, or another window took its place (a player's card opened from it)
  function closed() { if (sheet && (!U.qs('#modal-bg').classList.contains('open') || !sheet.el.contains(sheet.top))) { sheet.el.onclick = sheet.el.oninput = sheet.el.onkeydown = null; sheet.el.classList.remove('rm-box'); sheet = null; } }
  function shut() { ui.closeModal(); closed(); }
  function more(id) {
    var L = lot(id); if (!L) { U.toast(sold(id)); return; } if (X.room.more && X.room.more(id)) return;
    open(boxHtml(L, 'rm-'), L); sheet.n = c.P(L.pid).n; sheetNow();
  }
  // what's in the box (id: rm- in the window, another start when it stands in a room)
  function boxHtml(L, id) {
    var mx = A.myMax(X.S, X.me, L.pid);
    return '<h2>' + c.nm(L.pid) + '</h2><p class="muted small">' + c.sub(L.pid) + '<br>' + c.nums(L.pid) + '</p><p data-hi></p><div class="rm-amt"><button type="button" class="btn" data-say="-" aria-label="Less">−</button><label class="sr-only" for="' + id + 'amt">Your bid in millions</label><input id="' + id + 'amt" data-amtin="1" inputmode="decimal" autocomplete="off" value="' + ((L.by === X.me ? L.bid + 10 : c.next(L)) / 100).toFixed(1) + '"><button type="button" class="btn" data-say="+" aria-label="More">+</button></div><p id="' + id + 'tell" data-tell="1" class="small" aria-live="polite"></p>' +
      '<div class="rm-go"><button type="button" class="btn primary" data-say="bid"></button><button type="button" class="btn" data-say="max"></button></div>' + (mx && L.by !== X.me && mx < c.next(L) ? '<p class="small bad">Your max of ' + fm(mx) + ' isn\'t enough any more.</p>' : mx ? '<p class="small">Your max on him: <b>' + fm(mx) + '</b> <button type="button" class="btn sm ghost" data-say="nomax">Take it off</button></p>' : '') + '<p class="hint">A max bids for you, a step at a time, up to that amount. Nobody sees it.</p>';
  }
  function amt(el) { var v = parseFloat(String((U.qs('[data-amtin]', el) || {}).value || '').replace(',', '.').replace(/[^\d.]/g, '')); return isFinite(v) ? Math.round(v * 10) * 10 : 0; }
  function sheetNow() {
    closed(); if (sheet && sheet.team) teamNow(); if (!sheet || !sheet.id) return;
    var L = lot(sheet.id); if (!L) { var was = sheet.id; shut(); U.toast(sold(was), 4000); return; } boxNow(sheet.el, L);
  }
  function boxNow(el, L) {
    var q = function (s) { return U.qs(s, el); };
    var a = amt(el), lead = L.by === X.me, cap = A.capFor(X.S, X.me, L.pid), nx = c.next(L), m = c.money(X.me), bad = a > cap ? 'More than you can bid: ' + fm(cap) + ' at most, with ' + fm(100) + ' kept for each other open spot.' : !lead && a < nx ? 'At least ' + fm(nx) + '.' : lead && a <= L.bid ? 'You lead already.' : '';
    q('[data-hi]').innerHTML = (lead ? '<b class="good">You lead</b>' : c.who(L.by) + ' leads') + ' at <b class="num">' + fm(L.bid) + '</b> · ' + c.clk(L) + ' left';
    q('[data-tell]').innerHTML = bad ? '<span class="bad">' + bad + '</span>' : 'At ' + fm(a) + ': <b>' + c.term(a) + '</b>' + (c.pay(L.pid, a) < a ? ', and you pay <b>' + fm(c.pay(L.pid, a)) + '</b>: your hometown discount' : '') + '. You would have ' + fm(m.m + (lead ? c.pay(L.pid, L.bid) : 0) - c.pay(L.pid, a)) + ' left for ' + many(m.s - (lead ? 0 : 1), 'spot') + '.';
    var b = q('[data-say=bid]'), x = q('[data-say=max]'); b.textContent = 'Bid ' + fm(a); b.disabled = !!bad || lead; b.hidden = lead; x.textContent = 'Set ' + fm(a) + ' as my max'; x.disabled = !!bad;
  }
  function putUp() {
    var why = A.canNominate(X.S, X.me, now()); if (why) { U.toast(why); return; }
    open('<h2>Put a player up</h2><label class="small muted" for="rm-find">Find him by name, position or NHL team</label><input id="rm-find" autocomplete="off" placeholder="Name, D, NYR ..."><div id="rm-found" class="rm-found"></div>'); found(); setTimeout(function () { var f = U.qs('#rm-find'); if (f) f.focus(); }, 60);
  }
  function found() {
    var q = DP.jumpNorm(U.qs('#rm-find').value).trim(), L = c.avail().filter(function (p) { var x = c.P(p); return !q || DP.jumpNorm(x.n).indexOf(q) >= 0 || String(x.pos).toLowerCase().split(/[,/]/).indexOf(q) >= 0 || String(x.nhl).toLowerCase() === q; });
    U.qs('#rm-found').innerHTML = L.length ? '<ul class="list-plain">' + L.slice(0, 30).map(function (p) { return '<li><span class="u-grow">' + c.nm(p) + ' <span class="small muted">' + c.sub(p) + (c.line(p) ? '<br>' + c.line(p) : '') + (c.home(p) ? '<br>your hometown discount: you pay ' + X.S.settings.htdPct + '% less' : '') + '</span></span><button type="button" class="btn sm" data-nompid="' + esc(p) + '">Put up at ' + fm(100) + '</button></li>'; }).join('') + '</ul>' + (L.length > 30 ? '<p class="small muted">' + (L.length - 30) + ' more: type a name.</p>' : '') : '<p class="muted">Nobody by that name is left.</p>';
  }
  function onClick(e) {
    closed(); var b = e.target.closest('[data-bid],[data-more],[data-put],[data-say],[data-nompid],[data-set],[data-team],[data-looked],[data-to],[data-amt]'); if (!b || !X) return;
    if ((b.dataset.say && !b.closest('[data-box]') || b.dataset.nompid) && sheet && Date.now() - sheet.at < 350) return;   // (the second tap of the double tap that opened it)
    if (b.dataset.bid) bidNow(b.dataset.bid);
    else if (b.dataset.amt) bidNow(b.dataset.id, +b.dataset.amt);
    else if (b.dataset.more) more(b.dataset.more);
    else if (b.dataset.put) putUp();
    else if (b.dataset.nompid) { var pid = b.dataset.nompid, n = c.P(pid).n; if (act({ type: 'nominate', pid: pid, amt: 100 }, n + ' is up, and you lead') && sheet) shut(); }
    else if (b.dataset.set) { var s = b.dataset.set.split('='); c.set(s[0], s.slice(1).join('=')); draw(1); if (s[0] === 'tab') top(); else if (s[0] === 'team') show('#rm-team'); }   // (what's open or picked in a room: data-set="team=ROO")
    else if (b.dataset.team) { var tm = b.dataset.team; open('<h2>' + (tm === X.me ? 'Your team' : esc(c.team(tm).name)) + '</h2><div id="rm-tm"></div>'); sheet.team = tm; teamNow(); }
    else if (b.dataset.looked) { X.looked = now(); draw(1); }
    else if (b.dataset.to) show(b.dataset.to, 1);
    else if (b.dataset.say) {
      var own = b.closest('[data-box]'), el = own || sheet && sheet.el, L = el && lot(own ? own.dataset.box : sheet.id), k = b.dataset.say, i = L && U.qs('[data-amtin]', el), done = own ? function () { delete i.dataset.typed; draw(1); } : shut; if (!L) return;
      if (k === '+' || k === '-') { i.value = (Math.max(100, amt(el) + (k === '+' ? 10 : -10)) / 100).toFixed(1); i.dataset.typed = 1; boxNow(el, L); }
      else if (k === 'nomax') { act({ type: 'max', pid: L.pid, amt: 0 }, 'Your max is off'); done(); }
      else if (k === 'max') { if (act({ type: 'max', pid: L.pid, amt: amt(el) }, function () { return told(L.id, L.pid, 'Your max on ' + c.P(L.pid).n + ': ' + fm(amt(el)), 1); })) done(); }
      else bidNow(L.id, amt(el), 1, done);
    }
  }

  // ================================================================== the same five things to do in every room, timed
  // ask: a question with one right answer among four, right(), wrong() = the answers; do: something the room itself sees happen (done(t0))
  var TASKS = [
    { k: 'next', t: 'Which player closes next?', right: function () { var L = c.lots(); return L.length ? c.P(L[0].pid).n : ''; }, wrong: function () { return c.lots().slice(3).map(function (l) { return c.P(l.pid).n; }); } },
    { k: 'bid', t: 'Bid on a player you like.', done: function (t0) { return X.did && (X.did.bid >= t0 || X.did.max >= t0); } },
    { k: 'rich', t: 'Which team, you included, has the most money left?', right: function () { return c.team(rich()[0]).name; }, wrong: function () { return rich().slice(3).map(function (t) { return c.team(t).name; }); } },
    { k: 'back', t: 'Another team is about to outbid you on somebody. When you notice, answer: bid again, or let him go.', start: function () { X.hit = null; X.hitAt = Date.now() + 2500; }, done: function () { return X.hit && X.did && (X.did.bid > X.hit.real || X.did.max > X.hit.real); }, extra: '<button type="button" class="btn sm" data-t="letgo">I saw it: I let him go</button>', from: function () { return X.hit ? X.hit.real : 0; } },
    { k: 'nom', t: 'Put a player up for bids.', done: function (t0) { return X.did && X.did.nominate >= t0; } }
  ];
  function todo() { return X.room.tasks ? TASKS.filter(function (T) { return X.room.tasks.indexOf(T.k) >= 0; }) : TASKS; }
  function rich() { return c.teams().sort(function (a, b) { return c.money(b).m - c.money(a).m; }); }
  // somebody outbids you, for the fourth one: on a player you lead, or the room bids for you first
  function outbid() {
    var S = X.S, t = now(), L = c.lots().filter(function (l) { return l.by === X.me && l.ends - t > 15000 * X.speed; })[0];
    if (!L) { L = c.lots().filter(function (l) { return c.can(l) && l.ends - t > 15000 * X.speed; })[0]; if (!L) return; A.apply(S, { at: t, by: by(X.me), a: { type: 'bid', lot: L.id, pid: L.pid, amt: c.next(L) } }); }
    if (A.myMax(S, X.me, L.pid)) A.apply(S, { at: t, by: by(X.me), a: { type: 'max', pid: L.pid, amt: 0 } });
    var w = c.teams().filter(function (x) { return x !== X.me && A.capFor(S, x, L.pid) >= A.nextBid(S, L); })[0];
    if (w && A.apply(S, { at: t, by: by(w), a: { type: 'bid', lot: L.id, pid: L.pid, amt: A.nextBid(S, L) } }).ok) { X.hit = { real: Date.now(), pid: L.pid, id: L.id }; draw(); }
  }
  function mem() { return U.store.get(KEY, {}); }
  function save(k, o) { var m = mem(); m[k] = Object.assign(m[k] || {}, o); U.store.set(KEY, m); }
  function task() {
    var T = X.task; if (!T || T === 'ask' || T.ok) return;
    if (T.x.k === 'back' && !X.hit && X.hitAt && Date.now() > X.hitAt) { outbid(); if (!X.hit) X.hitAt = Date.now() + 2000; taskDraw(); }
    if (T.x.done && T.x.done(T.at)) finish('ok');
  }
  function taskStart(i) {
    var x = todo()[i]; X.task = { i: i, x: x, at: Date.now(), miss: 0 }; if (x.start) x.start();
    if (x.right) { var r = x.right(), W = x.wrong().filter(function (n, j, a) { return n !== r && a.indexOf(n) === j; }), P = [r]; while (P.length < 4 && W.length) P.push(W.splice(Math.floor(Math.random() * W.length), 1)[0]); X.task.right = [r]; X.task.pick = P.sort(); }
    taskDraw();
  }
  function finish(how) {
    var T = X.task, from = T.x.from ? T.x.from() || T.at : T.at, o = {}; T.ok = how; T.secs = Math.max(1, Math.round((Date.now() - from) / 1000));
    var t = Object.assign({}, (mem()[X.room.k] || {}).t); t[T.x.k] = how === 'ok' ? T.secs : 'x'; o.t = t; o.w = window.innerWidth; o.at = Date.now(); o.kind = X.kind; save(X.room.k, o); taskDraw();
  }
  function taskDraw() {
    var el = U.qs('#rm-task'); if (!el) return; var T = X.task, M = mem()[X.room.k] || {}, h;
    if (!T) h = '<p><b>' + (todo().length === 5 ? 'Five quick things to do' : 'Two quick things to find') + '</b><span class="rm-w">, the same in every room. ' + (todo().length === 5 ? 'About two minutes' : 'Half a minute') + ', timed; you can\'t do anything wrong.</span></p><p><button type="button" class="btn sm primary" data-t="go">Start</button> <button type="button" class="btn sm ghost" data-t="ask">Just tell us what you think</button></p>';
    else if (T === 'ask') {
      var face = function (n, v, t) { return '<label class="rm-r"><input type="radio" name="rm-' + n + '" value="' + v + '"' + (String(M[n]) === String(v) ? ' checked' : '') + '> ' + t + '</label>'; };
      h = '<form id="rm-form"><fieldset><legend>How easy was it to use?</legend>' + [[1, '1 very hard'], [2, '2'], [3, '3'], [4, '4'], [5, '5 very easy']].map(function (x) { return face('ease', x[0], x[1]); }).join('') + '</fieldset><fieldset><legend>Would you want our auction in this room?</legend>' + [['yes', 'Yes'], ['maybe', 'Maybe'], ['no', 'No']].map(function (x) { return face('use', x[0], x[1]); }).join('') + '</fieldset>' +
        '<label for="rm-note">What got in your way, or what would you keep?</label><textarea id="rm-note" rows="2" maxlength="400">' + esc(M.note || '') + '</textarea><p><button type="submit" class="btn sm primary">Save</button></p></form>';
    } else if (T.ok) h = '<p><b>' + (T.ok === 'ok' ? '✓ ' + many(T.secs, 'second') + '.' : 'Noted: that\'s the room\'s fault, not yours.') + '</b> <button type="button" class="btn sm primary" data-t="next">' + (T.i + 1 < todo().length ? 'Next' : 'Three short questions') + '</button></p>';
    else h = '<p><span class="faint small">' + (T.i + 1) + ' of ' + todo().length + '</span> <b>' + T.x.t + '</b>' + (T.miss ? ' <span class="bad small">Not that one. Look again.</span>' : '') + (T.early && !X.hit ? ' <span class="bad small">Not yet: nobody has outbid you since this question came up.</span>' : '') + '</p><p class="rm-picks">' + (T.pick || []).map(function (n) { return '<button type="button" class="btn sm" data-ans="' + esc(n) + '">' + esc(n) + '</button>'; }).join('') + (T.x.extra || '') + '<button type="button" class="btn sm ghost" data-t="give">I can\'t find it</button></p>';
    if (box) still(function () { el.innerHTML = h; }, 1); else el.innerHTML = h;
  }
  function onTask(e) {
    var a = e.target.closest('[data-ans]'), b = e.target.closest('[data-t]'), T = X && X.task;
    if (a && T) { if (T.x.right() !== T.right[T.right.length - 1]) T.right.push(T.x.right()); if (T.right.indexOf(a.dataset.ans) >= 0) finish('ok'); else { T.miss++; taskDraw(); } return; }   // (right at any time since the question came up)
    if (!b) return; var k = b.dataset.t;
    if (k === 'go') taskStart(0); else if (k === 'ask') { X.task = 'ask'; taskDraw(); } else if (k === 'give') finish('x'); else if (k === 'letgo') { if (X.hit) finish('ok'); else { T.early = 1; taskDraw(); } }
    else if (k === 'next') { if (T.i + 1 < todo().length) taskStart(T.i + 1); else { X.task = 'ask'; taskDraw(); } }
  }
  function onForm(e) {
    e.preventDefault(); var g = function (n) { var i = U.qs('[name=rm-' + n + ']:checked', e.target); return i ? i.value : undefined; }, o = { note: U.qs('#rm-note').value.trim(), w: window.innerWidth, at: Date.now() };
    if (g('ease')) o.ease = +g('ease'); if (g('use')) o.use = g('use'); save(X.room.k, o); X.task = null; var i = R.list.indexOf(X.room), nx = R.list[(i + 1) % R.list.length];
    U.qs('#rm-task').innerHTML = '<p><b>Thanks, saved on this device.</b> <a class="btn sm primary" href="' + U.hash('try-rooms', null, { r: nx.k }) + '">Next: ' + esc(nx.n) + '</a> <a class="btn sm" href="#/try-rooms?all=1">All rooms and my answers</a></p>';
  }

  // ================================================================== answers: as text to send, and everybody's added up
  var DEV = function (w) { return w < 600 ? 'phone' : w < 1000 ? 'tablet' : 'computer'; };
  R.text = function (m) {
    m = m || mem(); var L = R.list.filter(function (r) { return m[r.k] && (m[r.k].t || m[r.k].ease || m[r.k].use || m[r.k].note); });
    return 'Auction rooms I tried' + (m._who ? ' (' + m._who + ')' : '') + ':\n' + L.map(function (r) {
      var x = m[r.k], t = x.t || {}; return '- ' + r.n + ' [' + [DEV(x.w || 0), x.ease ? 'easy ' + x.ease + '/5' : '', x.use ? 'use it: ' + x.use : ''].concat(TASKS.filter(function (T) { return t[T.k] !== undefined; }).map(function (T) { return T.k + ' ' + (t[T.k] === 'x' ? 'not found' : t[T.k] + 's'); })).filter(Boolean).join(', ') + ']' + (x.note ? ' ' + x.note.replace(/\s+/g, ' ') : '');
    }).join('\n') + (m._fav ? '\nMy pick: ' + (R.by[m._fav] || {}).n : '') + '\n' + location.href.replace(/#.*/, '') + '#/try-rooms?all=1';
  };
  // the texts people sent, pasted one after the other -> {room: {n, ease: [], use: {yes, maybe, no}, t: {task: [secs]}, x: {task: not found}, notes: [], fav}}
  R.read = function (txt) {
    var out = {}, who = 0, of = function (k) { return out[k] || (out[k] = { n: 0, ease: [], use: { yes: 0, maybe: 0, no: 0 }, t: {}, x: {}, notes: [], fav: 0 }); }, name = {}; R.list.forEach(function (r) { name[r.n.toLowerCase()] = r.k; });
    String(txt).split('\n').forEach(function (l) {
      if (/^\W*Auction rooms I tried/i.test(l)) { who++; return; }
      var f = /^\W*My pick: (.+?)\s*$/i.exec(l), m = /^\W*(.+?) \[([^\]]*)\]\s*(.*)$/.exec(l); if (f && name[f[1].toLowerCase()]) { of(name[f[1].toLowerCase()]).fav++; return; } if (!m || !name[m[1].toLowerCase()]) return;
      var o = of(name[m[1].toLowerCase()]); o.n++; if (m[3]) o.notes.push(m[3]);
      m[2].split(', ').forEach(function (p) { var e = /^easy (\d)\/5$/.exec(p), u = /^use it: (yes|maybe|no)$/.exec(p), t = /^(\w+) (?:(\d+)s|(not found))$/.exec(p); if (e) o.ease.push(+e[1]); else if (u) o.use[u[1]]++; else if (t && TASKS.some(function (T) { return T.k === t[1]; })) { if (t[2]) (o.t[t[1]] = o.t[t[1]] || []).push(+t[2]); else o.x[t[1]] = (o.x[t[1]] || 0) + 1; } });
    });
    return { who: who, by: out };
  };
  var mid = function (a) { if (!a || !a.length) return null; a = a.slice().sort(function (x, y) { return x - y; }); var n = a.length; return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; };
  function sums(el) {
    var r = R.read(U.qs('#rm-paste', el).value), K = R.list.filter(function (x) { return r.by[x.k]; }).sort(function (a, b) { var p = r.by[a.k], q = r.by[b.k]; return q.fav - p.fav || q.use.yes - p.use.yes || (mid(q.ease) || 0) - (mid(p.ease) || 0); }), W = ['closes next', 'bid', 'most money', 'outbid', 'put one up'];
    U.qs('#rm-sum', el).innerHTML = !K.length ? '<p class="muted">Paste the messages people sent you, one after the other.</p>' : '<p>' + many(r.who, 'person').replace('persons', 'people') + '. Seconds are the middle one of everybody\'s; <b>✗</b> = how many didn\'t find it.</p><div class="tbl-wrap"><table><thead><tr><th>Room</th><th class="num">Picked</th><th class="num">Easy</th><th>Use it: yes / maybe / no</th>' + W.map(function (w) { return '<th class="num">' + w + '</th>'; }).join('') + '</tr></thead><tbody>' + K.map(function (x) {
      var o = r.by[x.k]; return '<tr><td><a href="' + U.hash('try-rooms', null, { r: x.k }) + '">' + esc(x.n) + '</a> <span class="faint small">' + o.n + '</span></td><td class="num">' + (o.fav || '') + '</td><td class="num">' + (o.ease.length ? U.fmt(o.ease.reduce(function (a, b) { return a + b; }, 0) / o.ease.length, 1) : '') + '</td><td>' + o.use.yes + ' / ' + o.use.maybe + ' / ' + o.use.no + '</td>' + TASKS.map(function (T) { var s = mid(o.t[T.k]); return '<td class="num">' + (s === null ? '' : Math.round(s) + ' s') + (o.x[T.k] ? ' <span class="bad">✗' + o.x[T.k] + '</span>' : '') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' +
      K.filter(function (x) { return r.by[x.k].notes.length; }).map(function (x) { return '<h3>' + esc(x.n) + '</h3><ul>' + r.by[x.k].notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>'; }).join('');
  }

  // ================================================================== the page: all rooms, or one of them
  // the little picture of a room: [x, y, width, height, kind] in a 120 x 72 box
  function pic(r) { return '<svg class="rm-pic" viewBox="0 0 120 72" aria-hidden="true">' + r.pic.map(function (b) { return '<rect x="' + b[0] + '" y="' + b[1] + '" width="' + b[2] + '" height="' + b[3] + '" rx="1.5" class="p' + (b[4] || 0) + '"/>'; }).join('') + '</svg>'; }
  var FOR = [['', 'All'], ['slow', '24-hour auction'], ['eve', 'One evening'], ['phone', 'On a phone'], ['new', 'First auction'], ['tv', 'TV or second screen'], ['cm', 'Commissioner']];
  function gallery(el, q) {
    var m = mem(), f = q.for || '', done = R.list.filter(function (r) { return m[r.k]; }).length;
    var h = '<div class="page-head"><h1>' + DP.ui.icon('try-rooms') + 'Rooms to try</h1><p class="sub">The same auction in ' + R.list.length + ' different rooms. Try two or three on the device you\'d really use, and tell us which one you\'d want in the summer.</p></div>' +
      '<p><a class="btn primary" href="#/try-rooms">← Build your own room</a> <span class="muted">These are examples to look at.</span></p><div class="callout"><b>How it works.</b> Every room is a practice auction against the computer: our teams, real players, practice money. Nothing you do reaches anybody. In each room there are a few quick things to do, timed, and three questions; then copy your answers at the bottom of this page and send them to whoever sent you the link. No room shows what a player is projected to cost: what he\'s worth is up to you.</div>' +
      '<div class="rm-for pills" role="group" aria-label="Rooms for">' + FOR.map(function (x) { return '<a class="btn sm' + (x[0] === f ? ' primary" aria-current="true' : '') + '" href="' + U.hash('try-rooms', null, { for: x[0] || undefined, all: x[0] ? undefined : 1 }) + '">' + x[1] + '</a>'; }).join('') + '</div>' +
      '<div class="rm-all">' + R.list.filter(function (r) { return !f || r.for.indexOf(f) >= 0; }).map(function (r) {
        var x = m[r.k]; return '<a class="card rm-card" href="' + U.hash('try-rooms', null, { r: r.k }) + '">' + pic(r) + '<h2>' + esc(r.n) + '</h2><p class="rm-idea">' + esc(r.idea) + '</p><p class="small muted"><b>For</b> ' + esc(r.who) + '</p>' + (r.live ? '<p class="small rm-live">Better for a live night: ' + esc(r.live) + '</p>' : '') + (x ? '<p class="small good">✓ Tried' + (x.ease ? ', easy ' + x.ease + '/5' : '') + (x.use ? ', ' + x.use : '') + '</p>' : '') + '</a>'; }).join('') + '</div>' +
      '<div class="grid g2 u-mt"><div class="card" id="rm-mine"><h2>My answers <span class="faint small">' + done + '</span></h2>' + (done ? '<p><label for="rm-who">Your name or team (if you like)</label><br><input id="rm-who" maxlength="40" value="' + esc(m._who || '') + '"></p><p><label for="rm-fav">The one I\'d pick</label><br><select id="rm-fav"><option value="">Not sure yet</option>' + R.list.filter(function (r) { return m[r.k]; }).map(function (r) { return '<option value="' + r.k + '"' + (m._fav === r.k ? ' selected' : '') + '>' + esc(r.n) + '</option>'; }).join('') + '</select></p><pre class="rm-txt" tabindex="0">' + esc(R.text(m)) + '</pre><p><button type="button" class="btn primary" id="rm-copy">Copy my answers</button> <button type="button" class="btn ghost" id="rm-clear">Start over</button></p><p class="hint">Send them to whoever sent you the link.</p>' : '<p class="muted">Nothing yet. Open a room above and press Start.</p>') + '</div>' +
      '<div class="card"><details class="fine" id="rm-res"><summary><b>Everybody\'s answers</b> (for whoever collects them)</summary><label for="rm-paste">Paste the messages here, one after the other</label><textarea id="rm-paste" rows="5"></textarea><div id="rm-sum" aria-live="polite"></div></details></div></div>';
    el.innerHTML = h;
    var W = U.qs('#rm-who', el), F = U.qs('#rm-fav', el), txt = function () { var o = mem(); o._who = W.value.trim(); o._fav = F.value; U.store.set(KEY, o); U.qs('.rm-txt', el).textContent = R.text(o); };
    if (W) { W.addEventListener('input', txt); F.addEventListener('change', txt); U.qs('#rm-copy', el).addEventListener('click', function () { U.copy(R.text(), 'Copied. Send it to whoever sent you the link'); }); U.qs('#rm-clear', el).addEventListener('click', function () { var was = mem(); U.store.del(KEY); gallery(el, q); U.undo('Your answers are cleared', function () { U.store.set(KEY, was); gallery(el, q); }); }); }
    U.qs('#rm-paste', el).addEventListener('input', function () { sums(el); });
  }
  // the room alone on the screen, for a laptop or the TV: the site's bars go, and the browser's too where it allows that
  var ROOT = document.documentElement;
  function full(on, same) {
    ROOT.classList.toggle('rm-full', on); var b = U.qs('#rm-full'); if (b) { b.textContent = on ? 'Leave full screen' : 'Full screen'; b.setAttribute('aria-pressed', String(on)); }
    if (same) return;
    try { var p = on ? ROOT.requestFullscreen && ROOT.requestFullscreen() : document.fullscreenElement && document.exitFullscreen(); if (p && p.catch) p.catch(function () { /* the bars are gone either way */ }); } catch (e) { /* the same */ }
  }
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && ROOT.classList.contains('rm-full')) full(false, true); });
  // the auction behind it (the same one from room to room, for an hour), the element it is drawn in, and off it goes
  function begin(r, kind) {
    var me = DP.state && DP.state.team && E.teams.indexOf(DP.state.team) >= 0 ? DP.state.team : E.teams[0];
    if (!X || X.kind !== kind || X.me !== me || X.own !== !!r.real || Date.now() - X.t0 > 36e5) X = make(kind, me, r.real); else { X.st = {}; X.task = null; X.hit = null; } X.room = r; seen = -1;
  }
  function into(el) {
    box = el; box.addEventListener('click', function (e) { TAP = e.detail ? [e.clientX, e.clientY] : null; }, true); box.addEventListener('pointerdown', function () { down = Date.now(); }); box.addEventListener('click', onClick); if (X.room.on) X.room.on(box, c);
  }
  function run() { WAS = []; SHOWN = {}; FRESH = {}; draw(1); stop(); timer = setInterval(tick, 500); }
  R.enter = function (r, kind, el) { begin(r, kind); into(el); run(); }; R.repaint = repaint; R.boxHtml = boxHtml; R.boxNow = boxNow; R.full = function (on) { full(on, true); };
  function room(el, r, q) {
    var kind = KINDS[q.t] ? q.t : r.t || 'slow', i = R.list.indexOf(r), P = R.list[(i + R.list.length - 1) % R.list.length], N = R.list[(i + 1) % R.list.length];
    begin(r, kind);
    el.innerHTML = '<div class="page-head rm-head"><h1>' + ui.icon('gavel') + esc(r.n) + '</h1><p class="sub">' + esc(r.idea) + ' <span class="faint">For ' + esc(r.who) + '.</span></p></div>' +
      '<div class="rm-bar"><a class="btn sm" href="#/try-rooms?all=1">← All rooms</a><details class="rm-set"><summary>' + (kind === 'slow' ? 'Practice: 24 hours a player' : 'Practice: one evening') + ' <span class="faint">· change</span></summary><div class="rm-opt"><div class="seg" role="group" aria-label="Which auction">' + Object.keys(KINDS).map(function (k) { return '<button type="button" data-kind="' + k + '" class="' + (k === kind ? 'on' : '') + '" aria-pressed="' + (k === kind) + '">' + (k === 'slow' ? '24 hours a player' : 'One evening') + '</button>'; }).join('') + '</div>' + (kind === 'slow' ? '<label class="small">Time runs <select id="rm-speed"><option value="60">60 times as fast</option><option value="600">600 times as fast</option><option value="1">as in real life</option></select></label>' : '') +
      '<button type="button" class="btn sm" id="rm-again">Start over</button></div></details><button type="button" class="btn sm" id="rm-full" aria-pressed="false">Full screen</button><span class="u-right rm-nav"><a class="btn sm" href="' + U.hash('try-rooms', null, { r: P.k }) + '" aria-label="The room before: ' + esc(P.n) + '">←</a> <a class="btn sm" href="' + U.hash('try-rooms', null, { r: N.k }) + '">' + esc(N.n) + ' →</a></span></div>' +
      '<div class="callout rm-task" id="rm-task" role="region" aria-label="Things to do" aria-live="polite"></div><div class="rm rk-' + r.k + '" id="rm-box"></div><p class="hint">Practice: our teams and real players, but every team starts with ' + fm(4500) + ' and 9 open spots, and the computer plays the others.</p>';
    into(U.qs('#rm-box', el));
    U.qs('#rm-task', el).addEventListener('click', onTask); U.qs('#rm-task', el).addEventListener('submit', onForm);
    U.qsa('[data-kind]', el).forEach(function (b) { b.addEventListener('click', function () { DP.go('try-rooms', null, { r: r.k, t: b.dataset.kind }); }); });
    U.qs('#rm-full', el).addEventListener('click', function () { full(!ROOT.classList.contains('rm-full')); }); full(ROOT.classList.contains('rm-full'), true);
    U.qs('#rm-again', el).addEventListener('click', function () { X = null; DP.render(); U.toast('A fresh auction', 1800); });
    var sp = U.qs('#rm-speed', el); if (sp) { sp.value = String(X.speed); sp.addEventListener('change', function () { speed(+sp.value); draw(); }); }
    taskDraw(); run();
  }

  // the rooms' own look, on the page only while it is needed: drafts, so not in app.css. The site's colors, plain CSS for older phones
  R.css = '.rm-all{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px;margin-top:14px}.rm-for{display:flex;flex-wrap:wrap;gap:6px;margin-top:14px}.rm-card{display:block;color:inherit;text-decoration:none}.rm-card:hover{border-color:var(--accent)}.rm-card h2{margin:10px 0 4px}.rm-card p{margin:0 0 6px}.rm-idea{color:var(--ink2)}' +
    '.rm-pic{display:block;width:100%;background:var(--bg);border:1px solid var(--line);border-radius:8px}.rm-pic .p0{fill:var(--line)}.rm-pic .p1{fill:var(--axis)}.rm-pic .p2{fill:var(--accent)}.rm-pic .p3{fill:var(--line2)}.rm-txt{white-space:pre-wrap;font-size:var(--fs-sm);background:var(--card2);padding:10px;border-radius:8px;max-height:260px;overflow:auto}' +
    '.rm-all .card,.rm .rm-stats .card{margin:0}.rm-set{flex:0 1 auto;font-size:var(--fs-sm)}.rm-set[open]{flex-basis:100%}.rm-opt{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin-top:8px}.rm-full .top,.rm-full .side,.rm-full .famtabs,.rm-full .tabbar,.rm-full .rm-head .sub,.rm-full .foot{display:none !important}.rm-bar{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin:0 0 10px}.rm-nav{display:flex;gap:6px}.rm-task{margin-bottom:12px}.rm-task p{margin:0 0 6px}.rm-picks{display:flex;flex-wrap:wrap;gap:6px}.rm-task fieldset{border:0;padding:0;margin:0 0 8px}.rm-task legend{font-weight:600;padding:0}.rm-r{display:inline-flex;gap:4px;align-items:center;margin-right:14px;min-height:32px}.rm-task textarea,#rm-paste{width:100%;margin-top:4px}' +
    '.rm h2{font-size:var(--fs-lg);margin:0 0 6px}.rm h3{font-size:var(--fs-md);margin:10px 0 4px}.rm-h{margin:16px 0 6px !important}.rm-c{text-align:center}.rm-clk{font-weight:700;white-space:nowrap}.rm-clk.hot{color:var(--bad)}.rm-who{display:inline-flex;gap:5px;align-items:center;min-width:0}.rm-who>span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.rm-my{display:flex;flex-wrap:wrap;gap:4px 18px;padding:8px 12px;border:1px solid var(--line);border-radius:10px;background:var(--card);margin:0 0 10px;font-size:var(--fs-md)}.rm-my b{font-size:var(--fs-lg)}.rm-chips{display:flex;flex-wrap:wrap;gap:6px}.rm-line{display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center;margin:0 0 10px}.rm-b{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.rm .num{text-align:inherit}.u-grow{flex:1}.rm-box input,.rm-task textarea,.rm-say input{padding:7px 10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:inherit;font:inherit}.rm .rm-lead{color:var(--good);border-color:var(--good)}.rm-none{padding:24px 0;text-align:center}' +
    '.rm-lot{border:1px solid var(--line);border-left:3px solid var(--line);border-radius:10px;background:var(--card);padding:8px 9px;min-width:0;font-size:var(--fs-sm)}.rm-lot.lead,.rm-row.lead,.rm-one.lead,.rm-main.lead{border-left-color:var(--good)}.rm-lot.out,.rm-row.out,.rm-one.out,.rm-main.out,.rm-need.out{border-left-color:var(--bad)}.rm-top{display:flex;justify-content:space-between;gap:6px;font-size:var(--fs-xs)}.rm-top .rm-clk{font-size:var(--fs-md)}.rm-lot .rm-n{font-weight:600;font-size:var(--fs-md);line-height:1.2;margin:3px 0 1px}.rm-lot .rm-by{display:flex;gap:6px;align-items:center;margin:6px 0}.rm-lot .rm-by .rm-who{flex:1}.lead .rm-st{color:var(--good)}.out .rm-st{color:var(--bad)}' +
    '.rm-3{display:grid;grid-template-columns:158px minmax(0,1fr) 230px;gap:10px;align-items:start}.rm-side{border:1px solid var(--line);border-radius:12px;background:var(--card);padding:12px;position:sticky;top:calc(var(--top-h) + 8px);max-height:calc(100vh - var(--top-h) - 20px);overflow:auto}.rm-side select{width:100%}.rm-six{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:7px;margin-top:10px}.rm-six .rm-lot{padding:6px 7px}.rm-six .rm-n{font-size:var(--fs-sm);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.rm-six .btn{padding-left:7px;padding-right:7px}.rm-six .rm-b{flex-wrap:nowrap;gap:4px}.rm-side .rm-big{gap:8px;justify-content:space-between}.rm-side .rm-big b{font-size:var(--fs-md)}.rm-side .rm-who{overflow:hidden}.rm-under{margin-top:12px}.rm-scr{max-height:230px;overflow:auto}.rm-toks,.rm-ros,.rm-feed,.rm-cash,.rm-list,.rm-line2,.rm-spots{list-style:none;margin:0;padding:0}.rm-toks li,.rm-ros li{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:3px 0;font-size:var(--fs-sm)}.rm-pos{display:inline-block;min-width:14px;font-weight:700;color:var(--muted);font-size:var(--fs-xs)}.rm-ros .u-grow{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rm-big{display:flex;gap:12px;margin:10px 0}.rm-big b{display:block;font-size:var(--fs-lg)}.rm-big small{color:var(--muted);font-size:var(--fs-xs)}.rm-feed li{padding:4px 0;border-bottom:1px solid var(--line2);font-size:var(--fs-sm)}.rm-feed .rm-who,.rm-need .rm-who{vertical-align:middle}.rm-say{display:flex;gap:6px;margin-top:8px}.rm-say input{flex:1;min-width:0}' +
    '.rm-row{display:grid;grid-template-columns:74px minmax(0,1fr) minmax(0,240px) minmax(118px,auto);gap:4px 12px;align-items:center;padding:7px 10px;border:1px solid var(--line);border-left:3px solid var(--line);border-top-width:0;background:var(--card)}.rm-list>li:first-child{border-top-width:1px;border-radius:10px 10px 0 0}.rm-list>li:last-child{border-radius:0 0 10px 10px}.rm-row .rm-by{display:flex;gap:8px;justify-content:space-between}.tight .rm-row{grid-template-columns:64px minmax(0,1fr) auto}.tight .rm-by{grid-column:2}.tight .rm-row>.rm-b{grid-row:1/3;grid-column:3}' +
    '.rm-cash li{display:grid;grid-template-columns:minmax(0,1fr) 56px 58px 54px;gap:8px;align-items:center;padding:3px 0;font-size:var(--fs-sm)}.rm-cash .me{font-weight:700}.rm-cash b{text-align:right}.rm-tb{border:0;background:none;color:inherit;font:inherit;padding:2px 0;text-align:left;min-width:0;cursor:pointer;display:flex}.rm-meter{height:7px;border-radius:4px;background:var(--line2);overflow:hidden}.rm-meter i{display:block;height:100%;background:var(--accent)}' +
    '.rm-need{border:1px solid var(--line);border-left:4px solid var(--accent);border-radius:12px;background:var(--card);padding:12px 14px;margin:0 0 10px}.rm-need p{margin:0 0 8px}.rm-need p:last-child{margin:0}.rm details{margin-top:12px}' +
    '.rm-stage{display:grid;grid-template-columns:210px minmax(0,1fr) 270px;gap:18px;margin-bottom:14px}.rm-stage .rm-cash li{grid-template-columns:minmax(0,1fr) 58px 48px}.rm-stage .rm-meter{display:none}.rm-main{text-align:center;border:1px solid var(--line);border-left:4px solid var(--line);border-radius:16px;background:var(--card);padding:18px}.rm-main .rm-b,.rm-one .rm-b{justify-content:center}.rm-clock .rm-clk{font-size:3rem;line-height:1}.rm-clock{margin:0}.rm-fuse{height:8px;border-radius:4px;background:var(--line2);overflow:hidden;margin:10px 0 14px}.rm-fuse i{display:block;height:100%;background:var(--accent)}.rm .rm-name{font-size:var(--fs-3xl);margin:0 0 2px;line-height:1.1}.rm-price{font-size:2.6rem;font-weight:800;margin:8px 0 0;line-height:1.1}.rm-huge{font-size:var(--fs-xl);min-height:48px;padding:8px 20px}.rm-line2 li{padding:5px 0;border-bottom:1px solid var(--line2);font-size:var(--fs-sm)}' +
    '.rm-cols{display:grid;grid-template-columns:repeat(5,minmax(168px,1fr));gap:10px;overflow-x:auto;align-items:start}.rm-cols section{min-width:0}.rm-cols .rm-lot{margin-bottom:8px}.rm-cols p{margin:0 0 8px}.rm-spots{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,7.4em),1fr));gap:8px;margin:0 0 12px}.rm-spots li{border:1px solid var(--line);border-radius:10px;background:var(--card);padding:7px 9px;font-size:var(--fs-sm);min-height:46px}.rm-spots .maybe{border-style:dashed;border-color:var(--good)}.rm-spots .won{border-color:var(--good)}.rm-spots .free{border-style:dashed;color:var(--muted);display:grid;place-items:center}' +
    '.rm-one{max-width:440px;margin:0 auto 12px;text-align:center;border:1px solid var(--line);border-left:4px solid var(--line);border-radius:18px;background:var(--card);padding:26px 16px}.rm-thumb{display:grid;grid-template-columns:1fr 1.5fr 1fr;gap:8px;max-width:440px;margin:0 auto 6px;align-items:center;text-align:center}.rm-thumb .btn{min-height:56px;font-size:var(--fs-lg)}' +
    '.rm-chat{height:min(56vh,520px);overflow:auto;border:1px solid var(--line);border-radius:14px;background:var(--card);padding:12px;display:flex;flex-direction:column;gap:8px}.rm-msg{max-width:min(520px,88%);background:var(--card2);border-radius:14px;padding:8px 12px;font-size:var(--fs-md)}.rm-msg.me{align-self:flex-end;background:var(--info-bg)}.rm-msg.sold{align-self:center;background:var(--good-bg)}.rm-msg .rm-b{margin-top:6px}.rm-msg .rm-who{vertical-align:bottom}#rm-ans .card{margin-top:8px}' +
    '.rm-next{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;margin:0 0 10px}.rm-nx{display:inline-flex;gap:6px;align-items:center}.rm-board{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(138px,1fr);gap:8px;overflow-x:auto;padding-bottom:8px}.rm-board section{border:1px solid var(--line);border-radius:10px;background:var(--card);padding:8px;min-height:240px}.rm-board .me{border-color:var(--accent)}.rm-board h2{font-size:var(--fs-sm)}.rm-board section>p{margin:0 0 6px}.rm-cell{border:1px dashed var(--axis);border-radius:8px;padding:5px 7px;margin-bottom:6px;font-size:var(--fs-sm)}.rm-cell.won{border-style:solid;background:var(--card2)}.rm-cell>.num{display:block;color:var(--muted)}.rm-cell .btn{margin-top:4px}' +
    '.rm-sheet table{width:100%;font-size:var(--fs-sm)}.rm-sheet td,.rm-sheet th{padding:4px 8px}.rm-sheet tr.lead td:first-child{box-shadow:inset 3px 0 var(--good)}.rm-sheet tr.out td:first-child{box-shadow:inset 3px 0 var(--bad)}.rm-sheet tr.cur td{background:var(--info-bg)}.rm-th{border:0;background:none;color:inherit;font:inherit;font-weight:600;cursor:pointer;padding:4px 0}' +
    '.rm-q{font-size:var(--fs-2xl) !important;line-height:1.2;margin:8px 0 14px !important}.rm-q2{font-size:var(--fs-lg);margin:14px 0 8px}.rm-steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(max(min(100%,220px),30%),1fr));gap:10px;margin:0 0 12px}.rm-step{flex-direction:column;align-items:flex-start;gap:2px;min-height:62px;text-align:left}.rm-step small{color:var(--muted)}' +
    '.rm-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:12px}.rm-stat b{display:block;font-size:var(--fs-2xl)}.rm-stat{margin:0}.rk-desk .g2 .card+.card{margin-top:12px}.rm-tick{display:flex;gap:10px;align-items:flex-start}.rm-tick>span{min-width:0}.rm-tick .rm-who{display:inline;white-space:normal;overflow-wrap:anywhere}' +
    '.rm-jumbo{display:grid;grid-template-columns:auto 1fr auto;gap:28px;align-items:center;border:2px solid var(--accent);border-radius:20px;background:var(--card);padding:26px 30px}.rm-jumbo p{margin:0}.rm-jumbo .rm-clk{font-size:5rem}.rm-jumbo .rm-name{font-size:3rem;font-weight:800}.rm-jumbo .rm-price{font-size:4rem;text-align:right}.rm-jumbo .rm-price small{display:block;font-size:var(--fs-lg);font-weight:500;color:var(--muted)}.rm-last{font-size:var(--fs-xl);text-align:center;margin:14px 0}.rm-arena .rm-line2 li,.rm-arena .rm-cash li{font-size:var(--fs-lg)}.rm-arena .rm-cash li{grid-template-columns:minmax(0,1fr) 80px 76px 70px}' +
    '.rm-amt{display:grid;grid-template-columns:56px 1fr 56px;gap:8px;margin:10px 0 6px}.rm-amt input{font-size:var(--fs-2xl);text-align:center;font-weight:700;min-width:0}.rm-amt .btn{font-size:var(--fs-2xl)}.rm-go{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}.rm-found{max-height:52vh;overflow:auto;margin-top:8px}.rm-box #rm-find{width:100%}' +
    '.rm-sub{display:flex;gap:6px;justify-content:space-between;align-items:baseline}.rm-sub>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rm-sub b{color:var(--ink);font-size:var(--fs-md)}.rm-lot .rm-by .rm-who>span:last-child{white-space:normal;line-height:1.15;overflow-wrap:anywhere}.rm-top .rm-st{white-space:nowrap}.rm-n1{color:var(--bad)}.rm-chips .primary .rm-n1{color:inherit}.rm-live{color:var(--warn)}' +
    '@media (max-width:899px){.rm-sheet .rm-th{min-width:30px;min-height:30px}:is(.rm-need,.rk-inbox,.rm-lot,.rm-row) .plink{display:inline-block;padding:4px 0;min-height:24px;box-sizing:border-box}}.rm-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px;padding:6px 0;background:var(--bg);position:sticky;top:var(--top-h);z-index:3}.rm-tabs .btn{white-space:nowrap}.rm-tabs .on{border-color:var(--accent);box-shadow:inset 0 -3px 0 var(--accent);font-weight:700}.rm-tabs b{color:var(--muted);font-weight:600}.rm [data-unread]{color:var(--accent)}.rm [data-unread]:empty{display:none}.rm-3{margin:0}.rk-draft .rm-tabs{display:none}' +
    '.rm-2{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:14px;align-items:start}.rm-2>.rm-mid>.rm-in{display:none}.rm-2>.rm-mid>.at,.rm-2>.rm-mid:not(:has(>.at))>.rm-in:first-child{display:block}.rk-inbox .rm-tabs [data-k=tabteams]{display:none}.rm-2 .rm-scr{max-height:min(52vh,460px)}.rm-side .rm-cash li{grid-template-columns:minmax(0,1fr) auto 1em}.rm-side .rm-op{display:none}.rm-big .num{text-align:left}.rm-side .rm-meter{display:none}' +
    '.rm-side .rm-who>span:last-child{white-space:normal;line-height:1.15;overflow-wrap:anywhere}.rm-side .rm-cash li,.rm-toks li{align-items:center}.rm-list>li:only-child{border-radius:10px}.rm-stage aside ul+h2{margin-top:16px}.rm-sheet th{text-align:left}.rm-sheet:focus-visible{outline:1px solid var(--muted);outline-offset:0}.rm+.hint{margin-top:14px}' +
    '.rm-since{margin:0 0 10px}.rm-since p{margin:0 0 4px}.rm-since ul{margin:0 0 8px;padding-left:18px}.rm-since li{margin:3px 0}.rm-back{margin:0 0 12px}' +
    '@media (max-width:1540px){.rm-six{grid-template-columns:repeat(5,minmax(0,1fr))}}' +
    '@media (max-width:1100px){.rm-2{grid-template-columns:minmax(0,1fr)}.rk-draft .rm-tabs{display:flex}.rk-inbox .rm-tabs [data-k=tabteams]{display:inline-flex}.rm-in{display:none}.rm-in.at{display:block}.rm-2>.rm-mid:not(:has(>.at))>.rm-in:first-child{display:none}.rm-wide{display:none}.rm-under{margin-top:0}.rm-3{grid-template-columns:minmax(0,1fr)}.rm-side{position:static;max-height:none}.rm-3>.rm-mid{order:-1}.rm-six{grid-template-columns:repeat(auto-fill,minmax(128px,1fr))}.rm-stage{grid-template-columns:minmax(0,1fr)}.rm-stage .rm-main{order:-1}.rm-jumbo{grid-template-columns:minmax(0,1fr);text-align:center;gap:10px}.rm-jumbo .rm-price{text-align:center}}' +
    '@media (max-width:600px){.rm-row,.tight .rm-row{grid-template-columns:62px minmax(0,1fr) auto;padding:8px}.rm-row .rm-by{grid-column:2;justify-content:flex-start}.rm-row>.rm-b{grid-column:3;grid-row:1/3;flex-direction:column}.rm-stats{grid-template-columns:repeat(auto-fit,minmax(min(100%,10em),1fr))}.rm-six{grid-template-columns:repeat(auto-fill,minmax(min(100%,9.5em),1fr))}.rm-jumbo .rm-clk{font-size:3.4rem}.rm-jumbo .rm-name{font-size:2rem}.rm-jumbo .rm-price{font-size:2.6rem}.rm-jumbo{padding:16px}.rm-cols{display:flex}.rm-cols section{flex:0 0 76vw}.rm-cols .no{flex-basis:7em}.rm-tabs{gap:5px}.rm-tabs .btn{padding-left:9px;padding-right:9px}.rm-row .rm-who>span:last-child{white-space:normal;line-height:1.15}.rm-arena .rm-cash li{grid-template-columns:minmax(0,1fr) auto auto}.rm-arena .rm-meter{display:none}.rm-chat{height:min(45vh,520px)}.rm-tb{min-height:40px;align-items:center}.rm-cash li{grid-template-columns:minmax(0,1fr) 3em 4.6em 4em}.rm .btn.sm,.rm-task .btn{min-height:40px}.rm-for .btn{min-height:44px}.rm-w{display:none}#rm-task.callout{padding:8px 12px}#main:has(.rm) .sub.clamp{display:none}.rm-side .u-grow a{display:inline-block;padding:6px 0}}' +
    /* large text: names break, and what stands in a line may wrap; a row that goes on past the side fades there */
    '.rm-who{max-width:100%}.rm-nx{flex-wrap:wrap}.rm-nx a{display:inline-block;padding:4px 0}.rm-one .rm-clock .rm-clk{font-size:min(3rem,13vw)}#main:has(.rm) h1{overflow-wrap:anywhere;flex-wrap:wrap}.rm-stat b{overflow-wrap:anywhere}.rm-jumbo .rm-price small{white-space:normal;line-height:1.25}.rm-jumbo>*,.rm-main>*{min-width:0;overflow-wrap:anywhere}.rm [data-scr].more-r{-webkit-mask-image:linear-gradient(to left,transparent,#000 36px);mask-image:linear-gradient(to left,transparent,#000 36px)}.rm [data-scr].more-l{-webkit-mask-image:linear-gradient(to right,transparent,#000 36px);mask-image:linear-gradient(to right,transparent,#000 36px)}.rm [data-scr].more-l.more-r{-webkit-mask-image:linear-gradient(to right,transparent,#000 36px,#000 calc(100% - 36px),transparent);mask-image:linear-gradient(to right,transparent,#000 36px,#000 calc(100% - 36px),transparent)}.rm [data-scr]:focus-visible{-webkit-mask-image:none;mask-image:none}';
  R.state = function () { return X; };   // (tools/test/rooms_check.js)
  DP.pages = DP.pages || {};
  DP.pages['try-rooms'] = {
    title: 'Build your room',
    render: function (el, hsh) { rules(); if (!U.qs('#rm-css')) { var st = document.createElement('style'); st.id = 'rm-css'; st.textContent = R.css; document.head.appendChild(st); } stop(); box = null; var r = R.by[(hsh.q || {}).r]; if (r) room(el, r, hsh.q); else if (R.build && !(hsh.q || {}).all && !(hsh.q || {}).for) R.build(el, hsh.q || {}); else { if (ROOT.classList.contains('rm-full')) full(false); gallery(el, hsh.q || {}); } }
  };
})();
