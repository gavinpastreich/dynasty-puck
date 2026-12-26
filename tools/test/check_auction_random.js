#!/usr/bin/env node
/* Random auctions against the auction room's rules engine (assets/js/auction-core.js): every kind of move, legal and not, in odd
   orders (pause, undo, a sale corrected or given back, rules and clocks changed while it runs, contract calls, HQ's changes,
   tokens and turns, queues, private maxes, trades between teams, an outage's restart), with small leagues, tight budgets and few spots, so the
   corners come up often. After every move it checks what must always hold:
     - a refused move changes nothing, and nothing throws;
     - no team goes over its spots, its cap or (where they bind) a later season's cap, or further over, unless the
       commissioner said "anyway" or brought HQ's rosters in;
     - the sums: budgets match the cap sheets, what a team paid is what its sales say, a sale's price, pay and years follow
       the rules of that moment, nominations are neither made nor lost;
     - bids only go up (an undo aside), nobody's waiting max beats the leader, of two equal ones the earlier leads, a max goes only
       one step over the best other bid, whoever leads kept the minimum for its other open spots, a bid leaves the time the rules
       say, a pause costs nobody clock time, the team on the clock can nominate;
     - no team's view has anything of another's max bids or queue, a private move changes nothing anyone else can see, and
       the page's own sums (from its view) are the server's;
     - a page that is sent its view with the parts it has left out, on a line that loses, doubles and holds messages back, puts
       together the whole view or notices that it can't (view_kit.js); one planted wrong has to be caught (--stale: all of them are);
     - replaying the moves that counted rebuilds the same auction to the letter, a save and a reload in the middle included.
   A failure is cut down to the few moves that cause it and printed with its seed.
   Usage: node tools/test/check_auction_random.js [--secs 40] [--seed N (that auction only)] [--from N] [--steps 220] [-v]
     --dump <folder> [--count 20]    only writes that many auctions down for the referee (auction_trace.js, auction_referee.py);
       trades are left out of those unless --trades is given, and the moves of December 26 (a max the commissioner enters
       for a team, a sale put back up after the end) unless --more is
     --plain                         without the moves added since (the seldom ones, rare below; the last players at a set time): an auction kept by its number
   (GitHub runs it for five minutes with each push and starts from other auctions every time: RANDOM_SECS and RANDOM_FROM) */
'use strict';
const path = require('path');
const A = require(process.env.DPA_CORE || path.join(__dirname, '..', '..', 'assets', 'js', 'auction-core.js'));
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? +process.argv[i + 1] : d; };
const SECS = arg('--secs', +process.env.RANDOM_SECS || 40), ONE = arg('--seed', 0), FROM = arg('--from', +process.env.RANDOM_FROM || 1), STEPS = arg('--steps', 220), PLAIN = process.argv.includes('--plain'), TRADES = !PLAIN && (!process.argv.includes('--dump') || process.argv.includes('--trades')), MORE = !PLAIN && (!process.argv.includes('--dump') || process.argv.includes('--more')), V = process.argv.indexOf('-v') > 0;
const M = 60e3, H = 3600e3, DAY = 24 * H, T0 = Date.UTC(2027, 6, 13, 16, 0);
const VK = require('./view_kit.js'); let stale = process.argv.includes('--stale');
const J = JSON.stringify, cp = (x) => JSON.parse(J(x));
function rng(seed) { let s = (seed * 2654435761) >>> 0; const r = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { r, n: (k) => Math.floor(r() * k), p: (x) => r() < x, pick: (a) => a[Math.floor(r() * a.length)] }; }

// ------------------------------------------------------------------ an auction to start from
function makeSetup(R) {
  const T = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].slice(0, 3 + R.n(6)), caps = R.p(0.6), np = 12 + R.n(30), unit = R.pick([1, 1, 1, 10, 5]);
  const set = { openSecs: R.pick([60, 600, 6 * 3600, 86400]), extSecs: R.pick([0, 15, 600, 7200, 43200]), extMode: R.pick(['least', 'least', 'add']), extMax: R.pick([0, 0, 3600, 86400]),
    sleep: { on: R.p(0.4), from: R.pick([0, 1320]), to: 480, tz: 'America/New_York' }, sleepBids: R.p(0.6), nomMode: R.pick(['tokens', 'turns']), nomPerTeam: 1 + R.n(3), tokenTo: R.pick(['nominator', 'winner']),
    maxLots: R.pick([0, 0, 1, 3]), nomSecs: R.pick([0, 60, 1800]), reserve: R.p(0.7), htdPct: R.pick([10, 10, 0, 25]), step: R.pick([10, 10, 20]), unit, maxBid: R.pick([0, 0, 0, 500]), outbid: np % 2 ? 'same' : 'clock',   // (not drawn: every seed keeps its auction)
   
    stepTiers: R.p(0.3) ? [[300, 50]] : [], lockRules: R.p(0.2), callsDef: R.pick(['proj', 'pool']), futureCap: R.pick(['off', 'warn', 'block', 'block']), startAt: R.p(0.1) ? T0 + 3 * H : 0,
    caps: caps ? [2000, 2100, 2200, 2200].map((x) => x + 10 * R.n(10)) : [] };
  const pool = []; for (let i = 1; i <= np; i++) pool.push({ id: 'p' + i, n: 'Player ' + i, pos: 'F', v: 100 + 10 * R.n(60), htd: R.p(0.25) ? R.pick(T) : undefined });
  const calls = [];
  if (R.p(0.6)) for (let i = 0; i < T.length * 2; i++) {
    const proj = R.n(4), px = [[1, 110 + 10 * R.n(20)], [2, 160 + 10 * R.n(20)], [3, 250 + 10 * R.n(20)]], kind = R.pick(['rfa', 'elc', 'grad']);
    calls.push({ id: 'c' + i, t: T[i % T.length], n: 'Call ' + i, pos: 'D', kind, sal: 100, opts: px, proj, htd: R.p(0.5) ? T[i % T.length] : undefined, base: proj ? { c: px[proj - 1][0] === 1 ? [px[0][1]] : Array(proj).fill(px[proj - 1][1]), sp: 1 } : { c: [], sp: 0 } });
    if (!proj) pool.push({ id: 'c' + i, n: 'Call ' + i, pos: 'D' });
  }
  // what HQ says: the teams' own contracts (the calls' projections included), and it changes as trades happen
  const teams = T.map((t) => { const own = calls.filter((c) => c.t === t), com = [0, 1, 2, 3].map((k) => 600 + 50 * R.n(20) + own.reduce((s, c) => s + (c.base.c[k] || 0), 0));
    return { t, name: 'Team ' + t, budget: 500 + 50 * R.n(30), spots: 1 + R.n(5), cap: caps || R.p(0.5) ? { com, adj: R.p(0.3) ? [50 * (R.n(5) - 2)] : [], sheet: own.filter((c) => c.proj).map((c) => ({ id: c.id, n: c.n, c: c.base.c })) } : undefined }; });
  return { id: 'rnd', settings: set, teams, pool, calls: calls.length ? calls : undefined, asof: '2027-06-20' };
}
// the contracts behind what a team has on the books (its own dice): for more than one season, none in the first, in the minors at $0
function contracts(Q, setup) {
  setup.teams.forEach((x) => { if (!x.cap) return; const left = [0, 1, 2, 3].map((k) => x.cap.com[k] - x.cap.sheet.reduce((n, r) => n + (r.c[k] || 0), 0));
    for (let i = 1 + Q.n(4); i > 0; i--) { const kind = Q.pick(['BID', 'BID', 'RFA1', 'MNR', 'late']), y = 1 + Q.n(4), c = Array.from({ length: y }, (_, k) => (k === 0 && kind === 'MNR' ? 0 : k === 0 && kind === 'late' ? null : Math.min(left[k], 50 * (1 + Q.n(8)))));
      c.forEach((v, k) => { left[k] -= v || 0; }); x.cap.sheet.push({ id: 'k' + x.t + i, n: 'Contract ' + x.t + i, pos: 'F', ct: kind === 'late' ? 'ELC' : kind, c }); } });
}
// a trade (or one taken back), from its own dice: mostly what two teams really have, now and then what they don't
function deal(Q, S) {
  const on = A.tradesOn(S), cm = (a) => ({ by: { t: null, c: 1 }, a: Q.p(0.15) ? Object.assign({ force: 1 }, a) : a });
  if (on.length && Q.p(0.3)) return cm({ type: 'cm.undo', trade: Q.p(0.05) ? 'T99' : Q.p(0.5) ? on[on.length - 1].id : Q.pick(on).id });
  const T = S.teams.map((x) => x.t), a = Q.pick(T), b = Q.p(0.03) ? a : Q.pick(T.filter((t) => t !== a)), n = S.settings.caps.length || 1;
  const side = (t) => { const L = A.tradable(S, t).map((x) => x.p), o = { t, pids: L.filter(() => Q.p(1.2 / Math.max(2, L.length))) }; if (Q.p(0.04)) o.pids.push(Q.pick(Object.keys(S.pool).concat(A.tradable(S, Q.pick(T)).map((x) => x.p)))); if (Q.p(0.35)) o.cap = Array.from({ length: Q.p(0.1) ? 5 : 1 + Q.n(n) }, () => (Q.p(0.5) ? 0 : 10 * Q.n(40))); return o; };
  return cm({ type: 'cm.trade', sides: [side(a), Q.p(0.2) ? { t: b } : side(b)], note: Q.p(0.2) ? 'a 2028 2nd' : undefined });
}
// HQ a few days later: salaries on and off, cap traded, a call's player traded or gone, players in and out of the pool
function hqNext(R, hq) {
  const x = cp(hq), t = () => R.pick(x.teams);
  if (!x.teams.every((y) => y.cap)) return null;
  if (R.p(0.6)) { const a = t(), b = t(), s = 50 * (1 + R.n(6)); a.cap.com[0] -= s; b.cap.com[0] += s; a.spots++; b.spots--; }
  if (R.p(0.3)) { const a = t(), b = t(); a.cap.adj[0] = (a.cap.adj[0] || 0) - 50; b.cap.adj[0] = (b.cap.adj[0] || 0) + 50; }
  if (x.calls && R.p(0.4)) { const c = R.pick(x.calls), u = t(); if (u.t !== c.t) { const from = x.teams.find((y) => y.t === c.t); c.base.c.forEach((v, k) => { from.cap.com[k] = (from.cap.com[k] || 0) - v; u.cap.com[k] = (u.cap.com[k] || 0) + v; }); from.spots += c.base.sp; u.spots -= c.base.sp; from.cap.sheet = (from.cap.sheet || []).filter((r) => r.id !== c.id); if (c.proj) (u.cap.sheet = u.cap.sheet || []).push({ id: c.id, n: c.n, c: c.base.c }); c.t = u.t; } }
  if (R.p(0.3)) x.pool = x.pool.filter((p) => /^c/.test(p.id) || R.p(0.95));
  if (R.p(0.3)) x.pool.push({ id: 'n' + (x.k = (x.k || 0) + 1), n: 'New ' + x.k, v: 200 });
  return x;
}

