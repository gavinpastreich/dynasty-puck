// Answers the site's own questions (ui.ask in assets/js/ui.js) the way page.on('dialog') answers a browser's confirm() and prompt():
//   const onAsk = require('./ask_kit');
//   onAsk(page, (d) => { said.push(d.message()); d.accept(); });        // d.type(), d.message(), d.defaultValue(), d.accept(text), d.dismiss()
// The buttons are really clicked, a moment later, since the site ignores the second tap of a double tap. Call it before the page
// is opened; the browser's own pop-ups go to the same function.
// And it keeps the league's own live roster feed out: a real trade made since the nightly data (December 24, 2026: six players) put other
// players on the page than in the auction the check had set up. (The feed has its own check, live_fx_check.js.)
// And the auction room opens as the draft room, whatever arrangement the league has set as everybody's ("auctionLayout" in config/league.json):
// that is the room the checks know their way around in. (auction_ownroom_browser_check.js sets one after this.)
'use strict';
const quiet = new WeakSet();
module.exports = function (pg, fn) {
  const c = pg.context(); if (!quiet.has(c)) {
    quiet.add(c); c.route(/\/live-data\//, (r) => r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, body: '' })).catch(() => {});
    c.addInitScript(() => { let m; const D = window.DP = window.DP || {}; Object.defineProperty(D, 'meta', { configurable: true, enumerable: true, get: () => m, set: (x) => { if (x) delete x.auctionLayout; m = x; } }); }).catch(() => {});
    // DP_WIDE=1: in a font wider than most phones' own, as on GitHub's machines (page_kit.js does the same for its pages)
    if (process.env.DP_WIDE) c.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'body, body * { font-family: "DejaVu Sans", Verdana, sans-serif !important; }'; document.head.appendChild(s); })).catch(() => {});
  }
  pg.on('dialog', fn);
  pg.exposeFunction('__ask', (q) => new Promise((done) => fn({
    type: () => q.def === null ? 'confirm' : 'prompt', message: () => q.text, defaultValue: () => q.def || '',
    accept: (v) => { done({ v: v === undefined ? q.def : v }); return Promise.resolve(); }, dismiss: () => { done(null); return Promise.resolve(); },
  }))).catch(() => {});
  pg.addInitScript(() => {
    const seen = async (n) => {
      const i = n.querySelector('input'), t0 = Date.now(), say = (s) => (n.querySelector(s) || {}).textContent || '', r = await window.__ask({ text: [say('h2'), say('p')].filter(Boolean).join('\n'), def: i ? i.value : null });
      await new Promise((f) => setTimeout(f, Math.max(0, 330 - (Date.now() - t0)))); if (!n.open) return;
      if (r && i && r.v !== null) i.value = r.v; n.querySelector(r ? '[value="ok"]' : '[value="no"]').click();
    };
    new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeName === 'DIALOG' && n.classList.contains('ask')) setTimeout(() => seen(n), 0); }))).observe(document, { childList: true, subtree: true });
  }).catch(() => {});
};
