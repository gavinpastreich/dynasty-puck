// node tools/test/auction_soak.js   (needs Playwright; PORT=8836 by default; SOAK_SECS=20 for each new lot's clock;
//   SOAK_CPU=4 slows the first phone's CPU that many times; SEED picks the bots' tastes; SOAK_LIMIT_MIN=25 caps the run;
//   SOAK_STALE=1 plants a phone that shows an old list of sales: "every auction shown" must then fail;
//   SOAK_SLOW=1 plants a room that does twice the work at each change: "no browser stuck for long" must then fail)
// A whole auction, start to finish, at full size: the commissioner sets it up in a browser from HQ's real data (every
// unowned player in the pool, each team's real cap space and open spots), then 14 bot managers nominate and bid
// through the server's API until no one can put anyone else up: bids, bids with a max, max bids set early, chat. Four
// browsers (the commissioner and three managers, two of them on phones) keep the room open the whole time, one reloads
// part way, and the server is killed and started again mid-auction. Measured: the server's memory and CPU, how long
// each move takes to answer, the size of its files, how long a restart takes with the full record, and each browser's
// memory, page size and the longest pieces of work with the full history (in units: work_kit.js). Checked: every rule held at the end (spots, money, terms,
// hometown discounts), every browser agrees with the server, the results export matches, and replaying the records
// rebuilds the same auction (--verify).
'use strict';
const onAsk = require('./ask_kit'), WK = require('./work_kit'), VK = require('./view_kit');
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const REPO = path.join(__dirname, '..', '..');
const A = require(path.join(REPO, 'assets', 'js', 'auction-core.js'));
const SERVER = path.join(REPO, 'tools', 'auction-server', 'server.js');
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-auction-soak-'));
const PORT = +(process.env.PORT || 8836), URL0 = 'http://localhost:' + PORT;
const CPU = Math.max(1, +(process.env.SOAK_CPU || 4));
const OPEN = +(process.env.SOAK_SECS || 20), EXT = Math.max(4, Math.round(OPEN / 3));
// the 21st longest piece of a room's work in the busiest 40 seconds, in units (work_kit.js), at most. The phone is the one that tells: 0.5 to 0.8, and 1.2 to 1.4
// with SOAK_SLOW. A wide screen and the slowed phone differ too much from run to run for that (a wide one 1.0 to 1.5, with SOAK_SLOW 1.0 to 1.9): their limits only
// catch much worse. The very longest few say more about the run than about the room: they have to stay under LONGEST
const MOST = { phone: 1, wide: 2, slowed: 2 }, LONGEST = 10;
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// a seeded random number generator, so a failure can be run again the same way (the timing still varies)
let seed = +(process.env.SEED || 20270701);
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const pct = (xs, q) => { if (!xs.length) return 0; const s = xs.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

let srv = null, out = '';
function startServer() {
  out = '';
  srv = spawn(process.execPath, [SERVER, '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '250', '--backup-every-ms', '30000', '--down-pause-secs', '5'], { stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; });
  return srv;
}
async function waitUp() { for (let i = 0; i < 300; i++) { try { const r = await fetch(URL0 + '/api/status'); if (r.ok) return true; } catch (e) { /* not yet */ } await sleep(50); } return false; }
// the server's memory and CPU, from /proc (Linux)
const procStat = (pid) => {
  try {
    const st = fs.readFileSync('/proc/' + pid + '/stat', 'utf8').split(') ')[1].split(' ');
    const rss = +(/VmRSS:\s+(\d+)/.exec(fs.readFileSync('/proc/' + pid + '/status', 'utf8')) || [0, 0])[1];
    return { cpu: (+st[11] + +st[12]) / 100, rssMB: rss / 1024 };
  } catch (e) { return null; }
};
const lat = [], refusedWhy = {};
let calls = 0;
async function call(method, p, tok, body) {
  const h = {}; if (tok) h.Authorization = 'Bearer ' + tok; if (body) h['Content-Type'] = 'application/json';
  const t0 = Date.now();
  try {
    const r = await fetch(URL0 + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (method === 'POST' && p === '/api/act') { lat.push(Date.now() - t0); calls++; }
    j.httpStatus = r.status; return j;
  } catch (e) { return { ok: false, err: 'network: ' + e.message, httpStatus: 0 }; }
}

(async () => {
  startServer();
  for (let i = 0; i < 300 && !/SETUP KEY: (\S+)/.test(out); i++) await sleep(100);
  if (!/SETUP KEY: /.test(out)) throw new Error('the auction server did not start: ' + (out.slice(-500) || 'it said nothing in 30 seconds'));
  const key = /SETUP KEY: (\S+)/.exec(out)[1];
  const browser = await chromium.launch();
  const errs = [];
  // every auction a browser or a bot's stream puts together from the parts it has, held against the whole one at the same number (view_kit.js)
  const LG = VK.ledger(), LB = VK.ledger(), readers = [];
  const mk = async (name, vp) => {
    const ctx = await browser.newContext({ viewport: vp || { width: 1280, height: 900 } });
    const pg = await ctx.newPage();
    pg.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|assets\.nhle|ERR_CONNECTION_REFUSED|net::ERR/.test(m.text())) errs.push(name + ': ' + m.text()); });
    pg.on('pageerror', (e) => errs.push(name + ' pageerror: ' + e.message));
    await VK.watch(pg, (tag, h) => LG.seen('browser ' + name, (name === 'commish' ? 'commissioner' : name) + ' ' + tag, h), !!process.env.SOAK_STALE && name !== 'commish');
    if (process.env.SOAK_SLOW) await pg.route('**/pages-auctionroom.js*', async (q) => {
      const x = await q.fetch(), was = await x.text(), put = (s, a, b) => { if (!s.includes(a)) throw new Error('SOAK_SLOW: no place for it in the room (' + a + ')'); return s.replace(a, b); };
      let b = put(was, 'draw(); last = Date.now(); cost = last - t0;', 'draw(); var t9 = performance.now(); while (performance.now() - t9 < t9 - T9) {} last = Date.now(); cost = last - t0;');
      b = put(put(b, 'var t0 = Date.now(); draw();', 'var t0 = Date.now(), T9 = performance.now(); draw();'), 'if (AU.nightMark) AU.nightMark(); if (fresh', 'var T8 = performance.now(); if (AU.nightMark) AU.nightMark(); void document.body.offsetHeight; var t8 = performance.now(); while (performance.now() - t8 < t8 - T8) {} if (fresh');
      await q.fulfill({ response: x, body: b });
    });
    onAsk(pg, (d) => d.accept(d.type() === 'prompt' ? (d.defaultValue() || 'x') : undefined));
    // long tasks (over 50 ms) while the room is open: what a manager feels as a stuck page
    await pg.addInitScript(() => {
      window.__long = [];
      try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(Math.round(e.duration)))).observe({ type: 'longtask', buffered: true }); } catch (e) { /* not here */ }
    });
    return pg;
  };
  // ---- the commissioner sets it up from HQ's data
  const cm = await mk('commish');
  await cm.goto(URL0 + '/#/auction-setup?setup=1');
  await cm.waitForSelector('#aur-sf');
  await cm.waitForFunction(() => document.querySelector('#aur-surl').value);
  await cm.fill('#aur-skey', key);
  await cm.fill('#aur-scp', 'commish-pass-1');
  await cm.check('#aur-sall');
  await cm.click('#aur-sf button.btn.primary');
  await cm.waitForSelector('.aur-pw');
  const pws = await cm.$$eval('#modal-body tr, .modal-body tr', (rs) => rs.filter((r) => r.cells.length > 1).map((r) => [r.cells[0].textContent.trim(), r.cells[1].textContent.trim()]));
  await cm.click('text=Done');
  await cm.goto(URL0 + '/#/auction-admin');
  await cm.waitForSelector('[data-cm="start"]');
  let r = await cm.evaluate((o) => DP.AU.act({ type: 'cm.settings', patch: { sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' }, openSecs: o.open, extSecs: o.ext, nomPerTeam: 2, tokenTo: 'nominator' } }), { open: OPEN, ext: EXT });
  ok(r && r.ok, `the commissioner sets ${OPEN}-second clocks (${EXT} s after a new high bid), two nominations a team, no overnight pause`);
  await cm.click('[data-cm="start"]');
  await cm.waitForSelector('[data-cm="pause"]');
  const teams = await cm.evaluate(() => DP.AU.v.teams.map((x) => ({ t: x.t, name: x.name, budget: x.budget, spots: x.spots })));
  const pool0 = await cm.evaluate((V) => Object.values(DP.AU.pool).filter((p) => !p.out).map((p) => ({ id: p.id, n: p.n, v: V[p.id] || 0, htd: p.htd || null })), require('./auction_bots').prices());
  ok(teams.length === 14 && pool0.length > 200, `14 teams, ${pool0.length} players in the pool, ${teams.reduce((a, x) => a + x.spots, 0)} open spots, $${(teams.reduce((a, x) => a + x.budget, 0) / 100).toFixed(1)}M of cap space`);
  const pwOf = (name) => (pws.find((x) => x[0] === name) || [])[1];
  const CM = (await call('POST', '/api/login', null, { team: '*commish*', password: 'commish-pass-1' })).token;
  // ---- three managers keep the room open in browsers (two phones)
  const watch = async (i, vp) => {
    const pg = await mk(teams[i].t, vp);
    await pg.goto(URL0 + '/#/auction-setup');
    await pg.waitForSelector('#aur-lt');
    await pg.selectOption('#aur-lt', teams[i].t);
    await pg.fill('#aur-lp', pwOf(teams[i].name));
    await pg.click('#aur-lf2 button');
    await pg.waitForSelector('.aur-me', { timeout: 30000 });
    await pg.waitForFunction(() => DP.AU.live === 'live', null, { timeout: 30000 });
    return pg;
  };
  const W = [await watch(0, { width: 390, height: 844 }), await watch(5, { width: 390, height: 844 }), await watch(9)];
  await cm.goto(URL0 + '/#/auction-room');
  ok(true, 'the commissioner and three managers (two on phones) have the room open');
  // the first phone runs at a quarter of this machine's speed (a mid-range phone; SOAK_CPU changes it); long tasks count
  // from here, not the page's first load
  const cdp = await W[0].context().newCDPSession(W[0]);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  await Promise.all([cm].concat(W).map((pg) => pg.evaluate(() => { window.__long = []; })));
  // ---- the bots: each team values each player at HQ's price times its own taste, with some noise per player
  const bots = {};
  for (const x of teams) {
    const lg = await call('POST', '/api/login', null, { team: x.t, password: pwOf(x.name) });
    bots[x.t] = { tok: lg.token, f: 0.75 + rnd() * 0.5, worth: {}, moves: 0, refused: 0 };
  }
  ok(Object.values(bots).every((b) => b.tok), '14 bot managers signed in through the API');
  // each bot's team is read twice, whole and with the parts it has left out; so is the commissioner's page. One more reader is planted wrong
  const reads = (t, tok) => { const w = VK.follow({ url: URL0, tok, on: (g, x) => { LG.whole(t + ' ' + g, x); if (t === teams[0].t) LB.whole(t + ' ' + g, x); } }), p = VK.follow({ url: URL0, tok, parts: 1, on: (g, x) => LG.seen('stream ' + t, t + ' ' + g, x) }); readers.push({ t, w, p }); };
  teams.forEach((x) => reads(x.t, bots[x.t].tok)); reads('commissioner', CM);
  const planted = VK.follow({ url: URL0, tok: bots[teams[0].t].tok, parts: 1, A: VK.staleCore(), on: (g, x) => LB.seen('planted', teams[0].t + ' ' + g, x) });
  const worth = (t, p) => {
    const b = bots[t];
    if (b.worth[p.id] == null) b.worth[p.id] = Math.max(100, Math.round(Math.max(100, p.v) * b.f * Math.exp(0.3 * gauss()) / 10) * 10);
    return b.worth[p.id];
  };
  const P = {}; pool0.forEach((p) => { P[p.id] = p; });
  let stop = false, paused = false, restartAt = 0;
  const act = async (t, a) => {
    const res = await call('POST', '/api/act', bots[t].tok, { a, mid: 'soak-' + t + '-' + (++bots[t].moves) });
    if (!res.ok) { bots[t].refused++; const k = String(res.err || res.httpStatus).replace(/\$[\d.]+M|[A-Z][a-z]+ [A-Z][a-zA-Z'-]+/g, '…').slice(0, 60); refusedWhy[k] = (refusedWhy[k] || 0) + 1; }
    return res;
  };
  const bot = async (t) => {
    let early = 0;
    while (!stop) {
      await sleep(400 + rnd() * 1400);
      if (stop || paused) continue;
      const s = await call('GET', '/api/state', bots[t].tok); const v = s.view;
      if (!v) continue;
      if (v.status === 'done') return;
      if (v.paused) continue;
      const me = v.teams.find((x) => x.t === t);
      // bid on a lot someone else leads, if he's worth more to us than the next bid and we can afford it
      const lots = v.lots.filter((L) => L.by !== t && L.ends > v.now + 600);
      let moved = false;
      for (const L of lots.sort(() => rnd() - 0.5)) {
        const nb = L.bid + A.stepAt(v.settings, L.bid), w = worth(t, P[L.pid] || { id: L.pid, v: 100 });
        if (nb > w || nb > me.maxNow || rnd() < 0.3) continue;
        const a = { type: 'bid', lot: L.id, amt: nb };
        if (rnd() < 0.3) a.max = Math.min(w, me.maxNow);
        await act(t, a); moved = true; break;
      }
      if (moved) continue;
      // put someone up: one of the players we like most that is still out there
      if ((v.tok[t] || 0) >= 1 && me.spotsLeft >= 1 && me.maxNow >= v.settings.minBid) {
        const taken = new Set(v.lots.map((L) => L.pid).concat(v.done.map((d) => d.pid)));
        const cand = pool0.filter((p) => !taken.has(p.id)).sort((a, b) => worth(t, b) - worth(t, a)).slice(0, 25);
        if (cand.length) {
          const p = cand[Math.floor(rnd() * cand.length)], a = { type: 'nominate', pid: p.id, amt: v.settings.minBid };
          if (rnd() < 0.3) a.max = Math.max(a.amt, Math.min(worth(t, p), me.maxNow));
          await act(t, a); continue;
        }
      }
      // now and then: a max bid on someone not up yet, or a word in the chat
      const out = new Set(v.lots.map((L) => L.pid).concat(v.done.map((d) => d.pid)));
      if (early < 3 && rnd() < 0.05) { const p = pool0.filter((x) => !out.has(x.id))[Math.floor(rnd() * 60)]; if (!p) continue; early++; await act(t, { type: 'max', pid: p.id, amt: Math.min(worth(t, p), Math.max(v.settings.minBid, me.maxNow)) }); }
      else if (rnd() < 0.02) await act(t, { type: 'chat', text: 'Soak chat from ' + t + ' #' + bots[t].moves });
    }
  };
  // ---- run it: sample the server every 2 s; part way, one phone reloads and the server is killed and restarted
  const samples = [], t0 = Date.now();
  let cpu0 = procStat(srv.pid), cpuAcc = 0, restartMs = 0, restartLog = 0, reloadDone = false, restarted = false, quietSince = 0, lastSold = 0, traceT = 0, unitT = 0, work = null;
  const rooms = [['the commissioner', cm, 'wide'], [teams[0].t + ', the slowed phone', W[0], 'slowed'], [teams[5].t + ', a phone', W[1], 'phone'], [teams[9].t, W[2], 'wide']];
  const running = Object.keys(bots).map((t) => bot(t));
  const LIMIT = +(process.env.SOAK_LIMIT_MIN || 25) * 60000;
  for (;;) {
    await sleep(2000);
    const ps = procStat(srv.pid); if (ps) samples.push(ps.rssMB);
    const st = await call('GET', '/api/state', CM), v = st.view;
    if (!v) continue;
    const sold = v.done.filter((d) => !d.void && !d.ret).length;
    if (sold !== lastSold) { lastSold = sold; if (sold % 10 === 0 || sold < 3) console.log(`  ${((Date.now() - t0) / 1000).toFixed(0)} s: ${sold} sold, ${v.lots.length} up, ${v.seq} history entries, ${calls} moves, server ${ps ? ps.rssMB.toFixed(0) : '?'} MB`); }
    if (!reloadDone && sold >= 25) { reloadDone = true; await W[1].reload(); await W[1].waitForFunction(() => DP.AU.live === 'live', null, { timeout: 30000 }).catch(() => null); console.log('  a phone reloaded the room'); }
    if (!restarted && sold >= 45) {
      restarted = true; paused = true;
      const before = await call('GET', '/api/state', CM);
      const pc = procStat(srv.pid); if (pc && cpu0) cpuAcc += pc.cpu - cpu0.cpu;
      restartLog = fs.readFileSync(path.join(DIR, 'records.jsonl'), 'utf8').split('\n').length - 1;
      await new Promise((res) => { srv.once('exit', res); srv.kill('SIGKILL'); });
      const tr = Date.now(); startServer(); const up = await waitUp(); restartMs = Date.now() - tr;
      cpu0 = procStat(srv.pid);
      const after = await call('GET', '/api/state', CM);
      // nothing lost: every sale from before is there on the same terms, and every player up is still up or was sold since, at the bid
      // he had or a higher one (clocks run on, so a few can sell in the second this takes)
      const key = (d) => [d.id, d.pid, d.by, d.bid, d.pay, d.term].join('|'), A1 = after.view, B1 = before.view, gone = [];
      if (A1) {
        const now = new Set(A1.done.map(key)); B1.done.forEach((d) => { if (!now.has(key(d))) gone.push('sale ' + key(d)); });
        B1.lots.forEach((L) => { const z = A1.lots.concat(A1.done).find((x) => x.id === L.id); if (!z || !(z.bid >= L.bid) || z.pid !== L.pid) gone.push('player up ' + L.id + ' at ' + L.bid); });
      }
      ok(up && A1 && A1.seq >= B1.seq && !gone.length, `killed mid-auction and started again with ${restartLog} records: back in ${restartMs} ms with nothing lost (${B1.done.length} sales, ${B1.lots.length} up${gone.length ? '; LOST: ' + gone.slice(0, 5).join('; ') : ''})`);
      if (after.view && after.view.paused) { const rr = await call('POST', '/api/act', CM, { a: { type: 'cm.resume' } }); ok(rr.ok, 'the commissioner resumes after the restart'); }
      paused = false;
    }
    // the busiest stretch: about twenty players up, and half the auction in the history. How long the rooms' pieces of work take
    if (restarted && !traceT) { await browser.startTracing(null, { categories: WK.CATS }); traceT = Date.now(); for (const r of rooms) await r[1].evaluate(() => { window.__saw = 0; }); }   // (the comparing isn't the room's work)
    if (traceT && !work) {
      if (Date.now() - unitT > 3500) { unitT = Date.now(); for (const r of rooms) await WK.unit(r[1], r[0]); }
      if (Date.now() - traceT > 40000) { work = WK.pieces(await browser.stopTracing()); for (const r of rooms) await r[1].evaluate(() => { window.__saw = 1; }); }
    }
    // the end: nothing up and nobody able to put anyone up for 10 s
    const canNom = v.teams.some((x) => (v.tok[x.t] || 0) >= 1 && x.spotsLeft >= 1 && x.maxNow >= v.settings.minBid);
    if (!v.lots.length && !canNom) { if (!quietSince) quietSince = Date.now(); else if (Date.now() - quietSince > 10000) break; } else quietSince = 0;
    if (Date.now() - t0 > LIMIT) { console.log('  time limit reached'); break; }
  }
  stop = true; await Promise.all(running);
  // close what's still up (the time limit) and end it
  const left = ((await call('GET', '/api/state', CM)).view || { lots: [] }).lots;
  for (const L of left) await call('POST', '/api/act', CM, { a: { type: 'cm.clock', lot: L.id, secs: 0 } });
  for (let i = 0; i < 40; i++) { const v = (await call('GET', '/api/state', CM)).view; if (v && !v.lots.length) break; await sleep(500); }
  const endR = await call('POST', '/api/act', CM, { a: { type: 'cm.end' } });
  ok(endR.ok, 'the commissioner ends the auction');
  const wall = (Date.now() - t0) / 1000;
  const pe = procStat(srv.pid); if (pe && cpu0) cpuAcc += pe.cpu - cpu0.cpu;
  const fin = (await call('GET', '/api/state', CM)).view;
  const sold = fin.done.filter((d) => !d.void && !d.ret);
  const nBids = fin.seq;
  console.log(`  ${sold.length} players sold in ${(wall / 60).toFixed(1)} minutes; ${calls} moves sent, ${Object.values(bots).reduce((a, b) => a + b.refused, 0)} refused by the rules; ${nBids} history entries`);
  console.log('  refusals:', Object.entries(refusedWhy).sort((a, b) => b[1] - a[1]).slice(0, 6).map((x) => x[1] + ' × ' + x[0]).join(' | '));
  ok(sold.length >= 60, `a full-size auction: ${sold.length} players sold (last summer: 62)`);
  // ---- the rules held
  const S = { settings: fin.settings, pool: {}, done: fin.done, lots: [], teams: fin.teams, maxes: {} };
  pool0.forEach((p) => { S.pool[p.id] = p; });
  const pids = sold.map((d) => d.pid);
  ok(new Set(pids).size === pids.length, 'no player sold twice');
  const over = fin.teams.filter((x) => x.won > x.spots || x.paid > x.budget);
  ok(!over.length, `no team over its spots or its cap space (${over.map((x) => x.t).join(', ') || 'none'})`);
  const badTerm = sold.filter((d) => d.term !== A.term({ settings: fin.settings }, d.bid));
  ok(!badTerm.length, `every contract's length follows its winning bid (${badTerm.length} wrong)`);
  const htd = sold.filter((d) => P[d.pid] && P[d.pid].htd && P[d.pid].htd === d.by);
  const badHtd = htd.filter((d) => d.pay !== A.payFor({ settings: fin.settings, pool: S.pool }, d.by, d.pid, d.bid));
  ok(!badHtd.length, `${htd.length} hometown-discount wins paid ${fin.settings.htdPct}% less (${badHtd.length} wrong)`);
  const csv = await fetch(URL0 + '/api/results.csv', { headers: { Authorization: 'Bearer ' + CM } }).then((x) => x.text());
  ok(csv.trim().split('\n').length - 1 === sold.length, `the results export has one row per sale (${csv.trim().split('\n').length - 1})`);
  // ---- every browser agrees, and how the room holds up with the whole history
  await sleep(1500);
  const pages = [cm].concat(W);
  const bv = await Promise.all(pages.map((pg) => pg.evaluate(() => ({ v: DP.AU.v.v, done: DP.AU.v.done.length, status: DP.AU.v.status, log: DP.AU.log.length, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1, nodes: document.getElementsByTagName('*').length, long: window.__long.length, longMax: Math.max(0, ...window.__long), long200: window.__long.filter((x) => x > 200).length }))));
  ok(bv.every((x) => x.v === fin.v && x.done === fin.done.length && x.status === 'done'), `all four browsers show the server's final auction (${bv.map((x) => x.v).join('/')} vs ${fin.v})`);
  bv.forEach((x, i) => console.log(`  browser ${i ? teams[[0, 5, 9][i - 1]].t + (i === 1 ? ' (phone, CPU at 1/' + CPU + ')' : i === 2 ? ' (phone)' : '') : 'commissioner'}: history ${x.log}, JS heap ${x.heap} MB, ${x.nodes} elements, ${x.long} long tasks (longest ${x.longMax} ms, ${x.long200} over 200 ms)`));
  ok(bv.every((x) => x.heap < 150), `browser memory stays small (largest heap ${Math.max(...bv.map((x) => x.heap))} MB)`);
  await Promise.all(readers.map((r) => Promise.all([r.w.stop(), r.p.stop()])).concat(planted.stop())); const lg = LG.sum(), lb = LB.sum(), br = {}, kb = (n) => (n / 1024).toFixed(1), one = readers[0], add = (k, f) => readers.reduce((n, r) => n + r[k].n[f], 0);
  for (const p of pages) { const n = await p.evaluate(() => window.__parts); Object.keys(n).forEach((k) => { br[k] = (br[k] || 0) + n[k]; }); }
  const per = Object.keys(lg.who).filter((k) => /^browser/.test(k)).map((k) => k.slice(8) + ' ' + lg.who[k]).join(', ');
  console.log(`  auctions put together from parts: ${add('p', 'put')} on the streams of 14 teams and the commissioner, ${br.put} in the browsers (whole ones ${br.whole}); held against the whole one at the same number: ${lg.same} the same, ${lg.wrong} not, ${lg.alone} with none to compare (in the browsers: ${per}). Parts found missing: ${add('p', 'miss') + br.miss}`);
  console.log(`  sent to one phone: ${kb(one.p.n.bytes / one.p.n.msgs)} KB a change, ${(one.p.n.bytes / 1048576).toFixed(1)} MB for the ${one.p.n.msgs} changes; whole it was ${kb(one.w.n.bytes / one.w.n.msgs)} KB and ${(one.w.n.bytes / 1048576).toFixed(1)} MB`);
  ok(!lg.wrong && lg.same > 5000 && lg.alone < lg.same / 20 && br.put > 500 && Object.keys(lg.who).length === 19, `every auction shown is the one the server means, letter for letter (${lg.same} compared${lg.wrong ? '; WRONG ' + lg.wrong + ', first ' + lg.first.join(', ') : ''})`);
  ok(add('p', 'miss') + br.miss === 0, 'and no part was ever missing');
  ok(lb.wrong > 20, `a reader planted with old sales is noticed (${lb.wrong} of ${lb.wrong + lb.same} wrong)`);
  const at = (o, i) => (o && o.list[i]) || 0;
  rooms.forEach(([who, , kind]) => { const o = work && work[who]; console.log(o ? `  ${who}: longest pieces of work ${[0, 2, 5, 10, 20].map((i) => at(o, i).toFixed(2)).join(' / ')} units (1st / 3rd / 6th / 11th / 21st; the 21st up to ${MOST[kind]}); a unit is ${o.ms.toFixed(1)} ms here (${o.n} times)` : `  ${who}: no work measured`); });
  ok(work && rooms.every(([who, , kind]) => work[who] && work[who].n > 4 && work[who].list.length > 50 && at(work[who], 20) <= MOST[kind] && at(work[who], 0) <= LONGEST), 'no browser stuck for long: in the busiest 40 seconds at most twenty pieces of work over the limit, none over ' + LONGEST + ' units');
  // the history and results pages with the whole auction, on a phone
  const phone = W[0], timings = [];
  for (const rt of ['auction-log', 'auction-results', 'auction-teams', 'auction-room']) {
    const ms = await phone.evaluate((h) => new Promise((res) => { const t1 = performance.now(); location.hash = '#/' + h; requestAnimationFrame(() => setTimeout(() => res(Math.round(performance.now() - t1)), 0)); }), rt);
    timings.push(rt + ' ' + ms + ' ms');
  }
  console.log('  phone page switches with the full history: ' + timings.join(', '));
  ok(timings.every((x) => +x.split(' ')[1] < 1500), 'each page opens on a phone in under 1.5 s with the full history');
  // ---- the server: memory, CPU, answers, files
  const recBytes = fs.statSync(path.join(DIR, 'records.jsonl')).size, stBytes = fs.statSync(path.join(DIR, 'state.json')).size;
  console.log(`  server: memory ${Math.min(...samples).toFixed(0)}-${Math.max(...samples).toFixed(0)} MB, CPU ${cpuAcc.toFixed(1)} s over ${wall.toFixed(0)} s (${(100 * cpuAcc / wall).toFixed(1)}%), moves answered in ${pct(lat, 0.5)} ms (median) / ${pct(lat, 0.95)} ms (95%) / ${Math.max(...lat)} ms (slowest); records.jsonl ${(recBytes / 1024).toFixed(0)} KB, state.json ${(stBytes / 1024).toFixed(0)} KB`);
  ok(Math.max(...samples) < 300, `server memory stays under 300 MB (peak ${Math.max(...samples).toFixed(0)} MB)`);
  ok(pct(lat, 0.95) < 500, `95% of moves answered within half a second (${pct(lat, 0.95)} ms)`);
  ok(restartMs < 5000, `a restart with the full record takes under 5 s (${restartMs} ms)`);
  ok(!errs.length, 'no console or page errors' + (errs.length ? ': ' + errs.slice(0, 5).join(' | ') : ''));
  await browser.close();
  await new Promise((res) => { srv.once('exit', res); srv.kill('SIGTERM'); });
  // replaying every record rebuilds the same auction
  let ver = '';
  try { ver = execFileSync(process.execPath, [SERVER, '--dir', DIR, '--verify'], { encoding: 'utf8', timeout: 60000 }); } catch (e) { ver = String(e.stdout || '') + String(e.stderr || '') + ' (exit ' + e.status + ')'; }
  ok(/rebuilds state\.json exactly; sums: fine/.test(ver), 'replaying the records rebuilds the same auction (--verify): ' + ver.trim().split('\n').pop());
  console.log(`\n${n - fails}/${n} soak checks passed`);
  try { fs.rmSync(DIR, { recursive: true, force: true }); } catch (e) { /* left behind */ }
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); try { srv && srv.kill('SIGKILL'); } catch (e2) { /* gone */ } process.exit(2); });
