// node tools/test/auction_turns_browser_check.js   (needs Playwright; PORT=8825 by default)
// Nominations by turns with a time limit, as a commissioner on a computer and managers on phones see them: whose turn it
// is on every page, who's next, a turn that runs out (a queue set for that included), the turn handed over, a team with no
// spots, nobody left who can nominate. Then going back to a backup from the Commissioner page with people in the room, and the end:
// everyone full, ended, totals, reopened.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '../..'), SP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dp-auction-turns-'));
const DIR = path.join(SP, 'data'); fs.mkdirSync(DIR);
const PORT = +process.env.PORT || 8825, URL0 = 'http://localhost:' + PORT;
let pass = 0, fail = 0, proc = null;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
(async () => {
  const srv = spawn('node', [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '200'], { stdio: ['ignore', 'pipe', 'pipe'] });
  proc = srv; let out = ''; srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 80 && !/SETUP KEY: (\S+)/.test(out); i++) await new Promise((r) => setTimeout(r, 100));
  const key = /SETUP KEY: (\S+)/.exec(out)[1], browser = await chromium.launch(), errs = [], dialogs = [];
  const mk = async (name, o) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }, o || {}));
    const pg = await ctx.newPage(); pg.setDefaultTimeout(12000);
    pg.on('console', (m) => { if (m.type() === 'error' && !/live-data/.test(m.location().url) && !/status of 409/.test(m.text())) errs.push(name + ': ' + m.text()); });
    pg.on('pageerror', (e) => errs.push(name + ' pageerror: ' + e.message));
    pg.on('dialog', (d) => { dialogs.push(d.message()); d.accept(); });
    return pg;
  };
  const go = async (pg, r, sel) => { await pg.evaluate((x) => { location.hash = '#/' + x; }, r); await pg.waitForSelector(sel); };
  const until = (pg, fn, arg) => pg.waitForFunction(fn, arg, { timeout: 15000 }).then(() => true, () => false);
  const says = (pg, sel, re) => until(pg, (x) => new RegExp(x[1]).test(((document.querySelector(x[0]) || {}).innerText || '').replace(/\s+/g, ' ')), [sel, re]);
  const act = (pg, a) => pg.evaluate((x) => DP.AU.act(x), a);

  const cm = await mk('cm');
  await cm.goto(URL0 + '/#/auction-setup?setup=1'); await cm.waitForSelector('#aur-scalls'); await cm.waitForFunction(() => document.querySelector('#aur-surl').value);
  await cm.fill('#aur-skey', key); await cm.fill('#aur-scp', 'commish-pass-1'); await cm.click('#aur-sf button.btn.primary'); await cm.waitForSelector('.aur-pw');
  const pws = await cm.$$eval('.modal-body tr, #modal-body tr', (rs) => rs.map((r) => [r.cells[0].textContent.trim(), r.cells[1].textContent.trim()])); await cm.click('text=Done');
  const O = await cm.evaluate(() => DP.AU.v.order), nm = await cm.evaluate(() => { const o = {}; DP.AU.v.teams.forEach((x) => { o[x.t] = x.name; }); return o; });
  await act(cm, { type: 'cm.settings', patch: { nomMode: 'turns', nomSecs: 10, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' }, openSecs: 3600 } });
  await act(cm, { type: 'cm.calls', picks: await cm.evaluate(() => DP.AU.v.calls.map((c) => ({ pid: c.id, y: 0 }))) });
  const login = async (t) => {
    const pg = await mk(t, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await pg.goto(URL0 + '/#/auction-setup'); await pg.waitForSelector('#aur-lt'); await pg.selectOption('#aur-lt', t); await pg.fill('#aur-lp', pws.find((x) => x[0] === nm[t])[1]); await pg.click('#aur-lf2 button');
    await pg.waitForFunction(() => DP.AU.live === 'live'); return pg;
  };
  const [a, b, c] = [await login(O[0]), await login(O[1]), await login(O[2])];
  await go(b, 'auction-room', '#aur-nom [data-q]');
  const q = await b.$$eval('#aur-nom [data-q]', (x) => x.slice(0, 2).map((y) => y.dataset.q));
  await b.click(`#aur-nom [data-q="${q[0]}"]`); await b.click('[data-qm=late]');
  await go(a, 'auction-room', '#aur-nom [data-q]'); await go(c, 'auction-rules', '#main .card'); await go(cm, 'auction-admin', '[data-cm=start]');
  ok(await cm.locator('#aur-co [data-turn]').count() === 0 && /starting with the first/.test(await cm.locator('#aur-co').innerText()), 'before the start the order can be changed, and there is no turn to set yet');
  const rules = await c.locator('#main').innerText();
  ok(rules.indexOf('in this order: ' + O.slice(0, 3).map((t) => nm[t]).join(', ')) > 0, 'the rules page gives the managers the nomination order');
  await act(cm, { type: 'cm.start' });
  ok(await says(a, '#aur-turn', 'Your turn to nominate\\. .* left Pass Next: '), 'the first team is told it\'s its turn, the time left and who\'s next');
  await a.click('#aur-nom [data-nom]'); ok(await says(a, '#modal-body', 'Your turn: .* left'), 'the nominate form shows the time left on the turn'); await a.evaluate(() => DP.ui.closeModal());
  for (const p of ['auction-rules', 'auction-teams', 'auction-market', 'auction-log', 'auction-results']) { await go(c, p, '#aur-bar .aur-turn'); }
  ok(await says(c, '#aur-bar .aur-turn', 'On the clock to nominate: .*(You\'re up in 2 turns|You\'re next)') && await c.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'every other page says who is on the clock and how far off your turn is, on a phone');
  ok(await says(a, '#toast, .toast', 'Your turn to nominate ran out'), 'a missed turn is said to the team that missed it');
  ok(await until(b, (x) => DP.AU.v.lots.some((l) => l.pid === x[0] && l.nomBy === x[1]), [q[0], O[1]]), 'a queue set for "only if my turn runs out" puts its player up when it does');
  // ---- the commissioner: the turn handed over, a team with no spots, nobody with room, room again
  await cm.click(`[data-turn="${O[0]}"]`);
  ok(await says(a, '#aur-turn', 'Your turn to nominate'), 'the commissioner hands a team the turn');
  await cm.click(`[data-mv="1"][data-t="${O[0]}"]`);
  ok(await until(a, (t) => DP.AU.v.order[1] === t && DP.AU.v.turn.i === 1, O[0]), 'moving the team on the clock in the order keeps its turn');
  await act(cm, { type: 'cm.team', team: O[1], spots: 0, force: true }); await cm.click(`[data-turn="${O[1]}"]`);
  ok(await says(cm, '#toast, .toast', 'can\'t nominate: no open roster spots'), 'handing the turn to a team with no spots says why not');
  for (const t of O) await act(cm, { type: 'cm.team', team: t, spots: 0, force: true });
  ok(await says(a, '#aur-turn', 'Nobody can nominate right now'), 'nobody with room: the room says so instead of nothing');
  await act(cm, { type: 'cm.settings', patch: { nomSecs: 0 } }); await act(cm, { type: 'cm.team', team: O[0], spots: 3 });
  ok(await says(a, '#aur-turn', 'Your turn to nominate'), 'room again: the turn comes back by itself');

  await act(cm, { type: 'cm.team', team: O[1], spots: 5 });   // it leads its queue's player: no team ends short of a spot

  // ---- back to an earlier copy, from the page, with people in the room
  await cm.click('[data-srv=backup]'); await says(cm, '#toast, .toast', 'Backed up');
  const n0 = await a.evaluate(() => DP.AU.v.lots.length);
  await a.evaluate((p) => DP.AU.act({ type: 'nominate', pid: p, amt: 100 }), q[1]); await until(a, (n) => DP.AU.v.lots.length === n + 1, n0);
  await cm.click('[data-srv=backups]'); await cm.waitForSelector('#aur-srv [data-srv=restore]');
  const list = await cm.locator('#aur-srv').innerText(), first = await cm.locator('#aur-srv li').first().innerText();
  ok(!/object Object/.test(list) && /Back up now/.test(first) && /ago/.test(first), 'the backups list says when each was made, the newest first');
  dialogs.length = 0; await cm.locator('#aur-srv [data-srv=restore]').first().click();
  ok(await until(a, (n) => DP.AU.v.paused && DP.AU.v.lots.length === n, n0) && /how it stood/.test(dialogs[0]), 'Restore puts every open page back to it, paused');
  ok(await says(a, '#aur-bar', 'put back to how it stood .*check your lots') && !/\.json/.test(await a.locator('#aur-bar').innerText()), '... and says in words what that means');

  // ---- the end: the last lot closes, nobody has room, the commissioner ends it, the totals agree, reopened
  await act(cm, { type: 'cm.resume' }); await act(cm, { type: 'cm.settings', patch: { nomSecs: 0 } });
  for (const id of await cm.evaluate(() => DP.AU.v.lots.map((l) => l.id))) await act(cm, { type: 'cm.clock', lot: id, secs: 0 });
  await until(cm, () => !DP.AU.v.lots.length);
  for (const x of await cm.evaluate(() => DP.AU.v.teams.map((y) => [y.t, y.won]))) await act(cm, { type: 'cm.team', team: x[0], spots: x[1] });
  ok(await says(a, '#aur-lots', 'every team is out of open spots or cap space') && await says(cm, '#main', 'when nothing is left to fix, End the auction'), 'everyone full and nobody up: the room says so, and the commissioner is told it can end');
  await cm.click('[data-cm=end]');
  ok(await says(a, '#toast, .toast', 'The auction is over') && await says(a, '#aur-lots', 'Results has every sale'), 'the end is told to every open page, with the way to Results');
  await go(a, 'auction-results', '#main table');
  const sum = await a.evaluate(() => { const R = DPA.results(DP.AU.state()), o = {}; R.forEach((r) => { o[r.t] = (o[r.t] || 0) + r.pay; }); return { n: R.length, same: DP.AU.v.teams.every((x) => x.paid === (o[x.t] || 0) && x.money === x.budget - x.paid) }; });
  ok(sum.n > 0 && sum.same, 'what Results adds up to for each team is what Teams & cap took off its space (' + sum.n + ' sold)');
  dialogs.length = 0; await cm.click('[data-cm=reopen]');
  ok(await until(a, () => DP.AU.v.status === 'live') && /Reopen the auction/.test(dialogs[0]) && await says(a, '#toast, .toast', 'reopened the auction'), 'reopening asks first, and every team is told');
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 5).join(' | ') : ''));
  await browser.close(); srv.kill(); await new Promise((r) => srv.once('exit', r));
  const vf = require('child_process').spawnSync('node', [path.join(REPO, 'tools/auction-server/server.js'), '--dir', DIR, '--verify'], { encoding: 'utf8' });
  ok(vf.status === 0, 'replaying the records rebuilds the same auction');
  if (vf.status) console.log(vf.stdout + vf.stderr);
  fs.rmSync(SP, { recursive: true, force: true });
  console.log((fail ? '❌' : '✅') + ' auction turns in the browser: ' + pass + ' checks passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); if (proc) proc.kill(); process.exit(1); });
