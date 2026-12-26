// Passkeys on the league server (staging app prototype), no browser: a stand-in authenticator (a phone's or a computer's
// own sign-in) made here with Node's crypto adds passkeys and signs in with them, and every check passkey.js makes is
// tried the wrong way too: another site, a reused or made-up challenge, a bad signature, a counter that went back, a
// passkey removed or revoked, a PIN that's asked for.
//   node tools/test/check_passkey.js
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = process.env.DP_ROOT || path.join(__dirname, '..', '..');
const C = require(path.join(ROOT, 'tools', 'app-server', 'clock.js'));
const PK = require(path.join(ROOT, 'tools', 'app-server', 'passkey.js'));
const PORT = +(process.env.PORT_PASSKEY || 8833), B = 'http://localhost:' + PORT;
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } else if (process.env.VERBOSE) console.log('ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const procs = [];
process.on('exit', () => procs.forEach((p) => { try { p.kill('SIGTERM'); } catch (e) { /* gone */ } }));
const b64u = (b) => Buffer.from(b).toString('base64url');
const sha256 = (b) => crypto.createHash('sha256').update(b).digest();

async function start(port, extra) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-pk-'));
  const p = spawn(process.execPath, [path.join(ROOT, 'tools', 'app-server', 'server.js'), '--port', String(port), '--dir', dir, '--root', ROOT, '--no-clock'].concat(extra || []), { stdio: ['ignore', 'pipe', 'inherit'] });
  procs.push(p);
  let out = ''; p.stdout.on('data', (d) => { out += d; });
  for (let i = 0; i < 100 && !/setup key: (\S+)/.test(out); i++) await sleep(100);
  return { p, dir, key: (out.match(/setup key: (\S+)/) || [])[1] };
}
// requests as a page at `origin` would send them (a browser adds the Origin header to every POST)
const api = (base) => (method, route, body, tok, origin) => fetch(base + '/api/' + route, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}, origin === null ? {} : { Origin: origin || 'http://localhost:' + PORT }), body: body ? JSON.stringify(body) : undefined })
  .then((r) => r.json().then((j) => ({ s: r.status, b: j }), () => ({ s: r.status, b: null })));
const req = api(B);

// ---- CBOR, enough to write what an authenticator answers
function head(mt, n) {
  if (n < 24) return Buffer.from([(mt << 5) | n]);
  if (n < 256) return Buffer.from([(mt << 5) | 24, n]);
  if (n < 65536) { const b = Buffer.alloc(3); b[0] = (mt << 5) | 25; b.writeUInt16BE(n, 1); return b; }
  const b = Buffer.alloc(5); b[0] = (mt << 5) | 26; b.writeUInt32BE(n, 1); return b;
}
function cbor(v) {
  if (typeof v === 'number') return v >= 0 ? head(0, v) : head(1, -1 - v);
  if (typeof v === 'string') { const b = Buffer.from(v, 'utf8'); return Buffer.concat([head(3, b.length), b]); }
  if (Buffer.isBuffer(v)) return Buffer.concat([head(2, v.length), v]);
  if (Array.isArray(v)) return Buffer.concat([head(4, v.length)].concat(v.map(cbor)));
  if (v instanceof Map) { const parts = [head(5, v.size)]; v.forEach((x, k) => { parts.push(cbor(k), cbor(x)); }); return Buffer.concat(parts); }
  throw new Error('cbor: ' + typeof v);
}

