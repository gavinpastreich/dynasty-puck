// Private messages between two teams on the league server (staging app prototype), no browser: only the two teams
// read a conversation (not the other managers, not the commissioner, not the feed or the commissioner's copy), the
// live stream tells only those two, read marks become "seen", a phone with alerts on buzzes once a minute at most per
// conversation, the limits hold, and the messages outlive a restart.
//   node tools/test/check_dm.js
const path = require('path'), fs = require('fs'), os = require('os'), { spawn } = require('child_process');
const ROOT = process.env.DP_ROOT || path.join(__dirname, '..', '..');
const C = require(path.join(ROOT, 'tools', 'app-server', 'clock.js'));
const PORT = +(process.env.PORT_DM || 8862), B = 'http://localhost:' + PORT;
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } else if (process.env.VERBOSE) console.log('ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const procs = [];
process.on('exit', () => procs.forEach((p) => { try { p.kill('SIGTERM'); } catch (e) { /* gone */ } }));

// a stand-in for an ntfy server (phone alerts): keeps what the league server sends
const pushed = [], NTFY_PORT = PORT + 1;
const fakeNtfy = require('http').createServer((rq, rs) => {
  let b = ''; rq.on('data', (d) => { b += d; }); rq.on('end', () => { try { pushed.push(JSON.parse(b)); } catch (e) { pushed.push({ bad: b }); } rs.writeHead(200, { 'Content-Type': 'application/json' }); rs.end('{}'); });
});
async function start(dir) {
  const p = spawn(process.execPath, [path.join(ROOT, 'tools', 'app-server', 'server.js'), '--port', String(PORT), '--dir', dir, '--root', ROOT, '--ntfy', 'http://localhost:' + NTFY_PORT + '/', '--site-url', 'http://site.test/dp/'], { stdio: ['ignore', 'pipe', 'inherit'] });
  procs.push(p);
  let out = ''; p.stdout.on('data', (d) => { out += d; });
  for (let i = 0; i < 100 && !/setup key: (\S+)|listening|League server/i.test(out); i++) await sleep(100);
  for (let i = 0; i < 50; i++) { try { await fetch(B + '/api/status'); break; } catch (e) { await sleep(100); } }
  return { p, key: (out.match(/setup key: (\S+)/) || [])[1] };
}
const req = (method, route, body, tok) => fetch(B + '/api/' + route, { method, headers: Object.assign({ 'Content-Type': 'application/json', Origin: B }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: body ? JSON.stringify(body) : undefined })
  .then((r) => r.json().then((j) => ({ s: r.status, b: j }), () => ({ s: r.status, b: null })));
// a team's open app: its live stream, kept as text
async function stream(tok) {
  const tk = (await req('POST', 'ticket', null, tok)).b.ticket, ac = new AbortController(), S = { text: '', stop: () => ac.abort() };
  const sr = await fetch(B + '/api/events?since=999999&ticket=' + tk, { signal: ac.signal }), rd = sr.body.getReader();
  (async () => { try { for (;;) { const x = await rd.read(); if (x.done) break; S.text += Buffer.from(x.value).toString('utf8'); } } catch (e) { /* closed */ } })();
  S.dms = () => S.text.split('\n\n').filter((b) => /^event: dm$/m.test(b)).map((b) => JSON.parse(b.split('\ndata: ')[1]));
  return S;
}
const until = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < (ms || 4000)) { if (await fn()) return true; await sleep(100); } return false; };

