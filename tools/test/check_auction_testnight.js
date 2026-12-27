#!/usr/bin/env node
/* Checks a test auction (settings.test) on the server and its starter: the computer plays only the teams nobody has signed in
   to, by the same rules, and hands a team over when someone signs in; a team's private maxes stay private; problem reports;
   starting over keeps the passwords and sign-ins; none of it works in a real auction; and tools/auction-server/test-night.js
   with a stand-in for cloudflared (the real one isn't run here). And the real auction at somebody's home, tools/auction-server/home.js, with a
   stand-in for the program that makes its address: the first start, stops, the copies, another computer going on with one. Usage: node tools/test/check_auction_testnight.js */
'use strict';
const path = require('path'), fs = require('fs'), os = require('os');
const A = require(path.join(__dirname, '..', '..', 'assets', 'js', 'auction-core.js')), W = require('./windows.js');
require(path.join(__dirname, '..', '..', 'assets', 'js', 'auction-bots.js'));
const SRV = path.join(__dirname, '..', 'auction-server'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-testnight-'));
const PORT = +process.env.PORT || 9000 + Math.floor(Math.random() * 60) * 10;   // ten ports from here
let pass = 0, fail = 0; const kids = [];
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < ms;) { const x = await f(); if (x) return x; await sleep(150); } return null; };
process.on('exit', () => kids.forEach((k) => { try { k.kill('SIGTERM'); } catch (e) { /* gone */ } }));   // (test-night.js then stops its own server)
const TEAMS = ['AA', 'BB', 'CC', 'DD', 'EE', 'FF'];
const doc = (test) => ({ id: 'tn', settings: { name: 'Test auction', openSecs: 180, extSecs: 45, nomPerTeam: 1, test, bots: test, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } },
  teams: TEAMS.map((t, i) => ({ t, name: 'Team ' + t, budget: 3000 + i * 100, spots: 5 })), pool: Array.from({ length: 60 }, (_, i) => ({ id: 'p' + i, n: 'Player ' + i, pos: 'C', nhl: 'TOR', age: 27, v: 100 + (i * 53) % 900 })) });
function run(port, dir) {
  const p = W.spawn([path.join(SRV, 'server.js'), '--port', String(port), '--dir', dir, '--tick-ms', '200'], { stdio: ['ignore', 'pipe', 'pipe'] }); kids.push(p);
  p.out = ''; p.stdout.on('data', (d) => { p.out += d; }); p.stderr.on('data', (d) => { p.out += d; }); return p;
}
const caller = (port) => async (m, p, tok, b) => { const r = await fetch('http://127.0.0.1:' + port + p, { method: m, headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: b ? JSON.stringify(b) : undefined }); const j = await r.json(); if (j.status !== undefined) j.astatus = j.status; j.http = r.status; return j; };

