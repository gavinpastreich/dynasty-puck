#!/usr/bin/env node
/* Alerts with the auction room closed (tools/auction-server/alerts.js), end to end against the real server, a
   stand-in push service (it checks each request the way a browser's push service does and reads the message with the
   device's own key) and a stand-in mail server:
   what each team is told (outbid, a max put up, a hometown player, a win, the room opening, pausing and running again),
   to which devices (only signed-in ones of that team; a push service's "gone" forgets one), the team's choices, the
   email code, batched emails that leave out what's no longer true, and what survives a restart; a team's ★ list; what a
   lost password or a new auction clears; a disk that can't be written and a file that can't be read. First, on a clock the test
   moves: "about an hour left", quiet hours and the commissioner's reminder about unused nominations.
   Usage: node tools/test/check_auction_alerts.js [--clock]   (--clock: only that first part, 6 seconds) */
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process'), os = require('os'), crypto = require('crypto');
const WP = require(path.join(__dirname, '..', 'app-server', 'webpush.js'));
const SERVER = path.join(__dirname, '..', 'auction-server', 'server.js');
let DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-auction-alerts-'));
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
  for (let i = 1; i <= 260; i++) pool.push({ id: 'p' + i, n: 'Player ' + i, pos: ['C', 'LW', 'RW', 'D', 'G'][i % 5], nhl: 'TOR', age: 25, v: 300, htd: i === 9 || i === 58 || i === 59 ? 'T10' : i === 57 ? 'ROO' : i === 56 ? 'T14' : undefined });
  return { id: 'alerts27', settings: { name: 'Alert test', openSecs: 3600, extSecs: 120, nomPerTeam: 20, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } },
    teams: TEAMS.map((t) => ({ t, name: 'Team ' + t, abbr: t.slice(0, 3).toUpperCase(), color: '#2255aa', budget: 5000, spots: 15 })), pool };
}

