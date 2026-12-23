// The cards a phone starts closed (assets/js/app.js foldCards, app.css [data-fold]), about 15 seconds:
//   node tools/test/folds_check.js        needs Playwright
// on a player's page: each says what is inside, one that somebody opens is open on the next player's page and after a reload,
// a link into a closed card opens it without keeping it, a wide screen, paper and the quick look show everything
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
  await page.reload(); await K.settle(page, 15000); L = await at(ids.goalie); ok(one(L, /Trade market/).open === 'true', 'and after a reload');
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
  for (const bad of ['{}', '"x"', '[1,null,{"a":1}]', 'zz']) { await page.evaluate((v) => localStorage.setItem(DP.U.store.key ? DP.U.store.key('folds') : 'dp_folds', v), bad); L = await at(ids.goalie); if (!one(L, /Trade market/) || one(L, /Trade market/).open !== 'false') { ok(false, 'bad saved data: ' + bad); } }
  ok(true, 'saved data that isn\'t a list is ignored');
  ok(!errs.length, 'no errors on the page', errs); await browser.close();
  console.log(fails ? '❌ ' + fails + ' of ' + n + ' checks failed' : '✅ all ' + n + ' folded card checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
