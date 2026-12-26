// "Advanced" on a player's page (pages-shots.js): how his line or pair has done, a goalie's team's share of the shots. About 15 seconds:
//   node tools/test/advanced_check.js        needs Playwright
// closed until somebody opens it, and nothing is loaded before; most minutes first, by our names, with the credit; a player without such a
// line, a file that isn't there; on a phone in dark, light and the color scheme for red-green color blindness, and on a computer
const K = require('./page_kit.js');
let n = 0, fails = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 600)); } else console.log('ok  ', m); };
(async () => {
  const S = await K.open({ phone: true, team: 'ROO', first: 'players' }), { page, errs, browser } = S, at = (id) => K.go(page, 'player/' + encodeURIComponent(id), 20000);
  // made-up lines of real players, so the check doesn't need the night's file
  const who = await page.evaluate(() => {
    const P = DP.E.P.filter((p) => p.nhl && p.nt && p.ytd && p.ytd[0] > 5), F = P.filter((p) => !p.G && p.slot !== 'D').slice(0, 5), D = P.filter((p) => p.slot === 'D').slice(0, 2), G = P.filter((p) => p.G)[0];
    const file = { fetched: new Date().toISOString(), season: DP.meta.seasonId, min: 100, u: [
      ['F', F[0].nt, [F[0].nhl, F[1].nhl, F[2].nhl], 30, 320, 21, 15.5, 1, 14.2], ['D', D[0].nt, [D[0].nhl, D[1].nhl], 33, 300, 9, 10.1, 12, 11.4], ['F', 'XYZ', [F[0].nhl, F[3].nhl, 1234567], 9, 104, 1, 3, 6, 4.1]] };
    window.zzFile = () => { DP.mpl = JSON.parse(JSON.stringify(file)); DP._mplFailed = false; }; window.zzNone = () => { DP.mpl = null; DP._mplFailed = true; };
    const x = (p) => ({ id: p.id, n: p.n, nt: p.nt }); return { F: F.map(x), D: D.map(x), G: x(G) };
  });
  const state = () => page.evaluate(() => { const b = document.querySelector('#main [data-adv]'); if (!b) return null; const d = b.querySelector('div'), r = b.getBoundingClientRect(); return { tag: b.tagName, text: b.innerText.replace(/\s+/g, ' ').trim(), body: d.textContent, seen: d.offsetHeight > 0 && !!d.textContent, wide: document.documentElement.scrollWidth - document.documentElement.clientWidth, right: r.right, credit: !!b.querySelector('a[href*="moneypuck.com"]') }; });
  const open = async () => { await page.evaluate(() => { const b = document.querySelector('#main [data-adv]'), c = b.closest('.card[data-fold]'); if (c && c.querySelector('.fold-b') && c.querySelector('.fold-b').offsetParent && !c.classList.contains('fo')) c.querySelector('.fold-b').click(); if (b.tagName === 'DETAILS' && !b.open) b.querySelector('summary').click(); b.scrollIntoView({ block: 'center' }); }); await page.waitForFunction(() => { const t = document.querySelector('#main [data-adv] div').textContent; return t && !/Loading/.test(t); }, null, { timeout: 8000 }).catch(() => {}); return state(); };

  await page.evaluate(() => { delete DP.mpl; }); await at(who.F[0].id); let x = await state();
  ok(x && !x.seen && !x.body && await page.evaluate(() => !DP.mpl && !document.querySelector('script[src*="mplines"]')), 'closed, and nothing is loaded for it', x);
  await page.evaluate(() => window.zzFile()); x = await open();
  const a = x.text.indexOf(who.F[1].n), b = x.text.indexOf(who.F[3].n);
  ok(x.seen && x.text.includes('With ' + who.F[1].n + ' and ' + who.F[2].n + ': 320 minutes, 21 goals for and 1 against, on chances worth 15.5 and 14.2.'), 'a forward: his line in one sentence', x);
  ok(a >= 0 && b > a && /1 goal for and 6 against/.test(x.text) && /a player not on the site \(for XYZ\)/.test(x.text), 'most minutes first; another team\'s line and somebody we don\'t have are said', x);
  ok(x.credit && /little about what comes next/.test(x.text) && !K.JUNK.test(x.text), 'the credit, and that it predicts little', x);
  ok(x.wide <= 0 && x.right <= 390, 'nothing runs off the side of a phone', x);
  await at(who.D[0].id); x = await open(); ok(x.text.includes('With ' + who.D[1].n + ': 300 minutes') && /His pairs with 100/.test(x.text), 'a defenseman: his pair', x);
  await at(who.F[4].id); x = await open(); ok(/No line of his has played 100 minutes/.test(x.text) && x.credit, 'nobody long enough with him: said', x);
  await page.evaluate(() => window.zzNone()); await at(who.F[0].id); x = await open(); ok(/Nothing here yet/.test(x.text), 'no file: said, no error', x);
  await at(who.G.id); x = await open();
  const g = await page.evaluate((c) => { const T = DP.nhlteams.t, s = T[c].sat; return [T[c].n, (100 * s).toFixed(1) + '%', DP.U.ord(1 + Object.values(T).filter((t) => t.sat > s).length) + ' of the ' + Object.keys(T).length + ' teams']; }, who.G.nt);
  ok(g.every((t) => x.text.includes(t)) && /leaves it out/.test(x.text) && !x.credit && !K.JUNK.test(x.text), 'a goalie: his team\'s share, its place, and that no projection uses it', [x, g]);

  // the words can be read in every light: the plainest text of the box against what is behind it
  const contrast = () => page.evaluate(() => {
    const lum = (c) => { const v = c.match(/[\d.]+/g).slice(0, 3).map((q) => { q /= 255; return q <= .03928 ? q / 12.92 : Math.pow((q + .055) / 1.055, 2.4); }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
    const back = (e) => { while (e) { const c = getComputedStyle(e).backgroundColor; if (c && !/, 0\)$|transparent/.test(c)) return c; e = e.parentElement; } return 'rgb(255,255,255)'; };
    return Math.min(...[...document.querySelectorAll('#main [data-adv] p, #main [data-adv] p *')].filter((e) => e.offsetHeight).map((e) => { const s = lum(getComputedStyle(e).color), t = lum(back(e)); return (Math.max(s, t) + .05) / (Math.min(s, t) + .05); }));
  });
  await page.evaluate(() => window.zzFile());
  for (const [name, theme, look] of [['dark', 'dark', {}], ['light', 'light', {}], ['rg, dark', 'dark', { scheme: 'rg' }], ['rg, light', 'light', { scheme: 'rg' }]]) {
    await page.evaluate(([t, l]) => { DP.U.store.set('theme', t); document.documentElement.dataset.theme = t; DP.U.store.set('look', l); if (DP.applyLook) DP.applyLook(); }, [theme, look]);
    await at(who.D[1].id); await at(who.F[0].id); x = await open(); const c = await contrast();
    ok(x.seen && x.wide <= 0 && c >= 4.5, 'a phone, ' + name + ': there and readable (' + c.toFixed(1) + ' to 1)', x);
    if (process.env.DP_SHOTS) await page.screenshot({ path: process.env.DP_SHOTS + '/advanced-' + name.replace(', ', '-') + '.png' });
  }
  await page.setViewportSize({ width: 1440, height: 900 }); await at(who.F[2].id); await at(who.F[0].id); x = await state(); ok(x.tag === 'DETAILS' && !x.seen, 'on a computer it is a closed line too', x);
  x = await open(); ok(x.seen && x.text.includes('320 minutes'), '... that opens', x);
  await K.go(page, 'players'); await page.evaluate((id) => DP.openPlayer(id), who.F[0].id); await page.waitForSelector('#modal-bg .card'); ok(await page.evaluate(() => !document.querySelector('#modal-bg [data-adv]')), 'the quick look doesn\'t have it');
  ok(!errs.length, 'no errors on the page', errs); await browser.close();
  console.log(fails ? '❌ ' + fails + ' of ' + n + ' checks failed' : '✅ all ' + n + ' checks of the Advanced part passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
