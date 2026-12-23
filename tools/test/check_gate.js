// Assertions for the nightly's data gate (tools/data_gate.js): each kind of nonsense is caught, and a normal night, the
// offseason and a new season are not. Exits non-zero on failure. Needs git (the last commit is "what is published").
//   node tools/test/check_gate.js
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..');
const G = require('../data_gate.js');
let n = 0, fails = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } };

const last = G.commit('HEAD'), CFG = JSON.parse(String(last.read('config/league.json'))), R = CFG.rawFolder;
/** What is published, with some files changed: {path: new text, or null = gone}. */
const night = (files, cfg) => {
  const all = Object.assign({}, files, cfg ? { 'config/league.json': JSON.stringify(cfg) } : {});
  return {
    list: (d) => [...new Set(last.list(d).concat(Object.keys(all).filter((f) => f === d || f.startsWith(d + '/'))))].filter((f) => all[f] !== null),
    read: (f) => (f in all ? (all[f] === null ? null : Buffer.from(all[f])) : last.read(f)),
  };
};
const load = (f) => { const w = {}; w.window = w; vm.runInNewContext(String(last.read(f)), w); return JSON.parse(JSON.stringify(w.DP)); };
const text = (DP) => 'window.DP=window.DP||{};\n' + Object.keys(DP).map((k) => 'DP.' + k + '=' + JSON.stringify(DP[k]) + ';\n').join('');
const league = (change, files, cfg) => { const D = load('data/league.js'); change(D); return G.check(night(Object.assign({ 'data/league.js': text(D) }, files), cfg), last); };
const says = (bad, re) => bad.some((b) => re.test(b.msg)), list = (bad) => JSON.stringify(bad.map((b) => b.file + ': ' + b.msg).slice(0, 5));
const core = (bad) => bad.length > 0 && bad.every((b) => b.group === G.CORE);
// the tests below are about a night in the season, whatever the day they run on
const D0 = load('data/league.js'), W = D0.meta.weeks, mid = W[Math.min(12, W.length - 1)].start;
// (run on a summer build, the limits that only hold in the season are left out)
const builtIn = D0.meta.built.slice(0, 10) >= W[0].lock.slice(0, 10) && D0.meta.built.slice(0, 10) <= W[W.length - 1].end;
const inSeason = (D) => { D.meta.built = mid + 'T10:20'; };

// ---- normal nights
ok(G.check(night({}), last).length === 0, 'the published files against themselves: nothing');
let b = league((D) => { inSeason(D); D.players[0].sal += 1e6; D.players.filter((p) => p.gm).slice(0, 4).forEach((p) => { p.gm = null; }); });
ok(b.length === 0, 'a few drops and a new salary: nothing (' + list(b) + ')');

