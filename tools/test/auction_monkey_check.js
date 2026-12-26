// Random use of the signed-in auction room, by six people at once: two managers on phones, one on a laptop, the commissioner,
// somebody with the view-only link, and one in the practice room. A real server with an auction of 14 teams runs underneath,
// the computer's teams bidding all the time. Each step is a press, a typed word, a choice, a form filled in and sent, back,
// a reload, a second without a connection or the phone turned, on any auction page or in any open box; the commissioner's
// presses may pause, undo, correct, sell, change the clocks, end the auction and start it.
//   node tools/test/auction_monkey_check.js                    a minute, seed = today's date; exit 1 on a finding
//   node tools/test/auction_monkey_check.js --seed=7 --minutes=30   longer: an auction every two minutes, each with the next seed
//   node tools/test/auction_monkey_check.js --replay=7:phone1  that auction again, printing the steps of one of the six (or all: --replay=7)
//   PORT=27200   --shots=folder: a picture of each finding   --plant=error|leak|shown|money|box|text: a fault put in on purpose, which must be found
// The same seed gives the same auction and the same dice; what is on screen when a step comes depends on the clock, so a
// replay is close, not equal.
// After every step: no script error, nothing like "undefined" on screen, no blank page, no sideways scroll, nothing stuck
// loading, a box that closes, the team's money as the server's own file has it, and no other team's max bid or queue on the
// page or in anything the browser was sent. At the end of each auction: every page has the auction the server has, the sums
// are right, the referee (auction_referee.py) agrees with the files, and a restart from the folder gives the same auction.
'use strict';
const K = require('./page_kit.js'), onAsk = require('./ask_kit'), M = require('./monkey_check.js'), X = require('./auction_bots.js'), A = X.A;
require('../../assets/js/auction-bots.js');   // (A.botStep)
const { spawn, spawnSync } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const arg = (k, d) => { const a = process.argv.find((x) => x.indexOf('--' + k + '=') === 0); return a ? a.slice(k.length + 3) : d; };
const SERVER = path.join(K.ROOT, 'tools', 'auction-server', 'server.js'), PORT = +(process.env.PORT || 27200), URL0 = 'http://localhost:' + PORT;
const REPLAY = arg('replay', '').split(':'), today = new Date(), SEED = +(REPLAY[0] || arg('seed', today.getFullYear() * 1e4 + (today.getMonth() + 1) * 100 + today.getDate()));
const MS = +arg('minutes', 1) * 6e4, ONE = Math.min(MS, 12e4), PLANT = arg('plant', ''), SHOTS = arg('shots', '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), J = JSON.stringify, T0 = Date.now(), secs = () => Math.round((Date.now() - T0) / 1000);
// what gets typed: amounts a bid could be, amounts none could, names, page code, a word longer than any screen
const WORDS = ['1', '1.5', '2.75', '3', '4.2', '5', '5.5', '7', '9', '12', '20', '3,5', '$4M', '2500000'].concat(M.WORDS, ['me too', 'W'.repeat(90), '=1+1', '2.3.4', '٣', new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 16)]);   // (the last one: for a field that takes a day and a time)
const SHORT = 24, EXT = 8;   // seconds: a new player's clock, and what a new high bid puts it back to

