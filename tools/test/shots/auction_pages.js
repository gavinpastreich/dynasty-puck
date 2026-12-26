// Pictures of the auction room's pages with an auction running: a test auction on this computer (tools/auction-server/test-night.js,
// computer players for every empty team), a manager and the commissioner on phones, and a manager on a wide screen.
//   node tools/test/shots/auction_pages.js --out <folder> [--themes dark,light] [--port 8875] [--play 45] [--desk 0] [--full 1] [--audit 1]
// --play = seconds the computer's teams bid before the pictures, --audit 1 = also list small text contrast and small controls
const cp = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const { auditPage, HEAD } = require('./all_pages.js');
const REPO = path.resolve(__dirname, '../../..'), A = process.argv.slice(2), opt = {};
for (let i = 0; i < A.length; i += 2) opt[A[i].replace(/^--/, '')] = A[i + 1];
const OUT = opt.out || path.join(__dirname, 'out'), PORT = +(opt.port || 8875), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-aurshot-'));
const MANAGER = ['auction-room', 'auction-plan', 'auction-calls', 'auction-market', 'auction-board', 'auction-log', 'auction-results', 'auction-recap', 'auction-teams', 'auction-rules', 'auction-setup'];
(async () => {
  let out = ''; const p = cp.spawn(process.execPath, [path.join(REPO, 'tools/auction-server/test-night.js'), '--no-tunnel', '--port', String(PORT), '--dir', path.join(DIR, 'data')]);
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; }); process.on('exit', () => { try { p.kill('SIGTERM'); } catch (e) { /* gone */ } });
  let link = null; for (let i = 0; i < 150 && !link; i++) { await new Promise((r) => setTimeout(r, 200)); link = (/(http:\/\/\S+test=1)/.exec(out) || [])[1]; }
  if (!link) { console.log(out); process.exit(1); }
  const b = await chromium.launch(), errs = [];
  const mk = async (name, mobile) => {
    const c = await b.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 900 }, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] });
    await c.route(/^https:/, (r) => /assets\.nhle\.com/.test(r.request().url()) ? r.fulfill({ contentType: 'image/svg+xml', body: HEAD }) : r.abort());
    const g = await c.newPage(); g.on('pageerror', (e) => errs.push(name + ': ' + e.message)); g.on('dialog', (d) => d.accept()); return g;
  };
  // the commissioner makes the auction from the filled-in form and starts it, with short clocks so players get sold
  const cm = await mk('commissioner', true); await cm.goto(link); await cm.waitForSelector('#aur-sf'); await cm.waitForTimeout(500);
  const shot = async (g, dir, name, n) => {
    fs.mkdirSync(path.join(OUT, dir), { recursive: true });
    const wide = await g.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), hgt = await g.evaluate(() => document.documentElement.scrollHeight);
    if (opt.audit) { const a = await g.evaluate(auditPage, n); Object.entries(a.low).forEach(([k, o]) => console.log(dir, name, 'CONTRAST', o.r, k, '×' + o.n, JSON.stringify(o.t))); Object.entries(a.small).forEach(([k, o]) => console.log(dir, name, 'SMALL', o.w + 'x' + o.h, k, '×' + o.n, JSON.stringify(o.t))); }
    const vp = g.viewportSize(); await g.setViewportSize({ width: vp.width, height: Math.min(opt.full ? 9000 : n ? 1690 : 1530, Math.max(vp.height, hgt)) }); await g.waitForTimeout(150);
    await g.screenshot({ path: path.join(OUT, dir, name + '.png') }); await g.setViewportSize(vp);
    console.log(dir, name.padEnd(20), 'tall ' + hgt, wide > 1 ? 'SIDEWAYS ' + wide : '');
  };
  const themes = (opt.themes || 'dark,light').split(','), theme = (g, th) => g.evaluate((t) => { localStorage.setItem('dp_theme', JSON.stringify(t)); document.documentElement.dataset.theme = t; }, th);
  for (const th of themes) { await theme(cm, th); await shot(cm, 'phone-' + th, 'setup-new', true); }
  await cm.evaluate(() => document.querySelector('#aur-sf button.btn.primary').click()); await cm.waitForSelector('#aur-pwgc'); await shot(cm, 'phone-' + themes[themes.length - 1], 'setup-passwords', true); await cm.evaluate(() => document.querySelector('#aur-pwgc').click()); await cm.waitForTimeout(400);
  const msg = await cm.evaluate(() => navigator.clipboard.readText()), join = (/(http:\/\/\S+auction-setup\?server=\S+)/.exec(msg) || [])[1];
  const pws = msg.split('\n').filter((l) => /^.+: \S+$/.test(l) && !/^http/.test(l) && !/Dynasty Puck/.test(l)).map((l) => l.match(/^(.+): (\S+)$/).slice(1));
  await cm.evaluate(() => document.querySelector('#aur-pwcp').click()); await cm.waitForTimeout(200);   // (leaving asks until the commissioner's own password is copied too)
  await cm.locator('text=Done: to the Commissioner').evaluate((x) => x.click()); await cm.waitForSelector('#aur-ctest .card');
  await cm.evaluate((s) => DP.AU.act({ type: 'cm.settings', patch: s }), { openSecs: 25, extSecs: 8 });
  await cm.evaluate(() => DP.AU.act({ type: 'cm.start' }));
  const sign = async (g, i) => { await g.goto(join); await g.waitForSelector('#aur-lt'); await g.evaluate((n) => { const s = document.querySelector('#aur-lt'); s.value = [...s.options].find((x) => x.textContent.trim() === n).value; }, pws[i][0]); await g.fill('#aur-lp', pws[i][1]); await g.click('#aur-lf2 button'); await g.waitForSelector('.aur-test'); };
  const m = await mk('manager', true); await sign(m, 3); const w = +opt.desk === 0 && opt.desk !== undefined ? null : await mk('wide', false); if (w) await sign(w, 5);
  // the manager sets a few private maxes, stars a player and says hello, so their own parts of the pages aren't empty
  await m.waitForFunction(() => DP.AU.v.lots.length >= 3, null, { timeout: 60000 }).catch(() => {});
  await m.evaluate(async () => { const S = DP.AU.state(), L = DP.AU.v.lots.slice(0, 3); for (const l of L) await DP.AU.act({ type: 'max', pid: l.pid, amt: 300 }); await DP.AU.act({ type: 'chat', text: 'Good luck everyone' }); });
  await new Promise((r) => setTimeout(r, 1000 * +(opt.play || 45)));
  console.log('sold ' + await m.evaluate(() => DP.AU.v.done.length) + ', up now ' + await m.evaluate(() => DP.AU.v.lots.length));
  const pages = async (g, dir, list, th, ph, pre) => { await theme(g, th); for (const r of list) { await g.evaluate((x) => { location.hash = '#/' + x; }, r); await g.waitForTimeout(900); await shot(g, dir, r.replace('auction-', pre || (ph && g === cm ? 'cm-' : '')), ph); } };
  for (const th of themes) {
    await pages(m, 'phone-' + th, MANAGER, th, true); await pages(cm, 'phone-' + th, ['auction-room', 'auction-admin', 'auction-calls', 'auction-setup'], th, true);
    if (w) await pages(w, 'desk-' + th, ['auction-room', 'auction-calls', 'auction-market', 'auction-board', 'auction-teams'], th, false);
  }
  // contract calls to make, and the practice room before it opens (this auction has none: its players' calls use HQ's projection)
  const pr = await mk('practice', true); await pr.goto(link.split('#')[0] + '#/auction-setup'); await pr.waitForSelector('#aur-pt');
  await pr.check('#aur-pcalls'); await pr.click('button:has-text("Start a practice auction")'); await pr.waitForTimeout(1500);
  for (const th of themes) await pages(pr, 'phone-' + th, ['auction-calls', 'auction-room'], th, true, 'practice-');
  if (errs.length) console.log('ERRORS ' + errs.slice(0, 6).join(' | '));
  await b.close(); process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
