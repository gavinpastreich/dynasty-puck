// Deals you're working on (assets/js/deals.js): trades kept on the Trade Machine, about 15 seconds:
//   node tools/test/deals_check.js        needs Playwright
// kept and taken away (with a way back), what a kept deal is worth now against the answer above it, what has happened to it
// since (gone through, a player on another team, dropped), the line on the to-do list, other teams' deals, bad saved data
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

  await go(u('ROO,SPG', A1)); await page.tap('#tr-keep'); await K.settle(page, 8000);
  ok(await page.$eval('#tr-keep', (b) => b.getAttribute('aria-pressed') === 'true' && b.innerText.trim() === 'Kept'), 'the button says it is kept');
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

  // saved data of the wrong kind
  for (const bad of ['x', { a: 1 }, [null, 5, { a: 'p:<img src=x onerror=alert(1)>ROO', t: '<b>x', d: '2026-12-01' }, { a: 'x>constructor|c:NaN:ROO>SPG', t: 'constructor', d: '2026-12-01', o: {} }]]) { await put(bad); await go('trade'); await go('trade?t=ROO,SPG'); const c = await card(); if (c === null || /Something went wrong/.test(await page.innerText('#main')) || await page.$('#tr-deals img')) ok(false, 'bad saved data', [bad, c]); }
  ok(!errs.length, 'no page errors', errs.slice(0, 3));
  await browser.close(); console.log((fails ? '❌ ' : '✅ ') + (n - fails) + '/' + n + ' checks of kept deals passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
