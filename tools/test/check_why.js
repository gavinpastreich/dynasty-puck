// Why a player's value moved (tools/value_why.js, tools/value_history.js, DP.whyParts in assets/js/pages-movers.js):
//   node tools/test/check_why.js            about 25 s
// 1. three pairs of nights: the parts add up to the change for every player, and nothing the engine reads is left out of the
//    groups. The earlier nights are the real ones of the last week, month and the first night when this clone has them, and
//    always three made up from tonight's files (GitHub's checkout has only tonight); 2. a night that isn't there, a broken
//    one and missing fields: no reason, no failure; 3. the words: add up to the change shown, no holes.
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..', '..');
global.document = { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, createElement() { return { getContext() { return null; } }; }, head: { appendChild() {} }, documentElement: { dataset: {} } };
const load = require('./load.js'), WHY = require('../value_why.js'), VH = require('../value_history.js');
let n = 0, fails = 0;
const ok = (c, s) => { n++; if (!c) { fails++; console.log('FAIL ' + s); } };
const near = (a, b, e) => Math.abs(a - b) <= (e || 1e-6), T0 = Date.now(), DAY = 864e5;
const quiet = (f) => { const L = console.log, said = []; console.log = (s) => said.push(String(s)); try { return [f(), said.join('\n')]; } finally { console.log = L; } };
const league = fs.readFileSync(path.join(ROOT, 'data', 'league.js'), 'utf8'), prospects = fs.readFileSync(path.join(ROOT, 'data', 'prospects.js'), 'utf8');
const built = /"built":"([^"]+)"/.exec(league)[1], tonight = built.slice(0, 10), daysAgo = (d) => new Date(Date.parse(tonight + 'T12:00:00Z') - d * DAY).toISOString().slice(0, 10);

// a made-up earlier night: tonight's file with many players' numbers changed (never shown anywhere, only added up here)
const made = (day, seed) => league + `
;(function () {
  var s = ${seed}, rnd = function () { s = (s * 16807) % 2147483647; return s / 2147483647; };
  DP.meta.built = '${day}T08:00';
  DP.players.forEach(function (p) {
    var x = rnd(), g = p.pos === 'G', gp = p.p26[0];
    if (x < 0.45 && gp > 0) { var m = 0.7 + 0.6 * rnd(); p.p26 = p.p26.map(function (v, i) { return !i ? v : g ? (i === 2 ? v * (2 - m) : i === 3 ? v - 0.01 * (m - 1) : v * m) : v * m; }); }
    if (rnd() < 0.4 && gp > 0) { var k = 0.5 + 0.5 * rnd(); p.p26 = p.p26.map(function (v, i) { return g && (i === 2 || i === 3) ? v : v * k; }); }
    if (rnd() < 0.05) p.p26 = p.p26.map(function () { return 0; });
    if (rnd() < 0.1) p.inj = p.inj ? null : ['IR', 'knee', '', '${day}', 0];
    if (rnd() < 0.1 && p.gm) { p.sal = 1500000; p.ct = 'FA'; p.c = { y: [1.5, 'UFA | BID', null, null, null, null, null], term: 1, src: 'fantrax' }; }
    if (rnd() < 0.05) { p.gm = p.gm ? null : 'ROO'; }
    if (p.ytd) { var f = ${seed % 7} ? 0.6 : 0; if (!f || rnd() < 0.1) { p.cgp = Math.max(0, (p.cgp || 0) - p.ytd[0]); delete p.ytd; delete p.sa; delete p.av; } else { var was = Math.floor(p.ytd[0] * f); p.cgp = Math.max(0, (p.cgp || 0) - (p.ytd[0] - was)); p.ytd = p.ytd.map(function (v, i) { return !i ? was : g && (i === 2 || i === 3) ? v : Math.round(v * was / Math.max(1, p.ytd[0])); }); if (p.sa) p.sa = Math.round(p.sa * f); } }
    if (p.car && rnd() < 0.5) p.car = p.car.filter(function (c) { return c[0] !== DP.meta.seasonId; });
    if (!(${seed} % 7)) delete p.pre;
  });
})();`;
const W = WHY.world(league, prospects, VH.ENGINE, false), ids = Object.keys(W.P);
const self = ids.filter((id) => !near(W.E.revalue(Object.assign({}, W.P[id])), W.DV[id]));
ok(!self.length, `his own numbers give his own value (${self.length} don't: ${self.slice(0, 4).map((id) => W.P[id].n).join(', ')})`);
ok(ids.length > 500, `players are valued (${ids.length})`);

