// Print an HTML file to a Letter PDF with Chromium: node tools/guide/pdf.js in.html out.pdf
const path = require('path');
const { chromium } = require(process.env.PW_PATH || 'playwright');
(async () => {
  const [src, dst] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('file://' + path.resolve(src), { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  // nothing may run into the line at a page's foot (a list that grew: "Can't find a page?")
  const over = await page.evaluate(() => [...document.querySelectorAll('section.page')].map((p, i) => { const f = p.querySelector('.foot'); if (!f) return ''; const top = f.getBoundingClientRect().top, low = Math.max(...[...p.querySelectorAll('p, td, li, img, h2, h3')].filter((e) => !f.contains(e)).map((e) => e.getBoundingClientRect().bottom)); return low > top ? 'page ' + (i + 1) + ' runs ' + Math.ceil(low - top) + ' px into its foot' : ''; }).filter(Boolean));
  if (over.length) { console.error(over.join('\n')); process.exitCode = 1; }
  await page.pdf({ path: dst, format: 'Letter', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 }, preferCSSPageSize: true });
  await browser.close();
})();
