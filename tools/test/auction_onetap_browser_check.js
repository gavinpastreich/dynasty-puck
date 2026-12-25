// One press, one player: in a full room (42 up), after "Bid $1.4M" neither the cursor nor the list may land on another player's
// Bid button, or the next Enter or click is a bid nobody meant (found by a reviewer on December 24, 2026; about 40 s):
//   NODE_PATH=$(npm root -g) node tools/test/auction_onetap_browser_check.js      PORT=8896
// Keyboard, mouse and finger; two quick taps on two players; the queue's arrows; the commissioner without a team; the default
// for the contract calls left, by both of the league's rules.
'use strict';
const { chromium, webkit, firefox } = require(process.env.PW_PATH || 'playwright'), busy = require('./auction_busy.js');
const PORT = +process.env.PORT || 8896, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), t00 = Date.now();
let n = 0, bad = 0; const ok = (c, m, more) => { n++; if (!c) { bad++; console.log('  ✗ ' + m + (more === undefined ? '' : ': ' + JSON.stringify(more).slice(0, 500))); } };
(async () => {
  const B = await busy({ port: PORT, bids: 60 }), E = { chromium, webkit, firefox }[process.env.BROWSER || 'chromium'], br = await E.launch();
  const M = B.teams[B.teams.length - 1]; await B.must('cm', { type: 'cm.team', team: M, spots: 30, budget: 50000, force: 1 });
  const led = async () => (await B.view(M)).lots.filter((l) => l.by === M).map((l) => l.id).sort(), mine = async () => (await B.view('cm')).log.filter((x) => x.t === M && /^(bid|max|lead)/.test(x.k)).length;
  const at = (p) => p.evaluate(() => { const a = document.activeElement, c = a && a.closest('.aur-lot'); return { lot: c ? c.dataset.l : '', bid: a ? a.dataset.quick || '' : '', y: Math.round(scrollY), g: document.querySelector('.adr-scroll') ? Math.round(document.querySelector('.adr-scroll').scrollTop) : 0 }; });
  // a Bid button, far down the list, whose amount another player's has as well
  const choose = (p) => p.evaluate(() => { const L = [...document.querySelectorAll('.aur-lot [data-quick]:not([disabled])')].filter((b) => b.getClientRects().length), T = L.filter((b) => L.some((x) => x.dataset.quick !== b.dataset.quick && x.dataset.amt === b.dataset.amt)), b = T[T.length - 1]; b.closest('.aur-lot').scrollIntoView({ block: 'center' }); return { l: b.dataset.quick, amt: b.dataset.amt }; });
  for (const [name, opt, how] of [['laptop, keyboard', {}, 'key'], ['laptop, mouse', {}, 'mouse'], ['phone, finger', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: E !== firefox }, 'tap']]) {
    if (E === firefox && how === 'tap') delete opt.isMobile;
    const p = await B.page(br, M, opt); await p.waitForSelector('.aur-lot [data-quick]'); await sleep(1700);
    const q = await choose(p); await sleep(1700); const s = '.aur-lot [data-quick="' + q.l + '"][data-amt="' + q.amt + '"]', was = await led(), a0 = await at(p);
    if (how === 'key') { await p.focus(s); await p.keyboard.press('Enter'); } else if (how === 'mouse') await p.click(s); else await p.tap(s);
    await sleep(900); const now = await led(), a1 = await at(p); ok(now.concat(was).filter((x) => !was.includes(x) || !now.includes(x)).every((x) => x === q.l), name + ': the bid went to him, and to nobody else', [q, was, now]);
    ok(!a1.bid || a1.bid === q.l, name + ': the cursor is on no other player\'s Bid button', [q.l, a1]);
    if (how !== 'key') ok(Math.abs(a1.y - a0.y) < 200 && Math.abs(a1.g - a0.g) < 120, name + ': the list stays where it is', [a0, a1]);
    else { const b0 = (await B.view(M)).lots.map((l) => l.id + ':' + l.by + l.bid).join(); await p.keyboard.press('Enter'); await sleep(700); const b1 = (await B.view(M)).lots.filter((l) => !b0.includes(l.id + ':' + l.by + l.bid)).map((l) => l.id); ok(b1.every((x) => x === q.l), name + ': Enter once more bids on nobody else', [q.l, b1]); await p.keyboard.press('Escape'); }
    if (how === 'mouse') {   // two quick presses, on two players
      await sleep(1600); const two = await p.evaluate(() => { const L = [...document.querySelectorAll('.adr-grid .aur-lot [data-quick]:not([disabled])')].filter((b) => { const r = b.getBoundingClientRect(); return r.top > 140 && r.bottom < innerHeight - 120 && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === b; }); return L.slice(0, 2).map((b) => b.dataset.quick); });
      const w0 = await led(), b0 = new Map((await B.view(M)).lots.map((l) => [l.id, l.bid])); await p.evaluate((x) => { x.forEach((l) => document.querySelector('.adr-grid .aur-lot [data-quick="' + l + '"]').click()); }, two); await sleep(800);
      const up = (await B.view(M)).lots.filter((l) => b0.get(l.id) !== l.bid).map((l) => l.id); ok(two.length === 2 && up.join() === two[0], name + ': two quick taps on two players are one bid', [two, up, w0]); ok(/Tap again/.test(await p.textContent('.toast').catch(() => '')), name + ': and the second one says so');
    }
    if (how === 'mouse') {   // his card changes while the button is held down (somebody else bids on him): the press still counts, and the room catches up right after it
      await sleep(1600); const X = await p.evaluate(() => { const v = DP.AU.v, me = DP.AU.me().t, b = [...document.querySelectorAll('.adr-grid .aur-lot [data-bidm], .adr-grid .aur-lot [data-want]')].filter((x) => { const r = x.getBoundingClientRect(); return r.width && r.top > 140 && r.bottom < innerHeight - 120 && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) && x.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); })[0], l = b && v.lots.find((x) => x.id === b.closest('.aur-lot').dataset.l), r = b && b.getBoundingClientRect(); window._down = b; return b && { id: l.id, by: l.by, bid: l.bid, me, x: r.left + r.width / 2, y: r.top + r.height / 2, want: b.dataset.want || '' }; });
      const T = B.teams.find((t) => t !== X.by && t !== M), hit = p.evaluate(() => new Promise((f) => { document.addEventListener('click', (e) => f(window._down.contains(e.target)), { once: true, capture: true }); setTimeout(() => f(null), 5000); }));
      await p.mouse.move(X.x, X.y); await p.mouse.down(); await B.must('cm', { type: 'cm.team', team: T, spots: 30, budget: 50000, force: 1 }); await B.must(T, { type: 'bid', lot: X.id, amt: X.bid + 50 }); const got = await p.waitForFunction((x) => (DP.AU.v.lots.find((l) => l.id === x.id) || {}).bid > x.bid, X, { timeout: 4000 }).then(() => 1, () => 0); await sleep(150);
      ok(got && await p.evaluate(() => window._down.isConnected), name + ': the button stays under the mouse while his price goes up', [X, got]); await p.mouse.up(); ok(await hit === true, name + ': the press counts');
      ok(await p.waitForFunction((x) => { const l = DP.AU.v.lots.find((y) => y.id === x), c = document.querySelector('.adr-grid .aur-lot[data-l="' + x + '"]'); return c && c.textContent.includes('$' + (l.bid / 100).toFixed(1).replace(/\.0$/, '')); }, X.id, { timeout: 3000 }).then(() => 1, () => 0), name + ': and his card has the new price right after it'); await p.keyboard.press('Escape'); }
    if (how === 'key') {   // the queue: Enter twice on his arrow moves him, not the one who stands there now
      const free = B.free.slice(0, 4); await B.must(M, { type: 'queue', on: '', items: free.map((pid) => ({ pid })) }); await p.click('#t-mylist'); const u = '[data-qmv="-1"][data-ap="' + free[1] + '"]'; await p.waitForSelector(u); await sleep(500);
      await p.focus(u); await p.keyboard.press('Enter'); await sleep(900); await p.keyboard.press('Enter'); await sleep(900); const o = ((await B.view(M)).my.nq.items || []).map((x) => x.pid);
      ok(await p.evaluate((x) => (document.activeElement.dataset.ap || x) === x, free[1]), name + ': the queue: the cursor stays with the player who moved', o);
    }
    await p.context().close();
  }
  { // the commissioner, without a team, opens a player's larger view: no bid form there
    const p = await B.page(br, '*commish*'); await p.waitForSelector('.adr-lot'); await sleep(600); await p.click('.adr-lot .adr-nm'); await p.waitForSelector('.aur-bidm'); await sleep(300);
    ok(!await p.isVisible('#aur-bmf') && await p.evaluate(() => [...document.querySelectorAll('[hidden]')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.id || e.className).join()) === '', 'commissioner without a team: no bid form, and nothing else hidden that shows'); await p.context().close(); }
  ok(!B.errs.length, 'no errors', B.errs.slice(0, 3)); B.stop(); await sleep(300);
  // the default for the calls left, by both rules
  for (const def of ['pool', 'proj']) {
    const C = await busy({ port: PORT + 1, lots: 0, bids: 0, chat: 0, sold: 0, settings: { callsDef: def }, before: async (b) => {
      const p = await b.page(br, '*commish*', {}, '#/auction-calls'); await p.waitForSelector('[data-cx=restall]'); const all = (await b.view('cm')).calls, open = all.filter((c) => c.pick == null).map((c) => c.id);
      { const t = all.find((c) => c.pick == null).t, m = await b.page(br, t, {}, '#/auction-calls'); await m.waitForSelector('text=/\\d+ to make\\./'); const x = await m.evaluate(() => document.querySelector('#main').innerText); ok(def === 'pool' ? /left when the auction opens is let go/.test(x) : /Until you do, each counts at the default/.test(x), 'a manager reads what a call not made does, "' + def + '"', x.slice(0, 300)); await m.context().close(); }
      await p.click('[data-cx=restall]'); await sleep(1200); const after = (await b.view('cm')).calls.filter((c) => open.includes(c.id)), kept = after.filter((c) => c.pick > 0).length, should = def === 'pool' ? 0 : after.filter((c) => c.proj > 0).length;
      ok(open.length > 5 && after.every((c) => c.pick != null) && kept === should, 'the default for the calls left, "' + def + '": ' + kept + ' of ' + open.length + ' kept', should); ok(def === 'proj' || /let go/i.test(p._asked.join(' ')), 'and the question says they are let go', p._asked); await p.context().close(); } });
    ok(!C.errs.length, 'no errors', C.errs.slice(0, 3)); C.stop(); await sleep(300);
  }
  await br.close(); console.log((bad ? '✗ ' : '✓ ') + (n - bad) + '/' + n + ' checks: one press, one player (' + Math.round((Date.now() - t00) / 1000) + ' s)'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log(e.stack); process.exit(1); });
