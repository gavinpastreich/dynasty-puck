// The trade pages as a manager meets them on a phone (testers who only saw the screen, December 2026): about 20 seconds.
//   node tools/test/tradepages_check.js        needs Playwright
// Search every team for a team whose injured players put it over the cap, the same in the Trade Finder's lists; what the Trade
// Machine offers to even out a deal; the trade buttons on a player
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

  // ---- 2. "Balance it": what it offers closes the gap, and what doesn't is called that
  const R = await page.evaluate(() => {
    const E = DP.E, L = E.tradeL(E.LENS_MODEL), out = [], top = (t) => E.rosters[t].slice().sort((a, b) => b.DV - a.DV), box = document.createElement('div');
    E.teams.forEach((t, i) => { const u = E.teams[(i + 3) % E.teams.length], X = top(t), Y = top(u);
      [[X[0]], [X[1]], [X[4]], [X[0], Y[9]], [X[2], Y[5]], [X[3], Y[3]]].forEach((ps) => {
        const mv = ps.map((p) => ({ asset: { kind: 'player', p }, from: p.gm, to: p.gm === t ? u : t })), v = E.tradeValue(mv, L), ia = (v[u] || {}).in || 0, ib = (v[t] || {}).in || 0; if (ia < 0 || ib < 0) return;
        const fair = (m) => { const w = E.tradeValue(m, L), a = (w[u] || {}).in || 0, b = (w[t] || {}).in || 0; return Math.abs(a - b) / (a + b) < 0.1001; };
        box.innerHTML = DP._balancer([u, t], mv, L, ia, ib); const txt = box.innerText || box.textContent;
        if (!txt) { out.push({ k: fair(mv) ? 'none' : 'bad', txt: 'nothing said' }); return; }
        const links = [...box.querySelectorAll('a[href*="a="]')].map((a) => new URLSearchParams(a.getAttribute('href').split('?')[1]).get('a')), good = links.map((a) => fair(DP.tradeCode.decode(a)));
        const no = /nothing .* closes the gap of/.test(txt);
        out.push({ k: no ? 'no' : /no single piece/.test(txt) ? 'two' : 'one', ok: no ? !good[0] : good.length > 0 && good.every(Boolean), txt });
      }); });
    return out;
  });
  const of = (k) => R.filter((x) => x.k === k), badR = R.filter((x) => x.k === 'bad' || x.ok === false);
  ok(!badR.length && of('one').length && of('two').length + of('no').length, 'Balance it, ' + R.length + ' deals: ' + of('one').length + ' closed by one piece, ' + of('two').length + ' by two, ' + of('no').length + ' by nothing; every piece offered makes the deal fair', badR.slice(0, 2));
  ok(of('no').every((x) => /The closest is .*\(\d.*, \d+\.\d (short|too much)\./.test(x.txt)) && of('two').every((x) => / \+ .* = \d/.test(x.txt)), 'the closest there is, and what is missing', [of('no')[0], of('two')[0]]);
  if (process.env.SAY) ['one', 'two', 'no'].forEach((k) => of(k).slice(0, 3).forEach((x) => console.log('   ', k, x.txt)));

  // ---- 3. the trade buttons on a player: the quick view, the full card and his page say and do the same
  const P = await page.evaluate(() => { const r = (t) => DP.E.rosters[t].slice().sort((a, b) => b.DV - a.DV)[2].id; return { mine: r('CGN'), his: r('M.M'), free: DP.E.P.filter((p) => !p.gm)[0].id }; });
  for (const k of ['mine', 'his', 'free']) {
    const get = (id) => page.evaluate((x) => { const f = (h) => { const d = document.createElement('div'); d.innerHTML = h; return [...d.querySelectorAll('a.btn')].filter((a) => /^Trade (for|away)$/.test(a.textContent.trim())).map((a) => a.textContent.trim() + ' ' + a.getAttribute('href')).join(); }; return [f(DP.quickHtml(DP.E.byId[x])), f(document.querySelector('#main').innerHTML)]; }, id);
    await go('player/' + encodeURIComponent(P[k])); const b = await get(P[k]);
    ok(b[0] === b[1] && (k === 'mine' ? /^Trade away #\/finder\?mode=give&p=/ : k === 'his' ? /^Trade for #\/trade\?p=/ : /^$/).test(b[0]), { mine: 'your own player: "Trade away" on his page as in the quick view', his: 'another team\'s: "Trade for" on both', free: 'a free agent: neither' }[k], b);
  }

  ok(!errs.length, 'no errors', errs); await browser.close();
  console.log((fails ? '✗ ' : '✅ ') + (n - fails) + '/' + n + ' checks: the trade pages'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('✗ ' + (e && e.stack || e)); process.exit(1); });
