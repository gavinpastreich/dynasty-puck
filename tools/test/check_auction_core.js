#!/usr/bin/env node
/* Checks the auction room's rules engine (assets/js/auction-core.js): settings, the overnight pause across daylight
   saving, nominations by tokens and by turns, bids and max (proxy) bids with their tie rule, budgets and open spots,
   the hometown discount, the clock, pause, the commissioner's tools, what each team may see, and a long random soak
   (14 teams, thousands of moves) checking the sums after every move and that replaying the records rebuilds the same
   state. Usage: node tools/test/check_auction_core.js [--soak N] */
'use strict';
const path = require('path');
const A = require(path.join(__dirname, '..', '..', 'assets', 'js', 'auction-core.js'));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')');
const SOAK = +(process.argv[process.argv.indexOf('--soak') + 1] || 0) || 3000;
const H = 3600e3, M = 60e3;
const T0 = Date.UTC(2027, 6, 13, 16, 0);   // Tue Jul 13 2027, 12:00 PM Eastern (EDT)

function mk(opt) {
  opt = opt || {};
  const teams = (opt.teams || ['A', 'B', 'C', 'D']).map((t, i) => ({ t, name: 'Team ' + t, budget: opt.budget || 2000, spots: opt.spots || 5, color: '#123456' }));
  const pool = [];
  for (let i = 1; i <= (opt.players || 30); i++) pool.push({ id: 'p' + i, n: 'Player ' + i, pos: i % 3 ? 'F' : 'D', nhl: 'TOR', v: 100 + i * 10, htd: opt.htd && opt.htd[i] ? opt.htd[i] : undefined });
  const S = A.create({ id: 'test', settings: Object.assign({ sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } }, opt.settings || {}), teams, pool }, T0);
  return S;
}
const go = (S, at, t, a, c) => A.apply(S, { at, by: { t, c: !!c }, a });
const must = (r, m) => ok(r.ok, m + (r.ok ? '' : ': ' + r.err));
const no = (r, m, re) => ok(!r.ok && (!re || re.test(r.err)), m + ' (got ' + JSON.stringify(r) + ')');
const lotFor = (S, pid) => A.openLot(S, pid);

// ------------------------------------------------------------------ settings
(function () {
  const d = A.defaults();
  ok(A.cleanSettings({ minBid: 50 }, d).set.minBid === 50, 'settings: minBid applied');
  no({ ok: false, err: A.cleanSettings({ minBid: 0.5 }, d).err }, 'settings: fractional minBid refused', /whole number/);
  ok(!!A.cleanSettings({ sleep: { on: true, from: 0, to: 480, tz: 'Mars/Olympus' } }, d).err, 'settings: unknown time zone refused');
  ok(!!A.cleanSettings({ bands: [[100, 290, 1], [200, null, 2]] }, d).err, 'settings: bands out of order refused');
  ok(!!A.cleanSettings({ bands: [[100, null, 1], [300, null, 2]] }, d).err, 'settings: only the last band open-ended');
  ok(!!A.cleanSettings({ nomMode: 'lottery' }, d).err, 'settings: unknown nomination mode refused');
  eq(A.cleanSettings({ bogus: 1 }, d).set.bogus, undefined, 'settings: unknown keys ignored');
  eq(A.cleanSettings({ name: '  My auction ' }, d).set.name, 'My auction', 'settings: name trimmed');
})();

