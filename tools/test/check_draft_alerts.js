#!/usr/bin/env node
/* What the draft room tells a team with the room closed (tools/auction-server/draft-alerts.js, sent by alerts.js), against stand-ins
   for the push service and the mail server (auction_test_fakes.js): nothing leaves this machine.
   First with a draft in memory on a clock this test moves: your turn, once; again an hour later, once, a restart in between
   included; the commissioner's own time for it, or none; no message for a turn the team's queue is about to take, but one for what
   it took; skipped, picked for, taken back; a player of the queue who went, only to a team that asked; quiet hours; the commissioner's
   own message, when a team has been up for a day without picking. Then with the
   real server: over the wire, a stop between a pick and its message, email with its code, and who may ask.
   Usage: node tools/test/check_draft_alerts.js */
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process'), os = require('os');
const A = require('../../assets/js/draft-core.js'), FK = require('./auction_test_fakes.js'), KIT = require('../auction-server/draft-alerts.js');
const SERVER = path.join(__dirname, '..', 'auction-server', 'server.js'), PORT = +process.env.PORT || 8980 + Math.floor(Math.random() * 15), URL0 = 'http://127.0.0.1:' + PORT, FP = PORT + 20, MP = PORT + 21;
let pass = 0, fail = 0, proc = null, out = '', DIR = '';
const ok = (c, m, more) => { if (c) pass++; else { fail++; console.log('  ✗ ' + m + (more === undefined ? '' : '  ' + JSON.stringify(more).slice(0, 500))); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms) => { for (const t = Date.now() + (ms || 5000); Date.now() < t;) { if (f()) return true; await sleep(30); } return !!f(); };
const PS = FK.pushService(FP, 'mailto:draft@example.test'), MS = FK.mailServer(MP), got = PS.got;
const H = 36e5, J = JSON.stringify, T = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6'], order = [1, 2, 3].flatMap((r) => T.map((t) => ({ r, f: t, t })));
const pool = Array.from({ length: 60 }, (_, i) => ({ id: 'c:p' + i, n: 'Prospect ' + String.fromCharCode(97 + Math.floor(i / 26)) + String.fromCharCode(97 + i % 26), g: 'FFDG'[i % 4], rk: i + 1 }));
const DOC = (set, id) => ({ id: id || 'd', settings: Object.assign({ name: 'Prospect draft', year: 2027 }, set), teams: T.map((t) => ({ t, name: 'Team ' + t, abbr: t, color: '#2255aa' })), order, pool, held: {} });

// a draft in memory, its alerts, and a clock: go(ms) moves it and does what the server does every minute; news() is what the phones got since
function onClock(id, set) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-draft-clock-')), real = Date.now; let now = Date.UTC(2027, 6, 12, 16), k = got.length; Date.now = () => now;   // (noon in New York)
  let X = A.create(DOC(set, id), now);
  const make = () => require('../auction-server/alerts.js')({ dir, A, kit: KIT, getS: () => X, sessOk: () => true, subject: 'mailto:draft@example.test', pushHosts: ['127.0.0.1:' + FP], gapMs: 864e5 }); let Z = make();
  const o = { X: () => X, box: () => JSON.parse(fs.readFileSync(path.join(dir, 'alerts-out.json'), 'utf8')) };
  o.act = (t, a) => { now += 1; if (A.tick(X, now)) Z.scan(); now += 1; const r = A.apply(X, { at: now, by: { t, c: t ? 0 : 1 }, a }); if (!r.ok) ok(false, id + ': ' + JSON.stringify(a) + ': ' + r.err); Z.scan(); return r; };
  o.pick = (t, n) => o.act(t, { type: 'pick', i: X.turn.i, pid: 'c:p' + n });
  o.undo = (t) => o.act(t, { type: t ? 'undo' : 'cm.undo', s: X.u[X.u.length - 1].s });
  o.post = async (t, b) => (await Z.post({ t, sid: t }, b)).body; o.view = (t) => Z.view({ t, sid: t });
  o.phone = async (t) => o.post(t, { sub: PS.device(id + t).sub });
  o.settle = async () => { for (let n = -1, i = 0; n !== got.length && i < 30; i++) { n = got.length; await sleep(100); } };
  o.go = async (ms, step) => { const end = now + ms; while (now < end) { now = Math.min(end, now + (step || 6e4)); if (A.tick(X, now)) Z.scan(); Z.minute(); } await o.settle(); };
  o.news = async () => { await o.settle(); const a = got.slice(k); k = got.length; return a.map((x) => x.name.slice(id.length) + ': ' + x.msg.body); };
  o.away = (ms) => { const from = now; now += ms; const r = A.apply(X, { at: now, by: { t: null, c: 1 }, a: { type: 'cm.away', auto: 1, from } }); if (!r.ok) ok(false, id + ': away: ' + r.err); Z.scan(); }; o.hour = () => { const d = new Date(now - 4 * H); return d.getUTCHours() + d.getUTCMinutes() / 60; };   // (New York in July)
  o.tags = () => got.slice(-2).map((x) => x.msg.tag); o.last = () => got[got.length - 1].msg;
  o.restart = () => { X = JSON.parse(JSON.stringify(X)); Z = make(); };
  o.end = async () => { await o.settle(); Date.now = real; X = null; fs.rmSync(dir, { recursive: true, force: true }); };
  return o;
}
const is = (a, L) => a.length === L.length && L.every((x) => a.some((y) => (x instanceof RegExp ? x.test(y) : x === y)));

