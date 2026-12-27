#!/usr/bin/env node
/* The prospect draft as the league holds it: no time limit, 42 picks over about four days, on the real server (tools/auction-server/server.js --room
   draft) in a minute or two: the server runs on a clock this test moves (auction_fast_clock.js), with every timer at its normal setting
   but its own tick (every 20 seconds instead of 1).

   14 simulated managers over HTTP, each with hours they sleep, a phone that is away for hours, a while they take: eleven with notifications,
   five with email, one with neither; three have a queue that picks for them, one of those an empty one by the time it counts; one never
   answers; one takes its pick back; a trade in the middle. Beside it the second set of books (draft_books.js). Checked:
   - after every move the server's draft is the one in the books, and every phone that comes back after hours is brought up to date;
   - who hears what: every message due comes, to the right team, in the ten minutes it is due in, once, and nothing else comes. Nothing
     in a team's quiet hours; when they end what is still true, as one message;
   - the commissioner, with a notification, an email and a night of their own, hears of the team that never answers: once, when it has been
     up for 24 hours, the time the server was off left out;
   - emails: a turn that lasts is told once, reminded of once, never when it isn't true any more, ten minutes apart;
   - killed and back after 20 seconds; stopped for 40 minutes, a reminder due in between; a backup put back that is two picks old:
     nothing is said twice, a pick of before sent again doesn't come back, nobody who is signed in has to sign in again;
   - a backup for every change within 11 minutes; one from the middle works on another machine; the records rebuild the draft.
   Usage: node tools/test/check_draft_days.js [--seed 2] [-v]   (ports PORT to PORT+2, 8926 by default) */
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process'), os = require('os');
const A = require('../../assets/js/draft-core.js'), Books = require('./draft_books.js'), FK = require('./auction_test_fakes.js');
const SERVER = path.join(__dirname, '..', 'auction-server', 'server.js'), CLOCK = path.join(__dirname, 'auction_fast_clock.js'), argv = process.argv, seed = argv.indexOf('--seed') > 0 ? +argv[argv.indexOf('--seed') + 1] : 1, LOUD = argv.includes('-v');
const PORT = +process.env.PORT || 8926, URL0 = 'http://127.0.0.1:' + PORT, FP = PORT + 1, MP = PORT + 2, DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-draft-days-')), MIN = 6e4, H = 36e5, TICK = 20e3, STEP = 10 * MIN;
const realNow = Date.now.bind(Date), began = realNow(), J = JSON.stringify, wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0, proc = null, out = '', now = 0, phase = 0;
const ok = (c, m, x) => { if (c) pass++; else if (++fail <= 25) console.log('  ✗ ' + (now ? when(now) + ' ' : '') + m + (x === undefined ? '' : '  ' + J(x).slice(0, 500))); return !!c; };
const when = (ms) => new Date(ms).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
Date.now = () => now || realNow();   // (the stand-ins check each message's times: on the server's clock)
let rs = seed * 7919; const rnd = () => { rs = (rs + 0x6D2B79F5) | 0; let t = Math.imul(rs ^ (rs >>> 15), 1 | rs); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, between = (a, b) => a + rnd() * (b - a);

// ------------------------------------------------------------------ the server on the test's clock
const PS = FK.pushService(FP, 'mailto:draft@example.test'), MS = FK.mailServer(MP);
async function start(at) {
  now = phase = at; out = ''; proc = cp.spawn(process.execPath, ['-r', CLOCK, SERVER, '--room', 'draft', '--port', String(PORT), '--dir', DIR, '--tick-ms', String(TICK), '--push-hosts', '127.0.0.1:' + FP, '--vapid-subject', 'mailto:draft@example.test', '--site-url', 'https://site.example/dp'],
    { stdio: ['ignore', 'pipe', 'pipe', 'ipc'], env: Object.assign({}, process.env, { DP_TEST_CLOCK: String(at), AUCTION_SMTP: 'smtp://localhost:' + MP, AUCTION_MAIL_FROM: 'draft@example.test' }) });
  proc.stdout.on('data', (d) => { out += d; }); proc.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 400; i++) { try { if ((await fetch(URL0 + '/api/status')).ok) return; } catch (e) { /* not yet */ } if (proc.exitCode !== null) break; await wait(50); } throw new Error('the server did not start: ' + out);
}
const stop = (sig) => new Promise((r) => { proc.once('exit', r); proc.kill(sig); });
const tell = (m) => new Promise((r, j) => { const p = proc, off = () => j(new Error('the server stopped: ' + out.slice(-600))); p.once('exit', off); p.once('message', (x) => { p.off('exit', off); r(x); }); p.send(m); });
async function call(method, p, tok, b) { const r = await fetch(URL0 + p, { method, headers: Object.assign({}, tok ? { Authorization: 'Bearer ' + tok } : {}, b ? { 'Content-Type': 'application/json' } : {}), body: b ? J(b) : undefined }), j = await r.json().catch(() => ({})); j.http = r.status; return j; }

