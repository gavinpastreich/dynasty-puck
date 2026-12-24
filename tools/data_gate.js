// The nightly's last check before it commits and publishes: tonight's files against the ones the site has now (HEAD).
// A source that answers with nonsense (empty rosters, half the players, all zeros) builds without an error, so it has
// to be caught here. The limits are wide on purpose: a normal night is nowhere near them (docs/BUILD_NOTES.md "The data
// gate" has the numbers from every nightly on file), and a broken limit means the last good files stay.
//
//   node tools/data_gate.js             check only: prints what it finds, exit 1 when a limit is broken
//   node tools/data_gate.js --publish   the nightly, before the commit: puts the last good files back where a limit is
//                                       broken, and keeps a note for --report
//   node tools/data_gate.js --inputs    the nightly, after the Daily Faceoff read and before the build: only its two files
//   node tools/data_gate.js --report    the nightly's last step: exit 1 (the run fails, GitHub emails) if anything was held back
//   node tools/data_gate.js --replay 60 the last 60 data commits, each against the one before (needs git history)
//
// What goes back: a broken extra (shot quality, game logs, prospect radar ...) goes back alone and the rest is
// published; anything wrong with the core (players, rosters, stats, schedule, weeks) or the files behind it puts
// everything back, so the site stays on the last good day whole.
// DP_ALLOW_SHRINK=1 (the nightly's "Publish anyway" box) lets smaller numbers through, for a change that is real. It
// never lets through a file that can't be read or one with a missing number (NaN).
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const NOTE = path.join(ROOT, 'tools', 'cache', 'data_gate.json');   // what was held back in this run (not committed)
const git = (args, opt) => {
  const r = cp.spawnSync('git', args, Object.assign({ cwd: ROOT, maxBuffer: 1 << 30 }, opt));
  if (r.error || r.status !== 0) throw new Error('git ' + args.slice(0, 3).join(' ') + ': ' + (r.error ? r.error.message : String(r.stderr).trim()));
  return r.stdout;
};

// ---- the two sides: the files on disk, or a commit's
function disk() {
  const walk = (d) => (fs.existsSync(path.join(ROOT, d)) ? fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }) : [])
    .reduce((a, e) => a.concat(e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]), []);
  return { list: (d) => (fs.existsSync(path.join(ROOT, d)) && fs.statSync(path.join(ROOT, d)).isFile() ? [d] : walk(d)), read: (f) => (fs.existsSync(path.join(ROOT, f)) ? fs.readFileSync(path.join(ROOT, f)) : null) };
}
function commit(rev) {
  const files = {}, got = {};
  String(git(['ls-tree', '-r', '-z', rev, '--', 'data', 'raw', 'tools/research', 'config'])).split('\0').filter(Boolean)
    .forEach((l) => { const m = l.match(/^\S+ blob (\S+)\t(.*)$/); if (m) files[m[2]] = m[1]; });
  return {
    id: files,
    list: (d) => Object.keys(files).filter((f) => f === d || f.startsWith(d + '/')),
    read: (f) => (files[f] ? got[f] || (got[f] = git(['cat-file', 'blob', files[f]])) : null),
  };
}

// ---- reading
/** A data file (window.DP = ...) run on its own: {DP keys it sets}. Throws when it doesn't parse. */
function dataFile(txt) {
  const w = {}; w.window = w;
  vm.runInNewContext(String(txt), w, { timeout: 20000 });
  if (!w.DP || !Object.keys(w.DP).length) throw new Error('nothing in it');
  return w.DP;
}
/** The path of the first number that isn't one (NaN, Infinity), else null. */
function badNumber(v, at) {
  if (typeof v === 'number') return Number.isFinite(v) ? null : at;
  if (!v || typeof v !== 'object') return null;
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) { const b = badNumber(v[i], at + '[' + i + ']'); if (b) return b; } return null; }
  for (const k of Object.keys(v)) { const b = badNumber(v[k], at + '.' + k); if (b) return b; }
  return null;
}
const len = (x) => (Array.isArray(x) ? x.length : x && typeof x === 'object' ? Object.keys(x).length : 0);
const sum = (a) => a.reduce((s, x) => s + (Number.isFinite(x) ? x : 0), 0);

