#!/usr/bin/env node
/* Whole mock auctions on the auction room's rules engine (assets/js/auction-core.js), with a clock that jumps from one event to
   the next: next summer's real pool, budgets and open spots (as the setup page builds them), 14 simulated managers
   (auction_bots.js) who pay about what the league paid in 2026, and a different set of rules each time: nominations by tokens and
   by turns, clocks that keep a least time and clocks that add time, overnight hours, 24-hour clocks down to two-minute ones, 1 to
   all players up at once, managers who are slow, away for days or never come, slips and moves the rules must refuse, nomination
   queues, private maxes, contract calls, and a commissioner correcting things in the middle.

   A referee with its own sums (none of the engine's) watches every change: money, open spots, the $1M kept for each open spot,
   later seasons' caps, raises, clocks, whose turn it is, nominations left; each sale's price has to follow from the bids; nothing
   closes overnight or early. At the end the records replayed have to give the same auction, every export has to match, and the
   auction has to have run down by itself.

   node tools/test/check_auction_mocks.js                 every setup once, two at a time (under a minute)
     --only 7 [--seed 3]    one setup (a number or part of its name), one seed: the same auction every time
     --seed 3               another seed for all of them
     --dump <folder>        writes the auctions (--only's, or all) down for the referee (auction_trace.js, auction_referee.py)
     --table 12 [--jobs 2]  the table for docs/AUCTION_DECISIONS.md: 12 auctions a setup (some minutes)
     --real 20              the league's 2026 auction replayed 20 times beside the real one (how well the managers are tuned) */
'use strict';
const path = require('path'), cp = require('child_process');
const X = require(path.join(__dirname, 'auction_bots.js')), A = X.A;
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] != null && !/^--/.test(argv[i + 1]) ? argv[i + 1] : d; };
const H = 3600e3, DAY = 24 * H, MIN = 60e3, HOUR = 3600;
const ET = 'America/New_York';

// ------------------------------------------------------------------ the setups
// set: rules changed from the defaults; row: its name in the table (no row: only checked, or the same length as another)
const off = { on: false, from: 0, to: 480, tz: ET }, night = { on: true, from: 0, to: 480, tz: ET };
const live = (o) => Object.assign({ sleep: off, nomMode: 'turns', openSecs: 120, extSecs: 30, nomSecs: 60 }, o);
const SETUPS = [
  { row: 'The defaults: 24-hour clock, a bid leaves at least 12, stopped overnight, 3 up per team', set: {} },
  { row: '12-hour clock, a bid leaves at least 6', set: { openSecs: 12 * HOUR, extSecs: 6 * HOUR } },
  { row: '24-hour clock, a bid leaves at least 4', set: { extSecs: 4 * HOUR } },
  { row: 'The defaults, clocks never stop', set: { sleep: off } },
  { row: 'The defaults, no bids overnight', set: { sleepBids: false } },
  { row: '24-hour clock, a bid adds 2 hours (24 at most)', set: { extMode: 'add', extSecs: 2 * HOUR, extMax: 24 * HOUR } },
  { row: '12-hour clock, a bid adds 30 minutes (no limit)', set: { openSecs: 12 * HOUR, extMode: 'add', extSecs: HOUR / 2 } },
  { row: 'The defaults, 1 up per team', set: { nomPerTeam: 1 } },
  { row: 'The defaults, 2 up per team', set: { nomPerTeam: 2 } },
  { row: 'The defaults, 5 up per team', set: { nomPerTeam: 5 } },
  { name: 'nominations go to the winner', set: { tokenTo: 'winner' } },
  { row: 'The defaults, at most 14 up in all', set: { maxLots: 14 } },
  { row: 'By turns, 4 hours each, 14 up in all, 24-hour clock', set: { nomMode: 'turns', nomSecs: 4 * HOUR, maxLots: 14 }, queues: 0.8 },
  { row: 'By turns, 1 hour each, 8 up in all, 12-hour clock', set: { nomMode: 'turns', nomSecs: HOUR, maxLots: 8, openSecs: 12 * HOUR, extSecs: 3 * HOUR }, queues: 0.8 },
  { row: 'A live night: 1 player at a time, 2-minute clock, a bid leaves 30 seconds', set: live({ maxLots: 1 }), live: 1 },
  { row: 'A live night: 3 at a time, 2-minute clock, a bid leaves 30 seconds', set: live({ maxLots: 3 }), live: 1 },
  { row: 'A live night: 5 at a time, 3-minute clock, a bid adds 15 seconds (3 minutes at most)', set: live({ maxLots: 5, openSecs: 180, extMode: 'add', extSecs: 15, extMax: 180 }), live: 1, wrong: 0.02 },
  { row: 'A live night: 14 up (1 per team), 5-minute clock, a bid leaves 1 minute', set: live({ nomMode: 'tokens', nomPerTeam: 1, openSecs: 300, extSecs: 60 }), live: 1 },
  { name: 'bigger steps, $0.1M units, a $6M top bid, no overnight pause', set: { sleep: off, unit: 10, stepTiers: [[300, 20], [500, 50]], maxBid: 600 }, wrong: 0.1 },
  { name: 'later seasons refused, odd amounts, hometown 15%', set: { futureCap: 'block', htdPct: 15, step: 7, minBid: 100 }, wrong: 0.1 },
  { name: 'no $1M kept for open spots, 12-hour clocks', set: { reserve: false, openSecs: 12 * HOUR, extSecs: 6 * HOUR } },
  { row: 'The defaults, 4 managers away for 3 or 4 days', set: {}, away: 4, queues: 0.6 },
  { row: 'The defaults, only 7 managers ever show up', set: {}, never: 7 },
  { name: 'only 1 manager ever shows up', set: {}, never: 13 },
  { name: 'mistakes and moves the rules must refuse, all through', set: {}, wrong: 0.9 },
  { name: 'typing slips the commissioner undoes', set: { openSecs: 12 * HOUR, extSecs: 6 * HOUR }, slips: 0.05, wrong: 0.1 },
  { name: 'the commissioner corrects things all through (tokens)', set: {}, fix: 5, wrong: 0.1 },
  { name: 'the commissioner corrects things all through (turns, live)', set: live({ maxLots: 6 }), live: 1, fix: 90, slips: 0.01 },
  { name: 'the commissioner corrects things, later seasons refused, no bids overnight', set: { futureCap: 'block', sleepBids: false, openSecs: 12 * HOUR, extSecs: 6 * HOUR }, fix: 4 },
  { name: 'contract calls made by most teams first', set: { callsDef: 'proj' }, calls: 0.8 },
  { name: 'contract calls: players not decided are let go', set: { callsDef: 'pool', openSecs: 12 * HOUR, extSecs: 6 * HOUR }, calls: 0.5, wrong: 0.1 },
  { name: 'turns with everyone\'s list set for when time runs out, half of them never there', set: { nomMode: 'turns', nomSecs: 2 * HOUR, maxLots: 10, openSecs: 12 * HOUR, extSecs: 3 * HOUR }, queues: 1, late: 1, never: 7 },
  { name: 'the clocks go back an hour in the middle', set: { openSecs: 12 * HOUR, extSecs: 6 * HOUR }, start: 'fall' },
  { name: 'the clocks go forward an hour in the middle, nights of 11 PM to 7:30 AM, adding time', set: { sleep: { on: true, from: 1380, to: 450, tz: ET }, extMode: 'add', extSecs: HOUR, extMax: 12 * HOUR }, start: 'spring' },
  { name: 'every unowned player in the pool, Pacific nights', set: { sleep: { on: true, from: 60, to: 420, tz: 'America/Los_Angeles' }, openSecs: 8 * HOUR, extSecs: 2 * HOUR }, all: 1 },
  { name: 'queues for everyone, a full board', set: { maxLots: 5, openSecs: 4 * HOUR, extSecs: HOUR, nomPerTeam: 4 }, queues: 1 },
  // full: teams with no open spot, or two players over the limit, when it opens; room: the hour each lets somebody go (one spot, then a second)
  { row: 'The defaults, 5 teams full all the way through', set: {}, full: 5 },
  { row: 'The defaults, 5 teams full at the start, each with 2 spots by the second or third day', set: {}, full: 5, room: 30, queues: 0.6 },
  { name: 'by turns, 5 teams full at the start', set: { nomMode: 'turns', nomSecs: 2 * HOUR, maxLots: 10, openSecs: 12 * HOUR, extSecs: 3 * HOUR }, full: 5, room: 20, queues: 0.8 }
];
SETUPS.forEach((s, i) => { s.i = i + 1; s.name = s.name || s.row; });

