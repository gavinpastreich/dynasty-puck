// Random-click test for the fantasy app prototype: on every app page, click random buttons, links, checkboxes and
// selects (seeded, so a failure can be replayed) and after each click look for page errors, console errors and
// broken text ("NaN", "undefined", "[object Object]", "Infinity") in the page. Also checks the sandbox stays sane:
// every owned player has a slot, no team's cap figure is NaN.
//   node tools/test/monkey_app.js [clicks per page=40] [seed=1]     (needs Playwright; PW_PATH=... for another install)
//   PHONE=1 node tools/test/monkey_app.js ...                       the same on a phone-sized screen
const path = require('path');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const { appOn } = require('../app-server/apppage.js');   // the app is hidden on the site for now: these checks open it with the app on
const ROOT = process.env.DP_ROOT || path.join(__dirname, '..', '..');
const BASE = 'file://' + path.join(ROOT, 'index.html');
const N = +process.argv[2] || 40;
let seed = +process.argv[3] || 1;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const ROUTES = ['app', 'app-team', 'app-match', 'app-news', 'app-players', 'app-trades', 'app-league', 'app-season', 'app-moves', 'app-off', 'app-auction', 'app-draft', 'app-commish', 'app-cmtools', 'app-rules', 'app-plan', 'app-lab', 'app-sched', 'app-net'];
// controls that leave the app, wipe the sandbox or open the file picker: skipped
const SKIP = /reset|import|start over|wipe|sign out|delete all/i;

(async () => {
  const browser = await chromium.launch();
  const phone = process.env.PHONE === '1';
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true } : { viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  await ctx.addInitScript(() => { try { localStorage.setItem('dp_team', JSON.stringify('ROO')); localStorage.setItem('dps_team', JSON.stringify('ROO')); } catch (e) {} });
  await ctx.route('https://www.fantrax.com/**', (r) => r.abort());
  await appOn(ctx);
  const page = await ctx.newPage();
  let errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', (d) => (/reset|wipe|start over/i.test(d.message()) ? d.dismiss() : d.accept()).catch(() => {}));
  page.on('download', (d) => d.cancel().catch(() => {}));
  await page.goto(BASE + '#/app'); await page.waitForTimeout(2500);
  await page.evaluate(() => DP.FX.reset());
  const problems = [];
  let clicks = 0;
  for (const route of ROUTES) {
    await page.evaluate((r) => { location.hash = '#/' + r; }, route); await page.waitForTimeout(900);
    for (let i = 0; i < N; i++) {
      const cur = await page.evaluate(() => location.hash);
      if (!/^#\/app/.test(cur)) { await page.evaluate((r) => { location.hash = '#/' + r; }, route); await page.waitForTimeout(600); }
      const handles = await page.$$('#main button:not([disabled]), #main a[href^="#/app"], #main input[type=checkbox]:not([disabled]), #main select:not([disabled]), #main [role=tab]');
      const vis = [];
      for (const h of handles) {
        const ok = await h.evaluate((el, skip) => { const r = el.getBoundingClientRect(); const t = (el.innerText || el.value || el.getAttribute('aria-label') || '') + ' ' + (el.title || ''); return r.width > 0 && r.height > 0 && !el.closest('[hidden]') && !new RegExp(skip, 'i').test(t); }, SKIP.source);
        if (ok) vis.push(h);
      }
      if (!vis.length) break;
      const h = vis[Math.floor(rnd() * vis.length)];
      const what = await h.evaluate((el) => el.tagName.toLowerCase() + ' ' + (el.innerText || el.getAttribute('aria-label') || el.id || el.name || '').trim().slice(0, 40).replace(/\s+/g, ' '));
      const before = errs.length;
      try {
        const tag = await h.evaluate((el) => el.tagName);
        if (tag === 'SELECT') {
          const n = await h.evaluate((el) => el.options.length);
          if (n) await h.selectOption({ index: Math.floor(rnd() * n) }, { timeout: 1500 });
        } else await h.click({ timeout: 1500 });
        clicks++;
      } catch (e) { continue; }
      await page.waitForTimeout(220);
      const chk = await page.evaluate(() => {
        const main = document.querySelector('#main'), t = main ? main.innerText : '';
        const bad = (t.match(/[^\n]{0,40}\b(NaN|undefined|Infinity|\[object Object\])\b[^\n]{0,40}/g) || []).slice(0, 2);
        const FX = DP.FX, s = FX.st(), E = DP.E, out = [];
        Object.keys(s.own || {}).forEach((id) => { if (s.own[id] && !s.slot[id]) out.push('owned without a slot: ' + id); });
        E.teams.forEach((tm) => { const c = FX.cap(tm); if (!isFinite(c.space)) out.push(tm + ' cap space ' + c.space); });
        return { bad, out: out.slice(0, 3), hash: location.hash };
      });
      if (errs.length > before) problems.push(`[${route}] after "${what}" (${chk.hash}): ${errs.slice(before).join(' | ').slice(0, 300)}`);
      if (chk.bad.length) problems.push(`[${route}] after "${what}" (${chk.hash}): text ${JSON.stringify(chk.bad)}`);
      if (chk.out.length) problems.push(`[${route}] after "${what}" (${chk.hash}): ${chk.out.join('; ')}`);
      if (problems.length > 40) break;
    }
  }
  const uniq = [...new Set(problems)];
  uniq.slice(0, 40).forEach((p) => console.log('FAIL', p));
  console.log(`${clicks} random clicks on ${ROUTES.length} app pages, ${uniq.length} problems`);
  await browser.close();
  process.exit(uniq.length ? 1 : 0);
})();
