// Pictures of the color schemes and of "Make it yours", for people who look at them on GitHub instead of the site (#/yours has them live).
//   node tools/guide/color_pictures.js <folder> [name, like 3]     needs Playwright (PW_PATH to point at it) and python3 with PIL
// 1, 2  the real Dashboard and the real Players table in sixteen schemes: eight dark and eight light, and each one's other side in the next picture
// 3-6   the four that are easier to tell apart: the same page before and after, in full color and as those eyes see it (paint.js's own numbers)
// 7     a site changed all the way: colors, menu, Dashboard, player card        8, 9  the panel behind the palette, and the page
// The numbers are the site's of the day. The players' photos belong to the NHL and are not kept in the repository: everybody shows
// initials here (the site's own setting). The team is only an example, and stays the same one: the folder is public. Nothing is asked from the internet. Every file stays under 900 kB.
'use strict';
const kit = require('../test/page_kit'), { execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const ARG = process.argv.slice(2), OUT = path.resolve(ARG[0] || 'color-pictures'), ONLY = ARG[1] || '', want = (n) => !ONLY || ONLY.split(',').includes(String(n));
const ROOT = path.resolve(process.env.DP_ROOT || path.resolve(__dirname, '../..')), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'color-pictures-'));
// what is dark in the first sheet is light in the second
const A = ['', 'midnight', 'eggplant', 'cobalt', 'spruce', 'twilight', 'pit', 'sjs'], B = ['paper', 'butter', 'mint', 'bubblegum', 'pumpkin', 'bluesky', 'tor', 'goallight'];
const SMALL = `import sys, os
from PIL import Image
f, o = sys.argv[1:3]; im = Image.open(f).convert('RGB'); q = 90
while True:
    im.save(o, quality=q, subsampling=0, optimize=True)
    if os.path.getsize(o) < 900000 or q < 50: break
    q -= 6
print(os.path.basename(o), im.size, os.path.getsize(o) // 1000, 'kB')`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const browser = await chromium.launch(); let n = 0;
  const open = async (o) => {
    const ctx = await browser.newContext(Object.assign(o.phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: o.w || 1366, height: o.h || 860 } }, { deviceScaleFactor: o.d || 1, timezoneId: 'America/New_York' }));
    const keep = Object.assign({ team: 'ROO', theme: 'dark', look: {}, newlook: { fresh: 1 }, tourSeen: true }, o.keep); keep.look = Object.assign({ pics: 'i' }, keep.look);
    await ctx.addInitScript((k) => { try { Object.keys(k).forEach((x) => { if (localStorage.getItem('dp_' + x) === null) localStorage.setItem('dp_' + x, JSON.stringify(k[x])); }); } catch (e) { /* a page without storage */ } }, keep);
    await ctx.route(/^https?:/, (r) => r.abort()); const page = await ctx.newPage(); page.on('pageerror', (e) => { console.error('error on the page:', e.message); process.exitCode = 1; });
    await page.goto('file://' + path.join(ROOT, 'index.html') + '#/' + (o.route || 'home')); await page.waitForFunction(() => window.DP && DP.E && DP.lookUi && document.querySelector('#main .foot'), null, { timeout: 30000 }); await kit.settle(page, 30000).catch(() => {}); return page;
  };
  const wear = async (page, k, th) => { await page.evaluate(([k, th]) => { const S = DP.U.store; S.set('look', Object.assign({ pics: 'i' }, k ? { scheme: k } : {})); S.set('theme', th); DP.applyLook(); DP.render(); scrollTo(0, 0); }, [k, th]); await kit.settle(page, 30000).catch(() => {}); await page.waitForTimeout(250); };
  const snap = async (page, o) => { const f = path.join(TMP, ++n + '.png'); await page.screenshot(Object.assign({ path: f }, o)); return 'file://' + f; };
  const names = async (page) => page.evaluate(() => { const o = {}; DP.lookUi.groups().forEach((g) => g[2].forEach((x) => { o[x[0]] = [x[1], g[0] === 'nhl' ? ' · NHL club' : '']; })); return o; });
  // a sheet: a title, and the pictures with their names
  const sheet = async (file, width, title, html) => {
    const ctx = await browser.newContext({ viewport: { width, height: 800 } }), p = await ctx.newPage(), f = path.join(TMP, 'sheet.html');
    const eyes = execFileSync('node', ['-e', 'const P = require(process.argv[1]); console.log(JSON.stringify((P.EYES || P.PAINT.EYES)))', path.join(ROOT, 'assets/js/paint.js')]).toString(), M = JSON.parse(eyes);
    fs.writeFileSync(f, '<!doctype html><meta charset="utf-8"><style>body{margin:0;padding:26px 28px 30px;background:#e9ebef;color:#14171c;font:20px/1.4 system-ui,"DejaVu Sans",sans-serif}h1{font-size:32px;line-height:1.2;margin:0 0 18px}h2{font-size:24px;margin:26px 0 10px}h2 small{font-weight:400;font-size:20px;color:#4a505a}.g{display:grid;grid-template-columns:1fr 1fr;gap:20px 22px}figure{margin:0}figcaption{font-weight:700;margin:0 0 6px;font-size:22px}figcaption span{font-weight:400;color:#4a505a}img{display:block;width:100%;border-radius:10px;box-shadow:0 1px 3px #0006}</style>' +
      '<svg width="0" height="0" style="position:absolute">' + Object.keys(M).map((k) => '<filter id="' + k + '"><feColorMatrix values="' + M[k].map((r) => r.join(' ') + ' 0 0').join(' ') + ' 0 0 0 1 0"/></filter>').join('') + '</svg><h1>' + title + '</h1>' + html);
    await p.goto('file://' + f); await p.evaluate(() => Promise.all([...document.images].map((x) => x.decode()))); const raw = path.join(TMP, 'sheet.png'); await p.screenshot({ path: raw, fullPage: true }); await ctx.close();
    console.log(execFileSync('python3', ['-c', SMALL, raw, path.join(OUT, file + '.jpg')]).toString().trim());
  };
  const fig = (src, cap, more, style) => '<figure>' + (cap ? '<figcaption>' + cap + (more ? ' <span>' + more + '</span>' : '') + '</figcaption>' : '') + '<img src="' + src + '"' + (style ? ' style="' + style + '"' : '') + '></figure>';

  for (const [i, file, route, title, flip] of [[1, '1-dashboard-in-16-schemes', 'home', 'The Dashboard in 16 of the 90 color schemes', false], [2, '2-players-in-the-same-16', 'players', 'The Players page in the same 16, dark and light swapped', true]]) if (want(i)) {
    const page = await open({ route, w: 1280, h: 800 }), N = await names(page); let h = '<div class="g">';
    for (let k = 0; k < 8; k++) for (const [s, th] of [[A[k], flip ? 'light' : 'dark'], [B[k], flip ? 'dark' : 'light']]) { await wear(page, s, th); h += fig(await snap(page), N[s][0], '· ' + th + (s ? N[s][1] : ', as it is today')); }
    await page.context().close(); await sheet(file, 1500, title, h + '</div>');
  }

  const FOUR = [[3, 'rg', 'deutan', '3-red-green', 'Red-green', 'as an eye with the most common color blindness sees it'], [4, 'by', 'tritan', '4-blue-yellow', 'Blue-yellow', 'as an eye that mixes up blue and yellow sees it'], [5, 'any', 'none', '5-light-and-dark', 'Light and dark', 'as an eye that sees no colors sees it'], [6, 'high', '', '6-high-contrast', 'High contrast', '']].filter((x) => want(x[0]));
  if (FOUR.length) {
    const page = await open({ route: 'schedule?tab=opp', w: 1040, h: 1000 }), was = {};
    const main = async () => { const b = await page.evaluate(() => { const r = document.querySelector('#main').getBoundingClientRect(), y = document.querySelector('#main h1').getBoundingClientRect().top - 14; return { x: r.left, y, width: r.width, height: 760 }; }); return snap(page, { clip: b }); };
    for (const [, k, eye, file, name, sees] of FOUR) { let h = '';
      for (const th of eye ? ['dark'] : ['dark', 'light']) { if (!was[th]) { await wear(page, '', th); was[th] = await main(); } await wear(page, k, th); const now = await main();
        h += '<h2>' + (eye ? 'In full color' : th === 'dark' ? 'Dark' : 'Light') + '</h2><div class="g">' + fig(was[th], 'Before') + fig(now, 'After', '· ' + name) + '</div>';
        if (eye) h += '<h2>The same two <small>' + sees + '</small></h2><div class="g">' + fig(was[th], 'Before', '', 'filter:url(#' + eye + ')') + fig(now, 'After', '· ' + name, 'filter:url(#' + eye + ')') + '</div>'; }
      await sheet(file, 1500, 'Easier to tell apart: ' + name, h); }
    await page.context().close();
  }

  if (want(7)) {
    const keep = { theme: 'light', look: { scheme: 'bubblegum', page: '#fdf3e3', menu: '#5b2a86', accent: '#b3261e' }, menu: { hide: ['h:prospects', 'h:league', 'x:guide', 'x:went'], order: ['trades', 'myteam', 'home'] }, favs: ['matchup', 'finder', 'players'], dash: { o: ['board', 'activity', 'week', 'tiles', 'news', 'since'], h: ['since', 'news'] }, tabs: ['finder', 'matchup', 'live', 'team'], cardLook: 'hockey' };
    const dull = await open({ route: 'home' }), a = await snap(dull); await dull.context().close(); const page = await open({ route: 'home', keep }), b = await snap(page); await page.context().close(); const ph = await open({ route: 'home', phone: true, keep, d: 2 }), c = await snap(ph); await ph.evaluate(() => { const p = DP.E.rosters['ROO'].filter((x) => x.r && !x.G).sort((x, y) => y.DV - x.DV)[0]; DP.quickView(p.id); }); await ph.waitForTimeout(700); const d = await snap(ph); await ph.context().close();
    await sheet('7-changed-all-the-way', 1500, 'One manager\'s site, changed all the way', '<h2 style="margin-top:0">Today</h2>' + fig(a) + '<h2>Theirs <small>own background, menu and accent, a shorter menu with favorites on top, the Dashboard with the league first</small></h2>' + fig(b) + '<h2>Their phone <small>other tabs at the bottom, another player card</small></h2><div class="g">' + fig(c) + fig(d) + '</div>');
  }
  if (want(8)) {
    const page = await open({ route: 'home' }); await page.click('#themebtn'); await page.waitForSelector('.pal-b'); await page.waitForTimeout(400); const a = await snap(page); await page.click('.pal-b [data-set="scheme"][data-v="eggplant"]'); await page.waitForTimeout(700); const b = await snap(page); await page.context().close();
    const ph = await open({ route: 'home', phone: true, d: 2 }); await ph.click('#themebtn'); await ph.waitForSelector('.pal-b'); await ph.waitForTimeout(500); const c = await snap(ph); await ph.click('.pal-b [data-set="scheme"][data-v="mint"]'); await ph.click('.pal-b [data-set="theme"][data-v="light"]'); await ph.waitForTimeout(700); const d = await snap(ph); await ph.context().close();
    await sheet('8-the-palette', 1500, 'The palette at the top right, on every page', fig(a, 'A tap opens it') + '<div style="height:20px"></div>' + fig(b, 'One more, and the site has changed') + '<h2>On a phone</h2><div class="g">' + fig(c) + fig(d) + '</div>');
  }
  if (want(9)) {
    const page = await open({ route: 'yours', h: 1000 }), a = await snap(page); await page.click('[data-schg="nhl"]'); await page.waitForTimeout(500); await page.click('[data-set="scheme"][data-v="tor"]'); await page.waitForTimeout(500); const b = await snap(page); await page.evaluate(() => { DP.lookUi.plain(); document.querySelector('#yo-more').scrollIntoView(); scrollBy(0, -70); }); await page.waitForTimeout(700); const c = await snap(page); await page.context().close();
    await sheet('9-make-it-yours', 1500, 'The page "Make it yours"', fig(a, 'Every scheme as the site in small, dark side and light side') + '<div style="height:20px"></div>' + fig(b, 'The 32 NHL clubs, one of them on') + '<div style="height:20px"></div>' + fig(c, 'What else can be changed, as you have it now, with one button each'));
  }
  await browser.close(); fs.rmSync(TMP, { recursive: true, force: true });
})().catch((e) => { console.error(e); process.exit(1); });
