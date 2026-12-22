#!/usr/bin/env node
/* Dynasty Puck league server: lets the whole league share one copy of the fantasy app's league (staging prototype).
 *
 *   node tools/app-server/server.js [--port 8800] [--dir league-data] [--root .] [--origin *] [--no-clock] [--no-rules]
 *                                  [--ntfy https://ntfy.sh] [--ntfy-token tk_...] [--site-url https://...]
 *                                  [--no-web-push] [--vapid-subject mailto:...] [--push-hosts host:port]
 *                                  [--backup-cmd 'rclone copy "$DP_BACKUP" remote:dp'] [--new-setup-key]
 *                                  [--public-url https://...] [--mail-from league@example.com] [--mail-gap-ms 600000]
 *                                  (DP_SMTP in the environment)
 *   node tools/app-server/server.js [--dir league-data] --restore <backup file | latest | path to a saved copy>
 *
 * The server runs the league's clocks itself (clock.js: waivers, review windows, the auction and draft rooms, and each
 * week's lineup lock, after which the week is scored from the NHL game logs: assets/js/fx-score.js), checks
 * every manager's change against the league rules (guard.js) and keeps what is a team's own business private: its max
 * bids and draft queue (only that team's app gets them; the server answers max bids), and from the other managers its
 * waiver claims, its private notices and its trade offers until one is accepted (the commissioner sees those). The
 * server writes the label of each manager's move itself. --no-clock leaves the clocks to the open apps (and then
 * nothing can be private); --no-rules skips the rule check.
 *
 * Plain Node, nothing to install. It serves the site (so http://localhost:8800/#/app-net works) and a small API:
 *   POST /api/setup      {key, doc, name}         (key first: it's checked before the rest is read) commissioner, once: start the league from the app's current sandbox;
 *                                                  answers with a join code for every team (the key is printed at start)
 *   POST /api/join       {code, pin, device}       a manager joins with their team's code (and its PIN if it has one)
 *                                                  -> {token, team, commish}; a device key, valid 60 days from last use
 *   GET  /api/doc                                  the league (one JSON document) and its version
 *   POST /api/commit     {base, ops, label, cid}   a change (operations from assets/js/fx-sync.js) made on version
 *                                                  base; refused (409) when it touches what someone else changed since
 *   POST /api/ticket                               a one-use, 60-second pass for opening the live stream
 *   GET  /api/events?since=v&ticket=...            live stream (server-sent events) of every accepted change
 *   GET  /api/log?n=100                            the latest changes: who, when, what (the league's transaction log)
 *   GET  /api/who                                  which teams have joined and which are online now
 *   GET  /api/status                               is the league set up, its version, the server's time
 *   GET  /api/me                                   my team, my device, does my team have a PIN
 *   POST /api/pin        {pin, old}                set or change my team's PIN (4-12 characters; old PIN to change it)
 *   POST /api/signout    {all}                     forget this device's key (all: every device of my team, and
 *                                                  its phone alerts)
 *   GET  /api/alerts                               my team's phone alerts: on or off, its topic, subscribe links
 *   POST /api/alerts     {on, renew, test, site}   turn them on (a new secret topic) or off, a new topic, a test
 *                                                  (needs --ntfy <server>: phone push through ntfy, see below)
 *   GET  /api/devices                              my team's signed-in devices: when each signed in, last used
 *   POST /api/device/out     {h, passkeys, topic}  sign out one of them (a phone left somewhere; passkeys: also the passkeys that came with it; topic: a new phone-alerts topic)
 *   GET  /api/passkeys                             my team's passkeys: when added, from which device, last used
 *   POST /api/passkey/new    {pin, label}          add a passkey: the options for the browser (the team's PIN too, if
 *                                                  it has one: a borrowed, signed-in phone can't add one of its own)
 *   POST /api/passkey/add    {id, clientDataJSON, attestationObject}   the new passkey (passkey.js checks it)
 *   POST /api/passkey/remove {h}                   remove one of my team's passkeys
 *   GET  /api/dms                                  my private conversations with the other teams, unread counts
 *   GET  /api/dm?with=T, POST /api/dm {to, t}      one conversation; send a message (only the two teams see it, not
 *                                                  the commissioner; the other team's phone buzzes with alerts on)
 *   POST /api/dm/seen        {with}                mark a conversation read (the other team sees "seen")
 *   GET  /api/emails                               my team's sign-in addresses (masked), confirmed or not
 *   POST /api/email/add      {email, pin}          add one: the server emails it a link to confirm (the PIN, if any)
 *   POST /api/email/remove   {h}                   remove one
 *   POST /api/email/link     {email}               (not signed in) email me a sign-in link (same answer for any address)
 *   POST /api/email/use      {token, pin, device, kind}  a link from an email: confirms the address, or signs in like join (kind: what the link said it was, 'confirm' or 'signin')
 *   POST /api/passkey/begin                        (not signed in) a passkey sign-in starts: a challenge to sign
 *   POST /api/passkey/signin {id, clientDataJSON, authenticatorData, signature, device}
 *                                                  -> {token, team, commish}, like join, with no code or PIN
 *   commissioner only:
 *   GET  /api/security                             every team's devices (no keys), PIN or not, the sign-in record
 *   POST /api/reissue    {team, signOut, clearPin} a new join code for a team (the old one stops working), and
 *                                                  optionally sign out all its devices and clear its PIN
 *   GET  /api/export                               a copy of the league to keep (to start over from, with setup)
 *   GET  /api/feedkey, POST /api/feedkey {off}     the nightly build's feed key: is there one; make a new one (shown
 *                                                  once, the old one stops working) or remove it
 *   GET  /api/feed       (feed key or the commissioner) rosters, contracts, slots, picks, team caps, standings and each
 *                                                  week's locked lineups in Fantrax's shape, for the nightly data build
 *                                                  (feed.js; tools/fantrax_api.py reads it when DP_LEAGUE_SERVER is set)
 * Signed-in requests send "Authorization: Bearer <key>". Login safety in this prototype: join codes, device keys and
 * PINs are stored only as hashes (access.json never holds one that works); device keys expire 60 days after their last
 * use (a device signed out or given a new code loses its live stream at once); unknown codes are rate-limited per
 * address and wrong PINs per team (a valid code isn't held up by someone else's typos on the same network); every
 * sign-in, failure, reissue and sign-out
 * is in the sign-in record (signins.jsonl, addresses shortened); a team with phone alerts on is told at once when a new
 * device signs in as it. Only the commissioner may change league settings
 * ("set"); everything is logged with the team that did it, so any move can be traced and reversed.
 * Passkeys (passkey.js): a signed-in manager can add the device's own sign-in (Face ID, a fingerprint, Windows Hello, a
 * security key) and from then on sign in with it, no code or PIN; the server keeps only public keys and checks a fresh
 * signature, the site and the signature counter at every sign-in. Signing out every device of a team, or a new code
 * with its devices signed out, removes the team's passkeys too. They need https (or localhost).
 *
 * Phone alerts (--ntfy https://ntfy.sh [--ntfy-token tk_...] [--site-url https://...]): a team that turns them on
 * gets a secret ntfy topic, and the server sends it what needs the team (trade offers and answers, reviews and votes,
 * outbid, on the clock, waiver results, lineup problems, replies), the same list as the app's bell, with the app closed.
 * Each team picks which kinds reach its phone and which its email; email alerts go to a confirmed sign-in address the
 * team turns them on for, in batches (see "alerts by email"; --mail-gap-ms sets the shortest gap, 10 minutes).
 *
 * Backups: backups/ holds the last 30 copies (on setup, every 200 changes, once a day when the league changed);
 * --backup-cmd runs a shell command after each one with DP_BACKUP set to the file, to copy it off the machine.
 * Going back to one: the commissioner's 💾 Backups card (setup key), or --restore with the server stopped (restoreFrom).
 *
 * Sign-in by email link (DP_SMTP, --mail-from, --site-url, --public-url): see "sign-in by email link" below.
 *
 * What a production version would add (docs/APP_GOING_LIVE.md): HTTPS hosting and a mail account for the sign-in emails. */
'use strict';
const U_PIN = 'this team has a PIN: type it to join';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const SYNC = require(path.join(__dirname, '..', '..', 'assets', 'js', 'fx-sync.js'));
const FEED = require('./feed.js');
const { withApp } = require('./apppage.js');
const PK = require('./passkey.js');
const MAIL = require('./mail.js');

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const PORT = +arg('--port', process.env.PORT || 8800);
const ROOT = path.resolve(arg('--root', path.join(__dirname, '..', '..')));
const ROOT_REAL = fs.realpathSync(ROOT);
const DIR = path.resolve(arg('--dir', path.join(process.cwd(), 'league-data')));
// macOS and Windows disks don't care about letter case: '/League-Data/' is the same folder there
const FOLD = process.platform === 'darwin' || process.platform === 'win32' ? (x) => x.toLowerCase() : (x) => x;
const ORIGIN = arg('--origin', '*');
const RESTORE = arg('--restore', '');   // go back to a backup and stop (see the end of this file)
const TRUST_PROXY = process.argv.includes('--trust-proxy');   // behind a proxy that sets X-Forwarded-For (a host's HTTPS front)
const DAY = 864e5, KEY_DAYS = 60, KEY_MAX_DAYS = 365;          // device keys: 60 days from last use, a year at most
const KEEP = 2000;            // recent changes kept in memory for conflict checks and catch-up
fs.mkdirSync(path.join(DIR, 'backups'), { recursive: true });
const F_STATE = path.join(DIR, 'league.json'), F_LOG = path.join(DIR, 'changes.jsonl'), F_KEYS = path.join(DIR, 'access.json'), F_SIGN = path.join(DIR, 'signins.jsonl');

// ------------------------------------------------------------------ state: snapshot + change log replayed on start
let L = { v: 0, doc: null, name: '', setupAt: null };
// access: codes and device keys by their SHA-256 hash only. codes: hash -> {team, commish, at}; keys: hash -> {team,
// commish, at, used, dev}; pins: team -> {salt, hash}; passkeys: credential id -> {team, commish, rp, alg, jwk, count,
// at, used, dev, uv} (public keys only: passkey.js); emails: hash of the address -> {team, commish, at, ok, mask} (the
// address itself isn't kept: a sign-in email goes to the address typed in, when its hash is on a team); mailToks: hash
// of a link's token -> {kind: confirm|signin, eh, team, until}
let access = { ver: 2, setupKey: null, codes: {}, keys: {}, pins: {}, passkeys: {}, emails: {}, mailToks: {} };
const recent = [];   // {v, at, team, label, cid, ops}
const rand = (n) => crypto.randomBytes(n).toString('base64url');
// a team's join code: 10 letters and digits that can't be mixed up when typed on a phone (no 0/O, 1/I/L), shown as
// "K7MPQ-R3XTA" (about 49 bits; wrong guesses are rate-limited). Kept as the hash of the bare letters, so the dash,
// spaces and lower case don't matter when typed; codes made before this (base64url) still work as they were given
const CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const joinCode = () => { let s = ''; for (let i = 0; i < 10; i++) s += CODE_ABC[crypto.randomInt(CODE_ABC.length)]; return s.slice(0, 5) + '-' + s.slice(5); };
const codeKey = (c) => sha(String(c).toUpperCase().replace(/[^A-Z0-9]/g, ''));
const sha = (x) => crypto.createHash('sha256').update(String(x)).digest('hex');
const pinHash = (pin, salt) => crypto.scryptSync(String(pin), salt, 32).toString('hex');
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const setupOk = (k) => (access.setupKey ? same(String(k || ''), access.setupKey) : !!access.setupHash && same(sha(String(k || '')), access.setupHash));
let NEWKEY = false;   // --new-setup-key: a fresh key, printed this once (kept in the clear until it is used)
function load() {
  if (fs.existsSync(F_KEYS)) access = JSON.parse(fs.readFileSync(F_KEYS, 'utf8'));
  if (access.ver !== 2) {   // an older file kept codes and keys in the clear: keep the codes (hashed), sign every device out
    const codes = {}; Object.keys(access.codes || {}).forEach((c) => { codes[sha(c)] = access.codes[c]; });
    access = { ver: 2, setupKey: access.setupKey, codes, keys: {}, pins: {} }; saveKeys();
  }
  access.passkeys = access.passkeys || {}; access.emails = access.emails || {}; access.mailToks = access.mailToks || {};
  if (fs.existsSync(F_STATE)) L = JSON.parse(fs.readFileSync(F_STATE, 'utf8'));
  // the setup key: in the clear only until the league is set up (it is printed at each start until then); after that
  // only its hash is kept, for starting the league over. A lost one: start the server once with --new-setup-key.
  if (process.argv.includes('--new-setup-key')) { access.setupKey = rand(9); delete access.setupHash; saveKeys(); NEWKEY = true; }
  if (!access.setupKey && !access.setupHash) { access.setupKey = rand(9); saveKeys(); }
  if (L.doc && access.setupKey && !NEWKEY) { access.setupHash = sha(access.setupKey); delete access.setupKey; saveKeys(); }
  if (fs.existsSync(F_LOG)) {
    fs.readFileSync(F_LOG, 'utf8').split('\n').forEach((line) => {
      if (!line.trim()) return;
      let c; try { c = JSON.parse(line); } catch (e) { return; }
      if (c.setup) return;
      if (c.v > L.v && L.doc) { L.doc = SYNC.apply(L.doc, c.ops); L.v = c.v; }
      if (c.v <= L.v) { recent.push(c); if (recent.length > KEEP) recent.shift(); }
    });
  }
}
// owner-only (0600): device keys, alert topics, push subscriptions and the push signing key (security review, 2026-12-13)
function saveKeys() { const t = F_KEYS + '.tmp'; fs.writeFileSync(t, JSON.stringify(access, null, 1), { mode: 0o600 }); fs.chmodSync(t, 0o600); fs.renameSync(t, F_KEYS); }
let snapTimer = null;
function snapshot(now) {
  const write = () => { snapTimer = null; const t = F_STATE + '.tmp'; fs.writeFileSync(t, JSON.stringify(L)); fs.renameSync(t, F_STATE); };
  if (now) { if (snapTimer) clearTimeout(snapTimer); write(); return; }
  if (!snapTimer) snapTimer = setTimeout(write, 400);
}
// backups: on setup, every 200 changes and once a day when the league changed (the last 30 are kept in backups/).
// --backup-cmd '<shell command>' runs after each one with DP_BACKUP set to the new file, to copy it off the machine
// (e.g. rclone copy "$DP_BACKUP" remote:dp, aws s3 cp "$DP_BACKUP" s3://bucket/, scp "$DP_BACKUP" host:backups/)
const BACKUP_CMD = arg('--backup-cmd', process.env.DP_BACKUP_CMD || '');
const bkStat = { last: null, v: 0, file: '', cmd: !!BACKUP_CMD, cmdAt: null, cmdOk: null, cmdErr: '' };
const backupsByTime = () => fs.readdirSync(path.join(DIR, 'backups')).filter((x) => x.endsWith('.json'))
  .map((x) => ({ x, t: fs.statSync(path.join(DIR, 'backups', x)).mtimeMs })).sort((a, b) => a.t - b.t || (a.x < b.x ? -1 : 1)).map((o) => o.x);
function backup() {
  const f = path.join(DIR, 'backups', 'league-v' + L.v + '-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json');
  fs.writeFileSync(f, JSON.stringify(L));
  const all = backupsByTime();   // oldest first (by time: "v1000" sorts before "v200" by name)
  all.slice(0, Math.max(0, all.length - 30)).forEach((x) => fs.unlinkSync(path.join(DIR, 'backups', x)));
  Object.assign(bkStat, { last: new Date().toISOString(), v: L.v, file: path.basename(f) });
  if (BACKUP_CMD) {
    let err = '';
    const p = require('child_process').spawn('sh', ['-c', BACKUP_CMD], { env: Object.assign({}, process.env, { DP_BACKUP: f, DP_BACKUP_DIR: path.join(DIR, 'backups') }), stdio: ['ignore', 'ignore', 'pipe'] });
    p.stderr.on('data', (d) => { err = (err + d).slice(-300); });
    const kill = setTimeout(() => { try { p.kill('SIGTERM'); } catch (e) { /* gone */ } }, 10 * 6e4); kill.unref();
    p.on('error', (e) => { bkStat.cmdOk = false; bkStat.cmdErr = String(e.message || e).slice(0, 200); });
    p.on('close', (code) => { clearTimeout(kill); bkStat.cmdAt = new Date().toISOString(); bkStat.cmdOk = code === 0; bkStat.cmdErr = code === 0 ? '' : ('exit ' + code + ': ' + err.trim()).slice(0, 300); if (code) console.error('backup copy failed: ' + bkStat.cmdErr); });
  }
}
setInterval(() => { if (L.doc && L.v !== bkStat.v && (!bkStat.last || Date.now() - Date.parse(bkStat.last) >= DAY)) { try { backup(); } catch (e) { console.error('backup:', e.stack || e); } } }, 36e5).unref();

