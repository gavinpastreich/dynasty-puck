/* Dynasty Puck HQ (staging) - the Auction room's "My plan": who a manager is after, in their own order, what each is likely
   to cost, a target price and the price to stop at, a budget by position, and what it all adds up to. The same numbers show
   on the player's card in the room, and a bid past the stop asks once.
   Private: kept on this device (U.store), one plan per auction and team. Nothing here is ever sent anywhere; a code to copy
   and paste takes it to a second device. Before the auction exists it works from HQ's projected pool (AU.hqSetup) and the
   calls the manager picked in the Offseason Planner (DP.planPaths); the planner adds targets to this same plan (DP.myPlan).
   The room and the drawing helpers (AU.h) are in pages-auctionroom.js; the money sums are the rules engine's own (auction-core.js). */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, A = window.DPA, AU = DP.AU;
  if (!A || !AU || !AU.h) return;
  var h = AU.h, fm = A.fmtM, inM = h.inM, parseM = h.parseM;
  var POS = ['F', 'D', 'G'], PNAME = { F: 'Forwards', D: 'Defense', G: 'Goalies' }, START = { F: 12, D: 6, G: 2 }, MOST = 40;
  function mon(a) { return (a < 0 ? '-' : '') + fm(Math.abs(a)); }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function names(L, most) { var x = L.slice(0, most || 4).map(function (y) { return esc(y.n); }), more = L.length - x.length; return more ? x.join(', ') + ' and ' + more + ' more' : x.length > 1 ? x.slice(0, -1).join(', ') + ' and ' + x[x.length - 1] : x.join(''); }

  // ------------------------------------------------------------------ which auction, which team
  // before there is one (or signed out of it): the auction HQ would set up today, with this team's calls as picked in the
  // Offseason Planner, kept while HQ's data and those calls stay the same
  var HQS = { k: null, S: null };
  function hqState(t) {
    var paths = t && DP.planPaths && DP.E.rosters[t] ? DP.planPaths(t) : {}, k = DP.E.version + '|' + String(U.fxDate()) + '|' + JSON.stringify(paths);
    if (HQS.k !== k) HQS = { k: k, S: A.create(AU.hqSetup({ paths: paths }), Date.now()) };
    return HQS.S;
  }
  // real: the plan for the real auction, looked at from the practice room or a test auction
  function ctx(real, team) {
    var v = AU.v, t = AU.me().t, c;
    if (v && !real) {
      var prac = AU.conn.mode === 'practice';
      c = { live: true, S: AU.state(), v: v, me: t || team || DP.state.team || '', mine: !!t, trial: prac ? 'practice room' : v.settings.test ? 'test auction' : '', id: prac ? 'practice' : v.id, main: 'dp-' + v.settings.firstSeason };
    } else {
      var who = team || DP.state.team || t || '', S = hqState(who); c = { live: false, S: S, v: null, me: who, mine: false, trial: '', id: S.id, main: S.id };
    }
    if (!A.team(c.S, c.me)) c.me = '';
    return c;
  }

  // ------------------------------------------------------------------ the plan itself
  // {L: [{id, n, t: target, s: stop, o: the stop already gone past on purpose}], B: {F, D, G: budget}, at}, money in $0.01M; a
  // price not typed is null (HQ's suggestion then stands in, and says so). The practice room and a test auction show the real
  // plan until something is changed there; from then on they have a copy of their own
  var MEM = {}, redraw = null, watching = [], paper = null;
  window.addEventListener('beforeprint', function () { if (paper) paper(); });
  function moved() { watching = watching.filter(function (f) { return f() !== false; }); }
  function kOf(id, t) { return 'aur_plan_' + id + '_' + t; }
  function tidy(x) {
    if (!x || typeof x !== 'object' || !Array.isArray(x.L)) return null;
    var amt = function (a) { return typeof a === 'number' && a > 0 && a <= 1e6 ? Math.round(a) : null; }, seen = {}, P = { L: [], B: {}, at: +x.at || 0 };
    x.L.forEach(function (r) {
      var id = r && String(r.id); if (!r || !/^[\w*.-]{1,40}$/.test(id) || seen[id] || P.L.length >= MOST) return;
      seen[id] = 1; var y = { id: id, n: String(r.n || '').slice(0, 60), t: amt(r.t), s: amt(r.s) }; if (amt(r.o)) y.o = amt(r.o); P.L.push(y);
    });
    POS.forEach(function (k) { var a = x.B && x.B[k]; if (a === 0 || amt(a)) P.B[k] = amt(a) || 0; });
    return P;
  }
  function load(id, t) { var k = kOf(id, t); if (!(k in MEM)) MEM[k] = tidy(U.store.get(k, null)); return MEM[k]; }
  function planOf(c) { return (c.me && (load(c.id, c.me) || (c.id !== c.main && load(c.main, c.me)))) || { L: [], B: {}, at: 0 }; }
  function change(c, fn) {
    if (!c.me) return;
    var P = JSON.parse(JSON.stringify(planOf(c))), k = kOf(c.id, c.me); fn(P); P.at = Date.now(); MEM[k] = P;
    if (!U.store.set(k, P)) U.toast('This browser isn\'t keeping anything (a private window, or it\'s out of room), so the plan is gone when you close it. Copy it first: "Move it to another device"', 7000);
    moved();
  }
  window.addEventListener('storage', function (e) { if (!e.key || e.key.indexOf('aur_plan_') >= 0) { MEM = {}; if (redraw) redraw(); moved(); } });

  // ------------------------------------------------------------------ a target against the auction as it stands
  // HQ's starting suggestion: the target is its estimate, the stop the top of the range half the players land in (3 in 4 went
  // for less at the last auction: E.auction.hi)
  function whole(S, a) { var u = S.settings.unit || 1; a = Math.round(a / 10) * 10; if (a % u) a = Math.round(a / u) * u; a = Math.max(S.settings.minBid, a); return S.settings.maxBid ? Math.min(a, S.settings.maxBid) : a; }
  function hint(S, v) { var X = DP.E && DP.E.auction, t = whole(S, v || 0); return { t: t, s: Math.max(t, whole(S, (v || 0) * (X && X.hi > 1 ? X.hi : 1))) }; }
  function range(v) { var X = DP.E && DP.E.auction, r = function (a) { return fm(Math.max(100, Math.round(a / 10) * 10)); }; return X && X.lo && v ? 'half go for ' + r(v * X.lo) + ' to ' + r(v * X.hi) : ''; }
  function look(c, r, i) {
    var S = c.S, p = S.pool[r.id], L = A.openLot(S, r.id), d = A.sale(S, r.id), cl = A.call(S, r.id), q = p || cl || {}, hq = DP.E.byId[r.id] || {};
    if (d && d.void) d = null;
    var x = { r: r, i: i, id: r.id, n: q.n || r.n || hq.n || r.id, v: q.v || 0, k: A.sheetPos(q.pos || hq.pos) || 'F', q: q, L: L, d: d, cl: cl, lead: !!L && L.by === c.me }, g = hint(S, x.v);
    x.t = r.t || (r.s ? Math.min(g.t, r.s) : g.t); x.s = r.s || Math.max(g.s, x.t);
    x.own = !c.live && !!cl && cl.t === c.me;                       // the team's own, by its calls in the Offseason Planner
    x.st = d ? (A.holder(d) === c.me ? 'won' : 'lost') : L ? 'up' : p && !p.out ? (S.status === 'done' ? 'never' : 'pool') : cl && cl.pick == null && S.status !== 'done' ? (x.own ? 'kept' : 'call') : cl && cl.pick !== 0 ? 'kept' : 'gone';
    x.over = /won|lost|never|kept|gone/.test(x.st);                 // nothing left to decide
    x.now = !L ? 0 : x.lead ? L.bid : A.nextBid(S, L);              // what leading costs now
    x.past = x.now > x.s;
    x.amt = Math.max(x.t, x.now);
    x.on = x.st === 'pool' || (x.st === 'up' && (x.lead || !x.past));   // counted in the sums
    return x;
  }
  function all(c, P) { return P.L.map(function (r, i) { return look(c, r, i); }); }

  // what it adds up to if every counted target is won at the target price (or at what leading costs now, where that's more)
  function sums(c, X) {
    var S = c.S, me = c.me, set = S.settings, tm = A.team(S, me), r = A.room(S, me), on = X.filter(function (x) { return x.on; }), is = {}, z = { on: on, room: r, out: [], late: [], cost: 0, stop: 0 };
    on.forEach(function (x) { is[x.id] = 1; });
    z.others = S.lots.filter(function (l) { return l.by === me && !is[l.pid]; });
    z.money = tm.budget - r.paid - z.others.reduce(function (s, l) { return s + A.payFor(S, me, l.pid, l.bid); }, 0);
    z.spots = tm.spots - r.won - z.others.length;
    // down the list in the manager's order: who the money and the spots still cover (the room keeps the minimum bid back for
    // every other open spot, so this does too)
    // (and, for a hometown player led now for less than the minimum bid, the difference: A.room's low)
    var cum = 0, n = 0, kept = function (pay) { return set.reserve ? Math.max(0, set.minBid - pay) : 0; };
    on.forEach(function (x) { x.low = x.lead ? kept(A.payFor(S, me, x.id, x.amt)) : 0; });
    z.low = z.others.reduce(function (s, l) { return s + kept(A.payFor(S, me, l.pid, l.bid)); }, 0) + on.reduce(function (s, x) { return s + x.low; }, 0);
    on.forEach(function (x) {
      x.pay = A.payFor(S, me, x.id, x.amt); z.cost += x.pay; z.stop += A.payFor(S, me, x.id, Math.max(x.s, x.amt));
      var keep = set.reserve ? Math.max(0, z.spots - n - 1) * set.minBid : 0;
      x.fits = n < z.spots && cum + x.pay + keep + z.low - x.low <= z.money;
      if (x.fits) { cum += x.pay; n++; } else z.out.push(x);
    });
    z.left = z.money - z.cost; z.more = z.spots - on.length;
    // later seasons: each target counts for the years his price buys
    for (var k = 1; k < (set.caps || []).length; k++) {
      var room = A.seasonRoom(S, me, k), need = 0; if (room == null) continue;
      on.forEach(function (x) { if (x.lead && A.term(S, x.L.bid) > k) room += A.payFor(S, me, x.id, x.L.bid); if (A.term(S, x.amt) > k) need += x.pay; });
      if (need && need > room) z.late.push({ season: A.season(S, k), over: need - Math.max(0, room), was: room < 0 });
    }
    return z;
  }

  // ------------------------------------------------------------------ the budget by position
  // signed for the auction's first season, by position ($0 prospects not counted): the cap sheet, contract calls (HQ's
  // projection where one isn't made), players won. As on the Market page
  function signed(c) {
    var S = c.S, T = A.team(S, c.me), n = { F: 0, D: 0, G: 0 };
    ((T.cap || {}).sheet || []).forEach(function (r) { var k = A.sheetPos(r.pos); if (k && r.c[0] > 0 && !A.call(S, r.id)) n[k]++; });
    (S.calls || []).forEach(function (x) { var k = A.sheetPos(x.pos); if (x.t === c.me && k && A.callNow(x).c[0] > 0) n[k]++; });
    return n;
  }
  function split(c, P, X, z) {
    var S = c.S, tm = A.team(S, c.me), has = signed(c), need = {}, any = 0, total = Math.max(0, tm.budget), typed = 0, wt = 0, o = { total: total, rows: {}, has: has };
    POS.forEach(function (k) { need[k] = Math.max(0, START[k] - has[k]); any += need[k]; });
    o.need = need; o.short = any;
    // (the starters the team is short, then the other open spots in the shape of a lineup)
    var more = any ? Math.max(0, tm.spots - any) / 20 : 1, w = function (k) { return need[k] + more * START[k]; };
    POS.forEach(function (k) { if (P.B[k] != null) typed += P.B[k]; else wt += w(k); });
    var rest = Math.max(0, total - typed);
    POS.forEach(function (k) { o.rows[k] = { k: k, typed: P.B[k], sug: wt ? Math.round(rest * w(k) / wt / 10) * 10 : 0, won: 0, plan: 0 }; });
    A.results(S).forEach(function (r) { if (r.now === c.me) o.rows[A.sheetPos(r.pos) || 'F'].won += r.pay; });
    z.others.forEach(function (l) { o.rows[A.sheetPos((S.pool[l.pid] || {}).pos) || 'F'].plan += A.payFor(S, c.me, l.pid, l.bid); });
    z.on.forEach(function (x) { o.rows[x.k].plan += x.pay; });
    o.sum = 0; POS.forEach(function (k) { var r = o.rows[k]; r.b = r.typed != null ? r.typed : r.sug; r.left = r.b - r.won - r.plan; o.sum += r.b; });
    o.typed = POS.filter(function (k) { return P.B[k] != null; }).length;
    return o;
  }

  // ------------------------------------------------------------------ the fit for this team
  // category wins a season he'd add to the players the team has for the auction's season (signed, kept in a contract call,
  // won, $0 prospects), at this season's rates against this season's opponents, every week's lineup set again with and without
  // him: the War Room's sum (E.gain), over a whole season, so it still says something in the summer
  var FIT = { k: null, m: {}, base: null, ros: null };
  function squad(c) {
    // (a contract traded in the room counts for the team it went to, whatever roster HQ still has the player on)
    var E = DP.E, S = c.S, tr = A.tradedTo(S), all = (E.rosters[c.me] || []).slice(); Object.keys(tr).forEach(function (id) { var p = E.byId[id], i = all.indexOf(p); if (p && !A.sale(S, id)) { if (tr[id].t === c.me) { if (i < 0) all.push(p); } else if (i >= 0) all.splice(i, 1); } });
    var out = all.filter(function (p) { var cl = A.call(S, String(p.id)); return cl ? cl.pick < 0 || A.callNow(cl).c[0] > 0 : p.yCost && typeof p.yCost[1] === 'number'; });
    A.results(S).forEach(function (r) { var p = E.byId[r.pid]; if (r.now === c.me && p && out.indexOf(p) < 0) out.push(p); });
    return out;
  }
  // a starting spot nobody is signed for gets what the lowest price buys: a real player at replacement level (WAR nearest 0,
  // which HQ prices at the minimum salary). With the spots left empty, the first of a position was worth the whole spot: a
  // team without a goalie saw the same big number on every one of them
  AU.fillSpots = function (ros) {
    POS.forEach(function (k) {
      var n = START[k] - ros.filter(function (p) { return p.r && p.slot === k; }).length; if (n < 1) return;
      ros = ros.concat(DP.E.P.filter(function (p) { return p.r && p.slot === k && ros.indexOf(p) < 0; }).sort(function (a, b) { return Math.abs(a.WAR) - Math.abs(b.WAR) || (a.id < b.id ? -1 : 1); }).slice(0, n));
    });
    return ros;
  };
  function catWins(t, ros) {
    var E = DP.E, by = E.CATS.map(function () { return 0; }), wk = {}, tot = 0;
    DP.meta.h2h.forEach(function (m) {
      var wi = m[0] - 1, o = m[1] === t ? m[2] : m[2] === t ? m[1] : null; if (!o || !E.baseline[o] || !E.baseline[o][wi]) return;
      E.matchupProbs(wk[wi] || (wk[wi] = E.teamWeek(ros, wi)), E.baseline[o][wi]).forEach(function (x, i) { var y = x.w + x.t / 2; tot += y; by[i] += y; });
    });
    return { tot: tot, by: by };
  }
  function fitKey(c) { return DP.E.version + '|' + (c.live ? '' : HQS.k) + '|' + c.me + '|' + c.S.pv + '|' + A.results(c.S).filter(function (r) { return r.now === c.me; }).map(function (r) { return r.pid; }).join() + '|' + A.tradesOn(c.S).map(function (x) { return x.id; }).join(); }
  function fitKnown(c, id) { var k = fitKey(c); if (FIT.k !== k) FIT = { k: k, m: {}, base: null, ros: null }; return FIT.m[id]; }
  function fitWork(c, id) {
    var p = DP.E.byId[id]; if (fitKnown(c, id) !== undefined) return;
    if (!p || !p.r) { FIT.m[id] = null; return; }
    if (!FIT.base) { FIT.ros = AU.fillSpots(squad(c)); FIT.base = catWins(c.me, FIT.ros); }
    var a = catWins(c.me, FIT.ros.filter(function (q) { return q !== p; }).concat([p]));
    FIT.m[id] = { tot: a.tot - FIT.base.tot, by: a.by.map(function (x, i) { return [DP.E.CATS[i].l, x - FIT.base.by[i]]; }).filter(function (x) { return x[1] >= 0.3; }).sort(function (x, y) { return y[1] - x[1]; }).slice(0, 3) };
  }
  function fitHtml(c, id) {
    var f = fitKnown(c, id); if (f === undefined) return '<span class="faint">Working out the fit for your team…</span>'; if (!f) return '';
    var n = Math.round(f.tot), by = f.by.map(function (x) { return esc(x[0]); });
    return 'For your team: ' + (n < 1 ? 'adds little to the players you have' : '<b>+' + n + '</b> category win' + (n === 1 ? '' : 's') + ' a season' + (by.length ? ', most in ' + (by.length > 1 ? by.slice(0, -1).join(', ') + ' and ' + by[by.length - 1] : by[0]) : ''));
  }

  // ================================================================== in the room
  // the signed-in team's plan for the auction this page is in
  function mineNow() { if (!AU.v || !AU.me().t) return null; var c = ctx(false); return c.me === AU.me().t ? { c: c, P: planOf(c) } : null; }
  function target(pid) { var m = mineNow(), i; if (!m) return null; for (i = 0; i < m.P.L.length; i++) if (m.P.L[i].id === pid) { m.x = look(m.c, m.P.L[i], i); return m; } return null; }
  // on his card: the plan's two prices, and in amber or red when what it takes to lead is past them
  AU.planLine = function (S, L) {
    var m = target(L.pid), x = m && m.x; if (!x || x.st !== 'up') return '';
    var hq = function (typed, both) { return typed ? '' : ' <span class="faint">(HQ\'s suggestion' + (both ? 's' : '') + ')</span>'; }, it = x.lead ? 'the price' : 'the next bid', cls = '', t;
    if (x.past) { cls = ' bad'; t = it + ' is past the ' + fm(x.s) + (x.r.s ? ' you planned to stop at' : ' stop HQ suggested'); }
    else if (x.now > x.t) { cls = ' warn'; t = it + ' is past your ' + fm(x.t) + ' target, stop at ' + fm(x.s) + hq(x.r.s); }
    else t = 'target ' + fm(x.t) + (x.r.s ? hq(x.r.t) : '') + ', stop at ' + fm(x.s) + hq(x.r.s, !x.r.t);
    return '<div class="small aur-gpc' + cls + '">' + ui.icon('plan') + ' <span>Your plan: ' + t + '</span></div>';
  };
  // one line above the players: the last target settled, and who is next
  AU.planStrip = function () {
    var m = mineNow(); if (!m || !m.P.L.length || m.c.v.status === 'setup') return '';
    var c = m.c, X = all(c, m.P), nx = next(X), t = lastTxt(c, X, true);
    t = (t ? t + '. ' : '') + (nx ? 'Next: <b>' + esc(nx.n) + '</b>, ' + (nx.L ? 'up at ' + fm(nx.L.bid) : 'not put up yet') + ', target ' + fm(nx.t) : X.some(function (x) { return x.lead; }) ? 'You lead on everyone left' : 'Nobody on it is left to win') + '.';
    return '<p class="small aur-gps">' + ui.icon('plan') + ' <span><a href="#/auction-plan">My plan</a> · ' + t + '</span></p>';
  };
  function next(X) { return X.filter(function (x) { return x.on && !x.lead; })[0] || null; }
  function lastTxt(c, X, plain) {
    var d = X.filter(function (x) { return x.d; }).sort(function (a, b) { return b.d.soldAt - a.d.soldAt; })[0]; if (!d) return '';
    var n = plain ? esc(d.n) : '<b>' + esc(d.n) + '</b>';
    return d.d.to && (d.st === 'won' || d.d.by === c.me) ? n + (d.st === 'won' ? ' came to you in a trade' : ' was traded to ' + esc(h.tname(d.d.to))) : d.st === 'won' ? 'You won ' + n + ' for ' + fm(d.d.bid) : n + ' went to ' + esc(h.tname(d.d.by)) + ' for ' + fm(d.d.bid);
  }
  // past the stop: '' when it isn't, or when that question has been answered for this stop
  function overStop(pid, amt) {
    var m = target(pid), x = m && m.x; if (!x || x.over || !(amt > x.s) || x.r.o === x.s) return '';
    return x.r.s ? 'past the ' + fm(x.s) + ' you planned to stop at' : 'past ' + fm(x.s) + ', the stop HQ suggested in your plan';
  }
  // under a typed amount
  AU.planHint = function (pid, amt) { var m = target(pid), x = m && m.x; return x && !x.over && amt > x.s ? '<br><span class="warn">' + ui.icon('alert') + ' Past the ' + fm(x.s) + (x.r.s ? ' you planned to stop at' : ' stop HQ suggested') + '</span>' : ''; };
  // a bid that is asked about anyway (far over the estimate) says this too, so it isn't asked twice
  var said = null;
  AU.planToo = function (pid, amt) { var w = overStop(pid, amt); if (!w) return ''; said = { pid: pid, amt: amt, at: Date.now() }; return ' ' + fm(amt) + ' is also ' + w + '.'; };
  // every bid, max bid and nomination goes through here: one past the stop asks once a player (again if the stop is changed)
  var act0 = AU.act;
  AU.act = function (a) {
    if (!a || !/^(bid|max|nominate)$/.test(a.type) || !AU.me().t) return act0(a);
    var l = a.lot && AU.v ? AU.v.lots.filter(function (y) { return y.id === a.lot; })[0] : null, pid = a.pid || (l && l.pid), amt = Math.max(a.amt || 0, a.max || 0), w = pid ? overStop(pid, amt) : '';
    if (!w) return act0(a);
    var asked = said && said.pid === pid && said.amt === amt && Date.now() - said.at < 120000; said = null;
    var send = function () { var m = target(pid); if (m) change(m.c, function (P) { P.L[m.x.i].o = m.x.s; }); return act0(a); };
    if (asked) return send();
    return ui.ask((a.type === 'bid' ? 'Bid ' + fm(amt) + ' on ' : a.type === 'max' || a.max ? 'Set a max of ' + fm(amt) + ' on ' : 'Open the bidding at ' + fm(amt) + ' on ') + h.pn(pid) + '?\n\nThat\'s ' + w + '. If you go on, you won\'t be asked about him again.', 'Yes, ' + fm(amt), { careful: true }).then(function (y) { return y ? send() : { ok: false, err: 'Not sent: that was past your plan\'s stop' }; });
  };
  AU.planHas = function (pid) { var m = mineNow(); return !!m && m.P.L.some(function (r) { return r.id === pid; }); };
  // add or take off, from the Market and the player's card (worded like the ＋ Queue button it sits beside), and from the
  // Offseason Planner (t: for that team's plan for the auction to come)
  AU.planBtn = function (pid, t) {
    var m = t ? planAt(t) : mineNow(); if (!m || m.c.S.status === 'done') return '';
    var i = -1; m.P.L.forEach(function (r, k) { if (r.id === pid) i = k; });
    return '<button type="button" class="btn sm' + (i >= 0 ? ' on' : '') + '" data-gpadd="' + esc(pid) + '"' + (t ? ' data-gpt="' + esc(t) + '" aria-label="' + (i >= 0 ? 'Take ' : 'Add ') + esc(nameOf(m.c, pid)) + (i >= 0 ? ' off your plan' : ' to your plan') + '"' : '') + ' aria-pressed="' + (i >= 0) + '" title="' + (i >= 0 ? 'In your plan (tap to take off)' : 'Add to My plan: a target price and a stop, only for you') + '">' + AU.h.togText(i >= 0, 'Plan', i + 1) + '</button>';
  };
  function nameOf(c, pid) { return (c.S.pool[pid] || A.call(c.S, pid) || DP.E.byId[pid] || {}).n || pid; }
  AU.planToggle = function (pid, t) {
    var m = t ? planAt(t) : mineNow(); if (!m) return;
    var had = m.P.L.some(function (r) { return r.id === pid; }), n = nameOf(m.c, pid);
    if (!had && m.P.L.length >= MOST) { U.toast('A plan holds ' + MOST + ' players'); return; }
    change(m.c, function (P) { if (had) P.L = P.L.filter(function (r) { return r.id !== pid; }); else P.L.push({ id: pid, n: n, t: null, s: null }); });
    U.toast(had ? n + ' is off your plan' : n + ' is number ' + (m.P.L.length + 1) + ' in your plan. Set a target and a stop on My plan', 3500);
    U.qsa('[data-gpadd]').forEach(function (b) {   // the numbers on the others move too
      var t = document.createElement('div'), n = (t.innerHTML = AU.planBtn(b.getAttribute('data-gpadd'), b.getAttribute('data-gpt')), t.firstChild); if (!n) return;
      b.className = n.className; b.innerHTML = n.innerHTML; b.title = n.title; ['aria-pressed', 'aria-label'].forEach(function (k) { if (n.hasAttribute(k)) b.setAttribute(k, n.getAttribute(k)); });
    });
  };
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-gpadd]'); if (b) AU.planToggle(b.getAttribute('data-gpadd'), b.getAttribute('data-gpt')); });

  // ================================================================== the same plan on the Offseason Planner
  // the auction this device is signed in to as that team; before there is one, and beside a practice room or a test auction,
  // the auction to come
  function planAt(t) {
    var set = AU.v && AU.conn && AU.conn.mode === 'server' && !AU.v.settings.test && AU.v.settings.firstSeason === DP.E.YEARS[1], c = ctx(!(set && AU.me().t === t), t);
    return c.me === t ? { c: c, P: planOf(c) } : null;
  }
  DP.myPlan = {
    // on: the targets still to win [{id, n, t, s: target and stop, typed: a target of the manager's own, pay, term}] and what
    // they add up to, by the sums My plan shows. cost, money, left in $0.01M
    of: function (t) {
      var m = planAt(t), X = m ? all(m.c, m.P) : [], z = m ? sums(m.c, X) : { on: [], cost: 0, money: 0, left: 0, more: 0, spots: 0 };
      return { all: X, on: z.on.map(function (x) { return { id: x.id, n: x.n, t: x.t, s: x.s, typed: !!x.r.t, pay: x.pay, term: A.term(m.c.S, x.amt), fits: x.fits }; }), cost: z.cost, money: z.money, spots: z.spots, left: z.left, more: z.more };
    },
    // the targets as the planner's season columns count them ($M), players already won with them
    won: function (t) {
      var x = DP.myPlan.of(t);
      return x.on.concat(x.all.filter(function (y) { return y.st === 'won'; }).map(function (y) { return { id: y.id, pay: y.d.pay, term: y.d.term }; })).map(function (y) { return { id: y.id, pay: y.pay / 100, term: y.term }; });
    },
    btn: function (pid, t) { return AU.planBtn(pid, t); },
    add: function (t, L) {
      var m = planAt(t); if (!m) return;
      change(m.c, function (P) { L.forEach(function (p) { if (P.L.length < MOST && !P.L.some(function (r) { return r.id === String(p.id); })) P.L.push({ id: String(p.id), n: p.n, t: null, s: null }); }); });
    },
    href: function (t) { var trial = AU.v && (AU.conn.mode === 'practice' || AU.v.settings.test); return U.hash('auction-plan', null, { real: trial ? 1 : '', team: t === DP.state.team ? '' : t }); },
    watch: function (fn) { watching.push(fn); }   // fn runs after every change; false stops it
  };

  // ================================================================== the code that takes a plan to another device
  function code(c, P) {
    var j = JSON.stringify({ y: c.S.settings.firstSeason, t: c.me, L: P.L.map(function (r) { return [r.id, r.t, r.s, r.n]; }), B: P.B });
    return 'PLAN1.' + btoa(unescape(encodeURIComponent(j))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function uncode(txt) {
    var tries = [String(txt), String(txt).replace(/\s+/g, '')];   // (a mail or chat app may have broken it over lines)
    for (var i = 0; i < 2; i++) {
      var m = /PLAN1\.([\w-]+)/.exec(tries[i]); if (!m) continue;
      try {
        var j = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')))));
        var P = tidy({ L: (j.L || []).map(function (r) { return { id: r[0], t: r[1], s: r[2], n: r[3] }; }), B: j.B, at: Date.now() });
        if (P) return { P: P, t: String(j.t || ''), y: String(j.y || '') };
      } catch (e) { /* not whole: try it without the line breaks */ }
    }
    return null;
  }

  // ================================================================== the page
  DP.pages['auction-plan'] = {
    title: 'My plan',
    render: function (el, hsh) {
      h.ensureStarted();
      var real = !!hsh.q.real, team = hsh.q.team || '', q = '', more = 6, undo = null, msg = '', dirty = false, S0 = null, busy = 0, browse = false;
      el.innerHTML = h.pageHead(ui.icon('plan') + 'My plan', 'Private: it stays on this device and is never sent to the auction server or another team. Who you\'re after, what each is likely to cost, where you stop, and what that leaves you.') +
        '<div id="aur-gpo" class="aur-paper"></div><div id="aur-gpn"></div><div class="aur-gpg"><div id="aur-gps"></div><div id="aur-gpt" class="card" hidden><h2 id="aur-gph">Players you\'re after</h2><div id="aur-gpl"></div><div id="aur-gpu" role="status"></div>' +
        '<div id="aur-gpadd"><h3 class="aur-h3">Add a player</h3><input type="search" id="aur-gpq" class="u-full" placeholder="Name, team or position" aria-label="Find a player to add to your plan" autocomplete="off"><div id="aur-gpa"></div></div></div>' +
        '<div id="aur-gpb"></div><div id="aur-gpx"></div></div>';
      var $ = function (id) { return U.qs('#aur-gp' + id, el); };

      function facts(c, z) {
        var S = c.S, set = S.settings, caps = A.capsOn(S), nx = caps ? A.seasonRoom(S, c.me, 1) : null, cap = A.capFor(S, c.me, ''), todo = S.status === 'setup' && (S.calls || []).some(function (x) { return x.t === c.me && x.pick == null; });
        var picks = c.live || !DP.planPaths ? {} : DP.planPaths(c.me), own = (S.calls || []).filter(function (x) { return x.t === c.me && x.id in picks; }).length, pl = U.hash('offseason', null, { team: c.me === DP.state.team ? '' : c.me });
        var li = function (l, v, bad) { return '<div><b' + (bad ? ' class="bad"' : '') + '>' + v + '</b><span>' + l + '</span></div>'; };
        return '<div class="aur-gpf">' + li((caps ? 'cap space' : 'money') + ' left', mon(z.room.money), z.room.money < 0) + li('open spots', z.room.spotsLeft, z.room.spotsLeft < 1) + li('per open spot', z.room.spotsLeft > 0 ? fm(Math.max(0, Math.round(z.room.money / z.room.spotsLeft))) : '–') + (S.status === 'done' ? '' : li('can bid up to', fm(Math.max(0, cap)))) + '</div>' +
          '<p class="small muted">' + (!c.live ? 'For ' + esc(set.firstSeason) + ': contracts signed, dead cap and traded cap, ' + (own ? 'your ' + plural(own, 'call') + ' from the <a href="' + pl + '">Offseason Planner</a> and HQ\'s for the rest.' : 'and each contract call as HQ expects it. <a href="' + pl + '">Make your own calls</a> and these follow.') : todo ? 'Contract calls still to make count as HQ projects them.' : z.room.leads ? 'After the ' + plural(z.room.leads, 'player') + ' you lead, at the price now.' : '') + (nx != null ? ' Space in ' + esc(A.season(S, 1)) + ': <b class="' + (nx < 0 ? 'bad' : '') + '">' + mon(nx) + '</b>.' : '') + '</p>';
      }
      function sumHtml(c, X, z) {
        var S = c.S, set = S.settings, caps = A.capsOn(S), what = caps ? 'cap space' : 'money', n = z.on.length, o = '', done = S.status === 'done';
        o += '<div class="card"><h2>What you have <span class="badge info">' + (c.live ? 'as it stands' : 'HQ\'s projection') + '</span></h2>' + facts(c, z);
        if (done) {
          var is = function (st) { return X.filter(function (x) { return x.st === st; }); }, won = is('won'), lost = is('lost'), past = lost.filter(function (x) { return x.d.bid > x.s; }), sum = function (f) { return won.reduce(function (a, x) { return a + f(x); }, 0); };
          if (won.length + lost.length + is('never').length) o += '<h2 class="u-mt">How your plan went</h2><p>' + [
            won.length ? 'You won <b>' + won.length + '</b> of the ' + plural(won.length + lost.length, 'target') + ' that sold, for ' + fm(sum(function (x) { return x.d.pay; })) + ' (' + fm(sum(function (x) { return A.payFor(S, c.me, x.id, x.t); })) + ' at your target prices).' : lost.length ? 'You didn\'t win any of the ' + plural(lost.length, 'target') + ' that sold.' : '',
            lost.length === 1 ? 'The one you lost ' + (past.length ? 'went past your stop.' : 'sold at or under your stop.') : lost.length ? (past.length ? past.length : 'None') + ' of the ' + lost.length + ' you lost went past your stop.' : '',
            is('never').length ? plural(is('never').length, 'target') + ' never came up.' : ''].filter(Boolean).join(' ') + '</p>';
          return o + '</div>';
        }
        o += '<h2 class="u-mt">What your plan costs</h2>';
        if (!n) return o + '<p class="muted">' + (X.length ? 'Nobody on your list is left to win. Add someone below.' : 'Nobody on it yet. Add players below, in the order you want them.') + '</p></div>';
        var bad = z.left < 0, many = z.more < 0, outN = names(z.out), keep = !bad && !many && z.out.length;
        // (a target you lead is paid from the money the lead already holds: said, or the two totals don't match)
        var led = z.on.filter(function (x) { return x.lead; }), held = led.length ? z.money - z.room.money : 0;
        o += '<p><b class="aur-gpv' + (bad ? ' bad' : '') + '">' + fm(z.cost) + '</b> of ' + fm(Math.max(0, z.money)) + (held > 0 && z.room.money > 0 ? ' (the ' + fm(z.room.money) + ' left and the ' + fm(held) + ' your lead' + (led.length > 1 ? 's' : '') + ' on ' + names(led) + ' hold' + (led.length > 1 ? '' : 's') + ')' : '') + ' if you win ' + (n === 1 ? names(z.on) : 'all ' + n) + ' at your target price' + (n === 1 ? '' : 's') + '.</p>';
        if (bad || many) o += '<div class="callout bad">' + ui.icon('alert') + ' <b>' + (bad ? fm(-z.left) + ' over your ' + what : '') + (bad && many ? ', and ' : '') + (many ? plural(-z.more, 'more player') + ' than you have spots for' : '') + '.</b> ' + (z.out.length === n ? 'It doesn\'t cover anyone at these prices.' : 'Going down your list, it covers ' + (z.out.length * 2 > n ? 'only ' + names(z.on.filter(function (x) { return x.fits; })) : 'everyone but ' + outN) + '.') + '</div>';
        else if (keep) o += '<div class="callout warn">' + ui.icon('alert') + ' <b>It fits, but only just.</b> The room keeps ' + fm(set.minBid) + ' of your ' + what + ' for each other open spot' + (z.low ? ', and ' + A.lowTxt(z.low, 'you', set.minBid) : '') + ', so you couldn\'t bid your target on ' + outN + '.</div>';
        else o += '<p class="good">' + ui.icon('check') + ' Leaves ' + fm(z.left) + (z.more ? ' for ' + plural(z.more, 'more spot') : ' and no open spots') + '.</p>';
        if (z.late.length) o += '<div class="callout ' + (set.futureCap === 'block' ? 'bad' : 'warn') + '">' + ui.icon('alert') + ' <b>Over a later cap: ' + z.late.map(function (x) { return esc(x.season) + ' by ' + fm(x.over); }).join(', ') + '.</b> ' + (set.futureCap === 'block' ? 'The room refuses a bid that does that.' : 'The room lets you, but you\'d have to clear that much by then.') + ' Fewer years or less money on someone fixes it.</div>';
        var sug = z.on.filter(function (x) { return !x.r.t; }).length, dear = z.on.filter(function (x) { return x.now > x.t; }), off = X.filter(function (x) { return !x.over && !x.on; });
        o += '<p class="small muted">' + (dear.length ? names(dear) + (dear.length > 1 ? ' count' : ' counts') + ' at what leading costs now, over your target. ' : '') + (z.stop > z.cost ? 'If each one went all the way to your stop: ' + fm(z.stop) + (z.stop > z.money ? ', ' + fm(z.stop - z.money) + ' over' : '') + '. ' : '') + (sug ? (sug === n ? 'The prices are' : plural(sug, 'target') + (sug === 1 ? ' is' : ' are')) + ' still HQ\'s suggestion. ' : '') + (off.length ? 'Not counted: ' + names(off) + '.' : '') + '</p>';
        return o + '</div>';
      }
      // the lines under a target's two prices: what they buy
      function buys(c, x) {
        var S = c.S, tT = A.term(S, x.t), tS = A.term(S, x.s), pay = A.payFor(S, c.me, x.id, x.t), o = [], cap = A.capFor(S, c.me, x.id), un = S.settings.unit || 1;
        o.push(h.years(tT) + ' through ' + esc(A.thru(S, tT)) + ' at your target' + (tS !== tT ? ', ' + h.years(tS) + ' at your stop' : ''));
        if (pay !== x.t) o.push('you\'d pay ' + fm(pay) + ' of a ' + fm(x.t) + ' bid (hometown discount)');
        var w = x.t % un || x.s % un ? 'Bids go in whole steps of ' + fm(un) : x.t < S.settings.minBid ? 'The minimum bid is ' + fm(S.settings.minBid) : x.s < x.t ? 'Your stop is under your target' : x.t > cap && !x.lead ? 'Your target is over the ' + fm(Math.max(0, cap)) + ' you could bid now' : '';
        return o.join('; ') + '.' + (w ? ' <span class="warn">' + ui.icon('alert') + ' ' + w + '.</span>' : '');
      }
      function where(c, x) {
        var S = c.S, v = c.v, L = x.L, can = c.live && c.mine && v.status !== 'done', b = '', t = '', now = AU.now(), mx = v && v.my && v.my.maxes[x.id];
        if (L && mx) mx = h.myMax(v, L, c.me);   // a plain bid, not a max (as on the card)
        if (L) {
          t = (x.lead ? '<b class="good">You lead at ' + fm(L.bid) + '</b>' : '<b>Up now at ' + fm(L.bid) + '</b>, ' + esc(h.tname(L.by)) + ' leads') + ' · ' + h.clk(L.ends, v.paused || v.status !== 'live', A.asleep(v.settings, now) && A.wakeAt(v.settings, now)) +
            (x.past ? '<br><span class="bad">' + (x.lead ? 'That' : 'The next bid, ' + fm(x.now) + ',') + ' is past your stop.</span>' : x.now > x.t ? '<br><span class="warn">' + (x.lead ? 'That' : 'The next bid, ' + fm(x.now) + ',') + ' is past your target.</span>' : '');
          if (can) b = '<button type="button" class="btn sm' + (x.hot ? ' primary' : '') + '" data-gp="card" data-ap="' + esc(x.id) + '" aria-label="Bid on ' + esc(x.n) + '">' + (x.lead ? 'See the bidding' : 'Bid') + '</button>';
        } else if (x.st === 'call') t = '<span class="warn">Not in the pool: ' + esc(A.team(S, x.cl.t).name) + ' can still keep this player' + (x.cl.proj ? ', and HQ expects ' + h.years(x.cl.proj) : '') + '.</span> Not counted until then.';
        else {
          t = (c.live ? 'Not put up yet' : '') + (!x.cl || x.cl.pick != null ? '' : (c.live ? '. ' : '') + (x.own ? 'Yours now: in the pool once you let go, as in your calls on the <a href="' + U.hash('offseason', null, { team: c.me === DP.state.team ? '' : c.me }) + '">Offseason Planner</a>' : 'In the pool only if ' + esc(A.team(S, x.cl.t).name) + ' lets go, as HQ expects'));
          if (can && v.status === 'live' && !A.canNominate(S, c.me, now)) b = '<button type="button" class="btn sm" data-gp="nom" data-ap="' + esc(x.id) + '" aria-label="Nominate ' + esc(x.n) + '">Nominate</button>';
        }
        if (can && x.st !== 'call') b += '<button type="button" class="btn sm" data-gp="max" data-ap="' + esc(x.id) + '" aria-label="' + (mx ? 'Change my max on ' : 'Set a max on ') + esc(x.n) + '">' + (mx ? 'Your max ' + fm(mx) : 'Set a max') + '</button>';
        return t || b ? '<span>' + t + '</span>' + (b ? '<span class="aur-pb">' + b + '</span>' : '') : '';
      }
      function row(c, x, no, first, last) {
        var id = esc(x.id), n = esc(x.n), g = hint(c.S, x.v), q0 = x.q, est = x.v ? 'HQ estimate <b>' + fm(x.v) + '</b>, ' + range(x.v) : 'No HQ estimate';
        var inp = function (k, l, val, sg) { return '<label>' + l + '<input type="text" inputmode="decimal" autocomplete="off" data-keep="' + k + '-' + id + '" data-gpi="' + k + '" data-ap="' + id + '" value="' + (val ? inM(val) : '') + '" placeholder="' + inM(sg) + '" aria-label="' + l + ' for ' + n + ', in $M' + (val ? '' : '. HQ suggests ' + inM(sg)) + '"></label>'; };
        return '<li class="aur-gpr' + (x.L ? x.lead ? ' lead' : ' up' : '') + '"><div class="aur-gph"><span class="aur-gpk" aria-hidden="true">' + no + '</span><span class="aur-pn"><b>' + (DP.E.byId[x.id] ? ui.plink(DP.E.byId[x.id], x.n) : n) + '</b> <span class="faint small aur-pos">' + [q0.pos, q0.nhl, q0.age ? 'age ' + q0.age : ''].filter(Boolean).map(esc).join(' · ') + '</span></span>' +
          '<span class="aur-ob"><button type="button" class="btn sm ghost" data-gp="up" data-ap="' + id + '" aria-label="Move ' + n + ' up"' + (first ? ' disabled' : '') + '>↑</button><button type="button" class="btn sm ghost" data-gp="down" data-ap="' + id + '" aria-label="Move ' + n + ' down"' + (last ? ' disabled' : '') + '>↓</button><button type="button" class="btn sm ghost" data-gp="off" data-ap="' + id + '" aria-label="Take ' + n + ' off your plan">✕</button></span></div>' +
          '<div class="small muted">' + est + '</div>' +
          '<div class="aur-gpp">' + inp('t', 'Target', x.r.t, x.r.s ? Math.min(g.t, x.r.s) : g.t) + inp('s', 'Stop at', x.r.s, Math.max(g.s, x.t)) + '</div>' +
          '<div class="small" data-o="b-' + id + '">' + buys(c, x) + '</div><div class="small ink2" data-o="f-' + id + '">' + fitHtml(c, x.id) + '</div>' +
          '<div class="small" data-o="c-' + id + '">' + (x.on && !x.fits ? '<span class="warn">Not covered: the players above use the ' + (sumsNow.more < 0 && sumsNow.left >= 0 ? 'spots' : 'money') + ' first.</span>' : '') + '</div>' +
          '<div class="small aur-gpw" data-o="w-' + id + '">' + where(c, x) + '</div></li>';
      }
      var sumsNow = null;
      function listHtml(c, X, z) {
        sumsNow = z;
        var open = X.filter(function (x) { return !x.over; }), shut = X.filter(function (x) { return x.over; }), o = '';
        if (open.length) o += '<p class="small muted" data-o="gray">' + (open.some(function (x) { return !x.r.t || !x.r.s; }) ? 'In $M, best first. Prices in gray are HQ\'s suggestions: type your own over them.' : 'In $M, best first.') + '</p><ol class="aur-gpol">' + (open.filter(function (x) { return x.L && !x.lead && !x.past; }).slice(0, 1).forEach(function (x) { x.hot = 1; }), '') + open.map(function (x, i) { return row(c, x, i + 1, !i, i === open.length - 1); }).join('') + '</ol>';
        else if (!X.length) o += '<p class="muted">List the players you want, best first. HQ suggests a target price and a price to stop at; type your own over them. On auction night both show on the player\'s card in the room, and a bid past your stop asks you once.</p>';
        if (shut.length) o += '<h3 class="aur-h3">Settled</h3><ul class="aur-pl aur-gpz">' + shut.map(function (x) {
          var d = x.d, t = x.st !== 'won' && d && d.by === c.me ? 'Won for ' + fm(d.bid) + ', then traded to ' + esc(h.tname(d.to)) : x.st === 'won' ? '<span class="good">Yours for ' + fm(d.bid) + '</span>, ' + h.years(d.term) + (d.pay !== d.bid ? ', you pay ' + fm(d.pay) : '') + vs(d.bid, x) : x.st === 'lost' ? 'Went to ' + esc(h.tname(d.by)) + ' for ' + fm(d.bid) + vs(d.bid, x) : x.st === 'kept' ? (x.own ? 'You keep this player, by your calls on the Offseason Planner' : esc(A.team(c.S, x.cl.t).name) + ' kept this player') : x.st === 'never' ? 'Never put up (' + (x.r.t ? 'your' : 'the') + ' target was ' + fm(x.t) + ')' : 'Not in this auction\'s pool';
          return '<li><span class="aur-pn"><b>' + esc(x.n) + '</b><br><span class="small">' + t + '</span></span><button type="button" class="btn sm ghost" data-gp="off" data-ap="' + esc(x.id) + '" aria-label="Take ' + esc(x.n) + ' off your plan">✕</button></li>';
        }).join('') + '</ul>';
        if (open.length) o += '<p class="controls"><button type="button" class="btn sm" data-gp="print">Print this plan</button></p><details class="fine"><summary>How to read this</summary><p>' + esc(DP.E.auctionOff()) + ' HQ\'s suggested target is its estimate; the suggested stop is the top of the range half the players land in.</p><p>The fit is how many category wins a season each would add to the players you have for ' + esc(c.S.settings.firstSeason) + ' (signed, kept, won and $0 prospects), at this season\'s rates against this season\'s teams. A starting spot you have nobody for counts as filled by a player at the lowest price, so the number is what he adds over one of those. Use it to compare players, not as a forecast. The War Room\'s number covers only the rest of this season, with today\'s roster.</p></details>';
        return o;
      }
      // ("your" for a price you typed, "the" for HQ's suggestion)
      function vs(bid, x) {
        var t = x.r.t ? 'your ' : 'the ', s = x.r.s ? 'your ' : 'the ';
        return ' <span class="faint">(' + (bid > x.s ? 'past ' + s + fm(x.s) + ' stop' : bid > x.t ? 'over ' + t + fm(x.t) + ' target, ' + (bid === x.s ? 'at ' : 'under ') + s + 'stop' : bid === x.t ? 'at ' + t + 'target' : 'under ' + t + fm(x.t) + ' target') + ')</span>';
      }
      function posHtml(c, P, X, z) {
        var o = split(c, P, X, z), gap = o.total - o.sum, cell = function (k, f, a, neg) { return '<td class="num' + (neg && a < 0 ? ' bad' : '') + '" data-o="' + f + k + '">' + (a ? mon(a) : '–') + '</td>'; };
        return '<div class="card"><h2>By position</h2><p class="small muted">Your plan for the ' + fm(o.total) + ' you ' + (S0 === 'setup' ? 'start with' : 'started with') + '. In gray, HQ\'s suggestion: ' + (o.short ? 'mostly for the starters you ' + (S0 === 'setup' ? 'are' : 'were') + ' short' + (S0 === 'setup' ? '' : ' when it opened') + ' (' + POS.filter(function (k) { return o.need[k]; }).map(function (k) { return o.need[k] + ' ' + k; }).join(', ') + ')' : 'by lineup spots, as you have a full set of starters') + '. Type your own, in $M.</p>' +
          '<div class="tbl-wrap" tabindex="0" role="region" aria-label="Budget by position"><table class="t aur-gptb"><thead><tr><th>Position</th><th class="num">Budget</th><th class="num">Won</th><th class="num">Targets</th><th class="num">Left</th></tr></thead><tbody>' + POS.map(function (k) {
            var r = o.rows[k]; return '<tr><td>' + PNAME[k] + '</td><td class="num"><input type="text" inputmode="decimal" autocomplete="off" data-keep="b-' + k + '" data-gpi="B" data-ap="' + k + '" value="' + (r.typed != null ? inM(r.typed) : '') + '" placeholder="' + inM(r.sug) + '" aria-label="Budget for ' + PNAME[k].toLowerCase() + ', in $M' + (r.typed != null ? '' : '. HQ suggests ' + inM(r.sug)) + '"></td>' + cell(k, 'pw', r.won) + cell(k, 'pp', r.plan) + cell(k, 'pl', r.left, r.typed != null) + '</tr>';
          }).join('') + '</tbody></table></div><p class="small" data-o="pg">' + (o.typed < 3 && gap >= 0 ? '' : gap < -5 ? '<span class="warn">' + ui.icon('alert') + ' That shares out ' + fm(-gap) + ' more than you have.</span>' : gap > 5 ? fm(gap) + ' isn\'t given to a position.' : '') +
          POS.filter(function (k) { return o.rows[k].typed != null && o.rows[k].left < 0; }).map(function (k) { return ' <span class="warn">' + PNAME[k] + ': ' + fm(-o.rows[k].left) + ' over.</span>'; }).join('') + '</p></div>';
      }
      // on paper: the list with its prices (boxes to type in don't print), room to write what each went for, the budget and the best
      // of the rest, for a night when the phone dies or the wifi does
      function paperHtml(c, P, X, z) {
        var S = c.S, open = X.filter(function (x) { return !x.over; }), won = X.filter(function (x) { return x.st === 'won'; }), sp = split(c, P, X, z), on = {}, yr = function (n) { return n + ' yr'; };
        var th = function (L) { return '<thead><tr>' + L.map(function (x) { return '<th' + (x[1] ? ' class="num"' : '') + '>' + x[0] + '</th>'; }).join('') + '</tr></thead>'; };
        X.forEach(function (x) { on[x.id] = 1; });
        var o = '<h2>' + esc(A.team(S, c.me).name) + ', ' + esc(S.settings.firstSeason) + ' auction</h2><p>' + [(A.capsOn(S) ? 'Cap space' : 'Money') + ' left <b>' + mon(z.room.money) + '</b>', 'open spots <b>' + z.room.spotsLeft + '</b>', 'can bid up to <b>' + fm(Math.max(0, A.capFor(S, c.me, ''))) + '</b>', 'minimum bid ' + fm(S.settings.minBid)].join(' · ') + (c.live ? '' : ' <span class="muted">(HQ\'s projection)</span>') + '</p>';
        o += '<table class="t aur-ppl">' + th([['', 1], ['Player'], ['HQ estimate', 1], ['Target', 1], ['Stop at', 1], ['Years'], ['Went to'], ['For']]) + '<tbody>' + open.map(function (x, i) {
          var a = A.term(S, x.t), b = A.term(S, x.s), pay = A.payFor(S, c.me, x.id, x.t);
          return '<tr><td class="num">' + (i + 1) + '</td><td><b>' + esc(x.n) + '</b> <span class="muted">' + [x.q.pos, x.q.nhl].filter(Boolean).map(esc).join(' ') + (pay !== x.t ? ', hometown discount' : '') + '</span></td><td class="num">' + (x.v ? fm(x.v) : '–') + '</td><td class="num"><b>' + fm(x.t) + '</b></td><td class="num"><b>' + fm(x.s) + '</b></td><td class="nw">' + (a === b ? yr(a) : a + ' to ' + yr(b)) + '</td><td class="aur-w"></td><td class="aur-w"></td></tr>';
        }).join('') + '</tbody></table>';
        if (won.length) o += '<p><b>Yours already:</b> ' + won.map(function (x) { return esc(x.n) + ' ' + fm(x.d.bid) + ', ' + yr(x.d.term); }).join('; ') + '</p>';
        o += '<h3>Budget by position</h3><table class="t">' + th([['Position'], ['Budget', 1], ['Won', 1], ['Targets', 1], ['Left', 1]]) + '<tbody>' + POS.map(function (k) { var r = sp.rows[k]; return '<tr><td>' + PNAME[k] + '</td>' + [r.b, r.won, r.plan, r.left].map(function (a) { return '<td class="num">' + (a ? mon(a) : '–') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
        var rest = Object.keys(S.pool).map(function (id) { return S.pool[id]; }).filter(function (p) { return p.v && !p.out && !on[p.id] && !A.sale(S, p.id); }).sort(function (a, b) { return b.v - a.v; });
        // a line on the plan takes the room of a line here: with 12 to 19 on it, fewer of the rest keep it on one page, on both papers and in any letters
        var rows = open.length + (won.length ? 1 : 0), n = rows > 11 && rows < 20 ? 29 - Math.ceil(rows * 1.2) : 15;
        return o + '<h3>Best of the rest, by HQ\'s estimate</h3><div class="aur-prest">' + ['F', 'D', 'G'].map(function (k) {
          return '<div><b>' + PNAME[k] + '</b><ul>' + rest.filter(function (p) { return (A.sheetPos(p.pos) || 'F') === k; }).slice(0, n).map(function (p) { return '<li><span>' + esc(p.n) + ' <span class="muted">' + esc(p.nhl || '') + '</span></span><span>' + fm(p.v) + '</span></li>'; }).join('') + '</ul></div>';
        }).join('') + '</div>';
      }
      paper = function () {
        var box = document.body.contains(el) && $('o'); if (!box) { paper = null; return; }
        var P = C && C.me ? planOf(C) : null; if (!P || !P.L.length || C.S.status === 'done') { box.innerHTML = ''; return; }
        var X = all(C, P); box.innerHTML = X.some(function (x) { return !x.over; }) ? paperHtml(C, P, X, sums(C, X)) : '';
      };
      function noteHtml(c, X) {
        var o = '', link = function (r, l) { return '<a class="btn sm" href="' + U.hash('auction-plan', null, { real: r ? 1 : '', team: r ? team : '' }) + '">' + l + '</a>'; }, liveMe = AU.v && AU.me().t;
        if (c.live && c.trial) o += '<div class="callout">This is the ' + c.trial + (load(c.id, c.me) ? '\'s copy of your plan: changes here don\'t touch the real one. ' + link(1, 'My real plan') + ' <button type="button" class="btn sm ghost" data-gp="fresh">Start again from my real plan</button>' : load(c.main, c.me) ? '. It shows your real plan until you change something here; then it has its own copy. ' + link(1, 'My real plan') : ': a plan you make here is only for it. The one for the real auction is separate. ' + link(1, 'My real plan')) + '</div>';
        if (!c.live) {
          if (real && AU.v) o += '<div class="callout">Your plan for the real auction, from HQ\'s projection. ' + link(0, 'Back to the ' + (AU.conn.mode === 'practice' ? 'practice room' : 'auction')) + '</div>';
          else o += '<div class="callout">' + (AU.conn && AU.conn.token ? '<b>The auction server isn\'t answering.</b> Until it does, this' : '<b>The auction isn\'t open on this device yet.</b> Until you <a href="#/auction-setup">sign in</a>, this') + ' uses the pool and cap space HQ projects. Your plan is still here when you\'re in, on this device and as the same team.</div>';
          o += '<div class="controls"><label>Your team ' + ui.teamSelect('aur-gpm', c.me, 'Pick your team') + '</label></div>';
        } else if (!liveMe) o += '<div class="controls"><label>Plan for ' + ui.teamSelect('aur-gpm', c.me, 'Pick your team') + '</label></div>';
        var last = c.live && c.me ? lastTxt(c, X) : '', nx = next(X), d = last && X.filter(function (x) { return x.d; }).sort(function (a, b) { return b.d.soldAt - a.d.soldAt; })[0];
        if (last && c.v.status !== 'done') o += '<div class="callout ' + (d.st === 'won' ? 'good' : 'warn') + '" role="status">' + last + '. ' + (nx ? 'Next in your plan: <b>' + esc(nx.n) + '</b>, target ' + fm(nx.t) + ', stop at ' + fm(nx.s) + (nx.L ? ', up now at ' + fm(nx.L.bid) : ', not put up yet') + '.' : 'Nobody else in your plan is left to win.') + '</div>';
        return o;
      }
      function addHtml(c, P) {
        var S = c.S, has = {}, x = q.trim().toLowerCase(), L; P.L.forEach(function (r) { has[r.id] = 1; });
        if (S.status === 'done') return '';
        var want = c.live && c.mine ? Object.keys(AU.want()).filter(function (id) { return !has[id] && S.pool[id] && !A.sale(S, id); }) : [], o = want.length ? '<p class="u-mts"><button type="button" class="btn sm" data-gp="star">★ Add ' + (want.length === 1 ? esc(h.pn(want[0])) + ' from my list' : 'the ' + want.length + ' on my list') + '</button></p>' : '';
        if (!P.L.length) browse = true;   // an empty plan starts with the pool's best, and they stay for the rest of this visit
        if (!x && !browse) return o;
        L = Object.keys(S.pool).map(function (id) { return S.pool[id]; }).filter(function (p) { return !p.out && !A.sale(S, p.id); }).concat((x ? S.calls || [] : []).filter(function (y) { return y.pick == null && y.t !== c.me && !S.pool[y.id]; }));
        L = L.filter(function (p) { return !has[p.id] && h.matches(p, x); }).sort(function (a, b) { return (b.v || 0) - (a.v || 0) || (a.n < b.n ? -1 : 1); });
        o += (x ? '' : '<p class="small muted u-mts">The highest estimates in the pool:</p>') + '<ul class="aur-pl">' + L.slice(0, more).map(function (p) {
          return '<li><span class="aur-pn">' + (DP.E.byId[p.id] ? ui.plink(DP.E.byId[p.id], p.n) : esc(p.n)) + ' <span class="faint small aur-pos">' + [p.pos, p.nhl, p.age ? 'age ' + p.age : ''].filter(Boolean).map(esc).join(' · ') + '</span><br><span class="small muted">HQ estimate ' + (p.v ? fm(p.v) : '–') + (p.t ? ' · ' + esc(A.team(S, p.t).name) + ' can still keep this player' : A.openLot(S, p.id) ? ' · up now at ' + fm(A.openLot(S, p.id).bid) : '') + '</span></span><button type="button" class="btn sm" data-gp="add" data-ap="' + esc(p.id) + '" aria-label="Add ' + esc(p.n) + ' to your plan">＋ Add</button></li>';
        }).join('') + '</ul>' + (L.length > more ? '<p class="small faint"><button type="button" class="btn sm ghost" data-gp="more">Show more</button> ' + (L.length - more) + ' more</p>' : !L.length ? '<p class="small muted">No player in the pool matches.</p>' : '');
        return o;
      }
      function moveHtml(c, P) {
        return '<details class="card fold" id="aur-gpmv"><summary><h2>Move it to another device</h2></summary><p class="small muted">The plan stays on this device, so your phone and your computer each have their own. To move it: copy the code here, send it to yourself, and paste it on the other one, on this page.</p>' +
          '<p class="controls"><button type="button" class="btn" data-gp="copy"' + (P.L.length || Object.keys(P.B).length ? '' : ' disabled') + '>' + ui.icon('copy') + 'Copy my plan</button></p>' +
          '<form class="aur-form" id="aur-gpcf"><label>Paste a plan\'s code<input type="text" id="aur-gpc" data-keep="gpc" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="PLAN1…"></label><p><button class="btn">Use this plan</button></p></form>' +
          (P.L.length ? '<p class="u-mt"><button type="button" class="btn sm ghost" data-gp="wipe">Clear this plan</button></p>' : '') + '</details>';
      }

      // numbers only, in place: while a price is being typed nothing is drawn over it
      function fresh(box, html) {
        var t = document.createElement('div'); t.innerHTML = html;
        U.qsa('[data-o]', t).forEach(function (n) { var o = U.qs('[data-o="' + n.getAttribute('data-o').replace(/["\\]/g, '\\$&') + '"]', box); if (o && o.innerHTML !== n.innerHTML) o.innerHTML = n.innerHTML; if (o && o.className !== n.className) o.className = n.className; });
        U.qsa('input[data-keep]', t).forEach(function (n) { var o = U.qs('input[data-keep="' + n.getAttribute('data-keep').replace(/["\\]/g, '\\$&') + '"]', box); if (o) { o.placeholder = n.placeholder; o.setAttribute('aria-label', n.getAttribute('aria-label')); } });
      }
      function typing(box) { var a = document.activeElement; return a && a.tagName === 'INPUT' && box.contains(a); }
      function put(box, html) { if (typing(box)) { dirty = true; fresh(box, html); } else h.paint(box, html); }

      var C = null;
      function draw() {
        if (!document.body.contains(el)) return;
        var k = AU.conn, wait = !real && k && k.mode === 'server' && k.token && !AU.v && AU.live !== 'down', c, P, X, z;
        h.paint(U.qs('#aur-bar', el), (AU.v && !real) || wait ? h.barHtml() : '');
        if (wait) { $('t').hidden = true; ['n', 's', 'b', 'x'].forEach(function (i) { h.paint($(i), ''); }); return; }
        if (!DP.E || !DP.E.auction) { h.paint($('n'), '<p class="muted">Loading…</p>'); return; }
        c = C = ctx(real, team); S0 = c.S.status; P = planOf(c); X = c.me ? all(c, P) : [];
        put($('n'), noteHtml(c, X));
        $('t').hidden = !c.me;
        if (!c.me) { ['s', 'b', 'x'].forEach(function (i) { h.paint($(i), ''); }); return; }
        z = sums(c, X); dirty = false;
        h.paint($('s'), sumHtml(c, X, z)); put($('l'), listHtml(c, X, z));
        h.paint($('u'), undo ? '<p class="small">' + esc(undo.r.n) + ' is off your plan. <button type="button" class="linkbtn" data-gp="undo">Put back</button></p>' : msg ? '<p class="small">' + msg + '</p>' : '');
        h.paint($('a'), addHtml(c, P)); $('add').hidden = S0 === 'done'; put($('b'), S0 === 'done' ? '' : posHtml(c, P, X, z));
        var op = U.qs('#aur-gpmv', el), was = op && op.open; put($('x'), moveHtml(c, P)); if (was) U.qs('#aur-gpmv', el).open = true;
        fits(c, X);
      }
      // the fits not worked out yet, a few at a time so a phone keeps up, then put in their places
      function fits(c, X) {
        var id = ++busy, todo = X.filter(function (x) { return !x.over && fitKnown(c, x.id) === undefined; }).map(function (x) { return x.id; });
        if (!todo.length) return;
        (function step() {
          if (id !== busy || !document.body.contains(el)) return;
          var t0 = Date.now(); do { fitWork(c, todo.shift()); } while (todo.length && Date.now() - t0 < 20);
          var P = planOf(c), Y = all(c, P); fresh($('l'), listHtml(c, Y, sums(c, Y)));
          if (todo.length) setTimeout(step, 0);
        })();
      }
      function say(t) { msg = t; undo = null; }
      // a button that went away or was turned off by its own press: a keyboard carries on from the next best one
      function on(k, id) { var b = U.qsa('[data-gp="' + k + '"]:not([disabled])', el).filter(function (x) { return !id || x.dataset.ap === id; })[0]; if (b) b.focus({ preventScroll: true }); return !!b; }
      function edit(fn) { change(C, fn); draw(); }
      function idx(P, id) { for (var i = 0; i < P.L.length; i++) if (P.L[i].id === id) return i; return -1; }
      function add(ids) {
        var n0 = planOf(C).L.length; ids = ids.slice(0, MOST - n0); if (!ids.length) { U.toast('A plan holds ' + MOST + ' players'); return; }
        var nm = function (id) { return (C.S.pool[id] || A.call(C.S, id) || {}).n || id; };
        say(ids.length === 1 ? esc(nm(ids[0])) + ' is number ' + (n0 + 1) + ' in your plan.' : ids.length + ' players added, from number ' + (n0 + 1) + '.');
        edit(function (P) { ids.forEach(function (id) { if (idx(P, id) < 0) P.L.push({ id: id, n: nm(id), t: null, s: null }); }); });
      }
      // a max bid, filled in at the plan's stop: the manager still presses Save
      function maxAt(id) {
        var P = planOf(C), i = idx(P, id), x = i >= 0 && look(C, P.L[i], i), has = AU.v.my && AU.v.my.maxes[id]; h.maxModal(id);
        var m = U.qs('#aur-mx'); if (m && x && !has) { m.value = inM(x.s); m.dispatchEvent(new Event('input', { bubbles: true })); m.select(); }
      }
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-gp]'), k = b && b.dataset.gp, id = b && b.dataset.ap; if (!b || !C) return;
        if (typing(el)) document.activeElement.blur();   // (a tap on a button leaves an iPhone's cursor in the box)
        if (k === 'add') {
          add([id]);
          if (q.trim().length > 3) { var qi = $('q'); q = qi.value = ''; h.paint($('a'), addHtml(C, planOf(C))); qi.focus({ preventScroll: true }); if (matchMedia('(pointer: coarse)').matches) qi.blur(); }   // a name: the next search starts empty (a position or an NHL team stays)
          else on('add');
        }
        else if (k === 'star') { var P0 = planOf(C); add(Object.keys(AU.want()).filter(function (x) { return idx(P0, x) < 0 && C.S.pool[x] && !A.sale(C.S, x); }).sort(function (x, y) { return (C.S.pool[y].v || 0) - (C.S.pool[x].v || 0); })); }
        else if (k === 'more') { more += 12; draw(); }
        else if (k === 'off') { var P1 = planOf(C), i = idx(P1, id); if (i < 0) return; undo = { r: P1.L[i], i: i }; undo.r.n = undo.r.n || h.pn(id); edit(function (P) { P.L.splice(i, 1); }); on('undo'); }
        else if (k === 'undo' && undo) { var u = undo; say(esc(u.r.n) + ' is back.'); edit(function (P) { if (idx(P, u.r.id) < 0) P.L.splice(Math.min(u.i, P.L.length), 0, u.r); }); on('off', u.r.id); }
        else if (k === 'up' || k === 'down') {
          say(''); edit(function (P) {   // past the ones already settled, which are listed apart
            var i = idx(P, id), s = k === 'up' ? -1 : 1, j = i + s; while (P.L[j] && look(C, P.L[j], j).over) j += s;
            if (i >= 0 && P.L[j]) { var x = P.L[i]; P.L[i] = P.L[j]; P.L[j] = x; }
          });
          if (!on(k, id)) on(k === 'up' ? 'down' : 'up', id);
        } else if (k === 'card') AU.card(id);
        else if (k === 'max') maxAt(id);
        else if (k === 'nom') h.nominateModal(id);
        else if (k === 'print') DP.printPage();
        else if (k === 'copy') U.copy(code(C, planOf(C)), 'Copied. Send it to yourself and paste it on the other device');
        else if (k === 'fresh') ui.ask('Drop the changes made to this copy? Your real plan shows again.', 'Drop them').then(function (y) { if (y) { MEM[kOf(C.id, C.me)] = null; U.store.del(kOf(C.id, C.me)); say(''); draw(); } });
        else if (k === 'wipe') ui.ask('Clear this plan? Every player, price and budget in it goes.', 'Clear it', { careful: true }).then(function (y) { if (y) { say(''); edit(function (P) { P.L = []; P.B = {}; }); } });
      });
      el.addEventListener('submit', function (e) {
        if (e.target.id !== 'aur-gpcf') return;
        e.preventDefault();
        var i = U.qs('#aur-gpc', el), r = uncode(i.value), had = planOf(C).L.length, tm = r && A.team(C.S, r.t); if (!i.value.trim()) { i.focus(); return; }
        if (!r) { U.toast('That isn\'t a whole plan code. Copy it again with "Copy my plan" on the other device', 5000); return; }
        var odd = [r.t !== C.me ? 'It was made for ' + (tm ? tm.name : 'another team') + '.' : '', r.y !== C.S.settings.firstSeason ? 'It was made for the ' + r.y + ' auction.' : ''].filter(Boolean).join(' ');
        var use = function () {
          i.value = ''; i.blur(); say('The plan is in: ' + plural(r.P.L.length, 'player') + '.'); edit(function (P) { P.L = r.P.L; P.B = r.P.B; });
          U.toast('Your plan is on this device now'); $('t').scrollIntoView({ block: 'start' });
        };
        if (had || odd) ui.ask('Use this plan (' + plural(r.P.L.length, 'player') + ')' + (had ? ' in place of the ' + plural(had, 'player') + ' here' : '') + '?' + (odd ? ' ' + odd : ''), 'Use it').then(function (y) { if (y) use(); }); else use();
      });
      // a price or a budget as it's typed: kept as soon as it can be read, and the sums follow
      function typed(i) {
        var k = i.dataset.gpi, id = i.dataset.ap, t = i.value.trim(), a = t ? parseM(t) : null, bad = !!t && !(a >= 0); i.setAttribute('aria-invalid', bad);
        if (bad || (k !== 'B' && a === 0)) return;
        change(C, function (P) { if (k === 'B') { if (a == null) delete P.B[id]; else P.B[id] = a; } else { var j = idx(P, id); if (j >= 0) P.L[j][k] = a; } });
        draw();
      }
      el.addEventListener('input', function (e) {
        if (e.target.id === 'aur-gpq') { q = e.target.value; more = 6; h.paint($('a'), addHtml(C, planOf(C))); } else if (e.target.dataset.gpi) typed(e.target);
      });
      el.addEventListener('change', function (e) {
        var i = e.target;
        if (i.id === 'aur-gpm') { location.hash = U.hash('auction-plan', null, { real: real ? 1 : '', team: i.value }); return; }
        if (!i.dataset.gpi) return;
        var a = i.value.trim() ? parseM(i.value) : null;
        if (i.value.trim() && !(a >= 0)) { U.toast('Can\'t read "' + i.value.trim().slice(0, 20) + '": type it in $M, like 5.5', 4000); return; }
        if (a) i.value = inM(a);
      });
      // out of the last box: what was held back while typing is drawn (after the tap that left it has landed)
      el.addEventListener('focusout', function () { setTimeout(function () { if (dirty && document.body.contains(el) && !typing(el)) draw(); }, 250); });
      redraw = function () { if (document.body.contains(el)) draw(); };
      // HQ's projected auction takes a phone a moment: the page is there first
      if (!AU.v && !HQS.S) { h.paint($('n'), '<p class="muted">Working out the pool and your cap space…</p>'); setTimeout(function () { if (document.body.contains(el)) draw(); }, 30); } else draw();
      h.live(el, draw);
    }
  };
})();
