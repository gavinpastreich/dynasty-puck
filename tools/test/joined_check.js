// Pages made of several (HUBS in assets/js/app.js, docs/BUILD_NOTES.md "One page, one row of buttons"):
//   node tools/test/joined_check.js [part of a page's name, "schedule"]     about 2 s a button
//   node tools/test/joined_check.js auction       the auction's section of the menu: before a device is in an auction, and after
// Every button of every such page, at desk and phone size: it opens, the heading is the page's name in the menu, exactly
// one button is on (its own), the page has no second row that says the same, the menu shows the page once and lit, the
// window's title says which view, a star's name for it isn't cut off, and the page fits the screen. On a phone its name in the
// bar is whole. The search finds each under the name it had before; a
// favorite, a place in the phone's bar and the keyboard go where they should.
const K = require('./page_kit.js');
const only = (process.argv.slice(2).filter((x) => x[0] !== "-")[0] || "").toLowerCase();
const sizes = process.argv.includes("--desk") ? [false] : [false, true];
let fails = 0, n = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 500)); } else console.log('ok  ', m); };

// a row of buttons on a phone: when they don't all fit an arrow says so, and tapping it brings the last one
async function arrow(page, name, row) {
  const at = () => page.evaluate((row) => { const r = document.querySelector(row), a = r.nextElementSibling, l = r.lastElementChild.getBoundingClientRect(), on = r.querySelector('.on'), b = on && on.getBoundingClientRect(); return { over: r.scrollWidth > r.clientWidth + 1, arrow: !!a && a.matches('.famnext') && !!a.getClientRects().length, last: l.left >= 0 && l.right <= innerWidth, on: !b || (b.left >= 0 && b.right <= innerWidth) }; }, row);
  const a0 = await at(); let a1 = a0, taps = 0; while (a1.arrow && taps < 6) { await page.tap(row + ' + .famnext'); taps++; await page.waitForTimeout(700); a1 = await at(); }
  ok((a0.arrow || !a0.over || a0.last) && a0.on && !a1.arrow && a1.last, `360 px: ${name}, ${a0.arrow ? taps + (taps > 1 ? ' taps' : ' tap') + ' on the arrow to the last button' : a0.over ? 'at its end already' : 'every button fits'}`, [a0, a1]);
}

