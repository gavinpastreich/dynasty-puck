#!/usr/bin/env node
/* The auction room on bad networks, in real browsers (Playwright), about a minute. Every phone reaches the auction server
   (tools/auction-server/server.js) through a network of its own (net() below) that can be cut, go silent, lose an answer after
   the server got the move, answer with an error page, hold live streams back, let them through late, or crawl:
   - a bid whose answer is lost counts once, and the phone says the right thing; one that never got there says so;
   - streams held back (Cloudflare's quick tunnels, some offices): the room is checked every few seconds instead;
   - a phone asleep 20 minutes, one with a wrong clock or another time zone, one that keeps no sign-in, a slow network;
   - two tabs and two devices of one team; an older page than the server; the site's offline copy;
   - the server stopped, taken back to a backup, and its folder put back, with rooms open;
   - two moves on the same thing, the first lost or stuck on the way: the newer one stands; an answer, a page of the history or a list of players
     from before a backup was put back that comes after it; a password and an announcement whose answer is lost or slow;
   - fourteen rooms asking every few seconds from one address: what that costs the server;
   - the parts of the auction that are left out because the phone has them (A.leave): a line that loses, doubles or garbles
     a message, a server that knows nothing of it. And every auction any phone here ever took over is held against the whole
     one at the same number, letter for letter (view_kit.js), while players are being sold all along.
   Usage: node tools/test/auction_network_check.js   (ports from PORT, 8951 by default; ONLY=sleep,clock runs some; V=1 prints all;
   STALE=1 plants phones that show an old list of sales: the last check must then fail) */
'use strict';
const onAsk = require('./ask_kit'), VK = require('./view_kit');
const { chromium } = require('playwright'), http = require('http'), cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const REPO = path.resolve(__dirname, '../..'), PORT = +(process.env.PORT || 8951), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-net-')), ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const URL0 = 'http://127.0.0.1:' + PORT, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), T0 = Date.now();
let pass = 0, fail = 0;
// Most checks here are about time, and a busy machine can miss one: a part with a failure is run once more, and only what
// fails twice counts. A second try is always printed, so a check that keeps needing one is seen.
const RUN = new (require('async_hooks').AsyncLocalStorage)(), at = () => ((Date.now() - T0) / 1000).toFixed(1);
const ok = (c, m) => { const r = RUN.getStore(); if (r) { r.n++; if (!c) r.bad.push(m); } else if (c) pass++; else fail++; if (!c) console.log((r && r.first ? 'MISS ' : 'FAIL ') + at() + ' ' + m); else if (process.env.V) console.log('ok   ' + at() + ' ' + m); return !!c; };
const until = async (f, ms) => { for (const t = Date.now(); ;) { let r = null; try { r = await f(); } catch (e) { /* the page is loading */ } if (r) return r; if (Date.now() - t > (ms || 8000)) return null; await sleep(60); } };

