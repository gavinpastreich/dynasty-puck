// The league server (staging app prototype) under attack, no browser: what the security review of 2026-12-13 found, each
// tried again. A request it can't read is a 400, not a crash; the data folder can't be downloaded through the site (even
// when --dir is a link into it), nor hidden files in any letter case; a stranger's 20 MB "setup" is cut off at the key; a
// flood of junk passkey and email-link sign-ins doesn't switch them off for everyone (the server-wide cap is for join
// codes only, and a valid code still works); behind --trust-proxy the proxy's own entry counts, not one the browser sent;
// a team keeps 40 devices and a device 6 live streams at most; 'constructor' is no team and no passkey; the email
// counters aren't public.
//   node tools/test/check_hardening.js
const path = require('path'), fs = require('fs'), os = require('os'), net = require('net'), { spawn } = require('child_process');
const ROOT = process.env.DP_ROOT || path.join(__dirname, '..', '..');
const C = require(path.join(ROOT, 'tools', 'app-server', 'clock.js'));
const PORT = +(process.env.PORT_HARD || 8866), B = 'http://localhost:' + PORT, BP = 'http://localhost:' + (PORT + 1);
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } else if (process.env.VERBOSE) console.log('ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const procs = [];
process.on('exit', () => procs.forEach((p) => { try { p.kill('SIGTERM'); } catch (e) { /* gone */ } }));
async function start(port, dir, extra) {
  const p = spawn(process.execPath, [path.join(ROOT, 'tools', 'app-server', 'server.js'), '--port', String(port), '--dir', dir, '--root', ROOT, '--no-clock'].concat(extra || []), { stdio: ['ignore', 'pipe', 'pipe'] });
  procs.push(p);
  let out = '', err = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; });
  for (let i = 0; i < 100 && !/setup key: (\S+)/i.test(out); i++) await sleep(100);
  for (let i = 0; i < 50; i++) { try { await fetch('http://localhost:' + port + '/api/status'); break; } catch (e) { await sleep(100); } }
  return { p, key: (out.match(/setup key: (\S+)/) || [])[1], err: () => err, alive: () => p.exitCode === null };
}
const api = (base) => (method, route, body, tok, headers) => fetch(base + '/api/' + route, { method, headers: Object.assign({ 'Content-Type': 'application/json', Origin: base }, tok ? { Authorization: 'Bearer ' + tok } : {}, headers || {}), body: body === undefined || body === null ? undefined : typeof body === 'string' ? body : JSON.stringify(body) })
  .then((r) => r.json().then((j) => ({ s: r.status, b: j }), () => ({ s: r.status, b: null })));
const req = api(B), reqP = api(BP);
// a raw request line, exactly as typed (fetch would tidy '/%' and '//' up before sending)
const raw = (port, line) => new Promise((res) => {
  const s = net.connect(port, 'localhost', () => s.write(line + ' HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n'));
  let d = ''; s.on('data', (x) => { d += x; }); s.on('end', () => res(+(d.match(/^HTTP\/1\.1 (\d+)/) || [])[1] || 0)); s.on('error', () => res(0));
});
const b64u = (s) => Buffer.from(s).toString('base64url');

