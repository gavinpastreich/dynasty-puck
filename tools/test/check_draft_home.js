#!/usr/bin/env node
/* Checks the draft at somebody's home (tools/auction-server/home.js --draft, docs/DRAFT_AT_HOME.md), beside the auction on the same computer:
   the first start with nothing typed (the auction's address with :8443 behind it, its folder for the copies, its teams' passwords), both rooms open at
   once and never one at the other's address, a few picks, a server that dies, a computer that goes off in the middle, a long stop (nobody loses a turn;
   with a time per pick it comes back paused), no internet, another computer that goes on with the copy, a try-out replaced by the real draft. A stand-in
   for Tailscale: a small front on this machine that both addresses lead to; nothing goes to the internet. The auction's own: check_auction_testnight.js.
   Usage: node tools/test/check_draft_home.js (about a minute; PORT= for the first of ten ports) */
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process'), os = require('os'), http = require('http');
const D = require(path.join(__dirname, '..', '..', 'assets', 'js', 'draft-core.js'));
const SRV = path.join(__dirname, '..', 'auction-server'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-drafthome-')), PORT = +process.env.PORT || 9640;
const YEAR = 1 + parseInt(JSON.parse(fs.readFileSync(path.join(SRV, '..', '..', 'config', 'league.json'), 'utf8')).season, 10);
let pass = 0, fail = 0; const kids = [];
const ok = (c, m, more) => { if (c) pass++; else { fail++; console.log('  ✗ ' + m + (more === undefined ? '' : '  → ' + (typeof more === 'string' ? more : JSON.stringify(more)).slice(0, 900))); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < (ms || 8000);) { let x; try { x = await f(); } catch (e) { x = null; } if (x) return x; await sleep(100); } return null; };
process.on('exit', () => kids.forEach((k) => { try { k.kill('SIGTERM'); } catch (e) { /* gone */ } }));

// ---- Tailscale's stand-in: https://dynasty-auction.tail1234.ts.net is the front on `f443`, the same with :8443 the one on `f8443`; where each leads is in `to`
const AUCTION = PORT, DRAFT = PORT + 1, f443 = PORT + 2, f8443 = PORT + 3, OUT = PORT + 4, DRAFT2 = PORT + 5, NAME = 'https://dynasty-auction.tail1234.ts.net', to = { [f443]: AUCTION, [f8443]: DRAFT };
const front = (a) => http.createServer((q, r) => { const o = http.request({ host: '127.0.0.1', port: to[a], path: q.url, method: q.method, headers: Object.assign({}, q.headers, { 'x-forwarded-for': '203.0.113.7' }) }, (x) => { r.writeHead(x.statusCode, x.headers); x.pipe(r); }); o.on('error', () => { r.writeHead(502); r.end(); }); q.pipe(o); }).listen(a, '127.0.0.1');
const hook = path.join(TMP, 'hook.js'); fs.writeFileSync(hook, 'const f = globalThis.fetch; globalThis.fetch = (u, o) => { u = String(u); if (u.startsWith("' + NAME + ':8443")) u = u.replace("' + NAME + ':8443", "http://127.0.0.1:' + f8443 + '"); else if (u.startsWith("' + NAME + '")) u = u.replace("' + NAME + '", "http://127.0.0.1:' + f443 + '"); else if (!/^http:..127\\.0\\.0\\.1:/.test(u)) return Promise.reject(new Error("no internet in this check: " + u)); return f(u, o); };');
let outside = null; const world = (on) => new Promise((r) => { if (on) { outside = http.createServer((q, s) => s.end()).listen(OUT, '127.0.0.1', r); } else { outside.closeAllConnections(); outside.close(r); } });

const pc = (n) => { const d = path.join(TMP, 'pc' + n); fs.mkdirSync(d, { recursive: true }); return d; }, folder = (n, room) => path.join(pc(n), 'DynastyPuck', room + '-' + YEAR), cloud = path.join(TMP, 'auction copy');
function go(n, ...x) {
  const p = cp.spawn(process.execPath, [path.join(SRV, 'home.js')].concat(x, ['--check-outside', '127.0.0.1:' + OUT, '--every-ms', '1000', '--copy-ms', '400', '--tick-ms', '200', '--down-pause-secs', '5']), { stdio: ['ignore', 'pipe', 'pipe'], env: Object.assign({}, process.env, { HOME: pc(n), USERPROFILE: pc(n), NODE_OPTIONS: '--require ' + hook }) });
  kids.push(p); p.out = ''; p.stdout.on('data', (d) => { p.out += d; }); p.stderr.on('data', (d) => { p.out += d; }); p.end = new Promise((r) => p.once('exit', r)); return p;
}
const says = async (n, ...x) => { const p = go(n, ...x), over = await Promise.race([p.end.then(() => 1), sleep(25000)]); if (!over) { p.kill('SIGINT'); await p.end; return 'It went on running: ' + p.out; } return p.exitCode + ' ' + p.out; }, ready = (p) => until(() => /Ctrl\+C stops it/.test(p.out) && p.out, 30000), stop = async (p) => { p.kill('SIGINT'); await p.end; };
const serverOf = (n, room) => +/ (\d+)@/.exec(fs.readFileSync(path.join(folder(n, room), 'alive'), 'utf8'))[1];
const off = async (p, n) => { const s = serverOf(n, 'draft'); p.kill('SIGKILL'); process.kill(s, 'SIGKILL'); await p.end; };   // (the power is gone: both at the same moment)
const caller = (port) => async (method, url, tok, b) => { const r = await fetch('http://127.0.0.1:' + port + url, { method, headers: Object.assign({}, tok ? { Authorization: 'Bearer ' + tok } : {}, b ? { 'Content-Type': 'application/json' } : {}), body: b ? JSON.stringify(b) : undefined }), j = await r.json(); j.http = r.status; return j; };
const T = ['AA', 'BB', 'CC', 'DD'], teams = T.map((t) => ({ t, name: 'Team ' + t, abbr: t }));
const auctionDoc = (test) => ({ id: 'au', settings: { name: 'Summer auction', test }, teams: teams.map((x) => Object.assign({ budget: 5000, spots: 15 }, x)), pool: Array.from({ length: 40 }, (_, i) => ({ id: 'p' + i, n: 'Player ' + i, pos: 'C', nhl: 'TOR', age: 25, v: 300 })) });
const draftDoc = (set) => ({ id: 'dr', settings: Object.assign({ name: 'Summer draft', year: YEAR }, set), teams: teams.map((x) => Object.assign({ color: '#2255aa' }, x)), order: [1, 2, 3].flatMap((r) => T.map((t) => ({ r, f: t, t }))), pool: Array.from({ length: 60 }, (_, i) => ({ id: 'c:p' + i, n: 'Prospect ' + String.fromCharCode(97 + Math.floor(i / 26)) + String.fromCharCode(97 + i % 26), g: 'FFDG'[i % 4], rk: i + 1 })), held: {} });
const linkIn = (o) => (/(http\S+#\/\S+\?server=\S+)/.exec(o) || [])[1] || '', q = (l) => new URLSearchParams(l.split('?')[1]);

(async function main() {
  const fr = [front(f443), front(f8443)]; await world(true);
  // ---- a computer without an auction: what is missing, in the draft's words
  let o = await says(9, '--draft'); ok(/^1 One thing is missing: the address[^]*docs\/DRAFT_AT_HOME\.md[^]*home\.js --draft --address https:\/\/\S+:8443/.test(o), 'no address: it says what is missing, and the line to type is the draft\'s', o);
  o = await says(9, '--draft', '--address', 'https://some-plain-words.trycloudflare.com'); ok(/^1 [^]*real draft\. Step 2 of docs\/DRAFT_AT_HOME/.test(o), 'an address that changes is refused', o);

  // ---- the auction runs on this computer
  const a = go(1, '--address', NAME, '--port', String(AUCTION), '--copy-to', cloud); o = await ready(a) || a.out; const ac = caller(f443), as = await ac('POST', '/api/setup', null, { key: q(linkIn(o)).get('key'), setup: auctionDoc(false), commishPassword: 'auction-commish-1' }); ok(as.ok, 'the auction runs beside it', as.err || o);

  // ---- the first start: nothing typed but --draft (and this check's port)
  let p = go(1, '--draft', '--port', String(DRAFT)); o = await ready(p) || p.out; let l = linkIn(o); const key = q(l).get('key');
  ok(/Nothing is set up yet\. Open this link/.test(o) && l.startsWith('https://gavinpastreich.github.io/dynasty-puck/#/draft-room?server=') && q(l).get('server') === NAME + ':8443' && key, 'the first start needs no address where the auction is: its own with :8443, and the link opens the draft room on the live site', o);
  ok(/The form offers the passwords the teams have in the auction: nobody needs a new one/.test(o), 'it says that the auction\'s passwords are offered', o); ok(o.includes('The draft is in  ' + folder(1, 'draft')) && o.includes('is copied to   ' + cloud), 'a folder of its own, and the copies go where the auction\'s go', o);
  ok(!/\bauction\b(?![-\/ ]copy|-)/i.test(o.replace(/dynasty-auction\S*|The form offers.*/g, '')), 'everything else it says is about a draft', o);
  const call = caller(f8443), hi = await call('GET', '/api/hello'), ha = await ac('GET', '/api/hello'); ok(hi.server === 'dynasty-puck-draft' && ha.server === 'dynasty-puck-auction', 'both rooms at once on one computer, each at its own address', [hi.server, ha.server]);
  o = await says(1, '--draft', '--address', NAME); ok(/^1 \S+ is the auction's address, on this computer\. The draft has one of its own[^]*--draft --address https:\/\/\S+:8443/.test(o), 'the auction\'s own address is refused, with the line to type', o);

  // ---- set up with the auction's passwords, a few picks
  const su = await call('POST', '/api/setup', null, { key, setup: draftDoc(), signIn: 'same' }); ok(su.ok && su.kept.length === 4, 'set up with the passwords of the auction', su);
  const tok = {}; for (const t of T) { const r = await call('POST', '/api/login', null, { team: t, password: as.passwords[t] }); ok(r.ok, t + ' signs in with its auction password', r.err); tok[t] = r.token; } const cm = (await call('POST', '/api/login', null, { team: '*commish*', password: 'auction-commish-1' })).token;
  const act = (c, tk, x) => c('POST', '/api/act', tk, { a: x }), see = async (c, t) => (await c('GET', '/api/state', tok[t])).view, made = (v) => v.order.filter((x) => x.p).map((x) => x.p).join();
  await until(() => /all is well · 0 in the room/.test(p.out)); ok(/all is well · \d in the room · copied/.test(p.out), 'before the start its line says that all is well', p.out.slice(-200));
  ok((await act(call, cm, { type: 'cm.start' })).ok, 'started'); await act(call, tok.CC, { type: 'queue', op: 'add', pid: 'c:p9' }); ok((await act(call, tok.AA, { type: 'pick', i: 0, pid: 'c:p0' })).ok && (await act(call, tok.BB, { type: 'pick', i: 1, pid: 'c:p1' })).ok, 'two picks');
  ok(!!await until(() => /all is well · 1\.03: Team CC is up since .* · 2 of 12 picks made · \d in the room · copied/.test(p.out)), 'its line says who is up, since when and how far it is', p.out.slice(-300));
  o = await says(1, '--draft'); ok(/^0 The draft is running already/.test(o) && q(linkIn(o)).get('server') === NAME + ':8443' && !/key=/.test(o), 'started twice: it says so, with the link for everybody', o);

  // ---- the server dies; the computer goes off; both come back with nothing lost, and with no word of a pause
  process.kill(serverOf(1, 'draft'), 'SIGKILL'); ok(!!await until(() => /The draft's server stopped by itself[^]*Starting it again/.test(p.out)) && !!await until(async () => made(await see(call, 'CC')) === 'c:p0,c:p1', 15000), 'a server that dies is started again, everybody still signed in', p.out.slice(-300));
  await off(p, 1); p = go(1, '--draft'); o = await ready(p) || p.out; ok(/The draft "Summer draft" is running\. 1\.03: Team CC is up since[^]*The link for everybody, the same as always/.test(o) && !/key=|PAUSED/.test(o), 'the power was out: the same line starts it, it says who is up, and the link is the same', o);
  let v = await see(call, 'CC'); ok(made(v) === 'c:p0,c:p1' && v.my.l.join() === 'c:p9' && !v.paused, 'every pick and the queue are there', [v.order, v.my]);
  // a long stop: without a time per pick nobody lost a thing, and nobody has to press anything
  const up = v.turn.at; await stop(p); ok(/Nobody can pick now; everything is kept\.[^]*Nobody loses a turn meanwhile/.test(p.out) && !/\bbid\b/.test(p.out), 'Ctrl+C says what that means for a draft', p.out.slice(-250)); await sleep(6500); p = go(1, '--draft'); o = await ready(p) || p.out; const gone = await until(async () => { const x = await see(call, 'CC'); return x.away && x; }, 15000);
  ok(/is running\. It was off since .*: nobody lost a turn, and there is nothing to do\. 1\.03: Team CC is up/.test(o) && !/PAUSED|"Go on"/.test(o), 'off for long: running again, nobody lost a turn, nothing to do', o); ok(gone && !gone.paused && gone.turn.at === up && (await act(call, tok.CC, { type: 'pick', i: 2, pid: 'c:p9' })).ok, '... and that is so: the same team is up, and picks', gone && [gone.paused, gone.away, gone.turn]);

  // ---- no internet: said in the draft's words, and it goes on by itself
  await world(false); ok(!!await until(() => /NOBODY CAN REACH THE ROOM since .*no internet\. Until it's back nobody can pick, and nobody loses a turn/.test(p.out), 25000), 'the internet is gone: it says so', p.out.slice(-300)); ok(!/nobody is sold/.test(p.out), '... and nothing about selling'); await sleep(3000); await world(true);
  ok(!!await until(() => /The room can be reached again/.test(p.out), 15000) && !(await see(call, 'DD')).paused, 'back: nothing to press', p.out.slice(-300));

  // ---- the address leads to the auction's room (the second line of step 2 not typed, or with the other number)
  await stop(p); to[f8443] = AUCTION; p = go(1, '--draft'); o = await ready(p) || p.out; ok(o.includes(NAME + ':8443 LEADS TO THE AUCTION, NOT HERE') && /step 2 of docs\/DRAFT_AT_HOME\.md/.test(o), 'an address that leads to the auction: said at once', o); ok(!!await until(() => /leads to the other room, the one for free agents/.test(p.out), 15000), '... and in the lines after it', p.out.slice(-300));
  to[f8443] = DRAFT; ok(!!await until(() => /The room can be reached again/.test(p.out), 15000), 'put right, it goes on');

  // ---- a time per pick: now a long stop does pause it
  ok((await act(call, cm, { type: 'cm.settings', patch: { clock: 3600 } })).ok, 'a time per pick is set'); await stop(p); ok(/Off for more than a minute, the draft comes back paused/.test(p.out), 'Ctrl+C says that it would come back paused', p.out.slice(-250)); await sleep(6500); p = go(1, '--draft'); o = await ready(p) || p.out;
  ok(/The draft "Summer draft" is PAUSED\. When people are back: open the room as the commissioner and press "Go on"/.test(o), 'with a time per pick a long stop pauses it, and the window says so', o); v = await until(async () => { const x = await see(call, 'DD'); return x.paused && x; }, 15000); ok(v && v.turn.left > 3.5e6, '... with the team\'s time as it was', v && v.turn);
  ok(!!await until(() => /PAUSED: "Go on" is in the room, for the commissioner · 1\.04: Team DD/.test(p.out)), '... and so do its lines', p.out.slice(-200)); await act(call, cm, { type: 'cm.resume' }); await act(call, cm, { type: 'cm.settings', patch: { clock: 0 } }); await act(call, tok.AA, { type: 'queue', op: 'add', pid: 'c:p20' }); ok((await act(call, tok.DD, { type: 'pick', i: 3, pid: 'c:p3' })).ok, 'and on it goes'); ok((await act(call, tok.AA, { type: 'offer', to: 'BB', give: [[8, 'AA']], want: [[9, 'BB']] })).ok && (await see(call, 'BB')).of[0].st === 'open', 'an offer is open');

  // ---- the computer breaks: another one, which never saw the auction, goes on with the copy
  await sleep(1200); const ci = path.join(cloud, 'draft-' + YEAR), f2 = 'http://127.0.0.1:' + f8443; ok(fs.readdirSync(ci).filter((f) => /^draft-.*-now\.json$/.test(f)).length === 2 && fs.existsSync(path.join(cloud, 'auction-' + YEAR)), 'the copies of the two rooms are in one place and apart', fs.readdirSync(ci)); await off(p, 1); to[f8443] = DRAFT2;
  o = await says(2, '--draft', '--from', path.join(cloud, 'auction-' + YEAR), '--address', f2); ok(/^1 No copy of a draft in/.test(o), 'the auction\'s copy isn\'t taken for the draft\'s', o);
  const b = go(2, '--draft', '--from', cloud, '--address', f2, '--port', String(DRAFT2)); o = await ready(b) || b.out; v = await see(call, 'AA'); ok(v && made(v) === 'c:p0,c:p1,c:p9,c:p3' && v.my.l.join() === 'c:p20' && v.paused, 'another computer goes on from the copy: every pick, the queue and the sign-ins, paused', v ? [made(v), v.my, v.paused] : o);
  ok(/Going on with the copy of .*What was picked after that is gone[^]*is PAUSED[^]*The draft room has moved\. Open this link[^]*It is back to how it stood .*: check your picks and your queue\./.test(o) && linkIn(o).includes('#/draft-room?server='), '... with the message for the group chat', o); ok((await call('POST', '/api/login', null, { team: 'BB', password: as.passwords.BB })).ok, '... and the old password works there'); { const y = (await see(call, 'BB')).of[0]; ok(y && y.st === 'dead' && /put back from a backup/.test(D.offerWhy(y)) && !(await act(call, tok.BB, { type: 'offer.yes', id: y.id })).ok, '... an offer in the copy is over: it may have been taken back since', y); } ok(/Passwords and sign-ins taken from backups\S* everybody stays signed in/.test(o) && !/missing/.test(o) && fs.existsSync(path.join(folder(2, 'draft'), 'access.json')), '... said without a fright, and kept there', o);
  await act(call, cm, { type: 'cm.resume' }); ok((await act(call, tok.AA, { type: 'pick', i: 4, pid: 'c:p20' })).ok, 'a pick there'); await sleep(1200);
  o = await says(1, '--draft'); ok(/^1 ANOTHER COMPUTER \([^]*RUNS THIS DRAFT NOW[^]*home\.js --draft --from "/.test(o), 'the first computer, back again, doesn\'t open a second room', o); await stop(b); to[f8443] = DRAFT;
  p = go(1, '--draft', '--from', cloud); o = await ready(p) || p.out; v = await see(call, 'BB'); ok(/The older draft that was on this computer is kept in/.test(o) && v && made(v) === 'c:p0,c:p1,c:p9,c:p3,c:p20', '... and can take it back, with the pick made there', [o.slice(0, 200), v && made(v)]);

  // ---- a lost password, and a new draft in the place of this one (the real one after a try-out)
  await stop(p); o = await says(1, '--draft', '--new-commish-password'); const pw = (/NEW COMMISSIONER PASSWORD: (\S+)/.exec(o) || [])[1]; ok(/^0 /.test(o) && pw && /Now start the draft again/.test(o), 'a lost commissioner password: one line', o);
  p = go(1, '--draft', '--new-setup-key'); o = await ready(p) || p.out; l = linkIn(o); ok(/To set the draft up from the start[^]*sign in as the commissioner, then open this link/.test(o) && q(l).get('key') && /#\/draft-room\?/.test(l), 'a new setup link for a draft in this one\'s place', o);
  const c2 = (await call('POST', '/api/login', null, { team: '*commish*', password: pw })).token, no = await call('POST', '/api/setup', c2, { key: q(l).get('key'), setup: draftDoc() }), yes = await call('POST', '/api/setup', c2, { key: q(l).get('key'), setup: draftDoc(), confirm: 'START OVER' }); ok(no.http === 409 && /START OVER/.test(no.err) && yes.ok && Object.keys(yes.passwords).length === 4, 'it asks before it replaces one', [no, yes.err]); await stop(p);
  o = await says(1, '--draft', '--verify'); ok(/^0 [^]*rebuilds state\.json exactly/.test(o), 'the records rebuild the draft', o);
  ok(D.audit === undefined || !D.audit(JSON.parse(fs.readFileSync(path.join(folder(1, 'draft'), 'state.json'), 'utf8'))).length, 'and its sums are right');

  // ---- all that time the auction went on as if it were alone
  ok(/all is well · 0 in the room/.test(a.out.slice(-400)) && !/stopped by itself|NOBODY CAN REACH THE ROOM since .*draft|DRAFT ROOM/.test(a.out) && (await ac('POST', '/api/login', null, { team: 'AA', password: as.passwords.AA })).ok, 'the auction beside it never noticed', a.out.slice(-500)); await stop(a); o = await says(1, '--verify'); ok(/^0 [^]*rebuilds state\.json exactly/.test(o), 'and its records are right', o);
  // the file to double-click on Windows: this program, with --draft, from the folder it stands in
  { const f = (n) => fs.readFileSync(path.join(SRV, n), 'utf8'), x = f('start-draft-at-home.bat'), y = f('start-at-home.bat'); ok(/home\.js --draft\r\n/.test(x) && !/--draft/.test(y) && x.split('\n').slice(0, -1).every((z) => z.endsWith('\r')) && x.includes('cd /d "%~dp0..\\.."'), 'the Windows file starts the draft, the other one the auction'); }
  fr.forEach((f) => { f.closeAllConnections(); f.close(); }); await world(false);
})().catch((e) => { fail++; console.log('  ✗ stopped: ' + (e.stack || e)); }).then(() => { fs.rmSync(TMP, { recursive: true, force: true }); console.log((fail ? '❌ ' : '✅ ') + 'draft at home: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); });
