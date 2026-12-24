// "What became of it" on Trade History (DP.tradeNext in pages-trade.js): each piece of each trade followed by hand through the raw
// trade log and the list of drops, against the function and the page.
//   node tools/test/tradenext_check.js      (Playwright; about 10 s)
const kit = require('./day_kit.js');
let n = 0, bad = 0;
const ok = (c, what, got) => { n++; if (!c) { bad++; console.log('  ✗ ' + what + (got === undefined ? '' : ' | ' + JSON.stringify(got).slice(0, 400))); } };
(async () => {
  const X = kit.loadData(), L = (X.DP || X).league, T = L.trades, drops = (L.moves || []).filter((m) => m.type === 'drop'), S = await kit.serve({}), o = await kit.open({ url: S.url, team: 'ROO', first: 'history' }), page = o.page;
  // the last hop of an asset, worked out the slow way: oldest trade first, who holds it after each one
  const key = (m) => m.kind === 'player' ? 'p' + m.id : m.kind === 'pick' ? 'k' + [m.year, m.round, m.orig].join('-') : null;
  const old = T.map((t, i) => ({ t, i })).sort((a, b) => a.t.date < b.t.date ? -1 : a.t.date > b.t.date ? 1 : b.i - a.i), want = {};
  old.forEach((a, k) => a.t.moves.forEach((m, j) => {
    if (!key(m)) return; const later = old.slice(k + 1).find((b) => b.t.moves.some((y) => key(y) === key(m) && y.from === m.to)), d = m.kind === 'player' && drops.filter((x) => x.id === m.id && x.from === m.to && x.d >= a.t.date && (!later || x.d <= later.t.date)).map((x) => x.d).sort()[0];
    want[a.i + '|' + j] = d ? 'drop ' + d : later ? 'trade ' + later.i : null;
  }));
  const got = await page.evaluate(() => { const T = DP.league.trades, r = {}; T.forEach((t, i) => t.moves.forEach((m, j) => { const x = DP.tradeNext(t, m); r[i + '|' + j] = { a: x ? x.drop ? 'drop ' + x.drop.d : 'trade ' + T.indexOf(x.tr) : null, used: m.kind === 'pick' && m.year <= DP.E.Y0 && !!DP.U.draftee(m.year, m.round, m.orig) }; })); return r; });
  // (a pick that has been used goes on as the player taken with it: the function may know more than the pick alone)
  Object.keys(want).forEach((k) => ok(got[k] && (got[k].a === want[k] || (want[k] === null && got[k].used)), 'trade ' + k, [want[k], got[k]]));
  await page.evaluate(() => { const b = document.querySelector('#h-more'); if (b) b.click(); });
  const nLines = Object.keys(got).filter((k) => got[k].a).length, P = await page.evaluate(() => ({ li: document.querySelectorAll('.th-next li').length, dead: [...document.querySelectorAll('.th-next a[href*="trade="]')].map((a) => a.getAttribute('href')), txt: document.querySelector('#main').innerText, over: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
  ok(P.li === nLines && nLines > 5, 'a line on the page for each piece that moved again', [P.li, nLines]); ok(!/undefined|NaN|\bnull\b/.test(P.txt) && P.over <= 0, 'readable, and as wide as the phone', P.over);
  await page.evaluate((h) => { location.hash = h; }, P.dead[0]); await page.waitForTimeout(500); ok(await page.evaluate(() => !!document.querySelector('#h-one .card')), 'its link opens the later trade');
  ok(!o.errs.length, 'no errors', o.errs); await o.browser.close();
  console.log((bad ? '✗ ' : '✅ ') + (n - bad) + '/' + n + ' checks: what became of each piece of a trade'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('✗ ' + (e && e.stack || e)); process.exit(1); });