// a queue sent by a device that is behind: with what it had (some of the queue as it stands, and players it doesn't have any
// more). Its own dice, from the auction as it is, so the moves after it stay the ones they were
function behind(S, t, a) {
  const D = rng(S.seq * 7919 + S.v * 31 + ((S.mn || {})[t] || 0) * 17 + 5); if (!D.p(0.6)) return a;
  const q = (S.nq || {})[t] || { on: '', items: [] }, had = q.items.filter(() => D.p(0.7)).concat(Object.keys(S.pool).filter(() => D.p(0.02)).slice(0, 2).filter((p) => !q.items.some((x) => x.pid === p)).map((pid) => (D.p(0.5) ? { pid } : { pid, amt: 150 })));
  if (D.p(0.3)) had.reverse();
  return Object.assign(a, { was: { on: D.pick([q.on, '', 'now', 'late']), items: had }, items: D.p(0.5) ? a.items : had.filter(() => D.p(0.8)).concat(a.items).filter((x, i, l) => l.findIndex((y) => y.pid === x.pid) === i) });
}

// ------------------------------------------------------------------ one random move
function move(R, S, C) {
  const T = S.teams.map((x) => x.t), t = R.pick(T), L = S.lots.length ? R.pick(S.lots) : null, sold = S.done.filter((d) => !d.ret && !d.void), u = S.settings.unit || 1;
  const pid = () => R.pick(Object.keys(S.pool)) || 'p1', m = (k) => { const a = 100 + 10 * R.n(k || 60); return R.p(0.05) ? a + 3 : a - (a % u); };
  const mgr = (a) => ({ by: { t }, a }), cm = (a) => ({ by: { t: R.p(0.1) ? t : null, c: 1 }, a: R.p(0.12) ? Object.assign({ force: 1 }, a) : a });
  const r = R.r();
  if (S.status === 'done' && R.p(0.2)) return cm({ type: 'cm.reopenAuction' });
  if (S.status === 'setup' && r < 0.55) {
    const c = S.calls && R.pick(S.calls), q = R.r();
    if (q < 0.3 && c) return { by: { t: R.p(0.9) ? c.t : t }, a: { type: 'call', pid: c.id, y: R.pick([null, 0, 1, 2, 3, 4]) } };
    if (q < 0.42 && c) return cm({ type: 'cm.call', pid: c.id, y: R.pick([null, -1, 0, 1, 2, 3, 5]), a: R.p(0.2) ? 10 * R.n(60) : undefined });
    if (q < 0.5 && c) return cm({ type: 'cm.calls', picks: S.calls.filter(() => R.p(0.3)).map((x) => ({ pid: x.id, y: R.p(0.5) ? x.proj : R.n(4) })) });
    if (q < 0.72) return cm({ type: 'cm.assign', pid: pid(), team: t, amt: m(80) });
    if (q < 0.86) { const h = hqNext(R, C.hq); if (h) { C.hq = h; return cm({ type: 'cm.sync', asof: '2027-06-21', teams: h.teams.map((x) => ({ t: x.t, spots: x.spots, cap: x.cap })), pool: h.pool, calls: h.calls || [], caps: R.p(0.2) ? S.settings.caps.map((x) => x + 10 * (R.n(20) - 8)) : undefined }); } }
    if (q > 0.93) return cm({ type: 'cm.start', force: R.p(0.8) ? 1 : undefined });
  }
  if (r < 0.2) return mgr({ type: 'nominate', pid: pid(), amt: m(20), max: R.p(0.4) ? m(80) : undefined });
  if (r < 0.36 && L) return mgr({ type: 'bid', lot: L.id, amt: R.p(0.2) ? A.capFor(S, t, L.pid) : A.nextBid(S, L) + (R.p(0.5) ? 0 : u * R.n(30)), max: R.p(0.2) ? m(100) : undefined });
  if (r < 0.5) return mgr({ type: 'max', pid: L && R.p(0.7) ? L.pid : pid(), amt: R.p(0.12) ? 0 : m(90) });
  if (r < 0.57) return mgr(behind(S, t, { type: 'queue', on: R.pick(['', 'now', 'now', 'late']), items: Array.from({ length: R.n(5) }, () => ({ pid: pid(), amt: R.p(0.3) ? m(20) : undefined })) }));
  if (r < 0.6) return mgr({ type: 'pass' });
  if (r < 0.605) return mgr({ type: 'chat', text: 'hi' });
  if (r < 0.61) { const E = A.entries(S).concat(A.tradeEntries(S)), pick = E.filter(() => R.p(0.3)).concat(R.p(0.2) ? [{ pid: pid(), sig: 'x' }] : []); return cm({ type: 'cm.entered', pids: pick.map((x) => x.pid), on: R.p(0.6), sigs: R.p(0.5) ? pick.map((x) => (R.p(0.1) ? 'old' : x.sig)) : undefined }); }
  if (r < 0.65) return cm(S.paused ? { type: 'cm.resume', minSecs: R.p(0.2) ? 600 : undefined } : { type: 'cm.pause', why: 'x' });
  if (r < 0.7 && L) return cm({ type: 'cm.undo', lot: L.id });
  if (r < 0.72 && L) return cm({ type: 'cm.void', lot: L.id });
  if (r < 0.75 && sold.length) return cm({ type: 'cm.unsell', lot: R.pick(sold).id, how: R.pick(['pool', 'reopen', 'reopen']) });
  if (r < 0.78 && sold.length) return cm({ type: 'cm.fixsale', lot: R.pick(sold).id, team: R.p(0.7) ? R.pick(T) : undefined, amt: R.p(0.7) ? m(80) : undefined });
  if (r < 0.8) return cm({ type: 'cm.assign', pid: pid(), team: t, amt: m(80) });
  if (r < 0.82 && L) return cm({ type: 'cm.bid', lot: L.id, team: t, amt: A.nextBid(S, L) });
  if (r < 0.84) return cm({ type: 'cm.nominate', pid: pid(), team: t, amt: m(20) });
  if (r < 0.86 && L) return cm({ type: 'cm.clock', lot: L.id, secs: R.pick([0, 5, 600, 7200]) });
  if (r < 0.88) return cm({ type: 'cm.turn', team: t });
  if (r < 0.89) return cm({ type: 'cm.order', order: T.slice().sort(() => R.r() - 0.5) });
  if (r < 0.92) { const x = A.team(S, t), q = R.r(); return cm(q < 0.35 ? { type: 'cm.team', team: t, spots: Math.max(-2, x.spots + R.n(5) - 2) } : q < 0.6 ? { type: 'cm.team', team: t, budget: Math.max(0, x.budget + 50 * (R.n(9) - 4)) } : q < 0.8 && x.cap ? { type: 'cm.team', team: t, cap: { com: x.cap.com.map((v) => Math.max(0, v + 50 * (R.n(5) - 2))) } } : { type: 'cm.team', team: t, tok: R.n(4) }); }
  if (r < 0.94) { const c = S.calls && R.pick(S.calls); if (c) return cm({ type: 'cm.call', pid: c.id, y: R.n(4) }); }
  if (r < 0.945) return cm({ type: 'cm.pool', pid: pid(), [R.pick(['remove', 'restore'])]: true });
  if (r < 0.955) return cm({ type: 'cm.pool', pid: pid(), htd: R.p(0.7) ? t : null });
  if (r < 0.9575 || (S.last && R.p(0.15))) return cm({ type: 'cm.last', off: S.last && R.p(0.6) ? 1 : undefined, end: R.p(0.4) ? 0 : undefined });
  if (r < 0.96 || (!S.lots.length && R.p(0.02))) return cm({ type: 'cm.end' });
  if (r < 0.965) return cm({ type: 'cm.start', force: 1 });
  const P = {}, st = S.settings, one = [
    () => { P.extSecs = R.pick([0, 15, 600, 7200]); }, () => { P.extMode = R.pick(['least', 'add']); P.extMax = R.pick([0, 3600]); }, () => { P.openSecs = R.pick([60, 3600, 86400]); }, () => { P.nomMode = R.pick(['tokens', 'turns']); },
    () => { P.nomSecs = R.pick([0, 60, 1800]); }, () => { P.maxLots = R.pick([0, 1, 3]); }, () => { P.tokenTo = R.pick(['nominator', 'winner']); }, () => { P.reserve = !st.reserve; }, () => { P.sleep = { on: !st.sleep.on, from: R.pick([0, 1320]), to: 480, tz: st.sleep.tz }; },
    () => { P.sleepBids = !st.sleepBids; }, () => { P.futureCap = R.pick(['off', 'warn', 'block']); }, () => { P.htdPct = R.pick([0, 10, 25]); }, () => { P.unit = R.pick([1, 10]); }, () => { P.maxBid = R.pick([0, 300, 500]); }, () => { P.minBid = R.pick([100, 100, 150, 50]); },
    () => { if (st.caps.length) P.caps = st.caps.map((x) => x + 10 * (R.n(21) - 10)); }, () => { P.bands = R.pick([[[100, 290, 1], [300, 440, 2], [450, null, 4]], A.defaults().bands]); }, () => { P.stepTiers = R.p(0.5) ? [] : [[300, 50]]; }];
  R.pick(one)(); if (R.p(0.2)) R.pick(one)();
  return cm({ type: 'cm.settings', patch: P });
}