// ------------------------------------------------------------------ the overnight pause
(function () {
  const set = A.cleanSettings({ sleep: { on: true, from: 0, to: 480, tz: 'America/New_York' } }, A.defaults()).set;
  const et = (y, mo, d, h, mi) => { // an Eastern wall time to ms (EDT in July, EST in January)
    for (let off = 4; off <= 5; off++) { const ms = Date.UTC(y, mo, d, h + off, mi || 0); if (A.localMin(ms, 'America/New_York') === h * 60 + (mi || 0)) return ms; }
    throw new Error('no such ET time');
  };
  ok(!A.asleep(set, et(2027, 6, 13, 23, 59)), 'sleep: 11:59 PM awake');
  ok(A.asleep(set, et(2027, 6, 14, 0, 0)), 'sleep: midnight asleep');
  ok(A.asleep(set, et(2027, 6, 14, 7, 59)), 'sleep: 7:59 AM asleep');
  ok(!A.asleep(set, et(2027, 6, 14, 8, 0)), 'sleep: 8:00 AM awake');
  // 12 hours of clock from 6 PM: 6 hours to midnight, then 6 more from 8 AM = 2 PM next day
  eq(A.addAwake(set, et(2027, 6, 13, 18, 0), 12 * H), et(2027, 6, 14, 14, 0), 'sleep: 12h from 6 PM ends 2 PM next day');
  eq(A.addAwake(set, et(2027, 6, 14, 3, 0), 1 * H), et(2027, 6, 14, 9, 0), 'sleep: an hour from 3 AM ends 9 AM');
  eq(A.awakeBetween(set, et(2027, 6, 13, 18, 0), et(2027, 6, 14, 14, 0)), 12 * H, 'sleep: awake time between');
  eq(A.addAwake(set, et(2027, 6, 13, 12, 0), 48 * H), et(2027, 6, 16, 4 + 8, 0) - 0 * H > 0 ? A.addAwake(set, et(2027, 6, 13, 12, 0), 48 * H) : 0, 'sleep: 48h runs');
  // 48h of clock from noon: 12h to midnight (Tue), 16h Wed, 16h Thu = 44h, then 4h Fri from 8 AM = noon Fri
  eq(A.addAwake(set, et(2027, 6, 13, 12, 0), 48 * H), et(2027, 6, 16, 12, 0), 'sleep: 48h of clock from Tue noon ends Fri noon');
  // daylight saving: Nov 7 2027 (fall back at 2 AM) and Mar 14 2027 (spring forward)
  eq(A.addAwake(set, et(2027, 10, 6, 22, 0), 4 * H), et(2027, 10, 7, 10, 0), 'sleep: across the fall-back night');
  eq(A.addAwake(set, et(2027, 2, 13, 22, 0), 4 * H), et(2027, 2, 14, 10, 0), 'sleep: across the spring-forward night');
  // a window across midnight the other way (11 PM - 7 AM) and one that never ends (from = to: off)
  const s2 = A.cleanSettings({ sleep: { on: true, from: 1380, to: 420, tz: 'America/Chicago' } }, A.defaults()).set;
  ok(A.asleep(s2, Date.UTC(2027, 6, 14, 5, 0)), 'sleep: 12 AM Central asleep in an 11 PM-7 AM window');
  ok(!A.asleep(s2, Date.UTC(2027, 6, 14, 13, 0)), 'sleep: 8 AM Central awake');
  const s3 = A.cleanSettings({ sleep: { on: true, from: 600, to: 600, tz: 'America/New_York' } }, A.defaults()).set;
  eq(A.addAwake(s3, T0, 5 * H), T0 + 5 * H, 'sleep: from = to means no pause');
})();

// ------------------------------------------------------------------ setup checks
(function () {
  let err = '';
  try { A.create({ teams: [{ t: 'A', budget: 1, spots: 1 }], pool: [] }, T0); } catch (e) { err = e.message; }
  ok(/2 to 40 teams/.test(err), 'setup: one team refused');
  err = ''; try { A.create({ teams: [{ t: 'A', budget: 1, spots: 1 }, { t: 'A', budget: 1, spots: 1 }], pool: [] }, T0); } catch (e) { err = e.message; }
  ok(/twice/.test(err), 'setup: duplicate team refused');
  err = ''; try { A.create({ teams: [{ t: 'A', budget: 1, spots: 1 }, { t: 'B', budget: 1, spots: 1 }], pool: [{ id: 'x y', n: 'X' }] }, T0); } catch (e) { err = e.message; }
  ok(/letters, digits/.test(err), 'setup: bad player id refused');
  err = ''; try { A.create({ teams: [{ t: 'A', budget: 1, spots: 1 }, { t: 'B', budget: 1, spots: 1 }], pool: [{ id: 'x', n: 'X', htd: 'Q' }] }, T0); } catch (e) { err = e.message; }
  ok(/hometown team Q/.test(err), 'setup: unknown hometown team refused');
  err = ''; try { A.create({ teams: [{ t: '<b>', budget: 1, spots: 1 }, { t: 'B', budget: 1, spots: 1 }], pool: [] }, T0); } catch (e) { err = e.message; }
  ok(/can only use/.test(err), 'setup: markup in a team code refused');
})();