const local = VH.nightFiles(true), nights = [];
let kept = [];   // the nights the value history has (a broken night isn't in it)
try { kept = JSON.parse(fs.readFileSync(path.join(ROOT, JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'league.json'), 'utf8')).rawFolder, 'values', 'history.json'), 'utf8')).dates; } catch (e) { /* a new season's folder */ }
[7, 30, 999].forEach((d) => {   // the real ones, if this clone has them
  const day = kept.filter((x) => x <= daysAgo(d)).pop() || kept[0]; let f = null;
  if (day && day < tonight && !nights.some((x) => x.day === day)) try { f = local.get(day); } catch (e) { /* no git here */ }
  if (f) nights.push({ day, f, real: true });
});
[[7, 11], [30, 22], [88, 49]].forEach(([d, seed]) => nights.push({ day: daysAgo(d), f: [made(daysAgo(d), seed), prospects] }));
ok(local.get('2019-01-01') === null, 'a night that is not in git: null');

nights.forEach((x) => {
  const A = x.w = WHY.world(x.f[0], x.f[1], VH.ENGINE, true), both = ids.filter((id) => A.P[id]), label = (x.real ? 'real ' : 'made-up ') + x.day;
  const bad = [], gap = [], old = []; let moved = 0;
  both.forEach((id) => {
    const a = A.P[id], b = W.P[id], y = WHY.split(W, a, b, A.rem, W.rem), sum = y.p + y.g + y.c + y.e + y.t;
    const was = W.E.revalue(WHY.mix(a, b, { p: true, g: true, c: true, e: true }), A.rem);
    if (Object.values(y).some((v) => !Number.isFinite(v)) || !near(sum, W.DV[id] - was, 1e-6)) bad.push(id);
    // nobody past 150 NHL games on both nights has "better prospect numbers" (every regular had, until his team's games went back with his own)
    if (a.cgp >= 150 && b.cgp >= 150 && !b._pros && !a._pros && a.dob === b.dob && Math.abs(y.e) > 0.005) old.push(id);
    // that night's player whole, in tonight's league: the same value, or a field the engine reads is in no group
    const whole = Object.assign({}, a); if (!a.pre && b.pre) whole.pre = a.p26;
    if (!near(W.E.revalue(whole, A.rem), was, 0.02)) gap.push(id);
    if (Math.abs(W.DV[id] - A.DV[id]) >= WHY.MIN) moved++;
  });
  ok(both.length > 500 && moved > 50, `${label}: ${both.length} players, ${moved} moved`);
  ok(!bad.length, `${label}: the parts add up (${bad.length} don't: ${bad.slice(0, 4).map((id) => W.P[id].n).join(', ')})`);
  ok(!old.length, `${label}: prospect numbers move prospects only (${old.length} others: ${old.slice(0, 4).map((id) => W.P[id].n).join(', ')})`);
  ok(gap.length <= (x.real ? 0.01 * both.length : 0), `${label}: the groups hold everything the engine reads (${gap.length} differ: ${gap.slice(0, 6).map((id) => W.P[id].n).join(', ')})`);
});

