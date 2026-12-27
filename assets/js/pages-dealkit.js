/* Dynasty Puck HQ - Deal search: the best deals for one team across the whole league, without picking a player first
   (Trade Finder, "Search every team"; linked from the Trade Deadline page).
   1. What each piece is worth to each side: E.useValue (roster fit x window) of my pieces leaving me and joining each
      team, and of each team's pieces leaving it and joining me. Picks count at their lens value on both sides.
   2. Every one-for-one, two-for-one and one-for-two deal is screened by adding those up; it must be fair by trade value
      (model lens and the league's own, fitted to its trades) and help both sides.
   3. All of those that leave both caps legal (DP.tradeCap, the Trade Finder's rule) are worked out exactly (E.tradeUse: pieces interact).
      Kept for the data and team: every choice on the page only picks from them, so "Anything" has whatever a narrower one has.
   4. The top deals get playoff and title odds from the season simulation on the same random draws as the site's own. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  var FAIR = 0.15, FAIR_LG = 0.25, KEEP = 24, PICKS = 6, CAT_MIN = 0.15, CLEAR = 0.5, LOSES = 1.5, ENOUGH = 5;   // CAT_MIN: the Trade Machine's line for "Biggest category changes"
  DP.DEAL_MIN = 0.2;   // what a deal has to be worth to a team to be named, in category wins over the seasons (the Team Hub's buy and sell lists too)

  // a, b: totals of the two sides under a lens; how far apart, as a share of the larger
  function gap(a, b) { var m = Math.max(a, b); return m > 0 ? Math.abs(a - b) / m : 1; }

  // get, give: players. A healthy player for nothing but injured ones (still out the week after the next lock) is even on paper and nobody says
  // yes to it: Seth Jarvis for a hurt goalie and a hurt prospect was called "fair" (dynasty veteran, 2026-12-24). With a pick or somebody who plays, fine
  DP.hurtOnly = function (get, give) {
    var E = DP.E, lw = E.lockWeek(); if (lw === null || !get.length) return false;
    var out = function (p) { return E.injuredOut(p, lw + 1); };
    return get.every(out) && !give.every(out);
  };

  // A player a trade idea may name, but probably not a thing: young, worth a first-round pick or more and the team's past this season (a minors
  // contract, an ELC, more seasons signed, RFA rights), or got this season for a haul. The owner, 2026-12-24: "it shows Cutter Gauthier for me as
  // a trade candidate, he's young and has team control, I am not selling him"; then "you don't have to block players, but sometimes the context has
  // to be taken into account as potentially not a thing. I traded for Buium but I sent a haul to do so". So nobody is blocked: these come after the
  // others, only for an offer their team can't refuse, with the reason beside them (DP.holdSay). (Until then the line was under 23, worth 5, no
  // contender's. A contender does pay for this season with its future, so there only the ones worth HOLD_C or more.) One of yours you marked
  // "Would trade" is like anybody else; one marked Untouchable is never offered (notes.js)
  // (Under 25, checked against the league's own trades on 2026-12-25: a line that fades out by 27, or one by age and value, fits them no better;
  // 25 is the age traded most, 4 of 9 worth a first. tools/research/hold_age.js)
  DP.HOLD = 3; DP.HOLD_C = 10; DP.HOLD_AGE = 25; DP.CORE_PAY = 0.1;
  var CO = {}, HAUL = 1.5;
  function hold(p) {
    var E = DP.E, n = E.nextOnly(), lw = E.lockWeek(), T = (DP.league && DP.league.trades) || [], v; if (!p.gm || !p.age) return null;
    if (CO.v !== E.version || CO.n !== n || CO.w !== lw || CO.t !== T || CO.k !== T.length) CO = { v: E.version, n: n, w: lw, t: T, k: T.length, L: E.tradeL(E.LENS_MODEL), by: {} };
    if ((v = CO.by[p.id]) !== undefined) return v;
    var w = E.dvWith(p, CO.L), kid = U.ageNow(p) < DP.HOLD_AGE && !DP.pendingUFA(p) && w >= (E.contention()[p.gm].at(n && E.YEARS[1] ? 1 : 0).tier === 'contender' ? DP.HOLD_C : DP.HOLD), pd = DP.paid(p, w);
    return (CO.by[p.id] = kid || (pd && pd.now) ? { kid: kid, paid: pd && pd.now ? pd : null } : null);
  }
  // what his team sent for him, when that was a haul: the pieces of the trade that brought him, at today's trade values, less the others that came
  // with him; null when it is less than HAUL times what he is worth now, or less than a first-round pick. now: this season's trade (since July)
  DP.paid = function (p, w) {
    var E = DP.E, x = DP.cameBy(p), T = x && ((DP.league.trades || []).filter(function (t) { return t.date === x.d && t.moves.some(function (m) { return m.id === p.id && m.to === p.gm; }); })[0]); if (!T) return null;
    var L = E.tradeL(E.LENS_MODEL), val = function (m) { var q = m.kind === 'pick' ? E.pickByKey(E.pickKey(m)) : m.kind === 'cap' ? null : E.byId[m.id]; return !q ? 0 : Math.max(0, m.kind === 'pick' ? E.pickValue(q, L) : E.dvWith(q, L)); };
    var out = T.moves.filter(function (m) { return m.from === p.gm && m.kind !== 'cap'; }), inn = T.moves.filter(function (m) { return m.to === p.gm && m.id !== p.id; }), v = E.sum(out.map(val)) - E.sum(inn.map(val));
    if (w === undefined) w = E.dvWith(p, L);
    if (v < DP.HOLD || v < HAUL * w) return null;
    // (one who has left Fantrax's list, retired say, has only the name in the trade: he was counted as a pick)
    var names = function (l) { return l.filter(function (m) { return m.kind === 'player'; }).map(function (m) { return E.byId[m.id] ? E.byId[m.id].n : m.label || m.n || 'a player'; }); }, picks = function (l) { var k = l.filter(function (m) { return m.kind === 'pick'; }).length; return k ? [k === 1 ? 'a pick' : (k === 2 ? 'two' : k) + ' picks'] : []; };
    // the cap space that went along, and who came with him: four players of one trade each stood there as the whole return for Hagel and Broberg
    var cap = E.sum(T.moves.filter(function (m) { return m.kind === 'cap' && m.from === p.gm; }).map(function (m) { return m.amt || 0; })), too = names(inn);
    return { d: x.d, v: v, now: x.d >= E.Y0 + '-07-01', sent: names(out).concat(picks(out), cap > 0 ? [U.m(cap) + ' of cap space'] : []), too: (too.length > 1 ? [too.length + ' more players'] : too).concat(picks(inn)) };
  };
  DP.holdPaid = function (p) { var h = hold(p); return h && h.paid; };
  DP.core = function (p) { return !!hold(p) && DP.notes.tag(p) !== 'shop'; };
  // a team that isn't contending has no use for him: 28 or older, or gone after this season. No page adds him to what such a team gets, or has it pay picks for him
  DP.tooSoon = function (p, t) { var E = DP.E, c = E.nextOnly() || DP.early(0) ? null : E.contention()[t]; return !!c && c.tier === 'out' && ((!!p.age && U.ageNow(p) >= 28) || DP.pendingUFA(p)); };
  // the rule in words, for the pages that explain it
  DP.holdRule = function () { return 'under ' + DP.HOLD_AGE + ', worth ' + DP.HOLD + ' or more (' + DP.HOLD_C + ' on a contender) and his team\'s past this season; or got since July for at least ' + U.fmt(HAUL, 1) + ' times what he is worth now'; };
  // the reason in a few words: "22 and under team control", "you sent Dylan Cozens, Jackson LaCombe and two picks for him on November 12"
  DP.holdSay = function (p) {
    var h = hold(p), own = p.gm === DP.state.team; if (!h) return '';
    return [h.kid ? Math.floor(U.ageNow(p)) + ' and under team control past this season' : '', h.paid ? DP.paidSay(p, h.paid, own) : ''].filter(Boolean).join('; ');
  };
  DP.paidSay = function (p, x, own) { var and = function (l) { return l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0]; }; return (own ? 'you' : 'they') + ' sent ' + esc(and(x.sent) || 'a lot') + ' for ' + esc(and(['him'].concat(x.too || []))) + ' on ' + new Date(x.d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }); };
  // the offer: at least a tenth more back by trade value, no less by the prices of the league's own trades, and a category win better off over the
  // seasons. v, l: [what goes, what comes back] (l: null when that price has nothing to say). ps: the players who go; for one who cost a haul this
  // season at least that has to come back
  DP.noRefuse = function (v, l, gain, ps) {
    var more = 0; (ps || []).forEach(function (p) { var h = hold(p); if (h && h.paid) more += Math.max(0, h.paid.v - Math.max(0, DP.E.dvWith(p, CO.L))); });
    return v[1] >= Math.max((1 + DP.CORE_PAY) * v[0], v[0] + more) && (!l || l[1] >= l[0]) && gain >= 1;
  };
  // (p: one who cost his team a haul: that much at least)
  DP.noRefuseText = function (p) { return 'at least ' + Math.round(DP.CORE_PAY * 100) + '% more trade value back' + (p && DP.holdPaid(p) ? ' (and no less than what was sent for him)' : '') + ', and a gain of at least one category win over the seasons'; };

  // the pieces a team could move: its best players (and prospects) by trade value and its best picks
  function pieces(t, L, LL) {
    var E = DP.E;
    var pl = E.rosters[t].filter(function (p) { return p.r || p.ct === 'MNR'; }).map(function (p) { return { k: 'p:' + p.id, kind: 'player', p: p, asset: { kind: 'player', p: p }, v: E.dvWith(p, L), vl: E.dvWith(p, LL) }; })
      .filter(function (a) { return a.v > 0.4; }).sort(function (a, b) { return b.v - a.v; }).slice(0, KEEP);
    var pk = E.picksOf(t).map(function (x) { return { k: 'k:' + E.pickKey(x), kind: 'pick', pk: x, asset: { kind: 'pick', pk: x }, v: E.pickValue(x, L), vl: E.pickValue(x, LL) }; })
      .filter(function (a) { return a.v > 0.3; }).sort(function (a, b) { return b.v - a.v; }).slice(0, PICKS);
    return pl.concat(pk);
  }

  /* DP.dealSearch(me, {alive, step(done, total), then(deals), punt: categories I give up (mycats.js): they count for nothing on
     my side, as in the Trade Finder}): the work in slices of about 30 ms. Kept for the same data and team, so changing a filter only screens again (DP.dealPick). */
  var DS = {};
  DP.dealSearch = function (me, o) {
    var E = DP.E, P = o.punt || [], ck = E.version + '|' + me + '|' + E.openFrom() + '|' + E.nextOnly() + '|' + P.join();
    if (DS.k === ck) return o.then(DS.s);
    var L = E.tradeL(E.LENS_MODEL), LL = E.tradeL(E.fitLeagueLens()), mine = pieces(me, L, LL), S = { me: me, punt: P, L: L, LL: LL, mine: mine, by: {} }, jobs = [];
    var use = function (t, add, rem) { return E.useValue(t, add, rem, L).total; };
    // my side also split into this season's category wins (g) and the later seasons' value (l), for the "aim" choice
    var my = function (a, k, add, rem) { var u = E.useValue(me, add, rem, L, P); a[k] = u.total; a[k + 'G'] = u.g0; a[k + 'L'] = u.later; };
    mine.forEach(function (a) { if (a.kind === 'pick') { a.out = a.outL = -a.v; a.outG = 0; } else jobs.push(function () { my(a, 'out', [], [a.p]); }); });
    E.teams.forEach(function (t) {
      if (t === me) return;
      var th = pieces(t, L, LL), into = {}; S.by[t] = { th: th, into: into };
      th.forEach(function (b) {
        if (b.kind === 'pick') { b.out = -b.v; b.in = b.inL = b.v; b.inG = 0; return; }
        jobs.push(function () { b.out = use(t, [], [b.p]); }); jobs.push(function () { my(b, 'in', [b.p], []); });
      });
      mine.forEach(function (a) { if (a.kind === 'pick') into[a.k] = a.v; else jobs.push(function () { into[a.k] = use(t, [a.p], []); }); });
    });
    var i = 0;
    setTimeout(function slice() {   // the first slice after the page's first draw, not inside it
      if (o.alive && !o.alive()) return;
      if (DP.simDue && DP.simDue()) return void DP.simFirst(function () { setTimeout(slice, 0); });   // new rosters on the way: their odds in slices too
      for (var t0 = Date.now(); i < jobs.length;) { jobs[i++](); if (Date.now() - t0 > 30) break; }
      if (o.step) o.step(i, jobs.length);
      if (i < jobs.length) return void setTimeout(slice, 0);
      DS = { k: ck, s: S }; o.then(S);
    }, 60);
  };
  function pls(list) { return list.filter(function (a) { return a.kind === 'player'; }).map(function (a) { return a.p; }); }

  function hurt(get, give) { return !get.some(function (a) { return a.kind === 'pick'; }) && DP.hurtOnly(pls(get), pls(give)); }

  // every deal of these sizes that is fair, helps both by its pieces' own worth and leaves both caps legal, worked out exactly: S.all.
  // (Only each team's best 14 used to be, before the caps were looked at: for a team short of room all of them could fail there, and
  // "Anything" said there was no deal where "Draft picks" had two. 73 to 370 deals a team, about 1 ms each)
  function score(a, b) { return Math.min(a, b) + 0.25 * (a + b); }   // the Trade Finder's mutual fit
  function pool(S, then, alive) {
    var E = DP.E, me = S.me, all = [], sum = function (l, k) { var s = 0; for (var i = 0; i < l.length; i++) s += l[i][k]; return s; };
    var screen = function (t) {
      var B = S.by[t], th = B.th, mine = S.mine, i, j, k;
      var tryIt = function (g, r) {   // g: what I give, r: what I get
        var vg = sum(g, 'v'), vr = sum(r, 'v'); if (gap(vg, vr) > FAIR || Math.max(vg, vr) < 1.5) return;
        if (gap(sum(g, 'vl'), sum(r, 'vl')) > FAIR_LG) return;
        if (!g.concat(r).some(function (a) { return a.kind === 'player'; })) return;
        if (hurt(r, g) || hurt(g, r)) return;
        var m = sum(g, 'out') + sum(r, 'in'), h = sum(r, 'out'); g.forEach(function (a) { h += B.into[a.k]; });
        if (m >= DP.DEAL_MIN && h >= 0.1) all.push({ t: t, g: g, r: r });
      };
      for (i = 0; i < mine.length; i++) for (j = 0; j < th.length; j++) {
        tryIt([mine[i]], [th[j]]);
        for (k = i + 1; k < mine.length; k++) tryIt([mine[i], mine[k]], [th[j]]);
        for (k = j + 1; k < th.length; k++) tryIt([mine[i]], [th[j], th[k]]);
      }
    };
    // exact: the pieces of a deal interact (two centers for one spot), and the caps have to work
    var exact = function (d) {
      if (d.done) return; d.done = 1;   // (stopped half way by another choice: the next one goes on from there)
      d.capMe = DP.tradeCap(me, pls(d.r), pls(d.g)); d.capThem = DP.tradeCap(d.t, pls(d.g), pls(d.r)); if (!d.capMe.ok || !d.capThem.ok) return;
      var moves = d.g.map(function (a) { return { asset: a.asset, from: me, to: d.t }; }).concat(d.r.map(function (a) { return { asset: a.asset, from: d.t, to: me }; }));
      var u = E.tradeUse(moves, S.L); d.moves = moves; d.mine = u[me]; d.theirs = u[d.t];
      if (S.punt.length) { var v = E.useValue(me, pls(d.r), pls(d.g), S.L, S.punt); v.picks = d.mine.picks; v.total += v.picks; v.later += v.picks; d.mine = v; d.punt = 1; }
      d.s = score(d.mine.total, d.theirs.total); d.ok = d.mine.total > DP.DEAL_MIN && d.theirs.total > 0.1;
    };
    if (!then) { if (!S.all) { Object.keys(S.by).forEach(screen); S.all = all; } S.all.forEach(exact); S.ready = 1; return; }
    var go = function () { S.all = S.all || all; U.inTurns(S.all, exact, function () { S.ready = 1; then(); }, alive); };
    if (S.ready) then(); else if (S.all) go(); else U.inTurns(Object.keys(S.by), screen, go, alive);
  }

  // 'cat:Hit' as a category's number (-1: not one), and what a deal does to my expected category wins in it this season (E.gain)
  function catOf(want) { return want.indexOf('cat:') === 0 ? DP.E.CATS.map(function (c) { return c.k; }).indexOf(want.slice(4)) : -1; }
  function catName(c) { return c.name.replace(/ \([^)]*\)/, ''); }   // "Goals-against average", without "(lower wins)"
  function catGain(d, c) { return d.mine.by0 ? d.mine.by0[c] : 0; }

  DP.dealHasPick = function (d) { return d.g.concat(d.r).some(function (a) { return a.kind === 'pick'; }); };
  // how many of the league's trades on file had a draft pick in them; usual: more than half of at least ten
  DP.tradesWithPick = function () {
    var T = DP.league.trades || [], n = T.filter(function (t) { return t.moves.some(function (m) { return m.kind === 'pick'; }); }).length;
    return { n: n, of: T.length, usual: T.length >= 10 && n > T.length / 2 };
  };
  DP.pickSay = function (k, n, H) {
    return (k === 1 ? (n === 1 ? 'This one' : 'One of these') + ' has a draft pick in it' : (k === n ? 'All' : k) + ' of these have a draft pick in them') + ', as ' + H.n + ' of the league\'s ' + H.of + ' trades on file did. ';
  };
  // how often two teams have dealt, and how often the other one has at all, from the trades on file: who is likely to answer
  DP.dealt = function (me, t) {
    var o = { us: 0, all: 0, of: 0, from: '' };
    (DP.league.trades || []).forEach(function (x) {
      o.of++; if (!o.from || x.date < o.from) o.from = x.date; if (!x.moves.some(function (m) { return m.from === t || m.to === t; })) return;
      o.all++; if (x.moves.some(function (m) { return (m.from === t && m.to === me) || (m.from === me && m.to === t); })) o.us++;
    });
    return o;
  };
  DP.dealtText = function (me, t) {
    var o = DP.dealt(me, t); if (o.of < 10) return '';
    return '<span class="muted small d-with" title="' + esc('Of the ' + o.of + ' trades on file since ' + new Date(o.from + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }) + ', ' + U.teamName(t) + ' made ' + (o.all || 'none') + (o.all ? ', ' + (o.us || 'none') + ' of them with you' : '')) + '">' +
      (o.us ? o.us + ' trade' + (o.us > 1 ? 's' : '') + ' with you' : o.all ? (o.all > 1 ? o.all + ' trades, none with you' : '1 trade, not with you') : 'no trade on file') + '</span>';
  };
  // what this league's own trades paid, on the model's scale: L = the lens fitted to them, k = times this it reads like dynasty value (the
  // typical owned player is worth the same at both prices), n = trades. null with too few trades to say
  DP.ourPrices = function () {
    var E = DP.E, f = E.fitLeagueLens(), LL = E.tradeL(f), L = E.tradeL(E.LENS_MODEL); if (f.n < 10) return null;
    var a = E.P.filter(function (p) { return p.gm && E.dvWith(p, L) >= 3; }).map(function (p) { return E.dvWith(p, LL) / E.dvWith(p, L); }).sort(function (x, y) { return x - y; }); if (a.length < 20) return null;
    return { L: LL, k: 1 / a[a.length >> 1], n: f.n };
  };
  // ... and for a pick next to a player, as times the model's price of one: the lens weighs picks x4, but this season's production x2 as
  // well, so x4 alone says too much (2026-12-24: 2.2 times)
  DP.pickPremium = function () {
    var E = DP.E, o = DP.ourPrices(), L = E.tradeL(E.LENS_MODEL); if (!E.pickByKey || !o) return null;
    // (the typical one: it differs by the year of the draft, 3.2 to 4.1 times, and next year's alone was asked)
    var r = (DP.league.picks || []).filter(function (p) { return p.year > E.Y0 && E.pickValue(p, L) > 0.2; }).map(function (p) { return E.pickValue(p, o.L) / E.pickValue(p, L); }).sort(function (a, b) { return a - b; });
    return r.length ? { x: r[r.length >> 1] * o.k, n: o.n } : null;
  };

  /* DP.dealPick(S, {keep: {key: 1} pieces to leave out, mine or theirs, want: 'F' | 'D' | 'G' | 'young' | 'pick' | 'cat:Hit' (a category:
     what the deal adds to my expected wins in it over the weeks left, most first) | '', aim: 'now' (gains category wins this season) |
     'later' (gains in the seasons after) | '', n}): the best deals, exact. With then(deals) it works
     in slices and answers there (in one go it froze a slow phone for most of a second); alive() false stops it */
  DP.dealPick = function (S, f, then, alive) {
    var keep = f.keep || {}, want = f.want || '', aim = f.aim || '', cat = catOf(want);
    var isWant = function (b) { return !want || cat >= 0 || (want === 'pick' ? b.kind === 'pick' : want === 'young' ? b.kind === 'player' && b.p.age !== null && b.p.age <= 23 : b.kind === 'player' && (b.p.slot === want || (b.p.fd && (want === 'F' || want === 'D')))); };
    // to win more this season, the forward, defenseman or goalie asked for has to add to it himself (a contender after a goalie was shown
    // five deals with a 19 to 21-year-old in the minors thrown in)
    // ... and to build for later, somebody who is there later: a goalie of 36 whose contract ends this season was "a goalie" for a team starting over
    var isNow = function (b) { return isWant(b) && (aim !== 'now' || !/^[FDG]$/.test(want) || b.inG >= DP.DEAL_MIN) && (aim !== 'later' || b.kind === 'pick' || !DP.pendingUFA(b.p)); };
    var kept = function (a) { return keep[a.k]; }, top = function (l) { return l.slice().sort(function (a, b) { return b.v - a.v; })[0].k; };
    // somebody who came by trade days ago goes nowhere, and nothing goes back where it came from (notes.js)
    var newly = function (l, to) { return l.some(function (a) { return a.kind === 'player' ? DP.notFor(a.p, to) : DP.sentBack(a.pk, to); }); };
    // ... nor does a player his team is built around, but for an offer it can't refuse. One of mine in it: after every deal without one
    var sum = function (l, k) { return DP.E.sum(l.map(function (a) { return a[k]; })); }, built = {}, core = function (l) { return l.some(function (a) { return a.kind === 'player' && (a.k in built ? built[a.k] : (built[a.k] = DP.core(a.p))); }); };
    var yes = function (g, r, gain) { return !core(g) || DP.noRefuse([sum(g, 'v'), sum(r, 'v')], [sum(g, 'vl'), sum(r, 'vl')], gain, pls(g)); };
    // a team in the race for the playoffs isn't sent into a deal that costs it clearly this season, whatever comes back later: "for you +0.3" stood over
    // one that took 3.8 category wins and 7 points of playoff odds. Asked for (aim: later seasons) it is there
    var C = DP.E.nextOnly() || DP.early(0) ? {} : DP.E.contention(), race = function (t) { var c = C[t]; return !!c && (c.tier === 'contender' || (c.tier === 'bubble' && c.po >= 0.6)); };
    var loses = function (u, t) { return u.g0 < -LOSES && race(t); }, meOk = aim === 'later';
    // ... and a team that isn't contending isn't told first of a deal that gets it nothing but players of 28 and up (a goalie of 33 stood third for a team
    // with 1% playoff odds, over "most of what he gives comes too early for you"). A pick or picks worth as much with them, and it's another deal
    // (nor of one for its younger player that brings mostly somebody of 28 and up, 3 years older than him, and a prospect: a hurt goalie of 30 for Lafreniere, 25)
    var old = function (a) { return a.kind === 'player' && !!a.p.age && U.ageNow(a.p) >= 28; }, main = function (l) { return l.slice().sort(function (a, b) { return b.v - a.v; })[0]; };
    var soon = function (t, l, g) {
      var P = l.filter(function (a) { return a.kind === 'player'; }), O = P.filter(old), x = main(g); if (!C[t] || C[t].tier !== 'out' || !O.length || 2 * sum(O, 'v') <= sum(l, 'v')) return false;
      return O.length === P.length || (x.kind === 'player' && !!x.p.age && !old(x) && !DP.pendingUFA(x.p) && U.ageNow(main(O).p) - U.ageNow(x.p) >= 3);
    };
    // ... nor a team in the race of one that takes a regular from its lineups for a prospect or a pick, and category wins this season with him (the Team Hub tells the same team to buy)
    var plays = function (a) { return a.kind === 'player' && a.p.r && DP.E.seasonWar(a.p) > 0; }, sells = function (t, u, l, g) { return race(t) && u.g0 <= -0.3 && plays(main(g)) && !plays(main(l)); };
    // ... and nobody of a first-round pick for a first-round pick with a prospect on top: none of the league's first 29 trades had one each way (asked for picks: there)
    var first = function (l) { return l.some(function (a) { return a.kind === 'pick' && +a.pk.round === 1; }); }, swap = function (d) { return want !== 'pick' && first(d.g) && first(d.r) && pls(d.g.concat(d.r)).every(function (p) { return p.ct === 'MNR'; }); };
    // all of these come after the others (d.late: how far), and only while the list has fewer than ENOUGH deals: better five good ideas than eight.
    // A category is asked for to win it this season, so there the ones about my own side don't count, but what the other team wouldn't do and players who
    // are probably not for sale do (Seth Jarvis for a goalie of 30 stood first under "Wins" for a team that isn't contending)
    var late = function (d) { d.late = (core(d.g) ? 100 : 0) + (core(d.r) ? 50 : 0) + ((cat < 0 && (swap(d) || soon(S.me, d.r, d.g) || (!meOk && sells(S.me, d.mine, d.r, d.g)))) || soon(d.t, d.g, d.r) || sells(d.t, d.theirs, d.g, d.r) ? 60 : 0); };
    var rank = function (d) { return d.s - d.late; };
    var best = function () {
      var all = S.all.filter(function (d) { return d.ok && (meOk || !loses(d.mine, S.me)) && !loses(d.theirs, d.t) && !newly(d.g, d.t) && !newly(d.r, S.me) && yes(d.g, d.r, d.mine.total) && yes(d.r, d.g, d.theirs.total) && !d.g.some(kept) && !d.r.some(kept) && d.r.some(isNow) && (aim !== 'now' || d.mine.g0 >= 0.5) && (aim !== 'later' || (d.mine.later >= 0.3 && !soon(S.me, d.r, d.g))) && (cat < 0 || catGain(d, cat) > CAT_MIN); }); all.forEach(late); all.sort(function (a, b) { return cat >= 0 && (a.late - b.late || catGain(b, cat) - catGain(a, cat)) || rank(b) - rank(a); });
      var out = [], nT = {}, nG = {}, nR = {}, nP = {}, n = f.n || 8, H = DP.tradesWithPick(), bestFor = {}, worth = function (d) { return cat >= 0 ? catGain(d, cat) : d.mine.total; };
      all.forEach(function (d) { var r1 = top(d.r); if (!bestFor[r1]) bestFor[r1] = d; });
      var add = function (d, pass) {
        var g1 = top(d.g), r1 = top(d.r), b = bestFor[r1];
        if (out.length >= n || (nT[d.t] || 0) >= 2 || (nG[g1] || 0) >= 2 || nR[r1]) return;   // variety: a target once, a team or my piece twice
        // ... but never a price for him that is clearly worse than his best one, left out only for the piece it asks for or for having no draft
        // pick (below): "a first for Faulk and a second" (+0.3) stood here, and nothing said that Garand alone would do (+2.7)
        if (b !== d && worth(b) - worth(d) >= (cat >= 0 ? CAT_MIN : CLEAR)) { d = b; g1 = top(d.g); }
        // ... and my piece to two teams, not to one twice for something else (one name for Timo Meier was the owner's complaint), and no small piece on top of
        // every offer (the same goalie prospect stood in five of eight): in three at most. Fewer than ENOUGH that way: then these too, and last the late ones
        if (pass ? out.length >= ENOUGH : nP[d.t + g1] || d.g.some(function (a) { return nP[a.k] >= 3; })) return;
        nP[d.t + g1] = 1; d.g.forEach(function (a) { nP[a.k] = (nP[a.k] || 0) + 1; });
        nT[d.t] = (nT[d.t] || 0) + 1; nG[g1] = (nG[g1] || 0) + 1; nR[r1] = 1; out.push(d);
      };
      // the way this league trades (H): when most of its trades have a draft pick in them, the best deals without one fill no more than half of
      // the list, as long as there are others. A pick is worth the same to both sides, so by fit alone one deal in ten had one (25 of the
      // league's first 28 trades did)
      var bare = 0; all.some(function (d) { if (d.late) return false; var k = !H.usual || want === 'pick' || cat >= 0 || DP.dealHasPick(d), was = out.length; if (k || bare < n / 2) add(d, 0); if (!k) bare += out.length - was; return out.length >= n; });
      [0, 1, 2].forEach(function (pass) { all.some(function (d) { if (out.indexOf(d) < 0 && (pass === 2 || !d.late)) add(d, pass); return out.length >= n; }); });
      return out.sort(function (a, b) { return all.indexOf(a) - all.indexOf(b); });
    };
    if (!then) { pool(S); return best(); }
    pool(S, function () { then(best()); }, alive);
  };

  // ---------------------------------------------------------------- words
  function next(list) { return DP.E.sum(pls(list).map(function (p) { var v = p.yCost && p.yCost[1]; return typeof v === 'number' ? v : 0; })); }
  DP.dealWhy = function (d, me) {
    var E = DP.E, C = E.contention(), line = function (t, u, gets, gives) {
      var k = C[t], b = [], cw = d.punt && t === me ? 'wins in the categories you keep' : 'category wins';
      if (E.nextOnly()) b.push(u.later >= 0.3 ? 'better from ' + DP.sy(1) + ' on' : 'a small gain over the seasons ahead');   // a deal now can't help this season
      else if (u.g0 >= 0.3 && u.now >= u.later) b.push('better now (' + U.sgn(u.g0, 1) + ' ' + cw + ' the rest of this season' + (k.k[0] >= 1.15 ? ', and this season counts extra for ' + (k.tier === 'contender' ? 'a team in the title race' : t === me ? 'you' : 'them') : '') + ')');
      else if (u.later >= 0.3 && u.later >= u.now) b.push('better from ' + DP.sy(1) + ' on' + (u.g0 <= -0.3 ? ', costs ' + (t === me ? 'you ' : 'them ') + U.fmt(-u.g0, 1) + ' ' + cw + ' this season' + (k.k[0] < 0.6 ? ', which matter little to ' + (t === me ? 'you' : 'them') : '') :
        u.g0 >= 0.3 ? ', and ' + U.sgn(u.g0, 1) + ' ' + cw + ' the rest of this season' : k.k[0] >= 1.15 ? ', about even this season' : ''));   // ("Win more this season" listed deals that said only what they do later; a team in the race asks about now)
      else if (u.g0 < 0.3 && u.now >= 0.2) b.push('about as good now for less salary');
      else b.push('a small gain over the seasons ahead' + (u.g0 >= 0.3 ? ', and ' + U.sgn(u.g0, 1) + ' ' + cw + ' the rest of this season' : ''));
      var rent = DP.pendingUFA ? pls(gives).filter(DP.pendingUFA) : [], ds = next(gets) - next(gives);
      if (rent.length) b.push('gives up ' + rent.map(function (p) { return esc(p.n); }).join(' and ') + ', whose contract' + (rent.length > 1 ? 's end' : ' ends') + ' this season');
      // (a contract that ends and that the site expects them to sign again: it isn't on the cap pages, which count what is signed)
      var due = pls(gets).concat(pls(gives)).some(function (p) { return p.yCost && typeof p.yCost[1] === 'number' && p.yCost[1] > 0 && !(p.cy && typeof p.cy[1] === 'number'); });
      if (ds <= -1) b.push('saves ' + U.m(-ds, 1) + ' of ' + DP.sy(1) + ' cap' + (due ? ', counting a next contract the site expects' : ''));
      return b.join('; ');
    };
    return { mine: line(me, d.mine, d.r, d.g), theirs: line(d.t, d.theirs, d.g, d.r) };
  };
  var side = function (l) { return l.map(function (a) { return a.kind === 'player' ? '<div>' + ui.pcell(a.p, { pos: 1, more: '<span class="faint nowrap">' + (a.p.ct === 'MNR' ? 'minors contract, $0' : U.sal(a.p.sal26)) + '</span>' }) + '</div>' : '<div><span class="pos">PK</span> ' + esc(DP.E.pickLabel(a.pk)) + ' <span class="small faint">about #' + DP.E.pickOverall(a.pk) + '</span></div>'; }).join(''); };

  // why it could work and what could stop it (DP.fitSay, pages-suitors.js): two reasons a side, then what stands in the way. (What the lines above say
  // already is left out: the race a team is in, and this season's cap, which every deal here fits. Next season's is said)
  function low(x) { return /^(Helps|Adds|He|His|They|Building|Not|A) /.test(x) ? x.charAt(0).toLowerCase() + x.slice(1) : x; }   // (not a name)
  function facts(d, me) {
    var g = pls(d.g), r = pls(d.r), skip = /title race|playoff|cap room/i, L = [], one = function (t, gets, gives, u, who) {
      var f = DP.fitSay(t, gets, gives, u); if (!gets.length) return;
      [['pro', 2], ['con', 1]].forEach(function (k) { var l = f[k[0]].filter(function (x) { return !skip.test(x); }).slice(0, k[1]); if (l.length) L.push([k[0], who + l.map(low).join('; ')]); });
    };
    if (!DP.fitSay) return '';
    one(d.t, g, r, d.theirs, 'For them: '); one(me, r, g, d.mine, 'For you: ');
    g.concat(r).filter(DP.core).forEach(function (p) { L.push(['con', '<b>Probably not a thing:</b> ' + esc(p.n) + ' is ' + DP.holdSay(p).replace(/^(you|they) sent/, 'on ' + (p.gm === me ? 'your' : 'their') + ' team since $1 sent')]); });
    L.sort(function (a, b) { return (a[0] === 'con') - (b[0] === 'con'); });
    return L.length ? '<ul class="su-l small">' + L.map(function (x) { return '<li class="' + x[0] + '">' + ui.icon(x[0] === 'pro' ? 'tick' : 'alert') + '<span>' + x[1] + '</span></li>'; }).join('') + '</ul>' : '';
  }

  // a side that is over the cap once its injured players are back, with this deal or without it
  function capStill(d) {
    var one = function (c, you, who) {
      if (!c.still || (you && c.low - c.was < 0.005)) return '';   // (yours as it is anyway: once, over the deals, DP.capMine)
      return (you ? 'You\'d be ' : esc(who) + ' would be ') + '<b>' + U.m(-c.low) + ' over the ' + (c.y ? DP.sy(c.y) + ' cap</b>, ' : 'cap</b> once ' + (you ? 'your' : 'its') + ' injured players are back, ') + (c.low - c.was < 0.005 ? 'the same as without this deal.' : 'and ' + U.m(-c.was) + ' without this deal.');
    }, t = [one(d.capMe, 1), one(d.capThem, 0, U.teamName(d.t))].filter(Boolean).join(' ');
    return t ? '<p class="small muted">' + t + '</p>' : '';
  }

  // the search box: controls, then a card per deal
  // a team's playoff and title odds with a deal made, x, against its odds without it (n simulated seasons each, shared draws)
  DP.dealOdds = function (base, x, n) {
    var one = function (l, k, d) {
      var m = DP.oddsMove(k, base[k], x[k], n);
      return l + ' <b>' + DP.poPct(m.same ? base[k] : x[k], d) + '</b> ' + (m.same ? '(about the same)' : '(' + ui.delta(m.d, 1) + ')');
    };
    return '<span title="Your playoff and title odds with the deal made, from ' + n.toLocaleString('en-US') + ' simulated seasons. A change shows only when it is more than the simulation\'s own noise">' + one('Playoffs', 'po') + ' · ' + one('Title', 'champ', 1) + '</span>';
  };
  DP.dealSearchUi = function (box, me, punt, first, keepOpen) {   // first: what to look for from the start; keepOpen: whom I don't offer, unfolded
    var E = DP.E, kKey = 'dealkeep:' + me, keep = {}, want = '', aim = '', S = null, run = 0;
    (U.store.get(kKey, []) || []).forEach(function (k) { keep[k] = 1; });   // picks; a player not on offer is one tagged Untouchable (notes.js)
    var no = function (a) { return !!keep[a.k] || (a.kind === 'player' && DP.notes.off(a.p)); };
    var alive = function () { return document.body.contains(box); };
    // help in one category, my weakest first, by the ranks the Team Hub's weaknesses and Category Insights' "Rest of season" go by (not the ones I'm giving up)
    var rank = DP.teamSummary()[me].rank, cats = E.nextOnly() ? '' : '<optgroup label="Help in a category (your rank, rest of the season)">' + E.CATS.map(function (c, i) { return i; }).filter(function (i) { return punt.indexOf(E.CATS[i].k) < 0; }).sort(function (a, b) { return rank[b] - rank[a]; })
      .map(function (i) { return '<option value="cat:' + E.CATS[i].k + '">' + esc(catName(E.CATS[i])) + ' (' + U.ord(rank[i]) + ')</option>'; }).join('') + '</optgroup>';
    box.innerHTML = '<p class="small muted">Every one-for-one, two-for-one and one-for-two deal with the other ' + (E.teams.length - 1) + ' teams that is fair, fits both caps and helps <b>both</b> teams. Your team: ' + DP.tierBadge(me, 1) + '.</p>' +
      '<div class="controls"><label>Looking for <select id="ds-want">' + [['', 'Anything that helps'], ['F', 'A forward'], ['D', 'A defenseman'], ['G', 'A goalie'], ['young', 'A player 23 or younger'], ['pick', 'Draft picks']].map(function (x) { return '<option value="' + x[0] + '">' + x[1] + '</option>'; }).join('') + cats + '</select></label>' + (E.nextOnly() ? '' : '<label>Aim <select id="ds-aim"><option value="">Whatever suits my situation</option><option value="now">Win more this season</option><option value="later">Build for later</option></select></label>') + '</div>' +
      '<details class="ds-keep"' + (keepOpen ? ' open' : '') + '><summary class="small">' + ui.icon('lock') + ' Players I won\'t offer <span id="ds-kn"></span></summary><div class="controls" id="ds-k" role="group" aria-label="Players I won\'t offer"></div></details><p class="small" id="ds-cat" hidden></p><div id="ds-out" aria-live="polite"><p class="muted small">Working out what every player is worth to every team…</p></div>';
    if (first) { U.qs('#ds-want', box).value = first; want = U.qs('#ds-want', box).value; if (!want) U.qs('#ds-want', box).value = ''; }   // (one that isn't in the list: anything)
    var out = U.qs('#ds-out', box), kn = function () { var n = S.mine.filter(no).length; U.qs('#ds-kn', box).textContent = n ? '(' + n + ')' : ''; };
    // a category: where I stand in it, on both counts (this list and Category Insights each showed one of them: 11th here, 4th there), and who has it
    var where = function () {
      var c = catOf(want), b = U.qs('#ds-cat', box), H = E.history(); b.hidden = c < 0; if (c < 0) return;
      b.innerHTML = 'You are projected <b>' + U.ord(rank[c]) + '</b> in ' + esc(catName(E.CATS[c])) + ' over the rest of the season' + (H.nReg ? ', and are <b>' + U.ord(H.rankT[me][c]) + '</b> so far' : '') + '. <a href="' + U.hash('cats', null, { v: 'proj', cat: c, view: 'drill' }) + '">Who has some to spare →</a>';
    };
    var draw = function () {
      where(); if (!S || !alive()) return;
      var skip = {}, nNo = 0, nNew = 0, isNew = function (a) { return a.kind === 'player' && !!DP.justGot(a.p); }; S.mine.forEach(function (a) { if (no(a)) skip[a.k] = 1; });
      Object.keys(S.by).forEach(function (t) { S.by[t].th.forEach(function (a) { if (no(a)) { skip[a.k] = 1; nNo++; } else if (isNew(a)) nNew++; }); });
      var left = [nNo ? DP.notes.leftOut(nNo, '"not interested" player') : '', DP.leftNew(S.mine.filter(function (a) { return isNew(a) && !no(a); }).map(function (a) { return a.p; }), nNew)].filter(Boolean).map(function (x) { return '<p>' + x + '</p>'; }).join('') + DP.capMine(me);
      if (!S.ready) out.innerHTML = '<p class="muted small">Checking the fair deals for both teams and both caps…</p>';
      var id = ++run; DP.dealPick(S, { keep: skip, want: want, aim: aim, n: 8 }, function (D) { show(D, id, Object.keys(skip).length, left); }, function () { return alive() && id === run; });
    };
    var show = function (D, id, nSkip, left) {
      var sim = {}, cat = catOf(want), C = E.CATS[cat], H = DP.tradesWithPick(), nPk = D.filter(DP.dealHasPick).length;
      if (!D.length && C) { out.innerHTML = '<div class="callout">No deal of this size that is fair, fits both caps and helps both teams adds much in your category this season: ' + esc(catName(C)) + '. <a href="' + U.hash('cats', null, { v: 'proj', cat: cat, view: 'drill' }) + '">Category Insights</a> has the teams that are strong in it and the players who move it.</div>' + left; return; }
      if (!D.length) { out.innerHTML = '<div class="callout">No deal of this size is fair, fits both caps and helps both teams' + (want || aim || nSkip ? ' with these choices. Widen them, or' : '. You can still') + ' build a bigger one in the <a href="#/trade">Trade Machine</a>.</div>' + left; return; }
      out.innerHTML = left + '<div class="deals">' + D.map(function (d, i) {
        var w = DP.dealWhy(d, me), link = U.hash('trade', null, { t: me + ',' + d.t, a: d.g.map(function (a) { return a.k + '>' + d.t; }).concat(d.r.map(function (a) { return a.k + '>' + me; })).join('|') });
        // Active + Bench after the deal (prospects in Minors slots and picks take no spot)
        var sp = [['You', DP.tradeSpots(me, pls(d.r), pls(d.g))], ['They', DP.tradeSpots(d.t, pls(d.g), pls(d.r))]].filter(function (x) { return x[1] && x[1].over; });
        return '<div class="card deal"><div class="deal-h"><span class="faint">' + (i + 1) + '</span> ' + U.teamChip(d.t, { link: 1, b: 1 }) + ' ' + DP.tierBadge(d.t, 1) + ' ' + DP.dealtText(me, d.t) + '<a class="u-right btn sm" href="' + link + '" aria-label="Open this deal with ' + esc(U.teamName(d.t)) + ' in the Trade Machine">Open</a></div>' +
          '<div class="deal-s"><div><div class="small muted">You get</div>' + side(d.r) + '</div><div><div class="small muted">You give</div>' + side(d.g) + '</div></div>' +
          '<p class="small"><b>You:</b> ' + w.mine + '.<br><b>They:</b> ' + w.theirs + '.</p>' + facts(d, me) +
          '<div class="deal-n small">' + (C ? '<span title="Expected category wins in ' + esc(C.name) + ' over the weeks still to lock, with the best lineups after the deal">' + esc(C.l) + ' <b>' + ui.delta(catGain(d, cat), 1) + '</b> wins</span>' : '') + '<span>For you <b>' + ui.delta(d.mine.total, 1) + '</b></span><span>For them <b>' + ui.delta(d.theirs.total, 1) + '</b></span><span title="' + (d.capMe.y ? 'Cap space in ' + DP.sy(1) + ' after the deal, with the contracts already signed for it' : 'Cap space left this season after the deal, once injured players the projection brings back return') + '">Your ' + (d.capMe.y ? DP.sy(1) + ' ' : '') + 'cap space after <b>' + U.m(d.capMe.low) + '</b>' + (d.capMe.back.length ? ' once IR is back' : '') + '</span>' + (E.nextOnly() ? '' : '<span data-od="' + i + '" class="muted">odds…</span>') + '</div>' +
          capStill(d) + (sp.length ? '<p class="small muted">' + sp.map(function (x) { return x[0] + ' would have ' + x[1].n + ' on Active + Bench (' + x[1].lim + ' at most): ' + (x[1].over > 1 ? x[1].over + ' have' : 'one has') + ' to go.'; }).join(' ') + '</p>' : '') + '</div>';
      }).join('') + '</div>' + (C ? '<p class="small muted">The most help in ' + esc(catName(C)) + ' first: the change in your expected category wins in it over the weeks still to lock, the number the Trade Machine shows under "Biggest category changes".' + (D[D.length - 1].late ? ' Deals that are harder to make (a player who is probably not for sale, or little in it for the other team now) stand after the others.' : '') + '</p>' : '') + '<details class="fine"><summary>How these deals are picked</summary><p>"For you" and "for them" are the Trade Finder\'s use values: roster fit × how much each season counts for that team. Fair = trade values within ' + Math.round(FAIR * 100) + '%, and within ' + Math.round(FAIR_LG * 100) + '% by what this league\'s own trades paid. ' + (H.usual && nPk && !C && want !== 'pick' ? DP.pickSay(nPk, D.length, H) : '') + 'A player who is probably not for sale (' + DP.holdRule() + ') stands after the others, only for ' + DP.noRefuseText() + ', with the reason beside him. A first-round pick for a first-round pick with nobody but prospects beside them, an older player for the younger one of a team that isn\'t contending, or a team in the race giving up a regular for a prospect or a pick: only when there are fewer than ' + ENOUGH + ' other ideas, so a list can be shorter than eight. Nobody is given up for three weeks after a trade brought him. A team in the race for the playoffs loses at most ' + LOSES + ' expected category wins this season in any of them (choose "Build for later" to see yours that cost more); mark one of yours "Would trade" and he is on offer. It is a starting point for a talk, not advice that they will say yes. Pieces worth little on their own aren\'t searched: add those in the Trade Machine.</p></details>';
      // odds one deal at a time, on the same random draws as the site's own run, for the deals that have been on the screen: all
      // eight are some ten seconds of a slow phone's processor
      if (E.nextOnly() || DP.early(0)) return;   // no odds for a deal that can't touch this season, or before its auction
      var base = null, busy = 0, todo = [], live = function () { return alive() && id === run; };
      DP.getSim(function (res) {
        base = res.filter(function (r) { return r.t === me; })[0];
        var one = function () {
          if (!live()) return;
          if (!todo.length) { busy = 0; return; }
          busy = 1; var i = todo.shift(), d = D[i], cell = U.qs('[data-od="' + i + '"]', out), R = {}, ids = {};
          pls(d.g).concat(pls(d.r)).forEach(function (p) { ids[p.id] = 1; });
          R[me] = E.rosters[me].filter(function (p) { return !ids[p.id]; }).concat(pls(d.r)); R[d.t] = E.rosters[d.t].filter(function (p) { return !ids[p.id]; }).concat(pls(d.g));
          E.simSeason({ n: 1500, weeks: E.weeksFor(R, [me, d.t]), alive: live, then: function (a) {
            var x = a.filter(function (r) { return r.t === me; })[0]; sim[i] = x;
            if (cell) cell.innerHTML = DP.dealOdds(base, x, 1500), cell.className = '';
            setTimeout(one, 20);
          } });
        };
        var add = function (i) { todo.push(+i); if (!busy) one(); };
        if (!window.IntersectionObserver) { D.forEach(function (d, i) { add(i); }); return; }
        var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); add(U.qs('[data-od]', e.target).dataset.od); } }); if (!live()) io.disconnect(); }, { rootMargin: '200px' });
        U.qsa('.deal', out).forEach(function (c) { if (U.qs('[data-od]', c)) io.observe(c); });
      });
    };
    U.qs('#ds-want', box).addEventListener('change', function (e) { want = e.target.value; draw(); });
    if (U.qs('#ds-aim', box)) U.qs('#ds-aim', box).addEventListener('change', function (e) { aim = e.target.value; draw(); });
    DP.dealSearch(me, { punt: punt, alive: alive, step: function (i, n) { out.innerHTML = '<p class="muted small">Working out what every player is worth to every team: ' + Math.round(100 * i / n) + '%</p>'; }, then: function (s) {
      S = s;
      var chips = function () {
        U.qs('#ds-k', box).innerHTML = S.mine.map(function (a) { return '<button type="button" class="chip' + (no(a) ? ' on' : '') + '" data-k="' + esc(a.k) + '" aria-pressed="' + no(a) + '">' + (a.kind === 'player' ? esc(a.p.n) : esc(E.pickLabel(a.pk))) + '</button>'; }).join(''); kn();
      };
      // tags from before there were any (this page kept its own list of players)
      S.mine.forEach(function (a) { if (a.kind === 'player' && keep[a.k]) { delete keep[a.k]; DP.notes.set(a.p.id, 'keep'); } });
      chips();
      U.qs('#ds-k', box).addEventListener('click', function (e) {
        var b = e.target.closest('[data-k]'); if (!b) return;
        var a = S.mine.filter(function (x) { return x.k === b.dataset.k; })[0], on = no(a);
        if (a.kind === 'player') DP.notes.set(a.p.id, on ? '' : 'keep');   // redrawn by the watch below
        else { if (on) delete keep[a.k]; else keep[a.k] = 1; U.store.set(kKey, Object.keys(keep)); redo(); }
        var c = U.qsa('#ds-k [data-k]', box).filter(function (x) { return x.dataset.k === a.k; })[0]; if (c) c.focus();
      });
      var redo = function () { chips(); draw(); };
      DP.notes.watch(function () { if (!alive()) return false; redo(); });
      draw();
    } });
  };
})();
