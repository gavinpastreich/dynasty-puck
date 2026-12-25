// The draft room on bad networks, in real browsers (Playwright), about 5 minutes:   node tools/test/draft_network_check.js
//   PORT=n: the server, and the 20 ports after it are the phones' lines (8860 by default). ONLY=crowd,lost,... runs some. SHOTS=folder. V=1 prints all.
// Every browser reaches the draft's server (tools/auction-server/server.js --room draft) through a line of its own (line() below).
//   crowd   14 managers at once, one of them in two tabs, all 42 picks: a tenth of what they send never arrives, a tenth of the answers is
//           lost (a quarter for two of them), moves arrive twice, answers come late and in the wrong order, an error page now and then, streams that break, three lines
//           that hold every stream back, three phones that sleep in between; while the commissioner enters picks for whoever is up, takes
//           changes back and trades. What any page ever showed is held against the server's records, change by change: nobody may see a pick
//           the server didn't keep, or lose one it did, and every press on Pick is answered
//   lost    a pick whose answer is lost; one that never arrives; one that arrives with no answer to any try: what the page says, and when
//   hold    streams held back: the room asks instead, and doesn't say that it has no connection
//   same    the commissioner enters the pick, and the player goes, while a manager's question is open; both press at once, eight times
//   sleep   a phone asleep while the board changes; two tabs
//   gone    a saved sign-in whose server is gone; the address answering with an error page
//   list    the commissioner brings the list of players up to date; a manager who runs the draft as well; a queue that would pick at once
'use strict';
const K = require('./page_kit.js'), http = require('http'), path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process'), A = require('../../assets/js/draft-core.js');
const PORT = +process.env.PORT || 8860, SERVER = path.join(__dirname, '..', 'auction-server', 'server.js'), ONLY = (process.env.ONLY || '').split(',').filter(Boolean), J = JSON.stringify, T0 = Date.now(), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), rnd = (a, b) => a + Math.random() * (b - a);
let n = 0, fails = 0; const errs = [], dirs = [], procs = [];
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + J(more).slice(0, 900)); } else if (process.env.V) console.log('ok  ', m); return !!c; };
const until = async (f, ms) => { for (const t = Date.now() + (ms || 6000); Date.now() < t;) { if (await Promise.resolve().then(f).catch(() => false)) return true; await sleep(50); } return false; };
process.on('exit', () => procs.forEach((p) => p.kill('SIGKILL'))); ['SIGINT', 'SIGTERM'].forEach((x) => process.on(x, () => process.exit(1)));

// ------------------------------------------------------------------ a server with a draft on it
let SETUP = null;
async function server(set) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-dnet-')), url = 'http://127.0.0.1:' + PORT, s = { dir, url, out: '' }; dirs.push(dir);
  s.start = async () => { const p = s.p = cp.spawn(process.execPath, [SERVER, '--room', 'draft', '--port', String(PORT), '--dir', dir, '--site', '--tick-ms', '200', '--no-alerts'], { stdio: ['ignore', 'pipe', 'pipe'] }); procs.push(p); p.stdout.on('data', (d) => { s.out += d; }); p.stderr.on('data', (d) => { s.out += d; }); p.gone = new Promise((r) => p.once('exit', r)); if (!await until(async () => (await fetch(url + '/api/status')).ok, 15000)) throw new Error('no server: ' + s.out); };
  s.stop = async () => { s.p.kill('SIGTERM'); await s.p.gone; }; s.call = async (m, p, tok, b) => { const h = { 'Content-Type': 'application/json' }; if (tok) h.Authorization = 'Bearer ' + tok; return (await fetch(url + p, { method: m, headers: h, body: b ? J(b) : undefined })).json(); };
  await s.start(); await until(() => /SETUP KEY: /.test(s.out)); const x = JSON.parse(J(SETUP)); Object.assign(x.settings, set); const su = await s.call('POST', '/api/setup', null, { key: /SETUP KEY: (\S+)/.exec(s.out)[1], commishPassword: 'commish-pass-1', setup: x }); if (!su.ok) throw new Error('setup: ' + su.err);
  s.cm = su.token; s.pw = su.passwords; s.tok = {}; for (const t of T) s.tok[t] = (await s.call('POST', '/api/login', null, { team: t, password: su.passwords[t] })).token;
  s.act = (t, a) => s.call('POST', '/api/act', t ? s.tok[t] : s.cm, { a }); s.view = async (t) => (await s.call('GET', '/api/state', t ? s.tok[t] : s.cm)).view; s.state = () => JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'));
  // the board after every change there ever was, from the records
  s.truth = () => { const S = JSON.parse(fs.readFileSync(path.join(dir, 'base.json'), 'utf8')), at = {}, mids = {}, picks = (X) => X.order.map((o) => o.t + ':' + (o.p || '') + (o.x || '')).join(' '); at[S.v] = picks(S); fs.readFileSync(path.join(dir, 'records.jsonl'), 'utf8').split('\n').filter(Boolean).forEach((l) => { const r = JSON.parse(l), a = r.r || r; if (a.tick) A.tick(S, a.at); else { const y = A.apply(S, JSON.parse(J(a))); if (a.m) mids[a.m] = [y.ok, a.by, a.a]; } at[S.v] = picks(S); }); return { at, mids, S }; };
  return s;
}

