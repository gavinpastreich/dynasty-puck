// Pictures of every page, for looking at the whole site at once (design reviews).
//   node tools/test/shots/all_pages.js --out <folder> [--sizes phone,desk] [--themes dark,light] [--team ROO] [--part 1/4] [routes...]
// One picture per page, size and theme: <folder>/<size>-<theme>/<route>.png, the top of the page (phones 2 screens,
// desktop 1.7; --full 1 for the whole page). Also prints, per page: sideways overflow, how much the page moved while it filled in, console errors.
//   node tools/test/shots/all_pages.js --audit 1 [...]       no pictures: text under WCAG AA contrast (4.5:1, 3:1 for large
//                                                            text) and, on the phone, controls smaller than 40 px
//   node tools/test/shots/all_pages.js --sheets <folder>     contact sheets of what is in <folder> (several pages per image)
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const ROOT = path.resolve(process.env.DP_ROOT || path.join(__dirname, '..', '..', '..'));
const A = process.argv.slice(2), opt = {}, want = [];
for (let i = 0; i < A.length; i++) { if (A[i].startsWith('--')) opt[A[i].slice(2)] = A[++i]; else want.push(A[i]); }
const SIZES = { phone: { w: 390, h: 844, tall: 1690, mobile: true }, desk: { w: 1366, h: 900, tall: 1530, mobile: false } };
const HEAD = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60"><rect width="60" height="60" fill="#8fa3b8"/><path d="M8 60c0-14 10-19 22-19s22 5 22 19z" fill="#33475b"/><path d="M20 22c0-7 4-11 10-11s10 4 10 11-4 14-10 14-10-7-10-14z" fill="#d9b49a"/><path d="M19 21c0-8 5-12 11-12s11 4 11 12c-3-4-6-5-11-5s-8 1-11 5z" fill="#4a3728"/></svg>';
const file = (r) => r.replace(/[^a-z0-9]+/gi, '_') + '.png';

async function sheets(dir) {
  const b = await chromium.launch(), p = await b.newPage();
  for (const d of fs.readdirSync(dir).filter((x) => /^(phone|desk)-/.test(x) && fs.statSync(path.join(dir, x)).isDirectory())) {
    const phone = d.startsWith('phone'), per = phone ? 7 : 6, cols = phone ? 7 : 3, w = phone ? 270 : 620;
    const f = fs.readdirSync(path.join(dir, d)).filter((x) => x.endsWith('.png'));
    for (let i = 0; i < f.length; i += per) {
      const html = '<body style="margin:0;background:#777;font:13px sans-serif;display:grid;grid-template-columns:repeat(' + cols + ',' + w + 'px);gap:8px;padding:8px;width:max-content;align-items:start">' +
        f.slice(i, i + per).map((x) => '<div><div style="background:#ff0;color:#000;padding:1px 4px">' + x.replace('.png', '') + '</div><img src="data:image/png;base64,' + fs.readFileSync(path.join(dir, d, x)).toString('base64') + '" style="width:100%;display:block"></div>').join('');
      await p.setViewportSize({ width: cols * (w + 8) + 8, height: 600 });
      await p.setContent(html); await p.waitForLoadState('load');
      await p.screenshot({ path: path.join(dir, 'sheet-' + d + '-' + String(i / per + 1).padStart(2, '0') + '.jpg'), type: 'jpeg', quality: 82, fullPage: true });
    }
    console.log(d, f.length, 'pages');
  }
  await b.close();
}

// in the page: visible text whose contrast is too low, and small touch targets (audit)
function auditPage(phone) {
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), memo = {};
  const rgba = (c) => { if (memo[c]) return memo[c]; cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return (memo[c] = [d[0], d[1], d[2], d[3] / 255]); };
  const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const lum = (c) => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const page = rgba(getComputedStyle(document.body).backgroundColor);
  const stops = (im) => (im.match(/(?:rgba?|color|oklab|oklch)\([^()]*\)/g) || []).map(rgba);
  const grounds = (el) => { // every ground the text can sit on (a gradient gives one per stop)
    const chain = []; for (let e = el; e && e !== document.documentElement; e = e.parentElement) chain.unshift(e);
    let g = [page];
    chain.forEach((e) => { const s = getComputedStyle(e), c = rgba(s.backgroundColor); if (c[3] > 0) g = g.map((x) => over(c, x));
      if (/gradient/.test(s.backgroundImage)) { const st = stops(s.backgroundImage); if (st.length) g = [].concat(...st.map((q) => g.map((x) => over(q, x)))).slice(0, 12); } });
    return g; };
  const low = {}, small = {}, name = (e) => e.tagName.toLowerCase() + (e.className && e.className.baseVal === undefined ? '.' + String(e.className).trim().split(/\s+/).slice(0, 3).join('.') : '');
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) {
    const t = n.nodeValue.trim(), e = n.parentElement; if (!t || !e || /^(SCRIPT|STYLE|NOSCRIPT|OPTION)$/.test(e.tagName)) continue;
    if (!e.getClientRects().length || e.closest('.sr-only, [aria-hidden=true], .skip, :disabled, [aria-disabled=true]')) continue;
    const s = getComputedStyle(e); if (s.visibility !== 'visible' || !/[A-Za-z0-9]/.test(t)) continue;
    const svg = !!e.closest('svg'), ink = rgba(svg ? s.fill : s.color), px = parseFloat(s.fontSize), big = px >= 24 || (px >= 18.66 && +s.fontWeight >= 700);
    let op = 1; for (let q = e; q; q = q.parentElement) op *= +getComputedStyle(q).opacity;
    const worst = Math.min(...grounds(e).map((b) => ratio(over([ink[0], ink[1], ink[2], ink[3] * op], b), b)));
    if (worst < (big ? 3 : 4.5) - .02) { const k = name(e) + ' in ' + name(e.parentElement || e); const o = low[k] = low[k] || { r: 99, t: '', n: 0 }; o.n++; if (worst < o.r) { o.r = +worst.toFixed(2); o.t = t.slice(0, 30); } }
  }
  if (phone) document.querySelectorAll('button, a.btn, select, input:not([type=hidden]), summary, .tabs1 a, .subtabs a, [role=button]').forEach((e) => {
    const r = e.getBoundingClientRect(); if (!r.width || !r.height || e.closest('nav.side, .sr-only, .skip')) return;
    let hh = r.height, ww = r.width; const lab = /^(checkbox|radio)$/.test(e.type || '') && e.closest('label'); if (lab) { const q = lab.getBoundingClientRect(); hh = q.height; ww = q.width; }
    const a = getComputedStyle(e, '::after'); if (a.content !== 'none' && a.position === 'absolute') { hh = Math.max(hh, parseFloat(a.height) || 0); ww = Math.max(ww, parseFloat(a.width) || 0); }
    if (hh < 39.5 || ww < 30) { const k = name(e); const o = small[k] = small[k] || { h: 999, w: 999, t: '', n: 0 }; o.n++; if (hh < o.h) { o.h = Math.round(hh); o.w = Math.round(ww); o.t = (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 24); } } });
  return { low, small };
}