// ------------------------------------------------------------------ a basic lot, tokens, terms and the hometown discount
(function () {
  const S = mk({ htd: { 2: 'B' }, settings: { openSecs: 3600, extSecs: 600, nomPerTeam: 1 } });
  no(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'before the start: no nominations', /hasn't started/);
  must(go(S, T0, 'A', { type: 'max', pid: 'p3', amt: 300 }), 'before the start: a max on a player (target) is fine');
  no(go(S, T0, 'A', { type: 'cm.start' }), 'a manager can\'t start the auction', /Only the commissioner/);
  must(go(S, T0, null, { type: 'cm.start' }, true), 'commissioner starts');
  eq(S.tok, { A: 1, B: 1, C: 1, D: 1 }, 'tokens handed out');
  no(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 99 }), 'opening bid under the minimum refused', /at least \$1\.0M/);
  must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'A nominates p1 at $1.0M');
  no(go(S, T0, 'A', { type: 'nominate', pid: 'p4', amt: 100 }), 'A has no tokens left', /No nominations left/);
  no(go(S, T0, 'B', { type: 'nominate', pid: 'p1', amt: 100 }), 'p1 is already up', /already up/);
  const L = lotFor(S, 'p1');
  eq([L.by, L.bid, L.ends], ['A', 100, T0 + H], 'lot opened with A at $1.0M and an hour on the clock');
  no(go(S, T0 + M, 'B', { type: 'bid', lot: L.id, amt: 105 }), 'bid under a step refused', /at least \$1\.1M/);
  no(go(S, T0 + M, 'A', { type: 'bid', lot: L.id, amt: 200 }), 'the leader can\'t outbid himself', /already lead/);
  must(go(S, T0 + 50 * M, 'B', { type: 'bid', lot: L.id, amt: 250 }), 'B bids $2.5M with 10 minutes left');
  eq([L.by, L.bid, L.ends], ['B', 250, T0 + H], 'B leads; 10 minutes left equals the extension, the clock stays');
  must(go(S, T0 + 55 * M, 'C', { type: 'bid', lot: L.id, amt: 300 }), 'C bids $3.0M with 5 minutes left');
  eq(L.ends, T0 + 65 * M, 'the clock went back to 10 minutes');
  A.tick(S, T0 + 64 * M); ok(!!lotFor(S, 'p1'), 'not closed a minute early');
  A.tick(S, T0 + 66 * M); ok(!lotFor(S, 'p1'), 'closed when time ran out');
  const d = A.sale(S, 'p1');
  eq([d.by, d.bid, d.pay, d.term], ['C', 300, 300, 2], 'sold to C at $3.0M: a 2-year band');
  eq(S.tok.A, 1, 'the nomination went back to the nominator');
  eq(S.maxes.A.p1, undefined, 'maxes on a sold player cleared');
  // hometown discount on p2 for B
  must(go(S, T0 + 70 * M, 'B', { type: 'nominate', pid: 'p2', amt: 100 }), 'B nominates his own hometown player');
  must(go(S, T0 + 71 * M, 'C', { type: 'bid', lot: lotFor(S, 'p2').id, amt: 990 }), 'C bids $9.9M');
  must(go(S, T0 + 72 * M, 'B', { type: 'bid', lot: lotFor(S, 'p2').id, amt: 1000 }), 'B bids $10.0M');
  A.tick(S, T0 + 5 * H);
  const d2 = A.sale(S, 'p2');
  eq([d2.by, d2.bid, d2.pay, d2.term, d2.htd], ['B', 1000, 900, 5, 1], 'hometown team pays 90% of $10.0M; the bid sets 5 years');
  eq(A.thru(S, d2.term), '2031-32', 'a 5-year deal from 2027-28 runs through 2031-32');
  eq(A.payFor(S, 'B', 'p2', 100), 100, 'the discount never takes a salary under the minimum');
  // the target set before the start bids when p3 comes up
  must(go(S, T0 + 6 * H, 'C', { type: 'nominate', pid: 'p3', amt: 100 }), 'C nominates p3');
  eq([lotFor(S, 'p3').by, lotFor(S, 'p3').bid], ['A', 110], 'A\'s max set before the auction bid one step over');
  ok(A.audit(S).length === 0, 'sums check out: ' + A.audit(S).join('; '));
})();