// now and then a move people seldom make: the same max sent twice, a max no higher than its bid, an edit form sent whole with one thing
// changed (or nothing), fewer nominations than are out, two rules changed at once... (--plain leaves them out: the referee's settled auctions)
function rare(R, S) {
  const T = S.teams.map((x) => x.t), t = R.pick(T), x = A.team(S, t), L = S.lots.length ? R.pick(S.lots) : null, sold = S.done.filter((d) => !d.ret && !d.void), u = S.settings.unit || 1, st = S.settings, c = S.calls && R.pick(S.calls);
  const pid = () => R.pick(Object.keys(S.pool)) || 'p1', m = (k) => { const a = 100 + 10 * R.n(k); return a - (a % u); }, mgr = (a, w) => ({ by: { t: w || t }, a }), cm = (a) => ({ by: { t: null, c: 1 }, a: R.p(0.2) ? Object.assign({ force: 1 }, a) : a });
  const has = T.flatMap((w) => Object.keys(S.maxes[w]).map((p) => [w, p, S.maxes[w][p].a])), h = has.length ? R.pick(has) : null, edit = (o) => Object.assign({ type: 'cm.team', team: t, spots: x.spots, budget: x.cap && R.p(0.5) ? undefined : x.budget, cap: x.cap ? { com: x.cap.com.slice(), adj: x.cap.adj.slice() } : undefined, tok: S.tok[t], name: x.name }, o);
  const all = [
    () => h && mgr({ type: 'max', pid: h[1], amt: h[2] }, h[0]),
    () => { const y = h && S.lots.find((l) => l.pid === h[1] && l.by !== h[0]); return y && mgr({ type: 'bid', lot: y.id, pid: y.pid, amt: Math.min(h[2], A.capFor(S, h[0], h[1])) }, h[0]); },
    () => { const a = L && A.nextBid(S, L); return L && mgr({ type: 'bid', lot: L.id, pid: R.p(0.9) ? L.pid : pid(), amt: a, max: R.pick([a, 0, a + u]) }); },
    () => { const a = m(8); return mgr({ type: 'nominate', pid: pid(), amt: a, max: R.pick([a, 0]) }); },
    () => h && mgr({ type: 'max', pid: h[1], amt: 0, auto: 1 }, h[0]),
    () => { const p = pid(); return mgr({ type: 'queue', on: 'now', items: [{ pid: p, amt: st.minBid }, { pid: p }, { pid: c ? c.id : pid() }, { pid: pid(), amt: R.pick([st.minBid, 0, st.minBid + 20 * u]) }].slice(R.n(3)) }); },
    () => cm(edit({ spots: x.spots + R.n(3) - 1 })), () => cm(edit({ budget: x.budget + 50 * (R.n(5) - 2) })), () => cm(edit({ tok: R.n(4) })), () => cm(edit({ name: R.pick([x.name, 'Team ' + t + t]) })),
    () => x.cap && cm(edit({ cap: { com: x.cap.com.map((v) => Math.max(0, v + 50 * (R.n(7) - 3))), adj: x.cap.adj } })),
    () => cm({ type: 'cm.pool', add: { id: R.pick([pid(), 'x' + R.n(4)]), n: 'Added', pos: 'D', htd: R.p(0.5) ? t : undefined } }), () => cm({ type: 'cm.pool', pid: h ? h[1] : pid(), remove: true }), () => { const o = Object.keys(S.pool).filter((p) => S.pool[p].out); return o.length && cm({ type: 'cm.pool', pid: R.pick(o), restore: true }); },
    () => sold.length && cm({ type: 'cm.fixsale', lot: R.pick(sold).id, amt: R.pick([0, 90, 100, 133]) }), () => cm({ type: 'cm.assign', pid: c ? c.id : pid(), team: t, amt: R.pick([0, 90, 233]) }),
    () => c && mgr({ type: 'call', pid: c.id, y: -1 }, c.t), () => S.status !== 'setup' && c && cm({ type: 'cm.call', pid: c.id, y: R.pick([0, 0, 1, 2]), a: R.p(0.4) ? 100 : undefined }),
    () => cm({ type: 'cm.settings', patch: { nomPerTeam: 1 + R.n(4) } }), () => cm({ type: 'cm.settings', patch: { nomPerTeam: 1 + R.n(3), nomMode: R.pick(['tokens', 'turns']), tokenTo: R.pick(['nominator', 'winner']) } }),
    () => cm({ type: 'cm.settings', patch: { minSalary: R.pick([90, 100, 50]), htdPct: R.pick([10, 25]) } }), () => cm({ type: 'cm.settings', patch: { name: 'Auction ' + R.n(9) } }), () => cm({ type: 'cm.settings', patch: { lockRules: !st.lockRules } }),
    () => cm({ type: 'cm.settings', patch: { sleep: { on: true, from: 60 * R.n(24), to: 60 * R.n(24), tz: 'America/New_York' }, sleepBids: R.p(0.5), extSecs: R.pick([0, 600]) } }),
    () => S.status === 'live' && cm({ type: 'cm.turn', team: t }), () => cm({ type: 'cm.pause', why: 'x', auto: 1 }), () => cm({ type: 'cm.nominate', pid: h ? h[1] : pid(), team: h ? h[0] : t, amt: st.minBid })];
  return R.pick(all)();
}

