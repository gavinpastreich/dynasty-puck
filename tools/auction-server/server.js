#!/usr/bin/env node
/* Dynasty Puck auction room: the server. Plain Node (22+), nothing to install.

   node tools/auction-server/server.js --port 8810 --dir auction-data [--origin https://...] [--trust-proxy] [--site]

   It keeps one auction (the rules: assets/js/auction-core.js), signs each team in with its own password, takes every
   bid and nomination, runs the clocks, and sends every open room the change within a second (server-sent events).
   The commissioner sets the auction up from the Auction room page with the setup key this prints at its first start.

   Files in --dir (keep it on a disk that survives restarts):
     state.json      the auction now (written after every change, all at once)
     base.json       the auction as it started (or as a restore left it); records.jsonl is every change since,
                     so `--verify` can replay them and check state.json
     records.jsonl   one line per change: who, when, what (and the clock's own moves)
     access.json     password hashes, signed-in devices (hashes of their keys), the setup key's hash
     refused.jsonl   moves the rules refused (the last 5,000), for questions afterwards
     late.jsonl      moves that never arrived and were crossed out, so one can't come in late after a restart
                     (the last 5,000)
     moves.json      the ids of the moves that counted before the records last started again (a restore), for resends
     setup.json      a test auction's setup, for starting it over
     reports.jsonl   problems managers reported from the room (the last 2,000)
     backups/        a copy of the auction every 10 minutes it changed (the last 300) and before any restore, and
                     access-copy.json, the same hashes as access.json, and alerts-copy.json, alerts.json again
     alive           the time the server last ran: after a gap of more than --down-pause-secs (default 60) at a
                     start, the auction is paused at that time, so nobody loses a lot while the server was down
                     (the same when the machine stood still, or its clock jumped, while it ran; for seconds, with a
                     player due within a minute, the clocks stop for that time and go on by themselves)

   The start makes the auction again from whatever is left of these (load, settle; tools/test/check_auction_crash.js).

   Other flags: --pause-at-start (a running auction comes back paused, however short the stop: a test night's new address),
   --new-setup-key (print a new setup key, for starting over), --new-commish-password (print a new
   commissioner password, then stop; the server has to be stopped first), --verify (replay and compare, then stop),
   --restore <backups/file.json|latest> (go back to a backup, then stop), --backup-cmd '<shell>' (run after each
   backup with AUCTION_BACKUP set to the file, to copy it off the machine), --check-address <the room's public address> (a server at
   home: nobody is sold while the internet there is gone; home.js sets it), --site (also serve the HQ site from the
   repository, so the room is at http://host:port/#/auction-room).

   --room draft makes it the server of the draft room instead (docs/wip/DRAFT_ROOM.md): the rules of draft-core.js, its own
   folder (draft-data) and port (8811), its own alerts (draft-alerts.js); everything else is the same.
   --passwords-from <folder of an auction, or of last year's draft>: the draft's setup can then let every team sign in with the password it
   has there. They are read once, at that setup, as the hashes they are kept as; nothing is ever written there (the copy home.js makes of an auction
   will do too). A folder holds one of the two, never both.

   Alerts with the room closed (alerts.js; kept in alerts.json): Web Push to the managers' phones and computers needs a
   sender address for the push services (--vapid-subject mailto:you@example.com or https://..., AUCTION_VAPID_SUBJECT;
   by default the site's https address from --site-url or --origin); email needs a mail account in the environment
   (AUCTION_SMTP=smtps://you%40gmail.com:app-password@smtp.gmail.com:465, never on the command line). --site-url is
   where the room is (for the link in emails), --mail-gap-ms the least time between two emails to a team (10 minutes),
   --no-alerts turns both off. */
'use strict';
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const VERSION = '2026-12-18';

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 && i + 1 < argv.length && !/^--/.test(argv[i + 1]) ? argv[i + 1] : d; };
const flag = (k) => argv.indexOf(k) >= 0;
// --help says what is at the top of this file. An option it doesn't know stops it: with --dri for --dir it would open a new, empty
// room in another folder, and nobody would see why (2026-12-24)
const TAKES = '--backup-cmd --backup-every-ms --check-address --check-outside --dir --down-pause-secs --host --ip-header --mail-from --mail-gap-ms --origin --passwords-from --port --proxy-hops --push-hosts --restore --room --site-url --tick-ms --vapid-subject'.split(' '), ALONE = '--new-commish-password --new-setup-key --no-alerts --pause-at-start --site --trust-proxy --verify'.split(' ');
if (flag('--help') || flag('-h')) { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace(/^[\s\S]*?\/\* ?/, '').trim() + '\n\nAll of them (more in docs/AUCTION_ROOM.md, "Hosting"): ' + TAKES.map((x) => x + ' <value>').concat(ALONE).sort().join(', ')); process.exit(0); }
argv.forEach((x, i) => {
  const val = i > 0 && TAKES.includes(argv[i - 1]) && !/^--/.test(x); if (val) return;
  const bad = TAKES.includes(x) ? (i + 1 >= argv.length || /^--/.test(argv[i + 1]) ? x + ' needs a value after it' : '') : ALONE.includes(x) ? '' : /^--[a-z-]+=/.test(x) && TAKES.includes(x.split('=')[0]) ? 'write ' + x.replace('=', ' ') + ', without the "="' : 'there is no option ' + x;
  if (bad) { console.error('Not started: ' + bad + '. All of them: node tools/auction-server/server.js --help'); process.exit(2); }
});
// the room: the auction's, or the prospect draft's (--room draft) with its own rules, folder and port. Everything below is the auction's;
// the few lines that ask DRAFT are the draft's
const ROOM = arg('--room', 'auction'), DRAFT = ROOM === 'draft';
if (!DRAFT && ROOM !== 'auction') { console.error('Not started: --room is auction or draft'); process.exit(2); }
const A = require(path.join(__dirname, '..', '..', 'assets', 'js', DRAFT ? 'draft-core.js' : 'auction-core.js'));
if (!DRAFT) require(path.join(__dirname, '..', '..', 'assets', 'js', 'auction-bots.js'));   // A.botStep: the computer's teams in a test auction (a draft's are in draft-core.js)
if (DRAFT) ['log', 'error'].forEach((k) => { const f = console[k].bind(console); console[k] = (...x) => f(...x.map(A.say)); });   // (its words say "draft")
const PORT = +arg('--port', process.env.PORT || (DRAFT ? 8811 : 8810));
const HOST = arg('--host', process.env.AUCTION_HOST || '') || undefined;   // 127.0.0.1: only programs on this machine (a front or tunnel beside it) can connect
const DIR = path.resolve(arg('--dir', process.env.AUCTION_DIR || path.join(process.cwd(), ROOM + '-data')));
const ORIGIN = arg('--origin', process.env.AUCTION_ORIGIN || '*');
const TRUST_PROXY = flag('--trust-proxy') || process.env.AUCTION_TRUST_PROXY === '1';
// behind an HTTPS front, where the visitor's address is: a header the front sets and a visitor can't (Fly.io:
// Fly-Client-IP, Cloudflare: CF-Connecting-IP), or else X-Forwarded-For counted from the right, one entry per proxy
// that appends to it (Caddy and nginx: 1). GET /api/status answers `ip`: the address the server sees for you
const IP_HEADER = String(arg('--ip-header', process.env.AUCTION_IP_HEADER || '')).trim().toLowerCase();
const PROXY_HOPS = Math.max(1, Math.min(5, +arg('--proxy-hops', process.env.AUCTION_PROXY_HOPS || 1) || 1));
const SITE = flag('--site') || process.env.AUCTION_SITE === '1';
const ROOT = path.resolve(path.join(__dirname, '..', '..'));
const DOWN_PAUSE = Math.max(5, +arg('--down-pause-secs', process.env.AUCTION_DOWN_PAUSE_SECS || 60)) * 1000;
const BACKUP_CMD = arg('--backup-cmd', process.env.AUCTION_BACKUP_CMD || '');
const BACKUP_MS = Math.max(1000, +arg('--backup-every-ms', 600000));
const CHECK = String(arg('--check-address', process.env.AUCTION_CHECK_ADDRESS || '')).replace(/\/+$/, '');   // (see "can anybody reach the room?")
const TICK_MS = Math.max(100, +arg('--tick-ms', 1000));
const SESSION_DAYS = 120, SESSIONS_PER_TEAM = 30;

process.umask(0o077);   // the auction's files (max bids are in them) are for this account only
fs.mkdirSync(path.join(DIR, 'backups'), { recursive: true, mode: 0o700 });
const F = (n) => path.join(DIR, n);
let lastBackupV = 0, lastBackupAt = 0, lastBackupN = 0, lastOwnAt = 0;   // the last timed backup (set before anything can call backup())
const F_STATE = F('state.json'), F_BASE = F('base.json'), F_REC = F('records.jsonl'), F_ACC = F('access.json'), F_REF = F('refused.jsonl'), F_ALIVE = F('alive'), F_SETUP = F('setup.json'), F_REP = F('reports.jsonl');

