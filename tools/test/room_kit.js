/* The auction room on a wide screen, for the browser checks: a card there has a price and one button; another amount, a private max and every bid
   are in the window a click on the card opens (h.bidModal).
     const R = require('./room_kit');
     await R.open(page, pid) opens that window (the first card without pid)
     await R.type(page, amt) types into it           await R.bid(page, pid, amt) / R.max(page, pid, amt): open, type, press; the same press again when it asks
     await R.shut(page) closes it                    await R.notices(page) opens the line that stands for several notices */
'use strict';
const R = module.exports = {
  async open(pg, pid) {
    const id = await pg.evaluate((p) => { const L = DP.AU.v.lots, x = p ? L.find((l) => l.pid === p || l.id === p) : L.find((l) => l.id === (document.querySelector('.aur-lot[data-l]') || { dataset: {} }).dataset.l) || L[0]; return x && x.id; }, pid || '');
    if (!id) throw new Error('nobody up' + (pid ? ' with ' + pid : ''));
    await pg.click('.aur-lot[data-l="' + id + '"] button[data-bidm]'); await pg.waitForSelector('.aur-bidm[data-l="' + id + '"]'); return id;
  },
  async notices(pg) { await pg.waitForSelector('.adr-nl', { state: 'attached' }); await pg.waitForTimeout(200); if (await pg.$('.adr-nl:not([hidden])[aria-expanded="false"]')) await pg.click('.adr-nl'); },
  type: (pg, amt) => pg.fill('#aur-bma', String(amt)),
  async press(pg, k) { const b = pg.locator(k); await b.click(); await pg.waitForTimeout(550); if (/Tap again/.test(await pg.locator('#aur-bmh').innerText().catch(() => ''))) await b.click(); },
  async bid(pg, pid, amt) { await R.open(pg, pid); await R.type(pg, amt); await R.press(pg, '#aur-bmn'); },
  async max(pg, pid, amt) { await R.open(pg, pid); await R.type(pg, amt); await R.press(pg, '#aur-bmx'); },
  shut: (pg) => pg.evaluate(() => DP.ui.closeModal())
};
