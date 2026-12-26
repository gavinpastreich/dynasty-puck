// Stars that keep the view (assets/js/stars.js), in a browser: the star next to a page's title, a starred tab or filtered table
// that opens exactly the same rows after a reload and on another device (the settings link), old stars and junk in what is kept,
// one light in the menu and one in a phone's bottom bar, rename, order, remove and undo. About 35 seconds.
//   node tools/test/stars_check.js
const K = require('./page_kit.js');
let bad = 0, n = 0; const t0 = Date.now();
const ok = (c, m, x) => { n++; if (!c) bad++; if (!c || process.env.VERBOSE) console.log((c ? '✓ ' : '✗ ') + m + (c || x === undefined ? '' : ': ' + JSON.stringify(x).slice(0, 400))); };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const set = (P, o) => P.evaluate((o) => { Object.keys(o).forEach((k) => localStorage.setItem('dp_' + k, JSON.stringify(o[k]))); }, o);
const kept = (P, k) => P.evaluate((k) => JSON.parse(localStorage.getItem('dp_' + k)), k);
const again = async (P) => { await P.waitForTimeout(250); await P.reload(); await P.waitForFunction(() => window.DP && DP.E && document.querySelector('#main .foot'), null, { timeout: 20000 }); await K.settle(P); };
const frame = (P) => P.evaluate(() => new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f))));
// what is lit: the favorites (not the page's own line in its hub), and the bar
const lit = async (P) => { await frame(P); return P.evaluate(() => ({ nav: [...document.querySelectorAll('#nav [data-star].on')].map((a) => a.getAttribute('href').slice(2)), bar: [...document.querySelectorAll('#tabbar a.on')].map((a) => a.getAttribute('href').slice(2)), cur: document.querySelectorAll('#nav [data-star][aria-current]').length, star: (document.querySelector('.pg-star') || {}).title, on: !!document.querySelector('.pg-star.on') })); };
// a table as it stands: headings and every row shown
const table = (P, id) => P.evaluate((id) => [...document.querySelectorAll('#' + id + ' thead th')].map((t) => t.textContent).concat([...document.querySelectorAll('#' + id + ' tbody tr')].map((r) => { r = r.cloneNode(true); r.querySelectorAll('.av').forEach((x) => x.remove()); return r.textContent; })), id);   // (.av: a photo that hasn't come yet)
const pick = (P, id, i, v) => P.selectOption('#' + id + ' [data-r=f' + i + ']', v);

