#!/usr/bin/env node
/* Bad days for the auction server's machine (tools/auction-server/server.js), about two minutes:
   - killed (SIGKILL) at every single file operation of a bid, a lot closing, a restore from the page, a setup and a test
     started over, and at
     random moments under traffic: back at once, every answered move there exactly once, the same move sent again counted
     once, the records rebuilding the auction;
   - the disk full part way through a write, a read-only folder, both also at the start;
   - state.json empty, cut in half or gone; records.jsonl cut short; base.json gone; access.json damaged; `alive` empty;
   - the data folder copied to another machine while it runs; only the backups folder left of the old machine;
   - the machine's clock jumping an hour or seconds ahead or back, the whole machine frozen for a while or for seconds;
   - two servers on one data folder;
   - a server at home whose internet, or whose address, is gone for a while (--check-address); a Windows PC's habits;
   - a move sent again after a restore and a restart: counted once if the auction has it, not at all if it was taken back.
   Usage: node tools/test/check_auction_crash.js   (ten ports from PORT, 8941 by default; ONLY=disk runs one part) */
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process'), os = require('os'), http = require('http');
const A = require(path.join(__dirname, '..', '..', 'assets', 'js', 'auction-core.js')), W = require('./windows.js');
const SERVER = path.join(__dirname, '..', 'auction-server', 'server.js'), FAULT = path.join(__dirname, 'auction_fault.js');
const PORT = +(process.env.PORT || 8941), ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-crash-'));
const ONLY = process.env.ONLY || '';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (process.env.V) console.log('ok  ', m); } else { fail++; console.log('FAIL', m); } return !!c; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms) => { const t = Date.now(); for (;;) { const r = await f(); if (r) return r; if (Date.now() - t > (ms || 5000)) return null; await sleep(25); } };
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const copyDir = (a, b) => { fs.cpSync(a, b, { recursive: true }); return b; };

// one server on one folder: started, killed, sent faults (auction_fault.js)
function server(dir, o) {
  const at = path.relative(ROOT, dir).split(path.sep)[0], port = (o && o.port) || PORT + ['points', 'random', 'disk', 'files', 'move', 'clock', 'contact'].indexOf(at === 'again' ? 'random' : at), s = { dir, out: '', port, url: 'http://127.0.0.1:' + port };
  s.start = async (x) => {
    x = x || {}; s.out = '';
    s.p = cp.spawn(process.execPath, ['-r', FAULT, SERVER, '--port', String(s.port), '--dir', dir, '--tick-ms', String(x.tick || 100), '--down-pause-secs', String(x.pause || 60), '--backup-every-ms', String(x.bk || 600000), '--no-alerts'].concat(x.args || [], x.more || []),
      { stdio: ['ignore', 'pipe', 'pipe', 'ipc'], env: Object.assign({}, process.env, { FAULT_DIR: dir, FAULT_AT_START: JSON.stringify(x.fault || {}) }, x.env || {}) });
    s.p.stdout.on('data', (d) => { s.out += d; }); s.p.stderr.on('data', (d) => { s.out += d; }); s.p.on('error', () => {});
    const p = s.p; p.gone = new Promise((r) => p.once('exit', (c, sg) => { p.dead = sg || c || 'exit'; r(p.dead); }));
    s.up = await until(async () => p.dead || await fetch(s.url + '/api/status').then((r) => r.ok, () => false), x.wait || 30000) === true;
    return s.up;
  };
  s.msg = (m) => new Promise((r) => { const p = s.p; const f = (x) => { p.off('message', f); r(x); }; p.on('message', f); p.send(m, (e) => { if (e) r(null); }); });
  s.kill = async (sig) => { if (s.p && !s.p.dead) { s.p.kill(sig || 'SIGKILL'); await s.p.gone; } };
  s.call = async (method, p, tok, b) => {
    const h = {}; if (tok) h.Authorization = 'Bearer ' + tok; if (b) h['Content-Type'] = 'application/json';
    try {
      const r = await fetch(s.url + p, { method, headers: h, body: b ? JSON.stringify(b) : undefined, signal: AbortSignal.timeout(30000) }), t = await r.text();
      let j; try { j = JSON.parse(t); } catch (e) { j = { raw: t }; } j.http = r.status; return j;
    } catch (e) { return { ok: false, http: 0, err: e.message }; }
  };
  s.view = async (tok) => (await s.call('GET', '/api/state', tok)).view;
  // the records played on base.json make state.json (what --verify does; the server's own is run at the end of a part)
  s.same = () => {
    try {
      const R = J(path.join(dir, 'base.json')), st = J(path.join(dir, 'state.json')), l = fs.readFileSync(path.join(dir, 'records.jsonl'), 'utf8').split('\n').filter(Boolean); delete st._rn; delete R._rn;
      l.forEach((x) => { const r = JSON.parse(x); if (r.tick) A.tick(R, r.at); else A.apply(R, r); }); s.said = l.length + ' records';
      return JSON.stringify(R) === JSON.stringify(st) && !A.audit(R).length;
    } catch (e) { s.said = e.message; return false; }
  };
  s.verify = () => { const r = cp.spawnSync(process.execPath, [SERVER, '--dir', dir, '--verify'], { encoding: 'utf8' }); s.said = (r.stdout + r.stderr).trim(); return r.status === 0; };
  s.run = (...a) => { const r = cp.spawnSync(process.execPath, [SERVER, '--dir', dir].concat(a), { encoding: 'utf8', timeout: 30000 }); s.said = (r.stdout + r.stderr).trim(); return r.status; };
  return s;
}
const TEAMS = ['T1', 'T2', 'T3', 'T4'];
const doc = (set) => ({ id: 'crash', settings: Object.assign({ name: 'Crash test', openSecs: 7200, extSecs: 600, nomPerTeam: 6, reserve: false, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } }, set || {}),
  teams: TEAMS.map((t) => ({ t, name: 'Team ' + t, abbr: t, color: '#225', budget: 90000, spots: 60 })), pool: Array.from({ length: 200 }, (_, i) => ({ id: 'p' + (i + 1), n: 'Player ' + (i + 1), pos: 'C', nhl: 'TOR', age: 25, v: 300 })) });
let mids = 0; const mid = () => 'crash-move-' + (++mids) + '-' + Math.random().toString(36).slice(2);
const CPW = 'commish-pass-1';
// an auction under way: 4 teams signed in, six players up. Returns the folder's server (running) and the sign-ins
async function auction(name, set, x) {
  const dir = path.join(ROOT, name, 'one'); fs.mkdirSync(dir, { recursive: true }); const s = server(dir);
  await s.start(x);
  for (let i = 0; i < 200 && !/SETUP KEY: /.test(s.out); i++) await new Promise((r) => setTimeout(r, 50));   // (it can answer before its first lines arrive here)
  const key = (/SETUP KEY: (\S+)/.exec(s.out) || [])[1], su = await s.call('POST', '/api/setup', null, { key, setup: doc(set), commishPassword: CPW });
  s.key = key; s.pw = su.passwords; s.cm = su.token; s.tok = {};
  for (const t of TEAMS) s.tok[t] = (await s.call('POST', '/api/login', null, { team: t, password: su.passwords[t] })).token;
  s.act = (t, a, m) => s.call('POST', '/api/act', t === 'cm' ? s.cm : s.tok[t], { a, mid: m });
  await s.act('cm', { type: 'cm.start' });
  for (let i = 1; i <= 6; i++) await s.act(TEAMS[i % 4], { type: 'nominate', pid: 'p' + i, amt: 100 });
  return s;
}
const bidsOf = (log, t, a) => log.filter((e) => e.k === 'bid' && e.t === t && e.a === a).length;