// ------------------------------------------------------------------ a move applied, and everything that must hold after it
// what may not go under zero: money, spots and, where a later season's cap binds, the room in each
function rooms(S) { const o = {}, block = S.settings.futureCap === 'block'; S.teams.forEach((x) => { const r = A.room(S, x.t), v = [r.money, r.spotsLeft]; for (let k = 1; k < S.settings.caps.length; k++) v.push(block ? A.seasonRoom(S, x.t, k) || 0 : 0); o[x.t] = v; }); return o; }
const tokens = (S) => S.teams.reduce((n, x) => n + (S.tok[x.t] || 0) - ((S.owe || {})[x.t] || 0), 0) + S.lots.filter((l) => !l.noTok).length;
const awake = (S, a, b) => A.awakeBetween(S.settings, a, b);
function outside(S) { return J(S.teams.map((x) => A.view(S, x.t)).concat([S.log.length, S.seq, S.ng])); }
function step(C, rec) {
  let S = C.S; const was = J(S), a = rec.a, bad = (m) => { throw Object.assign(new Error(m), { rule: m.replace(/[\d.:$-]+|Team \w|\b[A-H]\b/g, '#').slice(0, 60) }); };
  if (rec.reload) { C.S = JSON.parse(was); return; }   // the server stopped and started: the state comes back from its file
  const pre = JSON.parse(was), room0 = rooms(pre), priv = a && (a.type === 'max' || a.type === 'queue' || a.type === 'cm.max'), whose = priv && a.type === 'cm.max' ? a.team : rec.by && rec.by.t, seen = priv ? S.teams.map((x) => J(A.view(S, x.t))).concat(J(A.view(S, null))) : null, ng0 = S.ng, seq0 = S.seq;
  let res;
  try { res = rec.tick ? { ok: A.tick(S, rec.at), tick: 1 } : A.apply(S, rec); } catch (e) { bad('it threw ' + e.message + ' ' + String(e.stack).split('\n')[1]); }
  if (!rec.tick && !res.ok && !(typeof res.err === 'string' && res.err)) bad('refused without a reason');
  if (rec.tick && J(S) === was && res.ok) bad('the clock says something changed, and nothing did');
  if (!res.ok) { if (J(S) !== was) bad(rec.tick ? 'the clock says nothing changed, and something did' : 'refused (' + res.err + ') but it changed something'); if (rec.tick) after(C, rec, pre, room0, bad); return res; }
  const kind = rec.tick ? 'tick' : a.trade != null ? 'cm.untrade' : a.type === 'cm.unsell' && pre.status === 'done' && S.status === 'live' ? 'cm.unsell after the end' : a.type; C.kept.push(rec); C.n[kind] = (C.n[kind] || 0) + 1;
  if (S.v !== pre.v + (res.own ? 0 : 1)) bad('the version went from ' + pre.v + ' to ' + S.v);
  // a private move: no other team, and no guest, sees anything change
  if (priv) {
    if (!!res.own !== (S.seq === seq0)) bad('a private move that ' + (res.own ? 'wrote' : 'didn\'t write') + ' in the history');
    if (res.own && res.t !== whose) bad('a private ' + a.type + ' is told to ' + res.t + ', not to ' + whose);
    if (res.own) S.teams.concat({ t: null }).forEach((x, i) => { if (x.t !== whose && J(A.view(S, x.t)) !== seen[i]) bad('a private ' + a.type + ' shows in another team\'s view'); });
    if (res.own && (S.ng !== ng0 || J(S.pool) !== J(pre.pool))) bad('a private ' + a.type + ' moves a number that shows later');
  }
  if (S.pv === pre.pv && J(S.pool) !== J(pre.pool)) bad('the pool changed and its number didn\'t: open pages keep the old one');
  after(C, rec, pre, room0, bad);
  return res;
}
function after(C, rec, pre, room0, bad) {
  const S = C.S, a = rec.a && rec.a.trade != null ? Object.assign({}, rec.a, { type: 'cm.untrade' }) : rec.a || {}, at = rec.at, st = S.settings;
  // the engine's own sums, but for a team over: that is judged against what it was before (below)
  A.audit(S).filter((x) => !/over its budget|over the .* cap|more players than open spots/.test(x)).forEach((x) => bad('sums: ' + x));
  const startNow = pre.status === 'setup' && S.status === 'live';
  if (!a.force && a.type !== 'cm.sync') {
    const r1 = rooms(S);
    S.teams.forEach((x) => r1[x.t].forEach((v, k) => {
      const w = room0[x.t][k] === undefined ? 0 : room0[x.t][k];
      if (!(v < 0 && v < w)) return;
      if (S.status === 'setup' && /call/.test(a.type) && !S.done.some((d) => d.by === x.t && !d.ret && !d.void)) return;   // nobody bought: its calls are being worked out
      if (a.type === 'cm.settings' && w < 0) return;   // over already: the new rule isn't what did it
      if (a.type === 'cm.settings' && k === 0 && !(A.room(S, x.t).won + A.room(S, x.t).leads)) return;   // a cap under the contracts it has: it just can't bid
      if (a.type === 'cm.team' && a.team === x.t && k === 1 && a.spots != null && !(A.room(S, x.t).won + A.room(S, x.t).leads)) return;   // a roster limit the commissioner says
      bad('Team ' + x.t + ' went over its ' + (k === 0 ? 'money' : k === 1 ? 'spots' : 'cap in season ' + k) + ' (' + w + ' → ' + v + ') with nobody saying "anyway"');
    }));
  }
  // sales: what each one cost and for how long follows the rules as they were when he was sold
  const had = {}; pre.done.forEach((d) => { had[d.id + ':' + d.soldAt] = 1; });
  S.done.forEach((d) => {
    if (had[d.id + ':' + d.soldAt] || d.void) return;
    const G = startNow ? S : pre, pay = A.payFor(Object.assign({}, G, { pool: S.pool }), d.by, d.pid, d.bid);
    if (d.pay !== pay || d.term !== A.term(G, d.bid)) bad('sale ' + d.id + ' at ' + d.bid + ' pays ' + d.pay + ' for ' + d.term + ', the rules say ' + pay + ' for ' + A.term(G, d.bid));
  });
  S.teams.forEach((x) => { const r = A.room(S, x.t), sum = A.results(S).filter((y) => y.now === x.t).reduce((s, y) => s + y.pay, 0); if (sum !== r.paid || r.money !== x.budget - r.paid - r.lead) bad('Team ' + x.t + '\'s sums: results ' + sum + ', paid ' + r.paid); });
  // a trade: what the two teams have together stays the same, nobody else's changes, and taking it back at once gives both what they had
  const has = (Z, t) => { const x = A.team(Z, t), r = A.room(Z, t), cap = x.cap || { com: [], adj: [], sheet: [] }; return [x.budget, x.spots, r.won, r.paid].concat([0, 1, 2, 3, 4].flatMap((k) => [cap.com[k] || 0, cap.adj[k] || 0, Z.done.reduce((n, d) => n + (!d.ret && !d.void && A.holder(d) === t && d.term > k ? d.pay : 0), 0)])); }, books = (Z, t) => ((A.team(Z, t).cap || {}).sheet || []).map((r) => J(r)).sort();
  if (/^cm\.(un)?trade$/.test(a.type)) {
    const X = a.type === 'cm.trade' ? S.trades[S.trades.length - 1] : S.trades.find((x) => x.id === a.trade), add = (Z) => { const p = has(Z, X.t[0]), q = has(Z, X.t[1]); return J(p.map((v, k) => (k === 5 && !X.t.every((t) => A.team(Z, t).cap) ? 0 : v + q[k]))); };   // (5: this season's adjustment, which a team without a cap sheet has only in its budget)
    if (add(S) !== add(pre)) bad('a trade made or lost something: ' + add(pre) + ' → ' + add(S));
    if (J(X.t.flatMap((t) => books(S, t)).sort()) !== J(X.t.flatMap((t) => books(pre, t)).sort())) bad('a trade lost a contract, or changed one');
    S.teams.forEach((x) => { if (X.t.indexOf(x.t) < 0 && (J(has(S, x.t)) !== J(has(pre, x.t)) || J(books(S, x.t)) !== J(books(pre, x.t)))) bad('a trade changed Team ' + x.t + ', which isn\'t in it'); });
    if (a.type === 'cm.trade') { const Z = JSON.parse(J(S)), r = A.apply(Z, { at, by: { c: 1 }, a: { type: 'cm.undo', trade: X.id, force: 1 } }); if (!r.ok) bad('a trade just made can\'t be taken back: ' + r.err); X.t.forEach((t) => { if (J(has(Z, t)) !== J(has(pre, t)) || J(books(Z, t)) !== J(books(pre, t))) bad('a trade taken back at once left Team ' + t + ' with something else: ' + has(pre, t) + ' → ' + has(Z, t)); }); }
  }
  S.done.forEach((d, i) => { const o = pre.done[i]; if (o && o.id === d.id && o.soldAt === d.soldAt && (o.by !== d.by || (o.to !== d.to && !/^cm\.(un)?trade$/.test(a.type)))) bad('sale ' + d.id + ' changed teams without a trade or a correction'); });
  // nominations by tokens: only the commissioner's changes make or lose any
  // (or, when they go to the winner, a board empty for a while: each team with room and none left gets exactly one)
  if (rec.a && rec.a.type === 'cm.unsell') S.teams.forEach((x) => { if (S.tok[x.t] > 0 && (S.owe || {})[x.t] > ((pre.owe || {})[x.t] || 0)) bad('Team ' + x.t + ' has a nomination free and owes one more: too many players up at once'); });
  const more = tokens(S) - tokens(pre), given = S.teams.filter((x) => S.tok[x.t] !== pre.tok[x.t]);
  if (rec.tick && more > 0 && pre.status === 'live' && !pre.lots.length && !S.lots.length && st.tokenTo === 'winner' && given.length === more && given.every((x) => !pre.tok[x.t] && S.tok[x.t] === 1 && A.canTurn(S, x.t))) {
    C.n.refill = (C.n.refill || 0) + 1;
    if (S.teams.some((x) => !S.tok[x.t] && A.canTurn(S, x.t))) bad('an empty board gave some teams a nomination and left another without');
    if (awake(S, C.empty, at) < C.need - 1) bad('an empty board gave nominations out after ' + awake(S, C.empty, at) / 1000 + ' s, not ' + C.need / 1000);
  } else if (S.status === 'live' && pre.status === 'live' && st.nomMode === 'tokens' && pre.settings.nomMode === 'tokens' && !(a.type === 'cm.team' && a.tok != null) && more !== S.teams.length * (st.nomPerTeam - pre.settings.nomPerTeam)) bad('nominations held and out went from ' + tokens(pre) + ' to ' + tokens(S));
  // since when nobody has been up with the auction running, and how long that has to last before nominations are given out
  const gap = Math.min(st.extSecs || st.openSecs, 3600) * 1000;
  if (S.lots.length || pre.lots.length || S.paused || pre.paused || S.last || pre.last || S.status !== 'live' || pre.status !== 'live') { C.empty = at; C.need = gap; } else C.need = (a.patch || {}).sleep ? 0 : Math.min(C.need, gap);
  // lots: prices go up, clocks move only as the rules say
  const plain = !S.paused && !pre.paused && a.type !== 'cm.clock' && a.type !== 'cm.undo' && !(a.type === 'cm.settings');
  S.lots.forEach((L) => {
    const o = pre.lots.find((x) => x.id === L.id);
    if (!(L.ends > 0) || !A.team(S, L.by) || !S.pool[L.pid]) bad('lot ' + L.id + ' is broken: ' + J(L).slice(0, 200));
    if (S.maxes[L.by] && S.maxes[L.by][L.pid] && S.maxes[L.by][L.pid].a > 0 && S.maxes[L.by][L.pid].a < L.bid && o && o.bid === L.bid && o.by === L.by && /max$/.test(a.type)) bad('a max under the bid it leads with');
    if (!o) return;
    if (L.bid < o.bid && a.type !== 'cm.undo') bad('the price fell on ' + L.id + ' (' + o.bid + ' → ' + L.bid + ')');
    if (L.bid > o.bid && L.by === o.by && L.bid > Math.max(o.bid, (pre.maxes[L.by][L.pid] || {}).a || 0) && !/max$/.test(a.type)) bad('Team ' + L.by + ' bid itself up past its own max');
    // new rules leave the clock time each lot has; in a pause, a lot put back or given time keeps it for the resume
    if (a.type === 'cm.settings' && !S.paused && L.bid === o.bid && L.by === o.by && Math.abs(awake(S, at, L.ends) - A.awakeBetween(pre.settings, at, o.ends)) > 1) bad('new rules changed the time left on ' + L.id);
    if (S.paused && /undo|clock|unsell/.test(a.type) && L.ends !== o.ends && Math.abs(S.paused.rem[L.id] - awake(S, S.paused.at, L.ends)) > 1) bad('in a pause, ' + L.id + ' shows one time left and resumes with another');
    if (!plain) return;
    if (L.ends < o.ends) bad('time was taken off ' + L.id);
    const moved = L.bid !== o.bid || L.by !== o.by, left = awake(S, at, L.ends), was = awake(S, at, o.ends);
    if (!moved && left !== was) bad('the clock on ' + L.id + ' changed with no bid');
    if (moved && st.extMode === 'least' && left < st.extSecs * 1000) bad('a bid left ' + left / 1000 + ' s on ' + L.id + ', under ' + st.extSecs);
    if (moved && st.extMode === 'least' && left > Math.max(was, st.extSecs * 1000) + 1) bad('a bid added more than the rule on ' + L.id);
    if (moved && st.extMode === 'add' && st.extMax && left > Math.max(was, st.extMax * 1000) + 1) bad('bids pushed ' + L.id + ' past the most a clock can hold');
  });
  // an undone bid's old clock comes back, but not one that sells him before anybody can answer
  if (a.type === 'cm.undo') { const L = S.lots.find((x) => x.id === a.lot), o = pre.lots.find((x) => x.id === a.lot), t0 = S.paused ? S.paused.at : at, l1 = awake(S, t0, L.ends), l0 = awake(S, t0, o.ends); if (l1 < Math.min(l0, gap) - 1) bad('an undo left ' + l1 / 1000 + ' s on ' + L.id + ', which had ' + l0 / 1000); }
  if (a.type === 'cm.resume' && !a.minSecs) S.lots.forEach((L) => { const w = pre.paused.rem[L.id], o = pre.lots.find((x) => x.id === L.id); if (w != null && L.bid === o.bid && L.by === o.by && Math.abs(awake(S, at, L.ends) - w) > 1) bad('the pause changed the time left on ' + L.id); });
  // every max that can bid has bid
  if (S.status === 'live' && !S.paused && !S.wait && (st.sleepBids || !A.asleep(st, at))) S.lots.forEach((L) => S.teams.forEach((x) => {
    if (x.t === L.by) return;
    const eff = Math.min(A.myMax(S, x.t, L.pid), A.capFor(S, x.t, L.pid)); if (eff - (eff % st.unit) > L.bid) bad('Team ' + x.t + '\'s max of ' + eff + ' waits while Team ' + L.by + ' leads ' + L.id + ' at ' + L.bid);
  }));
  // a bid made by a max the commissioner entered says so in the history, and no other one does
  S.log.forEach((e) => { if (e.s <= pre.seq || e.k !== 'auto') return; const m = S.maxes[e.t][e.p] || pre.maxes[e.t][e.p]; if (!!e.cm !== !!(m && m.c)) bad('a max\'s bid ' + (e.cm ? 'says' : 'doesn\'t say') + ' that the commissioner entered it'); });
  // of two equal maxes the one set first leads
  if (S.status === 'live' && !S.paused && !S.wait && (st.sleepBids || !A.asleep(st, at))) S.lots.forEach((L) => S.teams.forEach((x) => {
    const m = S.maxes[x.t][L.pid], w = S.maxes[L.by][L.pid]; if (x.t === L.by || !m || m.a < L.bid || A.capFor(S, x.t, L.pid) < L.bid) return;
    if (L.bid % st.unit === 0 && !(w && Math.min(w.a, A.capFor(S, L.by, L.pid)) > L.bid) && m.at < (w && w.a >= L.bid ? Math.min(w.at, L._from || L.leadAt) : L._from || L.leadAt)) bad('Team ' + x.t + '\'s earlier max is as high as Team ' + L.by + '\'s, which leads ' + L.id);
  }));
  // a max goes only as far as it must: never past what its team typed, or one step over the best anybody else bid
  const mine = S.log.filter((e) => e.s > pre.seq && e.l && !e.u), over = (b) => { const n = b + A.stepAt(st, b), u = st.unit || 1; return n % u ? n + u - n % u : n; };
  if (a.type !== 'cm.undo' && a.type !== 'cm.settings') S.lots.forEach((L) => {
    const o = pre.lots.find((x) => x.id === L.id), E = mine.filter((e) => e.l === L.id && e.a); if (!E.length || (o && o.bid === L.bid && o.by === L.by)) return;
    const typed = Math.max(0, ...E.filter((e) => e.t === L.by && /^(open|bid|cm|reopen)$/.test(e.k)).map((e) => e.a)), rival = Math.max(o ? o.bid : 0, ...E.filter((e) => e.t !== L.by).map((e) => e.a));
    if (L.bid > Math.max(typed, over(rival))) bad('Team ' + L.by + '\'s max went to ' + L.bid + ' on ' + L.id + ', and the best anybody else bid is ' + rival);
    if (o && a.type === 'bid' && a.lot === L.id && o.ends <= at) bad('a bid counted after time was up on ' + L.id);
  });
  // whoever took the lead or went higher still has the minimum bid for each other open spot
  if (st.reserve && !/^cm\.(settings|team|trade|untrade|sync|undo|unsell|fixsale|assign|calls?|start)$/.test(a.type || '')) S.teams.forEach((x) => {
    const led = pre.lots.filter((o) => o.by === x.t && !S.lots.some((L) => L.id === o.id && L.by === x.t) && S.lots.some((L) => L.id === o.id)), up = S.lots.filter((L) => L.by === x.t && !pre.lots.some((o) => o.id === L.id && o.by === x.t && o.bid === L.bid));
    const r = A.room(S, x.t); if (up.length && !led.length && r.money < r.spotsLeft * st.minBid) bad('Team ' + x.t + ' bid money it needs for its other spots: ' + r.money + ' left for ' + r.spotsLeft);
  });
  // the clock again at the same moment has nothing more to do, and the next thing due is still ahead
  if (rec.tick ) { const Z = JSON.parse(J(S)); if (A.tick(Z, at) && A.tick(Z, at) && A.tick(Z, at)) bad('the clock never settles'); const n = A.nextDue(S); if (n && n <= at && S.status === 'live') bad('something due at ' + n + ' was left at ' + at); }
  // after the last players are called no team, queue or turn puts anyone up; the ones up run on, and with the last one sold it's over
  if (pre.last && S.last && !S.log.every((e) => e.s <= pre.seq || e.k !== 'open' || e.cm)) bad('a team put a player up after the last players were called');
  if (S.last && S.turn) bad('a team is on the clock to nominate after the last players were called');
  if (rec.tick && S.last && S.last.end && S.status === 'live' && !S.paused && !S.lots.length) bad('the last players are sold and the auction goes on');
  if (rec.tick && pre.status === 'live' && S.status === 'done' && !(((pre.last && pre.last.end) || (pre.lastAt && pre.lastAt.end && pre.lastAt.at <= at)) && !S.lots.length)) bad('the auction ended by itself');
  // ... called by the commissioner, or by themselves at the time set before: not sooner, not later (a pause waits for the resume), and nobody gets in after it
  const T = pre.lastAt && a.type !== 'cm.lastat' ? pre.lastAt.at : 0;
  if (S.last && !pre.last && a.type !== 'cm.last' && !(T && T <= at && (rec.tick || a.type === 'cm.resume'))) bad('the last players were called by nobody');
  if (T && T <= at && (rec.tick ? pre.status === 'live' && !pre.paused : a.type === 'cm.resume' && pre.status === 'live') && !S.last) bad('the time for the last players went by and nothing happened');
  if (T && T <= at && pre.status === 'live' && S.log.some((e) => e.s > pre.seq && e.k === 'open' && !e.cm)) bad('a team put a player up after the time set for the last players');
  if (T && T > at && S.status === 'live' && a.type !== 'cm.last' && J(S.lastAt && [S.lastAt.at, S.lastAt.end]) !== J([T, pre.lastAt.end])) bad('the time set for the last players moved');
  if (S.last && !pre.last && !rec.tick && a.type !== 'cm.last' && S.log.some((e) => e.s > pre.seq && e.k === 'last' && e.at !== at)) bad('called at the resume, and written down for another time');
  if (T && S.log.filter((e) => e.k === 'lastat' && e.soon && e.s > ((S.log.filter((x) => x.k === 'lastat' && x.cm).pop() || {}).s || 0)).length > 1) bad('the reminder of the last players came twice');
  if (rec.tick && T && T <= at && S.last && !pre.last && S.last.at !== T) bad('called at ' + S.last.at + ', and set for ' + T);
  // turns
  if (S.turn && !(S.turn.i >= 0 && S.turn.i < S.order.length)) bad('the turn is nobody\'s: ' + J(S.turn));
  if (S.turn && (st.nomMode !== 'turns' || S.status !== 'live')) bad('a turn with no turns');
  if (rec.tick && S.status === 'live' && !S.paused && !S.last && st.nomMode === 'turns') {
    if (S.turn ? !A.canTurn(S, S.order[S.turn.i]) : S.teams.some((x) => A.canTurn(S, x.t))) bad(S.turn ? 'Team ' + S.order[S.turn.i] + ' is on the clock and can\'t nominate' : 'nobody is on the clock and somebody can nominate');
    const full = st.maxLots && S.lots.length >= st.maxLots;
    if (S.turn && !!S.turn.ends !== !!(st.nomSecs && !full)) bad('the turn\'s clock is ' + (S.turn.ends ? 'running' : 'stopped') + ' on a ' + (full ? 'full' : 'free') + ' board');
  }
  // what a team sees has nothing of the others': the view is the same with their maxes and queues gone
  const t = S.teams[(S.seq + S.v) % S.teams.length].t, X = JSON.parse(J(S));
  S.teams.forEach((x) => { if (x.t !== t) { X.maxes[x.t] = {}; if (X.nq) delete X.nq[x.t]; if (X.mn) delete X.mn[x.t]; } });
  X.lots.forEach((l) => { (l._u || []).forEach((q) => { q.pre = q.post = null; }); });
  const v = J(A.view(S, t)); if (J(A.view(X, t)) !== v) bad('Team ' + t + '\'s view has something of another team\'s');
  // the page works its own sums out from that view: they're the engine's
  const P = A.fromView(JSON.parse(v), S.pool); S.lots.slice(0, 4).map((l) => l.pid).concat(['']).forEach((pid) => { if (A.capFor(P, t, pid) !== A.capFor(S, t, pid)) bad('the page\'s most-you-can-bid isn\'t the engine\'s'); });
  const kept = C.lines.length && J(S); C.lines.forEach((l) => { const e = l.go(S); if (e) throw Object.assign(new Error(e), { rule: 'a page with parts left out' }); }); if (C.lines.length && J(S) !== kept) bad('leaving parts out of a view changed the auction itself');
  if (a.type === 'cm.sync') { const own = (Y) => J(A.view(Y, null).teams.map((x) => x.own || [0, 0, 0])); if (own(pre) !== own(S)) bad('bringing HQ\'s changes in lost the commissioner\'s own: ' + own(pre) + ' → ' + own(S)); }
}
// two pages, the first team's and a guest's, in one auction of four (it doubles the time one takes). The line's luck is its own dice
let lined = true;
const lines = () => { if (!lined) return []; const D = rng(4711); return [0, 1].map((i) => { const l = VK.link(A, stale ? VK.staleCore() : null); return { l, go: (S) => l.change(() => A.view(S, i ? null : S.teams[0].t), D.r) }; }); };
function start(setup) { return { lines: lines(), S: A.create(cp(setup), T0), setup, hq: cp(setup), kept: [], n: {} }; }
// at the end: everything out of the engine works, and the moves that counted rebuild it
function finish(C) {
  const S = C.S, bad = (m) => { throw Object.assign(new Error(m), { rule: m.slice(0, 60) }); };
  A.historyCsv(S); A.resultsCsv(S); A.contractRows(S); A.callRows(S); A.entries(S);
  const odd = A.historyRows(S).slice(1).find((r) => !/^[A-Z]/.test(r[2])); if (odd) bad('the history file has a code for what happened: ' + odd[2]);
  const R = A.create(cp(C.setup), T0); C.kept.forEach((r) => { const x = JSON.parse(J(r)); if (x.tick) A.tick(R, x.at); else A.apply(R, x); });
  if (J(R) !== J(S)) { const k = Object.keys(S).filter((q) => J(R[q]) !== J(S[q])); bad('replaying the moves gives another auction (' + k.join(', ') + ')'); }
}
// the same moves again: the error they end in, or null
function rerun(setup, recs) {
  const C = start(setup);
  try { recs.forEach((r) => step(C, JSON.parse(J(r)))); finish(C); return null; } catch (e) { return e; }
}
function shrink(setup, recs, rule) {
  let L = recs, size = Math.ceil(L.length / 2);
  while (size >= 1) {
    let cut = false;
    for (let i = L.length - size; i >= -size + 1; i -= size) { const K = L.slice(0, Math.max(0, i)).concat(L.slice(Math.max(0, i) + size)); if (K.length === L.length) continue; const e = rerun(setup, K); if (e && e.rule === rule) { L = K; cut = true; } }
    if (!cut || size > 1) size = size === 1 ? (cut ? 1 : 0) : Math.floor(size / 2);
  }
  return L;
}
function run(seed) {
  lined = stale || seed % 4 === 1;
  const R = rng(seed), Q2 = rng(seed + 5e8), setup = makeSetup(R), recs = []; let now = T0;
  // "Last players" at a set time comes from its own dice, so an auction asked for by its number stays the one it was (--plain: without)
  const Q = rng(seed + 7e8), often = PLAIN ? 0 : Q.pick([0, 0.01, 0.03]), Q3 = rng(seed + 9e8), Q4 = rng(seed + 11e8), swaps = TRADES ? Q4.pick([0, 0.03, 0.08]) : 0, Q5 = rng(seed + 15e8), phoned = MORE ? Q5.pick([0, 0.04, 0.1]) : 0;
  contracts(rng(seed + 13e8), setup);
  if (!PLAIN && Q3.p(0.2)) setup.lastAt = { at: Math.max(T0, setup.settings.startAt || 0) + Q3.pick([1, 2 * M, 3 * H, 2 * DAY, 89 * DAY]) + Q3.n(900), end: Q3.p(0.5) ? 0 : 1 };   // (already in the setup)
  const C = start(setup);
  const timed = (S) => (S.lastAt && Q.p(0.3) ? { type: 'cm.lastat', off: 1 } : { type: 'cm.lastat', to: Q.p(0.06) ? now - Q.n(3) : Q.p(0.15) && S.lots.length ? Q.pick(S.lots).ends : Q.p(0.15) && S.turn && S.turn.ends ? S.turn.ends : now + Q.pick([1000, 5000, 60e3, 16 * M, 40 * M, 3 * H, 9 * H, 2 * DAY]) + Q.n(900), end: Q.p(0.5) ? 0 : undefined });
  const go = (rec) => { rec = JSON.parse(J(rec)); recs.push(rec); return step(C, rec); };   // (as the record file has it)
  try {
    for (let k = 0; k < STEPS; k++) {
      const was = now; now += R.pick([0, 0, 1000, 5000, 20e3, 5 * M, 40 * M, 3 * H]) + R.n(900); if (R.p(0.01)) now += 2 * DAY;
      if (R.p(0.01)) go({ reload: 1 });
      const L = C.S.lastAt;   // (somebody at that very moment, before the clock has looked or after)
      if (L && L.at - 10 * M > was && L.at - 10 * M < now) go({ at: L.at - 10 * M, tick: 1 });   // (and in the minutes before, when it's said again)
      if (L && L.at > was && L.at < now && Q.p(0.5)) { if (Q.p(0.5)) go({ at: L.at, tick: 1 }); go({ at: L.at, by: { t: C.S.turn ? C.S.order[C.S.turn.i] : Q.pick(C.S.teams).t }, a: { type: 'nominate', pid: Q.pick(Object.keys(C.S.pool)) || 'p1', amt: 200 } }); }
      go({ at: now, tick: 1 }); if (Q.p(often)) go({ at: now, by: { t: null, c: 1 }, a: timed(C.S) });
      if (Q4.p(swaps)) go(Object.assign({ at: now }, deal(Q4, C.S)));
      if (Q5.p(phoned) && C.S.lots.length) { const S = C.S, l = Q5.pick(S.lots), t = Q5.p(0.15) ? l.by : Q5.pick(S.teams).t, cur = (S.maxes[t][l.pid] || {}).a, nx = A.nextBid(S, l), u = S.settings.unit || 1; go({ at: now, by: { t: Q5.p(0.2) ? Q5.pick(S.teams).t : null, c: 1 }, a: { type: 'cm.max', lot: l.id, pid: l.pid, team: t, amt: Q5.p(0.1) ? 0 : Q5.p(0.1) && cur ? cur : Q5.p(0.15) ? l.bid : Q5.p(0.15) ? A.capFor(S, t, l.pid) : nx + u * 10 * Q5.n(25) } }); }
      if (MORE && C.S.status === 'done' && Q5.p(0.15)) { const d = C.S.done.filter((x) => !x.ret && !x.void); if (d.length) go({ at: now, by: { t: null, c: 1 }, a: { type: 'cm.unsell', lot: Q5.pick(d).id, how: 'reopen', open: 1 } }); }
      const m = (!PLAIN && Q2.p(0.12) && rare(Q2, C.S)) || move(R, C.S, C); if (m) go(Object.assign({ at: now }, m));
    }
    // to the end: queues off, running, every clock down
    if (C.S.status === 'setup') go({ at: now, by: { c: 1 }, a: { type: 'cm.start', force: 1 } });
    C.S.teams.forEach((x) => go({ at: now, by: { t: x.t }, a: { type: 'queue', on: '', items: [] } })); if (C.S.paused) go({ at: now, by: { c: 1 }, a: { type: 'cm.resume' } });
    for (let i = 1; i <= 3; i++) go({ at: now + i * 70 * DAY, tick: 1 });
    if (C.S.lots.length) throw Object.assign(new Error('lots still up after 210 days'), { rule: 'lots still up' });
    finish(C);
    return { C, recs };
  } catch (e) { return { C, recs, setup, e }; }
}

