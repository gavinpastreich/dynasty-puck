/* Dynasty Puck HQ - "Potential fantasy app replacement": trades. Build an offer (players and picks), see what it does
 * to both teams' cap and roster and what the HQ trade models think, send it; the other team's AI manager accepts,
 * counters or declines. Put players on the block to get offers. Commissioner review per the league setting. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var FX = DP.FX;
  // the offer being built (keys: 'p:<id>' or 'k:<pick key>'): what you give, what the partner gives (get) and, in a
  // three-team deal, what the third team (w2) gives (t3); dest = where each piece goes when there are three teams
  var nd = function (w) { return { with: w, give: {}, get: {}, w2: null, t3: {}, dest: {}, capTo: {}, drop: {} }; };
  var whatMsg = '';   // the result of the last "What would it take?", shown once in the deal box
  var draft = nd(null);
  var s0 = function () { return FX.st(); };
  var lcf = function (x) { x = String(x || ''); return x.charAt(0).toLowerCase() + x.slice(1); };
  // a counter starts from the offer, flipped: what they asked of you is your side, what they offered is theirs
  function counterDraft(tr) {
    var d = nd(tr.from); d.counterOf = tr.id;
    tr.get.forEach(function (k) { var a = asset(k); if (!a) return; if (a.kind === 'cap') d.capGive = a.amt; else d.give[k] = 1; });
    tr.give.forEach(function (k) { var a = asset(k); if (!a) return; if (a.kind === 'cap') d.capGet = a.amt; else d.get[k] = 1; });
    return d;
  }

  function asset(key) {
    var E = DP.E;
    if (key.indexOf('p:') === 0) { var p = E.byId[key.slice(2)]; return p ? { kind: 'player', p: p } : null; }
    if (key.indexOf('c:') === 0) { var amt = Math.round(parseFloat(key.slice(2)) * 100) / 100; return amt > 0 && amt < 1000 ? { kind: 'cap', amt: amt, cur: true } : null; }
    var pk = E.pickByKey(key.slice(2)); return pk ? { kind: 'pick', pk: pk } : null;
  }
  var ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
  // "2027 1st-round pick (SPG's)": whose pick it was is what sets its place in the draft
  FX.pickName = function (pk) { return pk.year + ' ' + (ORD[pk.round] || 'round ' + pk.round) + (ORD[pk.round] ? '-round' : '') + ' pick (' + U.teamAbbr(pk.orig) + '\'s)'; };
  // cap space in a trade: 'c:<$M>' in the giving side's list (this season only, like the real league's traded cap)
  FX.capKey = function (amt) { return 'c:' + Math.round(amt * 100) / 100; };
  var isCap = function (k) { return k.indexOf('c:') === 0; };
  FX.capName = function (amt) { return U.m(amt, 2) + ' of ' + DP.E.YEARS[0] + ' cap space'; };
  function label(key) { var a = asset(key); if (!a) return '?'; return a.kind === 'player' ? a.p.n : a.kind === 'cap' ? FX.capName(a.amt) : FX.pickName(a.pk); }
  // cap moving in a trade, by team ($M this season: + coming in, - going out)
  function capFlow(tr) {
    var o = {};
    FX.legs(tr).forEach(function (l) { var a = isCap(l.k) ? asset(l.k) : null; if (a) { o[l.f] = (o[l.f] || 0) - a.amt; o[l.t] = (o[l.t] || 0) + a.amt; } });
    return o;
  }
  FX.capFlow = capFlow;
  var addCap = function (s, cf, sign) { FX.addCap(s, cf, sign); };
  FX.assetLabel = label;
  // "SPG gives A, B · ROO gives C" (plain text)
  // one line for an open offer or a deal in review: what the HQ model has each side gaining, and the time left in review
  FX.tradeLine = function (tr) {
    var v = {}; try { v = DP.E.tradeValue(moves(tr)) || {}; } catch (e) { v = {}; }
    var side = function (t) { return U.teamAbbr(t) + ' ' + ui.delta((v[t] || { net: 0 }).net, 1); };
    var nets = FX.parties(tr).map(function (t) { return (v[t] || { net: 0 }).net; }), gap = Math.max.apply(null, nets) - Math.min.apply(null, nets);
    var fair = gap < 1 ? 'about even' : gap < 3 ? 'leans one way' : 'one-sided';
    var left = tr.status === 'review' && tr.reviewUntil ? ' · review ends in ' + FX.until(new Date(tr.reviewUntil)) : '';
    return '<div class="small fxtr-line" title="Dynasty value each team gains (HQ model, net of salary)">Dynasty value (HQ): ' + FX.parties(tr).map(side).join(' · ') + ' · ' + fair + left + '</div>';
  };
  FX.tradeSummary = function (tr) {
    if (tr.legs) return FX.parties(tr).map(function (t) { return U.teamAbbr(t) + ' gets ' + gets(tr, t).map(function (l) { return label(l.k) + ' from ' + U.teamAbbr(l.f); }).join(', '); }).join(' · ');
    return U.teamAbbr(tr.from) + ' gives ' + (tr.give || []).map(label).join(', ') + ' · ' + U.teamAbbr(tr.to) + ' gives ' + (tr.get || []).map(label).join(', ');
  };
  // what one team receives in a trade (legs), and the deal in words for the log and the board
  function gets(tr, t) { return FX.legs(tr).filter(function (l) { return l.t === t; }); }
  FX.tradeText = function (tr) {
    if (!tr.legs) return U.teamName(tr.from) + ' traded ' + tr.give.map(label).join(', ') + ' to ' + U.teamName(tr.to) + ' for ' + tr.get.map(label).join(', ');
    return FX.parties(tr).length + '-team trade: ' + FX.parties(tr).map(function (t) { return U.teamName(t) + ' gets ' + gets(tr, t).map(function (l) { return label(l.k) + ' (from ' + U.teamAbbr(l.f) + ')'; }).join(', '); }).join('; ');
  };
  function moves(tr) {
    var out = [];
    FX.legs(tr).forEach(function (l) { var a = asset(l.k); if (a) out.push({ from: l.f, to: l.t, asset: a }); });
    return out;
  }
  // the players each team drops to make room if the deal goes through: tr.drop = {team: [player ids]}, each team's own
  // choice (the proposer's when it sends the offer, the others' when they say yes); [{t, id}]
  function dropList(tr) {
    var out = [], d = tr && tr.drop;
    if (!d || typeof d !== 'object') return out;
    Object.keys(d).forEach(function (t) { (Array.isArray(d[t]) ? d[t] : []).forEach(function (id) { out.push({ t: t, id: String(id) }); }); });
    return out;
  }
  FX.dropList = dropList;
  // a player promised in a deal under review (traded in it, or dropped to make room for it): '' or "in the SPG–ROO
  // trade under review". He can't be dropped, or dropped for an add or a claim, until that deal is settled
  FX.promised = function (id) {
    id = String(id); var hit = null;
    FX.st().trades.forEach(function (x) { if (!hit && x.status === 'review' && (FX.tradeKeys(x).indexOf('p:' + id) >= 0 || dropList(x).some(function (d) { return d.id === id; }))) hit = x; });
    return hit ? 'in the ' + FX.parties(hit).map(U.teamAbbr).join('–') + ' trade under review' : '';
  };
  // take back an offer I sent, or back out of a deal I accepted (until it goes through): '' or why not
  FX.withdraw = function (tr, me) {
    if (!tr || !(tr.status === 'pending' || tr.status === 'review')) return 'That deal is no longer open';
    if (FX.parties(tr).indexOf(me) < 0) return 'That deal isn\'t yours';
    var wasRev = tr.status === 'review', out = wasRev || tr.from !== me;
    if (!wasRev && tr.from !== me && !(tr.acc || {})[me]) return 'That offer is waiting for your answer: decline it instead';
    tr.status = 'withdrawn'; tr.wdBy = me; tr.reply = out ? U.teamName(me) + ' backed out' + (wasRev ? ' during review' : '') : '';
    if (wasRev) FX.post('', U.teamName(me) + ' backed out of a trade with ' + FX.partyNames(tr, me) + ' during review.', 1);
    FX.save(); return '';
  };
  // "ROO drops A, B · SPG drops C" ('' if none)
  FX.dropText = function (tr) {
    var by = {}; dropList(tr).forEach(function (x) { var p = DP.E.byId[x.id]; (by[x.t] = by[x.t] || []).push(p ? p.n : 'a player'); });
    return Object.keys(by).map(function (t) { return U.teamAbbr(t) + ' drops ' + by[t].join(', '); }).join(' · ');
  };
  // how many players a team must drop for the deal to leave its active roster within the limit (0 = none): a team
  // already over the limit may stay there, but not go further over
  FX.dropNeed = function (tr, t, aft) {
    var a = (aft || after(tr))[t]; if (!a) return 0;
    return Math.max(0, a.n - Math.max(FX.st().set.rosterMax, FX.nonMinors(t)));
  };
  // a team's players it could drop to make room: on its active roster and not in the deal; cheapest to lose first
  // (FX.dropCost: this season's value, the years ahead and any dead cap; the same order as the Add dialog's)
  FX.dropCands = function (tr, t) {
    var keys = FX.tradeKeys(tr);
    return FX.roster(t).filter(function (p) { var sl = FX.slot(p); return sl !== 'MIN' && sl !== 'IR' && keys.indexOf('p:' + p.id) < 0 && !FX.promised(p.id); })
      .map(function (p) { return { p: p, dead: FX.deadOf(p), v: FX.dropCost(p) }; })
      .sort(function (a, b) { return a.v - b.v || (a.p.DV || 0) - (b.p.DV || 0); });
  };
  // both teams' cap and roster after the trade (this season and next)
  function after(tr) {
    var s = FX.st(), saveOwn = {}, saveSlot = {}, res = {};
    var mv = function (k, to) { if (k.indexOf('p:') !== 0) return; var id = k.slice(2), p = DP.E.byId[id]; saveOwn[id] = Object.prototype.hasOwnProperty.call(s.own, id) ? s.own[id] : undefined; saveSlot[id] = s.slot[id]; s.own[id] = to; s.slot[id] = landing(p, to); };
    FX.legs(tr).forEach(function (l) { mv(l.k, l.t); });
    // the players a team drops to make room if the deal goes through: off its roster, their dead cap on its books
    var deadAdd = [];
    dropList(tr).forEach(function (x) {
      var p = DP.E.byId[x.id]; if (!p || Object.prototype.hasOwnProperty.call(saveOwn, x.id) || FX.owner(p) !== x.t) return;
      var dd = FX.deadOf(p);
      saveOwn[x.id] = Object.prototype.hasOwnProperty.call(s.own, x.id) ? s.own[x.id] : undefined; saveSlot[x.id] = s.slot[x.id]; s.own[x.id] = null; delete s.slot[x.id];
      if (dd.some(function (v) { return v > 0; })) { s.dead = s.dead || {}; deadAdd.push({ t: x.t, made: !s.dead[x.t] }); (s.dead[x.t] = s.dead[x.t] || []).push({ n: p.n, amt: dd }); }
    });
    var cf = capFlow(tr), hadX = Object.prototype.hasOwnProperty.call(s, 'capX'), saveX = hadX ? Object.assign({}, s.capX) : null;
    if (Object.keys(cf).length) addCap(s, cf, 1);
    FX._idx = null;
    FX.parties(tr).forEach(function (t) { res[t] = { c0: FX.cap(t, 0), c1: FX.cap(t, 1), n: FX.nonMinors(t), over: FX.lineupOver(t) }; });
    Object.keys(saveOwn).forEach(function (id) { if (saveOwn[id] === undefined) delete s.own[id]; else s.own[id] = saveOwn[id]; if (saveSlot[id] === undefined) delete s.slot[id]; else s.slot[id] = saveSlot[id]; });
    deadAdd.reverse().forEach(function (x) { s.dead[x.t].pop(); if (x.made) delete s.dead[x.t]; });
    if (Object.keys(cf).length) { if (hadX) s.capX = saveX; else delete s.capX; }
    FX._idx = null;
    return res;
  }
  // where an incoming player goes: the bench if there's room, the minors for MNR prospects, else the bench (flagged)
  // a person's team after a trade: each player who came in takes a starting slot left open that he can play (the
  // slots of the players who went the other way), best first, else the bench; a starting slot still open (more went
  // out than came in) takes the best healthy bench player who can play it, on the team whose app makes the trade (only
  // its own lineup is its to change in a shared league). Players piled up on the bench over its limit, starting slots
  // left empty: eighth usability test.
  function settle(t, tr, rev) {
    var s = FX.st(), L = s.set.lineup || {}, E = DP.E, wk = FX.week(), wi = wk.lock !== null ? wk.lock : Math.max(0, wk.cur);
    var n = function (sl) { return FX.inSlot(t, sl).length; }, val = function (p) { return (E.weeklyValue && E.weeklyValue(p, wi)) || 0; };
    var inc = FX.legs(tr).filter(function (l) { return l.t === t && l.k.indexOf('p:') === 0; }).map(function (l) { return E.byId[l.k.slice(2)]; })
      .filter(function (p) { return p && s.slot[p.id] === 'BN'; }).sort(function (a, b) { return val(b) - val(a); });
    inc.forEach(function (p) { var sl = ['G', 'D', 'F'].filter(function (x) { return L[x] !== undefined && n(x) < L[x] && !FX.canSlot(p, x); })[0]; if (sl) s.slot[p.id] = sl; });
    if (t !== FX.me()) return;
    ['G', 'D', 'F'].forEach(function (sl) {
      while (L[sl] !== undefined && n(sl) < L[sl]) {
        var up = FX.inSlot(t, 'BN').filter(function (q) { return !FX.canSlot(q, sl) && !(q.inj && /IR|O/.test(q.inj[0] || '')); }).sort(function (a, b) { return val(b) - val(a); })[0];
        if (!up) break;
        if (!rev.ps.some(function (x) { return x.id === up.id; })) rev.ps.push({ id: up.id, b: FX.pState(up.id) });
        s.slot[up.id] = sl;
      }
    });
  }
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
      var vs = FX.st().set, vv = tr.votes || {}, others = DP.E.teams.filter(function (t) { return !FX.tradeIn(tr, t); });
      var vt = others.filter(function (t) { return vv[t] === 'veto'; });
      return { voters: others, veto: vt, ok: others.filter(function (t) { return vv[t] === 'ok'; }), lop: 0, real: true, pass: vt.length * 2 <= others.length, decided: vt.length * 2 > others.length };
    }
    var E = DP.E, val = E.tradeValue(moves(tr)), tot = 0;
    FX.tradeKeys(tr).forEach(function (k) { var a = asset(k); if (a) tot += Math.max(0, E.assetValue(a)); });
    // how lopsided: the biggest winner's gain (two teams: the same as the loser's loss) against all that changes hands
    var gap = Math.max.apply(null, FX.parties(tr).map(function (t) { return Math.abs((val[t] || { net: 0 }).net); })), lop = gap / Math.max(1, tot);
    var voters = E.teams.filter(function (t) { return !FX.tradeIn(tr, t); }), veto = [];
    voters.forEach(function (t) { var h = 0; for (var i = 0; i < (t + tr.id).length; i++) h = (h * 31 + (t + tr.id).charCodeAt(i)) >>> 0; if (lop > 0.3 + ((h % 1000) / 1000 - 0.5) * 0.16) veto.push(t); });
    return { voters: voters, veto: veto, lop: lop, pass: veto.length * 2 <= voters.length };
  };
  // the AI manager's answer: accept when the deal helps its team (HQ "use value": its contention window, cap and
  // roster), counter by asking for one more asset when it is close, decline otherwise
  function aiAnswer(tr, t, noCtr) {
    t = t || tr.to;
    // over the roster limit after the deal: it drops its least valuable players who aren't in it (as a person would
    // pick when saying yes), and judges the deal with them gone
    var dr = null;
    if (!(tr.drop || {})[t]) {
      var need = FX.dropNeed(tr, t);
      if (need > 0) { dr = FX.dropCands(tr, t).slice(0, need).map(function (x) { return x.p.id; }); if (dr.length < need) dr = null; else { var d2 = Object.assign({}, tr.drop || {}); d2[t] = dr; tr = Object.assign({}, tr, { drop: d2 }); } }
    }
    var r0 = aiJudge(tr, t, noCtr);
    if (dr && r0.a === 'accept') r0.drop = dr;
    return r0;
  }
  function aiJudge(tr, t, noCtr) {
    var E = DP.E, ev = evalTrade(tr), u = ev.use && ev.use[t] ? ev.use[t].total : (ev.val[t] || { net: 0 }).net;
    var mkt = (ev.val[t] || { net: 0 }).net, blk = FX.tradeBlock(tr, t);
    if (blk) return { a: 'decline', blocked: 1, why: 'It can\'t go through: ' + blk + '.' };
    // the AI won't take on a roster it can't fit into a lineup (too many at one position for the bench)
    if (ev.aft[t].over > FX.lineupOver(t)) return { a: 'decline', why: 'We couldn\'t fit everyone into a lineup after that: more players at one position than its slots and our bench can hold. Keep the positions even.' };
    if (u > 0.05 && mkt > -1.5) return { a: 'accept', why: 'Works for us.', u: u, m: mkt };
    if (u > -1.2 && !tr.legs && !noCtr) {
      // ask for the cheapest extra piece that makes the deal pass our own rule (checked with this same answer), never
      // more than a modest add: worth at least the dynasty-value shortfall, at most about the size of the gap
      var short = Math.max(0, -1.5 - mkt), cap = Math.max(2, -u * 3 + 1, short * 1.5 + 0.5), tried = 0;
      var mine = FX.roster(tr.from).filter(function (p) { return tr.give.indexOf('p:' + p.id) < 0 && FX.slot(p) !== 'IR'; }).map(function (p) { return 'p:' + p.id; })
        .concat(FX.picksOf(tr.from).map(function (pk) { return 'k:' + E.pickKey(pk); }).filter(function (k) { return tr.give.indexOf(k) < 0; }));
      var cands = mine.map(function (k) { var a = asset(k); return a ? { k: k, v: E.assetValue(a) } : null; })
        .filter(function (x) { return x && x.v > 0.05 && x.v >= short - 0.05 && x.v >= -u * 0.5 && x.v < cap; }).sort(function (a, b) { return a.v - b.v; });
      for (var ci = 0; ci < cands.length && tried < 25; ci++) {
        var t2 = { from: tr.from, to: tr.to, give: tr.give.concat([cands[ci].k]), get: tr.get };
        if (tr.drop && tr.drop[tr.from]) { t2.drop = {}; t2.drop[tr.from] = tr.drop[tr.from]; }
        if (FX.tradeBlock(t2)) continue;
        tried++;
        if (aiAnswer(t2, t, true).a === 'accept') return { a: 'counter', add: cands[ci].k, why: 'Close. Add ' + label(cands[ci].k) + ' and we have a deal.', u: u, m: mkt };
      }
    }
    // say which test failed: what the deal does for the team now (use value) or what it gives up long term (dynasty value)
    var why = u > 0.05 ? 'It helps us now, but we\'d give up ' + U.fmt(-mkt, 1) + ' in dynasty value: too much for the long run.'
      : u < -2 ? 'Not even close for us: it doesn\'t fit our team (' + U.fmt(u, 1) + ' for our window, cap and roster).' : 'Not enough for us right now (' + U.fmt(Math.abs(u) < 0.05 ? 0 : u, 1) + ' for our window, cap and roster).';
    return { a: 'decline', why: why, u: u, m: mkt };
  }
  // the AI's rule, in words, for the builder's "read" line
  function readWhy(ai) {
    var u = ai.u, m = ai.m;
    if (u === undefined) return '';
    // only the part of the rule that decided this answer (the whole rule read as if it contradicted a "yes")
    var nums = 'Value to them ' + U.sgn(Math.abs(u) < 0.05 ? 0 : u, 1) + ' (their window, cap and roster), dynasty value ' + U.sgn(Math.abs(m) < 0.05 ? 0 : m, 1) + '. ';
    return ' <span class="faint">' + FX.sb('', 'The model\'s guess, not the manager\'s answer: ') + nums + (ai.a === 'accept' ? FX.sb('AI managers say yes', 'The model reads it as a yes') + ' when the value to them is above 0 and they give up no more than 1.5 in dynasty value: this passes both.'
      : ai.a === 'counter' ? FX.sb('A little short of their rule (value above 0, no more than 1.5 dynasty value given up): they ask for one more piece.', 'A little short of the model\'s yes (value to them above 0, no more than 1.5 dynasty value given up): it would want one more piece.')
      : FX.sb('AI managers say yes only', 'The model reads a yes only') + ' when the value to them is above 0 and they give up no more than 1.5 in dynasty value.') + '</span>';
  }
  // what in a trade is no longer where the offer found it (a player dropped or traded since, a pick moved): '' if none
  FX.tradeStale = function (tr) {
    var bad = [];
    var chk = function (k, from) {
      if (isCap(k)) { if (!asset(k)) bad.push('the cap amount isn\'t a valid number'); return; }
      if (k.indexOf('p:') === 0) { var p = DP.E.byId[k.slice(2)]; if (!p || FX.owner(p) !== from) bad.push((p ? p.n : 'a player') + ' is no longer on ' + U.teamName(from)); }
      else { var pk = DP.E.pickByKey(k.slice(2)); if (!pk || FX.pickOwner(pk) !== from) bad.push((pk ? FX.pickName(pk) : 'a pick') + ' no longer belongs to ' + U.teamName(from)); else if (FX.pickUsed(pk)) bad.push(FX.pickName(pk) + ' was already used in the draft'); }
    };
    var keys = FX.tradeKeys(tr), P = FX.parties(tr);
    // every player, pick and cap amount moves between the teams in the deal (a hand-made offer could take one from a
    // team that was never asked: the rules audit of December 2026)
    if (FX.legs(tr).some(function (l) { return P.indexOf(l.f) < 0 || P.indexOf(l.t) < 0 || l.f === l.t; })) bad.push('everything in a trade moves between the teams in it');
    FX.legs(tr).forEach(function (l) { chk(l.k, l.f); });
    dropList(tr).forEach(function (x) {
      var p = DP.E.byId[x.id];
      if (P.indexOf(x.t) < 0) bad.push('only the teams in the deal can drop players with it');
      else if (!p || FX.owner(p) !== x.t) bad.push((p ? p.n : 'a player') + ' (to be dropped) is no longer on ' + U.teamName(x.t));
      else if (keys.indexOf('p:' + x.id) >= 0) bad.push(p.n + ' is in the deal, so ' + U.teamName(x.t) + ' can\'t also drop him');
    });
    return bad.join('; ');
  };
  // a player or pick in this offer that is already in another accepted deal waiting for review ('' if none): the same
  // asset can't be promised to two teams
  FX.tradeHeld = function (tr) {
    var keys = FX.tradeKeys(tr), out = [];
    FX.st().trades.forEach(function (x) {
      if (x === tr || x.id === tr.id || x.status !== 'review') return;
      FX.tradeKeys(x).forEach(function (k) { if (!isCap(k) && keys.indexOf(k) >= 0 && out.indexOf(k) < 0) out.push(k); });
    });
    return out.length ? out.map(label).join(', ') + (out.length > 1 ? ' are' : ' is') + ' already in an accepted deal waiting for review' : '';
  };
  // once a deal is accepted (or completes), every other open offer with one of its players or picks is closed
  function expireClashes(tr) {
    var keys = FX.tradeKeys(tr), n = 0;
    FX.st().trades.forEach(function (x) {
      if (x === tr || x.status !== 'pending') return;
      var hit = FX.tradeKeys(x).filter(function (k) { return !isCap(k) && keys.indexOf(k) >= 0; });
      if (hit.length) { x.status = 'expired'; x.reply = hit.map(label).join(', ') + ' went in another deal (' + FX.parties(tr).map(U.teamAbbr).join('–') + ')'; n++; }
    });
    return n;
  }
  FX.expireClashes = expireClashes;
  FX.acceptTrade = function (tr) {
    var s = FX.st(), blk = FX.tradeBlock(tr, true);
    if (blk) return { err: blk };
    var n = expireClashes(tr);
    if (s.set.tradeReview === 'commish' || s.set.tradeReview === 'vote') { tr.status = 'review'; tr.reviewUntil = new Date(Date.now() + s.set.reviewHours * 3600e3).toISOString(); FX.save(); return { review: true, expired: n }; }
    var er = FX.execTrade(tr); return er ? { err: er } : { done: true, expired: n };
  };
  // can this trade happen now? '' or why not: the trade deadline, everything still where the offer found it, and both
  // teams' cap this season and active roster after the deal (a team may not end up over the cap or the roster limit,
  // or further over them than it already is). Checked when an offer is built, sent, answered, accepted and executed.
  // now: true checks every team's roster limit (the deal is being accepted or carried out); a team name checks that
  // team too; otherwise a team that hasn't said yes yet isn't held to it: it picks who to drop when it says yes
  FX.tradeBlock = function (tr, now) {
    if (FX.tradesClosed()) return 'trades are closed: the deadline (' + (FX.deadlineText() || '') + ') has passed';
    var stale = FX.tradeStale(tr); if (stale) return stale;
    var held = FX.tradeHeld(tr); if (held) return held;
    var L = FX.legs(tr), P = FX.parties(tr), caps = L.filter(function (l) { return isCap(l.k); }), seen = {};
    if (caps.length && DP.E.lockWeek() === null) return 'cap space can only be traded during the season: traded cap counts for this season only, and its last lineup lock has passed';
    if (caps.some(function (l) { var p = l.f + '>' + l.t; if (seen[p]) return true; seen[p] = 1; return false; })) return 'put each team\'s cap space in one amount';
    seen = {};
    if (L.some(function (l) { if (isCap(l.k)) return false; if (seen[l.k]) return true; seen[l.k] = 1; return false; })) return 'the same player or pick is in the deal twice';
    if (P.length > 3) return 'a trade can have at most three teams here';
    var idle = P.filter(function (t) { return !L.some(function (l) { return l.f === t || l.t === t; }); });
    if (idle.length) return idle.map(U.teamName).join(' and ') + ' would neither give nor get anything';
    var a = after(tr), set = FX.st().set, why = [], fx = {};
    capFix(tr, a).forEach(function (f) { fx[f.t] = f; });
    P.forEach(function (t) {
      var n0 = FX.nonMinors(t), n1 = a[t].n, f = fx[t];
      // a team sending cap space it doesn't have can send less; otherwise another team in the deal with the room
      // after it could cover the gap with cap space (this season only)
      if (f) why.push(U.teamName(t) + ' would be over the cap by ' + U.m(f.over, 2) + (f.out > 0 ? ' (it sends ' + U.m(f.out, 2) + ' of cap space in this deal and can send at most ' + U.m(f.max, 2) + ')' : f.o ? ' (' + U.teamName(f.o) + ' could send ' + U.m(f.amt, 2) + ' of cap space with the deal to cover it)' : ''));
      var later = now !== true && t !== now && t !== tr.from && (!tr.status || tr.status === 'pending') && !(tr.acc || {})[t];
      if (n1 > set.rosterMax && n1 > n0 && !later) why.push(U.teamName(t) + ' would have ' + n1 + ' players on the active roster (max ' + set.rosterMax + '): ' + (t === FX.me() || !FX.me() ? 'pick a player to drop if it goes through, or add one going the other way' : 'it has to drop a player to make room'));
    });
    // a deal's drops only make room: no team drops more players than the deal makes it need to
    var dl = tr.drop && typeof tr.drop === 'object' ? tr.drop : {};
    Object.keys(dl).forEach(function (t) {
      var ids = Array.isArray(dl[t]) ? dl[t] : []; if (!ids.length || P.indexOf(t) < 0) return;
      var d2 = Object.assign({}, dl); delete d2[t];
      var nd = FX.dropNeed(Object.assign({}, tr, { drop: d2 }), t), x = ids.length - nd;
      if (x > 0) why.push(U.teamName(t) + ' picked ' + ids.length + ' player' + (ids.length > 1 ? 's' : '') + ' to drop but ' + (nd ? 'needs only ' + nd : 'has room without a drop') + ' (untick ' + (x > 1 ? x : 'one') + ')');
    });
    return why.join('; ');
  };
  // the deal's cap problems this season: [{t, over, amt, out, max, o}] for each team it leaves over the cap (or further
  // over than before): amt = the smallest change that fixes it; out = cap space t itself sends (max = the most it can
  // send); o = another team in the deal with room after it to send amt (none when t sends cap itself or the season's
  // last lock has passed)
  function capFix(tr, a) {
    var P = FX.parties(tr), L = FX.legs(tr), res = [];
    P.forEach(function (t) {
      var c0 = FX.cap(t, 0).space, c1 = a[t].c0.space;
      if (!(c1 < 0 && c1 < c0 - 1e-9)) return;
      var amt = Math.ceil((Math.min(0, c0) - c1) * 100 - 1e-6) / 100;
      var out = L.filter(function (l) { return isCap(l.k) && l.f === t; }).reduce(function (x, l) { var as = asset(l.k); return x + (as ? as.amt : 0); }, 0);
      var o = out > 0 || DP.E.lockWeek() === null ? null : P.filter(function (x) { return x !== t && a[x].c0.space >= amt - 1e-9; })[0] || null;
      res.push({ t: t, over: -c1, amt: amt, out: out, max: Math.max(0, Math.floor((out - amt) * 100 + 1e-6) / 100), o: o });
    });
    return res;
  }
  FX.capFix = function (tr) { return capFix(tr, after(tr)); };
  FX.execTrade = function (tr) {
    var s = FX.st();
    var stale = FX.tradeBlock(tr, true);
    if (stale) {
      tr.status = 'failed'; tr.reply = 'Could not go through: ' + stale + '.';
      FX.post('', 'A trade between ' + FX.partyNames(tr) + ' could not go through: ' + stale + '.', 1);
      FX.save();
      return stale;
    }
    s.pk = s.pk || {};
    var rev = { ps: [], pk: [], tr: tr.id }, cf = capFlow(tr);
    var mv = function (k, to) {
      if (isCap(k)) return;   // cap moves below, all at once
      if (k.indexOf('p:') === 0) { var id = k.slice(2), p = DP.E.byId[id]; rev.ps.push({ id: id, b: FX.pState(id) }); s.own[id] = to; s.slot[id] = landing(p, to); delete s.block[id]; }
      else { var key = k.slice(2), pk = DP.E.pickByKey(key); rev.pk.push({ key: key, b: s.pk[key], pk: pk ? { year: pk.year, round: pk.round, orig: pk.orig } : null }); if (pk) FX.setPickOwner(pk, to); else s.pk[key] = to; }
    };
    FX.legs(tr).forEach(function (l) { mv(l.k, l.t); });
    if (Object.keys(cf).length) { addCap(s, cf, 1); rev.cap = cf; }   // reversed by taking the same flow back out
    // the players dropped to make room: part of the trade (its log line and its undo), each on waivers as usual
    var dtx = [];
    FX._idx = null;
    dropList(tr).forEach(function (x) {
      var p = DP.E.byId[x.id]; if (!p || FX.owner(p) !== x.t) return;
      var o = {}; if (FX.drop(p, 'to make room in a trade', o)) return;
      rev.ps = rev.ps.concat(o.ps); if (o.dead.length) rev.dead = (rev.dead || []).concat(o.dead); dtx.push(o.txt);
    });
    // the computer-run teams reset their lineup around the new players (a 2-for-1 would otherwise leave a fourth
    // player on a three-slot bench); a person's team keeps its lineup, with the players who came in placed in it
    var wk = FX.week(), me = FX.me();
    FX._idx = null;   // the roster index is rebuilt on save; the lineup reset below needs the new rosters now
    FX.parties(tr).forEach(function (t) { if (FX.ai(t) && FX.optimize) FX.optimize(t, wk.lock !== null ? wk.lock : wk.cur); else settle(t, tr, rev); });
    tr.status = 'done'; tr.done = new Date().toISOString();
    expireClashes(tr);
    rev.ps.forEach(function (x) { x.a = FX.pState(x.id); }); rev.pk.forEach(function (x) { x.a = s.pk[x.key]; });
    var txt = FX.tradeText(tr) + (dtx.length ? '. To make room: ' + dtx.join('; ') : '');
    FX.log('trade', FX.parties(tr).slice(), txt, { rev: rev, tid: tr.id });
    FX.post('', '🔁 Trade: ' + txt + '.', 1);
    FX.save();
    return '';
  };
  FX.send = function (tr) {
    var s = FX.st();
    // unique even when several offers go out in the same millisecond ("Ask for offers" sends three or four at once)
    FX._tseq = (FX._tseq || 0) + 1;
    tr.id = 'T' + Date.now().toString(36) + FX._tseq.toString(36) + Math.floor(Math.random() * 46656).toString(36); tr.d = new Date().toISOString(); tr.status = 'pending'; tr.atS = 'pending';
    s.trades.unshift(tr); FX.save();
    return tr;
  };
  // the AI answers trades sent to its team (a short "thinking" pause in the page)
  FX.answer = function (tr) {
    if (tr.legs) return answerMulti(tr);
    var r = aiAnswer(tr), s = FX.st();
    tr.reply = r.why;
    if (r.a === 'accept') {
      if (r.drop) { tr.drop = Object.assign({}, tr.drop || {}); tr.drop[tr.to] = r.drop; }
      var ac = FX.acceptTrade(tr);
      if (ac.err) { if (r.drop) delete tr.drop[tr.to]; r = { a: 'decline', why: 'It can\'t go through: ' + ac.err + '.' }; tr.reply = r.why; tr.status = 'declined'; }
      else r.expired = ac.expired;
    } else if (r.a === 'counter') {
      tr.status = 'countered';
      var c = { from: tr.to, to: tr.from, give: tr.get.slice(), get: tr.give.concat([r.add]), note: r.why, counterOf: tr.id };
      var cn = FX.dropNeed(c, tr.to), cc = cn > 0 ? FX.dropCands(c, tr.to).slice(0, cn) : [];
      if (cn > 0 && cc.length === cn) { c.drop = {}; c.drop[tr.to] = cc.map(function (x) { return x.p.id; }); }
      FX.send(c);
    } else tr.status = 'declined';
    FX.save();
    return r;
  };
  // a three-team offer: every computer-run team in it answers; one no ends it, and when all have said yes it is accepted
  function answerMulti(tr) {
    var todo = FX.parties(tr).filter(function (t) { return t !== tr.from && !(tr.acc || {})[t] && FX.ai(t); }), r = null;
    tr.acc = tr.acc || {};
    for (var i = 0; i < todo.length && !r; i++) {
      var x = aiAnswer(tr, todo[i]);
      if (x.a === 'accept') { tr.acc[todo[i]] = 1; if (x.drop) { tr.drop = Object.assign({}, tr.drop || {}); tr.drop[todo[i]] = x.drop; } } else r = { a: 'decline', why: U.teamAbbr(todo[i]) + ': ' + x.why, who: todo[i] };
    }
    if (r) { tr.status = 'declined'; tr.reply = r.why; FX.save(); return r; }
    if (FX.parties(tr).some(function (t) { return FX.tradeAwaits(tr, t); })) { FX.save(); return { a: 'wait', why: '' }; }   // a person still has to answer
    r = { a: 'accept', why: 'Works for all of us.' }; tr.reply = r.why;
    var ac = FX.acceptTrade(tr);
    if (ac.err) { r = { a: 'decline', why: 'It can\'t go through: ' + ac.err + '.' }; tr.reply = r.why; tr.status = 'declined'; } else r.expired = ac.expired;
    FX.save();
    return r;
  }
  FX.aiRead = function (tr, t) { return aiAnswer(tr, t); };
  // "What would it take?": the cheapest package of yours (by HQ dynasty value) that the other team's AI manager says
  // yes to for what you ticked on their side, keeping what you already ticked on yours: one, two or three players or
  // picks, within the cap and roster rules. Pieces worth too little to close the value gap are skipped up front.
  // get and give0 can hold cap space ('c:' keys), which counts like any other piece. Returns {give, v, tries} or null.
  // A deal they would already take comes back unchanged with ok: 1.
  FX.whatItTakes = function (me, w, get, give0) {
    var E = DP.E, base = (give0 || []).slice(), val = function (k) { var a = asset(k); return a ? E.assetValue(a) : 0; };
    var need = get.reduce(function (x, k) { return x + val(k); }, 0) - base.reduce(function (x, k) { return x + val(k); }, 0) - 2;
    var cand = FX.roster(me).filter(function (p) { return FX.slot(p) !== 'IR' && base.indexOf('p:' + p.id) < 0; }).map(function (p) { return { k: 'p:' + p.id, v: E.assetValue({ kind: 'player', p: p }) }; })
      .concat(FX.picksOf(me).filter(function (pk) { return !FX.pickUsed(pk); }).map(function (pk) { return { k: 'k:' + E.pickKey(pk), v: E.pickValue(pk) }; }))
      .filter(function (x) { return x.v > 0.05 && base.indexOf(x.k) < 0 && !FX.tradeHeld({ id: null, give: [x.k], get: [] }); })
      .sort(function (a, b) { return a.v - b.v; });
    var tries = 0, LIM = 700;
    var test = function (ks) { tries++; var tr = { from: me, to: w, give: base.concat(ks), get: get }; return !FX.tradeBlock(tr) && aiAnswer(tr, w).a === 'accept'; };
    if (base.length && test([])) return { give: base, v: 0, tries: tries, ok: 1 };
    var combos = cand.map(function (x) { return { ks: [x.k], v: x.v }; }), i, j, l;
    for (i = 0; i < cand.length; i++) for (j = i + 1; j < cand.length; j++) combos.push({ ks: [cand[i].k, cand[j].k], v: cand[i].v + cand[j].v });
    var top = cand.slice(-18);
    for (i = 0; i < top.length; i++) for (j = i + 1; j < top.length; j++) for (l = j + 1; l < top.length; l++) combos.push({ ks: [top[i].k, top[j].k, top[l].k], v: top[i].v + top[j].v + top[l].v });
    combos = combos.filter(function (c) { return c.v >= need; }).sort(function (a, b) { return a.v - b.v || a.ks.length - b.ks.length; });
    for (i = 0; i < combos.length && tries < LIM; i++) if (test(combos[i].ks)) return { give: base.concat(combos[i].ks), v: combos[i].v, tries: tries };
    return null;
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

  // AI managers knock: now and then (the "AI trade offers" setting; at most one every 20-48 hours, timed on this
  // device) an AI team sends an unsolicited offer for one of your players it would use, built like "Ask for
  // offers". Sandbox only: in a shared league people make their own offers. Returns the offer, or null.
  var KNOCK = 'fxaiknock';
  FX.aiKnock = function (force) {
    var E = DP.E, s = FX.st(), me = FX.me();
    if (!me || FX.shared() || s.set.aiTrades === false || FX.tradesClosed() || E.lockWeek() === null) return null;
    var now = Date.now(), nx = 0; try { nx = +U.store.get(KNOCK, 0) || 0; } catch (e) { /* storage off */ }
    var later = function (h0, h1) { try { U.store.set(KNOCK, now + (h0 + Math.random() * (h1 - h0)) * 36e5); } catch (e) { /* storage off */ } };
    if (!force && !nx) { later(6, 30); return null; }   // a first visit starts the timer: no offer the moment you arrive
    if (!force && now < nx) return null;
    later(20, 48);
    // two unanswered AI offers already waiting: the league waits for you
    if (s.trades.filter(function (x) { return x.status === 'pending' && x.to === me && x.knock; }).length >= 2) return null;
    var held = function (p) { return !!FX.tradeHeld({ id: null, give: ['p:' + p.id], get: [] }); };
    var ps = FX.roster(me).filter(function (p) { return (p.DV || 0) > 0.5 && !held(p); }).sort(function (a, b) { return (b.DV || 0) - (a.DV || 0); });
    // players on your block first, then a shuffle of your top 20
    var blk = ps.filter(function (p) { return s.block[p.id]; }), top = ps.filter(function (p) { return !s.block[p.id]; }).slice(0, 20);
    for (var i = top.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = top[i]; top[i] = top[j]; top[j] = x; }
    var tries = blk.concat(top).slice(0, 6);
    for (var k = 0; k < tries.length; k++) {
      var p = tries[k], offers = FX.offersFor(me, p);
      if (!offers.length) continue;
      var o = offers[Math.floor(Math.random() * Math.min(2, offers.length))];
      var t = FX.send({ from: o.t, to: me, give: o.give, get: ['p:' + p.id], note: U.teamAbbr(o.t) + ' came to you about ' + p.n, knock: 1 });
      return t;
    }
    return null;
  };

  DP.pages['app-trades'] = {
    title: 'Trades · app prototype',
    render: function (el, hsh) {
      var E = DP.E, me = FX.me(), s = FX.st();
      if (!me) return FX.needMe(el, '🔁 Trades', 'Pick your team to build and answer trades.');
      var q = hsh.q;
      // ?with= picks the partner; ?get= ("Make an offer") ticks that player, also on an offer already being built with
      // that team. The get is dropped from the address once used, so unticking it sticks.
      if (q.with && E.rosters[q.with]) {
        if (draft.with !== q.with) draft = nd(q.with);
        if (q.get && E.byId[q.get]) { draft.get['p:' + q.get] = 1; draft.pin = 'p:' + q.get; try { history.replaceState(history.state, '', U.hash('app-trades', null, { with: q.with })); } catch (e) {} }   // keep the state: it numbers the history entries (app.js)
      }
      if (!draft.with || draft.with === me) draft = nd(E.teams.filter(function (t) { return t !== me; })[0]);
      var inc = s.trades.filter(function (x) { return FX.tradeAwaits(x, me); });
      // the Trades button opens on Offers when one is waiting for you (twelfth usability test: it opened the builder)
      var tab = q.tab || (inc.length && !q.with && !q.get ? 'inbox' : 'build');
      // the address keeps the tab it opened on, so an offer arriving while you build doesn't switch the page under you
      if (!q.tab) { try { var q2 = U.parseHash().q || {}; q2.tab = tab; history.replaceState(history.state, '', U.hash('app-trades', null, q2)); } catch (e) { /* no history API */ } }   // the address as it is now (a ?get= already used is gone)
      var dl = FX.deadlineDate();
      var dlTxt = dl ? (FX.tradesClosed() ? '<div class="callout warn small">⏰ The trade deadline (' + esc(FX.deadlineText()) + ') has passed: trades are closed until the offseason.</div>' : dl > E.now() ? '<p class="small">⏰ Trade deadline: <b>' + esc(FX.deadlineText()) + '</b> (' + FX.until(dl) + ' left). After it, the hometown discount goes to the team holding a player.</p>' : '') : '';
      var h = FX.head('🔁 Trades', 'Build a trade with players, picks and cap space, with one or two other teams. Before you send it you see what it does to both teams\' cap and roster and what the HQ models think of it; ' + FX.sb('the other team\'s AI manager then accepts, counters or declines.', 'the other manager then accepts, counters or declines.') + ' Accepted trades go through commissioner review (' + (s.set.tradeReview === 'none' ? 'off' : s.set.reviewHours + ' h') + ').');
      var flash = !!FX._trMsg;
      if (FX._trMsg) { h += '<div class="callout ' + FX._trMsg.cls + ' small" role="status" id="fxtr-flash" tabindex="-1">' + esc(FX._trMsg.t) + ' <a href="' + U.hash('app-trades', null, { tab: FX._trMsg.tab }) + '">' + (FX._trMsg.tab === 'inbox' ? 'See Offers' : 'See History') + ' →</a></div>'; FX._trMsg = null; }
      h += dlTxt + '<div class="tabs" role="tablist">' + [['build', 'New trade'], ['inbox', 'Offers' + (inc.length ? ' (' + inc.length + ')' : '')], ['block', 'Trading block'], ['hist', 'History']].map(function (x) { return '<button type="button" role="tab" data-tab="' + x[0] + '" class="' + (tab === x[0] ? 'on' : '') + '" aria-selected="' + (tab === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div><div id="fxtr"></div>' + FX.sandboxNote();
      el.innerHTML = h; FX.wire(el);
      U.qsa('[data-tab]', el).forEach(function (b) { b.addEventListener('click', function () { DP.go('app-trades', null, { tab: b.dataset.tab }); }); });
      var box = U.qs('#fxtr', el);
      if (tab === 'build') build(box, me); else if (tab === 'inbox') inbox(box, me); else if (tab === 'block') block(box, me); else hist(box, me);
      // keyboard and screen-reader users land on what just happened: the answer to an offer, or the counter banner
      var fz = flash ? U.qs('#fxtr-flash', el) : FX._ctrFocus ? U.qs('.fxctrb', el) : null;
      FX._ctrFocus = false;
      if (fz) setTimeout(function () { try { fz.focus({ preventScroll: true }); } catch (e) { fz.focus(); } }, 0);
    }
  };

  function side(t, sel, who) {
    // the player a "make an offer" link asked for comes first (he was last of 53 in a box that scrolls: 13th usability test)
    var E = DP.E, pin = draft.pin && sel[draft.pin] ? draft.pin : '', ps = FX.roster(t).slice().sort(function (a, b) { return (pin === 'p:' + b.id) - (pin === 'p:' + a.id) || (b.DV || 0) - (a.DV || 0); }), pk = FX.picksOf(t);
    var item = function (k, html) { return '<label class="fxtri' + (sel[k] ? ' on' : '') + '"><input type="checkbox" data-k="' + esc(k) + '" data-side="' + who + '"' + (sel[k] ? ' checked' : '') + '>' + html + '</label>'; };
    return '<div class="fxtrl">' + ps.map(function (p) { return item('p:' + p.id, ui.pos(p) + '<span class="fxtrn">' + esc(p.n) + ' <span class="faint small">' + FX.SLOT_SHORT[FX.slot(p)] + ' · ' + esc(FX.k(p).ct) + ' ' + (FX.k(p).ct === 'MNR' ? '$0' : U.m(FX.sal(p), 1)) + '</span></span><span class="num small">' + U.fmt(p.DV || 0, 1) + '</span>'); }).join('') +
      (pk.length ? '<div class="fxtrsub small muted">Draft picks</div>' + pk.map(function (x) { return item('k:' + E.pickKey(x), '<span class="pos">🎟️</span><span class="fxtrn">' + esc(FX.pickName(x)) + '</span><span class="num small">' + U.fmt(E.pickValue(x), 1) + '</span>'); }).join('') : '') + '</div>' +
      capBox(t, who);
  }
  // cap space this team sends in the deal (this season only; the real league trades it too)
  function capBox(t, who) {
    var E = DP.E, on = E.lockWeek() !== null, v = draft[CAPK[who]], sp = FX.cap(t, 0).space;
    // three teams: whom the cap goes to
    var to = draft.w2 ? ' <select data-capto="' + who + '" aria-label="Who gets the cap space ' + esc(U.teamName(t)) + ' sends"' + (on ? '' : ' disabled') + '>' + teams3().filter(function (x) { return x !== t; }).map(function (x) { return '<option value="' + esc(x) + '"' + (x === capDest(who) ? ' selected' : '') + '>to ' + esc(U.teamAbbr(x)) + '</option>'; }).join('') + '</select>' : '';
    return '<div class="fxtrcap"><label class="small"><span aria-hidden="true">💵</span> ' + esc(U.teamAbbr(t)) + ' sends cap space ' + esc(E.YEARS[0]) + ' <input type="number" min="0" step="0.25" inputmode="decimal" data-cap="' + who + '" value="' + (v > 0 ? v : '') + '" placeholder="0"' + (on ? '' : ' disabled') + ' aria-label="Cap space ' + esc(U.teamName(t)) + ' sends, this season, in $ millions"> $M</label>' + to +
      '<div class="faint small">' + (on ? 'This season only. ' + esc(U.teamAbbr(t)) + ' has ' + U.m(sp, 2) + ' of space now.' : 'Cap space can only be traded during the season.') + '</div></div>';
  }
  var CAPK = { give: 'capGive', get: 'capGet', t3: 'cap3' };
  var teams3 = function () { return [FX.me(), draft.with, draft.w2]; };
  var srcOf = function (sd) { return sd === 'give' ? FX.me() : sd === 'get' ? draft.with : draft.w2; };
  // where a piece goes by default in a three-team deal: yours to your partner, theirs to you
  var defDest = function (sd) { return sd === 'give' ? draft.with : FX.me(); };
  var capDest = function (sd) { var t = draft.capTo[sd]; return t && t !== srcOf(sd) && teams3().indexOf(t) >= 0 ? t : defDest(sd); };
  // what a team said it is looking for (its trading-block note)
  var wants = function (t) { var v = (FX.st().bnote || {})[t]; return v ? '<p class="small fxwants">🔎 Looking for: “' + esc(v) + '”</p>' : ''; };
  // the offer as it stands: ticked players and picks, plus any cap space typed in
  function draftTrade(me) { return withDrop(draftTrade0(me), me); }
  // the players I picked to drop if the deal goes through (still mine and not in the deal)
  function withDrop(tr, me) {
    var keys = FX.tradeKeys(tr), ids = Object.keys(draft.drop || {}).filter(function (id) { var p = DP.E.byId[id]; return p && FX.owner(p) === me && keys.indexOf('p:' + id) < 0; });
    if (ids.length) { tr.drop = {}; tr.drop[me] = ids; }
    return tr;
  }
  // the "make room" chooser: team t's players it could drop if the deal goes through (chosen ticked), need = how many
  // it must drop; tr without t's drops
  function dropPicker(tr, t, chosen, need, aftN) {
    var cands = FX.dropCands(tr, t), set = FX.st().set, n = chosen.length;
    // the 8 cheapest to lose (and any already ticked) up front; the rest of the roster one click away
    var show = cands.filter(function (x, i) { return i < 8 || chosen.indexOf(x.p.id) >= 0; }), more = cands.filter(function (x) { return show.indexOf(x) < 0; });
    var dead = function (x) { var dt = FX.deadText(x.dead); return dt ? '<br><span class="warn">dead cap ' + esc(dt) + '</span>' : ''; };
    var head = need > 0 ? 'Your active roster would be ' + aftN + ' / ' + set.rosterMax + ' after this deal. Pick ' + need + ' player' + (need > 1 ? 's' : '') + ' to drop if it goes through' + (n === need ? ' ✅' : n > need ? ': <b class="warn">' + n + ' picked, ' + (n - need) + ' more than you need</b> (untick ' + (n - need > 1 ? 'some' : 'one') + ' to keep ' + (n - need > 1 ? 'them' : 'him') + ')' : ' (' + n + ' of ' + need + ' picked)') + '.'
      : 'Your roster fits without a drop now: untick to keep ' + (n > 1 ? 'them' : 'him') + '.';
    var li = function (x) { var on = chosen.indexOf(x.p.id) >= 0, k = FX.k(x.p), id = 'fxdr-' + esc(String(x.p.id));
      return '<li><label class="fxtri' + (on ? ' on' : '') + '" style="flex:1" for="' + id + '"><input type="checkbox" id="' + id + '" data-drop="' + esc(x.p.id) + '"' + (on ? ' checked' : '') + '>' + ui.pos(x.p) + '<span class="fxtrn">' + esc(x.p.n) + ' <span class="faint small">' + esc(k.ct) + ' ' + (k.ct === 'MNR' ? '$0' : U.m(FX.sal(x.p), 1)) + ' · ' + FX.warTxt(x.p) + ' · dynasty ' + U.fmt(x.p.DV || 0, 1) + dead(x) + '</span></span></label></li>'; };
    return '<fieldset class="fxdrop"><legend class="small"><b>✂️ Make room</b></legend><p class="small fxdrop-st" role="status" tabindex="-1">' + head + '</p><p class="small faint">Nothing is dropped unless the deal goes through; then ' + (n > 1 || need > 1 ? 'they go' : 'he goes') + ' on waivers as usual. Cheapest to lose first (HQ model): little value this season, little in the years ahead, and no dead cap. WAR is this season against a pickup who plays every game, so a player with few NHL games ahead is below 0.</p><ul class="list-plain">' +
      show.map(li).join('') + '</ul>' + (more.length ? '<details><summary class="small">Show all ' + cands.length + ' players who could go</summary><ul class="list-plain">' + more.map(li).join('') + '</ul></details>' : '') + '</fieldset>';
  }
  function draftTrade0(me) {
    var ck = function (v) { return v > 0 ? [FX.capKey(v)] : []; };
    if (!draft.w2) return { from: me, to: draft.with, give: Object.keys(draft.give).concat(ck(draft.capGive)), get: Object.keys(draft.get).concat(ck(draft.capGet)) };
    var legs = [];
    ['give', 'get', 't3'].forEach(function (sd) {
      var f = srcOf(sd);
      Object.keys(draft[sd]).forEach(function (k) { var t = draft.dest[k]; legs.push({ f: f, t: t && t !== f && teams3().indexOf(t) >= 0 ? t : defDest(sd), k: k }); });
      ck(draft[CAPK[sd]]).forEach(function (k) { legs.push({ f: f, t: capDest(sd), k: k }); });
    });
    return { from: me, to: draft.with, teams: teams3(), legs: legs, give: [], get: [] };
  }
  // anything in the offer being built (for Clear all)
  var busy = function () { return !!(Object.keys(draft.give).length + Object.keys(draft.get).length + Object.keys(draft.t3).length || draft.capGive > 0 || draft.capGet > 0 || draft.cap3 > 0 || draft.w2); };
  function build(box, me) {
    var E = DP.E, w = draft.with, w2 = draft.w2 && draft.w2 !== me && draft.w2 !== w && E.rosters[draft.w2] ? draft.w2 : null;
    if (!w2) { draft.w2 = null; draft.t3 = {}; draft.cap3 = 0; }
    // drop ticks that no longer fit: a player or pick that changed hands, or one already promised in an accepted deal
    // (e.g. after a counter to this offer was accepted under Offers)
    var held = {}; FX.st().trades.forEach(function (x) { if (x.status === 'review') FX.tradeKeys(x).forEach(function (k) { held[k] = 1; }); });
    var has = function (t) { var o = {}; FX.roster(t).forEach(function (p) { o['p:' + p.id] = 1; }); FX.picksOf(t).forEach(function (x) { o['k:' + E.pickKey(x)] = 1; }); return o; };
    var hs = { give: has(me), get: has(w), t3: w2 ? has(w2) : {} }, pruned = 0;
    ['give', 'get', 't3'].forEach(function (sd) { Object.keys(draft[sd]).forEach(function (k) { if (!hs[sd][k] || held[k]) { delete draft[sd][k]; delete draft.dest[k]; pruned++; } }); });
    // a counter: only while their offer still waits on you
    var co = draft.counterOf ? FX.st().trades.filter(function (x) { return x.id === draft.counterOf; })[0] : null;
    if (co && (co.from !== w || !FX.tradeAwaits(co, me))) co = null;
    if (!co) draft.counterOf = null;
    var ctrB = co ? '<div class="callout info small fxctrb" role="status" tabindex="-1">↩️ <b>Counter to ' + esc(U.poss(U.teamName(w))) + ' offer</b> (' + esc(FX.ago(co.d)) + '). It starts as their offer: change what you like and send it back. Their offer then closes as countered. <button class="btn sm ghost" type="button" id="fxtr-ctrx" title="Drops the counter: their offer stays open in Offers">Start from scratch (not a counter)</button></div>' : '';
    // the player a link asked for (a trading block note: ?get=): said at the top, since on a phone "You give" comes first
    // and his side is far below (14th usability test)
    var pinP = !w2 && draft.pin && draft.get[draft.pin] && E.byId[draft.pin.slice(2)];
    if (pinP) ctrB += '<p class="callout info small fxtrpin">Asking ' + esc(U.teamName(w)) + ' for <b>' + esc(pinP.n) + '</b>. Tick what you give' + (window.matchMedia && window.matchMedia('(max-width: 760px)').matches ? ' just below; the deal and its odds come after it' : ' on the left; the deal and its odds are in the middle') + '.</p>';
    var h = ctrB + '<div class="controls"><label>Trade with ' + '<select id="fxtr-with" aria-label="Trade partner">' + E.teams.filter(function (t) { return t !== me; }).map(function (t) { return '<option value="' + esc(t) + '"' + (t === w ? ' selected' : '') + '>' + esc(U.teamName(t)) + '</option>'; }).join('') + '</select></label><label>Third team <select id="fxtr-with2" aria-label="Third team (optional)"><option value="">None</option>' + E.teams.filter(function (t) { return t !== me && t !== w; }).map(function (t) { return '<option value="' + esc(t) + '"' + (t === w2 ? ' selected' : '') + '>' + esc(U.teamName(t)) + '</option>'; }).join('') + '</select></label>' + '<button class="btn sm ghost" type="button" id="fxtr-clr"' + (busy() ? '' : ' hidden') + '>Clear all</button>' + '<span class="small muted">Numbers = dynasty value (HQ model); picks valued on the league\'s own draft curve.</span></div>';
    if (!w2) h += '<div class="grid g3 fxtrg"><div class="card"><h3>You give · ' + esc(U.teamName(me)) + '</h3>' + side(me, draft.give, 'give') + '</div><div class="card fxtrev"><h3>The deal</h3><div id="fxtr-ev"></div></div><div class="card"><h3>You get · ' + esc(U.teamName(w)) + '</h3>' + wants(w) + side(w, draft.get, 'get') + '</div></div>';
    else h += '<p class="small">🔺 <b>Three-team trade.</b> Tick what each team gives; under The deal, pick where each piece goes (yours go to ' + esc(U.teamAbbr(w)) + ' and theirs to you unless you change it). All three teams must say yes.</p>' +
      '<div class="grid g3 fxtrg"><div class="card"><h3>You give · ' + esc(U.teamName(me)) + '</h3>' + side(me, draft.give, 'give') + '</div><div class="card"><h3>' + esc(U.teamName(w)) + ' gives</h3>' + wants(w) + side(w, draft.get, 'get') + '</div><div class="card"><h3>' + esc(U.teamName(w2)) + ' gives</h3>' + wants(w2) + side(w2, draft.t3, 't3') + '</div></div>' +
      '<div class="card fxtrev" style="margin-top:14px"><h3>The deal</h3><div id="fxtr-ev"></div></div>';
    box.innerHTML = (pruned ? '<p class="small muted" role="status">' + pruned + ' item' + (pruned > 1 ? 's' : '') + ' unticked: already in an accepted deal or no longer on that roster.</p>' : '') + h;
    var cl = U.qs('#fxtr-clr', box); if (cl) cl.addEventListener('click', function () { draft = nd(draft.with); whatMsg = ''; DP.render(); var f = U.qs('#fxtr-with'); if (f) f.focus(); });
    var cx = U.qs('#fxtr-ctrx', box); if (cx) cx.addEventListener('click', function () { draft = nd(draft.with); whatMsg = ''; DP.render(); FX.toast('A new offer: their offer is still open in Offers'); setTimeout(function () { var wf = U.qs('#fxtr-with'); if (wf) wf.focus(); }, 0); });
    U.qs('#fxtr-with', box).addEventListener('change', function (e) { draft = nd(e.target.value); DP.go('app-trades', null, { with: e.target.value }); });
    U.qs('#fxtr-with2', box).addEventListener('change', function (e) { draft.w2 = e.target.value || null; draft.t3 = {}; draft.dest = {}; draft.capTo = {}; draft.cap3 = 0; build(box, me); var f = U.qs('#fxtr-with2', box); if (f) f.focus(); });
    U.qsa('input[data-k]', box).forEach(function (c) {
      c.addEventListener('change', function () { var o = draft[c.dataset.side]; if (c.checked) o[c.dataset.k] = 1; else { delete o[c.dataset.k]; delete draft.dest[c.dataset.k]; } c.closest('label').classList.toggle('on', c.checked); evalBox(box, me); });
    });
    U.qsa('select[data-capto]', box).forEach(function (c) { c.addEventListener('change', function () { draft.capTo[c.dataset.capto] = c.value; evalBox(box, me); }); });
    var capT = null;
    U.qsa('input[data-cap]', box).forEach(function (c) {
      c.addEventListener('input', function () {
        var v = parseFloat(c.value), k = CAPK[c.dataset.cap];
        if (v < 0) { c.value = ''; FX.toast('Cap space can\'t be negative: to get cap space, put the amount on the other team\'s side'); }
        draft[k] = v > 0 && isFinite(v) ? Math.round(v * 100) / 100 : 0;
        clearTimeout(capT); capT = setTimeout(function () { evalBox(box, me); }, 300);
      });
    });
    evalBox(box, me);
  }
  // two-team builder: buttons that fix a cap problem in one tap (send less cap space, or have the other side cover)
  function capFixBtns(tr, me) {
    if (tr.legs) return '';
    var w = draft.with;
    return FX.capFix(tr).map(function (f) {
      var side = f.t === me ? 'capGive' : 'capGet', oth = f.t === me ? 'capGet' : 'capGive';
      if (f.out > 0) return ' <button class="btn sm" type="button" data-capfix="' + side + '" data-v="' + f.max + '">' + (f.max > 0 ? (f.t === me ? 'Send ' : 'Ask for ') + U.m(f.max, 2) + ' instead' : (f.t === me ? 'Send' : 'Ask for') + ' no cap space') + '</button>';
      if (!f.o) return '';
      return ' <button class="btn sm" type="button" data-capfix="' + oth + '" data-add="1" data-v="' + f.amt + '">' + (f.o === me ? 'Send ' + esc(U.teamAbbr(w)) + ' ' + U.m(f.amt, 2) + ' of cap space' : 'Ask ' + esc(U.teamAbbr(w)) + ' for ' + U.m(f.amt, 2) + ' of cap space') + '</button>';
    }).join('');
  }
  function evalBox(box, me) {
    var E = DP.E, ev = U.qs('#fxtr-ev', box), tr = draftTrade(me);
    var clr = U.qs('#fxtr-clr', box); if (clr) clr.hidden = !busy();
    var what = !tr.legs && tr.get.length && !FX.tradesClosed() ? '<div class="fxwhat"><button class="btn sm" type="button" id="fxtr-what" title="Fills your side with the cheapest package (HQ dynasty value) that ' + esc(U.poss(U.teamName(draft.with))) + ' ' + (FX.shared() ? 'model read' : 'AI manager') + ' would accept, keeping what you already ticked">🧮 What would it take?</button>' + (whatMsg ? ' <span class="small" role="status">' + whatMsg + '</span>' : '') + '</div>' : '';
    whatMsg = '';
    var wireWhat = function () {
      var b = U.qs('#fxtr-what', ev); if (!b) return;
      b.addEventListener('click', function () {
        b.disabled = true; b.textContent = 'Looking…';
        setTimeout(function () {
          // what you ask for and what you already put in, cap space included
          var r = FX.whatItTakes(me, draft.with, tr.get, tr.give), sh2 = FX.shared(), ab2 = U.teamAbbr(draft.with);
          var again = function () { evalBox(box, me); var b2 = U.qs('#fxtr-what', ev); if (b2) b2.focus(); };
          if (!r) { whatMsg = 'Nothing on your roster gets this done in up to three more pieces' + (tr.give.length ? ' on top of what you ticked' : '') + ': ask for less, or add cap space.'; again(); return; }
          if (r.ok) { whatMsg = '✅ Nothing to add: ' + (sh2 ? 'the model already reads this as a yes (their manager decides).' : esc(ab2) + '\'s AI manager would already say yes to this.'); again(); return; }
          var added = r.give.filter(function (k) { return tr.give.indexOf(k) < 0; }), sideV = r.give.reduce(function (x, k) { var a = asset(k); return x + (a ? E.assetValue(a) : 0); }, 0);
          r.give.forEach(function (k) { if (!isCap(k)) draft.give[k] = 1; });
          whatMsg = '✅ Added ' + esc(added.map(label).join(', ')) + ' (' + U.fmt(r.v, 1) + ' dynasty value; your side now ' + U.fmt(sideV, 1) + '). ' + (sh2 ? 'The model reads it as a yes; their manager decides.' : esc(ab2) + '\'s AI manager would say yes.');
          evalBox.focusWhat = true; build(box, me);
        }, 20);
      });
    };
    // half a deal: say what is ticked so far (a player ticked from a link was out of sight: 13th usability test)
    var half = !tr.legs && (tr.give.length || tr.get.length) ? '<p class="small">' + (tr.get.length ? 'You get <b>' + esc(tr.get.map(label).join(', ')) + '</b>. ' : '') + (tr.give.length ? 'You give <b>' + esc(tr.give.map(label).join(', ')) + '</b>. ' : '') + '</p>' : '';
    if (tr.legs ? tr.legs.length < 2 : !tr.give.length || !tr.get.length) { ev.innerHTML = what + half + '<p class="muted small">' + (tr.legs ? 'Tick what each team gives (players, picks, or cap space this season), then pick where each piece goes.' : tr.get.length ? 'Now tick what you give (players, picks, or cap space this season).' : tr.give.length ? 'Now tick what you get (players, picks, or cap space this season).' : 'Tick what you give and what you get (players, picks, or cap space this season).') + '</p>'; wireWhat(); return; }
    var focusK = evalBox.focusK; evalBox.focusK = null;
    var focusDrop = evalBox.focusDrop; evalBox.focusDrop = null;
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
      // making room: my drops (picked here), and a note for each other team the deal puts over the roster limit
      var mineD = (tr.drop || {})[me] || [], tNo = Object.assign({}, tr); delete tNo.drop;
      var aNo = mineD.length ? after(tNo) : a, needMe = FX.dropNeed(tNo, me, aNo);
      var dropH = needMe > 0 || mineD.length ? dropPicker(tNo, me, mineD, needMe, aNo[me].n) : '';
      FX.parties(tr).forEach(function (t) {
        if (t === me) return;
        var nd2 = FX.dropNeed(tr, t, a); if (!nd2) return;
        var aiD = !FX.shared() && !tr.legs && ai.drop ? ai.drop.map(function (id) { return (E.byId[id] || {}).n; }).filter(Boolean) : [];
        dropH += '<p class="small fxdropn">✂️ ' + esc(U.teamName(t)) + ' would be at ' + a[t].n + ' / ' + set.rosterMax + ' on the active roster: ' + (FX.shared() ? 'its manager picks who to drop when saying yes.' : aiD.length ? 'if it says yes, its AI manager drops ' + esc(aiD.join(', ')) + ' to make room.' : 'its AI manager drops its least valuable player' + (nd2 > 1 ? 's' : '') + ' to make room if it says yes.') + '</p>';
      });
      // three teams: where each piece goes, and each other team's read
      var route = tr.legs ? '<div class="fxroute"><b class="small">Where each piece goes</b><ul class="list-plain small">' + tr.legs.filter(function (l) { return !isCap(l.k); }).map(function (l) {
        return '<li><span>' + esc(label(l.k)) + ' <span class="faint">from ' + esc(U.teamAbbr(l.f)) + '</span></span><span class="grow"></span><select data-dest="' + esc(l.k) + '" aria-label="Where ' + esc(label(l.k)) + ' goes">' + tr.teams.filter(function (x) { return x !== l.f; }).map(function (x) { return '<option value="' + esc(x) + '"' + (x === l.t ? ' selected' : '') + '>to ' + esc(U.teamAbbr(x)) + '</option>'; }).join('') + '</select></li>';
      }).join('') + '</ul></div>' : '';
      var read = ai.blocked ? '' : !tr.legs ? '<p class="small"><b>' + esc(U.teamAbbr(draft.with)) + '\'s read' + (FX.shared() ? ' (the model\'s guess; their manager decides)' : '') + ':</b> ' + odds + (ai.a === 'decline' && ai.why ? ': ' + esc(lcf(ai.why)) : '.') + readWhy(ai) + '</p>'
        : '<div class="small"><b>Their reads' + (FX.shared() ? ' (the model\'s guess; their managers decide)' : '') + '.</b> All of them must say yes.<ul class="list-plain fxreads">' + tr.teams.filter(function (t) { return t !== me; }).map(function (t) { var x = aiAnswer(tr, t); return '<li><b>' + esc(U.teamAbbr(t)) + '</b>: ' + (x.a === 'accept' ? 'likely yes.' : 'likely no' + (x.why ? '. ' + esc(x.why) : '.')) + '</li>'; }).join('') + '</ul></div>';
      // a blocked trade has no "read": the red box below says why it can't be sent
      ev.innerHTML = what + route + (tr.legs ? '<div class="grid g3">' + FX.parties(tr).map(team).join('') + '</div>' : team(me) + team(draft.with)) + read + dropH +
        (FX.tradesClosed() ? '<div class="callout warn small">Trades are closed: the deadline (' + esc(FX.deadlineText() || '') + ') has passed. They reopen after the season\'s last lineup lock. The commissioner can switch the deadline off in this sandbox.</div>'
          : (function () { var blk = FX.tradeBlock(tr); return blk ? '<div class="callout bad small" tabindex="-1" id="fxtr-blk">This trade can\'t go through: ' + esc(blk) + '.' + capFixBtns(tr, me) + '</div>' : (tr.legs ? '' : '<p class="small fxtrsum">You give <b>' + esc(tr.give.map(label).join(', ')) + '</b> · you get <b>' + esc(tr.get.map(label).join(', ')) + '</b></p>') + '<label class="fxtrmsgin small">Message to ' + esc(FX.partyNames(tr, me, 1)) + ' (optional)<textarea id="fxtr-msg" rows="2" maxlength="200" placeholder="e.g. Open to swapping the pick for a prospect">' + esc(draft.msg || '') + '</textarea></label><button class="btn primary" type="button" id="fxtr-send">' + (draft.counterOf ? 'Send counter' : 'Send offer') + '</button>'; })());
      wireWhat();
      U.qsa('[data-capfix]', ev).forEach(function (b) { b.addEventListener('click', function () {
        var k = b.dataset.capfix, v = +b.dataset.v;
        draft[k] = b.dataset.add ? Math.round(((draft[k] || 0) + v) * 100) / 100 : v;
        evalBox.focusSend = true; build(box, me);
      }); });
      if (evalBox.focusSend) { evalBox.focusSend = false; var fsb = U.qs('#fxtr-send', ev) || U.qs('#fxtr-blk', ev); if (fsb) fsb.focus(); }
      if (evalBox.focusWhat) { evalBox.focusWhat = false; var fw = U.qs('#fxtr-what', ev); if (fw) fw.focus(); }
      U.qsa('select[data-dest]', ev).forEach(function (c) { c.addEventListener('change', function () { draft.dest[c.dataset.dest] = c.value; evalBox.focusK = c.dataset.dest; evalBox(box, me); }); });
      if (focusK) { var fs = U.qsa('select[data-dest]', ev).filter(function (c) { return c.dataset.dest === focusK; })[0]; if (fs) fs.focus(); }
      U.qsa('input[data-drop]', ev).forEach(function (c) { c.addEventListener('change', function () { if (c.checked) draft.drop[c.dataset.drop] = 1; else delete draft.drop[c.dataset.drop]; evalBox.focusDrop = c.dataset.drop; evalBox(box, me); }); });
      if (focusDrop) { var fd = U.qsa('input[data-drop]', ev).filter(function (c) { return c.dataset.drop === focusDrop; })[0]; if (fd) fd.focus(); }
      var mi = U.qs('#fxtr-msg', ev); if (mi) mi.addEventListener('input', function () { draft.msg = mi.value; });
      var sb = U.qs('#fxtr-send', ev); if (sb) sb.addEventListener('click', function () {
        var t0 = JSON.parse(JSON.stringify(tr)), m0 = (draft.msg || '').trim().slice(0, 200); if (m0) t0.msg = m0;
        if (draft.counterOf) t0.counterOf = draft.counterOf;
        var t = FX.send(t0), who = FX.partyNames(t, me);
        // a counter closes the offer it answers
        var o0 = t.counterOf ? s0().trades.filter(function (x) { return x.id === t.counterOf; })[0] : null;
        if (o0 && FX.tradeAwaits(o0, me)) { o0.status = 'countered'; o0.reply = ''; FX.save(); }
        if (FX.shared()) {   // a person answers: the offer waits in their Trades page
          FX.log('offer', FX.parties(t).slice(), U.teamName(me) + (t.counterOf ? ' countered ' + who + '\'s offer' : ' offered ' + who + ' a trade'), { priv: 1, tid: t.id }); FX.save();
          FX._trMsg = { cls: 'good', t: '📨 Sent to ' + who + '. ' + (t.legs ? 'Their managers see it in their Trades pages; it goes through when both say yes' : 'Their manager sees it in their Trades page and answers there') + '; you\'ll get a notification. You can withdraw it under Offers until then.', tab: 'inbox' };
          draft = nd(draft.with);
          DP.render(); window.scrollTo(0, 0); return;
        }
        ev.innerHTML = '<p class="small muted">' + esc(who) + (t.legs ? ' are' : ' is') + ' looking at it…</p>';
        setTimeout(function () {
          var r2 = FX.answer(t);
          // the answer shows here; a deal that went through (or into review) clears the board, a no keeps your picks
          // ticked so you can change the offer and send it again
          var msg = r2.a === 'accept' ? (t.status === 'review' ? '✅ ' + who + ' accepted. The deal now waits on ' + (s0().set.tradeReview === 'vote' ? 'the league vote' : 'commissioner review') + ' (' + s0().set.reviewHours + ' h); until then you can back out under Offers.' : '✅ ' + who + ' accepted: the trade is done.')
            : r2.a === 'counter' ? '↩️ ' + who + ' countered: “' + r2.why + '” Their counter is in Offers.' : '❌ ' + (r2.who ? U.teamName(r2.who) + ' said no' : who + ' declined') + ': “' + (r2.who ? r2.why.replace(/^[^:]+: /, '') : r2.why) + '” Your offer is still ticked below: change it and send again.';
          if (r2.expired) msg += ' ' + r2.expired + ' other open offer' + (r2.expired > 1 ? 's' : '') + ' with the same players or picks closed.';
          FX._trMsg = { cls: r2.a === 'accept' ? 'good' : r2.a === 'counter' ? 'warn' : 'bad', t: msg, tab: r2.a === 'counter' ? 'inbox' : t.status === 'review' ? 'inbox' : 'hist' };
          if (r2.a === 'accept') draft = nd(draft.with);
          FX.toast(r2.a === 'accept' ? 'Trade accepted' + (t.status === 'review' ? ': in review' : '') : r2.a === 'counter' ? 'They countered' : 'Declined', r2.a === 'decline' ? null : 'View', function () { DP.go('app-trades', null, { tab: r2.a === 'counter' || t.status === 'review' ? 'inbox' : 'hist' }); });
          DP.render(); window.scrollTo(0, 0);
        }, 900);
      });
    }, 30);
  }
  // the drops that come with a deal, and a note when it would put me over the roster limit before I answer
  function dropLine(tr, me) {
    var dt = FX.dropText(tr), h = dt ? '<div class="small fxtrdrop">✂️ ' + (tr.status === 'done' ? 'Dropped to make room: ' : tr.status === 'pending' || tr.status === 'review' ? 'To make room if it goes through: ' : 'Nobody was dropped (it would have made room with: ') + esc(dt) + (tr.status === 'done' || tr.status === 'pending' || tr.status === 'review' ? '' : ')') + '</div>' : '';
    if (tr.status === 'pending' && FX.tradeAwaits(tr, me) && !(tr.drop || {})[me]) { var nn = FX.dropNeed(tr, me); if (nn > 0) h += '<div class="small fxtrdrop">✂️ This deal puts you over the roster limit: you pick ' + (nn > 1 ? nn + ' players' : 'a player') + ' to drop when you accept.</div>'; }
    return h;
  }
  function tradeCard(tr, me) {
    var E = DP.E, P = FX.parties(tr), waitT = P.filter(function (t) { return FX.tradeAwaits(tr, t); }), yes = P.filter(function (t) { return t !== tr.from && (tr.acc || {})[t]; });
    var st = { pending: ['info', (FX.tradeAwaits(tr, me) ? 'Waiting for your answer' : 'Waiting for ' + waitT.map(U.teamAbbr).join(' and ') + '\'s answer') + (yes.length ? ' (' + yes.map(U.teamAbbr).join(', ') + ' said yes)' : '')], countered: ['warn', 'Countered'], declined: ['bad', 'Declined'], review: ['warn', 'Accepted · ' + (FX.st().set.tradeReview === 'vote' ? 'league vote' : 'commissioner review')], done: ['good', 'Completed'], withdrawn: ['', 'Withdrawn'], vetoed: ['bad', 'Vetoed'], failed: ['bad', 'Could not go through'], expired: ['', /^No answer/.test(tr.reply || '') ? 'Expired: no answer in time' : 'Closed: in another deal'], reversed: ['bad', 'Reversed by the commissioner'] }[tr.status] || ['', tr.status];
    var one = function (k) { var a = asset(k); return a && a.kind === 'player' ? ui.pos(a.p) + ' ' + ui.plink(a.p) + ' <span class="faint">' + esc(FX.k(a.p).ct) + ' ' + (FX.k(a.p).ct === 'MNR' ? '$0' : U.m(FX.sal(a.p), 1)) + '</span>' : (a && a.kind === 'cap' ? '💵 ' : '🎟️ ') + esc(label(k)); };
    var list = function (ks) { return ks.map(one).join('<br>'); };
    var acts = '';
    if (FX.tradeAwaits(tr, me)) acts = '<button class="btn sm primary" type="button" data-acc="' + tr.id + '">Review &amp; accept</button> <button class="btn sm" type="button" data-dec="' + tr.id + '">Decline</button>' + (tr.legs ? ' <span class="small faint">(a ' + P.length + '-team deal can\'t be countered here: decline with a reason, or send your own offer)</span>' : ' <button class="btn sm ghost" type="button" data-ctr="' + tr.id + '" title="Opens the trade builder with this offer filled in, so you can change it and send it back">Make a counter</button>');
    // the proposer withdraws an offer; a team that said yes can back out until the deal is done
    if ((tr.status === 'pending' && (tr.from === me || (tr.acc || {})[me])) || (tr.status === 'review' && FX.tradeIn(tr, me))) acts += ' <button class="btn sm" type="button" data-wd="' + tr.id + '">' + (tr.status === 'review' || tr.from !== me ? 'Back out' : 'Withdraw') + '</button>';
    // a shared league: talk it over with the other side(s) in private messages (fx-net.js)
    if ((tr.status === 'pending' || tr.status === 'declined') && me && FX.tradeIn(tr, me) && FX.shared() && FX.net && FX.net.on) P.forEach(function (o) { if (o !== me && !FX.ai(o)) acts += ' <a class="btn sm ghost" href="' + U.hash('app-msgs', null, { with: o, t: ('About the offer (' + FX.tradeSummary(tr) + '): ').slice(0, 280) }) + '" aria-label="Message ' + esc(U.teamName(o)) + ' about this offer">💬 Message ' + esc(U.teamAbbr(o)) + '</a>'; });
    if (tr.status === 'review' && FX.shared() && FX.st().set.tradeReview === 'vote' && me && !FX.tradeIn(tr, me)) {
      var mv0 = (tr.votes || {})[me], tv = FX.tradeVotes(tr);
      acts += '<span class="small">🗳️ Your vote' + (mv0 ? ': <b>' + (mv0 === 'veto' ? 'veto' : 'let it through') + '</b>' : '') + ' </span><button class="btn sm' + (mv0 === 'ok' ? ' primary' : '') + '" type="button" data-vote="ok" data-tid="' + tr.id + '" aria-pressed="' + (mv0 === 'ok') + '">✅ Let it through</button> <button class="btn sm' + (mv0 === 'veto' ? ' primary' : '') + '" type="button" data-vote="veto" data-tid="' + tr.id + '" aria-pressed="' + (mv0 === 'veto') + '">❌ Veto</button> <span class="small faint">' + tv.veto.length + ' of ' + tv.voters.length + ' to veto so far (a majority vetoes)</span>';
    }
    var set = FX.st().set, oh = +set.offerHours || 0, expT = tr.status === 'pending' && oh > 0 && set.autoRun !== false ? ' · <span class="nowrap">expires in ' + FX.until(new Date(Date.parse(tr.d) + oh * 3600e3)) + '</span>' : '';
    return '<div class="card fxtrc" data-trc="' + esc(tr.id) + '" tabindex="-1"><div class="small muted">' + esc(FX.ago(tr.d)) + ' · <span class="badge ' + st[0] + '">' + st[1] + '</span>' + expT + (tr.counterOf && !tr.note && tr.status === 'pending' ? ' · ↩️ a counter to ' + (tr.to === me ? 'your offer' : esc(U.teamAbbr(tr.to)) + '\'s offer') : '') + (tr.note && tr.status === 'pending' ? ' · ' + esc(tr.note) : tr.reply && tr.status !== 'done' ? ' · ' + (tr.status === 'expired' ? esc(tr.reply) : '“' + esc(tr.reply) + '”') : '') + '</div>' +
      (tr.msg ? '<div class="small fxtrmsg">💬 ' + esc(U.teamAbbr(tr.from)) + ': “' + esc(tr.msg) + '”</div>' : '') +
      (tr.legs ? '<div class="grid g3">' + P.map(function (t) { return '<div><b>' + U.teamBadge(t, 'sm') + ' ' + esc(U.teamName(t)) + ' gets</b><div class="small">' + (gets(tr, t).map(function (l) { return one(l.k) + ' <span class="faint">from ' + esc(U.teamAbbr(l.f)) + '</span>'; }).join('<br>') || '<span class="faint">nothing</span>') + '</div></div>'; }).join('') + '</div>'
        : '<div class="grid g2"><div><b>' + U.teamBadge(tr.from, 'sm') + ' ' + esc(U.teamName(tr.from)) + ' gives</b><div class="small">' + list(tr.give) + '</div></div><div><b>' + U.teamBadge(tr.to, 'sm') + ' ' + esc(U.teamName(tr.to)) + ' gives</b><div class="small">' + list(tr.get) + '</div></div></div>') + dropLine(tr, me) + (tr.status === 'pending' || tr.status === 'review' ? FX.tradeLine(tr) : '') + (acts ? '<div class="controls" style="margin:8px 0 0">' + acts + '</div>' : '') + '</div>';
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
      if (b.dataset.ctr) {
        var tc = find(b.dataset.ctr); if (!tc || !FX.tradeAwaits(tc, me) || tc.legs) return;
        draft = counterDraft(tc); whatMsg = ''; FX._ctrFocus = true;
        DP.go('app-trades', null, { with: tc.from }); window.scrollTo(0, 0); return;
      }
      var tr = b.dataset.acc ? find(b.dataset.acc) : b.dataset.dec ? find(b.dataset.dec) : b.dataset.wd ? find(b.dataset.wd) : null; if (!tr) return;
      if (b.dataset.acc) {
        var blk = FX.tradeBlock(tr);
        if (blk) { FX.toast('Can\'t accept: ' + blk); return; }
        acceptDialog(tr, me);
        return;
      } else if (b.dataset.dec) {
        // in a shared league a person reads the answer: a reason is optional (Cancel keeps the offer open)
        var decline = function (why0) {
          if (FX.tradeAwaits && !FX.tradeAwaits(tr, me)) { FX.toast('That offer is no longer waiting for you'); FX.rerender(); return; }
          tr.status = 'declined'; if (tr.legs) tr.reply = U.teamName(me) + ' said no' + (why0 ? ': ' + why0 : ''); else if (why0) tr.reply = why0;
          FX.save(); FX.toast('Declined'); FX.rerender();
        };
        if (FX.shared()) FX.ask('Decline the offer from ' + FX.partyNames(tr, me) + '?', '<p class="small">' + esc(FX.tradeSummary(tr)) + '</p>', 'Decline it', decline, { input: 'A reason for them (optional)', ph: 'e.g. need a right-shot D' });
        else decline('');
        return;
      }
      else if (b.dataset.wd) {
        var wasRev = tr.status === 'review', out = wasRev || tr.from !== me;
        var go = function () { var r = FX.withdraw(tr, me); if (r) FX.toast(r); else FX.toast(out ? 'You backed out of the deal' : 'Offer withdrawn'); FX.rerender(); };
        if (out) FX.ask('Back out of this deal with ' + FX.partyNames(tr, me) + '?', '<p class="small">' + esc(FX.tradeSummary(tr)) + '</p><p class="small">' + (wasRev ? 'It is waiting for review: backing out cancels it for every team, and the league is told.' : 'You accepted it; backing out cancels it.') + '</p>', 'Back out', go, { danger: 1, cancel: 'Keep the deal' });
        else go();
        return;
      }
      FX.rerender();
    });
  }
  // accepting is a decision with cap and roster consequences: show them, then confirm
  function acceptDialog(tr, me) {
    // a deal that puts me over the roster limit: I pick who to drop (only if it goes through), and the numbers below
    // count them gone
    var tNo = Object.assign({}, tr), dOth = Object.assign({}, tr.drop || {}); delete dOth[me]; tNo.drop = dOth;
    var need = FX.dropNeed(tNo, me), chosen = need > 0 ? ((tr.drop || {})[me] || []).slice() : [];
    var trD = function () { var t2 = Object.assign({}, tNo), d2 = Object.assign({}, dOth); if (chosen.length) d2[me] = chosen.slice(); t2.drop = d2; return t2; };
    var r = evalTrade(trD()), a = r.aft[me], c0 = FX.cap(me, 0), u = r.use && r.use[me], v = r.val[me] || { net: 0 }, set = FX.st().set;
    var aNo = need > 0 ? after(tNo)[me].n : a.n;
    var stats = function () {
      return '<li><span>Dynasty value (HQ model)</span><span class="grow"></span>' + ui.delta(v.net, 1) + '</li>' +
        (u ? '<li><span>Value to your team (window, cap, roster)</span><span class="grow"></span>' + ui.delta(u.total, 1) + '</li>' : '') +
        '<li><span>Cap space ' + DP.E.YEARS[0] + '</span><span class="grow"></span>' + U.m(c0.space, 2) + ' → <b class="' + (a.c0.space < 0 ? 'bad' : '') + '">' + U.m(a.c0.space, 2) + '</b></li>' +
        '<li><span>Cap space ' + DP.E.YEARS[1] + '</span><span class="grow"></span>' + U.m(FX.cap(me, 1).space, 1) + ' → <b class="' + (a.c1.space < 0 ? 'bad' : '') + '">' + U.m(a.c1.space, 1) + '</b></li>' +
        '<li><span>Active roster</span><span class="grow"></span>' + FX.nonMinors(me) + ' → <b class="' + (a.n > set.rosterMax ? 'warn' : '') + '">' + a.n + '</b> / ' + set.rosterMax + '</li>';
    };
    var wait3 = tr.legs ? FX.parties(tr).filter(function (t) { return t !== me && FX.tradeAwaits(tr, t); }) : [];   // three teams: who else still has to say yes
    var L = FX.legs(tr), list = function (ls, inn) { return ls.map(function (l) { return '<li>' + esc(label(l.k)) + (tr.legs ? ' <span class="faint">' + (inn ? 'from ' + esc(U.teamAbbr(l.f)) : 'to ' + esc(U.teamAbbr(l.t))) + '</span>' : '') + '</li>'; }).join(''); };
    var body = ui.modal('<h2>Accept this trade?</h2>' + (tr.legs ? '<p class="small">A ' + FX.parties(tr).length + '-team trade with ' + esc(FX.partyNames(tr, me)) + '. It goes through once every team says yes.</p>' : '') + '<div class="grid g2"><div><b>You get</b><ul class="small">' + list(L.filter(function (l) { return l.t === me; }), 1) + '</ul></div><div><b>You give</b><ul class="small">' + list(L.filter(function (l) { return l.f === me; }), 0) + '</ul></div></div>' +
      (FX.dropText(tNo) ? '<p class="small fxtrdrop">✂️ To make room if it goes through: ' + esc(FX.dropText(tNo)) + '</p>' : '') +
      '<ul class="list-plain small fxacc" id="fxacc-st">' + stats() + '</ul>' + (need > 0 ? '<div id="fxacc-drop">' + dropPicker(tNo, me, chosen, need, aNo) + '</div>' : '') +
      (wait3.length ? '<p class="small muted">After you say yes, it still waits for ' + esc(wait3.map(U.teamName).join(' and ')) + '. Once every team has said yes, ' + (set.tradeReview !== 'none' ? 'it waits ' + set.reviewHours + ' h for ' + (set.tradeReview === 'vote' ? 'the league vote' : 'the commissioner') + ' (any team in the deal can back out until then)' : 'it goes through at once') + ' and other open offers with these players or picks close.</p>'
        : set.tradeReview !== 'none' ? '<p class="small muted">After you accept, the deal waits ' + set.reviewHours + ' h for ' + (set.tradeReview === 'vote' ? 'the league vote' : 'the commissioner') + '; ' + (tr.legs ? 'any team in the deal' : 'either team') + ' can back out until then. Other open offers with these players or picks close.</p>' : '<p class="small muted">The trade goes through at once. Other open offers with these players or picks close.</p>') +
      '<div class="controls"><button class="btn primary" type="button" id="fxacc-go"' + (chosen.length !== need ? ' aria-disabled="true"' : '') + '>Accept</button><button class="btn" type="button" id="fxacc-no">Not yet</button></div>');
    U.qs('#fxacc-no', body).addEventListener('click', function () { ui.closeModal(); });
    var wireDrop = function () {
      U.qsa('input[data-drop]', body).forEach(function (c) { c.addEventListener('change', function () {
        var id = c.dataset.drop; chosen = chosen.filter(function (x) { return x !== id; }); if (c.checked) chosen.push(id);
        r = evalTrade(trD()); a = r.aft[me]; u = r.use && r.use[me]; v = r.val[me] || { net: 0 };
        U.qs('#fxacc-st', body).innerHTML = stats();
        U.qs('#fxacc-drop', body).innerHTML = dropPicker(tNo, me, chosen, need, aNo); wireDrop();
        var f = U.qsa('input[data-drop]', body).filter(function (x) { return x.dataset.drop === id; })[0]; if (f) f.focus();
        // not ready: aria-disabled, not disabled, so a keyboard can still reach it and hear why (tenth usability test)
        var gb = U.qs('#fxacc-go', body); if (chosen.length !== need) gb.setAttribute('aria-disabled', 'true'); else gb.removeAttribute('aria-disabled');
      }); });
    };
    wireDrop();
    U.qs('#fxacc-go', body).addEventListener('click', function () {
      if (chosen.length !== need) { var hs = U.qs('#fxacc-drop .fxdrop-st', body); if (hs) hs.focus(); FX.toast(chosen.length < need ? 'Pick ' + (need - chosen.length) + ' more player' + (need - chosen.length > 1 ? 's' : '') + ' to drop first' : 'Untick ' + (chosen.length - need) + ': you picked more drops than you need'); return; }
      ui.closeModal();
      if (tr.legs && !FX.tradeAwaits(tr, me)) { FX.toast('That offer is no longer waiting for you'); FX.rerender(); return; }
      var prevD = tr.drop, hadAcc = !!(tr.acc || {})[me];
      if (chosen.length) { tr.drop = Object.assign({}, tr.drop || {}); tr.drop[me] = chosen.slice(); }
      if (tr.legs) {   // three teams: this team's yes; the deal is accepted when the last team says yes
        tr.acc = tr.acc || {}; tr.acc[me] = 1;
        var wait = FX.parties(tr).filter(function (t) { return FX.tradeAwaits(tr, t); });
        if (wait.length) { FX.save(); FX.toast('You said yes. Waiting for ' + wait.map(U.teamName).join(' and '), null, null, 5000); FX.rerender(); cardFocus(tr); return; }
      }
      var r2 = FX.acceptTrade(tr);
      // a deal that can't go through leaves the offer as it was (my yes and my drops not kept)
      if (r2.err) { if (chosen.length) { if (prevD === undefined) delete tr.drop; else tr.drop = prevD; } if (tr.legs && !hadAcc) delete tr.acc[me]; }
      if (!r2.err && draft.with && FX.tradeIn(tr, draft.with)) draft = nd(draft.with);
      FX.toast(r2.err ? 'Can\'t accept: ' + r2.err : (r2.review ? 'Accepted: waiting on ' + (set.tradeReview === 'vote' ? 'the league vote' : 'commissioner review') : 'Trade completed') + (r2.expired ? ' · ' + r2.expired + ' other offer' + (r2.expired > 1 ? 's' : '') + ' closed' : ''), null, null, 5000);
      FX.rerender(); cardFocus(tr);
    });
  }
  // after an answer the deal's own card takes the focus: the Back out button it now shows (the only control left
  // carrying its id) is a destructive one to land on (tenth usability test)
  function cardFocus(tr) { var c = U.qs('[data-trc="' + tr.id + '"]'); if (c && !c.closest('[inert]')) { try { c.focus({ preventScroll: true }); } catch (e) { c.focus(); } } }
  function inbox(box, me) {
    var s = FX.st(), inc = s.trades.filter(function (x) { return FX.tradeAwaits(x, me); }), out = s.trades.filter(function (x) { return (x.status === 'pending' || x.status === 'review') && FX.tradeIn(x, me) && !FX.tradeAwaits(x, me); }), rev = [];
    var oh = +s.set.offerHours || 0;
    box.innerHTML = (oh > 0 && s.set.autoRun !== false ? '<p class="small muted">Offers stay open ' + oh + ' hours; one nobody answers by then expires.</p>' : '') + '<h2 class="small">Offers to you</h2>' + (inc.map(function (t) { return tradeCard(t, me); }).join('') || '<p class="muted small">None. Put players on the trading block to hear from the league.</p>') +
      '<h2 class="small" style="margin-top:14px">Your offers and deals in review</h2>' + (out.concat(rev).map(function (t) { return tradeCard(t, me); }).join('') || '<p class="muted small">None.</p>') +
      (FX.shared() && s.set.tradeReview === 'vote' ? '<h2 class="small" style="margin-top:14px">🗳️ League vote: other teams\' deals</h2>' + (s.trades.filter(function (x) { return x.status === 'review' && !FX.tradeIn(x, me); }).map(function (t) { return tradeCard(t, me); }).join('') || '<p class="muted small">No deals waiting for a vote.</p>') : '');
    wireCards(box, me);
  }
  function block(box, me) {
    var E = DP.E, s = FX.st(), ps = FX.roster(me).slice().sort(function (a, b) { return (b.DV || 0) - (a.DV || 0); });
    var sh = FX.shared();
    var h = '<div class="grid g2"><div class="card"><h2>Your trading block</h2><div class="hint">Tick players you would move. The whole league sees the block' + (sh ? ': other managers find him under “On other teams\' blocks” and send offers.' : '; AI managers who would want a player make offers.') + '</div>' +
      '<label class="fxbnote small">What you\'re looking for <input id="fxblk-note" type="text" maxlength="120" value="' + esc((s.bnote || {})[me] || '') + '" placeholder="e.g. a defenseman who hits, a 2027 1st, cap space"></label><ul class="list-plain">' + ps.map(function (p) {
      return '<li><label class="fxtri' + (s.block[p.id] ? ' on' : '') + '" style="flex:1"><input type="checkbox" data-blk="' + esc(p.id) + '"' + (s.block[p.id] ? ' checked' : '') + '>' + ui.pos(p) + '<span class="fxtrn">' + esc(p.n) + ' <span class="faint small">' + esc(FX.k(p).ct) + ' · DV ' + U.fmt(p.DV || 0, 1) + '</span></span></label>' + (sh ? '' : '<button class="btn sm" type="button" data-shop="' + esc(p.id) + '">Ask for offers</button>') + '</li>';
    }).join('') + '</ul></div><div class="card"><h2>Offers from the league</h2><div id="fxtr-offers">' + (sh ? '<p class="muted small">Offers other managers send you land in <a href="' + U.hash('app-trades', null, { tab: 'inbox' }) + '">Offers</a>, with a notification.</p>' : '<p class="muted small">Pick “Ask for offers” on a player.</p>') + '</div></div></div>';
    h += '<div class="card" style="margin-top:14px"><h2>On other teams\' blocks</h2><div class="hint">' + (sh ? 'Players other managers have put on their trading block. Build an offer for one in the New trade tab.' : 'In a real league each manager keeps a block; here the AI managers list players the HQ models say they could spare (older players on rebuilding teams, depth on contenders).') + '</div>' + (sh ? realBlocks(me) : aiBlocks(me)) + '</div>';
    box.innerHTML = h;
    var bn = U.qs('#fxblk-note', box); if (bn) bn.addEventListener('change', function () {
      var v = bn.value.trim().slice(0, 120); s.bnote = s.bnote || {};
      if (v === (s.bnote[me] || '')) return;
      if (v) s.bnote[me] = v; else delete s.bnote[me];
      FX.save(); FX.toast(v ? (FX.shared() ? 'Saved: the league sees what you\'re looking for' : 'Saved: it shows with your trading block') : 'Note cleared');
    });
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
    var notes = Object.keys(s.bnote || {}).filter(function (t) { return t !== me && s.bnote[t]; });
    var nh = notes.length ? '<ul class="list-plain small fxbnotes">' + notes.map(function (t) { return '<li>' + FX.chip(t, { short: true }) + ' <span>is looking for: “' + esc(s.bnote[t]) + '”</span><span class="grow"></span><a class="btn sm" href="' + U.hash('app-trades', null, { with: t }) + '">Make an offer</a></li>'; }).join('') + '</ul>' : '';
    if (!rows.length) return nh + '<p class="muted small">Nobody has a player on the block right now.</p>';
    return nh + '<div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th>Player</th><th class="num">Age</th><th class="num">Dynasty value</th><th>Contract</th><th></th></tr></thead><tbody>' + rows.map(function (p) {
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
    box.innerHTML = '<h2 class="small">' + FX.sb('In this sandbox', 'In this league') + '</h2>' + (mineT.map(function (t) { return tradeCard(t, me); }).join('') || '<p class="muted small">No trades yet.</p>') +
      '<h2 class="small" style="margin-top:14px">Real league trades</h2><ul class="list-plain small">' + real.map(function (t) {
        var by = {}; t.moves.forEach(function (m) { (by[m.to] = by[m.to] || []).push(m.label); });
        return '<li><span class="faint nowrap">' + esc(t.date) + '</span><span>' + Object.keys(by).map(function (k) { return '<b>' + esc(U.teamAbbr(k)) + '</b> gets ' + esc(by[k].join(', ')); }).join(' · ') + '</span></li>';
      }).join('') + '</ul><p class="small"><a href="#/history">Full trade history with grades in HQ →</a></p>';
    wireCards(box, me);
  }
})();
