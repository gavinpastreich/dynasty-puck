#!/usr/bin/env node
/* A second opinion on the auction's rules: a few dozen auctions made here (random ones with every kind of move and setting, and mock
   auctions by next summer's numbers), written down move by move (auction_trace.js) and played again by tools/test/auction_referee.py:
   the rules once more, in Python, from the documents only. After every move both must have the same price, leader and clocks, each
   team's money, open spots and highest bid, nominations and turns, sales (years and pay), and at the end the same results export.
   Then the ways the commissioner runs it after the real auction: on the server's folder and on one downloaded file. And it has to
   notice faults planted here, or its yes means nothing.
   GitHub's run after a push plays more of them, other ones every time (REFEREE_COUNT, RANDOM_FROM: auction-checks.yml).
   Usage: node tools/test/check_auction_referee.js [--count 24] [--seed 1] [--keep]   (under a minute; needs python3) */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const HERE = __dirname, DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-referee-')), argv = process.argv.slice(2);
const num = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? +argv[i + 1] : d; }, began = Date.now();
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
// (said first: without Python it played for a minute and then said "the room and the referee don't agree")
if (cp.spawnSync('python3', ['-c', 'import sys; sys.exit(sys.version_info < (3, 9))']).status !== 0) { console.log('❌ the referee needs Python 3.9 or newer, as python3: nothing was compared'); process.exit(1); }
const node = (f, ...a) => { const r = cp.spawnSync(process.execPath, [path.join(HERE, f), ...a.map(String)], { encoding: 'utf8' }); ok(r.status === 0, f + ' ' + a.join(' ') + ': ' + (r.stderr || r.stdout).slice(-400)); };
const referee = (...f) => { const r = cp.spawnSync('python3', [path.join(HERE, 'auction_referee.py'), ...f], { encoding: 'utf8', maxBuffer: 1 << 28 }); return { ok: r.status === 0, out: (r.stdout || '') + (r.stderr || (r.error && r.error.message) || '') }; };
const { write } = require('./auction_trace.js'), { create, record, view, apply, tick } = require('../../assets/js/auction-core.js');
const J = JSON.stringify, lines = (f) => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)), put = (f, rows) => { fs.writeFileSync(f, rows.map(J).join('\n') + '\n'); return f; };
const COUNT = num('--count', +process.env.REFEREE_COUNT || 24), SEED = num('--seed', +process.env.RANDOM_FROM || 1), T = path.join(DIR, 'traces');

// the auctions: random ones, and mocks by next summer's setup (the defaults, turns, a live night, tiers, every kind of correction)
node('check_auction_random.js', '--dump', T, '--trades', '--more', '--count', COUNT, '--from', SEED);
// ... the ones the two didn't agree on at first, each settled since (the room's fault or the referee's: docs/AUCTION_ROOM.md, "The fine print")
[541, 553, 603, 646, 1001, 1128, 1202, 650067, 650076, 1300041, 210].forEach((s) => node('check_auction_random.js', '--dump', T, '--count', 1, '--from', s, '--plain'));
[670049, 700029, 1610009, 1640002, 1620000, 1620051, 1620058, 5419].forEach((s) => node('check_auction_random.js', '--dump', T, '--count', 1, '--from', s));   // (with the moves people seldom make)
[1820009, 1820060, 1890050, 840030, 1300002, 1400092, 1500143, 3400155, 970003, 1010050, 5200237, 1030011, 7100256, 1060054].forEach((s) => node('check_auction_random.js', '--dump', T, '--trades', '--count', 1, '--from', s));   // (with trades)
// ... and every third one from its middle on, as after a backup is put back: the room's file at that moment is all the referee gets of the first half
// (always: 1060054, a plain bid made in the same millisecond another team put him up is over when he is taken down, as any other is; 1400092, a player the commissioner had added before the backup stays when HQ's rosters are brought in after it; 5200237, one whose hometown team they had taken away)
fs.readdirSync(T).sort().forEach((f, i) => {
  if (i % 3 && !/^random-(1060054|1400092|5200237)\.jsonl$/.test(f)) return; const L = lines(path.join(T, f)), S = L[0].base, recs = L.slice(1, -1).map((x) => x.r), half = Math.floor(recs.length / 2);
  recs.slice(0, half).forEach((r) => (r.tick ? tick(S, r.at) : apply(S, JSON.parse(J(r))))); write(path.join(T, f.replace('random', 'middle')), JSON.parse(J(S)), recs.slice(half));
});
[1, 14, 27].forEach((i) => node('check_auction_mocks.js', '--only', i, '--seed', SEED, '--dump', T));
// trades between two teams, worked out by hand from docs/AUCTION_ROOM.md, "A trade while the auction is on". Four teams with $14.0M and five spots (caps of
// $104M, $113.5M and $127.5M). Each step: who (0: the commissioner; or a number: so many seconds go by), what, and what it must leave: every number
// here is a sum done by hand, so the room and the referee can't both be wrong. The referee plays them with the others, the folder and the download too
const row = (id, c, ct) => ({ id, n: 'Contract ' + id, pos: 'F', ct: ct || 'BID', c });
const league = (o = {}) => ({ id: 'hand', settings: Object.assign({ caps: [10400, 11350, 12750], openSecs: 600, extSecs: 60, futureCap: 'block', nomPerTeam: 3 }, o.settings),
  teams: ['A', 'B', 'C', 'D'].map((t) => Object.assign({ t, name: 'Team ' + t, budget: 1400, spots: 5, cap: { com: [9000, 8000, 7000], adj: [], sheet: [row('k' + t, [300, 350, 400]), row('m' + t, [0, 150], 'MNR'), row('e' + t, [null, 200], 'ELC')] } }, (o.teams || {})[t])),
  pool: [1, 2, 3, 4, 5].map((i) => ({ id: 'p' + i, n: 'Player ' + i, pos: 'F', v: 300, htd: (o.htd || {})['p' + i] })) });
