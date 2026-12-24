// What would the checks NOT notice? Plants one small believable bug at a time in assets/js/engine.js,
// assets/js/auction-core.js or the auction server (a < for a <=, a + for a -, a dropped term, the next season's index, two
// arguments swapped, a test removed, ...), runs the node checks that reach that line and lists the bugs that every check let
// through.
// Works on a copy in the temp folder: the tracked files are never touched, whatever happens. By hand, not in all.js:
//   node tools/test/mutate.js engine --n=100                   100 bugs, spread over the functions in FOCUS below
//   node tools/test/mutate.js auction --n=100 --seed=2         other ones
//   node tools/test/mutate.js server --n=50 --port=28800       tools/auction-server/server.js; alerts: its alerts.js. Minutes
//                 per bug that gets through (whole servers are started, killed and restarted): a hundred ports from --port
//   node tools/test/mutate.js engine --fn='^E\.(deadCap|teamCap)$' --n=0      every bug it can think of in these functions
//   node tools/test/mutate.js engine --retry=FILE              only the survivors listed in an earlier run's results file
//   --out=FILE    one JSON line per bug, written as it goes (default: <temp folder>/mutate-<name>.jsonl); a run that was cut
//                 short goes on where it stopped when started again with the same --out
//   --mins=N      stop after N minutes (exit code 3 while there is more to do)      --load=N   waits while the machine is busier than
//                 that, three minutes at most, then stops too
//   --list        only shows the bugs it would plant        --checks=a,b    only these checks (server, alerts: in this order)
//   --only=FILE   the bugs in a saved --list, with the lines that aren't worth a try taken out by hand
// A survivor is one of three: no visible difference (equivalent), a detail not worth a check, or a hole. For a hole: write
// an assertion that passes on the real code and fails on the bug, then --retry. Takes 5-30 s per bug (survivors longest).
// Uses the JavaScript parser that comes with node (hence the restart with --expose-internals); nothing to install.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), vm = require('vm');
if (!process.execArgv.includes('--expose-internals')) process.exit(cp.spawnSync(process.execPath, ['--expose-internals', __filename].concat(process.argv.slice(2)), { stdio: 'inherit' }).status);
const acorn = require('internal/deps/acorn/acorn/dist/acorn');
const ROOT = path.join(__dirname, '..', '..'), arg = process.argv.slice(2), opt = (n, d) => { const a = arg.find((x) => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : d; };

// [check, arguments, only when the others let it through]
const T = {
  engine: { file: 'assets/js/engine.js', checks: [['check_scoreboard'], ['check_weekly'], ['check_draft'], ['check_trade'], ['check_proj'], ['check_season']],
    FOCUS: /^(E\.(resignOptions|optionValue|costPath|nextDecision|auctionValue|leagueSpace|htd\w+|tradeOf|tradeCount|seasonEnd|seasonOver|tradesClosed|nextOnly|tradeL|auctionPrice|auctionOff|gradYear|revalue|graduation|remGP|bands\w*|bandTerm|ageJune30|capY|dpwY|now|lockTime|weekLocked|lockWeek|nowWeek|opponent|actual|setLineupIds|rosterLimit|roomMoves|spots|lineup\w*|teamWeek|catVec|matchupProbs|flipProbs|injuredOut|injWeek|injGroup|games|weekOpts|expectedStandings|teamCats|applyMoves|weeksFor|openFrom|remFrac|seasonCatWins|baseWins|gain|quickGain|windowStrength|offCap|irBack|capWithIR|cap\w+|teamCap|penaltiesOf|deadCap\w*|drop\w+|cmpKeys|extPrices|dvWith|slotDist|pickValue|expSlot|pickOverall|picksOf|pickKey|pickByKey|assetValue|tradeValue|baseSim|openSim|po[A-Z]\w+|weekGames|champion|winNowWeights|contention|useValue|tradeUse|valueGap|simSeason|gamesFrom|restWeek|curRatios|liveNow|liveOdds|liveScore|weekVec|catResults|offGuess|history|catStrength|partnerFit|catContrib|simWeek|shoDraw|shoGain|signsAt|setSeason|projectYears|dayIndex|dataDay)|buildSchedule|prepPlayer|prepInjuries|injGames|injLam|addSkater|addGoalie|binomPmf|convolve|ratios|shoCount|shoOf|shoOdds|gRates|computeValues|valueYears|goalieOn|calibrateAuction|sgStart)\b/ },
  auction: { file: 'assets/js/auction-core.js', checks: [['check_auction_core'], ['check_auction_random', ['--secs', '6']], ['check_auction_server', [], 1]], 
    FOCUS: /^(A\.(cleanSettings|asleep|wakeAt|sleepAt|addAwake|awakeBetween|create|callCt|callsOpen|callPrice|stepAt|nextBid|term|htdTeam|payFor|season|seasonRoom|futureOver|futureShort|room|capFor|myMax|available|openBy|canNominate|canTurn|queue|tick|nextDue|apply|syncPreview|view|fromView|results|entries|entryDiff|wrap)|sleepOn|nextFlip|cleanPlayer|cleanCap|recap|clean\w*|call(Of|Now|As|Bad|sOver)|capMove|setCall|settleCalls|over|\w+Of\w*|leftOf|capInfo|noG|cpMaxes|sameMax|touch|sealGroup|setMax|bump|cands|assign\w*|bidLog|resolve\w*|startAuction|nextTurn|idleTurn|pause|armTurn|backSecs|setLeft|closeLot|tidyQueues|fromQueue|runQueues|giveTok|dryBoard|refill|open|bidCheck|nomCheck|newMax|doBid|doNominate|act:.*|syncHq|ownPart|ownBudget)$/ },
  // (servers: the checks start them as programs of their own. The first check is the one most bugs belong to)
  server: { file: 'tools/auction-server/server.js', servers: 1, checks: [['check_auction_security', [], 0], ['check_auction_server', [], 1], ['check_auction_crash', [], 2], ['check_auction_days', [], 3], ['check_auction_testnight', [], 4], ['check_auction_alerts', [], 5]],
    // not here: the calendar file, the words for people, what is printed at the start
    FOCUS: /^(?!(datesIcs|send|howLong|MIME|stamp|teamsPublic|MAIL_FROM|SITE_URL|VAPID_SUBJECT|NO_ALERTS|PUSH_HOSTS|arg|flag|VERSION|GET \/api\/dates\.ics)$)/ },
  alerts: { file: 'tools/auction-server/alerts.js', servers: 1, wrap: 'make', checks: [['check_auction_alerts', [], 0], ['check_auction_days', [], 1]], FOCUS: /./ }
}[arg[0]];
if (!T) { console.log('node tools/test/mutate.js engine|auction|server|alerts [--n=100] [--seed=1] [--fn=REGEX] [--retry=FILE] [--out=FILE] [--checks=a,b] [--port=N] [--list]'); process.exit(2); }
if (opt('checks')) { const w = opt('checks').split(','); T.checks = T.checks.filter((c) => w.includes(c[0])); if (T.servers) T.checks.forEach((c) => { c[2] = w.indexOf(c[0]); }); }
const SRC = fs.readFileSync(path.join(ROOT, T.file), 'utf8'), lineAt = []; { let l = 1; for (let i = 0; i <= SRC.length; i++) { lineAt[i] = l; if (SRC[i] === '\n') l++; } }

// ---------------------------------------------------------------- every small bug it can think of
function sites() {
  const out = [], tx = (n) => SRC.slice(n.start, n.end), add = (n, a, b, r, kind, fn) => { if (SRC.slice(a, b) !== r) out.push({ a, b, r, kind, fn, line: lineAt[a] }); };
  const texty = (n) => n && ((n.type === 'Literal' && typeof n.value === 'string') || n.type === 'TemplateLiteral' || (n.type === 'BinaryExpression' && n.operator === '+' && (texty(n.left) || texty(n.right))) ||
    (n.type === 'ConditionalExpression' && (texty(n.consequent) || texty(n.alternate))) || (n.type === 'LogicalExpression' && texty(n.right)));
  const opAt = (n) => SRC.indexOf(n.operator, n.left.end), IDX = /^(y|wi|k|i|j|d|w|n|s|yr|term|c|t|r|round)$/;
  const FLIP = { '<': '<=', '<=': '<', '>': '>=', '>=': '>', '===': '!==', '!==': '===', '==': '!=', '!=': '==', '+': '-', '-': '+', '*': '/', '/': '*', '&&': '||', '||': '&&', '%': '*' };
  const name = (n) => n.type === 'Identifier' ? n.name : n.type === 'MemberExpression' && !n.computed ? name(n.object) + '.' + n.property.name : '?';
  (function walk(n, fn, up) {
    if (!n || typeof n.type !== 'string') return;
    let f = fn;
    if (fn === '') {   // the outermost named function gives the name
      if (n.type === 'FunctionDeclaration') f = n.id.name;
      else if (n.type === 'AssignmentExpression' && n.left.type === 'MemberExpression') f = name(n.left);
      else if (n.type === 'VariableDeclarator' && n.init && (T.servers || /Function|Object|Array/.test(n.init.type))) f = n.id.name || '';
    }
    if (T.servers && fn === '' && f === '' && up && (up.type === 'Program' || (T.wrap && up.type === 'BlockStatement')) && !/Declaration$/.test(n.type)) f = 'line ' + lineAt[n.start];   // the server's own top-level lines: timers, what it does at the start
    if (T.wrap && f === T.wrap) f = '';                                                             // one function around the whole file: the ones in it
    if (T.servers && n.type === 'Property' && n.key.type === 'Literal' && /^(GET|POST) /.test(n.key.value)) f = n.key.value;   // each of the server's calls is a function of its own
    if (n.type === 'SwitchCase' && n.test && n.test.type === 'Literal' && !/:/.test(fn)) f = fn + ':' + n.test.value;   // a long switch: each case is a function of its own
    if (n.type === 'BinaryExpression' && n.operator === '+' && texty(n)) return;   // a sentence for people: other checks read those
    if (n.type === 'BinaryExpression' || n.type === 'LogicalExpression') {
      const o = opAt(n), str = texty(n) || texty(n.left) || texty(n.right);
      if (FLIP[n.operator] && !(n.operator === '+' && str)) add(n, o, o + n.operator.length, FLIP[n.operator], 'flip ' + n.operator, f);
      if (/^(&&|\|\||\+|-|\*)$/.test(n.operator) && !(n.operator === '+' && str)) {
        add(n, n.start, n.end, '(' + SRC.slice(n.start, o).replace(/\s+$/, '') + ')', 'drop right of ' + n.operator, f);
        if (n.operator === '&&' || n.operator === '||') add(n, n.start, n.end, '(' + SRC.slice(o + n.operator.length, n.end).trim() + ')', 'drop left of ' + n.operator, f);
      }
    }
    if (n.type === 'Literal' && typeof n.value === 'number' && !(up && up.type === 'Property' && up.key === n)) {
      add(n, n.start, n.end, Number.isInteger(n.value) ? String(n.value + 1) : String(+(n.value * 1.25).toPrecision(6)), 'constant', f);
      if (Number.isInteger(n.value) && n.value > 0) add(n, n.start, n.end, String(n.value - 1), 'constant', f);
    }
    if (n.type === 'Literal' && typeof n.value === 'boolean') add(n, n.start, n.end, String(!n.value), 'true/false', f);
    if (n.type === 'MemberExpression' && n.computed && n.property.type === 'Identifier' && IDX.test(n.property.name) && !(up && up.type === 'AssignmentExpression' && up.left === n)) add(n, n.property.start, n.property.end, n.property.name + ' + 1', 'next index', f);
    if (n.type === 'IfStatement') { add(n, n.test.start, n.test.end, 'false', 'if never', f); add(n, n.test.start, n.test.end, 'true', 'if always', f); }
    if (n.type === 'ConditionalExpression') { add(n, n.test.start, n.test.end, 'false', '? never', f); add(n, n.test.start, n.test.end, 'true', '? always', f); }
    if (n.type === 'CallExpression' && n.arguments.length >= 2) for (let i = 0; i + 1 < n.arguments.length; i++) {
      const x = n.arguments[i], y = n.arguments[i + 1];
      if (!/Function/.test(x.type + y.type) && !(x.type === 'Identifier' && x.name === 'S') && !(x.type === 'Literal' && y.type === 'Literal') && !/^Math\.(min|max)$/.test(name(n.callee))) add(n, x.start, y.end, tx(y) + SRC.slice(x.end, y.start) + tx(x), 'swap arguments', f);
    }
    if (n.type === 'MemberExpression' && !n.computed && n.object.type === 'Identifier' && n.object.name === 'Math') {
      const m = { min: 'max', max: 'min', floor: 'ceil', ceil: 'floor', round: 'floor' }[n.property.name]; if (m) add(n, n.property.start, n.property.end, m, 'Math.' + n.property.name, f);
    }
    if (n.type === 'UnaryExpression' && n.operator === '!') add(n, n.start, n.end, '!' + tx(n), 'drop !', f);
    if (n.type === 'AssignmentExpression' && /^[+-]=$/.test(n.operator) && !texty(n.right)) { const o = opAt(n); add(n, o, o + 2, n.operator === '+=' ? '-=' : '+=', 'flip ' + n.operator, f); }
    if (n.type === 'ExpressionStatement' && fn !== '' && (/Assignment|Call|Update/.test(n.expression.type) || n.expression.operator === 'delete')) add(n, n.start, n.end, ';', 'drop statement', f);
    if (n.type === 'ReturnStatement' && n.argument && fn !== '' && up && up.type === 'BlockStatement' && up.body.length > 1 && /^(true|false|null|0)$/.test(tx(n.argument))) add(n, n.start, n.end, ';', 'drop return', f);
    for (const k of Object.keys(n)) { const v = n[k]; if (k === 'start' || k === 'end') continue; if (Array.isArray(v)) v.forEach((x) => walk(x, f, n)); else if (v && typeof v.type === 'string') walk(v, f, n); }
  })(acorn.parse(SRC, { ecmaVersion: 'latest' }), '', null);
  const seen = new Set();
  return out.filter((m) => { const k = m.a + '|' + m.b + '|' + m.r; if (!m.fn || seen.has(k)) return false; seen.add(k); return true; });
}
const valid = (m) => { try { new vm.Script(apply(m)); return true; } catch (e) { return false; } };
const apply = (m) => SRC.slice(0, m.a) + m.r + SRC.slice(m.b);
const show = (m) => { const s = lastNl(m.a), e = SRC.indexOf('\n', m.b), old = SRC.slice(m.a, m.b).replace(/\s+/g, ' '), c = SRC.slice(Math.max(s, m.a - 50), m.a).replace(/\s+/g, ' '), z = SRC.slice(m.b, Math.min(e < 0 ? SRC.length : e, m.b + 40)); return c + '[' + (old.length > 90 ? old.slice(0, 87) + '...' : old) + ' => ' + (m.r.length > 90 ? m.r.slice(0, 87).replace(/\s+/g, ' ') + '...' : m.r) + ']' + z; };
const said = (m) => T.file.split('/').pop() + ':' + m.line + ' ' + m.fn + ' (' + m.kind + ') ' + show(m).replace(/\n/g, ' ');
function lastNl(i) { return SRC.lastIndexOf('\n', i - 1) + 1; }

// ---------------------------------------------------------------- a copy of what the checks read, and one run of one check
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-mutate-')), FILE = path.join(DIR, T.file);
function setUp() {
  fs.writeFileSync(path.join(DIR, 'first.js'), "const l = console.log; console.log = (...a) => { l(...a); if (/^FAIL/.test(String(a[0]))) process.exit(1); };\n");   // stop at the first failed line
  fs.mkdirSync(path.join(DIR, 'tmp'));
  const site = T.checks.some((c) => c[0] === 'check_auction_server');   // (the server hands out no link that leads out of its folder)
  for (const f of fs.readdirSync(ROOT)) {
    if (f === '.git' || f === 'node_modules') continue;
    if (f === 'assets' || f === 'tools' || (site && (f === 'data' || f === 'index.html'))) fs.cpSync(path.join(ROOT, f), path.join(DIR, f), { recursive: true }); else fs.symlinkSync(path.join(ROOT, f), path.join(DIR, f));
  }
}
function run(c, limit, env) {
  const t0 = Date.now(), first = !env && (T.servers || c[0] !== 'check_auction_server');
  // (a check that starts servers gets a folder for their files and a process group, so that none is left running when it stops at its first failed line)
  const r = cp.spawnSync(process.execPath, ['--max-old-space-size=2000'].concat(first ? ['-r', path.join(DIR, 'first.js')] : [], path.join(DIR, 'tools', 'test', c[0] + '.js'), c[1] || []), { cwd: DIR, encoding: 'utf8', timeout: limit, killSignal: 'SIGKILL', maxBuffer: 1 << 28, detached: !!T.servers,
    env: Object.assign({}, process.env, T.servers ? { TMPDIR: path.join(DIR, 'tmp'), NODE_PATH: '' } : {}, opt('port') ? { PORT: opt('port'), DAYS_PORT: opt('port') } : {}, env || {}) });
  if (T.servers) { try { process.kill(-r.pid, 'SIGKILL'); } catch (e) { /* all gone */ } for (const x of fs.readdirSync(path.join(DIR, 'tmp'))) try { fs.rmSync(path.join(DIR, 'tmp', x), { recursive: true, force: true }); } catch (e) { /* with the rest, at the end */ } }
  const txt = (r.stdout || '') + (r.stderr || ''), f = /^FAIL.*$/m.exec(txt) || /^.*Error: .*$/m.exec(txt);
  return { ok: r.status === 0, ms: Date.now() - t0, why: r.status === 0 ? '' : r.error && r.error.code === 'ETIMEDOUT' ? 'did not finish' : (f ? f[0] : 'exit ' + r.status + ' ' + txt.slice(-150)).slice(0, 220) };
}
// which parts of the file each check runs (node's own coverage): a bug in a line no check runs needs no try
function reach(c) {
  const d = fs.mkdtempSync(path.join(DIR, 'cov-')), r = run(c, 600e3, { NODE_V8_COVERAGE: d });
  if (!r.ok) throw new Error(c[0] + ' fails without any change: ' + r.why);
  const hit = new Uint8Array(SRC.length + 1);
  for (const f of fs.readdirSync(d)) for (const s of JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')).result) {
    if (!s.url.endsWith(T.file)) continue;
    const own = new Uint8Array(SRC.length + 1);
    s.functions.forEach((x) => x.ranges.forEach((g) => own.fill(g.count ? 1 : 0, g.startOffset, g.endOffset)));   // outer ranges come first
    for (let i = 0; i < own.length; i++) if (own[i]) hit[i] = 1;
  }
  return { hit, ms: r.ms };
}

(function main() {
  const all = sites(), OUT = opt('out', path.join(os.tmpdir(), 'mutate-' + arg[0] + '.jsonl')), key = (m) => m.fn + '|' + m.kind + '|' + m.r + '|' + SRC.slice(Math.max(0, m.a - 60), m.b + 30);
  let pick;
  if (opt('retry')) { const w = new Set(fs.readFileSync(opt('retry'), 'utf8').split('\n').filter(Boolean).map((x) => JSON.parse(x)).filter((x) => !x.killed).map((x) => x.key)); pick = all.filter((m) => w.has(key(m))); console.log(pick.length + ' of ' + w.size + ' survivors still apply'); }
  else if (opt('only')) { const w = new Set(fs.readFileSync(opt('only'), 'utf8').split('\n').filter(Boolean)); pick = all.filter((m) => w.has(said(m))); console.log(pick.length + ' of ' + w.size + ' lines still apply'); }
  else {
    const re = opt('fn') ? new RegExp(opt('fn')) : T.FOCUS, pool = all.filter((m) => re.test(m.fn)), n = +opt('n', 100);
    let s = +opt('seed', 1) * 7919; const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    // one from each function in turn, so the long ones don't take over
    const by = {}; pool.forEach((m) => (by[m.fn] = by[m.fn] || []).push([rnd(), m])); const L = Object.values(by).map((x) => x.sort((a, b) => a[0] - b[0]).map((y) => y[1])); L.sort(() => rnd() - 0.5);
    pick = []; for (let i = 0; (n ? pick.length < n : true) && L.some((x) => i < x.length); i++) for (const x of L) if (i < x.length && (!n || pick.length < n) && valid(x[i])) pick.push(x[i]);
    console.log(all.length + ' possible bugs in ' + T.file + ', ' + pool.length + ' in the functions asked for, ' + pick.length + ' to try');
  }
  if (arg.includes('--list')) { pick.sort((a, b) => a.a - b.a).forEach((m) => console.log(said(m))); return; }
  const done = new Map(); if (fs.existsSync(OUT) && (!opt('retry') || path.resolve(OUT) !== path.resolve(opt('retry')))) fs.readFileSync(OUT, 'utf8').split('\n').filter(Boolean).forEach((x) => { const r = JSON.parse(x); done.set(r.key, r); });
  setUp();
  // (what each check reaches is kept beside the results: a run that goes on where it stopped needn't measure it again)
  const RF = OUT + '.reach', sig = require('crypto').createHash('sha1').update(SRC + T.checks.map((c) => fs.readFileSync(path.join(__dirname, c[0] + '.js'), 'utf8')).join()).digest('hex');
  let kept = {}; try { const j = JSON.parse(fs.readFileSync(RF, 'utf8')); if (j.sig === sig) kept = j.c; } catch (e) { /* first run */ }
  const R = T.checks.map((c) => {
    let r = kept[c[0]]; if (!r) { const q = reach(c), z = []; let on = 0; q.hit.forEach((x, i) => { if (x !== on) { z.push(i); on = x; } }); r = kept[c[0]] = { ms: q.ms, z }; }
    const hit = new Uint8Array(SRC.length + 1); for (let i = 0; i < r.z.length; i += 2) hit.fill(1, r.z[i], r.z[i + 1]);
    console.log('  ' + c[0] + ': ' + (r.ms / 1000).toFixed(1) + ' s'); return { c, ms: r.ms, hit };
  }).sort((a, b) => (a.c[2] || 0) - (b.c[2] || 0) || a.ms - b.ms);
  fs.writeFileSync(RF, JSON.stringify({ sig, c: kept }));
  let killed = 0, none = 0, left = [], cut = 0; const t0 = Date.now(), MINS = +opt('mins', 0), LOAD = +opt('load', 0);
  const busy = () => { for (let i = 0; LOAD && os.loadavg()[0] > LOAD; i++) { if (i > 36) return true; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000); } return false; };
  pick.forEach((m, i) => {
    const k = key(m); let r = done.get(k);
    if (!r && (cut || (MINS && Date.now() - t0 > MINS * 60e3) || busy())) { cut++; return; }
    if (!r) {
      r = { fn: m.fn, line: m.line, kind: m.kind, show: show(m), key: k, killed: '', why: '', reach: [] };
      let on = R.filter((x) => x.hit[m.a] || x.hit[m.b - 1]); r.reach = on.map((x) => x.c[0]);
      if (T.servers) on = R;   // (a server that was killed doesn't say what it ran)
      if (on.length) { fs.writeFileSync(FILE, apply(m)); const most = (x) => Math.max(60e3, x.ms * (T.servers ? 3 : 6)); for (const x of on) { let q = run(x.c, most(x)); if (!q.ok && (x.c[2] || T.servers)) q = run(x.c, most(x)); if (!q.ok) { r.killed = x.c[0]; r.why = q.why; break; } } }
      fs.appendFileSync(OUT, JSON.stringify(r) + '\n');
    }
    if (r.killed) killed++; else { left.push(r); if (!r.reach.length) none++; }
    if (!r.killed && !done.has(k)) console.log('SURVIVED ' + T.file.split('/').pop() + ':' + r.line + ' ' + r.fn + ' (' + r.kind + (r.reach.length ? '' : ', never run') + ') ' + r.show);
    if ((i + 1) % 25 === 0 && !MINS) console.log('-- ' + (i + 1) + ' of ' + pick.length + ', ' + killed + ' caught, ' + Math.round((Date.now() - t0) / 60e3) + ' min');
  });
  if (cut) { console.log(cut + ' still to try: start it again with the same --out'); process.exitCode = 3; return; }
  console.log(killed + ' of ' + pick.length + ' bugs caught (' + (100 * killed / (pick.length || 1)).toFixed(0) + '%); ' + left.length + ' got through, ' + none + ' of them in code no check runs. ' + OUT);
})();
process.on('exit', () => { try { fs.rmSync(DIR, { recursive: true, force: true }); } catch (e) { /* the temp folder is cleaned by the system */ } });
