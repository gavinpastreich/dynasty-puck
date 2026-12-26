#!/usr/bin/env node
/* Checks the draft room's server (tools/auction-server/server.js --room draft) end to end, with 14 teams signed in at once:
   setup, sign-in, whole draft with picks at the same moment (one counts), another team's pick refused, nobody sent another
   team's queue, everybody told within a second, a hard crash in the middle and a restart (nothing lost, everybody still
   signed in, the records rebuild the draft), a backup put back, an offer of picks between two teams (who is sent it, a crash and a backup in between), the files, and that a folder of one room is never opened as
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

// the auction's passwords for the draft: read at the setup from its folder, as hashes, and from then on two separate things
async function samePasswords() {
  const AD = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-draft-au-')), D2 = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-draft-same-')), P2 = PORT + 1, U2 = 'http://127.0.0.1:' + P2; let ao = '';
  const au = cp.spawn(process.execPath, [SERVER, '--port', String(P2), '--dir', AD], { stdio: ['ignore', 'pipe', 'pipe'] }); au.stdout.on('data', (d) => { ao += d; });
  const ask = async (p, b) => { const r = await fetch(U2 + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); return Object.assign(await r.json(), { http: r.status }); };
  try {
    ok(await until(() => /SETUP KEY: (\S+)/.test(ao), 10000), 'an auction beside it'); const key = /SETUP KEY: (\S+)/.exec(ao)[1], teams = T.filter((t) => t !== 'T14').map((t) => ({ t, name: 'Team ' + t, abbr: t, budget: 5000, spots: 15 }));
    let a; for (let i = 0; i < 50; i++) { try { a = await ask('/api/setup', { key, setup: { id: 'au', settings: { name: 'Auction' }, teams, pool: Array.from({ length: 40 }, (_, i2) => ({ id: 'p' + i2, n: 'Player ' + i2, pos: 'C', nhl: 'TOR', age: 25, v: 300 })) }, commishPassword: 'auction-commish-1' }); break; } catch (e) { await sleep(100); } } ok(a && a.ok, 'the auction is set up, without Team T14', a && a.err);
    const files = () => fs.readdirSync(AD).filter((x) => /^(access|state|base)\.json$/.test(x)).map((x) => fs.readFileSync(path.join(AD, x), 'utf8')).join('|'), was = files();
    await kill(); out = ''; proc = cp.spawn(process.execPath, [SERVER, '--room', 'draft', '--port', String(PORT), '--dir', D2, '--passwords-from', AD], { stdio: ['ignore', 'pipe', 'pipe'] }); proc.stdout.on('data', (d) => { out += d; }); proc.stderr.on('data', (d) => { out += d; }); await until(() => /SETUP KEY: (\S+)/.test(out)); const k2 = /SETUP KEY: (\S+)/.exec(out)[1];
    let h; for (let i = 0; i < 50; i++) { try { h = await call('GET', '/api/hello'); break; } catch (e) { await sleep(100); } } ok(h.from === 1 && !h.same, 'the page is told there are passwords to take', h);
    const other = DOC(); other.teams = other.teams.map((x) => ({ ...x, t: 'Z' + x.t })); other.order = other.order.map((x) => ({ r: x.r, f: 'Z' + x.f, t: 'Z' + x.t })); let r = await call('POST', '/api/setup', null, { key: k2, setup: other, signIn: 'same' }); ok(r.http === 409 && /No team of this draft/.test(r.err), 'teams the auction doesn\'t have: refused, nothing set up', r);
    r = await call('POST', '/api/setup', null, { key: k2, setup: DOC(), signIn: 'same' }); ok(r.ok && r.kept.length === 13 && Object.keys(r.passwords).join() === 'T14' && !r.commishPassword, 'the teams keep theirs, one without gets a new one, the commissioner\'s too', r);
    const inn = async (t, pw) => (await call('POST', '/api/login', null, { team: t, password: pw })).ok === true, s = async (t) => (await call('POST', '/api/login', null, { team: t, password: a.passwords[t] })).token;
    ok(await inn('T1', a.passwords.T1) && await inn('T13', a.passwords.T13) && await inn('T14', r.passwords.T14) && await inn('*commish*', 'auction-commish-1') && !(await inn('T1', a.passwords.T2)), 'they sign in with the auction\'s passwords, and only their own'); ok((await call('GET', '/api/hello')).same === 1, 'the sign-in page says which password');
    const all = Object.values(a.passwords).concat('auction-commish-1', r.passwords.T14, JSON.parse(fs.readFileSync(path.join(AD, 'access.json'), 'utf8')).teams.T1.hash); ok(!all.some((x) => out.includes(x)), 'no password and no hash is printed'); ok(files() === was, 'nothing in the auction\'s folder was touched');
    r = await call('POST', '/api/password', await s('T1'), { old: a.passwords.T1, password: 'a new one' }); ok(r.ok && await inn('T1', 'a new one') && !(await inn('T1', a.passwords.T1)) && (await ask('/api/login', { team: 'T1', password: a.passwords.T1 })).ok, 'changed in the draft: the auction keeps the old one', r);
    await kill(); proc = null;
  } finally { au.kill('SIGKILL'); fs.rmSync(AD, { recursive: true, force: true }); fs.rmSync(D2, { recursive: true, force: true }); }
}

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
  // an offer of picks between two teams: over the wire to those two alone, the commissioner from the yes on, spectators never
  const seer = (await call('POST', '/api/watch', null, { key: (await call('POST', '/api/watch-link', cm, { on: true })).key })).token, eye = stream(seer), boss = stream(cm); await until(() => eye.last && boss.last); await sleep(200);
  const N = (t) => (t ? st[t].n : 0), rest = T.filter((t) => t !== 'T11' && t !== 'T12'), of11 = () => st.T11.last.of || [], n0 = rest.map(N).concat(eye.n, boss.n).join();
  r = await act(tok.T11, { type: 'offer', to: 'T12', give: [[38, 'T11']], want: [[39, 'T12']], text: 'psst-3-for-3' }); ok(r.ok && await until(() => (st.T12.last.of || []).length === 1), 'an offer: the other team sees it', r); const id1 = st.T12.last.of[0].id; await sleep(400);
  ok(rest.map(N).concat(eye.n, boss.n).join() === n0, 'no other room, no spectator and not the commissioner is sent a thing', [n0, rest.map(N).concat(eye.n, boss.n).join()]); ok(!('of' in eye.last) && !/psst/.test(eye.all) && !/psst/.test(boss.all) && rest.every((t) => !/psst/.test(st[t].all)), '... nor has it in what it was sent');
  ok(!(await act(tok.T3, { type: 'offer.yes', id: id1 })).ok && (await call('GET', '/api/refused', cm)).refused.every((y) => !/offer/.test(y.type + y.err)), 'another team can\'t answer it, and the commissioner\'s list of refused moves doesn\'t tell of it'); { const x = await call('GET', '/api/export', cm), w = await call('GET', '/api/state', seer); ok(x.order && !/psst|"of":|"ov":/.test(JSON.stringify(x)) && /trade offers are left out/.test(x.note) && !/psst|"of":/.test(JSON.stringify(w)), 'nor the download, nor what the view-only link reads', x.note); }
  // a crash in the middle
  const before = (await call('GET', '/api/state', tok.T9)).view, tag = (x) => JSON.stringify([x.v, x.order, x.my, x.turn]); await kill('SIGKILL'); await start(); const after = (await call('GET', '/api/state', tok.T9)).view; ok(after && tag(after) === tag(before), 'after a crash: every pick, the queue and the turn are there, everybody still signed in');
  { const trades = async () => (await call('GET', '/api/log', tok.T1)).log.filter((e) => e.k === 'trade'), w = (await call('GET', '/api/state', tok.T12)).view.of; ok(w.length === 1 && w[0].id === id1 && w[0].st === 'open' && w[0].x === 'psst-3-for-3', 'the offer is there after it, still open', w); eye.ctl.abort(); boss.ctl.abort(); const b2 = stream(cm), e2 = stream(seer); await until(() => b2.last && e2.last); const m = e2.n;
    r = await act(tok.T12, { type: 'offer.yes', id: id1 }); ok(r.ok && await until(() => (b2.last.of || []).length === 1) && b2.last.of[0].st === 'yes' && b2.last.order[38].t === 'T11', 'the yes: the commissioner is asked, no pick has moved', r); await sleep(300); ok(e2.n === m && !(await call('GET', '/api/state', tok.T3)).view.of.length, 'nobody else hears of it');
    r = await act(cm, { type: 'cm.offer', id: id1, ok: 1 }); ok(r.ok && await until(() => e2.last.order[38].t === 'T12' && e2.last.order[39].t === 'T11') && (await trades()).some((e) => e.of) && !/psst|"of":\[/.test(e2.all), 'entered: every room has the trade, and the history who agreed', r);
    r = await act(cm, { type: 'cm.undo', s: (await trades()).pop().s }); ok(r.ok && (await call('GET', '/api/state', tok.T11)).view.of[0].un === 1, 'the trade taken back: the offer says so', r); b2.ctl.abort(); e2.ctl.abort(); }
  { let q; for (let i = 0; i < 14; i++) q = await act(tok.T13, { type: 'offer', to: 'T14', give: [[40, 'T13']], want: i ? [[41, 'T14']] : [] }); ok(q.http === 429, 'offers by the dozen: slower', q); const w = (await call('GET', '/api/state', tok.T13)).view.of; for (const o of w) ok((await act(tok.T13, { type: 'offer.back', id: o.id })).ok, 'taken back'); }
  r = await act(tok.T1, { type: 'pick', i: 0, pid: 'c:p0' }, 'move-one-0001'); ok(r.ok && (await call('GET', '/api/state', tok.T1)).view.v === after.v + 2, 'a move from before the crash sent again counts once');
  await kill(); r = once(['--room', 'draft', '--dir', DIR, '--verify']); ok(r.code === 0 && /rebuilds state.json exactly/.test(r.out), 'the records rebuild the draft', r); r = once(['--dir', DIR, '--port', String(PORT)]); ok(r.code === 2 && /folder of the draft room/.test(r.out), 'the auction\'s server doesn\'t open a draft\'s folder', r);
  const AU = path.join(DIR, 'other'); fs.mkdirSync(AU); fs.writeFileSync(path.join(AU, 'state.json'), JSON.stringify({ settings: {}, teams: [], lots: [], log: [], v: 1 })); r = once(['--room', 'draft', '--dir', AU, '--port', String(PORT)]); ok(r.code === 2 && /other room/.test(r.out) && fs.readFileSync(path.join(AU, 'state.json'), 'utf8').length > 10, 'nor the other way round', r);
  await start(); T.forEach((t) => { st[t].ctl.abort(); st[t] = stream(tok[t]); }); await until(() => T.every((t) => st[t].last)); ok(!st.T1.last.paused, 'away without a clock: nothing to pause');
  // away for a while with no clock running: nothing stands still, and the room says since when, until the next pick
  { const w = st.T1.last, t0 = Date.now(); await kill('SIGKILL'); await sleep(6500); await start(); const x = (await call('GET', '/api/state', tok.T1)).view; ok(x && !x.paused && x.away && Math.abs(x.away.from - t0) < 2500 && x.away.to > x.away.from + 5000 && x.turn.i === w.turn.i && x.turn.at === w.turn.at, 'down for a while without a clock: nobody lost a turn, and the room says since when', x && [x.paused, x.away, x.turn, w.turn]);
    const L = (await call('GET', '/api/log', tok.T1)).log.pop(); ok(L.k === 'away' && A.sayLog(x, L) === 'The room was away for less than a minute. Nobody lost a turn', 'it is in the history', L); ok(!(await act(cm, { type: 'cm.away', from: 1, auto: 1 })).ok, 'nobody can say it for the server');
    T.forEach((t) => { st[t].ctl.abort(); st[t] = stream(tok[t]); }); await until(() => T.every((t) => st[t].last)); }
  // what was refused, for the commissioner: whose, which pick, whom, why. Never a team's queue
  { ok(st.T1.last.away, 'still said while nobody has picked'); await act(tok.T9, { type: 'queue', op: 'add', pid: 'c:nobody' }); await act(tok.T2, { type: 'pick', i: 21, pid: 'c:p61' }); await act(tok.T8, { type: 'pick', i: 21, name: 'Prospect aa', g: 'F' });
    ok((await call('GET', '/api/refused', tok.T2)).http === 403, 'the refused moves are the commissioner\'s'); const f = (await call('GET', '/api/refused', cm)).refused; ok(f && f[0].t === 'T8' && f[0].i === 21 && f[0].name === 'Prospect aa' && /^Prospect aa went at 1\.01/.test(f[0].err) && f[1].t === 'T2' && f[1].name && /belongs to Team T8/.test(f[1].err) && !f.some((y) => y.type === 'queue') && f.length >= 5, 'the refused moves, newest first', f); }
  // a backup put back
  await act(tok.T12, { type: 'offer', to: 'T11', give: [[39, 'T12']], want: [], text: 'psst-again' }); const ob = (await call('GET', '/api/state', tok.T12)).view.of.pop(); ok(ob.st === 'open', 'an offer open when the backup is made');
  const bk = await call('POST', '/api/backup-now', cm); ok((await act(tok.T12, { type: 'offer.back', id: ob.id })).ok, '... and taken back after it'); ok(/^draft-/.test(bk.file || ''), 'a backup', bk); await act(tok.T8, { type: 'pick', i: 21, pid: 'c:p60' }); await act(tok.T9, { type: 'skip', i: 22 }); r = await call('POST', '/api/restore', cm, { file: bk.file }); ok(r.ok && await until(() => st.T3.last.paused && !st.T3.last.order[21].p), 'a backup put back: the picks since are gone, the draft is paused', r); ok(/Restored from a backup/.test(st.T3.last.paused.why), 'and says why');
  { const w = (await call('GET', '/api/state', tok.T11)).view.of.find((o) => o.id === ob.id); ok(w && w.st === 'dead' && A.offerWhy(w) === 'the draft was put back from a backup' && !(await act(tok.T11, { type: 'offer.yes', id: ob.id })).ok, 'an offer in the backup is over: it was taken back since', w); }
  r = await act(tok.T8, { type: 'pick', i: 21, pid: 'c:p60' }); ok(!r.ok && /paused/.test(r.err), 'no picks in a pause'); await act(cm, { type: 'cm.resume' });
  { // the commissioner's "Download everything" is the only thing left: a new server takes it, paused, says what isn't in it, and the draft goes on (a pick, and one taken back)
    const D2 = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-draft-ex-')), fp = path.join(D2, 'ex.json'), ex = await call('GET', '/api/export', cm); delete ex.http; fs.writeFileSync(fp, JSON.stringify(ex));
    const rr = cp.spawnSync(process.execPath, [SERVER, '--room', 'draft', '--dir', D2, '--restore', fp], { encoding: 'utf8' }); let X = null; try { X = JSON.parse(fs.readFileSync(path.join(D2, 'state.json'), 'utf8')); } catch (e) { /* said below */ }
    const board = (S) => JSON.stringify(S.order.map((x) => [x.t, x.x || 0, (x.p && (x.p.id || x.p)) || 0])), said = X ? X.log.filter((e) => /has no queues and no trade offers in it/.test(e.x || '')).length : 0; ok(rr.status === 0 && X && X.paused && !X.note && said === 1 && board(X) === board(ex), 'the download put on a new server: the same board, paused, and every team is told its queue is empty', [rr.status, rr.stderr.slice(0, 200), said]);
    if (X) { ok(X.nq && !Object.keys(X.nq).length && T.every((t) => { try { return A.view(X, t).my.t === t; } catch (e) { return false; } }), '... every team\'s page opens');
      const mv = (a, t) => A.apply(X, { at: (X.log[X.log.length - 1].at || 0) + 1000, by: { t: t || null, c: t ? 0 : 1 }, a }), T0 = (mv({ type: 'cm.resume' }), X.turn), free = A.left(X)[0].id, q = mv({ type: 'pick', i: T0.i, pid: free }, T0.t), last = () => X.u[X.u.length - 1].s, u = mv({ type: 'cm.undo', s: last() }), u2 = mv({ type: 'cm.undo', s: last() }); ok(q.ok && u.ok && u2.ok && X.turn.i <= T0.i, '... and it goes on: a pick, taken back, and one from before the download too', [q, u, u2]); }
    fs.rmSync(D2, { recursive: true, force: true }); }
  // to the end, one skipped team picking last
  await act(cm, { type: 'cm.skip', i: 21 }); for (let i = 22; i < 42; i++) { r = await act(tok[order[i].t], { type: 'pick', i, pid: 'c:p' + (30 + i) }); if (!r.ok) ok(false, 'pick ' + i, r); }
  r = await act(tok.T8, { type: 'pick', i: 21, pid: 'c:p100' }); ok(r.ok && await until(() => T.every((t) => st[t].last.status === 'done')), 'the skipped team picks last, and the draft is over', r); const csv = await call('GET', '/api/results.csv', tok.T2); ok(csv.raw && csv.raw.split('\n').length === 44 && /2\.03,17,2,Team T5,Team T3,/.test(csv.raw), 'the results as a file, a traded pick with its first team', (csv.raw || '').slice(0, 200)); ok((await call('GET', '/api/history.csv', tok.T2)).raw.includes('Somebody New'), 'the history as a file');
  // with a clock: the server's own, and a longer stop gives the time back
  r = await call('POST', '/api/setup', cm, { key: (await (async () => { await kill(); await start(['--new-setup-key']); await until(() => /NEW SETUP KEY.*?: (\S+)/.test(out)); return /NEW SETUP KEY.*?: (\S+)/.exec(out)[1]; })()), setup: DOC({ clock: 10, onTime: 'skip', test: true, bots: true, botSecs: 1 }), confirm: 'START OVER' }); ok(r.ok && r.test, 'set up again as a test with a clock and the computer', r);
  const c2 = r.token, t1 = (await call('POST', '/api/login', null, { team: 'T1', password: r.passwords.T1 })).token, s1 = stream(t1); await until(() => s1.last); await act(c2, { type: 'cm.start' }); ok(await until(() => s1.last.order[0].x === 1, 13000), 'the time runs out: Team T1 is skipped by the server'); ok(await until(() => s1.last.order.slice(1, 6).every((x) => x.p), 15000), 'and the computer picks for the teams nobody plays'); ok(!s1.last.order[0].p, 'but not for the team somebody plays');
  await kill('SIGKILL'); await sleep(6500); await start(); const v = (await call('GET', '/api/state', t1)).view; ok(v && v.paused && /The draft server was down for/.test(v.paused.why), 'down for a while with a clock running: paused, and it says so', v && v.paused); ok(v && v.paused.back > v.paused.at + 5000 && !v.away && v.turn.left > 0 && v.turn.left <= 10000, 'since when and until when, the time left on the clock kept', v && [v.paused, v.turn]);
  r = await call('POST', '/api/test-reset', c2); ok(r.ok && (await call('GET', '/api/state', t1)).view.status === 'setup', 'a test is started over', r); await kill(); r = once(['--room', 'draft', '--dir', DIR, '--verify']); ok(r.code === 0, 'and its records are right', r);
  await samePasswords();
  console.log((fail ? '✗ ' + fail + ' failed, ' : '✓ all ') + pass + ' checks passed (draft server)');
})().catch((e) => { fail++; console.log('  ✗ stopped: ' + (e.stack || e) + '\n' + out.slice(-800)); }).finally(async () => { await kill('SIGKILL'); fs.rmSync(DIR, { recursive: true, force: true }); process.exit(fail ? 1 : 0); });
