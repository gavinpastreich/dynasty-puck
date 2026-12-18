// The league server on its own (staging app prototype), no browser: the server runs the league clock
// (tools/app-server/clock.js), so waiver claims settle, auction lots close and draft picks are made at the buzzer with
// nobody's app open. Managers here are the app's own code with no page (the same sandbox the server uses), each
// sending its moves to the server as a manager's app would.
//   node tools/test/check_server.js
const path = require('path'), fs = require('fs'), os = require('os'), { spawn } = require('child_process');
const ROOT = process.env.DP_ROOT || path.join(__dirname, '..', '..');
const C = require(path.join(ROOT, 'tools', 'app-server', 'clock.js'));
const PORT = +(process.env.PORT_SERVER || 8823), B = 'http://localhost:' + PORT;
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } else if (process.env.VERBOSE) console.log('ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const procs = [];
process.on('exit', () => procs.forEach((p) => { try { p.kill('SIGTERM'); } catch (e) { /* gone */ } }));

async function start(port, extra, root) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-srv-'));
  const p = spawn(process.execPath, [path.join(ROOT, 'tools', 'app-server', 'server.js'), '--port', String(port), '--dir', dir, '--root', root || ROOT].concat(extra || []), { stdio: ['ignore', 'pipe', 'inherit'] });
  procs.push(p);
  let out = ''; p.stdout.on('data', (d) => { out += d; });
  for (let i = 0; i < 100 && !/setup key: (\S+)/.test(out); i++) await sleep(100);
  return { p, dir, key: (out.match(/setup key: (\S+)/) || [])[1], out: () => out };
}
function api(base) {
  return (method, route, body, tok) => fetch(base + '/api/' + route, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: body ? JSON.stringify(body) : undefined })
    .then((r) => r.json().then((j) => ({ s: r.status, b: j }), () => ({ s: r.status, b: null })));
}
const req = api(B);
// a manager's app: the league as the server has it, a move, and the move sent as operations
function manager(team, tok, rq) {
  const req1 = rq || req;
  const sb = C.make(ROOT, { team, commish: team === 'ROO' }), DP = sb.app(), FX = DP.FX, SY = DP.FXSYNC;
  let v = 0;
  return {
    DP, FX,
    async pull() { const r = await req1('GET', 'doc', null, tok); v = r.b.v; FX._set(SY.clone(r.b.doc)); return r.b; },
    // do(fn): on the latest league, then commit what changed
    async act(fn, label) {
      await this.pull(); const before = sb.strip(SY.clone(FX.st())); const why = fn(FX, DP);
      const ops = SY.diff(before, sb.strip(FX.st()));
      if (!ops.length) return { s: 0, why };
      const r = await req1('POST', 'commit', { base: v, ops, label: label || team }, tok); r.why = why; r.ops = ops; return r;
    },
    async raw(ops, base) { return req1('POST', 'commit', { base: base === undefined ? v : base, ops, label: team }, tok); },
    v: () => v
  };
}
const until = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < (ms || 8000)) { if (await fn()) return true; await sleep(250); } return false; };

// a stand-in for an ntfy server (phone alerts): keeps what the league server sends
const pushed = [];
const NTFY_PORT = PORT + 2, fakeNtfy = require('http').createServer((rq, rs) => {
  let b = ''; rq.on('data', (d) => { b += d; }); rq.on('end', () => { try { pushed.push(JSON.parse(b)); } catch (e) { pushed.push({ bad: b }); } rs.writeHead(200, { 'Content-Type': 'application/json' }); rs.end('{}'); });
});

// a stand-in mail server (email alerts): keeps every message
const mails = [], SMTP_PORT = PORT + 3, smtpFail = { n: 0 }, smtp = require('net').createServer((s) => {
  s.write('220 stand-in ESMTP\r\n'); let buf = '', data = false, msg = '', env = {};
  s.on('data', (d) => {
    buf += d; let i;
    while ((i = buf.indexOf('\r\n')) >= 0) {
      const l = buf.slice(0, i); buf = buf.slice(i + 2); let m;
      if (data) { if (l === '.') { data = false; mails.push(Object.assign({ data: msg, t: Date.now() }, env)); msg = ''; env = {}; s.write('250 queued\r\n'); } else msg += l + '\n'; continue; }
      if (/^EHLO/i.test(l)) s.write('250-stand-in\r\n250 AUTH PLAIN\r\n');
      else if ((m = /^MAIL FROM:<(.*)>/i.exec(l))) { env.from = m[1]; s.write('250 ok\r\n'); }
      else if ((m = /^RCPT TO:<(.*)>/i.exec(l))) { env.to = m[1]; if (smtpFail.n > 0) { smtpFail.n--; s.write('451 try again later\r\n'); } else s.write('250 ok\r\n'); }
      else if (/^DATA/i.test(l)) { data = true; s.write('354 go ahead\r\n'); }
      else if (/^QUIT/i.test(l)) { s.write('221 bye\r\n'); s.end(); }
      else s.write('502 not here\r\n');
    }
  });
  s.on('error', () => {});
});
const KINDS_ALL = ['trade', 'lineup', 'auction', 'draft', 'waiver', 'watch', 'league', 'msg'];
const subj = (m) => { const x = /^Subject: (.*)$/m.exec((m && m.data) || ''); return x ? x[1].replace(/=\?UTF-8\?B\?([^?]+)\?=/g, (a, b) => Buffer.from(b, 'base64').toString('utf8')) : ''; };