// a stand-in authenticator: one key pair per passkey, a signature counter, the site it belongs to
function authenticator(kind) {
  const kp = kind === 'rsa' ? crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }) : kind === 'ed' ? crypto.generateKeyPairSync('ed25519') : crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = kp.publicKey.export({ format: 'jwk' }), id = crypto.randomBytes(32);
  const cose = kind === 'rsa' ? new Map([[1, 3], [3, -257], [-1, Buffer.from(jwk.n, 'base64url')], [-2, Buffer.from(jwk.e, 'base64url')]])
    : kind === 'ed' ? new Map([[1, 1], [3, -8], [-1, 6], [-2, Buffer.from(jwk.x, 'base64url')]])
      : new Map([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(jwk.x, 'base64url')], [-3, Buffer.from(jwk.y, 'base64url')]]);
  const sign = (data) => kind === 'rsa' ? crypto.sign('sha256', data, kp.privateKey) : kind === 'ed' ? crypto.sign(null, data, kp.privateKey) : crypto.sign('sha256', data, { key: kp.privateKey, dsaEncoding: 'der' });
  const A = {
    id: b64u(id), count: 0,
    authData(rp, flags, count, withCred) {
      const c = Buffer.alloc(4); c.writeUInt32BE(count >>> 0, 0);
      const parts = [sha256(Buffer.from(rp)), Buffer.from([flags]), c];
      if (withCred) { const L = Buffer.alloc(2); L.writeUInt16BE(id.length, 0); parts.push(Buffer.alloc(16), L, id, cbor(cose)); }
      return Buffer.concat(parts);
    },
    // navigator.credentials.create(): o = the server's options; opts can bend any part to test a refusal
    create(o, origin, opts) {
      opts = opts || {};
      const cd = Buffer.from(JSON.stringify({ type: opts.type || 'webauthn.create', challenge: opts.challenge || o.challenge, origin: opts.origin || origin, crossOrigin: false }));
      const ad = A.authData(opts.rp || o.rp.id, opts.flags === undefined ? 0x45 : opts.flags, A.count, true);
      return { id: opts.id || A.id, clientDataJSON: b64u(cd), attestationObject: b64u(cbor(new Map([['fmt', 'none'], ['attStmt', new Map()], ['authData', ad]]))) };
    },
    // navigator.credentials.get()
    get(o, origin, opts) {
      opts = opts || {};
      if (!opts.sameCount) A.count += opts.step || 1;
      const cd = Buffer.from(JSON.stringify({ type: opts.type || 'webauthn.get', challenge: opts.challenge || o.challenge, origin: opts.origin || origin, crossOrigin: false }));
      const ad = A.authData(opts.rp || o.rpId, opts.flags === undefined ? 0x05 : opts.flags, opts.count === undefined ? A.count : opts.count, false);
      let sig = sign(Buffer.concat([ad, sha256(cd)]));
      if (opts.badSig) { sig = Buffer.from(sig); sig[sig.length - 3] ^= 0x55; }
      return { id: opts.id || A.id, clientDataJSON: b64u(cd), authenticatorData: b64u(ad), signature: b64u(sig), device: 'Chrome on Mac' };
    }
  };
  return A;
}
const ORG = 'http://localhost:' + PORT;
async function add(A, tok, opts) {
  const o = await req('POST', 'passkey/new', Object.assign({ label: 'Roo team' }, opts && opts.body), tok, opts && opts.origin);
  if (o.s !== 200) return o;
  return req('POST', 'passkey/add', A.create(o.b.options, (opts && opts.origin) || ORG, opts && opts.make), tok, opts && opts.origin);
}
async function signin(A, opts) {
  const o = await req('POST', 'passkey/begin', {}, null, opts && opts.origin);
  if (o.s !== 200) return o;
  const r = await req('POST', 'passkey/signin', A.get(o.b.options, (opts && opts.origin) || ORG, opts), null, opts && opts.origin);
  r.opt = o.b.options; return r;
}

