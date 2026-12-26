// Pictures of the site in Safari's (webkit) or Firefox's engine, to look at: what a check can't tell is whether a page looks right.
//   node tools/test/eyes.js webkit <folder>        phones, a tablet and a laptop; GitHub does it on every push to staging (site-checks.yml, "pictures-webkit")
//   node tools/test/eyes.js chromium <folder> card one engine, only the pictures whose name has "card" in it
// It fails nothing and says what went wrong in a picture's stead. The site itself is served from here, with NHL.com's player photos.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { settle } = require('./page_kit'), PW = require(process.env.PW_PATH || 'playwright'), ROOT = path.resolve(process.env.DP_ROOT || path.join(__dirname, '..', '..'));
const [engine, out, only] = process.argv.slice(2);
if (!PW[engine] || !out) { console.error('node tools/test/eyes.js webkit|firefox|chromium <folder> [part of a name]'); process.exit(2); }
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => { const f = path.join(ROOT, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/\/$/, '/index.html')); fs.readFile(f, (e, b) => { if (e || !f.startsWith(ROOT)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); });
const tab = (n) => async (p) => { await p.click('#modal-bg [role=tab] >> nth=' + n); };
const card = async (p) => { await p.evaluate(() => DP.quickView(DP.E.rosters.ROO.filter((x) => x.r && !x.G).sort((a, b) => b.dv - a.dv)[0].id)); await p.waitForSelector('#modal-bg .modal'); };
const goalie = async (p) => { await p.evaluate(() => DP.quickView(DP.E.rosters.ROO.filter((x) => x.G)[0].id)); await p.waitForSelector('#modal-bg .modal'); };
const deal = async (p) => { await p.evaluate(() => { const E = DP.E, t = (k, n) => E.rosters[k].filter((x) => x.r).sort((a, b) => b.dv - a.dv)[n].id; location.hash = '#/trade?a=p:' + t('ROO', 4) + '>SPG|p:' + t('SPG', 5) + '>ROO'; }); };
const menu = async (p) => { await p.click('#menubtn, [aria-label*="enu"]'); }, palette = async (p) => { await p.click('#themebtn'); };
const practice = async (p) => { await p.locator('#aur-pf button').last().click(); await p.waitForFunction(() => DP.AU && DP.AU.v && DP.AU.live === 'practice', null, { timeout: 15000 }); await p.evaluate(() => { location.hash = '#/auction-room'; }); await p.waitForTimeout(3500); };
// name, address, what to do there, how much of it (in screens)
const PHONE = [['home', 'home', null, 2.5], ['menu', 'home', menu], ['palette', 'home', palette], ['team', 'team', null, 2.5], ['live', 'live', null, 2.5], ['matchup', 'matchup', null, 2.5], ['players', 'players', null, 1.5], ['card', 'players', card], ['card-contract', 'players', async (p) => { await card(p); await tab(1)(p); }],
  ['card-lately', 'players', async (p) => { await card(p); await tab(2)(p); }], ['card-goalie', 'players', goalie], ['finder', 'finder', null, 2.5], ['trade', 'trade', deal, 2.5], ['wjc', 'wjc', null, 2.5], ['yours', 'yours', null, 2.5], ['playoffs', 'playoffs', null, 2], ['rankings', 'rankings', null, 2], ['settings', 'settings', null, 2.5], ['auction', 'auction-setup?practice=1', practice, 1.5], ['rooms', 'try-rooms', null, 2]];
const DESK = [['home', 'home'], ['live', 'live'], ['card', 'players', card], ['finder', 'finder'], ['trade', 'trade', deal], ['wjc', 'wjc'], ['yours', 'yours'], ['auction', 'auction-setup?practice=1', practice], ['rooms', 'try-rooms']];
const D = PW.devices, noMob = (d) => { const x = Object.assign({}, d); delete x.defaultBrowserType; if (engine === 'firefox') delete x.isMobile; return x; };
const SETS = [['phone', noMob(D['iPhone 14']), PHONE, 'dark'], ['phone-light', noMob(D['iPhone 14']), PHONE.filter((x) => /^(home|card|live|trade|menu|wjc)$/.test(x[0])), 'light'], ['small-phone', noMob(D['iPhone SE']), PHONE.filter((x) => /^(home|card|trade|live|auction)$/.test(x[0])), 'dark'],
  ['tablet', noMob(D['iPad Mini']), DESK.filter((x) => /^(home|trade|auction|card)$/.test(x[0])), 'dark'], ['laptop', { viewport: { width: 1440, height: 860 } }, DESK, 'dark']];
(async () => {
  fs.mkdirSync(out, { recursive: true }); await new Promise((f) => server.listen(0, '127.0.0.1', f)); const at = 'http://127.0.0.1:' + server.address().port + '/', b = await PW[engine].launch(); let n = 0, bad = 0;
  for (const [set, dev, list, theme] of SETS) {
    const L = list.filter((x) => !only || (set + '-' + x[0]).includes(only)); if (!L.length) continue;
    const ctx = await b.newContext(Object.assign({}, dev, { deviceScaleFactor: 1 })); await ctx.addInitScript((t) => { try { localStorage.setItem('dp_aur_link', '1'); localStorage.setItem('dp_team', '"ROO"'); localStorage.setItem('dp_theme', JSON.stringify(t)); } catch (e) { /* no storage */ } }, theme);
    for (const [name, to, act, screens] of L) {
      const p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); const f = path.join(out, set + '-' + name + '.jpg');
      try {
        await p.goto(at + '#/' + to); await p.waitForFunction(() => window.DP && DP.E && DP.E.rosters && document.querySelector('#main .foot'), null, { timeout: 30000 });
        if (act) await act(p); await settle(p, 15000); await p.waitForTimeout(700);
        const v = p.viewportSize(), h = await p.evaluate(() => document.documentElement.scrollHeight); if (screens) await p.setViewportSize({ width: v.width, height: Math.min(h, Math.round(v.height * screens)) }); await p.waitForTimeout(150);
        await p.screenshot({ path: f, type: 'jpeg', quality: 78 }); n++;
      } catch (e) { errs.push(e.message.split('\n')[0]); }
      if (errs.length) { bad++; console.log(set + '-' + name + ': ' + errs.slice(0, 2).join(' | ').slice(0, 300)); } await p.close();
    }
    await ctx.close().catch(() => {});
  }
  await b.close(); server.close(); console.log(n + ' pictures in ' + out + (bad ? ', ' + bad + ' with something to say (above)' : ''));
})();