// ---- what is measured. Each row: [what it is, tonight's number, the least share of the last one it may be, only while the
// fantasy season is on]. Rows are compared by name, only within one season, and only when the last number is big enough
// to say something (FLOOR), or when nothing at all is left of it.
const FLOOR = 20;
const SUMMER = 0.4;   // outside the fantasy season an extra's limits are this share of themselves (rosters turn over)
const YTD = ['games', 'defense points', 'goals', 'assists', 'penalty minutes', 'shots', 'special-teams points', 'hits', 'blocks', 'takeaways'];
/** Is the fantasy season on: from the first lineup lock to the last week's end, at the build's own time. */
function inSeason(meta) {
  const w = (meta && meta.weeks) || [], day = String(meta.built).slice(0, 10), lock = w.length && w[0].lock;
  return !!lock && day >= lock.slice(0, 10) && day <= w[w.length - 1].end;
}
function core(DP) {
  const P = DP.players, M = DP.meta, L = DP.league, on = inSeason(M), own = P.filter((p) => p.gm), rows = [];
  const add = (what, n, least) => rows.push([what, n, least]);
  const sk = P.filter((p) => p.pos !== 'G'), g = P.filter((p) => p.pos === 'G');
  add('players', P.length, 0.7);
  add('players on teams', own.length, on ? 0.8 : 0.4);
  M.gms.forEach((t) => add(t.name + '\'s players', own.filter((p) => p.gm === t.code).length, on ? 0.5 : 0.05));
  add('salaries ($M)', sum(own.map((p) => (p.sal || 0) / 1e6)), on ? 0.6 : 0.2);
  if (on) add('players in a starting spot', own.filter((p) => p.fs === 'A').length, 0.5);
  add('players with an NHL id', P.filter((p) => p.nhl).length, 0.7);
  // season totals only grow, but a build may count a night less than the one before (its stats not in yet). A full night
  // is about 600 player games: a small part of the season from the third week on, a big one before that
  const tot = (a, i) => sum(a.map((p) => (p.ytd || [])[i])), grown = tot(sk, 0) > 5000 ? 0.85 : 0.6;
  add('players with stats this season', P.filter((p) => p.ytd).length, Math.min(0.8, grown));
  YTD.forEach((c, i) => add('season ' + c, tot(sk, i), grown));
  add('season goalie games', tot(g, 0), grown);
  add('season goalie wins', tot(g, 1), grown);
  add('last season\'s games', sum(P.map((p) => (p.s25 || [])[0])), 0.9);
  add('career NHL games', sum(P.map((p) => p.cgp)), 0.8);
  add('availability', sum(P.map((p) => p.av)), 0.6);
  const left = sum(sk.map((p) => (p.p26 || [])[0]));   // games still to come: runs out by itself at the season's end
  if (left > 8 * sk.length) { add('projected games', left, 0.6); add('projected goals', sum(sk.map((p) => (p.p26 || [])[2])), 0.5); }
  add('weeks on the schedule', M.weeks.length, 0.8);
  add('weeks with a lineup lock', M.weeks.filter((w) => w.lock).length, 0.8);
  add('matchups on the schedule', len(M.h2h), 0.8);
  add('NHL games on the schedule', sum(Object.values((DP.nhl || {}).sched || {}).map(len)), 0.8);
  if (on) {
    add('teams in the standings', len(L.standings), 0.9);
    add('category results in the standings', sum((L.standings || []).map((r) => r.W + r.L + r.T)), 0.95);
  }
  add('draft picks', len(L.picks), 0.4);
  add('trades', len(L.trades), 0.8);
  add('roster moves', len(L.moves), 0.5);
  add('finished weeks', len(L.hist), 0.9);
  add('shots in the finished weeks', sum((L.hist || []).map((w) => sum(Object.values(w.teams || {}).map((t) => t.SOG)))), 0.9);
  return rows;
}
/** The least there has to be whatever the last build had (also in a new season). */
function coreLeast(DP) {
  const own = DP.players.filter((p) => p.gm), bad = [];
  if (own.length < 100) bad.push('only ' + own.length + ' players on teams');   // FX.MIN_ROSTERED
  const none = DP.meta.gms.filter((t) => !own.some((p) => p.gm === t.code)).map((t) => t.name);
  if (none.length) bad.push('no players at all on ' + none.join(', '));
  const pay = sum(own.map((p) => p.sal)) / (own.length || 1);
  if (!own.some((p) => p.sal > 0)) bad.push('no salaries');
  else if (pay > 15e6) bad.push('an average salary of $' + Math.round(pay / 1e6) + 'M');
  if (len(DP.meta.gms) < 2 || !len(DP.meta.weeks)) bad.push('no teams or no weeks');
  if (inSeason(DP.meta) && len((DP.nhl || {}).sched) < 30) bad.push('NHL schedules for ' + len((DP.nhl || {}).sched) + ' teams');
  return bad;
}
const extras = {   // DP key -> its rows
  research: (x) => [['NHL teams with lines', len((x.depth || {}).teams), 0.85], ['injury listings', len((x.injuries || {}).items), 0.3, true]],
  careerOld: (x) => [['players with older seasons', len(x), 0.7]],
  prospects: (x) => Object.keys(x).filter((k) => /^draft\d/.test(k)).map((k) => ['draft class ' + k.slice(5), len(x[k]), 0.7]).concat([['draft boards', sum(Object.values(x.boards || {}).map((b) => len(b.players))), 0.5]]),
  aging: (x) => [['aging curve players', x.players, 0.7]],
  comps: (x) => [['players with comps', len(x.by), 0.7]],
  mp: (x) => [['skaters', len(x.sk), 0.7], ['goalies', len(x.gk), 0.6]],
  mpl: (x) => [['lines and pairs with ' + x.min + ' minutes', len(x.u), 0.85]],
  edge: (x) => [['skaters', len(x.sk), 0.7], ['goalies', len(x.gk), 0.6]],
  nhlmoves: (x) => [['NHL teams', x.teams, 0.9], ['NHL players', x.players, 0.6]],
  nhlteams: (x) => [['NHL teams', len(x.t), 0.95], ['games', sum(Object.values(x.t || {}).map((t) => t.gp)), 0.95], ['goals', sum(Object.values(x.t || {}).map((t) => t.gf)), 0.95]],
  depthLog: (x) => [['line changes', len(x.events), 0.3, true]],
  draft: (x) => [['prospects', len(x.rows), 0.5, true]],
  radar: (x) => [['prospects', len(x.p), 0.7]],
  values: (x) => [['players', len(x.p), 0.7], ['teams', len(x.teams), 0.9],
    ['players valued tonight', Object.values(x.p || {}).filter((p) => Number.isFinite((p.v || [])[(p.v || []).length - 1])).length, 0.6]],
  simPre: (x) => [['teams', len(x.res), 0.9, true], ['odds', (x.res || []).filter((r) => [r.W, r.po, r.champ].every(Number.isFinite)).length, 0.9, true]],
  streaks: (x) => [['skaters', len(x.sk), 0.8], ['goalies', len(x.gk), 0.7]],
  seasons: (x) => [['past seasons', len(x), 0.9]],
  wjcLog: (x) => [['players with games', len(x.now.s) + len(x.now.g), 0.8], ['game days', len(x.days), 0.9]],
  gl: (x) => [['game lines', sum(Object.values(x).map((t) => sum(Object.values(t.p || {}).map(len)))), 0.95]],
};
const inputRows = {
  'tools/research/depth.json': (x) => [['NHL teams with lines', len(x.teams), 0.85], ['players in the lines', sum(Object.values(x.teams || {}).map((t) => sum(['f1', 'f2', 'f3', 'f4', 'd1', 'd2', 'd3'].map((k) => len(t[k]))))), 0.7]],
  'tools/research/injuries.json': (x) => [['injury listings', len(x.items), 0.3, true]],
};