(async () => {
  await new Promise((r) => fakeNtfy.listen(NTFY_PORT, r)); fakeNtfy.unref();
  const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-dm-'));
  let S = await start(DIR);
  if (!S.key) { console.log('FAIL the league server did not start'); process.exit(1); }
  const boot = C.make(ROOT, { team: 'ROO', commish: true }).app();
  const doc = (() => { const d = boot.FXSYNC.clone(boot.FX.freshDoc()); ['n', 'watch', 'seen', 'msgN'].forEach((k) => delete d[k]); return d; })();
  const teams = boot.E.teams.slice(), others = teams.filter((t) => t !== 'ROO'), [T2, T3, T4] = others;
  const su = await req('POST', 'setup', { key: S.key, doc, teams, commish: 'ROO', name: 'Messages test' });
  ok(su.s === 200, 'setup');
  const tok = {};
  for (const t of ['ROO', T2, T3, T4]) tok[t] = (await req('POST', 'join', { code: su.b.codes[t], device: 'Test ' + t })).b.token;
  ok(Object.values(tok).every(Boolean), 'four teams signed in (the commissioner, ' + T2 + ', ' + T3 + ', ' + T4 + ')');

  // ---- the list and the refusals
  let r = await req('GET', 'dms', null, tok[T2]);
  ok(r.s === 200 && r.b.threads.length === teams.length - 1 && r.b.unread === 0 && !r.b.threads.some((x) => x.with === T2), 'a team\'s list: one conversation per other team (' + r.b.threads.length + '), nothing unread, not itself');
  ok((await req('GET', 'dms')).s === 401 && (await req('POST', 'dm', { to: T3, t: 'hi' })).s === 401, 'messages need a signed-in device');
  ok((await req('POST', 'dm', { to: T2, t: 'me' }, tok[T2])).s === 400, 'no messages to your own team');
  ok((await req('POST', 'dm', { to: 'XXX', t: 'hi' }, tok[T2])).s === 400 && (await req('GET', 'dm?with=XXX', null, tok[T2])).s === 400, 'no such team: refused');
  ok((await req('POST', 'dm', { to: T3, t: '   ' }, tok[T2])).s === 400, 'an empty message is refused');
  r = await req('POST', 'dm', { to: T3, t: 'x'.repeat(1001) }, tok[T2]);
  ok(r.s === 400 && /1,000/.test(r.b.error), 'over 1,000 characters is refused (' + r.b.error + ')');

  // ---- the live stream: the two teams hear it, nobody else does
  const s2 = await stream(tok[T2]), s3 = await stream(tok[T3]), s4 = await stream(tok[T4]), sR = await stream(tok.ROO);
  await sleep(200);
  r = await req('POST', 'dm', { to: T3, t: 'Want to talk about your goalie?\r\nI <3 him & <b>more</b>' }, tok[T2]);
  const m1 = r.b.m;
  ok(r.s === 200 && m1 && m1.from === T2 && m1.t === 'Want to talk about your goalie?\nI <3 him & <b>more</b>' && /^\d{4}-/.test(m1.at), 'sent: kept as typed, plain text, line breaks as \\n');
  ok(await until(() => s3.dms().some((d) => d.m && d.m.id === m1.id) && s2.dms().some((d) => d.m && d.m.id === m1.id)), 'both teams\' open apps get it at once (the sender\'s other devices too)');
  await sleep(300);
  ok(!s4.dms().length && !sR.dms().length, 'a third team and the commissioner hear nothing (' + s4.dms().length + ', ' + sR.dms().length + ')');

  // ---- reading it
  r = await req('GET', 'dms', null, tok[T3]);
  const th = r.b.threads.find((x) => x.with === T2);
  ok(r.b.unread === 1 && th.unread === 1 && th.n === 1 && th.last.id === m1.id, T3 + ': one unread, from ' + T2);
  ok((await req('GET', 'dms', null, tok[T2])).b.unread === 0, 'the sender has nothing unread');
  r = await req('GET', 'dm?with=' + T2, null, tok[T3]);
  ok(r.s === 200 && r.b.list.length === 1 && r.b.list[0].t === m1.t && r.b.unread === 1 && r.b.seenBy === m1.at, T3 + ' opens it (' + T2 + ' has read up to its own message)');
  for (const t of [T4, 'ROO']) {
    const a = await req('GET', 'dm?with=' + T2, null, tok[t]), b = await req('GET', 'dm?with=' + T3, null, tok[t]), l = await req('GET', 'dms', null, tok[t]);
    ok(!a.b.list.length && !b.b.list.length && l.b.unread === 0 && !l.b.threads.some((x) => x.n), (t === 'ROO' ? 'the commissioner' : t) + ' can\'t read ' + T2 + ' and ' + T3 + '\'s conversation');
  }
  for (const route of ['export', 'feed', 'doc', 'security']) {
    const x = await req('GET', route, null, tok.ROO);
    ok(!JSON.stringify(x.b || {}).includes('your goalie'), 'not in the commissioner\'s ' + route + ' (' + x.s + ')');
  }
  ok((await req('GET', 'dm?with=' + T3, null, tok[T2])).b.seenBy === null, T2 + ' sees it hasn\'t been read yet');
  r = await req('POST', 'dm/seen', { with: T2 }, tok[T3]);
  ok(r.s === 200, T3 + ' marks it read');
  ok(await until(() => s2.dms().some((d) => d.seen && d.seen.by === T3 && d.seen.of === T2 && d.seen.at === m1.at)), T2 + '\'s app hears "seen"');
  ok((await req('GET', 'dm?with=' + T3, null, tok[T2])).b.seenBy === m1.at && (await req('GET', 'dms', null, tok[T3])).b.unread === 0, 'seen kept; ' + T3 + ' has nothing unread');
  const nSeen = s2.dms().filter((d) => d.seen).length;
  await req('POST', 'dm/seen', { with: T2 }, tok[T3]); await sleep(300);
  ok(s2.dms().filter((d) => d.seen).length === nSeen, 'marking it read again says nothing new');
  r = await req('POST', 'dm', { to: T2, t: 'Sure, what do you have?' }, tok[T3]);
  ok((await req('GET', 'dm?with=' + T2, null, tok[T3])).b.list.map((x) => x.from).join() === T2 + ',' + T3, 'a reply joins the same conversation, oldest first');

  // ---- phone alerts: a message buzzes the other team's phone, once a minute per conversation
  const a3 = await req('POST', 'alerts', { on: true }, tok[T3]);
  ok(a3.s === 200 && a3.b.topic, T3 + ' turns phone alerts on');
  const to3 = () => pushed.filter((m) => m.topic === a3.b.topic);
  await req('POST', 'dm', { to: T3, t: 'My 2nd for your <starter> & a pick?' }, tok[T2]);
  ok(await until(() => to3().length === 1), T3 + '\'s phone buzzes');
  const p1 = to3()[0] || {};
  ok(p1.message === '💬 ' + T2 + ': My 2nd for your <starter> & a pick?' && p1.click === 'http://site.test/dp/#/app-msgs?with=' + T2 && p1.priority === 4, 'it shows the message as typed and opens the conversation (' + p1.message + ' / ' + p1.click + ')');
  await req('POST', 'dm', { to: T3, t: 'and another' }, tok[T2]);
  await req('POST', 'dm', { to: T3, t: 'hello from ' + T4 }, tok[T4]);
  await sleep(500);
  ok(to3().length === 2 && /hello from/.test(to3()[1].message), 'a second message in the same minute doesn\'t buzz again; another team\'s does (' + to3().map((m) => m.message).join(' | ') + ')');
  ok(!pushed.some((m) => m.topic !== a3.b.topic), 'teams without alerts get nothing');

  // ---- twenty a minute
  let codes = [];
  for (let i = 0; i < 21; i++) codes.push((await req('POST', 'dm', { to: T2, t: 'spam ' + i }, tok[T4])).s);
  const first429 = codes.indexOf(429);
  ok(first429 === 19 && codes.slice(0, 19).every((c) => c === 200), 'twenty messages a minute per team, then "wait a moment" (' + T4 + ' had sent one: 429 at #' + (first429 + 1) + ')');
  ok((await req('POST', 'dm', { to: T4, t: 'still fine' }, tok[T2])).s === 200, 'one team\'s limit doesn\'t stop another');

  // ---- a signed-out device reads nothing
  const tokX = (await req('POST', 'join', { code: su.b.codes[T3], device: 'Old laptop' })).b.token;
  ok((await req('GET', 'dms', null, tokX)).s === 200, 'a second ' + T3 + ' device reads the messages');
  const devs = (await req('GET', 'devices', null, tok[T3])).b.list || [], old = devs.find((d) => d.dev === 'Old laptop');
  ok(old && (await req('POST', 'device/out', { h: old.h }, tok[T3])).s === 200, T3 + ' signs the old laptop out');
  ok((await req('GET', 'dms', null, tokX)).s === 401 && (await req('GET', 'dm?with=' + T2, null, tokX)).s === 401, 'the signed-out laptop reads nothing');

  // ---- a restart keeps them
  [s2, s3, s4, sR].forEach((s) => s.stop());
  const before = (await req('GET', 'dm?with=' + T2, null, tok[T3])).b.list.length;
  S.p.kill('SIGTERM'); await new Promise((res) => S.p.on('exit', res));
  S = await start(DIR);
  r = await req('GET', 'dm?with=' + T2, null, tok[T3]);
  ok(r.s === 200 && r.b.list.length === before && r.b.seenBy, 'after a restart: the conversation and its read marks are still there (' + r.b.list.length + ')');
  ok(fs.existsSync(path.join(DIR, 'dms.json')) && !fs.existsSync(path.join(DIR, 'dms.json.tmp')), 'kept in dms.json, apart from the league document');
  ok(!fs.readFileSync(path.join(DIR, 'league.json'), 'utf8').includes('your goalie'), 'not in the league document');

  S.p.kill('SIGTERM');
  console.log(fails ? fails + ' of ' + n + ' message checks FAILED' : 'all ' + n + ' message checks passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.stack || e); process.exit(1); });
