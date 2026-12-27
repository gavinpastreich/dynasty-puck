// "Show me around", the tour over the real pages (assets/js/showme.js), and the film of it, on a laptop, a phone and a very small phone:
//   node tools/test/showme_check.js        about two minutes
// Every page in the menu has its line and every line opens its page; at every step the box is whole on the screen, what it talks about is
// ringed and not under the box, and the keyboard is in it. Next, Back, the list of steps, the arrow keys, Escape and Tab; a click on a ringed
// tab or section takes the tour along, one on the dim page does nothing; Back in the browser leads to where it began. Picking a team on the
// way, a window that gets narrow, ending it anywhere leaves nothing behind. Then the two lines in the menu, and the film. Low screens (a phone held
// sideways, a browser at 200%), larger text, a menu with stars in a low window, a part that comes late, and the words after the season.
const fs = require('fs'), path = require('path'), K = require('./page_kit.js');
let n = 0, bad = 0; const t0 = Date.now(), ok = (c, m, x) => { n++; if (!c) { bad++; console.log('✗ ' + m + (x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 500))); } };
const step = (p) => p.evaluate(() => (window.DP && DP.showStep ? DP.showStep() : null)), errs = [];
const at = async (p, k) => { await p.waitForFunction((k) => DP.showStep && DP.showStep() === k, k, { timeout: 15000 }); await p.waitForFunction(() => document.querySelector('#main .foot') && document.activeElement && document.activeElement.closest('#showme section'), null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(330); };
const start = async (p) => { await p.waitForFunction(() => window.DP && DP.showAround); await p.evaluate(() => DP.showAround()); await at(p, 'hello'); };
const next = async (p) => { const k = (await step(p)).split(':')[0]; await p.keyboard.press('ArrowRight'); await p.waitForFunction((k) => (DP.showStep() || '-').split(':')[0] !== k, k, { timeout: 15000 }); await at(p, await step(p)); };
// what is on the screen: the box, the rings, whether one stands under the other (once they stand still: a ring glides to its next place)
const still = (p) => p.evaluate(async () => { const now = () => [...document.querySelectorAll('.shm-r, #showme section, .modal')].map((x) => Object.values(x.getBoundingClientRect().toJSON()).join()).join('|'); let a = now(), n = 0; for (let i = 0; i < 40 && n < 2; i++) { await new Promise((r) => setTimeout(r, 70)); const b = now(); n = a === b ? n + 1 : 0; a = b; } });
const see = async (p) => { await still(p); return p.evaluate(() => {
  const b = document.querySelector('#showme section').getBoundingClientRect(), R = [...document.querySelectorAll('.shm-r')].filter((x) => !x.hidden).map((x) => x.getBoundingClientRect()), W = document.documentElement.clientWidth, H = innerHeight, f = document.querySelector('.shm-f .primary').getBoundingClientRect(), e = document.querySelector('#showme [data-a="end"]').getBoundingClientRect(), more = document.querySelector('#tabbar [data-act="menu"]'), m = more && more.getClientRects().length ? more.getBoundingClientRect() : null;
  const under = (r) => Math.max(0, Math.min(r.right, b.right) - Math.max(r.left, b.left)) * Math.max(0, Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top)) / (r.width * r.height), ul = document.querySelector('#showme ul');
  return { whole: b.left >= 0 && b.top >= 0 && b.right <= W + 0.5 && b.bottom <= H + 0.5, foot: f.bottom <= b.bottom && f.top >= b.top && f.right <= b.right && e.right <= b.right && e.top >= b.top, more: m ? under(m) : 0, meet: R.length > 1 && R[0].right > R[1].left && R[0].left < R[1].right && R[0].bottom > R[1].top && R[0].top < R[1].bottom, rings: R.length, out: R.some((r) => r.left < 0 || r.top < 0 || r.right > W + 0.5 || r.bottom > H + 0.5), under: Math.max(0, ...R.map(under)), wide: document.documentElement.scrollWidth - W, hid: ul ? ul.scrollHeight - ul.clientHeight : 0,
    focus: document.activeElement && document.activeElement.id, title: document.querySelector('#shm-h').textContent, box: [b.left, b.top, b.width, b.height].map(Math.round) };
}); };
const clean = (p) => p.evaluate(() => [!document.querySelector('#showme'), !document.body.classList.contains('showing'), !document.querySelector('[inert]'), !document.querySelector('.modal-bg.open'), document.body.style.overflow === '', !document.querySelector('#nav.open')]);

