#!/usr/bin/env node
/* Checks the auction room's server (tools/auction-server/server.js) end to end, with 14 teams signed in at once:
   setup with the setup key, team passwords and the commissioner's, wrong-password limits, the live stream to every
   room, what each team may see (no one else's max bids), 14 teams bidding on the same lot at the same instant (one
   wins each price), a storm of random moves from all 14, a hard crash and restart (nothing lost; replaying the records
   rebuilds the state), the pause after downtime, new passwords signing devices out, backups and a restore, the site's
   files (and nothing else) with --site, and CORS. Usage: node tools/test/check_auction_server.js */
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process'), os = require('os');
const A = require(path.join(__dirname, '..', '..', 'assets', 'js', 'auction-core.js'));
const VK = require('./view_kit.js');
const SERVER = path.join(__dirname, '..', 'auction-server', 'server.js');
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-auction-'));
const PORT = +process.env.PORT || 8840 + Math.floor(Math.random() * 100), URL0 = 'http://127.0.0.1:' + PORT;
let pass = 0, fail = 0, proc = null, out = '';
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function start(extra) {
  out = '';
  proc = cp.spawn(process.execPath, [SERVER].concat(extra || [], ['--port', String(PORT), '--dir', DIR, '--tick-ms', '200', '--down-pause-secs', '5', '--backup-every-ms', '1500', '--site']), { stdio: ['ignore', 'pipe', 'pipe'] });
  proc.stdout.on('data', (d) => { out += d; }); proc.stderr.on('data', (d) => { out += d; });
  return waitUp();
}
async function waitUp() { for (let i = 0; i < 100; i++) { try { const r = await fetch(URL0 + '/api/status'); if (r.ok) return; } catch (e) { /* not yet */ } await sleep(100); } throw new Error('server did not start: ' + out); }
function kill(sig) { return new Promise((r) => { if (!proc || proc.exitCode !== null) return r(); proc.once('exit', r); proc.kill(sig || 'SIGTERM'); }); }
async function call(method, p, tok, bodyObj) {
  const h = {}; if (tok) h.Authorization = 'Bearer ' + tok; if (bodyObj) h['Content-Type'] = 'application/json';
  const r = await fetch(URL0 + p, { method, headers: h, body: bodyObj ? JSON.stringify(bodyObj) : undefined });
  const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch (e) { j = { raw: txt }; }
  if (j.status !== undefined) j.astatus = j.status;   // the auction's own status field
  j.status = r.status; return j;
}
// somebody nobody has put up, sold or set a max on
const S0pid = (x) => { const v = x.view, gone = v.lots.concat(v.done).map((l) => l.pid).concat(Object.keys((v.my || {}).maxes || {})); return setupDoc().pool.map((p) => String(p.id)).filter((p) => !gone.includes(p)).pop(); };
const act = (tok, a) => call('POST', '/api/act', tok, { a });
// a live stream reader (server-sent events over fetch)
function stream(tok) {
  const st = { views: 0, last: null, log: [], err: null, ctl: new AbortController() };
  (async () => {
    const t = await call('POST', '/api/ticket', tok);
    if (!t.ok) { st.err = t.err; return; }
    try {
      const r = await fetch(URL0 + '/api/events?ticket=' + t.ticket, { signal: st.ctl.signal });
      st.status = r.status;
      const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
      for (;;) {
        const { value, done } = await rd.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i; while ((i = buf.indexOf('\n\n')) >= 0) {
          const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
          const ev = /^event: (\w+)/m.exec(chunk), data = /^data: (.*)$/m.exec(chunk);
          if (ev && ev[1] === 's' && data) { const m = JSON.parse(data[1]); st.views++; st.bytes = (st.bytes || 0) + chunk.length; st.last = m.view; st.log.push(...m.log); }
        }
      }
    } catch (e) { if (e.name !== 'AbortError') st.err = e.message; }
  })();
  return st;
}

const TEAMS = ['ROO', 'TommyG10', 'Wags8210', 'BULLIES', 'nbracken', 'SPG', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12', 'T13', 'T14'];
function setupDoc() {
  const pool = [];
  for (let i = 1; i <= 120; i++) pool.push({ id: 'p' + i, n: 'Player ' + i, pos: ['C', 'LW', 'RW', 'D', 'G'][i % 5], nhl: 'TOR', age: 20 + (i % 15), v: 100 + (i * 7) % 900, htd: i % 9 === 0 ? TEAMS[i % 14] : undefined });
  return { id: 'test27', settings: { name: 'Test auction', openSecs: 600, extSecs: 120, nomPerTeam: 3, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } },
    teams: TEAMS.map((t, i) => ({ t, name: 'Team ' + t, abbr: t.slice(0, 3).toUpperCase(), color: '#2255aa', budget: 1500 + i * 100, spots: 4 + (i % 4) })), pool };
}

