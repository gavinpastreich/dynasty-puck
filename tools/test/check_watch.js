// The watch list in a shared league (staging app prototype): a manager's stars are kept for the team on the league
// server, so the team's other devices have them and its alerts can say when a watched player is dropped. Starts the
// league server on a spare port with a throwaway folder: the commissioner sets the league up, SPG stars a player in
// the practice app and then joins (the star joins the team's list), a second SPG device gets it, unstarring on one
// device reaches the other, and when another team drops a watched player SPG's bell (and phone) says so and opens the
// Players page on the watch list. Another team never sees SPG's list.
//   node tools/test/check_watch.js        (needs Playwright; PW_PATH=... to point at another install)
const path = require('path'), fs = require('fs'), os = require('os'), { spawn } = require('child_process');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const ROOT = process.env.DP_ROOT || path.join(__dirname, '..', '..');
const PORT = +(process.env.PORT_WATCH || 8851), B = 'http://localhost:' + PORT;
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-watch-'));
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } else if (process.env.VERBOSE) console.log('ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let srv = null;
process.on('exit', () => { try { if (srv) srv.kill('SIGTERM'); } catch (e) { /* gone */ } });
const pushed = [], NTFY = require('http').createServer((rq, rs) => { let b = ''; rq.on('data', (d) => { b += d; }); rq.on('end', () => { try { pushed.push(JSON.parse(b)); } catch (e) { /* not JSON */ } rs.end('{}'); }); });
(async () => {
  await new Promise((r) => NTFY.listen(PORT + 3, r)); NTFY.unref();
  srv = spawn(process.execPath, [path.join(ROOT, 'tools', 'app-server', 'server.js'), '--port', String(PORT), '--dir', DIR, '--root', ROOT, '--ntfy', 'http://localhost:' + (PORT + 3), '--clock-due', '1500'], { stdio: ['ignore', 'pipe', 'inherit'] });
  let out = ''; srv.stdout.on('data', (d) => { out += d; });
  for (let i = 0; i < 60 && !/setup key: (\S+)/.test(out); i++) await sleep(100);
  const key = (out.match(/setup key: (\S+)/) || [])[1];
  if (!key) { console.log('FAIL the league server did not start'); srv.kill(); process.exit(1); }
  const browser = await chromium.launch();
  const errs = [];
  async function device(team, tag) {
    const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 } });
    await ctx.addInitScript((t) => { try { localStorage.setItem('dp_team', JSON.stringify(t)); localStorage.setItem('dps_team', JSON.stringify(t)); } catch (e) {} }, team);
    await ctx.route('https://www.fantrax.com/**', (r) => r.abort());
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errs.push(tag + ': ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|EventSource/.test(m.text())) errs.push(tag + ': ' + m.text()); });
    page.on('dialog', (d) => d.accept());
    await page.goto(B + '/index.html#/app-net'); await page.waitForFunction(() => window.DP && DP.FX && DP.pages && DP.pages['app-net'], null, { timeout: 30000 });
    await sleep(800);
    return page;
  }
  const live = async (page) => {
    for (let i = 0; i < 40; i++) { try { if (await page.evaluate(() => !!(window.DP && DP.FX && DP.FX.shared() && DP.FX.net.status === 'live'))) return true; } catch (e) { /* navigating */ } await sleep(500); }
    return false;
  };
  const until = (page, fn, arg, ms) => page.waitForFunction(fn, arg, { timeout: ms || 8000 }).then(() => true, () => false);
  const go = async (page, hash) => { await page.evaluate((h) => { if (location.hash === h) DP.render(); else location.hash = h; }, hash); await sleep(700); };
  const api = (route, tok) => fetch(B + '/api/' + route, { headers: tok ? { Authorization: 'Bearer ' + tok } : {} }).then((r) => r.json().then((b) => ({ s: r.status, b })));
  const tokOf = (page) => page.evaluate(() => (DP.U.store.get('fxnet', {}) || {}).token || null);

  // ---- the commissioner sets the league up
  const cm = await device('ROO', 'ROO');
  const teams = await cm.evaluate(() => DP.E.teams.slice());
  const T3 = teams.filter((t) => t !== 'ROO' && t !== 'SPG')[0];
  await cm.fill('#net-key', key); await cm.selectOption('#net-cm', 'ROO'); await cm.click('#net-setup button[type=submit]');
  ok(await until(cm, () => !!document.querySelector('#net-codes code')), 'setup: join codes shown');
  const codes = await cm.evaluate(() => { const o = {}; document.querySelectorAll('#net-codes tbody tr').forEach((tr) => { o[tr.cells[0].textContent.trim()] = tr.cells[1].textContent.trim(); }); return o; });
  const names = await cm.evaluate((ts) => { const o = {}; ts.forEach((t) => { o[t] = DP.U.teamName(t); }); return o; }, teams);
  // two of T3's skaters to watch (cheap ones, not in the minors)
  const [w1, w2] = await cm.evaluate((t) => DP.E.P.filter((p) => DP.FX.owner(p) === t && !p.G && DP.FX.slot(p) !== 'MIN').sort((a, b) => DP.FX.sal(a) - DP.FX.sal(b)).slice(0, 2).map((p) => ({ id: p.id, n: p.n })), T3);
  await cm.context().close();

  // ---- SPG joins on its phone and stars a player: it goes to the team's list on the server
  const join = async (page, team) => { await go(page, '#/app-net'); await page.fill('#net-code', codes[names[team]]); await page.click('#net-join button[type=submit]'); await page.waitForLoadState('load'); await sleep(1500); await page.waitForFunction(() => window.DP && DP.FX, null, { timeout: 30000 }); };
  const a1 = await device('SPG', 'SPG phone');
  await join(a1, 'SPG');
  ok(await live(a1), 'SPG\'s phone joined the shared league');
  const tokA = await tokOf(a1);
  ok(!!tokA, 'the phone has its device key');
  await a1.evaluate((id) => DP.FX.watchSet(id, true), w1.id);
  let srvList = null; for (let i = 0; i < 20; i++) { srvList = await api('watch', tokA); if (srvList.b.ids && srvList.b.ids.indexOf(w1.id) >= 0) break; await sleep(300); }
  ok(srvList.s === 200 && srvList.b.ids.join() === w1.id, 'the star goes to the team\'s list on the server (' + JSON.stringify(srvList.b) + ')');

  // ---- a second SPG device gets the list; a star there reaches the first
  const a2 = await device('SPG', 'SPG laptop');
  await join(a2, 'SPG');
  ok(await live(a2), 'SPG\'s laptop joined');
  ok(await until(a2, (id) => !!(DP.FX.st().watch || {})[id], w1.id, 6000), 'the laptop has the phone\'s star');
  await go(a2, '#/app-players?f=watch');
  ok(await a2.evaluate(() => { const s = document.querySelector('select[aria-label="Status"]'); return !!s && s.value === 'watch'; }), 'a link with ?f=watch opens Players on the watch list');
  ok(await a2.evaluate((n) => document.body.textContent.indexOf(n) >= 0, w1.n), 'the watched player is listed there');
  await a2.evaluate((id) => DP.FX.watchSet(id, true), w2.id);
  let l2 = null; for (let i = 0; i < 20; i++) { l2 = await api('watch', tokA); if (l2.b.ids.length === 2) break; await sleep(300); }
  ok(l2.b.ids.length === 2, 'a star on the laptop goes to the team\'s list at once (' + l2.b.ids.length + ')');
  await a1.reload(); await a1.waitForFunction(() => window.DP && DP.FX, null, { timeout: 30000 }); await live(a1);
  ok(await until(a1, (id) => !!(DP.FX.st().watch || {})[id], w2.id, 6000), 'the phone gets the laptop\'s star when it connects');
  // a star the server never got (made while the connection was down) joins the team's list at the next connection
  await a1.evaluate(() => { const s = DP.FX.st(); s.watch = Object.assign({}, s.watch); s.watch.offlineStar = 1; DP.FX.saveQuiet(); DP.U.store.set((DP.FX.netKey || 'fxnet') + '_wsync_SPG', false); });
  await a1.reload(); await a1.waitForFunction(() => window.DP && DP.FX, null, { timeout: 30000 }); await live(a1);
  let l3 = null; for (let i = 0; i < 20; i++) { l3 = await api('watch', tokA); if (l3.b.ids.indexOf('offlineStar') >= 0) break; await sleep(300); }
  ok(l3.b.ids.indexOf('offlineStar') >= 0 && l3.b.ids.indexOf(w1.id) >= 0, 'a star the server missed is merged in when the device connects again (' + l3.b.ids.join() + ')');
  await a1.evaluate(() => DP.FX.watchSet('offlineStar', false));
  // unstarring on the phone reaches the laptop the next time it connects
  await a1.evaluate((id) => DP.FX.watchSet(id, false), w2.id);
  await sleep(600);
  await a2.reload(); await a2.waitForFunction(() => window.DP && DP.FX, null, { timeout: 30000 }); await live(a2);
  ok(await until(a2, (id) => !(DP.FX.st().watch || {})[id], w2.id, 6000), 'an unstar on the phone reaches the laptop (not added back)');

  // ---- another team never sees it; when it drops the watched player SPG hears about it
  const t3 = await device(T3, T3);
  await join(t3, T3);
  ok(await live(t3), T3 + ' joined');
  const tok3 = await tokOf(t3);
  ok((await api('watch', tok3)).b.ids.length === 0, T3 + ' gets its own (empty) watch list, not SPG\'s');
  ok(!(await t3.evaluate((id) => !!(DP.FX.st().watch || {})[id], w1.id)), T3 + '\'s app doesn\'t have SPG\'s stars');
  // SPG turns its phone alerts on (ntfy), then T3 drops the watched player
  const al = await fetch(B + '/api/alerts', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tokA }, body: JSON.stringify({ on: true }) }).then((r) => r.json());
  ok(al && al.on && al.topic, 'SPG turns on phone alerts');
  await t3.evaluate((id) => { const r = DP.FX.drop(DP.E.byId[id], ''); DP.FX.save(); return r; }, w1.id);
  ok(await until(a1, (id) => DP.FX.notes('SPG').some((x) => /^wl:/.test(x.k) && x.k.indexOf(id) > 0), w1.id, 8000), 'SPG\'s bell: the watched player was dropped');
  const note = await a1.evaluate(() => DP.FX.notes('SPG').filter((x) => /^wl:/.test(x.k))[0]);
  ok(note && note.ic === '⭐' && /on your watch list\) was dropped by /.test(note.t) && /^#\/app-players\?f=(wv|fa)&add=/.test(note.href), 'it names the team that dropped him and links to his claim/add dialog (' + (note && note.t) + ')');
  ok(await new Promise(async (res) => { for (let i = 0; i < 30; i++) { if (pushed.some((m) => m.topic === al.topic && /^⭐ /.test(m.message) && m.message.indexOf(w1.n) >= 0)) return res(true); await sleep(300); } res(false); }), 'SPG\'s phone gets it too (' + pushed.filter((m) => m.topic === al.topic).map((m) => m.message).join(' | ') + ')');
  ok(!(await t3.evaluate(() => DP.FX.notes(DP.FX.me()).some((x) => /^wl:/.test(x.k)))), T3 + ' gets no watch-list note for SPG\'s player');

  ok(!errs.length, 'no page errors (' + errs.slice(0, 4).join(' | ') + ')');
  await browser.close();
  console.log(fails ? fails + ' of ' + n + ' checks FAILED' : 'passed ' + n + ' checks (watch list)');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.stack || e); process.exit(1); });