(async () => {
  // ---- passkey.js on its own
  {
    const m = PK.decode(cbor(new Map([[1, 2], [-1, 1], ['x', Buffer.from([1, 2])], [3, [1, -7, 'a']]])))[0];
    ok(m.get(1) === 2 && m.get(-1) === 1 && m.get('x').length === 2 && m.get(3)[1] === -7, 'CBOR: maps, negative numbers, bytes, text, lists');
    let threw = 0; [Buffer.from([0x5f]), Buffer.from([0x58, 10, 1]), Buffer.from([])].forEach((b) => { try { PK.decode(b); } catch (e) { threw++; } });
    ok(threw === 3, 'CBOR: indefinite lengths, bytes running past the end and nothing at all are refused');
    let e1 = ''; try { PK.coseToJwk(new Map([[1, 2], [3, -7], [-1, 2], [-2, Buffer.alloc(32)], [-3, Buffer.alloc(32)]])); } catch (e) { e1 = e.message; }
    ok(/supported/.test(e1), 'COSE: a curve other than P-256 is refused (' + e1 + ')');
    let e2 = ''; try { PK.coseToJwk(new Map([[1, 3], [3, -257], [-1, Buffer.alloc(128, 1)], [-2, Buffer.from([1, 0, 1])]])); } catch (e) { e2 = e.message; }
    ok(/2048/.test(e2), 'COSE: an RSA key under 2048 bits is refused');
  }

  const S = await start(PORT);
  if (!S.key) { console.log('FAIL the league server did not start'); process.exit(1); }
  const boot = C.make(ROOT, { team: 'ROO', commish: true }).app();
  const doc = (() => { const d = boot.FXSYNC.clone(boot.FX.freshDoc()); ['n', 'watch', 'seen', 'msgN'].forEach((k) => delete d[k]); return d; })();
  const teams = boot.E.teams.slice(), T2 = teams.filter((t) => t !== 'ROO')[0];
  ok((await req('POST', 'passkey/begin', {})).s === 409, 'no passkey sign-in before the league is set up');
  const su = await req('POST', 'setup', { key: S.key, doc, teams, commish: 'ROO', name: 'Passkey test' });
  ok(su.s === 200, 'setup');
  const codes = su.b.codes, j = await req('POST', 'join', { code: codes.ROO, device: 'Safari on iPhone' }), tok = j.b.token;
  const j2 = await req('POST', 'join', { code: codes[T2], device: 'Chrome on Android' }), tok2 = j2.b.token;

  // ---- adding one
  const A = authenticator('ec');
  ok((await req('POST', 'passkey/new', {}, null)).s === 401, 'adding a passkey needs a signed-in device');
  let o = await req('POST', 'passkey/new', { label: 'Roo team' }, tok);
  ok(o.s === 200 && o.b.options.rp.id === 'localhost' && o.b.options.challenge.length >= 40 && o.b.options.authenticatorSelection.residentKey === 'required' && o.b.options.pubKeyCredParams.map((p) => p.alg).join() === '-7,-8,-257', 'the options: this site, a fresh challenge, a passkey that can sign in by itself, ES256/EdDSA/RS256');
  ok(/commissioner/.test(o.b.options.user.name) && /Passkey test/.test(o.b.options.user.displayName), 'the passkey is named for the team and the league (' + o.b.options.user.displayName + ')');
  let r = await req('POST', 'passkey/add', A.create(o.b.options, 'https://evil.example'), tok);
  ok(r.s === 400 && /another site/.test(r.b.error), 'a passkey made on another site is refused (' + (r.b && r.b.error) + ')');
  r = await req('POST', 'passkey/add', A.create(o.b.options, ORG), tok);
  ok(r.s === 400 && /expired|used/.test(r.b.error), 'a challenge works once (' + (r.b && r.b.error) + ')');
  o = await req('POST', 'passkey/new', {}, tok);
  r = await req('POST', 'passkey/add', A.create(o.b.options, ORG), tok2);
  ok(r.s === 400, 'another team\'s device can\'t use this device\'s challenge');
  o = await req('POST', 'passkey/new', {}, tok);
  r = await req('POST', 'passkey/add', A.create(o.b.options, ORG, { rp: 'evil.example' }), tok);
  ok(r.s === 400 && /another site/.test(r.b.error), 'a passkey for another site\'s name is refused');
  o = await req('POST', 'passkey/new', {}, tok);
  r = await req('POST', 'passkey/add', A.create(o.b.options, ORG, { flags: 0x44 }), tok);
  ok(r.s === 400 && /someone was there/.test(r.b.error), 'no user-present flag: refused');
  o = await req('POST', 'passkey/new', {}, tok);
  r = await req('POST', 'passkey/add', A.create(o.b.options, ORG, { type: 'webauthn.get' }), tok);
  ok(r.s === 400, 'a sign-in answer can\'t stand in for a new passkey');
  o = await req('POST', 'passkey/new', {}, tok);
  r = await req('POST', 'passkey/add', A.create(o.b.options, ORG, { id: b64u(crypto.randomBytes(32)) }), tok);
  ok(r.s === 400 && /id/.test(r.b.error), 'the id has to be the one in the authenticator data');
  r = await add(A, tok);
  ok(r.s === 200 && r.b.n === 1, 'ROO adds a passkey (' + r.s + ' ' + JSON.stringify(r.b) + ')');
  const ac = fs.readFileSync(path.join(S.dir, 'access.json'), 'utf8'), stored = JSON.parse(ac).passkeys[A.id];
  ok(stored && stored.jwk.kty === 'EC' && !/"d"/.test(JSON.stringify(stored.jwk)) && stored.rp === 'localhost' && stored.team === 'ROO' && stored.commish === true, 'the server keeps the public key only, for this site and team');
  o = await req('POST', 'passkey/new', {}, tok);
  ok(o.b.options.excludeCredentials.length === 1 && o.b.options.excludeCredentials[0].id === A.id, 'the same device isn\'t offered a second passkey for the team');
  r = await req('POST', 'passkey/add', A.create(o.b.options, ORG), tok);
  ok(r.s === 409, 'the same passkey twice: refused');
  const list = await req('GET', 'passkeys', null, tok);
  ok(list.s === 200 && list.b.list.length === 1 && list.b.list[0].dev === 'Safari on iPhone' && list.b.list[0].here === true && !JSON.stringify(list.b).includes(A.id), 'the team\'s list: which device added it, no ids or keys');
  ok((await req('GET', 'passkeys', null, tok2)).b.list.length === 0, 'another team sees none of them');
  ok((await req('GET', 'me', null, tok)).b.passkeys === 1, '/api/me counts them');

  // ---- signing in with it
  r = await signin(A);
  ok(r.s === 200 && r.b.team === 'ROO' && r.b.commish === true && r.b.token && r.b.token !== tok, 'a passkey signs ROO in, no code or PIN (' + r.s + ')');
  ok(r.opt && r.opt.rpId === 'localhost' && r.opt.allowCredentials.length === 0, 'the sign-in asks for any passkey of this site (the device offers its own)');
  ok((await req('GET', 'me', null, r.b.token)).b.dev === 'Chrome on Mac', 'the new device key works');
  const ac2 = JSON.parse(fs.readFileSync(path.join(S.dir, 'access.json'), 'utf8')).passkeys[A.id];
  ok(ac2.count === A.count && ac2.used, 'the counter and last use are kept');
  let o2 = await req('POST', 'passkey/begin', {});
  const ans = A.get(o2.b.options, ORG);
  ok((await req('POST', 'passkey/signin', ans)).s === 200, 'another sign-in');
  ok((await req('POST', 'passkey/signin', ans)).s === 403, 'the same answer sent again (a replay): refused');
  r = await signin(A, { sameCount: true, count: A.count });
  ok(r.s === 403 && /backwards/.test(r.b.error), 'the counter didn\'t move: refused (a copy of the key may exist)');
  r = await signin(A, { badSig: true });
  ok(r.s === 403 && /signature/.test(r.b.error), 'a bad signature: refused');
  r = await signin(A, { origin: 'https://evil.example' });
  ok(r.s === 400 || r.s === 403, 'a sign-in started from another site: refused (' + r.s + ')');
  o2 = await req('POST', 'passkey/begin', {});
  r = await req('POST', 'passkey/signin', A.get(o2.b.options, 'https://evil.example'));
  ok(r.s === 403 && /another site/.test(r.b.error), 'signed on another site: refused');
  r = await signin(A, { rp: 'evil.example' });
  ok(r.s === 403 && /another site/.test(r.b.error), 'signed for another site\'s name: refused');
  r = await signin(A, { flags: 0x04 });
  ok(r.s === 403 && /someone was there/.test(r.b.error), 'no user-present flag: refused');
  r = await signin(A, { challenge: b64u(crypto.randomBytes(32)) });
  ok(r.s === 403 && /try again/.test(r.b.error), 'a challenge the server never gave: refused');
  r = await signin(A, { type: 'webauthn.create' });
  ok(r.s === 403, 'a creation answer can\'t sign in');
  const stranger = authenticator('ec');
  r = await signin(stranger);
  ok(r.s === 403 && /doesn't know/.test(r.b.error), 'a passkey the server doesn\'t know: refused, with what to do');
  r = await signin(A);
  ok(r.s === 200, 'the real one still works after all that');
  const log = fs.readFileSync(path.join(S.dir, 'signins.jsonl'), 'utf8');
  ok(/"how":"passkey"/.test(log) && /passkey: the signature doesn't check out/.test(log) && /"ev":"passkey added"/.test(log), 'the sign-in record has the passkey sign-ins, the failures and the passkey added');

  // ---- other kinds of keys
  for (const kind of ['rsa', 'ed']) {
    const K = authenticator(kind);
    r = await add(K, tok2, { body: { label: T2 } });
    const s1 = r.s; r = await signin(K);
    ok(s1 === 200 && r.s === 200 && r.b.team === T2 && r.b.commish === false, kind.toUpperCase() + ' passkey: added and signs ' + T2 + ' in (' + s1 + ', ' + r.s + ')');
  }

  // ---- the team's PIN guards adding one; removing; revoking
  await req('POST', 'pin', { pin: '2468' }, tok2);
  const P = authenticator('ec');
  r = await add(P, tok2);
  ok(r.s === 401 && r.b.needPin, 'a team with a PIN: adding a passkey asks for it (a borrowed phone can\'t add its own)');
  r = await add(P, tok2, { body: { pin: '0000' } });
  ok(r.s === 403 && r.b.needPin, 'the wrong PIN: refused');
  r = await add(P, tok2, { body: { pin: '2468' } });
  ok(r.s === 200 && r.b.n === 3, 'the right PIN: added (' + r.s + ')');
  r = await signin(P);
  ok(r.s === 200 && r.b.pin === true, 'a passkey signs in without the PIN (the passkey stands in for code and PIN)');
  const l2 = (await req('GET', 'passkeys', null, tok2)).b.list;
  const sec = await req('GET', 'security', null, tok);
  ok(sec.s === 200 && sec.b.teams[T2].passkeys === 3 && sec.b.teams.ROO.passkeys === 1, 'the commissioner sees how many passkeys each team has');
  ok((await req('POST', 'passkey/remove', { h: l2[0].h }, tok)).s === 404, 'a team can\'t remove another team\'s passkey');
  r = await req('POST', 'passkey/remove', { h: l2[0].h }, tok2);
  ok(r.s === 200 && r.b.n === 2, T2 + ' removes one');
  // the commissioner's new code for T2 with its devices signed out: its passkeys go too
  const ri = await req('POST', 'reissue', { team: T2, signOut: true }, tok);
  ok(ri.s === 200 && ri.b.passkeysRemoved === 2, 'a new code with the devices signed out removes the team\'s passkeys (' + ri.b.passkeysRemoved + ')');
  r = await signin(P);
  ok(r.s === 403 && /doesn't know/.test(r.b.error), 'a revoked passkey no longer signs in');
  // sign out every device (a lost phone): the team's passkeys go
  const A2 = authenticator('ec');
  ok((await add(A2, tok)).s === 200, 'ROO adds a second passkey');
  const out = await req('POST', 'signout', { all: true }, tok);
  ok(out.s === 200 && out.b.passkeys === 2, 'signing out every ROO device removes ROO\'s passkeys (' + out.b.passkeys + ')');
  ok((await signin(A)).s === 403 && (await signin(A2)).s === 403, 'neither signs in afterwards');

  // ---- my team's signed-in devices: listed (no keys), and one can be signed out from another
  {
    const jA = await req('POST', 'join', { code: ri.b.code, pin: '2468', device: 'Safari on iPad' }), jB = await req('POST', 'join', { code: ri.b.code, pin: '2468', device: 'Edge on Windows' });
    ok(jA.s === 200 && jB.s === 200, T2 + ' signs in two more devices with its new code and PIN');
    const dl = await req('GET', 'devices', null, jA.b.token);
    const mine = dl.b.list.filter((d) => d.me), ipad = dl.b.list.filter((d) => d.dev === 'Safari on iPad')[0], edge = dl.b.list.filter((d) => d.dev === 'Edge on Windows')[0];
    ok(dl.s === 200 && mine.length === 1 && mine[0].dev === 'Safari on iPad' && edge && !JSON.stringify(dl.b).includes(jB.b.token), 'the team\'s device list: this one marked, no keys in it (' + dl.b.list.map((d) => d.dev).join(', ') + ')');
    const jR = await req('POST', 'join', { code: codes.ROO, device: 'Firefox on Linux' });
    ok((await req('GET', 'devices', null, jR.b.token)).b.list.every((d) => d.dev !== 'Safari on iPad'), 'another team\'s list doesn\'t show them');
    const rOut = await req('POST', 'device/out', { h: edge.h }, jA.b.token);
    ok(rOut.s === 200 && (await req('GET', 'me', null, jB.b.token)).s === 401, 'the iPad signs the Edge device out: its key stops working at once');
    ok((await req('POST', 'device/out', { h: edge.h }, jA.b.token)).s === 404, 'signing it out twice: no such device');
    ok((await req('GET', 'me', null, jA.b.token)).s === 200, 'the iPad stays signed in');
  }

  // ---- a lost phone: signing it out can take the passkeys that came with it (added on it, or the one it signed in with)
  {
    const jL = await req('POST', 'join', { code: codes.ROO, device: 'Safari on lost iPhone' }), jK = await req('POST', 'join', { code: codes.ROO, device: 'Chrome on laptop' });
    const AL = authenticator('ec'), AK = authenticator('ec');
    ok((await add(AL, jL.b.token)).s === 200 && (await add(AK, jK.b.token)).s === 200, 'the phone and the laptop each add a passkey');
    const pL = await req('GET', 'passkeys', null, jL.b.token, null), pK = await req('GET', 'passkeys', null, jK.b.token, null);
    ok(pL.s === 200 && pL.b.list.filter((x) => x.mine).length === 1 && pK.b.list.filter((x) => x.mine).length === 1 && pL.b.list.filter((x) => x.mine)[0].h !== pK.b.list.filter((x) => x.mine)[0].h, 'each device\'s list marks the passkey made on it ("this device")');
    ok(pL.b.list.length >= 2 && pL.b.list.every((x) => x.here), 'a same-origin request (no Origin header) still knows the passkeys are for this site (were all labelled with the server name)');
    const sP = await signin(AK);   // a third device signs in with the laptop's passkey (a synced one)
    ok(sP.s === 200 && sP.b.token, 'a third device signs in with the laptop\'s passkey');
    const dv = await req('GET', 'devices', null, jK.b.token), lost = dv.b.list.filter((d) => d.dev === 'Safari on lost iPhone')[0], third = dv.b.list.filter((d) => d.h && d.pk === 1 && d.dev !== 'Safari on lost iPhone' && d.dev !== 'Chrome on laptop')[0];
    ok(lost && lost.pk === 1 && typeof lost.from === 'string' && lost.from.length > 0, 'the device list shows the lost phone\'s passkey count (1) and where it signed in from (' + (lost && lost.from) + ')');
    ok(!!third, 'the device that signed in with a passkey shows it too');
    const lo = await req('POST', 'device/out', { h: lost.h, passkeys: true }, jK.b.token);
    ok(lo.s === 200 && lo.b.passkeys === 1 && (await req('GET', 'me', null, jL.b.token)).s === 401, 'the laptop signs the lost phone out with its passkey: 1 removed, its key stops working');
    ok((await signin(AL)).s === 403 && (await signin(AK)).s === 200, 'the lost phone\'s passkey no longer signs in; the laptop\'s still does');
    const lo2 = await req('POST', 'device/out', { h: third.h }, jK.b.token);
    ok(lo2.s === 200 && lo2.b.passkeys === 0 && (await signin(AK)).s === 200, 'signing a device out without "passkeys" leaves the passkey it used');
  }

  // ---- where passkeys can be used: https or localhost, a name not a number, the --origin site
  ok((await req('POST', 'passkey/begin', {}, null, 'http://192.168.1.5:8800')).s === 400, 'plain http on a home network address: no passkeys (browsers refuse them there)');
  ok((await req('POST', 'passkey/begin', {}, null, null)).s === 400, 'no Origin: no passkey sign-in');
  ok((await req('POST', 'passkey/begin', {}, null, 'https://league.example.com')).b.options.rpId === 'league.example.com', 'on https the site\'s own name is the passkey\'s site');
  const S2 = await start(PORT + 1, ['--origin', 'https://dp.example.com']);
  const req2 = api('http://localhost:' + (PORT + 1));
  await req2('POST', 'setup', { key: S2.key, doc, teams, commish: 'ROO', name: 'Origin test' });
  const b1 = await req2('POST', 'passkey/begin', {}, null, 'https://evil.example');
  const b2 = await req2('POST', 'passkey/begin', {}, null, 'https://dp.example.com');
  ok(b1.s === 400 && b2.s === 200 && b2.b.options.rpId === 'dp.example.com', 'with --origin only that site (or the server itself) gets passkeys (' + b1.s + ', ' + b2.s + ')');
  let lastS = 0; for (let i = 0; i < 31; i++) lastS = (await req2('POST', 'passkey/begin', {}, null, 'https://dp.example.com')).s;
  ok(lastS === 429, 'sign-in challenges are limited per address (' + lastS + ')');
  S2.p.kill('SIGTERM');

  console.log((fails ? 'FAILED ' + fails + ' of ' : 'passed ') + n + ' checks (passkeys)');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.stack); process.exit(1); });
