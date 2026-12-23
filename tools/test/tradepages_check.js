// The trade pages as a manager meets them on a phone (testers who only saw the screen, December 2026): about 20 seconds.
//   node tools/test/tradepages_check.js        needs Playwright
// Search every team for a team whose injured players put it over the cap, the same in the Trade Finder's lists
const K = require('./page_kit.js');
let n = 0, fails = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 500)); } else console.log('ok  ', m); };
(async () => {
  const S = await K.open({ phone: true, team: 'CGN', first: 'rules' }), { page, errs, browser } = S, go = (r) => K.go(page, r, 30000);
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth > 391);

  // ---- 1. a team that is over the cap once its injured players are back, deal or no deal ($2M over, made here if it isn't so today)
  await page.evaluate(() => {
    const E = DP.E, A = DP.league.capAdj;
    if (!E.capWithIR('CGN').back.length) { const p = E.rosters.CGN.filter((x) => x.cy[0] >= 3)[0]; p.fs = 'IR'; p.inj = null; p._ib = null; }
    A.CGN = (A.CGN || []).length ? A.CGN.slice() : E.YEARS.map(() => 0); A.CGN[0] -= E.capWithIR('CGN').low + 2;
  });
  const cap = await page.evaluate(() => { const c = DP.E.capWithIR('CGN'); return [c.space, c.low]; });
  await go('finder?mode=all'); await page.waitForSelector('#ds-out .deal', { timeout: 30000 }).catch(() => {});
  const D = await page.$$eval('#ds-out .deal', (l) => l.map((x) => x.innerText.replace(/\s+/g, ' ')));
  ok(cap[0] >= 0 && Math.abs(cap[1] + 2) < 0.001 && D.length > 0, '$2M over the cap once injured players are back: "Anything" still finds deals', [cap, D.length]);
  ok(D.every((x) => {
    const m = /You'd be \$(\d+\.\d\d)M over the cap once your injured players are back, (the same as without this deal|and \$2\.00M without this deal)\./.exec(x), s = /Your cap space after (-?)\$([\d.]+)M/.exec(x);
    return s && (s[1] ? m && m[1] === s[2] && +m[1] <= 2 && /same/.test(m[2]) === (m[1] === '2.00') : !m);
  }), 'each one says it is over, and that it is without the deal too', D[0]);
  for (const w of ['F', 'D', 'G', 'young', 'pick']) {
    await page.selectOption('#ds-want', w); await K.settle(page, 8000);
    const c = (await page.$$('#ds-out .deal')).length; if (c) ok(D.length > 0, 'a narrower choice (' + w + ') finds ' + c + ', and so does "Anything"');
  }
  ok(!(await wide()), 'nothing runs off the side');
  await go('finder?mode=give'); await page.waitForSelector('#f-t table');
  const B = await page.evaluate(() => [...document.querySelectorAll('#f-t .badge')].map((b) => [b.textContent.trim(), b.title, b.className]).filter((b) => / over /.test(b[0])));
  ok(B.length && B.every((b) => (/over cap$/.test(b[0]) ? /bad/.test(b[2]) : / over with IR back$/.test(b[0]) && /warn/.test(b[2]) && /it fits today, with/.test(b[1]))) && B.some((b) => /^you still \$[\d.]+M over with IR back$/.test(b[0]) && /Without the deal it is /.test(b[1])),
    'Trade away: over today and over once players are back are told apart, and what the team has anyway is called that', B.slice(0, 4));

  ok(!errs.length, 'no errors', errs); await browser.close();
  console.log((fails ? '✗ ' : '✅ ') + (n - fails) + '/' + n + ' checks: the trade pages'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('✗ ' + (e && e.stack || e)); process.exit(1); });
