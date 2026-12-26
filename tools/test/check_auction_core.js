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
{ // a change of settings in the history's words, never the settings' own names; nominations only the commissioner makes say so
  eq([['nomMode', 'tokens', 'turns'], ['tokenTo', 'nominator', 'winner'], ['caps', [10400], []]].map((x) => A.setChange(...x)), ['nominations when a team likes → in turns', 'a sold player\'s nomination goes to the team that put him up → the team that won him', 'caps $104.0M → none'], 'settings in words');
  const E0 = (o) => A.callsEnd(A.cleanSettings(o, A.defaults()).set), said = (o) => A.cautions(A.cleanSettings(o, A.defaults()).set, 14, 60).filter((x) => /Contract calls are set to close after/.test(x)).length; eq([E0({}), E0({ callsBy: T0 }), E0({ callsBy: T0, startAt: T0 + H }), E0({ callsBy: T0 + H, startAt: T0 }), said({ callsBy: T0, startAt: T0 + H }), said({ callsBy: T0 + H, startAt: T0 }), said({ callsBy: T0 + H, startAt: T0, callsWho: 'cm' })], [0, T0, T0, 0, 0, 1, 0], 'calls that close after the opening close with it, and the commissioner is told');
  const S = mk({ settings: { nomPerTeam: 0 } }); must(go(S, T0, null, { type: 'cm.start' }, 1), 'no nominations: opened'); no(go(S, T0 + M, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'no nominations: the team is told who puts players up', /^The commissioner puts the players up/);
  must(go(S, T0 + M, null, { type: 'cm.nominate', team: 'A', pid: 'p1', amt: 100 }, 1), 'no nominations: the commissioner does'); A.tick(S, T0 + 25 * H); ok(!S.lots.length && S.tok.A === 0 && /^The commissioner/.test(A.canNominate(S, 'A', T0 + 25 * H)), 'no nominations: his sale gives the team none');
}
(function () {
  const d = A.defaults();
  ok(A.cleanSettings({ minBid: 50 }, d).set.minBid === 50, 'settings: minBid applied');
  no({ ok: false, err: A.cleanSettings({ openSecs: 0 }, d).err }, 'settings: a clock out of range, in words', /^Clock for a new player can be from 10 seconds to 30 days$/);
  no({ ok: false, err: A.cleanSettings({ minBid: 0.5 }, d).err }, 'settings: fractional minBid refused', /^Minimum bid can be from \$0\.01M to \$1000\.0M$/);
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
  eq(A.payFor(S, 'B', 'p2', 100), 90, 'a $1.0M win costs the hometown team $0.9M, as in 2026');
  S.settings.minSalary = 100; eq([A.payFor(S, 'B', 'p2', 100), A.payFor(S, 'B', 'p2', 105), A.payFor(S, 'B', 'p2', 120)], [100, 100, 108], 'with a floor of $1.0M the discount never takes a salary under it');
  eq([50, 60, 99, 100, 111, 112].map((b) => A.payFor(S, 'B', 'p2', b)), [50, 60, 99, 100, 100, 101], 'a bid under that floor already (a minimum bid of $0.5M) isn\'t taken further under it'); S.settings.minSalary = 90;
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

// ------------------------------------------------------------------ a team whose name ends in s: "Rats' turn", not "Rats's turn"
(function () {
  const S = A.create({ id: 'poss', settings: { nomMode: 'turns', sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } }, teams: [{ t: 'A', name: 'The Rats', budget: 500, spots: 3 }, { t: 'B', name: 'The Owl', budget: 2000, spots: 3 }], pool: [{ id: 'p1', n: 'One' }, { id: 'p2', n: 'Two' }] }, T0);
  must(go(S, T0, null, { type: 'cm.start' }, 1), 'start, with turns');
  const r = go(S, T0, 'B', { type: 'nominate', pid: 'p1', amt: 100 }).err, m = go(S, T0, null, { type: 'cm.assign', pid: 'p2', team: 'A', amt: 900 }, 1).err;
  ok(/^It's The Rats' turn to nominate/.test(r) && /^That is over The Rats' max bid/.test(m), 'a team name that ends in s takes the apostrophe alone: ' + r + ' / ' + m);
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
  eq(A.view(S, 'C').paused.auto, 0, "a commissioner's pause isn't labelled automatic");
  ok(!A.tick(S, T0 + 40 * H), 'nothing closes while paused');
  const left = A.awakeBetween(S.settings, T0 + 10 * H, T0 + 32 * H);
  must(go(S, T0 + 58 * H, null, { type: 'cm.resume' }, true), 'resume two days later at 10 PM');
  { const S2 = JSON.parse(JSON.stringify(S));   // the server's own pause (an outage, a restore) says so
    must(go(S2, T0 + 58 * H + 1000, null, { type: 'cm.pause', why: 'The server was down', auto: 1 }, true), 'an automatic pause');
    eq(A.view(S2, 'C').paused.auto, 1, 'an automatic pause is labelled automatic');
    eq(A.view(S2, 'C').paused.back, 0, 'a pause with no outage end has no "back" time');
    must(go(S2, T0 + 58 * H + 1500, null, { type: 'cm.resume' }, true), 'resume it');
    must(go(S2, T0 + 58 * H + 1600, null, { type: 'cm.pause', why: 'down', auto: 1, back: T0 + 59 * H }, true), 'an outage pause with the time the server came back');
    eq(A.view(S2, 'C').paused.back, T0 + 59 * H, 'the view carries when the server came back');
    must(go(S2, T0 + 58 * H + 2000, null, { type: 'cm.resume' }, true), 'resume the automatic pause');
    eq(A.view(S2, 'C').paused, null, 'resumed: no pause in the view'); }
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
  ok(S.log.some((e) => e.k === 'set' && /overnight pause .+ → /.test(e.x)), 'the change is in the history, in words (' + (S.log.filter((e) => e.k === 'set').pop() || {}).x + ')');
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
  no(go(S, T0 + 2 * M, null, { type: 'cm.undo', lot: L.id, n: L.n - 1 }, true), 'asked about the bid before it: a bid that came in on the way isn\'t undone in its place', /new bid came in first/); eq(L.bid, big, 'and B still leads');
  must(go(S, T0 + 2 * M, null, { type: 'cm.undo', lot: L.id, n: L.n }, true), 'the commissioner undoes it');
  eq([L.by, L.bid], ['A', 100], 'back to A at $1.0M');
  eq(A.myMax(S, 'B', 'p1'), 0, 'B\'s max from the undone bid is gone');
  eq(A.myMax(S, 'A', 'p1'), 300, 'A\'s own max stays');
  ok(S.log.filter((e) => e.l === L.id && e.u).length === 1, 'the undone bid is marked in the history');
  // undone with his old clock nearly out: he isn't sold before anybody can answer
  (function () {
    const run = (set, bidAt, undoAt) => { const W = mk({ settings: Object.assign({ openSecs: 86400, extSecs: 43200 }, set) }), x = 24 * H; go(W, T0, null, { type: 'cm.start' }, true); go(W, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 });
      must(go(W, T0 + x - bidAt, 'B', { type: 'bid', lot: 'L1', amt: 1500 }), 'undo, clock: a slip'); must(go(W, T0 + x - undoAt, null, { type: 'cm.undo', lot: 'L1' }, true), 'undo, clock: undone'); return (W.lots[0].ends - (T0 + x - undoAt)) / 1000; };
    eq(run({}, 40e3, 20e3), 3600, 'undo, clock: 20 s were left on a 24-hour clock: an hour now');
    eq(run({}, 5 * H, 4 * H), 4 * 3600, 'undo, clock: with 4 hours left it is his old clock');
    eq(run({}, 40e3, -20e3), 43200, 'undo, clock: his old time ran out meanwhile: what a new high bid leaves');
    eq(run({ extSecs: 12 }, 5e3, 2e3), 9, 'undo, clock: 12-second bids: never more than he had before the undo');
    eq(run({ extSecs: 0 }, 40e3, 20e3), 20, 'undo, clock: bids that add no time: nothing to put back');
  })();
  must(go(S, T0 + 3 * M, 'B', { type: 'bid', lot: L.id, amt: 200 }), 'B bids $2.0M for real');
  eq([L.by, L.bid], ['A', 210], 'A\'s max answers');
  must(go(S, T0 + 4 * M, null, { type: 'cm.void', lot: L.id, why: 'nominated by mistake' }, true), 'the commissioner takes the lot down');
  ok(!lotFor(S, 'p1') && A.available(S, 'p1'), 'p1 is back in the pool');
  eq(S.tok.A, 2, 'A got his nomination back');
  eq(A.myMax(S, 'A', 'p1'), 0, 'the max A\'s nomination set goes with the lot (it would bid again the next time p1 is up)');
  eq(A.myMax(S, 'B', 'p1'), 0, '...and B\'s plain $2.0M: it never set a max, so nothing bids for it the next time he\'s up');
  // the same with a max: the ones other teams chose stay, and bid when he's up again
  (function () {
    const W = mk(), at = T0 + M; go(W, T0, null, { type: 'cm.start' }, true); go(W, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 });
    must(go(W, at, 'B', { type: 'bid', lot: 'L1', amt: 200 }), 'taken down: a plain bid'); must(go(W, at, 'C', { type: 'bid', lot: 'L1', amt: 250, max: 400 }), 'taken down: a bid with a max'); must(go(W, at + 1, 'D', { type: 'max', pid: 'p1', amt: 300 }), 'taken down: a max');
    must(go(W, at + 2, null, { type: 'cm.void', lot: 'L1' }, true), 'taken down'); eq(['A', 'B', 'C', 'D'].map((t) => A.myMax(W, t, 'p1')), [0, 0, 400, 300], 'taken down: only the maxes chosen stay');
    must(go(W, at + 3, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'taken down: up again'); eq([W.lots[0].by, W.lots[0].bid, W.log.some((e) => e.l === 'L2' && e.t === 'B')], ['C', 310, false], 'taken down: C and D\'s maxes bid, nothing bids for B');
  })();
  // ... and when the bids came in the same millisecond, or the server's clock had just been put back: the time kept for a bid is then later than its line's
  // (December 25, a random auction of the referee's: B's plain bid stayed as a max, and somebody paid $1.73M instead of $1.5M for it). Undone and made again it is still a plain one
  [0, -5e3].forEach((d) => {
    const W = mk(), at = T0 + M; go(W, T0, null, { type: 'cm.start' }, true); go(W, at, 'A', { type: 'nominate', pid: 'p1', amt: 100 });
    must(go(W, at + d, 'B', { type: 'bid', lot: 'L1', amt: 200 }), 'same moment: a plain bid'); must(go(W, at + d, 'C', { type: 'bid', lot: 'L1', amt: 250 }), 'same moment: another'); must(go(W, at + d, 'D', { type: 'max', pid: 'p1', amt: 400 }), 'same moment: a max');
    must(go(W, at + 1, 'B', { type: 'bid', lot: 'L1', amt: 300 }), 'same moment: B again'); must(go(W, at + 2, null, { type: 'cm.undo', lot: 'L1' }, true), 'same moment: undone');
    eq([W.lots[0].by, W.lots[0].bid, A.myMax(W, 'B', 'p1')], ['D', 260, 200], 'same moment: B\'s $2.0M is back under D\'s');
    must(go(W, at + 3, null, { type: 'cm.void', lot: 'L1' }, true), 'same moment: taken down'); eq(['A', 'B', 'C', 'D'].map((t) => A.myMax(W, t, 'p1')), [0, 0, 0, 400], 'same moment (' + d + '): only the max D chose stays');
  });
  // a sale given back to the pool, and one reopened
  go(S, T0 + 5 * M, 'C', { type: 'nominate', pid: 'p2', amt: 150 });
  A.tick(S, T0 + 2 * H);
  ok(!!A.sale(S, 'p2'), 'p2 sold to C');
  const moneyC = A.room(S, 'C').money;
  must(go(S, T0 + 2 * H, null, { type: 'cm.unsell', lot: A.sale(S, 'p2') ? A.sale(S, 'p2').id : '', how: 'pool' }, true), 'sale given back to the pool');
  eq(A.room(S, 'C').money, moneyC + 150, 'C refunded');
  ok(A.available(S, 'p2'), 'p2 is available again');
  // a sale corrected in one move: nobody can put him up in between, not even a team whose queue has him
  (function () {
    const W = mk({ settings: { openSecs: 3600, extSecs: 600, nomPerTeam: 2 } }); go(W, T0, null, { type: 'cm.start' }, true);
    go(W, T0, 'C', { type: 'nominate', pid: 'p2', amt: 150 }); A.tick(W, T0 + 2 * H);
    const d0 = A.sale(W, 'p2'), mC = A.room(W, 'C').money, mD = A.room(W, 'D').money, capD = A.capFor(W, 'D', 'p2');
    must(go(W, T0 + 2 * H, 'D', { type: 'queue', items: [{ pid: 'p2' }], on: 'now' }, false), 'D has him in a queue that nominates by itself');
    no(go(W, T0 + 2 * H, null, { type: 'cm.fixsale', lot: d0.id }, true), 'fix a sale: nothing changed', /Nothing changed/);
    no(go(W, T0 + 2 * H, 'C', { type: 'cm.fixsale', lot: d0.id, amt: 200 }), 'fix a sale: commissioner only', /Only the commissioner/);
    const before = JSON.stringify(W);
    no(go(W, T0 + 2 * H, null, { type: 'cm.fixsale', lot: d0.id, team: 'D', amt: capD + 100 }, true), 'fix a sale: over the new team\'s max bid', /over .* max bid/);
    eq(JSON.stringify(W), before, 'a refused correction changes nothing');
    must(go(W, T0 + 2 * H, null, { type: 'cm.fixsale', lot: d0.id, team: 'D', amt: 350, why: 'wrong team typed' }, true), 'fix a sale: another team, another price');
    const d1 = A.sale(W, 'p2');
    eq([d1.by, d1.bid, d1.term, d1.nomBy, W.lots.length], ['D', 350, A.term(W, 350), 'C', 0], 'sold to D at $3.5M with its years, C still the nominator, and never up in between');
    eq([A.room(W, 'C').money - mC, mD - A.room(W, 'D').money], [150, d1.pay], 'C refunded, D charged');
    ok(/corrected by the commissioner: was .*\$1\.5M: wrong team typed/.test(W.log[W.log.length - 1].x), 'the history says what it was (' + W.log[W.log.length - 1].x + ')');
    no(go(W, T0 + 2 * H, null, { type: 'cm.fixsale', lot: d0.id, amt: 400 }, true), 'the old sale can\'t be corrected twice', /No sale to correct/);
    must(go(W, T0 + 3 * H, null, { type: 'cm.unsell', lot: d1.id, how: 'pool' }, true), 'a corrected sale can still be given back');
    eq(A.audit(W), [], 'the sums still add up');
  })();
  // the list to type into Fantrax: ticks belong to what was entered, so a corrected sale comes back unticked
  (function () {
    const W = mk({ settings: { openSecs: 3600, extSecs: 600, nomPerTeam: 2 } }); go(W, T0, null, { type: 'cm.start' }, true);
    eq(A.entries(W), [], 'nothing to enter before a sale');
    go(W, T0, 'C', { type: 'nominate', pid: 'p2', amt: 150 }); A.tick(W, T0 + 2 * H);
    must(go(W, T0 + 2 * H, null, { type: 'cm.assign', pid: 'p5', team: 'D', amt: 500 }, true), 'a second sale');
    { const was = JSON.stringify(W); no(go(W, T0 + 2 * H, null, { type: 'cm.entered', pids: ['p5'], on: 0 }, true), 'unticking what was never ticked', /Nothing changed/); eq(JSON.stringify(W), was, 'a refused tick leaves nothing behind (--verify compares to the letter)'); }
    let e = A.entries(W); const sale = A.sale(W, 'p5');
    eq(e.map((x) => [x.pid, x.t, x.sal, x.ct, x.y, x.ok]), [['p2', 'C', A.sale(W, 'p2').pay, 'BID', 1, false], ['p5', 'D', sale.pay, 'BID', sale.term, false]], 'each sale: team, salary after a hometown discount, BID, years');
    no(go(W, T0 + 2 * H, 'D', { type: 'cm.entered', pids: ['p5'] }), 'ticking is the commissioner\'s', /Only the commissioner/);
    const n0 = W.log.length;
    must(go(W, T0 + 2 * H, null, { type: 'cm.entered', pids: ['p5', 'p2', 'nobody', '__proto__'] }, true), 'both ticked (unknown ids ignored)');
    ok(A.entries(W).every((x) => x.ok) && W.log.length === n0 && A.view(W, null).ent.p5, 'ticks reach every page and stay out of the public history');
    no(go(W, T0 + 2 * H, null, { type: 'cm.entered', pids: ['p5'] }, true), 'ticked twice', /Nothing changed/);
    must(go(W, T0 + 2 * H, null, { type: 'cm.entered', pids: ['p2'], on: 0 }, true), 'one unticked');
    must(go(W, T0 + 2 * H, null, { type: 'cm.fixsale', lot: sale.id, amt: 520 }, true), 'the ticked sale is corrected');
    e = A.entries(W); ok(!e.find((x) => x.pid === 'p5').ok && e.length === 2, 'a sale corrected after it was entered is to be entered again');
    no(go(W, T0 + 2 * H, null, { type: 'cm.entered', pids: 'p5' }, true), 'a list, not a word', /Pick the contracts/);
    const x5 = e.find((x) => x.pid === 'p5');
    no(go(W, T0 + 2 * H, null, { type: 'cm.entered', pids: ['p5'], sigs: ['D|500|BID|3|1'] }, true), 'a page still showing the old price can\'t tick the corrected contract', /just changed/);
    must(go(W, T0 + 2 * H, null, { type: 'cm.entered', pids: ['p5'], sigs: [x5.sig] }, true), 'the contract as it is now is ticked');
    must(go(W, T0 + 3 * H, null, { type: 'cm.unsell', lot: A.sale(W, 'p5').id }, true), 'the ticked sale is given back');
    must(go(W, T0 + 3 * H, null, { type: 'cm.assign', pid: 'p5', team: 'D', amt: 520 }, true), 'and made again on the same terms');
    ok(!A.entries(W).find((x) => x.pid === 'p5').ok, 'the same terms sold again are a new contract to enter');
    eq([A.entryDiff(x5, null), A.entryDiff(x5, { t: 'C', sal: x5.sal, ct: 'BID' }), A.entryDiff(x5, { t: 'D', sal: 100, ct: 'FA' }), A.entryDiff(x5, { t: 'D', sal: x5.sal, ct: 'BID' })], ['not on a roster yet', 'on C', 'salary $1.0M, contract FA', ''], 'compared with Fantrax: missing, wrong team, wrong salary and contract, right');
    eq(A.audit(W), [], 'the sums still add up');
  })();
  go(S, T0 + 2 * H, 'D', { type: 'nominate', pid: 'p3', amt: 120 });
  A.tick(S, T0 + 4 * H);
  const d3 = A.sale(S, 'p3'), tokD = S.tok.D;
  must(go(S, T0 + 4 * H, null, { type: 'cm.unsell', lot: d3.id, how: 'reopen' }, true), 'sale reopened');
  eq(S.tok.D, tokD - 1, 'the nomination the sale gave D back is taken back while he is up again');
  const R = lotFor(S, 'p3');
  eq([R.by, R.bid, R.ends], ['D', 120, T0 + 4 * H + 600e3], 'reopened at the same bid with the extension on the clock');
  // assign: over the limit needs force
  no(go(S, T0 + 4 * H, null, { type: 'cm.assign', pid: 'p4', team: 'A', amt: 9999 }, true), 'assign over the max refused', /over A.*max bid|to do it anyway/);
  (function () {   // out of the pool, sold all the same, given back: the pages have to hear he's in it again
    const W = mk(), cm = (a) => must(go(W, T0, null, a, true), 'out, sold, back: ' + a.type); cm({ type: 'cm.start' }); cm({ type: 'cm.pool', pid: 'p4', remove: true }); const pv = W.pv;
    cm({ type: 'cm.assign', pid: 'p4', team: 'A', amt: 250 }); cm({ type: 'cm.unsell', lot: A.sale(W, 'p4').id, how: 'pool' }); ok(A.available(W, 'p4') && W.pv > pv, 'out, sold, back: he can be put up, and the pool has a new number');
  })();
  must(go(S, T0 + 4 * H, null, { type: 'cm.assign', pid: 'p4', team: 'A', amt: 250, why: 'phoned in' }, true), 'assign p4 to A at $2.5M');
  eq([A.sale(S, 'p4').by, A.sale(S, 'p4').term], ['A', 1], 'p4 is A\'s on a 1-year band');
  no(go(S, T0 + 4 * H, null, { type: 'cm.assign', pid: 'p6', team: 'A', amt: 1e308, force: true }, true), 'a price past any sum', /too high/);
  {
    // nominations go to the winner: a reopened sale takes back the one its close gave; one the commissioner entered gave none
    const W = mk({ settings: { openSecs: 3600, extSecs: 600, nomPerTeam: 2, tokenTo: 'winner' } });
    go(W, T0, null, { type: 'cm.start' }, true);
    must(go(W, T0, null, { type: 'cm.assign', pid: 'p4', team: 'A', amt: 250 }, true), 'winner tokens: a sale entered for A');
    const a0 = W.tok.A;
    must(go(W, T0 + M, null, { type: 'cm.unsell', lot: A.sale(W, 'p4').id, how: 'reopen' }, true), '...reopened');
    eq(W.tok.A, a0, '...takes no nomination from A (the entered sale gave none)');
    A.tick(W, T0 + H);
    eq([A.sale(W, 'p4') && A.sale(W, 'p4').by, W.tok.A], ['A', a0], '...and closing again gives none (nobody nominated it)');
    go(W, T0 + H, 'B', { type: 'nominate', pid: 'p5', amt: 100 });
    must(go(W, T0 + H + M, 'C', { type: 'bid', lot: lotFor(W, 'p5').id, amt: 150 }), 'C outbids B on p5');
    A.tick(W, T0 + 3 * H);
    const c0 = W.tok.C, b0 = W.tok.B;
    eq(A.sale(W, 'p5').tok, 'C', 'p5\'s close gave the winner C a nomination');
    must(go(W, T0 + 3 * H, null, { type: 'cm.unsell', lot: A.sale(W, 'p5').id, how: 'reopen' }, true), 'p5 reopened');
    eq([W.tok.C, W.tok.B], [c0 - 1, b0], '...C\'s nomination taken back, B\'s untouched');
    A.tick(W, T0 + 5 * H);
    eq(W.tok.C, c0, '...and given back when it closes again');
    must(go(W, T0 + 5 * H, null, { type: 'cm.fixsale', lot: A.sale(W, 'p5').id, team: 'D', amt: 150 }, true), 'winner tokens: the sale was D\'s');
    eq([W.tok.C, W.tok.D, W.tok.B], [c0 - 1, 3, b0], '...so the nomination it gave is D\'s too');
  }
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
  no(go(S, T0 + 5 * H, null, { type: 'cm.end' }, true), 'can\'t end with players still up', /still up/);
  A.tick(S, T0 + 9 * H);
  must(go(S, T0 + 9 * H, null, { type: 'cm.end' }, true), 'auction ended');
  no(go(S, T0 + 9 * H, 'A', { type: 'nominate', pid: 'p6', amt: 100 }), 'nothing after the end', /over/);
  must(go(S, T0 + 9 * H, 'A', { type: 'chat', text: 'gg' }), 'chat still works');
  must(go(S, T0 + 9 * H, null, { type: 'cm.settings', patch: { name: 'Renamed' } }, true), 'settings still editable');
  const csv = A.resultsCsv(S);
  ok(/^Sale,Player/.test(csv) && csv.split('\n').length === 2 + S.done.filter((d) => !d.ret && !d.void).length, 'results CSV has a row per sale');
  ok(/Late Signing|Player 4/.test(csv), 'CSV names the players');
  ok(A.historyCsv(S).split('\n').length > 10, 'history CSV');
  // cells: a line break of any kind stays inside its cell; a copy's cell that starts with a quote is quoted, or a sheet reads on to the next one
  eq([A.toCsv([['a\rb', 'c\nd', '=1', 'x "y"', 5]]), A.toTsv([['"Big" Joe', 'x "y"', 'a\tb\r\nc', '-1', '+1 x', 5]])], ['"a\rb","c\nd",\'=1,"x ""y""",5\n', '"""Big"" Joe"\tx "y"\ta b c\t-1\t\'+1 x\t5\n'], 'cells of a file and of a copy');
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
  { const X = JSON.parse(JSON.stringify(S)); must(go(X, T0 + 200500, 'A', { type: 'nominate', pid: Object.keys(X.pool).find((p) => A.available(X, p)), amt: 100 }), 'A fills the board'); A.tick(X, T0 + 200600);
    const w = X.turn.ends; must(go(X, T0 + 200700, null, { type: 'cm.settings', patch: { maxLots: 0 } }, true), 'the board limit comes off'); A.tick(X, T0 + 200800);
    eq([w, X.turn.ends], [0, T0 + 260800], 'the turn that waited for a full board gets its minute when the limit comes off, not only when a lot closes'); }
  no(go(S, T0 + 201e3, null, { type: 'cm.turn', team: 'C' }, true), 'C has no open spot (he won p1): the commissioner is told instead of the turn slipping past him', /Team C can't nominate: no open roster spots/);
  eq(S.order[S.turn.i], 'A', 'A keeps his turn');
  must(go(S, T0 + 202e3, null, { type: 'cm.turn', team: 'B' }, true), 'the commissioner hands the turn to B');
  // nobody has room, then someone does again: turns go on after the last team that had one, not from the top of the order
  ['A', 'B', 'D'].forEach((t) => must(go(S, T0 + 203e3, null, { type: 'cm.team', team: t, spots: 0, force: true }, true), t + ' has no spots'));
  A.tick(S, T0 + 204e3); ok(S.turn === null, 'nobody can nominate: nobody is on the clock');
  const last = S.lastT; ['A', 'B', 'D'].forEach((t) => must(go(S, T0 + 205e3, null, { type: 'cm.team', team: t, spots: 5 }, true), t + ' has room again'));
  A.tick(S, T0 + 206e3); ok(S.turn && S.order[S.turn.i] === { A: 'B', B: 'D', D: 'A' }[last], 'turns go on by themselves, with the team after ' + last);
})();

// ------------------------------------------------------------------ bid rules set before the start: steps, units, the top bid, the lock
(function () {
  const d = A.defaults();
  ok(!!A.cleanSettings({ unit: 10, step: 25 }, d).err, 'rules: a step that is not a whole number of units is refused');
  ok(!!A.cleanSettings({ stepTiers: [[1000, 50], [500, 20]] }, d).err, 'rules: bigger steps out of order are refused');
  ok(!!A.cleanSettings({ maxBid: 50 }, d).err, 'rules: a top bid under the minimum bid is refused');
  ok(!!A.cleanSettings({ futureCap: 'maybe' }, d).err, 'rules: unknown future-cap rule refused');
  ok(!!A.cleanSettings({ caps: [11350, -5] }, d).err, 'rules: a negative cap is refused');
  eq(A.cleanSettings({ stepTiers: [[500, 20], [1000, 50]], unit: 10 }, d).set.stepTiers, [[500, 20], [1000, 50]], 'rules: bigger steps kept');
  const set = A.cleanSettings({ step: 10, stepTiers: [[500, 20], [1000, 50]] }, d).set;
  eq([A.stepAt(set, 100), A.stepAt(set, 499), A.stepAt(set, 500), A.stepAt(set, 999), A.stepAt(set, 1000), A.stepAt(set, 3000)], [10, 10, 20, 20, 50, 50], 'rules: the step at each price');

  let S = mk({ settings: { unit: 10, step: 10, stepTiers: [[500, 20], [1000, 50]] } });
  must(go(S, T0, null, { type: 'cm.start' }, 1), 'tiers: start');
  no(go(S, T0 + 1, 'A', { type: 'nominate', pid: 'p1', amt: 105 }), 'units: an opening bid off the unit is refused', /whole steps of \$0\.1M/);
  must(go(S, T0 + 1, 'A', { type: 'nominate', pid: 'p1', amt: 480 }), 'tiers: nominate at $4.8M');
  let L = lotFor(S, 'p1');
  no(go(S, T0 + 2, 'B', { type: 'bid', lot: L.id, amt: 485 }), 'units: a bid off the unit is refused', /whole steps|at least/);
  must(go(S, T0 + 2, 'B', { type: 'bid', lot: L.id, amt: 490 }), 'tiers: under $5.0M the step is $0.1M');
  must(go(S, T0 + 3, 'C', { type: 'bid', lot: L.id, amt: 500 }), 'tiers: $5.0M');
  no(go(S, T0 + 4, 'A', { type: 'bid', lot: L.id, amt: 510 }), 'tiers: from $5.0M a $0.1M raise is too small', /at least \$5\.2M/);
  must(go(S, T0 + 4, 'A', { type: 'bid', lot: L.id, amt: 520 }), 'tiers: from $5.0M the step is $0.2M');
  no(go(S, T0 + 5, 'B', { type: 'max', pid: 'p1', amt: 555 }), 'units: a max off the unit is refused', /whole steps/);
  // proxy: B's max $9.0M against C's $7.0M: B leads at $7.0M + the $0.2M step there
  must(go(S, T0 + 5, 'C', { type: 'max', pid: 'p1', amt: 700 }), 'tiers: C max $7.0M');
  must(go(S, T0 + 6, 'B', { type: 'max', pid: 'p1', amt: 900 }), 'tiers: B max $9.0M');
  L = lotFor(S, 'p1'); eq([L.by, L.bid], ['B', 720], 'tiers: the proxy bids one tier step over the next best');
  must(go(S, T0 + 7, 'D', { type: 'max', pid: 'p1', amt: 1500 }), 'tiers: D max $15.0M');
  L = lotFor(S, 'p1'); eq([L.by, L.bid], ['D', 920], 'tiers: over $9.0M with a $0.2M step');
  must(go(S, T0 + 8, 'B', { type: 'max', pid: 'p1', amt: 1200 }), 'tiers: B raises its max to $12.0M');
  L = lotFor(S, 'p1'); eq([L.by, L.bid], ['D', 1250], 'tiers: from $10.0M the step is $0.5M');
  ok(A.audit(S).length === 0, 'tiers: sums ' + A.audit(S).join('; '));

  // the most anyone can bid on one player
  S = mk({ settings: { maxBid: 1500 } });
  must(go(S, T0, null, { type: 'cm.start' }, 1), 'top bid: start');
  eq(A.capFor(S, 'A', 'p2'), 1500, 'top bid: a $20.0M budget can bid at most $15.0M on one player');
  eq(A.capInfo(S, 'A', 'p2').why, 'max', 'top bid: says why');
  must(go(S, T0 + 1, 'A', { type: 'nominate', pid: 'p2', amt: 100 }), 'top bid: nominate');
  no(go(S, T0 + 2, 'B', { type: 'bid', lot: lotFor(S, 'p2').id, amt: 1510 }), 'top bid: over it is refused', /most anyone can bid on one player is \$15\.0M/);
  no(go(S, T0 + 3, 'B', { type: 'max', pid: 'p2', amt: 1800 }), 'top bid: a max over it is refused', /most anyone can bid on one player is \$15\.0M/);
  no(go(S, T0 + 3, 'B', { type: 'bid', lot: lotFor(S, 'p2').id, amt: 200, max: 1800 }), 'top bid: a bid with a max over it is refused', /most anyone can bid/);
  no(go(S, T0 + 3, 'D', { type: 'nominate', pid: 'p3', amt: 100, max: 1600 }), 'top bid: a nomination with a max over it is refused', /most anyone can bid/);
  must(go(S, T0 + 3, 'B', { type: 'max', pid: 'p2', amt: 1500 }), 'top bid: a max at the top bid stands');
  must(go(S, T0 + 4, 'C', { type: 'max', pid: 'p2', amt: 1500 }), 'top bid: C too');
  eq(lotFor(S, 'p2').bid, 1500, 'top bid: the proxy stops at the top bid (the earlier max leads)');
  eq(lotFor(S, 'p2').by, 'B', 'top bid: equal at the top, the earlier max leads');

  // locked rules
  S = mk({ settings: { lockRules: true } });
  must(go(S, T0, null, { type: 'cm.settings', patch: { minBid: 120 } }, 1), 'lock: before the start the rules change freely');
  must(go(S, T0, null, { type: 'cm.start' }, 1), 'lock: start');
  no(go(S, T0 + 1, null, { type: 'cm.settings', patch: { minBid: 150 } }, 1), 'lock: after the start a rule change is refused', /locked/);
  no(go(S, T0 + 1, null, { type: 'cm.settings', patch: { futureCap: 'block' } }, 1), 'lock: ... in words that read right for every rule', /to change this \(a later season over the cap\)$/);
  must(go(S, T0 + 1, null, { type: 'cm.settings', patch: { name: 'Renamed' } }, 1), 'lock: the name can still change');
  must(go(S, T0 + 2, null, { type: 'cm.settings', patch: { minBid: 150 }, force: true }, 1), 'lock: "anyway" changes it');
  ok(/rules were locked/.test(S.log[S.log.length - 1].x), 'lock: the history says it was changed after the start');
})();

// ------------------------------------------------------------------ the cap: budgets from the cap number, later seasons
(function () {
  const capTeams = (com, adj) => ['A', 'B', 'C', 'D'].map((t, i) => ({ t, name: 'Team ' + t, budget: 0, spots: 5, cap: { com: com(i), adj: adj ? adj(i) : [], sheet: [{ n: 'Signed ' + t, pos: 'C', ct: 'BID', c: com(i) }] } }));
  const pool = []; for (let i = 1; i <= 20; i++) pool.push({ id: 'p' + i, n: 'Player ' + i, pos: 'F', age: 25 + (i % 8), nhl: 'TOR', htd: i === 3 ? 'A' : undefined });
  const mkc = (settings, com, adj) => A.create({ id: 'cap', settings: Object.assign({ sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' }, caps: [2000, 2200, 2400] }, settings || {}), teams: capTeams(com, adj), pool }, T0);
  // A: $10.0M committed next season, $19.0M the one after; trades gave it $1.0M of room
  let S = mkc({}, (i) => i === 0 ? [1000, 1900, 300] : [500, 500, 500], (i) => i === 0 ? [100, 0, 0] : []);
  eq(S.teams.map((x) => x.budget), [1100, 1500, 1500, 1500], 'cap: budget = cap + adjustments - committed');
  eq(A.seasonRoom(S, 'A', 1), 300, 'cap: room in the second season (cap $22.0M - $19.0M)');
  ok(A.audit(S).length === 0, 'cap: sums ' + A.audit(S).join('; '));
  must(go(S, T0, null, { type: 'cm.start' }, 1), 'cap: start');
  // warn (the default): a 2-year deal over next-next season's room is taken, and futureShort says by how much
  eq(A.term(S, 450), 3, 'cap: $4.5M is a 3-year deal');
  const sh = A.futureShort(S, 'A', 'p1', 450);
  eq(sh.map((x) => [x.season, x.room, x.over]), [['2028-29', 300, 150]], 'cap: a $4.5M 3-year deal runs $1.5M over 2028-29 (2029-30 has room)');
  must(go(S, T0 + 1, 'A', { type: 'nominate', pid: 'p1', amt: 450 }), 'cap warn: the bid is taken (warned on the page)');
  eq(A.seasonRoom(S, 'A', 1), -150, 'cap: the lead counts against later seasons');
  eq(A.room(S, 'A').money, 650, 'cap: and against the first season');
  // the commissioner moves the cap: every budget follows; lowering it under what a team already has needs "anyway"
  must(go(S, T0 + 2, null, { type: 'cm.settings', patch: { caps: [2100, 2200, 2400] } }, 1), 'cap: a higher cap');
  eq(S.teams.map((x) => x.budget), [1200, 1600, 1600, 1600], 'cap: budgets follow the cap');
  no(go(S, T0 + 3, null, { type: 'cm.settings', patch: { caps: [1300, 2200, 2400] } }, 1), 'cap: a cap that puts a team under what it leads is refused', /Team A/);
  eq(S.teams[0].budget, 1200, 'cap: a refused cap change leaves the budgets alone');
  must(go(S, T0 + 4, null, { type: 'cm.team', team: 'B', budget: 1800 }, 1), 'cap: a budget change on a team with a cap sheet');
  eq([S.teams[1].budget, S.teams[1].cap.adj[0]], [1800, 200], 'cap: it becomes a $2.0M adjustment to the first season');
  must(go(S, T0 + 5, null, { type: 'cm.team', team: 'C', cap: { com: [800, 500, 500] } }, 1), 'cap: the commissioner edits committed salaries');
  eq(S.teams[2].budget, 1300, 'cap: the budget follows the cap sheet');
  ok(S.teams[2].cap.sheet && S.teams[2].cap.sheet.length === 1, 'cap: the player list stays');
  ok(A.audit(S).length === 0, 'cap: sums after the changes ' + A.audit(S).join('; '));
  const v = A.view(S, 'B');
  ok(v.teams[0].cap && v.teams[0].cap.com[1] === 1900 && v.teams[0].cap.sheet[0].n === 'Signed A', 'cap: every team sees every cap sheet');
  const F = A.fromView(v, S.pool);
  eq(['A', 'B', 'C', 'D'].map((t) => A.capFor(F, t, 'p5')), ['A', 'B', 'C', 'D'].map((t) => A.capFor(S, t, 'p5')), 'cap: the page works out the same max bids from the view');

  // block: later seasons over the cap are refused
  S = mkc({ futureCap: 'block' }, (i) => i === 0 ? [1000, 1900, 300] : [500, 500, 500]);
  must(go(S, T0, null, { type: 'cm.start' }, 1), 'block: start');
  // A has $10.0M now but only $3.0M in 2028-29: a 1-year deal (to $2.9M) is fine, $3.0M+ runs into 2028-29 at $3.0M+
  eq(A.capFor(S, 'A', 'p1'), 300, 'block: A can bid $3.0M (2 years, $3.0M fits 2028-29 exactly)');
  eq(A.capInfo(S, 'A', 'p1').why, 'future', 'block: says a later season is the limit');
  no(go(S, T0 + 1, 'A', { type: 'nominate', pid: 'p1', amt: 310 }), 'block: $3.1M is refused', /2028-29/);
  must(go(S, T0 + 1, 'A', { type: 'nominate', pid: 'p1', amt: 300 }), 'block: $3.0M is taken');
  eq(A.capFor(S, 'A', 'p2'), 299, 'block: with that lead, only 1-year deals fit (under $3.0M)');
  // the hometown team can bid more (it pays 90%): p3's discount is A's
  must(go(S, T0 + 2, null, { type: 'cm.void', lot: lotFor(S, 'p1').id }, 1), 'block: lot taken down');
  eq([A.capFor(S, 'A', 'p3'), A.payFor(S, 'A', 'p3', 333)], [333, 300], 'block: on its hometown player A can bid $3.33M (pays $3.0M)');
  // undo can't put a team back over a later season's cap
  S = mkc({ futureCap: 'block' }, (i) => i === 0 ? [1000, 1700, 300] : [500, 500, 500]);
  must(go(S, T0, null, { type: 'cm.start' }, 1), 'block undo: start');
  must(go(S, T0 + 1, 'A', { type: 'nominate', pid: 'p1', amt: 450 }), 'block undo: A $4.5M (3 years) on p1');
  must(go(S, T0 + 2, 'B', { type: 'bid', lot: lotFor(S, 'p1').id, amt: 460 }), 'block undo: B outbids');
  must(go(S, T0 + 3, 'A', { type: 'nominate', pid: 'p2', amt: 450 }), 'block undo: A uses that room on p2');
  no(go(S, T0 + 4, null, { type: 'cm.undo', lot: lotFor(S, 'p1').id }, 1), 'block undo: undoing B\'s bid would put A over 2028-29', /later seasons/);
  ok(A.audit(S).length === 0, 'block undo: sums ' + A.audit(S).join('; '));
})();

// ------------------------------------------------------------------ results: who won whom, for how much, for how long
(function () {
  const S = mk({ htd: { 4: 'C' }, settings: { firstSeason: '2027-28' } });
  S.pool.p4.age = 26; S.pool.p4.pos = 'D'; S.pool.p5.pos = 'G';
  must(go(S, T0, null, { type: 'cm.start' }, 1), 'results: start');
  must(go(S, T0 + 1, 'A', { type: 'nominate', pid: 'p4', amt: 500 }), 'results: p4 at $5.0M');
  must(go(S, T0 + 2, 'C', { type: 'bid', lot: lotFor(S, 'p4').id, amt: 520 }), 'results: C (hometown) $5.2M');
  must(go(S, T0 + 3, 'B', { type: 'nominate', pid: 'p5', amt: 150 }), 'results: p5 at $1.5M');
  A.tick(S, T0 + 3 * 86400e3);
  const R = A.results(S);
  eq(R.map((r) => [r.n, r.t, r.bid, r.pay, r.term, r.last, r.htd]), [['Player 4', 'C', 520, 468, 3, '2029-30', true], ['Player 5', 'B', 150, 150, 1, '2027-28', false]], 'results: winner, bid, pay after the discount, years, last season');
  const C = A.contractRows(S);
  eq(C[0].slice(0, 11), ['Player', 'Team', 'Position', 'GM', 'Age', 'Salary', 'Contract', 'Contract Signed', 'Term Length', '28 Offseason Action Required', '2027-28'], 'results: the contract sheet\'s columns');
  eq(C[1], ['Player 4', 'TOR', 'D', 'C', 26, 4680000, 'BID', 2027, 3, '', 4.68, 4.68, 4.68, '', '', ''], 'results: a contract sheet row (salary in dollars, one column per season)');
  // laid out like the league's 2026-27 sheet: seasons from 2025-26 to 2032-33, RFA or UFA after the deal
  const C2 = A.contractRows(S, { from: '2025-26', to: '2032-33', after: (r) => (r.age == null ? '' : r.age < 25 ? 'RFA' : 'UFA | BID') });
  eq(C2[0].slice(9), ['28 Offseason Action Required', '2025-26', '2026-27', '2027-28', '2028-29', '2029-30', '2030-31', '2031-32', '2032-33'], 'results: the sheet\'s season columns from 2025-26');
  eq(C2[1].slice(9), ['', '', '', 4.68, 4.68, 4.68, 'UFA | BID', '', ''], 'results: blank before the deal, the salary for its years, then what he is after it');
  eq(C2[2].slice(10), ['', '', 1.5, '', '', '', '', ''], 'results: no status after when after() gives none');
  eq(C[2].slice(2, 4), ['G', 'B'], 'results: goalie and team code');
  ok(/^Sale,Player/.test(A.resultsCsv(S)) && A.resultsCsv(S).trim().split('\n').length === 3, 'results: CSV has a header and the 2 sales');
  ok(A.toTsv([['a\tb', 'c\nd']]) === 'a b\tc d\n', 'results: tabs and line breaks in a cell become spaces for pasting');
})();

// ------------------------------------------------------------------ contract calls before the auction opens
function mkCalls(o) {
  o = o || {};
  const teams = ['A', 'B', 'C'].map((t, i) => ({ t, name: 'Team ' + t, budget: 0, spots: 5, cap: { com: i ? [500, 500, 500] : [1040, 900, 800], adj: i === 1 ? [50, 0, 0] : [], dead: [0, 0, 0],
    sheet: i ? [{ n: 'Signed ' + t, c: [500, 500, 500] }] : [{ n: 'Signed A', c: [500, 500, 500] }, { id: 'r1', n: 'Rae RFA', pos: 'D', ct: 'RFA 2yr', c: [540, 400, 300], est: 1 }] } }));
  const pool = [{ id: 'p1', n: 'Player 1', pos: 'F', v: 300 }, { id: 'p2', n: 'Player 2', pos: 'F', v: 200 }, { id: 'e1', n: 'Émile Élan', pos: 'C', nhl: 'MTL', v: 150, htd: 'A', from: 'A' }];
  const calls = [
    { id: 'r1', t: 'A', n: 'Rae RFA', pos: 'D', nhl: 'DET', age: 23, v: 600, htd: 'A', kind: 'rfa', sal: 360, opts: [[1, 460], [2, 540], [3, 740], [6, 1130]], proj: 2, base: { c: [540, 400, 300], sp: 1 } },
    { id: 'e1', t: 'A', n: 'Émile Élan', pos: 'C', nhl: 'MTL', age: 22, v: 150, htd: 'A', kind: 'elc', sal: 150, opts: [[1, 175], [2, 250], [3, 400]], proj: 0, base: { c: [0, 0, 0], sp: 0 } },
    { id: 'g1', t: 'B', n: 'Gus Grad', pos: 'G', nhl: 'SJS', age: 21, v: 220, kind: 'grad', sal: 0, opts: [[1, 150], [2, 150]], proj: 2, base: { c: [0, 0, 0], sp: 0 } }
  ];
  return A.create(Object.assign({ id: 'calls', asof: '2027-06-20', settings: Object.assign({ caps: [2000, 2100, 2200], sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } }, o.settings || {}), teams, pool, calls }, o.setup || {}), T0);
}
(function () {
  let S = mkCalls();
  eq(S.teams.map((x) => [x.budget, x.spots]), [[960, 5], [1550, 5], [1500, 5]], 'calls: going in, HQ\'s projections count');
  ok(A.available(S, 'e1') && !A.available(S, 'r1') && S.asof === '2027-06-20', 'calls: a player projected let go starts in the pool');
  eq(A.callsOpen(S).length, 3, 'calls: three to make');
  // a team's own call: cap sheet, budget, spots and the pool follow
  must(go(S, T0 + 1, 'A', { type: 'call', pid: 'r1', y: 3 }), 'calls: A keeps his RFA for 3 years');
  eq([S.teams[0].budget, S.teams[0].spots, S.teams[0].cap.com], [760, 5, [1240, 1240, 1240]], 'calls: his real price replaces the projection, for its 3 seasons');
  eq(S.teams[0].cap.sheet.map((r) => [r.n, r.ct, r.c, r.est]), [['Rae RFA', 'RFA1', [740, 740, 740], undefined], ['Signed A', undefined, [500, 500, 500], undefined]], 'calls: the cap sheet has his new deal, biggest first');
  must(go(S, T0 + 2, 'A', { type: 'call', pid: 'r1', y: 0 }), 'calls: A lets him go instead');
  eq([S.teams[0].budget, S.teams[0].spots, S.teams[0].cap.com, S.teams[0].cap.sheet.length], [1500, 6, [500, 500, 500], 1], 'calls: his money and spot come back');
  ok(A.available(S, 'r1') && S.pool.r1.htd === 'A' && S.pool.r1.from === 'A' && S.pool.r1.v === 600, 'calls: he goes into the pool with his hometown team');
  must(go(S, T0 + 3, 'B', { type: 'max', pid: 'r1', amt: 800 }), 'calls: B sets a max on him');
  must(go(S, T0 + 4, 'A', { type: 'call', pid: 'r1', y: null }), 'calls: A takes the call back');
  eq([S.teams[0].budget, S.teams[0].spots, S.teams[0].cap.com, S.teams[0].cap.sheet[0]], [960, 5, [1040, 900, 800], { n: 'Rae RFA', c: [540, 400, 300], pos: 'D', ct: 'RFA 2yr', est: 1, id: 'r1' }], 'calls: back to HQ\'s projection, exactly');
  ok(!S.pool.r1 && !S.maxes.B.r1, 'calls: out of the pool again, and maxes on him with him');
  must(go(S, T0 + 5, 'A', { type: 'call', pid: 'e1', y: 2 }), 'calls: A keeps a player HQ projected let go');
  eq([S.teams[0].budget, S.teams[0].spots, !!S.pool.e1], [710, 4, false], 'calls: he costs his price and a spot, and leaves the pool');
  no(go(S, T0 + 6, 'A', { type: 'call', pid: 'e1', y: 2 }), 'calls: the same call again', /Nothing changed/);
  no(go(S, T0 + 6, 'A', { type: 'call', pid: 'r1', y: 4 }), 'calls: a length the rules don\'t price', /lengths the rules price/);
  no(go(S, T0 + 6, 'B', { type: 'call', pid: 'r1', y: 1 }), 'calls: another team\'s player', /Team A's call/);
  no(go(S, T0 + 6, 'A', { type: 'call', pid: 'p1', y: 1 }), 'calls: a player with no call', /no contract call/);
  no(go(S, T0 + 6, 'A', { type: 'call', pid: 'r1', y: -1 }), 'calls: an RFA can\'t "not graduate"', /lengths/);
  no(go(S, T0 + 6, 'A', { type: 'cm.call', pid: 'r1', y: 1 }), 'calls: a manager can\'t use the commissioner\'s', /Only the commissioner/);
  // what a team sees: every call, no working parts
  const v = A.view(S, 'B');
  eq([v.calls.length, v.calls[0].base, v.calls[0].row, v.calls[1].pick, v.calls[1].now.c], [3, undefined, undefined, 2, [250, 250]], 'calls: in every team\'s view, with what each one costs now');
  ok(v.teams[0].hq === undefined, 'calls: HQ\'s baseline isn\'t in the view');
  // the commissioner's: a salary of his own, a prospect who didn't graduate, a batch from a sheet
  must(go(S, T0 + 7, null, { type: 'cm.call', pid: 'g1', y: -1 }, 1), 'calls: the commissioner says a prospect didn\'t graduate');
  eq([S.teams[1].budget, S.teams[1].spots, !!S.pool.g1], [1550, 5, false], 'calls: he costs nothing and isn\'t in the pool');
  must(go(S, T0 + 8, null, { type: 'cm.calls', picks: [{ pid: 'r1', y: 4, a: 500 }, { pid: 'e1', y: 0 }, { pid: 'g1', y: 2 }] }, 1), 'calls: a batch, one with its own salary');
  eq(S.calls.map((c) => [c.pick, c.a, c.by]), [[4, 500, 'c'], [0, undefined, 'c'], [2, 150, 'c']], 'calls: each one entered');
  eq([S.teams[0].cap.com, S.teams[0].budget, S.teams[1].budget, S.teams[1].spots], [[1000, 1000, 1000, 500], 1000, 1400, 4], 'calls: a 4-year deal runs a season past the cap sheet');
  const before = JSON.stringify(S);
  no(go(S, T0 + 9, null, { type: 'cm.calls', picks: [{ pid: 'r1', y: 0 }, { pid: 'e1', y: 5 }] }, 1), 'calls: one bad pick refuses the batch', /no price/);
  ok(JSON.stringify(S) === before, 'calls: and nothing in it was made');
  ok(A.audit(S).length === 0, 'calls: sums ' + A.audit(S).join('; '));
  eq(S.log.filter((e) => e.k === 'call').length, 8, 'calls: every one is in the history');
  ok(/let go, into the pool/.test(A.historyCsv(S)) && /Rae RFA/.test(A.historyCsv(S)), 'calls: with the player\'s name in the history file');
  const cr = A.callRows(S, { from: '2025-26', to: '2032-33', after: () => 'RFA' });
  eq(cr[1], ['Rae RFA', 'DET', 'D', 'A', 23, 5000000, 'RFA1', 2027, 4, '', '', '', 5, 5, 5, 5, 'RFA', ''], 'calls: a kept player\'s contract sheet row');
  eq([cr.length, cr[2][0], cr[2][6]], [3, 'Gus Grad', 'ELC1'], 'calls: a graduate signs an ELC1; a player let go has no row');

  // the deadline, and who makes them
  S = mkCalls({ settings: { callsBy: T0 + H } });
  must(go(S, T0 + H - 1, 'A', { type: 'call', pid: 'r1', y: 1 }), 'calls: in time');
  no(go(S, T0 + H, 'A', { type: 'call', pid: 'r1', y: 0 }), 'calls: closed at the deadline', /have closed/);
  must(go(S, T0 + H, null, { type: 'cm.call', pid: 'r1', y: 0 }, 1), 'calls: the commissioner still can');
  S = mkCalls({ settings: { callsWho: 'cm' } });
  no(go(S, T0 + 1, 'A', { type: 'call', pid: 'r1', y: 1 }), 'calls: the commissioner enters them all', /commissioner enters/);

  // the start: every call has to be made, or the league's default makes it
  S = mkCalls();
  must(go(S, T0 + 1, 'A', { type: 'call', pid: 'e1', y: 1 }), 'calls start: one made');
  no(go(S, T0 + 2, null, { type: 'cm.start' }, 1), 'calls start: two still to make', /2 contract calls aren't made yet \(Rae RFA, Gus Grad\)/);
  must(go(S, T0 + 2, null, { type: 'cm.start', force: 1 }, 1), 'calls start: anyway');
  eq(S.calls.map((c) => [c.pick, c.a, c.by]), [[2, 540, 'd'], [1, 175, 't'], [2, 150, 'd']], 'calls start: the others follow HQ\'s projection, marked');
  eq(S.teams[0].cap.com, [1215, 1040, 500], 'calls start: a projected call costs its own deal, not the projection after it');
  no(go(S, T0 + 3, 'A', { type: 'call', pid: 'r1', y: 0 }), 'calls start: closed to managers', /closed when the auction opened/);
  no(go(S, T0 + 3, null, { type: 'cm.call', pid: 'r1', y: null }, 1), 'calls start: no undeciding', /kept or let go/);
  S = mkCalls({ settings: { callsDef: 'pool', startAt: T0 + H } });
  A.tick(S, T0 + H);
  eq([S.status, S.calls.map((c) => c.pick), !!S.pool.r1, !!S.pool.g1], ['live', [0, 0, 0], true, true], 'calls start: on schedule, with "let go" as the default');
  ok(A.audit(S).length === 0, 'calls start: sums ' + A.audit(S).join('; '));
  // after the start the commissioner can still fix one, but not over what the team has used, and never a player who's up
  must(go(S, T0 + H + 1, 'A', { type: 'nominate', pid: 'p1', amt: 1000 }), 'calls live: A leads at $10.0M');
  let b4 = JSON.stringify(S);
  no(go(S, T0 + H + 2, null, { type: 'cm.call', pid: 'r1', y: 3 }, 1), 'calls live: A can\'t afford him now', /over its cap or roster/);
  ok(JSON.stringify(S) === b4, 'calls live: the refusal touched nothing');
  must(go(S, T0 + H + 3, null, { type: 'cm.call', pid: 'r1', y: 1 }, 1), 'calls live: one year at $4.6M fits');
  must(go(S, T0 + H + 4, 'B', { type: 'nominate', pid: 'e1', amt: 100 }), 'calls live: e1 is up');
  no(go(S, T0 + H + 5, null, { type: 'cm.call', pid: 'e1', y: 1 }, 1), 'calls live: a player up for bids', /up for bids/);
  A.tick(S, T0 + 40 * 86400e3);
  no(go(S, T0 + 40 * 86400e3, null, { type: 'cm.call', pid: 'e1', y: 1 }, 1), 'calls live: a player sold', /already sold/);

  // setups that don't add up
  const bad = (f, re, m) => { let e = ''; try { const c = JSON.parse(JSON.stringify({ calls: [{ id: 'z1', t: 'A', n: 'Zed', kind: 'rfa', opts: [[1, 200]], proj: 0, base: { c: [], sp: 0 } }] })); f(c.calls[0], c); mkCalls({ setup: c }); } catch (x) { e = x.message; } ok(re.test(e), 'calls setup: ' + m + ' (got "' + e + '")'); };
  bad((c) => { c.t = 'Z'; }, /no such team/, 'unknown team'); bad((c) => { c.kind = 'x'; }, /what kind/, 'unknown kind');
  bad((c) => { c.opts = [[1.5, 200]]; }, /\[years, salary\]/, 'odd years'); bad((c, all) => { all.calls.push(c); }, /two contract calls/, 'the same player twice');
})();

// ------------------------------------------------------------------ calls from a shared sheet
(function () {
  const S = mkCalls();
  const sheet = A.callSheet(S);
  eq(sheet[1], ['Rae RFA', 'DET', 'D', 'A', 23, 3.6, 'RFA', '', '', '', 4.6, 5.4, 7.4, 'NA', 'NA', 11.3], 'sheet: a row to decide, in the league tab\'s columns');
  const cells = sheet.map((r) => r.slice()); cells[1][7] = 'Resign'; cells[1][8] = 3; cells[2][7] = 'Drop'; cells[3][7] = 'Resign'; cells[3][8] = '2 yrs';
  let r = A.readCalls(S, A.toTsv(cells));
  eq([r.picks.map((p) => [p.pid, p.y, p.a]), r.need, r.miss, r.blank], [[['r1', 3, undefined], ['e1', 0, undefined], ['g1', 2, undefined]], [], [], 0], 'sheet: filled in and pasted back');
  must(go(S, T0 + 1, null, { type: 'cm.calls', picks: r.picks }, 1), 'sheet: the paste goes in as it was read');
  // the league's own tab: no Years column, the length is highlighted (a paste can't see that), "Emile Elan" without accents
  const tab = 'Player\tTeam\tPosition\tGM\tAge (9/16/26)\tSalary\tContract\tContract Signed\tTerm Length\t27 Offseason Action Required\t2026-27\t2027-28\tDecision\t1-Yr Extension Cap\t2-Yr\n' +
    'Rae RFA\tDET\tD\tA\t23\t3600000\tBID\t2025\t2\tx\t3.6\tRFA\tResign\t4.6\t5.4\nEmile Elan\tMTL\tF\tA\t22\t1500000\tELC1\t2026\t1\tx\t1.5\tRFA\tResign 2YR\t1.75\t2.5\nSomeone Else\tNYR\tF\tB\t25\t1\tBID\t\t\tx\t1\tRFA\tDrop\t2\t3\nGus Grad\tSJS\tG\tB\t21\t0\tMNR\t\t\tx\t0\tELC1 | Drop\t\t1.5\t1.5';
  r = A.readCalls(S, tab);
  eq([r.picks.map((p) => [p.pid, p.y]), r.need.map((n) => n.pid), r.miss, r.blank], [[['e1', 2]], ['r1'], ['Someone Else'], 1], 'sheet: the league\'s tab: a Resign without its years is asked about, a stranger named, an empty row counted');
  r = A.readCalls(S, 'Rae RFA, Resign 6 yrs\nEmile Elan, let go\n"Gus Grad","sign ELC","1"');
  eq(r.picks.map((p) => [p.pid, p.y]), [['r1', 6], ['e1', 0]], 'sheet: no headings, commas');
  eq(r.need.map((n) => n.pid), ['g1'], 'sheet: a bare number away from the decision isn\'t guessed at');
  r = A.readCalls(S, 'Player,Decision,New salary\nRae RFA,Resign,$7.4M\nÉmile Élan,Resign 2,3.0\nGus Grad,Resign,1.5');
  eq(r.picks.map((p) => [p.pid, p.y, p.a, p.rule]), [['r1', 3, undefined, undefined], ['e1', 2, 300, 250]], 'sheet: the years from the salary, and a salary off the rules\' price flagged');
  eq(r.need.map((n) => n.pid), ['g1'], 'sheet: a salary two lengths share needs the years');
  // decisions in people's own words (usability test, Dec 22, 2026: "Not keeping" with a 2 beside it was read as 2 years)
  const words = { 'Not keeping': 0, 'Do not resign': 0, "don't resign": 0, 'don’t re-sign him': 0, 'dont keep': 0, declined: 0, 'No': 0, 'no, too expensive': 0, 'Not re-signing': 0, 'will not sign': 0, "won't": 0, pass: 0, Drop: 0, release: 0, UFA: 0, 'let him go': 0, Cut: 0,
    TBD: 'open', '?': 'open', '??': 'open', 'not sure': 'open', 'no decision yet': 'open', undecided: 'open', maybe: 'open', '-': 'open', 'N/A': 'open',
    Resign: 1, 're-sign': 1, 'Re sign 3': 1, Keep: 1, yes: 1, extend: 1, '3 yrs': 1, 'Not graduated': -1, "don't drop": null, 'not releasing': null, trade: null, banana: null };
  eq(Object.keys(words).filter((w) => A.readDecision(w) !== words[w]).map((w) => w + ' -> ' + A.readDecision(w)), [], 'sheet: decisions in people\'s own words');
  r = A.readCalls(S, 'Player,Decision,Years\nRae RFA,Not keeping,2\nEmile Elan,TBD,\nGus Grad,Trade him,2');
  eq([r.picks.map((p) => [p.pid, p.y, p.x]), r.need.map((n) => [n.pid, n.x]), r.blank], [[['r1', 0, 'Not keeping, 2']], [['g1', 'Trade him, 2']], 1], 'sheet: "not keeping" lets go whatever the years say, undecided counts as no decision, and what it can\'t read is asked about');
  r = A.readCalls(S, 'Rae RFA\tD\tNA\tdo not resign\nEmile Elan\tNA\tResign\t2 yrs');
  eq(r.picks.map((p) => [p.pid, p.y]), [['r1', 0], ['e1', 2]], 'sheet: the same without headings, past the NA price columns');
  // the sheet's own price columns: pointed out when they aren't this auction's, the length chosen first; rounding isn't a difference
  const heads = 'Player\tDecision\t1-Yr Extension Cap\t2-Yr\t3-Yr\t4-Yr\t5-Yr\t6-Yr\n', C1 = S.calls.find((c) => c.n === 'Rae RFA'), yr = C1.opts[1][0], own = (d) => [1, 2, 3, 4, 5, 6].map((y) => { const x = A.callPrice(C1, y); return x === undefined ? 'NA' : ((x + d) / 100).toFixed(2); }).join('\t');
  ok(!A.readCalls(S, heads + 'Rae RFA\tResign ' + yr + '\t' + own(0)).prices && !A.readCalls(S, heads + 'Rae RFA\tResign ' + yr + '\t' + own(4)).prices && !A.readCalls(S, A.toTsv(A.callSheet(S))).prices, 'sheet: its prices are this auction\'s (a cent of rounding aside): nothing to say');
  r = A.readCalls(S, heads + 'Rae RFA\tResign ' + yr + '\t' + own(50));
  eq([r.prices, r.picks[0].y, r.picks[0].a], [{ n: 1, ex: { n: 'Rae RFA', y: yr, there: A.callPrice(C1, yr) + 50, here: A.callPrice(C1, yr) } }, yr, undefined], 'sheet: dearer prices on it are pointed out, and this auction\'s is the one entered');
  eq(A.readCalls(S, '').picks.length + A.readCalls(S, 'nothing here\n\n').picks.length, 0, 'sheet: nothing in, nothing out');
})();

// ------------------------------------------------------------------ HQ's rosters brought in again before the start
(function () {
  const S = mkCalls();
  const hq = () => { const f = mkCalls(); return { teams: f.teams.map((x) => ({ t: x.t, spots: x.hq.spots, cap: { com: x.hq.com, adj: x.hq.adj, dead: [0, 0, 0], sheet: x.cap.sheet } })), pool: Object.keys(f.pool).map((k) => f.pool[k]),
    calls: f.calls.map((c) => Object.assign({}, c, { pick: undefined })) }; };
  must(go(S, T0 + 1, 'A', { type: 'call', pid: 'r1', y: 1 }), 'sync: a call made');
  must(go(S, T0 + 1, 'B', { type: 'call', pid: 'g1', y: 1 }), 'sync: and another');
  must(go(S, T0 + 2, null, { type: 'cm.team', team: 'A', budget: 1100, spots: 4 }, 1), 'sync: a budget and spots typed by the commissioner');
  must(go(S, T0 + 2, null, { type: 'cm.team', team: 'C', cap: { com: [600, 500, 500] } }, 1), 'sync: a cap sheet corrected');
  must(go(S, T0 + 2, null, { type: 'cm.pool', add: { id: 'x1', n: 'By Hand' } }, 1), 'sync: a player added by hand');
  must(go(S, T0 + 2, null, { type: 'cm.pool', pid: 'p2', remove: true }, 1), 'sync: one taken out');
  must(go(S, T0 + 2, null, { type: 'cm.pool', pid: 'p1', htd: 'C' }, 1), 'sync: a hometown team set by hand');
  must(go(S, T0 + 2, 'C', { type: 'max', pid: 'p1', amt: 400 }), 'sync: a max');
  const b4 = S.teams.map((x) => [x.budget, x.spots, x.cap.com.join()]);
  must(go(S, T0 + 3, null, Object.assign({ type: 'cm.sync' }, hq()), 1), 'sync: the same data again');
  eq(S.teams.map((x) => [x.budget, x.spots, x.cap.com.join()]), b4, 'sync: changes no team');
  eq([S.calls.map((c) => c.pick), Object.keys(S.pool).sort(), S.pool.p2.out, S.pool.p1.htd, S.maxes.C.p1.a], [[1, undefined, 1], ['e1', 'p1', 'p2', 'x1'], 1, 'C', 400], 'sync: calls, hand edits and maxes stay');
  // a real change: B's signed player goes to C, A's RFA is traded to B, a new free agent, a new cap
  const n = hq();
  n.teams[1].cap.com = [0, 0, 0]; n.teams[1].cap.sheet = []; n.teams[1].spots = 6; n.teams[2].cap.com = [1000, 1000, 1000]; n.teams[2].spots = 4;
  n.calls[0].t = 'B'; n.teams[0].cap.com = [500, 500, 500]; n.teams[0].cap.sheet = [n.teams[0].cap.sheet[0]]; n.teams[1].cap.com = [540, 400, 300]; n.pool.push({ id: 'p9', n: 'New Free Agent' });
  must(go(S, T0 + 4, null, Object.assign({ type: 'cm.sync', caps: [2050, 2100, 2200], asof: '2027-06-28' }, n), 1), 'sync: trades, a new free agent, a new cap');
  // A: cap 2050 + 370 of the commissioner's own (1100 - (2000-960... )) - 500; the call on the traded player is to be made again
  eq([A.call(S, 'r1').t, A.call(S, 'r1').pick, A.call(S, 'g1').pick, S.asof, !!S.pool.p9], ['B', undefined, 1, '2027-06-28', true], 'sync: a traded player\'s call is his new team\'s to make; others stay');
  eq(S.teams[2].cap.com, [1100, 1000, 1000], 'sync: the commissioner\'s $1.0M correction stays on top of the new cap sheet');
  eq(S.teams[1].cap.com, [690, 400, 300], 'sync: B has the traded player\'s projection and its graduate\'s 1-year ELC');
  eq([S.teams[1].budget, S.teams[1].spots, S.teams[0].spots], [2050 + 50 - 690, 5, 4], 'sync: budgets and spots follow');
  ok(/to be made again: Rae RFA/.test(S.log[S.log.length - 1].x), 'sync: the history says what has to be redone: ' + S.log[S.log.length - 1].x);
  ok(A.audit(S).length === 0, 'sync: sums ' + A.audit(S).join('; '));
  const s0 = JSON.stringify(S);
  no(go(S, T0 + 5, null, { type: 'cm.sync', teams: n.teams.slice(1), pool: [], calls: [] }, 1), 'sync: a team missing', /don't match/);
  no(go(S, T0 + 5, null, { type: 'cm.sync', teams: n.teams, pool: [{ id: '<x>', n: 'x' }], calls: [] }, 1), 'sync: a bad player', /can only use/);
  ok(JSON.stringify(S) === s0, 'sync: a refused one changes nothing');
  must(go(S, T0 + 6, null, { type: 'cm.start', force: 1 }, 1), 'sync: start');
  no(go(S, T0 + 7, null, Object.assign({ type: 'cm.sync' }, hq()), 1), 'sync: not once it\'s open', /before the auction opens/);
  // let go here and sold by hand, then HQ has him on another team: his sale would be left without a player (random auction 214383)
  const L = mkCalls(), e = L.calls.find((c) => c.id === 'e1') || L.calls[0];
  must(go(L, T0 + 1, null, { type: 'cm.call', pid: e.id, y: 0 }, 1), 'sync, sold: let go');
  must(go(L, T0 + 2, null, { type: 'cm.assign', pid: e.id, team: 'C', amt: 140 }, 1), 'sync, sold: and entered as sold');
  must(go(L, T0 + 3, null, Object.assign({ type: 'cm.sync' }, hq()), 1), 'sync, sold: HQ still has the call with the same team: fine');
  const m = hq(); m.calls.find((c) => c.id === e.id).t = e.t === 'B' ? 'A' : 'B'; m.pool = m.pool.filter((p) => p.id !== e.id);
  const s1 = JSON.stringify(L);
  no(go(L, T0 + 4, null, Object.assign({ type: 'cm.sync' }, m), 1), 'sync, sold: HQ moved him: the sale first', /already sold here.*give the sale back first/);
  ok(JSON.stringify(L) === s1, 'sync, sold: and nothing changed');
  must(go(L, T0 + 5, null, { type: 'cm.unsell', lot: L.done[L.done.length - 1].id }, 1), 'sync, sold: given back');
  must(go(L, T0 + 6, null, Object.assign({ type: 'cm.sync' }, m), 1), 'sync, sold: then it goes through');
})();

// ------------------------------------------------------------------ a new high bid adds time
(function () {
  let S = mk({ settings: { openSecs: 24 * 3600, extSecs: 2 * 3600, extMode: 'add' } });
  must(go(S, T0, null, { type: 'cm.start' }, 1), 'add: start');
  must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100, max: 500 }), 'add: up for 24 h');
  eq(lotFor(S, 'p1').ends, T0 + 24 * H, 'add: the nomination\'s own bid adds nothing');
  must(go(S, T0 + H, 'B', { type: 'bid', lot: lotFor(S, 'p1').id, amt: 200 }), 'add: B bids, A\'s max answers');
  eq([lotFor(S, 'p1').by, lotFor(S, 'p1').ends], ['A', T0 + 26 * H], 'add: one bid adds 2 hours once, max bids and all');
  must(go(S, T0 + 2 * H, 'C', { type: 'max', pid: 'p1', amt: 700 }), 'add: C takes the lead');
  eq(lotFor(S, 'p1').ends, T0 + 28 * H, 'add: 2 more hours');
  must(go(S, T0 + 3 * H, null, { type: 'cm.undo', lot: lotFor(S, 'p1').id }, 1), 'add: undone');
  eq(lotFor(S, 'p1').ends, T0 + 26 * H, 'add: with its 2 hours');
  must(go(S, T0 + 3 * H, null, { type: 'cm.settings', patch: { extMax: 24 * 3600 } }, 1), 'add: never more than 24 h on a clock');
  must(go(S, T0 + 4 * H, 'D', { type: 'bid', lot: lotFor(S, 'p1').id, amt: 600 }), 'add: D bids with 22 h left');
  eq(lotFor(S, 'p1').ends, T0 + 28 * H, 'add: 24 h left, not 24 h more');
  must(go(S, T0 + 4 * H + M, 'B', { type: 'bid', lot: lotFor(S, 'p1').id, amt: 700 }), 'add: at once again');
  eq(lotFor(S, 'p1').ends, T0 + 28 * H + M, 'add: held to 24 h');
  must(go(S, T0 + 5 * H, null, { type: 'cm.settings', patch: { extMode: 'least', extSecs: 3600 } }, 1), 'add: back to "at least"');
  must(go(S, T0 + 28 * H, 'D', { type: 'bid', lot: lotFor(S, 'p1').id, amt: 800 }), 'least: a minute before the end');
  eq(lotFor(S, 'p1').ends, T0 + 29 * H, 'least: an hour left');
  ok(!!A.cleanSettings({ extMode: 'x' }, A.defaults()).err, 'add: unknown mode refused');
  // across the overnight pause: 2 hours of clock from 11 PM Eastern is 9 AM
  S = mk({ settings: { openSecs: 11 * 3600, extSecs: 2 * 3600, extMode: 'add', sleep: { on: true, from: 0, to: 480, tz: 'America/New_York' } } });
  must(go(S, T0, null, { type: 'cm.start' }, 1), 'add overnight: start'); must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'add overnight: noon, ends 11 PM');
  must(go(S, T0 + H, 'B', { type: 'bid', lot: lotFor(S, 'p1').id, amt: 200 }), 'add overnight: a bid');
  eq(lotFor(S, 'p1').ends, T0 + 21 * H, 'add overnight: an hour tonight, one from 8 AM');
})();

// ------------------------------------------------------------------ nomination queues
(function () {
  let S = mk({ settings: { nomPerTeam: 2, maxLots: 5 } });
  must(go(S, T0, 'A', { type: 'queue', on: 'now', items: [{ pid: 'p3', amt: 150 }, { pid: 'p1' }, { pid: 'p2' }] }), 'queue: set before the start');
  eq(S.nq.A, { on: 'now', items: [{ pid: 'p3', amt: 150 }, { pid: 'p1' }, { pid: 'p2' }] }, 'queue: kept in order');
  must(go(S, T0, 'B', { type: 'queue', on: '', items: [{ pid: 'p1' }] }), 'queue: B keeps a list, not put up for it');
  must(go(S, T0, 'C', { type: 'queue', on: 'now', items: [{ pid: 'p3' }, { pid: 'p4' }] }), 'queue: C wants p3 too');
  no(go(S, T0, 'A', { type: 'queue', on: 'now', items: [{ pid: 'p1', amt: 50 }] }), 'queue: an opening bid under the minimum', /at least/);
  no(go(S, T0, 'A', { type: 'queue', on: 'now', items: [{ pid: 'nope' }] }), 'queue: a stranger', /pool/);
  eq(S.log.some((e) => e.k === 'queue'), false, 'queue: not in the history');
  eq([A.view(S, 'A').my.nq.items.length, A.view(S, 'B').my.nq.items.length, JSON.stringify(A.view(S, 'B')).indexOf('"amt":150')], [3, 1, -1], 'queue: a team sees only its own');
  eq(A.view(S, null).my, null, 'queue: the commissioner sees none');
  must(go(S, T0 + 1, null, { type: 'cm.start' }, 1), 'queue: start'); eq(S.lots.length, 0, 'queue: nothing until the clock looks');
  ok(A.tick(S, T0 + 1000), 'queue: the clock puts them up');
  eq(S.lots.map((l) => [l.nomBy, l.pid, l.bid]), [['A', 'p3', 150], ['C', 'p4', 100], ['A', 'p1', 100]], 'queue: a round at a time; a player already up is passed over');
  eq([S.tok.A, S.tok.C, S.nq.A.items.map((i) => i.pid), S.nq.C.items.map((i) => i.pid)], [0, 1, ['p2'], ['p3']], 'queue: as many as each has nominations');
  ok(!A.tick(S, T0 + 2000), 'queue: nothing more to do');
  must(go(S, T0 + 3000, null, { type: 'cm.void', lot: lotFor(S, 'p1').id }, 1), 'queue: A gets one back'); A.tick(S, T0 + 4000);
  ok(!!lotFor(S, 'p2') && lotFor(S, 'p2').q === 1, 'queue: its next one goes up');
  // changed on two devices, one of them behind: it says what it had (was), and what each changed counts
  { const q = (s) => { const [on, l] = s.split(':'); return { on, items: l ? l.split(' ').map((x) => { const [pid, amt] = x.split('@'); return amt ? { pid, amt: +amt } : { pid }; }) : [] }; }, D = mk({}), both = (there, had, mine) => { D.nq = { A: q(there) }; must(go(D, T0, 'A', Object.assign({ type: 'queue', was: q(had) }, q(mine))), 'queue, two devices: ' + mine); const x = D.nq.A; return x.on + ':' + x.items.map((i) => i.pid + (i.amt ? '@' + i.amt : '')).join(' '); };
    [[':p1 p2 p4', ':p1 p2', ':p1 p2 p3', ':p1 p2 p4 p3', 'one added on each'], [':p2', ':p1 p2', ':p2 p1', ':p2', 'one taken out there isn\'t brought back by a move here'], [':p1 p2 p3', ':p1 p2', ':p1', ':p1 p3', 'one taken out here, one added there'],
      [':p3 p1 p2', ':p1 p2 p3', ':p1 p2 p3 p4', ':p3 p1 p2 p4', 'the order is the one\'s that changed it'], [':p1 p2 p3', ':p1 p2 p3', ':p3 p1 p2', ':p3 p1 p2', 'moved here'], [':p1 p2@200', ':p1 p2', ':p1@150 p2', ':p1@150 p2@200', 'an opening bid changed on each'],
      ['now:p1', ':p1', ':p1 p2', 'now:p1 p2', 'switched on there'], ['now:p1 p2', 'now:p1', ':p1', ':p1 p2', 'switched off here'], [':p1', ':p1', ':', ':', 'cleared'], [':p1 p5', ':p1', ':', ':p5', 'cleared here, one added there']].forEach(([a, b, c, want, what]) => eq(both(a, b, c), want, 'queue, two devices: ' + what));
    no(go(D, T0, 'A', { type: 'queue', on: '', items: [], was: { on: '', items: [{ pid: '__proto__' }] } }), 'queue, two devices: a made-up name', /isn't a player/); must(go(D, T0, 'A', { type: 'queue', on: '', items: [{ pid: 'p1' }], was: { items: [null, {}, 5] } }), 'queue, two devices: rubbish in what it had'); must(go(D, T0, 'A', { type: 'queue', on: '', items: [{ pid: 'p2' }], was: 7 }), 'queue, two devices: no list at all'); eq(D.nq.A, { on: '', items: [{ pid: 'p2' }] }, 'queue, two devices: ... is the list as sent'); }
  // a pre-set max goes in with him, and one it can't open on waits
  S = mk({ budget: 600, spots: 3, settings: { nomPerTeam: 1 } });
  must(go(S, T0, 'A', { type: 'max', pid: 'p2', amt: 300 }), 'queue max: set');
  must(go(S, T0, 'A', { type: 'queue', on: 'now', items: [{ pid: 'p1', amt: 500 }, { pid: 'p2' }] }), 'queue max: p1 at $5.0M first (more than A can bid)');
  must(go(S, T0, null, { type: 'cm.start' }, 1), 'queue max: start'); A.tick(S, T0 + 1);
  eq([S.lots.map((l) => l.pid), S.maxes.A.p2.a, S.nq.A.items.map((i) => i.pid)], [['p2'], 300, ['p1']], 'queue max: the one it can afford goes up with its max; the other stays on the list');
  // turns: "now" when the turn comes, "late" when it runs out
  S = mk({ settings: { nomMode: 'turns', nomSecs: 60 } });
  must(go(S, T0, 'B', { type: 'queue', on: 'now', items: [{ pid: 'p1' }] }), 'queue turns: B at once');
  must(go(S, T0, 'C', { type: 'queue', on: 'late', items: [{ pid: 'p1' }, { pid: 'p2' }] }), 'queue turns: C if its time runs out');
  must(go(S, T0, null, { type: 'cm.start' }, 1), 'queue turns: start');
  A.tick(S, T0 + 1000); eq(S.lots.length, 0, 'queue turns: A is on the clock, no list');
  A.tick(S, T0 + 61e3); eq([S.lots.map((l) => l.nomBy + ':' + l.pid), S.order[S.turn.i]], [['B:p1'], 'C'], 'queue turns: A misses, B\'s goes up at once, C is on the clock');
  A.tick(S, T0 + 90e3); eq(S.lots.length, 1, 'queue turns: C still has time');
  A.tick(S, T0 + 122e3); eq([S.lots.map((l) => l.nomBy + ':' + l.pid), S.order[S.turn.i], S.log.filter((e) => e.k === 'miss').length], [['B:p1', 'C:p2'], 'D', 1], 'queue turns: its list goes up instead of a missed turn');
  must(go(S, T0 + 123e3, null, { type: 'cm.pause' }, 1), 'queue: paused'); must(go(S, T0 + 123e3, 'D', { type: 'queue', on: 'now', items: [{ pid: 'p5' }] }), 'queue: set while paused');
  ok(!A.tick(S, T0 + 200e3) && S.lots.length === 2, 'queue: nothing goes up while paused');
})();

// ------------------------------------------------------------------ fewer nominations per team while they are out on players
(function () {
  const S = mk({ settings: { openSecs: 600, extSecs: 60, nomPerTeam: 2 } }); must(go(S, T0, null, { type: 'cm.start' }, 1), 'fewer nominations: start');
  must(go(S, T0 + 1e3, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'fewer nominations: A nominates'); must(go(S, T0 + 2e3, 'A', { type: 'nominate', pid: 'p2', amt: 100 }), 'fewer nominations: and again');
  must(go(S, T0 + 3e3, 'B', { type: 'nominate', pid: 'p3', amt: 100 }), 'fewer nominations: B once');
  must(go(S, T0 + 4e3, null, { type: 'cm.settings', patch: { nomPerTeam: 1 } }, 1), 'fewer nominations: 2 -> 1');
  eq([S.tok.A, S.tok.B, S.tok.C, S.owe], [0, 0, 1, { A: 1 }], 'fewer nominations: B, C lose one, A owes one');
  A.tick(S, T0 + 601.5e3); eq([S.lots.length, S.tok.A], [2, 0], 'fewer nominations: A\'s first player sold settles what it owed');
  const d = S.done.find((x) => x.pid === 'p1'); eq([d.tok, d.owe], ['', 'A'], 'fewer nominations: ...and the sale says so');
  A.tick(S, T0 + 604e3); eq([S.lots.length, S.tok.A, S.tok.B, S.owe], [0, 1, 1, {}], 'fewer nominations: everybody ends with 1');
  must(go(S, T0 + 605e3, null, { type: 'cm.unsell', lot: d.id, how: 'reopen' }, 1), 'fewer nominations: that sale reopened');
  eq([S.tok.A, S.owe], [0, {}], 'fewer nominations: he counts as A\'s one player up again, so it has none free (it had one free besides)');
  const Z = JSON.parse(JSON.stringify(S)); must(go(Z, T0 + 606e3, null, { type: 'cm.void', lot: d.id }, 1), 'fewer nominations: taken down'); eq([Z.tok.A, Z.owe], [1, {}], 'fewer nominations: ... and A has its one again');
  must(go(S, T0 + 606e3, null, { type: 'cm.settings', patch: { nomPerTeam: 3 } }, 1), 'fewer nominations: 1 -> 3'); eq([S.tok.A, S.tok.B, S.owe], [2, 3, {}], 'fewer nominations: more again, less what is owed');
  eq(A.audit(S), [], 'fewer nominations: the sums are right');
  // two of A's sold in the same second, one settling what it owed: whichever is reopened, A has none free; with its one spent since, it owes it again or gets none back
  for (const k of [0, 1]) for (const spent of [0, 1]) {
    const Y = mk({ settings: { openSecs: 600, extSecs: 60, nomPerTeam: 2, tokenTo: 'nominator' } }), w = 'fewer nominations, same second (' + k + ', ' + spent + '): ', cm = (at, a) => go(Y, at, null, a, 1), used = () => Y.lots.filter((l) => l.nomBy === 'A').length + Y.tok.A;
    must(cm(T0, { type: 'cm.start' }), w + 'start'); ['p1', 'p2'].forEach((p) => must(go(Y, T0 + 1e3, 'A', { type: 'nominate', pid: p, amt: 100 }), w + p)); must(cm(T0 + 2e3, { type: 'cm.settings', patch: { nomPerTeam: 1 } }), w + '2 -> 1');
    A.tick(Y, T0 + 700e3); eq([Y.lots.length, Y.tok.A, Y.owe, Y.done.map((x) => x.owe || x.tok), Y.done[0].soldAt], [0, 1, {}, ['A', 'A'], Y.done[1].soldAt], w + 'both sold, one free'); if (spent) must(go(Y, T0 + 701e3, 'A', { type: 'nominate', pid: 'p3', amt: 100 }), w + 'A puts up another');
    must(cm(T0 + 702e3, { type: 'cm.unsell', lot: Y.done[k].id, how: 'reopen' }), w + 'reopened'); eq([Y.tok.A, used(), (Y.owe || {}).A || 0], [0, 1 + spent, spent && !k ? 1 : 0], w + 'none free'); A.tick(Y, T0 + 2000e3); eq([Y.lots.length, Y.tok.A, (Y.owe || {}).A || 0], [0, 1, 0], w + 'all sold: one again');
  }
})();

// ------------------------------------------------------------------ settings that work but don't go together
(function () {
  const c = (o, players) => { const r = A.cleanSettings(o, A.defaults()); if (r.err) throw new Error(r.err); return A.cautions(r.set, 14, players == null ? 60 : players); };
  eq(c({}), [], 'cautions: none for the usual slow auction');
  eq(c({ nomMode: 'turns', nomSecs: 60, openSecs: 60, extSecs: 15, maxLots: 1 }), [], 'cautions: none for one player at a time on a live evening');
  ok(/no time limit/.test(c({ nomMode: 'turns', nomSecs: 0, openSecs: 60, extSecs: 15, maxLots: 1 }).join()), 'cautions: turns with no time limit');
  ok(/60 players would take at least 90 days/.test(c({ nomMode: 'turns', nomSecs: 60, maxLots: 1 }).join()), 'cautions: one at a time on a day-long clock: ' + c({ nomMode: 'turns', nomSecs: 60, maxLots: 1 }).join());
  ok(/42/.test(c({ openSecs: 180, extSecs: 45 }).join()), 'cautions: 42 players at once on a clock of minutes');
  ok(/up for 45 min.*leaves only 12 sec.*right unit/.test(c({ openSecs: 2700, extSecs: 12, maxLots: 4, sleep: { on: true, from: 0, to: 480, tz: 'America/New_York' } }).join()), 'cautions: minutes typed for seconds: ' + c({ openSecs: 2700, extSecs: 12, maxLots: 4 }).join());
  ok(/middle of the night/.test(c({ sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } }).join()), 'cautions: a day-long clock with no overnight pause');
})();

// ------------------------------------------------------------------ found by the 2026-12-22 fuzzing
// a refused team edit changes nothing (the budget used to change before the bad spots were noticed, unrecorded)
(function () {
  const S = mk(); must(go(S, T0, null, { type: 'cm.start' }, 1), 'team edit: started');
  const t = S.teams[0].t, was = JSON.stringify(S);
  no(go(S, T0 + 1e3, null, { type: 'cm.team', team: t, budget: S.teams[0].budget + 50, spots: 200 }, 1), 'team edit: bad spots', /Open spots/);
  no(go(S, T0 + 1e3, null, { type: 'cm.team', team: t, budget: S.teams[0].budget + 50, tok: 'x' }, 1), 'team edit: bad nominations', /Nominations/);
  no(go(S, T0 + 1e3, null, { type: 'cm.team', team: t, budget: S.teams[0].budget + 50, name: ' ' }, 1), 'team edit: bad name', /name/);
  ok(JSON.stringify(S) === was, 'team edit: a refused edit changes nothing');
  must(go(S, T0 + 2e3, t, { type: 'nominate', pid: Object.keys(S.pool)[0], amt: 100 }), 'team edit: nominated');
  no(go(S, T0 + 3e3, null, { type: 'cm.team', team: t, spots: 0 }, 1), 'team edit: fewer spots than players', /anyway/);
  must(go(S, T0 + 3e3, null, { type: 'cm.team', team: t, spots: 0, force: 1 }, 1), 'team edit: fewer spots, anyway');
})();

// clocks while paused: a sale reopened, a bid undone or a clock set during a pause keeps its time when it resumes
(function () {
  const S = mk({ settings: { openSecs: 3600, extSecs: 1800, nomPerTeam: 5 } }), cm = (at, a) => go(S, at, null, a, 1);
  must(cm(T0, { type: 'cm.start' }), 'paused clocks: started');
  must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'paused clocks: p1 up'); must(go(S, T0 + 55 * M, 'B', { type: 'nominate', pid: 'p2', amt: 100 }), 'paused clocks: p2 up');
  A.tick(S, T0 + 61 * M); const d = S.done[0]; ok(d && d.pid === 'p1', 'paused clocks: p1 sold');
  must(go(S, T0 + 110 * M, 'C', { type: 'bid', lot: lotFor(S, 'p2').id, amt: 200 }), 'paused clocks: a bid 5 minutes from the end');
  must(cm(T0 + 111 * M, { type: 'cm.pause' }), 'paused clocks: paused');
  must(cm(T0 + 112 * M, { type: 'cm.unsell', lot: d.id, how: 'reopen' }), 'paused clocks: the sale reopened');
  must(cm(T0 + 500 * M, { type: 'cm.resume' }), 'paused clocks: resumed'); A.tick(S, T0 + 501 * M);
  eq([lotFor(S, 'p1') && lotFor(S, 'p1').ends - T0, S.lots.length], [530 * M, 2], 'paused clocks: the reopened lot has its 30 minutes, not 0');
  eq(lotFor(S, 'p2')._u[0].ends - T0, 504 * M, 'paused clocks: the clock an undo would put back stood still too: the 4 minutes it had when the pause began');
  must(cm(T0 + 502 * M, { type: 'cm.undo', lot: lotFor(S, 'p2').id }), 'paused clocks: the bid undone after the pause');
  eq(lotFor(S, 'p2').ends - T0, 529 * M, 'paused clocks: with 2 of them left, he keeps the 27 minutes he had before the undo');
  must(cm(T0 + 503 * M, { type: 'cm.pause' }), 'paused clocks: paused again'); must(cm(T0 + 504 * M, { type: 'cm.clock', lot: lotFor(S, 'p2').id, secs: 600 }), 'paused clocks: a clock set');
  eq(lotFor(S, 'p2').ends - T0, 513 * M, 'paused clocks: the page shows the new time at once');
  must(cm(T0 + 600 * M, { type: 'cm.resume' }), 'paused clocks: resumed again'); eq(lotFor(S, 'p2').ends - T0, 610 * M, 'paused clocks: and it runs from there');
  // no extension time: a reopened sale still gets a clock
  const Q = mk({ settings: { openSecs: 600, extSecs: 0 } }); must(go(Q, T0, null, { type: 'cm.start' }, 1), 'no extension: started'); must(go(Q, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'no extension: up');
  A.tick(Q, T0 + 11 * M); must(go(Q, T0 + 12 * M, null, { type: 'cm.unsell', lot: Q.done[0].id, how: 'reopen' }, 1), 'no extension: reopened'); A.tick(Q, T0 + 13 * M);
  eq(Q.lots.length && Q.lots[0].ends - T0, 22 * M, 'no extension: the full clock, not closed at once');
})();

// bids closed overnight: a max bid beaten by the commissioner's bid at 2 AM answers in the morning, before the lot can close
(function () {
  const S = mk({ settings: { openSecs: 3600, extSecs: 0, sleepBids: false, sleep: { on: true, from: 0, to: 480, tz: 'America/New_York' } } });
  const night = T0 + 14 * H, morn = T0 + 20 * H;   // 2 AM and 8 AM Eastern
  must(go(S, T0, null, { type: 'cm.start' }, 1), 'overnight max: started');
  must(go(S, T0 + 11.5 * H, 'B', { type: 'nominate', pid: 'p1', amt: 100, max: 800 }), 'overnight max: up at 11:30 PM');
  must(go(S, night, null, { type: 'cm.bid', lot: 'L1', team: 'A', amt: 500 }, 1), 'overnight max: the commissioner bids for A');
  eq([S.lots[0].by, A.tick(S, night + M)], ['A', false], 'overnight max: nothing answers while bids are closed');
  ok(A.tick(S, morn + 1e3), 'overnight max: the morning tick'); eq([S.lots[0].by, S.lots[0].bid, S.wait], ['B', 510, undefined], 'overnight max: B\'s max answers at 8 AM');
  ok(!A.tick(S, morn + 2e3), 'overnight max: once'); A.tick(S, morn + H); eq(S.done[0].by, 'B', 'overnight max: and B wins him');
})();

// a corrected sale, reopened and taken down: its nomination came back when it closed, and only once
(function () {
  const S = mk({ settings: { openSecs: 600, nomPerTeam: 2 } }), cm = (at, a) => go(S, at, null, a, 1);
  no(cm(T0, { type: 'cm.end' }), 'end: not before it starts (reopened, it ran with no nominations and open contract calls)', /started/);
  must(cm(T0, { type: 'cm.start' }), 'token count: started'); must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'token count: up'); A.tick(S, T0 + 11 * M);
  eq(S.tok.A, 2, 'token count: back when it closed');
  must(cm(T0 + 12 * M, { type: 'cm.fixsale', lot: 'L1', team: 'B', amt: 150 }), 'token count: the sale corrected');
  must(cm(T0 + 13 * M, { type: 'cm.unsell', lot: S.done[S.done.length - 1].id, how: 'reopen' }), 'token count: reopened');
  must(cm(T0 + 14 * M, { type: 'cm.void', lot: S.lots[0].id }), 'token count: taken down'); eq(S.tok.A, 2, 'token count: still 2, not 3');
})();

// turns: when every team that could nominate passes or runs out of time in a row with nobody up, the auction pauses instead of
// going round for ever (it told each team "your turn" again and again, all night)
(function () {
  const S = mk({ settings: { nomMode: 'turns', nomSecs: 60, openSecs: 600, extSecs: 30 } }), at = (s) => T0 + s * 1000; must(go(S, T0, null, { type: 'cm.start' }, 1), 'idle round: started');
  must(go(S, at(10), 'A', { type: 'pass' }), 'idle round: A passes'); A.tick(S, at(70)); A.tick(S, at(130)); eq([S.order[S.turn.i], !!S.paused], ['D', false], 'idle round: B and C run out, D is up');
  must(go(S, at(140), 'D', { type: 'nominate', pid: 'p1', amt: 100 }), 'idle round: D puts p1 up, so it starts over');
  for (let k = 200; k < 740; k += 60) A.tick(S, at(k)); ok(!S.paused && S.lots.length === 1, 'idle round: never while a player is up');
  const n0 = S.log.filter((e) => e.k === 'miss').length; A.tick(S, at(740)); eq(S.lots.length, 0, 'idle round: p1 is sold');
  for (let k = 741; k < 1300; k++) A.tick(S, at(k));
  eq([S.log.filter((e) => e.k === 'miss').length - n0, !!S.paused, S.paused && S.paused.auto], [4, true, 1], 'idle round: one more turn each, then it pauses by itself');
  ok(/^Every team passed or ran out of time/.test(A.view(S, 'A').paused.why) && !S.log[S.log.length - 1].cm, 'idle round: the page says why, and not as the commissioner\'s pause');
  must(go(S, at(1400), null, { type: 'cm.resume' }, 1), 'idle round: resumed'); const w = S.order[S.turn.i]; ok(S.turn.ends > at(1400), 'idle round: with a clock');
  must(go(S, at(1410), w, { type: 'nominate', pid: 'p2', amt: 100 }), 'idle round: it goes on'); ok(!S.paused, 'idle round: running');
  // one team left with room: it passes once and that's a round
  const Q = mk({ teams: ['A', 'B'], spots: 1, settings: { nomMode: 'turns', nomSecs: 0, openSecs: 60, extSecs: 0 } }); go(Q, T0, null, { type: 'cm.start' }, 1); go(Q, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }); A.tick(Q, T0 + M);
  must(go(Q, T0 + 2 * M, 'B', { type: 'pass' }), 'idle round: B, the only one left, passes'); ok(Q.paused && Q.paused.auto, 'idle round: the auction pauses'); must(go(Q, T0 + 3 * M, null, { type: 'cm.end' }, 1), 'idle round: and the commissioner can end it');
})();

// "nominations per team" changed while the auction runs reaches the teams (it used to change only the number in the rules)
(function () {
  const S = mk({ teams: ['A', 'B', 'C'], settings: { nomPerTeam: 2, openSecs: 3600 } }), set = (n, m) => go(S, T0 + m * M, null, { type: 'cm.settings', patch: { nomPerTeam: n } }, 1); must(set(1, 0), 'per team: changed before the start');
  must(set(2, 0), 'per team: and back'); must(go(S, T0, null, { type: 'cm.start' }, 1), 'per team: started'); eq(S.tok, { A: 2, B: 2, C: 2 }, 'per team: 2 each');
  must(go(S, T0 + M, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'per team: A 1'); must(go(S, T0 + M, 'A', { type: 'nominate', pid: 'p2', amt: 100 }), 'per team: A 2'); no(go(S, T0 + M, 'A', { type: 'nominate', pid: 'p3', amt: 100 }), 'per team: A has none left', /No nominations left/);
  must(set(3, 2), 'per team: 3 now'); eq(S.tok, { A: 1, B: 3, C: 3 }, 'per team: one more each'); ok(/each team has 1 more to use now/.test(S.log[S.log.length - 1].x), 'per team: the history says so: ' + S.log[S.log.length - 1].x);
  must(go(S, T0 + 3 * M, 'A', { type: 'nominate', pid: 'p3', amt: 100 }), 'per team: A puts a third up'); must(set(1, 4), 'per team: 1 now'); eq(S.tok, { A: 0, B: 1, C: 1 }, 'per team: two fewer each, never under 0');
  ok(A.audit(S).length === 0, 'per team: sums');
})();

// a team that goes in with a full roster: it can't put up or bid on anyone, holds nobody up, and its nominations work once it has a spot
(function () {
  eq([A.defaults().nomPerTeam, A.defaults().openSecs], [3, 86400], 'the defaults: 3 players up per team, 24 hours each (as the league does it)');
  [['tokens', 0], ['tokens', -2], ['turns', 0]].forEach(([mode, sp]) => {
    const L = 'full (' + mode + ', ' + sp + ' spots): ', S = mk({ teams: ['A', 'B', 'C'], budget: 2000, spots: 3, settings: { nomMode: mode, nomPerTeam: 3, nomSecs: 60, openSecs: 3600, extSecs: 1800 } });
    must(go(S, T0, null, { type: 'cm.team', team: 'A', spots: sp, force: true }, 1), L + 'set before the start'); must(go(S, T0, null, { type: 'cm.start' }, 1), L + 'it doesn\'t stop the start');
    if (mode === 'turns') { eq(S.order[S.turn.i], 'B', L + 'its turn is skipped'); } else eq(S.tok.A, 3, L + 'its three nominations wait');
    no(go(S, T0 + 1, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), L + 'nominating', mode === 'turns' ? /turn|No open roster spots left/ : /No open roster spots left/);
    must(go(S, T0 + 2, 'B', { type: 'nominate', pid: 'p2', amt: 100 }), L + 'the others go on'); no(go(S, T0 + 3, 'A', { type: 'bid', lot: 'L1', amt: 110 }), L + 'bidding', /no open roster spots left/i);
    eq([A.capInfo(S, 'A', 'p2').why, A.capFor(S, 'A', 'p2'), A.capFor(S, 'C', 'p2')], ['spots', 0, 1800], L + 'the others can bid as much as ever');
    must(go(S, T0 + 4, null, { type: 'cm.team', team: 'A', spots: 1 }, 1), L + 'the commissioner opens a spot');
    if (mode === 'tokens') must(go(S, T0 + 5, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), L + 'then it puts one up at once'); else must(go(S, T0 + 5, 'A', { type: 'bid', lot: 'L1', amt: 110 }), L + 'then it bids at once');
    eq(A.audit(S), [], L + 'the sums');
  });
})();

// nominations to the winner can all end up with a team that's full: with nobody up the auction would stop for good
(function () {
  const S = mk({ teams: ['A', 'B', 'C'], budget: 2000, spots: 2, settings: { nomPerTeam: 1, tokenTo: 'winner', openSecs: 3600, extSecs: 1800 } }), at = (m) => T0 + m * M; must(go(S, T0, null, { type: 'cm.start' }, 1), 'dry board: started');
  must(go(S, at(1), 'B', { type: 'nominate', pid: 'p1', amt: 100 }), 'dry board: B puts p1 up'); must(go(S, at(2), 'C', { type: 'nominate', pid: 'p2', amt: 100 }), 'dry board: C puts p2 up');
  must(go(S, at(3), 'A', { type: 'bid', lot: 'L1', amt: 110 }), 'dry board: A takes p1'); must(go(S, at(4), 'A', { type: 'bid', lot: 'L2', amt: 110 }), 'dry board: A takes p2');
  A.tick(S, at(70)); eq([S.lots.length, S.tok], [0, { A: 3, B: 0, C: 0 }], 'dry board: A is full and holds every nomination');
  no(go(S, at(71), 'B', { type: 'nominate', pid: 'p3', amt: 100 }), 'dry board: B can\'t put anyone up', /No nominations left/);
  eq(A.nextDue(S), at(100), 'dry board: something happens half an hour later (what a new high bid leaves)');
  A.tick(S, at(99)); eq(S.tok.B, 0, 'dry board: not yet'); A.tick(S, at(100)); eq(S.tok, { A: 3, B: 1, C: 1 }, 'dry board: B and C get one each, not A');
  ok(/^No player was up.*: Team B, Team C$/.test(S.log[S.log.length - 1].x), 'dry board: the history says so: ' + S.log[S.log.length - 1].x);
  must(go(S, at(101), 'B', { type: 'nominate', pid: 'p3', amt: 100 }), 'dry board: B goes on'); A.tick(S, at(102)); ok(!S.dry && A.nextDue(S) === S.lots[0].ends, 'dry board: nothing more to hand out');
  // the wait starts over when somebody has been up since (sold in the same tick, a clock that slept), and after a pause
  const P = mk({ teams: ['A', 'B', 'C'], budget: 2000, spots: 3, settings: { nomPerTeam: 1, tokenTo: 'winner', openSecs: 3600, extSecs: 1800 } }), cm = (m, a) => must(go(P, at(m), null, a, 1), 'dry board again: ' + a.type); cm(0, { type: 'cm.start' });
  must(go(P, at(1), 'B', { type: 'nominate', pid: 'p1', amt: 100 }), 'dry board again: B puts p1 up'); must(go(P, at(2), 'A', { type: 'bid', lot: 'L1', amt: 110 }), 'dry board again: A takes him'); A.tick(P, at(70)); eq([P.tok, P.dry], [{ A: 2, B: 0, C: 1 }, at(100)], 'dry board again: B has none; half an hour to go');
  must(go(P, at(80), 'C', { type: 'nominate', pid: 'p2', amt: 100 }), 'dry board again: C puts p2 up'); A.tick(P, at(150)); eq([P.lots.length, P.tok, P.dry], [0, { A: 2, B: 0, C: 1 }, at(180)], 'dry board again: he sells in the tick that would have handed one out: the half hour starts over');
  cm(160, { type: 'cm.pause' }); cm(400, { type: 'cm.resume' }); A.tick(P, at(400)); eq([P.tok.B, P.dry], [0, at(430)], 'dry board again: a pause isn\'t part of the wait'); A.tick(P, at(430)); eq(P.tok, { A: 2, B: 1, C: 1 }, 'dry board again: then B gets one, and nobody else');
  const Q = mk({ settings: { nomPerTeam: 0, tokenTo: 'winner' } }); go(Q, T0, null, { type: 'cm.start' }, 1); go(Q, T0, null, { type: 'cm.nominate', team: 'A', pid: 'p1', amt: 100 }, 1); A.tick(Q, T0 + 90 * H); A.tick(Q, T0 + 99 * H);
  eq([Q.lots.length, Q.tok.A, Q.tok.B], [0, 0, 0], 'dry board: with 0 nominations a team the commissioner puts players up: none handed out');
})();

// an undo can't leave the team it puts back in the lead short of the $1M it has to keep for each open spot
(function () {
  const S = mk({ budget: 1000, spots: 4, settings: { nomPerTeam: 3 } }), lot = (p) => lotFor(S, p).id; must(go(S, T0, null, { type: 'cm.start' }, 1), 'undo and the reserve: started');
  must(go(S, T0 + 1e3, 'A', { type: 'nominate', pid: 'p1', amt: 400 }), 'undo and the reserve: A leads p1 at $4.0M'); must(go(S, T0 + 2e3, 'B', { type: 'bid', lot: lot('p1'), amt: 500 }), 'undo and the reserve: B\'s slip');
  must(go(S, T0 + 3e3, 'A', { type: 'nominate', pid: 'p2', amt: 500 }), 'undo and the reserve: A spends $5.0M of its $10.0M on p2'); const was = JSON.stringify(S);
  no(go(S, T0 + 4e3, null, { type: 'cm.undo', lot: lot('p1') }, 1), 'undo and the reserve: $1.0M left for 2 open spots', /with \$1\.0M left for its 2 other open spots \(\$1\.0M is kept for each\)/);
  ok(JSON.stringify(S) === was, 'undo and the reserve: refused, nothing changed');
  must(go(S, T0 + 5e3, null, { type: 'cm.settings', patch: { reserve: false } }, 1), 'undo and the reserve: the rule off'); must(go(S, T0 + 6e3, null, { type: 'cm.undo', lot: lot('p1') }, 1), 'undo and the reserve: without the rule it goes through');
  eq([lotFor(S, 'p1').by, lotFor(S, 'p1').bid], ['A', 400], 'undo and the reserve: A leads p1 again');

  // ... nor with its last spot filled by it, short of the $0.1M it keeps on a hometown player it leads for $0.9M (outbid on him, his spot needs $1.0M)
  const H1 = mk({ budget: 280, spots: 2, settings: { nomPerTeam: 3 } }), on = (p) => lotFor(H1, p).id; Object.keys(H1.pool).forEach((k) => { H1.pool[k].htd = k === 'p2' ? 'A' : ''; }); must(go(H1, T0, null, { type: 'cm.start' }, 1), 'undo and the last spot: started');
  must(go(H1, T0 + 1e3, 'A', { type: 'nominate', pid: 'p2', amt: 100 }), 'undo and the last spot: A leads its hometown player at $1.0M'); must(go(H1, T0 + 2e3, 'A', { type: 'nominate', pid: 'p1', amt: 150 }), 'undo and the last spot: and p1 at $1.5M');
  must(go(H1, T0 + 3e3, 'B', { type: 'bid', lot: on('p1'), amt: 160 }), 'undo and the last spot: B\'s slip'); must(go(H1, T0 + 4e3, null, { type: 'cm.team', team: 'A', budget: 245 }, 1), 'undo and the last spot: A has less money now'); const were = JSON.stringify(H1);
  no(go(H1, T0 + 5e3, null, { type: 'cm.undo', lot: on('p1') }, 1), 'undo and the last spot: $0.05M left, $0.1M to keep', /with \$0\.05M left \(it keeps \$0\.1M in case it's outbid on a hometown player it leads, since his spot would then need the full \$1\.0M\) after what it has spent since\./);
  ok(JSON.stringify(H1) === were, 'undo and the last spot: refused, nothing changed');
  must(go(H1, T0 + 6e3, null, { type: 'cm.team', team: 'A', budget: 250 }, 1), 'undo and the last spot: $0.05M more'); must(go(H1, T0 + 7e3, null, { type: 'cm.undo', lot: on('p1') }, 1), 'undo and the last spot: just enough, it goes through');
})();

// two equal maxes set before he goes up: the one set first leads, and still does once he takes his max off (he can't hand the player on that way)
(function () {
  const S = mk({ settings: { nomPerTeam: 3 } }), at = () => { const L = lotFor(S, 'p1'); return [L.by, L.bid]; }; must(go(S, T0, null, { type: 'cm.start' }, 1), 'equal maxes: started');
  must(go(S, T0 + 1e3, 'A', { type: 'max', pid: 'p1', amt: 500 }), 'equal maxes: A\'s first'); must(go(S, T0 + 2e3, 'B', { type: 'max', pid: 'p1', amt: 500 }), 'equal maxes: then B\'s');
  must(go(S, T0 + 3e3, 'C', { type: 'nominate', pid: 'p1', amt: 100 }), 'equal maxes: C puts him up'); eq(at(), ['A', 500], 'equal maxes: A leads at $5.0M');
  must(go(S, T0 + 4e3, 'A', { type: 'max', pid: 'p1', amt: 0 }), 'equal maxes: A takes its max off'); eq(at(), ['A', 500], 'equal maxes: and still leads at $5.0M');
  const id = lotFor(S, 'p1').id; must(go(S, T0 + 5e3, 'C', { type: 'bid', lot: id, amt: 510 }), 'equal maxes: C bids $5.1M'); must(go(S, T0 + 6e3, null, { type: 'cm.undo', lot: id }, 1), 'equal maxes: undone'); eq(at(), ['A', 500], 'equal maxes: A leads as before');
  ok(!/_from|"from"/.test(JSON.stringify([A.view(S, 'B').lots, A.view(S, null).lots])), 'equal maxes: when the leader\'s max was set is on nobody else\'s page');
})();
// of two equal bids the first one made leads, however close together they come and whatever the machine's clock says by then (put back by seconds, it made
// the later one the first; a millisecond apart, as the server times two moves of one instant, the order of the teams decided)
[1, 2, 5000, 0, -1, -1500, -50000].forEach((d) => [['A', 'B'], ['B', 'A']].forEach(([one, two]) => {
  const said = (how) => 'equal bids: ' + one + '\'s first, ' + two + '\'s ' + d + ' ms later, ' + how, T1 = T0 + 200e3, up = (S, t, at) => must(go(S, at, t, { type: 'nominate', pid: 'p1', amt: 100 }), 'equal bids: ' + t + ' puts him up');
  const open = () => { const S = mk({ settings: { openSecs: 36000, nomPerTeam: 3 } }); must(go(S, T0, null, { type: 'cm.start' }, 1), 'equal bids: started'); return S; }, lead = (S) => { const L = lotFor(S, 'p1'); return [L.by, L.bid]; };
  const max = (S, t, at, amt) => must(go(S, at, t, { type: 'max', pid: 'p1', amt: amt || 500 }), 'equal bids: a max'), bid = (S, t, at) => must(go(S, at, t, { type: 'bid', lot: lotFor(S, 'p1').id, amt: 500 }), 'equal bids: a bid');
  let S = open(); up(S, 'C', T0 + 1); max(S, one, T1); max(S, two, T1 + d); eq(lead(S), [one, 500], said('two maxes'));
  S = open(); up(S, 'C', T0 + 1); max(S, one, T1); bid(S, two, T1 + d); eq(lead(S), [one, 500], said('a max, then a typed bid'));
  S = open(); max(S, one, T1); max(S, two, T1 + d); up(S, 'C', T1 + 100); eq(lead(S), [one, 500], said('two maxes before he goes up'));
  S = open(); max(S, one, T1); must(go(S, T1 + d, two, { type: 'nominate', pid: 'p1', amt: 500 }), 'equal bids: put up at the max'); eq(lead(S), [one, 500], said('a max, then he goes up at that price'));
  S = open(); up(S, 'C', T0 + 1); bid(S, one, T1); must(go(S, T1, one, { type: 'max', pid: 'p1', amt: 0 }), 'equal bids: his max off');
  S.teams.forEach((x) => { if (x.t === two) { x.budget = 500; x.spots = 1; } }); max(S, two, T1 + d, 600); eq(lead(S), [one, 500], said('a typed bid, then a max its team can only pay up to that'));
}));
// a max as high as the opening bid was there first, and he put him up with a higher max of his own: he leads, and still does at that price without that max
(function () {
  const go2 = (S, at, t, a, m) => must(go(S, at, t, a, t ? 0 : 1), 'a max like the opening bid: ' + m), who = (S) => { const L = lotFor(S, 'p1'); return [L.by, L.bid]; };
  const up = (o, mx) => { const S = mk(Object.assign({ settings: { nomPerTeam: 3 } }, o)); go2(S, T0, null, { type: 'cm.start' }, 'started'); go2(S, T0 + 1e3, 'B', { type: 'max', pid: 'p1', amt: 100 }, 'B waits with $1.0M'); go2(S, T0 + 2e3, 'A', { type: 'nominate', pid: 'p1', amt: 100, max: mx }, 'A puts him up'); return S; };
  eq(who(up({})), ['B', 100], 'a max like the opening bid: with no max of its own A doesn\'t lead: B\'s was first');
  const S = up({}, 400); eq(who(S), ['A', 100], 'a max like the opening bid: with a higher one it does');
  for (const [m, a] of [['off', 0], ['down to the bid', 100]]) { const X = JSON.parse(JSON.stringify(S)); go2(X, T0 + 3e3, 'A', { type: 'max', pid: 'p1', amt: a }, 'A takes its max ' + m); eq(who(X), ['A', 100], 'a max like the opening bid: A\'s max ' + m + ': it still leads');
    go2(X, T0 + 4e3, 'C', { type: 'bid', lot: 'L1', amt: 110 }, 'C bids $1.1M'); eq(who(X), ['C', 110], 'a max like the opening bid: C leads'); go2(X, T0 + 5e3, null, { type: 'cm.undo', lot: 'L1' }, 'undone'); eq(who(X), ['A', 100], 'a max like the opening bid: A leads as before'); }
  const M1 = up({ budget: 600, spots: 2 }, 400); go2(M1, T0 + 3e3, 'A', { type: 'nominate', pid: 'p2', amt: 500 }, 'A\'s money goes to p2'); eq([A.capFor(M1, 'A', 'p1'), who(M1)], [100, ['A', 100]], 'a max like the opening bid: its max can do no more, and it still leads p1');
})();

// four finds of the second rule book and the server's review, December 23
(function () {
  // undoing a bid the leader's own max answered: he leads before and after, for less, whatever he has spent since
  let S = mk({ budget: 1000, spots: 4, settings: { nomPerTeam: 3 } }); const cm = (at, a) => must(go(S, at, null, a, 1), 'finds: ' + a.type); cm(T0, { type: 'cm.start' });
  must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 190, max: 300 }), 'undo, same leader: A leads p1 with a max'); must(go(S, T0 + 1e3, 'B', { type: 'bid', lot: 'L1', amt: 200 }), 'undo, same leader: B\'s slip');
  eq([S.lots[0].by, S.lots[0].bid], ['A', 210], 'undo, same leader: A\'s max answers'); cm(T0 + 2e3, { type: 'cm.assign', pid: 'p2', team: 'A', amt: 900, force: 1 }); eq(A.room(S, 'A').money, -110, 'undo, same leader: A is put over its cap');
  cm(T0 + 3e3, { type: 'cm.undo', lot: 'L1' }); eq([S.lots[0].by, S.lots[0].bid, A.room(S, 'A').money], ['A', 190, -90], 'undo, same leader: B\'s bid is undone, and A pays less');

  // turns: a team that can't use its turn any more hasn't let it go by, so the auction doesn't pause before everybody had one
  S = mk({ teams: ['A', 'B', 'C'], settings: { nomMode: 'turns', nomSecs: 60, reserve: false } }); cm(T0, { type: 'cm.team', team: 'B', budget: 120 }); cm(T0, { type: 'cm.start' }); A.tick(S, T0 + M); eq([S.order[S.turn.i], S.idle], ['B', 1], 'turns, a poor team: A let its turn go by');
  cm(T0 + M + 1e3, { type: 'cm.settings', patch: { minBid: 150 } }); A.tick(S, T0 + 2 * M); eq([S.order[S.turn.i], S.idle, S.paused, S.log.filter((e) => e.k === 'miss' && e.t === 'B').length], ['C', 1, null, 0], 'turns, a poor team: B can\'t open a bid any more, so it\'s C\'s turn and nothing pauses');
  A.tick(S, T0 + 3 * M); ok(!!S.paused, 'turns, a poor team: C lets it go by too, and then it pauses');

  // the wait on an empty board keeps the time it had left when the hours of the overnight pause change
  S = mk({ teams: ['A', 'B', 'C'], budget: 2000, spots: 3, settings: { nomPerTeam: 1, tokenTo: 'winner', openSecs: 60, extSecs: 1800 } }); cm(T0, { type: 'cm.start' });
  must(go(S, T0, 'B', { type: 'nominate', pid: 'p1', amt: 100 }), 'empty board, new hours: B puts p1 up'); must(go(S, T0, 'A', { type: 'bid', lot: 'L1', amt: 110 }), 'empty board, new hours: A wins him'); A.tick(S, T0 + H); const end = S.dry; eq(end, T0 + H + 30 * M, 'empty board, new hours: B gets one in half an hour');
  const mins = (t) => +new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(t) * 60 + new Date(t).getUTCMinutes(), nap = mins(T0 + H + 10 * M);
  cm(T0 + H + 5 * M, { type: 'cm.settings', patch: { sleep: { on: true, from: nap, to: nap + 120, tz: 'America/New_York' } } }); eq(S.dry, end + 2 * H, 'empty board, new hours: a break of two hours before it is up isn\'t part of the wait');

  // $0.9M left is enough to put up your own hometown player: a $1.0M bid costs $0.9M
  S = mk({ settings: { htdPct: 10, minSalary: 90 }, htd: { 1: 'A' } }); cm(T0, { type: 'cm.team', team: 'A', budget: 95, spots: 1 }); cm(T0, { type: 'cm.start' });
  no(go(S, T0, 'A', { type: 'nominate', pid: 'p2', amt: 100 }), 'the last $0.95M: not somebody else', /over the most this team can bid/); must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'the last $0.95M: its own hometown player'); eq(A.room(S, 'A').money, 5, 'the last $0.95M: he costs $0.9M');
  S = mk({ settings: { htdPct: 10, minSalary: 100 }, htd: { 1: 'A' } }); cm(T0, { type: 'cm.team', team: 'A', budget: 95, spots: 1 }); cm(T0, { type: 'cm.start' });
  no(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'the last $0.95M: not with a lowest salary of $1.0M', /Not enough/);

  // undo: a later season the team is over by its own contracts doesn't matter for a one-year deal, only for one that reaches it
  [[100, 1], [320, 0]].forEach(([amt, back]) => {
    const later = (n) => ({ type: 'cm.team', team: 'A', cap: { com: [500, n, 500] }, force: 1 }), w = 'undo, over a later cap, ' + A.fmtM(amt) + ': ';
    S = A.create({ id: 'later', settings: { caps: [2000, 2200, 2400], futureCap: 'block' }, teams: ['A', 'B'].map((t) => ({ t, budget: 1500, spots: 4, cap: { com: [500, 500, 500], adj: [] } })), pool: [{ id: 'p1', n: 'Player 1', pos: 'C' }] }, T0);
    cm(T0, { type: 'cm.start' }); must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt }), w + 'A puts p1 up'); must(go(S, T0 + 1e3, 'B', { type: 'bid', lot: 'L1', amt: amt + 50 }), w + 'B bids');
    cm(T0 + 2e3, later(2300)); const u = go(S, T0 + 3e3, null, { type: 'cm.undo', lot: 'L1' }, 1);
    if (back) { must(u, w + 'undone'); eq([S.lots[0].by, S.lots[0].bid], ['A', amt], w + 'A leads again'); } else no(u, w + 'refused', /later seasons' cap room/);
  });

  // HQ's changes: a player let go in his call and then taken out of the pool by hand stays out, as one with his call still to make does
  { const C1 = ['c1', 'c2'].map((id) => ({ id, t: 'A', n: id, pos: 'D', kind: 'rfa', sal: 100, opts: [[1, 260]], proj: 0, base: { c: [], sp: 0 } })), P1 = ['p1', 'c1', 'c2'].map((id) => ({ id, n: id, pos: 'F', v: 200 })), T1 = ['A', 'B'].map((t) => ({ t, name: 'Team ' + t, budget: 2000, spots: 5, cap: { com: [500, 0, 0], adj: [], sheet: [] } }));
    S = A.create({ id: 'x', settings: { caps: [2500, 2500, 2500] }, teams: T1, pool: P1, calls: C1 }, T0); cm(T0, { type: 'cm.call', pid: 'c1', y: 0 }); ['c1', 'c2'].forEach((pid) => cm(T0, { type: 'cm.pool', pid, remove: true }));
    cm(T0, { type: 'cm.sync', asof: '2027-06-21', teams: T1.map((x) => ({ t: x.t, spots: x.spots, cap: x.cap })), pool: P1, calls: C1 }); eq(['p1', 'c1', 'c2'].map((pid) => A.available(S, pid)), [true, false, false], 'HQ\'s changes: whoever was taken out stays out, also after a call that let him go'); }
  // ... and a hometown team set by hand stays, for a free agent, for a player let go in his call, and when that call is taken back and made again
  [['B', 'B'], ['', null]].forEach(([to, is]) => { const C1 = ['c1', 'c2'].map((id) => ({ id, t: 'A', n: id, pos: 'D', kind: 'rfa', sal: 100, opts: [[1, 260]], proj: 1, htd: 'A', base: { c: [200], sp: 1 } })), P1 = [{ id: 'p1', n: 'p1', pos: 'F', v: 200, htd: 'A' }], T1 = ['A', 'B'].map((t) => ({ t, name: 'Team ' + t, budget: 2000, spots: 5, cap: { com: [500, 0, 0], adj: [], sheet: [] } })), w = 'a discount set by hand (' + (to || 'none') + '): ';
    S = A.create({ id: 'x', settings: { caps: [2500, 2500, 2500], htdPct: 10 }, teams: T1, pool: P1, calls: C1 }, T0); const hq = () => cm(T0, { type: 'cm.sync', asof: '2027-06-21', teams: T1.map((x) => ({ t: x.t, spots: x.spots, cap: x.cap })), pool: P1, calls: C1 }), who = (L) => L.map((pid) => A.htdTeam(S, pid));
    cm(T0, { type: 'cm.calls', picks: [{ pid: 'c1', y: 0 }, { pid: 'c2', y: 0 }] }); eq(who(['p1', 'c1', 'c2']), ['A', 'A', 'A'], w + 'their own team at first'); ['p1', 'c1'].forEach((pid) => cm(T0, { type: 'cm.pool', pid, htd: to })); eq(who(['p1', 'c1', 'c2']), [is, is, 'A'], w + 'set');
    hq(); eq(who(['p1', 'c1', 'c2']), [is, is, 'A'], w + 'still there with HQ\'s changes in'); cm(T0, { type: 'cm.call', pid: 'c1', y: null }); hq(); cm(T0, { type: 'cm.call', pid: 'c1', y: 0 }); eq(who(['c1']), [is], w + 'and with the call made again'); });
  // turns: every queue that can act does, also a team's second player when the turn is back with it in the same moment
  S = mk({ teams: ['A', 'B', 'C'], settings: { nomMode: 'turns', nomSecs: 60 } }); [['A', 'p1', 'p4'], ['B', 'p2'], ['C', 'p3']].forEach(([t, ...q]) => must(go(S, T0, t, { type: 'queue', on: 'now', items: q.map((pid) => ({ pid })) }), 'queues in turns: ' + t + ' has one'));
  cm(T0, { type: 'cm.start' }); A.tick(S, T0); eq([S.lots.map((l) => l.pid + l.by), S.order[S.turn.i]], [['p1A', 'p2B', 'p3C', 'p4A'], 'B'], 'queues in turns: all four are up at once, and it\'s B\'s turn');
  // the leader changes its own max: it keeps the lead, also when another team has bid as much as it can pay
  [['a bid', { type: 'bid', amt: 300 }], ['a max', { type: 'max', amt: 300 }]].forEach(([what, move]) => [420, 300, 0].forEach((to) => {
    S = mk({ settings: { nomPerTeam: 3 } }); cm(T0, { type: 'cm.team', team: 'A', budget: 500, spots: 3 }); cm(T0, { type: 'cm.start' }); const w = 'the leader\'s max, ' + what + ' as high as it can go, changed to ' + A.fmtM(to) + ': ';
    must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100, max: 870 }), w + 'A puts p1 up'); must(go(S, T0 + 1e3, 'B', Object.assign({ lot: 'L1', pid: 'p1' }, move)), w + 'B'); eq([S.lots[0].by, S.lots[0].bid], ['A', 300], w + 'A was first');
    const ends = S.lots[0].ends; must(go(S, T0 + 2e3, 'A', { type: 'max', pid: 'p1', amt: to }), w + 'A changes it'); eq([S.lots[0].by, S.lots[0].bid, S.lots[0].ends], ['A', 300, ends], w + 'A still leads');
  }));
  // a sale entered at $0 still takes a spot
  S = mk(); cm(T0, { type: 'cm.team', team: 'A', spots: 0 }); cm(T0, { type: 'cm.start' }); no(go(S, T0, null, { type: 'cm.assign', pid: 'p1', team: 'A', amt: 0 }, 1), 'a full team: a $0 sale asks first', /no open roster spot left/); cm(T0, { type: 'cm.assign', pid: 'p1', team: 'A', amt: 0, force: 1 });
  // ... and reopened at $0 its team leads: one that has no money for him can't take the lead for nothing (random auction 1620000), one that has leads one step up
  S = mk(); cm(T0, { type: 'cm.team', team: 'B', budget: 50, spots: 3 }); cm(T0, { type: 'cm.start' }); cm(T0, { type: 'cm.assign', pid: 'p1', team: 'A', amt: 0 }); cm(T0 + 1e3, { type: 'cm.unsell', lot: S.done[0].id, how: 'reopen' });
  must(go(S, T0 + 2e3, 'B', { type: 'max', pid: 'p1', amt: 300 }), 'reopened at $0: a max from a team without the money'); eq([S.lots[0].by, S.lots[0].bid], ['A', 0], 'reopened at $0: A still leads');
  must(go(S, T0 + 3e3, 'C', { type: 'max', pid: 'p1', amt: 300 }), 'reopened at $0: a max from a team with the money'); eq([S.lots[0].by, S.lots[0].bid], ['C', 10], 'reopened at $0: C leads, one step up');
  // open spots: a number under what the team has won asks first, unless it's better than what it had (HQ's rosters two over the limit, one dropped)
  S = mk(); cm(T0, { type: 'cm.team', team: 'A', spots: -2, force: 1 }); cm(T0, { type: 'cm.start' }); must(go(S, T0, null, { type: 'cm.team', team: 'A', spots: -1 }, 1), 'open spots: from two over to one over');
  no(go(S, T0, null, { type: 'cm.team', team: 'A', spots: -3 }, 1), 'open spots: further over asks first', /more than -3 open spots/);

  // "adds": the time goes on what the clock has left. No bids overnight and a max waiting for the morning: at 8:00 it has a minute left and gets
  // its half hour more; answered late (the server was away for the moment the clock ran out), half an hour from then, not from when it ran out
  let at8 = T0 + 12 * H; at8 -= at8 % M; while (mins(at8) % 1440 !== 480) at8 += M;
  [[0, 31], [3, 30], [50, 30]].forEach(([late, left]) => {
    S = mk({ settings: { openSecs: 60, extSecs: 1800, extMode: 'add', sleepBids: false, sleep: { on: true, from: 1320, to: 480, tz: 'America/New_York' } } }); const w = 'adds, the morning answer ' + late + ' min late: ', eve = at8 - 11 * H;
    cm(eve, { type: 'cm.start' }); must(go(S, eve, 'A', { type: 'max', pid: 'p1', amt: 600 }), w + 'A\'s max'); cm(eve + 2 * H, { type: 'cm.nominate', pid: 'p1', team: 'B', amt: 280 });
    eq([S.lots[0].by, S.lots[0].ends - at8], ['B', M], w + 'put up at night, he has his minute from 8:00'); A.tick(S, at8 + late * M);
    eq([S.lots.map((l) => [l.by, l.bid]), S.lots.length && S.lots[0].ends - at8 - late * M], [[['A', 290]], left * M], w + 'A\'s max answers, and B has time to');
  });
})();

// a refused undo leaves the state exactly as it was, down to the order of the max bids (--verify compares the text)
(function () {
  const S = mk({ budget: 1000, spots: 1, settings: { nomPerTeam: 3 } }); must(go(S, T0, null, { type: 'cm.start' }, 1), 'refused undo: started');
  must(go(S, T0, 'B', { type: 'max', pid: 'p9', amt: 200 }), 'refused undo: B on p9');
  must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'refused undo: A on p1'); must(go(S, T0 + 1e3, 'B', { type: 'bid', lot: 'L1', amt: 200 }), 'refused undo: B leads');
  must(go(S, T0 + 1e3, 'B', { type: 'max', pid: 'p8', amt: 200 }), 'refused undo: B on p8 too');
  must(go(S, T0 + 2e3, 'A', { type: 'nominate', pid: 'p2', amt: 100 }), 'refused undo: A uses its spot on p2');
  const was = JSON.stringify(S); no(go(S, T0 + 3e3, null, { type: 'cm.undo', lot: 'L1' }, 1), 'refused undo: A has used that spot', /roster spot/);
  ok(JSON.stringify(S) === was, 'refused undo: the state is the same to the letter');
  // ... his clock too, when the bid that stays had made it longer
  const X = mk({ budget: 1000, spots: 1, settings: { nomPerTeam: 3, openSecs: 600, extSecs: 120 } }); must(go(X, T0, null, { type: 'cm.start' }, 1), 'refused undo, late bid: started');
  must(go(X, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'refused undo, late bid: A on p1'); must(go(X, T0 + 590e3, 'B', { type: 'bid', lot: 'L1', amt: 200 }), 'refused undo, late bid: B with 10 seconds left'); must(go(X, T0 + 591e3, 'A', { type: 'nominate', pid: 'p2', amt: 100 }), 'refused undo, late bid: A uses its spot');
  const xs = JSON.stringify(X), xe = X.lots[0].ends - T0; no(go(X, T0 + 592e3, null, { type: 'cm.undo', lot: 'L1' }, 1), 'refused undo, late bid: A has used that spot', /roster spot/); ok(xe === 710e3 && JSON.stringify(X) === xs, 'refused undo, late bid: the clock B made longer stays (' + xe / 1e3 + ' s)');
})();
// ... nor may it put a team whose contracts are over the cap by themselves (a trade came in since) back in the lead
(function () {
  const S = mk({ budget: 1000, spots: 3 }); must(go(S, T0, null, { type: 'cm.start' }, 1), 'undo and a team over: started');
  must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 150 }), 'undo and a team over: A on p1'); must(go(S, T0 + 1e3, 'B', { type: 'bid', lot: 'L1', amt: 160 }), 'undo and a team over: B outbids it');
  must(go(S, T0 + 2e3, null, { type: 'cm.team', team: 'A', budget: -320, force: 1 }, 1), 'undo and a team over: A is over the cap now');
  no(go(S, T0 + 3e3, null, { type: 'cm.undo', lot: 'L1' }, 1), 'undo and a team over: not further over', /back in the lead at \$1\.5M, and Team A is over its cap/); eq([S.lots[0].by, A.room(S, 'A').money], ['B', -320], 'undo and a team over: as it was');
  no(go(S, T0 + 4e3, null, { type: 'cm.bid', lot: 'L1', team: 'A', amt: 170 }, 1), 'undo and a team over: nor a bid for it', /it is \$3\.2M over its cap already/);
  must(go(S, T0 + 5e3, null, { type: 'cm.void', lot: 'L1' }, 1), 'undo and a team over: taken down'); must(go(S, T0 + 6e3, null, { type: 'cm.assign', pid: 'p1', team: 'A', amt: 150, force: 1 }, 1), 'undo and a team over: the commissioner can still say so'); eq(A.room(S, 'A').money, -470, 'undo and a team over: A has him');
})();

// malformed input gets an answer, never an error thrown or a player who isn't one
(function () {
  const S = mk(); must(go(S, T0, null, { type: 'cm.start' }, 1), 'odd input: started'); must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'odd input: p1 up');
  const odd = [null, {}, [], { toString: 1, valueOf: 1 }, 'constructor', '__proto__', 'toString', 'hasOwnProperty', '', 0, -1, 1.5, 1e308, true, 'x'.repeat(5000), [null], [{ pid: 'constructor' }], [{ pid: { toString: 1 } }]];
  const keys = ['pid', 'lot', 'team', 'amt', 'max', 'y', 'a', 'items', 'picks', 'patch', 'cap', 'order', 'minSecs', 'secs', 'text', 'add', 'htd', 'budget', 'spots', 'tok', 'name', 'on', 'how', 'why', 'teams', 'pool', 'calls', 'caps', 'pids', 'sigs', 's', 'off', 'open'];
  const types = ['nominate', 'bid', 'max', 'pass', 'chat', 'queue', 'call', 'cm.settings', 'cm.call', 'cm.calls', 'cm.sync', 'cm.pause', 'cm.resume', 'cm.undo', 'cm.void', 'cm.unsell', 'cm.assign', 'cm.fixsale', 'cm.team', 'cm.clock', 'cm.turn', 'cm.order', 'cm.bid', 'cm.max', 'cm.nominate', 'cm.pool', 'cm.entered', 'cm.msg', 'constructor', '__proto__'];
  const base = { pid: 'p2', lot: 'L1', team: 'B', amt: 200 }, bad = [];
  types.forEach((type) => keys.forEach((k) => odd.forEach((v) => {
    const X = JSON.parse(JSON.stringify(S)); if (type === 'cm.resume') X.paused = { at: T0, why: '', rem: {}, turn: 0 };
    const cm = /^cm/.test(type) ? 1 : 0, was = JSON.stringify(X);
    try {
      const r = A.apply(X, { at: T0 + 5e3, by: { t: cm ? null : 'C', c: cm }, a: Object.assign({}, base, { type, [k]: v }) });
      if (!r.ok && JSON.stringify(X) !== was) bad.push(type + ' ' + k + ': refused but changed');
      if (X.lots.some((l) => !/^p\d+$/.test(l.pid) || !(l.ends > 0)) || Object.keys(X.pool).some((p) => !X.pool[p] || !X.pool[p].n)) bad.push(type + ' ' + k + '=' + (typeof v === 'string' ? v.slice(0, 20) : typeof v) + ': a broken lot or player');
    } catch (e) { bad.push(type + ' ' + k + '=' + (typeof v === 'string' ? v.slice(0, 20) : typeof v) + ' threw ' + e.message); }
  })));
  // the same inside a list or a player, with contract calls still to make, and no amount that breaks the sums
  const C = mkCalls(), inside = (v) => [[{ type: 'cm.calls', picks: [{ pid: 'r1', y: v }] }, 1], [{ type: 'cm.calls', picks: [{ pid: 'r1', y: 1, a: v }] }, 1], [{ type: 'cm.calls', picks: [v] }, 1], [{ type: 'cm.call', pid: 'r1', y: v }, 1], [{ type: 'call', pid: 'r1', y: v }],
    [{ type: 'cm.entered', pids: [v] }, 1], [{ type: 'cm.entered', pids: ['p1'], sigs: [v] }, 1], [{ type: 'queue', items: [{ pid: 'p1', amt: v }, v] }], [{ type: 'cm.assign', pid: 'p1', team: 'B', amt: v, force: 1 }, 1]].concat(['id', 'n', 'pos', 'nhl', 'age', 'v', 'htd', 'from', 'note'].map((k) => [{ type: 'cm.pool', add: Object.assign({ id: 'z1', n: 'Zed' }, { [k]: v }) }, 1]));
  const finite = (x) => typeof x === 'number' ? isFinite(x) : !x || typeof x !== 'object' || Object.values(x).every(finite);
  odd.forEach((v) => inside(v).forEach(([a, cm]) => {
    const X = JSON.parse(JSON.stringify(C)), was = JSON.stringify(X), what = JSON.stringify(a).slice(0, 90);
    try { const r = A.apply(X, { at: T0 + 5e3, by: { t: cm ? null : 'A', c: cm || 0 }, a }); if (!r.ok && JSON.stringify(X) !== was) bad.push(what + ': refused but changed'); if (!finite(X)) bad.push(what + ': a sum that isn\'t a number'); if (r.ok) A.view(X, 'A'); } catch (e) { bad.push(what + ' threw ' + e.message); }
  }));
  eq(bad.slice(0, 12), [], 'odd input: every one answered, nothing half done');
  no(go(S, T0 + 1e3, 'B', { type: 'nominate', pid: 'constructor', amt: 100 }), 'odd input: "constructor" isn\'t a player'); no(go(S, T0 + 1e3, 'B', { type: 'max', pid: '__proto__', amt: 100 }), 'odd input: nor is "__proto__"');
  no(go(S, T0 + 1e3, null, { type: 'cm.settings', patch: { constructor: 5, firstSeason: ['2027-28'] } }, 1), 'odd input: settings', /First season/);
  ['constructor', '__proto__', 'toString'].forEach((z) => no(go(S, T0 + 1e3, null, { type: 'cm.settings', patch: { sleep: { on: true, from: 0, to: 480, tz: z } } }, 1), 'odd input: "' + z + '" is no time zone (it passed, and every move and clock after it failed)', /Unknown time zone/));
  eq([['Nils Kjær', 'Nils Kjaer'], ['Jan Weiß', 'JAN WEISS'], ['Þór Eiðsson', 'Thor Eidsson'], ['Łukasz Đurić', 'Lukasz Duric'], ['Jørgen Œst', 'Jorgen Oest'], ['Jan WEIẞ', 'Jan Weiss']].filter((x) => A.plain(x[0]) !== A.plain(x[1])), [], 'a name is the same one, however its letters are typed');
  no(A.apply(S, { at: T0 + 1e3, by: {}, a: { type: 'chat', text: 'hello' } }), 'odd input: a guest can\'t write', /Sign in/);
})();

// a player let go, then sold before the start: his team can't take the call back, and HQ's refresh keeps his name
(function () {
  const S = mkCalls(), cm = (at, a) => go(S, at, null, a, 1);
  must(go(S, T0 + 1, 'A', { type: 'call', pid: 'r1', y: 0 }), 'sold before the start: r1 let go');
  must(cm(T0 + 2, { type: 'cm.assign', pid: 'r1', team: 'C', amt: 300 }), 'sold before the start: and sold to C');
  must(cm(T0 + 2, { type: 'cm.assign', pid: 'p2', team: 'C', amt: 200 }), 'sold before the start: p2 too');
  no(go(S, T0 + 3, 'A', { type: 'call', pid: 'r1', y: null }), 'sold before the start: the call can\'t be taken back', /already sold/);
  eq([!!S.pool.r1, A.audit(S)], [true, []], 'sold before the start: still in the list, sums fine');
  const F = mkCalls(), raw = (c) => ({ id: c.id, t: c.t, n: c.n, pos: c.pos, nhl: c.nhl, age: c.age, v: c.v, htd: c.htd, kind: c.kind, sal: c.sal, opts: c.opts, proj: c.proj, base: c.base });
  const hq = { type: 'cm.sync', teams: F.teams.map((x) => ({ t: x.t, spots: x.spots, cap: x.cap })), pool: Object.values(F.pool).filter((p) => p.id !== 'p2'), calls: F.calls.map(raw) };
  must(cm(T0 + 4, hq), 'sold before the start: HQ\'s refresh'); eq(A.results(S).map((r) => r.n), ['Rae RFA', 'Player 2'], 'sold before the start: both sales still say who');
  eq(A.audit(S), [], 'sold before the start: sums fine after the refresh');
  no(cm(T0 + 5, Object.assign({}, hq, { calls: hq.calls.concat([Object.assign({}, raw(F.calls[0]), { id: 'p2', n: 'Player 2' })]) })), 'sold before the start: a new call on a sold player', /already sold/);
})();

// decisions as people write them: every word has to be known and say the same thing, or it can't tell (never the wrong answer)
(function () {
  const say = [
    [1, ["Resign", "Re-sign", "RESIGN 3Y", "resign him for 2", "Keep him", "keeping", "Keeping him 2 years", "Kept", "Sign", "signing 3 years", "Signed 2 yrs", "Extend 4", "extending", "Extension 3 yrs", "Yes", "yep", "Yeah keep", "Y", "ELC 2 yrs", "2 year ELC", "RFA 3", "1", "3 yr", "bring back", "We'll keep him", "I will keep him", "definitely keep", "Retain", "6 yrs please", "RFA", "keeper", "re sign", "re–sign", "Yes 3", "yes please", "resign!!!", "*resign*"]],
    [0, ["Drop", "Dropping", "drop him", "Dropped", "Release", "releasing him", "Let go", "letting him go", "let him walk", "Walk", "walks", "UFA", "Cut", "cutting", "No", "Nope", "N", "no thanks", "not resigning", "not re-signing", "Won't keep", "won't be keeping", "Will not resign", "Decline", "Declined", "declining the option", "Don't resign", "dont sign", "did not re-sign", "Pass", "passing on him", "Not keeping", "bye", "buyout", "free agent", "goodbye", "not bringing him back", "never", "can't afford him", "No, release", "no - drop", "No, drop him", "Nah, let him walk", "pass, let him go", "I'm dropping him", "we are letting him go", "going to drop", "not to resign", "no longer keeping", "No resign", "released", "no way", "walk away", "buy out", "let expire", "expire", "Not worth it", "don’t keep", "won’t re-sign", "(drop)", "“Drop”"]],
    [-1, ["Not graduated", "not graduated yet", "hasn't graduated", "didn't graduate", "not grad"]],
    ['open', ["probably drop", "probably keep", "leaning keep", "leaning drop", "TBD", "tba", "?", "Unsure", "undecided", "not sure yet", "don't know", "dont know yet", "haven't decided", "have not decided", "idk", "No idea", "not decided", "no decision", "No answer", "waiting on him", "wait and see", "thinking", "Maybe keep", "pending", "didn't decide", "will decide later", "can't decide", "cannot decide yet", "do not know", "still deciding", "not yet", "N/A", "-", "ask me later", "not made", "no call made", "depends", "nothing yet", "none", "nothing"]],
    [null, ["I want to keep him", "want to resign for 3", "ok 2 years", "max term", "to the pool", "pool", "into the auction", "Keep or drop?", "resign or drop", "Resign / Drop", "keep, or let go if over 3M", "drop unless 1 year", "Keep if under $3M", "resign? ", "keep?", "drop?", "Drop ??", "no, keep him", "No drop", "No - resign", "Don't drop", "not dropping", "won't let him go", "never letting him go", "not going to release", "not going to drop him", "do not cut", "can't let him go", "not walking", "don't let him walk", "pass on dropping", "Not UFA", "yes drop", "Yes, let him go", "yes release", "sign and trade", "keep until trade", "Signed elsewhere", "cut to 1 year", "Let's keep him", "let me keep him", "let's resign 3", "let me think", "Trade", "trading him", "1-yr or drop", "2 or 3 years", "UFA or RFA", "RFA - decline", "RFA, not keeping", "ELC declined", "ELC1 | Drop", "RFA drop", "resign (not drop)", "keep, don't drop", "still a prospect", "stay in minors", "0", "0 years", "Releasing after 1", "keep 1 then drop", "sign him if cap allows", "Kept by Lions", "cut 2027", "drop to minors", "cutthroat", "yesterday", "dropkick", "No 2 yrs", "Not at 5.4", "Not for 3 years", "not 3 years, 2", "no more than 2 years", "not until August", "No, 3 years", "no change", "not letting go", "Not letting him walk", "Not a UFA", "franchise tag", "Drop, was 2yr", "Resign - he's not UFA", "✅", "❌", "x"]]];
  eq(say.reduce((o, g) => o.concat(g[1].filter((w) => A.readDecision(w) !== g[0]).map((w) => w + ' -> ' + A.readDecision(w) + ', not ' + g[0])), []), [], 'phrases: ' + say.reduce((n, g) => n + g[1].length, 0) + ' decisions read right');
  const S = mkCalls(), one = (t) => { const r = A.readCalls(S, t); return r.picks.length ? r.picks[0].y : r.need.length ? r.need[0].why : r.blank ? 'blank' : 'nothing'; };
  eq(one('Player,Decision\nRae RFA,Resign at 5.4'), 'kept, but for how many years?', 'paste: $5.4M is not 5 years');
  eq(one('Player,Decision,Years\nRae RFA,Resign 3,2'), 'the decision and the years column say different lengths', 'paste: two lengths');
  ok(/can't tell how many years/.test(one('Player,Decision,Years\nRae RFA,Resign,2-3')), 'paste: "2-3" years is asked about'); eq(one('Player,Decision,Years\nRae RFA,Resign,three years'), 3, 'paste: years in words');
  eq(one('Rae RFA\tDET\tD\tA\t23\t3.6\tRFA\t2\tDrop'), 0, 'paste: without headings, the old term beside a Drop isn\'t read as 2 years kept');
  ok(/can't tell/.test(one('Rae RFA\tDET\tResign\tnot dropping\tDrop')), 'paste: two decisions in one row are asked about');
  eq([one('Rae RFA\t3 yrs'), one('Rae RFA\t2'), one('Rae RFA\tDET\tD\tRFA')], [3, 2, 'blank'], 'paste: a length on its own, and a contract type is no decision');
})();

// turns: a team that can nominate again is put on the clock, and the clock stops while the board is full
(function () {
  const S = mk({ spots: 1, teams: ['A', 'B'], settings: { nomMode: 'turns', nomSecs: 600, openSecs: 3600, maxLots: 0 } }), cm = (at, a) => go(S, at, null, a, 1);
  must(cm(T0, { type: 'cm.start' }), 'turn clock: started'); must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'turn clock: A'); must(go(S, T0 + 1e3, 'B', { type: 'nominate', pid: 'p2', amt: 100 }), 'turn clock: B');
  A.tick(S, T0 + 2 * H); eq([S.done.length, S.turn], [2, null], 'turn clock: everyone is full');
  must(cm(T0 + 3 * H, { type: 'cm.team', team: 'B', spots: 3 }), 'turn clock: B gets two spots'); ok(A.tick(S, T0 + 3 * H + 1e3), 'turn clock: the clock notices');
  eq(S.turn && S.order[S.turn.i], 'B', 'turn clock: B is on the clock without a lot having to close');
  must(go(S, T0 + 3 * H + 60e3, 'B', { type: 'nominate', pid: 'p3', amt: 100 }), 'turn clock: B nominates'); eq(S.order[S.turn.i], 'B', 'turn clock: B again');
  must(cm(T0 + 3 * H + 61e3, { type: 'cm.settings', patch: { maxLots: 1 } }), 'turn clock: one at a time from now'); A.tick(S, T0 + 3 * H + 62e3);
  ok(!A.tick(S, T0 + 3 * H + 15 * M) && S.turn.ends === 0, 'turn clock: no turn missed while the board is full');
  must(cm(T0 + 3 * H + 16 * M, { type: 'cm.settings', patch: { maxLots: 2 } }), 'turn clock: two at a time'); A.tick(S, T0 + 3 * H + 16 * M + 1e3); eq(S.turn.ends, T0 + 3 * H + 26 * M + 1e3, 'turn clock: B has its 10 minutes');
})();

// money and nominations stay right when settings change between a sale and its reopening, and when the commissioner nominates
(function () {
  const S = mk({ budget: 1000, spots: 2, htd: { 1: 'A' }, settings: { openSecs: 600, nomPerTeam: 1 } }), cm = (at, a) => go(S, at, null, a, 1);
  must(cm(T0, { type: 'cm.start' }), 'reopen cost: started'); must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 1000 }), 'reopen cost: A on p1 (pays 900, keeps 100)');
  must(cm(T0 + 1e3, { type: 'cm.nominate', team: 'A', pid: 'p2', amt: 100 }), 'reopen cost: the commissioner puts p2 up for A, which has no nominations left');
  A.tick(S, T0 + 11 * M); eq([S.tok.A, A.room(S, 'A').money], [1, 0], 'reopen cost: both sold, one nomination back (not two), no money left');
  must(cm(T0 + 12 * M, { type: 'cm.settings', patch: { htdPct: 0 } }), 'reopen cost: the discount off from now');
  const was = JSON.stringify(S); no(cm(T0 + 13 * M, { type: 'cm.unsell', lot: 'L1', how: 'reopen' }), 'reopen cost: at the full price A can\'t pay for both', /over its cap/);
  ok(JSON.stringify(S) === was, 'reopen cost: refused, nothing changed'); must(cm(T0 + 13 * M, { type: 'cm.settings', patch: { htdPct: 10 } }), 'reopen cost: the discount back');
  must(cm(T0 + 14 * M, { type: 'cm.unsell', lot: 'L1', how: 'reopen' }), 'reopen cost: now it reopens'); eq(A.audit(S), [], 'reopen cost: sums fine');
  const C = mkCalls(); must(go(C, T0, null, { type: 'cm.start', force: 1 }, 1), 'low cap: started'); must(go(C, T0, null, { type: 'cm.assign', pid: 'p1', team: 'B', amt: 300 }, 1), 'low cap: B has p1');
  no(go(C, T0 + 1, null, { type: 'cm.settings', patch: { caps: [400, 2100, 2200] } }, 1), 'low cap: a cap under B\'s commitments is asked about', /Team B/); must(go(C, T0 + 1, null, { type: 'cm.settings', patch: { caps: [400, 2100, 2200] }, force: 1 }, 1), 'low cap: anyway');
})();

// a hometown player won for less than the minimum bid, and the rest of what was kept for his spot spent since: the sale going (back up and lost, given
// back, moved to another team) leaves his team short, and it can't bid. The commissioner's question says how much; it is never refused
(function () {
  const mkS = (p2, set, o) => {
    const S = mk(Object.assign({ budget: 500, spots: 3, htd: { 1: 'A' }, settings: Object.assign({ openSecs: 600, extSecs: 60, nomPerTeam: 5 }, set || {}) }, o || {})), cm = (at, a) => go(S, at, null, a, 1); must(cm(T0, { type: 'cm.start' }), 'short: started');
    must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'short: A opens p1'); A.tick(S, T0 + 11 * M); if (p2) must(go(S, T0 + 12 * M, 'A', { type: 'nominate', pid: 'p2', amt: p2 }), 'short: A on p2 at ' + p2); return S;
  };
  const S = mkS(310); eq([A.room(S, 'A').money, A.capFor(S, 'A', 'p3'), A.backShort(S, 'L1')], [100, 100, { t: 'A', name: 'Team A', short: 10, spots: 2, min: 100 }], 'short: p1 cost $0.9M, the $0.1M went to p2: without him A is $0.1M short for its two spots');
  for (const [what, a] of [['back up', { type: 'cm.unsell', lot: 'L1', how: 'reopen' }], ['given back', { type: 'cm.unsell', lot: 'L1', how: 'pool' }], ['moved to B', { type: 'cm.fixsale', lot: 'L1', team: 'B' }]]) {
    const X = JSON.parse(JSON.stringify(S)); must(go(X, T0 + 13 * M, null, a, 1), 'short: ' + what + ': not refused'); eq([A.capFor(X, 'A', 'p3'), A.audit(X)], [90, []], 'short: ' + what + ': A can\'t bid the minimum on anybody else');
    if (what === 'back up') must(go(X, T0 + 13 * M, 'B', { type: 'bid', lot: 'L1', amt: 110 }), 'short: B outbids A'); if (what !== 'moved to B') eq(A.capFor(X, 'A', 'p3'), 90, 'short: ' + what + ', without him: $0.9M at most');
    must(go(X, T0 + 14 * M, null, { type: 'cm.team', team: 'A', budget: 510 }, 1), 'short: $0.1M more budget'); eq(A.capFor(X, 'A', 'p3'), 100, 'short: ' + what + ': that puts it right');
    const Y = JSON.parse(JSON.stringify(X)); must(go(Y, T0 + 15 * M, null, { type: 'cm.team', team: 'A', budget: 500, spots: 2 }, 1), 'short: or a spot less'); eq(A.capFor(Y, 'A', 'p3'), 190, 'short: ' + what + ': that does too');
  }
  eq([A.backShort(mkS(0), 'L1'), A.backShort(mkS(300), 'L1'), A.backShort(mkS(305), 'L1').short], [null, null, 5], 'short: nothing spent, or nothing that was kept: no word of it; half of it: half');
  eq([A.backShort(mkS(300, { htdPct: 0 }), 'L1'), A.backShort(mkS(310, { reserve: false }), 'L1'), A.backShort(S, 'L2'), A.backShort(S, 'nobody')], [null, null, null, null], 'short: a player at the full price, no money kept for spots, a player who is up, no such sale: nothing');
  const D = JSON.parse(JSON.stringify(S)); A.tick(D, T0 + 30 * M); must(go(D, T0 + 31 * M, null, { type: 'cm.end' }, 1), 'short: over'); eq(A.backShort(D, 'L1'), null, 'short: with the auction over nobody bids any more: nothing');
})();

// the auction's own check of its sums (A.audit): each planted fault is found, and nothing the commissioner is allowed to do is taken for one
(function () {
  const S = mk({ htd: { 1: 'A', 4: 'B' }, budget: 3000, settings: { openSecs: 600, extSecs: 60, nomPerTeam: 3 } }), cm = (at, a) => must(go(S, at, null, a, 1), 'audit: ' + a.type), bad = (m, f, re, X) => { X = JSON.parse(JSON.stringify(X || S)); f(X, X.done.filter((d) => !d.ret && !d.void)); const r = A.audit(X); ok(r.length === 1 && re.test(r[0]), 'audit: ' + m + ': ' + JSON.stringify(r)); };
  cm(T0, { type: 'cm.start' }); must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 300 }), 'audit: p1'); must(go(S, T0, 'B', { type: 'nominate', pid: 'p2', amt: 500 }), 'audit: p2'); A.tick(S, T0 + H);
  cm(T0 + H, { type: 'cm.assign', pid: 'p3', team: 'C', amt: 50 }); eq([S.done.map((d) => [d.by, d.bid, d.pay, d.term]), A.audit(S)], [[['A', 300, 270, 2], ['B', 500, 500, 3], ['C', 50, 50, 1]], []], 'audit: three sales, one with the discount, one entered under the minimum: right');
  const said = (X, i, o) => Object.assign(X.log.filter((e) => e.k === 'sold')[i], o);
  bad('a wrong salary', (X, d) => { d[0].pay = 271; }, /^p1 costs A \$2\.71M/); bad('no discount', (X, d) => { d[0].pay = 300; d[0].htd = 0; }, /^p1 costs A \$3\.0M/); bad('a discount nobody has', (X, d) => { d[1].pay = 450; d[1].htd = 1; }, /^p2 costs B/);
  bad('a wrong salary in the history too', (X, d) => { d[1].pay = 490; said(X, 1, { pay: 490 }); }, /^p2 costs B \$4\.9M/); bad('a salary that is no number', (X, d) => { d[1].pay = null; }, /^p2 costs B/);
  bad('wrong years', (X, d) => { d[1].term = 4; }, /^p2 has 4 years/); bad('wrong years in the history too', (X, d) => { d[1].term = 2; said(X, 1, { term: 2 }); }, /^p2 has 2 years/); bad('no years', (X, d) => { d[2].term = 0; }, /^p3 has 0 years/);
  bad('a team there isn\'t', (X, d) => { d[1].by = 'Z'; }, /^p2 is sold to Z, no team here/); bad('no team at all', (X, d) => { d[1].by = null; }, /^p2 is sold to null, no team here/); bad('another team than the history says', (X, d) => { d[1].by = 'D'; }, /^p2 is sold to D for \$5\.0M, and the history says B, \$5\.0M/);
  bad('nominations under zero', (X) => { X.tok.D = -1; }, /^D has -1 nominations/); bad('half a nomination', (X) => { X.tok.D = 1.5; }, /^D has 1\.5 nominations/);
  // corrections, trades and rules changed after a sale: all allowed, and the sales from before stay as they were made
  cm(T0 + H + 1, { type: 'cm.fixsale', lot: S.done[0].id, amt: 450 }); eq(A.audit(S), [], 'audit: a price corrected by hand'); cm(T0 + H + 2, { type: 'cm.fixsale', lot: S.done.filter((d) => d.pid === 'p1' && !d.ret)[0].id, team: 'D' }); eq(A.audit(S), [], 'audit: moved to a team without the discount');
  cm(T0 + H + 3, { type: 'cm.fixsale', lot: S.done.filter((d) => d.pid === 'p2')[0].id, amt: 1200 }); cm(T0 + H + 4, { type: 'cm.assign', pid: 'p4', team: 'B', amt: 400 }); eq(A.audit(S), [], 'audit: a sale at $12.0M, and one to the hometown team');
  cm(T0 + H + 5, { type: 'cm.settings', force: 1, patch: { htdPct: 50, bands: [[100, null, 1]], minSalary: 20 } }); eq(A.audit(S), [], 'audit: another discount and other years from now on: the sales before keep theirs');
  bad('... and one of those with a wrong salary is still found', (X, d) => { d.filter((x) => x.pid === 'p4')[0].pay = 200; }, /^p4 costs B \$2\.0M/); cm(T0 + H + 6, { type: 'cm.unsell', lot: S.done.filter((d) => d.pid === 'p4')[0].id, how: 'reopen' }); eq(A.audit(S), [], 'audit: put back up'); A.tick(S, T0 + 4 * H);
  eq([S.done.filter((d) => d.pid === 'p4').map((d) => [d.pay, d.term]), A.audit(S)], [[[200, 1]], []], 'audit: ... and sold again, under the new rules'); bad('... at the old ones', (X, d) => { const x = d.filter((y) => y.pid === 'p4')[0]; x.pay = 360; }, /^p4 costs B/);
  cm(T0 + 4 * H, { type: 'cm.trade', sides: [{ t: 'B', pids: ['p4'] }, { t: 'C', pids: ['p3'] }] }); eq(A.audit(S), [], 'audit: traded since'); cm(T0 + 5 * H, { type: 'cm.team', team: 'D', tok: 0 }); cm(T0 + 5 * H, { type: 'cm.end' }); eq(A.audit(S), [], 'audit: over');
  // an old one: its history no longer goes back that far, or was kept with less in it
  const O = JSON.parse(JSON.stringify(S)); O.log = O.log.slice(-3); eq(A.audit(O), [], 'audit: the sales older than the history kept'); bad('... a salary over the winning bid', (X, d) => { d[0].pay = d[0].bid + 1; }, /costs/, O); bad('... a discount that isn\'t noted', (X, d) => { const x = d.filter((y) => y.pay === y.bid)[0]; x.pay--; }, /costs/, O);
  const P = JSON.parse(JSON.stringify(S)); P.log.forEach((e) => { delete e.pay; delete e.term; }); delete P.settings.minSalary; delete P.tok; eq(A.audit(P), [], 'audit: one from before the history had the salary');
})();

// the bid unit changed while a lot is up at a price between two units: the next bid shown is one that's taken
(function () {
  const S = mk({ settings: { nomPerTeam: 3 } }); must(go(S, T0, null, { type: 'cm.start' }, 1), 'unit change: started');
  must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 110 }), 'unit change: up at $1.1M'); must(go(S, T0, 'A', { type: 'max', pid: 'p1', amt: 310 }), 'unit change: A\'s max');
  must(go(S, T0 + 1, null, { type: 'cm.settings', patch: { unit: 25, step: 25 } }, 1), 'unit change: $0.25M units'); const L = S.lots[0];
  eq(A.nextBid(S, L), 150, 'unit change: the next bid is $1.5M, not $1.35M'); must(go(S, T0 + 2, 'B', { type: 'bid', lot: L.id, amt: A.nextBid(S, L) }), 'unit change: and it\'s taken');
  eq([L.by, L.bid], ['A', 175], 'unit change: A\'s max answers on a whole unit'); must(go(S, T0 + 3, 'B', { type: 'bid', lot: L.id, amt: 300 }), 'unit change: B at $3.0M'); eq([L.by, L.bid], ['A', 300], 'unit change: A\'s earlier max holds at $3.0M');
})();

// ------------------------------------------------------------------ random soak: 14 teams, invariants, replay
// (run twice: the default rules, then bigger steps, $0.1M units, a top bid and a cap per season with later seasons
// enforced, the commissioner moving the cap and the cap sheets now and then)
function soak(label, cfg) {
  let seed = cfg.seed;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const teams = ['ROO', 'TG', 'WA', 'BB', 'CE', 'SPG', 'G', 'H', 'I', 'J', 'K', 'L', 'MM', 'N'];
  const htd = {}; for (let i = 1; i <= 200; i += 7) htd[i] = teams[i % 14];
  const setup = { id: 'soak', settings: Object.assign({ openSecs: 6 * 3600, extSecs: 2 * 3600, nomPerTeam: 2, tokenTo: 'winner', maxLots: 25, sleep: { on: true, from: 0, to: 480, tz: 'America/New_York' } }, cfg.settings || {}),
    teams: teams.map((t, i) => Object.assign({ t, name: 'Team ' + t, budget: 800 + i * 150, spots: 3 + (i % 5) }, cfg.caps ? { cap: { com: [10000 - 800 - i * 150, 10500 - 600 - i * 170, 11000 - 200 * (i % 7), 0], adj: [] } } : {})), pool: [] };
  for (let i = 1; i <= 200; i++) setup.pool.push({ id: 'p' + i, n: 'Player ' + i, pos: 'F', htd: htd[i] });
  if (cfg.calls) setup.calls = Array.from({ length: 28 }, (_, i) => ({ id: 'c' + i, n: 'Call ' + i, t: teams[i % 14], kind: i % 3 ? 'rfa' : 'elc', opts: [[1, 120], [2, 180], [3, 260]], proj: i % 4, base: { c: i % 4 ? [100 + 20 * (i % 4), 100] : [], sp: i % 4 ? 1 : 0 } }));
  if (cfg.calls) setup.pool = setup.pool.concat(setup.calls.filter((c) => !c.proj).map((c) => ({ id: c.id, n: c.n, htd: c.t })));
  const S = A.create(JSON.parse(JSON.stringify(setup)), T0), recs = [];
  const run = (rec) => { recs.push(rec); return rec.tick ? A.tick(S, rec.at) : A.apply(S, rec); };
  if (cfg.calls) for (let i = 0; i < 20; i++) run({ at: T0, by: { t: teams[i % 14] }, a: { type: 'call', pid: 'c' + i, y: Math.floor(rnd() * 4) } });
  run({ at: T0, by: { c: 1 }, a: { type: 'cm.start', force: 1 } });
  let now = T0, okN = 0, refused = 0, lastBid = {};
  for (let k = 0; k < SOAK; k++) {
    now += Math.floor(rnd() * 25 * M);
    run({ at: now, tick: 1 });
    const t = pick(teams), r = rnd();
    let a;
    if (r < 0.25) { const p = 'p' + (1 + Math.floor(rnd() * 200)); a = { type: 'nominate', pid: p, amt: 100 + 10 * Math.floor(rnd() * 20), max: rnd() < 0.5 ? 100 + 10 * Math.floor(rnd() * 80) : undefined }; }
    else if (r < 0.3 && cfg.caps && S.lots.length) { const L = pick(S.lots); a = { type: 'bid', lot: L.id, amt: A.capFor(S, t, L.pid) }; }
    else if (r < 0.6 && S.lots.length) { const L = pick(S.lots); a = { type: 'bid', lot: L.id, amt: L.bid + 10 * (1 + Math.floor(rnd() * 15)) }; }
    else if (r < 0.85) { const L = S.lots.length && rnd() < 0.8 ? pick(S.lots) : null; a = { type: 'max', pid: L ? L.pid : 'p' + (1 + Math.floor(rnd() * 200)), amt: rnd() < 0.1 ? 0 : (L ? L.bid : 100) + 10 * Math.floor(rnd() * 60) }; }
    else if (r < 0.9 && S.lots.length) { a = { type: 'cm.undo', lot: pick(S.lots).id }; }
    else if (r < 0.92 && S.lots.length) { a = { type: 'cm.void', lot: pick(S.lots).id }; }
    else if (r < 0.94) { const d = S.done.filter((x) => !x.ret && !x.void), q = rnd(); if (d.length) a = q < 0.3 ? { type: 'cm.fixsale', lot: pick(d).id, team: pick(S.teams).t, amt: 100 + 10 * Math.floor(rnd() * 60) } : { type: 'cm.unsell', lot: pick(d).id, how: q < 0.65 ? 'pool' : 'reopen' }; }
    else if (r < 0.945) { const en = A.entries(S); if (en.length) a = { type: 'cm.entered', pids: [pick(en).pid], on: rnd() < 0.8 ? 1 : 0 }; }
    else if (r < 0.95) { a = cfg.caps && rnd() < 0.5 ? { type: 'cm.team', team: t, cap: { com: [10000 - 400 - Math.floor(rnd() * 2000), 9000 + Math.floor(rnd() * 1500), 10000 + Math.floor(rnd() * 1000), 0] } } : { type: 'cm.team', team: t, budget: 500 + Math.floor(rnd() * 2000) }; }
    else if (cfg.caps && r < 0.955) { a = { type: 'cm.settings', patch: { caps: [10000 + 10 * Math.floor(rnd() * 40), 10500, 11000, 11000] } }; }
    else if (r < 0.96) { a = { type: S.paused ? 'cm.resume' : 'cm.pause' }; }
    else if (r < 0.97) { a = { type: 'cm.settings', patch: { extSecs: 3600 + Math.floor(rnd() * 4) * 1800 } }; }
    else if (r < 0.985) { a = { type: 'queue', on: pick(['', 'now', 'now', 'late']), items: Array.from({ length: 1 + Math.floor(rnd() * 6) }, () => ({ pid: 'p' + (1 + Math.floor(rnd() * 200)), amt: rnd() < 0.3 ? 100 + 10 * Math.floor(rnd() * 20) : undefined })) }; }
    else if (r < 0.99 && cfg.calls) { a = { type: 'cm.call', pid: 'c' + Math.floor(rnd() * 28), y: Math.floor(rnd() * 4), force: rnd() < 0.1 ? 1 : undefined }; if (a.force) delete a.force; }
    else a = { type: 'chat', text: 'msg ' + k };
    if (!a) continue;
    const cm = /^cm\./.test(a.type);
    // remember each open lot's price before a manager's move: prices only go up (undo and take-down aside)
    S.lots.forEach((L) => { lastBid[L.id] = L.bid; });
    const res = run({ at: now, by: { t: cm ? null : t, c: cm ? 1 : 0 }, a: JSON.parse(JSON.stringify(a)) });
    if (res.ok) okN++; else refused++;
    const bad = A.audit(S);
    if (bad.length) { ok(false, label + ' step ' + k + ' ' + JSON.stringify(a) + ': ' + bad.join('; ')); break; }
    if (cfg.caps && res.ok && !cm && a.amt && S.settings.unit > 1) S.lots.forEach((L) => { if (L.bid % S.settings.unit) ok(false, label + ': a price off the unit on ' + L.id + ' at step ' + k); });
    if (!cm) S.lots.forEach((L) => { if (lastBid[L.id] !== undefined && L.bid < lastBid[L.id]) ok(false, label + ': price fell on ' + L.id + ' at step ' + k); });
    // nobody's standing max can beat the leader (the proxy settled every lot) unless the room is paused or asleep
    if (!S.paused && (S.settings.sleepBids || !A.asleep(S.settings, now))) S.lots.forEach((L) => {
      teams.forEach((u) => {
        if (u === L.by) return;
        const m = A.myMax(S, u, L.pid), eff = Math.min(m, A.capFor(S, u, L.pid));
        if (eff > L.bid) ok(false, label + ' step ' + k + ': ' + u + ' max ' + eff + ' beats ' + L.by + ' at ' + L.bid + ' on ' + L.id);
      });
    });
  }
  // close everything (the nomination queues off, or they'd keep putting players up), then the sums
  const byQ = S.lots.concat(S.done).length, offQ = teams.filter((t) => A.queue(S, t)).length;
  ok(offQ > 5 && byQ > 30, label + ': ' + offQ + ' teams used a nomination queue');
  teams.forEach((t) => run({ at: now, by: { t }, a: { type: 'queue', on: '', items: [] } }));
  run({ at: now + 30 * 86400e3, tick: 1 });
  if (S.paused) { run({ at: now + 30 * 86400e3, by: { c: 1 }, a: { type: 'cm.resume' } }); run({ at: now + 60 * 86400e3, tick: 1 }); }
  ok(S.lots.length === 0, label + ': every lot closed in the end');
  ok(A.audit(S).length === 0, label + ': final sums: ' + A.audit(S).join('; '));
  // sales made over the run (the commissioner's random give-backs take some back, so count the sales, not what stands)
  const sold = S.done.filter((d) => !d.ret && !d.void), sales = S.log.filter((e) => e.k === 'sold').length;
  ok(sales > 30, label + ': ' + sales + ' sales, ' + sold.length + ' standing (' + okN + ' moves taken, ' + refused + ' refused)');
  ok(okN > SOAK / 4, label + ': most moves were real');
  // replay: the records rebuild the same state
  const R = A.create(JSON.parse(JSON.stringify(setup)), T0);
  recs.forEach((rec) => { if (rec.tick) A.tick(R, rec.at); else A.apply(R, rec); });
  ok(JSON.stringify(R) === JSON.stringify(S), label + ': replaying ' + recs.length + ' records rebuilds the same state');
  // and a JSON round trip (the server's save) changes nothing
  const J = JSON.parse(JSON.stringify(S)); A.tick(J, now + 61 * 86400e3);
  ok(J.done.length === S.done.length, label + ': a saved copy carries on');
  ok(rulesHit(S, cfg), label + ': the run used the rules it was given');
}
function rulesHit(S, cfg) { return !cfg.caps || S.done.some((d) => !d.ret && !d.void && d.term > 1); }
soak('soak', { seed: 7 });
soak('soak (bid rules + cap)', { seed: 11, caps: true, settings: { unit: 10, stepTiers: [[500, 20], [1000, 50]], maxBid: 1800, futureCap: 'block', caps: [10000, 10500, 11000, 11000] } });
soak('soak (contract calls, time added per bid)', { seed: 23, caps: true, calls: true, settings: { extMode: 'add', extSecs: 1800, extMax: 8 * 3600, caps: [10000, 10500, 11000, 11000] } });
soak('soak (turns, queues)', { seed: 31, settings: { nomMode: 'turns', nomSecs: 1200 } });

// ------------------------------------------------------------------ contract calls against players sold before the start
// the commissioner sells players directly before it opens (a sale agreed outside the room); the calls made after count them
(function () {
  // A: $20.0M cap, $10.4M on the books with r1 at HQ's projected two years ($5.4M), 5 open spots
  let S = mkCalls({ settings: { reserve: false } }); const cm = (at, a) => go(S, at, null, a, 1);
  must(cm(T0 + 1, { type: 'cm.assign', pid: 'p1', team: 'A', amt: 900 }), 'calls after a sale: p1 to A at $9.0M');
  eq(A.room(S, 'A').money, 60, 'calls after a sale: $0.6M left with r1 at two years');
  let was = JSON.stringify(S);
  no(go(S, T0 + 2, 'A', { type: 'call', pid: 'r1', y: 3 }), 'calls after a sale: three years at $7.4M is over', /Keeping Rae RFA for 3 years would put you over your cap or roster/);
  no(go(S, T0 + 2, 'A', { type: 'call', pid: 'e1', y: 1 }), 'calls after a sale: nor can it keep its ELC too', /over your cap or roster/);
  no(cm(T0 + 2, { type: 'cm.call', pid: 'r1', y: 3 }), 'calls after a sale: the commissioner is told as well', /over its cap or roster with the players it has won: tick "anyway"/);
  no(cm(T0 + 2, { type: 'cm.calls', picks: [{ pid: 'g1', y: 2 }, { pid: 'r1', y: 6 }] }), 'calls after a sale: a whole sheet too', /That puts Team A over/);
  ok(JSON.stringify(S) === was, 'calls after a sale: a refused call changes nothing');
  must(go(S, T0 + 3, 'A', { type: 'call', pid: 'r1', y: 1 }), 'calls after a sale: one year at $4.6M fits');
  must(go(S, T0 + 3, 'A', { type: 'call', pid: 'r1', y: 0 }), 'calls after a sale: or let him go');
  must(go(S, T0 + 3, 'A', { type: 'call', pid: 'e1', y: 3 }), 'calls after a sale: which makes room for the ELC');
  no(go(S, T0 + 4, 'A', { type: 'call', pid: 'r1', y: null }), 'calls after a sale: taking a call back is checked the same way', /Taking that back would put you over/);
  must(cm(T0 + 5, { type: 'cm.call', pid: 'r1', y: 3, force: 1 }), 'calls after a sale: the commissioner can, with "anyway"');
  must(go(S, T0 + 6, 'A', { type: 'call', pid: 'r1', y: 2 }), 'calls after a sale: a team that is over can still make a cheaper call, even if it stays over');
  ok(A.room(S, 'A').money < 0, 'calls after a sale: (it is)');
  no(go(S, T0 + 6, 'A', { type: 'call', pid: 'r1', y: 3 }), 'calls after a sale: not a dearer one', /over your cap or roster/);
  // spots: four players sold to a team with five, then one kept player fills it
  S = mkCalls({ setup: { pool: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].map((id) => ({ id, n: id })) } });
  ['p1', 'p2', 'p3', 'p4', 'p5'].forEach((pid) => must(cm(T0 + 1, { type: 'cm.assign', pid, team: 'B', amt: 100 }), 'calls after a sale: ' + pid + ' to B'));
  no(go(S, T0 + 2, 'B', { type: 'call', pid: 'g1', y: 2 }), 'calls after a sale: no spot left for the graduate', /over your cap or roster/);
  must(go(S, T0 + 2, 'B', { type: 'call', pid: 'g1', y: 0 }), 'calls after a sale: he can go');
  must(cm(T0 + 3, { type: 'cm.start', force: 1 }), 'calls after a sale: started'); eq(A.audit(S), [], 'calls after a sale: sums fine');
  // a team with nobody bought works its calls out freely, over the cap for a while or not
  S = mkCalls(); must(cm(T0 + 1, { type: 'cm.team', team: 'A', budget: 100 }), 'calls, nobody bought: a small budget');
  must(go(S, T0 + 2, 'A', { type: 'call', pid: 'r1', y: 6 }), 'calls, nobody bought: nothing is refused'); ok(A.room(S, 'A').money < 0, 'calls, nobody bought: (over for now)');
  // later seasons, where the league refuses going over them
  S = mkCalls({ settings: { futureCap: 'block', caps: [3000, 1500, 1500] } });
  must(cm(T0 + 1, { type: 'cm.assign', pid: 'p1', team: 'A', amt: 500 }), 'calls after a sale, later seasons: p1 to A for 3 years');
  no(go(S, T0 + 2, 'A', { type: 'call', pid: 'r1', y: 3 }), 'calls after a sale, later seasons: three years runs over the second season\'s cap', /over your cap or roster/);
  must(go(S, T0 + 2, 'A', { type: 'call', pid: 'r1', y: 1 }), 'calls after a sale, later seasons: one year doesn\'t');
})();

// ------------------------------------------------------------------ turns: moved during a pause; a team filled by the lot that just went up
(function () {
  const S = mk({ settings: { nomMode: 'turns', nomSecs: 600 } }), cm = (at, a) => go(S, at, null, a, 1);
  must(cm(T0, { type: 'cm.start' }), 'turn in a pause: start, A on the clock');
  must(cm(T0 + 9 * M, { type: 'cm.pause' }), 'turn in a pause: paused with a minute left');
  must(cm(T0 + H, { type: 'cm.turn', team: 'C' }), 'turn in a pause: handed to C'); must(cm(T0 + 2 * H, { type: 'cm.resume' }), 'turn in a pause: resumed');
  eq([S.order[S.turn.i], S.turn.ends - (T0 + 2 * H)], ['C', 600e3], 'turn in a pause: C has the full ten minutes, not A\'s last one');
  must(cm(T0 + 2 * H + 4 * M, { type: 'cm.pause' }), 'turn in a pause: paused again'); must(cm(T0 + 3 * H, { type: 'cm.resume' }), 'turn in a pause: resumed, same team');
  eq([S.order[S.turn.i], S.turn.ends - (T0 + 3 * H)], ['C', 360e3], 'turn in a pause: the same team keeps the six minutes it had');
  // B, next up with one spot, has a max on the player A puts up: he takes B's last spot, so the turn goes on to C at once
  const F = mk({ settings: { nomMode: 'turns', nomSecs: 600 } });
  must(go(F, T0, null, { type: 'cm.team', team: 'B', spots: 1 }, 1), 'turn, full: B has one spot'); must(go(F, T0, 'B', { type: 'max', pid: 'p1', amt: 500 }), 'turn, full: and a max on p1');
  must(go(F, T0, 'A', { type: 'queue', on: 'now', items: [{ pid: 'p1' }] }), 'turn, full: A has p1 queued'); must(go(F, T0, null, { type: 'cm.start' }, 1), 'turn, full: start');
  ok(A.tick(F, T0 + 1e3), 'turn, full: the queue puts p1 up'); eq([lotFor(F, 'p1').by, F.order[F.turn.i]], ['B', 'C'], 'turn, full: B leads him and is skipped in the same move');
})();

// ------------------------------------------------------------------ a queue for "only if my turn runs out", with no turns
(function () {
  const S = mk({ settings: { nomMode: 'turns', nomSecs: 60 } }), cm = (at, a) => go(S, at, null, a, 1);
  must(go(S, T0, 'A', { type: 'queue', on: 'late', items: [{ pid: 'p1' }] }), 'late queue: set'); must(cm(T0, { type: 'cm.start' }), 'late queue: start');
  must(cm(T0 + 1e3, { type: 'cm.settings', patch: { nomMode: 'tokens' } }), 'late queue: the league goes to tokens');
  ok(/only if my turn runs out/.test(S.log[S.log.length - 1].x), 'late queue: the history says what that does to such a queue');
  A.tick(S, T0 + H); eq([S.lots.length, S.tok.A, A.queue(S, 'A').items.length], [0, 3, 1], 'late queue: nobody is put up, no nomination is spent, and the list is kept');
  must(cm(T0 + H, { type: 'cm.settings', patch: { nomMode: 'turns' } }), 'late queue: back to turns'); A.tick(S, T0 + H + 61e3);
  eq(S.lots.map((l) => l.nomBy + ':' + l.pid), ['A:p1'], 'late queue: works again as it was set');
  must(go(S, T0 + 2 * H, 'B', { type: 'queue', on: 'late', items: [{ pid: 'p2' }] }), 'late queue: B too'); must(cm(T0 + 2 * H, { type: 'cm.settings', patch: { nomMode: 'tokens' } }), 'late queue: tokens');
  must(go(S, T0 + 2 * H, 'B', { type: 'queue', on: 'now', items: [{ pid: 'p2' }] }), 'late queue: B chooses again'); A.tick(S, T0 + 2 * H + 1e3); ok(!!lotFor(S, 'p2'), 'late queue: and he goes up');
})();

// ------------------------------------------------------------------ private moves: nothing anyone else can see changes
(function () {
  const S = mk({ settings: { nomPerTeam: 3 } }), others = () => JSON.stringify(['B', 'C', 'D', null].map((t) => A.view(S, t)).concat([S.log, S.pv, S.ng])), n = () => A.view(S, 'A').my.n;
  must(go(S, T0, null, { type: 'cm.start' }, 1), 'private: start');
  must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'private: A puts p1 up'); must(go(S, T0, 'B', { type: 'bid', lot: 'L1', amt: 110 }), 'private: B leads'); must(go(S, T0, 'A', { type: 'bid', lot: 'L1', amt: 150 }), 'private: A leads again');
  const was = others(), quiet = (a, m) => { const k = n(); must(go(S, T0 + 5e3, 'A', a), 'private: ' + m); ok(others() === was, 'private: ' + m + ': no other team can tell'); eq(n(), k + 1, 'private: ' + m + ': A\'s own number moves'); };
  quiet({ type: 'max', pid: 'p1', amt: 900 }, 'a max on a player it leads');
  for (let i = 0; i < 14; i++) quiet({ type: 'max', pid: 'p1', amt: 910 + 10 * i }, 'raised, time ' + (i + 1));
  quiet({ type: 'max', pid: 'p1', amt: 0 }, 'cleared');
  quiet({ type: 'max', pid: 'p9', amt: 300 }, 'a max on a player not up yet');
  quiet({ type: 'queue', on: '', items: [{ pid: 'p9' }] }, 'a queue'); quiet({ type: 'queue', on: 'late', items: [{ pid: 'p9' }, { pid: 'p8', amt: 150 }] }, 'a queue changed');
  ok(!A.tick(S, T0 + 6e3) && others() === was, 'private: the next clock tick says nothing either');
  must(go(S, T0 + 7e3, null, { type: 'cm.undo', lot: 'L1' }, 1), 'private: the last bid can still be undone after all those'); eq([S.lots[0].by, S.lots[0].bid], ['B', 110], 'private: back to B');
  must(go(S, T0 + 8e3, null, { type: 'cm.undo', lot: 'L1' }, 1), 'private: and the one before'); eq([S.lots[0].by, S.lots[0].bid], ['A', 100], 'private: back to the opening bid');
  // a max too small to afford is private; one that bids is public
  const v0 = S.v; must(go(S, T0 + 9e3, null, { type: 'cm.team', team: 'C', spots: 0 }, 1), 'private: C full'); const v1 = S.v, b = JSON.stringify([A.view(S, 'A'), A.view(S, 'B')]);
  must(go(S, T0 + 9e3, 'C', { type: 'max', pid: 'p1', amt: 400 }), 'private: C\'s max can\'t bid yet'); ok(v1 === v0 + 1 && S.v === v1 && JSON.stringify([A.view(S, 'A'), A.view(S, 'B')]) === b, 'private: so nobody sees it');
  must(go(S, T0 + 9e3, 'B', { type: 'max', pid: 'p1', amt: 400 }), 'private: B\'s bids'); ok(S.v === v1 + 1 && S.lots[0].by === 'B', 'private: and everyone sees that');
})();

// ------------------------------------------------------------------ calls from a sheet with Resign and Drop tick boxes
(function () {
  const S = mkCalls(), rd = (t) => { const r = A.readCalls(S, t); return [r.picks.map((p) => [p.pid, p.y]), r.need.map((n) => n.pid + ': ' + n.why), r.miss, r.blank]; };
  eq(rd('Player\tGM\tResign\tDrop\tYears\nRae RFA\tA\tTRUE\tFALSE\t3\nEmile Elan\tA\tFALSE\tTRUE\t\nGus Grad\tB\tFALSE\tFALSE\t'), [[['r1', 3], ['e1', 0]], [], [], 1], 'ticks: Google\'s TRUE/FALSE: one ticked is the decision, none is no decision yet');
  ['x', 'X', '✓', '✔️', '☑', '✅', 'yes', 'Yes', 'TRUE', 'true'].forEach((t) => eq(rd('Player,Resign,Drop,Years\nRae RFA,,' + t + ',\nEmile Elan,' + t + ',,2')[0], [['r1', 0], ['e1', 2]], 'ticks: "' + t + '" is a tick'));
  eq(rd('Player\tRe-sign?\tDrop?\nRae RFA\tTRUE\tTRUE\nEmile Elan\tTRUE\tFALSE\nGus Grad\t✗\t\nSomeone Else\tTRUE\tFALSE'),
    [[], ['r1: both Resign and Drop are ticked: enter it by hand', 'e1: kept, but for how many years?', 'g1: can\'t tell what "✗" under Resign means: enter it by hand'], ['Someone Else'], 0], 'ticks: both, a cross and a Resign without its years are asked about, never guessed');
  eq(rd('Player\tResign\tDrop\tTerm Length\tTerm\nRae RFA\tTRUE\tFALSE\t2\t2'), [[], ['r1: kept, but for how many years?'], [], 0], 'ticks: "Term Length" and "Term" may be the old deal, so the years are asked');
  eq(rd('Player\tResign\tDrop\tYears\nRae RFA\tFALSE\tFALSE\t3'), [[], ['r1: a length, but neither Resign nor Drop is ticked'], [], 0], 'ticks: a length with no box ticked is asked about');
  eq(rd('Player\tResign\tDrop\tNew Salary\nRae RFA\tx\t\t7.4\nEmile Elan\t2 yrs\t\t'), [[['r1', 3], ['e1', 2]], [], [], 0], 'ticks: the years from the salary, or typed in the Resign box');
  eq(rd('Player\tDecision\t\n\tResign\tDrop\nRae RFA\tFALSE\tTRUE'), [[['r1', 0]], [], [], 0], 'ticks: Resign and Drop on a second heading row under "Decision"');
  eq(rd('Player\tDecision\tResign\tDrop\tYears\nRae RFA\tDrop\tTRUE\tFALSE\t3\nEmile Elan\tResign\tTRUE\tFALSE\t2')[0], [['e1', 2]], 'ticks: a Decision that says otherwise is asked about');
  eq(rd('Rae RFA\tTRUE\tFALSE'), [[], ['r1: can\'t tell which box is ticked: copy the heading row (Player, Resign, Drop) too'], [], 0], 'ticks: without headings it can\'t tell which box');
  eq(rd('Player\tResign\nRae RFA\tno\nEmile Elan\t2 years\nGus Grad\tFALSE'), [[['r1', 0], ['e1', 2]], [], [], 1], 'ticks: a Resign column alone, in words; an empty box is no decision');
})();

// ------------------------------------------------------------------ the preview of HQ's changes: every budget before and after
(function () {
  const hqOf = () => { const f = mkCalls(); return { teams: f.teams.map((x) => ({ t: x.t, spots: x.hq.spots, cap: { com: x.hq.com, adj: x.hq.adj, dead: [0, 0, 0], sheet: x.cap.sheet } })), pool: Object.keys(f.pool).map((k) => f.pool[k]), calls: f.calls.map((c) => Object.assign({}, c, { pick: undefined })) }; };
  const S = mkCalls();
  const same = (label, a) => {   // the page (a view) and the engine say the same, and it's what the real thing does
    const v = A.view(S, null), P = JSON.parse(JSON.stringify(S.pool)), page = A.syncPreview(A.fromView(JSON.parse(JSON.stringify(v)), P), a, T0 + 50), s0 = JSON.stringify(S), eng = A.syncPreview(S, a, T0 + 50);
    ok(JSON.stringify(S) === s0, label + ': a preview changes nothing'); eq(page, eng, label + ': the page works out what the engine does');
    const C = JSON.parse(s0); must(go(C, T0 + 50, null, Object.assign({ type: 'cm.sync' }, a), 1), label + ': brought in');
    eq(eng.teams.map((x) => [x.t, x.b1, x.s1]), C.teams.map((x) => [x.t, x.budget, x.spots]), label + ': every budget and open spot as it then is');
    return { r: eng, C };
  };
  must(go(S, T0 + 1, 'A', { type: 'call', pid: 'r1', y: 1 }), 'preview: a call made');
  must(go(S, T0 + 1, 'B', { type: 'call', pid: 'g1', y: 2 }), 'preview: and another');
  const a0 = S.teams[0].budget;
  must(go(S, T0 + 2, null, { type: 'cm.team', team: 'A', budget: a0 - 300, spots: S.teams[0].spots + 1 }, 1), 'preview: A\'s budget typed by hand');
  must(go(S, T0 + 2, null, { type: 'cm.team', team: 'C', cap: { com: [600, 500, 500] } }, 1), 'preview: C\'s cap sheet corrected by hand');
  let x = same('preview, nothing new', hqOf());
  ok(x.r.teams.every((t) => t.b0 === t.b1 && t.s0 === t.s1 && !t.over && !t.full) && !x.r.again.length, 'preview: the same data moves no budget');
  eq(x.r.teams.map((t) => t.own), [-300, 0, 500 - 600], 'preview: what the commissioner set by hand, team by team');
  const n = hqOf(); n.teams[0].cap.com = n.teams[0].cap.com.map((c, i) => c - (i ? 0 : 195)); n.teams[1].cap.adj = [50 + 25];
  x = same('preview, a trade', n);
  eq([x.r.teams[0].b0, x.r.teams[0].b1, x.r.teams[0].own], [a0 - 300, a0 - 300 + 195, -300], 'preview: a hand-set budget moves with HQ\'s number, and the preview says by how much');
  ok(new RegExp('budget, set by hand, .* → .*less \\$3\\.0M').test(x.C.log[x.C.log.length - 1].x), 'preview: the history says so too: ' + x.C.log[x.C.log.length - 1].x);
  n.calls[0].t = 'B'; x = same('preview, a call\'s player traded and a new cap', Object.assign({ caps: [2050, 2100, 2200] }, n));
  eq(x.r.again, ['Rae RFA'], 'preview: names the calls that have to be made again');
  n.teams[2].cap.com = [2300, 500, 500]; n.teams[2].spots = -1; x = same('preview, a team over', n);
  eq([x.r.teams[2].over, x.r.teams[2].full], [2300 + 100 - 2000, 1], 'preview: says a team would be over its cap (its own $1.0M correction included) and its roster');
  // budgets typed in directly (no cap set) follow HQ's salaries and traded cap by the same amount
  const F = mkCalls({ settings: { caps: [] } }), h1 = hqOf(); F.teams.forEach((t, i) => { t.budget = 900 + i; }); h1.teams[0].cap.com[0] += 120; h1.teams[1].cap.adj = [250, 0, 0];
  must(go(F, T0 + 1, 'A', { type: 'call', pid: 'r1', y: 1 }), 'preview: typed budgets: a call made'); const f0 = F.teams.map((t) => t.budget);
  must(go(F, T0 + 2, null, Object.assign({ type: 'cm.sync' }, h1), 1), 'preview: typed budgets: brought in');
  eq(F.teams.map((t, i) => t.budget - f0[i]), [-120, 200, 0], 'preview: a typed budget follows a salary taken on and cap space traded for');
  const vA = A.view(S, 'B'); ok(vA.teams[0].hq === undefined && vA.calls[0].base === undefined && vA.teams[1].own === undefined, 'preview: a view still has no HQ baseline, only a hand-set difference where there is one');
  ok(/don't match/.test(A.syncPreview(S, { teams: n.teams.slice(1), pool: [], calls: [] }, T0).err), 'preview: says why it can\'t');
})();

// ---------------------------------------------------------------- the overnight pause over a daylight-saving change, against
// a walk through every minute (a pause that starts or ends inside the missing or the repeated hour came out 30 to 60 minutes off)
(() => {
  const bad = []; let n = 0;
  for (const [tz, d0] of [['America/New_York', '2027-03-13T12:00:00Z'], ['America/New_York', '2027-11-06T12:00:00Z'], ['Europe/Stockholm', '2027-03-27T12:00:00Z'], ['Europe/Stockholm', '2027-10-30T12:00:00Z']]) {
    for (const [from, to] of [[0, 480], [1380, 420], [60, 180], [90, 150], [30, 90], [120, 480]]) {
      const set = { sleep: { on: true, from, to, tz } }, t0 = Date.parse(d0), aw = [];
      for (let i = 0; i < 2880; i++) aw.push(!A.asleep(set, t0 + i * 6e4));
      for (const s0 of [0, 600, 845, 960, 1075, 1100, 1139]) for (const mins of [1, 45, 300, 900]) {
        let left = mins, i = s0, c = 0; while (i < 2880 && left > 0) { if (aw[i]) { left--; c++; } i++; }
        if (left) continue;
        const at = t0 + s0 * 6e4, end = t0 + i * 6e4, got = A.addAwake(set, at, mins * 6e4), btw = A.awakeBetween(set, at, end); n++;
        if (got !== end || btw !== c * 6e4) bad.push([tz, d0.slice(0, 10), from + '-' + to, '+' + s0, mins + ' min:', (got - end) / 6e4, btw / 6e4 - c].join(' '));
      }
    }
  }
  ok(n > 600 && !bad.length, n + ' clocks over the daylight-saving changes come out to the minute: ' + bad.slice(0, 5).join('; '));
})();

// a sale reopened after its nomination was spent on somebody else: no nomination comes out of nowhere
(function () {
  ['nominator', 'winner'].forEach((to) => {
    const S = mk({ settings: { openSecs: 600, extSecs: 60, nomPerTeam: 1, tokenTo: to } }), cm = (at, a) => go(S, at, null, a, 1), held = () => S.teams.reduce((n, x) => n + S.tok[x.t], 0) + S.lots.filter((l) => !l.noTok).length;
    must(cm(T0, { type: 'cm.start' }), 'spent: started'); const all = held();
    must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'spent: A on p1'); A.tick(S, T0 + 11 * M);
    must(go(S, T0 + 12 * M, 'A', { type: 'nominate', pid: 'p2', amt: 100 }), 'spent: sold, and A spends the nomination it got back on p2');
    must(cm(T0 + 13 * M, { type: 'cm.unsell', lot: 'L1', how: 'reopen' }), 'spent: p1 reopened'); eq([S.tok.A, held()], [0, all], 'spent (' + to + '): still as many nominations as before');
    A.tick(S, T0 + 40 * M); eq([S.tok.A, held(), S.done.length], [1, all, 2], 'spent (' + to + '): both sold, A has its one nomination, not two');
    must(cm(T0 + 41 * M, { type: 'cm.unsell', lot: 'L2', how: 'reopen' }), 'spent: p2 reopened, his nomination not spent'); eq([S.tok.A, held()], [0, all], 'spent (' + to + '): taken back');
    must(cm(T0 + 42 * M, { type: 'cm.void', lot: 'L2' }), 'spent: and taken down'); eq([S.tok.A, held()], [1, all], 'spent (' + to + '): given back once');
  });
})();

// a cap sheet that puts a team further over a later season than it is needs "anyway", like one that puts it over
(function () {
  const S = mk({ settings: { caps: [2000, 2000, 2000], futureCap: 'block' } }), cm = (at, a) => go(S, at, null, a, 1);
  S.teams.forEach((x) => { x.cap = { com: [1000, 1900, 0], adj: [0, 0, 0] }; x.budget = 1000; });
  must(cm(T0, { type: 'cm.assign', pid: 'p1', team: 'A', amt: 400, force: 1 }), 'further over: A over its second season, anyway'); eq(A.seasonRoom(S, 'A', 1), -300, 'further over: by $3.0M');
  const was = JSON.stringify(S); no(cm(T0, { type: 'cm.team', team: 'A', cap: { com: [1000, 1950, 0] } }), 'further over: a cap sheet that takes $0.5M more there', /over the .* cap .*anyway/); ok(JSON.stringify(S) === was, 'further over: refused, nothing changed');
  must(cm(T0, { type: 'cm.assign', pid: 'p2', team: 'B', amt: 1100, force: 1 }), 'further over: B over its first season, anyway'); S.teams[1].cap.com = [1000, 800, 0]; S.teams[2].cap.com = S.teams[3].cap.com = [1000, 0, 0]; eq([A.room(S, 'B').money, A.futureOver(S, 'B')], [-100, []], 'further over: and over no later one');
  no(cm(T0, { type: 'cm.settings', patch: { caps: [2000, 1850, 2000] } }), 'further over: a new cap that puts it over the second too asks', /That puts Team B over the cap/);
  must(cm(T0, { type: 'cm.settings', patch: { caps: [1990, 2000, 2000] } }), 'further over: one that doesn\'t goes through'); must(cm(T0, { type: 'cm.settings', patch: { caps: [2000, 2000, 2000] } }), 'further over: and back');
  must(cm(T0, { type: 'cm.team', team: 'A', cap: { com: [1000, 1850, 0] } }), 'further over: one that leaves it less over is fine'); must(cm(T0, { type: 'cm.team', team: 'A', cap: { com: [1000, 1950, 0] }, force: 1 }), 'further over: anyway');
})();

// a max typed with a nomination or a bid replaces one set before, a lower one too (it kept bidding up to the old one)
(function () {
  const S = mk(); must(go(S, T0, 'A', { type: 'max', pid: 'p1', amt: 1000 }), 'typed max: $10.0M set before he is up'); must(go(S, T0, 'A', { type: 'max', pid: 'p2', amt: 1000 }), 'typed max: and on another');
  must(go(S, T0, null, { type: 'cm.start' }, 1), 'typed max: start'); must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100, max: 500 }), 'typed max: A puts him up with a max of $5.0M');
  must(go(S, T0 + 1, 'B', { type: 'bid', lot: lotFor(S, 'p1').id, amt: 600 }), 'typed max: B bids $6.0M'); eq([S.maxes.A.p1.a, lotFor(S, 'p1').by, lotFor(S, 'p1').bid], [500, 'B', 600], 'typed max: A stops at the $5.0M it typed, not the $10.0M before');
  must(go(S, T0 + 2, 'A', { type: 'max', pid: 'p1', amt: 900 }), 'typed max: A up to $9.0M'); must(go(S, T0 + 3, 'B', { type: 'max', pid: 'p1', amt: 1200 }), 'typed max: B past it');
  must(go(S, T0 + 4, 'B', { type: 'nominate', pid: 'p3', amt: 100 }), 'typed max: B puts p3 up'); must(go(S, T0 + 5, 'A', { type: 'max', pid: 'p3', amt: 400 }), 'typed max: A leads p3'); must(go(S, T0 + 6, 'C', { type: 'max', pid: 'p3', amt: 700 }), 'typed max: C takes it');
  must(go(S, T0 + 7, 'A', { type: 'bid', lot: lotFor(S, 'p3').id, amt: 500, max: 600 }), 'typed max: a bid with a max'); eq([S.maxes.A.p3.a, lotFor(S, 'p3').by, lotFor(S, 'p3').bid], [600, 'C', 610], 'typed max: with a bid too');
  must(go(S, T0 + 8, 'D', { type: 'max', pid: 'p2', amt: 300 }), 'typed max: D waits for p2'); must(go(S, T0 + 9, null, { type: 'cm.nominate', team: 'A', pid: 'p2', amt: 100 }, 1), 'typed max: put up with none typed'); eq([S.maxes.A.p2.a, lotFor(S, 'p2').by, lotFor(S, 'p2').bid], [1000, 'A', 310], 'typed max: with none typed, the one set before stays');
})();

// a nomination queue when what it was made for changes: a player HQ no longer has, a new minimum, unit or top bid. (He stayed
// on it, nobody went up, and every change the team made to its list was refused)
(function () {
  const S = mk({ settings: { caps: [2000, 2000, 2000], nomPerTeam: 3 } }), L = () => S.nq.A.items.map((i) => i.pid + (i.amt ? ' ' + i.amt : '')).join(), put = (items) => go(S, T0, 'A', { type: 'queue', on: 'now', items }), cm = (a) => go(S, T0, null, a, 1);
  must(put([{ pid: 'p1' }, { pid: 'p2', amt: 130 }, { pid: 'p3', amt: 480 }, { pid: 'p4', amt: 250 }]), 'queue, changes: four in it');
  const cap = () => ({ com: [0, 0, 0], adj: [0, 0, 0], dead: [0, 0, 0], sheet: [] });
  must(cm({ type: 'cm.sync', asof: '2027-06-28', teams: S.teams.map((x) => ({ t: x.t, spots: x.spots, cap: cap() })), pool: Object.keys(S.pool).filter((k) => k !== 'p1').map((k) => S.pool[k]), calls: [] }), 'queue, changes: HQ no longer has p1');
  eq(L(), 'p2 130,p3 480,p4 250', 'queue, changes: he is off the list'); must(put(S.nq.A.items.concat([{ pid: 'p5' }])), 'queue, changes: and the list takes another');
  must(cm({ type: 'cm.settings', patch: { minBid: 200, unit: 50, step: 50, maxBid: 400 } }), 'queue, changes: a higher minimum, steps of $0.5M, no more than $4.0M'); eq(L(), 'p2,p3 400,p4 250,p5', 'queue, changes: the opening bids follow');
  must(put(S.nq.A.items.concat([{ pid: 'p6' }])), 'queue, changes: and the list still takes another'); must(cm({ type: 'cm.start' }), 'queue, changes: start'); A.tick(S, T0 + 1000);
  eq(S.lots.map((l) => l.pid + ' ' + l.bid), ['p2 200', 'p3 400', 'p4 250'], 'queue, changes: and they go up');
})();

// lots are numbered from the backup on after a restore (or a test started over): a bid says whom it is for, so one from a room
// that hadn't caught up can't land on another player
(function () {
  const S0 = mk(); must(go(S0, T0, null, { type: 'cm.start' }, 1), 'lot numbers: start'); const R = JSON.parse(JSON.stringify(S0));   // the backup
  must(go(S0, T0 + 1, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'lot numbers: p1 up'); must(go(R, T0 + 9, 'C', { type: 'nominate', pid: 'p2', amt: 100 }), 'lot numbers: the backup put back, p2 up');
  const id = lotFor(S0, 'p1').id; eq(lotFor(R, 'p2').id, id, 'lot numbers: the same number again');
  no(go(R, T0 + 10, 'B', { type: 'bid', lot: id, pid: 'p1', amt: 800 }), 'lot numbers: a bid meant for p1', /bidding on him has closed/); no(go(R, T0 + 10, null, { type: 'cm.bid', team: 'B', lot: id, pid: 'p1', amt: 800 }, 1), 'lot numbers: the commissioner\'s too', /isn't up/);
  eq([lotFor(R, 'p2').by, lotFor(R, 'p2').bid], ['C', 100], 'lot numbers: p2 has no bid nobody meant'); must(go(R, T0 + 11, 'B', { type: 'bid', lot: id, pid: 'p2', amt: 110 }), 'lot numbers: one for p2 counts'); must(go(R, T0 + 12, 'D', { type: 'bid', lot: id, amt: 120 }), 'lot numbers: a page from before, without it, still bids');
})();

// the least time at a resume is for the team on the clock to nominate as well: with a second left when the server went away
// for 10 of them, its turn was gone before its room was back
(function () {
  const run = (secs, left) => { const S = mk({ settings: { nomMode: 'turns', nomSecs: 60 } }), cm = (at, a) => go(S, at, null, a, 1); must(cm(T0, { type: 'cm.start' }), 'turn back: start'); must(cm(T0 + 60e3 - left, { type: 'cm.pause', auto: 1 }), 'turn back: away'); must(cm(T0 + 80e3, { type: 'cm.resume', minSecs: secs }), 'turn back: back'); return S.turn.ends - T0 - 80e3; };
  eq([run(15, 1e3), run(15, 40e3), run(600, 1e3), run(0, 1e3)], [15e3, 40e3, 60e3, 1e3], 'turn back: 15 seconds at least; one with more keeps it; never more than a whole turn; none asked for, what was left');
})();

// the record that goes on the public site has no words anybody typed: the reasons for a pause or a correction were for the league
(function () {
  const S = mk({ settings: { nomPerTeam: 9 } }), why = 'zqx', cm = (a) => must(go(S, T0 + 5, null, a, 1), 'record: ' + a.type), up = (p) => must(go(S, T0 + 5, 'A', { type: 'nominate', pid: p, amt: 100 }), 'record: ' + p);
  cm({ type: 'cm.start' }); up('p1'); up('p2'); must(go(S, T0 + 5, 'B', { type: 'bid', lot: lotFor(S, 'p1').id, amt: 200 }), 'record: a bid'); cm({ type: 'cm.undo', lot: lotFor(S, 'p1').id, why }); cm({ type: 'cm.void', lot: lotFor(S, 'p2').id, why }); cm({ type: 'cm.void', lot: lotFor(S, 'p1').id, why });
  cm({ type: 'cm.pause', why }); cm({ type: 'cm.resume' }); ['p3', 'p4', 'p5'].forEach((p) => cm({ type: 'cm.assign', pid: p, team: 'B', amt: 100, why })); const id = (p) => S.done.find((d) => d.pid === p && !d.ret).id;
  cm({ type: 'cm.fixsale', lot: id('p3'), team: 'C', why }); cm({ type: 'cm.unsell', lot: id('p4'), how: 'pool', why }); must(go(S, T0 + 5, null, { type: 'chat', note: 1, text: why }, 1), 'record: an announcement'); cm({ type: 'cm.end' });
  const R = A.record(A.view(S, 'A'), S.pool, S.log), txt = JSON.stringify(R), F = A.fromRecord(txt); ok(S.log.filter((e) => (e.x || '').includes(why)).length >= 9, 'record: the room has the reasons'); ok(!txt.includes(why), 'record: the file for the site has none of them: ' + R.log.filter((e) => (e.x || '').includes(why)).map((e) => e.k));
  eq([R.log.filter((e) => e.k === 'bid').length, A.resultsCsv(F.S)], [1, A.resultsCsv(S)], 'record: the bids and the sales are all there');
})();

// a new overnight pause: every clock keeps the clock time it had left, the one an undone bid puts back and those in a pause too
(function () {
  const ON = { on: true, from: 0, to: 480, tz: 'America/New_York' }, OFF = Object.assign({}, ON, { on: false }), has = (S, at) => A.awakeBetween(S.settings, at, lotFor(S, 'p1').ends) / H;
  [[OFF, ON], [ON, OFF]].forEach(([was, now]) => [false, true].forEach((paused) => {
    const S = mk({ settings: { openSecs: 24 * 3600, extSecs: 2 * 3600, extMode: 'add', sleep: was } }), cm = (at, a) => must(go(S, at, null, a, 1), 'new nights: ' + a.type), m = (now.on ? 'on' : 'off') + (paused ? ', while paused' : '') + ': ';
    cm(T0, { type: 'cm.start' }); must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'new nights: up'); must(go(S, T0 + H, 'B', { type: 'bid', lot: lotFor(S, 'p1').id, amt: 200 }), 'new nights: a bid');
    if (paused) cm(T0 + H, { type: 'cm.pause' }); cm(T0 + H, { type: 'cm.settings', patch: { sleep: now } }); eq(has(S, T0 + H), 25, 'new nights, ' + m + '25 hours left, as before');
    cm(T0 + H, { type: 'cm.undo', lot: lotFor(S, 'p1').id }); eq(has(S, T0 + H), 23, 'new nights, ' + m + '23 once the bid is undone'); if (paused) { cm(T0 + 9 * H, { type: 'cm.resume' }); eq(has(S, T0 + 9 * H), 23, 'new nights, ' + m + 'and at the resume'); }
  }));
})();

// two odd moments: turns to tokens with a player up whom the commissioner put up (his lot gives no nomination back, so it isn't
// one the team is waiting for), and an auction ended part way through a round of passes, then reopened (the round starts over)
(function () {
  let S; const cm = (at, a) => must(go(S, at, null, a, 1), 'odd: ' + a.type);
  S = mk({ settings: { openSecs: 600, nomPerTeam: 1 } }); cm(T0, { type: 'cm.start' }); must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'odd: A uses its nomination'); cm(T0, { type: 'cm.nominate', team: 'A', pid: 'p2', amt: 100 });
  cm(T0, { type: 'cm.settings', patch: { nomMode: 'turns' } }); cm(T0, { type: 'cm.settings', patch: { nomMode: 'tokens', nomPerTeam: 2 } }); eq(S.tok, { A: 1, B: 2, C: 2, D: 2 }, 'odd: back to tokens, two each: A has one out'); A.tick(S, T0 + H); eq([S.done.length, S.tok.A], [2, 2], 'odd: both sold, A has its two');
  S = mk({ settings: { nomMode: 'turns', nomSecs: 60 } }); cm(T0, { type: 'cm.start' }); ['A', 'B', 'C'].forEach((t) => must(go(S, T0 + 1, t, { type: 'pass' }), 'odd: ' + t + ' passes')); cm(T0 + 2, { type: 'cm.end' }); cm(T0 + H, { type: 'cm.reopenAuction' });
  ['A', 'B', 'C'].forEach((t) => { must(go(S, T0 + H, t, { type: 'pass' }), 'odd: reopened, ' + t + ' passes'); ok(!S.paused, 'odd: ... and it goes on'); }); must(go(S, T0 + H, 'D', { type: 'pass' }), 'odd: D too'); ok(!!S.paused, 'odd: everybody passed: paused');
})();

// after the end, a sale put back up opens the auction again in the same move: the same as Reopen and then the sale, or nothing at all
(function () {
  [{}, { nomMode: 'turns', nomSecs: 600 }].forEach((set) => [0, 1].forEach((last) => {
    const w = 'after the end' + (set.nomMode ? ', turns' : '') + (last ? ', last players: ' : ': '), S = mk({ budget: 1000, spots: 1, settings: Object.assign({ openSecs: 600, extSecs: 60 }, set) }), cm = (at, a) => go(S, at, null, a, 1), back = { type: 'cm.unsell', lot: 'L1', how: 'reopen' };
    must(cm(T0, { type: 'cm.start' }), w + 'start'); must(cm(T0 + 1, { type: 'cm.nominate', team: 'A', pid: 'p1', amt: 300 }), w + 'p1 up for A'); if (last) must(cm(T0 + 2, { type: 'cm.last' }), w + 'the last one'); A.tick(S, T0 + 11 * M); if (!last) must(cm(T0 + 11 * M, { type: 'cm.end' }), w + 'ended'); eq([S.status, S.done.length], ['done', 1], w + 'over');
    const was = JSON.stringify(S), two = JSON.parse(was); no(cm(T0 + 12 * M, back), w + 'without saying so it\'s still refused', /^Reopen the auction first$/); no(go(S, T0 + 12 * M, 'A', Object.assign({ open: 1 }, back)), w + 'not by a team', /Only the commissioner/);
    must(cm(T0 + 12 * M, Object.assign({ open: 1 }, back)), w + 'both in one'); must(go(two, T0 + 12 * M, null, { type: 'cm.reopenAuction' }, 1), w + 'or one'); must(go(two, T0 + 12 * M, null, back, 1), w + 'and the other'); two.v = S.v; eq(S, two, w + 'the same auction either way');
    const L = S.lots[0]; eq([S.status, S.lots.length, L.pid, L.by, L.bid, L.ends, S.log.slice(-3).map((e) => e.k).join().replace(/^.*start/, 'start').replace('turn,', '')], ['live', 1, 'p1', 'A', 300, T0 + 13 * M, 'start,reopen'], w + 'he is up at his winning bid, for as long as a bid leaves'); eq(A.audit(S), [], w + 'sums fine'); A.tick(S, T0 + 14 * M); eq([S.status, A.sale(S, 'p1').by], ['live', 'A'], w + 'sold again, and it stays open');
  }));
  const S = mk({ budget: 1000, spots: 2, htd: { 1: 'A' }, settings: { openSecs: 600 } }), cm = (at, a) => go(S, at, null, a, 1); cm(T0, { type: 'cm.start' }); cm(T0, { type: 'cm.assign', pid: 'p1', team: 'A', amt: 1000 }); cm(T0, { type: 'cm.assign', pid: 'p2', team: 'A', amt: 100 }); must(cm(T0 + 1, { type: 'cm.settings', patch: { htdPct: 0 } }), 'after the end: the discount off'); must(cm(T0 + 2, { type: 'cm.end' }), 'after the end: over');
  const was = JSON.stringify(S); no(cm(T0 + 3, { type: 'cm.unsell', lot: 'L1', how: 'reopen', open: 1 }), 'after the end: he can\'t go back up at that bid', /over its cap/); eq(JSON.stringify(S), was, 'after the end: so the auction stays over'); no(cm(T0 + 3, { type: 'cm.unsell', lot: 'L9', how: 'reopen', open: 1 }), 'after the end: no such sale', /No sale/); eq(JSON.stringify(S), was, 'after the end: nothing moved');
})();

// put up, taken down, then kept after all: the exported history still says who the bids were on
(function () {
  const S = mkCalls({ settings: { callsDef: 'pool' } }), cm = (a) => must(go(S, T0 + 5, null, a, 1), 'kept after all: ' + a.type);
  cm({ type: 'cm.start', force: true }); must(go(S, T0 + 5, 'B', { type: 'nominate', pid: 'r1', amt: 100 }), 'kept after all: up'); cm({ type: 'cm.void', lot: lotFor(S, 'r1').id }); cm({ type: 'cm.call', pid: 'r1', y: 1 });
  const L = S.log.filter((e) => e.p === 'r1').length, n = A.call(S, 'r1').n; ok(!S.pool.r1 && L >= 2, 'kept after all: he is out of the pool'); eq(A.historyCsv(S).split('\n').filter((x) => x.includes(',' + n + ',')).length, L, 'kept after all: every line on him has his name');
})();

// a team over its money already (the commissioner said so): a sale put back up can't cost it more than it paid either
(function () {
  const S = mk({ budget: 1000 }), cm = (a) => go(S, T0 + 5, null, a, 1); S.pool.p1.htd = 'B'; must(cm({ type: 'cm.start' }), 'over and reopened: start');
  must(cm({ type: 'cm.assign', pid: 'p1', team: 'B', amt: 200 }), 'over and reopened: bought at a discount'); must(cm({ type: 'cm.assign', pid: 'p2', team: 'B', amt: 1500, force: true }), 'over and reopened: and one it can\'t pay for');
  const id = S.done.find((d) => d.pid === 'p1').id, was = A.room(S, 'B').money; ok(was < 0, 'over and reopened: B is over'); must(cm({ type: 'cm.settings', patch: { htdPct: 0 } }), 'over and reopened: no discount any more');
  no(cm({ type: 'cm.unsell', lot: id, how: 'reopen' }), 'over and reopened: at the full price', /over its cap/); eq([A.room(S, 'B').money, S.lots.length], [was, 0], 'over and reopened: nothing changed');
  must(cm({ type: 'cm.settings', patch: { htdPct: 10 } }), 'over and reopened: the discount back'); must(cm({ type: 'cm.unsell', lot: id, how: 'reopen' }), 'over and reopened: at what it paid, he can go back up'); eq(A.room(S, 'B').money, was, 'over and reopened: B stands where it did');
})();

// the last players: nobody new goes up (a manager, a queue, a turn, a refill), the clocks run on, and with the last one sold it's over
(function () {
  let S; const cm = (at, a, m) => must(go(S, at, null, a, 1), 'last: ' + (m || a.type)), left = (pid) => lotFor(S, pid).ends, was = (k) => S.log.filter((e) => e.k === k), same = () => JSON.stringify(S);
  // nominations a few each, with a queue waiting
  S = mk({ settings: { openSecs: 600, extSecs: 120, nomPerTeam: 1 } }); no(go(S, T0, null, { type: 'cm.last' }, 1), 'last: not before the start', /started/); cm(T0, { type: 'cm.start' });
  no(go(S, T0, null, { type: 'cm.last', off: 1 }, 1), 'last: nothing to take back', /already/); no(go(S, T0, 'A', { type: 'cm.last' }), 'last: not a manager\'s to call');
  must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'last: p1 is up'); must(go(S, T0, 'A', { type: 'queue', on: 'now', items: [{ pid: 'p2' }] }), 'last: A queues p2'); const ends = left('p1');
  no(go(S, T0 + M, null, { type: 'cm.end' }, 1), 'last: ending with a player up says what to do instead', /still up.*"Last players".*when he's sold/);
  cm(T0 + M, { type: 'cm.last' }); eq([left('p1'), S.last, S.log[S.log.length - 1].n], [ends, { at: T0 + M, end: 1, t: 0 }, 1], 'last: his clock runs on'); eq(A.view(S, 'A').last, { at: T0 + M, end: 1 }, 'last: every page is told');
  no(go(S, T0 + M, null, { type: 'cm.last' }, 1), 'last: called twice', /Nothing changed/); no(go(S, T0 + M, null, { type: 'cm.end' }, 1), 'last: it ends by itself', /ends by itself when he's sold/);
  no(go(S, T0 + M, 'B', { type: 'nominate', pid: 'p3', amt: 100 }), 'last: a manager can\'t put anyone up', /commissioner called the last ones/); must(go(S, T0 + 2 * M, 'B', { type: 'bid', lot: lotFor(S, 'p1').id, amt: 110 }), 'last: bids count as ever');
  cm(T0 + 2 * M, { type: 'cm.nominate', team: 'C', pid: 'p4', amt: 100 }, 'the commissioner still can'); A.tick(S, ends); eq([S.status, S.lots.map((l) => l.pid)], ['live', ['p4']], 'last: p1 is sold, and A\'s queue puts nobody up with the nomination that came back');
  A.tick(S, T0 + 12 * M); eq([S.status, was('end').length, was('end')[0].cm, was('note').length, S.lots.length], ['done', 1, undefined, 1, 0], 'last: the last one is sold and it\'s over, with the auction in a few lines');
  // reopened to put something right: still nobody new, and it doesn't end again at once
  cm(T0 + H, { type: 'cm.reopenAuction' }); A.tick(S, T0 + H + 1); eq([S.status, S.lots.length, S.last.end], ['live', 0, 0], 'last: reopened, it stays open and nobody goes up'); cm(T0 + H, { type: 'cm.unsell', lot: S.done.find((d) => d.pid === 'p1').id, how: 'reopen' }, 'the sale put back up'); A.tick(S, T0 + 2 * H); eq(S.status, 'live', 'last: sold again, and it waits for the commissioner');
  cm(T0 + 2 * H, { type: 'cm.last', off: 1 }, 'taken back'); eq([S.last, A.view(S, 'A').last], [undefined, undefined], 'last: taken back leaves nothing'); A.tick(S, T0 + 2 * H); ok(!!lotFor(S, 'p2'), 'last: ... and A\'s queue goes on'); A.tick(S, T0 + 3 * H); eq(S.status, 'live', 'last: and the auction doesn\'t end by itself any more');
  // the room stays open instead, and the other way round while they're up
  must(go(S, T0 + 3 * H, 'B', { type: 'nominate', pid: 'p5', amt: 100 }), 'last: p5 is up'); cm(T0 + 3 * H, { type: 'cm.last', end: 0 }); A.tick(S, T0 + 4 * H); eq([S.status, S.lots.length], ['live', 0], 'last: with "stay open" it waits'); no(go(S, T0 + 4 * H, 'C', { type: 'nominate', pid: 'p6', amt: 100 }), 'last: ... with nobody new', /last ones/);
  cm(T0 + 4 * H, { type: 'cm.last', end: 1 }, 'end after all'); eq(S.last.at, T0 + 3 * H, 'last: since when stays'); ok(A.nextDue(S) > 0 && A.nextDue(S) <= T0 + 4 * H, 'last: nobody up, so it is over at the next look'); A.tick(S, T0 + 4 * H); eq(S.status, 'done', 'last: over');
  // turns: the clock to nominate stops, and the same team is on it again when it's taken back
  S = mk({ settings: { nomMode: 'turns', nomSecs: 60, openSecs: 600, maxLots: 1 } }); cm(T0, { type: 'cm.start' }); must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'last: turns, p1 is up'); must(go(S, T0, 'B', { type: 'queue', on: 'late', items: [{ pid: 'p2' }] }), 'last: B\'s queue, for a turn that runs out'); eq(S.order[S.turn.i], 'B', 'last: B is on the clock');
  cm(T0 + M, { type: 'cm.last', end: 0 }); eq(S.turn, null, 'last: turns, nobody is on the clock'); no(go(S, T0 + M, null, { type: 'cm.turn', team: 'C' }, 1), 'last: no turn to hand out', /let teams nominate again/); A.tick(S, T0 + H); A.tick(S, T0 + 2 * H); eq([S.lots.length, S.turn, S.paused, was('miss').length], [0, null, null, 0], 'last: turns, nobody misses a turn and nothing pauses');
  cm(T0 + 2 * H, { type: 'cm.settings', patch: { nomMode: 'tokens' } }); cm(T0 + 2 * H, { type: 'cm.settings', patch: { nomMode: 'turns' } }); eq(S.turn, null, 'last: new rules hand no turn out either'); cm(T0 + 2 * H, { type: 'cm.last', off: 1 }); eq([S.order[S.turn.i], S.turn.ends], ['B', T0 + 2 * H + M], 'last: taken back, B is on the clock again, with a whole turn');
  A.tick(S, T0 + 2 * H + M); ok(lotFor(S, 'p2').nomBy === 'B', 'last: ... and its queue has its turn'); cm(T0 + 3 * H, { type: 'cm.last' }); A.tick(S, T0 + 3 * H); eq(S.status, 'done', 'last: turns, over with the last one sold');
  // paused, then called and taken back; the clock time left stays
  S = mk({ settings: { nomMode: 'turns', nomSecs: 60, openSecs: 600 } }); cm(T0, { type: 'cm.start' }); must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'last: paused, p1 is up'); cm(T0 + M, { type: 'cm.pause' }); cm(T0 + 2 * M, { type: 'cm.last' }); A.tick(S, T0 + H); eq([S.status, S.lots.length], ['live', 1], 'last: called in a pause, his clock stands');
  cm(T0 + H, { type: 'cm.resume' }); eq([left('p1') - T0 - H, S.turn], [9 * M, null], 'last: resumed with what he had left and nobody on the clock'); A.tick(S, T0 + H + 9 * M); eq(S.status, 'done', 'last: and over when he is sold');
  // the overnight pause: his clock waits for the morning, and so does the end
  S = mk({ settings: { openSecs: 6 * 3600, sleep: { on: true, from: 0, to: 480, tz: 'America/New_York' }, sleepBids: false } }); const N = Date.UTC(2027, 6, 14, 2, 0); cm(N, { type: 'cm.start' }); must(go(S, N, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'last: p1 is up at 10 PM'); cm(N + M, { type: 'cm.last' });
  A.tick(S, N + 8 * H); eq(S.status, 'live', 'last: overnight it isn\'t over'); eq(left('p1'), Date.UTC(2027, 6, 14, 16, 0), 'last: his clock goes on to noon'); A.tick(S, left('p1')); eq(S.status, 'done', 'last: over at noon');
  // nominations that go to the winner: an empty board hands none out while nobody can go up, and does once it's taken back
  S = mk({ settings: { openSecs: 600, extSecs: 120, nomPerTeam: 1, tokenTo: 'winner' } }); cm(T0, { type: 'cm.start' }); ['A', 'B', 'C', 'D'].forEach((t, i) => must(go(S, T0, t, { type: 'nominate', pid: 'p' + (i + 1), amt: 100 }), 'last: winner, ' + t)); ['p1', 'p2', 'p3', 'p4'].forEach((p) => { if (lotFor(S, p).by !== 'A') must(go(S, T0 + 1, 'A', { type: 'bid', lot: lotFor(S, p).id, amt: 110 }), 'last: A wins ' + p); });
  cm(T0 + M, { type: 'cm.last', end: 0 }); A.tick(S, T0 + H); A.tick(S, T0 + 2 * H); eq([S.tok.B, S.dry], [0, undefined], 'last: no nominations handed out on an empty board'); cm(T0 + 2 * H, { type: 'cm.last', off: 1 }); A.tick(S, T0 + 2 * H); A.tick(S, T0 + 3 * H); eq(S.tok.B, 1, 'last: they are once teams can nominate again');
  // an undo and a player taken down work as ever; with the last one down it's over
  S = mk({ settings: { openSecs: 600, extSecs: 120 } }); cm(T0, { type: 'cm.start' }); must(go(S, T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'last: undo, p1 is up'); cm(T0, { type: 'cm.last' }); must(go(S, T0 + 1, 'B', { type: 'bid', lot: lotFor(S, 'p1').id, amt: 110 }), 'last: B bids'); cm(T0 + 2, { type: 'cm.undo', lot: lotFor(S, 'p1').id }); eq([lotFor(S, 'p1').by, !!S.last], ['A', true], 'last: undone, and still the last players');
  const copy = JSON.parse(same()); cm(T0 + 3, { type: 'cm.void', lot: lotFor(S, 'p1').id }); A.tick(S, T0 + 4); eq(S.status, 'done', 'last: the last one taken down, it\'s over'); A.tick(copy, T0 + 10 * M); eq(copy.status, 'done', 'last: a backup from before goes on the same way');
  ok(/Last players,.*yes/.test(A.historyCsv(S)) && !/,(last|open|cm|auto|unsold)[,\n]/.test(A.historyCsv(S)), 'last: the history file has it, in words');
})();

// the last players at a time set before: the same as pressing it at that moment, with nobody there to press it
(function () {
  let S, recs, base; const P10 = T0 + 10 * H, MIN15 = 15 * M;   // T0 is noon in New York: 10 PM
  // every move that counted and every tick that changed something is kept, as the server does, and played again at the end
  const open = (o) => { S = mk(o); base = JSON.stringify(S); recs = []; }, tick = (at) => { const x = A.tick(S, at); if (x) recs.push({ at, tick: 1 }); return x; };
  const send = (at, t, a, c) => { tick(at); const r = { at, by: { t, c: c ? 1 : 0 }, a }, x = A.apply(S, r); if (x.ok) recs.push(r); return x; }, cm = (at, a, m) => must(send(at, null, a, 1), 'last at: ' + (m || a.type)), as = (at, t, a, m) => must(send(at, t, a), 'last at: ' + (m || t + ' ' + a.type));
  const again = (m) => { const R = JSON.parse(base); recs.forEach((r) => { const x = JSON.parse(JSON.stringify(r)); if (x.tick) A.tick(R, x.at); else A.apply(R, x); }); ok(JSON.stringify(R) === JSON.stringify(S), 'last at: played again it\'s the same auction (' + m + ')'); };
  const was = (k, f) => S.log.filter((e) => e.k === k && (!f || f(e))), up = () => S.lots.map((l) => l.pid), soon = () => was('lastat', (e) => e.soon).length;
  // set, changed, taken back; who may and what may not be
  open({ settings: { openSecs: 600, extSecs: 120, nomPerTeam: 2 } }); const old = JSON.stringify(S); eq([S.lastAt, A.view(S, 'A').lastAt, /lastAt/.test(old)], [undefined, undefined, false], 'last at: an auction without one has nothing of it');
  cm(T0, { type: 'cm.start' }); no(send(T0, 'A', { type: 'cm.lastat', to: P10 }), 'last at: not a manager\'s to set'); no(send(T0, null, { type: 'cm.lastat', off: 1 }, 1), 'last at: nothing to take back', /No time is set/);
  [[T0, /has passed/], [T0 - H, /has passed.*call the last players now/], [T0 + 91 * 864e5, /90 days/], [undefined, /Pick a day/], ['22:00', /Pick a day/], [P10 + 0.5, /Pick a day/], [null, /Pick a day/]].forEach((x) => no(send(T0, null, { type: 'cm.lastat', to: x[0] }, 1), 'last at: not at ' + x[0], x[1]));
  cm(T0, { type: 'cm.lastat', to: P10 }); eq([A.view(S, 'A').lastAt, A.view(S, null).lastAt, A.view(S, 'A').last], [{ at: P10, end: 1 }, { at: P10, end: 1 }, undefined], 'last at: every page is told'); no(send(T0, null, { type: 'cm.lastat', to: P10, end: 1 }, 1), 'last at: twice the same', /Nothing changed/);
  cm(T0 + H, { type: 'cm.lastat', to: P10 - H, end: 0 }, 'an hour earlier, and it stays open'); eq([S.lastAt.at, S.lastAt.end, was('lastat').pop().was], [P10 - H, 0, P10], 'last at: changed'); cm(T0 + H, { type: 'cm.lastat', off: 1 }, 'taken back'); eq([S.lastAt, A.view(S, 'A').lastAt], [undefined, undefined], 'last at: taken back leaves nothing');
  as(P10, 'A', { type: 'nominate', pid: 'p1', amt: 100 }); eq([S.last, up()], [undefined, ['p1']], 'last at: ... and nothing happens then'); ok(/2027-07-14 02:00 UTC/.test(A.historyCsv(S)), 'last at: the history file says when'); again('taken back');
  // the moment itself: told once 15 minutes before, nobody new from the very second, the ones up run on, over with the last one
  open({ settings: { openSecs: 1200, extSecs: 120, nomPerTeam: 1 } }); cm(T0, { type: 'cm.start' }); cm(T0, { type: 'cm.lastat', to: P10 });
  eq(A.nextDue(S), P10 - MIN15, 'last at: the clock knows when it\'s next needed'); tick(P10 - MIN15 - 1); eq(soon(), 0, 'last at: not told early'); tick(P10 - MIN15); tick(P10 - 14 * M); tick(P10 - 2 * M); eq([soon(), was('lastat').length, A.nextDue(S)], [1, 2, P10], 'last at: told once, 15 minutes before');
  as(P10 - 19 * M - 1, 'A', { type: 'nominate', pid: 'p1', amt: 100 }, 'A, whose clock ends just after'); as(P10 - 1, 'B', { type: 'nominate', pid: 'p2', amt: 100 }, 'B, a thousandth of a second before'); as(P10 - 1, 'A', { type: 'queue', on: 'now', items: [{ pid: 'p5' }] });
  const raw = JSON.parse(JSON.stringify(S)); no(go(raw, P10, 'C', { type: 'nominate', pid: 'p3', amt: 100 }), 'last at: at that second nobody can, even before the clock has looked', /called the last ones/); must(go(raw, P10 - 1, 'C', { type: 'nominate', pid: 'p3', amt: 100 }), 'last at: just before, C still could');
  no(send(P10, 'C', { type: 'nominate', pid: 'p3', amt: 100 }), 'last at: C is too late at the very second', /called the last ones/); eq([S.last, S.lastAt, was('last')[0].auto, was('last')[0].cm, was('last')[0].at, was('last')[0].n], [{ at: P10, end: 1, t: 0 }, undefined, 1, undefined, P10, 2], 'last at: called by itself, on the second');
  as(P10 + 30e3, 'C', { type: 'bid', lot: lotFor(S, 'p1').id, amt: 110 }, 'bids count as ever'); tick(P10 + M); tick(P10 + H); eq([S.status, was('open').length, was('sold').length, was('end')[0].x], ['done', 2, 2, 'the last players are sold'], 'last at: A\'s queue put nobody up, and with the last one sold it\'s over'); again('the moment itself');
  // the same as the button: from that moment on, the two auctions are one
  const two = [0, 1].map((byHand) => { open({ settings: { openSecs: 1200, extSecs: 120, nomPerTeam: 1 } }); cm(T0, { type: 'cm.start' }); if (!byHand) cm(T0, { type: 'cm.lastat', to: T0 + 5 * M, end: 0 }); as(T0 + M, 'A', { type: 'nominate', pid: 'p1', amt: 100 }); as(T0 + M, 'A', { type: 'queue', on: 'now', items: [{ pid: 'p5' }] }); tick(T0 + 5 * M); if (byHand) cm(T0 + 5 * M, { type: 'cm.last', end: 0 }); as(T0 + 6 * M, 'B', { type: 'bid', lot: lotFor(S, 'p1').id, amt: 150 }); tick(T0 + H); const v = A.view(S, 'B'); delete v.seq; delete v.v; return JSON.stringify(v); }); ok(two[0] === two[1], 'last at: what follows is what the button does');
  // called by hand before then: that's it, and nothing happens twice. Taken back, no time is left either
  open({ settings: { openSecs: 600, nomPerTeam: 2 } }); cm(T0, { type: 'cm.start' }); cm(T0, { type: 'cm.lastat', to: T0 + H }); as(T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }); cm(T0 + M, { type: 'cm.last' }); eq([S.lastAt, A.audit(S)], [undefined, []], 'last at: the button before its time replaces it'); no(send(T0 + M, null, { type: 'cm.lastat', to: T0 + H }, 1), 'last at: no time to set once they\'re called', /already: let teams nominate again first/); cm(T0 + 2 * M, { type: 'cm.last', off: 1 }); tick(T0 + 2 * H); eq([S.last, S.status, was('last', (e) => e.auto).length], [undefined, 'live', 0], 'last at: taken back, teams go on'); again('the button first');
  // ended by hand before then, and reopened after: the time went with it
  cm(T0 + 2 * H, { type: 'cm.lastat', to: T0 + 3 * H }); cm(T0 + 2 * H, { type: 'cm.end' }); eq([S.lastAt, A.audit(S)], [undefined, []], 'last at: an auction that is over has none'); no(send(T0 + 2 * H, null, { type: 'cm.lastat', to: T0 + 3 * H }, 1), 'last at: nor takes one', /is over/); cm(T0 + 4 * H, { type: 'cm.reopenAuction' }); tick(T0 + 5 * H); eq([S.status, S.last], ['live', undefined], 'last at: reopened, it goes on'); again('ended by hand');
  // nobody up at that moment: over at once (or, to stay open, it just waits)
  [1, 0].forEach((end) => { open({}); cm(T0, { type: 'cm.start' }); cm(T0, { type: 'cm.lastat', to: T0 + H, end }); tick(T0 + H + 400); eq([S.status, was('end').map((e) => e.x), was('last')[0].at], [end ? 'done' : 'live', end ? ['nobody was up any more'] : [], T0 + H], 'last at: nobody up, end ' + end); again('nobody up, ' + end); });
  // a late look (a tab that slept, a slow machine): in the order it happened. p1 was sold before then, p2 after; A's queue comes too late for both
  open({ settings: { openSecs: 600, extSecs: 0, nomPerTeam: 1 } }); cm(T0, { type: 'cm.start' }); cm(T0, { type: 'cm.lastat', to: T0 + 15 * M, end: 0 }); as(T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }); as(T0 + 10 * M - 1, 'B', { type: 'nominate', pid: 'p2', amt: 100 }); as(T0 + 10 * M - 1, 'A', { type: 'queue', on: 'now', items: [{ pid: 'p3' }] });
  tick(T0 + 5 * H); eq(S.log.slice(-3).map((e) => [e.k, e.p, e.at - T0]), [['sold', 'p1', 10 * M], ['last', undefined, 15 * M], ['sold', 'p2', 20 * M - 1]], 'last at: a late look tells it in order'); eq([S.log.filter((e) => e.k === 'last')[0].n, up()], [1, []], 'last at: one was up at that moment, and nobody after'); again('a late look');
  // turns: a turn (and a queue waiting for it to run out) that ends in that very second puts nobody up, and isn't a missed turn
  open({ settings: { nomMode: 'turns', nomSecs: 60, openSecs: 600 } }); cm(T0, { type: 'cm.start' }); cm(T0, { type: 'cm.lastat', to: T0 + M }); as(T0, 'A', { type: 'queue', on: 'late', items: [{ pid: 'p1' }] }); eq([S.order[S.turn.i], S.turn.ends], ['A', T0 + M], 'last at: turns, A\'s ends at that second'); tick(T0 + M - 1); eq(up(), [], 'last at: not yet'); tick(T0 + M); eq([up(), S.turn, was('miss').length, S.status], [[], null, 0, 'done'], 'last at: nobody goes up on it'); again('a turn that ends then');
  open({ settings: { nomMode: 'turns', nomSecs: 60, openSecs: 600, maxLots: 1 } }); cm(T0, { type: 'cm.start' }); cm(T0, { type: 'cm.lastat', to: T0 + 5 * M }); as(T0, 'B', { type: 'queue', on: 'now', items: [{ pid: 'p2' }] }); as(T0, 'A', { type: 'nominate', pid: 'p1', amt: 100 }); tick(T0 + 5 * M); eq([up(), S.turn], [['p1'], null], 'last at: the turn stops, the player runs on'); no(send(T0 + 5 * M, 'B', { type: 'pass' }), 'last at: nobody\'s turn to pass'); cm(T0 + 6 * M, { type: 'cm.last', off: 1 }); eq(S.order[S.turn.i], 'B', 'last at: taken back, B is on the clock again'); tick(T0 + 10 * M); eq(up(), ['p2'], 'last at: and its queue goes on'); again('turns');
  // a pause over that time: nothing happens in it; at the resume they are called, before anybody can put one more up
  open({ settings: { openSecs: 600, extSecs: 120, nomPerTeam: 1 } }); cm(T0, { type: 'cm.start' }); cm(T0, { type: 'cm.lastat', to: T0 + H }); as(T0 + 30 * M, 'B', { type: 'queue', on: 'now', items: [{ pid: 'p2' }, { pid: 'p6' }] }); as(T0 + 55 * M, 'A', { type: 'nominate', pid: 'p1', amt: 100 }); cm(T0 + 57 * M, { type: 'cm.pause' }); tick(T0 + H); tick(T0 + 2 * H);
  eq([S.last, S.lastAt.at, A.nextDue(S), up()], [undefined, T0 + H, 0, ['p2', 'p1']], 'last at: in a pause it waits'); const cp0 = JSON.parse(JSON.stringify(S));
  cm(T0 + 2 * H, { type: 'cm.resume' }); eq([S.last, S.lastAt, lotFor(S, 'p1').ends - T0 - 2 * H], [{ at: T0 + 2 * H, end: 1, t: 0 }, undefined, 8 * M], 'last at: called at the resume, with the clock time each had left'); no(send(T0 + 2 * H, 'C', { type: 'nominate', pid: 'p3', amt: 100 }), 'last at: nobody gets in between', /called the last ones/); tick(T0 + 3 * H); eq([S.status, was('open').length], ['done', 2], 'last at: and over with the last one'); again('a pause over it');
  // ... or, in the pause, the commissioner moves it or takes it back
  S = JSON.parse(JSON.stringify(cp0)); must(go(S, T0 + 2 * H, null, { type: 'cm.lastat', to: T0 + 3 * H }, 1), 'last at: moved in the pause'); must(go(S, T0 + 2 * H, null, { type: 'cm.resume' }, 1), 'last at: resumed'); eq([S.last, S.lastAt.at], [undefined, T0 + 3 * H], 'last at: teams go on till the new time'); A.tick(S, T0 + 3 * H); eq([!!S.last, S.status], [true, 'done'], 'last at: and then it happens');
  S = cp0; must(go(S, T0 + 2 * H, null, { type: 'cm.lastat', off: 1 }, 1), 'last at: taken back in the pause'); must(go(S, T0 + 2 * H, null, { type: 'cm.resume' }, 1), 'last at: resumed'); A.tick(S, T0 + 2 * H); eq([S.last, up().indexOf('p6') >= 0 || S.tok.B], [undefined, 0], 'last at: nothing is called');
  // a pause that ends before it doesn't move it; one over the reminder only tells it at the resume
  open({ settings: { openSecs: 600 } }); cm(T0, { type: 'cm.start' }); cm(T0, { type: 'cm.lastat', to: T0 + H }); cm(T0 + 40 * M, { type: 'cm.pause' }); tick(T0 + 50 * M); eq(soon(), 0, 'last at: no reminder in a pause'); cm(T0 + 52 * M, { type: 'cm.resume' }); tick(T0 + 52 * M); tick(T0 + 53 * M); eq([soon(), S.lastAt.at], [1, T0 + H], 'last at: told at the resume, and the time is the same'); tick(T0 + H); eq(was('last')[0].at, T0 + H, 'last at: on time'); again('a pause before it');
  // the server was away then: it paused the auction from when it last ran, and it's a pause like any other
  open({ settings: { openSecs: 600, nomPerTeam: 1 } }); cm(T0, { type: 'cm.start' }); cm(T0, { type: 'cm.lastat', to: T0 + H }); as(T0 + 58 * M, 'A', { type: 'nominate', pid: 'p1', amt: 100 }); cm(T0 + 59 * M, { type: 'cm.pause', why: 'The auction server was down', auto: 1, back: T0 + 70 * M }); tick(T0 + 70 * M); eq([S.last, up()], [undefined, ['p1']], 'last at: back after an outage, nothing has happened yet'); cm(T0 + 75 * M, { type: 'cm.resume', minSecs: 60 }); eq([!!S.last, lotFor(S, 'p1').ends], [true, T0 + 84 * M], 'last at: at the resume it does'); again('an outage over it');
  // the overnight pause doesn't move it: set for a time when clocks stand still, it happens then, and the players wait for the morning
  const N = Date.UTC(2027, 6, 14, 2, 0), night = { on: true, from: 0, to: 480, tz: 'America/New_York' };
  open({ settings: { openSecs: 6 * 3600, sleep: night, sleepBids: false } }); cm(N, { type: 'cm.start' }); as(N, 'A', { type: 'nominate', pid: 'p1', amt: 100 }); cm(N, { type: 'cm.lastat', to: N + 5 * H }); tick(N + 5 * H); eq([!!S.last, S.status, lotFor(S, 'p1').ends], [true, 'live', Date.UTC(2027, 6, 14, 16, 0)], 'last at: at 3 AM, and his clock goes on to noon'); tick(N + 10 * H); eq([S.status, S.lots.length], ['live', 1], 'last at: still up in the morning'); tick(N + 14 * H); eq(S.status, 'done', 'last at: over at noon'); again('overnight');
  // new overnight hours, new clocks and rules leave it where it is; so does the change to winter time (it's a moment, not "10 PM")
  const F = Date.UTC(2027, 10, 7, 3, 0); S = A.create({ id: 'dst', settings: { sleep: night, openSecs: 3600 }, teams: [{ t: 'A', name: 'A', budget: 2000, spots: 5 }, { t: 'B', name: 'B', budget: 2000, spots: 5 }], pool: [{ id: 'p1', n: 'P1' }] }, F); base = JSON.stringify(S); recs = []; cm(F, { type: 'cm.start' }); const after = Date.UTC(2027, 10, 7, 15, 0); cm(F, { type: 'cm.lastat', to: after });
  cm(F + 1, { type: 'cm.settings', patch: { sleep: { on: true, from: 60, to: 600, tz: 'America/New_York' }, openSecs: 7200 } }); eq([S.lastAt.at, A.localMin(after, 'America/New_York')], [after, 600], 'last at: the night the clocks go back, 10 AM there is an hour more away'); tick(after - 1); eq(S.last, undefined, 'last at: not an hour early'); tick(after); eq([!!S.last, S.status], [true, 'done'], 'last at: at 10 AM'); again('the night the clocks change');
  // set before the auction opens; opened too late for it, it's off, or nobody could be put up at all
  open({ settings: { startAt: P10 } }); cm(T0, { type: 'cm.start' }, 'opened by hand, hours early'); cm(T0 + 1, { type: 'cm.lastat', to: P10 - H }, 'any time from now on will do then'); eq([S.status, S.lastAt.at], ['live', P10 - H], 'last at: opened early by hand');
  open({ settings: { startAt: T0 + H } }); no(send(T0, null, { type: 'cm.lastat', to: T0 + H }, 1), 'last at: not before it opens', /isn't open by then/); cm(T0, { type: 'cm.lastat', to: T0 + 70 * M }); tick(T0 + H); eq([S.status, S.lastAt.at], ['live', T0 + 70 * M], 'last at: set before the start, it stands'); tick(T0 + H + 1000); eq(soon(), 1, 'last at: ten minutes away as it opens, so it\'s said then'); tick(T0 + 70 * M); eq(S.status, 'done', 'last at: and it happens'); again('set before the start');
  open({}); cm(T0, { type: 'cm.lastat', to: T0 + H }); tick(T0 + 2 * H); eq(S.status, 'setup', 'last at: before the start its time goes by without a word'); cm(T0 + 2 * H, { type: 'cm.start' }); eq([S.lastAt, S.last, was('lastat').pop().past], [undefined, undefined, 1], 'last at: opened after it, it\'s off and the history says so'); as(T0 + 2 * H, 'A', { type: 'nominate', pid: 'p1', amt: 100 }); again('opened late');
  open({}); cm(T0, { type: 'cm.lastat', to: T0 + H }); cm(T0, { type: 'cm.pause' }); cm(T0 + 2 * H, { type: 'cm.resume' }); eq([S.status, S.last], ['setup', undefined], 'last at: a pause before the start calls nobody'); again('paused before the start');
  // already in the setup, next to the start time: the same rules, the same words, the same auction from there on
  {
    const doc = (settings, lastAt) => ({ id: 'x', settings: Object.assign({ sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } }, settings), teams: ['A', 'B'].map((t) => ({ t, name: t, budget: 2000, spots: 5 })), pool: [{ id: 'p1', n: 'P1' }], lastAt }), mkx = (o, l) => { try { return A.create(doc(o, l), T0); } catch (e) { return e.message; } };
    [[{}, { at: T0 }, /set time: That time has passed/], [{ startAt: P10 }, { at: P10 }, /isn't open by then/], [{}, { at: T0 + 91 * 864e5 }, /more than 90 days away/], [{ startAt: P10 }, { at: P10 + 91 * 864e5 }, /90 days after it opens/], [{}, {}, /Pick a day/], [{}, 'x', /not a day and a time/], [{}, { at: '22:00' }, /Pick a day/]].forEach((x) => { const e = mkx(x[0], x[1]); ok(x[2].test(e), 'last at, in the setup: refused, ' + e); });
    eq([mkx({}, undefined).lastAt, mkx({}, null).lastAt], [undefined, undefined], 'last at, in the setup: none asked for, none set');
    const far = T0 + 100 * 864e5; eq(mkx({ startAt: far }, { at: far + 3 * H, end: 0 }).lastAt, { at: far + 3 * H, end: 0, told: 0 }, 'last at, in the setup: set up months before it opens');
    const X = mkx({ startAt: T0 + H }, { at: P10, end: 0 }), Y = mkx({ startAt: T0 + H }); must(go(Y, T0, null, { type: 'cm.lastat', to: P10, end: 0 }, 1), 'last at: the same by hand'); eq([X.lastAt, X.log.pop()], [Y.lastAt, Y.log.pop()], 'last at: from the setup or by hand right after, one and the same');
    S = mkx({ startAt: T0 + H }, { at: T0 + 2 * H }); base = JSON.stringify(S); recs = []; tick(T0 + H); as(T0 + H, 'A', { type: 'nominate', pid: 'p1', amt: 100 }); tick(T0 + 105 * M); tick(T0 + 2 * H); eq([!!S.last, S.status, soon()], [true, 'live', 1], 'last at, in the setup: opened by itself, and the last players are called by themselves'); again('set in the setup');
  }
  // less than 20 minutes ahead there's no reminder: it was only just said. Moved, there is one again
  open({}); cm(T0, { type: 'cm.start' }); cm(T0, { type: 'cm.lastat', to: T0 + 19 * M }); tick(T0 + 10 * M); eq(soon(), 0, 'last at: no reminder a few minutes after it was set'); cm(T0 + 10 * M, { type: 'cm.lastat', to: T0 + 40 * M }); tick(T0 + 26 * M); eq(soon(), 1, 'last at: moved, told again'); cm(T0 + 27 * M, { type: 'cm.lastat', to: T0 + 40 * M, end: 0 }); tick(T0 + 28 * M); eq(soon(), 1, 'last at: another ending isn\'t another time');
  // a test auction's fast clocks: 10 seconds a player, the computer bidding
  require(path.join(__dirname, '..', '..', 'assets', 'js', 'auction-bots.js')); open({ settings: { openSecs: 10, extSecs: 5, nomPerTeam: 2, test: true, bots: true } }); cm(T0, { type: 'cm.start' }); cm(T0, { type: 'cm.lastat', to: T0 + 60e3 }); const mem = {}; let at = T0, late = 0;
  for (; at < T0 + 5 * M && S.status === 'live'; at += 500) { tick(at); A.botStep(S, at, ['A', 'B', 'C', 'D'], mem, (t, a) => { const r = { at, by: { t }, a }, x = A.apply(S, r); if (x.ok) recs.push(r); return x.ok; }); } late = was('open', (e) => e.at >= T0 + 60e3).length; ok(was('open').length > 2 && !late && S.status === 'done' && at < T0 + 4 * M, 'last at: fast clocks: ' + was('open').length + ' went up, ' + late + ' after it, over after ' + (at - T0) / 1000 + ' s'); again('fast clocks');
  // one player at a time, in turns: a computer team whose turn comes while somebody is up waits, and puts one up once he's sold (they all
  // passed until then, and it was the one real manager's turn after every sale)
  S = mk({ settings: { nomMode: 'turns', nomSecs: 120, maxLots: 1, openSecs: 20, extSecs: 5, test: true, bots: true } }); must(go(S, T0, null, { type: 'cm.start' }, 1), 'computer teams in turns: start'); { const m2 = {}; for (at = T0; at < T0 + 4 * M; at += 500) { A.tick(S, at); if (S.order[S.turn.i] === 'A' && !S.lots.length) go(S, at, 'A', { type: 'nominate', pid: Object.keys(S.pool).filter((q) => A.available(S, q))[0], amt: 100 }); A.botStep(S, at, ['B', 'C', 'D'], m2, (t, a) => A.apply(S, { at, by: { t }, a }).ok); }
    const put = S.log.filter((e) => e.k === 'open').map((e) => e.t), pass = S.log.filter((e) => e.k === 'pass').length; ok(put.length >= 4 && !pass && put.slice(0, 4).join() === 'A,B,C,D', 'computer teams in turns: each puts one up when it is its turn, nobody passes while a player is up: ' + put.join(' ') + ', ' + pass + ' passes'); }
})();

// ------------------------------------------------------------------ against the rules written out again, the slow way (2026-12-23,
// from tools/test/mutate.js: small bugs planted in these sums that every check above let through). The most a team can bid is
// found here by trying every price; the clock by walking minute by minute; a price settled by max bids by the auction's own rule
(function () {
  let s = 7; const rnd = () => { s = (s * 48271) % 2147483647; return s / 2147483647; }, int = (n) => Math.floor(rnd() * n), pick = (a) => a[int(a.length)];
  const T = ['A', 'B', 'C'], off = {}; let n = 0; const why = {}, bad = (k, m) => { off[k] = off[k] || m; };
  for (let k = 0; k < 500; k++) {
    const unit = pick([1, 1, 5, 10]), set = { unit, minBid: pick([100, 100, 50, 150]), step: 10, reserve: rnd() < 0.6, htdPct: pick([10, 0, 25]), minSalary: 100, maxBid: pick([0, 0, 0, 600]), futureCap: pick(['off', 'warn', 'block', 'block', 'block']), nomPerTeam: 5,
      caps: pick([[], [2000, 2100, 2200], [2000, 1700, 1800, 1500]]), bands: [[100, 290, 1], [300, 440, 2], [450, 740, 3], [750, null, 5]] };
    const S = mk({ teams: T, settings: set }), C = set.caps, term = (b) => (b < 300 ? 1 : b < 450 ? 2 : b < 750 ? 3 : 5), pays = (t, pid, b) => { if (S.pool[pid].htd !== t || !set.htdPct) return b; return Math.min(b, Math.max(100, Math.round(b * (100 - set.htdPct) / 100))); };
    S.teams.forEach((x) => { x.budget = 300 + int(1500); x.spots = 1 + int(5); x.cap = C.length ? { com: C.map((c) => c - 200 - int(900)), adj: pick([[], [0, 50], [0, 0, -50]]) } : undefined; });
    for (let i = 1; i <= 8; i++) if (rnd() < 0.4) S.pool['p' + i].htd = pick(T);
    must(go(S, T0, null, { type: 'cm.start' }, 1), 'by hand: start');
    const amt = () => { const a = set.minBid + 10 * int(50); return a - a % unit; };
    for (let i = 1; i <= 3; i++) if (rnd() < 0.5) go(S, T0 + i, null, { type: 'cm.assign', pid: 'p' + i, team: pick(T), amt: amt(), force: rnd() < 0.2 ? 1 : undefined }, 1);
    for (let i = 4; i <= 6; i++) if (rnd() < 0.6) go(S, T0 + i, pick(T), { type: 'nominate', pid: 'p' + i, amt: amt() });
    T.forEach((t) => ['p4', 'p5', 'p7', 'p8'].forEach((pid) => {
      const x = A.team(S, t), won = S.done.filter((d) => d.by === t), lead = S.lots.filter((l) => l.by === t && l.pid !== pid), spots = x.spots - won.length - lead.length;
      const has = won.map((d) => [d.pay, d.term]).concat(lead.map((l) => [pays(t, l.pid, l.bid), term(l.bid)])), money = x.budget - has.reduce((q, y) => q + y[0], 0) - (set.reserve ? (spots - 1) * set.minBid + lead.reduce((q, l) => q + Math.max(0, set.minBid - pays(t, l.pid, l.bid)), 0) : 0);
      const later = (b) => set.futureCap !== 'block' || C.every((c, y) => !y || y >= term(b) || c + (x.cap.adj[y] || 0) - x.cap.com[y] - has.reduce((q, z) => q + (z[1] > y ? z[0] : 0), 0) >= pays(t, pid, b));
      let most = 0; if (spots > 0) for (let b = unit; b <= 2600; b += unit) if (pays(t, pid, b) <= money && (!set.maxBid || b <= set.maxBid) && later(b)) most = b;
      const g = A.capInfo(S, t, pid), w = spots < 1 ? 'spots' : g.why; n++; why[g.why] = (why[g.why] || 0) + 1;
      if (g.cap !== most || g.why !== w || (g.why === 'spots') !== (spots < 1)) bad('most', 'auction ' + k + ' ' + t + ' on ' + pid + ': ' + JSON.stringify(g) + ', every price tried: ' + most);
      const short = A.futureShort(S, t, pid, 500).map((y) => [y.k, y.over]), hand = [1, 2].filter((y) => C[y] != null).map((y) => [y, 500 * (S.pool[pid].htd === t && set.htdPct ? (100 - set.htdPct) / 100 : 1) - (C[y] + (x.cap.adj[y] || 0) - x.cap.com[y] - has.reduce((q, z) => q + (z[1] > y ? z[0] : 0), 0))]).filter((y) => y[1] > 0);
      if (JSON.stringify(short) !== JSON.stringify(hand)) bad('later', 'auction ' + k + ' ' + t + ' on ' + pid + ': ' + JSON.stringify([short, hand]));
    }));
  }
  eq(off, {}, 'by hand: the most a team can bid (' + n + ' times), against trying every price, and the later seasons a $5.0M bid goes over in'); ok(['spots', 'money', 'max', 'future'].every((k) => why[k] > 40), 'by hand: every limit came up ' + JSON.stringify(why));
})();
(function () {
  // the overnight pause, minute by minute, over a year's odd nights (both clock changes) and three zones
  let s = 11; const rnd = () => { s = (s * 48271) % 2147483647; return s / 2147483647; }, int = (n) => Math.floor(rnd() * n), pick = (a) => a[int(a.length)], bad = [];
  for (let k = 0; k < 160; k++) {
    const sl = { on: true, from: pick([0, 1320, 1380, 60]), to: pick([480, 420, 150]), tz: pick(['America/New_York', 'America/Chicago', 'Europe/Stockholm']) }, set = A.cleanSettings({ sleep: sl }, A.defaults()).set;
    const day = pick([Date.UTC(2027, 6, 13), Date.UTC(2027, 10, 6, 12), Date.UTC(2027, 2, 13, 12), Date.UTC(2027, 9, 30, 12)]), a = day + int(36 * 60) * M + pick([0, 0, 1, 30e3, 59999]), len = pick([1, 1000, 60e3, 600e3, 3600e3, 5 * H, 15 * H, 20 * H + 12345]);
    const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: sl.tz, hour: '2-digit', minute: '2-digit' }), out = (ms) => { const [h, m] = fmt.format(ms).split(':'), x = +h * 60 + +m; return sl.from < sl.to ? x < sl.from || x >= sl.to : x < sl.from && x >= sl.to; };
    let t = a, left = len, end = null, g = 0; const next = (x) => (Math.floor(x / M) + 1) * M;
    while (end === null && g++ < 4000) { const e = next(t); if (out(t)) { if (left <= e - t) end = t + left; else left -= e - t; } t = e; }
    if (A.addAwake(set, a, len) !== end) bad.push(['addAwake', sl, a, len, A.addAwake(set, a, len), end]);
    if (A.awakeBetween(set, a, end) !== len || A.awakeBetween(set, end, a) !== 0) bad.push(['awakeBetween', sl, a, end, A.awakeBetween(set, a, end), len]);
    let w = a; while (!out(w)) w = next(w); if (A.wakeAt(set, a) !== w) bad.push(['wakeAt', sl, a, A.wakeAt(set, a), w]);
    if (out(a)) { let z = a; while (out(z)) z = next(z); if (A.sleepAt(set, a) !== z) bad.push(['sleepAt', sl, a, A.sleepAt(set, a), z]); }
  }
  eq(bad.slice(0, 2), [], 'by hand: the overnight pause (' + bad.length + ' of 160 off)');
})();
(function () {
  // max bids on one player: the highest wins at one step over the next one, never over his own max; of equal ones the first; the price
  // never falls. The clock after each move: at least extSecs left, or extSecs more a move and never over extMax
  let s = 5; const rnd = () => { s = (s * 48271) % 2147483647; return s / 2147483647; }, int = (n) => Math.floor(rnd() * n), pick = (a) => a[int(a.length)], bad = [];
  for (let k = 0; k < 300; k++) {
    const tiers = pick([[], [[300, 50]]]), set = { step: pick([10, 20]), stepTiers: tiers, extMode: pick(['least', 'add']), extSecs: pick([0, 60, 600]), extMax: pick([0, 900]), openSecs: 1800, nomPerTeam: 3 }, S = mk({ budget: 90000, settings: set }), T = ['A', 'B', 'C', 'D'];
    const step = (b) => (tiers.length && b >= 300 ? 50 : set.step); must(go(S, T0, null, { type: 'cm.start' }, 1), 'by hand: start');
    const max = {}, at = {}; let by = pick(T), bid = 100 + 10 * int(10), now = T0 + 1000; max[by] = bid + pick([0, 10 * int(30)]); at[by] = 0; must(go(S, now, by, { type: 'nominate', pid: 'p1', amt: bid, max: max[by] }), 'by hand: up'); let ends = now + 1800e3;
    const L = lotFor(S, 'p1'), state = () => JSON.stringify([L.by, L.bid, T.map((x) => A.myMax(S, x, 'p1'))]), past = [[state(), ends]]; if (L.ends !== ends) bad.push([k, 'the first clock']);
    for (let i = 1; i < 9; i++) {
      now += 1000 * (1 + int(300)); if (now >= ends) break; const t = pick(T), a = bid + 10 * int(25); if (t === by || a < bid + step(bid)) continue;
      const m = a + pick([0, 10 * int(20)]); must(go(S, now, t, { type: 'bid', lot: L.id, amt: a, max: m }), 'by hand: a bid'); max[t] = Math.max(m, max[t] || 0); if (max[t] === m) at[t] = i;
      // the bid stands, then the two highest maxes settle it
      const o = T.filter((x) => max[x] >= a && x !== t).sort((x, y) => max[y] - max[x] || at[x] - at[y])[0];
      if (!o) { by = t; bid = a; } else if (max[o] >= max[t]) { by = o; bid = max[o] === max[t] ? max[t] : Math.min(max[o], max[t] + step(max[t])); } else { by = t; bid = max[o] === a ? a : Math.min(max[t], max[o] + step(max[o])); }
      if (set.extMode === 'least') ends = Math.max(ends, now + 1000 * set.extSecs); else { const e = ends + 1000 * set.extSecs; ends = set.extMax && set.extSecs ? Math.max(ends, Math.min(e, now + 1000 * set.extMax)) : e; }
      if (L.by !== by || L.bid !== bid || L.ends !== ends) { bad.push([k, i, set, L.by, L.bid, L.ends - now, by, bid, ends - now]); break; }
      past.push([state(), ends]);
    }
    // ... and undone one by one: the leader, the price, everybody's max as they were, and the clock too, but never less than
    // a bid leaves, an hour at most, or than he has now (a clock that has run out: the time a bid leaves)
    for (let i = past.length - 2; i >= 0; i--) { const back = 1000 * (set.extSecs || set.openSecs), left = L.ends - now, old = past[i][1] - now, want = old > 0 ? Math.max(old, Math.min(left, back, 3600e3)) : back; must(go(S, now, null, { type: 'cm.undo', lot: L.id }, 1), 'by hand: undone'); if (state() !== past[i][0] || L.ends !== now + want) { bad.push([k, 'undo to ' + i, set, state(), past[i][0], L.ends - now, past[i][1] - now]); break; } }
    no(go(S, now, null, { type: 'cm.undo', lot: L.id }, 1), 'by hand: nothing left to undo', /^Nothing to undo/);
  }
  eq(bad.slice(0, 2), [], 'by hand: who leads, the price and the clock after every bid, and after each is undone (' + bad.length + ' of 300 off)');
})();

(function () {
  // small things a planted bug could change without any check above noticing (tools/test/mutate.js, 2026-12-23)
  const h = (S) => (at, a) => go(S, at, null, a, 1), log = (S, n) => S.log.slice(-n).map((e) => [e.k, e.t || '', e.p || '', e.cm || 0]);
  // a turn can go to the first team in the order; a new order keeps the team that is on the clock there and goes on from it
  let S = mk({ settings: { nomMode: 'turns', nomSecs: 600, openSecs: 1800 } }), cm = h(S), now = () => S.turn && S.order[S.turn.i];
  must(cm(T0, { type: 'cm.start' }), 'order: start'); must(cm(T0 + 1, { type: 'cm.turn', team: 'C' }), 'order: C\'s turn'); must(cm(T0 + 2, { type: 'cm.turn', team: 'A' }), 'order: back to the first team in the order'); eq([now(), S.turn.ends], ['A', T0 + 2 + 600e3], 'order: A is on the clock, for a whole turn'); no(cm(T0 + 3, { type: 'cm.turn', team: 'ZZ' }), 'order: a turn for nobody', /No such team/);
  [['A', 'B', 'C'], ['A', 'B', 'C', 'C'], ['A', 'B', 'C', 'ZZ'], 'ABCD', null].forEach((o) => no(cm(T0 + 4, { type: 'cm.order', order: o }), 'order: ' + JSON.stringify(o), /every team once/)); eq(S.order, ['A', 'B', 'C', 'D'], 'order: still the old one');
  must(cm(T0 + 5, { type: 'cm.order', order: ['D', 'C', 'A', 'B'] }), 'order: a new one'); eq([S.order, now()], [['D', 'C', 'A', 'B'], 'A'], 'order: A is still on the clock'); eq(S.log[S.log.length - 1].x, ['D', 'C', 'A', 'B'].map((t) => A.name(S, t)).join(' › '), 'order: the history says it in team names'); must(go(S, T0 + 6, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'order: A puts one up'); eq(now(), 'B', 'order: then B, next in the new order'); A.tick(S, T0 + 6 + 600e3); eq(now(), 'D', 'order: and round to its first');
  // nobody without a team can do what a team does, whatever comes with it
  { const v = JSON.stringify(S), acts = [{ type: 'nominate', pid: 'p2', amt: 100 }, { type: 'bid', lot: S.lots[0].id, amt: 200 }, { type: 'max', pid: 'p1', amt: 300 }, { type: 'pass' }, { type: 'queue', items: [], on: 'now' }, { type: 'call', pid: 'p1', y: 1 }]; [[null, 0], ['ZZ', 0], [null, 1], ['ZZ', 1]].forEach(([t, c]) => acts.forEach((a) => no(go(S, T0 + 7, t, a, c), 'no team: ' + a.type, /^Sign in as a team/))); no(go(S, T0 + 7, 'ZZ', { type: 'chat', text: 'hi' }), 'no team: chat', /^Sign in as a team/); eq(JSON.stringify(S), v, 'no team: nothing moved'); }
  // a player who isn't up (any more): every move on him says so and changes nothing
  { const v = JSON.stringify(S); ['cm.clock', 'cm.void', 'cm.bid', 'cm.undo'].forEach((type) => no(cm(T0 + 8, { type, lot: 'L99', secs: 60, team: 'B', amt: 200 }), 'gone: ' + type, /isn't up for bids any more|He is sold/)); no(go(S, T0 + 8, 'B', { type: 'bid', lot: 'L99', amt: 200 }), 'gone: bid', /has closed/); eq(JSON.stringify(S), v, 'gone: nothing moved'); }
  // who did it: the commissioner's moves are marked in the history, a team's are not. What goes out has no move numbers
  S = mk({ settings: { nomPerTeam: 2, maxLots: 2, startAt: T0 + 10e3, openSecs: 1800, extSecs: 60 } }); cm = h(S); A.tick(S, T0 + 10e3); eq([S.status, S.log[S.log.length - 1].k, S.log[S.log.length - 1].x, S.log[S.log.length - 1].cm], ['live', 'start', 'opened on schedule', undefined], 'history: the start on schedule');
  must(cm(T0 + 11e3, { type: 'cm.nominate', team: 'A', pid: 'p1', amt: 100 }), 'history: up for A, with room on the board'); must(go(S, T0 + 12e3, 'B', { type: 'bid', lot: 'L1', amt: 150 }), 'history: B bids'); must(cm(T0 + 13e3, { type: 'cm.bid', lot: 'L1', team: 'C', amt: 200 }), 'history: a bid for C'); must(go(S, T0 + 14e3, 'B', { type: 'nominate', pid: 'p2', amt: 100 }), 'history: B puts one up');
  no(cm(T0 + 15e3, { type: 'cm.nominate', team: 'A', pid: 'p3', amt: 100 }), 'history: a full board, for the commissioner too', /board is full/); must(go(S, T0 + 16e3, 'B', { type: 'chat', text: 'hi' }), 'history: B writes'); must(cm(T0 + 17e3, { type: 'chat', text: 'hello' }), 'history: the commissioner writes'); must(go(S, T0 + 18e3, 'A', { type: 'chat', text: 'both' }, 1), 'history: a commissioner with a team'); must(cm(T0 + 19e3, { type: 'cm.pool', add: { id: 'new', n: 'New One', pos: 'D' } }), 'history: a player added');
  eq(log(S, 8), [['open', 'A', 'p1', 1], ['bid', 'B', 'p1', 0], ['cm', 'C', 'p1', 1], ['open', 'B', 'p2', 0], ['chat', 'B', '', 0], ['chat', '', '', 1], ['chat', 'A', '', 0], ['pool', '', 'new', 1]], 'history: who did it');
  { const v = JSON.stringify(S.log), out = A.logAfter(S, 0); ok(S.log.some((e) => e.g) && out.length === S.log.length && out.every((e, i) => { const x = Object.assign({}, S.log[i]); delete x.g; return !('g' in e) && JSON.stringify(x) === JSON.stringify(e); }) && JSON.stringify(S.log) === v, 'history: what goes out is all of it but the number of the move'); }
  must(cm(T0 + 20e3, { type: 'cm.void', lot: 'L1' }), 'history: p1 taken down'); eq(S.log.filter((e) => e.l === 'L1').map((e) => [e.k, e.u || 0]), [['open', 1], ['bid', 1], ['cm', 1], ['void', 0]], 'history: every bid on him is struck out, the commissioner\'s too');
  // a max that never had to bid is nowhere in the history: once he's sold, its team (and no other) is told that it had one, on every device
  { const S = mk({ settings: { openSecs: 1800, extSecs: 60, nomPerTeam: 3 } }), cm = h(S), w = 'gone: '; must(cm(T0, { type: 'cm.start' }), w + 'start'); must(go(S, T0 + 1, 'A', { type: 'nominate', pid: 'p1', amt: 100, max: 500 }), w + 'A up to 5.0'); must(go(S, T0 + 2, 'B', { type: 'max', pid: 'p1', amt: 400 }), w + 'B up to 4.0'); must(go(S, T0 + 3, 'C', { type: 'max', pid: 'p1', amt: 600 }), w + 'C up to 6.0');
    must(go(S, T0 + 4, 'D', { type: 'max', pid: 'p2', amt: 300 }), w + 'D wants p2'); must(cm(T0 + 5, { type: 'cm.assign', team: 'A', pid: 'p2', amt: 400 }), w + 'who goes to A'); eq(A.view(S, 'C').my.gone, undefined, w + 'nothing yet'); A.tick(S, T0 + 1801e3);
    eq(['A', 'B', 'C', 'D'].map((t) => A.view(S, t).my.gone), [['L1'], ['L1'], undefined, ['L2']], w + 'each hears of its own'); ok(!/_mx/.test(JSON.stringify(['A', 'B', 'C', 'D', null].map((t) => A.view(S, t)))), w + 'and of nobody else\'s'); }
  // a max of 0 with a bid means none typed: the one the team had stays
  must(go(S, T0 + 21e3, 'C', { type: 'max', pid: 'p5', amt: 500 }), 'max: C wants p5'); must(go(S, T0 + 22e3, 'A', { type: 'nominate', pid: 'p5', amt: 100 }), 'max: A puts him up'); eq([S.lots[1].by, S.lots[1].bid], ['C', 110], 'max: C leads at once'); must(go(S, T0 + 23e3, 'A', { type: 'bid', lot: S.lots[1].id, amt: 300, max: 400 }), 'max: A up to 4.0'); eq([S.lots[1].by, S.lots[1].bid], ['C', 410], 'max: C still');
  must(go(S, T0 + 24e3, 'A', { type: 'max', pid: 'p6', amt: 700 }), 'max: A wants p6'); must(cm(T0 + 25e3, { type: 'cm.void', lot: 'L2' }), 'max: a place on the board'); must(cm(T0 + 26e3, { type: 'cm.nominate', team: 'A', pid: 'p6', amt: 100 }), 'max: p6 up'); must(cm(T0 + 26e3, { type: 'cm.bid', team: 'D', lot: lotFor(S, 'p6').id, amt: 700 }), 'max: D at A\'s max'); eq([lotFor(S, 'p6').by, lotFor(S, 'p6').bid], ['A', 700], 'max: A had it first');
  must(go(S, T0 + 27e3, 'B', { type: 'max', pid: 'p7', amt: 600 }), 'max: B wants p7'); must(cm(T0 + 28e3, { type: 'cm.void', lot: lotFor(S, 'p5').id }), 'max: a place again'); must(go(S, T0 + 29e3, 'B', { type: 'nominate', pid: 'p7', amt: 200, max: 0 }), 'max: B puts him up, no max typed'); eq(A.myMax(S, 'B', 'p7'), 600, 'max: the 6.0 stays');
  // two max bids one budget can't both pay for: the player whose clock runs out first gets it, whichever went up first
  [[0, 1], [1, 0]].forEach(([i, j]) => {
    const S = mk({ settings: { reserve: false, openSecs: 1800, extSecs: 60, sleepBids: true } }), cm = h(S), pid = ['p1', 'p2'], x = A.team(S, 'C'); must(cm(T0, { type: 'cm.start' }), 'first clock: start');
    must(go(S, T0 + 1, 'A', { type: 'nominate', pid: 'p1', amt: 200 }), 'first clock: p1'); must(go(S, T0 + 2, 'B', { type: 'nominate', pid: 'p2', amt: 200 }), 'first clock: p2'); must(cm(T0 + 3, { type: 'cm.clock', lot: lotFor(S, pid[i]).id, secs: 600 }), 'first clock: ' + pid[i] + ' ends first'); must(cm(T0 + 4, { type: 'cm.team', team: 'C', budget: 100 }), 'first clock: C has 1.0');
    pid.forEach((p) => must(go(S, T0 + 5, 'C', { type: 'max', pid: p, amt: 300 }), 'first clock: C up to 3.0 on ' + p)); eq(S.lots.map((l) => l.by), ['A', 'B'], 'first clock: no money for either'); must(cm(T0 + 6, { type: 'cm.team', team: 'C', budget: 300 }), 'first clock: money for one'); eq([x.budget, lotFor(S, pid[i]).by, lotFor(S, pid[j]).by], [300, 'C', j ? 'B' : 'A'], 'first clock: C leads ' + pid[i]);
  });
  // outbid on a player, with a max on him and one on another whose clock ends first, and money for one: he answers where he was
  // outbid ('same', the default), or the clock decides ('clock', and every auction from before the setting)
  ['same', 'clock', ''].forEach((o) => {
    const S = mk({ settings: { reserve: false, openSecs: 1800, extSecs: 60, sleepBids: true, outbid: o || 'same' } }), w = 'outbid ' + (o || 'not set') + ': '; cm = h(S); if (!o) delete S.settings.outbid;
    must(cm(T0, { type: 'cm.start' }), w + 'start'); must(cm(T0, { type: 'cm.team', team: 'A', budget: 800 }), w + 'A has 8.0'); must(go(S, T0 + 1, 'B', { type: 'nominate', pid: 'p1', amt: 300 }), w + 'B leads p1'); must(go(S, T0 + 2, 'A', { type: 'nominate', pid: 'p2', amt: 500, max: 800 }), w + 'A leads p2, up to 8.0');
    must(cm(T0 + 3, { type: 'cm.clock', lot: lotFor(S, 'p1').id, secs: 600 }), w + 'p1 ends first'); must(go(S, T0 + 4, 'A', { type: 'max', pid: 'p1', amt: 700 }), w + 'A would go to 7.0 on p1'); eq(lotFor(S, 'p1').by, 'B', w + 'no money for that now');
    must(go(S, T0 + 5, 'C', { type: 'bid', lot: lotFor(S, 'p2').id, amt: 600 }), w + 'C bids 6.0 on p2'); eq(['p1', 'p2'].map((p) => [lotFor(S, p).by, lotFor(S, p).bid]), o === 'same' ? [['B', 300], ['A', 610]] : [['A', 310], ['C', 600]], w + 'where A answers');
    // ... and why the other max didn't (the card, the pop-up and the phone's alert say it with these words)
    eq(['p1', 'p2'].map((p) => A.maxHeld(S, 'A', lotFor(S, p), A.myMax(S, 'A', p))), o === 'same' ? ['the most you can bid on him now is $1.9M', ''] : ['', 'the most you can bid on him now is $4.9M'], w + 'why the other one waits');
    if (o === 'same') { must(go(S, T0 + 6, 'C', { type: 'bid', lot: lotFor(S, 'p2').id, amt: 900 }), w + 'C bids 9.0, more than A has'); eq(['p1', 'p2'].map((p) => [lotFor(S, p).by, lotFor(S, p).bid]), [['A', 310], ['C', 900]], w + 'then the money is free for p1'); }
  });
  no(cm(T0 + 7, { type: 'cm.settings', patch: { outbid: 'both' } }), 'outbid: only the two', /same player first/);
  // (the last of them is an auction from before the setting: changed, the history says what it was)
  must(cm(T0 + 8, { type: 'cm.settings', patch: { outbid: 'same' } }), 'outbid: changed'); ok(/goes to the player whose clock ends first → the player it was just outbid on/.test(A.setChange('outbid', undefined, 'same')), 'outbid: the change in words: ' + A.setChange('outbid', undefined, 'same'));
  { const S = mk({ settings: { reserve: false } }); const c1 = h(S); must(c1(T0, { type: 'cm.start' }), 'held: start'); must(c1(T0, { type: 'cm.team', team: 'A', budget: 900, spots: 1 }), 'held: A has one spot'); must(go(S, T0 + 1, 'B', { type: 'nominate', pid: 'p1', amt: 300 }), 'held: B leads p1'); must(go(S, T0 + 2, 'A', { type: 'nominate', pid: 'p2', amt: 100 }), 'held: A leads p2');
    must(go(S, T0 + 3, 'A', { type: 'max', pid: 'p1', amt: 500 }), 'held: a max on p1'); const L = lotFor(S, 'p1'); eq([A.maxHeld(S, 'A', L, 500), A.maxHeld(S, 'A', L, 300), A.maxHeld(S, 'A', lotFor(S, 'p2'), 500), A.maxHeld(S, 'C', L, 0)], ['you have no open spot left', '', '', ''], 'held: a full roster; not a max that was topped, a player it leads, or no max'); }
  // an undo refused only because of that kept $0.1M: the sums in the refusal have to add up
  { const S = mk({ htd: { 1: 'A' }, settings: { openSecs: 1800, extSecs: 60, nomPerTeam: 4 } }), c1 = h(S); must(c1(T0, { type: 'cm.start' }), 'kept, undo: start'); must(c1(T0, { type: 'cm.team', team: 'A', budget: 410, spots: 4 }), 'kept, undo: A has 4.1 for four');
    must(go(S, T0 + 1, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'kept, undo: p1 for 0.9'); must(go(S, T0 + 2, 'A', { type: 'nominate', pid: 'p2', amt: 105 }), 'kept, undo: p2'); must(go(S, T0 + 3, 'B', { type: 'bid', lot: lotFor(S, 'p2').id, amt: 200 }), 'kept, undo: B outbids A'); must(go(S, T0 + 4, 'A', { type: 'nominate', pid: 'p3', amt: 110 }), 'kept, undo: A spends it');
    no(c1(T0 + 5, { type: 'cm.undo', lot: lotFor(S, 'p2').id }), 'kept, undo: refused, and why', /with \$1\.05M left for its 1 other open spot \(\$1\.0M is kept for each, and \$0\.1M in case it's outbid on a hometown player it leads/); }
  // the same when the commissioner bids for a team in the night, with bids closed: in the morning the maxes answer on the players bid on, in the order of
  // those bids (it was the last one first: A answered on the player it lost second), and come out as the same bids do by day. The clock that ends first is the other one
  [false, true].forEach((night) => ['same', 'clock'].forEach((o) => {
    const N = Date.UTC(2027, 6, 14, 2, 0), M = Date.UTC(2027, 6, 14, 12, 0), t = night ? M - 6 * 3600e3 : N + 3600e3, w = 'two bids ' + (night ? 'in the night, ' : 'by day, ') + o + ': ', S = mk({ settings: { reserve: false, openSecs: 12 * 3600, extSecs: 60, sleepBids: false, sleep: { on: true, from: 0, to: 480, tz: 'America/New_York' }, outbid: o } }), cm = h(S);
    must(cm(N, { type: 'cm.start' }), w + 'start'); must(cm(N, { type: 'cm.team', team: 'A', budget: 800 }), w + 'A has 8.0'); ['p1', 'p2'].forEach((p, i) => must(go(S, N + 1 + i, 'A', { type: 'nominate', pid: p, amt: 300, max: 700 }), w + 'A leads ' + p + ', up to 7.0')); must(cm(N + 4, { type: 'cm.clock', lot: lotFor(S, 'p1').id, secs: 3 * 3600 }), w + 'p1 ends first');
    [['p2', 'B'], ['p1', 'C'], ['p2', 'D']].forEach(([p, x], i) => must(cm(t + i * 1000, { type: 'cm.bid', lot: lotFor(S, p).id, team: x, amt: i > 1 ? 480 : 450 }), w + x + ' on ' + p)); if (night) { eq(S.lots.map((l) => l.by), ['C', 'D'], w + 'nobody answers in the night'); A.tick(S, M + 1); }
    eq(['p1', 'p2'].map((p) => [lotFor(S, p).by, lotFor(S, p).bid]), o === 'clock' ? [['A', 460], ['D', 480]] : [['C', 450], ['A', 490]], w + 'who leads'); eq(S.wait, undefined, w + 'nothing waits any more');
  }));
  ['same', 'clock'].forEach((o) => {
    const N = Date.UTC(2027, 6, 14, 2, 0), M = Date.UTC(2027, 6, 14, 12, 0), w = 'outbid in the night, ' + o + ': ', S = mk({ settings: { reserve: false, openSecs: 12 * 3600, extSecs: 60, sleepBids: false, sleep: { on: true, from: 0, to: 480, tz: 'America/New_York' }, outbid: o } }), cm = h(S);
    must(cm(N, { type: 'cm.start' }), w + 'start'); must(cm(N, { type: 'cm.team', team: 'A', budget: 800 }), w + 'A has 8.0'); must(go(S, N + 1, 'B', { type: 'nominate', pid: 'p1', amt: 300 }), w + 'B leads p1'); must(go(S, N + 2, 'A', { type: 'nominate', pid: 'p2', amt: 300, max: 700 }), w + 'A leads p2, up to 7.0');
    must(go(S, N + 3, 'A', { type: 'max', pid: 'p1', amt: 700 }), w + 'and p1 up to 7.0'); must(cm(N + 4, { type: 'cm.clock', lot: lotFor(S, 'p1').id, secs: 3 * 3600 }), w + 'p1 ends first'); eq([lotFor(S, 'p1').by, lotFor(S, 'p1').bid], ['A', 310], w + 'A leads both');
    must(cm(M - 6 * 3600e3, { type: 'cm.bid', lot: lotFor(S, 'p1').id, team: 'B', amt: 450 }), w + 'the commissioner bids 4.5 on p1 for B'); must(cm(M - 5 * 3600e3, { type: 'cm.bid', lot: lotFor(S, 'p2').id, team: 'C', amt: 450 }), w + 'and 4.5 on p2 for C'); A.tick(S, M - 3600e3); eq(S.lots.map((l) => l.by), ['B', 'C'], w + 'nobody answers in the night');
    A.tick(S, M + 1); eq(['p1', 'p2'].map((p) => [lotFor(S, p).by, lotFor(S, p).bid]), [['A', 460], ['C', 450]], w + 'the morning: p1 first, as by day');
  });
  // a hometown player led at the minimum costs less than the minimum: the rest is kept while somebody can still outbid the team on him, and
  // free once he's won (found by the mock auctions: a team spent it, was outbid, and couldn't fill its last spot)
  S = mk({ htd: { 1: 'A' }, settings: { openSecs: 1800, extSecs: 60, nomPerTeam: 3 } }); cm = h(S); must(cm(T0, { type: 'cm.start' }), 'kept: start'); must(cm(T0, { type: 'cm.team', team: 'A', budget: 400, spots: 4 }), 'kept: A has 4.0 for four'); eq([A.capFor(S, 'A', 'p1'), A.capFor(S, 'A', 'p2')], [111, 100], 'kept: before he is up');
  must(go(S, T0 + 1, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'kept: A leads p1 for 0.9'); eq([A.room(S, 'A').money, A.room(S, 'A').low, A.capFor(S, 'A', 'p2')], [310, 10, 100], 'kept: the 0.1 isn\'t for others'); no(go(S, T0 + 2, 'A', { type: 'nominate', pid: 'p2', amt: 110 }), 'kept: refused', /keeps \$1\.0M for each of its 2 other open spots and \$0\.1M in case it's outbid on a hometown player/);
  must(go(S, T0 + 3, 'A', { type: 'nominate', pid: 'p2', amt: 100 }), 'kept: p2 at the minimum'); must(go(S, T0 + 4, 'B', { type: 'bid', lot: 'L1', amt: 150 }), 'kept: B outbids A on p1'); eq([A.room(S, 'A').money, A.room(S, 'A').spotsLeft], [300, 3], 'kept: enough for every spot'); must(cm(T0 + 5, { type: 'cm.undo', lot: 'L1' }), 'kept: undone');
  A.tick(S, T0 + 1801e3); eq([A.sale(S, 'p1').pay, A.room(S, 'A').low, A.capFor(S, 'A', 'p3')], [90, 0, 110], 'kept: won, the 0.1 is free');
  // ... and the team's max on another player has that 0.1 too, the moment he's won: it bids then, not after the next move somebody makes (that player went
  // to the team before, though the max was as high and set first). The player next to be sold waits for it, when both clocks have run out in one look
  [900, 1800].forEach((left) => {
    const S = mk({ htd: { 1: 'A' }, settings: { openSecs: 1800, extSecs: 60, nomPerTeam: 3 } }), cm = h(S), w = 'freed ' + left + ': '; must(cm(T0, { type: 'cm.start' }), w + 'start'); must(cm(T0, { type: 'cm.team', team: 'A', budget: 510, spots: 2 }), w + 'A has 5.1 for two');
    must(go(S, T0 + 1, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), w + 'A leads p1 for 0.9'); must(go(S, T0 + 2, 'B', { type: 'nominate', pid: 'p2', amt: 400 }), w + 'B leads p2'); must(go(S, T0 + 3, 'A', { type: 'max', pid: 'p2', amt: 600 }), w + 'A up to 6.0');
    must(go(S, T0 + 4, 'B', { type: 'bid', lot: 'L2', amt: 420 }), w + 'B bids 4.2, over the 4.1 A can'); must(cm(T0 + 5, { type: 'cm.clock', lot: 'L1', secs: left - 1 }), w + 'p1 ends first'); eq([S.lots[1].by, S.lots[1].bid], ['B', 420], w + 'B leads');
    const at = T0 + (left === 900 ? 901e3 : 1801e3), ng = S.ng; A.tick(S, at); eq([A.sale(S, 'p1').pay, S.lots.map((l) => [l.pid, l.by, l.bid, l.ends])], [90, [['p2', 'A', 420, left === 900 ? T0 + 2 + 1800e3 : at + 60e3]]], w + 'p1 won, and A\'s max leads p2'); eq(S.ng, ng + 1, w + 'one move');
  });
  // ... the same when the commissioner enters a player for less than the minimum (found by the random auctions)
  { const S = mk({ htd: { 1: 'A' }, settings: { openSecs: 1800, extSecs: 60, nomPerTeam: 3 } }), cm = h(S), w = 'freed, entered: '; must(cm(T0, { type: 'cm.start' }), w + 'start'); must(cm(T0, { type: 'cm.team', team: 'A', budget: 510, spots: 2 }), w + 'A has 5.1 for two');
    must(go(S, T0 + 1, 'B', { type: 'nominate', pid: 'p2', amt: 400 }), w + 'B puts p2 up'); must(go(S, T0 + 2, 'A', { type: 'max', pid: 'p2', amt: 600 }), w + 'A can go to 4.1'); must(go(S, T0 + 3, 'B', { type: 'bid', lot: 'L1', amt: 420 }), w + 'B bids 4.2'); eq(S.lots[0].by, 'B', w + 'not enough');
    must(cm(T0 + 4, { type: 'cm.assign', team: 'A', pid: 'p1', amt: 100 }), w + 'A gets p1 for 0.9'); eq([S.lots[0].by, S.lots[0].bid], ['A', 420], w + 'and leads p2, its max being the older one'); }
  // an auction from before the money kept for a hometown player and the 'outbid' setting (neither was there before Dec 24, 2026): its records give the auction
  // it was, whatever is in them. HQ's changes brought in don't set the new rule unasked, and the history names both when it's picked
  { const sheet = { com: [500], adj: [] }, teams = ['A', 'B', 'C'].map((t) => ({ t, name: 'Team ' + t, budget: 400, spots: 4, cap: sheet })), pool = [1, 2, 3].map((i) => ({ id: 'p' + i, n: 'Player ' + i, pos: 'F', htd: i === 1 ? 'A' : undefined }));
    const S = A.create({ id: 'old', settings: { sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' }, nomPerTeam: 3 }, teams, pool }, T0), cm = h(S), w = 'from before: '; delete S.settings.outbid;
    must(cm(T0, { type: 'cm.sync', teams: teams.map((x) => ({ t: x.t, spots: x.t === 'B' ? 5 : 4, cap: sheet })), pool }), w + 'HQ\'s changes'); eq([S.settings.outbid, A.team(S, 'B').spots], [undefined, 5], w + 'no new rule with them'); must(cm(T0, { type: 'cm.start' }), w + 'start');
    must(go(S, T0 + 1, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), w + 'A leads p1 for 0.9'); eq([A.room(S, 'A').low, A.capFor(S, 'A', 'p2')], [0, 110], w + 'nothing more is kept'); must(go(S, T0 + 2, 'A', { type: 'nominate', pid: 'p2', amt: 110 }), w + 'as it was then');
    must(cm(T0 + 3, { type: 'cm.settings', patch: { outbid: 'same' } }), w + 'picked now'); const x = S.log.filter((e) => e.k === 'set').pop().x || ''; ok(/ends first → the player it was just outbid on/.test(x), w + 'said in words: ' + x); eq(A.room(S, 'A').low, 10, w + 'and kept from then on'); }
  // an undo puts a team back where its own bid had been taken: $1.9M for two spots, led by a hometown player at $0.9M. With the money really spent it's
  // still refused, and says what is kept
  S = mk({ htd: { 1: 'A', 2: 'A' }, settings: { openSecs: 1800, extSecs: 60, nomPerTeam: 3 } }); cm = h(S); must(cm(T0, { type: 'cm.start' }), 'back: start'); must(cm(T0, { type: 'cm.team', team: 'A', budget: 190, spots: 2 }), 'back: A has 1.9 for two');
  must(go(S, T0 + 1, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'back: A leads p1'); must(go(S, T0 + 2, 'B', { type: 'bid', lot: 'L1', amt: 110 }), 'back: B by mistake'); must(cm(T0 + 3, { type: 'cm.undo', lot: 'L1' }), 'back: A leads p1 again'); eq([S.lots[0].by, S.lots[0].bid], ['A', 100], 'back: at 1.0');
  [[200, true], [205, false]].forEach(([p3, may]) => {
    const S = mk({ htd: { 1: 'A' }, settings: { openSecs: 1800, extSecs: 60, nomPerTeam: 3 } }), cm = h(S), w = 'spent ' + p3 + ': '; must(cm(T0, { type: 'cm.start' }), w + 'start'); must(cm(T0, { type: 'cm.team', team: 'A', budget: 600, spots: 4 }), w + 'A has 6.0 for four');
    must(go(S, T0 + 1, 'A', { type: 'nominate', pid: 'p2', amt: 200 }), w + 'p2'); must(go(S, T0 + 2, 'B', { type: 'bid', lot: 'L1', amt: 210 }), w + 'B bids'); must(go(S, T0 + 3, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), w + 'p1 for 0.9'); must(go(S, T0 + 4, 'A', { type: 'nominate', pid: 'p3', amt: p3 }), w + 'p3');
    if (may) must(cm(T0 + 5, { type: 'cm.undo', lot: 'L1' }), w + 'the minimum is still there'); else no(cm(T0 + 5, { type: 'cm.undo', lot: 'L1' }), w + 'not any more', /\$1\.05M left for its 1 other open spot \(\$1\.0M is kept for each, and \$0\.1M in case it's outbid on a hometown player/);
  });
  // two nominations owed (fewer per team while three players were up): the next two sales give none back, the third does
  S = mk({ settings: { nomPerTeam: 3, openSecs: 1800, tokenTo: 'nominator' } }); cm = h(S); must(cm(T0, { type: 'cm.start' }), 'owed: start'); ['p1', 'p2', 'p3'].forEach((p, i) => must(go(S, T0 + 1 + i, 'A', { type: 'nominate', pid: p, amt: 100 }), 'owed: ' + p)); must(cm(T0 + 5, { type: 'cm.settings', patch: { nomPerTeam: 1 } }), 'owed: one per team now');
  eq([S.tok.A, S.owe && S.owe.A, S.lots.map((l, i) => { cm(T0 + 10 + i, { type: 'cm.clock', lot: 'L' + (i + 1), secs: 60 * (i + 1) }); return 0; }).length], [0, 2, 3], 'owed: two'); eq([1, 2, 3].map((i) => { A.tick(S, T0 + i * 60e3 + 20); return S.tok.A; }), [0, 0, 1], 'owed: only the third sale gives one back');
  // a sale the commissioner enters: the hometown discount is noted; corrected, it keeps who put him up and how many bids there were; given back, the later seasons have the money again
  S = mk({ htd: { 1: 'A', 2: 'A' }, settings: { nomPerTeam: 3, openSecs: 600, extSecs: 60, htdPct: 10, caps: [2000, 2100, 2200], bands: [[100, 290, 1], [300, 440, 2], [450, null, 3]] } }); S.teams.forEach((x) => { x.cap = { com: [0, 100, 300], adj: [0, 0, 0] }; x.budget = 2000; }); cm = h(S); must(cm(T0, { type: 'cm.start' }), 'sale: start');
  must(cm(T0 + 1, { type: 'cm.assign', pid: 'p1', team: 'A', amt: 500 }), 'sale: p1 to his hometown team'); must(cm(T0 + 1, { type: 'cm.assign', pid: 'p2', team: 'B', amt: 500 }), 'sale: p2 to another'); eq(A.results(S).map((r) => [r.t, r.pay, r.htd]), [['A', 450, true], ['B', 500, false]], 'sale: 10% off for one of them'); eq([1, 2, 3].map((k) => A.seasonRoom(S, 'B', k)), [1500, 1400, null], 'sale: three seasons of him');
  must(cm(T0 + 2, { type: 'cm.unsell', lot: S.done[1].id }), 'sale: given back'); eq([1, 2].map((k) => A.seasonRoom(S, 'B', k)), [2000, 1900], 'sale: the room is back');
  must(go(S, T0 + 3, 'C', { type: 'nominate', pid: 'p3', amt: 100 }), 'sale: p3 up'); [['D', 200], ['C', 300], ['D', 400]].forEach(([t, amt], i) => must(go(S, T0 + 4 + i, t, { type: 'bid', lot: lotFor(S, 'p3').id, amt }), 'sale: ' + t)); A.tick(S, T0 + 601e3); const d0 = A.sale(S, 'p3'); eq([d0.by, d0.n], ['D', 4], 'sale: D has him after four bids'); must(cm(T0 + 602e3, { type: 'cm.fixsale', lot: d0.id, amt: 350 }), 'sale: the price corrected'); eq(A.results(S).filter((r) => r.pid === 'p3').map((r) => [r.t, r.bid, r.term, r.nomBy, r.bids]), [['D', 350, 2, 'Team C', 4]], 'sale: corrected, with C\'s nomination and the four bids');
  eq(A.wrap(S), 'That\'s the auction: 2 players sold for $8.0M a year. Highest bids: Player 1 $5.0M (Team A), Player 3 $3.5M (Team D). Spent the most: Team A, $4.5M on 1 player. The whole story is on Results, under How it went.', 'sale: the last word in the chat');
  // the last word with everybody level: the fourth at the same price, and all who spent as much, are in it
  { const Q = mk({ settings: { nomPerTeam: 3, openSecs: 600, extSecs: 60 } }), c2 = h(Q); must(c2(T0, { type: 'cm.start' }), 'level: start'); ['A', 'B', 'C', 'D'].forEach((t, i) => must(c2(T0 + 1 + i, { type: 'cm.assign', pid: 'p' + (i + 1), team: t, amt: 500 }), 'level: ' + t));
    ok(/Highest bids: Player 1 \$5\.0M \(Team A\), Player 2 \$5\.0M \(Team B\), Player 3 \$5\.0M \(Team C\) and 1 more at \$5\.0M\. Spent the most: Team A, Team B, Team C and Team D, \$5\.0M each\./.test(A.wrap(Q)), 'level: the last word names them all', A.wrap(Q));
    eq([A.row([]), A.row(['a']), A.row(['a', 'b']), A.row(['a', 'b', 'c', 'd', 'e', 'f'])], ['', 'a', 'a and b', 'a, b, c and 3 more'], 'names in a row'); eq(A.best([3, 5, 1, 5], (x) => x), [5, 5], 'the best, all of them'); }
  no(cm(T0 + 603e3, { type: 'cm.team', team: 'D', spots: 5 }), 'sale: the same open spots are no change', /^Nothing changed/);
  // a lower cap asks nothing about a team that is over it without having won anybody
  S = mk({ settings: { caps: [2000, 2100] } }); S.teams.forEach((x, i) => { x.cap = { com: [i ? 0 : 1900, 0], adj: [] }; x.budget = i ? 2000 : 100; }); cm = h(S); must(cm(T0, { type: 'cm.settings', patch: { caps: [1500, 2100] } }), 'lower cap: nobody has won or leads anyone'); eq(S.teams.map((x) => x.budget), [-400, 1500, 1500, 1500], 'lower cap: the budgets follow');
  // a pause over an undone bid's clock: that one stood still too, and the night doesn't count
  S = mk({ settings: { sleep: { on: true, from: 0, to: 480, tz: 'America/New_York' }, openSecs: 3 * 3600, extSecs: 6 * 3600, sleepBids: false } }); cm = h(S); { const e = T0 + 8 * H; must(cm(e, { type: 'cm.start' }), 'undo after a pause: start, 8 PM'); must(go(S, e, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'undo after a pause: up until 11 PM'); must(go(S, e + 10 * M, 'B', { type: 'bid', lot: 'L1', amt: 200 }), 'undo after a pause: a bid at 8:10, six hours'); eq(S.lots[0].ends, e + 10 * M + 14 * H, 'undo after a pause: 10:10 AM');
    must(cm(e + 20 * M, { type: 'cm.pause' }), 'undo after a pause: paused at 8:20'); must(cm(e + 2 * H, { type: 'cm.resume' }), 'undo after a pause: on at 10 PM'); must(cm(e + 2 * H, { type: 'cm.undo', lot: 'L1' }), 'undo after a pause: undone'); eq([S.lots[0].by, S.lots[0].ends], ['A', e + 12 * H + 40 * M], 'undo after a pause: the 2 h 40 min he had: two before midnight, 40 min from 8 AM'); }
  // the next thing on the clock is the earliest; the kind of contract a call becomes; a call that costs a team over its cap nothing more
  eq([[50, 0, 0], [50, 70, 0], [50, 0, 70], [50, 40, 0], [50, 0, 40], [0, 0, 40], [0, 30, 0], [0, 0, 0]].map(([l, t, dry]) => A.nextDue({ status: 'live', settings: {}, lots: l ? [{ ends: 60 }, { ends: l }] : [], turn: t ? { i: 0, ends: t } : null, dry })), [50, 50, 50, 40, 40, 40, 30, 0], 'the next thing on the clock');
  eq([[60, 50], [40, 50], [0, 50]].map(([l, t]) => A.nextDue({ status: 'live', settings: {}, lots: l ? [{ ends: l }] : [], lastAt: { at: t, told: 1 } })).concat([[60], []].map((l) => A.nextDue({ status: 'live', settings: {}, lots: l.map((x) => ({ ends: x })), last: { at: 5, end: 1 } }))), [50, 40, 50, 60, 5], 'the next thing on the clock: a time set for the last players, and those who are still up after it');
  eq([['grad', 1], ['grad', 3], ['elc', 1], ['elc', 2], ['rfa', 1], ['rfa', 2]].map(([kind, pick]) => A.callCt({ kind, pick })), ['ELC1', 'ELC1', 'ELC1', 'RFA1', 'RFA1', 'RFA1'], 'what a call is written down as');
  S = A.create({ id: 'c', settings: { caps: [2000, 2100], sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } }, teams: ['A', 'B'].map((t) => ({ t, name: 'Team ' + t, budget: 0, spots: 3, cap: { com: [1500, 0], adj: [], sheet: [] } })), pool: [{ id: 'x1', n: 'X One' }], calls: [{ id: 'k1', t: 'A', n: 'K One', pos: 'F', kind: 'rfa', opts: [[1, 300], [2, 350]], proj: 1, base: { c: [300], sp: 1 } }] }, T0); cm = h(S);
  must(cm(T0, { type: 'cm.assign', pid: 'x1', team: 'A', amt: 700, force: 1 }), 'over already: A is 2.0 over'); eq(A.room(S, 'A').money, -200, 'over already: by 2.0'); no(go(S, T0, 'A', { type: 'call', pid: 'k1', y: 2 }), 'over already: a dearer one', /over your cap/); must(go(S, T0, 'A', { type: 'call', pid: 'k1', y: 1 }), 'over already: for what the sheet has for him, he can stay');
  { const x = A.team(S, 'A'), was = [x.budget, x.spots, x.cap.com.slice()]; must(go(S, T0, 'A', { type: 'call', pid: 'k1', y: null }), 'over already: and taken back, with no line on the sheet for him'); eq([A.call(S, 'k1').pick === undefined, x.cap.sheet, [x.budget, x.spots, x.cap.com]], [true, [], was], 'over already: the sheet as it was'); }
  // a sale put back on the board under other contract years: a later season it no longer fits in stops it
  S = mk({ settings: { caps: [2000, 2100], futureCap: 'block', bands: [[100, 290, 1], [300, null, 2]] } }); S.teams.forEach((x) => { x.cap = { com: [0, 2000], adj: [] }; x.budget = 2000; }); cm = h(S); must(cm(T0, { type: 'cm.start' }), 'reopen: start'); must(cm(T0 + 1, { type: 'cm.assign', pid: 'p1', team: 'A', amt: 250 }), 'reopen: a one-year deal'); must(cm(T0 + 2, { type: 'cm.settings', patch: { bands: [[100, 190, 1], [200, null, 2]] } }), 'reopen: from 2.0 it is two years now');
  no(cm(T0 + 3, { type: 'cm.unsell', lot: S.done[0].id, how: 'reopen' }), 'reopen: two years of him don\'t fit', /over its cap/); must(cm(T0 + 4, { type: 'cm.unsell', lot: S.done[0].id, how: 'reopen', force: 1 }), 'reopen: anyway'); eq([S.lots.length, S.done.length, A.futureOver(S, 'A')], [1, 0, [1]], 'reopen: he is up again');
  // HQ's rosters again: the history names the teams that moved, a later season too
  S = A.create({ id: 'c', settings: { caps: [2000, 2100] }, teams: ['A', 'B'].map((t) => ({ t, name: 'Team ' + t, budget: 0, spots: 3, cap: { com: [1500, 0], adj: [] } })), pool: [{ id: 'x1', n: 'X One' }] }, T0); cm = h(S); { const again = (com) => { must(cm(T0 + 1, { type: 'cm.sync', teams: ['A', 'B'].map((t) => ({ t, spots: 3, cap: { com: t === 'A' ? com : [1500, 0], adj: [] } })), pool: [{ id: 'x1', n: 'X One' }] }), 'moved: brought in'); return S.log[S.log.length - 1].x.split(' into')[0]; };
    eq([again([1500, 0]), again([1500, 90]), again([1600, 90])], ['0 teams\' cap or spots changed; 0 players', '1 team\'s cap or spots changed (Team A later seasons); 0 players', '1 team\'s cap or spots changed (Team A $5.0M → $4.0M); 0 players'], 'moved: which team'); }
  // no passing while the room is closed overnight; a max with a nomination up to the top bid; a player taken out can't go up
  S = mk({ settings: { nomMode: 'turns', nomSecs: 0, sleepBids: false, maxBid: 600, sleep: { on: true, from: 0, to: 480, tz: 'America/New_York' } } }); cm = h(S); must(cm(T0, { type: 'cm.start' }), 'night: start'); no(go(S, T0 + 13 * H, 'A', { type: 'pass' }), 'night: A passes at 1 AM', /closed overnight/); must(go(S, T0 + 21 * H, 'A', { type: 'pass' }), 'night: and at 9 AM');
  no(go(S, T0 + 21 * H, 'B', { type: 'nominate', pid: 'p1', amt: 100, max: 700 }), 'top bid: a max over it', /most anyone can bid/); must(cm(T0 + 21 * H, { type: 'cm.pool', pid: 'p1', remove: 1 }), 'top bid: p1 out of the pool'); eq([A.available(S, 'p1'), A.available(S, 'p2'), A.available(S, 'zz')], [false, true, false], 'top bid: who can go up'); must(go(S, T0 + 21 * H, 'B', { type: 'nominate', pid: 'p2', amt: 100, max: 500 }), 'top bid: a max under it'); eq([A.myMax(S, 'B', 'p2'), A.available(S, 'p2')], [500, false], 'top bid: up');
  // a sale corrected to another team, with nominations that go to the winner: the nomination goes along unless it is used already
  [0, 1].forEach((used) => { const S = mk({ settings: { nomMode: 'tokens', tokenTo: 'winner', nomPerTeam: 1, openSecs: 600, extSecs: 60 } }), cm = h(S); must(cm(T0, { type: 'cm.start' }), 'moved along: start'); must(go(S, T0 + 1, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), 'moved along: p1'); A.tick(S, T0 + 601e3); eq(S.tok.A, 1, 'moved along: A won him and has one back'); if (used) must(go(S, T0 + 602e3, 'A', { type: 'nominate', pid: 'p2', amt: 100 }), 'moved along: used'); must(cm(T0 + 603e3, { type: 'cm.fixsale', lot: S.done[0].id, team: 'B' }), 'moved along: it was B'); eq([S.tok.A, S.tok.B], used ? [0, 1] : [0, 2], 'moved along: nominations, ' + (used ? 'used' : 'not used')); });
  ok(!!A.cleanSettings({ firstSeason: '2027/28' }, A.defaults()).err && !!A.cleanSettings({ firstSeason: '27-28' }, A.defaults()).err && !A.cleanSettings({ firstSeason: '2027-28' }, A.defaults()).err, 'settings: how a season is written');
})();

// ------------------------------------------------------------------ a trade while the auction is on (docs/AUCTION_ROOM.md, "A trade while the auction is on")
(function () {
  const J = JSON.stringify, row = (id, n, c, ct) => ({ id, n, c, ct: ct || 'BID', pos: 'F' });
  const setup = (set) => ({ id: 'tr', settings: Object.assign({ caps: [2000, 2100, 2200], futureCap: 'block', openSecs: 3600, extSecs: 600, nomPerTeam: 3, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } }, set || {}),
    teams: [
      { t: 'A', name: 'Team A', budget: 0, spots: 4, cap: { com: [1150, 900, 150], adj: [], sheet: [row('k1', 'K One', [500, 500]), row('k2', 'K Two', [400]), row('c1', 'Call One', [250, 250], 'RFA1'), row('m1', 'M One', [0, 150, 150], 'MNR')] } },
      { t: 'B', name: 'Team B', budget: 0, spots: 5, cap: { com: [300, 500, 300], adj: [], sheet: [row('k3', 'K Three', [300, 300, 300]), row('e1', 'E One', [null, 200], 'ELC')] } },
      { t: 'C', name: 'Team C', budget: 0, spots: 3, cap: { com: [1800, 1800, 0], adj: [], sheet: [] } }, { t: 'D', name: 'Team D', budget: 0, spots: 2, cap: { com: [0, 0, 0], adj: [], sheet: [] } }],
    pool: Array.from({ length: 12 }, (_, i) => ({ id: 'p' + (i + 1), n: 'Player ' + (i + 1), pos: 'F', htd: i ? undefined : 'A' })), calls: [{ id: 'c1', t: 'A', n: 'Call One', pos: 'F', kind: 'rfa', sal: 100, opts: [[1, 110], [2, 250]], proj: 2, base: { c: [250, 250], sp: 1 } }] });
  const kit = (set, start) => { const base = setup(set), S = A.create(JSON.parse(J(base)), T0), recs = [], K = { S, n: 0, by: (t, a, c) => { const r = { at: T0 + 1000 * ++K.n, by: { t, c: c ? 1 : 0 }, a: JSON.parse(J(a)) }, was = J(S), x = A.apply(S, r); if (x.ok) recs.push(r); else ok(J(S) === was, 'a refused move changes nothing: ' + J(a)); return x; }, cm: (a) => K.by(null, a, 1),
    trade: (a, b, o) => K.cm(Object.assign({ type: 'cm.trade', sides: [a, b] }, o || {})), back: (id, o) => K.cm(Object.assign({ type: 'cm.undo', trade: id }, o || {})), again: () => { const R = A.create(JSON.parse(J(base)), T0); recs.forEach((r) => A.apply(R, JSON.parse(J(r)))); return J(R) === J(S); } };
    if (start !== false) must(K.cm({ type: 'cm.start', force: 1 }), 'trade: the auction opens'); return K; };
  const now = (S, t) => { const x = A.team(S, t), r = A.room(S, t); return [x.budget, x.spots, r.money, r.spotsLeft, [0, 1, 2].map((k) => A.seasonRoom(S, t, k))]; }, sheet = (S, t) => A.team(S, t).cap.sheet.map((r) => r.id).sort().join(' '), all = (S) => ['A', 'B', 'C', 'D'].map((t) => [t, now(S, t), sheet(S, t)]);
  const cap1 = { t: 'D', cap: [100] };

  let K = kit({}, false), S = K.S;
  no(K.trade({ t: 'A', pids: ['k1'] }, { t: 'B' }), 'trade: before the start it comes in with HQ\'s changes', /Bring in HQ's changes.*count twice/);
  must(K.cm({ type: 'cm.start', force: 1 }), 'trade: start');
  no(K.by('A', { type: 'cm.trade', sides: [{ t: 'A', pids: ['k1'] }, { t: 'B' }] }), 'trade: a manager can\'t enter one', /Only the commissioner/);
  must(K.cm({ type: 'cm.assign', pid: 'p1', team: 'A', amt: 500 }), 'trade: A wins Player 1 at $5.0M, pays $4.5M for three years');
  must(K.by('D', { type: 'nominate', pid: 'p2', amt: 100 }), 'trade: Player 2 is up');
  eq(A.tradable(S, 'A').map((x) => [x.p, x.a, x.w, x.sp]), [['k1', 500, 0, 1], ['p1', 450, 1, 1], ['k2', 400, 0, 1], ['c1', 250, 0, 1], ['m1', 0, 0, 0]], 'trade: what A can give: its contracts and the player it won');
  [[[{ t: 'A' }, { t: 'B' }], /Pick a player or type some cap space/], [[{ t: 'A', pids: ['k1'] }, { t: 'A' }], /two different teams/], [[{ t: 'A', pids: ['k1'] }], /Pick both teams/], [[{ t: 'A', pids: ['k1'] }, { t: 'Z' }], /Pick both teams/], [[{ t: 'A', pids: ['k1'] }, { t: '__proto__' }], /Pick both teams/], [undefined, /Pick both teams/],
    [[{ t: 'A', pids: ['k3'] }, { t: 'B' }], /K Three isn't on Team A's cap sheet, and Team A didn't get him/], [[{ t: 'B', pids: ['p1'] }, { t: 'A' }], /Player 1 is with Team A, not Team B/], [[{ t: 'D', pids: ['p2'] }, { t: 'A' }], /Player 2 is up for bids/], [[{ t: 'A', pids: ['k1', 'k1'] }, { t: 'B' }], /in the trade twice/], [[{ t: 'A', pids: ['nobody'] }, { t: 'B' }], /That player isn't on/],
    [[{ t: 'A', pids: ['__proto__'] }, { t: 'B' }], /up to 30 players/], [[{ t: 'A', pids: 'k1' }, { t: 'B' }], /up to 30 players/], [[{ t: 'A', cap: [-5] }, { t: 'B' }], /cap space in \$M/], [[{ t: 'A', cap: [1.5] }, { t: 'B' }], /cap space in \$M/], [[{ t: 'A', cap: [0, 0, 0, 100] }, { t: 'B' }], /no 2030-31 cap/]
  ].forEach(([sides, re]) => no(K.cm({ type: 'cm.trade', sides }), 'trade: refused ' + J(sides), re));
  no(K.trade({ t: 'A', pids: ['k1'] }, { t: 'B' }, { note: 'x'.repeat(121) }), 'trade: a note too long', /120 characters/);

  // everything at once, in both directions
  const before = all(S), sides = [{ t: 'A', pids: ['k1', 'p1', 'm1'], cap: [100, 0, 50] }, { t: 'B', pids: ['k3', 'e1'], cap: [null, 200] }], look = A.tradeLook(S, { sides, note: 'a 2028 2nd' }), was = J(S);
  eq(look.teams.map((x) => [x.t, x.money, x.spots, x.seasons[1]]), [['A', [400, 950], [3, 4], [2100 - 900 - 450, 2100 + 200 - 750]], ['B', [1700, 1150], [5, 4], [1600, 2100 - 200 - 650 - 450]]], 'trade: both teams before and after, for the form');
  eq([J(S) === was, look.short], [true, ''], 'trade: looking at it changes nothing');
  must(K.trade(sides[0], sides[1], { note: ' a 2028  2nd ' }), 'trade: contracts, a player won here and cap space, both ways');
  eq(now(S, 'A'), [950, 4, 950, 4, [950, 2100 + 200 - 750, 2200 - 50 - 300]], 'trade: A: K One\'s spot free, K Three\'s taken; M One (minors) and E One (nothing this season) take none');
  eq(now(S, 'B'), [1600, 5, 1150, 4, [1150, 2100 - 200 - 650 - 450, 2200 + 50 - 150 - 450]], 'trade: B pays Player 1\'s $4.5M in all three of his seasons');
  eq([sheet(S, 'A'), sheet(S, 'B')], ['c1 e1 k2 k3', 'k1 m1'], 'trade: the contracts are on the other sheets');
  eq([S.log[S.log.length - 1].k, S.log[S.log.length - 1].x], ['trade', 'Team A gives K One ($5.0M), Player 1 ($4.5M), M One ($0), $1.0M of 2027-28 cap space and $0.5M of 2029-30 cap space to Team B for K Three ($3.0M), E One ($0) and $2.0M of 2028-29 cap space (also: a 2028 2nd)'], 'trade: one line in the history');
  eq(A.audit(S), [], 'trade: the sums add up');
  // who won him stays; who has him now is said next to it
  const d1 = A.sale(S, 'p1'), r1 = A.results(S)[0], csv = A.resultsRows(S);
  eq([d1.by, A.holder(d1), r1.team, r1.now, csv[0][csv[0].length - 1], csv[1][4], csv[1][csv[1].length - 1], A.contractRows(S)[1][3]], ['A', 'B', 'Team A', 'B', 'Traded to', 'Team A', 'Team B', 'B'], 'trade: Results keep the winner, the contract sheet has the team he\'s with');
  const e1 = A.entries(S).find((x) => x.pid === 'p1'), te = A.tradeEntries(S);
  eq([e1.t, e1.now, A.entryDiff(e1, { t: 'A', sal: 450, ct: 'BID' }), A.entryDiff(e1, { t: 'B', sal: 450, ct: 'BID' }), A.entryDiff(e1, { t: 'C', sal: 450, ct: 'BID' })], ['A', 'B', 'still with A: the trade to B isn\'t in yet', '', 'on C'], 'trade: typed in for the team that won him, right once he\'s with his new one');
  eq([te.length, te[0].pid, te[0].ok], [1, 'trade:T1', false], 'trade: a line of its own to enter on Fantrax');
  must(K.cm({ type: 'cm.entered', pids: ['trade:T1'], sigs: [te[0].sig] }), 'trade: ticked off'); eq(A.tradeEntries(S)[0].ok, true, 'trade: and it shows');
  // with another team, his sale and his call stay as they are
  no(K.cm({ type: 'cm.unsell', lot: d1.id, how: 'pool' }), 'trade: his sale can\'t be given back', /Player 1 was traded to Team B since: take that trade back first/); no(K.cm({ type: 'cm.unsell', lot: d1.id, how: 'reopen', force: 1 }), 'trade: nor reopened', /was traded/); no(K.cm({ type: 'cm.fixsale', lot: d1.id, amt: 480, force: 1 }), 'trade: nor corrected', /was traded/);
  // traded on; the first trade can't be taken back before the second
  must(K.trade({ t: 'B', pids: ['p1'] }, { t: 'D' }), 'trade: B trades him on, for nothing here');
  eq([A.results(S)[0].now, A.room(S, 'B').won, A.room(S, 'D').won, S.log[S.log.length - 1].x], ['D', 0, 1, 'Team B gives Player 1 ($4.5M) to Team D'], 'trade: D has him now');
  no(K.back('T1'), 'undo: a later trade has one of its players', /Player 1 was traded again after that/); no(K.back('T9'), 'undo: no such trade', /isn't there/); no(K.by('B', { type: 'cm.undo', trade: 'T2' }), 'undo: commissioner only', /Only the commissioner/);
  must(K.back('T2'), 'undo: the second first'); eq(A.tradeBack(S, 'T1').err, undefined, 'undo: then the first can be'); must(K.back('T1', { why: 'typed wrong' }), 'undo: the whole trade');
  eq(all(S), before, 'undo: every team as it was, season by season'); eq([d1.to, A.tradesOn(S).length, A.tradeEntries(S).length], [undefined, 0, 0], 'undo: nothing left of it');
  eq([S.log.filter((e) => e.k === 'trade').map((e) => e.u), S.log[S.log.length - 1].k, / \(also: a 2028 2nd\): typed wrong$/.test(S.log[S.log.length - 1].x)], [[1, 1], 'untrade', true], 'undo: struck out, with the reason'); no(K.back('T1'), 'undo: not twice', /isn't there/);
  // there and back again: he's as if he'd never left; then his sale goes, and the trades can't be taken back any more
  must(K.trade({ t: 'A', pids: ['p1'] }, { t: 'D' }), 'there'); must(K.trade({ t: 'D', pids: ['p1'] }, { t: 'A' }), 'and back'); eq([d1.to, A.results(S)[0].now], [undefined, 'A'], 'back with the team that won him');
  must(K.cm({ type: 'cm.unsell', lot: d1.id, how: 'pool' }), 'his sale can be given back again'); no(K.back('T4', { force: 1 }), 'undo: A doesn\'t have him any more', /Team A doesn't have Player 1 any more/); eq(A.audit(S), [], 'there and back: the sums');
  must(K.cm({ type: 'cm.assign', pid: 'p1', team: 'A', amt: 300 }), 'sold to A again'); no(K.back('T4', { force: 1 }), 'undo: the trade was of the sale before', /^Player 1 was sold again since, so this trade can't be taken back/); no(K.back('T3', { force: 1 }), 'undo: nor the one before it');
  ok(K.again(), 'trade: replaying the moves gives the same auction');
  // the same when the sale was corrected, or reopened and closed again (which keeps its number)
  [(d) => must(K.cm({ type: 'cm.fixsale', lot: d.id, amt: 450 }), 'corrected'), (d) => { must(K.cm({ type: 'cm.unsell', lot: d.id, how: 'reopen' }), 'reopened'); K.n += 4000; A.tick(S, T0 + 1000 * K.n); }].forEach((f, i) => {
    K = kit(); S = K.S; must(K.cm({ type: 'cm.assign', pid: 'p1', team: 'A', amt: 500 }), 'sold'); must(K.trade({ t: 'A', pids: ['p1'] }, { t: 'D' }), 'there'); must(K.trade({ t: 'D', pids: ['p1'] }, { t: 'A' }), 'and back'); f(A.sale(S, 'p1'));
    eq([!!A.sale(S, 'p1'), A.holder(A.sale(S, 'p1'))], [true, 'A'], 'changed sale ' + i + ': A has him'); no(K.back('T2', { force: 1 }), 'changed sale ' + i + ': the second trade stays', /was sold again since/); eq(A.audit(S), [], 'changed sale ' + i + ': the sums');
  });

  // refused when a team would be left over; "anyway"; one that's over already isn't stopped from getting better
  K = kit(); S = K.S;
  no(K.trade({ t: 'A', pids: ['k2'] }, { t: 'C' }), 'short: C has $2.0M left and gets a $4.0M contract', /^Team C would then be \$2\.0M over its 2027-28 cap, with the players it leads now\. Change the trade, or do it anyway$/);
  must(K.trade({ t: 'B', pids: ['e1'] }, { t: 'C' }), 'short: next season C has room for one more'); no(K.trade({ t: 'A', pids: ['m1'] }, { t: 'C' }), 'short: and not for two', /^Team C would then be \$0\.5M over the 2028-29 cap/);
  must(K.trade({ t: 'A', pids: ['m1'] }, { t: 'C' }, { force: 1 }), 'short: anyway'); no(K.trade({ t: 'C', cap: [0, 10] }, { t: 'B' }), 'short: further over', /\$0\.6M over the 2028-29 cap/); must(K.trade({ t: 'C' }, { t: 'B', cap: [0, 30] }), 'short: still over, and less than before');
  must(K.trade({ t: 'A', pids: ['k2'] }, { t: 'C' }, { force: 1 }), 'short: over its money too, anyway'); must(K.trade({ t: 'C' }, { t: 'B', cap: [100] }), 'short: a trade that helps goes through'); eq(A.room(S, 'C').money, -100, 'short: and it\'s still over');
  K = kit(); S = K.S; no(K.trade({ t: 'A', pids: ['k1', 'k2', 'c1'] }, { t: 'D' }), 'short: three players for two spots', /^Team D would then have 1 player more than it has roster spots for/); must(K.trade({ t: 'A', pids: ['k1', 'k2', 'm1'] }, { t: 'D' }), 'short: one of them in the minors takes none'); eq(A.room(S, 'D').spotsLeft, 0, 'short: full');
  K = kit({ futureCap: 'warn' }); S = K.S; must(K.trade({ t: 'B', pids: ['e1'], cap: [0, 0, 10] }, { t: 'C' }), 'short: C over next season'); must(K.trade({ t: 'A', pids: ['m1'] }, { t: 'C' }), 'short: where later seasons only warn, it goes through'); eq(A.futureOver(S, 'C'), [1], 'short: and shows');
  // the money it freed is spent: taking it back would leave the team over
  K = kit(); S = K.S; must(K.trade({ t: 'A', pids: ['k1'] }, { t: 'B' }), 'undo: A gives K One away'); must(K.cm({ type: 'cm.assign', pid: 'p3', team: 'A', amt: 900 }), 'undo: and spends it'); no(K.back('T1'), 'undo: A would be over', /^Team A would then be \$0\.5M over its 2027-28 cap.*Leave the trade as it is, or do it anyway$/);
  eq([A.tradeBack(S, 'T1').short !== '', A.tradeBack(S, 'T1').teams[0].money], [true, [450, -50]], 'undo: said before the button'); must(K.back('T1', { force: 1 }), 'undo: anyway'); eq(A.room(S, 'A').money, -50, 'undo: over');

  // right after it: a max that waited for money bids, a leader never loses him by it, and a full team on the clock is passed over
  K = kit({ reserve: false }); S = K.S; must(K.by('D', { type: 'nominate', pid: 'p4', amt: 100 }), 'maxes: up'); must(K.by('C', { type: 'max', pid: 'p4', amt: 800 }), 'maxes: C, with $2.0M to spend'); must(K.by('B', { type: 'bid', lot: S.lots[0].id, amt: 250 }), 'maxes: B goes past it'); eq([S.lots[0].by, S.lots[0].bid], ['B', 250], 'maxes: C waits');
  must(K.trade({ t: 'D', cap: [500] }, { t: 'C' }), 'maxes: C gets cap space'); eq([S.lots[0].by, S.lots[0].bid, S.log.slice(-2).map((e) => e.k)], ['C', 260, ['trade', 'auto']], 'maxes: its max answers right after the trade');
  must(K.trade({ t: 'C', cap: [600] }, { t: 'D' }, { force: 1 }), 'maxes: C gives it away again, anyway'); eq([S.lots[0].by, S.lots[0].bid, A.room(S, 'C').money], ['C', 260, -160], 'maxes: C still leads, and is over');
  K = kit({ nomMode: 'turns', nomSecs: 600 }); S = K.S; must(K.cm({ type: 'cm.turn', team: 'D' }), 'turns: D is on the clock'); must(K.trade({ t: 'A', pids: ['k1', 'k2'] }, { t: 'D' }), 'turns: D fills up'); eq(S.order[S.turn.i], 'A', 'turns: the next team is on the clock');
  ok(K.again(), 'turns: replayed');

  // a kept player: his call stays his old team's
  K = kit(); S = K.S; must(K.trade({ t: 'A', pids: ['c1'] }, { t: 'B' }), 'call: traded'); no(K.cm({ type: 'cm.call', pid: 'c1', y: 1 }), 'call: can\'t be changed', /Call One was traded to Team B since/);
  const c1 = A.entries(S).find((x) => x.pid === 'c1'); eq([c1.t, c1.now, A.callRows(S)[1][3], A.view(S, 'C').calls[0].to], ['A', 'B', 'B', 'B'], 'call: typed in for A, and B\'s on the contract sheet'); must(K.back('T1'), 'call: taken back'); must(K.cm({ type: 'cm.call', pid: 'c1', y: 1 }), 'call: and changed');
  // no caps: budgets typed in. A team without a cap sheet, or without a list of contracts
  K = kit({ caps: [] }); S = K.S; S.teams.forEach((x) => { x.budget = 1000; }); no(K.trade({ t: 'A', cap: [0, 50] }, { t: 'B' }), 'no caps: only money now', /no 2028-29 cap/);
  must(K.trade({ t: 'A', pids: ['k1'], cap: [50] }, { t: 'B' }), 'no caps: a contract and money'); eq([A.team(S, 'A').budget, A.team(S, 'B').budget, S.log[S.log.length - 1].x], [1450, 550, 'Team A gives K One ($5.0M) and $0.5M of budget to Team B'], 'no caps: both budgets move'); no(K.trade({ t: 'A', cap: [1500] }, { t: 'B' }), 'no caps: more than it has', /over its budget/);
  { const base = setup(); delete base.teams[2].cap.sheet; delete base.teams[3].cap; base.teams[3].budget = 700; const Z = A.create(base, T0), cm = (a) => go(Z, T0 + 1, null, a, true); must(cm({ type: 'cm.start', force: 1 }), 'no sheet: start');
    no(cm({ type: 'cm.trade', sides: [{ t: 'B', pids: ['e1'] }, { t: 'C' }] }), 'no sheet: nowhere to put his row', /Team C has no list of contracts here/); no(cm({ type: 'cm.trade', sides: [cap1, { t: 'A', cap: [0, 50] }] }), 'no sheet: D has only this season\'s budget', /no 2028-29 cap/); must(cm({ type: 'cm.trade', sides: [cap1, { t: 'A' }] }), 'no sheet: money'); eq([A.team(Z, 'D').budget, A.team(Z, 'A').budget], [600, 950], 'no sheet: moved'); }
  // in a pause and after the end; what the pages and the kept record get
  K = kit(); S = K.S; must(K.cm({ type: 'cm.assign', pid: 'p5', team: 'B', amt: 200 }), 'record: a sale'); must(K.cm({ type: 'cm.pause', why: 'x' }), 'record: paused'); must(K.trade({ t: 'B', pids: ['p5'] }, { t: 'A' }, { note: 'secret' }), 'record: traded in the pause'); must(K.cm({ type: 'cm.resume' }), 'record: on'); must(K.cm({ type: 'cm.end' }), 'record: over'); must(K.trade({ t: 'A', pids: ['k2'] }, { t: 'B' }), 'record: a trade after the end');
  const v = A.view(S, null), F = A.fromRecord(J(A.record(v, S.pool, S.log))); eq([v.trades.length, F.S.trades.length, /secret/.test(J(F)), A.results(F.S)[0].now, A.room(F.S, 'A').money === A.room(S, 'A').money], [2, 2, false, 'A', true], 'record: the trades are in it, and not the note');
  eq(A.historyRows(S).filter((r) => /Trade/.test(r[2])).map((r) => [r[2], r[8]]), [['Trade', 'yes'], ['Trade', 'yes']], 'record: the history file'); ok(K.again(), 'record: replayed');
})();

// ---------------------------------------------------------------- a view with the big parts left out, and put together again (the
// random auctions hold it against the whole view at every change; here, what should never come up)
(function () {
  const J = JSON.stringify, cap = (n) => ({ com: [n, 0], adj: [], sheet: [{ id: 'k' + n, n: 'Contract "' + n + '" <b>', c: [n] }] });
  const mk2 = (caps, calls) => A.create({ id: 'x', settings: { caps: caps ? [10400, 11350] : [] }, teams: ['A', 'B', 'C'].map((t, i) => ({ t, name: 'Team ' + t, budget: 900, spots: 5, cap: caps && i !== 1 ? cap(100 * (i + 1)) : undefined })),
    pool: [{ id: 'p1', n: 'One', v: 200 }], calls: calls ? [{ id: 'c1', t: 'A', n: 'Call', kind: 'elc', opts: [[1, 150]], proj: 1, base: { c: [150], sp: 1 } }] : undefined }, T0);
  // what goes over the line, to a page with this in its box. edit: something done to it on the way
  const send = (S, have, box, edit) => { const v = A.view(S, 'A'), x = A.leave(v, have), d = { view: v, left: x.left, log: [] }; if (edit) edit(d); return { d: A.fromServer(J(d), box), have: x.have, size: J(d).length }; };
  const wholeOf = (S) => J(A.fromServer(J({ view: A.view(S, 'A') })).view), none = A.haveOf(A.haveTxt(null));
  for (const [caps, calls, what] of [[1, 1, 'cap sheets and calls'], [1, 0, 'no calls'], [0, 1, 'no cap sheets'], [0, 0, 'neither']]) {
    const S = mk2(caps, calls), was = J(S), box = { has: null }, a = send(S, none, box), b = send(S, a.have, box);
    ok(J(a.d.view) === wholeOf(S) && !Object.keys(a.d.left).length && J(b.d.view) === wholeOf(S) && !box.miss, 'parts, ' + what + ': the first whole, the second put together, the same');
    eq(Object.keys(b.d.left).sort(), ['calls', 'caps', 'done', 'lots', 'settings'].filter((k) => (k === 'caps' ? caps : k === 'calls' ? calls : 1)), 'parts, ' + what + ': what was left out'); ok(J(S) === was, 'parts, ' + what + ': the auction itself isn\'t touched');
    ok((b.size < a.size || (!caps && !calls)) && a.d.view.teams[0].cap === undefined === !caps, 'parts, ' + what + ': smaller');
    b.d.view.done.push('scribble'); if (caps) b.d.view.teams[0].cap.com[0] = 1; ok(J(send(S, b.have, box).d.view) === wholeOf(S), 'parts, ' + what + ': a page that writes in its copy doesn\'t spoil the next one');
  }
  // every way an answer can be wrong: no view, no lines, and the page is told
  const S = mk2(1, 1), start = () => { const box = { has: null }, a = send(S, none, box); return [box, a.have]; };
  [['a hash that isn\'t the page\'s', (d) => { d.left.caps = 'x.y.z'; }], ['a name this page doesn\'t know', (d) => { d.left.lotz = '1'; }], ['a part left out and not named', (d) => { delete d.left.done; }], ['cap sheets left out and not named', (d) => { delete d.left.caps; }],
    ['one team\'s sheet left out and not named', (d) => { delete d.left.caps; d.view.teams[2].cap = cap(300); }], ['a part named and there too', (d) => { d.view.done = []; }], ['another list of teams', (d) => { d.view.teams.reverse(); }], ['a team fewer', (d) => { d.view.teams.pop(); }],
    ['a sheet for the team that has none', (d) => { d.view.teams[1].cap = 0; }]].forEach(([what, edit]) => {
    const [box, have] = start(), r = send(S, have, box, edit); ok(box.miss === true && !r.d.view && !r.d.log, 'parts, ' + what + ': nothing of it is used');
  });
  { const [, have] = start(), box = { has: null }, r = send(S, have, box); ok(box.miss && !r.d.view, 'parts left out for a page that has nothing: nothing of it is used'); }
  // the players who are up: after a bid only the one bid on goes over the line, and the whole list again when that can't work
  { const n = 12, S = A.create({ id: 'x', settings: { nomMode: 'tokens' }, teams: ['A', 'B', 'C', 'D', 'E'].map((t) => ({ t, name: 'Team ' + t, budget: 9000, spots: 9 })), pool: Array.from({ length: n + 2 }, (_, i) => ({ id: 'p' + i, n: 'Player ' + i, v: 200 })) }, T0);
    let t = T0 + 1000, raw = null; const act = (by, a) => must(go(S, (t += 1000), by === 'cm' ? null : by, a, by === 'cm'), 'parts, players up: ' + a.type), one = (box, have, edit) => send(S, have, box, (d) => { raw = JSON.parse(J(d)); if (edit) edit(d); });
    act('cm', { type: 'cm.start' }); for (let i = 0; i < n; i++) act('ABCDE'[i % 5], { type: 'nominate', pid: 'p' + i, amt: 100 });
    const box = { has: null }; let a = one(box, none); ok(Array.isArray(raw.view.lots) && raw.view.lots.length === n, 'parts, players up: the whole list first');
    act('B', { type: 'bid', lot: S.lots[0].id, amt: 150 }); a = one(box, a.have); ok(raw.view.lots.ch.length === 1 && raw.view.lots.ch[0].bid === 150 && J(a.d.view) === wholeOf(S), 'parts, players up: after a bid the one bid on, put together the same', raw.view.lots);
    { const d = A.fromServer(J(raw), box); ok(!box.miss && J(d.view) === wholeOf(S), 'parts, players up: the same message a second time changes nothing'); }
    act('C', { type: 'nominate', pid: 'p' + n, amt: 100 }); a = one(box, a.have); ok(raw.view.lots.ch.length === 1 && raw.view.lots.ids.length === n + 1 && J(a.d.view) === wholeOf(S), 'parts, players up: a new one, with the order');
    { const old = box.has, h = a.have; act('A', { type: 'bid', lot: S.lots[2].id, amt: 170 });
      for (const [what, edit] of [['a change missing', (d) => { d.view.lots.ch.pop(); }], ['another price', (d) => { d.view.lots.ch[0].bid = 160; }], ['another order', (d) => { d.view.lots.ids = S.lots.map((l) => l.id).reverse(); }], ['a player nobody knows', (d) => { d.view.lots.ids = S.lots.map((l) => l.id).concat('L99'); }], ['made from another list', (d) => { d.left.lots = 'x.y.z'; }], ['no list at all', (d) => { d.view.lots = null; }]]) {
        const bx = { has: old }, r = one(bx, h, edit); ok(bx.miss === true && !r.d.view, 'parts, players up, ' + what + ': nothing of it is used'); }
      a = one(box, h); ok(J(a.d.view) === wholeOf(S), 'parts, players up: and the right one is'); }
    { const h = Object.assign({}, a.have, { lots: 'never.sent.it' }), r = one(box, h); ok(Array.isArray(raw.view.lots) && J(r.d.view) === wholeOf(S), 'parts, players up: from a list the server no longer has, the whole one'); }
    for (const l of S.lots.slice(0, 9)) act(l.by === 'A' ? 'B' : 'A', { type: 'bid', lot: l.id, amt: 200 }); a = one(box, a.have); ok(Array.isArray(raw.view.lots) && J(a.d.view) === wholeOf(S), 'parts, players up: most of them changed, the whole list'); }
  // a page from before (it says nothing), a server from before (it names nothing), and junk
  ok(A.haveOf(undefined) === null && A.haveOf('') === null && A.haveOf({}) === null && A.haveOf('caps:' + 'x'.repeat(400)) === null, 'a page that doesn\'t say what it has');
  eq(A.haveOf('caps:a.b,calls:,lotz:1,__proto__:1,constructor:2,,:x'), { caps: 'a.b', calls: '' }, 'only the parts this server knows'); eq(A.haveTxt(null), 'lots:,settings:,calls:,done:,caps:', 'a page with nothing yet');
  { const box = { has: null }, d = A.fromServer(J({ view: A.view(S, 'A') }), box); ok(J(d.view) === wholeOf(S) && !box.miss && box.has === null, 'a server from before: its answer as it is'); }
  { const v = A.view(S, 'A'), x = A.leave(v, A.haveOf('caps:')); ok(!Object.keys(x.left).length && Object.keys(x.have).join() === 'caps', 'a page that knows only cap sheets is left without nothing else'); const w = A.view(S, 'A'); eq(Object.keys(A.leave(w, x.have).left), ['caps'], '... and then without those'); ok(w.calls.length === 1 && Array.isArray(w.done), '... the rest is there'); }
  ok(A.partHash('ab') !== A.partHash('ba') && A.partHash('') !== A.partHash(' ') && A.partHash('é') === A.partHash('é'), 'hashes tell texts apart');
})();

// ------------------------------------------------------------------ a message in the chat taken off by the commissioner, and put back
(function () {
  const w = 'message off: ', S = mk({}), recs = [], RUDE = 'a rude word', kept = (e) => JSON.parse(JSON.stringify(e));
  const run = (at, t, a, c) => { const r = { at, by: { t, c: c ? 1 : 0 }, a }; recs.push(r); return A.apply(S, r); }, txt = (seq) => JSON.stringify(A.logAfter(S, seq || 0));
  must(run(T0, null, { type: 'cm.start' }, 1), w + 'start'); must(run(T0 + 1, 'B', { type: 'chat', text: RUDE }), w + 'B writes'); must(run(T0 + 2, null, { type: 'chat', text: 'by mistake' }, 1), w + 'so does the commissioner'); must(run(T0 + 3, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), w + 'p1 up');
  const [m, c] = S.log.filter((e) => e.k === 'chat'), was = kept(m), wasC = kept(c), v0 = S.v, off = { type: 'cm.msg', s: m.s, at: m.at, off: 1 }, back = Object.assign({}, off, { off: 0 }), state = JSON.stringify(S);
  no(go(S, T0 + 4, 'B', off), w + 'not by the team that wrote it', /Only the commissioner/); no(go(S, T0 + 4, null, off), w + 'nor by a guest', /Only the commissioner/); no(go(S, T0 + 4, null, back, 1), w + 'nothing to put back', /is in the chat already/);
  [{ s: m.s, at: m.at + 1 }, { s: m.s + 50, at: m.at }, { s: S.log.find((e) => e.k === 'open').s, at: T0 + 3 }, { at: m.at }, {}].forEach((x) => no(go(S, T0 + 4, null, Object.assign({ type: 'cm.msg', off: 1 }, x), 1), w + 'only a message, and the one it was meant for ' + JSON.stringify(x), /isn't in the chat any more/)); eq(JSON.stringify(S), state, w + 'nothing moved');
  must(run(T0 + 5, null, off, 1), w + 'taken off'); no(go(S, T0 + 6, null, off, 1), w + 'once', /off already/); eq(S.v, v0 + 1, w + 'every room hears of it');
  const out = A.logAfter(S, 0), line = out.find((e) => e.s === was.s), news = A.logAfter(S, was.s + 2);
  eq(line, { k: 'chat', t: '', x: 'The commissioner took a message off', s: was.s, at: was.at, rm: 1 }, w + 'a line in its place, with neither name nor text'); ok(!txt().includes(RUDE) && !txt().includes('_o') && !A.historyCsv(S).includes(RUDE) && !JSON.stringify(A.view(S, 'A')).includes(RUDE) && !JSON.stringify(A.record(A.view(S, 'A'), S.pool, S.log)).includes(RUDE) && !JSON.stringify(S.log.map(A.noG)).includes(RUDE), w + 'nowhere in what leaves the server');
  ok(news.length === 1 && news[0].k === 'msg' && JSON.stringify(news[0].now) === JSON.stringify(line) && !('t' in news[0]), w + 'a page that has it already is told which one, and what stands there now'); ok(A.shownLog(S.log).length === S.log.length - 1 && !A.historyRows(S).some((r) => /message/.test(r.join())), w + 'that line isn\'t shown itself');
  { const R = JSON.parse(JSON.stringify(S)); must(go(R, T0 + 7, null, back, 1), w + 'put back after a restart'); eq(R.log.find((e) => e.s === was.s), was, w + 'as it was'); ok(A.logAfter(R, was.s + 2).every((e) => e.now.x === RUDE), w + 'and every page gets it again'); }
  must(run(T0 + 8, null, back, 1), w + 'put back'); eq(JSON.stringify(S.log.find((e) => e.s === was.s)), JSON.stringify(was), w + 'to the letter'); must(run(T0 + 9, null, { type: 'cm.msg', s: c.s, at: c.at, off: 1 }, 1), w + 'the commissioner\'s own'); must(run(T0 + 10, null, { type: 'cm.msg', s: c.s, at: c.at, off: 0 }, 1), w + 'and back'); eq(JSON.stringify(S.log.find((e) => e.s === c.s)), JSON.stringify(wasC), w + 'that one too'); must(run(T0 + 11, null, off, 1), w + 'off again');
  const Z = mk({}); recs.forEach((r) => A.apply(Z, JSON.parse(JSON.stringify(r)))); eq(JSON.stringify(Z), JSON.stringify(S), w + 'the record played again gives the same');
  // a backup from before: what was taken off since stays off. One from an auction that went another way isn't touched
  { const B = mk({}); recs.slice(0, 4).forEach((r) => A.apply(B, JSON.parse(JSON.stringify(r)))); ok(JSON.stringify(A.logAfter(B, 0)).includes(RUDE), w + 'a backup has it'); const n0 = B.log.length; A.keepOff(B, S); ok(!JSON.stringify(A.logAfter(B, 0)).includes(RUDE) && B.log.length === n0, w + 'put back, it stays off'); must(go(B, T0 + 20, null, back, 1), w + 'and can be put back there');
    const D = mk({}); go(D, T0, null, { type: 'cm.start' }, 1); go(D, T0 + 2, 'C', { type: 'chat', text: 'another one' }); const d0 = JSON.stringify(D.log); A.keepOff(D, S); eq(JSON.stringify(D.log), d0, w + 'a message with the same number in another auction stays');
    // a backup from before the message was written, then a later one that has it (the first was too old): it came back to every page
    const old = mk({}), late = mk({}), at = (Z, k) => recs.slice(0, k).forEach((r) => A.apply(Z, JSON.parse(JSON.stringify(r)))); at(old, 1); at(late, 4); ok(!A.logAfter(old, 0).some((e) => e.k === 'chat') && JSON.stringify(A.logAfter(late, 0)).includes(RUDE), w + 'two backups, the later one has it');
    A.keepOff(old, S); A.keepOff(late, JSON.parse(JSON.stringify(old))); ok(!JSON.stringify(A.logAfter(late, 0)).includes(RUDE) && !late.offs && old.offs.length === 1 && !JSON.stringify([old.offs, A.view(old, 'A')]).includes(RUDE), w + 'put back one after the other, it stays off'); must(go(late, T0 + 20, null, back, 1), w + '... until the commissioner puts it back'); }
  { const X = JSON.parse(JSON.stringify(S)); X.log = X.log.map(A.noG); no(go(X, T0 + 30, null, back, 1), w + 'an auction started from a download has no text to put back', /isn't kept here/); }
})();

// "up to a max" for a team whose manager phones in: the same rules as the team's own, and as private; the bids it makes say who entered it
(function () {
  const w = 'a max for a team: ', S = mk({ budget: 1000, spots: 3 }), recs = [], run = (at, t, a, c) => { const r = { at, by: { t, c: c ? 1 : 0 }, a }; recs.push(r); return A.apply(S, r); };
  const mx = (team, amt, more) => Object.assign({ type: 'cm.max', team, lot: 'L1', pid: 'p1', amt }, more), pub = () => JSON.stringify([S.v, S.seq, S.ng, A.logAfter(S, 0), A.historyCsv(S), ['B', 'D', null].map((t) => A.view(S, t))]), last = () => S.log[S.log.length - 1];
  must(run(T0, null, { type: 'cm.start' }, 1), w + 'start'); must(run(T0 + 1, 'A', { type: 'nominate', pid: 'p1', amt: 100 }), w + 'p1 up');
  no(go(S, T0 + 2, 'B', mx('A', 500)), w + 'not by another team', /Only the commissioner/); no(go(S, T0 + 2, 'A', mx('A', 500)), w + 'nor by the team itself this way', /Only the commissioner/); no(go(S, T0 + 2, null, mx('A', 500)), w + 'nor by a guest', /Only the commissioner/);
  no(go(S, T0 + 2, null, mx('X', 500), 1), w + 'a team', /Pick a team/); no(go(S, T0 + 2, null, mx('A', 500, { lot: 'L9' }), 1), w + 'a player who is up', /isn't up for bids/); no(go(S, T0 + 2, null, mx('A', 500, { pid: 'p2' }), 1), w + 'the one it was meant for', /isn't up for bids/);
  no(go(S, T0 + 2, null, mx('A', 90), 1), w + 'under its own bid, in words about the team', /^Team A leads at \$1\.0M: a max can't be under that$/); no(go(S, T0 + 2, null, mx('B', 100), 1), w + 'under the next bid', /at least \$1\.1M/); no(go(S, T0 + 2, null, mx('B', 'x'), 1), w + 'a number', /Type a max/);
  // the team that leads: nobody else learns there is one
  const was = pub(), r1 = run(T0 + 3, null, mx('A', 500), 1); must(r1, w + 'for A, who leads'); eq([r1.own, r1.t], [1, 'A'], w + 'it\'s news for A alone'); eq(pub(), was, w + 'no version, count, history line or view of another team moves');
  eq([A.view(S, 'A').my.maxes, A.view(S, 'A').my.mc], [{ p1: 500 }, ['p1']], w + 'A sees it, and that the commissioner set it');
  // it bids: said in the history as a max, entered by the commissioner
  must(run(T0 + 4, 'B', { type: 'bid', lot: 'L1', amt: 200 }), w + 'B bids'); eq([lotFor(S, 'p1').by, lotFor(S, 'p1').bid, last().k, last().t, last().cm], ['A', 210, 'auto', 'A', 1], w + 'it answers for A, and the history says who entered it');
  ok(/,yes,?/.test(A.historyCsv(S).trim().split('\n').pop()), w + 'in the file too'); must(run(T0 + 5, 'B', { type: 'max', pid: 'p1', amt: 300 }), w + 'B sets one itself'); eq(S.log.slice(-2).map((e) => [e.t, e.k, e.cm]), [['B', 'auto', undefined], ['A', 'auto', 1]], w + 'a team\'s own max isn\'t said to be the commissioner\'s');
  // the bid it made can be undone like another, and a restart keeps whose it was
  { const R = JSON.parse(JSON.stringify(S)); must(go(R, T0 + 6, 'B', { type: 'max', pid: 'p1', amt: 400 }), w + 'after a restart'); eq(R.log[R.log.length - 1].cm, 1, w + 'still said'); must(go(R, T0 + 7, null, { type: 'cm.undo', lot: 'L1' }, 1), w + 'undone'); eq([A.view(R, 'A').my.mc, lotFor(R, 'p1').bid], [['p1'], 310], w + 'the max stands as before'); }
  // the team is back: the same number leaves it be, another one makes it its own; 0 takes it off
  { const R = JSON.parse(JSON.stringify(S)); must(go(R, T0 + 6, 'A', { type: 'max', pid: 'p1', amt: 600 }), w + 'A changes it'); eq([A.view(R, 'A').my.maxes.p1, 'mc' in A.view(R, 'A').my], [600, false], w + 'then it\'s A\'s own'); must(go(R, T0 + 7, 'B', { type: 'bid', lot: 'L1', amt: 400 }), w + 'B bids'); ok(R.log[R.log.length - 1].t === 'A' && !('cm' in R.log[R.log.length - 1]), w + 'and its bids too'); }
  { const p0 = pub(); must(run(T0 + 8, null, mx('A', 0), 1), w + 'taken off'); eq([pub() === p0, A.view(S, 'A').my.maxes], [true, {}], w + 'as quietly'); must(run(T0 + 9, null, mx('A', 0), 1), w + 'with none there the answer is the same (whether A had one stays with A)'); eq(pub(), p0, w + 'and nothing moves'); }
  // no further than the team's money and spots, and it takes the place of the team's own
  must(run(T0 + 10, 'C', { type: 'max', pid: 'p1', amt: 330 }), w + 'C has one'); must(run(T0 + 11, null, mx('C', 5000), 1), w + 'the commissioner sets 50 for C'); must(run(T0 + 12, 'D', { type: 'max', pid: 'p1', amt: 900 }), w + 'D goes to 9'); eq([lotFor(S, 'p1').by, lotFor(S, 'p1').bid], ['C', 800], w + 'C\'s stops at the 8.0 it can bid, and leads: D can\'t go higher either');
  eq(S.log.filter((e) => e.t === 'C').pop().cm, 1, w + 'and that bid is the commissioner\'s max\'s'); must(run(T0 + 13, null, { type: 'cm.pause' }, 1), w + 'pause'); no(go(S, T0 + 14, null, mx('A', 900), 1), w + 'not in a pause', /paused/);
  { const Z = mk({ budget: 1000, spots: 3 }); recs.forEach((r) => A.apply(Z, JSON.parse(JSON.stringify(r)))); eq(JSON.stringify(Z), JSON.stringify(S), w + 'the record played again gives the same'); }
  { const N = mk({ settings: { sleep: { on: true, from: 0, to: 480, tz: 'America/New_York' }, sleepBids: false } }), nt = Date.UTC(2027, 6, 14, 5); go(N, T0, null, { type: 'cm.start' }, 1); go(N, T0 + 1, 'A', { type: 'nominate', pid: 'p1', amt: 100 }); no(go(N, nt, null, mx('B', 500), 1), w + 'nor overnight with bids closed', /./); }
})();

console.log((fail ? '❌' : '✅') + ' auction core: ' + pass + ' checks passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