// ------------------------------------------------------------------ one phone's line
function line(port) {
  const L = { port, url: 'http://localhost:' + port, bad: 0, streams: 'ok', silent: false, down: false, page: 0, lose: 0, never: 0, socks: new Set(), sent: {}, asked: [], hits: {} }, hit = (k) => { L.hits[k] = (L.hits[k] || 0) + 1; };
  const gate = (r) => { hit('page'); r.writeHead(502, { 'Content-Type': 'text/html' }); r.end('<!DOCTYPE html><h1>502 Bad Gateway</h1>'); };
  const ask = (q, body) => new Promise((yes) => { const u = http.request({ host: '127.0.0.1', port: PORT, path: q.url, method: q.method, headers: q.headers }, (a) => yes(a)); u.on('error', () => yes(null)); u.end(body); q._u = u; });
  const read = (a) => new Promise((yes) => { const b = []; a.on('data', (d) => b.push(d)); a.on('end', () => yes(Buffer.concat(b))); a.on('error', () => yes(null)); });
  L.srv = http.createServer((q, r) => {
    const parts = []; q.on('data', (d) => parts.push(d)); q.on('error', () => {}); r.on('error', () => {});
    q.on('end', async () => {
      const body = Buffer.concat(parts), api = q.url.startsWith('/api/'), act = q.url === '/api/act', x = act ? JSON.parse(body) : null, dice = Math.random(); if (act) (L.sent[x.mid] = L.sent[x.mid] || { a: x.a, n: 0, ans: null }).n++;
      if (L.silent) return; if (api && L.page) return gate(r); if (act && L.never > 0) { L.never--; return q.socket.destroy(); }
      if (api && L.bad) { if (dice < 0.1 * L.bad) { hit('never arrived'); return q.socket.destroy(); } if (dice < 0.14 * L.bad) return gate(r); await sleep(Math.random() < 0.1 ? rnd(1500, 4000) : rnd(0, 500)); }
      const a = await ask(q, body); if (!a) return L.down ? gate(r) : q.socket.destroy();
      if (/event-stream/.test(a.headers['content-type'] || '')) {
        r.on('close', () => q._u.destroy()); if (L.streams === 'hold') { a.resume(); return; } r.writeHead(a.statusCode, a.headers); r.flushHeaders();
        let last = 0; a.on('data', (d) => { const w = L.bad ? rnd(0, 900) : 0; last = Math.max(last, Date.now() + w); setTimeout(() => { if (!L.silent) r.write(d); }, Math.max(0, last - Date.now())); }); a.on('end', () => r.end()); a.on('error', () => r.destroy()); if (L.bad) setTimeout(() => { hit('stream cut'); r.destroy(); }, rnd(3000, 16000)).unref(); return;
      }
      let b = await read(a); if (act && L.bad && Math.random() < 0.2) { hit('arrived twice'); const a2 = await ask(q, body); if (a2) b = await read(a2); }
      if (q.url === '/api/moved' && b) try { L.asked.push([JSON.parse(body).mid, JSON.parse(b)]); } catch (e) { /* not an answer */ }
      if (act && L.lose > 0) { L.lose--; return q.socket.destroy(); } if (api && L.bad) { if (Math.random() < 0.1 * L.bad) { hit('answer lost'); return q.socket.destroy(); } await sleep(Math.random() < 0.15 ? rnd(1500, 5000) : rnd(0, 700)); }
      if (!b || L.silent) return; const h = Object.assign({}, a.headers); delete h['transfer-encoding']; h['content-length'] = b.length; if (act) L.sent[x.mid].ans = 1; r.writeHead(a.statusCode, h); r.end(b);
    });
  });
  L.srv.on('connection', (s) => { L.socks.add(s); s.on('close', () => L.socks.delete(s)); s.on('error', () => {}); }); L.srv.on('clientError', (e, s) => s.destroy()); L.cut = () => L.socks.forEach((s) => s.destroy()); L.close = () => { L.cut(); L.srv.close(); };
  return new Promise((yes) => L.srv.listen(port, () => yes(L)));
}

