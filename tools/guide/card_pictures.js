// Pictures of a player's card in every design, for people who look at them on GitHub instead of the site (#/try-cards has them live).
//   node tools/guide/card_pictures.js <folder> [letters, like GHK]     needs Playwright (PW_PATH to point at it) and python3 with PIL
// One picture per design, its letter and name on top: the same four players side by side in the dark theme (a forward, a defenseman, a
// goalie, a prospect in the minors), a second one with two of them in the light theme, one of all the pieces of "Build your own", and one
// of the page they are put together on. The numbers are the site's of the day. The players' photos belong to the NHL and are not kept in
// the repository: a drawn figure in the club's colors stands in for them. Every file stays under 400 kB.
'use strict';
const kit = require('../test/page_kit'), { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const ARG = process.argv.slice(2), OUT = path.resolve(ARG[0] || 'card-pictures'), ONLY = ARG[1] || '';
const ROOT = path.resolve(process.env.DP_ROOT || path.resolve(__dirname, '../..')), W = 390;

// a player nobody is: a white helmet or mask, and a sweater in the club's two colors
const figure = ([a, b], goalie) => {
  const skin = '#c9ccd2', shade = '#a9aeb8', dark = '#1d232c', white = '#f1f3f6', body = 'M4 168c1-23 11-35 32-41l27-9h42l27 9c21 6 31 18 32 41z', p = (d, more) => `<path d="${d}" ${more}/>`, line = (d, w, more) => p(d, `fill="none" stroke="${dark}" stroke-width="${w}" ${more || ''}`);
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 168 168" width="336" height="336">' + p(body, `fill="${a}"`) + p(body, `fill="${dark}" opacity=".24"`) + p('M35 127l28-9h42l28 9c-7 13-26 21-49 21s-42-8-49-21z', `fill="${white}"`) + p('M35 128c7 13 26 21 49 21s42-8 49-21', `fill="none" stroke="${b}" stroke-width="4"`) +
    p('M22 168c0-10 2-18 6-24M146 168c0-10-2-18-6-24', `stroke="${white}" stroke-width="9" fill="none"`) + p('M22 168c0-10 2-18 6-24M146 168c0-10-2-18-6-24', `stroke="${b}" stroke-width="4" fill="none"`) + p('M69 98h30v21l-15 17-15-17z', `fill="${shade}"`) + p('M62 116l22 23 22-23 5 4-27 29-27-29z', `fill="${dark}"`) + (goalie
    ? p('M84 20c-22 0-34 14-34 36v24c0 20 17 36 34 38 17-2 34-18 34-38V56c0-22-12-36-34-36z', `fill="${white}" stroke="${dark}" stroke-opacity=".3"`) + p('M76 21c5-1 11-1 16 0l3 37H73zM50 78l11 4c0 14 11 24 23 24s23-10 23-24l11-4v2c0 20-17 36-34 38-17-2-34-18-34-38z', `fill="${a}"`) + p('M61 64c7-4 14-6 23-6s16 2 23 6v18c0 14-11 24-23 24S61 96 61 82z', `fill="${skin}"`) + line('M61 64c7-4 14-6 23-6s16 2 23 6v18c0 14-11 24-23 24S61 96 61 82zM73 60v41M84 58v48M95 60v41M61 73h46M61 84h46M65 95h38', 2)
    : p('M59 56h50v28c0 17-13 30-25 30S59 101 59 84z', `fill="${skin}"`) + p('M84 18c-22 0-35 14-35 35v24l10 5V63c6-5 15-7 25-7s19 2 25 7v19l10-5V53c0-21-13-35-35-35z', `fill="${white}" stroke="${dark}" stroke-opacity=".3"`) + p('M76 19c5-1 11-1 16 0l3 37c-7-1-15-1-22 0z', `fill="${a}"`) + line('M66 25c-4 8-5 17-5 27M102 25c4 8 5 17 5 27', 1.5, 'opacity=".3"') +
      p('M58 63c6-5 15-7 26-7s20 2 26 7l-2 18c-6 4-14 5-24 5s-18-1-24-5z', 'fill="#9fb4c9" opacity=".45"') + p('M66 66l10-2-8 18-7-2z', 'fill="#fff" opacity=".45"') + line('M59 80c2 21 13 36 25 36s23-15 25-36', 2.5)) + '</svg>';
};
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
  const sheet = async (page, html, width, file) => {
    await page.evaluate(async ({ html, width }) => {
      const old = document.querySelector('#pics'); if (old) old.remove(); const w = document.createElement('div'); w.id = 'pics'; w.innerHTML = '<style>#pics { position: absolute; left: 0; top: 0; z-index: 99; padding: 26px 24px 28px; background: var(--card2); color: var(--ink); } #pics header { display: flex; align-items: center; gap: 18px; margin: 0 4px 22px; } #pics header > b { display: grid; place-items: center; flex: none; width: 64px; height: 64px; border-radius: 16px; background: var(--ink); color: var(--card2); font-size: 38px; font-weight: 800; } #pics h1 { margin: 0; font-size: 34px; line-height: 1.15; } #pics header p { margin: 4px 0 0; font-size: 18px; color: var(--ink2); } #pics .row { display: flex; align-items: flex-start; gap: 16px; } #pics .cf { flex: none; box-shadow: none; } #pics .qv-grab, #pics .qv-set { display: none; } #pics .cf:not(:has(.hc)) { padding-top: 16px; } #pics .cf .cl-top, #pics .cf :is(.co-big, .co-slim) { border-radius: 0; } #pics .pcs { columns: 4; column-gap: 14px; } #pics .pcs li { break-inside: avoid; }</style>' + html;
      w.style.width = width + 'px'; [...document.body.children].forEach((x) => { if (x.id !== 'pics') x.style.display = 'none'; }); document.documentElement.style.background = document.body.style.background = 'var(--card2)'; document.body.appendChild(w); w.querySelectorAll('img').forEach((x) => { x.loading = 'eager'; }); if (DP.fillWhy) w.querySelectorAll('.cf, .cz-pv').forEach(DP.fillWhy); DP.fillCard(w);
      await Promise.all([...w.querySelectorAll('img')].map((x) => x.complete || new Promise((ok) => { x.onload = x.onerror = ok; setTimeout(ok, 5000); }))); await document.fonts.ready; await new Promise((ok) => setTimeout(ok, 400));
    }, { html, width });
    const f = path.join(OUT, file + '.png'); await (await page.$('#pics')).screenshot({ path: f }); console.log(execFileSync('python3', ['-c', SMALL, f]).toString().trim());
  };
  for (const theme of ['dark', 'light']) {
    const page = await open(theme), D = await page.evaluate(() => DP.CARD_DESIGNS.map((d) => [d[0], d[1], DP.CARD_LOOKS.filter((x) => x[0] === d[0])[0][1], d[2], d[3]])), esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    for (const [k, letter, name, what, gives] of D) {
      if (ONLY && !ONLY.includes(letter)) continue; const who = theme === 'dark' ? [0, 1, 2, 3] : [0, 2];
      const cards = await page.evaluate(({ k, who, W }) => who.map((i) => '<div class="cf qv" style="width:' + W + 'px">' + DP.quickHtml(DP.cardKinds()[i][1], k) + '</div>').join(''), { k, who, W });
      await sheet(page, `<header><b>${letter}</b><div><h1>${esc(name)}</h1><p>${esc(what)}${who.length > 2 ? ' Gives up: ' + esc(gives[0].toLowerCase() + gives.slice(1)) : ''}</p></div></header><div class="row">${cards}</div>`, who.length * (W + 16) + 32, letter + '-' + slug(name) + (theme === 'light' ? '-light' : ''));
    }
    if (theme === 'dark' && (!ONLY || ONLY.includes('+'))) {
      const html = await page.evaluate(() => { const p = DP.cardKinds()[0][1]; return '<ul class="cz-t pcs">' + DP.CARD_PARTS.map((x) => '<li><div class="cz-add" style="padding-right:12px"><b>' + x[1] + '</b><small>' + x[2] + '. ' + DP.CARD_SIZES[x[3]] + '.</small></div><div class="cz-pv">' + DP.cardPiece(p, x[0]) + '</div></li>').join('') + '</ul>'; });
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