const give = (t, pids, cap) => ({ t, pids: pids || [], cap }), trade = (x, y, more) => Object.assign({ type: 'cm.trade', sides: [x, y] }, more), back = (id, more) => Object.assign({ type: 'cm.undo', trade: id }, more), sell = (pid, team, amt, more) => Object.assign({ type: 'cm.assign', pid, team, amt }, more);
const hand = (name, setup, steps) => {
  const T0 = Date.UTC(2027, 6, 15, 16), recs = [], wants = []; let at = T0;
  steps.forEach(([who, a, want]) => { at += typeof who === 'number' && who ? who * 1000 : 1000; if (typeof who === 'number' && who) { recs.push({ at, tick: 1 }); wants.push(a); } else { recs.push({ at, tick: 1 }, { at, by: who ? { t: who } : { c: 1 }, a }); wants.push(null, want); } });
  const f = path.join(T, 'hand-' + name + '.jsonl'); write(f, create(setup, T0), recs); let s = null;
  lines(f).slice(1, -1).forEach((x, i) => {
    s = x.s || s; const want = wants[i], say = 'by hand, ' + name + ', ' + (x.r.tick ? 'the clock' : J(x.r.a)); if (x.r.tick && !want) return;
    if (want instanceof RegExp) return ok(!x.ok && want.test(x.err), say + ': refused as ' + want + ' (' + (x.ok ? 'it counted' : x.err) + ')');
    ok(x.ok, say + ': counts (' + x.err + ')');
    Object.entries(want || {}).forEach(([k, w]) => { const team = s.teams.find((y) => y.t === k), lot = s.lots.find((y) => y.pid === k), sale = s.done.find((y) => y.pid === k && !y.off);
      Object.entries(w).forEach(([q, v]) => { const got = (team || (q === 'by' || q === 'bid' ? lot || sale : sale) || {})[q]; ok(J(got) === J(v), say + ': ' + k + ' ' + q + ' must be ' + J(v) + ', the room has ' + J(got)); }); });
  });
};
// two maxes of $5.0M set before he goes up: the first one leads, and still does with that max taken off, or once a bid over it is undone
const lead = (by, bid) => ({ p1: { by, bid } });
hand('equal-maxes', league(), [[0, { type: 'cm.start' }], ['A', { type: 'max', pid: 'p1', amt: 500 }], ['B', { type: 'max', pid: 'p1', amt: 500 }], ['C', { type: 'nominate', pid: 'p1', amt: 100 }, lead('A', 500)], ['A', { type: 'max', pid: 'p1', amt: 0 }, lead('A', 500)],
  ['C', { type: 'bid', lot: 'L1', amt: 510 }, lead('C', 510)], [0, { type: 'cm.undo', lot: 'L1' }, lead('A', 500)], [700, { p1: { by: 'A', now: 'A', pay: 500 } }]]);
