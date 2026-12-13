#!/usr/bin/env node
/* Dynasty Puck league server: lets the whole league share one copy of the fantasy app's league (staging prototype).
 *
 *   node tools/app-server/server.js [--port 8800] [--dir league-data] [--root .] [--origin *] [--no-clock] [--no-rules]
 *
 * The server runs the league's clocks itself (clock.js: waivers, review windows, the auction and draft rooms), checks
 * every manager's change against the league rules (guard.js) and keeps each team's max bids and draft queue private
 * (only that team's app gets them; the server answers max bids). --no-clock leaves the clocks to the open apps (and
 * then nothing can be private); --no-rules skips the rule check.
 *
 * Plain Node, nothing to install. It serves the site (so http://localhost:8800/#/app-net works) and a small API:
 *   POST /api/setup      {key, doc, name}         commissioner, once: start the league from the app's current sandbox;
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
 *   POST /api/signout    {all}                     forget this device's key (all: every device of my team)
 *   commissioner only:
 *   GET  /api/security                             every team's devices (no keys), PIN or not, the sign-in record
 *   POST /api/reissue    {team, signOut, clearPin} a new join code for a team (the old one stops working), and
 *                                                  optionally sign out all its devices and clear its PIN
 * Signed-in requests send "Authorization: Bearer <key>". Login safety in this prototype: join codes, device keys and
 * PINs are stored only as hashes (access.json never holds one that works); device keys expire 60 days after their last
 * use; join and PIN attempts are rate-limited per address and per team; every sign-in, failure, reissue and sign-out
 * is in the sign-in record (signins.jsonl, addresses shortened). Only the commissioner may change league settings
 * ("set"); everything is logged with the team that did it, so any move can be traced and reversed.
 *
 * What a production version would add (docs/APP_GOING_LIVE.md): HTTPS hosting, sign-in by email link instead of join
 * codes, notifications with the app closed, and nightly backups off the machine. */
'use strict';
const U_PIN = 'this team has a PIN: type it to join';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const SYNC = require(path.join(__dirname, '..', '..', 'assets', 'js', 'fx-sync.js'));

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const PORT = +arg('--port', process.env.PORT || 8800);
const ROOT = path.resolve(arg('--root', path.join(__dirname, '..', '..')));
const ROOT_REAL = fs.realpathSync(ROOT);
const DIR = path.resolve(arg('--dir', path.join(process.cwd(), 'league-data')));
const ORIGIN = arg('--origin', '*');
const TRUST_PROXY = process.argv.includes('--trust-proxy');   // behind a proxy that sets X-Forwarded-For (a host's HTTPS front)
const DAY = 864e5, KEY_DAYS = 60, KEY_MAX_DAYS = 365;          // device keys: 60 days from last use, a year at most
const KEEP = 2000;            // recent changes kept in memory for conflict checks and catch-up
fs.mkdirSync(path.join(DIR, 'backups'), { recursive: true });
const F_STATE = path.join(DIR, 'league.json'), F_LOG = path.join(DIR, 'changes.jsonl'), F_KEYS = path.join(DIR, 'access.json'), F_SIGN = path.join(DIR, 'signins.jsonl');