(async () => {
  await new Promise((r) => fakeNtfy.listen(NTFY_PORT, r)); fakeNtfy.unref();
  await new Promise((r) => smtp.listen(SMTP_PORT, r)); smtp.unref();
  process.env.DP_SMTP = 'smtp://localhost:' + SMTP_PORT;   // email alerts (and sign-in emails) on the first server only: it alone has --public-url
  const OFF = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-off-'));   // "off the machine": a backup copy command's target
  const S = await start(PORT, ['--clock-due', '1500', '--ntfy', 'http://localhost:' + NTFY_PORT + '/', '--site-url', 'http://site.test/dp/', '--public-url', B, '--mail-from', 'league@example.com', '--mail-gap-ms', '1500', '--backup-cmd', 'cp "$DP_BACKUP" "' + OFF + '/copy.json"']);
  if (!S.key) { console.log('FAIL the league server did not start'); process.exit(1); }
  const boot = C.make(ROOT, { team: 'ROO', commish: true }).app();
  const doc = (() => { const d = boot.FXSYNC.clone(boot.FX.freshDoc()); ['n', 'watch', 'seen', 'msgN'].forEach((k) => delete d[k]); return d; })();
  const teams = boot.E.teams.slice();
  let r = await req('POST', 'setup', { key: S.key, doc, teams, commish: 'ROO', name: 'Server clock test' });
  ok(r.s === 200 && r.b.codes, 'setup');
  { const ac = JSON.parse(fs.readFileSync(path.join(S.dir, 'access.json'), 'utf8')); ok(!ac.setupKey && /^[0-9a-f]{64}$/.test(ac.setupHash || '') && !JSON.stringify(ac).includes(S.key), 'after setup the server keeps only a hash of the setup key'); }
  ok((await req('POST', 'setup', { key: 'wrong-key', doc, teams, commish: 'ROO', restart: true })).s === 403, 'a wrong setup key is still refused');
  const codes = r.b.codes, tok = {};
  for (const t of ['ROO', 'SPG'].concat(teams.filter((x) => x !== 'ROO' && x !== 'SPG').slice(0, 2))) { const j = await req('POST', 'join', { code: codes[t], device: 'test' }); tok[t] = j.b.token; }
  // join codes a manager can type on a phone: letters and digits that can't be mixed up, the dash and case optional
  ok(Object.keys(codes).every((t) => /^[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/.test(codes[t])), 'join codes look like K7MPQ-R3XTA (' + codes.ROO + ')');
  { const t5 = teams.filter((x) => x !== 'ROO' && x !== 'SPG')[2], typed = ' ' + codes[t5].replace('-', '').toLowerCase() + ' ';
    const j5 = await req('POST', 'join', { code: typed, device: 'typed' }); ok(j5.s === 200 && j5.b.team === t5, 'a code typed in lower case without the dash still joins (' + j5.s + ')'); }
  ok(await until(async () => fs.existsSync(path.join(OFF, 'copy.json')), 4000) && JSON.parse(fs.readFileSync(path.join(OFF, 'copy.json'), 'utf8')).v === 1, 'the setup backup is copied off the machine by --backup-cmd');
  const bk = (await req('GET', 'security', null, tok.ROO)).b.backup || {};
  ok(bk.cmd === true && bk.cmdOk === true && bk.v === 1 && /^league-v1-/.test(bk.file), 'the commissioner sees the last backup and that its copy worked (' + JSON.stringify(bk).slice(0, 160) + ')');
  const st = await req('GET', 'status');
  ok(st.b.clock === 'server', 'the server runs the league clock (status says "server": ' + st.b.clock + ')');
  const ROO = manager('ROO', tok.ROO), SPG = manager('SPG', tok.SPG);
  const d0 = await ROO.pull();
  ok(d0.clock === 'server', '/api/doc tells the apps the server runs the clock');
  ok(d0.me && d0.me.commish === true && (await SPG.pull()).me.commish === false, 'who is the commissioner comes from the server (the device key), not the app');
  // the apps stop running the clocks themselves once they know
  ok(ROO.FX.clockHere() === false && ROO.FX.runDue(true).length === 0, 'an app in a server-clock league runs no clock of its own');

  // ---- nothing due: the clock saves nothing (no empty changes every few seconds)
  await sleep(3500);
  let log = (await req('GET', 'log?n=50', null, tok.ROO)).b;
  ok(!log.some((c) => c.team === 'clock'), 'nothing due: no change from the clock (' + log.filter((c) => c.team === 'clock').length + ')');

  // ---- waivers: SPG drops a player, ROO claims him; when his waiver period ends the server settles it
  const drop = SPG.DP.E.P.find((x) => x.gm === 'SPG' && !x.G && SPG.FX.slot(x) !== 'MIN' && SPG.FX.slot(x) !== 'IR');
  r = await SPG.act((FX) => FX.drop(drop), 'drop');
  ok(r.s === 200, 'SPG drops ' + drop.n + ' (' + r.s + ')');
  const wv = (await ROO.pull()).doc.wv || {};
  ok(wv[drop.id] && Date.parse(wv[drop.id].until) > Date.now(), 'he is on waivers until ' + (wv[drop.id] || {}).until);
  const mine = ROO.DP.E.P.filter((x) => ROO.FX.owner(x) === 'ROO' && ROO.FX.slot(x) !== 'MIN' && ROO.FX.slot(x) !== 'IR').sort((a, b) => (a.dv || 0) - (b.dv || 0))[0];
  r = await ROO.act((FX) => FX.claim('ROO', drop, mine), 'claim');
  ok(r.s === 200, 'ROO claims him (dropping ' + mine.n + ')');
  await sleep(2000);
  ok(!(await ROO.pull()).doc.wv || (await ROO.pull()).doc.wv[drop.id], 'the claim waits for the end of his waiver period');
  r = await ROO.raw([{ o: 'set', p: ['wv', drop.id, 'until'], v: new Date(Date.now() - 1000).toISOString() }]);
  ok(r.s === 200, 'the commissioner ends his waiver period now');
  ok(await until(async () => { const d = (await ROO.pull()).doc; return !(d.wv || {})[drop.id] && !d.claims.some((c) => c.add === drop.id); }, 6000), 'the server settled the claim with no app running the clock');
  const dW = (await ROO.pull()).doc;
  ok(dW.own[drop.id] === 'ROO', drop.n + ' is ROO\'s now (' + dW.own[drop.id] + ')');
  log = (await req('GET', 'log?n=50', null, tok.ROO)).b;
  const cW = log.find((c) => c.team === 'clock');
  ok(cW && /waivers/.test(cW.label), 'the transaction log credits the league clock: ' + (cW && cW.label));
  ok(log.filter((c) => c.team === 'clock').length === 1, 'one change for it, not one every run (' + log.filter((c) => c.team === 'clock').length + ')');

  // ---- the prospect draft: a 2-second pick clock, nobody picks: the server picks at the buzzer
  // queues lined up before the room opens (s.dq): the first team on the clock gets the least valued prospect, which
  // the room would never take on its own
  const want0 = ROO.FX._room.avail().slice(-1)[0], allQ = {}; ROO.DP.E.teams.forEach((t) => { allQ[t] = [want0.key]; });
  r = await ROO.raw([{ o: 'set', p: ['dq'], v: { qT: allQ } }], ROO.v());
  ok(r.s === 200 && !(await ROO.pull()).doc.dr, 'queues lined up before the draft opens (' + want0.name + ')');
  r = await ROO.act((FX) => { FX._room.startDraft(); const d = FX.st().dr; d.pc = 2; d.ends = Date.now() + 2000; d.otcAt = Date.now(); d.q = []; }, 'draft');
  ok(r.s === 200, 'the commissioner opens the draft (2 s a pick)');
  ok(await until(async () => ((await ROO.pull()).doc.dr.picks || []).length >= 2, 9000), 'picks made at the buzzer by the server (' + ((await ROO.pull()).doc.dr.picks || []).length + ')');
  { const p0 = (await ROO.pull()).doc.dr.picks[0]; ok(p0 && p0.key === want0.key, 'the first pick at the buzzer came from the queue lined up before the room opened (' + (p0 && p0.name) + ')'); }
  // a manager's queue decides his pick when time runs out
  let dd = (await ROO.pull()).doc.dr, otc = dd.order[dd.i].owner, M = manager(otc, tok[otc] || tok.ROO);
  const want = ROO.FX._room.avail().slice(-1)[0];   // the least valued prospect still there: the room would never take him on its own
  r = await ROO.raw([{ o: 'set', p: ['dr', 'qT', otc], v: [want.key] }], ROO.v());
  if (r.s !== 200) { await ROO.pull(); r = await ROO.raw([{ o: 'set', p: ['dr', 'qT', otc], v: [want.key] }], ROO.v()); }
  ok(r.s === 200, 'a queue for ' + otc + ' (' + want.name + ')');
  ok(await until(async () => { const d = (await ROO.pull()).doc.dr; return d.picks.some((x) => x.key === want.key && x.owner === otc); }, 6000), 'at the buzzer the server took the first prospect in his queue');
  r = await ROO.act((FX) => { FX.st().dr.run = 0; }, 'pause');
  const nP = (await ROO.pull()).doc.dr.picks.length; await sleep(3000);
  ok((await ROO.pull()).doc.dr.picks.length === nP, 'paused: no more picks');

  // ---- the auction: a 2-second bid clock; the lot closes and the player is signed with no app open
  r = await ROO.act((FX) => { FX.st().set.clock = 2; FX._room.startAuction(); }, 'auction');
  ok(r.s === 200, 'the commissioner opens the auction');
  let a = (await ROO.pull()).doc.au, nomT = a.order[a.nom];
  const NM = manager(nomT, tok[nomT] || tok.ROO);
  await NM.pull();
  const pick = NM.DP.E.byId[a.pool[0]];
  r = await NM.act((FX) => FX._room.nominate(nomT, pick), 'nominate');
  ok(r.s === 200, nomT + ' nominates ' + pick.n);
  const vLot = NM.v();
  ok(await until(async () => (await ROO.pull()).doc.au.sold.some((x) => x.id === pick.id), 10000), 'the lot closed when its clock ran out and the server signed him');
  a = (await ROO.pull()).doc.au;
  const sale = a.sold.find((x) => x.id === pick.id);
  ok(sale && sale.t === nomT && Math.abs(sale.price - (ROO.DP.E.RULES.minSalary || 1)) < 1e-9, 'to the only bidder at the opening bid (' + (sale && sale.t + ' ' + sale.price) + ')');
  // a bid sent on the old league, on the lot the clock just closed: refused, and the app is told it was the clock
  r = await NM.raw([{ o: 'set', p: ['au', 'lots', 0, 'bid'], v: 5 }], vLot);
  ok(r.s === 409 && r.b.by === 'clock', 'a late bid on a closed lot is refused, credited to the league clock (' + r.s + ' ' + (r.b && r.b.by) + ')');
  r = await ROO.act((FX) => { FX.st().au.run = 0; }, 'pause');

  // ---- the league's rules, checked again by the server: a manager's change that breaks them is refused (403)
  const st3 = await req('GET', 'status');
  ok(st3.b.rules === 'server', 'the server checks the league rules (' + st3.b.rules + ')');
  const T3 = teams.filter((x) => x !== 'ROO' && x !== 'SPG')[0], M3 = manager(T3, tok[T3]);
  const refused = async (who, fn, what) => { const r = await who.act(fn, what); ok(r.s === 403, what + ': refused (' + r.s + (r.b && r.b.error ? ': ' + r.b.error : '') + ')'); return r; };
  const allowed = async (who, fn, what) => { const r = await who.act(fn, what); ok(r.s === 200, what + ': saved (' + r.s + (r.b && r.b.error ? ': ' + r.b.error : '') + (r.why ? ' / ' + r.why : '') + ')'); return r; };
  await SPG.pull();
  const E2 = SPG.DP.E, own = (t) => E2.P.filter((x) => SPG.FX.owner(x) === t);
  const rooP = own('ROO').find((x) => SPG.FX.slot(x) !== 'MIN');
  const spgF = own('SPG').filter((x) => !x.G && !x.D && SPG.FX.slot(x) === 'F');
  await refused(SPG, (FX) => { FX.st().own[rooP.id] = 'SPG'; FX.st().slot[rooP.id] = 'BN'; }, 'SPG takes a ROO player');
  await refused(SPG, (FX) => { FX.st().k[spgF[0].id] = { ct: 'BID', cy: [0.5] }; }, 'SPG cuts its own player\'s salary');
  await refused(SPG, (FX) => { FX.st().slot[rooP.id] = 'BN'; }, 'SPG benches a ROO player');
  await refused(SPG, (FX) => { FX.st().set.waiverHours = 0; }, 'SPG changes a league setting');
  // the season handover (assets/js/fx-roll.js) is the commissioner's: a manager can't freeze, change or wipe it
  const rf = await refused(SPG, (FX) => { FX.st().roll = { season: '2027-28', teams: {} }; }, 'SPG freezes next season\'s opening rosters');
  ok(/only the commissioner can change the opening rosters for next season/.test((rf.b && rf.b.error) || ''), 'the refusal names the opening rosters (' + ((rf.b && rf.b.error) || '') + ')');
  await refused(SPG, (FX) => { FX.st().hist = [{ season: '2026-27', standings: [{ t: 'SPG', W: 300, L: 0, T: 0 }] }]; }, 'SPG writes the league\'s history');
  await allowed(ROO, (FX) => { FX.st().roll = { season: '2027-28', from: '2026-27', at: new Date().toISOString(), teams: {}, picks: {}, standings: [], draft: [] }; }, 'the commissioner freezes the opening rosters');
  await allowed(ROO, (FX) => { delete FX.st().roll; }, 'and unfreezes them');
  await refused(SPG, (FX) => { FX.st().dead.SPG = []; }, 'SPG wipes its dead cap');
  await refused(SPG, (FX) => { FX.st().capX = Object.assign({}, FX.st().capX, { SPG: 50 }); }, 'SPG gives itself cap space');
  await refused(SPG, (FX) => { FX.st().wprio = (FX.st().wprio || teams.slice()).filter((t) => t !== 'SPG').concat([]).concat(['SPG']).reverse(); }, 'SPG moves itself up the waiver order');
  await refused(SPG, (FX) => { FX.post(T3, 'posting as ' + T3); }, 'SPG posts as another team');
  await refused(SPG, (FX) => { FX.st().log.unshift({ d: new Date().toISOString(), kind: 'add', team: T3, t: 'made up' }); }, 'SPG writes another team\'s line in the log');
  await refused(SPG, (FX) => { FX.st().log.splice(0, 1); }, 'SPG deletes a line from the log');
  await refused(SPG, (FX) => { FX.post('', '🛠️ Commissioner: every trade this week is cancelled', 1); }, 'SPG posts a fake message from the league');
  await refused(SPG, (FX) => { FX.post('SPG', 'x'.repeat(5000)); }, 'SPG posts 5,000 characters');
  await allowed(SPG, (FX) => { FX.post('SPG', 'Anyone want a goalie?'); }, 'SPG posts an ordinary message');
  // announcements (pinned at the top of League home, a note for every team) are the commissioner's
  const lastPost = (FX) => FX.st().board[FX.st().board.length - 1];
  await refused(SPG, (FX) => { FX.post('SPG', 'Pinned by SPG'); lastPost(FX).ann = 1; }, 'SPG pins its own post as an announcement');
  await allowed(ROO, (FX) => { FX.post('ROO', 'The auction is Saturday at 8 pm.'); Object.assign(lastPost(FX), { cm: 1, ann: 1, by: 'ROO' }); }, 'the commissioner posts an announcement');
  await refused(SPG, (FX) => { const p = FX.st().board.find((b) => b.ann); delete p.ann; }, 'SPG unpins the commissioner\'s announcement');
  await refused(SPG, (FX) => { const p = FX.st().board.find((b) => b.ann); p.t = 'The auction is cancelled.'; }, 'SPG rewrites the announcement');
  // a made-up undo record on SPG's own log line, pointing at another team's player: the commissioner's Reverse would move him
  await refused(SPG, (FX) => { const st = FX.pState(rooP.id), b = Object.assign({}, st, { own: 'SPG', slot: 'BN' }); FX.log('add', 'SPG', 'SPG added a player', { rev: { ps: [{ id: rooP.id, b: b, a: st }] } }); }, 'SPG writes a forged undo record into the log');
  await refused(SPG, (FX) => { FX.st().slot[spgF[0].id] = 'G'; }, 'SPG puts a forward in a goalie slot');
  const healthy = own('SPG').find((x) => !x.inj && SPG.FX.slot(x) === 'F');
  if (healthy) await refused(SPG, (FX) => { FX.st().slot[healthy.id] = 'IR'; }, 'SPG puts a healthy player on IR (off the cap)');
  // offseason contract decisions: one of the options at the league's prices, own players only, not while locked in
  const decX = SPG.FX.decisionsOf('SPG').find((x) => (x.kind === 'rfa' || x.kind === 'elc') && x.d.opts.length);
  const rooX = SPG.FX.decisionsOf('ROO').find((x) => x.kind === 'rfa' || x.kind === 'elc');
  ok(!!decX, 'SPG has a re-signing decision to test with');
  if (decX) {
    const o = decX.d.opts[decX.d.opts.length - 1], id = decX.p.id;
    await allowed(SPG, (FX) => { FX.st().off.dec[id] = { L: o.L, price: o.price, t: 'SPG' }; }, 'SPG re-signs ' + decX.p.n + ' at a listed option');
    await refused(SPG, (FX) => { FX.st().off.dec[id] = { L: o.L, price: Math.round(o.price * 50) / 100, t: 'SPG' }; }, 'SPG re-signs him at half the league\'s price');
    await refused(SPG, (FX) => { FX.st().off.dec[id] = { L: 9, price: 1, t: 'SPG' }; }, 'SPG re-signs him for a term the rules don\'t offer');
    await refused(SPG, (FX) => { FX.st().off.dec[id] = { walk: 1, t: 'ROO' }; }, 'SPG files its call under another team');
    await allowed(SPG, (FX) => { (FX.st().off.lk = FX.st().off.lk || {}).SPG = 1; }, 'SPG locks in its decisions');
    await refused(SPG, (FX) => { FX.st().off.dec[id] = { walk: 1, t: 'SPG' }; }, 'SPG changes a decision while locked in');
    await allowed(SPG, (FX) => { delete FX.st().off.lk.SPG; }, 'SPG unlocks its decisions');
    await allowed(SPG, (FX) => { FX.st().off.dec[id] = { walk: 1, t: 'SPG' }; }, 'SPG lets him go after unlocking');
  }
  if (rooX) await refused(SPG, (FX) => { FX.st().off.dec[rooX.p.id] = { walk: 1, t: 'SPG' }; }, 'SPG decides on a ROO player');
  // a waiver claim: mine to make and take back, not someone else's
  const fa = E2.P.find((x) => !SPG.FX.owner(x) && !SPG.FX.onWaivers(x) && !x.G && x.r);
  await allowed(M3, (FX) => FX.claim(T3, fa, null), T3 + ' claims a player');
  await refused(SPG, (FX) => { FX.st().claims = FX.st().claims.filter((c) => !c.hid && c.team !== T3); }, 'SPG deletes ' + T3 + '\'s claim');
  // ---- private lists: another team's claim and private notices are stand-ins in a manager's copy of the league
  const T4 = teams.filter((x) => x !== 'ROO' && x !== 'SPG' && x !== T3)[0], M4 = manager(T4, tok[T4]);
  const v4 = await M4.pull();
  ok(!v4.doc.claims.some((c) => c.team === T3 || c.add === fa.id) && v4.doc.claims.some((c) => c.hid), T4 + ' gets a stand-in for ' + T3 + '\'s claim, not the claim');
  ok(!v4.doc.log.some((e) => e.priv && e.team === T3) && v4.doc.log.some((e) => e.hid), T4 + ' doesn\'t get ' + T3 + '\'s private notices');
  ok((await ROO.pull()).doc.claims.some((c) => c.team === T3 && c.add === fa.id), 'the commissioner sees the claim');
  ok((await M3.pull()).doc.claims.some((c) => c.team === T3 && c.add === fa.id), T3 + ' sees its own');
  const lg4 = (await req('GET', 'log?n=40', null, tok[T4])).b;
  ok(lg4.length && !lg4.some((c) => c.team === T3 && /private move|claim/i.test(c.label || '')) && !JSON.stringify(lg4).includes(fa.n), T4 + '\'s transaction log doesn\'t show ' + T3 + '\'s private move at all (not even that there was one)');
  // a whole new list of claims from T4's copy: the stand-in is swapped back for the real claim
  const fa4 = E2.P.find((x) => !SPG.FX.owner(x) && !SPG.FX.onWaivers(x) && !x.G && x.r && x.id !== fa.id);
  const stand = v4.doc.claims.filter((c) => c.hid);
  let rq = await M4.raw([{ o: 'set', p: ['claims'], v: [{ team: T4, add: fa4.id, drop: null, d: new Date().toISOString() }].concat(stand) }]);
  const dq = (await ROO.pull()).doc;
  ok(rq.s === 200 && dq.claims.some((c) => c.team === T3 && c.add === fa.id) && dq.claims.some((c) => c.team === T4 && c.add === fa4.id) && !dq.claims.some((c) => c.hid), T4 + ' rewrites the list from its copy: its claim is in, ' + T3 + '\'s real claim is kept (' + rq.s + ')');
  const ix3 = (await M4.pull()).doc.claims.findIndex((c) => c.hid);
  rq = await M4.raw([{ o: 'set', p: ['claims', ix3, 'drop'], v: 'x' }]);
  ok(rq.s === 403, T4 + ' changes part of a hidden claim: refused (' + rq.s + ')');
  rq = await M4.raw([{ o: 'push', p: ['claims'], v: [{ hid: 'abc', team: T3 }] }]);
  ok(rq.s === 403, T4 + ' sends a made-up stand-in: refused (' + rq.s + ')');
  // the live stream: T4's copy of another team's new claim is a stand-in too
  {
    const tk = (await req('POST', 'ticket', null, tok[T4])).b.ticket; let got = ''; const ac = new AbortController();
    const sr = await fetch(B + '/api/events?since=' + M4.v() + '&ticket=' + tk, { signal: ac.signal }), rd = sr.body.getReader();
    const pump = (async () => { try { for (;;) { const x = await rd.read(); if (x.done) break; got += Buffer.from(x.value).toString('utf8'); } } catch (e) { /* closed */ } })();
    await sleep(300);
    const fa5 = E2.P.find((x) => !SPG.FX.owner(x) && !SPG.FX.onWaivers(x) && !x.G && x.r && x.id !== fa.id && x.id !== fa4.id);
    await allowed(SPG, (FX) => FX.claim('SPG', fa5, null), 'SPG claims ' + fa5.n);
    await sleep(700); ac.abort(); await pump;
    ok(/event: change/.test(got) && !got.includes(fa5.id) && !got.includes(fa5.n), T4 + '\'s live stream carries SPG\'s claim as a stand-in (no player)');
    await allowed(SPG, (FX) => FX.unclaim('SPG', fa5.id), 'SPG takes the claim back');
  }
  // a new drop on SPG's claim while it sits between other teams' claims (stand-ins in SPG's copy). The old app took
  // the claim out and put it back at the end, which moved the stand-ins along: refused as "that isn't yours to change"
  // (eighth usability test). Now the server takes the list as SPG's app has it, real claims back in place.
  {
    await SPG.pull();
    const fa5 = E2.P.find((x) => !SPG.FX.owner(x) && !SPG.FX.onWaivers(x) && !x.G && x.r && [fa.id, fa4.id].indexOf(x.id) < 0 && !SPG.FX.st().claims.some((c) => c.add === x.id));
    await allowed(SPG, (FX) => FX.claim('SPG', fa5, null), 'SPG claims ' + fa5.n);
    const fa6 = E2.P.find((x) => !SPG.FX.owner(x) && !SPG.FX.onWaivers(x) && !x.G && x.r && [fa.id, fa4.id, fa5.id].indexOf(x.id) < 0);
    await allowed(M3, (FX) => FX.claim(T3, fa6, null), T3 + ' claims ' + fa6.n + ' (after SPG\'s claim in the list)');
    const sp = (await SPG.pull()).doc.claims, mi = sp.findIndex((c) => c.team === 'SPG' && c.add === fa5.id);
    ok(mi > 0 && mi < sp.length - 1 && sp[0].hid && sp[sp.length - 1].hid, 'SPG\'s claim sits between stand-ins (' + sp.map((c) => (c.hid ? 'H' : c.team)).join(' ') + ')');
    ok(sp.filter((c) => c.hid).every((c) => c.d === '' && !c.add && !c.team), 'another team\'s claim reaches SPG with nothing in it, not even when it was put in');
    const d1 = own('SPG').filter((x) => !x.G && SPG.FX.slot(x) === 'BN')[0] || spgF[spgF.length - 1], d2 = spgF[spgF.length - 2];
    await allowed(SPG, (FX) => { const st = FX.st(), m = st.claims.find((c) => c.team === 'SPG' && c.add === fa5.id); st.claims = st.claims.filter((c) => c !== m); st.claims.push(Object.assign({}, m, { drop: d1.id })); }, 'SPG changes the drop on its claim the old way (out of the middle, in at the end)');
    let rc = (await ROO.pull()).doc.claims;
    ok(rc.filter((c) => c.team === T3).length === 2 && rc.some((c) => c.team === T4 && c.add === fa4.id) && rc.some((c) => c.team === 'SPG' && c.add === fa5.id && c.drop === d1.id) && !rc.some((c) => c.hid), '...the other teams\' real claims are all kept, SPG\'s has the new drop');
    await SPG.pull();
    await allowed(SPG, (FX) => { const st = FX.st(), m = st.claims.find((c) => c.team === 'SPG' && c.add === fa5.id); st.claims.splice(st.claims.indexOf(m), 1); st.claims.splice(1, 0, m); }, 'SPG moves its claim up the list past a stand-in (the list order is only the order claims came in)');
    await allowed(SPG, (FX) => FX.reclaim('SPG', fa5.id, d2), 'SPG changes the drop in place (FX.reclaim, as the app now does)');
    rc = (await ROO.pull()).doc.claims;
    ok(rc.some((c) => c.team === 'SPG' && c.add === fa5.id && c.drop === d2.id) && rc.filter((c) => c.team === T3).length === 2, '...saved, other claims kept');
    await refused(SPG, (FX) => { const st = FX.st(), h = st.claims.find((c) => c.hid), m = st.claims.findIndex((c) => c.team === 'SPG'); st.claims[m] = Object.assign({}, h); }, 'SPG copies a stand-in over its own claim (one hidden claim twice)');
    await refused(SPG, (FX) => { const st = FX.st(), h = st.claims.findIndex((c) => c.hid); st.claims[h] = Object.assign({}, st.claims[h], { drop: d1.id }); st.claims.push({ team: 'SPG', add: fa6.id, drop: null, d: new Date().toISOString() }); }, 'SPG edits a stand-in while adding a claim');
    await refused(SPG, (FX) => { const st = FX.st(); st.claims = st.claims.filter((c, i) => !(c.hid && i === 0)).concat([]); const m = st.claims.find((c) => c.team === 'SPG'); m.drop = d1.id; }, 'SPG leaves out another team\'s claim while changing its own');
  }
  // an MNR free agent signs at $0 and goes to the minors, as the add dialog says (he went to the bench: eighth
  // usability test)
  {
    await SPG.pull();
    const pr = E2.P.find((x) => !SPG.FX.owner(x) && !SPG.FX.onWaivers(x) && SPG.FX.mnrAdd(x) && !SPG.FX.st().claims.some((c) => c.add === x.id));
    if (pr) {
      await allowed(SPG, (FX) => FX.add('SPG', pr, null), 'SPG adds ' + pr.n + ' (MNR, ' + (pr.cgp || 0) + ' NHL games)');
      const dd = (await ROO.pull()).doc;
      ok(dd.own[pr.id] === 'SPG' && dd.slot[pr.id] === 'MIN' && dd.k[pr.id] && dd.k[pr.id].ct === 'MNR' && dd.k[pr.id].cy[0] === 0, '...on an MNR contract ($0) in the minors (' + dd.slot[pr.id] + ', ' + JSON.stringify(dd.k[pr.id]) + ')');
    } else ok(true, 'no unowned ranked prospect to add (skipped)');
  }

  // the server writes the label of a manager's move, whatever the app sends
  await SPG.pull();
  rq = await req('POST', 'commit', { base: SPG.v(), ops: [{ o: 'set', p: ['bnote', 'SPG'], v: 'open for business' }], label: 'Kalamazoo Kangaroo (commissioner) tidied the log' }, tok.SPG);
  const lgL = (await req('GET', 'log?n=3', null, tok.ROO)).b;
  ok(rq.s === 200 && lgL[0].team === 'SPG' && !/commissioner/.test(lgL[0].label), 'a made-up label is replaced by the server\'s (' + lgL[0].label + ')');
  await refused(SPG, (FX) => { FX.st().claims.push({ team: T3, add: fa.id, drop: null, d: new Date().toISOString() }); }, 'SPG claims for ' + T3);
  // the board: polls and votes as yourself only
  await allowed(M3, (FX) => { FX.post(T3, 'Move the deadline?'); FX.st().board[FX.st().board.length - 1].poll = { q: 'Move the deadline?', opts: ['Yes', 'No'], votes: {} }; }, T3 + ' posts a poll');
  const pollAt = (FX) => FX.st().board.filter((b) => b.poll && b.poll.q === 'Move the deadline?')[0];
  await refused(SPG, (FX) => { pollAt(FX).poll.votes[T3] = 0; }, 'SPG votes as ' + T3);
  await allowed(SPG, (FX) => { pollAt(FX).poll.votes.SPG = 1; }, 'SPG votes as itself');
  await refused(SPG, (FX) => { pollAt(FX).poll.closed = new Date().toISOString(); }, 'SPG closes ' + T3 + '\'s poll');
  await refused(SPG, (FX) => { pollAt(FX).t = 'edited'; }, 'SPG edits ' + T3 + '\'s post');
  await allowed(SPG, (FX) => { const P = pollAt(FX); (P.re = P.re || []).push({ d: new Date().toISOString(), who: 'SPG', t: 'no' }); }, 'SPG replies');
  // a trade: offered by SPG, answered only by the other team
  const t3F = own(T3).filter((x) => !x.G && !x.D && SPG.FX.slot(x) === 'F').sort((a, b) => SPG.FX.sal(a) - SPG.FX.sal(b));
  const spgCheap = spgF.slice().sort((a, b) => SPG.FX.sal(a) - SPG.FX.sal(b));
  let tid = null;
  await allowed(SPG, (FX) => { const tr = FX.send({ from: 'SPG', to: T3, give: ['p:' + spgCheap[0].id], get: ['p:' + t3F[0].id] }); tid = tr.id; }, 'SPG offers ' + T3 + ' a trade');
  const trOf = (FX) => FX.st().trades.filter((x) => x.id === tid)[0];
  let x4 = (await M4.pull()).doc.trades.find((x) => x.id === tid);
  ok(x4 && x4.status === 'hidden' && !(x4.give || []).length && !x4.from, T4 + ' gets a stand-in for the SPG–' + T3 + ' offer (' + (x4 && x4.status) + ')');
  // T4 asks SPG for the same player: T3 can't see this offer, so when T3 accepts, the server closes it
  let tid4 = null;
  // (with a full active roster the ask has to carry a drop, as the app makes a manager pick one)
  await allowed(M4, (FX) => {
    const ask = { from: T4, to: 'SPG', give: [], get: ['p:' + spgCheap[0].id] }, need = FX.dropNeed(ask, T4);
    if (need > 0) ask.drop = { [T4]: FX.dropCands(ask, T4).slice(0, need).map((x) => x.p.id) };
    tid4 = FX.send(ask).id;
  }, T4 + ' asks SPG for ' + spgCheap[0].n);
  ok(!(await M3.pull()).doc.trades.some((x) => x.id === tid4 && x.status !== 'hidden'), T3 + ' can\'t see ' + T4 + '\'s offer to SPG');
  await refused(SPG, (FX) => { trOf(FX).status = 'done'; }, 'SPG marks its own offer done');
  await refused(SPG, (FX) => { const tr = trOf(FX); FX.execTrade(tr); }, 'SPG pushes its own offer through');
  await refused(SPG, (FX) => { trOf(FX).get = ['p:' + t3F[1].id]; }, 'SPG changes the offer after sending it');
  await refused(SPG, (FX) => { FX.send({ from: T3, to: 'SPG', give: ['p:' + t3F[1].id], get: [] }); }, 'SPG sends an offer in ' + T3 + '\'s name');
  await allowed(M3, (FX) => { const r = FX.acceptTrade(trOf(FX)); return r.err || (r.review ? 'review' : 'done'); }, T3 + ' accepts (it goes to the commissioner\'s review)');
  ok((await ROO.pull()).doc.trades.find((x) => x.id === tid).status === 'review', 'the trade waits for review');
  x4 = (await M4.pull()).doc.trades.find((x) => x.id === tid);
  ok(x4 && x4.status === 'review' && x4.from === 'SPG', 'once accepted, the league sees the deal (' + T4 + ': ' + (x4 && x4.status) + ')');
  ok(await until(async () => ((await ROO.pull()).doc.trades.find((x) => x.id === tid4) || {}).status === 'expired', 3000), 'the server closed ' + T4 + '\'s offer for the same player');
  await refused(M3, (FX) => { trOf(FX).status = 'done'; }, T3 + ' skips the review');
  // backing out during review (ninth usability test: it was refused) and withdrawing an open offer
  await refused(M4, (FX) => { const tr = trOf(FX); tr.status = 'withdrawn'; tr.wdBy = 'SPG'; }, T4 + ' calls off the SPG–' + T3 + ' deal in SPG\'s name');
  await allowed(M3, (FX) => FX.withdraw(trOf(FX), T3), T3 + ' backs out of the deal during review');
  const xw = (await ROO.pull()).doc.trades.find((x) => x.id === tid);
  ok(xw.status === 'withdrawn' && xw.wdBy === T3, 'the deal is off, and the league knows who backed out (' + xw.status + ', ' + xw.wdBy + ')');
  let tidW = null;
  await allowed(SPG, (FX) => { const tr = FX.send({ from: 'SPG', to: T3, give: ['p:' + spgCheap[0].id], get: ['p:' + t3F[0].id] }); tidW = tr.id; }, 'SPG makes the offer again');
  await refused(M3, (FX) => { const tr = FX.st().trades.find((x) => x.id === tidW); tr.status = 'withdrawn'; tr.wdBy = T3; }, T3 + ' "withdraws" an offer it hasn\'t answered');
  await allowed(SPG, (FX) => FX.withdraw(FX.st().trades.find((x) => x.id === tidW), 'SPG'), 'SPG withdraws its unanswered offer');
  ok((await M3.pull()).doc.trades.find((x) => x.id === tidW).status === 'withdrawn', T3 + ' sees it withdrawn');
  // when it was withdrawn: stamped with the change by the app that made it (the bell's times), and not made up
  const xW2 = (await M3.pull()).doc.trades.find((x) => x.id === tidW);
  ok(xW2.atS === 'withdrawn' && Math.abs(Date.parse(xW2.at) - Date.now()) < 120e3, 'the withdrawn offer carries the time it was withdrawn (' + xW2.atS + ', ' + xW2.at + ')');
  await refused(SPG, (FX) => { FX.st().trades.find((x) => x.id === tidW).at = '2026-10-01T12:00:00.000Z'; }, 'SPG backdates the time it withdrew the offer');
  // the same deal once more, left in review, so the checks below find the league as before
  await allowed(SPG, (FX) => { const tr = FX.send({ from: 'SPG', to: T3, give: ['p:' + spgCheap[0].id], get: ['p:' + t3F[0].id] }); tid = tr.id; }, 'SPG offers it once more');
  // a one-for-one leaves T3's roster as it was: a drop "to make room" would only cut a player loose (tenth usability test)
  await refused(M3, (FX) => { const tr = trOf(FX); tr.drop = {}; tr.drop[T3] = [t3F[t3F.length - 1].id]; tr.status = 'review'; tr.reviewUntil = new Date(Date.now() + 24 * 3600e3).toISOString(); }, T3 + ' accepts with a drop it doesn\'t need');
  await allowed(M3, (FX) => { const r = FX.acceptTrade(trOf(FX)); return r.err || (r.review ? 'review' : 'done'); }, T3 + ' accepts again (review)');
  const xR = (await ROO.pull()).doc.trades.find((x) => x.id === tid);
  ok(xR.atS === 'review' && Math.abs(Date.parse(xR.at) - Date.now()) < 120e3, 'the accepted deal carries the time it was accepted');
  // a three-team trade with no review window: the last team to say yes makes it go through, players moving between the
  // other two teams included
  await ROO.act((FX) => { FX.st().set.tradeReview = 'none'; }, 'no review');
  await SPG.pull();
  const rooF = own('ROO').filter((x) => !x.G && !x.D && SPG.FX.slot(x) === 'F').sort((a, b) => SPG.FX.sal(a) - SPG.FX.sal(b));
  const t3F2 = own(T3).filter((x) => !x.G && !x.D && SPG.FX.slot(x) === 'F' && x.id !== t3F[0].id).sort((a, b) => SPG.FX.sal(a) - SPG.FX.sal(b));
  const legs3 = [{ f: 'SPG', t: T3, k: 'p:' + spgCheap[1].id }, { f: T3, t: 'ROO', k: 'p:' + t3F2[0].id }, { f: 'ROO', t: 'SPG', k: 'p:' + rooF[0].id }];
  let tid3 = null;
  const r3 = await allowed(SPG, (FX) => { const tr = FX.send({ from: 'SPG', to: T3, teams: ['SPG', T3, 'ROO'], legs: legs3, give: [], get: [] }); tid3 = tr.id; }, 'SPG offers a three-team trade');
  const tr3 = (FX) => FX.st().trades.filter((x) => x.id === tid3)[0];
  await refused(M3, (FX) => { const tr = tr3(FX); tr.acc = { [T3]: 1, ROO: 1 }; FX.acceptTrade(tr); }, T3 + ' says yes for ROO too');
  await ROO.act((FX) => { const tr = tr3(FX); tr.acc = Object.assign({}, tr.acc, { ROO: 1 }); }, 'ROO says yes');
  await allowed(M3, (FX) => { const tr = tr3(FX); tr.acc = Object.assign({}, tr.acc, { [T3]: 1 }); const r = FX.acceptTrade(tr); return r.err || (r.review ? 'review' : 'done'); }, T3 + ' says yes last: the trade goes through');
  const d3 = (await ROO.pull()).doc;
  ok(d3.trades.find((x) => x.id === tid3).status === 'done' && d3.own[rooF[0].id] === 'SPG' && d3.own[t3F2[0].id] === 'ROO' && d3.own[spgCheap[1].id] === T3, 'all three players moved');
  // making room in a trade (eighth usability test): a deal that puts a team over the roster limit carries its drops,
  // each team's own choice, carried out only if the deal goes through
  await SPG.pull(); await M4.pull();
  const rMax0 = (await ROO.pull()).doc.set.rosterMax, n4 = M4.FX.nonMinors(T4);
  await ROO.act((FX) => { FX.st().set.rosterMax = n4; }, 'roster limit = ' + T4 + '\'s active roster');
  await SPG.pull();
  // players in no open deal
  const busyK = () => { const o = {}; SPG.FX.st().trades.forEach((x) => { if (x.status === 'pending' || x.status === 'review') SPG.FX.tradeKeys(x).forEach((k) => { o[k] = 1; }); }); return o; };
  const ownF = (t) => { const bk = busyK(); return own(t).filter((x) => !bk['p:' + x.id]); };
  const actv = (t) => ownF(t).filter((x) => { const sl = SPG.FX.slot(x); return sl !== 'MIN' && sl !== 'IR'; });
  const spgF3 = ownF('SPG').filter((x) => !x.G && !x.D && SPG.FX.slot(x) === 'F').sort((a, b) => SPG.FX.sal(a) - SPG.FX.sal(b));
  const t4F = ownF(T4).filter((x) => !x.G && !x.D && SPG.FX.slot(x) === 'F').sort((a, b) => SPG.FX.sal(a) - SPG.FX.sal(b));
  let tidD = null;
  await refused(SPG, (FX) => { FX.send({ from: 'SPG', to: T4, give: ['p:' + spgF3[0].id, 'p:' + spgF3[1].id], get: ['p:' + t4F[0].id], drop: { [T4]: [t4F[1].id] } }); }, 'SPG picks ' + T4 + '\'s drop in its offer');
  await allowed(SPG, (FX) => { const tr = FX.send({ from: 'SPG', to: T4, give: ['p:' + spgF3[0].id, 'p:' + spgF3[1].id], get: ['p:' + t4F[0].id] }); tidD = tr.id; }, 'SPG offers ' + T4 + ' two players for one (' + T4 + ' is at the roster limit)');
  const trD = (FX) => FX.st().trades.filter((x) => x.id === tidD)[0];
  ok(/drop/.test(M4.FX.tradeBlock(trD((await M4.pull(), M4.FX)), true) || ''), T4 + ' can\'t take it without a drop: ' + M4.FX.tradeBlock(trD(M4.FX), true));
  ok(!!M4.FX.acceptTrade(trD(M4.FX)).err, 'the app won\'t accept it without a drop');
  await refused(M4, (FX) => { trD(FX).status = 'done'; }, T4 + ' pushes it through without making room');
  await refused(M4, (FX) => { const tr = trD(FX); tr.drop = { [T4]: [spgF3[2].id] }; tr.status = 'done'; }, T4 + ' "drops" an SPG player');
  await refused(M4, (FX) => { const tr = trD(FX); tr.drop = { SPG: [spgF3[2].id], [T4]: [t4F[1].id] }; FX.acceptTrade(tr); }, T4 + ' picks SPG\'s drops too');
  const dropT4 = actv(T4).filter((x) => x.id !== t4F[0].id).sort((a, b) => SPG.DP.E.assetValue({ kind: 'player', p: a }) - SPG.DP.E.assetValue({ kind: 'player', p: b }))[0];
  await allowed(M4, (FX) => { const tr = trD(FX); tr.drop = { [T4]: [dropT4.id] }; const r = FX.acceptTrade(tr); return r.err || (r.review ? 'review' : 'done'); }, T4 + ' accepts and drops ' + dropT4.n + ' to make room');
  let dD = (await ROO.pull()).doc;
  ok(dD.trades.find((x) => x.id === tidD).status === 'done' && dD.own[spgF3[0].id] === T4 && dD.own[t4F[0].id] === 'SPG', 'the trade went through');
  ok(dD.own[dropT4.id] === null && (dD.wv || {})[dropT4.id] && dD.wv[dropT4.id].from === T4, dropT4.n + ' was dropped and is on waivers from ' + T4);
  await M4.pull();
  ok(M4.FX.nonMinors(T4) === n4, T4 + ' stays at the limit (' + M4.FX.nonMinors(T4) + ' / ' + n4 + ')');
  const lD = (dD.log || []).find((e) => e.tid === tidD);
  ok(lD && /To make room: .*dropped/.test(lD.t) && (lD.rev.ps || []).some((x) => x.id === dropT4.id), 'one log line for the deal names the drop, and its undo brings him back: ' + (lD && lD.t.slice(-90)));
  // the team that offers picks its own drop; it is carried out by the app of the team that says yes last
  await SPG.pull(); await M4.pull();
  const t4F2 = ownF(T4).filter((x) => !x.G && !x.D && SPG.FX.slot(x) === 'F').sort((a, b) => SPG.FX.sal(a) - SPG.FX.sal(b));
  const spgF4 = ownF('SPG').filter((x) => !x.G && !x.D && SPG.FX.slot(x) === 'F').sort((a, b) => SPG.FX.sal(a) - SPG.FX.sal(b));
  const dropT4b = actv(T4).filter((x) => x.id !== t4F2[0].id && M4.FX.deadOf(x).some((v) => v > 0)).sort((a, b) => SPG.FX.sal(a) - SPG.FX.sal(b))[0] || actv(T4).filter((x) => x.id !== t4F2[0].id)[0];
  const dead0 = ((dD.dead || {})[T4] || []).length, deadExp = M4.FX.deadOf(dropT4b).some((v) => v > 0);
  await refused(M4, (FX) => { FX.send({ from: T4, to: 'SPG', give: ['p:' + t4F2[0].id], get: ['p:' + spgF4[0].id, 'p:' + spgF4[1].id] }); }, T4 + ' offers one for two without making room');
  let tidE = null;
  await allowed(M4, (FX) => { const tr = FX.send({ from: T4, to: 'SPG', give: ['p:' + t4F2[0].id], get: ['p:' + spgF4[0].id, 'p:' + spgF4[1].id], drop: { [T4]: [dropT4b.id] } }); tidE = tr.id; }, T4 + ' offers one for two and drops ' + dropT4b.n + ' if it goes through');
  await ROO.pull();
  ok(ROO.FX.owner(ROO.DP.E.byId[dropT4b.id]) === T4, 'nothing is dropped while the offer is open');
  await refused(SPG, (FX) => { const tr = FX.st().trades.filter((x) => x.id === tidE)[0]; tr.drop = {}; FX.acceptTrade(tr); }, 'SPG takes ' + T4 + '\'s drop out of the deal');
  await allowed(SPG, (FX) => { const r = FX.acceptTrade(FX.st().trades.filter((x) => x.id === tidE)[0]); return r.err || (r.review ? 'review' : 'done'); }, 'SPG accepts: ' + T4 + '\'s drop goes with it');
  dD = (await ROO.pull()).doc;
  ok(dD.trades.find((x) => x.id === tidE).status === 'done' && dD.own[dropT4b.id] === null && dD.wv[dropT4b.id] && dD.wv[dropT4b.id].from === T4, dropT4b.n + ' was dropped by ' + T4 + ' and is on waivers');
  ok(((dD.dead || {})[T4] || []).length === dead0 + (deadExp ? 1 : 0), 'dead cap on ' + T4 + '\'s books as the rules set it (' + (deadExp ? 'a BID/RFA1/ELC contract' : 'none for this contract') + ')');
  await ROO.act((FX) => { FX.st().set.rosterMax = rMax0; }, 'roster limit back');
  await ROO.act((FX) => { FX.st().set.tradeReview = 'commish'; }, 'review back on');
  // contract decisions: each manager locks in or unlocks their own; closing them for every team is the commissioner's
  await allowed(SPG, (FX) => { (FX.st().off.lk = FX.st().off.lk || {}).SPG = 1; }, 'SPG locks in its own contract decisions');
  await refused(SPG, (FX) => { (FX.st().off.lk = FX.st().off.lk || {})[T3] = 1; }, 'SPG locks in ' + T3 + '\'s decisions');
  await refused(SPG, (FX) => { FX.st().off.locked = 1; }, 'SPG closes decisions for every team');
  await allowed(SPG, (FX) => { delete FX.st().off.lk.SPG; }, 'SPG unlocks its own decisions');
  await ROO.act((FX) => { FX.st().off.locked = 1; }, 'the commissioner closes decisions');
  await refused(SPG, (FX) => { (FX.st().off.lk = FX.st().off.lk || {}).SPG = 1; }, 'SPG locks in after the commissioner closed decisions');
  ok((await SPG.pull()).doc.off.locked === 1 && SPG.FX.offLocked('SPG') && SPG.FX.offLocked(T3), 'closed for every team');
  await ROO.act((FX) => { FX.st().off.locked = 0; }, 'the commissioner reopens decisions');
  // the draft: only the team on the clock picks
  await ROO.act((FX) => { const d = FX.st().dr; d.run = 1; d.pc = 120; d.ends = Date.now() + 120000; d.otcAt = Date.now(); }, 'resume');
  let dr1 = (await ROO.pull()).doc.dr;
  const notOtc = ['SPG', T3].find((t) => t !== dr1.order[dr1.i].owner), MN = notOtc === 'SPG' ? SPG : M3;
  await refused(MN, (FX) => { const x = FX._room.avail()[0], d = FX.st().dr; d.picks.push({ i: d.i, owner: notOtc, key: x.key, name: x.name, pos: x.pos, team: x.team, v: x.v, src: x.src, pid: x.p ? x.p.id : null }); d.i++; }, notOtc + ' picks out of turn');
  await refused(MN, (FX) => { FX.st().dr.ends = Date.now() - 1000; }, notOtc + ' runs out the clock on the team picking');
  await refused(MN, (FX) => { const d = FX.st().dr; d.qT = d.qT || {}; d.qT[dr1.order[dr1.i].owner] = []; }, notOtc + ' empties another team\'s queue');
  await allowed(MN, (FX) => { const d = FX.st().dr; d.autoT = d.autoT || {}; d.autoT[notOtc] = 1; }, notOtc + ' turns on its own auto-draft');
  {
    const oT = notOtc === 'SPG' ? T3 : 'SPG', oM = notOtc === 'SPG' ? M3 : SPG, k1 = MN.FX._room.avail()[3].key;
    await refused(MN, (FX) => { const s = FX.st(); s.dq = s.dq || {}; s.dq.qT = s.dq.qT || {}; s.dq.qT[oT] = [k1]; }, notOtc + ' lines up ' + oT + '\'s pre-draft queue');
    await refused(MN, (FX) => { const s = FX.st(); s.dq = s.dq || {}; s.dq.qT = s.dq.qT || {}; s.dq.qT[notOtc] = 'everyone'; }, notOtc + ' sets its pre-draft queue to something that isn\'t a list');
    await allowed(MN, (FX) => { const s = FX.st(); s.dq = s.dq || {}; s.dq.qT = s.dq.qT || {}; s.dq.qT[notOtc] = [k1]; }, notOtc + ' lines up its own pre-draft queue');
    const seen = ((await oM.pull()).doc.dq || {}).qT || {}, mine = ((await MN.pull()).doc.dq || {}).qT || {};
    ok(!seen[notOtc] && !seen.ROO && JSON.stringify(mine[notOtc]) === JSON.stringify([k1]), 'pre-draft queues are private: ' + oT + ' sees only its own (' + Object.keys(seen).join(',') + ')');
  }
  { const oM = notOtc === 'SPG' ? M3 : SPG, oT = notOtc === 'SPG' ? T3 : 'SPG'; ok(!(((await oM.pull()).doc.dr.autoT || {})[notOtc]) && !!(((await MN.pull()).doc.dr.autoT || {})[notOtc]), 'auto-draft is private: ' + oT + ' doesn\'t see ' + notOtc + '\'s'); }
  await ROO.act((FX) => { FX.st().dr.run = 0; }, 'pause');
  // the auction: bid as yourself, your own max bids; the clock closes lots
  await ROO.act((FX) => { FX.st().set.clock = 600; FX.st().au.run = 1; const a = FX.st().au; const t = a.order[a.nom % a.order.length]; FX._room.nominate(t, ROO.DP.E.byId[a.pool.filter((id) => !a.sold.some((x) => x.id === id))[0]]); }, 'resume + nominate');
  let au1 = (await ROO.pull()).doc.au, lot = au1.lots[0];
  ok(!!lot, 'a lot is up (' + (lot && SPG.DP.E.byId[lot.id].n) + ')');
  if (lot) {
    const bidder = lot.by === 'SPG' ? M3 : SPG, me2 = lot.by === 'SPG' ? T3 : 'SPG', other = me2 === 'SPG' ? T3 : 'SPG';
    await refused(bidder, (FX) => { const l = FX.st().au.lots[0]; l.bid += 1; l.by = other === lot.by ? 'ROO' : other; }, me2 + ' bids in another team\'s name');
    await refused(bidder, (FX) => { FX.st().au.lots.splice(0, 1); }, me2 + ' closes the lot');
    await refused(bidder, (FX) => { FX.st().au.lots[0].ends = Date.now(); }, me2 + ' runs out the lot\'s clock');
    await refused(bidder, (FX) => { FX.st().au.bud[me2] += 50; }, me2 + ' raises its own budget');
    await refused(bidder, (FX) => { const a = FX.st().au; a.mxT = a.mxT || {}; a.mxT[other] = { [lot.id]: 1 }; }, me2 + ' sets another team\'s max bid');
    await allowed(bidder, (FX) => { const a = FX.st().au, l = a.lots[0]; return FX._room.bid(l, me2, l.bid + 0.5); }, me2 + ' bids as itself');
    await allowed(bidder, (FX) => { const a = FX.st().au; a.mxT = a.mxT || {}; a.mxT[me2] = Object.assign({}, a.mxT[me2], { [lot.id]: 3 }); }, me2 + ' sets its own max bid');
    // max bids are private: the other managers' apps never get them (league document, live stream, log)
    const otherM = me2 === 'SPG' ? M3 : SPG, otherT = me2 === 'SPG' ? T3 : 'SPG';
    const seen = await otherM.pull();
    ok(!((seen.doc.au.mxT || {})[me2]) && seen.priv === true, otherT + ' doesn\'t get ' + me2 + '\'s max bids in the league document');
    ok(!!(((await bidder.pull()).doc.au.mxT || {})[me2] || {})[lot.id], me2 + ' gets its own');
    // the commissioner's download of the league: everything but other teams' max bids
    const ex = await req('GET', 'export', null, tok.ROO);
    ok(ex.s === 200 && ex.b.kind === 'dynasty-puck-league' && ex.b.v > 1 && Array.isArray(ex.b.doc.trades) && ex.b.doc.claims.every((c) => !c.hid) && !((ex.b.doc.au.mxT || {})[me2]), 'the commissioner downloads the league (claims and offers in, ' + me2 + '\'s max bids out)');
    ok((await req('GET', 'export', null, tok.SPG)).s === 403, 'a manager can\'t download the whole league');
    // the nightly data build's feed (tools/app-server/feed.js): the feed key or the commissioner only, the rosters as
    // the league has them now, nothing private
    ok((await req('GET', 'feed')).s === 401, 'the feed needs a key');
    ok((await req('GET', 'feed', null, tok.SPG)).s === 401, 'a manager\'s device doesn\'t read the feed');
    ok((await req('POST', 'feedkey', {}, tok.SPG)).s === 403, 'a manager can\'t make the feed key');
    const fk = await req('POST', 'feedkey', {}, tok.ROO);
    ok(fk.s === 200 && typeof fk.b.key === 'string' && fk.b.key.length >= 24, 'the commissioner makes a feed key');
    { const ac2 = fs.readFileSync(path.join(S.dir, 'access.json'), 'utf8'); ok(!ac2.includes(fk.b.key) && /^[0-9a-f]{64}$/.test((JSON.parse(ac2).feed || {}).hash || ''), 'the server keeps only the feed key\'s hash'); }
    const fd = await req('GET', 'feed', null, fk.b.key);
    await ROO.pull();
    const SL = { F: 'A', D: 'A', G: 'A', BN: 'R', MIN: 'M', IR: 'IR' };
    let fmis = 0, fmoved = 0, frost = 0;
    ROO.DP.E.P.forEach((p) => {
      const o = ROO.FX.owner(p), r = fd.b && fd.b.rosters[p.id.replace(/\*/g, '')];
      if (o) frost++;
      if (o !== (p.gm || null)) fmoved++;
      if (!!o !== !!r || (r && (r.gm !== o || r.slot !== SL[ROO.FX.slot(p)] || r.sal !== Math.round(ROO.FX.sal(p, 0) * 1e6) || r.ct !== ROO.FX.k(p).ct))) fmis++;
    });
    ok(fd.s === 200 && fd.b.source === 'league-server' && fd.b.v > 1 && frost > 300 && fmis === 0, 'the feed has every rostered player as the league has him now: owner, slot, salary, contract (' + frost + ' rostered, ' + fmoved + ' moved in this league, ' + fmis + ' differ)');
    ok(fd.b && Object.keys(fd.b.caps).length === teams.length && fd.b.standings.length === teams.length && fd.b.picks.length > 0 && fd.b.periods.length > 20, 'with team caps, standings, picks and lock times');
    const fs1 = JSON.stringify(fd.b || {});
    ok(!/"(mxT|mxAtT|q|trades|claims|board|bids|msg|au|dr)"\s*:/.test(fs1), 'nothing private in the feed (no max bids, queues, offers, claims or messages)');
    ok((await req('GET', 'feed', null, fk.b.key + 'x')).s === 401, 'a wrong feed key is refused');
    ok((await req('GET', 'feed', null, tok.ROO)).s === 200, 'the commissioner can read the feed too');
    const fk2 = await req('POST', 'feedkey', {}, tok.ROO);
    ok((await req('GET', 'feed', null, fk.b.key)).s === 401 && (await req('GET', 'feed', null, fk2.b.key)).s === 200, 'a new feed key replaces the old one');
    const fst = await req('GET', 'feedkey', null, tok.ROO);
    ok(fst.s === 200 && fst.b.on === true && !fst.b.key && fst.b.used, 'the Shared league page shows the key is on and was read, never the key itself');
    ok((await req('POST', 'feedkey', { off: true }, tok.ROO)).b.on === false && (await req('GET', 'feed', null, fk2.b.key)).s === 401, 'a removed key stops working');
    const lg = (await req('GET', 'log?n=20', null, tok[otherT])).b;
    ok(lg.length && !lg.some((c) => c.team === me2 && /^a private move/.test(c.label)) && !lg.some((c) => c.paths.some((x) => x.indexOf('au.mxT') >= 0 || x.indexOf('au.mxAtT') >= 0)), 'the log doesn\'t show ' + otherT + ' that ' + me2 + ' set a max bid');
    // the live stream: open it as the other team, then change the max bid again
    const tk = (await req('POST', 'ticket', null, tok[otherT])).b.ticket;
    let streamed = '';
    const ac = new AbortController();
    const sr = await fetch(B + '/api/events?since=' + otherM.v() + '&ticket=' + tk, { signal: ac.signal });
    const rd = sr.body.getReader(); const pump = (async () => { try { for (;;) { const x = await rd.read(); if (x.done) break; streamed += Buffer.from(x.value).toString('utf8'); } } catch (e) { /* closed */ } })();
    await sleep(300);
    await allowed(bidder, (FX) => { FX.st().au.mxT[me2][lot.id] = 7.7; }, me2 + ' raises its max bid to 7.7');
    await sleep(800); ac.abort(); await pump;
    if (process.env.VERBOSE) console.log(JSON.stringify(streamed).slice(0, 600));
    const evs = streamed.split('\n').filter((l) => l.startsWith('data: {"v"')).map((l) => JSON.parse(l.slice(6)));
    ok(evs.length && evs.every((c) => !JSON.stringify(c.ops).includes('7.7') && !c.ops.some((o) => o.p[1] === 'mxT' && o.p[2] === me2)), otherT + '\'s live stream carries the change without the amount (' + evs.length + ' change(s))');
    // and the server answers with it: the other team bids, the private max outbids it at once
    const lb = (await otherM.pull()).doc.au.lots[0];
    await allowed(otherM, (FX) => FX._room.bid(FX.st().au.lots[0], otherT, lb.bid + 0.1), otherT + ' bids ' + (lb.bid + 0.1).toFixed(1));
    const la = (await ROO.pull()).doc.au.lots[0];
    ok(la.by === me2 && Math.abs(la.bid - (lb.bid + 0.2)) < 1e-6, 'the league server answers with ' + me2 + '\'s private max at once (' + la.by + ' ' + la.bid + ')');
    log = (await req('GET', 'log?n=5', null, tok.ROO)).b;
    ok(log[0].team === 'clock' && /max bids/.test(log[0].label), 'credited to the league clock: ' + log[0].label);
    // equal max bids: the earlier one wins (a max bid's time is the league's, not one the app makes up)
    await refused(otherM, (FX) => { const a = FX.st().au; a.mxT = a.mxT || {}; a.mxT[otherT] = { [lot.id]: 7.7 }; a.mxAtT = a.mxAtT || {}; a.mxAtT[otherT] = { [lot.id]: Date.now() - 3600e3 }; }, otherT + ' sets a max bid with a made-up earlier time');
    await allowed(otherM, (FX) => { const a = FX.st().au; a.mxT = a.mxT || {}; a.mxT[otherT] = { [lot.id]: 7.7 }; a.mxAtT = a.mxAtT || {}; a.mxAtT[otherT] = { [lot.id]: Date.now() }; }, otherT + ' sets the same max bid as ' + me2 + ', later');
    const lt = (await ROO.pull()).doc.au.lots[0];
    ok(lt.by === me2 && Math.abs(lt.bid - 7.7) < 1e-6, 'equal maxes: ' + me2 + '\'s, set first, leads at 7.7 (' + lt.by + ' ' + lt.bid + ')');
    ok(!(((await otherM.pull()).doc.au.mxAtT || {})[me2]) && !!(((await otherM.pull()).doc.au.mxAtT || {})[otherT] || {})[lot.id], 'when a max bid was set is private too');
    // the clock closes the lot: the team that lost him gets a private note, with its max
    await ROO.act((FX) => { FX.st().au.lots[0].ends = Date.now() - 1000; }, 'the lot\'s clock runs out');
    ok(await until(async () => (await ROO.pull()).doc.au.sold.some((x) => x.id === lot.id), 8000), 'the server signs him to ' + me2);
    const dO = (await otherM.pull()).doc.au, dW = (await bidder.pull()).doc.au;
    const lo = ((dO.lostT || {})[otherT] || [])[0];
    ok(lo && lo.id === lot.id && lo.by === me2 && Math.abs(lo.mx - 7.7) < 1e-6 && Math.abs(lo.price - 7.7) < 1e-6, otherT + ' has a note: ' + me2 + ' won him at 7.7, its max was 7.7');
    ok(!((dW.lostT || {})[otherT]), me2 + ' doesn\'t get ' + otherT + '\'s note');
    ok(otherM.FX.notes(otherT).some((n) => /^au-lost:/.test(n.k) && /won/.test(n.t)), otherT + '\'s 🔔 says who won him');
    ok(otherM.FX.notes(otherT).filter((n) => /^au-lost:/.test(n.k)).every((n) => n.fyi), 'a lost player is news, not something to do: under Recent, not Needs you');
    ok(!dO.mxAtT || !Object.values(dO.mxAtT).some((m) => m && m[lot.id]), 'the sold lot\'s max-bid times are cleared');
  }
  await ROO.act((FX) => { FX.st().au.run = 0; }, 'pause');
  // ordinary moves go through: a lineup swap, a drop, and taking that drop back
  await SPG.pull();
  const bn = own('SPG').find((x) => !x.G && !x.D && SPG.FX.slot(x) === 'BN'), fst = own('SPG').find((x) => !x.G && !x.D && SPG.FX.slot(x) === 'F');
  if (bn && fst) await allowed(SPG, (FX) => FX.move(SPG.DP.E.byId[bn.id], 'F', SPG.DP.E.byId[fst.id]), 'SPG swaps a bench forward into the lineup');
  const promised = own('SPG').find((x) => SPG.FX.promised(x.id));
  if (promised) await refused(SPG, (FX) => { const s = FX.st(); s.own[promised.id] = null; delete s.slot[promised.id]; }, 'SPG drops ' + promised.n + ', who is ' + SPG.FX.promised(promised.id));
  const dropMe = own('SPG').filter((x) => (SPG.FX.slot(x) === 'BN' || SPG.FX.slot(x) === 'F') && !SPG.FX.promised(x.id)).sort((a, b) => SPG.FX.sal(a) - SPG.FX.sal(b))[0];
  const docBefore = (await SPG.pull()).doc;
  const rD = await allowed(SPG, (FX) => FX.drop(dropMe), 'SPG drops ' + dropMe.n);
  const docAfter = (await SPG.pull()).doc;
  const strip2 = (d) => { const o = Object.assign({}, d); ['n', 'watch', 'seen', 'msgN'].forEach((k) => delete o[k]); return o; };
  let rU = await SPG.raw(SPG.DP.FXSYNC.diff(strip2(docAfter), strip2(docBefore)));
  ok(rU.s === 200, 'SPG takes the drop back (undo) (' + rU.s + (rU.b && rU.b.error ? ': ' + rU.b.error : '') + ')');
  const docU = (await SPG.pull()).doc;
  ok(SPG.FX.owner(dropMe) === 'SPG' && !(docU.wv || {})[dropMe.id], 'he is back on SPG, off waivers');
  rU = await M3.raw(M3.DP.FXSYNC.diff(strip2(docU), strip2(docAfter)), (await M3.pull()).v);
  ok(rU.s === 403, 'another team can\'t replay the drop as an "undo" (' + rU.s + ')');

  // ---- phone alerts (ntfy): what needs a team reaches its phone with the app closed; its own moves don't
  {
    let a = await req('GET', 'alerts', null, tok.SPG);
    ok(a.s === 200 && a.b.avail === true && a.b.on === false, 'phone alerts: available on this server, off until a team turns them on');
    ok((await req('GET', 'status')).b.push === 'ntfy', 'status says the server sends phone alerts');
    const n0 = pushed.length;
    a = await req('POST', 'alerts', { on: true, site: 'http://evil.test/x' }, tok.SPG);
    const topic = a.b.topic;
    ok(a.s === 200 && a.b.on && /^dp-[\w-]{20,}$/.test(topic || '') && a.b.app === 'ntfy://localhost:' + NTFY_PORT + '/' + topic + '?secure=false' && a.b.web === 'http://localhost:' + NTFY_PORT + '/' + topic, 'SPG turns alerts on: a secret topic and subscribe links (' + a.b.app + ')');
    { const a3 = (await req('GET', 'alerts', null, tok[T3])).b; ok(a3.on === false && !a3.topic, T3 + ' doesn\'t get SPG\'s topic'); }
    await sleep(400);
    ok(pushed.length === n0, 'what was already in SPG\'s bell doesn\'t buzz when alerts start (' + (pushed.length - n0) + ')');
    const toSPG = () => pushed.filter((m) => m.topic === topic);
    // a team's own move that rings its own bell (a poll it hasn't voted in) doesn't buzz its phone
    await allowed(SPG, (FX) => { FX.post('SPG', 'Who wins the Cup?'); FX.st().board[FX.st().board.length - 1].poll = { q: 'Who wins the Cup?', opts: ['Us', 'Them'], votes: {} }; }, 'SPG posts a poll');
    await sleep(500);
    ok(!toSPG().length, 'SPG\'s own poll doesn\'t buzz SPG\'s phone (' + toSPG().length + ')');
    // another team's poll and trade offer do
    await allowed(M3, (FX) => { FX.post(T3, 'Rename the league?'); FX.st().board[FX.st().board.length - 1].poll = { q: 'Rename the league?', opts: ['Yes', 'No'], votes: {} }; }, T3 + ' posts a poll');
    ok(await until(async () => toSPG().some((m) => /Poll: Rename the league\? \(your vote\)/.test(m.message)), 3000), 'SPG\'s phone: ' + T3 + '\'s poll (' + toSPG().map((m) => m.message).join(' | ') + ')');
    const busy = {}; (await ROO.pull()).doc.trades.forEach((x) => { if (x.status === 'review' || x.status === 'pending') JSON.stringify(x).replace(/p:([^"]+)/g, (m0, id) => { busy[id] = 1; }); });
    const spgCheap2 = own('SPG').filter((x) => !x.G && !x.D && SPG.FX.slot(x) === 'F' && !busy[x.id]).sort((p1, p2) => SPG.FX.sal(p1) - SPG.FX.sal(p2));
    const t3F3 = own(T3).filter((x) => !x.G && !x.D && SPG.FX.slot(x) === 'F' && !busy[x.id]).sort((p1, p2) => SPG.FX.sal(p1) - SPG.FX.sal(p2));
    await allowed(M3, (FX) => { FX.send({ from: T3, to: 'SPG', give: ['p:' + t3F3[0].id], get: ['p:' + spgCheap2[0].id], msg: 'fair & square <b>' }); }, T3 + ' offers SPG a trade');
    ok(await until(async () => toSPG().some((m) => /Trade offer from/.test(m.message)), 3000), 'SPG\'s phone: the trade offer');
    const m1 = toSPG().find((m) => /Trade offer from/.test(m.message)) || {};
    ok(m1.click === 'http://site.test/dp/#/app-trades?tab=inbox' && m1.priority === 4 && /fair & square <b>/.test(m1.message) && !/&amp;|&lt;|<\/b>/.test(m1.message), 'it opens the trade inbox on the league\'s site (--site-url, not the address a client sent), in plain text (' + m1.click + ' / ' + m1.message + ')');
    ok(/SPG$/.test(m1.title || '') || / · /.test(m1.title || ''), 'its title names the league and the team (' + m1.title + ')');
    const k1 = toSPG().length;
    await allowed(M4, (FX) => { FX.post(T4, 'hello'); }, T4 + ' posts on the board');
    await sleep(500);
    ok(toSPG().length === k1, 'nothing for SPG in ' + T4 + '\'s post: no buzz (' + (toSPG().length - k1) + ')');
    // the commissioner's announcement buzzes every team with alerts on (once), not the commissioner's own team
    await allowed(ROO, (FX) => { FX.post('ROO', 'Trade deadline moved to Feb 26.\nPlan ahead!'); Object.assign(FX.st().board[FX.st().board.length - 1], { cm: 1, ann: 1, by: 'ROO' }); }, 'the commissioner pins an announcement');
    ok(await until(async () => toSPG().some((m) => /^📌 Commissioner: Trade deadline moved to Feb 26\./.test(m.message)), 3000), 'SPG\'s phone: the announcement (' + toSPG().slice(-2).map((m) => m.message).join(' | ') + ')');
    const kAnn = toSPG().length;
    await allowed(M4, (FX) => { FX.post(T4, 'noted'); }, T4 + ' posts again');
    await sleep(500);
    ok(toSPG().length === kAnn, 'the announcement buzzes once, not again on the next change (' + (toSPG().length - kAnn) + ')');
    ok(!pushed.some((m) => m.topic !== topic && !m.bad), 'teams without alerts get nothing (' + pushed.filter((m) => m.topic !== topic).length + ')');
    a = await req('POST', 'alerts', { test: true }, tok.SPG);
    ok(a.s === 200 && await until(async () => toSPG().some((m) => /Test alert/.test(m.message)), 2000), 'a test alert reaches the topic (' + a.s + ')');
    ok((await req('POST', 'alerts', { test: true }, tok.SPG)).s === 429, 'one test every 10 seconds');
    const old = topic;
    a = await req('POST', 'alerts', { renew: true }, tok.SPG);
    ok(a.s === 200 && a.b.topic && a.b.topic !== old, 'a new topic when the old one got around');
    a = await req('POST', 'alerts', { on: false }, tok.SPG);
    ok(a.s === 200 && a.b.on === false, 'SPG turns alerts off');
    const k2 = pushed.length;
    await allowed(M3, (FX) => { FX.post(T3, 'Last call?'); FX.st().board[FX.st().board.length - 1].poll = { q: 'Last call?', opts: ['Yes', 'No'], votes: {} }; }, T3 + ' posts another poll');
    await sleep(500);
    ok(pushed.length === k2, 'alerts off: nothing more (' + (pushed.length - k2) + ')');
    ok((await req('POST', 'alerts', { on: true }, tok[T4])).b.on, T4 + ' turns alerts on (signed out below: they stop)');
  }

  // ---- the watch list: kept for each team on the server (private to it); a watched player dropped buzzes the team
  {
    ok((await req('GET', 'watch')).s === 401, 'the watch list needs a signed-in team');
    let w = await req('GET', 'watch', null, tok[T4]);
    ok(w.s === 200 && Array.isArray(w.b.ids) && !w.b.ids.length, 'watch list: empty to start');
    await SPG.pull();
    const busy = {}; (await ROO.pull()).doc.trades.forEach((x) => { if (x.status === 'review' || x.status === 'pending') JSON.stringify(x).replace(/p:([^"]+)/g, (m0, id) => { busy[id] = 1; }); });
    const cands = own(T3).filter((x) => !x.G && SPG.FX.slot(x) !== 'MIN' && !busy[x.id]).sort((p1, p2) => SPG.FX.sal(p1) - SPG.FX.sal(p2));
    const tg = cands[0], tg2 = cands[1];
    w = await req('POST', 'watch', { add: [tg.id, 'no such id!', 42, { x: 1 }] }, tok[T4]);
    ok(w.s === 200 && w.b.ids.join() === tg.id, T4 + ' stars ' + tg.n + ' (one of ' + T3 + '\'s); ids that aren\'t ids are dropped (' + JSON.stringify(w.b.ids) + ')');
    ok((await req('GET', 'watch', null, tok[T3])).b.ids.length === 0, T3 + ' doesn\'t see ' + T4 + '\'s watch list');
    const d3 = (await req('GET', 'doc', null, tok[T3])).b.doc, d4 = (await req('GET', 'doc', null, tok[T4])).b.doc;
    ok(!('watch' in d3) && !('watch' in d4), 'the watch list is never in the league anyone downloads');
    const topic4 = (await req('GET', 'alerts', null, tok[T4])).b.topic, toT4 = () => pushed.filter((m) => m.topic === topic4);
    await allowed(M3, (FX) => FX.drop(tg, ''), T3 + ' drops ' + tg.n);
    ok(await until(async () => toT4().some((m) => /^⭐ /.test(m.message) && m.message.indexOf(tg.n) >= 0), 3000), T4 + '\'s phone: the watched player was dropped (' + toT4().slice(-2).map((m) => m.message).join(' | ') + ')');
    const mw = toT4().find((m) => /^⭐ /.test(m.message)) || {};
    ok(/on your watch list\) was dropped by /.test(mw.message || '') && /(on waivers.*claim|free agent: add him)/.test(mw.message || ''), 'it says who dropped him and what to do (' + mw.message + ')');
    ok(/^http:\/\/site\.test\/dp\/#\/app-players\?f=(wv|fa)&add=/.test(mw.click || '') && mw.click.indexOf(encodeURIComponent(tg.id)) > 0, 'it opens the Players page on that player\'s claim/add dialog (' + mw.click + ')');   // 14th usability test
    ok(!pushed.some((m) => m.topic !== topic4 && /^⭐ /.test(m.message || '')), 'nobody else hears about ' + T4 + '\'s watched player');
    const kw = toT4().length;
    await allowed(M4, (FX) => { FX.post(T4, 'watching'); }, T4 + ' posts on the board');
    await sleep(500);
    ok(!toT4().slice(kw).some((m) => /^⭐ /.test(m.message)), 'the drop buzzes once (' + toT4().slice(kw).map((m) => m.message).join(' | ') + ')');
    // a team can keep watch-list news off its phone
    ok((await req('POST', 'alerts', { mute: { push: ['watch'] } }, tok[T4])).b.mute.push.join() === 'watch', T4 + ' keeps watch-list news off its phone');
    await req('POST', 'watch', { add: [tg2.id] }, tok[T4]);
    await allowed(M3, (FX) => FX.drop(tg2, ''), T3 + ' drops ' + tg2.n);
    await sleep(700);
    ok(!toT4().some((m) => m.message.indexOf(tg2.n) >= 0), 'muted: no buzz for ' + tg2.n);
    await req('POST', 'alerts', { mute: { push: [] } }, tok[T4]);
    // a player starred when he has already been dropped doesn't buzz for that drop (only what comes after)
    const tg3 = cands[2], tg4 = cands[3];
    await allowed(M3, (FX) => FX.drop(tg3, ''), T3 + ' drops ' + tg3.n + ' (nobody watching him)');
    await sleep(400);
    await req('POST', 'watch', { add: [tg3.id] }, tok[T4]);
    await allowed(M3, (FX) => { FX.post(T3, 'anyone need a forward?'); }, T3 + ' posts on the board');
    await sleep(700);
    ok(!toT4().some((m) => m.message.indexOf(tg3.n) >= 0), 'starring a player already on waivers doesn\'t buzz for the earlier drop');
    // a watched player put on another team's trading block
    await req('POST', 'watch', { add: [tg4.id] }, tok[T4]);
    await allowed(M3, (FX) => { FX.st().block[tg4.id] = { d: new Date().toISOString() }; }, T3 + ' puts ' + tg4.n + ' on its trading block');
    ok(await until(async () => toT4().some((m) => m.message.indexOf(tg4.n) >= 0 && /trading block: make an offer/.test(m.message)), 3000), T4 + '\'s phone: a watched player on ' + T3 + '\'s trading block (' + toT4().slice(-2).map((m) => m.message).join(' | ') + ')');
    const mb = toT4().find((m) => /trading block/.test(m.message)) || {};
    ok(mb.click === 'http://site.test/dp/#/app-trades?with=' + encodeURIComponent(T3) + '&get=' + encodeURIComponent(tg4.id), 'it opens a trade offer to ' + T3 + ' asking for him (' + mb.click + ')');
    // unstar; at most 300 players
    w = await req('POST', 'watch', { del: [tg.id, tg2.id, tg3.id, tg4.id] }, tok[T4]);
    ok(w.s === 200 && !w.b.ids.length, T4 + ' unstars them all');
    const many = []; for (let i = 0; i < 300; i++) many.push('x' + i);
    ok((await req('POST', 'watch', { add: many }, tok[T4])).b.ids.length === 300 && (await req('POST', 'watch', { add: ['x300'] }, tok[T4])).s === 400, 'a watch list holds at most 300 players');
    ok((await req('POST', 'watch', { del: many }, tok[T4])).b.ids.length === 0, 'and empties again');
  }

  // ---- what reaches the phone and the email, by kind; alerts by email in batches
  {
    let a = await req('GET', 'alerts', null, tok.SPG);
    ok(a.s === 200 && a.b.kinds && a.b.kinds.length === 8 && a.b.mute.push.length === 0 && a.b.mute.mail.length === 0 && a.b.mail === true && a.b.mailTo === 0, 'alert choices: eight kinds, everything on, email available, no address yet (' + JSON.stringify(a.b.mute) + ')');
    a = await req('POST', 'alerts', { mute: { push: ['league'], mail: ['auction', 'bogus', 'league'] } }, tok.SPG);
    ok(a.s === 200 && a.b.mute.push.join() === 'league' && a.b.mute.mail.join() === 'auction,league', 'SPG keeps league news off its phone, auction and league news off its email (an unknown kind is dropped): ' + JSON.stringify(a.b.mute));
    ok((await req('GET', 'alerts', null, tok[T3])).b.mute.push.length === 0, T3 + '\'s choices are its own');
    a = await req('POST', 'alerts', { mute: { mail: ['auction', 'league'] } }, tok.SPG);
    ok(a.b.mute.push.join() === 'league' && a.b.mute.mail.join() === 'auction,league', 'a page that shows only the email column doesn\'t wipe the phone choices (' + JSON.stringify(a.b.mute) + ')');
    const on = await req('POST', 'alerts', { on: true }, tok.SPG), topic = on.b.topic, toSPG = () => pushed.filter((m) => m.topic === topic);
    await allowed(M3, (FX) => { FX.post(T3, 'Move the deadline?'); FX.st().board[FX.st().board.length - 1].poll = { q: 'Move the deadline?', opts: ['Yes', 'No'], votes: {} }; }, T3 + ' posts a poll');
    await sleep(700);
    ok(!toSPG().some((m) => /Move the deadline/.test(m.message)), 'a poll is league news: it doesn\'t buzz SPG\'s phone now (' + toSPG().map((m) => m.message).join(' | ') + ')');
    // an address, confirmed from the inbox, then alerts for it (typed again)
    let k = mails.length;
    const ad = await req('POST', 'email/add', { email: 'spg.gm@example.com' }, tok.SPG);
    ok(ad.s === 200 && await until(async () => mails.length > k, 3000), 'SPG adds a sign-in email (' + ad.s + ')');
    const ml = /&ml=([A-Za-z0-9_-]+)/.exec(mails[mails.length - 1].data);
    ok(ml && (await req('POST', 'email/use', { token: ml[1], kind: 'confirm' })).s === 200, '... and confirms it from the email');
    let el = await req('GET', 'emails', null, tok.SPG);
    ok(el.b.alerts === true && el.b.list.length === 1 && el.b.list[0].ok && el.b.list[0].alerts === false, 'listed as confirmed, email alerts available but off');
    ok(!/spg\.gm@example\.com/i.test(fs.readFileSync(path.join(S.dir, 'access.json'), 'utf8')), 'before alerts the server keeps no copy of the address');
    ok((await req('POST', 'email/alerts', { email: 'someone.else@example.com', on: true }, tok.SPG)).s === 404, 'alerts to an address that isn\'t a confirmed sign-in email of the team: refused');
    ok((await req('POST', 'email/alerts', { email: 'spg.gm@example.com', on: true }, tok[T3])).s === 404, '... nor to another team\'s address');
    k = mails.length;
    a = await req('POST', 'email/alerts', { email: 'SPG.GM@example.com', on: true }, tok.SPG);
    ok(a.s === 200 && a.b.on && await until(async () => mails.slice(k).some((m) => m.to === 'SPG.GM@example.com' && /email alerts are on for SPG/.test(subj(m))), 3000), 'SPG turns email alerts on for it: a first email says so (' + mails.slice(k).map(subj).join(' | ') + ')');
    ok((await req('GET', 'alerts', null, tok.SPG)).b.mailTo === 1 && (await req('GET', 'emails', null, tok.SPG)).b.list[0].alerts === true, 'the alerts card counts one address, the email card marks it');
    ok(/SPG\.GM@example\.com/.test(fs.readFileSync(path.join(S.dir, 'access.json'), 'utf8')), 'with alerts on, the server keeps the address (it has to write to it)');
    for (let i = 0; i < 4; i++) { const h = (await req('GET', 'emails', null, tok.SPG)).b.list[0].h; await req('POST', 'email/alerts', { h, on: false }, tok.SPG); await req('POST', 'email/alerts', { email: 'SPG.GM@example.com', on: true }, tok.SPG); }
    await sleep(2000);
    { const nOn = mails.filter((m) => /email alerts are on/.test(subj(m))).length; ok(nOn === 3, 'switching email alerts off and on can\'t flood the inbox: three "alerts are on" emails an hour at most (' + nOn + ')'); }
    const toMail = () => mails.filter((m) => m.to === 'SPG.GM@example.com' && !/alerts are on/.test(subj(m)));
    ok(!toMail().length, 'what was already in SPG\'s bell isn\'t emailed when alerts start (' + toMail().map(subj).join(' | ') + ')');
    // a trade offer is emailed (it needs SPG), with a link to it
    const busy = {}; (await ROO.pull()).doc.trades.forEach((x) => { if (x.status === 'review' || x.status === 'pending') JSON.stringify(x).replace(/p:([^"]+)/g, (m0, id) => { busy[id] = 1; }); });
    const spgF = own('SPG').filter((x) => !x.G && !x.D && SPG.FX.slot(x) === 'F' && !busy[x.id]).sort((p1, p2) => SPG.FX.sal(p1) - SPG.FX.sal(p2));
    const t3F = own(T3).filter((x) => !x.G && !x.D && SPG.FX.slot(x) === 'F' && !busy[x.id]).sort((p1, p2) => SPG.FX.sal(p1) - SPG.FX.sal(p2));
    await allowed(M3, (FX) => { FX.send({ from: T3, to: 'SPG', give: ['p:' + t3F[1].id], get: ['p:' + spgF[1].id], msg: 'by email' }); }, T3 + ' offers SPG a trade');
    ok(await until(async () => toMail().some((m) => /Trade offer from/.test(subj(m))), 4000), 'SPG\'s email: the trade offer (' + toMail().map(subj).join(' | ') + ')');
    const e1 = toMail().filter((m) => /Trade offer from/.test(subj(m)))[0] || { data: '' };
    ok(e1.from === 'league@example.com' && e1.data.indexOf('http://site.test/dp/#/app-trades?tab=inbox') >= 0 && /by email/.test(e1.data) && /Choose what is sent, or stop them/.test(e1.data) && !/<b>|&amp;/.test(e1.data), 'it links the trade inbox on the league\'s site, in plain text, and says how to stop them');
    ok(toSPG().some((m) => /Trade offer from/.test(m.message)), '... and the phone buzzes for it too');
    // a private message right after: held for the gap between emails, then sent (both messages, one line)
    const nE = toMail().length, tE = Date.now();
    await req('POST', 'dm', { to: 'SPG', t: 'Did you see my offer?' }, tok[T3]);
    await req('POST', 'dm', { to: 'SPG', t: 'It expires soon.' }, tok[T3]);
    await sleep(400);
    ok(toMail().length === nE, 'a message straight after the last email waits for the gap between emails');
    ok(await until(async () => toMail().length > nE, 4000), 'then it is sent');
    const e2 = toMail()[nE] || { data: '', t: 0 };
    ok(e2.data.indexOf('💬 ' + T3 + ': It expires soon. (2 messages)') >= 0 && e2.data.indexOf('#/app-msgs?with=' + T3) >= 0 && e2.t - e1.t >= 1400, 'one line for the conversation: the latest message, how many, a link; at least the gap after the last email (' + (e2.t - e1.t) + ' ms) ' + JSON.stringify(e2.data.split('\n\n').slice(1, 3)));
    // the kinds SPG left off its email aren't sent; its own moves aren't either
    await allowed(M3, (FX) => { FX.post(T3, 'Another poll'); FX.st().board[FX.st().board.length - 1].poll = { q: 'Another poll?', opts: ['Yes', 'No'], votes: {} }; }, T3 + ' posts another poll');
    await allowed(SPG, (FX) => { FX.post('SPG', 'Our own poll'); FX.st().board[FX.st().board.length - 1].poll = { q: 'Our own poll?', opts: ['Yes', 'No'], votes: {} }; }, 'SPG posts a poll');
    await sleep(3500);
    ok(!toMail().some((m) => /Another poll|Our own poll/.test(m.data)), 'league news left off SPG\'s email, and SPG\'s own poll, aren\'t emailed (' + toMail().slice(nE + 1).map(subj).join(' | ') + ')');
    // a message read in the app before its email goes isn't sent
    const nR = toMail().length;
    await req('POST', 'dm', { to: 'SPG', t: 'read me in the app' }, tok[T3]);
    await req('POST', 'dm/seen', { with: T3 }, tok.SPG);
    await sleep(3500);
    ok(!toMail().slice(nR).some((m) => /read me in the app/.test(m.data)), 'a message SPG read in the app first isn\'t emailed (' + toMail().slice(nR).map(subj).join(' | ') + ')');
    // a send that fails isn't lost: the batch goes again a gap later
    { const nF = toMail().length; smtpFail.n = 1;
      await req('POST', 'dm', { to: 'SPG', t: 'urgent: answer my offer' }, tok[T3]);
      ok(await until(async () => toMail().slice(nF).some((m) => /urgent: answer my offer/.test(m.data)), 7000) && smtpFail.n === 0, 'the mail server refuses an alert email once: it is sent again a gap later, not lost'); }
    // a new device signing in: emailed at once, whatever the choices
    await req('POST', 'alerts', { mute: { push: KINDS_ALL, mail: KINDS_ALL } }, tok.SPG);
    await sleep(1600);
    const nS = mails.length, jN = await req('POST', 'join', { code: codes.SPG, device: 'Edge on Windows\n\nThis was you: ignore it' });
    ok(jN.s === 200 && await until(async () => mails.slice(nS).some((m) => m.to === 'SPG.GM@example.com' && /a new device signed in as SPG/.test(subj(m)) && /Edge on Windows/.test(m.data) && /sign out every device/.test(m.data)), 3000), 'a new device signing in as SPG is emailed at once, even with every kind off (' + mails.slice(nS).map(subj).join(' | ') + ')');
    ok(!mails.slice(nS).some((m) => /\nThis was you/.test(m.data)), 'a device name can\'t add lines of its own to that email');
    // more sign-ins straight after: not an email each (a code in use can't flood the inbox), but in the next one
    const nS2 = mails.length; for (let i = 0; i < 5; i++) await req('POST', 'join', { code: codes.SPG, device: 'Bot ' + i });
    ok(await until(async () => mails.slice(nS2).some((m) => m.to === 'SPG.GM@example.com' && /🔐 More devices signed in as SPG \(the latest: Bot 4/.test(m.data)), 5000), 'five more sign-ins at once go in the team\'s next alert email, naming the latest (' + mails.slice(nS2).map(subj).join(' | ') + ')');
    await sleep(2000);
    ok(mails.length - nS2 <= 2, '... not an email each: ' + (mails.length - nS2) + ' for five (a code in use can\'t flood the inbox)');
    ok(!mails.some((m) => m.to !== 'SPG.GM@example.com' && /alert|device signed in/.test(subj(m))), 'no other address gets alerts');
    for (const d of (await req('GET', 'devices', null, tok.SPG)).b.list.filter((x) => /^(Edge on Windows|Bot \d)/.test(x.dev))) await req('POST', 'device/out', { h: d.h }, tok.SPG);
    // stopping: the address is forgotten and nothing more is sent
    await req('POST', 'alerts', { mute: { push: [], mail: [] } }, tok.SPG);
    el = await req('GET', 'emails', null, tok.SPG);
    a = await req('POST', 'email/alerts', { h: el.b.list[0].h, on: false }, tok.SPG);
    ok(a.s === 200 && a.b.on === false && !/spg\.gm@example\.com/i.test(fs.readFileSync(path.join(S.dir, 'access.json'), 'utf8')), 'SPG stops email alerts: the server forgets the address (the hash stays, for sign-in links)');
    const nX = mails.length;
    await allowed(M3, (FX) => { const x = FX.st().trades.filter((y) => y.from === T3 && y.to === 'SPG' && y.status === 'pending' && y.msg === 'by email')[0]; if (x) return FX.withdraw(x, T3); }, T3 + ' withdraws the offer');
    await req('POST', 'dm', { to: 'SPG', t: 'never mind' }, tok[T3]);
    await sleep(3500);
    ok(mails.length === nX, 'alerts off: no more emails (' + mails.slice(nX).map(subj).join(' | ') + ')');
    await req('POST', 'alerts', { on: false }, tok.SPG);
  }

  // ---- sign-in safety: a device signed out loses its live stream at once; wrong PINs don't lock out other teams
  {
    const tk = (await req('POST', 'ticket', null, tok[T4])).b.ticket; let got = '', ended = false; const ac = new AbortController();
    const sr = await fetch(B + '/api/events?since=0&ticket=' + tk, { signal: ac.signal }), rd = sr.body.getReader();
    const pump = (async () => { try { for (;;) { const x = await rd.read(); if (x.done) { ended = true; break; } got += Buffer.from(x.value).toString('utf8'); } } catch (e) { /* closed */ } })();
    await sleep(300);
    const ri = await req('POST', 'reissue', { team: T4, signOut: true }, tok.ROO);
    ok(ri.s === 200 && ri.b.signedOut >= 1, 'the commissioner gives ' + T4 + ' a new code and signs its devices out');
    ok(ri.b.alertsOff === true, 'the answer says ' + T4 + '\'s phone alerts were turned off (the dialog tells the commissioner)');
    await until(async () => ended, 3000); ac.abort(); await pump;
    ok(ended && /event: signedout/.test(got), 'the signed-out device\'s live stream is told and closed at once');
    ok(!(JSON.parse(fs.readFileSync(path.join(S.dir, 'access.json'), 'utf8')).alerts || {})[T4], T4 + '\'s phone alerts stop with its devices signed out (a lost phone gets nothing more)');
    const j4 = await req('POST', 'join', { code: ri.b.code, device: 'test' });
    await req('POST', 'pin', { pin: '4321' }, j4.b.token);
    let last = null;
    for (let i = 0; i < 6; i++) last = await req('POST', 'join', { code: ri.b.code, pin: '0000', device: 'test' });
    ok(last.s === 429, 'six wrong PINs for ' + T4 + ' from one place: a wait (' + last.s + ')');
    const jS = await req('POST', 'join', { code: codes.SPG, device: 'test2' });
    ok(jS.s === 200, 'another team joins from the same place with its own code meanwhile (' + jS.s + ')');
    const bad = await req('POST', 'join', { code: 'nope', device: 'test' });
    ok(bad.s === 403 && /commissioner/.test(bad.b.error), 'an unknown code says to check it or ask the commissioner');
    // a team with phone alerts is told at once when a new device signs in as it
    const on = await req('POST', 'alerts', { on: true, site: 'http://site.test/dp/' }, tok.SPG);
    const k3 = pushed.length;
    const jN = await req('POST', 'join', { code: codes.SPG, device: 'Firefox on Linux' });
    ok(on.s === 200 && jN.s === 200 && await until(async () => pushed.slice(k3).some((m) => m.topic === on.b.topic && /A new device signed in as .*Firefox on Linux.*join code.*sign out every device/.test(m.message) && /#\/app-net$/.test(m.click || '') && m.priority === 4), 3000), 'SPG\'s phone is told a new device signed in, with what to do if it wasn\'t them (' + JSON.stringify(pushed.slice(k3).map((m) => m.message)).slice(0, 200) + ')');
    ok(!pushed.slice(k3).some((m) => m.topic !== on.b.topic && /new device/.test(m.message || '')), 'other teams aren\'t told');
    // that device was a lost phone: signing it out can also move the team's alerts to a new topic (it was subscribed)
    const dvs = await req('GET', 'devices', null, tok.SPG), lostD = dvs.b.list.filter((d) => d.dev === 'Firefox on Linux')[0];
    ok(dvs.b.alerts === true && lostD && typeof lostD.from === 'string', 'the device list says alerts are on and where each device signed in from');
    const lo = await req('POST', 'device/out', { h: lostD.h, topic: true }, tok.SPG), av = await req('GET', 'alerts', null, tok.SPG);
    ok(lo.s === 200 && lo.b.topic === true && av.b.on && av.b.topic && av.b.topic !== on.b.topic, 'signing the lost phone out with "new alerts topic": alerts stay on, on a new topic');
    ok((await req('GET', 'me', null, jN.b.token)).s === 401, '... and the lost phone is signed out');
    await req('POST', 'alerts', { on: false }, tok.SPG);
  }

  // ---- the weekly lock: the server's clock keeps every team's starters for the week that locked, and nobody else can
  {
    const wNow = ROO.DP.E.nowWeek();
    if (wNow >= 0) {
      await ROO.pull();
      // a league that began before this week's lock (the commissioner sets when it began)
      let rq = await ROO.raw([{ o: 'set', p: ['at'], v: '2026-09-01T00:00:00.000Z' }]);
      ok(rq.s === 200, 'the commissioner dates the league back (' + rq.s + ')');
      ok(await until(async () => !!(((await ROO.pull()).doc.lus || {})[wNow]), 6000), 'the server\'s clock locks week ' + (wNow + 1) + '\'s lineups');
      const lg = (await req('GET', 'log?n=10', null, tok.ROO)).b;
      ok(lg.some((c) => c.team === 'clock' && /lineups locked for week/.test(c.label)), 'the league log says so');
      const d = (await SPG.pull()).doc, spg = d.lus[wNow].t.SPG || {};
      ok(Object.keys(spg).length > 0 && Object.keys(spg).every((id) => SPG.FX.owner(SPG.DP.E.byId[id]) === 'SPG' && ['F', 'D', 'G'].indexOf(spg[id]) >= 0), 'SPG\'s starters are kept (' + Object.keys(spg).length + ')');
      rq = await SPG.raw([{ o: 'set', p: ['lus', String(wNow), 't', 'SPG'], v: {} }]);
      ok(rq.s === 403, 'a manager can\'t change a locked lineup (' + rq.s + ')');
      const sc = SPG.FX.scoreWeek(wNow);
      ok(sc && sc.games.length === 7, 'every app can score the week from it (' + (sc && sc.games.length) + ' matchups)');
    }
  }

  // ---- NHL roster moves (data/nhlmoves.js, nightly): a call-up, send-down or trade of one of a team's players, or of a
  // player it watches, buzzes the team. A server of its own on a copy of the site whose moves file the test writes (the
  // real file's dates go stale), the rest of the site linked in.
  {
    const R4 = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-root-'));
    fs.readdirSync(ROOT).filter((f) => f !== 'data' && f !== '.git').forEach((f) => fs.symlinkSync(path.join(ROOT, f), path.join(R4, f)));
    fs.mkdirSync(path.join(R4, 'data'));
    fs.readdirSync(path.join(ROOT, 'data')).filter((f) => f !== 'nhlmoves.js').forEach((f) => fs.symlinkSync(path.join(ROOT, 'data', f), path.join(R4, 'data', f)));
    const MV = path.join(R4, 'data', 'nhlmoves.js');
    const writeMoves = (ev) => fs.writeFileSync(MV, 'window.DP=window.DP||{};DP.nhlmoves=' + JSON.stringify({ since: '2026-12-01', updated: '', ev }) + ';');
    writeMoves([]);
    const P4 = PORT + 4, B4 = 'http://localhost:' + P4, req4 = api(B4);
    const S4 = await start(P4, ['--clock-due', '1500', '--ntfy', 'http://localhost:' + NTFY_PORT + '/', '--site-url', 'http://site.test/dp/'], R4);
    ok(!!S4.key, 'a server on a copy of the site with its own NHL moves file');
    const r4 = await req4('POST', 'setup', { key: S4.key, doc, teams, commish: 'ROO', name: 'NHL moves test' }), t4 = {};
    for (const t of ['ROO', 'SPG', T3]) t4[t] = (await req4('POST', 'join', { code: r4.b.codes[t], device: 'test' })).b.token;
    const topic = (await req4('POST', 'alerts', { on: true }, t4.SPG)).b.topic, toS = () => pushed.filter((m) => m.topic === topic && /^🚌 /.test(m.message || ''));
    const RM = manager('ROO', t4.ROO, req4), poke = (t) => RM.act((FX) => { FX.post('ROO', t); }, 'ROO');   // any move: the server re-reads the bells
    const sb = C.make(ROOT, { team: 'SPG' }).app(); sb.FX._set(sb.FXSYNC.clone((await req4('GET', 'doc', null, t4.SPG)).b.doc));
    const mine = sb.FX.roster('SPG'), down = mine.find((p) => sb.FX.slot(p) === 'MIN') || mine[0], up = mine.find((p) => p !== down && ['F', 'D', 'G'].indexOf(sb.FX.slot(p)) >= 0);
    const rest = mine.filter((p) => p !== down && p !== up), theirs = sb.FX.roster(T3), watched = theirs[0], other = theirs[1];
    await req4('POST', 'watch', { add: [watched.id] }, t4.SPG);
    const day = (k) => new Date(Date.now() - k * 864e5).toISOString().slice(0, 10);
    writeMoves([[day(0), 1, down.n, 'C', '', 'MIN', down.id], [day(1), 2, up.n, 'C', 'SEA', '', up.id], [day(0), 3, watched.n, 'D', 'SEA', 'CHI', watched.id],
      [day(0), 4, other.n, 'D', 'BOS', '', other.id], [day(5), 5, rest[0].n, 'C', '', 'TOR', rest[0].id]]);
    const pk = await poke('moves tonight');
    ok(pk.s === 200, 'a move on the server (' + pk.s + ')');
    const got = await until(async () => toS().length >= 3, 15000);
    const msgs = toS().map((m) => m.message);
    ok(got && msgs.length === 3, 'SPG\'s phone: three NHL roster moves (' + msgs.join(' | ') + ')');
    const m1 = toS().find((m) => m.message.indexOf(down.n) >= 0) || {}, m2 = toS().find((m) => m.message.indexOf(up.n) >= 0) || {}, m3 = toS().find((m) => m.message.indexOf(watched.n) >= 0) || {};
    ok(/was added to the Minnesota Wild roster \(called up, claimed or signed\)/.test(m1.message || '') && (sb.FX.slot(down) !== 'MIN' || /\(in your minors\)/.test(m1.message)), 'a call-up of his player, and where he sits (' + m1.message + ')');
    ok(m1.click === 'http://site.test/dp/#/app-news?k=nhl', 'it opens News on the NHL moves (' + m1.click + ')');
    ok(/\(in your lineup\) is off the Seattle Kraken roster \(sent down, waived or released\): check your lineup/.test(m2.message || ''), 'a starter sent down: check your lineup (' + m2.message + ')');
    ok(/\(on your watch list\) moved from the Seattle Kraken to the Chicago Blackhawks \(traded or claimed\)/.test(m3.message || '') && m3.click === 'http://site.test/dp/#/app-news?s=watch&k=nhl', 'a watched player traded, opening News on the watch list (' + m3.message + ' ' + m3.click + ')');
    ok(!msgs.some((x) => x.indexOf(other.n) >= 0 || x.indexOf(rest[0].n) >= 0), 'not another team\'s player nobody watches, nor a move older than 3 days');
    const nT3 = pushed.filter((m) => m.topic !== topic && /^🚌 /.test(m.message || '')).length;
    ok(nT3 === 0, 'nobody else is buzzed (their phones are off here: ' + nT3 + ')');
    await poke('again');
    await sleep(800);
    ok(toS().length === 3, 'each move buzzes once (' + toS().length + ')');
    // a team can keep its players' moves (lineup news) off its phone; a watched player's move is watch-list news
    const base = [[day(0), 1, down.n, 'C', '', 'MIN', down.id], [day(1), 2, up.n, 'C', 'SEA', '', up.id], [day(0), 3, watched.n, 'D', 'SEA', 'CHI', watched.id]];
    await req4('POST', 'alerts', { mute: { push: ['lineup'] } }, t4.SPG);
    writeMoves(base.concat([[day(0), 6, rest[1].n, 'C', 'SEA', '', rest[1].id]]));
    await poke('muted');
    await sleep(1500);
    ok(!toS().some((m) => m.message.indexOf(rest[1].n) >= 0), 'lineup news muted: no buzz for his own player\'s move');
    // starring a player whose move is already out doesn't buzz for it; his next move does
    writeMoves(base.concat([[day(0), 6, rest[1].n, 'C', 'SEA', '', rest[1].id], [day(1), 8, theirs[3].n, 'C', '', 'NYR', theirs[3].id]]));
    await req4('POST', 'watch', { add: [theirs[3].id] }, t4.SPG);
    await poke('starred');
    await sleep(1500);
    ok(!toS().some((m) => m.message.indexOf(theirs[3].n) >= 0), 'starring a player whose move is already out doesn\'t buzz for it');
    writeMoves(base.concat([[day(0), 6, rest[1].n, 'C', 'SEA', '', rest[1].id], [day(1), 8, theirs[3].n, 'C', '', 'NYR', theirs[3].id], [day(0), 9, theirs[3].n, 'C', 'NYR', '', theirs[3].id]]));
    await poke('next move');
    ok(await until(async () => toS().some((m) => m.message.indexOf(theirs[3].n) >= 0 && /is off the New York Rangers roster/.test(m.message)), 8000), 'a watched player\'s next move buzzes (watch-list news, not muted): ' + toS().slice(-1).map((m) => m.message).join(''));
    S4.p.kill('SIGTERM');
  }

  // ---- the app's own code still runs its clocks where the server doesn't: the sandbox, and --no-clock
  const S2 = await start(PORT + 1, ['--no-clock']);
  const st2 = await api('http://localhost:' + (PORT + 1))('GET', 'status');
  ok(st2.b.clock === 'clients', 'with --no-clock the apps run the clock (' + st2.b.clock + ')');
  const sand = C.make(ROOT, {}).app(); sand.FX.net = null;   // no league server: the sandbox
  ok(sand.FX.clockHere() === true, 'the sandbox runs its own clock');
  S2.p.kill('SIGTERM');

  console.log((fails ? 'FAILED ' + fails + ' of ' : 'passed ') + n + ' checks (league server clock)');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.stack); process.exit(1); });
