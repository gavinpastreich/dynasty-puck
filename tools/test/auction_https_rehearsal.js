/* A dress rehearsal of auction day, run the way the league would: the site on one HTTPS address, the auction server
   on another behind Caddy (tools/auction-server/deploy: the real compose file and Caddyfile), 14 managers and the
   commissioner in real browsers (half on phone screens).
     node tools/test/auction_https_rehearsal.js        (needs Docker, Playwright, the dynasty-puck-auction image,
                                                       caddy:2.11-alpine; HTTPS_PORT=8944 by default)
   The commissioner sets the auction up from the site with bid rules ($0.1M units, $0.5M steps from $5M, a $30M top
   bid), the cap on with later seasons blocked, and the rules locked. Then: everyone signs in from the commissioner's
   link, 14 nominations at once, a 13-way race, 14 private maxes, refused moves (off-unit, past the top bid, over a
   capped-out team's money, a small step above $5M), a burst of real bids, a server restart in the middle (every
   browser reconnects by itself), every clock run down, a second round cut by an outage (the auction comes back
   paused), Results and its exports, and a restore drill with `--verify` and `--restore latest` through compose.
   Screenshots go to a temp folder (printed at the end). */
'use strict';
const onAsk = require('./ask_kit');
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const https = require('https');
const fs = require('fs'), os = require('os'), path = require('path');

const ROOT = path.resolve(__dirname, '..', '..'), DEPLOY = path.join(ROOT, 'tools', 'auction-server', 'deploy');
const P = +(process.env.HTTPS_PORT || 8944);
const SITE = 'https://site.localhost:' + P, SRV = 'https://auction.localhost:' + P;
const PROJ = 'dpauc-rehearsal-' + process.pid, TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-rehearsal-'));
const SHOTS = process.env.SHOTS_DIR || path.join(TMP, 'shots'); fs.mkdirSync(SHOTS, { recursive: true });
// the real Caddyfile, plus a block that serves the site (on the real thing: GitHub Pages)
fs.writeFileSync(path.join(TMP, 'Caddyfile'), 'import /etc/caddy/Caddyfile.auction\n\nsite.localhost {\n\troot * /srv/site\n\tfile_server\n}\n');
fs.writeFileSync(path.join(TMP, 'override.yml'), [
  'services:',
  '  auction:',
  '    image: ' + (process.env.AUCTION_IMAGE || 'dynasty-puck-auction'),
  '    pull_policy: never',
  '  caddy:',
  '    pull_policy: never',
  '    ports: !override',
  '      - "127.0.0.1:' + P + ':443"',
  '    volumes: !override',
  '      - ' + path.join(DEPLOY, 'Caddyfile') + ':/etc/caddy/Caddyfile.auction:ro',
  '      - ' + path.join(TMP, 'Caddyfile') + ':/etc/caddy/Caddyfile:ro',
  '      - ' + ROOT + ':/srv/site:ro',
  '      - caddy_data:/data',
  '      - caddy_config:/config',
  ''].join('\n'));