// ------------------------------------------------------------------ state: snapshot + change log replayed on start
let L = { v: 0, doc: null, name: '', setupAt: null };
// access: codes and device keys by their SHA-256 hash only. codes: hash -> {team, commish, at}; keys: hash -> {team,
// commish, at, used, dev}; pins: team -> {salt, hash}
let access = { ver: 2, setupKey: null, codes: {}, keys: {}, pins: {} };
const recent = [];   // {v, at, team, label, cid, ops}
const rand = (n) => crypto.randomBytes(n).toString('base64url');
const sha = (x) => crypto.createHash('sha256').update(String(x)).digest('hex');
const pinHash = (pin, salt) => crypto.scryptSync(String(pin), salt, 32).toString('hex');
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
function load() {
  if (fs.existsSync(F_KEYS)) access = JSON.parse(fs.readFileSync(F_KEYS, 'utf8'));
  if (access.ver !== 2) {   // an older file kept codes and keys in the clear: keep the codes (hashed), sign every device out
    const codes = {}; Object.keys(access.codes || {}).forEach((c) => { codes[sha(c)] = access.codes[c]; });
    access = { ver: 2, setupKey: access.setupKey, codes, keys: {}, pins: {} }; saveKeys();
  }
  if (!access.setupKey) { access.setupKey = rand(9); saveKeys(); }
  if (fs.existsSync(F_STATE)) L = JSON.parse(fs.readFileSync(F_STATE, 'utf8'));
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
function saveKeys() { const t = F_KEYS + '.tmp'; fs.writeFileSync(t, JSON.stringify(access, null, 1)); fs.renameSync(t, F_KEYS); }
let snapTimer = null;
function snapshot(now) {
  const write = () => { snapTimer = null; const t = F_STATE + '.tmp'; fs.writeFileSync(t, JSON.stringify(L)); fs.renameSync(t, F_STATE); };
  if (now) { if (snapTimer) clearTimeout(snapTimer); write(); return; }
  if (!snapTimer) snapTimer = setTimeout(write, 400);
}
function backup() {
  const f = path.join(DIR, 'backups', 'league-v' + L.v + '-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json');
  fs.writeFileSync(f, JSON.stringify(L));
  const all = fs.readdirSync(path.join(DIR, 'backups')).filter((x) => x.endsWith('.json')).sort();
  all.slice(0, Math.max(0, all.length - 30)).forEach((x) => fs.unlinkSync(path.join(DIR, 'backups', x)));
}

// a change goes in: the league moves to the next version, the change is logged, saved and sent to every open app
let PREV = null;   // the league before the last change and who made it (a manager may undo his own last change)
function accept(team, label, cid, ops) {
  PREV = { doc: SYNC.clone(L.doc), team, v: L.v + 1 };
  L.doc = SYNC.apply(L.doc, ops); L.v += 1;
  const c = { v: L.v, at: new Date().toISOString(), team, label: String(label || '').slice(0, 200), cid: String(cid || '').slice(0, 40), ops };
  fs.appendFileSync(F_LOG, JSON.stringify(c) + '\n');
  recent.push(c); if (recent.length > KEEP) recent.shift();
  snapshot(false); if (L.v % 200 === 0) backup();
  broadcast(c);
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
let lastDue = 0, clockBusy = false;
const DUE_MS = Math.max(500, +arg('--clock-due', 30000));   // how often waivers and review windows are looked at (tests: shorter)
function clockTick() {
  if (!CLOCK || !L.doc || clockBusy) return;
  const now = Date.now(), rooms = !!((L.doc.au && L.doc.au.run) || (L.doc.dr && L.doc.dr.run)), due = now - lastDue >= DUE_MS;
  if (!rooms && !due) return;
  clockBusy = true; const t0 = Date.now();
  try {
    if (due) lastDue = now;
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
// auction max bids and targets and its draft queue go only to that team (in /api/doc, the live stream, the catch-up and
// the log). With --no-clock the apps answer max bids themselves and need them all, so nothing is hidden.
const PRIV = [['au', 'mxT'], ['au', 'tgT'], ['dr', 'qT']];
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
const hasPriv = (c) => privOn() && (c.ops || []).some((o) => !(o.p || []).length || privOf(o.p));
const changeFor = (c, team) => (hasPriv(c) ? Object.assign({}, c, { ops: redactOps(c.ops, team) }) : c);

// ------------------------------------------------------------------ live stream
const clients = new Set();   // {res, team}
function broadcast(c) {
  const all = hasPriv(c) ? null : 'id: ' + c.v + '\nevent: change\ndata: ' + JSON.stringify(c) + '\n\n';
  clients.forEach((cl) => { try { cl.res.write(all || 'id: ' + c.v + '\nevent: change\ndata: ' + JSON.stringify(changeFor(c, cl.team)) + '\n\n'); } catch (e) { /* closed */ } });
}
function presence() {
  const on = {}; clients.forEach((cl) => { on[cl.team] = (on[cl.team] || 0) + 1; });
  const msg = 'event: who\ndata: ' + JSON.stringify(on) + '\n\n';
  clients.forEach((cl) => { try { cl.res.write(msg); } catch (e) { /* closed */ } });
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
function body(req, max) {
  return new Promise((ok, bad) => {
    const parts = []; let n = 0;
    req.on('data', (d) => { n += d.length; if (n > max) { bad(new Error('too large')); req.destroy(); } else parts.push(d); });
    req.on('end', () => { try { ok(parts.length ? JSON.parse(Buffer.concat(parts).toString('utf8')) : {}); } catch (e) { bad(new Error('bad JSON')); } });
    req.on('error', bad);
  });
}
function who(req) {
  const h = req.headers.authorization || '', tok = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!tok || tok.length > 200) return null;
  const id = sha(tok), k = access.keys[id];
  if (!k) return null;
  const now = Date.now();
  if (now - Date.parse(k.used || k.at) > KEY_DAYS * DAY || now - Date.parse(k.at) > KEY_MAX_DAYS * DAY) { delete access.keys[id]; saveKeys(); return null; }
  if (now - Date.parse(k.used || k.at) > 6 * 36e5) { k.used = new Date(now).toISOString(); saveKeys(); }   // last use, to the nearest few hours
  return Object.assign({ id }, k);
}
// ------------------------------------------------------------------ sign-in safety
// the address a request came from, shortened for the record (the last part dropped: enough to tell places apart)
function addr(req) {
  const xf = TRUST_PROXY ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() : '';
  return (xf || req.socket.remoteAddress || '').replace(/^::ffff:/, '');
}
const shortAddr = (a) => a.includes(':') ? a.split(':').slice(0, 3).join(':') + '::' : a.split('.').slice(0, 3).join('.') + '.x';
function record(req, e) {
  const line = Object.assign({ at: new Date().toISOString(), from: shortAddr(addr(req)), ua: String(req.headers['user-agent'] || '').slice(0, 90) }, e);
  fs.appendFile(F_SIGN, JSON.stringify(line) + '\n', () => {});
}
// failed join / PIN attempts: per address 8 in 15 minutes, per team 10 wrong PINs an hour, the whole server 200 in 15
const fails = { ip: new Map(), team: new Map(), all: [] };
const recentOf = (arr, ms) => arr.filter((t) => Date.now() - t < ms);
function limited(ip, team) {
  const a = recentOf(fails.ip.get(ip) || [], 15 * 6e4); fails.ip.set(ip, a);
  fails.all = recentOf(fails.all, 15 * 6e4);
  if (a.length >= 8) return 'Too many tries from here: wait 15 minutes';
  if (fails.all.length >= 200) return 'Too many failed sign-ins on this server just now: wait a few minutes';
  if (team) { const t = recentOf(fails.team.get(team) || [], 36e5); fails.team.set(team, t); if (t.length >= 10) return 'Too many wrong PINs for this team: wait an hour or ask the commissioner to reset it'; }
  return '';
}
function failed(ip, team) { (fails.ip.get(ip) || fails.ip.set(ip, []).get(ip)).push(Date.now()); fails.all.push(Date.now()); if (team) (fails.team.get(team) || fails.team.set(team, []).get(team)).push(Date.now()); }
setInterval(() => { fails.ip.forEach((v, k) => { if (!recentOf(v, 15 * 6e4).length) fails.ip.delete(k); }); }, 6e5).unref();
const tickets = new Map();   // one-use passes for the live stream: ticket -> {team, until}
function newKey(team, commish, dev) {
  const tok = rand(24), now = new Date().toISOString();
  access.keys[sha(tok)] = { team, commish: !!commish, at: now, used: now, dev: String(dev || '').slice(0, 60) };
  saveKeys(); return tok;
}
const pathStr = (p) => (p || []).join('.');
function serveFile(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const f = path.resolve(ROOT, '.' + rel);
  if (!f.startsWith(ROOT + path.sep) && f !== ROOT) return send(res, 403, 'forbidden');
  if (/(^|[\\/])\.(git|env)/.test(path.relative(ROOT, f)) || f.startsWith(DIR)) return send(res, 404, 'not found');
  fs.realpath(f, (e0, real) => fs.stat(f, (err, st) => {   // a link may not lead outside the site
    if (e0 || err || !st.isFile() || !(real.startsWith(ROOT_REAL + path.sep))) return send(res, 404, 'not found');
    res.writeHead(200, Object.assign({ 'Content-Type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' }, SEC));
    fs.createReadStream(f).pipe(res);
  }));
}

async function api(req, res, url) {
  const route = url.pathname.slice(5);
  if (req.method === 'OPTIONS') return send(res, 204, '');
  if (route === 'status') return send(res, 200, { ok: true, setup: !!L.doc, v: L.v, name: L.name, now: new Date().toISOString(), teams: L.doc ? Object.keys(access.codes).length : 0, clock: clockStat.mode, clockErr: clockStat.err || undefined, clockLast: clockStat.last || undefined, rules: RULES ? 'server' : 'apps', rulesChecked: ruleStat.checked, rulesRefused: ruleStat.refused });
  if (route === 'setup' && req.method === 'POST') {
    const b = await body(req, 20e6);
    const ip = addr(req), lim = limited(ip);
    if (lim) return send(res, 429, { error: lim });
    if (!same(String(b.key || ''), access.setupKey)) { failed(ip); record(req, { ev: 'setup failed' }); return send(res, 403, { error: 'wrong setup key (printed when the server started)' }); }
    if (L.doc && !b.restart) return send(res, 409, { error: 'the league is already set up (send restart: true to start over; the old league is kept in backups/)' });
    if (L.doc) { const cm = who(req); if (!cm || !cm.commish) return send(res, 403, { error: 'starting the league over takes the setup key and the commissioner signed in' }); }
    if (!b.doc || !b.doc.slot || !Array.isArray(b.teams) || !b.teams.length) return send(res, 400, { error: 'send the league document and its teams' });
    if (L.doc) backup();
    L = { v: 1, doc: b.doc, name: String(b.name || 'Dynasty Puck').slice(0, 80), setupAt: new Date().toISOString() };
    access.codes = {}; access.keys = {}; access.pins = {};
    const codes = {}, now = new Date().toISOString();
    b.teams.forEach((t) => { const c = rand(6); access.codes[sha(c)] = { team: t, commish: t === b.commish, at: now }; codes[t] = c; });
    const cc = rand(6); access.codes[sha(cc)] = { team: b.commish || b.teams[0], commish: true, at: now, cm: 1 }; codes._commish = cc;
    saveKeys(); recent.length = 0; record(req, { ev: 'league set up', team: b.commish || '' });
    fs.writeFileSync(F_LOG, JSON.stringify({ setup: true, at: L.setupAt, v: 1 }) + '\n');
    snapshot(true); backup();
    broadcast({ v: 1, reset: true });
    return send(res, 200, { ok: true, v: 1, codes });
  }
  if (route === 'join' && req.method === 'POST') {
    const b = await body(req, 4096), ip = addr(req), code = String(b.code || '').trim();
    let lim = limited(ip);
    if (lim) { record(req, { ev: 'join blocked', why: 'rate limit' }); return send(res, 429, { error: lim }); }
    const c = code && code.length < 100 ? access.codes[sha(code)] : null;
    if (!c) { failed(ip); record(req, { ev: 'join failed', why: 'unknown code' }); return send(res, 403, { error: 'unknown join code' }); }
    const pin = access.pins[c.team];
    if (pin) {
      lim = limited(ip, c.team);
      if (lim) { record(req, { ev: 'join blocked', team: c.team, why: 'PIN rate limit' }); return send(res, 429, { error: lim }); }
      if (!b.pin) return send(res, 401, { error: U_PIN, needPin: true, team: c.team });
      if (!same(pinHash(b.pin, pin.salt), pin.hash)) { failed(ip, c.team); record(req, { ev: 'join failed', team: c.team, why: 'wrong PIN' }); return send(res, 403, { error: 'wrong PIN', needPin: true, team: c.team }); }
    }
    const tok = newKey(c.team, c.commish, b.device);
    record(req, { ev: 'joined', team: c.team, commish: !!c.commish, dev: String(b.device || '').slice(0, 60) });
    return send(res, 200, { token: tok, team: c.team, commish: !!c.commish, name: L.name, pin: !!pin, days: KEY_DAYS });
  }
  let me = who(req);
  if (!me && route === 'events') {   // the live stream can't send headers: it shows a one-use ticket instead
    const t = tickets.get(String(url.searchParams.get('ticket') || '')); tickets.delete(String(url.searchParams.get('ticket') || ''));
    if (t && t.until > Date.now()) me = { team: t.team };
  }
  if (!me) return send(res, 401, { error: 'sign in with your join code first' });
  if (!L.doc) return send(res, 409, { error: 'the commissioner has not set up the league yet' });
  if (route === 'me') return send(res, 200, { team: me.team, commish: !!me.commish, dev: me.dev || '', since: me.at, pin: !!access.pins[me.team], expires: new Date(Math.min(Date.parse(me.used || me.at) + KEY_DAYS * DAY, Date.parse(me.at) + KEY_MAX_DAYS * DAY)).toISOString() });
  if (route === 'ticket' && req.method === 'POST') {
    const t = rand(18); tickets.set(t, { team: me.team, until: Date.now() + 6e4 });
    tickets.forEach((v, k) => { if (v.until < Date.now()) tickets.delete(k); });
    return send(res, 200, { ticket: t });
  }
  if (route === 'pin' && req.method === 'POST') {
    const b = await body(req, 4096), ip = addr(req), cur = access.pins[me.team], pin = String(b.pin || '');
    const lim = limited(ip, me.team); if (lim) return send(res, 429, { error: lim });
    if (cur && (!b.old || !same(pinHash(b.old, cur.salt), cur.hash))) { failed(ip, me.team); record(req, { ev: 'PIN change failed', team: me.team }); return send(res, 403, { error: 'type your current PIN to change it' }); }
    if (!pin) { delete access.pins[me.team]; saveKeys(); record(req, { ev: 'PIN removed', team: me.team }); return send(res, 200, { ok: true, pin: false }); }
    if (pin.length < 4 || pin.length > 12) return send(res, 400, { error: 'a PIN is 4 to 12 characters' });
    const salt = rand(12); access.pins[me.team] = { salt, hash: pinHash(pin, salt), at: new Date().toISOString() }; saveKeys();
    record(req, { ev: cur ? 'PIN changed' : 'PIN set', team: me.team });
    return send(res, 200, { ok: true, pin: true });
  }
  if (route === 'signout' && req.method === 'POST') {
    const b = await body(req, 4096); let n = 0;
    Object.keys(access.keys).forEach((id) => { if (id === me.id || (b.all && access.keys[id].team === me.team)) { delete access.keys[id]; n++; } });
    saveKeys(); record(req, { ev: b.all ? 'signed out every device' : 'signed out', team: me.team, n });
    return send(res, 200, { ok: true, n });
  }
  if (route === 'security') {
    if (!me.commish) return send(res, 403, { error: 'commissioner only' });
    const teams = {};
    Object.values(access.codes).forEach((c) => { if (!c.cm) { teams[c.team] = teams[c.team] || { devices: [] }; teams[c.team].codeAt = c.at || ''; } });
    Object.values(access.keys).forEach((k) => { (teams[k.team] = teams[k.team] || { devices: [] }).devices.push({ since: k.at, used: k.used, dev: k.dev || '', commish: !!k.commish }); });
    Object.keys(teams).forEach((t) => { teams[t].pin = !!access.pins[t]; });
    let log = [];
    try { log = fs.readFileSync(F_SIGN, 'utf8').trim().split('\n').slice(-200).reverse().map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean); } catch (e) { /* none yet */ }
    return send(res, 200, { teams, log, keyDays: KEY_DAYS });
  }
  if (route === 'reissue' && req.method === 'POST') {
    if (!me.commish) return send(res, 403, { error: 'commissioner only' });
    const b = await body(req, 4096), cmc = b.team === '_commish', pick = (h) => cmc ? !!access.codes[h].cm : access.codes[h].team === String(b.team || '') && !access.codes[h].cm;
    const old = Object.keys(access.codes).filter(pick)[0];
    if (!old) return send(res, 400, { error: 'no such team' });
    const was = access.codes[old], t = was.team;
    delete access.codes[old];
    const code = rand(6); access.codes[sha(code)] = Object.assign({}, was, { at: new Date().toISOString() });
    let n = 0;
    if (b.signOut) Object.keys(access.keys).forEach((id) => { if (access.keys[id].team === t && id !== me.id) { delete access.keys[id]; n++; } });
    if (b.clearPin && !cmc) delete access.pins[t];
    saveKeys(); record(req, { ev: 'new join code', team: t, by: me.team, signedOut: n, pinCleared: !!b.clearPin });
    return send(res, 200, { ok: true, team: t, code, signedOut: n });
  }
  if (route === 'doc') return send(res, 200, { v: L.v, doc: redactDoc(L.doc, me.team), name: L.name, now: Date.now(), clock: clockStat.mode, priv: privOn() });
  if (route === 'who') {
    const on = {}; clients.forEach((cl) => { on[cl.team] = (on[cl.team] || 0) + 1; });
    const joined = {}; Object.values(access.keys).forEach((t) => { joined[t.team] = true; });
    return send(res, 200, { joined: Object.keys(joined), online: on });
  }
  if (route === 'log') {
    const n = Math.min(500, +url.searchParams.get('n') || 100);
    // another team's max bids or queue: only that a private part changed, not which player
    const shown = (o) => { const ab = privOn() && (o.p || []).length >= 2 ? privOf(o.p) : null; return ab && String(o.p[2]) !== me.team ? ab.join('.') + ' (private)' : pathStr(o.p); };
    return send(res, 200, recent.slice(-n).reverse().map((c) => ({ v: c.v, at: c.at, team: c.team, label: c.label, n: c.ops.length, paths: c.ops.slice(0, 6).map((o) => o.o + ' ' + shown(o)) })));
  }
  if (route === 'commit' && req.method === 'POST') {
    const b = await body(req, 8e6);
    if (!Array.isArray(b.ops) || typeof b.base !== 'number') return send(res, 400, { error: 'send base and ops' });
    if (b.ops.length > 5000 || !b.ops.every(SYNC.okOp)) return send(res, 400, { error: 'bad change' });
    if (!b.ops.length) return send(res, 200, { v: L.v, rebased: b.base !== L.v });
    if (!me.commish && b.ops.some((o) => (o.p || [])[0] === 'set' || !(o.p || []).length)) return send(res, 403, { error: 'Not saved: only the commissioner can change league settings.', rule: true });
    if (b.base > L.v) return send(res, 409, { v: L.v, error: 'ahead of the server', resync: true });
    const since = recent.filter((c) => c.v > b.base);
    if (b.base < L.v && (!recent.length || recent[0].v > b.base + 1)) return send(res, 409, { v: L.v, error: 'too far behind', resync: true });
    for (const c of since) {
      const hit = SYNC.conflicts(b.ops, c.ops);
      if (hit && c.team !== me.team) return send(res, 409, { v: L.v, error: 'conflict', mine: pathStr(hit.mine), theirs: pathStr(hit.theirs), by: c.team, label: c.label || '' });
      if (hit) return send(res, 409, { v: L.v, error: 'conflict with your own earlier change', resync: true });
    }
    if (RULES && !me.commish) {   // the league's rules, again, on the league as it would be after this change
      const t0 = Date.now(); let why = '';
      try { why = RULES.check(L.doc, SYNC.apply(SYNC.clone(L.doc), b.ops), me.team, PREV && PREV.v === L.v ? PREV : null); }
      catch (e) { why = 'the server could not check this change (' + String(e.message || e).slice(0, 120) + ')'; console.error('rule check:', e.stack || e); }
      ruleStat.checked++; ruleStat.ms = Date.now() - t0;
      if (why) { ruleStat.refused++; record(req, { ev: 'change refused', team: me.team, why: String(why).slice(0, 160), paths: b.ops.slice(0, 8).map((o) => o.o + ' ' + pathStr(o.p)).join('; ').slice(0, 300) }); return send(res, 403, { v: L.v, error: 'Not saved: ' + why + '.', rule: true }); }
    }
    accept(me.team, b.label, b.cid, b.ops);
    const v0 = L.v;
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
      const miss = recent.filter((c) => c.v > since);
      if (!miss.length || miss[0].v !== since + 1) res.write('event: resync\ndata: {"v":' + L.v + '}\n\n');
      else miss.forEach((c) => res.write('id: ' + c.v + '\nevent: change\ndata: ' + JSON.stringify(changeFor(c, me.team)) + '\n\n'));
    }
    const cl = { res, team: me.team }; clients.add(cl); presence();
    req.on('close', () => { clients.delete(cl); presence(); });
    return;
  }
  return send(res, 404, { error: 'no such API' });
}

load();
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) api(req, res, url).catch((e) => send(res, 400, { error: e.message }));
  else if (req.method === 'GET' || req.method === 'HEAD') serveFile(req, res, url);
  else send(res, 405, 'method not allowed');
});
server.listen(PORT, () => {
  console.log('Dynasty Puck league server on http://localhost:' + PORT + '/#/app-net   (data in ' + DIR + ')');
  console.log(L.doc ? 'League "' + L.name + '" at version ' + L.v : 'Not set up yet. Commissioner setup key: ' + access.setupKey);
});
const stop = () => { snapshot(true); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
