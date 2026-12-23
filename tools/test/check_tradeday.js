#!/usr/bin/env node
/* A trade night, as the site's pages and the alerts read it: made-up trades and moves put into the site's data (in memory and
   in a temporary folder, nothing is written here). A trade is one trade on every page and one line in every message, also when
   its two sides reached Fantrax on different nights; nobody is told twice.   node tools/test/check_tradeday.js */
'use strict';
const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), ROOT = path.join(__dirname, '..', '..');
global.document = { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, createElement() { return { getContext() { return null; } }; }, head: { appendChild() {} }, documentElement: { dataset: {} } };
global.addEventListener = () => {};
require('./load.js')(['data/league.js', 'data/prospects.js', 'assets/js/util.js', 'assets/js/engine.js', 'assets/js/charts.js', 'assets/js/ui.js', 'assets/js/dash.js', 'assets/js/pages-overview.js', 'assets/js/player.js', 'assets/js/player-page.js', 'assets/js/pages-me.js', 'assets/js/pages-movers.js', 'assets/js/pages-wire.js'].filter((f) => fs.existsSync(path.join(ROOT, f))));
const E = DP.E, U = DP.U, L = DP.league; E.init(); DP.state = DP.state || {};
let n = 0, bad = 0; const ok = (c, m, more) => { n++; if (!c) { bad++; console.log('  ✗ ' + m + (more === undefined ? '' : ': ' + JSON.stringify(more).slice(0, 500))); } };

// two weeks before the trade deadline: A and B trade two for one with a pick and cap space (and A a second time with D the same
// night), C and D's trade shows up over two nights
const DL = new Date(E.RULES.tradeDeadline), at = (days, hm) => new Date(DL.getTime() - days * 864e5).toISOString().slice(0, 10) + 'T' + hm + ':00+00:00';
const [A, B, C, D] = E.teams, own = (t, k) => E.rosters[t].filter((p) => p.ct === 'BID')[k], P = { a: own(A, 0), a2: own(A, 1), b: own(B, 0), c: own(C, 0), d: own(D, 0), d2: own(D, 1), w: own(B, 2) };
const night = (d, x) => Object.assign({ d: at(d, '05:17').slice(0, 10), prev: at(d + 1, '10:17'), seen: at(d, '05:17') }, x), mv = (d, p, from, to) => night(d, { id: p.id, n: p.n, type: 'move', from, to, ct: p.ct, sal: p.sal });
const pick = { year: E.Y0 + 2, round: 1, orig: B }, moves = (d) => [
  mv(d, P.a, A, B), mv(d, P.a2, A, B), mv(d, P.b, B, A), night(d, Object.assign({ id: 'pk', n: `${pick.year} R1 pick (${B})`, type: 'pick', from: B, to: A }, pick)), night(d, { id: 'cap', n: 'Cap space', type: 'cap', from: A, to: B, amt: 3e6 }),
  mv(d, P.d2, D, A), mv(d, own(A, 2), A, D),
  mv(d, P.c, C, D), mv(d - 1, P.d, D, C),
  mv(d, P.w, B, C)];   // nothing came back: a waiver claim
const asTrade = (list, first, rest) => Object.assign({ date: first.d, prev: first.prev, seen: first.seen, period: 0, obj: 0, season: DP.meta.season, src: 'Fantrax nightly log (date seen)', teams: [...new Set(list.flatMap((m) => [m.from, m.to]))].sort(),
  moves: list.map((m) => Object.assign({ date: first.d, from: m.from, to: m.to, kind: m.type === 'move' ? 'player' : m.type }, m.type === 'cap' ? { amt: m.amt / 1e6, label: 'Cap space' } : m.type === 'pick' ? Object.assign({ label: `${m.year} R1 (${m.orig})` }, pick) : { id: m.id, label: m.n })) }, rest ? { rest: rest.seen } : {});
const tradesOf = (M) => [asTrade(M.slice(0, 5), M[0]), asTrade(M.slice(5, 7), M[5]), asTrade(M.slice(7, 9), M[7], M[8])];
const m0 = L.moves.slice(), t0 = L.trades.slice(), put = (d) => { const M = moves(d); L.moves = m0.concat(M); L.trades = tradesOf(M).concat(t0); return M; };

const count0 = E.tradeCount(), M = put(14), T = L.trades, count = E.tradeCount(), more = (t) => (count[t] || 0) - (count0[t] || 0);
ok(M.slice(0, 5).every((m) => E.tradeOf(m) === T[0]) && M.slice(5, 7).every((m) => E.tradeOf(m) === T[1]) && M.slice(7, 9).every((m) => E.tradeOf(m) === T[2]) && E.tradeOf(M[9]) === null, 'every piece belongs to its own trade, the waiver claim to none');
ok(more(A) === 2, 'two trades on one night count as two', more(A)); ok(more(C) === 2 && more(D) === 2, 'a trade seen over two nights counts once (and a waiver claim or another trade once more)', [more(C), more(D)]);
const act = DP.transactions([]).act.filter((x) => x.t === A)[0]; ok(act.trade === count[A], 'the league feed counts the same trades', act);
const pm = (p) => DP.playerMoves(p).filter((x) => x.k === 'trade' && x.d >= M[0].d);
ok(pm(P.d).length === 1 && pm(P.d)[0].back.join() === P.c.n && pm(P.d)[0].from === D, 'a player whose half came a night later has one trade on his page, with what came back', pm(P.d));
ok(pm(P.a).length === 1 && pm(P.w).length === 1, 'one trade on a traded player\'s page', [pm(P.a), pm(P.w)]);
// since your last visit: the whole trade is news again once its second half is in, and teams go by their names
const since = (t) => DP.sinceData(null, Date.parse(t)).items.filter((x) => x.ic === '🔁').map((x) => x.html)[0] || '';
ok(/^3 trades/.test(since(at(15, '12:00'))) && /^1 trade:/.test(since(at(14, '12:00'))) && since(at(12, '12:00')) === '', 'since your last visit: trades new by when their last part was seen', [since(at(15, '12:00')), since(at(14, '12:00')), since(at(12, '12:00'))]);
ok([C, D].every((t) => since(at(14, '12:00')).indexOf(U.esc(E.teamName[t])) > 0), 'since your last visit names teams, not codes', since(at(14, '12:00')));