// ------------------------------------------------------------------ the referee's own sums
const OFFS = {};
function tzOff(ms, tz) {   // minutes to add to UTC, by the quarter hour
  const k = tz + Math.floor(ms / 9e5); if (OFFS[k] != null) return OFFS[k];
  const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(ms)).forEach((x) => { p[x.type] = +x.value; });
  return (OFFS[k] = Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(ms / MIN) * MIN) / MIN));
}
const closedAt = (set, ms) => { const s = set.sleep; if (!s.on || s.from === s.to) return false; const m = (((Math.floor(ms / MIN) + tzOff(ms, s.tz)) % 1440) + 1440) % 1440; return s.from < s.to ? m >= s.from && m < s.to : m >= s.from || m < s.to; };
function clockTime(set, a, b) {   // clock time between two moments, a minute at a time
  if (!set.sleep.on) return b - a;
  let t = a, tot = 0;
  while (t < b) { const e = Math.min(b, (Math.floor(t / MIN) + 1) * MIN); if (!closedAt(set, t)) tot += e - t; t = e; }
  return tot;
}
const stepAt = (set, bid) => (set.stepTiers || []).reduce((s, r) => (bid >= r[0] ? r[1] : s), set.step);
const nextBid = (set, bid) => { const u = set.unit || 1; return Math.ceil((bid + stepAt(set, bid)) / u) * u; };
const payOf = (S, t, pid, bid) => (S.pool[pid] && S.pool[pid].htd === t && S.settings.htdPct ? Math.max(Math.min(bid, S.settings.minSalary), Math.round(bid * (100 - S.settings.htdPct) / 100)) : bid);
const yearsOf = (set, bid) => { let y = 1; set.bands.forEach((b) => { if (bid >= b[0]) y = b[2]; }); return y; };
// a team's money, open spots and later seasons after what it won and leads (without lot `skip`)
function books(S, t, skip) {
  const T = S.teams.find((x) => x.t === t), set = S.settings, b = { money: T.budget, spots: T.spots, later: null, has: 0 };
  if (T.cap && set.caps.length) b.later = set.caps.map((c, k) => c + (T.cap.adj[k] || 0) - (T.cap.com[k] || 0));
  const take = (pay, y) => { b.money -= pay; b.spots--; b.has++; if (b.later) for (let k = 0; k < Math.min(y, b.later.length); k++) b.later[k] -= pay; };
  S.done.forEach((d) => { if (d.by === t && !d.ret && !d.void) take(d.pay, d.term); });
  S.lots.forEach((l) => { if (l.by === t && l !== skip) take(payOf(S, t, l.pid, l.bid), yearsOf(set, l.bid)); });
  return b;
}
// could team t bid `amt` on him now?
function canPay(S, t, pid, amt) {
  const set = S.settings, L = S.lots.find((l) => l.pid === pid), b = books(S, t, L && L.by === t ? L : null), pay = payOf(S, t, pid, amt);
  if (b.spots < 1 || (set.maxBid && amt > set.maxBid) || amt % (set.unit || 1)) return false;
  const low = S.lots.reduce((x, l) => x + (l.by === t && l !== L ? Math.max(0, set.minBid - payOf(S, t, l.pid, l.bid)) : 0), 0);   // (his spot needs the whole minimum again if t is outbid)
  if (pay > b.money - (set.reserve ? (b.spots - 1) * set.minBid + low : 0)) return false;
  if (set.futureCap === 'block' && b.later) for (let k = 1; k < Math.min(yearsOf(set, amt), b.later.length); k++) if (pay > b.later[k]) return false;
  return true;
}