// ------------------------------------------------------------------ small helpers
const nowMs = () => Date.now();
const BOOT = crypto.randomBytes(4).toString('hex');   // this run of the server
function aliveNow() { try { return fs.readFileSync(F_ALIVE, 'utf8'); } catch (e) { return ''; } }
// is a server running on this folder? It writes `alive` every 10 seconds; one that was stopped properly said so
function stillRunning() {
  const a = aliveNow(); if (!a || /stopped/.test(a) || Math.abs(nowMs() - parseFloat(a)) > 12000) return false;
  console.log('Checking that no server is running on this folder (11 seconds)...');
  for (let i = 0; i < 22; i++) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500); if (aliveNow() !== a) return true; }
  return false;
}
const sha = (x) => crypto.createHash('sha256').update(String(x)).digest('hex');
const rand = (n) => crypto.randomBytes(n).toString('base64url');
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // no 0/O, 1/I/L
const newPassword = () => { let s = ''; for (let i = 0; i < 8; i++) s += ABC[crypto.randomInt(ABC.length)]; return s.slice(0, 4) + '-' + s.slice(4); };
const norm = (pw) => (typeof pw === 'string' || typeof pw === 'number' ? String(pw).trim() : '');
// generated passwords can be typed in any case, with or without the dashes: a team's (8 characters) and the commissioner's
// (16); one somebody chose is taken as typed
const variants = (pw) => { const p = norm(pw), v = [p], g = p.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (/^([A-Z0-9]{8}){1,2}$/.test(g)) v.push(g.match(/.{4}/g).join('-')); return v; };
const hashPw = (pw, salt) => crypto.scryptSync(String(pw), salt, 32).toString('hex');
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
function pwOk(rec, pw) { if (!rec || !rec.salt) return false; return variants(pw).some((v) => same(hashPw(v, rec.salt), rec.hash)); }
function setPw(pw) { const salt = rand(16); return { salt, hash: hashPw(norm(pw), salt), at: Date.now() }; }
// Windows refuses to replace a file while another program (a virus scanner, a backup) has it open: a moment later it goes
function swap(t, f) {
  for (let i = 0; ; i++) try { return fs.renameSync(t, f); } catch (e) {
    if (process.platform !== 'win32' || i >= 20 || !/^(EPERM|EACCES|EBUSY)$/.test(e.code)) throw e;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
  }
}
// all of it, onto the disk itself (a disk that is nearly full can take part of a write without an error, and a power cut
// loses what is still in memory). A file that can't be finished leaves nothing behind
function writeAll(f, how, s, mode) {
  const b = Buffer.from(s), fd = fs.openSync(f, how, mode || 0o600);
  try { for (let i = 0; i < b.length;) i += fs.writeSync(fd, b, i, b.length - i); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
function writeAtomic(f, s, mode) {
  const t = f + '.tmp';
  try { writeAll(t, 'w', s, mode); swap(t, f); }
  catch (e) { try { fs.unlinkSync(t); } catch (e2) { /* never made */ } throw e; }
}
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');

const good = (x) => !!(x && typeof x === 'object' && x.settings && Array.isArray(x.teams) && Array.isArray(x.lots) && Array.isArray(x.log) && x.v > 0 && (x.room || 'auction') === ROOM);   // an auction, whole
// (a folder of the other room: not "damaged", and nothing in it is touched)
[F_STATE, F_BASE].forEach((f) => {
  const x = readJson(f, null), its = x && typeof x === 'object' && x.settings ? x.room || 'auction' : ROOM; if (its === ROOM) return;
  console.error('Not started: ' + DIR + ' is the folder of the ' + (DRAFT ? 'other room, the one for free agents' : 'draft room (start that one with --room draft)') + '. Give this one its own with --dir'); process.exit(2);
});
// a file that can't be read is kept beside, never written over
function aside(f) { const to = f + '.bad-' + stamp(); try { fs.renameSync(f, to); } catch (e) { /* stays */ } return path.basename(to); }

// ------------------------------------------------------------------ access: setup key, passwords, devices
// a copy goes in backups/ (hashes only, no password or key), so the backups folder alone brings a lost machine back with
// everyone still signed in
const F_ACC2 = path.join(DIR, 'backups', 'access-copy.json'), okAcc = (x) => !!(x && typeof x === 'object' && x.teams && typeof x.teams === 'object');
let acc = readJson(F_ACC, null), accCopy = false;
if (!okAcc(acc)) {
  const bad = fs.existsSync(F_ACC) ? aside(F_ACC) : ''; acc = readJson(F_ACC2, null);
  if (okAcc(acc)) { accCopy = true; console.log(bad ? 'access.json was damaged (kept as ' + bad + '): passwords and sign-ins taken from backups/access-copy.json' : 'Passwords and sign-ins taken from backups/access-copy.json: everybody stays signed in'); }
  else { acc = { setupKey: null, setupHash: null, teams: {}, commish: null, sessions: {} }; if (bad) console.error('access.json could not be read (kept as ' + bad + ')'); }
}
// a new machine whose server was started once before the lost one's backups were copied in: its own access.json, with nobody in
// it yet, hid everybody's passwords and sign-ins, and the next save wrote over the copy too (2026-12-26). Its setup key stays: it's the one on the screen
else if (!Object.keys(acc.teams).length && !acc.commish) {
  const x = readJson(F_ACC2, null);
  if (okAcc(x) && x.commish && Object.keys(x.teams).length) { acc = Object.assign(x, acc.setupKey ? { setupKey: acc.setupKey, setupHash: null } : {}); accCopy = true; console.log('Passwords and sign-ins taken from backups/access-copy.json: everybody stays signed in'); }
}
acc.sessions = acc.sessions || {};
// not saved (a full disk): it holds in memory and is tried again every 30 seconds, so people can still sign in and look
let accDirty = false;
function saveAcc() {
  try {
    writeAtomic(F_ACC, JSON.stringify(acc, null, 1), 0o600);
    writeAtomic(F_ACC2, JSON.stringify(Object.assign({}, acc, { setupKey: null, setupHash: acc.setupKey ? sha(acc.setupKey) : acc.setupHash })), 0o600);
    return true;
  } catch (e) { accDirty = true; console.error('access.json not saved (' + (e.code || e.message) + '): trying again'); return false; }
}
if (accCopy) saveAcc();   // (or every start until somebody signs in says so again)
const LATE = 'That move came too late: your page had already told you it didn\'t count';
const TAKEN = 'The commissioner put the auction back to a moment before that move, so it doesn\'t count. Make it again if you still want it';
const MOVED = 5000, moved = new Map();   // a move's id -> the answer to it, for resends (POST /api/act)
let S = null, mend = '';   // mend: why the records have to start again from the auction as it is (settle)
// The moves that counted, for a phone that sends one again after a restore AND a restart: records.jsonl starts empty at a
// restore, so the ids in the old one were forgotten, and a bid the restore had taken back came back by itself (until
// 2026-12-23). moves.json, written each time the records start again: {moves: {stretch: [[id, when], ...]}, from: {stretch:
// [the stretch its backup was made in, when]}}. A stretch is an auction from one restore to the next; which of the moves
// count follows from the one the auction is in now, so a second restore, to before the first one too, comes out right
const F_MOVES = F('moves.json'), stretch = (x) => x.created + '.' + (x.rid || 0);
let cameFrom = null;   // `from`; null: not read yet
function readMoves(B) {   // B: the backup, when there is no auction to say which stretch the records belong to
  if (cameFrom) return;
  const M = readJson(F_MOVES, null) || {}; cameFrom = M.from || {};
  Object.keys(M.moves || {}).forEach((l) => M.moves[l].forEach((x) => moved.set(x[0], { ok: true, at: x[1], l })));
  const now = S ? stretch(S) : Object.keys(cameFrom).filter((l) => l.startsWith(B.created + '.')).pop() || stretch(B);
  recLines().forEach((x) => { try { const r = JSON.parse(x); if (r.m) moved.set(r.m, { ok: true, at: r.at, l: now }); } catch (e) { /* settle sees to it */ } });
  for (const k of moved.keys()) { if (moved.size <= MOVED) break; moved.delete(k); }
}
function saveMoves() {
  const by = {}; moved.forEach((r, k) => { if (r.l) (by[r.l] = by[r.l] || []).push([k, r.at]); });
  writeAtomic(F_MOVES, JSON.stringify({ from: cameFrom, moves: by }));
}
// is a move in the auction as it is now: made in its stretch, or by the time of the backup it came from in that one's, and so on
function counts(r) {
  let l = stretch(S), to = Infinity;
  while (r.l !== l) { const x = cameFrom[l]; if (!x) return false; l = x[0]; to = x[1]; }
  return r.at <= to;
}
function sortMoves() { moved.forEach((r) => { if (r.l) { r.ok = counts(r); r.err = r.ok ? undefined : TAKEN; } }); }
// (the draft room) the passwords of another room on this machine, as hashes: {teams: {t: {salt, hash, at}}, commish}, or null
const PW_FROM = DRAFT ? arg('--passwords-from', process.env.AUCTION_PASSWORDS_FROM || '') : '';
const hashed = (x) => !!(x && typeof x.salt === 'string' && x.salt && /^[0-9a-f]{64}$/.test(x.hash));
function otherKeys() {
  if (!PW_FROM) return null; const d = path.resolve(PW_FROM), x = [path.join(d, 'access.json'), path.join(d, 'backups', 'access-copy.json'), path.join(d, 'access-copy.json')].map((f) => readJson(f, null)).find(okAcc);
  const o = { teams: {}, commish: x && hashed(x.commish) ? x.commish : null }; if (x) Object.keys(x.teams).forEach((t) => { if (hashed(x.teams[t])) o.teams[t] = { salt: x.teams[t].salt, hash: x.teams[t].hash, at: x.teams[t].at || 0 }; });
  return Object.keys(o.teams).length ? o : null;
}
if (PW_FROM && !otherKeys()) console.error('--passwords-from: no team has a password in ' + path.resolve(PW_FROM) + ', so a setup makes new ones');
const setupOk = (k) => typeof k === 'string' && (acc.setupKey ? same(String(k || ''), acc.setupKey) : !!acc.setupHash && same(sha(String(k || '')), acc.setupHash));

// ------------------------------------------------------------------ the auction on disk: base + records = state
function recLines(fix) {
  let txt; try { txt = fs.readFileSync(F_REC, 'utf8'); } catch (e) { return []; }
  // a last line cut off part way (the machine stopped mid-write) was never answered "ok": dropped, and at the start cut
  // off the file too, or the next record would be glued onto it
  const end = txt.lastIndexOf('\n') + 1;
  if (end < txt.length) {
    console.error('records.jsonl: dropping a last line cut off part way (' + (txt.length - end) + ' characters)');
    if (fix) try { fs.truncateSync(F_REC, Buffer.byteLength(txt.slice(0, end))); } catch (e) { mend = 'its last line was cut off part way'; }
    txt = txt.slice(0, end);
  }
  return txt.split('\n').filter(Boolean);
}
function replay(base, lines) { const R = JSON.parse(JSON.stringify(base)); lines.forEach((l) => { const r = JSON.parse(l); if (r.tick) A.tick(R, r.at); else A.apply(R, r); }); return R; }
function strip(x) { const o = Object.assign({}, x); delete o._rn; return o; }

if (flag('--verify')) {
  const base = readJson(F_BASE, null), cur = readJson(F_STATE, null);
  if (!base || !cur) { console.log('Nothing to verify (no auction in ' + DIR + ')'); process.exit(0); }
  const lines = recLines(), R = replay(base, lines);
  const txt = (x) => JSON.stringify(strip(x), (k, v) => (k === '_mx' || k === '_from' ? undefined : v)), okSame = txt(R) === txt(cur),   // (_mx, who had a max on a player sold, and _from, when a leader's max was set: not in a file from before Dec 24, 2026)
    bad = A.audit(R);
  console.log((okSame ? '✅' : '❌') + ' replaying ' + lines.length + ' records ' + (okSame ? 'rebuilds state.json exactly' : 'does NOT match state.json') + '; sums: ' + (bad.length ? bad.join('; ') : 'fine'));
  process.exit(!okSame ? 1 : bad.length ? 2 : 0);   // (2: the record is right, and the sums have a remark: mostly a team over its cap or spots, which the commissioner can allow)
}
const RESTORE = arg('--restore', '');
if (RESTORE || flag('--new-commish-password')) {
  // the server holds the auction and the passwords in memory and would write over this: it has to be stopped
  if (stillRunning()) { console.error('An auction server is running on ' + DIR + ': stop it first, then run this again'); process.exit(1); }
  S = readJson(F_STATE, null); if (!good(S)) S = null;
}
if (flag('--new-commish-password')) { newCommish(); process.exit(0); }
if (RESTORE) {
  let f = RESTORE; const real = S && !S.settings.test;
  // (the folder may also hold the backups of a test held here earlier: never those for the real auction)
  if (f === 'latest') {
    const all = backupsByTime(); while (real && all.length && (readJson(path.join(DIR, 'backups', all[all.length - 1]), { settings: {} }).settings || {}).test) all.pop();
    f = all.length ? path.join(DIR, 'backups', all[all.length - 1]) : '';
  }
  else if (!path.isAbsolute(f)) f = fs.existsSync(path.join(DIR, 'backups', f)) ? path.join(DIR, 'backups', f) : path.resolve(f);
  const B = readJson(f, null);
  if (!good(B)) { console.error('Not an auction backup: ' + (f || 'there are none in ' + path.join(DIR, 'backups'))); process.exit(1); }
  if (real && B.settings.test) { console.error(path.basename(f) + ' is from a test auction, and the one in ' + DIR + ' is the real one: pick another backup'); process.exit(1); }
  restoreTo(B, path.basename(f));
  console.log('✅ Restored ' + path.basename(f) + ' (version ' + B.v + '). The auction is paused: the commissioner resumes it.');
  process.exit(0);
}

// ------------------------------------------------------------------ the start: the auction as the folder has it, whatever happened
// to a file. state.json is the auction; without it, base.json and the records make it again; without those, the last backup,
// paused. records.jsonl behind state.json (a power cut, a folder copied while the server ran), or from another auction (a
// stop part way through a setup or a restore): state.json is right, and the records start again from it
[DIR, path.join(DIR, 'backups')].forEach((d) => fs.readdirSync(d).filter((x) => /\.tmp$/.test(x)).forEach((x) => { try { fs.unlinkSync(path.join(d, x)); } catch (e) { /* left */ } }));   // files a stop cut off
// changes that can't be read any more (torn: how many) were bids or picks somebody was told count. As with a restore to the moment before them (tornAt):
// paused, saying why, and every open room starts over. It used to go on by itself, with nobody told
let torn = 0, tornAt = 0;
function isTorn(R, lines, n) {
  torn = lines.length - n; try { tornAt = JSON.parse(lines[n - 1]).at; } catch (e) { tornAt = R.log.length ? R.log[R.log.length - 1].at : 0; }
  mend = 'record ' + ((R._rn || 0) + 1) + ' of ' + ((R._rn || 0) + torn) + ' can\'t be read: the auction is as it was just before it';
}
function tornStop() {
  const was = stretch(S), at = Math.max(tornAt, S.log.length ? S.log[S.log.length - 1].at : 0), n = torn === 1 ? 'the last change' : 'the last ' + torn + ' changes';
  const why = 'A damaged file cost ' + n + ' (' + (DRAFT ? 'picks' : 'bids') + ' or messages). Look at the board and tell the league, then ' + (DRAFT ? 'let it go on' : 'resume'); torn = 0;
  if (S.status !== 'live' || S.paused || !A.apply(S, { at, by: { c: 1 }, a: { type: 'cm.pause', why, auto: 1 } }).ok) A.apply(S, { at, by: { c: 1 }, a: { type: 'chat', text: why, note: 1 } });
  S.v += 1e3; S.rid = Math.max(Date.now(), (S.rid || 0) + 1); cameFrom[stretch(S)] = [was, tornAt]; console.log('Paused: ' + why);
}
function play(R, lines) {   // the records on top of R; how many could be read
  let i = 0; for (; i < lines.length; i++) { let r; try { r = JSON.parse(lines[i]); } catch (e) { break; } if (r.tick) A.tick(R, r.at); else A.apply(R, r); }
  return i;
}
function load() {
  const st = readJson(F_STATE, null); if (good(st)) return st;
  const was = fs.existsSync(F_STATE) ? 'could not be read (kept as ' + aside(F_STATE) + ')' : 'is missing', base = readJson(F_BASE, null);
  if (good(base)) {
    const lines = recLines(true), n = play(base, lines); base._rn = n;
    if (n < lines.length) isTorn(base, lines, n);
    console.error('state.json ' + was + ': made again from base.json and ' + n + ' records'); return base;
  }
  for (const f of backupsByTime().reverse()) {
    const B = readJson(path.join(DIR, 'backups', f), null); if (!good(B)) continue;
    console.error('state.json ' + was + ' and base.json can\'t be read either: going back to the last backup, ' + f + ', paused. What was ' + (DRAFT ? 'picked' : 'bid') + ' after it is gone: tell the league before you ' + (DRAFT ? 'let it go on' : 'resume'));
    restoreTo(B, f); return S;
  }
  return null;
}
function settle() {
  const lines = recLines(true), rn = S._rn || 0, base = readJson(F_BASE, null);
  // the moves already counted, so one sent again after the restart (its answer was lost with the server) isn't counted twice
  readMoves(); sortMoves();
  if (!mend) mend = !good(base) ? 'base.json ' + (fs.existsSync(F_BASE) ? 'can\'t be read' : 'is missing') : base.id !== S.id || base.created !== S.created || base.v > S.v ? 'base.json is from another setup or restore, stopped part way' : lines.length < rn ? 'records.jsonl has ' + lines.length + ' of the ' + rn + ' changes state.json counts' : '';
  if (!mend && lines.length > rn) {   // finish what a crash cut off: records written after the last state save
    const n = play(S, lines.slice(rn)); S._rn = rn + n;
    if (S._rn < lines.length) isTorn(S, lines, S._rn);
    console.log('Played ' + n + ' records the last save missed');
  } else if (!mend && fs.existsSync(F_STATE)) return;
  if (torn) tornStop();
  try { if (mend) startRecords(); else saveState(); } catch (e) { console.error('Not saved yet (' + (e.code || e.message) + ')'); }
}
// the records start again from the auction as it is; the old ones are kept beside
function startRecords() { const why = mend; switchTo(S, 'aside-'); mend = ''; console.error('The records start again from state.json (' + why + '); the old files are kept as records-aside-... and base-aside-...'); }
S = load();
if (S) settle();
if (S ? flag('--new-setup-key') : flag('--new-setup-key') || (!acc.setupHash && !acc.setupKey)) { acc.setupKey = rand(18); saveAcc(); }
// a folder with no passwords (one backup file on a new machine): a way in for the commissioner, who gives the teams theirs
if (S && !acc.commish) newCommish();
function newCommish() {
  if (!S) { console.error('No auction in ' + DIR); process.exit(1); }
  const pw = newPassword() + '-' + newPassword(); acc.commish = setPw(pw); delete acc.runs;
  S.teams.forEach((x) => { if (!acc.teams[x.t]) acc.teams[x.t] = { at: 0 }; });
  Object.keys(acc.sessions).forEach((k) => { const x = acc.sessions[k]; if (x.c && x.t) x.c = false; else if (x.c) delete acc.sessions[k]; });   // a manager who also had the tools stays signed in as the team
  saveAcc();
  console.log('\n  NEW COMMISSIONER PASSWORD: ' + pw + '\n  (sign in as the commissioner on the Auction room page and change it there; a team without a password gets one from\n  ' + (DRAFT ? 'the room\'s menu More, "Teams and passwords"' : 'the Commissioner page, Teams') + ')\n');
}
function saveState() { writeAtomic(F_STATE, JSON.stringify(S)); }
let disk = null;   // { since, err }: writing the records has failed since then
function recSize() { try { return fs.statSync(F_REC).size; } catch (e) { return 0; } }
function record(r) {
  const size = recSize();
  try { writeAll(F_REC, 'a', JSON.stringify(r) + '\n'); }
  catch (e) { try { fs.truncateSync(F_REC, size); } catch (e2) { /* the start-up drops a cut-off last line */ } throw e; }
  S._rn = (S._rn || 0) + 1;
  if (disk) { console.log('Saving works again (it didn\'t from ' + new Date(disk.since).toISOString().replace(/\.\d+Z/, 'Z') + '). Nothing confirmed was lost. If the auction is paused, the commissioner resumes it.'); disk = null; }
}
function backupsByTime() { try { return fs.readdirSync(path.join(DIR, 'backups')).filter((x) => /\.json$/.test(x) && !/-copy\.json$/.test(x)).sort(); } catch (e) { return []; } }
// is a backup a test's? (the settings are at the front of the file, so the list needn't read a hundred whole auctions; a file never changes)
const bkTests = new Map();
function ofTest(x) {
  if (!bkTests.has(x)) {
    let t = false;
    try {
      const f = path.join(DIR, 'backups', x), b = Buffer.alloc(16384), fd = fs.openSync(f, 'r'); let n = 0; try { n = fs.readSync(fd, b, 0, b.length, 0); } finally { fs.closeSync(fd); }
      const m = /"settings":(\{[\s\S]*?\}),"teams":\[/.exec(b.toString('utf8', 0, n)); t = !!((m ? JSON.parse(m[1]) : readJson(f, {}).settings) || {}).test;
    } catch (e) { return false; }   // (not read this time: asked again)
    if (bkTests.size > 1000) bkTests.clear(); bkTests.set(x, t);
  }
  return bkTests.get(x);
}
function backup(tag) {
  if (!S) return '';
  const name = ROOM + '-' + stamp() + '-v' + S.v + (tag ? '-' + tag : '') + '.json', f = path.join(DIR, 'backups', name);
  writeAtomic(f, JSON.stringify(S));
  lastBackupN = S._rn || 0; lastOwnAt = Date.now();
  if (tag !== 'own') { lastBackupV = S.v; lastBackupAt = Date.now(); }
  const all = backupsByTime(); all.slice(0, Math.max(0, all.length - 300)).forEach((x) => { try { fs.unlinkSync(path.join(DIR, 'backups', x)); } catch (e) { /* gone */ } });
  if (BACKUP_CMD) {
    const p = require('child_process').spawn(BACKUP_CMD, { shell: true, env: Object.assign({}, process.env, { AUCTION_BACKUP: f }), stdio: 'ignore' });   // (Windows has no sh)
    p.on('error', (e) => console.error('backup copy failed:', e.message));
    p.on('close', (code) => { if (code) console.error('backup copy exited ' + code); });
  }
  return name;
}
// another auction in the folder (a setup, a restore). state.json, written last, is what makes it count: stopped before
// that, or with no room on the disk, the auction that was there goes on. Its records and start are kept beside
function switchTo(N, tag) {
  readMoves(N); saveMoves();
  const ts = stamp(), put = [], rn = N._rn;
  N._rn = 0;
  try {
    [[F_REC, 'records-' + tag + ts + '.jsonl'], [F_BASE, 'base-' + tag + ts + '.json']].forEach((x) => { if (fs.existsSync(x[0])) { fs.renameSync(x[0], F(x[1])); put.push([F(x[1]), x[0]]); } });
    writeAtomic(F_BASE, JSON.stringify(strip(N)));
    writeAtomic(F_REC, '');
    writeAtomic(F_STATE, JSON.stringify(N));
  } catch (e) { put.forEach((x) => { try { fs.renameSync(x[0], x[1]); } catch (e2) { /* the next start puts it right (settle) */ } }); N._rn = rn; throw e; }
  S = N; sortMoves();
}
// when a backup was made: from its name; a file called something else (a copy somebody kept): the last thing that happened in it
function madeAt(name, B) {
  const n = /^(?:auction|draft)-(.{10})T(..)-(..)-(..)-(...)Z/.exec(name); if (n) return Date.parse(n[1] + 'T' + n[2] + ':' + n[3] + ':' + n[4] + '.' + n[5] + 'Z');
  let at = B.log.length ? B.log[B.log.length - 1].at : 0; Object.values(B.maxes || {}).forEach((m) => Object.values(m).forEach((x) => { at = Math.max(at, x.at || 0); })); return at;
}
// a backup becomes the auction: the records since the old base are kept beside it, the new base is the backup, paused
function restoreTo(B, name) {
  if (S) backup('before-restore');
  const R = JSON.parse(JSON.stringify(B)); delete R._rn;
  if (S && A.keepOff) A.keepOff(R, S);   // (a message the commissioner took off since that backup doesn't come back with it)
  if (DRAFT) { R.nq = R.nq || {}; R.mn = R.mn || {}; }   // (not in "Download everything"; without them no team's page opened and no pick counted)
  const now = Math.max(Date.now(), (R.log.length ? R.log[R.log.length - 1].at : 0));
  if (R.status === 'live' && !R.paused) A.apply(R, { at: now, by: { c: 1 }, a: { type: 'cm.pause', why: 'Restored from a backup (' + name + ')', auto: 1 } });
  else {
    A.apply(R, { at: now, by: { c: 1 }, a: { type: 'chat', text: 'Restored from a backup (' + name + ')', note: 1 } });
    // paused already in the backup: the pause says it was put back, and every team hears of it (rs: a pause not told yet)
    if (R.paused) { const w = String(R.paused.why || '').replace(/^Restored from a backup \([^)]*\)(\. Paused before that: )?/, ''); Object.assign(R.paused, { why: 'Restored from a backup (' + name + ')' + (w ? '. Paused before that: ' + w : ''), auto: 1, rs: now }); }
  }
  // the commissioner's "Download everything" put back (the machine and its backups are gone): what isn't in that file is said to everybody,
  // or a manager would count on a max that isn't there any more
  if (R.note) { delete R.note; if (R.status !== 'done') A.apply(R, { at: now, by: { c: 1 }, a: { type: 'chat', note: 1, text: DRAFT ? 'This copy has no queues and no trade offers in it: every team fills its own queue again' : 'This copy has no max bids and no nomination queues in it: every team sets its own again' } }); }
  // a backup from before the opening, restored after the opening time: it would open again within a second, on calls not yet
  // fixed. It waits for the commissioner instead
  if (R.status === 'setup' && R.settings.startAt && R.settings.startAt <= now) A.apply(R, { at: now, by: { c: 1 }, a: { type: 'cm.settings', patch: { startAt: 0 } } });
  if (DRAFT) A.restored(R, now);   // (the offers in it: whoever made one may have taken it back since)
  // under a newer version than any room has open, or they'd take it for an old copy. On a new machine nobody knows how far
  // the lost one had got: far past it
  R.v = S ? Math.max(R.v, S.v) + 1 : R.v + 1e6;
  R.rid = Math.max(now, ((S && S.rid) || 0) + 1, (B.rid || 0) + 1);   // which restore this is: an open room starts its history over (its own may have moves that were taken back)
  readMoves(B); cameFrom[stretch(R)] = [stretch(B), madeAt(name, B)];
  switchTo(R, 'before-restore-');
  // a team this server has no password for (the auction was set up again with other teams since): the commissioner makes it one
  const nw = S.teams.filter((x) => !acc.teams[x.t]); if (nw.length) { nw.forEach((x) => { acc.teams[x.t] = { at: 0 }; }); saveAcc(); }
}

// ------------------------------------------------------------------ the downtime pause (at start)
function howLong(gap) { const mins = Math.round(gap / 60000); return mins < 1 ? Math.round(gap / 1000) + ' seconds' : mins < 120 ? mins + (mins === 1 ? ' minute' : ' minutes') : mins < 2880 ? Math.round(mins / 60) + ' hours' : Math.round(mins / 1440) + ' days'; }
// "2027-07-27 03:07 to 13:30 UTC", with the end's day too when it is another one (off all night, or since April), and one time only when it was off for seconds
function spanUtc(a, b) { const [x, y] = [a, b].map((t) => new Date(t).toISOString().slice(0, 16).split('T')); if (x.join() === y.join()) return x.join(' ') + ' UTC'; return x.join(' ') + ' to ' + (x[0] === y[0] ? '' : y[0] + ' ') + y[1] + ' UTC'; }
// when the server last ran: the `alive` file, written every 10 seconds (every 2 with short clocks), or the last thing that happened
const lastRan = () => { let a = 0; try { a = parseFloat(fs.readFileSync(F_ALIVE, 'utf8')) || fs.statSync(F_ALIVE).mtimeMs; } catch (e) { /* none */ } return Math.max(a, S && S.log.length ? S.log[S.log.length - 1].at : 0); };
const RAN = lastRan();
// The clocks stop at the last moment that was sure (`from`), and the commissioner resumes. For time nobody could bid in, or
// that never went by: the server was down (or its machine stood still), or the machine's clock jumped ahead or back. All of
// it past --down-pause-secs, the lots that were due before then close first
let halt = null;   // { from, jump: 0 | 1 (ahead) | -1 (back) }, until the pause is on the disk
// A shorter stop (a restart takes seconds) with short clocks running: nobody could bid in it, and with 12 seconds on a
// clock a player was sold in it (dress rehearsal, Dec 23, 2026). The clocks stop for that time and go straight on, with
// at least BACK_SECS on each for the rooms to come back; with a day on a clock nothing needs doing
const BACK_SECS = 15, SHORT_STOP = 3000;
let blink = null;   // { from, disk, jump }
const dues = () => S.lots.map((l) => l.ends).concat(S.turn && S.turn.ends ? [S.turn.ends] : []);
function clocksBack() {
  const from = blink.from, at = nowMs();
  if (S.status !== 'live' || S.paused || !(at > from)) return;
  if (!dues().some((t) => t > from && t - at < 60000)) return;
  if (A.tick(S, from)) record({ at: from, tick: 1 });
  const p = { at: from, by: { c: 1 }, a: { type: 'cm.pause', why: 'The auction server' + (blink.jump ? '\'s clock jumped ahead ' : blink.disk ? ' couldn\'t save for ' : ' was away for ') + howLong(at - from) + ': the clocks stood still meanwhile', auto: 1, back: at } };
  if (!A.apply(S, p).ok) return;
  record(p);
  const r = { at, by: { c: 1 }, a: { type: 'cm.resume', minSecs: BACK_SECS } };
  if (A.apply(S, r).ok) record(r);
  console.log(p.a.why);
}
function pauseAt() {
  const h = halt, at = nowMs(), how = howLong(Math.abs(at - h.from)), span = spanUtc(h.from, at);
  const why = h.jump ? 'The auction server\'s clock ' + (h.jump > 0 ? 'jumped ahead' : 'went back') + ' ' + how + ' (' + span + '). Clocks stopped when it did. Check the machine\'s time, then resume the auction.'
    : 'The auction server ' + (h.net ? 'had no internet for ' : 'was down for ') + how + ' (' + span + '). Clocks stopped when it went down; the commissioner resumes the auction.';
  if (S.status === 'setup') {   // an opening at a set time doesn't happen because the clock jumped over it
    if (h.jump > 0 && S.settings.startAt > h.from && S.settings.startAt <= at) [{ type: 'cm.settings', patch: { startAt: 0 } }, { type: 'chat', note: 1, text: why.replace(/Clocks.*/, 'The automatic start is off: the commissioner starts the auction.') }].forEach((a) => { const r = { at, by: { c: 1 }, a }; if (A.apply(S, r).ok) record(r); });
  } else if (S.status === 'live' && !S.paused) {
    if (A.tick(S, h.from)) record({ at: h.from, tick: 1 });
    const r = { at: h.from, by: { c: 1 }, a: { type: 'cm.pause', why, auto: 1, back: h.jump ? 0 : at } };
    if (A.apply(S, r).ok) { record(r); console.log('Paused: ' + why); }
    else if (DRAFT && !h.jump) {   // no clock ran, so nothing stands still: the room says since when it was away
      const n = { at, by: { c: 1 }, a: { type: 'cm.away', from: h.from, auto: 1 } }; if (A.apply(S, n).ok) { record(n); console.log('Away for ' + how + ' with no clock running: nobody lost a turn'); }
    }
  }
}
let seenAt = 0, seenUp = 0;   // the last look at the clock: what it said, and how long the machine had been up
function lookAtClock() {
  const at = nowMs(), up = os.uptime() * 1000, gap = seenAt ? at - seenAt : 0;
  const still = up - seenUp > gap / 2;   // the time did go by (else only the clock moved)
  if (Math.abs(gap) > DOWN_PAUSE && !halt) halt = { from: seenAt, jump: gap < 0 ? -1 : still ? 0 : 1 };
  // seconds, not minutes (a rented machine moved or frozen by its host, its clock set right): as after a short restart
  else if (gap - TICK_MS > SHORT_STOP && !halt && !blink) blink = { from: seenAt, jump: still ? 0 : 1 };
  seenAt = at; seenUp = up;
}
// ------------------------------------------------------------------ can anybody reach the room? (--check-address)
// A server at somebody's home goes on when the internet there is gone: nobody can bid, and every player whose clock ran out meanwhile was sold to
// whoever led (until 2026-12-26). Given its public address, it looks every 15 seconds whether that leads here and whether the outside answers (a
// computer can reach its own address without any internet). `sure` is up to when people could bid: no clock runs out after it until the next look, or
// a visitor's request, says they still could. Back after a loss, it is as after an outage of the server itself: the same pause, alerts and words
const F_AWAY = F('no-contact'), OUTSIDE = arg('--check-outside', '1.1.1.1:443,8.8.8.8:443').split(',').filter(Boolean);   // (--check-outside: a test's stand-in)
const HOME_NET = /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1$|f[c-f])/i;   // (100.64 and fd..: Tailscale's own)
let sure = RAN || nowMs(), lastAct = 0;   // lastAct: when the last move counted
let out = CHECK ? { since: readJson(F_AWAY, 0) || sure, first: 1 } : null;   // no contact: { since, first (just started), why, said, halt }
let looking = false, lookedAt = 0, asks = 0, knocked = 0;
const clockOf = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const answers = (x) => new Promise((ok, no) => { const i = x.lastIndexOf(':'), s = require('net').connect({ host: x.slice(0, i), port: +x.slice(i + 1), timeout: 8000 }); s.on('connect', () => { s.destroy(); ok(1); }); ['timeout', 'error'].forEach((k) => s.on(k, () => { s.destroy(); no(new Error(k)); })); });
async function look() {
  if (looking) return; looking = true; const at = lookedAt = nowMs(), n = ++asks;
  const [room, world] = await Promise.all([
    fetch(CHECK + '/api/hello?self=' + BOOT + '.' + n, { signal: AbortSignal.timeout(8000) }).then((r) => r.json()).then((j) => (knocked === n ? 1 : j && j.server ? (/draft$/.test(j.server) === DRAFT ? 2 : 3) : 0)).catch(() => 0),
    OUTSIDE.length ? Promise.any(OUTSIDE.map(answers)).catch(() => 0) : 1]);
  looking = false;
  if (room === 1 && world) return contact(at);
  if (sure >= at) return;   // a visitor got through meanwhile
  if (!out) out = { since: Math.max(sure, lastAct, S && S.log.length ? S.log[S.log.length - 1].at : 0) };
  if (!out.kept) { out.kept = 1; try { fs.writeFileSync(F_AWAY, String(out.since)); } catch (e) { /* only for a restart meanwhile */ } }
  const why = !world ? 'this computer has no internet' : room === 3 ? CHECK + ' leads to the ' + (DRAFT ? 'other room, the one for free agents' : 'draft room') + ': each of the two needs an address of its own' : room === 2 ? CHECK + ' leads to another computer that runs an auction room: stop that one, or give this one its own address' : 'the internet is there, but ' + CHECK + ' doesn\'t lead here: is the program that makes that address (Tailscale, a tunnel) running and signed in?';
  if (out.why !== why && asks > 1) console.error('NOBODY CAN REACH THE ROOM since ' + clockOf(out.since) + ': ' + why + (/\?$/.test(why) ? '' : '.') + (DRAFT ? ' Until it\'s back nobody can pick, and nobody loses a turn.' : ' Until it\'s back nobody can bid and nobody is sold.'));
  if (asks > 1) out.why = why;   // (the first look can be too early for an address that is just starting)
}
function contact(at) {
  if (at > sure) sure = at;
  if (!out) return;
  const o = out, gap = at - o.since; out = null; try { fs.unlinkSync(F_AWAY); } catch (e) { /* none */ }
  if (o.halt) halt = Object.assign({}, o.halt, { from: Math.min(o.halt.from, o.since) });
  else if (gap > DOWN_PAUSE) halt = { from: o.since, jump: 0, net: !o.first };
  else if (gap > SHORT_STOP) blink = { from: o.since };
  if (o.why) console.log('The room can be reached again, after ' + howLong(gap) + '.');
}
// ------------------------------------------------------------------ alerts with the room closed (alerts.js)
const MAIL_URL = process.env.AUCTION_SMTP || process.env.DP_SMTP || '';
const MAIL_FROM = arg('--mail-from', process.env.AUCTION_MAIL_FROM || (() => { try { return decodeURIComponent(new URL(MAIL_URL).username || ''); } catch (e) { return ''; } })());
const SITE_URL = ((u) => (/^https?:\/\/[^\s"'<>]+$/.test(u) ? u.replace(/#.*$/, '').replace(/\/*$/, '/') : ''))(String(arg('--site-url', process.env.AUCTION_SITE_URL || '')));
const VAPID_SUBJECT = (() => {
  const s = String(arg('--vapid-subject', process.env.AUCTION_VAPID_SUBJECT || ''));
  if (/^(mailto:[^\s@]+@[^\s@]+|https:\/\/\S+)$/.test(s)) return s;
  if (/^https:\/\//.test(SITE_URL)) return new URL(SITE_URL).origin;
  const o = ORIGIN.split(',')[0]; if (/^https:\/\/[^\s/]+$/.test(o)) return o;
  return /^[^\s@]+@[^\s@]+$/.test(MAIL_FROM) ? 'mailto:' + MAIL_FROM : '';
})();
const NO_ALERTS = flag('--no-alerts') || process.env.AUCTION_ALERTS === '0';
// --push-hosts 127.0.0.1:9999: an extra push service (a test's stand-in; plain http only on this machine)
const PUSH_HOSTS = String(arg('--push-hosts', process.env.AUCTION_PUSH_HOSTS || '')).split(',').map((x) => x.trim()).filter(Boolean);
// the auction as it was at version v (look at it with `look`), played again from the records: what a stop kept from being told. Nothing when they
// don't lead to the auction as it is
const past = (v, look, ov) => {
  const R = readJson(F_BASE, null), key = (X) => JSON.stringify(DRAFT ? [X.v, X.status, X.order, X.turn, X.ov || 0] : [X.v, X.status, X.lots.map((l) => [l.id, l.by, l.bid]), X.done.map((d) => [d.id, d.by, d.bid])]); let at = null;
  if (!good(R) || R.id !== S.id || R.created !== S.created || (R.rid || 0) !== (S.rid || 0) || R.v > v) return null;
  const then = () => R.v === v && (!DRAFT || ov === undefined || (R.ov || 0) <= ov);   // (ov: a draft's offers, which move no v)
  for (const l of recLines()) { if (then()) at = look(R); if (!play(R, [l])) return null; }
  return key(R) === key(S) ? (then() ? look(R) : at) : null;
};
const AL = require('./alerts.js')({ dir: DIR, A, swap, past, getS: () => S, sessOk: (sid, t) => { const s = acc.sessions[sid]; return !!(s && (t === '*' ? s.c : s.t === t) && nowMs() - (s.used || s.at || 0) <= SESSION_DAYS * 864e5); },
  subject: NO_ALERTS ? '' : VAPID_SUBJECT, pushHosts: PUSH_HOSTS, smtp: NO_ALERTS ? '' : MAIL_URL, mailFrom: MAIL_FROM, siteUrl: SITE_URL, kit: DRAFT ? require('./draft-alerts.js') : null,
  gapMs: +arg('--mail-gap-ms', process.env.AUCTION_MAIL_GAP_MS || 6e5) });

const heartbeat = (end) => { try { fs.writeFileSync(F_ALIVE + '.tmp', nowMs() + ' ' + (end || BOOT + ' ' + process.pid + '@' + os.hostname())); swap(F_ALIVE + '.tmp', F_ALIVE); } catch (e) { /* disk trouble shows elsewhere */ } };
// two servers on one folder would each write over the other. Started just after another one was running (a crash, or it still
// is), this one leaves `alive` alone for the first 11 seconds: if somebody else writes it meanwhile, this one stops
// (after a crash the one before is gone, and its process number and machine in `alive` say so. While that isn't known, this one sells nobody and
// changes nothing by itself: what it wrote stood in the other one's records too, whose next start then played its last move a second time.
// The same number as this one's: a container that was started again)
const FRESH = aliveNow(), WAS = / (\d+)@(\S+)$/.exec(FRESH) || [], HERE = WAS[2] === os.hostname(), MINE = HERE && +WAS[1] === process.pid;
const GONE = HERE && !MINE && (() => { try { process.kill(+WAS[1], 0); return false; } catch (e) { return e.code === 'ESRCH'; } })();
let taking = GONE || /stopped/.test(FRESH) || Math.abs(nowMs() - (parseFloat(FRESH) || 0)) > 12000 ? 0 : nowMs() + 11000;
const waits = () => !!taking && !MINE;
const beat = () => {
  if (taking && aliveNow() !== FRESH) { console.error('Another auction server is running on ' + DIR + ': this one stops'); process.exit(1); }
  if (taking && nowMs() < taking) return;
  taking = 0; heartbeat();
};
beat(); setInterval(() => { if (taking) beat(); }, 1000).unref(); setInterval(beat, 10000).unref();
// with a minute or less on a clock, every 2 s: a server that crashes then gives those clocks back to within 2 s
setInterval(() => { if (!taking && S && S.status === 'live' && !S.paused && dues().some((t) => t - nowMs() < 60000)) heartbeat(); }, 2000).unref();

// ------------------------------------------------------------------ rate limits
const hits = new Map();
function limited(key, max, ms) {   // true when `key` has hit `max` in the last `ms` (and counts this one)
  const now = nowMs(), a = (hits.get(key) || []).filter((t) => Math.abs(now - t) < ms);
  if (a.length >= max) { hits.set(key, a); return true; }
  a.push(now); hits.set(key, a); return false;
}
const peek = (key, max, ms) => (hits.get(key) || []).filter((t) => Math.abs(nowMs() - t) < ms).length >= max;
setInterval(() => { const now = nowMs(); hits.forEach((a, k) => { const b = a.filter((t) => Math.abs(now - t) < 36e5); if (b.length) hits.set(k, b); else hits.delete(k); }); }, 6e5).unref();

// ------------------------------------------------------------------ live: the event stream
const streams = new Set();   // {res, t, c, sid}
const tickets = new Map();   // ticket -> {sid, exp}
// rooms no stream gets through to ask for news instead (POST /api/since), every 20 s at the least: open, too
const asked = new Map();   // sid -> when
const openRoom = (sid) => nowMs() - (asked.get(sid) || 0) < 45000 || Array.from(streams).some((c) => c.sid === sid);
const roomsOpen = () => { let n = streams.size; asked.forEach((at, sid) => { if (nowMs() - at >= 45000) asked.delete(sid); else if (!Array.from(streams).some((c) => c.sid === sid)) n++; }); return n; };
const sheetCsv = (x) => (/[^\x00-\x7f]/.test(x) ? '\ufeff' : '') + x;   // (Excel reads a file without the mark as Windows text: "TerÃ¤vÃ¤inen")
// (r: this team's manager runs the auction: the commissioner's tools were opened on one of the team's devices. Only that team is told, so that its other
// devices show the way to that page too, in the menu)
const runs = (t, c) => !!t && !c && !!(acc.runs || {})[t];
function viewFor(t, c) { const v = DRAFT ? A.view(S, t, c) : A.view(S, t); v.now = nowMs(); v.me = { t: t || null, c: !!c }; if (runs(t, c)) v.me.r = 1; v.disk = disk ? { since: disk.since, err: disk.err } : null; if (S.settings.test) v.bots = botTeams(); if (c) { v.reports = reports; v.rep = [repN, repV]; v.free = AL.free(); } v.net = A.NET; if (DRAFT && acc.same) v.same = 1; if (t) v.wn = AL.wantN(t); if (t && S.settings.remind) v.fs = (AL.free()[t] || {}).at; if (S.rid) v.rid = S.rid; v.tag = tagFor(t, c); return v; }
// what a room has: it sends this back to ask for news (POST /api/since), and the same again means nothing changed
const tagFor = (t, c) => [S.id, S.created, S.rid || 0, S.v, (t && S.mn && S.mn[t]) || 0, t ? AL.wantN(t) : 0, disk ? 1 : 0, c ? repV + '.' + AL.nagN() : 0, S.settings.test ? botTeams().join('.') : '', runs(t, c) ? 1 : ''].concat(DRAFT && c ? [(S.mn || {})['*'] || 0] : []).join();   // ('*': what only the commissioner is told, a draft's agreed trades)
// the same view for a page that said which big parts it has (have, A.leave in auction-core.js): those are left out and named in
// left. A page that said nothing is sent all of it
const newsFor = (sess, txt) => { const view = viewFor(sess.t, sess.c), have = A.haveOf(txt); return have ? { view, left: A.leave(view, have).left } : { view }; };
// the heartbeat on every live stream (below). Each change on a stream says so (hb), so a room knows from the first message
// that a quiet stream is a dead one
const HB_MS = 5000;
function push(c) {
  if (!c.res.writable || c.res.writableLength > 4e6) { try { c.res.end(); } catch (e) { /* gone */ } streams.delete(c); return; }
  // another auction since this stream's last change (a test started over, a backup put back): its history is numbered from the
  // start again, and the room fetches it whole. A stream that kept its old place sent no lines until the new history got that
  // far, so no room heard "You won" or "Your turn ran out" after a start-over
  const k = S.created + '.' + (S.rid || 0); if (c.k !== k) { if (c.k) { c.seq = S.seq; if (c.have) Object.keys(c.have).forEach((x) => { c.have[x] = ''; }); } c.k = k; }
  const log = A.logAfter(S, c.seq, 500);
  if (log.length) c.seq = log[log.length - 1].s;
  // what this page has already is left out (c.have: what it had when it asked for the stream, then what this stream brought it)
  const view = viewFor(c.t, c.c), x = c.have ? A.leave(view, c.have) : {}; if (c.have) c.have = x.have;
  c.res.write('event: s\ndata: ' + JSON.stringify({ view, left: x.left, log, more: c.seq < S.seq, hb: HB_MS }) + '\n\n');
}
// a stream that can't be written to is ended as well as forgotten: one only forgotten stayed open in the browser, "live"
// with nothing coming
function broadcast(own) { streams.forEach((c) => { if (own && (own.who ? !own.who.includes(c.t) && !(own.c && c.c) : c.t !== own)) return; try { push(c); } catch (e) { try { c.res.end(); } catch (e2) { /* gone */ } streams.delete(c); } }); }
// a heartbeat every 5 s, as an event the page can see (a ": comment" never reaches the page's code): a room that misses
// two asks for the news itself and opens a new stream. A stream can die without either end being told (a proxy or a phone network that
// drops it, a server stopped while its last packets are lost): the room showed "live" and got no bids. Signed-out
// sessions' streams end here too
setInterval(() => { streams.forEach((c) => { try { if (!acc.sessions[c.sid]) { c.res.end(); streams.delete(c); return; } c.res.write('event: hb\ndata: ' + nowMs() + '\n\n'); } catch (e) { try { c.res.end(); } catch (e2) { /* gone */ } streams.delete(c); } }); }, HB_MS).unref();

// ------------------------------------------------------------------ changes: tick, apply, save, tell everyone
// A change counts once its record is on disk. If the record can't be written (a full or failing disk), the change is
// undone in memory and in the record file, so nobody is shown a move the auction would lose, and the mover is told it
// didn't count. While records can't be written no lot closes either; once they can again, if that took longer than
// the downtime pause, the auction pauses at the moment writing stopped, as after a server outage.
function tickNow() {
  if (!S) return false;
  lookAtClock();
  const at = seenAt, d = disk;   // (the same look: a machine that stands still between two of them would sell what it slept through)
  let ch = false, to = at;
  if (CHECK && halt && !out && at - sure > 20000) { out = { since: halt.from }; look(); }   // (awake again after a sleep: is the internet back too?)
  if (out) { if (halt && !out.halt) out.halt = halt; return false; }   // (nobody can bid, and an alert wouldn't get out either: contact())
  if (CHECK && !halt && dues().concat(S.status === 'setup' && S.settings.startAt ? [S.settings.startAt] : []).some((t) => t > sure && t <= at)) { to = Math.max(sure, lastAct); look(); }
  if (halt) { const v = S.v; pauseAt(); ch = S.v !== v; }
  else if (blink && !d) { const v = S.v; clocksBack(); ch = S.v !== v; }   // (while the disk fails, the lines below do it, once)
  if (d && S.status === 'live' && !S.paused && at - d.since > DOWN_PAUSE) {
    if (A.tick(S, d.since)) record({ at: d.since, tick: 1 });
    const why = 'The auction server couldn\'t save to its disk for ' + howLong(at - d.since) + ' (' + spanUtc(d.since, at) + '). Clocks stopped when it began; the commissioner resumes the auction';
    const r = { at: d.since, by: { c: 1 }, a: { type: 'cm.pause', why, auto: 1, back: at } };
    if (A.apply(S, r).ok) record(r);
    ch = true;
  } else if (d && !halt && at - d.since > SHORT_STOP) { const v = S.v; blink = { from: d.since, disk: 1 }; clocksBack(); ch = ch || S.v !== v; }
  if (A.tick(S, to)) { record({ at: to, tick: 1 }); ch = true; }
  return ch;
}
// fn's changes all count, or none do: on any error the record file is cut back and the auction in memory put back
function durably(fn) {
  if (!S) return fn();
  const snap = JSON.stringify(S); let size = -1;
  try { if (mend) startRecords(); size = recSize(); const x = fn(); halt = blink = null; return x; }
  catch (e) {
    try { if (size >= 0 && recSize() !== size) fs.truncateSync(F_REC, size); }
    catch (e2) { console.error('Can\'t put records.jsonl back as it was (' + (e2.code || e2.message) + '): stopping, so the restart rebuilds the auction from the records'); process.exit(70); }
    S = JSON.parse(snap);
    if (e && e.syscall) {
      e.disk = 1;
      if (!disk) { disk = { since: nowMs(), err: e.code || e.message }; console.error('CAN\'T SAVE (' + disk.err + ', ' + DIR + '): every change is refused, and nobody ' + (DRAFT ? 'loses a turn' : 'is sold') + ', until it can. ' + (/ENOSPC|EDQUOT/.test(disk.err) ? 'The disk is full: free some space, and it goes on by itself.' : 'Look whether the disk is full or that folder is locked; it goes on by itself once it can.')); try { broadcast(); } catch (e3) { /* told on the next view */ } }
      else disk.err = e.code || e.message;
    }
    throw e;
  }
}
// the state file is only a shortcut for the start-up (the records are what count): failing to write it is logged, not fatal
// own: a team that changed only what it alone can see (a max bid that didn't bid, its queue). Its own rooms are told, and no
// other connection gets anything: a message, even one with nothing new in it, would say somebody had just done something
// (a draft's offers of picks are between two teams, and the commissioner's too from the yes on: { who: [teams], c })
function commit(own) {
  try { saveState(); } catch (e) { console.error('state.json not saved (' + (e.code || e.message) + '): the records have everything'); }
  try { AL.track(); } catch (e) { console.error('alerts:', e.stack || e); }   // since when a team has a nomination it hasn't used
  broadcast(own);
  try { AL.scan(); } catch (e) { console.error('alerts:', e.stack || e); }   // what to tell teams with the room closed
}
setInterval(() => { try { if (!waits() && durably(tickNow)) commit(); } catch (e) { if (!e.disk) console.error('clock:', e.stack || e); } }, TICK_MS).unref();
// (one made only because a team changed its own max bids or queue is marked "own": it's on the disk and copied off the
// machine like the others, but neither the status nor the commissioner's list shows it, or its time would say somebody did)
setInterval(() => {
  if (!S) return;
  const pub = S.v !== lastBackupV && Math.abs(nowMs() - lastBackupAt) >= BACKUP_MS, own = S.v === lastBackupV && (S._rn || 0) !== lastBackupN && Math.abs(nowMs() - lastOwnAt) >= BACKUP_MS;
  if (pub || own) { try { backup(pub ? '' : 'own'); } catch (e) { console.error('backup:', e.stack || e); } }
}, Math.min(BACKUP_MS, 60000)).unref();
function act(sess, a, ip, mid) {
  if (out && S.status === 'live') return { ok: false, err: 'The auction server has no contact with the outside right now, so nobody else could answer that: it didn\'t count. Try again in a minute' };
  a = JSON.parse(JSON.stringify(a));   // as the record will read it back (a number like 1e999 is written as null), so a replay does the same
  let ticked = false, res, r;
  try {
    res = durably(() => {
      ticked = tickNow();
      // two moves never have the same time: of two equal max bids the first one leads, and in one millisecond the order of the teams decided
      // (a clock put back by more than a second is followed)
      const n = nowMs(), at = lastAct >= n && lastAct - n < 1000 ? lastAct + 1 : n; lastAct = at;
      r = { at, by: { t: sess.t || null, c: sess.c ? 1 : 0 }, a };
      if (mid) r.m = mid;
      const x = A.apply(S, r);
      if (x.ok) record(r);
      return x;
    });
  } catch (e) {
    if (e.disk) return { ok: false, disk: 1, err: 'The server couldn\'t save that to its disk, so it didn\'t count. Tell the commissioner, and try again in a minute' };
    throw e;
  }
  if (res.ok) commit(res.own && !ticked ? res.who ? { who: res.who, c: res.c } : res.t || sess.t : null);   // (res.t: whose it is. A max the commissioner enters is news for that team alone)
  else {
    if (ticked) commit();
    const big = JSON.stringify(a).length > 4000;   // (a refused move can be up to 512 KB: only its start is kept)
    try { fs.appendFileSync(F_REF, JSON.stringify({ at: r.at, by: r.by, a: big ? { type: a.type.slice(0, 40), start: JSON.stringify(a).slice(0, 1000) } : a, err: res.err, ip: sha(ip).slice(0, 12) }) + '\n'); } catch (e) { /* only a record */ }
  }
  return res;
}
// ------------------------------------------------------------------ a test auction's computer players
// the teams the computer plays: in a test auction with that setting on, every team no device is signed in to
// (not one the commissioner just made a new password for: its manager is on the way back, and came back to players the
// computer had bid on with their money meanwhile)
// (kept with the sign-ins, so a restart in those 15 minutes doesn't give the team to the computer after all)
const HOLD = 15 * 60000;
function botTeams() {
  if (!S || !S.settings.test || !S.settings.bots) return [];
  const on = {}; Object.keys(acc.sessions).forEach((k) => { if (acc.sessions[k].t) on[acc.sessions[k].t] = 1; });
  return S.teams.map((x) => x.t).filter((t) => !on[t] && !((acc.held || {})[t] > nowMs()));
}
const botMem = {};
setInterval(() => {
  if (!S || !S.settings.test || !S.settings.bots || (S.status !== 'live' || S.paused) && !DRAFT || disk || out || waits()) return;   // (a draft's say no to an offer before the start and in a pause too)
  try { A.botStep(S, nowMs(), botTeams(), botMem, (t, a) => act({ t, c: 0 }, a, 'computer').ok); } catch (e) { console.error('computer players:', e.stack || e); }
}, 500).unref();
// problems managers report from the room, kept outside the auction's own record, for the commissioner: how many aren't ticked
// off, how many in all, and when that last changed
let reports = 0, repN = 0, repV = 0;
const readReps = () => { try { return fs.readFileSync(F_REP, 'utf8').split('\n').filter(Boolean).map((x) => { try { return JSON.parse(x); } catch (e) { return null; } }).filter(Boolean); } catch (e) { return []; } };
// (old: ticked off in a test that has since been started over. They stay in the file, and out of the lists and the counts)
const freshReps = () => readReps().filter((r) => !r.old);
const countReps = (l) => { l = l.filter((r) => !r.old); reports = l.filter((r) => !r.done).length; repN = l.length; repV = Math.max(repV + 1, nowMs()); };
countReps(readReps());
const saveReps = (l) => { l = l.slice(-2000); writeAtomic(F_REP, l.map((r) => JSON.stringify(r)).join('\n') + '\n'); countReps(l); streams.forEach((c) => { if (c.c) try { push(c); } catch (e) { /* the next change tells it */ } }); };
// keep refused.jsonl to its last 5,000 lines
setInterval(() => { try { const l = fs.readFileSync(F_REF, 'utf8').split('\n').filter(Boolean); if (l.length > 6000) fs.writeFileSync(F_REF, l.slice(-5000).join('\n') + '\n'); } catch (e) { /* none yet */ } }, 36e5).unref();

// ------------------------------------------------------------------ HTTP
function ipOf(req) {
  let ip = req.socket.remoteAddress || '';
  if (TRUST_PROXY) {
    const hv = IP_HEADER ? String(req.headers[IP_HEADER] || '').split(',')[0].trim() : '';
    const x = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (hv) ip = hv;
    else if (x.length) ip = x[Math.max(0, x.length - PROXY_HOPS)];
  }
  return ip.replace(/^::ffff:/i, '').slice(0, 64);
}
// what the limits count: the address, or for IPv6 its /64 (one home or phone has the whole /64 to pick addresses from)
function netOf(ip) {
  if (ip.indexOf(':') < 0) return ip;
  const h = ip.split('%')[0].split('::'), a = h[0] ? h[0].split(':') : [], b = h[1] ? h[1].split(':') : [];
  while (h.length > 1 && a.length + b.length < 8) a.push('0');
  return a.concat(b).slice(0, 4).map((x) => (parseInt(x, 16) || 0).toString(16)).join(':') + '::/64';
}
function cors(req, res) {
  const o = req.headers.origin;
  res.setHeader('Access-Control-Allow-Origin', ORIGIN === '*' ? '*' : (o && ORIGIN.split(',').indexOf(o) >= 0 ? o : ORIGIN.split(',')[0]));
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Max-Age', '600');
}
function send(res, code, obj, type) {
  // a device whose sign-in was ended is told why (a new password for its team, signed out elsewhere), not just "sign in"
  if (code === 401 && res.goneWhy && obj && !type) obj = Object.assign({}, obj, { err: 'Your sign-in on this device ended: ' + res.goneWhy });
  if (DRAFT && !type && obj && obj.err) obj = Object.assign({}, obj, { err: A.say(obj.err) });
  const body = type ? obj : JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': type || 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(body);
}
function body(req, max) {
  return new Promise((resolve, reject) => {
    let n = 0; const parts = [];
    let over = false;
    req.on('data', (d) => {
      if (over) return;   // the rest is read and thrown away, so the 413 answer reaches the browser
      n += d.length; if (n > max) { over = true; parts.length = 0; reject(Object.assign(new Error('Too big'), { code: 413 })); return; }
      parts.push(d);
    });
    req.on('end', () => { if (over) return; if (req.sid && !acc.sessions[req.sid]) { reject(Object.assign(new Error('Your sign-in ended: sign in again'), { code: 401 })); return; } try { const v = n ? JSON.parse(Buffer.concat(parts).toString('utf8')) : {}; resolve(v && typeof v === 'object' ? v : {}); } catch (e) { reject(Object.assign(new Error('Not JSON'), { code: 400 })); } });
    req.on('error', reject);
  });
}
function sessionOf(req) {
  const h = String(req.headers.authorization || ''), m = /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(h);
  if (!m) return null;
  const sid = sha(m[1]), s = acc.sessions[sid];
  if (!s) return null;
  if (nowMs() - s.used > SESSION_DAYS * 864e5) { delete acc.sessions[sid]; saveAcc(); return null; }
  if (s.t && !acc.teams[s.t]) return null;
  if (nowMs() - s.used > 6e4) { s.used = nowMs(); accDirty = true; }
  return Object.assign({ sid }, s);
}
setInterval(() => { if (accDirty) { accDirty = false; saveAcc(); } }, 30000).unref();
const WATCHERS = 150, WATCH_LIVE = 100;
function newSession(t, c, req, w) {
  const token = rand(32), sid = sha(token);
  acc.sessions[sid] = { t: t || null, c: !!c, at: nowMs(), used: nowMs(), ua: String(req.headers['user-agent'] || '').slice(0, 120) };
  if (w) {   // a view-only device (the commissioner's watch link): the least recently used go past the limit
    acc.sessions[sid].w = 1;
    const all = Object.keys(acc.sessions).filter((k) => acc.sessions[k].w).sort((a, b) => acc.sessions[a].used - acc.sessions[b].used);
    all.slice(0, Math.max(0, all.length - WATCHERS)).forEach((k) => { delete acc.sessions[k]; });
  }
  if (t) {   // the least recently used devices of a team sign out past the limit
    const mine = Object.keys(acc.sessions).filter((k) => acc.sessions[k].t === t).sort((a, b) => acc.sessions[a].used - acc.sessions[b].used);
    mine.slice(0, Math.max(0, mine.length - SESSIONS_PER_TEAM)).forEach((k) => { delete acc.sessions[k]; });
  }
  saveAcc();
  return token;
}
// sign-ins ended on purpose: why, and what to do now (for the 401 those devices get next; kept in memory for a week, 5,000 at
// most). After a new set-up or a new password the old one is refused, so "your team's password" sent people the wrong way
const gone = new Map(), NEWPW = 'Sign in again with the new password the commissioner sends you';
function ended(sid, why, next) { gone.set(sid, { why: why + '. ' + (next || 'Sign in again with your team\'s password'), at: nowMs() }); if (gone.size > 5000) gone.delete(gone.keys().next().value); }
function goneWhy(req) {
  const m = /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(String(req.headers.authorization || '')), g = m && gone.get(sha(m[1]));
  return g && nowMs() - g.at < 7 * 864e5 && !acc.sessions[sha(m[1])] ? g.why : null;
}
// (a team whose last device this was: when it left, so a test's computer, which plays the team from then on, is told from its manager)
function dropSessions(pred, why, next) {
  let n = 0; const out = {};
  Object.keys(acc.sessions).forEach((k) => { const x = acc.sessions[k]; if (pred(x, k)) { if (x.t) out[x.t] = 1; delete acc.sessions[k]; n++; if (why) ended(k, why, next); } });
  Object.keys(acc.sessions).forEach((k) => { delete out[acc.sessions[k].t]; });
  if (S && S.settings.test) Object.keys(out).forEach((t) => { (acc.left = acc.left || {})[t] = nowMs(); });
  streams.forEach((c) => { if (!acc.sessions[c.sid]) { try { c.res.end(); } catch (e) { /* gone */ } streams.delete(c); } });
  return n;
}
const moveKey = (sess, mid) => sha(sess.sid + ':' + mid.slice(0, 64)).slice(0, 24);
const F_LATE = F('late.jsonl');   // the moves crossed out (POST /api/moved): still refused after a restart
// (as many as `moved` holds: with the last 500 only, one crossed out before 500 others counted after a restart. The file itself is
// cut to those at a start once it has twice as many. A last line cut off part way is ended, or the next one was glued onto it and lost)
try {
  const txt = fs.readFileSync(F_LATE, 'utf8'), all = txt.split('\n').filter(Boolean), l = all.slice(-MOVED);
  l.forEach((x) => { try { const m = JSON.parse(x); if (!moved.has(m.k)) moved.set(m.k, { ok: false, late: 1, err: LATE }); } catch (e) { /* cut off part way */ } });
  if (all.length > 2 * MOVED && !waits()) writeAtomic(F_LATE, l.join('\n') + '\n'); else if (txt && !txt.endsWith('\n')) fs.appendFileSync(F_LATE, '\n');
} catch (e) { /* none yet, or a disk that can't be written */ }
function remember(k, r) { moved.set(k, r); if (moved.size > MOVED) moved.delete(moved.keys().next().value); }
let lastSetup = null;   // the last setup's answer, for a resend of the same request (POST /api/setup)
// the auction's dates still ahead as a calendar file: when it opens, and when the teams' contract calls close. (The site links to
// it: a phone offers "Add to calendar" for a file that comes from an address, not for one a page made itself)
function datesIcs() {
  const s = S && S.status === 'setup' ? S.settings : null, now = nowMs(), L = [];
  if (!s) return '';
  const t = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, ''), e = (x) => String(x).replace(/[\\;,]/g, '\\$&').replace(/\s*\n\s*/g, ' ');
  const room = SITE_URL ? SITE_URL + '#/auction-' : '';
  const ev = (k, at, mins, what, more, page, alarms) => {
    if (!(at > now)) return;
    L.push('BEGIN:VEVENT', 'UID:dp-auction-' + String(S.id || 'a').replace(/[^\w-]/g, '') + '-' + k + '@dynastypuck', 'DTSTAMP:' + t(now), 'SEQUENCE:' + S.v, 'DTSTART:' + t(at), 'DTEND:' + t(at + mins * 6e4),
      'SUMMARY:' + e(what), 'DESCRIPTION:' + e(more + (room ? ' ' + room + page : '')));
    if (room) L.push('URL:' + room + page);
    alarms.forEach((a) => L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + e(what), 'TRIGGER:-' + a, 'END:VALARM'));
    L.push('END:VEVENT');
  };
  if (s.callsWho !== 'cm' && (S.calls || []).length) ev('calls', A.callsEnd(s), 15, s.name + ': contract calls close', 'Last chance to keep a player or let him go.', 'calls', ['P1D', 'PT1H']);
  ev('open', s.startAt, 60, s.name + ' opens', 'Sign in with your team\'s password.', 'room', ['P1D', 'PT1H']);
  if (!L.length) return '';
  // lines longer than 75 bytes go on on the next one, after a space (RFC 5545), never in the middle of a character
  const fold = (x) => { let o = '', n = 0; for (const c of x) { const b = Buffer.byteLength(c); if (n + b > 74) { o += '\r\n '; n = 1; } o += c; n += b; } return o; };
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dynasty Puck HQ//Auction room//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'].concat(L, 'END:VCALENDAR').map(fold).join('\r\n') + '\r\n';
}
const teamsPublic = () => (S ? S.teams.map((x) => ({ t: x.t, name: x.name, abbr: x.abbr, color: x.color })) : []);

// who got a new password or a link, in the history every team can read: the change stands even if the disk can't take the note
function keysNote(text) {
  if (!S) return;
  try {
    durably(() => { tickNow(); const r = { at: nowMs(), by: { c: 1 }, a: { type: 'chat', note: 1, text } }; if (A.apply(S, r).ok) record(r); });
    commit();
  } catch (e) { if (!e.disk) throw e; }
}

// whose alerts a sign-in means: its team's, or in a draft the commissioner's own ('*', alerts.js): asked for with cm, or signed in without a team
const whose = (sess, cm) => (!DRAFT || !sess || !(cm || (sess.c && !sess.t)) ? sess : Object.assign({}, sess, { t: sess.c ? '*' : null, own: sess.t }));
const routes = {
  'GET /api/hello': (req, res) => send(res, 200, { ok: true, server: DRAFT ? 'dynasty-puck-draft' : 'dynasty-puck-auction', version: VERSION, now: nowMs(), setup: !!S, name: S ? S.settings.name : '', status: S ? S.status : 'none', startAt: S && S.status === 'setup' ? S.settings.startAt || 0 : 0, teams: teamsPublic(), v: S ? S.v : 0, commish: !!acc.commish, test: !!(S && S.settings.test), room: (S && acc.room) || '', same: DRAFT && S && acc.same ? 1 : undefined, from: PW_FROM && otherKeys() ? 1 : undefined }),
  'GET /api/dates.ics': (req, res) => {
    const x = datesIcs(); if (!x) return send(res, 404, { ok: false, err: 'No date is set' });
    res.setHeader('Content-Disposition', 'inline; filename="auction.ics"'); send(res, 200, x, 'text/calendar; charset=utf-8');
  },
  'GET /api/status': (req, res) => send(res, 200, { ok: true, version: VERSION, now: nowMs(), up: Math.round(process.uptime()), ip: ipOf(req), status: S ? S.status : 'none', paused: !!(S && S.paused), away: out && out.why ? out.since : undefined, v: S ? S.v : 0, lots: S ? S.lots.length : 0, sold: S ? S.done.filter((d) => !d.ret).length : 0, streams: streams.size, rooms: roomsOpen(), lastBackup: lastBackupAt ? new Date(lastBackupAt).toISOString() : null, alerts: { web: AL.status().web, mail: AL.status().mail } }),
  'POST /api/setup': async (req, res, sess, ip) => {
    if (limited('setup:' + ip, 10, 9e5)) return send(res, 429, { ok: false, err: 'Too many tries: wait 15 minutes' });
    const b = await body(req, 4e6);
    // the same setup sent again (the browser lost the answer to a network change): the same answer, passwords included,
    // to whoever holds the same setup key and the same one-off request id, for 10 minutes
    const mid = typeof b.mid === 'string' && b.mid.length >= 16 ? b.mid.slice(0, 64) : null;
    if (mid && lastSetup && lastSetup.mid === mid && lastSetup.key === sha(b.key) && nowMs() - lastSetup.at < 6e5) return send(res, 200, lastSetup.resp);
    if (!setupOk(b.key)) return send(res, 403, { ok: false, err: 'That isn\'t the setup key (the server prints it when it starts with no auction, or with --new-setup-key)' });
    if (S && !(sess && sess.c) ) return send(res, 403, { ok: false, err: 'An auction is already set up: sign in as the commissioner to start over' });
    if (S && b.confirm !== 'START OVER') return send(res, 409, { ok: false, err: 'Type START OVER to replace the auction that is set up (it is kept in the backups)' });
    let N;
    try { N = A.create(b.setup, nowMs()); } catch (e) { return send(res, 400, { ok: false, err: e.message }); }
    if (S) backup('before-start-over');
    // (the draft room, asked for it: the passwords the teams have in the auction. A team without one there gets a new one)
    const old = DRAFT && b.signIn === 'same' ? otherKeys() : null, kept = old ? N.teams.filter((x) => Object.prototype.hasOwnProperty.call(old.teams, x.t)).map((x) => x.t) : [];
    if (DRAFT && b.signIn === 'same' && !kept.length) return send(res, 409, { ok: false, err: 'No team of this draft has a password in the auction\'s folder: make new ones' });
    const pws = {}, teams = {};
    N.teams.forEach((x) => { if (kept.includes(x.t)) { teams[x.t] = old.teams[x.t]; return; } pws[x.t] = newPassword(); teams[x.t] = setPw(pws[x.t]); });
    const cSame = !!(old && old.commish && !b.commishPassword);
    const cpw = cSame ? '' : typeof b.commishPassword === 'string' && norm(b.commishPassword).length >= 8 ? norm(b.commishPassword) : newPassword() + '-' + newPassword();
    N.v = Math.max(N.v, (S && S.v) || 0) + 1;
    switchTo(N, '');
    Object.keys(acc.sessions).forEach((k) => { const x = acc.sessions[k]; ended(k, 'the auction was set up again from the start', x.w ? 'Ask the commissioner for the new view-only link' : x.c ? 'Sign in again with the new commissioner password' : NEWPW); });
    acc.room = rand(9);   // this setup's public name: a page tells by it that a test night at a new address is the one it was in
    acc.teams = teams; acc.commish = cSame ? old.commish : setPw(cpw); if (kept.length) acc.same = 1; else delete acc.same; acc.sessions = {}; delete acc.watch; delete acc.held; delete acc.left; delete acc.runs;
    // the setup key is only kept as a hash from now on (for starting over)
    if (acc.setupKey) { acc.setupHash = sha(acc.setupKey); acc.setupKey = null; }
    if (N.settings.test) { try { writeAtomic(F_SETUP, JSON.stringify(b.setup)); } catch (e) { console.error('setup.json not saved (' + (e.code || e.message) + ')'); } } else fs.rmSync(F_SETUP, { force: true });   // (a test can be started over)
    try { if (fs.existsSync(F_REP)) fs.renameSync(F_REP, F('reports-' + stamp() + '.jsonl')); countReps([]); } catch (e) { console.error('old reports not put aside:', e.message); }   // problems reported in the one before
    saveAcc(); try { backup('setup'); } catch (e) { console.error('backup:', e.message); } AL.newAuction();   // a new auction starts with no alerts set: every team turns its own on
    streams.forEach((c) => { try { c.res.end(); } catch (e) { /* gone */ } }); streams.clear();
    const token = newSession(null, true, req), resp = { ok: true, passwords: pws, commishPassword: cpw || undefined, kept: old ? kept : undefined, token, me: { t: null, c: true }, test: !!S.settings.test, room: acc.room };
    lastSetup = mid ? { mid, key: sha(b.key), at: nowMs(), resp } : null;
    send(res, 200, resp);
  },
  'POST /api/login': async (req, res, sess, ip) => {
    const b = await body(req, 4096);
    if (!S) return send(res, 409, { ok: false, err: 'No auction is set up on this server yet' });
    const team = typeof b.team === 'string' ? b.team : '', isC = team === '*commish*';
    if (!isC && !Object.prototype.hasOwnProperty.call(acc.teams, team)) return send(res, 400, { ok: false, err: 'Pick your team' });
    if (limited('login:' + ip, 60, 60000)) return send(res, 429, { ok: false, err: 'Too many sign-ins from here: wait a minute' });   // each one is slow to check, for every room
    const kT = 'pw:' + ip + ':' + team, kIp = 'pwip:' + ip;
    if (peek(kT, 8, 9e5) || peek(kIp, 40, 9e5)) return send(res, 429, { ok: false, err: 'Too many wrong passwords from here: wait 15 minutes, or ask the commissioner for a new one' });
    const good = isC ? pwOk(acc.commish, b.password) : pwOk(acc.teams[team], b.password);
    if (!good) { limited(kT, 8, 9e5); limited(kIp, 40, 9e5); return send(res, 403, { ok: false, err: 'Wrong password for ' + (isC ? 'the commissioner' : A.name(S, team)) }); }
    const wasBot = !isC && botTeams().indexOf(team) >= 0;
    const token = newSession(isC ? null : team, isC, req);
    let bot;   // for the page: which bids of this team are the computer's (after `since`, up to `to`)
    // a test: the computer played this team until now. Its private maxes go (not the ones the manager set before signing out);
    // the players it leads or won stay
    if (wasBot) {
      const left = (acc.left || {})[team] || 0, mine = (at) => left && at <= left;
      Object.keys(S.maxes[team] || {}).filter((pid) => !mine(S.maxes[team][pid].at) && !S.maxes[team][pid].c).forEach((pid) => { act({ t: team, c: 0 }, { type: 'max', pid, amt: 0, auto: 1 }, ip); });
      // the computer spent their nominations: someone who just signed in can put a player up, not hear "none left"
      // (one they used themselves before signing out stays used)
      const spent = !left || S.lots.concat(S.done).some((x) => x.nomBy === team && x.at > left);
      if (spent && S.status === 'live' && S.settings.nomMode === 'tokens' && S.settings.nomPerTeam > 0 && !S.tok[team]) act({ t: null, c: 1 }, { type: 'cm.team', team, tok: 1 }, 'computer');
      bot = { since: left, to: nowMs() };
      broadcast();
    }
    send(res, 200, { ok: true, token, me: { t: isC ? null : team, c: isC }, bot, test: !!S.settings.test, room: acc.room || '' });
  },
  'POST /api/elevate': async (req, res, sess, ip) => {
    if (!sess) return send(res, 401, { ok: false, err: 'Sign in first' });
    const b = await body(req, 4096), k = 'cpw:' + ip;
    if (peek(k, 8, 9e5)) return send(res, 429, { ok: false, err: 'Too many wrong passwords: wait 15 minutes' });
    if (!pwOk(acc.commish, b.password)) { limited(k, 8, 9e5); return send(res, 403, { ok: false, err: 'Wrong commissioner password' }); }
    acc.sessions[sess.sid].c = true; delete acc.sessions[sess.sid].w; const first = sess.t && !(acc.runs || {})[sess.t]; if (first) (acc.runs = acc.runs || {})[sess.t] = 1; saveAcc();
    // that device's open pages: their streams were still told "not the commissioner", and in the draft room the buttons went away again with the next news
    streams.forEach((x) => { if (x.sid !== sess.sid) return; x.c = true; x.w = 0; if (!first) try { push(x); } catch (e) { try { x.res.end(); } catch (e2) { /* gone */ } streams.delete(x); } });
    if (first) broadcast(sess.t);
    send(res, 200, { ok: true, me: { t: sess.t, c: true } });
  },
  // the commissioner's view-only link: anyone who has it sees what every team sees (the players up, the bids, the prices, the
  // chat), and can't bid, nominate or write. Only the key's hash is kept, so a new link ends the old one
  'POST /api/watch-link': async (req, res, sess) => {
    if (!sess || !sess.c) return send(res, 403, { ok: false, err: 'Commissioner only' });
    const b = await body(req, 1024), key = b.off ? '' : rand(18);
    const had = !!acc.watch;
    if (b.off) delete acc.watch; else acc.watch = { h: sha(key), at: nowMs() };
    const n = dropSessions((s) => s.w, 'the commissioner turned that view-only link off', 'Ask the commissioner for the new one');
    saveAcc(); if (key || n || had) keysNote(key ? 'The commissioner made a view-only link' + (had ? '; the one before it stopped working' : '') + '.' : 'The commissioner turned the view-only link off.');
    send(res, 200, { ok: true, key: key || undefined, at: acc.watch ? acc.watch.at : 0, signedOut: n });
  },
  'POST /api/watch': async (req, res, sess, ip) => {
    const b = await body(req, 1024), k = 'watch:' + ip;
    if (!S) return send(res, 409, { ok: false, err: 'No auction is set up on this server yet' });
    if (peek(k, 20, 9e5)) return send(res, 429, { ok: false, err: 'Too many tries: wait 15 minutes' });
    if (!acc.watch || typeof b.key !== 'string' || !crypto.timingSafeEqual(Buffer.from(sha(b.key)), Buffer.from(acc.watch.h))) { limited(k, 20, 9e5); return send(res, 403, { ok: false, err: 'That view-only link has been turned off. Ask the commissioner for the new one' }); }
    if (limited('watchnew:' + ip, 30, 36e5)) return send(res, 429, { ok: false, err: 'Too many tries: wait an hour' });
    send(res, 200, { ok: true, token: newSession(null, false, req, true), me: { t: null, c: false } });
  },
  'POST /api/logout': async (req, res, sess) => {
    if (!sess) return send(res, 200, { ok: true });
    const b = await body(req, 1024);
    const all = !!(b.all && sess.t);
    const n = all ? dropSessions((s) => s.t === sess.t, 'your team signed out of every device') : dropSessions((s, k) => k === sess.sid);
    saveAcc();   // (at once: a restart reads the file, and a phone that was signed out would be in again)
    // every device out: the email alerts go too (a lost phone may have set them up)
    send(res, 200, { ok: true, signedOut: n, mailOff: all ? AL.forget(sess.t) : false });
  },
  'POST /api/password': async (req, res, sess, ip) => {
    if (!sess || !sess.t) return send(res, 401, { ok: false, err: 'Sign in as your team first' });
    const b = await body(req, 4096), k = 'pwc:' + ip + ':' + sess.t;
    if (peek(k, 8, 9e5)) return send(res, 429, { ok: false, err: 'Too many wrong passwords: wait 15 minutes' });
    if (!pwOk(acc.teams[sess.t], b.old)) { limited(k, 8, 9e5); return send(res, 403, { ok: false, err: 'Your current password is wrong' }); }
    const nw = norm(b.password);
    if (nw.length < 6 || nw.length > 100) return send(res, 400, { ok: false, err: 'A password is 6 to 100 characters' });
    acc.teams[sess.t] = setPw(nw);
    const n = b.others ? dropSessions((s, kk) => s.t === sess.t && kk !== sess.sid, 'your team\'s password was changed on another device', 'Sign in again with the new one') : 0;
    saveAcc();
    send(res, 200, { ok: true, signedOut: n, mailOff: b.others ? AL.forget(sess.t) : false });
  },
  'GET /api/me': (req, res, sess) => {
    if (!sess) return send(res, 401, { ok: false, err: 'Not signed in' });
    send(res, 200, { ok: true, me: { t: sess.t, c: sess.c }, name: sess.t ? A.name(S, sess.t) : sess.w ? 'Watching (view only)' : 'Commissioner', devices: sess.t ? Object.keys(acc.sessions).filter((k) => acc.sessions[k].t === sess.t).length : undefined });
  },
  'GET /api/state': (req, res, sess) => {
    if (!sess) return send(res, 401, { ok: false, err: 'Not signed in' });
    try { if (durably(tickNow)) commit(); } catch (e) { if (!e.disk) throw e; }   // (the view says when the disk is failing)
    send(res, 200, { ok: true, view: viewFor(sess.t, sess.c), left: {} });   // (always all of it)
  },
  // a room without a live stream asks every few seconds: anything new since version v? One line when nothing is
  'POST /api/since': async (req, res, sess) => {
    if (!sess) return send(res, 401, { ok: false, err: 'Not signed in' });
    asked.set(sess.sid, nowMs()); const b = await body(req, 2048);
    if (b.tag === tagFor(sess.t, sess.c)) return send(res, 200, { ok: true, same: 1, now: nowMs() });
    const seq = typeof b.seq === 'number' ? Math.max(0, Math.min(S.seq, b.seq)) : 0, log = A.logAfter(S, seq, 500);
    send(res, 200, { ok: true, ...newsFor(sess, b.have), log, more: (log.length ? log[log.length - 1].s : seq) < S.seq });
  },
  'GET /api/pool': (req, res, sess) => { if (!sess) return send(res, 401, { ok: false, err: 'Not signed in' }); send(res, 200, { ok: true, pv: A.pvOf(S), pool: A.poolFor(S) }); },
  'GET /api/log': (req, res, sess, ip, q) => {
    if (!sess) return send(res, 401, { ok: false, err: 'Not signed in' });
    const after = Math.max(0, +q.get('after') || 0), log = A.logAfter(S, after, 5000);
    send(res, 200, { ok: true, log, seq: S.seq, more: log.length ? log[log.length - 1].s < S.seq : false });
  },
  'POST /api/act': async (req, res, sess, ip) => {
    if (!sess) return send(res, 401, { ok: false, err: 'Your sign-in ended: sign in again' });
    if (sess.w) return send(res, 403, { ok: false, err: 'This is a view-only link: sign in as your team to take part' });
    if (limited('act:' + sess.sid, 60, 10000) || (sess.t && limited('actT:' + sess.t, 150, 10000))) return send(res, 429, { ok: false, err: 'Slow down: too many moves in a few seconds' });   // a runaway script, not a person
    const b = await body(req, sess.c ? 512000 : 20000), a = b && b.a;   // every move is kept for good: a team's are short (a full queue is about 5 KB)
    if (!a || typeof a !== 'object' || typeof a.type !== 'string') return send(res, 400, { ok: false, err: 'No move' });
    delete a.auto; delete a.back;   // "the server paused it" is the server's to say
    if (DRAFT && (a.type === 'offer' || a.type === 'offer.counter') && limited('offer:' + sess.t, 12, 60000)) return send(res, 429, { ok: false, err: 'That\'s a lot of offers: wait a minute' });   // (each one can go to a phone)
    if (a.type === 'chat' && limited('chat:' + (sess.t || 'cm'), 15, 60000)) return send(res, 429, { ok: false, err: 'That\'s a lot of messages: wait a minute' });
    // a move sent again with the same id (the answer was lost, so the browser tried again): the first answer, not a second move
    const mid = typeof b.mid === 'string' && b.mid.length >= 8 ? moveKey(sess, b.mid) : null;
    let r = mid && moved.get(mid);
    if (!r) {
      const x = act(sess, a, ip, mid); r = { ok: x.ok, err: x.err, disk: x.disk, at: nowMs(), l: x.ok ? stretch(S) : undefined };
      // (a move the disk refused didn't count: the same move sent again later is tried again)
      if (mid && !x.disk) remember(mid, r);
    }
    send(res, r.ok ? 200 : r.disk ? 503 : 409, { ok: r.ok, err: r.err, v: S.v, ...newsFor(sess, b.have) });
  },
  // "Report a problem" in the room: what the manager wrote, with the page, the time and what the room was showing
  'POST /api/report': async (req, res, sess) => {
    if (!sess) return send(res, 401, { ok: false, err: 'Your sign-in ended: sign in again' });
    if (sess.w) return send(res, 403, { ok: false, err: 'This is a view-only link: sign in as your team to send a report' });
    if (limited('rep:' + (sess.t || 'cm'), 10, 6e5)) return send(res, 429, { ok: false, err: 'That\'s a lot of reports: wait ten minutes' });
    const b = await body(req, 16384), cut = (x, n) => (typeof x === 'string' ? x.trim().slice(0, n) : '');
    const text = cut(b.text, 2000); if (!text) return send(res, 400, { ok: false, err: 'Write what went wrong first' });
    const l = readReps(), r = { at: Math.max(nowMs(), l.length ? l[l.length - 1].at + 1 : 0), t: sess.t || null, c: sess.c ? 1 : 0, text, page: cut(b.page, 80), live: cut(b.live, 20), err: cut(b.err, 200), size: cut(b.size, 20), ua: String(req.headers['user-agent'] || '').slice(0, 160), v: S.v };
    try { saveReps(l.concat(r)); } catch (e) { return send(res, 503, { ok: false, err: 'The server couldn\'t save that: tell the commissioner another way' }); }
    send(res, 200, { ok: true });
  },
  // the commissioner ticks a report off, or takes the tick back (at: when it came, its name in the file). It stays in the file
  'POST /api/report-done': async (req, res, sess) => {
    if (!sess || !sess.c) return send(res, 403, { ok: false, err: 'Commissioner only' });
    const b = await body(req, 1024), l = readReps(), r = l.find((x) => x.at === b.at);
    if (!r) return send(res, 404, { ok: false, err: 'That report isn\'t there any more: reload the page' });
    if (!r.done !== !b.done) {
      if (b.done) r.done = nowMs(); else { delete r.done; delete r.old; }
      try { saveReps(l); } catch (e) { return send(res, 503, { ok: false, err: 'The server couldn\'t save that: try again' }); }
    }
    send(res, 200, { ok: true });
  },
  // a team's own reports, for the box it writes them in: what it wrote, and whether the commissioner has ticked it off
  'GET /api/my-reports': (req, res, sess) => {
    if (!sess) return send(res, 401, { ok: false, err: 'Your sign-in ended: sign in again' });
    if (sess.w) return send(res, 403, { ok: false, err: 'This is a view-only link' });
    send(res, 200, { ok: true, reports: freshReps().filter((r) => r.t === (sess.t || null)).slice(-10).reverse().map((r) => ({ at: r.at, text: r.text, done: !!r.done })) });
  },
  // a move that got no answer: did it count? One that never came is crossed out, so it can't arrive late and count after all
  'POST /api/moved': async (req, res, sess) => {
    if (!sess) return send(res, 401, { ok: false, err: 'Not signed in' });
    if (sess.w) return send(res, 403, { ok: false, err: 'This is a view-only link' });   // (it made none, and each question is kept on the disk)
    if (limited('moved:' + sess.sid, 60, 60000)) return send(res, 429, { ok: false, err: 'Too many questions: wait a minute' });   // (each unknown one is remembered)
    const b = await body(req, 1024); if (typeof b.mid !== 'string' || b.mid.length < 8) return send(res, 400, { ok: false, err: 'No move' });
    const k = moveKey(sess, b.mid), r = moved.get(k);
    if (!r) { remember(k, { ok: false, late: 1, err: LATE }); try { fs.appendFileSync(F_LATE, JSON.stringify({ k, at: nowMs() }) + '\n', { mode: 0o600 }); } catch (e) { /* remembered until the next restart */ } }
    send(res, 200, { ok: true, known: !!r && !r.late, done: !!r && r.ok, err: r ? r.err : undefined });
  },
  // alerts with the room closed: this team's devices, email and choices (alerts.js); in a draft the commissioner's own too
  'GET /api/alerts': (req, res, sess, ip, q) => {
    sess = whose(sess, q.get('cm')); if (!sess || !sess.t) return send(res, sess ? 403 : 401, { ok: false, err: 'Sign in as your team to set up alerts' });
    send(res, 200, AL.view(sess));
  },
  'POST /api/alerts': async (req, res, sess) => {
    if (!sess || !(sess.t || (DRAFT && sess.c))) return send(res, sess ? 403 : 401, { ok: false, err: 'Sign in as your team to set up alerts' });
    if (limited('alerts:' + sess.sid, 30, 60000)) return send(res, 429, { ok: false, err: 'Too many changes: wait a minute' });
    const b = await body(req, 8192); sess = whose(sess, b && b.cm); if (!sess.t) return send(res, 403, { ok: false, err: 'Sign in as your team to set up alerts' });
    const n = AL.wantN(sess.t), r = await AL.post(sess, b && typeof b === 'object' ? b : {});
    send(res, r.code, r.body);
    if (S && AL.wantN(sess.t) !== n) broadcast(sess.t);   // (the ★ list, on the team's other devices)
  },
  'POST /api/ticket': (req, res, sess) => {
    if (!sess) return send(res, 401, { ok: false, err: 'Not signed in' });
    const tk = rand(24); tickets.set(tk, { sid: sess.sid, exp: nowMs() + 60000 });
    tickets.forEach((v, k) => { if (v.exp < nowMs()) tickets.delete(k); });
    send(res, 200, { ok: true, ticket: tk });
  },
  'GET /api/events': (req, res, sess, ip, q) => {
    const tk = tickets.get(String(q.get('ticket') || ''));
    if (tk) tickets.delete(String(q.get('ticket')));
    const s = tk && tk.exp >= nowMs() && acc.sessions[tk.sid];
    if (!s || !S) return send(res, 401, { ok: false, err: 'Not signed in' });
    const mine = Array.from(streams).filter((c) => c.sid === tk.sid);
    if (mine.length >= 6) { try { mine[0].res.end(); } catch (e) { /* gone */ } streams.delete(mine[0]); }
    if (s.w && Array.from(streams).filter((c) => c.w).length >= WATCH_LIVE) return send(res, 503, { ok: false, err: 'Too many people are watching' });
    if (streams.size >= 400) return send(res, 503, { ok: false, err: 'Too many open rooms' });
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 3000\n\n');
    const c = { res, t: s.t, c: s.c, w: s.w ? 1 : 0, sid: tk.sid, seq: Math.max(0, Math.min(S.seq, +q.get('seq') || 0)), have: A.haveOf(q.get('have')) };
    streams.add(c);
    req.on('close', () => streams.delete(c));
    push(c);
  },
  'GET /api/results.csv': (req, res, sess) => { if (!sess) return send(res, 401, { ok: false, err: 'Not signed in' }); send(res, 200, sheetCsv(A.resultsCsv(S)), 'text/csv; charset=utf-8'); },
  'GET /api/history.csv': (req, res, sess) => { if (!sess) return send(res, 401, { ok: false, err: 'Not signed in' }); send(res, 200, sheetCsv(A.historyCsv(S)), 'text/csv; charset=utf-8'); },
  // ---------------------------------------------------------------- the commissioner
  'GET /api/devices': (req, res, sess) => {
    if (!sess || !sess.c) return send(res, 403, { ok: false, err: 'Commissioner only' });
    const out = Object.keys(acc.sessions).map((k) => { const s = acc.sessions[k]; return { t: s.t, c: s.c, w: s.w ? 1 : undefined, at: s.at, used: s.used, ua: s.ua, live: openRoom(k), me: k === sess.sid }; });
    send(res, 200, { ok: true, alerts: AL.status(), watch: acc.watch ? acc.watch.at : 0, devices: out, pwChanged: Object.keys(acc.teams).reduce((o, t) => { o[t] = acc.teams[t].at; return o; }, {}) });
  },
  'POST /api/team-password': async (req, res, sess) => {
    if (!sess || !sess.c) return send(res, 403, { ok: false, err: 'Commissioner only' });
    const b = await body(req, 4096), t = typeof b.team === 'string' ? b.team : '';
    if (!Object.prototype.hasOwnProperty.call(acc.teams, t)) return send(res, 400, { ok: false, err: 'No such team' });
    const pw = newPassword(); acc.teams[t] = setPw(pw);
    const n = dropSessions((s) => s.t === t && !s.c, 'the commissioner made a new password for your team', NEWPW);
    if (n) { acc.held = Object.fromEntries(Object.entries(acc.held || {}).filter((x) => x[1] > nowMs())); acc.held[t] = nowMs() + HOLD; }   // (saved below)
    AL.forget(t);   // whoever had the old password may have pointed the team's email alerts somewhere
    // the new password works at once, even from a device that was locked out after wrong guesses at the old one
    Array.from(hits.keys()).forEach((k) => { if (/^pw:/.test(k) && k.slice(k.lastIndexOf(':') + 1) === t) hits.delete(k); });
    saveAcc();
    keysNote('The commissioner gave ' + A.name(S, t) + ' a new password' + (n ? ' (its ' + n + ' signed-in device' + (n === 1 ? '' : 's') + ' signed out)' : '') + '.');
    send(res, 200, { ok: true, team: t, password: pw, signedOut: n });
  },
  'POST /api/commish-password': async (req, res, sess, ip) => {
    if (!sess || !sess.c) return send(res, 403, { ok: false, err: 'Commissioner only' });
    const b = await body(req, 4096), k = 'cpwc:' + ip;
    if (peek(k, 8, 9e5)) return send(res, 429, { ok: false, err: 'Too many wrong passwords: wait 15 minutes' });
    if (!pwOk(acc.commish, b.old)) { limited(k, 8, 9e5); return send(res, 403, { ok: false, err: 'The current commissioner password is wrong' }); }
    const nw = norm(b.password); if (nw.length < 8 || nw.length > 100) return send(res, 400, { ok: false, err: 'The commissioner password is 8 to 100 characters' });
    acc.commish = setPw(nw); acc.runs = sess.t ? { [sess.t]: 1 } : {};
    const n = dropSessions((s, k2) => s.c && k2 !== sess.sid, 'the commissioner password was changed', 'Sign in again with the new one');   // other commissioner sign-ins end
    saveAcc(); keysNote('The commissioner password was changed' + (n ? ' (' + n + ' other device' + (n === 1 ? '' : 's') + ' signed out)' : '') + '.');
    send(res, 200, { ok: true, signedOut: n, mailOff: AL.forget('*') || undefined });   // (whoever had the old one may have set it)
  },
  // a test auction started over: the setup as it was, with the settings as they are now; the teams keep their passwords and sign-ins
  'POST /api/test-reset': async (req, res, sess) => {
    if (!sess || !sess.c) return send(res, 403, { ok: false, err: 'Commissioner only' });
    if (!S.settings.test) return send(res, 409, { ok: false, err: 'This is the real auction, not a test: it can\'t be started over with one tap' });
    const setup = readJson(F_SETUP, null);
    if (!setup || setup.id !== S.id || !Array.isArray(setup.teams) || setup.teams.map((x) => x.t).join() !== S.teams.map((x) => x.t).join()) return send(res, 409, { ok: false, err: 'The setup of this test wasn\'t kept: set it up again from the setup page' });
    const at = nowMs(), set = JSON.parse(JSON.stringify(S.settings));
    if (set.startAt && set.startAt <= at) set.startAt = 0;
    if (set.callsBy && set.callsBy <= at) set.callsBy = 0;
    // the time for the last players as it is now: moved or taken back since the setup, or gone by
    const la = S.lastAt && !A.lastAtErr({ status: 'setup', settings: set }, S.lastAt.at, at) ? { at: S.lastAt.at, end: S.lastAt.end } : undefined;
    let N; try { N = A.create(Object.assign({}, setup, { settings: set, lastAt: la }), at); } catch (e) { return send(res, 400, { ok: false, err: e.message }); }
    backup('before-test-reset');
    N.created = Math.max(at, S.created + 1); N.v = Math.max(N.v, S.v) + 1;
    switchTo(N, ''); AL.reset();
    // the problems ticked off belong to the round that's over; one nobody has looked at yet stays on the list
    try { const l = readReps(); if (l.some((r) => r.done && !r.old)) { l.forEach((r) => { if (r.done) r.old = 1; }); saveReps(l); } } catch (e) { console.error('reports of the round before not put aside:', e.message); }
    broadcast();
    send(res, 200, { ok: true, v: S.v });
  },
  'GET /api/reports': (req, res, sess) => {
    if (!sess || !sess.c) return send(res, 403, { ok: false, err: 'Commissioner only' });
    send(res, 200, { ok: true, reports: freshReps().slice(-500).reverse() });
  },
  // the moves the rules refused, newest first, for "I bid in time": who, when by the server's clock, what, and the answer
  // (bids and nominations only: that a team tried to set a max is its own business)
  'GET /api/refused': (req, res, sess) => {
    if (!sess || !sess.c) return send(res, 403, { ok: false, err: 'Commissioner only' });
    let l = []; try { l = fs.readFileSync(F_REF, 'utf8').split('\n').filter(Boolean); } catch (e) { /* none yet */ }
    const out = [];
    if (DRAFT) {   // (the draft's: picks, skips and what the commissioner tried. A queue is its team's own business)
      for (let i = l.length - 1; i >= 0 && out.length < 200; i--) {
        let x; try { x = JSON.parse(l[i]); } catch (e) { continue; } const a = x.a || {}, t = x.by && x.by.t; if (x.at < S.created || !/^(pick|skip|undo|cm\.\w+)$/.test(a.type)) continue;
        out.push({ at: x.at, t: t && !/^cm\./.test(a.type) ? t : null, type: a.type, i: Number.isInteger(a.i) ? a.i : undefined, name: String(a.pid ? (S.pool[a.pid] || {}).n || '' : a.name || '').slice(0, 60) || undefined, err: String(x.err || '').slice(0, 300) });
      }
      return send(res, 200, { ok: true, refused: out });
    }
    for (let i = l.length - 1; i >= 0 && out.length < 200; i--) {
      let x; try { x = JSON.parse(l[i]); } catch (e) { continue; }
      // (the commissioner's bids and nominations for a team are in it too, marked: a.team is whose they were)
      const a = x.a || {}, cm = /^cm\.(bid|nominate)$/.test(a.type), t = cm ? a.team : x.by && x.by.t; if (!t || !(cm || /^(bid|nominate)$/.test(a.type)) || !S || x.at < S.created || !S.teams.some((y) => y.t === t)) continue;
      const lot = a.lot && (S.lots.concat(S.done).find((y) => y.id === a.lot) || null);
      out.push({ at: x.at, t, type: a.type.replace('cm.', ''), cm: cm ? 1 : undefined, pid: String(a.pid || (lot && lot.pid) || '').slice(0, 40), amt: typeof a.amt === 'number' ? a.amt : undefined, err: String(x.err || '').slice(0, 300) });
    }
    send(res, 200, { ok: true, refused: out });
  },
  'GET /api/backups': (req, res, sess) => {
    if (!sess || !sess.c) return send(res, 403, { ok: false, err: 'Commissioner only' });
    // (not the ones made for a team's own max bids or queue, nor the count of every move saved, nor a file's size: each would say somebody acted. records: the history's lines)
    const all = backupsByTime().filter((x) => !/-own\.json$/.test(x)).reverse().slice(0, 100).map((x) => ({ file: x, at: fs.statSync(path.join(DIR, 'backups', x)).mtimeMs, test: ofTest(x) ? 1 : 0 }));
    send(res, 200, { ok: true, backups: all, records: S ? S.seq : 0 });
  },
  // the commissioner reminds teams with a nomination they haven't used (only in an auction set to have it: settings.remind)
  'POST /api/remind': (req, res, sess) => {
    if (!sess || !sess.c) return send(res, 403, { ok: false, err: 'Commissioner only' });
    if (limited('remind', 10, 60000)) return send(res, 429, { ok: false, err: 'Too many tries: wait a minute' });
    const r = AL.remind(); if (r.err) return send(res, r.code, { ok: false, err: r.err });
    streams.forEach((c) => { if (c.c) { try { push(c); } catch (e) { try { c.res.end(); } catch (e2) { /* gone */ } streams.delete(c); } } });   // (the commissioner's own pages: when each was reminded)
    send(res, 200, { ok: true, teams: r.teams, miss: r.miss, free: AL.free() });
  },
  'POST /api/backup-now': (req, res, sess) => { if (!sess || !sess.c) return send(res, 403, { ok: false, err: 'Commissioner only' }); send(res, 200, { ok: true, file: backup('by-commissioner') }); },
  'POST /api/restore': async (req, res, sess) => {
    if (!sess || !sess.c) return send(res, 403, { ok: false, err: 'Commissioner only' });
    const b = await body(req, 4096), f = typeof b.file === 'string' ? b.file : '';
    if (!/^[\w.-]+\.json$/.test(f) || backupsByTime().indexOf(f) < 0) return send(res, 400, { ok: false, err: 'No such backup' });
    const B = readJson(path.join(DIR, 'backups', f), null);
    if (!good(B)) return send(res, 400, { ok: false, err: 'That file isn\'t an auction backup' });
    // (the backups of a test held on this server earlier are in the same list: in a real auction the computer would play the empty teams)
    if (S && !S.settings.test && B.settings.test) return send(res, 409, { ok: false, err: 'That backup is from a test auction, and this is the real one: pick another' });
    // (a move counted since that backup doesn't any more: sent again because its answer was lost, it's told so. readMoves)
    restoreTo(B, f); AL.reset(); broadcast();
    send(res, 200, { ok: true, v: S.v });
  },
  // the auction as a file for safekeeping: the max bids are left out while it is still running (they stay private)
  'GET /api/export': (req, res, sess) => {
    if (!sess || !sess.c) return send(res, 403, { ok: false, err: 'Commissioner only' });
    const X = JSON.parse(JSON.stringify(S)); delete X._rn;
    // max bids stay private for good, the unused ones left at the end included (the room promises "not even the
    // commissioner"): the bids they made are in the history; the server's own backups keep them for a restore
    Object.keys(X.maxes).forEach((t) => { X.maxes[t] = {}; }); X.lots.forEach((l) => { delete l._u; delete l._from; delete l.q; }); X.done.forEach((d) => { delete d._mx; }); delete X.nq; delete X.mn; X.log = X.log.map(A.noG); X.ng = 0;
    if (DRAFT) { (X.u || []).forEach((u) => { delete u.q0; }); delete X.of; delete X.ov; }   // (the way back knows in whose queue a player stood, and where; an offer is between two teams)
    X.note = DRAFT ? 'The teams\' queues and trade offers are left out: they are private (the picks and trades they made are in the history)' : 'Max bids and nomination queues are left out: they are private (the bids and nominations they made are in the history)';
    send(res, 200, JSON.stringify(X), 'application/json; charset=utf-8');
  }
};

// ------------------------------------------------------------------ the site (optional, --site)
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.webmanifest': 'application/manifest+json' };
const ROOT_REAL = fs.realpathSync(ROOT), DIR_REAL = fs.realpathSync(DIR);
function serveSite(req, res, pathname) {
  let p; try { p = decodeURIComponent(pathname); } catch (e) { return send(res, 400, 'bad path', 'text/plain'); }
  if (p === '/' || p === '') p = '/index.html';
  if (p.indexOf('\0') >= 0 || /(^|\/)\./.test(p) || !/^\/(index\.html|manifest\.json|sw\.js|assets\/|data\/)/.test(p)) return send(res, 404, 'not found', 'text/plain');
  const f = path.join(ROOT, p);
  fs.realpath(f, (e0, real) => {
    if (e0 || !real.startsWith(ROOT_REAL + path.sep) || real.startsWith(DIR_REAL + path.sep) || real === DIR_REAL) return send(res, 404, 'not found', 'text/plain');
    fs.stat(real, (e1, st) => {
      if (e1 || !st.isFile()) return send(res, 404, 'not found', 'text/plain');
      res.writeHead(200, { 'Content-Type': MIME[path.extname(real)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
      require('stream').pipeline(fs.createReadStream(real), res, () => {});   // closes the file when the visitor leaves part way; an error ends the answer, not the server
    });
  });
}

// the pause after an outage (or a clock changed while the server was down), and anything due since
if (S && RAN && (Math.abs(nowMs() - RAN) > DOWN_PAUSE || (flag('--pause-at-start') && nowMs() >= RAN))) halt = { from: RAN, jump: nowMs() < RAN ? -1 : 0 };
else if (S && RAN && nowMs() - RAN > SHORT_STOP) blink = { from: RAN };
try { if (!waits() && durably(tickNow)) commit(); } catch (e) { if (!e.disk) throw e; if (halt || blink) disk.since = Math.min(disk.since, (halt || blink).from); }
const server = http.createServer(async (req, res) => {
  let u;
  try { u = new URL(req.url, 'http://x'); } catch (e) { return send(res, 400, { ok: false, err: 'Bad address' }); }
  const ip = netOf(ipOf(req));
  if (!ip) return send(res, 400, { ok: false, err: 'No address' });
  if (u.pathname.startsWith('/api/')) {
    cors(req, res);
    if (CHECK) { const me = /^(\w+)\.(\d+)$/.exec(u.searchParams.get('self') || ''); if (me && me[1] === BOOT) knocked = +me[2]; else if (TRUST_PROXY && !HOME_NET.test(ipOf(req))) contact(nowMs()); }
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    const h = routes[req.method + ' ' + u.pathname];
    if (!h) return send(res, 404, { ok: false, err: 'No such call' });
    // (the "anything new?" questions have a count of their own, so however many rooms ask, a bid is never the one refused)
    if (limited((u.pathname === '/api/since' ? 'since:' : 'req:') + ip, 3000, 60000)) return send(res, 429, { ok: false, err: 'Too many requests from here: wait a minute' });   // a whole league on one Wi-Fi fits well under this
    const needsAuction = !/^(GET \/api\/(hello|status)|POST \/api\/(setup|login))$/.test(req.method + ' ' + u.pathname);
    if (needsAuction && !S) return send(res, 409, { ok: false, err: 'No auction is set up on this server yet' });
    const sess = sessionOf(req);
    if (sess) req.sid = sess.sid;   // (checked again once the body is in: the device may have been signed out meanwhile)
    else res.goneWhy = goneWhy(req);
    try { await h(req, res, sess, ip, u.searchParams); }
    catch (e) {
      const mine = typeof e.code === 'number';   // (a file error's own words name the server's folders: they go in the log)
      if (!res.headersSent) { if (e.syscall && /^(ENOSPC|EROFS|EACCES|EPERM|EIO|EDQUOT)$/.test(e.code)) send(res, 503, { ok: false, disk: 1, err: 'The server couldn\'t save that to its disk, so nothing was changed. Free some space on the server, then try again' }); else send(res, mine ? e.code : 500, { ok: false, err: mine ? e.message : 'Server error' }); }
      if (!mine && e.code !== 'ECONNRESET') console.error(e.stack || e);
    }
    return;
  }
  if (SITE && (req.method === 'GET' || req.method === 'HEAD')) return serveSite(req, res, u.pathname);
  send(res, 404, { ok: false, err: 'This is the Dynasty Puck auction server: open the Auction room page and connect to this address' });
});
server.headersTimeout = 20000; server.requestTimeout = 60000; server.keepAliveTimeout = 30000;
server.on('error', (e) => {   // (started twice, mostly: the first window is still open)
  console.error(e.code === 'EADDRINUSE' ? 'Port ' + PORT + ' is in use already (EADDRINUSE). Probably this ' + (DRAFT ? 'draft' : 'auction') + ' is running in another window: look there first. For a second one beside it, add --port ' + (PORT + 2) + ' and a --dir of its own.' : e.stack || e); process.exit(1);
});
server.listen(PORT, HOST, () => {
  if (CHECK) { look(); setInterval(() => { if (nowMs() - lookedAt >= (out ? 3000 : 15000)) look(); }, 1000).unref(); }
  console.log('Dynasty Puck auction server ' + VERSION + ' on port ' + PORT + ', data in ' + DIR + (SITE ? ', serving the site' : ''));
  console.log('Visitor addresses: ' + (!TRUST_PROXY ? 'the connection itself (no HTTPS front)' : IP_HEADER ? 'the ' + IP_HEADER + ' header, else X-Forwarded-For' : 'X-Forwarded-For, ' + PROXY_HOPS + ' from the right') + '; check with GET /api/status (its "ip" is you)');
  if (!S && acc.setupKey) console.log('\n  SETUP KEY: ' + acc.setupKey + '\n  (the commissioner types it on the site, Auction room → Practice & sign in, to set the auction up)\n');
  else if (S) console.log('Auction "' + S.settings.name + '": ' + S.status + (S.paused ? ' (paused)' : '') + ', version ' + S.v + ', ' + (S._rn || 0) + ' records');
  if (acc.setupKey && S) console.log('\n  NEW SETUP KEY (for starting over): ' + acc.setupKey + '\n');
  const al = AL.status();
  if (NO_ALERTS) console.log('Alerts with the room closed: off (--no-alerts or AUCTION_ALERTS=0)');
  else console.log('Alerts with the room closed: notifications ' + (al.web ? 'on (sender ' + VAPID_SUBJECT + ')' : 'off (no --vapid-subject, https --site-url or https --origin)') + ', email ' + (al.mail ? 'on (from ' + MAIL_FROM + ')' : 'off (no AUCTION_SMTP)') + (SITE_URL ? ', room at ' + SITE_URL : ''));
});
function stop() { try { if (S) saveState(); if (!taking) heartbeat('stopped'); } catch (e) { /* best effort */ } process.exit(0); }
process.on('SIGTERM', stop); process.on('SIGINT', stop);
