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
 *   auction     nominate on his turn, bid as himself, set his own max bids and targets; never close a lot, sell a
 *               player, change a budget or bid for another team (the server answers with the other teams' max bids)
 *   draft       pick on his own turn from the pool, keep his own queue and auto-draft setting
 *   offseason   decide on his own players' contracts, one of the options the app offers at the league's prices, until
 *               he locks them in (unlocking is a change of its own) or the commissioner closes the decisions
 *   undo        take back his own last change while nothing else has happened since (not a trade, a pick or a bid)
 * Everything else (league settings, other teams' players, contracts, dead cap, budgets, the log's history) is the
 * commissioner's. The commissioner and the league clock are not checked here.
 *
 * A trade that goes through, or a draft pick, is carried out again here by the app's own code (FX.execTrade, the draft
 * room's makePick) on the league as it was, acting as that team. What that moves (players, contracts, slots, picks,
 * traded cap, dead cap, waivers, the log line and the board post) is the league the change has to match; anything else
 * in the change is judged as one of the team's own moves on that league. (A rules audit in December 2026 found that a
 * completing trade or a pick could carry other things with it, among 28 findings: tools/test/check_guard.js runs them.) */
'use strict';
const PERSONAL = { n: 1, watch: 1, seen: 1, msgN: 1 };
const MANAGER_KEYS = { slot: 1, own: 1, k: 1, dead: 1, wv: 1, log: 1, board: 1, claims: 1, trades: 1, block: 1, bnote: 1, au: 1, dr: 1, dq: 1, off: 1, pk: 1, capX: 1 };
const WORDS = { set: 'league settings', wprio: 'the waiver priority', season: 'the season playout', nudged: 'lineup reminders', nextSched: 'next season\'s schedule', roll: 'the opening rosters for next season', hist: 'the league\'s history' };
// the log lines a manager's own moves write (fx-core.js adds, drops and claims; fx-trade.js trades, offers and votes),
// and what they carry. A commissioner's line (kind 'commish', a 'cm' record) is the commissioner's alone.
const LOG_KINDS = { add: 1, drop: 1, claim: 1, trade: 1, offer: 1, vote: 1 };
const LOG_FIELDS = { d: 1, kind: 1, team: 1, t: 1, id: 1, why: 1, rev: 1, tid: 1, priv: 1 };
const POST_FIELDS = { id: 1, d: 1, who: 1, t: 1, sys: 1, poll: 1 };   // FX.post, and a poll on it
// at most this many new items in one change ("Ask for offers" sends up to four offers at once, each with a log line)
const MAX_NEW = { log: 10, board: 5, trades: 10, replies: 3, claims: 60 };
const MIN15 = 15 * 60e3;