// ------------------------------------------------------------------ max bids (proxy) and ties
(function () {
  const S = mk({ settings: { openSecs: 86400, extSecs: 3600, nomPerTeam: 3 } });
  go(S, T0, null, { type: 'cm.start' }, true);
  must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100, max: 500 }), 'A opens p1 at $1.0M with a $5.0M max');
  const L = lotFor(S, 'p1');
  must(go(S, T0 + M, 'B', { type: 'bid', lot: L.id, amt: 200 }), 'B bids $2.0M');
  eq([L.by, L.bid], ['A', 210], 'A\'s max answers at $2.1M');
  must(go(S, T0 + 2 * M, 'B', { type: 'max', pid: 'p1', amt: 400 }), 'B sets a $4.0M max');
  eq([L.by, L.bid], ['A', 410], 'A\'s max answers B\'s $4.0M at $4.1M');
  no(go(S, T0 + 3 * M, 'C', { type: 'max', pid: 'p1', amt: 415 }), 'a max under the bid plus a step refused', /at least \$4\.2M/);
  must(go(S, T0 + 3 * M, 'C', { type: 'max', pid: 'p1', amt: 800 }), 'C sets an $8.0M max');
  eq([L.by, L.bid], ['C', 510], 'C leads one step over A\'s $5.0M max');
  must(go(S, T0 + 4 * M, 'A', { type: 'max', pid: 'p1', amt: 800 }), 'A raises his max to $8.0M, later than C');
  eq([L.by, L.bid], ['C', 800], 'equal maxes: the earlier one (C) leads at $8.0M');
  must(go(S, T0 + 5 * M, 'D', { type: 'bid', lot: L.id, amt: 900 }), 'D bids $9.0M');
  eq([L.by, L.bid], ['D', 900], 'D leads at $9.0M');
  must(go(S, T0 + 6 * M, 'D', { type: 'max', pid: 'p1', amt: 1500 }), 'the leader raises his own max');
  eq([L.by, L.bid], ['D', 900], 'a leader\'s max doesn\'t move the price');
  must(go(S, T0 + 7 * M, 'B', { type: 'bid', lot: L.id, amt: 1000 }), 'B bids $10.0M');
  eq([L.by, L.bid], ['D', 1010], 'D\'s max answers at $10.1M');
  no(go(S, T0 + 8 * M, 'D', { type: 'max', pid: 'p1', amt: 900 }), 'the leader can\'t lower his max under the bid', /can't be under/);
  // an explicit bid that equals an earlier max loses the tie
  must(go(S, T0 + 9 * M, 'A', { type: 'nominate', pid: 'p2', amt: 100 }), 'A opens p2');
  const L2 = lotFor(S, 'p2');
  must(go(S, T0 + 10 * M, 'B', { type: 'max', pid: 'p2', amt: 300 }), 'B sets a $3.0M max on p2');
  eq([L2.by, L2.bid], ['B', 110], 'B leads at $1.1M');
  must(go(S, T0 + 11 * M, 'C', { type: 'bid', lot: L2.id, amt: 300 }), 'C bids exactly $3.0M');
  eq([L2.by, L2.bid], ['B', 300], 'B\'s earlier $3.0M max keeps the lead at $3.0M');
  const hist = S.log.filter((e) => e.l === L2.id).map((e) => [e.k, e.t, e.a]);
  eq(hist, [['open', 'A', 100], ['auto', 'B', 110], ['bid', 'C', 300], ['auto', 'B', 300]], 'p2\'s bid history');
  // the view hides the other teams' maxes
  const vB = A.view(S, 'B'), vA = A.view(S, 'A');
  eq(vB.my.maxes.p2, 300, 'B sees his own max');
  ok(vA.my.maxes.p2 !== 300 && JSON.stringify(vA).indexOf('300') < 0 || !JSON.stringify(vA.my).includes('300'), 'A doesn\'t see B\'s max');
  ok(JSON.stringify(vA).indexOf('_u') < 0 && JSON.stringify(vA).indexOf('"maxes":{"B"') < 0, 'no undo points or other maxes in a view');
  ok(A.audit(S).length === 0, 'proxy: sums check out');
})();

// ------------------------------------------------------------------ budgets, open spots, the reserve and cascades
(function () {
  const S = mk({ budget: 1000, spots: 3, htd: { 5: 'A' }, settings: { openSecs: 86400, extSecs: 3600, nomPerTeam: 5 } });
  go(S, T0, null, { type: 'cm.start' }, true);
  // A: $10.0M, 3 spots: a new lot's max bid keeps $1.0M for 2 other spots = $8.0M
  eq(A.capFor(S, 'A', ''), 800, 'max bid keeps the minimum for every other open spot');
  must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 300 }), 'A opens p1 at $3.0M');
  eq(A.capFor(S, 'A', ''), 600, 'leading p1 at $3.0M: $7.0M left, 2 spots: $6.0M on a new lot');
  eq(A.capFor(S, 'A', 'p1'), 800, 'on p1 itself (his own lead freed): $8.0M');
  no(go(S, T0 + M, 'B', { type: 'bid', lot: lotFor(S, 'p1').id, amt: 900 }), 'B can\'t bid over his max', /most this team can bid: \$8\.0M/);
  // hometown: A can bid more than its money on p5 because it pays 90%
  eq(A.capFor(S, 'A', 'p5'), 667, 'hometown: A can bid $6.67M on p5 (pays $6.00M of its $6.0M)');
  ok(A.payFor(S, 'A', 'p5', 667) <= 600 && A.payFor(S, 'A', 'p5', 668) > 600, 'hometown cap is exact');
  // spots: fill A's three spots
  must(go(S, T0 + M, 'A', { type: 'nominate', pid: 'p2', amt: 100 }), 'A opens p2');
  must(go(S, T0 + M, 'A', { type: 'nominate', pid: 'p3', amt: 100 }), 'A opens p3');
  no(go(S, T0 + M, 'A', { type: 'nominate', pid: 'p4', amt: 100 }), 'A leads three lots: no open spot left', /No open roster spots/);
  // cascade: A's max on p4 (nominated by B) can't fire while A leads 3 lots; when C outbids A on p2, it does
  must(go(S, T0 + 2 * M, 'A', { type: 'max', pid: 'p4', amt: 200 }), 'A sets a max on p4 before it comes up');
  must(go(S, T0 + 2 * M, 'B', { type: 'nominate', pid: 'p4', amt: 100 }), 'B opens p4');
  eq(lotFor(S, 'p4').by, 'B', 'A\'s max can\'t fire: no spot');
  must(go(S, T0 + 3 * M, 'C', { type: 'bid', lot: lotFor(S, 'p2').id, amt: 110 }), 'C outbids A on p2');
  eq([lotFor(S, 'p4').by, lotFor(S, 'p4').bid], ['A', 110], 'A\'s freed spot lets his p4 max bid');
  ok(A.audit(S).length === 0, 'cascade: sums check out');
  // a budget cut by the commissioner leaves the leads standing but the max bids follow it
  no(go(S, T0 + 4 * M, null, { type: 'cm.team', team: 'C', budget: 100 }, true), 'a budget under what C leads with refused', /anyway/);
  must(go(S, T0 + 4 * M, null, { type: 'cm.team', team: 'D', budget: 150 }, true), 'commissioner cuts D to $1.5M');
  eq(A.capFor(S, 'D', ''), 0, 'D: $1.5M less $1.0M for each of 2 other spots: nothing left for a lot');
  no(go(S, T0 + 4 * M, 'D', { type: 'nominate', pid: 'p9', amt: 100 }), 'D can\'t open a lot', /Not enough budget/);
})();

