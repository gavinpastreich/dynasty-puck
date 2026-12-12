/* Dynasty Puck HQ - "Potential fantasy app replacement": trades. Build an offer (players and picks), see what it does
 * to both teams' cap and roster and what the HQ trade models think, send it; the other team's AI manager accepts,
 * counters or declines. Put players on the block to get offers. Commissioner review per the league setting. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var FX = DP.FX;
  var draft = { with: null, give: {}, get: {} };   // the offer being built (keys: 'p:<id>' or 'k:<pick key>')
  var s0 = function () { return FX.st(); };

  function asset(key) {
    var E = DP.E;
    if (key.indexOf('p:') === 0) { var p = E.byId[key.slice(2)]; return p ? { kind: 'player', p: p } : null; }
    var pk = E.pickByKey(key.slice(2)); return pk ? { kind: 'pick', pk: pk } : null;
  }
  var ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
  // "2027 1st-round pick (SPG's)": whose pick it was is what sets its place in the draft
  FX.pickName = function (pk) { return pk.year + ' ' + (ORD[pk.round] || 'round ' + pk.round) + (ORD[pk.round] ? '-round' : '') + ' pick (' + U.teamAbbr(pk.orig) + '\'s)'; };
  function label(key) { var a = asset(key); if (!a) return '?'; return a.kind === 'player' ? a.p.n : FX.pickName(a.pk); }
  FX.assetLabel = label;
  // "SPG gives A, B · ROO gives C" (plain text)
  // one line for an open offer or a deal in review: what the HQ model has each side gaining, and the time left in review
  FX.tradeLine = function (tr) {
    var v = {}; try { v = DP.E.tradeValue(moves(tr)) || {}; } catch (e) { v = {}; }
    var side = function (t) { return U.teamAbbr(t) + ' ' + ui.delta((v[t] || { net: 0 }).net, 1); };
    var gap = Math.abs((v[tr.from] || { net: 0 }).net - (v[tr.to] || { net: 0 }).net);
    var fair = gap < 1 ? 'about even' : gap < 3 ? 'leans one way' : 'one-sided';
    var left = tr.status === 'review' && tr.reviewUntil ? ' · review ends in ' + FX.until(new Date(tr.reviewUntil)) : '';
    return '<div class="small fxtr-line" title="Dynasty value each team gains (HQ model, net of salary)">Dynasty value (HQ): ' + side(tr.from) + ' · ' + side(tr.to) + ' · ' + fair + left + '</div>';
  };
  FX.tradeSummary = function (tr) { return U.teamAbbr(tr.from) + ' gives ' + (tr.give || []).map(label).join(', ') + ' · ' + U.teamAbbr(tr.to) + ' gives ' + (tr.get || []).map(label).join(', '); };
  function moves(tr) {
    var out = [];
    tr.give.forEach(function (k) { var a = asset(k); if (a) out.push({ from: tr.from, to: tr.to, asset: a }); });
    tr.get.forEach(function (k) { var a = asset(k); if (a) out.push({ from: tr.to, to: tr.from, asset: a }); });
    return out;
  }
  // both teams' cap and roster after the trade (this season and next)
  function after(tr) {
    var s = FX.st(), saveOwn = {}, saveSlot = {}, res = {};
    var mv = function (k, to) { if (k.indexOf('p:') !== 0) return; var id = k.slice(2), p = DP.E.byId[id]; saveOwn[id] = Object.prototype.hasOwnProperty.call(s.own, id) ? s.own[id] : undefined; saveSlot[id] = s.slot[id]; s.own[id] = to; s.slot[id] = landing(p, to); };
    tr.give.forEach(function (k) { mv(k, tr.to); }); tr.get.forEach(function (k) { mv(k, tr.from); });
    FX._idx = null;
    [tr.from, tr.to].forEach(function (t) { res[t] = { c0: FX.cap(t, 0), c1: FX.cap(t, 1), n: FX.nonMinors(t), over: FX.lineupOver(t) }; });
    Object.keys(saveOwn).forEach(function (id) { if (saveOwn[id] === undefined) delete s.own[id]; else s.own[id] = saveOwn[id]; s.slot[id] = saveSlot[id]; });
    FX._idx = null;
    return res;
  }
  // where an incoming player goes: the bench if there's room, the minors for MNR prospects, else the bench (flagged)
  function landing(p, t) {
    var s = FX.st();
    if (p.ct === 'MNR' && !FX.graduated(p)) return 'MIN';
    if (p.inj && /IR/.test(p.inj[0] || '')) return 'IR';
    return 'BN';
  }
  function evalTrade(tr) {
    var E = DP.E, mv = moves(tr), val = E.tradeValue(mv), use = null;
    try { use = E.tradeUse(mv); } catch (e) { use = null; }
    return { val: val, use: use, aft: after(tr) };
  }
  // a league vote on a trade in review: each other team's AI manager votes to veto when the HQ model has one side
  // ahead by more than ~30% of everything that changes hands (its own tolerance varies a little by team); a majority
  // of the voters vetoes. Real managers would vote for themselves; this shows how the mechanism would run.
  FX.tradeVotes = function (tr) {
    if (FX.shared()) {   // the managers vote themselves; a majority of the other teams vetoes
      var vs = FX.st().set, vv = tr.votes || {}, others = DP.E.teams.filter(function (t) { return t !== tr.from && t !== tr.to; });
      var vt = others.filter(function (t) { return vv[t] === 'veto'; });
      return { voters: others, veto: vt, ok: others.filter(function (t) { return vv[t] === 'ok'; }), lop: 0, real: true, pass: vt.length * 2 <= others.length, decided: vt.length * 2 > others.length };
    }
    var E = DP.E, val = E.tradeValue(moves(tr)), tot = 0;
    tr.give.concat(tr.get).forEach(function (k) { var a = asset(k); if (a) tot += Math.max(0, E.assetValue(a)); });
    var gap = Math.abs((val[tr.from] || { net: 0 }).net), lop = gap / Math.max(1, tot);
    var voters = E.teams.filter(function (t) { return t !== tr.from && t !== tr.to; }), veto = [];
    voters.forEach(function (t) { var h = 0; for (var i = 0; i < (t + tr.id).length; i++) h = (h * 31 + (t + tr.id).charCodeAt(i)) >>> 0; if (lop > 0.3 + ((h % 1000) / 1000 - 0.5) * 0.16) veto.push(t); });
    return { voters: voters, veto: veto, lop: lop, pass: veto.length * 2 <= voters.length };
  };
  // the AI manager's answer: accept when the deal helps its team (HQ "use value": its contention window, cap and
  // roster), counter by asking for one more asset when it is close, decline otherwise
  function aiAnswer(tr) {
    var E = DP.E, ev = evalTrade(tr), t = tr.to, u = ev.use && ev.use[t] ? ev.use[t].total : (ev.val[t] || { net: 0 }).net;
    var mkt = (ev.val[t] || { net: 0 }).net, blk = FX.tradeBlock(tr);
    if (blk) return { a: 'decline', blocked: 1, why: 'It can\'t go through: ' + blk + '.' };
    // the AI won't take on a roster it can't fit into a lineup (too many at one position for the bench)
    if (ev.aft[t].over > FX.lineupOver(t)) return { a: 'decline', why: 'We couldn\'t fit everyone into a lineup after that: more players at one position than its slots and our bench can hold. Keep the positions even.' };
    if (u > 0.05 && mkt > -1.5) return { a: 'accept', why: 'Works for us.', u: u, m: mkt };
    if (u > -1.2) {
      // ask for the smallest extra asset that makes it work for us
      var mine = FX.roster(tr.from).filter(function (p) { return tr.give.indexOf('p:' + p.id) < 0 && FX.slot(p) !== 'IR'; }).map(function (p) { return 'p:' + p.id; })
        .concat(FX.picksOf(tr.from).map(function (pk) { return 'k:' + E.pickKey(pk); }).filter(function (k) { return tr.give.indexOf(k) < 0; }));
      var best = null;
      mine.forEach(function (k) {
        var a = asset(k); if (!a) return;
        var v = E.assetValue(a);
        if (v <= 0 || v < -u * 0.5) return;
        if (!best || v < best.v) best = { k: k, v: v };
      });
      if (best && best.v < Math.max(2, -u * 3 + 1) && !FX.tradeBlock({ from: tr.from, to: tr.to, give: tr.give.concat([best.k]), get: tr.get })) return { a: 'counter', add: best.k, why: 'Close. Add ' + label(best.k) + ' and we have a deal.', u: u, m: mkt };
    }
    // say which test failed: what the deal does for the team now (use value) or what it gives up long term (dynasty value)
    var why = u > 0.05 ? 'It helps us now, but we\'d give up ' + U.fmt(-mkt, 1) + ' in dynasty value: too much for the long run.'
      : u < -2 ? 'Not even close for us: it doesn\'t fit our team (' + U.fmt(u, 1) + ' for our window, cap and roster).' : 'Not enough for us right now (' + U.fmt(u, 1) + ' for our window, cap and roster).';
    return { a: 'decline', why: why, u: u, m: mkt };
  }
  // the AI's rule, in words, for the builder's "read" line
  function readWhy(ai) {
    var u = ai.u, m = ai.m;
    if (u === undefined) return '';
    // only the part of the rule that decided this answer (the whole rule read as if it contradicted a "yes")
    var nums = 'Value to them ' + U.sgn(u, 1) + ' (their window, cap and roster), dynasty value ' + U.sgn(m, 1) + '. ';
    return ' <span class="faint">' + nums + (ai.a === 'accept' ? 'AI managers say yes when the first is above 0 and they give up no more than 1.5 in dynasty value: this passes both.'
      : ai.a === 'counter' ? 'A little short of their rule (value above 0, no more than 1.5 dynasty value given up): they ask for one more piece.'
      : 'AI managers say yes only when the first is above 0 and they give up no more than 1.5 in dynasty value.') + '</span>';
  }
  // what in a trade is no longer where the offer found it (a player dropped or traded since, a pick moved): '' if none
  FX.tradeStale = function (tr) {
    var bad = [];
    var chk = function (k, from) {
      if (k.indexOf('p:') === 0) { var p = DP.E.byId[k.slice(2)]; if (!p || FX.owner(p) !== from) bad.push((p ? p.n : 'a player') + ' is no longer on ' + U.teamName(from)); }
      else { var pk = DP.E.pickByKey(k.slice(2)); if (!pk || FX.pickOwner(pk) !== from) bad.push((pk ? FX.pickName(pk) : 'a pick') + ' no longer belongs to ' + U.teamName(from)); else if (FX.pickUsed(pk)) bad.push(FX.pickName(pk) + ' was already used in the draft'); }
    };
    tr.give.forEach(function (k) { chk(k, tr.from); }); tr.get.forEach(function (k) { chk(k, tr.to); });
    return bad.join('; ');
  };
  // a player or pick in this offer that is already in another accepted deal waiting for review ('' if none): the same
  // asset can't be promised to two teams
  FX.tradeHeld = function (tr) {
    var keys = tr.give.concat(tr.get), out = [];
    FX.st().trades.forEach(function (x) {
      if (x === tr || x.id === tr.id || x.status !== 'review') return;
      x.give.concat(x.get).forEach(function (k) { if (keys.indexOf(k) >= 0 && out.indexOf(k) < 0) out.push(k); });
    });
    return out.length ? out.map(label).join(', ') + (out.length > 1 ? ' are' : ' is') + ' already in an accepted deal waiting for review' : '';
  };
  // once a deal is accepted (or completes), every other open offer with one of its players or picks is closed
  function expireClashes(tr) {
    var keys = tr.give.concat(tr.get), n = 0;
    FX.st().trades.forEach(function (x) {
      if (x === tr || x.status !== 'pending') return;
      var hit = x.give.concat(x.get).filter(function (k) { return keys.indexOf(k) >= 0; });
      if (hit.length) { x.status = 'expired'; x.reply = hit.map(label).join(', ') + ' went in another deal (' + U.teamAbbr(tr.from) + '–' + U.teamAbbr(tr.to) + ')'; n++; }
    });
    return n;
  }
  FX.acceptTrade = function (tr) {
    var s = FX.st(), blk = FX.tradeBlock(tr);
    if (blk) return { err: blk };
    var n = expireClashes(tr);
    if (s.set.tradeReview === 'commish' || s.set.tradeReview === 'vote') { tr.status = 'review'; tr.reviewUntil = new Date(Date.now() + s.set.reviewHours * 3600e3).toISOString(); FX.save(); return { review: true, expired: n }; }
    var er = FX.execTrade(tr); return er ? { err: er } : { done: true, expired: n };
  };
  // can this trade happen now? '' or why not: the trade deadline, everything still where the offer found it, and both
  // teams' cap this season and active roster after the deal (a team may not end up over the cap or the roster limit,
  // or further over them than it already is). Checked when an offer is built, sent, answered, accepted and executed.
  FX.tradeBlock = function (tr) {
    if (FX.tradesClosed()) return 'trades are closed: the deadline (' + (FX.deadlineText() || '') + ') has passed';
    var stale = FX.tradeStale(tr); if (stale) return stale;
    var held = FX.tradeHeld(tr); if (held) return held;
    var a = after(tr), set = FX.st().set, why = [];
    [tr.from, tr.to].forEach(function (t) {
      var c0 = FX.cap(t, 0).space, n0 = FX.nonMinors(t), c1 = a[t].c0.space, n1 = a[t].n;
      if (c1 < 0 && c1 < c0 - 1e-9) why.push(U.teamName(t) + ' would be over the cap by ' + U.m(-c1, 2));
      if (n1 > set.rosterMax && n1 > n0) why.push(U.teamName(t) + ' would have ' + n1 + ' players on the active roster (max ' + set.rosterMax + '): add a player going the other way, or make room first');
    });
    return why.join('; ');
  };
  FX.execTrade = function (tr) {
    var s = FX.st();
    var stale = FX.tradeBlock(tr);
    if (stale) {
      tr.status = 'failed'; tr.reply = 'Could not go through: ' + stale + '.';
      FX.post('', 'A trade between ' + U.teamName(tr.from) + ' and ' + U.teamName(tr.to) + ' could not go through: ' + stale + '.', 1);
      FX.save();
      return stale;
    }
    s.pk = s.pk || {};
    var rev = { ps: [], pk: [], tr: tr.id };
    var mv = function (k, to) {
      if (k.indexOf('p:') === 0) { var id = k.slice(2), p = DP.E.byId[id]; rev.ps.push({ id: id, b: FX.pState(id) }); s.own[id] = to; s.slot[id] = landing(p, to); delete s.block[id]; }
      else { var key = k.slice(2), pk = DP.E.pickByKey(key); rev.pk.push({ key: key, b: s.pk[key], pk: pk ? { year: pk.year, round: pk.round, orig: pk.orig } : null }); if (pk) FX.setPickOwner(pk, to); else s.pk[key] = to; }
    };
    tr.give.forEach(function (k) { mv(k, tr.to); }); tr.get.forEach(function (k) { mv(k, tr.from); });
    // the computer-run teams reset their lineup around the new players (a 2-for-1 would otherwise leave a fourth
    // player on a three-slot bench); a person's own team is left for its manager to set
    var wk = FX.week(), me = FX.me();
    FX._idx = null;   // the roster index is rebuilt on save; the lineup reset below needs the new rosters now
    [tr.from, tr.to].forEach(function (t) { if (FX.ai(t) && FX.optimize) FX.optimize(t, wk.lock !== null ? wk.lock : wk.cur); });
    tr.status = 'done'; tr.done = new Date().toISOString();
    expireClashes(tr);
    rev.ps.forEach(function (x) { x.a = FX.pState(x.id); }); rev.pk.forEach(function (x) { x.a = s.pk[x.key]; });
    var txt = U.teamName(tr.from) + ' trade ' + tr.give.map(label).join(', ') + ' to ' + U.teamName(tr.to) + ' for ' + tr.get.map(label).join(', ');
    FX.log('trade', [tr.from, tr.to], txt, { rev: rev, tid: tr.id });
    FX.post('', '🔁 Trade: ' + txt + '.', 1);
    FX.save();
    return '';
  };
  FX.send = function (tr) {
    var s = FX.st();
    // unique even when several offers go out in the same millisecond ("Ask for offers" sends three or four at once)
    FX._tseq = (FX._tseq || 0) + 1;
    tr.id = 'T' + Date.now().toString(36) + FX._tseq.toString(36) + Math.floor(Math.random() * 46656).toString(36); tr.d = new Date().toISOString(); tr.status = 'pending';
    s.trades.unshift(tr); FX.save();
    return tr;
  };
  // the AI answers trades sent to its team (a short "thinking" pause in the page)
  FX.answer = function (tr) {
    var r = aiAnswer(tr), s = FX.st();
    tr.reply = r.why;
    if (r.a === 'accept') {
      var ac = FX.acceptTrade(tr);
      if (ac.err) { r = { a: 'decline', why: 'It can\'t go through: ' + ac.err + '.' }; tr.reply = r.why; tr.status = 'declined'; }
      else r.expired = ac.expired;
    } else if (r.a === 'counter') {
      tr.status = 'countered';
      var c = { from: tr.to, to: tr.from, give: tr.get.slice(), get: tr.give.concat([r.add]), note: r.why, counterOf: tr.id };
      FX.send(c);
    } else tr.status = 'declined';
    FX.save();
    return r;
  };
  // the league's offers for one of your players: each AI team that would want him offers assets of similar value
  FX.offersFor = function (me, p) {
    var E = DP.E, out = [], want = E.assetValue({ kind: 'player', p: p });
    if (FX.tradesClosed()) return out;
    E.teams.filter(function (t) { return t !== me; }).forEach(function (t) {
      var u; try { u = E.useValue(t, [p], []).total; } catch (e) { u = 0; }
      if (u <= 0.05) return;
      var budget = Math.min(want * 1.05, want * 0.7 + u * 0.6);
      var cands = FX.roster(t).filter(function (q) { return FX.slot(q) !== 'IR'; }).map(function (q) { return { k: 'p:' + q.id, v: E.assetValue({ kind: 'player', p: q }) }; })
        .concat(FX.picksOf(t).map(function (pk) { return { k: 'k:' + E.pickKey(pk), v: E.pickValue(pk) }; }))
        .filter(function (x) { return x.v > 0.15 && x.v <= budget; }).sort(function (a, b) { return b.v - a.v; });
      if (!cands.length) return;
      var pick = [cands[0]], tot = cands[0].v;
      for (var i = 1; i < cands.length && tot < budget * 0.8 && pick.length < 3; i++) if (tot + cands[i].v <= budget) { pick.push(cands[i]); tot += cands[i].v; }
      var give = pick.map(function (x) { return x.k; });
      var tr0 = { from: t, to: me, give: give, get: ['p:' + p.id] };
      if (FX.tradeBlock(tr0)) return;   // it would break the cap or roster rules
      if (after(tr0)[t].over > FX.lineupOver(t)) return;   // it couldn't fit the player into its lineup
      out.push({ t: t, u: u, give: give, v: tot });
    });
    return out.sort(function (a, b) { return b.v - a.v; }).slice(0, 4);
  };

  DP.pages['app-trades'] = {
    title: 'Trades · app prototype',
    render: function (el, hsh) {
      var E = DP.E, me = FX.me(), s = FX.st();
      if (!me) return FX.needMe(el, '🔁 Trades', 'Pick your team to build and answer trades.');
      var q = hsh.q;
      if (q.with && E.rosters[q.with] && draft.with !== q.with) { draft = { with: q.with, give: {}, get: {} }; if (q.get) draft.get['p:' + q.get] = 1; }
      if (!draft.with || draft.with === me) draft = { with: E.teams.filter(function (t) { return t !== me; })[0], give: {}, get: {} };
      var tab = q.tab || 'build', inc = s.trades.filter(function (x) { return x.to === me && x.status === 'pending'; });
      var dl = FX.deadlineDate();
      var dlTxt = dl ? (FX.tradesClosed() ? '<div class="callout warn small">⏰ The trade deadline (' + esc(FX.deadlineText()) + ') has passed: trades are closed until the offseason.</div>' : dl > E.now() ? '<p class="small">⏰ Trade deadline: <b>' + esc(FX.deadlineText()) + '</b> (' + FX.until(dl) + ' left). After it, the hometown discount goes to the team holding a player.</p>' : '') : '';
      var h = FX.head('🔁 Trades', 'Build a trade with players and picks. Before you send it you see what it does to both teams\' cap and roster and what the HQ models think of it; the other team\'s AI manager then accepts, counters or declines. Accepted trades go through commissioner review (' + (s.set.tradeReview === 'none' ? 'off' : s.set.reviewHours + ' h') + ').');
      if (FX._trMsg) { h += '<div class="callout ' + FX._trMsg.cls + ' small" role="status">' + esc(FX._trMsg.t) + ' <a href="' + U.hash('app-trades', null, { tab: FX._trMsg.tab }) + '">' + (FX._trMsg.tab === 'inbox' ? 'See Offers' : 'See History') + ' →</a></div>'; FX._trMsg = null; }
      h += dlTxt + '<div class="tabs" role="tablist">' + [['build', 'New trade'], ['inbox', 'Offers' + (inc.length ? ' (' + inc.length + ')' : '')], ['block', 'Trading block'], ['hist', 'History']].map(function (x) { return '<button type="button" role="tab" data-tab="' + x[0] + '" class="' + (tab === x[0] ? 'on' : '') + '" aria-selected="' + (tab === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div><div id="fxtr"></div>' + FX.sandboxNote();
      el.innerHTML = h; FX.wire(el);
      U.qsa('[data-tab]', el).forEach(function (b) { b.addEventListener('click', function () { DP.go('app-trades', null, { tab: b.dataset.tab === 'build' ? undefined : b.dataset.tab }); }); });
      var box = U.qs('#fxtr', el);
      if (tab === 'build') build(box, me); else if (tab === 'inbox') inbox(box, me); else if (tab === 'block') block(box, me); else hist(box, me);
    }
  };

  function side(t, sel, who) {
    var E = DP.E, ps = FX.roster(t).slice().sort(function (a, b) { return (b.DV || 0) - (a.DV || 0); }), pk = FX.picksOf(t);
    var item = function (k, html) { return '<label class="fxtri' + (sel[k] ? ' on' : '') + '"><input type="checkbox" data-k="' + esc(k) + '" data-side="' + who + '"' + (sel[k] ? ' checked' : '') + '>' + html + '</label>'; };
    return '<div class="fxtrl">' + ps.map(function (p) { return item('p:' + p.id, ui.pos(p) + '<span class="fxtrn">' + esc(p.n) + ' <span class="faint small">' + FX.SLOT_SHORT[FX.slot(p)] + ' · ' + esc(FX.k(p).ct) + ' ' + (FX.k(p).ct === 'MNR' ? '$0' : U.m(FX.sal(p), 1)) + '</span></span><span class="num small">' + U.fmt(p.DV || 0, 1) + '</span>'); }).join('') +
      (pk.length ? '<div class="fxtrsub small muted">Draft picks</div>' + pk.map(function (x) { return item('k:' + E.pickKey(x), '<span class="pos">🎟️</span><span class="fxtrn">' + esc(FX.pickName(x)) + '</span><span class="num small">' + U.fmt(E.pickValue(x), 1) + '</span>'); }).join('') : '') + '</div>';
  }
  function build(box, me) {
    var E = DP.E, w = draft.with;
    // drop ticks that no longer fit: a player or pick that changed hands, or one already promised in an accepted deal
    // (e.g. after a counter to this offer was accepted under Offers)
    var held = {}; FX.st().trades.forEach(function (x) { if (x.status === 'review') x.give.concat(x.get).forEach(function (k) { held[k] = 1; }); });
    var has = function (t) { var o = {}; FX.roster(t).forEach(function (p) { o['p:' + p.id] = 1; }); FX.picksOf(t).forEach(function (x) { o['k:' + E.pickKey(x)] = 1; }); return o; };
    var hm = has(me), hw = has(w), pruned = 0;
    Object.keys(draft.give).forEach(function (k) { if (!hm[k] || held[k]) { delete draft.give[k]; pruned++; } });
    Object.keys(draft.get).forEach(function (k) { if (!hw[k] || held[k]) { delete draft.get[k]; pruned++; } });
    var h = '<div class="controls"><label>Trade with ' + '<select id="fxtr-with" aria-label="Trade partner">' + E.teams.filter(function (t) { return t !== me; }).map(function (t) { return '<option value="' + esc(t) + '"' + (t === w ? ' selected' : '') + '>' + esc(U.teamName(t)) + '</option>'; }).join('') + '</select></label><span class="small muted">Numbers = dynasty value (HQ model); picks valued on the league\'s own draft curve.</span></div>';
    h += '<div class="grid g3 fxtrg"><div class="card"><h3>You give · ' + esc(U.teamName(me)) + '</h3>' + side(me, draft.give, 'give') + '</div><div class="card fxtrev"><h3>The deal</h3><div id="fxtr-ev"></div></div><div class="card"><h3>You get · ' + esc(U.teamName(w)) + '</h3>' + side(w, draft.get, 'get') + '</div></div>';
    box.innerHTML = (pruned ? '<p class="small muted" role="status">' + pruned + ' item' + (pruned > 1 ? 's' : '') + ' unticked: already in an accepted deal or no longer on that roster.</p>' : '') + h;
    U.qs('#fxtr-with', box).addEventListener('change', function (e) { draft = { with: e.target.value, give: {}, get: {} }; DP.go('app-trades', null, { with: e.target.value }); });
    U.qsa('input[data-k]', box).forEach(function (c) {
      c.addEventListener('change', function () { var o = c.dataset.side === 'give' ? draft.give : draft.get; if (c.checked) o[c.dataset.k] = 1; else delete o[c.dataset.k]; c.closest('label').classList.toggle('on', c.checked); evalBox(box, me); });
    });
    evalBox(box, me);
  }
  function evalBox(box, me) {
    var E = DP.E, ev = U.qs('#fxtr-ev', box), tr = { from: me, to: draft.with, give: Object.keys(draft.give), get: Object.keys(draft.get) };
    if (!tr.give.length || !tr.get.length) { ev.innerHTML = '<p class="muted small">Tick what you give and what you get.</p>'; return; }
    ev.innerHTML = '<p class="muted small">Evaluating…</p>';
    setTimeout(function () {
      var r = evalTrade(tr), a = r.aft, set = FX.st().set;
      var team = function (t) {
        var v = r.val[t] || { net: 0 }, u = r.use && r.use[t], c0 = a[t].c0, c1 = a[t].c1;
        return '<div class="fxtrt"><b>' + U.teamBadge(t, 'sm') + ' ' + esc(U.teamName(t)) + '</b><ul class="list-plain small">' +
          '<li><span>Dynasty value</span><span class="grow"></span>' + ui.delta(v.net, 1) + '</li>' +
          (u ? '<li title="What the deal does for this team: its title window, cap and roster (HQ use value)"><span>Value to this team</span><span class="grow"></span>' + ui.delta(u.total, 1) + '</li>' : '') +
          '<li><span>Cap space ' + E.YEARS[0] + '</span><span class="grow"></span><span class="' + (c0.space < 0 ? 'bad' : '') + '">' + U.m(c0.space, 2) + '</span></li>' +
          '<li><span>Cap space ' + E.YEARS[1] + '</span><span class="grow"></span><span class="' + (c1.space < 0 ? 'bad' : '') + '">' + U.m(c1.space, 1) + '</span></li>' +
          '<li><span>Roster</span><span class="grow"></span><span class="' + (a[t].n > set.rosterMax ? 'warn' : '') + '">' + a[t].n + ' / ' + set.rosterMax + '</span></li></ul></div>';
      };
      var ai = aiAnswer(tr), odds = ai.a === 'accept' ? 'Likely yes' : ai.a === 'counter' ? 'Close: expect a counter' : 'Likely no';
      // a blocked trade has no "read": the red box below says why it can't be sent
      ev.innerHTML = team(me) + team(draft.with) + (ai.blocked ? '' : '<p class="small"><b>' + esc(U.teamAbbr(draft.with)) + '\'s read' + (FX.shared() ? ' (the model\'s guess; their manager decides)' : '') + ':</b> ' + odds + (ai.a === 'decline' && ai.why ? ': ' + esc(ai.why) : '') + readWhy(ai) + '</p>') +
        (FX.tradesClosed() ? '<div class="callout warn small">Trades are closed: the deadline (' + esc(FX.deadlineText() || '') + ') has passed. They reopen after the season\'s last lineup lock. The commissioner can switch the deadline off in this sandbox.</div>'
          : (function () { var blk = FX.tradeBlock(tr); return blk ? '<div class="callout bad small">This trade can\'t go through: ' + esc(blk) + '.</div>' : '<button class="btn primary" type="button" id="fxtr-send">Send offer</button>'; })());
      var sb = U.qs('#fxtr-send', ev); if (sb) sb.addEventListener('click', function () {
        var t = FX.send({ from: me, to: draft.with, give: tr.give, get: tr.get });
        if (FX.shared()) {   // a person answers: the offer waits in their Trades page
          FX.log('offer', [me, draft.with], U.teamName(me) + ' offered ' + U.teamName(draft.with) + ' a trade', { priv: 1, tid: t.id }); FX.save();
          FX._trMsg = { cls: 'good', t: '📨 Sent to ' + U.teamName(draft.with) + '. Their manager sees it in their Trades page and answers there; you\'ll get a notification. You can withdraw it under Offers until then.', tab: 'inbox' };
          draft = { with: draft.with, give: {}, get: {} };
          DP.render(); window.scrollTo(0, 0); return;
        }
        ev.innerHTML = '<p class="small muted">' + esc(U.teamName(draft.with)) + ' is looking at it…</p>';
        setTimeout(function () {
          var r2 = FX.answer(t), who = U.teamName(t.to);
          // the answer shows here; a deal that went through (or into review) clears the board, a no keeps your picks
          // ticked so you can change the offer and send it again
          var msg = r2.a === 'accept' ? (t.status === 'review' ? '✅ ' + who + ' accepted. The deal now waits on ' + (s0().set.tradeReview === 'vote' ? 'the league vote' : 'commissioner review') + ' (' + s0().set.reviewHours + ' h); you can withdraw it under Offers until then.' : '✅ ' + who + ' accepted: the trade is done.')
            : r2.a === 'counter' ? '↩️ ' + who + ' countered: “' + r2.why + '” Their counter is in Offers.' : '❌ ' + who + ' declined: “' + r2.why + '” Your offer is still ticked below: change it and send again.';
          if (r2.expired) msg += ' ' + r2.expired + ' other open offer' + (r2.expired > 1 ? 's' : '') + ' with the same players or picks closed.';
          FX._trMsg = { cls: r2.a === 'accept' ? 'good' : r2.a === 'counter' ? 'warn' : 'bad', t: msg, tab: r2.a === 'counter' ? 'inbox' : t.status === 'review' ? 'inbox' : 'hist' };
          if (r2.a === 'accept') draft = { with: draft.with, give: {}, get: {} };
          FX.toast(r2.a === 'accept' ? 'Trade accepted' + (t.status === 'review' ? ': in review' : '') : r2.a === 'counter' ? 'They countered' : 'Declined', r2.a === 'decline' ? null : 'View', function () { DP.go('app-trades', null, { tab: r2.a === 'counter' || t.status === 'review' ? 'inbox' : 'hist' }); });
          DP.render(); window.scrollTo(0, 0);
        }, 900);
      });
    }, 30);
  }
  function tradeCard(tr, me) {
    var E = DP.E, st = { pending: ['info', tr.to === me ? 'Waiting for your answer' : 'Waiting for ' + U.teamAbbr(tr.to) + '\'s answer'], countered: ['warn', 'Countered'], declined: ['bad', 'Declined'], review: ['warn', 'Accepted · ' + (FX.st().set.tradeReview === 'vote' ? 'league vote' : 'commissioner review')], done: ['good', 'Completed'], withdrawn: ['', 'Withdrawn'], vetoed: ['bad', 'Vetoed'], failed: ['bad', 'Could not go through'], expired: ['', 'Closed: in another deal'], reversed: ['bad', 'Reversed by the commissioner'] }[tr.status] || ['', tr.status];
    var list = function (ks) { return ks.map(function (k) { var a = asset(k); return a && a.kind === 'player' ? ui.pos(a.p) + ' ' + ui.plink(a.p) + ' <span class="faint">' + esc(FX.k(a.p).ct) + ' ' + (FX.k(a.p).ct === 'MNR' ? '$0' : U.m(FX.sal(a.p), 1)) + '</span>' : '🎟️ ' + esc(label(k)); }).join('<br>'); };
    var acts = '';
    if (tr.status === 'pending' && tr.to === me) acts = '<button class="btn sm primary" type="button" data-acc="' + tr.id + '">Review &amp; accept</button> <button class="btn sm" type="button" data-dec="' + tr.id + '">Decline</button> <a class="btn sm ghost" href="' + U.hash('app-trades', null, { with: tr.from }) + '">Make a counter</a>';
    if ((tr.status === 'pending' || tr.status === 'review') && (tr.from === me || (tr.status === 'review' && tr.to === me))) acts += ' <button class="btn sm" type="button" data-wd="' + tr.id + '">' + (tr.status === 'review' ? 'Back out' : 'Withdraw') + '</button>';
    if (tr.status === 'review' && FX.shared() && FX.st().set.tradeReview === 'vote' && me && tr.from !== me && tr.to !== me) {
      var mv0 = (tr.votes || {})[me], tv = FX.tradeVotes(tr);
      acts += '<span class="small">🗳️ Your vote' + (mv0 ? ': <b>' + (mv0 === 'veto' ? 'veto' : 'let it through') + '</b>' : '') + ' </span><button class="btn sm' + (mv0 === 'ok' ? ' primary' : '') + '" type="button" data-vote="ok" data-tid="' + tr.id + '" aria-pressed="' + (mv0 === 'ok') + '">✅ Let it through</button> <button class="btn sm' + (mv0 === 'veto' ? ' primary' : '') + '" type="button" data-vote="veto" data-tid="' + tr.id + '" aria-pressed="' + (mv0 === 'veto') + '">❌ Veto</button> <span class="small faint">' + tv.veto.length + ' of ' + tv.voters.length + ' to veto so far (a majority vetoes)</span>';
    }
    return '<div class="card fxtrc"><div class="small muted">' + esc(FX.ago(tr.d)) + ' · <span class="badge ' + st[0] + '">' + st[1] + '</span>' + (tr.note && tr.status === 'pending' ? ' · ' + esc(tr.note) : tr.reply && tr.status !== 'done' ? ' · “' + esc(tr.reply) + '”' : '') + '</div>' +
      '<div class="grid g2"><div><b>' + U.teamBadge(tr.from, 'sm') + ' ' + esc(U.teamName(tr.from)) + ' gives</b><div class="small">' + list(tr.give) + '</div></div><div><b>' + U.teamBadge(tr.to, 'sm') + ' ' + esc(U.teamName(tr.to)) + ' gives</b><div class="small">' + list(tr.get) + '</div></div></div>' + (tr.status === 'pending' || tr.status === 'review' ? FX.tradeLine(tr) : '') + (acts ? '<div class="controls" style="margin:8px 0 0">' + acts + '</div>' : '') + '</div>';
  }
  function wireCards(box, me) {
    var s = FX.st(), find = function (id) { return s.trades.filter(function (x) { return x.id === id; })[0]; };
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.vote && b.dataset.tid) {
        var tv = find(b.dataset.tid); if (!tv || tv.status !== 'review') return;
        tv.votes = tv.votes || {}; tv.votes[me] = b.dataset.vote;
        FX.log('vote', me, U.teamName(me) + ' voted on the ' + U.teamAbbr(tv.from) + '–' + U.teamAbbr(tv.to) + ' trade', { priv: 1, tid: tv.id }); FX.save();
        FX.toast('Vote saved: ' + (b.dataset.vote === 'veto' ? 'veto' : 'let it through') + '. You can change it until the vote closes.'); FX.rerender(); return;
      }
      var tr = b.dataset.acc ? find(b.dataset.acc) : b.dataset.dec ? find(b.dataset.dec) : b.dataset.wd ? find(b.dataset.wd) : null; if (!tr) return;
      if (b.dataset.acc) {
        var blk = FX.tradeBlock(tr);
        if (blk) { FX.toast('Can\'t accept: ' + blk); return; }
        acceptDialog(tr, me);
        return;
      } else if (b.dataset.dec) { tr.status = 'declined'; FX.save(); FX.toast('Declined'); }
      else if (b.dataset.wd) { var wasRev = tr.status === 'review'; tr.status = 'withdrawn'; tr.reply = wasRev ? U.teamName(me) + ' backed out during review' : ''; if (wasRev) FX.post('', U.teamName(me) + ' backed out of a trade with ' + U.teamName(tr.from === me ? tr.to : tr.from) + ' during review.', 1); FX.save(); FX.toast(wasRev ? 'You backed out of the deal' : 'Offer withdrawn'); }
      FX.rerender();
    });
  }
  // accepting is a decision with cap and roster consequences: show them, then confirm
  function acceptDialog(tr, me) {
    var r = evalTrade(tr), a = r.aft[me], c0 = FX.cap(me, 0), u = r.use && r.use[me], v = r.val[me] || { net: 0 }, set = FX.st().set;
    var list = function (ks) { return ks.map(function (k) { return '<li>' + esc(label(k)) + '</li>'; }).join(''); };
    var body = ui.modal('<h2>Accept this trade?</h2><div class="grid g2"><div><b>You get</b><ul class="small">' + list(tr.from === me ? tr.get : tr.give) + '</ul></div><div><b>You give</b><ul class="small">' + list(tr.from === me ? tr.give : tr.get) + '</ul></div></div>' +
      '<ul class="list-plain small fxacc">' +
      '<li><span>Dynasty value (HQ model)</span><span class="grow"></span>' + ui.delta(v.net, 1) + '</li>' +
      (u ? '<li><span>Value to your team (window, cap, roster)</span><span class="grow"></span>' + ui.delta(u.total, 1) + '</li>' : '') +
      '<li><span>Cap space ' + DP.E.YEARS[0] + '</span><span class="grow"></span>' + U.m(c0.space, 2) + ' → <b class="' + (a.c0.space < 0 ? 'bad' : '') + '">' + U.m(a.c0.space, 2) + '</b></li>' +
      '<li><span>Cap space ' + DP.E.YEARS[1] + '</span><span class="grow"></span>' + U.m(FX.cap(me, 1).space, 1) + ' → <b class="' + (a.c1.space < 0 ? 'bad' : '') + '">' + U.m(a.c1.space, 1) + '</b></li>' +
      '<li><span>Active roster</span><span class="grow"></span>' + FX.nonMinors(me) + ' → <b class="' + (a.n > set.rosterMax ? 'warn' : '') + '">' + a.n + '</b> / ' + set.rosterMax + '</li></ul>' +
      (set.tradeReview !== 'none' ? '<p class="small muted">After you accept, the deal waits ' + set.reviewHours + ' h for ' + (set.tradeReview === 'vote' ? 'the league vote' : 'the commissioner') + '; either team can back out until then. Other open offers with these players or picks close.</p>' : '<p class="small muted">The trade goes through at once. Other open offers with these players or picks close.</p>') +
      '<div class="controls"><button class="btn primary" type="button" id="fxacc-go">Accept</button><button class="btn" type="button" id="fxacc-no">Not yet</button></div>');
    U.qs('#fxacc-no', body).addEventListener('click', function () { ui.closeModal(); });
    U.qs('#fxacc-go', body).addEventListener('click', function () {
      ui.closeModal();
      var r2 = FX.acceptTrade(tr);
      if (!r2.err && draft.with && (draft.with === tr.from || draft.with === tr.to)) draft = { with: draft.with, give: {}, get: {} };
      FX.toast(r2.err ? 'Can\'t accept: ' + r2.err : (r2.review ? 'Accepted: waiting on ' + (set.tradeReview === 'vote' ? 'the league vote' : 'commissioner review') : 'Trade completed') + (r2.expired ? ' · ' + r2.expired + ' other offer' + (r2.expired > 1 ? 's' : '') + ' closed' : ''), null, null, 5000);
      FX.rerender();
    });
  }
  function inbox(box, me) {
    var s = FX.st(), inc = s.trades.filter(function (x) { return x.to === me && x.status === 'pending'; }), out = s.trades.filter(function (x) { return x.from === me && (x.status === 'pending' || x.status === 'review'); }), rev = s.trades.filter(function (x) { return x.to === me && x.status === 'review'; });
    box.innerHTML = '<h2 class="small">Offers to you</h2>' + (inc.map(function (t) { return tradeCard(t, me); }).join('') || '<p class="muted small">None. Put players on the trading block to hear from the league.</p>') +
      '<h2 class="small" style="margin-top:14px">Your offers and deals in review</h2>' + (out.concat(rev).map(function (t) { return tradeCard(t, me); }).join('') || '<p class="muted small">None.</p>') +
      (FX.shared() && s.set.tradeReview === 'vote' ? '<h2 class="small" style="margin-top:14px">🗳️ League vote: other teams\' deals</h2>' + (s.trades.filter(function (x) { return x.status === 'review' && x.from !== me && x.to !== me; }).map(function (t) { return tradeCard(t, me); }).join('') || '<p class="muted small">No deals waiting for a vote.</p>') : '');
    wireCards(box, me);
  }
  function block(box, me) {
    var E = DP.E, s = FX.st(), ps = FX.roster(me).slice().sort(function (a, b) { return (b.DV || 0) - (a.DV || 0); });
    var sh = FX.shared();
    var h = '<div class="grid g2"><div class="card"><h2>Your trading block</h2><div class="hint">Tick players you would move. The whole league sees the block' + (sh ? ': other managers find him under “On other teams\' blocks” and send offers.' : '; AI managers who would want a player make offers.') + '</div><ul class="list-plain">' + ps.map(function (p) {
      return '<li><label class="fxtri' + (s.block[p.id] ? ' on' : '') + '" style="flex:1"><input type="checkbox" data-blk="' + esc(p.id) + '"' + (s.block[p.id] ? ' checked' : '') + '>' + ui.pos(p) + '<span class="fxtrn">' + esc(p.n) + ' <span class="faint small">' + esc(FX.k(p).ct) + ' · DV ' + U.fmt(p.DV || 0, 1) + '</span></span></label>' + (sh ? '' : '<button class="btn sm" type="button" data-shop="' + esc(p.id) + '">Ask for offers</button>') + '</li>';
    }).join('') + '</ul></div><div class="card"><h2>Offers from the league</h2><div id="fxtr-offers">' + (sh ? '<p class="muted small">Offers other managers send you land in <a href="' + U.hash('app-trades', null, { tab: 'inbox' }) + '">Offers</a>, with a notification.</p>' : '<p class="muted small">Pick “Ask for offers” on a player.</p>') + '</div></div></div>';
    h += '<div class="card" style="margin-top:14px"><h2>On other teams\' blocks</h2><div class="hint">' + (sh ? 'Players other managers have put on their trading block. Build an offer for one in the Build tab.' : 'In a real league each manager keeps a block; here the AI managers list players the HQ models say they could spare (older players on rebuilding teams, depth on contenders).') + '</div>' + (sh ? realBlocks(me) : aiBlocks(me)) + '</div>';
    box.innerHTML = h;
    U.qsa('[data-blk]', box).forEach(function (c) { c.addEventListener('change', function () { if (c.checked) s.block[c.dataset.blk] = 1; else delete s.block[c.dataset.blk]; c.closest('label').classList.toggle('on', c.checked); FX.save(); }); });
    U.qsa('[data-shop]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        var p = E.byId[b.dataset.shop], ob = U.qs('#fxtr-offers', box);
        var held = FX.tradeHeld({ id: null, give: ['p:' + p.id], get: [] });
        if (held) { ob.innerHTML = '<p class="small">' + esc(p.n) + ' is already in an accepted deal waiting for review, so no team will bid on him. Back out of that deal under <a href="' + U.hash('app-trades', null, { tab: 'inbox' }) + '">Offers</a> to shop him.</p>'; FX.toast(p.n + ' is in a deal under review'); return; }
        if (FX.tradesClosed()) { ob.innerHTML = '<p class="small">Trades are closed (the trade deadline has passed) until the offseason.</p>'; return; }
        ob.innerHTML = '<p class="muted small">Asking around for ' + esc(p.n) + '…</p>';
        setTimeout(function () {
          var offers = FX.offersFor(me, p);
          if (!offers.length) { ob.innerHTML = '<p class="muted small">No team would give real value for ' + esc(p.n) + ' right now.</p>'; FX.toast('No offers for ' + p.n + ' right now'); return; }
          ob.scrollIntoView({ block: 'nearest' });
          offers.forEach(function (o) { FX.send({ from: o.t, to: me, give: o.give, get: ['p:' + p.id], note: 'Offer for ' + p.n }); });
          FX.post('', U.teamName(me) + ' shopped ' + p.n + ': ' + offers.length + ' team' + (offers.length > 1 ? 's' : '') + ' made offers.', 1); FX.save();
          ob.innerHTML = '<p class="small"><b>' + offers.length + ' offer' + (offers.length > 1 ? 's' : '') + '</b> arrived for ' + esc(p.n) + '. They are in <a href="' + U.hash('app-trades', null, { tab: 'inbox' }) + '">Offers</a>.</p>';
          FX.toast(offers.length + ' offer' + (offers.length > 1 ? 's' : '') + ' for ' + p.n, 'View', function () { DP.go('app-trades', null, { tab: 'inbox' }); });
        }, 50);
      });
    });
  }
  // the shared league: the blocks managers set themselves
  function realBlocks(me) {
    var E = DP.E, s = FX.st(), rows = Object.keys(s.block || {}).map(function (id) { return E.byId[id]; }).filter(function (p) { var o = p && FX.owner(p); return o && o !== me; })
      .sort(function (a, b) { return (b.DV || 0) - (a.DV || 0); });
    if (!rows.length) return '<p class="muted small">Nobody has a player on the block right now.</p>';
    return '<div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th>Player</th><th class="num">Age</th><th class="num">Dynasty value</th><th>Contract</th><th></th></tr></thead><tbody>' + rows.map(function (p) {
      var t = FX.owner(p), k = FX.k(p);
      return '<tr><td>' + FX.chip(t, { short: true }) + '</td><td>' + ui.pcell(p, { pos: true }) + '</td><td class="num">' + (p.age ? Math.floor(p.age) : '') + '</td><td class="num">' + U.fmt(p.DV || 0, 1) + '</td><td class="small">' + esc(k.ct) + ' ' + U.m(FX.sal(p, 0), 2) + '</td><td><a class="btn sm" href="' + U.hash('app-trades', null, { with: t, get: p.id }) + '">Make an offer</a></td></tr>';
    }).join('') + '</tbody></table></div>';
  }
  function aiBlocks(me) {
    var E = DP.E, rows = [];
    var cont = {}; try { cont = E.contention(); } catch (e) { cont = {}; }
    E.teams.filter(function (t) { return t !== me; }).forEach(function (t) {
      var tier = (cont[t] || {}).tier, ros = FX.roster(t).filter(function (p) { return FX.slot(p) !== 'MIN' && FX.slot(p) !== 'IR'; });
      var cand = tier === 'out' ? ros.filter(function (p) { return (p.age || 0) >= 29 && (p.WAR || 0) > 0.3; }) : ros.slice().sort(function (a, b) { return (a.WAR || 0) - (b.WAR || 0); }).slice(0, 2).filter(function (p) { return (p.DV || 0) > 0.5; });
      cand.slice(0, 3).forEach(function (p) { rows.push({ t: t, p: p, tier: tier }); });
    });
    return '<div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th>Player</th><th class="num">Age</th><th class="num">Value now</th><th>Contract</th><th></th></tr></thead><tbody>' + rows.slice(0, 30).map(function (r) {
      return '<tr><td>' + FX.chip(r.t, { short: true }) + ' <span class="faint small">' + esc(E.TIER[r.tier] || '') + '</span></td><td>' + ui.pcell(r.p, { pos: true }) + '</td><td class="num">' + (r.p.age ? Math.floor(r.p.age) : '') + '</td><td class="num">' + U.fmt(r.p.WAR || 0, 1) + '</td><td>' + FX.kTxt(r.p) + '</td><td><a class="btn sm" href="' + U.hash('app-trades', null, { with: r.t, get: r.p.id }) + '">Make an offer</a></td></tr>';
    }).join('') + '</tbody></table></div>';
  }
  function hist(box, me) {
    var s = FX.st(), mineT = s.trades.filter(function (x) { return x.status === 'done' || x.status === 'declined' || x.status === 'withdrawn' || x.status === 'vetoed' || x.status === 'countered' || x.status === 'failed' || x.status === 'expired' || x.status === 'reversed'; });
    var real = (DP.league.trades || []).slice().reverse().slice(0, 15);
    box.innerHTML = '<h2 class="small">In this sandbox</h2>' + (mineT.map(function (t) { return tradeCard(t, me); }).join('') || '<p class="muted small">No trades yet.</p>') +
      '<h2 class="small" style="margin-top:14px">Real league trades</h2><ul class="list-plain small">' + real.map(function (t) {
        var by = {}; t.moves.forEach(function (m) { (by[m.to] = by[m.to] || []).push(m.label); });
        return '<li><span class="faint nowrap">' + esc(t.date) + '</span><span>' + Object.keys(by).map(function (k) { return '<b>' + esc(U.teamAbbr(k)) + '</b> gets ' + esc(by[k].join(', ')); }).join(' · ') + '</span></li>';
      }).join('') + '</ul><p class="small"><a href="#/history">Full trade history with grades in HQ →</a></p>';
    wireCards(box, me);
  }
})();