async function shoot() {
  const out = opt.out || path.join(__dirname, 'out');
  const browser = await chromium.launch();
  for (const size of (opt.sizes || 'phone,desk').split(',')) for (const theme of (opt.themes || 'dark,light').split(',')) {
    const S = SIZES[size], dir = path.join(out, size + '-' + theme); fs.mkdirSync(dir, { recursive: true });
    const ctx = await browser.newContext({ viewport: { width: S.w, height: S.h }, isMobile: S.mobile, hasTouch: S.mobile, serviceWorkers: 'block' });
    // the same picture every time: no live scores, and a drawn head and shoulders for every NHL headshot
    await ctx.route(/^https?:/, (r) => /assets\.nhle\.com/.test(r.request().url()) ? r.fulfill({ contentType: 'image/svg+xml', body: HEAD }) : r.abort());
    await ctx.addInitScript(([t, th]) => { try { localStorage.setItem('dp_team', JSON.stringify(t)); localStorage.setItem('dp_theme', JSON.stringify(th)); } catch (e) { /* ignore */ }
      window.__cls = 0; try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) window.__cls += e.value; })).observe({ type: 'layout-shift', buffered: true }); } catch (e) { /* ignore */ } }, [opt.team || 'ROO', theme]);
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
    const url = 'file://' + path.join(ROOT, 'index.html') + '#/';
    await page.goto(url + 'data'); await page.waitForTimeout(400);
    let routes = want.length ? want : await page.evaluate(() => [].concat(...DP.HUBS.map((h) => [].concat(...h[3].map((t) => t[1])))).map((r) => r === 'team' ? 'team/' + DP.state.team : r));
    if (!want.length) routes.push(await page.evaluate(() => 'player/' + DP.E.rosters[DP.state.team].map((x) => DP.E.byId[x.id] || x).sort((a, b) => (b.dv || 0) - (a.dv || 0))[0].id));
    if (opt.part) { const [k, n] = opt.part.split('/').map(Number); routes = routes.filter((_, i) => i % n === k - 1); }
    for (const r of routes) {
      errs.length = 0;
      await page.goto('about:blank'); await page.goto(url + r);
      await page.waitForFunction(() => window.DP && document.querySelector('#main h1, #main .hero, #main .card, #main .callout'), null, { timeout: 15000 }).catch(() => errs.push('no content after 15 s'));
      await page.waitForTimeout(700);
      // lazily filled parts: wait until nothing says "Loading…" (at most 6 s)
      await page.waitForFunction(() => ![...document.querySelectorAll('#main .lz')].some((e) => /^(Loading|Simulating|Projecting|Crunching|Counting|Reading)/i.test(e.textContent.trim()) && e.getBoundingClientRect().top < 1700), null, { timeout: 6000 }).catch(() => {});
      const m = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - document.documentElement.clientWidth, h: document.documentElement.scrollHeight, cls: +window.__cls.toFixed(3) }));
      if (opt.audit) {
        const a = await page.evaluate(auditPage, S.mobile);
        if (m.over > 1) console.log(size, theme, r, 'SIDEWAYS', m.over);
        Object.entries(a.low).forEach(([k, o]) => console.log(size, theme, r, 'CONTRAST', o.r, k, '×' + o.n, JSON.stringify(o.t)));
        Object.entries(a.small).forEach(([k, o]) => console.log(size, theme, r, 'SMALL', o.w + 'x' + o.h, k, '×' + o.n, JSON.stringify(o.t)));
        errs.forEach((e) => console.log(size, theme, r, 'ERR', e.slice(0, 200)));
        continue;
      }
      await page.setViewportSize({ width: S.w, height: Math.min(opt.full ? 12000 : S.tall, Math.max(S.h, m.h)) });
      await page.waitForTimeout(120);
      await page.screenshot({ path: path.join(dir, file(r)) });
      await page.setViewportSize({ width: S.w, height: S.h });
      console.log(size, theme, r.padEnd(18), 'tall ' + m.h, m.over > 1 ? 'SIDEWAYS ' + m.over : '', m.cls > .1 ? 'moved ' + m.cls : '', errs.length ? 'ERR ' + errs.join(' | ').slice(0, 200) : '');
    }
    await ctx.close();
  }
  await browser.close();
}
module.exports = { auditPage, HEAD };
if (require.main === module) (opt.sheets ? sheets(opt.sheets) : shoot()).catch((e) => { console.error(e); process.exit(1); });
