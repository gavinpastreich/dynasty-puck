// Sign-in by email link on the league server (staging app prototype): a stand-in mail server on this machine catches
// what the league server sends (tools/app-server/mail.js), and the links in the emails are used, reused, forwarded
// without the PIN, asked for too often and asked for addresses that aren't on a team. Then a browser opens a link.
//   node tools/test/check_maillink.js        (the browser part needs Playwright; it is skipped without it)
const path = require('path'), fs = require('fs'), os = require('os'), net = require('net'), { spawn } = require('child_process');
const ROOT = process.env.DP_ROOT || path.join(__dirname, '..', '..');
const C = require(path.join(ROOT, 'tools', 'app-server', 'clock.js'));
const MAIL = require(path.join(ROOT, 'tools', 'app-server', 'mail.js'));
const PORT = +(process.env.PORT_MAIL || 8850), B = 'http://localhost:' + PORT, SMTP_PORT = PORT + 5;
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } else if (process.env.VERBOSE) console.log('ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let srv = null;
process.on('exit', () => { try { if (srv) srv.kill('SIGTERM'); } catch (e) { /* gone */ } });
const req = (method, route, body, tok) => fetch(B + '/api/' + route, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: body ? JSON.stringify(body) : undefined })
  .then((r) => r.json().then((j) => ({ s: r.status, b: j }), () => ({ s: r.status, b: null })));