// the alerts' own code on a clock this test moves, with an auction in memory: what happens by itself hours later (an hour left on a
// player, quiet hours). go(ms) moves the clock, then does what the server does every minute; news(name) is what a phone got since
function onClock(id, set) {
  const A = require('../../assets/js/auction-core.js'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-auction-clock-')), real = Date.now, doc = Object.assign(setupDoc(), { id });
  let now = Date.UTC(2027, 6, 12, 16), X = null, k = 0; const g0 = got.length; Object.assign(doc.settings, set); Date.now = () => now;   // (noon in New York)
  X = A.create(doc, now);
  const make = () => require('../auction-server/alerts.js')({ dir, A, getS: () => X, sessOk: () => true, subject: 'mailto:auction@example.test', pushHosts: ['127.0.0.1:' + FP], smtp: { host: 'localhost', port: 1 }, mailFrom: 'auction@example.test', gapMs: 864e5 });
  const o = { Z: make(), A, X: () => X, now: () => now, dev: {}, file: () => JSON.parse(fs.readFileSync(path.join(dir, 'alerts.json'), 'utf8')) };
  o.act = (t, a) => { A.tick(X, now); const r = A.apply(X, { at: ++now, by: { t, c: t ? 0 : 1 }, a }); if (!r.ok) ok(false, id + ': ' + JSON.stringify(a) + ': ' + r.err); o.Z.scan(); return r; };
  o.post = async (t, b) => (await o.Z.post({ t, sid: t }, b)).body;
  o.phone = async (t) => { const d = device(id + t); await o.post(t, { sub: d.sub }); };
  o.settle = async () => { for (let n = -1, i = 0; n !== got.length && i < 30; i++) { n = got.length; await sleep(120); } };   // (until nothing more comes: a busy machine)
  o.go = async (ms) => { const end = now + ms; while (now < end) { now = Math.min(end, now + 6e4); A.tick(X, now); o.Z.scan(); o.Z.minute(); } await o.settle(); };
  o.news = async (t) => { await o.settle(); const a = got.slice(k).map((x) => x.name.slice(id.length) + ': ' + x.msg.body); if (t !== undefined) return a.filter((x) => x.startsWith(t + ': ')).map((x) => x.slice(t.length + 2)); k = got.length; return a; };
  o.seen = () => { k = got.length; };
  o.pend = (t) => ((o.file().teams[t].q || {}).pend || []).map((x) => x.t);
  o.restart = () => { o.Z = make(); o.Z.reset(); };
  o.lot = (pid) => X.lots.find((l) => l.pid === pid);
  o.end = async () => { await o.settle(); Date.now = real; X = null; got.splice(g0); fs.rmSync(dir, { recursive: true, force: true }); };
  o.Z.reset(); k = got.length;
  return o;
}
// an hour left on a player a team is after and doesn't lead
async function hourLeft() {
  const c = onClock('hour', { openSecs: 24 * 3600, extSecs: 1800 }), H = 36e5, all = ['ROO', 'SPG', 'T7', 'T8']; let n;
  for (const t of all) await c.phone(t);
  c.act(null, { type: 'cm.start' }); await c.post('SPG', { want: { p1: true, p2: true } }); await c.post('T8', { kinds: { soon: false }, }); await c.post('T8', { want: { p1: true } });
  c.act('ROO', { type: 'nominate', pid: 'p1', amt: 100 }); c.act('T7', { type: 'bid', lot: c.lot('p1').id, amt: 110 }); c.act('BULLIES', { type: 'nominate', pid: 'p3', amt: 100 }); await c.settle(); c.seen();
  await c.go(22.9 * H); n = await c.news(); ok(!n.length, 'an hour left: nothing while there is more: ' + n.join(' | '));
  await c.go(0.2 * H); n = await c.news(); const at = 'Team T7 leads at \\$1\\.1M, ends Tue 12:00 PM EDT$';
  ok(n.length === 2 && n.some((x) => new RegExp('^ROO: ⏳ About an hour left on Player 1, and you were outbid: ' + at).test(x)) && n.some((x) => new RegExp('^SPG: ⏳ About an hour left on Player 1, on your list: ' + at).test(x)),
    'about an hour left: the team that was outbid and the one with him on its list are told, once; not the leader, a team that turned it off, or anybody about a player it isn\'t after: ' + n.join(' | '));
  c.restart(); await c.go(0.2 * H); ok(!(await c.news()).length, '... and not again, a restart of the server included');
  // a bid in the last hour: the team it passes hears "Outbid", which says it all, and a clock still under the hour tells nobody again
  c.act('ROO', { type: 'bid', lot: c.lot('p1').id, amt: 120 }); await c.go(0.1 * H); n = await c.news(); ok(n.length === 1 && /^T7: ⚠️ Outbid on Player 1/.test(n[0]), 'a bid in his last hour: one alert, to the team it passes: ' + n.join(' | '));
  // the commissioner gives him three hours: back over the hour, so when it comes again it's said again
  c.act(null, { type: 'cm.clock', lot: c.lot('p1').id, secs: 3 * 3600 }); await c.go(1.9 * H); ok(!(await c.news()).length, 'his clock back over the hour: nothing yet');
  await c.go(0.2 * H); n = await c.news(); ok(n.length === 2 && n.some((x) => /^SPG: ⏳/.test(x)) && n.some((x) => /^T7: ⏳ About an hour left on Player 1, and you were outbid: Team ROO leads at \$1\.2M/.test(x)), '... and told again an hour before the new end: ' + n.join(' | '));
  await c.post('T9', { want: { p2: true } });
  // starred in his last hour: that manager is looking at him
  await c.go(1.2 * H); c.act('ROO', { type: 'nominate', pid: 'p2', amt: 100 }); c.act(null, { type: 'cm.clock', lot: c.lot('p2').id, secs: 1200 }); await c.phone('T9'); await c.settle(); c.seen(); await c.post('T10', { want: { p2: true } }); await c.phone('T10'); await c.go(6e4);
  n = await c.news(); ok(n.length === 2 && n.every((x) => /^(SPG|T9): ⏳ (19|20) minutes left on Player 2, on your list/.test(x)), 'a clock the commissioner shortens says the minutes; starring him now brings no alert: ' + n.join(' | '));
  await c.end();
  // the hour is his clock's: before an overnight pause, not in the middle of the night
  const d = onClock('night', { openSecs: 24 * 3600, extSecs: 1800, sleep: { on: true, from: 0, to: 480, tz: 'America/New_York' }, sleepBids: true }); await d.phone('SPG');
  d.act(null, { type: 'cm.start' }); await d.post('SPG', { want: { p1: true } }); d.act('ROO', { type: 'nominate', pid: 'p1', amt: 100 }); d.act(null, { type: 'cm.clock', lot: 'L1', secs: 12.5 * 3600 }); await d.settle(); d.seen();
  await d.go(11.4 * H); ok(!(await d.news()).length, 'half an hour before midnight, the pause between: not yet'); await d.go(0.3 * H); n = await d.news();
  ok(n.length === 1 && /^SPG: ⏳ About an hour left on Player 1 \(the overnight pause not counted\), on your list: Team ROO leads at \$1\.0M, ends Tue 8:30 AM EDT$/.test(n[0]), 'an hour of clock left with the overnight pause in it: told the evening before: ' + n.join(' | '));
  await d.go(9 * H); ok(!(await d.news()).filter((x) => /⏳/.test(x)).length, '... and not again in the morning'); await d.end();
  // hidden from the team's list: nothing about him, until it stars him again or bids
  const h = onClock('hide', { openSecs: 24 * 3600, extSecs: 1800 }); for (const t of ['SPG', 'T7', 'T8']) await h.phone(t);
  h.act(null, { type: 'cm.start' }); for (const t of ['SPG', 'T7', 'T8']) await h.post(t, { want: { p1: true, p2: true } }); h.act('ROO', { type: 'nominate', pid: 'p1', amt: 100 }); await h.settle(); h.seen();
  for (const t of ['SPG', 'T7', 'T8']) await h.post(t, { hide: { p1: true } }); const s1 = await h.post('T7', { want: { p1: true } }); h.act('T8', { type: 'bid', lot: 'L1', amt: 110 }); h.act('ROO', { type: 'bid', lot: 'L1', amt: 120 }); await h.settle(); h.seen();
  await h.go(23.2 * H); n = await h.news(); ok(!Object.keys(s1.hide).length && s1.want.join() === 'p1,p2' && n.length === 2 && ['T7: ⏳', 'T8: ⏳'].every((x) => n.some((y) => y.startsWith(x))), 'a player a team hides brings it no alert; one it starred again, or bid on since, does: ' + n.join(' | '));
  await h.go(H); h.seen(); h.act(null, { type: 'cm.unsell', lot: 'L1' }); h.act('ROO', { type: 'nominate', pid: 'p1', amt: 100 }); n = await h.news(); ok(n.some((x) => /^T7: ★ Player 1/.test(x)) && !n.some((x) => /^SPG: .*(★|is up)/.test(x)), '... nor when he is put up again: ' + n.join(' | ')); await h.end();
  // clocks under two hours: none
  const q = onClock('quick', { openSecs: 7100, extSecs: 600 }); await q.phone('SPG'); q.act(null, { type: 'cm.start' }); await q.post('SPG', { want: { p1: true } }); q.act('ROO', { type: 'nominate', pid: 'p1', amt: 100 }); await q.settle(); q.seen();
  await q.go(1.9 * H); ok(!(await q.news()).length && q.lot('p1'), 'clocks under two hours: no such alert'); await q.end();
}
// the bell on one player ("Tell me about him"): put up, outbid, an hour left. What it says goes before the team's kinds, both ways, for him alone
async function oneOnly() {
  const c = onClock('bell', { openSecs: 24 * 3600, extSecs: 1800 }), H = 36e5, act = c.act, on = { up: true, out: true, hour: true }, see = (t) => c.Z.view({ t, sid: t }), list = (n) => n.join(' | '); let n;
  for (const t of ['ROO', 'SPG', 'T7', 'T8', 'T9']) await c.phone(t);
  // SPG turned every kind off, and has the bell on p1; T7 has every kind on, and wants only "outbid" about p1; T8 the bell for "put up" alone
  await c.post('SPG', { kinds: { bids: false, want: false, soon: false, home: false } }); let v = await c.post('SPG', { tell: { p1: on, nobody: on, p2: 'yes', p3: true, p4: ['x'] } });
  ok(v.ok && JSON.stringify(v.tell) === JSON.stringify({ p1: on, p4: { up: false, out: false, hour: false } }) && v.want.join() === 'p1,p4', 'the bell on a player: kept, and he is on the list (nobody outside the pool, nothing that isn\'t a choice): ' + JSON.stringify([v.tell, v.want]));
  v = await c.post('SPG', { tell: { p4: null } }); ok(Object.keys(v.tell).join() === 'p1' && v.want.join() === 'p1', 'the bell off again takes back the star it had set: ' + v.want);
  await c.post('T7', { want: { p1: true } }); await c.post('T7', { tell: { p1: { up: false, out: true, hour: false } } }); await c.post('T8', { tell: { p1: { up: true, out: false, hour: false, more: 1 } } }); await c.post('T9', { tell: { p2: on } });
  ok(Object.keys(see('T8').tell.p1).join() === 'up,out,hour' && !Object.keys(see('ROO').tell).length && !/"(tell|up|hour)"/.test(JSON.stringify(c.Z.status())), 'which no other team and no commissioner gets');
  c.restart(); ok(see('SPG').tell.p1.hour === true, '... kept over a restart');
  act(null, { type: 'cm.start' }); act('ROO', { type: 'nominate', pid: 'p1', amt: 100 }); act('ROO', { type: 'nominate', pid: 'p2', amt: 100 }); n = (await c.news()).filter((x) => /Player [12]\b/.test(x)).sort();
  ok(n.length === 3 && /^SPG: ★ Player 1 \(on your list\) is up/.test(n[0]) && /^T8: ★ Player 1 /.test(n[1]) && /^T9: ★ Player 2 /.test(n[2]), 'put up: told is who asked to be told about him, whatever else is off, and nobody whose bell says no: ' + list(n));
  const L = c.lot('p1').id; act('SPG', { type: 'bid', lot: L, amt: 110 }); act('T8', { type: 'bid', lot: L, amt: 120 }); act('T7', { type: 'bid', lot: L, amt: 130 }); act('ROO', { type: 'bid', lot: L, amt: 140 }); n = (await c.news()).filter((x) => /Outbid/.test(x) && !/^ROO/.test(x)).sort();
  ok(n.length === 2 && /^SPG: ⚠️ Outbid on Player 1/.test(n[0]) && /^T7: ⚠️ Outbid on Player 1/.test(n[1]), 'outbid: the ones whose bell says so, once each, not the one who left that out: ' + list(n));
  act('SPG', { type: 'bid', lot: c.lot('p2').id, amt: 110 }); act('ROO', { type: 'bid', lot: c.lot('p2').id, amt: 120 }); n = await c.news(); ok(!n.some((x) => /^SPG/.test(x)), 'a bell on one player says nothing about another: that kind stays off: ' + list(n));
  await c.go(23.2 * H); n = (await c.news()).filter((x) => /⏳.*Player 1\b/.test(x)); ok(n.length === 1 && /^SPG: ⏳ About an hour left on Player 1/.test(n[0]), 'an hour left: told once, and only who asked for it: ' + list(n));
  // the star taken off takes the bell with it; a star set by hand stays when the bell goes
  v = await c.post('SPG', { want: { p1: false } }); ok(!Object.keys(v.tell).length && !v.want.length, 'off the list: no bell either'); v = await c.post('T7', { tell: { p1: null } }); ok(!Object.keys(v.tell).length && v.want.join() === 'p1', 'the bell off keeps a star somebody set by hand');
  // quiet hours hold for the bell too: one message after them, with what still matters
  await c.post('T9', { tell: { p5: on, p6: on } }); await c.post('T9', { quiet: { on: true, from: 0, to: 1439, tz: 'America/New_York' } }); await c.settle(); c.seen(); act('ROO', { type: 'nominate', pid: 'p5', amt: 100 }); act('ROO', { type: 'nominate', pid: 'p6', amt: 100 }); n = await c.news('T9'); ok(!n.length, 'quiet hours: nothing'); await c.post('T9', { tell: { p6: null } });
  await c.post('T9', { quiet: { on: false } }); n = await c.news('T9'); ok(n.length === 1 && /Player 5/.test(n[0]) && !/Player 6/.test(n[0]), '... and after them one message, without the one whose bell went off meanwhile: ' + list(n)); await c.end();
}
// quiet hours: a team's own, off until it sets them; one message when they end, with what still matters
async function quietHours() {
  const c = onClock('quiet', { openSecs: 24 * 3600, extSecs: 4 * 3600 }), H = 36e5, act = c.act, set = { on: true, from: 23 * 60, to: 8 * 60, tz: 'America/New_York' }; let n;
  const v0 = await c.post('ROO', {}), q0 = (c.Z.view({ t: 'ROO', sid: 'ROO' }) || {}).quiet; ok(v0 && q0 && q0.on === false && q0.from === 1380 && q0.to === 480, 'quiet hours are off until a team sets them: ' + JSON.stringify(q0));
  for (const b of [{ on: true, from: 480, to: 480, tz: 'America/New_York' }, { on: true, from: -5, to: 480, tz: 'America/New_York' }, { on: true, from: 1.5, to: 480, tz: 'America/New_York' }, { on: true, from: 0, to: 480, tz: 'Mars/Base' }, { on: true }]) { const r = await c.post('ROO', { quiet: b }); if (r.ok) ok(false, 'quiet hours that make no sense are refused: ' + JSON.stringify(b)); }
  ok(!c.Z.view({ t: 'ROO', sid: 'ROO' }).quiet.on, '... and hours that make no sense are refused');
  for (const t of ['ROO', 'SPG', 'T7', 'T8']) await c.phone(t);
  const r = await c.post('ROO', { quiet: set }); ok(r.ok && r.quiet.on && r.msg === 'Quiet hours on', 'set'); await c.post('SPG', { quiet: Object.assign({}, set, { from: 22 * 60, to: 7 * 60 }) }); await c.post('T8', { quiet: Object.assign({}, set, { tz: 'America/Vancouver' }) });
  ok(!/quiet|1380/.test(JSON.stringify(c.Z.status())) && !JSON.stringify(c.Z.view({ t: 'T7', sid: 'T7' }).quiet).includes('true'), 'a team\'s quiet hours aren\'t in what the commissioner or another team gets');
  act(null, { type: 'cm.start' });
  ['p1', 'p2', 'p3'].forEach((p) => act('ROO', { type: 'nominate', pid: p, amt: 100 })); act('SPG', { type: 'nominate', pid: 'p4', amt: 100 }); await c.post('ROO', { want: { p5: true } }); await c.settle(); c.seen();
  await c.go(11.5 * H);   // 11:30 PM in New York, 8:30 PM in Vancouver
  const b0 = (p, t, amt) => act(t, { type: 'bid', lot: c.lot(p).id, amt });
  b0('p1', 'T7', 110); b0('p2', 'T7', 110); b0('p2', 'ROO', 120); act('T7', { type: 'nominate', pid: 'p5', amt: 100 }); b0('p4', 'T8', 110); b0('p4', 'T7', 120);
  act(null, { type: 'cm.pause', why: 'a check' }); act(null, { type: 'cm.resume' });
  n = await c.news(); ok(!n.some((x) => /^(ROO|SPG):/.test(x)) && n.some((x) => /^T8: ⚠️ Outbid on Player 4/.test(x)) && n.some((x) => /^T7: ⏸/.test(x)), 'in a team\'s quiet hours nothing reaches its phone; a team in another zone, or without them, hears at once: ' + n.join(' | '));
  c.restart(); await c.go(7.6 * H); n = await c.news('SPG'); await c.news();
  ok(n.length === 1 && /^⚠️ Outbid on Player 4: Team T7 leads at \$1\.2M/.test(n[0]), 'one thing in the night: sent as it is when they end, a restart in between: ' + n.join(' | '));
  c.act('T8', { type: 'bid', lot: c.lot('p5').id, amt: 130 }); await c.settle(); c.seen(); await c.go(H); n = await c.news('ROO');
  ok(n.length === 1 && /^Since 11:00 PM, 2 alerts:\n⚠️ Outbid on Player 1: Team T7 leads at \$1\.1M, ends [^\n]*\n★ Player 5 \(on your list\) is up for bids: Team T8 leads at \$1\.3M, ends [^\n]*$/.test(n[0]), 'more than one: a single message, as things stand; a lead lost and won back and a pause that is over are left out: ' + JSON.stringify(n));
  c.seen(); await c.go(H); n = await c.news('ROO'); ok(!n.length, '... once: ' + n.join(' | ')); c.seen();
  // sold in the night, and a sale of one's own; switched off, what waits comes at once
  act(null, { type: 'cm.clock', lot: c.lot('p1').id, secs: 14.9 * 3600 }); act(null, { type: 'cm.clock', lot: c.lot('p2').id, secs: 15 * 3600 }); act(null, { type: 'cm.clock', lot: c.lot('p3').id, secs: 40 * 3600 }); act(null, { type: 'cm.clock', lot: c.lot('p5').id, secs: 16.8 * 3600 }); await c.go(16 * H); n = await c.news(); ok(!n.some((x) => /^ROO:/.test(x)), 'the next night is quiet too');
  await c.post('ROO', { quiet: { on: false } }); n = await c.news('ROO');
  ok(n.length === 1 && /^Since 11:00 PM, 3 alerts:\n⏳ .* left on Player 5, on your list/.test(n[0]) && /✅ You won Player 2/.test(n[0]) && /🔨 Player 1 went to Team T7 for \$1\.1M/.test(n[0]) && n[0].indexOf('went to') > n[0].indexOf('You won') && (n[0].match(/Player 1/g) || []).length === 1, 'switched off in the night: what waited comes at once, a line for each player: ' + JSON.stringify(n));
  c.seen(); act('T7', { type: 'bid', lot: c.lot('p3').id, amt: 110 }); n = await c.news('ROO'); ok(n.length === 1 && /^⚠️ Outbid on Player 3/.test(n[0]), '... and later alerts go straight away: ' + n.join(' | '));
  await c.end();
}
// a nomination a team has and hasn't used: since when, and the commissioner's reminder (only in an auction set to have it)
async function unused() {
  const c = onClock('unused', { openSecs: 24 * 3600, extSecs: 3600, nomPerTeam: 2 }), H = 36e5, act = c.act, hrs = (t) => { const w = c.Z.free()[t]; return w ? Math.round((c.now() - w.at) / H * 10) / 10 : null; }; let n, r;
  for (const t of ['ROO', 'SPG', 'T7', 'T8']) await c.phone(t);
  ok(!Object.keys(c.Z.free()).length, 'before the start no team has one'); act(null, { type: 'cm.start' }); c.Z.track(); await c.settle(); c.seen();
  await c.go(5 * H); act('ROO', { type: 'nominate', pid: 'p1', amt: 100 }); act('SPG', { type: 'nominate', pid: 'p2', amt: 100 }); act('SPG', { type: 'nominate', pid: 'p3', amt: 100 }); c.Z.track(); await c.go(3 * H);
  ok(hrs('T7') === 8 && hrs('ROO') === 3 && hrs('SPG') === null && c.Z.free().ROO.n === 1, 'since the start, since the last player it put up, and none for a team with both out: ' + [hrs('T7'), hrs('ROO'), hrs('SPG')]);
  act(null, { type: 'cm.pause', why: 'dinner' }); c.Z.track(); await c.go(2 * H); act(null, { type: 'cm.resume' }); c.Z.track(); ok(hrs('T7') === 8 && hrs('ROO') === 3, 'a pause doesn\'t count: ' + [hrs('T7'), hrs('ROO')]);
  c.restart(); ok(hrs('T7') === 8 && hrs('ROO') === 3, 'nor does a restart start it over'); await c.settle(); c.seen();
  r = c.Z.remind(); await c.go(14 * H); n = await c.news(); ok(r.code === 409 && /no reminders/.test(r.err) && !n.some((x) => /reminder/.test(x)) && !('nag' in JSON.parse(JSON.stringify(c.Z.view({ t: 'ROO', sid: 'ROO' }).names))), 'off (as it is unless the commissioner turns it on): refused, nothing is sent, and no choice for it under Alerts: ' + r.err);
  act(null, { type: 'cm.settings', patch: { remind: true }, force: true }); await c.go(H); n = await c.news(); ok(!n.some((x) => /reminder/.test(x)) && /commissioner/.test(c.Z.view({ t: 'ROO', sid: 'ROO' }).names.nag), 'on: still nothing by itself');
  await c.post('T8', { kinds: { nag: false } }); act('T7', { type: 'nominate', pid: 'p5', amt: 100 }); c.Z.track(); await c.settle(); c.seen(); r = c.Z.remind(); n = await c.news();
  ok(r.teams && r.teams.join() === 'ROO' && n.length === 1 && /^ROO: 🎯 A reminder from the commissioner: you can put a player up \(1 nomination, free for 18 h\)$/.test(n[0]), 'the button: one alert to each team free for an hour or more; not to one that put somebody up just now, or switched it off: ' + n.join(' | '));
  const fr = c.Z.free(); ok(r.miss === Object.keys(fr).length - 2 && r.miss > 1 && fr.ROO.nag && !fr.T8.nag, 'the answer names only the teams it got to; the ones with no alerts on, or this one switched off, are counted and don\'t count as reminded: ' + JSON.stringify([r.teams, r.miss]));
  r = c.Z.remind(); ok(/^No reminder went out: the \d+ teams that are due for it have no alerts on, or have switched reminders off\. Write to them yourself$/.test(r.err), 'nobody it gets to: said, with no team named: ' + r.err);
  await c.go(2 * H); const r2 = c.Z.remind(); n = await c.news(); ok(r.code === 409 && r2.teams.join() === 'T7' && !n.some((x) => /^ROO: .*reminder/.test(x)), 'again within 12 hours: only a team not reminded yet: ' + (r2.teams || r2.err));
  await c.end();
}

// a server that stops and starts, in a folder of its own each time: nothing told twice, nothing a team did itself, nothing lost or undone since
async function stops() {
  const dead = (sig) => new Promise((r) => { proc.once('exit', r); proc.kill(sig || 'SIGKILL'); }), one = async (x, set) => {
    await kill(); DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-auction-stops-')); await start(); const doc = setupDoc(); doc.teams = doc.teams.slice(0, 4); doc.pool = doc.pool.slice(10, 50); Object.assign(doc.settings, set);
    const su = await call('POST', '/api/setup', null, { key: /SETUP KEY: (\S+)/.exec(out)[1], setup: doc }), k = { cm: su.token }; for (const t of ['ROO', 'TommyG10', 'BULLIES']) k[t] = (await call('POST', '/api/login', null, { team: t, password: su.passwords[t] })).token;
    if (x) await al(k.ROO, { sub: device(x).sub }); await act(k.cm, { type: 'cm.start' }); k.n0 = got.length; return k;
  };
  const up = async (tok, pid) => (await act(tok, { type: 'nominate', pid, amt: 100 })).view.lots.find((l) => l.pid === pid).id, rec = (by, a) => fs.appendFileSync(path.join(DIR, 'records.jsonl'), JSON.stringify({ at: Date.now(), by, a }) + '\n');   // (a change on the disk, and then the power goes)
  const quiet = async () => { for (let n = -1, i = 0; n !== got.length && i < 20; i++) { n = got.length; await sleep(250); } };
  let k = await one(''), L, m0 = mails.length; await al(k.ROO, { email: 'stops@example.test' }); await al(k.ROO, { code: /code (\d{6})/.exec(subj(mails[m0]))[1] }); L = await up(k.ROO, 'p11'); await act(k.cm, { type: 'cm.clock', lot: L, secs: 0 });
  const won = () => mails.filter((m) => m.to === 'stops@example.test' && /You won Player 11/.test(textOf(m))).length; await until(won, 6000); await dead('SIGTERM'); await start(); await sleep(2600); ok(won() === 1, 'a team with only email: a win is told once, a restart later too (' + won() + ')');
  k = await one('stop1'); L = await up(k.TommyG10, 'p11'); await act(k.ROO, { type: 'bid', lot: L, amt: 110 }); await quiet(); let k0 = got.length; await dead('SIGTERM'); await start(); await quiet();
  ok(!bodies('stop1', k0).length, 'a bid a team made itself is no news to it after a restart: ' + bodies('stop1', k0).join(' | ')); await dead(); rec({ t: 'BULLIES', c: 0 }, { type: 'bid', lot: L, amt: 120 }); await start(); await until(() => bodies('stop1', k0).length); await quiet();
  ok(/^⚠️ Outbid on Player 11: Team BULLIES leads at \$1\.2M/.test(bodies('stop1', k0).join()) && bodies('stop1', k0).length === 1, 'a lead taken with nobody to tell, and lost as the server went: told: ' + bodies('stop1', k0).join(' | '));
  k0 = got.length; await dead(); rec({ t: null, c: 1 }, { type: 'cm.pause', why: 'The server was away', auto: 1 }); await start(); await until(() => bodies('stop1', k0).length); await quiet(); ok(bodies('stop1', k0).length === 1, 'a pause the server made as it went: told once: ' + bodies('stop1', k0).join(' | '));
  k = await one('stop2'); L = await up(k.ROO, 'p11'); const L2 = await up(k.ROO, 'p12'); await quiet(); PS.mute = 1; await act(k.TommyG10, { type: 'bid', lot: L2, amt: 110 }); await act(k.cm, { type: 'cm.clock', lot: L, secs: 0 }); await until(() => PS.mute > 2); PS.mute = 0; await act(k.cm, { type: 'cm.unsell', lot: L }); await quiet();
  const ids = JSON.parse(fs.readFileSync(path.join(DIR, 'alerts-out.json'), 'utf8')).out.map((x) => x.n); await dead(); k0 = got.length; await start(); await until(() => bodies('stop2', k0).length); await quiet(); const last = to('stop2', k0).map((x) => x.msg);
  ok(ids.length === 2 && last.length === 1 && /Outbid on Player 12/.test(last[0].body) && ids.indexOf(last[0].n) >= 0, 'two on their way as it stops, a win taken back since: only the other goes out again, under its own number, so a phone that had it doesn\'t buzz twice: ' + last.map((x) => x.n + ' ' + x.body).join(' | ') + ' of ' + ids);
}
(async function main() {
  await PS.listen(); await MS.listen();
  await hourLeft(); await oneOnly(); await quietHours(); await unused(); if (process.argv.indexOf('--clock') > 0) { PS.close(); MS.close(); console.log((fail ? '❌' : '✅') + ' alerts by the clock: ' + pass + ' checks passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); }
  await start();
  ok(/notifications on \(sender mailto:auction@example\.test\), email on \(from auction@example\.test\), room at https:\/\/site\.example\/dp\//.test(out), 'the start-up says alerts are on, the sender, and where the room is: ' + (out.match(/Alerts with[^\n]*/) || [''])[0]);
  for (let i = 0; i < 200 && !/SETUP KEY: /.test(out); i++) await new Promise((r) => setTimeout(r, 50));   // (it can answer before its first lines arrive here)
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
  ok(Object.keys(v.kinds).join() === 'bids,want,soon,won,turn,calls,home,room' && Object.values(v.kinds).every((x) => x === true), 'every kind of alert is on to start');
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
  ok(ob && ob.msg.url === '#/auction-room?lot=' + L1, '... and a tap opens the room at him: ' + (ob && ob.msg.url));
  ok(ob && ob.msg.title === 'Alert test · Team ROO' && /^[0-9a-f]{24}$/.test(ob.msg.tag), 'titled with the auction and the team; tagged so a newer one on the same player replaces it');
  ok(bodies('roo2', k0).some((b) => /Outbid on Player 1/.test(b)), '... on both of ROO\'s devices');
  ok(!bodies('tommy', k0).length, 'the team that bid isn\'t told about its own bid');
  // ---- outbid with a max that is higher still, but no money for it: the alert says why the max didn't answer
  { const w = r.view.teams.find((x) => x.t === 'ROO'), was = { budget: w.budget, spots: w.spots }; await act(cm, { type: 'cm.team', team: 'ROO', budget: 500, spots: 2 }); await act(cm, { type: 'cm.nominate', team: 'ROO', pid: 'p50', amt: 100 }); await act(tok.ROO, { type: 'max', pid: 'p50', amt: 900 });
    k0 = got.length; const v5 = (await act(tok.TommyG10, { type: 'max', pid: 'p50', amt: 600 })).view, L5 = v5.lots.find((l) => l.pid === 'p50'); await until(() => bodies('roo1', k0).some((b) => /Outbid on Player 50/.test(b)));
    ok(L5.by === 'TommyG10' && bodies('roo1', k0).some((b) => /^⚠️ Outbid on Player 50: Team TommyG10 leads at \$4\.1M, ends .+\. Your max of \$9\.0M stopped: the most you can bid on him now is \$4\.0M$/.test(b)), 'outbid with a max of $9.0M and money for $4.0M: told why the max stopped: ' + bodies('roo1', k0).join(' | '));
    await act(cm, { type: 'cm.void', lot: L5.id }); await act(cm, { type: 'cm.team', team: 'ROO', budget: was.budget, spots: was.spots }); await sleep(300); }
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
  // ---- players up that a team hides from its list: kept with the list, its own alone (its alerts: hourLeft)
  v = await al(tok.TommyG10, { hide: { p6: true, p9: true, nobody: true, p8: 'yes' } }); const hid0 = v.hide;
  ok(v.status === 200 && Object.keys(v.hide).join() === 'p6,p9' && Math.abs(v.hide.p6 - Date.now()) < 5000 && v.want.join() === 'p6', 'a team hides players (since when; not one outside the pool), and its list stays: ' + JSON.stringify(v.hide));
  v = await al(tok.TommyG10, { hide: { p9: false } }); ok(Object.keys(v.hide).join() === 'p6' && v.hide.p6 === hid0.p6 && v.wn > 0, '... one shown again');
  ok(!Object.keys((await al(tok.ROO)).hide).length && !/hide/.test(JSON.stringify(await call('GET', '/api/devices', cm))), '... which no other team and no commissioner gets');
  // ---- the team's choices: Tommy turns off wins
  v = await al(tok.TommyG10, { kinds: { won: false, bogus: true } });
  ok(v.status === 200 && v.kinds.won === false && v.kinds.bids === true && !('bogus' in v.kinds), 'a team turns one kind off (unknown kinds ignored)');
  // ---- won: Tommy's lot closes (no push, he turned wins off); Wags's closes (pushed)
  k0 = got.length;
  const L2 = (await al(tok.ROO)) && (await call('GET', '/api/state', cm)).view.lots.find((l) => l.pid === 'p2').id;
  await act(cm, { type: 'cm.clock', lot: L1, secs: 1 }); await act(cm, { type: 'cm.clock', lot: L2, secs: 1 });
  await until(() => bodies('wags', k0).some((b) => /You won/.test(b)), 4000);
  ok(bodies('wags', k0).some((b) => /^✅ You won Player 2 for \$1\.1M: 1 year$/.test(b)), 'Wags is told he won, the price and the years: ' + bodies('wags', k0).join(' | '));
  ok(bodies('wags', k0).length === 1, '... and nothing else about him: ' + bodies('wags', k0).join(' | '));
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
  k0 = got.length;   // a trade: both teams, and taken back again
  r = await act(cm, { type: 'cm.trade', sides: [{ t: 'ROO', cap: [100] }, { t: 'Wags8210' }], note: 'a 2nd' }); await until(() => bodies('roo1', k0).length && bodies('wags', k0).length);
  ok(r.ok && ['roo1', 'wags'].every((n) => bodies(n, k0).filter((b) => /^🔁 The commissioner entered your trade: .+ gives \$1\.0M of .+ to .+ \(also: a 2nd\)$/.test(b)).length === 1) && !bodies('t10', k0).length, 'a trade: both teams are told, once, and nobody else: ' + (r.err || bodies('roo1', k0).join(' | ')));
  k0 = got.length; await act(cm, { type: 'cm.undo', trade: 'T1' }); await until(() => bodies('roo1', k0).length && bodies('wags', k0).length);
  ok(bodies('wags', k0).some((b) => /took back your trade: /.test(b)), '... and when it\'s taken back');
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
  await act(tok.BULLIES, { type: 'bid', lot: L21, amt: 130 }); await act(tok.ROO, { type: 'bid', lot: L21, amt: 140 });   // (outbid twice: one line)
  await act(tok.SPG, { type: 'bid', lot: L21, amt: 150 });   // outbid, and the lot closes before the email goes
  await act(cm, { type: 'cm.clock', lot: L21, secs: 1 });
  await until(() => mails.length > m0, 5000);
  const e2 = mails[m0];
  ok(e2 && /Player 21 went to Team SPG for \$1\.5M/.test(textOf(e2)) && !/Outbid on Player 21/.test(textOf(e2)), 'an outbid on a player sold since says who got him: ' + (e2 && textOf(e2).split('\n')[2]));
  ok(e2 && textOf(e2).split('Player 21').length === 2, '... in one line, outbid on him twice or not');
  // outbid, on top again and sold to the team before the email goes: it won him, and that is all
  await sleep(1600); m0 = mails.length;
  await act(tok.SPG, { type: 'bid', lot: L20, amt: 150 }); await act(tok.ROO, { type: 'bid', lot: L20, amt: 160 }); await act(cm, { type: 'cm.clock', lot: L20, secs: 1 });
  await until(() => mails.length > m0, 5000); const e4 = mails[m0] ? textOf(mails[m0]) : '';
  ok(/You won Player 20 for \$1\.6M/.test(e4) && !/went to/.test(e4), 'outbid, then won before the email goes: only the win: ' + e4.split('\n')[2]);
  // a test email, then off
  m0 = mails.length;
  v = await al(tok.ROO, { test: 'mail' });
  await until(() => mails.length > m0);
  ok(v.status === 200 && mails[m0] && /Test: the auction's alerts for Team ROO come to this address/.test(textOf(mails[m0])), 'a test email');
  ok(mails[m0] && /^From: "Alert test" <auction@example\.test>$/m.test(mails[m0].data), 'the sender\'s name is quoted (an auction name can have a colon): ' + (mails[m0] && (/^From: .*$/m.exec(mails[m0].data) || [''])[0]));
  // a max that leads, and a player on the list, in an email: said as they are, not as "Outbid"
  await act(tok.ROO, { type: 'max', pid: 'p40', amt: 300 }); await al(tok.ROO, { want: { p41: true } });
  // (it all happens in the team's quiet hours: neither its phone nor its address hears until they're off)
  const nowMin = new Date().getUTCHours() * 60 + new Date().getUTCMinutes(); v = await al(tok.ROO, { quiet: { on: true, from: (nowMin + 1410) % 1440, to: (nowMin + 30) % 1440, tz: 'UTC' } });
  await sleep(1600); m0 = mails.length; k0 = got.length;
  await act(tok.TommyG10, { type: 'nominate', pid: 'p40', amt: 100 }); await act(tok.TommyG10, { type: 'nominate', pid: 'p41', amt: 100 });
  r = await act(tok.TommyG10, { type: 'nominate', pid: 'p57', amt: 100 }); await sleep(200); await act(tok.SPG, { type: 'bid', lot: r.view.lots.find((l) => l.pid === 'p57').id, amt: 130 });
  await sleep(2300); ok(v.status === 200 && v.quiet.on && !mails.slice(m0).some((m) => m.to === 'roo.manager@example.com') && !bodies('roo1', k0).length, 'quiet hours: no email and no notification');
  v = await al(tok.ROO, { quiet: { on: false } }); await until(() => bodies('roo1', k0).length); ok(bodies('roo1', k0).length === 1 && /^Since [^\n]*, 3 alerts:\n.*Player 40[^\n]*\n.*Player 57[^\n]*\n.*Player 41/.test(bodies('roo1', k0)[0]), '... and one of each when they end: ' + JSON.stringify(bodies('roo1', k0)));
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
  // ---- the server gone between a bid and its alert: the next start says it, once
  const OUT = path.join(DIR, 'alerts-out.json'), dead = () => new Promise((r) => { proc.once('exit', r); proc.kill('SIGKILL'); }), about = (n) => bodies('roo1', k0).concat(bodies('roo2', k0)).filter((b) => b.indexOf(n) >= 0);
  await sleep(300); k0 = got.length; PS.mute = 1; r = await act(tok.ROO, { type: 'nominate', pid: 'p32', amt: 100 }); await act(tok.T7, { type: 'bid', lot: r.view.lots.find((l) => l.pid === 'p32').id, amt: 110 });
  await until(() => PS.mute > 1); await dead(); PS.mute = 0; ok(!about('Player 32').length, 'killed while an alert is on its way: nobody has it'); await start(); await until(() => about('Player 32').length); await sleep(300);
  ok(about('Player 32').length === 1 && /^⚠️ Outbid on Player 32: Team T7 leads at \$1\.1M/.test(about('Player 32')[0]), '... started again, it goes out: ' + about('Player 32').join(' | '));
  await dead(); await start(); await sleep(500); ok(about('Player 32').length === 1 && !JSON.parse(fs.readFileSync(OUT, 'utf8')).out.length, '... and never a second time');
  // before the alert was even thought of: the records have the bid, and the file still has the version before it
  r = await act(tok.ROO, { type: 'nominate', pid: 'p33', amt: 100 }); await al(tok.ROO, { kinds: {} }); await sleep(300); const was = fs.readFileSync(OUT); await act(tok.T7, { type: 'bid', lot: r.view.lots.find((l) => l.pid === 'p33').id, amt: 110 }); await until(() => about('Player 33').length); await sleep(200);
  await act(tok.T7, { type: 'chat', text: 'he is mine' }); await dead(); fs.writeFileSync(OUT, was); k0 = got.length; await start(); await until(() => got.length > k0); await sleep(300); const late = got.slice(k0).map((x) => x.name + ': ' + (x.msg || {}).body);
  ok(late.length === 1 && /^roo1: ⚠️ Outbid on Player 33: Team T7 leads at \$1\.1M/.test(late[0]), 'killed between the bid and its alert: the records say who was outbid, and nothing older comes up: ' + late.join(' | '));
  // (records that don't lead to the auction as it is say nothing, and nothing goes twice)
  await kill(); await start(); await sleep(400); ok(got.length === k0 + 1, '... once');
  v = await al(tok.ROO, { email: '' });
  ok(v.status === 200 && !v.mail.ok && !v.mail.to, 'email alerts off');
  v = await al(tok.ROO, { off: 'web' });
  ok(v.status === 200 && !v.web.on && v.web.n === 0, 'notifications off for this device');
  // ---- a slow auction: a team with no nominations left gets one back (here the commissioner gives it)
  const d14 = device('t14'); await al(tok.T14, { sub: d14.sub });
  // a team putting up its own hometown player, or one it has a max on: nothing to tell it
  k0 = got.length; await act(tok.T14, { type: 'max', pid: 'p55', amt: 300 }); await act(cm, { type: 'cm.team', team: 'T14', tok: 5 });
  const own = [(await act(tok.T14, { type: 'nominate', pid: 'p55', amt: 100 })).ok, (await act(tok.T14, { type: 'nominate', pid: 'p56', amt: 100 })).ok]; await sleep(300);
  ok(own.every(Boolean) && !bodies('t14', k0).length, 'a team isn\'t told about the players it puts up itself: ' + own + ' ' + bodies('t14', k0).join(' | '));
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
  // at a set time: told when it's set, when it's moved and when it's taken back; shortly before (the auction's own reminder); and when it happens
  const lastB = () => bodies('t14', k0).join(' | '), AT = '[A-Z][a-z]{2}(, [A-Z][a-z]{2} \\d+)?,? (at )?\\d+:\\d\\d [AP]M E[SD]T';
  const one = async (a, re, m) => { k0 = got.length; const x = await act(cm, a); ok(x.ok !== false, m + ': ' + x.err); await until(() => bodies('t14', k0).length); await sleep(300); ok(bodies('t14', k0).length === 1 && re.test(lastB()), m + ': ' + lastB()); };
  await one({ type: 'cm.lastat', to: Date.now() + 36e5 }, new RegExp('^🏁 Last players ' + AT + ': nobody new goes up after that$'), 'a time is set for the last players');
  await one({ type: 'cm.lastat', to: Date.now() + 9 * 864e5 }, new RegExp('^🏁 Last players [A-Z][a-z]{2},? [A-Z][a-z]{2} \\d+.* \\(it was ' + AT + '\\): nobody new goes up after that$'), '... moved, with the day when it\'s over a week off');
  await one({ type: 'cm.lastat', off: 1 }, /^🔨 There's no set time for the last players any more: teams can go on putting players up$/, '... and taken back');
  await one({ type: 'cm.lastat', to: Date.now() + 18e5 }, new RegExp('^🏁 Last players ' + AT + ': nobody new'), '... set again');
  // what the clock does about 15 minutes before, by itself (A.tick: told, and a line in the history): here straight from the alerts' own code
  {
    const A = require('../../assets/js/auction-core.js'), sent = [], T0 = Date.now(); let X = A.create(Object.assign(setupDoc(), { id: 'rem' }), T0);
    const cmd = (a, at) => A.apply(X, { at: at || T0, by: { t: null, c: true }, a });
    ok(cmd({ type: 'cm.start' }).ok, 'the reminder: an auction by itself');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-auction-rem-'));
    fs.writeFileSync(path.join(dir, 'alerts.json'), JSON.stringify({ secret: 'x', teams: { ROO: { mail: { a: 'a@example.test', ok: true } } } }));
    const Z = require('../auction-server/alerts.js')({ dir, A, getS: () => X, sessOk: () => true, subject: '', smtp: { host: 'localhost', port: 1 }, mailFrom: 'auction@example.test', gapMs: 864e5 });
    const pend = () => { const q = JSON.parse(fs.readFileSync(path.join(dir, 'alerts.json'), 'utf8')).teams.ROO.q; return ((q || {}).pend || []).map((x) => x.t); };
    Z.reset(); const to1 = T0 + 30 * 6e4; ok(cmd({ type: 'cm.lastat', to: to1, end: 1 }).ok, 'the reminder: a time is set'); Z.scan(); sent.push(pend());
    A.tick(X, to1 - 16 * 6e4); Z.scan(); sent.push(pend());
    A.tick(X, to1 - 14 * 6e4); Z.scan(); sent.push(pend());
    ok(/^Last players .+: nobody new goes up after that$/.test(sent[0].join('|')) && sent[1].join() === sent[0].join() && /^Soon: last players .+\. Put up anybody you still want before then$/.test(sent[2].join('|')), 'the reminder about 15 minutes before takes the place of the first alert: ' + JSON.stringify(sent));
    // ... and it's told once: nobody hears it again at every bid of the last quarter of an hour
    const when1 = () => JSON.parse(fs.readFileSync(path.join(dir, 'alerts.json'), 'utf8')).teams.ROO.q.pend.map((x) => x.at).join(), w1 = when1();
    await sleep(20); ok(cmd({ type: 'chat', text: 'hello' }, to1 - 81e4).ok, 'the reminder: something else happens'); Z.scan(); ok(when1() === w1 && pend().join() === sent[2].join(), 'the reminder is told once, not again at the next change');
    // called by hand with nobody up, before its time: over within the second, and not "no set time any more"
    ok(cmd({ type: 'cm.last' }, to1 - 13 * 6e4).ok, 'the reminder: called by hand'); Z.scan(); ok(pend().join() === sent[2].join(), 'the last players called before their time, nobody up: nothing about the time: ' + JSON.stringify(pend()));
    // a time that goes by before the auction opens: the opening says nothing of it
    X = A.create(Object.assign(setupDoc(), { id: 'rem2' }), T0); Z.reset(); cmd({ type: 'cm.lastat', to: T0 + 6e4 }); Z.scan(); ok(cmd({ type: 'cm.start' }, T0 + 12e4).ok && !X.lastAt, 'the reminder: opened after its time'); Z.scan();
    ok(pend().indexOf('The auction is open: players can be put up and bid on') >= 0 && !pend().some((x) => /no set time/.test(x)), 'a time that went by before the opening: only the opening is told: ' + JSON.stringify(pend()));
    fs.rmSync(dir, { recursive: true, force: true });
  }
  await one({ type: 'cm.lastat', to: Date.now() + 4000 }, /^🏁 Last players .+ \(it was .+\): nobody new/, '... and brought forward');
  k0 = got.length; await until(() => bodies('t14', k0).length, 9000); await sleep(300);
  ok(lastB() === '🏁 Last players: nobody new goes up, and the auction ends when the ' + nUp + ' who are up are sold', '... told again when it happens: ' + lastB());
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
  // the emails' daily limit (40), one that can't be delivered, an address never confirmed and a code a day old, written into the file
  const LF = path.join(DIR, 'alerts.json'), lj = JSON.parse(fs.readFileSync(LF, 'utf8')), day = (d) => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10), addr = (t) => t.toLowerCase() + '@example.com';
  const wait1 = (t, mail, d) => { lj.teams[t] = Object.assign(lj.teams[t] || {}, { mail, q: { pend: [{ k: 'room', ic: '', t: 'Left over for ' + t, kind: 'room', at: Date.now() - 6e4 }], last: 0, day: d, n: 40 } }); };
  wait1('T7', { to: addr('T7'), ok: true }, day(0)); wait1('T8', { to: addr('T8'), ok: false }, day(1)); wait1('T9', { to: addr('T9'), ok: true }, day(1)); wait1('T12', { to: 'nobody@example.com', ok: true }, day(1));
  lj.teams.SPG = { mail: { to: addr('SPG'), ok: false, code: crypto.createHmac('sha256', lj.secret).update('123456|' + addr('SPG')).digest('hex'), at: Date.now() - 25 * 36e5, tries: 0 } };
  fs.writeFileSync(LF, JSON.stringify(lj)); m0 = mails.length;
  await start();
  await until(() => mails.length > m0 && /email: /.test(out), 4000); await sleep(600);
  const lq = JSON.parse(fs.readFileSync(LF, 'utf8')).teams, sentTo = mails.slice(m0).map((m) => m.to + ': ' + (/Left over for \w+/.exec(textOf(m)) || [''])[0]);
  ok(sentTo.join() === 't9@example.com: Left over for T9' && lq.T9.q.n === 1 && !lq.T9.q.pend.length, 'emails left from yesterday go today, the day\'s count starts over; a team past 40 today and an address never confirmed get none: ' + sentTo.join());
  ok(lq.T7.q.pend.length === 1 && lq.T12.q.pend.length === 1 && lq.T12.q.pend[0].t === 'Left over for T12' && lq.T12.q.n === 1 && !lq.T8.q, 'one the mail server refused waits for the next batch (and counts); so does one past the day\'s limit');
  await al(tok.T12, { email: '' });
  // codes: a day old, six wrong ones, more than five asked for in an hour
  v = await al(tok.SPG, { code: '123456' }); ok(v.status === 410 && !(await al(tok.SPG)).mail.wait, 'a code more than a day old: refused, ask for a new one');
  m0 = mails.length; await al(tok.SPG, { email: addr('SPG') }); await until(() => mails.length > m0); const spgCode = (/: (\d{6})/.exec(textOf(mails[m0])) || [])[1], tries = [];
  for (let i = 0; i < 6; i++) tries.push((await al(tok.SPG, { code: spgCode === '000000' ? '111111' : '000000' })).status);
  v = await al(tok.SPG, { code: spgCode }); ok(tries.join() === '403,403,403,403,403,403' && v.status === 410 && !(await al(tok.SPG)).mail.ok, 'six wrong codes: the right one is no use any more: ' + tries + ', ' + v.status);
  m0 = mails.length; const askd = []; for (let i = 0; i < 6; i++) askd.push((await al(tok.ROO, { email: addr('ROO') })).status);
  await sleep(200); ok(askd.join() === '200,200,200,200,200,429' && mails.length === m0 + 5, 'five codes an hour, so the room can\'t be used to flood an address: ' + askd);
  await al(tok.ROO, { code: (/: (\d{6})/.exec(textOf(mails[mails.length - 1])) || [])[1] }); m0 = mails.length; v = await al(tok.ROO, { test: 'mail' }); await sleep(200);
  ok((await al(tok.ROO)).mail.ok && v.status === 429 && mails.length === m0, '... test emails are in that count'); await al(tok.ROO, { email: '' });
  // a list holds 200
  const many = (a, b) => { const w = {}; for (let i = a; i <= b; i++) w['p' + i] = true; return w; };
  v = await al(tok.T13, { want: many(1, 200) }); const v2 = await al(tok.T13, { want: many(201, 201) }); ok(v.want.length === 200 && v2.status === 400 && (await al(tok.T13)).want.length === 200, 'a list holds up to 200 players: ' + v.want.length + ', ' + v2.status);
  // one browser, a new push address (browsers change them): the old one goes. Eight devices a team, the newest
  await al(tok.T13, { sub: device('t13old').sub }); v = await al(tok.T13, { sub: device('t13').sub }); ok(v.web.n === 1, 'a device that comes back with a new push address counts once');
  for (let i = 1; i <= 8; i++) await al((await call('POST', '/api/login', null, { team: 'T13', password: su.passwords.T13 })).token, { sub: device('t13b' + i).sub });
  v = await al(tok.T13); ok(v.web.n === 8 && !v.web.on, 'eight devices a team: the oldest goes'); await call('POST', '/api/logout', tok.T13, { all: true });
  // a nomination back, by email: said if the team still has one when the email goes
  const mail14 = async (n) => { m0 = mails.length; await act(cm, { type: 'cm.team', team: 'T14', tok: 0 }); await act(cm, { type: 'cm.team', team: 'T14', tok: 2 }); if (n !== 2) await act(cm, { type: 'cm.team', team: 'T14', tok: n }); await until(() => mails.length > m0, n ? 5000 : 2600); return mails.slice(m0).map((m) => textOf(m)).join(''); };
  ok(await mailOn(tok.T14, addr('T14')), 'T14 turns email on'); await sleep(200);
  ok(!(await mail14(0)) && /You can put a player up again \(2 nominations\)/.test(await mail14(2)), 'a nomination back, by email: only if the team still has it when the email goes');
  // more than 60 notifications in ten minutes (a loop somewhere): the rest are held back; a test still goes
  const cmB = (await call('POST', '/api/login', null, { team: '*commish*', password: 'commish-secret-1' })).token; k0 = got.length;
  for (let i = 0; i < 64; i++) await act(i % 4 < 2 ? cm : cmB, i % 2 ? { type: 'cm.resume' } : { type: 'cm.pause', why: 'n' + i });
  await until(() => /over 60 notifications in 10 minutes for T14/.test(out)); await sleep(400); const n14 = to('t14', k0).length;
  ok(cmB && n14 > 40 && n14 <= 60 && /over 60 notifications in 10 minutes for T14/.test(out), 'a loop can\'t flood a phone: 64 changes, ' + n14 + ' notifications'); k0 = got.length;
  ok((await al(tok.T14, { test: 'web' })).status === 200 && to('t14', k0).length === 1, '... and a test still goes'); await al(tok.T14, { email: '' });
  await kill(); await start();   // (the count is the server's own: it starts over)
  k0 = got.length;
  await act(cm, { type: 'cm.pause', why: 'z' });
  await until(() => bodies('tommy', k0).length); await sleep(300);
  ok(bodies('tommy', k0).some((b) => /paused: z/.test(b)) && !to('t11', k0).length, 'a device whose sign-in ran out gets nothing (another team\'s still does)');
  await act(cm, { type: 'cm.resume' });
  // ---- a new auction: no team's alerts carry over (not the devices, the addresses, the lists or the choices)
  const keyOld = (await al(tok.ROO)).web.key;
  for (let i = 0; i < 6; i++) v = await al(tok.ROO, { email: addr('ROO') });
  ok(v.status === 429, 'ROO has asked for all the codes it can');   // (a new auction starts that count over: it asks for one below)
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
  const doc3 = setupDoc(); doc3.id = 'alerts29'; doc3.settings.sleep.tz = 'America/Los_Angeles'; doc3.calls = [mkCall('k1', 'ROO'), mkCall('k2', 'ROO'), mkCall('k3', 'TommyG10')];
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
  ok(bodies('calls', k0).length === 1 && /2 contract calls to make by \w{3},? (at )?\d+:\d\d [AP]M P[SD]T: /.test(bodies('calls', k0)[0]) && to('calls', k0)[0].msg.url === '#/auction-calls', 'inside the last day, a team with calls left is told, once: ' + bodies('calls', k0).join(' / '));
  ok(!to('allmade', k0).length, '... and a team that made its calls isn\'t');
  k0 = got.length; await act(su3.token, { type: 'cm.settings', patch: { callsBy: Date.now() + 10 * 36e5 } }); await sleep(900); const sooner = to('calls', k0).length;
  await act(su3.token, { type: 'cm.settings', patch: { callsBy: Date.now() + 22 * 36e5 } }); await until(() => to('calls', k0).length); await sleep(500);
  ok(!sooner && to('calls', k0).length === 1, 'the deadline moved up: not said again; moved later: said again: ' + sooner + ', ' + to('calls', k0).length);
  ok((await act(roo4, { type: 'queue', on: 'now', items: [{ pid: 'p5' }] })).ok, 'a player queued before the start');
  m0 = mails.length; await al(roo4, { email: 'roo.manager@example.com' }); await until(() => mails.length > m0);
  await al(roo4, { code: (/: (\d{6})/.exec(textOf(mails[m0])) || [])[1] }); await sleep(400); m0 = mails.length;
  // a time for the last players set before the start: told then, and again with the opening
  k0 = got.length; r = await act(su3.token, { type: 'cm.lastat', to: Date.now() + 2 * 864e5 }); await until(() => bodies('calls', k0).length); await sleep(200);
  ok(r.ok && bodies('calls', k0).length === 1 && /^🏁 Last players \w{3},? (at )?\d+:\d\d [AP]M P[SD]T: nobody new goes up after that$/.test(bodies('calls', k0)[0]), 'the last players\' time, set before the start: told, in the league\'s own time zone: ' + (r.err || bodies('calls', k0).join(' | ')));
  k0 = got.length;
  await act(su3.token, { type: 'cm.start', force: 1 });
  await until(() => bodies('calls', k0).some((x) => /next in your queue/.test(x)));
  ok(bodies('calls', k0).some((x) => /Player 5, next in your queue, is up for bids: you lead at \$1\.0M/.test(x)) && !bodies('allmade', k0).some((x) => /queue/.test(x)), 'its queue puts him up with the room closed, and only that team hears it was a queue');
  ok(bodies('calls', k0).filter((x) => /The auction is open: .+\. Last players .+ P[SD]T: nobody new goes up after that$/.test(x)).length === 1 && bodies('calls', k0).filter((x) => /[Ll]ast players/.test(x)).length === 1, 'the opening says when the last players are, once: ' + bodies('calls', k0).filter((x) => /[Ll]ast players/.test(x)).join(' | '));
  await until(() => mails.slice(m0).some((m) => /queue/.test(textOf(m))), 8000);
  ok(mails.slice(m0).some((m) => /Player 5, next in your queue, is up for bids: you lead at \$1\.0M/.test(textOf(m))), '... and by email too');
  ok(mails.slice(m0).filter((m) => /^🏁 Last players .+: nobody new goes up after that$/m.test(textOf(m))).length === 1, 'the last players\' time, by email: once: ' + mails.slice(m0).map((m) => textOf(m).split('\n').filter((x) => /[Ll]ast players/.test(x)).join(' / ')).join(' | '));
  await act(su3.token, { type: 'cm.lastat', off: 1 }); await sleep(200);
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
  // by email: a turn that has passed by the time it goes is left out
  await sleep(1700); m0 = mails.length; await act(su3.token, { type: 'cm.turn', team: 'TommyG10' }); await act(su3.token, { type: 'cm.turn', team: 'ROO' }); await act(su3.token, { type: 'cm.pause', why: 'Dinner' }); await act(su3.token, { type: 'cm.turn', team: 'TommyG10' });
  await until(() => mails.slice(m0).some((m) => /Dinner/.test(textOf(m))), 5000); const e5 = mails.slice(m0).map((m) => textOf(m)).join('');
  ok(/paused: Dinner/.test(e5) && !/Your turn/.test(e5), 'a turn that has passed when the email goes is left out: ' + e5.split('\n').slice(2, 6).join(' / '));
  // the end: said once. (By email: a time set for the last players is no news once it's over)
  await act(su3.token, { type: 'cm.resume' }); for (const L of (await call('GET', '/api/state', su3.token)).view.lots) await act(su3.token, { type: 'cm.void', lot: L.id });
  const sx = (await call('GET', '/api/pool', su3.token)).pool, sq = await call('GET', '/api/state', su3.token), sp = Object.keys(sx).find((p) => !sq.view.done.some((d) => d.pid === p)); r = await act(su3.token, { type: 'cm.assign', pid: sp, team: 'TommyG10', amt: 100, force: true }); if (!r.ok) console.log('a sale before the end: ' + r.err);
  await act(su3.token, { type: 'cm.lastat', to: Date.now() + 5 * 864e5 }); await sleep(200); k0 = got.length; r = await act(su3.token, { type: 'cm.end' }); await until(() => both.every((n) => bodies(n, k0).length)); await sleep(200);
  ok(r.ok && both.every((n) => bodies(n, k0).join(' | ') === '🏁 The auction is over'), 'the auction is over: every team hears, once: ' + (r.err || bodies('calls', k0).join(' | ')));
  await until(() => mails.slice(m0).some((m) => /is over/.test(textOf(m))), 5000); const e6 = mails.slice(m0).map((m) => textOf(m)).find((x) => /is over/.test(x)) || '';
  ok(/The auction is over/.test(e6) && !/[Ll]ast players/.test(e6), '... by email too, without the time for the last players: ' + e6.split('\n').slice(2, 8).join(' / '));
  // (opened again for a sale put back up: whoever left at the end hears of it, once)
  { const id = (await call('GET', '/api/state', su3.token)).view.done.filter((d) => d.pid === sp && !d.ret).pop().id; k0 = got.length; r = await act(su3.token, { type: 'cm.unsell', lot: id, how: 'reopen', open: 1 }); await until(() => both.every((n) => bodies(n, k0).length)); await sleep(200);
    ok(r.ok && both.every((n) => bodies(n, k0).filter((b) => new RegExp('^🔨 The commissioner opened the auction again: ' + sx[sp].n + ' is back up for bids at \\$1\\.0M, ends ').test(b)).length === 1), 'opened again after the end, with a player back up: every team hears: ' + (r.err || bodies('calls', k0).join(' | '))); await act(su3.token, { type: 'cm.void', lot: id }); await act(su3.token, { type: 'cm.end' }); await sleep(200); }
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
  await stops();
  await kill(); PS.close(); MS.close();
  console.log((fail ? '❌' : '✅') + ' auction alerts: ' + pass + ' checks passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e); console.error(out.slice(-2000)); await kill(); process.exit(1); });