// ---- the groups that go back together: [name, its paths], in this season's raw folder R. Everything else = the core.
const groups = (R) => [
  ['shot quality (MoneyPuck)', ['data/mp.js', R + '/moneypuck']],
  ['how lines have done (MoneyPuck)', ['data/mplines.js']],
  ['skating and shot speed (NHL EDGE)', ['data/edge.js']],
  ['NHL roster moves', ['data/nhlmoves.js', R + '/rosters']],
  ['game logs', ['data/gl', 'data/streaks.js', R + '/gamelog']],
  ['NHL standings', ['data/nhlteams.js', R + '/teamshots']],
  ['line changes', ['data/depthlog.js', R + '/depth']],
  ['starting goalies', [R + '/startgoalies']],
  ['draft tracker', ['data/draft.js', R + '/draft']],
  ['Prospect Radar', ['data/radar.js', R + '/prospects']],
  ['Market Movers', ['data/values.js', R + '/values']],
  ['season simulation', ['data/sim.js']],
  ['source check', ['data/qc.js']],
  ['aging curves', ['data/aging.js', 'raw/nhl-history']],
  ['comps', ['data/comps.js']],
  ['World Juniors nights', ['data/wjclog.js', R + '/wjc']],
  ['past seasons', ['data/seasons.js', 'data/seasons', 'raw/seasons']],
];
const CORE = 'players, rosters and stats';
/** Every path the nightly commits (refresh-data.yml "Commit if data changed"). */
const published = (R) => ['data', 'raw/nhl-history', 'raw/seasons', 'tools/research/injuries.json', 'tools/research/depth.json', 'tools/build_report.txt']
  .concat(['fantrax', 'weekly', 'prospects', 'draft', 'values', 'depth', 'avail', 'rosters', 'gamelog', 'cor', 'startgoalies', 'wjc', 'moneypuck', 'teamshots'].map((d) => R + '/' + d));