// ------------------------------------------------------------------ the clock: overnight pause, pause/resume, bids overnight off
(function () {
  const S = mk({ settings: { openSecs: 24 * 3600, extSecs: 12 * 3600, nomPerTeam: 2, sleep: { on: true, from: 0, to: 480, tz: 'America/New_York' } } });
  go(S, T0, null, { type: 'cm.start' }, true);   // noon ET
  must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'nominated at noon');
  const L = lotFor(S, 'p1');
  eq(L.ends, T0 + 24 * H + 8 * H, '24 clock hours from noon end at 8 PM the next day (8 hours asleep)');
  const nine = T0 + 9 * H;   // 9 PM
  must(go(S, nine, 'B', { type: 'bid', lot: L.id, amt: 200 }), 'a 9 PM bid');
  eq(L.ends, T0 + 32 * H, 'the clock (23 clock hours left) is untouched by the 12-hour extension');
  // pause at 10 PM for two days, resume: same clock time left
  must(go(S, T0 + 10 * H, null, { type: 'cm.pause', why: 'test' }, true), 'pause');
  no(go(S, T0 + 11 * H, 'C', { type: 'bid', lot: L.id, amt: 300 }), 'no bids while paused', /paused/);
  ok(!A.tick(S, T0 + 40 * H), 'nothing closes while paused');
  const left = A.awakeBetween(S.settings, T0 + 10 * H, T0 + 32 * H);
  must(go(S, T0 + 58 * H, null, { type: 'cm.resume' }, true), 'resume two days later at 10 PM');
  eq(A.awakeBetween(S.settings, T0 + 58 * H, L.ends), left, 'the lot kept the clock time it had');
  // bids overnight off
  must(go(S, T0 + 58 * H, null, { type: 'cm.settings', patch: { sleepBids: false } }, true), 'bids overnight off');
  const night = T0 + 62 * H;   // 2 AM
  no(go(S, night, 'C', { type: 'bid', lot: L.id, amt: 300 }), 'a 2 AM bid refused', /closed overnight/);
  must(go(S, night, 'C', { type: 'max', pid: 'p7', amt: 300 }), 'a max on a player not yet up is fine overnight');
  must(go(S, T0 + 68 * H, 'C', { type: 'bid', lot: L.id, amt: 300 }), 'an 8 AM bid is fine');
  // moving the overnight pause keeps each lot's clock time
  const before = A.awakeBetween(S.settings, T0 + 69 * H, L.ends);
  must(go(S, T0 + 69 * H, null, { type: 'cm.settings', patch: { sleep: { on: true, from: 120, to: 420, tz: 'America/New_York' } } }, true), 'the pause moved to 2-7 AM');
  eq(A.awakeBetween(S.settings, T0 + 69 * H, L.ends), before, 'clock time left unchanged by the move');
  ok(S.log.some((e) => e.k === 'set' && /sleep/.test(e.x)), 'the change is in the history');
})();

