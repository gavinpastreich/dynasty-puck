#!/usr/bin/env node
/* The real auction from somebody's own computer, for the days or weeks it takes (docs/AUCTION_AT_HOME.md has every step):

     node tools/auction-server/home.js --address https://dynasty-auction.tail1234.ts.net      the first time
     node tools/auction-server/home.js                                                        from then on: it remembers

   It runs server.js behind an address that stays (Tailscale Funnel, or a tunnel with a domain of one's own), starts it again if it stops, has it
   watch whether the league can reach it, copies the auction every minute to a folder elsewhere (--copy-to) and writes in plain words what happens,
   in the window and in host.log. The auction is kept in DynastyPuck/auction-<year> in the user's own folder, not beside the code: a newer download
   of the code goes on with it, and next summer starts in a new one.

   Options: --address <https://...>; --copy-to <folder> (a drive or cloud folder; "off" ends it); --from <folder> (go on with such a copy, on another
   computer); --port 8810; --dir <folder>; --site-url <the room's site>; --new-setup-key (set the auction up from the start). These do one thing and
   end, with the auction stopped: --new-commish-password, --restore latest (or a backup's name), --verify. A test night: test-night.js */
'use strict';
const { spawn, spawnSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
// ("D:\copy\" in a Windows window: the last \" arrives as part of the folder's name)
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] && !/^--/.test(argv[i + 1]) ? argv[i + 1].replace(/"+$/, '') : d; }, has = (k) => argv.includes(k);
const KNOWN = '--address --copy-to --from --port --dir --site-url --new-setup-key --new-commish-password --restore --verify --every-ms --copy-ms --check-outside --tick-ms --down-pause-secs'.split(' ');
const say = (x) => { console.log(x); try { fs.appendFileSync(path.join(DIR, 'host.log'), x.replace(/&key=\S+/g, '&key=...').replace(/^/gm, day(Date.now()) + '  ') + '\n'); } catch (e) { /* the window has it */ } };
const day = (t) => new Date(t).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } }, isAuction = (x) => !!(x && x.settings && Array.isArray(x.teams) && Array.isArray(x.log)), lastMove = (s) => (s.log.length ? s.log[s.log.length - 1].at : s.created || 0);
const bad = (x) => { console.log(x); process.exit(1); };
if (has('--help') || has('-h')) { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace(/^[\s\S]*?\/\* ?/, '').trim()); process.exit(0); }
{ const x = argv.find((y, i) => /^--/.test(y) && !KNOWN.includes(y)); if (x) bad('Not started: there is no option ' + x + '. What there is: node tools/auction-server/home.js --help'); }
if (+process.versions.node.split('.')[0] < 22) bad('This needs Node 22 or newer (you have ' + process.versions.node + '): https://nodejs.org');

