// Copy for the group chat (assets/js/chat.js), about 25 seconds:
//   node tools/test/chat_check.js        needs Playwright
// 1. a matchup, a lineup, a trade and a player as text: the same numbers as the page, team names not codes, a link that opens it
// 2. every picture can be copied as text too; the buttons fit a phone; nothing is sent anywhere
const K = require('./page_kit.js');
let n = 0, fails = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 600)); } else console.log('ok  ', m); };
const JUNK = /undefined|NaN|\[object|<|>|&[a-z]+;|null/;
(async () => {
  const S = await K.open({ phone: true, team: 'ROO', first: 'matchup' }), { page, errs, browser } = S, sent = [];
  page.on('request', (r) => { if (/^https?:/.test(r.url()) && r.postData()) sent.push(r.url()); });
  const go = (r) => K.go(page, r, 30000), wide = () => page.evaluate(() => document.documentElement.scrollWidth > 391);
  await page.evaluate(() => { window.__t = []; window.__copy = DP.U.copy; DP.U.copy = (t) => window.__t.push(t); });
  const last = () => page.evaluate(() => window.__t[window.__t.length - 1]);
  const codes = await page.evaluate(() => DP.E.teams.filter((t) => DP.U.teamName(t) !== t));
  const clean = (t, what) => { const c = codes.filter((x) => new RegExp('(^|[^\\w=/])' + x.replace(/[^\w]/g, '\\$&') + '($|[^\\w])').test(t.split('\n').filter((l) => !/#\//.test(l)).join('\n'))); ok(!JUNK.test(t) && !c.length, what + ': plain text, team names', JUNK.exec(t) || c); };
  const opens = async (t, what) => { const h = /#\/\S+/.exec(t); ok(!!h, what + ': has a link', t); return h[0].slice(2); };

  // ---- the matchup
  await page.waitForSelector('[data-chat^=matchup]');
  await page.tap('[data-chat^=matchup]'); let t = await last(); clean(t, 'matchup');
  const tiles = await page.$$eval('#main .stats .stat', (s) => s.slice(0, 2).map((x) => (/(\d+%)/.exec(x.innerText) || [])[1]));
  ok(tiles.length === 2 && tiles.every((x) => x && t.split('\n')[1].includes(x)), 'matchup: the same win chances as the page', [tiles, t.split('\n')[1]]);
  const cats = await page.evaluate(() => DP.E.CATS.map((c) => c.l)), said = t.split('\n').filter((l) => /(ahead|grabs): /.test(l)).flatMap((l) => l.split(': ')[1].split(', '));
  ok(said.length === cats.length && cats.every((c) => said.includes(c)), 'matchup: all ' + cats.length + ' categories, once each', said);
  // a player taken out: the text says so, and its link opens the same what-if
  await page.evaluate(() => document.querySelector('[data-out]').click()); await page.waitForFunction(() => /x=/.test(location.hash) && document.querySelector('#main .callout.warn'));
  await page.waitForTimeout(300); await page.evaluate(() => document.querySelector('[data-chat^=matchup]').click()); t = await last();
  ok(/without \S+/.test(t) && /[?&]x=%2A/.test(t) && !/\*/.test(t), 'matchup: a what-if says who is out, nothing a chat turns bold', t); const out0 = await page.evaluate(() => document.querySelector('#main .callout.warn').innerText);
  await page.evaluate((h) => { location.hash = '#/rules'; setTimeout(() => { location.hash = h; }, 300); }, '#/' + await opens(t, 'matchup, a what-if')); await page.waitForFunction(() => /x=%2A/.test(location.hash) && document.querySelector('#m-img') && document.querySelector('#main .callout.warn')); ok(await page.evaluate(() => document.querySelector('#main .callout.warn').innerText) === out0, 'matchup: the link opens the same what-if', out0); await page.waitForTimeout(300);
  // one whose stars a chat has eaten, and one with a team and a player there aren't
  const bad = async (h) => { await go(h); await page.waitForSelector('#m-img', { timeout: 5000 }).catch(() => {}); return page.evaluate(() => [[...document.querySelectorAll('#main .callout.warn')].map((c) => c.innerText).join(), document.querySelector('#m-a') && document.querySelector('#m-a').value, /went wrong/.test(document.querySelector('#main').innerText)]); }, h0 = /#\/(\S+)/.exec(t)[1];
  let b0 = await bad(h0.replace(/%2A/g, '')); ok(b0[0] === out0 && !b0[2], 'matchup: a link that lost its stars opens the same', b0); b0 = await bad('matchup?a=ZZZ&b=nobody&x=*nope*,constructor'); ok(b0[1] === 'ROO' && !b0[0] && !b0[2], 'matchup: a team and a player there aren\'t: your own matchup', b0); await go(h0); await page.waitForSelector('#main .callout.warn'); await page.waitForTimeout(300);
  await page.evaluate(() => document.querySelector('[data-chat="lineup:a"]').click()); let lu = await last(); clean(lu, 'lineup');
  const L = lu.split('\n'), cnt = (k) => (L.find((x) => x.startsWith(k + ': ')) || '').split(', ').length;
  // (a team can be a forward short that week, with two hurt and one taken out: then all it has on Active and Bench, when nobody in the minors is worth the spot)
  const have = await page.evaluate(() => { const E = DP.E, wi = E.lockWeek(); return E.rosters.ROO.filter((p) => !p.G && !p.D && p.r && (p.fs === 'A' || p.fs === 'R') && !E.injuredOut(p, wi) && E.games(p, wi).N).length - 1; });
  ok(cnt('F') <= 12 && cnt('F') >= Math.min(12, have) && have > 8 && cnt('D') === 6 && cnt('G') === 2 && /without/.test(L[1]), 'lineup: 12 F, 6 D, 2 G, without the player taken out', [L, have]);

  // ---- a picture, and the same as text
  await page.evaluate(() => document.querySelector('#m-img').click()); await page.waitForSelector('#sh-text');
  ok(await page.$eval('.modal img', (i) => /^data:image\/png/.test(i.src) && i.src.length > 20000), 'matchup: a picture'); await page.waitForTimeout(500);   // (the first half second ignores taps)
  await page.tap('#sh-text'); ok(await last() === t, 'the picture\'s "Copy as text" is the same text');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  ok(!(await wide()), 'matchup: no sideways scroll at 390 px');

  // ---- the Team Hub's lineup, for the week picked
  await go('team/ROO'); await page.waitForSelector('#t-lineup [data-chat]', { state: 'attached' });
  const wk = await page.evaluate(() => { const s = document.querySelector('#t-week'); s.value = String(+s.value + 1); s.dispatchEvent(new Event('change', { bubbles: true })); return DP.chat.week(+s.value); });
  await page.evaluate(() => document.querySelector('#t-lineup [data-chat]').click()); lu = await last(); clean(lu, 'Team Hub lineup');
  const names = await page.$$eval('#t-lineup .lineup', (g) => g.slice(0, 4).flatMap((x) => [...x.querySelectorAll('a.plink')].map((a) => a.textContent.trim())));
  ok(lu.includes(wk) && names.length === 23 && names.every((x) => lu.includes(x)), 'Team Hub: the 23 players on the page, the week picked', [wk, names.length, lu.split('\n')[0]]);

  // ---- players of every kind
  const kinds = await page.evaluate(() => { const E = DP.E, P = E.P, f = (g) => { const p = P.find(g); return p && p.id; }; return { star: f((p) => p.gm && !p.G && p.sal26 > 8), goalie: f((p) => p.gm && p.G && p.ytd), minors: f((p) => p.ct === 'MNR' && !p.ytd), free: f((p) => !p.gm && p.ytd), waivers: f((p) => !p.gm && p.wv) || '', hurt: f((p) => p.gm && p.inj), both: f((p) => p.fd && p.gm) }; });
  for (const k of Object.keys(kinds)) { if (!kinds[k]) continue; const x = await page.evaluate((i) => DP.chat.player(DP.E.byId[i]), kinds[k]); clean(x, 'player, ' + k); }
  await page.evaluate((i) => DP.quickView(i), kinds.star); await page.waitForSelector('.qv [data-chat^=player]'); await page.waitForTimeout(500); await page.evaluate(() => document.querySelector('.qv [data-chat^=player]').click());
  t = await last(); const nm = await page.evaluate((i) => DP.E.byId[i].n, kinds.star), h = await opens(t, 'player');
  ok(t.startsWith(nm) && !/\*/.test(t), 'player: name first, nothing a chat turns bold', t);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400); await go(h); await page.waitForSelector('#main h1');
  ok((await page.$eval('#main h1', (x) => x.innerText)).includes(nm), 'player: the link opens the same player');
  ok(await page.locator('#main [data-chat^=player]').count() === 1 && !(await wide()), 'player page: one Copy button, no sideways scroll');

  // ---- a trade with players and a pick, from both sides
  const tr = await page.evaluate(() => { const E = DP.E, a = E.rosters.ROO.find((p) => p.sal26 > 2), o = E.teams.find((x) => x !== 'ROO'), b = E.rosters[o].find((p) => p.sal26 > 2), pk = E.P && (DP.league.picks || []).find; return { a: a.id, b: b.id, o, an: a.n, bn: b.n, on: DP.U.teamName(o) }; });
  await go('trade?p=' + encodeURIComponent(tr.b)); await page.waitForSelector('#tr-text', { state: 'attached', timeout: 20000 }).catch(() => {});
  if (await page.locator('#tr-text').count()) {
    await page.evaluate(() => document.querySelector('#tr-text').click()); t = await last(); clean(t, 'trade'); ok(!/\*/.test(t), 'trade: nothing a chat turns bold', t);
    ok(t.includes(tr.bn) && t.includes(tr.on) && /gets/.test(t), 'trade: who gets whom', t);
    await opens(t, 'trade');
    await page.evaluate(() => document.querySelector('#tr-img').click()); await page.waitForSelector('#sh-text'); await page.waitForTimeout(500); await page.tap('#sh-text'); ok(await last() === t, 'trade: the picture\'s text is the same');
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  } else ok(false, 'trade: the page shows the deal and its buttons');

  // ---- every button that copies an address (U.copy itself this time): the stars around a player's id are %2A in it, and it opens the same page
  await page.evaluate(() => { const f = DP.U.copy; window.__stub = f; DP.U.copy = window.__copy; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { window.__t.push(t); return Promise.resolve(); } } }); });
  const link = async (what, route, btn, back) => {
    await go(route); await page.waitForSelector(btn, { state: 'attached', timeout: 20000 }); const want = await page.evaluate(back), was = await page.evaluate(() => window.__t.length); await page.evaluate((b) => document.querySelector(b).click(), btn);
    const u = await last(); ok(await page.evaluate(() => window.__t.length) === was + 1 && /#\/\S*%2A\w+%2A/.test(u) && !/\*/.test(u), what + ': the copied link has no star in it', u);
    await go('rules'); await go(/#\/(\S+)/.exec(u)[1]); await page.waitForSelector(btn, { state: 'attached', timeout: 20000 }); ok(JSON.stringify(await page.evaluate(back)) === JSON.stringify(want) && want.length > 1, what + ': and opens the same', [want, await page.evaluate(back)]);
  };
  await link('Trade Machine', 'trade?p=' + encodeURIComponent(tr.b), '#tr-share', () => [...document.querySelectorAll('#main a.plink')].slice(0, 4).map((a) => a.textContent).concat(document.querySelector('h1').textContent));
  await link('Compare', 'compare?ids=' + tr.a + ',' + tr.b, '#c-share', () => [...document.querySelectorAll('[data-rmc]')].map((b) => b.dataset.rmc));
  { // made on "Full season", it opens on that, whatever the person who opens it looked at last
    const on = () => page.evaluate(() => { const s = document.querySelector('#c-span'); return s && s.selectedOptions[0].text; });
    await go('compare?ids=' + tr.a + ',' + tr.b + '&s=rest'); await page.evaluate(() => { const s = document.querySelector('#c-span'); s.value = 'full'; s.dispatchEvent(new Event('change', { bubbles: true })); document.querySelector('#c-share').click(); }); const u = await last(), here = await page.evaluate(() => location.hash);
    for (const h of [/#\/(\S+)/.exec(u)[1], here.slice(2)]) { await page.evaluate(() => DP.U.store.set('cmpSpan', 'far')); await go('rules'); await go(h); await page.waitForSelector('#c-share', { state: 'attached' }); ok(await on() === 'Full season', 'Compare: a link made on "Full season" opens on it', [await on(), h]); }
    await page.evaluate(() => DP.U.store.set('cmpSpan', ''));
  }
  await go('player/' + tr.a); await page.evaluate(() => DP.jumpFind('copy a link to this page').find((x) => x.key === 'act:link').run()); t = await last(); ok(/#\/player\/%2A\w+%2A$/.test(t), 'search box, "Copy a link to this page": no star in it', t);
  ok(await page.evaluate(() => { DP.U.copy('*Bold* and https://x.y/#/player/*01*?a=*2*, *more*'); return window.__t.pop(); }) === '*Bold* and https://x.y/#/player/%2A01%2A?a=%2A2%2A, *more*', 'only addresses are changed'); await page.evaluate(() => { DP.U.copy = window.__stub; });

  // ---- pictures without their own text: made from their rows
  await go('power'); await page.waitForSelector('#pw-img'); await page.evaluate(() => document.querySelector('#pw-img').click()); await page.waitForSelector('#sh-text'); await page.waitForTimeout(500); await page.tap('#sh-text');
  t = await last(); clean(t, 'power rankings'); ok(t.split('\n').length >= 16 && /https?:/.test(t), 'power rankings: 14 teams and a link', t.split('\n').length);
  ok(!sent.length, 'nothing is sent', sent); ok(!errs.length, 'no page errors', errs);
  await browser.close(); console.log((fails ? fails + ' of ' + n + ' FAILED' : n + '/' + n + ' chat checks passed')); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 600)); process.exit(1); });