// ------------------------------------------------------------------ the league
const T = Array.from({ length: 14 }, (_, i) => 'T' + (i + 1)), nm = (i) => 'Prospect ' + String.fromCharCode(97 + Math.floor(i / 26)) + String.fromCharCode(97 + i % 26), pool = Array.from({ length: 160 }, (_, i) => ({ id: 'c:p' + i, n: nm(i), g: 'FFDG'[i % 4], rk: i + 1 }));
const order = [1, 2, 3].flatMap((r) => T.map((t) => ({ r, f: t, t: r === 2 && t === 'T3' ? 'T5' : r === 3 && t === 'T7' ? 'T1' : t }))), setup = { id: 'days', settings: { name: 'Prospect draft', year: 2027 }, teams: T.map((t) => ({ t, name: 'Team ' + t, abbr: t, color: '#2255aa' })), order, pool, held: {} };
const ZONES = ['America/New_York', 'America/Chicago', 'America/Vancouver'], P = {}; T.forEach((t, i) => { P[t] = { tz: ZONES[i % 3], up: 7 + i % 3, bed: 22 + i % 2, slow: [0.1, 1 + i % 4], phone: t !== 'T13' && t !== 'T11' && t !== 'T12', mail: /^T(2|5|11|12|14)$/.test(t), quiet: i % 4 !== 1, gone: t === 'T4' || t === 'T6' }; }); P['*'] = { tz: ZONES[0], phone: true, mail: true, quiet: true };   // (the commissioner)
const hm = {}; const hour = (t, at) => { const f = hm[P[t].tz] = hm[P[t].tz] || new Intl.DateTimeFormat('en-US', { timeZone: P[t].tz, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }), x = f.formatToParts(at), g = (k) => +x.find((y) => y.type === k).value; return g('hour') + g('minute') / 60; };
const awake = (t, at) => { const h = hour(t, at); return h >= P[t].up && h < P[t].bed; }, quiet = (t, at) => { if (!P[t].quiet) return false; const h = hour(t, at); return h >= 22 || h < 7; };