// ---- the nightly's own path and the words on the pages, on the nights above
const real = nights.filter((x) => x.real), use = (real.length === 3 ? real : nights.slice(-3)).slice().reverse(), dates = use.map((x) => x.day).concat(tonight), m = (w, id) => { const p = w.P[id]; return p ? [Math.round(100 * (p.WAR || 0)) / 100, p.gm || null, (p.ct || '') + (p.sal ? ' ' + p.sal / 1e6 : '')] : null; };
const hist = () => { const h = { dates, p: {} }; ids.forEach((id) => { h.p[id] = { v: use.map((x) => (x.w.P[id] ? Math.round(100 * x.w.DV[id]) / 100 : null)).concat(Math.round(100 * W.DV[id]) / 100) }; }); return h; };
const files = (skip) => ({ warm() {}, done() {}, get: (d) => { const x = use.find((y) => y.day === d); return d === skip || !x ? null : x.f; } });
const ref = [3, 3, 2, 1, 0], H = hist();
// (the dates of real projection updates mean nothing on these nights: the day the new version goes live, and 7, 30 and 88 days after it, one fell on a
// night here and took its window's reasons away)
const BREAKS = require('../model_breaks.js'); BREAKS.length = 0;
const [Y, said] = quiet(() => VH.whyMoved(H, H, ref, league, prospects, files()));
ok(Y.j.join() === '2,3,4', `reasons for the three windows (${Y.j}; ${said.split('\n')[0]})`);
load(['data/league.js', 'data/prospects.js', 'data/nhlmoves.js', 'assets/js/util.js', 'assets/js/engine.js', 'assets/js/ui.js', 'assets/js/pages-movers.js']);
const DP = global.DP; if (!DP.nowOverride) DP.E.init();
const put = (why) => { const p = {}; ids.forEach((id) => { p[id] = { v: H.p[id].v, m: ref.map((i) => m(i === 3 ? W : use[i].w, id)) }; if (why && why.p[id]) p[id].y = why.p[id]; }); DP.values = { dates, ref, windows: [1, 7, 30], p, calls: {}, odds: {}, asCalled: {}, breaks: [], teams: {}, built }; if (why) DP.values.why = { min: WHY.MIN, j: why.j }; };
put(Y);
const HOLE = /undefined|NaN|null|\[object|Infinity|\(\)|  | ,|^,|\+-|from \(/;
let lines = 0; const off = [], hole = [], silent = [];
[2, 3, 4].forEach((j) => ids.forEach((id) => {
  const q = DP.whyParts(id, j), v = H.p[id].v[ref[j]]; if (v === null) return;
  const d = DP.valueNow(id) - v;
  if (q === null) { silent.push(id); return; }
  if (!q.length) { if (Math.abs(d) >= WHY.MIN + 0.006) silent.push(id); return; }
  lines++;
  // what is written: at most 0.1 of rounding beside the change that is written
  if (Math.abs(Math.round(10 * d) / 10 - DP.E.sum(q.map((x) => x.v))) > 0.151) off.push(W.P[id].n);
  const t = DP.whyLine(id, j) + ' | ' + DP.whyLine(id, j, 2, 0) + ' | ' + DP.moverRow(id, j).why.join('; '); if (HOLE.test(t)) hole.push(t);
}));
ok(lines > 200, `lines written (${lines})`);
ok(!off.length, `the written parts add up to the written change (${off.length} don't: ${off.slice(0, 4).join(', ')})`);
ok(!hole.length, `no holes in the words (${hole.length}: ${hole.slice(0, 2).join(' // ')})`);
ok(silent.length <= 0.01 * lines, `everybody who moved has a reason (${silent.length} without: ${silent.slice(0, 5).map((id) => W.P[id].n).join(', ')})`);

BREAKS.push({ date: tonight, note: 'x' }); const [Y1] = quiet(() => VH.whyMoved(H, H, ref, league, prospects, files())); BREAKS.length = 0;
ok(Y1.j.join() === '3,4', `the night a projection update goes live: nothing to explain since the night before, the longer windows go up to that night (${Y1.j})`);

// ---- nights that are missing or can't be used
const [Z, s2] = quiet(() => VH.whyMoved(H, H, ref, league, prospects, files(use[1].day)));
ok(Z.j.join() === '2,4' && /no build of/.test(s2), `one night missing: that window has no reasons, the others do (${Z.j})`);
const [Z1] = quiet(() => VH.whyMoved(H, H, ref, league, prospects, { warm() { throw new Error('offline'); }, done() {}, get() { return null; } }));
ok(!Z1.j.length && !Object.keys(Z1.p).length, 'no way to the earlier nights: no reasons, no failure');
const broken = files(), get0 = broken.get; broken.get = (d) => (d === use[2].day ? ['DP.players=[;', ''] : get0(d));
const [Z2] = quiet(() => VH.whyMoved(H, H, ref, league, prospects, broken));
ok(Z2.j.join() === '3,4', `a file that can't be read: only that window goes without (${Z2.j})`);
const other = hist(); ids.forEach((id) => { if (other.p[id].v[1] !== null) other.p[id].v[1] += 0.5; });
const [Z3] = quiet(() => VH.whyMoved(other, other, ref, league, prospects, files()));
ok(Z3.j.join() === '2,4', `a night the history values otherwise (another engine): no reasons (${Z3.j})`);
put(null); ok(ids.every((id) => DP.whyParts(id, 2) === null) && DP.whyLine(ids[0], 2) === '' && DP.moverRow(ids[0], 2), 'a value file without reasons: none given, the rows still work');
put(Z); ok(ids.every((id) => DP.whyParts(id, 3) === null), 'a window without reasons: none given');

// ---- fields that aren't there (preseason files, players new to the list)
{
  const A = use[0].w, some = ids.filter((id) => A.P[id] && W.P[id].ytd).slice(0, 60), wipe = ['ytd', 'pre', 'av', 'car', 'inj', 'sa', 'ig', 'mis', 'al', 'cgp', 'nt', 'c'];
  let wrong = [];
  [[A, 'P'], [W, 'P']].forEach(([w], side) => wipe.concat('all').forEach((k) => {
    const P = {}, shown = {}; some.forEach((id) => { const p = Object.assign({}, w.P[id]); (k === 'all' ? wipe : [k]).forEach((f) => { delete p[f]; }); P[id] = p; shown[id] = 5; });
    const X = Object.assign({}, w, { P }), seg = side ? [A, X] : [X, W]; let R = null;
    try { R = WHY.reasons(side ? X : W, [seg], shown); } catch (e) { wrong.push(`${side ? 'tonight' : 'then'} without ${k}: ${e.message}`); return; }
    if (JSON.stringify(R).match(/NaN|undefined/) || some.some((id) => R[id] && R[id].slice(0, 5).some((v) => !Number.isFinite(v)))) wrong.push(`${side ? 'tonight' : 'then'} without ${k}: a hole in the numbers`);
  }));
  ok(!wrong.length, 'missing fields: ' + wrong.slice(0, 4).join('; '));
}

// ---- a model change that goes live with a new version dates itself: the first build whose data has it (tools/model_breaks.js)
{
  const MB = require('../model_breaks.js'), at = (day, ice) => ({ meta: { built: day + 'T10:20' }, league: { ros: ice ? { ice: { G: 0.7 } } : {} } }), dates = (L) => L.map((b) => b.date).join(), first = dates(MB.dated({}, null)), known = {};
  ok(dates(MB.dated(known, at('2030-01-02', false))) === first && !Object.keys(known).length, 'before the new version: no date for its model change');
  ok(dates(MB.dated(known, at('2030-01-03', true))) === first + ',2030-01-03' && known.ice === '2030-01-03', 'the first night with it is its date');
  ok(dates(MB.dated(known, at('2030-01-09', true))) === first + ',2030-01-03' && dates(MB.dated({ ice: '2030-01-03' }, null)) === first + ',2030-01-03', 'and stays its date');
  const both = at('2030-01-03', true); both.league.ros.kNew = [0.25, 120]; const two = MB.dated({}, both);   // two changes on one night: one step, both said
  ok(dates(two) === first + ',2030-01-03' && /ice time.*; the preseason projection counts for less/.test(two[two.length - 1].note), 'two that go live on one night are one step');
  // every switch of the data build that waits on staging has one (availability of a week just begun: December 24)
  const av = at('2030-01-03', false), kv = {}; av.league.ros.avPart = true; const L3 = MB.dated(kv, av); ok(kv.avpart === '2030-01-03' && /how often a player plays/.test(L3[L3.length - 1].note), 'the night the availability change goes live is noted'); av.league.ros.avPart = false; ok(dates(MB.dated({}, av)) === first, 'left out (AV_PART = False), nothing is noted');
  const sa = at('2030-01-03', false), ks = {}; sa.league.ros.sogAtt = [0.5, 200]; const L4 = MB.dated(ks, sa); ok(ks.sogatt === '2030-01-03' && /all of a skater's shot attempts/.test(L4[L4.length - 1].note), 'the night shot attempts go into the shots projection is noted');
  sa.league.ros.sogAtt = null; ok(dates(MB.dated({}, sa)) === first && dates(MB.dated(ks, sa)) === first + ',2030-01-03', 'a night without them (left out, or the NHL gave none): nothing new is noted, and the date stays');
  ok(dates(MB.dated({ ice: '2030-01-03' }, Object.assign(both, { meta: { built: '2030-01-05T10:20' } }))) === first + ',2030-01-03,2030-01-05', 'a later one gets its own date');
  ok(MB.dated(known, null).every((b) => /^\d{4}-\d\d-\d\d$/.test(b.date) && b.note.length > 40), 'every one has a date and words for the page');
}

// ---- a change of the formulas (engine.js): in nobody's change, since every night is scored again, but named, with the players it moves most
{
  const MB = require('../model_breaks.js'), src = VH.ENGINE, known = {}, first = MB.rules(known, '2030-01-03', src), keys = Object.keys(known), day = String(DP.meta.built).slice(0, 10), before = dates[dates.length - 2];
  // each one's switch as docs/MODEL_CHANGES.md and GO_LIVE.md have it: left out that way there is no note about it, and the others keep theirs
  const OUT = { sho: ['E.SHO_COUNT = true', 'E.SHO_COUNT = false', /shutout/], free: ['E.FREE_GRAD = true', 'E.FREE_GRAD = false', /nobody would keep/], noise: ['E.SEASON_NOISE = 0.06', 'E.SEASON_NOISE = 0.035', /playoff odds/], next: ['E.nextShare = function (p, better) {', 'E.nextShare = function (p, better) {\n    return null;', /one missed game/],
    gkeep: ['E.G_KEEP = { to: 3, share: 0.45 }', 'E.G_KEEP = { to: 3, share: 1 }', /goalie's later seasons/], short: ['E.SHORT = { gp: 20, join: 10, was: { S: 41, G: 25 }, full: 28, none: 34 };', 'E.SHORT = null;', /under 20 games/] };
  Object.keys(OUT).forEach((k) => { if (!src.includes(OUT[k][0]) && src.includes(OUT[k][1])) { console.log(`(${k} is left out in engine.js)`); delete OUT[k]; } });   // the owner's no to one of them
  ok(first.length === 1 && first[0].date === '2030-01-03' && Object.keys(OUT).every((k) => keys.includes(k)) && first[0].note.split('; ').length === keys.length, `the formula changes of one night: one note, all ${keys.length} said (${keys.join(', ')})`);
  Object.keys(OUT).forEach((k) => { const [a, b, w] = OUT[k], L = src.includes(a) ? MB.rules({}, '2030-01-03', src.replace(a, b)) : []; ok(w.test(first[0].note) && L.length === 1 && !w.test(L[0].note) && L[0].note.split('; ').length === keys.length - 1, `${k} left out in engine.js: no note about it`); });
  const some = { [keys[0]]: '2030-01-03' }; ok(MB.rules(known, '2030-01-09', src).map((r) => r.date).join() === '2030-01-03' && MB.rules(some, '2030-01-05', src).map((r) => r.date).join() === '2030-01-03,2030-01-05', 'the date stays, a later change gets its own');
  ok(!MB.rules({}, null, src).length, 'no build: no date');
  // whom they move most: on their own, tonight without them and with them; on a night the build's projections changed as well, the night before by the formulas of then and that night
  const now = VH.score(league, prospects, false, 0), old = VH.score(league, prospects, false, 0, src + '\n' + first[0].off).rows, raw = { dates, p: {} }, r = [Object.assign({}, first[0], { date: day })];
  ids.forEach((id) => { raw.p[id] = { v: H.p[id].v, o: dates.map((d, i) => (i === dates.length - 1 ? W.P[id].gm : (use[i].w.P[id] || {}).gm) || '') }; });
  const [a] = VH.updates(raw, league, prospects, now, files(), r, []), [b] = VH.updates(raw, league, prospects, now, files(), r, [{ date: day }]), [c] = VH.updates(raw, league, prospects, now, files(before), r, [{ date: day }]), big = (L) => L.length > 4 && L.every((x, i) => Math.abs(x[1] - x[2]) >= 1 && W.P[x[0]].gm && (!i || Math.abs(L[i - 1][1] - L[i - 1][2]) >= Math.abs(x[1] - x[2])));
  ok(big(a.moved) && !a.from && a.moved.every((x) => near(x[2], now.rows[x[0]][0], 1e-9) && near(x[1], old[x[0]][0], 1e-9)), `on their own: ${a.moved.length} owned players by a point or more, tonight without and with (${a.moved.slice(0, 3).map((x) => W.P[x[0]].n + ' ' + x[1] + ' ' + x[2]).join(', ')})`);
  const was = VH.score(...use[use.length - 1].f, true, 0, src + '\n' + first[0].off).rows;
  ok(big(b.moved) && b.from === before && b.moved.every((x) => near(x[1], was[x[0]][0], 1e-9) && near(x[2], H.p[x[0]].v[dates.length - 1], 1e-9)), `with the build's: from the night before (${b.from}) to that night, ${b.moved.length} owned players`);
  ok(!c.from && JSON.stringify(c.moved) === JSON.stringify(a.moved), 'the night before can\'t be had: tonight without and with');
  // two nights with an update each: the first one's block says what the site said then, without the second one in it (December 26, and changes 9 and 10 after it)
  if (keys.includes('gkeep')) { const q = use.length - 2, one = MB.rules(Object.assign({}, known, { gkeep: '2030-01-08', short: '2030-01-08' }), '2030-01-09', src), two = [Object.assign({}, one[0], { date: use[q + 1].day }), Object.assign({}, one[1], { date: day })];
    const V2 = VH.updates(raw, league, prospects, now, files(), two, [{ date: two[0].date }]), A = VH.score(...use[q].f, true, 0, src + '\n' + one[0].off + '\n' + one[1].off).rows, B = VH.score(...use[q + 1].f, true, 0, src + '\n' + one[1].off).rows, C = VH.score(league, prospects, false, 0, src + '\n' + one[1].off).rows;
    ok(one.length === 2 && one[0].note.split('; ').length === keys.filter((k) => !/^(gkeep|short)$/.test(k)).length && V2[0].from === use[q].day && V2[0].moved.length > 4 && V2[0].moved.every((x) => near(x[1], A[x[0]][0], 1e-9) && near(x[2], B[x[0]][0], 1e-9)) && V2[1].moved.length > 4 && V2[1].moved.every((x) => near(x[1], C[x[0]][0], 1e-9) && near(x[2], now.rows[x[0]][0], 1e-9)), `two updates, two nights: ${V2.map((x) => x.moved.slice(0, 2).map((m) => W.P[m[0]].n + ' ' + m[1] + ' ' + m[2]).join(', ')).join(' | ')}`); }
  ok(!VH.updates(Object.assign({}, raw, { dates: ['2020-01-01'].concat(dates.slice(1)) }), league, prospects, now, files(), [Object.assign({}, r[0], { date: '2020-01-01' })], [])[0].moved.length, 'out of every window: no names worked out');
  // the words: one block a night, the names in it, what is new folded; the window goes by the night
  const strip = (h) => h.replace(/<[^>]*>/g, ''), V = { breaks: [{ date: day, note: MB.dated({}, { meta: { built: day + 'T10:20' }, league: { ros: { ice: { G: 0.7 }, kNew: [0.25, 120] } } }).pop().note }], rules: [b] }, t = DP.updateNotes(V, before, day), li = (t.match(/<li>/g) || []).length;
  if (process.argv.includes('-v')) console.log(strip(t));
  ok(!HOLE.test(strip(t)) && (t.match(/projection update/gi) || []).length === 1 && strip(t).includes(W.P[b.moved[0][0]].n + ' ') && li === keys.length + 2 && /<summary>What is new \(\d+\)/.test(t), `the words on What moved: ${strip(t).slice(0, 420)}`);
  ok(DP.updateNotes(V, day, day) === '' && DP.updateNotes({ breaks: V.breaks }, before, day).includes('leave that night out') && !DP.updateNotes({ rules: [a] }, before, day).includes('that night') && /What moved<\/a>/.test(DP.updateNotes({ rules: [{ date: day, note: r[0].note }] }, before, day, true)), 'only inside the days compared; alone, with the build\'s, and on the Radar');
  const team = W.P[(b.moved[6] || b.moved[4])[0]].gm, st = DP.state; DP.state = { team }; ok(/On your roster(?: also)?: /.test(strip(DP.updateNotes(V, before, day))), 'a manager reads who on the own roster moved'); DP.state = st;
  // re-scored on the preview: the live site's own first night is the date, so nothing is written down
  const rawD = path.join(ROOT, 'raw'), list = () => fs.readdirSync(rawD).map((d) => path.join(rawD, d, 'values', 'model_breaks.json')).filter((f) => fs.existsSync(f)).map((f) => fs.readFileSync(f, 'utf8')).join(), had = list();
  require('child_process').execFileSync(process.execPath, ['-e', 'require("./tools/model_breaks.js").keep()'], { cwd: ROOT, env: Object.assign({}, process.env, { DP_PREVIEW: '1' }) }); ok(list() === had, 'the preview writes no date');
  ok(/DP_PREVIEW=1/.test(fs.readFileSync(path.join(ROOT, 'tools', 'rescore_staging.sh'), 'utf8')), 'and rescore_staging.sh says that it is the preview');
}

// ---- the file the pages read tonight, if it has reasons (live builds from the night this went in)
{
  const w = {}; new Function('window', 'DP', fs.readFileSync(path.join(ROOT, 'data', 'values.js'), 'utf8').replace('window.DP=window.DP||{};', ''))(w, w); const V = w.values;
  if (V.why && V.why.j.length) {
    DP.values = V; const off2 = [], hole2 = []; let k = 0;
    V.why.j.forEach((j) => Object.keys(V.p).forEach((id) => { const q = DP.whyParts(id, j); if (!q || !q.length) return; k++; const d = DP.valueNow(id) - V.p[id].v[V.ref[j]], t = DP.whyLine(id, j); if (Math.abs(Math.round(10 * d) / 10 - DP.E.sum(q.map((x) => x.v))) > 0.151) off2.push(id); if (HOLE.test(t)) hole2.push(t); }));
    ok(k > 100 && !off2.length && !hole2.length, `data/values.js: ${k} lines, ${off2.length} don't add up, ${hole2.length} with holes ${hole2.slice(0, 2).join(' // ')}`);
    // (the made-up one is somebody who hardly moved: next to a fall of 4.2 a reason worth 0.4 is under a tenth, and in "other things". Andrei Vasilevskiy, the first on file, December 20, 2026)
    // "more" and "fewer" games go by the two counts beside them, also where fewer games are a gain (a goalie projected under a free agent): one made up, and all of tonight's
    const say = (q) => (q || []).filter((x) => /^(more|fewer) (games|starts) expected$/.test(x.t)).map((x) => [x.t.split(' ')[0], /^(\d+) games? this season, (\d+) before$/.exec(x.f), x.v]).filter((x) => x[1]), wrong = (x) => (x[0] === 'more') !== (+x[1][1] > +x[1][2]);
    const bad = [], id = Object.keys(V.p).find((x) => typeof V.p[x].v[V.ref[2]] === 'number' && DP.valueNow(x) !== null && DP.E.byId[x] && Math.abs(DP.valueNow(x) - V.p[x].v[V.ref[2]]) < 3), keep = V.p[id].y; let made2 = '';
    V.why.j.forEach((j) => Object.keys(V.p).forEach((x) => say(DP.whyParts(x, j)).filter(wrong).forEach((y) => bad.push(x + ' ' + y[0] + ' ' + y[1][0]))));
    V.p[id].y = V.why.j.map(() => [0, 40, 0, 0, 0, 0, 'x 57 50']); { const y = say(DP.whyParts(id, 2))[0]; made2 = y ? y[0] + ' ' + y[2] : ''; } V.p[id].y = keep;
    ok(!bad.length && made2 === 'fewer 0.4', `fewer games are called fewer, whichever way the value goes: ${made2}; ${bad.slice(0, 3).join(', ')}`);
  }
}
// ---- a week that is over but not in Fantrax's table yet (no answer from December 16 to 22, 2026) counts in that night's odds
{
  const vm = require('vm'), open = () => { const x = vm.createContext({ console }); x.window = x; x.self = x; [league, prospects, VH.ENGINE].forEach((c) => vm.runInContext(c, x)); x.DP.nowOverride = built + ':00Z'; x.DP.E.init(); return x.DP; };
  // (on the night itself the table may be behind already: Fantrax silent, or a Monday morning before it has the week that ended on Sunday. Then those weeks come first, and the
  // rest is tried on the table with them in it. December 21, 2026)
  const D = open(), E = D.E, a0 = E.actual(), H = a0 && !a0.odd && E.history(), due = H ? H.weeks.filter((x) => x.n > a0.done && x.n < E.REG_WEEKS).length : 0, added = VH.bookLate(D), a = E.actual(), w = H && H.weeks.filter((x) => x.n === a.done)[0], str = (r) => E.teams.map((t) => [r[t].W, r[t].L, r[t].T].join('-')).join(' ');
  const upto = (x) => { x.league.standings = a.list.map((r) => Object.assign({}, r)); return x; };
  if (w && a.done > 1 && a.done < E.REG_WEEKS && w.games.length * 2 === E.teams.length) {
    ok(added === due && !!D.live === due > 0 && a.done === a0.done + due, 'the finished weeks that aren\'t in the table are added, and nothing when it has them all: ' + added + ' of ' + due);
    ok(E.teams.every((t) => { const g = H.weeks.filter((x) => x.n > a0.done && x.n <= a.done).map((x) => { const y = x.games.filter((z) => z.a === t || z.b === t)[0]; return y.a === t ? y.sa : y.sb; }); return ['W', 'L', 'T'].every((k) => a.rec[t][k] === a0.rec[t][k] + E.sum(g.map((x) => x[k]))); }), 'each team\'s record then: the table\'s and those weeks\' scores');
    const was = str(a.rec), B = open(); B.league.standings = a.list.map((r) => { const g = w.games.filter((x) => x.a === r.t || x.b === r.t)[0], s = g.a === r.t ? g.sa : g.sb; return Object.assign({}, r, { W: r.W - s.W, L: r.L - s.L, T: r.T - s.T }); });
    ok(B.E.actual().done === a.done - 1 && VH.bookLate(B) === 1 && B.E.actual().done === a.done && str(B.E.actual().rec) === was, 'the table a week behind: the week is added as the site scored it');
    const po = (x) => { const o = {}; x.E.simSeason({ n: 300 }).forEach((r) => { o[r.t] = r.po; }); return o; }, p1 = po(upto(open())), p2 = po(B); ok(E.teams.every((t) => near(p1[t], p2[t], 1e-9)), '... and the odds are the ones with the table up to date');
  } else ok(!due || a.done === a0.done + due, 'no finished week to take back, or the weeks added make a table that can\'t be: ' + due + ' missing, ' + (a && a.done) + ' in it');
}
console.log(`${n - fails}/${n} checks passed (${real.length} real and 3 made-up nights, ${lines} lines, ${((Date.now() - T0) / 1000).toFixed(0)} s)`);
process.exit(fails ? 1 : 0);
