// The cards a phone starts closed (assets/js/app.js foldCards, app.css [data-fold]), about 25 seconds:
//   node tools/test/folds_check.js        needs Playwright
// on a player's page: each says what is inside, one that somebody opens is open on the next player's page and after a reload,
// a link into a closed card opens it without keeping it, Back still finds the page as it was left, a wide screen, paper and the quick look show everything
const K = require('./page_kit.js');
let n = 0, fails = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 500)); } else console.log('ok  ', m); };
(async () => {
  const S = await K.open({ phone: true, team: 'ROO', first: 'players' }), { page, errs, browser } = S, go = (r) => K.go(page, r, 20000);
  const ids = await page.evaluate(() => { const f = (t) => DP.E.P.filter(t).sort((a, b) => b.DV - a.DV)[0].id; return { vet: f((p) => !p.G && !p._pros && p.gm === 'ROO'), goalie: f((p) => p.G && !p._pros && p.gm), pros: f((p) => p._pros && !p.G && p.gm && p.car && p.car.length > 3) }; });
  const cards = () => page.evaluate(() => [...document.querySelectorAll('#main .card')].map((c) => { const h = c.querySelector('h2, h3'), b = c.querySelector('.fold-b'), t = c.querySelector('table');
    return { t: h ? h.textContent.trim() : '', line: c.dataset.fold || '', btn: !!b, open: b ? b.getAttribute('aria-expanded') : '', shows: !!t && t.offsetHeight > 0, table: !!t }; }));
  const at = async (id) => { await go('player/' + encodeURIComponent(id)); await page.waitForFunction(() => /History: seasons|past prospects/.test(document.querySelector('#main').textContent) && !/Loading the weekly|Pricing him/.test(document.querySelector('#main').textContent), null, { timeout: 15000 }).catch(() => {}); await K.settle(page, 8000); return cards(); };
  const one = (L, r) => L.find((c) => r.test(c.t)), tap = (r) => page.evaluate((s) => { const c = [...document.querySelectorAll('#main .card[data-fold]')].find((x) => new RegExp(s).test(x.querySelector('h2, h3').textContent)); c.scrollIntoView({ block: 'center' }); c.querySelector('.fold-b').click(); }, r.source);

  let L = await at(ids.vet), F = L.filter((c) => c.line);
  ok(F.length >= 6 && F.every((c) => c.btn && c.open === 'false' && !c.shows), 'a player\'s later cards start closed, each with its button', F);
  ok(F.every((c) => c.line.length > 12 && c.line.length < 110 && !/undefined|NaN|null|<|&/.test(c.line)), 'each says what is inside', F.map((c) => c.line));
  ok(['so far vs projection', 'Dynasty outlook', 'Game log'].every((t) => L.some((c) => c.t.includes(t) && !c.line)), 'this season, his outlook and his games are open');
  const worth = await page.evaluate(() => (/Worth most to (.+?) \(\+([\d.]+) more/.exec(document.querySelector('#p-market').textContent) || []).slice(1).map((x) => x.replace(/^[A-Z]{2}\s*/, '')));
  ok(worth.length ? one(L, /Trade market/).line.includes(worth[1] + ' more than') : /Nobody has more use/.test(one(L, /Trade market/).line), 'the trade market\'s line is its answer', [worth, one(L, /Trade market/).line]);
  ok(!(await page.evaluate(() => document.documentElement.scrollWidth > 391)), 'nothing runs off the side');

  await tap(/Trade market/); L = await cards(); ok(one(L, /Trade market/).open === 'true' && one(L, /Trade market/).shows, 'a tap opens one');
  L = await at(ids.goalie); ok(one(L, /Trade market/).open === 'true' && one(L, /Career by league/).open === 'false', 'it is open on the next player\'s page, the others are not');
  await page.reload(); await K.settle(page, 15000); L = await at(ids.goalie); ok(one(L, /Trade market/).open === 'true', 'and after a reload', [L.filter((c) => /market/i.test(c.t)), await page.evaluate(() => [location.hash, localStorage.getItem('dp_folds')])]);
  await tap(/Trade market/); L = await at(ids.vet); ok(one(L, /Trade market/).open === 'false', 'closed again, it stays closed');
  await page.waitForFunction(() => [...document.querySelectorAll('.pjump .chip')].some((x) => /Career/.test(x.textContent)));
  await page.evaluate(() => { [...document.querySelectorAll('.pjump .chip')].find((x) => /Career/.test(x.textContent)).click(); }); await page.waitForTimeout(700); L = await cards();
  ok(one(L, /Career by league/).open === 'true' && one(L, /Career by league/).shows, 'a section button opens the card it goes to'); L = await at(ids.goalie); ok(one(L, /Career by league/).open === 'false', 'without keeping it open elsewhere');
  L = await at(ids.pros); ok(!one(L, /Career by league/).line && one(L, /Career by league/).shows, 'a prospect\'s leagues are open: they are his page', one(L, /Career by league/));

  await page.emulateMedia({ media: 'print' }); L = await cards(); ok(L.filter((c) => c.table).every((c) => c.shows), 'on paper every card is open', L.filter((c) => c.table && !c.shows)); await page.emulateMedia({ media: 'screen' });
  await page.setViewportSize({ width: 1200, height: 900 }); L = await at(ids.vet); ok(L.filter((c) => c.table).every((c) => c.shows) && !(await page.evaluate(() => [...document.querySelectorAll('.fold-b')].some((b) => b.offsetParent))), 'on a wide screen everything shows, without buttons', L.filter((c) => c.table && !c.shows));
  await page.setViewportSize({ width: 390, height: 844 }); await go('players'); await page.evaluate((id) => DP.openPlayer(id), ids.vet); await page.waitForSelector('#modal-bg .card'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => !document.querySelector('#modal-bg [data-fold]') && [...document.querySelectorAll('#modal-bg .card table')].every((t) => t.offsetHeight > 0)), 'the quick look has no closed cards');
  await page.keyboard.press('Escape');
  // "More numbers" is a card of its own only for somebody with NHL games this season, and says what is in it
  const M = await page.evaluate(() => { const f = (t) => { const p = DP.E.P.filter(t).sort((a, b) => b.DV - a.DV)[0]; return p && p.id; }, one = (g) => f((p) => !!p.G === g && p.h && p.h.length && p.h[p.h.length - 1][1] === 1);
    return { g0: f((p) => p.G && p.gm && !p.ytd), s0: f((p) => !p.G && p.gm && !p.ytd), one: one(false) || one(true) }; });
  const more = () => page.evaluate(() => { const c = [...document.querySelectorAll('#main .card')].find((x) => ((x.querySelector('h3') || {}).textContent || '').trim() === 'More numbers'); return c ? { line: c.dataset.fold, t: c.textContent } : null; });
  for (const id of [M.g0, M.s0]) { if (!id) continue; await at(id); ok(await more() === null, 'no NHL games this season: no "More numbers" card with next to nothing in it'); }
  await at(ids.goalie); let mo = await more(); ok(mo && /high-danger/.test(mo.line) && /high-danger/i.test(mo.t) && !/skating/.test(mo.line), 'a goalie\'s "More numbers" says what a goalie\'s has', mo && mo.line);
  await at(ids.vet); mo = await more(); ok(mo && /skating and shot speed/.test(mo.line) && /mph/.test(mo.t) && !/age/.test(mo.line), '... and a skater\'s what a skater\'s has', mo && mo.line);
  if (M.one) { L = await at(M.one); ok(!L.some((c) => /in 1 games/.test(c.line)), 'one game is "1 game"', L.map((c) => c.line)); }

  // a card with a second heading in it shows only the first while it's closed
  await go('records?view=teams'); await K.settle(page, 15000);
  const two = await page.evaluate(() => [...document.querySelectorAll('#main .card[data-fold]:not(.fo)')].filter((c) => c.getClientRects().length).map((c) => [...c.children].filter((e) => e.getClientRects().length).length)); ok(two.length > 1 && two.every((x) => x === 1), 'closed: one heading and its line', two);

  // opening a card doesn't throw away the pages kept for Back
  await page.evaluate(() => { document.querySelector('#main').markX = 1; }); await page.waitForTimeout(400); await at(ids.vet); await page.waitForTimeout(500); await tap(/Career by league/); await page.goBack(); await page.waitForTimeout(700);
  ok(await page.evaluate(() => /^#\/records/.test(location.hash) && document.querySelector('#main').markX === 1), 'Back after a card was opened: the page as it was left'); await at(ids.vet); if (one(await cards(), /Career by league/).open === 'true') await tap(/Career by league/);

  // a heading that counts your changes: the card stays open when one is made
  await go('offseason'); await K.settle(page, 9000); await tap(/Roster by season/);
  await page.evaluate(() => { const c = [...document.querySelectorAll('#main .card[data-fold]')].find((x) => /Roster by season/.test(x.textContent)), s = [...c.querySelectorAll('select[data-plan]')].find((x) => x.options.length > 1); s.selectedIndex = (s.selectedIndex + 1) % s.options.length; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(500); L = await cards(); ok(/1 change/.test(one(L, /Roster by season/).t) && one(L, /Roster by season/).open === 'true', 'the offseason planner\'s roster stays open after a call on a player', one(L, /Roster by season/));

  // the smallest phones: nothing in an opened card runs off the side
  await page.setViewportSize({ width: 320, height: 640 }); for (const r of ['tour', 'records?view=teams', 'player/' + encodeURIComponent(ids.vet)]) { await go(r); await K.settle(page, 9000); const w = await page.evaluate(() => { document.querySelectorAll('#main .card[data-fold]').forEach((c) => c.classList.add('fo')); return document.documentElement.scrollWidth; }); ok(w <= 321, '320 px wide, its cards open: ' + r.split('/')[0], w); }
  await page.setViewportSize({ width: 390, height: 844 }); await go('players');

  for (const bad of ['{}', '"x"', '[1,null,{"a":1}]', 'zz']) { await page.evaluate((v) => localStorage.setItem(DP.U.store.key ? DP.U.store.key('folds') : 'dp_folds', v), bad); L = await at(ids.goalie); if (!one(L, /Trade market/) || one(L, /Trade market/).open !== 'false') { ok(false, 'bad saved data: ' + bad); } }
  ok(true, 'saved data that isn\'t a list is ignored');
  ok(!errs.length, 'no errors on the page', errs); await browser.close();
  console.log(fails ? '❌ ' + fails + ' of ' + n + ' checks failed' : '✅ all ' + n + ' folded card checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
