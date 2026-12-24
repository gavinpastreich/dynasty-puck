// Print an HTML file to a PDF with Chromium: node tools/guide/pdf.js in.html out.pdf        (every guide's build script ends here)
// It stops with an error, and writes nothing, when
//  - something on a page (section.page) reaches below the top of the page's foot line (.foot), or past its right edge;
//  - a picture didn't load.
const path = require('path');
const { chromium } = require(process.env.PW_PATH || 'playwright');
(async () => {
  const [src, dst] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('file://' + path.resolve(src), { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  const bad = await page.evaluate(() => {
    const out = [...document.images].filter((i) => !i.naturalWidth).map((i) => 'a picture didn\'t load: ' + (i.getAttribute('src') || '(no address)').slice(0, 80));
    [...document.querySelectorAll('section.page')].forEach((p, n) => {
      const f = p.querySelector('.foot'), R = p.getBoundingClientRect(), end = f ? f.getBoundingClientRect().top : R.bottom; let low = null, wide = null;
      // what can be seen: lines of text, pictures, and boxes with a border or a color of their own
      const see = (r, what) => { if (!r.width || !r.height) return; if (r.bottom > end + 0.5 && (!low || r.bottom > low[0])) low = [r.bottom, what]; if (r.right > R.right + 0.5 && (!wide || r.right > wide[0])) wide = [r.right, what]; };
      const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT); let t;
      while ((t = walk.nextNode())) { if (!t.data.trim() || (f && f.contains(t))) continue; const g = document.createRange(); g.selectNodeContents(t); [...g.getClientRects()].forEach((r) => see(r, '"' + t.data.trim().replace(/\s+/g, ' ').slice(0, 50) + '"')); }
      p.querySelectorAll('*').forEach((e) => { if (f && f.contains(e)) return; const c = getComputedStyle(e); if (/^(img|svg|canvas|video)$/i.test(e.tagName)) see(e.getBoundingClientRect(), 'a picture (' + (e.getAttribute('src') || e.tagName).slice(0, 60) + ')'); else if (parseFloat(c.borderBottomWidth) > 0 || !/^(rgba\(0, 0, 0, 0\)|transparent)$/.test(c.backgroundColor)) see(e.getBoundingClientRect(), 'a box (' + (e.className || e.tagName) + ')'); });
      if (low) out.push('page ' + (n + 1) + ' runs ' + Math.ceil(low[0] - end) + ' px into its foot line: ' + low[1]);
      if (wide) out.push('page ' + (n + 1) + ' is ' + Math.ceil(wide[0] - R.right) + ' px too wide: ' + wide[1]);
    });
    return out;
  });
  if (bad.length) { console.error('No PDF written:\n  ' + bad.join('\n  ')); process.exitCode = 1; }
  else await page.pdf({ path: dst, format: 'Letter', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 }, preferCSSPageSize: true });
  await browser.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