// ------------------------------------------------------------------ the auction server
let srv = null;
async function start(dir) {
  srv = cp.spawn(process.execPath, [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', dir || DIR, '--site', '--tick-ms', '200', '--no-alerts'], { stdio: ['ignore', 'pipe', 'pipe'] });
  srv.out = ''; srv.stdout.on('data', (d) => { srv.out += d; }); srv.stderr.on('data', (d) => { srv.out += d; }); const p = srv; p.gone = new Promise((r) => p.once('exit', r));
  if (!await until(() => fetch(URL0 + '/api/status').then((r) => r.ok), 20000)) throw new Error('server did not start: ' + srv.out);
  if (srv.exitCode !== null) throw new Error('something else answers on port ' + PORT + ', this check\'s own server stopped: ' + srv.out.slice(0, 300));
}
const kill = async () => { srv.kill('SIGKILL'); await srv.gone; };
process.on('exit', () => { try { srv.kill('SIGKILL'); } catch (e) { /* gone */ } });
const call = async (method, p, tok, b) => { const h = { 'Content-Type': 'application/json' }; if (tok) h.Authorization = 'Bearer ' + tok; const r = await fetch(URL0 + p, { method, headers: h, body: b ? JSON.stringify(b) : undefined }); return r.json(); };

// ------------------------------------------------------------------ one phone's network: an HTTP front it can only reach the server through
function net(port) {
  const n = { port, url: 'http://localhost:' + port, streams: 'ok', delay: 0, bps: 0, edit: null, page: 0, acts: 0, asks: 0, tickets: 0, held: [], socks: new Set() };
  const gate = (res) => { res.writeHead(n.page, { 'Content-Type': 'text/html' }); res.end('<!DOCTYPE html><html><body><h1>' + n.page + '</h1>' + 'x'.repeat(400) + '</body></html>'); };
  n.srv = http.createServer((q, r) => {
    const parts = []; q.on('data', (d) => parts.push(d)); q.on('error', () => {}); r.on('error', () => {});
    q.on('end', async () => {
      const api = q.url.startsWith('/api/'), isAct = q.url === '/api/act'; let body = Buffer.concat(parts), how = '';
      if (isAct) { n.acts++; how = n.act || ''; if (how !== 'late') n.act = how && --n.actN > 0 ? how : ''; }
      if (q.url === '/api/since') n.asks++; if (q.url === '/api/ticket') n.tickets++;
      if (n.silent) return;                                   // nothing ever comes back, and nobody is told
      if (api && n.page && how !== 'page') return gate(r);    // an error page (or a sign-in page) in the server's place
      if (n.drop && q.url.split('?')[0] === n.drop) { n.drop = ''; n.page = 502; gate(r); n.page = 0; return; }   // (one errand of the page answered with an error page)
      if (n.noSince && q.url === '/api/since') { r.writeHead(404, { 'Content-Type': 'application/json' }); return r.end('{"ok":false,"err":"No such call"}'); }
      if (n.noHave) { q.url = q.url.replace(/&have=[^&]*/, ''); if (/"have":/.test(body)) { const y = JSON.parse(body); delete y.have; body = Buffer.from(JSON.stringify(y)); q.headers['content-length'] = String(body.length); } }   // (a server from before: it doesn't look at it)
      if (n.delay) await sleep(n.delay);
      const send = () => new Promise((done) => {
        const u = http.request({ host: '127.0.0.1', port: PORT, path: q.url, method: q.method, headers: q.headers }, async (a) => {
          if (/event-stream/.test(a.headers['content-type'] || '')) {
            r.on('close', () => u.destroy());
            if (n.streams === 'hold') { a.resume(); return done(); }             // kept back until it ends: not even a header
            r.writeHead(a.statusCode, a.headers); r.flushHeaders();
            if (n.streams === 'body') { a.resume(); return done(); }             // opens, and brings nothing
            // (message by message: swallow: the next change that has this in it never arrives, and the ones after it do; garble: done to the next one)
            let buf = ''; a.setEncoding('utf8'); a.on('data', (x) => { buf += x; for (let i; (i = buf.indexOf('\n\n')) >= 0;) {
              let d = buf.slice(0, i + 2); buf = buf.slice(i + 2); if (n.silent || n.streams === 'mute') continue;
              if (/^event: s\n/.test(d)) { if (n.swallow && n.swallow.test(d)) { n.swallow = null; continue; } if (n.garble) { const y = n.garble(d); if (y !== d) n.garble = null; d = y; } }
              if (n.streams === 'late') setTimeout(() => r.write(d), 7000); else r.write(n.streams === 'double' ? d + d : d);
            } }); a.on('end', () => r.end()); a.on('error', () => r.destroy()); return done();
          }
          const got = []; a.on('data', (d) => got.push(d)); a.on('error', () => r.destroy());
          a.on('end', async () => {
            let b = Buffer.concat(got); done();
            if (n.silent) return; if (how === 'lose' || n.down) return q.socket.destroy();       // the server did it; the answer is lost
            if (how === 'page') { const p = n.page; n.page = 502; gate(r); n.page = p; return; }
            if (n.edit && api) b = Buffer.from(n.edit(b.toString()));
            const h = Object.assign({}, a.headers); delete h['transfer-encoding']; h['content-length'] = b.length; r.writeHead(a.statusCode, h);
            if (how === 'cut') { r.write(b.subarray(0, b.length >> 1)); await sleep(50); return q.socket.destroy(); }
            if (n.bps && api) for (let i = 0; i < b.length; i += 1500) { r.write(b.subarray(i, i + 1500)); await sleep(1500000 / n.bps); } else r.write(b);
            r.end();
          });
        });
        u.on('error', () => { done(); if (how !== 'late') { if (n.down502) { n.page = 502; gate(r); n.page = 0; } else q.socket.destroy(); } }); u.end(body);
      });
      if (how === 'late') { n.held.push(send); return q.socket.destroy(); }   // the phone hears nothing; the request turns up later
      send();
    });
  });
  n.srv.on('connection', (s) => { n.socks.add(s); s.on('close', () => n.socks.delete(s)); s.on('error', () => {}); if (n.down) s.destroy(); });
  n.srv.on('clientError', (e, s) => s.destroy()); n.srv.keepAliveTimeout = 60000;
  n.cut = () => n.socks.forEach((s) => s.destroy());            // every connection dropped at once (Wi-Fi to cell)
  n.off = () => { n.down = true; n.cut(); }; n.on = () => { n.down = false; };
  return new Promise((r) => n.srv.listen(port, () => r(n)));
}

(async () => {
  const TEAMS = Array.from({ length: 14 }, (_, i) => 'T' + (i + 1)); let nport = PORT;
  await start();
  for (let i = 0; i < 200 && !/SETUP KEY: /.test(srv.out); i++) await new Promise((r) => setTimeout(r, 50));   // (it can answer before its first lines arrive here)
  const key = (/SETUP KEY: (\S+)/.exec(srv.out) || [])[1];
  const su = await call('POST', '/api/setup', null, { key, commishPassword: 'commish-pass-1', setup: { id: 'net', settings: { name: 'Network test', openSecs: 7200, extSecs: 600, nomPerTeam: 20, reserve: false, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } },
    teams: TEAMS.map((t) => ({ t, name: 'Team ' + t, abbr: t, color: '#225', budget: 90000, spots: 60, cap: { com: [0, 0], adj: [], sheet: Array.from({ length: 10 }, (_, i) => ({ id: 'k' + t + i, n: 'Contract ' + i, pos: 'F', ct: 'BID', c: [0, 0] })) } })), pool: Array.from({ length: 300 }, (_, i) => ({ id: 'p' + (i + 1), n: 'Player ' + (i + 1), pos: 'C', nhl: 'TOR', age: 25, v: 300 })) } });
  const cm = su.token, tok = {};
  for (const t of TEAMS) tok[t] = (await call('POST', '/api/login', null, { team: t, password: su.passwords[t] })).token;
  await call('POST', '/api/act', cm, { a: { type: 'cm.start' } });
  let pn = 0; const act = (t, a) => call('POST', '/api/act', tok[t] || cm, { a });
  // a player of its own for each part, put up by a team nobody else uses. Returns the lot
  const lot = async (by) => { const pid = 'p' + (++pn), t = by || TEAMS[13 - (pn % 2)]; const j = await act(t, { type: 'nominate', pid, amt: 100 }); if (!j.ok) throw new Error('nominate: ' + j.err); return j.view.lots.find((l) => l.pid === pid); };
  const truth = async (L) => { const j = await call('GET', '/api/state', cm), l = j.view.lots.find((x) => x.id === L.id), h = (await call('GET', '/api/log?after=0', cm)).log.filter((e) => e.l === L.id && (e.k === 'bid' || e.k === 'auto')); return { bid: l && l.bid, by: l && l.by, ends: l && l.ends, bids: h, view: j.view }; };

  const B = await chromium.launch(), errs = [], nets = [], LG = VK.ledger();
  // the whole auction of each team at every number, straight from the server. And somebody is sold every second or so, for the parts to change
  const wholes = TEAMS.map((t) => VK.follow({ url: URL0, tok: tok[t], on: (g, x) => { LG.whole(t + ' ' + g, x); if (t === 'T8') LG.whole(t + ' ' + g, x.replace(/"net":\d+/, '"net":99')); } }));   // (T8's phone is told it is an older page than the server, below)
  let selling = true, held = false, sales = 0; const sale = async (i) => { const r = await act('cm', { type: 'cm.assign', pid: 'p' + (300 - i), team: TEAMS[i % 14], amt: 100 }); if (r.ok) sales++; if (r.ok && i % 4 === 3) await act('cm', { type: 'cm.unsell', lot: r.view.done[r.view.done.length - 1].id, how: 'pool' }); return r; };
  const seller = (async () => { for (let i = 0; selling && i < 140;) { if (!held) await sale(i++).catch(() => {}); await sleep(1100); } })(); let byHand = 150, nudge = 0;
  // a phone signed in as a team, on a network of its own. o.ctx: another tab of that phone; alone: what it shows isn't held against the server's (it changes teams)
  async function phone(team, o) {
    o = o || {}; const n = o.net || await net(++nport); if (!o.net) nets.push(n); if (o.streams) n.streams = o.streams;
    const c = o.ctx || await B.newContext(Object.assign({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: o.sw ? 'allow' : 'block' }, o.opt)), g = await c.newPage();
    g.setDefaultTimeout(45000); g.net = n; g.ctx = c;
    g.on('pageerror', (e) => errs.push(team + ': ' + e.message)); onAsk(g, (d) => d.accept());
    if (!o.alone) await VK.watch(g, (tag, h) => LG.seen(team + ' on ' + n.port, team + ' ' + tag, h), !!process.env.STALE); g.parts = () => g.evaluate(() => window.__parts); g.sales = (k, ms) => until(() => g.evaluate((x) => DP.AU.v.done.length === x, k), ms);
    if (o.before) await o.before(g);
    if (!o.ctx && !o.noConn) await c.addInitScript((x) => { try { ['dp_', 'dps_'].forEach((k) => { if (!localStorage.getItem(k + 'aur_conn')) localStorage.setItem(k + 'aur_conn', JSON.stringify(x)); }); } catch (e) { /* storage blocked */ } }, { mode: 'server', url: n.url, token: o.token || (await call('POST', '/api/login', null, { team, password: su.passwords[team] })).token, me: { t: team, c: !!o.cm } });
    await g.goto(n.url + '/#/' + (o.at || 'auction-room'), { waitUntil: 'commit' });
    if (!o.noWait) await g.waitForFunction(() => window.DP && DP.AU && DP.AU.v && document.querySelector('.aur-conn'), null, { timeout: 30000 });
    g.is = (f, ms) => until(() => g.evaluate(f), ms); g.txt = (s) => g.evaluate((x) => { const e = document.querySelector(x); return e && !e.hidden ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }, s);
    g.live = () => g.evaluate(() => DP.AU.live); g.bid = (id) => g.evaluate((x) => { const l = DP.AU.v.lots.find((y) => y.id === x); return l ? l.bid : 0; }, id);
    g.sees = (id, amt, ms) => until(async () => (await g.bid(id)) === amt, ms);
    // the phone's countdown against the server's own clock, in seconds
    g.clockOff = async () => { const a = Date.now(), t = await g.evaluate(() => DP.AU.now()), b = Date.now(); return Math.abs(t - (a + b) / 2) / 1000; };
    return g;
  }
  // the quick-bid button, once the room lets it be tapped (it takes no tap in the 1.5 s after a lot moved)
  const quick = (g, L) => until(() => g.evaluate((id) => { const b = document.querySelector('[data-quick="' + id + '"]'); if (!b || Math.abs(Date.now() - (DP.AU.lotMoved[id] || 0)) < 1550) return false; b.click(); return true; }, L.id), 15000);
  const part = async (name, f) => {
    if (ONLY.length && ONLY.indexOf(name) < 0) return; const t = Date.now(); let r = null;
    for (const first of [true, false]) {
      r = { n: 0, bad: [], first }; await RUN.run(r, async () => { try { await f(); } catch (e) { ok(false, name + ': ' + (e.stack || e).split('\n').slice(0, 3).join(' | ')); } });
      if (!r.bad.length) { if (!first) console.log('     ' + name + ': right on the second try'); break; }
      if (first) console.log('     ' + name + ': trying again');
    }
    pass += r.n - r.bad.length; fail += r.bad.length;
    if (process.env.V) console.log('     ' + name + ' took ' + ((Date.now() - t) / 1000).toFixed(1) + ' s');
  };

  // ================================================================ a bid on a bad line
  const pBid = part('bid', async () => {
    const g = await phone('T1');
    for (const [how, what] of [['lose', 'the answer lost after the server got it'], ['page', 'a 502 page in place of the answer'], ['cut', 'an answer cut off half way']]) {
      const L = await lot(); await g.sees(L.id, 100); g.net.act = how; g.net.actN = 1; const n0 = g.net.acts; await quick(g, L);
      ok(await g.sees(L.id, 110), 'a bid with ' + what + ': the phone shows it'); await until(() => g.net.acts >= n0 + 2, 4000);
      const t = await truth(L); ok(t.bids.length === 1 && t.by === 'T1' && t.bid === 110 && g.net.acts === n0 + 2, '...sent twice, counted once (' + t.bids.length + ' bids, ' + (g.net.acts - n0) + ' sent)');
      ok(!/didn't|not|⚠️|⛔/i.test(await g.txt('.aur-note')), '...and nothing says it failed');
    }
    // the network goes just as the server gets the bid, and stays away: "isn't sure" first, then the truth
    let L = await lot(); await g.sees(L.id, 100); g.net.act = 'lose'; g.net.actN = 999;   // Firefox sends a request again by itself, up to ten times: all of them lost
    const r = g.evaluate((id) => DP.AU.act({ type: 'bid', lot: id, amt: 150 }), L.id); await until(async () => (await truth(L)).bid === 150, 3000); g.net.off();
    const j = await r; ok(!j.ok && /isn't sure your bid of \$1\.5M on Player \d+ got through/.test(j.err), 'no answer at all: "' + j.err + '"');
    ok(await g.is(() => !document.querySelector('#aur-off').hidden, 9000) && /Not up to date/.test(await g.txt('#aur-off')), 'the page says it isn\'t up to date: ' + await g.txt('#aur-off'));
    g.net.act = ''; g.net.on();
    ok(await g.is(() => /Bid of \$1\.5M on Player \d+: it did get through, and counted/.test((document.querySelector('.aur-note') || {}).textContent || ''), 15000), 'back again: ' + await g.txt('.aur-note'));
    ok((await truth(L)).bids.length === 1, '...once'); ok(await g.is(() => document.querySelector('#aur-off').hidden && DP.AU.live === 'live'), '...and the page is live again by itself');
    await g.click('[data-aunote]'); ok(await g.is(() => !document.querySelector('.aur-note'), 2000), 'the note goes with a tap on OK');
    // a bid stuck on the way that turns up after the phone was told it didn't count
    L = await lot(); await g.sees(L.id, 100); g.net.act = 'late';
    const k = await g.evaluate((id) => DP.AU.act({ type: 'bid', lot: id, amt: 170 }), L.id); ok(!k.ok && /isn't sure/.test(k.err), 'a bid the server never got: not sure either');
    g.net.act = ''; ok(await g.is(() => /Bid of \$1\.7M on Player \d+: it never reached the server, so it didn't count/.test((document.querySelector('.aur-note') || {}).textContent || ''), 9000), '...then: ' + await g.txt('.aur-note'));
    ok(g.net.held.length >= 4, 'it had tried at least four times (' + g.net.held.length + ')'); for (const s of g.net.held.splice(0)) await s();
    ok((await truth(L)).bid === 100, 'turning up later, it still doesn\'t count: what the phone said stays true');
    await g.ctx.close();
  });

  // ================================================================ networks that change, die without a word, or answer with pages
  const pNet = part('net', async () => {
    const g = await phone('T2'); await g.is(() => DP.AU.live === 'live'); let L = await lot(); await g.sees(L.id, 100);
    g.net.cut(); await act('T3', { type: 'bid', lot: L.id, amt: 120 }); let t = Date.now();
    ok(await g.sees(L.id, 120, 4000), 'every connection dropped (Wi-Fi to cell): the next bid is there in ' + ((Date.now() - t) / 1000).toFixed(1) + ' s'); ok(await g.is(() => DP.AU.live === 'live', 6000), '...and live again');
    g.net.streams = 'mute'; await act('T3', { type: 'max', pid: L.pid, amt: 0 }).catch(() => {}); await act('T4', { type: 'bid', lot: L.id, amt: 130 }); t = Date.now();
    const wait = await g.sees(L.id, 130, 20000), took = Date.now() - t; ok(wait && took < 11000, 'a stream that goes silent without a word: the next bid is there in ' + (took / 1000).toFixed(1) + ' s'); g.net.streams = 'ok';
    // nothing at all comes back, and nobody is told: the page doesn't go on calling itself live
    g.net.cut(); await sleep(1500); await g.is(() => DP.AU.live === 'live', 12000); await sleep(1500); g.net.silent = true; t = Date.now();
    ok(await g.is(() => DP.AU.live !== 'live', 20000) && Date.now() - t < 11500, 'the line goes dead without a word: "Live" is gone after ' + ((Date.now() - t) / 1000).toFixed(1) + ' s'); g.net.silent = false; g.net.cut(); await g.is(() => DP.AU.live === 'live', 15000);
    g.net.page = 502; g.net.cut(); ok(await g.is(() => !document.querySelector('#aur-off').hidden, 12000), '502 pages from the front: ' + await g.txt('.aur-conn'));
    ok(await g.is(() => /error 502/.test(document.querySelector('.aur-conn').textContent), 8000) && !/DOCTYPE|JSON|token/i.test(await g.txt('#aur-bar')), 'said in plain words');
    await act('T3', { type: 'bid', lot: L.id, amt: 140 }); g.net.page = 200; await sleep(1500); ok((await g.bid(L.id)) === 130 && await g.evaluate(() => !!DP.AU.conn.token), 'a Wi-Fi sign-in page in between: nothing changes, still signed in');
    g.net.page = 0; ok(await g.sees(L.id, 140, 17000) && await g.is(() => document.querySelector('#aur-off').hidden), 'the server is back: right again by itself');
    await g.ctx.close();
  });

  // ================================================================ streams that never get through
  const pHold = part('hold', async () => {
    const [g, h] = await Promise.all([phone('T3', { streams: 'hold' }), phone('T4', { streams: 'body' })]);
    ok(await g.is(() => DP.AU.live === 'polling', 12000) && await g.is(() => /^\s*Connected \(checking every few seconds\)\s*$/.test(document.querySelector('.aur-conn').textContent), 3000), 'streams held back: ' + await g.txt('.aur-conn'));
    const L = await lot(); let t = Date.now(); ok(await g.sees(L.id, 100, 6000), 'a new player is there in ' + ((Date.now() - t) / 1000).toFixed(1) + ' s'); ok(await h.sees(L.id, 100, 6000), '...also when the stream opens and brings nothing');
    await quick(g, L); ok(await h.sees(L.id, 110, 6000), 'a bid from one is there on the other in ' + ((Date.now() - t) / 1000).toFixed(1) + ' s'); let worst = 0;
    for (let i = 0; i < 3; i++) { const a = 200 + 10 * i; await act(i % 2 ? 'T5' : 'T6', { type: 'bid', lot: L.id, amt: a }); t = Date.now(); await g.sees(L.id, a, 9000); worst = Math.max(worst, Date.now() - t); }
    ok(worst < 6500, 'three more bids, the slowest there in ' + (worst / 1000).toFixed(1) + ' s');
    await until(() => g.net.tickets >= 2, 30000); await sleep(9500); const k = g.net.tickets; ok(k === 2 || k === 3, 'after two tries at a stream it stops trying for a minute (' + k + ' tries)');
    const seen = []; for (let i = 0; i < 10; i++) { seen.push(await g.live()); await sleep(200); } ok(seen.every((x) => x === 'polling'), 'and stays "connected" all along');
    const a0 = g.net.asks; await g.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); }); await sleep(8000);
    ok(g.net.asks - a0 <= 2, 'a hidden page asks less often (' + (g.net.asks - a0) + ' in 8 s)'); await g.evaluate(() => { delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); }); await until(() => g.net.asks > a0 + 1, 3000); ok(g.net.asks > a0, 'and at once when it\'s looked at again');
    await g.ctx.close(); await h.ctx.close();
  });
  const pLate = part('late', async () => {   // a stream that's let through seven seconds behind
    const g = await phone('T7', { streams: 'late' }); const L = await lot(); await g.sees(L.id, 100, 9000); await sleep(9000);
    await act('T8', { type: 'bid', lot: L.id, amt: 160 }); const t = Date.now(); ok(await g.sees(L.id, 160, 6000), 'a stream seven seconds behind: the next bid is there in ' + ((Date.now() - t) / 1000).toFixed(1) + ' s');
    ok((await g.live()) === 'polling' && (await g.clockOff()) < 1.2, '...it isn\'t called live, and the countdown is right (' + (await g.clockOff()).toFixed(1) + ' s off)');
    g.net.streams = 'ok'; g.net.cut(); ok(await g.is(() => DP.AU.live === 'live', 20000), 'live once the stream is on time'); await g.ctx.close();
  });

  // ================================================================ asleep, wrong clocks
  const pSleep = part('sleep', async () => {
    const g = await phone('T9', { before: (x) => x.clock.install() }); await g.is(() => DP.AU.live === 'live'); const L = await lot(); await g.sees(L.id, 100);
    g.net.silent = true; await act('T10', { type: 'bid', lot: L.id, amt: 250 }); await g.clock.fastForward('20:00'); ok((await g.bid(L.id)) === 100 && await g.is(() => !document.querySelector('#aur-off').hidden, 2500), 'nothing has come through for 20 minutes, and the page says so: ' + await g.txt('#aur-off')); g.net.cut(); g.net.silent = false; await g.evaluate(() => { window.dispatchEvent(new Event('online')); });
    const t = Date.now(); ok(await g.sees(L.id, 250, 9000), 'asleep 20 minutes: the bid made meanwhile is there ' + ((Date.now() - t) / 1000).toFixed(1) + ' s after waking up');
    ok((await g.clockOff()) < 1.5, '...and the countdown is the server\'s (' + (await g.clockOff()).toFixed(1) + ' s off)'); ok(await g.is(() => document.querySelector('#aur-off').hidden && DP.AU.live === 'live', 15000), '...live again');
    await g.ctx.close();
  });
  const pClock = part('clock', async () => {
    const at = (h) => ({ before: (x) => x.clock.install({ time: Date.now() + h * 36e5 }), opt: { timezoneId: h > 0 ? 'Asia/Tokyo' : 'America/Vancouver' } }), L = await lot(), end = (await truth(L)).ends;
    const [a, b] = await Promise.all([phone('T10', at(1)), phone('T11', at(-1))]);
    for (const [g, n] of [[a, 'an hour fast, in Tokyo'], [b, 'an hour slow, in Vancouver']]) {
      await g.sees(L.id, 100); const s = await g.evaluate((e) => { const x = document.querySelector('.aur-clk[data-ends="' + e + '"]'); return x ? x.textContent : ''; }, end), want = (end - Date.now()) / 60000, got = (/(\d+)h (\d+)m/.exec(s) || []).slice(1).reduce((q, v) => q * 60 + +v, 0);
      ok((await g.clockOff()) < 1.2 && Math.abs(want - got) < 1.5, 'a phone ' + n + ': the countdown says ' + s + ' (' + want.toFixed(1) + ' minutes left)');
    }
    await b.clock.setSystemTime(Date.now() - 2 * 36e5); await sleep(1500); ok((await b.clockOff()) < 1.5, 'its clock put back another hour while the room is open: ' + (await b.clockOff()).toFixed(1) + ' s off');
    await b.clock.setSystemTime(Date.now()); await sleep(2500); ok((await b.clockOff()) < 1.5 && (await b.live()) !== 'down', 'then put right: ' + (await b.clockOff()).toFixed(1) + ' s off');
    await act('T12', { type: 'bid', lot: L.id, amt: 300 }); ok(await b.sees(L.id, 300) && await a.sees(L.id, 300), 'bids still come in on both'); await a.ctx.close(); await b.ctx.close();
  });

  // ================================================================ two tabs, two devices, blocked storage, older pages, slow
  const pTabs = part('tabs', async () => {
    const a = await phone('T5'), b = await phone('T5', { ctx: a.ctx, net: a.net }), c = await phone('T5'); const L = await lot(); await Promise.all([a, b, c].map((g) => g.sees(L.id, 100)));
    await Promise.all([a, b, c].map((g) => quick(g, L))); await Promise.all([a, b, c].map((g) => g.sees(L.id, 110))); const t = await truth(L);
    ok(t.bids.length === 1 && t.bid === 110, 'the same bid tapped in two tabs and on a second phone at once: one bid (' + t.bids.length + ')'); await act('T6', { type: 'bid', lot: L.id, amt: 200 });
    ok((await Promise.all([a, b, c].map((g) => g.sees(L.id, 200)))).every(Boolean), 'all three follow');
    // the bid doesn't get out at first, and before it is sent again the other tab has signed in for another team: it isn't that team's bid
    const d = await phone('T5', { alone: 1 }), e = await phone('T5', { ctx: d.ctx, net: d.net, alone: 1 }), n0 = d.net.acts; d.net.page = 502;
    const sent = d.evaluate((x) => DP.AU.act({ type: 'bid', lot: x.id, pid: x.pid, amt: 300 }), L); await until(() => d.net.acts > n0); await e.evaluate((t) => DP.U.store.set('aur_conn', Object.assign({}, DP.AU.conn, { token: t, me: { t: 'T4', c: false } })), tok.T4);
    d.net.page = 0; const r = await sent, now = await truth(L); ok(!r.ok && now.bid === 200 && now.by === 'T6' && await d.is(() => DP.AU.me().t === 'T4' && /got no answer\. Check whether it shows/.test(DP.AU.notes.join())), 'a bid on its way while the other tab signs in for another team never becomes that team\'s: ' + now.by + ' at ' + now.bid);
    await d.ctx.close();
    await a.ctx.close(); await c.ctx.close();
  });
  const pStore = part('storage', async () => {
    const g = await phone('T6', { noConn: true, noWait: true, at: 'auction-setup', before: (x) => x.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }); }) });
    await g.waitForSelector('#aur-lt'); await g.selectOption('#aur-lt', 'T6'); await g.fill('#aur-lp', su.passwords.T6); await g.click('#aur-lf2 button'); ok(await g.is(() => DP.AU.v && DP.AU.me().t === 'T6'), 'a browser that keeps nothing: signed in');
    ok(await g.is(() => /isn't keeping your sign-in/.test((document.querySelector('.aur-note') || {}).textContent || '')), 'and told: ' + await g.txt('.aur-note')); await g.evaluate(() => { location.hash = '#/auction-room'; });
    const L = await lot(); await g.sees(L.id, 100); await g.waitForSelector('[data-quick="' + L.id + '"]'); await quick(g, L); ok(await until(async () => (await truth(L)).by === 'T6'), 'and bids'); await g.ctx.close();
  });
  const pOld = part('old', async () => {
    const g = await phone('T8', { sw: true }); await g.evaluate(() => navigator.serviceWorker.register('sw.js'));   // (the site itself turns it on only over https)
    await g.is(() => !!navigator.serviceWorker.controller); await g.reload({ waitUntil: 'load' }); ok(await g.is(() => caches.open('dp-v1').then((c) => c.keys()).then((k) => k.length > 20), 15000), 'the offline copy is saved'); let L = await lot(); await g.sees(L.id, 100);
    g.net.off(); await g.reload({ waitUntil: 'commit' }).catch(() => {}); ok(await g.is(() => window.DP && DP.AU && document.querySelector('.aur-conn'), 20000), 'reloaded with no network: the page opens from it'); ok(await g.is(() => /Can't reach/.test(document.querySelector('.aur-conn').textContent)), 'and says: ' + await g.txt('.aur-conn'));
    g.net.on(); ok(await g.sees(L.id, 100, 20000), 'the network back: the room is there by itself');
    g.net.edit = (x) => x.replace(/"net":\d+/, '"net":99'); g.net.streams = 'hold'; await g.reload({ waitUntil: 'commit' }); ok(await g.is(() => /There's a newer version of this page/.test((document.querySelector('#aur-bar') || {}).textContent || ''), 20000), 'a page older than the server says so, with a Reload button'); await g.ctx.close();
    const h = await phone('T9', { streams: 'hold', before: (x) => { x.old = 1; } }); h.net.noSince = true; L = await lot(); ok(await h.sees(L.id, 100, 8000) && await h.evaluate(() => DP.AU.oldSrv === true && DP.AU.live === 'polling'), 'a page newer than the server: it asks the old way'); await h.ctx.close();
  });
  const pSlow = part('slow', async () => {
    const n = await net(++nport); nets.push(n); const g = await phone('T12', { net: n }); n.delay = 1200; n.bps = 400000; const L = await lot(); ok(await g.sees(L.id, 100, 8000), 'a slow phone network gets the next player');
    n.delay = 4500; const r = await g.evaluate(async (id) => { const p = DP.AU.act({ type: 'bid', lot: id, amt: 110 }); await new Promise((q) => setTimeout(q, 4300)); const said = document.body.textContent.indexOf('Still sending your bid of $1.1M') >= 0; const j = await p; return { said, ok: j.ok, err: j.err }; }, L.id);
    ok(r.said && r.ok, 'a bid that takes 4.5 s says it\'s still being sent, then counts ' + JSON.stringify(r)); const t = await truth(L); ok(t.bids.length === 1, '...once'); await g.ctx.close();
  });

  // ================================================================ the parts left out, on a line that loses or garbles them
  const pParts = part('parts', async () => {
    held = true; await sleep(1500);   // (sold by hand here)
    const g = await phone('T13'), n = g.net, chat = async (t) => { const r = await act('T' + (1 + nudge++ % 12), { type: 'chat', text: t }); if (!r.ok) throw new Error('a chat was refused: ' + r.err); }, left = /"left":\{"[a-z]+":"/, doneNow = async () => (await call('GET', '/api/state', cm)).view.done.length;
    // right again: the phone has the sales the server has, and is live
    const right = (ms) => until(async () => { const a = await doneNow(), b = await g.evaluate(() => DP.AU.v.done.length); return a === b && (await g.live()) === 'live'; }, ms || 12000);
    await g.is(() => DP.AU.live === 'live'); for (let i = 0; i < 4; i++) { await chat('parts ' + i); await sleep(250); } let p = await g.parts(); ok(p.put >= 4 && p.miss === 0, 'the big parts this phone has are left out: ' + JSON.stringify(p));
    // the message with a sale in it never arrives, and the one after it says "the sales you have"
    const lost = async (what, f) => { const m0 = (await g.parts()).miss; await f(); const t = Date.now(); ok(await until(async () => (await g.parts()).miss === m0 + 1, 12000), what + ': the phone notices (' + (Date.now() - t) + ' ms)'); ok(await right(), '...asks for all of it, and is right and live again in ' + ((Date.now() - t) / 1000).toFixed(1) + ' s'); };
    await lost('a message lost with a sale in it', async () => { n.swallow = /"done":\[/; await sale(byHand++); ok(await until(() => !n.swallow, 5000), 'the message with the sale is lost on the way'); await sleep(300); await chat('after the lost one'); });
    await lost('a hash that isn\'t the phone\'s', async () => { n.garble = (d) => d.replace(left, '$&x'); await chat('garbled'); });
    // your own bid's answer garbled: the bid counts, and nothing says otherwise
    const L = await lot('T14'); ok(await g.sees(L.id, 100), 'a new player is there'); n.edit = (x) => { if (!/^\{"ok":true,"v":/.test(x) || !left.test(x)) return x; n.edit = null; return x.replace(left, '$&x'); }; await quick(g, L);
    const gb = [await g.sees(L.id, 110), (await truth(L)).bids.length, await until(async () => (await g.parts()).miss === 3, 4000), !n.edit, (await g.txt('.aur-note')) || '']; ok(gb[0] && gb[1] === 1 && gb[2] && gb[3] && !gb[4], 'the answer to a bid garbled: it counts once and shows, and nothing says it failed ' + JSON.stringify(gb)); ok(await right(), '...right and live again');
    // three times is enough: from here on it asks for whole ones
    p = await g.parts(); await chat('whole 1'); await chat('whole 2'); await until(async () => (await g.parts()).whole >= p.whole + 3, 8000); const q = await g.parts(); ok(q.put === p.put && q.miss === 3 && q.whole > p.whole + 1 && await right(), 'after the third time it only takes whole ones: ' + JSON.stringify([p, q])); await g.ctx.close();
    // every message twice; a server from before
    const h = await phone('T14', { streams: 'double' }), k = await phone('T13', { net: Object.assign(await net(++nport), { noHave: true }) }); nets.push(k.net); const M = await lot(); ok(await h.sees(M.id, 100) && await k.sees(M.id, 100), 'every message twice, and a server that knows nothing of parts: a new player is there'); await act('T12', { type: 'bid', lot: M.id, amt: 140 });
    ok(await h.sees(M.id, 140) && await k.sees(M.id, 140), '...and a bid'); await sale(byHand++); await chat('twice'); await chat('and twice'); await sleep(900); const a = await h.parts(), b = await k.parts(); ok(a.put > 3 && !a.miss && b.put === 0 && !b.miss && b.whole > 3, '...one with parts left out, one with all of it each time: ' + JSON.stringify([a, b])); ok(await until(async () => { const x = await doneNow(); return x === await h.evaluate(() => DP.AU.v.done.length) && x === await k.evaluate(() => DP.AU.v.done.length); }, 6000), '...and both have the sale'); await h.ctx.close(); await k.ctx.close(); held = false;
  });

  // ================================================================ two moves on the same thing, the first lost or stuck on the way
  const pTurn = part('turn', async () => {
    const g = await phone('T13'), mx = async (p) => ((await call('GET', '/api/state', tok.T13)).view.my.maxes || {})[p] || 0, two = (a, b) => g.evaluate(async ([x, y]) => { const p = DP.AU.act(x); await new Promise((r) => setTimeout(r, 150)); const q = DP.AU.act(y); return [(await p).ok, (await q).ok]; }, [a, b]);
    g.net.drop = '/api/act'; let r = await two({ type: 'max', pid: 'p100', amt: 9000 }, { type: 'max', pid: 'p100', amt: 0 }); ok(r[0] && r[1] && !g.net.drop && await mx('p100') === 0, 'a max of $90M lost on the way, then "take it off": there is none (' + await mx('p100') + ')');
    g.net.drop = '/api/act'; r = await two({ type: 'max', pid: 'p100', amt: 5000 }, { type: 'max', pid: 'p100', amt: 2000 }); ok(r[0] && r[1] && await mx('p100') === 2000, '...and a lower one after a higher one that was lost: the lower one stands (' + await mx('p100') + ')');
    // the first one never gets an answer and turns up in the server only after the second
    g.net.act = 'late'; const k = await g.evaluate(() => DP.AU.act({ type: 'max', pid: 'p101', amt: 9000 })); g.net.act = ''; ok(!k.ok, 'a max stuck on the way'); r = await g.evaluate(() => DP.AU.act({ type: 'max', pid: 'p101', amt: 1000 })); for (const s of g.net.held.splice(0)) await s();
    ok(r.ok && await mx('p101') === 1000, '...turning up after the one set since, it doesn\'t count (' + await mx('p101') + ')');
    // a ★ on and off again, the first one slower than the second
    await call('POST', '/api/alerts', tok.T13, { want: { p102: false } }); await g.is(() => !DP.AU.want().p102, 5000);
    const wait = []; let hold = 1; await g.route('**/api/alerts', async (q) => { if (q.request().method() !== 'POST' || !hold) return q.fallback(); hold = 0; await new Promise((y) => wait.push(y)); return q.fallback(); });
    await g.evaluate(() => { DP.AU.wantToggle('p102'); }); await until(() => wait.length); await g.evaluate(() => { DP.AU.wantToggle('p102'); }); await sleep(500); wait[0](); await sleep(900);
    const w = [(await call('GET', '/api/alerts', tok.T13)).want.includes('p102'), await g.evaluate(() => !!DP.AU.want().p102)]; ok(!w[0] && !w[1], 'a ★ on, then off: it is off, on the server and here ' + JSON.stringify(w)); await g.ctx.close();
    // the commissioner's announcement: what is typed while the one before is on its way stays
    const c = await phone(null, { token: cm, at: 'auction-admin', alone: 1, cm: 1 }); await c.waitForSelector('#aur-note input', { state: 'attached' }); c.net.delay = 900; await c.fill('#aur-note input', 'The first one'); await c.evaluate(() => document.querySelector('#aur-note button').click()); await sleep(200); await c.fill('#aur-note input', 'The second'); c.net.delay = 0;
    ok(await c.is(() => DP.AU.log.some((e) => e.x === 'The first one'), 8000), 'an announcement is out'); await sleep(1300); ok(await c.inputValue('#aur-note input') === 'The second', '...and what was typed meanwhile is still there'); await c.ctx.close();
  });

  await Promise.all([pBid, pNet, pHold]); await pParts; await Promise.all([pLate, pSleep, pClock, pTabs, pStore, pOld, pSlow, pTurn]);

  // ================================================================ the server goes, comes back, goes back in time: all rooms open
  await part('server', async () => {
    const g = await phone('T1'), h = await phone('T2', { streams: 'hold' }), both = async (f) => (await Promise.all([g, h].map(f))).every(Boolean); let L = await lot(); await both((x) => x.sees(L.id, 100));
    const old = DIR + '-old'; await call('POST', '/api/backup-now', cm, {}); const bk = (await call('GET', '/api/backups', cm)).backups[0].file; await kill(); fs.cpSync(DIR, old, { recursive: true }); await sleep(300); await start(); let t = Date.now();
    await act('T11', { type: 'bid', lot: L.id, amt: 210 }); ok(await both((x) => x.sees(L.id, 210, 15000)), 'the server killed and started: the next bid is in both rooms in ' + ((Date.now() - t) / 1000).toFixed(1) + ' s');
    const r = await call('POST', '/api/restore', cm, { file: bk }); t = Date.now(); ok(r.ok && await both((x) => x.sees(L.id, 100, 9000)) && await both((x) => x.is(() => !!DP.AU.v.paused && DP.AU.log.length === DP.AU.v.seq && /put back to how it stood/.test(document.querySelector('#aur-bar').textContent))), 'taken back to a backup: both rooms follow, paused, history and all, in ' + ((Date.now() - t) / 1000).toFixed(1) + ' s');
    await call('POST', '/api/act', cm, { a: { type: 'cm.resume' } }); for (let i = 0; i < 5; i++) await act(i % 2 ? 'T12' : 'T11', { type: 'bid', lot: L.id, amt: 300 + 10 * i }); await both((x) => x.sees(L.id, 340));
    await kill(); await h.evaluate(() => { DP.AU.v.now += 3e5; }); await start(old); ok(await both((x) => x.sees(L.id, 100, 15000)) && await both((x) => x.is(() => DP.AU.log.length === DP.AU.v.seq)), 'an older copy of the folder put back: both rooms show what the server has now, the one too for which its clock is five minutes behind (another computer)');
    await act('T11', { type: 'bid', lot: L.id, amt: 130 }); ok(await both((x) => x.sees(L.id, 130, 9000)), 'and go on from there'); await g.ctx.close(); await h.ctx.close();
  });

  selling = false; await seller; await sleep(400); await Promise.all(wholes.map((w) => w.stop())); const lg = LG.sum();
  // (how many there are depends on how busy the machine is: 1,332 to about 2,500 here, 324 with Firefox and Safari on GitHub. 100 is enough to say that they were compared at all)
  if (!ONLY.length) ok(!lg.wrong && lg.same > 100 && lg.alone < lg.same / 10 && sales > 20, 'every auction every phone took over is the one the server meant, letter for letter, with ' + sales + ' sales meanwhile: ' + JSON.stringify(Object.assign({ phones: Object.keys(lg.who).length }, lg, { who: undefined })));
  else ok(!lg.wrong, 'every auction every phone took over is the one the server meant: ' + JSON.stringify(lg));
  console.log('  ' + lg.same + ' auctions taken over by ' + Object.keys(lg.who).length + ' phones held against the whole ones: ' + lg.wrong + ' wrong, ' + lg.alone + ' with no whole one to compare; ' + sales + ' players sold meanwhile');

  // ================================================================ one errand of the page not answered, in a quiet hour
  await part('errand', async () => {   // (nothing else changes meanwhile) the list of players, or the history lines in between, asked for and not got: until the next change nothing asked again
    const g = await phone('T13', {}); ok(await g.is(() => DP.AU.live === 'live', 8000), 'live'); g.net.drop = '/api/pool';
    await act(null, { type: 'cm.pool', add: { id: 'late1', n: 'Late Comer', pos: 'C', nhl: 'BOS' } }); ok(await until(() => !g.net.drop) && await g.is(() => !!DP.AU.pool.late1, 9000), 'a player added while the list didn\'t come is there seconds later');
    g.net.swallow = /in between/; g.net.drop = '/api/log'; await act('T1', { type: 'chat', text: 'in between' }); await act('T1', { type: 'chat', text: 'and after' });
    ok(await until(() => !g.net.drop) && await g.is(() => ['in between', 'and after'].every((x) => DP.AU.log.some((e) => e.x === x)), 9000), '...and so are the history lines'); await g.ctx.close();
  });

  // ================================================================ what was asked for before a backup was put back, and comes after it
  await part('stale', async () => {
    const g = await phone('T12'), v = () => g.evaluate(() => { const y = DP.AU.v, l = y.lots.find((x) => x.id === window.__lot); return [l ? l.bid : 0, !!y.paused]; }), hist = () => g.evaluate(() => DP.AU.log.map((e) => e.s + e.k + (e.x || '')).join('\n')), real = async () => (await call('GET', '/api/log?after=0', cm)).log.map((e) => e.s + e.k + (e.x || '')).join('\n');
    const on = async () => { const p = (await call('GET', '/api/state', cm)).view.paused; if (p) await act(null, { type: 'cm.resume' }); }, back = async (f) => { const r = await call('POST', '/api/restore', cm, { file: f }); if (!r.ok) throw new Error('restore: ' + r.err); }; await on(); const L = await lot('T14'); await g.evaluate((x) => { window.__lot = x; window.__was = []; setInterval(() => { const l = DP.AU.v && DP.AU.v.lots.find((y) => y.id === x), b = l ? l.bid : 0; if (__was[__was.length - 1] !== b) __was.push(b); }, 4); }, L.id);
    const f = (await call('POST', '/api/backup-now', cm, {})).file, held = {}; await g.route(/\/api\/(act|log|state)(\?|$)/, async (q) => { const k = new URL(q.request().url()).pathname.split('/').pop(); if (held[k] === 'drop') { held[k] = 0; return q.abort('connectionreset'); } if (held[k] !== 1) return q.fallback(); const a = await q.fetch(); await new Promise((y) => { held[k] = y; }); held[k] = 0; return q.fulfill({ response: a }).catch(() => {}); });
    await act('T11', { type: 'bid', lot: L.id, amt: 170 }); await g.sees(L.id, 170);
    // the answer to an own move, and with it the one question the page asks after a restore gets lost
    held.act = 1; g.evaluate(() => { DP.AU.act({ type: 'chat', text: 'on its way' }).then((r) => { window.__r = r; }); }); ok(await until(() => typeof held.act === 'function'), 'the answer to a message is held up'); await back(f); ok(await g.is(() => !!DP.AU.v.paused, 9000), 'a backup is put back, and the page has it'); await sleep(600); await g.evaluate(() => { __was.length = 0; });
    held.state = 'drop'; held.act(); await sleep(1500); const now = await v(), was = await g.evaluate(() => __was); ok(now[0] === 100 && now[1] && !was.includes(170), 'the old answer comes in: the board from before the backup doesn\'t come back, not for a moment ' + JSON.stringify([now, was]));
    ok(await g.is(() => window.__r && !window.__r.ok && /put back, or started over, while your message/.test(window.__r.err) && /Message: it didn't count/.test(DP.AU.notes.join()), 8000), '...and the page says what became of the message: ' + await g.evaluate(() => DP.AU.notes.join(' | '))); held.state = 0;
    // a restore, and the page's question after it gets no answer: the names and the history aren't gone until somebody does something
    held.state = 'drop'; await back(f); ok(await until(() => !held.state, 9000) && await g.is(() => DP.AU.log.length === DP.AU.v.seq && DP.AU.seq === DP.AU.v.seq && Object.keys(DP.AU.pool).length > 100, 12000), 'the question after a restore lost: the history and the names are there seconds later');
    // a page of the history asked for before, and in after: its lines don't stand in the new one's places
    await on(); g.net.streams = 'hold'; g.net.cut(); await g.is(() => DP.AU.live === 'polling', 20000); for (let i = 0; i < 3; i++) await act('T11', { type: 'chat', text: 'before ' + i }); await sleep(4200); held.log = 1; g.evaluate(() => { DP.AU.act({ type: 'chat', text: 'mine, before' }); }); ok(await until(() => typeof held.log === 'function', 15000), 'the history is asked for, and held up');
    await back(f); await g.is(() => !!DP.AU.v.paused, 12000); await sleep(200); held.log(); await sleep(900); for (let i = 0; i < 6; i++) await act('T1', { type: 'chat', text: 'after ' + i }).then((r) => (r.ok ? 0 : act('T2', { type: 'chat', text: 'after ' + i }))); const h1 = await real(); ok(await until(async () => await hist() === h1, 15000), 'the history is the one after the backup, whole, with nothing of the old one in it' + (await hist() === h1 ? '' : ': ' + (await hist()).split('\n').filter((x) => !h1.includes(x)).slice(0, 4).join(' | '))); await on(); await g.ctx.close();
    // a new password whose answer is lost
    const p = await phone('T12', { at: 'auction-setup' }); await p.waitForSelector('#aur-pwf', { state: 'attached' }); await p.route('**/api/password', async (q) => { await q.fetch(); return q.abort('connectionreset'); }); await p.evaluate((w) => { document.querySelector('#aur-p0').value = w; document.querySelector('#aur-p1').value = 'another-one-5'; document.querySelector('#aur-pwf button').click(); }, su.passwords.T12);
    ok(await p.is(() => /may be changed already/.test(document.body.textContent), 6000), 'a new password whose answer is lost: the page doesn\'t say that nothing happened'); su.passwords.T12 = 'another-one-5';
    // signed out on every device, with no line: the others aren't, and the page doesn't say so. And who signs in next here doesn't read what became of this team's max
    await p.route('**/api/logout', (q) => q.abort('connectionreset')); await p.evaluate(() => { DP.AU.note('Max bid of $9.0M on Player 1: it did get through, and counted.'); document.querySelector('[data-si=outall]').click(); }); ok(await p.is(() => /your other devices may still be signed in/.test(document.body.textContent), 6000) && await p.evaluate(() => !!DP.AU.conn && !!DP.AU.conn.token), 'sign out everywhere, and no line: it says that they may still be signed in');
    await p.unroute('**/api/logout'); await p.evaluate(() => document.querySelector('[data-si=out]').click()); await p.waitForSelector('#aur-lt'); await p.selectOption('#aur-lt', 'T11'); await p.fill('#aur-lp', su.passwords.T11); await p.evaluate(() => document.querySelector('#aur-lf2 button').click()); ok(await p.is(() => DP.AU.v && DP.AU.me().t === 'T11', 9000) && !(await p.evaluate(() => DP.AU.notes.join())), 'another team signs in on that phone: it doesn\'t read about the last one\'s max'); await p.ctx.close();
    tok.T12 = (await call('POST', '/api/login', null, { team: 'T12', password: su.passwords.T12 })).token;   // (the new password signed the other devices out: the parts after this one ask as T12 too)
  });

  // ================================================================ fourteen rooms asking, all from one address
  await part('cost', async () => {
    const st = await call('GET', '/api/state', cm), tg = {}, sz = JSON.stringify(st).length; for (const t of TEAMS) tg[t] = (await call('GET', '/api/state', tok[t])).view.tag;
    const pid = srv.pid, cpu = () => { const f = fs.readFileSync('/proc/' + pid + '/stat', 'utf8').split(') ')[1].split(' '); return (+f[11] + +f[12]) * 10; }, c0 = cpu(); let bad = 0, bytes = 0; const N = 40;
    for (let i = 0; i < N; i++) await Promise.all(TEAMS.map(async (t) => { const r = await fetch(URL0 + '/api/since', { method: 'POST', headers: { Authorization: 'Bearer ' + tok[t], 'Content-Type': 'application/json' }, body: JSON.stringify({ tag: tg[t], seq: st.view.seq }) }), x = await r.text(); bytes += x.length; if (!/"same":1/.test(x)) bad++; }));
    const per = (cpu() - c0) / (N * 14), share = per * 14 / 3.5 / 10; ok(!bad, 'fourteen rooms asking ' + N + ' times each from one address: every one answered "nothing new" (' + Math.round(bytes / N / 14) + ' bytes, the auction is ' + sz + ')');
    ok(share < 3, 'fourteen rooms asking all day take ' + share.toFixed(2) + '% of one processor core (' + per.toFixed(2) + ' ms each)');
  });
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 4).join(' | ') : ''));
  await B.close(); nets.forEach((n) => { n.cut(); n.srv.close(); }); await kill();
  console.log((fail ? '❌' : '✅') + ' auction on bad networks: ' + pass + ' checks passed, ' + fail + ' failed (' + Math.round((Date.now() - T0) / 1000) + ' s)'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
