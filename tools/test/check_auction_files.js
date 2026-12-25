#!/usr/bin/env node
/* The files the auction room hands out, opened the way people will open them: a full-size auction (14 teams, 60 sales, hometown
   discounts, contract calls, a corrected sale, one given back, one at $0; names with accents, apostrophes, commas, quotes, line
   breaks, and some that start like a formula), every file written, then read by tools/test/auction_files.py: as a CSV, in
   LibreOffice when it's installed (as Excel would: money as numbers, dates as dates, nothing turned into a formula), and as a paste.
   Usage: node tools/test/check_auction_files.js [--keep]     (needs Python with openpyxl; about 20 seconds with LibreOffice)
   The new season's .xlsx is read the same way in check_auction_roundtrip.js, with the Teams & cap page beside it. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const REPO = path.resolve(__dirname, '../..'), A = require(path.join(REPO, 'assets/js/auction-core.js')), CFG = JSON.parse(fs.readFileSync(path.join(REPO, 'config/league.json'), 'utf8'));
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-files-')), KEEP = process.argv.includes('--keep');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; if (!c) console.log('  ✗ ' + m); };
const Y1 = +CFG.season.slice(0, 4) + 1, sy = (y) => y + '-' + String(y + 1).slice(2), MIN = 6e4, T0 = Date.UTC(Y1, 5, 30, 16, 50), CODES = CFG.teams.map((t) => t.code);
const ODD = ['Teuvo Teräväinen', 'Ryan O\'Reilly', 'K\'Andre Miller', 'Tim Stützle', 'Oliver Ekman-Larsson', '=SUM(A1:A9)', '+Plus Guy', '-Dash Man', '@handle', '"Big" Joe', 'Smith, John Jr.', 'Đorđe Žabić', 'Line\nBreak', 'Tab\tName', '=HYPERLINK("https://example.com";"x")', 'J.T. Miller'];
const pool = Array.from({ length: 90 }, (_, i) => ({ id: 'p' + i, n: ODD[i] || 'Player ' + i, pos: ['C', 'D', 'G', 'LW', 'C/LW'][i % 5], nhl: ['TOR', 'MTL', 'NYR'][i % 3], age: 20 + i % 18, v: 100 + i, htd: i % 4 ? undefined : CODES[i % 14] }));
const calls = Array.from({ length: 24 }, (_, i) => ({ id: 'c' + i, n: ['Émile Élan', '"Cal" Kept', '=Kept Two', 'Kept, Jr. Three'][i] || 'Kept ' + i, t: CODES[i % 14], pos: 'D', nhl: 'BOS', age: 25, kind: ['rfa', 'elc', 'grad'][i % 3], sal: [320, 150, 0][i % 3], opts: [[1, 200], [2, 300], [3, 405]], proj: i % 4, base: { c: [], sp: 0 } }));
const S = A.create({ id: 'files', settings: { name: 'Dynasty Puck Auction', firstSeason: sy(Y1), sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' }, openSecs: 600, extSecs: 60, caps: [11350, 12750, 13400, 14000], nomPerTeam: 3 },
  teams: CFG.teams.map((t, i) => ({ t: t.code, name: i === 3 ? '=Evil, "Team"' : t.name, budget: 5000, spots: 12, cap: { com: [6000, 3000, 1000], adj: [100 * i], sheet: calls.filter((k) => k.t === t.code).map((k) => ({ id: k.id, n: k.n, pos: k.pos, ct: 'RFA1', c: [] })) } })), pool, calls }, T0);
let at = T0; const cm = (a) => { at += 20 * MIN; A.tick(S, at); const r = A.apply(S, { at, by: { t: null, c: 1 }, a }); ok(r.ok, a.type + ' ' + (a.pid || a.lot || '') + ': ' + r.err); }, as = (t, a) => { at += 1000; A.tick(S, at); const r = A.apply(S, { at, by: { t }, a }); ok(r.ok, t + ' ' + a.type + ': ' + r.err); };
calls.forEach((k, i) => { if (i % 5 !== 4) cm({ type: 'cm.call', pid: k.id, y: [1, 2, 3, 0][i % 4] }); }); cm({ type: 'cm.start', force: 1 });
const AMT = [100, 290, 300, 440, 450, 740, 750, 990, 1000, 1390, 1400, 0, 110, 250, 310, 815, 101, 123];
for (let i = 0; i < 62; i++) {
  const a = AMT[i % AMT.length];
  if (i % 3 || a < 100) cm({ type: 'cm.assign', pid: 'p' + i, team: pool[i].htd && i % 8 ? pool[i].htd : CODES[(i * 5) % 14], amt: a, force: true, why: i % 7 ? '' : '-made on the "phone", ok' });
  else { as(CODES[i % 14], { type: 'nominate', pid: 'p' + i, amt: 100 }); const L = A.openLot(S, 'p' + i); as(CODES[(i + 1) % 14], { type: 'bid', lot: L.id, pid: L.pid, amt: 120 + i }); at += 700 * 1000; A.tick(S, at); }
}
const had = S.done.slice(); cm({ type: 'cm.fixsale', lot: had[4].id, amt: 460, force: true, why: 'typo' }); cm({ type: 'cm.unsell', lot: had[10].id, why: '=1+1' }); cm({ type: 'cm.end' });
// two trades after it: one player won and one kept change teams, and a player who goes there and back again
const soldBy = (t) => A.results(S).filter((r) => r.t === t), T1 = CODES[4], T2 = CODES[7], W = soldBy(T1), KP = S.calls.find((c) => c.pick > 0 && c.t === T2);
cm({ type: 'cm.trade', sides: [{ t: T1, pids: [W[0].pid, W[1].pid], cap: [0, 50] }, { t: T2, pids: [KP.id] }], note: '=1+1, a "2nd"', force: true }); cm({ type: 'cm.trade', sides: [{ t: T2, pids: [W[1].pid] }, { t: T1, cap: [25] }], force: true });
ok(!A.audit(S).length, 'the auction\'s own sums: ' + A.audit(S).join('; '));
// as U.download writes a CSV, and as the clipboard has a copy
const put = (f, x) => fs.writeFileSync(path.join(DIR, f), (/csv$/.test(f) && /[^\x00-\x7f]/.test(x) ? '\ufeff' : '') + x), o = { from: sy(Y1 - 1), to: sy(Y1 + 6), after: () => 'UFA | BID' }, R = A.results(S);
put('results.csv', A.resultsCsv(S)); put('contract-sheet-rows.csv', A.toCsv(A.contractRows(S, o))); put('contract-calls.csv', A.toCsv(A.callSheet(S))); put('history.csv', A.historyCsv(S));
put('sheet.tsv', A.toTsv(A.contractRows(S, o))); put('kept.tsv', A.toTsv(A.callRows(S, o))); put('calls.tsv', A.toTsv(A.callSheet(S)));
put('truth.json', JSON.stringify({ y0: Y1, bad: S.done.filter((d) => d.ret || d.void).map((d) => S.pool[d.pid].n), log: S.log.filter((e) => e.k !== 'chat').length, first: T0, last: at,
  sales: R.map((r) => ({ n: r.n, t: r.now, team: r.team, to: r.now === r.t ? '' : A.name(S, r.now), bid: r.bid, pay: r.pay, y: r.term, at: r.soldAt })), kept: S.calls.filter((c) => c.pick > 0).map((c) => ({ n: c.n, t: c.to || c.t, by: c.t, pay: c.a, y: c.pick })), calls: S.calls.length,
  teams: S.teams.map((x) => ({ t: x.t, name: x.name, budget: x.budget, won: A.room(S, x.t).won, paid: x.budget - A.room(S, x.t).money - A.room(S, x.t).lead })) }));
ok(R.filter((r) => r.now !== r.t).length === 1 && KP.to === T1, 'traded: one player won here and one kept are with another team');
ok(R.length === 61 && R.some((r) => r.bid === 0) && R.filter((r) => r.htd).length > 4 && had.length === 62, 'a full-size auction: ' + R.length + ' sales');
// the kept file read back by the room (a paste of its own copy changes nothing, names in quotes and all)
const back = A.readCalls(S, A.toTsv(A.callSheet(S))), back2 = A.readCalls(S, A.toCsv(A.callSheet(S)));
[back, back2].forEach((b) => ok(!b.need.length && !b.miss.length && b.picks.every((p) => { const c = A.call(S, p.pid); return c.pick === p.y && (p.a === undefined || p.a === c.a); }) && b.picks.length === S.calls.length, 'contract calls: its own copy reads back the same: ' + JSON.stringify([b.need, b.miss, b.picks.length])));
const py = cp.spawnSync('python3', [path.join(__dirname, 'auction_files.py'), DIR], { encoding: 'utf8', timeout: 170e3 }); process.stdout.write(py.stdout || '');
// (without Python, or stopped after three minutes, there is no status: it used to count as fine)
if (py.status !== 0) { fail++; console.log(py.error ? '  ✗ nothing was read back: ' + (py.error.code === 'ENOENT' ? 'this check needs Python 3 (python3) with openpyxl' : py.error.message) : (py.stderr || '').slice(-1500)); }
if (KEEP) console.log('  files in ' + DIR); else fs.rmSync(DIR, { recursive: true, force: true });
console.log((fail ? '❌' : '✅') + ' the auction\'s files: ' + pass + ' checks here, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