// going back to an earlier copy (a backup in backups/, or a commissioner's download): the league as it was then, under
// a version number above any open app's, so every app takes the whole league again instead of piling changes on it.
// Codes, devices, passkeys, PINs, phone alerts and messages are not part of the league and stay as they are. The
// league as it is now goes to backups/ first ("...-before-restore.json") and the change log it came from beside it
// (the log can't stay: at a restart it is played over league.json, which would undo the restore). Restore drill,
// 2026-12-13: copying a backup over league.json by hand was undone that way, and an app ahead of it got no reload.
const leagueCopy = (x) => !!x && typeof x === 'object' && !!x.doc && typeof x.doc === 'object' && !!x.doc.slot && Number.isFinite(+x.v) && +x.v > 0;
function restoreFrom(bk, file, savedAt) {
  const at = new Date().toISOString(), stamp = at.replace(/[:.]/g, '-'), BK = path.join(DIR, 'backups');
  if (L.doc) fs.writeFileSync(path.join(BK, 'league-v' + L.v + '-' + stamp + '-before-restore.json'), JSON.stringify(L));
  if (fs.existsSync(F_LOG)) {
    fs.copyFileSync(F_LOG, path.join(BK, 'changes-to-v' + L.v + '-' + stamp + '.jsonl'));
    const logs = fs.readdirSync(BK).filter((x) => /^changes-to-v\d+-.*\.jsonl$/.test(x)).map((x) => ({ x, t: fs.statSync(path.join(BK, x)).mtimeMs })).sort((a, b) => a.t - b.t).map((o) => o.x);
    logs.slice(0, Math.max(0, logs.length - 10)).forEach((x) => fs.unlinkSync(path.join(BK, x)));   // the last 10
  }
  const from = +bk.v, v = Math.max(L.v, from) + 1, doc = bk.doc, held = [], saved = Date.parse(savedAt || bk.at || '') || Date.now();
  // an auction or draft that was running starts paused, its clocks where they stood when the copy was made (its
  // deadlines are in the past: the clock would close lots and make picks at once), as when a league starts over
  if (doc.au && doc.au.run && !doc.au.done) { doc.au.run = 0; doc.au.pausedAt = saved; held.push('auction'); }
  if (doc.dr && doc.dr.run && !doc.dr.done) { doc.dr.run = 0; doc.dr.over = 0; held.push('prospect draft'); }
  doc.board = (Array.isArray(doc.board) ? doc.board : []).concat([{ id: 'b' + Date.now().toString(36), d: at, who: '', sys: 1,
    t: '🛟 The commissioner took the league back to an earlier copy (version ' + from + ', saved ' + new Date(saved).toISOString().slice(0, 16).replace('T', ' ') + ' UTC). Moves made after it are undone: check your lineup, claims and offers. Everyone stays signed in.' +
      (held.length ? ' The ' + held.join(' and the ') + ' start' + (held.length > 1 ? '' : 's') + ' paused, the clocks where they stood; the commissioner resumes ' + (held.length > 1 ? 'them' : 'it') + '.' : '') }]);
  L = { v, doc, name: L.name || String(bk.name || 'Dynasty Puck').slice(0, 80), setupAt: L.setupAt || bk.setupAt || at, restored: { at, file: String(file || '').slice(0, 200), v: from } };
  fs.writeFileSync(F_LOG, JSON.stringify({ setup: true, restore: true, at, v, from, file: L.restored.file }) + '\n');
  recent.length = 0; PREV = null;
  snapshot(true);
  backup();   // the restored league is the newest backup ("latest"), copied off the machine like any other
  return { v, from, held };
}
// a backup in backups/ by its file name (only a name the folder lists: no paths)
function backupFile(name) {
  const all = backupsByTime();
  const f = name === 'latest' ? all.filter((x) => !/-before-restore\.json$/.test(x)).pop() : all.indexOf(String(name)) >= 0 ? String(name) : null;
  if (!f) return null;
  const fp = path.join(DIR, 'backups', f);
  let x = null; try { x = JSON.parse(fs.readFileSync(fp, 'utf8')); } catch (e) { return { f, bad: 'not readable' }; }
  return leagueCopy(x) ? { f, x, at: fs.statSync(fp).mtime.toISOString() } : { f, bad: 'not a copy of a league' };
}

// a change goes in: the league moves to the next version, the change is logged, saved and sent to every open app
let PREV = null;   // the league before the last change and who made it (a manager may undo his own last change)
function accept(team, label, cid, ops) {
  PREV = { doc: SYNC.clone(L.doc), team, v: L.v + 1 };
  L.doc = SYNC.apply(L.doc, ops); L.v += 1;
  const c = { v: L.v, at: new Date().toISOString(), team, label: String(label || '').slice(0, 200), cid: String(cid || '').slice(0, 40), ops };
  if (privateMove(ops, L.doc)) c.pv = 1;
  fs.appendFileSync(F_LOG, JSON.stringify(c) + '\n');
  recent.push(c); if (recent.length > KEEP) recent.shift();
  snapshot(false); if (L.v % 200 === 0) backup();
  broadcast(c);
  alertsAfter(team);
  return c;
}

// ------------------------------------------------------------------ the league clock (tools/app-server/clock.js)
// waiver runs, review windows and offer expiry every 30 s; the auction and draft rooms every second while one runs.
// Off with --no-clock (then every open app runs the clocks, as before). If the app's code can't be loaded the server
// says so at start and leaves the clocks to the apps.
let CLOCK = null;
const clockStat = { mode: 'clients', runs: 0, changes: 0, last: null, err: '', ms: 0 };
// the league's rules, checked again here for every manager's change (tools/app-server/guard.js), in the clock's copy of
// the app: on whenever the server runs the clock (then no manager's app has a reason to close a lot or settle a claim)
let RULES = null;
if (!process.argv.includes('--no-clock')) {
  try { CLOCK = require('./clock.js').make(ROOT); CLOCK.warm(); clockStat.mode = 'server'; } catch (e) { CLOCK = null; clockStat.err = e.message; console.log('League clock left to the apps: ' + e.message); }
  if (CLOCK && !process.argv.includes('--no-rules')) RULES = require('./guard.js').make(CLOCK.app);
}
const ruleStat = { checked: 0, refused: 0, ms: 0 };
let lastDue = 0, clockBusy = false, nextLock = null;
const DUE_MS = Math.max(500, +arg('--clock-due', 30000));   // how often waivers and review windows are looked at (tests: shorter)
function clockTick() {
  if (!CLOCK || !L.doc || clockBusy || RESTORE) return;
  // a weekly lineup lock passing runs the clock at once, so the locked lineups are kept within a second of the lock
  const now = Date.now(), rooms = !!((L.doc.au && L.doc.au.run) || (L.doc.dr && L.doc.dr.run)), due = now - lastDue >= DUE_MS || (nextLock !== null && now >= nextLock);
  if (!rooms && !due) return;
  clockBusy = true; const t0 = Date.now();
  try {
    if (due) {
      lastDue = now;
      try { const E = CLOCK.app().E, lw = E.lockWeek(); nextLock = lw === null ? null : E.lockTime(lw).getTime(); } catch (e) { nextLock = null; }
    }
    (due ? ['due'] : []).concat(rooms ? ['rooms'] : []).forEach((what) => {
      const r = CLOCK.run(L.doc, what); clockStat.runs++;
      if (r) { accept('clock', 'League clock: ' + r.did.join('; '), 'clock', r.ops); clockStat.changes++; clockStat.last = new Date().toISOString(); }
    });
    clockStat.err = '';
  } catch (e) { clockStat.err = String(e.message || e).slice(0, 200); console.error('league clock:', e.stack || e); }
  finally { clockBusy = false; clockStat.ms = Date.now() - t0; }
}
setInterval(clockTick, 1000).unref();

// ------------------------------------------------------------------ private parts: max bids, targets, draft queues
// When the server runs the clock it also answers max bids (FX.auProxy), so no app needs another team's: each team's
// auction max bids (and when each was set), targets and notes on players it lost, and its draft queue (in the room, and
// lined up before it opens) and auto-draft switch go only to that team (in /api/doc, the live stream, the catch-up and the log). With --no-clock the apps answer max bids themselves and need them all, so nothing is hidden.
const PRIV = [['au', 'mxT'], ['au', 'tgT'], ['au', 'mxAtT'], ['au', 'lostT'], ['dr', 'qT'], ['dr', 'autoT'], ['dq', 'qT']];
const privOn = () => !!CLOCK;
function redactDoc(doc, team) {
  if (!doc || !privOn()) return doc;
  let out = doc;
  PRIV.forEach(([a, b]) => {
    const sec = doc[a] && doc[a][b];
    if (!sec || typeof sec !== 'object') return;
    if (out === doc) out = Object.assign({}, doc);
    out[a] = Object.assign({}, out[a]);
    const mine = {}; if (team && sec[team] !== undefined) mine[team] = sec[team];
    out[a][b] = mine;
  });
  return out;
}
const privOf = (p) => { for (const ab of PRIV) if (p[0] === ab[0] && (p.length < 2 || p[1] === ab[1])) return ab; return null; };
function redactOps(ops, team) {
  if (!privOn()) return ops;
  const out = [];
  for (const o of ops) {
    const p = o.p || [];
    if (!p.length) { out.push(o.o === 'set' ? Object.assign({}, o, { v: redactDoc(o.v, team) }) : o); continue; }
    const ab = privOf(p);
    if (!ab) { out.push(o); continue; }
    if (p.length >= 3) { if (String(p[2]) === team) out.push(o); continue; }   // one team's own part
    if (o.o !== 'set') { out.push(o); continue; }
    if (p.length === 1) { const w = {}; w[p[0]] = o.v; out.push(Object.assign({}, o, { v: redactDoc(w, team)[p[0]] })); }
    else { const mine = {}; if (team && o.v && o.v[team] !== undefined) mine[team] = o.v[team]; out.push(Object.assign({}, o, { v: mine })); }
  }
  return out;
}
// Private items in the league's shared lists: a team's waiver claims, its private notices (a claim put in or lost) and
// trade offers between other teams until one is accepted (then the league sees it, for review or a vote). Another
// manager's app gets a stand-in in the same place ({hid}: a fingerprint of the item, nothing in it), so positions in
// the list still match; a change sent back with a stand-in in it gets the real item put back (unhide). The
// commissioner sees everything here (as on Fantrax), but not the max bids or queues above.
const PARR = { claims: 1, trades: 1, log: 1 };
// what each device keeps for itself (seen, the watch list, its counters): never part of the league everyone downloads
// (fx-net.js leaves it out of every change; one that sends it was made by hand: the rules audit of December 2026)
const PERSONAL = { n: 1, watch: 1, seen: 1, msgN: 1 };
// a key that reaches an object's prototype, anywhere in a change's values (fx-sync.js refuses it in a path already)
function protoKey(v, depth) {
  if (!v || typeof v !== 'object') return false;
  if (depth > 60) return true;
  for (const k of Object.keys(v)) if (k === '__proto__' || k === 'constructor' || k === 'prototype' || protoKey(v[k], depth + 1)) return true;
  return false;
}
const HIDE_ST = { pending: 1, countered: 1, declined: 1, withdrawn: 1, expired: 1 };
const hidOf = (x) => sha(JSON.stringify(x)).slice(0, 16);
function hideItem(arr, x, team) {
  if (!x || typeof x !== 'object' || x.hid) return null;
  // no times in a stand-in (when another team put in a claim or made an offer is its own business: tenth usability test);
  // how many there are still shows, the price of keeping positions in the list
  if (arr === 'claims') return x.team === team ? null : { hid: hidOf(x), team: '', add: '', drop: null, d: '' };
  if (arr === 'log') return x.priv && x.team !== team ? { hid: hidOf(x), d: '', kind: 'hidden', team: '', t: '', priv: 1 } : null;
  if (arr === 'trades') { if (!HIDE_ST[x.status]) return null; const ps = x.teams || [x.from, x.to]; return ps.indexOf(team) >= 0 ? null : { hid: hidOf(x), id: x.id, d: '', status: 'hidden', teams: [], give: [], get: [] }; }
  return null;
}
const redArr = (arr, a, team) => (Array.isArray(a) ? a.map((x) => hideItem(arr, x, team) || x) : a);
function redactLists(doc, team) {
  if (!doc || !privOn()) return doc;
  const out = Object.assign({}, doc);
  Object.keys(PARR).forEach((a) => { if (Array.isArray(doc[a])) out[a] = redArr(a, doc[a], team); });
  return out;
}
const docFor = (doc, team, commish) => { const d = redactDoc(doc, team); return commish ? d : redactLists(d, team); };
// a move that is only its own team's business (a claim put in or taken back, an offer made, declined or withdrawn):
// the other managers don't see its label
function privateMove(ops, doc) {
  let priv = false, pub = false;
  for (const o of ops) {
    const a = (o.p || [])[0];
    if (a === 'claims') priv = true;
    else if (a === 'log') { if (o.o === 'push' || o.o === 'unshift') (o.v || []).forEach((e) => { if (e && e.priv) priv = true; else pub = true; }); }
    else if (a === 'trades') {
      const items = o.p.length >= 2 ? [((doc && doc.trades) || [])[o.p[1]]] : (o.o === 'push' || o.o === 'unshift') ? o.v : [];
      (items || []).forEach((x) => { if (x && HIDE_ST[x.status]) priv = true; else pub = true; });
    } else if (a && o.p.length >= 2 && privOf(o.p)) priv = true;   // a max bid set or a draft queue changed: not even when, for the others
    else if (a) pub = true;
  }
  return priv && !pub;
}
// what one app gets of a change: other teams' max bids and queues out; for a manager, the private list items as
// stand-ins (a change that rewrote part of a list sends that list as it now stands: broadcast only, where L.doc is
// the league right after the change) and no label on another team's private move
function listsTouched(c) { const t = {}; (c.ops || []).forEach((o) => { const a = (o.p || [])[0]; if (PARR[a]) t[a] = (t[a] || 0) | ((o.o === 'push' || o.o === 'unshift') && o.p.length === 1 ? 1 : 2); }); return t; }
const hasPriv = (c) => privOn() && ((c.ops || []).some((o) => !(o.p || []).length || privOf(o.p) || PARR[o.p[0]]) || !!c.pv);
function changeFor(c, team, commish, latest) {
  if (!hasPriv(c)) return c;
  let ops = redactOps(c.ops, team);
  const out = Object.assign({}, c);
  if (!commish && privOn()) {
    const t = listsTouched(c), whole = [], kept = [];
    ops.forEach((o) => {   // new op objects only: c.ops is the stored change, shared by every app's view
      const a = (o.p || [])[0];
      if (!o.p.length && o.o === 'set') { kept.push(Object.assign({}, o, { v: redactLists(o.v, team) })); return; }
      if (!PARR[a]) { kept.push(o); return; }
      if (t[a] === 1) { kept.push(Object.assign({}, o, { v: o.v.map((x) => hideItem(a, x, team) || x) })); return; }   // new items only: stand-ins in place
      if (whole.indexOf(a) < 0) whole.push(a);
    });
    ops = kept;
    if (whole.length && !latest) return null;   // catch-up: the app takes the league fresh instead
    whole.forEach((a) => ops.push({ o: 'set', p: [a], v: redArr(a, L.doc[a], team) }));
    if (c.pv && team !== c.team) out.label = 'a private move (a waiver claim, a trade offer, a max bid or a draft queue)';
  }
  out.ops = ops;
  return out;
}
// a manager's change, sent from a league with stand-ins in it: the real items go back in their place. A stand-in that
// no longer matches anything was settled since (a claim processed): it is left out. A change to a part of a hidden
// item, or a new item made to look like a stand-in, is refused.
// a stand-in compared key by key (the app's change can rebuild one field by field, in another order)
const canon = (x) => JSON.stringify(Object.keys(x).sort().map((k) => [k, x[k] === undefined ? null : x[k]]));
function unhide(ops, team) {
  if (!privOn()) return { ops };
  // a list changed item by item across stand-ins (a manager's own claim taken out from between two of other teams' and
  // put in again at the end shifts their stand-ins along): the list as that manager's app now has it, each stand-in
  // back as the real item, sent as one change. A stand-in has to come back exactly as it went out, once at most.
  const whole = {};
  for (const o of ops) {
    const a = (o.p || [])[0]; if (!PARR[a] || o.p.length < 2) continue;
    const x = (Array.isArray(L.doc[a]) ? L.doc[a] : [])[o.p[1]];
    if ((x && hideItem(a, x, team)) || (o.o === 'set' && o.p.length === 2 && o.v && o.v.hid)) whole[a] = 1;
  }
  if (Object.keys(whole).length) {
    const out0 = [], done = {};
    for (const o of ops) {
      const a = (o.p || [])[0];
      if (!whole[a]) { out0.push(o); continue; }
      if (done[a]) continue;
      done[a] = 1;
      const cur = Array.isArray(L.doc[a]) ? L.doc[a] : [], view = redArr(a, cur, team), sent = {}, real = {};
      cur.forEach((x, i) => { const h = view[i]; if (h && h.hid && h !== x) { sent[h.hid] = canon(h); real[h.hid] = x; } });
      let now;
      try { const d = {}; d[a] = SYNC.clone(view); now = SYNC.apply(d, ops.filter((q) => (q.p || [])[0] === a))[a]; } catch (e) { return { err: 'that isn\'t yours to change' }; }
      if (!Array.isArray(now)) return { err: 'that isn\'t yours to change' };
      const seen = {};
      for (const x of now) {
        if (!x || !x.hid) continue;
        if (!sent[x.hid] || canon(x) !== sent[x.hid] || seen[x.hid]) return { err: 'that isn\'t yours to change' };
        seen[x.hid] = 1;
      }
      out0.push({ o: 'set', p: [a], v: now.map((x) => (x && x.hid ? real[x.hid] : x)) });
    }
    ops = out0;
  }
  const out = [];
  for (const o0 of ops) {
    const a = (o0.p || [])[0];
    if (!PARR[a]) { out.push(o0); continue; }
    const cur = Array.isArray(L.doc[a]) ? L.doc[a] : [];
    if (o0.p.length >= 2) {
      const x = cur[o0.p[1]];
      if (x && hideItem(a, x, team)) return { err: 'that isn\'t yours to change' };
      if (o0.o === 'set' && o0.p.length === 2 && o0.v && o0.v.hid) return { err: 'that isn\'t yours to change' };
      out.push(o0); continue;
    }
    if (o0.o === 'push' || o0.o === 'unshift') { if ((o0.v || []).some((x) => x && x.hid)) return { err: 'that isn\'t yours to change' }; out.push(o0); continue; }
    if (o0.o === 'set' && Array.isArray(o0.v)) {
      const byHid = {}, sent = {}, seen = {}; cur.forEach((x) => { const h = hideItem(a, x, team); if (h) { byHid[h.hid] = x; sent[h.hid] = canon(h); } });
      // a stand-in still in the league comes back as it went out, once at most (one that's gone was settled since)
      if (o0.v.some((x) => x && x.hid && byHid[x.hid] && (canon(x) !== sent[x.hid] || (seen[x.hid] = (seen[x.hid] || 0) + 1) > 1))) return { err: 'that isn\'t yours to change' };
      out.push(Object.assign({}, o0, { v: o0.v.filter((x) => !(x && x.hid) || byHid[x.hid]).map((x) => (x && x.hid ? byHid[x.hid] : x)) }));
      continue;
    }
    out.push(o0);
  }
  return { ops: out };
}
// the label of a manager's move, from the move itself (the line it adds to the league's log, or what it touched): never
// the text the app sent
function serverLabel(ops) {
  for (const o of ops) {
    if (o.p[0] === 'log' && o.o === 'unshift' && o.v && o.v[0] && o.v[0].t && !o.v[0].priv) return String(o.v[0].t).replace(/<[^>]+>/g, '').slice(0, 160);
    if (o.p[0] === 'board' && o.o === 'push' && o.v && o.v[0] && o.v[0].t) return 'Board: ' + String(o.v[0].t).replace(/<[^>]+>/g, '').slice(0, 140);
  }
  const W = { slot: 'lineup change', own: 'roster move', trades: 'trade offer or answer', claims: 'waiver claim', au: 'auction', dr: 'draft room', dq: 'draft queue', off: 'offseason decision', set: 'league settings', k: 'contract change', block: 'trading block', bnote: 'trading block note', capX: 'traded cap', board: 'message board', wv: 'waiver list', log: 'activity log', pk: 'draft pick owner', dead: 'dead cap', seen: 'read notifications', lus: 'locked lineups', season: 'season schedule' };
  const tops = []; ops.forEach((o) => { const w = W[o.p[0]] || String(o.p[0] || 'league'); if (tops.indexOf(w) < 0) tops.push(w); });
  return tops.join(', ');
}

