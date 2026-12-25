// node tools/test/blocked_check.js   (needs Playwright; about a minute)
// Browsers that hold something back, as privacy settings and add-ons do: "drawing" no canvas, no notifications, no clipboard, no share sheet, no
// service worker; "storage" nothing can be kept, reading it throws. Every page opens without an error and says something, and so do the search, a
// player's card, the colors, a picture to share and the auction board with players up (found December 25 without a canvas: the search box broke off, and so did a page of "Build your room"
// as soon as a number of columns was chosen)
'use strict';
const K = require('./page_kit'); let bad = 0, good = 0; const ok = (c, what, x) => { if (c) good++; else { bad++; console.log('  ✗ ' + what + (x === undefined ? '' : ': ' + JSON.stringify(x).slice(0, 300))); } };
const DRAWING = () => {
  window.HTMLCanvasElement.prototype.getContext = () => null; delete window.Notification;
  for (const k of ['clipboard', 'share', 'canShare', 'serviceWorker']) try { Object.defineProperty(Navigator.prototype, k, { value: undefined, configurable: true }); } catch (e) { /* not in this browser */ }
};
const STORAGE = () => { for (const k of ['localStorage', 'sessionStorage', 'indexedDB']) Object.defineProperty(window, k, { configurable: true, get() { throw new DOMException('The operation is insecure.', 'SecurityError'); } }); };

(async () => {
  const t0 = Date.now(), browser = await K.chromium.launch(), only = process.argv[2];
  for (const [what, block] of [['drawing', DRAWING], ['storage', STORAGE]]) {
    if (only && only !== what) continue;
    const S = await K.open({ browser, team: 'ROO' }), old = S.page, page = await S.ctx.newPage(), errs = []; let at = 'the start'; await old.close();
    page.on('pageerror', (e) => errs.push(at + ': ' + e.message.slice(0, 160))); page.on('dialog', (d) => d.accept().catch(() => {}));
    await page.addInitScript(block); await page.goto(K.URL0 + '#/home'); await page.waitForFunction(() => window.DP && DP.E && DP.E.P && document.querySelector('#main .foot'), null, { timeout: 20000 });
    const blocked = await page.evaluate((w) => { try { return w === 'drawing' ? document.createElement('canvas').getContext('2d') === null && !('Notification' in window) : !window.localStorage; } catch (e) { return true; } }, what); ok(blocked, what + ': it is really blocked');
    for (const r of await K.routes(page)) { at = r; const stuck = await K.go(page, r, 9000), n = await page.evaluate(() => document.getElementById('main').innerText.trim().length); ok(!stuck && n > 60, what + ', ' + r + ': the page is there', [stuck, n]); }
    // the search box, a card, the colors, a picture to share
    at = 'the search'; await K.go(page, 'home'); await page.click('#gsearch'); await page.keyboard.type('mcdavid'); await page.waitForTimeout(250); ok(await page.evaluate(() => /Connor McDavid/.test((document.querySelector('.ac-list') || document.body).innerText)), what + ': the search finds a player');
    at = 'a card'; await page.keyboard.press('Escape'); ok(await page.evaluate(() => { const p = DP.E.P.find((x) => x.n === 'Connor McDavid'); DP.quickView(p.id); return /McDavid/.test(document.querySelector('#modal-bg.open').innerText); }), what + ': a player\'s card');
    at = 'the colors'; await page.evaluate(() => DP.ui.closeModal(true)); await page.click('#themebtn'); await page.waitForTimeout(150); ok(await page.$('.pal-b [data-v]') !== null, what + ': the colors'); await page.click('.pal-b [data-v="pine"]'); await page.waitForTimeout(150);
    // an auction: a practice one, started, with players up
    at = 'the auction'; await K.go(page, 'auction-setup?practice=1'); await page.waitForSelector('#aur-pf button', { timeout: 8000 });
    await page.click('#aur-pf button.primary, #aur-pf button'); await page.evaluate(() => { location.hash = '#/auction-room'; }); const up = await page.waitForFunction(() => document.querySelectorAll('#main [data-l], #main .aur-lot').length > 0, null, { timeout: 25000 }).then(() => true, () => false);
    ok(up, what + ': players on the auction board', await page.evaluate(() => document.getElementById('main').innerText.slice(0, 200)));
    for (const v of ['mine&l=R262C262b038d038C250c050n0', 'mine&l=C260b140a4', 'mine&l=R240a040C340b030c030d0']) { at = 'the auction, ' + v; await page.evaluate((v) => { location.hash = '#/auction-room?layout=' + v; }, v); await page.waitForTimeout(500); ok(await page.evaluate(() => document.getElementById('main').innerText.trim().length > 120 && document.querySelectorAll('#main [data-l]').length > 0), what + ': ' + at + ': players on it'); }
    // "Build your room" with cards of a chosen width: it measures the letters
    for (const l of ['C260b140a43', 'R262a043b130']) { at = 'try-rooms, ' + l; await K.go(page, 'try-rooms?l=' + l); await page.waitForTimeout(300); ok(await page.evaluate(() => document.querySelectorAll('#main .rb-row, #main .rb-cards, #main .rb-tv').length > 0), what + ', ' + at + ': cards'); }
    ok(!errs.length, what + ': no errors', [...new Set(errs)].slice(0, 6)); await S.ctx.close();
  }
  await browser.close(); console.log((bad ? '❌ ' + bad + ' of ' + (good + bad) + ' failed' : '✅ ' + good + ' checks: browsers that hold something back') + ' (' + Math.round((Date.now() - t0) / 1000) + ' s)'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
