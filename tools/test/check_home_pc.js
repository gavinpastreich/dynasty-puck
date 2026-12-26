#!/usr/bin/env node
/* The program for somebody's own computer (tools/auction-server/home.js) as that person uses it, on the system it runs on: a home folder with a space
   and an accent in its name, on Windows the start files in a console window of their own (a double click), a real Ctrl+C, the window closed, the plug
   pulled in the middle of bids, a file held by another program (a virus scanner, OneDrive), the copy, another computer that goes on with it. After each
   of them every bid that was confirmed is there. GitHub runs it on a real Windows and a real Mac (.github/workflows/home-checks.yml); on Linux it goes
   the Mac's way. The address is a stand-in, as in check_draft_home.js; nothing goes to the internet.
   Usage: node tools/test/check_home_pc.js (about two minutes; PORT= for the first of ten ports) */
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process'), os = require('os'), http = require('http');
const WIN = process.platform === 'win32', ROOT = path.join(__dirname, '..', '..'), SRV = path.join(ROOT, 'tools', 'auction-server'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-homepc-')), PORT = +process.env.PORT || 9660;
const YEAR = 1 + parseInt(JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'league.json'), 'utf8')).season, 10);
let pass = 0, fail = 0; const kids = [];
const ok = (c, m, more) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m + (more === undefined ? '' : '  → ' + (typeof more === 'string' ? more : JSON.stringify(more)).slice(0, 1500))); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < ms;) { let x; try { x = await f(); } catch (e) { x = null; } if (x) return x; await sleep(100); } return null; };
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return ''; } }, gone = (pid) => { try { process.kill(pid, 0); return false; } catch (e) { return e.code === 'ESRCH'; } };
const kill = (pid, how) => { if (WIN) cp.spawnSync('taskkill', ['/PID', String(pid), '/T'].concat(how === 'close' ? [] : ['/F']), { stdio: 'ignore', timeout: 20000 }); else try { process.kill(pid, how === 'close' ? 'SIGHUP' : 'SIGKILL'); } catch (e) { /* gone */ } };

// ---- the address: a front on this computer, and the outside world the program looks for
const F = [PORT + 2, PORT + 3], to = { [F[0]]: PORT, [F[1]]: PORT + 1 }, OUT = PORT + 4, NAME = 'https://dynasty-auction.tail1234.ts.net';
const front = (a) => http.createServer((q, r) => { const o = http.request({ host: '127.0.0.1', port: to[a], path: q.url, method: q.method, headers: Object.assign({}, q.headers, { 'x-forwarded-for': '203.0.113.7' }) }, (x) => { r.writeHead(x.statusCode, x.headers); x.pipe(r); }); o.on('error', () => { r.writeHead(502); r.end(); }); q.pipe(o); }).listen(a, '127.0.0.1');
const hook = path.join(TMP, 'hook.js'); fs.writeFileSync(hook, 'const f = globalThis.fetch; globalThis.fetch = (u, o) => { u = String(u); if (u.startsWith("' + NAME + ':8443")) u = u.replace("' + NAME + ':8443", "http://127.0.0.1:' + F[1] + '"); else if (u.startsWith("' + NAME + '")) u = u.replace("' + NAME + '", "http://127.0.0.1:' + F[0] + '"); else if (!/^http:..127\\.0\\.0\\.1:/.test(u)) return Promise.reject(new Error("no internet in this check: " + u)); return f(u, o); };');