const ENV = Object.assign({}, process.env, { AUCTION_DOMAIN: 'auction.localhost', AUCTION_ORIGIN: SITE, AUCTION_DOWN_PAUSE_SECS: '5' });
const dc = (...a) => execFileSync('docker', ['compose', '-p', PROJ, '-f', path.join(DEPLOY, 'docker-compose.yml'), '-f', path.join(TMP, 'override.yml'), ...a], { encoding: 'utf8', env: ENV, stdio: ['ignore', 'pipe', 'pipe'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// open a page and wait for `sel`, reloading once if it never gets there: on GitHub's runners Docker's network changes
// can drop one of the page's script requests (net::ERR_NETWORK_CHANGED), and a person would reload. Counted and printed,
// with the requests that failed. The abandoned load's page errors don't count (once one script is lost, every script
// after it fails on load); the reload's do, so a real error still fails the check.
let reloads = 0;
const errs = [], lost = [], dropped = [];
const load = async (pg, url, sel) => {
  const e0 = errs.length, l0 = lost.length;
  await pg.goto(url);
  try { await pg.waitForSelector(sel, { timeout: 20000 }); } catch (e) {
    reloads++;
    if (lost.slice(l0).some((x) => x.startsWith(pg._name + ': '))) {
      for (let i = errs.length - 1; i >= e0; i--) if (errs[i].startsWith(pg._name + ': ') || errs[i].startsWith(pg._name + ' pageerror: ')) dropped.unshift(errs.splice(i, 1)[0]);
    }
    await pg.reload(); await pg.waitForSelector(sel, { timeout: 30000 });
  }
};
let n = 0, fails = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const fm = (x) => '$' + (x / 100).toFixed(2) + 'M';
// calls from the test itself: *.localhost is the machine, and only Caddy's own authority is trusted
let CA = null;
const lookup = (h, o, cb) => { if (typeof o === 'function') cb = o; if (o && o.all) cb(null, [{ address: '127.0.0.1', family: 4 }]); else cb(null, '127.0.0.1', 4); };
const call = (u, tok, method) => new Promise((resolve, reject) => {
  const x = new URL(u), h = tok ? { Authorization: 'Bearer ' + tok } : {};
  const q = https.request({ host: x.hostname, port: x.port, path: x.pathname + x.search, method: method || 'GET', headers: h, ca: CA, servername: x.hostname, lookup, agent: false, timeout: 15000 }, (res) => {
    let b = ''; res.setEncoding('utf8'); res.on('data', (d) => { b += d; });
    res.on('end', () => { let j = null; try { j = JSON.parse(b); } catch (e) { /* text */ } resolve({ status: res.statusCode, text: b, json: j }); });
  });
  q.on('error', reject); q.on('timeout', () => q.destroy(new Error('timeout'))); q.end();
});

(async () => {
  let browser;
  const PAGES = [];
  // while the server is down on purpose, Caddy answers 502 with no CORS headers, which the browser reports as a CORS
  // error on the room's retries: expected then, and only then
  let down = false;
  const downOk = (t) => down && /blocked by CORS policy|Failed to fetch/.test(t);
  try {
    dc('up', '-d', 'auction', 'caddy');
    for (let i = 0; i < 60 && !CA; i++) { try { CA = dc('exec', '-T', 'caddy', 'cat', '/data/caddy/pki/authorities/local/root.crt'); } catch (e) { await sleep(500); } }
    let st = null;
    for (let i = 0; i < 100 && !st; i++) { try { const r = await call(SRV + '/api/status'); if (r.status === 200) st = r.json; } catch (e) { /* not yet */ } if (!st) await sleep(400); }
    ok(st && st.status === 'none', 'the server answers over HTTPS behind Caddy');
    const key = (/SETUP KEY: (\S+)/.exec(dc('logs', 'auction')) || [])[1];
    ok(!!key, 'setup key from `docker compose logs auction`');
    browser = await chromium.launch();
    const mk = async (name, vp) => {
      const ctx = await browser.newContext({ viewport: vp || { width: 1280, height: 900 }, ignoreHTTPSErrors: true, acceptDownloads: true });
      const pg = await ctx.newPage();
      // Docker adding or removing its network can cut a page load short (ERR_NETWORK_CHANGED, the test machine's doing): load it again
      const go0 = pg.goto.bind(pg);
      pg.goto = async (u, o) => { for (let k = 0; ; k++) { try { return await go0(u, o); } catch (e) { if (k > 2 || !/ERR_NETWORK_CHANGED/.test(e.message)) throw e; await new Promise((r) => setTimeout(r, 1000)); } } };
      // 409 = a rule said no (the test makes some on purpose); outside images and the restart's dropped streams are not errors
      // (the service worker won't install from a test certificate authority; on the real site it is Let's Encrypt)
      pg.on('console', (m) => { if (m.type() === 'error' && !downOk(m.text()) && !/status of 409|Failed to load resource|assets\.nhle|ERR_CONNECTION|net::ERR|SSL certificate error occurred when fetching the script/.test(m.text())) errs.push(name + ': ' + m.text()); });
      pg.on('pageerror', (e) => errs.push(name + ' pageerror: ' + e.message));
      pg.on('requestfailed', (q) => { if (/\.js(\?|$)/.test(q.url())) lost.push(name + ': ' + q.url().replace(SITE, '') + ' ' + ((q.failure() || {}).errorText || '')); });
      pg.on('response', (r) => { if (r.status() >= 400 && /\.js(\?|$)/.test(r.url())) lost.push(name + ': ' + r.url().replace(SITE, '') + ' HTTP ' + r.status()); });
      pg._name = name;
      PAGES.push([name, pg]);
      // requests still open, for the failure dump (a page stuck on "Loading" names the file it waits for)
      const open = new Map(); pg._open = open;
      pg.on('request', (q) => open.set(q, Date.now()));
      pg.on('requestfinished', (q) => open.delete(q));
      pg.on('requestfailed', (q) => open.delete(q));
      onAsk(pg, (d) => d.accept(d.type() === 'prompt' ? (d.defaultValue() || 'x') : undefined));
      return pg;
    };
    // ---------------------------------------------------------------- setup from the site, rules first
    const cm = await mk('commish');
    await load(cm, SITE + '/#/auction-setup?setup=1', '#aur-sf');
    await cm.fill('#aur-surl', SRV);
    await cm.click('#aur-srules > summary');
    await cm.fill('#aur-sf [name=unit]', '0.1');
    await cm.fill('#aur-sf [name=maxBid]', '30');
    await cm.click('#aur-sf [data-rows=tiers]');
    const tr = '#aur-sf [data-rowsof=tiers] tbody tr:last-child input';
    await cm.locator(tr).nth(0).fill('5');
    await cm.locator(tr).nth(1).fill('0.5');
    await cm.selectOption('#aur-sf [name=futureCap]', 'block');
    await cm.check('#aur-sf [name=lockRules]');
    await cm.check('#aur-sall');
    await cm.fill('#aur-skey', key);
    await cm.fill('#aur-scp', 'commish-pass-1');
    // what the setup call did, printed only if the passwords never show (a refusal toast, a failed request)
    const net = [];
    cm.on('requestfailed', (q) => net.push('failed ' + q.method() + ' ' + q.url() + ': ' + ((q.failure() || {}).errorText || '?')));
    cm.on('response', (s) => { if (/\/api\//.test(s.url())) net.push(s.status() + ' ' + s.request().method() + ' ' + s.url()); });
    await cm.evaluate(() => { const t = document.querySelector('#toast'); window.__toasts = []; if (t) new MutationObserver(() => { if (t.textContent) window.__toasts.push(t.textContent); }).observe(t, { childList: true, characterData: true, subtree: true }); });
    await cm.click('#aur-sf button.btn.primary');
    try { await cm.waitForSelector('.aur-pw', { timeout: 60000 }); } catch (e) {
      console.log('  setup toasts:', JSON.stringify(await cm.evaluate(() => window.__toasts).catch(() => null)));
      console.log('  setup network:', JSON.stringify(net));
      throw e;
    }
    const pws = await cm.$$eval('#modal-body tr, .modal-body tr', (rs) => rs.filter((r) => r.cells.length > 1).map((r) => [r.cells[0].textContent.trim(), r.cells[1].textContent.trim()]));
    ok(pws.length >= 14, `set up over HTTPS from the site: ${pws.length} passwords handed out`);
    await cm.screenshot({ path: path.join(SHOTS, '01-passwords.png') });
    await cm.click('text=Done');
    const set = await cm.evaluate(() => DP.AU.state().settings);
    ok(set.unit === 10 && set.maxBid === 3000 && JSON.stringify(set.stepTiers) === '[[500,50]]' && set.futureCap === 'block' && set.lockRules && set.caps.length >= 2,
      `the server has the rules (units $0.1M, steps $0.5M from $5M, top $30M, caps ${set.caps.map(fm).join('/')}, later seasons blocked, locked)`);
    await cm.goto(SITE + '/#/auction-admin');
    await cm.waitForSelector('[data-cm="start"]');
    let r = await cm.evaluate(() => DP.AU.act({ type: 'cm.settings', patch: { sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' }, openSecs: 3600, extSecs: 60, nomPerTeam: 2 } }));
    ok(r && r.ok, 'clocks and the overnight pause set before the start');
    await cm.click('[data-cm="start"]');
    await cm.waitForSelector('[data-cm="pause"]');
    const teams = await cm.evaluate(() => DP.AU.v.teams.map((x) => [x.t, x.name]));
    ok(teams.length === 14, '14 teams, the auction is open');
    const link = SITE + '/#/auction-setup?server=' + encodeURIComponent(SRV);
    // ---------------------------------------------------------------- 14 managers from the commissioner's link
    const pwOf = (name) => (pws.find((x) => x[0] === name) || [])[1];
    const t0 = Date.now();
    const mgr = async (i) => {
      const pg = await mk(teams[i][0], i % 2 ? { width: 390, height: 844 } : null);
      await load(pg, link, '#aur-lt');
      await pg.selectOption('#aur-lt', teams[i][0]);
      await pg.fill('#aur-lp', pwOf(teams[i][1]));
      await pg.click('#aur-lf2 button');
      await pg.waitForSelector('.aur-me', { timeout: 30000 });
      await pg.waitForFunction(() => DP.AU.live === 'live', null, { timeout: 30000 });
      return pg;
    };
    const M = [];
    for (let i = 0; i < 14; i += 7) M.push(...await Promise.all(teams.slice(i, i + 7).map((x, j) => mgr(i + j))));
    ok(M.length === 14, `14 managers signed in from the link and live (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    // ---------------------------------------------------------------- round 1: 14 nominations at once
    const pool = await M[0].evaluate((V) => Object.values(DP.AU.pool).filter((p) => !p.out).sort((a, b) => (V[b.id] || 0) - (V[a.id] || 0)).slice(0, 60).map((p) => p.id), require('./auction_bots').prices());
    const nomRes = await Promise.all(M.map((pg, i) => pg.evaluate((pid) => DP.AU.act({ type: 'nominate', pid: pid, amt: 100 }), pool[i])));
    ok(nomRes.every((x) => x && x.ok), '14 nominations at once, all accepted' + (nomRes.some((x) => !x.ok) ? ': ' + nomRes.filter((x) => !x.ok).map((x) => x.err).join('; ') : ''));
    const tSeen = Date.now();
    await Promise.all(M.map((pg) => pg.waitForFunction(() => DP.AU.v.lots.length === 14, null, { timeout: 15000 })));
    ok(true, `every browser shows all 14 within ${((Date.now() - tSeen) / 1000).toFixed(1)} s`);
    // ---------------------------------------------------------------- refused moves, with the reason
    const L = await cm.evaluate(() => DP.AU.v.lots.map((x) => ({ id: x.id, pid: x.pid, nomBy: x.nomBy })));
    // a lot the bidding team didn't nominate (a nominator already leads its own lot, so its bids are refused for that)
    const notBy = (i) => L.find((x) => x.nomBy !== teams[i][0]), A = notBy(3), B = notBy(12);
    const offUnit = await M[3].evaluate((lot) => DP.AU.act({ type: 'bid', lot: lot, amt: 115 }), A.id);
    ok(!offUnit.ok && /0\.1|step|whole/i.test(offUnit.err), 'a $1.15M bid (off the $0.1M unit) is refused: ' + offUnit.err);
    const tooHigh = await M[3].evaluate((lot) => DP.AU.act({ type: 'bid', lot: lot, amt: 3100 }), A.id);
    ok(!tooHigh.ok && /\$30\.0M|most/.test(tooHigh.err), 'a $31M bid is refused (past the top bid, or past what the team can bid): ' + tooHigh.err);
    const maxTop = await M[3].evaluate((pid) => DP.AU.act({ type: 'max', pid: pid, amt: 3500 }), A.pid);
    ok(!maxTop.ok && /30/.test(maxTop.err), 'a $35M max is refused too: ' + maxTop.err);
    // a capped-out team: the commissioner's cap sheet leaves team 13 with $2M of room
    const capT = teams[12][0];
    const capOut = await cm.evaluate((t) => { const T = DP.AU.state().teams.find((x) => x.t === t), S = DP.AU.state(); const room = window.DPA.room(S, t); const com0 = S.settings.caps[0] + ((T.cap && T.cap.adj && T.cap.adj[0]) || 0) - 200 - room.paid - room.lead; return DP.AU.act({ type: 'cm.team', team: t, cap: { com: [com0].concat(((T.cap && T.cap.com) || []).slice(1)) }, force: true }); }, capT);
    ok(capOut && capOut.ok, 'the commissioner trims ' + capT + "'s cap sheet to $2M of room (rules locked: \"anyway\")" + (capOut.ok ? '' : ': ' + capOut.err));
    await M[12].waitForFunction(() => { const S = DP.AU.state(), me = DP.AU.v.me.t; return window.DPA.room(S, me).money <= 200; }, null, { timeout: 10000 }).catch(() => {});
    const money12 = await M[12].evaluate(() => window.DPA.room(DP.AU.state(), DP.AU.v.me.t).money);
    const overAmt = await cm.evaluate(([lot, m]) => { const x = DP.AU.v.lots.find((y) => y.id === lot); return Math.min(3000, Math.max(window.DPA.nextBid(DP.AU.state(), x), Math.ceil((m + 100) / 10) * 10)); }, [B.id, money12]);
    const over = await M[12].evaluate(([lot, amt]) => DP.AU.act({ type: 'bid', lot: lot, amt: amt }), [B.id, overAmt]);
    ok(!over.ok && /money|afford|cap|budget|room|spend|over what this team can bid/i.test(over.err), `${capT} (${fm(money12)} to spend) can't bid ${fm(overAmt)}: ${over.err}`);
    // ---------------------------------------------------------------- a 13-way race on lot 1
    await Promise.all(M.map((pg) => pg.goto(SITE + '/#/auction-room')));
    await Promise.all(M.map((pg) => pg.waitForFunction(() => DP.AU.live === 'live' && document.querySelector('.aur-lots'), null, { timeout: 20000 })));
    // the tap guard holds back a quick bid within 1.5 s of a lot appearing or moving: let the room settle first, as a person would
    await Promise.all(M.map((pg) => pg.waitForFunction(() => Object.values(DP.AU.lotMoved || {}).every((t) => Date.now() - t > 1600), null, { timeout: 15000 })));
    const L1 = L.find((x) => x.nomBy === teams[0][0]).id;
    const race = await Promise.all(M.slice(1).map((pg) => pg.evaluate((lot) => { const b = document.querySelector('[data-quick="' + lot + '"]'); if (!b) return 'no button'; b.click(); return 'clicked'; }, L1)));
    ok(race.filter((x) => x === 'clicked').length >= 12, `13 managers press Bid on the same player together (${race.filter((x) => x === 'clicked').length} buttons)`);
    await sleep(2500);
    const lot1 = await cm.evaluate((lot) => { const x = DP.AU.v.lots.find((y) => y.id === lot); return { bid: x.bid, by: x.by, n: DP.AU.log.filter((e) => e.k === 'bid' && e.l === lot).length }; }, L1);
    ok(lot1.bid === 110 && lot1.n === 1, `the race: one $1.1M bid stood (${fm(lot1.bid)} by ${lot1.by}, ${lot1.n} logged)`);
    await M[1].screenshot({ path: path.join(SHOTS, '02-room-phone.png') });
    await M[0].screenshot({ path: path.join(SHOTS, '03-room-desktop.png') });
    // ---------------------------------------------------------------- 14 private maxes on lot 2 (whole $0.1M amounts)
    const L2 = L.find((x) => x.nomBy === teams[1][0]);
    const maxes = M.map((_, i) => 200 + i * 40);
    const maxRes = await Promise.all(M.map((pg, i) => pg.evaluate(([pid, amt]) => DP.AU.act({ type: 'max', pid: pid, amt: amt }), [L2.pid, maxes[i]])));
    const okIdx = maxRes.map((x, i) => (x && x.ok ? i : -1)).filter((i) => i >= 0 && i !== 12);
    await sleep(2000);
    const lot2 = await cm.evaluate((lot) => { const x = DP.AU.v.lots.find((y) => y.id === lot); return { bid: x.bid, by: x.by }; }, L2.id);
    const topI = okIdx[okIdx.length - 1], secI = okIdx[okIdx.length - 2], want2 = Math.min(maxes[topI], maxes[secI] + (maxes[secI] >= 500 ? 50 : 10));
    ok(lot2.by === teams[topI][0] && lot2.bid === want2, `the top max (${fm(maxes[topI])}) leads at one step over the next (${fm(maxes[secI])}): ${fm(lot2.bid)} by ${lot2.by}, expected ${fm(want2)}`);
    // ---------------------------------------------------------------- above $5M the step is $0.5M
    const L3 = L.find((x) => x.nomBy === teams[2][0]);
    r = await M[5].evaluate((lot) => DP.AU.act({ type: 'bid', lot: lot, amt: 500 }), L3.id);
    ok(r.ok, 'a $5.0M bid');
    const small = await M[6].evaluate((lot) => DP.AU.act({ type: 'bid', lot: lot, amt: 520 }), L3.id);
    ok(!small.ok && /5\.5|0\.5/.test(small.err), 'then $5.2M is refused (the step is $0.5M from $5M): ' + small.err);
    r = await M[6].evaluate((lot) => DP.AU.act({ type: 'bid', lot: lot, amt: 550 }), L3.id);
    ok(r.ok, 'and $5.5M stands');
    // ---------------------------------------------------------------- a burst of real bids (each the lot's next bid)
    const burst = await Promise.all(M.map((pg, i) => pg.evaluate(async (seed) => {
      let s = seed; const res = { ok: 0, no: 0, errs: {} };
      const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      for (let k = 0; k < 6; k++) {
        const S = DP.AU.state(), lots = DP.AU.v.lots, x = lots[Math.floor(rnd() * lots.length)];
        const amt = window.DPA.nextBid(S, x) + 10 * Math.floor(rnd() * 3);
        const q = await DP.AU.act({ type: 'bid', lot: x.id, amt: amt });
        if (q && q.ok) res.ok++; else { res.no++; res.errs[(q && q.err) || '?'] = 1; }
      }
      return res;
    }, 7000 + i)));
    const bOk = burst.reduce((a, x) => a + x.ok, 0), bNo = burst.reduce((a, x) => a + x.no, 0);
    ok(bOk > 20, `burst: ${bOk} bids stood, ${bNo} refused (${[...new Set(burst.flatMap((x) => Object.keys(x.errs)))].slice(0, 4).join(' | ').slice(0, 300)})`);
    // ---------------------------------------------------------------- the server restarts in the middle
    const vBefore = await cm.evaluate(() => DP.AU.v.v);
    down = true; const tR = Date.now(); dc('restart', 'auction');
    await Promise.all([cm, ...M].map((pg) => pg.waitForFunction((v) => DP.AU.live === 'live' && DP.AU.v && DP.AU.v.v >= v, vBefore, { timeout: 60000 })));
    down = false;
    ok(true, `server restarted mid-auction: all 15 browsers back on their own in ${((Date.now() - tR) / 1000).toFixed(1)} s`);
    const afterR = await cm.evaluate(() => ({ paused: DP.AU.v.paused, lots: DP.AU.v.lots.length }));
    ok(!afterR.paused && afterR.lots === 14, 'nothing lost, and a quick restart doesn\'t pause the auction');
    const lotX = await cm.evaluate(() => DP.AU.v.lots[3]);
    r = await M[9].evaluate(([lot, amt]) => DP.AU.act({ type: 'bid', lot: lot, amt: amt }), [lotX.id, await cm.evaluate((x) => window.DPA.nextBid(DP.AU.state(), x), lotX)]);
    ok(r.ok || /money|afford|cap|spots|lead|can bid/i.test(r.err), 'bidding goes on after the restart' + (r.ok ? '' : ' (' + r.err + ')'));
    // (a room that noticed the restart late is still on its way back: it has 15 seconds, and the line says how long the last one took)
    const tM = Date.now(); let sv, views, off = [];
    do {
      await sleep(500); sv = (await call(SRV + '/api/state', await cm.evaluate(() => DP.AU.conn.token))).json.view;
      views = await Promise.all(M.map((pg) => pg.evaluate(() => ({ v: DP.AU.v.v, live: DP.AU.live, lots: JSON.stringify(DP.AU.v.lots.map((x) => [x.id, x.bid, x.by, x.ends])) }))));
      off = views.map((x, i) => (x.v === sv.v && x.lots === JSON.stringify(sv.lots.map((y) => [y.id, y.bid, y.by, y.ends])) ? '' : `${i + 1}: version ${x.v}, ${x.live}`)).filter(Boolean);
    } while (off.length && Date.now() - tM < 15000);
    ok(!off.length, `all 14 browsers match the server (version ${sv.v}) after ${((Date.now() - tM) / 1000).toFixed(1)} s${off.length ? '; not: ' + off.join(', ') : ''}`);
    // ---------------------------------------------------------------- the clocks run down: everything sells
    const clk = await cm.evaluate(async (ids) => { const out = []; for (const id of ids) out.push((await DP.AU.act({ type: 'cm.clock', lot: id, secs: 3 })).ok); return out; }, sv.lots.map((x) => x.id));
    ok(clk.every(Boolean), 'the commissioner runs all 14 clocks down to 3 seconds');
    await Promise.all(M.map((pg) => pg.waitForFunction(() => DP.AU.v.lots.length === 0 && DP.AU.v.done.length === 14, null, { timeout: 30000 })));
    ok(true, 'all 14 sold, every browser saw it');
    const v2 = await cm.evaluate(() => DP.AU.v);
    ok(v2.teams.every((t) => t.paid === v2.done.filter((d) => d.by === t.t && !d.ret && !d.void).reduce((a, d) => a + d.pay, 0)), 'each team paid exactly its sales (after any hometown discount)');
    ok(v2.done.filter((d) => !d.ret && !d.void).every((d) => d.term >= 1 && d.term <= 6), 'every sale has a term from the bands');
    // ---------------------------------------------------------------- round 2, cut by an outage
    const pool2 = await M[0].evaluate((V) => { const S = DP.AU.state(); return Object.values(DP.AU.pool).filter((p) => !p.out && !S.done.some((d) => d.pid === p.id && !d.ret)).sort((a, b) => (V[b.id] || 0) - (V[a.id] || 0)).slice(0, 4).map((p) => p.id); }, require('./auction_bots').prices());
    for (let i = 0; i < 4; i++) { r = await M[i].evaluate((pid) => DP.AU.act({ type: 'nominate', pid: pid, amt: 100 }), pool2[i]); }
    await sleep(800);
    down = true; const tO = Date.now(); dc('stop', 'auction');
    await Promise.all(M.slice(0, 3).map((pg) => pg.waitForFunction(() => DP.AU.live !== 'live', null, { timeout: 30000 })));
    ok(true, `the server goes down: the rooms notice (${((Date.now() - tO) / 1000).toFixed(1)} s)`);
    await M[1].screenshot({ path: path.join(SHOTS, '04-server-down-phone.png') });
    await sleep(6500);   // longer than the test's 5-second outage limit (60 s on the real thing)
    dc('start', 'auction');
    await Promise.all([cm, ...M].map((pg) => pg.waitForFunction(() => DP.AU.live === 'live' && DP.AU.v.paused, null, { timeout: 60000 })));
    down = false;
    ok(true, `back after ${((Date.now() - tO) / 1000).toFixed(1)} s: every browser reconnects and sees the auction paused`);
    const why = await cm.evaluate(() => (DP.AU.v.paused && DP.AU.v.paused.why) || JSON.stringify(DP.AU.v.paused));
    ok(/down/i.test(String(why)), 'the pause says the server was down: ' + String(why).slice(0, 120));
    const said = await M[3].evaluate(() => { const c = document.querySelector('.callout.warn:not(.fxstale)'); return c ? c.textContent : ''; });
    ok(/^Paused automatically\./.test(said), 'the room says it paused automatically, not the commissioner: ' + said.slice(0, 40));
    ok(/down for \d+s \(.+ to .+, your time\)/.test(said), 'and when the server was down, in the viewer\'s own time: ' + said.slice(20, 140));
    await M[3].screenshot({ path: path.join(SHOTS, '05-paused-desktop.png') });
    const blocked = await M[5].evaluate(() => { const x = DP.AU.v.lots[0]; return x ? DP.AU.act({ type: 'bid', lot: x.id, amt: window.DPA.nextBid(DP.AU.state(), x) }) : { ok: false, err: 'no lot' }; });
    ok(!blocked.ok && /pause/i.test(blocked.err), 'no bids while paused: ' + blocked.err);
    await cm.goto(SITE + '/#/auction-admin'); await cm.waitForSelector('[data-cm="resume"]', { timeout: 20000 });
    await cm.click('[data-cm="resume"]');
    await Promise.all(M.map((pg) => pg.waitForFunction(() => !DP.AU.v.paused, null, { timeout: 15000 })));
    ok(true, 'the commissioner resumes; every room is open again');
    const ids2 = await cm.evaluate(() => DP.AU.v.lots.map((x) => x.id));
    await cm.evaluate(async (ids) => { for (const id of ids) await DP.AU.act({ type: 'cm.clock', lot: id, secs: 3 }); }, ids2);
    await Promise.all(M.map((pg) => pg.waitForFunction((k) => DP.AU.v.lots.length === 0 && DP.AU.v.done.length === k, 14 + ids2.length, { timeout: 30000 })));
    ok(ids2.length >= 3, `round 2 sells too (${ids2.length} more)`);
    // ---------------------------------------------------------------- results and exports
    await cm.goto(SITE + '/#/auction-results');
    await cm.waitForSelector('table.aur-res', { timeout: 20000 });
    const nSold = await cm.evaluate(() => DP.AU.v.done.filter((d) => !d.ret && !d.void).length);
    const rows = await cm.$$eval('table.aur-res tbody tr', (rs) => rs.length);
    ok(rows === nSold, `Results lists every sale (${rows} of ${nSold})`);
    await cm.screenshot({ path: path.join(SHOTS, '06-results-desktop.png'), fullPage: true });
    const tok = await cm.evaluate(() => DP.AU.conn.token);
    const csv = (await call(SRV + '/api/results.csv', tok)).text;
    ok(csv.trim().split('\n').length === nSold + 1, `results CSV over HTTPS: header + ${nSold} sales`);
    const head = await cm.evaluate(() => window.DPA.contractRows(DP.AU.state(), {})[0]);
    ok(['Player', 'Team', 'Position', 'GM', 'Salary', 'Contract', 'Contract Signed', 'Term Length'].every((h) => head.indexOf(h) >= 0), 'contract-sheet rows in the sheet\'s columns: ' + head.slice(0, 10).join(' | '));
    const dl = await Promise.all([cm.waitForEvent('download', { timeout: 15000 }), cm.click('[data-dl=sheet]')]);
    const sheetTxt = fs.readFileSync(await dl[0].path(), 'utf8');
    ok(sheetTxt.split('\n').filter(Boolean).length === nSold + 1, `the contract-sheet download has ${nSold} rows + the header`);
    const hist = (await call(SRV + '/api/history.csv', tok)).text;
    ok(hist.split('\n').length > nSold * 2, `the full history CSV (${hist.split('\n').length - 1} lines)`);
    const ph = await M[1].evaluate(() => { location.hash = '#/auction-results'; return true; });
    await M[1].waitForSelector('table.aur-res', { timeout: 20000 });
    const phoneFit = await M[1].evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
    ok(ph && phoneFit, 'Results fits a phone screen');
    await M[1].screenshot({ path: path.join(SHOTS, '07-results-phone.png'), fullPage: true });
    // ---------------------------------------------------------------- restore drill through compose
    const vDone = await cm.evaluate(() => DP.AU.v.v);
    await cm.evaluate(() => DP.AU.act({ type: 'chat', text: 'Restore drill next' }));
    // the runbook: back up now first (timed backups are every 10 minutes)
    const bk = await cm.evaluate(() => fetch(DP.AU.conn.url + '/api/backup-now', { method: 'POST', headers: { Authorization: 'Bearer ' + DP.AU.conn.token } }).then((x) => x.json()));
    ok(bk.ok, 'back up now: ' + bk.file);
    down = true; dc('stop', 'auction');
    const ver = dc('run', '--rm', '--no-deps', 'auction', '--verify');
    ok(/✅ replaying \d+ records rebuilds state\.json exactly/.test(ver), 'docker compose run --rm auction --verify: ' + ver.trim().split('\n').pop());
    const rs = dc('run', '--rm', '--no-deps', 'auction', '--restore', 'latest');
    ok(/✅ Restored/.test(rs), 'docker compose run --rm auction --restore latest: ' + rs.trim().split('\n').pop().slice(0, 110));
    dc('start', 'auction');
    // the restored auction in every room, and its live stream open again (a room that sees the restore reloads and then
    // reopens its stream: it says "live" through the moment between, so the stream itself is what's waited for). The
    // version to wait for is the restored one: the chat above already put every room past vDone, so "> vDone" let a room
    // still on its pre-restore copy through (the likely way CI saw 14 streams for 15 rooms)
    let vR = 0;
    for (let i = 0; i < 100 && !vR; i++) { try { const r = await call(SRV + '/api/status'); if (r.status === 200 && r.json.v) vR = r.json.v; } catch (e) { /* starting */ } if (!vR) await sleep(300); }
    ok(vR > vDone, `the server is back with the restored auction (version ${vR})`);
    await Promise.all([cm, ...M].map((pg) => pg.waitForFunction((v) => DP.AU.live === 'live' && DP.AU.v.v >= v && DP.AU.es && DP.AU.es.readyState === 1, vR, { timeout: 60000 })));
    down = false;
    const afterRs = await cm.evaluate(() => ({ done: DP.AU.v.done.length, last: (DP.AU.log[DP.AU.log.length - 1] || {}).x || '' }));
    ok(afterRs.done === nSold && /Restored from a backup/.test(afterRs.last), `after the restore every browser reloads it: ${afterRs.done} sales, "${afterRs.last.slice(0, 60)}"`);
    const v3 = (await call(SRV + '/api/status')).json;
    ok(v3.status === 'live' && v3.v > 0, 'status after the drill: ' + JSON.stringify({ status: v3.status, paused: v3.paused, sold: v3.sold, streams: v3.streams }));
    // one stream per browser, as the server counts them, twice in a row. Docker starting a container adds a network card to
    // this machine, and Chromium then drops every HTTP/2 connection it has (net::ERR_NETWORK_CHANGED, on all 15 at once): a
    // look at that moment found 0 (GitHub, December 23) or 14. The rooms reopen their streams by themselves, so this waits
    let n15 = 0, nS = v3.streams; for (const t = Date.now(); n15 < 2 && Date.now() - t < 60000;) { try { nS = (await call(SRV + '/api/status')).json.streams; } catch (e) { nS = -1; } n15 = nS === 15 ? n15 + 1 : 0; if (n15 < 2) await sleep(1500); }
    ok(n15 === 2, `${nS} live streams open (one per browser)`);
    if (n15 < 2) {
      // which rooms the server has no stream for, and what each room thinks it has
      const tok = await cm.evaluate(() => DP.AU.conn.token);
      const dv = (await call(SRV + '/api/devices', tok)).json || {};
      console.log('  devices with no live stream: ' + JSON.stringify((dv.devices || []).filter((d) => !d.live).map((d) => d.c ? 'commissioner' : d.t)));
      for (const pg of [cm, ...M]) console.log('  ' + pg._name + ': ' + JSON.stringify(await pg.evaluate(() => ({ live: DP.AU.live, v: DP.AU.v && DP.AU.v.v, seq: DP.AU.seq, es: DP.AU.es ? DP.AU.es.readyState : null, hb: DP.AU.es ? DP.AU.es._hb : null, quiet: DP.AU.es ? Date.now() - DP.AU.es._last : null }))));
      try { console.log('  server log tail:\n' + dc('logs', '--tail', '20', 'auction').split('\n').map((l) => '    ' + l).join('\n')); } catch (e2) { /* down */ }
    }
  } catch (e) {
    fails++; console.log('FAIL', e.stack || e.message);
    // what each page showed when it stopped (the commissioner's first, then up to three managers)
    for (const [name, pg] of PAGES.slice(0, 4)) {
      try {
        await pg.screenshot({ path: path.join(SHOTS, 'fail-' + name + '.png'), fullPage: true });
        const said = await pg.evaluate(() => { const m = document.querySelector('main') || document.body; return location.hash + ' | ' + m.innerText.replace(/\s+/g, ' ').slice(0, 600); });
        console.log('  ' + name + ' showed: ' + said);
        const st = await pg.evaluate(() => document.readyState + ', ' + performance.getEntriesByType('resource').sort((x, y) => y.duration - x.duration).slice(0, 5).map((r) => r.name.replace(/^.*\/\/[^/]+/, '') + ' ' + Math.round(r.duration) + 'ms').join(', '));
        console.log('  ' + name + ' document ' + st);
        console.log('  ' + name + ' still loading: ' + ([...pg._open].map(([q, t]) => q.url().replace(/^.*\/\/[^/]+/, '') + ' (' + Math.round((Date.now() - t) / 1000) + 's)').join(', ') || 'nothing'));
      } catch (e2) { console.log('  ' + name + ': ' + e2.message.slice(0, 120)); }
    }
    try { console.log('  server log tail:\n' + dc('logs', '--tail', '30', 'auction').split('\n').map((l) => '    ' + l).join('\n')); } catch (e2) { /* down */ }
  } finally {
    console.log('console/page errors:', errs.length ? errs.slice(0, 15).join('\n') : 'none');
    if (reloads) console.log('pages reloaded after a lost request:', reloads, '| scripts that failed to load:', lost.slice(0, 5).join(', ') || 'none', dropped.length ? '| page errors of the abandoned load, not counted: ' + dropped.length + ' (' + dropped[0] + ')' : '');
    ok(errs.length === 0, 'no console or page errors in 15 browsers');
    try { if (browser) await browser.close(); } catch (e) { /* closed */ }
    try { dc('down', '-v', '--remove-orphans'); } catch (e) { console.log('cleanup:', e.message); }
    console.log('screenshots: ' + SHOTS);
    console.log(`${n - fails}/${n} rehearsal checks passed`);
    process.exit(fails ? 1 : 0);
  }
})();