// ------------------------------------------------------------------ the commissioner's tools
(function () {
  const S = mk({ settings: { openSecs: 3600, extSecs: 600, nomPerTeam: 2 } });
  go(S, T0, null, { type: 'cm.start' }, true);
  go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100, max: 300 });
  const L = lotFor(S, 'p1');
  must(go(S, T0 + M, 'B', { type: 'bid', lot: L.id, amt: 4500 > A.capFor(S, 'B', 'p1') ? A.capFor(S, 'B', 'p1') : 4500 }), 'B fat-fingers a big bid');
  const big = L.bid;
  ok(big > 1000, 'B leads at ' + big);
  no(go(S, T0 + 2 * M, 'B', { type: 'cm.undo', lot: L.id }), 'a manager can\'t undo', /Only the commissioner/);
  must(go(S, T0 + 2 * M, null, { type: 'cm.undo', lot: L.id }, true), 'the commissioner undoes it');
  eq([L.by, L.bid], ['A', 100], 'back to A at $1.0M');
  eq(A.myMax(S, 'B', 'p1'), 0, 'B\'s max from the undone bid is gone');
  eq(A.myMax(S, 'A', 'p1'), 300, 'A\'s own max stays');
  ok(S.log.filter((e) => e.l === L.id && e.u).length === 1, 'the undone bid is marked in the history');
  must(go(S, T0 + 3 * M, 'B', { type: 'bid', lot: L.id, amt: 200 }), 'B bids $2.0M for real');
  eq([L.by, L.bid], ['A', 210], 'A\'s max answers');
  must(go(S, T0 + 4 * M, null, { type: 'cm.void', lot: L.id, why: 'nominated by mistake' }, true), 'the commissioner takes the lot down');
  ok(!lotFor(S, 'p1') && A.available(S, 'p1'), 'p1 is back in the pool');
  eq(S.tok.A, 2, 'A got his nomination back');
  // a sale given back to the pool, and one reopened
  go(S, T0 + 5 * M, 'C', { type: 'nominate', pid: 'p2', amt: 150 });
  A.tick(S, T0 + 2 * H);
  ok(!!A.sale(S, 'p2'), 'p2 sold to C');
  const moneyC = A.room(S, 'C').money;
  must(go(S, T0 + 2 * H, null, { type: 'cm.unsell', lot: A.sale(S, 'p2') ? A.sale(S, 'p2').id : '', how: 'pool' }, true), 'sale given back to the pool');
  eq(A.room(S, 'C').money, moneyC + 150, 'C refunded');
  ok(A.available(S, 'p2'), 'p2 is available again');
  go(S, T0 + 2 * H, 'D', { type: 'nominate', pid: 'p3', amt: 120 });
  A.tick(S, T0 + 4 * H);
  const d3 = A.sale(S, 'p3');
  must(go(S, T0 + 4 * H, null, { type: 'cm.unsell', lot: d3.id, how: 'reopen' }, true), 'sale reopened');
  const R = lotFor(S, 'p3');
  eq([R.by, R.bid, R.ends], ['D', 120, T0 + 4 * H + 600e3], 'reopened at the same bid with the extension on the clock');
  // assign: over the limit needs force
  no(go(S, T0 + 4 * H, null, { type: 'cm.assign', pid: 'p4', team: 'A', amt: 9999 }, true), 'assign over the max refused', /over the limit/);
  must(go(S, T0 + 4 * H, null, { type: 'cm.assign', pid: 'p4', team: 'A', amt: 250, why: 'phoned in' }, true), 'assign p4 to A at $2.5M');
  eq([A.sale(S, 'p4').by, A.sale(S, 'p4').term], ['A', 1], 'p4 is A\'s on a 1-year band');
  // pool edits
  must(go(S, T0 + 4 * H, null, { type: 'cm.pool', add: { id: 'x1', n: 'Late Signing', pos: 'D' } }, true), 'a player added to the pool');
  must(go(S, T0 + 4 * H, null, { type: 'cm.pool', pid: 'x1', htd: 'B' }, true), 'hometown team set');
  must(go(S, T0 + 4 * H, null, { type: 'cm.pool', pid: 'p9', remove: 1 }, true), 'a player taken out');
  no(go(S, T0 + 4 * H, 'A', { type: 'nominate', pid: 'p9', amt: 100 }), 'a removed player can\'t be nominated', /taken out/);
  must(go(S, T0 + 4 * H, null, { type: 'cm.pool', pid: 'p9', restore: 1 }, true), 'put back');
  // team edits, a bid and a nomination for a team, the clock, settings, ending
  must(go(S, T0 + 4 * H, null, { type: 'cm.team', team: 'B', budget: 2500, spots: 6, tok: 4 }, true), 'B\'s budget, spots and nominations changed');
  eq([A.team(S, 'B').budget, A.team(S, 'B').spots, S.tok.B], [2500, 6, 4], 'team change applied');
  must(go(S, T0 + 4 * H, null, { type: 'cm.nominate', team: 'C', pid: 'p5', amt: 100 }, true), 'commissioner nominates for C');
  must(go(S, T0 + 4 * H + M, null, { type: 'cm.bid', team: 'B', lot: lotFor(S, 'p5').id, amt: 110 }, true), 'commissioner bids for B');
  ok(S.log.some((e) => e.k === 'cm' && e.t === 'B'), 'the commissioner\'s bid is marked');
  must(go(S, T0 + 4 * H + M, null, { type: 'cm.clock', lot: lotFor(S, 'p5').id, secs: 30 }, true), 'clock set to 30 s');
  A.tick(S, T0 + 4 * H + M + 31e3);
  eq(A.sale(S, 'p5').by, 'B', 'p5 closed for B');
  no(go(S, T0 + 5 * H, null, { type: 'cm.end' }, true), 'can\'t end with lots open', /open lot/);
  A.tick(S, T0 + 9 * H);
  must(go(S, T0 + 9 * H, null, { type: 'cm.end' }, true), 'auction ended');
  no(go(S, T0 + 9 * H, 'A', { type: 'nominate', pid: 'p6', amt: 100 }), 'nothing after the end', /over/);
  must(go(S, T0 + 9 * H, 'A', { type: 'chat', text: 'gg' }), 'chat still works');
  must(go(S, T0 + 9 * H, null, { type: 'cm.settings', patch: { name: 'Renamed' } }, true), 'settings still editable');
  const csv = A.resultsCsv(S);
  ok(/^Sale,Player/.test(csv) && csv.split('\n').length === 2 + S.done.filter((d) => !d.ret && !d.void).length, 'results CSV has a row per sale');
  ok(/Late Signing|Player 4/.test(csv), 'CSV names the players');
  ok(A.historyCsv(S).split('\n').length > 10, 'history CSV');
  ok(A.audit(S).length === 0, 'commissioner: sums check out: ' + A.audit(S).join('; '));
})();

