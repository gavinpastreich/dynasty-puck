#!/usr/bin/env node
/* The auction room's own-goal checks: what one team could learn about another's private moves, act as somebody else, or
   break for everyone (tools/auction-server/server.js, assets/js/auction-core.js, assets/js/pages-auctionroom.js). Everything
   runs against servers this script starts on this machine. Each part is a hole that was found and closed.
   Usage: node tools/test/check_auction_security.js [first port, default 8960]   (about half a minute) */
'use strict';
const onAsk = require('./ask_kit');
const path = require('path'), fs = require('fs'), cp = require('child_process'), os = require('os'), http = require('http');
const A = require(path.join(__dirname, '..', '..', 'assets', 'js', 'auction-core.js'));
const SERVER = path.join(__dirname, '..', 'auction-server', 'server.js');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-aucsec-')), DIR = path.join(TMP, 'data');
const PORT = +process.argv[2] || +process.env.PORT || 8960, URL0 = 'http://127.0.0.1:' + PORT;
let pass = 0, fail = 0, proc = null, out = '', old = [];
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function start(extra, pre) {
  out = '';
  proc = cp.spawn(process.execPath, (pre || []).concat([SERVER, '--port', String(PORT), '--dir', DIR, '--tick-ms', '200', '--site', '--trust-proxy']).concat(extra || []), { stdio: ['ignore', 'pipe', 'pipe'] });
  proc.stdout.on('data', (d) => { out += d; }); proc.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(URL0 + '/api/status')).ok) return; } catch (e) { /* not yet */ } await sleep(100); }
  throw new Error('server did not start: ' + out);
}
const kill = (sig) => new Promise((r) => { if (!proc || proc.exitCode !== null || proc.signalCode) return r(); proc.once('exit', r); proc.kill(sig || 'SIGTERM'); });
async function call(method, p, tok, bodyObj, ip) {
  const h = {}; if (tok) h.Authorization = 'Bearer ' + tok; if (ip) h['X-Forwarded-For'] = ip;
  const r = await fetch(URL0 + p, { method, headers: h, body: bodyObj ? JSON.stringify(bodyObj) : undefined });
  const text = await r.text(); let j; try { j = JSON.parse(text); } catch (e) { j = {}; }
  return { code: r.status, j, text };
}
const act = (tok, a) => call('POST', '/api/act', tok, { a });

const TEAMS = ['ROO', 'SPG', 'T3', 'T4'];
const setupDoc = () => ({ id: 'sec', settings: { name: 'Security test', openSecs: 600, extSecs: 120, nomPerTeam: 3, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } },
  teams: TEAMS.map((t) => ({ t, name: 'Team ' + t, abbr: t, color: '#2255aa', budget: 5000, spots: 8 })),
  pool: Array.from({ length: 110 }, (x, i) => ({ id: 'p' + (i + 1), n: 'Player ' + (i + 1), pos: 'C', nhl: 'TOR', age: 25, v: 500 })) });

