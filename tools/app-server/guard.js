/* Dynasty Puck league server: the league's rules, checked again on the server for every manager's change (staging
 * prototype). A manager's app already checks a move before it sends it; this is for a change that didn't come from
 * the app as written (an edited app, a hand-made request): it is refused with a reason (HTTP 403) and never saved.
 *
 * The check compares the league before and after the change, part by part, with the app's own rule functions
 * (assets/js/fx-core.js, fx-trade.js, fx-off.js, loaded by tools/app-server/clock.js). A manager (team T) may:
 *   players     drop his own players, add a free agent who isn't on waivers (with room and cap space), move his own
 *               players between slots, and move players and picks only as a trade he is part of says, when that trade
 *               goes through on his yes (no review window) and could go through (FX.tradeBlock)
 *   claims      add and take back his own waiver claims (not on a player he dropped himself while he's on waivers)
 *   trades      offer trades from his team; answer, accept, withdraw from, and vote on trades as the rules allow him
 *   board       post as himself, reply, react, vote in polls as himself; close his own polls (league votes and pinned
 *               announcements are the commissioner's)
 *   auction     nominate on his turn, bid as himself (a rival's standing max bid may answer in the same change), set his
 *               own max bids and targets; never close a lot, sell a player or change a budget (the server's clock does)
 *   draft       pick on his own turn from the pool, keep his own queue and auto-draft setting
 *   offseason   decide on his own players' contracts, one of the options the app offers at the league's prices, until
 *               he locks them in (unlocking is a change of its own) or the commissioner closes the decisions
 *   undo        take back his own last change while nothing else has happened since
 * Everything else (league settings, other teams' players, contracts, dead cap, budgets, the log's history) is the
 * commissioner's. The commissioner and the league clock are not checked here. */
'use strict';
const PERSONAL = { n: 1, watch: 1, seen: 1, msgN: 1 };
const MANAGER_KEYS = { slot: 1, own: 1, k: 1, dead: 1, wv: 1, log: 1, board: 1, claims: 1, trades: 1, block: 1, bnote: 1, au: 1, dr: 1, dq: 1, off: 1, pk: 1, capX: 1 };
const WORDS = { set: 'league settings', wprio: 'the waiver priority', season: 'the season playout', nudged: 'lineup reminders', nextSched: 'next season\'s schedule', roll: 'the opening rosters for next season', hist: 'the league\'s history' };