/** Compares two sides (each {list, read}) -> [{group, file, msg, hard}]; hard = never let through. */
function check(now, last, opt) {
  opt = opt || {};
  const cfg = JSON.parse(String(now.read('config/league.json') || '{}')), R = cfg.rawFolder || 'raw/2026-27', G = groups(R), bad = [], seen = [];
  const groupOf = (f) => { const g = G.find((x) => x[1].some((p) => f === p || f.startsWith(p + '/'))); return g ? g[0] : CORE; };
  const say = (f, msg, hard) => bad.push({ group: groupOf(f), file: f, msg, hard: !!hard });
  const same = (f) => (now.id && last.id ? now.id[f] === last.id[f] : (() => { const a = now.read(f), b = last.read(f); return !!a && !!b && a.equals(b); })());
  const parse = (side, f) => { const t = side.read(f); return t === null ? null : f.endsWith('.js') ? dataFile(t) : JSON.parse(String(t)); };
  const compare = (f, a, b) => {
    const was = {}; (b || []).forEach((r) => { was[r[0]] = r[1]; });
    a.forEach(([what, n, least, seasonOnly]) => {
      if (typeof n !== 'number' || !Number.isFinite(n)) { say(f, what + ' can\'t be counted', true); return; }
      const m = seasonOnly && !on ? undefined : was[what];
      if (opt.track && m >= FLOOR) opt.track(what, n / m, least, f);
      if (m >= FLOOR || (m > 1 && n === 0)) { if (n < (f === LEAGUE || on ? least : least * SUMMER) * m) say(f, what + ': ' + +n.toFixed(1) + ', ' + +m.toFixed(1) + ' last time'); }
    });
  };
  const LEAGUE = 'data/league.js', paths = published(R);
  const files = (opt.inputs ? [] : [...new Set([].concat(...paths.map((p) => now.list(p).concat(last.list(p)))))]);
  const loaded = {}, seasonOf = (DP) => ((DP || {}).meta || {}).seasonId;
  let on = false;
  const L0 = (() => { try { return parse(last, LEAGUE); } catch (e) { return null; } })();
  if (opt.inputs) {   // before the build: the season is the last build's
    on = !!L0 && inSeason(L0.meta) && inSeason(Object.assign({}, L0.meta, { built: opt.today || new Date().toISOString() }));
    Object.keys(inputRows).forEach((f) => {
      if (same(f)) return;
      let x, y = null;
      try { x = parse(now, f); if (!x) throw new Error('missing'); } catch (e) { say(f, 'can\'t be read (' + e.message + ')', true); return; }
      try { y = parse(last, f); } catch (e) { /* nothing to compare with */ }
      try { compare(f, inputRows[f](x), y && inputRows[f](y)); } catch (e) { say(f, 'has another shape (' + e.message + ')', true); }
    });
    return bad;
  }
  // 1. every file the nightly would publish can be read, holds no NaN, and none has gone missing
  const L1 = (() => { try { return parse(now, LEAGUE); } catch (e) { return null; } })() || L0;   // (unreadable: said below)
  // counts are compared within a season only, and never with a published build that is itself broken (a repair has to pass)
  const sound = (DP) => { try { return !!DP && !coreLeast(DP).length; } catch (e) { return false; } };
  const sameSeason = sound(L0) && seasonOf(L1) === seasonOf(L0);
  files.forEach((f) => {
    const t = now.read(f);
    if (t === null) {
      if (f === LEAGUE || (sameSeason && /^data\/[^/]+$/.test(f))) say(f, 'is gone', true);
      return;
    }
    if (same(f)) return;   // as published last time: nothing new to check (and nothing better to put back)
    seen.push(f);
    if (/\.js$/.test(f) || /\.json$/.test(f)) {
      let x;
      try { x = parse(now, f); } catch (e) { say(f, 'can\'t be read (' + String(e.message).split('\n')[0] + ')', true); return; }
      const b = badNumber(x, '');
      if (b) say(f, 'holds a number that isn\'t one at ' + b.replace(/^\./, ''), true);
      if (/\.js$/.test(f)) loaded[f] = x;
    } else if (/\.ics$/.test(f) && !/^BEGIN:VCALENDAR[\s\S]*END:VCALENDAR\s*$/.test(String(t))) say(f, 'isn\'t a whole calendar', true);
  });
  // 2. the core: absolute minimums, then against the last build of the same season
  if (!L1) { say(LEAGUE, 'no players at all', true); return bad; }
  try {
    on = inSeason(L1.meta);
    if (loaded[LEAGUE]) {
      coreLeast(L1).forEach((m) => say(LEAGUE, m, true));
      let was = null;
      // (another Fantrax league id is a renewed league: its rosters and standings start over)
      const id = (D) => ((D.league || {}).fantrax || {}).id;
      try { was = sameSeason && (!id(L0) || !id(L1) || id(L0) === id(L1)) ? core(L0) : null; } catch (e) { /* an older build in another shape: nothing to compare with */ }
      compare(LEAGUE, core(L1), was);
    }
  } catch (e) { say(LEAGUE, 'has another shape (' + e.message + ')', true); }
  // 3. the other data files, by what they hold. The game logs are one file a team: counted together (players change teams)
  const glRows = (side) => sum(side.list('data/gl').map((f) => { try { return extras.gl(dataFile(side.read(f)).gl)[0][1]; } catch (e) { return 0; } }));
  if (sameSeason && seen.some((f) => f.startsWith('data/gl/'))) {
    compare('data/gl', [['game lines', glRows(now), 0.95]], [['game lines', glRows(last), 0.95]]);
  }
  Object.keys(loaded).filter((f) => f !== LEAGUE && !f.startsWith('data/gl/') && !f.startsWith('data/weeks/')).forEach((f) => {
    let was = null;
    try { was = parse(last, f); } catch (e) { /* the last one couldn't be read: anything is better */ }
    Object.keys(loaded[f]).forEach((k) => {
      const rows = extras[k];
      if (!rows) return;
      const x = loaded[f][k], y = was && was[k], s = (z) => String((z || {}).season || (z || {}).year || '');
      try {
        const a = rows(x);
        let b = null;
        try { b = y && sameSeason && s(x) === s(y) ? rows(y) : null; } catch (e) { /* the last one had another shape */ }
        compare(f, a, b);
      } catch (e) { say(f, 'has another shape (' + e.message + ')', true); }
    });
  });
  // 4. no file that was there last night is suddenly a stub (same season). Not the ones that shrink by themselves and are
  // counted above: the simulation (a new week starts without played days), the source check, one team's game logs (they
  // follow a player who moves), injuries, lines, line changes and the build's own report
  if (sameSeason) seen.filter((f) => !/^data\/((sim|qc|research|nhlmoves|depthlog)\.js$|gl\/)|^tools\//.test(f) && !bad.some((b) => b.file === f)).forEach((f) => {
    const a = now.read(f).length, b = (last.read(f) || '').length;
    if (opt.track && b > 4000) opt.track('size of ' + f.replace(/\/[^/]*\d[^/]*$/, '/*'), a / b, 0.4, f);
    if (b > 4000 && a < (on ? 0.4 : 0.1) * b) say(f, 'is ' + Math.round(a / 1000) + ' KB, ' + Math.round(b / 1000) + ' KB last time');
  });
  return bad;
}