(async function main() {
  await start();
  for (let i = 0; i < 200 && !/SETUP KEY: /.test(out); i++) await new Promise((r) => setTimeout(r, 50));   // (it can answer before its first lines arrive here)
  const key = (/SETUP KEY: (\S+)/.exec(out) || [])[1];
  const su = (await call('POST', '/api/setup', null, { key, setup: setupDoc(), commishPassword: 'commish-secret-1' })).j, CM = su.token, tok = {};
  for (const t of TEAMS) tok[t] = (await call('POST', '/api/login', null, { team: t, password: su.passwords[t] })).j.token;
  ok(CM && TEAMS.every((t) => tok[t]), 'set up, everyone signed in');
  ok((await act(CM, { type: 'cm.start' })).code === 200, 'started');
  ok((await act(tok.ROO, { type: 'nominate', pid: 'p1', amt: 100 })).code === 200, 'a lot is up');

  // ---- a server started from the repository keeps its folder in it (that repository is public): git leaves each of them out
  { const root = path.join(__dirname, '..', '..'), src = fs.readFileSync(SERVER, 'utf8'), own = ['auction-data', 'draft-data', 'auction-test', 'auction-test-2'].filter((d) => cp.spawnSync('git', ['-C', root, 'check-ignore', '-q', d + '/access.json']).status === 1);
    ok(/process\.cwd\(\), ROOM \+ '-data'/.test(src) && !own.length, 'the rooms\' own folders are never committed with the site: ' + own.join(', ')); }

  // ---- a trade is the commissioner's to enter, and to take back
  const swap = { type: 'cm.trade', sides: [{ t: 'ROO', cap: [100] }, { t: 'SPG' }] }, no1 = await act(tok.ROO, swap), no2 = await act(null, swap), yes1 = await act(CM, swap), no3 = await act(tok.SPG, { type: 'cm.undo', trade: 'T1' }), yes2 = await act(CM, { type: 'cm.undo', trade: 'T1' });
  ok(!no1.j.ok && /commissioner/i.test(no1.j.err) && no2.code === 401 && yes1.j.ok && !no3.j.ok && yes2.j.ok, 'a trade: a manager can\'t enter one or take one back: ' + [no1.code, no1.j.err, no2.code, no3.code].join(' '));

  // ---- a private move (a max on someone not up yet) leaves no trace in anything another team, or anybody at all, can read
  {
    const pub = async () => { const s = (await call('GET', '/api/status')).j, b = (await call('GET', '/api/backups', CM)).j; return JSON.stringify([s.records, b.records]); };
    const n0 = await pub();
    for (let i = 0; i < 3; i++) await act(tok.SPG, { type: 'max', pid: 'p9', amt: 700 + 10 * i });
    ok((await pub()) === n0, 'three private max bids: no count anyone can read moved (' + n0 + ' -> ' + (await pub()) + ')');
    await act(tok.ROO, { type: 'nominate', pid: 'p2', amt: 100 });
    const lg = (await call('GET', '/api/log?after=0', tok.T3)).text, ex = (await call('GET', '/api/export', CM)).text;
    const tk = (await call('POST', '/api/ticket', tok.T3)).j.ticket, ctl = new AbortController(), r = await fetch(URL0 + '/api/events?ticket=' + tk, { signal: ctl.signal }), rd = r.body.getReader();
    let ev = ''; while (!/"log":\[.*\n\n/.test(ev)) ev += new TextDecoder().decode((await rd.read()).value); ctl.abort();
    // (g numbered every change, private ones too: a gap between two bids said how many max bids were set in between)
    ok(/"k":"open"/.test(lg) && !/"g":/.test(lg), 'the history has no move numbers in it'); ok(/"k":"open"/.test(ev) && !/"g":/.test(ev), '... nor the live stream'); ok(!/"(g|nq)":|"ng":[1-9]/.test(ex), '... nor the commissioner\'s download');
    const mx = ex.match(/.{0,40}(?<!\d)720(?!\d).{0,20}/);   // (the number itself: a time in milliseconds can have the digits in it)
    ok(!mx, '... which has no max bid in it' + (mx ? ': ' + mx[0] : ''));
    // what an undo would put back holds the max bids of that moment, and mn counts a team's private changes
    await act(tok.SPG, { type: 'max', pid: 'p1', amt: 930 }); await act(tok.T3, { type: 'bid', lot: 'L1', amt: 200 }); const ex2 = (await call('GET', '/api/export', CM)).text;
    ok(/"lots":\[\{/.test(ex2) && !/"(_u|q|mn|nq)":/.test(ex2) && !/(?<!\d)930(?!\d)/.test(ex2), '... nor one on a player who is up, in what an undo keeps' + (/.{30}"(_u|q|mn|nq)":.{30}|.{30}(?<!\d)930(?!\d).{20}/.exec(ex2) || [''])[0]);
    // who had a max on a player sold to somebody else: each team hears of its own only
    await act(tok.ROO, { type: 'max', pid: 'p3', amt: 640 }); await act(CM, { type: 'cm.assign', team: 'T3', pid: 'p3', amt: 700 }); const seen = {}; for (const k of ['ROO', 'T3', 'SPG']) seen[k] = (await call('GET', '/api/state', tok[k])).text; const ex3 = (await call('GET', '/api/export', CM)).text, all3 = (await call('GET', '/api/state', CM)).text;
    ok(/"gone":\["L\d+"\]/.test(seen.ROO) && !/"gone"|_mx/.test(seen.T3 + seen.SPG + all3 + ex3), 'a max on a player who went elsewhere: its own team is told, no other, and the download doesn\'t say it');
  }

  // ---- password guessing: an IPv6 visitor has a whole /64 of addresses to pick from, so they count as one
  {
    let last = 0; for (let i = 0; i < 12; i++) last = (await call('POST', '/api/login', null, { team: 'T4', password: 'guess' + i }, '2001:db8:7:9::' + (i + 1).toString(16))).code;
    ok(last === 429, 'wrong passwords from 12 addresses of one IPv6 network: limited (' + last + ')');
    ok((await call('POST', '/api/login', null, { team: 'T4', password: su.passwords.T4 }, '2001:db8:7:a::1')).code === 200, '... and the network next door isn\'t');
    ok((await call('GET', '/api/status', null, null, '2001:db8:7:9::5')).j.ip === '2001:db8:7:9::5', '/api/status still shows the whole address');
    ok((await call('GET', '/api/status', null, null, '192.0.2.1, 198.51.100.77')).j.ip === '198.51.100.77', 'an address the visitor made up isn\'t the one that counts: the proxy\'s is');
    // signing in costs the server a slow password check each time, the right password included
    let n = 0; for (let i = 0; i < 70; i++) if ((await call('POST', '/api/login', null, { team: 'T4', password: su.passwords.T4 }, '198.51.100.7')).code === 200) n++;
    ok(n >= 40 && n <= 60, 'signing in over and over with the right password: limited too (' + n + ' in a minute)');
  }

  // ---- one team can't fill the server's disk or take its time: a move is short, and a team's devices share a limit
  {
    const big = await act(tok.T3, { type: 'max', pid: 'p20', amt: 200, junk: 'x'.repeat(40000) });
    ok(big.code === 413, 'a team\'s move with 40 KB of junk in it: refused (' + big.code + ')');
    const q = await act(tok.T3, { type: 'queue', on: '', items: Array.from({ length: 100 }, (x, i) => ({ pid: 'p' + (i + 11), amt: 1000, n: 'x'.repeat(60) })) });
    ok(q.code === 200, 'a full nomination queue of 100 still goes through (' + q.code + ')');
    const long = Array.from({ length: 100 }, (x, i) => ({ pid: 'p' + (i + 11), amt: 1000 })), q2 = await act(tok.T3, { type: 'queue', on: '', items: long, was: { on: '', items: long } }); ok(q2.code === 200, '... and with the one it had, as a page sends it (' + q2.code + ')');
    const rec = fs.readFileSync(path.join(DIR, 'records.jsonl'), 'utf8').trim().split('\n');
    ok(rec.every((l) => l.length < 20000), 'no record is over 20 KB');
    const more = []; for (let i = 0; i < 6; i++) more.push((await call('POST', '/api/login', null, { team: 'T3', password: su.passwords.T3 }, '198.51.100.9')).j.token);
    let c429 = 0, c200 = 0;
    await Promise.all(more.map(async (tk) => { for (let i = 0; i < 50; i++) { const c = (await act(tk, { type: 'max', pid: 'p' + (30 + i), amt: 200 })).code; if (c === 429) c429++; else if (c === 200) c200++; } }));
    ok(c200 <= 150 && c429 >= 150, 'six devices of one team at once: ' + c200 + ' moves taken, ' + c429 + ' told to slow down');
    ok((await act(tok.SPG, { type: 'max', pid: 'p31', amt: 200 })).code === 200, '... and other teams aren\'t slowed by it');
  }

  // ---- the commissioner's moves always say so in the history: only the server itself can pause as "the server"
  {
    await act(CM, { type: 'cm.pause', why: 'The auction server was down for 3 minutes', auto: 1, back: Date.now() + 1000 });
    const v = (await call('GET', '/api/state', tok.T3)).j.view, L = (await call('GET', '/api/log?after=0', tok.T3)).j.log, e = L[L.length - 1];
    ok(v.paused && !v.paused.auto && !v.paused.back && e.k === 'pause' && e.cm === 1, 'a pause the commissioner\'s device calls the server\'s own is still the commissioner\'s (' + JSON.stringify(v.paused) + ')');
    ok((await act(CM, { type: 'cm.resume' })).code === 200, 'resumed');
  }

  // ---- the site's files (--site): a visitor who closes the page part way leaves nothing open on the server, and a file that
  // can't be read (gone between two steps, too many files open) doesn't stop the auction
  {
    const big = fs.readdirSync(path.join(__dirname, '..', '..', 'data')).map((f) => '/data/' + f).filter((f) => /\.js$/.test(f)).sort((a, b) => fs.statSync(path.join(__dirname, '..', '..', b)).size - fs.statSync(path.join(__dirname, '..', '..', a)).size)[0];
    const fds = () => fs.readdirSync('/proc/' + proc.pid + '/fd').length, n0 = fs.existsSync('/proc/self/fd') ? fds() : -1;
    if (n0 >= 0) {
      await Promise.all(Array.from({ length: 40 }, () => new Promise((res) => { const r = http.get({ port: PORT, path: big, agent: false }, (m) => { m.once('data', () => { r.destroy(); res(); }); }); r.on('error', res); })));
      await sleep(400); const n1 = fds();
      ok(n1 - n0 < 10, '40 downloads of ' + big + ' broken off: no files left open (' + n0 + ' -> ' + n1 + ')');
    }
    // every file the server keeps is for its own account only
    const open = fs.readdirSync(DIR).concat(fs.readdirSync(path.join(DIR, 'backups')).map((x) => 'backups/' + x)).filter((x) => fs.statSync(path.join(DIR, x)).mode & 0o077);
    ok(!open.length, 'nobody else on the machine can read the auction\'s files: ' + open.join(', '));
    await kill();
    const pre = path.join(TMP, 'gone.js'); fs.writeFileSync(pre, "const fs = require('fs'), o = fs.createReadStream; fs.createReadStream = (f, x) => o(/manifest\\.json$/.test(f) ? f + '.gone' : f, x);");
    await start([], ['-r', pre]);
    await fetch(URL0 + '/manifest.json').then((r) => r.text()).catch(() => {}); await sleep(200);
    ok(proc.exitCode === null && (await call('GET', '/api/state', tok.T3).catch(() => ({}))).code === 200, 'a site file that vanishes while it\'s sent doesn\'t stop the server');
    if (proc.exitCode === null) await kill();
    // --origin: only the league's own pages may read the answers
    await start(['--origin', 'https://a.example,https://b.example']);
    const from = async (o) => (await fetch(URL0 + '/api/hello', { headers: { Origin: o } })).headers.get('access-control-allow-origin');
    ok((await from('https://b.example')) === 'https://b.example' && (await from('https://evil.example')) === 'https://a.example', 'a page on another site can\'t read this server when it is told whose pages may');
    // the rest of this file: two sign-ins of T3 in the past, one not used for 121 days and thirty used since
    await kill();
    const F = path.join(DIR, 'access.json'), ac = JSON.parse(fs.readFileSync(F, 'utf8')), id = (x) => require('crypto').createHash('sha256').update(x).digest('hex'), was = (d) => ({ t: 'T3', c: false, at: Date.now() - 200 * 864e5, used: Date.now() - d * 864e5, ua: '' });
    old = Array.from({ length: 32 }, (x, i) => 'an-old-device-of-team-three-' + i); old.forEach((x, i) => { ac.sessions[id(x)] = was(i ? 32 - i : 121); });
    fs.writeFileSync(F, JSON.stringify(ac)); await start();
  }

  // ---- signing a device out ends it at once: a move it had half sent doesn't go through after
  {
    const late = (await call('POST', '/api/login', null, { team: 'SPG', password: su.passwords.SPG })).j.token, b = JSON.stringify({ a: { type: 'chat', text: 'sent after the sign-out' } });
    const code = new Promise((res, rej) => {
      const r = http.request({ port: PORT, path: '/api/act', method: 'POST', headers: { Authorization: 'Bearer ' + late, 'Content-Length': b.length } }, (m) => { m.resume(); res(m.statusCode); });
      r.on('error', rej); r.write(b.slice(0, 5));
      setTimeout(async () => { await call('POST', '/api/logout', late, {}); r.end(b.slice(5)); }, 300);
    });
    ok((await code) === 401, 'a move finished after its device was signed out: 401 (' + (await code) + ')');
    ok((await call('GET', '/api/log?after=0', tok.T3)).text.indexOf('sent after the sign-out') < 0, '... and it isn\'t in the history');
  }

  // ---- the exports: a name or reason that starts like a formula is text in Google Sheets and Excel, not a formula
  {
    const rows = [['=HYPERLINK("https://evil.example","x")', '+1+1', '-2+3', '@SUM(A1)', '\t=1+1', '-1.50', '+3', 'Player 5', '=1', -2.5]];
    const csv = A.toCsv(rows), tsv = A.toTsv(rows), starts = tsv.trim().split('\t').map((x) => x.charAt(0));
    ok(/^"'=HYPERLINK/.test(csv) && csv.indexOf(",'+1+1,'-2+3,'@SUM(A1),") > 0, 'CSV: ' + csv.trim());
    ok(starts.every((c, i) => /[=@]/.test(c) === false && (!/[+-]/.test(c) || i === 5 || i === 6 || i === 9)) && /\t-1\.50\t\+3\tPlayer 5\t/.test(tsv), 'copied for Google Sheets: numbers as they were, formulas as text: ' + tsv.trim());
  }

  // ---- a team can see how many devices are signed in as it (somebody with its first password would be one more)
  {
    const n = (await call('GET', '/api/me', tok.SPG)).j.devices, extra = (await call('POST', '/api/login', null, { team: 'SPG', password: su.passwords.SPG }, '198.51.100.20')).j.token;
    ok(n >= 1 && (await call('GET', '/api/me', tok.SPG)).j.devices === n + 1 && !('devices' in (await call('GET', '/api/me', CM)).j), 'one more device signed in as the team: ' + n + ' -> ' + (n + 1));
    await call('POST', '/api/logout', extra, {});
  }

  // ---- who may do what: every request, from nobody, from a view-only device and from a team. A team that asks for something
  // of the commissioner's is refused, and nothing has changed
  {
    const wl = (await call('POST', '/api/watch-link', CM, {})).j, W = (await call('POST', '/api/watch', null, { key: wl.key })).j.token, bk = async () => (await call('GET', '/api/backups', CM)).j.backups.map((x) => x.file), b0 = await bk(), off = [];
    const rows = [['GET', 'state', 401, 200, 200], ['GET', 'pool', 401, 200, 200], ['GET', 'log', 401, 200, 200], ['GET', 'results.csv', 401, 200, 200], ['GET', 'history.csv', 401, 200, 200], ['GET', 'me', 401, 200, 200],
      ['GET', 'alerts', 401, 403, 200], ['GET', 'events', 401, 401, 401], ['GET', 'devices', 403, 403, 403], ['GET', 'reports', 403, 403, 403], ['GET', 'my-reports', 401, 403, 200], ['POST', 'report-done', 403, 403, 403, { at: 1, done: true }], ['GET', 'refused', 403, 403, 403], ['GET', 'backups', 403, 403, 403], ['GET', 'export', 403, 403, 403],
      ['POST', 'since', 401, 200, 200], ['POST', 'ticket', 401, 200, 200], ['POST', 'moved', 401, 403, 200, { mid: 'who-may-do-what' }], ['POST', 'act', 401, 403, 200, { a: { type: 'chat', text: 'hello' } }], ['POST', 'report', 401, 403, 400, {}], ['POST', 'alerts', 401, 403, 400, {}],
      ['POST', 'password', 401, 401, 403, { old: 'x', password: 'somebody-elses' }], ['POST', 'elevate', 401, 403, 403, { password: 'x' }], ['POST', 'setup', 403, 403, 403, { key, setup: setupDoc(), confirm: 'START OVER' }],
      ['POST', 'watch-link', 403, 403, 403, {}], ['POST', 'team-password', 403, 403, 403, { team: 'T4' }], ['POST', 'commish-password', 403, 403, 403, { old: 'commish-secret-1', password: 'mine-from-now-on' }], ['POST', 'test-reset', 403, 403, 403, {}], ['POST', 'backup-now', 403, 403, 403, {}], ['POST', 'remind', 403, 403, 403, {}], ['POST', 'restore', 403, 403, 403, { file: b0[0] }]];
    for (const r of rows) for (let i = 0; i < 3; i++) { const c = (await call(r[0], '/api/' + r[1], [null, W, tok.T3][i], r[5])).code; if (c !== r[2 + i]) off.push(['nobody', 'a watcher', 'a team'][i] + ' ' + r[1] + ': ' + c); }
    ok(!off.length, 'who may do what, ' + 3 * rows.length + ' requests: ' + (off.join('; ') || 'as it should be'));
    ok((await call('GET', '/api/me', W)).code === 200 && (await call('POST', '/api/login', null, { team: 'T4', password: su.passwords.T4 }, '198.51.100.30')).code === 200 && (await call('GET', '/api/devices', CM)).code === 200 && (await bk()).join() === b0.join(), '... and nothing changed: the view-only link, a team\'s password, the commissioner, the backups');
    // a view-only link has no moves to ask about: what it asked was kept on the server's disk, a line each, and pushed the teams' own moves out of the list
    const late = () => { try { return fs.readFileSync(path.join(DIR, 'late.jsonl'), 'utf8').split('\n').length; } catch (e) { return 0; } }, l0 = late();
    for (let i = 0; i < 10; i++) await call('POST', '/api/moved', W, { mid: 'made-up-' + i }); ok(late() === l0, 'a view-only link leaves nothing on the server\'s disk (' + (late() - l0) + ' lines more)');
    ok((await call('POST', '/api/restore', CM, { file: '../state.json' })).code === 400, 'only a file in the backups can be put back');
    // the commissioner's password given on a view-only device makes it the commissioner's: turning the link off leaves it in
    const up = (await call('POST', '/api/elevate', W, { password: 'commish-secret-1' }, '198.51.100.31')).code; await call('POST', '/api/watch-link', CM, { off: true });
    ok(up === 200 && (await act(W, { type: 'chat', text: 'from the laptop that was watching' })).code === 200, 'a view-only device where the commissioner signs in can take part, and stays in');
    ok((await call('POST', '/api/watch', null, { key: wl.key })).code === 403, '... and the link that was turned off opens nothing');
    // a commissioner without a team who signs out "everywhere" is the only one out (every device without a team was)
    const again = await call('POST', '/api/logout', W, { all: true });
    ok(again.j.signedOut === 1 && (await call('GET', '/api/me', CM)).code === 200, 'the commissioner\'s other devices stay in when one signs out: ' + again.j.signedOut);
  }

  // ---- guessing: after eight wrong ones (twenty for a view-only link) even the right one has to wait, wherever a password is asked
  {
    const wl = (await call('POST', '/api/watch-link', CM, {})).j, T3 = su.passwords.T3, dev = (await call('POST', '/api/login', null, { team: 'T4', password: su.passwords.T4 }, '198.51.100.33')).j.token, rows = [['login', null, 8, { team: 'T4', password: 'x' }, { team: 'T4', password: su.passwords.T4 }], ['elevate', dev, 8, { password: 'x' }, { password: 'commish-secret-1' }],
      ['commish-password', CM, 8, { old: 'x', password: 'long-enough-1' }, { old: 'commish-secret-1', password: 'commish-secret-1' }], ['password', tok.T3, 8, { old: 'x', password: 'long-enough-1' }, { old: T3, password: T3 }], ['watch', null, 20, { key: 'x' }, { key: wl.key }]];
    for (const [p, tk, n, wrong, right] of rows) {
      const c = []; for (let i = 0; i < n; i++) c.push((await call('POST', '/api/' + p, tk, wrong, '203.0.113.5')).code);
      const last = (await call('POST', '/api/' + p, tk, right, '203.0.113.5')).code, else_ = (await call('POST', '/api/' + p, tk, right, '203.0.113.6')).code;
      ok(c.every((x) => x === 403) && last === 429 && else_ === 200, 'guessing at ' + p + ': ' + n + ' tries, then it waits (' + last + '), and only there (' + else_ + ')');
    }
    // a new password from the commissioner works at once, on the device that was locked out too
    const np = (await call('POST', '/api/team-password', CM, { team: 'T4' })).j.password, a = (await call('POST', '/api/login', null, { team: 'T4', password: np }, '203.0.113.5')).code;
    ok(a === 200 && (await call('POST', '/api/login', null, { team: 'T4', password: su.passwords.T4 }, '203.0.113.7')).code === 403, 'a team locked out by its own guesses gets a new password, and it works there and then (' + a + ')'); su.passwords.T4 = np;
    let n = 0; for (let i = 0; i < 40; i++) if ((await call('POST', '/api/watch', null, { key: wl.key }, '203.0.113.8')).code === 200) n++;
    ok(n === 30, 'a view-only link opened over and over from one place: 30 an hour (' + n + ')'); await call('POST', '/api/watch-link', CM, { off: true });
    n = 0; for (let i = 0; i < 20; i++) if ((await act(tok.SPG, { type: 'chat', text: 'line ' + i })).code === 200) n++;
    ok(n === 15 && (await act(tok.SPG, { type: 'max', pid: 'p40', amt: 200 })).code === 200, 'the chat: 15 lines a minute for a team, and its bids go on (' + n + ')');
  }

  // ---- a team's devices: signed out one by one, all at once, by a new password, after 120 days, past the thirtieth
  {
    const inn = async (t) => (await call('GET', '/api/me', t)).code === 200, dev = async (t, i) => (await call('POST', '/api/login', null, { team: t, password: su.passwords[t] }, '198.51.100.4' + i)).j.token;
    ok(!(await inn(old[0])) && (await inn(old[31])), 'a device not used for 120 days is signed out; one used yesterday isn\'t');
    const n0 = (await call('GET', '/api/me', tok.T3)).j.devices, a = await dev('T3', 0);
    ok(n0 > 30 && (await call('GET', '/api/me', a)).j.devices === 30 && !(await inn(old[1])) && (await inn(old[31])) && (await inn(tok.T3)), 'past thirty devices the ones not used the longest are out (' + n0 + ' before)');
    const b = await dev('T3', 1); await call('POST', '/api/logout', a, {});
    ok(!(await inn(a)) && (await inn(b)) && (await inn(tok.T3)), 'signing one device out leaves the team\'s others in');
    const pw = await call('POST', '/api/password', b, { old: su.passwords.T3, password: 'our-own-password-3', others: true }, '198.51.100.42'); su.passwords.T3 = 'our-own-password-3';
    ok(pw.j.signedOut === 28 && (await inn(b)) && !(await inn(tok.T3)) && !(await inn(old[31])), 'a new password "and sign the others out": they are, this one isn\'t (' + pw.j.signedOut + ')');
    const c = await dev('T3', 3), all = await call('POST', '/api/logout', b, { all: true });
    ok(all.j.signedOut === 2 && !(await inn(b)) && !(await inn(c)) && (await inn(tok.SPG)), 'signed out everywhere: all of the team\'s, nobody else\'s'); tok.T3 = await dev('T3', 4);
    // a manager who also has the commissioner's tools isn't put out by giving their own team a new password
    const both = await dev('ROO', 5); await call('POST', '/api/elevate', both, { password: 'commish-secret-1' }, '198.51.100.45');
    const np = await call('POST', '/api/team-password', both, { team: 'ROO' }); su.passwords.ROO = np.j.password;
    ok(np.code === 200 && (await inn(both)) && !(await inn(tok.ROO)), 'the commissioner gives their own team a new password: the team\'s devices are out, the one with the commissioner\'s tools isn\'t');
    const dv = (await call('GET', '/api/devices', both)).j.devices.filter((d) => d.me);
    ok(dv.length === 1 && dv[0].t === 'ROO' && dv[0].c === true, 'the device list says which one is this one: ' + JSON.stringify(dv.map((d) => [d.t, d.c])));
    await call('POST', '/api/logout', both, {}); tok.ROO = await dev('ROO', 6);
  }

  // ---- the live stream: its ticket opens it once, a device has six at most, and a quiet one says it is alive
  {
    const opened = [], open = async (tk, ticket) => {
      const t = ticket || (await call('POST', '/api/ticket', tk)).j.ticket, x = { ticket: t, text: '', ctl: new AbortController() }, r = await fetch(URL0 + '/api/events?ticket=' + t, { signal: x.ctl.signal });
      x.code = r.status; opened.push(x); if (r.status !== 200) return x;
      (async () => { const d = r.body.getReader(), dec = new TextDecoder(); try { for (;;) { const m = await d.read(); if (m.done) break; x.text += dec.decode(m.value); } x.done = true; } catch (e) { /* let go */ } })(); return x;
    };
    const until = async (f, ms) => { const t = Date.now(); while (!f() && Date.now() - t < (ms || 3000)) await sleep(30); return f(); };
    const a = await open(tok.T3), again = await open(null, a.ticket);
    ok(a.code === 200 && again.code === 401, 'a ticket opens the live stream once: the address of a stream found later opens nothing (' + again.code + ')');
    for (let i = 0; i < 6; i++) await open(tok.T3);
    ok((await until(() => a.done)) && opened.filter((x) => x.code === 200 && !x.done).length === 6, 'a seventh room open on one device closes its first');
    const boss = await open(CM), n0 = +(/"reports":(\d+)/.exec(await until(() => boss.text)) || [])[1];
    await call('POST', '/api/report', tok.SPG, { text: 'the clock looks wrong' });
    ok(await until(() => boss.text.indexOf('"reports":' + (n0 + 1)) > 0), 'a problem report shows in the commissioner\'s open room at once');
    ok(await until(() => /event: hb\ndata: \d{13}\n/.test(boss.text), 8000), 'a quiet stream says every few seconds that it is alive');
    opened.forEach((x) => x.ctl.abort());
  }

  // ---- a link can name any server, so nothing a server sends may run as page code, and a link can't quietly take over a
  // device that is signed in (needs Playwright; the rest of this file doesn't)
  {
    const X = '"><img src=x onerror="window.__x=(window.__x||0)+1">', c = A.fromServer(JSON.stringify({ n: '3' + X, tok: { A: X, ['k' + X]: 1 }, ch: [[X]], x: 'he said "<b>"', v: 5, f: null, t: true }));
    ok(!/[<>"]/.test([c.n, c.tok.A, c.ch[0][0]].concat(Object.keys(c.tok)).join('')) && c.x === 'he said "<b>"' && c.v === 5 && c.f === null && c.t === true, 'an answer from a server: no page code outside the free text: ' + JSON.stringify(c));
    let chromium = null; try { chromium = require('playwright').chromium; } catch (e) { console.log('(no Playwright here: the browser part is left out)'); }
    if (chromium) await hostile(chromium, X);
  }
  // somebody else's server, one port up: an auction in full swing (or waiting to open) with page code in every text and in
  // the numbers the pages draw most
  async function hostile(chromium, X) {
    const T0 = Date.now(), base = setupDoc(); base.settings.name = 'X' + X.slice(0, 50); base.settings.caps = [6000, 6000, 6000]; base.teams.forEach((t) => { t.cap = { com: [100, 50], adj: [0] }; });
    base.calls = [{ id: 'e1', t: 'ROO', n: 'Kept Player', pos: 'C', kind: 'elc', sal: 150, opts: [[2, 250], [3, 400]], proj: 2, v: 300, base: { c: [250, 250], sp: 1 } }, { id: 'e2', t: 'SPG', n: 'Other Player', pos: 'D', kind: 'rfa', sal: 150, opts: [[2, 250]], proj: 0, v: 300, base: { c: [0, 0], sp: 0 } }];
    const go = (S, by, a) => { const r = A.apply(S, { at: S._t = (S._t || T0) + 1000, by, a }); if (!r.ok) throw new Error(a.type + ': ' + r.err); };
    const mk = (live) => {
      const S = A.create(JSON.parse(JSON.stringify(base)), T0), cm = { c: 1 }, roo = { t: 'ROO' }, spg = { t: 'SPG' };
      go(S, roo, { type: 'call', pid: 'e1', y: 2 }); go(S, spg, { type: 'chat', text: 'hi ' + X }); go(S, cm, { type: 'chat', text: 'note ' + X, note: 1 });
      if (!live) return S;
      go(S, cm, { type: 'cm.start', force: true });
      for (let i = 1; i < 6; i++) go(S, i % 2 ? roo : spg, { type: 'nominate', pid: 'p' + i, amt: 100 });
      go(S, spg, { type: 'bid', lot: 'L1', amt: 150 }); go(S, cm, { type: 'cm.undo', lot: 'L1', why: 'w' + X }); go(S, cm, { type: 'cm.void', lot: 'L5', why: 'v' + X });
      go(S, cm, { type: 'cm.assign', team: 'T3', pid: 'p50', amt: 300, why: 's' + X }); go(S, cm, { type: 'cm.unsell', lot: S.done[S.done.length - 1].id, why: 'u' + X });
      go(S, cm, { type: 'cm.assign', team: 'T3', pid: 'p51', amt: 300, why: 's' + X }); go(S, cm, { type: 'cm.trade', sides: [{ t: 'T3', pids: ['p51'], cap: [10] }, { t: 'ROO' }], note: 't' + X }); go(S, cm, { type: 'cm.trade', sides: [{ t: 'ROO', cap: [10] }, { t: 'SPG' }], note: 't' + X }); go(S, cm, { type: 'cm.undo', trade: 'T2', why: 'b' + X });
      go(S, cm, { type: 'cm.pause', why: 'p' + X });
      return S;
    };
    const both = { setup: mk(false), live: mk(true) }; let at = 'live';
    const view = () => { const v = JSON.parse(JSON.stringify(A.view(both[at], 'ROO'))); v.me = { t: 'ROO', c: true }; v.now = Date.now(); v.teams.forEach((t) => { t.name += X; }); v.lots.forEach((l) => { l.n += X; }); Object.keys(v.tok).forEach((t) => { v.tok[t] += X; });
      v.reports = '2' + X; if (at === 'live') { v.settings.test = v.settings.bots = true; v.bots = ['T3', 'T4' + X]; } return v; };
    const evil = http.createServer((req, res) => {
      const p = req.url.split('?')[0], j = (o) => { res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type' }); res.end(JSON.stringify(o)); };
      if (req.method === 'OPTIONS') return j({});
      if (p === '/api/hello') return j({ ok: true, server: 'dynasty-puck-auction', setup: true, name: 'Same name' + X, status: 'live', teams: base.teams.map((t) => ({ t: t.t + X, name: t.name + X })) });
      if (p === '/api/watch') return j({ ok: true, token: 'e'.repeat(40), me: { t: null, c: false } });
      if (p === '/api/state') return j({ ok: true, view: view() });
      if (p === '/api/pool') { const P = JSON.parse(JSON.stringify(both[at].pool)); Object.keys(P).forEach((k) => { P[k].n += X; P[k].pos += X; P[k].nhl += X; }); return j({ ok: true, pv: both[at].pv, pool: P }); }
      if (p === '/api/log') return j({ ok: true, log: both[at].log, seq: both[at].seq, more: false });
      if (p === '/api/devices') return j({ ok: true, devices: [{ t: 'ROO', at: T0, used: T0, ua: 'ua' + X }], alerts: { web: false, mail: false }, pwChanged: {}, watch: 0 });
      if (p === '/api/reports') { reps++; return j({ ok: true, reports: [{ at: T0, t: 'ROO' + X, c: 0, text: 'r' + X, page: '#/auction-' + X, live: 'l' + X, err: X, size: X, ua: X, v: 1 }] }); }
      if (p === '/api/backups') return j({ ok: true, records: '5' + X, backups: [{ file: 'auction-' + X + '.json', at: T0, size: 1 }] });
      return j({ ok: false, err: 'no' + X });
    });
    await new Promise((r) => evil.listen(PORT + 1, '127.0.0.1', r));
    const EV = 'http://127.0.0.1:' + (PORT + 1), browser = await chromium.launch(), pg = await (await browser.newContext({ viewport: { width: 1200, height: 900 }, serviceWorkers: 'block' })).newPage(), asked = [];
    let yes = false, reps = 0; onAsk(pg, (d) => { asked.push(d.message()); if (yes) d.accept(); else d.dismiss(); });
    try {
      // the setup link holds the setup key: the form gets it, the address bar (and what's shared from it) doesn't keep it
      await pg.goto(URL0 + '/#/auction-setup?server=' + encodeURIComponent(URL0) + '&key=the-setup-key&test=1'); await pg.waitForSelector('#aur-skey', { state: 'attached' });
      const had = async () => [await pg.inputValue('#aur-skey'), await pg.evaluate(() => location.hash)], k1 = await had(); await pg.evaluate(() => DP.render()); await pg.waitForSelector('#aur-skey', { state: 'attached' }); const k2 = await had();
      ok(k1[0] === 'the-setup-key' && k2[0] === 'the-setup-key' && !/the-setup-key/.test(k1[1] + k2[1]) && /&test=1/.test(k2[1]), 'the setup key goes from the link into the form and out of the address: ' + JSON.stringify([k1, k2]));
      await pg.goto(URL0 + '/#/auction-setup'); await pg.waitForSelector('#aur-lt');
      await pg.selectOption('#aur-lt', 'ROO'); await pg.fill('#aur-lp', su.passwords.ROO); await pg.click('#aur-lf2 button'); await pg.waitForFunction(() => DP.AU.live === 'live');
      await pg.evaluate(() => { location.hash = '#/auction-setup'; });
      ok(await pg.waitForSelector('#aur-devs', { timeout: 6000 }).then(() => true, () => false), 'the sign-in page says how many devices the team has: ' + await pg.textContent('#aur-devs').catch(() => ''));
      await pg.evaluate(() => { location.hash = '#/auction-room'; }); await pg.waitForTimeout(200);
      const link = '#/auction-setup?server=' + encodeURIComponent(EV) + '&watch=abc', conn = () => pg.evaluate(() => [DP.AU.conn.url, (DP.AU.conn.me || {}).t]);
      await pg.evaluate((h) => { location.hash = h; }, link); await pg.waitForTimeout(1200);
      ok(asked.length === 1 && asked[0].indexOf('127.0.0.1:' + (PORT + 1)) > 0 && (await conn()).join() === URL0 + ',ROO', 'a view-only link to another server asks first, and "no" leaves the device signed in as its team (' + asked.length + ' asked, ' + (await conn()).join() + ')');
      yes = true; await pg.evaluate(() => { location.hash = '#/auction-room'; }); await pg.waitForTimeout(200); await pg.evaluate((h) => { location.hash = h; }, link);
      await pg.waitForFunction((u) => DP.AU.conn.url === u && DP.AU.v, EV);
      for (at of ['live', 'setup']) {
        await pg.evaluate(() => { DP.AU.v = null; DP.AU.log = []; DP.AU.seq = 0; DP.AU.pv = -1; DP.AU.start(); }); await pg.waitForFunction((s) => DP.AU.v && DP.AU.v.status === s && DP.AU.log.length, at);
        for (const p of ['room', 'board', 'log', 'results', 'teams', 'rules', 'market', 'calls', 'admin', 'setup']) {
          await pg.evaluate((x) => { location.hash = '#/auction-' + x; }, p); await pg.waitForTimeout(250);
          await pg.evaluate(() => { document.querySelectorAll('details').forEach((d) => { d.open = true; }); const b = document.querySelector('[data-srv=devices]'), k = document.querySelector('[data-srv=backups]'); if (b) b.click(); if (k) k.click(); }); await pg.waitForTimeout(150);
        }
        ok(!(await pg.evaluate(() => window.__x)) && reps > 0, 'page code in a server\'s answers never runs on any auction page (' + at + '): ' + (await pg.evaluate(() => window.__x || 0)));
      }
      // signed out, a link to a server this device never used says so beside the password box
      await pg.evaluate(() => { location.hash = '#/auction-setup'; }); await pg.waitForSelector('[data-si=out]'); await pg.click('[data-si=out]'); await pg.waitForTimeout(300);
      await pg.evaluate(() => { location.hash = '#/auction-room'; }); await pg.waitForTimeout(200);
      await pg.evaluate((h) => { location.hash = h; }, '#/auction-setup?server=' + encodeURIComponent('http://localhost:' + (PORT + 1))); await pg.waitForSelector('#aur-lp');
      ok(/different server/.test(await pg.textContent('#aur-si')), 'a sign-in link to a server this device hasn\'t used says so');
      ok(!(await pg.evaluate(() => window.__x)), '... and its team list runs nothing');
    } finally { await browser.close(); evil.close(); evil.closeAllConnections(); }
  }

  // ---- the test auction's extras (computer players, one-tap start over, problem reports) can't reach a real auction
  {
    const S = A.create(Object.assign(setupDoc(), { settings: Object.assign(setupDoc().settings, { test: true, bots: true }) }), Date.now()), f = 'auction-2020-01-01T00-00-00-000Z-v1-setup.json', id = (await call('GET', '/api/state', CM)).j.view.created;
    fs.writeFileSync(path.join(DIR, 'backups', f), JSON.stringify(S));
    const r = await call('POST', '/api/restore', CM, { file: f }), v = (await call('GET', '/api/state', CM)).j.view;
    ok(r.code === 409 && v.created === id && !v.settings.test && v.bots === undefined, 'a backup from an earlier test can\'t replace the real auction (the computer would bid for teams): ' + r.code + ' ' + r.j.err);
    fs.unlinkSync(path.join(DIR, 'backups', f));
    ok((await call('POST', '/api/test-reset', CM, {})).code === 409, 'the real auction can\'t be started over with one tap');
    let n = 0; for (let d = 0; d < 3; d++) { const t = (await call('POST', '/api/login', null, { team: 'T4', password: su.passwords.T4 }, '10.9.0.' + d)).j.token; for (let i = 0; i < 6; i++) if ((await call('POST', '/api/report', t, { text: 'x' })).code === 200) n++; }
    ok(n === 10, 'problem reports: ten per ten minutes for a team, however many devices it signs in (' + n + ' of 18)');
  }

  // ---- a lost commissioner password: whoever runs the server makes a new one, and the old one and its devices are out
  {
    const ex = (await call('POST', '/api/elevate', tok.ROO, { password: 'commish-secret-1' })).j, dev = async (t) => (await call('POST', '/api/login', null, { team: t, password: su.passwords[t] }, '10.9.1.1')).j.token, off = [await dev('T4'), await dev('T3'), await dev('T3')];
    await call('POST', '/api/logout', off[0], {}); await call('POST', '/api/logout', off[1], { all: true }); await kill();
    const r = cp.spawnSync(process.execPath, [SERVER, '--dir', DIR, '--new-commish-password'], { encoding: 'utf8' }), pw = (/PASSWORD: (\S+)/.exec(r.stdout) || [])[1];
    await start();
    ok((await Promise.all(off.map((t) => call('GET', '/api/me', t)))).every((x) => x.code === 401), 'a device signed out, and every device of a team (a lost phone), are still out after the server starts again');
    ok(ex.me.c && r.status === 0 && pw && (await call('POST', '/api/login', null, { team: '*commish*', password: pw })).code === 200 && (await call('POST', '/api/login', null, { team: '*commish*', password: 'commish-secret-1' })).code === 403, 'a new commissioner password from the server: it works, the old one doesn\'t');
    // (typed on a phone in the middle of the auction: in small letters, without the dashes. A team's could be, the commissioner's was "wrong")
    { const tm = (await call('POST', '/api/login', null, { team: 'SPG', password: su.passwords.SPG }, '10.9.1.2')).j.token, typed = [pw.toLowerCase().replace(/-/g, ''), pw.toLowerCase().replace(/-/g, ' ')], r2 = []; for (const x of typed) r2.push((await call('POST', '/api/login', null, { team: '*commish*', password: x }, '10.9.1.2')).code); r2.push((await call('POST', '/api/elevate', tm, { password: typed[0] }, '10.9.1.2')).code, (await call('POST', '/api/elevate', tm, { password: pw.slice(0, -1) }, '10.9.1.2')).code);
      ok(r2.join() === '200,200,200,403', '... typed in small letters, without the dashes or with spaces, it works too: ' + r2); }
    ok((await call('GET', '/api/devices', CM)).code === 403 && (await call('GET', '/api/devices', tok.ROO)).code === 403 && (await call('GET', '/api/me', tok.ROO)).j.me.t === 'ROO', '... the old commissioner devices lost the tools, and a team stays signed in as its team');
    ok((await call('POST', '/api/login', null, { team: 'SPG', password: su.passwords.SPG })).code === 200, '... and the teams\' passwords are what they were');
    // ---- started over (the last thing here): the auction before it is in the backups, and nobody who was signed in still is
    const cm2 = (await call('POST', '/api/login', null, { team: '*commish*', password: pw })).j.token, wl = (await call('POST', '/api/watch-link', cm2, {})).j.key; await act(tok.SPG, { type: 'bid', lot: 'L1', amt: 1 });
    const v0 = (await call('GET', '/api/state', cm2)).j.view.v, rf = (await call('GET', '/api/refused', cm2)).j.refused.length, so = (await call('POST', '/api/setup', cm2, { key, setup: Object.assign(setupDoc(), { teams: setupDoc().teams.slice(0, 3).concat([{ t: 'T5', name: 'Team T5', abbr: 'T5', color: '#2255aa', budget: 5000, spots: 8 }]) }), confirm: 'START OVER' })).j;
    const bk = (await call('GET', '/api/backups', so.token)).j.backups.map((x) => x.file).find((x) => /-before-start-over\.json$/.test(x)), kept = bk ? JSON.parse(fs.readFileSync(path.join(DIR, 'backups', bk), 'utf8')) : null, out1 = await call('GET', '/api/state', tok.SPG);
    ok(so.ok && kept && kept.log.length > 10 && kept.v >= v0, 'started over: the auction before it is in the backups, whole');
    ok(out1.code === 401 && /set up again.*with the new password/.test(out1.j.err) && (await call('GET', '/api/state', cm2)).code === 401 && (await call('POST', '/api/watch', null, { key: wl })).code === 403 && (await call('POST', '/api/login', null, { team: 'SPG', password: su.passwords.SPG })).code === 403, '... every sign-in, view-only link and password of the one before is done with: ' + out1.j.err);
    ok((await call('GET', '/api/state', so.token)).j.view.v > v0, '... and every room still open sees it as newer than what it has');
    ok(rf > 0 && (await call('GET', '/api/refused', so.token)).j.refused.length === 0, '... and the bids refused in it aren\'t listed under the new one (' + rf + ')');
    // put back after all: one of its teams isn't in the new one, so this server has no password for it. The commissioner makes it one
    const v1 = (await call('GET', '/api/state', so.token)).j.view.v, rs = await call('POST', '/api/restore', so.token, { file: bk }), none = await call('POST', '/api/login', null, { team: 'T4', password: '' }), np = (await call('POST', '/api/team-password', so.token, { team: 'T4' })).j;
    ok(rs.code === 200 && rs.j.v > v1 && rs.j.v > kept.v && none.code === 403 && np.ok && (await call('POST', '/api/login', null, { team: 'T4', password: np.password })).code === 200, 'the auction before it put back: newer than what any room has, and a team with no password gets one from the commissioner: ' + JSON.stringify([rs.code, rs.j.err, none.code, np.ok, np.err]));
  }

  // ---- a page gone wild asks "anything new?" 3,000 times a minute from one address, then it waits. Those questions have a count
  // of their own (a bid is never the one refused for them), and other addresses don't notice
  {
    const ag = new http.Agent({ keepAlive: true, maxSockets: 40 }), one = (m, p, ip) => new Promise((r) => http.request(URL0 + p, { method: m, agent: ag, headers: { 'X-Forwarded-For': ip } }, (x) => { x.resume(); x.on('end', () => r(x.statusCode)); }).on('error', () => r(0)).end());
    const t0 = Date.now(), n = {}; let k = 0; await Promise.all(Array.from({ length: 40 }, async () => { while (k < 3010) { k++; const c = await one('POST', '/api/since', '10.9.9.9'); n[c] = (n[c] || 0) + 1; } }));
    const bid = await one('GET', '/api/hello', '10.9.9.9'), next = await one('POST', '/api/since', '10.9.9.10'); ag.destroy();
    ok(Date.now() - t0 > 55e3 || (n[401] === 3000 && n[429] === 10 && bid === 200 && next === 401), 'more than 3,000 questions a minute from one address wait, and nothing else does: ' + JSON.stringify([n, bid, next]));
  }

  // ---- HQ's update before the opening sets every team's cap space: the history says whose moved, and by how much
  {
    const T0 = Date.now(), cap = (n) => ({ com: [n, 0], adj: [0] }), doc = setupDoc(); doc.settings.caps = [9000, 9000]; doc.teams.forEach((t) => { t.cap = cap(4000); });
    const S = A.create(doc, T0), teams = TEAMS.map((t, i) => ({ t, spots: i === 1 ? 7 : 8, cap: cap(i === 0 ? 2500 : 4000) }));
    const r = A.apply(S, { at: T0 + 1000, by: { c: 1 }, a: { type: 'cm.sync', teams, pool: doc.pool, caps: [9000, 9000] } }), x = S.log[S.log.length - 1].x;
    ok(r.ok && /Team ROO \$50\.0M → \$65\.0M; Team SPG open spots 8 → 7\)/.test(x), 'an HQ update names the teams it changed: ' + (r.err || x));
  }

  // whose address the limits count, for each kind of front in docs/AUCTION_ROOM.md: one the visitor writes in the request themselves never counts
  {
    const seen = async (name, args, H, want) => {
      const D = fs.mkdtempSync(path.join(TMP, 'ip-')), P = PORT + 2, p = cp.spawn(process.execPath, [SERVER, '--port', String(P), '--dir', D, '--no-alerts'].concat(args), { stdio: 'ignore' }); let got = null;
      for (let i = 0; i < 100 && got === null; i++) { await sleep(100); try { got = (await (await fetch('http://127.0.0.1:' + P + '/api/status', { headers: H })).json()).ip; } catch (e) { /* not up yet */ } }
      ok(got === want, 'the visitor\'s address with ' + name + ': ' + got + (got === want ? '' : ', not ' + want)); await new Promise((r) => { if (p.exitCode !== null) return r(); p.once('exit', r); p.kill(); });
    };
    await seen('no front', [], { 'X-Forwarded-For': '9.9.9.9', 'Fly-Client-IP': '8.8.8.8' }, '127.0.0.1');
    await seen('one proxy', ['--trust-proxy'], { 'X-Forwarded-For': '9.9.9.9, 5.5.5.5', 'Fly-Client-IP': '8.8.8.8' }, '5.5.5.5');
    await seen('two proxies', ['--trust-proxy', '--proxy-hops', '2'], { 'X-Forwarded-For': '9.9.9.9, 5.5.5.5, 10.0.0.1' }, '5.5.5.5');
    await seen('the host\'s own header', ['--trust-proxy', '--ip-header', 'Fly-Client-IP'], { 'X-Forwarded-For': '9.9.9.9, 7.7.7.7', 'Fly-Client-IP': '5.5.5.5' }, '5.5.5.5');
    await seen('that header missing', ['--trust-proxy', '--ip-header', 'Fly-Client-IP'], { 'X-Forwarded-For': '9.9.9.9, 7.7.7.7' }, '7.7.7.7');
  }

  await kill();
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log((fail ? '❌' : '✅') + ' auction security: ' + pass + ' checks passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e.stack || e); console.error(out.slice(-2000)); await kill('SIGKILL'); process.exit(1); });
