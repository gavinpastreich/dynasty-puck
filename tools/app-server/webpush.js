'use strict';
/*
 * Web Push from the league server: the notification a phone or computer shows with the app closed, through the
 * browser's own push service (no ntfy app). Node's crypto only, no packages.
 *   RFC 8291 (message encryption, aes128gcm) and RFC 8292 (VAPID: the server signs each request, so a push service
 *   knows the sender and the subscription can't be used by anyone else).
 * A subscription is { endpoint, keys: { p256dh, auth } } from PushManager.subscribe() in the browser.
 * Checked against the worked example in RFC 8291 section 5 / appendix A (tools/test/check_webpush.js).
 */
const crypto = require('crypto');

const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');

// the push services browsers use, and only the paths their push addresses have: a subscription anywhere else is
// refused (the server would otherwise post to whatever address a signed-in device names, other APIs on the same hosts
// included; security review, 2026-12-13). Chrome, Edge, Firefox, Safari (macOS and iPhone home-screen apps).
const HOSTS = [[/^fcm\.googleapis\.com$/, /^\/(fcm\/send|wp)\/[^/]/], [/^android\.googleapis\.com$/, /^\/gcm\/send\/[^/]/],
  [/^updates\.push\.services\.mozilla\.com$/, /^\/w?push\/v\d\/[^/]/], [/^[a-z0-9-]+\.notify\.windows\.com$/, /^\/w\/$/],
  [/^web\.push\.apple\.com$/, /^\/[\w\-.~%:]+$/]];

// a subscription the server will use: https on a known push service (extra hosts only for a test or a league's own
// push service), a P-256 public key and a 16-byte auth secret. Returns the cleaned copy, or null.
function okSub(s, extraHosts) {
  if (!s || typeof s !== 'object' || typeof s.endpoint !== 'string' || s.endpoint.length > 1000 || !s.keys) return null;
  let u; try { u = new URL(s.endpoint); } catch (e) { return null; }
  const extra = (extraHosts || []).indexOf(u.host) >= 0;
  if (!(u.protocol === 'https:' || (extra && u.protocol === 'http:' && /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(u.host)))) return null;
  if (!extra && (u.port || !HOSTS.some((h) => h[0].test(u.hostname) && h[1].test(u.pathname)))) return null;
  if (u.username || u.password) return null;
  const p = typeof s.keys.p256dh === 'string' ? unb64u(s.keys.p256dh) : null, a = typeof s.keys.auth === 'string' ? unb64u(s.keys.auth) : null;
  if (!p || p.length !== 65 || p[0] !== 4 || !a || a.length !== 16) return null;
  try { const e = crypto.createECDH('prime256v1'); e.generateKeys(); e.computeSecret(p); } catch (e) { return null; }   // a point on the curve
  return { endpoint: u.href, keys: { p256dh: b64u(p), auth: b64u(a) } };
}

// RFC 8291: encrypt one message for a subscription. `as` (the sender's one-off key pair) and `salt` are only passed in
// by the test; normally both are new for every message.
function encrypt(plain, sub, as, salt) {
  const uaPub = unb64u(sub.keys.p256dh), auth = unb64u(sub.keys.auth);
  const ecdh = crypto.createECDH('prime256v1');
  if (as) ecdh.setPrivateKey(unb64u(as)); else ecdh.generateKeys();
  const asPub = ecdh.getPublicKey(), secret = ecdh.computeSecret(uaPub);
  salt = salt ? unb64u(salt) : crypto.randomBytes(16);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPub, asPub]);
  const ikm = Buffer.from(crypto.hkdfSync('sha256', secret, auth, keyInfo, 32));
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const body = Buffer.concat([c.update(Buffer.concat([Buffer.from(plain), Buffer.from([2])])), c.final(), c.getAuthTag()]);   // one record: delimiter 0x02
  const head = Buffer.alloc(21); salt.copy(head, 0); head.writeUInt32BE(4096, 16); head[20] = asPub.length;
  return Buffer.concat([head, asPub, body]);
}
// the other way (what a browser does): only the test uses it, to read what the server sent
function decrypt(buf, uaPriv, auth) {
  const salt = buf.subarray(0, 16), idlen = buf[20], asPub = buf.subarray(21, 21 + idlen), ct = buf.subarray(21 + idlen);
  const ecdh = crypto.createECDH('prime256v1'); ecdh.setPrivateKey(unb64u(uaPriv));
  const uaPub = ecdh.getPublicKey(), secret = ecdh.computeSecret(asPub);
  const ikm = Buffer.from(crypto.hkdfSync('sha256', secret, unb64u(auth), Buffer.concat([Buffer.from('WebPush: info\0'), uaPub, asPub]), 32));
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const d = crypto.createDecipheriv('aes-128-gcm', cek, nonce); d.setAuthTag(ct.subarray(ct.length - 16));
  const out = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  let end = out.length - 1; while (end >= 0 && out[end] === 0) end--;
  if (out[end] !== 2) throw new Error('bad padding');
  return out.subarray(0, end);
}

// RFC 8292: the server's own key pair, made once and kept in the server's keys file (JWK, private part included)
function newKeys() {
  const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  return privateKey.export({ format: 'jwk' });
}
const pubOf = (jwk) => b64u(Buffer.concat([Buffer.from([4]), unb64u(jwk.x), unb64u(jwk.y)]));   // what the browser subscribes with
function vapid(endpoint, jwk, subject, now) {
  const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const claims = b64u(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor((now || Date.now()) / 1000) + 12 * 3600, sub: subject }));
  const key = crypto.createPrivateKey({ key: jwk, format: 'jwk' });
  const sig = crypto.sign('sha256', Buffer.from(head + '.' + claims), { key, dsaEncoding: 'ieee-p1363' });
  return 'vapid t=' + head + '.' + claims + '.' + b64u(sig) + ', k=' + pubOf(jwk);
}

// send one notification. Resolves { ok, status, gone }: gone = the push service says the subscription is no more
// (404, 410), so the caller forgets it. `msg` is what the service worker (push-sw.js) shows: { title, body, url, tag }.
function send(sub, msg, o) {
  const body = encrypt(JSON.stringify(msg), sub);
  const h = { 'Content-Type': 'application/octet-stream', 'Content-Encoding': 'aes128gcm', TTL: String(o.ttl || 86400),
    Urgency: o.urgent ? 'high' : 'normal', Authorization: vapid(sub.endpoint, o.keys, o.subject) };
  if (msg.tag && /^[A-Za-z0-9_-]{1,32}$/.test(msg.tag)) h.Topic = msg.tag;   // a newer one with the same tag replaces an undelivered one
  return fetch(sub.endpoint, { method: 'POST', headers: h, body, redirect: 'error', signal: AbortSignal.timeout(10000) })
    .then((r) => ({ ok: r.status >= 200 && r.status < 300, status: r.status, gone: r.status === 404 || r.status === 410 }),
      (e) => ({ ok: false, status: 0, err: String(e.message || e).slice(0, 120) }));
}

module.exports = { okSub, encrypt, decrypt, newKeys, pubOf, vapid, send, b64u, unb64u, HOSTS };