// ---- nonsense from a source
b = league((D) => { inSeason(D); D.players.forEach((p) => { p.gm = null; }); });
ok(core(b) && says(b, /only 0 players on teams/), 'empty rosters (' + list(b) + ')');
b = league((D) => { inSeason(D); D.players = D.players.filter((p, i) => i % 2); });
ok(core(b) && says(b, /^players: /) && says(b, /^players on teams: /), 'half the players missing (' + list(b) + ')');
const T0 = D0.meta.gms[0];
b = league((D) => { inSeason(D); D.players.forEach((p) => { if (p.gm === T0.code) p.gm = null; }); });
ok(core(b) && says(b, /no players at all on/), 'one team with 0 players (' + list(b) + ')');
b = league((D) => { inSeason(D); let k = 0; D.players.forEach((p) => { if (p.gm === T0.code && ++k > 10) p.gm = null; }); });
ok(core(b) && b.length === 1 && b[0].msg.startsWith(T0.name + '\'s players: 10, '), 'one team down to 10 players (' + list(b) + ')');
if (D0.players.filter((p) => p.ytd).length > 200) {
  b = league((D) => { inSeason(D); D.players.forEach((p) => { if (p.ytd) p.ytd = p.ytd.map(() => 0); }); });
  ok(core(b) && says(b, /season goals: 0/) && says(b, /season goalie wins: 0/), 'every stat zero (' + list(b) + ')');
  b = league((D) => { inSeason(D); let k = 0; D.players.forEach((p) => { if (p.ytd && ++k > 100) delete p.ytd; }); });
  ok(core(b) && says(b, /players with stats this season: 100,/), 'a report cut off at 100 rows, as on November 19, 2026 (' + list(b) + ')');
  b = league((D) => { inSeason(D); D.players.forEach((p) => { if (p.ytd && p.pos !== 'G') p.ytd[7] = 0; }); });
  ok(core(b) && b.length === 1 && says(b, /season hits: 0/), 'one category zero (' + list(b) + ')');
}
b = league((D) => { inSeason(D); D.players.forEach((p) => { p.sal = 0; }); });
ok(core(b) && says(b, /no salaries/), 'every salary zero');
b = league((D) => { inSeason(D); D.players.forEach((p) => { p.sal *= 100; }); });
ok(core(b) && says(b, /average salary of/), 'salaries in cents (' + list(b) + ')');
if (builtIn && (D0.league.standings || []).length) {
  b = league((D) => { inSeason(D); D.league.standings = []; });
  ok(core(b) && says(b, /teams in the standings: 0, /), 'no standings (' + list(b) + ')');
}
if ((D0.league.hist || []).length > 2) {
  b = league((D) => { inSeason(D); D.league.hist = []; });
  ok(core(b) && says(b, /finished weeks: 0/), 'the finished weeks gone (' + list(b) + ')');
}
b = league((D) => { inSeason(D); D.nhl.sched = {}; });
ok(core(b) && says(b, /NHL schedules for 0 teams/), 'no NHL schedule');
b = league((D) => { inSeason(D); D.league.picks = {}; delete D.players[5].n; delete D.meta.gms; });
ok(core(b) && says(b, /another shape/), 'a build in another shape (' + list(b) + ')');

