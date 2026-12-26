/* Simulated managers for the auction tests (check_auction_mocks.js, check_auction_days.js): what each would pay, when they look
   at the room and what they do there. Nothing here is a real person's bidding: it is a stand-in, tuned so that a replay of the
   league's real 2026 auction comes out like the real one (check_auction_mocks.js --real prints the comparison).

   What a team would pay for a player starts from HQ's own auction estimate (E.auctionPrice): what he's worth over the $1M
   minimum x how the whole league sees him that summer (MARKET: HQ's misses on the 2026 sales) x the team's own opinion of him
   (OWN), less a little as whoever likes him most wins him (SHY); now and then a player HQ rates at the minimum is wanted anyway
   (SURPRISE, SIZE). That x the team's mood (MOOD), less what a free pickup during the season is worth to it (PICKUP: in 2026
   teams left half their open spots and money unused rather than fill them at $1M). Under the minimum bid, a team doesn't want him. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..');
const A = require(path.join(ROOT, 'assets', 'js', 'auction-core.js'));

// fitted on the 2026 auction (62 signings, $145.6M; see check_auction_mocks.js --real)
const TUNE = { MARKET: 0.58, OWN: 0.32, MOOD: 0.17, SHY: 0.4, SURPRISE: 0.04, SIZE: 170, PICKUP: 155 };

// ------------------------------------------------------------------ chance, repeatable
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return h >>> 0; }
const u01 = (s) => (rng(hash(s))() * 0.9998) + 0.0001;
const gaussOf = (s) => Math.sqrt(-2 * Math.log(u01(s + '#a'))) * Math.cos(2 * Math.PI * u01(s + '#b'));

// ------------------------------------------------------------------ HQ's data, as the setup page builds it
// the setup page's own code (AU.hqSetup in pages-auctionroom.js), run here without a browser
let HQ = null;
function hq() {
  if (HQ) return HQ;
  const no = () => {}, kept = {}, node = () => ({ style: {}, setAttribute: no, appendChild: no, classList: { add: no, remove: no }, addEventListener: no });
  const w = { console, setInterval: () => 0, clearInterval: no, setTimeout: () => 0, clearTimeout: no, addEventListener: no, removeEventListener: no, matchMedia: () => ({ matches: false, addEventListener: no }),
    localStorage: { getItem: (k) => (k in kept ? kept[k] : null), setItem: (k, v) => { kept[k] = String(v); }, removeItem: (k) => { delete kept[k]; } },
    navigator: { userAgent: 'node' }, location: { hash: '', href: 'http://localhost/', search: '', protocol: 'http:', hostname: 'localhost', pathname: '/' },
    document: { addEventListener: no, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: node, documentElement: node(), body: node(), visibilityState: 'visible' } };
  w.window = w; w.self = w;
  const c = vm.createContext(w);
  ['data/league.js', 'data/prospects.js', 'assets/js/util.js', 'assets/js/engine.js', 'assets/js/ui.js', 'assets/js/auction-core.js', 'assets/js/pages-auctionroom.js']
    .forEach((f) => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), c, { filename: f }));
  c.DP.E.init();
  HQ = { DP: c.DP, E: c.DP.E };
  return HQ;
}
// next summer's auction, exactly what the setup page would send (all: every unowned player in the pool)
// HQ's price estimates by player id. Pages and servers don't give them out before the end (A.poolFor), a check that wants dear or cheap players takes them here
function prices() { const o = {}; setupNext().pool.forEach((p) => { o[p.id] = p.v || 0; }); return o; }
function setupNext(o) { return JSON.parse(JSON.stringify(hq().DP.AU.hqSetup(o || {}))); }
// the league's real 2026 auction, as it looked going in: each team's cap less the contracts it already had, its open spots, and
// everyone who was free: the players signed there, the free agents picked up since, and the players still unowned.
// {setup, real: [what each signed player is paid, in $0.01M]}
function setup2026() {
  const { DP, E } = hq(), max = E.rosterLimit(), by = {}, real = [], c100 = (x) => Math.round(x * 100);
  DP.meta.gms.forEach((g) => { by[g.code] = { t: g.code, name: g.name || g.code, budget: c100(E.capY(0)), spots: max }; });
  const won = (p) => p.gm && p.ct === 'BID' && p.c && p.c.signed === E.Y0, pool = [];
  E.P.forEach((p) => {
    if (won(p) || (p.gm && p.ct === 'FA') || (!p.gm && p.r)) pool.push({ id: String(p.id), n: p.n, pos: p.pos, nhl: String(p.t || ''), v: c100(E.auctionPrice(p, 0).mid) });
    else if (p.gm && p.ct !== 'MNR' && by[p.gm]) { by[p.gm].spots--; by[p.gm].budget -= c100(p.sal26); }
    if (won(p)) real.push(c100(p.sal26));
  });
  return { setup: { id: 'replay-' + E.Y0, settings: { firstSeason: E.YEARS[0], bands: E.bandsFor(E.Y0).map((b) => [c100(b[0]), b[1] == null ? null : c100(b[1]), b[2]]) }, teams: Object.values(by), pool }, real };
}

// ------------------------------------------------------------------ the managers
// how often each looks at the room in a slow auction (hours awake between looks), and how soon after an "outbid" alert they are
// back (0 = alerts off); in a live auction night the same people in seconds
const KINDS = { keen: { every: 2.5, alert: 0.5 }, regular: { every: 5, alert: 2 }, slow: { every: 14, alert: 0 } };
const LIVE = { keen: { every: 6, alert: 3 }, regular: { every: 12, alert: 6 }, slow: { every: 35, alert: 0 } };
const H = 3600e3;

// o: {seed, tz, live, tune, away: {t: [[from, to] in ms]}, never: [teams that never show up], kinds: {t: kind}, styles: {t: style}, slips, wrong}
function makeBots(S, t0, o) {
  const seed = String(o.seed), T = Object.assign({}, TUNE, o.tune || {}), tz = o.tz || 'America/New_York', B = {};
  const pick = (r, table) => { let x = r; for (const [k, p] of table) { if ((x -= p) < 0) return k; } return table[0][0]; };
  S.teams.forEach((x) => {
    const u = (k) => u01(seed + '|' + x.t + '|' + k);
    const kind = (o.kinds || {})[x.t] || pick(u('kind'), [['keen', 0.3], ['regular', 0.45], ['slow', 0.25]]);
    B[x.t] = { t: x.t, kind, pace: (o.live ? LIVE : KINDS)[kind],
      // how they bid: a private max up to what he's worth; the next step each time; a jump part of the way; late, once the clock is low
      style: (o.styles || {})[x.t] || pick(u('style'), [['max', 0.35], ['step', 0.25], ['jump', 0.2], ['late', 0.2]]),
      queue: u('queue') < (o.queues == null ? 0.3 : o.queues) ? (u('late') < 0.4 ? 'late' : 'now') : '', early: u('early') < 0.35,
      wake: 6.5 * 60 + 150 * u('wake'), bed: 22 * 60 + 150 * u('bed'),   // awake from 6:30-9:00 AM to 10:00 PM-12:30 AM, league time
      mood: Math.exp(T.MOOD * gaussOf(seed + '|' + x.t + '|mood')), r: rng(hash(seed + '|' + x.t + '|r')), want: {}, away: (o.away || {})[x.t] || [], never: (o.never || []).indexOf(x.t) >= 0 };
  });
  // what team t would pay for him, in whole $0.1M (its bid: with the hometown discount it can bid more for the same pay)
  const worth = (t, pid) => {
    const b = B[t]; if (b.want[pid] != null) return b.want[pid];
    const p = S.pool[pid]; if (!p) return 0;
    let over = Math.max(0, (p.v || 100) - 100) * Math.exp(T.MARKET * gaussOf(seed + '|' + pid));
    if (u01(seed + '|' + pid + '|s') < T.SURPRISE) over += T.SIZE * Math.exp(0.7 * gaussOf(seed + '|' + pid + '|z'));
    let w = Math.max(0, b.mood * (100 + over * Math.exp(T.OWN * gaussOf(seed + '|' + t + '|' + pid) - T.SHY)) - T.PICKUP);
    if (p.htd === t) w /= 1 - S.settings.htdPct / 100;
    return (b.want[pid] = Math.floor(w / 10) * 10);
  };
  const awake = (b, ms) => { if (o.live) return true; let m = A.localMin(ms, tz); if (m < 300) m += 1440; return m >= b.wake && m < b.bed; };
  const isAway = (b, ms) => b.never || b.away.some((w) => ms >= w[0] && ms < w[1]);
  const unit = o.live ? 1000 : H, exp = (b, mean) => -Math.log(1 - b.r() * 0.999) * mean * unit;
  // the next time they look, at least `ms` from now, never asleep or away
  const settle = (b, ms) => {
    if (b.never) return Infinity;
    for (let g = 0; g < 400; g++) {
      const w = b.away.find((x) => ms >= x[0] && ms < x[1]);
      if (w) { ms = w[1] + exp(b, 0.3); continue; }
      if (awake(b, ms)) return Math.round(ms);
      let m = A.localMin(ms, tz); if (m < 300) m += 1440;
      ms += ((m < b.wake ? b.wake - m : 1440 - m + b.wake) + 60 * b.r()) * 60000;
    }
    return Infinity;
  };
  const next = (t, now) => { const b = B[t]; return settle(b, now + Math.max(o.live ? 1500 : 60000, exp(b, b.pace.every))); };
  // an alert that somebody outbid them
  const alerted = (t, now) => { const b = B[t]; return b.pace.alert && !isAway(b, now) ? settle(b, now + (o.live ? 1000 : 60000) + exp(b, b.pace.alert)) : Infinity; };

  // what they do in one look at the room: moves in order, each {a: the action, bad: 1 when it is a mistake the rules must refuse}.
  // V: the auction as this team sees it (the state itself, or A.fromView in the server test). Uses only what the room shows them
  // and their own max bids. apply(move) sends one and answers {ok}: later moves in the same look see its result. Returns when
  // they want to be back for a player who's nearly sold
  const look = (V, t, now, apply) => {
    const b = B[t], set = V.settings, un = Math.max(1, set.unit || 1), rd = (x) => x - x % un, r = b.r;
    const top = (x) => (set.maxBid ? Math.min(x, set.maxBid) : x);
    let back = Infinity;
    if (V.status !== 'live' || V.paused) return back;
    if (o.wrong && r() < o.wrong) apply(mistake(V, t, now, r));
    const lots = V.lots.filter((L) => L.by !== t && L.ends > now + (o.live ? 300 : 1000)).map((L) => ({ L, w: top(rd(worth(t, L.pid))) })).filter((x) => x.w >= A.nextBid(V, x.L)).sort((x, y) => (y.w - y.L.bid) - (x.w - x.L.bid));
    for (const { L, w } of lots) {
      const cap = A.capFor(V, t, L.pid), nx = A.nextBid(V, L);
      if (cap < nx || A.myMax(V, t, L.pid) >= w || !V.lots.some((l) => l.id === L.id && l.by !== t)) continue;
      if (b.style === 'late') {   // back when it's nearly over (minutes to three hours before; seconds on a live night)
        const lead = o.live ? 3000 + 9000 * u01(seed + t + L.id) : (0.1 + 3 * u01(seed + t + L.id)) * H;
        if (L.ends - now > lead * 1.2) { back = Math.min(back, L.ends - lead); continue; }
      }
      const lim = Math.min(w, cap);
      if (b.style === 'max' || (b.style === 'late' && r() < 0.5)) apply({ a: { type: 'max', pid: L.pid, amt: w } });
      else if (b.style === 'jump' && lim > nx) { const amt = rd(nx + Math.round((lim - nx) * (0.2 + 0.5 * r()) / 10) * 10); apply({ a: { type: 'bid', lot: L.id, amt: Math.max(nx, amt), max: r() < 0.4 ? w : undefined } }); }
      else apply({ a: { type: 'bid', lot: L.id, amt: nx } });
    }
    // a private max on favourites nobody has put up yet
    if (b.early && !b.did) { b.did = 1; targets(V, t, 12).slice(3, 7).forEach((x) => apply({ a: { type: 'max', pid: x.pid, amt: x.w } })); }
    if (b.queue && (!b.q || r() < 0.3)) {
      const q = targets(V, t, 8); b.q = 1;
      apply({ a: { type: 'queue', on: set.nomMode === 'turns' ? b.queue : 'now', items: q.map((x) => (r() < 0.2 && x.w >= set.minBid + 50 ? { pid: x.pid, amt: rd(set.minBid + 50) } : { pid: x.pid })) } });
    }
    for (let k = 0; k < 6; k++) {
      if (A.canNominate(V, t, now)) break;
      const c = targets(V, t, 8);
      if (!c.length) { if (set.nomMode === 'turns') apply({ a: { type: 'pass' } }); break; }
      const x = c[Math.min(c.length - 1, Math.floor(-Math.log(1 - r() * 0.99) * 2))], cap = A.capFor(V, t, x.pid);
      const amt = r() < 0.15 && x.w > set.minBid + 40 ? Math.min(cap, rd(set.minBid + Math.round((x.w - set.minBid) * 0.4 * r() / 10) * 10)) : set.minBid;
      if (!apply({ a: { type: 'nominate', pid: x.pid, amt: Math.max(set.minBid, amt), max: b.style === 'max' || r() < 0.2 ? x.w : undefined } }).ok) break;
    }
    return back === Infinity ? back : settle(b, Math.max(now + (o.live ? 1000 : 60000), back));
  };
  // the players still out there a team would pay at least the minimum for, dearest to it first
  const targets = (V, t, n) => {
    const min = V.settings.minBid, un = Math.max(1, V.settings.unit || 1), out = [], top = V.settings.maxBid || Infinity, taken = {};
    V.lots.forEach((l) => { taken[l.pid] = 1; }); V.done.forEach((d) => { if (!d.ret) taken[d.pid] = 1; });
    for (const pid in V.pool) { if (taken[pid] || V.pool[pid].out) continue; let w = Math.min(top, worth(t, pid)); w -= w % un; if (w >= min) out.push({ pid, w }); }
    return out.sort((x, y) => y.w - x.w || (x.pid < y.pid ? -1 : 1)).slice(0, n);
  };
  // a slip, a late tap, a page that hasn't caught up, or somebody trying it on: every one of these has to be refused
  const mistake = (V, t, now, r) => {
    const L = V.lots[Math.floor(r() * V.lots.length)], mine = V.lots.find((l) => l.by === t), sold = V.done.find((d) => !d.ret && !d.void), other = V.teams.find((x) => x.t !== t).t, list = [];
    if (L) {
      const o2 = L.by === t ? null : L;
      if (o2) list.push({ type: 'bid', lot: o2.id, amt: o2.bid }, { type: 'bid', lot: o2.id, amt: A.nextBid(V, o2) - 1 }, { type: 'bid', lot: o2.id, amt: 55000 }, { type: 'bid', lot: o2.id, amt: A.capFor(V, t, o2.pid) + Math.max(1, V.settings.unit || 1) }, { type: 'bid', lot: o2.id, amt: 250.5 }, { type: 'bid', lot: o2.id, amt: '500' }, { type: 'bid', lot: o2.id, amt: -100 }, { type: 'max', pid: o2.pid, amt: V.settings.minBid - 1 });
      list.push({ type: 'nominate', pid: L.pid, amt: V.settings.minBid }, { type: 'cm.undo', lot: L.id }, { type: 'cm.bid', lot: L.id, team: t, amt: A.nextBid(V, L) }, { type: 'cm.clock', lot: L.id, secs: 0 });
      if (V.settings.unit > 1 && o2) list.push({ type: 'bid', lot: o2.id, amt: A.nextBid(V, o2) + 1 });
    }
    if (mine) list.push({ type: 'bid', lot: mine.id, amt: A.nextBid(V, mine) }, { type: 'max', pid: mine.pid, amt: mine.bid - 1 });
    if (sold) list.push({ type: 'bid', lot: sold.id, amt: sold.bid + 100 }, { type: 'nominate', pid: sold.pid, amt: 100 }, { type: 'max', pid: sold.pid, amt: 5000 });
    list.push({ type: 'nominate', pid: 'nobody', amt: 100 }, { type: 'nominate', pid: 'constructor', amt: 100 }, { type: 'bid', lot: 'L999999', amt: 500 }, { type: 'cm.team', team: other, budget: 0 }, { type: 'cm.team', team: t, budget: 99999 }, { type: 'cm.settings', patch: { step: 1 } }, { type: 'cm.end' }, { type: 'nonsense' });
    if (V.settings.nomMode === 'turns' && V.turn && V.order[V.turn.i] !== t) { const f = targets(V, t, 1)[0]; list.push({ type: 'pass' }); if (f) list.push({ type: 'nominate', pid: f.pid, amt: V.settings.minBid }); }
    return { a: list[Math.floor(r() * list.length)], bad: 1 };
  };
  return { B, worth, next, alerted, look, isAway, targets };
}
module.exports = { A, TUNE, rng, hash, u01, gaussOf, hq, setupNext, prices, setup2026, makeBots };
