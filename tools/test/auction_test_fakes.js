// Stand-ins for the tests of the auction server's alerts (check_auction_alerts.js, auction_manager_browser_check.js):
// a push service that checks each request the way a browser's does (a VAPID signature from the server's key, the
// encryption headers) and reads the message with the device's own key, and a mail server that keeps every message.
'use strict';
const crypto = require('crypto'), http = require('http'), net = require('net'), path = require('path');
const WP = require(path.join(__dirname, '..', 'app-server', 'webpush.js'));

// a push service on 127.0.0.1:port. subject: the sender the server must name (VAPID "sub")
function pushService(port, subject) {
  const base = 'http://127.0.0.1:' + port, devs = {}, got = [], gone = new Set();
  // a device: a P-256 key pair and an auth secret, as a browser makes them; sub is what PushManager.subscribe() gives
  const device = (name) => {
    const e = crypto.createECDH('prime256v1'); e.generateKeys();
    const d = { name, priv: WP.b64u(e.getPrivateKey()), sub: { endpoint: base + '/push/' + name, expirationTime: null, keys: { p256dh: WP.b64u(e.getPublicKey()), auth: WP.b64u(crypto.randomBytes(16)) } } };
    devs[name] = d; return d;
  };
  const srv = http.createServer((rq, rs) => {
    const chunks = []; rq.on('data', (d) => chunks.push(d)); rq.on('end', () => {
      if (api.mute) { api.mute++; return; }   // (a push service that takes no message and says nothing)
      const body = Buffer.concat(chunks), name = rq.url.replace(/^\/push\//, ''), x = { name, why: [] };
      const a = String(rq.headers.authorization || '').match(/^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/);
      if (!a) x.why.push('no VAPID');
      else {
        const raw = WP.unb64u(a[4]), pub = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: WP.b64u(raw.subarray(1, 33)), y: WP.b64u(raw.subarray(33, 65)) }, format: 'jwk' });
        if (!crypto.verify('sha256', Buffer.from(a[1] + '.' + a[2]), { key: pub, dsaEncoding: 'ieee-p1363' }, WP.unb64u(a[3]))) x.why.push('bad signature');
        const c = JSON.parse(WP.unb64u(a[2]));
        if (c.aud !== base) x.why.push('aud');
        if (subject && c.sub !== subject) x.why.push('sub ' + c.sub);
        if (!(c.exp > Date.now() / 1000 && c.exp <= Date.now() / 1000 + 86400)) x.why.push('exp');
        x.k = a[4];
      }
      if (rq.headers['content-encoding'] !== 'aes128gcm' || !(+rq.headers.ttl > 0)) x.why.push('headers');
      const d = devs[name];
      if (d) { try { x.msg = JSON.parse(WP.decrypt(body, d.priv, d.sub.keys.auth)); } catch (e) { x.why.push('decrypt: ' + e.message); } }
      got.push(x);
      rs.writeHead(gone.has(name) ? 410 : x.why.length ? 400 : 201); rs.end();
    });
  });
  const api = { mute: 0, base, devs, got, gone, device, listen: () => new Promise((r) => srv.listen(port, '127.0.0.1', r)), close: () => srv.close(),
    to: (name, k0) => got.slice(k0 || 0).filter((x) => x.name === name), bodies: (name, k0) => got.slice(k0 || 0).filter((x) => x.name === name).map((x) => (x.msg || {}).body || '') };
  return api;
}

// a mail server on 127.0.0.1:port (no TLS, no password: mail.js allows that to this machine only); a recipient that starts with
// "nobody@" is refused the way real ones are, naming the address (so a check can see it doesn't reach the commissioner)
function mailServer(port) {
  const mails = [];
  const srv = net.createServer((s) => {
    s.write('220 stand-in ESMTP\r\n'); let buf = '', data = false, msg = '', env = {};
    s.on('data', (d) => {
      buf += d; let i;
      while ((i = buf.indexOf('\r\n')) >= 0) {
        const l = buf.slice(0, i); buf = buf.slice(i + 2);
        if (data) { if (l === '.') { data = false; mails.push(Object.assign({ data: msg, at: Date.now() }, env)); msg = ''; env = {}; s.write('250 queued\r\n'); } else msg += l + '\n'; continue; }
        let m;
        if (/^EHLO/i.test(l)) s.write('250-stand-in\r\n250 AUTH PLAIN\r\n');
        else if ((m = /^MAIL FROM:<(.*)>/i.exec(l))) { env.from = m[1]; s.write('250 ok\r\n'); }
        else if ((m = /^RCPT TO:<(.*)>/i.exec(l))) { if (/^nobody@/i.test(m[1])) s.write('550 5.1.1 <' + m[1] + '>: Recipient address rejected: User unknown\r\n'); else { env.to = m[1]; s.write('250 ok\r\n'); } }
        else if (/^DATA/i.test(l)) { data = true; s.write('354 go ahead\r\n'); }
        else if (/^QUIT/i.test(l)) { s.write('221 bye\r\n'); s.end(); }
        else s.write('502 not here\r\n');
      }
    });
    s.on('error', () => {});
  });
  // the subject and the text, decoded (mail.js writes non-ASCII as RFC 2047 / base64)
  const subj = (m) => { const x = /^Subject: (.*)$/m.exec(m.data) || ['', '']; return x[1].replace(/=\?UTF-8\?B\?([^?]+)\?=/g, (a, b) => Buffer.from(b, 'base64').toString('utf8')).replace(/\s+/g, ' '); };
  const text = (m) => { const i = m.data.indexOf('\n\n'), b = m.data.slice(i + 2); return /Content-Transfer-Encoding: base64/i.test(m.data) ? Buffer.from(b.replace(/\s+/g, ''), 'base64').toString('utf8') : b; };
  return { mails, subj, text, listen: () => new Promise((r) => srv.listen(port, '127.0.0.1', r)), close: () => srv.close() };
}
module.exports = { pushService, mailServer };
