// node tools/test/auction_browser_check.js   (needs Playwright; PORT=8834 by default)
// 14 managers + the commissioner in real browsers against one auction server, all at once:
// simultaneous nominations, a 13-way race for the same bid, 14 private max bids on one player, a burst of random
// bids, then every clock run down. Checks that every browser ends up with the server's exact state.
const onAsk = require('./ask_kit');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const REPO = path.join(__dirname, '..', '..');
const DIR = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dp-auction-14-'));
const PORT = +(process.env.PORT || 8834), URL0 = 'http://localhost:' + PORT;
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const srv = spawn('node', [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '250'], { stdio: ['ignore', 'pipe', 'pipe'] }); process.on('exit', () => srv.kill());
  let out = ''; srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 300 && !/SETUP KEY: (\S+)/.test(out); i++) await sleep(100);
  if (!/SETUP KEY: /.test(out)) throw new Error('the auction server did not start: ' + (out.slice(-500) || 'it said nothing in 30 seconds'));
  const key = /SETUP KEY: (\S+)/.exec(out)[1];
  const browser = await chromium.launch();
  const errs = [];
  const mk = async (name, vp) => {
    const ctx = await browser.newContext({ viewport: vp || { width: 1280, height: 900 } });
    const pg = await ctx.newPage();
    pg.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|assets\.nhle/.test(m.text())) errs.push(name + ': ' + m.text()); });
    pg.on('pageerror', (e) => errs.push(name + ' pageerror: ' + e.message));
    onAsk(pg, (d) => d.accept(d.type() === 'prompt' ? (d.defaultValue() || 'x') : undefined));
    return pg;
  };
  // ---- the commissioner sets it up in the browser: every unowned player in the pool, clocks short enough to test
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
  ok(pws.length >= 14, `setup handed out ${pws.length} passwords`);
  await cm.click('text=Done');
  await cm.goto(URL0 + '/#/auction-admin');
  await cm.waitForSelector('[data-cm="start"]');
  // sleep off and an hour on each clock so nothing closes until the commissioner runs the clocks down
  let r = await cm.evaluate(() => DP.AU.act({ type: 'cm.settings', patch: { sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' }, openSecs: 3600, extSecs: 60, nomPerTeam: 2 } }));
  ok(r && r.ok, 'commissioner changes the settings (clocks, sleep off)');
  await cm.click('[data-cm="start"]');
  await cm.waitForSelector('[data-cm="pause"]');
  const teams = await cm.evaluate(() => DP.AU.v.teams.map((x) => [x.t, x.name]));
  ok(teams.length === 14, '14 teams in the auction');
  const pwOf = (name) => (pws.find((x) => x[0] === name) || [])[1];
  // ---- 14 managers sign in, half of them on phones
  const t0 = Date.now();
  const mgr = async (i) => {
    const pg = await mk(teams[i][0], i % 2 ? { width: 390, height: 844 } : null);
    await pg.goto(URL0 + '/#/auction-setup');
    await pg.waitForSelector('#aur-lt');
    await pg.selectOption('#aur-lt', teams[i][0]);
    await pg.fill('#aur-lp', pwOf(teams[i][1]));
    await pg.click('#aur-lf2 button');
    await pg.waitForSelector('.aur-me', { timeout: 30000 });
    await pg.waitForFunction(() => DP.AU.live === 'live', null, { timeout: 30000 });
    return pg;
  };
  const M = [];
  for (let i = 0; i < 14; i += 7) M.push(...await Promise.all(teams.slice(i, i + 7).map((x, j) => mgr(i + j))));
  ok(M.length === 14, `14 managers signed in and live (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  const devices = await cm.evaluate(() => fetch(DP.AU.conn.url + '/api/devices', { headers: { Authorization: 'Bearer ' + DP.AU.conn.token } }).then((x) => x.json()));
  ok(devices && (devices.devices || devices).length >= 15, `the server lists ${(devices.devices || devices).length} signed-in devices`);
  // ---- everyone nominates at the same moment (each takes a different player from the top of the list)
  const pool = await M[0].evaluate((V) => Object.values(DP.AU.pool).filter((p) => !p.out).sort((a, b) => (V[b.id] || 0) - (V[a.id] || 0)).slice(0, 40).map((p) => p.id), require('./auction_bots').prices());
  const nomRes = await Promise.all(M.map((pg, i) => pg.evaluate((pid) => DP.AU.act({ type: 'nominate', pid: pid, amt: 100 }), pool[i])));
  ok(nomRes.every((x) => x && x.ok), `14 nominations at once all accepted (${nomRes.filter((x) => !x.ok).map((x) => x.err).join('; ')})`);
  const seen = async () => (await Promise.all(M.map((pg) => pg.evaluate(() => [DP.AU.v.lots.length, DP.AU.v.v, DP.AU.seq, DP.AU.live, DP.AU.es ? DP.AU.es.readyState : -1])))).map((x) => x.join('/')).join('  ');
  let tc = 0; for (; tc < 30; tc++) { await sleep(100); if ((await seen()).split('  ').every((x) => x.startsWith('14/'))) break; }
  if (tc >= 30) console.log('  after 3 s', await seen());
  ok(tc < 30, `every browser has all 14 nominations within ${((tc + 1) / 10).toFixed(1)} s`);
  await Promise.all(M.map((pg) => pg.waitForFunction(() => DP.AU.v.lots.length === 14, null, { timeout: 15000 })));
  ok(true, 'every browser shows 14 players up');
  // ---- a 13-way race: everyone but the nominator clicks the quick-bid button on the first lot at once
  const L1 = await cm.evaluate(() => DP.AU.v.lots.find((L) => L.nomBy === DP.AU.v.teams[0].t).id);
  await Promise.all(M.map((pg) => pg.goto(URL0 + '/#/auction-room')));
  await Promise.all(M.map((pg) => pg.waitForFunction(() => DP.AU.live === 'live' && document.querySelector('.aur-lots'), null, { timeout: 15000 })));
  // the tap guard holds back a quick bid within 1.5 s of a lot appearing or moving: let the room settle first, as a person would
  await Promise.all(M.map((pg) => pg.waitForFunction(() => Object.values(DP.AU.lotMoved || {}).every((t) => Date.now() - t > 1600), null, { timeout: 15000 })));
  const race = await Promise.all(M.slice(1).map((pg) => pg.evaluate((lot) => { const b = document.querySelector('[data-quick="' + lot + '"]'); if (!b) return 'no button'; b.click(); return 'clicked'; }, L1)));
  ok(race.every((x) => x === 'clicked'), '13 managers press "Bid" on the same player together');
  await sleep(2500);
  const lot1 = await cm.evaluate((lot) => { const L = DP.AU.v.lots.find((x) => x.id === lot); return { bid: L.bid, by: L.by, n: DP.AU.log.filter((e) => e.k === 'bid' && e.l === lot).length }; }, L1);
  ok(lot1.bid === 110 && lot1.n === 1 && lot1.by !== teams[0][0], `the race: exactly one $1.1M bid stood (bid ${lot1.bid}, ${lot1.n} bids logged, leader ${lot1.by})`);
  // ---- 14 private max bids on one player: the highest wins at one step over the second
  const L2 = await cm.evaluate(() => DP.AU.v.lots.find((L) => L.nomBy === DP.AU.v.teams[1].t).id);
  const maxes = M.map((_, i) => 200 + i * 37);   // $2.00M, $2.37M, ...
  const maxRes = await Promise.all(M.map((pg, i) => pg.evaluate(([lot, amt]) => { const L = DP.AU.v.lots.find((x) => x.id === lot); return DP.AU.act({ type: 'max', pid: L.pid, amt: amt }); }, [L2, maxes[i]])));
  // in a true race some low maxes land after the price has passed them: those are refused, and nothing else is
  ok(maxRes.every((x) => x && (x.ok || /has to be at least/.test(x.err))) && maxRes[maxRes.length - 1].ok && maxRes[maxRes.length - 2].ok,
     `14 max bids at once: the top two count, ${maxRes.filter((x) => !x.ok).length} low ones refused as already passed`);
  await sleep(2000);
  const lot2 = await cm.evaluate((lot) => { const L = DP.AU.v.lots.find((x) => x.id === lot); return { bid: L.bid, by: L.by }; }, L2);
  const top = maxes.length - 1, second = maxes[top - 1];
  ok(lot2.by === teams[top][0] && lot2.bid === Math.min(maxes[top], second + 10), `the highest max leads at one step over the second (${lot2.bid} by ${lot2.by}, expected ${second + 10} by ${teams[top][0]})`);
  const privacy = (await Promise.all(M.slice(0, 13).map((pg) => pg.evaluate((top) => !new RegExp('[:,\\[]' + top + '[,\\]}]').test(JSON.stringify(DP.AU.v)), maxes[maxes.length - 1])))).every(Boolean)
    && await M[13].evaluate((top) => JSON.stringify((DP.AU.v.my || {}).maxes || {}).indexOf(String(top)) >= 0, maxes[maxes.length - 1])
    && await cm.evaluate((top) => !new RegExp('[:,\\[]' + top + '[,\\]}]').test(JSON.stringify(DP.AU.v)), maxes[maxes.length - 1]);
  ok(privacy, "a manager's view carries no one else's max bids");
  // ---- a phone changes networks mid-bid: the bid reaches the server, its answer is lost, the room sends it again by itself
  let dropped = 0;
  await M[0].route('**/api/act', async (rt) => {
    if (dropped++) return rt.continue();
    await rt.fetch();   // the server takes the bid...
    await rt.abort('internetdisconnected');   // ...and the answer never comes back
  });
  const lost = await M[0].evaluate(async (skip) => {
    const me = DP.AU.me().t, L = DP.AU.v.lots.find((x) => x.by !== me && x.id !== skip), was = L.n;   // not the lot with the max bids
    const r = await DP.AU.act({ type: 'bid', lot: L.id, amt: L.bid + 10 });
    await new Promise((ok) => setTimeout(ok, 800));
    const L2 = DP.AU.v.lots.find((x) => x.id === L.id);
    return { ok: r.ok, err: r.err, by: L2.by === me, bid: L2.bid - L.bid, n: L2.n - was };
  }, L2);
  await M[0].unroute('**/api/act');
  ok(lost.ok && lost.by && lost.bid === 10 && lost.n === 1 && dropped === 2, `a bid whose answer was lost is sent again by itself and counts once (${JSON.stringify(lost)}, ${dropped} sends)`);
  // ---- a burst: every manager fires 6 bids on random players as fast as they can
  const burst = await Promise.all(M.map((pg, i) => pg.evaluate(async (seed) => {
    let s = seed, res = { ok: 0, no: 0, errs: {} };
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let k = 0; k < 6; k++) {
      const lots = DP.AU.v.lots, L = lots[Math.floor(rnd() * lots.length)];
      const amt = L.bid + 10 * (1 + Math.floor(rnd() * 4));
      const r = await DP.AU.act({ type: 'bid', lot: L.id, amt: amt });
      if (r && r.ok) res.ok++; else { res.no++; res.errs[(r && r.err) || '?'] = 1; }
    }
    return res;
  }, 1000 + i)));
  const bOk = burst.reduce((a, x) => a + x.ok, 0), bNo = burst.reduce((a, x) => a + x.no, 0);
  ok(bOk > 20, `burst: ${bOk} bids accepted, ${bNo} refused (${[...new Set(burst.flatMap((x) => Object.keys(x.errs)))].join(' | ')})`);
  // ---- every browser converges on the server's state
  await sleep(2500);
  const server = await cm.evaluate(() => fetch(DP.AU.conn.url + '/api/state', { headers: { Authorization: 'Bearer ' + DP.AU.conn.token } }).then((x) => x.json()));
  const sv = server.view || server;
  const sig = (v) => JSON.stringify(v.lots.map((L) => [L.id, L.bid, L.by, L.ends]));
  const views = await Promise.all(M.map((pg) => pg.evaluate(() => ({ v: DP.AU.v.v, lots: DP.AU.v.lots.map((L) => [L.id, L.bid, L.by, L.ends]) }))));
  ok(views.every((x) => x.v === sv.v), `all 14 browsers are on the server's version ${sv.v} (${[...new Set(views.map((x) => x.v))].join(',')})`);
  ok(views.every((x) => JSON.stringify(x.lots) === sig(sv)), 'all 14 browsers show the same bids, leaders and clocks as the server');
  // the money adds up: each team's "leading" money = what it would pay for the lots it leads (the bid, less the
  // hometown discount on its own players)
  const money = await cm.evaluate((sv) => { const S = DP.AU.state(); return sv.teams.every((t) => t.lead === sv.lots.filter((L) => L.by === t.t).reduce((a, L) => a + window.DPA.payFor(S, t.t, L.pid, L.bid), 0) && t.leads === sv.lots.filter((L) => L.by === t.t).length); }, sv);
  ok(money, "every team's leading count and money match the lots it leads");
  // ---- the commissioner runs every clock down to 3 seconds; everything sells, everywhere
  const lotIds = sv.lots.map((L) => L.id);
  const clk = await cm.evaluate(async (ids) => { const out = []; for (const id of ids) out.push((await DP.AU.act({ type: 'cm.clock', lot: id, secs: 3 })).ok); return out; }, lotIds);
  ok(clk.every(Boolean), 'commissioner sets all 14 clocks to 3 seconds');
  await Promise.all(M.map((pg) => pg.waitForFunction(() => DP.AU.v.lots.length === 0 && DP.AU.v.done.length === 14, null, { timeout: 20000 })));
  ok(true, 'all 14 players sold, and every browser saw it');
  const s2 = await cm.evaluate(() => fetch(DP.AU.conn.url + '/api/state', { headers: { Authorization: 'Bearer ' + DP.AU.conn.token } }).then((x) => x.json()));
  const v2 = s2.view || s2;
  const spent = await Promise.all(M.map((pg) => pg.evaluate(() => DP.AU.v.teams.map((t) => [t.t, t.won, t.paid, t.money, t.spotsLeft]))));
  ok(spent.every((x) => JSON.stringify(x) === JSON.stringify(v2.teams.map((t) => [t.t, t.won, t.paid, t.money, t.spotsLeft]))), 'every browser agrees on what each team won, paid and has left');
  ok(v2.teams.every((t) => t.paid === v2.done.filter((d) => d.by === t.t && !d.ret && !d.void).reduce((a, d) => a + d.pay, 0)), 'each team paid exactly the sum of its sales');
  // results CSV has every sale
  const csv = await cm.evaluate(() => fetch(DP.AU.conn.url + '/api/results.csv', { headers: { Authorization: 'Bearer ' + DP.AU.conn.token } }).then((x) => x.text()));
  ok(csv.trim().split('\n').length === 15, `results CSV: header + 14 sales (${csv.trim().split('\n').length} lines)`);
  // ---- a manager reloads mid-auction and comes back signed in, on the same state
  await M[5].reload(); await M[5].waitForFunction(() => DP.AU.live === 'live', null, { timeout: 15000 });
  ok(await M[5].evaluate((v) => DP.AU.v.v === v, v2.v), 'a reload keeps the sign-in and the state');
  // ---- a live stream that dies without a word: a proxy or a phone network drops it and neither end is told, so the
  // browser still calls it open. One more device signs in through a relay that can go quiet on the live streams it
  // carries (the bytes stop, the connections stay up). The room must notice the missing heartbeats and open a new one
  const net = require('net'), RPORT = PORT + 1, conns = new Set();
  const relay = net.createServer((a) => {
    const b = net.connect(PORT, '127.0.0.1'), c = { stream: false, quiet: false };
    conns.add(c);
    a.on('data', (d) => { const s0 = d.toString('latin1', 0, 32); if (/^[A-Z]+ \//.test(s0)) c.stream = /^GET \/api\/events/.test(s0); b.write(d); });
    b.on('data', (d) => { if (!c.quiet) a.write(d); });
    const end = () => { conns.delete(c); a.destroy(); b.destroy(); };
    a.on('close', end); b.on('close', end); a.on('error', end); b.on('error', end);
  });
  await new Promise((r) => relay.listen(RPORT, '127.0.0.1', r));
  const far = await mk('relay', { width: 390, height: 844 });
  await far.goto('http://localhost:' + RPORT + '/#/auction-setup'); await far.waitForSelector('#aur-lt');
  await far.selectOption('#aur-lt', teams[0][0]); await far.fill('#aur-lp', pwOf(teams[0][1]));
  await far.click('#aur-lf2 button');
  await far.waitForFunction(() => DP.AU.live === 'live' && DP.AU.es && DP.AU.es.readyState === 1, null, { timeout: 30000 });
  // the stream's first message says the server sends heartbeats, so a stream that goes quiet before the first one (10 s)
  // counts as dead too: the relay goes quiet straight away
  ok(await far.evaluate(() => !!DP.AU.es._hb), 'the stream says from its first message that the server sends a heartbeat');
  const firstEs = await far.evaluate(() => { window.__firstEs = DP.AU.es; return true; });
  conns.forEach((c) => { if (c.stream) c.quiet = true; });
  const tQ = Date.now();
  const vQ = (await cm.evaluate(() => DP.AU.act({ type: 'chat', text: 'Anyone there?' })), await cm.evaluate(() => DP.AU.v.v));
  await sleep(1500);
  ok(firstEs && await far.evaluate((v) => DP.AU.v.v < v && DP.AU.es === window.__firstEs && DP.AU.es.readyState === 1, vQ), 'the quiet stream still looks open and has missed the new message (as a dropped connection would)');
  const back2 = await far.waitForFunction((v) => DP.AU.v.v >= v && DP.AU.es && DP.AU.es !== window.__firstEs && DP.AU.es.readyState === 1 && DP.AU.live === 'live', vQ, { timeout: 50000 }).then(() => true, () => false);
  ok(back2, `the room notices the silence and opens a new stream by itself, with the message (${((Date.now() - tQ) / 1000).toFixed(1)} s)`);
  await far.context().close(); relay.close();
  // ---- server restart: state comes back from disk, browsers reconnect by themselves
  srv.kill(); await sleep(800);
  const srv2 = spawn('node', [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '250'], { stdio: ['ignore', 'pipe', 'pipe'] });
  srv2.stdout.on('data', () => {}); srv2.stderr.on('data', () => {});
  await Promise.all(M.map((pg) => pg.waitForFunction(() => DP.AU.live === 'live', null, { timeout: 40000 })));
  const back = await Promise.all(M.map((pg) => pg.evaluate(() => DP.AU.v.done.length)));
  ok(back.every((x) => x === 14), 'after a server restart all 14 browsers reconnect on their own with every sale intact');
  console.log('console/page errors:', errs.length ? errs.slice(0, 20).join('\n') : 'none');
  ok(errs.length === 0, 'no console or page errors in 15 browsers');
  console.log(`${n - fails}/${n} checks passed`);
  await browser.close();
  await new Promise((r) => { srv2.once('exit', r); srv2.kill(); });
  try { fs.rmSync(DIR, { recursive: true, force: true }); } catch (e) { /* a temp folder; the OS clears it */ }
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
