// Pages made of several (HUBS in assets/js/app.js, docs/BUILD_NOTES.md "One page, one row of buttons"):
//   node tools/test/joined_check.js [part of a page's name, "schedule"]     about 2 s a button
// Every button of every such page, at desk and phone size: it opens, the heading is the page's name in the menu, exactly
// one button is on (its own), the page has no second row that says the same, the menu shows the page once and lit, the
// window's title says which view, and the page fits the screen. The search finds each under the name it had before; a
// favorite, a place in the phone's bar and the keyboard go where they should.
const K = require('./page_kit.js');
const only = (process.argv.slice(2).filter((x) => x[0] !== "-")[0] || "").toLowerCase();
const sizes = process.argv.includes("--desk") ? [false] : [false, true];
let fails = 0, n = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 500)); } else console.log('ok  ', m); };

(async () => {
  let browser;
  for (const phone of sizes) {
    const S = await K.open({ team: 'SPG', first: 'home', phone, browser }), { page, errs } = S; browser = S.browser;
    const L = (await page.evaluate(() => DP.JOINED.map((J) => ({ name: J.name, b: J.b.map((x) => [x[0], x[1]]), r: J.r, was: J.r.map((r) => [r, DP.PAGE_WAS[r] || '']) })))).filter((J) => J.name.toLowerCase().includes(only));
    if (!phone) ok(L.length > 0, 'pages made of several: ' + L.map((J) => J.name + ' (' + J.b.length + ')').join(', '));
    for (const J of L) {
      for (const [h, label] of J.b) {
        errs.length = 0; const stuck = await K.go(page, h, 25000);
        const r = await page.evaluate((J) => {
          const q = (s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length), t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
          const row = document.querySelector('#famtabs .subtabs'), on = q('#famtabs .subtabs a.on'), lab = J.b.map((x) => x[1].toLowerCase());
          return { h: location.hash.slice(2), h1: t(document.querySelector('#main .page-head h1')), on: on.map(t), rows: q('#famtabs .subtabs').length, cur: q('#famtabs .tabs1 a.on').length, inView: !on[0] || (on[0].getBoundingClientRect().left >= -1 && on[0].getBoundingClientRect().right <= innerWidth + 1),
            again: q('#main .tviews, #main .tabs').filter((e) => [...e.querySelectorAll('button, a')].filter((b) => lab.includes(t(b).toLowerCase())).length > 1).map(t),
            menu: [...document.querySelectorAll('#nav .hubp a')].filter((a) => J.r.some((r) => a.getAttribute('href').slice(2).split(/[?/]/)[0] === r)).length, lit: [...document.querySelectorAll('#nav .hubp a.on')].map(t), title: document.title,
            wide: document.documentElement.scrollWidth - document.documentElement.clientWidth, more: !!row && row.scrollWidth > row.clientWidth + 1, fade: !!row && /more-/.test(row.className) };
        }, J);
        const want = J.b[0][0] === h ? J.name : J.name + ': ';
        ok(!stuck && !errs.length && r.h === h && r.h1 === J.name && r.on.length === 1 && r.on[0] === label && r.rows === 1 && r.cur === 1 && r.inView && !r.again.length && r.menu === 1 && r.lit.length === 1 && r.lit[0] === J.name && r.title.startsWith(want) && r.wide <= 1 && r.more === r.fade,
          `${phone ? 'phone' : 'desk'}: ${J.name}, ${label} (#/${h})`, Object.assign(r, { stuck, errs }));
      }
      if (phone) continue;
      const found = await page.evaluate((J) => J.was.filter((x) => x[1]).map(([r, was]) => { const f = DP.jumpFind(was)[0]; return f && (f.route === r || was === J.name && f.route === J.r[0]) ? null : [was, f && f.label]; }).filter(Boolean), J);
      ok(!found.length, `the search finds ${J.name} by the names its parts had: ${J.was.map((x) => x[1]).filter(Boolean).join(', ')}`, found);
      const kept = await page.evaluate((J) => { const U = DP.U; U.store.set('favs', J.r); U.store.set('tabs', ['home', 'team', J.r[J.r.length - 1], 'live']); DP.render(); const nav = [...document.querySelectorAll('#nav a[data-star]')].map((a) => a.getAttribute('href').slice(2)), bar = [...document.querySelectorAll('#tabbar a')].map((a) => a.getAttribute('href').slice(2)), names = DP.stars().map((x) => x.n); U.store.set('favs', []); U.store.set('tabs', null); DP.render(); return { nav, bar, names }; }, J);
      ok(kept.nav.join() === J.r.join() && kept.bar[2] === J.r[J.r.length - 1] && new Set(kept.names).size === J.r.length, `${J.name}: favorites and the phone's bar keep each part, under a name of its own`, kept);
      const two = J.b.filter(([h], i) => i && h.split('?')[0] === J.b[0][0].split('?')[0])[0];   // two views of one page: the keyboard stays on the button
      if (two) { await K.go(page, J.b[0][0]); await page.focus(`#famtabs a[href="#/${two[0]}"]`); await page.keyboard.press('Enter'); await page.waitForTimeout(500); const a = await page.evaluate(() => document.activeElement.textContent); ok(a === two[1], `${J.name}: the keyboard stays on the button it pressed`, a); }
    }
    await S.ctx.close();
  }
  await browser.close();
  console.log(`\n${n - fails}/${n} checks passed`); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
