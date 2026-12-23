#!/usr/bin/env node
/* Alerts with the auction room closed (tools/auction-server/alerts.js), end to end against the real server, a
   stand-in push service (it checks each request the way a browser's push service does and reads the message with the
   device's own key) and a stand-in mail server:
   what each team is told (outbid, a max put up, a hometown player, a win, the room opening, pausing and running again),
   to which devices (only signed-in ones of that team; a push service's "gone" forgets one), the team's choices, the
   email code, batched emails that leave out what's no longer true, and what survives a restart; a team's ★ list; what a
   lost password or a new auction clears; a disk that can't be written and a file that can't be read.
   Usage: node tools/test/check_auction_alerts.js */
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process'), os = require('os');
const WP = require(path.join(__dirname, '..', 'app-server', 'webpush.js'));
const SERVER = path.join(__dirname, '..', 'auction-server', 'server.js');
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-auction-alerts-'));
const PORT = +process.env.PORT || 8740 + Math.floor(Math.random() * 50), URL0 = 'http://127.0.0.1:' + PORT;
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
  for (let i = 1; i <= 60; i++) pool.push({ id: 'p' + i, n: 'Player ' + i, pos: ['C', 'LW', 'RW', 'D', 'G'][i % 5], nhl: 'TOR', age: 25, v: 300, htd: i === 9 || i === 58 || i === 59 ? 'T10' : i === 57 ? 'ROO' : undefined });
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
  ok(Object.keys(v.kinds).join() === 'bids,want,won,turn,calls,home,room' && Object.values(v.kinds).every((x) => x === true), 'every kind of alert is on to start');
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
  // one browser, two teams (a shared computer): its alerts follow the team that signed in last, never both
  const dS = device('shared');
  await al(tok.T13, { sub: dS.sub }); v = await al(tok.T12, { sub: dS.sub });
  ok(v.web.n === 1 && (await al(tok.T13)).web.n === 0, 'a browser turned on for a second team stops getting the first team\'s alerts');
  await al(tok.T12, { off: 'web' });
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
  ok(bodies('t10', k0).some((b) => /^🏠 Player 9 is up for bids, and you have his hometown discount \(you pay 10% less than your bid\)/.test(b)), 'T10: his hometown-discount player is up: ' + bodies('t10', k0).join(' | '));
  // the hometown alert turned off, or no discount in this auction: the team still hears that a player it set a max on is up
  // (it heard nothing, and with no discount it was told it pays 10% less)
  k0 = got.length; await al(tok.T10, { kinds: { home: false } }); await act(tok.T10, { type: 'max', pid: 'p58', amt: 200 }); await act(tok.T14, { type: 'nominate', pid: 'p58', amt: 100 }); await until(() => bodies('t10', k0).length);
  ok(bodies('t10', k0).length === 1 && /^🤖 Player 58 is up: your max bid leads/.test(bodies('t10', k0)[0]), 'T10, hometown alerts off: a hometown player it has a max on: ' + bodies('t10', k0).join(' | '));
  k0 = got.length; await al(tok.T10, { kinds: { home: true } }); await act(cm, { type: 'cm.settings', patch: { htdPct: 0 }, force: true }); await act(tok.T10, { type: 'max', pid: 'p59', amt: 200 }); await act(tok.T14, { type: 'nominate', pid: 'p59', amt: 100 }); await until(() => bodies('t10', k0).length);
  ok(bodies('t10', k0).length === 1 && /^🤖 Player 59 is up: your max bid leads/.test(bodies('t10', k0)[0]), 'no hometown discount in this auction: nobody is told of one: ' + bodies('t10', k0).join(' | '));
  await act(cm, { type: 'cm.settings', patch: { htdPct: 10 }, force: true });
  // ---- ★ lists: a player on a team's list put up by another team
  v = await al(tok.TommyG10, { want: { p6: true, p7: true, nobody: true, p8: 'yes' } });
  ok(v.status === 200 && v.want.join() === 'p6,p7', 'a team saves its ★ list (players not in the pool, and anything but true/false, ignored): ' + v.want);
  ok((await al(tok.ROO)).want.length === 0, '... which is its own: another team\'s list is empty');
  await al(tok.ROO, { want: { p6: true } });
  ok((await act(tok.TommyG10, { type: 'max', pid: 'p7', amt: 300 })).ok, 'Tommy also sets a max on p7');
  k0 = got.length;
  await act(tok.ROO, { type: 'nominate', pid: 'p6', amt: 100 }); await act(tok.ROO, { type: 'nominate', pid: 'p7', amt: 100 });
  await until(() => bodies('tommy', k0).length >= 2); await sleep(300);
  ok(bodies('tommy', k0).some((b) => /^★ Player 6 \(on your list\) is up for bids: Team ROO leads at \$1\.0M, ends /.test(b)), 'Tommy: a player on his list is up, who leads and the price: ' + bodies('tommy', k0).join(' | '));
  ok(bodies('tommy', k0).filter((b) => /Player 7/.test(b)).length === 1 && bodies('tommy', k0).some((b) => /^🤖 Player 7 is up: your max bid leads/.test(b)), 'a player on the list he also has a max on: one alert (the max\'s)');
  ok(!bodies('roo1', k0).some((b) => /on your list/.test(b)), 'the team that put him up isn\'t told about its own list');
  v = await al(tok.TommyG10, { want: { p7: false } });
  ok(v.want.join() === 'p6', 'a player taken off the list');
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
  // ---- what the commissioner did is said as that: a sale corrected, taken back or reopened; an undone bid; a lot taken down
  k0 = got.length;
  r = await act(cm, { type: 'cm.fixsale', lot: L2, team: 'T10', amt: 120, why: 'wrong team' });
  await until(() => bodies('wags', k0).length && bodies('t10', k0).length);
  ok(r.ok && bodies('wags', k0).some((b) => /The commissioner corrected the sale of Player 2: .+ for \$1\.2M, 1 year$/.test(b)), 'the team that lost a corrected sale is told: ' + bodies('wags', k0).join(' | '));
  ok(bodies('t10', k0).some((b) => /You won Player 2 for \$1\.2M/.test(b)), '... and the team that has him now');
  k0 = got.length;
  const sale2 = async () => (await call('GET', '/api/state', cm)).view.done.filter((d) => d.pid === 'p2' && !d.ret && !d.void).pop().id;   // a correction is a new entry
  await act(cm, { type: 'cm.fixsale', lot: await sale2(), team: 'T10', amt: 130 }); await until(() => bodies('t10', k0).length); await sleep(200);
  ok(bodies('t10', k0).length === 1 && /corrected the sale of Player 2: yours for \$1\.3M/.test(bodies('t10', k0)[0]), 'a price corrected for the same team is said once: ' + bodies('t10', k0).join(' | '));
  k0 = got.length;
  await act(cm, { type: 'cm.unsell', lot: await sale2(), how: 'pool' }); await until(() => bodies('t10', k0).length);
  ok(bodies('t10', k0).some((b) => /The commissioner took back the sale of Player 2: he's in the pool again/.test(b)), 'a sale taken back: ' + bodies('t10', k0).join(' | '));
  k0 = got.length;
  r = await act(tok.ROO, { type: 'nominate', pid: 'p28', amt: 100 }); if (!r.ok) console.log('nominate p28: ' + r.err);
  const L28 = r.view.lots.find((l) => l.pid === 'p28').id;
  await act(tok.Wags8210, { type: 'bid', lot: L28, amt: 110 }); await until(() => bodies('roo1', k0).some((b) => /Outbid on Player 28/.test(b)));
  k0 = got.length;
  await act(cm, { type: 'cm.undo', lot: L28 }); await until(() => bodies('wags', k0).length && bodies('roo1', k0).length);
  ok(bodies('wags', k0).some((b) => /The commissioner undid the last bid on Player 28: .+ leads at \$1\.0M/.test(b)) && !bodies('wags', k0).some((b) => /Outbid/.test(b)), 'an undone bid isn\'t "Outbid": ' + bodies('wags', k0).join(' | '));
  ok(bodies('roo1', k0).some((b) => /undid the last bid on Player 28: you lead at \$1\.0M/.test(b)), 'the team that leads again is told');
  k0 = got.length;
  await act(cm, { type: 'cm.void', lot: L28 }); await until(() => bodies('roo1', k0).length);
  ok(bodies('roo1', k0).some((b) => /The commissioner took Player 28 down: your bid is gone/.test(b)), 'a lot taken down');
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
  ok(mails[m0] && /^From: "Alert test" <auction@example\.test>$/m.test(mails[m0].data), 'the sender\'s name is quoted (an auction name can have a colon): ' + (mails[m0] && (/^From: .*$/m.exec(mails[m0].data) || [''])[0]));
  // a max that leads, and a player on the list, in an email: said as they are, not as "Outbid"
  await act(tok.ROO, { type: 'max', pid: 'p40', amt: 300 }); await al(tok.ROO, { want: { p41: true } });
  await sleep(1600); m0 = mails.length;
  await act(tok.TommyG10, { type: 'nominate', pid: 'p40', amt: 100 }); await act(tok.TommyG10, { type: 'nominate', pid: 'p41', amt: 100 });
  r = await act(tok.TommyG10, { type: 'nominate', pid: 'p57', amt: 100 }); await sleep(200); await act(tok.SPG, { type: 'bid', lot: r.view.lots.find((l) => l.pid === 'p57').id, amt: 130 });
  await until(() => mails.slice(m0).some((m) => m.to === 'roo.manager@example.com'), 5000);
  const e3 = mails.slice(m0).find((m) => m.to === 'roo.manager@example.com'), e3t = e3 ? textOf(e3) : '';
  ok(/🤖 Player 40 is up: your max bid leads at \$1\.1M/.test(e3t) && !/Outbid on Player 40/.test(e3t), 'emailed: a max that leads says so (not "Outbid"): ' + e3t.split('\n').slice(2, 5).join(' / '));
  ok(/★ Player 41 \(on your list\) is up for bids: Team TommyG10 leads at \$1\.0M/.test(e3t), 'emailed: a player on the list is up');
  ok(/🏠 Player 57 is up for bids, and you have his hometown discount \(you pay 10% less than your bid\)\. Team SPG leads at \$1\.3M/.test(e3t), 'emailed: a hometown player, with the price as it is when the email goes: ' + (/🏠.*/.exec(e3t) || ['nothing'])[0]);
  // a mail server's refusal: the team is told; the commissioner sees what went wrong without the address in it
  v = await al(tok.T9, { email: 'nobody@example.com' });
  ok(v.status === 502 && /\(address\)/.test(v.err) && !/nobody@/.test(v.err), 'an address the mail server refuses: the team is told, without the address echoed: ' + v.err);
  // ---- the commissioner sees who has alerts on (counts, never the address)
  const dv = await call('GET', '/api/devices', cm);
  ok(dv.status === 200 && dv.alerts && dv.alerts.by && dv.alerts.by.ROO && dv.alerts.by.ROO.web === 1 && dv.alerts.by.ROO.mail === true && !dv.alerts.by.T14,
    'the commissioner\'s Devices view: which teams have alerts on, and how: ' + JSON.stringify(dv.alerts && dv.alerts.by && dv.alerts.by.ROO));
  ok(!/example\.com|@/.test(JSON.stringify(dv.alerts)), '... with no email addresses in it, the mail server\'s refusal included: ' + dv.alerts.err);
  ok(['sent', 'mails', 'failed', 'push', 'mail'].every((k2) => !(k2 in dv.alerts) || typeof dv.alerts[k2] === 'boolean') && dv.alerts.errAt > 0, '... and no running counts (one that ticks when a player is put up would show who had a max on him)');
  // a disk that can't take alerts.json: logged, and the room goes on
  fs.mkdirSync(path.join(DIR, 'alerts.json.tmp'));
  v = await al(tok.SPG, { kinds: { room: false } });
  ok(v.status === 200 && /alerts\.json not saved \(EISDIR\)/.test(out) && (await call('GET', '/api/status')).ok, 'alerts.json can\'t be written: logged, the server carries on');
  k0 = got.length;
  r = await act(tok.ROO, { type: 'nominate', pid: 'p31', amt: 100 }); await act(tok.T7, { type: 'bid', lot: r.view.lots.find((l) => l.pid === 'p31').id, amt: 110 });
  await until(() => bodies('roo1', k0).length);
  ok(bodies('roo1', k0).some((b) => /Outbid on Player 31/.test(b)) && proc.exitCode === null, '... and alerts still go');
  fs.rmdirSync(path.join(DIR, 'alerts.json.tmp'));
  await al(tok.SPG, { kinds: { room: true } });
  ok((await call('GET', '/api/devices', tok.ROO)).status === 403, '... and only for the commissioner');
  // ---- a restart keeps the devices, the address and the server's key
  const key1 = (await al(tok.ROO)).web.key;
  await kill(); await start();
  v = await al(tok.ROO);
  ok(v.web.key === key1 && v.web.n === 1 && v.mail.ok, 'after a restart: the same server key, the device and the address');
  ok((await al(tok.TommyG10)).want.join() === 'p6', '... and the ★ lists');
  k0 = got.length;
  r = await act(tok.ROO, { type: 'nominate', pid: 'p30', amt: 100 }); const L30 = r.view.lots.find((l) => l.pid === 'p30').id;
  await act(tok.T7, { type: 'bid', lot: L30, amt: 110 });
  await until(() => bodies('roo1', k0).length);
  ok(bodies('roo1', k0).some((b) => /Outbid on Player 30: Team T7/.test(b)), '... and alerts keep coming');
  v = await al(tok.ROO, { email: '' });
  ok(v.status === 200 && !v.mail.ok && !v.mail.to, 'email alerts off');
  v = await al(tok.ROO, { off: 'web' });
  ok(v.status === 200 && !v.web.on && v.web.n === 0, 'notifications off for this device');
  // ---- a slow auction: a team with no nominations left gets one back (here the commissioner gives it)
  const d14 = device('t14'); await al(tok.T14, { sub: d14.sub });
  ok((await act(cm, { type: 'cm.team', team: 'T14', tok: 0 })).ok, 'the commissioner sets T14\'s nominations to 0');
  k0 = got.length;
  await act(cm, { type: 'cm.team', team: 'T14', tok: 2 });
  await until(() => bodies('t14', k0).length); await sleep(200);
  ok(bodies('t14', k0).some((b) => /^🎯 You can put a player up again \(2 nominations\)$/.test(b)), 'a nomination back: the team is told it can put a player up again: ' + bodies('t14', k0).join(' | '));
  k0 = got.length;
  await act(cm, { type: 'cm.team', team: 'T14', tok: 3 }); await sleep(400);
  ok(!bodies('t14', k0).length, '... only when it had none (2 to 3 says nothing)');
  // ---- the last players: everyone is told, a nomination back isn't news meanwhile, and it's taken back
  await act(cm, { type: 'cm.team', team: 'T14', tok: 0 }); await sleep(300); k0 = got.length;
  r = await act(cm, { type: 'cm.last', end: 1 }); const nUp = r.view.lots.length;
  await until(() => bodies('t14', k0).length); await act(cm, { type: 'cm.team', team: 'T14', tok: 2 }); await sleep(400);
  ok(nUp > 1 && bodies('t14', k0).join(' | ') === '🏁 Last players: nobody new goes up, and the auction ends when the ' + nUp + ' who are up are sold', 'the last players: every team is told, and nothing about a nomination nobody can use: ' + bodies('t14', k0).join(' | '));
  k0 = got.length; await act(cm, { type: 'cm.last', off: 1 }); await until(() => bodies('t14', k0).length); await sleep(200);
  ok(bodies('t14', k0).join(' | ') === '🔨 Teams can put players up again', '... and when it\'s taken back: ' + bodies('t14', k0).join(' | '));
  // at a set time: no alert when it's set or moved, one when it happens
  k0 = got.length; await act(cm, { type: 'cm.lastat', to: Date.now() + 36e5 }); await act(cm, { type: 'cm.lastat', to: Date.now() + 1800 }); await sleep(900); const early = bodies('t14', k0).length; await until(() => bodies('t14', k0).length); await sleep(300);
  ok(!early && bodies('t14', k0).join(' | ') === '🏁 Last players: nobody new goes up, and the auction ends when the ' + nUp + ' who are up are sold', 'the last players at a set time: told when it happens, not before: ' + bodies('t14', k0).join(' | '));
  k0 = got.length; await act(cm, { type: 'cm.last', off: 1 }); await until(() => bodies('t14', k0).length); await sleep(200);
  // ---- a lost password: the email alerts go with the sign-ins (whoever had it may have pointed them anywhere)
  const mailOn = async (tk, addr) => {
    const m1 = mails.length; await al(tk, { email: addr });
    await until(() => mails.slice(m1).some((m) => m.to === addr));
    const c = (/: (\d{6})/.exec(textOf(mails.slice(m1).find((m) => m.to === addr))) || [])[1];
    return (await al(tk, { code: c })).mail.ok;
  };
  ok(await mailOn(tok.BULLIES, 'bullies@example.com') && await mailOn(tok.T7, 't7@example.com') && await mailOn(tok.T8, 't8@example.com'), 'three teams turn email alerts on');
  const np = await call('POST', '/api/team-password', cm, { team: 'BULLIES' });
  const bu2 = (await call('POST', '/api/login', null, { team: 'BULLIES', password: np.password })).token;
  ok(np.ok && !(await al(bu2)).mail.ok && !(await al(bu2)).mail.to, 'a new password from the commissioner: the team\'s email alerts are off');
  r = await call('POST', '/api/password', tok.T7, { old: su.passwords.T7, password: 'a-new-password-7', others: false });
  ok(r.ok && !r.mailOff && (await al(tok.T7)).mail.ok, 'a password changed without signing the others out: email alerts stay');
  r = await call('POST', '/api/password', tok.T7, { old: 'a-new-password-7', password: 'a-newer-password-7', others: true });
  ok(r.ok && r.mailOff === true && !(await al(tok.T7)).mail.ok && (await al(tok.T7)).status === 200, '... with the others signed out: email alerts off (this device stays signed in, and is told)');
  r = await call('POST', '/api/logout', tok.T8, { all: true });
  const t8b = (await call('POST', '/api/login', null, { team: 'T8', password: su.passwords.T8 })).token;
  ok(r.ok && r.mailOff === true && !(await al(t8b)).mail.ok, '"sign out everywhere": email alerts off');
  // ---- a sign-in that ran out (120 days unused) gets no more alerts, even if it never comes back to be turned away
  const d11 = device('t11'); await al(tok.T11, { sub: d11.sub });
  await kill();
  const AJ = path.join(DIR, 'access.json'), ac = JSON.parse(fs.readFileSync(AJ, 'utf8'));
  Object.values(ac.sessions).forEach((x) => { if (x.t === 'T11') x.used = Date.now() - 121 * 864e5; });
  fs.writeFileSync(AJ, JSON.stringify(ac));
  await start();
  k0 = got.length;
  await act(cm, { type: 'cm.pause', why: 'z' });
  await until(() => bodies('tommy', k0).length); await sleep(300);
  ok(bodies('tommy', k0).some((b) => /paused: z/.test(b)) && !to('t11', k0).length, 'a device whose sign-in ran out gets nothing (another team\'s still does)');
  await act(cm, { type: 'cm.resume' });
  // ---- a new auction: no team's alerts carry over (not the devices, the addresses, the lists or the choices)
  const keyOld = (await al(tok.ROO)).web.key;
  const doc2 = setupDoc(); doc2.id = 'alerts28';
  const su2 = await call('POST', '/api/setup', cm, { key, setup: doc2, commishPassword: 'commish-secret-2', confirm: 'START OVER' });
  const roo3 = su2.ok && (await call('POST', '/api/login', null, { team: 'ROO', password: su2.passwords.ROO })).token;
  const tg3 = su2.ok && (await call('POST', '/api/login', null, { team: 'TommyG10', password: su2.passwords.TommyG10 })).token;
  v = roo3 && await al(roo3);
  const aj = JSON.parse(fs.readFileSync(path.join(DIR, 'alerts.json'), 'utf8'));
  ok(su2.ok && v && v.web.n === 0 && !v.mail.to && !v.mail.ok && v.want.length === 0 && Object.keys(aj.teams).length === 0, 'a new auction set up: no team has alerts on, an address or a list');
  ok(v && v.web.key === keyOld && (await al(tg3)).kinds.won === true, '... the server key stays, and every team\'s choices start over');
  // ---- before the start: contract calls not made, a day before they close (once); then a queue that puts a player up
  const cm2 = su2.token, dC = device('calls'), dD = device('allmade');
  const mkCall = (id, t) => ({ id, t, n: 'Kept ' + id, pos: 'C', nhl: 'TOR', age: 24, v: 300, kind: 'rfa', sal: 200, opts: [[1, 200], [2, 300]], proj: 1, base: { c: [200, 0, 0, 0, 0, 0], sp: 1 } });
  const doc3 = setupDoc(); doc3.id = 'alerts29'; doc3.calls = [mkCall('k1', 'ROO'), mkCall('k2', 'ROO'), mkCall('k3', 'TommyG10')];
  const su3 = await call('POST', '/api/setup', cm2, { key, setup: doc3, commishPassword: 'commish-secret-3', confirm: 'START OVER' });
  const roo4 = su3.ok && (await call('POST', '/api/login', null, { team: 'ROO', password: su3.passwords.ROO })).token;
  const tg4 = su3.ok && (await call('POST', '/api/login', null, { team: 'TommyG10', password: su3.passwords.TommyG10 })).token;
  ok(su3.ok && !!roo4, 'an auction with contract calls set up' + (su3.ok ? '' : ': ' + su3.err));
  await al(roo4, { sub: dC.sub }); await al(tg4, { sub: dD.sub });
  ok((await act(tg4, { type: 'call', pid: 'k3', y: 0 })).ok, 'one team makes its call');
  k0 = got.length;
  await act(su3.token, { type: 'cm.settings', patch: { callsBy: Date.now() + 3 * 864e5 } }); await sleep(900);
  ok(!to('calls', k0).length, 'three days before they close: nothing yet');
  await act(su3.token, { type: 'cm.settings', patch: { callsBy: Date.now() + 20 * 36e5 } });
  await until(() => to('calls', k0).length); await sleep(900);
  ok(bodies('calls', k0).length === 1 && /2 contract calls to make by/.test(bodies('calls', k0)[0]) && to('calls', k0)[0].msg.url === '#/auction-calls', 'inside the last day, a team with calls left is told, once: ' + bodies('calls', k0).join(' / '));
  ok(!to('allmade', k0).length, '... and a team that made its calls isn\'t');
  ok((await act(roo4, { type: 'queue', on: 'now', items: [{ pid: 'p5' }] })).ok, 'a player queued before the start');
  m0 = mails.length; await al(roo4, { email: 'roo.manager@example.com' }); await until(() => mails.length > m0);
  await al(roo4, { code: (/: (\d{6})/.exec(textOf(mails[m0])) || [])[1] }); await sleep(400); m0 = mails.length;
  k0 = got.length;
  await act(su3.token, { type: 'cm.start', force: 1 });
  await until(() => bodies('calls', k0).some((x) => /next in your queue/.test(x)));
  ok(bodies('calls', k0).some((x) => /Player 5, next in your queue, is up for bids: you lead at \$1\.0M/.test(x)) && !bodies('allmade', k0).some((x) => /queue/.test(x)), 'its queue puts him up with the room closed, and only that team hears it was a queue');
  await until(() => mails.slice(m0).some((m) => /queue/.test(textOf(m))), 8000);
  ok(mails.slice(m0).some((m) => /Player 5, next in your queue, is up for bids: you lead at \$1\.0M/.test(textOf(m))), '... and by email too');
  // the league goes from turns to nominations: a queue that waited for its team's turn to run out puts nobody up, and that team hears it
  await act(su3.token, { type: 'cm.settings', patch: { nomMode: 'turns' } }); await act(roo4, { type: 'queue', on: 'late', items: [{ pid: 'p9' }] }); await act(tg4, { type: 'queue', on: 'now', items: [] }); await sleep(300);
  k0 = got.length; await act(su3.token, { type: 'cm.settings', patch: { nomMode: 'tokens' } });
  await until(() => bodies('calls', k0).some((x) => /aren't by turns any more/.test(x))); await sleep(300);
  ok(bodies('calls', k0).some((x) => /your queue \(set for "only if my turn runs out"\) puts nobody up/.test(x)) && !bodies('allmade', k0).some((x) => /by turns/.test(x)), 'a queue that waited for its turn to run out: its team is told when there are no more turns');
  // ---- put back from a backup in the room: every team is told with the room closed, once, a restart included
  const bk = await call('POST', '/api/backup-now', su3.token), both = ['calls', 'allmade'];
  await act(roo4, { type: 'nominate', pid: 'p6', amt: 100 }); k0 = got.length;
  ok((await call('POST', '/api/restore', su3.token, { file: bk.file })).ok, 'put back from a backup');
  await until(() => both.every((n) => bodies(n, k0).length)); await sleep(200);
  ok(both.every((n) => bodies(n, k0).length === 1 && bodies(n, k0)[0] === '⏸ The auction is paused: it was put back to an earlier copy, so later bids don\'t count. Check the players you lead and your max bids. Clocks are stopped'), '... every team hears, once: ' + bodies('calls', k0).join(' | '));
  await kill(); await start(); await al(roo4); await sleep(400);
  ok(both.every((n) => bodies(n, k0).length === 1), '... and not again when the server restarts while it is paused');
  // a copy that was paused itself: that is news too
  await act(su3.token, { type: 'cm.resume' }); await act(su3.token, { type: 'cm.pause', why: 'Lunch' }); await until(() => bodies('calls', k0).some((x) => /Lunch/.test(x)));
  const bk2 = await call('POST', '/api/backup-now', su3.token); k0 = got.length; await call('POST', '/api/restore', su3.token, { file: bk2.file });
  await until(() => both.every((n) => bodies(n, k0).length)); await sleep(200); const pw2 = (await call('GET', '/api/state', su3.token)).view.paused;
  ok(both.every((n) => bodies(n, k0).length === 1 && /put back to an earlier copy/.test(bodies(n, k0)[0])) && /^Restored from a backup \(.*\)\. Paused before that: Lunch$/.test(pw2.why), 'put back to a copy that was paused itself: every team hears, once: ' + bodies('calls', k0).join(' | ') + ' / ' + pw2.why);
  // ---- turns: the team on the clock hears its new time when a pause ends, not while it is paused
  await act(su3.token, { type: 'cm.settings', patch: { nomMode: 'turns', nomSecs: 600 }, force: true });
  k0 = got.length; await act(su3.token, { type: 'cm.turn', team: 'ROO' }); await sleep(300);
  ok(!bodies('calls', k0).some((b) => /Your turn/.test(b)), 'handed the turn while it is paused: nothing yet');
  await act(su3.token, { type: 'cm.resume' }); await until(() => bodies('calls', k0).some((b) => /Your turn/.test(b)));
  ok(bodies('calls', k0).filter((b) => /^🎯 Your turn to nominate, by /.test(b)).length === 1 && !bodies('allmade', k0).some((b) => /Your turn/.test(b)), 'the auction runs again: ROO, on the clock, hears it is its turn: ' + bodies('calls', k0).join(' | '));
  // ---- an alerts.json that can't be read: kept aside, never written over; the copy in backups/ takes its place
  await kill();
  const AF = path.join(DIR, 'alerts.json'), CP = path.join(DIR, 'backups', 'alerts-copy.json'), teams0 = JSON.stringify(JSON.parse(fs.readFileSync(AF, 'utf8')).teams);
  ok(fs.readFileSync(CP, 'utf8') === fs.readFileSync(AF, 'utf8') && (fs.statSync(CP).mode & 0o077) === 0, 'the backups folder has a copy of alerts.json, private to the server');
  fs.writeFileSync(AF, '{"teams": {"ROO": {"web": [');
  await start();
  const bads = () => fs.readdirSync(DIR).filter((f) => /^alerts\.json\.bad-/.test(f)), bad = bads();
  ok(bad.length === 1 && fs.readFileSync(path.join(DIR, bad[0]), 'utf8').startsWith('{"teams"') && /alerts\.json could not be read/.test(out), 'an alerts.json that can\'t be read is kept as ' + bad[0] + ' and the server starts');
  v = await al(roo4);
  ok(v.web.key === keyOld && JSON.stringify(JSON.parse(fs.readFileSync(CP, 'utf8')).teams) === teams0, '... from the copy: the same key, devices and lists');
  // the machine is lost and only the backups folder is left
  await kill(); fs.unlinkSync(AF); await start(); v = await al(roo4);
  ok(v.web.key === keyOld && /taken from backups/.test(out), 'only the backups left: the alerts are back too');
  ok(!(await call('GET', '/api/backups', su3.token)).backups.some((b) => /copy/.test(b.file)), '... and the copy isn\'t offered as an auction to go back to');
  // neither can be read: a new start
  await kill(); fs.writeFileSync(AF, '{'); fs.writeFileSync(CP, '{'); await start(); v = await al(roo4);
  ok(v.status === 200 && v.web.avail && v.web.key !== keyOld && bads().length === 2 && /No copy of the alerts either/.test(out), 'the copy can\'t be read either: alerts work, with a new key (devices turn alerts on again)');
  ok(!got.some((x) => x.why.length), 'every push the server sent passed the push service\'s checks' + (got.filter((x) => x.why.length).map((x) => ' ' + x.name + ': ' + x.why.join(',')).join('')));
  await kill(); PS.close(); MS.close();
  console.log((fail ? '❌' : '✅') + ' auction alerts: ' + pass + ' checks passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e); console.error(out.slice(-2000)); await kill(); process.exit(1); });