async function clockPart() {
  let c = onClock('slow'), n;
  for (const t of ['T1', 'T2', 'T3', 'T4']) await c.phone(t);
  ok((await c.news()).length === 0, 'nothing before the start'); const v = c.view('T1'); ok(v.kinds.turn && v.kinds.still && v.kinds.gone === false && /after 1 hour$/.test(v.names.still) && !('nag' in v.kinds) && !('bids' in v.kinds), 'the choices are the draft\'s own; the queue\'s players only when asked for', v.kinds);
  c.act(null, { type: 'cm.start' }); n = await c.news(); ok(is(n, ['T1: 🎯 Your turn: pick 1.01']), 'the draft starts: the first team is told, nobody else', n); ok(c.last().url === '#/draft-room' && c.last().title === 'Prospect draft · Team T1', 'it opens the draft room', c.last());
  await c.go(0.9 * H); ok(!(await c.news()).length, 'nothing in the first hour'); c.restart(); await c.go(0.2 * H); n = await c.news(); ok(is(n, [/^T1: 🎯 Still your turn since Mon 12:00 PM EDT: pick 1\.01$/]), 'an hour later once more, a restart in between', n); ok(c.tags()[0] === c.tags()[1], '... in the place of the first one on the phone');
  c.restart(); await c.go(12 * H); ok(!(await c.news()).length, '... and then never again, whatever the server does');
  await c.post('T2', { kinds: { gone: true } }); for (const p of [0, 5, 6]) { c.act('T2', { type: 'queue', op: 'add', pid: 'c:p' + p }); c.act('T3', { type: 'queue', op: 'add', pid: 'c:p' + p }); }
  c.pick('T1', 5); n = await c.news(); ok(is(n, ['T2: 📋 Prospect af, second in your queue, went to Team T1 at 1.01', 'T2: 🎯 Your turn: pick 1.02. First in your queue: Prospect aa']), 'the next team is told, with who is first in its queue; a player of its queue who went, because it asked; T3 has the player too and didn\'t ask', n);
  // taken back by itself: it knows. By the commissioner: told
  c.pick('T2', 0); await c.news(); c.undo('T2'); n = await c.news(); ok(!n.length, 'a team that takes its own pick back isn\'t told it\'s its turn', n); c.pick('T2', 0); n = await c.news(); ok(is(n, ['T3: 🎯 Your turn: pick 1.03. First in your queue: Prospect ag']), '... and the next one hears again', n);
  c.undo(null); n = await c.news(); ok(is(n, ['T2: 🎯 Your turn again, the commissioner took back Prospect aa: pick 1.02. First in your queue: Prospect aa']), 'the commissioner takes a pick back: the team hears it', n);
  // the commissioner acts for a team; a skipped place
  c.act(null, { type: 'cm.pick', i: 1, pid: 'c:p10' }); n = await c.news(); ok(is(n, ['T2: ✍️ The commissioner entered your pick 1.02: Prospect ak', /^T3: 🎯 Your turn: pick 1\.03/]), 'a pick entered for a team', n);
  c.act(null, { type: 'cm.skip', i: 2 }); n = await c.news(); ok(is(n, ['T3: ⏭️ The commissioner skipped you at 1.03. The pick is still yours: make it whenever you like', 'T4: 🎯 Your turn: pick 1.04']), 'a team skipped', n);
  c.act(null, { type: 'cm.pick', i: 1, pid: 'c:p11', was: 'c:p10' }); n = await c.news(); ok(is(n, ['T2: ✍️ The commissioner changed your pick 1.02: Prospect al instead of Prospect ak']), 'a pick changed', n);
  c.undo(null); n = await c.news(); ok(is(n, ['T2: ✍️ The commissioner changed your pick 1.02 back: it is Prospect ak again']), '... and changed back', n);
  c.act(null, { type: 'cm.clear', i: 1, was: 'c:p10' }); n = await c.news(); ok(is(n, ['T2: ↩️ The commissioner took your pick 1.02 (Prospect ak) off the board. It is yours to make again, whenever you like']), 'a pick taken off the board', n);
  c.undo(null); n = await c.news(); ok(is(n, ['T2: ✍️ The commissioner changed your pick 1.02 back: it is Prospect ak again']), '... and put back: said too, or the team would come to make a pick that is made', n);
  // paused: silence; it goes on: the team on the clock hears, and the hour starts then
  c.act(null, { type: 'cm.pause' }); await c.go(5 * H); ok(!(await c.news()).length, 'nothing in a pause'); c.act(null, { type: 'cm.resume' }); n = await c.news(); ok(is(n, ['T4: 🎯 Your turn: pick 1.04']), 'the draft goes on: the team on the clock is told', n);
  await c.go(0.8 * H); ok(!(await c.news()).length, '... its hour starts there'); await c.go(0.3 * H); n = await c.news(); ok(is(n, [/^T4: 🎯 Still your turn since/]), '... and then the second message', n);
  // a traded pick
  c.act(null, { type: 'cm.trade', picks: [[3, 'T4', 'T1']] }); n = await c.news(); ok(is(n, ['T1: 🎯 Your turn: pick 1.04']), 'the pick on the clock is traded: its new team is told', n);
  // the commissioner's own time for the second message, or none
  c.act(null, { type: 'cm.settings', patch: { still: 600 } }); ok(/after 10 minutes$/.test(c.view('T1').names.still), 'the page says after how long'); await c.go(0.2 * H); n = await c.news(); ok(is(n, [/^T1: 🎯 Still your turn/]), 'after ten minutes, when the commissioner says so', n);
  c.act(null, { type: 'cm.settings', patch: { still: 0 } }); ok(!('still' in c.view('T1').kinds), 'switched off: no such choice on the page'); c.pick('T1', 20); await c.news(); c.act(null, { type: 'cm.pick', i: 4, pid: 'c:p21' }); c.act(null, { type: 'cm.pick', i: 5, pid: 'c:p22' }); n = await c.news(); ok(is(n, ['T1: 🎯 Your turn: pick 2.01']), 'on it goes', n); await c.go(9 * H); ok(!(await c.news()).length, '... and no second message');
  ok(A.cleanSettings({ still: 30 }) === 'The second message comes after a minute to 14 days, or never' && A.cleanSettings({ still: 1.5 }).charAt, 'a time that makes no sense is refused');
  // off for one team
  await c.post('T2', { kinds: { turn: false } }); c.pick('T1', 23); ok(!(await c.news()).filter((x) => /Your turn/.test(x)).length, 'a team that switched its turn off hears nothing'); await c.end();

  // a queue that picks by itself: its team hears what it took, not that it's up
  c = onClock('empty', { still: 3600 }); await c.phone('T2'); c.act('T2', { type: 'queue', op: 'on', on: 1 }); c.act(null, { type: 'cm.start' }); c.pick('T1', 1); await c.go(6000, 1000); n = await c.news(); ok(is(n, ['T2: 🎯 Your turn: pick 1.02. Your queue is empty, so it can\'t pick for you']), 'a queue that should pick and has nobody in it: said', n); await c.end();
  c = onClock('queue', { still: 3600 }); await c.phone('T2'); await c.phone('T3'); c.act('T2', { type: 'queue', op: 'add', pid: 'c:p7' }); c.act('T2', { type: 'queue', op: 'add', pid: 'c:p8' }); c.act('T2', { type: 'queue', op: 'on', on: 1 }); c.act(null, { type: 'cm.start' }); c.pick('T1', 1);
  ok(!(await c.news()).length, 'a turn its queue takes in a moment isn\'t announced'); await c.go(6000, 1000); n = await c.news(); ok(is(n, ['T2: 📋 Your queue picked for you at 1.02: Prospect ah', 'T3: 🎯 Your turn: pick 1.03']), 'the pick is', n);
  // a player of its queue who goes to somebody else; the same pick undone and made again
  await c.post('T2', { kinds: { gone: true } }); c.pick('T3', 8); n = await c.news(); ok(is(n, ['T2: 📋 Prospect ai, first in your queue, went to Team T3 at 1.03']), 'the first in the queue went', n); await c.end();

  // time per pick: the end is in the message; run out, the team is skipped and hears it
  c = onClock('timed', { clock: 7200, onTime: 'skip', still: 3600 }); await c.phone('T1'); c.act(null, { type: 'cm.start' }); n = await c.news(); ok(is(n, ['T1: 🎯 Your turn: pick 1.01, by Mon 2:00 PM EDT']), 'with a time per pick: until when', n);
  await c.go(1.1 * H); n = await c.news(); ok(is(n, ['T1: 🎯 Still your turn since Mon 12:00 PM EDT: pick 1.01, by Mon 2:00 PM EDT']), 'the second message has it too', n); await c.go(H); n = await c.news(); ok(is(n, ['T1: ⏭️ Your time ran out at 1.01. The pick is still yours: make it whenever you like']), 'run out: skipped, and told', n); await c.end();

  // quiet hours: nothing in the night; what is still true comes as one message in the morning
  c = onClock('quiet', {}); await c.phone('T1'); await c.phone('T2'); const q = await c.post('T1', { quiet: { on: true, from: 22 * 60, to: 7 * 60, tz: 'America/New_York' } }); ok(q.ok && q.quiet.on, 'quiet hours set', q); await c.post('T2', { quiet: { on: true, from: 22 * 60, to: 7 * 60, tz: 'America/New_York' }, }); await c.post('T2', { kinds: { gone: true } });
  await c.go(11 * H); c.act('T2', { type: 'queue', op: 'add', pid: 'c:p3' }); c.act(null, { type: 'cm.start' }); await c.go(3 * H); ok(!(await c.news()).length, 'in its quiet hours nothing comes'); await c.go(5.1 * H); n = await c.news(); ok(is(n, ['T1: 🎯 Still your turn since Mon 11:00 PM EDT: pick 1.01']), 'one message when they end, as things stand', n);
  await c.go(16 * H); await c.news(); c.pick('T1', 3); await c.go(8 * H); n = await c.news(); ok(n.length === 1 && /^T2: Since 10:00 PM, 2 alerts:\n🎯 Still your turn since [^\n]*: pick 1\.02\n📋 Prospect ad, first in your queue, went to Team T1 at 1\.01$/.test(n[0]), 'two things in the night: one message, the turn first', n);
  await c.go(16 * H); await c.news(); c.pick('T2', 4); c.act(null, { type: 'cm.pick', i: 2, pid: 'c:p5' }); c.undo(null); c.undo(null); c.pick('T2', 6); await c.go(9 * H); n = await c.news(); ok(!n.length, 'a turn that came and went in the night: nothing', n);
  // somebody of its queue goes to another team in the night, that is taken back, and the team takes them itself: no news in the morning
  await c.go(16 * H); await c.news(); c.act('T2', { type: 'queue', op: 'add', pid: 'c:p30' }); c.pick('T3', 30); c.undo(null); c.pick('T3', 31); while (c.X().turn.t !== 'T2') c.pick(c.X().turn.t, 32 + c.X().turn.i); c.pick('T2', 30); await c.go(9 * H); n = await c.news(); ok(!n.some((x) => /^T2: .*Prospect be/.test(x)), 'a player of its queue the team has itself by the morning: nothing', n); await c.end();

  // the commissioner's own: a team has been up for 24 hours. Pauses and outages don't count, once for each turn, nothing at night
  c = onClock('idle', {}); await c.phone('T1'); await c.phone('T2'); await c.phone('*'); const cv = c.view('*'); ok(J(cv.names) === J({ idle: 'A team is still up after 24 hours' }) && cv.kinds.idle === true && !('idle' in c.view('T1').kinds) && !('idle' in c.view('T1').names), 'one choice, the commissioner\'s alone', cv);
  c.act(null, { type: 'cm.start' }); await c.go(3 * H); n = await c.news(); ok(!n.some((x) => /^\*/.test(x)), 'a turn is no news to the commissioner', n); c.act(null, { type: 'cm.pause' }); await c.go(30 * H, 6e5); c.act(null, { type: 'cm.resume' }); await c.go(5 * H, 6e5); c.away(4 * H); await c.go(15.9 * H, 6e5); n = await c.news(); ok(!n.some((x) => /^\*/.test(x)), 'a pause of 30 hours and an outage of four don\'t count', n);
  await c.go(0.2 * H); n = await c.news(); ok(is(n, ['*: ⏳ Team T1 has been up for pick 1.01 since Mon 12:00 PM EDT: pick for them, or skip']), 'after 24 hours of its own: said, since when', n); ok(c.last().title === 'Prospect draft · Commissioner' && c.last().url === '#/draft-room', 'in the commissioner\'s name', c.last());
  c.restart(); await c.go(30 * H, 6e5); ok(!(await c.news()).length, 'once for each turn, a restart in between'); c.act(null, { type: 'cm.settings', patch: { tell: 3600 } }); await c.go(2 * H); ok(!(await c.news()).length, '... also when the time is changed');
  c.act(null, { type: 'cm.skip', i: 0 }); await c.go(0.9 * H); n = await c.news(); ok(!n.some((x) => /^\*/.test(x)), 'the next team has its own time', n); await c.go(0.2 * H); n = await c.news(); ok(n.some((x) => /^\*: ⏳ Team T2 has been up for pick 1\.02 since/.test(x)), 'the commissioner\'s own time for it: an hour', n);
  // a team's quiet hours are not the commissioner's; theirs hold it, and what is over by the morning isn't said
  await c.post('*', { quiet: { on: true, from: 22 * 60, to: 7 * 60, tz: 'America/New_York' } }); await c.go((24 - c.hour() + 22.5) * H, 6e5); await c.news(); c.pick('T2', 1); await c.go(4 * H, 6e5); n = await c.news(); ok(!n.some((x) => /^\*/.test(x)), 'nothing in the commissioner\'s night', n); await c.go(5 * H, 6e5); n = await c.news(); ok(is(n, [/^\*: ⏳ Team T3 has been up for pick 1\.03 since \w+ 10:30 PM EDT: pick for them, or skip$/]), 'when it ends: said', n);
  await c.go(15 * H, 6e5); c.pick('T3', 2); await c.go(3 * H, 6e5); c.pick('T4', 3); c.act(null, { type: 'cm.settings', patch: { tell: 172800 } }); await c.go(8 * H, 6e5); n = await c.news(); ok(!n.some((x) => /^\*/.test(x)), 'a team that picked in the night: nothing', n);
  // never; and a pick that was skipped before can't be skipped again
  c.act(null, { type: 'cm.settings', patch: { tell: 0 } }); ok(J(c.view('*').names) === '{}', 'never: no such choice'); await c.go(60 * H, 6e5); n = await c.news(); ok(!n.some((x) => /^\*/.test(x)), '... and no message', n);
  while (c.X().turn.i !== 0) c.act(null, { type: 'cm.pick', i: c.X().turn.i, pid: 'c:p' + (20 + c.X().turn.i) }); c.act(null, { type: 'cm.settings', patch: { tell: 3600 } }); await c.post('*', { quiet: { on: false } }); await c.news(); await c.go(1.1 * H); n = await c.news(); ok(n.some((x) => /^\*: ⏳ Team T1 has been up for pick 1\.01 since .*: pick for them, or give the pick up$/.test(x)), 'a pick open from earlier: skipping it again is no way out', n); await c.end();
}