(async () => {
  let browser;
  for (const phone of sizes) {
    const S = await K.open({ team: 'SPG', first: 'home', phone, browser }), { page, errs } = S; browser = S.browser;
    const L = (await page.evaluate(() => DP.JOINED.map((J) => ({ name: J.name, b: J.b.map((x) => [x[0], x[1]]), r: J.r, was: J.r.map((r) => [r, DP.PAGE_WAS[r] || '']) })))).filter((J) => J.name.toLowerCase().includes(only));
    if (!phone && (!only || L.length || !'auction room'.includes(only))) ok(L.length > 0, 'pages made of several: ' + L.map((J) => J.name + ' (' + J.b.length + ')').join(', '));
    for (const J of L) {
      if (/^auction-/.test(J.r[0])) await page.evaluate((r) => r.forEach((x) => { DP.MENU_WHEN[x] = () => true; }), J.r);   // (out of the menu until the device is in an auction: below)
      for (const [h, label] of J.b) {
        errs.length = 0; const stuck = await K.go(page, h, 25000);
        const r = await page.evaluate((J) => {
          const q = (s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length), t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
          const row = document.querySelector('#famtabs .subtabs'), on = q('#famtabs .subtabs a.on'), lab = J.b.map((x) => x[1].toLowerCase());
          return { h: location.hash.slice(2), h1: t(document.querySelector('#main .page-head h1')), on: on.map(t), rows: q('#famtabs .subtabs').length, cur: q('#famtabs .tabs1 a.on').length, inView: !on[0] || (on[0].getBoundingClientRect().left >= -1 && on[0].getBoundingClientRect().right <= innerWidth + 1),
            again: q('#main .tviews, #main .tabs').filter((e) => [...e.querySelectorAll('button, a')].filter((b) => lab.includes(t(b).toLowerCase())).length > 1).map(t),
            menu: [...document.querySelectorAll('#nav .navi a:not([data-star])')].filter((a) => J.r.some((r) => a.getAttribute('href').slice(2).split(/[?/]/)[0] === r)).length, lit: [...document.querySelectorAll('#nav .navi a.on:not([data-star])')].map(t), title: document.title, star: DP.starIdea(),
            wide: document.documentElement.scrollWidth - document.documentElement.clientWidth, more: !!row && row.scrollWidth > row.clientWidth + 1, fade: !!row && /more-/.test(row.className) };
        }, J);
        const want = J.b[0][0] === h ? J.name : J.name + ': ';
        ok(!stuck && !errs.length && r.h === h && r.h1 === J.name && r.on.length === 1 && r.on[0] === label && r.rows === 1 && r.cur === 1 && r.inView && !r.again.length && r.menu === 1 && r.lit.length === 1 && r.lit[0] === J.name && r.title.startsWith(want) && r.star.toLowerCase().endsWith((J.b[0][0] === h ? J.name : label).toLowerCase()) && r.wide <= 1 && r.more === r.fade,
          `${phone ? 'phone' : 'desk'}: ${J.name}, ${label} (#/${h})`, Object.assign(r, { stuck, errs }));
      }
      if (phone) {   // in the bar at the bottom each part has a name that fits
        const cut = await page.evaluate((J) => { const o = J.r.map((r) => { DP.setTabs(['home', 'team', r, 'live']); const a = document.querySelectorAll('#tabbar a')[2]; return a.scrollWidth > a.clientWidth || /: /.test(a.textContent) ? a.textContent : ''; }).filter(Boolean); DP.setTabs(null); return o; }, J);
        ok(!cut.length, `phone: ${J.name}: a name that fits in the bar for each part`, cut);
        // a narrow phone: when the buttons don't fit, an arrow says so, and tapping it brings the last one
        const full = page.viewportSize(); await page.setViewportSize({ width: 360, height: full.height }); await K.go(page, J.b[0][0]);
        await arrow(page, J.name, '#famtabs .subtabs');
        await page.setViewportSize(full); continue;
      }
      const found = await page.evaluate((J) => J.was.filter((x) => x[1]).map(([r, was]) => { const f = DP.jumpFind(was)[0]; return f && (f.route === r || was === J.name && f.route === J.r[0]) ? null : [was, f && f.label]; }).filter(Boolean), J);
      ok(!found.length, `the search finds ${J.name} by the names its parts had: ${J.was.map((x) => x[1]).filter(Boolean).join(', ')}`, found);
      const kept = await page.evaluate((J) => { const U = DP.U; U.store.set('favs', J.r); U.store.set('tabs', ['home', 'team', J.r[J.r.length - 1], 'live']); DP.render(); const nav = [...document.querySelectorAll('#nav a[data-star]')].map((a) => a.getAttribute('href').slice(2)), bar = [...document.querySelectorAll('#tabbar a')].map((a) => a.getAttribute('href').slice(2)), names = DP.stars().map((x) => x.n); U.store.set('favs', []); U.store.set('tabs', null); DP.render(); return { nav, bar, names }; }, J);
      ok(kept.nav.join() === J.r.join() && kept.bar[2] === J.r[J.r.length - 1] && new Set(kept.names).size === J.r.length, `${J.name}: favorites and the phone's bar keep each part, under a name of its own`, kept);
      const two = J.b.filter(([h], i) => i && h.split('?')[0] === J.b[0][0].split('?')[0])[0];   // two views of one page: the keyboard stays on the button
      if (two) { await K.go(page, J.b[0][0]); await page.focus(`#famtabs a[href="#/${two[0]}"]`); await page.keyboard.press('Enter'); await page.waitForTimeout(500); const a = await page.evaluate(() => document.activeElement.textContent); ok(a === two[1], `${J.name}: the keyboard stays on the button it pressed`, a);
        // opened from far down the other one (the search, a link in the text), it starts at its top
        await K.go(page, J.b[0][0]); await page.evaluate(() => scrollTo(0, 1e5)); await page.waitForTimeout(200); const y0 = await page.evaluate(() => scrollY); await K.go(page, two[0]); const y = await page.evaluate(() => scrollY); ok(y0 > 50 && y === 0, `${J.name}: another view opens at its top (from ${y0} px down)`, y); }
    }
    if ('auction room'.includes(only)) {   // the auction's section: before this device is in an auction only what has something to show; a practice brings the rest
      const A = await K.open({ team: 'ROO', first: 'home', phone, browser }), P = A.page, menu = () => P.evaluate(() => { const b = document.querySelector('#nav [data-hub=auctionroom][aria-expanded=false]'); if (b) b.click(); return [...document.querySelectorAll('#nav .hubp a[href^="#/auction-"]')].map((a) => a.getAttribute('href').slice(10)).join(' '); });
      const hub = () => P.evaluate(() => [...document.querySelectorAll('#nav .hubl')].map((a) => a.getAttribute('href')).filter((x) => /auction/.test(x)).join()), m0 = await menu();
      ok(m0 === 'setup plan' && /try-rooms/.test(await P.evaluate(() => document.querySelector('#nav').innerHTML)) && await hub() === '#/auction-setup', `${phone ? 'phone' : 'desk'}: before a sign-in the auction has the way in and My plan in the menu, and its own line opens the way in`, [m0, await hub()]);
      const doors = []; for (const r of ['room', 'calls', 'market', 'teams', 'results', 'recap', 'log', 'rules', 'admin', 'board']) { await K.go(P, 'auction-' + r); const d = await P.evaluate(() => { const D = document.querySelector('#main .aur-door'), row = [...document.querySelectorAll('#famtabs .tabs1 a')].map((a) => a.textContent); return { door: !!D && !!D.querySelector('a[href="#/auction-setup"]') && !!D.querySelector('a[href="#/auction-setup?practice=1"]'), n: row.length, found: DP.jumpFind(DP.pageInfo(DP._navCur)[2]).some((x) => x.route === DP._navCur) }; }); if (!d.door || d.n !== 4 || !d.found) doors.push([r, d]); }
      ok(!doors.length, '... a link to any other page still opens it, with the two ways in; its tab is there while it is open, and the search finds it', doors);
      await K.go(P, 'auction-plan'); ok(!(await P.$('#main .aur-door')) && /cap space left/.test(await P.innerText('#main')), '... My plan works without one');
      await K.go(P, 'auction-setup?practice=1'); await P.click('#aur-pf button.btn'); await P.waitForFunction(() => DP.AU && DP.AU.v, null, { timeout: 30000 }); await P.waitForTimeout(600); const m1 = await menu();
      ok(m1 === 'room setup plan market teams results rules admin' && await hub() === '#/auction-room', '... a practice brings the rest, and the line opens the room', [m1, await hub()]);
      await K.go(P, 'home'); await P.reload(); await P.waitForSelector('#main .page-head'); const m2 = await menu(); ok(m2 === m1, '... and it is there the next time', m2);
      ok(!A.errs.length, '... without an error', A.errs); await A.ctx.close();
      // while the league isn't told about the auction room (config/league.json "auctionRoom": "link"), a device nobody sent a link to never reads of it
      const Q = await K.open({ team: 'ROO', first: 'home', phone, browser, quiet: true }), q = Q.page, WORDS = /auction (room|server|night)|build your room|try-rooms/i, said = [];
      const reads = (h) => q.evaluate(([h, re]) => { document.querySelectorAll('#main details').forEach((d) => { d.open = true; }); const t = [document.querySelector('#main').textContent, document.querySelector('#nav').innerHTML, document.querySelector('#famtabs').innerHTML].join(' '), m = new RegExp('.{0,60}(' + re + ').{0,30}', 'i').exec(t); return m ? h + ': ' + m[0] : ''; }, [h, WORDS.source]);
      for (const r of ['home', 'tour', 'data', 'settings', 'alerts', 'offseason', 'offseason?tab=auction', 'auction-plan', 'cap', 'rules', 'rules?view=methods', 'commish', 'team', 'draft?tab=day']) { await K.go(q, r); const x = await reads(r); if (x) said.push(x); }
      ok(!said.length, `${phone ? 'phone' : 'desk'}: before the league is told, no page and no menu says a word about the auction room`, said);
      const found = await q.evaluate(() => { const o = DP.jumpFind ? DP.jumpFind('auction room') : null; return { nav: [].concat.apply([], DP.NAV.map((g) => g[1].map((x) => x[0]))).filter((r) => /^auction-|^try-rooms/.test(r)).join(), news: DP.news().filter((x) => /auction-(?!plan)|try-rooms/.test(x[3] || '')).length, all: DP.NEWS.length > DP.news().length, o }; });
      ok(found.nav === 'auction-plan' && !found.news && found.all, '... nor do the search and the news; My plan stands under My Team', found);
      // (the summer's next step sent everybody to "the auction room", and with a plan set to its sign-in)
      await K.go(q, 'offseason'); const sum = await q.evaluate((re) => { const E = DP.E, was = [E.seasonOver, DP.planFor, DP.myPlan], bad = new RegExp(re + '|sign in', 'i'), out = []; E.seasonOver = () => true;
        E.teams.forEach((t) => { const x = DP.summerStep(t); if (bad.test(x.html) || /auction-(?!plan)/.test(x.href)) out.push(x.html); });
        DP.planFor = function () { const r = was[1].apply(null, arguments); return Object.assign({}, r, { rows: [] }); }; DP.myPlan = Object.assign({}, was[2], { of: () => ({ on: [{ typed: 1 }], cost: 1, money: 9, left: 8, more: 0 }) }); const y = DP.summerStep('ROO'); if (!/plan is set/.test(y.html) || bad.test(y.html) || !/auction-plan/.test(y.href)) out.push(y.html + ' ' + y.href);
        E.seasonOver = was[0]; DP.planFor = was[1]; DP.myPlan = was[2]; return out; }, WORDS.source);
      ok(!sum.length, '... nor does the next step once the season is over', sum);
      await K.go(q, 'auction-plan'); ok(await q.evaluate(() => !!document.querySelector('#main .foot [data-wrong]')), '... My plan has "Something wrong here?" at its bottom like every page');
      await q.evaluate(() => { location.hash = '#/auction-setup?practice=1'; }); await q.waitForFunction(() => window.DP && DP._navCur === 'auction-setup' && !DP.auctionQuiet() && document.querySelector('#aur-pf'), null, { timeout: 30000 });
      ok(await q.evaluate(() => /auction-setup/.test(document.querySelector('#nav').innerHTML) && DP.HUBS.some((h) => h[0] === 'auctionroom') && !DP.HUBS.filter((h) => h[0] === 'myteam')[0][3].some((t) => t[0] === 'My plan')), '... a link to it opens it, and from then on it has its section');
      ok(!Q.errs.length, '... without an error', Q.errs); await Q.ctx.close();
    }
    if (!phone && 'rules & methods settings & alerts'.includes(only)) {   // links that name a view open that one, not the page's first
      const L2 = []; for (const [at, sel, to] of [['home', '#main .foot a', 'rules?view=methods'], ['tour', '.fine a', 'rules?view=methods'], ['tour', 'a.tour-item', 'alerts'], ['rules?find=streak', '', '']]) {
        await K.go(page, at); const r = await page.evaluate(([sel, to]) => sel ? [...document.querySelectorAll(sel)].some((a) => a.getAttribute('href') === '#/' + to) : document.title.startsWith(DP.viewName('rules', { view: 'methods' }) + ' '), [sel, to]); if (!r) L2.push(at + ' ' + to);
      }
      ok(!L2.length, 'links to how the numbers are made, and to the alerts, open those; a word to find is looked for in the methods, and the title says so', L2);
    }
    if (phone && !only) {   // a page's own row (ui.moreRow): the same arrow
      await page.setViewportSize({ width: 360, height: 800 }); const id = await page.evaluate(() => DP.E.rosters.SPG[0].id);
      for (const h of ['offseason', 'offseason?tab=auction', 'offseason?tab=league', 'cap', 'cap?view=tools', 'cats', 'team', 'draft?tab=day', 'player/' + id]) { await K.go(page, h); if (/^player/.test(h)) await page.waitForFunction(() => document.querySelectorAll('.pjump .chip').length > 3); await page.waitForTimeout(700); await arrow(page, '#/' + h.replace(id, 'a player'), '#main .tvrow > *'); }
    }
    await S.ctx.close();
  }
  await browser.close();
  console.log(`\n${n - fails}/${n} checks passed`); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
