/* Passkeys (WebAuthn) for the league server: plain Node, nothing to install.
 *
 * A manager who is signed in on a device can add a passkey (the phone's or computer's own sign-in: Face ID, a
 * fingerprint, Windows Hello, a security key). Later, on that device or any device the passkey syncs to, "Sign in
 * with a passkey" replaces the join code and the team PIN. The server never sees anything secret: it keeps each
 * passkey's public key and checks a fresh signature at every sign-in.
 *
 * What is checked (the WebAuthn Level 2 steps that matter for a site that doesn't ask for attestation):
 *   adding:   the browser's client data says webauthn.create, carries the challenge this server handed out (once, for
 *             five minutes, to that signed-in device) and the page's origin; the authenticator data is for this site
 *             (rpIdHash), the user was present, and it carries a new credential with an ES256, RS256 or EdDSA key.
 *   sign-in:  webauthn.get, a challenge from this server not used before and not expired, the same origin, the
 *             credential's own site, the user present, a valid signature over authenticatorData + SHA-256(clientData),
 *             and a signature counter that moved forward (when the authenticator keeps one: a counter that goes back
 *             means a copy of the key may exist, so the sign-in is refused).
 * Attestation (which make of authenticator it is) isn't asked for or checked: any passkey the manager's device makes
 * is fine for a fantasy league. */
'use strict';
const crypto = require('crypto');

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const unb64u = (s) => Buffer.from(String(s || ''), 'base64url');
const sha256 = (b) => crypto.createHash('sha256').update(b).digest();

// ---------------------------------------------------------------- CBOR (RFC 8949), the part WebAuthn uses
// decode(buf, pos) -> [value, next position]; maps become Maps (COSE keys are small integers, some negative)
function decode(buf, pos) {
  pos = pos || 0;
  if (pos >= buf.length) throw new Error('CBOR: ran out of data');
  const ib = buf[pos++], mt = ib >> 5, ai = ib & 31;
  let n;
  if (ai < 24) n = ai;
  else if (ai === 24) { n = buf.readUInt8(pos); pos += 1; }
  else if (ai === 25) { n = buf.readUInt16BE(pos); pos += 2; }
  else if (ai === 26) { n = buf.readUInt32BE(pos); pos += 4; }
  else if (ai === 27) { const big = buf.readBigUInt64BE(pos); pos += 8; if (big > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('CBOR: number too large'); n = Number(big); }
  else throw new Error('CBOR: indefinite lengths are not used by WebAuthn');
  switch (mt) {
    case 0: return [n, pos];
    case 1: return [-1 - n, pos];
    case 2: if (pos + n > buf.length) throw new Error('CBOR: bytes run past the end'); return [buf.subarray(pos, pos + n), pos + n];
    case 3: if (pos + n > buf.length) throw new Error('CBOR: text runs past the end'); return [buf.subarray(pos, pos + n).toString('utf8'), pos + n];
    case 4: { const a = []; for (let i = 0; i < n; i++) { const r = decode(buf, pos); a.push(r[0]); pos = r[1]; } return [a, pos]; }
    case 5: { const m = new Map(); for (let i = 0; i < n; i++) { const k = decode(buf, pos), v = decode(buf, k[1]); m.set(k[0], v[0]); pos = v[1]; } return [m, pos]; }
    case 6: return decode(buf, pos);   // a tag: the value inside
    default:
      if (ai === 20) return [false, pos]; if (ai === 21) return [true, pos]; if (ai === 22) return [null, pos];
      throw new Error('CBOR: unsupported simple value');
  }
}

// ---------------------------------------------------------------- authenticator data
function parseAuthData(ad) {
  if (!Buffer.isBuffer(ad) || ad.length < 37) throw new Error('authenticator data too short');
  const out = { rpIdHash: ad.subarray(0, 32), flags: ad[32], count: ad.readUInt32BE(33) };
  out.up = !!(out.flags & 1); out.uv = !!(out.flags & 4); out.at = !!(out.flags & 0x40);
  if (out.at) {
    let p = 37 + 16;   // after the AAGUID
    if (ad.length < p + 2) throw new Error('credential data too short');
    const L = ad.readUInt16BE(p); p += 2;
    if (L < 16 || L > 1023 || ad.length < p + L) throw new Error('bad credential id');
    out.credId = ad.subarray(p, p + L); p += L;
    const k = decode(ad, p); out.cose = k[0];
  }
  return out;
}

// COSE public key (a CBOR map) -> {alg, jwk}: ES256 (P-256), RS256, EdDSA (Ed25519)
function coseToJwk(m) {
  if (!(m instanceof Map)) throw new Error('the public key is not a COSE key');
  const kty = m.get(1), alg = m.get(3);
  if (kty === 2 && alg === -7 && m.get(-1) === 1) {
    const x = m.get(-2), y = m.get(-3);
    if (!Buffer.isBuffer(x) || !Buffer.isBuffer(y) || x.length !== 32 || y.length !== 32) throw new Error('bad P-256 key');
    return { alg: -7, jwk: { kty: 'EC', crv: 'P-256', x: b64u(x), y: b64u(y) } };
  }
  if (kty === 3 && alg === -257) {
    const n = m.get(-1), e = m.get(-2);
    if (!Buffer.isBuffer(n) || !Buffer.isBuffer(e) || n.length < 256) throw new Error('bad RSA key (2048 bits at least)');
    return { alg: -257, jwk: { kty: 'RSA', n: b64u(n), e: b64u(e) } };
  }
  if (kty === 1 && alg === -8 && m.get(-1) === 6) {
    const x = m.get(-2); if (!Buffer.isBuffer(x) || x.length !== 32) throw new Error('bad Ed25519 key');
    return { alg: -8, jwk: { kty: 'OKP', crv: 'Ed25519', x: b64u(x) } };
  }
  throw new Error('this kind of passkey isn\'t supported (ES256, RS256 or Ed25519 only)');
}
const ALGS = [-7, -8, -257];

function checkSig(alg, jwk, data, sig) {
  const key = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  if (alg === -7) return crypto.verify('sha256', data, { key, dsaEncoding: 'der' }, sig);
  if (alg === -257) return crypto.verify('sha256', data, key, sig);
  if (alg === -8) return crypto.verify(null, data, key, sig);
  return false;
}

function clientData(s) {
  const raw = unb64u(s); if (!raw.length || raw.length > 4096) throw new Error('missing client data');
  let cd; try { cd = JSON.parse(raw.toString('utf8')); } catch (e) { throw new Error('client data is not JSON'); }
  return { raw, cd };
}

// the options a browser's navigator.credentials.create() needs (binary fields as base64url; the page turns them
// back into bytes). user.id is random per passkey: a device can hold one passkey per team, and excludeCredentials
// stops it from adding a second.
function regOptions(o) {
  return {
    challenge: o.challenge, rp: { id: o.rp, name: o.rpName || 'Dynasty Puck' },
    user: { id: b64u(crypto.randomBytes(16)), name: o.userName, displayName: o.displayName || o.userName },
    pubKeyCredParams: ALGS.map((alg) => ({ type: 'public-key', alg })), timeout: 120000, attestation: 'none',
    authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'preferred' },
    excludeCredentials: (o.exclude || []).map((id) => ({ type: 'public-key', id }))
  };
}

