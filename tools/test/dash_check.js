// The Dashboard your way (assets/js/dash.js), in a browser: cards moved with the keyboard and by dragging, put away, shown again,
// undone and back to normal; what a card that is put away would have worked out isn't; a card nobody has arranged yet, the
// one-time note and junk in what is kept; no team; Settings and the setup link; a phone. About 30 seconds.
//   node tools/test/dash_check.js
const K = require('./page_kit.js');
let bad = 0, n = 0; const t0 = Date.now(), DAY = 864e5;
const ok = (c, m, x) => { n++; if (!c) bad++; if (!c || process.env.VERBOSE) console.log((c ? '✓ ' : '✗ ') + m + (c || x === undefined ? '' : ': ' + JSON.stringify(x).slice(0, 400))); };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const NORMAL = ['needs', 'week', 'since', 'tiles', 'news', 'board', 'activity'];
const kept = (P) => P.evaluate(() => JSON.parse(localStorage.getItem('dp_dash')));
const put = (P, o) => P.evaluate((o) => { Object.keys(o).forEach((k) => (o[k] === null ? localStorage.removeItem('dp_' + k) : localStorage.setItem('dp_' + k, JSON.stringify(o[k])))); }, o);
const again = async (P) => { await P.waitForTimeout(250); await P.reload(); await P.waitForFunction(() => window.DP && DP.E && document.querySelector('#main .foot'), null, { timeout: 20000 }); await K.settle(P); };
// the page's cards from the top, by what they are
const cards = (P) => P.evaluate(() => [...document.querySelectorAll('#main > *')].map((e) => (e.matches('.needs') ? 'needs' : e.matches('.hero.yw') ? 'week' : e.matches('.stats6') ? 'tiles' : e.id === 'newscard' ? 'news' : e.matches('.since') ? 'since' : e.querySelector('.mini-board') ? 'board' : /^League activity/.test((e.querySelector('h2') || {}).textContent) ? 'activity' : e.id === 'newlook' ? 'newlook' : e.id === 'tour-nudge' ? 'tour' : null)).filter(Boolean));
const rows = (P) => P.evaluate(() => [...document.querySelectorAll('.dz > li')].map((l) => l.dataset.k));
const said = (P) => P.evaluate(() => document.querySelector('#dz-say').textContent);
const foot = (P) => P.evaluate(() => document.querySelector('.dz-foot').textContent);