(async () => {
  const B = await K.chromium.launch();
  let S = await K.open({ browser: B }), P = S.page; P.setDefaultTimeout(8000); const errs = [S.errs];

  // ---- stars of before: pages, some under a name they no longer have; and what isn't a star at all
  await set(P, { team: 'ROO', favs: ['weekly', 'moves', 'cap', 'cap'], tabs: ['live', 'cap', 'trade', 'home'] }); await again(P);
  let r = await P.evaluate(() => ({ favs: DP.favs(), menu: [...document.querySelectorAll('#nav [data-star]')].map((a) => a.textContent), tabs: DP.tabRoutes(), raw: localStorage.getItem('dp_favs') }));
  ok(eq(r.favs, ['weekly', 'feed', 'cap']) && r.menu.length === 3 && eq(r.tabs, ['live', 'cap', 'trade', 'home']) && r.raw === '["weekly","moves","cap","cap"]', 'stars from before: the same pages, the same tabs, nothing rewritten', r);
  const evil = [null, 7, [], {}, 'nopage', '__proto__', { h: 5, n: 'x' }, { h: 'nopage?view=1', n: 'x' }, { h: 'feed?view=moves&at=x&__proto__=1', n: '<img src=x onerror=boom()>\n' + 'x'.repeat(90) }, { h: 'feed', n: 'the page itself' }, { h: 'auction-nowhere?x=1' }, { h: 'players?tv=n~n~s~f.a~~~~pl-t~s', n: '' }, { h: 'x'.repeat(5000), n: 'long' }, 'fa'];
  await set(P, { favs: evil, tabs: [{ h: 'nopage' }, { h: 'players?tv=pl-t~f.Pos', n: { a: 1 } }, 4, 'fa'] }); await again(P);
  r = await P.evaluate(() => ({ s: DP.stars().map((x) => [x.h, x.n]), t: DP.tabList(), img: document.querySelectorAll('#nav img[src=x]').length }));
  ok(r.s.length === 4 && r.s[0][0] === 'feed?view=moves' && r.s[0][1].length === 40 && r.s[1][0] === 'feed' && /^players\?tv=/.test(r.s[2][0]) && r.s[2][1] === 'Players' && r.s[3][0] === 'fa' && !r.img, 'junk among the stars is passed over, a name is only text', r.s);
  ok(r.t.length === 4 && r.t[0].h === 'players?tv=pl-t~f.Pos' && r.t[0].n === 'Players' && eq(r.t.slice(1), ['fa', 'home', 'team']), 'junk in the bar: the usual ones take the place', r.t);
  await P.click('#nav [data-star^="players?"]'); await K.settle(P); ok(await P.evaluate(() => document.querySelectorAll('#pl-t tbody tr').length > 20), 'a star with junk for a table opens the page');
  await set(P, { favs: 'nonsense', tabs: { a: 1 } }); await again(P); ok(await P.evaluate(() => DP.stars().length === 0 && DP.tabRoutes().join() === DP.TAB_DEFAULT.join()), 'something that isn\'t a list at all: none, and the usual tabs');

  // ---- two buttons of one page: each says which it is, in the menu, in Settings and where a page is chosen; alone it goes by the page's name
  await set(P, { favs: ['pickup', 'fa', 'standings'] }); await again(P); await K.go(P, 'settings');
  r = await P.evaluate(() => ({ menu: [...document.querySelectorAll('#nav [data-star]')].map((a) => a.textContent), set: [...document.querySelectorAll('.st-l li .st-n a')].map((a) => a.textContent), pick: [...document.querySelectorAll('#set-fav option')].map((o) => o.textContent).filter((t) => /^Free Agents/.test(t)) }));
  ok(eq(r.menu, ['Free Agents: for next week', 'Free Agents: for good', 'Standings']) && eq(r.set, r.menu) && eq(r.pick, r.menu.slice(0, 2)), 'two favorites of one page have a name each', r);
  await P.evaluate(() => DP.flipFav('fa')); ok(await P.evaluate(() => document.querySelector('#nav [data-star]').textContent) === 'Free Agents', 'and the one that is left the page\'s own');

  // ---- the front door: one tap, as in the menu
  await set(P, { favs: [], tabs: null }); await again(P); await K.go(P, 'feed'); r = await lit(P); ok(r.star === 'Add this page to favorites' && !r.on, 'a star next to the title', r);
  ok(await P.evaluate(() => document.querySelector('#main h1').textContent) === 'League Feed', 'the title itself stays as it was');
  await P.focus('.pg-star'); await P.keyboard.press('Enter'); r = await lit(P); ok(eq(await kept(P, 'favs'), ['feed']) && r.on && eq(r.nav, ['feed']) && await P.evaluate(() => document.activeElement.className.includes('pg-star') && document.activeElement.getAttribute('aria-pressed') === 'true'), 'one press stars the page; the keyboard stays there', r);
  // ---- a tab: asks
  await P.click('[data-tview=moves]'); await P.click('.pg-star'); r = await P.evaluate(() => ({ v: document.querySelector('.modal form input').value, t: document.querySelector('#modal-body').textContent }));
  ok(r.v === 'Pickups & drops' && /League Feed as it is now/.test(r.t) && /Remove the page itself/.test(r.t), 'on a tab it asks, with a name to start from', r);
  await P.fill('.modal form input', 'Transactions'); await P.keyboard.press('Enter'); r = await lit(P);
  ok(eq(await kept(P, 'favs'), ['feed', { h: 'feed?view=moves', n: 'Transactions' }]) && eq(r.nav, ['feed?view=moves']) && r.cur === 1 && r.on && r.star === 'Your star for this view', 'kept under its name, and it alone is lit', [await kept(P, 'favs'), r]);
  await P.click('[data-tview=all]'); r = await lit(P); ok(eq(r.nav, ['feed']) && r.on, 'the other tab: the page\'s own star is lit', r);
  await P.click('#nav [data-star="feed?view=moves"]'); await K.settle(P); r = await lit(P); ok(eq(r.nav, ['feed?view=moves']) && await P.$eval('[data-tview=moves]', (b) => b.classList.contains('on')), 'opened from the menu: that tab', r);
  await P.click('[data-tview=all]'); await P.click('#nav [data-star="feed?view=moves"]'); await K.settle(P); ok(await P.$eval('[data-tview=moves]', (b) => b.classList.contains('on')) && await P.evaluate(() => scrollY) === 0, 'another tab since, the address still the star\'s: its star brings the view back');
  await K.go(P, 'live'); ok(eq((await lit(P)).nav, []), 'elsewhere neither is lit');
  await K.go(P, 'player/' + await P.evaluate(() => DP.E.P.find((x) => /McDavid/.test(x.n)).id)); ok(/McDavid/.test(await P.evaluate(() => DP.starIdea())) && !await P.$('.pg-star'), 'a page that isn\'t in the menu, a player\'s own, goes by its heading');

  // ---- a filtered table: position, search, order, a hidden column, and another part of the page
  await K.go(P, 'players?view=proj'); await pick(P, 'pl-t', 0, 'D'); await P.fill('#pl-t [data-r=q]', 'an'); await P.click('#pl-t thead th:nth-child(8)');
  await P.click('#pl-t [data-r=cols]'); await P.uncheck('.tc-l li:nth-child(3) input'); await P.keyboard.press('Escape'); await P.waitForTimeout(150);
  const T1 = await table(P, 'pl-t'); await P.click('.pg-star'); r = await P.$eval('.modal form input', (e) => e.value); ok(/Defensemen/.test(r) && !/undefined|null/.test(r), 'a filtered table: the name says what is on', r);
  await P.fill('.modal form input', 'My D'); await P.click('.modal form .btn'); r = await lit(P); const h1 = r.nav[0]; ok(r.nav.length === 1 && /^players\?tv=.*&view=proj$/.test(h1), 'starred, and lit', r);
  await K.go(P, 'home'); await again(P); await P.click('#nav [data-star^="players?"]'); await K.settle(P); const T2 = await table(P, 'pl-t');
  ok(T1.length > 15 && eq(T1, T2), 'after a reload the star opens exactly the same table', [T1.length, T2.length]); ok(await P.evaluate(() => [...document.querySelectorAll('#pl-t .tv-row .chip')].map((c) => c.textContent).join()) === 'Normal,My D', 'the table says which star it is, with Normal next to it');
  // only the order changed: still the star you came by; "keep" takes the change over
  await P.click('#pl-t thead th:nth-child(6)'); r = await lit(P); ok(eq(r.nav, [h1]) && !r.on, 'its table sorted another way: still that star', r); const T3 = await table(P, 'pl-t');
  await P.click('#nav [data-star^="players?"]'); await K.settle(P); ok(eq(await table(P, 'pl-t'), T1) && (await lit(P)).on, 'its star again: the table as it was starred'); await P.click('#pl-t thead th:nth-child(6)'); await frame(P);
  await P.click('.pg-star'); await P.click('[data-st=keep]'); r = await lit(P); ok(r.on && r.nav.length === 1 && r.nav[0] !== h1 && (await kept(P, 'favs')).length === 3, 'kept in the star', r); await P.click('#undo'); ok((await lit(P)).nav[0] === h1 && !(await lit(P)).on, 'and undone'); await P.click('.pg-star'); await P.click('[data-st=keep]');
  await P.click('#pl-t .chip:has-text("Normal")'); await K.settle(P); r = await lit(P); ok(eq(r.nav, []) && !r.on, 'the page without the filters is not that star', r);
  // a saved view opens as itself; two tables on one page; a week isn't kept
  await P.evaluate(() => { window.__was = DP.ui.ask; DP.ui.ask = () => Promise.resolve('Free goalies'); }); await K.go(P, 'players'); await pick(P, 'pl-t', 0, 'G'); await pick(P, 'pl-t', 2, '__fa'); await P.click('#pl-t .tv-s'); await P.waitForTimeout(60); const T4 = await table(P, 'pl-t');
  await P.click('.pg-star'); ok(await P.$eval('.modal form input', (e) => e.value) === 'Free goalies', 'a saved view gives the star its name'); await P.click('.modal form .btn'); await K.go(P, 'live'); await P.click('#nav [data-star]:has-text("Free goalies")'); await K.settle(P);
  ok(eq(await table(P, 'pl-t'), T4) && await P.evaluate(() => [...document.querySelectorAll('#pl-t .tv-row .chip')].map((c) => c.textContent + c.getAttribute('aria-pressed')).join()) === 'Normalfalse,Free goaliestrue', 'and the star opens it as that view, not as a second one');
  await K.go(P, 'form?k=G'); await P.waitForSelector('#fm-qs tbody tr'); await P.click('#fm-all > summary'); await P.waitForSelector('#fm-t tbody tr'); await pick(P, 'fm-t', 0, 'fa'); await P.click('#fm-qs thead th:nth-child(3)'); const b1 = [await table(P, 'fm-t'), await table(P, 'fm-qs')]; await P.click('.pg-star'); await P.click('.modal form .btn'); await K.go(P, 'live'); await P.click('#nav [data-star^="form?"]'); await K.settle(P); await P.waitForSelector('#fm-qs tbody tr');
  ok(eq([await table(P, 'fm-t'), await table(P, 'fm-qs')], b1) && (await lit(P)).nav.length === 1, 'both tables of a page come back', await lit(P)); await K.go(P, 'players'); await P.click('#pl-t th:has-text("Age")'); ok(await P.evaluate(() => DP.starIdea()) === 'Players by Age', 'a name when only the order was changed', await P.evaluate(() => DP.starIdea()));
  await K.go(P, 'matchup?w=14&a=ROO&b=CGN'); r = await P.evaluate(() => DP.viewNow().h); ok(r === 'matchup?a=ROO&b=CGN', 'a week isn\'t part of a star', r); await P.click('.pg-star'); ok(await P.evaluate(() => /current one/.test(document.querySelector('#modal-body').textContent)), 'and the panel says so'); await P.keyboard.press('Escape');
  // from the search
  await K.go(P, 'cap?team=CGN'); await P.keyboard.press('/'); await P.keyboard.type('star this view'); await P.waitForTimeout(150); await P.keyboard.press('Enter'); await P.waitForSelector('.modal form input'); ok(/Colganites/.test(await P.$eval('.modal form input', (e) => e.value)), 'from the search box too'); await P.keyboard.press('Escape');

  // the page's first button by its long address is the page itself; another button isn't
  await P.evaluate(() => { window.__favs = DP.U.store.get('favs', []); DP.setFavs(window.__favs.concat(['rules'])); }); const L3 = []; for (const h of ['rules', 'rules?view=rules', 'rules?view=methods']) { await K.go(P, h); await P.waitForFunction(() => /^rules/.test(DP.viewNow().h), null, { timeout: 8000 }).catch(() => 0); L3.push([await P.evaluate(() => DP.viewNow().h), (await lit(P)).on]); }
  ok(eq(L3, [['rules', true], ['rules', true], ['rules?view=methods', false]]), 'a page starred is lit by its long address too', L3); await P.evaluate(() => { DP.setFavs(window.__favs); });

  // a page that draws itself again keeps its star
  await K.go(P, 'live'); ok(await P.evaluate(async () => { const m = document.querySelector('#main'), h = m.querySelector('.page-head'); h.outerHTML = '<div class="page-head"><h1>Live</h1></div>'; await new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f))); return !!m.querySelector('h1 + .pg-star'); }), 'a page that draws itself again has its star back before it is seen');

  // ---- Settings: rename, order, remove, the bar
  await K.go(P, 'settings'); const names = () => P.evaluate(() => [...document.querySelectorAll('.st-l li .st-n a')].map((a) => a.textContent)), N0 = await names(); ok(N0.length === 5 && N0[0] === 'League Feed' && N0[1] === 'Transactions', 'Settings lists them', N0);
  await P.selectOption('[data-bar="1"]', 'feed?view=moves'); ok(eq((await kept(P, 'tabs'))[1], { h: 'feed?view=moves', n: 'Transactions' }), 'a star in the bar', await kept(P, 'tabs'));
  await P.evaluate(() => { DP.ui.ask = (m, o, x) => Promise.resolve(x.input + ' (new)'); }); await P.click('[data-stname="feed?view=moves"]'); await P.waitForTimeout(60);
  ok((await names())[1] === 'Transactions (new)' && (await kept(P, 'tabs'))[1].n === 'Transactions (new)' && await P.evaluate(() => /Transactions \(new\)/.test(document.querySelector('#nav').textContent)), 'renamed in the list, the menu and the bar', await names());
  await P.focus('.st-l li:nth-child(2) [data-mv="-1"]'); await P.keyboard.press('Enter'); r = await P.evaluate(() => [document.activeElement.dataset.mv, document.activeElement.closest('li').dataset.h, document.querySelector('#st-say').textContent, document.querySelector('#nav [data-star]').dataset.star]);
  ok(eq(r, ['1', 'feed?view=moves', 'Transactions (new) is number 1 of 5', 'feed?view=moves']) && eq((await kept(P, 'favs'))[1], 'feed'), 'moved to the top with the keyboard, which goes to the other arrow; said, and in the menu', r);
  await P.evaluate(() => document.querySelector('.st-l').scrollIntoView({ block: 'center' })); const at = async (i) => P.locator('.st-l li:nth-child(' + i + ') .tc-h').boundingBox(), a = await at(5), b = await at(1); await P.mouse.move(a.x + 5, a.y + 12); await P.mouse.down(); await P.mouse.move(a.x + 5, a.y - 30, { steps: 4 }); await P.mouse.move(b.x + 5, b.y + 5, { steps: 10 }); await P.mouse.up(); ok((await names())[0] === N0[4], 'dragged to the top', await names());
  const N1 = await names(), F1 = await kept(P, 'favs'); await P.click('[data-unfav="feed?view=moves"]'); ok((await names()).length === 4, 'removed'); await P.click('#undo'); ok(eq(await names(), N1) && eq(await kept(P, 'favs'), F1), 'and back in its place');
  await P.click('#nav [data-fav="feed?view=moves"]'); ok((await names()).length === 4 && (await kept(P, 'tabs'))[1].n === 'Transactions (new)', 'the ★ in the menu does the same; the bar keeps its own'); await P.keyboard.press('Control+z'); ok(eq(await names(), N1), 'Ctrl+Z');
  await K.go(P, 'mypage'); await P.click('.mp-cust summary'); await P.check('[data-favpick="fa"]'); ok(eq(await kept(P, 'favs'), F1.concat(['fa'])) && await P.$eval('[data-tab="1"]', (e) => e.value) === 'feed?view=moves', 'My Page adds a page and leaves the views alone', await kept(P, 'favs')); await P.uncheck('[data-favpick="fa"]'); ok(eq(await kept(P, 'favs'), F1), 'and takes it off');

  // ---- another device, by the link: a phone
  const url = await P.evaluate(() => DP.setupCode(DP.setupNow()).then((c) => '#/settings?c=' + c)); await S.ctx.close();
  S = await K.open({ browser: B, phone: true, ask: (d) => d.accept() }); P = S.page; errs.push(S.errs); await P.evaluate((u) => { location.hash = u; }, url); await P.waitForFunction(() => DP.stars().length === 5, null, { timeout: 8000 }).catch(() => {});
  ok(eq(await kept(P, 'favs'), F1) && (await kept(P, 'tabs'))[1].n === 'Transactions (new)', 'the settings link carries the stars and the bar', await kept(P, 'favs')); await K.settle(P);
  await P.evaluate((h) => { location.hash = '#/' + h; }, h1); await K.settle(P); const cut = (T) => T.map((x) => x.replace(/\s+/g, '')).sort(); const T5 = await table(P, 'pl-t'); ok(T1.length > 15 && T5.length > 15 && T5.slice(-8).every((x) => cut(T1).join('|').includes(x.replace(/\s+/g, '').slice(0, 12))), 'the same star there: the same players', [T1.length, T5.length]);
  const star3 = F1.filter((x) => /^players\?tv=.*view=proj/.test(x.h))[0].h; await P.setViewportSize(K.DESK); await K.go(P, 'live'); await K.go(P, star3); ok(eq((await table(P, 'pl-t')).map((x) => x.replace(/ [▾▴]$/, '')).sort(), T3.map((x) => x.replace(/ [▾▴]$/, '')).sort()), 'on a screen as wide as the first one: row for row'); await P.setViewportSize(K.PHONE);
  await P.click('#tabbar a:nth-child(2)'); await K.settle(P); r = await lit(P); ok(eq(r.bar, ['feed?view=moves']) && await P.$eval('[data-tview=moves]', (x) => x.classList.contains('on')), 'the bar opens it and lights it', r); await P.tap('[data-tview=all]'); ok(eq((await lit(P)).bar, []), 'another tab of the page: not lit');
  const fits = () => P.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth && [...document.querySelectorAll('#tabbar a, #tabbar button')].every((x) => x.getBoundingClientRect().width <= document.documentElement.clientWidth / 5 + 1));
  for (const w of [320, 390]) { await P.setViewportSize({ width: w, height: 800 }); for (const p of ['settings', 'feed?view=moves', 'team', 'offseason']) { await K.go(P, p); const z = await P.evaluate(() => { const b = document.querySelector('.pg-star'), h = b && b.previousElementSibling.getBoundingClientRect(), r = b && b.getBoundingClientRect(); return b && { w: r.width, h: r.height, right: r.right <= document.documentElement.clientWidth, by: r.top < h.bottom }; }); ok(await fits() && z && z.w >= 36 && z.h >= 36 && z.right && z.by, 'phone, ' + w + ' px: ' + p + ' fits, the star is beside the title', z); } }
  await P.tap('.pg-star'); ok(await P.evaluate(() => /favorites/i.test(document.querySelector('#toast').textContent)), 'a tap on a phone');
  ok(!errs.flat().length, 'no errors', errs.flat().slice(0, 3));
  await B.close();
  console.log((bad ? bad + ' of ' + n + ' checks failed' : 'Stars that keep the view: all ' + n + ' checks passed') + ', ' + Math.round((Date.now() - t0) / 1000) + ' s'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