// ---- the folder: this summer's, unless an auction that isn't over is in another one (the code's season moved on meanwhile)
const HOME = path.join(os.homedir(), 'DynastyPuck'), YEAR = 1 + parseInt(readJson(path.join(__dirname, '..', '..', 'config', 'league.json')).season, 10);
const DIR = path.resolve(arg('--dir', (() => {
  const own = path.join(HOME, 'auction-' + YEAR); if (fs.existsSync(path.join(own, 'state.json'))) return own;
  let l = []; try { l = fs.readdirSync(HOME).filter((x) => /^auction-\d{4}$/.test(x)).map((x) => path.join(HOME, x)); } catch (e) { /* none yet */ }
  return l.reverse().find((d) => { const s = readJson(path.join(d, 'state.json')); return isAuction(s) && s.status === 'live' && Date.now() - lastMove(s) < 60 * 864e5; }) || own;   // (one that last summer nobody ended doesn't count)
})())), BK = path.join(DIR, 'backups'), F_HOME = path.join(DIR, 'home.json'), SERVER = path.join(__dirname, 'server.js');
const SITE = arg('--site-url', 'https://gavinpastreich.github.io/dynasty-puck/').replace(/#.*$/, '').replace(/\/?$/, '/');

if (has('--new-commish-password') || has('--restore') || has('--verify')) {
  const r = spawnSync(process.execPath, [SERVER, '--dir', DIR].concat(has('--verify') ? ['--verify'] : has('--restore') ? ['--restore', arg('--restore', 'latest')] : ['--new-commish-password']), { stdio: 'inherit' });
  if (!r.status && !has('--verify')) console.log('Now start the auction again: the line without that option.');
  process.exit(r.status == null ? 1 : r.status);
}
const set = readJson(F_HOME) || {}, was = set.address;
if (has('--address')) { const x = arg('--address', '').trim(); set.address = (/^https?:\/\/[^/?#\s]+/i.exec(x) || [x])[0].toLowerCase(); }   // (copied from a window or a browser: often with a / or more behind it)
if (has('--copy-to')) { const c = arg('--copy-to', ''); if (!c) bad('--copy-to needs a folder after it, in quotes: --copy-to "D:\\auction copy"'); set.copyTo = c === 'off' ? '' : path.resolve(c); }
if (!/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?$/i.test(set.address || '') && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(set.address || ''))
  bad((set.address ? '"' + set.address + '" isn\'t an address that works here: it starts with https:// and has no blanks.' : 'One thing is missing: the address at which the league reaches this computer.') +
    ' Step 2 of docs/AUCTION_AT_HOME.md makes it. Then type, with yours:\n\n   node tools/auction-server/home.js --address https://dynasty-auction.tail1234.ts.net');
if (/\.trycloudflare\.com$/i.test(set.address)) bad('An address that ends in trycloudflare.com is gone at the next restart, and everybody would have to sign in again: fine for a test night, not for the real auction. Step 2 of docs/AUCTION_AT_HOME.md makes one that stays.');
if (set.copyTo && (set.copyTo === DIR || set.copyTo.startsWith(DIR + path.sep))) bad('--copy-to is the auction\'s own folder: pick one on another drive or in a cloud folder (OneDrive, Google Drive, Dropbox), so it\'s there when this computer isn\'t.');
const PORT = +arg('--port', set.port || 8810), LOCAL = 'http://127.0.0.1:' + PORT; if (has('--port')) set.port = PORT;
set.me = set.me || require('crypto').randomBytes(6).toString('hex');   // this computer, in the copy's folder: whose copy it is
const hello = async (u) => { try { const j = await (await fetch(u + '/api/hello', { signal: AbortSignal.timeout(8000) })).json(); return j && /^dynasty-puck-/.test(j.server) ? j : null; } catch (e) { return null; } };
const status = async () => { try { return await (await fetch(LOCAL + '/api/status', { signal: AbortSignal.timeout(8000) })).json(); } catch (e) { return null; } };
const until = async (f, ms) => { for (const t0 = Date.now(); Date.now() - t0 < ms && !stopping;) { const x = await f(); if (x) return x; await new Promise((r) => setTimeout(r, 400)); } return null; };
const link = (q) => SITE + '#/auction-setup?server=' + encodeURIComponent(set.address) + (q || '');

// ---- going on with a copy, on another computer (or on this one, repaired)
const stampOf = (f) => { const m = /^auction-(.{10})T(..)-(..)-(..)-(...)Z/.exec(f); return m ? Date.parse(m[1] + 'T' + m[2] + ':' + m[3] + ':' + m[4] + '.' + m[5] + 'Z') : 0; };
const copiesIn = (d) => { try { return fs.readdirSync(d).filter((f) => /^auction-.*\.json$/.test(f)).sort(); } catch (e) { return []; } };
let took = '', tookAt = 0;   // tookAt: when that copy was made
if (has('--from')) {
  let from = path.resolve(arg('--from', '')), l = []; try { l = fs.readdirSync(from).filter((x) => /^auction-\d{4}$/.test(x)).sort().reverse(); } catch (e) { /* no such folder */ }
  const d = [from, path.join(from, 'backups')].concat(l.map((x) => path.join(from, x)), l.map((x) => path.join(from, x, 'backups'))).find((x) => copiesIn(x).length);
  if (!arg('--from', '') || !d) bad('No copy of an auction in ' + from + '. It is the folder the other computer copied to (in it: files called auction-..., and access-copy.json). If it is in a cloud folder, wait until it is all here.');
  if (/^backups$/.test(path.basename(d))) from = path.dirname(d);   // (the auction's whole folder, brought along: it has the last moves too)
  const whole = readJson(path.join(from, 'state.json')), asNow = (s) => 'auction-' + new Date(Math.max(lastMove(s), stampOf(copiesIn(d).pop()) + 1)).toISOString().replace(/[:.]/g, '-') + '-v' + s.v + '-now.json';
  const good = isAuction(whole) ? asNow(whole) : copiesIn(d).reverse().find((f) => isAuction(readJson(path.join(d, f)))); if (!good) bad('The copies in ' + d + ' can\'t be read yet: in a cloud folder, wait until they are all here, then type the line again.');
  const copy = isAuction(whole) ? whole : readJson(path.join(d, good)), own = readJson(path.join(DIR, 'state.json'));
  if (isAuction(own) && lastMove(own) >= lastMove(copy)) bad('Nothing was changed: the auction on this computer (' + DIR + ') is newer than that copy. Its last move: ' + day(lastMove(own)) + ', the copy\'s: ' + day(lastMove(copy)) + '. To go on with it, leave out --from.');
  if (fs.existsSync(DIR)) { let to = DIR + '-before'; for (let i = 2; fs.existsSync(to); i++) to = DIR + '-before-' + i; fs.renameSync(DIR, to); if (isAuction(own)) took = 'The older auction that was on this computer is kept in ' + to + '.\n'; }
  fs.mkdirSync(BK, { recursive: true, mode: 0o700 });
  copiesIn(d).concat(['access-copy.json', 'alerts-copy.json']).forEach((f) => { try { fs.copyFileSync(path.join(d, f), path.join(BK, f)); } catch (e) { if (/^access/.test(f)) took += 'The copy has no access-copy.json: every team needs a new password (Commissioner, Teams).\n'; } });
  if (!has('--copy-to') && !isAuction(whole) && /^auction-\d{4}$/.test(path.basename(d))) set.copyTo = path.dirname(d);   // (this one's copies go there from now on, and the other computer sees it)
  if (copy === whole) fs.writeFileSync(path.join(BK, good), JSON.stringify(whole));
  tookAt = stampOf(good) || lastMove(copy); took += 'Going on with the copy of ' + day(tookAt) + '. What was bid after that is gone: tell the league.';
}
// somebody else went on with the copy while this computer was away: two rooms of one auction would each sell players
const elsewhere = () => { const d = set.copyTo && path.join(set.copyTo, path.basename(DIR)), h = d && readJson(path.join(d, 'host.json')); return h && h.me && h.me !== set.me ? h : null; };
const GONE = (h) => 'ANOTHER COMPUTER (' + h.name + ') RUNS THIS AUCTION NOW, since ' + day(h.at) + ', so this one doesn\'t. To take it back: stop it there with Ctrl+C, wait until the copy is here, then type\n\n   node tools/auction-server/home.js --from "' + set.copyTo + '"';
if (!took && elsewhere()) bad(GONE(elsewhere()));
fs.mkdirSync(BK, { recursive: true, mode: 0o700 });

// ---- the server: started, and started again when it stops by itself
let stopping = false, srv = null, tail = [], stops = [], quiet = true;
const kids = [];
function stop(code) { if (stopping) return; stopping = true; kids.concat(srv || []).forEach((k) => { try { k.kill('SIGTERM'); } catch (e) { /* gone */ } }); setTimeout(() => process.exit(code || 0), 700); }
process.on('SIGINT', () => { if (!stopping) say('\nStopped. Nobody can bid now; everything is kept. To go on, type the line again. (Off for more than a minute, the auction comes back paused.)'); stop(0); });
process.on('SIGTERM', () => stop(0)); process.on('SIGHUP', () => stop(0));   // (the window closed)
function run(extra) {
  const cloudflare = !/\.ts\.net(:\d+)?$/i.test(set.address);   // (Tailscale puts the visitor's address in X-Forwarded-For itself, whatever the visitor sent there; a Cloudflare tunnel has a header of its own)
  const args = [SERVER, '--port', String(PORT), '--host', '127.0.0.1', '--dir', DIR, '--site-url', SITE, '--origin', new URL(SITE).origin, '--trust-proxy', '--check-address', set.address];
  if (cloudflare) args.push('--ip-header', 'CF-Connecting-IP');
  ['--check-outside', '--tick-ms', '--down-pause-secs'].forEach((k) => { if (has(k)) args.push(k, arg(k, '')); });
  srv = spawn(process.execPath, args.concat(extra || []), { stdio: ['ignore', 'pipe', 'pipe'] }); let part = '';
  const line = (d) => { part += d; const l = part.split('\n'); part = l.pop(); l.filter((x) => x.trim()).forEach((x) => { tail = tail.concat([x]).slice(-12); if (!/^(Dynasty Puck auction server|Visitor addresses|Auction "|Alerts with the room|\s+\(the commissioner types|\s+(NEW )?SETUP KEY)/.test(x)) say((quiet ? '' : day(Date.now()) + '  ') + x.trim().replace(/ \(\d{4}-\d\d-\d\d \d\d:\d\d to \d\d:\d\d UTC\)/, '')); }); };
  srv.stdout.on('data', line); srv.stderr.on('data', line);
  srv.on('exit', (c) => {
    if (stopping) return; const t = tail.join('\n');
    if (/EADDRINUSE/.test(t)) { say('Another program on this computer uses port ' + PORT + '. If no other auction window is open, restart the computer and type the line again.'); return stop(1); }
    if (/Another auction server is running/.test(t)) { say('The auction is running already, in another window. Leave that one open; this one can be closed.'); return stop(1); }
    stops = stops.filter((x) => Date.now() - x < 6e5).concat([Date.now()]);
    if (stops.length > 5) { say('The auction\'s server stopped six times in ten minutes, so this doesn\'t start it any more. Nothing that was confirmed is lost. Restart the computer and type the line again; if that doesn\'t help, give Claude these lines:\n' + t); return stop(1); }
    say(day(Date.now()) + '  The auction\'s server stopped by itself (' + c + '). Starting it again.'); setTimeout(() => { if (!stopping) run(); }, 3000);
  });
}

// ---- the copy elsewhere: the auction as it is, every minute it changed, the timed backups of the last hours, the passwords' and alerts' files (as hashes)
let copied = 0, copiedV = '', copyErr = '';
function copyNow() {
  if (!set.copyTo) return;
  if (copied && elsewhere()) { say(GONE(elsewhere())); return stop(1); }
  try {
    const s = readJson(path.join(DIR, 'state.json')); if (!isAuction(s)) return;
    if (!fs.existsSync(set.copyTo)) fs.mkdirSync(set.copyTo, { recursive: true });
    const to = path.join(set.copyTo, path.basename(DIR)); fs.mkdirSync(to, { recursive: true });
    const put = (name, txt) => { const t = path.join(to, name + '.part'); fs.writeFileSync(t, txt); fs.renameSync(t, path.join(to, name)); }, there = copiesIn(to), k = s.v + '.' + (s._rn || 0) + '.' + (s.rid || 0);
    if (!copied) put('host.json', JSON.stringify({ me: set.me, name: os.hostname(), at: Date.now() }));
    if (k !== copiedV) put('auction-' + new Date().toISOString().replace(/[:.]/g, '-') + '-v' + s.v + '-now.json', JSON.stringify(s));
    copiesIn(BK).slice(-20).filter((f) => !there.includes(f)).forEach((f) => put(f, fs.readFileSync(path.join(BK, f), 'utf8')));
    ['access-copy.json', 'alerts-copy.json'].forEach((f) => { try { const x = fs.readFileSync(path.join(BK, f), 'utf8'); let y = ''; try { y = fs.readFileSync(path.join(to, f), 'utf8'); } catch (e) { /* not there yet */ } if (x !== y) put(f, x); } catch (e) { if (e.code !== 'ENOENT') throw e; } });
    const l = copiesIn(to), now = l.filter((f) => /-now\.json$/.test(f)); now.slice(0, -2).concat(l.filter((f) => !/-now\.json$/.test(f)).slice(0, -20)).forEach((f) => { try { fs.unlinkSync(path.join(to, f)); } catch (e) { /* the next time */ } });
    copiedV = k; copied = Date.now(); if (copyErr) say(day(copied) + '  The copy works again.'); copyErr = '';
  } catch (e) { if (copyErr !== (e.code || e.message)) { copyErr = e.code || e.message; say(day(Date.now()) + '  THE COPY DOESN\'T WORK (' + copyErr + '): ' + set.copyTo + '. The auction goes on. Is that drive plugged in, that folder there, and the disk not full? It tries again every minute.'); } }
}

// ---- this computer's clock, against the site's: the opening and the night's rest go by it
let clockOff = 0;
async function clockCheck() {
  try {
    const r = await fetch(SITE + 'manifest.json', { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(8000) }), off = Math.round((Date.now() - Date.parse(r.headers.get('date'))) / 60000); if (!isFinite(off)) return;
    if (Math.abs(off) >= 2 && off !== clockOff) say(day(Date.now()) + '  THIS COMPUTER\'S CLOCK IS ' + Math.abs(off) + ' MINUTES ' + (off > 0 ? 'FAST' : 'SLOW') + '. Players are still sold in the right order, but the opening and the night\'s rest come at the wrong time. Pause the auction, set the clock (' +
      ({ win32: 'Settings, Time & language, Date & time, Sync now', darwin: 'System Settings, General, Date & Time, "Set time and date automatically"' }[process.platform] || 'timedatectl set-ntp true') + '), then resume.');
    clockOff = off;
  } catch (e) { /* no internet: the server says so */ }
}

(async () => {
  const began = Date.now(), there = await hello(LOCAL);
  if (there) { console.log('The auction is running already, in another window. Leave that one open; this one can be closed.\n\nThe link for everybody:\n\n   ' + link()); process.exit(0); }
  try { fs.writeFileSync(F_HOME, JSON.stringify(set, null, 1)); } catch (e) { bad('Can\'t write in ' + DIR + ' (' + (e.code || e.message) + '): is the disk full?'); }
  if (process.platform === 'darwin') { const k = spawn('caffeinate', ['-is', '-w', String(process.pid)], { stdio: 'ignore' }); k.on('error', () => 0); kids.push(k); }   // (a Mac stays awake as long as this runs, its lid open)
  if (took) say(took);
  const ran = +(/^\d+/.exec((() => { try { return fs.readFileSync(path.join(DIR, 'alive'), 'utf8'); } catch (e) { return ''; } })()) || [0])[0];   // when it last ran here
  run(has('--new-setup-key') ? ['--new-setup-key'] : []);
  const h = await until(() => hello(LOCAL), 40000);
  if (!h) { if (!stopping) say('The auction\'s server didn\'t start. Restart the computer and type the line again; if that doesn\'t help, give Claude these lines:\n' + tail.join('\n')); return stop(1); }
  const ready = await until(() => hello(set.address), +arg('--every-ms', 0) ? 3000 : 20000), s = await status() || {}, key = (readJson(path.join(DIR, 'access.json')) || {}).setupKey;
  // (off for longer, it is paused a few seconds from now, once it knows that the league can reach it: said right away, not "is running")
  const off = ran && began - ran > Math.max(5, +arg('--down-pause-secs', process.env.AUCTION_DOWN_PAUSE_SECS || 60)) * 1000;
  const line = '─'.repeat(72), out = ['', line];
  if (!ready) out.push('NOBODY CAN REACH ' + set.address + ' YET. A new address can take ten minutes to work. Longer? Look at step 2 of docs/AUCTION_AT_HOME.md again. This window goes on trying and says when it works.', '');
  if (key) out.push((h.setup ? 'To set the auction up from the start' + (h.test ? ' (the real one, after the test)' : '') + ': sign in as the commissioner, then open this link' : 'Nothing is set up yet. Open this link') + '. It\'s only for you: it holds the setup key.', '', '   ' + link('&key=' + encodeURIComponent(key)));
  if (key && h.setup) out.push('');
  if (h.setup) {
    out.push((h.test ? 'The test "' : 'The auction "') + h.name + '" is ' + ({ setup: 'set up and not open yet', done: 'over: Results has everything' }[h.status] || (s.paused || off ? 'PAUSED. When people are back: Commissioner page, "Resume".' : 'running')) + (h.status === 'live' ? '' : '.'));
    if (took || (was && was !== set.address)) out.push('', 'Is ' + set.address + ' the address the league had before? Then nobody has to do anything. If it\'s a new one, send this to the group chat:', '', '   The auction room has moved. Open this link, pick your team and sign in with the same password as before: ' + link() + (took ? '\n   It is back to how it stood ' + day(tookAt) + ': check the players you lead and your max bids.' : ''));
    else out.push('', 'The link for everybody, the same as always (whoever was signed in still is):', '', '   ' + link());
  }
  out.push('', 'Keep this window open and the computer awake: without them the room stops for everyone. Ctrl+C stops it.', 'The auction is in  ' + DIR + (set.copyTo ? '\nand is copied to   ' + set.copyTo : '\nNO COPY IS MADE ELSEWHERE: if this computer breaks, the auction is lost. Steps 3 and 4 of docs/AUCTION_AT_HOME.md.'), line);
  if (stopping) return;
  say(out.join('\n')); quiet = false;
  copyNow(); clockCheck(); setInterval(copyNow, +arg('--copy-ms', 60000)); setInterval(clockCheck, 6 * 36e5);
  setInterval(async () => {
    const x = await status(); if (!x || stopping) return;   // (stopped: said already)
    say(day(Date.now()) + '  ' + (x.away ? 'NOBODY CAN REACH THE ROOM since ' + day(x.away) : x.status === 'live' && x.paused ? 'PAUSED: "Resume" is on the Commissioner page' : 'all is well') + (x.status === 'live' ? ' · ' + x.lots + ' up, ' + x.sold + ' sold' : '') + ' · ' + x.rooms + ' in the room' + (set.copyTo ? copyErr ? ' · THE COPY DOESN\'T WORK' : copied ? ' · copied' : '' : ''));
  }, +arg('--every-ms', 600000));
})();
