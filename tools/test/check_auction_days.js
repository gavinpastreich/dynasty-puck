#!/usr/bin/env node
/* A three-day slow auction on the real auction server (tools/auction-server/server.js), start to finish in about a minute: the
   server runs on a clock this test moves (auction_fast_clock.js), with every timer at its normal setting (backups every 10 minutes,
   emails at most every 10 minutes, the 60-second outage pause); only the clock's own tick is every 20 seconds instead of 1.

   Next summer's setup as the setup page builds it, 14 simulated managers (auction_bots.js) over HTTP, notifications and emails
   to stand-ins (auction_test_fakes.js). Beside the server the same auction is played on the rules engine alone, and after every
   look at the room the server has to show each team exactly the same.
   - the contract-call reminder a day before, then the auction opens by itself at its opening time
   - every "outbid" and "you won" goes to the right team's phone, once, at once; emails come within 11 minutes, 10 apart, and
     only say what's still true
   - nothing closes between midnight and 8 AM, on any night
   - a crash (20 seconds) loses nothing and pauses nothing; the server off for 25 minutes pauses it until the commissioner resumes
   - a backup within 11 minutes of every change, each one a whole auction; one put back in another folder works
   - it runs down by itself, the commissioner ends it, and the records rebuild it exactly
   Usage: node tools/test/check_auction_days.js [--seed 2]   (ports 8930-8932, or DAYS_PORT) */
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process'), os = require('os');
const X = require(path.join(__dirname, 'auction_bots.js')), FK = require(path.join(__dirname, 'auction_test_fakes.js')), A = X.A;
const SERVER = path.join(__dirname, '..', 'auction-server', 'server.js'), CLOCK = path.join(__dirname, 'auction_fast_clock.js');
const argv = process.argv.slice(2), seed = +(argv[argv.indexOf('--seed') + 1] && argv.indexOf('--seed') >= 0 ? argv[argv.indexOf('--seed') + 1] : 1);
const PORT = +(process.env.DAYS_PORT || process.env.PORT || 8930), URL0 = 'http://127.0.0.1:' + PORT, FP = PORT + 1, MP = PORT + 2;
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-auction-days-')), H = 3600e3, DAY = 24 * H, MIN = 60e3, TICK = 20e3, ET = 'America/New_York';
const began = Date.now(), realNow = Date.now.bind(Date);
let pass = 0, fail = 0, proc = null, out = '', now = 0;
const ok = (c, m) => { if (c) pass++; else if (++fail <= 25) console.log('FAIL', m); };
// how long it was off, in words: days once it is days (a room left off since the test night said "down for 1321 hours", 2026-12-26)
{ const src = /^function howLong\(gap\).*$/m.exec(fs.readFileSync(path.join(__dirname, '..', 'auction-server', 'server.js'), 'utf8')), f = src && new Function('return ' + src[0].replace(/\/\/.*$/, ''))(); ok(f && f(20e3) === '20 seconds' && f(25 * MIN) === '25 minutes' && f(10 * H) === '10 hours' && f(1321 * H) === '55 days', 'how long it was off, in words: ' + (f && f(1321 * H))); }
const J = (x) => JSON.parse(JSON.stringify(x)), when = (ms) => new Date(ms).toISOString().slice(5, 19);
Date.now = () => now || realNow();   // the stand-ins check each message's times: on the server's clock

