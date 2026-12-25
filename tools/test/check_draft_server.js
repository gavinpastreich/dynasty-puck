#!/usr/bin/env node
/* Checks the draft room's server (tools/auction-server/server.js --room draft) end to end, with 14 teams signed in at once:
   setup, sign-in, whole draft with picks at the same moment (one counts), another team's pick refused, nobody sent another
   team's queue, everybody told within a second, a hard crash in the middle and a restart (nothing lost, everybody still
   signed in, the records rebuild the draft), a backup put back, the files, and that a folder of one room is never opened as
   the other's. The rules themselves: check_draft_core.js. Usage: node tools/test/check_draft_server.js */
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process'), os = require('os');
const A = require(path.join(__dirname, '..', '..', 'assets', 'js', 'draft-core.js'));
const SERVER = path.join(__dirname, '..', 'auction-server', 'server.js'), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-draft-'));
const PORT = +process.env.PORT || 8940 + Math.floor(Math.random() * 50), URL0 = 'http://127.0.0.1:' + PORT;
let pass = 0, fail = 0, proc = null, out = '';
const ok = (c, m, more) => { if (c) pass++; else { fail++; console.log('  ✗ ' + m + (more === undefined ? '' : '  ' + JSON.stringify(more).slice(0, 300))); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms) => { for (let t = Date.now() + (ms || 5000); Date.now() < t;) { if (f()) return true; await sleep(20); } return false; };
async function start(extra) {
  out = ''; proc = cp.spawn(process.execPath, [SERVER, '--room', 'draft', '--port', String(PORT), '--dir', DIR, '--tick-ms', '200', '--down-pause-secs', '5'].concat(extra || []), { stdio: ['ignore', 'pipe', 'pipe'] });
  proc.stdout.on('data', (d) => { out += d; }); proc.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(URL0 + '/api/status')).ok) return; } catch (e) { /* not yet */ } await sleep(100); } throw new Error('the server did not start: ' + out);
}
const kill = (sig) => new Promise((r) => { if (!proc || proc.exitCode !== null || proc.signalCode) return r(); proc.once('exit', r); proc.kill(sig || 'SIGTERM'); });
const once = (args) => { const r = cp.spawnSync(process.execPath, [SERVER].concat(args), { encoding: 'utf8', timeout: 30000 }); return { code: r.status, out: r.stdout + r.stderr }; };
async function call(method, p, tok, b) {
  const r = await fetch(URL0 + p, { method, headers: Object.assign({}, tok ? { Authorization: 'Bearer ' + tok } : {}, b ? { 'Content-Type': 'application/json' } : {}), body: b ? JSON.stringify(b) : undefined }), txt = await r.text();
  let j; try { j = JSON.parse(txt); } catch (e) { j = { raw: txt }; } j.http = r.status; return j;
}
const act = (tok, a, mid) => call('POST', '/api/act', tok, { a, mid });
function stream(tok) {
  const st = { last: null, all: '', n: 0, ctl: new AbortController() };
  (async () => {
    const t = await call('POST', '/api/ticket', tok); if (!t.ok) return;
    try {
      const rd = (await fetch(URL0 + '/api/events?ticket=' + t.ticket, { signal: st.ctl.signal })).body.getReader(), dec = new TextDecoder(); let buf = '';
      for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i; while ((i = buf.indexOf('\n\n')) >= 0) { const c = buf.slice(0, i), d = /^data: (.*)$/m.exec(c); buf = buf.slice(i + 2); if (/^event: s/m.test(c) && d) { st.all += d[1]; st.last = JSON.parse(d[1]).view; st.at = Date.now(); st.n++; } } }
    } catch (e) { /* closed */ }
  })();
  return st;
}
const T = Array.from({ length: 14 }, (_, i) => 'T' + (i + 1)), order = [1, 2, 3].flatMap((r) => T.map((t) => ({ r, f: t, t: r === 2 && t === 'T3' ? 'T5' : t })));
const pool = Array.from({ length: 120 }, (_, i) => ({ id: 'c:p' + i, n: 'Prospect ' + String.fromCharCode(97 + Math.floor(i / 26)) + String.fromCharCode(97 + i % 26), g: 'FFDG'[i % 4], rk: i + 1, club: 'TOR' }));
const DOC = (set) => ({ id: 'd-test', settings: Object.assign({ name: 'Try-out draft', year: 2027 }, set), teams: T.map((t) => ({ t, name: 'Team ' + t, abbr: t, color: '#2255aa' })), order, pool, held: {} });