module.exports = { check, disk, commit, groups, published, CORE };
if (require.main !== module) return;

// ---- command line
const arg = process.argv.slice(2), has = (a) => arg.includes(a);
const allow = process.env.DP_ALLOW_SHRINK === '1';
const readNote = () => { try { return JSON.parse(fs.readFileSync(NOTE, 'utf8')); } catch (e) { return []; } };

if (has('--report')) {
  const held = readNote();
  if (!held.length) { console.log('Data gate: nothing was held back.'); process.exit(0); }
  held.forEach((h) => console.log('::error title=Data gate::' + h));
  process.exit(1);
}

if (has('--replay')) {
  const n = +arg[arg.indexOf('--replay') + 1] || 40, t0 = Date.now(), least = {};
  const revs = String(git(['log', '--format=%h', '-n', String(n + 1), has('--rev') ? arg[arg.indexOf('--rev') + 1] : 'HEAD', '--', 'data/league.js'])).trim().split('\n');
  let hits = 0, prev = commit(revs[revs.length - 1]);
  for (let i = revs.length - 2; i >= 0; i--) {
    const cur = commit(revs[i]);
    const seen = [], got = check(cur, prev, { track: (what, r, lim, f) => seen.push([f.split('/').slice(0, 2).join('/') + ' ' + what, r, lim]) });
    if (!got.length) seen.forEach(([k, r, lim]) => { if (!least[k] || r < least[k][0]) least[k] = [r, lim, revs[i]]; });   // --limits: how near a night that passed came
    prev = cur;
    const when = String(git(['log', '-1', '--format=%h %cI %s', revs[i]])).trim();
    if (got.length) { hits++; console.log('HELD ' + when); got.slice(0, 12).forEach((b) => console.log('     ' + b.group + ' | ' + b.file + ': ' + b.msg)); if (got.length > 12) console.log('     ... ' + (got.length - 12) + ' more'); } else if (has('-v')) console.log('ok   ' + when);
  }
  console.log((revs.length - 1) + ' data commits, ' + hits + ' held (' + Math.round((Date.now() - t0) / 1000) + ' s)');
  if (has('--limits')) Object.keys(least).sort((a, b) => least[b][1] / least[b][0] - least[a][1] / least[a][0]).forEach((k) => console.log(least[k][0].toFixed(3) + ' of the last one at its lowest (limit ' + least[k][1] + ', ' + least[k][2] + ')  ' + k));
  process.exit(0);
}