(async () => {
  const B = await K.chromium.launch();
  for (const o of [{ w: 'laptop', size: { width: 1280, height: 720 } }, { w: 'phone', phone: true }, { w: 'small phone', size: { width: 320, height: 568 } }]) {
    const S = await K.open({ browser: B, phone: o.phone, size: o.size, team: 'ROO', quiet: true, first: 'standings' }), p = S.page, w = o.w + ': ', wide = o.w === 'laptop'; errs.push(S.errs); p.setDefaultTimeout(15000);
    // ---- the words: every page of the menu, and nothing else
    if (wide) {
      await p.evaluate(() => new Promise((r) => DP.loadPart('show', r))); const T = await p.evaluate(() => {
        const F = DP.showFor, all = Object.values(F.pages).concat(Object.values(F.pages2)), hubs = DP.HUBS.filter((h) => h[0] !== 'fxapp'), keys = new Set(); hubs.forEach((h) => DP.NAV[DP.HUBS.indexOf(h)][1].forEach((x) => { if (!DP.NO_MENU[x[0]]) keys.add(DP.menuKey(x[0])); }));
        return { none: [...keys].filter((k) => !F.pages[k]), extra: Object.keys(F.pages).filter((k) => !keys.has(k) && !/^(auction-|try-rooms|draft-room)/.test(k)), sec: hubs.filter((h) => !F.sections[h[0]]).map((h) => h[0]), lost: Object.keys(F.pages2).filter((k) => !F.pages[k]).concat(Object.keys(F.sections2).filter((k) => !F.sections[k])), long: all.filter((x) => x.length > 64), marks: all.filter((x) => /[!—–]/.test(x) || !/[.?]$/.test(x)) };
      });
      ok(!T.none.length && !T.sec.length, 'every page and section of the menu has its line (FOR and SEC in showme.js)', [T.none, T.sec]); ok(!T.extra.length && !T.lost.length, 'no line for a page that isn\'t in the menu', [T.extra, T.lost]); ok(!T.long.length && !T.marks.length, 'the lines are short sentences', [T.long, T.marks]);
    }
    // ---- all of it, from the first step to the last
    const hist = await p.evaluate(() => history.length); await start(p); const seen = []; let pages = 0;
    for (let i = 0; i < 30; i++) {
      const k = await step(p), v = await see(p); seen.push(k); const over = !wide && /^(menu|card)$/.test(k);   // (on a phone the box stands on the lower half of the menu, and of the card)
      ok(v.whole && v.foot && v.wide <= 0, w + k + ': the box is whole on the screen, with its buttons', v); ok(v.focus === 'shm-h', w + k + ': the keyboard is in it', v.focus);
      ok((/^(hello|bye)$/.test(k) ? v.rings === 0 : v.rings > 0) && !v.out && (over ? v.under < 0.65 : v.under === 0), w + k + ': what it talks about is ringed, in sight', v); if (!/small/.test(w)) ok(v.hid <= 1, w + k + ': the whole list is in sight', v.hid);
      ok(!/auction room|undefined|null/i.test(await p.innerText('#showme')), w + k + ': its words');
      for (const x of await p.$$eval('#showme li button', (L) => L.map((b) => b.dataset.k))) {
        if (/small/.test(w)) break; pages++;
        await p.click('#showme li button[data-k="' + x + '"]'); await p.waitForFunction((x) => DP.menuKey(DP._navCur) === x && document.querySelector('#main .foot') && document.activeElement.dataset.k === x, x, { timeout: 5000 }).catch(() => {});
        const y = await p.evaluate((x) => [DP.menuKey(DP._navCur), document.querySelectorAll('#showme li .on').length, (document.querySelector('#showme li .on') || {}).dataset.k, !!document.querySelector('#famtabs .tabs1 a.on'), document.activeElement.dataset.k], x); ok(y[0] === x && y[1] === 1 && y[2] === x && y[3] && y[4] === x, w + 'the line of ' + x + ' opens its page', y);
      }
      if (k === 'bye') break; await next(p);
    }
    ok(seen.length === 14 && seen[0] === 'hello' && seen[13] === 'bye' && new Set(seen).size === 14, w + 'fourteen steps', seen); if (!/small/.test(w)) ok(pages >= 28, w + 'it named the pages of the menu', pages);
    ok(await p.evaluate(() => history.length) <= hist + 1, w + 'the whole tour is at most one step back in the browser', [hist, await p.evaluate(() => history.length)]);
    await p.click('#showme [data-a="done"]'); await p.waitForTimeout(150); ok((await clean(p)).every(Boolean) && await p.evaluate(() => document.activeElement.tagName === 'H1' && localStorage.getItem('dp_toured') === '1'), w + 'Done leaves nothing behind', [await clean(p), await p.evaluate(() => document.activeElement.tagName)]);

    // ---- the menu step on a phone: “More”, which it talks about, is ringed and free. And for somebody who can't see it: the sentence belongs to the heading
    await start(p); await next(p); if (!wide) { const v = await see(p); ok(v.rings === 2 && v.more === 0 && !v.meet, w + 'the menu step: “More” is ringed, not under the box or the other ring', v); }
    ok(await p.evaluate(() => { const h = document.querySelector('#shm-h'), t = document.getElementById(h.getAttribute('aria-describedby') || '-'); return !!t && t.textContent.length > 20; }), w + 'the heading is read with its sentence'); await p.keyboard.press('Escape'); await p.waitForTimeout(150);

    // ---- ending it on any step; the card closes with it
    await start(p); await p.selectOption('#showme select', { label: '11 of 14: A player\'s card' }); await at(p, 'card'); ok(await p.evaluate(() => !!document.querySelector('#modal-bg.open.qv .hc')), w + 'the list goes to any step: his card is open'); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    ok((await clean(p)).every(Boolean) && /stays in the menu/.test(await p.innerText('#toast')), w + 'Escape ends it, and the card goes with it', [await clean(p), await p.innerText('#toast')]);
    if (/small/.test(w)) { await S.ctx.close(); continue; }

    // ---- the buttons and the keys
    const from = await p.evaluate(() => location.hash); await start(p); ok(await p.isDisabled('#showme [data-a="back"]'), w + 'no Back on the first step'); await p.click('#showme [data-a="next"]'); await at(p, 'menu'); await p.click('#showme [data-a="next"]'); await at(p, 'home'); await p.click('#showme [data-a="back"]'); await at(p, 'menu'); await p.keyboard.press('ArrowLeft'); await at(p, 'hello');
    await p.keyboard.press('Enter'); await at(p, 'menu'); await p.keyboard.press('/'); await p.waitForTimeout(80); ok(await p.evaluate(() => document.activeElement.id !== 'gsearch') && await step(p) === 'menu', w + 'the site\'s own keys wait');
    const tabs = []; for (let i = 0; i < 7; i++) { await p.keyboard.press('Tab'); tabs.push(await p.evaluate(() => !!document.activeElement.closest('#showme section'))); } await p.keyboard.press('Shift+Tab'); ok(tabs.every(Boolean) && await p.evaluate(() => !!document.activeElement.closest('#showme section')), w + 'Tab goes round inside the box', tabs);
    // a ringed tab or section
    if (wide) { await p.click('#nav .hubl:has-text("Trades")'); await at(p, 'trades:trade'); ok(true, ''); }
    else { await p.selectOption('#showme select', { label: '7 of 14: Trades' }); await at(p, 'trades'); }
    await p.click('#famtabs .tabs1 a:has-text("Trade Finder")'); await p.waitForFunction(() => DP.showStep() === 'trades:finder'); await K.settle(p, 20000); ok(await p.evaluate(() => document.querySelector('#showme li .on').dataset.k === 'finder' && DP._navCur === 'finder'), w + 'a click on a ringed tab: the tour goes along');
    // the page itself is only to look at
    const h0 = await p.evaluate(() => location.hash); await p.mouse.click(wide ? 500 : 60, wide ? 250 : 165); await p.waitForTimeout(150); ok(await p.evaluate(() => location.hash) === h0 && await step(p) === 'trades:finder', w + 'a click on the page does nothing');
    await next(p); ok(await step(p) === 'league', w + 'and Next goes on from there', await step(p));
    await p.goBack(); await p.waitForTimeout(400); const back = await p.evaluate(() => [window.DP ? location.hash : 'away from the site', window.DP && DP.showStep()]); ok(back[0] === from && back[1] === null && (await clean(p)).every(Boolean), w + 'Back in the browser ends it, where it was started', [from, back]);

    // ---- a window that gets narrow (a tablet turned)
    if (wide) { await start(p); await p.selectOption('#showme select', { label: '5 of 14: This Week' }); await at(p, 'week'); await p.setViewportSize({ width: 700, height: 900 }); await p.waitForTimeout(500); let v = await see(p); ok(await step(p) === 'week' && v.whole && v.under === 0, w + 'the window gets narrow: the same step, laid out anew', v); await p.setViewportSize({ width: 1280, height: 720 }); await p.waitForTimeout(500); v = await see(p); ok(v.whole && v.rings === 2, w + 'and wide again', v); await p.click('#showme [data-a="end"]'); }
    // ---- what it says about the search box is true
    await start(p); await p.selectOption('#showme select', { label: '12 of 14: The search box' }); await at(p, 'search'); const ask = (await p.innerText('#showme section > p')).match(/“([^”]+)”/g).map((x) => x.slice(1, -1)); await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    for (const q of ask) { await p.click('#gsearch'); await p.fill('#gsearch', q); await p.waitForTimeout(400); const r = await p.innerText('#gresults'); ok(/^Answer/i.test(r.trim()) || /cap space in|locks? /.test(r), w + 'the search box answers “' + q + '”', r.slice(0, 200)); await p.fill('#gsearch', ''); await p.keyboard.press('Escape'); } ok(ask.length === 2, w + 'two examples', ask);
    await S.ctx.close();
  }

  // ---- the draft room, where the menu has it: a line for its page
  { const S = await K.open({ browser: B, team: 'ROO', first: 'rules' }), p = S.page; errs.push(S.errs); p.setDefaultTimeout(15000); await p.evaluate(() => localStorage.setItem('dp_dr_link', '1')); await p.reload(); await start(p);
    const T = await p.evaluate(() => [DP.HUBS.filter((h) => h[0] === 'prospects')[0][3].flatMap((t) => t[1].map((x) => DP.menuKey(Array.isArray(x) ? x[0] : x))), DP.showFor.pages]); ok(T[0].includes('draft-room') && T[0].every((k) => T[1][k]), 'with the draft room in the menu: every page of Prospects has a line', T[0]); await S.ctx.close(); }

  // ---- where the menu has the auction room, the tour has it too, a line for every page of it
  { const S = await K.open({ browser: B, team: 'ROO', first: 'rules' }), p = S.page; errs.push(S.errs); p.setDefaultTimeout(15000); await start(p);
    const T = await p.evaluate(() => [document.querySelector('#showme select').options.length, DP.HUBS.filter((h) => h[0] === 'auctionroom')[0][3].flatMap((t) => t[1].map((x) => DP.menuKey(Array.isArray(x) ? x[0] : x))).filter((k) => !DP.showFor.pages[k]), DP.HUBS.filter((h) => h[0] !== 'fxapp').length]); ok(T[0] === 15 && !T[1].length && T[2] === 9, 'with the auction room in the menu: fifteen steps, a line for each of its pages', T);
    await p.keyboard.press('ArrowRight'); await at(p, 'menu'); ok(/these nine sections/.test(await p.innerText('#showme')), 'and it counts nine sections'); await p.selectOption('#showme select', { label: '11 of 15: Auction room' }); await at(p, 'auctionroom'); await K.settle(p, 20000); const v = await see(p); ok(v.whole && v.rings === 2 && !v.under && await p.evaluate(() => document.querySelectorAll('#showme li').length > 2 && !document.querySelector('#showme li span:empty')), 'its step', v);
    if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, 'showme-auction.png') }); await S.ctx.close(); }

  // ---- somebody new: the two lines at the top of the menu, the team on the way, where the lines are afterwards
  for (const phone of [false, true]) {
    const S = await K.open({ browser: B, phone, team: null, quiet: true, first: 'rules' }), p = S.page, w = (phone ? 'phone' : 'laptop') + ', somebody new: '; errs.push(S.errs); p.setDefaultTimeout(15000);
    const lines = () => p.evaluate(() => { const L = [...document.querySelectorAll('#nav a, #nav .grp, #nav .hubl')].map((e) => e.textContent.replace(/[▸▾]/g, '').trim()); return [L.indexOf('Show me around'), L.indexOf('Watch the video'), L.indexOf('Home'), L.indexOf('League guide (PDF)'), L.filter((x) => x === 'Show me around').length, L[0]]; });
    let L = await lines(); ok(L[0] === 1 && L[1] === 2 && L[2] > 2 && L[4] === 1 && L[5] === 'Learn the site', w + 'both lines stand at the top of the menu', L);
    await K.go(p, 'home'); await p.evaluate(() => document.querySelector('#picker-bg').classList.remove('open')); if (phone) { await p.click('#menubtn'); await p.waitForTimeout(300); }
    await p.click('#nav a:has-text("Show me around")'); await at(p, 'hello'); ok(await p.evaluate(() => location.hash === '#/home'), w + 'its line in the menu starts it', await p.evaluate(() => location.hash));
    // from another page: Back leads there, not to Start Here
    await p.keyboard.press('Escape'); await K.go(p, 'cap'); if (phone) { await p.click('#menubtn'); await p.waitForTimeout(300); } await p.click('#nav a:has-text("Show me around")'); await at(p, 'hello'); await p.goBack(); await p.waitForTimeout(400); ok(await p.evaluate(() => location.hash === '#/cap' && DP.showStep() === null) && (await clean(p)).every(Boolean), w + 'Back leads to the page its line was pressed on', await p.evaluate(() => location.hash));
    if (phone) { await p.click('#menubtn'); await p.waitForTimeout(300); } await p.click('#nav a:has-text("Watch the video")'); await p.waitForSelector('#modal-bg.open .film-p'); ok(await p.evaluate(() => location.hash === '#/cap' && !document.querySelector('#nav.open')), w + 'the video opens over the page somebody is on', await p.evaluate(() => location.hash)); await p.keyboard.press('Escape'); await p.waitForTimeout(250);
    ok(await p.evaluate(() => DP.U.store.get('tourSeen', false) === true), w + 'the Dashboard doesn\'t offer it again');
    await K.go(p, 'home'); await start(p);
    await p.click('#showme [data-a="team"]'); await p.waitForTimeout(250); ok(await p.evaluate(() => document.querySelector('#picker-bg').classList.contains('open') && document.querySelector('#showme').hidden), w + 'the tour waits while the team is picked'); await p.click('#picker-teams button >> nth=3'); await p.waitForTimeout(600);
    ok(await p.evaluate(() => !!DP.state.team && !document.querySelector('#showme').hidden && !document.querySelector('#showme [data-a="team"]') && DP.showStep() === 'hello'), w + 'and goes on with it', await p.evaluate(() => [DP.state.team, DP.showStep(), !!document.querySelector('#showme [data-a="team"]')]));
    await p.click('#showme [data-a="end"]'); await p.waitForTimeout(150); L = await lines(); ok(L[0] > L[2] && L[1] === L[0] + 1 && L[3] === L[1] + 1 && L[4] === 1, w + 'after it both lines stand with the league guide', L);
    // Start Here has it too, and the film
    await K.go(p, 'tour'); ok(await p.locator('.tour-two > *').count() === 4, w + 'Start Here offers the tour, the film and the guide'); await p.click('.tour-two [data-act="showme"]'); await at(p, 'hello'); await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    await p.evaluate(() => { location.hash = '#/tour?film=1'; }); await p.waitForSelector('#modal-bg.open .film-p'); const f = await p.evaluate(() => [(document.querySelector('.film-p a') || {}).href, location.hash, !!document.querySelector('video.film, #modal-body .callout')]); ok(new RegExp('assets/film/tour-' + (phone ? 'phone' : 'laptop') + '\\.mp4$').test(f[0]) && f[1] === '#/tour' && f[2], w + 'the film for this screen', f);
    await p.waitForTimeout(500); ok(await p.evaluate(() => { const v = document.querySelector('video.film'); return v ? v.hasAttribute('controls') && v.hasAttribute('playsinline') && document.querySelector('.modal').scrollWidth <= innerWidth : /tour shows the same/.test(document.querySelector('#modal-body').innerText); }), w + 'it can be played, or says what to do instead');   // (this Chromium can't play H.264)
    await p.click('#modal-body [data-act="showme"]'); await at(p, 'hello'); await p.waitForTimeout(700); ok(await step(p) === 'hello' && !(await p.evaluate(() => document.querySelector('.modal-bg.open'))), w + 'from the film to the tour', await step(p)); await p.keyboard.press('Escape');
    await S.ctx.close();
  }
  // ---- the first step on the smallest phones before a team is picked: three buttons, each of them whole
  for (const text of ['', 'xl']) {
    const S = await K.open({ browser: B, size: { width: 320, height: 568 }, team: null, quiet: true, first: 'rules' }), p = S.page; errs.push(S.errs); p.setDefaultTimeout(15000);
    if (text) { await p.evaluate((t) => localStorage.setItem('dp_look', JSON.stringify({ text: t })), text); await p.reload(); await p.waitForFunction(() => window.DP && DP.E && DP.E.P && document.querySelector('#main .foot')); }
    await start(p); const v = await see(p), out = await p.evaluate(() => { const b = document.querySelector('#showme section').getBoundingClientRect(); return [...document.querySelectorAll('.shm-f button')].map((x) => x.getBoundingClientRect()).filter((r) => r.width && (r.right > b.right || r.left < b.left || r.bottom > b.bottom)).length; });
    ok(v.whole && v.foot && !out && await p.evaluate(() => !!document.querySelector('#showme [data-a="team"]')), 'small phone, nobody\'s team yet' + (text ? ', larger text' : '') + ': "Pick your team" and "Start" are both whole', [v, out]); await S.ctx.close();
  }
  // ---- low and narrow screens, larger text: the box whole with all its buttons, the tabs it talks about free, at every step
  for (const o of [{ w: 'sideways', size: { width: 667, height: 375 } }, { w: 'a larger one sideways', size: { width: 780, height: 360 } }, { w: 'the smallest phone sideways', size: { width: 568, height: 320 }, free: 1 }, { w: 'zoomed to 200%', size: { width: 640, height: 360 } }, { w: 'zoomed to 300%', size: { width: 427, height: 213 } }, { w: 'larger text', size: { width: 1280, height: 720 }, text: 'xl' }, { w: 'small phone, larger text', size: { width: 320, height: 568 }, text: 'xl' }]) {
    const S = await K.open({ browser: B, size: o.size, team: 'ROO', quiet: true, first: 'rules' }), p = S.page, w = o.w + ': '; errs.push(S.errs); p.setDefaultTimeout(15000);
    if (o.text) { await p.evaluate((t) => localStorage.setItem('dp_look', JSON.stringify({ text: t })), o.text); await p.reload(); await p.waitForFunction(() => window.DP && DP.E && DP.E.P && document.querySelector('#main .foot')); }
    await start(p); for (let i = 0; i < 20; i++) { const k = await step(p), v = await see(p); ok(v.whole && v.foot, w + k + ': the box is whole, Next and End tour in it', v); if (o.free && /^(menu|yours)$/.test(k)) ok(v.under === 0, w + k + ': both rings are free', v); else if (/^(menu|card|yours)$/.test(k) ? k === 'menu' && !o.text : true) ok(k === 'menu' ? v.more < 0.01 : v.under === 0, w + k + ': what it talks about isn\'t under the box', v); if (k === 'bye') break; await next(p); }
    if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, 'showme-' + o.w.replace(/\W+/g, '-') + '.png') }); await S.ctx.close();
  }

  // ---- somebody's own stars above the sections, in a low window: the section it talks about is in sight and ringed. The menu's other lines keep working
  { const S = await K.open({ browser: B, size: { width: 1280, height: 600 }, team: 'ROO', quiet: true, first: 'rules' }), p = S.page; errs.push(S.errs); p.setDefaultTimeout(15000);
    await p.evaluate(() => { DP.U.store.set('favs', ['live', 'matchup', 'pickup', 'cap', 'trade', 'values', 'radar', 'standings']); DP.menuDraw(); }); await start(p); await next(p);
    for (let i = 0; i < 9; i++) { const k = await step(p), v = await see(p); ok(v.rings === 2 && !v.out && v.under === 0, 'eight stars, a low window, ' + k + ': the menu\'s part is ringed', v); if (k === 'about') break; await next(p); }
    await p.selectOption('#showme select', { label: '2 of 14: The menu' }); await at(p, 'menu'); await p.click('#nav a:has-text("Watch the video")'); await p.waitForSelector('#modal-bg.open .film-p'); ok(await step(p) === null, 'the video\'s line in the ringed menu opens the video', await step(p)); await S.ctx.close(); }

  // ---- a slow connection: somebody who has gone on isn't pulled away; somebody who waited gets the tour
  { const S = await K.open({ browser: B, team: 'ROO', quiet: true, first: 'rules' }), p = S.page; errs.push(S.errs); p.setDefaultTimeout(15000);
    await p.evaluate(() => { const f = DP.loadPart; DP.loadPart = (k, cb) => { if (k === 'show') setTimeout(() => f(k, cb), 1200); else f(k, cb); }; DP.showAround(); }); await p.waitForTimeout(700); await K.go(p, 'cap'); await p.waitForFunction(() => /tour is ready/.test(document.querySelector('#toast').innerText)); ok(await p.evaluate(() => location.hash === '#/cap' && !document.querySelector('#showme')), 'the tour came late: the page somebody went on to stays');
    await p.evaluate(() => DP.showAround()); await at(p, 'hello'); ok(true, ''); await p.keyboard.press('Escape'); await p.waitForTimeout(150);

    // ---- after the last lineup lock some pages say something else, and so do their lines
    await p.evaluate(() => { DP.E.lockWeek = () => null; }); await start(p); await p.selectOption('#showme select', { label: '5 of 14: This Week' }); await at(p, 'week'); const T = await p.innerText('#showme section'); ok(!/before the lineups lock|your best lineup|next week,/i.test(T) && /look back/.test(T), 'after the season: This Week says what its pages show then', T); await S.ctx.close(); }

  for (const f of ['tour-phone', 'tour-laptop']) { const a = path.join(K.ROOT || path.join(__dirname, '../..'), 'assets/film', f), mb = fs.existsSync(a + '.mp4') ? fs.statSync(a + '.mp4').size / 1048576 : 0; ok(mb > 0.5 && mb < 9 && fs.existsSync(a + '.jpg') && fs.statSync(a + '.jpg').size < 200e3, 'assets/film/' + f + ': the film and its first picture, not too big', mb); }
  ok(!errs.some((x) => x.length), 'no errors on the way', errs.filter((x) => x.length)); await B.close();
  console.log((bad ? '✗ ' : '✅ ') + (n - bad) + '/' + n + ' checks: Show me around (' + Math.round((Date.now() - t0) / 1000) + ' s)'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
