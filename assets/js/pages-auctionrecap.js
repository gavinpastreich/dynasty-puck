/* Dynasty Puck HQ (staging) - the auction room, looking back:
   1. "How it went" (#/auction-recap, a second tab under Results): the auction so far or finished, in cards. A card is one
      list of rows: rows() draws it on the page and DP.drawCard (share.js) draws the same list as the picture for the group
      chat, so the two can't say different things (as in pages-review.js).
      Everything comes from the auction's public record: the bid history (AU.log), the sales (A.results), each team's money
      and spots (A.room), and the price estimates that stood in the pool. Bids undone, sales given back and sales corrected
      by the commissioner count as they stand now. Max bids, plans, queues and "the most this team can bid" are never read
      here (tools/test/auction_recap_check.js looks for them).
      example(): an auction between the computer's teams, played through in a second or two, to see the page before there is one. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, A = window.DPA, AU = DP.AU;
  if (!A || !AU || !AU.h) return;
  var h = AU.h, fm = A.fmtM, POS = ['F', 'D', 'G'], PNAME = { F: 'Forwards', D: 'Defense', G: 'Goalies' };
  function plural(n, w) { return U.fmt(n) + ' ' + w + (n === 1 ? '' : 's'); }
  function sum(L, f) { return L.reduce(function (s, x) { return s + f(x); }, 0); }
  function most(L, f) { var b = null, v = -Infinity; L.forEach(function (x) { var y = f(x); if (y > v) { v = y; b = x; } }); return b; }
  function mon(a) { return (a < 0 ? '−' : '') + fm(Math.abs(a)); }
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
    F.lots.forEach(function (x) {   // who was in on him: bids and highest bid by team; second = the best of the others
      x.in = {}; x.b.forEach(function (e) { var o = x.in[e.t] = x.in[e.t] || { t: e.t, n: 0, top: 0 }; o.n++; o.top = Math.max(o.top, e.a); });
      x.second = F.up.indexOf(x) >= 0 ? null : most(Object.keys(x.in).filter(function (t) { return t !== x.t; }).map(function (t) { return x.in[t]; }), function (o) { return o.top; });
    });
    F.bids = [].concat.apply([], F.lots.map(function (x) { return x.b; })).sort(function (a, b) { return a.s - b.s; });
    F.teams = S.teams.map(function (x) {
      var w = F.sales.filter(function (r) { return r.t === x.t; }), on = F.lots.filter(function (l) { return l.in[x.t]; }), rm = A.room(S, x.t);
      return { t: x.t, name: x.name, x: x, won: w, pay: sum(w, function (r) { return r.pay; }), years: sum(w, function (r) { return r.term; }), bids: sum(on, function (l) { return l.in[x.t].n; }), on: on,
        second: F.sales.filter(function (r) { return r.second && r.second.t === x.t; }), nom: F.lots.filter(function (l) { return l.nom === x.t; }), money: rm.money, spots: rm.spotsLeft,
        kept: (S.calls || []).filter(function (c) { return c.t === x.t && c.pick > 0; }) };
    });
    F.kept = S.status === 'setup' ? [] : (S.calls || []).filter(function (c) { return c.pick > 0; });
    // bids in the last moments of a clock: ten seconds, or ten minutes when clocks run for hours
    var W = set.openSecs <= 3600 ? 10 : 600, C = F.sales.filter(function (r) { return r.clk; });
    C.forEach(function (r) { r.late = r.clk.filter(function (ms) { return ms <= W * 1000; }).length; });
    F.late = { secs: W, n: sum(C, function (r) { return r.late; }), lots: C.length, of: F.sales.filter(function (r) { return r.b.length; }).length, top: most(C, function (r) { return r.late; }) };
    F.busy = busy(F, ran);
    return F;
  }
  // the hour (or, in an auction of under three hours, the ten minutes) with the most bids, in the league's own time zone
  function busy(F, ran) {
    var B = F.bids; if (B.length < 10) return null;
    var tz = F.set.sleep && F.set.sleep.tz || 'America/New_York', span = ran(B[0].at, B[B.length - 1].at), step = span < 3 * 36e5 ? 10 : 60, bin = {};
    B.forEach(function (e) { var t = Math.floor(e.at / 6e4) * 6e4, k = t - A.localMin(t, tz) % step * 6e4; bin[k] = (bin[k] || 0) + 1; });
    var k = +most(Object.keys(bin), function (x) { return bin[x]; }), days = B[B.length - 1].at - B[0].at > 864e5;
    var f = function (t, o) { return new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: tz, hour: 'numeric', minute: '2-digit' }, o)).format(new Date(t)); };
    return { n: bin[k], at: k, step: step, text: f(k, days ? { weekday: 'short', month: 'short', day: 'numeric' } : {}) + ' to ' + f(k + step * 6e4, { timeZoneName: 'short' }) };
  }

  // ================================================================== the cards. A row's words are a string, or parts:
  // 'text', { p: player id, n: name } (a link on the page) and { b: 'text' } (bold on the page)
  function plain(x) { return typeof x === 'string' ? x : (x || []).map(function (y) { return typeof y === 'string' ? y : y.p ? y.n : y.b; }).join(''); }
  function linked(x) {
    return typeof x === 'string' ? esc(x) : (x || []).map(function (y) {
      return typeof y === 'string' ? esc(y) : y.p ? (DP.E.byId[y.p] ? ui.plink(DP.E.byId[y.p], y.n) : esc(y.n)) : '<b>' + esc(y.b) + '</b>';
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
  function state(F) { var S = F.S; return F.ex ? 'the computer\'s teams' : S.status === 'done' ? 'final' : S.paused ? 'so far, during the pause' : 'so far'; }
  function sub(F) { return F.set.name + ' · ' + state(F); }
  var CARD = {
    sum: function (F) {
      var R = F.sales, n = R.length, pay = sum(R, function (r) { return r.pay; }), big = most(R, function (r) { return r.bid; }), long = most(R.filter(function (r) { return r.up; }), function (r) { return r.up; }), L = F.late;
      var buy = F.teams.filter(function (x) { return x.won.length; }).length, o = [{ kind: 'nums', list: [[n, 'Players sold'], [fm(pay), 'In salary handed out'], [F.bids.length, F.up.length ? 'Bids, with ' + F.up.length + ' still up' : 'Bids'], [sum(R, function (r) { return r.term; }), 'Contract years'], [fm(Math.round(pay / n)), 'Average salary'], [buy + ' of ' + F.teams.length, 'Teams that bought somebody']] }];
      o.push({ kind: 'item', t: big.t, top: 'Highest bid', text: [who(big), ', ' + fm(big.bid)], sub: tn(F, big.t) + ', ' + yrs(big.term) + (big.pay !== big.bid ? '; pays ' + fm(big.pay) + ' with the hometown discount' : '') });
      if (long && R.length > 2 && long.up > F.set.openSecs * 1000 + 1500) o.push({ kind: 'item', t: long.t, top: 'Longest on the clock', text: [who(long), ', ' + dur(long.up)], sub: 'From nomination to sale' + (A.sleepAt(F.set, 0) ? ', nights and pauses left out' : ', pauses left out') + '. ' + tn(F, long.t) + ' waited it out for ' + fm(long.bid) });
      if (F.busy) o.push({ kind: 'item', top: F.busy.step === 60 ? 'Busiest hour' : 'Busiest ten minutes', text: F.busy.text, sub: F.busy.n === F.bids.length ? 'All ' + U.fmt(F.busy.n) + ' bids' : plural(F.busy.n, 'bid') + ' of the ' + U.fmt(F.bids.length) });
      if (L.n && L.lots >= L.of / 2) o.push({ kind: 'item', top: 'Down to the wire', text: L.n === 1 ? 'One bid came in with ' + lastly(L) + ' left' : 'Bids came in with ' + lastly(L) + ' left ' + U.fmt(L.n) + ' times', sub: L.n > 1 ? [String(L.top.late) + ' of them on ', who(L.top)].concat(L.lots < L.of ? ['. Counted for ' + L.lots + ' of ' + L.of + ' players; the other clocks were changed by hand'] : []) : [who(L.top)] });
      if (F.kept.length) o.push({ kind: 'item', top: 'Before it opened', text: plural(F.kept.length, 'player') + ' kept for ' + fm(sum(F.kept, function (c) { return c.a; })), sub: 'Entry-level and RFA deals, by the teams that had them' });
      return { id: 'sum', title: 'The auction in numbers', sub: sub(F), rows: o };
    },
    fight: function (F) {
      var L = F.sales.filter(function (r) { return r.b.length >= 4 && r.second; }).sort(function (a, b) { return b.b.length - a.b.length || b.bid - a.bid; }), x = L[0]; if (!x) return null;
      var ts = Object.keys(x.in).length, B = x.b, keep = 9, cut = B.length > keep + 2, o = [{ kind: 'lead', t: x.t, top: meta(x), text: [who(x)], sub: plural(B.length, 'bid') + ' from ' + ts + ' teams before ' + tn(F, x.t) + ' had the last word at ' + fm(x.fixed ? B[B.length - 1].a : x.bid) + ', for ' + yrs(x.term) + '.' }];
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
      var R = F.sales.filter(function (r) { return r.v && (r.b.length || !r.cm); }), d = function (r) { return r.bid - r.v; }; if (R.length < 4) return null;
      var bid = sum(R, function (r) { return r.bid; }), est = sum(R, function (r) { return r.v; }), p = Math.round((bid / est - 1) * 100), o = [{ kind: 'nums', per: 3, list: [[fm(bid), 'Winning bids'], [fm(est), 'HQ\'s estimates for them'], [(p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p) + '%', p > 0 ? 'Over the estimates' : p < 0 ? 'Under the estimates' : 'Right on the estimates']] }];
      var one = function (r) { o.push({ kind: 'item', t: r.t, top: 'Estimate ' + fm(r.v), text: [who(r), ', ' + fm(r.bid)], sub: tn(F, r.t) + ', ' + fm(Math.abs(d(r))) + (d(r) < 0 ? ' under' : ' over') }); };
      var lo = R.filter(function (r) { return d(r) < 0; }).sort(function (a, b) { return d(a) - d(b) || a.i - b.i; }).slice(0, 3), hi = R.filter(function (r) { return d(r) > 0; }).sort(function (a, b) { return d(b) - d(a) || a.i - b.i; }).slice(0, 3);
      if (lo.length) { o.push({ kind: 'head', text: 'Slipped through' }); lo.forEach(one); }
      if (hi.length) { o.push({ kind: 'head', text: 'Wanted more than HQ thought' }); hi.forEach(one); }
      o.push({ kind: 'text', flat: 1, muted: 1, text: 'HQ\'s estimate is a model\'s guess from before the auction, not a fact.' });
      return { id: 'est', title: 'Against HQ\'s estimates', sub: sub(F), rows: o, note: 'The winning bid against the estimate the pool showed when the player was nominated (it doesn\'t change once the auction is open). The bid, before any hometown discount.' + (R.length < F.sales.length ? ' Players without an estimate, and sales the commissioner entered without any bidding, are left out.' : '') + ' ' + DP.E.auctionOff() };
    },
    pos: function (F) {
      var R = F.sales, min = F.set.minBid, o = [], tot = sum(R, function (r) { return r.pay; }); if (R.length < 3) return null;
      POS.forEach(function (k) {
        var L = R.filter(function (r) { return r.pos1 === k; }), p = sum(L, function (r) { return r.pay; }), b = most(L, function (r) { return r.pay; });
        o.push({ kind: 'item', top: PNAME[k], text: L.length ? fm(p) + ' for ' + plural(L.length, 'player') : 'Nobody sold', sub: b ? [Math.round(p / tot * 100) + '% of the money. Most: ', who(b), ', ' + fm(b.pay) + ' to ' + tn(F, b.t)] : '' });
      });
      o.push({ kind: 'nums', per: 3, list: [[R.filter(function (r) { return r.bid === min; }).length, 'Went for the ' + fm(min) + ' minimum'], [R.filter(function (r) { return r.bid >= 500; }).length, 'Went for $5M or more'], [fm(median(R.map(function (r) { return r.bid; }))), 'The middle price']] });
      return { id: 'pos', title: 'Where the money went', sub: sub(F), rows: o };
    },
    bid: function (F) {
      if (F.bids.length < 10) return null;
      var T = F.teams, o = [], b = most(T, function (x) { return x.bids + x.on.length / 1e3; }), s = most(T, function (x) { return x.second.length; }), nm = most(T, function (x) { return x.nom.length; }), q = T.filter(function (x) { return x.won.length >= 2 && x.won.every(function (r) { return r.b.length; }); });
      var ef = q.length ? most(q, function (x) { return -x.bids / x.won.length + x.won.length / 1e4; }) : null;
      o.push({ kind: 'item', t: b.t, top: 'Most bids', text: b.name + ', ' + b.bids, sub: 'On ' + plural(b.on.length, 'player') + '. Won ' + b.won.length });
      if (s.second.length > 1) o.push({ kind: 'item', t: s.t, top: 'Second place most often', text: s.name + ', ' + s.second.length + ' times', sub: ['Somebody has to set the price: '].concat(list(s.second.slice().sort(function (a, c) { return c.bid - a.bid; }))) });
      if (ef) o.push({ kind: 'item', t: ef.t, top: 'Least fuss', text: ef.name + ', ' + plural(ef.won.length, 'player') + ' with ' + plural(ef.bids, 'bid'), sub: 'The fewest bids for each player won, of the teams with two or more' });
      if (nm.nom.length > 1) o.push({ kind: 'item', t: nm.t, top: 'Put up the most players', text: nm.name + ', ' + nm.nom.length, sub: (function (n) { return n ? 'Won ' + n + ' of them' : 'Other teams took it from there'; })(nm.nom.filter(function (l) { return l.i && l.t === nm.t; }).length) });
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
    var x = F.teams.filter(function (y) { return y.t === t; })[0], S = F.S, o = [], later = [], k, r, V = x.won.filter(function (y) { return y.v; });
    o.push({ kind: 'nums', list: [[x.won.length, x.won.length === 1 ? 'Player won' : 'Players won'], [fm(x.pay), 'In salary, for ' + plural(x.years, 'contract year')], [mon(x.money), (A.capsOn(S) ? F.set.firstSeason + ' cap space left' : 'Money left')], [x.spots, x.spots === 1 ? 'Open spot left' : 'Open spots left']] });
    x.won.slice().sort(function (a, b) { return b.pay - a.pay || a.i - b.i; }).forEach(function (y) {
      o.push({ kind: 'item', top: meta(y) || 'Won', text: [who(y), ', ' + fm(y.pay)], sub: (y.term > 1 ? yrs(y.term) + ', through ' + y.last : 'One year') + (y.htd ? '. Won at ' + fm(y.bid) + ', hometown discount' : '') + (y.v ? '. HQ\'s estimate: ' + fm(y.v) : '') });
    });
    if (!x.won.length) o.push({ kind: 'text', flat: 1, text: S.status === 'done' ? 'No players won. The money is still there.' : 'No players won yet.' });
    for (k = 1; k < Math.min(4, (S.settings.caps || []).length); k++) { r = A.seasonRoom(S, t, k); if (r != null) later.push(A.season(S, k) + ': ' + mon(r)); }
    if (later.length) o.push({ kind: 'item', top: 'Cap room in the seasons after', text: later.join(' · '), sub: 'With the contracts signed so far and HQ\'s projection for calls still to come' });
    if (x.kept.length && S.status !== 'setup') o.push({ kind: 'item', top: 'Kept before it opened', text: plural(x.kept.length, 'player') + ' for ' + fm(sum(x.kept, function (c) { return c.a; })), sub: x.kept.slice().sort(function (a, b) { return b.a - a.a; }).map(function (c) { return c.n; }).join(', ') });
    if (x.bids) o.push({ kind: 'item', top: 'At the table', text: plural(x.bids, 'bid') + ' on ' + plural(x.on.length, 'player'), sub: (x.second.length ? 'Second on ' + x.second.length : '') + (V.length > 1 ? (x.second.length ? '. ' : '') + 'The players won: ' + fm(sum(V, function (y) { return y.bid; })) + ' in bids, ' + fm(sum(V, function (y) { return y.v; })) + ' in HQ\'s estimates' : '') });
    return { id: 'team', t: t, title: x.name, sub: sub(F), accent: x.x.color, rows: o };
  }
  // the evening in a few lines, for a chat that doesn't want seven pictures
  function brief(F) {
    var R = F.sales, big = R.slice().sort(function (a, b) { return b.bid - a.bid; }).slice(0, 3), f = CARD.fight(F), e = CARD.est(F), o = [sub(F), plural(R.length, 'player') + ' sold for ' + fm(sum(R, function (r) { return r.pay; })) + ', ' + plural(F.bids.length, 'bid')];
    o.push('Highest bids: ' + big.map(function (r) { return r.n + ' ' + fm(r.bid) + ' (' + tn(F, r.t) + ')'; }).join(', '));
    if (f) o.push('Biggest fight: ' + plain(f.rows[0].text) + ', ' + plain(f.rows[0].sub).replace(/\.$/, ''));
    ['Slipped through', 'Wanted more than HQ thought'].forEach(function (w) { var i = e ? e.rows.map(function (r) { return r.text; }).indexOf(w) : -1, r = i >= 0 && e.rows[i + 1]; if (r) o.push(w + ': ' + plain(r.text) + ' to ' + plain(r.sub) + ' HQ\'s estimate'); });
    var hm = R.filter(function (r) { return r.htd; }); if (hm.length) o.push('Hometown discounts: ' + hm.length + ', ' + fm(sum(hm, function (r) { return r.bid - r.pay; })) + ' off');
    return o.concat('', DP.chat.link('#/auction-recap')).join('\n');
  }

  // ------------------------------------------------------------------ on the page
  function rows(F, L, me) {
    var o = '', ul = false, LI = { item: 1, team: 1 }, bdg = function (t, cls) { var x = A.team(F.S, t); return x ? '<span class="tbadge ' + cls + '" style="--tc:' + esc(x.color) + '" aria-hidden="true">' + esc(x.abbr) + '</span>' : ''; };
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
  function picture(F, c) {
    return { title: c.title, sub: c.sub, accent: c.accent, link: '#/auction-recap' + (c.t ? '?team=' + encodeURIComponent(c.t) : ''), rows: c.rows.map(function (r) { var x = Object.assign({}, r); ['text', 'sub'].forEach(function (k) { if (r[k] !== undefined) x[k] = plain(r[k]); }); return x; }) };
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

  var EX = null;   // kept for this visit, so the way back from a player's page still finds it
  DP.pages['auction-recap'] = {
    title: 'How the auction went',
    render: function (el, hsh) {
      h.ensureStarted();
      var t = hsh.q.team || '', C = {}, F = null, busyEx = false, ex = hsh.q.example === '1';
      el.innerHTML = h.pageHead('🎬 How it went', 'The auction so far, or the whole of it once it\'s over. Any card can go to the group chat as a picture or as text.') + '<div id="arc"></div><div id="arc-ex" class="aur-noprint"></div>';
      var box = U.qs('#arc', el), alive = function () { return document.body.contains(el); };
      function exCard(big) {
        return '<div class="callout">' + (big ? '' : '<b>What will this page look like?</b> ') + 'The computer\'s teams can play a whole auction against each other right here, with HQ\'s pool and estimates. ' + (busyEx ? '<b role="status">Bidding…</b>' : '<button type="button" class="btn sm" data-arx="go">' + ui.icon('gavel') + ' Show me an example</button>') + '</div>';
      }
      function draw() {
        if (!alive()) return;
        var bar = U.qs('#aur-bar', el), S, log, me;
        if (ex && EX) {
          h.paint(bar, '<div class="callout warn arc-exn"><b>An example, not a forecast.</b> The computer\'s teams bid against each other just now; it says nothing about what will happen. Nothing is saved or sent. <button type="button" class="btn sm" data-arx="go">Another one</button> <button type="button" class="btn sm ghost" data-arx="stop">Close the example</button></div>');
          S = EX; log = EX.log; me = AU.me().t || DP.state.team;
        } else { h.paint(bar, h.barHtml()); S = AU.state(); log = AU.log; me = AU.me().t; }
        var ready = DP.E && DP.E.auction && DP.E.byId, wait = AU.conn && AU.conn.mode === 'server' && AU.conn.token && !AU.v && AU.live !== 'down';
        if (!S || !ready) { F = null; h.paint(box, ''); h.paint(U.qs('#arc-ex', el), ready && !wait && !AU.v ? exCard() : ''); return; }
        F = facts(S, log); F.ex = S === EX;
        if (!F.sales.length) {
          h.paint(box, '<div class="callout">' + (S.status === 'setup' ? 'Nothing to look back on yet: the auction hasn\'t opened.' : S.status === 'done' ? 'The auction ended without a sale.' : 'Nobody has been sold yet.') + ' The cards appear as players are sold.</div>');
          h.paint(U.qs('#arc-ex', el), exCard()); return;
        }
        h.paint(U.qs('#arc-ex', el), '');
        if (!A.team(S, t)) t = A.team(S, me) ? me : F.teams.slice().sort(function (a, b) { return b.pay - a.pay; })[0].t;
        C = {}; var o = '<p class="controls aur-noprint"><button type="button" class="btn sm" data-arx="brief">' + ui.icon('copy') + ' Copy the short version for the chat</button><button type="button" class="btn sm ghost" data-arx="print">' + ui.icon('print') + ' Print</button></p><div class="yr arc">';
        ['sum', 'fight', 'est', 'pos', 'bid', 'home'].forEach(function (k) { C[k] = CARD[k](F); if (C[k]) o += cardHtml(F, C[k], me); });
        C.team = team(F, t); C.all = CARD.all(F);
        o += cardHtml(F, C.team, null, '<div class="controls"><label>Team <select id="arc-t">' + S.teams.map(function (x) { return '<option value="' + esc(x.t) + '"' + (x.t === t ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></label></div>') + cardHtml(F, C.all, me);
        h.paint(box, o + '</div><p class="small muted">From the auction\'s own bid history and sales. Undone bids and corrected sales are counted as they stand now' + (S.status === 'done' ? '.' : ', and the page keeps up while the auction runs.') + '</p>');
      }
      draw(); h.live(el, draw);
      el.addEventListener('change', function (e) { if (e.target.id === 'arc-t') { t = e.target.value; U.setQuery({ team: t, example: ex ? '1' : '' }); draw(); } });
      el.addEventListener('click', function (e) {
        var b = e.target.closest('button'), k = b && b.dataset.arx; if (!b) return;
        if (b.dataset.arc && F && C[b.dataset.arc]) DP.shareCard(picture(F, C[b.dataset.arc]), fileName(F, C[b.dataset.arc]));
        else if (b.dataset.arch) h.lotHistory(b.dataset.arch);
        else if (k === 'brief' && F) DP.chat.copy(brief(F));
        else if (k === 'print') window.print();
        else if (k === 'stop') { ex = false; EX = null; U.setQuery({ example: '', team: '' }); draw(); }
        else if (k === 'go' && !busyEx) {
          busyEx = true; if (!ex) draw(); else { b.disabled = true; b.textContent = 'Bidding…'; }
          setTimeout(function () { example(alive, function (S) { busyEx = false; EX = S; ex = true; U.setQuery({ example: '1', team: t }); draw(); }); }, 30);
        }
      });
      if (ex && !EX) { busyEx = true; draw(); setTimeout(function () { example(alive, function (S) { busyEx = false; EX = S; draw(); }); }, 60); }
    }
  };
  AU.recap = { facts: facts, card: CARD, team: team, picture: picture, plain: plain, brief: brief };   // for tools/test/auction_recap_check.js

})();