// ------------------------------------------------------------------ one auction
function run(cfg, seed, opt) {
  opt = opt || {};
  const bad = [], say = (m) => { if (bad.length < 40) bad.push(m); }, r = X.rng(X.hash('auction|' + cfg.i + '|' + seed));
  const E = X.hq().E, year = E.Y0 + 1, doc = opt.doc ? JSON.parse(JSON.stringify(opt.doc)) : X.setupNext({ all: !!cfg.all });
  // noon Eastern on a Tuesday in July; or the Friday before the clocks change (the first Sunday in November, the second in March)
  const sunday = (m, n) => { const d = new Date(Date.UTC(year, m, 1)); return Date.UTC(year, m, 1 + ((7 - d.getUTCDay()) % 7) + 7 * (n - 1)); };
  const t0 = cfg.start === 'fall' ? sunday(10, 1) - 2 * DAY + 16 * H : cfg.start === 'spring' ? sunday(2, 2) - 2 * DAY + 17 * H : sunday(6, 2) + 2 * DAY + 16 * H;
  Object.assign(doc.settings, cfg.set);
  const fullT = cfg.full ? doc.teams.slice().sort((x, y) => X.u01('full' + seed + x.t) - X.u01('full' + seed + y.t)).slice(0, cfg.full) : [];
  fullT.forEach((x, i) => { x.spots = i % 2 ? -2 : 0; });
  let S = A.create(doc, t0 - 5 * DAY);
  const base = JSON.stringify(S), recs = [], sent = [], teams = S.teams.map((x) => x.t), mark = {};   // mark: teams the commissioner put past a rule on purpose
  let now = t0 - 5 * DAY, ticksDue = 0, moves = 0, refused = 0, badOk = 0, ext = 0, cmDid = {}, cmNo = 0;
  // ---- records, as the server writes them
  const tick = (at) => { before(at); if (A.tick(S, at)) { recs.push({ at, tick: 1 }); sent.push({ at, tick: 1 }); after(at, null); ticksDue = at + 1000; } };
  const send = (at, by, a, isBad) => {
    a = JSON.parse(JSON.stringify(a)); before(at);
    const v0 = S.v, q0 = S.seq, whole = isBad && (++badOk % 25 === 0) ? JSON.stringify(S) : '', rec = { at, by, a }, x = A.apply(S, rec); sent.push(rec);
    if (x.ok) { moves++; recs.push(rec); after(at, rec); ticksDue = at + 1000; }
    else {
      refused++;
      if (typeof x.err !== 'string' || x.err.length < 5) say('refused without a reason: ' + JSON.stringify(a));
      if (S.v !== v0 || S.seq !== q0 || (whole && whole !== JSON.stringify(S))) say('a refused move changed the auction: ' + JSON.stringify(a) + ' (' + x.err + ')');
    }
    if (isBad && x.ok) say('a move the rules must refuse went through: ' + by.t + ' ' + JSON.stringify(a));
    return x;
  };
  // ---- the referee: what each change may do
  let was = { lots: {}, done: 0, seq: S.seq, set: S.settings };
  const look1 = () => { const o = {}; S.lots.forEach((l) => { o[l.id] = { bid: l.bid, by: l.by, ends: l.ends }; }); return o; };
  function before(at) {
    was = { lots: look1(), done: S.done.length, seq: S.seq, set: S.settings, turn: S.turn ? S.order[S.turn.i] : null, status: S.status, paused: S.paused };
    // the players about to be sold: nobody else's private max may still beat the price, if that team can pay it
    if (S.status === 'live' && !S.paused && !(S.wait && closedAt(S.settings, at) === false)) S.lots.forEach((l) => {
      if (l.ends > at) return;
      const u = S.settings.unit || 1, up = l.bid + u - (l.bid % u), mine = S.maxes[l.by][l.pid];
      teams.forEach((t) => {
        const m = S.maxes[t][l.pid]; if (t === l.by || !m) return;
        if (m.a >= up && canPay(S, t, l.pid, up)) say(l.id + ' closes at ' + l.bid + ' for ' + l.by + ' though ' + t + '\'s max of ' + m.a + ' beats it');
        else if (m.a === l.bid && mine && mine.a === m.a && m.at < l.leadAt && m.at < mine.at && canPay(S, t, l.pid, m.a) && !mark[t]) say(l.id + ': equal maxes, the later one won');
      });
    });
  }
  function after(at, rec) {
    const set = S.settings, a = rec ? rec.a : null, cm = !!(rec && rec.by.c);
    const log = A.logAfter(S, was.seq, 5000);
    S.lots.forEach((l) => {
      const p = was.lots[l.id];
      if (!p) { if (!/reopen/.test(log.map((e) => e.k).join())) { const c = clockTime(set, at, l.ends); if (Math.abs(c - set.openSecs * 1000) > 0 && l.n < 2 && set.extMode === 'least') say(l.id + ' opened with ' + c / 1000 + ' s on its clock, not ' + set.openSecs); } return; }
      if (cm && !/^cm\.bid$/.test(a.type)) return;   // the commissioner's own clock moves
      if (l.bid !== p.bid || l.by !== p.by) {
        if (l.bid < p.bid) say(l.id + ' went down from ' + p.bid + ' to ' + l.bid);
        const left = clockTime(set, at, l.ends), had = clockTime(set, at, p.ends), x = set.extSecs * 1000;
        if (l.ends > p.ends) ext++;
        const want = set.extMode === 'least' ? Math.max(had, x) : set.extMax ? Math.max(had, Math.min(had + x, set.extMax * 1000)) : had + x;
        if (left !== want) say(l.id + ' has ' + left / 1000 + ' s after a new high bid, not ' + want / 1000 + ' (' + had / 1000 + ' before)');
      } else if (l.ends !== p.ends && !cm) say(l.id + '\'s clock moved with no new high bid');
    });
    // what a team asked for is what the room keeps for it
    if (rec && !cm && /^(max|bid|nominate)$/.test(a.type)) {
      const pid = a.pid != null ? String(a.pid) : (S.lots.find((l) => l.id === a.lot) || {}).pid, m = ((S.maxes[rec.by.t] || {})[pid] || { a: 0 }).a;
      if (pid && (a.type === 'max' ? m !== a.amt : m < Math.max(a.amt, a.max || 0))) say(rec.by.t + ' asked for up to ' + Math.max(a.amt, a.max || 0) + ' on ' + pid + ' and the room kept ' + m);
    }
    // whose turn: only the team on the clock puts a player up (its own list included, a tick at a time)
    if (rec && a.type === 'nominate' && set.nomMode === 'turns' && rec.by.t !== was.turn) say(rec.by.t + ' put a player up on ' + was.turn + '\'s turn');
    if (set.maxLots && S.lots.length > set.maxLots && Object.keys(was.lots).length < S.lots.length && !cm) say(S.lots.length + ' players up, over the limit of ' + set.maxLots);
    if (was.status === 'live' && was.paused && !cm && (a ? a.type !== 'chat' && a.type !== 'queue' && a.type !== 'max' : true)) say('something moved while the auction was paused: ' + JSON.stringify(a));
    // each new sale
    S.done.slice(was.done - (S.done.length < was.done ? 1 : 0)).forEach((d) => { if (!d.void && !d.ret && !d.cm && d.soldAt === (d.ends > 0 ? Math.min(at, Math.max(d.ends, d.at)) : at) && !rec) sale(d, at); });
    // every team's books
    if (cm && a.force) { [a.team].concat((a.picks || []).map((p) => (A.call(S, p.pid) || {}).t)).forEach((t) => { if (t) mark[t] = 1; }); }
    if (cm && a.type === 'cm.team') mark[a.team] = 1;
    if (S.status !== 'setup') teams.forEach((t) => {
      const b = books(S, t, null); if (!b.has || mark[t]) return;
      if (b.spots < 0) say(t + ' has ' + -b.spots + ' players too many');
      if (b.money < (set.reserve ? Math.max(0, b.spots) * set.minBid : 0)) say(t + ' has ' + b.money + ' left for ' + b.spots + ' open spots after ' + (a ? JSON.stringify(rec) : 'the clock'));
      if (set.futureCap === 'block' && b.later) b.later.forEach((x, k) => { if (k && x < 0 && x < later0[t][k]) say(t + ' is over a later cap: season ' + k + ' by ' + -x); });
      if (S.tok[t] < 0) say(t + ' has fewer than 0 nominations');
    });
  }
  // a sale by the clock: the price from the bids, the years from the price, the salary from the discount
  function sale(d, at) {
    const set = S.settings, L = S.log.filter((e) => e.l === d.id && !e.u && /^(open|bid|auto|cm|reopen)$/.test(e.k)), last = L[L.length - 1];
    if (d.ends > at) say(d.id + ' sold ' + (d.ends - at) / 1000 + ' s early');
    if (closedAt(set, d.soldAt) && closedAt(set, d.soldAt - 1000) && d.ends > 0) say(d.id + ' sold overnight, at ' + new Date(d.soldAt).toISOString());
    if (d.term !== yearsOf(set, d.bid)) say(d.id + ' at ' + d.bid + ' got ' + d.term + ' years');
    if (d.pay !== payOf(S, d.by, d.pid, d.bid)) say(d.id + ' pays ' + d.pay + ' on ' + d.bid);
    if (d.bid < set.minBid || d.bid % (set.unit || 1) || (set.maxBid && d.bid > set.maxBid)) say(d.id + ' sold for ' + d.bid + ', which nobody may bid');
    if (!last || last.t !== d.by || last.a !== d.bid) return say(d.id + ' sold to ' + d.by + ' for ' + d.bid + ', but the last bid is ' + (last ? last.t + ' ' + last.a : 'none'));
    const typed = L.some((e) => e.t === d.by && e.a === d.bid && e.k !== 'auto'), rivals = L.filter((e) => e.t !== d.by).map((e) => e.a), top = Math.max(0, ...rivals);
    if (!typed && !(top && d.bid >= top && d.bid <= nextBid(set, top))) say(d.id + ' sold for ' + d.bid + ' by a max bid, but the next best was ' + top);
    if (top > d.bid) say(d.id + ' sold for ' + d.bid + ' under a bid of ' + top);
    // the public history: up one step at a time, never two bids that don't follow
    let hi = 0; L.forEach((e, i) => { if (i && e.k === 'bid' && e.a < nextBid(set, hi) && was.set === set && !cmDid.clocks) say(d.id + ': a bid of ' + e.a + ' on ' + hi); hi = Math.max(hi, e.a); });
  }
  const later0 = {}; teams.forEach((t) => { later0[t] = (books(S, t, null).later || []).slice(); });

  // ---- the managers
  const o = { seed: cfg.i + '|' + seed, live: cfg.live, queues: cfg.queues, wrong: cfg.wrong, away: {}, never: [], kinds: {}, tune: opt.tune, tz: S.settings.sleep.tz }, shuffled = teams.slice().sort((x, y) => X.u01(seed + x) - X.u01(seed + y));
  if (cfg.away) shuffled.slice(0, cfg.away).forEach((t, i) => { const f = t0 + (0.4 + 1.3 * i) * DAY; o.away[t] = [[f, f + (3 + (i % 2)) * DAY]]; });
  if (cfg.never) o.never = shuffled.slice(0, cfg.never);
  // before it opens: contract calls, then lists for the managers who use them
  if (cfg.calls != null) {
    (S.calls || []).forEach((c, i) => {
      const at = now + (i + 1) * 20 * MIN, z = r();
      if (z > cfg.calls) return;
      const y = z < cfg.calls * 0.75 ? c.proj : z < cfg.calls * 0.85 ? 0 : c.opts[Math.floor(r() * c.opts.length)][0];
      tick(at); send(at, z < 0.1 ? { c: 1 } : { t: c.t }, z < 0.1 ? { type: 'cm.call', pid: c.id, y } : { type: 'call', pid: c.id, y });
      if (r() < 0.1) { send(at + 1000, { t: c.t }, { type: 'call', pid: c.id, y: null }); if (r() < 0.6) send(at + 2000, { t: c.t }, { type: 'call', pid: c.id, y: c.proj }); }
      if (cfg.wrong) { send(at + 3000, { t: teams.find((t) => t !== c.t) }, { type: 'call', pid: c.id, y: 0 }, 1); send(at + 3000, { t: c.t }, { type: 'call', pid: c.id, y: 99 }, 1); }
    });
    teams.forEach((t) => { later0[t] = (books(S, t, null).later || []).slice(); });
  }
  let bots = X.makeBots(S, t0, o);
  if (cfg.late) teams.forEach((t) => { bots.B[t].queue = 'late'; });
  if (cfg.queues) teams.forEach((t) => { if (bots.B[t].queue) send(t0 - H, { t }, { type: 'queue', on: S.settings.nomMode === 'turns' ? bots.B[t].queue : 'now', items: bots.targets(S, t, 12).map((x) => ({ pid: x.pid })) }); });
  send(t0, { c: 1 }, { type: 'cm.start', force: 1 });
  if (S.status !== 'live') { say('it did not start'); return { bad }; }
  teams.forEach((t) => { later0[t] = (books(S, t, null).later || []).slice(); if (cfg.queues && bots.B[t].queue && cfg.never) bots.B[t].q = 1; });
  const unit = cfg.live ? 1000 : H, nextAt = {}; teams.forEach((t, i) => { nextAt[t] = bots.next(t, t0 + i); });
  let cmAt = cfg.fix ? t0 + cfg.fix * unit * 2 : Infinity, todo = [], steps = 0, restarts = 2, quietFrom = 0;
  // a full team lets somebody go on Fantrax: the commissioner gives it the spot, a day later another
  if (cfg.room) fullT.forEach((x, i) => { [1, 2].forEach((n) => { todo.push({ at: t0 + (cfg.room + i * 2 + (n - 1) * 24) * H, a: { type: 'cm.team', team: x.t, spots: n } }); }); });

  // ---- the commissioner: one correction at a time, on something picked at random
  function correct(at) {
    const L = S.lots[Math.floor(r() * S.lots.length)], sold = S.done.filter((d) => !d.ret && !d.void), D = sold[Math.floor(r() * sold.length)], t = teams[Math.floor(r() * teams.length)], T = A.team(S, t), C = { c: 1 };
    const free = bots.targets(S, t, 6)[0], n = Object.keys(cmDid).reduce((q, k) => q + cmDid[k], 0) + cmNo;
    const ops = {
      undo: () => L && send(at, C, { type: 'cm.undo', lot: L.id, why: 'a test' }),
      down: () => L && send(at, C, { type: 'cm.void', lot: L.id, why: 'a test' }),
      back: () => D && send(at, C, { type: 'cm.unsell', lot: D.id, why: 'a test' }),
      reopen: () => D && send(at, C, { type: 'cm.unsell', lot: D.id, how: 'reopen' }),
      fixsale: () => D && send(at, C, { type: 'cm.fixsale', lot: D.id, team: r() < 0.5 ? t : D.by, amt: Math.max(100, D.bid + (r() < 0.5 ? 50 : -50)) }),
      enter: () => free && send(at, C, { type: 'cm.assign', pid: free.pid, team: t, amt: 150 }),
      clock: () => L && send(at, C, { type: 'cm.clock', lot: L.id, secs: Math.round(S.settings.openSecs / 4) }),
      pause: () => { const x = send(at, C, { type: 'cm.pause', why: 'a test' }); if (x.ok) todo.push({ at: at + 2 * unit * (cfg.live ? 10 : 1), a: { type: 'cm.resume', minSecs: r() < 0.5 ? 600 : 0 } }); return x; },
      team: () => send(at, C, { type: 'cm.team', team: t, budget: T.budget + (r() < 0.5 ? 100 : 0), spots: T.spots + (r() < 0.5 ? 1 : 0), tok: S.settings.nomMode === 'tokens' ? Math.min(9, (S.tok[t] || 0) + 1) : undefined }),
      clocks: () => send(at, C, { type: 'cm.settings', patch: { openSecs: Math.round(S.settings.openSecs * (r() < 0.5 ? 0.75 : 1.2)), extSecs: Math.round(S.settings.extSecs * (r() < 0.5 ? 0.75 : 1.2)) }, force: 1 }),
      bid: () => L && send(at, C, { type: 'cm.bid', lot: L.id, team: t, amt: A.nextBid(S, L) }),
      nominate: () => free && send(at, C, { type: 'cm.nominate', pid: free.pid, team: t, amt: S.settings.minBid }),
      order: () => send(at, C, { type: 'cm.order', order: S.order.slice().reverse() }),
      turn: () => S.settings.nomMode === 'turns' && send(at, C, { type: 'cm.turn', team: t }),
      out: () => free && send(at, C, { type: 'cm.pool', pid: free.pid, remove: 1 }),
      add: () => send(at, C, { type: 'cm.pool', add: { id: 'hand' + S.seq, n: 'Added by hand ' + S.seq, pos: 'F', v: 200, htd: t } }),
      home: () => free && send(at, C, { type: 'cm.pool', pid: free.pid, htd: S.pool[free.pid].htd === t ? null : t }),
      call: () => { const c = (S.calls || []).find((x) => x.t === t && x.pick > 0 && !A.openLot(S, x.id)); return c && send(at, C, { type: 'cm.call', pid: c.id, y: 0 }); },
      note: () => send(at, C, { type: 'chat', note: 1, text: 'A test announcement' })
    };
    const ks = Object.keys(ops), k = ks[(n + Math.floor(r() * 3)) % ks.length], x = ops[k]();
    if (x && x.ok) { cmDid[k] = (cmDid[k] || 0) + 1; if (k === 'home') teams.forEach((q) => { delete bots.B[q].want[free.pid]; }); } else cmNo++;
  }

  // ---- run it: jump to the next moment anything happens
  const able = (t) => { const x = A.room(S, t); return x.spotsLeft >= 1 && A.capFor(S, t, '') >= S.settings.minBid; };
  // nobody left who can and would put a player up; by turns the auction has to notice that itself (it pauses after a round of passes)
  const wanting = () => teams.some((t) => !bots.B[t].never && able(t) && bots.targets(S, t, 1).length);
  const finished = () => !S.lots.length && !todo.length && (!S.paused || !!S.paused.auto) && !wanting();
  const LIMIT = t0 + (cfg.live ? 3 : 90) * DAY;
  for (;;) {
    if (++steps > 600000 || now > LIMIT) { say('it never runs down: ' + S.lots.length + ' up, ' + S.done.length + ' sold after ' + ((now - t0) / DAY).toFixed(1) + ' days'); break; }
    let at = Infinity, who = null;
    teams.forEach((t) => { if (nextAt[t] < at) { at = nextAt[t]; who = t; } });
    if (cmAt < at) { at = cmAt; who = '*cm'; }
    todo.forEach((x) => { if (x.at < at) { at = x.at; who = '*todo'; } });
    const due = A.nextDue(S), dueT = due ? Math.max(now + 1, Math.ceil(due / 1000) * 1000) : Infinity, wake = S.wait ? A.wakeAt(S.settings, now + 1) : Infinity;
    const tk = Math.min(dueT, ticksDue > now ? ticksDue : Infinity, Math.max(now + 1, wake));
    if (tk <= at) { at = tk; who = null; }
    if (at === Infinity) { if (!finished()) say('nothing left to happen, but it isn\'t over'); break; }
    now = Math.ceil(at); tick(now);
    if (who === '*cm') { correct(now); cmAt = finished() || now > t0 + (cfg.live ? 2.5 * H : 6 * DAY) ? Infinity : now + cfg.fix * unit * (0.5 + r()); }
    else if (who === '*todo') { const x = todo.splice(todo.indexOf(todo.find((y) => y.at === at)), 1)[0]; const z = send(now, { c: 1 }, x.a); if (!z.ok && x.or) send(now, { c: 1 }, x.or); }
    else if (who) {
      const t = who, b = bots.B[t], lead0 = {}; S.lots.forEach((l) => { lead0[l.id] = l.by; });
      if (cfg.slips && r() < cfg.slips && S.lots.length) {   // 55 for 5.5: the commissioner takes it back in a while
        const l = S.lots[Math.floor(r() * S.lots.length)], amt = Math.min(A.capFor(S, t, l.pid), 10 * A.nextBid(S, l));
        if (l.by !== t && amt >= 3 * A.nextBid(S, l) && send(now, { t }, { type: 'bid', lot: l.id, amt: amt - amt % (S.settings.unit || 1) }).ok) { cmDid.slips = (cmDid.slips || 0) + 1; todo.push({ at: now + (0.2 + r()) * unit * (cfg.live ? 15 : 1), a: { type: 'cm.undo', lot: l.id, why: 'typed wrong' }, or: { type: 'cm.void', lot: l.id, why: 'typed wrong' } }); }
      }
      const back = bots.look(S, t, now, (m) => send(now, { t }, m.a, m.bad));
      nextAt[t] = Math.min(bots.next(t, now), back);
      S.lots.forEach((l) => { const p = lead0[l.id]; if (p && p !== l.by && p !== t) nextAt[p] = Math.min(nextAt[p], bots.alerted(p, now)); });
      // the most any team can bid, the engine's sum against the referee's
      if (steps % 7 === 0) {
        const l = S.lots[Math.floor(r() * S.lots.length)], q = teams[Math.floor(r() * teams.length)], pid = l ? l.pid : Object.keys(S.pool)[0], c = A.capFor(S, q, pid), u = S.settings.unit || 1;
        if (c < S.settings.minBid ? canPay(S, q, pid, S.settings.minBid) : !canPay(S, q, pid, c) || canPay(S, q, pid, c - (c % u) + u)) say('the most ' + q + ' can bid on ' + pid + ' isn\'t ' + c);
        if (steps % 77 === 0) { const V = A.fromView(JSON.parse(JSON.stringify(A.view(S, q))), S.pool); if (A.capFor(V, q, pid) !== c) say('the page works out another most for ' + q); if (Object.keys(V.maxes).some((z) => z !== q && Object.keys(V.maxes[z]).length)) say('a page shows another team\'s max'); }
      }
      // the server stopped and started again: the auction comes back from its file
      if (restarts && steps > 400 * (3 - restarts)) { restarts--; S = JSON.parse(JSON.stringify(S)); }
    }
    if (S.paused && S.paused.auto && !todo.length && wanting()) todo.push({ at: now + (cfg.live ? 60e3 : H), a: { type: 'cm.resume' } });   // too early: another round
    if (steps % 5 === 0 || !S.lots.length) { if (finished()) { if (!quietFrom) { quietFrom = now; cmAt = Infinity; } else if (now > quietFrom + 1000) break; } else quietFrom = 0; }
  }
  if (S.status === 'live' && S.settings.nomMode === 'turns' && !S.lots.length && !bad.length && !todo.length) {   // nobody comes back: the turns stop by themselves within a round
    for (let k = 0; k < 400 && S.turn && S.turn.ends && !S.paused; k++) { now = Math.max(now + 1, Math.ceil(S.turn.ends / 1000) * 1000); tick(now); }
    if (!S.paused && S.turn) say('the turns go round for ever with nobody putting a player up');
  }
  if (S.status === 'live' && !S.lots.length) { now += 1000; tick(now); if (!send(now, { c: 1 }, { type: 'cm.end' }).ok) say('the commissioner can\'t end it'); }

  // ---- afterwards: the same auction from its records, and the exports
  const audit = A.audit(S).filter((x) => !Object.keys(mark).some((t) => x.indexOf(t + ' ') === 0)); audit.forEach((x) => say('audit: ' + x));
  const R = JSON.parse(base); recs.forEach((x) => { const q = JSON.parse(JSON.stringify(x)); if (q.tick) A.tick(R, q.at); else if (!A.apply(R, q).ok) say('a record is refused when replayed: ' + JSON.stringify(q)); });
  if (JSON.stringify(R) !== JSON.stringify(S)) say('replaying the ' + recs.length + ' records gives another auction');
  const sold = S.done.filter((d) => !d.ret && !d.void), money = (c) => (c / 100).toFixed(2), csv = (x) => x.trim().split('\n').map((l) => { const out = []; let c = '', q = false; for (let i = 0; i < l.length; i++) { const k = l[i]; if (q) { if (k === '"') { if (l[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += k; } else if (k === '"') q = true; else if (k === ',') { out.push(c); c = ''; } else c += k; } out.push(c); return out; });
  const name = (t) => S.teams.find((x) => x.t === t).name, y0 = +S.settings.firstSeason.slice(0, 4), ssn = (y) => y + '-' + String(y + 1).slice(2);
  const rs = csv(A.resultsCsv(S)), cs = A.contractRows(S), hs = csv(A.historyCsv(S)), en = A.entries(S), kept = (S.calls || []).filter((c) => c.pick > 0);
  if (rs.length !== sold.length + 1) say('the results have ' + (rs.length - 1) + ' rows for ' + sold.length + ' sales');
  sold.forEach((d, i) => {
    const w = rs[i + 1] || [], c = cs[i + 1] || [], e = en[i] || {}, want = [i + 1, S.pool[d.pid].n, null, null, name(d.by), money(d.bid), d.pay !== d.bid ? 'yes' : '', money(d.pay), 'BID', yearsOf(S.settings, d.bid), ssn(y0), ssn(y0 + d.term - 1)];
    want.forEach((x, k) => { if (x !== null && String(x) !== w[k] && !cmDid.fixsale) say('results row ' + (i + 1) + ': ' + rs[0][k] + ' is ' + w[k] + ', not ' + x); });
    if (c[0] !== S.pool[d.pid].n || c[3] !== d.by || c[5] !== d.pay * 10000 || c[8] !== d.term || c.slice(10).filter((x) => x === +money(d.pay)).length !== d.term) say('contract-sheet row ' + (i + 1) + ' is wrong: ' + c.join());
    if (e.pid !== d.pid || e.sal !== d.pay || e.y !== d.term || e.t !== d.by) say('the list to enter on Fantrax is wrong at ' + (i + 1));
  });
  if (en.length !== sold.length + kept.length) say('the list to enter on Fantrax has ' + en.length + ' rows');
  if (hs.length - 1 !== S.log.filter((e) => e.k !== 'chat').length) say('the history export is missing rows');
  if (new Set(sold.map((d) => d.pid)).size !== sold.length) say('a player was sold twice');
  if (!cfg.fix && S.settings.nomMode === 'tokens') {   // nominations: as many at the end as at the start, and one more for each handed out to an empty board
    const tot = S.teams.reduce((q, x) => q + S.tok[x.t], 0), more = S.log.reduce((q, e) => { const m = e.k === 'note' && /gets one: (.*)$/.exec(e.x || ''); return q + (m ? m[1].split(', ').length : 0); }, 0);
    if (tot !== S.settings.nomPerTeam * teams.length + more) say(tot + ' nominations at the end, not ' + (S.settings.nomPerTeam * teams.length + more));
  }

  if (opt.dump) require('./auction_trace.js').write(path.join(opt.dump, 'mock-' + cfg.i + '-' + seed + '.jsonl'), JSON.parse(base), sent);
  const lastAt = Math.max(t0, ...sold.map((d) => d.soldAt)), log = S.log.filter((e) => !e.u), left = Object.keys(S.pool).filter((p) => !S.pool[p].out && !A.sale(S, p));
  const best = Object.keys(S.pool).map((p) => S.pool[p]).sort((x, y) => (y.v || 0) - (x.v || 0)).slice(0, 50);
  return { i: cfg.i, seed, bad, ms: 0, moves, refused, badTried: badOk, recs: recs.length, cm: cmDid, cmNo, days: (lastAt - t0) / DAY, sold: sold.length, spent: sold.reduce((q, d) => q + d.pay, 0), prices: sold.map((d) => d.pay).sort((x, y) => y - x),
    ratios: sold.map((d) => d.pay / (S.pool[d.pid].v || 100)), bids: log.filter((e) => /^(open|bid|auto|cm)$/.test(e.k)).length, ext, unsold: left.length, best: best.filter((p) => !A.sale(S, p.id)).length, htd: sold.filter((d) => d.htd).length, spots: S.teams.reduce((q, x) => q + x.spots, 0), money: S.teams.reduce((q, x) => q + Math.max(0, x.budget), 0), miss: S.log.filter((e) => e.k === 'miss').length };
}
module.exports = { run, SETUPS };
if (require.main !== module) return;

// ------------------------------------------------------------------ a worker: auctions sent one at a time
const med = (xs, q) => { const s = xs.slice().sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor((q == null ? 0.5 : q) * s.length))] : 0; };
if (process.env.MOCK_WORKER && process.send) {
  X.hq();
  process.on('message', (m) => { const t = Date.now(); let x; try { x = run(SETUPS[m.i - 1], m.seed); } catch (e) { x = { i: m.i, seed: m.seed, bad: ['it crashed: ' + e.stack] }; } x.ms = Date.now() - t; process.send(x); });
  process.send({ ready: 1 });
  return;
}
function many(jobs, n, each) {
  return new Promise((done) => {
    const q = jobs.slice(), res = []; let open = 0;
    for (let k = 0; k < Math.min(n, jobs.length); k++) {
      const w = cp.fork(__filename, [], { env: Object.assign({}, process.env, { MOCK_WORKER: '1' }) }); open++;
      let cur = null; const give = () => { cur = q.shift(); if (cur) w.send(cur); else w.disconnect(); };
      w.on('message', (m) => { if (!m.ready) { res.push(m); cur = null; each(m); } give(); });
      w.on('exit', (code) => { if (cur) { const m = { i: cur.i, seed: cur.seed, bad: ['the worker stopped (' + code + ')'] }; res.push(m); each(m); } if (!--open) done(res); });
    }
  });
}
const long = (d) => (d < 1 ? (d * 24 < 10 ? (d * 24).toFixed(1) : Math.round(d * 24)) + ' hours' : d.toFixed(1) + ' days');

(async () => {
  const t0 = Date.now(), seed = +arg('--seed', 1), only = arg('--only', ''), jobs = Math.max(1, +arg('--jobs', 2));
  if (argv.indexOf('--real') >= 0) {
    const n = +arg('--real', 10), D = X.setup2026(), out = [], cfg = { i: 0, set: { sleep: night } };
    for (let s = 1; s <= n; s++) out.push(run(cfg, s, { doc: D.setup }));
    const real = D.real.sort((a, b) => b - a), sum = (x) => x.reduce((a, b) => a + b, 0), av = (f) => med(out.map(f)), rng1 = (f) => '(' + med(out.map(f), 0.1).toFixed(1) + ' to ' + med(out.map(f), 0.9).toFixed(1) + ')';
    const est = {}; D.setup.pool.forEach((p) => { est[p.id] = p.v; });
    const E = X.hq().E, rr = E.P.filter((p) => p.gm && p.ct === 'BID' && p.c && p.c.signed === E.Y0).map((p) => Math.round(p.sal26 * 100) / est[p.id]);
    const line = (lab, a, f, d) => console.log('  ' + lab.padEnd(44) + (a == null ? 'unknown' : a.toFixed(d)).padStart(8) + String(av(f).toFixed(d)).padStart(12) + '  ' + rng1(f));
    console.log('The 2026 auction: ' + D.setup.pool.length + ' free players, ' + sum(D.setup.teams.map((x) => x.spots)) + ' open spots, $' + (sum(D.setup.teams.map((x) => x.budget)) / 100).toFixed(1) + 'M to spend; ' + n + ' replays');
    console.log('  ' + ''.padEnd(44) + '    real    replays  (middle 80%)');
    line('players signed', real.length, (x) => x.sold, 0); line('spent, $M', sum(real) / 100, (x) => x.spent / 100, 1);
    line('average price, $M', sum(real) / real.length / 100, (x) => x.spent / x.sold / 100, 2); line('median price, $M', med(real) / 100, (x) => med(x.prices) / 100, 2);
    line('highest price, $M', real[0] / 100, (x) => x.prices[0] / 100, 1); line('five highest, average, $M', sum(real.slice(0, 5)) / 500, (x) => sum(x.prices.slice(0, 5)) / 500, 2);
    line('signed for $1.0M or less, %', 100 * real.filter((x) => x <= 100).length / real.length, (x) => 100 * x.prices.filter((y) => y <= 100).length / x.sold, 0);
    line('signed for $3M or more, %', 100 * real.filter((x) => x >= 300).length / real.length, (x) => 100 * x.prices.filter((y) => y >= 300).length / x.sold, 0);
    line('price / HQ estimate, lower quarter', med(rr, 0.25), (x) => med(x.ratios, 0.25), 2); line('price / HQ estimate, median', med(rr), (x) => med(x.ratios), 2); line('price / HQ estimate, upper quarter', med(rr, 0.75), (x) => med(x.ratios, 0.75), 2);
    line('days', null, (x) => x.days, 1); line('hometown discounts', 0, (x) => x.htd, 0);
    const b = out.filter((x) => x.bad.length); b.forEach((x) => console.log('FAIL seed ' + x.seed + ': ' + x.bad.slice(0, 5).join('\n     '))); process.exit(b.length ? 1 : 0);
  }
  const list = only ? SETUPS.filter((s) => String(s.i) === only || (isNaN(+only) && s.name.toLowerCase().indexOf(only.toLowerCase()) >= 0)) : SETUPS;
  if (!list.length) { console.log('No setup "' + only + '"'); process.exit(2); }
  if (argv.indexOf('--dump') >= 0) { list.forEach((s) => { const x = run(s, seed, { dump: arg('--dump') }); console.log(x.i + ' ' + s.name + ': ' + x.recs + ' moves written, ' + x.sold + ' sold'); }); process.exit(0); }
  // the pool those setups start with: nobody twice, nobody who stays on a roster, and everybody a team dropped this season and nobody has now
  // (46 of them had to be added by hand on December 24, 2026: HQ values them under the minimum, seven had dead cap)
  if (!only) {
    const { DP, E } = X.hq(), P = X.setupNext().pool.map((x) => x.id), has = new Set(P), cut = [...new Set((DP.league.moves || []).filter((m) => m.type === 'drop').map((m) => String(m.id)))].filter((id) => E.byId[id] && !E.byId[id].gm);
    const out = cut.filter((id) => !has.has(id)).map((id) => E.byId[id].n), kept = P.filter((id) => E.byId[id].gm && E.byId[id].yStatus[1] !== 'UFA').map((id) => E.byId[id].n);
    if (out.length || kept.length || has.size !== P.length) { console.log('FAIL the pool: missing ' + JSON.stringify(out) + ', under contract ' + JSON.stringify(kept) + ', twice ' + (P.length - has.size)); process.exit(1); }
    console.log('ok      the pool: ' + P.length + ' players, with all ' + cut.length + ' who were dropped this season and nobody has');
  }
  const table = argv.indexOf('--table') >= 0 ? +arg('--table', 12) : 0, todo = [];
  (table ? list.filter((s) => s.row) : list).forEach((s) => { for (let k = 0; k < (table || 1); k++) todo.push({ i: s.i, seed: seed + k }); });
  let fails = 0;
  const res = await many(todo, jobs, (m) => {
    if (m.bad.length) { fails++; console.log('FAIL ' + m.i + ' (' + SETUPS[m.i - 1].name + '), seed ' + m.seed + ':\n     ' + m.bad.slice(0, 8).join('\n     ')); }
    else if (!table) console.log('ok   ' + String(m.i).padStart(2) + ' ' + SETUPS[m.i - 1].name + ': ' + m.sold + ' sold for $' + (m.spent / 100).toFixed(1) + 'M in ' + long(m.days) + ', ' + m.bids + ' bids, ' + m.ext + ' clocks moved, ' + m.refused + ' moves refused' + (Object.keys(m.cm).length ? ', commissioner: ' + Object.values(m.cm).reduce((a, b) => a + b, 0) + ' corrections' : '') + ' (' + (m.ms / 1000).toFixed(1) + ' s)');
  });
  if (table) {
    const good = res.filter((x) => !x.bad.length);
    console.log('| Setup | How long (median) | Slowest of ' + table + ' | Players sold | Bids | Times a bid moved a clock | Of the 50 best, not signed |\n|---|---|---|---|---|---|---|');
    list.filter((s) => s.row).forEach((s) => { const g = good.filter((x) => x.i === s.i), m = (f) => Math.round(med(g.map(f))); if (g.length) console.log('| ' + s.row + ' | ' + long(med(g.map((x) => x.days))) + ' | ' + long(Math.max(...g.map((x) => x.days))) + ' | ' + m((x) => x.sold) + ' | ' + m((x) => x.bids) + ' | ' + m((x) => x.ext) + ' | ' + m((x) => x.best) + ' |'); });
  }
  const g = res.filter((x) => !x.bad.length), n = (f) => g.reduce((a, x) => a + f(x), 0);
  console.log('\n' + (res.length - fails) + '/' + res.length + ' mock auctions followed every rule: ' + n((x) => x.sold) + ' sales, ' + n((x) => x.bids) + ' bids, ' + n((x) => x.refused) + ' moves refused (' + n((x) => x.badTried) + ' of them sent wrong on purpose), ' + n((x) => Object.values(x.cm).reduce((a, b) => a + b, 0)) + ' corrections, in ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  process.exit(fails ? 1 : 0);
})();