// ------------------------------------------------------------------ the server on the test's clock
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ARGS = ['--port', String(PORT), '--dir', DIR, '--tick-ms', String(TICK), '--push-hosts', '127.0.0.1:' + FP, '--vapid-subject', 'mailto:auction@example.test', '--site-url', 'https://site.example/dp'];
let phase = 0;   // when this run of the server started: it ticks every 20 seconds from there
async function start(at) {
  now = phase = at; out = '';
  proc = cp.spawn(process.execPath, ['-r', CLOCK, SERVER].concat(ARGS), { stdio: ['ignore', 'pipe', 'pipe', 'ipc'], env: Object.assign({}, process.env, { DP_TEST_CLOCK: String(at), AUCTION_SMTP: 'smtp://localhost:' + MP, AUCTION_MAIL_FROM: 'auction@example.test' }) });
  proc.stdout.on('data', (d) => { out += d; }); proc.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 200; i++) { try { if ((await fetch(URL0 + '/api/status')).ok) return; } catch (e) { /* not yet */ } if (proc.exitCode !== null) break; await wait(50); }
  throw new Error('the server did not start: ' + out);
}
const stop = (sig) => new Promise((r) => { proc.once('exit', r); proc.kill(sig); });
const tell = (m) => new Promise((r, j) => { const p = proc, off = () => j(new Error('the server stopped: ' + out.slice(-600))); p.once('exit', off); p.once('message', (x) => { p.off('exit', off); r(x); }); p.send(m); });
async function call(method, p, tok, b) {
  const h = {}; if (tok) h.Authorization = 'Bearer ' + tok; if (b) h['Content-Type'] = 'application/json';
  const r = await fetch(URL0 + p, { method, headers: h, body: b ? JSON.stringify(b) : undefined });
  let j; try { j = await r.json(); } catch (e) { j = {}; }
  j.status = r.status; return j;
}