// ---- files that can't be used: a missing number, half a file, a file gone
const L = String(last.read('data/league.js')), files = (x) => G.check(night(x), last);
b = files({ 'data/league.js': L.replace(/"sal":[\d.]+/, '"sal":NaN') });
ok(core(b) && b[0].hard && says(b, /isn't one at \w[\w.\[\]]*\.sal/), 'NaN in league.js, with where it is (' + list(b) + ')');
b = files({ 'data/league.js': L.slice(0, L.length / 2) });
ok(core(b) && b[0].hard && says(b, /can't be read/), 'half of league.js (' + list(b) + ')');
b = files({ 'data/league.js': null });
ok(core(b) && says(b, /is gone/), 'league.js gone');
b = files({ 'data/league.js': '' });
ok(core(b) && says(b, /can't be read \(nothing in it\)/), 'league.js empty');
const snap = R + '/fantrax/snapshot.json';
if (last.read(snap)) {
  b = files({ [snap]: String(last.read(snap)).slice(0, 5000) });
  ok(core(b) && says(b, /can't be read/), 'half a Fantrax snapshot: the core (' + list(b) + ')');
  b = files({ [snap]: String(last.read(snap)).replace(/"sal": ?[\d.]+/, '"sal": NaN') });
  ok(core(b), 'NaN in the Fantrax snapshot');
}
const week = last.list('data/weeks')[0];
if (week) { b = files({ [week]: 'window.DP={};DP.weekDetail={1:{' }); ok(core(b), 'a week\'s file that doesn\'t parse'); }
b = files({ 'data/cal/league.ics': 'BEGIN:VCALENDAR\r\n' });
ok(core(b) && says(b, /whole calendar/), 'half a calendar');

// ---- an extra goes back alone
const extra = (f, change) => { const D = load(f); change(D); return G.check(night({ [f]: text(D) }), last); };
const cut = (o, k) => { const x = {}; Object.keys(o).slice(0, k).forEach((i) => { x[i] = o[i]; }); return x; };
[['data/mp.js', (D) => { D.mp.sk = cut(D.mp.sk, 50); }, /MoneyPuck/, () => len(D('data/mp.js').mp.sk) > 100],
  ['data/edge.js', (D) => { D.edge.sk = {}; }, /EDGE/, () => len(D('data/edge.js').edge.sk) > 1],
  ['data/nhlteams.js', (D) => { delete D.nhlteams.t.ANA; delete D.nhlteams.t.BOS; }, /NHL standings/, () => builtIn],
  ['data/streaks.js', (D) => { D.streaks.sk = {}; }, /game logs/, () => len(D('data/streaks.js').streaks.sk) > 1],
  ['data/radar.js', (D) => { D.radar.p = cut(D.radar.p, 40); }, /Prospect Radar/, () => true],
  ['data/values.js', (D) => { Object.values(D.values.p).forEach((p) => { p.v[p.v.length - 1] = null; }); }, /Market Movers/, () => true],
].forEach(([f, change, group, when]) => {
  if (!last.read(f) || !when()) return;
  b = extra(f, change);
  ok(b.length > 0 && b.every((x) => group.test(x.group)), f + ' broken: only its own group (' + list(b) + ')');
});
function D(f) { return load(f); }
function len(o) { return Object.keys(o || {}).length; }
b = files({ 'data/mp.js': 'window.DP=window.DP||{};DP.mp={"sk":{' });
ok(b.length === 1 && /MoneyPuck/.test(b[0].group) && b[0].hard, 'shot quality that doesn\'t parse: only it');
ok(files({ 'data/wjclog.js': text({ wjcLog: { season: 1, now: { s: {}, g: {} }, days: [] } }), [R + '/wjc/' + mid + '.json']: '{"s":{},"g":{}}' }).length === 0, 'the World Juniors log before the first game: fine');
b = files({ 'data/wjclog.js': 'window.DP=window.DP||{};DP.wjcLog={"now":{', [R + '/wjc/' + mid + '.json']: '{"s":{' });
ok(b.length === 2 && b.every((x) => x.group === 'World Juniors nights'), 'half a World Juniors log: only it (' + list(b) + ')');
if (builtIn && last.list('data/gl').length > 5) {
  const gone = {}; last.list('data/gl').forEach((f, i) => { if (i % 2) gone[f] = 'window.DP=window.DP||{};DP.gl=DP.gl||{};DP.gl.X={"p":{}};'; });
  b = files(gone);
  ok(b.length === 1 && b[0].group === 'game logs' && says(b, /game lines/), 'half the game logs empty (' + list(b) + ')');
}

// ---- nights that look odd and are right
// the summer: expired contracts gone from the rosters, no lineups, no injury list, no line changes, the draft board starts over
const next = (p) => p.ct === 'MNR' || (p.c && p.c.y && typeof p.c.y[1] === 'number');
const summerFiles = () => {
  const f = {}, set = (name, change) => { if (last.read(name)) { const X = load(name); change(X); f[name] = text(X); } };
  set('data/research.js', (X) => { X.research.injuries.items = []; });
  set('data/depthlog.js', (X) => { X.depthLog.events = []; });
  set('data/draft.js', (X) => { X.draft.rows = X.draft.rows.slice(0, 32); });
  set('data/nhlmoves.js', (X) => { X.nhlmoves.players = Math.round(X.nhlmoves.players * 0.6); X.nhlmoves.ev = []; });
  set('data/sim.js', (X) => { X.simPre.alt = []; });
  return f;
};
b = league((X) => { X.meta.built = Number(String(X.meta.season).slice(0, 4)) + 1 + '-07-05T10:20'; X.players.forEach((p) => { if (!next(p)) p.gm = null; delete p.fs; delete p.inj; }); X.league.standings.forEach((r) => { r.W = r.L = r.T = 0; }); }, summerFiles());
ok(b.length === 0, 'the summer: expired contracts, no injuries, a new draft board (' + list(b) + ')');
b = league((X) => { X.meta.built = W[0].lock.slice(0, 10) + 'T03:00'; X.league.standings.forEach((r) => { r.W = r.L = r.T = 0; }); X.league.fantrax = Object.assign({}, X.league.fantrax, { id: 'renewed' }); });
ok(b.length === 0, 'a renewed league with its own id: standings start over (' + list(b) + ')');
// a new season: another raw folder, no games, no weeks played, new standings
const y0 = Number(CFG.season.slice(0, 4)) + 1, label = y0 + '-' + String(y0 + 1).slice(2);
b = league((X) => {
  Object.assign(X.meta, { season: label, seasonId: y0 * 10000 + y0 + 1, built: y0 + '-08-20T10:20' });
  X.players.forEach((p) => { delete p.ytd; delete p.fs; delete p.av; if (!next(p)) p.gm = null; });
  Object.assign(X.league, { standings: [], moves: [], hist: [], score: null, trades: X.league.trades.slice(0, 3) });
}, Object.assign(summerFiles(), { ['raw/' + label + '/fantrax/snapshot.json']: '{}', 'data/streaks.js': 'window.DP=window.DP||{};DP.streaks={"sk":{},"gk":{}};', 'data/nhlteams.js': 'window.DP=window.DP||{};DP.nhlteams={"season":"x","t":{}};' }),
Object.assign({}, CFG, { season: label, rawFolder: 'raw/' + label }));
ok(b.length === 0, 'a new season\'s first build (' + list(b) + ')');
b = league((X) => { Object.assign(X.meta, { seasonId: y0 * 10000 + y0 + 1 }); X.players.forEach((p) => { p.gm = null; }); });
ok(says(b, /only 0 players on teams/), '... but never one without rosters');
// a broken build that got published anyway (as on December 16, 2026) doesn't stand in the way of the repair
{
  const X = load('data/league.js'); X.players.forEach((p) => { p.gm = null; }); X.league.moves = [].concat(X.league.moves, X.league.moves, X.league.moves);
  const blank = text(X), was = { list: last.list, read: (f) => (f === 'data/league.js' ? Buffer.from(blank) : last.read(f)) };
  ok(G.check(night({}), was).length === 0, 'the good build after a published blank one passes');
}

// ---- the injury and line lists, before the build
const DEP = 'tools/research/depth.json', INJ = 'tools/research/injuries.json', dep = JSON.parse(String(last.read(DEP))), inj = JSON.parse(String(last.read(INJ)));
const inputs = (x, day) => G.check(night(x), last, { inputs: true, today: day || mid });
ok(inputs({}).length === 0, 'inputs: nothing new, nothing said');
b = inputs({ [DEP]: JSON.stringify(Object.assign({}, dep, { teams: cut(dep.teams, 15) })) });
ok(b.some((x) => x.file === DEP && /NHL teams with lines: 15, 32/.test(x.msg)) || !builtIn, 'inputs: lines for 15 of 32 teams (' + list(b) + ')');
if (builtIn && inj.items.length >= 20) {
  b = inputs({ [INJ]: JSON.stringify(Object.assign({}, inj, { items: [] })) });
  ok(b.length === 1 && b[0].file === INJ, 'inputs: an empty injury list in the season (' + list(b) + ')');
}
ok(inputs({ [INJ]: JSON.stringify(Object.assign({}, inj, { items: [] })) }, y0 + '-07-05').length === 0, 'inputs: an empty injury list in July is fine');
ok(inputs({ [INJ]: '{"items": [' })[0].hard, 'inputs: a list that doesn\'t parse');

// ---- the whole run in a scratch copy: what goes back, what stays, and the exit codes
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-gate-')), at = (f) => path.join(tmp, f);
const sh = (cmd, args, env) => cp.spawnSync(cmd, args, { cwd: tmp, encoding: 'utf8', env: Object.assign({}, process.env, { DP_ALLOW_SHRINK: '' }, env) });
try {
  const put = (f, t) => { fs.mkdirSync(path.dirname(at(f)), { recursive: true }); fs.writeFileSync(at(f), t); };
  ['data', 'config/league.json', DEP, INJ, R + '/fantrax', R + '/gamelog'].forEach((d) => last.list(d).forEach((f) => put(f, last.read(f))));
  put('tools/data_gate.js', fs.readFileSync(path.join(ROOT, 'tools', 'data_gate.js')));
  put('.gitignore', 'tools/cache/\n');
  sh('git', ['init', '-q']); sh('git', ['add', '-A']);
  sh('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'published']);
  const gate = (a, env) => sh('node', ['tools/data_gate.js'].concat(a), env), dirty = () => sh('git', ['status', '--porcelain', '-uall']).stdout.trim().split('\n').filter(Boolean).map((l) => l.trim().split(/\s+/).pop()).sort();
  let r = gate(['--publish']);
  ok(r.status === 0 && dirty().length === 0 && gate(['--report']).status === 0, 'run: a normal night is published, and the report is green (' + r.stdout + r.stderr + ')');
  // an extra broken, the core fine
  put('data/mp.js', 'window.DP={'); put('data/qc.js', 'window.DP=window.DP||{};DP.qc={"at":"now"};');
  r = gate([]);
  ok(r.status === 1 && dirty().length === 2, 'run: without --publish it only says so (exit ' + r.status + ')');
  r = gate(['--publish']);
  ok(r.status === 0 && dirty().join() === 'data/qc.js', 'run: the broken extra goes back, the rest stays to be published (' + dirty() + ')');
  r = gate(['--report']);
  ok(r.status === 1 && /::error title=Data gate::Last good shot quality \(MoneyPuck\) kept, the rest published/.test(r.stdout), 'run: ... and the run fails at the end, with why (' + r.stdout + ')');
  fs.rmSync(at('tools/cache'), { recursive: true, force: true });
  // the core broken: everything goes back, new files too
  const half = load('data/league.js'); half.players = half.players.filter((p, i) => i % 2);
  put('data/league.js', text(half)); put(R + '/fantrax/snapshot.json', '{}'); put('data/weeks/w99.js', 'window.DP=window.DP||{};DP.weekDetail={};');
  r = gate(['--publish']);
  ok(r.status === 0 && dirty().length === 0, 'run: half the players gone: everything back as published, nothing to commit (' + dirty() + ' ' + r.stderr + ')');
  r = gate(['--report']);
  ok(r.status === 1 && /Nothing published tonight/.test(r.stdout), 'run: ... and the run fails (' + r.stdout.slice(0, 200) + ')');
  fs.rmSync(at('tools/cache'), { recursive: true, force: true });
  // "Publish anyway": a real drop goes through, NaN never does
  put('data/league.js', text(half));
  r = gate(['--publish'], { DP_ALLOW_SHRINK: '1' });
  ok(r.status === 0 && dirty().join() === 'data/league.js' && gate(['--report']).status === 0 && /Let through/.test(r.stdout), 'run: publish anyway lets fewer players through (' + dirty() + ')');
  put('data/league.js', L.replace(/"sal":[\d.]+/, '"sal":NaN'));
  r = gate(['--publish'], { DP_ALLOW_SHRINK: '1' });
  ok(dirty().length === 0 && gate(['--report']).status === 1, 'run: ... but not NaN');
  fs.rmSync(at('tools/cache'), { recursive: true, force: true });
  put(INJ, '{"items": ['); put('data/qc.js', 'window.DP=window.DP||{};DP.qc={"at":"now"};');
  r = gate(['--inputs']);
  ok(r.status === 0 && dirty().join() === 'data/qc.js' && /the build went on with the last good list/.test(gate(['--report']).stdout), 'run: a broken injury list goes back before the build (' + dirty() + ')');
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }

console.log((n - fails) + '/' + n + ' data gate checks passed');
process.exit(fails ? 1 : 0);
