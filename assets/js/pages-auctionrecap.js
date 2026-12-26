/* Dynasty Puck HQ (staging) - the auction room, looking back:
   1. "How it went" (#/auction-recap, the second button of Results): the auction so far or finished, in cards. A card is one
      list of rows: rows() draws it on the page and DP.drawCard (share.js) draws the same list as the picture for the group
      chat, so the two can't say different things (as in pages-review.js).
      Everything comes from the auction's public record: the bid history (AU.log), the sales (A.results), each team's money
      and spots (A.room), and, once it is over and only then, HQ's price estimates (compares(): none before the end, none in the
      example, so nothing here sways a bid). Bids undone, sales given back and sales corrected
      by the commissioner count as they stand now. Max bids, plans, queues and "the most this team can bid" are never read
      here (tools/test/auction_recap_check.js looks for them).
      example(): an auction between the computer's teams, played through in a second or two, to see the page before there is one.
   2. Next season's contract sheet (AU.nextSheet), one button on the Results page for the commissioner: the .xlsx the site's
      build reads (load_contracts in tools/build_data.py). docs/AUCTION_ROOM.md "Results". */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, A = window.DPA, AU = DP.AU;
  if (!A || !AU || !AU.h) return;
  var h = AU.h, fm = A.fmtM, POS = ['F', 'D', 'G'], PNAME = { F: 'Forwards', D: 'Defense', G: 'Goalies' };
  function plural(n, w) { return U.fmt(n) + ' ' + w + (n === 1 ? '' : 's'); }
  function sum(L, f) { return L.reduce(function (s, x) { return s + f(x); }, 0); }
  function most(L, f) { var b = null, v = -Infinity; L.forEach(function (x) { var y = f(x); if (y > v) { v = y; b = x; } }); return b; }
  // the others that are level with the one a line names ("" when it stands alone)
  function level(L, f, b, name) { var o = A.best(L, f).filter(function (x) { return x !== b; }).map(name); return o.length ? '. Level with ' + A.row(o) : ''; }
  function mon(a) { return (a < 0 ? '-' : '') + fm(Math.abs(a)); }
  function yrs(n) { return n + ' year' + (n === 1 ? '' : 's'); }

  // ================================================================== what happened, from the public record
  var BID = { open: 1, bid: 1, auto: 1, cm: 1 };
  function facts(S, log) {
    var set = S.settings, F = { S: S, set: set, log: log }, by = {}, stops = [], p0 = 0, moved = {}, changed = [];
    log.forEach(function (e) {
      if (e.l && BID[e.k] && !e.u) (by[e.l] = by[e.l] || []).push(e);
      if (e.l && (e.k === 'undo' || e.k === 'clock' || e.k === 'reopen')) moved[e.l] = 1;   // his clock was set by hand
      if (e.k === 'set') changed.push(e.at);
      if (e.k === 'pause') p0 = p0 || e.at; else if ((e.k === 'resume' || e.k === 'end') && p0) { stops.push([p0, e.at]); p0 = 0; }
    });
    // time on the clock between two moments: overnight and while the auction was paused it stood still
    function ran(a, b) { return A.awakeBetween(set, a, b) - sum(stops, function (p) { return A.awakeBetween(set, Math.max(a, p[0]), Math.min(b, p[1])); }); }
    // the lot a player was bid on: a corrected sale has a new number, and its bids stay under the old one
    function lotOf(i) {
      var d = S.done[i], j;
      while (d.cm && d.n) {
        for (j = i - 1; j >= 0 && !(S.done[j].pid === d.pid && S.done[j].ret && !S.done[j].void); j--);
        if (j < 0) break;
        i = j; d = S.done[j];
      }
      return d;
    }
    // the clock at each bid, worked out again from the bids and the clock settings. Kept only if it ends at the very second
    // the room itself closed him, so a clock changed by hand is left out rather than guessed
    function clocks(src, B) {
      if (!src.ends || moved[src.id] || changed.some(function (t) { return t > src.at && t < src.soldAt; })) return null;
      var ends = A.addAwake(set, src.at, set.openSecs * 1000), ext = set.extSecs * 1000, out = [], last = src.at, q = stops.filter(function (p) { return p[0] >= src.at; });
      var pass = function (t) { while (q.length && q[0][1] <= t) { var p = q.shift(); ends = A.addAwake(set, p[1], A.awakeBetween(set, p[0], ends)); } };
      B.forEach(function (e) {
        if (e.k === 'open' || e.at === last) return;   // (one move can write several bids: the max bids it set off)
        pass(e.at); last = e.at; out.push(A.awakeBetween(set, e.at, ends));
        if (set.extMode !== 'add') ends = Math.max(ends, A.addAwake(set, e.at, ext));
        else if (ext) { var x = A.addAwake(set, ends, ext); ends = set.extMax ? Math.max(ends, Math.min(x, A.addAwake(set, e.at, set.extMax * 1000))) : x; }
      });
      pass(src.soldAt);
      return Math.abs(ends - src.ends) < 1500 ? out : null;
    }
    var R = A.results(S), k = 0;
    F.sales = [];
    S.done.forEach(function (d, i) {
      if (d.ret || d.void) return;
      var r = R[k++], src = lotOf(i), p = S.pool[d.pid] || {}, B = by[src.id] || [];
      r.pos1 = A.sheetPos(r.pos) || 'F'; r.v = p.v || 0; r.lot = src.id; r.b = B; r.nom = d.nomBy || ''; r.fixed = src !== d;
      r.up = B.length ? ran(src.at, src.soldAt) : 0; r.clk = B.length ? clocks(src, B) : null;
      F.sales.push(r);
    });
    F.up = S.lots.map(function (l) { return { pid: l.pid, t: l.by, lot: l.id, b: by[l.id] || [], nom: l.nomBy }; });
    F.lots = F.sales.concat(F.up).filter(function (x) { return x.b.length; });
    F.lots.forEach(function (x) {   // who was in on him: bids and highest bid by team; second = the best of the others (two at the same price: the one that led at it, whose bid is the later line)
      x.in = {}; x.b.forEach(function (e, i) { var o = x.in[e.t] = x.in[e.t] || { t: e.t, n: 0, top: 0, i: 0 }; o.n++; if (e.a >= o.top) { o.top = e.a; o.i = i; } });
      x.second = F.up.indexOf(x) >= 0 ? null : most(Object.keys(x.in).filter(function (t) { return t !== x.t; }).map(function (t) { return x.in[t]; }), function (o) { return o.top + o.i / 1e5; });
    });
    F.bids = [].concat.apply([], F.lots.map(function (x) { return x.b; })).sort(function (a, b) { return a.s - b.s; });
    F.teams = S.teams.map(function (x) {
      var w = F.sales.filter(function (r) { return r.t === x.t; }), on = F.lots.filter(function (l) { return l.in[x.t]; }), rm = A.room(S, x.t);
      return { t: x.t, name: x.name, x: x, won: w, pay: sum(w, function (r) { return r.pay; }), years: sum(w, function (r) { return r.term; }), bids: sum(on, function (l) { return l.in[x.t].n; }), on: on,
        second: F.sales.filter(function (r) { return r.second && r.second.t === x.t; }), nom: F.lots.filter(function (l) { return l.nom === x.t; }), money: rm.money, spots: rm.spotsLeft,
        kept: (S.calls || []).filter(function (c) { return c.t === x.t && c.pick > 0; }) };
    });
    var tr = A.tradedTo(S); F.trades = A.tradesOn(S); F.moved = [];
    F.trades.forEach(function (x) { x.mv[0].concat(x.mv[1]).forEach(function (m) { if (tr[m.p] && !tr[m.p].was[tr[m.p].t] && F.moved.indexOf(m.n) < 0) F.moved.push(m.n); }); });
    F.kept = S.status === 'setup' ? [] : (S.calls || []).filter(function (c) { return c.pick > 0; });
    // bids in the last moments of a clock: ten seconds, or ten minutes when clocks run for hours
    var W = set.openSecs <= 3600 ? 10 : 600, C = F.sales.filter(function (r) { return r.clk; });
    C.forEach(function (r) { r.late = r.clk.filter(function (ms) { return ms <= W * 1000; }).length; });
    F.late = { secs: W, all: C, n: sum(C, function (r) { return r.late; }), lots: C.length, of: F.sales.filter(function (r) { return r.b.length; }).length, top: most(C, function (r) { return r.late; }) };
    F.busy = busy(F, ran);
    return F;
  }
  // the hour (or, in an auction of under three hours, the ten minutes) with the most bids, in the league's own time zone
  function busy(F, ran) {
    var B = F.bids; if (B.length < 10) return null;
    var tz = F.set.sleep && F.set.sleep.tz || 'America/New_York', span = ran(B[0].at, B[B.length - 1].at), step = span < 3 * 36e5 ? 10 : 60, bin = {};
    B.forEach(function (e) { var t = Math.floor(e.at / 6e4) * 6e4, k = t - A.localMin(t, tz) % step * 6e4; bin[k] = (bin[k] || 0) + 1; });
    var k = +most(Object.keys(bin), function (x) { return bin[x]; }), days = B[B.length - 1].at - B[0].at > 864e5;
    var f = function (t, o) { return U.tie(new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: tz, hour: 'numeric', minute: '2-digit' }, o)).format(new Date(t))); };
    return { n: bin[k], at: k, step: step, text: f(k, days ? { weekday: 'short', month: 'short', day: 'numeric' } : {}) + ' to ' + f(k + step * 6e4, { timeZoneName: 'short' }) };
  }

  // ================================================================== the cards. A row's words are a string, or parts:
  // 'text', { p: player id, n: name } (a link on the page) and { b: 'text' } (bold on the page)
  function plain(x) { return typeof x === 'string' ? x : (x || []).map(function (y) { return typeof y === 'string' ? y : y.p ? y.n : y.b; }).join(''); }
  function linked(x) {
    return typeof x === 'string' ? esc(x) : (x || []).map(function (y) {
      return typeof y === 'string' ? esc(y) : y.p ? (DP.E.byId[y.p] ? h.plink(DP.E.byId[y.p], y.n) : esc(y.n)) : '<b>' + esc(y.b) + '</b>';
    }).join('');
  }
  function who(r) { return { p: r.pid, n: r.n }; }
  function tn(F, t) { return A.name(F.S, t); }
  function meta(r) { return [r.pos, r.nhl].filter(Boolean).join(', '); }
  function dur(ms) {
    if (ms < 6e5) { var s = Math.round(ms / 1e3); return (s >= 60 ? plural(Math.floor(s / 60), 'minute') + (s % 60 ? ' ' : '') : '') + (s % 60 ? plural(s % 60, 'second') : ''); }
    var m = Math.round(ms / 6e4), d = Math.floor(m / 1440), x = Math.floor(m % 1440 / 60), y = m % 60, o = d ? [plural(d, 'day')] : [];
    if (x) o.push(plural(x, 'hour')); if (!d && y) o.push(plural(y, 'minute'));
    return o.join(' ');
  }
  // HQ's estimates beside the prices: only an auction that's over, never the example (it is looked at before the real one)
  function compares(F) { return F.S.status === 'done' && !F.ex; }
  function state(F) { var S = F.S; return F.ex ? 'the computer\'s teams' : S.status === 'done' ? 'final' : S.paused ? 'so far, during the pause' : 'so far'; }
  function sub(F) { return F.set.name + ' · ' + state(F); }
  var CARD = {
    sum: function (F) {
      var R = F.sales, n = R.length, pay = sum(R, function (r) { return r.pay; }), big = most(R, function (r) { return r.bid; }), long = most(R.filter(function (r) { return r.up; }), function (r) { return r.up; }), L = F.late, by = function (r) { return r.n + ' (' + tn(F, r.t) + ')'; };
      var buy = F.teams.filter(function (x) { return x.won.length; }).length, o = [{ kind: 'nums', list: [[n, 'Players sold'], [fm(pay), 'In salary handed out'], [F.bids.length, F.up.length ? 'Bids, with ' + F.up.length + ' still up' : 'Bids'], [sum(R, function (r) { return r.term; }), 'Contract years'], [fm(Math.round(pay / n)), 'Average salary'], [buy + ' of ' + F.teams.length, 'Teams that bought somebody']] }];
      o.push({ kind: 'item', t: big.t, top: 'Highest bid', text: [who(big), ', ' + fm(big.bid)], sub: tn(F, big.t) + ', ' + yrs(big.term) + (big.pay !== big.bid ? '; pays ' + fm(big.pay) + ' with the hometown discount' : '') + level(R, function (r) { return r.bid; }, big, by) });
      if (long && R.length > 2 && long.up > F.set.openSecs * 1000 + 1500) o.push({ kind: 'item', t: long.t, top: 'Longest on the clock', text: [who(long), ', ' + dur(long.up)], sub: 'From nomination to sale' + (A.sleepAt(F.set, 0) ? ', nights and pauses left out' : ', pauses left out') + '. ' + tn(F, long.t) + ' waited it out for ' + fm(long.bid) });
      if (F.busy) o.push({ kind: 'item', top: F.busy.step === 60 ? 'Busiest hour' : 'Busiest ten minutes', text: F.busy.text, sub: F.busy.n === F.bids.length ? 'All ' + U.fmt(F.busy.n) + ' bids' : plural(F.busy.n, 'bid') + ' of the ' + U.fmt(F.bids.length) });
      if (L.n && L.lots >= L.of / 2) o.push({ kind: 'item', top: 'Down to the wire', text: L.n === 1 ? 'One bid came in with ' + lastly(L) + ' left' : 'Bids came in with ' + lastly(L) + ' left ' + U.fmt(L.n) + ' times', sub: L.n > 1 ? (L.top.late > 1 ? [(L.top.late === L.n ? 'All' : String(L.top.late)) + ' of them on ', who(L.top), level(L.all, function (r) { return r.late; }, L.top, function (r) { return r.n; })] : ['Never twice on the same player']).concat(L.lots < L.of ? ['. Counted for ' + L.lots + ' of ' + L.of + ' players; the other clocks were changed by hand'] : []) : [who(L.top)] });
      if (F.trades.length) o.push({ kind: 'item', top: 'Traded while it ran', text: plural(F.trades.length, 'trade') + ' between teams', sub: (F.moved.length ? F.moved.join(', ') + (F.moved.length === 1 ? ' has' : ' have') + ' a new team. ' : '') + 'The cards go by who won each player' });
      if (F.kept.length) o.push({ kind: 'item', top: 'Before it opened', text: plural(F.kept.length, 'player') + ' kept for ' + fm(sum(F.kept, function (c) { return c.a; })), sub: 'Entry-level and RFA deals, by the teams that had them' });
      return { id: 'sum', title: 'The auction in numbers', sub: sub(F), rows: o };
    },
    fight: function (F) {
      var L = F.sales.filter(function (r) { return r.b.length >= 4 && r.second; }).sort(function (a, b) { return b.b.length - a.b.length || b.bid - a.bid; }), x = L[0]; if (!x) return null;
      var ts = Object.keys(x.in).length, B = x.b, keep = 9, cut = B.length > keep + 2, o = [{ kind: 'lead', t: x.t, top: meta(x), text: [who(x)], sub: plural(B.length, 'bid') + ' from ' + ts + ' teams, and ' + tn(F, x.t) + ' had the last word at ' + fm(x.fixed ? B[B.length - 1].a : x.bid) + ', for ' + yrs(x.term) + '.' }];
      o.push({ kind: 'head', text: 'The bidding' });
      B.forEach(function (e, i) {
        if (cut && i && i < B.length - keep) { if (i === 1) o.push({ kind: 'text', flat: 1, muted: 1, text: '… ' + plural(B.length - keep - 1, 'more bid') + ' …' }); return; }
        o.push({ kind: 'team', t: e.t, text: tn(F, e.t) + (i ? '' : ' opened'), right: fm(e.a) });
      });
      if (x.fixed) o.push({ kind: 'text', flat: 1, muted: 1, text: 'Corrected by the commissioner afterwards: ' + tn(F, x.t) + ', ' + fm(x.bid) + '.' });
      if (L.length > 1) o.push({ kind: 'head', text: 'Next in line' });
      L.slice(1, 4).forEach(function (r) { o.push({ kind: 'item', t: r.t, top: plural(r.b.length, 'bid') + ', ' + Object.keys(r.in).length + ' teams', text: [who(r), ', ' + fm(r.bid)], sub: tn(F, r.t) + ' over ' + tn(F, r.second.t) }); });
      return { id: 'fight', title: 'The biggest fight', sub: sub(F), rows: o, lot: x.lot, more: 'Every bid on ' + x.n };
    },
    est: function (F) {
      if (!compares(F)) return null;
      var R = F.sales.filter(function (r) { return r.v && (r.b.length || !r.cm); }), d = function (r) { return r.bid - r.v; }; if (R.length < 4) return null;
      var bid = sum(R, function (r) { return r.bid; }), est = sum(R, function (r) { return r.v; }), p = Math.round((bid / est - 1) * 100), o = [{ kind: 'nums', per: 3, list: [[fm(bid), 'Winning bids'], [fm(est), 'HQ\'s estimates for them'], [(p > 0 ? '+' : p < 0 ? '-' : '') + Math.abs(p) + '%', p > 0 ? 'Over the estimates' : p < 0 ? 'Under the estimates' : 'Right on the estimates']] }];
      var one = function (r) { o.push({ kind: 'item', t: r.t, top: 'Estimate ' + fm(r.v), text: [who(r), ', ' + fm(r.bid)], sub: tn(F, r.t) + ', ' + fm(Math.abs(d(r))) + (d(r) < 0 ? ' under' : ' over') }); };
      var lo = R.filter(function (r) { return d(r) < 0; }).sort(function (a, b) { return d(a) - d(b) || a.i - b.i; }).slice(0, 3), hi = R.filter(function (r) { return d(r) > 0; }).sort(function (a, b) { return d(b) - d(a) || a.i - b.i; }).slice(0, 3);
      if (lo.length) { o.push({ kind: 'head', text: 'Slipped through' }); lo.forEach(one); }
      if (hi.length) { o.push({ kind: 'head', text: 'Wanted more than HQ thought' }); hi.forEach(one); }
      o.push({ kind: 'text', flat: 1, muted: 1, text: 'HQ\'s estimate is a model\'s guess from before the auction, not a fact.' });
      return { id: 'est', title: 'Against HQ\'s estimates', sub: sub(F), rows: o, note: 'The winning bid against the estimate the pool showed when the player was nominated (it doesn\'t change once the auction is open). The bid, before any hometown discount.' + (R.length < F.sales.length ? ' Players without an estimate, and sales the commissioner entered without any bidding, are left out.' : '') + ' ' + DP.E.auctionOff() };
    },
    pos: function (F) {
      var R = F.sales, min = F.set.minBid, o = [], tot = sum(R, function (r) { return r.pay; }); if (R.length < 3) return null;
      // (the shares add up to 100: what rounding down leaves goes to the largest remainders. Each rounded by itself, they said 44, 52 and 5)
      var pc = POS.map(function (k, i) { var x = 100 * sum(R.filter(function (r) { return r.pos1 === k; }), function (r) { return r.pay; }) / tot; return { i: i, n: Math.floor(x), r: x % 1 }; }), rest = 100 - sum(pc, function (x) { return x.n; });
      pc.slice().sort(function (a, b) { return b.r - a.r; }).slice(0, rest).forEach(function (x) { x.n++; });
      POS.forEach(function (k, i) {
        var L = R.filter(function (r) { return r.pos1 === k; }), p = sum(L, function (r) { return r.pay; }), b = most(L, function (r) { return r.pay; });
        o.push({ kind: 'item', top: PNAME[k], text: L.length ? fm(p) + ' for ' + plural(L.length, 'player') : 'Nobody sold', sub: b ? [pc[i].n + '% of the money. Most: ', who(b), ', ' + fm(b.pay) + ' to ' + tn(F, b.t) + level(L, function (r) { return r.pay; }, b, function (r) { return r.n + ' (' + tn(F, r.t) + ')'; })] : '' });
      });
      o.push({ kind: 'nums', per: 3, list: [[R.filter(function (r) { return r.bid === min; }).length, 'Went for the ' + fm(min) + ' minimum'], [R.filter(function (r) { return r.bid >= 500; }).length, 'Went for $5M or more'], [fm(median(R.map(function (r) { return r.bid; }))), 'The middle price']] });
      return { id: 'pos', title: 'Where the money went', sub: sub(F), rows: o };
    },
    bid: function (F) {
      if (F.bids.length < 10) return null;
      var T = F.teams, o = [], nam = function (x) { return x.name; }, b = most(T, function (x) { return x.bids + x.on.length / 1e3; }), s = most(T, function (x) { return x.second.length; }), nm = most(T, function (x) { return x.nom.length; }), q = T.filter(function (x) { return x.won.length >= 2 && x.won.every(function (r) { return r.b.length; }); });
      var ef = q.length ? most(q, function (x) { return -x.bids / x.won.length + x.won.length / 1e4; }) : null;
      o.push({ kind: 'item', t: b.t, top: 'Most bids', text: b.name + ', ' + b.bids, sub: 'On ' + plural(b.on.length, 'player') + '. Won ' + b.won.length + level(T, function (x) { return x.bids; }, b, nam) });
      if (s.second.length > 1) o.push({ kind: 'item', t: s.t, top: 'Second place most often', text: s.name + ', ' + s.second.length + ' times', sub: ['Somebody has to set the price: '].concat(list(s.second.slice().sort(function (a, c) { return c.bid - a.bid; })), level(T, function (x) { return x.second.length; }, s, nam)) });
      if (ef) o.push({ kind: 'item', t: ef.t, top: 'Least fuss', text: ef.name + ', ' + plural(ef.won.length, 'player') + ' with ' + plural(ef.bids, 'bid'), sub: 'The fewest bids for each player won, of the teams with two or more' + level(q, function (x) { return -x.bids / x.won.length; }, ef, nam) });
      if (nm.nom.length > 1) o.push({ kind: 'item', t: nm.t, top: 'Put up the most players', text: nm.name + ', ' + nm.nom.length, sub: (function (n) { return n ? 'Won ' + n + ' of them' : 'Other teams took it from there'; })(nm.nom.filter(function (l) { return l.i && l.t === nm.t; }).length) + level(T, function (x) { return x.nom.length; }, nm, nam) });
      return { id: 'bid', title: 'Who did the bidding', sub: sub(F), rows: o, note: 'Every bid in the public history counts, the ones a team\'s max bid made for it too. Bids undone by the commissioner don\'t, nor do bids on players taken down or given back. Second place is the highest bid by another team.' };
    },
    home: function (F) {
      var L = F.sales.filter(function (r) { return r.htd; }).sort(function (a, b) { return (b.bid - b.pay) - (a.bid - a.pay) || a.i - b.i; }); if (!L.length) return null;
      var o = [{ kind: 'nums', list: [[L.length, 'Player' + (L.length === 1 ? '' : 's') + ' brought back at a discount'], [fm(sum(L, function (r) { return r.bid - r.pay; })), 'Saved in ' + F.set.firstSeason]] }];
      L.slice(0, 8).forEach(function (r) { o.push({ kind: 'item', t: r.t, top: tn(F, r.t), text: [who(r), ', ' + fm(r.pay)], sub: 'Won at ' + fm(r.bid) + ', ' + fm(r.bid - r.pay) + ' off a year for ' + yrs(r.term) }); });
      if (L.length > 8) o.push({ kind: 'text', flat: 1, muted: 1, text: 'And ' + (L.length - 8) + ' more.' });
      return { id: 'home', title: 'Hometown discounts', sub: sub(F), rows: o };
    },
    all: function (F) {
      var caps = A.capsOn(F.S), o = F.teams.slice().sort(function (a, b) { return b.pay - a.pay || b.won.length - a.won.length || (a.name < b.name ? -1 : 1); }).map(function (x) {
        return { kind: 'item', t: x.t, top: x.name, text: x.won.length ? plural(x.won.length, 'player') + ' for ' + fm(x.pay) + ', ' + plural(x.years, 'contract year') : 'No players' + (F.S.status === 'done' ? '' : ' yet'), sub: left(F, x, caps) };
      });
      return { id: 'all', title: 'Team by team', sub: sub(F), rows: o, note: (caps ? 'Money left is ' + F.set.firstSeason + ' cap space.' : 'Money left is what remains of each budget.') + (F.up.length ? ' It counts the players each team leads right now.' : '') };
    }
  };
  function lastly(L) { return L.secs === 10 ? 'under ten seconds' : 'under ten minutes'; }
  function median(L) { L = L.slice().sort(function (a, b) { return a - b; }); var m = L.length >> 1; return L.length % 2 ? L[m] : Math.round((L[m - 1] + L[m]) / 2); }
  function list(L) { var o = []; L.slice(0, 3).forEach(function (r, i, x) { if (i) o.push(i === x.length - 1 && L.length <= 3 ? ' and ' : ', '); o.push(who(r)); }); if (L.length > 3) o.push(' and ' + (L.length - 3) + ' more'); return o; }
  function left(F, x) { return mon(x.money) + ' and ' + plural(x.spots, 'open spot') + ' left'; }
  // one team: who it got, for how much and how long, and what it has left in this and the seasons after
  function team(F, t) {
    var x = F.teams.filter(function (y) { return y.t === t; })[0], S = F.S, o = [], later = [], k, r, V = compares(F) ? x.won.filter(function (y) { return y.v; }) : [];
    o.push({ kind: 'nums', list: [[x.won.length, x.won.length === 1 ? 'Player won' : 'Players won'], [fm(x.pay), 'In salary, for ' + plural(x.years, 'contract year')], [mon(x.money), (A.capsOn(S) ? F.set.firstSeason + ' cap space left' : 'Money left')], [x.spots, x.spots === 1 ? 'Open spot left' : 'Open spots left']] });
    x.won.slice().sort(function (a, b) { return b.pay - a.pay || a.i - b.i; }).forEach(function (y) {
      o.push({ kind: 'item', top: meta(y) || 'Won', text: [who(y), ', ' + fm(y.pay)], sub: (y.term > 1 ? yrs(y.term) + ', through ' + y.last : 'One year') + (y.htd ? '. Won at ' + fm(y.bid) + ', hometown discount' : '') + (y.now !== y.t ? '. Then traded to ' + tn(F, y.now) : '') + (y.v && V.length ? '. HQ\'s estimate: ' + fm(y.v) : '') });
    });
    if (!x.won.length) o.push({ kind: 'text', flat: 1, text: S.status === 'done' ? 'No players won. The money is still there.' : 'No players won yet.' });
    for (k = 1; k < Math.min(4, (S.settings.caps || []).length); k++) { r = A.seasonRoom(S, t, k); if (r != null) later.push(A.season(S, k) + ': ' + mon(r)); }
    if (later.length) o.push({ kind: 'item', top: 'Cap room in the seasons after', text: later.join(' · '), sub: 'With the contracts signed so far, and the default for contract calls still to come' });
    if (x.kept.length && S.status !== 'setup') o.push({ kind: 'item', top: 'Kept before it opened', text: plural(x.kept.length, 'player') + ' for ' + fm(sum(x.kept, function (c) { return c.a; })), sub: x.kept.slice().sort(function (a, b) { return b.a - a.a; }).map(function (c) { return c.n; }).join(', ') });
    if (x.bids) o.push({ kind: 'item', top: 'At the table', text: plural(x.bids, 'bid') + ' on ' + plural(x.on.length, 'player'), sub: (x.second.length ? 'Second on ' + x.second.length : '') + (V.length > 1 ? (x.second.length ? '. ' : '') + 'The players won: ' + fm(sum(V, function (y) { return y.bid; })) + ' in bids, ' + fm(sum(V, function (y) { return y.v; })) + ' in HQ\'s estimates' : '') });
    return { id: 'team', t: t, title: x.name, sub: sub(F), accent: x.x.color, rows: o };
  }
  // the evening in a few lines, for a chat that doesn't want seven pictures
  function brief(F) {
    var R = F.sales, f = CARD.fight(F), e = CARD.est(F), o = [sub(F), plural(R.length, 'player') + ' sold for ' + fm(sum(R, function (r) { return r.pay; })) + ', ' + plural(F.bids.length, 'bid')];
    o.push('Highest bids: ' + A.highest(R));
    if (f) o.push('Biggest fight: ' + plain(f.rows[0].text) + ', ' + plain(f.rows[0].sub).replace(/\.$/, ''));
    ['Slipped through', 'Wanted more than HQ thought'].forEach(function (w) { var i = e ? e.rows.map(function (r) { return r.text; }).indexOf(w) : -1, r = i >= 0 && e.rows[i + 1]; if (r) o.push(w + ': ' + plain(r.text) + ' to ' + plain(r.sub) + ' HQ\'s estimate'); });
    var hm = R.filter(function (r) { return r.htd; }); if (hm.length) o.push('Hometown discounts: ' + hm.length + ', ' + fm(sum(hm, function (r) { return r.bid - r.pay; })) + ' off');
    return o.concat('', DP.chat.link(here(F))).join('\n');
  }

  // ------------------------------------------------------------------ on the page
  function rows(F, L, me) {
    var o = '', ul = false, LI = { item: 1, team: 1 }, bdg = function (t, cls) { var x = A.team(F.S, t); return U.roomBadge(x, cls) || (x ? '<span class="tbadge ' + cls + '" style="--tc:' + esc(x.color) + '" aria-hidden="true">' + esc(x.abbr) + '</span>' : ''); };
    L.forEach(function (r) {
      var mine = me && r.t === me ? ' class="mine-li"' : '';
      if (!LI[r.kind] && ul) { o += '</ul>'; ul = false; } else if (LI[r.kind] && !ul) { o += '<ul class="list-plain yr-list">'; ul = true; }
      if (r.kind === 'lead') o += '<div class="yr-lead">' + bdg(r.t, 'lg') + '<div><div class="lab">' + esc(r.top) + '</div><div class="yr-big">' + linked(r.text) + '</div><p>' + linked(r.sub) + '</p></div></div>';
      else if (r.kind === 'nums') o += '<div class="stats">' + r.list.map(function (x) { return DP.statTile(x[1], esc(typeof x[0] === 'number' ? U.fmt(x[0]) : x[0])); }).join('') + '</div>';
      else if (r.kind === 'head') o += '<h3>' + esc(r.text) + '</h3>';
      else if (r.kind === 'text') o += '<p' + (r.muted ? ' class="small muted"' : '') + '>' + linked(r.text) + '</p>';
      else if (r.kind === 'item') o += '<li' + mine + '>' + (r.t ? bdg(r.t, '') : '') + '<div><div class="lab">' + esc(r.top) + '</div><b>' + linked(r.text) + '</b><div class="small muted">' + linked(r.sub) + '</div></div></li>';
      else if (r.kind === 'team') o += '<li' + mine + '>' + bdg(r.t, 'sm') + '<span>' + linked(r.text) + '</span><b class="u-right num">' + esc(r.right) + '</b></li>';
    });
    return o + (ul ? '</ul>' : '');
  }
  function cardHtml(F, c, me, pick) {
    return '<section class="card yr-card" id="arc-' + c.id + '"><h2>' + esc(pick ? 'One team\'s auction' : c.title) + '<button type="button" class="btn sm u-right aur-noprint" data-arc="' + c.id + '" aria-label="Share as a picture: ' + esc(c.title) + '">' + ui.icon('image') + 'Share</button></h2>' + (pick || '<p class="small muted yr-sub">' + esc(c.sub) + '</p>') +
      rows(F, c.rows, me) + (c.lot && !F.ex ? '<p class="u-mts aur-noprint"><button type="button" class="btn sm ghost" data-arch="' + esc(c.lot) + '">' + ui.icon('history') + ' ' + esc(c.more) + '</button></p>' : '') +
      (c.note ? '<details class="fine"><summary>How it is counted</summary><p>' + esc(c.note) + '</p></details>' : '') + '</section>';
  }
  function here(F, t) { var q = [F.year ? 'year=' + F.year : '', t ? 'team=' + encodeURIComponent(t) : ''].filter(Boolean).join('&'); return '#/auction-recap' + (q ? '?' + q : ''); }
  function picture(F, c) {
    return { title: c.title, sub: c.sub, accent: c.accent, link: here(F, c.t), rows: c.rows.map(function (r) { var x = Object.assign({}, r); ['text', 'sub'].forEach(function (k) { if (r[k] !== undefined) x[k] = plain(r[k]); }); return x; }) };
  }
  function fileName(F, c) { return [F.set.name, F.set.firstSeason, c.t ? tn(F, c.t) : c.id].join('-').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() + '.png'; }

  // ------------------------------------------------------------------ an example, before there is an auction to look back on
  // HQ's own auction (the pool, cap space and estimates the setup page would use), bid on by the computer's teams with a
  // made-up clock. In slices, so a phone stays usable; nothing is saved and nothing is sent. done(S)
  function example(alive, done) {
    var set = AU.hqSetup(), t0 = AU.now(), now, S, T, mem = {}, n = 0;
    now = t0 += (1200 - A.localMin(t0, set.settings.sleep.tz)) * 6e4;   // 8 PM league time
    Object.assign(set.settings, { name: 'Example auction', openSecs: 120, extSecs: 30, nomPerTeam: 2 }); set.settings.sleep = Object.assign({}, set.settings.sleep, { on: false }); set.id = 'example';
    S = A.create(set, t0); T = S.teams.map(function (x) { return x.t; });
    var cm = function (a) { return A.apply(S, { at: now, by: { t: null, c: 1 }, a: a }); }, calls = A.callsOpen(S).map(function (c) { return { pid: c.id, y: c.proj }; });
    if (calls.length) cm({ type: 'cm.calls', picks: calls });
    cm({ type: 'cm.start', force: 1 });
    (function slice() {
      if (!alive()) return;
      var w = Date.now();
      while (Date.now() - w < 24) {
        now += 1500; n++;
        A.tick(S, now);
        if (S.done.length < 60) A.botStep(S, now, T, mem, function (t, a) { return A.apply(S, { at: now, by: { t: t }, a: a }).ok; });
        else if (n % 2 === 0 && S.lots.length) A.botStep(S, now, T, mem, function (t, a) { return a.type === 'max' && A.apply(S, { at: now, by: { t: t }, a: a }).ok; });
        if ((S.done.length >= 60 && !S.lots.length) || n > 9000) { S.lots.slice().forEach(function (l) { cm({ type: 'cm.void', lot: l.id }); }); cm({ type: 'cm.end' }); done(S); return; }
      }
      setTimeout(slice, 0);
    })();
  }

  // ------------------------------------------------------------------ auctions the site keeps
  // Each finished auction's record (A.record, downloaded on Results) sits in raw/auctions/; the build writes it to
  // data/auctions/<year>.js and lists it in DP.league.auctions: [{ y, name, n, a }]. #/auction-recap?year=2027 reads it, with
  // no server. The commissioner can look at a downloaded file here before it goes on the site: nothing is sent
  var REC = {}, FILE = null;
  function kept() { return (DP.league && DP.league.auctions) || []; }
  function loadRec(y, done) {
    if (REC[y] !== undefined) return done(REC[y]);
    if (!kept().some(function (k) { return String(k.y) === y; })) return done(null);
    var s = document.createElement('script'); s.src = 'data/auctions/' + encodeURIComponent(y) + '.js?v=' + encodeURIComponent((DP.meta && DP.meta.built) || '');
    s.onload = function () { var raw = DP.auctionRec && DP.auctionRec[y]; done(REC[y] = raw ? A.fromRecord(JSON.stringify(raw)) : null); };
    s.onerror = function () { s.remove(); done(null); }; document.head.appendChild(s);
  }
  function yearsHtml(on) {
    var L = kept(); if (!L.length) return '';
    return '<div class="controls aur-noprint"><label>Auction <select id="arc-y"><option value="">The one in the room now</option>' + L.map(function (k) { return '<option value="' + esc(k.y) + '"' + (String(k.y) === on ? ' selected' : '') + '>' + esc(k.y) + '</option>'; }).join('') + '</select></label></div>';
  }

  var EX = null;   // kept for this visit, so the way back from a player's page still finds it
  DP.pages['auction-recap'] = {
    title: 'How the auction went',
    render: function (el, hsh) {
      var t = hsh.q.team || '', C = {}, F = null, busyEx = false, ex = hsh.q.example === '1', year = hsh.q.year || '', K = null;   // K: a kept auction
      if (!year) h.ensureStarted();
      // no auction on this device: the latest one the site keeps, not a door to sign in at ("The one in the room now" in the list opens that)
      if (!year && !ex && !AU.conn && !hsh.q.now) year = kept().map(function (k) { return String(k.y); }).sort().pop() || '';
      el.innerHTML = h.pageHead(DP.pageHead('auction-recap') + (year && year !== 'file' ? ': the ' + esc(year.replace(/\D/g, '')) + ' auction' : ''), (year ? 'An auction that is over, from the record the site keeps.' : 'The auction so far, or the whole of it once it\'s over.') + ' Any card can go to the group chat as a picture or as text.') + '<div id="arc-yrs">' + yearsHtml(year) + '</div><div id="arc"></div><div id="arc-ex" class="aur-noprint"></div>';
      var box = U.qs('#arc', el), alive = function () { return document.body.contains(el); };
      function exCard(big) {
        return '<div class="callout">' + (big ? '' : '<b>What will this page look like?</b> ') + 'The computer\'s teams can play a whole auction against each other right here, with the players and cap space as they stand today. ' + (busyEx ? '<b role="status">Bidding…</b>' : '<button type="button" class="btn sm" data-arx="go">' + ui.icon('gavel') + ' Show me an example</button>') + '</div>';
      }
      function draw() {
        if (!alive()) return;
        var bar = U.qs('#aur-bar', el), S, log, me;
        if (ex && EX) {
          h.paint(bar, '<div class="callout warn arc-exn"><b>An example, not a forecast.</b> The computer\'s teams bid against each other just now; it says nothing about what will happen. Nothing is saved or sent. <button type="button" class="btn sm" data-arx="go">Another one</button> <button type="button" class="btn sm ghost" data-arx="stop">Close the example</button></div>');
          S = EX; log = EX.log; me = AU.me().t || DP.state.team;
        } else if (year) {
          if (!K) return;
          h.paint(bar, year === 'file' ? '<div class="callout info"><b>From the file you opened.</b> Nobody else sees it. <a class="btn sm" href="#/auction-recap">Close it</a></div>' : ''); S = K.S; log = K.log; me = DP.state.team;
        } else { h.paint(bar, h.barHtml()); S = AU.state(); log = AU.log; me = AU.me().t; }
        var ready = DP.E && DP.E.auction && DP.E.byId, wait = !year && AU.conn && AU.conn.mode === 'server' && AU.conn.token && !AU.v && AU.live !== 'down';
        if (!S || !ready) { F = null; h.paint(box, ''); h.paint(U.qs('#arc-ex', el), ready && !wait && !AU.v ? exCard() : ''); return; }
        F = facts(S, log); F.ex = S === EX; F.year = K && year !== 'file' ? year : '';
        if (!F.sales.length) {
          h.paint(box, '<div class="callout">' + (S.status === 'setup' ? 'Nothing to look back on yet: the auction hasn\'t opened.' : S.status === 'done' ? 'The auction ended without a sale.' : 'Nobody has been sold yet.') + ' The cards appear as players are sold.</div>');
          h.paint(U.qs('#arc-ex', el), exCard()); return;
        }
        h.paint(U.qs('#arc-ex', el), '');
        if (!A.team(S, t)) t = A.team(S, me) ? me : F.teams.slice().sort(function (a, b) { return b.pay - a.pay; })[0].t;
        C = {}; var o = '<p class="controls aur-noprint"><button type="button" class="btn sm" data-arx="brief">' + ui.icon('copy') + ' Copy the short version</button><button type="button" class="btn sm ghost" data-arx="print">' + ui.icon('print') + ' Print</button>' + (year ? '<button type="button" class="btn sm ghost" data-arx="csv">' + ui.icon('download') + ' Every sale (CSV)</button>' : '') + '</p><div class="yr arc">';
        ['sum', 'fight', 'est', 'pos', 'bid', 'home'].forEach(function (k) { C[k] = CARD[k](F); if (C[k]) o += cardHtml(F, C[k], me); });
        C.team = team(F, t); C.all = CARD.all(F);
        o += cardHtml(F, C.team, null, '<div class="controls"><label>Team <select id="arc-t">' + S.teams.map(function (x) { return '<option value="' + esc(x.t) + '"' + (x.t === t ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></label></div>') + cardHtml(F, C.all, me);
        h.paint(box, o + '</div><p class="small muted">From the auction\'s own bid history and sales. Undone bids and corrected sales are counted as they stand now' + (S.status === 'done' ? '.' : ', and the page keeps up while the auction runs.') + '</p>');
      }
      if (year) {
        h.paint(box, '<p class="muted" role="status">Loading…</p>');
        var got = function (rec) { if (!alive()) return; K = rec; if (rec) draw(); else h.paint(box, '<div class="callout warn">' + (year === 'file' ? 'The file isn\'t open any more.' : 'The site has no auction kept for ' + esc(year) + '.') + ' <a href="#/auction-recap">How it went</a></div>'); };
        if (year === 'file') got(FILE); else if (DP.E && DP.E.byId) loadRec(year, got);
      } else { draw(); h.live(el, draw); }
      el.addEventListener('change', function (e) { if (e.target.id === 'arc-y') DP.go('auction-recap', null, e.target.value ? { year: e.target.value } : { now: 1 }); if (e.target.id === 'arc-t') { t = e.target.value; U.setQuery({ team: t, example: ex ? '1' : '' }); draw(); } });
      el.addEventListener('click', function (e) {
        var b = e.target.closest('button'), k = b && b.dataset.arx; if (!b) return;
        if (b.dataset.arc && F && C[b.dataset.arc]) DP.shareCard(picture(F, C[b.dataset.arc]), fileName(F, C[b.dataset.arc]));
        else if (b.dataset.arch) h.lotHistory(b.dataset.arch, K);
        else if (k === 'csv' && F) U.download('auction-' + (F.year || K.year) + '-results.csv', A.resultsCsv(F.S), 'text/csv');
        else if (k === 'brief' && F) DP.chat.copy(brief(F));
        else if (k === 'print') DP.printPage();
        else if (k === 'stop') { ex = false; EX = null; U.setQuery({ example: '', team: '' }); draw(); }
        else if (k === 'go' && !busyEx) {
          busyEx = true; if (!ex) draw(); else { b.disabled = true; b.textContent = 'Bidding…'; }
          // (the address says so once no player's card is open: a card has a place of its own in the browser's history, and closing it took an address
          // written there away again, the example with it)
          var addr = function () { if (!alive()) return; if ((U.entry() || {}).dpModal) setTimeout(addr, 300); else U.setQuery({ example: '1', team: t }); };
          setTimeout(function () { example(alive, function (S) { busyEx = false; EX = S; ex = true; addr(); draw(); }); }, 30);
        }
      });
      if (ex && !EX) { busyEx = true; draw(); setTimeout(function () { example(alive, function (S) { busyEx = false; EX = S; draw(); }); }, 60); }
    }
  };
  AU.recap = { facts: facts, card: CARD, team: team, picture: picture, plain: plain, brief: brief };   // for tools/test/auction_recap_check.js

  // ================================================================== next season's contract sheet
  // The whole new sheet, as the site's build reads it: the players won, the contracts kept in a contract call, everybody
  // else whose deal runs on, prospects at $0 in the minors, and the deals of dropped players their old team still pays for.
  // The first two come from the auction. The rest comes from HQ: who is on which roster now (Fantrax), and each deal's years
  // (last season's sheet). Deals that ended, and players let go and not won back, aren't on it.
  function deal(x) { return typeof x === 'number'; }
  function nk(n) { return String(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim(); }
  // {stop: why it can't be made} or {season, head, rows, calls: rows of the second tab, notes: [[level, text]], teams}
  // level: 'warn' (look at this first) or 'ok'
  AU.nextSheet = function (S) {
    var E = DP.E, y0 = parseInt(S.settings.firstSeason, 10), sy = function (k) { return A.thru(S, k + 1); }, N = [], out = { season: S.settings.firstSeason };
    if (!E || !E.byId || !E.P || !E.P.length) return { stop: 'HQ\'s own data isn\'t loaded. Reload the page.' };
    if (S.status === 'setup') return { stop: 'The auction hasn\'t opened yet.' };
    if (E.Y0 !== y0 - 1) return { stop: E.Y0 >= y0 ? 'HQ has moved on to ' + DP.sy(0) + ' already, so it no longer has the season this sheet is made from. The file has to be made before that step.' : 'HQ is on ' + DP.sy(0) + ', and this auction is for ' + out.season + ': it\'s too early to make its sheet.' };
    if (!E.P.some(function (p) { return p.gm; })) return { stop: 'HQ has no rosters to read right now.' };
    var after = h.sheetOpts(S).after, warn = function (t) { N.push(['warn', t]); }, note = function (t) { N.push(['ok', t]); }, rows = [], done = {}, T = {};
    S.teams.forEach(function (x) { T[x.t] = 1; });
    // a player added to the pool by hand has an id of his own: he is looked for by name
    var names = {}; E.P.forEach(function (p) { var k = nk(p.n) + A.sheetPos(p.pos); (names[k] = names[k] || []).push(p); });
    var hq = function (pid, n, pos) { var p = E.byId[pid], L; if (p) return p; L = names[nk(n) + A.sheetPos(pos)] || []; return L.length === 1 ? L[0] : null; };
    var age = function (p, a) {   // on September 16, as the sheet has it
      if (p && p.dob) { var d = p.dob.split('-').map(Number); return y0 - d[0] - (d[1] > 9 || (d[1] === 9 && d[2] > 16) ? 1 : 0); }
      return p && p.age ? Math.floor(p.age) + 1 : a != null ? a : '';
    };
    // yrs: 8 seasons from the one that just ended. x marks an RFA decision due next summer
    var put = function (kind, p, n, pos, t, sal, ct, signed, term, yrs) {
      rows.push({ kind: kind, p: p, t: t, c: [p ? p.n : n, p ? p.nt || p.t || '' : '', A.sheetPos(p ? p.pos : pos), t, age(p), Math.round(sal * 1e6), ct, signed || '', term || '', yrs[2] === 'RFA' && deal(yrs[1]) && kind !== 'dead' ? 'x' : ''].concat(yrs) });
      if (p && kind !== 'dead') done[p.id] = kind;
    };
    var span = function (last, sal, term, end) { var o = [deal(last) ? last : ''], k; for (k = 0; k < 7; k++) o.push(k < term ? sal : k === term ? end || '' : ''); return o; };
    var lost = [], byName = [], moved = [];
    // traded in the room: the team that has him now, unless Fantrax already shows him with one the room doesn't know of
    var trd = A.tradedTo(S), gmOf = function (p, t) { var x = trd[p.id]; return x && (!p.gm || x.was[p.gm]) ? x.t : p.gm || t; }, onTo = function (id, t) { return trd[id] && T[trd[id].t] ? trd[id].t : t; };
    A.results(S).forEach(function (r) {
      var p = hq(r.pid, r.n, r.pos); if (!p) lost.push(r.n + ' (' + A.name(S, r.now) + ')'); else if (p.id !== r.pid) byName.push(r.n);
      put('won', p, r.n, r.pos, r.now, r.pay / 100, 'BID', y0, r.term, span(p && p.c && p.c.y[0], r.pay / 100, r.term, after(r)));
      if (!p) { var c = rows[rows.length - 1].c; c[1] = r.nhl; c[4] = r.age != null ? r.age : ''; }
    });
    (S.calls || []).forEach(function (c) {
      var p = E.byId[c.id];
      if (c.pick > 0) {
        var ct = A.callCt(c);
        put('kept', p, c.n, c.pos, onTo(c.id, c.t), c.a / 100, ct, y0, c.pick, span(c.sal / 100, c.a / 100, c.pick, after({ pid: c.id, term: c.pick, kind: c.kind, ct: ct })));
        if (p && p.gm && gmOf(p) !== onTo(c.id, c.t)) moved.push(c.n + ' (kept by ' + A.name(S, c.t) + ', now with ' + U.teamName(p.gm) + ')');
      } else if (c.pick < 0 && p && !done[p.id]) put('minors', p, c.n, c.pos, gmOf(p, c.t), 0, 'MNR', '', 1, [0, 0, '', '', '', '', '', '']);
      else if (!c.pick && !done[c.id]) done[c.id] = 'gone';   // let go, or nobody has decided yet
      if (!p && c.pick) lost.push(c.n + ' (' + A.name(S, c.t) + ')');
    });
    // everybody else on a roster
    var guess = [], pooled = [], odd = [];
    E.P.forEach(function (p) {
      if (!p.gm || !T[p.gm] || done[p.id] || !p.c) return;
      var y = p.c.y;
      if (p.ct !== 'MNR' && !p.sal && p.c.sct === 'MNR') odd.push(p.n + ' (' + p.ct + ' at $0 on Fantrax)');
      if (p.ct === 'MNR' || (!p.sal && p.c.sct === 'MNR')) { put('minors', p, p.n, p.pos, gmOf(p), 0, 'MNR', '', 1, [0, 0, '', '', '', '', '', '']); return; }
      if (!deal(y[1]) || !(y[1] > 0)) return;   // his deal ended
      put('runs', p, p.n, p.pos, gmOf(p), y[1], p.ct, p.c.signed, p.c.term, y.map(function (v) { return v == null ? '' : v; }).concat(''));
      if (p.c.src === 'fantrax') guess.push(p.n);
      if (S.pool[p.id] && !S.pool[p.id].out) pooled.push(p.n);
    });
    // dropped with years left: the old row stays under the old team, and the build works the dead cap out from it
    var pct = E.RULES.deadCapPct || 0.5, dead = [];
    ((DP.league && DP.league.penalties) || []).forEach(function (d) {
      if (!(d.amt[1] > 0) || !T[d.gm]) return;
      var yrs = d.amt.map(function (a) { return a > 0 ? Math.round(a / pct * 1000) / 1000 : ''; }), last = 0; while (last < 6 && yrs[last + 1] !== '') last++;
      var L = E.P.filter(function (p) { return nk(p.n) === nk(d.n); }), was = function (p) { return p.c && p.c.y[1] === yrs[1]; }, p = L.filter(was)[0] || L.sort(function (a, b) { return (b.cgp || 0) - (a.cgp || 0); })[0], ct = (/^(BID|RFA1|ELC1)\b/.exec(d.note || '') || [0, 'BID'])[1];
      put('dead', p, d.n, '', d.gm, yrs[1], ct, p && was(p) ? p.c.signed : '', p && was(p) ? p.c.term : last + 1, yrs.concat(''));
      dead.push(d.n + ' (' + A.name(S, d.gm) + ', through ' + DP.sy(last) + ')');
    });
    // the teams, against the room: what each has under its cap and how many spots, from the rows above
    var capsOn = A.capsOn(S), max = E.rosterLimit(), who1 = function (L) { return L.map(function (x) { return x.n + (x.c ? ' ' + fm(x.c) : ''); }).join(', '); };
    // cap space traded in the room, by season: Fantrax's caps, which HQ reads, may not have it yet
    var net = {}; A.tradesOn(S).forEach(function (x) { x.cap.forEach(function (L, i) { L.forEach(function (v, k) { [[x.t[i], -v], [x.t[1 - i], v]].forEach(function (y) { var a = net[y[0]] = net[y[0]] || [0, 0, 0, 0, 0, 0, 0, 0]; a[k] += y[1]; }); }); }); });
    out.teams = S.teams.map(function (x) {
      var mine = rows.filter(function (r) { return r.t === x.t; }), rm = A.room(S, x.t), o = { t: x.t, name: x.name, room: rm.money + rm.lead, roomSpots: rm.spotsLeft + rm.leads, over: [] }, k, c;
      for (k = 0; k < 7; k++) {
        c = sum(mine, function (r) { var v = r.c[11 + k]; return deal(v) ? Math.round(v * (r.kind === 'dead' ? pct : 1) * 100) : 0; });
        var left = Math.round(E.capOf(x.t, Math.min(6, 1 + k)) * 100) - c;
        if (net[x.t] && (k || left + net[x.t][0] === o.room)) { left += net[x.t][k]; if (!k) o.net = net[x.t][0]; }   // (later seasons: Fantrax keeps no caps for them)
        if (!k) o.sheet = left; if (left < 0 && k < 6) o.over.push(sy(k) + ' by ' + fm(-left));
      }
      o.spots = max - mine.filter(function (r) { return r.kind !== 'dead' && r.kind !== 'minors'; }).length;
      // where they differ: contracts one has and the other hasn't
      var there = {}, here = {}; ((x.cap || {}).sheet || []).forEach(function (r) { if (r.c[0] > 0 && !A.call(S, r.id)) there[r.id] = { n: r.n, c: r.c[0] }; });
      mine.forEach(function (r) { if (r.kind === 'runs') here[r.p.id] = { n: r.p.n, c: Math.round(r.c[11] * 100) }; });
      o.extra = Object.keys(here).filter(function (i) { return !there[i] || there[i].c !== here[i].c; }).map(function (i) { return here[i]; }); o.gone = Object.keys(there).filter(function (i) { return !here[i] || there[i].c !== here[i].c; }).map(function (i) { return there[i]; });
      return o;
    });
    if (S.status !== 'done') warn('The auction is still open' + (S.lots.length ? ', with ' + plural(S.lots.length, 'player') + ' up for bids' : '') + ': make the file again once it\'s over.');
    var open = A.callsOpen(S); if (open.length) warn(plural(open.length, 'contract call') + ' still open, so not on the sheet: ' + open.map(function (c) { return c.n; }).join(', ') + '.');
    var dflt = (S.calls || []).filter(function (c) { return c.by === 'd'; }); if (dflt.length) note(plural(dflt.length, 'contract call') + ' nobody made went ' + (S.settings.callsDef === 'pool' ? 'to the pool' : 'by the default') + '. The sheet has what the auction ran on.');
    if (lost.length) warn('HQ can\'t find ' + lost.join(', ') + '. The row is on the sheet with the name typed in the auction room: check it\'s spelled as Fantrax has it, or HQ won\'t know the contract.');
    if (byName.length) warn('Found by name, not by id: ' + byName.join(', ') + '. Check it\'s the right player.');
    out.teams.forEach(function (o) {
      if (capsOn && o.over.length) warn(o.name + ' is over the cap: ' + o.over.join(', ') + '.');
      if (o.spots < 0) warn(o.name + ' has ' + plural(-o.spots, 'player') + ' too many.');
    });
    if (capsOn) {
      var df = out.teams.filter(function (o) { return o.sheet !== o.room || o.spots !== o.roomSpots; });
      df.forEach(function (o) {
        warn(o.name + ': the sheet leaves ' + mon(o.sheet) + ' and ' + plural(o.spots, 'spot') + ', the auction room ' + mon(o.room) + ' and ' + o.roomSpots + '.' + (o.extra.length ? ' On the roster HQ read, not on the room\'s cap sheet: ' + who1(o.extra) + '.' : '') + (o.gone.length ? ' The other way round: ' + who1(o.gone) + '.' : '') + (o.extra.length || o.gone.length ? '' : ' The commissioner changed this team\'s cap or spots in the room, or cap space was traded since.'));
      });
      if (!df.length) note('Every team\'s ' + out.season + ' cap space and open spots come out as the auction left them.');
    }
    var nt = out.teams.filter(function (o) { return o.net; }); if (nt.length) warn('Cap space traded during the auction isn\'t in the ' + out.season + ' caps HQ read from Fantrax: ' + nt.map(function (o) { return o.name + ' ' + (o.net > 0 ? '+' : '-') + fm(Math.abs(o.net)); }).join(', ') + '. Enter the trade on Fantrax too.');
    if (moved.length) warn('Traded since the calls were made: ' + moved.join(', ') + '. The sheet has the team that kept each one: change the GM column.');
    if (pooled.length) warn('In the auction\'s pool, but still on a roster with years left: ' + pooled.join(', ') + '. Each one is on the sheet with the old deal.');
    if (odd.length) warn('In the minors on last season\'s sheet, something else on Fantrax: ' + odd.join(', ') + '. On the new sheet still in the minors, at $0.');
    if (guess.length) warn('Years worked out from the price, since last season\'s sheet doesn\'t have the deal: ' + guess.join(', ') + '.');
    var twin = {}, same = []; rows.forEach(function (r) { if (r.kind === 'dead') return; var k = nk(r.c[0]) + r.c[2]; if (twin[k]) same.push(r.c[0]); twin[k] = 1; });
    if (same.length) warn('Two players with the same name and position: ' + same.join(', ') + '. HQ tells them apart by salary and contract, so check both after the update.');
    if (dead.length) note('Dropped with years left, so the old team still pays ' + Math.round(pct * 100) + '%: ' + dead.join(', ') + '.');
    note('Rosters: Fantrax' + (U.fxDate() ? ', ' + U.fxText() : '') + '. Trades and drops since then aren\'t on the sheet.');
    var ORD = { won: 0, kept: 0, runs: 0, minors: 1, dead: 2 };
    rows.sort(function (a, b) { return ORD[a.kind] - ORD[b.kind] || b.c[5] - a.c[5] || (a.c[0] < b.c[0] ? -1 : 1); });
    out.count = {}; rows.forEach(function (r) { out.count[r.kind] = (out.count[r.kind] || 0) + 1; });
    var act = (y0 + 1) % 100 + ' Offseason Action Required', ageH = 'Age (9/16/' + y0 % 100 + ')';
    out.head = ['Player', 'Team', 'Position', 'GM', ageH, 'Salary', 'Contract', 'Contract Signed', 'Term Length', act]; for (var k = -1; k < 7; k++) out.head.push(sy(k));
    out.rows = rows.map(function (r) { return r.c; }); out.kinds = rows.map(function (r) { return r.kind; });
    // this summer's calls, laid out like last summer's tab: what each player could be kept for, and what his team did
    out.calls = [['', '', '', '', '', '', '', '', '', '', '', 'Prices in $M'], ['Player', 'Team', 'Position', 'GM', ageH, 'Current Salary', 'Current Contract', 'Action Required', sy(-1), sy(0), 'Decision', '1-Yr Extension Cap', '2-Yr', '3-Yr', '4-Yr', '5-Yr', '6-Yr']].concat((S.calls || []).filter(function (c) { return c.pick != null; }).map(function (c) {
      var p = E.byId[c.id], g = c.kind === 'grad';
      return [c.n, c.nhl, A.sheetPos(c.pos), c.t, age(p, c.age), c.sal * 1e4, g ? 'MNR' : p && p.ct && p.ct !== 'MNR' ? p.ct : c.kind === 'elc' ? 'ELC1' : 'BID', 'x', c.sal / 100, g ? 'ELC1 | Drop' : c.kind === 'elc' ? 'RFA1 | ELC1' : 'RFA1', c.pick > 0 ? 'Resign' : c.pick ? 'Not graduated' : 'Drop'].concat([1, 2, 3, 4, 5, 6].map(function (y) { var a = c.pick === y ? c.a : A.callPrice(c, y); return a == null ? 'NA' : a / 100; }));
    }));
    out.notes = N.sort(function (a, b) { return (a[0] === 'ok') - (b[0] === 'ok'); });
    return out;
  };

  // a workbook, without a library: an .xlsx is a zip of a few small XML files (stored, not compressed). sheets: [{name,
  // rows, head: which row is the heading, widths}]; a cell is a number or text ('' = empty,
  // and so is a number that isn't one: Excel won't open a file with NaN in it)
  var CRC = null;
  function crc(b) {
    var i, k, c;
    if (!CRC) { CRC = []; for (i = 0; i < 256; i++) { c = i; for (k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[i] = c >>> 0; } }
    for (c = 0xffffffff, i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function zip(files, at) {
    var te = new TextEncoder(), parts = [], dir = [], pos = 0, n2 = function (v) { return [v & 255, v >>> 8 & 255]; }, n4 = function (v) { return n2(v & 65535).concat(n2(v >>> 16)); };
    var d = new Date(at), tm = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, dy = d.getFullYear() - 1980 << 9 | d.getMonth() + 1 << 5 | d.getDate();
    var add = function (x) { x = x instanceof Uint8Array ? x : new Uint8Array(x); parts.push(x); pos += x.length; };
    files.forEach(function (f) {
      var nm = te.encode(f[0]), b = te.encode(f[1]), c = crc(b), meta = [20, 0, 0, 8, 0, 0].concat(n2(tm), n2(dy), n4(c), n4(b.length), n4(b.length), n2(nm.length), [0, 0]);
      dir.push([80, 75, 1, 2, 20, 0].concat(meta, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], n4(pos), Array.from(nm)));
      add([80, 75, 3, 4].concat(meta)); add(nm); add(b);
    });
    var from = pos; dir.forEach(add);
    add([80, 75, 5, 6, 0, 0, 0, 0].concat(n2(files.length), n2(files.length), n4(pos - from), n4(from), [0, 0]));
    var o = new Uint8Array(pos), i = 0; parts.forEach(function (x) { o.set(x, i); i += x.length; });
    return o;
  }
  function xml(s) { return String(s).replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function col(i) { return i > 25 ? col(Math.floor(i / 26) - 1) + col(i % 26) : String.fromCharCode(65 + i); }
  AU.xlsx = function (sheets) {
    var X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/', M = 'xmlns="' + NS + 'spreadsheetml/2006/main"', RT = NS + 'officeDocument/2006/relationships';
    var ws = sheets.map(function (s) {
      return X + '<worksheet ' + M + '><sheetViews><sheetView workbookViewId="0"><pane xSplit="1" ySplit="' + (s.head + 1) + '" topLeftCell="B' + (s.head + 2) + '" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols>' +
        s.widths.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('') + '</cols><sheetData>' +
        s.rows.map(function (r, y) {
          return '<row r="' + (y + 1) + '">' + r.map(function (v, x) {
            var at = ' r="' + col(x) + (y + 1) + '"', st = y === s.head ? ' s="1"' : s.money && s.money[x] ? ' s="' + s.money[x] + '"' : '';
            return v === '' || v == null || v !== v || v === Infinity ? '' : typeof v === 'number' ? '<c' + at + st + '><v>' + v + '</v></c>' : '<c' + at + (y === s.head ? st : '') + ' t="inlineStr"><is><t xml:space="preserve">' + xml(v) + '</t></is></c>';
          }).join('') + '</row>';
        }).join('') + '</sheetData></worksheet>';
    });
    return zip([
      ['[Content_Types].xml', X + '<Types xmlns="' + NS + 'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        ws.map(function (_, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>'],
      ['_rels/.rels', X + '<Relationships xmlns="' + NS + 'package/2006/relationships"><Relationship Id="rId1" Type="' + RT + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', X + '<workbook ' + M + ' xmlns:r="' + RT + '"><sheets>' + sheets.map(function (s, i) { return '<sheet name="' + xml(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', X + '<Relationships xmlns="' + NS + 'package/2006/relationships">' + ws.map(function (_, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="' + RT + '/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') + '<Relationship Id="rId' + (ws.length + 1) + '" Type="' + RT + '/styles" Target="styles.xml"/></Relationships>'],
      // cell looks: 1 the heading, 2 dollars, 3 $M with cents
      ['xl/styles.xml', X + '<styleSheet ' + M + '><numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0"/><numFmt numFmtId="165" formatCode="0.00"/></numFmts><fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8EAED"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>']
    ].concat(ws.map(function (w, i) { return ['xl/worksheets/sheet' + (i + 1) + '.xml', w]; })), AU.now());
  };
  AU.nextSheetFile = function (S, r) {
    var money = { 5: 2 }, k, m2 = { 5: 2, 8: 3, 11: 3, 12: 3, 13: 3, 14: 3, 15: 3, 16: 3 }; for (k = 10; k < 18; k++) money[k] = 3;
    var L = [{ name: 'Contract Sheet', head: 0, rows: [r.head].concat(r.rows), widths: [24, 7, 9, 12, 12, 13, 10, 15, 12, 27, 11, 11, 11, 11, 11, 11, 11, 11], money: money }];
    if (r.calls.length > 2) L.push({ name: parseInt(r.season, 10) + ' Offseason Action', head: 1, rows: r.calls, widths: [24, 7, 9, 12, 12, 14, 16, 15, 11, 14, 14, 18, 8, 8, 8, 8, 8], money: m2 });
    return AU.xlsx(L);
  };
  function pretend() { return AU.conn && AU.conn.mode === 'practice' ? 'practice' : AU.v && AU.v.settings.test ? 'test' : ''; }
  // the Results page's card (pages-auctionroom.js draws it): the commissioner's, once there is something to make a sheet of
  AU.nextSheetCard = function (v) {
    if (!AU.isCm() || v.status === 'setup') return '';
    var pr = pretend() === 'practice';
    return '<div class="card"><h2>' + esc(v.settings.firstSeason) + ' contract sheet' + (pr ? ' <span class="faint">(an example)</span>' : '') + '</h2><p class="small muted">The whole new sheet in one file' + (pr ? ', with these made-up sales in it' : ', for the site\'s move to ' + esc(v.settings.firstSeason)) + ': everybody won or kept here, every deal that runs on, prospects in the minors, and the dead cap of dropped players. You see a check first.</p>' +
      '<div class="controls"><button type="button" class="btn sm' + (v.status === 'done' && !pretend() ? ' primary' : '') + '" data-nsheet="check">' + ui.icon('download') + ' Make the ' + esc(v.settings.firstSeason) + ' sheet</button></div></div>';
  };
  // the record for the site (A.record), and a look at a downloaded one before it goes there
  AU.recordCard = function (v) {
    if (!AU.isCm() || v.status !== 'done' || pretend() === 'practice') return '';   // (a practice auction is nothing to keep)
    var y = A.year(v);
    return '<div class="card"><h2>Keep this auction</h2><p class="small muted">One file with every sale and every bid. In the site\'s <b>raw/auctions</b> folder it gives the ' + esc(y) + ' auction a page of its own that stays when this room is switched off. No chat and no max bids in it.</p>' +
      '<div class="controls"><button type="button" class="btn sm" data-arec="get">' + ui.icon('download') + ' Download the record</button><button type="button" class="btn sm ghost" data-arec="look">Look at a record</button><input type="file" id="arec-f" accept=".json,application/json" hidden></div></div>';
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-arec]'), v = AU.v, pre; if (!b) return;
    if (b.dataset.arec === 'look') { U.qs('#arec-f').click(); return; }
    if (!v) return; pre = pretend();
    if (AU.seq < v.seq) { U.toast('The bid history is still loading. Try again in a moment', 5000); return; }   // (the record would lack bids)
    U.download((pre ? pre + '-' : '') + 'auction-' + A.year(v) + '.json', JSON.stringify(A.record(v, AU.pool, AU.log)), 'application/json');
    U.toast(pre ? 'A ' + pre + ' auction: don\'t put this one on the site' : 'Saved. It goes in raw/auctions on GitHub', 6000);
  });
  document.addEventListener('change', function (e) {
    var f = e.target.id === 'arec-f' && e.target.files[0]; if (!f) return; e.target.value = '';
    f.text().then(function (raw) { FILE = A.fromRecord(raw); if (FILE) DP.go('auction-recap', null, { year: 'file' }); else U.toast('That isn\'t an auction record', 5000); });
  });
  var NS = null;
  function checkModal() {
    var S = AU.state(); if (!S) return;
    var r = NS = AU.nextSheet(S), pre = pretend();
    if (r.stop) { ui.modal('<h2>No sheet yet</h2><p>' + esc(r.stop) + '</p><div class="controls"><button type="button" class="btn" onclick="DP.ui.closeModal()">Close</button></div>'); return; }
    var bad = r.notes.filter(function (x) { return x[0] === 'warn'; }), c = r.count, li = function (x) { return '<li class="' + (x[0] === 'warn' ? 'warn' : '') + '">' + ui.icon(x[0] === 'warn' ? 'alert' : 'check') + '<span>' + esc(x[1]) + '</span></li>'; };
    ui.modal('<h2>' + esc(r.season) + ' contract sheet</h2>' + (pre === 'practice' ? '<p class="callout warn"><b>A practice auction: the sales in this file are made up.</b> Look at it if you like, and leave the league\'s contract sheet as it is.</p>' : pre ? '<p class="callout warn"><b>This is a test auction.</b> The file is made up: don\'t put it on the site.</p>' : '') +
      '<p>' + plural(r.rows.length, 'row') + ': ' + (c.won || 0) + ' won here, ' + (c.kept || 0) + ' kept in a contract call, ' + (c.runs || 0) + ' whose deals run on, ' + (c.minors || 0) + ' in the minors at $0' + (c.dead ? ', ' + c.dead + ' dropped with years left' : '') + '.</p>' +
      '<h3>' + (bad.length ? plural(bad.length, 'thing') + ' to look at first' : 'Nothing to fix') + '</h3><ul class="aur-nsl" id="aur-nsl">' + r.notes.map(li).join('') + '</ul>' +
      '<div class="controls"><button type="button" class="btn primary" data-nsheet="get">' + ui.icon('download') + (bad.length ? 'Download it anyway' : 'Download') + '</button><button type="button" class="btn ghost" onclick="DP.ui.closeModal()">Close</button></div>' +
      (pre === 'practice' ? '<p class="small muted">It opens in Google Sheets and Excel.</p>' : '<p class="small muted">It goes in the new season\'s folder as <b>' + esc('Contract Sheet ' + r.season + '.xlsx') + '</b> (the "New season checklist" in docs/COMMISSIONER.md). It opens in Google Sheets and Excel too, if something needs a change first.</p>'));
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-nsheet]'); if (!b) return;
    if (b.dataset.nsheet === 'check') { checkModal(); return; }
    var S = AU.state(), pre = pretend(); if (!S || !NS || NS.stop) return;
    // (a sale corrected or put back up since the window opened, on another device say: the file still had the old one, without a word)
    if (JSON.stringify(AU.nextSheet(S)) !== JSON.stringify(NS)) { checkModal(); U.toast('Something has changed since you opened this. Here is the check as it is now', 7000); return; }
    U.download('Contract Sheet ' + NS.season + (pre ? ' (' + pre + ')' : '') + '.xlsx', AU.nextSheetFile(S, NS), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  });
})();