(async function main() {
  await start();
  for (let i = 0; i < 200 && !/SETUP KEY: /.test(out); i++) await new Promise((r) => setTimeout(r, 50));   // (it can answer before its first lines arrive here)
  const key = (/SETUP KEY: (\S+)/.exec(out) || [])[1];
  ok(!!key, 'the setup key is printed at the first start');
  let h = await call('GET', '/api/hello');
  ok(h.ok && h.setup === false && h.astatus === 'none', 'hello before setup');
  ok((await call('POST', '/api/login', null, { team: 'ROO', password: 'x' })).status === 409, 'no sign-in before setup');
  ok((await call('POST', '/api/setup', null, { key: 'nope', setup: setupDoc() })).status === 403, 'setup with a wrong key refused');
  const bad = await call('POST', '/api/setup', null, { key, setup: Object.assign(setupDoc(), { teams: [{ t: 'A', budget: 1, spots: 1 }] }) });
  ok(bad.status === 400 && /2 to 40 teams/.test(bad.err), 'a bad setup is refused with the reason');
  const su = await call('POST', '/api/setup', null, { key, setup: setupDoc(), commishPassword: 'commish-secret-1', mid: 'setup-request-000001' });
  ok(su.ok && Object.keys(su.passwords).length === 14 && su.token, 'setup: 14 team passwords and a commissioner sign-in');
  // the browser lost the answer (a network change) and sends the same request again: the same answer, not "already set up"
  const su2 = await call('POST', '/api/setup', null, { key, setup: setupDoc(), commishPassword: 'commish-secret-1', mid: 'setup-request-000001' });
  ok(su2.ok && su2.token === su.token && su2.passwords.T14 === su.passwords.T14, 'the same setup sent again gets the same passwords back');
  ok((await call('POST', '/api/setup', null, { key: 'nope', setup: setupDoc(), mid: 'setup-request-000001' })).status === 403, '...only with the setup key');
  const again = await call('POST', '/api/setup', su.token, { key, setup: setupDoc() });
  ok(again.status === 409 && /START OVER/.test(again.err), 'setting up again needs START OVER typed (' + again.status + ')');
  const accRaw = fs.readFileSync(path.join(DIR, 'access.json'), 'utf8');
  ok(Object.values(su.passwords).every((pw) => accRaw.indexOf(pw) < 0) && accRaw.indexOf(su.token) < 0 && accRaw.indexOf(key) < 0, 'access.json holds no password, key or sign-in in the clear');
  const CM = su.token;
  h = await call('GET', '/api/hello');
  ok(h.setup && h.teams.length === 14 && h.astatus === 'setup', 'hello lists the teams for the sign-in page');

  // the calendar file: only once a date is set, and by the rules of the format (lines of at most 75 bytes, commas escaped)
  {
    const ics = async () => { const r = await fetch(URL0 + '/api/dates.ics'); return { code: r.status, type: r.headers.get('content-type') || '', x: await r.text() }; }, at = Date.now() + 5 * 864e5;
    const none = await ics(); await call('POST', '/api/act', CM, { a: { type: 'cm.settings', patch: { startAt: at, name: 'Été à l’enchère, partie 2; the Dynasty Puck summer auction' } } });
    const one = await ics(), L = one.x.split('\r\n'), whole = one.x.replace(/\r\n /g, '');
    ok(none.code === 404 && one.code === 200 && /^text\/calendar/.test(one.type), 'the auction\'s dates as a calendar file, once one is set');
    ok(L.every((l) => Buffer.byteLength(l) <= 75) && L[0] === 'BEGIN:VCALENDAR' && L[L.length - 2] === 'END:VCALENDAR' && whole.indexOf('SUMMARY:Été à l’enchère\\, partie 2\\; the Dynasty Puck summer auction opens\r\n') > 0 &&
      whole.indexOf('DTSTART:' + new Date(at).toISOString().replace(/[-:]|\.\d+/g, '')) > 0 && whole.split('BEGIN:VEVENT').length === 2, '... written the way calendars read it');
    await call('POST', '/api/act', CM, { a: { type: 'cm.settings', patch: { startAt: 0, name: 'Test auction' } } });
    ok((await ics()).code === 404, '... and gone with the date');
  }

  // sign-ins
  const tok = {};
  for (const t of TEAMS) {
    const pw = su.passwords[t], typed = t === 'SPG' ? pw.toLowerCase().replace('-', '') : pw;
    const r = await call('POST', '/api/login', null, { team: t, password: typed });
    ok(r.ok && r.me.t === t && !r.me.c, 'sign in as ' + t + (t === 'SPG' ? ' (typed in lower case, no dash)' : ''));
    tok[t] = r.token;
  }
  ok((await call('POST', '/api/login', null, { team: 'ROO', password: su.passwords.SPG })).status === 403, 'another team\'s password doesn\'t work');
  let lim = null;
  for (let i = 0; i < 9; i++) lim = await call('POST', '/api/login', null, { team: 'T14', password: 'guess' + i });
  ok(lim.status === 429, 'wrong passwords are limited (8 in 15 minutes)');
  ok((await call('POST', '/api/login', null, { team: 'T14', password: su.passwords.T14 })).status === 429, '...even the right one waits, from that address');
  const c2 = await call('POST', '/api/login', null, { team: '*commish*', password: 'commish-secret-1' });
  ok(c2.ok && c2.me.c && !c2.me.t, 'the commissioner signs in on another device');
  const el = await call('POST', '/api/elevate', tok.ROO, { password: 'commish-secret-1' });
  ok(el.ok && el.me.t === 'ROO' && el.me.c, 'a team device unlocks the commissioner tools with the commissioner password');
  ok((await act(tok.SPG, { type: 'cm.start' })).status === 409, 'a manager can\'t start the auction');

  // live streams for all 14 teams plus the commissioner
  const S14 = TEAMS.map((t) => stream(tok[t])), SC = stream(CM);
  // from here to the end, through the storm, the crash and the restore: each team also reads its auction twice, once whole (a page
  // that doesn't say what it has) and once with the parts it has left out. One more is planted wrong (view_kit.js)
  const LG = VK.ledger(), LB = VK.ledger(), FW = [], FP = [], reads = (t, tk) => { FW.push(VK.follow({ url: URL0, tok: tk, on: (g, x) => { LG.whole(t + ' ' + g, x); if (t === 'SPG') LB.whole(t + ' ' + g, x); } })); FP.push(VK.follow({ url: URL0, tok: tk, parts: 1, on: (g, x) => LG.seen(t, t + ' ' + g, x) })); };
  TEAMS.forEach((t) => reads(t, tok[t])); reads('commissioner', CM); const FB = VK.follow({ url: URL0, tok: tok.SPG, parts: 1, A: VK.staleCore(), on: (g, x) => LB.seen('SPG', 'SPG ' + g, x) });
  await sleep(500);
  ok(S14.every((s) => s.views >= 1), 'every room got the auction on connecting');
  ok((await act(CM, { type: 'cm.start' })).ok, 'the commissioner starts the auction');
  // a max set before the auction opened stays private
  ok((await act(tok.BULLIES, { type: 'max', pid: 'p7', amt: 777 })).ok, 'BULLIES sets a $7.77M max on p7 before he is up');
  const vSpg = await call('GET', '/api/state', tok.SPG), vB = await call('GET', '/api/state', tok.BULLIES);
  ok(JSON.stringify(vSpg).replace(/\d{13}/g, 'time').indexOf('777') < 0, 'another team\'s view has no trace of the max');
  ok(vB.view.my.maxes.p7 === 777, 'BULLIES sees his own max');
  const vCm = await call('GET', '/api/state', CM);
  ok(JSON.stringify(vCm).replace(/\d{13}/g, 'time').indexOf('777') < 0, 'the commissioner doesn\'t see max bids either');

  // what a team does in private reaches its own rooms and no other connection, and no number anyone else can read moves
  const T2 = stream(tok.BULLIES);
  for (let i = 0; i < 40; i++) { const x = await call('GET', '/api/status'); if (x.v === (vCm.view || {}).v && Date.parse(x.lastBackup) > 0 && T2.views && fs.readdirSync(path.join(DIR, 'backups')).some((f) => f.indexOf('-v' + x.v + '.') > 0 || f.indexOf('-v' + x.v + '-') > 0)) break; await sleep(100); }   // the start's own backup is made
  const look = async () => { const pick = (o, ks) => ks.map((k) => JSON.stringify(o[k])).join(); const a = await call('GET', '/api/status'), b = await call('GET', '/api/hello'), c = await call('GET', '/api/state', tok.SPG), d = await call('GET', '/api/state', CM), e = await call('GET', '/api/backups', CM), g = await call('GET', '/api/log?after=0', CM);
    [a, b].forEach((x) => { delete x.now; delete x.up; }); [c, d].forEach((x) => { delete x.view.now; }); return pick({ a, b, c, d, e, g }, ['a', 'b', 'c', 'd', 'e', 'g']); };
  const seen0 = await look(), sig = () => S14.concat([SC]).map((s) => s.views + '/' + s.bytes), s0 = sig(), t2 = T2.views, w0 = T2.last.wn, acts = [];
  acts.push(await act(tok.BULLIES, { type: 'max', pid: 'p7', amt: 778 }), await act(tok.BULLIES, { type: 'max', pid: 'p20', amt: 300 }), await act(tok.BULLIES, { type: 'max', pid: 'p20', amt: 0 }), await act(tok.BULLIES, { type: 'max', pid: 'p7', amt: 777 }),
    await act(tok.BULLIES, { type: 'queue', on: '', items: [{ pid: 'p30' }, { pid: 'p31', amt: 150 }] }), await act(tok.BULLIES, { type: 'queue', on: '', items: [] }),
    await call('POST', '/api/alerts', tok.BULLIES, { want: { p30: true } }), await call('POST', '/api/alerts', tok.BULLIES, { kinds: { bids: false } }), await call('POST', '/api/alerts', tok.BULLIES, { want: { p30: false }, kinds: { bids: true } }),
    await call('POST', '/api/alerts', tok.BULLIES, { hide: { p31: true } }), await call('POST', '/api/alerts', tok.BULLIES, { quiet: { on: true, from: 1380, to: 480, tz: 'UTC' } }), await call('POST', '/api/alerts', tok.BULLIES, { hide: { p31: false } }), await call('POST', '/api/alerts', tok.BULLIES, { quiet: { on: false } }));
  await sleep(4200);   // (long enough for the clock to tick and a timed backup to be made)
  ok(acts.every((r) => r.ok), 'private moves: two maxes set and changed, a queue, the ★ list, a hidden player, the alerts, quiet hours');
  const s1 = sig(), bi = TEAMS.indexOf('BULLIES'); s0[bi] = s1[bi] = '';
  ok(s1.join() === s0.join(), 'no other room gets a single message, the commissioner\'s included (' + s0.filter((x, i) => x !== s1[i]).join(' ') + ')');
  ok(T2.views === t2 + 9 && T2.last.wn > w0 && T2.last.my.maxes.p7 === 777 && !(T2.last.my.nq.items || []).length, 'the team\'s own other device gets each one, the ★ list\'s and the hidden players\' new number too (' + (T2.views - t2) + ')');
  ok((await look()) === seen0, 'the status, the sign-in page, another team\'s view, the commissioner\'s view, the history and the backups list are the same to the letter');
  ok(fs.readdirSync(path.join(DIR, 'backups')).some((f) => /-own\.json$/.test(f)), 'they\'re in a backup all the same, one the commissioner\'s list leaves out'); T2.ctl.abort();
  const own0 = S14[0].views; ok((await act(tok.BULLIES, { type: 'chat', text: 'hello all' })).ok, 'a public move after them'); await sleep(300);
  ok(S14[0].views === own0 + 1 && S14[0].last.v === vCm.view.v + 1, 'reaches everyone, and the version goes up by one: it doesn\'t count the private ones');

  // everyone nominates at the same instant
  const noms = await Promise.all(TEAMS.map((t, i) => act(tok[t], { type: 'nominate', pid: 'p' + (i + 1), amt: 100 })));
  ok(noms.every((r) => r.ok), '14 nominations at once all land (' + noms.filter((r) => !r.ok).map((r) => r.err).join('; ') + ')');
  const st1 = await call('GET', '/api/state', CM);
  ok(st1.view.lots.length === 14, '14 lots open');
  const p7 = st1.view.lots.find((l) => l.pid === 'p7');
  ok(p7 && p7.by === 'BULLIES' && p7.bid === 110, 'the early max bid answered p7\'s opening bid at $1.1M');
  // all 14 bid the same next price on one lot at the same instant: exactly one wins it
  const L1 = st1.view.lots.find((l) => l.pid === 'p1');
  const same = await Promise.all(TEAMS.filter((t) => t !== L1.by).map((t) => act(tok[t], { type: 'bid', lot: L1.id, amt: L1.bid + 10 })));
  ok(same.filter((r) => r.ok).length === 1, 'thirteen identical bids at once: exactly one taken (' + same.filter((r) => r.ok).length + ')');
  ok(same.filter((r) => !r.ok).every((r) => /Bid at least/.test(r.err)), 'the others are told to bid higher');
  // a bid whose answer was lost, sent again with the same request id: one bid, the first answer twice
  const L2 = st1.view.lots.find((l) => l.pid === 'p2'), by2 = TEAMS.find((t) => t !== L2.by);
  const once = { a: { type: 'bid', lot: L2.id, amt: L2.bid + 10 }, mid: 'move-request-0001' };
  const m1 = await call('POST', '/api/act', tok[by2], once), m2 = await call('POST', '/api/act', tok[by2], once);
  const st2 = await call('GET', '/api/state', CM), L2b = st2.view.lots.find((l) => l.id === L2.id);
  ok(m1.ok && m2.ok && L2b.bid === L2.bid + 10 && L2b.by === by2 && st2.view.v === m1.v, 'a bid sent twice with the same id counts once (' + [m1.ok, m2.ok, L2b.bid, m1.v, st2.view.v] + ')');
  const m3 = await call('POST', '/api/act', tok[by2], { a: once.a, mid: 'move-request-0002' });
  ok(!m3.ok && /lead|at least/i.test(m3.err), 'the same bid with a new id is a new move (refused: ' + m3.err + ')');
  {
    // "did that move count?", asked by a page that got no answer; one the server never had is crossed out for good
    const mv = (t, mid) => call('POST', '/api/moved', tok[t], { mid });
    const q1 = await mv(by2, 'move-request-0001'), q2 = await mv(by2, 'move-request-0002'), q3 = await mv(by2, 'move-request-0003');
    ok(q1.known && q1.done && q2.known && !q2.done && /lead|at least/i.test(q2.err) && q3.ok && !q3.known && !q3.done, 'asked about a move: counted, refused (and why), never got here');
    const late = await call('POST', '/api/act', tok[by2], { a: { type: 'chat', text: 'from an hour ago' }, mid: 'move-request-0003' });
    ok(!late.ok && /too late/.test(late.err) && !(await mv(by2, 'move-request-0003')).known, 'one the page was told never got here doesn\'t count when it turns up after all');
    const other = TEAMS.find((t) => t !== by2 && t !== L2.by); ok(!(await mv(other, 'move-request-0001')).known, 'another device learns nothing about it');
    // "anything new since?": what a room without a live stream asks every few seconds
    const s0 = await call('GET', '/api/state', tok[by2]), since = (t, tag, seq) => call('POST', '/api/since', tok[t], { tag, seq });
    const n1 = await since(by2, s0.view.tag, s0.view.seq); ok(n1.ok && n1.same === 1 && !n1.view && n1.now > 0, 'nothing new: a one-line answer');
    const tO = (await call('GET', '/api/state', tok[other])).view; await act(tok[by2], { type: 'max', pid: 'p90', amt: 300 });
    const n2 = await since(by2, s0.view.tag, s0.view.seq), n3 = await since(other, tO.tag, tO.seq);
    ok(n2.view && n2.view.my.maxes.p90 === 300 && n3.same === 1, 'a private max bid is news to that team\'s other devices and to nobody else'); await act(tok[by2], { type: 'max', pid: 'p90', amt: 0 });
    await act(tok[other], { type: 'chat', text: 'anything new?' }); const n4 = await since(by2, n2.view.tag, n2.view.seq);
    ok(n4.view && n4.log.length === 1 && n4.log[0].k === 'chat' && !n4.more && n4.view.tag !== n2.view.tag, 'something new: the auction as it stands and only the history lines after the last one seen');
    // the commissioner enters a max for the team that leads: that team alone hears of it, on its page and its stream; not even the commissioner's own page moves
    { const st = async (k) => (await call('GET', '/api/state', k)).view, Lx = (await st(CM)).lots.find((l) => l.by !== 'ROO' && l.by !== by2 && l.pid !== 'p1' && l.pid !== 'p2'), led = Lx.by, a0 = { type: 'cm.max', team: led, lot: Lx.id, pid: Lx.pid, amt: 733 }, o2 = TEAMS.find((t) => t !== led && t !== 'ROO'), T5 = stream(tok[led]), T6 = stream(tok[o2]), T7 = stream(CM);
      for (let i = 0; i < 40 && !(T5.views && T6.views && T7.views); i++) await sleep(100); const all = async () => JSON.stringify([await st(tok[o2]), await st(CM), (await call('GET', '/api/log?after=0', CM)).log, (await call('GET', '/api/backups', CM)).backups, (await call('GET', '/api/status')).v]).replace(/"now":\d+/g, ''), w0 = await all(), n5 = T5.views, n6 = T6.bytes, n7 = T7.bytes;
      const x1 = await act(tok[o2], a0), x2 = await act(tok[led], a0), x3 = await call('POST', '/api/act', null, { a: a0 }), x4 = await act(CM, a0), rf = (await call('GET', '/api/refused', CM)).refused; await sleep(400); const w1 = await all(), my = (await st(tok[led])).my;
      ok([x1, x2].every((x) => !x.ok && /Only the commissioner/.test(x.err)) && x3.status === 401 && x4.ok, 'a max for a team is entered by the commissioner only: ' + JSON.stringify([x1.err, x2.err, x3.status, x4.err]));
      // (733 as a number of its own: the answer has 61 times in it, and every few runs one of them has 733 among its digits, 2026-12-26)
      ok(my.maxes[Lx.pid] === 733 && my.mc.includes(Lx.pid) && T5.views === n5 + 1 && T5.last.my.maxes[Lx.pid] === 733, 'the team has it on its page at once, marked as the commissioner\'s'); ok(w1 === w0 && T6.bytes === n6 && T7.bytes === n7 && !/(^|\D)733(\D|$)/.test(JSON.stringify(x4)) && !rf.some((x) => /max/.test(x.type)), 'nobody else hears of it: no message, version, history line or count, the commissioner\'s own page included');
      const y = await act(tok[o2], { type: 'bid', lot: Lx.id, amt: 300 }), e = (await call('GET', '/api/log?after=0', tok[o2])).log.pop(); ok(y.ok && e.k === 'auto' && e.t === led && e.cm === 1 && e.a === 310, 'when it bids, the history says a max bid, entered by the commissioner ' + JSON.stringify(e)); await act(CM, { type: 'cm.undo', lot: Lx.id }); await act(CM, Object.assign({}, a0, { amt: 0 })); ok(!(Lx.pid in (await st(tok[led])).my.maxes), 'and it comes off again'); [T5, T6, T7].forEach((x) => x.ctl.abort()); }
    ok((await since(by2, 'junk', 1e9)).view && (await since(by2, null, -5)).log.length > 0 && (await call('POST', '/api/since', null, {})).status === 401, 'odd questions answered, none without a sign-in');
    const dv = (await call('GET', '/api/devices', CM)).devices, n0 = (await call('GET', '/api/status')); const lone = (await call('POST', '/api/login', null, { team: by2, password: su.passwords[by2] })).token;
    await call('POST', '/api/since', lone, {}); const dv2 = (await call('GET', '/api/devices', CM)).devices, n9 = await call('GET', '/api/status');
    ok(dv2.filter((d) => d.live).length === dv.filter((d) => d.live).length + 1 && n9.rooms === n0.rooms + 1 && n9.streams === n0.streams, 'a room without a live stream counts as open too (' + n9.rooms + ' rooms, ' + n9.streams + ' streams)');
    ok(n2.view.net === A.NET, 'the server says which version of the page it goes with');
    // the big parts a page says it has are left out and named, in answers too. One it has otherwise, or doesn't name, comes
    const has = (v, k) => A.partHash(JSON.stringify(v[k])), post = (p, b) => call('POST', p, tok[by2], b), q = { tag: 'x', seq: 0 }, wl0 = (await call('GET', '/api/state', tok[by2]));
    const p0 = await post('/api/since', q), p1 = await post('/api/since', { ...q, have: 'done:' }), p2 = await post('/api/since', { ...q, have: 'done:' + has(p0.view, 'done') }), p3 = await post('/api/since', { ...q, have: 'done:1.2.3' }), p4 = await post('/api/since', { ...q, have: { done: 1 } }), p5 = await post('/api/act', { a: { type: 'chat', text: 'with parts' }, have: 'done:' + has(p0.view, 'done') }), p6 = await act(tok[by2], { type: 'chat', text: 'without' });
    ok(p0.left === undefined && Array.isArray(p0.view.done) && p6.left === undefined && Array.isArray(p6.view.done) && p4.left === undefined && Array.isArray(p4.view.done), 'a page from before this, which says nothing of what it has, is sent all of it');
    ok(p1.left && !Object.keys(p1.left).length && Array.isArray(p1.view.done) && !Object.keys(p3.left).length && Array.isArray(p3.view.done), 'nor is anything left out for one that has nothing, or something else');
    ok(p2.left.done === has(p0.view, 'done') && p2.view.done === 0 && p5.ok && p5.left.done === p2.left.done && p5.view.done === 0 && p2.view.lots.length === p0.view.lots.length, 'what it has is left out and named, in the answer to a move too');
    ok(Array.isArray(wl0.view.done) && wl0.left && !Object.keys(wl0.left).length, 'and "all of it" is always all of it');
  }
  await sleep(600);
  const lastV = (await call('GET', '/api/state', CM)).view.v;
  ok(S14.every((s) => s.last && s.last.v === lastV), 'every room is at the latest version within a moment');
  ok(S14.every((s) => s.log.some((e) => e.k === 'bid' && e.l === L1.id)), 'every room has the bid in its history');

  // a storm: every team makes random moves at once for a few seconds
  let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  let took = 0, refused = 0, errs = 0;
  const t0 = Date.now();
  await Promise.all(TEAMS.map(async (t) => {
    while (Date.now() - t0 < 12000) {
      const sv = await call('GET', '/api/state', tok[t]); if (!sv.ok) { errs++; await sleep(100); continue; }
      const v = sv.view; const r = rnd(); let a;
      if (r < 0.2) a = { type: 'nominate', pid: 'p' + (1 + Math.floor(rnd() * 120)), amt: 100 + 10 * Math.floor(rnd() * 10) };
      else if (r < 0.7 && v.lots.length) { const L = v.lots[Math.floor(rnd() * v.lots.length)]; a = { type: 'bid', lot: L.id, amt: L.bid + 10 * (1 + Math.floor(rnd() * 5)) }; }
      else if (v.lots.length) { const L = v.lots[Math.floor(rnd() * v.lots.length)]; a = { type: 'max', pid: L.pid, amt: L.bid + 10 * Math.floor(rnd() * 40) }; }
      else a = { type: 'chat', text: 'hi from ' + t };
      const res = await act(tok[t], a);
      if (res.ok) took++; else if (res.status === 409) refused++; else { errs++; if (errs < 4) console.log('storm error', res.status, res.err); }
      await sleep(250 + Math.floor(rnd() * 300));   // a frantic human: two to four moves a second each
    }
  }));
  ok(errs === 0, 'storm: no server errors or limits (' + took + ' moves taken, ' + refused + ' refused by the rules)');
  ok(took > 100, 'storm: plenty of moves went through (' + took + ')');
  await sleep(800);
  const fin = (await call('GET', '/api/state', CM)).view;
  ok(S14.every((s) => s.last && s.last.v === fin.v), 'storm: every room caught up to version ' + fin.v);
  const disk = JSON.parse(fs.readFileSync(path.join(DIR, 'state.json'), 'utf8'));
  ok(A.audit(disk).length === 0, 'storm: the saved auction\'s sums check out: ' + A.audit(disk).join('; '));
  ok(cp.spawnSync(process.execPath, [SERVER, '--dir', DIR, '--verify']).status === 0, 'storm: replaying the records rebuilds state.json exactly');
  // the stream's copy of the history matches the server's
  const lg = await call('GET', '/api/log?after=0', CM);
  ok(lg.log.length === disk.log.length || lg.more, 'the whole history can be read back (' + lg.log.length + ' entries)');
  const sp = S14[5];
  ok(sp.log.length === disk.log.length && sp.log[sp.log.length - 1].s === disk.seq, 'a room\'s live history has every entry (' + sp.log.length + ' of ' + disk.log.length + ')');

  // CSV, results
  const csv = await fetch(URL0 + '/api/results.csv', { headers: { Authorization: 'Bearer ' + tok.ROO } }).then((r) => r.text());
  ok(/^Sale,Player,Pos/.test(csv), 'results CSV');
  const hcsv = await fetch(URL0 + '/api/history.csv', { headers: { Authorization: 'Bearer ' + tok.ROO } }).then((r) => r.text());
  ok(hcsv.split('\n').length > 50, 'history CSV');
  ok((await fetch(URL0 + '/api/results.csv')).status === 401, 'results need a sign-in');

  // a hard crash and restart: nothing lost
  S14.forEach((s) => s.ctl.abort()); SC.ctl.abort();
  ok((await act(CM, { type: 'cm.last', end: 0 })).ok && !(await act(tok.SPG, { type: 'cm.last' })).ok, 'the commissioner calls the last players; a manager can\'t');
  const vBefore = JSON.parse(fs.readFileSync(path.join(DIR, 'state.json'), 'utf8')).v;
  await kill('SIGKILL');
  await start();
  const after = (await call('GET', '/api/state', CM)).view;
  { const up = new Set(after.lots.concat(after.done).map((l) => l.pid)), free = Array.from({ length: 60 }, (_, i) => 'p' + (i + 1)).find((x) => !up.has(x)), no = await act(tok.SPG, { type: 'nominate', pid: free, amt: 100 });
    ok(after.last && after.last.end === 0 && /called the last ones/.test(no.err), 'still so after the crash: nobody can put a player up (' + no.err + ')');
    ok((await act(CM, { type: 'cm.last', off: 1 })).ok && !(await call('GET', '/api/state', CM)).view.last, '... until it\'s taken back'); }
  // ... at a set time, with nobody's page open: by itself; still set after a crash; and gone by while the server was away it waits for the resume
  { ok(!(await act(tok.SPG, { type: 'cm.lastat', to: Date.now() + 1500 })).ok, 'a manager can\'t set a time for the last players');
    let t = Date.now() + 1500; ok((await act(CM, { type: 'cm.lastat', to: t, end: 0 })).ok, 'the commissioner can'); await sleep(2700); let D = JSON.parse(fs.readFileSync(path.join(DIR, 'state.json'), 'utf8')); ok(D.last && D.last.at === t && !D.lastAt, 'nobody\'s page open, and at its time they are called');
    await act(CM, { type: 'cm.last', off: 1 }); await act(CM, { type: 'cm.lastat', to: Date.now() + 36e5, end: 0 }); t = Date.now() + 2500; await act(CM, { type: 'cm.lastat', to: t, end: 0 }); await kill('SIGKILL'); await sleep(5600); await start();
    let w = (await call('GET', '/api/state', CM)).view; ok(w.paused && w.paused.auto && !w.last && w.lastAt && w.lastAt.at === t, 'away at its time: the auction is paused from before it, and nothing has happened'); await act(CM, { type: 'cm.resume' }); w = (await call('GET', '/api/state', CM)).view; ok(w.last && !w.lastAt && !w.paused, 'at the resume they are called');
    ok(cp.spawnSync(process.execPath, [SERVER, '--dir', DIR, '--verify']).status === 0, 'and the records played again give the same'); await act(CM, { type: 'cm.last', off: 1 }); }
  ok(after.v >= vBefore && after.status === 'live' && !after.paused, 'after a crash and a quick restart: same auction (v' + after.v + '), still running');
  ok((await call('GET', '/api/me', tok.SPG)).ok, 'sign-ins survive the restart');

  // a move crossed out before the crash stays crossed out, and the commissioner can look up what was refused
  {
    const l1 = await call('POST', '/api/act', tok[by2], { a: { type: 'chat', text: 'from before the crash' }, mid: 'move-request-0003' });
    ok(!l1.ok && /too late/.test(l1.err), 'a move the page was told never got here is still refused after a restart');
    const L = after.lots[0], T0 = TEAMS.find((t) => t !== L.by && t !== 'ROO');   // (ROO has the commissioner's tools here)
    await act(tok[T0], { type: 'bid', lot: L.id, amt: L.bid }); await act(tok[T0], { type: 'max', pid: L.pid, amt: 5 });
    const rf = await call('GET', '/api/refused', CM), r0 = rf.refused && rf.refused[0];
    ok(rf.ok && r0.t === T0 && r0.pid === L.pid && r0.amt === L.bid && /at least|lead/i.test(r0.err) && Math.abs(r0.at - Date.now()) < 5000 && rf.refused.every((x) => x.type !== 'max'), 'the commissioner sees a refused bid: who, when, how much and why (' + (r0 && r0.err) + '), and no maxes');
    // one the commissioner makes for a team is in it too, under that team and marked
    await call('POST', '/api/act', CM, { a: { type: 'cm.bid', team: T0, lot: L.id, amt: L.bid } }); const r1 = (await call('GET', '/api/refused', CM)).refused;
    ok(r1.length === rf.refused.length + 1 && r1[0].t === T0 && r1[0].cm === 1 && r1[0].type === 'bid' && r1[0].amt === L.bid && r1[0].err && !r0.cm, 'one the commissioner makes for a team too, marked: ' + JSON.stringify(r1[0]));
    const n1 = await call('GET', '/api/refused', tok[T0]), n2 = await call('GET', '/api/refused'); ok(!n1.ok && !n1.refused && !n2.ok && !n2.refused, 'nobody else does (' + n1.status + ', ' + n2.status + ')');
    // a stop of a few seconds with short clocks running: the time nobody could bid in is given back, nobody is sold in it
    // with under a minute on a clock the server notes that it's running every 2 s, not every 10: after a crash that is how exactly the time is given back
    { await act(CM, { type: 'cm.clock', lot: L.id, secs: 50 }); const last = () => Date.now() - parseFloat(fs.readFileSync(path.join(DIR, 'alive'), 'utf8')), age = [];
      const read = () => fs.readFileSync(path.join(DIR, 'alive'), 'utf8'), was = read(); for (let i = 0; i < 26 && read() === was; i++) await sleep(500);   // (just restarted after a crash: silent for 11 s, in case another server runs on the folder)
      for (let i = 0; i < 5; i++) { age.push(last()); await sleep(500); }
      ok(Math.max(...age) < 2600, 'with 50 s on a clock it was last known to run ' + Math.max(...age) + ' ms ago at most'); }
    await act(CM, { type: 'cm.clock', lot: L.id, secs: 3 }); const t0 = Date.now(); await act(CM, { type: 'chat', text: 'here we go' });
    await kill('SIGKILL'); await sleep(3400); await start(['--down-pause-secs', '30']);
    const st = await call('GET', '/api/state', CM), l2 = st.view.lots.find((x) => x.id === L.id);
    ok(!!l2 && !st.view.paused && l2.ends - Date.now() > 12000 && l2.ends - Date.now() < 20000, 'away ' + Math.round((Date.now() - t0) / 1000) + ' s with 3 s on a clock: not sold, still running, ' + (l2 && Math.round((l2.ends - Date.now()) / 1000)) + ' s to bid');
    ok((await call('GET', '/api/log?after=' + (st.view.seq - 20), CM)).log.some((e) => e.k === 'pause' && /was away for \d+ seconds: the clocks stood still/.test(e.x || '')), 'and the history says so');
    ok(cp.spawnSync(process.execPath, [SERVER, '--dir', DIR, '--verify']).status === 0, 'replay matches after it');
    if (l2) await act(CM, { type: 'cm.clock', lot: L.id, secs: 600 }); after.lots = (await call('GET', '/api/state', CM)).view.lots;
  }

  // downtime: a stop longer than --down-pause-secs pauses the auction at the moment it went down
  const lotsBefore = after.lots.map((l) => [l.id, l.ends]);
  await kill('SIGKILL');
  await sleep(6500);
  await start();
  const paused = (await call('GET', '/api/state', CM)).view;
  ok(!!paused.paused && /was down/.test(paused.paused.why), 'after 6.5 s down: paused, saying why (' + (paused.paused && paused.paused.why) + ')');
  ok(!!paused.paused && paused.paused.auto === 1, 'the outage pause is marked as the server\'s own');
  ok(!!paused.paused && paused.paused.back - paused.paused.at >= 6000, 'and says when the server came back (' + (paused.paused && (paused.paused.back - paused.paused.at)) + ' ms down)');
  ok((await act(tok.SPG, { type: 'bid', lot: (paused.lots[0] || {}).id, amt: 9999 })).status === 409, 'no bids while paused');
  const r1 = await act(CM, { type: 'cm.resume', minSecs: 60 });
  ok(r1.ok, 'the commissioner resumes');
  const resumed = (await call('GET', '/api/state', CM)).view;
  ok(resumed.lots.every((l) => l.ends - Date.now() >= 55000), 'every lot has at least the minute the commissioner gave on resume');
  ok(lotsBefore.length === 0 || resumed.lots.length > 0, 'lots survived the downtime');
  ok(cp.spawnSync(process.execPath, [SERVER, '--dir', DIR, '--verify']).status === 0, 'replay still matches after the downtime pause');

  // a full or failing disk: a move that can't be written doesn't count and isn't shown, no lot closes, and once the
  // disk works again the auction pauses at the moment writing stopped
  {
    const SS = () => JSON.parse(fs.readFileSync(path.join(DIR, 'state.json'), 'utf8'));
    let S0 = SS();
    const pid = Object.keys(S0.pool).find((x) => A.available(S0, x));
    const nomT = TEAMS.find((t) => A.capFor(S0, t, pid) >= 100);
    const nm = await act(CM, { type: 'cm.nominate', team: nomT, pid, amt: 100 });
    ok(nm.ok, 'disk test: ' + pid + ' put up for ' + nomT + (nm.err ? ' (' + nm.err + ')' : ''));
    const lot = (await call('GET', '/api/state', CM)).view.lots.find((l) => l.pid === pid);
    ok((await act(CM, { type: 'cm.clock', lot: lot.id, secs: 3 })).ok, '...with 3 seconds on its clock');
    S0 = SS();
    const bidT = TEAMS.find((t) => t !== nomT && tok[t] && A.capFor(S0, t, pid) >= 200);
    const REC = path.join(DIR, 'records.jsonl'), recBefore = fs.readFileSync(REC, 'utf8');
    fs.renameSync(REC, REC + '.real'); fs.mkdirSync(REC);   // appending to it fails now, the way it does on a full disk
    const bid = await act(tok[bidT], { type: 'bid', lot: lot.id, amt: 200 });
    ok(bid.status === 503 && /couldn't save that to its disk/.test(bid.err || ''), 'a bid the disk can\'t take: 503, it didn\'t count (' + bid.status + ': ' + bid.err + ')');
    const vd = (await call('GET', '/api/state', tok[bidT])).view;
    ok(!!(vd.disk && vd.disk.since > 0), 'every view says the disk is failing');
    const ld = vd.lots.find((l) => l.id === lot.id);
    ok(!!ld && ld.bid === 100 && ld.by === nomT, 'the bid that didn\'t count isn\'t shown: ' + nomT + ' still leads at $1.0M');
    await sleep(6500);   // past the lot's clock and past --down-pause-secs
    ok(!!(await call('GET', '/api/state', CM)).view.lots.find((l) => l.id === lot.id), 'no lot closes while nothing can be written');
    fs.rmdirSync(REC); fs.renameSync(REC + '.real', REC);
    await sleep(800);
    ok(fs.readFileSync(REC, 'utf8').startsWith(recBefore), 'the records from before are all still there');
    const vb = (await call('GET', '/api/state', CM)).view;
    ok(!vb.disk, 'the disk works again and the views say so');
    ok(!!vb.paused && vb.paused.auto === 1 && /couldn't save to its disk/.test(vb.paused.why), 'paused at the moment writing stopped, saying why (' + (vb.paused && vb.paused.why) + ')');
    ok(!!vb.lots.find((l) => l.id === lot.id && l.bid === 100), 'the lot is still up at $1.0M, waiting for the commissioner');
    ok(cp.spawnSync(process.execPath, [SERVER, '--dir', DIR, '--verify']).status === 0, 'replaying the records still rebuilds the state exactly');
    ok((await act(CM, { type: 'cm.resume', minSecs: 60 })).ok, 'the commissioner resumes');
    const again = await act(tok[bidT], { type: 'bid', lot: lot.id, amt: 200 });
    ok(again.ok, 'the same bid counts now');
    // a shorter one: the clocks stood still meanwhile, once, and go on by themselves
    await act(CM, { type: 'cm.clock', lot: lot.id, secs: 3 }); const seq0 = (await call('GET', '/api/state', CM)).view.seq;
    fs.renameSync(REC, REC + '.real'); fs.mkdirSync(REC); await act(tok[bidT], { type: 'chat', text: 'anyone?' }); await sleep(3500); fs.rmdirSync(REC); fs.renameSync(REC + '.real', REC); await sleep(700);
    const vs = (await call('GET', '/api/state', CM)).view, ls = vs.lots.find((l) => l.id === lot.id), left = ls && (ls.ends - Date.now()) / 1000, log2 = (await call('GET', '/api/log?after=' + seq0, CM)).log;
    ok(!vs.paused && !vs.disk && left > 11 && left < 16 && log2.filter((e) => e.k === 'pause').length === 1 && /couldn't save for \d+ seconds: the clocks stood still/.test(log2.find((e) => e.k === 'pause').x), 'the disk fails for 4 s with 3 s on a clock: not sold, still running, ' + (left && left.toFixed(1)) + ' s left');
    await act(CM, { type: 'cm.clock', lot: lot.id, secs: 600 });
    // a record cut off part way by a crash mid-write: dropped at the start, and cut off the file so the next one isn't glued to it
    await kill('SIGKILL');
    fs.appendFileSync(REC, '{"at":' + Date.now() + ',"by":{"t":');
    await start();
    ok(/cut off part way/.test(out), 'a cut-off last record: the start-up says so and carries on');
    ok(fs.readFileSync(REC, 'utf8').endsWith('\n'), '...and cuts it off the file');
    ok((await act(CM, { type: 'chat', text: 'still here' })).ok && cp.spawnSync(process.execPath, [SERVER, '--dir', DIR, '--verify']).status === 0, 'the next move is recorded cleanly and the replay still matches');
  }

  // new passwords sign devices out
  const np = await call('POST', '/api/team-password', CM, { team: 'nbracken' });
  ok(np.ok && np.password && np.signedOut >= 1, 'commissioner gives nbracken a new password (' + np.signedOut + ' device signed out)');
  const old401 = await call('GET', '/api/state', tok.nbracken);
  ok(old401.status === 401, 'nbracken\'s old sign-in ended');
  ok(/new password for your team\. Sign in again with the new password the commissioner sends you/.test(old401.err || ''), 'the signed-out device is told why, and that the old password is no good ('  + old401.err + ')');
  // locked out after wrong guesses, then a new password from the commissioner: it works at once
  let lk = null;
  for (let i = 0; i < 9; i++) lk = await call('POST', '/api/login', null, { team: 'T13', password: 'guess' + i });
  ok(lk.status === 429, 'T13 locked out after wrong guesses');
  const np13 = await call('POST', '/api/team-password', CM, { team: 'T13' });
  ok((await call('POST', '/api/login', null, { team: 'T13', password: np13.password })).ok, 'the commissioner\'s new password works at once, lockout or not');
  ok((await call('POST', '/api/login', null, { team: 'nbracken', password: su.passwords.nbracken })).status === 403, 'the old password is gone');
  const nb = await call('POST', '/api/login', null, { team: 'nbracken', password: np.password });
  ok(nb.ok, 'the new password works');
  const ch = await call('POST', '/api/password', nb.token, { old: np.password, password: 'my-own-pw', others: true });
  ok(ch.ok, 'a manager changes his own password');
  ok((await call('POST', '/api/login', null, { team: 'nbracken', password: 'my-own-pw' })).ok, 'his own password works');
  ok((await call('POST', '/api/password', tok.SPG, { old: 'wrong', password: 'abcdefg' })).status === 403, 'changing a password needs the current one');
  // nominations not used: the commissioner's list alone; a team's own time, and the reminder, only in an auction set to have them
  const fv = async () => [(await call('GET', '/api/state', CM)).view, (await call('GET', '/api/state', tok.SPG)).view], f0 = await fv(), rm0 = await call('POST', '/api/remind', CM, {});
  await act(CM, { type: 'cm.settings', patch: { remind: true }, force: true }); const f1 = await fv(), rm1 = await call('POST', '/api/remind', CM, {}); await act(CM, { type: 'cm.settings', patch: { remind: false }, force: true });
  ok(f0[0].free && !('free' in f0[1]) && !('fs' in f0[1]) && !('free' in f1[1]) && rm0.status === 409 && /no reminders/.test(rm0.err) && rm1.status === 409 && !/no reminders/.test(rm1.err), 'nominations not used: only the commissioner gets every team\'s; reminders are refused unless the auction has them (' + rm0.err + ' / ' + rm1.err + ')');
  const dev = await call('GET', '/api/devices', CM);
  ok(dev.ok && dev.devices.length >= 14 && JSON.stringify(dev).indexOf(tok.ROO) < 0, 'the device list has no sign-in keys in it');
  ok((await call('GET', '/api/devices', tok.SPG)).status === 403, 'a manager can\'t read the device list');

  // backups and a restore
  const sentB = { a: { type: 'chat', text: 'in the backup' }, mid: 'move-before-backup' }, sentA = { a: { type: 'max', pid: S0pid(await call('GET', '/api/state', tok.ROO)), amt: 150 }, mid: 'move-after-backup' };
  ok((await call('POST', '/api/act', tok.ROO, sentB)).ok, 'a move before the backup'); await new Promise((r) => setTimeout(r, 5));
  // (a trade in the backup, taken back after it: it stands again once the backup is put back)
  // (the team with the most money left gives some to the next: one short of money would end over its budget, and --verify says so)
  const [rich, next] = (await call('GET', '/api/state', CM)).view.teams.slice().sort((x, y) => y.money - x.money).map((x) => x.t);
  const two = async () => { const v = (await call('GET', '/api/state', CM)).view; return JSON.stringify([(v.trades || []).filter((x) => !x.u).map((x) => x.id), [rich, next].map((t) => v.teams.find((x) => x.t === t).money)]); }, swap = (n) => act(CM, { type: 'cm.trade', sides: [{ t: rich, cap: [n] }, { t: next }] });
  const tr0 = await two(), trd = await swap(100), tr1 = await two();
  // (a message in the backup, taken off after it: it's nowhere in what anybody can fetch, and doesn't come back with the backup)
  const RUDE = 'words nobody should read'; await act(tok.SPG, { type: 'chat', text: RUDE }); const logOf = async (k) => (await call('GET', '/api/log?after=0', k)).log, rude = (await logOf(CM)).find((e) => e.x === RUDE), offA = { type: 'cm.msg', s: rude.s, at: rude.at, off: 1 };
  const bn = await call('POST', '/api/backup-now', CM);
  ok(bn.ok && /\.json$/.test(bn.file), 'a backup on demand');
  const bl = await call('GET', '/api/backups', CM);
  ok(bl.ok && bl.backups.length >= 2, 'backups listed (' + bl.backups.length + ')');
  await new Promise((r) => setTimeout(r, 5)); await act(tok.ROO, { type: 'chat', text: 'after the backup' }); for (let i = 0; i < 4; i++) await act(tok.Wags8210, { type: 'chat', text: 'more ' + i });
  { const no1 = await act(tok.SPG, offA), no2 = await act(tok.Wags8210, offA), no3 = await call('POST', '/api/act', null, { a: offA }), st = stream(tok.ROO); for (let i = 0; i < 30 && !st.views; i++) await sleep(100);
    const from = (await call('GET', '/api/state', CM)).view.seq, had = st.log.length, r = await act(CM, offA),   // (had: what the open page was sent while the message was still in the chat, its text too)
      heard = () => st.log.filter((e) => e.k === 'msg').pop(); for (let i = 0; i < 80 && !heard(); i++) await sleep(100); await sleep(200); st.ctl.abort();
    ok(/Only the commissioner/.test(no1.err) && /Only the commissioner/.test(no2.err) && no3.status === 401 && r.ok, 'a message is taken off by the commissioner only, not by its writer or anybody else ' + JSON.stringify([no1.err, no2.err, no3.status, r.err]));
    const got = heard(), news = (await call('GET', '/api/log?after=' + from, tok.ROO)).log.filter((e) => e.k === 'msg'), ex = await fetch(URL0 + '/api/export', { headers: { Authorization: 'Bearer ' + CM } }).then((x) => x.text()), all = JSON.stringify([await logOf(CM), await logOf(tok.SPG), news, st.log.slice(had), st.last]) + ex;
    ok(!all.includes(RUDE) && !all.includes('"_o"'), 'its text is in no log, stream or download, the commissioner\'s included');
    ok(got && got.now.s === rude.s && got.now.rm && news.length === 1 && news[0].now.x === got.now.x, 'an open page hears which one it was ' + JSON.stringify([got, news])); }
  const m0 = await call('POST', '/api/act', tok.ROO, sentA); ok(m0.ok, 'a max bid after the backup' + (m0.ok ? '' : ': ' + m0.err));
  const und = await act(CM, { type: 'cm.undo', trade: 'T1' }), tr2 = await two(), vNow = (await call('GET', '/api/state', CM)).view.v;
  const rs = await call('POST', '/api/restore', CM, { file: bn.file });
  ok(rs.ok && rs.v > vNow, 'restored the backup under a newer version (' + rs.v + ' > ' + vNow + ')');
  await sleep(400); ok(FP.every((f, i) => FW[i].last === FP[i].last || !FP[i].live()), 'every room has the restored auction, with parts or without');
  const rv = (await call('GET', '/api/state', CM)).view;
  ok(!!rv.paused && /Restored/.test(rv.paused.why), 'a restored auction starts paused');
  const rlog = (await call('GET', '/api/log?after=0', CM)).log;
  ok(!rlog.some((e) => e.x === 'after the backup'), 'the restore took the auction back');
  ok(rlog.some((e) => e.s === rude.s && e.rm) && !JSON.stringify(rlog).includes(RUDE) && (await act(CM, Object.assign({}, offA, { off: 0 }))).ok && (await logOf(tok.ROO)).some((e) => e.s === rude.s && e.x === RUDE && e.t === 'SPG') && (await act(CM, offA)).ok, 'the message taken off since stays off after the restore, and can be put back');
  // the same two moves sent again (their answers were lost): only the one the backup has still counts
  const resent = await call('POST', '/api/act', tok.ROO, sentA), asked = await call('POST', '/api/moved', tok.ROO, { mid: sentA.mid }), mine = (await call('GET', '/api/state', tok.ROO)).view.my;
  ok(!((mine || {}).maxes || {})[sentA.a.pid], 'the max bid from after the backup is gone'); ok(!resent.ok && resent.status === 409 && /put the auction back/.test(resent.err), 'and sent again, the answer says so (' + JSON.stringify([resent.ok, resent.err]) + ')');
  ok(asked.ok && asked.known && !asked.done && /put the auction back/.test(asked.err), 'asked whether it counted: no (' + JSON.stringify([asked.known, asked.done, asked.err]) + ')');
  const kept = await call('POST', '/api/act', tok.ROO, sentB); ok(kept.ok && (await call('GET', '/api/log?after=0', CM)).log.filter((e) => e.x === 'in the backup').length === 1, 'a move the backup has is still answered ok, once');
  const tr3 = await two(); ok(trd.ok && und.ok && tr1 !== tr0 && tr2 === tr0 && tr3 === tr1, 'a trade in the backup stands again, both teams\' money with it: ' + [tr0, tr1, tr2, tr3].join(' ') + (trd.err || '')); ok((await act(CM, { type: 'cm.undo', trade: 'T1' })).ok && (await swap(50)).ok, 'and can be taken back again, and another one entered');
  { const vr = cp.spawnSync(process.execPath, [SERVER, '--dir', DIR, '--verify'], { encoding: 'utf8' }); ok(vr.status === 0, 'replay matches after the restore, trades and all: ' + (vr.stdout + vr.stderr).trim()); }
  ok((await call('POST', '/api/restore', CM, { file: '../access.json' })).status === 400, 'restore only takes a backup by its name');
  {   // the last 300 backups are kept: none goes before that, then the oldest do
    const B = path.join(DIR, 'backups'), all = () => fs.readdirSync(B).filter((x) => /^auction-/.test(x)).sort(), own = all(), old = (n) => 'auction-2020-01-01T00-00-00-' + String(n).padStart(3, '0') + 'Z-v1.json', put = (a0, b0) => { for (let i = a0; i < b0; i++) fs.writeFileSync(path.join(B, old(i)), '{}'); };
    put(0, 200); await call('POST', '/api/backup-now', CM); const n1 = all().filter((x) => /2020/.test(x)).length;
    put(200, 320); await call('POST', '/api/backup-now', CM); const now = all();
    ok(n1 === 200 && now.length === 300 && own.every((x) => now.indexOf(x) >= 0) && now.indexOf(old(319)) >= 0 && now.indexOf(old(0)) < 0, 'the last 300 backups are kept, the oldest go first (' + n1 + ' of 200 old ones there, then ' + now.length + ' in all)');
    now.filter((x) => /2020/.test(x)).forEach((x) => fs.unlinkSync(path.join(B, x)));
  }
  const ex = await fetch(URL0 + '/api/export', { headers: { Authorization: 'Bearer ' + CM } }).then((r) => r.json());
  ok(ex.teams && Object.values(ex.maxes).every((m) => Object.keys(m).length === 0), 'the commissioner\'s download leaves the max bids out (running or over: they stay private)');
  // that file is the only thing left (the machine and its backups are gone): a new server takes it, paused, with everything in it, and says what isn't
  {
    const D4 = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-auction4-')), fp = path.join(D4, 'auction-export.json'), was = (await call('GET', '/api/state', CM)).view; fs.writeFileSync(fp, JSON.stringify(ex, null, 1));
    const rr = cp.spawnSync(process.execPath, [SERVER, '--dir', D4, '--restore', fp], { encoding: 'utf8' }), X = JSON.parse(fs.readFileSync(path.join(D4, 'state.json'), 'utf8')), v4 = A.view(X, null), up = (v) => JSON.stringify([v.lots.map((l) => [l.pid, l.by, l.bid, l.n]), v.done.map((d) => [d.pid, d.by, d.bid, d.pay, d.ret]), v.teams.map((x) => [x.t, x.budget, x.spots, x.won, x.leads])]);
    ok(rr.status === 0 && up(v4) === up(was) && (was.status !== 'live' || !!v4.paused) && !A.audit(X).length, 'the download put on a new server: the same players up, sales and money, paused' + (rr.status ? ': ' + rr.stderr.slice(0, 300) : ''));
    const said = X.log.filter((e) => /has no max bids and no nomination queues in it/.test(e.x || '')); ok(said.length === 1 && !X.note, '... and every team is told to set its max bids again: ' + JSON.stringify(X.log.slice(-3)));
    const Y = JSON.parse(JSON.stringify(X)); let at = Date.now() + 1000; if (Y.paused) A.apply(Y, { at, by: { c: 1 }, a: { type: 'cm.resume' } }); const L4 = Y.lots[0], who = L4 && Y.teams.find((x) => x.t !== L4.by && A.capFor(Y, x.t, L4.pid) > L4.bid + 100), mv = !L4 || (who && A.apply(Y, { at: at + 1000, by: { t: who.t }, a: { type: 'max', pid: L4.pid, amt: L4.bid + 100 } }).ok && A.apply(Y, { at: at + 2000, by: { t: null, c: 1 }, a: { type: 'cm.undo', lot: L4.id } }).ok);
    ok(!!L4 && !!mv && !A.audit(Y).length, '... and it goes on: a max bid, and that one undone (' + [L4 && L4.id, who && who.t] + ')'); fs.rmSync(D4, { recursive: true, force: true });
  }

  // the clocks changed by the commissioner reach every room at once; a manager can't change them
  ok((await act(tok.SPG, { type: 'cm.settings', patch: { openSecs: 60 } })).status === 409, 'a manager can\'t change the clocks');
  const clk = [stream(tok.ROO), stream(tok.T9), stream(CM)]; await sleep(300);
  const tc = Date.now(); let r = await act(CM, { type: 'cm.settings', force: true, patch: { openSecs: 7200, extSecs: 900, extMode: 'add', extMax: 14400 } });
  while (Date.now() - tc < 2000 && !clk.every((s) => s.last && s.last.settings.extMode === 'add' && s.last.settings.openSecs === 7200 && s.last.settings.extSecs === 900)) await sleep(20);
  ok(r.ok && clk.every((s) => s.last.settings.extMode === 'add' && s.last.settings.openSecs === 7200), 'new clocks (2 hours a player, 15 minutes added a bid) reach every room (' + (Date.now() - tc) + ' ms)');
  // a nomination queue is its team's own
  const avail = Object.keys((await call('GET', '/api/pool', tok.ROO)).pool || {}).slice(-3);
  r = await act(tok.ROO, { type: 'queue', on: '', items: avail.map((pid) => ({ pid })) });
  await sleep(200);
  ok(r.ok && (clk[0].last.my.nq || { items: [] }).items.length === avail.length && avail.length > 0, 'a team\'s queue comes back to its own devices (' + avail.length + ')' + (r.ok ? '' : ': ' + r.err));
  ok(!/"nq"/.test(JSON.stringify([clk[1].last, clk[1].log, clk[2].last, clk[2].log])), '... and to nobody else, the commissioner included');
  ok(!/"nq"/.test(await fetch(URL0 + '/api/export', { headers: { Authorization: 'Bearer ' + CM } }).then((x) => x.text())), '... nor in the commissioner\'s download');
  clk.forEach((s) => s.ctl.abort());

  // the view-only link: sees what every team sees, takes no part, ends when it's turned off or replaced
  ok((await call('POST', '/api/watch-link', tok.SPG, {})).status === 403, 'a manager can\'t make a view-only link');
  ok((await call('POST', '/api/watch', null, { key: 'x' })).status === 403, 'no view-only way in before the commissioner makes a link');
  const wl = await call('POST', '/api/watch-link', CM, {}), wt = await call('POST', '/api/watch', null, { key: wl.key });
  ok(wl.ok && wl.key.length >= 20 && wt.ok && wt.me.t === null && wt.me.c === false, 'the commissioner makes a view-only link, and it opens the room');
  const wv = (await call('GET', '/api/state', wt.token)).view, ov = (await call('GET', '/api/state', tok.T9)).view;
  ok(wv.lots.length === ov.lots.length && wv.teams.length === ov.teams.length && !(wv.my && (Object.keys(wv.my.maxes || {}).length || wv.my.nq)), 'a watcher sees the lots and teams, and nobody\'s max bids or queue');
  const wst = stream(wt.token); await sleep(300);
  for (const a of [{ type: 'chat', text: 'hi' }, { type: 'bid', lot: (ov.lots[0] || {}).id || 'L1', amt: 5000 }, { type: 'nominate', pid: avail[0], amt: 100 }, { type: 'cm.pause', why: 'x' }]) ok((await act(wt.token, a)).status === 403, 'a watcher can\'t ' + a.type);
  for (const p of ['/api/devices', '/api/export', '/api/backups', '/api/alerts']) ok((await call('GET', p, wt.token)).status === 403, 'nor open ' + p);
  ok((await call('POST', '/api/watch-link', wt.token, {})).status === 403 && (await call('POST', '/api/password', wt.token, { old: 'x', password: 'abcdefgh' })).status === 401, 'nor make links or change a password');
  await act(CM, { type: 'chat', text: 'for the watchers' }); await sleep(250);
  ok(wst.log.some((e) => e.x === 'for the watchers'), 'a watcher\'s page is live');
  ok((await call('GET', '/api/devices', CM)).devices.some((d) => d.w), 'the commissioner sees who is watching in the device list');
  ok(fs.readFileSync(path.join(DIR, 'access.json'), 'utf8').indexOf(wl.key) < 0, 'the server keeps only the link\'s hash');
  const wl2 = await call('POST', '/api/watch-link', CM, {});
  ok(wl2.signedOut >= 1 && (await call('GET', '/api/state', wt.token)).status === 401 && (await call('POST', '/api/watch', null, { key: wl.key })).status === 403, 'a new link ends the old one and signs its watchers out');
  await call('POST', '/api/watch-link', CM, { off: true });
  ok((await call('POST', '/api/watch', null, { key: wl2.key })).status === 403, 'turned off, it lets nobody in');
  ok((await call('GET', '/api/state', tok.T9)).status === 200, 'teams stay signed in through all of that');
  // each of those is in the history, for all to read (never the key)
  const hist = async () => JSON.stringify(await call('GET', '/api/history.csv', tok.T9)), hw = await hist();
  ok(['The commissioner made a view-only link.', 'The commissioner made a view-only link; the one before it stopped working.', 'The commissioner turned the view-only link off.'].every((x) => hw.indexOf(x) >= 0) && hw.indexOf(wl2.key) < 0, 'view-only links stand in the history every team reads');
  wst.ctl.abort();

  // starting over needs the key, the commissioner and the words
  ok((await call('POST', '/api/setup', tok.SPG, { key, setup: setupDoc(), confirm: 'START OVER' })).status === 403, 'a manager can\'t start over, even with the key');
  ok((await call('POST', '/api/setup', CM, { key: 'wrong', setup: setupDoc(), confirm: 'START OVER' })).status === 403, 'starting over needs the setup key');

  // the site: its own files only
  ok((await fetch(URL0 + '/index.html')).status === 200, '--site serves index.html');
  ok((await fetch(URL0 + '/assets/js/auction-core.js')).status === 200, '--site serves the room\'s scripts');
  for (const p of ['/tools/auction-server/server.js', '/assets/../tools/auction-server/server.js', '/%2e%2e/%2e%2e/etc/passwd', '/.git/config', '/data/../' + path.basename(DIR) + '/access.json', '/raw/2026-27/league/cap_penalties.csv']) {
    const r = await fetch(URL0 + p); ok(r.status === 404, '--site refuses ' + p + ' (' + r.status + ')');
  }
  // CORS
  const pre = await fetch(URL0 + '/api/act', { method: 'OPTIONS', headers: { Origin: 'https://example.github.io', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type' } });
  ok(pre.status === 204 && /Authorization/.test(pre.headers.get('access-control-allow-headers') || ''), 'CORS preflight answered');
  // junk
  ok((await fetch(URL0 + '/api/act', { method: 'POST', headers: { Authorization: 'Bearer ' + tok.ROO, 'Content-Type': 'application/json' }, body: '{nope' })).status === 400, 'bad JSON: 400');
  ok((await fetch(URL0 + '/api/act', { method: 'POST', headers: { Authorization: 'Bearer ' + tok.ROO }, body: 'x'.repeat(600000) })).status === 413, 'a huge body: 413');
  ok((await call('POST', '/api/act', 'garbage-token-that-is-long-enough', { a: { type: 'chat', text: 'x' } })).status === 401, 'a made-up sign-in: 401');

  // a backup from before a scheduled opening, restored after it: it waits for the commissioner, it doesn't open by itself
  {
    const D2 = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-auction2-')), at = Date.now() - 36e5, fp = path.join(D2, 'before.json');
    const B = A.create({ id: 'early', settings: { startAt: at + 60000 }, teams: [{ t: 'A', budget: 1000, spots: 3 }, { t: 'B', budget: 1000, spots: 3 }], pool: [{ id: 'p1', n: 'Player 1' }] }, at);
    fs.writeFileSync(fp, JSON.stringify(B));
    const rr = cp.spawnSync(process.execPath, [SERVER, '--dir', D2, '--restore', fp]), X = JSON.parse(fs.readFileSync(path.join(D2, 'state.json'), 'utf8'));
    ok(rr.status === 0 && X.status === 'setup' && X.settings.startAt === 0 && !A.tick(X, Date.now() + 5000), 'an early backup restored after the opening time doesn\'t open by itself');
    ok(cp.spawnSync(process.execPath, [SERVER, '--dir', D2, '--verify']).status === 0, 'and it verifies'); fs.rmSync(D2, { recursive: true, force: true });
  }
  // two moves in the same instant (here a clock that only moves every 50 ms): of two equal max bids the one that came in first leads, not the first team on the list
  {
    const D3 = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-auction3-')), js = path.join(D3, 'coarse.js'), P3 = PORT + 1, U3 = 'http://127.0.0.1:' + P3; let o3 = '';
    fs.writeFileSync(js, 'const now = Date.now; Date.now = () => { const n = now(); return n - n % 50; };');
    const p3 = cp.spawn(process.execPath, ['-r', js, SERVER, '--port', String(P3), '--dir', D3], { stdio: ['ignore', 'pipe', 'pipe'] }); p3.stdout.on('data', (d) => { o3 += d; }); p3.stderr.on('data', (d) => { o3 += d; });
    const post = async (p, tk, b) => (await fetch(U3 + p, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, tk ? { Authorization: 'Bearer ' + tk } : {}), body: JSON.stringify(b) })).json();
    try {
      for (let i = 0; i < 200 && !/SETUP KEY: \S+/.test(o3); i++) await sleep(50);
      const s3 = await post('/api/setup', null, { key: /SETUP KEY: (\S+)/.exec(o3)[1], setup: setupDoc(), commishPassword: 'commish-secret-1' }), t3 = {}, five = TEAMS.slice(0, 5).reverse();
      for (const t of five) t3[t] = (await post('/api/login', null, { team: t, password: s3.passwords[t] })).token;
      await post('/api/act', s3.token, { a: { type: 'cm.start' } }); const by = [];
      for (let k = 1; k <= 4; k++) { for (const t of five) await post('/api/act', t3[t], { a: { type: 'max', pid: 'p' + k, amt: 300 } }); const r = await post('/api/act', s3.token, { a: { type: 'cm.nominate', team: 'T14', pid: 'p' + k, amt: 100 } }); by.push(r.ok); }
      const at = fs.readFileSync(path.join(D3, 'records.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((r) => !r.tick).map((r) => r.at), L3 = JSON.parse(fs.readFileSync(path.join(D3, 'state.json'), 'utf8')).lots.map((l) => l.by + ' ' + l.bid);
      ok(by.every(Boolean) && L3.length === 4 && at.every((x, i) => !i || x > at[i - 1]), 'no two moves have the same time'); ok(L3.every((x) => x === five[0] + ' 300'), 'equal max bids in the same instant: the first one in leads (' + L3.join(', ') + ')');
    } catch (e) { ok(false, 'the same instant: ' + (e.stack || e) + o3.slice(-500)); }
    await new Promise((r) => { if (p3.exitCode !== null) return r(); p3.once('exit', r); p3.kill(); }); fs.rmSync(D3, { recursive: true, force: true });
  }
  // odd but valid JSON: answered, never a server error
  const raw = async (p, tk, b) => (await fetch(URL0 + p, { method: 'POST', headers: { Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' }, body: b })).status, odd = [];
  for (const p of ['login', 'elevate', 'watch', 'logout', 'password', 'act', 'alerts', 'setup', 'watch-link', 'team-password', 'commish-password', 'restore', 'since', 'moved']) for (const b of ['null', '5', '[]', '"x"', '{"team":{"toString":1},"password":{"toString":1},"old":{"toString":1},"file":{"toString":1},"key":{"toString":1},"seq":{"toString":1},"mid":{},"a":{"type":"bid","lot":{"toString":1}}}']) {
    if (p === 'logout' || (p === 'watch-link' && b)) continue;
    const s = await raw('/api/' + p, /^(team-p|commish|restore)/.test(p) ? CM : tok.ROO, b); if (s >= 500 || (s === 200 && p !== 'since')) odd.push(p + ' ' + b.slice(0, 20) + ': ' + s);
  }
  ok(!odd.length, 'odd JSON answered with a refusal: ' + odd.join('; '));
  ok((await call('POST', '/api/login', null, { team: 'constructor', password: 'x' })).status === 400, '"constructor" isn\'t a team');
  await raw('/api/act', tok.ROO, JSON.stringify({ a: { type: 'nominate', pid: 'nobody', junk: 'x'.repeat(400000) } }));
  ok(fs.readFileSync(path.join(DIR, 'refused.jsonl'), 'utf8').split('\n').every((l) => l.length < 6000), 'a huge refused move is kept short');
  await raw('/api/act', CM, '{"a":{"type":"cm.team","team":"ROO","budget":2222,"force":1e999}}');
  const cp1 = await call('POST', '/api/commish-password', CM, { old: 'commish-secret-1', password: 'commish-secret-2' }), hp = await hist();
  ok(cp1.ok && /The commissioner password was changed/.test(hp) && hp.indexOf('commish-secret') < 0, 'and so does a changed commissioner password');
  // nobody was sold for good so far, so the big parts never changed: now sales are made, corrected and taken back while all of them read, with a crash in the middle
  { const v = (await call('GET', '/api/state', CM)).view, gone = v.lots.concat(v.done).map((l) => l.pid), free = setupDoc().pool.map((p) => p.id).filter((p) => !gone.includes(p)); let made = 0, back = 0;
    for (const t of TEAMS) await act(CM, { type: 'cm.team', team: t, budget: 9000, spots: 12 });
    for (let i = 0; i < 45; i++) {
      const now = (await call('GET', '/api/state', CM)).view, t = now.teams.filter((x) => x.spotsLeft > 1).sort((x, y) => y.money - x.money)[0].t; if ((await act(CM, { type: 'cm.assign', pid: free[i], team: t, amt: 100 + 10 * (i % 4) })).ok) made++; if (tok[TEAMS[(i + 3) % 14]]) await act(tok[TEAMS[(i + 3) % 14]], { type: 'chat', text: 'sale ' + i });
      if (i % 5 === 4) { const d = (await call('GET', '/api/state', CM)).view.done.filter((x) => !x.ret && !x.void); const r = await act(CM, i % 2 ? { type: 'cm.unsell', lot: d[d.length - 1].id, how: 'pool' } : { type: 'cm.fixsale', lot: d[d.length - 2].id, amt: 150 }); if (r.ok) back++; else console.log('  ' + r.err); }
      if (i === 22) { await sleep(200); await kill('SIGKILL'); await start(); await sleep(700); }
      await sleep(180);
    }
    ok(made > 35 && back > 6, 'sales made, corrected and taken back while every room reads (' + made + ', ' + back + ')'); }
  await sleep(300); await Promise.all(FW.concat(FP, FB).map((f) => f.stop())); const seenAll = LG.sum(), seenBad = LB.sum(), sum = (k) => FP.reduce((x, f) => x + f.n[k], 0);
  ok(!seenAll.wrong && seenAll.same > 2000 && seenAll.alone < seenAll.same / 50 && sum('put') > 2000 && !sum('miss'), 'views put together from parts are the whole ones, letter for letter: ' + JSON.stringify([seenAll, sum('put'), sum('miss')]));
  ok(seenBad.wrong > 0, 'and a page planted wrong (old sales under the new hash) is noticed: ' + JSON.stringify(seenBad));
  console.log('  ' + seenAll.same + ' views read by 14 teams and the commissioner are the whole ones (' + sum('put') + ' of them put together from parts, ' + seenAll.alone + ' with no whole one to compare); a page planted wrong: ' + seenBad.wrong + ' wrong of ' + (seenBad.wrong + seenBad.same));
  await kill('SIGTERM');
  ok(cp.spawnSync(process.execPath, [SERVER, '--dir', DIR, '--verify']).status === 0, 'and the records still rebuild the state');
  // an option it doesn't know, or one without its value, stops it before it opens an empty room somewhere else; --help only says what there is
  { const at = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dp-opts-')), run = (...x) => cp.spawnSync(process.execPath, [SERVER, ...x], { cwd: at, encoding: 'utf8', timeout: 20000 }), h = run('--help');
    ok(h.status === 0 && /--dir auction-data/.test(h.stdout) && /--restore/.test(h.stdout), '--help prints the options and stops');
    // every option the server reads, and every one test-night.js starts it with, is one it takes, and --help names it
    const all = h.stdout.split('All of them')[1] || '', src = fs.readFileSync(SERVER, 'utf8'), uses = Array.from(new Set((src.match(/\b(?:arg|flag)\('--[a-z-]+'/g) || []).concat((/const args = \[[\s\S]*?spawn\(/.exec(fs.readFileSync(path.join(path.dirname(SERVER), 'test-night.js'), 'utf8')) || [''])[0].match(/'--[a-z-]+'/g) || []).map((x) => /--[a-z-]+/.exec(x)[0]))).filter((x) => x !== '--help');
    ok(uses.length > 20 && uses.every((x) => new RegExp('(^|[ ,])' + x + '(?=[ ,]|\\s*$)').test(all)), '--help names every option there is (' + uses.length + '; missing: ' + uses.filter((x) => !new RegExp('(^|[ ,])' + x + '(?=[ ,]|\\s*$)').test(all)) + ')');
    [[['--data', DIR], /no option --data/], [['--dir'], /--dir needs a value/], [['--dir', '--verify'], /--dir needs a value/], [['--port=8810'], /write --port 8810/], [['--dir', DIR, 'verify'], /no option verify/]].forEach((x) => { const r = run(...x[0]); ok(r.status === 2 && x[1].test(r.stderr), 'started with ' + x[0].join(' ') + ': refused (' + r.status + ' ' + r.stderr.trim() + ')'); });
    ok(!fs.readdirSync(at).length, 'and none of them made a folder');
    // started twice (a double click): a sentence that says so, not the program's own error
    const n = require('net').createServer(); await new Promise((r) => n.listen(0, '127.0.0.1', r)); const two = run('--port', String(n.address().port), '--host', '127.0.0.1', '--dir', path.join(at, 'x')); n.close();   // (the same address for both, as with two of them: a Mac lets one program have a port on 0.0.0.0 and another on 127.0.0.1)
    ok(two.status === 1 && /is in use already/.test(two.stderr) && /another window/.test(two.stderr) && !/\n\s+at /.test(two.stderr), 'on a port that is taken: said in a sentence (' + two.stderr.trim() + ')'); fs.rmSync(at, { recursive: true, force: true }); }
  fs.rmSync(DIR, { recursive: true, force: true });
  console.log((fail ? '❌' : '✅') + ' auction server: ' + pass + ' checks passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e.stack || e); console.error(out.slice(-2000)); await kill('SIGKILL'); process.exit(1); });
