#!/usr/bin/env node
/* Checks a test auction (settings.test) on the server and its starter: the computer plays only the teams nobody has signed in
   to, by the same rules, and hands a team over when someone signs in; a team's private maxes stay private; problem reports;
   starting over keeps the passwords and sign-ins; none of it works in a real auction; and tools/auction-server/test-night.js
   with a stand-in for cloudflared (the real one isn't run here). Usage: node tools/test/check_auction_testnight.js */
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process'), os = require('os');
const A = require(path.join(__dirname, '..', '..', 'assets', 'js', 'auction-core.js'));
require(path.join(__dirname, '..', '..', 'assets', 'js', 'auction-bots.js'));
const SRV = path.join(__dirname, '..', 'auction-server'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-testnight-'));
const PORT = +process.env.PORT || 9000 + Math.floor(Math.random() * 200) * 3;
let pass = 0, fail = 0; const kids = [];
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < ms;) { const x = await f(); if (x) return x; await sleep(150); } return null; };
process.on('exit', () => kids.forEach((k) => { try { k.kill('SIGTERM'); } catch (e) { /* gone */ } }));   // (test-night.js then stops its own server)
const TEAMS = ['AA', 'BB', 'CC', 'DD', 'EE', 'FF'];
const doc = (test) => ({ id: 'tn', settings: { name: 'Test auction', openSecs: 180, extSecs: 45, nomPerTeam: 1, test, bots: test, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } },
  teams: TEAMS.map((t, i) => ({ t, name: 'Team ' + t, budget: 3000 + i * 100, spots: 5 })), pool: Array.from({ length: 60 }, (_, i) => ({ id: 'p' + i, n: 'Player ' + i, pos: 'C', nhl: 'TOR', age: 27, v: 100 + (i * 53) % 900 })) });
function run(port, dir) {
  const p = cp.spawn(process.execPath, [path.join(SRV, 'server.js'), '--port', String(port), '--dir', dir, '--tick-ms', '200'], { stdio: ['ignore', 'pipe', 'pipe'] }); kids.push(p);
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
  // a stand-in cloudflared: prints an address like the real one's; this process's fetch to it goes to the local server
  const port = PORT + 2, cf = path.join(TMP, 'cloudflared'), hook = path.join(TMP, 'hook.js');
  fs.writeFileSync(cf, '#!/usr/bin/env node\nif (process.argv[2] === "--version") { console.log("cloudflared version test"); process.exit(0); }\nconsole.error("INF Requesting new quick Tunnel on trycloudflare.com... https://api.trycloudflare.com/tunnel");\nsetTimeout(() => console.error("INF |  https://some-plain-words-here.trycloudflare.com  |"), 400);\nsetInterval(() => {}, 1000);\n', { mode: 0o755 });
  fs.writeFileSync(hook, 'const f = globalThis.fetch; globalThis.fetch = (u, o) => f(String(u).replace("https://some-plain-words-here.trycloudflare.com", "http://localhost:' + port + '"), o);');
  const go = (extra, env) => { const p = cp.spawn(process.execPath, ['--require', hook, path.join(SRV, 'test-night.js')].concat(extra, ['--port', String(port), '--dir', path.join(TMP, 'c')]), { stdio: ['ignore', 'pipe', 'pipe'], env: Object.assign({}, process.env, env) }); kids.push(p); p.out = ''; p.stdout.on('data', (d) => { p.out += d; }); p.stderr.on('data', (d) => { p.out += d; }); return p; };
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
// the Codespace: no notes about ports (the test has its own public address), and a download that failed is told by the starter (a failed
// postCreateCommand keeps postAttachCommand from running)
const dc = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '.devcontainer', 'devcontainer.json'), 'utf8')); ok(dc.postAttachCommand === 'node tools/auction-server/test-night.js' && /\|\| true$/.test(dc.postCreateCommand) && dc.otherPortsAttributes.onAutoForward === 'ignore', 'the Codespace starts the test night, whatever its setup did');
Promise.all([testAuction(), realAuction(), starter()]).catch((e) => { fail++; console.log('FAIL', e.stack); }).then(() => { console.log((fail ? '❌' : '✅') + ' auction test night: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); });