// ------------------------------------------------------------------ a page, and in it a note of everything it ever showed
let B = null, T = [], ln = 0; const lines = [];
async function phone(s, t, o) {
  o = o || {}; const L = o.line || await line(PORT + 1 + (ln++ % 20)); if (!o.line) lines.push(L);
  const c = o.ctx || await B.newContext(o.wide ? { viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' } : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  if (!o.ctx) {
    await c.route(/^https?:/, (r) => (r.request().url().indexOf(L.url) === 0 ? r.continue() : r.abort()));
    if (s) await c.addInitScript((x) => { ['dp_', 'dps_'].forEach((k) => { if (!localStorage.getItem(k + 'dr_seen')) { localStorage.setItem(k + 'dr_conn', JSON.stringify(x)); localStorage.setItem(k + 'dr_seen', '1'); } }); }, { url: L.url, token: t ? s.tok[t] : s.cm, me: { t: t || null, c: !t } });
    await c.addInitScript(() => {
      window.__saw = {}; window.__said = []; let toast = '', notes = '';
      setInterval(() => {
        const r = window.DP && DP.draftRoom && DP.draftRoom.now(), v = r && r.v; if (!v) return; const k = (v.rid || 0) + ':' + v.v; if (!window.__saw[k]) window.__saw[k] = v.order.map((x) => x.t + ':' + (x.p || '') + (x.x || '')).join(' ');
        const e = document.querySelector('#toast'), t = e && e.style.display !== 'none' ? e.textContent : ''; if (t !== toast) { toast = t; if (t) window.__said.push(t); } const y = [...document.querySelectorAll('.drr-note')].map((z) => z.textContent).join(' | '); if (y !== notes) { notes = y; if (y) window.__said.push('note: ' + y); }
      }, 20);
    });
  }
  const p = await c.newPage(); p.line = L; p.ctx = c; p.t = t; p.setDefaultTimeout(15000); p.on('pageerror', (e) => errs.push((t || 'commissioner') + ': ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push((t || 'commissioner') + ': ' + m.text()); });
  await p.goto(L.url + '/#/draft-room', { waitUntil: 'commit' }); if (!o.noWait) await p.waitForFunction(() => window.DP && DP.draftRoom && DP.draftRoom.now() && DP.draftRoom.now().v && Object.keys(DP.draftRoom.now().v.pool || {}).length && document.querySelector('.drr-big'), null, { timeout: 60000 });
  p.txt = (q) => p.evaluate((x) => [...document.querySelectorAll(x)].map((e) => e.textContent.replace(/\s+/g, ' ').trim()).join(' | '), q); p.said = () => p.evaluate(() => window.__said); p.is = (f, ms, a) => until(() => p.evaluate(f, a), ms); p.press = (q) => (o.wide ? p.click(q) : p.tap(q));
  p.order = () => p.evaluate(() => DP.draftRoom.now().v.order.map((x) => x.p || '')); return p;
}
const shot = async (p, name) => { if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); await p.screenshot({ path: path.join(process.env.SHOTS, name + '.png') }); } };
const open1 = async (p, k) => { await p.waitForSelector('.drr-go'); await p.evaluate((i) => document.querySelectorAll('#dr-mid .drr-go')[i].click(), k || 0); await p.waitForSelector('#dr-yes'); return p.evaluate(() => document.querySelector('#modal-body h2').textContent.replace(/ at .*/, '')); }, yes = (p) => p.evaluate(() => document.querySelector('#dr-yes').click());
const pid = (s, name) => { const P = s.state().pool; return Object.keys(P).find((k) => P[k].n === name); };

const PARTS = {
  async crowd() {
    const s = await server(), M = []; await s.act(null, { type: 'cm.start' });
    for (const [i, t] of T.entries()) M.push(await phone(s, t, { wide: i % 3 === 2 })); M.push(await phone(s, T[4], { line: M[4].line, ctx: M[4].ctx })); M.forEach((p, i) => { p.line.bad = i === 3 || i === 8 ? 2.4 : 1; if (i === 1 || i === 6 || i === 11) p.line.streams = 'hold'; }); lines.forEach((l) => { if (l.streams === 'hold') l.cut(); });
    // in each page somebody who picks when a button is there, stars, writes, and sometimes tries out of turn
    for (const p of M) await p.evaluate(() => {
      window.__n = { press: 0, off: 0, chat: 0, early: 0 }; const rnd = (a, b) => a + Math.random() * (b - a); let busy = 0, wait = 0; const q = (x) => { const e = document.querySelector(x); return e && e.getClientRects().length ? e : null; };   // (a closed dialog's words stay in the page)
     
      window.__bot = setInterval(() => {
        const r = DP.draftRoom.now(), v = r && r.v; if (!v || busy || Date.now() < wait || v.status !== 'live') return; const L = document.querySelectorAll('#dr-mid .drr-go');
        if (L.length && !r.out && !r.unsure.length && !q('#dr-yes')) { busy = 1; setTimeout(() => { const b = document.querySelectorAll('#dr-mid .drr-go')[Math.floor(rnd(0, 6))]; if (!b) { busy = 0; return; } b.click(); setTimeout(() => { const y = q('#dr-yes'); if (y && !y.disabled) { window.__n.press++; y.click(); wait = Date.now() + 700; } else if (y) { window.__n.off++; DP.ui.closeModal(); } busy = 0; }, rnd(100, 900)); }, rnd(100, 700)); return; }
        const d = Math.random(); if (d < 0.006) { const b = document.querySelectorAll('#dr-mid .drr-star')[Math.floor(rnd(0, 15))]; if (b) b.click(); } else if (d < 0.009) { const i = q('#dr-chat'); if (i) { i.value = r.me.t + ' says ' + (++window.__n.chat) + (window.__tab || ''); i.form.requestSubmit(); } else { const g = q('[data-dr="side:log"], [data-dr="ph:log"]'); if (g) { g.click(); setTimeout(() => { const h = q('[data-dr="ph:players"]'); if (h) h.click(); }, 1500); } } }
        else if (d < 0.012) { const i = v.order.findIndex((x, k) => k > v.turn.i + 1 && x.t === r.me.t && !x.p); if (i > 0) { window.__n.early++; r.call('POST', '/api/act', { a: { type: 'pick', i, pid: DPD.left(v)[0].id }, mid: 'early-' + Math.random() }); } }
      }, 120);
    });
    await M[14].evaluate(() => { window.__tab = ' (second tab)'; });
    let over = false, slept = 0, cmDid = { pick: 0, undo: 0, trade: 0 }; const t1 = Date.now(), jobs = [];
    // three phones that sleep now and then: the page stands still and its line is dead, then everything it had open is gone
    for (const i of [0, 4, 9]) jobs.push((async () => { const p = M[i], C = await p.ctx.newCDPSession(p); while (!over) { await sleep(rnd(9000, 20000)); if (over) break; slept++; await C.send('Page.setWebLifecycleState', { state: 'frozen' }).catch(() => {}); p.line.silent = true; await sleep(rnd(4000, 9000)); p.line.silent = false; p.line.cut(); await C.send('Page.setWebLifecycleState', { state: 'active' }).catch(() => {}); } })());
    jobs.push((async () => { while (!over) { await sleep(rnd(3500, 8000)); const v = await s.view(); if (over || v.status !== 'live') break; const d = Math.random(), i = v.turn.i, go = v.order.map((x, k) => k).filter((k) => k > i + 1 && !v.order[k].p); if (d < 0.4) { const P = A.left(s.state()), r = await s.act(null, { type: 'cm.pick', i, pid: P[Math.floor(rnd(0, 6))].id }); if (r.ok) cmDid.pick++; } else if (d < 0.7 && v.last) { if ((await s.act(null, { type: 'cm.undo', s: v.last.s })).ok) cmDid.undo++; } else if (go.length) { const k = go[Math.floor(rnd(0, go.length))]; if ((await s.act(null, { type: 'cm.trade', picks: [[k, v.order[k].t, T[Math.floor(rnd(0, 14))]]] })).ok) cmDid.trade++; } } })());
    const done = await until(async () => (await s.view()).status === 'done', 260000); over = true; await Promise.all(jobs); ok(done, 'crowd: all 42 picks are made in ' + Math.round((Date.now() - t1) / 1000) + ' s', M[0] && await M[0].txt('#dr-top'));
    for (const p of M) await p.evaluate(() => clearInterval(window.__bot)); for (const l of lines) { l.bad = 0; l.silent = false; }
    const v = (await s.view()).v; ok(await until(async () => (await Promise.all(M.map((p) => p.evaluate(() => { const r = DP.draftRoom.now(); return r.v.v + '/' + r.unsure.length + '/' + (r.out ? 1 : 0); })))).every((x) => x === v + '/0/0'), 60000), 'crowd: every page ends with the last change, and knows of every pick it sent', await Promise.all(M.map((p) => p.evaluate(() => [DP.draftRoom.now().v.v, DP.draftRoom.now().unsure.length, DP.draftRoom.now().on])))); await sleep(1500);
    const R = s.truth(), end = R.at[v], all = R.S.log; let views = 0, press = 0, off = 0, chats = 0; ok(J(R.S.order) === J(s.state().order), 'crowd: the records give the server\'s draft');
    for (const [k, p] of M.entries()) {
      const x = await p.evaluate(() => ({ saw: window.__saw, said: window.__said, n: window.__n, log: DP.draftRoom.now().log.map((e) => [e.s, e.k, e.u || 0]), board: DP.draftRoom.now().v.order.map((y) => y.t + ':' + (y.p || '') + (y.x || '')).join(' ') })), who = p.t + (k === 14 ? ' (second tab)' : ''), wrong = Object.keys(x.saw).filter((y) => x.saw[y] !== R.at[+y.split(':')[1]]); views += Object.keys(x.saw).length; press += x.n.press; off += x.n.off; chats += x.n.chat;
      ok(!wrong.length, 'crowd: ' + who + ' was shown a board the server never had', wrong.slice(0, 2).map((y) => [y, x.saw[y], R.at[+y.split(':')[1]]])); ok(x.board === end, 'crowd: ' + who + ' ends with the server\'s board'); ok(J(x.log) === J(all.map((e) => [e.s, e.k, e.u || 0])), 'crowd: ' + who + ' has the whole history, every line once', [x.log.length, all.length]);
      x.said.forEach((y) => { const m = /^You took (.+) at (\d\.\d\d)/.exec(y); if (m) ok(all.some((e) => e.k === 'pick' && e.t === p.t && e.n === m[1] && e.l === m[2]), 'crowd: ' + who + ' was told "' + y + '", and there is no such pick'); });
    }
    let sent = 0, twice = 0, asked = 0; for (const l of lines) { Object.keys(l.sent).forEach((m) => { sent++; if (l.sent[m].n > 1) twice++; }); l.asked.forEach(([m, j]) => { asked++; if (j.ok) ok(j.done === !!(R.mids[m] && R.mids[m][0]), 'crowd: "did it count?" was answered wrongly', [m, j, R.mids[m]]); }); }
    const said = all.filter((e) => e.k === 'chat').map((e) => e.t + e.x); ok(said.length === new Set(said).size, 'crowd: no message stands there twice', said.filter((x, i) => said.indexOf(x) !== i)); ok(press >= 25 && sent > 40 && twice >= 3, 'crowd: enough happened', [press, sent, twice]);
    const h = {}; lines.forEach((l) => Object.keys(l.hits).forEach((k) => { h[k] = (h[k] || 0) + l.hits[k]; })); console.log('     crowd: ' + views + ' boards looked at, ' + press + ' picks pressed (' + off + ' questions overtaken), ' + sent + ' moves of which ' + twice + ' sent again, ' + asked + ' asked about, ' + chats + ' messages, phones asleep ' + slept + ' times; commissioner ' + J(cmDid) + '; the lines: ' + J(h)); await shot(M[0], 'net-crowd'); for (const p of new Set(M.map((x) => x.ctx))) await p.close(); await s.stop();
  },
  async lost() {
    const s = await server(); await s.act(null, { type: 'cm.start' }); const [a, b] = SETUP.order.map((x) => x.t), P = await phone(s, a), Q = await phone(s, b === a ? T.find((t) => t !== a) : b);
    let name = await open1(P); P.line.lose = 1; await yes(P); ok(await P.is(() => /^Sending: /.test((document.querySelector('#dr-way') || {}).textContent || ''), 1500), 'lost: while it is on its way the page says so', await P.txt('#dr-top')); await shot(P, 'net-sending'); ok(await P.is((x) => new RegExp('You took ' + x).test(window.__said.join('\n')), 8000, name), 'lost: the answer is lost, the page asks again and hears that it counted', await P.said()); ok(s.state().order[0].p === pid(s, name) && s.state().log.filter((e) => e.k === 'pick').length === 1, 'lost: once'); ok(!(await P.$('#dr-way')), 'lost: and nothing is on its way any more');
    // the pick doesn't arrive, whatever the page does: it says that it doesn't know, then that it didn't count
    const u = s.state().turn.t, X = u === Q.t ? Q : u === P.t ? P : await phone(s, u); name = await open1(X, 1); X.line.never = 9; await yes(X); ok(await X.is(() => /^No answer yet: .+ at 1\.02\./.test((document.querySelector('#dr-way') || {}).textContent || ''), 15000), 'lost: no answer to any try: it says that it doesn\'t know', await X.txt('#dr-top')); await shot(X, 'net-unsure'); X.line.never = 0;
    ok(await X.is(() => /it never reached the draft, so it didn't count\. Pick again\./.test([...document.querySelectorAll('.drr-note')].map((e) => e.textContent).join()), 8000), 'lost: and that it didn\'t count, once it has asked', await X.txt('.drr-note')); await shot(X, 'net-didnt'); ok(!s.state().order[1].p, 'lost: it didn\'t'); await X.evaluate(() => document.querySelector('[data-dr="note:0"]').click()); ok(!/never reached/.test(await X.txt('#dr-top')), 'lost: OK takes the line away');
    // and one that did arrive, with no answer
    name = await open1(X, 2); X.line.lose = 9; await yes(X); ok(await X.is(() => /it did get through, and it counts\./.test(window.__said.join('\n')), 20000), 'lost: arrived, and nothing came back: the page finds out that it counts', await X.said()); X.line.lose = 0; ok(s.state().order[1].p === pid(s, name), 'lost: it does'); ok(s.state().log.filter((e) => e.k === 'pick').length === 2, 'lost: once');
    // a star still on its way doesn't swallow the press on Pick
    const w = s.state().turn.t, Y = w === X.t ? X : w === P.t ? P : w === Q.t ? Q : await phone(s, w); await Y.evaluate(() => { const f = window.fetch; window.fetch = (u1, o) => (/api\/act/.test(u1) && /"queue"/.test(o.body) ? new Promise((r) => setTimeout(r, 2500)).then(() => f(u1, o)) : f(u1, o)); document.querySelectorAll('#dr-mid .drr-star')[4].click(); }); await sleep(100); await Y.evaluate(() => document.querySelectorAll('#dr-mid .drr-go')[0].click()); ok(await Y.is(() => !!document.querySelector('#dr-yes'), 1000), 'lost: Pick works while a star is still being sent'); await Y.evaluate(() => DP.ui.closeModal());
    for (const p of [P, Q, X, Y]) await p.ctx.close().catch(() => {}); await s.stop();
  },
  async hold() {
    const s = await server(); await s.act(null, { type: 'cm.start' }); const a = SETUP.order[0].t, L = await line(PORT + 1 + (ln++ % 20)); lines.push(L); L.streams = 'hold'; const P = await phone(s, T.find((t) => t !== a), { line: L, noWait: true });
    // (a stream that is held back from the start: the page never had a board, so the first one comes by asking too)
    ok(await P.is(() => !!(DP.draftRoom.now() && DP.draftRoom.now().v), 25000), 'hold: the board comes without a stream'); const w = Object.keys(s.state().pool)[3]; await s.act(a, { type: 'pick', i: 0, pid: w }); ok(await P.is((x) => DP.draftRoom.now().v.order[0].p === x, 9000, w), 'hold: a pick is there within a few seconds'); await sleep(9000); const x = await P.evaluate(() => ({ on: DP.draftRoom.now().on, said: window.__said.join(' ') })); ok(!x.on && !/No connection|doesn't answer/.test(x.said), 'hold: and nobody is told that there is no connection', x); L.silent = true; L.cut(); ok(await P.is(() => /No connection to the draft/.test(document.querySelector('#dr-top').textContent), 30000), 'hold: when nothing comes at all it is said'); L.silent = false; L.cut(); ok(await P.is(() => !/No connection/.test(document.querySelector('#dr-top').textContent), 30000), 'hold: and goes again'); await P.ctx.close(); await s.stop();
  },
  async same() {
    const s = await server(); await s.act(null, { type: 'cm.start' }); const a = SETUP.order[0].t, P = await phone(s, a, { wide: true }), L0 = Object.keys(s.state().pool);
    let name = await open1(P), id = pid(s, name); await s.act(null, { type: 'cm.pick', i: 0, pid: L0.find((x) => x !== id) }); ok(await P.is(() => document.querySelector('#dr-yes').disabled && /1\.01 has just been made: /.test(document.querySelector('#dr-askno').textContent), 3000), 'same: the commissioner made the pick: the open question says so and its button is off', await P.txt('#modal-body')); await shot(P, 'net-overtaken'); await P.evaluate(() => DP.ui.closeModal());
    await s.act(null, { type: 'cm.undo', s: (await s.view()).last.s }); await P.is(() => DP.draftRoom.now().v.turn.i === 0 && !!document.querySelector('.drr-go')); await s.act(null, { type: 'cm.skip', i: 0 }); await P.is(() => DP.draftRoom.now().v.turn.i === 1); name = await open1(P); id = pid(s, name); await s.act(null, { type: 'cm.pick', i: 1, pid: id }); ok(await P.is(() => document.querySelector('#dr-yes').disabled && /has just gone to .+ at 1\.02\./.test(document.querySelector('#dr-askno').textContent), 3000), 'same: the player went to somebody else meanwhile', await P.txt('#modal-body')); await P.evaluate(() => DP.ui.closeModal()); await s.act(null, { type: 'cm.undo', s: (await s.view()).last.s }); await s.act(null, { type: 'cm.open', i: 0 }); await P.is(() => DP.draftRoom.now().v.turn.i === 0);
    // both at the same moment: one of the two counts, and the other one hears why not
    let mine = 0, theirs = 0; for (let k = 0; k < 8; k++) {
      await P.is(() => DP.draftRoom.now().v.turn.i === 0 && !DP.draftRoom.now().out && !!document.querySelector('.drr-go')); await P.evaluate(() => { window.__said = []; }); name = await open1(P, k % 3); id = pid(s, name); const other = L0.filter((x) => x !== id)[k], press = async () => { await P.evaluate(() => { const y = document.querySelector('#dr-yes'); if (y && !y.disabled) { y.click(); return; } if (y) window.__said.push('(off) ' + document.querySelector('#dr-askno').textContent); }); };
      const [r] = await Promise.all([sleep(k * 5).then(() => s.act(null, { type: 'cm.pick', i: 0, pid: other })), press()]); await P.is(() => !DP.draftRoom.now().out, 5000); const o = s.state().order[0]; ok(r.ok ? o.p === other : o.p === id && /has been made|just been made|already|Something else/i.test(r.err), 'same: one of the two is on the board, the other is told', [r.ok, r.err, o.p]); if (o.p === id) mine++; else theirs++;
      ok(await P.is((x) => new RegExp(x).test(window.__said.join('\n')), 4000, o.p === id ? 'You took ' + name.replace(/[^\w ]/g, '.') : '1\\.01|off|made'), 'same: and the manager reads what happened', await P.said()); ok((await P.order())[0] === o.p, 'same: the page has the server\'s board'); await P.evaluate(() => DP.ui.closeModal()); await s.act(null, { type: 'cm.undo', s: (await s.view()).last.s });
    } console.log('     same: of 8 at once the manager\'s press came first ' + mine + ' times, the commissioner\'s ' + theirs); await P.ctx.close(); await s.stop();
  },
  async sleep() {
    const s = await server(); await s.act(null, { type: 'cm.start' }); const O = SETUP.order.map((x) => x.t), a = O[0], P = await phone(s, a), P2 = await phone(s, a, { line: P.line, ctx: P.ctx }), left = () => A.left(s.state()).map((p) => p.id);
    await P.evaluate(() => document.querySelectorAll('#dr-mid .drr-star')[2].click()); ok(await P2.is(() => DP.draftRoom.now().v.my.l.length === 1 && /1/.test((document.querySelector('.drr-n') || {}).textContent || ''), 3000), 'sleep: a star in one tab is in the other'); await open1(P); const [n1] = [await open1(P2, 3)]; await Promise.all([yes(P), yes(P2)]); ok(await until(async () => s.state().order[0].p, 3000) && s.state().log.filter((e) => e.k === 'pick').length === 1, 'sleep: both tabs press at once: one pick'); await P.is(() => !DP.draftRoom.now().out); await P2.is(() => !DP.draftRoom.now().out); ok((await P.order())[0] === (await P2.order())[0], 'sleep: and both show the same one', n1);
    const C = await P.ctx.newCDPSession(P); await P.evaluate(() => { window.__said = []; }); await C.send('Page.setWebLifecycleState', { state: 'frozen' }).catch(() => {}); P.line.silent = true; for (let i = 1; i < 9; i++) await s.act(O[i], { type: 'pick', i, pid: left()[i] }); await s.act(null, { type: 'cm.trade', picks: [[9, O[9], a]] }); await sleep(3000); P.line.silent = false; P.line.cut(); await C.send('Page.setWebLifecycleState', { state: 'active' }).catch(() => {});
    const t = Date.now(), up = await P.is(() => DP.draftRoom.now().v.turn && DP.draftRoom.now().v.turn.i === 9 && /You're on the clock/.test(document.querySelector('.drr-big').textContent) && !!document.querySelector('.drr-go'), 25000); ok(up, 'sleep: back after eight picks and a trade: it is up, with a pick it didn\'t have before', await P.txt('#dr-top')); console.log('     sleep: up to date ' + ((Date.now() - t) / 1000).toFixed(1) + ' s after waking'); ok(await P.is(() => DP.draftRoom.now().log.length === 0 || DP.draftRoom.now().log[DP.draftRoom.now().log.length - 1].k === 'trade', 4000), 'sleep: with the whole history'); await P.ctx.close(); await s.stop();
  },
  async gone() {
    const s = await server(), P = await phone(s, T[0]); P.line.page = 1; await P.reload();   // (the pages still come: the site is on GitHub, the draft's server is not)
     ok(await P.is(() => /doesn't answer/.test((document.querySelector('#dr-top') || {}).textContent || ''), 15000), 'gone: a saved sign-in whose server is gone says so', await P.txt('#main')); ok(await P.evaluate(() => ['#dr-findrow', '#dr-menu'].every((x) => !document.querySelector(x).getClientRects().length)), 'gone: with nothing on the page that needs a draft'); await shot(P, 'net-gone'); await P.press('#dr-top [data-dr="out"]'); await P.waitForSelector('dialog.ask'); await sleep(450); await P.press('dialog.ask .btn.primary, dialog.ask .btn[value="ok"]'); ok(await P.is(() => !!document.querySelector('#dr-go'), 4000), 'gone: and there is a way out, to the practice and another address'); await P.ctx.close();
    // the server restarting behind its address: the pick waits, and counts
    await s.act(null, { type: 'cm.start' }); const a = SETUP.order[0].t, Q = await phone(s, a); const name = await open1(Q); Q.line.page = 1; await yes(Q); await sleep(2200); ok(/Sending/.test(await Q.txt('#dr-top')), 'gone: an error page in the server\'s place is no answer', await Q.said()); Q.line.page = 0; ok(await Q.is((x) => new RegExp('You took ' + x).test(window.__said.join('\n')), 9000, name), 'gone: the pick goes through when the server is back', await Q.said()); ok(s.state().order[0].p === pid(s, name), 'gone: and counts'); await Q.ctx.close(); await s.stop();
  },
  async list() {
    const s = await server(); await s.act(null, { type: 'cm.start' }); const O = SETUP.order.map((x) => x.t), a = O[0], P = await phone(s, a, { wide: true }), key0 = Object.keys(s.state().pool);
    // a manager who runs the draft too
    ok(!(await P.$('#dr-menu [data-dr="pause"]')), 'list: a manager has no commissioner\'s buttons'); await P.click('#dr-menu summary'); await P.click('#dr-menu [data-dr="elevate"]'); await P.fill('#dr-ep', 'wrong-password'); await P.click('#dr-ef .btn.primary'); ok(await P.is(() => /Wrong commissioner password/.test(document.querySelector('#dr-ee').textContent)), 'list: the commissioner\'s password is asked for'); await P.fill('#dr-ep', 'commish-pass-1'); await P.click('#dr-ef .btn.primary'); ok(await P.is(() => DP.draftRoom.now().me.c && DP.draftRoom.now().me.t && !!document.querySelector('#dr-menu [data-dr="pause"]') && !!document.querySelector('.drr-star')), 'list: with it one device has the team and the commissioner\'s buttons'); await P.reload(); ok(await P.is(() => DP.draftRoom.now() && DP.draftRoom.now().v && DP.draftRoom.now().me.c && DP.draftRoom.now().me.t, 20000), 'list: after a reload too');
    // a newer list: the site's of today, against one that is short of somebody and has somebody who has gone
    const mine = await P.evaluate(() => DP.draftRoom.players().length), short = JSON.parse(J(SETUP.pool)).slice(1).concat([{ id: 'n99', n: 'Gone Elsewhere', g: 'D' }]); await s.act(null, { type: 'cm.pool', pool: short, asof: '2026-12-01', held: {} }); await P.is(() => !!DP.draftRoom.now().v.pool.n99); await P.click('#dr-menu summary'); await P.click('#dr-menu [data-dr="pool"]'); const t = await P.txt('#modal-body'); ok(new RegExp('New: ' + SETUP.pool[0].n).test(t) && /Not on it any more .*: Gone Elsewhere\./.test(t), 'list: what would change is said first', t); await shot(P, 'net-list'); await P.click('#dr-do'); ok(await P.is(() => { const v = DP.draftRoom.now().v; return !v.pool.n99; }, 5000) && Object.keys(s.state().pool).length === mine, 'list: then the list is the site\'s', [mine, Object.keys(s.state().pool).length]); ok(J(Object.keys(s.state().pool).sort()) === J(key0.sort()), 'list: the same players as at the start');
    // on the clock with a queue that picks by itself, and empty: a star is a pick, so it is asked
    const auto = '#dr-side [data-dr="auto"]'; await P.click('[data-dr="side:queue"]'); await P.click(auto); await P.is(() => DP.draftRoom.now().v.my.on === 1); await P.click('#dr-mid tr:nth-child(3) .drr-star'); await P.waitForSelector('dialog.ask'); ok(/^Take .+ at 1\.01\?/.test(await P.txt('dialog.ask')), 'list: a star that would be the pick asks first', await P.txt('dialog.ask')); await sleep(450); await P.click('dialog.ask [value="no"]'); await sleep(400); ok(!s.state().nq[a].l.length && !s.state().order[0].p, 'list: no: nothing happened'); await P.click(auto); await P.is(() => DP.draftRoom.now().v.my.on === 0); await P.click('#dr-mid tr:nth-child(3) .drr-star'); await P.is(() => DP.draftRoom.now().v.my.l.length === 1); await P.click(auto); await P.waitForSelector('dialog.ask'); ok(/^Take .+ at 1\.01\?/.test(await P.txt('dialog.ask')), 'list: so does the switch, with somebody in the queue'); await sleep(450); await P.click('dialog.ask [value="no"]'); await sleep(200); ok(!(await P.isChecked(auto)) && !s.state().nq[a].on, 'list: no: it is off again'); await P.click(auto); await P.waitForSelector('dialog.ask'); await sleep(450); await P.click('dialog.ask [value="ok"]'); ok(await until(() => s.state().order[0].how === 'q', 8000), 'list: yes: the queue picks'); await P.ctx.close(); await s.stop();
  }
};

(async () => {
  const S0 = await K.open({ team: 'ROO' }); T = await S0.page.evaluate(() => DP.E.teams.slice()); SETUP = await S0.page.evaluate(() => DP.draftRoom.setup({ takeBack: true, ahead: true }, 'net')); await S0.browser.close(); B = await require(process.env.PW_PATH || 'playwright').chromium.launch();
  for (const k of Object.keys(PARTS)) if (!ONLY.length || ONLY.includes(k)) { const f0 = fails, t = Date.now(); try { await PARTS[k](); } catch (e) { ok(false, k + ' itself: ' + e.stack.split('\n').slice(0, 4).join(' ')); } console.log((fails > f0 ? 'FAIL ' : 'ok   ') + k + ', ' + Math.round((Date.now() - t) / 1000) + ' s'); lines.forEach((l) => l.close()); lines.length = 0; ln = 0; for (const p of procs) if (p.exitCode === null) { p.kill('SIGKILL'); await p.gone; } await sleep(200); }
  ok(!errs.length, 'no page had an error', errs.slice(0, 5)); await B.close();
})().catch((e) => { fails++; console.log('FAIL the check itself:', e.stack.slice(0, 900)); }).then(() => { dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })); console.log(fails ? '❌ ' + fails + ' of ' + n + ' failed' : '✅ draft network: ' + n + ' checks passed, in ' + Math.round((Date.now() - T0) / 1000) + ' s'); process.exit(fails ? 1 : 0); });