(async function main() {
  await PS.listen(); await MS.listen(); const t0 = Date.UTC(2027, 6, 8, 13); await start(t0);
  for (let i = 0; i < 200 && !/SETUP KEY: /.test(out); i++) await wait(30); const su = await call('POST', '/api/setup', null, { key: (/SETUP KEY: (\S+)/.exec(out) || [])[1], setup, commishPassword: 'commish-secret-1' }); ok(su.ok, 'set up', su.err);
  const cm = su.token, tok = {}; for (const t of T) tok[t] = (await call('POST', '/api/login', null, { team: t, password: su.passwords[t] })).token;
  for (const t of T) {
    if (P[t].phone) await call('POST', '/api/alerts', tok[t], { sub: PS.device(t).sub });
    if (P[t].mail) { await call('POST', '/api/alerts', tok[t], { email: t.toLowerCase() + '@example.com' }); const code = (/: (\d{6})/.exec(MS.text(MS.mails[MS.mails.length - 1])) || [])[1]; ok((await call('POST', '/api/alerts', tok[t], { code })).mail.ok, t + ' turns email on'); }
    if (P[t].quiet) await call('POST', '/api/alerts', tok[t], { quiet: { on: true, from: 22 * 60, to: 7 * 60, tz: P[t].tz } }); if (P[t].gone) await call('POST', '/api/alerts', tok[t], { kinds: { gone: true } });
  }
  await call('POST', '/api/alerts', cm, { sub: PS.device('*').sub }); await call('POST', '/api/alerts', cm, { email: 'boss@example.com' }); ok((await call('POST', '/api/alerts', cm, { code: (/: (\d{6})/.exec(MS.text(MS.mails[MS.mails.length - 1])) || [])[1] })).mail.ok, 'the commissioner turns email on'); await call('POST', '/api/alerts', cm, { quiet: { on: true, from: 22 * 60, to: 7 * 60, tz: P['*'].tz } });
  MS.mails.length = 0; PS.got.length = 0;

  // ---- the books, and what they say who has to hear
  let B = Books(setup, now), due = [], held = {}, turns = [], stillAt = null, moves = 0, refused = 0, again = 0, down = []; const kept = {}, changes = [], file = (n) => fs.readFileSync(path.join(DIR, n), 'utf8'), state = () => JSON.parse(file('state.json')), log = [];
  const L = (i) => B.lab(i), first = (t) => { const id = B.queues[t].list[0]; return id ? '\\. First in your queue: ' + B.list[id].n : ''; }, true_ = (y) => (y.k === 'turn' || y.k === 'still' || y.k === 'idle' ? !!B.up && B.up.i === y.i && B.up.t === (y.k === 'idle' ? y.who : y.t) : y.k === 'gone' ? B.places.some((x) => x.who === y.who) : y.k === 'skip' ? B.places[y.i].state === 'skipped' && B.places[y.i].owner === y.t : B.places[y.i].who === y.who);
  // y: { t, k: what kind, i: the place, re }. At night it waits; a newer one about the same pick takes its place
  function hears(y) { if (!P[y.t].phone) return; if (quiet(y.t, now)) { const h = held[y.t] = (held[y.t] || []).filter((z) => z.k === 'gone' || y.k === 'gone' || z.i !== y.i); h.push(y); } else due.push(Object.assign({ at: now }, y)); }
  // how long the team that is up may take before the commissioner hears of it (once for each time it came up); nobody hears twice
  const DAY = 24 * H, idle = {}, idleKey = () => B.up.i + ' ' + B.up.t + ' ' + B.up.came, since = (ms) => new Date(ms).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).replace(',', '');
  const words = (y) => (y.k === 'idle' ? '⏳ Team ' + y.who + ' has been up for pick ' + L(y.i).replace('.', '\\.') + ' since ' + y.from + ': pick for them, or (skip|give the pick up)$' : y.k === 'turn' ? '🎯 Your turn( again, the commissioner took back [^:]+)?: pick ' + L(y.i) + '( \\(skipped before, still yours\\))?(' + first(y.t) + ')$' : y.k === 'still' ? '🎯 Still your turn since [^:]+:\\d\\d [AP]M [A-Z]+: pick ' + L(y.i) + '( \\(skipped before, still yours\\))?(' + first(y.t) + ')$' : y.re);
  // after a change in the books: who came up (told, unless they did it themselves or their queue is about to pick), who has to hear something else
  let up = ''; function after(own, more) {
    const u = B.up, k = u ? u.i + ' ' + u.t + ' ' + u.since : ''; if (B.paused || k !== up) due.forEach((y) => { if ((y.k === 'still' || y.k === 'idle') && now - y.at < 2 * MIN) y.maybe = 1; });   // (picked in the very minute the reminder was due: either is right)
    if ((B.paused || k !== up) && turns.length && !turns[turns.length - 1].to) turns[turns.length - 1].to = now;
    if (B.paused) { up = ''; stillAt = null; } else if (k !== up) { up = k; stillAt = null; if (u) { turns.push({ t: u.t, i: u.i, from: now, quiet: own === u.t || B.queues[u.t].auto && B.queues[u.t].list.length > 0 }); if (!turns[turns.length - 1].quiet) hears({ t: u.t, k: 'turn', i: u.i }); stillAt = now + H; } }
    (more || []).forEach(hears); kept[state().v] = B.copy(); changes.push(now);
  }
  const whose = (id, by) => T.filter((t) => t !== by && P[t].gone && B.queues[t].list.indexOf(id) >= 0).map((t) => ({ t, k: 'gone', i: -1, who: id, re: '📋 ' + B.list[id].n + ', \\w+ in your queue, went to Team ' + by + ' at \\d\\.\\d\\d$' }));
  const same = (m) => { B.named(((state().u || []).slice(-1)[0] || {}).s); const d = B.differs(A, state()); ok(!d, m + ': ' + d); return !d; };
  function clockwork(k) {   // the server's own tick at k: a queue that picks
    const u = B.up, w = u && whose((B.queues[u.t].list || [])[0], u.t); if (!B.tick(k)) return; const keep = now; now = k; B.named((state().u.slice(-1)[0] || {}).s); after('', [{ t: u.t, k: 'made', i: u.i, who: B.places[u.i].who, re: '📋 Your queue picked for you at ' + L(u.i) + ': ' + B.list[B.places[u.i].who].n + '$' }].concat(w)); log.push(when(k) + ' ' + u.t + '\'s queue picks ' + L(u.i)); now = keep;
  }
  // the clock moves on, ten minutes at a time at most, and every message that came in them is held against what was due
  let got = 0; async function collect(from) {
    await tell({ settle: 1 }); const L0 = PS.got.slice(got); got = PS.got.length; const lines = [];
    L0.forEach((x) => { if (x.why.length) ok(false, 'a message the push service refuses', x.why); if (P[x.name].quiet && quiet(x.name, now) && quiet(x.name, from)) ok(false, x.name + ' is woken at night', x.msg.body); const b = x.msg.body.split('\n'); (/^Since 10:00 PM, \d+ alerts:$/.test(b[0]) ? b.slice(1) : b).forEach((l) => lines.push([x.name, l])); });
    lines.forEach((l) => { const i = due.findIndex((y) => y.t === l[0] && new RegExp('^' + words(y)).test(l[1])); if (i >= 0) { due.splice(i, 1); pass++; } else ok(false, l[0] + ' hears something nobody expected', l[1]); });
    due = due.filter((y) => { if (y.at > now - 2 * MIN || down.some((d) => d[0] <= y.at + MIN && d[1] >= y.at && now < d[1] + 3 * MIN)) return true; if (!y.maybe && /still|idle/.test(y.k) && !quiet(y.t, y.at) && quiet(y.t, y.at + MIN)) (held[y.t] = held[y.t] || []).push(y);   // (due in the last minute before the night: the server looks once a minute, so it waits for the morning)
      else if (!y.maybe) ok(false, y.t + ' should have heard: ' + words(y)); return false; });
  }
  async function to(at) {
    while (now < at) {
      const long = B.up && !B.paused && !idle[idleKey()] ? Math.max(now, now + DAY - B.waited(now)) : 0;
      const from = now, z = Math.min(at, now + STEP); await tell({ to: z }); for (let k = phase + (Math.floor((now - phase) / TICK) + 1) * TICK; k <= z; k += TICK) clockwork(k);
      if (stillAt && stillAt <= z && B.up) { const u = B.up, w = now; now = stillAt; stillAt = null; hears({ t: u.t, k: 'still', i: u.i }); now = w; }
      if (long && long <= z && B.up && !idle[idleKey()]) { idle[idleKey()] = 1; const w = now; now = long; hears({ t: '*', k: 'idle', i: B.up.i, who: B.up.t, from: since(B.up.came) }); now = w; }
      for (const t of T.concat('*')) if (held[t] && !quiet(t, z)) { now = z; held[t].filter(true_).forEach((y) => due.push(Object.assign({}, y, { at: z }))); delete held[t]; }
      now = z; await collect(from);
    }
  }
  async function act(t, a, mid) {
    const by = t ? { t, c: 0 } : { t: null, c: 1 }, tk = t ? tok[t] : cm; B.tick(now); const w = B.move(now, by, JSON.parse(J(a))), r = await call('POST', '/api/act', tk, { a, mid }); moves++; ok(!!r.ok === !!w.ok, (t || 'the commissioner') + ' ' + J(a) + ': the server says ' + (r.ok ? 'yes' : r.err) + ', the books ' + (w.ok ? 'yes' : w.why)); if (!r.ok) refused++;
    if (mid && rnd() < 0.15) { const z = await call('POST', '/api/act', tk, { a, mid }); again++; ok(z.ok === r.ok && z.v === r.v, 'the same move sent again (its answer was lost) counts once', z.err); } return r;
  }
  // a manager opens the room: a phone that was away is brought up to date, whatever it missed
  const page = {}; async function look(t) {
    const g = page[t] = page[t] || { log: [], seq: 0, tag: '' }; for (let k = 0; k < 9; k++) { const j = await call('POST', '/api/since', tok[t], { tag: g.tag, seq: g.seq }); if (!ok(j.ok, t + ' is still signed in', j.err)) return null; if (j.same) break; if (j.view.rid !== g.rid) { g.rid = j.view.rid; if (g.seq) { g.log = []; g.seq = 0; continue; } } g.tag = j.view.tag; g.v = j.view; j.log.forEach((e) => { if (e.s > g.seq) { g.log.push(e); A.markUndone(g.log, e); g.seq = e.s; } }); if (!j.more) break; }
    const S = state(); ok(J(g.v.order) === J(S.order) && J(g.log.map((e) => [e.s, e.u || 0])) === J(S.log.map((e) => [e.s, e.u || 0])), t + ' opens the room and has the board and the whole history', [g.log.length, S.log.length]); const mine = A.mine(S, t), nx = mine.next[0]; if (S.status === 'live' && nx !== undefined) ok(A.until(g.v, nx) === B.before(nx), t + ' sees how many picks until it is up'); return g.v;
  }

  // ---- before the start: three queues
  const free = (n) => B.left()[Math.floor(rnd() * n)], q = async (t, L0) => { for (const id of L0) { await act(t, { type: 'queue', op: 'add', pid: id }); } };
  await q('T3', [40, 41, 42, 43, 44].map((i) => 'c:p' + i)); await act('T3', { type: 'queue', op: 'on', on: 1 }); await q('T12', ['c:p1']); await act('T12', { type: 'queue', op: 'on', on: 1 }); await q('T8', ['c:p50', 'c:p51', 'c:p52']); await act('T8', { type: 'queue', op: 'on', on: 1 }); await q('T4', ['c:p0', 'c:p5', 'c:p40']); await q('T6', ['c:p1', 'c:p9', 'c:p41']); await q('T10', ['c:p60', 'c:p61']);
  await to(now + 2 * H); ok(!PS.got.length && !MS.mails.length, 'nobody hears anything before the start'); await act(null, { type: 'cm.start' }); after(''); await collect(now); same('the start');

  // ---- four days
  const plan = {}, mark = {}; let picks = 0, visits = 0, did = {}, guard = 0, lost = null; const taken = (i) => B.places[i].who, say = (x) => { log.push(when(now) + ' ' + x); if (LOUD) console.log(log[log.length - 1]); };
  const nextVisit = (t) => { let at = now + between(P[t].slow[0], P[t].slow[1]) * H; while (!awake(t, at)) at += 15 * MIN; return at; };
  while (B.phase !== 'over' && fail < 25 && guard++ < 2500) {
    await to(now + (B.up && !B.paused ? Math.min(STEP, Math.max(MIN, Math.ceil(((plan[up] || now + STEP) - now) / MIN) * MIN)) : STEP)); const made = B.places.filter((x) => x.state === 'made').length, u = B.up;
    // the server: killed on the second day; stopped for 40 minutes on the third, a reminder due meanwhile
    if (!did.crash && made >= 10) { did.crash = 1; const v = state().v; await stop('SIGKILL'); down.push([now, now + 20e3]); await start(now + 20e3); ok(state().v === v, 'killed, back after 20 seconds: nothing lost'); same('after the crash'); say('the server was killed'); }
    if (!did.off && made >= 20 && u && !B.paused && stillAt && stillAt - now < 25 * MIN && stillAt - now > 5 * MIN) { did.off = 1; const w = now; await stop('SIGTERM'); down.push([now, now + 40 * MIN]); await start(now + 40 * MIN); B.move(now, { c: 1 }, { type: 'cm.away', auto: 1, from: w }); same('off for 40 minutes'); ok(!!state().away && !state().paused, 'nobody lost a turn, and the room says it was away'); say('the server was off for 40 minutes, a reminder due meanwhile'); if (stillAt <= now) { const y = B.up; stillAt = null; hears({ t: y.t, k: 'still', i: y.i }); } }
    // the commissioner: a trade, a backup put back, the team that never answers
    if (!did.trade && made >= 16 && u && !B.paused && u.i + 6 < 28) { did.trade = 1; const i = u.i + 5, a = B.places[i].owner, z = T.find((t) => t !== a && t !== u.t); ok((await act(null, { type: 'cm.trade', picks: [[u.i, u.t, z], [i, a, u.t]] })).ok, 'a trade'); after(''); same('a trade'); say('a trade of the pick on the clock'); continue; }
    if (!did.restore && made >= 26 && lost && lost.length >= 2 && u && !quiet(u.t, now)) {
      did.restore = 1; const want = lost[lost.length - 2].v, F = (await call('GET', '/api/backups', cm)).backups.map((x) => x.file).filter((f) => +/-v(\d+)/.exec(f)[1] <= want).sort((a, b) => +/-v(\d+)/.exec(b)[1] - +/-v(\d+)/.exec(a)[1]), v = +/-v(\d+)/.exec(F[0])[1]; ok(kept[v], 'the backup is one of a draft these books know', F[0]);
      ok((await call('POST', '/api/restore', cm, { file: F[0] })).ok, 'a backup put back'); B = kept[v].copy(); if (!B.paused) B.move(now, { c: 1 }, { type: 'cm.pause', auto: 1 }); after(''); same('after the restore'); say('a backup put back: ' + B.places.filter((x) => x.state === 'made').length + ' picks instead of ' + made);
      const x = lost[lost.length - 1], z = await call('POST', '/api/act', tok[x.t], { a: x.a, mid: x.mid }); ok(!z.ok && /put the draft back to a moment before/.test(z.err), 'a pick the restore took back doesn\'t come back when the phone sends it again', z.err); await to(now + 3 * H); ok((await act(null, { type: 'cm.resume' })).ok, 'on again'); B.up.since = now; after(''); same('on again'); continue;
    }
    if (!u || B.paused) continue; const t = u.t, x = B.places[u.i], how = up;
    if (t === 'T9') {   // never answers. The commissioner waits a while, skips; at the end only its picks are left: one is entered, two are given up
      const patience = [27, 6, 3][x.round - 1] * H; if (!awake('T1', now) || now - u.since < (x.state === 'skipped' ? 2 * H : patience)) continue;
      if (x.state === 'open') { ok((await act(null, { type: 'cm.skip', i: u.i })).ok, 'the commissioner skips the team that never answers'); after('', [{ t, k: 'skip', i: u.i, re: '⏭️ The commissioner skipped you at ' + L(u.i) + '\\. The pick is still yours: make it whenever you like$' }]); say('T9 is skipped at ' + L(u.i)); }
      else if (x.round === 1) { const id = free(5), w = whose(id, t); await act(null, { type: 'cm.pick', i: u.i, pid: id }); after('', w.concat([{ t, k: 'made', i: u.i, who: id, re: '✍️ The commissioner entered your pick ' + L(u.i) + ': ' + B.list[id].n + '$' }])); say('the commissioner enters ' + L(u.i) + ' for T9'); } else { await act(null, { type: 'cm.gone', i: u.i }); after(''); say(L(u.i) + ' is given up'); } same('T9'); continue;
    }
    if (!plan[how]) { plan[how] = nextVisit(t); continue; } if (now < plan[how] || !awake(t, now)) continue;
    // it comes, looks, tries something it can't now and then, and picks
    visits++; await look(t); if (rnd() < 0.2) await act(T[(T.indexOf(t) + 3) % 14], { type: 'pick', i: u.i, pid: free(9) }); if (rnd() < 0.15) await act(t, { type: 'pick', i: u.i, pid: B.places.find((y) => y.who) ? B.places.find((y) => y.who).who : 'zz' });
    const id = B.queues[t].list[0] || (u.i === 0 ? 'c:p0' : u.i === 1 ? 'c:p1' : free(6)), mid = 'pick-' + seed + '-' + guard, a = { type: 'pick', i: u.i, pid: id }, w = whose(id, t), v = state().v; if (!(await act(t, a, mid)).ok) { ok(false, t + ' can\'t pick'); break; } after('', w); picks++; (lost = lost || []).push({ t, a, mid, v }); same(t + ' picks'); say(t + ' picks ' + L(u.i));
    if (t === 'T5' && !did.back) { did.back = 1; await to(now + MIN); const s = state().u.slice(-1)[0].s; ok((await act(t, { type: 'undo', s })).ok, 'T5 takes its pick back a minute later'); after(t); same('taken back'); say('T5 takes it back'); await to(now + 5 * MIN); const id2 = free(6), w2 = whose(id2, t); await act(t, { type: 'pick', i: u.i, pid: id2 }); after('', w2); same('and picks again'); }
    if (t === 'T3' && x.round > 1 || made === 30) await act('T8', { type: 'queue', op: 'on', on: 0 });
    // the others look in on the way: "how long until I'm up?"
    for (const o of T) if (o !== 'T9' && awake(o, now) && rnd() < 0.15) { visits++; await look(o); }
  }
  ok(B.phase === 'over' && did.crash && did.off && did.trade && did.restore && did.back, 'the draft comes to its end, with everything on the way', [B.phase, did, B.up, guard]); const end = now, days = (end - t0) / 864e5; ok(days > 2.5 && days < 8, 'in ' + days.toFixed(1) + ' days'); await to(now + 12 * H);
  due = due.filter((y) => !y.maybe); ok(!due.length && !Object.keys(held).length, 'everybody who had to hear something did', due); for (const t of T) if (t !== 'T9') await look(t);

  // ---- emails: said while it was true, once each, ten minutes apart, never at night; a turn that lasted is in one
  const mails = {}; MS.mails.forEach((m) => { const t = m.to.split('@')[0].toUpperCase(); (mails[t] = mails[t] || []).push({ at: Date.parse((/^Date: (.*)$/m.exec(m.data) || [])[1]), x: MS.text(m) }); }); let nm2 = 0;
  T.filter((t) => P[t].mail).forEach((t) => {
    const M = mails[t] || [], own = turns.filter((y) => y.t === t); M.forEach((m, k) => {
      nm2++; if (k) ok(m.at - M[k - 1].at >= 10 * MIN - 1000, t + ': two emails ' + Math.round((m.at - M[k - 1].at) / MIN) + ' minutes apart'); ok(!P[t].quiet || !quiet(t, m.at), t + ' gets an email at night, ' + when(m.at)); ok(/^The draft for Team/.test(m.x) && !/auction/i.test(m.x), 'an email in the draft\'s words', m.x);
      m.x.split('\n').forEach((l) => { const y = /^🎯 (Still your|Your) turn[^:]*(?::\d\d [AP]M \w+)?: pick (\d\.\d\d)/.exec(l); if (y) ok(own.some((z) => L(z.i) === y[2] && z.from <= m.at + 1000 && (!z.to || z.to >= m.at - MIN)), t + ' is emailed "' + l + '" at ' + when(m.at) + ', and it wasn\'t true'); });
    });
    own.forEach((z) => {
      const to_ = z.to || end, R = M.filter((m) => m.at >= z.from && m.at <= to_ + MIN && m.x.indexOf('pick ' + L(z.i)) >= 0), n1 = R.filter((m) => /🎯 Your turn/.test(m.x)).length, n2 = R.filter((m) => /🎯 Still your turn/.test(m.x)).length; ok(n1 <= 1 && n2 <= 1, t + ' is emailed about ' + L(z.i) + ' ' + n1 + ' and ' + n2 + ' times');
      let day = 0; for (let k = z.from; k < to_; k += MIN) if (!quiet(t, k) && !down.some((d) => d[0] <= k && d[1] >= k)) day++; if (!z.quiet && day > 13) ok(n1 + n2 >= 1, t + ' was up at ' + L(z.i) + ' for ' + day + ' minutes of the day and got no email'); if (!z.quiet && day > 90) ok(n2 === 1, t + ' was up for ' + day + ' minutes at ' + L(z.i) + ' and wasn\'t reminded by email', [when(z.from), when(to_), M.map((m) => when(m.at) + ' ' + m.x.split('\n')[2])]);
    });
  }); ok(nm2 >= 8, nm2 + ' emails'); ok(!Object.keys(mails).some((t) => t !== 'BOSS' && !P[t].mail), 'nobody else gets any');
  const bm = mails.BOSS || [], bn = PS.got.filter((x) => x.name === '*'); ok(Object.keys(idle).length >= 1 && Object.keys(idle).every((k) => / T9 /.test(k)) && bn.length === Object.keys(idle).length, 'the commissioner heard of T9 ' + bn.length + ' times, of nobody else', [idle, bn.map((x) => x.msg.body)]); ok(bm.length === bn.length && bm.every((m) => !quiet('*', m.at) && /^For the commissioner:\n\n⏳ Team T9 has been up/.test(m.x)), '... by email too, by day', bm);

  // ---- backups, another machine, the records
  const bdir = path.join(DIR, 'backups'), tm = (f) => Date.parse(f.replace(/^draft-(\d{4}-\d\d-\d\d)T(\d\d)-(\d\d)-(\d\d)-(\d{3})Z.*$/, '$1T$2:$3:$4.$5Z')), files = fs.readdirSync(bdir).filter((f) => !/-copy\.json$/.test(f)).sort(), at = files.map(tm); let late = 0; changes.forEach((c) => { if (!at.some((x) => x >= c - 1 && x <= c + 11 * MIN) && !down.some((d) => d[0] <= c + 11 * MIN && d[1] >= c)) late++; }); ok(!late, late + ' changes with no backup within 11 minutes');
  const S = state(); ok(!A.audit(S).length, 'it adds up', A.audit(S)); const csv = await (await fetch(URL0 + '/api/results.csv', { headers: { Authorization: 'Bearer ' + tok.T1 } })).text(), rows = csv.trim().split('\n').slice(1); ok(rows.length === 42 && rows.every((r, i) => { const y = B.places[i], c = r.split(','); return c[0] === L(i) && c[3] === 'Team ' + y.owner && c[5] === (y.who ? B.list[y.who].n : ''); }), 'the results file is what the books say, all 42 rows'); await stop('SIGTERM');
  const cli = (dir, ...a) => cp.spawnSync(process.execPath, ['-r', CLOCK, SERVER, '--room', 'draft', '--dir', dir].concat(a), { env: Object.assign({}, process.env, { DP_TEST_CLOCK: String(now) }), encoding: 'utf8' }), ver = cli(DIR, '--verify'); ok(ver.status === 0, 'the records rebuild the draft', ver.stdout + ver.stderr);
  const D2 = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-draft-days-')), mid = files[files.length >> 1]; fs.writeFileSync(path.join(D2, 'TEST-CLOCK'), ''); fs.mkdirSync(path.join(D2, 'backups')); fs.copyFileSync(path.join(bdir, mid), path.join(D2, 'backups', mid)); const rst = cli(D2, '--restore', mid), S2 = JSON.parse(fs.readFileSync(path.join(D2, 'state.json'), 'utf8')); ok(rst.status === 0 && S2.paused && S2.order.filter((x) => x.p).length > 3 && cli(D2, '--verify').status === 0, 'a backup from the middle put back on another machine: paused, ' + S2.order.filter((x) => x.p).length + ' picks', rst.stderr);
  ok(!/\b(Error|error|failed)\b/.test(out), 'nothing went wrong in the server\'s own log', out.slice(-300)); fs.rmSync(D2, { recursive: true, force: true });
  if (LOUD || fail) console.log(log.slice(LOUD ? 0 : -14).map((x) => '    ' + x).join('\n'));
  console.log((fail ? '✗ ' + fail + ' failed, ' : '✓ all ') + pass + ' checks passed (a draft over days: ' + days.toFixed(1) + ' days, ' + picks + ' picks by hand, ' + visits + ' visits, ' + moves + ' moves, ' + refused + ' refused, ' + again + ' sent twice, ' + PS.got.length + ' notifications, ' + MS.mails.length + ' emails, ' + files.length + ' backups; ' + Math.round((realNow() - began) / 1000) + ' s)');
})().catch((e) => { fail++; console.log('  ✗ stopped: ' + (e.stack || e) + '\n' + out.slice(-800)); }).finally(() => { if (proc && proc.exitCode === null) proc.kill('SIGKILL'); PS.close(); MS.close(); fs.rmSync(DIR, { recursive: true, force: true }); process.exit(fail ? 1 : 0); });