(async () => {
  // the data folder sits inside the site (league-data/ is where the server keeps it by default when started from the
  // repository), and --dir names it through a link from elsewhere
  const inSite = path.join(ROOT, 'league-data'), hadIt = fs.existsSync(inSite);
  const real = path.join(inSite, 'hard-' + process.pid); fs.mkdirSync(real, { recursive: true });
  const linkDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-hard-')), link = path.join(linkDir, 'data');
  fs.symlinkSync(real, link);
  const S = await start(PORT, link);
  if (!S.key) { console.log('FAIL the league server did not start', S.err()); process.exit(1); }
  const boot = C.make(ROOT, { team: 'ROO', commish: true }).app();
  const doc = (() => { const d = boot.FXSYNC.clone(boot.FX.freshDoc()); ['n', 'watch', 'seen', 'msgN'].forEach((k) => delete d[k]); return d; })();
  const teams = boot.E.teams.slice(), [T2, T3] = teams.filter((t) => t !== 'ROO');

  // ---- setup: the key is read first; a wrong one stops the rest being read
  let t0 = Date.now(), big = '{"key":"not-the-key","doc":[' + '{},'.repeat(5e6) + '{}]}';
  let r = await req('POST', 'setup', big);
  ok(r.s === 403 && S.alive(), 'a 15 MB setup with a wrong key: refused (' + r.s + ', ' + (Date.now() - t0) + ' ms) and the server is up');
  ok((await req('POST', 'setup', '{"doc":{},"key":"' + S.key + '"}')).s === 403, 'setup takes the key first in what it\'s sent (it\'s checked before the rest is read)');
  big = null;
  r = await req('POST', 'setup', { key: S.key, doc, teams, commish: 'ROO', name: 'Hardening test' });
  ok(r.s === 200 && r.b.codes, 'setup with the key first works');
  const codes = r.b.codes;
  const tok = (await req('POST', 'join', { code: codes.ROO, device: 'Test ROO' })).b.token, tok2 = (await req('POST', 'join', { code: codes[T2], device: 'Test 2' })).b.token;

  // ---- addresses it can't read
  for (const line of ['GET /%', 'GET //', 'GET /%00', 'GET /%E0%A4%A', 'GET /api/%', 'HEAD //x']) {
    const s = await raw(PORT, line);
    ok(s >= 200 && s < 500 && S.alive(), '"' + line + '": answered ' + s + ', no crash');
  }
  ok(S.alive() && (await req('GET', 'status')).s === 200, '... and the server is still up');

  // ---- the data folder and hidden files
  const rel = path.relative(ROOT, real).split(path.sep).join('/');
  for (const f of ['access.json', 'league.json', 'signins.jsonl', 'dms.json']) {
    const x = await fetch(B + '/' + rel + '/' + f);
    ok(x.status === 404, 'the data folder through the site (--dir a link into it): /' + rel + '/' + f + ' is ' + x.status);
  }
  for (const f of ['/.git/config', '/.GIT/config', '/.Git/HEAD', '/.env', '/.ENV', '/tools/.hidden', '/%2egit/config']) ok((await fetch(B + f)).status === 404, 'hidden file ' + f + ': 404');
  ok((await fetch(B + '/index.html')).status === 200, 'the site itself is served');

  // ---- teams and passkeys by name: 'constructor' is neither
  for (const w of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
    ok((await req('POST', 'dm', { to: w, t: 'hi' }, tok)).s === 400 && (await req('GET', 'dm?with=' + w, null, tok)).s === 400, 'a message to "' + w + '": no such team');
  }
  const ch = (await req('POST', 'passkey/begin', {})).b.options.challenge;
  r = await req('POST', 'passkey/signin', { id: 'constructor', clientDataJSON: b64u(JSON.stringify({ type: 'webauthn.get', challenge: ch, origin: B })), authenticatorData: '', signature: '' });
  ok(r.s === 403 && /doesn't know that passkey/.test(r.b.error), 'a passkey called "constructor": unknown (' + (r.b && r.b.error) + ')');

  // ---- the email counters aren't public (they'd say whether an address is on a team)
  const st = (await req('GET', 'status')).b;
  ok(!('mailSent' in st) && !('mailFailed' in st), 'status has no email counters');
  const sec = await req('GET', 'security', null, tok);
  ok(sec.s === 200 && typeof sec.b.mailSent === 'number', 'the commissioner\'s security page has them');

  // ---- devices: 40 a team; the least recently used signs out first
  const first = (await req('POST', 'join', { code: codes[T3], device: 'old phone' })).b.token;
  for (let i = 0; i < 41; i++) await req('POST', 'join', { code: codes[T3], device: 'phone ' + i });
  const t3 = (await req('POST', 'join', { code: codes[T3], device: 'newest' })).b.token;
  r = await req('GET', 'devices', null, t3);
  ok(r.s === 200 && r.b.list.length === 40, 'a team keeps 40 devices at most (' + (r.b && r.b.list.length) + ')');
  ok((await req('GET', 'me', null, first)).s === 401, '... the oldest is signed out');

  // ---- live streams: 6 a device
  const streams = [];
  for (let i = 0; i < 8; i++) {
    const tk = (await req('POST', 'ticket', null, tok2)).b.ticket, ac = new AbortController();
    const sr = await fetch(B + '/api/events?since=999999&ticket=' + tk, { signal: ac.signal }), rd = sr.body.getReader(), x = { ended: false, ac };
    (async () => { try { for (;;) { const y = await rd.read(); if (y.done) break; } } catch (e) { /* closed */ } x.ended = true; })();
    streams.push(x); await sleep(30);
  }
  await sleep(500);
  ok(streams.slice(0, 2).every((x) => x.ended) && streams.slice(2).every((x) => !x.ended), 'a device keeps 6 live streams: the 2 oldest closed (' + streams.map((x) => x.ended ? 'x' : 'o').join('') + ')');
  streams.forEach((x) => x.ac.abort());

  // ---- behind a proxy (--trust-proxy): the address the proxy added (the last), not the one the browser wrote first
  const dirP = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-hard-'));
  const SP = await start(PORT + 1, dirP, ['--trust-proxy']);
  r = await reqP('POST', 'setup', { key: SP.key, doc, teams, commish: 'ROO', name: 'Proxy test' });
  const pc = r.b.codes;
  let s429 = 0;
  for (let i = 0; i < 40; i++) { const x = await reqP('POST', 'passkey/begin', {}, null, { 'X-Forwarded-For': '10.9.' + i + '.1, 203.0.113.9' }); if (x.s === 429) s429++; }
  ok(s429 === 10, 'a browser writing its own X-Forwarded-For first: the limit still counts the proxy\'s entry (30 allowed, ' + s429 + ' of 40 refused)');
  // a flood of junk passkey and email-link sign-ins from 12 places: they don't switch those off for a 13th
  for (let a = 0; a < 12; a++) {
    for (let i = 0; i < 20; i++) await reqP('POST', 'email/use', { token: 'junk' + i }, null, { 'X-Forwarded-For': '198.51.100.' + a });
  }
  r = await reqP('POST', 'passkey/begin', {}, null, { 'X-Forwarded-For': '192.0.2.77' });
  ok(r.s === 200, 'after 240 junk sign-ins from 12 places, a passkey sign-in from a 13th still starts (' + r.s + ')');
  r = await reqP('POST', 'email/use', { token: 'junk' }, null, { 'X-Forwarded-For': '192.0.2.77' });
  ok(r.s === 403, '... and an email link from there is still checked (403 for a junk one, not 429)');
  ok((await reqP('POST', 'email/use', { token: 'junk' }, null, { 'X-Forwarded-For': '198.51.100.3' })).s === 429, '... while a place that sent 20 junk links waits');
  // unknown join codes from 12 places: the server-wide cap holds for guessable things, but a valid code still works
  for (let a = 0; a < 12; a++) for (let i = 0; i < 20; i++) await reqP('POST', 'join', { code: 'XXXX-' + a + '-' + i }, null, { 'X-Forwarded-For': '100.64.' + a + '.1' });
  r = await reqP('POST', 'join', { code: 'nope' }, null, { 'X-Forwarded-For': '192.0.2.88' });
  ok(r.s === 429 && /on this server/.test(r.b.error), 'unknown join codes from many places: the server-wide wait (' + r.s + ')');
  ok((await reqP('POST', 'join', { code: pc[T2], device: 'x' }, null, { 'X-Forwarded-For': '192.0.2.88' })).s === 200, '... a valid code still works');
  ok((await reqP('POST', 'passkey/begin', {}, null, { 'X-Forwarded-For': '192.0.2.89' })).s === 200, '... and passkey sign-ins still start');
  // IPv6: a /64 is one place (one home or phone can pick any address in it)
  let v6 = 0;
  for (let i = 0; i < 35; i++) { const x = await reqP('POST', 'passkey/begin', {}, null, { 'X-Forwarded-For': '2001:db8:aa:bb:' + i.toString(16) + '::' + (i + 1) }); if (x.s === 429) v6++; }
  ok(v6 === 5, 'IPv6 addresses in one /64 count as one place (30 allowed, ' + v6 + ' of 35 refused)');
  await reqP('POST', 'join', { code: 'still-wrong' }, null, { 'X-Forwarded-For': '10.9.0.1, 203.0.113.50' }); await sleep(200);
  const log = fs.readFileSync(path.join(dirP, 'signins.jsonl'), 'utf8');
  ok(/"from":"203\.0\.113\.x"/.test(log) && !/"from":"10\.9\./.test(log), 'the sign-in record has the proxy\'s entry, never the address the browser wrote');

  ok(S.alive() && SP.alive(), 'both servers ran to the end');
  console.log((fails ? 'FAILED ' + fails + ' of ' : 'passed ') + n + ' checks (league server hardening)');
  procs.forEach((p) => { try { p.kill('SIGTERM'); } catch (e) { /* gone */ } });
  await sleep(300);
  for (const d of [linkDir, dirP]) { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) { /* temp */ } }
  try { fs.rmSync(real, { recursive: true, force: true }); if (!hadIt) fs.rmdirSync(inSite); } catch (e) { /* left */ }
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.stack); process.exit(1); });