async function testAuction() {
  const dir = path.join(TMP, 'a'), p = run(PORT, dir), call = caller(PORT);
  const key = await until(() => (/SETUP KEY: (\S+)/.exec(p.out) || [])[1], 10000);
  const su = await call('POST', '/api/setup', null, { key, setup: doc(true) }); ok(su.ok, 'a test auction is set up: ' + su.err);
  const cm = su.token; ok(!!cm, 'the commissioner is signed in');
  const act = (tok, a) => call('POST', '/api/act', tok, { a }), view = async (tok) => (await call('GET', '/api/state', tok)).view;
  let v = await view(cm); ok(v.settings.test && v.settings.bots && v.bots.length === 6 && v.reports === 0, 'nobody signed in: the computer has all 6 teams');
  const in1 = await call('POST', '/api/login', null, { team: 'AA', password: su.passwords.AA }), in2 = await call('POST', '/api/login', null, { team: 'AA', password: su.passwords.AA }); let aa = in1.token;
  v = await view(aa); ok(v.bots.length === 5 && !v.bots.includes('AA'), 'AA signed in: the computer has the other 5');
  ok(in1.bot && in1.bot.since === 0 && in1.bot.to > 0 && !in2.bot, 'the first sign-in says until when the computer played for AA, a second device\'s doesn\'t');
  ok(v.reports === undefined, 'managers don\'t get the count of reports');
  const no = await act(cm, { type: 'cm.settings', patch: { test: false } }); ok(!no.ok && /test/i.test(no.err), 'a test can\'t be turned into the real auction: ' + no.err);
  ok((await act(cm, { type: 'cm.start' })).ok, 'started');
  v = await until(async () => { const w = await view(aa); return w.lots.length >= 2 && w.lots.some((l) => l.bids > 1 || l.n > 1 || l.bid > 100) ? w : null; }, 45000);
  ok(!!v, 'the computer\'s teams put players up and bid on them'); v = v || await view(aa);
  ok(!v.lots.some((l) => l.by === 'AA') && !Object.keys(v.my.maxes).length, 'and never for AA');
  const st = () => JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8')), S = st().S || st();
  const withMax = Object.keys(S.maxes || {}).find((t) => t !== 'AA' && Object.keys(S.maxes[t]).length);
  ok(!!withMax, 'the computer uses private maxes');
  if (withMax) {
    await act(cm, { type: 'cm.team', team: withMax, tok: 0 });   // as if the computer had just spent it (it often has)
    const tk = (await call('POST', '/api/login', null, { team: withMax, password: su.passwords[withMax] })).token, w = await view(tk);
    ok(!Object.keys(w.my.maxes).length, 'someone taking over ' + withMax + ' doesn\'t inherit the computer\'s maxes');
    ok(!w.bots.includes(withMax) && w.bots.length === 4, 'and the computer stops playing it');
    const on = await act(tk, { type: 'nominate', pid: await (async () => { const st1 = st().S || st(), up = new Set(w.lots.map((l) => l.pid).concat((st1.done || []).map((d) => d.pid))); return Object.keys(st1.pool).find((x) => !up.has(x)); })(), amt: 100 });
    ok(w.tok[withMax] === 1 && on.ok, 'someone who signs in late can put a player up, though the computer spent the nomination: ' + (on.err || 'ok'));
    // signed out and back in: what this manager set themselves is still theirs, and a nomination they used stays used
    const S1 = st().S || st(), free = Object.keys(S1.pool).find((x) => !S1.lots.some((l) => l.pid === x) && !S1.done.some((d) => d.pid === x)), mx = await act(tk, { type: 'max', pid: free, amt: 500 });
    await act(cm, { type: 'cm.pause' }); const n0 = (await view(tk)).tok[withMax]; await call('POST', '/api/logout', tk, { all: true }); await sleep(50);
    const tk2 = (await call('POST', '/api/login', null, { team: withMax, password: su.passwords[withMax] })).token, w2 = await view(tk2); await act(cm, { type: 'cm.resume' });
    ok(mx.ok && JSON.stringify(w2.my.maxes).includes('500') && w2.tok[withMax] === n0, 'signing out and back in keeps that manager\'s own max, and gives no extra nomination: ' + (mx.err || JSON.stringify(w2.my.maxes) + ', ' + n0 + ' then ' + w2.tok[withMax]));
  }
  // somebody signing in while the auction is paused: the computer's maxes on the players who are up go as well (a max can't be
  // changed during a pause, so they stayed, and bid with that manager's money once it went on)
  const upMax = () => { const s = st().S || st(); return s.lots.length && Object.keys(s.maxes).find((t) => v.bots.includes(t) && s.lots.some((l) => s.maxes[t][l.pid])); };
  v = await view(cm); let pz = null; for (let i = 0; i < 40 && !pz; i++) { await act(cm, { type: 'cm.pause' }); await sleep(150); v = await view(cm); pz = upMax(); if (!pz) { await act(cm, { type: 'cm.resume' }); await sleep(700); } }
  ok(!!pz, 'paused with one of the computer\'s maxes on a player who is up');
  if (pz) {
    const tk = (await call('POST', '/api/login', null, { team: pz, password: su.passwords[pz] })).token, w = await view(tk);
    ok(w.paused && !Object.keys(w.my.maxes).length, 'signing in as ' + pz + ' during a pause: none of the computer\'s maxes left (' + Object.keys(w.my.maxes).length + ')');
    ok(!(await act(aa, { type: 'max', pid: w.lots[0].pid, amt: 0, auto: 1 })).ok, 'a manager still can\'t change one during a pause');
  }
  ok((await act(cm, { type: 'cm.resume' })).ok, 'and it goes on');
  // reports
  ok((await call('POST', '/api/report', null, { text: 'x' })).http === 401, 'a report needs a sign-in');
  ok((await call('POST', '/api/report', aa, { text: '  ' })).http === 400, 'an empty report is refused');
  ok((await call('POST', '/api/report', aa, { text: 'The <b>clock</b> jumped', page: '#/auction-room', live: 'live', size: '390x844' })).ok, 'a manager reports a problem');
  ok((await call('GET', '/api/reports', aa)).http === 403, 'managers can\'t read the reports');
  const rp = await call('GET', '/api/reports', cm); ok(rp.reports.length === 1 && rp.reports[0].t === 'AA' && rp.reports[0].text === 'The <b>clock</b> jumped' && rp.reports[0].page === '#/auction-room', 'the commissioner reads it as written');
  ok((await view(cm)).reports === 1, 'and sees the count');
  // ticked off: out of the count, kept in the list, and its manager can see it was read
  const at1 = rp.reports[0].at, tick = (who, at, done) => call('POST', '/api/report-done', who, { at, done }), my = async (who) => (await call('GET', '/api/my-reports', who)).reports.map((r) => r.text + (r.done ? ': seen' : '')).join();
  ok(await my(aa) === 'The <b>clock</b> jumped' && await my(cm) === '' && (await tick(aa, at1, true)).http === 403 && (await tick(cm, at1 + 7, true)).http === 404, 'a team sees its own report, nobody else\'s, and can\'t tick it off');
  ok((await tick(cm, at1, true)).ok && (await tick(cm, at1, true)).ok, 'the commissioner ticks it off (twice is the same)'); v = await view(cm);
  ok(v.reports === 0 && v.rep[0] === 1 && (await call('GET', '/api/reports', cm)).reports[0].done > at1 && await my(aa) === 'The <b>clock</b> jumped: seen', 'none left to look at, it\'s still there, and its team sees it was read');
  ok((await tick(cm, at1, false)).ok && (await view(cm)).reports === 1 && await my(aa) === 'The <b>clock</b> jumped' && (await tick(cm, at1, true)).ok, '... and back on the list');
  for (let i = 0; i < 9; i++) await call('POST', '/api/report', aa, { text: 'again ' + i });
  ok((await call('POST', '/api/report', aa, { text: 'one more' })).http === 429, 'the 11th report in ten minutes waits');
  // a team whose manager gets a new password isn't the computer's while they sign in again (they came back to its bids)
  const npw = await call('POST', '/api/team-password', cm, { team: 'AA' }); v = await view(cm);
  ok(npw.ok && !v.bots.includes('AA') && (await call('GET', '/api/state', aa)).http === 401, 'a new password signs AA out, and the computer leaves AA alone');
  { const f = path.join(dir, 'access.json'), t0 = Date.now(); await until(() => JSON.parse(fs.readFileSync(f, 'utf8')).held, 3000); const H = JSON.parse(fs.readFileSync(f, 'utf8')).held || {};
    ok(H.AA > t0 && H.AA < t0 + 16 * 60000, 'and for a quarter of an hour, a restart included', H); }
  aa = (await call('POST', '/api/login', null, { team: 'AA', password: npw.password })).token;
  // a room that stays open through a start-over: its stream brings the new auction's lines (it kept its place in the old
  // history, so nobody heard "You won" or "Your time to nominate ran out" from then on)
  const tk = (await call('POST', '/api/ticket', aa, {})).ticket, ctl = new AbortController(), heard = [], es = await fetch('http://127.0.0.1:' + PORT + '/api/events?ticket=' + tk, { signal: ctl.signal });
  (async () => { const rd = es.body.getReader(), dec = new TextDecoder(); let buf = ''; for (;;) { const x = await rd.read(); if (x.done) return; buf += dec.decode(x.value, { stream: true }); let i; while ((i = buf.indexOf('\n\n')) >= 0) { const m = /^event: s\ndata: (.*)$/s.exec(buf.slice(0, i)); buf = buf.slice(i + 2); if (m) { const d = JSON.parse(m[1]); heard.push({ created: d.view.created, log: d.log.map((e) => e.k) }); } } } })().catch(() => {});
  await until(() => heard.length, 5000);
  // start over
  ok((await act(cm, { type: 'cm.settings', patch: { extSecs: 30 } })).ok, 'a setting changed during the test');
  const L1 = Date.now() + 5 * 36e5; ok((await act(cm, { type: 'cm.lastat', to: L1, end: 0 })).ok, 'and a time for the last players');
  ok((await call('POST', '/api/test-reset', aa, {})).http === 403, 'a manager can\'t start it over');
  const before = await view(cm), rs = await call('POST', '/api/test-reset', cm, {}); ok(rs.ok, 'the commissioner starts it over: ' + rs.err);
  // the problems ticked off are the old round's; one nobody has looked at yet stays ("again 0" to "again 7")
  { const f = path.join(dir, 'reports.jsonl'), n = fs.readFileSync(f, 'utf8').trim().split('\n').length, l = (await call('GET', '/api/reports', cm)).reports, w = await view(cm);
    ok(n === 9 && l.length === 8 && l.every((r) => !r.done && /^again/.test(r.text)) && w.reports === 8 && w.rep[0] === 8 && !/clock/.test(await my(aa)), 'the report ticked off before it is out of the list, the eight open ones stay, and the server keeps all nine: ' + JSON.stringify([n, l.length, w.reports, w.rep])); }
  v = await view(aa); ok(v && v.status === 'setup' && !v.lots.length && !v.done.length && v.settings.extSecs === 30 && v.settings.test, 'nothing up, nothing sold, the changed setting kept, AA still signed in');
  ok(v.created > before.created && v.v > before.v, 'every open room sees it as a new auction');
  ok(v.lastAt && v.lastAt.at === L1 && v.lastAt.end === 0, 'the time for the last players is kept as well, as it is now: ' + JSON.stringify(v.lastAt));
  ok((await act(cm, { type: 'cm.lastat', off: 1 })).ok && (await call('POST', '/api/test-reset', cm, {})).ok && !(await view(cm)).lastAt, 'taken back, it doesn\'t return with the next start'); v = await view(aa);
  ok(fs.readdirSync(path.join(dir, 'backups')).some((f) => /before-test-reset/.test(f)), 'a backup from before is kept');
  // another auction's setup in the file: that one isn't what comes back
  { const sf = path.join(dir, 'setup.json'), was = fs.readFileSync(sf, 'utf8'), v0 = (await view(cm)).v; fs.writeFileSync(sf, JSON.stringify(Object.assign(JSON.parse(was), { id: 'another-test' }))); const x = await call('POST', '/api/test-reset', cm, {});
    ok(x.http === 409 && /wasn't kept/.test(x.err) && (await view(cm)).v === v0, 'another auction\'s setup is not started in its place: ' + x.err); fs.writeFileSync(sf, was); }
  // opened by its start time, then started over: that time has gone by, so it waits for the Start button instead of opening again at once
  ok((await act(cm, { type: 'cm.settings', patch: { startAt: Date.now() + 1200 } })).ok && !!await until(async () => (await view(cm)).status === 'live', 8000), 'opened by itself at its start time');
  ok((await call('POST', '/api/test-reset', cm, {})).ok, 'started over'); await sleep(900); { const x = await view(cm); ok(x.status === 'setup' && !x.settings.startAt, 'a start time that has gone by is off: it waits (' + x.status + ')'); v = await view(aa); }
  ok((await act(cm, { type: 'cm.start' })).ok, 'and it starts again');
  ok(!!await until(() => heard.some((x) => x.created === v.created && x.log.includes('start')), 5000), 'a room open all along hears the new auction\'s news line by line'); ctl.abort();
  await sleep(1500);
  // off
  ok((await act(cm, { type: 'cm.settings', patch: { bots: false } })).ok, 'the computer\'s teams turned off'); await sleep(700);
  const n1 = (await view(cm)).v; await sleep(4000); const w2 = await view(cm); ok(!w2.bots.length && w2.v - n1 <= 1, 'nothing moves by itself after that (' + (w2.v - n1) + ')');
  const at2 = (await call('GET', '/api/reports', cm)).reports[0].at; ok((await tick(cm, at2, true)).ok, 'one of them is ticked off in the new round');
  // a restart in the middle keeps it all
  p.kill('SIGKILL'); await new Promise((r) => p.once('exit', r)); run(PORT, dir); await until(() => call('GET', '/api/hello').catch(() => null), 10000);
  const w3 = await view(aa); ok(w3 && w3.settings.test && w3.created === v.created, 'a crash and restart after starting over: the same test goes on');
  const rq = (await call('GET', '/api/reports', cm)).reports, wc = await view(cm); ok(rq.length === 8 && rq.filter((r) => r.done).map((r) => r.at).join() === String(at2) && wc.reports === 7 && wc.rep[0] === 8, 'the report ticked off since still is, the other 7 aren\'t, and the old round\'s stays away: ' + [rq.length, wc.reports, wc.rep[0]].join());
  // the real auction, set up on the same server afterwards: nothing of the test comes along
  const re = await call('POST', '/api/setup', cm, { key, confirm: 'START OVER', setup: doc(false) }), rv = await view(re.token);
  ok(re.ok && !rv.settings.test && rv.bots === undefined && !rv.reports && !(await call('GET', '/api/reports', re.token)).reports.length && !fs.existsSync(path.join(dir, 'setup.json')), 'the real auction set up where the test was: no computer teams, none of the test\'s problem reports: ' + (re.err || rv.reports));
  // its list of backups says which ones are the test's; those can't be put back into it, its own can
  const rb = (await call('POST', '/api/backup-now', re.token, {})).file, bl = (await call('GET', '/api/backups', re.token)).backups, told = (b) => JSON.parse(fs.readFileSync(path.join(dir, 'backups', b.file), 'utf8')).settings.test ? 1 : 0, T = bl.filter((b) => b.test);
  ok(T.length >= 2 && T.length < bl.length && bl.every((b) => b.test === told(b)) && bl.find((b) => b.file === rb).test === 0, 'the backups list marks the test\'s: ' + T.length + ' of ' + bl.length);
  const rt = await call('POST', '/api/restore', re.token, { file: T[0].file }), rr = await call('POST', '/api/restore', re.token, { file: rb }); ok(rt.http === 409 && /from a test auction/.test(rt.err) && rr.ok && !(await view(re.token)).settings.test, 'one of them is refused, one of its own is taken: ' + [rt.err, rr.err].filter(Boolean).join(' / '));
  { const ac = JSON.parse(fs.readFileSync(path.join(dir, 'access.json'), 'utf8')); ok(!ac.held && !ac.left, 'nor who was away or on the way back in the test'); }
}
async function realAuction() {
  const dir = path.join(TMP, 'b'), port = PORT + 1, p = run(port, dir), call = caller(port);
  const key = await until(() => (/SETUP KEY: (\S+)/.exec(p.out) || [])[1], 10000);
  const su = await call('POST', '/api/setup', null, { key, setup: doc(false) }), cm = su.token;
  await call('POST', '/api/act', cm, { a: { type: 'cm.start' } });
  const r = await call('POST', '/api/act', cm, { a: { type: 'cm.settings', patch: { test: true } } }), b = await call('POST', '/api/act', cm, { a: { type: 'cm.settings', patch: { bots: true } } });
  ok(!r.ok, 'a real auction can\'t become a test'); await sleep(6000);
  const v = (await call('GET', '/api/state', cm)).view; ok(v.bots === undefined && !v.lots.length, 'the computer never plays in a real auction, even with the setting forced on (' + (b.ok ? 'taken' : b.err) + ')');
  { const x = await call('POST', '/api/test-reset', cm, {}); ok(x.http === 409 && /real auction, not a test/.test(x.err), 'and it can\'t be started over: ' + x.err); }
  ok(!fs.existsSync(path.join(dir, 'setup.json')), 'no test setup is kept for it');
  fs.writeFileSync(path.join(dir, 'setup.json'), JSON.stringify(doc(false)));
  { const x = await call('POST', '/api/test-reset', cm, {}), w = (await call('GET', '/api/state', cm)).view; ok(x.http === 409 && w.status === 'live' && w.created === v.created, 'not even with a setup file left behind'); }
  // a backup of this auction with a team the one set up now doesn't have (set up again with other teams since): the
  // commissioner can give that team a password. ("No such team", and nobody could ever sign in for it)
  const B = JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8')), X = B.teams.find((x) => x.t === 'AA'), f = 'auction-2099-01-01T00-00-00-000Z-v1-old.json';
  B.teams.push(Object.assign({}, X, { t: 'OLD', name: 'Team OLD', abbr: 'OLD' })); B.maxes.OLD = {}; B.tok.OLD = 1; B.order.push('OLD'); fs.writeFileSync(path.join(dir, 'backups', f), JSON.stringify(B));
  const rs = await call('POST', '/api/restore', cm, { file: f }), np = await call('POST', '/api/team-password', cm, { team: 'OLD' }), li = await call('POST', '/api/login', null, { team: 'OLD', password: np.password || 'x' });
  ok(rs.ok && np.ok && li.ok, 'a team only the restored backup has gets a password and signs in: ' + [rs.err, np.err, li.err].filter(Boolean).join(' / '));
}
async function starter() {
  // a stand-in cloudflared: prints an address like the real one's; this process's fetch to it goes to the local server. (Windows starts
  // nothing but an .exe: there it's Node's own, which runs the file "tunnel" beside it when it's told to make one)
  const port = PORT + 2, cf = W.WIN ? process.execPath : path.join(TMP, 'cloudflared'), hook = path.join(TMP, 'hook.js');
  fs.writeFileSync(path.join(TMP, W.WIN ? 'tunnel' : 'cloudflared'), '#!/usr/bin/env node\nif (process.argv[2] === "--version") { console.log("cloudflared version test"); process.exit(0); }\nconsole.error("INF Requesting new quick Tunnel on trycloudflare.com... https://api.trycloudflare.com/tunnel");\nsetTimeout(() => console.error("INF |  https://some-plain-words-here.trycloudflare.com  |"), 400);\nsetInterval(() => {}, 1000);\n', { mode: 0o755 });
  fs.writeFileSync(hook, 'const f = globalThis.fetch; globalThis.fetch = (u, o) => f(String(u).replace("https://some-plain-words-here.trycloudflare.com", "http://localhost:' + port + '"), o);');
  const go = (extra, env) => { const p = W.spawn(['--require', hook, path.join(SRV, 'test-night.js')].concat(extra, ['--port', String(port), '--dir', path.join(TMP, 'c')]), { cwd: W.WIN ? TMP : undefined, stdio: ['ignore', 'pipe', 'pipe'], env: Object.assign({}, process.env, env) }); kids.push(p); p.out = ''; p.stdout.on('data', (d) => { p.out += d; }); p.stderr.on('data', (d) => { p.out += d; }); return p; };
  // without cloudflared each computer is told what works on it, and only that (a Mac without Homebrew too)
  const says = async (os, arch) => { const f = path.join(TMP, 'as-' + os + arch + '.js'); fs.writeFileSync(f, 'Object.defineProperty(process, "platform", { value: "' + os + '" }); Object.defineProperty(process, "arch", { value: "' + arch + '" });'); const no = go(['--cloudflared', '/nowhere/cloudflared'], { NODE_OPTIONS: '--require ' + f }); await new Promise((r) => no.once('exit', r)); return no.exitCode === 1 && no.out; };
  const win = await says('win32', 'x64') || '', mac = await says('darwin', 'arm64') || '', old = await says('darwin', 'x64') || '';
  ok(/winget install --id Cloudflare\.cloudflared/.test(win) && !/brew|curl/.test(win), 'without cloudflared a Windows PC is told how to get it, and nothing about a Mac: ' + win);
  ok(/curl -L \S+cloudflared-darwin-arm64\.tgz \| tar xz -C "/.test(mac) && /darwin-amd64\.tgz/.test(old) && /brew install cloudflared/.test(mac) && !/winget/.test(mac), 'a Mac gets the line for its own chip, with or without Homebrew: ' + mac);
  const p = go(['--cloudflared', cf, '--every-ms', '1500', '--alone', '2']);
  const link = await until(() => (/(https:\/\/\S+#\/auction-setup\?server=\S+)/.exec(p.out) || [])[1], 25000); ok(!!link, 'it prints the setup link: ' + p.out.slice(-300)); if (!link) return;
  const q = new URLSearchParams(link.split('?')[1]); ok(q.get('server') === 'https://some-plain-words-here.trycloudflare.com' && q.get('test') === '1' && link.startsWith(/^AUCTION_SITE_URL=(\S+)$/m.exec(fs.readFileSync(path.join(SRV, 'deploy', 'env.example'), 'utf8'))[1] + '#'), 'with the public address, for a test, on the site the server\'s settings name (the preview until the new version is live)');
  // started twice (a Codespace does it each time its page is opened again): the link once more, not an error, and the first one goes on
  const dup = go(['--cloudflared', cf]); await new Promise((r) => dup.once('exit', r)); ok(dup.exitCode === 0 && /running already/.test(dup.out) && dup.out.includes(link), 'a second start shows the setup link again: ' + dup.out.slice(0, 200));
  const call = caller(port), su = await call('POST', '/api/setup', null, { key: q.get('key'), setup: doc(true) }); ok(su.ok, 'the key in it sets the auction up');
  const lan = Object.values(os.networkInterfaces()).flat().find((x) => x.family === 'IPv4' && !x.internal);
  if (lan) ok(!await fetch('http://' + lan.address + ':' + port + '/api/hello', { signal: AbortSignal.timeout(4000) }).then(() => 1, () => 0), 'only the tunnel reaches the server, not the rest of the Wi-Fi (who could make up the address the password limits count)');
  const cors = async (o) => (await fetch('http://127.0.0.1:' + port + '/api/hello', { headers: { Origin: o } })).headers.get('access-control-allow-origin');
  ok(await cors('https://gavinpastreich.github.io') === 'https://gavinpastreich.github.io' && await cors('https://evil.example') === 'https://gavinpastreich.github.io', 'only the league\'s site may use the server from a browser');
  ok(!!await until(() => /running, \d+ up, \d+ sold/.test(p.out), 8000), 'a line now and then says it\'s alive');
  // forgotten: it goes quiet (a Codespace then stops by itself), and is back with the first one who opens the room
  ok(!!await until(() => /Nobody has had the room open/.test(p.out), 9000), 'nobody in the room for long: it says so once'); const q0 = p.out.length; await new Promise((r) => setTimeout(r, 3600)); ok(p.out.length === q0, '... and then writes nothing');
  const sid = (await call('POST', '/api/login', null, { team: 'AA', password: su.passwords.AA })).token; await call('POST', '/api/since', sid, { v: 0 }); ok(!!sid && !!await until(() => /running, .* 1 rooms? open/.test(p.out.slice(q0)), 6000), '... until somebody opens it again');
  const two = go(['--cloudflared', cf]); await new Promise((r) => two.once('exit', r)); ok(two.exitCode === 0 && /running already/.test(two.out) && /auction-setup\?server=https%3A%2F%2Fsome-plain/.test(two.out) && !/key=/.test(two.out), 'once it\'s set up, a second start shows the managers\' link, without the key');
  const three = go(['--cloudflared', cf, '--dir', path.join(TMP, 'd')]); await new Promise((r) => three.once('exit', r)); ok(three.exitCode === 1 && /running on port \d+ already/.test(three.out), 'another test on the same port says so');
  await call('POST', '/api/act', su.token, { a: { type: 'cm.start' } });
  p.kill('SIGINT'); await new Promise((r) => p.once('exit', r)); ok(/The test is kept/.test(p.out) && !await fetch('http://127.0.0.1:' + port + '/api/hello').then(() => 1, () => 0), 'Ctrl+C stops the server too');
  const again = go(['--cloudflared', cf]); const l2 = await until(() => /is still here[^]*server=/.test(again.out) && again.out, 25000); ok(!!l2 && !/key=/.test(l2), 'started again: the same test, a new link, no setup key'); ok(/is still here \(paused\)/.test(l2 || '') && await until(() => /"Resume"/.test(again.out), 3000) && await call('GET', '/api/status').then((x) => x.paused), '... paused after a stop of seconds too (nobody can bid before they have the new link), and it says to press Resume'); again.kill('SIGINT'); await new Promise((r) => again.once('exit', r));
  const sp = go(['--cloudflared', cf], { CODESPACES: 'true' }); ok(!!await until(() => /Keep this browser page open/.test(sp.out), 25000) && !/computer awake/.test(sp.out), 'in a Codespace it says what has to stay open there'); sp.kill('SIGINT'); await new Promise((r) => sp.once('exit', r)); ok(/reload this browser page/.test(sp.out), '... and how to go on');
}
// the real auction at home (home.js): two computers with a folder of their own each, and a cloud folder both see
async function atHome() {
  const http = require('http'), port = PORT + 3, front = PORT + 4, port2 = PORT + 5, front2 = PORT + 6, site = PORT + 7, cloud = path.join(TMP, 'cloud'), pc = (n) => path.join(TMP, 'pc' + n), of = (n) => path.join(pc(n), 'DynastyPuck', 'auction-' + YEAR);
  const YEAR = 1 + parseInt(JSON.parse(fs.readFileSync(path.join(SRV, '..', '..', 'config', 'league.json'), 'utf8')).season, 10); let late = 0;
  const pass1 = (a, b) => http.createServer((q, r) => { const o = http.request({ host: '127.0.0.1', port: b, path: q.url, method: q.method, headers: Object.assign({}, q.headers, { 'x-forwarded-for': '203.0.113.' + (a % 200) }) }, (x) => { r.writeHead(x.statusCode, x.headers); x.pipe(r); }); o.on('error', () => { r.writeHead(502); r.end(); }); q.pipe(o); }).listen(a, '127.0.0.1');
  const fr = [pass1(front, port), pass1(front2, port2), http.createServer((q, r) => { r.setHeader('Date', new Date(Date.now() - late).toUTCString()); r.end(); }).listen(site, '127.0.0.1')];   // (the third: the league's site, whose clock is right)
  const go = (n, ...x) => { const p = W.spawn([path.join(SRV, 'home.js')].concat(x, ['--check-outside', '127.0.0.1:' + site, '--every-ms', '1500', '--copy-ms', '500', '--tick-ms', '200']), { stdio: ['ignore', 'pipe', 'pipe'], env: Object.assign({}, process.env, { HOME: pc(n), USERPROFILE: pc(n) }) }); kids.push(p); p.out = ''; p.stdout.on('data', (d) => { p.out += d; }); p.stderr.on('data', (d) => { p.out += d; }); p.end = new Promise((r) => p.once('exit', r)); return p; };
  const says = async (n, ...x) => { const p = go(n, ...x); await p.end; return p.exitCode + ' ' + p.out; }, addr = (p) => 'http://127.0.0.1:' + p, ready = (p) => until(() => /Ctrl\+C stops it/.test(p.out) && p.out, 25000);
  [1, 2].forEach((n) => fs.mkdirSync(pc(n)));
  ok(/^1 One thing is missing: the address[^]*AUCTION_AT_HOME/.test(await says(1)), 'at home, without an address: it says what is missing and where it is made');
  ok(/^1 [^]*gone at the next restart/.test(await says(1, '--address', 'https://some-plain-words.trycloudflare.com')) && /^1 [^]*no option --adress/.test(await says(1, '--adress', 'x')), '... an address that changes is refused, and so is a slip in an option');
  late = 600000; let p = go(1, '--address', addr(front) + '/#/copied', '--port', String(port), '--copy-to', cloud, '--site-url', addr(site)), out = await ready(p) || p.out, link = (/(http\S+#\/auction-setup\?server=\S+)/.exec(out) || [])[1] || '';
  const q = new URLSearchParams(link.split('?')[1]); ok(q.get('server') === addr(front) && q.get('key') && !q.get('test'), 'the first start prints the setup link, for the real auction: ' + out.slice(0, 300));
  ok(fs.existsSync(path.join(of(1), 'access.json')), 'the auction is kept in the user\'s own folder, by its summer, not beside the code'); ok(!!await until(() => /CLOCK IS 10 MINUTES FAST/.test(p.out), 5000), 'a clock ten minutes off is noticed, with what to do'); late = 0;
  const call = caller(front), su = await call('POST', '/api/setup', null, { key: q.get('key'), setup: doc(false) }), aa = (await call('POST', '/api/login', null, { team: 'AA', password: su.passwords.AA })).token, act = (c, tok, a) => c('POST', '/api/act', tok, { a });
  await act(call, su.token, { type: 'cm.start' }); await act(call, aa, { type: 'nominate', pid: 'p5', amt: 170 }); ok(!!await until(() => /all is well · 1 up, 0 sold/.test(p.out), 6000), 'a line now and then says that all is well');
  const two = await says(1); ok(/^0 The auction is running already/.test(two) && two.includes('server=' + encodeURIComponent(addr(front))) && !/key=/.test(two), 'started twice: it says so, with the link for everybody');
  // the server stops by itself: started again, nobody signs in again
  process.kill(+/ (\d+)@/.exec(fs.readFileSync(path.join(of(1), 'alive'), 'utf8'))[1], 'SIGKILL'); ok(!!await until(() => /stopped by itself[^]*Starting it again/.test(p.out), 3000) && !!await until(async () => { try { return (await call('GET', '/api/state', aa)).view.lots.length === 1; } catch (e) { return 0; } }, 12000), 'a server that stops by itself is started again, with everybody still signed in: ' + p.out.slice(-200));
  // the next start needs nothing typed but the line
  p.kill('SIGINT'); await p.end; ok(/everything is kept/.test(p.out), 'Ctrl+C says that it is kept'); p = go(1); out = await ready(p) || p.out; ok(/The auction "Test auction" is running[^]*the same as always/.test(out) && out.includes(encodeURIComponent(addr(front))) && !/key=/.test(out), 'the next start remembers the address: the same link for everybody: ' + out.slice(0, 400));
  ok(out.includes('   https://gavinpastreich.github.io/dynasty-puck/#/auction-setup?server='), 'the league is sent to the live site, not to the preview: ' + (/https:\S+/.exec(out) || [])[0]);   // (2026-12-26: the preview has its own sign-ins and a banner)
  // off for longer than the pause needs: the window says PAUSED at once, not "is running", while the server is still finding out whether it can be reached
  p.kill('SIGINT'); await p.end; await sleep(6500); p = go(1, '--down-pause-secs', '5', '--tick-ms', '4000'); out = await ready(p) || p.out; ok(/The auction "Test auction" is PAUSED\. When people are back/.test(out) && !/is running/.test(out), 'back after a longer stop: the window says that it is paused: ' + out.slice(0, 200));
  ok(!!await until(async () => { try { return (await call('GET', '/api/state', aa)).view.paused; } catch (e) { return 0; } }, 15000), '... and it is'); await act(call, su.token, { type: 'cm.resume' });
  // the computer breaks: another one goes on with the copy, the last bid in it
  const old = path.join(TMP, 'oldcopy'); fs.cpSync(cloud, old, { recursive: true }); await act(call, aa, { type: 'max', pid: 'p5', amt: 400 }); await act(call, su.token, { type: 'cm.bid', team: 'BB', lot: 'L1', amt: 250 }); await sleep(1500);
  ok(fs.readdirSync(path.join(cloud, 'auction-' + YEAR)).filter((f) => /-now\.json$/.test(f)).length === 2, 'the copy folder doesn\'t fill up'); p.kill('SIGKILL'); await p.end; try { process.kill(+/ (\d+)@/.exec(fs.readFileSync(path.join(of(1), 'alive'), 'utf8'))[1], 'SIGKILL'); } catch (e) { if (!W.WIN) throw e; }   // (Windows ends it with the program that started it)
  ok(/^1 No copy of an auction in/.test(await says(2, '--from', path.join(TMP, 'nothing'), '--address', addr(front2))), 'a folder without a copy: it says what to look for');
  // a copy of three hours ago: the message for the group chat says how old it is, not when the room was started again
  { const e = path.join(TMP, 'early'), d = path.join(e, 'auction-' + YEAR); fs.cpSync(cloud, e, { recursive: true }); fs.readdirSync(d).filter((f) => /^auction-.*\.json$/.test(f)).forEach((f) => { const m = /^auction-(.{10})T(..)-(..)-(..)-(...)Z(.*)$/.exec(f); fs.renameSync(path.join(d, f), path.join(d, 'auction-' + new Date(Date.parse(m[1] + 'T' + m[2] + ':' + m[3] + ':' + m[4] + '.' + m[5] + 'Z') - 108e5).toISOString().replace(/[:.]/g, '-') + m[6])); });
    fs.mkdirSync(pc(4)); const x = go(4, '--from', e, '--copy-to', 'off', '--address', addr(front2), '--port', String(port2)), o = await ready(x) || x.out, t = (/Going on with the copy of (.*?)\. What/.exec(o) || [])[1]; ok(t && o.includes('It is back to how it stood ' + t + ': check'), 'the message says from when the copy is: ' + t + ' / ' + (/It is back to how it stood [^:]*:\d\d \w+/.exec(o) || [])[0]); x.kill('SIGINT'); await x.end; }
  const b = go(2, '--from', cloud, '--address', addr(front2), '--port', String(port2)); out = await ready(b) || b.out; const c2 = caller(front2), v = (await c2('GET', '/api/state', aa)).view;
  ok(v && v.lots.length === 1 && v.lots[0].bid === 260 && v.lots[0].by === 'AA' && v.my.maxes.p5 === 400 && v.paused, 'another computer goes on from the copy: the last bid, the private max and the sign-ins are there, and it is paused: ' + JSON.stringify([v && v.lots, v && v.my && v.my.maxes, b.out.slice(0, 500)]));
  ok(/Going on with the copy of [^]*The auction room has moved\. Open this link[^]*same password/.test(out) && out.includes(encodeURIComponent(addr(front2))), '... with the message for the group chat'); ok((await c2('POST', '/api/login', null, { team: 'CC', password: su.passwords.CC })).ok, '... and everybody\'s old password works there');
  // the first computer is repaired and starts by itself: never two rooms of one auction
  await until(() => /"name"/.test(fs.readFileSync(path.join(cloud, 'auction-' + YEAR, 'host.json'), 'utf8')) && !fs.readFileSync(path.join(cloud, 'auction-' + YEAR, 'host.json'), 'utf8').includes(JSON.parse(fs.readFileSync(path.join(of(1), 'home.json'), 'utf8')).me), 5000);
  ok(/^1 ANOTHER COMPUTER \([^]*--from "/.test(await says(1)), 'the first computer, back again, doesn\'t start a second room'); await act(c2, su.token, { type: 'cm.resume' }); await act(c2, su.token, { type: 'chat', text: 'on the second one' }); await sleep(1200); b.kill('SIGINT'); await b.end;
  ok(/^1 Nothing was changed: the auction on this computer/.test(await says(2, '--from', old)), 'an older copy never replaces a newer auction');
  p = go(1, '--from', cloud); out = await ready(p) || p.out; ok(/The older auction that was on this computer is kept in/.test(out) && !!await until(async () => { try { return (await call('GET', '/api/log?after=0', su.token)).log.some((e) => e.x === 'on the second one'); } catch (e) { return 0; } }, 5000), 'and it can take the auction back, with everything since: ' + out.slice(0, 300)); p.kill('SIGINT'); await p.end;
  const nw = await says(1, '--new-commish-password'); ok(/^0 [^]*NEW COMMISSIONER PASSWORD: \S+/.test(nw), 'a lost commissioner password: one line, the folder found by itself: ' + nw.slice(0, 200));
  // a real auction set up in the test night's program is told where it belongs, and can be brought along whole
  const t = W.spawn([path.join(SRV, 'test-night.js'), '--no-tunnel', '--port', String(port), '--dir', of(1)], { stdio: ['ignore', 'pipe', 'pipe'] }); kids.push(t); t.out = ''; t.stdout.on('data', (d) => { t.out += d; }); ok(!!await until(() => /is set up as THE REAL AUCTION[^]*home\.js --address \S+ --from "/.test(t.out), 15000), 'the test night\'s program says that a real auction doesn\'t belong there: ' + t.out.slice(0, 200)); t.kill('SIGINT'); await new Promise((r) => t.once('exit', r));
  fs.mkdirSync(pc(3)); p = go(3, '--address', addr(front), '--port', String(port), '--from', of(1)); await ready(p); ok(!!await until(async () => { try { return (await call('GET', '/api/state', aa)).view.lots.length === 1; } catch (e) { return 0; } }, 5000), 'the whole folder, brought along, goes on too: ' + p.out.slice(0, 200)); p.kill('SIGINT'); await p.end;
  fr.forEach((f) => { f.closeAllConnections(); f.close(); });
}
// the Codespace: no notes about ports (the test has its own public address), and a download that failed is told by the starter (a failed
// postCreateCommand keeps postAttachCommand from running)
const dc = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '.devcontainer', 'devcontainer.json'), 'utf8')); ok(dc.postAttachCommand === 'node tools/auction-server/test-night.js' && /\|\| true$/.test(dc.postCreateCommand) && dc.otherPortsAttributes.onAutoForward === 'ignore', 'the Codespace starts the test night, whatever its setup did');
Promise.all([testAuction(), realAuction(), starter(), atHome()]).catch((e) => { fail++; console.log('FAIL', e.stack); }).then(() => { console.log((fail ? '❌' : '✅') + ' auction test night: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); });