// a new passkey: {id, clientDataJSON, attestationObject} (base64url) against the challenge record {challenge, origin,
// rp}; -> {id, alg, jwk, count, uv} or throws with the reason
function verifyRegistration(b, ch) {
  const { cd } = clientData(b.clientDataJSON);
  if (cd.type !== 'webauthn.create') throw new Error('not a passkey creation');
  if (!ch || cd.challenge !== ch.challenge) throw new Error('the challenge doesn\'t match (start again)');
  if (cd.origin !== ch.origin) throw new Error('made on another site (' + String(cd.origin).slice(0, 60) + ')');
  if (cd.crossOrigin) throw new Error('made inside another site\'s frame');
  const ao = decode(unb64u(b.attestationObject))[0];
  if (!(ao instanceof Map) || !Buffer.isBuffer(ao.get('authData'))) throw new Error('bad attestation object');
  const ad = parseAuthData(ao.get('authData'));
  if (!ad.rpIdHash.equals(sha256(Buffer.from(ch.rp)))) throw new Error('the passkey is for another site');
  if (!ad.up) throw new Error('the authenticator didn\'t confirm someone was there');
  if (!ad.at || !ad.credId) throw new Error('no new credential in the answer');
  if (b64u(ad.credId) !== String(b.id || '')) throw new Error('the credential id doesn\'t match');
  const k = coseToJwk(ad.cose);
  return { id: b64u(ad.credId), alg: k.alg, jwk: k.jwk, count: ad.count, uv: ad.uv };
}

// a sign-in: {id, clientDataJSON, authenticatorData, signature} against the challenge record and the stored passkey
// {alg, jwk, rp, count}; -> {count, uv} or throws with the reason
function verifyAssertion(b, ch, cred) {
  const { raw, cd } = clientData(b.clientDataJSON);
  if (cd.type !== 'webauthn.get') throw new Error('not a passkey sign-in');
  if (!ch || cd.challenge !== ch.challenge) throw new Error('the challenge doesn\'t match (start again)');
  if (cd.origin !== ch.origin) throw new Error('signed on another site (' + String(cd.origin).slice(0, 60) + ')');
  if (cd.crossOrigin) throw new Error('signed inside another site\'s frame');
  if (cred.rp !== ch.rp) throw new Error('the passkey belongs to another address of this league (' + cred.rp + ')');
  const adb = unb64u(b.authenticatorData), ad = parseAuthData(adb);
  if (!ad.rpIdHash.equals(sha256(Buffer.from(cred.rp)))) throw new Error('the passkey is for another site');
  if (!ad.up) throw new Error('the authenticator didn\'t confirm someone was there');
  const sig = unb64u(b.signature); if (!sig.length) throw new Error('no signature');
  if (!checkSig(cred.alg, cred.jwk, Buffer.concat([adb, sha256(raw)]), sig)) throw new Error('the signature doesn\'t check out');
  if ((ad.count || cred.count) && ad.count <= cred.count) throw new Error('the passkey\'s counter went backwards (a copy of it may exist)');
  return { count: ad.count, uv: ad.uv };
}

module.exports = { decode, parseAuthData, coseToJwk, regOptions, verifyRegistration, verifyAssertion, b64u, unb64u, sha256, ALGS };
