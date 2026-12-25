#!/usr/bin/env node
/* A full auction room to look at or to test in: the league's own teams, contracts, cap space and free agents (as the setup page builds them), the
   auction open with 42 players up (3 per team, 24-hour clocks), some two hundred lines of activity, some thirty messages in the chat, a few sales, queues.

   node tools/test/auction_busy.js --port 8890            stays up until Ctrl+C; prints the address and every password
   const B = await require('./auction_busy')({ port, lots, bids, chat, sold, settings })     for a check:
     B.url, B.su (the setup's answer: token, passwords), B.teams (the busiest first), B.tok[team], B.act(team or 'cm', move), B.view(team), B.call(), B.browser(chromium),
     o.before(B): called while the auction is still being set up; o.doc(setup): to change the setup first
     (B.url can be changed for the pages: another way to the same server)
     B.page(browser, team or '*commish*', options) -> a page signed in and in the room, B.errs, B.stop() */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const X = require('./auction_bots.js'), onAsk = require('./ask_kit');
const REPO = path.resolve(__dirname, '../..'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = async function busy(o) {
  o = Object.assign({ port: 8890, lots: 42, bids: 150, chat: 32, sold: 5, settings: {}, server: [] }, o || {});
  const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-busy-')), url = 'http://localhost:' + o.port, r = X.rng(X.hash('busy' + (o.seed || 1)));
  const srv = cp.spawn(process.execPath, [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(o.port), '--dir', DIR, '--site', '--tick-ms', '200'].concat(o.server), { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; }); process.on('exit', () => { try { srv.kill('SIGTERM'); } catch (e) { /* gone */ } });
  for (let i = 0; i < 300 && !/SETUP KEY: (\S+)/.test(out) && srv.exitCode === null; i++) await sleep(100);
  if (!/SETUP KEY: /.test(out)) throw new Error('the server didn\'t start: ' + (/EADDRINUSE/.test(out) ? 'port ' + o.port + ' is taken, choose another one' : out.slice(-600)));
  const call = async (m, p, tok, b) => (await fetch(url + p, { method: m, headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: b ? JSON.stringify(b) : undefined })).json();
  const doc = X.setupNext(); Object.assign(doc.settings, { sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } }, o.settings); if (o.doc) o.doc(doc);
  const su = await call('POST', '/api/setup', null, { key: (/SETUP KEY: (\S+)/.exec(out) || [])[1], setup: doc, commishPassword: 'commish-pass-1' }); if (!su.ok) throw new Error('setup: ' + su.err + out.slice(-400));
  const T = doc.teams.map((x) => x.t), tok = { cm: su.token }, errs = []; for (const t of T) tok[t] = (await call('POST', '/api/login', null, { team: t, password: su.passwords[t] })).token;
  const act = async (who, a) => call('POST', '/api/act', tok[who], { a }), must = async (who, a) => { const x = await act(who, a); if (!x.ok) throw new Error(who + ' ' + JSON.stringify(a) + ': ' + x.err); return x; };
  const view = async (who) => (await call('GET', '/api/state', tok[who || 'cm'])).view;
  const page = async (br, t, opt, route) => {
    const ctx = await br.newContext(Object.assign({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' }, opt || {})), pg = await ctx.newPage(); pg.setDefaultTimeout(20000); pg._asked = [];
    pg.on('pageerror', (e) => errs.push(t + ' pageerror: ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/live-data/.test(m.location().url) && !/status of 4\d\d|ERR_INTERNET|ERR_NETWORK_CHANGED|ERR_CONNECTION|Failed to load resource/.test(m.text())) errs.push(t + ': ' + m.text()); });
    onAsk(pg, (d) => { pg._asked.push(d.message()); if (pg._no) { pg._no = 0; d.dismiss(); } else d.accept(d.defaultValue()); });
    await pg.goto(base.url + '/#/auction-setup?server=' + encodeURIComponent(base.url)); await pg.waitForSelector('#aur-lt'); await pg.selectOption('#aur-lt', t); await pg.fill('#aur-lp', t === '*commish*' ? 'commish-pass-1' : su.passwords[t]); await pg.click('#aur-lf2 button.primary');
    await pg.waitForFunction(() => DP.AU.live === 'live' && DP.AU.v); await pg.evaluate((x) => { location.hash = x; }, route || '#/auction-room'); await pg.waitForSelector('.aur-lot:visible, .aur-lc:visible, .aur:visible, #aur-bar > *:visible, .amy-i:visible'); return pg;
  };
  const base = { url, su, T, tok, doc, errs, call, act, must, view, page, dir: DIR, srv, stop: () => { srv.kill('SIGTERM'); } };
  if (o.before) await o.before(base);
  await must('cm', { type: 'cm.start', force: 1 });
  // the players: the ones the league would fight over first, then others, a third each forwards, defense, goalies as they come
  const free = doc.pool.filter((p) => p.v).sort((a, b) => b.v - a.v).map((p) => p.id), val = {}; doc.pool.forEach((p) => { val[p.id] = p.v || 100; });
  let k = 0; const put = async (t) => { while (k < free.length) { const x = await act(t, { type: 'nominate', pid: free[k++], amt: 100 }); if (x.ok) return true; if (/^No |Slow down|full/.test(x.err) || !/already|sold|hometown/i.test(x.err)) return false; } return false; };
  for (let i = 0; i < o.sold; i++) await must('cm', { type: 'cm.assign', pid: free[k++], team: T[(i * 5) % T.length], amt: Math.round(val[free[k - 1]] / 10) * 10 + 30, force: true });
  for (let i = 0, n = 0; n < o.lots && i < o.lots * 3; i++) if (await put(T[i % T.length])) n++;   // (a team with two open spots has two up; another gets one more below)
  const say = ['Anybody else asleep?', 'Good luck everyone', 'That was quick', 'No way he goes for that', 'I need a goalie', 'Who has the most cap left?', 'Dinner, back in an hour', 'Nice one', 'Outbid again', 'My phone is at 4%', 'Trade you a 2nd for him', 'Is it still open on Sunday?', 'A longer message, to see how two or three lines of text look next to the shorter ones in this narrow column of the room'];
  let nb = 0, nc = 0;
  for (let i = 0; i < o.bids * 4 && (nb < o.bids || nc < o.chat); i++) {
    const t = T[Math.floor(r() * T.length)];
    if (nc < o.chat && r() < 0.2) { nc++; await act(t, { type: 'chat', text: say[Math.floor(r() * say.length)] }); continue; }
    if (nb >= o.bids) continue;
    const v = await view('cm'), L = v.lots[Math.floor(r() * v.lots.length)], next = L.bid + 10, lim = val[L.pid]; if (L.by === t || next > lim) continue;
    const x = await act(t, r() < 0.3 ? { type: 'max', pid: L.pid, amt: Math.round((next + r() * (lim - next)) / 10) * 10 } : { type: 'bid', lot: L.id, amt: Math.min(lim - (lim % 10), next + Math.floor(r() * 5) * 10) }); if (x.ok) nb++;
  }
  for (let i = 0; i < T.length && (await view('cm')).lots.length < o.lots; i++) { await act('cm', { type: 'cm.team', team: T[i], tok: 1 }); await put(T[i]); }
  await act('cm', { type: 'chat', note: 1, text: 'We go on until Sunday evening. Questions to me in the chat.' });
  const v = await view('cm'), stake = {}; v.lots.forEach((l) => { stake[l.by] = (stake[l.by] || 0) + 1; });
  const teams = T.slice().sort((a, b) => (stake[b] || 0) - (stake[a] || 0));
  for (const t of teams.slice(0, 4)) await act(t, { type: 'queue', on: 'now', items: free.slice(k, k + 6).map((pid) => ({ pid })) });
  return Object.assign(base, { teams, free: free.slice(k) });
};

if (require.main === module) {
  const a = process.argv, i = a.indexOf('--port'), num = (n, d) => { const j = a.indexOf(n); return j > 0 ? +a[j + 1] : d; };
  module.exports({ port: i > 0 ? +a[i + 1] : 8890, lots: num('--lots', 42), bids: num('--bids', 150), chat: num('--chat', 32) }).then(async (B) => {
    const v = await B.view(); console.log(B.url + '/#/auction-setup\nCommissioner (no team): commish-pass-1'); const named = Object.fromEntries(v.teams.map((x) => [x.t, x.name])); B.teams.forEach((t) => console.log(named[t] + ': ' + B.su.passwords[t]));
    console.log(v.lots.length + ' up, ' + v.done.length + ' sold, ' + v.seq + ' lines. Ctrl+C stops it.'); ['SIGINT', 'SIGTERM'].forEach((s) => process.on(s, () => { B.stop(); process.exit(0); })); setInterval(() => {}, 1e9);
  }, (e) => { console.error(e); process.exit(1); });
}
