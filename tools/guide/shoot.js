// Screenshots for the league guide (tools/guide/build_guide.py runs this).
//   node tools/guide/shoot.js <outdir> [names...]     needs Playwright (PW_PATH to point at it)
// Every picture is one card of the site as it stands in this checkout, at a phone's width, cut to its first `h` pixels. Player
// photos come from the NHL; nothing else is fetched. facts.json holds what the guide's text takes from the site: the rules, the
// dates and the list of pages that moved.
const kit = require('../test/page_kit');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path');
const OUT = path.resolve(process.argv[2] || 'shots'), ONLY = process.argv.slice(3);
const URL0 = 'file://' + path.join(path.resolve(__dirname, '../..'), 'index.html');
const card = (t) => `[...document.querySelectorAll('#main .card')].find((c) => { const h = c.querySelector('h2,h3'); return h && h.textContent.includes(${JSON.stringify(t)}); })`;
const el = (s) => `document.querySelector(${JSON.stringify(s)})`;

// two players of about the same trade value on two teams, for a trade that looks like one
const fair = (p) => p.evaluate(() => {
  const E = DP.E, top = (t) => E.P.filter((x) => x.gm === t && x.ct !== 'MNR' && !x.G).map((x) => ({ id: x.id, v: E.assetValue({ t: 'p', p: x }) || E.assetValue({ p: x }) || x.DV })).sort((a, b) => b.v - a.v).slice(1, 9);
  let best = null;
  top('BHHC').forEach((a) => top('SPG').forEach((b) => { const d = Math.abs(a.v - b.v); if (!best || d < best.d) best = { d, a: a.id, b: b.id }; }));
  return 'trade?t=BHHC,SPG&a=' + encodeURIComponent('p:' + best.a + '>SPG|p:' + best.b + '>BHHC');
});
// [name, team, route (a function of the page for one that needs live data), the element (an expression), { h: most pixels of it,
//  y: start this far down, act: something to do first }]
const SHOTS = [
  ['today', 'BULLIES', 'home', card('What needs me today'), { h: 397 }],
  ['menu', 'BULLIES', 'home', el('.tabbar'), {}],
  ['lineup', 'BULLIES', 'team?view=week', el('#tj-lineup'), { h: 252 }],
  ['matchup', 'CGN', 'matchup', card('Category by category'), { h: 331, y: 100 }],
  ['pickup', 'CGN', 'pickup', card('Best adds'), { h: 243 }],
  ['live', 'CGN', 'live', el('#main .card'), { h: 352 }],
  ['race', 'CGN', 'race', el('#rc-cheer-card'), { h: 334, act: async (p) => { // the team with the most at stake this week
    const n = await p.$$eval('#rc-cheer-card select option', (o) => o.map((x) => x.value)); let best = [-1, n[0]];
    for (const v of n) { // "Playoff odds 48%: 66% with a win over X, 41% with a loss."
      await p.selectOption('#rc-cheer-card select', v); await p.waitForFunction(() => / with a loss| all but /.test(document.querySelector('#rc-cheer-card').innerText), null, { timeout: 20000 }); await kit.settle(p, 9000);
      const k = await p.$eval('#rc-cheer-card', (e) => (e.innerText.match(/([\d.]+)% with a win.*?([\d.]+)% with a loss/) || []).slice(1).map(Number)); if (k.length && k[0] - k[1] > best[0]) best = [k[0] - k[1], v];
    }
    await p.selectOption('#rc-cheer-card select', best[1]); await p.waitForFunction(() => / with a loss/.test(document.querySelector('#rc-cheer-card').innerText), null, { timeout: 20000 });
  } }],
  ['season', 'CGN', 'records?view=review', el('#yr-moments'), { h: 265 }],
  ['trade', 'BHHC', fair, card('Market value'), { h: 260 }],
  // (short, look: only for the picture for the group chat, build_news_card.py)
  ['short', 'BHHC', fair, el('.tr-short'), { h: 420 }],
  ['look', 'CGN', 'settings', card('Look'), { h: 420 }],
  ['values', 'CGN', 'values', el('#main .twrap, #main table'), { h: 279 }],
  ['movers', 'CGN', 'movers', card('Risers'), { h: 268 }],
  ['players', 'CGN', 'players', el('#main .twrap, #main table'), { h: 264 }],
  ['quick', 'CGN', 'players', el('#modal-body'), { h: 401, act: (p) => p.evaluate(() => DP.quickView(DP.E.P.find((x) => x.n === 'Lane Hutson' && x.gm).id)) }],
  ['radar', 'CGN', 'radar', card('Risers'), { h: 318 }],
  ['draftday', 'CGN', 'draft?tab=day', el('#dd-top'), { h: 304 }],
  ['cap', 'CGN', 'cap', card('Team cap by season'), { h: 385 }],
  ['calls', 'CGN', 'offseason', el('#pl-calls'), { h: 390 }],
  ['aplan', 'CGN', 'offseason?tab=auction', card('Plan for'), { h: 335, y: 132 }],
  ['settings', 'CGN', 'settings', card('Look'), { h: 290 }],
  ['mypage', 'CGN', 'mypage', el('#main .card.mw'), {}],
  ['words', 'CGN', 'home', el('#gresults'), { h: 300, act: async (p) => { await p.click('#gsearch'); await p.fill('#gsearch', 'what is dead cap'); } }]
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch(), photos = {};
  const open = async (team) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', timezoneId: 'America/New_York' });
    await ctx.addInitScript((t) => { try { localStorage.setItem('dp_team', JSON.stringify(t)); localStorage.setItem('dp_newsTop', '"*"'); } catch (e) {} }, team);
    await ctx.route(/^https?:/, (r) => r.abort());
    await ctx.route('https://assets.nhle.com/**', (r) => {
      const u = r.request().url();
      try { photos[u] = photos[u] || execFileSync('curl', ['-sSf', '--max-time', '20', u], { maxBuffer: 1e8 }); r.fulfill({ status: 200, contentType: /\.svg/.test(u) ? 'image/svg+xml' : 'image/png', body: photos[u] }); } catch (e) { r.abort(); }
    });
    const page = await ctx.newPage(); await page.goto(URL0 + '#/rules'); await page.waitForFunction(() => window.DP && DP.E && DP.E.P && document.querySelector('#main .foot'));
    return page;
  };
  const pages = {};
  if (!ONLY.length || ONLY.includes('facts')) {
    const p = pages.CGN = await open('CGN'); await kit.go(p, 'tour', 9000);
    fs.writeFileSync(path.join(OUT, 'facts.json'), JSON.stringify(await p.evaluate(() => {
      const E = DP.E, R = E.RULES, year = Object.keys(R.bands).filter((y) => +y <= E.Y0 + 1).sort().pop();
      return { season: DP.sy(0), y0: E.Y0, rules: R, bands: R.bands[year].bands, caps: [0, 1, 2].map((k) => [DP.sy(k), E.capY(k)]), gmin: E.gMinLabel(), weeks: DP.meta.weeks, playoffs: DP.meta.playoffs, 
        // every page's names (its own and its tab's), so that the guide can't name or link one that isn't there
        names: (() => { const o = {}; DP.NAV.forEach((g) => g[1].forEach((x) => { (o[x[0]] = o[x[0]] || []).push(x[2]); })); DP.HUBS.forEach((h) => h[3].forEach((t) => t[1].forEach((x) => { (o[x] = o[x] || []).push(t[0]); }))); return o; })(),
        moved: [...document.querySelectorAll('#tour-went .went li')].map((l) => { const a = l.querySelector('a'); return [l.firstElementChild.textContent.trim(), a.textContent.trim(), !!l.querySelector('.faint')]; }) };
    })));
  }
  for (const [name, team, route, what, o] of SHOTS) {
    if (ONLY.length && !ONLY.includes(name)) continue;
    const p = pages[team] = pages[team] || await open(team), r = typeof route === 'function' ? await route(p) : route;
    const stuck = await kit.go(p, r, 20000); if (stuck) console.log('  ! ' + name + ': ' + stuck);
    if (o.act) { await o.act(p); await kit.settle(p, 5000); }
    await p.waitForTimeout(600);
    const h = await p.evaluateHandle(what), e = h.asElement();
    if (!e) { console.log('  ! ' + name + ': not on the page'); process.exitCode = 1; continue; }
    // the bars that stay on screen don't belong in a picture
    await p.evaluate((x) => document.querySelectorAll('body *').forEach((n) => { const c = getComputedStyle(n).position; if ((c === 'fixed' || c === 'sticky') && !n.contains(x) && !x.contains(n)) { n.dataset.v = n.style.visibility; n.style.visibility = 'hidden'; } }), e);
    await e.evaluate((n, y) => window.scrollTo(0, n.getBoundingClientRect().top + scrollY + y - 90), o.y || 0);
    await e.evaluate(async (n) => { let last = '', same = 0; for (let i = 0; i < 40 && same < 4; i++) { const q = n.getBoundingClientRect(), k = [q.top + scrollY, q.height].join(); same = k === last ? same + 1 : 0; last = k; await new Promise((r) => setTimeout(r, 120)); } }); // photos and late cards push it down
    const b = await e.evaluate((n) => { const q = n.getBoundingClientRect(); return { x: q.left, y: q.top, w: q.width, h: q.height }; });
    const y = o.y || 0, c = { x: Math.max(0, b.x), y: b.y + y, width: Math.min(390, b.w), height: Math.min(b.h - y, o.h || 1e5) };
    await p.screenshot({ path: path.join(OUT, name + '.png'), clip: c });
    await p.evaluate(() => document.querySelectorAll('[data-v]').forEach((n) => { n.style.visibility = n.dataset.v; delete n.dataset.v; }));
    console.log('shot', name, Math.round(c.width) + 'x' + Math.round(c.height), 'of', Math.round(b.h));
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
