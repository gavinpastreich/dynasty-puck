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
const node = (f, ...a) => { const r = cp.spawnSync(process.execPath, [path.join(HERE, f), ...a.map(String)], { encoding: 'utf8' }); ok(r.status === 0, f + ' ' + a.join(' ') + ': ' + (r.stderr || r.stdout).slice(-400)); };
const referee = (...f) => { const r = cp.spawnSync('python3', [path.join(HERE, 'auction_referee.py'), ...f], { encoding: 'utf8', maxBuffer: 1 << 28 }); return { ok: r.status === 0, out: (r.stdout || '') + (r.stderr || (r.error && r.error.message) || '') }; };
const J = JSON.stringify, lines = (f) => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)), put = (f, rows) => { fs.writeFileSync(f, rows.map(J).join('\n') + '\n'); return f; };
const COUNT = num('--count', +process.env.REFEREE_COUNT || 24), SEED = num('--seed', +process.env.RANDOM_FROM || 1), T = path.join(DIR, 'traces');

// the auctions: random ones, and mocks by next summer's setup (the defaults, turns, a live night, tiers, every kind of correction)
node('check_auction_random.js', '--dump', T, '--count', COUNT, '--from', SEED);
// ... the ones the two didn't agree on at first, each settled since (the room's fault or the referee's: docs/AUCTION_ROOM.md, "The fine print")
[541, 553, 603, 646, 1001, 1128, 1202, 650067, 650076, 1300041, 210].forEach((s) => node('check_auction_random.js', '--dump', T, '--count', 1, '--from', s, '--plain'));
[670049, 700029, 1610009, 1640002, 1620000, 1620051, 1620058, 5419].forEach((s) => node('check_auction_random.js', '--dump', T, '--count', 1, '--from', s));   // (with the moves people seldom make)
[1, 14, 27].forEach((i) => node('check_auction_mocks.js', '--only', i, '--seed', SEED, '--dump', T));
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
const some = files.filter((f, i) => /mock|-5419\./.test(f) || i % 3 === 0);   // (5419: sold, given back and then kept after all, a download doesn't say what his hometown team was)
r = referee(...some.map((f) => folder(f))); ok(r.ok, 'the server\'s folder:\n' + r.out.slice(0, 4000));
r = referee(...some.map((f) => download(f))); ok(r.ok, 'the download:\n' + r.out.slice(0, 4000));

// planted faults: a room that gets one thing wrong, once
const mock = files.find((f) => /mock-1-/.test(f)), planted = (what, change) => {
  const X = lines(mock), mid = X.filter((x) => x.s && x.s.lots.length > 2 && x.s.done.length > 3), at = mid[Math.floor(mid.length / 2)]; change(at.s, X[X.length - 1]);
  const y = referee(put(path.join(DIR, 'planted.jsonl'), X)); ok(!y.ok && !/Traceback/.test(y.out), 'planted, not noticed: ' + what + '\n' + y.out.slice(0, 500));
};
planted('a price one step up', (s) => { s.lots[0].bid += 10; });
planted('another leader', (s) => { s.lots[1].by = s.teams.find((x) => x.t !== s.lots[1].by).t; });
planted('a clock a minute long', (s) => { s.lots[0].ends += 60000; });
planted('a team can bid $0.1M more', (s) => { s.teams[3].most += 10; });
planted('a nomination too many', (s) => { s.tok[s.teams[2].t]++; });
planted('a contract a year longer', (s) => { s.done[1].term++; });
planted('the discount left out of the results export', (s, end) => { end.results = end.results.replace(/,yes,[\d.]+,/, ',,9.99,'); });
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
const timed = files.find((f) => { const X = lines(f), L = X[X.length - 1].end.log, i = L.findIndex((e) => e.k === 'last' && e.auto); return i > 0 && L.slice(0, i).some((e) => e.k === 'lastat' && e.cm && !e.off); });
if (timed) {
  const late = (e) => { e.to += 90 * 86400e3; };
  missed(referee(download(timed, (S) => { S.log.filter((e) => e.k === 'lastat' && e.cm && !e.off).forEach(late); })), 'the last players called before the time in the history');
  missed(referee(folder(timed, (S) => { S.recs.filter((r) => r.a && r.a.type === 'cm.lastat' && r.a.to).forEach((r) => { r.a.to = r.at + 80 * 86400e3; }); })), 'the last players called before the time the commissioner sent');
} else console.log('  (none of these auctions had its last players called at a set time)');

if (argv.includes('--keep')) console.log('kept in ' + DIR); else fs.rmSync(DIR, { recursive: true, force: true });
console.log((fail ? '❌' : '✅') + ' the referee: ' + files.length + ' auctions, ' + moves + ' moves, every one played again in Python from the documents; ' + pass + ' checks passed, ' + fail + ' failed (' + Math.round((Date.now() - began) / 1000) + ' s)');
process.exit(fail ? 1 : 0);