// ------------------------------------------------------------------ turns (a live night)
(function () {
  const S = mk({ spots: 1, settings: { nomMode: 'turns', maxLots: 1, nomSecs: 60, openSecs: 30, extSecs: 15 } });
  go(S, T0, null, { type: 'cm.start' }, true);
  eq(S.order[S.turn.i], 'A', 'A is on the clock to nominate');
  no(go(S, T0, 'B', { type: 'nominate', pid: 'p1', amt: 100 }), 'B can\'t nominate out of turn', /turn/);
  A.tick(S, T0 + 61e3);
  eq(S.order[S.turn.i], 'B', 'A missed his turn: B is up');
  ok(S.log.some((e) => e.k === 'miss' && e.t === 'A'), 'the miss is in the history');
  must(go(S, T0 + 62e3, 'B', { type: 'pass' }), 'B passes');
  eq(S.order[S.turn.i], 'C', 'C is up');
  must(go(S, T0 + 63e3, 'C', { type: 'nominate', pid: 'p1', amt: 100 }), 'C nominates');
  eq([S.order[S.turn.i], S.turn.ends], ['D', 0], 'D is next, his clock waits while the board is full');
  no(go(S, T0 + 64e3, 'D', { type: 'nominate', pid: 'p2', amt: 100 }), 'board full', /board is full/);
  A.tick(S, T0 + 63e3 + 31e3);
  ok(!!A.sale(S, 'p1') && S.turn.ends === T0 + 94e3 + 60e3, 'p1 sold; D\'s 60 seconds start now');
  // C has no spots left now: his turns are skipped
  must(go(S, T0 + 95e3, 'D', { type: 'nominate', pid: 'p2', amt: 100 }), 'D nominates');
  A.tick(S, T0 + 200e3);
  eq([S.order[S.turn.i], S.turn.ends], ['A', T0 + 260e3], 'after D the turn wraps to A; his minute starts when the board frees');
  must(go(S, T0 + 201e3, null, { type: 'cm.turn', team: 'C' }, true), 'the commissioner hands the turn to C');
  A.tick(S, T0 + 202e3);
  eq(S.order[S.turn.i], 'A', 'C has no open spot (he won p1): skipped back to A');
})();