function make(app) {
  const J = (x) => JSON.stringify(x === undefined ? null : x);
  const keysOf = (...objs) => { const o = {}; objs.forEach((x) => Object.keys(x || {}).forEach((k) => { o[k] = 1; })); return Object.keys(o); };
  const same = (a, b) => J(a) === J(b);
  // a trade's drops: {team: [player ids]}, at most 8 a team (undefined = none)
  const badDrop = (d) => d !== undefined && (!d || typeof d !== 'object' || Array.isArray(d) || Object.keys(d).some((t) => !Array.isArray(d[t]) || d[t].length > 8 || d[t].some((x) => typeof x !== 'string' || x.length > 40)));
  const asList = (t) => (Array.isArray(t) ? t : [t]);
  const nowMs = () => Date.now();

  function check(before, after, T, prev) {
    const DP = app(), E = DP.E, FX = DP.FX, SY = DP.FXSYNC, U = DP.U;
    const strip = (d) => { const o = {}; Object.keys(d || {}).forEach((k) => { if (!PERSONAL[k]) o[k] = d[k]; }); return o; };
    const changed = keysOf(before, after).filter((k) => !PERSONAL[k] && !same(before[k], after[k]));
    if (!changed.length) return '';
    // an undo: the league put back exactly as it was before this team's own last change, with nothing in between
    if (prev && prev.team === T && SY.eq(strip(after), strip(prev.doc))) return '';
    const bad = changed.filter((k) => !MANAGER_KEYS[k]);
    if (bad.length) return 'only the commissioner can change ' + (WORDS[bad[0]] || bad[0]);
    const nm = (t) => U.teamName(t), pn = (id) => (E.byId[id] ? E.byId[id].n : 'player ' + id);
    const B = SY.clone(before), A = SY.clone(after);
    const ownerOf = (s, id) => (Object.prototype.hasOwnProperty.call(s.own || {}, id) ? s.own[id] : (E.byId[id] && E.byId[id].gm) || null);
    const at = (s) => FX._set(SY.clone(s));   // the app's rule functions on this version of the league

    // ---------------------------------------------------------------- trades
    const tB = {}, tA = {}; (B.trades || []).forEach((x) => { tB[x.id] = x; }); (A.trades || []).forEach((x) => { tA[x.id] = x; });
    const moves = { p: {}, pk: {}, cap: false }, touched = {};   // what trades going through in this change may move
    let why = '', backedOut = false;
    at(B);
    const reviewOn = B.set && (B.set.tradeReview === 'commish' || B.set.tradeReview === 'vote');
    const done = [], accepted = [];
    Object.keys(tA).forEach((id) => {
      if (why) return;
      const a = tA[id], b = tB[id];
      if (!b) {   // a new offer: from my team, pending, and able to go through as things stand
        if (a.from !== T) { why = 'an offer can only come from your own team'; return; }
        if (a.status !== 'pending' || a.acc || a.votes || (a.atS !== undefined && a.atS !== 'pending') || a.at !== undefined) { why = 'a new offer starts out pending'; return; }
        if (!FX.tradeIn(a, T)) { why = 'your team must be in the trade'; return; }
        if (badDrop(a.drop)) { why = 'a trade\'s drops are a list of players for each team'; return; }
        if (a.drop && Object.keys(a.drop).some((t) => t !== T)) { why = 'you can only choose drops for your own team'; return; }
        const blk = FX.tradeBlock(a); if (blk) { why = 'this trade can\'t happen: ' + blk; return; }
        return;
      }
      if (same(a, b)) return;
      const party = FX.tradeIn(b, T);
      const terms = (x) => J([x.from, x.to, x.give, x.get, x.teams, x.legs, x.d, x.msg, x.counterOf]);
      if (terms(a) !== terms(b)) { why = 'the terms of an offer can\'t be changed once it is sent (make a counter-offer)'; return; }
      const fields = keysOf(a, b).filter((k) => !same(a[k], b[k]));
      // a vote on a trade under review: my own vote only, and only when my team isn't in it
      const vOnly = fields.every((k) => k === 'votes');
      if (vOnly) {
        const vk = keysOf(a.votes, b.votes).filter((k) => !same((a.votes || {})[k], (b.votes || {})[k]));
        if (vk.some((k) => k !== T) || party || b.status !== 'review') why = 'you can only cast your own team\'s vote on a trade under review that you are not part of';
        return;
      }
      if (!party) {
        // another deal's player or pick went in a trade that I accepted in this same change: that offer closes
        if (a.status === 'expired' && b.status === 'pending') { touched[id] = a; return; }
        why = 'you are not part of that trade'; return;
      }
      if (fields.some((k) => ['status', 'reply', 'acc', 'reviewUntil', 'done', 'auto', 'drop', 'wdBy', 'at', 'atS'].indexOf(k) < 0)) { why = 'that part of a trade can\'t be changed'; return; }
      // when the trade last changed status: stamped by the app making the change, with the status it changed to, now
      if ((fields.indexOf('at') >= 0 || fields.indexOf('atS') >= 0) && (a.atS !== a.status || !(Math.abs(Date.parse(a.at) - nowMs()) < 15 * 60e3))) { why = 'a trade\'s time of change is set when its status changes'; return; }
      // only the time stamped (a change the server's clock made, e.g. an offer it closed, seen by a team in the deal)
      if (fields.every((k) => k === 'at' || k === 'atS')) return;
      if (fields.indexOf('wdBy') >= 0 && (a.wdBy !== T || a.status !== 'withdrawn')) { why = 'only the team that withdraws or backs out is named as doing it'; return; }
      const ak = keysOf(a.acc, b.acc).filter((k) => !same((a.acc || {})[k], (b.acc || {})[k]));
      if (ak.some((k) => k !== T)) { why = 'you can only say yes for your own team'; return; }
      const s0 = b.status, s1 = a.status, waiting = FX.tradeAwaits(b, T);
      // the players a team drops to make room if the deal goes through: its own choice, made when it says yes
      const dk = keysOf(a.drop, b.drop).filter((k) => !same((a.drop || {})[k], (b.drop || {})[k]));
      if (dk.length && (dk.some((k) => k !== T) || !waiting || s0 !== 'pending' || badDrop(a.drop))) { why = 'you can only choose your own team\'s drops, when you say yes to the deal'; return; }
      if (s0 === s1) { if (!(ak.length && waiting)) why = 'that offer isn\'t waiting for your answer'; return; }
      if (s1 === 'declined' && waiting) return;
      if (s1 === 'countered' && waiting) return;
      if (s1 === 'withdrawn' && ((s0 === 'pending' && (b.from === T || (b.acc || {})[T])) || s0 === 'review')) { if (s0 === 'review') backedOut = true; return; }
      if (s1 === 'expired' && s0 === 'pending') { touched[id] = a; return; }
      if ((s1 === 'review' || s1 === 'done') && s0 === 'pending') {
        const others = FX.parties(b).filter((t) => t !== b.from && t !== T);
        if (!waiting) { why = 'that offer isn\'t waiting for your answer'; return; }
        if (others.some((t) => !(a.acc || {})[t])) { why = 'every team in the deal has to say yes first'; return; }
        if (s1 === 'done' && reviewOn) { why = 'accepted trades wait for ' + (B.set.tradeReview === 'vote' ? 'the league vote' : 'the commissioner\'s review'); return; }
        if (s1 === 'review' && !reviewOn) { why = 'trades in this league go through when accepted'; return; }
        const b2 = Object.assign({}, b, a.drop ? { drop: a.drop } : {});
        const blk = FX.tradeBlock(b2, true); if (blk) { why = 'this trade can\'t go through: ' + blk; return; }
        (s1 === 'done' ? done : accepted).push(b2);
        return;
      }
      why = 'you can\'t move a trade from ' + s0 + ' to ' + s1;
    });
    if (why) return why;
    if (Object.keys(tB).some((id) => !tA[id])) return 'trades can\'t be deleted';
    // offers closed because a deal took their players: only those that share a player or pick with that deal
    const gone = {}; done.concat(accepted).forEach((tr) => FX.tradeKeys(tr).forEach((k) => { if (k.indexOf('c:') !== 0) gone[k] = 1; }));
    if (Object.keys(touched).some((id) => !FX.tradeKeys(tB[id]).some((k) => gone[k]))) return 'only offers that share a player or pick with the deal you accepted close with it';
    done.forEach((tr) => FX.legs(tr).forEach((l) => {
      if (l.k.indexOf('p:') === 0) moves.p[l.k.slice(2)] = l; else if (l.k.indexOf('c:') === 0) moves.cap = true; else moves.pk[l.k.slice(2)] = l;
    }));
    moves.dp = {};
    done.forEach((tr) => Object.keys(tr.drop || {}).forEach((t) => (tr.drop[t] || []).forEach((id) => { moves.dp[id] = t; })));

    // ---------------------------------------------------------------- players: who owns them, their slots and contracts
    const pids = keysOf(B.own, A.own, B.slot, A.slot, B.k, A.k, B.block, A.block).filter((id) => !same((B.own || {})[id], (A.own || {})[id]) || !same((B.slot || {})[id], (A.slot || {})[id]) || !same((B.k || {})[id], (A.k || {})[id]) || !same((B.block || {})[id], (A.block || {})[id]));
    const drafted = {};
    const dB = B.dr, dA = A.dr;
    if (dA && dB && (dA.picks || []).length > (dB.picks || []).length) (dA.picks || []).slice((dB.picks || []).length).forEach((x) => { if (x.pid) drafted[x.pid] = x.owner; });
    const adds = [], drops = [], xd = [];   // xd: another team's players it drops in a deal going through now
    for (const id of pids) {
      const o0 = ownerOf(B, id), o1 = ownerOf(A, id), p = E.byId[id];
      if (o0 !== o1) {
        const mv = moves.p[id];
        if (mv && mv.f === o0 && mv.t === o1) continue;
        if (o0 && !o1 && o0 !== T && moves.dp[id] === o0) { xd.push(id); continue; }
        if (o0 === T && !o1) { drops.push(id); continue; }
        if (!o0 && o1 === T && drafted[id] === T) continue;
        if (!o0 && o1 === T) { adds.push(id); continue; }
        return o0 && o0 !== T ? pn(id) + ' is on ' + nm(o0) + ': only a trade they agree to can move him' : 'you can only add players to your own team';
      }
      if (o1 !== T && !moves.p[id]) return pn(id) + ' is on ' + (o1 ? nm(o1) : 'no team') + ': you can only change your own players';
      // my own player: the slot and the trading block are mine to set; his contract isn't (the commissioner's)
      if (!same((B.k || {})[id], (A.k || {})[id]) && !moves.p[id] && !(drafted[id] === T)) return 'contracts are set by the league (the commissioner), not by a manager: ' + pn(id);
      if (p && A.slot && A.slot[id] && A.slot[id] !== (B.slot || {})[id] && !moves.p[id]) { at(B); const w = FX.canSlot(p, A.slot[id]); if (w) return String(w).replace(/<[^>]+>/g, ''); }
    }
    // an add: not on waivers (claims settle those), contract at the league's FA terms, room and cap space (the app's
    // FX.canAdd, judged on the league before the move, with the player dropped for him)
    for (const id of adds) {
      const p = E.byId[id]; if (!p) return 'no such player';
      at(B);
      if (FX.onWaivers(p)) return pn(id) + ' is on waivers: put in a claim';
      const drop = drops.length === 1 ? E.byId[drops[0]] : null;
      const w = FX.canAdd(T, p, drop, false); if (w) return String(w).replace(/<[^>]+>/g, '');
      const k1 = (A.k || {})[id], set = B.set || {}, mnr = FX.mnrAdd(p);
      if (!k1 || (mnr ? !(k1.ct === 'MNR' && same(k1.cy, [0])) : !(k1.ct === 'FA' && same(k1.cy, [set.faSalary])))) return 'a free agent signs at the league\'s terms (' + (mnr ? 'MNR, $0' : 'FA, the minimum') + ')';
    }
    // a player promised in a deal under review (traded in it, or one of its drops) stays until the deal is settled
    if (drops.length) { at(B); for (const id of drops) { const pr = FX.promised(id); if (pr) return pn(id) + ' is ' + pr + ': he can\'t be dropped until that deal is settled'; } }
    // a drop: waivers start for the period the league sets (an app that was offline sends it a little later)
    const wh = +(B.set || {}).waiverHours || 0;
    for (const id of drops.concat(xd)) {
      const w = (A.wv || {})[id], u = w ? Date.parse(w.until) : NaN, ft = ownerOf(B, id);
      if (wh > 0 && !(w && w.from === ft && u <= nowMs() + wh * 3600e3 + 10 * 60e3 && u >= nowMs() + wh * 1800e3)) return pn(id) + ' goes on waivers for the league\'s waiver period (' + wh + ' h) when dropped';
    }
    // dead cap: only mine, and exactly what dropping those players adds by the league's rules (the app's own FX.drop,
    // run here on the league as it was)
    if (!same(B.dead, A.dead)) {
      const dropT = {}; drops.forEach(() => { dropT[T] = 1; }); xd.forEach((id) => { dropT[ownerOf(B, id)] = 1; });
      const chg = keysOf(B.dead, A.dead).filter((t) => !same((B.dead || {})[t], (A.dead || {})[t]));
      if (!chg.length || chg.some((t) => !dropT[t])) return 'dead cap is set by the league\'s rules, not by a manager';
      at(B); drops.concat(xd).forEach((id) => { if (E.byId[id]) FX.drop(E.byId[id]); });
      const cut = (l) => (l || []).map((x) => [x.n, (x.amt || []).map((v) => Math.round(v * 100))]);
      if (chg.some((t) => !same(cut(FX.st().dead[t]), cut((A.dead || {})[t])))) return 'dead cap for the players dropped is set by the league\'s rules';
    }
    // waivers: an entry appears when I drop a player, goes when he's added; nothing else
    for (const id of keysOf(B.wv, A.wv)) {
      if (same((B.wv || {})[id], (A.wv || {})[id])) continue;
      if ((A.wv || {})[id] && (drops.indexOf(id) >= 0 || xd.indexOf(id) >= 0)) continue;
      if (!(A.wv || {})[id] && (adds.indexOf(id) >= 0 || drafted[id] === T || moves.p[id])) continue;
      return 'waivers are run by the league clock';
    }
    // the trading block: my players; my own note
    for (const id of keysOf(B.block, A.block)) if (!same((B.block || {})[id], (A.block || {})[id]) && ownerOf(B, id) !== T && ownerOf(A, id) !== T && !(moves.p[id] && !(A.block || {})[id])) return pn(id) + ' isn\'t yours to put on the trading block';
    for (const t of keysOf(B.bnote, A.bnote)) if (!same((B.bnote || {})[t], (A.bnote || {})[t]) && t !== T) return 'you can only write your own team\'s trading block note';
    // picks and traded cap: only as a trade going through says
    for (const k of keysOf(B.pk, A.pk)) if (!same((B.pk || {})[k], (A.pk || {})[k]) && !(moves.pk[k] && (A.pk || {})[k] === moves.pk[k].t)) return 'draft picks change hands only in a trade';
    if (!same(B.capX, A.capX) && !moves.cap) return 'cap space changes hands only in a trade';
    // after the change: no team over the cap or the roster limit because of it (more over than before)
    at(A); const capA = {}, nA = {}; E.teams.forEach((t) => { capA[t] = FX.cap(t).space; nA[t] = FX.nonMinors(t); });
    at(B);
    if (!done.length) {   // a trade going through was checked as a whole (FX.tradeBlock)
      if (capA[T] < -1e-6 && capA[T] < FX.cap(T).space - 1e-6) return 'that would put ' + nm(T) + ' over the cap (' + U.m(capA[T], 2) + ')';
      if (nA[T] > B.set.rosterMax && nA[T] > FX.nonMinors(T)) return 'that would put ' + nm(T) + ' over the active roster limit (' + B.set.rosterMax + ')';
    }
    // the lineup: no more starters in a slot than the league has (more than before, when it was already over)
    // (players arriving in a trade land where the app puts them, on the bench, so they aren't counted)
    const LU = (B.set || {}).lineup || {}, cnt = (s) => { const o = {}; Object.keys(s.slot || {}).forEach((id) => { if (ownerOf(s, id) === T && !moves.p[id]) o[s.slot[id]] = (o[s.slot[id]] || 0) + 1; }); return o; };
    const c0 = cnt(B), c1 = cnt(A);
    for (const sl of ['F', 'D', 'G', 'BN']) if (LU[sl] !== undefined && (c1[sl] || 0) > LU[sl] && (c1[sl] || 0) > (c0[sl] || 0)) return 'your lineup has room for ' + LU[sl] + ' in ' + sl;

    // ---------------------------------------------------------------- waiver claims: mine only
    const cl = (s) => (s.claims || []).map(J);
    const cB = cl(B), cA = cl(A), others = (arr) => arr.filter((c) => JSON.parse(c).team !== T).sort();
    if (!same(others(cB), others(cA))) {
      // a claim settles (or goes) when its player is added by someone: the add above was checked
      const settled = (c) => { const x = JSON.parse(c); return adds.indexOf(x.add) >= 0 || moves.p[x.add] || drafted[x.add]; };
      if (!same(others(cB).filter((c) => !settled(c)), others(cA))) return 'you can only put in or take back your own waiver claims';
    }
    for (const c of cA) {
      if (cB.indexOf(c) >= 0) continue;
      const x = JSON.parse(c); if (x.team !== T) continue;
      const w = (B.wv || {})[x.add];
      if (w && w.from === T && Date.parse(w.until) > nowMs()) return 'you dropped ' + pn(x.add) + ': you can\'t claim him back while he is on waivers';
      if (ownerOf(B, x.add)) return pn(x.add) + ' isn\'t a free agent';
      if (x.drop && ownerOf(B, x.drop) !== T) return 'a claim can only drop one of your own players';
    }

    // ---------------------------------------------------------------- the message board
    const key = (p) => p.id || (p.d + '|' + p.who + '|' + p.t);
    const bB = {}, bA = {}; (B.board || []).forEach((p) => { bB[key(p)] = p; }); (A.board || []).forEach((p) => { bA[key(p)] = p; });
    // only the oldest posts go, and only to keep the last 300
    const removed = (B.board || []).filter((p) => !bA[key(p)]);
    if (removed.length && ((A.board || []).length < 300 || (B.board || []).slice(0, removed.length).map(key).join() !== removed.map(key).join())) return 'posts can\'t be deleted';
    // what a manager writes has the app's own length limits (a post 400 characters, a poll question 200, ...), with room
    const long = (x, n) => typeof x === 'string' ? x.length > n : x !== undefined && x !== null && JSON.stringify(x).length > n + 2;
    let pollClosed = false;
    for (const k of Object.keys(bA)) {
      const a = bA[k], b = bB[k];
      if (!b || same(a, b)) continue;
      const f = keysOf(a, b).filter((x) => !same(a[x], b[x]));
      if (f.some((x) => ['re', 'rx', 'poll'].indexOf(x) < 0)) return 'you can\'t edit someone\'s post';
      const r0 = b.re || [], r1 = a.re || [];
      if (!same(r1.slice(0, r0.length), r0) || r1.slice(r0.length).some((r) => r.who !== T)) return 'you can only add replies as your own team';
      if (r1.slice(r0.length).some((r) => long(r.t, 400))) return 'a reply is at most 400 characters';
      for (const e of keysOf(a.rx, b.rx)) {
        if (e.length > 8) return 'that isn\'t a reaction';
        const x0 = ((b.rx || {})[e] || []).slice().sort(), x1 = ((a.rx || {})[e] || []).slice().sort();
        const diffT = x0.filter((t) => x1.indexOf(t) < 0).concat(x1.filter((t) => x0.indexOf(t) < 0));
        if (diffT.some((t) => t !== T)) return 'you can only react as your own team';
      }
      if (!same(a.poll, b.poll)) {
        const p0 = b.poll || {}, p1 = a.poll || {};
        if (!same([p0.q, p0.opts], [p1.q, p1.opts])) return 'a poll\'s question can\'t be changed';
        const vk = keysOf(p0.votes, p1.votes).filter((t) => !same((p0.votes || {})[t], (p1.votes || {})[t]));
        if (vk.some((t) => t !== T)) return 'you can only vote for your own team';
        if (vk.length && p0.closed) return 'that poll is closed';
        if (vk.length && !(typeof p1.votes[T] === 'undefined' || (p1.votes[T] >= 0 && p1.votes[T] < (p0.opts || []).length && p1.votes[T] % 1 === 0))) return 'no such choice';
        if (!same(p0.closed, p1.closed)) { if (p0.closed || b.who !== T) return 'only the poll\'s author or the commissioner can close it'; pollClosed = true; }
      }
    }
    const draftDone = !!(dB && dA && dA.done && !dB.done);
    for (const k of Object.keys(bA)) {
      const a = bA[k]; if (bB[k]) continue;
      if (a.who !== T && !(a.who === '' && a.sys)) return 'you can only post as your own team';
      if (a.who === '') {   // a line from the league itself: only the ones a manager's own move makes
        const t = String(a.t || '');
        const ok = (done.length && t.indexOf('🔁 Trade: ') === 0) || (pollClosed && t.indexOf('📊 Poll closed: ') === 0) ||
          (draftDone && t === '🎯 The prospect draft is complete.') || (backedOut && t.indexOf(nm(T) + ' backed out of a trade with ') === 0);
        if (!ok) return 'messages from the league come from the league itself, not from a manager';
      }
      if (a.cm) return 'only the commissioner can post a league vote';
      if (a.ann) return 'only the commissioner can post an announcement';
      if (long(a.t, a.who === '' ? 2000 : 400)) return 'a post is at most 400 characters';
      if (a.poll) {
        if (Object.keys(a.poll.votes || {}).length || a.poll.closed) return 'a new poll starts with no votes';
        if (long(a.poll.q, 200) || !Array.isArray(a.poll.opts) || a.poll.opts.length < 2 || a.poll.opts.length > 6 || a.poll.opts.some((o) => long(o, 80))) return 'a poll has a question of up to 200 characters and 2 to 6 choices';
      }
      if (a.re || a.rx) return 'a new post starts with no replies';
    }
    if (keysOf(B.bnote, A.bnote).some((t) => long((A.bnote || {})[t], 200))) return 'a trading block note is at most 120 characters';
    for (const id of Object.keys(tA)) if (!tB[id] && (long(tA[id].msg, 300) || long(tA[id].reply, 300) || JSON.stringify(tA[id]).length > 4000)) return 'an offer\'s message is at most 200 characters';
    for (const id of Object.keys(tA)) if (tB[id] && !same(tA[id].reply, tB[id].reply) && long(tA[id].reply, 300)) return 'a reply to an offer is at most 300 characters';

    // ---------------------------------------------------------------- the league log: new lines only, mine
    const lk = (e) => J([e.d, e.kind, e.t]);
    const lB = (B.log || []).map(lk), lA = (A.log || []).map(lk), setB = new Set(lB);
    const newL = (A.log || []).filter((e) => !setB.has(lk(e)));
    const keptL = lA.filter((x) => setB.has(x));
    if (keptL.join() !== lB.slice(0, keptL.length).join()) return 'the league log can\'t be rewritten';
    if (keptL.length < lB.length && lA.length < 400) return 'the league log can\'t be rewritten';
    for (const e of newL) if (asList(e.team).indexOf(T) < 0) return 'a line in the league log can only be about your own team';
    if (newL.some((e) => long(e.t, 2000))) return 'a line in the league log is at most 2,000 characters';
    // a line's undo record (what the commissioner's Reverse puts back) must be exactly what this change did, so a made-up
    // record can't trick a reversal into moving someone else's player, dead cap, pick or cap space
    if (newL.some((e) => e.rev)) {
      const stB = {}, stA = {};
      at(B); pids.forEach((id) => { stB[id] = FX.pState(id); });
      at(A); pids.forEach((id) => { stA[id] = FX.pState(id); });
      const doneIds = done.map((tr) => tr.id);
      for (const e of newL) {
        const r = e.rev; if (!r) continue;
        if (typeof r !== 'object' || r.done) return 'a log line\'s undo record can only describe this change';
        for (const x of r.ps || []) if (pids.indexOf(x.id) < 0 || !same(stB[x.id], x.b) || !same(stA[x.id], x.a)) return 'a log line\'s undo record can only describe this change';
        for (const x of r.dead || []) {
          const inA = ((A.dead || {})[x.t] || []).some((d) => d.rv === x.id), inB = ((B.dead || {})[x.t] || []).some((d) => d.rv === x.id);
          if ((x.t !== T && !xd.some((id) => ownerOf(B, id) === x.t)) || !inA || inB) return 'a log line\'s undo record can only describe this change';
        }
        for (const x of r.pk || []) if (!moves.pk[x.key] || !same((B.pk || {})[x.key], x.b) || !same((A.pk || {})[x.key], x.a)) return 'a log line\'s undo record can only describe this change';
        if (r.cap) {
          if (!done.length || typeof r.cap !== 'object') return 'a log line\'s undo record can only describe this change';
          for (const t of keysOf(r.cap, B.capX, A.capX)) if (Math.abs(((A.capX || {})[t] || 0) - ((B.capX || {})[t] || 0) - (+r.cap[t] || 0)) > 0.011) return 'a log line\'s undo record can only describe this change';
        }
        if (r.tr && doneIds.indexOf(r.tr) < 0) return 'a log line\'s undo record can only describe this change';
      }
    }
    const oldSame = (A.log || []).filter((e) => setB.has(lk(e)));
    const byKey = {}; (B.log || []).forEach((e) => { byKey[lk(e)] = e; });
    if (oldSame.some((e) => { const b = byKey[lk(e)], dd = keysOf(e, b).filter((x) => !same(e[x], b[x])); return dd.length && !(dd.length === 1 && dd[0] === 'rev'); })) return 'the league log can\'t be rewritten';

    // ---------------------------------------------------------------- the auction room
    if (!same(B.au, A.au)) {
      const a0 = B.au, a1 = A.au;
      if (!a0 || !a1) return 'only the commissioner opens or closes the auction';
      const f = keysOf(a0, a1).filter((x) => !same(a0[x], a1[x]));
      const free = ['lots', 'nom', 'nomAt', 'mxT', 'tgT', 'mxAtT', 'lostT', 'log', 'gap'];
      if (f.some((x) => free.indexOf(x) < 0)) return 'only the league clock and the commissioner can change that part of the auction (' + f.filter((x) => free.indexOf(x) < 0)[0] + ')';
      for (const x of ['mxT', 'tgT', 'mxAtT', 'lostT']) for (const t of keysOf(a0[x], a1[x])) if (!same((a0[x] || {})[t], (a1[x] || {})[t]) && t !== T) return 'you can only set your own team\'s max bids';
      // when a max bid was set breaks a tie between equal maxes: it has to be now, not a time the app made up
      const at0 = (a0.mxAtT || {})[T] || {}, at1 = (a1.mxAtT || {})[T] || {};
      for (const id of keysOf(at0, at1)) if (at1[id] !== undefined && at1[id] !== at0[id] && !(Math.abs(at1[id] - nowMs()) < 60000)) return 'a max bid\'s time comes from the league clock';
      if (!a0.run) { if (f.some((x) => x === 'lots' || x === 'nom')) return 'the room is paused'; }
      at(B);
      const R = FX._room, lots0 = {}; (a0.lots || []).forEach((l) => { lots0[l.id] = l; });
      const clockMs = (+(B.set || {}).clock || 0) * 1000 + 5000;
      const mx = (t, id) => (((a1.mxT || {})[t] || {})[id] || ((a1.tgT || {})[t] || {})[id] || 0);
      let noms = 0;
      for (const l of a1.lots || []) {
        const b = lots0[l.id];
        if (!b) {
          noms++;
          if (a0.order[a0.nom % a0.order.length] !== T || l.nomBy !== T) return 'it\'s not your turn to nominate';
          if ((a0.sold || []).some((x) => x.id === l.id) || (a0.pool || []).indexOf(l.id) < 0) return pn(l.id) + ' isn\'t in this auction';
          if (l.ends > nowMs() + clockMs) return 'a lot\'s clock can\'t be longer than the league\'s';
          if (l.by !== T && mx(l.by, l.id) < l.bid - 1e-9) return 'a bid for another team only comes from its own max bid';
          if (l.bid > R.maxBid(l.by) + 1e-9) return 'above ' + nm(l.by) + '\'s max bid';
          continue;
        }
        if (same(l, b)) continue;
        const lf = keysOf(l, b).filter((x) => !same(l[x], b[x]));
        if (lf.some((x) => ['bid', 'by', 'n', 'ends', 'hist'].indexOf(x) < 0)) return 'that part of a lot can\'t be changed';
        if (!(l.bid > b.bid)) return 'a bid has to be higher than the last one';
        if (l.by !== T && mx(l.by, l.id) < l.bid - 1e-9) return 'a bid for another team only comes from its own max bid';
        if (l.bid > R.maxBid(l.by, b) + 1e-9 && l.bid > R.maxBid(l.by, l) + 1e-9) return 'above ' + nm(l.by) + '\'s max bid';
        if (l.ends < b.ends || l.ends > Math.max(b.ends, nowMs() + clockMs)) return 'a lot\'s clock can\'t be changed by hand';
        if (b.ends <= nowMs() - 2000) return 'the clock on ' + pn(l.id) + ' has run out';
      }
      if ((a0.lots || []).some((l) => !(a1.lots || []).some((x) => x.id === l.id))) return 'only the league clock closes a lot';
      if (noms > 1 || (noms && a1.nom !== (a0.nom + 1) % a0.order.length) || (!noms && a1.nom !== a0.nom)) return 'nominations go in turn';
    }

    // ---------------------------------------------------------------- queues lined up before the draft room opens
    if (!same(B.dq, A.dq)) {
      if (keysOf(B.dq, A.dq).some((x) => x !== 'qT' && !same((B.dq || {})[x], (A.dq || {})[x]))) return 'you can only set your own team\'s queue';
      for (const t of keysOf((B.dq || {}).qT, (A.dq || {}).qT)) {
        const q1 = ((A.dq || {}).qT || {})[t];
        if (same(((B.dq || {}).qT || {})[t], q1)) continue;
        if (t !== T) return 'you can only set your own team\'s queue';
        if (q1 !== undefined && (!Array.isArray(q1) || q1.length > 300 || q1.some((k) => typeof k !== 'string' || k.length > 120))) return 'a draft queue is a list of prospects';
      }
    }

    // ---------------------------------------------------------------- the draft room
    if (!same(dB, dA)) {
      if (!dB || !dA) return 'only the commissioner opens or resets the draft';
      const f = keysOf(dB, dA).filter((x) => !same(dB[x], dA[x]));
      const free = ['picks', 'i', 'ends', 'otcAt', 'over', 'qT', 'autoT', 'order'];
      if (f.some((x) => free.indexOf(x) < 0)) return 'only the league clock and the commissioner can change that part of the draft (' + f.filter((x) => free.indexOf(x) < 0)[0] + ')';
      for (const x of ['qT', 'autoT']) for (const t of keysOf(dB[x], dA[x])) {
        if (same((dB[x] || {})[t], (dA[x] || {})[t]) || t === T) continue;
        // making a pick takes it out of the picking team's own queue
        if (x === 'qT' && (dA.picks || []).length === (dB.picks || []).length + 1) { const pk = dA.picks[dA.picks.length - 1]; if (pk.owner === t && same(((dB.qT || {})[t] || []).filter((k) => k !== pk.key), (dA.qT || {})[t] || [])) continue; }
        return 'you can only set your own team\'s queue and auto-draft';
      }
      const np = (dA.picks || []).length - (dB.picks || []).length;
      if (np < 0 || !same((dA.picks || []).slice(0, (dB.picks || []).length), dB.picks || [])) return 'picks can\'t be taken back (the commissioner can reset the draft)';
      if (np > 1) return 'one pick at a time';
      if (np === 1) {
        const x = dA.picks[dA.picks.length - 1], o = dB.order[dB.i];
        if (!dB.run) return 'the draft is paused';
        if (!o || o.owner !== T || x.owner !== T || x.i !== dB.i) return 'it\'s not your pick';
        if (dB.live) return 'on league night the commissioner\'s screen makes the picks';
        at(B);
        const av = FX._room.avail().filter((y) => y.key === x.key)[0];
        if (!av) return x.name + ' isn\'t available';
        if ((av.p ? av.p.id : null) !== (x.pid || null)) return 'that pick doesn\'t match the player';
        if (dA.i !== dB.i + 1) return 'picks go in order';
      } else if (!same(dA.i, dB.i) || !same(dA.ends, dB.ends) || !same(dA.over, dB.over) || !same(dA.otcAt, dB.otcAt)) return 'only the league clock moves the draft along';
      if (!same(dA.order, dB.order)) {
        // a pick traded while the draft is on: the order follows the pick (a trade checked above)
        const bad2 = (dA.order || []).some((o, i) => { const o0 = (dB.order || [])[i]; if (same(o, o0)) return false; const pk = o0 && o0.pk ? E.pickKey(o0.pk) : null; return !(pk && moves.pk[pk] && o.owner === moves.pk[pk].t); });
        if (bad2) return 'the draft order changes only when a pick is traded';
      }
    }

    // ---------------------------------------------------------------- the offseason decisions: my players, until locked
    if (!same(B.off, A.off)) {
      const o0 = B.off || {}, o1 = A.off || {};
      if (keysOf(o0, o1).some((x) => x !== 'dec' && x !== 'lk' && !same(o0[x], o1[x]))) return 'only the commissioner can close or reopen the offseason decisions for every team';
      if (o0.locked) return 'the commissioner has closed the offseason decisions';
      if (keysOf(o0.lk, o1.lk).some((t) => t !== T && !same((o0.lk || {})[t], (o1.lk || {})[t]))) return 'you can lock in or unlock only your own team\'s decisions';
      const chgd = keysOf(o0.dec, o1.dec).filter((id) => !same((o0.dec || {})[id], (o1.dec || {})[id]));
      for (const id of chgd) if (ownerOf(B, id) !== T) return pn(id) + ' isn\'t yours to decide on';
      // locked in: nothing changes until the team unlocks (its own change, on its own)
      if (chgd.length && (o0.lk || {})[T] && (o1.lk || {})[T]) return 'your decisions are locked in: unlock them first';
      // each call is one of the options the app offers for that player (the league's prices, not a typed one)
      if (chgd.length) {
        at(B); const xs = {}; FX.decisionsOf(T).forEach((x) => { xs[x.p.id] = x; });
        const near = (a, b) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 0.0005;
        const okCall = (x, c) => {
          if (!c || typeof c !== 'object' || Array.isArray(c)) return false;
          if (Object.keys(c).some((k) => ['walk', 'release', 'elc', 'L', 'price', 't'].indexOf(k) < 0)) return false;
          if (c.t !== undefined && c.t !== T) return false;
          const n = Object.keys(c).filter((k) => k !== 't').sort().join(',');
          if (x.kind === 'rfa' || x.kind === 'elc') return (n === 'walk' && c.walk === 1) || (n === 'L,price' && x.d.opts.some((o) => o.L === c.L && near(o.price, c.price)));
          if (x.kind === 'grad') return (n === 'release' && c.release === 1) || (n === 'elc' && (c.elc === 1 || c.elc === 2));
          return false;   // a free agent-to-be has no call to make: he goes to the auction
        };
        for (const id of chgd) {
          const c = (o1.dec || {})[id];
          if (c === undefined) continue;   // a call taken back: the model's stands
          if (!xs[id]) return pn(id) + ' has no contract decision to make this offseason';
          if (!okCall(xs[id], c)) return 'that isn\'t one of the contract options for ' + pn(id) + ' (the league\'s prices only)';
        }
      }
    }
    return '';
  }
  return { check };
}
module.exports = { make };