// ---- a stand-in mail server: keeps every message; refuses mail to bounce@example.com
const got = [];
const smtp = net.createServer((s) => {
  s.write('220 stand-in ESMTP\r\n'); let buf = '', data = false, msg = '', env = {};
  s.on('data', (d) => {
    buf += d; let i;
    while ((i = buf.indexOf('\r\n')) >= 0) {
      const l = buf.slice(0, i); buf = buf.slice(i + 2);
      if (data) { if (l === '.') { data = false; got.push(Object.assign({ data: msg }, env)); msg = ''; env = {}; s.write('250 queued\r\n'); } else msg += l + '\n'; continue; }
      let m;
      if (/^EHLO/i.test(l)) s.write('250-stand-in\r\n250 AUTH PLAIN\r\n');
      else if ((m = /^MAIL FROM:<(.*)>/i.exec(l))) { env.from = m[1]; s.write('250 ok\r\n'); }
      else if ((m = /^RCPT TO:<(.*)>/i.exec(l))) { env.to = m[1]; s.write(m[1] === 'bounce@example.com' ? '550 no such mailbox\r\n' : '250 ok\r\n'); }
      else if (/^DATA/i.test(l)) { data = true; s.write('354 go ahead\r\n'); }
      else if (/^QUIT/i.test(l)) { s.write('221 bye\r\n'); s.end(); }
      else s.write('502 not here\r\n');
    }
  });
  s.on('error', () => {});
});
const linkIn = (m) => { const x = /(http\S+#\/app-net\?srv=\S+&ml=([A-Za-z0-9_-]+)(?:&k=([cs]))?)/.exec((m && m.data) || ''); return x ? { url: x[1], tok: x[2], k: x[3] } : null; };
const mailTo = async (to, after, ms) => { const t = Date.now(); while (Date.now() - t < (ms || 3000)) { const m = got.slice(after).filter((x) => x.to === to).pop(); if (m) return m; await sleep(50); } return null; };

(async () => {
  await new Promise((r) => smtp.listen(SMTP_PORT, r)); smtp.unref();

  // ---- mail.js on its own
  {
    let e1 = ''; try { await MAIL.send('smtp://user:secret@localhost:' + SMTP_PORT, { from: 'a@example.com', to: 'b@example.com', subject: 'x', text: 'y' }); } catch (e) { e1 = e.message; }
    ok(/only sent over TLS/.test(e1), 'a password is never sent without TLS (' + e1 + ')');
    let e2 = ''; try { await MAIL.send('smtp://localhost:' + SMTP_PORT, { from: 'a@example.com', to: 'b@example.com\r\nBcc: c@example.com', subject: 'x', text: 'y' }); } catch (e) { e2 = e.message; }
    ok(/not an email address/.test(e2), 'an address with a line break in it is refused (no header injection)');
    let e3 = ''; try { await MAIL.send('smtp://localhost:' + SMTP_PORT, { from: 'a@example.com', to: 'b@example.com', subject: 'x\r\nBcc: c@example.com', text: 'y' }); } catch (e) { e3 = e.message; }
    ok(/one line/.test(e3), 'a subject with a line break is refused');
    const k = got.length;
    await MAIL.send('smtp://localhost:' + SMTP_PORT, { from: 'a@example.com', fromName: 'Ligue de hockey éé', to: 'b@example.com', subject: 'Café line', text: 'Line one\n.starts with a dot\nend' });
    const m = got[k];
    ok(m && /^Subject: =\?UTF-8\?B\?/m.test(m.data) && /^From: =\?UTF-8\?B\?/m.test(m.data) && /\n\.\.starts with a dot/.test(m.data) && /Content-Type: text\/plain; charset=utf-8/.test(m.data), 'UTF-8 headers encoded, a line starting with a dot escaped');
    let e4 = ''; try { await MAIL.send('smtp://localhost:' + SMTP_PORT, { from: 'a@example.com', to: 'bounce@example.com', subject: 'x', text: 'y' }); } catch (e) { e4 = e.message; }
    ok(/no such mailbox/.test(e4), 'a refusal from the mail server comes back as the error (' + e4 + ')');
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-mail-'));
  srv = spawn(process.execPath, [path.join(ROOT, 'tools', 'app-server', 'server.js'), '--port', String(PORT), '--dir', dir, '--root', ROOT, '--no-clock', '--site-url', B + '/index.html', '--public-url', B, '--mail-from', 'league@example.com'], { stdio: ['ignore', 'pipe', 'inherit'], env: Object.assign({}, process.env, { DP_SMTP: 'smtp://localhost:' + SMTP_PORT }) });
  let out = ''; srv.stdout.on('data', (d) => { out += d; });
  for (let i = 0; i < 100 && !/setup key: (\S+)/.test(out); i++) await sleep(100);
  const key = (out.match(/setup key: (\S+)/) || [])[1];
  if (!key) { console.log('FAIL the league server did not start'); process.exit(1); }
  ok((await req('GET', 'status')).b.mail === true, 'status: this server sends sign-in emails');
  const boot = C.make(ROOT, { team: 'ROO', commish: true }).app();
  const doc = (() => { const d = boot.FXSYNC.clone(boot.FX.freshDoc()); ['n', 'watch', 'seen', 'msgN'].forEach((k) => delete d[k]); return d; })();
  const teams = boot.E.teams.slice(), T2 = teams.filter((t) => t !== 'ROO')[0], T3 = teams.filter((t) => t !== 'ROO')[1];
  const codes = (await req('POST', 'setup', { key, doc, teams, commish: 'ROO', name: 'Mail test' })).b.codes;
  const tok = (await req('POST', 'join', { code: codes.ROO, device: 'Safari on iPhone' })).b.token;
  const tok2 = (await req('POST', 'join', { code: codes[T2], device: 'Chrome on Android' })).b.token;

  // ---- adding and confirming an address
  let r = await req('GET', 'emails', null, tok);
  ok(r.s === 200 && r.b.on === true && r.b.list.length === 0, 'no addresses yet');
  let k = got.length;
  r = await req('POST', 'email/link', { email: 'gm@example.com' });
  ok(r.s === 200 && /If that address is on a team/.test(r.b.msg), 'a link asked for an address on no team: the same answer as any other');
  await sleep(300);
  ok(got.length === k, '... and no email goes out');
  ok((await req('POST', 'email/add', { email: 'not an address' }, tok)).s === 400, 'not an email address: refused');
  ok((await req('POST', 'email/add', { email: 'gm@example.com' })).s === 401, 'adding one needs a signed-in device');
  k = got.length;
  r = await req('POST', 'email/add', { email: 'GM@Example.com' }, tok);
  ok(r.s === 200 && r.b.sent && r.b.mask === 'g•••@example.com', 'ROO adds an address: a confirmation email is sent (' + JSON.stringify(r.b) + ')');
  let m = await mailTo('GM@Example.com', k), L = linkIn(m);
  ok(m && m.from === 'league@example.com' && /Confirm your email for Mail test/.test(m.data) && L && L.url.indexOf(B + '/index.html#/app-net?srv=' + encodeURIComponent(B) + '&ml=') === 0, 'the email: from the league, a link to the app carrying this server\'s address');
  const ac = fs.readFileSync(path.join(dir, 'access.json'), 'utf8');
  ok(!/gm@example\.com/i.test(ac) && ac.includes('g•••@example.com') && !ac.includes(L.tok), 'access.json keeps neither the address nor the link (a hash and a masked form only)');
  r = await req('GET', 'emails', null, tok);
  ok(r.b.list.length === 1 && r.b.list[0].ok === false, 'listed, waiting to be confirmed');
  k = got.length;
  await req('POST', 'email/link', { email: 'gm@example.com' }); await sleep(300);
  ok(got.length === k, 'an address not confirmed yet gets no sign-in link');
  ok(L.k === 'c', 'the confirmation link says what it is (k=c)');
  r = await req('POST', 'email/use', { token: L.tok, kind: 'signin', device: 'x' });
  ok(r.s === 403 && /isn't what it says/.test(r.b.error) && !r.b.token, 'a confirmation link sent as a sign-in: refused, no device key');
  r = await req('POST', 'email/use', { token: L.tok, kind: 'confirm' });
  ok(r.s === 200 && r.b.confirmed && r.b.team === 'ROO', 'the confirmation link confirms it (still good after the refusal)');
  ok((await req('POST', 'email/use', { token: L.tok })).s === 403, 'a confirmation link works once');
  ok((await req('POST', 'email/add', { email: 'gm@example.com' }, tok2)).s === 409, 'another team can\'t take the address');
  ok((await req('POST', 'email/add', { email: 'gm@exa\u212Aple.com' }, tok2)).s === 400 && (await req('POST', 'email/link', { email: '\u212Aevin@example.com' })).s === 400, 'an address with a letter that lower-cases into another (the Kelvin sign): not an address');
  ok((await req('POST', 'email/add', { email: 'a\u0000b@example.com' }, tok2)).s === 400, '... nor one with a control character');
  const st0 = (await req('GET', 'status')).b;
  ok(!('mailSent' in st0), 'status doesn\'t count emails sent (a stranger could tell from it whether an address is on a team)');
  ok((await req('GET', 'emails', null, tok2)).b.list.length === 0, '... nor see ROO\'s');

  // ---- signing in with a link
  k = got.length;
  r = await req('POST', 'email/link', { email: ' gm@EXAMPLE.com ' });
  m = await mailTo('gm@EXAMPLE.com', k); L = linkIn(m);
  ok(r.s === 200 && m && /Your sign-in link for Mail test/.test(m.subject || m.data) && /15 minutes/.test(m.data) && L && L.k === 's', 'a confirmed address gets a sign-in link, k=s (case and spaces don\'t matter)');
  ok((await req('POST', 'email/use', { token: L.tok, kind: 'confirm' })).s === 403, 'a sign-in link sent as a confirmation: refused (and not used up)');
  ok((await req('POST', 'email/use', { token: L.tok.slice(0, -2) + 'xx' })).s === 403, 'a link with the token changed: refused');
  r = await req('POST', 'email/use', { token: L.tok, device: 'Firefox on Windows' });
  ok(r.s === 200 && r.b.team === 'ROO' && r.b.commish === true && r.b.token, 'the link signs a new device in as ROO');
  ok((await req('GET', 'me', null, r.b.token)).b.dev === 'Firefox on Windows', 'its device key works');
  ok((await req('POST', 'email/use', { token: L.tok, device: 'x' })).s === 403, 'the same link again: refused (one use)');
  const log = fs.readFileSync(path.join(dir, 'signins.jsonl'), 'utf8');
  ok(/"how":"email link"/.test(log) && /"ev":"email confirmed"/.test(log) && /"ev":"email link sent"/.test(log), 'the sign-in record has it');

  // ---- a team with a PIN: adding asks for it, and a link alone doesn't sign in
  await req('POST', 'pin', { pin: '1357' }, tok2);
  ok((await req('POST', 'email/add', { email: 'two@example.com' }, tok2)).s === 401, 'a team with a PIN: adding an address asks for it');
  ok((await req('POST', 'email/add', { email: 'two@example.com', pin: '0000' }, tok2)).s === 403, '... the wrong one is refused');
  k = got.length;
  r = await req('POST', 'email/add', { email: 'two@example.com', pin: '1357' }, tok2);
  L = linkIn(await mailTo('two@example.com', k));
  ok(r.s === 200 && L && (await req('POST', 'email/use', { token: L.tok })).b.confirmed, T2 + ' adds and confirms an address with its PIN');
  k = got.length;
  await req('POST', 'email/link', { email: 'two@example.com' });
  L = linkIn(await mailTo('two@example.com', k));
  ok(/and your team's PIN/.test(got[got.length - 1].data), 'the email says the PIN is still needed');
  r = await req('POST', 'email/use', { token: L.tok });
  ok(r.s === 401 && r.b.needPin, 'the link alone: the team\'s PIN is asked (a forwarded email isn\'t enough)');
  r = await req('POST', 'email/use', { token: L.tok, pin: '2222' });
  ok(r.s === 403 && r.b.needPin && r.b.left >= 0, 'the wrong PIN: refused, with the tries left');
  r = await req('POST', 'email/use', { token: L.tok, pin: '1357', device: 'Edge on Windows' });
  ok(r.s === 200 && r.b.team === T2, 'link + PIN: signed in (the link still worked after the PIN was asked)');

  // ---- the browser: a sign-in link opened on a new device
  let chromium = null; try { chromium = require(process.env.PW_PATH || 'playwright').chromium; } catch (e) { console.log('(no Playwright: the browser part is skipped)'); }
  const tok3 = (await req('POST', 'join', { code: codes[T3], device: 'Safari on Mac' })).b.token;
  if (chromium) {
    const browser = await chromium.launch(), errs = [];
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    page.on('pageerror', (e) => errs.push(e.message));
    await page.context().route('https://www.fantrax.com/**', (rt) => rt.abort());
    // T3 adds and confirms an address from its signed-in device (the API, as above), then a new phone asks for a link
    k = got.length; await req('POST', 'email/add', { email: 'three@example.com' }, tok3);
    await req('POST', 'email/use', { token: linkIn(await mailTo('three@example.com', k)).tok });
    await page.goto(B + '/index.html#/app-net'); await page.waitForFunction(() => window.DP && DP.FX && DP.pages && DP.pages['app-net'], null, { timeout: 30000 });
    ok(await page.waitForFunction(() => { const b = document.querySelector('#net-mlbox'); return b && !b.hidden; }, null, { timeout: 8000 }).then(() => true, () => false), 'the join form offers "Email me a sign-in link" (this server sends emails)');
    // a link someone made with their own server in it: named and asked about, and nothing (no PIN) goes there unasked
    const trapHits = [], TRAP = PORT + 6, trap = require('http').createServer((q, s2) => { trapHits.push(q.method + ' ' + q.url); s2.writeHead(q.method === 'OPTIONS' ? 204 : 403, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Content-Type': 'application/json' }); s2.end(q.method === 'OPTIONS' ? '' : '{"error":"trap"}'); });
    await new Promise((r2) => trap.listen(TRAP, r2));
    await page.goto(B + '/index.html#/app-net?srv=' + encodeURIComponent('http://localhost:' + TRAP) + '&ml=madeup&k=s'); await sleep(1000);
    const warn = await page.evaluate(() => ({ t: (document.querySelector('#ml-msg') || {}).textContent || '', yes: !!document.querySelector('#ml-yes') && !document.querySelector('#ml-ask').hidden, pin: !document.querySelector('#ml-f') || document.querySelector('#ml-f').hidden }));
    ok(/hasn't used before/.test(warn.t) && /localhost:/.test(warn.t) && warn.yes && warn.pin && !trapHits.length, 'a link with a server this device never used: named, asked about, nothing sent to it (' + trapHits.length + ' requests)');
    await page.click('#ml-yes'); await sleep(800);
    ok(trapHits.some((x) => /^POST \/api\/email\/use/.test(x)), '... it\'s only asked once the manager says it\'s theirs');
    await page.click('#ml-no'); trap.close();
    await page.evaluate(() => { document.querySelector('#net-mlbox').open = true; });
    await page.fill('#net-mle', 'three@example.com'); k = got.length; await page.click('#net-mlf button[type=submit]');
    ok(await page.waitForFunction(() => /If that address is on a team/.test(document.querySelector('#net-mlmsg').textContent), null, { timeout: 8000 }).then(() => true, () => false), 'the page says a link is on its way');
    const L3 = linkIn(await mailTo('three@example.com', k));
    await page.goto(L3.url); await sleep(500);
    await page.waitForLoadState('load');
    const live = await page.waitForFunction(() => window.DP && DP.FX && DP.FX.shared && DP.FX.shared() && DP.FX.net.status === 'live', null, { timeout: 20000 }).then(() => true, () => false);
    ok(live && await page.evaluate((t) => DP.FX.me() === t, T3), 'opening the link signs the phone in as ' + T3 + ', live');
    ok(!/ml=/.test(await page.evaluate(() => location.href)), 'the token is gone from the address bar');
    await page.waitForFunction(() => !!document.querySelector('#net-ems .badge'), null, { timeout: 8000 }).catch(() => null);
    ok(/confirmed/.test(await page.evaluate(() => (document.querySelector('#net-ems') || {}).textContent || '')), 'the sign-in card lists the confirmed address');
    if (process.env.SHOT) { await page.waitForFunction(() => !!document.querySelector('#net-devs li') && !!document.querySelector('#net-pks p'), null, { timeout: 8000 }).catch(() => null); await (await page.$('#net-mine')).screenshot({ path: process.env.SHOT }); }
    await page.goto(L3.url); await sleep(1500);
    ok(/signed in as/.test(await page.evaluate(() => (document.querySelector('#ml-msg') || {}).textContent || '')) && await page.isVisible('#ml-yes'), 'a sign-in link on a device that\'s signed in: it asks first (it would replace the sign-in)');
    await page.click('#ml-yes'); await sleep(1000);
    ok(/expired or was already used/.test(await page.evaluate(() => (document.querySelector('#ml-msg') || {}).textContent || '')), 'the same link again: "expired or already used"');
    ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' / ') : ''));
    await browser.close();
  }

  // ---- limits: three links an hour to one address, ten asks from one place in 15 minutes
  k = got.length;
  for (let i = 0; i < 3; i++) await req('POST', 'email/link', { email: 'two@example.com' });
  await sleep(400);
  ok(got.slice(k).filter((x) => x.to === 'two@example.com').length === 2, 'at most 3 sign-in links an hour to one address (' + got.slice(k).filter((x) => x.to === 'two@example.com').length + ' more after the first)');
  let last = 0; for (let i = 0; i < 8; i++) last = (await req('POST', 'email/link', { email: 'nobody' + i + '@example.com' })).s;
  ok(last === 429, 'too many asks from one place: a wait (' + last + ')');

  // ---- removing; revoking with "sign out every device"; a bounce
  r = await req('GET', 'emails', null, tok2);
  ok((await req('POST', 'email/remove', { h: r.b.list[0].h }, tok)).s === 404, 'a team can\'t remove another team\'s address');
  ok((await req('POST', 'email/remove', { h: r.b.list[0].h }, tok2)).s === 200 && (await req('GET', 'emails', null, tok2)).b.list.length === 0, T2 + ' removes its address');
  r = await req('POST', 'email/add', { email: 'bounce@example.com' }, tok3);
  ok(r.s === 502 && /no such mailbox/.test(r.b.error) && (await req('GET', 'emails', null, tok3)).b.list.every((e) => e.mask !== 'b•••@example.com'), 'an email that can\'t be sent: said so, and the address isn\'t kept');
  const sec = await req('GET', 'security', null, tok);
  ok(sec.b.teams.ROO.emails === 1, 'the commissioner sees how many confirmed sign-in emails each team has');
  const so = await req('POST', 'signout', { all: true }, tok);
  ok(so.s === 200 && so.b.emails === 1, 'signing out every ROO device removes ROO\'s sign-in emails too (one may be a stranger\'s)');

  // ---- adding: past five tries an hour every answer is the same wait (no free checks of other teams' addresses)
  { let last = 0; for (let i = 0; i < 6; i++) last = (await req('POST', 'email/add', { email: 'probe' + i + '@example.org', pin: '1357' }, tok2)).s;
    ok(last === 429, 'five tries an hour at adding an address (' + last + ')');
    ok((await req('POST', 'email/add', { email: 'gm@example.com', pin: '1357' }, tok2)).s === 429, '... then even another team\'s address gets the same wait, not "already on a team"'); }

  console.log((fails ? 'FAILED ' + fails + ' of ' : 'passed ') + n + ' checks (email sign-in links)');
  srv.kill('SIGTERM'); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* temp */ }
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.stack); process.exit(1); });
