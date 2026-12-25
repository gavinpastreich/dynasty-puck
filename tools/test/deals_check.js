// Deals you're working on (assets/js/deals.js): trades kept on the Trade Machine, about 15 seconds:
//   node tools/test/deals_check.js        needs Playwright
// kept and taken away (with a way back), what a kept deal is worth now against the answer above it, what has happened to it
// since (gone through, a player on another team, dropped, a pick used), the line on the to-do list, other teams' deals,
// a second tab, Back, bad saved data
const K = require('./page_kit.js');
let n = 0, fails = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 500)); } else console.log('ok  ', m); };
(async () => {
  const S = await K.open({ phone: true, team: 'ROO', first: 'trade' }), { page, errs, browser } = S, go = (r) => K.go(page, r, 20000);
  const card = () => page.evaluate(() => { const b = document.querySelector('#tr-deals'); return b ? b.innerText.replace(/\s+/g, ' ') : null; }), store = () => page.evaluate(() => DP.U.store.get('deals', null));
  const put = (v) => page.evaluate((x) => DP.U.store.set('deals', x), v), wide = () => page.evaluate(() => document.documentElement.scrollWidth > 391);
  await go('trade?t=ROO,SPG'); ok(await card() === '', 'nothing kept: no card');
  const X = await page.evaluate(() => { const E = DP.E, r = (t, i) => E.rosters[t].slice().sort((x, y) => y.DV - x.DV)[i], k = E.picksOf('SPG')[0], g = (p) => ({ id: p.id, n: p.n });
    return { a: g(r('SPG', 4)), b: g(r('ROO', 5)), c: g(r('BHHC', 6)), d: g(r('ROO', 9)), e: g(r('nebsnave', 3)), k: E.pickKey(k), fa: g(E.P.filter((p) => !p.gm)[0]) }; });
  const A1 = 'p:' + X.a.id + '>ROO|k:' + X.k + '>ROO|p:' + X.b.id + '>SPG', u = (t, a) => 'trade?t=' + t + '&a=' + encodeURIComponent(a);

  // a deal nobody kept: something looked up, back by the tab at the bottom, and the empty page offers it again. Clear forgets it, and so does taking its last piece out
  const last = () => page.evaluate(() => { const b = document.querySelector('#tr-again'); return b ? b.innerText.replace(/\s+/g, ' ').trim() : ''; }), tab = async (r) => { await page.tap('#tabbar a[href="#/' + r + '"]'); await K.settle(page, 8000); await page.waitForTimeout(400); };
  await go('trade'); ok(!await last() && /Add players, picks or cap space/.test(await page.innerText('#tr-res')), 'no deal yet: the hint');
  await go(u('ROO,SPG', A1)); ok(!await last(), 'not while a deal is on the page'); await tab('home'); await tab('trade');
  let l = await last(); ok(l.startsWith('Your last deal here') && l.includes('You get ' + X.a.n) && l.includes('You give ' + X.b.n) && l.endsWith('Open it again') && !/Add players, picks/.test(await page.innerText('#tr-res')) && !await wide(), 'the last deal, in the hint\'s place', l);
  await page.tap('#tr-again a.btn'); await K.settle(page, 8000); await page.waitForTimeout(400); ok(await page.evaluate((a) => decodeURIComponent(location.hash).includes(a), A1) && (await page.$$('#tr-cols [data-rm]')).length === 3, 'one tap: its three pieces are there again');
  await page.evaluate((x) => { DP.E.byId[x].gm = 'CGN'; }, X.a.id); await go('trade'); ok(!await last(), 'a player on another team since: not offered'); await page.evaluate((x) => { DP.E.byId[x].gm = 'SPG'; }, X.a.id); await go('home'); await go('trade'); ok(await last() === l, 'back on his team: offered');
  await page.evaluate(() => DP.U.store.set('tradeLast', { a: 'p:<img src=x>ROO', t: 5, d: 'x' })); await go('home'); await go('trade'); ok(!await last() && !/Something went wrong/.test(await page.innerText('#main')), 'a damaged one: the hint');
  await go(u('ROO,SPG', A1)); await page.tap('#tr-clear'); await K.settle(page, 8000); await page.waitForTimeout(300); ok(!await last(), 'Clear forgets it'); await go('home'); await go('trade'); ok(!await last(), '... for good');
  await go(u('ROO,SPG', 'p:' + X.a.id + '>ROO')); await page.tap('#tr-cols [data-rm]'); await K.settle(page, 8000); await page.waitForTimeout(300); ok(!await last(), 'the last piece taken out: the same');

  await go(u('ROO,SPG', A1)); await page.tap('#tr-keep'); await K.settle(page, 8000);
  ok(await page.$eval('#tr-keep', (b) => b.getAttribute('aria-pressed') === 'true' && b.innerText.trim() === 'Kept'), 'the button says it is kept');
  await tab('home'); await tab('trade'); ok(!await last() && /Deals you're working on/.test(await card()), 'a kept one stands in the list, not twice'); await go(u('ROO,SPG', A1));
  let s = await store(); ok(s.length === 1 && s[0].t === 'ROO,SPG' && s[0].m === 'ROO' && s[0].o === 'SPG,SPG,ROO' && typeof s[0].v === 'number', 'kept with its teams, who had what, and its worth', s);
  const top = await page.$eval('.tr-short tbody tr', (r) => r.innerText.trim().split(/\s+/).slice(-2));
  ok(!(await page.$eval('#tr-deals details', (d) => d.open)), 'under a deal being built the card is folded');
  await page.tap('#tr-deals summary'); let t = await card();
  ok(t.includes('Worth ' + top[0] + ' to you, the same as when you kept it · ' + top[1] + ' to them.') && t.includes('You get ' + X.a.n) && t.includes('You give ' + X.b.n), 'worth what the short answer above says', [top, t]);
  await go(u('ROO,SPG', A1.split('|').reverse().join('|'))); ok(await page.$eval('#tr-keep', (b) => b.innerText.trim() === 'Kept'), 'the same deal with its pieces in another order is the same deal');
  await page.tap('#tr-keep'); ok(!(await store()).length && await card() === '' && await page.$eval('#tr-keep', (b) => /Keep this deal/.test(b.innerText)), 'a second tap takes it away');
  await page.tap('#undo'); await K.settle(page, 8000); ok((await store()).length === 1 && /working on 1/.test(await card()) && await page.$eval('#tr-keep', (b) => b.innerText.trim() === 'Kept'), 'and Undo brings it back');

  // what has happened since
  const k0 = (await store())[0], D = (a, o, x) => Object.assign({ t: 'ROO,SPG', a, o, d: '2026-12-01', m: 'ROO', v: 1 }, x || {});
  await put([Object.assign({}, k0, { v: k0.v + 2, d: '2026-12-02' }), D('p:' + X.e.id + '>ROO|p:' + X.d.id + '>SPG', 'SPG,ROO'), D('p:' + X.b.id + '>ROO|p:' + X.a.id + '>SPG|c:3:ROO>SPG', 'SPG,ROO,ROO'), D('p:' + X.fa.id + '>ROO|p:' + X.d.id + '>SPG', 'SPG,ROO'),
    { t: 'BHHC,SPG', a: 'p:' + X.c.id + '>SPG|p:' + X.a.id + '>BHHC', o: 'BHHC,SPG', d: '2026-12-01' }]);
  await go('trade?t=ROO,BHHC'); const L = await page.$$eval('.deals > li', (l) => l.map((x) => x.innerText.replace(/\s+/g, ' ')));
  ok(L.length === 5 && /kept Dec 2/.test(L[0]) && / to you now, [+-]\d+\.\d when you kept it/.test(L[0]), 'another worth than when it was kept: both numbers', L[0]);
  ok(L[1].includes(X.e.n + ' is with ' + (await page.evaluate(() => DP.U.teamName('nebsnave'))) + ' now') && !/Worth/.test(L[1]), 'a player who has changed teams since', L[1]);
  ok(/^.*It has gone through: /.test(L[2]) && L[2].includes(X.a.n) && !/Worth|You g|cap space/.test(L[2]), 'a deal that went through, its cap space with it', L[2]);
  ok(L[3].includes(X.fa.n + ' isn\'t on a team any more'), 'a player nobody has any more', L[3]);
  ok(/gets/.test(L[4]) && !/You (get|give)|Worth/.test(L[4]), 'a deal between two other teams: no "you" in it', L[4]);
  ok(!(await wide()), 'nothing runs off the side of a phone');
  await page.tap('.deals > li:first-child a.btn'); await K.settle(page, 8000); ok(await page.$eval('#tr-keep', (b) => b.innerText.trim() === 'Kept') && (await page.innerText('.tr-short')).length > 50, 'Open brings the deal back');
  await go('home'); const N = await page.$$eval('[data-need=deal]', (l) => l.map((x) => x.innerText.trim()));
  ok(N.length === 2 && N[0].includes(X.e.n) && N[1].includes(X.fa.n), 'the to-do list names the two that can\'t be made any more', N);
  const code = await page.evaluate(() => DP.setupNow().deals); ok(code && code.length === 5, 'they come along when a setup is taken to another device');

  // a deal that the page's address doesn't spell out ("Trade for" on a player's page), and a team on the page with no part in it
  const kept = () => page.$eval('#tr-keep', (b) => b.innerText.trim() + ' ' + b.getAttribute('aria-pressed')), keep = async () => { await page.waitForSelector('#tr-keep'); await page.tap('#tr-keep'); await K.settle(page, 8000); };
  await put([]); await go('trade?p=' + encodeURIComponent(X.a.id)); await keep();
  ok(await kept() === 'Kept true' && (await store()).length === 1, 'a deal opened with "Trade for": the button says it is kept', await kept());
  await put([]); await go(u('ROO,SPG,BHHC', 'p:' + X.a.id + '>BHHC|p:' + X.c.id + '>SPG')); await keep(); s = await store();
  ok(s.length === 1 && s[0].t === 'SPG,BHHC' && !('v' in s[0]) && await kept() === 'Kept true', 'three teams on the page and yours without a piece yet: kept as the deal of the other two', s);
  await put([]); await go(u('ROO,SPG,BHHC', 'p:' + X.b.id + '>BHHC|p:' + X.c.id + '>ROO')); await keep(); await go('trade'); t = await card(); s = await store();
  ok(s.length === 1 && s[0].t === 'ROO,BHHC' && t.includes('You give ' + X.b.n) && !t.includes(await page.evaluate(() => DP.U.teamName('SPG'))), 'two of three teams trade: what you give is there, the third team isn\'t', t);

  // pieces that can't be traded any more: a pick of a draft that was held, a player the site doesn't list; a day that isn't one
  const y0 = await page.evaluate(() => DP.E.Y0);
  await put([D('k:' + y0 + '-1-SPG>ROO|p:' + X.b.id + '>SPG', 'SPG,ROO'), D('p:*gone*>ROO|p:' + X.b.id + '>SPG', 'SPG,ROO'), D('p:' + X.a.id + '>ROO|p:' + X.b.id + '>SPG', 'SPG,ROO', { d: '2026-99-99' })]);
  await go('rules'); await go('trade'); const G = await page.$$eval('.deals > li', (l) => l.map((x) => x.innerText.replace(/\s+/g, ' ')));
  ok(G.length === 2 && G[0].includes(y0 + ' R1') && /has been used/.test(G[0]) && !/Worth/.test(G[0]), 'a pick that was used: said, and no worth for the rest', G);
  ok(/no longer listed here isn't on a team/.test(G[1]) && !/Worth/.test(G[1]), 'a player the site doesn\'t list any more: said too', G[1]);
  await go('home'); ok((await page.$$('[data-need=deal]')).length === 2, 'and both are on the to-do list');

  // another tab keeps a deal while this one shows the list; the cross removes the deal of its own line, whatever was saved since
  const other = D('p:' + X.c.id + '>ROO|p:' + X.b.id + '>BHHC', 'BHHC,ROO', { t: 'ROO,BHHC' }), mine = D(A1, 'SPG,SPG,ROO');
  await put([mine]); await go('trade'); const T2 = await S.ctx.newPage(); await T2.goto(page.url().split('#')[0] + '#/rules'); await T2.waitForFunction(() => window.DP && DP.U && document.querySelector('#main h1'));
  await T2.evaluate((l) => DP.U.store.set('deals', l), [other, mine]); await T2.close();
  ok(await page.waitForFunction(() => document.querySelectorAll('.deals > li').length === 2, null, { timeout: 3000 }).then(() => true, () => false), 'a deal kept in another tab shows up in this one');
  await put([mine]); await go('rules'); await go('trade'); await put([other, mine]); await page.tap('.deals [data-ddrop="0"]'); await page.waitForTimeout(150);
  s = await store(); ok(s.length === 1 && s[0].t === 'ROO,BHHC', 'the cross removes the deal of its line', s);

  // two deals with one team sound different; a setup from another device adds its deals to the ones here
  await put([D(A1, 'SPG,SPG,ROO'), D('p:' + X.a.id + '>ROO|p:' + X.b.id + '>SPG', 'SPG,ROO')]); await go('rules'); await go('trade');
  const said = await page.$$eval('.deals [data-ddrop]', (l) => l.map((x) => x.getAttribute('aria-label'))); ok(said.length === 2 && said[0] !== said[1] && said.every((x) => /^Remove the deal with /.test(x)), 'two deals with the same team have different names for a screen reader', said);
  const df = await page.evaluate((o) => { const d = DP.setupDiff({ deals: [o, DP.deals.list()[0]] }); return { n: d.put.deals.length, first: d.put.deals[2].t, add: d.add, swap: d.swap }; }, other);
  ok(df.n === 3 && df.first === 'ROO,BHHC' && /^1 deal /.test(df.add[0]) && !df.swap.length, 'a setup from another device: its deals join yours', df);
  // a shared trade link with a pick that has been used says so
  await go('trade?t=ROO,SPG&a=' + encodeURIComponent('k:' + y0 + '-1-SPG>ROO|p:' + X.b.id + '>SPG')); t = (await page.innerText('#main')).replace(/\s+/g, ' ');
  ok(t.includes(y0 + ' R1 has been used, so this trade is shown without that pick.'), 'a link with a used pick says so', t.slice(0, 400));

  // the Trade Finder's list is still there after a deal from it was kept
  await put([]); await go('finder?mode=get&p=' + encodeURIComponent(X.a.id)); await K.settle(page, 15000);
  const f1 = await page.evaluate(() => { document.querySelector('#main').markX = 1; const a = document.querySelector('#main a[href^="#/trade"][href*="a="]'); return a && a.getAttribute('href'); });
  await page.waitForTimeout(400); await page.evaluate((h) => { location.hash = h; }, f1); await keep(); await page.waitForTimeout(300); await page.goBack(); await page.waitForTimeout(700);
  ok(await page.evaluate(() => /^#\/finder/.test(location.hash) && document.querySelector('#main').markX === 1), 'Back from a kept deal: the finder\'s list as it was left');

  // saved data of the wrong kind, and an address with it
  await put([]); await go('trade?t=ROO,constructor&a=' + encodeURIComponent('p:' + X.a.id + '>constructor')); ok(!/Something went wrong/.test(await page.innerText('#main')), 'a team code that isn\'t one doesn\'t stop the page');
  await put([D('p:' + X.a.id + '>constructor', 'SPG', { t: 'ROO,constructor' })]); await go('trade'); ok(!/Something went wrong/.test(await page.innerText('#main')), '... nor in a kept deal');
  for (const bad of ['x', { a: 1 }, [null, 5, { a: 'p:<img src=x onerror=alert(1)>ROO', t: '<b>x', d: '2026-12-01' }, { a: 'x>constructor|c:NaN:ROO>SPG', t: 'constructor', d: '2026-12-01', o: {} }]]) { await put(bad); await go('trade'); await go('trade?t=ROO,SPG'); const c = await card(); if (c === null || /Something went wrong/.test(await page.innerText('#main')) || await page.$('#tr-deals img')) ok(false, 'bad saved data', [bad, c]); }
  ok(!errs.length, 'no page errors', errs.slice(0, 3));
  await browser.close(); console.log((fails ? '❌ ' : '✅ ') + (n - fails) + '/' + n + ' checks of kept deals passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
