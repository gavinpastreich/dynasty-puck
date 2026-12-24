// Monkey test for the fantasy app prototype (the sandbox, one manager against the computer teams): random clicks,
// typed values, picked options, ticked boxes and confirmed dialogs across every app page, at desktop and phone width,
// for a long run. It records any script error (page errors and console errors) with the page and the last few actions
// that led to it, and any page wider than the screen. Downloads, printing and new windows are stubbed out; links that
// leave the app are not followed.
// --hq: the same over the HQ site's pages instead (every page in DP.pages but the app's; links to player pages followed).
//   node tools/test/check_monkey.js [--hq] [--steps 1200] [--seed 3] [--width 390|1360|both] [--verbose]
// Exit 1 on any script error or a page wider than the screen.
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const { appOn } = require('../app-server/apppage.js');   // the app is hidden on the site for now: these checks open it with the app on
const ROOT = path.resolve(__dirname, '..', '..');
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const STEPS = +opt('steps', 1200), SEED = +opt('seed', 3), WIDTH = opt('width', 'both'), VERBOSE = argv.includes('--verbose'), HQ = argv.includes('--hq');
let st = SEED >>> 0;
const rnd = () => { st = (st + 0x6D2B79F5) >>> 0; let t = st; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
let ROUTES = ['app', 'app-team', 'app-match', 'app-news', 'app-players', 'app-trades', 'app-league', 'app-moves', 'app-msgs', 'app-off', 'app-auction', 'app-draft', 'app-season', 'app-commish', 'app-cmtools', 'app-sched', 'app-lab', 'app-rules', 'app-plan', 'app-net'];
const WORDS = ['', 'a', 'McDavid', '0', '-1', '2.5', '999', '1.25', 'x'.repeat(300), '<b>hi</b>', 'Ovechkin', '   ', 'D', 'ROO', '1e9', 'é'];

async function run(width) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width, height: width < 500 ? 844 : 900 }, acceptDownloads: false });
  await ctx.addInitScript(() => {
    try { localStorage.setItem('dp_team', JSON.stringify('ROO')); localStorage.setItem('dps_team', JSON.stringify('ROO')); } catch (e) { /* private mode */ }
    window.print = () => {}; window.open = () => null;
  });
  await ctx.route(/^https?:\/\//, (r) => r.abort());   // nothing from the network: the app runs from the local files
  await appOn(ctx);
  const page = await ctx.newPage();
  const errs = [], trail = [], found = [], wide = {};
  let step = 0;
  const note = (e) => { if (/Failed to load resource|net::ERR|ERR_FAILED|favicon/.test(e)) return; errs.push(e); };
  page.on('pageerror', (e) => note('pageerror: ' + (e.stack || e.message).split('\n').slice(0, 4).join(' | ')));
  page.on('console', (m) => { if (m.type() === 'error') note('console: ' + m.text().slice(0, 400)); });
  page.on('dialog', (d) => { const t = d.type(); (t === 'prompt' ? d.accept(pick(WORDS)) : rnd() < 0.8 ? d.accept() : d.dismiss()).catch(() => {}); });
  await page.goto('file://' + path.join(ROOT, 'index.html') + (HQ ? '#/home' : '#/app'));
  await page.waitForTimeout(2500);
  const ok0 = await page.evaluate((hq) => !!(window.DP && DP.pages && (hq || (DP.FX && DP.FX.st))), HQ);
  if (!ok0) throw new Error(HQ ? 'the site did not load (no DP.pages)' : 'the app is not on this build (no DP.FX)');
  if (HQ) ROUTES = await page.evaluate(() => Object.keys(DP.pages).filter((k) => !/^app/.test(k) && !/[:/]/.test(k)));
  else await page.evaluate(() => DP.FX.reset());
  const inScope = (h) => HQ ? /^#\/(?!app)/.test(h) : /^#\/app/.test(h);
  const route = () => page.evaluate(() => location.hash);
  for (step = 0; step < STEPS; step++) {
    const n0 = errs.length;
    let act = '';
    try {
      const here = await route();
      if (rnd() < 0.07 || !inScope(here)) {
        const r = pick(ROUTES); act = 'go ' + r;
        await page.evaluate((x) => { location.hash = '#/' + x; }, r);
        await page.waitForTimeout(400);
      } else {
        // what can be used on screen now (a dialog first, when one is open)
        const cands = await page.evaluate((hq) => {
          const bg = document.querySelector('#modal-bg.open'), modal = bg ? (document.querySelector('#modal-bg') && bg) : null;
          const root = modal || document.querySelector('#main') || document.body;
          const sel = hq ? 'button, a[href^="#/"]:not([href^="#/app"]), a[href="#"], input, select, textarea, [role=tab], summary' : 'button, a[href^="#/app"], a[href="#"], input, select, textarea, [role=tab], summary';
          const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !el.disabled && el.getAttribute('aria-disabled') !== 'true'; };
          const els = Array.from(root.querySelectorAll(sel)).filter(vis);
          window.__mk = els;
          return els.map((el, i) => ({ i, tag: el.tagName.toLowerCase(), type: el.type || '', txt: (el.textContent || el.value || el.getAttribute('aria-label') || '').trim().slice(0, 40), id: el.id || '', ds: Object.keys(el.dataset || {}).join(',') }));
        }, HQ);
        if (!cands.length) { act = 'nothing to use on ' + here; await page.evaluate((x) => { location.hash = '#/' + x; }, pick(ROUTES)); await page.waitForTimeout(300); }
        else {
          // a fresh sandbox now and then is fine, but not often (it would keep the run shallow)
          let c = pick(cands);
          if (/reset|start over|new sandbox|wipe/i.test(c.txt) && rnd() < 0.9) c = pick(cands);
          act = here + ' ' + c.tag + (c.type ? '[' + c.type + ']' : '') + (c.id ? '#' + c.id : '') + (c.ds ? '{' + c.ds + '}' : '') + ' "' + c.txt + '"';
          if (c.tag === 'select') {
            await page.evaluate((i) => { const el = window.__mk[i]; const o = el.options; if (o.length) { el.selectedIndex = Math.floor(Math.random() * o.length); el.dispatchEvent(new Event('change', { bubbles: true })); } }, c.i);
          } else if ((c.tag === 'input' && !/checkbox|radio|button|submit|file|range|color/.test(c.type)) || c.tag === 'textarea') {
            const w = c.type === 'number' ? pick(['0', '1', '2.5', '-3', '1.25', '99', '']) : pick(WORDS);
            act += ' <- "' + w.slice(0, 20) + '"';
            await page.evaluate(([i, v]) => { const el = window.__mk[i]; el.focus(); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, [c.i, w]);
            if (rnd() < 0.4) { await page.keyboard.press('Enter'); act += ' + Enter'; }
          } else {
            await page.evaluate((i) => { const el = window.__mk[i]; el.scrollIntoView({ block: 'center' }); el.click(); }, c.i);
          }
          await page.waitForTimeout(120 + Math.floor(rnd() * 200));
          if (rnd() < 0.05) { await page.keyboard.press('Escape'); act += ' + Esc'; }
        }
      }
    } catch (e) {
      // a page redrawn under the click, or a navigation: not an app error
      if (!/Execution context was destroyed|Target closed|detached|not attached/i.test(String(e))) note('monkey: ' + String(e).split('\n')[0]);
    }
    trail.push(step + ' ' + act); if (trail.length > 8) trail.shift();
    if (VERBOSE) console.log(width, step, act);
    if (errs.length > n0) {
      const here = await route().catch(() => '?');
      errs.slice(n0).forEach((e) => { if (!found.some((f) => f.e === e)) { found.push({ e, here, trail: trail.slice() }); console.log('ERROR at step ' + step + ' (' + width + ' px, ' + here + '): ' + e + '\n  after: ' + trail.join('\n         ')); } });
    }
    if (step % 25 === 0) {
      // a wide page also names the innermost elements that stick out past the screen, to find the culprit
      const w = await page.evaluate(() => {
        const r = location.hash.split('?')[0]; if (document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1) return '';
        const out = [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 2 && ![...e.children].some((c) => c.getBoundingClientRect().right > document.documentElement.clientWidth + 2))
          .slice(0, 3).map((e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : '') + ' "' + (e.innerText || '').slice(0, 60).replace(/\s+/g, ' ') + '"');
        return r + ' (' + document.documentElement.scrollWidth + ' px)' + (out.length ? ' sticking out: ' + out.join(' | ') : '');
      }).catch(() => '');
      if (w && !wide[w.split(' ')[0]]) { wide[w.split(' ')[0]] = w; console.log('WIDE at step ' + step + ' (' + width + ' px): ' + w + '\n  after: ' + trail.join('\n         ')); }
    }
  }
  await browser.close();
  return { found, wide: Object.values(wide) };
}

(async () => {
  const widths = WIDTH === 'both' ? [1360, 390] : [+WIDTH];
  let bad = 0;
  for (const w of widths) {
    const t0 = Date.now(), r = await run(w);
    console.log(w + ' px: ' + STEPS + ' steps in ' + Math.round((Date.now() - t0) / 1000) + ' s, ' + r.found.length + ' distinct script errors, ' + r.wide.length + ' pages wider than the screen');
    bad += r.found.length + r.wide.length;
  }
  console.log(bad ? 'FAILED: ' + bad + ' problems' : 'passed: no script errors, nothing wider than the screen');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAILED: ' + (e.stack || e)); process.exit(1); });