// ------------------------------------------------------------------ phone alerts (ntfy): what needs a team, app closed
// --ntfy https://ntfy.sh (or the league's own ntfy server; --ntfy-token tk_... when publishing needs a token). A team
// turns alerts on in the app (#/app-net): the server makes it a secret topic, and after every change works out that
// team's bell (FX.notes, run in the clock's copy of the app on the league as that team's app sees it, so nothing private
// of another team) and sends what is new and worth a buzz. A team's own moves never buzz its own phone. A key is
// "sent" while its note is still in the bell, so a note that goes away and comes back (outbid again) buzzes again.
const NTFY = String(arg('--ntfy', process.env.DP_NTFY || '')).replace(/\/+$/, '');
const NTFY_TOKEN = arg('--ntfy-token', process.env.DP_NTFY_TOKEN || '');
const pushStat = { sent: 0, failed: 0, last: null, err: '', ms: 0, runs: 0 };
const BUZZ = (n) => !!n.now || /^(to|tr|wd|tx|cl|re|ng|cm|wl|mv):/.test(n.k);   // needs you, an answer about your own deal or claim, news of a
// watched player (dropped, on a trading block, an NHL move) or an NHL call-up, send-down or trade of one of yours
const pushKey = (n) => (/^au-out:/.test(n.k) ? 'au-out:' + n.t : n.k);   // outbid: the lots, not every raise while you're out
const unHtml = (h) => String(h || '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const teamCommish = (t) => Object.values(access.codes).some((c) => c.team === t && c.commish);
const okSite = (u) => { try { const x = new URL(String(u)); return /^https?:$/.test(x.protocol) && String(u).length < 300 ? x.origin + x.pathname : ''; } catch (e) { return ''; } };
const SITE = okSite(arg('--site-url', process.env.DP_SITE_URL || ''));   // where a tapped alert opens (else the address the team turned alerts on from)
function ntfySend(msg) {
  const h = { 'Content-Type': 'application/json' }; if (NTFY_TOKEN) h.Authorization = 'Bearer ' + NTFY_TOKEN;
  return fetch(NTFY + '/', { method: 'POST', headers: h, body: JSON.stringify(msg), signal: AbortSignal.timeout(10000) })
    .then((r) => { if (!r.ok) throw new Error('ntfy answered ' + r.status); pushStat.sent++; pushStat.last = new Date().toISOString(); return true; })
    .catch((e) => { pushStat.failed++; pushStat.err = String(e.message || e).slice(0, 160); return false; });
}
function alertMsg(a, n) {
  const site = SITE || a.site, m = { topic: a.topic, title: (L.name || 'Dynasty Puck') + (a.abbr ? ' · ' + a.abbr : ''), message: ((n.ic ? n.ic + ' ' : '') + (n.plain ? String(n.t) : unHtml(n.t))).slice(0, 400), priority: n.now ? 4 : 3 };
  if (site) m.click = site + (n.href || '#/app');
  return m;
}
// the team's watch list goes into its own view for the bell (the ⭐ note: a watched player dropped); it is never in the league
// the team's bell as it is now counts as sent on every channel, so a change of its own (a star) doesn't buzz it
function quietSync(team) {
  if (!CLOCK || !L.doc) return;
  let keys; try { keys = Array.from(new Set(teamNotes(team).map(pushKey))); } catch (e) { return; }
  [(access.alerts || {})[team], (access.wp || {})[team], (access.mailq || {})[team]].forEach((o) => { if (o) o.sent = Array.from(new Set((o.sent || []).concat(keys))); });
}
function teamNotes(team) { const cm = teamCommish(team), d = docFor(L.doc, team, cm), wl = watchOf(team); if (wl.length) { d.watch = {}; wl.forEach((id) => { d.watch[id] = 1; }); } return CLOCK.notes(d, team, cm).filter(BUZZ); }
// each team's watch list, kept here for the team's devices and its alerts (access.json, 0600): the other managers never see it
const WATCH_MAX = 300, okPid = (x) => typeof x === 'string' && /^[\w*.-]{1,24}$/.test(x);
const watchOf = (team) => ((access.watch || {})[team] || []).filter(okPid);
// what kind of alert a note is: each team picks which kinds reach its phone and which its email (the Shared league
// page). A new device signing in as the team ('sec') always goes to both.
const KINDS = ['trade', 'lineup', 'auction', 'draft', 'waiver', 'watch', 'league', 'msg'];
const kindOf = (n) => (/^(to|tr|wd|wdr|tx|rv|vt):/.test(n.k) ? 'trade' : /^(iss|zero|hurt|grad|mv):/.test(n.k) ? 'lineup' : /^au-/.test(n.k) ? 'auction'
  : /^(dr|drq|drp):/.test(n.k) ? 'draft' : /^(cl|log):/.test(n.k) ? 'waiver' : /^wl:/.test(n.k) ? 'watch' : /^dm:/.test(n.k) ? 'msg' : /^sec:/.test(n.k) ? 'sec' : 'league');
const muted = (team, ch, kind) => kind !== 'sec' && (((access.prefs || {})[team] || {})[ch] || []).indexOf(kind) >= 0;
const freshOf = (ns, sent) => { const had = new Set(sent || []); return ns.filter((n) => !had.has(pushKey(n))).filter((n, i, all) => all.findIndex((x) => pushKey(x) === pushKey(n)) === i); };
function alertsAfter(author) {
  if (!CLOCK || !L.doc) return;
  const push = NTFY ? Object.keys(access.alerts || {}) : [], mail = MAILON ? mailTeams() : [], web = wpOn() ? wpTeams() : [];
  if (!push.length && !mail.length && !web.length) return;
  const t0 = Date.now(); let dirty = false;
  Array.from(new Set(push.concat(mail, web))).forEach((team) => {
    let ns;
    try { ns = teamNotes(team); } catch (e) { pushStat.err = 'notes: ' + String(e.message || e).slice(0, 140); console.error('alerts:', e.stack || e); return; }
    const keys = Array.from(new Set(ns.map(pushKey)));
    const a = push.indexOf(team) >= 0 && access.alerts[team];
    if (a) {   // phone
      const fresh = author === team ? [] : freshOf(ns, a.sent).filter((n) => !muted(team, 'push', kindOf(n)));
      if (keys.join('\n') !== (a.sent || []).join('\n')) { a.sent = keys; dirty = true; }
      buzz(team, 'ntfy', fresh, (n) => ntfySend(alertMsg(a, n)));
    }
    const w = web.indexOf(team) >= 0 && access.wp[team];
    if (w) {   // the devices with notifications on: the same choices as the phone (ntfy)
      const fresh = author === team ? [] : freshOf(ns, w.sent).filter((n) => !muted(team, 'push', kindOf(n)));
      if (keys.join('\n') !== (w.sent || []).join('\n')) { w.sent = keys; dirty = true; }
      buzz(team, 'web', fresh, (n) => wpTeam(team, wpMsg(team, n)));
    }
    if (mail.indexOf(team) >= 0) {   // email: queued, sent in batches by flushMail
      const q = mailQ(team, keys), fresh = author === team ? [] : freshOf(ns, q.sent).filter((n) => !muted(team, 'mail', kindOf(n)));
      if (keys.join('\n') !== q.sent.join('\n')) { q.sent = keys; dirty = true; }
      fresh.forEach((n) => { const k = pushKey(n); if (!q.pend.some((x) => x.k === k)) { q.pend.push({ k, ic: n.ic || '', t: (n.plain ? String(n.t) : unHtml(n.t)).replace(/\s+/g, ' ').slice(0, 300), href: n.href || '#/app', now: n.now ? 1 : 0, fyi: n.fyi ? 1 : 0, at: Date.now() }); dirty = true; } });
      if (q.pend.length > 40) q.pend = q.pend.slice(-40);
    }
  });
  if (dirty) saveKeys();
  pushStat.runs++; pushStat.ms = Date.now() - t0;
}
// at most 3 alerts at once and BUZZ_MAX a minute per team and channel, the rest folded into one "N more in the app": a
// manager sending another team twenty offers in a row buzzes its phone a few times, not twenty times on every device
// (security review, 2026-12-13). What didn't buzz is still in the app's bell; the count goes with the next alert that
// fits (the clock's run every 5 minutes at the latest).
const BUZZ_MAX = 6, buzzLog = new Map(), buzzHeld = new Map();
function buzz(team, ch, fresh, send) {
  const k = team + '|' + ch, now = Date.now(), log = (buzzLog.get(k) || []).filter((t) => now - t < 6e4), held = buzzHeld.get(k) || 0;
  const room = BUZZ_MAX - log.length;
  if (!fresh.length && !held) { buzzLog.set(k, log); return; }
  if (room <= 0) { buzzHeld.set(k, held + fresh.length); buzzLog.set(k, log); return; }
  const one = !held && fresh.length <= Math.min(3, room) ? fresh : fresh.slice(0, Math.max(0, Math.min(3, room - 1)));
  one.forEach((n) => { send(n); log.push(now); });
  const more = held + fresh.length - one.length;
  if (more > 0) { send({ ic: '🔔', t: more + ' more in the app', href: '#/app', now: 0 }); log.push(now); }
  buzzHeld.delete(k); buzzLog.set(k, log);
}
// the bell also changes with no one's move (the nightly data: an injured starter, a week with no games)
setInterval(() => { try { alertsAfter(null); } catch (e) { console.error('phone alerts:', e.stack || e); } }, 5 * 6e4).unref();
const alertView = (team) => {
  const a = (access.alerts || {})[team], u = NTFY ? new URL(NTFY) : null, pf = (access.prefs || {})[team] || {};
  return { avail: !!NTFY && !!CLOCK, wp: wpOn(), on: !!a, kinds: KINDS, mute: { push: pf.push || [], mail: pf.mail || [] }, mail: MAILON && !!CLOCK, mailTo: MAILON ? mailAddrs(team).length : 0, server: NTFY || undefined, topic: a ? a.topic : undefined, at: a ? a.at : undefined,
    web: a ? NTFY + '/' + a.topic : undefined, app: a && u ? 'ntfy://' + u.host + u.pathname.replace(/\/$/, '') + '/' + a.topic + (u.protocol === 'http:' ? '?secure=false' : '') : undefined };
};

// ------------------------------------------------------------------ sign-in by email link (mail.js sends)
// DP_SMTP=smtps://you%40gmail.com:app-password@smtp.gmail.com:465 (in the environment: it holds a password), --mail-from,
// --site-url (where the link opens the app) and --public-url (this server's own address, carried in the link). A
// manager adds an address on a signed-in device and confirms it from the email; from then on "Email me a sign-in link"
// signs a new device in (the team's PIN too, if it has one). Links work once: 15 minutes to sign in, a day to confirm.
const SMTP = process.env.DP_SMTP || arg('--smtp', '');
const MAIL_FROM = arg('--mail-from', process.env.DP_MAIL_FROM || (() => { try { return decodeURIComponent(new URL(SMTP).username || ''); } catch (e) { return ''; } })());
const PUBLIC = okSite(arg('--public-url', process.env.DP_PUBLIC_URL || '')).replace(/\/+$/, '');
const MAILON = !!(SMTP && SITE && PUBLIC && MAIL.okAddr(MAIL_FROM));
const mailStat = { sent: 0, failed: 0, err: '' };
const emailKey = (em) => sha('email:' + String(em).trim().toLowerCase());
const maskAddr = (em) => { const [u, d] = String(em).trim().toLowerCase().split('@'); return u.slice(0, 1) + '•••@' + d; };
const emailsOf = (team) => Object.keys(access.emails).filter((h) => access.emails[h].team === team);
function dropUnconfirmed() {   // an address nobody confirmed within the day its link lasts comes off the team
  let n = 0; Object.keys(access.emails).forEach((h) => { const e = access.emails[h]; if (!e.ok && Date.now() - Date.parse(e.at) > DAY) { delete access.emails[h]; n++; } });
  if (n) saveKeys();
}
const mailAsks = new Map(), mailTo = new Map(), mailAdds = new Map();
function mailTok(kind, eh, team, ms) {
  const now = Date.now(); Object.keys(access.mailToks).forEach((k) => { if (access.mailToks[k].until < now) delete access.mailToks[k]; });
  const tok = rand(24); access.mailToks[sha(tok)] = { kind, eh, team, until: now + ms }; saveKeys(); return tok;
}
const mailLink = (tok, kind) => SITE + '#/app-net?srv=' + encodeURIComponent(PUBLIC) + '&ml=' + tok + '&k=' + (kind === 'confirm' ? 'c' : 's');
function mailOut(to, subject, text) {
  return MAIL.send(SMTP, { from: MAIL_FROM, fromName: L.name || 'Dynasty Puck', to, subject, text })
    .then(() => { mailStat.sent++; return true; }, (e) => { mailStat.failed++; mailStat.err = String(e.message || e).slice(0, 160); console.error('email:', mailStat.err); return false; });
}
setInterval(() => { [mailAsks, mailTo, mailAdds, mailOns].forEach((m) => m.forEach((v, k) => { if (!recentOf(v, 36e5).length) m.delete(k); })); }, 6e5).unref();

// ------------------------------------------------------------------ alerts by email (for managers without the ntfy app)
// A confirmed sign-in address can be set to get the team's alerts: the manager types it again (the server keeps only a
// hash of a sign-in address, so it needs the address itself to write to it, and keeps it while alerts are on). Alerts
// go out in batches: what needs the team at most every 10 minutes (--mail-gap-ms), news (answers, results) at most
// hourly and after a quarter of an hour, 24 emails a team a day. A needs-you note that no longer needs the team before
// its email goes (the turn passed, the offer was withdrawn) is left out; so is a private message already read.
const MAIL_GAP = ((g) => (Number.isFinite(g) && g > 0 ? Math.max(200, g) : 6e5))(+arg('--mail-gap-ms', process.env.DP_MAIL_GAP_MS || 6e5)), MAIL_DAY = 24;
const mailAddrs = (team) => emailsOf(team).map((h) => access.emails[h]).filter((e) => e.ok && e.to).map((e) => e.to);
const mailTeams = () => Array.from(new Set(Object.values(access.emails).filter((e) => e.ok && e.to).map((e) => e.team)));
function mailQ(team, keys) {   // a team's email queue; what is in its bell when alerts start isn't sent
  access.mailq = access.mailq || {};
  if (!access.mailq[team]) { let k = keys; if (!k && CLOCK && L.doc) { try { k = Array.from(new Set(teamNotes(team).map(pushKey))); } catch (e) { k = []; } } access.mailq[team] = { sent: k || [], pend: [], last: 0, day: '', n: 0 }; }
  return access.mailq[team];
}
const mailFoot = (team) => 'You get this because a manager of ' + team + ' turned on email alerts for this address in "' + (L.name || 'Dynasty Puck') + '". Choose what is sent, or stop them, on the Shared league page: ' + SITE + '#/app-net';
const mailBusy = new Set(), mailOns = new Map();
function flushMail() {
  if (!MAILON || !access.mailq) return;
  const now = Date.now(), today = new Date().toISOString().slice(0, 10); let dirty = false;
  Object.keys(access.mailq).forEach((team) => {
    const q = access.mailq[team], to = mailAddrs(team);
    if (!to.length) { delete access.mailq[team]; dirty = true; return; }
    if (!q.pend.length || mailBusy.has(team)) return;
    const live = new Set(q.sent), pend = q.pend.filter((x) => (x.dm ? dmUnread(team, x.dm) > 0 : !x.now || x.fyi || live.has(x.k)) && !muted(team, 'mail', x.dm ? 'msg' : kindOf(x)));
    if (pend.length !== q.pend.length) { q.pend = pend; dirty = true; }
    if (!pend.length) return;
    if (q.day !== today) { q.day = today; q.n = 0; dirty = true; }
    if (q.n >= MAIL_DAY) return;
    const urgent = pend.some((x) => x.now), oldest = Math.min.apply(null, pend.map((x) => x.at));
    if (now < (urgent ? (q.last || 0) + MAIL_GAP : Math.max((q.last || 0) + 6 * MAIL_GAP, oldest + 1.5 * MAIL_GAP))) return;
    const nm = L.name || 'Dynasty Puck', one = pend.length === 1, clip = (t, n) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
    const subject = clip(nm + ' · ' + team + ': ' + (one ? pend[0].t : pend.length + ' alerts (' + pend[0].t + ')'), 150);
    const text = 'What needs ' + team + ' in "' + nm + '":\n\n' + pend.slice(0, 25).map((x) => (x.ic ? x.ic + ' ' : '') + x.t + (x.n > 1 ? ' (' + x.n + ' messages)' : '') + '\n   ' + SITE + x.href).join('\n\n') +
      (pend.length > 25 ? '\n\n…and ' + (pend.length - 25) + ' more in the app: ' + SITE + '#/app' : '') + '\n\n--\n' + mailFoot(team) + '\n';
    q.pend = []; q.last = now; q.n++; dirty = true; mailBusy.add(team);
    // a send that fails (or hangs a minute) puts the batch back: it goes with the next one, a gap later
    const sendTo = (addr) => Promise.race([mailOut(addr, subject, text), new Promise((r) => setTimeout(() => r(false), 6e4).unref())]);
    Promise.all(to.map(sendTo)).then((oks) => {
      mailBusy.delete(team);
      if (oks.some(Boolean) || access.mailq[team] !== q) return;
      q.pend = pend.filter((x) => !q.pend.some((y) => y.k === x.k)).concat(q.pend).slice(-40); q.n = Math.max(0, q.n - 1); saveKeys();
    });
  });
  if (dirty) saveKeys();
}
setInterval(() => { try { flushMail(); } catch (e) { console.error('email alerts:', e.stack || e); } }, Math.min(6e4, Math.max(200, MAIL_GAP / 4))).unref();

// ------------------------------------------------------------------ notifications on the device itself (Web Push)
// For a manager without the ntfy app: on the Shared league page a phone or computer turns on notifications for itself.
// The browser subscribes with its own push service (Chrome and Android: Google; Firefox: Mozilla; Safari and iPhone
// home-screen apps: Apple) and the server sends that device what needs the team, encrypted so only that device can read
// it (webpush.js: RFC 8291 and 8292, the server's own signing key kept in the keys file). The same choices as the ntfy
// alerts (the 📲 Phone column). A device's notifications belong to its sign-in: signing the device out ends them, and a
// push service that says a subscription is gone (404, 410) has it forgotten. Only the browsers' push services are
// written to (--push-hosts adds one, for a test or a league's own). On while the league clock runs; --no-web-push for
// off. --vapid-subject names the sender to the push services (default: the site's https address, else the mail sender).
const WP = require('./webpush.js');
const WP_SUBJECT = (() => {
  const s = String(arg('--vapid-subject', process.env.DP_VAPID_SUBJECT || ''));
  if (/^(mailto:[^\s@]+@[^\s@]+|https:\/\/[^\s]+)$/.test(s)) return s;
  const u = SITE || PUBLIC; if (/^https:/.test(u)) return new URL(u).origin;
  return MAIL.okAddr(MAIL_FROM) ? 'mailto:' + MAIL_FROM : '';
})();
const WP_HOSTS = String((() => { const v = arg('--push-hosts', process.env.DP_PUSH_HOSTS || ''); return v == null || /^--/.test(v) ? '' : v; })()).split(',').map((x) => x.trim()).filter(Boolean);
const WP_MAX = 8;   // devices a team can have notifications on
const wpOn = () => !!CLOCK && !!WP_SUBJECT && !process.argv.includes('--no-web-push');
const wpStat = { sent: 0, failed: 0, gone: 0, err: '' };
const wpTested = new Map(), wpSubLog = new Map();   // device key -> its last test; its subscribe calls in the last minute
function wpKeys() { if (!access.vapid || !access.vapid.d) { access.vapid = WP.newKeys(); saveKeys(); } return access.vapid; }
// a team's subscriptions whose device is still signed in (the rest are dropped here)
function wpLive(team) {
  const w = (access.wp || {})[team]; if (!w) return [];
  const live = (w.subs || []).filter((x) => access.keys[x.kid] && access.keys[x.kid].team === team);
  if (live.length !== (w.subs || []).length) { w.subs = live; if (!live.length) delete access.wp[team]; saveKeys(); }
  return live;
}
const wpTeams = () => Object.keys(access.wp || {}).filter((t) => wpLive(t).length);
const wpKids = () => { const k = new Set(); Object.values(access.wp || {}).forEach((w) => (w.subs || []).forEach((x) => k.add(x.kid))); return k; };   // devices with them on
// what the device shows: the service worker (push-sw.js) opens `url` (a page of the app, '#/...') on its own site
function wpMsg(team, n) {
  const w = (access.wp || {})[team] || {}, k = n.k ? pushKey(n) : 'x:' + rand(6);
  return { title: (L.name || 'Dynasty Puck') + (w.abbr ? ' · ' + w.abbr : ''), body: ((n.ic ? n.ic + ' ' : '') + (n.plain ? String(n.t) : unHtml(n.t))).replace(/\s+/g, ' ').slice(0, 300),
    url: /^#\/[\w\-./?=&%+~,:]*$/.test(n.href || '') ? n.href : '#/app', tag: sha(team + '|' + k).slice(0, 24), now: n.now ? 1 : 0 };
}
// to every device of a team that has them on (but `skipKid`, the device that did it). Resolves the number delivered.
function wpTeam(team, msg, skipKid) {
  const subs = wpLive(team).filter((x) => x.kid !== skipKid);
  if (!subs.length) return Promise.resolve(0);
  return Promise.all(subs.map((x) => WP.send(x, msg, { keys: wpKeys(), subject: WP_SUBJECT, urgent: !!msg.now }).then((r) => {
    if (r.ok) { wpStat.sent++; x.last = new Date().toISOString(); return 1; }
    wpStat.failed++; wpStat.err = (r.err || 'push service answered ' + r.status).slice(0, 160);
    if (r.gone) { wpStat.gone++; const w = access.wp[team]; if (w) { w.subs = w.subs.filter((y) => y.endpoint !== x.endpoint); if (!w.subs.length) delete access.wp[team]; saveKeys(); } }
    return 0;
  }))).then((a) => a.reduce((s, x) => s + x, 0));
}
const wpView = (me) => {
  const on = wpOn(), live = on ? wpLive(me.team) : [];
  return { avail: on, key: on ? WP.pubOf(wpKeys()) : undefined, on: live.some((x) => x.kid === me.id), n: live.length, max: WP_MAX,
    devs: live.map((x) => ({ me: x.kid === me.id, dev: (access.keys[x.kid] || {}).dev || '', at: x.at, last: x.last || null })) };
};

// ------------------------------------------------------------------ private messages between two teams
// Kept out of the league document (dms.json): only the two teams get them: not the other managers, not the
// commissioner (as on Fantrax), not the nightly feed or the commissioner's copy of the league. Each team's read marks
// are kept too, so the other team sees "seen".
const F_DM = path.join(DIR, 'dms.json');
let DM = { th: {}, seen: {} };   // th: 'A|B' (sorted) -> [{id, at, from, t}] (the last 500); seen: team -> {other: iso}
try { if (fs.existsSync(F_DM)) DM = JSON.parse(fs.readFileSync(F_DM, 'utf8')); } catch (e) { console.error('dms.json unreadable: starting with no messages'); }
DM.th = DM.th || {}; DM.seen = DM.seen || {};
const saveDM = () => { const tmp = F_DM + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(DM), { mode: 0o600 }); fs.chmodSync(tmp, 0o600); fs.renameSync(tmp, F_DM); };
const pairOf = (a, b) => [a, b].sort().join('|');
const leagueTeams = () => { const t = Object.create(null); Object.values(access.codes).forEach((c) => { t[c.team] = 1; }); return t; };
const dmSeen = (team, other) => (DM.seen[team] || {})[other] || '';
const dmUnread = (team, other) => (DM.th[pairOf(team, other)] || []).filter((m) => m.from !== team && m.at > dmSeen(team, other)).length;
const dmSent = new Map(), dmPushed = new Map();
function dmEvent(a, b, data) {   // the two teams' open apps, nobody else's
  const msg = 'event: dm\ndata: ' + JSON.stringify(data) + '\n\n';
  clients.forEach((cl) => { if (cl.team === a || cl.team === b) { try { cl.res.write(msg); } catch (e) { /* closed */ } } });
}
function dmPush(to, from, m) {   // the other team's phone (alerts on): one buzz a minute per conversation at most
  if (MAILON && CLOCK && mailAddrs(to).length && !muted(to, 'mail', 'msg')) {   // email: one line per conversation, the latest message
    const q = mailQ(to), k = 'dm:' + from, x = q.pend.filter((y) => y.k === k)[0], t = from + ': ' + String(m.t).replace(/\s+/g, ' ').slice(0, 200);
    if (x) { x.t = t; x.n = (x.n || 1) + 1; } else q.pend.push({ k, dm: from, ic: '💬', t, href: '#/app-msgs?with=' + encodeURIComponent(from), now: 1, at: Date.now() });
    saveKeys();
  }
  const a = (access.alerts || {})[to], k = pairOf(to, from), web = wpOn() && wpLive(to).length;
  if ((!(NTFY && a) && !web) || muted(to, 'push', 'msg')) return;
  if (Date.now() - (dmPushed.get(k) || 0) < 6e4) return;
  dmPushed.set(k, Date.now());
  const n = { k: 'dm:' + from, ic: '💬', t: from + ': ' + m.t.slice(0, 200), href: '#/app-msgs?with=' + encodeURIComponent(from), now: 1, plain: 1 };
  if (NTFY && a) ntfySend(alertMsg(a, n));
  if (web) wpTeam(to, wpMsg(to, n));
}

// a new device signed in as a team: its phone alerts say so at once (a leaked code or a copied passkey shows up here)
const signinMailed = new Map();   // team -> when its last sign-in email went
function signinAlert(req, team, dev, how) {
  const a = (access.alerts || {})[team], t = 'A new device signed in as ' + ((a && a.abbr) || team) + ': ' + (String(dev || '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').trim().slice(0, 60) || 'a browser') + (how ? ' (' + how + ')' : '') + ', from ' + shortAddr(addr(req)) + '.';
  if (MAILON && mailAddrs(team).length) {
    // at once, but one email per gap at most: more sign-ins in between go with the team's next alert email (always sent:
    // no choice turns these off), so a code someone is using can't flood the inbox or use up the league's mail account
    if (Date.now() - (signinMailed.get(team) || 0) >= MAIL_GAP) {
      signinMailed.set(team, Date.now());
      mailAddrs(team).forEach((to) => mailOut(to, (L.name || 'Dynasty Puck') + ': a new device signed in as ' + team, t + '\n\nNot you? Open the Shared league page and sign out every device:\n' + SITE + '#/app-net\n\n' + mailFoot(team)));
    } else {
      const q = mailQ(team), x = q.pend.filter((y) => y.k === 'sec:signin')[0];
      if (x) { x.n = (x.n || 1) + 1; x.t = 'More devices signed in as ' + team + ' (the latest: ' + t.replace(/^A new device signed in as [^:]+: /, '') + ') Not you? Sign out every device'; }
      else q.pend.push({ k: 'sec:signin', ic: '🔐', t: t + ' Not you? Sign out every device', href: '#/app-net', now: 1, fyi: 1, at: Date.now() });
      saveKeys();
    }
  }
  const n = { k: 'sec:signin', ic: '🔐', t: t + ' Not you? Open the Shared league page and sign out every device.', href: '#/app-net', now: 1 };
  // its own tag: a later sign-in (the manager's own laptop) mustn't replace the alert for an earlier one on the screen
  if (wpOn()) wpTeam(team, wpMsg(team, Object.assign({}, n, { k: 'sec:signin:' + Date.now() + ':' + rand(4) })));   // the new device has none on yet: the team's other devices
  if (!NTFY || !a) return;
  ntfySend(alertMsg(a, n));
}

// ------------------------------------------------------------------ live stream
const clients = new Set();   // {res, team, commish, kid}
function broadcast(c) {
  const all = hasPriv(c) ? null : 'id: ' + c.v + '\nevent: change\ndata: ' + JSON.stringify(c) + '\n\n', view = {};
  clients.forEach((cl) => {
    const k = cl.team + '|' + (cl.commish ? 1 : 0);
    if (!all && view[k] === undefined) view[k] = 'id: ' + c.v + '\nevent: change\ndata: ' + JSON.stringify(changeFor(c, cl.team, cl.commish, true)) + '\n\n';
    try { cl.res.write(all || view[k]); } catch (e) { /* closed */ }
  });
}
// devices signed out (or whose key expired) lose their live stream at once: a lost phone stops seeing the league
function dropRevoked() {
  let n = 0;
  clients.forEach((cl) => { if (cl.kid && !access.keys[cl.kid]) { try { cl.res.write('event: signedout\ndata: {}\n\n'); cl.res.end(); } catch (e) { /* closed */ } clients.delete(cl); n++; } });
  if (n) presence();
}
setInterval(() => {   // keys that expired with nobody using them
  const now = Date.now(); let gone = 0;
  Object.keys(access.keys).forEach((id) => { const k = access.keys[id]; if (now - Date.parse(k.used || k.at) > KEY_DAYS * DAY || now - Date.parse(k.at) > KEY_MAX_DAYS * DAY) { delete access.keys[id]; gone++; } });
  if (gone) saveKeys();
  dropRevoked();
}, 6e4).unref();
let presT = null;
function presence() {   // who's online, to every open app: at most every quarter second (a burst of connects is one update)
  if (presT) return;
  presT = setTimeout(() => {
    presT = null;
    const on = {}; clients.forEach((cl) => { on[cl.team] = (on[cl.team] || 0) + 1; });
    const msg = 'event: who\ndata: ' + JSON.stringify(on) + '\n\n';
    clients.forEach((cl) => { try { cl.res.write(msg); } catch (e) { /* closed */ } });
  }, 250);
}
setInterval(() => { clients.forEach((cl) => { try { cl.res.write(': keep-alive\n\n'); } catch (e) { /* closed */ } }); }, 25000).unref();

// ------------------------------------------------------------------ HTTP
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.pdf': 'application/pdf', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.csv': 'text/csv; charset=utf-8' };
// the site may not be framed by another page, sniffed as another file type, or leak the address it was opened from
const SEC = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' };
function send(res, code, obj, extra) {
  const body = typeof obj === 'string' ? obj : JSON.stringify(obj);
  res.writeHead(code, Object.assign({ 'Content-Type': typeof obj === 'string' ? 'text/plain; charset=utf-8' : 'application/json', 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Cache-Control': 'no-store' }, SEC, extra || {}));
  res.end(body);
}
// a request's JSON body, max bytes at most. first(head): a check on the first bytes before the rest is read (setup sends
// its key first, so a stranger's 20 MB never gets read or parsed)
let setupBusy = false;
function body(req, max, first) {
  return new Promise((ok, bad) => {
    const parts = []; let n = 0, checked = !first, done = false;
    const stop = (e) => { if (done) return; done = true; bad(e); };   // the rest is read and thrown away (or cut off past max)
    const check = () => { checked = true; if (!first(Buffer.concat(parts).toString('utf8', 0, 512))) stop(new Error('wrong key')); };
    req.on('data', (d) => {
      n += d.length;
      if (n > max) { if (!done) bad(new Error('too large')); done = true; req.destroy(); return; }
      if (done) return;
      parts.push(d); if (!checked && n >= 512) check();
    });
    req.on('end', () => {
      if (!done && !checked) check();
      if (done) return; done = true;
      try { ok(parts.length ? JSON.parse(Buffer.concat(parts).toString('utf8')) : {}); } catch (e) { bad(new Error('bad JSON')); }
    });
    req.on('error', (e) => stop(e));
  });
}
function who(req) {
  const h = req.headers.authorization || '', tok = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!tok || tok.length > 200) return null;
  const id = sha(tok), k = access.keys[id];
  if (!k) return null;
  const now = Date.now();
  if (now - Date.parse(k.used || k.at) > KEY_DAYS * DAY || now - Date.parse(k.at) > KEY_MAX_DAYS * DAY) { delete access.keys[id]; saveKeys(); return null; }
  if (now - Date.parse(k.used || k.at) > 5 * 6e4) { k.used = new Date(now).toISOString(); saveKeys(); }   // last use, to the nearest 5 minutes
  return Object.assign({ id }, k);
}
// ------------------------------------------------------------------ sign-in safety
// the address a request came from, shortened for the record (the last part dropped: enough to tell places apart)
function addr(req) {   // behind a proxy: the entry the proxy added (the last), not one the browser sent ahead of it
  const xf = TRUST_PROXY ? String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() : '';
  return (xf || req.socket.remoteAddress || '').replace(/^::ffff:/, '');
}
// the place an attempt counts against: an IPv4 address, or an IPv6 /64 (one home or phone has a whole /64 to pick from)
function place(req) {
  const a = addr(req);
  if (!a.includes(':')) return a;
  const [h, t] = a.split('::'), H = h ? h.split(':') : [], T = t ? t.split(':') : [];
  const full = a.includes('::') ? H.concat(Array(Math.max(0, 8 - H.length - T.length)).fill('0'), T) : H;
  return full.slice(0, 4).map((x) => (x || '0').toLowerCase().replace(/^0+(?=.)/, '')).join(':') + '::/64';
}
const shortAddr = (a) => a.includes(':') ? a.split(':').slice(0, 3).join(':') + '::' : a.split('.').slice(0, 3).join('.') + '.x';
function record(req, e) {
  const line = Object.assign({ at: new Date().toISOString(), from: shortAddr(addr(req)), ua: String(req.headers['user-agent'] || '').slice(0, 90) }, e);
  try { if (fs.statSync(F_SIGN).size > 2e6) fs.renameSync(F_SIGN, F_SIGN.replace(/\.jsonl$/, '.1.jsonl')); } catch (e) { /* none yet */ }
  fs.appendFile(F_SIGN, JSON.stringify(line) + '\n', () => {});
}
// failed attempts. Unknown join codes and setup keys: 20 per address in 15 minutes, 200 on the whole server (a code is
// 48 random bits, so guessing one is hopeless anyway; this only slows the noise). Wrong PINs (a PIN is short, so these
// are the strict ones): 5 per team from one address in 15 minutes, 10 per team an hour. A valid code is never held up by
// someone else's mistakes on the same home or office network.
const fails = { ip: new Map(), pin: new Map(), team: new Map(), all: [] };
const recentOf = (arr, ms) => arr.filter((t) => Date.now() - t < ms);
const IP_MAX = 20, PIN_MAX = 5, TEAM_MAX = 10;
function limited(ip, local) {   // local: only this place's own failures count (passkeys, email links: nothing to guess)
  const a = recentOf(fails.ip.get(ip) || [], 15 * 6e4); fails.ip.set(ip, a);
  fails.all = recentOf(fails.all, 15 * 6e4);
  if (a.length >= IP_MAX) return local ? 'Too many failed sign-ins from here: wait 15 minutes' : 'Too many unknown codes from here: wait 15 minutes';
  if (!local && fails.all.length >= 200) return 'Too many failed sign-ins on this server just now: wait a few minutes';
  return '';
}
function pinLimited(ip, team) {
  const k = ip + '|' + team, a = recentOf(fails.pin.get(k) || [], 15 * 6e4); fails.pin.set(k, a);
  const t = recentOf(fails.team.get(team) || [], 36e5); fails.team.set(team, t);
  if (t.length >= TEAM_MAX) return 'Too many wrong PINs for this team: wait an hour or ask the commissioner to clear it';
  if (a.length >= PIN_MAX) return 'Too many wrong PINs from here: wait 15 minutes';
  return '';
}
const pinLeft = (ip, team) => Math.max(0, Math.min(PIN_MAX - recentOf(fails.pin.get(ip + '|' + team) || [], 15 * 6e4).length, TEAM_MAX - recentOf(fails.team.get(team) || [], 36e5).length));
function failed(ip, local) { (fails.ip.get(ip) || fails.ip.set(ip, []).get(ip)).push(Date.now()); if (!local) fails.all.push(Date.now()); }
function pinFailed(ip, team) { const k = ip + '|' + team; (fails.pin.get(k) || fails.pin.set(k, []).get(k)).push(Date.now()); (fails.team.get(team) || fails.team.set(team, []).get(team)).push(Date.now()); }
setInterval(() => { [fails.ip, fails.pin].forEach((m) => m.forEach((v, k) => { if (!recentOf(v, 15 * 6e4).length) m.delete(k); })); }, 6e5).unref();
const tickets = new Map();   // one-use passes for the live stream: ticket -> {team, until}
const KEYS_PER_TEAM = 40;
function newKey(team, commish, dev, extra) {   // extra: {from: where it signed in from (shortened), pk: the passkey it used}
  const tok = rand(24), now = new Date().toISOString();
  const mine = Object.keys(access.keys).filter((id) => access.keys[id].team === team).sort((a, b) => String(access.keys[a].used || access.keys[a].at).localeCompare(String(access.keys[b].used || access.keys[b].at)));
  mine.slice(0, Math.max(0, mine.length - KEYS_PER_TEAM + 1)).forEach((id) => { delete access.keys[id]; });   // the oldest devices sign out
  access.keys[sha(tok)] = Object.assign({ team, commish: !!commish, at: now, used: now, dev: String(dev || '').slice(0, 60) }, extra || {});
  saveKeys(); if (mine.length >= KEYS_PER_TEAM) dropRevoked(); return tok;
}
// ------------------------------------------------------------------ passkeys (passkey.js does the checking)
// the site a passkey request comes from: the page's Origin (browsers send it with every POST). Passkeys work only on
// https (or localhost) and on a name, not a bare IP address; with --origin, only that site or the server's own address.
function pageOrigin(req) {
  const o = String(req.headers.origin || ''); let u;
  try { u = new URL(o); } catch (e) { return { err: 'Passkeys need the app opened from a web address (this request said where it came from)' }; }
  if (u.origin !== o || !/^https?:$/.test(u.protocol)) return { err: 'Passkeys need the app opened from a web address' };
  const local = u.hostname === 'localhost' || u.hostname.endsWith('.localhost');
  if (u.protocol === 'http:' && !local) return { err: 'Passkeys need the app opened over https (or on this computer, at localhost)' };
  if (/^[\d.]+$/.test(u.hostname) || u.hostname.startsWith('[')) return { err: 'Passkeys need a web address with a name, not a number (open the app at localhost or the league\'s https address)' };
  const host = String(req.headers.host || ''), fwd = TRUST_PROXY ? String(req.headers['x-forwarded-host'] || '').split(',')[0].trim() : '';
  if (ORIGIN !== '*' && o !== ORIGIN && u.host !== host && u.host !== fwd) return { err: 'Passkeys for this league are added on its own site (' + ORIGIN + ')' };
  return { origin: o, rp: u.hostname };
}
// challenges: one use each, 5 minutes. A sign-in challenge is handed to anyone who asks (that's how a passkey sign-in
// starts), so each address (an IPv6 /64) may ask 30 times in 5 minutes and the server holds 20,000 at most. When it's
// full, new sign-ins wait: one already started is never pushed out by strangers' asks.
const pkChal = new Map(), pkAsks = new Map(), PK_HELD = 20000;
function pkNew(rec) {
  const now = Date.now();
  if (pkChal.size >= PK_HELD) pkChal.forEach((v, k) => { if (v.until < now) pkChal.delete(k); });
  if (pkChal.size >= PK_HELD) return '';
  const c = rand(32); pkChal.set(c, Object.assign({ challenge: c, until: now + 5 * 6e4 }, rec)); return c;
}
function pkTake(b, kind) {
  let c = ''; try { c = String(JSON.parse(PK.unb64u(b.clientDataJSON).toString('utf8')).challenge || ''); } catch (e) { return null; }
  const r = pkChal.get(c); if (r) pkChal.delete(c);
  return r && r.kind === kind && r.until > Date.now() ? r : null;
}
const pkH = (id) => sha(id).slice(0, 16);   // a passkey's handle in lists (its id stays on the server)
// the passkeys that came with a device: added on it, or the one it signed in with
const pkOfDevice = (kid) => { const k = access.keys[kid] || {}; return Object.keys(access.passkeys).filter((x) => access.passkeys[x].kid === kid || (k.pk && pkH(x) === k.pk)); };
const pkOf = (team) => Object.keys(access.passkeys).filter((id) => access.passkeys[id].team === team);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined;   // a name typed by someone, looked up safely ('constructor' is no team or passkey)
setInterval(() => { const now = Date.now(); pkChal.forEach((v, k) => { if (v.until < now) pkChal.delete(k); }); pkAsks.forEach((v, k) => { if (!recentOf(v, 5 * 6e4).length) pkAsks.delete(k); }); }, 6e5).unref();
const pathStr = (p) => (p || []).join('.');
const DIR_REAL = fs.realpathSync(DIR);   // the data folder by its real name (made at the start)
const inDir = (f) => { const x = FOLD(f) + path.sep; return x.startsWith(FOLD(DIR_REAL) + path.sep) || x.startsWith(FOLD(DIR) + path.sep); };
function serveFile(req, res, url) {
  let rel; try { rel = decodeURIComponent(url.pathname); } catch (e) { return send(res, 400, 'bad address'); }
  if (rel.includes('\0')) return send(res, 400, 'bad address');
  if (rel.endsWith('/')) rel += 'index.html';
  const f = path.resolve(ROOT, '.' + rel);
  if (!f.startsWith(ROOT + path.sep) && f !== ROOT) return send(res, 403, 'forbidden');
  if (path.relative(ROOT, f).split(/[\\/]/).some((seg) => seg.startsWith('.') && seg.toLowerCase() !== '.well-known') || inDir(f)) return send(res, 404, 'not found');
  fs.realpath(f, (e0, real) => fs.stat(f, (err, st) => {   // a link may not lead outside the site, or into the league's data
    if (e0 || err || !st.isFile() || !(real.startsWith(ROOT_REAL + path.sep)) || inDir(real)) return send(res, 404, 'not found');
    res.writeHead(200, Object.assign({ 'Content-Type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' }, SEC));
    if (path.relative(ROOT, f) === 'index.html') return fs.readFile(f, 'utf8', (e, html) => res.end(e ? '' : withApp(html)));   // the app is hidden on the site for now (apppage.js), not here
    fs.createReadStream(f).pipe(res);
  }));
}

async function api(req, res, url) {
  const route = url.pathname.slice(5);
  if (req.method === 'OPTIONS') return send(res, 204, '');
  if (route === 'status') return send(res, 200, { ok: true, setup: !!L.doc, v: L.v, name: L.name, now: new Date().toISOString(), teams: L.doc ? Object.keys(access.codes).length : 0, clock: clockStat.mode, clockErr: clockStat.err || undefined, clockLast: clockStat.last || undefined, rules: RULES ? 'server' : 'apps', rulesChecked: ruleStat.checked, rulesRefused: ruleStat.refused, push: NTFY && CLOCK ? 'ntfy' : '', mail: MAILON, pushSent: pushStat.sent, pushFailed: pushStat.failed || undefined, pushErr: pushStat.err || undefined, webPush: wpOn(), webSent: wpStat.sent, webFailed: wpStat.failed || undefined, webErr: wpStat.err || undefined });
  if (route === 'setup' && req.method === 'POST') {
    const ip = place(req), lim = limited(ip);
    if (lim) { record(req, { ev: 'setup blocked', why: 'too many wrong keys' }); return send(res, 429, { error: lim }); }
    if (setupBusy) return send(res, 429, { error: 'another setup is being read: try again in a moment' });
    setupBusy = true; let b;
    try { b = await body(req, 20e6, (head) => { const m = /^\s*\{\s*"key"\s*:\s*"([^"\\]{0,200})"/.exec(head); return !!m && setupOk(m[1]); }); }
    catch (e) { if (e.message !== 'wrong key') throw e; b = { key: '' }; }
    finally { setupBusy = false; }
    if (!setupOk(b.key)) { failed(ip); record(req, { ev: 'setup failed' }); return send(res, 403, { error: 'wrong setup key (printed when the server started)' }); }
    if (L.doc && !b.restart) return send(res, 409, { error: 'the league is already set up (send restart: true to start over; the old league is kept in backups/)' });
    if (L.doc) { const cm = who(req); if (!cm || !cm.commish) return send(res, 403, { error: 'starting the league over takes the setup key and the commissioner signed in' }); }
    if (!b.doc || !b.doc.slot || !Array.isArray(b.teams) || !b.teams.length) return send(res, 400, { error: 'send the league document and its teams' });
    if (L.doc) backup();
    L = { v: 1, doc: b.doc, name: String(b.name || 'Dynasty Puck').slice(0, 80), setupAt: new Date().toISOString() };
    access.codes = {}; access.keys = {}; access.pins = {}; access.alerts = {}; access.passkeys = {}; access.emails = {}; access.mailToks = {}; access.prefs = {}; access.mailq = {}; access.watch = {};
    DM = { th: {}, seen: {} }; saveDM();   // a league started over starts with no messages
    if (access.setupKey) { access.setupHash = sha(access.setupKey); delete access.setupKey; }   // used: from now on only its hash
    const codes = {}, now = new Date().toISOString();
    b.teams.forEach((t) => { const c = joinCode(); access.codes[codeKey(c)] = { team: t, commish: t === b.commish, at: now }; codes[t] = c; });
    const cc = joinCode(); access.codes[codeKey(cc)] = { team: b.commish || b.teams[0], commish: true, at: now, cm: 1 }; codes._commish = cc;
    saveKeys(); recent.length = 0; record(req, { ev: 'league set up', team: b.commish || '' }); dropRevoked();
    fs.writeFileSync(F_LOG, JSON.stringify({ setup: true, at: L.setupAt, v: 1 }) + '\n');
    snapshot(true); backup();
    broadcast({ v: 1, reset: true });
    return send(res, 200, { ok: true, v: 1, codes });
  }
  if (route === 'join' && req.method === 'POST') {
    const b = await body(req, 4096), ip = place(req), code = String(b.code || '').trim();
    const c = code && code.length < 100 ? access.codes[sha(code)] || access.codes[codeKey(code)] : null;
    if (!c) {
      const lim = limited(ip);
      if (lim) { record(req, { ev: 'join blocked', why: 'too many unknown codes' }); return send(res, 429, { error: lim }); }
      failed(ip); record(req, { ev: 'join failed', why: 'unknown code' });
      return send(res, 403, { error: 'That code doesn\'t work: check it, or ask the commissioner (a code stops working when the commissioner makes a new one for the team)' });
    }
    const pin = access.pins[c.team];
    if (pin) {
      const lim = pinLimited(ip, c.team);
      if (lim) { record(req, { ev: 'join blocked', team: c.team, why: 'too many wrong PINs' }); return send(res, 429, { error: lim }); }
      if (!b.pin) return send(res, 401, { error: U_PIN, needPin: true, team: c.team });
      if (!same(pinHash(b.pin, pin.salt), pin.hash)) {
        pinFailed(ip, c.team); record(req, { ev: 'join failed', team: c.team, why: 'wrong PIN' });
        const left = pinLeft(ip, c.team);
        return send(res, 403, { error: 'wrong PIN', needPin: true, team: c.team, left });
      }
    }
    const tok = newKey(c.team, c.commish, b.device, { from: shortAddr(addr(req)) });
    record(req, { ev: 'joined', team: c.team, commish: !!c.commish, dev: String(b.device || '').slice(0, 60) });
    signinAlert(req, c.team, b.device, c.cm ? 'the commissioner code' : 'the join code');
    return send(res, 200, { token: tok, team: c.team, commish: !!c.commish, name: L.name, pin: !!pin, days: KEY_DAYS });
  }
  if (route === 'passkey/begin' && req.method === 'POST') {   // a passkey sign-in starts: a challenge to sign
    const ip = place(req), lim = limited(ip, true); if (lim) return send(res, 429, { error: lim });
    const asks = recentOf(pkAsks.get(ip) || [], 5 * 6e4); asks.push(Date.now()); pkAsks.set(ip, asks);
    if (asks.length > 30) return send(res, 429, { error: 'Too many passkey sign-ins started from here: wait 5 minutes' });
    if (!L.doc) return send(res, 409, { error: 'the commissioner has not set up the league yet' });
    const po = pageOrigin(req); if (po.err) return send(res, 400, { error: po.err });
    const challenge = pkNew({ kind: 'get', origin: po.origin, rp: po.rp });
    if (!challenge) return send(res, 503, { error: 'The server is busy with sign-ins just now: try again in a few minutes' });
    return send(res, 200, { options: { challenge, rpId: po.rp, timeout: 120000, userVerification: 'preferred', allowCredentials: [] } });
  }
  if (route === 'passkey/signin' && req.method === 'POST') {
    const b = await body(req, 16384), ip = place(req), lim = limited(ip, true);
    if (lim) { record(req, { ev: 'join blocked', why: 'too many failed sign-ins' }); return send(res, 429, { error: lim }); }
    const ch = pkTake(b, 'get'), cred = own(access.passkeys, String(b.id || ''));
    const bad = (why, msg) => { failed(ip, true); record(req, { ev: 'join failed', team: cred ? cred.team : undefined, why: 'passkey: ' + why }); return send(res, 403, { error: msg || 'That passkey didn\'t work: ' + why }); };
    if (!ch) return bad('challenge expired or used', 'That sign-in took too long or was already used: try again');
    if (!cred) return bad('unknown passkey', 'This league server doesn\'t know that passkey (it was removed, or the team\'s devices were all signed out). Join with your team\'s code, then add a passkey again.');
    let v; try { v = PK.verifyAssertion(b, ch, cred); } catch (e) { return bad(e.message); }
    cred.count = v.count; cred.used = new Date().toISOString();
    const tok = newKey(cred.team, cred.commish, b.device, { from: shortAddr(addr(req)), pk: pkH(String(b.id)) });
    record(req, { ev: 'joined', how: 'passkey', team: cred.team, commish: !!cred.commish, dev: String(b.device || '').slice(0, 60) });
    signinAlert(req, cred.team, b.device, 'a passkey');
    return send(res, 200, { token: tok, team: cred.team, commish: !!cred.commish, name: L.name, pin: !!access.pins[cred.team], days: KEY_DAYS });
  }
  if (route === 'email/link' && req.method === 'POST') {   // "Email me a sign-in link": the same answer whatever the address
    const b = await body(req, 4096), ip = place(req);
    if (!MAILON) return send(res, 409, { error: 'this league server doesn\'t send sign-in emails' });
    if (!L.doc) return send(res, 409, { error: 'the commissioner has not set up the league yet' });
    const lim = limited(ip, true); if (lim) return send(res, 429, { error: lim });
    const asks = recentOf(mailAsks.get(ip) || [], 15 * 6e4); asks.push(Date.now()); mailAsks.set(ip, asks);
    if (asks.length > 10) return send(res, 429, { error: 'Too many sign-in emails asked for from here: wait 15 minutes' });
    const em = String(b.email || '').trim();
    if (!MAIL.okAddr(em)) return send(res, 400, { error: 'That isn\'t an email address' });
    const eh = emailKey(em), e = access.emails[eh], same200 = { ok: true, msg: 'If that address is on a team in this league, a sign-in link is on its way. It works once, for 15 minutes.' };
    if (!e || !e.ok) { record(req, { ev: 'email link asked', why: 'not a confirmed address on a team' }); return send(res, 200, same200); }
    const sent = recentOf(mailTo.get(eh) || [], 36e5);
    if (sent.length >= 3) { record(req, { ev: 'email link held back', team: e.team, why: '3 an hour to one address' }); return send(res, 200, same200); }
    sent.push(Date.now()); mailTo.set(eh, sent);
    const tok = mailTok('signin', eh, e.team, 15 * 6e4);
    mailOut(em, 'Your sign-in link for ' + (L.name || 'Dynasty Puck'), 'Someone (you, we hope) asked to sign in to "' + (L.name || 'Dynasty Puck') + '" as ' + e.team + '.\n\nOpen this link on the phone or computer you want to sign in on. It works once, for 15 minutes:\n\n' + mailLink(tok, 'signin') + '\n\nDidn\'t ask for it? Ignore this email: nobody signs in without the link' + (access.pins[e.team] ? ' (and your team\'s PIN)' : '') + '.\n');
    record(req, { ev: 'email link sent', team: e.team });
    return send(res, 200, same200);
  }
  if (route === 'email/use' && req.method === 'POST') {   // a link from an email: confirm the address, or sign this device in
    const b = await body(req, 4096), ip = place(req), lim = limited(ip, true);
    if (lim) return send(res, 429, { error: lim });
    const th = sha(String(b.token || '').slice(0, 100)), t = access.mailToks[th];
    if (!t || t.until < Date.now()) {
      failed(ip, true); record(req, { ev: 'email link failed', why: t ? 'expired' : 'unknown or already used' });
      if (t) { delete access.mailToks[th]; saveKeys(); }
      return send(res, 403, { error: 'That link has expired or was already used: ask for a new one' });
    }
    if (b.kind && b.kind !== t.kind) { failed(ip, true); record(req, { ev: 'email link failed', why: 'not the kind of link it said' }); return send(res, 403, { error: 'That link isn\'t what it says it is: ask for a new one' }); }
    const e = access.emails[t.eh];
    if (!e || e.team !== t.team) { delete access.mailToks[th]; saveKeys(); return send(res, 403, { error: 'That address was taken off the team since the email was sent' }); }
    if (t.kind === 'confirm') {
      e.ok = true; e.okAt = new Date().toISOString(); delete access.mailToks[th]; saveKeys();
      record(req, { ev: 'email confirmed', team: e.team });
      return send(res, 200, { confirmed: true, team: e.team, mask: e.mask });
    }
    const pin = access.pins[e.team];
    if (pin) {   // a forwarded email or an inbox read over a shoulder isn't enough on its own
      const l2 = pinLimited(ip, e.team); if (l2) return send(res, 429, { error: l2 });
      if (!b.pin) return send(res, 401, { error: U_PIN, needPin: true, team: e.team });
      if (!same(pinHash(b.pin, pin.salt), pin.hash)) { pinFailed(ip, e.team); record(req, { ev: 'join failed', team: e.team, why: 'email link: wrong PIN' }); return send(res, 403, { error: 'wrong PIN', needPin: true, team: e.team, left: pinLeft(ip, e.team) }); }
    }
    delete access.mailToks[th];
    const tok = newKey(e.team, e.commish, b.device, { from: shortAddr(addr(req)) });
    record(req, { ev: 'joined', how: 'email link', team: e.team, commish: !!e.commish, dev: String(b.device || '').slice(0, 60) });
    signinAlert(req, e.team, b.device, 'an email link');
    return send(res, 200, { token: tok, team: e.team, commish: !!e.commish, name: L.name, pin: !!pin, days: KEY_DAYS });
  }
  if (route === 'feed') {   // the nightly data build's copy of the rosters, contracts, picks and standings (feed.js)
    const h = req.headers.authorization || '', tok = h.startsWith('Bearer ') ? h.slice(7).trim() : '', ip = place(req);
    const okFeed = !!(tok && tok.length < 200 && access.feed && access.feed.hash && same(sha(tok), access.feed.hash));
    const m = okFeed ? null : who(req);
    if (!okFeed && !(m && m.commish)) {
      const lim = limited(ip); if (lim) return send(res, 429, { error: lim });
      if (tok && !m) { failed(ip); record(req, { ev: 'feed refused', why: 'unknown key' }); }   // a manager's own key isn't a guess
      return send(res, 401, { error: 'the feed takes the league\'s feed key (the commissioner makes one on the Shared league page)' });
    }
    if (!L.doc) return send(res, 409, { error: 'the commissioner has not set up the league yet' });
    if (!CLOCK) return send(res, 409, { error: 'this league server runs without its clock (--no-clock), so it has no feed' });
    const out = FEED.feed(CLOCK.app(), L.doc, { name: L.name, v: L.v, url: SITE || '' });
    if (okFeed && Date.now() - Date.parse(access.feed.used || 0) > 36e5) { access.feed.used = new Date().toISOString(); saveKeys(); }
    return send(res, 200, out);
  }
  let me = who(req);
  if (!me && route === 'events') {   // the live stream can't send headers: it shows a one-use ticket instead
    const t = tickets.get(String(url.searchParams.get('ticket') || '')); tickets.delete(String(url.searchParams.get('ticket') || ''));
    if (t && t.until > Date.now() && access.keys[t.kid]) me = { team: t.team, commish: !!access.keys[t.kid].commish, id: t.kid };
  }
  if (!me) return send(res, 401, { error: 'sign in with your join code first' });
  if (!L.doc) return send(res, 409, { error: 'the commissioner has not set up the league yet' });
  if (route === 'me') return send(res, 200, { team: me.team, commish: !!me.commish, dev: me.dev || '', since: me.at, pin: !!access.pins[me.team], passkeys: pkOf(me.team).length, expires: new Date(Math.min(Date.parse(me.used || me.at) + KEY_DAYS * DAY, Date.parse(me.at) + KEY_MAX_DAYS * DAY)).toISOString() });
  if (route === 'ticket' && req.method === 'POST') {
    const t = rand(18); tickets.set(t, { team: me.team, kid: me.id, until: Date.now() + 6e4 });
    tickets.forEach((v, k) => { if (v.until < Date.now()) tickets.delete(k); });
    return send(res, 200, { ticket: t });
  }
  if (route === 'dms') {   // my conversations: one per other team, the last message, how many I haven't read
    const T = me.team, out = Object.keys(leagueTeams()).filter((o) => o !== T).map((o) => { const th = DM.th[pairOf(T, o)] || []; return { with: o, n: th.length, last: th.length ? th[th.length - 1] : null, unread: dmUnread(T, o) }; });
    return send(res, 200, { threads: out, unread: out.reduce((s, x) => s + x.unread, 0) });
  }
  if (route === 'dm' && req.method === 'POST') {   // a message to another team
    const b = await body(req, 8192), to = String(b.to || ''), t = String(b.t || '').replace(/\r\n?/g, '\n').trim();
    if (!leagueTeams()[to] || to === me.team) return send(res, 400, { error: 'no such team' });
    if (!t || t.length > 1000) return send(res, 400, { error: 'a message is 1 to 1,000 characters' });
    const sent = recentOf(dmSent.get(me.team) || [], 6e4); if (sent.length >= 20) return send(res, 429, { error: 'Twenty messages a minute at most: wait a moment' });
    sent.push(Date.now()); dmSent.set(me.team, sent);
    const m = { id: rand(9), at: new Date().toISOString(), from: me.team, t }, k = pairOf(me.team, to);
    (DM.th[k] = DM.th[k] || []).push(m); if (DM.th[k].length > 500) DM.th[k].splice(0, DM.th[k].length - 500);
    (DM.seen[me.team] = DM.seen[me.team] || {})[to] = m.at;   // writing back: everything before it is read
    saveDM(); dmEvent(me.team, to, { m, to }); dmPush(to, me.team, m);
    return send(res, 200, { ok: true, m });
  }
  if (route === 'dm') {   // one conversation (the last 200 messages) and when the other team last read it
    const w = String(url.searchParams.get('with') || '');
    if (!leagueTeams()[w] || w === me.team) return send(res, 400, { error: 'no such team' });
    return send(res, 200, { with: w, list: (DM.th[pairOf(me.team, w)] || []).slice(-200), seenBy: dmSeen(w, me.team) || null, unread: dmUnread(me.team, w) });
  }
  if (route === 'dm/seen' && req.method === 'POST') {   // I read the conversation: my other devices and the other team hear
    const b = await body(req, 4096), w = String(b.with || '');
    if (!leagueTeams()[w] || w === me.team) return send(res, 400, { error: 'no such team' });
    const th = DM.th[pairOf(me.team, w)] || [], at = th.length ? th[th.length - 1].at : '';
    if (at && dmSeen(me.team, w) < at) { (DM.seen[me.team] = DM.seen[me.team] || {})[w] = at; saveDM(); dmEvent(me.team, w, { seen: { by: me.team, of: w, at } }); }
    return send(res, 200, { ok: true });
  }
  if (route === 'emails') {   // my team's sign-in addresses (shown masked; the server keeps only their hashes)
    return send(res, 200, { on: MAILON, pin: !!access.pins[me.team], list: emailsOf(me.team).map((h) => { const e = access.emails[h]; return { h: h.slice(0, 16), mask: e.mask, ok: !!e.ok, at: e.at, commish: !!e.commish, alerts: !!e.to }; }), alerts: MAILON && !!CLOCK });
  }
  if (route === 'email/alerts' && req.method === 'POST') {   // a confirmed address gets the team's alerts (typed again), or stops
    const b = await body(req, 4096);
    if (b.on === false) {
      const h = emailsOf(me.team).filter((x) => x.slice(0, 16) === String(b.h || ''))[0];
      if (!h) return send(res, 404, { error: 'no such address on your team' });
      delete access.emails[h].to; if (!mailAddrs(me.team).length && access.mailq) delete access.mailq[me.team];
      saveKeys(); record(req, { ev: 'email alerts off', team: me.team });
      return send(res, 200, { ok: true, on: false });
    }
    if (!MAILON || !CLOCK) return send(res, 409, { error: 'this league server doesn\'t send email alerts' });
    const em = String(b.email || '').trim(), e = MAIL.okAddr(em) ? access.emails[emailKey(em)] : null;
    if (!e || e.team !== me.team || !e.ok) return send(res, 404, { error: 'That isn\'t one of your team\'s confirmed sign-in emails: add it and confirm it from your inbox first' });
    const was = !!e.to; e.to = em; mailQ(me.team); saveKeys();
    const ons = recentOf(mailOns.get(me.team) || [], 36e5);
    if (!was) record(req, { ev: 'email alerts on', team: me.team });
    if (!was && ons.length < 3) {   // switching off and on can't flood the inbox: three of these an hour at most
      ons.push(Date.now()); mailOns.set(me.team, ons);
      mailOut(em, (L.name || 'Dynasty Puck') + ': email alerts are on for ' + me.team, 'From now on what needs ' + me.team + ' in "' + (L.name || 'Dynasty Puck') + '" comes to this address too: trade offers and answers, your turn in the auction or draft, lineup problems and more, in batches (at most one email every 10 minutes, and 24 a day).\n\n' + mailFoot(me.team) + '\n');
    }
    return send(res, 200, { ok: true, on: true, mask: e.mask });
  }
  if (route === 'email/add' && req.method === 'POST') {
    if (!MAILON) return send(res, 409, { error: 'this league server doesn\'t send emails (whoever runs it sets up DP_SMTP, --site-url and --public-url)' });
    const b = await body(req, 4096), em = String(b.email || '').trim(), pin = access.pins[me.team], dk = 'dev:' + me.id;
    if (!MAIL.okAddr(em)) return send(res, 400, { error: 'That isn\'t an email address' });
    if (pin) {   // as for passkeys: a borrowed, signed-in phone can't add a way in of its own
      const lim = pinLimited(dk, me.team); if (lim) return send(res, 429, { error: lim });
      if (!b.pin) return send(res, 401, { error: 'type your team\'s PIN to add an email', needPin: true });
      if (!same(pinHash(b.pin, pin.salt), pin.hash)) { pinFailed(dk, me.team); record(req, { ev: 'email add failed', team: me.team, why: 'wrong PIN' }); return send(res, 403, { error: 'that isn\'t the team\'s PIN', needPin: true }); }
    }
    dropUnconfirmed();
    const eh = emailKey(em), was = access.emails[eh];
    if (was && was.team === me.team && was.ok) return send(res, 200, { ok: true, already: true, mask: was.mask });
    const adds = recentOf(mailAdds.get(me.team) || [], 36e5);
    if (adds.length >= 5) return send(res, 429, { error: 'Five tries an hour per team at adding an email: try again later' });
    adds.push(Date.now()); mailAdds.set(me.team, adds);   // a try counts whatever its answer (no free checks of other teams' addresses)
    if (was && was.team !== me.team) return send(res, 409, { error: 'That address is already on a team in this league' });
    if (!was && emailsOf(me.team).length >= 5) return send(res, 400, { error: 'your team has 5 addresses: remove one first' });
    access.emails[eh] = { team: me.team, commish: !!me.commish, at: new Date().toISOString(), ok: false, mask: maskAddr(em) };
    const tok = mailTok('confirm', eh, me.team, DAY);
    const okSent = await mailOut(em, 'Confirm your email for ' + (L.name || 'Dynasty Puck'), 'Someone signed in as ' + me.team + ' in "' + (L.name || 'Dynasty Puck') + '" added this address for sign-in links.\n\nIf that was you, confirm it (the link works once, for a day):\n\n' + mailLink(tok, 'confirm') + '\n\nIf it wasn\'t you, ignore this email: the address stays off the team, and you may want to tell your commissioner.\n');
    if (!okSent) { delete access.emails[eh]; saveKeys(); return send(res, 502, { error: 'The email couldn\'t be sent (' + mailStat.err + ')' }); }
    record(req, { ev: 'email added (to confirm)', team: me.team });
    return send(res, 200, { ok: true, sent: true, mask: access.emails[eh].mask });
  }
  if (route === 'email/remove' && req.method === 'POST') {
    const b = await body(req, 4096), h = emailsOf(me.team).filter((x) => x.slice(0, 16) === String(b.h || ''))[0];
    if (!h) return send(res, 404, { error: 'no such address on your team' });
    delete access.emails[h]; Object.keys(access.mailToks).forEach((k) => { if (access.mailToks[k].eh === h) delete access.mailToks[k]; });
    saveKeys(); record(req, { ev: 'email removed', team: me.team });
    return send(res, 200, { ok: true });
  }
  if (route === 'devices') {   // my team's signed-in devices (no keys): when each signed in and was last used, from where, its passkeys
    const wk = wpKids();
    return send(res, 200, { alerts: !!(access.alerts && access.alerts[me.team]), list: Object.keys(access.keys).filter((id) => access.keys[id].team === me.team).map((id) => { const k = access.keys[id]; return { h: pkH(id), since: k.at, used: k.used, dev: k.dev || '', from: k.from || '', commish: !!k.commish, me: id === me.id, pk: pkOfDevice(id).length, wp: wk.has(id) }; }).sort((x, y) => String(y.used).localeCompare(String(x.used))) });
  }
  if (route === 'device/out' && req.method === 'POST') {   // sign out one of my team's other devices (a phone left somewhere)
    const b = await body(req, 4096), id = Object.keys(access.keys).filter((i) => access.keys[i].team === me.team && pkH(i) === String(b.h || ''))[0];
    if (!id) return send(res, 404, { error: 'no such device on your team (it may have signed out already)' });
    // a lost phone: also the passkeys that came with it (added on it, or the one it signed in with), and a new alerts
    // topic (it was subscribed to the old one); the team's other phones subscribe to the new topic
    let np = 0, topic = false;
    if (b.passkeys) pkOfDevice(id).forEach((x) => { delete access.passkeys[x]; np++; });
    if (b.topic && access.alerts && access.alerts[me.team]) { Object.assign(access.alerts[me.team], { topic: 'dp-' + rand(18), at: new Date().toISOString() }); topic = true; }
    const dev = access.keys[id].dev; delete access.keys[id];
    saveKeys(); record(req, { ev: id === me.id ? 'signed out' : 'signed out a device', team: me.team, dev, n: 1, passkeys: np || undefined, topic: topic || undefined }); dropRevoked();
    return send(res, 200, { ok: true, passkeys: np, topic });
  }
  if (route === 'passkeys') {   // my team's passkeys (who added them, from which device, last used)
    const po = pageOrigin(req);   // a same-origin GET carries no Origin: then the site is the address the request was sent to
    const site = po.err ? String((TRUST_PROXY && String(req.headers['x-forwarded-host'] || '').split(',')[0].trim()) || req.headers.host || '').replace(/:\d+$/, '').toLowerCase() : po.rp;
    return send(res, 200, { list: pkOf(me.team).map((id) => { const k = access.passkeys[id]; return { h: pkH(id), at: k.at, used: k.used || null, dev: k.dev || '', commish: !!k.commish, site: k.rp, here: site === k.rp, mine: pkOfDevice(me.id).indexOf(id) >= 0 }; }), pin: !!access.pins[me.team] });
  }
  if (route === 'passkey/new' && req.method === 'POST') {   // adding a passkey: the options for navigator.credentials.create
    const b = await body(req, 4096), po = pageOrigin(req), pin = access.pins[me.team], dk = 'dev:' + me.id;
    if (po.err) return send(res, 400, { error: po.err });
    if (pin) {   // a borrowed, signed-in phone can't quietly add a passkey of its own: the team's PIN is asked
      const lim = pinLimited(dk, me.team); if (lim) return send(res, 429, { error: lim });
      if (!b.pin) return send(res, 401, { error: 'type your team\'s PIN to add a passkey', needPin: true });
      if (!same(pinHash(b.pin, pin.salt), pin.hash)) { pinFailed(dk, me.team); record(req, { ev: 'passkey add failed', team: me.team, why: 'wrong PIN' }); return send(res, 403, { error: 'that isn\'t the team\'s PIN', needPin: true }); }
    }
    const mine = pkOf(me.team);
    if (mine.length >= 20) return send(res, 400, { error: 'your team has 20 passkeys: remove some first' });
    const label = String(b.label || me.team).replace(/[\u0000-\u001f<>]/g, '').slice(0, 50) || me.team;
    const challenge = pkNew({ kind: 'reg', origin: po.origin, rp: po.rp, kid: me.id });
    if (!challenge) return send(res, 503, { error: 'The server is busy with sign-ins just now: try again in a few minutes' });
    return send(res, 200, { options: PK.regOptions({ challenge, rp: po.rp, rpName: L.name || 'Dynasty Puck', userName: label + (me.commish ? ' (commissioner)' : ''), displayName: label + ' · ' + (L.name || 'Dynasty Puck'), exclude: mine.filter((id) => access.passkeys[id].rp === po.rp) }) });
  }
  if (route === 'passkey/add' && req.method === 'POST') {
    const b = await body(req, 16384), ch = pkTake(b, 'reg');
    if (!ch || ch.kid !== me.id) return send(res, 400, { error: 'that passkey request expired (5 minutes) or was already used: start again' });
    let v; try { v = PK.verifyRegistration(b, ch); } catch (e) { record(req, { ev: 'passkey add failed', team: me.team, why: e.message }); return send(res, 400, { error: 'The passkey wasn\'t added: ' + e.message }); }
    if (access.passkeys[v.id]) return send(res, 409, { error: 'that passkey is already on the server' });
    access.passkeys[v.id] = { team: me.team, commish: !!me.commish, rp: ch.rp, alg: v.alg, jwk: v.jwk, count: v.count, uv: v.uv, at: new Date().toISOString(), used: null, dev: String(me.dev || '').slice(0, 60), kid: me.id };
    saveKeys(); record(req, { ev: 'passkey added', team: me.team, dev: String(me.dev || '').slice(0, 60) });
    return send(res, 200, { ok: true, h: pkH(v.id), n: pkOf(me.team).length });
  }
  if (route === 'passkey/remove' && req.method === 'POST') {
    const b = await body(req, 4096), id = pkOf(me.team).filter((i) => pkH(i) === String(b.h || ''))[0];
    if (!id) return send(res, 404, { error: 'no such passkey on your team' });
    const dev = access.passkeys[id].dev; delete access.passkeys[id];
    saveKeys(); record(req, { ev: 'passkey removed', team: me.team, dev });
    return send(res, 200, { ok: true, n: pkOf(me.team).length });
  }
  if (route === 'pin' && req.method === 'POST') {
    const b = await body(req, 4096), cur = access.pins[me.team], pin = String(b.pin || ''), dk = 'dev:' + me.id;
    const lim = pinLimited(dk, me.team); if (lim) return send(res, 429, { error: lim });
    if (cur && (!b.old || !same(pinHash(b.old, cur.salt), cur.hash))) { pinFailed(dk, me.team); record(req, { ev: 'PIN change failed', team: me.team }); return send(res, 403, { error: b.old ? 'that isn\'t the current PIN' : 'type your current PIN to change it' }); }
    if (!pin) { delete access.pins[me.team]; saveKeys(); record(req, { ev: 'PIN removed', team: me.team }); return send(res, 200, { ok: true, pin: false }); }
    if (pin.length < 4 || pin.length > 12) return send(res, 400, { error: 'a PIN is 4 to 12 characters' });
    const salt = rand(12); access.pins[me.team] = { salt, hash: pinHash(pin, salt), at: new Date().toISOString() }; saveKeys();
    record(req, { ev: cur ? 'PIN changed' : 'PIN set', team: me.team });
    return send(res, 200, { ok: true, pin: true });
  }
  if (route === 'signout' && req.method === 'POST') {
    const b = await body(req, 4096); let n = 0;
    Object.keys(access.keys).forEach((id) => { if (id === me.id || (b.all && access.keys[id].team === me.team)) { delete access.keys[id]; n++; } });
    if (b.all && access.alerts) delete access.alerts[me.team];   // a lost phone stops getting the team's alerts too
    let np = 0, ne = 0; if (b.all) pkOf(me.team).forEach((id) => { delete access.passkeys[id]; np++; });   // and its passkeys stop working
    if (b.all) emailsOf(me.team).forEach((h) => { delete access.emails[h]; ne++; });   // and its sign-in emails (one may be a stranger's)
    saveKeys(); record(req, { ev: b.all ? 'signed out every device' : 'signed out', team: me.team, n, passkeys: np || undefined, emails: ne || undefined }); dropRevoked();
    return send(res, 200, { ok: true, n, passkeys: np, emails: ne });
  }
  if (route === 'security') {
    if (!me.commish) return send(res, 403, { error: 'commissioner only' });
    const teams = {};
    Object.values(access.codes).forEach((c) => { if (!c.cm) { teams[c.team] = teams[c.team] || { devices: [] }; teams[c.team].codeAt = c.at || ''; } });
    const wk = wpKids();
    Object.keys(access.keys).forEach((id) => { const k = access.keys[id]; (teams[k.team] = teams[k.team] || { devices: [] }).devices.push({ since: k.at, used: k.used, dev: k.dev || '', from: k.from || '', commish: !!k.commish, wp: wk.has(id) }); });
    Object.keys(teams).forEach((t) => { teams[t].pin = !!access.pins[t]; teams[t].passkeys = pkOf(t).length; teams[t].emails = emailsOf(t).filter((h) => access.emails[h].ok).length; });
    let log = [];
    try { log = fs.readFileSync(F_SIGN, 'utf8').trim().split('\n').slice(-200).reverse().map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean); } catch (e) { /* none yet */ }
    return send(res, 200, { teams, log, keyDays: KEY_DAYS, backup: bkStat, mailSent: mailStat.sent, mailFailed: mailStat.failed, mailErr: mailStat.err || undefined });
  }
  if (route === 'backups') {   // the server's backups, newest first, to go back to one (commissioner)
    if (!me.commish) return send(res, 403, { error: 'commissioner only' });
    const BK = path.join(DIR, 'backups');
    return send(res, 200, { v: L.v, restored: L.restored || null, list: backupsByTime().reverse().map((f) => { const st = fs.statSync(path.join(BK, f)); return { file: f, v: +((f.match(/league-v(\d+)/) || [])[1] || 0), at: st.mtime.toISOString(), kb: Math.max(1, Math.round(st.size / 1024)), before: /-before-restore\.json$/.test(f) }; }) });
  }
  if (route === 'restore' && req.method === 'POST') {   // go back to one: the commissioner signed in, and the setup key
    if (!me.commish) return send(res, 403, { error: 'commissioner only' });
    const ip = place(req), lim = limited(ip);
    if (lim) { record(req, { ev: 'restore blocked', team: me.team, why: 'too many wrong keys' }); return send(res, 429, { error: lim }); }
    const b = await body(req, 4096);
    if (!setupOk(b.key)) { failed(ip); record(req, { ev: 'restore failed', team: me.team, why: 'wrong setup key' }); return send(res, 403, { error: 'wrong setup key (printed when the league server was first started; a lost one: start the server once with --new-setup-key)' }); }
    const got = backupFile(String(b.file || ''));
    if (!got) return send(res, 404, { error: 'no such backup on the server' });
    if (got.bad) return send(res, 400, { error: got.f + ' is ' + got.bad });
    const r = restoreFrom(got.x, got.f, got.at);
    record(req, { ev: 'league restored', team: me.team, file: got.f, from: r.from, v: r.v });
    broadcast({ v: r.v, reset: true });   // every open app takes the whole league again (its version is behind now)
    return send(res, 200, { ok: true, v: r.v, from: r.from, file: got.f, held: r.held });
  }
  if (route === 'reissue' && req.method === 'POST') {
    if (!me.commish) return send(res, 403, { error: 'commissioner only' });
    const b = await body(req, 4096), cmc = b.team === '_commish', pick = (h) => cmc ? !!access.codes[h].cm : access.codes[h].team === String(b.team || '') && !access.codes[h].cm;
    const old = Object.keys(access.codes).filter(pick)[0];
    if (!old) return send(res, 400, { error: 'no such team' });
    const was = access.codes[old], t = was.team;
    delete access.codes[old];
    const code = joinCode(); access.codes[codeKey(code)] = Object.assign({}, was, { at: new Date().toISOString() });
    let n = 0;
    if (b.signOut) Object.keys(access.keys).forEach((id) => { if (access.keys[id].team === t && id !== me.id) { delete access.keys[id]; n++; } });
    const alertsOff = !!(b.signOut && !cmc && access.alerts && access.alerts[t]);
    if (alertsOff) delete access.alerts[t];
    let np = 0, ne = 0; if (b.signOut) pkOf(t).forEach((id) => { if (!cmc || access.passkeys[id].commish) { delete access.passkeys[id]; np++; } });
    if (b.signOut) emailsOf(t).forEach((h) => { if (!cmc || access.emails[h].commish) { delete access.emails[h]; ne++; } });
    if (b.clearPin && !cmc) delete access.pins[t];
    saveKeys(); record(req, { ev: 'new join code', team: t, by: me.team, signedOut: n, passkeysRemoved: np || undefined, emailsRemoved: ne || undefined, alertsOff: alertsOff || undefined, pinCleared: !!b.clearPin && !cmc, cm: cmc ? 1 : undefined }); dropRevoked();
    return send(res, 200, { ok: true, team: t, code, signedOut: n, passkeysRemoved: np, emailsRemoved: ne, alertsOff });
  }
  if (route === 'feedkey') {   // the key the nightly build reads the feed with: shown once, stored as a hash
    if (!me.commish) return send(res, 403, { error: 'commissioner only' });
    if (req.method !== 'POST') return send(res, 200, { on: !!(access.feed && access.feed.hash), at: access.feed ? access.feed.at : null, used: access.feed ? access.feed.used || null : null });
    const b = await body(req, 4096);
    if (b.off) { delete access.feed; saveKeys(); record(req, { ev: 'feed key removed', team: me.team }); return send(res, 200, { ok: true, on: false }); }
    const k = rand(24); access.feed = { hash: sha(k), at: new Date().toISOString() }; saveKeys();
    record(req, { ev: 'feed key made', team: me.team });
    return send(res, 200, { ok: true, on: true, key: k, at: access.feed.at });
  }
  if (route === 'export') {   // the commissioner's copy of the league (other teams' max bids and queues stay out)
    if (!me.commish) return send(res, 403, { error: 'commissioner only' });
    record(req, { ev: 'league downloaded', team: me.team, v: L.v });
    return send(res, 200, { kind: 'dynasty-puck-league', name: L.name, v: L.v, at: new Date().toISOString(), setupAt: L.setupAt, doc: docFor(L.doc, me.team, true) });
  }
  if (route === 'doc') return send(res, 200, { v: L.v, doc: docFor(L.doc, me.team, me.commish), name: L.name, now: Date.now(), clock: clockStat.mode, priv: privOn(), me: { team: me.team, commish: !!me.commish } });
  if (route === 'watch') {   // the team's watch list, shared by its devices: GET it, or POST {add: [ids], del: [ids]}
    access.watch = access.watch || {};
    if (req.method !== 'POST') return send(res, 200, { ids: watchOf(me.team) });
    const b = await body(req, 16384), add = Array.isArray(b.add) ? b.add.filter(okPid).slice(0, WATCH_MAX) : [], del = Array.isArray(b.del) ? b.del.filter(okPid) : [];
    const cur = watchOf(me.team), set = new Set(cur); del.forEach((id) => set.delete(id)); add.forEach((id) => set.add(id));
    if (set.size > WATCH_MAX) return send(res, 400, { error: 'a watch list holds at most ' + WATCH_MAX + ' players' });
    const ids = Array.from(set);
    if (ids.join() !== cur.join()) {
      if (ids.length) access.watch[me.team] = ids; else delete access.watch[me.team];
      // a player starred now who is already on waivers or a trading block doesn't buzz for it: only what comes after
      quietSync(me.team);
      saveKeys();
    }
    return send(res, 200, { ids });
  }
  if (route === 'alerts') {
    if (req.method !== 'POST') return send(res, 200, alertView(me.team));
    const b = await body(req, 4096);
    if (b.mute) {   // what reaches the team's phone and its email, by kind
      const pick = (x) => (Array.isArray(x) ? KINDS.filter((k) => x.indexOf(k) >= 0) : []);
      access.prefs = access.prefs || {}; const cur = access.prefs[me.team] || {};   // a channel not sent keeps its choices
      access.prefs[me.team] = { push: 'push' in b.mute ? pick(b.mute.push) : cur.push || [], mail: 'mail' in b.mute ? pick(b.mute.mail) : cur.mail || [] };
      saveKeys(); record(req, { ev: 'alert choices changed', team: me.team });
      return send(res, 200, alertView(me.team));
    }
    if (!NTFY || !CLOCK) return send(res, 409, { error: 'this league server doesn\'t send phone alerts (it runs with --ntfy for that)' });
    access.alerts = access.alerts || {};
    let a = access.alerts[me.team];
    if (b.test) {
      if (!a) return send(res, 409, { error: 'turn alerts on first' });
      if (a.tested && Date.now() - a.tested < 10000) return send(res, 429, { error: 'one test every 10 seconds' });
      a.tested = Date.now();
      let nm = me.team; try { nm = CLOCK.app().U.teamName(me.team) || nm; } catch (e) { /* the code then */ }
      const ok = await ntfySend(alertMsg(a, { ic: '✅', t: 'Test alert for ' + nm + ': you\'re all set', href: '#/app', now: 0 }));
      return send(res, ok ? 200 : 502, ok ? { ok: true } : { error: 'the alert server didn\'t take it (' + pushStat.err + ')' });
    }
    if (b.on === false) { if (a) { delete access.alerts[me.team]; saveKeys(); record(req, { ev: 'phone alerts off', team: me.team }); } return send(res, 200, alertView(me.team)); }
    if (b.on || b.renew) {
      if (!a || b.renew) {
        const was = !!a; let sent = [], abbr = '';
        try { abbr = String(CLOCK.app().U.teamAbbr(me.team) || '').slice(0, 6); } catch (e) { /* no abbreviation then */ }
        try { sent = Array.from(new Set(teamNotes(me.team).map(pushKey))); } catch (e) { /* the clock will try again */ }
        // what is already in the bell doesn't buzz when alerts start: only what comes after
        a = access.alerts[me.team] = { topic: 'dp-' + rand(18), at: new Date().toISOString(), sent, abbr };
        record(req, { ev: was ? 'phone alerts: new topic' : 'phone alerts on', team: me.team });
      }
      const site = okSite(b.site); if (site) a.site = site;
      saveKeys();
      return send(res, 200, alertView(me.team));
    }
    return send(res, 400, { error: 'send on, renew or test' });
  }
  if (route === 'webpush') {   // notifications on this device (Web Push): the key to subscribe with, on, off, test
    if (req.method !== 'POST') return send(res, 200, wpView(me));
    const b = await body(req, 8192);
    if (!wpOn()) return send(res, 409, { error: 'this league server doesn\'t send notifications (it needs the league clock running)' });
    access.wp = access.wp || {};
    let w = access.wp[me.team];
    if (b.off) {   // this device (or, with all, every device of the team)
      const n0 = w ? (w.subs || []).length : 0;
      if (w) { w.subs = (w.subs || []).filter((x) => !(b.all ? true : x.kid === me.id || (typeof b.endpoint === 'string' && x.endpoint === b.endpoint))); if (!w.subs.length) delete access.wp[me.team]; saveKeys(); }
      // a line in the sign-in log only when something was on (sending "off" over and over mustn't push the log's
      // older lines off the commissioner's Security card)
      if (w && w.subs.length < n0) record(req, { ev: b.all ? 'notifications off on every device' : 'notifications off on a device', team: me.team });
      return send(res, 200, wpView(me));
    }
    if (b.test) {
      const mine = wpLive(me.team).filter((x) => x.kid === me.id)[0];
      if (!mine) return send(res, 409, { error: 'turn notifications on for this device first' });
      // by the device's sign-in, not the subscription: turning notifications on again doesn't reset it
      if (Date.now() - (wpTested.get(me.id) || 0) < 10000) return send(res, 429, { error: 'one test every 10 seconds' });
      wpTested.set(me.id, Date.now()); mine.tested = Date.now();
      let nm = me.team; try { nm = CLOCK.app().U.teamName(me.team) || nm; } catch (e) { /* the code then */ }
      const r = await WP.send(mine, wpMsg(me.team, { ic: '✅', t: 'Test notification for ' + nm + ': you\'re all set', href: '#/app-net', now: 1 }), { keys: wpKeys(), subject: WP_SUBJECT, urgent: true });
      if (r.ok) { wpStat.sent++; return send(res, 200, { ok: true }); }
      wpStat.failed++; wpStat.err = (r.err || 'push service answered ' + r.status).slice(0, 160);
      if (r.gone) {   // read again after the wait: another device may have turned its own on (or all off) meanwhile
        const w2 = access.wp[me.team];
        if (w2) { w2.subs = (w2.subs || []).filter((x) => x.endpoint !== mine.endpoint); if (!w2.subs.length) delete access.wp[me.team]; saveKeys(); }
        return send(res, 410, { error: 'this device\'s subscription has ended: turn notifications on again', gone: true });
      }
      return send(res, 502, { error: 'the push service didn\'t take it (' + wpStat.err + ')' });
    }
    if (b.sub) {
      const sub = WP.okSub(b.sub, WP_HOSTS);
      if (!sub) return send(res, 400, { error: 'that isn\'t a subscription from a browser\'s push service' });
      const tl = (wpSubLog.get(me.id) || []).filter((t) => Date.now() - t < 6e4);
      if (tl.length >= 10) return send(res, 429, { error: 'too many tries: wait a minute' });
      tl.push(Date.now()); wpSubLog.set(me.id, tl);
      // a push address already on the server moves only with its own keys (a browser subscribing again sends the same
      // ones): knowing another device's address isn't enough to take its notifications away
      const same = [].concat.apply([], Object.keys(access.wp).map((t) => access.wp[t].subs || [])).filter((x) => x.endpoint === sub.endpoint);
      if (same.some((x) => x.keys.p256dh !== sub.keys.p256dh || x.keys.auth !== sub.keys.auth)) return send(res, 409, { error: 'that push address is already in use by another device' });
      const again = w && (w.subs || []).some((x) => x.kid === me.id && x.endpoint === sub.endpoint);
      if (!w) {   // what is already in the bell doesn't buzz when notifications start: only what comes after
        let sent = [], abbr = '';
        try { sent = Array.from(new Set(teamNotes(me.team).map(pushKey))); } catch (e) { /* the clock will try again */ }
        try { abbr = String(CLOCK.app().U.teamAbbr(me.team) || '').slice(0, 6); } catch (e) { /* no abbreviation then */ }
        w = access.wp[me.team] = { subs: [], sent, abbr };
      }
      // one subscription per device; the same subscription moving to another sign-in leaves the old one
      w.subs = (w.subs || []).filter((x) => x.kid !== me.id && x.endpoint !== sub.endpoint);
      w.subs.push(Object.assign(sub, { kid: me.id, at: new Date().toISOString() }));
      if (w.subs.length > WP_MAX) w.subs = w.subs.slice(-WP_MAX);   // the oldest goes
      // the same push address on another team (a shared computer signed in as another team): only the latest team
      Object.keys(access.wp).forEach((t) => { if (t !== me.team) { const o = access.wp[t]; o.subs = (o.subs || []).filter((x) => x.endpoint !== sub.endpoint); if (!o.subs.length) delete access.wp[t]; } });
      saveKeys(); if (!again) record(req, { ev: 'notifications on for a device', team: me.team, host: new URL(sub.endpoint).host });
      return send(res, 200, wpView(me));
    }
    return send(res, 400, { error: 'send sub, off or test' });
  }
  if (route === 'who') {
    const on = {}; clients.forEach((cl) => { on[cl.team] = (on[cl.team] || 0) + 1; });
    const joined = {}; Object.values(access.keys).forEach((t) => { joined[t.team] = true; });
    return send(res, 200, { joined: Object.keys(joined), online: on });
  }
  if (route === 'log') {
    const n = Math.min(500, +url.searchParams.get('n') || 100);
    // another team's max bids or queue: only that a private part changed, not which player
    const shown = (o) => { const ab = privOn() && (o.p || []).length >= 2 ? privOf(o.p) : null; return ab && String(o.p[2]) !== me.team ? ab.join('.') + ' (private)' : pathStr(o.p); };
    // another team's private move (a claim, an offer, a max bid, its queue): not even that it happened, for a manager
    const hid = (c) => privOn() && c.pv && !me.commish && c.team !== me.team;
    return send(res, 200, recent.slice(-n).reverse().filter((c) => !hid(c)).map((c) => ({ v: c.v, at: c.at, team: c.team, label: c.label, n: c.ops.length, paths: c.ops.slice(0, 6).map((o) => o.o + ' ' + shown(o)) })));
  }
  if (route === 'commit' && req.method === 'POST') {
    const b = await body(req, 8e6);
    if (!Array.isArray(b.ops) || typeof b.base !== 'number') return send(res, 400, { error: 'send base and ops' });
    if (b.ops.length > 5000 || !b.ops.every(SYNC.okOp)) return send(res, 400, { error: 'bad change' });
    if (!b.ops.length) return send(res, 200, { v: L.v, rebased: b.base !== L.v });
    if (b.ops.some((o) => protoKey(o.v, 0))) return send(res, 400, { error: 'bad change' });
    if (!me.commish && b.ops.some((o) => (o.p || [])[0] === 'set' || !(o.p || []).length)) return send(res, 403, { error: 'Not saved: only the commissioner can change league settings.', rule: true });
    if (!me.commish && b.ops.some((o) => PERSONAL[(o.p || [])[0]])) return send(res, 400, { error: 'bad change: that part is kept on each device, not in the league' });
    // a manager's move is small (the whole league log or board at most): megabytes from one team would go to every app
    if (!me.commish && JSON.stringify(b.ops).length > 1.5e6) return send(res, 413, { error: 'Not saved: that change is too big.', rule: true });
    if (b.base > L.v) return send(res, 409, { v: L.v, error: 'ahead of the server', resync: true });
    const since = recent.filter((c) => c.v > b.base);
    if (b.base < L.v && (!recent.length || recent[0].v > b.base + 1)) return send(res, 409, { v: L.v, error: 'too far behind', resync: true });
    for (const c of since) {
      const hit = SYNC.conflicts(b.ops, c.ops);
      if (hit && c.team !== me.team) return send(res, 409, { v: L.v, error: 'conflict', mine: pathStr(hit.mine), theirs: pathStr(hit.theirs), by: c.team, label: privOn() && c.pv && !me.commish ? '' : c.label || '' });
      if (hit) return send(res, 409, { v: L.v, error: 'conflict with your own earlier change', resync: true });
    }
    if (!me.commish) {   // stand-ins for other teams' private items: the real ones back in their places
      const u = unhide(b.ops, me.team);
      if (u.err) { record(req, { ev: 'change refused', team: me.team, why: u.err, paths: b.ops.slice(0, 8).map((o) => o.o + ' ' + pathStr(o.p)).join('; ').slice(0, 300) }); return send(res, 403, { v: L.v, error: 'Not saved: ' + u.err + '.', rule: true }); }
      b.ops = u.ops; b.label = serverLabel(b.ops);
    }
    if (RULES && !me.commish) {   // the league's rules, again, on the league as it would be after this change
      const t0 = Date.now(); let why = '';
      try { why = RULES.check(L.doc, SYNC.apply(SYNC.clone(L.doc), b.ops), me.team, PREV && PREV.v === L.v ? PREV : null); }
      catch (e) { why = 'the server could not check this change (' + String(e.message || e).slice(0, 120) + ')'; console.error('rule check:', e.stack || e); }
      ruleStat.checked++; ruleStat.ms = Date.now() - t0;
      if (why) { ruleStat.refused++; record(req, { ev: 'change refused', team: me.team, why: String(why).slice(0, 160), paths: b.ops.slice(0, 8).map((o) => o.o + ' ' + pathStr(o.p)).join('; ').slice(0, 300) }); return send(res, 403, { v: L.v, error: 'Not saved: ' + why + '.', rule: true }); }
    }
    const st0 = {}; (L.doc.trades || []).forEach((tr) => { st0[tr.id] = tr.status; });
    accept(me.team, b.label, b.cid, b.ops);
    const v0 = L.v;
    // a deal just accepted (or done): other teams' open offers with the same players or picks close (the manager who
    // accepted can't see those offers)
    const now = (L.doc.trades || []).filter((tr) => (tr.status === 'review' || tr.status === 'done') && st0[tr.id] !== tr.status).map((tr) => tr.id);
    if (CLOCK && now.length) {
      try { const r = CLOCK.run(L.doc, 'clash', now); if (r) accept('clock', 'League clock: ' + r.did.join('; '), 'clock', r.ops); } catch (e) { console.error('offer clash:', e.stack || e); }
    }
    // an auction move: the other teams' standing max bids answer now (they are private, so only the server can)
    if (CLOCK && b.ops.some((o) => (o.p || [])[0] === 'au')) {
      try { const r = CLOCK.run(L.doc, 'proxy'); if (r) accept('clock', 'League clock: ' + r.did.join('; '), 'clock', r.ops); } catch (e) { console.error('max bids:', e.stack || e); }
    }
    return send(res, 200, { v: v0, rebased: since.length > 0 });
  }
  if (route === 'events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'Access-Control-Allow-Origin': ORIGIN });
    const since = +url.searchParams.get('since') || 0;
    res.write('retry: 3000\n\n');
    if (since < L.v) {
      const miss = recent.filter((c) => c.v > since), view = miss.map((c) => changeFor(c, me.team, me.commish, false));
      if (!miss.length || miss[0].v !== since + 1 || view.some((c) => !c)) res.write('event: resync\ndata: {"v":' + L.v + '}\n\n');
      else view.forEach((c) => res.write('id: ' + c.v + '\nevent: change\ndata: ' + JSON.stringify(c) + '\n\n'));
    }
    const cl = { res, team: me.team, commish: !!me.commish, kid: me.id };
    const same = (k) => [...clients].filter((c) => c[k] === cl[k]);
    [['kid', 6], ['team', 40]].forEach(([k, max]) => { const a = same(k); a.slice(0, Math.max(0, a.length - max + 1)).forEach((c) => { try { c.res.end(); } catch (e) { /* closed */ } clients.delete(c); }); });
    clients.add(cl); presence();
    req.on('close', () => { clients.delete(cl); presence(); });
    return;
  }
  return send(res, 404, { error: 'no such API' });
}

// --restore <backup | latest | path to a copy>: go back to a copy with the server stopped (league.json can't be read, or
// nobody can open the app), then start the server as usual. A file name in backups/ (the commissioner's 💾 Backups list),
// "latest" (the newest one), or a copy kept elsewhere (an off-machine backup, a commissioner's download). Every team's
// codes and devices stay. On a new machine with no codes yet, start the server and set the league up from the copy
// on the Shared league page instead (every team gets a code then).
try { load(); } catch (e) {
  if (!RESTORE) { console.error('The league data in ' + DIR + ' can\'t be read (' + e.message + ').\nIf league.json is the broken file, go back to the newest backup with --restore latest (the broken file is kept), then start the server again.'); process.exit(1); }
  if (fs.existsSync(F_STATE)) { const bad = path.join(DIR, 'backups', 'league-unreadable-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json.bad'); fs.renameSync(F_STATE, bad); console.log('league.json couldn\'t be read (' + e.message + '): kept as ' + bad); }
  L = { v: 0, doc: null, name: '', setupAt: null };
  if (fs.existsSync(F_LOG)) {   // the version the apps were at, so the restored league comes in above it
    fs.readFileSync(F_LOG, 'utf8').split('\n').forEach((line) => { try { const c = JSON.parse(line); if (+c.v > L.v) L.v = +c.v; } catch (x) { /* a torn line */ } });
  }
}
if (RESTORE) {
  let got = backupFile(RESTORE);
  if (!got && RESTORE !== 'latest' && fs.existsSync(RESTORE) && fs.statSync(RESTORE).isFile()) {
    let x = null; try { x = JSON.parse(fs.readFileSync(RESTORE, 'utf8')); } catch (e) { x = null; }
    got = leagueCopy(x) ? { f: path.basename(RESTORE), x, at: x.at || fs.statSync(RESTORE).mtime.toISOString() } : { f: RESTORE, bad: 'not a copy of a league' };
  }
  const quit = (msg) => { console.error(msg); process.exit(1); };
  if (!got) quit('No backup "' + RESTORE + '" in ' + path.join(DIR, 'backups') + ' (and no such file). The ones there, newest first:\n  ' + (backupsByTime().reverse().slice(0, 30).join('\n  ') || '(none)'));
  if (got.bad) quit(got.f + ' is ' + got.bad + '.');
  if (!Object.keys(access.codes).length) quit('This server has no join codes yet (a new machine?). Start it without --restore, open the Shared league page and set the league up from the saved copy ("a saved copy of the league"): every team gets a code then.');
  // a server still running on this folder would write its league over the restored one: refuse if the port is taken
  const probe = http.createServer();
  probe.once('error', () => quit('Port ' + PORT + ' is in use: stop the league server first (a running server would write over the restored league). If another program uses the port, give this command the --port of the league server.'));
  probe.listen(PORT, () => probe.close(() => {
    const was = L.v, r = restoreFrom(got.x, got.f, got.at);
    console.log('Restored ' + got.f + ' (version ' + r.from + ') as version ' + r.v + (was ? '; the league as it was (version ' + was + ') is kept in backups/' : '') + '.' +
      (got.x.kind === 'dynasty-puck-league' ? ' (A downloaded copy: other teams\' max bids and draft queues weren\'t in it.)' : '') + (r.held.length ? ' The ' + r.held.join(' and the ') + ' start' + (r.held.length > 1 ? '' : 's') + ' paused.' : '') +
      '\nCodes, devices, passkeys and messages are as they were. Start the server as usual; open apps reload the league when they reconnect.');
    process.exit(0);
  }));
}
if (!RESTORE) {
try {   // the newest backup already there: the daily one counts from it
  const lastF = backupsByTime().pop();
  if (lastF) Object.assign(bkStat, { last: fs.statSync(path.join(DIR, 'backups', lastF)).mtime.toISOString(), v: +((lastF.match(/league-v(\d+)/) || [])[1] || 0), file: lastF });
} catch (e) { /* none yet */ }
const server = http.createServer((req, res) => {
  let url; try { url = new URL(req.url, 'http://localhost'); } catch (e) { return send(res, 400, 'bad address'); }
  try {
    if (url.pathname.startsWith('/api/')) api(req, res, url).catch((e) => { try { send(res, 400, { error: e.message }); } catch (e2) { /* answered already */ } });
    else if (req.method === 'GET' || req.method === 'HEAD') serveFile(req, res, url);
    else send(res, 405, 'method not allowed');
  } catch (e) { console.error('request:', e.stack || e); try { send(res, 500, 'server error'); } catch (e2) { /* answered already */ } }
});
server.listen(PORT, () => {
  console.log('Dynasty Puck league server on http://localhost:' + PORT + '/#/app-net   (data in ' + DIR + ')');
  console.log(L.doc ? 'League "' + L.name + '" at version ' + L.v + (NEWKEY ? '. New setup key (for starting the league over; shown once): ' + access.setupKey : '') : 'Not set up yet. Commissioner setup key: ' + access.setupKey);
});
const stop = () => { snapshot(true); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
}