(async () => {
  const B = await K.chromium.launch();
  let S = await K.open({ browser: B }), P = S.page; const errs = [S.errs]; P.setDefaultTimeout(8000);
  const visit = Date.now() - 6 * DAY; await put(P, { team: 'ROO', tourSeen: true, visitSince: visit, visitAt: Date.now(), newlook: { at: visit, ok: 1 } }); await K.go(P, 'home'); await again(P);

  // ---- as it comes
  let c = await cards(P); const all = c.slice(); ok(eq(c, NORMAL.filter((k) => c.includes(k))) && ['needs', 'week', 'tiles', 'board', 'activity'].every((k) => c.includes(k)), 'the Dashboard as it comes', c); ok(await foot(P) === 'Arrange this page' && !(await kept(P)), 'one small link at its foot, nothing kept');
  // ---- "Best pickup" comes after the first look, its place kept: what DP.pickupData names, or no line when nobody helps enough
  for (const t of ['SPG', 'M.M', 'BULLIES', 'ROO']) {
    const r = await P.evaluate((t) => { DP.setTeam(t); if (location.hash !== '#/home') location.hash = '#/home'; const l = document.querySelector('[data-pick]'), s = document.querySelector('#home-score'); return { at: l && !l.hidden ? l.innerText.trim() : null, y: s ? s.getBoundingClientRect().height : 0 }; }, t); await K.settle(P); await P.waitForTimeout(300);
    const x = await P.evaluate(() => { const E = DP.E, me = DP.state.team, wi = E.lockWeek(), l = document.querySelector('[data-pick]'), due = wi !== null && E.opponent(me, wi) && !DP.early(0), k = due ? DP.pickupData(me, wi, 40).good[0] : null, w = k && k.gain >= 0.15 && k.net >= E.WASH ? k.p.n : null, s = document.querySelector('#home-score'); return { due: !!due, w, t: l && !l.hidden ? l.innerText.trim() : null, ul: l && !l.hidden ? !l.parentNode.hidden : true, y: s ? s.getBoundingClientRect().height : 0, s: s ? s.innerText : '' }; });
    ok(x.due === (r.at !== null) && (x.w ? !!x.t && x.t.includes(': ' + x.w + ' (') && !/…/.test(x.t) && x.ul : x.t === null), t + ': the best pickup is filled in, or its line is gone', [r, x]);
    ok(!/50% to win.*to win/.test(x.s) && (!r.y || Math.abs(x.y - r.y) < 30), t + ': the score line keeps the odds\' place', [r, x]);
  }
  const week0 = await P.evaluate(() => document.querySelector('.hero.yw').innerText.replace(/\s+/g, ' ')), hist = await P.evaluate(() => history.length);
  await P.focus('[data-dz=in]'); await P.keyboard.press('Enter'); let r = await P.evaluate(() => ({ h: location.hash, y: scrollY, f: document.activeElement.dataset.dz, t: document.querySelector('.dz-top').textContent, n: document.querySelectorAll('.needs').length, inert: [...document.querySelectorAll('.dz-c')].every((x) => x.inert), clip: Math.max(...[...document.querySelectorAll('.dz > li')].map((x) => x.offsetHeight)) }));
  ok(r.h === '#/home?arrange=1' && r.y === 0 && r.f === 'out' && /always stays first/.test(r.t) && !r.n && r.inert && r.clip < 200, 'arranging: at the top, on Done, says what stays first, the cards cut short', r);
  ok(eq(await rows(P), NORMAL.slice(1)), 'every card has its line, also one with nothing in it now', await rows(P));

  // ---- move: keyboard, dragging
  await P.focus('.dz [data-card=board][data-mv="-1"]'); for (let i = 0; i < 4; i++) await P.keyboard.press('Enter');
  r = await P.evaluate(() => [document.activeElement.dataset.card, document.activeElement.dataset.mv]); ok(eq(await rows(P), ['board', 'week', 'since', 'tiles', 'news', 'activity']) && eq(r, ['board', '1']) && await said(P) === 'Around the league is number 1 of 6', 'moved to the top with the keyboard, which stays on that card; it is said', [await rows(P), r, await said(P)]);
  ok(eq(await kept(P), { o: ['board', 'week', 'since', 'tiles', 'news', 'activity'], h: [] }), 'kept', await kept(P));
  await P.evaluate(() => scrollTo(0, document.querySelector('.dz').getBoundingClientRect().top + scrollY - 310)); /* (the warning about old numbers on top pushed the last cards below the screen: red on a day without a refresh) */ const box = (k) => P.locator('.dz li[data-k=' + k + '] .tc-h').boundingBox(), a = await box('tiles'), b = await box('board'); await P.mouse.move(a.x + 5, a.y + 10); await P.mouse.down(); await P.mouse.move(a.x + 5, a.y - 40, { steps: 5 }); await P.mouse.move(b.x + 5, b.y + 12, { steps: 12 }); await P.mouse.up();
  ok((await rows(P))[0] === 'tiles', 'dragged to the top', await rows(P)); await P.click('.dz [data-card=tiles][data-mv="1"]');
  // ---- hide, undo, show
  await P.click('.dz [data-card=activity][data-dz=hide]'); ok(!(await rows(P)).includes('activity') && await P.evaluate(() => /Hidden: League activity/.test(document.querySelector('#toast').textContent)), 'hidden, with a way back'); await P.click('#undo'); ok((await rows(P)).includes('activity') && !(await kept(P)).h.length, 'undone');
  await P.click('.dz [data-card=activity][data-dz=hide]'); await P.click('.dz [data-card=news][data-dz=hide]'); await P.click('[data-card=news][data-dz=show]'); ok((await rows(P)).join() === 'board,tiles,week,since,news' && await P.evaluate(() => document.activeElement.dataset.card) === 'news', 'shown again, in its place', await rows(P));
  await P.click('[data-dz=out]'); await K.settle(P); c = await cards(P); r = await P.evaluate(() => [location.hash, document.activeElement.tagName]); const mine = ['needs', 'board', 'tiles', 'week', 'since', 'news'].filter((k) => all.includes(k));
  ok(eq(c, mine) && eq(r, ['#/home', 'H1']) && /1 card hidden/.test(await foot(P)), 'Done: the page in that order, without the hidden card', [c, r]);
  await again(P); ok(eq(await cards(P), mine) && await P.evaluate(() => history.length) <= hist + 1, 'after a reload too; arranging is no extra step for Back', await cards(P));

  // ---- a hidden card's work isn't done
  await P.evaluate(() => { window.__n = {}; ['activityHtml', 'sinceCard', 'sinceData', 'newsCard', 'liveOdds', 'liveNow', 'getSim', 'teamSummary', 'calendarData', 'pickupData', 'loadDays', 'matchFlow', 'stakes', 'goalieWatch', 'loadDepthLog', 'poStatus', 'needsCard'].forEach((k) => { const f = DP[k]; if (f) DP[k] = function () { __n[k] = (__n[k] || 0) + 1; return f.apply(this, arguments); }; }); ['matchupProbs', 'liveScore', 'actual'].forEach((k) => { const f = DP.E[k]; DP.E[k] = function () { __n[k] = (__n[k] || 0) + 1; return f.apply(this, arguments); }; }); });
  const work = async (h) => { await P.evaluate((h) => { __n = {}; DP.U.store.set('dash', { o: [], h: h }); location.hash = '#/rules'; }, h); await K.settle(P); await P.evaluate(() => { __n = {}; }); await K.go(P, 'home'); await P.waitForTimeout(250); return P.evaluate(() => __n); };
  const full = await work([]); ok(['activityHtml', 'newsCard', 'liveNow', 'getSim', 'teamSummary', 'calendarData', 'pickupData', 'loadDays', 'stakes'].every((k) => full[k]), 'with every card, each of them is worked out', full);
  r = await work(['week', 'tiles', 'news', 'since', 'board', 'activity']); ok(eq(Object.keys(r), Object.keys(r).filter((k) => ['needsCard', 'actual', 'poStatus'].includes(k))), 'with every card put away, only what needs me today is', r); ok(eq(await cards(P), ['needs']) && /6 cards hidden/.test(await foot(P)), '“What needs me today” and the link stay', await cards(P));
  r = await work(['week']); ok(!r.calendarData && !r.pickupData && !r.loadDays && !r.stakes && !r.goalieWatch && r.teamSummary && r.liveNow, 'without your week: no lineup, pickup or day-by-day work', r);
  r = await work(['tiles', 'week']); ok(!r.getSim && !r.teamSummary && r.activityHtml && r.liveNow, 'without the numbers too: no season simulation', r); r = await work(['activity', 'since', 'news']); ok(!r.activityHtml && !r.sinceCard && !r.sinceData && !r.newsCard && !r.loadDepthLog, 'the same for the feed, the news and the last visit', r);
  await work(['board']); await P.waitForTimeout(600); const week1 = await P.evaluate(() => document.querySelector('.hero.yw').innerText.replace(/\s+/g, ' ')); ok(week1 === week0 && !(await cards(P)).includes('board'), 'without the league board, your week says what it said with it', [week0, week1]);

  // ---- what isn't there all the time, and what somebody else could have put in
  await put(P, { dash: { o: ['activity', 'board', 'oldcard', 'tiles', 'week'], h: ['gone'] } }); await again(P); c = await cards(P); ok(eq(c, ['needs', 'activity', 'board', 'tiles', 'news', 'week', 'since'].filter((k) => all.includes(k))) && await foot(P) === 'Arrange this page', 'a card that is new since shows after the one it follows normally; one that is gone is passed over', c);
  await P.click('[data-dz=in]'); await P.click('.dz [data-card=week][data-mv="-1"]'); r = await kept(P); ok(r.o.includes('oldcard') && eq(r.h, ['gone']), 'and stays in what is kept', r);
  await put(P, { visitAt: visit, newlook: null, dash: { o: ['board'], h: ['activity'] }, favs: ['moves'] }); await P.evaluate(() => { location.hash = '#/home'; }); await again(P); c = await cards(P); ok(c[0] === 'newlook' && c[1] === 'needs' && !c.includes('activity') && !c.includes('news'), 'the one-time note about the new look comes on top, whatever was arranged', c); await P.click('[data-act=look-seen]'); await put(P, { tourSeen: null }); await again(P); c = await cards(P); ok(c.indexOf('tour') === c.indexOf('week') + 1, 'the tour\'s invitation stays under your week', c);
  for (const j of ['x', 5, [], { o: 7, h: { a: 1 } }, { o: ['<img src=x>', null, 'week', 'week', '__proto__'], h: ['needs', ['week'], 'constructor'] }]) { await put(P, { dash: j, newsTop: null }); await P.evaluate(() => DP.render()); ok(eq((await cards(P)).filter((k) => k !== 'tour'), all), 'junk is ignored: ' + JSON.stringify(j), await cards(P)); }

  // ---- Settings, another device, back to normal
  await put(P, { tourSeen: true, dash: { o: ['activity', 'week', 'tiles', 'news', 'since', 'board'], h: ['tiles'] } }); await K.go(P, 'settings'); ok(await P.evaluate(() => /Hidden: Your numbers/.test(document.querySelector('#set-dash').textContent)), 'Settings says what is hidden', await P.evaluate(() => document.querySelector('#set-dash').textContent));
  const url = await P.evaluate(() => DP.setupCode(DP.setupNow()).then((c) => '#/settings?c=' + c));
  await P.click('#set-dash [data-dz=reset]'); ok(!(await kept(P)) && !(await P.$('#set-dash [data-dz=reset]')), 'back to normal from there'); await P.click('#undo'); ok((await kept(P)).h[0] === 'tiles', 'and undone'); await P.click('#set-dash a'); await K.settle(P); await P.click('[data-dz=reset]'); ok(!(await kept(P)) && eq(await rows(P), NORMAL.slice(1)) && await P.$eval('[data-dz=reset]', (x) => x.disabled), 'back to normal in one tap while arranging'); await P.click('[data-dz=out]'); await K.settle(P); ok(eq(await cards(P), all), 'the page as it came', await cards(P));
  await P.evaluate(() => { DP.setTeam(null); }); await K.settle(P); c = await cards(P); await P.click('[data-dz=in]'); ok(eq(await rows(P), ['since', 'news', 'board', 'activity']) && await P.evaluate(() => !/needs me/.test(document.querySelector('.dz-top').textContent)), 'without a team: only the cards that need none', await rows(P)); await S.ctx.close();

  S = await K.open({ browser: B, phone: true, ask: (d) => d.accept() }); P = S.page; errs.push(S.errs); P.setDefaultTimeout(8000); await P.evaluate((u) => { location.hash = u; }, url); await P.waitForFunction(() => localStorage.getItem('dp_dash')).catch(() => {}); ok(eq(await kept(P), { h: ['tiles'], o: ['activity', 'week', 'tiles', 'news', 'since', 'board'] }) || (await kept(P)).o[0] === 'activity', 'the setup link carries it', await kept(P));
  await K.go(P, 'home'); c = await cards(P); ok(c.filter((k) => k !== 'tour')[1] === 'activity' && !c.includes('tiles'), 'the same Dashboard on the other device', c);
  for (const w of [320, 390]) { await P.setViewportSize({ width: w, height: 760 }); await K.go(P, 'rules'); await K.go(P, 'home?arrange=1'); r = await P.evaluate(() => { scrollTo(0, 400); const t = document.querySelector('[data-dz=out]').getBoundingClientRect(), b = [...document.querySelectorAll('.dz-b button')].map((x) => x.getBoundingClientRect()); return { wide: document.documentElement.scrollWidth > document.documentElement.clientWidth, done: t.top > 0 && t.bottom < innerHeight, small: b.filter((x) => x.height < 34 || x.width < 34 || x.right > document.documentElement.clientWidth).length, row: Math.max(...[...document.querySelectorAll('.dz-b')].map((x) => x.offsetHeight)) }; }); ok(!r.wide && r.done && !r.small && r.row < 90, 'phone, ' + w + ' px: arranging fits, Done stays in reach', r); }
  await P.evaluate(() => scrollTo(0, 0)); await P.tap('.dz [data-card=board][data-dz=hide]'); await P.tap('[data-dz=out]'); await K.settle(P); ok(!(await cards(P)).includes('board') && /2 cards hidden/.test(await foot(P)), 'with a finger');

  // ---- a browser that keeps nothing (blocked, or full): it says so, never "Hidden", "added" or "on your watchlist"
  await P.evaluate(() => { const f = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (this === localStorage) throw new DOMException('full', 'QuotaExceededError'); return f.call(this, k, v); }; });
  const tells = async (fn) => { await P.evaluate(() => DP.U.toast('-')); await P.evaluate(fn); await P.waitForTimeout(250); return P.evaluate(() => document.querySelector('#toast').innerText); }, no = [];
  await K.go(P, 'home?arrange=1'); no.push(await tells(() => document.querySelector('.dz [data-dz=hide]').click())); no.push(await tells(() => DP.watch.flip(Object.keys(DP.radarView().by)[0])));
  await K.go(P, 'mypage'); await P.evaluate(() => document.querySelector('#mp-add').click()); no.push(await tells(() => document.querySelector('[data-add]').click()));
  ok(no.every((x) => /^This browser won't keep it/.test(x)), 'nothing can be kept: hiding a card, a star and a new widget say so', no);
  await K.go(P, 'settings'); const pick = (q) => `(() => { const s = document.querySelector('${q}'); s.value = [...s.options].map((o) => o.value).filter((v) => v && v !== s.value)[0]; s.dispatchEvent(new Event('change', { bubbles: true })); })()`, no2 = [];
  for (const q of ['#set-start', '[data-bar]', '[data-qset=mode]']) no2.push(await tells(pick(q))); no2.push(await tells(() => document.querySelector('[data-set=theme]:not(.on)').click()));
  ok(no2.every((x) => /^This browser won't keep it/.test(x)), '... and so do the choices in Settings', no2);
  ok(!errs.flat().length, 'no errors', errs.flat().slice(0, 3));
  await B.close();
  console.log((bad ? bad + ' of ' + n + ' checks failed' : 'The Dashboard your way: all ' + n + ' checks passed') + ', ' + Math.round((Date.now() - t0) / 1000) + ' s'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