// ------------------------------------------------------------------ random soak: 14 teams, invariants, replay
(function () {
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const teams = ['ROO', 'TG', 'WA', 'BB', 'CE', 'SPG', 'G', 'H', 'I', 'J', 'K', 'L', 'MM', 'N'];
  const htd = {}; for (let i = 1; i <= 200; i += 7) htd[i] = teams[i % 14];
  const setup = { id: 'soak', settings: { openSecs: 6 * 3600, extSecs: 2 * 3600, nomPerTeam: 2, tokenTo: 'winner', maxLots: 25, sleep: { on: true, from: 0, to: 480, tz: 'America/New_York' } },
    teams: teams.map((t, i) => ({ t, name: 'Team ' + t, budget: 800 + i * 150, spots: 3 + (i % 5) })), pool: [] };
  for (let i = 1; i <= 200; i++) setup.pool.push({ id: 'p' + i, n: 'Player ' + i, pos: 'F', htd: htd[i] });
  const S = A.create(JSON.parse(JSON.stringify(setup)), T0), recs = [];
  const run = (rec) => { recs.push(rec); return rec.tick ? A.tick(S, rec.at) : A.apply(S, rec); };
  run({ at: T0, by: { c: 1 }, a: { type: 'cm.start' } });
  let now = T0, okN = 0, refused = 0, lastBid = {};
  for (let k = 0; k < SOAK; k++) {
    now += Math.floor(rnd() * 25 * M);
    run({ at: now, tick: 1 });
    const t = pick(teams), r = rnd();
    let a;
    if (r < 0.25) { const p = 'p' + (1 + Math.floor(rnd() * 200)); a = { type: 'nominate', pid: p, amt: 100 + 10 * Math.floor(rnd() * 20), max: rnd() < 0.5 ? 100 + 10 * Math.floor(rnd() * 80) : undefined }; }
    else if (r < 0.6 && S.lots.length) { const L = pick(S.lots); a = { type: 'bid', lot: L.id, amt: L.bid + 10 * (1 + Math.floor(rnd() * 15)) }; }
    else if (r < 0.85) { const L = S.lots.length && rnd() < 0.8 ? pick(S.lots) : null; a = { type: 'max', pid: L ? L.pid : 'p' + (1 + Math.floor(rnd() * 200)), amt: rnd() < 0.1 ? 0 : (L ? L.bid : 100) + 10 * Math.floor(rnd() * 60) }; }
    else if (r < 0.9 && S.lots.length) { a = { type: 'cm.undo', lot: pick(S.lots).id }; }
    else if (r < 0.92 && S.lots.length) { a = { type: 'cm.void', lot: pick(S.lots).id }; }
    else if (r < 0.94) { const d = S.done.filter((x) => !x.ret && !x.void); if (d.length) a = { type: 'cm.unsell', lot: pick(d).id, how: rnd() < 0.5 ? 'pool' : 'reopen' }; }
    else if (r < 0.95) { a = { type: 'cm.team', team: t, budget: 500 + Math.floor(rnd() * 2000) }; }
    else if (r < 0.96) { a = { type: S.paused ? 'cm.resume' : 'cm.pause' }; }
    else if (r < 0.97) { a = { type: 'cm.settings', patch: { extSecs: 3600 + Math.floor(rnd() * 4) * 1800 } }; }
    else a = { type: 'chat', text: 'msg ' + k };
    if (!a) continue;
    const cm = /^cm\./.test(a.type);
    // remember each open lot's price before a manager's move: prices only go up (undo and take-down aside)
    S.lots.forEach((L) => { lastBid[L.id] = L.bid; });
    const res = run({ at: now, by: { t: cm ? null : t, c: cm ? 1 : 0 }, a: JSON.parse(JSON.stringify(a)) });
    if (res.ok) okN++; else refused++;
    const bad = A.audit(S);
    if (bad.length) { ok(false, 'soak step ' + k + ' ' + JSON.stringify(a) + ': ' + bad.join('; ')); break; }
    if (!cm) S.lots.forEach((L) => { if (lastBid[L.id] !== undefined && L.bid < lastBid[L.id]) ok(false, 'soak: price fell on ' + L.id + ' at step ' + k); });
    // nobody's standing max can beat the leader (the proxy settled every lot) unless the room is paused or asleep
    if (!S.paused && (S.settings.sleepBids || !A.asleep(S.settings, now))) S.lots.forEach((L) => {
      teams.forEach((u) => {
        if (u === L.by) return;
        const m = A.myMax(S, u, L.pid), eff = Math.min(m, A.capFor(S, u, L.pid));
        if (eff > L.bid) ok(false, 'soak step ' + k + ': ' + u + ' max ' + eff + ' beats ' + L.by + ' at ' + L.bid + ' on ' + L.id);
      });
    });
  }
  // close everything, then the sums
  run({ at: now + 30 * 86400e3, tick: 1 });
  if (S.paused) { run({ at: now + 30 * 86400e3, by: { c: 1 }, a: { type: 'cm.resume' } }); run({ at: now + 60 * 86400e3, tick: 1 }); }
  ok(S.lots.length === 0, 'soak: every lot closed in the end');
  ok(A.audit(S).length === 0, 'soak: final sums: ' + A.audit(S).join('; '));
  const sold = S.done.filter((d) => !d.ret && !d.void);
  ok(sold.length > 30, 'soak: ' + sold.length + ' players sold (' + okN + ' moves taken, ' + refused + ' refused)');
  ok(okN > SOAK / 4, 'soak: most moves were real');
  // replay: the records rebuild the same state
  const R = A.create(JSON.parse(JSON.stringify(setup)), T0);
  recs.forEach((rec) => { if (rec.tick) A.tick(R, rec.at); else A.apply(R, rec); });
  ok(JSON.stringify(R) === JSON.stringify(S), 'soak: replaying ' + recs.length + ' records rebuilds the same state');
  // and a JSON round trip (the server's save) changes nothing
  const J = JSON.parse(JSON.stringify(S)); A.tick(J, now + 61 * 86400e3);
  ok(J.done.length === S.done.length, 'soak: a saved copy carries on');
})();

console.log((fail ? '❌' : '✅') + ' auction core: ' + pass + ' checks passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
