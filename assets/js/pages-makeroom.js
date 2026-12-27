/* Dynasty Puck HQ - "Make room" on Contracts & Cap: an amount of cap space, this season or a later one, and the cheapest ways to get
   there. One move first: an IR slot, a Minors slot where a salary is on it, a drop, a player whose contract call can go the other way
   (next season), or a trade to a team that has the room and would use him; then two moves together when one isn't enough or two cost
   less. It only puts together what other pages already work out: the space (E.capWithIR, DP.auctionMoney, DP.planFor), what a drop
   costs (E.dropCost, E.dropKey's order, E.deadCap), the lineup (E.gain) and what a trade is worth to both (E.useValue, as in the
   Trade Finder). A link to it: #/cap?view=room&need=5&for=back (for: back = this season with the IR players back, now, 1, 2).
     DP.makeRoom.href(t, short)      the link to it (in pages-overview.js: the Dashboard has it before this file is there)
     DP.makeRoom.seasons(t)          the seasons it can be asked for, with the space the team has in each
     DP.makeRoom.steps(t, s)         every single move that frees something in that season
     DP.makeRoom.deal(t, p)          the team to trade him to and the pick to ask for, or null
     DP.makeRoom.pick(steps, short)  { one: single moves that are enough, best first, two: pairs, many: a set when no two are, or when a few small moves cost much less }
     DP.makeRoom.dear(x)             a move no manager would make: somebody good let go for nothing, or sold far below what he is worth to the team
     DP.makeRoom.best(steps, trades, short)  pick() without those; dear: the players it left out, when nothing else is enough
   Test: tools/test/check_season.js, tools/test/makeroom_check.js */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, M = DP.makeRoom, EPS = 0.0005;
  var STEPS = [1, 2, 3, 5, 8, 10, 12, 15, 20, 25, 30, 35, 40, 50, 60, 75, 90, 110];

  function num(v) { return typeof v === 'number' ? v : 0; }
  function names(L) { return L.length > 2 ? L.length + ' players' : L.map(function (p) { return p.n; }).join(' and '); }

  M.seasons = function (t) {
    var E = DP.E, L = [], ir, y;
    if (E.lockWeek() !== null) {   // (after the last lock nothing more is played for: this season's cap has no use left)
      ir = E.capWithIR(t);
      if (ir.back.length) L.push({ k: 'back', y: 0, l: DP.sy(0) + ', ' + 'IR back', have: ir.low, back: ir.back.map(function (x) { return x.p; }), today: ir.space });
      L.push({ k: 'now', y: 0, l: DP.sy(0) + (ir.back.length ? ', today' : ''), have: ir.space });
    }
    // later seasons as the Offseason Planner has them: signed contracts, dead cap and the contract calls (yours, else HQ's)
    for (y = 1; y < 3 && E.YEARS[y]; y++) L.push({ k: String(y), y: y, l: DP.sy(y), have: y === 1 ? DP.auctionMoney(t).space / 100 : DP.planFor(t, DP.planOf(t)).yrs[y].space });
    return L;
  };

  // dynasty value from season y on, and the same with what a drop's dead cap is worth on top (E.dropCost, from season y on)
  function later(p, y) { var E = DP.E, v = 0; for (var k = y; k < 7; k++) v += Math.pow(E.DISCOUNT, k) * num((p.yVal || [])[k]); return v; }
  function dropCost(p, y, dead) {
    var E = DP.E, v; if (!y) return E.dropCost(p);
    v = later(p, y); dead.forEach(function (d, k) { v += Math.pow(E.DISCOUNT, k) * E.LAMBDA * d / E.dpwY(k); }); return v;
  }

  // -> [{ p, how: 'IR' | 'minors' | 'drop' | 'call', free: $M in that season, dead: [$M by season], v: dynasty value lost,
  //       up: what a drop gives away on top if he still turns out well (E.dropUp; only the order counts it),
  //       lu: expected category wins the best lineups lose this season (null: not this season's business), use, call }]
  M.steps = function (t, s) {
    var E = DP.E, y = s.y, out = [], use = y ? {} : DP.lineupUsage(t), early = !!DP.early(0), hurt = {};
    if (!y) DP.irCheck(t).toIR.forEach(function (o) { hurt[o.p.id] = 1; });   // who could go to an IR slot, as the IR card has it
    var rows = y ? DP.planFor(t, DP.planOf(t)).rows : E.rosters[t].map(function (p) { return { p: p, cost: p.cy, status: [] }; });
    rows.forEach(function (r) {
      var p = r.p, c = r.cost[y], d, dead, off, k; if (r.tg || !(num(c) > 0) || keep(t, p)) return;
      var add = function (how, free, o) { if (free > EPS) out.push(Object.assign({ p: p, how: how, free: free, dead: [], v: 0, lu: null, use: use[p.id] || 0 }, o)); };
      if (typeof p.cy[y] !== 'number') {   // not under contract yet: a call that can go the other way, from the summer it is made in
        for (d = y; d > 1 && typeof p.cy[d - 1] !== 'number' && num(r.cost[d - 1]) > 0; d--);
        add('call', c, { v: later(p, d), call: r.status[d], from: d }); return;
      }
      off = y ? null : E.offCap(p);
      if (off && !(off === 'IR' && s.back && s.back.indexOf(p) >= 0)) return;   // not on this season's cap: nothing to free
      if (!y && hurt[p.id]) {
        k = E.irBack(Object.assign(Object.create(p), { fs: 'IR' }));
        if (!s.back || k === null) add('IR', c, { back: k });
      }
      // a salaried player short of the graduation limit: some already sit in a Minors slot, which takes the salary off this season's cap
      if (!y && !off && p.ct !== 'MNR' && num(p.cgp) < (p.gradThr || (p.G ? E.RULES.gradGoalie : E.RULES.gradSkater))) add('minors', c, { lu: early ? null : 0 });
      dead = E.deadCap(p).map(function (v, i) { return i < y ? 0 : v; });
      add('drop', c - dead[y], { dead: dead, v: dropCost(p, y, dead), up: E.dropUp(p, y), lu: y || early ? null : 0, salary: c });
    });
    return out;
  };
  function keep(t, p) { return !!DP.notes && t === DP.state.team && DP.notes.tag(p) === 'keep'; }

  // what the best lineups of the weeks left lose without them, in expected category wins
  M.lineup = function (t, ps) {
    var g = DP.E.gain(t, [], ps), P = DP.mycats ? DP.mycats.on(t) : [];
    return Math.max(0, -(P.length ? DP.mycats.kept(g.byCat, P) : g.total));
  };

  // Cale Makar was the first name to drop, Matthew Schaefer the one not to sign ("74.1 dynasty value lost"): the cheapest way there is, and one nobody
  // takes. So: whoever is worth a first-round pick or more to his team from that season on (DP.HOLD; its dead cap counted) isn't let go, nor one it is built
  // around (DP.core) who is worth anything; and a trade that costs the team as much is only named when nothing else is enough
  M.dear = function (x) { return x.how === 'trade' ? -x.d.mine >= DP.HOLD : (x.how === 'drop' || x.how === 'call') && (x.v >= DP.HOLD || (x.v >= 1 && DP.core(x.p))); };
  M.best = function (steps, trades, short) {
    var not = function (x) { return !M.dear(x); }, some = function (R) { return R.one.length || R.two.length || R.many; }, S = steps.filter(not), R = M.pick(S.concat(trades.filter(not)), short);
    if (!some(R)) R = M.pick(S.concat(trades), short);
    if (!some(R)) R.dear = steps.filter(M.dear);
    return R;
  };

  // The trade for one player, as "Sell candidates" and the Trade Finder see it: the team with the cap room he gains most value
  // with (E.valueGap), and one or two of its picks worth about what he is on the market and still leaving it better off. mine, theirs: use
  // value over all seasons (E.useValue), the picks included. null: nobody with the room would use him, or trades are closed
  var mem = { k: null };
  M.deal = function (t, p) {
    var E = DP.E, P = DP.mycats ? DP.mycats.on(t) : [], key = [E.version, t, E.nextOnly(), E.openFrom(), P.join(), DP.league.trades.length].join('|'), L, y1, c1, v, best = null, d = null, g, my, opts = [[]], pk;
    if (mem.k !== key) mem = { k: key, d: {} };
    if (p.id in mem.d) return mem.d[p.id];
    L = E.tradeL(E.LENS_MODEL); y1 = E.nextOnly() ? 1 : 0; c1 = num(p.cy[1]);
    // (nobody his team probably won't sell: DP.core, as on the Team Hub's sell list)
    if (p.yVal && p.r && !DP.core(p)) E.teams.forEach(function (u) {
      if (u === t || DP.sentBack(p, u) || DP.tooSoon(p, u)) return; var q = E.valueGap(p, u, L); if (best && q <= best.q) return;
      if (DP.tradeCap(u, [p], []).ok && (y1 || E.teamCap(u)[1].space >= c1 - EPS)) best = { u: u, q: q };
    });
    if (best && (g = E.useValue(best.u, [p], [], L).total) >= DP.DEAL_MIN) {
      my = E.useValue(t, [], [p], L, P).total; v = Math.max(0, E.dvWith(p, L));
      pk = E.picksOf(best.u).map(function (x) { return { pk: x, v: E.pickValue(x, L) }; }).filter(function (a) { return a.v > 0.05; });
      pk.forEach(function (a, i) { opts.push([a]); pk.slice(i + 1).forEach(function (b) { opts.push([a, b]); }); });
      opts.forEach(function (o) {
        var w = E.sum(o.map(function (a) { return a.v; })); if (w > Math.max(v * 1.15, v + 0.1) || g - w < DP.DEAL_MIN) return;
        if (!d || w > d.w + 0.05 || (w > d.w - 0.05 && o.length < d.get.length)) d = { to: best.u, get: o.map(function (a) { return a.pk; }), w: w, mine: my + w, theirs: g - w };
      });
      // a good player for a fraction of his worth is no way to make room: the Trade Finder has other kinds of deals for him
      if (d && v - d.w > Math.max(1, 0.35 * v)) d = null;
      // ... nor by what our own trades paid ("Trade Values", on the same scale), for one worth a first-round pick there: with his $9M a season Cole Caufield, 25,
      // is worth 1.1 to the model, and the page sent him to the Gators for a third-rounder. Our trades have him at 8.9, that pick at 1.6
      if (d && mem.o === undefined) mem.o = DP.ourPrices();
      if (d && mem.o) { v = E.dvWith(p, mem.o.L) * mem.o.k; if (v >= DP.HOLD && v - E.sum(d.get.map(function (k) { return E.pickValue(k, mem.o.L); })) * mem.o.k > 0.35 * v) d = null; }
    }
    return (mem.d[p.id] = d);
  };

  // the order: what it costs in steps of 0.5 (dynasty value with the upside a drop gives away, or the lineup if that is more), then the ones that need nobody's yes, then
  // E.dropKey's: less dead cap, fewer starts (an injured player sent to IR has none to lose), an IR slot before a Minors slot Fantrax
  // may refuse, less dynasty value
  function cost(x) { return Math.max(0, x.how === 'trade' ? -x.d.mine : x.v + (x.up || 0), x.lu || 0); }
  function key(X) {
    var E = DP.E, s = function (f) { return E.sum(X.map(f)); };
    return [Math.floor(s(cost) / 0.5 + 1e-9), s(function (x) { return x.how === 'trade' ? 1 : 0; }), Math.round(s(function (x) { return E.sum(x.dead); }) * 100), s(function (x) { return x.how === 'IR' ? 0 : x.use || 0; }), s(function (x) { return x.how === 'minors' ? 1 : 0; }), s(function (x) { return x.how === 'IR' || x.how === 'minors' ? 0 : x.p.DV || 0; })];
  }
  function order(a, b) { return DP.E.cmpKeys(a.key, b.key); }
  function set(X) { return { parts: X, free: DP.E.sum(X.map(function (x) { return x.free; })), key: key(X) }; }
  var FEW = 2;   // (key[0] is in steps of 0.5)
  function twice(a, b) { return !!a.d && !!b.d && a.d.to === b.d.to; }   // two trades with one team: it was asked for the room (and the picks) of one
  // the most these free together: one move a player, one trade a team (each player has one team to go to)
  M.most = function (L) {
    var by = {}, to = {}; L.forEach(function (x) { var o = by[x.p.id] = by[x.p.id] || {}, k = x.how === 'trade' ? 'tr' : 'own'; if (!o[k] || x.free > o[k].free) o[k] = x; });
    var more = function (o) { return o.tr.free - (o.own ? o.own.free : 0); }, all = Object.keys(by).map(function (k) { return by[k]; });
    all.forEach(function (o) { var u = o.tr && o.tr.d.to; if (u && more(o) > EPS && (!to[u] || more(o) > more(to[u]))) to[u] = o; });
    return all.map(function (o) { return o.tr && to[o.tr.d.to] === o ? o.tr : o.own; }).filter(Boolean);
  };
  M.pick = function (steps, short) {
    var enough = function (x) { return x.free >= short - EPS; }, one = steps.filter(enough).map(function (x) { return set([x]); }).sort(order), low = steps.filter(function (x) { return !enough(x); }), two = [], many = null;
    low.forEach(function (a, i) { low.slice(i + 1).forEach(function (b) { if (a.p !== b.p && !twice(a, b) && a.free + b.free >= short - EPS) two.push(set([a, b])); }); });
    two.sort(order);
    if (one.length) two = two.filter(function (x) { return x.key[0] < one[0].key[0]; });
    var top = two[0] || one[0];
    if (!top || top.key[0] >= 2 * FEW) {
      // the cheapest per dollar until it is enough, then without the ones it can do without. (Next to a move or two that are enough only when these few cost much
      // less: "trade Adam Fox for two first-round picks" was the way to $6M, and four players at the end of the roster free it as well)
      var got = [], have = {}, sum = 0;
      low.slice().sort(function (a, b) { return (cost(a) + 0.05) / a.free - (cost(b) + 0.05) / b.free; }).forEach(function (x) { if (sum < short - EPS && !have[x.p.id] && !got.some(function (g) { return twice(g, x); })) { have[x.p.id] = 1; got.push(x); sum += x.free; } });
      // (not enough that way: with each player's bigger move. "Everybody else frees $11.9M together, -$0.38M too little" stood there)
      if (sum < short - EPS) { got = M.most(low); sum = DP.E.sum(got.map(function (x) { return x.free; })); }
      if (sum >= short - EPS) { got.slice().sort(function (a, b) { return cost(b) - cost(a) || a.free - b.free; }).forEach(function (x) { if (sum - x.free >= short - EPS) { got.splice(got.indexOf(x), 1); sum -= x.free; } }); many = set(got); }
      if (many && top && (got.length > 5 || many.key[0] > top.key[0] - 2 * FEW)) many = null;
    }
    return { one: one, two: two, many: many };
  };

  // ------------------------------------------------------------ the card
  // dead cap by season in words: "$1.25M dead cap a season, 2026-27 to 2028-29"
  M.deadWords = function (dead) {
    var E = DP.E, on = dead.map(function (v, y) { return { v: v, y: y }; }).filter(function (x) { return x.v > EPS; }); if (!on.length) return 'no dead cap';
    var same = on.every(function (x) { return Math.abs(x.v - on[0].v) < 0.005; }), last = on[on.length - 1];
    return same ? U.m(on[0].v) + ' dead cap ' + (on.length === 1 ? 'in ' + E.YEARS[on[0].y] : 'a season, ' + E.YEARS[on[0].y] + ' to ' + E.YEARS[last.y]) : 'dead cap ' + on.map(function (x) { return U.m(x.v) + ' in ' + E.YEARS[x.y]; }).join(', ');
  };
  // who else could go to IR, when the season is counted with the IR players back (nobody: nothing, not "are injured ... frees $0.00M")
  M.toIR = function (ir) {
    return !ir.length ? '' : '<p class="small muted">' + ir.map(function (o) { return ui.plink(o.p); }).join(', ') + (ir.length === 1 ? ' is' : ' are') + ' injured and could go to an IR slot: that frees ' + U.m(DP.E.sum(ir.map(function (o) { return o.free; }))) + ', but only until ' + (ir.length === 1 ? 'the return' : 'they are back') + '. <button type="button" class="btn sm" data-mrnow="1">Count today only</button></p>';
  };
  // this season: a set of moves that leaves fewer players than starting places has only freed part of it ("7 moves together" freed $7.3M and left 15 for 20
  // places, and whoever fills one costs a million again)
  M.gaps = function (t, parts, back) {
    var E = DP.E, L = E.RULES.lineup, need = L.F + L.D + L.G, on = function (p) { return p.fs === 'A' || p.fs === 'R' || (back || []).indexOf(p) >= 0; }, all = E.rosters[t].filter(on).length, n = all - parts.filter(function (x) { return on(x.p); }).length;
    return !all || n >= need ? '' : '<p class="small muted">That leaves ' + n + ' on Active + Bench for ' + need + ' starting places. A prospect called up costs nothing; anybody picked up costs ' + U.m(E.RULES.minSalary) + ' or more of it again.</p>';
  };
  // from when a drop is counted: for a later season, in the summer before it
  M.when = function (y, over) {
    return y === 1 && over ? 'A drop now leaves dead cap from ' + DP.sy(1) + ' on.' :
      'Nothing has to happen before the summer of ' + DP.yr(y) + ': a drop then ' + (over ? '' : 'costs nothing this season and ') + 'leaves dead cap only from ' + DP.sy(y) + ' on, so that is how it is counted here.';
  };
  var DOES = { IR: 'IR slot', minors: 'Minors slot', drop: 'Drop', trade: 'Trade' };
  function does(x) { return x.how === 'call' ? (/^ELC$/.test(x.call) ? 'Don\'t sign his ELC' : 'Don\'t re-sign') : DOES[x.how]; }
  function wins(v) { return v < 0.05 ? 'lineup unchanged' : U.fmt(v, 1) + ' category wins lost this season'; }
  function costs(x) {
    var o = [], b = function (h, bad) { o.push(bad ? '<span class="bad">' + h + '</span>' : h); };
    if (x.how === 'IR') return 'nothing lost' + (x.back === null || x.back === undefined ? '' : ', until he is back (about week ' + DP.E.weeks[x.back].n + ')');
    if (x.how === 'minors') return ui.facts(['if Fantrax takes him there (' + num(x.p.cgp) + ' career NHL games)', x.lu === null ? 'he can\'t start from there' : wins(x.lu).replace('lost this season', 'lost if he stays down')]);
    if (x.how === 'trade') { if (x.lu !== null) b(wins(x.lu), x.lu >= 0.5); return ui.facts(o.concat(['no dead cap'])); }
    b(x.v < 0.05 ? 'no dynasty value lost' : U.fmt(x.v, 1) + ' dynasty value lost', x.v >= 1);
    if (x.up >= 0.5) o.push('more if he still turns out well');
    if (x.lu !== null) b(wins(x.lu), x.lu >= 0.5);
    if (x.how === 'drop') b(M.deadWords(x.dead));
    return ui.facts(o);
  }
  function line(x, own) {
    var d = x.d, h = '<div class="mr-x"><b>' + does(x) + '</b> <span class="mr-f">frees ' + U.m(x.free) + '</span><div class="small">';
    if (d) h += 'To ' + U.teamBadge(d.to) + ' ' + esc(U.teamName(d.to)) + ', ' + (d.get.length ? 'for about ' + d.get.map(function (k) { return esc(DP.E.pickLabel(k)); }).join(' and ') : 'for a late pick or nothing') + '. Worth ' + U.sgn(d.theirs, 1) + ' to them and ' + U.sgn(d.mine, 1) + ' to ' + (own ? 'you' : 'this team') + '. <a class="nw" href="' + (own ? U.hash('finder', null, { mode: 'give', p: x.p.id }) : U.hash('finder', null, { mode: 'get', p: x.p.id })) + '">Other deals →</a><br>';
    return h + '<span class="muted">' + costs(x) + '</span></div></div>';
  }
  function person(p, y) { return '<div class="mr-p">' + ui.pcell(p, { pos: 1, more: num(p.cy[y]) ? U.sal(p.cy[y]) + ' ' + esc(p.ct) : 'no contract for ' + DP.sy(y) + ' yet' }) + '</div>'; }
  // one <li> a player: his cheapest way, and the other ones under it
  function byPlayer(L) {
    var at = {}, out = []; L.forEach(function (s) { var x = s.parts[0], k = x.p.id; if (!at[k]) out.push(at[k] = { p: x.p, L: [] }); at[k].L.push(x); }); return out;
  }

  // the amounts to tap: at least half a million more than there is (PuckLuck, with $14.95M, was asked for "$0.05M more". 2026-12-24)
  M.amounts = function (have) { return STEPS.filter(function (v) { return v >= have + 0.5 - EPS; }).slice(0, 4); };
  M.card = function (t, q, own) {
    var S = M.seasons(t), s = S.filter(function (x) { return x.k === q.for; })[0] || S[0], n = q.need === undefined || q.need === '' ? NaN : +q.need, chips = M.amounts(s.have);
    if (isNaN(n)) n = s.have < -EPS ? 0 : chips[0]; n = Math.max(0, Math.min(200, n));
    if (s.have < -EPS) chips = [0].concat(chips.slice(0, 3));
    return { s: s, need: n, html: '<div class="card" id="cap-room" data-tv="room"><h2>Make room</h2><div class="hint">How much cap space ' + (own ? 'do you' : 'does this team') + ' want, and in which season? The cheapest ways to get there come first.</div>' +
      '<div class="controls"><label>Team ' + ui.teamSelect('mr-team', t) + '</label><label class="mr-sp">Space $M <input type="number" id="mr-need" inputmode="decimal" min="0" max="200" step="0.5" value="' + n + '"></label><label class="mr-se">Season <select id="mr-for">' + S.map(function (x) { return '<option value="' + x.k + '"' + (x === s ? ' selected' : '') + '>' + esc(x.l) + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="nb-r" role="group" aria-label="Amounts to tap">' + chips.map(function (v) { return '<button type="button" class="chip' + (v === n ? ' on' : '') + '" data-mr="' + v + '" aria-pressed="' + (v === n) + '">' + (v ? '$' + v + 'M' : 'Back under the cap') + '</button>'; }).join('') + '</div><div id="mr-out"></div></div>' };
  };

  // the answer, drawn when the drops are known and again with the trades. again(q): draw the page's card for other choices
  M.run = function (box, t, C, own) {
    var E = DP.E, s = C.s, short = C.need - s.have, alive = function () { return document.body.contains(box); }, y = s.y;
    var who = own ? 'You have ' : esc(U.teamName(t)) + ' has ', back = s.back, off = E.rosters[t].filter(function (p) { return keep(t, p) && num(p.cy[y]) > 0; }).length;
    var have = '<p class="mr-have">' + (s.have < -EPS ? (own ? 'You are ' : esc(U.teamName(t)) + ' is ') + '<b class="bad">' + U.m(-s.have) + ' over</b>' : who + '<b>' + U.m(s.have) + '</b>') + ' in ' + DP.sy(y) +
      (back ? ' once ' + esc(names(back)) + (back.length === 1 ? ' is' : ' are') + ' back from IR (' + U.m(s.today) + ' today)' : y === 1 && DP.callsIn(t).list.length ? ', with the contract calls as on the <a href="#/offseason">Offseason Planner</a>' : '') + '. ';
    if (short <= EPS) { box.innerHTML = have + '<b>That is enough for ' + U.m(C.need) + '</b>, with ' + U.m(-short) + ' to spare. Nothing has to go.</p>'; return; }
    have += '<b>' + U.m(short) + ' more</b> gets ' + (own ? 'you' : 'it') + (C.need ? ' to ' + U.m(C.need) : ' back under the cap') + '.</p>';
    var ir = DP.irCheck(t).toIR.filter(function (o) { return o.free > 0; }), steps = M.steps(t, s), need = steps.filter(function (x) { return x.lu !== null; }), open = !E.tradesClosed() || y > 0, trades = [];
    // the trades worth a look: players whose salary is enough alone, cheapest to lose first, then the rest for a pair
    // (not one who came by trade days ago, notes.js: the ones that would have been among them are named)
    var cand = !open ? [] : steps.filter(function (x) { return x.how === 'drop'; }).sort(function (a, b) { return (b.salary >= short - EPS) - (a.salary >= short - EPS) || cost(a) - cost(b); });
    var fresh = cand.slice(0, 10).filter(function (x) { return DP.justGot(x.p); }).map(function (x) { return x.p; }); cand = cand.filter(function (x) { return !DP.justGot(x.p); }).slice(0, 10);
    box.innerHTML = have + '<p class="muted small">Checking every contract…</p>';
    U.inTurns(need, function (x) { x.lu = M.lineup(t, [x.p]); }, function () {
      show(false);
      U.inTurns(cand, function (x) { var d = M.deal(t, x.p); if (d) trades.push({ p: x.p, how: 'trade', free: x.salary, dead: [], v: 0, lu: x.lu, use: x.use, d: d }); }, function () { show(true); }, alive);
    }, alive);

    function show(done) {
      var R = M.best(steps, trades, short), h = have, best = R.one.length && !(R.two.length) ? R.one[0] : R.two[0] || R.many, L = byPlayer(R.one), li = function (g) { return '<li>' + person(g.p, y) + g.L.map(function (x) { return line(x, own); }).join('') + '</li>'; };
      var sets = function (S) { return S.map(function (z) { var lu = z.parts.some(function (x) { return x.lu !== null; }) && z.parts.length > 1 ? M.lineup(t, z.parts.filter(function (x) { return x.how !== 'IR'; }).map(function (x) { return x.p; })) : null; return '<li><p class="mr-t"><b>Frees ' + U.m(z.free) + '</b>' + (lu === null ? '' : ' <span class="muted small">together: ' + wins(lu) + '</span>') + '</p>' + z.parts.map(function (x) { return person(x.p, y) + line(x, own); }).join('') + (y || DP.early(0) ? '' : M.gaps(t, z.parts, back)) + '</li>'; }).join(''); };
      if (!best && R.dear.length) { if (done || !cand.length) h += tooDear(R.dear); }
      else if (!best) h += '<div class="callout">' + (steps.length ? 'Every contract ' + (own ? 'you have' : 'this team has') + ' together frees less than that.' : 'There is no salary to move in ' + DP.sy(y) + '.') + '</div>';
      else {
        if (R.many) h += '<h3>' + (R.one.length || R.two.length ? 'Cheapest: ' : '') + R.many.parts.length + ' moves together</h3><ul class="list-plain mr">' + sets([R.many]) + '</ul>';
        if (R.two.length) h += '<h3>' + (R.one.length && !R.many ? 'Cheapest: two moves together' : 'Two moves together') + '</h3>' + (R.one.length ? '' : '<p class="small muted">No single move frees that much' + (steps.concat(trades).some(function (x) { return x.free >= short - EPS; }) ? ' without letting somebody good go' : '') + '.</p>') + '<ul class="list-plain mr">' + sets(R.two.slice(0, R.one.length ? 1 : 3)) + '</ul>';
        if (L.length) h += '<h3>' + (R.two.length || R.many ? 'With one move' : 'The cheapest way') + '</h3><ul class="list-plain mr">' + li(L[0]) + '</ul>' + (L.length > 1 ? '<h3>' + (R.two.length ? 'Next' : 'Other ways with one move') + '</h3><ul class="list-plain mr">' + L.slice(1, 5).map(li).join('') + '</ul>' : '');
      }
      if (!done && cand.length) h += '<p class="muted small">Searching for trades…</p>';
      if (done && y === 0 && open) h += capTrade(short);
      if (y) h += '<p class="small muted">' + M.when(y, E.seasonOver()) + (y > 1 ? ' The ' + DP.sy(y) + ' cap is a projection.' : '') + '</p>';
      else if (!open) h += '<p class="small muted">Trades are closed until the season is over, so none are listed.</p>';
      if (y === 0 && DP.early(0)) h += '<p class="small muted">What a move costs the lineup can be told once the ' + DP.sy(0) + ' auction has filled the rosters.</p>';
      steps.forEach(function (x) { if (x.how === 'IR') ir = 0; });
      if (back && ir) h += M.toIR(ir);
      if (off) h += '<p>' + DP.notes.leftOut(off, 'untouchable') + '</p>';
      if (fresh.length) h += '<p>' + DP.leftNew(fresh, 0, 'Left out of the trades: ') + '</p>';
      if (own && DP.mycats) h += DP.mycats.line(t, { say: 'What a move costs you here leaves them out; the Trade Machine counts all ' + E.NC + '.' });
      box.innerHTML = h + '<details class="fine"><summary>How this is worked out</summary><p>Moves are put in order of what they cost: the dynasty value lost (for a drop with the dead cap it leaves, and with what you give away if he still turns out well: his value averaged over his floor, expected and ceiling paths), or this season\'s lineup when that loses more, in steps of 0.5; then moves that need nobody\'s yes before trades; then less dead cap. Category wins = what the best lineups of the weeks left lose without the player. ' +
        'A trade is with the team that has the cap room for the whole salary and gains most from the player, for one or two of its picks (a pick has no salary); what it is worth to both is the Trade Finder\'s count over all seasons. A team that isn\'t contending isn\'t named for a player of 28 or older or one whose contract ends this season. A player who costs ' + DP.HOLD + ' or more to let go (about a first-round pick) isn\'t listed as a drop, and a trade that costs as much only when nothing else is enough. A player worth a first-round pick, by dynasty value or by what the league\'s own trades paid (Trade Values), isn\'t named for much less than that. Whether that team says yes is up to it.</p></details>';
    }
    // nothing is enough but letting somebody go whom nobody lets go: that is said, with who they are and where to find a trade for them
    function tooDear(D) {
      var sal = function (x) { return num(x.p.cy[y]) || x.free; }, sum = E.sum(M.most(steps.concat(trades).filter(function (x) { return !M.dear(x); })).map(function (x) { return x.free; })), gap = short - sum;
      if (E.sum(D.map(sal)) < gap - EPS) return '<div class="callout">Every contract ' + (own ? 'you have' : 'this team has') + ' together frees less than that.</div>';
      // (who earns enough, the one worth least first; nobody does: the highest salaries. "Gabe Perreault ($1.50M)" stood there for a gap of $16.3M.
      // Without the ones who are probably not for sale, if the others earn enough)
      var sale = D.filter(function (x) { return !DP.core(x.p); }); if (sale.length && E.sum(sale.map(sal)) >= gap) D = sale;
      var alone = D.filter(function (x) { return sal(x) >= gap; }).sort(function (p, q) { return p.v - q.v; }), all = alone.length ? alone : D.slice().sort(function (p, q) { return sal(q) - sal(p); });
      return '<div class="callout"><b>Not without trading somebody good.</b> ' + (sum > EPS ? 'Everybody else ' + (own ? 'you' : 'this team') + ' could let go frees ' + U.m(sum) + ' together, ' + U.m(gap) + ' too little. ' : '') + 'To drop one of the others, or not to sign him, costs what a first-round pick is worth or more, so none of them is listed. ' + (alone.length ? 'A trade for players who earn less does it: ' : 'It takes trades of more than one of them for players who earn less, the highest salaries here first: ') +
        all.slice(0, 3).map(function (x) { return '<a class="nw" href="' + U.hash('finder', null, { mode: own ? 'give' : 'get', p: x.p.id }) + '">' + esc(x.p.n) + ' (' + U.sal(sal(x)) + ') →</a>'; }).join(', ') + (alone.length > 3 ? (alone.length === 4 ? ', or one other' : ', or one of ' + (alone.length - 3) + ' more') : '') + '.</div>';
    }
    // this league trades cap space itself: who has it to spare, and what that much is worth to this team for the rest of the season
    function capTrade(amt) {
      var T = E.teams.filter(function (u) { return u !== t; }).map(function (u) { return { u: u, r: E.capWithIR(u).low }; }).filter(function (x) { return x.r >= amt - EPS; }).sort(function (a, b) { return b.r - a.r; }).slice(0, 3); if (!T.length) return '';
      var v = E.tradeUse([{ from: T[0].u, to: t, asset: { kind: 'cap', amt: amt } }], E.LENS_MODEL)[t].cap, pk = E.picksOf(t).map(function (k) { return { k: k, v: E.pickValue(k) }; }).sort(function (a, b) { return Math.abs(a.v - v) - Math.abs(b.v - v); })[0];
      return '<h3>Or trade for the cap space itself</h3><p class="small">' + T.map(function (x) { return '<span class="nw">' + U.teamBadge(x.u) + ' ' + esc(U.teamName(x.u)) + ' (' + U.m(x.r) + ')</span>'; }).join(', ') + (T.length === 1 ? ' has' : ' have') + ' that much to spare' + (T.length === 1 ? '' : ', the most of all') + '. ' + U.m(amt) + ' of room for the rest of ' + DP.sy(0) + ' is worth ' + (v < 0.05 ? 'next to nothing' : 'about ' + U.fmt(v, 1) + ' in dynasty value') + ' to ' + (own ? 'you' : 'this team') +
        (pk && v >= 0.05 && Math.abs(pk.v - v) <= Math.max(0.2, 0.25 * v) ? ', about what ' + (own ? 'your ' : 'its ') + esc(E.pickLabel(pk.k)) + ' is' : '') + '. <a class="nw" href="#/trade">Trade Machine →</a></p>';
    }
  };

  M.wire = function (el, t, C, own, go) {
    M.run(U.qs('#mr-out', el), t, C, own);
    var amt = function (v) { go({ need: v }); };
    U.qs('#mr-team', el).addEventListener('change', function (e) { go({ team: e.target.value, need: undefined, for: undefined }); });
    U.qs('#mr-for', el).addEventListener('change', function (e) { go({ for: e.target.value, need: undefined }); });
    U.qs('#mr-need', el).addEventListener('change', function (e) { amt(e.target.value === '' ? undefined : e.target.value); });
    U.qsa('[data-mr]', el).forEach(function (b) { b.addEventListener('click', function () { amt(b.dataset.mr); }); });
    el.onclick = function (e) { if (e.target.closest('[data-mrnow]')) go({ for: 'now' }); };   // (the answer is drawn again and again: one listener on the box)
  };
})();
