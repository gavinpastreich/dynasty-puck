// Every check with one command, several at once, one line each:
//   node tools/test/all.js                 what the changes since the last push call for (see "for" below)
//   node tools/test/all.js numbers pages auction      whole groups;  "all" = these three
//   node tools/test/all.js check_trade links_check    single checks by name
//   --jobs=3   how much runs at once (default: the processor's cores less one; a check with many browsers counts double)
//   --list     only says what would run (with --port, on which port)
//   --port=20000    the first check's port; each one after it starts 100 further on (a check may use the 99 in between)
//   --retry    a failed check gets a second try, alone, when the rest are done; it counts as failed when that fails too
//   --minutes=N  the whole run ends after N minutes: what still runs is stopped, and that and what never got its turn count as failed, by name
//   --part=1/2      only the first half (every second check), for sharing the work between two machines
//   --status=FILE   also writes "success" or "failure" there (GitHub's runs put it on the commit: no email, unlike a failed run)
//   --browser=webkit    in Safari's engine, or firefox (other_browser.js); "room" = the auction checks that use a browser
// Each check's whole output is kept in a folder named at the end; a failed one's last lines are printed. Exit 1 when one fails.
// Not in any group, by name only: the ones that need Docker (check_auction_container, check_auction_https,
// auction_https_rehearsal, check_auction_setup_script), the full-size auction (auction_soak), and the hidden fantasy app's (group "app").
'use strict';
const { spawn, execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
// a check and everything it started (Windows has no process groups to signal: until 2026-12-26 one that hung there was never stopped)
const killAll = (pid) => { if (process.platform === 'win32') require('child_process').spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', timeout: 20000 }); else try { process.kill(-pid, 'SIGKILL'); } catch (e) { /* gone */ } };
const ROOT = path.join(__dirname, '..', '..'), arg = process.argv.slice(2), opt = (n, d) => { const a = arg.find((x) => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : d; };
// [name, arguments, how much of the machine it takes]
const G = {
  // (one per line here too)
  numbers: [
    'check_names',
    'check_docs',
    'check_trade',
    'check_switches',
    'check_schemes', 'check_badge',
    'check_tradeday',
    'check_season',
    ['check_warm', [], 3],
    'check_weekly',
    'check_proj',
    'check_draft', 'check_draft_core',
    'check_radar',
    'check_deals',
    'check_suitors',
    'check_scoreboard',
    'check_gate',
    'check_why',
    'check_cardpage',
    'check_alerts',
    'check_fantrax.py',
    'check_pbpcor.py',
    'check_avail.py',
    'check_dfo.py',
    'check_depthlog.py',
    'check_nhlmoves.py',
    'check_gamelog.py',
    'check_nhlteams.py',
    'check_advanced.py',
    'check_live.py',
    'check_wjclog.py',
    'check_wjcresults.py',
    'check_sources.py',
    'check_golive.py',
    'check_lastgood.py', 'check_teamnames.py', 'check_draftfile.py', 'check_sheetfeeds.js',
    'check_newseason',
    'check_nightly.py', 'check_auction_invite.py',
    'check_facts.py',
  ],
  // (one per line: helpers add theirs at the same time)
  pages: [...parts('browser_check', 3, 'pages'), ...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => ['flows_check', [String(i)]]),
    ...['--phone', '--desk', '--keys'].map((x) => ['a11y_check', [x]]),
    'ear_check',
    'speed_check',
    ...parts('interact_check', 4, 'buttons'),
    'chat_check',
    'step_check',
    'rooms_check',
    'links_check',
    'foreign_check',
    'agree_check', 'tiles_check',
    ['check_facts.py', ['--pages']],
    'tables_check',
    'tableset_check',
    'menu_check', 'stars_check',
    'dash_check',
    'hub_check',
    'makeroom_check',
    'back_check',
    'summer_check',
    'monkey_check',
    'quick_check', 'cards_check', 'card_picture_check',
    'notes_check', 'deals_check', 'folds_check',
    'advanced_check',
    'mycats_check', 'words_check', 'answers_check', 'tradenext_check',
    'tradepages_check',
    'tradelate_check',
    'trylineup_check',
    'settings_check',
    'yours_check', 'blocked_check',
    'teamcolor_check', 'badge_check',
    'rulewords_check',
    'moved_check', 'joined_check',
    'newlook_check', 'showme_check',
    'look_check',
    'review_check', 'pastseasons_check',
    'switch_check',
    'parts_check', 'firstpage_check', 'moredata_check', 'offline_check',
    'wjcday_check', 'wjcscores_check',
    'draftday_check', 'commish_check', 'print_check',
    'live_fx_check', 'shell_check',
    'days_check',
    'oldphone_check',
    'baddata_check',
  ],
  auction: ['check_auction_core', 'check_auction_random', 'check_auction_mocks', 'check_auction_referee', 'check_auction_server', 'check_auction_alerts', 'check_auction_testnight', 'check_home_pc', 'check_auction_security', 'check_auction_days', 'check_auction_crash', 'check_auction_files',
    ['auction_browser_check', [], 2], 'auction_layout_browser_check', 'auction_ownroom_browser_check', 'auction_onetap_browser_check', 'auction_clock_check', ['auction_speed_check', [], 2], 'auction_network_check', 'auction_rules_browser_check', 'auction_manager_browser_check', 'auction_plan_browser_check', 'auction_guard_browser_check', 'auction_people_browser_check', 'auction_once_browser_check', 'auction_evening_browser_check', 'auction_devices_browser_check', 'auction_big_browser_check', 'auction_turns_browser_check', 'auction_night_browser_check',
    'auction_entry_browser_check', 'auction_trade_browser_check', 'auction_game_browser_check', 'auction_testnight_browser_check', 'auction_steady_browser_check', 'auction_practice_browser_check', 'auction_tour_browser_check', 'auction_tour_admin_browser_check', 'check_auction_roundtrip', 'auction_recap_check', 'auction_words_check', 'auction_novalues_browser_check', ['auction_monkey_check', [], 2]],
  room: [['auction_browser_check', [], 2], 'auction_layout_browser_check', 'auction_ownroom_browser_check', 'auction_onetap_browser_check', 'auction_clock_check', 'auction_manager_browser_check', 'auction_testnight_browser_check', 'auction_network_check', 'auction_rules_browser_check', 'auction_plan_browser_check',
    'auction_guard_browser_check', 'auction_people_browser_check', 'auction_once_browser_check', 'auction_evening_browser_check', 'auction_devices_browser_check', 'auction_big_browser_check', 'auction_turns_browser_check', 'auction_night_browser_check', 'auction_entry_browser_check', 'auction_trade_browser_check', 'auction_game_browser_check', 'auction_steady_browser_check', 'auction_practice_browser_check', 'auction_tour_browser_check', 'auction_tour_admin_browser_check', 'auction_recap_check', 'auction_words_check', 'auction_novalues_browser_check', 'check_auction_security'],
  // the draft room (docs/wip/DRAFT_ROOM.md, "The tests"); draft_drill opens 15 browsers
  draft: ['check_draft_core', 'check_draft_random', 'check_draft_server', 'check_draft_alerts', 'check_draft_days', 'check_draft_home', 'check_draft_deploy', 'draftroom_check', 'draft_trade_check', 'draft_mischief_check', ['draft_network_check', [], 2], ['draft_drill', [], 3]],
  app: ['check_app', 'check_appscore', 'check_server', 'check_shared', 'check_guard', 'check_hardening', 'check_restore', 'check_dm', 'check_watch', 'check_webpush', 'check_maillink', 'check_passkey']
};
// a check that walks a list of pages, in n parts (the check itself knows the pages)
function parts(check, n, what) {
  const m = /: (\[[^\]]*\]);/.exec(fs.readFileSync(path.join(__dirname, check + '.js'), 'utf8')), r = m ? eval(m[1]) : [], out = [];   // eslint-disable-line no-eval
  for (let i = 0; i < n; i++) out.push([check, r.filter((_, j) => j % n === i), 1, what + ', part ' + (i + 1) + ' of ' + n, { SHOTS: path.join(os.tmpdir(), 'dp-shots-' + i) }]);
  return out;
}
const file = (n) => /\.py$/.test(n) ? n : !fs.existsSync(path.join(__dirname, n + '.js')) && fs.existsSync(path.join(__dirname, n + '.py')) ? n + '.py' : n + '.js';
// what a changed file calls for
const FOR = [[/draft-core|draftroom|start-draft-at-home|docker-compose\.draft|Caddyfile\.draft/, ['draft']], [/auction-server\/(server|alerts|home)|webpush|push-sw|app-server\/mail/, ['auction', 'draft']], [/auction/, ['auction']], [/^(tools\/(build_data|value_history|value_why|scoreboard|nhl_api|fantrax_api|pbp_cor|data_gate)|tools\/research\/.*\.py|config\/)/, ['numbers']], [/^assets\/js\/(engine|season|live)/, ['numbers', 'pages']],
  [/^(assets\/|index\.html|sw\.js|data\/)/, ['pages', 'numbers']]];
function changed() {
  const g = (...a) => { try { return execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(Boolean); } catch (e) { return []; } };
  const f = [...new Set([...g('diff', '--name-only', '@{upstream}...HEAD'), ...g('diff', '--name-only', 'HEAD'), ...g('ls-files', '-o', '--exclude-standard')])], want = new Set();
  f.forEach((x) => { const t = /^tools\/test\/([\w.]+)$/.exec(x), hit = FOR.find((y) => y[0].test(x)); if (t && fs.existsSync(path.join(ROOT, x)) && /check|_check|soak|rehearsal/.test(t[1])) want.add(t[1].replace(/\.js$/, '')); else if (hit) hit[1].forEach((y) => want.add(y)); });
  // (the auction's pages are pages too: opened once with the rest)
  if (f.some((x) => /^assets\//.test(x))) want.add('pages');
  const o = ['numbers', 'draft', 'auction', 'pages'], list = o.filter((x) => want.has(x)).concat([...want].filter((x) => !o.includes(x)));   // the quick ones first
  console.log(f.length + ' file' + (f.length === 1 ? '' : 's') + ' changed since the last push: ' + (list.join(', ') || 'nothing to check')); return list;
}
let names = arg.filter((a) => !a.startsWith('--')); if (!names.length) names = changed(); if (names.includes('all')) names = names.filter((x) => x !== 'all').concat('numbers', 'pages', 'auction');
const jobs = [], seen = new Set();
names.forEach((n) => (G[n] || [n]).forEach((j) => {
  const a = Array.isArray(j) ? j : [j], key = a[0] + ' ' + (a[1] || []).join(' '); if (seen.has(key)) return; seen.add(key);
  if (!fs.existsSync(path.join(__dirname, file(a[0])))) { if (G[n]) return; console.error('No check called ' + a[0]); process.exit(2); }   // (a group's check that this branch doesn't have)
  jobs.push({ name: /\.py$/.test(file(a[0])) ? file(a[0]) : a[0], args: a[1] || [], w: a[2] || 1, say: a[3] || a[0].replace(/\.py$/, '') + (a[1] && a[1].length ? ' ' + a[1].join(' ') : ''), env: a[4] || {} });
}));
// (its slowed-down phone is a setting only Chromium has)
if (opt('browser') && opt('browser') !== 'chromium') for (let i = jobs.length - 1; i >= 0; i--) if (jobs[i].name === 'speed_check') { jobs.splice(i, 1); console.log('– speed_check left out: Chromium only'); }
if (opt('part')) { const [i, n] = opt('part').split('/').map(Number); jobs.splice(0, jobs.length, ...jobs.filter((_, k) => k % n === i - 1)); }
const portOf = (i) => +opt('port', 20000) + 100 * i;   // the i-th check started, from 0: the first one gets the port that was asked for
// two runs at once on one machine (two checkouts, two people) never use one port: each check's hundred ports are claimed in a small file
// with this run's number, and a claim whose run is gone counts for nothing. (A check met another run's auction server on its port, December 24.)
const PORTS = path.join(os.tmpdir(), 'dp-ports'), alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
// (and a port something still listens on is passed over: a server left behind by a run that was cut off answered for a check's own, twice)
const taken = (port) => require('child_process').spawnSync(process.execPath, ['-e', "require('net').connect(" + port + ", '127.0.0.1').on('connect', () => process.exit(1)).on('error', () => process.exit(0))"], { timeout: 5000 }).status === 1;
function claim(i) {
  for (; ; i++) {
    const port = portOf(i), block = Math.floor(port / 100), f = path.join(PORTS, String(block));
    if (i <= 400 && taken(port)) { console.log('  (port ' + port + ' is in use by something else: the next hundred)'); continue; }
    try { fs.mkdirSync(PORTS, { recursive: true }); if (fs.existsSync(f) && !alive(+fs.readFileSync(f, 'utf8') || 0)) fs.unlinkSync(f); fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); return { i, port, f }; }
    catch (e) { if (e.code !== 'EEXIST') return { i, port, f: '' }; }   // (a folder that can't be written: as before)
    if (i > 400) return { i, port, f: '' };
  }
}
if (arg.includes('--list')) { jobs.forEach((j, i) => console.log(j.say + (opt('port') ? '  ' + portOf(i) : ''))); process.exit(0); }
if (!jobs.length) process.exit(0);
const MAX = Math.max(1, +opt('jobs', Math.max(1, os.cpus().length - 1))), LOG = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-checks-')), T0 = Date.now();
const env = Object.assign({}, process.env); if (!env.NODE_PATH) { try { env.NODE_PATH = execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim(); } catch (e) { /* playwright from the project, then */ } }
if (opt('browser')) { env.DP_BROWSER = opt('browser'); env.NODE_OPTIONS = ((env.NODE_OPTIONS || '') + ' --require=' + path.join(__dirname, 'other_browser.js')).trim(); }
let again = arg.includes('--retry') ? [] : null, busy = 0, at = 0, bad = 0, notRun = 0, started = 0, live = new Set();
const secs = (t) => Math.round((Date.now() - t) / 1000) + ' s';
// --minutes=30: the whole run ends then, whatever hangs. What is running is stopped, and that and what never got its turn count as failed, by name (on
// GitHub the job itself has a limit too, and one cut off by it says nothing at all: on 2026-12-24 a mark stayed away for 45 minutes)
let over = false; if (+opt('minutes', 0)) setTimeout(() => { over = true; live.forEach((x) => { killAll(x); }); if (!busy) next(); }, +opt('minutes') * 60e3).unref();
function next() {
  if (over && !busy) { const L = jobs.slice(at).concat(again || []); again = null; at = jobs.length; if (L.length) { bad += L.length; console.log('✗ no time left after ' + opt('minutes') + ' minutes: ' + L.map((j) => j.say).join(', ')); } }
  else if (over) return;
  while (at < jobs.length && (!busy || busy + jobs[at].w <= MAX)) run(jobs[at++]);
  if (!busy && again && again.length) return run(Object.assign(again.shift(), { second: true, w: MAX }));
  if (!busy) { if (opt('status')) fs.writeFileSync(opt('status'), bad ? 'failure' : 'success'); console.log((bad ? '❌ ' + bad + ' of ' + jobs.length + ' checks failed' : '✅ ' + (notRun ? (jobs.length - notRun) + ' of ' + jobs.length + ' checks passed, ' + notRun + ' not run on this machine' : 'all ' + jobs.length + ' checks passed')) + ' in ' + secs(T0) + ' (output: ' + LOG + ')'); process.exit(bad ? 1 : 0); }
}
function run(j) {
  busy += j.w; const t = Date.now(), f = path.join(LOG, j.say.replace(/[^\w]+/g, '-').slice(0, 60) + (j.second ? '-second' : '') + '.txt'), out = fs.openSync(f, 'w'), py = /\.py$/.test(j.name), c = claim(started), port = c.port; started = c.i + 1;
  // (its own process group: a check that hangs is stopped with the browsers and servers it started)
  const p = spawn(py ? 'python3' : process.execPath, [path.join(__dirname, file(j.name)), ...j.args], { cwd: ROOT, env: Object.assign({}, env, { PORT: String(port) }, j.env), stdio: ['ignore', out, out], detached: true }); live.add(p.pid);
  let slow = false; const tm = setTimeout(() => { slow = true; killAll(p.pid); }, 10 * 60e3);
  p.on('close', (code) => {
    clearTimeout(tm); live.delete(p.pid); if (c.f) try { fs.unlinkSync(c.f); } catch (e) { /* gone */ } fs.closeSync(out); busy -= j.w; const L = fs.readFileSync(f, 'utf8').trim().split('\n'), last = (L[L.length - 1] || '').replace(/^[✅❌✓✗]\s*/u, '').slice(0, 110);
    if (code === 77) { notRun++; console.log('– ' + j.say + ' (' + secs(t) + ')  ' + last); } else if (code !== 0) {   // (77: this machine can't run it; null: killed, by the ten minutes or for memory)
      const later = again && !j.second && !over; if (later) again.push(j); else bad++; console.log((later ? '↻ ' : '✗ ') + j.say + ' (' + secs(t) + ')' + (later ? ' failed, a second try at the end' : '') + (slow ? ' stopped after 10 minutes' : over && code === null ? ' stopped: the run\'s ' + opt('minutes') + ' minutes are over' : '')); const w = L.filter((x) => /✗|FAIL|Error|❌/.test(x)); (w.length ? w : L).slice(-8).forEach((x) => console.log('    ' + x.slice(0, 260))); } else console.log('✓ ' + j.say + ' (' + secs(t) + (j.second ? ', second try' : '') + ')  ' + last);
    next();
  });
}
['SIGINT', 'SIGTERM'].forEach((s) => process.on(s, () => { live.forEach((x) => { killAll(x); }); process.exit(130); }));
next();
