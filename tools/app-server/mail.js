/* Sending one email (a sign-in link) over SMTP: plain Node, nothing to install.
 *
 *   send(url, {from, to, subject, text}) -> Promise
 *   url: smtps://user:password@smtp.example.com:465   TLS from the first byte (Gmail: an app password, port 465)
 *        smtp://user:password@smtp.example.com:587    STARTTLS (required: a password is never sent in the clear)
 *        smtp://localhost:2525                        no TLS and no password, only to this machine (tests, a local relay)
 * The password belongs in an environment variable (DP_SMTP), never on the command line or in a file in the repository.
 * Addresses and the subject may not hold line breaks (no header injection); the body is sent as UTF-8 text. */
'use strict';
const net = require('net'), tls = require('tls'), crypto = require('crypto');

// plain ASCII only (letters, digits and the usual marks): no control characters, nothing that lower-cases into another
// address (the Kelvin sign is a K that becomes "k")
const EMAIL = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]{1,64}@[A-Za-z0-9.-]{1,180}\.[A-Za-z]{2,24}$/;
const okAddr = (a) => typeof a === 'string' && a.length <= 200 && EMAIL.test(a);
const local = (h) => h === 'localhost' || h === '127.0.0.1' || h === '::1';
// a header value: plain ASCII as it is, anything else as UTF-8 base64 (RFC 2047)
const hdr = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : '=?UTF-8?B?' + Buffer.from(s, 'utf8').toString('base64') + '?=');
// a display name ("Dynasty Puck: 2027 auction" has a colon, which a bare name can't): plain ASCII in quotes, anything else encoded
const nameHdr = (s) => (/^[\x20-\x7e]*$/.test(s) ? '"' + s.replace(/[\\"]/g, '\\$&') + '"' : hdr(s));

function lineClient(sock) {
  let buf = ''; const lines = [], waiters = []; let dead = null;
  const pump = () => {
    while (waiters.length) {
      if (dead) { waiters.shift().bad(dead); continue; }
      const i = lines.findIndex((l) => /^\d{3}(?: |$)/.test(l));
      if (i < 0) return;
      waiters.shift().ok(lines.splice(0, i + 1));
    }
  };
  sock.on('data', (d) => { buf += d.toString('utf8'); let i; while ((i = buf.indexOf('\n')) >= 0) { lines.push(buf.slice(0, i).replace(/\r$/, '')); buf = buf.slice(i + 1); } pump(); });
  const fail = (e) => { dead = dead || e; pump(); };
  sock.on('error', fail); sock.on('close', () => fail(new Error('the mail server closed the connection')));
  sock.setTimeout(20000, () => { fail(new Error('the mail server took too long')); sock.destroy(); });
  const reply = () => new Promise((ok, bad) => { waiters.push({ ok, bad }); pump(); });
  return { reply, cmd: (c) => { sock.write(c + '\r\n'); return reply(); }, off: () => { sock.removeAllListeners('data'); sock.removeAllListeners('error'); sock.removeAllListeners('close'); sock.setTimeout(0); } };
}
const code = (r) => +String(r[r.length - 1] || '').slice(0, 3);
function want(r, ...codes) { if (codes.indexOf(code(r)) < 0) throw new Error('the mail server said: ' + String(r[r.length - 1] || '').slice(0, 160)); return r; }

async function send(url, m) {
  const u = new URL(url), secure = u.protocol === 'smtps:';
  if (!/^smtps?:$/.test(u.protocol)) throw new Error('the mail server address starts smtps:// or smtp://');
  const host = u.hostname.replace(/^\[|\]$/g, ''), port = +u.port || (secure ? 465 : 587);
  if (!okAddr(m.from) || !okAddr(m.to)) throw new Error('not an email address');
  if (/[\r\n]/.test(m.subject || '')) throw new Error('a subject is one line');
  let sock = await new Promise((ok, bad) => {
    const s = secure ? tls.connect({ host, port, servername: host }, () => ok(s)) : net.connect({ host, port }, () => ok(s));
    s.once('error', bad); s.setTimeout(20000, () => { s.destroy(); bad(new Error('the mail server didn\'t answer')); });
  });
  sock.setTimeout(0);
  let c = lineClient(sock), safe = secure;
  try {
    want(await c.reply(), 220);
    let r = want(await c.cmd('EHLO dynasty-puck'), 250);
    if (!secure && r.some((l) => /STARTTLS/i.test(l))) {
      want(await c.cmd('STARTTLS'), 220);
      c.off();
      sock = await new Promise((ok, bad) => { const s = tls.connect({ socket: sock, servername: host }, () => { s.setTimeout(0); ok(s); }); s.once('error', bad); s.setTimeout(20000, () => { s.destroy(); bad(new Error('the mail server didn\'t finish starting TLS')); }); });
      c = lineClient(sock); safe = true;
      want(await c.cmd('EHLO dynasty-puck'), 250);
    }
    if (!safe && !local(host)) throw new Error('the mail server offers no TLS: not sending');
    if (u.username) {
      if (!safe) throw new Error('a password is only sent over TLS');
      want(await c.cmd('AUTH PLAIN ' + Buffer.from('\0' + decodeURIComponent(u.username) + '\0' + decodeURIComponent(u.password)).toString('base64')), 235);
    }
    want(await c.cmd('MAIL FROM:<' + m.from + '>'), 250);
    want(await c.cmd('RCPT TO:<' + m.to + '>'), 250, 251);
    want(await c.cmd('DATA'), 354);
    const domain = m.from.split('@')[1];
    const head = ['From: ' + (m.fromName ? nameHdr(String(m.fromName)) + ' ' : '') + '<' + m.from + '>', 'To: <' + m.to + '>', 'Subject: ' + hdr(m.subject || ''),
      'Date: ' + new Date().toUTCString().replace('GMT', '+0000'), 'Message-ID: <' + crypto.randomBytes(12).toString('hex') + '@' + domain + '>',
      'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: 8bit', 'Auto-Submitted: auto-generated'];
    const text = String(m.text || '').replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..');
    want(await c.cmd(head.join('\r\n') + '\r\n\r\n' + text + '\r\n.'), 250);
    await c.cmd('QUIT').catch(() => null);
  } finally { try { sock.end(); } catch (e) { /* closed */ } }
  return true;
}

module.exports = { send, okAddr };