const t0 = Date.now(), inputs = has('--inputs'), fix = has('--publish') || inputs;
const last = commit('HEAD');
let bad = check(disk(), last, { inputs });
const passed = allow ? bad.filter((b) => !b.hard) : [];
passed.forEach((b) => console.log('Let through (publish anyway): ' + b.file + ': ' + b.msg));
bad = bad.filter((b) => !passed.includes(b));
const R = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'league.json'), 'utf8')).rawFolder || 'raw/2026-27';
const broken = [...new Set(bad.map((b) => b.group))];
if (!bad.length) console.log('Data gate: ' + (inputs ? 'the injury and line lists are' : 'tonight\'s files are') + ' fine (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s).');
bad.forEach((b) => console.log((fix ? '::warning title=Data gate::' : '') + b.group + ' | ' + b.file + ': ' + b.msg));
if (bad.length && fix) {
  const back = (paths) => {
    const inHead = paths.filter((p) => last.list(p).length);
    if (inHead.length) git(['checkout', 'HEAD', '--'].concat(inHead));
    const there = paths.filter((p) => fs.existsSync(path.join(ROOT, p)));
    if (there.length) git(['clean', '-fdq', '--'].concat(there));   // files the last commit doesn't have
  };
  const all = !inputs && broken.includes(CORE), why = (g) => bad.filter((b) => b.group === g).slice(0, 3).map((b) => b.msg).join('; ');
  let held;
  if (inputs) {
    back(bad.map((b) => b.file));
    held = bad.map((b) => 'Daily Faceoff ' + path.basename(b.file, '.json') + ' not used (' + b.msg + '): the build went on with the last good list.');
  } else if (all) {
    back(published(R));
    held = ['Nothing published tonight, the site stays on its last good data. ' + broken.map((g) => g + ': ' + why(g)).join(' | ')];
  } else {
    groups(R).filter((g) => broken.includes(g[0])).forEach((g) => back(g[1]));
    held = broken.map((g) => 'Last good ' + g + ' kept, the rest published. ' + why(g));
  }
  fs.mkdirSync(path.dirname(NOTE), { recursive: true });
  fs.writeFileSync(NOTE, JSON.stringify(readNote().concat(held)));
  held.forEach((h) => console.log(h));
}
process.exit(bad.length && !fix ? 1 : 0);