(async function main() {
  // ---- the clock can't get onto a real auction's server
  const refused = (dir, env) => { const r = cp.spawnSync(process.execPath, ['-r', CLOCK, SERVER, '--port', String(PORT), '--dir', dir], { env: Object.assign({}, process.env, env), timeout: 20000, encoding: 'utf8' }); return r.status === 78 && /only for the tests/.test(r.stderr); };
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-auction-days-real-')); fs.writeFileSync(path.join(other, 'state.json'), '{}');
  ok(refused(other, { DP_TEST_CLOCK: '1800000000000' }), 'the test clock refuses a folder that already holds an auction');
  ok(refused(path.join(other, 'new'), { DP_TEST_CLOCK: '' }), 'the test clock refuses without its own setting');
  ok(refused(path.join(path.parse(other).root, 'auction-data'), { DP_TEST_CLOCK: '1800000000000' }), 'the test clock refuses a folder outside the temp folder');
  ok(!/fast_clock|TEST_CLOCK/i.test(fs.readFileSync(SERVER, 'utf8') + fs.readFileSync(path.join(path.dirname(SERVER), 'alerts.js'), 'utf8')), 'nothing in the server knows of the test clock');

  // ---- set up, sign in, alerts
  const PS = FK.pushService(FP, 'mailto:auction@example.test'), MS = FK.mailServer(MP); await PS.listen(); await MS.listen();
  const doc = X.setupNext(), y = +doc.settings.firstSeason.slice(0, 4), opens = Date.UTC(y, 6, 12, 14);   // 10 AM Eastern, a Monday or so in July
  Object.assign(doc.settings, { name: 'Three days', openSecs: 12 * 3600, extSecs: 6 * 3600, nomPerTeam: 3, startAt: opens, callsWho: 'teams', sleep: { on: true, from: 0, to: 480, tz: ET } });
  await start(opens - 26 * H);
  for (let i = 0; i < 200 && !/SETUP KEY: /.test(out); i++) await new Promise((r) => setTimeout(r, 50));   // (it can answer before its first lines arrive here)
  const key = (/SETUP KEY: (\S+)/.exec(out) || [])[1], su = await call('POST', '/api/setup', null, { key, setup: doc, commishPassword: 'commish-secret-1' });
  ok(su.ok, 'set up: ' + su.err);
  const cm = su.token, tok = {}, dev = {}, teams = doc.teams.map((x) => x.t);
  const push0 = teams.slice(0, 11), mail0 = [teams[1], teams[4], teams[11], teams[12]];   // 11 teams with phones, 4 with email, one with neither
  for (const t of teams) tok[t] = (await call('POST', '/api/login', null, { team: t, password: su.passwords[t] })).token;
  for (const t of push0) { dev[t] = PS.device(t); ok((await call('POST', '/api/alerts', tok[t], { sub: dev[t].sub })).web.on, t + ' turns notifications on'); }
  for (const t of mail0) {
    await call('POST', '/api/alerts', tok[t], { email: t.toLowerCase().replace(/\W/g, '') + '@example.com' });
    const code = (/: (\d{6})/.exec(MS.text(MS.mails[MS.mails.length - 1])) || [])[1]; ok((await call('POST', '/api/alerts', tok[t], { code })).mail.ok, t + ' turns email on');
  }
  MS.mails.length = 0;

  // ---- the same auction on the engine alone
  const file = (n) => fs.readFileSync(path.join(DIR, n), 'utf8'), recs = () => file('records.jsonl').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  let M = JSON.parse(file('base.json'));
  const nm = (t) => A.name(M, t), pn = (pid) => M.pool[pid].n, expect = [], changes = [];   // expect: what phones should have been told this step
  // one change on the engine, with what it should tell the teams
  function step(at, fn) {
    const lead = {}, v = M.v; M.lots.forEach((l) => { lead[l.id] = l.by; }); const d0 = new Set(M.done);
    const r = fn();
    if (M.v !== v || (r && r.ok)) changes.push(at);
    M.lots.forEach((l) => { const p = lead[l.id]; if (p && p !== l.by) expect.push({ at, t: p, lot: l.id, pid: l.pid, out: 1, b: '⚠️ Outbid on ' + pn(l.pid) + ': ' + nm(l.by) + ' leads at ' + A.fmtM(l.bid) + ', ends ' }); });
    M.done.forEach((d) => { if (!d0.has(d)) expect.push({ at, t: d.by, lot: d.id, pid: d.pid, won: 1, b: '✅ You won ' + pn(d.pid) + ' for ' + A.fmtM(d.bid) }); });
    return r;
  }
  const told = []; let got0 = PS.got.length, mBad = 0;
  // the phones' notifications of this step against what the engine says should have gone out
  async function phones() {
    await tell({ settle: 1 });
    const got = PS.got.slice(got0); got0 = PS.got.length;
    got.forEach((x) => { if (x.why.length && ++mBad < 5) ok(false, 'a notification the push service refuses: ' + x.why.join()); });
    const g = got.filter((x) => /^(⚠️ Outbid|✅ You won)/.test((x.msg || {}).body || '')).map((x) => x.name + '|' + x.msg.body), e = expect.filter((x) => dev[x.t]);
    e.forEach((x) => { const i = g.findIndex((b) => b.startsWith(x.t + '|' + x.b)); ok(i >= 0, when(x.at) + ' ' + x.t + ' should be told: ' + x.b); if (i >= 0) g.splice(i, 1); });
    ok(!g.length, 'told for no reason: ' + g.join(' // '));
    told.push(...expect.splice(0));
    return got;
  }
  async function to(at) {   // the clock moves on: the server on its own, the engine at the same ticks
    if (at <= now) return;
    for (let k = phase + (Math.floor((now - phase) / TICK) + 1) * TICK; k <= at; k += TICK) step(k, () => { A.tick(M, k); });
    now = at; await tell({ to: at }); await phones();
  }
  // everything the rules say a team sees, as the server sends it (what the server adds about itself, its time and its disk, is left out)
  const same = (v, t) => { const w = J(A.view(M, t)); return !!v && Object.keys(w).every((k) => JSON.stringify(v[k]) === JSON.stringify(w[k])); };
  const act = async (t, a, mid) => call('POST', '/api/act', t ? tok[t] : cm, { a, mid });
  // the server gives every move a time of its own, a millisecond after the one before when they come in the same one (server.js, act()), and this clock stands
  // still during a look: so does the copy here. That the times are really the server's is checked at the end, against its records
  let lastAt = 0;
  const mirror = (t, a) => step(now, () => { A.tick(M, now); lastAt = lastAt >= now && lastAt - now < 1000 ? lastAt + 1 : now; return A.apply(M, { at: lastAt, by: t ? { t, c: 0 } : { t: null, c: 1 }, a: J(a) }); });
  async function both(t, a) { const w = mirror(t, a), r = await act(t, a); ok(r.ok === w.ok, when(now) + ' the server ' + (r.ok ? 'took' : 'refused') + ' ' + JSON.stringify(a) + ': ' + (r.err || w.err)); return r; }

  // ---- before it opens: contract calls, the reminder a day before
  const mine = {}; M.calls.forEach((c) => { (mine[c.t] = mine[c.t] || []).push(c); });
  const early = Object.keys(mine).slice(0, 5); for (const t of early) for (const c of mine[t]) await both(t, { type: 'call', pid: c.id, y: c.proj });
  await to(opens - 24 * H + 2 * MIN);
  const due = teams.filter((t) => PS.bodies(t).some((b) => /contract calls? to make by .*10:00 AM/.test(b))), owes = push0.filter((t) => mine[t] && early.indexOf(t) < 0);
  ok(owes.length && due.join() === owes.join(), 'the contract-call reminder goes to the teams with calls to make: ' + due + ' / ' + owes);
  await to(opens - 5 * MIN); ok(M.status === 'setup', 'not open five minutes before');
  await to(opens + TICK); ok(M.status === 'live' && push0.every((t) => PS.bodies(t).some((b) => /The auction is open/.test(b))), 'it opens by itself at its opening time, and every phone hears');

  // ---- the auction
  const bots = X.makeBots(M, opens, { seed: 'days|' + seed, wrong: 0.05, queues: 0.4, tz: ET, never: [], away: { [teams[2]]: [[opens + 5 * H, opens + 40 * H]] } });
  const nextAt = {}; teams.forEach((t, i) => { nextAt[t] = bots.next(t, now + i); });
  const able = (t) => { const x = A.room(M, t); return x.spotsLeft >= 1 && A.capFor(M, t, '') >= M.settings.minBid; };
  const over = () => !M.lots.length && !teams.some((t) => able(t) && bots.targets(M, t, 1).length);
  let looks = 0, moves = 0, no = 0, views = 0, twice = 0, down = [], crash = opens + 22 * H, off = opens + 33.75 * H, resume = 0, quiet = 0; const rr = X.rng(X.hash('days' + seed));
  for (;;) {
    let at = Infinity, who = null; teams.forEach((t) => { if (nextAt[t] < at) { at = nextAt[t]; who = t; } });
    const next = A.nextDue(M); if (next && next + TICK < at) { at = next + TICK; who = null; }
    if (!next && !M.paused && over()) { if (quiet) break; quiet = 1; at = now + H; who = null; }
    [crash, off, resume].forEach((x) => { if (x && x <= at) { at = x; who = null; } });
    at = Math.ceil(at / 1000) * 1000;
    if (now > opens + 8 * DAY) { ok(false, 'it never runs down'); break; }
    await to(at); if (process.env.DAYS_LOG) console.error(when(now), Math.round((realNow() - began) / 1000) + ' s', who, M.lots.length, M.done.length, moves);
    if (crash && now >= crash) {   // killed, back 20 seconds later
      crash = 0; const v = M.v; await stop('SIGKILL'); await start(now + 20e3); down.push([now - 20e3, now]);
      ok(M.v === v && !/Paused/.test(out) && same((await call('GET', '/api/state', cm)).view, null), 'a crash and a restart 20 seconds later: nothing lost, not paused');
      mirrorTick();
    } else if (off && now >= off) {   // off for 25 minutes, over midnight UTC: the note says both days (2026-12-26)
      off = 0; const n = recs().length; await stop('SIGTERM'); const was = parseFloat(file('alive')), up = now + 25 * MIN; await start(up); down.push([up - 25 * MIN, up]);
      const r = recs().slice(n), p = r[r.length - 1]; ok(p && p.a && p.a.type === 'cm.pause' && p.a.auto && /down for 2[56] minutes \((\S+) 23:\d\d to (?!\1)\d{4}-\d\d-\d\d 00:\d\d UTC\)/.test(p.a.why) && p.at >= was && p.at <= was + TICK, 'off for 25 minutes: paused from the moment it stopped: ' + JSON.stringify(p));
      step(now, () => { r.forEach((x) => { if (x.tick) A.tick(M, x.at); else A.apply(M, J(x)); }); });
      ok(M.paused && same((await call('GET', '/api/state', cm)).view, null), '... with everything as it was'); mirrorTick();
      await tell({ settle: 1 }); ok(push0.every((t) => PS.bodies(t).filter((b) => /^⏸ The auction is paused: The auction server was down for 2[56] minutes \(from \w{3} \d+:\d\d\s[AP]M (?!UTC)[A-Z]{2,5}\)\. Clocks stopped when it went down; the commissioner resumes the auction$/.test(b)).length === 1), 'every phone hears, once, that it is paused, why and since when, in the league\'s own time: ' + (PS.bodies(push0[0]).filter((b) => /server was down/.test(b))[0] || ''));
      const nb = teams.find((t) => M.lots.some((l) => l.by !== t && A.capFor(M, t, l.pid) >= A.nextBid(M, l))), l = M.lots.find((q) => q.by !== nb); if (nb && l) ok(!(await both(nb, { type: 'bid', lot: l.id, amt: A.nextBid(M, l) })).ok, 'no bids while it is paused');
      const left = M.lots.map((q) => M.paused.rem[q.id]); resume = now + 40 * MIN; M._left = JSON.stringify(left);
    } else if (resume && now >= resume) {
      resume = 0; const want = JSON.parse(M._left); delete M._left; await both(null, { type: 'cm.resume' });
      ok(JSON.stringify(M.lots.map((q) => A.awakeBetween(M.settings, now, q.ends))) === JSON.stringify(want), 'resumed: every clock has the time it had when the server stopped');
      await phones(); ok(push0.every((t) => PS.bodies(t).some((b) => /running again/.test(b))), 'every phone hears it is running again');
    } else if (who) {
      const t = who, q = [], lead0 = {}; looks++;
      const st = await call('GET', '/api/state', tok[t]); step(now, () => { A.tick(M, now); }); views++;
      if (!same(st.view, t)) { ok(false, when(now) + ' ' + t + ' sees something else than the engine says'); break; }
      M.lots.forEach((l) => { lead0[l.id] = l.by; });
      const back = bots.look(M, t, now, (m) => { const w = mirror(t, m.a); q.push([m, w]); return w; });
      let last = null;
      for (const [m, w] of q) {
        const mid = 'move-' + moves + '-' + seed; last = await act(t, m.a, mid); moves++; if (!last.ok) no++;
        ok(last.ok === w.ok && (last.err || '') === (w.err || ''), when(now) + ' ' + t + ' ' + JSON.stringify(m.a) + ': the server says ' + (last.ok ? 'yes' : last.err) + ', the engine ' + (w.ok ? 'yes' : w.err)); if (m.bad) ok(!last.ok, 'a move the rules must refuse went through: ' + JSON.stringify(m.a));
        if (rr() < 0.05) { const z = await act(t, m.a, mid); twice++; ok(z.ok === last.ok && z.v === last.v, 'the same move sent twice (a lost answer) counts once'); }
      }
      if (last && !same(last.view, t)) { ok(false, when(now) + ' after its moves ' + t + ' sees something else than the engine says'); break; }
      nextAt[t] = Math.min(bots.next(t, now), back);
      M.lots.forEach((l) => { const p = lead0[l.id]; if (p && p !== l.by && p !== t) nextAt[p] = Math.min(nextAt[p], bots.alerted(p, now)); });
      await phones();
    }
    if (fail > 25) break;
  }
  function mirrorTick() { step(now, () => { A.tick(M, now); }); }

  // ---- the end
  await to(now + 15 * MIN);   // the last emails
  const end = now; ok((await both(null, { type: 'cm.end' })).ok && M.status === 'done', 'the commissioner ends it'); await phones(); ok(push0.every((t) => PS.bodies(t).some((b) => /The auction is over/.test(b))), 'every phone hears it is over');
  const sold = M.done.filter((d) => !d.ret && !d.void), lastSale = Math.max(...sold.map((d) => d.soldAt)), days = (lastSale - opens) / DAY;
  ok(sold.length >= 25 && days > 1.5 && days < 5, sold.length + ' sold in ' + days.toFixed(1) + ' days');
  const hour = new Intl.DateTimeFormat('en-US', { timeZone: ET, hour: 'numeric', hourCycle: 'h23' }), nights = new Set(told.map((x) => Math.floor((x.at - 4 * H) / DAY))).size;
  sold.forEach((d) => ok(+hour.format(d.soldAt) >= 8, pn(d.pid) + ' closed overnight, ' + when(d.soldAt)));
  const csv = await (await fetch(URL0 + '/api/results.csv', { headers: { Authorization: 'Bearer ' + cm } })).text(); ok(csv === A.resultsCsv(M), 'the results file is the engine\'s'); ok(csv.trim().split('\n').length === sold.length + 1, 'one row a sale');

  // ---- emails: each within 11 minutes, 10 apart, true when sent
  const wasDown = (a, b) => down.some((x) => x[0] <= b && x[1] >= a), log = M.log, sent = {}; let lines = 0;
  MS.mails.forEach((m) => { const t = mail0.find((q) => m.to === q.toLowerCase().replace(/\W/g, '') + '@example.com'); (sent[t] = sent[t] || []).push({ at: Date.parse((/^Date: (.*)$/m.exec(m.data) || [])[1]), text: MS.text(m) }); });
  mail0.forEach((t) => {
    const s = sent[t] || []; ok(s.length >= 2, t + ' got ' + s.length + ' emails');
    s.forEach((m, i) => {
      if (i) ok(m.at - s[i - 1].at >= 10 * MIN - 1000 || wasDown(s[i - 1].at, m.at), 'two emails to ' + t + ' ' + (m.at - s[i - 1].at) / MIN + ' minutes apart');
      m.text.split('\n').forEach((l) => {
        const o = /^⚠️ Outbid on (.*?): (.*) leads at (\$[\d.]+M), ends /.exec(l); if (!o) return; lines++;
        const b = log.filter((e) => /^(open|bid|auto|cm)$/.test(e.k) && pn(e.p) === o[1] && e.at <= m.at + 999), z = b[b.length - 1]; ok(z && nm(z.t) === o[2] && A.fmtM(z.a) === o[3], when(m.at) + ' ' + t + ' was emailed "' + l + '", but it was ' + (z && nm(z.t) + ' at ' + A.fmtM(z.a)));
      });
    });
    const day = {}; s.forEach((m) => { const k = new Date(m.at).toISOString().slice(0, 10); day[k] = (day[k] || 0) + 1; });
    told.filter((x) => x.t === t && x.at < end - 12 * MIN).forEach((x) => {
      const till = x.at + 11 * MIN + 1000; if (wasDown(x.at - MIN, till) || day[new Date(x.at).toISOString().slice(0, 10)] >= 40) return;
      if (x.out && (log.some((e) => e.l === x.lot && e.t === t && e.at >= x.at && e.at <= till && /^(bid|auto|sold)$/.test(e.k)))) return;   // back in front since: nothing to say
      ok(s.some((m) => m.at >= x.at && m.at <= till && m.text.indexOf(pn(x.pid)) >= 0), when(x.at) + ' no email to ' + t + ' about ' + x.b);
    });
  });
  ok(lines > 5, lines + ' outbid lines checked in the emails');

  // ---- backups
  const bdir = path.join(DIR, 'backups'), tm = (f) => Date.parse(f.replace(/^auction-(\d{4}-\d\d-\d\d)T(\d\d)-(\d\d)-(\d\d)-(\d{3})Z.*$/, '$1T$2:$3:$4.$5Z')), files = fs.readdirSync(bdir).filter((f) => !/-copy\.json$/.test(f)).sort(), at = files.map(tm), timed = files.filter((f) => /-v\d+\.json$/.test(f)).map(tm);
  timed.forEach((x, i) => { if (i) ok(x - timed[i - 1] >= 10 * MIN || wasDown(timed[i - 1], x), 'timed backups ' + (x - timed[i - 1]) / MIN + ' minutes apart'); });
  let late = 0; changes.filter((c) => c <= end - 12 * MIN && c >= at[0]).forEach((c) => { if (!at.some((x) => x >= c && x <= c + 11 * MIN) && !wasDown(c, c + 11 * MIN)) late++; }); ok(!late, late + ' changes with no backup within 11 minutes');
  ok(files.length > 60 && files.length <= 300, files.length + ' backups');
  files.forEach((f) => { let b = null; try { b = JSON.parse(fs.readFileSync(path.join(bdir, f), 'utf8')); } catch (e) { /* below */ } ok(b && b.teams.length === 14 && !A.audit(b).length, 'the backup ' + f + ' is whole'); });
  await stop('SIGTERM');
  const cli = (dir, ...a) => cp.spawnSync(process.execPath, ['-r', CLOCK, SERVER, '--dir', dir].concat(a), { env: Object.assign({}, process.env, { DP_TEST_CLOCK: String(now) }), encoding: 'utf8' });
  const ver = cli(DIR, '--verify'); ok(ver.status === 0, 'the records rebuild the auction exactly: ' + ver.stdout + ver.stderr);
  const R = JSON.parse(file('base.json')); recs().forEach((x) => { if (x.tick) A.tick(R, x.at); else A.apply(R, x); }); ok(JSON.stringify(J(A.view(R, null))) === JSON.stringify(J(A.view(M, null))), '... and the engine\'s own auction beside it is the same');
  const D2 = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-auction-days-')), mid = files[Math.floor(files.length / 2)]; fs.writeFileSync(path.join(D2, 'TEST-CLOCK'), ''); fs.mkdirSync(path.join(D2, 'backups')); fs.copyFileSync(path.join(bdir, mid), path.join(D2, 'backups', mid));
  const rs = cli(D2, '--restore', mid), vr = cli(D2, '--verify'), S2 = JSON.parse(fs.readFileSync(path.join(D2, 'state.json'), 'utf8')); ok(rs.status === 0 && vr.status === 0 && S2.paused && S2.lots.length, 'a backup from the middle put back on another machine: paused, ' + S2.lots.length + ' players up: ' + rs.stderr + vr.stdout);
  ok(!/\b(Error|error|failed)\b/.test(out), 'nothing went wrong in the server\'s own log: ' + out.slice(-300));
  PS.close(); MS.close();
  console.log((fail ? '❌' : '✅') + ' three days on the real server: ' + sold.length + ' sold for $' + (sold.reduce((a, d) => a + d.pay, 0) / 100).toFixed(1) + 'M in ' + days.toFixed(1) + ' days, ' + looks + ' looks at the room, ' + moves + ' moves (' + no + ' refused, ' + twice + ' sent twice), ' + PS.got.length + ' notifications, ' + MS.mails.length + ' emails, ' + files.length + ' backups, ' + nights + ' days with news; ' + pass + ' checks passed, ' + fail + ' failed, ' + Math.round((realNow() - began) / 1000) + ' s');
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error('FAIL', e.stack || e, out.slice(-800)); if (proc && proc.exitCode === null) proc.kill(); process.exit(1); });