const parts = {
  // ---------------------------------------------------------------- killed at every file operation
  async points() {
    const s = await auction('points', { test: true, bots: false });
    // a bid: how many file operations it takes, then the server killed at each one in turn (before it, and half way
    // through it). The room sends the same move again, as it does when the answer never came
    await s.msg({}); await s.act('T1', { type: 'bid', lot: 'L1', amt: 110 }); const ops = await s.msg({ ops: 1 });
    ok(ops.n >= 3, 'a bid is ' + ops.n + ' file operations (' + ops.list.join(', ') + ')');
    let amt = 110, n = 0;
    for (let k = 1; k <= ops.n; k++) for (const half of [0, 1]) {
      if (half && !/write|append/i.test(ops.list[k - 1])) continue;
      amt += 10; n++;
      const t = TEAMS[1 + n % 2], m = mid(), a = { type: 'bid', lot: 'L1', amt }, at = ops.list[k - 1] + (half ? ', half done' : '');
      await s.msg({ kill: k, half });
      const r1 = await s.act(t, a, m); ok(r1.http === 0, 'killed at "' + at + '" before the answer');
      await s.p.gone;
      if (!ok(await s.start(), 'back after a kill at "' + at + '": ' + s.out.slice(-300))) return;
      const r2 = await s.act(t, a, m), log = (await s.call('GET', '/api/log?after=0', s.cm)).log, L = (await s.view(s.cm)).lots.find((x) => x.id === 'L1');
      ok(r2.ok, '...the same bid sent again is answered yes, it counted (' + (r2.err || 'ok') + '; ' + at + ')');
      ok(L.bid === amt && L.by === t && bidsOf(log, t, amt) === 1, '...and counted once (' + L.bid + ' by ' + L.by + ', ' + bidsOf(log, t, amt) + ' in the log; ' + at + ')');
    }
    // the same move after two restarts, and one that was refused
    const again = mid(); ok((await s.act('T4', { type: 'chat', text: 'only once' }, again)).ok, 'a chat message');
    await s.kill(); await s.start(); await s.kill(); await s.start();
    await s.act('T4', { type: 'chat', text: 'only once' }, again);
    ok((await s.call('GET', '/api/log?after=0', s.cm)).log.filter((e) => e.x === 'only once').length === 1, 'a message sent again after two restarts is there once');
    await s.kill(); ok(s.verify(), 'the records rebuild the auction after ' + n + ' kills: ' + s.said);
    // a lot closing on its own when the machine dies
    await s.start(); await s.act('cm', { type: 'cm.clock', lot: 'L2', secs: 1 });
    await s.msg({ kill: 2, half: 1 }); await s.p.gone; await s.start();
    await until(async () => (await s.view(s.cm)).done.length === 1, 15000);
    ok((await s.call('GET', '/api/log?after=0', s.cm)).log.filter((e) => e.k === 'sold' && e.p === 'p2').length === 1, 'killed as a lot closes: sold once, after the restart');
    // a restore from the page and a setup from the start, killed at each step: the auction is the one before it or the one
    // after it, never half of each, and somebody can sign in
    const bk = (await s.call('POST', '/api/backup-now', s.cm)).file, last = [{ type: 'chat', text: 'after the backup' }, mid()]; await sleep(3); await s.act('T1', ...last);
    await s.kill(); const keep = path.join(ROOT, 'points', 'keep'); copyDir(s.dir, keep);
    const over = { key: s.key, setup: Object.assign(doc(), { id: 'second' }), confirm: 'START OVER', commishPassword: CPW }, jobs = [];
    for (const [what, p, b] of [['a restore', '/api/restore', { file: bk }], ['a setup', '/api/setup', over], ['a test started over', '/api/test-reset', {}]]) {
      const z = server(copyDir(keep, path.join(ROOT, 'points', 'z' + p.slice(5)))); await z.start({ pause: 900 }); await z.msg({});
      ok((await z.call('POST', p, s.cm, b)).ok, what + ' goes through'); const o = await z.msg({ ops: 1 }); await z.kill();
      for (let k = 1; k <= o.n + 1; k++) jobs.push({ what, p, b, k, at: o.list[k - 1] || 'after it all', id: p.slice(5) + k });
    }
    const cnt = {};
    const one = async (j, port) => {
      const d = path.join(ROOT, 'points', j.id), r = server(copyDir(keep, d), { port }); await r.start({ pause: 900 });
      if (j.k > 1) await r.msg({ kill: j.k, half: j.k % 2 }); else await r.msg({ kill: 1 });
      await Promise.race([r.call('POST', j.p, s.cm, j.b), r.p.gone]); await r.kill();
      const up = await r.start({ pause: 900 }), li = up && await r.call('POST', '/api/login', null, { team: '*commish*', password: CPW }), v = li && li.ok && await r.view(li.token);
      const old = !!v && v.id === 'crash' && (await r.call('GET', '/api/log?after=0', li.token)).log.some((e) => e.x === 'after the backup');
      const t1 = up && old && await r.call('POST', '/api/login', null, { team: 'T1', password: s.pw.T1 });
      const right = v && (old ? v.lots.length === 5 && v.done.length === 1 && !v.paused && t1.ok : j.what === 'a restore' ? v.id === 'crash' && !!v.paused && v.lots.length === 5 && v.done.length === 1 : v.id === (j.what === 'a setup' ? 'second' : 'crash') && v.status === 'setup' && !v.lots.length);
      cnt[j.what + (old ? ' old' : ' new')] = 1;
      ok(right, j.what + ' killed at "' + j.at + '": ' + (old ? 'the auction as it was' : v ? 'done' : 'nobody can sign in: ' + r.out.slice(-300)));
      // the last move before it, sent again: there once in the auction as it was, and not in the one after it
      if (v && j.what !== 'a setup') { const z = await r.call('POST', '/api/act', s.tok.T1, { a: last[0], mid: last[1] }), n = (await r.call('GET', '/api/log?after=0', li.token)).log.filter((e) => e.x === 'after the backup').length; ok(old ? z.ok && n === 1 : !z.ok && /put the auction back/.test(z.err) && !n, '...a move from before it sent again ' + (old ? 'is there once' : 'doesn\'t count') + ' (' + j.what + ', ' + j.at + '): ' + JSON.stringify([z.ok, z.err, n])); }
      if (up && old && j.what === 'a test started over') ok((await r.call('POST', j.p, li.token, {})).ok, '...and it can be started over again (' + j.at + ')');
      const c = v && await r.call('POST', '/api/act', li.token, { a: { type: 'chat', text: 'going on' } }); await r.kill();
      ok(c && c.ok && r.same(), '...and it goes on from there, its records whole (' + j.what + ', ' + j.at + '): ' + r.said);
      fs.rmSync(d, { recursive: true, force: true });
    };
    await Promise.all([6, 7, 8].map(async (n) => { while (jobs.length) await one(jobs.shift(), PORT + n); }));
    ok(Object.keys(cnt).length === 6, 'killed early they changed nothing, late they were done (' + Object.keys(cnt).join(', ') + ')');
  },
  // ---------------------------------------------------------------- killed at random, with everybody bidding
  async random() {
    const s = await auction('random'), acked = [], N = 12; let stopAll = false, sent = 0;
    const bot = async (t, i) => {
      while (!stopAll) {
        const m = mid(), a = { type: 'chat', text: t + ' ' + (++sent) }, L = 'L' + (1 + Math.floor(Math.random() * 6));
        const b = Math.random() < 0.5 ? a : { type: 'max', pid: 'p' + L.slice(1), amt: 200 + 10 * Math.floor(Math.random() * 5000) };
        let r = { http: 0 };
        for (let k = 0; k < 40 && r.http === 0; k++) { r = await s.act(t, b, m); if (r.http === 0) await sleep(60); }
        if (r.ok && b === a) acked.push(a.text);
        await sleep(5 + i * 3);
      }
    };
    const bots = TEAMS.map(bot);
    for (let k = 0; k < N; k++) { await sleep(60 + Math.random() * 250); await s.kill(); if (!ok(await s.start(), 'back after random kill ' + (k + 1) + ': ' + s.out.slice(-200))) break; }
    stopAll = true; await Promise.all(bots);
    const log = (await s.call('GET', '/api/log?after=0', s.cm)).log.filter((e) => e.k === 'chat').map((e) => e.x), cnt = {}; log.forEach((x) => { cnt[x] = (cnt[x] || 0) + 1; });
    ok(acked.length > 20 && acked.every((x) => cnt[x] === 1), N + ' kills with four teams busy: all ' + acked.length + ' answered messages are there exactly once (missing ' + acked.filter((x) => !cnt[x]).length + ', twice ' + Object.keys(cnt).filter((x) => cnt[x] > 1).length + ')');
    ok(!(await s.view(s.cm)).paused, 'quick restarts never paused the auction');
    await s.kill(); ok(s.verify(), 'the records rebuild it: ' + s.said);
  },
  // ---------------------------------------------------------------- a phone sends a move again (its answer was lost) after the
  // auction was put back to a backup and the server started again: a bid the restore took back came back by itself
  async again() {
    const s = await auction('again'), sent = {}, L1 = async () => (await s.view(s.cm)).lots.find((x) => x.id === 'L1');
    const send = async (n, t, a) => { sent[n] = [t, a || sent[n][1], sent[n] ? sent[n][2] : mid()]; await sleep(3); const r = await s.act(...sent[n]); await sleep(3); return r; };
    const bk = async () => { const f = (await s.call('POST', '/api/backup-now', s.cm)).file; await sleep(3); return f; }, chats = async (x) => (await s.call('GET', '/api/log?after=0', s.cm)).log.filter((e) => e.x === x).length;
    // every move sent again: the ones in `has` counted (once), the others didn't and don't
    const check = async (what, has, bid, by) => {
      await s.act('cm', { type: 'cm.resume' }); const bad = [];
      for (const n of Object.keys(sent)) {
        const [t, a, m] = sent[n], yes = has.indexOf(n) >= 0, r = await s.act(t, a, m), q = await s.call('POST', '/api/moved', s.tok[t], { mid: m });
        if (r.ok !== yes || q.done !== yes || !q.known || (!yes && !/put the auction back/.test(r.err))) bad.push(n + ': ' + JSON.stringify([r.ok, r.err, q.known, q.done]));
        if (a.type === 'chat' && (await chats(a.text)) !== (yes ? 1 : 0)) bad.push(n + ' is there ' + (await chats(a.text)) + ' times');
      }
      const L = await L1(); if (L.bid !== bid || L.by !== by) bad.push('L1 at ' + L.bid + ' by ' + L.by);
      ok(!bad.length, 'sent again ' + what + ': ' + (bad.join('; ') || 'counted: ' + has.join(', ')));
    };
    const back = async (f) => { const r = await s.call('POST', '/api/restore', s.cm, { file: f }); await s.kill(); await s.start(); return r.ok; };
    await send('A bids 120', 'T1', { type: 'bid', lot: 'L1', amt: 120 }); await send('A writes', 'T1', { type: 'chat', text: 'before the backup' }); await send('A sets a max', 'T1', { type: 'max', pid: 'p21', amt: 250 });
    const X = await bk();
    await send('B bids 130', 'T2', { type: 'bid', lot: 'L1', amt: 130 }); await send('B writes', 'T2', { type: 'chat', text: 'after the backup' }); await send('B sets a max', 'T2', { type: 'max', pid: 'p20', amt: 300 });
    await s.kill(); await s.start(); await check('after a restart', Object.keys(sent), 130, 'T2');
    ok(await back(X), 'put back to the first backup, and the server started again');
    ok((await s.view(s.tok.T2)).my.maxes.p20 === undefined, 'the max bid made since is gone');
    await check('after the restore and a restart', ['A bids 120', 'A writes', 'A sets a max'], 120, 'T1'); ok((await s.view(s.tok.T2)).my.maxes.p20 === undefined, '...and the max bid stays gone');
    const Y = fs.readdirSync(path.join(s.dir, 'backups')).filter((x) => /-before-restore\.json$/.test(x)).pop();
    await send('C bids 140', 'T3', { type: 'bid', lot: 'L1', amt: 140 }); const Z = await bk(); await send('C writes', 'T3', { type: 'chat', text: 'after the second backup' });
    // a second restore: to the auction as it was before the first one. What the first took back is there again; what came since isn't
    ok(await back(Y), 'put back again, to the copy made as the first restore was done');
    await check('after a second restore', ['A bids 120', 'A writes', 'A sets a max', 'B bids 130', 'B writes', 'B sets a max'], 130, 'T2');
    // a third, to a backup made after the first restore: by the clock B's moves are older than it, but they aren't in it
    ok(await back(Z), 'and a third time, to a backup from after the first restore');
    await check('after a third restore', ['A bids 120', 'A writes', 'A sets a max', 'C bids 140'], 140, 'T3');
    // records put aside at the start (base.json gone), twice started again; then --restore with the server stopped
    await s.kill(); fs.unlinkSync(path.join(s.dir, 'base.json')); await s.start(); await s.kill(); await s.start(); await check('after the records had to start again', ['A bids 120', 'A writes', 'A sets a max', 'C bids 140'], 140, 'T3');
    const mine = path.join(ROOT, 'again', 'mine.json'); fs.copyFileSync(path.join(s.dir, 'backups', X), mine);   // (a copy with a name and a time of its own)
    await s.kill(); ok(s.run('--restore', mine) === 0, '--restore: ' + s.said); await s.start(); await check('after --restore', ['A bids 120', 'A writes', 'A sets a max'], 120, 'T1');
    // state.json and base.json both damaged: the last backup, which is the one --restore made of what it replaced
    await s.kill(); fs.writeFileSync(path.join(s.dir, 'state.json'), '{'); fs.writeFileSync(path.join(s.dir, 'base.json'), '{'); await s.start(); await check('after the last backup had to do', ['A bids 120', 'A writes', 'A sets a max', 'C bids 140'], 140, 'T3');
    await s.kill(); ok(s.verify(), 'the records rebuild it: ' + s.said);
    // a move the page was told never got here: still crossed out after a restart
    await s.start(); const lt = mid(), q1 = await s.call('POST', '/api/moved', s.tok.T4, { mid: lt }); await s.kill(); await s.start();
    const lr = await s.act('T4', { type: 'chat', text: 'an hour late' }, lt), q2 = await s.call('POST', '/api/moved', s.tok.T4, { mid: lt });
    ok(q1.ok && !q1.known && !lr.ok && /too late/.test(lr.err) && !q2.known && !q2.done && !(await chats('an hour late')), 'a move that was crossed out stays out after a restart: ' + JSON.stringify([lr.ok, lr.err, q2.known])); await s.kill();
    // ...with 4,000 others crossed out since, and when the machine stopped in the middle of writing one; and the file doesn't grow for ever
    const LF = path.join(s.dir, 'late.jsonl'), more = (n) => fs.appendFileSync(LF, Array.from({ length: n }, (x, i) => JSON.stringify({ k: 'other-' + i, at: Date.now() }) + '\n').join('')), late = async (m, t) => { const r = await s.act('T4', { type: 'chat', text: t }, m); return !r.ok && /too late/.test(r.err) && !(await chats(t)); };
    more(4000); fs.appendFileSync(LF, '{"k":"cut off he'); await s.start(); ok(await late(lt, 'a day late'), '...also with 4,000 others crossed out since'); const l2 = mid(); await s.call('POST', '/api/moved', s.tok.T4, { mid: l2 }); await s.kill();
    await s.start(); ok(await late(l2, 'after a cut'), 'a move crossed out after a stop in the middle of writing one stays out as well'); await s.kill();
    more(20000); const size = fs.statSync(LF).size; await s.start(); const l3 = mid(); await s.call('POST', '/api/moved', s.tok.T4, { mid: l3 }); await s.kill();
    ok(fs.statSync(LF).size < size / 4, 'a long list of crossed-out moves is cut to the last ones at a start: ' + size + ' -> ' + fs.statSync(LF).size + ' bytes'); await s.start(); ok(await late(l3, 'after the trim'), '...and still works'); await s.kill();
    // a folder from before the server kept this file: it starts, and the moves in its records count once
    fs.rmSync(path.join(s.dir, 'moves.json'), { force: true }); await s.start(); const n = mid(); await s.act('T4', { type: 'chat', text: 'an older folder' }, n); await s.kill(); fs.rmSync(path.join(s.dir, 'moves.json'), { force: true });
    await s.start(); ok((await s.act('T4', { type: 'chat', text: 'an older folder' }, n)).ok && (await chats('an older folder')) === 1, 'a folder without moves.json starts, and a move in its records counts once'); await s.kill();
    fs.writeFileSync(path.join(s.dir, 'moves.json'), '{"moves":'); ok((await s.start()) && (await s.act('T4', { type: 'chat', text: 'an older folder' }, n)).ok && (await chats('an older folder')) === 1, '...and so does one with a damaged moves.json'); await s.kill();
    // --pause-at-start (a test night's new address): paused after a stop of a second, the clocks as they stood; without it the auction runs on
    await s.start(); if ((await s.view(s.cm)).paused) await s.act('cm', { type: 'cm.resume' }); const left = (v, at) => v.lots.map((l) => l.ends - at), v0 = await s.view(s.cm), t0 = Date.now(); await s.kill(); await s.start({ more: ['--pause-at-start'] });
    const v1 = await s.view(s.cm), d1 = v1.paused && v0.lots.map((l) => (v1.lots.find((x) => x.id === l.id) || {}).ends - v1.paused.at - (l.ends - t0)); ok(!v0.paused && v1.paused && d1.length && d1.every((x) => Math.abs(x) < 3000), '--pause-at-start: a stop of a moment pauses it, every clock as it stood: ' + JSON.stringify([!!v1.paused, d1]));
    ok((await s.act('cm', { type: 'cm.resume' })).ok, '...the commissioner goes on'); await s.kill(); await s.start(); ok(!(await s.view(s.cm)).paused, '...and without the flag a stop of a moment pauses nothing');
    // --new-setup-key on a running auction: nothing changes until somebody uses it, and it works once
    await s.kill(); await s.start({ more: ['--new-setup-key'] }); await until(() => /NEW SETUP KEY.*?: \S+/.test(s.out)); const nk = (/NEW SETUP KEY.*?: (\S+)/.exec(s.out) || [])[1], v2 = await s.view(s.cm), su = (tok, x) => s.call('POST', '/api/setup', tok, Object.assign({ key: nk, setup: Object.assign(doc(), { id: 'the next one' }), commishPassword: 'commish-pass-9' }, x));
    ok(nk && v2.lots.length === v0.lots.length && !v2.paused, '--new-setup-key: the auction goes on as it was'); const no = [await su(null, { confirm: 'START OVER' }), await su(s.tok.T1, { confirm: 'START OVER' }), await su(s.cm)], r1 = await su(s.cm, { confirm: 'START OVER' }); ok(no.map((x) => x.http).join() === '403,403,409', '...the key alone replaces nothing, nor a manager with it, nor the commissioner without the two words: ' + no.map((x) => x.http));
    ok(r1.ok && (await s.call('GET', '/api/me', s.cm)).http === 401 && (await s.call('GET', '/api/state', r1.token)).view.id === 'the next one', '...with START OVER there is a new auction, and the old sign-ins are out: ' + (r1.err || 'ok')); ok(fs.readdirSync(path.join(s.dir, 'backups')).some((x) => { try { return J(path.join(s.dir, 'backups', x)).id === 'crash'; } catch (e) { return false; } }), '...the old one is in the backups');
    await s.kill(); ok(s.verify(), '...and the new one stands: ' + s.said);
  },
  // ---------------------------------------------------------------- the disk
  async disk() {
    const s = await auction('disk', null, { bk: 1000 }), sd = path.join(s.dir, 'state.json'), rec = path.join(s.dir, 'records.jsonl');
    for (const [f, name, who] of [[{ full: 1 }, 'a full disk', 'T1'], [{ ro: 1 }, 'a read-only folder', 'T3']]) {
      const nxt = (await s.view(s.cm)).lots.find((x) => x.id === 'L1').bid + 10;
      await s.act('cm', { type: 'chat', text: 'something to back up' });
      await s.msg(f);
      const r = await s.act(who, { type: 'bid', lot: 'L1', amt: nxt }, 'disk-move-' + name);
      ok(r.http === 503 && r.disk !== 0 && /didn't count/.test(r.err || ''), name + ': a bid is answered "didn\'t count" (' + r.http + ' ' + r.err + ')');
      const v = await s.view(s.tok.T2); ok(v && v.disk && v.lots.find((x) => x.id === 'L1').bid === nxt - 10, '...nobody is shown it, and the page says the server can\'t save');
      const li = await s.call('POST', '/api/login', null, { team: 'T3', password: s.pw.T3 }); ok(li.ok, '...a manager can still sign in to look (' + (li.err || 'ok') + ')');
      await sleep(1200);   // a backup comes due meanwhile
      let whole = true; try { J(sd); } catch (e) { whole = false; }
      ok(whole, '...state.json is still whole');
      ok(fs.readFileSync(rec, 'utf8').endsWith('\n') && fs.readFileSync(rec, 'utf8').trim().split('\n').every((l) => { try { JSON.parse(l); return true; } catch (e) { return false; } }), '...and so is records.jsonl');
      ok(fs.readdirSync(path.join(s.dir, 'backups')).every((x) => { try { J(path.join(s.dir, 'backups', x)); return true; } catch (e) { return false; } }), '...no half-written backup is left behind (' + fs.readdirSync(path.join(s.dir, 'backups')).filter((x) => !/\.json$/.test(x)).join(', ') + ')');
      await s.msg({});
      const r2 = await until(async () => { const x = await s.act(who, { type: 'bid', lot: 'L1', amt: nxt }, 'disk-move-' + name); return x.ok && x; }, 15000);
      ok(!!r2, '...the same bid goes through once there is room again');
      ok(!(await s.view(s.cm)).disk, '...and the page stops saying so');
      ok((await s.call('GET', '/api/me', li.token)).ok, '...the sign-in made meanwhile still works');
    }
    // the machine restarts with the disk still full: the room comes up and says so, instead of not coming up
    await s.kill(); fs.appendFileSync(rec, JSON.stringify({ at: Date.now(), by: { t: 'T2', c: 0 }, a: { type: 'chat', text: 'the last save missed this' } }) + '\n');
    for (const f of [{ full: 1 }, { ro: 1 }]) {
      const up = await s.start({ fault: f }); const v = up && await s.view(s.cm);
      ok(up && v, 'started with ' + (f.full ? 'the disk full' : 'the folder read-only') + ': the room is up' + (up ? '' : ': ' + s.out.slice(-300)));
      if (up) { ok((await s.act('T1', { type: 'chat', text: 'x' })).http === 503, '...a move is answered "didn\'t count"'); }
      await s.kill();
    }
    await s.start(); ok((await s.act('T1', { type: 'chat', text: 'all well' })).ok, 'and all is well once there is room'); await s.kill(); ok(s.verify(), 'the records rebuild it: ' + s.said);
    // nothing changes: no new backup every ten minutes, or fifty quiet hours would push the older ones out (the last 300 are kept)
    { const list = () => fs.readdirSync(path.join(s.dir, 'backups')).filter((x) => /^auction-/.test(x)); await s.start({ bk: 1000 }); await sleep(2300); const n0 = list().length; await sleep(2300); const n1 = list().length;
      await s.act('T1', { type: 'max', pid: 'p33', amt: 200 }); await sleep(2300); const l2 = list(), n2 = l2.length; ok(n1 === n0 && n2 === n0 + 1 && /-own\.json$/.test(l2.sort().pop()), 'a quiet auction makes no more backups; a max bid nobody sees makes one, marked as the team\'s own: ' + [n0, n1, n2]);
      // the 301st pushes out the oldest, never the newest
      const mine = list(), old = Array.from({ length: 310 }, (x, i) => 'auction-2001-01-01T00-00-00-' + String(i).padStart(3, '0') + 'Z-v1.json'); old.forEach((x) => fs.writeFileSync(path.join(s.dir, 'backups', x), '{}'));
      const made = (await s.call('POST', '/api/backup-now', s.cm)).file, l3 = list(), stay = 300 - mine.length - 1;
      ok(l3.length === 300 && l3.includes(made) && mine.every((x) => l3.includes(x)) && old.every((x, i) => l3.includes(x) === i >= old.length - stay), 'the last 300 backups are kept, the oldest go first: ' + l3.length + ', from ' + l3.sort()[0]); await s.kill(); }
    // no room for longer than the pause after an outage: nobody could bid meanwhile, so the clocks stopped when it began
    await s.start({ pause: 5 }); await s.act('cm', { type: 'cm.resume' }); await s.act('cm', { type: 'cm.clock', lot: 'L1', secs: 60 }); await s.msg({ full: 1 }); const t0 = Date.now(); await s.act('T1', { type: 'chat', text: 'x' }); await sleep(5600); await s.msg({});
    const pv = await until(async () => { const x = await s.view(s.cm); return x.paused && x; }, 5000), L = pv && pv.lots.find((x) => x.id === 'L1');
    ok(pv && /couldn't save to its disk/.test(pv.paused.why) && Math.abs(pv.paused.at - t0) < 700 && L && L.ends - pv.paused.at > 59000 && L.ends - pv.paused.at <= 61000, 'a disk full for longer than the limit: the auction is paused from the moment it filled up: ' + (pv ? pv.paused.why + ', ' + Math.round((L.ends - pv.paused.at) / 1000) + ' s left of 60' : 'not paused'));
    await s.kill(); ok(s.verify(), 'the records rebuild it: ' + s.said);
    // one file operation fails part way through a restore, a test started over, a setup: refused, everything is as it was, and it goes on
    const z = await auction('disk/two', { test: true, bots: false }), bk = (await z.call('POST', '/api/backup-now', z.cm)).file; await z.act('T1', { type: 'bid', lot: 'L1', amt: 150 });
    for (const [what, p, b] of [['a restore', '/api/restore', { file: bk }], ['a test started over', '/api/test-reset', {}], ['a setup', '/api/setup', { key: z.key, setup: Object.assign(doc(), { id: 'second' }), confirm: 'START OVER', commishPassword: CPW }]]) {
      const bad = [], steps = p === '/api/setup' ? [2, 5, 8, 11, 14, 17, 20, 999] : Array.from({ length: 60 }, (x, i) => i + 1); let n = 0, r = null;   // (ten setups in 15 minutes is the limit)
      for (const k of steps) {
        const a = await z.view(z.cm); await z.msg({ fail: k }); r = await z.call('POST', p, z.cm, b); const at = (await z.msg({ ops: 1 })).list[k - 1]; await z.msg({}); if (r.ok) break;
        n++; const c = await z.view(z.tok.T1), m = await z.act(TEAMS[k % 4], { type: 'max', pid: 'p20', amt: 200 + 10 * k });
        if (r.http !== 503 || !c || c.v !== a.v || c.lots.length !== a.lots.length || !m.ok || !z.verify()) bad.push(k + ' (' + at + '): ' + JSON.stringify([r.http, c && c.v, a.v, m.err, z.said]));
      }
      ok(r.ok && n >= 7 && !bad.length, what + ' where the disk fails once, ' + n + ' different places: nothing is changed and the auction goes on ' + bad.slice(0, 3).join('; '));
      if (p === '/api/restore') { await z.act('cm', { type: 'cm.resume' }); await z.act('T1', { type: 'bid', lot: 'L1', amt: 150 }); }
    }
    await z.kill(); ok(z.verify(), '...and the records rebuild it: ' + z.said);
  },
  // ---------------------------------------------------------------- at home: the internet is gone, the server isn't (--check-address)
  async contact() {
    const front = PORT + 7, world = PORT + 8; let mode = '', up = null, w = null;   // front: what makes the public address; world: something out there that answers
    const F = http.createServer((q, r) => {
      if (mode === 'gone') return q.socket.destroy(); if (mode === 'other') return r.end('{"server":"dynasty-puck-auction"}');
      const o = http.request({ host: '127.0.0.1', port: PORT + 6, path: q.url, method: q.method, headers: Object.assign({}, q.headers, { 'x-forwarded-for': q.headers['x-from'] || '100.101.102.103' }) }, (x) => { r.writeHead(x.statusCode, x.headers); x.pipe(r); }); o.on('error', () => q.socket.destroy()); q.pipe(o);
    }); await new Promise((r) => F.listen(front, '127.0.0.1', r));
    const net = (on) => new Promise((r) => { if (on) { w = require('net').createServer((c) => { c.on('error', () => {}); c.resume(); }).listen(world, '127.0.0.1', r); } else { w.close(); r(); } }); await net(true);
    const args = ['--host', '127.0.0.1', '--trust-proxy', '--check-address', 'http://127.0.0.1:' + front, '--check-outside', '127.0.0.1:' + world], opt = { pause: 5, args };
    const s = await auction('contact', null, opt), away = async () => (await s.call('GET', '/api/status')).away, lot = async (id) => (await s.view(s.cm)).lots.find((l) => l.id === id), clock = (id, secs) => s.act('cm', { type: 'cm.clock', lot: id, secs });
    await clock('L1', 2); const t1 = Date.now(); ok(await until(async () => !(await lot('L1')), 8000) && Date.now() - t1 < 4500, 'with the internet there, a player is sold when his clock runs out (' + (Date.now() - t1) + ' ms after 2 s were set)');
    await clock('L2', 3); const t2 = Date.now(); await net(false); ok(!!await until(away, 12000) && /NOBODY CAN REACH THE ROOM since .*: this computer has no internet/.test(s.out), 'the internet is gone, though the computer still reaches its own address: the window says so: ' + s.out.slice(-200));
    await sleep(6000); const r = await s.act('cm', { type: 'cm.clock', lot: 'L3', secs: 9 }); ok(!!await lot('L2') && !r.ok && /no contact/.test(r.err), '...nobody is sold, and nothing counts that the others couldn\'t see: ' + r.err);
    await net(true); let v = await until(async () => { const x = await s.view(s.cm); return x.paused && x; }, 9000), L = v && v.lots.find((l) => l.id === 'L2');
    ok(v && /had no internet for \d+ seconds/.test(v.paused.why) && L && L.ends > v.paused.at && v.paused.at < t2 + 3000 && v.paused.back > v.paused.at + 5000, '...back: paused from the moment it went, and he has the time he had left: ' + (v && v.paused.why)); ok(!(await away()), '...and the status says all is well');
    // the computer restarts while the internet is gone: still from the moment it went
    await s.act('cm', { type: 'cm.resume' }); await clock('L2', 3); const t3 = Date.now(); mode = 'gone'; ok(!!await until(away, 12000) && /the internet is there, but \S+ doesn't lead here/.test(s.out) && /signed in\? Until it's back/.test(s.out), 'only the address is gone: that is what it says, as a sentence: ' + s.out.slice(-250)); await sleep(3000); await s.kill(); await s.start(opt); await sleep(2500);
    ok(!!await lot('L2'), 'restarted meanwhile: he still isn\'t sold'); mode = ''; v = await until(async () => { const x = await s.view(s.cm); return x.paused && x; }, 9000); L = v && v.lots.find((l) => l.id === 'L2');
    ok(v && L && L.ends > v.paused.at && v.paused.at < t3 + 3000, '...and he has his time, from before both');
    // somebody out there gets through: that is contact enough, whatever the look says
    await s.act('cm', { type: 'cm.resume' }); await net(false); const iv = setInterval(() => fetch('http://127.0.0.1:' + front + '/api/hello', { headers: { 'x-from': '203.0.113.9' } }).catch(() => {}), 300); await sleep(700); await clock('L3', 2); ok(!!await until(async () => !(await lot('L3')), 9000) && !(await s.view(s.cm)).paused, 'a visitor gets through while the look outside fails: the auction goes on'); clearInterval(iv); await net(true);
    await until(async () => !(await away()), 9000); mode = 'other'; await clock('L4', 1); ok(!!await until(() => /leads to another computer that runs an auction room/.test(s.out), 9000) && !!await lot('L4'), 'the address leads to another computer\'s room: it says so, and sells nobody');
    mode = ''; await until(async () => (await s.view(s.cm)).paused || !(await lot('L4')), 9000); await s.kill(); ok(s.verify(), 'the records rebuild it: ' + s.said); F.closeAllConnections(); F.close(); w.close();
    // a Windows PC: a file another program has open for a moment, and no `sh` for the copy command
    const log = path.join(ROOT, 'contact', 'cmd.txt'), shell = path.join(ROOT, 'contact', 'cmd'); if (!W.WIN) fs.writeFileSync(shell, '#!/bin/sh\necho "$@" "$AUCTION_BACKUP" >> "' + log + '"\n', { mode: 0o755 });   // (its stand-in; on Windows its own)
    await s.start({ fault: { win: 1 }, args: ['--backup-cmd', W.WIN ? 'echo copy it %AUCTION_BACKUP%>> "' + log + '"' : 'copy it'], env: W.WIN ? {} : { comspec: shell } }); await s.act('cm', { type: 'cm.resume' }); await s.msg({ busy: 4 }); await s.act('T1', { type: 'max', pid: 'p44', amt: 200 }); const pw = await s.call('POST', '/api/team-password', s.cm, { team: 'T4' });
    ok(pw.ok && !/not saved/.test(s.out), 'a file that is busy for a moment is saved a moment later: ' + (s.out.match(/.*not saved.*/) || ['no complaint'])[0]);
    const bk = (await s.call('POST', '/api/backup-now', s.cm)).file; ok(!!await until(() => fs.existsSync(log) && fs.readFileSync(log, 'utf8').includes(bk), 4000) && /copy it/.test(fs.readFileSync(log, 'utf8')), 'the copy command runs in the PC\'s own shell'); await s.kill();
  },
  // ---------------------------------------------------------------- files damaged on the disk
  async files() {
    const s = await auction('files'); await s.act('T1', { type: 'bid', lot: 'L1', amt: 150 }); await s.act('T3', { type: 'max', pid: 'p2', amt: 900 });
    await s.call('POST', '/api/backup-now', s.cm); await s.act('T2', { type: 'chat', text: 'since the backup' }); await s.kill();
    const want = J(path.join(s.dir, 'state.json')), strip = (x) => { x = JSON.parse(JSON.stringify(x)); delete x._rn; return JSON.stringify(x); };
    const each = async (name, spoil, chk) => {
      const d = path.join(ROOT, 'files', 'f-' + name.replace(/\W+/g, '')); copyDir(s.dir, d); spoil(d); const r = server(d);
      if (!ok(await r.start(), name + ': the server comes up: ' + r.out.slice(-400))) return;
      r.tok = s.tok; r.cm = s.cm; await chk(r, d); await r.kill(); fs.rmSync(d, { recursive: true, force: true });
    };
    const same = async (r, name) => {
      const v = await r.view(s.cm), log = v && (await r.call('GET', '/api/log?after=0', s.cm)).log;
      ok(v && v.v >= want.v && v.lots.length === want.lots.length && v.lots.find((l) => l.id === 'L1').bid === 150 && log.some((e) => e.x === 'since the backup') && !v.paused, name + ': nothing lost, still running');
      ok(!!v && (await r.view(s.tok.T3)).my.maxes.p2 === 900, name + ': max bids are there');
      ok((await r.call('POST', '/api/act', s.tok.T1, { a: { type: 'chat', text: 'on we go' } })).ok, name + ': and goes on'); await r.kill(); ok(r.verify(), name + ': verifies after: ' + r.said);
    };
    const st = (d) => path.join(d, 'state.json'), rc = (d) => path.join(d, 'records.jsonl');
    await each('state.json empty', (d) => fs.writeFileSync(st(d), ''), (r) => same(r, 'state.json empty'));
    await each('state.json cut in half', (d) => fs.writeFileSync(st(d), fs.readFileSync(st(d), 'utf8').slice(0, 900)), async (r, d) => { await same(r, 'state.json cut in half'); ok(fs.readdirSync(d).some((x) => /^state\.json\.bad-/.test(x)), 'the damaged file is kept aside'); });
    await each('state.json gone', (d) => fs.unlinkSync(st(d)), (r) => same(r, 'state.json gone'));
    await each('records.jsonl behind state.json', (d) => { const l = fs.readFileSync(rc(d), 'utf8').trim().split('\n'); fs.writeFileSync(rc(d), l.slice(0, -2).join('\n') + '\n'); }, (r) => same(r, 'records.jsonl behind state.json (a power cut, a copy made while running)'));
    await each('records.jsonl gone', (d) => fs.unlinkSync(rc(d)), (r) => same(r, 'records.jsonl gone'));
    await each('base.json gone', (d) => fs.unlinkSync(path.join(d, 'base.json')), async (r, d) => {
      await same(r, 'base.json gone'); await r.start(); await r.call('POST', '/api/act', s.tok.T1, { a: { type: 'chat', text: 'and on' } }); await r.kill();
      const n = fs.readdirSync(d).filter((x) => /^records-aside-/.test(x)).length; ok(n === 1 && r.verify(), 'base.json gone: the records start again once, not at every move or start (' + n + '); ' + r.said);
    });
    // state.json gone and a record in the middle damaged: as it was just before that one, and the records start again from there
    await each('state.json gone, a record damaged', (d) => { fs.unlinkSync(st(d)); const l = fs.readFileSync(rc(d), 'utf8').trim().split('\n'); l[l.length - 2] = l[l.length - 2].slice(0, 40); fs.writeFileSync(rc(d), l.join('\n') + '\n'); }, async (r) => {
      const v = await r.view(s.cm), log = (await r.call('GET', '/api/log?after=0', s.cm)).log; ok(v && v.lots.find((l) => l.id === 'L1').bid === 150 && !log.some((e) => e.x === 'since the backup'), 'state.json gone and a record damaged: the auction as it was just before that record');
      ok(v && v.paused && /^A damaged file cost the last 2 changes/.test(v.paused.why) && v.v > want.v && v.rid !== want.rid, '...paused, saying what is gone, and every open room starts over: ' + JSON.stringify(v && [v.paused, v.v, want.v, v.rid]));
      { const x = await r.call('POST', '/api/act', s.cm, { a: { type: 'cm.resume', minSecs: 60 } }), w = await r.view(s.cm); ok(x.ok && !w.paused, '...until the commissioner resumes: ' + x.err); }
      ok((await r.call('POST', '/api/act', s.tok.T1, { a: { type: 'chat', text: 'on we go' } })).ok, '...and it goes on'); await r.kill(); ok(r.verify(), '...and verifies: ' + r.said);
    });
    await each('alive empty', (d) => fs.writeFileSync(path.join(d, 'alive'), ''), (r) => same(r, 'alive empty'));
    await each('a torn last record', (d) => fs.appendFileSync(rc(d), '{"at":17'), (r) => same(r, 'a torn last record'));
    // both the state and its records damaged: the last backup, paused, saying so
    await each('state.json and base.json damaged', (d) => { fs.writeFileSync(st(d), '{'); fs.writeFileSync(path.join(d, 'base.json'), ''); }, async (r) => {
      const v = await r.view(s.cm); ok(v && v.paused && /^Restored from a backup/.test(v.paused.why) && v.lots.find((l) => l.id === 'L1').bid === 150, 'state.json and base.json damaged: the last backup, paused (' + (v && v.paused && v.paused.why) + ')');
    });
    // sign-ins and passwords
    await each('access.json damaged', (d) => fs.writeFileSync(path.join(d, 'access.json'), '{"teams":'), async (r) => { ok((await r.call('GET', '/api/me', s.tok.T1)).ok && (await r.call('POST', '/api/login', null, { team: 'T2', password: s.pw.T2 })).ok, 'access.json damaged: the copy in backups/ keeps every sign-in and password'); ok(fs.readdirSync(r.dir).some((x) => /^access\.json\.bad-/.test(x)), '...and the damaged file is kept aside'); });
    await each('access.json lost with its copy', (d) => { fs.unlinkSync(path.join(d, 'access.json')); try { fs.unlinkSync(path.join(d, 'backups', 'access-copy.json')); } catch (e) { /* none */ } }, async (r) => { await wayIn(r, 'access.json and its copy lost'); });
    await each('a commissioner who lost the password', () => {}, async (r, d) => { await r.kill(); ok(r.run('--new-commish-password') === 0, '--new-commish-password: ' + r.said); r.out0 = r.said; await r.start(); const pw = (/PASSWORD: (\S+)/.exec(r.out0) || [])[1], li = await r.call('POST', '/api/login', null, { team: '*commish*', password: pw || '' }); ok(li.ok, 'a lost commissioner password: the new one works'); ok((await r.call('GET', '/api/me', s.tok.T1)).ok, '...and the teams stay signed in'); });
  },
  // ---------------------------------------------------------------- another machine
  async move() {
    const s = await auction('move'); await s.act('T1', { type: 'bid', lot: 'L1', amt: 170 }); await s.call('POST', '/api/backup-now', s.cm);
    // the folder copied while the server runs and is busy (records first, the state after: the state is ahead)
    const d2 = path.join(ROOT, 'move', 'm2'); fs.mkdirSync(d2);
    for (const f of ['access.json', 'alive', 'base.json', 'records.jsonl']) fs.copyFileSync(path.join(s.dir, f), path.join(d2, f));
    await s.act('T2', { type: 'chat', text: 'while it was copied' }); fs.copyFileSync(path.join(s.dir, 'state.json'), path.join(d2, 'state.json'));
    await s.kill(); const b = server(d2); await b.start(); const v = await b.view(s.tok.T1);
    ok(v && v.lots.find((l) => l.id === 'L1').bid === 170 && (await b.call('GET', '/api/log?after=0', s.cm)).log.some((e) => e.x === 'while it was copied'), 'a folder copied while running: the auction and the sign-ins came along');
    ok((await b.call('POST', '/api/act', s.tok.T3, { a: { type: 'bid', lot: 'L1', amt: 180 } })).ok, '...bidding goes on there'); await b.kill(); ok(b.verify(), '...and verifies: ' + b.said);
    // the machine is lost: only its backups folder (the off-machine copies) is left. Rooms are still open on a later version
    const live = v.v + 60, d3 = path.join(ROOT, 'move', 'm3'); fs.mkdirSync(d3); copyDir(path.join(s.dir, 'backups'), path.join(d3, 'backups'));
    const c = server(d3); ok(c.run('--restore', 'latest') === 0, '--restore latest from a copied backups folder: ' + c.said); await c.start();
    const w = await c.view(s.tok.T1); ok(w && w.paused && w.lots.find((l) => l.id === 'L1').bid === 170, 'only the backups left: the auction is back, paused, and the teams are still signed in');
    ok(w && w.v > live, '...under a version newer than any open room has (' + (w && w.v) + ')'); await c.kill();
    // and with one backup file only, no sign-ins: a way in for the commissioner, then for the teams
    const d4 = path.join(ROOT, 'move', 'm4'), one = path.join(ROOT, 'one.json'), f1 = fs.readdirSync(path.join(s.dir, 'backups')).filter((x) => /^auction-/.test(x)).pop();
    fs.mkdirSync(d4); fs.copyFileSync(path.join(s.dir, 'backups', f1), one); const e = server(d4); ok(e.run('--restore', one) === 0, 'a restore from one file on a new machine'); e.pre = e.said; await e.start(); await wayIn(e, 'one backup file on a new machine'); await e.kill();
    // the new machine's server was started once before the copies were put in (what anybody does first): its own files, with nobody in them, don't
    // hide the copied sign-ins and alerts (until 2026-12-26 all fourteen teams needed a new password)
    const d5 = path.join(ROOT, 'move', 'm5'); fs.mkdirSync(d5); const n = server(d5); await n.start(); const k5 = (/SETUP KEY: (\S+)/.exec(n.out) || [])[1]; await n.kill('SIGTERM'); copyDir(path.join(s.dir, 'backups'), path.join(d5, 'backups'));
    fs.writeFileSync(path.join(d5, 'backups', 'alerts-copy.json'), JSON.stringify({ teams: { T1: { want: ['p9'] } } })); await n.start();
    ok(k5 && (await n.view(s.tok.T1)) && (await n.call('POST', '/api/login', null, { team: 'T2', password: s.pw.T2 })).ok && !/COMMISSIONER PASSWORD/.test(n.out), 'a new machine started once before the backups were copied in: every sign-in and password is there: ' + n.out.slice(0, 300));
    ok(J(path.join(d5, 'alerts.json')).teams.T1.want[0] === 'p9', '...and what each team had set for its alerts'); await n.kill();
    // --restore while the server runs on that folder would be undone by it: refused
    await s.start(); const rc = s.run('--restore', 'latest'); ok(rc !== 0 && /running/i.test(s.said), 'a restore while the server is running is refused (' + s.said.slice(0, 140) + ')');
    // (with players running out meanwhile: only the first one sells them. It looks at its clocks every 3 seconds here, so the second one would be there before it)
    await s.kill(); await s.start({ tick: 3000 }); await s.act('cm', { type: 'cm.resume' }); const upNow = (await s.view(s.cm)).lots; for (let i = 0; i < upNow.length; i++) await s.act('cm', { type: 'cm.clock', lot: upNow[i].id, secs: 2 + i });
    const twin = server(s.dir, { port: PORT + 9 }); await twin.start(); const gone = await Promise.race([twin.p.gone, sleep(30000)]);
    ok(gone && /another/i.test(twin.out), 'a second server on the same folder stops itself: ' + twin.out.slice(-160)); await twin.kill();
    await until(async () => !(await s.view(s.cm)).lots.length, 15000);
    ok((await s.act('T1', { type: 'chat', text: 'still me' })).ok, '...the first one carries on'); await s.kill();
    ok(s.verify(), '...and it changed nothing in the first one\'s records (' + upNow.length + ' players were sold meanwhile): ' + s.said);
    await s.start(); ok((await s.call('GET', '/api/log?after=0', s.cm)).log.filter((e) => e.x === 'still me').length === 1, '...whose last move counts once after its next start'); await s.kill();
    // the folder may hold the backups of a test held there earlier, a newer one even: never into the real auction
    const bk = path.join(s.dir, 'backups'), T = JSON.parse(fs.readFileSync(path.join(bk, f1), 'utf8')); T.settings.test = true; fs.writeFileSync(path.join(bk, 'auction-2099-01-01T00-00-00-v9.json'), JSON.stringify(T));
    ok(s.run('--restore', 'auction-2099-01-01T00-00-00-v9.json') !== 0 && /test auction/.test(s.said), 'a test auction\'s backup is refused in the real one: ' + s.said.slice(0, 140));
    ok(s.run('--restore', 'latest') === 0 && !/2099/.test(s.said), '...and "latest" takes the latest real one: ' + s.said.slice(0, 140));
  },
  // ---------------------------------------------------------------- the machine's clock, a frozen machine
  async clock() {
    const ice = await W.freezer();   // (ready before the clocks are short)
    const s = await auction('clock', null, { pause: 5 }); const T0 = Date.now(); await s.act('cm', { type: 'cm.clock', lot: 'L1', secs: 1800 }); await sleep(250);
    const left = (v) => Math.round((v.lots.find((l) => l.id === 'L1').ends - (v.paused ? v.paused.at : v.now)) / 1000);
    // what a 30-minute clock has left by now: 1800 s less, at most, the real seconds since (a busy machine takes its time)
    const kept = (v) => left(v) <= 1801 && left(v) >= 1798 - (Date.now() - T0) / 1000;
    await s.msg({ skew: 3600e3 }); await sleep(400); let v = await s.view(s.cm);
    ok(v.lots.length === 6 && v.done.length === 0 && v.paused && v.paused.auto === 1, 'the clock jumps an hour ahead: nothing is sold, the auction pauses itself');
    ok(v.paused && /clock/.test(v.paused.why) && !v.paused.back, '...and says it was the clock: ' + (v.paused && v.paused.why));
    ok(kept(v), '...each lot keeps the time it had left (' + left(v) + ' s of 1800)');
    ok((await s.act('cm', { type: 'cm.resume' })).ok && kept(await s.view(s.cm)), '...and runs on from there once resumed');
    await s.msg({ skew: 0 }); await sleep(400); v = await s.view(s.cm);
    ok(v.paused && /back/.test(v.paused.why) && kept(v), 'the clock jumps an hour back: paused, each lot keeps its time (' + left(v) + ' s; ' + (v.paused && v.paused.why) + ')');
    await s.act('cm', { type: 'cm.resume' }); v = await s.view(s.cm); ok(!v.paused && kept(v), '...resumed: ' + left(v) + ' s left');
    ok((await s.act('T2', { type: 'bid', lot: 'L3', amt: 500 })).ok, '...and takes bids');
    // a few seconds either way (the machine setting its clock) is nothing
    await s.msg({ skew: 3000 }); await sleep(300); await s.msg({ skew: 0 }); await sleep(300); ok(!(await s.view(s.cm)).paused, 'a clock set right by three seconds pauses nothing');
    // a clock of a few seconds on L2. On a machine so busy that the answer alone takes most of them it's set again, or he
    // would be sold, rightly, before anything is frozen (2026-12-23)
    const quick = async (secs) => { let t; for (let i = 0; i < 5; i++) { t = Date.now(); await s.act('cm', { type: 'cm.clock', lot: 'L2', secs }); if (Date.now() - t < secs * 300) break; await s.act('cm', { type: 'cm.clock', lot: 'L2', secs: 1800 }); } return t; };
    // frozen (a laptop asleep, a machine moved by its host): as after an outage
    const f0 = await quick(10), f1 = Date.now(); await ice.stop(s.p); await sleep(6500); await ice.go(s.p); const f2 = Date.now(); await sleep(400); v = await s.view(s.cm);
    const sold = v.done[0] ? ', sold ' + (v.done[0].soldAt - f0) + ' ms after the clock was set; frozen from ' + (f1 - f0) + ' to ' + (f2 - f0) : '';
    ok(v.paused && v.paused.back && v.done.length === 0, 'frozen for 6.5 s with a 5 s limit: paused at the moment it froze (' + (v.paused && v.paused.why) + ')' + sold);
    await s.kill(); ok(s.verify(), 'the records rebuild it: ' + s.said);
    // seconds, not minutes, with a live evening's clocks (a rented machine moved by its host, its clock set right): nobody could
    // bid meanwhile, so nobody is sold in it. As after a restart: the clocks go straight on, at least 15 s on each
    await s.start({ pause: 60 }); await s.act('cm', { type: 'cm.resume' });
    for (const [what, go, says] of [['frozen for 6 s', async () => { await ice.stop(s.p); await sleep(6000); await ice.go(s.p); }, /was away for \d+ seconds: the clocks stood still meanwhile$/],
      ['the clock 20 s ahead at once', () => s.msg({ skew: 20e3 }), /'s clock jumped ahead \d+ seconds: the clocks stood still meanwhile$/]]) {
      const n0 = (await s.view(s.cm)).done.length, q0 = await quick(5), q1 = Date.now(); await go(); const q2 = Date.now(); await sleep(400); v = await s.view(s.cm); const q3 = Date.now();
      const L = v.lots.find((l) => l.id === 'L2'), lg = (await s.call('GET', '/api/log?after=0', s.cm)).log, e = lg.filter((x) => x.k === 'pause').pop(), back = lg.filter((x) => x.k === 'resume').pop();
      ok(L && L.ends - back.at > 14900 && v.done.length === n0 && !v.paused && says.test(e.x), what + ' with 5 s on a player: he isn\'t sold, and the clocks go on (' + (L ? Math.round((L.ends - back.at) / 1000) + ' s left when they did' : 'sold') + '; ' + e.x + ')') || console.log('  (ms after the clock was set: answered ' + (q1 - q0) + ', done ' + (q2 - q0) + ', looked ' + (q3 - q0) + '; ' + v.lots.map((x) => x.id + ' ' + (x.ends - q0)).join(', ') + '; ' + lg.slice(-9).map((x) => (x.at - q0) + ' ' + x.k + ' ' + (x.lot || x.pid || '')).join(', ') + ')');
      await s.act('cm', { type: 'cm.clock', lot: 'L2', secs: 1800 });
    }
    // the same for a turn: long clocks on the players up, seconds on the team whose turn it is to put one up
    { const tr = async (t) => (await s.act('cm', { type: 'cm.turn', team: t })).ok, n0 = Date.now(), set = (await s.act('cm', { type: 'cm.settings', patch: { nomMode: 'turns', nomSecs: 10 }, force: true })).ok && await tr('T3');
      await ice.stop(s.p); await sleep(11e3); await ice.go(s.p); ice.end(); await sleep(400); v = await s.view(s.cm); const back = (await s.call('GET', '/api/log?after=0', s.cm)).log.filter((x) => x.k === 'resume').pop();
      ok(set && v.turn && v.order[v.turn.i] === 'T3' && back.at > n0 && v.turn.ends - back.at > 9900, 'frozen for 11 s with 10 s on a turn: the team still has it, all of it: ' + JSON.stringify([set, v.turn && v.order[v.turn.i], v.turn && Math.round((v.turn.ends - back.at) / 1000)]));
      await s.act('cm', { type: 'cm.settings', patch: { nomMode: 'tokens', nomSecs: 0 }, force: true }); }
    await s.msg({ skew: 0 }); await sleep(300); await s.kill(); ok(s.verify(), 'the records rebuild it after those: ' + s.said);
    // killed hard and started again on another machine (`alive` names a process nobody can ask about): for 11 seconds it sells nobody by itself, in case the
    // other one still runs. Nobody loses by it: a bid in that time counts and brings the clocks back, and one after a clock's end is refused as ever
    { await s.start({ pause: 60 }); await s.act('cm', { type: 'cm.resume' }); const f = path.join(s.dir, 'alive'), at = Date.now(); while (Date.now() - parseFloat(fs.readFileSync(f, 'utf8')) > 9000 && Date.now() - at < 15000) await sleep(100);
      await quick(6); await s.kill(); const k0 = Date.now(); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/ \d+@.*$/, ' 7@another-machine')); await sleep(4000); await s.start({ pause: 60 }); await sleep(3000);
      const seen = (await s.call('POST', '/api/since', s.tok.T2, { tag: '', seq: 0 })).view.lots.find((l) => l.id === 'L2'), b = await s.act('T2', { type: 'bid', lot: 'L2', amt: seen.bid + 10 }); v = await s.view(s.cm); const L = v.lots.find((l) => l.id === 'L2');
      ok(Date.now() - k0 > 6500 && b.ok && L && L.by === 'T2' && L.ends - v.now > 13000, 'back on another machine with his clock run out meanwhile: he isn\'t sold, a bid counts and his clock runs again: ' + JSON.stringify([b.err || 'ok', L && Math.round((L.ends - v.now) / 1000)]));
      await s.act('cm', { type: 'cm.clock', lot: 'L2', secs: 1800 }); await s.act('cm', { type: 'cm.pause' }); await s.kill(); ok(s.verify(), 'the records rebuild it after that: ' + s.said); }
    // the clock was changed while the server was down
    await s.start({ pause: 5 }); await s.act('cm', { type: 'cm.resume' }); await s.kill(); await s.start({ pause: 5, fault: { skew: -3600e3 } }); v = await s.view(s.cm);
    ok(v.paused && /clock/.test(v.paused.why) && left(v) > 1700, 'started with the clock an hour behind: paused, nothing gains or loses an hour (' + left(v) + ' s)'); await s.kill();
    // an auction waiting to open by itself doesn't open on a clock that jumped
    const o = server(copyDir(s.dir, path.join(ROOT, 'clock', 'open'))); await o.start({ pause: 5 }); const key = s.key;
    const su = await o.call('POST', '/api/setup', s.cm, { key, confirm: 'START OVER', setup: doc({ startAt: Date.now() + 1800e3 }), commishPassword: CPW }); await sleep(300);
    await o.msg({ skew: 3600e3 }); await sleep(500); v = await o.view(su.token); ok(v.status === 'setup', 'an opening half an hour away doesn\'t happen because the clock jumped an hour (' + v.status + ')'); await o.kill();
  }
};
// no password file at all: the server (or the restore) prints a new commissioner password, who then makes the teams' ones
async function wayIn(r, name) {
  const txt = (r.pre || '') + '\n' + r.out, pw = (/COMMISSIONER PASSWORD: (\S+)/.exec(txt) || [])[1];
  if (!ok(!!pw, name + ': a new commissioner password is printed: ' + txt.slice(-300))) return;
  const li = await r.call('POST', '/api/login', null, { team: '*commish*', password: pw }); ok(li.ok, name + ': it signs the commissioner in (' + (li.err || 'ok') + ')');
  const np = await r.call('POST', '/api/team-password', li.token, { team: 'T1' }), t = await r.call('POST', '/api/login', null, { team: 'T1', password: np.password || '' });
  ok(np.ok && t.ok, name + ': the commissioner makes a team a new password and it works (' + (np.err || t.err || 'ok') + ')');
}
(async () => {
  const one = async (k) => {
    if (ONLY && ONLY.split(',').indexOf(k) < 0) return;
    const t0 = Date.now(), f0 = fail; try { await parts[k](); } catch (e) { ok(false, k + ' stopped: ' + (e.stack || e)); }
    console.log('  ' + k + ': done (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)' + (fail === f0 ? '' : ', with failures above'));
  };
  await Promise.all([one('points'), one('clock'), one('move').then(() => one('disk')), one('files').then(() => one('random')).then(() => one('again'))]);   // (most of it is waiting)
  await one('contact');   // (alone: its stand-in for the outside world lives in this process, which the others hold up for seconds)
  fs.rmSync(ROOT, { recursive: true, force: true });
  console.log((fail ? '❌' : '✅') + ' auction server, bad days: ' + pass + ' checks passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
