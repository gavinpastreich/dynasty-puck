/* The picture a chat shows under a link to the site (index.html, og:image): assets/link-card.jpg, 1200 x 630, from this checkout's own screens.
   The colors page, and a player's card with his initials (the photos belong to the NHL: none in a file of ours).
     node tools/guide/build_link_card.js [out.jpg]        (needs Playwright: PW_PATH to point at it) */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const kit = require('../test/page_kit');
const ROOT = path.join(__dirname, '..', '..'), out = path.resolve(process.argv[2] || path.join(ROOT, 'assets', 'link-card.jpg'));
(async () => {
  const b = await chromium.launch(), T = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-link-'));
  const shot = async (name, w, h, hash, then) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await c.addInitScript(() => { const k = { tourSeen: true, newlook: { fresh: 1 }, look: { pics: 'i' } }; Object.keys(k).forEach((x) => localStorage.setItem('dp_' + x, JSON.stringify(k[x]))); });
    await c.route(/^https?:/, (r) => r.abort());
    const p = await c.newPage(); await p.goto(kit.URL0 + '#/' + hash); await p.waitForFunction(() => window.DP && DP.E && DP.E.P && document.querySelector('#main .foot'), null, { timeout: 20000 }); await kit.settle(p, 9000); if (then) await then(p); await p.screenshot({ path: path.join(T, name + '.png') }); await c.close();
  };
  await shot('wide', 1060, 820, 'yours', (p) => p.addStyleTag({ content: '#side{visibility:hidden}' }));
  await shot('phone', 390, 800, 'players', async (p) => { await p.locator('#main a.plink').first().click(); await p.waitForTimeout(900); });
  const html = `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;overflow:hidden;position:relative;color:#e6edf3;font:30px/1.3 Inter,"Segoe UI",Roboto,system-ui,sans-serif;background:radial-gradient(760px 420px at 100% 0,#4a2a14,transparent 70%),radial-gradient(620px 420px at 0 100%,#2a2150,transparent 70%),#0d1117}
.l{position:absolute;left:60px;top:64px;width:500px}.l img{width:84px;height:84px;border-radius:20px}h1{font-size:66px;line-height:1.05;letter-spacing:-.025em;margin:28px 0 20px;font-weight:800}
.l p{color:#b6c0cb;font-size:29px;line-height:1.34}.l b{display:inline-block;margin-top:28px;background:#f0883e;color:#14100c;font-size:23px;padding:9px 18px;border-radius:12px}
.w{position:absolute;left:596px;top:52px;width:640px;height:620px;overflow:hidden;border-radius:14px 0 0 0;border:1px solid #30363d;box-shadow:0 24px 70px #000c}.w img{position:absolute;left:-192px;top:-42px;width:880px}.p{position:absolute;left:904px;top:96px;width:262px;border-radius:30px;border:7px solid #21262d;box-shadow:0 20px 60px #000}
</style><div class="w"><img src="file://${T}/wide.png"></div><img class="p" src="file://${T}/phone.png"><div class="l"><img src="file://${ROOT}/assets/icon-512.png"><h1>Dynasty Puck HQ</h1><p>Our league's home base: your week live, trades, cap, prospects. In your own colors.</p><b>14-team Fantrax dynasty league</b></div>`;
  fs.writeFileSync(path.join(T, 'c.html'), html);
  const p = await b.newPage({ viewport: { width: 1200, height: 630 } }); await p.goto('file://' + path.join(T, 'c.html')); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
  await p.screenshot({ path: out, type: 'jpeg', quality: 88 }); await b.close(); fs.rmSync(T, { recursive: true, force: true });
  console.log(path.relative(process.cwd(), out) + ' (' + Math.round(fs.statSync(out).size / 1024) + ' KB)');
})();