// hometown discount: the trade's own night against the deadline, for every player in it
const gone = (p, t) => { const g = p.gm; p.gm = t; const r = E.htdInfo(p); p.gm = g; return r; };
ok([[P.a, B], [P.b, A], [P.c, D], [P.d, C]].every((x) => { const r = gone(x[0], x[1]); return r.t === x[1] && !r.unsure; }), 'traded before the deadline: the new team has the discount');
put(0);   // seen in the first run after the snapshot of the deadline's day; C and D's second half a night after the deadline
ok([[P.a, B], [P.b, A], [P.c, D], [P.d, C]].every((x) => { const r = gone(x[0], x[1]); return r.t === x[1] && !r.unsure; }), 'traded on the deadline\'s day, one half seen after it: the new team has the discount', [[P.a, B], [P.b, A], [P.c, D], [P.d, C]].map((x) => gone(x[0], x[1])));
put(-3); ok([[P.a, B], [P.c, D], [P.d, C]].every((x) => gone(x[0], x[1]).t === null), 'traded after the deadline: nobody has it');

// the messages: one line for each trade, every move in one morning's message only (tools/alerts.js on a copy of the data)
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tradeday-')); fs.mkdirSync(dir + '/tools'); fs.mkdirSync(dir + '/data'); fs.cpSync(ROOT + '/assets/js', dir + '/assets/js', { recursive: true }); fs.cpSync(ROOT + '/config', dir + '/config', { recursive: true });
const N = put(14); fs.copyFileSync(ROOT + '/tools/alerts.js', dir + '/tools/alerts.js'); fs.copyFileSync(ROOT + '/data/prospects.js', dir + '/data/prospects.js'); fs.copyFileSync(ROOT + '/data/research.js', dir + '/data/research.js');
fs.writeFileSync(dir + '/data/league.js', fs.readFileSync(ROOT + '/data/league.js', 'utf8') + '\nDP.league.moves = ' + JSON.stringify(L.moves) + '; DP.league.trades = ' + JSON.stringify(L.trades) + ';');
const run = (k, now) => { const r = cp.spawnSync(process.execPath, [dir + '/tools/alerts.js', '--dry', '--force', k, '--now', now], { encoding: 'utf8', env: Object.assign({}, process.env, { FANTRAX_API_KEY: '' }) }); ok(r.status === 0 && !/failed:/.test(r.stderr), k + ' ran', r.stderr.slice(-300)); return k === 'weekly' ? fs.readFileSync(dir + '/tools/out/digest.txt', 'utf8') : r.stdout; };
const day1 = run('daily', at(14, '12:00')), day2 = run('daily', at(13, '12:00')), day3 = run('daily', at(12, '12:00')), box = (o, t) => (o.split('[dry] ').filter((x) => x.split(' | ')[0].endsWith('-' + t.replace(/[^A-Za-z0-9]/g, ''))).join('\n').match(/^(Trade: .*|.* → .*)$/gm) || []).filter((l) => !/^(Up|Down|NHL):/.test(l));
ok(box(day1, 'league').length === 4 && box(day1, A).length === 2 && box(day1, B).length === 2, 'daily: one line for each trade', [box(day1, 'league'), box(day1, B)]);
ok([P.a.n, P.a2.n, P.b.n, 'R1 pick (' + E.teamName[B] + ')', '$3.00M of cap space'].every((x) => box(day1, B)[0].indexOf(x) > 0), 'daily: the whole trade is in its line', box(day1, B)[0]);
ok(box(day2, 'league').length === 1 && box(day2, C).length === 1 && box(day2, A).length === 0, 'daily: the next morning only what is new', box(day2, 'league')); ok(box(day3, 'league').length === 0, 'daily: a quiet night, no trades', box(day3, 'league'));
const mon = (iso) => { const d = new Date(iso); while (d.getUTCDay() !== 1) d.setTime(+d + 864e5); return d.toISOString().slice(0, 10); }, m1 = mon(at(13, '12:00')), m2 = new Date(Date.parse(m1) + 7 * 864e5).toISOString().slice(0, 10);
const w1 = run('weekly', m1 + 'T14:30:00Z'), w2 = run('weekly', m2 + 'T14:30:00Z'), wl = (w) => ((/ROSTER MOVES\n([^]*?)\n\n/.exec(w) || [])[1] || '').split('\n').filter((l) => / got | → /.test(l));
ok(wl(w1).length === 4 && wl(w2).length === 0, 'weekly email: one line for each trade, in one email only', [wl(w1), wl(w2)]);
fs.rmSync(dir, { recursive: true, force: true });
console.log((n - bad) + '/' + n + ' checks passed'); process.exit(bad ? 1 : 0);