const DUMP = process.argv.indexOf('--dump');
if (DUMP > 0) {
  const T = require('./auction_trace.js'), dir = process.argv[DUMP + 1], n = ONE ? 1 : arg('--count', 20);
  for (let seed = ONE || FROM, k = 0; k < n; k++, seed++) { const x = run(seed), base = A.create(cp((x.C || {}).setup || x.setup), T0); T.write(path.join(dir, 'random-' + seed + '.jsonl'), base, x.recs); }
  process.exit(0);
}
const t1 = Date.now(), seen = {}, tot = {}; let runs = 0, moves = 0, refused = 0, fails = 0, sales = 0; const pv = { put: 0, whole: 0, miss: 0, lost: 0 };
for (let seed = ONE || FROM; ONE ? seed === ONE : (Date.now() - t1 < SECS * 1000 && fails < 6); seed++) {
  const x = run(seed); runs++; moves += x.C.kept.length; refused += x.recs.length - x.C.kept.length; sales += x.C.S.log.filter((e) => e.k === 'sold').length;
  x.C.lines.forEach((l) => Object.keys(pv).forEach((k) => { pv[k] += l.l.n[k]; }));
  Object.keys(x.C.n).forEach((k) => { tot[k] = (tot[k] || 0) + x.C.n[k]; });
  if (!x.e) continue;
  const rule = x.e.rule || x.e.message.slice(0, 60);
  if (seen[rule]) { seen[rule]++; continue; }
  seen[rule] = 1; fails++;
  console.log('FAIL seed ' + seed + ': ' + x.e.message + (x.e.rule ? '' : '\n' + x.e.stack));
  const L = shrink(x.setup, x.recs, rule), e2 = rerun(x.setup, L), s = x.setup.settings;
  console.log('  down to ' + L.length + ' of ' + x.recs.length + ' moves' + (e2 ? ' (' + e2.message + ')' : '') + ', teams ' + x.setup.teams.map((y) => y.t + ' $' + y.budget + '/' + y.spots).join(' ') + ', ' + s.nomMode + ' ' + J({ maxLots: s.maxLots, nomSecs: s.nomSecs, futureCap: s.futureCap, caps: s.caps, unit: s.unit, reserve: s.reserve, extMode: s.extMode, sleep: s.sleep.on, sleepBids: s.sleepBids, tokenTo: s.tokenTo, nomPerTeam: s.nomPerTeam }));
  L.slice(-14).forEach((r) => console.log('    +' + ((r.at - T0) / 1000 || 0) + ' s ' + (r.reload ? 'saved and loaded' : r.tick ? 'tick' : (r.by.t || '') + (r.by.c ? '*' : '') + ' ' + J(r.a).slice(0, 260))));
}
if (V) console.log(J(tot));
if (!ONE && !stale) {   // the same with a page that keeps an old list of sales under the new one's hash: it has to be noticed
  stale = true; let k = 0, got = null; while (k < 30 && !got) { const x = run(FROM + k++); if (x.e && x.e.rule === 'a page with parts left out') got = x.e.message; } stale = false;
  console.log('  views put together from parts: ' + pv.put + ', whole ones: ' + pv.whole + '; messages lost on the way: ' + pv.lost + ', parts found missing and asked for again: ' + pv.miss + '. Planted wrong: ' + (got ? 'caught in auction ' + k + ' (' + got + ')' : 'NOT caught'));
  if (!got || pv.put < 1000 || !pv.miss) { fails++; console.log('FAIL the parts of a view were not put to the test'); }
}
const never = ['nominate', 'bid', 'max', 'queue', 'pass', 'call', 'cm.call', 'cm.calls', 'cm.sync', 'cm.assign', 'cm.pause', 'cm.resume', 'cm.undo', 'cm.void', 'cm.unsell', 'cm.unsell after the end', 'cm.fixsale', 'cm.bid', 'cm.max', 'cm.nominate', 'cm.clock', 'cm.turn', 'cm.order', 'cm.team', 'cm.pool', 'cm.settings', 'cm.end', 'cm.last', 'cm.lastat', 'cm.reopenAuction', 'cm.entered', 'cm.trade', 'cm.untrade'].filter((k) => !tot[k]);
if (!ONE && runs > 100 && never.length) { fails++; console.log('FAIL never got through: ' + never.join(', ')); }
Object.keys(seen).forEach((k) => { if (seen[k] > 1) console.log('  (' + seen[k] + ' auctions failed the same way: ' + k + ')'); });
console.log((fails ? '❌' : '✅') + ' random auctions: ' + runs + ' auctions from seed ' + (ONE || FROM) + ', ' + moves + ' moves counted, ' + refused + ' refused, ' + sales + ' sales, ' + fails + ' problem' + (fails === 1 ? '' : 's') + ' (' + Math.round((Date.now() - t1) / 1000) + ' s)');
process.exit(fails ? 1 : 0);