// ---- two people's computers: a home folder each, and the folder for the copies
const pc = (n) => { const d = path.join(TMP, ['', 'Zoë Smith', 'the other one'][n]); fs.mkdirSync(d, { recursive: true }); return d; }, dir = (n, room) => path.join(pc(n), 'DynastyPuck', (room || 'auction') + '-' + YEAR), cloud = path.join(TMP, 'auction copy');
const env = (n) => Object.assign({}, process.env, { HOME: pc(n), USERPROFILE: pc(n), NODE_OPTIONS: '--require "' + hook.replace(/\\/g, '/') + '"' }), QUICK = ['--check-outside', '127.0.0.1:' + OUT, '--every-ms', '1000', '--copy-ms', '500', '--tick-ms', '200'];
let nth = 0; const WINDOWS = [];
// a window with the program in it. On Windows a console of its own, as a double click opens one (file: a .bat, started as it is); elsewhere a process group of its own, as a terminal gives it one
function open(n, args, file) {
  const log = path.join(TMP, 'window-' + (++nth) + '.txt'), w = { log, out: () => read(log) };
  if (WIN) {
    const run = path.join(TMP, 'run-' + nth + '.cmd'), what = file ? 'call "' + path.join(SRV, file) + '" <nul' : '"' + process.execPath + '" "' + path.join(SRV, 'home.js') + '" ' + args.concat(QUICK).map((x) => /[\s:]/.test(x) ? '"' + x + '"' : x).join(' ');
    fs.writeFileSync(run, '@chcp 65001 >nul\r\n@' + what + ' > "' + log + '" 2>&1\r\n'); cp.spawnSync('cmd.exe', ['/d', '/s', '/c', 'start "dp" /min cmd /d /c "' + run + '"'], { env: env(n), stdio: 'ignore', windowsVerbatimArguments: true, timeout: 20000 });
  } else { const fd = fs.openSync(log, 'w'), p = cp.spawn(process.execPath, [path.join(SRV, 'home.js')].concat(args, QUICK), { env: env(n), stdio: ['ignore', fd, fd], detached: true }); w.pid = p.pid; kids.push(-p.pid); }
  WINDOWS.push(w); return w;
}
const server = (n, room) => +(/ (\d+)@/.exec(read(path.join(dir(n, room), 'alive'))) || [])[1] || 0, ready = (w) => until(() => /Ctrl\+C stops it/.test(w.out()) && w.out(), 45000);
const parent = (pid) => +(cp.spawnSync('powershell', ['-NoProfile', '-Command', '(Get-CimInstance Win32_Process -Filter "ProcessId=' + pid + '").ParentProcessId'], { encoding: 'utf8' }).stdout || '').trim() || 0;
// Ctrl+C in that window: Windows tells every program of the console, a terminal the whole group
async function ctrlC(n, w, room) {
  const s = server(n, room), h = WIN ? parent(s) : w.pid;
  if (WIN) { const r = cp.spawnSync('powershell', ['-NoProfile', '-Command', "$k = Add-Type -Name K -Namespace W -PassThru -MemberDefinition '[DllImport(\"kernel32.dll\")] public static extern bool FreeConsole(); [DllImport(\"kernel32.dll\")] public static extern bool AttachConsole(uint p); [DllImport(\"kernel32.dll\")] public static extern bool SetConsoleCtrlHandler(IntPtr h, bool a); [DllImport(\"kernel32.dll\")] public static extern bool GenerateConsoleCtrlEvent(uint e, uint g);'; [void]$k::FreeConsole(); if (-not $k::AttachConsole(" + h + ")) { exit 7 }; [void]$k::SetConsoleCtrlHandler([IntPtr]::Zero, $true); [void]$k::GenerateConsoleCtrlEvent(0, 0); Start-Sleep -Milliseconds 300; exit 0"], { encoding: 'utf8', timeout: 60000 }); if (r.status) console.log('  (Ctrl+C: ' + r.status + ' ' + String(r.stderr).slice(0, 300) + ')'); } else process.kill(-h, 'SIGINT');
  return !!await until(() => gone(h) && gone(s), 15000);
}
// the plug: all of that window's programs at one moment
async function plug(n, w, room) { const s = server(n, room), h = WIN ? parent(s) : w.pid; if (WIN) kill(h); else { kill(s); kill(h); } return !!await until(() => gone(h) && gone(s), 15000); }