// after the end, a sale goes back up in one move: the auction is open again, he's at his winning bid, and sold once more a minute later it stays open
hand('back-up-after-the-end', league(), [[0, { type: 'cm.start' }], [0, { type: 'cm.nominate', pid: 'p1', team: 'A', amt: 300 }], [0, { type: 'cm.last' }], [700, { p1: { by: 'A', pay: 300 } }], ['B', { type: 'max', pid: 'p2', amt: 300 }], [0, { type: 'cm.unsell', lot: 'L1', how: 'reopen' }, /^Reopen the auction first/],
  [0, { type: 'cm.unsell', lot: 'L1', how: 'reopen', open: 1 }, lead('A', 300)], ['B', { type: 'bid', lot: 'L1', amt: 350 }, lead('B', 350)], [100, { p1: { by: 'B', pay: 350 }, A: { money: 1400 } }], [0, { type: 'cm.nominate', pid: 'p2', team: 'C', amt: 100 }, { p2: { by: 'B', bid: 110 } }]]);
// a max the commissioner enters for a team: by that team's money and the same tie rule, over its own one, off with 0, and undone with the bid it made
hand('a-max-for-a-team', league(), [[0, { type: 'cm.start' }], ['A', { type: 'nominate', pid: 'p1', amt: 100 }], [0, { type: 'cm.max', lot: 'L1', team: 'B', amt: 100 }, /at least/], [0, { type: 'cm.max', lot: 'L1', team: 'A', amt: 90 }, /^Team A leads/], [0, { type: 'cm.max', lot: 'L1', team: 'A', amt: 500 }, lead('A', 100)],
  ['B', { type: 'max', pid: 'p1', amt: 500 }, lead('A', 500)], ['C', { type: 'cm.max', lot: 'L1', team: 'C', amt: 600 }, /Only the commissioner/], [0, { type: 'cm.max', lot: 'L1', pid: 'p1', team: 'C', amt: 5000 }, lead('C', 510)], ['D', { type: 'max', pid: 'p1', amt: 900 }, lead('C', 910)], [0, { type: 'cm.undo', lot: 'L1' }, lead('C', 510)],
  [0, { type: 'cm.max', lot: 'L1', team: 'C', amt: 0 }, lead('C', 510)], ['D', { type: 'bid', lot: 'L1', amt: 520 }, lead('D', 520)], [700, { p1: { by: 'D', pay: 520 } }], [0, { type: 'cm.max', lot: 'L1', team: 'A', amt: 700 }, /isn't up/]]);
// the server's clock put back 20 seconds between two equal bids: the first one made leads all the same (max and max, max and a typed bid, a max set before he's up)
const on = (pid, by, bid) => ({ [pid]: { by, bid } });
hand('clock-put-back', league(), [[0, { type: 'cm.start' }], [60], ['C', { type: 'nominate', pid: 'p1', amt: 100 }], ['C', { type: 'nominate', pid: 'p2', amt: 100 }], ['B', { type: 'max', pid: 'p1', amt: 500 }, on('p1', 'B', 110)], ['B', { type: 'max', pid: 'p2', amt: 500 }], ['B', { type: 'max', pid: 'p3', amt: 200 }], [-20],
  ['A', { type: 'max', pid: 'p1', amt: 500 }, on('p1', 'B', 500)], ['A', { type: 'bid', lot: 'L2', amt: 500 }, on('p2', 'B', 500)], ['A', { type: 'max', pid: 'p3', amt: 200 }], ['C', { type: 'nominate', pid: 'p3', amt: 100 }, on('p3', 'B', 200)], ['A', { type: 'bid', lot: 'L1', amt: 510 }, on('p1', 'A', 510)], [0, { type: 'cm.undo', lot: 'L1' }, on('p1', 'B', 500)]]);
// a max of $1.0M waits for him, and he's put up at $1.0M by a team with a higher max: it leads, and still does with that max taken off
hand('equal-max-at-the-opening-bid', league(), [[0, { type: 'cm.start' }], ['B', { type: 'max', pid: 'p1', amt: 100 }], ['A', { type: 'nominate', pid: 'p1', amt: 100, max: 400 }, lead('A', 100)], ['A', { type: 'max', pid: 'p1', amt: 0 }, lead('A', 100)],
  ['C', { type: 'bid', lot: 'L1', amt: 110 }, lead('C', 110)], [0, { type: 'cm.undo', lot: 'L1' }, lead('A', 100)], [700, { p1: { by: 'A', now: 'A', pay: 100 } }]]);
// won, traded on twice, back with the team that won him: $5.0M a year for three years goes along, and the sale stays the winner's
hand('traded-on', league(), [[0, { type: 'cm.start' }], [0, sell('p1', 'A', 500), { A: { money: 900, left: 4, rooms: [900, 2850, 5250] }, p1: { by: 'A', term: 3, now: 'A' } }],
  [0, trade(give('A', ['p1']), give('B')), { A: { money: 1400, left: 5, budget: 1400, spots: 5, rooms: [1400, 3350, 5750] }, B: { money: 900, left: 4, budget: 1400, spots: 5, rooms: [900, 2850, 5250] }, p1: { by: 'A', now: 'B', pay: 500 } }],
  [0, trade(give('A', ['p1']), give('C')), /is with Team B/], [0, trade(give('C'), give('B', ['p1'])), { B: { money: 1400, left: 5 }, C: { money: 900, left: 4 }, p1: { by: 'A', now: 'C' } }],
  [0, { type: 'cm.unsell', lot: 'L1', how: 'pool' }, /take that trade back first/], [0, { type: 'cm.fixsale', lot: 'L1', amt: 600 }, /take that trade back first/], [0, back('T1'), /traded again/],
  [0, back('T2'), { B: { money: 900, left: 4 }, C: { money: 1400, left: 5 }, p1: { now: 'B' } }], [0, back('T2'), /isn't there/], [0, trade(give('B', ['p1']), give('A')), { A: { money: 900, left: 4 }, B: { money: 1400, left: 5 }, p1: { now: 'A' } }],
  [0, { type: 'cm.fixsale', lot: 'L1', amt: 600 }, { A: { money: 800, left: 4 }, p1: { by: 'A', now: 'A', pay: 600 } }], [0, back('T3', { force: 1 }), /sold again since/]]);
// ... his sale isn't the traded one any more, though the same team has him: given back and sold again, or reopened and closed again
hand('sold-again', league(), [[0, { type: 'cm.start' }], [0, sell('p1', 'A', 500)], [0, trade(give('A', ['p1']), give('B', [], [100]))], [0, trade(give('B', ['p1']), give('A')), { A: { money: 1000, left: 4 }, B: { money: 1300, left: 5 }, p1: { now: 'A' } }],
  [0, { type: 'cm.unsell', lot: 'L1', how: 'reopen' }, { p1: { by: 'A', bid: 500 } }], [0, back('T2', { force: 1 }), /doesn't have .* any more/], [700, { p1: { by: 'A', now: 'A', pay: 500 } }], [0, back('T2', { force: 1 }), /sold again since/],
  [0, { type: 'cm.unsell', lot: 'L1', how: 'pool' }], [0, sell('p1', 'A', 400), { A: { money: 1100, left: 4 } }], [0, back('T2', { force: 1 }), /sold again since/], [0, trade(give('A', ['p1']), give('B')), { A: { money: 1500, left: 5 }, B: { money: 900, left: 4 }, p1: { now: 'B' } }]]);
// $5.0M of this season's cap space, all of it in a bid when the trade is taken back: $19.0M less the minimum for four more spots is a $15.0M bid
hand('leaned-on', league(), [[0, { type: 'cm.start' }], [0, trade(give('A', [], [500]), give('B')), { A: { budget: 900, money: 900, most: 500 }, B: { budget: 1900, money: 1900, most: 1500 } }],
  ['B', { type: 'nominate', pid: 'p1', amt: 1500 }, { B: { money: 400, left: 4 }, p1: { by: 'B', bid: 1500 } }], [0, back('T1'), /Team B would then be \$1\.0M over/],
  [0, back('T1', { force: 1 }), { A: { money: 1400, most: 1000 }, B: { money: -100, left: 4, most: 0 }, p1: { by: 'B', bid: 1500 } }], [700, { B: { money: -100, paid: 1500 }, p1: { by: 'B', now: 'B', term: 6 } }]]);
// the discount: 10% off for A, on the man it wins and wherever he goes; the one still in the pool stays A's, whatever A has traded
hand('discount', league({ htd: { p1: 'A', p2: 'A' } }), [[0, { type: 'cm.start' }], [0, trade(give('A', ['kA']), give('B', ['kB'], [0, 100])), { A: { money: 1400, left: 5, rooms: [1400, 3450, 5750] }, B: { money: 1400, left: 5, rooms: [1400, 3250, 5750] } }],
  ['A', { type: 'nominate', pid: 'p1', amt: 500 }, { A: { money: 950 } }], [700, { p1: { by: 'A', bid: 500, pay: 450 } }], [0, trade(give('A', ['p1']), give('B')), { A: { money: 1400, left: 5 }, B: { money: 950, left: 4, rooms: [950, 2800, 5300] }, p1: { now: 'B', pay: 450 } }],
  [0, sell('p2', 'A', 300), { A: { money: 1130, left: 4 }, p2: { pay: 270, term: 2 } }], [0, sell('p3', 'B', 300), { B: { money: 650, left: 3 }, p3: { pay: 300 } }]]);
// a later season: B has $3.0M left in the second one, the $5.0M man doesn't fit until $2.0M of that season comes along
const tight = (futureCap) => league({ settings: { futureCap }, teams: { B: { cap: { com: [9000, 11050, 7000], adj: [], sheet: [] } } } }), p1ToB = [[0, { type: 'cm.start' }], [0, sell('p1', 'A', 500)]];
hand('later-season', tight('block'), p1ToB.concat([[0, trade(give('A', ['p1']), give('B')), /Team B would then be \$2\.0M over the .* cap/], [0, trade(give('A', ['p1'], [0, 190]), give('B')), /Team B would then be \$0\.1M over the .* cap/],
  [0, trade(give('A', ['p1'], [0, 200]), give('B')), { A: { money: 1400, rooms: [1400, 3150, 5750] }, B: { money: 900, left: 4, rooms: [900, 0, 5250] } }], [0, trade(give('B', [], [0, 0, 0, 100]), give('A')), /no .* cap in this auction/]]));
hand('later-season-warned', tight('warn'), p1ToB.concat([[0, trade(give('A', ['p1']), give('B')), { B: { money: 900, left: 4, rooms: [900, -200, 5250] } }]]));
// anyway: B has one spot and gets two men. Over, it can still make a trade that doesn't take it further over; only one that does asks again
hand('anyway', league({ teams: { B: { spots: 1 } } }), [[0, trade(give('A', ['kA']), give('B')), /hasn't opened yet/], [0, { type: 'cm.start' }], [0, sell('p1', 'A', 500)], [0, sell('p2', 'A', 200)], [0, trade(give('A', ['p1', 'p2']), give('B')), /Team B would then have 1 player more/],
  [0, trade(give('A', ['p1', 'p2']), give('B'), { force: 1 }), { A: { money: 1400, left: 5 }, B: { money: 700, left: -1, most: 0 } }], [0, trade(give('B', [], [100]), give('C')), { B: { money: 600, left: -1 }, C: { money: 1500 } }],
  [0, trade(give('C', ['kC']), give('B')), /Team B would then have 2 players more/], [0, trade(give('C', ['mC', 'eC']), give('B')), { B: { money: 600, left: -1, spots: 1, rooms: [600, 2500, 5250] }, C: { money: 1500, left: 5, rooms: [1500, 3700, 5750] } }],
  [0, trade(give('B', ['kB']), give('C', [], [250])), { B: { money: 1150, left: 0, budget: 1850, spots: 2 }, C: { money: 950, left: 4, spots: 4 } }], [0, back('T1', { force: 1 }), { A: { money: 700, left: 3 }, B: { money: 1850, left: 2 } }]]);
// a max that was waiting for money answers right after it, once: C can go to $10.0M ($14.0M less four spots), D leads at $10.0M, and $3.0M more makes it $10.1M
hand('a-max-answers', league(), [[0, { type: 'cm.start' }], ['D', { type: 'nominate', pid: 'p1', amt: 1000 }], ['C', { type: 'max', pid: 'p1', amt: 1300 }, { p1: { by: 'D', bid: 1000 }, C: { money: 1400 } }], [0, { type: 'cm.pause', why: 'x' }],
  [0, trade(give('A', [], [300]), give('C')), { p1: { by: 'D', bid: 1000 }, C: { money: 1700 } }], [0, { type: 'cm.resume' }, { p1: { by: 'C', bid: 1010 }, C: { money: 690, left: 4 }, D: { money: 1400, left: 5 } }], [0, back('T1'), { p1: { by: 'C', bid: 1010 }, C: { money: 390, left: 4 } }],
  [0, trade(give('D', ['p1']), give('A')), /up for bids/], [700, { p1: { by: 'C', now: 'C', bid: 1010 } }], [0, { type: 'cm.end' }], [0, trade(give('C', ['p1']), give('D', ['kD'])), { C: { money: 1100, left: 4, spots: 4 }, D: { money: 690, left: 5, spots: 6 } }]]);
const files = fs.readdirSync(T).map((f) => path.join(T, f));
let r = referee(...files); ok(r.ok, 'the room and the referee don\'t agree:\n' + r.out.split('\n').filter((l) => !l.startsWith('✅')).join('\n').slice(0, 6000));
const moves = files.reduce((n, f) => n + lines(f).length - 2, 0);

// the server's folder and the download, as the commissioner has them
const folder = (f, change) => {
  const X = lines(f), d = path.join(DIR, 'folder-' + path.basename(f, '.jsonl') + (change ? '-changed' : '')), end = X[X.length - 1].end, mv = X.slice(1, -1); fs.mkdirSync(d, { recursive: true });
  const S = { state: end, recs: mv.filter((x) => (x.r.tick ? x.m : x.ok)).map((x) => x.r) }; if (change) change(S);
  fs.writeFileSync(path.join(d, 'base.json'), J(X[0].base)); fs.writeFileSync(path.join(d, 'state.json'), J(S.state)); put(path.join(d, 'records.jsonl'), S.recs);
  put(path.join(d, 'refused.jsonl'), mv.filter((x) => !x.r.tick && !x.ok).map((x) => Object.assign({}, x.r, { err: x.err }))); return d;
};
const download = (f, change) => {
  const X = lines(f), S = X[X.length - 1].end, to = path.join(DIR, 'download-' + path.basename(f, '.jsonl') + (change ? '-changed' : '') + '.json');
  Object.keys(S.maxes).forEach((t) => { S.maxes[t] = {}; }); delete S.nq; delete S.mn; S.log.forEach((e) => { delete e.g; }); if (change) change(S); fs.writeFileSync(to, J(S)); return to;   // (what "Download everything" leaves out)
};
const some = files.filter((f, i) => /mock|hand-|-(5419|840030|1030011)\./.test(f) || i % 3 === 0);   // (5419: sold, given back and then kept after all, a download doesn't say what his hometown team was; 840030: sold by hand before the call on his contract was made; 1030011: nobody could nominate for a while, which the history doesn't say)
r = referee(...some.map((f) => folder(f))); ok(r.ok, 'the server\'s folder:\n' + r.out.split('\n').filter((l) => !l.startsWith('✅')).join('\n').slice(0, 4000));
r = referee(...some.map((f) => download(f))); ok(r.ok, 'the download:\n' + r.out.split('\n').filter((l) => !l.startsWith('✅')).join('\n').slice(0, 4000));
r = referee(...some.map((f) => { const S = lines(f).pop().end, to = path.join(DIR, 'record-' + path.basename(f, '.jsonl') + '.json'); fs.writeFileSync(to, J(record(view(S, null), S.pool, S.log))); return to; })); ok(r.ok, 'the record "Keep this auction" makes:\n' + r.out.split('\n').filter((l) => !l.startsWith('✅')).join('\n').slice(0, 4000));

// planted faults: a room that gets one thing wrong, once
const mock = files.find((f) => /mock-1-/.test(f)), planted = (what, change, of) => {
  const X = lines(of || mock), mid = X.filter((x) => x.s && x.s.lots.length > 2 && x.s.done.length > 3), at = mid[Math.floor(mid.length / 2)]; change(at.s, X[X.length - 1]);
  const y = referee(put(path.join(DIR, 'planted.jsonl'), X)); ok(!y.ok && !/Traceback/.test(y.out), 'planted, not noticed: ' + what + '\n' + y.out.slice(0, 500));
};
planted('a price one step up', (s) => { s.lots[0].bid += 10; });
planted('another leader', (s) => { s.lots[1].by = s.teams.find((x) => x.t !== s.lots[1].by).t; });
planted('a clock a minute long', (s) => { s.lots[0].ends += 60000; });
planted('a team can bid $0.1M more', (s) => { s.teams[3].most += 10; });
planted('a nomination too many', (s) => { s.tok[s.teams[2].t]++; });
planted('a contract a year longer', (s) => { s.done[1].term++; });
const HTD = /,yes,[\d.]+,/, withOne = files.find((f) => { const X = lines(f); return HTD.test(X[X.length - 1].results || '') && X.filter((x) => x.s && x.s.lots.length > 2 && x.s.done.length > 3).length; });   // (an auction where somebody took a discount: at some hours of the day the first one has none)
ok(!!withOne, 'no auction with a hometown discount to plant in'); planted('the discount left out of the results export', (s, end) => { end.results = end.results.replace(HTD, ',,9.99,'); }, withOne);
const missed = (y, what) => ok(!y.ok && !/Traceback/.test(y.out), 'planted, not noticed: ' + what + '\n' + y.out.slice(0, 500));
// (lines picked by what they are, not by their number. sale: one the clock made, of a player whose bids the commissioner never touched)
const autos = (S, passing) => { const L = S.log.filter((e) => /^(open|bid|cm|auto|undo|reopen)$/.test(e.k)), on = (e) => L.some((x) => x.s > e.s && x.l === e.l && x.at === e.at), A = L.filter((e) => e.k === 'auto' && on(e) === passing); return A[A.length >> 1]; };
const sale = (S) => S.log.filter((e) => e.k === 'sold' && !e.cm && !S.log.some((x) => x.l === e.l && (x.cm || !/^(open|bid|auto|sold)$/.test(x.k))))[5];
missed(referee(folder(mock, (S) => { S.recs.splice(S.recs.findIndex((x, i) => i > 100 && !x.tick && x.a.type === 'bid'), 1); })), 'a bid missing from the records');
missed(referee(folder(mock, (S) => { autos(S.state, false).a += 10; })), 'a price changed in the history');
missed(referee(folder(mock, (S) => { autos(S.state, true).a += 10; })), 'a price on the way changed in the history (a max that was beaten)');
missed(referee(download(mock, (S) => { sale(S).at += 3600e3; })), 'sold an hour late');
missed(referee(download(mock, (S) => { const e = sale(S); e.t = S.teams.find((x) => x.t !== e.t).t; S.done.find((d) => d.id === e.l).by = e.t; })), 'sold to somebody else');

// the last players at a set time: the room called them at another moment than the commissioner set
const timed = files.find((f) => { if (/middle-/.test(f)) return false; const X = lines(f), L = X[X.length - 1].end.log, i = L.findIndex((e) => e.k === 'last' && e.auto); return i > 0 && L.slice(0, i).some((e) => e.k === 'lastat' && e.cm && !e.off); });
if (timed) {
  const late = (e) => { e.to += 90 * 86400e3; };
  missed(referee(download(timed, (S) => { S.log.filter((e) => e.k === 'lastat' && e.cm && !e.off).forEach(late); })), 'the last players called before the time in the history');
  missed(referee(folder(timed, (S) => { S.recs.filter((r) => r.a && r.a.type === 'cm.lastat' && r.a.to).forEach((r) => { r.a.to = r.at + 80 * 86400e3; }); })), 'the last players called before the time the commissioner sent');
} else console.log('  (none of these auctions had its last players called at a set time)');

// trades: a player still with the team that traded him, a trade nobody sent, a list of sales that says another team
const swap = files.find((f) => /hand-traded-on/.test(f)), X = lines(swap), i = X.findIndex((x) => x.s && x.s.done.some((d) => d.now === 'B')); X[i].s.done.forEach((d) => { d.now = d.by; });
missed(referee(put(path.join(DIR, 'planted.jsonl'), X)), 'a traded player who stayed where he was');
missed(referee(folder(swap, (S) => { S.recs.splice(S.recs.findIndex((r) => r.a && r.a.type === 'cm.trade'), 1); })), 'a trade missing from the records');
missed(referee(folder(swap, (S) => { S.state.teams[1].cap.sheet.pop(); })), 'a contract gone from a cap sheet');
missed(referee(download(files.find((f) => /hand-discount/.test(f)), (S) => { S.done.forEach((d) => { delete d.to; }); })), 'a traded player on his old team in the list of sales');

if (argv.includes('--keep')) console.log('kept in ' + DIR); else fs.rmSync(DIR, { recursive: true, force: true });
console.log((fail ? '❌' : '✅') + ' the referee: ' + files.length + ' auctions, ' + moves + ' moves, every one played again in Python from the documents; ' + pass + ' checks passed, ' + fail + ' failed (' + Math.round((Date.now() - began) / 1000) + ' s)');
process.exit(fail ? 1 : 0);
