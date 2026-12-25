// Pictures of a player's card in every design, for people who look at them on GitHub instead of the site (#/try-cards has them live).
//   node tools/guide/card_pictures.js <folder> [letters, like GHK]     needs Playwright (PW_PATH to point at it) and python3 with PIL
// One picture per design, its letter and name on top: the same four players side by side in the dark theme (a forward, a defenseman, a
// goalie, a prospect in the minors), a second one with two of them in the light theme, one of all the pieces of "Build your own", and one
// of the page they are put together on. A design with tabs has one more: the forward with each tab in front. The numbers are the site's of the day. The players' photos belong to the NHL and are not kept in
// the repository: a drawn figure in the club's colors stands in for them. Every file stays under 400 kB.
'use strict';
const kit = require('../test/page_kit'), { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const figure = require('./figure.js');
const ARG = process.argv.slice(2), OUT = path.resolve(ARG[0] || 'card-pictures'), ONLY = ARG[1] || '';
const ROOT = path.resolve(process.env.DP_ROOT || path.resolve(__dirname, '../..')), W = 390;

// the letters come out sharp at twice the size; the colors are cut to 256, and the size only when that isn't enough
const SMALL = `import sys, os
from PIL import Image
f = sys.argv[1]; im = Image.open(f).convert('RGB'); k = 1.0
while True:
    o = im if k == 1 else im.resize((int(im.width * k), int(im.height * k)), Image.LANCZOS)
    o.quantize(256, method=Image.Quantize.MAXCOVERAGE, kmeans=2, dither=Image.Dither.NONE).save(f, optimize=True)
    if os.path.getsize(f) < 390000 or k < 0.45: break
    k -= 0.08
print(os.path.basename(f), o.size, os.path.getsize(f) // 1000, 'kB')`;
const slug = (s) => s.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');

(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const browser = await chromium.launch(); let club = null, inNet = {};
  const open = async (theme, desk) => {
    const ctx = await browser.newContext(desk ? { viewport: { width: 1366, height: 1240 }, deviceScaleFactor: 2 } : { viewport: { width: W, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await ctx.addInitScript((t) => { try { localStorage.setItem('dp_team', '"ROO"'); localStorage.setItem('dp_theme', JSON.stringify(t)); } catch (e) { /* a page without storage */ } }, theme);
    await ctx.route(/^https?:/, (r) => { const m = /\/mugs\/nhl\/\d+\/([A-Z]+)\/(\d+)\.png/.exec(r.request().url()); return m && club ? r.fulfill({ contentType: 'image/svg+xml', body: figure(club[m[1]] || ['#5b6675', '#8b96a5'], inNet[m[2]]) }) : r.abort(); });
    const page = await ctx.newPage(); page.on('pageerror', (e) => { console.error('error on the page:', e.message); process.exitCode = 1; });
    await page.goto('file://' + path.join(ROOT, 'index.html') + '#/players'); await kit.settle(page, 30000).catch(() => {}); await page.waitForFunction(() => window.DP && DP.CARDS && DP.whySlot && DP.CARD_DESIGNS && DP.pages['try-cards'].render);
    await page.evaluate(() => new Promise((ok) => DP.loadPart('more', () => DP.loadValues(ok))).catch(() => {}));
    if (!club) {   // whose colors, and who is a goalie: then once more, so that every picture is drawn with them
      [club, inNet] = await page.evaluate(() => { const c = {}, g = {}; DP.E.P.forEach((p) => { if (p.nhl && p.pos === 'G') g[p.nhl] = 1; }); Object.keys(window.PAINT.PRESETS).forEach((k) => { c[k.toUpperCase()] = window.PAINT.PRESETS[k].slice(1, 3); }); return [c, g]; });
      await ctx.close(); return open(theme, desk);
    }
    return page;
  };
  // what stands on the sheet: a title, and the cards beside each other
  const sheet = async (page, html, width, file, tabs) => {   // tabs: which one to turn to, card by card
    await page.evaluate(async ({ html, width, tabs }) => {
      const old = document.querySelector('#pics'); if (old) old.remove(); const w = document.createElement('div'); w.id = 'pics'; w.innerHTML = '<style>#pics { position: absolute; left: 0; top: 0; z-index: 99; padding: 26px 24px 28px; background: var(--card2); color: var(--ink); } #pics header { display: flex; align-items: center; gap: 18px; margin: 0 4px 22px; } #pics header > b { display: grid; place-items: center; flex: none; width: 64px; height: 64px; border-radius: 16px; background: var(--ink); color: var(--card2); font-size: 38px; font-weight: 800; } #pics h1 { margin: 0; font-size: 34px; line-height: 1.15; } #pics header p { text-wrap: balance; margin: 4px 0 0; font-size: 18px; color: var(--ink2); } #pics .row { display: flex; align-items: flex-start; gap: 16px; } #pics .cf { flex: none; box-shadow: none; } #pics .qv-grab, #pics .qv-set { display: none; } #pics .cf:not(:has(.hc)) { padding-top: 16px; } #pics .cf .cl-top, #pics .cf :is(.co-big, .co-slim, .co-str) { border-radius: 0; } #pics .hc.faced > .qv-b { position: static; } #pics .pcs { columns: 4; column-gap: 14px; } #pics .pcs li { break-inside: avoid; }</style>' + html;
      w.style.width = width + 'px'; [...document.body.children].forEach((x) => { if (x.id !== 'pics') x.style.display = 'none'; }); document.documentElement.style.background = document.body.style.background = 'var(--card2)'; document.body.appendChild(w); w.querySelectorAll('img').forEach((x) => { x.loading = 'eager'; }); if (DP.fillWhy) w.querySelectorAll('.cf, .cz-pv').forEach(DP.fillWhy); DP.fillCard(w); (tabs || []).forEach((k, i) => w.querySelectorAll('.cf')[i].querySelector('[data-face="' + k + '"]').click()); if (document.activeElement) document.activeElement.blur();
      await Promise.all([...w.querySelectorAll('img')].map((x) => x.complete || new Promise((ok) => { x.onload = x.onerror = ok; setTimeout(ok, 5000); }))); await document.fonts.ready; await new Promise((ok) => setTimeout(ok, 400));
    }, { html, width, tabs });
    const f = path.join(OUT, file + '.png'); await (await page.$('#pics')).screenshot({ path: f }); console.log(execFileSync('python3', ['-c', SMALL, f]).toString().trim());
  };
  for (const theme of ['dark', 'light']) {
    const page = await open(theme), D = await page.evaluate(() => DP.CARD_DESIGNS.map((d) => [d[0], d[1], DP.CARD_LOOKS.filter((x) => x[0] === d[0])[0][1], d[2], d[3]])), esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    for (const [k, letter, name, what, gives] of D) {
      if (ONLY && !ONLY.includes(letter)) continue; const who = theme === 'dark' ? [0, 1, 2, 3] : [0, 2];
      const cards = await page.evaluate(({ k, who, W }) => who.map((i) => '<div class="cf qv" style="width:' + W + 'px">' + DP.quickHtml(DP.cardKinds()[i][1], k) + '</div>').join(''), { k, who, W });
      await sheet(page, `<header><b>${letter}</b><div><h1>${esc(name)}</h1><p>${esc(what)}${who.length > 2 ? ' Gives up: ' + esc(gives[0].toLowerCase() + gives.slice(1)) : ''}</p></div></header><div class="row">${cards}</div>`, who.length * (W + 16) + 32, letter + '-' + slug(name) + (theme === 'light' ? '-light' : ''));
      const tabs = theme === 'dark' ? await page.evaluate((k) => { const d = document.createElement('div'); d.innerHTML = DP.quickHtml(DP.cardKinds()[0][1], k); return [...d.querySelectorAll('[data-face]')].map((e) => e.dataset.face); }, k) : [];
      if (tabs.length) await sheet(page, `<header><b>${letter}</b><div><h1>${esc(name)}, tab by tab</h1><p>The same player, with each tab in front. The top and the buttons stay where they are.</p></div></header><div class="row">` + await page.evaluate(({ k, W, n }) => Array(n).fill('').map(() => '<div class="cf qv" style="width:' + W + 'px">' + DP.quickHtml(DP.cardKinds()[0][1], k) + '</div>').join(''), { k, W, n: tabs.length }) + '</div>', tabs.length * (W + 16) + 32, letter + '-' + slug(name) + '-tabs', tabs);
    }
    if (theme === 'dark' && (!ONLY || ONLY.includes('+'))) {
      const html = await page.evaluate(() => { const p = DP.cardKinds()[0][1]; return '<ul class="cz-t pcs">' + DP.CARD_PARTS.map((x) => '<li><div class="cz-add" style="padding-right:12px"><b>' + x[1] + '</b><small>' + x[2] + '. ' + DP.CARD_SIZES[x[3]] + '.</small></div><div class="cz-pv">' + DP.cardPiece(DP.cardKinds().map((q) => q[1]).find((q) => !/Nothing to say about/.test(DP.cardPiece(q, x[0]))) || p, x[0]) + '</div></li>').join('') + '</ul>'; });
      await sheet(page, `<style>.cz-add::before { display: none !important; }</style><header><b>+</b><div><h1>Build your own: the pieces</h1><p>Any of them, in any order. Two half pieces share a row.</p></div></header>` + html, 4 * 330 + 48, 'build-your-own-pieces');
    }
    await page.context().close();
  }
  if (!ONLY || ONLY.includes('+')) {
    const page = await open('dark', true); await page.evaluate(() => { DP.U.store.set('cardOwn', { v: 1, top: 'big', rows: 'n', lines: true, parts: ['team', 'contract', 'dv', 'next', 'years', 'bars', 'btns'] }); location.hash = '#/try-cards?view=build'; }); await page.waitForSelector('.cz-t > li'); await page.waitForTimeout(700);
    const f = path.join(OUT, 'build-your-own.png'); await page.screenshot({ path: f }); console.log(execFileSync('python3', ['-c', SMALL, f]).toString().trim());
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