// ------------------------------------------------------------------ in the page, before anything of the site's runs
function first(o) {
  try { if (o.team && !localStorage.getItem('dp_team')) localStorage.setItem('dp_team', JSON.stringify(o.team)); } catch (e) { /* no storage */ }
  window.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[href]'); if (a && !/^#/.test(a.getAttribute('href'))) e.preventDefault(); }, true);
  window.open = () => null; window.print = () => {}; Element.prototype.requestFullscreen = () => Promise.resolve();
  // everything the server sends, looked through: a private part of another team's, or one of the amounts no one else may know
  const seen = window.__leak = [], sums = window.__sums = {}, amt = new RegExp('[:\\[,](' + (o.amts.join('|') || 'x') + ')(?=[,}\\]])');
  const walk = (x, at, my) => { if (!x || typeof x !== 'object') return; Object.keys(x).forEach((k) => { if (/^(maxes|nq|mn|gone|_\w+)$/.test(k) && !(k === 'maxes' && Object.values(x[k]).every((y) => y && typeof y === 'object' && !Object.keys(y).length)) && !(my && /view\.my$/.test(at))) seen.push(['private "' + k + '" in ' + at]); walk(x[k], at + '.' + (Array.isArray(x) ? '#' : k), my); }); };
  const look = (raw, from) => {
    let d = null, m = raw.match(amt); try { d = JSON.parse(raw); } catch (e) { /* not JSON */ }
    // (what a team has left is everybody's to see, and hometown prices don't end in 0 or 5: it can be one of these amounts by chance. It counts as that only where the sum is right)
    if (m && d && d.view && Array.isArray(d.view.teams)) { const min = (d.view.settings || {}).minBid; d.view.teams.forEach((t) => { if (t.money !== t.budget - t.paid - t.lead) return; if (t.maxNow === t.money || t.maxNow === t.money - min * Math.max(0, t.spotsLeft - 1)) t.maxNow = 0; sums[t.money] = 1; t.money = 0; }); raw = JSON.stringify(d); m = raw.match(amt); }
    if (m) seen.push(['another team\'s max in ' + from + ': ' + raw.slice(Math.max(0, m.index - 60), m.index + 20), +m[1]]);
    if (!d) return; const my = d.view && d.view.my;
    if (my && my.t !== o.team) seen.push(['the private part of ' + my.t + ' in ' + from]); walk(d, from, !!my);
  };
  const F = window.fetch; if (F) window.fetch = function (u) { return F.apply(this, arguments).then((r) => { if (/\/api\//.test(String(u.url || u))) r.clone().text().then((t) => look(t, String(u.url || u).replace(/^.*\/api\//, ''))).catch(() => {}); return r; }); };
  const ES = window.EventSource; if (ES) { window.EventSource = function (u, q) { const s = new ES(u, q); s.addEventListener('s', (e) => look(e.data, 'the stream')); return s; }; Object.assign(window.EventSource, { CONNECTING: 0, OPEN: 1, CLOSED: 2 }); }
}
// one main button, a form filled in and sent, or a place on the screen to press for real (a finger or the mouse)
function hand(kind, u, v, words) {
  const vis = (e) => e.getClientRects().length && e.checkVisibility() && getComputedStyle(e).visibility !== 'hidden' && !e.disabled, open = document.querySelector('#modal-bg.open'), box = open || document.getElementById('main');
  const name = (e) => (e.id ? '#' + e.id + ' ' : '') + '"' + (e.getAttribute('aria-label') || e.textContent || e.placeholder || e.name || '').replace(/\s+/g, ' ').trim().slice(0, 40) + '"', any = (L, x) => L[Math.floor(x * L.length)];
  if (kind === 'button') {   // half the time one of those that matter most: a bid, a max, a nomination; the commissioner's own; a box's main one
    const TOP = document.querySelector('#aur-cs') ? '[data-cm], [data-srv], [data-undo], [data-void], [data-unsell], [data-tsave], [data-turn], [data-pool], [data-ord], [data-test], [data-call], [data-hist], [data-ss], [data-ts], [data-tr]' : '[data-quick], [data-nom], [data-bidm], [data-qm], [data-want], [data-act="pass"], [data-call], [data-form] button', main = [...box.querySelectorAll(open ? '.btn.primary' : TOP)].filter(vis);
    const sort = (e) => { const b = [...e.attributes].filter((x) => /^data-/.test(x.name))[0]; return b ? b.name + (/^data-(cm|srv|test|tr|ss|ts|act|qm)$/.test(b.name) ? b.value : '') : ''; }, kinds = [...new Set(main.map(sort))], often = kinds.filter((x) => /^data-(bidm|quick|nom)$/.test(x)), one = any(kinds.concat(often, often), v * 2 % 1);   // (first which kind of button, a bid, a max and a nomination most, then which one of them)
    const e = any(v < 0.5 && main.length ? main.filter((x) => sort(x) === one) : [...box.querySelectorAll('button.btn, .btn.primary, [data-act], [data-cm], [data-srv], [data-sl]')].filter(vis), u); if (!e) return null; const s = 'press button ' + name(e); e.click(); return s;
  }
  if (kind === 'form') {
    const f = any([...box.querySelectorAll('form')].filter(vis), u); if (!f) return null; let n = 0; const did = [];
    [...f.elements].filter(vis).forEach((e) => {
      const x = (v * 7919 * (++n) + u) % 1; if (/^(button|submit|file|fieldset)$/.test(e.type) || x < 0.25) return;
      if (e.type === 'checkbox' || e.type === 'radio') { if (x > 0.6) e.click(); return; }
      if (e.tagName === 'SELECT') { if (e.options.length) e.selectedIndex = Math.floor((x * 13 % 1) * e.options.length); } else e.value = e.type === 'datetime-local' ? words[words.length - 1] : any(x * 29 % 1 < 0.5 ? words.slice(0, 12) : words, x * 17 % 1);
      did.push(e.value); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const b = [...f.querySelectorAll('button')].filter((e) => vis(e) && e.type === 'submit')[0]; if (b) b.click(); return 'fill in ' + name(f).slice(0, 46) + ' with ' + JSON.stringify(did).slice(0, 90) + (b ? ' and press ' + name(b) : '');
  }
  const e = any([...(open || document).querySelectorAll('a, button, summary, select, input, tr[tabindex]')].filter(vis), u); if (!e) return null;
  e.scrollIntoView({ block: 'center' }); const q = e.getBoundingClientRect(); return { x: q.left + q.width * (0.2 + 0.6 * v), y: q.top + q.height / 2, s: 'tap ' + name(e) };
}
// one of the commissioner's longer jobs from the first press to the last, which single random presses never get through:
// a trade between two teams, a sale corrected, HQ's rosters brought in
async function job(u, v) {
  const $ = (q) => document.querySelector(q), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), any = (L, x) => L[Math.floor(x * L.length)]; let n = 0; const x = () => (v * 7919 * (++n) + u) % 1;
  const pick = (e, k) => { if (!e) return ''; const L = [...e.options].filter((o) => o.value && !o.disabled); if (!L.length) return ''; e.value = any(k ? L.slice(0, k) : L, x()).value; e.dispatchEvent(new Event('change', { bubbles: true })); return e.value; };
  const put = (e, t) => { if (e) { e.value = t; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } };
  if ($('#modal-bg.open')) DP.ui.closeModal(true); if (location.hash !== '#/auction-admin') location.hash = '#/auction-admin'; for (let i = 0; i < 40 && !$('#aur-trd'); i++) await sleep(50); await sleep(120); if (!$('#aur-trd')) return null;
  if (u < 0.45) {
    $('#aur-trd').open = true; await sleep(60); const S = (q) => $('#aur-trf [data-tr="' + q[0] + '"][data-i="' + q[1] + '"]'), did = [];
    for (const i of [0, 1]) { did.push(pick(S('t' + i))); await sleep(40); for (let k = 0; k < (x() < 0.3 ? 2 : 1); k++) { if (x() < 0.85) did.push(pick(S('p' + i))); await sleep(40); } if (x() < 0.35) { put(S('c' + i), any(['1', '0.5', '2.25', '40'], x())); await sleep(40); } }
    const b = $('#aur-trk'); if (b) b.click(); return 'enter a trade: ' + did.join(', ');
  }
  if (u < 0.75) {
    const b = any([...document.querySelectorAll('[data-fixs]')], x()); if (!b) return null; b.click(); await sleep(80); const t = pick($('#aur-fxt')), a = any(['1', '1.5', '2.95', '3', '4.4', '4.5', '7.5', '10', '14', '60'], x()); if (x() < 0.7) put($('#aur-fxa'), a);
    if ($('#aur-fxk')) $('#aur-fxk').click(); return 'correct a sale: ' + t + ', ' + a;
  }
  const b = $('[data-cm="sync"]'); if (!b) return null; b.click(); for (let i = 0; i < 40 && !$('#aur-syk'); i++) await sleep(50); if ($('#aur-syk')) $('#aur-syk').click(); return 'bring in HQ\'s rosters';
}
// what is on screen now
function state(o) {
  const m = document.getElementById('main'), open = document.querySelector('#modal-bg.open'), b = open ? document.getElementById('modal-body') : m, t = ((b || {}).innerText || '').replace(/\s+/g, ' ').trim(), all = document.body.innerText || '', AU = (window.DP && DP.AU) || {}, c = AU.conn;
  const near = (j) => j ? t.slice(Math.max(0, j.index - 50), j.index + 50) : null, L = new RegExp(o.load), html = document.body.innerHTML, amts = o.amts.filter((a) => !(window.__sums || {})[a]), amt = amts.length && html.match(new RegExp('\\b(' + amts.map((a) => (a / 100).toFixed(2).replace('.', '\\.')).join('|') + ')\\b'));
  const stuck = b && L.test(t) && [...b.querySelectorAll('*')].some((e) => !e.children.length && L.test(e.textContent) && e.getClientRects().length) ? t.match(L)[0] : null;
  return { n: ((m || {}).innerText || '').trim().length, open: !!open, empty: !!open && t.length < 2, ask: !!document.querySelector('dialog.ask[open]'), junk: near(t.match(new RegExp(o.junk))), wrong: /Something went wrong rendering|Server error/.test(all) ? all.match(/.{0,80}(Something went wrong rendering|Server error).{0,80}/)[0] : null,
    dup: [...document.querySelectorAll('[id]')].filter((e) => !e.closest('#modal-bg:not(.open)')).map((e) => e.id).filter((x, i, l) => l.indexOf(x) !== i),   // (a box and the page under it with the same id: a button then works on the wrong one)
    inj: !!document.querySelector('.mkx'), stuck, h: location.hash, leak: (window.__leak || []).splice(0), amt: amt ? [html.slice(Math.max(0, amt.index - 70), amt.index + 20), Math.round(+amt[1] * 100)] : null, mode: c ? c.mode : '', on: !!(c && (c.mode === 'practice' ? AU.P : c.token)), live: AU.live, err: AU.err };
}
// the money the page shows for its team, with the number of the auction it was drawn from (practice: held against the auction it keeps)
function money() {
  const AU = DP.AU, v = AU.v, bar = document.querySelector('#aur-bar .aur-me'), txt = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : ''); if (!v) return null;
  const S = AU.conn && AU.conn.mode === 'practice' ? AU.P : null, A = window.DPA, t = AU.me().t;
  return { v: v.v, n: (v.my && v.my.n) || 0, rid: v.rid || 0, created: v.created, t, bar: bar && !/aur-(cml|awayl)/.test(bar.className) ? txt(bar) : null, teams: /^#\/auction-teams/.test(location.hash) ? [...document.querySelectorAll('#aur-tt tbody tr')].map((r) => [r.querySelector('[data-team]').dataset.team].concat([...r.cells].slice(1, 6).map(txt))) : null,
    own: S && t ? { cap: A.fmtM(Math.max(0, A.capFor(S, t, ''))), left: A.room(S, t).spotsLeft, leads: A.room(S, t).leads, money: A.fmtM(A.room(S, t).money), over: S.status === 'done' } : null };
}

// ------------------------------------------------------------------ one auction
async function auction(browser, seed, ms, found) {
  const R = M.rng('auction|' + seed), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-auction-monkey-')), any = (L) => L[Math.floor(R() * L.length)];
  let srv = null, out = '', up = false, stop = false, nSteps = 0;
  const file = (f) => path.join(DIR, f), S = () => JSON.parse(fs.readFileSync(file('state.json'), 'utf8'));
  const start = async () => {
    out = ''; srv = spawn(process.execPath, (PLANT === 'leak' ? ['-r', plantLeak(DIR)] : []).concat([SERVER, '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '250', '--backup-every-ms', '20000', '--down-pause-secs', '30', '--trust-proxy']), { stdio: ['ignore', 'pipe', 'pipe'] });
    [srv.stdout, srv.stderr].forEach((x) => x.on('data', (d) => { out += d; })); srv.stderr.on('data', (d) => { err += d; });
    for (let i = 0; i < 400 && srv.exitCode === null; i++) { try { if (/SETUP KEY: \S+|version \d+, \d+ records/.test(out) && (await fetch(URL0 + '/api/status')).ok && srv.exitCode === null) { up = true; return; } } catch (e) { /* not yet */ } await sleep(75); }
    throw new Error('the auction server did not start: ' + (out.slice(-400) || 'it said nothing'));
  };
  let err = ''; const end = async () => { up = false; const p = srv; if (!p || p.exitCode !== null) return; await new Promise((r) => { p.on('exit', r); p.kill('SIGTERM'); setTimeout(() => p.kill('SIGKILL'), 8000).unref(); }); };
  // (every sign-in here comes from an address of its own, as behind a real front: random wrong passwords lock out only the one who typed them)
  let ipN = 0; const call = async (p, tok, body) => { try { const r = await fetch(URL0 + p, { method: body ? 'POST' : 'GET', headers: Object.assign({ 'X-Forwarded-For': '10.7.' + (++ipN >> 8 & 255) + '.' + (ipN & 255) }, tok ? { Authorization: 'Bearer ' + tok } : {}, body ? { 'Content-Type': 'application/json' } : {}), body: body ? J(body) : undefined }); return Object.assign(await r.json(), { http: r.status }); } catch (e) { return { ok: false, http: 0, err: e.message }; } };
  const say = (dev, o, h, st) => {
    if (dev.id === 'the server') keepIt = true;
    const k = (/^sent to|^another team's max|^wrong money/.test(o) ? o.split(':').slice(0, 2).join().slice(0, 60) : o.replace(/\d+/g, '#').slice(0, 150)) + ' @' + (/^(sideways|sent to)/.test(o) ? '' : String(h || '').replace(/^#\//, '').split(/[/?]/)[0]); if (found[k]) { found[k].n++; return; }
    found[k] = { o, h, n: 1, id: seed + ':' + dev.id, log: dev.log.slice(-9), cm: dev.id === 'commish' ? [] : (cmish ? cmish.log.slice(-3) : []) }; if (ms > 1e5 || REPLAY[0]) console.log('✗ [' + secs() + ' s] ' + dev.id + ': ' + o.slice(0, 300) + '\n    at ' + h + ' after ' + found[k].log.slice(-5).join(' → '));
    if (SHOTS && dev.page && !st) { found[k].shot = path.join(SHOTS, seed + '-' + dev.id + '-' + Object.keys(found).length + '.png'); return dev.page.screenshot({ path: found[k].shot }).catch(() => {}); }
  };
  let cmish = null, keepIt = process.argv.includes('--keep');   // (the server's folder stays when its sums or records are what is wrong)
  try {
    await start(); const key = (/SETUP KEY: (\S+)/.exec(out) || [])[1];
    // ---- the auction: next summer's, with this seed's rules
    const doc = X.setupNext(), test = R() < 0.6, turns = R() < 0.3, set = Object.assign(doc.settings, { name: 'Tapping auction', test, bots: test, openSecs: SHORT, extSecs: EXT, extMode: any(['least', 'add', 'least']), nomMode: turns ? 'turns' : 'tokens', nomSecs: turns ? 15 : 0, nomPerTeam: any([1, 2, 3]), maxLots: any([0, 6, 10]), tokenTo: any(['nominator', 'winner', 'nominator']),
      futureCap: any(['block', 'warn', 'off']), reserve: R() < 0.8, startAt: 0, callsBy: 0, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } });
    if (R() < 0.3) delete doc.calls;
    const over = R() < 0.35;   // (this one is ended by the keeper well before the hands stop: the pages after an auction are pages too)
    const T = doc.teams.map((x) => x.t).sort(() => R() - 0.5), [t1, t2, t3, q1, q2] = T, spare = T.slice(3);
    // two teams nobody else may learn anything about: rich ones, each with maxes no other number in the auction looks like (contracts end in 0 or 5)
    const amts = [], secret = [q1, q2].map((t, i) => { const x = doc.teams.find((y) => y.t === t); if (x.cap) x.cap.adj = x.cap.adj.map((a) => (a || 0) + 9000); x.budget += 9000; x.spots = Math.max(x.spots, 8); return { t, tok: '', max: doc.pool.slice(i * 5, i * 5 + 5).map((p) => { const a = 6000 + 300 * amts.length + any([11, 13, 17, 19, 21, 23, 27, 29]); amts.push(a); return [p.id, a]; }), q: doc.pool.slice(12 + i * 4, 16 + i * 4).map((p) => ({ pid: p.id })) }; });
    let r = await call('/api/setup', '', { key, setup: doc, commishPassword: 'tapping-pass-1' }); if (!r.ok) throw new Error('setup: ' + r.err);
    const pw = r.passwords, room = r.room; let CM = r.token, watchKey = (await call('/api/watch-link', CM, {})).key;
    const cm = async (a) => { let x = await call('/api/act', CM, { a }); if (x.http === 401) { CM = (await call('/api/login', '', { team: '*commish*', password: 'tapping-pass-1' })).token; x = await call('/api/act', CM, { a }); } return x; };
    const login = async (t) => { let x = await call('/api/login', '', { team: t, password: pw[t] }); if (x.http === 403) { const y = await call('/api/team-password', CM, { team: t }); if (y.ok) { pw[t] = y.password; x = await call('/api/login', '', { team: t, password: pw[t] }); } } return x; };
    // ---- the keeper: puts the secret maxes back, keeps the auction going whatever the commissioner's hands did, bids for the teams nobody plays (a test's server does that itself)
    const spent = {}, kinds = {}, lines1 = new Set(); let seenAt = Date.now(), since = Date.now(), was = ''; const mem = {}, tok = {}; let keeperErr = null, till = Infinity; for (const x of secret) x.tok = (await login(x.t)).token; if (!test) for (const t of spare.slice(2)) tok[t] = (await login(t)).token;
    const keep = (async () => {
      for (let n = 0; !stop; n++) {
        try {
          const s = S(), now = Date.now(); spent[s.status === 'live' && s.paused ? 'paused' : s.status] = (spent[s.status === 'live' && s.paused ? 'paused' : s.status] || 0) + (now - seenAt) / 1000; seenAt = now; Object.keys(s.log.reduce((o, e) => { o[s.created + '|' + (s.rid || 0) + '|' + e.s + '|' + e.k + (e.cm ? '.cm' : '')] = 1; return o; }, {})).forEach((x) => { if (!lines1.has(x)) { lines1.add(x); const k = x.split('|')[3]; kinds[k] = (kinds[k] || 0) + 1; } });
          const st = [s.status, !!s.paused, s.settings.openSecs > 120, !!s.last, s.settings.sleep && s.settings.sleep.on, s.settings.maxLots === 1].join(); if (st !== was) { was = st; since = now; }
          if (n % 12 === 0) for (const x of secret) { for (const [pid, a] of x.max) if (!((s.maxes[x.t] || {})[pid]) && A.available(s, pid) !== false) { const y = await call('/api/act', x.tok, { a: { type: 'max', pid, amt: a } }); if (y.http === 401) x.tok = (await login(x.t)).token; } if (!(s.nq && s.nq[x.t])) await call('/api/act', x.tok, { a: { type: 'queue', on: 'late', items: x.q } }); }
          const long = now - since;
          if (s.status === 'setup' && long > Math.min(ms / 6, doc.calls ? 14000 : 5000)) await cm({ type: 'cm.start', force: 1 });
          else if (s.paused && long > 4000) await cm({ type: 'cm.resume' });
          else if (over && Date.now() > till - ms * 0.45) {   // the last players, and those still up a while later are taken back
            if (s.status === 'live' && !s.paused && n % 5 === 0) { if (Date.now() < till - ms * 0.3) { if (!s.last && s.lots.length) await cm({ type: 'cm.last' }); } else for (const l of s.lots) await cm({ type: 'cm.void', lot: l.id }); if (!s.lots.length) await cm({ type: 'cm.end' }); }
          }
          else if (s.status === 'done' && long > 6000) await cm({ type: 'cm.reopenAuction' });
          else if (s.last && long > 9000) await cm({ type: 'cm.last', off: 1 });
          else if (long > 12000 && (s.settings.openSecs > 120 || s.settings.maxLots === 1 || (s.settings.sleep && s.settings.sleep.on))) await cm({ type: 'cm.settings', patch: { openSecs: SHORT, extSecs: EXT, maxLots: 8, sleep: Object.assign({}, s.settings.sleep, { on: false }) }, force: 1 });
          if (!s.settings.test) A.botStep(s, now, spare.slice(2), mem, (t, a) => { call('/api/act', tok[t], { a }).then((x) => { if (x.http === 401) return login(t).then((y) => { tok[t] = y.token; }); }); return true; });
        } catch (e) { if (e instanceof TypeError) throw e; /* else the server is stopping */ }
        await sleep(400);
      }
    })().catch((e) => { keeperErr = e; });
    // ---- the six
    const PAGES = ['auction-room', 'auction-room', 'auction-room', 'auction-plan', 'auction-calls', 'auction-market', 'auction-teams', 'auction-results', 'auction-recap', 'auction-log', 'auction-rules', 'auction-setup', 'auction-room?show=lead', 'auction-room?nom=1', 'auction-teams?team=' + t1];
    const mk = (id, o) => Object.assign({ id, rng: M.rng(seed + '|' + id), log: [], errs: [], pages: PAGES, out: 0, n: 0 }, o);
    const D = [mk('phone1', { t: t1, phone: 1 }), mk('commish', { c: true, pages: ['auction-admin', 'auction-admin', 'auction-admin', 'auction-admin', 'auction-admin', 'auction-admin', 'auction-results', 'auction-calls'].concat(PAGES) }), mk('practice', { t: T[5], prac: 1, phone: R() < 0.5 ? 1 : 0, pages: ['auction-room', 'auction-admin'].concat(PAGES) }),
      mk('phone2', { t: t2, phone: 1 }), mk('laptop', { t: t3 }), mk('watcher', { w: 1, phone: R() < 0.3 ? 1 : 0, pages: ['auction-board', 'auction-board'].concat(PAGES) })].filter((d) => !PLANT || /phone1|commish|laptop/.test(d.id));
    cmish = D.find((d) => d.c);
    const conn = async (d) => {
      if (d.w) { let x = await call('/api/watch', '', { key: watchKey }); if (!x.ok) { watchKey = (await call('/api/watch-link', CM, {})).key; x = await call('/api/watch', '', { key: watchKey }); } return { mode: 'server', url: URL0, token: x.token, me: x.me }; }
      const x = d.c ? await call('/api/login', '', { team: '*commish*', password: 'tapping-pass-1' }) : await login(d.t); if (d.c && x.ok) CM = CM || x.token; return { mode: 'server', url: URL0, token: x.token, me: x.me, bot: x.bot, test: x.test, room: x.room || room };
    };
    const ready = (p) => p.waitForFunction(() => window.DP && DP.E && DP.E.P && DP.AU && document.querySelector('#main .foot, #main .adr'), null, { timeout: 40000 });
    const signIn = async (d) => {   // as its own sign-in page leaves it; the practice room by its own button
      d.out = 0; const c = d.prac ? null : await conn(d);
      await d.page.evaluate((x) => { if (x) localStorage.setItem('dp_aur_conn', JSON.stringify(x)); else ['dp_aur_conn', 'dp_aur_practice'].forEach((k) => localStorage.removeItem(k)); }, c);
      await d.page.goto('about:blank'); await d.page.goto(URL0 + '/#/' + (d.prac ? 'auction-setup?practice=1' : d.pages[0])); await ready(d.page);
      if (d.prac) { await d.page.waitForSelector('#aur-pf button'); await d.page.evaluate((t) => { const s = document.querySelector('#aur-pt'); if (s) s.value = t; document.querySelector('#aur-pf button').click(); }, d.t); }
      await d.page.waitForFunction(() => !!DP.AU.v, null, { timeout: 20000 });
    };
    const openDev = async (d) => {
      d.size = d.phone ? K.PHONE : K.DESK; d.ctx = await browser.newContext(Object.assign({ viewport: d.size, extraHTTPHeaders: { 'X-Forwarded-For': '10.6.0.' + (D.indexOf(d) + 1) } }, d.phone ? { isMobile: true, hasTouch: true } : {}));
      await d.ctx.route((u) => !u.href.startsWith(URL0), (q) => q.abort());
      await d.ctx.route('**/api/commish-password', (q) => q.fulfill({ status: 403, contentType: 'application/json', body: '{"ok":false,"err":"Your current password is wrong"}' }));   // (or nobody could sign in as the commissioner again)
      if (PLANT) await plant(d, amts);
      d.page = await d.ctx.newPage(); await d.page.addInitScript(first, { team: d.t || null, amts });
      d.page.on('pageerror', (e) => d.errs.push('script error: ' + e.message + ' ' + String(e.stack || '').split('\n').slice(1, 3).join(' ').replace(/https?:\/\/[^/]*\//g, '').replace(/\?[^:)]*/g, '').trim()));
      d.page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|ERR_/.test(m.text())) d.errs.push('console: ' + m.text().slice(0, 400)); });
      onAsk(d.page, (q) => { const x = d.rng(), w = /\b[A-Z]{4,}( [A-Z]{4,})*\b/.exec(q.message()); d.log.push((x < 0.75 ? 'yes to ' : 'no to ') + J(q.message().slice(0, 60))); if (x >= 0.75) q.dismiss().catch(() => {}); else q.accept(q.type() !== 'prompt' ? undefined : w && x < 0.4 ? w[0] : x < 0.6 ? undefined : WORDS[Math.floor(x * 1e4) % WORDS.length]).catch(() => {}); });
      await d.page.goto(URL0 + '/#/auction-rules'); await ready(d.page); await signIn(d);
    };
    // the money on the page against the server's file: the page may be a moment behind, not for long, and never wrong at the same number
    const okMoney = async (d) => {
      let bad = '', last = null, at = 0; const t0 = Date.now(), v0 = d.prac ? 0 : S().v;
      for (; Date.now() - t0 < 12000; await sleep(120)) {
        const m = await d.page.evaluate(money); if (!m || (m.bar === null && !m.teams)) return ''; last = m; let w = m.own;
        const lead = (n) => 'Leading ' + n, flat = (x) => x.replace(/-?\$/g, ' $&').replace(/\s+/g, ' '), has = (b, x) => flat(b).includes(flat(x).trim());
        const test1 = (b, o) => (o.over ? has(b, 'Open spots ' + Math.max(0, o.left)) && has(b, 'Left ' + o.money) : (o.left < 1 ? /Roster full/.test(b) : has(b, 'Can bid up to ' + o.cap)) && has(b, lead(o.leads)) && has(b, o.money));
        if (!d.prac) {
          const s = S(); at = s.v; if (s.v !== m.v || (s.rid || 0) !== m.rid || s.created !== m.created || ((s.mn || {})[m.t] || 0) !== m.n) { if (m.v >= v0 && s.v > m.v) bad = ''; continue; }
          const of = (t) => { const x = A.room(s, t); return { cap: A.fmtM(Math.max(0, A.capFor(s, t, ''))), left: x.spotsLeft, leads: x.leads, money: A.fmtM(x.money), over: s.status === 'done', won: x.won }; }; w = m.t ? of(m.t) : null;
          if (m.teams) { const y = m.teams.find((x) => { const o = of(x[0]); return x[1] !== o.cap || !x[2].startsWith(o.money) || +x[3] !== o.left || parseInt(x[4], 10) !== o.won || parseInt(x[5], 10) !== o.leads; }); if (y) { bad = 'Teams & cap shows ' + y.join(' | ') + ', the server has ' + J(of(y[0])); continue; } }
        }
        if (m.bar && w && !test1(m.bar, w)) { bad = 'the money line says "' + m.bar + '", the auction has ' + J(w); continue; }
        return '';
      }
      return bad ? 'wrong money for 12 seconds: ' + bad : 'for 12 seconds the page never had the auction as the server has it (page ' + J([last && last.v, last && last.n]) + ', server ' + at + ')';
    };
    const check = async (d, what) => {
      const out1 = [], t0 = Date.now(); let c; await sleep(110);
      for (;;) { c = await d.page.evaluate(state, { load: K.LOADING.source, junk: K.JUNK.source, amts }); c.leak.forEach((x) => (d.leak = d.leak || []).push(x)); if (!(c.ask || c.stuck || c.n < 80 || c.empty) || Date.now() - t0 > 14000) break; await sleep(100); }
      d.errs.splice(0).forEach((e) => out1.push(e));
      if (!d.page.url().startsWith(URL0 + '/#')) out1.push('left the site for ' + d.page.url().slice(0, 200)); if (c.ask) out1.push('a question that doesn\'t go away'); if (c.stuck) out1.push('stuck: ' + c.stuck); if (c.wrong) out1.push('broken: ' + c.wrong); else if (c.n < 80) out1.push('blank page'); if (c.empty) out1.push('an empty box');
      if (c.junk) out1.push('on screen: "' + c.junk + '"'); if (c.inj) out1.push('typed text became page code'); if (c.dup.length) out1.push('two parts of the page have the same id: ' + c.dup.slice(0, 5).join(', '));
      // (an amount that has since become a price, or sits in the history for all, is no secret any more)
      const pub = (n) => { const s = S(); return new RegExp('[:\\[,]' + n + '(?=[,}\\]])').test(J([A.view(s, null), s.log])); };
      (d.leak || []).splice(0).forEach((x) => { if (!x[1] || !pub(x[1])) out1.push('sent to this browser: ' + x[0]); }); if (c.amt && !pub(c.amt[1])) out1.push('another team\'s max on screen: ' + c.amt[0]);
      const w = await d.page.evaluate(K.tooWide); if (w.over > 1) out1.push('sideways scroll ' + (w.over > 40 ? 'over 40' : w.over) + ' px at ' + (d.phone ? 'phone' : 'wider') + ' width: ' + w.who);
      const home = d.prac ? c.mode === 'practice' && c.on : c.mode === 'server' && c.on; d.out = home ? 0 : d.out + 1;
      if (home && !out1.length) { const x = await okMoney(d); if (x) out1.push(x); }
      if (REPLAY[0] && (!REPLAY[1] || REPLAY[1] === d.id)) console.log('  ' + d.id + ' ' + d.n + '. ' + what + '  → ' + c.h + (c.open ? ' [box]' : '') + (out1.length ? '   ✗ ' + out1.join(' | ') : ''));
      for (const o of out1) await say(d, o, c.h); return { bad: out1.length, c };
    };
    const inPage = (d, f, a) => d.page.evaluate(new Function('a', 'return (' + f + ')(...a)'), a);
    const step = async (d) => {
      const r1 = d.rng, p = r1(), u = r1(), v = r1(), c = d.last || {}; let did = null; d.n++;
      const go = (x) => d.page.evaluate((y) => { if (document.querySelector('#modal-bg.open')) DP.ui.closeModal(true); location.hash = '#/' + y; }, x).then(() => 'open #/' + x);
      if (d.out > 4) { await signIn(d); did = 'sign in again'; }
      else if (c.h && !/^#\/auction-/.test(c.h) && p < 0.6) did = await go(d.pages[Math.floor(u * d.pages.length)]);
      else if (c.open && p < 0.3) {   // the box closes: by its cross, or Escape
        const by = u < 0.5 ? 'the cross' : 'Escape'; if (u < 0.5) await d.page.evaluate(() => { const x = document.querySelector('#modal-close'); if (x) x.click(); }); else await d.page.keyboard.press('Escape');
        did = 'close the box with ' + by; d.log.push(did); let still = true; for (let i = 0; still && i < 25; i++) { if (i === 6 && u >= 0.5) await d.page.keyboard.press('Escape');   // (the first one closed a list that was open in it)
          await sleep(80); still = await d.page.evaluate(() => !!document.querySelector('#modal-bg.open') && !document.querySelector('dialog.ask')); }
        if (still) { await say(d, 'a box that doesn\'t close with ' + by, c.h); await d.page.evaluate(() => DP.ui.closeModal(true)); }
        else { await sleep(300); const h = await d.page.evaluate(() => location.hash), [r0, q0] = c.h.split('?'), [r2, q2] = h.split('?'), had = [...new URLSearchParams(q0 || '')], has = new URLSearchParams(q2 || '');
          if (r0 !== r2 || had.some((x) => has.get(x[0]) !== x[1])) await say(d, 'closing a box with ' + by + ' left the page: now at ' + h, c.h); } d.log.pop();
      }
      else if (d.c && p > 0.27 && p < 0.33 && !c.open) did = await inPage(d, job, [u, v]);
      else if (p < 0.10) did = await go(d.pages[Math.floor(u * d.pages.length)]);
      else if (p < (d.c || d.w ? 0.27 : 0.18)) did = await inPage(d, M.act, ['press', u, v, WORDS]);
      else if (p < 0.43) did = await inPage(d, hand, ['button', u, !d.c && p < 0.39 ? v / 2 : v, WORDS]);   // (v under a half: one that matters. A manager's mostly are)
      else if (p < 0.54) did = await inPage(d, hand, ['form', u, v, WORDS]);
      else if (p < 0.64) { const q = await inPage(d, hand, ['tap', u, v, WORDS]); if (q) { did = q.s; try { if (d.phone) await d.page.touchscreen.tap(q.x, q.y); else await d.page.mouse.click(q.x, q.y); } catch (e) { did = null; } } }
      else if (p < 0.69) did = await inPage(d, M.act, ['tab', u, v, WORDS]);
      else if (p < 0.76) did = await inPage(d, M.act, ['choose', u, v, WORDS]);
      else if (p < 0.85) did = await inPage(d, M.act, ['type', u, v, WORDS]);
      else if (p < 0.87) { did = ['Escape', 'Enter', 'Tab', '/', 'ArrowDown', '?'][Math.floor(u * 6)]; await d.page.keyboard.press(did); did = 'key ' + did; }
      else if (p < 0.90) { did = 'back'; const u0 = d.page.url(), i0 = await d.page.evaluate(() => { const i = (history.state || {}).i; history.back(); return i; }).catch(() => 0); for (let i = 0; i < 12 && (i < 2 || (!i0 && d.page.url() === u0)); i++) await sleep(80); if (!d.page.url().startsWith(URL0)) { await d.page.goto(URL0 + '/#/' + d.pages[0]); await ready(d.page); did = 'back, past the first page'; } }
      else if (p < 0.925) { did = 'reload'; await d.page.reload(); await ready(d.page); }
      else if (p < 0.95) { await d.ctx.setOffline(true); did = 'a second offline, with ' + await inPage(d, hand, ['button', u, v, WORDS]); await sleep(1000); await d.ctx.setOffline(false); if (/^chrome-error/.test(d.page.url())) { await d.page.goto(URL0 + '/#/' + d.pages[0]); await ready(d.page); did += ', which loaded the page without one'; } }
      else if (p < 0.98) { d.size = d.phone ? (d.size.width < 500 ? { width: 844, height: 390 } : u < 0.3 ? { width: 340, height: 660 } : K.PHONE) : { width: 700 + Math.floor(u * 800), height: 900 }; await d.page.setViewportSize(d.size); did = 'screen ' + d.size.width + ' by ' + d.size.height; }
      else did = await go(d.pages[Math.floor(u * d.pages.length)].split('?')[0] + ['?team=nobody', '/%E0%A4%A', '?show=nothing', '?q=%', '?nom=zz', '?lot=L999'][Math.floor(v * 6)]);
      if (!did) return; nSteps++; d.log.push(did); if (d.log.length > 60) d.log.splice(0, 30);
      const x = await check(d, did); d.last = x.c;
      if (x.bad) { d.log.push('(a fresh start after a finding)'); await d.page.evaluate(() => { if (document.querySelector('#modal-bg.open')) DP.ui.closeModal(true); }).catch(() => {}); await signIn(d); d.errs.length = 0; d.last = null; }
    };
    for (const d of D) await openDev(d);
    // two hands at a time: the commissioner, the practice room and a phone (the commissioner's buttons are the most, so theirs is every other step), and the rest
    till = Date.now() + ms; const G1 = D.filter((d) => /phone1|practice/.test(d.id)).reduce((o, d) => o.concat(d, cmish), []);
    await Promise.all([G1, D.filter((d) => !G1.includes(d))].map(async (G) => {
      for (let i = 0; Date.now() < till; i++) { const d = G[i % G.length]; if (!d) break;
        try { await step(d); } catch (e) {
          // (the page loaded itself again, as after a new version or a sign-in from a link: looked at once it's back)
          if (/context was destroyed|navigat/i.test(e.message)) { d.log.push('(the page loaded again)'); await sleep(300); try { if (!d.page.url().startsWith(URL0 + '/#')) throw new Error('it left the site for ' + d.page.url()); await ready(d.page); d.last = (await check(d, 'the page loaded again')).c; continue; } catch (e2) { e = e2; } }
          await say(d, 'the page stopped answering: ' + e.message.split('\n')[0], d.page.url().replace(/^[^#]*/, '')); await d.ctx.close().catch(() => {}); await openDev(d); d.errs.length = 0; d.last = null; } }
    }));
    // ---- the end: stopped where it is, every page has it as the server has it
    stop = true; await keep; if (keeperErr) throw keeperErr; const srvDev = { id: 'the server', log: cmish.log };
    if (S().status === 'live' && !S().paused) { r = await cm({ type: 'cm.pause', why: 'the end of the tapping' }); if (!r.ok) await say(srvDev, 'it can\'t be paused at the end: ' + r.err, '', 1); }
    const flat = (x) => J(x, (k, y) => (y && typeof y === 'object' && !Array.isArray(y) ? Object.keys(y).sort().reduce((o, q) => { o[q] = y[q]; return o; }, {}) : y)), OWN = ['now', 'me', 'disk', 'bots', 'reports', 'rep', 'free', 'net', 'wn', 'fs', 'rid', 'tag'];
    for (const d of D.filter((x) => !x.prac)) {
      let same = false, a, b; if (!(await d.page.evaluate(() => !!(DP.AU.v && DP.AU.conn && DP.AU.conn.mode === 'server' && DP.AU.conn.token)))) await signIn(d);
      for (let i = 0; !same && i < 60; i++) { a = await d.page.evaluate((o) => { const v = Object.assign({}, DP.AU.v); o.forEach((k) => delete v[k]); return JSON.stringify(v); }, OWN); b = J(A.view(S(), d.t || null)); same = flat(JSON.parse(a)) === flat(JSON.parse(b)); if (!same) await sleep(200); }
      if (!same) { const x = JSON.parse(a), y = JSON.parse(b), k = Object.keys(Object.assign({}, x, y)).filter((q) => flat(x[q]) !== flat(y[q])); await say(d, 'at the end the page has another auction than the server: ' + k.map((q) => q + ' ' + String(flat(x[q])).slice(0, 80) + ' / ' + String(flat(y[q])).slice(0, 80)).join('; '), d.page.url().replace(/^[^#]*/, '')); }
    }
    await Promise.all(D.map((d) => d.ctx.close().catch(() => {})));
    await end(); const s1 = S(), txt = J(s1);
    // (over its money, its cap or its spots: what the commissioner may do with "do it anyway")
    A.audit(s1).filter((x) => !/over its budget|over the .* cap|more players than open spots/.test(x)).forEach((x) => say(srvDev, 'the sums: ' + x, '', 1));
    let y = spawnSync(process.execPath, [SERVER, '--dir', DIR, '--verify'], { encoding: 'utf8' }); if (y.status === 1 || y.status === null) await say(srvDev, 'the records don\'t give the auction again: ' + (y.stdout + y.stderr).trim().slice(-300), '', 1);
    y = spawnSync('python3', [path.join(__dirname, 'auction_referee.py'), DIR], { encoding: 'utf8', maxBuffer: 1 << 26 }); if (y.status !== 0) await say(srvDev, 'the referee: ' + (y.stdout + y.stderr).trim().slice(0, 700), '', 1);
    const junk = ['refused.jsonl', 'records.jsonl'].map((f) => { try { return fs.readFileSync(file(f), 'utf8'); } catch (e) { return ''; } }).join('\n').split('\n').filter((l) => /"(err|why)":"[^"]*\b(NaN|undefined|\[object)/.test(l))[0]; if (junk) await say(srvDev, 'an answer with a hole in it: ' + junk.slice(0, 300), '', 1);
    if (/\bat .*\.js:\d+|Error:/.test(err)) await say(srvDev, 'an error in the server\'s log: ' + err.slice(Math.max(0, err.search(/Error:|\bat .*\.js:\d+/) - 200)).slice(0, 700), '', 1);
    await start(); const s2 = S(); if (J(s2) !== txt) { const k = Object.keys(s1).filter((q) => J(s1[q]) !== J(s2[q])); await say(srvDev, 'another auction after a restart: ' + k.map((q) => q + ' ' + J(s1[q]).slice(0, 80) + ' / ' + J(s2[q]).slice(0, 80)).join('; '), '', 1); }
    console.log('  seed ' + seed + ': ' + (test ? 'a test' : 'a real one') + ', ' + (turns ? 'in turns' : 'by nominations') + ', ' + nSteps + ' steps; ' + Object.keys(spent).map((k) => Math.round(spent[k]) + ' s ' + k).join(', ') + '; the history: ' + Object.keys(kinds).sort((a, b) => kinds[b] - kinds[a]).map((k) => kinds[k] + ' ' + k).join(', ') + ' [' + secs() + ' s]');
    await end();
  } finally { stop = true; await end().catch(() => {}); if (!keepIt) fs.rmSync(DIR, { recursive: true, force: true }); else console.log('  kept: ' + DIR); }
  return nSteps;
}

// ------------------------------------------------------------------ faults put in on purpose
// a server that tells everybody each team's highest max
function plantLeak(dir) {
  const f = path.join(dir, 'plant.js'); fs.writeFileSync(f, 'const A = require(' + J(path.join(K.ROOT, 'assets', 'js', 'auction-core.js')) + '), view = A.view; A.view = (S, t) => { const v = view(S, t); v.teams.forEach((x) => { x.top = Math.max(0, ...Object.values(S.maxes[x.t] || {}).map((m) => m.a)); }); return v; };'); return f;
}
async function plant(d, amts) {
  const put = async (f, a, b) => d.ctx.route('**/' + f + '*', async (q) => { const x = await q.fetch(), t = await x.text(); if (!t.includes(a)) throw new Error('--plant: no place for it in ' + f); await q.fulfill({ response: x, body: t.replace(a, b) }); });
  if (PLANT === 'error') await put('pages-auctionroom.js', 'ui.modal(\'<div class="aur-bidm"', 'ui.modal(null.x + \'<div class="aur-bidm"');
  else if (PLANT === 'money') await put('pages-auctionroom.js', '<b>\' + fm(Math.max(0, cap)) + \'</b>', '<b>\' + fm(Math.max(0, cap + 10)) + \'</b>');
  else if (PLANT === 'box') await put('app.js', 'if (e.key === \'Escape\') { ui.closeModal();', 'if (e.key === \'Escape\') {');
  else if (PLANT === 'shown') await put('pages-auctionroom.js', '<span class="faint">Can bid up to</span>', '<span class="faint">Can bid up to</span><i>' + (amts[0] / 100).toFixed(2) + '</i>');
  else if (PLANT === 'text') await put('pages-auctionroom.js', "'Every bid, sale and commissioner change", "undefined + ' bids, every sale and commissioner change");
}

if (require.main === module) (async () => {
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await K.chromium.launch(), found = {}; let n = 0, runs = 0, seed = SEED, bad = 0;
  do { try { n += await auction(browser, seed, REPLAY[0] ? 6e4 : Math.min(ONE, Math.max(3e4, MS - (Date.now() - T0))), found); runs++; bad = 0; } catch (e) { found['stopped ' + seed] = { o: 'the run stopped: ' + (e.stack || e), h: '', n: 1, id: String(seed), log: [], cm: [] }; console.log(e.stack || e); bad++; } seed++; } while (bad < 2 && !REPLAY[0] && Date.now() - T0 < MS - 2e4);
  await browser.close(); const F = Object.values(found);
  F.forEach((f) => console.log('✗ ' + f.o.slice(0, 600) + (f.n > 1 ? '  (x' + f.n + ')' : '') + '\n    at ' + f.h + '\n    steps: ' + f.log.join(' → ') + (f.cm.length ? '\n    the commissioner meanwhile: ' + f.cm.join(' → ') : '') + '\n    replay: node tools/test/auction_monkey_check.js --replay=' + f.id + (f.shot ? '\n    picture: ' + f.shot : '')));
  console.log(`${F.length ? '✗' : '✓'} ${runs} auctions tapped through, ${n} random steps, seeds ${SEED}${seed - 1 !== SEED ? '-' + (seed - 1) : ''}, ${F.length} findings (${secs()} s)`);
  process.exit(F.length ? 1 : 0);
})();