// ---- the auction in it
const T = ['AA', 'BB', 'CC', 'DD'], doc = { id: 'au', settings: { name: 'Summer auction', openSecs: 86400, extSecs: 3600, nomPerTeam: 3, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } }, teams: T.map((t) => ({ t, name: 'Team ' + t, abbr: t, budget: 9000, spots: 15 })), pool: Array.from({ length: 60 }, (_, i) => ({ id: 'p' + i, n: 'Player ' + i, pos: 'C', nhl: 'TOR', age: 25, v: 300 })) };
const call = async (method, url, tok, b) => { const r = await fetch('http://127.0.0.1:' + F[0] + url, { method, headers: Object.assign({}, tok ? { Authorization: 'Bearer ' + tok } : {}, b ? { 'Content-Type': 'application/json' } : {}), body: b ? JSON.stringify(b) : undefined, signal: AbortSignal.timeout(8000) }); return r.json(); };
const tok = {}, sure = {}; let cm = '', n = 0;   // sure: the highest bid that was confirmed, by player
const act = (t, a) => call('POST', '/api/act', t === 'cm' ? cm : tok[t], { a }).catch((e) => ({ ok: false, err: 'no answer: ' + e.message })), view = async () => (await call('GET', '/api/state', cm)).view;
// bids, one after the other, until told to stop: each confirmed one is written down
async function bidOn(stop) { const L = (await view()).lots; let yes = 0, no = 0; for (let k = 0; !stop.now; k++) { const l = L[k % L.length], t = T[(k + n) % T.length], amt = (sure[l.pid] || l.bid) + 10; const r = await act(t, { type: 'bid', lot: l.id, amt, ok: 1 }); if (r.ok) { sure[l.pid] = amt; yes++; } else if (/no answer/.test(r.err)) { no++; if (stop.dead) return [yes, no]; await sleep(100); } else { n++; const v = await view().catch(() => null), x = v && v.lots.find((y) => y.id === l.id); if (x && x.bid > (sure[l.pid] || 0)) sure[l.pid] = x.bid; } } return [yes, no]; }
const kept = async () => { const v = await until(() => view(), 20000), low = v && Object.keys(sure).filter((p) => { const l = v.lots.find((x) => x.pid === p); return !l || l.bid < sure[p]; }); return v ? (low.length ? low.map((p) => p + ' was ' + sure[p] + ', is ' + ((v.lots.find((x) => x.pid === p) || {}).bid)) : null) : 'no answer'; };
const q = (l) => new URLSearchParams(l.split('?')[1]), linkIn = (o) => (/(http\S+#\/\S+\?server=\S+)/.exec(o) || [])[1] || '';

// (nothing here may hang without a word: after six minutes it says what the windows said, and ends)
setTimeout(() => { console.log('  ✗ not done after six minutes'); WINDOWS.forEach((w) => console.log('---- ' + path.basename(w.log) + '\n' + w.out().slice(-1500))); console.log('❌ at home: stopped after ' + pass + ' passed, ' + fail + ' failed'); process.exit(1); }, 360e3).unref();
(async function main() {
  console.log('on ' + os.type() + ' ' + os.release() + ', Node ' + process.version); const fr = F.map(front), out = http.createServer((x, s) => s.end()).listen(OUT, '127.0.0.1');
  // ---- the first start, typed with the address and the folder for the copies
  let w = open(1, ['--address', NAME, '--port', String(PORT), '--copy-to', cloud]), o = await ready(w); ok(o && /Nothing is set up yet\. Open this link/.test(o) && o.includes(dir(1)) && o.includes('is copied to   ' + cloud), 'the first start, in a home folder with a space and an accent: the link, the folder and the copies\' folder', o || w.out()); if (!o) return;
  const su = await call('POST', '/api/setup', null, { key: q(linkIn(o)).get('key'), setup: doc, commishPassword: 'commish-pass-1' }); ok(su.ok, 'set up', su.err); cm = su.token; for (const t of T) tok[t] = (await call('POST', '/api/login', null, { team: t, password: su.passwords[t] })).token;
  ok((await act('cm', { type: 'cm.start' })).ok, 'started'); for (let i = 0; i < 8; i++) { const r = await act(T[i % 4], { type: 'nominate', pid: 'p' + i, amt: 100 }); if (r.ok) sure['p' + i] = 100; else console.log('  (put up: ' + r.err + ')'); } ok(Object.keys(sure).length === 8, 'eight players are up', Object.keys(sure));

  // ---- the plug is pulled in the middle of bids; then the start file, as somebody would double-click it
  for (let k = 0; k < 3; k++) {
    const stop = {}, b = bidOn(stop); await sleep(1500 + 400 * k); stop.dead = true; const off = await plug(1, w), r = await b; ok(off && r[0] > 5, 'the plug is pulled in the middle of bids (' + r[0] + ' confirmed)', r);
    w = open(1, [], WIN && 'start-at-home.bat'); o = await ready(w); const bad = o ? await kept() : 'not started'; ok(!bad, '... started again' + (WIN ? ' with start-at-home.bat' : '') + ', every confirmed bid is there', [bad, w.out().slice(-900)]); if (!o) return;
    const v = await view(); if (v.paused) await act('cm', { type: 'cm.resume' });
  }
  ok(/The link for everybody, the same as always/.test(o) && !/key=/.test(o), 'the window says that the link is the same', o);

  // ---- started twice
  { const x = open(1, [], WIN && 'start-at-home.bat'); ok(!!await until(() => /is running already, in another window/.test(x.out()), 20000), 'started twice: the second window says so', x.out()); ok(!await kept(), '... and the first goes on'); }

  // ---- Ctrl+C, in the middle of bids
  { const stop = {}, b = bidOn(stop); await sleep(1200); stop.dead = true; const off = await ctrlC(1, w), r = await b; ok(off, 'Ctrl+C ends the program and its server (' + r[0] + ' bids confirmed before it)', w.out().slice(-400)); ok(/Stopped\. Nobody can bid now; everything is kept/.test(w.out()), '... with a word about it', w.out().slice(-400)); ok(!/stopped by itself/.test(w.out()), '... and isn\'t started again');
    w = open(1, [], WIN && 'start-at-home.bat'); o = await ready(w); const bad = o ? await kept() : 'not started'; ok(!bad, '... and with the next start every bid is there', [bad, w.out().slice(-900)]); if (!o) return; }

  // ---- the window closed with its cross
  { const s = server(1), h = WIN ? parent(s) : w.pid; if (WIN) kill(parent(h), 'close'); else process.kill(-h, 'SIGHUP'); const off = await until(() => gone(h) && gone(s), 15000); if (!off && WIN) console.log('  (a program can\'t press the cross here: the window is ended instead)'); if (!off) await plug(1, w);
    ok(off || WIN, 'the window closed: the server ends with it'); w = open(1, [], WIN && 'start-at-home.bat'); o = await ready(w); const bad = o ? await kept() : 'not started'; ok(!bad, '... and nothing is lost', [bad, w.out().slice(-900)]); if (!o) return; const v = await view(); if (v.paused) await act('cm', { type: 'cm.resume' }); }

  // ---- another program holds the file for three seconds (Windows only: elsewhere nobody can): a bid is refused or kept, never both, and it goes on by itself
  if (WIN) {
    const f = path.join(dir(1), 'state.json'), stop = {}, b = bidOn(stop); await sleep(500);
    const r = cp.spawn('powershell', ['-NoProfile', '-Command', "$h = [IO.File]::Open('" + f.replace(/'/g, "''") + "', 'Open', 'Read', 'None'); Start-Sleep -Seconds 3; $h.Close()"], { stdio: 'ignore' }); await new Promise((d) => r.once('exit', d)); await sleep(2500); stop.now = true; const c = await b;
    ok(!await kept() && c[0] > 5, 'the file held by another program for three seconds: no confirmed bid is lost (' + c[0] + ' confirmed)', w.out().slice(-600)); const l = (await view()).lots[0], one = await act(T.find((t) => t !== l.by), { type: 'bid', lot: l.id, amt: l.bid + 10, ok: 1 }); ok(one.ok, '... and the next bid goes through', one.err); if (one.ok) sure[l.pid] = l.bid + 10; console.log('  (said meanwhile: ' + (w.out().split('\n').filter((x) => /CAN'T SAVE|again/.test(x)).slice(-2).join(' | ') || 'nothing') + ')');
  }

  // ---- its own records, and going back to a backup; a lost password
  await ctrlC(1, w); const say = (...x) => { const r = cp.spawnSync(process.execPath, [path.join(SRV, 'home.js')].concat(x), { env: env(1), encoding: 'utf8', timeout: 30000 }); return r.status + ' ' + r.stdout + r.stderr; };
  o = say('--verify'); ok(/^0 [^]*rebuilds state\.json exactly/.test(o), 'the records rebuild the auction, every move of it', o); o = say('--new-commish-password'); const pw = (/NEW COMMISSIONER PASSWORD: (\S+)/.exec(o) || [])[1]; ok(/^0 /.test(o) && pw, 'a lost commissioner password: one line', o);

  // ---- the computer breaks: another one goes on with the copy
  w = open(1, [], WIN && 'start-at-home.bat'); o = await ready(w); cm = (await call('POST', '/api/login', null, { team: '*commish*', password: pw })).token; ok(!!cm, '... and it works'); let v = await view(); if (v.paused) await act('cm', { type: 'cm.resume' }); await sleep(2500); await plug(1, w);
  ok(fs.readdirSync(path.join(cloud, 'auction-' + YEAR)).filter((f) => /-now\.json$/.test(f)).length === 2, 'the copy is in the other folder', fs.readdirSync(path.join(cloud, 'auction-' + YEAR)));
  w = open(2, ['--address', NAME, '--port', String(PORT), '--from', cloud]); o = await ready(w); const bad = o ? await kept() : 'not started'; ok(!bad && /Going on with the copy of/.test(o), 'another computer goes on with the copy: every bid is there', [bad, w.out().slice(-900)]);
  ok((await call('POST', '/api/login', null, { team: 'BB', password: su.passwords.BB })).ok, '... and the passwords are the same'); { const x = open(1, [], WIN && 'start-at-home.bat'); ok(!!await until(() => /ANOTHER COMPUTER \(/.test(x.out()), 20000), '... and the first one, back again, doesn\'t open a second room', x.out()); }

  // ---- the draft beside it, with its own start file
  { const d = open(2, WIN ? [] : ['--draft'], WIN && 'start-draft-at-home.bat'); o = await ready(d); ok(o && /#\/draft-room\?server=/.test(o) && /The form offers the passwords/.test(o) && o.includes(dir(2, 'draft')), 'the draft room beside it' + (WIN ? ', by start-draft-at-home.bat' : ''), d.out()); if (o) ok(await ctrlC(2, d, 'draft') && !await kept(), '... stopped with Ctrl+C, and the auction goes on', d.out().slice(-300)); }
  await ctrlC(2, w); fr.forEach((x) => { x.closeAllConnections(); x.close(); }); out.closeAllConnections(); out.close();
})().catch((e) => { fail++; console.log('  ✗ stopped: ' + (e.stack || e)); }).then(async () => {
  for (const [a, r] of [[1], [2], [1, 'draft'], [2, 'draft']]) { const s = server(a, r); if (s && !gone(s)) kill(WIN ? parent(s) || s : s); } kids.forEach((k) => { try { process.kill(k, 'SIGKILL'); } catch (e) { /* gone */ } }); await sleep(500);
  if (fail) WINDOWS.forEach((w) => console.log('---- ' + path.basename(w.log) + '\n' + w.out().slice(-1500))); try { fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (e) { /* the machine is thrown away */ }
  console.log((fail ? '❌ ' : '✅ ') + 'at home, on ' + ({ win32: 'Windows', darwin: 'a Mac' }[process.platform] || 'Linux') + ': ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
});
