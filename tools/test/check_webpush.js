// Notifications on the device itself (Web Push) from the league server (staging app prototype).
//  1. webpush.js: the worked example in RFC 8291 (byte for byte), the push-service allowlist, the VAPID header (RFC 8292).
//  2. The server, with a stand-in push service that checks each request the way a real one does (the VAPID signature,
//     the headers) and reads the message the way the browser does (decrypting it with the device's key): a test, a
//     private message, the commissioner's announcement, a new device signing in, the team's choices, a team's own
//     moves, a subscription the push service says is gone (410), a device signed out, off, the key kept over a restart.
//  3. A browser (Playwright, if installed): the Shared league page turns notifications on for the device (the browser's
//     push subscription is a stand-in: headless Chromium has no push service), and the helper (assets/push-sw.js)
//     shows what the server sent.
//   node tools/test/check_webpush.js
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = process.env.DP_ROOT || path.join(__dirname, '..', '..');
const WP = require(path.join(ROOT, 'tools', 'app-server', 'webpush.js'));
const C = require(path.join(ROOT, 'tools', 'app-server', 'clock.js'));
const PORT = +(process.env.PORT_WP || 8910), FP = PORT + 1, B = 'http://localhost:' + PORT, PUSH = 'http://127.0.0.1:' + FP;
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } else if (process.env.VERBOSE) console.log('ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < (ms || 4000)) { if (await fn()) return true; await sleep(100); } return false; };
const procs = [];
process.on('exit', () => procs.forEach((p) => { try { p.kill('SIGTERM'); } catch (e) { /* gone */ } }));

// ---------------------------------------------------------------- 1. the module
{
  const sub = { endpoint: 'https://push.example.net/push/JzLQ3raZJfFBR0aqvOMsLrt54w4rJUsV', keys: { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' } };
  const out = WP.encrypt(WP.unb64u('V2hlbiBJIGdyb3cgdXAsIEkgd2FudCB0byBiZSBhIHdhdGVybWVsb24'), sub, 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', 'DGv6ra1nlYgDCS1FRnbzlw');
  ok(WP.b64u(out) === 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN', 'RFC 8291 section 5: the encrypted message, byte for byte');
  ok(String(WP.decrypt(out, 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94', 'BTBZMqHH6r4Tts7J_aSIgg')) === 'When I grow up, I want to be a watermelon', '... and the receiver reads it back');
  const two = [WP.encrypt('same', sub), WP.encrypt('same', sub)];
  ok(!two[0].equals(two[1]) && two[0].length === 86 + 4 + 1 + 16, 'a new key and salt for every message (' + two[0].length + ' bytes for 4 of text)');
  // which subscriptions the server will write to
  const k = { p256dh: sub.keys.p256dh, auth: sub.keys.auth };
  const yes = ['https://fcm.googleapis.com/fcm/send/abc:def', 'https://fcm.googleapis.com/wp/abc:APA91b', 'https://updates.push.services.mozilla.com/wpush/v2/gAAA', 'https://web.push.apple.com/QAbc', 'https://wns2-bl2p.notify.windows.com/w/?token=x'];
  ok(yes.every((e) => WP.okSub({ endpoint: e, keys: k })), 'the browsers\' push services are accepted (Google, Mozilla, Apple, Microsoft)');
  const no = ['http://fcm.googleapis.com/fcm/send/x', 'https://evil.test/push', 'https://169.254.169.254/latest', 'https://fcm.googleapis.com:8443/x', 'https://user:pw@fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.test/x', 'https://localhost/x', 'http://127.0.0.1:' + FP + '/x', 'javascript:alert(1)',
    // the right hosts, but not a push address: other APIs on them (security review)
    'https://api.push.apple.com/3/device/abc', 'https://fcm.googleapis.com/v1/projects/x/messages:send', 'https://web.push.apple.com/a/b', 'https://wns2-bl2p.notify.windows.com/other', 'https://fcm.googleapis.com/fcm/send/'];
  ok(no.every((e) => !WP.okSub({ endpoint: e, keys: k })), 'anything else is refused: plain http, other hosts, ports, look-alikes, the machine itself, credentials in the address');
  ok(WP.okSub({ endpoint: 'http://127.0.0.1:' + FP + '/x', keys: k }, ['127.0.0.1:' + FP]) && !WP.okSub({ endpoint: 'http://10.0.0.5:' + FP + '/x', keys: k }, ['10.0.0.5:' + FP]), 'an extra host (--push-hosts) may be plain http only on this machine');
  const bad = [{ p256dh: k.p256dh.slice(0, 40), auth: k.auth }, { p256dh: k.p256dh, auth: 'AAAA' }, { p256dh: 'B' + 'A'.repeat(86), auth: k.auth }, null, { p256dh: 5, auth: k.auth }];
  ok(bad.every((kk) => !WP.okSub({ endpoint: yes[0], keys: kk })), 'keys that aren\'t a P-256 point and a 16-byte secret are refused');
  // VAPID
  const jwk = WP.newKeys(), h = WP.vapid('https://fcm.googleapis.com/fcm/send/abc', jwk, 'mailto:league@example.test', Date.parse('2026-12-13T12:00:00Z'));
  const m = h.match(/^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/), raw = m && WP.unb64u(m[4]);
  const pub = raw && crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: WP.b64u(raw.subarray(1, 33)), y: WP.b64u(raw.subarray(33, 65)) }, format: 'jwk' });
  ok(m && m[4] === WP.pubOf(jwk) && crypto.verify('sha256', Buffer.from(m[1] + '.' + m[2]), { key: pub, dsaEncoding: 'ieee-p1363' }, WP.unb64u(m[3])), 'VAPID: a JWT signed with the server\'s key (ES256), the key sent with it');
  const cl = m && JSON.parse(WP.unb64u(m[2]));
  ok(cl && cl.aud === 'https://fcm.googleapis.com' && cl.sub === 'mailto:league@example.test' && cl.exp === Date.parse('2026-12-14T00:00:00Z') / 1000 && JSON.parse(WP.unb64u(m[1])).alg === 'ES256', 'VAPID claims: the push service\'s origin, the sender, 12 hours (' + JSON.stringify(cl) + ')');
}

// ---------------------------------------------------------------- 2. the server and a stand-in push service
// each device: a P-256 key pair and an auth secret, as a browser makes them
function device(name) {
  const e = crypto.createECDH('prime256v1'); e.generateKeys();
  const auth = crypto.randomBytes(16);
  return { name, priv: WP.b64u(e.getPrivateKey()), sub: { endpoint: PUSH + '/push/' + name, expirationTime: null, keys: { p256dh: WP.b64u(e.getPublicKey()), auth: WP.b64u(auth) } } };
}
const got = [], gone = new Set(); let serverKey = '';
const fake = require('http').createServer((rq, rs) => {
  const chunks = []; rq.on('data', (d) => chunks.push(d)); rq.on('end', () => {
    const body = Buffer.concat(chunks), name = rq.url.replace(/^\/push\//, ''), x = { name, h: rq.headers, len: body.length, why: [] };
    // what a real push service checks before taking a message
    const a = String(rq.headers.authorization || '').match(/^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/);
    if (!a) x.why.push('no VAPID');
    else {
      const raw = WP.unb64u(a[4]), pub = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: WP.b64u(raw.subarray(1, 33)), y: WP.b64u(raw.subarray(33, 65)) }, format: 'jwk' });
      if (!crypto.verify('sha256', Buffer.from(a[1] + '.' + a[2]), { key: pub, dsaEncoding: 'ieee-p1363' }, WP.unb64u(a[3]))) x.why.push('bad signature');
      const c = JSON.parse(WP.unb64u(a[2]));
      if (c.aud !== PUSH) x.why.push('aud ' + c.aud);
      if (!(c.exp > Date.now() / 1000 && c.exp <= Date.now() / 1000 + 86400)) x.why.push('exp');
      if (!/^mailto:/.test(c.sub)) x.why.push('sub');
      x.k = a[4];
    }
    if (rq.headers['content-encoding'] !== 'aes128gcm') x.why.push('encoding');
    if (!(+rq.headers.ttl > 0)) x.why.push('ttl');
    const d = devs[name];
    if (d) { try { x.msg = JSON.parse(WP.decrypt(body, d.priv, d.sub.keys.auth)); } catch (e) { x.why.push('decrypt: ' + e.message); } }
    got.push(x);
    rs.writeHead(gone.has(name) ? 410 : x.why.length ? 400 : 201); rs.end();
  });
});
const devs = {};
async function start(dir, extra) {
  const p = spawn(process.execPath, [path.join(ROOT, 'tools', 'app-server', 'server.js'), '--port', String(PORT), '--dir', dir, '--root', ROOT, '--site-url', 'http://site.test/dp/',
    '--push-hosts', '127.0.0.1:' + FP, '--vapid-subject', 'mailto:league@example.test'].concat(extra || []), { stdio: ['ignore', 'pipe', 'inherit'] });
  procs.push(p);
  let out = ''; p.stdout.on('data', (d) => { out += d; });
  for (let i = 0; i < 100 && !/setup key: (\S+)|listening|League server/i.test(out); i++) await sleep(100);
  for (let i = 0; i < 50; i++) { try { await fetch(B + '/api/status'); break; } catch (e) { await sleep(100); } }
  return { p, key: (out.match(/setup key: (\S+)/) || [])[1] };
}
const stop = (S) => new Promise((r) => { S.p.once('exit', r); S.p.kill('SIGTERM'); });
const req = (method, route, body, tok) => fetch(B + '/api/' + route, { method, headers: Object.assign({ 'Content-Type': 'application/json', Origin: B }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: body ? JSON.stringify(body) : undefined })
  .then((r) => r.json().then((j) => ({ s: r.status, b: j }), () => ({ s: r.status, b: null })));
function manager(team, tok) {   // a manager's app: a move on the league as the server has it, sent as operations
  const sb = C.make(ROOT, { team, commish: team === 'ROO' }), DP = sb.app(), FX = DP.FX, SY = DP.FXSYNC;
  return { FX, async act(fn, label) {
    const r0 = await req('GET', 'doc', null, tok); FX._set(SY.clone(r0.b.doc));
    const before = sb.strip(SY.clone(FX.st())); fn(FX, DP); const ops = SY.diff(before, sb.strip(FX.st()));
    return req('POST', 'commit', { base: r0.b.v, ops, label: label || team }, tok);
  } };
}
const to = (name, k0) => got.slice(k0 || 0).filter((x) => x.name === name);

(async () => {
  await new Promise((r) => fake.listen(FP, '127.0.0.1', r)); fake.unref();
  const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-wp-'));
  let S = await start(DIR);
  if (!S.key) { console.log('FAIL the league server did not start'); process.exit(1); }
  const boot = C.make(ROOT, { team: 'ROO', commish: true }).app();
  const doc = (() => { const d = boot.FXSYNC.clone(boot.FX.freshDoc()); ['n', 'watch', 'seen', 'msgN'].forEach((k) => delete d[k]); return d; })();
  const teams = boot.E.teams.slice(), [T2, T3] = teams.filter((t) => t !== 'ROO');
  const su = await req('POST', 'setup', { key: S.key, doc, teams, commish: 'ROO', name: 'Push test' });
  ok(su.s === 200, 'setup');
  const codes = su.b.codes, tok = {};
  for (const t of ['ROO', T2, T3]) tok[t] = (await req('POST', 'join', { code: codes[t], device: 'Chrome on Android' })).b.token;

  let r = await req('GET', 'webpush', null, tok[T2]);
  ok(r.s === 200 && r.b.avail === true && r.b.on === false && r.b.n === 0 && WP.unb64u(r.b.key).length === 65, 'available on this server, off until a device turns them on, with the server\'s public key');
  serverKey = r.b.key;
  ok((await req('GET', 'status')).b.webPush === true, 'the status says the server sends notifications');
  ok((await req('GET', 'webpush')).s === 401 && (await req('POST', 'webpush', { sub: device('x').sub })).s === 401, 'a signed-in device only');
  // refusals
  const d1 = devs.t2a = device('t2a');
  for (const [e, what] of [['https://evil.test/push/1', 'another host'], ['http://169.254.169.254/latest/meta-data', 'the cloud metadata address'], ['https://fcm.googleapis.com:444/x', 'a port']]) {
    ok((await req('POST', 'webpush', { sub: Object.assign({}, d1.sub, { endpoint: e }) }, tok[T2])).s === 400, 'refused: ' + what);
  }
  ok((await req('POST', 'webpush', { sub: { endpoint: d1.sub.endpoint, keys: { p256dh: 'abc', auth: d1.sub.keys.auth } } }, tok[T2])).s === 400, 'refused: a key that isn\'t one');
  ok(!got.length, 'nothing was sent to a refused address');
  // on, and a test
  r = await req('POST', 'webpush', { sub: d1.sub }, tok[T2]);
  ok(r.s === 200 && r.b.on === true && r.b.n === 1 && r.b.devs[0].me && r.b.devs[0].dev === 'Chrome on Android', T2 + ' turns them on for its phone');
  ok((await req('GET', 'webpush', null, tok[T3])).b.n === 0, T3 + ' doesn\'t see ' + T2 + '\'s devices');
  const dl = (await req('GET', 'devices', null, tok[T2])).b.list || [], sec = (await req('GET', 'security', null, tok.ROO)).b.teams || {};
  ok(dl.length === 1 && dl[0].wp === true && (sec[T2].devices || []).some((d) => d.wp) && !(sec[T3].devices || []).some((d) => d.wp), 'the team\'s device list and the commissioner\'s mark the device with notifications on (🔔)');
  await sleep(400);
  ok(!got.length, 'what was already in the bell isn\'t sent when they start');
  r = await req('POST', 'webpush', { test: true }, tok[T2]);
  const t1 = to('t2a')[0] || {};
  ok(r.s === 200 && t1.why && !t1.why.length && t1.k === serverKey, 'a test: the push service takes it (VAPID signature, audience, expiry, sender, encoding, TTL all checked) (' + (t1.why || []).join(', ') + ')');
  ok(t1.msg && /^✅ Test notification for /.test(t1.msg.body) && t1.msg.url === '#/app-net' && /Push test/.test(t1.msg.title) && /^[a-f0-9]{24}$/.test(t1.msg.tag) && t1.h.urgency === 'high', 'the device reads it: title, text, the page it opens (' + JSON.stringify(t1.msg) + ')');
  ok((await req('POST', 'webpush', { test: true }, tok[T2])).s === 429, 'one test every 10 seconds');
  const onLines = () => fs.readFileSync(path.join(DIR, 'signins.jsonl'), 'utf8').split('\n').filter((x) => /notifications on for a device/.test(x)).length;
  const ln0 = onLines();
  ok((await req('POST', 'webpush', { sub: d1.sub }, tok[T2])).s === 200 && (await req('POST', 'webpush', { test: true }, tok[T2])).s === 429, '... turning them on again doesn\'t reset it (by the device, not the subscription)');
  ok(onLines() === ln0 && ln0 === 1, 'the same subscription sent again isn\'t another line in the sign-in log (' + ln0 + ' -> ' + onLines() + ')');
  ok(['access.json'].every((f) => (fs.statSync(path.join(DIR, f)).mode & 0o777) === 0o600), 'the keys file (device keys, push addresses, the signing key) is readable by its owner only');
  ok((await req('POST', 'webpush', { test: true }, tok[T3])).s === 409, 'a test with notifications off: refused');

  // a private message from T3: T2's phone; and T3's own message doesn't buzz T3
  let k0 = got.length;
  await req('POST', 'dm', { to: T2, t: 'Want <Makar>? & more' }, tok[T3]);
  ok(await until(() => to('t2a', k0).length === 1), 'a private message reaches ' + T2 + '\'s phone');
  const dm = (to('t2a', k0)[0] || {}).msg || {};
  ok(dm.body === '💬 ' + T3 + ': Want <Makar>? & more' && dm.url === '#/app-msgs?with=' + T3, 'as written (plain text), opening the conversation (' + JSON.stringify(dm) + ')');

  // the commissioner's announcement (the bell, through the league clock): every team with notifications on
  const ROO = manager('ROO', tok.ROO), M3 = manager(T3, tok[T3]), M2 = manager(T2, tok[T2]);
  k0 = got.length;
  r = await ROO.act((FX) => { FX.post('ROO', 'Trade deadline moved to Feb 26.'); Object.assign(FX.st().board[FX.st().board.length - 1], { cm: 1, ann: 1, by: 'ROO' }); }, 'announcement');
  ok(r.s === 200 && await until(() => to('t2a', k0).some((x) => x.msg && /^📌 Commissioner: Trade deadline moved to Feb 26\./.test(x.msg.body))), T2 + '\'s phone: the commissioner\'s announcement (' + to('t2a', k0).map((x) => x.msg && x.msg.body).join(' | ') + ')');
  // a team's own move doesn't buzz its own phone
  k0 = got.length;
  r = await M2.act((FX) => { FX.post(T2, 'Who wins the Cup?'); FX.st().board[FX.st().board.length - 1].poll = { q: 'Who wins the Cup?', opts: ['Us', 'Them'], votes: {} }; }, 'own poll');
  await sleep(700);
  ok(r.s === 200 && !to('t2a', k0).length, T2 + '\'s own poll doesn\'t buzz ' + T2 + '\'s phone (' + to('t2a', k0).length + ')');
  // choices: league news off for the phone -> another team's poll isn't sent
  ok((await req('POST', 'alerts', { mute: { push: ['league'] } }, tok[T2])).s === 200, T2 + ' turns off league news for its phone');
  k0 = got.length;
  await M3.act((FX) => { FX.post(T3, 'Rename the league?'); FX.st().board[FX.st().board.length - 1].poll = { q: 'Rename the league?', opts: ['Yes', 'No'], votes: {} }; }, 'poll');
  await sleep(800);
  ok(!to('t2a', k0).length, '... then ' + T3 + '\'s poll isn\'t sent to it');
  await req('POST', 'alerts', { mute: { push: [] } }, tok[T2]);

  // a second device for T2: the first is told a new device signed in; then both get what comes
  k0 = got.length;
  const tok2b = (await req('POST', 'join', { code: codes[T2], device: 'Firefox on Linux' })).b.token;
  ok(await until(() => to('t2a', k0).some((x) => x.msg && /A new device signed in as .*Firefox on Linux.*sign out every device/.test(x.msg.body) && x.msg.url === '#/app-net')), 'the phone is told a new device signed in as ' + T2);
  const tagA = (to('t2a', k0).filter((x) => x.msg && /A new device signed in/.test(x.msg.body))[0] || {});
  k0 = got.length;
  await req('POST', 'join', { code: codes[T2], device: 'Safari on Mac' });
  ok(await until(() => to('t2a', k0).some((x) => x.msg && /Safari on Mac/.test(x.msg.body))), '... and of the next one');
  const tagB = (to('t2a', k0).filter((x) => x.msg && /Safari on Mac/.test(x.msg.body))[0] || {});
  ok(tagA.msg && tagB.msg && tagA.msg.tag !== tagB.msg.tag && tagA.h.topic !== tagB.h.topic, 'each sign-in alert stands on its own (a later one doesn\'t replace an earlier one on the screen or at the push service)');
  const d2 = devs.t2b = device('t2b');
  r = await req('POST', 'webpush', { sub: d2.sub }, tok2b);
  ok(r.s === 200 && r.b.n === 2 && r.b.devs.filter((x) => x.me).length === 1, 'the second device turns them on too: two devices');
  k0 = got.length;
  await req('POST', 'dm', { to: T2, t: 'second' }, tok.ROO);
  ok(await until(() => to('t2a', k0).length === 1 && to('t2b', k0).length === 1), 'a message reaches both devices');
  // the push service says the second device's subscription is gone: forgotten
  // (a private message buzzes a conversation once a minute at most, so the rest use the commissioner's announcements)
  const announce = (t) => ROO.act((FX) => { FX.post('ROO', t); Object.assign(FX.st().board[FX.st().board.length - 1], { cm: 1, ann: 1, by: 'ROO' }); }, 'announcement');
  gone.add('t2b'); k0 = got.length;
  await announce('Waivers run Sunday night.');
  ok(await until(() => to('t2b', k0).length === 1) && await until(async () => (await req('GET', 'webpush', null, tok[T2])).b.n === 1), 'a subscription the push service says is gone (410) is forgotten');
  // a flood: twenty announcements in a row buzz the phone a few times, the rest folded into "N more in the app"
  k0 = got.length;
  await ROO.act((FX) => { for (let i = 1; i <= 5; i++) { FX.post('ROO', 'Batch note ' + i); Object.assign(FX.st().board[FX.st().board.length - 1], { cm: 1, ann: 1, by: 'ROO' }); } }, 'announcements');
  for (let i = 1; i <= 15; i++) await announce('Flood ' + i);
  await sleep(1200);
  const fl = to('t2a', k0).map((x) => (x.msg || {}).body || '');
  ok(fl.length >= 2 && fl.length <= 6 && fl.some((b) => /^🔔 \d+ more in the app$/.test(b)), 'twenty announcements in a row: ' + fl.length + ' buzzes, the rest "more in the app" (' + fl.join(' | ') + ')');
  // a push address already on the server doesn't move without its own keys (knowing the address isn't enough)
  const thief = device('thief');
  r = await req('POST', 'webpush', { sub: Object.assign({}, thief.sub, { endpoint: d1.sub.endpoint }) }, tok[T3]);
  ok(r.s === 409 && (await req('GET', 'webpush', null, tok[T2])).b.n === 1, 'another team posting ' + T2 + '\'s push address with other keys: refused, ' + T2 + ' keeps it (' + r.s + ')');
  // the same push address signed in as another team (a shared computer): it moves
  r = await req('POST', 'webpush', { sub: d1.sub }, tok[T3]);
  ok(r.s === 200 && r.b.n === 1 && (await req('GET', 'webpush', null, tok[T2])).b.n === 0, 'the same push address turned on as another team moves to that team');
  await req('POST', 'webpush', { off: true }, tok[T3]);
  ok((await req('GET', 'webpush', null, tok[T3])).b.n === 0, 'off on that device');
  // a device signed out: its notifications end
  r = await req('POST', 'webpush', { sub: d1.sub }, tok[T2]);
  ok(r.s === 200 && r.b.n === 1, T2 + '\'s phone on again');
  ok((await req('POST', 'signout', {}, tok[T2])).s === 200, T2 + '\'s phone signs out');
  k0 = got.length;
  await announce('Anyone there?');
  await sleep(900);
  ok(!to('t2a', k0).length, 'nothing more to a device that signed out');
  // a device sending subscriptions over and over: a few a minute at most
  const sts = []; for (let i = 0; i < 12; i++) sts.push((await req('POST', 'webpush', { sub: devs.t3x ? devs.t3x.sub : (devs.t3x = device('t3x')).sub }, tok[T3])).s);
  ok(sts.indexOf(429) >= 6 && sts.indexOf(429) <= 10 && sts.slice(sts.indexOf(429)).every((x) => x === 429), 'subscribing over and over: refused after ten a minute (' + sts.join(',') + ')');
  await req('POST', 'webpush', { off: true }, tok[T3]);
  ok(['access.json', 'dms.json'].every((f) => (fs.statSync(path.join(DIR, f)).mode & 0o777) === 0o600), 'private messages too: owner-only files');
  // the server's key outlives a restart; --no-web-push turns them off
  const st = (await req('GET', 'status')).b;
  ok(st.webSent >= 6 && st.webFailed >= 1, 'the status counts what was sent (' + st.webSent + ') and what failed (' + st.webFailed + ')');
  await stop(S); S = await start(DIR);
  tok[T2] = (await req('POST', 'join', { code: codes[T2], device: 'Chrome on Android' })).b.token;
  ok((await req('GET', 'webpush', null, tok[T2])).b.key === serverKey, 'the server\'s key is the same after a restart (subscriptions made with it still work)');
  await stop(S); S = await start(DIR, ['--no-web-push']);
  r = await req('GET', 'webpush', null, tok[T2]);
  ok(r.s === 200 && r.b.avail === false && !r.b.key && (await req('POST', 'webpush', { sub: d1.sub }, tok[T2])).s === 409, '--no-web-push: not offered, and refused');
  await stop(S); S = await start(DIR);

  // ---------------------------------------------------------------- 3. the browser
  let chromium = null; try { chromium = require(process.env.PW_PATH || 'playwright').chromium; } catch (e) { console.log('(no Playwright: the browser part is skipped)'); }
  if (chromium) {
    // the full Chromium in its new headless mode: the bare headless shell can't show notifications at all
    const browser = await chromium.launch({ channel: 'chromium' }).catch(() => chromium.launch()), errs = [];
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.grantPermissions(['notifications'], { origin: B });
    await ctx.route('https://www.fantrax.com/**', (rt) => rt.abort());
    // headless Chromium has no push service: a stand-in subscription (kept over reloads) whose address is the stand-in
    // push service above, with keys this test holds, so the server's real message can be read and handed to the helper
    const d3 = devs.web = device('web');
    await ctx.addInitScript((s) => {
      const K = '__wpsub', mk = () => ({ endpoint: s.endpoint, options: { applicationServerKey: null }, toJSON: () => s, unsubscribe: () => { localStorage.removeItem(K); return Promise.resolve(true); } });
      PushManager.prototype.subscribe = function (o) { localStorage.setItem(K, '1'); localStorage.setItem('__wpkey', o && o.applicationServerKey ? btoa(String.fromCharCode.apply(null, new Uint8Array(o.applicationServerKey))) : ''); return Promise.resolve(mk()); };
      PushManager.prototype.getSubscription = function () { return Promise.resolve(localStorage.getItem(K) ? mk() : null); };
    }, d3.sub);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errs.push(e.message));
    if (process.env.DEBUG) page.on('console', (m) => console.log('  console:', m.text()));
    await page.goto(B + '/index.html#/app-net'); await page.waitForFunction(() => window.DP && DP.FX && DP.FX.netJoin, null, { timeout: 30000 });
    await page.evaluate((a) => DP.FX.netJoin(a[0], a[1]), [B, codes[T3]]);
    await page.waitForLoadState('load');
    ok(await page.waitForFunction(() => window.DP && DP.FX && DP.FX.shared && DP.FX.shared() && DP.FX.net.status === 'live', null, { timeout: 20000 }).then(() => true, () => false), 'the browser is signed in as ' + T3);
    await page.evaluate(() => { location.hash = '#/app-net'; });
    ok(await page.waitForSelector('#net-wpon', { timeout: 10000 }).then(() => true, () => false), 'the Shared league page offers notifications on this device (' + (await page.evaluate(() => location.hash + ' | ' + ((document.querySelector('#net-alerts') || document.querySelector('#main') || {}).textContent || '').slice(0, 300))) + ')');
    ok(await page.waitForFunction(() => /🔔 Notifications/.test((document.querySelector('#net-pkinds thead') || {}).textContent || ''), null, { timeout: 8000 }).then(() => true, () => false), 'with no ntfy on this server, "What gets sent" still offers the choices, for the notifications');
    ok((await req('GET', 'alerts', null, tok[T3])).b.wp === true, 'the alerts view says notifications are available');
    await page.click('#net-wpon');
    if (process.env.DEBUG) { await sleep(3000); console.log('  after click:', await page.evaluate(() => (document.querySelector('#net-wpmsg') || {}).textContent), JSON.stringify((await req('GET', 'webpush', null, tok[T3])).b)); }
    ok(await page.waitForFunction(() => /On for this device/.test((document.querySelector('#net-wpush') || {}).textContent || ''), null, { timeout: 10000 }).then(() => true, () => false), '... turned on: the page says so (' + (await page.evaluate(() => (document.querySelector('#net-wpush') || {}).textContent || '')).slice(-200) + ')');
    if (process.env.AXE) {   // AXE=path/to/axe.min.js: WCAG 2 A/AA on the alerts card with notifications on, both themes
      for (const th of ['dark', 'light']) {
        await page.evaluate((t) => { document.documentElement.setAttribute('data-theme', t); }, th);
        await page.addScriptTag({ content: fs.readFileSync(process.env.AXE, 'utf8') });
        const v = await page.evaluate(async () => (await axe.run(document.querySelector('#net-alerts'), { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } })).violations.map((x) => x.id + ' x' + x.nodes.length + ' ' + x.nodes.slice(0, 2).map((y) => y.target.join(' ')).join(' | ')));
        ok(!v.length, 'accessibility (axe, ' + th + '): the alerts card with notifications on' + (v.length ? ': ' + v.join('; ') : ''));
      }
    }
    const keyUsed = await page.evaluate(() => localStorage.getItem('__wpkey'));
    ok(keyUsed && WP.b64u(Buffer.from(keyUsed, 'base64')) === serverKey, 'the browser subscribed with the server\'s key');
    const reg = await page.evaluate(() => navigator.serviceWorker.getRegistration('assets/push/').then((x) => x && { scope: x.scope, active: !!x.active, script: x.active && x.active.scriptURL }));
    ok(reg && reg.active && /\/assets\/push\/$/.test(reg.scope) && /\/assets\/push-sw\.js$/.test(reg.script), 'the helper runs with its own scope (' + (reg && reg.scope) + '), not the pages\'');
    ok(await page.evaluate(() => !navigator.serviceWorker.controller || !/push-sw/.test(navigator.serviceWorker.controller.scriptURL)), 'it doesn\'t control the page (the server\'s /api and live stream go straight to the server)');
    // the test button: the server sends, the stand-in push service reads it, the helper shows it
    let k1 = got.length;
    await page.click('#net-wptest');
    ok(await until(() => to('web', k1).length === 1) && !to('web', k1)[0].why.length, 'Send a test: the server sends to this browser\'s subscription');
    const msg = to('web', k1)[0] && to('web', k1)[0].msg;
    // hand the decrypted message to the helper as the browser's push service would (DevTools protocol)
    const cdp = await ctx.newCDPSession(page);
    let regId = null; cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { (e.registrations || []).forEach((x) => { if (/\/assets\/push\/$/.test(x.scopeURL)) regId = x.registrationId; }); });
    await cdp.send('ServiceWorker.enable'); await until(() => regId !== null, 3000);
    await cdp.send('ServiceWorker.deliverPushMessage', { origin: B, registrationId: regId, data: JSON.stringify(msg) });
    const shown = await until(async () => (await page.evaluate(() => navigator.serviceWorker.getRegistration('assets/push/').then((x) => x.getNotifications()).then((ns) => ns.length))) > 0, 5000);
    const ns = await page.evaluate(() => navigator.serviceWorker.getRegistration('assets/push/').then((x) => x.getNotifications()).then((a) => a.map((y) => ({ title: y.title, body: y.body, tag: y.tag, url: y.data && y.data.url, icon: y.icon }))));
    ok(shown && ns[0] && ns[0].title === msg.title && ns[0].body === msg.body && ns[0].tag === msg.tag && ns[0].url === B + '/#/app-net' && /\/assets\/icon-192\.png$/.test(ns[0].icon), 'the helper shows it: title, text, the team\'s page to open on a tap (' + JSON.stringify(ns[0]) + ')');
    // a message from the server that names a page outside the app opens the app instead
    await cdp.send('ServiceWorker.deliverPushMessage', { origin: B, registrationId: regId, data: JSON.stringify({ title: 'x', body: 'y', url: 'https://evil.test/', tag: 'zz' }) });
    await sleep(800);
    ok((await page.evaluate(() => navigator.serviceWorker.getRegistration('assets/push/').then((x) => x.getNotifications({ tag: 'zz' })).then((a) => a[0] && a[0].data.url))) === B + '/#/app', '... a link to anywhere else opens the app instead');
    // off
    await page.click('#net-wpoff');
    ok(await page.waitForFunction(() => !!document.querySelector('#net-wpon'), null, { timeout: 8000 }).then(() => true, () => false) && (await req('GET', 'webpush', null, tok[T3])).b.n === 0, 'Turn off on this device: off in the browser and on the server');
    // the server has the device on but the browser lost its subscription: put right when the page opens
    const ptok = await page.evaluate(() => DP.FX.netCfg() && DP.FX.netCfg().token);
    r = await req('POST', 'webpush', { sub: d3.sub }, ptok);
    ok(r.s === 200 && r.b.on === true, '(the server has it on again, the browser doesn\'t) ' + r.s + ' ' + JSON.stringify(r.b).slice(0, 200));
    await page.reload(); await page.waitForSelector('#net-wpon', { timeout: 15000 }).catch(() => null);
    ok(await until(async () => (await req('GET', 'webpush', null, tok[T3])).b.n === 0, 5000), 'opening the page turns it off on the server too: nothing is sent into the void');
    // a browser with no push support says so
    const p2 = await ctx.newPage(); await p2.addInitScript(() => { delete window.PushManager; });
    await p2.goto(B + '/index.html#/app-net'); await p2.waitForSelector('#net-wpush h3', { timeout: 20000 }).catch(() => null);
    ok(/can't show notifications/.test(await p2.evaluate(() => (document.querySelector('#net-wpush') || {}).textContent || '')), 'a browser without push: says so, points to ntfy or email');
    // leaving the league ends this browser's notifications, even when the server doesn't answer the sign-out
    await page.evaluate(() => { location.hash = '#/app-net'; }); await page.waitForSelector('#net-wpon', { timeout: 10000 }).catch(() => null);
    await page.click('#net-wpon'); await page.waitForFunction(() => /On for this device/.test((document.querySelector('#net-wpush') || {}).textContent || ''), null, { timeout: 10000 }).catch(() => null);
    const subOn = await page.evaluate(() => !!localStorage.getItem('__wpsub'));
    await page.route('**/api/signout', (rt) => rt.abort());
    await Promise.all([page.waitForNavigation({ timeout: 15000 }).catch(() => null), page.evaluate(() => DP.FX.netLeave())]);
    await page.waitForLoadState('load');
    ok(subOn && await page.evaluate(() => !localStorage.getItem('__wpsub')), 'leaving the league (the server not answering): this browser\'s push subscription ends too');
    if (process.env.SHOT) { await page.evaluate(() => document.querySelector('#net-alerts').scrollIntoView()); await (await page.$('#net-alerts')).screenshot({ path: process.env.SHOT }); }
    ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' / ') : ''));
    await browser.close();
  }
  await stop(S);
  console.log(fails ? fails + ' of ' + n + ' checks FAILED' : n + '/' + n + ' checks passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.stack || e); process.exit(1); });