// ------------------------------------------------------------------ the real server
function start(more) {
  out = ''; proc = cp.spawn(process.execPath, [SERVER, '--room', 'draft', '--port', String(PORT), '--dir', DIR, '--tick-ms', '100', '--push-hosts', '127.0.0.1:' + FP, '--vapid-subject', 'mailto:draft@example.test', '--site-url', 'https://site.example/dp', '--mail-gap-ms', '1200'].concat(more || []),
    { stdio: ['ignore', 'pipe', 'pipe'], env: Object.assign({}, process.env, { AUCTION_SMTP: 'smtp://localhost:' + MP, AUCTION_MAIL_FROM: 'draft@example.test' }) });
  proc.stdout.on('data', (d) => { out += d; }); proc.stderr.on('data', (d) => { out += d; });
  return (async () => { for (let i = 0; i < 100; i++) { try { if ((await fetch(URL0 + '/api/status')).ok) return; } catch (e) { /* not yet */ } await sleep(100); } throw new Error('the server did not start: ' + out); })();
}
const kill = (sig) => new Promise((r) => { if (!proc || proc.exitCode !== null || proc.signalCode) return r(); proc.once('exit', r); proc.kill(sig || 'SIGTERM'); });
async function call(method, p, tok, b) { const r = await fetch(URL0 + p, { method, headers: Object.assign({}, tok ? { Authorization: 'Bearer ' + tok } : {}, b ? { 'Content-Type': 'application/json' } : {}), body: b ? JSON.stringify(b) : undefined }); const j = await r.json().catch(() => ({})); j.http = r.status; return j; }
const act = (tok, a) => call('POST', '/api/act', tok, { a }), al = (tok, b) => call(b ? 'POST' : 'GET', '/api/alerts', tok, b);