(async function main() {
  await start(); await until(() => /SETUP KEY: (\S+)/.test(out)); const key = (/SETUP KEY: (\S+)/.exec(out) || [])[1];
  ok(!!key, 'the setup key is printed at the first start'); ok(/draft server/.test(out) && !/\bauction\b(?![-\/])/i.test(out.replace(/\/\S+/g, '')), 'its own lines say draft', out);
  let h = await call('GET', '/api/hello'); ok(h.ok && h.server === 'dynasty-puck-draft' && !h.setup, 'hello: a draft server, nothing set up'); const no = await call('GET', '/api/me', 'x'.repeat(43)); ok(no.http === 409 && /No draft/.test(no.err), 'its sentences say draft', no);
  const bad = await call('POST', '/api/setup', null, { key, setup: Object.assign(DOC(), { order: [] }) }); ok(bad.http === 400 && /order/.test(bad.err), 'a setup without an order is refused', bad);
  const su = await call('POST', '/api/setup', null, { key, setup: DOC(), commishPassword: 'commish-pass-1' }); ok(su.ok && Object.keys(su.passwords).length === 14, 'set up, a password for each team', su.err); const cm = su.token, tok = {};
  for (const t of T) { const r = await call('POST', '/api/login', null, { team: t, password: su.passwords[t] }); ok(r.ok && r.me.t === t, t + ' signs in', r); tok[t] = r.token; }
  ok((await call('POST', '/api/login', null, { team: 'T1', password: 'nope' })).http === 403, 'a wrong password is refused'); ok((await call('GET', '/api/state', null)).http === 401 && (await act(null, { type: 'pick', i: 0, pid: 'c:p0' })).http === 401, 'nothing without a sign-in');
  const P = await call('GET', '/api/pool', tok.T1); ok(P.ok && Object.keys(P.pool).length === 120, 'the players'); const st = {}; T.forEach((t) => { st[t] = stream(tok[t]); }); ok(await until(() => T.every((t) => st[t].last)), 'every room has the live stream');
  ok((await act(tok.T1, { type: 'cm.start' })).http !== 200, 'a team can\'t start it'); ok((await act(cm, { type: 'cm.start' })).ok, 'the commissioner starts it');
  // picks
  let r = await act(tok.T2, { type: 'pick', i: 0, pid: 'c:p0' }); ok(!r.ok && /belongs to Team T1/.test(r.err), 'another team\'s pick is refused', r); r = await act(tok.T2, { type: 'pick', i: 1, pid: 'c:p0' }); ok(!r.ok && /isn't your turn/.test(r.err), 'and one too early', r); r = await act(tok.T2, { type: 'cm.pick', i: 0, pid: 'c:p0' }); ok(!r.ok && /commissioner/.test(r.err), 'and one as the commissioner', r);
  await act(tok.T9, { type: 'queue', op: 'add', pid: 'c:p77' }); const t0 = Date.now(); r = await act(tok.T1, { type: 'pick', i: 0, pid: 'c:p0' }, 'move-one-0001'); ok(r.ok, 'the team on the clock picks', r); ok(await until(() => T.every((t) => st[t].last.order[0].p === 'c:p0'), 1500), 'every room sees it within a second and a half', Date.now() - t0); r = await act(tok.T1, { type: 'pick', i: 0, pid: 'c:p0' }, 'move-one-0001'); ok(r.ok, 'the same move sent again (its answer was lost) still counts once', r);
  const two = await Promise.all([act(tok.T2, { type: 'pick', i: 1, pid: 'c:p5' }), act(cm, { type: 'cm.pick', i: 1, pid: 'c:p6' }), act(tok.T2, { type: 'pick', i: 1, pid: 'c:p7' })]); ok(two.filter((x) => x.ok).length === 1 && two.filter((x) => /is in already/.test(x.err || '')).length === 2, 'three at the same moment: one counts, the others are told who went', two.map((x) => x.err || 'ok'));
  // private queues
  const n9 = st.T4.n; await act(tok.T9, { type: 'queue', op: 'add', pid: 'c:p78' }); await until(() => st.T9.last.my.l.length === 2); ok(st.T9.last.my.l.join() === 'c:p77,c:p78', 'its own queue comes to its rooms'); await sleep(300); ok(st.T4.n === n9 && T.every((t) => t === 'T9' || !/c:p77/.test(st[t].all)), 'no other room is told a thing'); const ex = await call('GET', '/api/export', cm); ok(ex.order && !JSON.stringify(ex).includes('"c:p77"]') && ex.nq === undefined, 'nor is it in the commissioner\'s file');
  for (let i = 2; i < 20; i++) { const t = order[i].t; r = await act(tok[t], { type: 'pick', i, pid: 'c:p' + (20 + i) }); if (!r.ok) ok(false, 'pick ' + i, r); }
  ok((await act(tok.T7, { type: 'pick', i: 20, name: 'Somebody New', g: 'G' })).ok, 'a player typed in'); ok((await call('GET', '/api/pool', tok.T1)).pool['x:somebodynew'], 'is on everybody\'s list');
  // a crash in the middle
  const before = (await call('GET', '/api/state', tok.T9)).view, tag = (x) => JSON.stringify([x.v, x.order, x.my, x.turn]); await kill('SIGKILL'); await start(); const after = (await call('GET', '/api/state', tok.T9)).view; ok(after && tag(after) === tag(before), 'after a crash: every pick, the queue and the turn are there, everybody still signed in');
  r = await act(tok.T1, { type: 'pick', i: 0, pid: 'c:p0' }, 'move-one-0001'); ok(r.ok && (await call('GET', '/api/state', tok.T1)).view.v === after.v, 'a move from before the crash sent again counts once');
  await kill(); r = once(['--room', 'draft', '--dir', DIR, '--verify']); ok(r.code === 0 && /rebuilds state.json exactly/.test(r.out), 'the records rebuild the draft', r); r = once(['--dir', DIR, '--port', String(PORT)]); ok(r.code === 2 && /folder of the draft room/.test(r.out), 'the auction\'s server doesn\'t open a draft\'s folder', r);
  const AU = path.join(DIR, 'other'); fs.mkdirSync(AU); fs.writeFileSync(path.join(AU, 'state.json'), JSON.stringify({ settings: {}, teams: [], lots: [], log: [], v: 1 })); r = once(['--room', 'draft', '--dir', AU, '--port', String(PORT)]); ok(r.code === 2 && /other room/.test(r.out) && fs.readFileSync(path.join(AU, 'state.json'), 'utf8').length > 10, 'nor the other way round', r);
  await start(); T.forEach((t) => { st[t].ctl.abort(); st[t] = stream(tok[t]); }); await until(() => T.every((t) => st[t].last)); ok(!st.T1.last.paused, 'away without a clock: nothing to pause');
  // a backup put back
  const bk = await call('POST', '/api/backup-now', cm); ok(/^draft-/.test(bk.file || ''), 'a backup', bk); await act(tok.T8, { type: 'pick', i: 21, pid: 'c:p60' }); await act(tok.T9, { type: 'skip', i: 22 }); r = await call('POST', '/api/restore', cm, { file: bk.file }); ok(r.ok && await until(() => st.T3.last.paused && !st.T3.last.order[21].p), 'a backup put back: the picks since are gone, the draft is paused', r); ok(/Restored from a backup/.test(st.T3.last.paused.why), 'and says why');
  r = await act(tok.T8, { type: 'pick', i: 21, pid: 'c:p60' }); ok(!r.ok && /paused/.test(r.err), 'no picks in a pause'); await act(cm, { type: 'cm.resume' });
  // to the end, one skipped team picking last
  await act(cm, { type: 'cm.skip', i: 21 }); for (let i = 22; i < 42; i++) { r = await act(tok[order[i].t], { type: 'pick', i, pid: 'c:p' + (30 + i) }); if (!r.ok) ok(false, 'pick ' + i, r); }
  r = await act(tok.T8, { type: 'pick', i: 21, pid: 'c:p100' }); ok(r.ok && await until(() => T.every((t) => st[t].last.status === 'done')), 'the skipped team picks last, and the draft is over', r); const csv = await call('GET', '/api/results.csv', tok.T2); ok(csv.raw && csv.raw.split('\n').length === 44 && /2\.03,17,2,Team T5,Team T3,/.test(csv.raw), 'the results as a file, a traded pick with its first team', (csv.raw || '').slice(0, 200)); ok((await call('GET', '/api/history.csv', tok.T2)).raw.includes('Somebody New'), 'the history as a file');
  // with a clock: the server's own, and a longer stop gives the time back
  r = await call('POST', '/api/setup', cm, { key: (await (async () => { await kill(); await start(['--new-setup-key']); await until(() => /NEW SETUP KEY.*?: (\S+)/.test(out)); return /NEW SETUP KEY.*?: (\S+)/.exec(out)[1]; })()), setup: DOC({ clock: 10, onTime: 'skip', test: true, bots: true, botSecs: 1 }), confirm: 'START OVER' }); ok(r.ok && r.test, 'set up again as a test with a clock and the computer', r);
  const c2 = r.token, t1 = (await call('POST', '/api/login', null, { team: 'T1', password: r.passwords.T1 })).token, s1 = stream(t1); await until(() => s1.last); await act(c2, { type: 'cm.start' }); ok(await until(() => s1.last.order[0].x === 1, 13000), 'the time runs out: Team T1 is skipped by the server'); ok(await until(() => s1.last.order.slice(1, 6).every((x) => x.p), 15000), 'and the computer picks for the teams nobody plays'); ok(!s1.last.order[0].p, 'but not for the team somebody plays');
  await kill('SIGKILL'); await sleep(6500); await start(); const v = (await call('GET', '/api/state', t1)).view; ok(v && v.paused && /The draft server was down for/.test(v.paused.why), 'down for a while with a clock running: paused, and it says so', v && v.paused);
  r = await call('POST', '/api/test-reset', c2); ok(r.ok && (await call('GET', '/api/state', t1)).view.status === 'setup', 'a test is started over', r); await kill(); r = once(['--room', 'draft', '--dir', DIR, '--verify']); ok(r.code === 0, 'and its records are right', r);
  console.log((fail ? '✗ ' + fail + ' failed, ' : '✓ all ') + pass + ' checks passed (draft server)');
})().catch((e) => { fail++; console.log('  ✗ stopped: ' + (e.stack || e) + '\n' + out.slice(-800)); }).finally(async () => { await kill('SIGKILL'); fs.rmSync(DIR, { recursive: true, force: true }); process.exit(fail ? 1 : 0); });