function make(app) {
  const J = (x) => JSON.stringify(x === undefined ? null : x);
  const keysOf = (...objs) => { const o = {}; objs.forEach((x) => Object.keys(x || {}).forEach((k) => { o[k] = 1; })); return Object.keys(o); };
  const same = (a, b) => J(a) === J(b);
  const has = (o, k) => !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
  // a missing entry in own isn't the same as null: missing = the real league's owner, null = no team (FX.ownerIn)
  const ownJ = (s, id) => (has(s.own, id) ? J(s.own[id]) : '-');
  // a trade's drops: {team: [player ids]}, at most 8 a team (undefined = none)
  const badDrop = (d) => d !== undefined && (!d || typeof d !== 'object' || Array.isArray(d) || Object.keys(d).some((t) => !Array.isArray(d[t]) || d[t].length > 8 || d[t].some((x) => typeof x !== 'string' || x.length > 40)));
  const asList = (t) => (Array.isArray(t) ? t : [t]);
  const nowMs = () => Date.now();
  const near = (a, b, ms) => typeof a === 'number' && typeof b === 'number' && isFinite(a) && isFinite(b) && Math.abs(a - b) <= ms;
  // a time the app stamps from the phone's own clock (which can be a little off): within 15 minutes of now
  const isNow = (iso, ms) => typeof iso === 'string' && near(Date.parse(iso), nowMs(), ms || MIN15);
  // two waiver entries the same, give or take when each app's clock started them
  const sameWv = (x, y) => (!x && !y) || (!!x && !!y && typeof x === 'object' && typeof y === 'object' && keysOf(x, y).every((k) => (k === 'until' ? near(Date.parse(x.until), Date.parse(y.until), MIN15) : same(x[k], y[k]))));
  const dups = (arr, key) => { const seen = {}; let n = 0; (Array.isArray(arr) ? arr : []).forEach((x) => { const k = key(x || {}); if (seen[k]) n++; seen[k] = 1; }); return n; };
  const short = (x, n) => typeof x === 'string' && x.length > 0 && x.length <= n;

  function check(before, after, T, prev) {
    const DP = app(), E = DP.E, FX = DP.FX, SY = DP.FXSYNC, U = DP.U;
    const strip = (d) => { const o = {}; Object.keys(d || {}).forEach((k) => { if (!PERSONAL[k]) o[k] = d[k]; }); return o; };
    const changed = keysOf(before, after).filter((k) => !PERSONAL[k] && !same(before[k], after[k]));
    if (!changed.length) return '';
    // an undo: the league put back exactly as it was before this team's own last change, with nothing in between. Not
    // for a change another team has a stake in (a trade accepted or done, a pick, a bid or a nomination): those are the
    // commissioner's to reverse. (The app offers Undo only on lineup moves, adds and drops.)
    if (prev && prev.team === T && SY.eq(strip(after), strip(prev.doc))) {
      const P = prev.doc, st = {};
      (P.trades || []).forEach((x) => { if (x) st[x.id] = x.status; });
      if ((before.trades || []).some((x) => x && x.status !== st[x.id] && (x.status === 'done' || x.status === 'review'))) return 'a trade can\'t be taken back with undo (the commissioner can reverse it from the league log)';
      if (((P.dr || {}).picks || []).length !== ((before.dr || {}).picks || []).length) return 'a draft pick can\'t be taken back with undo (the commissioner can)';
      const room = (a) => J(a ? [a.lots, a.sold, a.nom] : null);
      if (room(P.au) !== room(before.au)) return 'a bid or a nomination can\'t be taken back';
      return '';
    }
    const bad = changed.filter((k) => !MANAGER_KEYS[k]);
    if (bad.length) return 'only the commissioner can change ' + (WORDS[bad[0]] || bad[0]);
    const nm = (t) => U.teamName(t), pn = (id) => (E.byId[id] ? E.byId[id].n : 'player ' + id);
    const B = SY.clone(before), A = SY.clone(after);
    const ownerOf = (s, id) => (has(s.own, id) ? s.own[id] : (E.byId[id] && E.byId[id].gm) || null);
    const at = (s) => FX._set(SY.clone(s));   // the app's rule functions on this version of the league
    // the app's code acting as this team (whose app made the change): a trade settles its lineup, a pick its queue
    const asT = (fn) => { const was = FX.net; FX.net = Object.assign({}, was, { team: T, commish: false }); try { return fn(); } finally { FX.net = was; } };
    const long = (x, n) => typeof x === 'string' ? x.length > n : x !== undefined && x !== null && JSON.stringify(x).length > n + 2;
    for (const k of ['trades', 'log', 'board', 'claims']) if (B[k] !== undefined && A[k] !== undefined && !Array.isArray(A[k])) return 'that isn\'t a list';

    // ---------------------------------------------------------------- trades
    if (dups(A.trades, (x) => x.id) > dups(B.trades, (x) => x.id)) return 'two offers can\'t have the same id';
    const tB = {}, tA = {}; (B.trades || []).forEach((x) => { if (x && !has(tB, x.id)) tB[x.id] = x; }); (A.trades || []).forEach((x) => { if (x && !has(tA, x.id)) tA[x.id] = x; });
    if ((A.trades || []).some((x) => !x || typeof x !== 'object')) return 'that isn\'t an offer';
    const touched = {}, backedOut = [];
    let why = '';
    at(B);
    const reviewOn = B.set && (B.set.tradeReview === 'commish' || B.set.tradeReview === 'vote');
    const reviewMs = (+(FX.st().set || {}).reviewHours || 0) * 3600e3;
    const done = [], accepted = [];
    // every player, pick and cap amount moves between the teams in the deal (fx-trade.js FX.tradeStale says so too)
    const outsider = (tr) => { const P = FX.parties(tr), L = FX.legs(tr); return !Array.isArray(P) || P.length < 2 || P.some((t) => !E.rosters[t]) || new Set(P).size !== P.length || !Array.isArray(L) || L.some((l) => !l || P.indexOf(l.f) < 0 || P.indexOf(l.t) < 0 || l.f === l.t || typeof l.k !== 'string'); };
    let newT = 0;
    Object.keys(tA).forEach((id) => {
      if (why) return;
      const a = tA[id], b = tB[id];
      if (!b) {   // a new offer (FX.send): from my team, pending, dated now, and able to go through as things stand
        newT++;
        if (!short(a.id, 60)) { why = 'an offer needs an id'; return; }
        if (a.from !== T) { why = 'an offer can only come from your own team'; return; }
        if (a.status !== 'pending' || a.acc || a.votes || (a.atS !== undefined && a.atS !== 'pending') || a.at !== undefined || ['done', 'reviewUntil', 'auto', 'wdBy'].some((k) => a[k] !== undefined)) { why = 'a new offer starts out pending'; return; }
        if (!isNow(a.d)) { why = 'an offer is dated when it is sent'; return; }
        if (!FX.tradeIn(a, T)) { why = 'your team must be in the trade'; return; }
        if (outsider(a)) { why = 'a trade\'s players, picks and cap space can only move between the teams in it'; return; }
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
        else if (long((a.votes || {})[T], 20)) why = 'that isn\'t a vote';
        return;
      }
      if (!party) {
        // another deal's player or pick went in a trade that I accepted in this same change: that offer closes
        if (a.status === 'expired' && b.status === 'pending' && fields.every((k) => ['status', 'reply', 'at', 'atS'].indexOf(k) >= 0) && !long(a.reply, 400)) { touched[id] = a; return; }
        why = 'you are not part of that trade'; return;
      }
      if (fields.some((k) => ['status', 'reply', 'acc', 'reviewUntil', 'done', 'drop', 'wdBy', 'at', 'atS'].indexOf(k) < 0)) { why = 'that part of a trade can\'t be changed'; return; }
      // when the trade last changed status: stamped by the app making the change, with the status it changed to, now
      if ((fields.indexOf('at') >= 0 || fields.indexOf('atS') >= 0) && (a.atS !== a.status || !isNow(a.at))) { why = 'a trade\'s time of change is set when its status changes'; return; }
      // only the time stamped (a change the server's clock made, e.g. an offer it closed, seen by a team in the deal)
      if (fields.every((k) => k === 'at' || k === 'atS')) return;
      if (fields.indexOf('wdBy') >= 0 && (a.wdBy !== T || a.status !== 'withdrawn')) { why = 'only the team that withdraws or backs out is named as doing it'; return; }
      const ak = keysOf(a.acc, b.acc).filter((k) => !same((a.acc || {})[k], (b.acc || {})[k]));
      if (ak.some((k) => k !== T) || (ak.length && [1, undefined].indexOf((a.acc || {})[T]) < 0)) { why = 'you can only say yes for your own team'; return; }
      const s0 = b.status, s1 = a.status, waiting = FX.tradeAwaits(b, T);
      // the review window: set by the league's rules when the deal is accepted (commissioner review or a league vote)
      if (fields.indexOf('reviewUntil') >= 0 && !(s0 === 'pending' && s1 === 'review' && near(Date.parse(a.reviewUntil), nowMs() + reviewMs, MIN15))) { why = 'a trade\'s review window is set by the league (' + Math.round(reviewMs / 36e5) + ' h)'; return; }
      if (fields.indexOf('done') >= 0 && !(s1 === 'done' && isNow(a.done))) { why = 'a trade is marked done when it goes through'; return; }
      // the players a team drops to make room if the deal goes through: its own choice, made when it says yes
      const dk = keysOf(a.drop, b.drop).filter((k) => !same((a.drop || {})[k], (b.drop || {})[k]));
      if (dk.length && (dk.some((k) => k !== T) || !waiting || s0 !== 'pending' || badDrop(a.drop))) { why = 'you can only choose your own team\'s drops, when you say yes to the deal'; return; }
      if (s0 === s1) { if (!(ak.length && waiting)) why = 'that offer isn\'t waiting for your answer'; return; }
      if (s1 === 'declined' && waiting) return;
      if (s1 === 'countered' && waiting) return;
      if (s1 === 'withdrawn' && ((s0 === 'pending' && (b.from === T || (b.acc || {})[T])) || s0 === 'review')) { if (s0 === 'review') backedOut.push(b); return; }
      if (s1 === 'expired' && s0 === 'pending') { touched[id] = a; return; }
      if ((s1 === 'review' || s1 === 'done') && s0 === 'pending') {
        const others = FX.parties(b).filter((t) => t !== b.from && t !== T);
        if (!waiting) { why = 'that offer isn\'t waiting for your answer'; return; }
        if (others.some((t) => !(a.acc || {})[t])) { why = 'every team in the deal has to say yes first'; return; }
        if (s1 === 'done' && reviewOn) { why = 'accepted trades wait for ' + (B.set.tradeReview === 'vote' ? 'the league vote' : 'the commissioner\'s review'); return; }
        if (s1 === 'review' && !reviewOn) { why = 'trades in this league go through when accepted'; return; }
        if (s1 === 'review' && fields.indexOf('reviewUntil') < 0) { why = 'a trade\'s review window is set by the league'; return; }
        if (outsider(b)) { why = 'a trade\'s players, picks and cap space can only move between the teams in it'; return; }
        const b2 = Object.assign({}, b, a.drop ? { drop: a.drop } : {});
        const blk = FX.tradeBlock(b2, true); if (blk) { why = 'this trade can\'t go through: ' + blk; return; }
        (s1 === 'done' ? done : accepted).push(b2);
        return;
      }
      why = 'you can\'t move a trade from ' + s0 + ' to ' + s1;
    });
    if (why) return why;
    if (newT > MAX_NEW.trades) return 'at most ' + MAX_NEW.trades + ' offers at a time';
    if (Object.keys(tB).some((id) => !has(tA, id))) return 'trades can\'t be deleted';
    // offers closed because a deal took their players: only those that share a player or pick with that deal
    const gone = {}; done.concat(accepted).forEach((tr) => FX.tradeKeys(tr).forEach((k) => { if (k.indexOf('c:') !== 0) gone[k] = 1; }));
    if (Object.keys(touched).some((id) => !FX.tradeKeys(tB[id]).some((k) => gone[k]))) return 'only offers that share a player or pick with the deal you accepted close with it';

    // ---------------------------------------------------------------- a draft pick: on my turn, from the pool
    const dB = B.dr, dA = A.dr;
    const np = dA && dB && Array.isArray(dA.picks) ? dA.picks.length - (dB.picks || []).length : 0;
    let pickX = null;
    if (dA && dB && !same(dB, dA)) {
      if (!Array.isArray(dA.picks) || np < 0 || !same(dA.picks.slice(0, (dB.picks || []).length), dB.picks || [])) return 'picks can\'t be taken back (the commissioner can reset the draft)';
      if (np > 1) return 'one pick at a time';
      if (np === 1) {
        const x = dA.picks[dA.picks.length - 1] || {}, o = (dB.order || [])[dB.i];
        if (!dB.run || dB.done) return 'the draft is paused';
        if (!o || o.owner !== T || x.owner !== T || x.i !== dB.i) return 'it\'s not your pick';
        if (dB.live) return 'on league night the commissioner\'s screen makes the picks';
        if (done.length) return 'one move at a time: make the pick and the trade separately';
        at(B);
        pickX = FX._room.avail().filter((y) => y.key === x.key)[0];
        if (!pickX) return (x.name || 'that player') + ' isn\'t available';
        if ((pickX.p ? pickX.p.id : null) !== (x.pid || null)) return 'that pick doesn\'t match the player';
      }
    }

    // ---------------------------------------------------------------- the league as the app's own code leaves it
    // Z: the league before the change, with the trades that go through in it carried out and the pick made, by the app's
    // own code acting as this team. Whatever else differs between Z and the change is one of the team's own moves,
    // judged on Z below.
    let Z = B, simErr = '';
    const arrived = {};
    if (done.length || pickX) {
      asT(() => {
        at(B);
        for (const b2 of done) {
          const tr = (FX.st().trades || []).filter((x) => x && x.id === b2.id)[0];
          if (!tr) { simErr = 'no such trade'; return; }
          if (b2.drop) tr.drop = SY.clone(b2.drop); else delete tr.drop;
          const er = FX.execTrade(tr); if (er) { simErr = 'this trade can\'t go through: ' + er; return; }
          FX.legs(b2).forEach((l) => { if (l.k.indexOf('p:') === 0) arrived[l.k.slice(2)] = l.t; });
        }
        if (pickX) { const er = FX._room.makePick(pickX); if (er) { simErr = String(er); return; } }
        Z = SY.clone(FX.st());
      });
      if (simErr) return simErr;
    }
    const key = (p) => (p && p.id) || (p && (p.d + '|' + p.who + '|' + p.t));
    const zLog = (() => { const s = new Set((B.log || []).map(J)); return (Z.log || []).filter((e) => !s.has(J(e))); })();
    const zPosts = (() => { const s = new Set((B.board || []).map(key)); return (Z.board || []).filter((p) => !s.has(key(p))); })();
    at(Z); const zset = FX.st().set || {};

    // ---------------------------------------------------------------- players: who owns them, their slots and contracts
    const differs = (S1, S2, id) => ownJ(S1, id) !== ownJ(S2, id) || !same((S1.slot || {})[id], (S2.slot || {})[id]) || !same((S1.k || {})[id], (S2.k || {})[id]) || !same((S1.block || {})[id], (S2.block || {})[id]);
    const pids = keysOf(Z.own, A.own, Z.slot, A.slot, Z.k, A.k, Z.block, A.block).filter((id) => differs(Z, A, id));
    const adds = [], drops = [];
    for (const id of pids) {
      const o0 = ownerOf(Z, id), o1 = ownerOf(A, id), p = E.byId[id];
      if (o0 !== o1) {
        if (o0 === T && !o1) { drops.push(id); continue; }
        if (!o0 && o1 === T) { adds.push(id); continue; }
        if (o0 && o0 !== T) return pn(id) + ' is on ' + nm(o0) + ': only a trade they agree to can move him';
        if (o0 === T) return pn(id) + ' can go to another team only in a trade';
        return 'you can only add players to your own team';
      }
      if (o1 !== T) {
        // a player who just came to another team in a trade: its app may leave him on the bench, where he lands
        const benched = arrived[id] === o1 && ownJ(Z, id) === ownJ(A, id) && same((Z.k || {})[id], (A.k || {})[id]) && same((Z.block || {})[id], (A.block || {})[id]) && (A.slot || {})[id] === 'BN';
        if (benched) continue;
        return pn(id) + ' is on ' + (o1 ? nm(o1) : 'no team') + ': you can only change your own players';
      }
      // my own player: the slot and the trading block are mine to set; his contract isn't (the commissioner's)
      if (!same((Z.k || {})[id], (A.k || {})[id])) return 'contracts are set by the league (the commissioner), not by a manager: ' + pn(id);
      if (long((A.block || {})[id], 400)) return 'a trading block note is at most 120 characters';
      if (p && A.slot && A.slot[id] && A.slot[id] !== (Z.slot || {})[id]) { const w = FX.canSlot(p, A.slot[id]); if (w) return String(w).replace(/<[^>]+>/g, ''); }
    }
    // an add: not on waivers (claims settle those), contract at the league's FA terms, room and cap space (the app's
    // FX.canAdd, judged on the league before the move, with the player dropped for him)
    for (const id of adds) {
      const p = E.byId[id]; if (!p) return 'no such player';
      at(Z);
      if (FX.onWaivers(p)) return pn(id) + ' is on waivers: put in a claim';
      const drop = drops.length === 1 ? E.byId[drops[0]] : null;
      const w = FX.canAdd(T, p, drop, false); if (w) return String(w).replace(/<[^>]+>/g, '');
      const k1 = (A.k || {})[id], mnr = FX.mnrAdd(p);
      if (!k1 || (mnr ? !(k1.ct === 'MNR' && same(k1.cy, [0])) : !(k1.ct === 'FA' && same(k1.cy, [zset.faSalary])))) return 'a free agent signs at the league\'s terms (' + (mnr ? 'MNR, $0' : 'FA, the minimum') + ')';
    }
    // a player promised in a deal under review (traded in it, or one of its drops) stays until the deal is settled
    if (drops.length) { at(Z); for (const id of drops) { const pr = FX.promised(id); if (pr) return pn(id) + ' is ' + pr + ': he can\'t be dropped until that deal is settled'; } }
    // a drop: waivers start for the period the league sets (an app that was offline sends it a little later)
    const wh = +zset.waiverHours || 0, whMs = wh * 3600e3, slack = Math.max(120e3, Math.min(3600e3, whMs * 0.1));
    for (const id of drops) {
      const w = (A.wv || {})[id], u = w ? Date.parse(w.until) : NaN;
      if (wh > 0 ? !(w && w.from === T && keysOf(w).every((k) => k === 'until' || k === 'from') && u <= nowMs() + whMs + 10 * 60e3 && u >= nowMs() + whMs - slack) : w) return pn(id) + ' goes on waivers for the league\'s waiver period (' + wh + ' h) when dropped';
    }
    // dead cap: exactly what the league's rules add for the players dropped (the app's own FX.drop, run here on Z; a
    // trade's drops are in Z already); what was on the books stays as it was
    {
      at(Z); drops.forEach((id) => { if (E.byId[id]) FX.drop(E.byId[id]); });
      const X = FX.st().dead || {};
      const cut = (l) => (Array.isArray(l) ? l : []).map((x) => [x && x.n, ((x && x.amt) || []).map((v) => Math.round(v * 100))]);
      const no = 'dead cap is set by the league\'s rules, not by a manager';
      for (const t of keysOf(Z.dead, A.dead, X)) if (!same(cut(X[t]), cut((A.dead || {})[t]))) return no;
      // a team with no drop in this change (mine, or one a trade going through makes): its dead cap exactly as it was
      const dropT = {}; if (drops.length) dropT[T] = 1; done.forEach((tr) => Object.keys(tr.drop || {}).forEach((t) => { dropT[t] = 1; }));
      for (const t of keysOf(Z.dead, A.dead)) if (!dropT[t] && !same((Z.dead || {})[t], (A.dead || {})[t])) return no;
      for (const t of keysOf(B.dead)) { const b0 = (B.dead || {})[t] || [], a0 = (A.dead || {})[t] || []; if (!Array.isArray(a0) || !same(a0.slice(0, b0.length), b0)) return no; }
      for (const t of keysOf(A.dead)) for (const x of ((A.dead || {})[t] || []).slice(((B.dead || {})[t] || []).length)) if (!x || typeof x !== 'object' || Object.keys(x).some((k) => ['n', 'amt', 'd', 'rv'].indexOf(k) < 0) || long(x.rv, 40)) return no;
    }
    // waivers: an entry appears when I drop a player, goes when he's added; nothing else
    for (const id of keysOf(Z.wv, A.wv)) {
      const wz = (Z.wv || {})[id], wa = (A.wv || {})[id];
      if (sameWv(wz, wa)) continue;
      if (wa && !wz && drops.indexOf(id) >= 0) continue;
      if (!wa && adds.indexOf(id) >= 0) continue;
      return 'waivers are run by the league clock';
    }
    // the trading block: my players; my own note
    for (const id of keysOf(Z.block, A.block)) if (!same((Z.block || {})[id], (A.block || {})[id]) && ownerOf(Z, id) !== T && ownerOf(A, id) !== T) return pn(id) + ' isn\'t yours to put on the trading block';
    for (const t of keysOf(B.bnote, A.bnote)) if (!same((B.bnote || {})[t], (A.bnote || {})[t]) && t !== T) return 'you can only write your own team\'s trading block note';
    // picks and traded cap: only as a trade going through moves them (Z)
    for (const k of keysOf(Z.pk, A.pk)) if (!same((Z.pk || {})[k], (A.pk || {})[k])) return 'draft picks change hands only in a trade';
    for (const t of keysOf(Z.capX, A.capX)) {
      const z = (Z.capX || {})[t], a = (A.capX || {})[t];
      if (!same(z, a) && !near(z, a, 0.006)) return 'cap space changes hands only in a trade';
    }
    // after the change: no team over the cap or the roster limit because of it (more over than before)
    at(A); const capA = {}, nA = {}; E.teams.forEach((t) => { capA[t] = FX.cap(t).space; nA[t] = FX.nonMinors(t); });
    at(Z); const rMax = zset.rosterMax;
    for (const t of E.teams) {
      if (capA[t] < -1e-6 && capA[t] < FX.cap(t).space - 1e-6) return 'that would put ' + nm(t) + ' over the cap (' + U.m(capA[t], 2) + ')';
      if (nA[t] > rMax && nA[t] > FX.nonMinors(t)) return 'that would put ' + nm(t) + ' over the active roster limit (' + rMax + ')';
    }
    // the lineup: no more starters in a slot than the league has (more than before, when it was already over)
    const LU = zset.lineup || {}, cnt = (s) => { const o = {}; Object.keys(s.slot || {}).forEach((id) => { if (ownerOf(s, id) === T) o[s.slot[id]] = (o[s.slot[id]] || 0) + 1; }); return o; };
    const c0 = cnt(Z), c1 = cnt(A);
    for (const sl of ['F', 'D', 'G', 'BN']) if (LU[sl] !== undefined && (c1[sl] || 0) > LU[sl] && (c1[sl] || 0) > (c0[sl] || 0)) return 'your lineup has room for ' + LU[sl] + ' in ' + sl;

    // ---------------------------------------------------------------- waiver claims: mine only
    const cl = (s) => (s.claims || []).map(J);
    const cB = cl(B), cA = cl(A), par = (c) => { const x = JSON.parse(c); return x && typeof x === 'object' ? x : {}; }, others = (arr) => arr.filter((c) => par(c).team !== T).sort();
    if (!same(others(cB), others(cA))) {
      // a claim settles (or goes) when its player is added by someone: the add above was checked
      const settled = (c) => { const x = par(c); return adds.indexOf(x.add) >= 0 || ownerOf(Z, x.add) !== ownerOf(B, x.add); };
      if (!same(others(cB).filter((c) => !settled(c)), others(cA))) return 'you can only put in or take back your own waiver claims';
    }
    if (cA.length > cB.length && cA.filter((c) => par(c).team === T).length > MAX_NEW.claims) return 'that\'s too many waiver claims';
    for (const c of cA) {
      if (cB.indexOf(c) >= 0) continue;
      const x = par(c);
      if (x.team !== T) continue;
      if (c.length > 400) return 'that isn\'t a waiver claim';
      const w = (B.wv || {})[x.add];
      if (w && w.from === T && Date.parse(w.until) > nowMs()) return 'you dropped ' + pn(x.add) + ': you can\'t claim him back while he is on waivers';
      if (ownerOf(B, x.add)) return pn(x.add) + ' isn\'t a free agent';
      if (x.drop && ownerOf(B, x.drop) !== T) return 'a claim can only drop one of your own players';
    }

    // ---------------------------------------------------------------- the message board
    if (dups(A.board, key) > dups(B.board, key)) return 'two posts can\'t have the same id';
    const bB = {}, bA = {}; (B.board || []).forEach((p) => { if (!has(bB, key(p))) bB[key(p)] = p; }); (A.board || []).forEach((p) => { if (!has(bA, key(p))) bA[key(p)] = p; });
    const added = Object.keys(bA).filter((k) => !has(bB, k));
    if (added.length > MAX_NEW.board) return 'at most ' + MAX_NEW.board + ' posts at a time';
    // only the oldest posts go, and only to make room for new ones within the last 300
    const removed = (B.board || []).filter((p) => !has(bA, key(p)));
    if (removed.length && ((A.board || []).length < 300 || removed.length > added.length || (B.board || []).slice(0, removed.length).map(key).join() !== removed.map(key).join())) return 'posts can\'t be deleted';
    // what a manager writes has the app's own length limits (a post 400 characters, a poll question 200, ...), with room
    const pollClosed = [];
    for (const k of Object.keys(bA)) {
      const a = bA[k], b = bB[k];
      if (!b || same(a, b)) continue;
      const f = keysOf(a, b).filter((x) => !same(a[x], b[x]));
      if (f.some((x) => ['re', 'rx', 'poll'].indexOf(x) < 0)) return 'you can\'t edit someone\'s post';
      const r0 = b.re || [], r1 = a.re || [];
      if (!Array.isArray(r1) || !same(r1.slice(0, r0.length), r0) || r1.slice(r0.length).some((r) => !r || r.who !== T)) return 'you can only add replies as your own team';
      if (r1.length - r0.length > MAX_NEW.replies || r1.length > 300) return 'that\'s too many replies at once';
      if (r1.slice(r0.length).some((r) => long(r.t, 400) || Object.keys(r).some((x) => ['d', 'who', 't'].indexOf(x) < 0) || !isNow(r.d))) return 'a reply is at most 400 characters';
      if (a.rx !== undefined && (!a.rx || typeof a.rx !== 'object' || Array.isArray(a.rx) || Object.keys(a.rx).length > 16)) return 'that isn\'t a reaction';
      for (const e of keysOf(a.rx, b.rx)) {
        if (e.length > 8) return 'that isn\'t a reaction';
        const x1r = (a.rx || {})[e];
        if (x1r !== undefined && (!Array.isArray(x1r) || new Set(x1r).size !== x1r.length)) return 'a team reacts once';
        const x0 = ((b.rx || {})[e] || []).slice().sort(), x1 = (x1r || []).slice().sort();
        const diffT = x0.filter((t) => x1.indexOf(t) < 0).concat(x1.filter((t) => x0.indexOf(t) < 0));
        if (diffT.some((t) => t !== T)) return 'you can only react as your own team';
      }
      if (!same(a.poll, b.poll)) {
        const p0 = b.poll || {}, p1 = a.poll || {};
        if (!same([p0.q, p0.opts], [p1.q, p1.opts]) || keysOf(p0, p1).some((x) => ['votes', 'closed'].indexOf(x) < 0 && !same(p0[x], p1[x]))) return 'a poll\'s question can\'t be changed';
        const vk = keysOf(p0.votes, p1.votes).filter((t) => !same((p0.votes || {})[t], (p1.votes || {})[t]));
        if (vk.some((t) => t !== T)) return 'you can only vote for your own team';
        if (vk.length && p0.closed) return 'that poll is closed';
        if (vk.length && !(typeof p1.votes[T] === 'undefined' || (p1.votes[T] >= 0 && p1.votes[T] < (p0.opts || []).length && p1.votes[T] % 1 === 0))) return 'no such choice';
        if (!same(p0.closed, p1.closed)) { if (p0.closed || b.who !== T || !isNow(p1.closed)) return 'only the poll\'s author or the commissioner can close it'; pollClosed.push(p1); }
      }
    }
    // the league's own lines a manager's move writes: what the app's code wrote in Z (a trade, the draft's last pick),
    // a back-out during review, a poll closed
    const sysOk = zPosts.filter((p) => p.who === '').map((p) => p.t);
    backedOut.forEach((tr) => sysOk.push(U.teamName(T) + ' backed out of a trade with ' + FX.partyNames(tr, T) + ' during review.'));
    for (const k of added) {
      const a = bA[k];
      if (!a || typeof a !== 'object' || Array.isArray(a)) return 'that isn\'t a post';
      if (Object.keys(a).some((x) => !POST_FIELDS[x])) return a.cm ? 'only the commissioner can post a league vote' : a.ann ? 'only the commissioner can post an announcement' : 'a new post is just the post';
      if (!short(a.id, 40)) return 'a post needs an id';
      if (!isNow(a.d)) return 'a post is dated when it is posted';
      if (a.who !== T && a.who !== '') return 'you can only post as your own team';
      if (a.who === T && a.sys) return 'messages from the league come from the league itself, not from a manager';
      if (a.who === '') {   // a line from the league itself: only the ones a manager's own move makes
        const t = String(a.t || ''), i = sysOk.indexOf(t);
        const ok = !a.poll && (i >= 0 || (pollClosed.length && t.indexOf('📊 Poll closed: ') === 0 && t.length <= 2000));
        if (!ok) return 'messages from the league come from the league itself, not from a manager';
        if (i >= 0) sysOk.splice(i, 1); else pollClosed.pop();
      }
      if (long(a.t, a.who === '' ? 2000 : 400)) return 'a post is at most 400 characters';
      if (a.poll) {
        if (Object.keys(a.poll).some((x) => ['q', 'opts', 'votes'].indexOf(x) < 0) || Object.keys(a.poll.votes || {}).length) return 'a new poll starts with no votes';
        if (long(a.poll.q, 200) || !Array.isArray(a.poll.opts) || a.poll.opts.length < 2 || a.poll.opts.length > 6 || a.poll.opts.some((o) => long(o, 80))) return 'a poll has a question of up to 200 characters and 2 to 6 choices';
      }
    }
    if (keysOf(B.bnote, A.bnote).some((t) => long((A.bnote || {})[t], 200))) return 'a trading block note is at most 120 characters';
    for (const id of Object.keys(tA)) if (!tB[id] && (long(tA[id].msg, 300) || long(tA[id].reply, 300) || JSON.stringify(tA[id]).length > 4000)) return 'an offer\'s message is at most 200 characters';
    for (const id of Object.keys(tA)) if (tB[id] && !same(tA[id].reply, tB[id].reply) && long(tA[id].reply, 400)) return 'a reply to an offer is at most 300 characters';

    // ---------------------------------------------------------------- the league log: my move's lines on top; history kept
    const lA = (A.log || []).map(J), lB = (B.log || []).map(J);
    let nNew = -1;
    for (let i = 0; i <= Math.min(MAX_NEW.log, lA.length) && nNew < 0; i++) {
      const n = Math.min(400, i + lB.length);
      if (lA.length !== n) continue;
      let ok = true; for (let j = i; j < n && ok; j++) ok = lA[j] === lB[j - i];
      if (ok) nNew = i;
    }
    if (nNew < 0) return 'the league log can\'t be rewritten (a move adds its own lines on top, at most ' + MAX_NEW.log + ')';
    const newL = (A.log || []).slice(0, nNew);
    const zTrade = zLog.filter((e) => e.kind === 'trade').map((e) => J([e.t, e.team]));
    for (const e of newL) {
      if (!e || typeof e !== 'object' || Array.isArray(e)) return 'that isn\'t a line in the league log';
      if (!LOG_KINDS[e.kind] || Object.keys(e).some((x) => !LOG_FIELDS[x])) return 'a line in the league log can only record your own move';
      if (asList(e.team).indexOf(T) < 0) return 'a line in the league log can only be about your own team';
      if (!isNow(e.d)) return 'a line in the league log is dated when the move is made';
      if (long(e.t, 2000) || long(e.why, 300) || long(e.id, 40) || long(e.tid, 60) || (e.priv !== undefined && e.priv !== 0 && e.priv !== 1)) return 'a line in the league log is at most 2,000 characters';
      if (e.kind === 'trade') { const i = zTrade.indexOf(J([e.t, e.team])); if (i < 0) return 'a trade\'s line in the league log comes from the trade itself'; zTrade.splice(i, 1); }
    }
    // a line's undo record (what the commissioner's Reverse puts back) must be exactly what this change did, so a made-up
    // record can't trick a reversal into moving someone else's player, dead cap, pick or cap space
    if (newL.some((e) => e.rev)) {
      const moved = keysOf(B.own, A.own, B.slot, A.slot, B.k, A.k, B.block, A.block, B.wv, A.wv).filter((id) => differs(B, A, id) || !same((B.wv || {})[id], (A.wv || {})[id]));
      const stB = {}, stA = {};
      at(B); moved.forEach((id) => { stB[id] = FX.pState(id); });
      at(A); moved.forEach((id) => { stA[id] = FX.pState(id); });
      const doneIds = done.map((tr) => tr.id), dropTeams = {};
      done.forEach((tr) => Object.keys(tr.drop || {}).forEach((t) => { dropTeams[t] = 1; }));
      const no = 'a log line\'s undo record can only describe this change';
      for (const e of newL) {
        const r = e.rev; if (!r) continue;
        if (typeof r !== 'object' || Array.isArray(r) || r.done || Object.keys(r).some((x) => ['ps', 'dead', 'pk', 'cap', 'tr'].indexOf(x) < 0)) return no;
        if ((r.ps !== undefined && !Array.isArray(r.ps)) || (r.dead !== undefined && !Array.isArray(r.dead)) || (r.pk !== undefined && !Array.isArray(r.pk))) return no;
        for (const x of r.ps || []) if (!x || moved.indexOf(x.id) < 0 || !same(stB[x.id], x.b) || !same(stA[x.id], x.a)) return no;
        for (const x of r.dead || []) {
          const inA = x && ((A.dead || {})[x.t] || []).some((d) => d && d.rv === x.id), inB = x && ((B.dead || {})[x.t] || []).some((d) => d && d.rv === x.id);
          if (!x || (x.t !== T && !dropTeams[x.t]) || !inA || inB) return no;
        }
        for (const x of r.pk || []) if (!x || same((B.pk || {})[x.key], (A.pk || {})[x.key]) || !same((B.pk || {})[x.key], x.b) || !same((A.pk || {})[x.key], x.a)) return no;
        if (r.cap) {
          if (!done.length || typeof r.cap !== 'object') return no;
          for (const t of keysOf(r.cap, B.capX, A.capX)) if (Math.abs(((A.capX || {})[t] || 0) - ((B.capX || {})[t] || 0) - (+r.cap[t] || 0)) > 0.011) return no;
        }
        if (r.tr !== undefined && doneIds.indexOf(r.tr) < 0) return no;
      }
    }

    // ---------------------------------------------------------------- the auction room
    if (!same(B.au, A.au)) {
      const a0 = B.au, a1 = A.au;
      if (!a0 || !a1 || typeof a1 !== 'object') return 'only the commissioner opens or closes the auction';
      const f = keysOf(a0, a1).filter((x) => !same(a0[x], a1[x]));
      const free = ['lots', 'nom', 'nomAt', 'mxT', 'tgT', 'mxAtT', 'lostT', 'gap'];
      if (f.some((x) => free.indexOf(x) < 0)) return 'only the league clock and the commissioner can change that part of the auction (' + f.filter((x) => free.indexOf(x) < 0)[0] + ')';
      for (const x of ['mxT', 'tgT', 'mxAtT', 'lostT']) for (const t of keysOf(a0[x], a1[x])) if (!same((a0[x] || {})[t], (a1[x] || {})[t]) && t !== T) return 'you can only set your own team\'s max bids';
      // a max bid or a target: an amount in $M for each player
      for (const x of ['mxT', 'tgT']) {
        const m = (a1[x] || {})[T];
        if (m !== undefined && !same(m, (a0[x] || {})[T]) && (!m || typeof m !== 'object' || Array.isArray(m) || Object.keys(m).length > 600 || Object.keys(m).some((id) => !(typeof m[id] === 'number' && m[id] > 0 && m[id] < 1000)))) return 'a max bid is an amount for a player';
      }
      // when a max bid was set breaks a tie between equal maxes: it has to be now, not a time the app made up
      const at0 = (a0.mxAtT || {})[T] || {}, at1 = (a1.mxAtT || {})[T] || {};
      for (const id of keysOf(at0, at1)) if (at1[id] !== undefined && at1[id] !== at0[id] && !near(at1[id], nowMs(), 15000)) return 'a max bid\'s time comes from the league clock';
      if (!same((a0.lostT || {})[T], (a1.lostT || {})[T]) && long((a1.lostT || {})[T], 4000)) return 'that isn\'t a note';
      const roomF = f.filter((x) => ['lots', 'nom', 'nomAt', 'gap'].indexOf(x) >= 0);
      if (roomF.length && !a0.run) return 'the room is paused';
      if (roomF.length && a0.live) return 'on league night the commissioner\'s screen takes the bids';
      if (!Array.isArray(a1.lots)) return 'the lots are a list';
      if (dups(a1.lots, (l) => l.id) > dups(a0.lots, (l) => l.id)) return 'a player can be up only once';
      at(B);
      const R = FX._room, lots0 = {}; (a0.lots || []).forEach((l) => { if (l && !has(lots0, l.id)) lots0[l.id] = l; });
      const clock = (+(FX.st().set || {}).clock || 0) * 1000, minS = E.RULES.minSalary || 1, stepV = +(FX.st().set || {}).bidStep || 0.1;
      const tenth = (x) => Math.round(x * 10) / 10;
      let noms = 0;
      for (const l of a1.lots) {
        if (!l || typeof l !== 'object') return 'that isn\'t a lot';
        const b = lots0[l.id];
        if (!b) {   // a nomination (fx-off.js nominate): my turn, my opening bid of at least the minimum, the league's clock
          noms++;
          if (a0.order[a0.nom % a0.order.length] !== T || l.nomBy !== T) return 'it\'s not your turn to nominate';
          if ((a0.sold || []).some((x) => x.id === l.id) || (a0.pool || []).indexOf(l.id) < 0) return pn(l.id) + ' isn\'t in this auction';
          if (Object.keys(l).some((x) => ['id', 'bid', 'by', 'nomBy', 'ends', 'hist', 'n'].indexOf(x) < 0)) return 'a new lot holds only the nomination';
          if (l.by !== T) return 'you nominate with your own opening bid';
          if (!(typeof l.bid === 'number' && l.bid >= minS - 1e-9 && near(tenth(l.bid), l.bid, 1e-9))) return 'the opening bid is at least ' + U.m(minS, 1) + ' (the league minimum salary)';
          if (l.bid > R.maxBid(T) + 1e-9) return 'above ' + nm(T) + '\'s max bid';
          if (l.n !== 0 || !same(l.hist, [[T, l.bid]])) return 'a new lot starts with its opening bid';
          if (!near(l.ends, nowMs() + clock + 4000, Math.max(3000, Math.min(10000, clock / 4)))) return 'a lot\'s clock is the league\'s (' + Math.round(clock / 1000) + ' s)';
          continue;
        }
        if (same(l, b)) continue;
        // a bid (fx-off.js bid): mine, a step over the last, within my max bid, counted once, the clock reset
        const lf = keysOf(l, b).filter((x) => !same(l[x], b[x]));
        if (lf.some((x) => ['bid', 'by', 'n', 'ends', 'hist'].indexOf(x) < 0)) return 'that part of a lot can\'t be changed';
        if (b.ends <= nowMs() - 2000) return 'the clock on ' + pn(l.id) + ' has run out';
        if (l.by !== T) return 'you can only bid for your own team (other teams\' max bids answer on the server)';
        if (!(typeof l.bid === 'number' && near(tenth(l.bid), l.bid, 1e-9) && l.bid >= (b.by ? tenth(b.bid + stepV) : b.bid + 0.05) - 1e-9)) return 'a bid has to be at least ' + U.m(stepV, 1) + ' over the last one';
        if (l.bid > R.maxBid(T, b) + 1e-9) return 'above ' + nm(T) + '\'s max bid (' + U.m(R.maxBid(T, b), 1) + ')';
        if (l.n !== (b.n || 0) + 1) return 'a bid counts once';
        if (!same(l.hist, [[T, l.bid]].concat(b.hist || []).slice(0, 12))) return 'a lot\'s history is its bids';
        if (!(l.ends >= b.ends && near(l.ends, Math.max(b.ends, nowMs() + clock), 10000))) return 'a lot\'s clock is reset by the league\'s rules, not by hand';
      }
      if ((a0.lots || []).some((l) => l && !a1.lots.some((x) => x && x.id === l.id))) return 'only the league clock closes a lot';
      if (noms > 1 || (noms && a1.nom !== (a0.nom + 1) % a0.order.length) || (!noms && a1.nom !== a0.nom)) return 'nominations go in turn';
      if (!same(a0.nomAt, a1.nomAt) && !(noms === 1 && near(a1.nomAt, nowMs(), 60000))) return 'the next team\'s time to nominate starts when you nominate';
      if (!same(a0.gap, a1.gap) && !(noms === 1 && a1.gap === -1)) return 'the room\'s layout is the league clock\'s';
    }

    // ---------------------------------------------------------------- queues lined up before the draft room opens
    const badQ = (q) => q !== undefined && (!Array.isArray(q) || q.length > 300 || q.some((k) => typeof k !== 'string' || k.length > 120));
    if (!same(B.dq, A.dq)) {
      if (keysOf(B.dq, A.dq).some((x) => x !== 'qT' && !same((B.dq || {})[x], (A.dq || {})[x]))) return 'you can only set your own team\'s queue';
      for (const t of keysOf((B.dq || {}).qT, (A.dq || {}).qT)) {
        const q1 = ((A.dq || {}).qT || {})[t];
        if (same(((B.dq || {}).qT || {})[t], q1)) continue;
        if (t !== T) return 'you can only set your own team\'s queue';
        if (badQ(q1)) return 'a draft queue is a list of prospects';
      }
    }

    // ---------------------------------------------------------------- the draft room: as the pick (Z) leaves it
    if (!same(dB, dA)) {
      if (!dB || !dA) return 'only the commissioner opens or resets the draft';
      const dZ = Z.dr || dB;
      for (const x of keysOf(dA, dZ)) {
        const va = dA[x], vz = dZ[x];
        if (x === 'qT' || x === 'autoT') {
          for (const t of keysOf(va, vz)) {
            if (same((va || {})[t], (vz || {})[t])) continue;
            if (t !== T) return 'you can only set your own team\'s queue and auto-draft';
            if (x === 'qT' ? badQ((va || {})[t]) : [undefined, 0, 1, true, false].indexOf((va || {})[t]) < 0) return 'a draft queue is a list of prospects';
          }
          continue;
        }
        if (same(va, vz)) continue;
        // the times the pick stamps (the next team's clock, when it went on the clock, when the draft ended): now (the
        // app's clock follows the server's), give or take a few seconds
        if (np === 1 && ['ends', 'otcAt', 'done'].indexOf(x) >= 0 && near(va, vz, x === 'done' ? 60000 : 10000)) continue;
        if (np === 1 && x === 'picks' && Array.isArray(va) && va.length === vz.length && same(va.slice(0, -1), vz.slice(0, -1))) {
          const pa = va[va.length - 1] || {}, pz = vz[vz.length - 1] || {};
          if (keysOf(pa, pz).every((y) => same(pa[y], pz[y]) || (y === 'at' && near(pa.at, pz.at, 60000)))) continue;
          return 'that pick doesn\'t match the player';
        }
        if (x === 'order') return 'the draft order changes only when a pick is traded';
        if (x === 'picks') return 'one pick at a time, on your own turn';
        return np === 1 ? 'the next pick\'s clock is the league\'s' : 'only the league clock moves the draft along';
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
        const close = (a, b) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 0.0005;
        const okCall = (x, c) => {
          if (!c || typeof c !== 'object' || Array.isArray(c)) return false;
          if (Object.keys(c).some((k) => ['walk', 'release', 'elc', 'L', 'price', 't'].indexOf(k) < 0)) return false;
          if (c.t !== undefined && c.t !== T) return false;
          const n = Object.keys(c).filter((k) => k !== 't').sort().join(',');
          if (x.kind === 'rfa' || x.kind === 'elc') return (n === 'walk' && c.walk === 1) || (n === 'L,price' && x.d.opts.some((o) => o.L === c.L && close(o.price, c.price)));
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
