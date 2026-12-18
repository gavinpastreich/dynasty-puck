#!/usr/bin/env node
/* Alerts with the auction room closed (tools/auction-server/alerts.js), end to end against the real server, a
   stand-in push service (it checks each request the way a browser's push service does and reads the message with the
   device's own key) and a stand-in mail server:
   what each team is told (outbid, a max put up, a hometown player, a win, the room opening, pausing and running again),
   to which devices (only signed-in ones of that team; a push service's "gone" forgets one), the team's choices, the
   email code, batched emails that leave out what's no longer true, and what survives a restart.
   Usage: node tools/test/check_auction_alerts.js */
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process'), os = require('os');
const WP = require(path.join(__dirname, '..', 'app-server', 'webpush.js'));
const SERVER = path.join(__dirname, '..', 'auction-server', 'server.js');
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-auction-alerts-'));
const PORT = 8740 + Math.floor(Math.random() * 50), URL0 = 'http://127.0.0.1:' + PORT;
const FP = PORT + 60, MP = PORT + 61;
let pass = 0, fail = 0, proc = null, out = '';
const ok = (c, m) => { if (c) { pass++; } else { fail++; console.log('FAIL', m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- the stand-ins (tools/test/auction_test_fakes.js)
const FK = require(path.join(__dirname, 'auction_test_fakes.js'));
const PS = FK.pushService(FP, 'mailto:auction@example.test'), MS = FK.mailServer(MP);
const got = PS.got, gone = PS.gone, device = PS.device, to = PS.to, bodies = PS.bodies, mails = MS.mails, subj = MS.subj, textOf = MS.text;
async function until(fn, ms) { const t = Date.now(); while (Date.now() - t < (ms || 3000)) { const v = fn(); if (v) return v; await sleep(40); } return fn(); }

// ---------------------------------------------------------------- the auction server
function start() {
  out = '';
  proc = cp.spawn(process.execPath, [SERVER, '--port', String(PORT), '--dir', DIR, '--tick-ms', '100', '--push-hosts', '127.0.0.1:' + FP, '--vapid-subject', 'mailto:auction@example.test',
    '--site-url', 'https://site.example/dp', '--mail-gap-ms', '1500'], { stdio: ['ignore', 'pipe', 'pipe'], env: Object.assign({}, process.env, { AUCTION_SMTP: 'smtp://localhost:' + MP, AUCTION_MAIL_FROM: 'auction@example.test' }) });
  proc.stdout.on('data', (d) => { out += d; }); proc.stderr.on('data', (d) => { out += d; });
  return (async () => { for (let i = 0; i < 100; i++) { try { const r = await fetch(URL0 + '/api/status'); if (r.ok) return; } catch (e) { /* not yet */ } await sleep(100); } throw new Error('server did not start: ' + out); })();
}
function kill() { return new Promise((r) => { if (!proc || proc.exitCode !== null) return r(); proc.once('exit', r); proc.kill('SIGTERM'); }); }
async function call(method, p, tok, b) {
  const h = {}; if (tok) h.Authorization = 'Bearer ' + tok; if (b) h['Content-Type'] = 'application/json';
  const r = await fetch(URL0 + p, { method, headers: h, body: b ? JSON.stringify(b) : undefined });
  let j = null; try { j = await r.json(); } catch (e) { j = {}; }
  j.status = r.status; return j;
}
const act = (tok, a) => call('POST', '/api/act', tok, { a });
const al = (tok, b) => (b ? call('POST', '/api/alerts', tok, b) : call('GET', '/api/alerts', tok));
const TEAMS = ['ROO', 'TommyG10', 'Wags8210', 'BULLIES', 'nbracken', 'SPG', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12', 'T13', 'T14'];
function setupDoc() {
  const pool = [];
  for (let i = 1; i <= 60; i++) pool.push({ id: 'p' + i, n: 'Player ' + i, pos: ['C', 'LW', 'RW', 'D', 'G'][i % 5], nhl: 'TOR', age: 25, v: 300, htd: i === 9 ? 'T10' : undefined });
  return { id: 'alerts27', settings: { name: 'Alert test', openSecs: 3600, extSecs: 120, nomPerTeam: 20, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } },
    teams: TEAMS.map((t) => ({ t, name: 'Team ' + t, abbr: t.slice(0, 3).toUpperCase(), color: '#2255aa', budget: 5000, spots: 15 })), pool };
}

(async function main() {
  await PS.listen(); await MS.listen();
  await start();
  ok(/notifications on \(sender mailto:auction@example\.test\), email on \(from auction@example\.test\), room at https:\/\/site\.example\/dp\//.test(out), 'the start-up says alerts are on, the sender, and where the room is: ' + (out.match(/Alerts with[^\n]*/) || [''])[0]);
  const key = (/SETUP KEY: (\S+)/.exec(out) || [])[1];
  const su = await call('POST', '/api/setup', null, { key, setup: setupDoc(), commishPassword: 'commish-secret-1' });
  ok(su.ok, 'setup');
  const cm = su.token, tok = {};
  for (const t of TEAMS) tok[t] = (await call('POST', '/api/login', null, { team: t, password: su.passwords[t] })).token;
  const roo2 = (await call('POST', '/api/login', null, { team: 'ROO', password: su.passwords.ROO })).token;
  let st = await call('GET', '/api/status');
  ok(st.alerts && st.alerts.web === true && st.alerts.mail === true, 'status says notifications and email are on');

  // ---- what a team sees, and who may see it
  let v = await al(tok.ROO);
  ok(v.status === 200 && v.web.avail && v.web.on === false && v.web.n === 0 && WP.unb64u(v.web.key).length === 65 && v.mail.avail && !v.mail.ok, 'a team: notifications and email available, off, with the server\'s public key');
  ok(Object.keys(v.kinds).join() === 'bids,won,turn,home,room' && Object.values(v.kinds).every((x) => x === true), 'every kind of alert is on to start');
  ok((await al(cm)).status === 403 && (await al(null)).status === 401, 'the commissioner (no team) and no sign-in get no alert settings');
  // ---- devices
  const dR1 = device('roo1'), dR2 = device('roo2'), dT = device('tommy'), dW = device('wags'), d10 = device('t10');
  ok((await al(tok.ROO, { sub: { endpoint: 'https://evil.example/collect', keys: dR1.sub.keys } })).status === 400, 'a subscription on an unknown host is refused');
  ok((await al(tok.ROO, { sub: { endpoint: dR1.sub.endpoint, keys: { p256dh: 'AAAA', auth: dR1.sub.keys.auth } } })).status === 400, 'a subscription with a bad key is refused');
  v = await al(tok.ROO, { sub: dR1.sub, dev: 'Chrome on Android' });
  ok(v.status === 200 && v.web.on === true && v.web.n === 1, 'a device turns notifications on');
  v = await al(roo2, { sub: dR2.sub });
  ok(v.web.on === true && v.web.n === 2, 'a second device of the same team');
  ok((await al(tok.TommyG10)).web.n === 0, 'another team doesn\'t count ROO\'s devices');
  await al(tok.TommyG10, { sub: dT.sub }); await al(tok.Wags8210, { sub: dW.sub }); await al(tok.T10, { sub: d10.sub });
  let k0 = got.length;
  v = await al(tok.ROO, { test: 'web' });
  await until(() => to('roo1', k0).length);
  const t1 = to('roo1', k0)[0];
  ok(v.status === 200 && t1 && !t1.why.length && /Test: alerts for Team ROO/.test(t1.msg.body) && t1.msg.url === '#/auction-room', 'a test goes to this device, signed and readable only with its key: ' + (t1 && JSON.stringify(t1.msg)));
  ok(!to('roo2', k0).length, '... and not to the team\'s other device');
  ok(t1 && t1.k === v.web.key, 'the push service sees the server\'s public key');

  // ---- the room opens
  k0 = got.length;
  ok((await act(cm, { type: 'cm.start' })).ok, 'the commissioner starts the auction');
  await until(() => to('roo1', k0).length && to('roo2', k0).length && to('t10', k0).length);
  ok(['roo1', 'roo2', 'tommy', 'wags', 't10'].every((n) => bodies(n, k0).some((b) => /The auction is open/.test(b))), 'every device with notifications on: "The auction is open"');
  // ---- outbid
  k0 = got.length;
  let r = await act(tok.ROO, { type: 'nominate', pid: 'p1', amt: 100 });
  const L1 = r.view.lots.find((l) => l.pid === 'p1').id;
  r = await act(tok.TommyG10, { type: 'bid', lot: L1, amt: 110 });
  await until(() => bodies('roo1', k0).some((b) => /Outbid/.test(b)));
  const ob = to('roo1', k0).find((x) => /Outbid/.test(x.msg.body));
  ok(r.ok && ob && /^⚠️ Outbid on Player 1: Team TommyG10 leads at \$1\.1M, ends \w{3} \d+:\d\d [AP]M E[SD]T$/.test(ob.msg.body), 'ROO is told it was outbid, by whom, the price and the end (league time): ' + (ob && ob.msg.body));
  ok(ob && ob.msg.title === 'Alert test · Team ROO' && /^[0-9a-f]{24}$/.test(ob.msg.tag), 'titled with the auction and the team; tagged so a newer one on the same player replaces it');
  ok(bodies('roo2', k0).some((b) => /Outbid on Player 1/.test(b)), '... on both of ROO\'s devices');
  ok(!bodies('tommy', k0).length, 'the team that bid isn\'t told about its own bid');
  // ---- a max set before a player is up
  k0 = got.length;
  ok((await act(tok.Wags8210, { type: 'max', pid: 'p2', amt: 300 })).ok && (await act(tok.TommyG10, { type: 'max', pid: 'p4', amt: 120 })).ok, 'Wags and Tommy set maxes on players not up yet');
  await act(tok.ROO, { type: 'nominate', pid: 'p2', amt: 100 });
  await act(tok.ROO, { type: 'nominate', pid: 'p4', amt: 200 });
  await until(() => bodies('wags', k0).length && bodies('tommy', k0).length);
  ok(bodies('wags', k0).some((b) => /^🤖 Player 2 is up: your max bid leads at \$1\.1M/.test(b)), 'Wags: his player is up and the max leads: ' + bodies('wags', k0).join(' | '));
  ok(bodies('tommy', k0).some((b) => /^⚠️ Player 4 is up and your max bid doesn't lead: Team ROO is at \$2\.0M/.test(b)), 'Tommy: his player is up and the max doesn\'t lead: ' + bodies('tommy', k0).join(' | '));
  // ---- a hometown player
  k0 = got.length;
  await act(tok.ROO, { type: 'nominate', pid: 'p9', amt: 100 });
  await until(() => bodies('t10', k0).length);
  ok(bodies('t10', k0).some((b) => /^🏠 Player 9 is up for bids, and you have his hometown discount/.test(b)), 'T10: his hometown-discount player is up: ' + bodies('t10', k0).join(' | '));
  // ---- the team's choices: Tommy turns off wins
  v = await al(tok.TommyG10, { kinds: { won: false, bogus: true } });
  ok(v.status === 200 && v.kinds.won === false && v.kinds.bids === true && !('bogus' in v.kinds), 'a team turns one kind off (unknown kinds ignored)');
  // ---- won: Tommy's lot closes (no push, he turned wins off); Wags's closes (pushed)
  k0 = got.length;
  const L2 = (await al(tok.ROO)) && (await call('GET', '/api/state', cm)).view.lots.find((l) => l.pid === 'p2').id;
  await act(cm, { type: 'cm.clock', lot: L1, secs: 1 }); await act(cm, { type: 'cm.clock', lot: L2, secs: 1 });
  await until(() => bodies('wags', k0).some((b) => /You won/.test(b)), 4000);
  ok(bodies('wags', k0).some((b) => /^✅ You won Player 2 for \$1\.1M: 1 year$/.test(b)), 'Wags is told he won, the price and the years: ' + bodies('wags', k0).join(' | '));
  ok(!bodies('tommy', k0).some((b) => /You won/.test(b)), 'Tommy (wins turned off) isn\'t');
  // ---- pause and resume, with the reason
  k0 = got.length;
  await act(cm, { type: 'cm.pause', why: 'checking a contract' });
  await until(() => bodies('roo1', k0).length);
  ok(bodies('roo1', k0).some((b) => /^⏸ The auction is paused: checking a contract/.test(b)), 'a pause, with its reason');
  k0 = got.length;
  await act(cm, { type: 'cm.resume' });
  await until(() => bodies('roo1', k0).length);
  ok(bodies('roo1', k0).some((b) => /running again/.test(b)), '... and running again');
  // ---- signed out: no more alerts to that device
  await call('POST', '/api/logout', roo2, {});
  k0 = got.length;
  r = await act(tok.ROO, { type: 'nominate', pid: 'p5', amt: 100 });
  const L5 = r.view.lots.find((l) => l.pid === 'p5').id;
  await act(tok.SPG, { type: 'bid', lot: L5, amt: 110 });
  await until(() => bodies('roo1', k0).length);
  await sleep(300);
  ok(bodies('roo1', k0).some((b) => /Outbid on Player 5/.test(b)) && !to('roo2', k0).length, 'a device that signed out gets nothing more; the other still does');
  ok((await al(tok.ROO)).web.n === 1, '... and the team has one device on');
  // ---- a new team password from the commissioner ends T10's device's alerts
  await call('POST', '/api/team-password', cm, { team: 'T10' });
  k0 = got.length;
  await act(tok.ROO, { type: 'nominate', pid: 'p18', amt: 100 }); await act(cm, { type: 'cm.pause', why: 'x' }); await act(cm, { type: 'cm.resume' });
  await until(() => bodies('roo1', k0).length >= 2); await sleep(300);
  ok(!to('t10', k0).length, 'a team given a new password: its old devices get no alerts');
  // ---- a push service says a device is gone: forgotten
  gone.add('wags'); k0 = got.length;
  await act(cm, { type: 'cm.pause', why: 'y' });
  await until(() => to('wags', k0).length); await sleep(200);
  ok((await al(tok.Wags8210)).web.n === 0, 'a device the push service says is gone is forgotten');
  await act(cm, { type: 'cm.resume' });

  // ---- email
  let m0 = mails.length;
  v = await al(tok.ROO, { email: 'not an address' });
  ok(v.status === 400, 'a bad address is refused');
  v = await al(tok.ROO, { email: 'Roo.Manager@Example.com' });
  await until(() => mails.length > m0);
  const cmail = mails[m0], code = cmail && (/: (\d{6})/.exec(textOf(cmail)) || [])[1];
  ok(v.status === 200 && v.mail.wait && !v.mail.ok && v.mail.to === 'r•••@example.com' && cmail && cmail.to === 'roo.manager@example.com' && code, 'an address gets a six-digit code (shown masked in the room): ' + (cmail && subj(cmail)));
  v = await al(tok.ROO, { code: code === '000000' ? '111111' : '000000' });
  ok(v.status === 403 && /5 tries left/.test(v.err), 'a wrong code: refused, tries counted');
  v = await al(tok.ROO, { code: code.slice(0, 3) + ' ' + code.slice(3) });
  ok(v.status === 200 && v.mail.ok && !v.mail.wait, 'the right code (typed with a space) turns email alerts on');
  const raw = fs.readFileSync(path.join(DIR, 'alerts.json'), 'utf8');
  ok((fs.statSync(path.join(DIR, 'alerts.json')).mode & 0o077) === 0 && raw.indexOf(code) < 0, 'alerts.json is private to the server and keeps no code');
  // a burst goes in one email
  m0 = mails.length;
  r = await act(tok.ROO, { type: 'nominate', pid: 'p20', amt: 100 }); const L20 = r.view.lots.find((l) => l.pid === 'p20').id;
  r = await act(tok.ROO, { type: 'nominate', pid: 'p21', amt: 100 }); const L21 = r.view.lots.find((l) => l.pid === 'p21').id;
  await act(tok.BULLIES, { type: 'bid', lot: L20, amt: 110 }); await act(tok.BULLIES, { type: 'bid', lot: L21, amt: 110 });
  await until(() => mails.length > m0, 5000);
  const e1 = mails[m0];
  ok(e1 && /^Alert test · Team ROO: 2 alerts \(⚠️? ?Outbid on Player 2[01]/.test(subj(e1)) || (e1 && /2 alerts/.test(subj(e1))), 'two outbids close together: one email, "2 alerts": ' + (e1 && subj(e1)));
  ok(e1 && /Outbid on Player 20: Team BULLIES leads at \$1\.1M/.test(textOf(e1)) && /Outbid on Player 21/.test(textOf(e1)) && /https:\/\/site\.example\/dp\/#\/auction-room/.test(textOf(e1)), 'it lists both, with the link to the room');
  // an outbid that's no longer true when the email goes is left out
  m0 = mails.length;
  await sleep(1600);
  await act(tok.BULLIES, { type: 'bid', lot: L5, amt: 120 });   // L5: SPG led; BULLIES now (not ROO's news)
  r = await act(tok.ROO, { type: 'bid', lot: L20, amt: 120 });   // ROO back on top of p20
  await act(tok.SPG, { type: 'bid', lot: L20, amt: 130 });       // outbid again...
  await act(tok.ROO, { type: 'bid', lot: L20, amt: 140 });       // ...and back on top before the email goes
  await sleep(2500);
  ok(mails.length === m0, 'an outbid that\'s no longer true by the time the email goes: no email (' + (mails.length - m0) + ')');
  // one on a player sold since says who got him
  await act(tok.ROO, { type: 'bid', lot: L21, amt: 120 });   // ROO leads p21 again (BULLIES had it)
  m0 = mails.length;
  await act(tok.SPG, { type: 'bid', lot: L21, amt: 150 });   // outbid, and the lot closes before the email goes
  await act(cm, { type: 'cm.clock', lot: L21, secs: 1 });
  await until(() => mails.length > m0, 5000);
  const e2 = mails[m0];
  ok(e2 && /Player 21 went to Team SPG for \$1\.5M/.test(textOf(e2)) && !/Outbid on Player 21/.test(textOf(e2)), 'an outbid on a player sold since says who got him: ' + (e2 && textOf(e2).split('\n')[2]));
  // a test email, then off
  m0 = mails.length;
  v = await al(tok.ROO, { test: 'mail' });
  await until(() => mails.length > m0);
  ok(v.status === 200 && mails[m0] && /Test: the auction's alerts for Team ROO come to this address/.test(textOf(mails[m0])), 'a test email');
  // ---- the commissioner sees who has alerts on (counts, never the address)
  const dv = await call('GET', '/api/devices', cm);
  ok(dv.status === 200 && dv.alerts && dv.alerts.by && dv.alerts.by.ROO && dv.alerts.by.ROO.web === 1 && dv.alerts.by.ROO.mail === true && !dv.alerts.by.T14 && dv.alerts.sent > 0 && dv.alerts.mails > 0,
    'the commissioner\'s Devices view: which teams have alerts on, and how: ' + JSON.stringify(dv.alerts && dv.alerts.by && dv.alerts.by.ROO));
  ok(!/example\.com|@/.test(JSON.stringify(dv.alerts)), '... with no email addresses in it');
  ok((await call('GET', '/api/devices', tok.ROO)).status === 403, '... and only for the commissioner');
  // ---- a restart keeps the devices, the address and the server's key
  const key1 = (await al(tok.ROO)).web.key;
  await kill(); await start();
  v = await al(tok.ROO);
  ok(v.web.key === key1 && v.web.n === 1 && v.mail.ok, 'after a restart: the same server key, the device and the address');
  k0 = got.length;
  r = await act(tok.ROO, { type: 'nominate', pid: 'p30', amt: 100 }); const L30 = r.view.lots.find((l) => l.pid === 'p30').id;
  await act(tok.T7, { type: 'bid', lot: L30, amt: 110 });
  await until(() => bodies('roo1', k0).length);
  ok(bodies('roo1', k0).some((b) => /Outbid on Player 30: Team T7/.test(b)), '... and alerts keep coming');
  v = await al(tok.ROO, { email: '' });
  ok(v.status === 200 && !v.mail.ok && !v.mail.to, 'email alerts off');
  v = await al(tok.ROO, { off: 'web' });
  ok(v.status === 200 && !v.web.on && v.web.n === 0, 'notifications off for this device');
  ok(!got.some((x) => x.why.length), 'every push the server sent passed the push service\'s checks' + (got.filter((x) => x.why.length).map((x) => ' ' + x.name + ': ' + x.why.join(',')).join('')));
  await kill(); PS.close(); MS.close();
  console.log((fail ? '❌' : '✅') + ' auction alerts: ' + pass + ' checks passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e); console.error(out.slice(-2000)); await kill(); process.exit(1); });