async function serverPart() {
  DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-draft-alerts-')); await start(); await until(() => /SETUP KEY: (\S+)/.test(out)); const key = /SETUP KEY: (\S+)/.exec(out)[1]; ok(/notifications on/.test(out) && !/\bauction\b(?![-\/])/i.test(out.replace(/\/\S+/g, '')), 'the start says what is on, in the draft\'s words', out);
  const su = await call('POST', '/api/setup', null, { key, setup: DOC({}, 'wire') }), cm = su.token, tok = {}; for (const t of T) tok[t] = (await call('POST', '/api/login', null, { team: t, password: su.passwords[t] })).token;
  const get = (tk, q) => call('GET', '/api/alerts' + (q || ''), tk); ok((await get(null)).http === 401 && (await get(null, '?cm=1')).http === 401, 'alerts: not for a stranger');
  const seer = (await call('POST', '/api/watch', null, { key: (await call('POST', '/api/watch-link', cm, { on: true })).key })).token; ok(seer && (await get(seer)).http === 403 && (await get(seer, '?cm=1')).http === 403, '... nor for somebody who only watches');
  ok((await get(tok.T1, '?cm=1')).http === 403 && (await al(tok.T1, { cm: 1, email: 'x@example.test' })).http === 403 && (await al(tok.T1, { cm: 1, kinds: { idle: false } })).http === 403, 'the commissioner\'s own alerts: not for a team');
  let v = await al(tok.T1); ok(v.ok && v.web.avail && v.mail.avail && !v.web.on && v.names.turn && !v.names.bids, 'a team sees its choices', v); const d1 = PS.device('w1'), d2 = PS.device('w2'); let k = got.length;
  v = await al(tok.T1, { sub: { endpoint: 'https://evil.example/push/1', keys: d1.sub.keys } }); ok(v.http === 400, 'an address that is no push service is refused', v);
  await al(tok.T1, { sub: d1.sub, dev: 'Phone' }); await al(tok.T2, { sub: d2.sub }); await al(tok.T1, { test: 'web' }); ok(await until(() => PS.bodies('w1', k).length === 1) && /^🔔 Test: alerts for Team T1/.test(PS.bodies('w1', k)[0]), 'a test message', PS.bodies('w1', k));
  // email: an address, its code, and what comes
  v = await al(tok.T2, { email: 'two@example.test' }); ok(v.ok && v.mail.wait && !/two@/.test(JSON.stringify(v)), 'a code goes out, the address is masked', v); const m0 = MS.mails[MS.mails.length - 1], code = (/: (\d{6})/.exec(MS.text(m0)) || [])[1]; ok(m0.to === 'two@example.test' && /your code \d{6}$/.test(MS.subj(m0)) && /Your code for the draft's email alerts \(Team T2\)/.test(MS.text(m0)) && !/auction/i.test(MS.text(m0)), 'the email with the code speaks of the draft', MS.text(m0));
  ok((await al(tok.T2, { code: code === '000000' ? '111111' : '000000' })).http === 403, 'a wrong code'); v = await al(tok.T2, { code }); ok(v.ok && v.mail.ok, 'the right one', v);
  k = got.length; await act(cm, { type: 'cm.start' }); ok(await until(() => PS.bodies('w1', k).length === 1) && PS.bodies('w1', k)[0] === '🎯 Your turn: pick 1.01', 'on the clock: a notification', PS.bodies('w1', k)); ok(got.slice(k).every((x) => !x.why.length), 'signed and encrypted as browsers want it', got.slice(k).map((x) => x.why));
  k = got.length; const mk = MS.mails.length; await act(tok.T1, { type: 'pick', i: 0, pid: 'c:p0' }); ok(await until(() => PS.bodies('w2', k).length === 1), 'the next team'); ok(await until(() => MS.mails.length > mk, 4000), '... by email too'); const m1 = MS.mails[mk]; ok(m1 && /Team T2: Your turn: pick 1\.02$/.test(MS.subj(m1)) && /^The draft for Team T2:/.test(MS.text(m1)) && /https:\/\/site\.example\/dp\/#\/draft-room/.test(MS.text(m1)) && !/auction/i.test(MS.text(m1)), 'the email links to the draft room and says draft', m1 && MS.text(m1));
  // T2 is over before its email goes: none
  await act(tok.T2, { type: 'pick', i: 1, pid: 'c:p1' }); for (let i = 2; i < 6; i++) await act(tok[order[i].t], { type: 'pick', i, pid: 'c:p' + i }); await sleep(1500); const m2 = MS.mails.length; await act(tok.T1, { type: 'pick', i: 6, pid: 'c:p6' }); await act(tok.T2, { type: 'pick', i: 7, pid: 'c:p7' }); await sleep(1800); ok(MS.mails.length === m2, 'a turn that is over before its email goes: no email', MS.mails.slice(m2).map(MS.text));
  ok(/"kinds"/.test(fs.readFileSync(path.join(DIR, 'alerts.json'), 'utf8')) === false && !/two@example/.test(JSON.stringify(await call('GET', '/api/devices', cm))), 'the commissioner sees how many devices, never an address'); const dv = await call('GET', '/api/devices', cm); ok(dv.alerts.teams === 2 && dv.alerts.by.T1.web === 1 && dv.alerts.by.T2.mail === true, 'who gets alerts', dv.alerts);
  // a stop between a change and its message: the push service hangs, the server is killed; the next start sends it, once
  for (let i = 8; i < 11; i++) await act(tok[order[i].t], { type: 'pick', i, pid: 'c:p' + (i + 5) }); k = got.length; PS.mute = 1; await act(tok.T6, { type: 'pick', i: 11, pid: 'c:p30' }); await until(() => PS.mute > 1); await kill('SIGKILL'); PS.mute = 0; await start(); ok(await until(() => PS.bodies('w1', k).length === 1) && /^🎯 Your turn: pick 3\.01/.test(PS.bodies('w1', k)[0]), 'a message a crash cut off comes after the restart', PS.bodies('w1', k)); await sleep(500); await kill(); k = got.length; await start(); await sleep(800); ok(got.length === k, '... and not once more after the next one', PS.bodies('w1', k));
  // the commissioner's: signed in without a team, and as a team with the tools too. One browser has one push address for both
  const sync = async (f, ms) => until(f, ms || 4000), d9 = PS.device('w9'), d8 = PS.device('w8'); v = await get(cm); ok(v.ok && J(Object.keys(v.names)) === '["idle"]' && !v.web.on, 'the commissioner\'s one choice', v); await al(cm, { sub: d9.sub, dev: 'Desk' }); k = got.length; await al(cm, { test: 'web' }); ok(await sync(() => PS.bodies('w9', k).length === 1) && /^🔔 Test: alerts for the commissioner come/.test(PS.bodies('w9', k)[0]), 'a test message to them', PS.bodies('w9', k));
  await call('POST', '/api/elevate', tok.T5, { password: su.commishPassword }); await al(tok.T5, { quiet: { on: false, from: 1290, to: 420, tz: 'America/New_York' } }); await al(tok.T5, { sub: d8.sub }); v = await get(tok.T5, '?cm=1'); ok(v.ok && !v.web.on && v.web.also, 'a team with the tools: its own alerts are on, the commissioner\'s not yet', v); v = await al(tok.T5, { cm: 1, sub: d8.sub }); ok(v.ok && v.web.on && v.web.also && v.web.n === 2, 'both on one device', v); v = await get(tok.T5); ok(v.web.on && v.web.also && !v.names.idle, '... and its team\'s are still on', v);
  v = await al(cm, { email: 'boss@example.test' }); const mc = MS.mails[MS.mails.length - 1]; ok(/email alerts \(the commissioner\): \d{6}/.test(MS.text(mc)), 'the code for the commissioner\'s email', MS.text(mc)); v = await al(cm, { code: /: (\d{6})/.exec(MS.text(mc))[1] }); ok(v.ok && v.mail.ok, 'on', v);
  const dc = (await call('GET', '/api/devices', cm)).alerts; ok(dc.cm.web === 2 && dc.cm.mail === true && !dc.by['*'] && dc.teams === 3, 'counted by themselves, not as a team', dc);
  await al(tok.T5, { cm: 1, off: 'web' }); v = await get(tok.T5); ok(v.web.on && !v.web.also, 'off for the commissioner: the team\'s stay on', v); await al(tok.T5, { cm: 1, sub: d8.sub });
  // the turn's time is up (the server's own clock put on by a day: a stop, its file, a start; the outage itself doesn't count)
  await kill(); const SF = path.join(DIR, 'state.json'), old = JSON.parse(fs.readFileSync(SF, 'utf8')); const st = old.S || old; st.turn.at -= 25 * H; if (st.turn.from) st.turn.from -= 25 * H; fs.writeFileSync(SF, JSON.stringify(old)); k = got.length; const mb = MS.mails.length; await start();
  ok(await sync(() => PS.bodies('w9', k).length && PS.bodies('w8', k).length) && [PS.bodies('w9', k), PS.bodies('w8', k)].every((x) => x.length === 1 && /^⏳ Team T1 has been up for pick 3\.01 since \w{3} [^:]*:\d\d [AP]M E[DS]T: pick for them, or skip$/.test(x[0])), 'a day without a pick: the commissioner\'s devices hear it, once', [PS.bodies('w9', k), PS.bodies('w8', k)]); ok(await sync(() => MS.mails.slice(mb).some((x) => x.to === 'boss@example.test'), 5000), '... and the address');
  const m9 = MS.mails.slice(mb).find((x) => x.to === 'boss@example.test'); ok(m9 && /Commissioner: Team T1 has been up/.test(MS.subj(m9)) && /^For the commissioner:/.test(MS.text(m9)) && /because the commissioner turned on email alerts for this address in the draft room/.test(MS.text(m9)) && /with the 🔔 in the room\./.test(MS.text(m9)) && !/auction/i.test(MS.text(m9)), 'in words for the commissioner', m9 && MS.text(m9)); ok(!PS.bodies('w1', k).some((x) => /⏳/.test(x)), 'the team itself hears nothing of that');
  v = await call('POST', '/api/commish-password', tok.T5, { old: su.commishPassword, password: 'a-new-password' }); ok(v.ok && v.mailOff === true && !(await get(tok.T5, '?cm=1')).mail.ok, 'a new commissioner password: the address is forgotten', v); k = got.length; await al(tok.T5, { cm: 1, test: 'web' }); ok(await sync(() => PS.bodies('w8', k).length === 1) && (await get(tok.T5, '?cm=1')).web.n === 1, '... and the sign-ins it ended hear nothing');
  // signed out: nothing more goes there
  k = got.length; await call('POST', '/api/logout', tok.T2, {}); await act(tok.T1, { type: 'pick', i: 12, pid: 'c:p31' }); await sleep(700); ok(!PS.bodies('w2', k).length, 'a device that signed out hears nothing', PS.bodies('w2', k)); await kill();
  await start(['--no-alerts']); v = await al(tok.T1); ok(v.ok && !v.web.avail && !v.mail.avail, '--no-alerts: none'); await kill();
}
(async function main() {
  await PS.listen(); await MS.listen(); await clockPart(); await serverPart();
  console.log((fail ? '✗ ' + fail + ' failed, ' : '✓ all ') + pass + ' checks passed (draft alerts)');
})().catch((e) => { fail++; console.log('  ✗ stopped: ' + (e.stack || e) + '\n' + out.slice(-800)); }).finally(async () => { await kill('SIGKILL'); PS.close(); MS.close(); if (DIR) fs.rmSync(DIR, { recursive: true, force: true }); process.exit(fail ? 1 : 0); });
