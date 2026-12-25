// The menu the way each person wants it (assets/js/menu.js), in a browser, on a computer and on a phone: hiding pages and whole
// sections, "Hidden" at the bottom and the way back, the order, adding a page, Back to normal and undo, what is kept and what a
// strange value does, and that a hidden page still opens from everywhere else. About 25 seconds.
//   node tools/test/menu_check.js
const K = require('./page_kit.js');
let bad = 0, n = 0; const t0 = Date.now(), eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ok = (c, m, x) => { n++; if (!c) bad++; if (!c || process.env.VERBOSE) console.log((c ? '✓ ' : '✗ ') + m + (c || x === undefined ? '' : ': ' + JSON.stringify(x).slice(0, 500))); };
const again = async (P) => { await P.waitForTimeout(250); await P.reload(); await P.waitForFunction(() => window.DP && DP.E && document.querySelector('#main .foot'), null, { timeout: 20000 }); await K.settle(P); };
const kept = (P) => P.evaluate(() => JSON.parse(localStorage.getItem('dp_menu')));
// the menu as it is read: sections in their order, everything that can be opened from it, what stands under Hidden
const menu = (P) => P.evaluate(() => {
  const N = document.querySelector('#nav'), t = (e) => e.textContent.replace(/[▸▾★☆+]|\s+NEW|\d+$/g, '').trim(), H = N.querySelector('[data-hub="hidden"]');
  return { hubs: [...N.querySelectorAll('.hub')].map((b) => b.innerText.replace(/[▸▾]/g, '').replace(/\s+NEW\s*$/i, '').trim()), links: [...N.querySelectorAll('a[href]')].map(t), hidden: H ? [+H.textContent.replace(/\D/g, ''), [...N.querySelectorAll('[data-mn="back"]')].map((b) => b.dataset.k)] : null, edit: !!N.querySelector('.mn-ed'), wide: N.scrollWidth - N.clientWidth };
});
const mn = async (P, a, k) => { await P.click('#nav [data-mn="' + a + '"]' + (k === undefined ? '' : '[data-k="' + k + '"]')); await P.waitForTimeout(60); };
const focus = (P) => P.evaluate(() => { const e = document.activeElement; return [e.dataset.mn || e.dataset.act || e.id || e.tagName, e.dataset.k || '']; });
const opened = (P) => P.evaluate(() => document.querySelector('#nav').classList.contains('open'));

(async () => {
  const B = await K.chromium.launch(), errs = [];
  for (const phone of [false, true]) {
    const S = await K.open({ browser: B, phone, team: 'ROO' }), P = S.page, w = phone ? 'phone: ' : ''; P.setDefaultTimeout(8000); errs.push(S.errs);
    const show = async () => { if (phone && !(await opened(P))) { await P.tap('#menubtn'); await P.waitForTimeout(300); } };
    await K.go(P, 'home'); await show();
    const was = await menu(P), hubs = await P.evaluate(() => DP.HUBS.map((h) => h[0])), named = await P.evaluate(() => Object.fromEntries(DP.HUBS.map((h) => [h[0], h[2]])));
    ok(!was.hidden && !was.edit && was.links.includes('Where did it go?') && was.links.includes('League guide (PDF)') && was.links.some((x) => /^Settings/.test(x)) && (await kept(P)) === null, w + 'untouched: nothing is hidden, nothing is kept', was);

    // ---- changing it
    await P.click('#nav [data-act="menu-edit"]'); await P.waitForTimeout(100); let m = await menu(P);
    ok(m.edit && (await focus(P))[0] === 'mn-h' && m.wide <= 0 && (!phone || await opened(P)), w + '"Change this menu" opens it in place, with the focus on its heading', [m.edit, await focus(P), m.wide]);
    const L = await P.evaluate(() => { const E = document.querySelector('#nav .mn-ed'), eyes = [...E.querySelectorAll('[data-mn="eye"]')].map((b) => b.dataset.k); return { eyes, twice: eyes.filter((k, i) => eyes.indexOf(k) !== i), pages: [...new Set(DP.NAV.slice(0, DP.HUBS.length).flatMap((g) => g[1]).filter((p) => DP.inSeason(p[0])).map((p) => DP.menuKey(p[0])))].filter((k) => k !== DP.menuKey('settings') && k !== 'yours'), small: [...E.querySelectorAll('.mn-b,select')].filter((b) => { const r = b.getBoundingClientRect(); return r.height < (matchMedia('(pointer: coarse)').matches ? 40 : 22) || r.width < 22; }).map((b) => b.textContent + b.dataset.k), names: [...E.querySelectorAll('button')].filter((b) => !(b.getAttribute('aria-label') || b.textContent).trim()).length }; });
    ok(!L.twice.length && L.pages.every((k) => L.eyes.includes(k)) && hubs.every((h) => L.eyes.includes('h:' + h)) && !L.eyes.includes('settings') && !L.eyes.includes('yours') && !L.small.length && !L.names, w + 'every page and section has one eye, but Settings and Make it yours; big enough to hit, with a name', [L.small, L.names, L.twice]);
    await mn(P, 'eye', 'finder'); let f = await focus(P); await mn(P, 'eye', 'h:prospects'); await mn(P, 'eye', 'x:guide');
    ok(eq(f, ['eye', 'finder']) && eq((await kept(P)).hide, ['finder', 'h:prospects', 'x:guide']) && await P.evaluate(() => document.querySelector('#nav [data-mn="eye"][data-k="finder"]').getAttribute('aria-pressed') === 'false' && !document.querySelector('#nav [data-mn="eye"][data-k="radar"]')) && (!phone || await opened(P)), w + 'the eye hides a page, a section, a line; the focus stays on it', [f, await kept(P)]);
    await mn(P, 'hdn', 'home'); f = await focus(P); m = await P.evaluate(() => DP.menuNow().hubs.map((h) => h[0])); ok(m[0] === hubs[1] && m[1] === 'home' && m.length === hubs.length && eq(f, ['hdn', 'home']), w + 'a section moves down one place', [m, f]);
    await mn(P, 'hup', 'home'); ok((await kept(P)).order === undefined && eq(await focus(P), ['hdn', 'home']), w + 'back up: the normal order isn\'t kept as one of its own, and the focus isn\'t lost on a button that is off now', [await kept(P), await focus(P)]);
    await mn(P, 'hdn', 'week');
    await P.selectOption('#mn-add', 'cap'); await P.waitForTimeout(80); await P.selectOption('#mn-add', 'standings'); await P.waitForTimeout(80);
    ok(eq(await P.evaluate(() => DP.favs()), ['cap', 'standings']) && !(await P.evaluate(() => [...document.querySelectorAll('#mn-add option')].some((o) => o.value === 'cap'))) && (await focus(P))[0] === 'mn-add', w + '"Add a page" puts pages at the top');
    await mn(P, 'sup', 'standings'); ok(eq(await P.evaluate(() => DP.favs()), ['standings', 'cap']), w + 'and they change places'); await mn(P, 'unstar', 'cap'); ok(eq(await P.evaluate(() => DP.favs()), ['standings']), w + 'and go again');
    await P.click('#nav .mn-end [data-mn="done"]'); await P.waitForTimeout(150); m = await menu(P);
    const want = hubs.filter((h) => h !== 'prospects'), i = want.indexOf('week'); [want[i], want[i + 1]] = [want[i + 1], want[i]];
    ok(!m.edit && eq(m.hubs, want.map((h) => named[h])) && m.hidden && m.hidden[0] === 3 && !m.links.includes('League guide (PDF)') && !m.links.includes('Trade Finder') && (await focus(P))[0] === 'menu-edit', w + 'Done: the menu without them, in the new order, "Hidden 3" at the bottom', [m, want.map((h) => named[h])]);

    // ---- what is hidden: still there, still opens, comes back
    await again(P); await show(); ok(eq((await menu(P)).hidden, [3, []]), w + 'it is the same on the next visit, "Hidden" closed', (await menu(P)).hidden);
    await P.click('#nav [data-hub="hidden"]'); await P.waitForTimeout(80); m = await menu(P); ok(m.hidden[1].length === 3 && ['Trade Finder', 'Prospects', 'League guide (PDF)'].every((x) => m.links.includes(x)), w + '"Hidden" opens: what is in it can be opened from there', m);
    await P.click('#nav a[href="#/finder"]'); await K.settle(P); m = await P.evaluate(() => [location.hash, document.querySelector('h1').textContent, [...document.querySelectorAll('.famtabs a')].map((a) => a.textContent)]); ok(m[0] === '#/finder' && /Trade Finder/.test(m[1]), w + 'the hidden page opens', m);
    await show(); m = await menu(P); ok(m.hidden[1].length === 3 && await P.evaluate(() => [...document.querySelectorAll('#nav a.on')].some((a) => a.getAttribute('href') === '#/finder')), w + 'and on it the menu shows where it stands', m.hidden);
    if (phone) await P.evaluate(() => DP.menuOpen(false));
    await P.fill('#gsearch', 'trade finder'); m = await P.evaluate(() => document.querySelector('#gresults button, #gresults a').innerText); ok(/Trade Finder/.test(m), w + 'the search still finds it', m); await P.fill('#gsearch', 'change the menu'); await P.waitForTimeout(80); await P.keyboard.press('Enter'); await P.waitForTimeout(400);
    ok((await menu(P)).edit && (!phone || await opened(P)), w + 'and "change the menu" in the search opens it for changing', [await menu(P), await opened(P)]);
    await K.go(P, 'players'); await show(); ok(!(await menu(P)).edit, w + 'going to another page ends it');
    if (!(await P.$('#nav [data-mn="back"][data-k="finder"]'))) await P.click('#nav [data-hub="hidden"]');
    await mn(P, 'back', 'finder'); await mn(P, 'back', 'x:guide'); m = await menu(P); ok(m.hidden[0] === 1 && m.links.includes('League guide (PDF)') && eq((await kept(P)).hide, ['h:prospects']) && (!phone || await opened(P)), w + 'the + puts a page back', [m, await kept(P)]);
    await mn(P, 'back', 'h:prospects'); m = await menu(P); ok(!m.hidden && m.hubs.includes('Prospects') && (await kept(P)).hide === undefined, w + 'the last one back: no "Hidden" any more', m);

    // ---- from Settings, back to normal, undo
    await K.go(P, 'settings?at=set-menu'); await P.waitForTimeout(300); await P.click('#set-menu [data-act="menu-edit"]'); await P.waitForTimeout(400); ok((await menu(P)).edit, w + 'Settings opens it for changing');
    await mn(P, 'eye', 'tour'); await mn(P, 'reset'); ok((await kept(P)) === null && !(await menu(P)).hidden && eq(await P.evaluate(() => DP.menuNow().hubs.map((h) => h[0])), hubs), w + 'Back to normal', await kept(P));
    await P.click('.toast button'); await P.waitForTimeout(100); ok(eq((await kept(P)).hide, ['tour']) && Array.isArray((await kept(P)).order), w + 'and undo', await kept(P));
    await P.click('#nav .mn-top [data-mn="done"]'); await P.waitForTimeout(200); m = await P.evaluate(() => document.querySelector('#set-menu').innerText); ok(/Start Here/.test(m), w + 'Settings says what is hidden', m);
    if (phone) { await show(); await P.click('#nav [data-act="menu-edit"]'); await P.waitForTimeout(100); await P.touchscreen.tap(380, 500); await P.waitForTimeout(350); ok(!(await opened(P)), w + 'a tap beside it closes the menu'); await show(); ok(!(await menu(P)).edit, w + 'and it opens as a menu again'); await P.evaluate(() => DP.menuOpen(false)); }

    // ---- what can come in from outside
    await P.evaluate(() => localStorage.setItem('dp_menu', JSON.stringify({ hide: ['settings', 'alerts', 'h:nothing', '__proto__', 'x:constructor', 7, null, 'finder', 'finder', '<img src=x>', 'weekly'], order: ['league', '__proto__', 'league', 5, 'home'] }))); await again(P); await show();
    m = await P.evaluate(() => [DP.menuNow().hide, DP.menuNow().hubs.map((h) => h[0]).slice(0, 2), DP.menuNow().hubs.length, document.querySelectorAll('#nav img[src=x]').length, [...document.querySelectorAll('#nav a')].some((a) => /Settings/.test(a.textContent))]);
    ok(eq(Object.keys(m[0]).sort(), ['finder', 'weekly']) && eq(m[1], ['league', 'home']) && m[2] === hubs.length && !m[3] && m[4], w + 'strange values are passed over, and Settings can\'t be hidden', m);
    for (const v of ['7', '[]', '"x"', '{"hide":"finder","order":{"a":1}}', 'null']) { await P.evaluate((v) => { localStorage.setItem('dp_menu', v); DP.menuDraw(); }, v); m = await menu(P); if (m.hidden || !eq(m.hubs, was.hubs)) ok(false, w + 'nonsense in its place', [v, m]); }
    await P.evaluate((h) => { localStorage.setItem('dp_menu', JSON.stringify({ hide: h.map((x) => 'h:' + x) })); DP.menuDraw(); }, hubs); m = await menu(P);
    ok(m.hidden[0] === hubs.length && m.links.some((x) => /^Settings/.test(x)) && await P.evaluate(() => !!document.querySelector('#nav [data-act="menu-edit"]')), w + 'with every section hidden the way back is still there', m);
    const c = await P.evaluate(async () => { const code = await DP.setupCode(DP.setupNow()); localStorage.removeItem('dp_menu'); const r = await DP.readSetup(code); return r.ok.menu; }); ok(c && c.hide.length === hubs.length, w + 'it goes along in the setup code', c);
    await S.ctx.close();
  }
  await B.close(); errs.forEach((e) => { if (e.length) ok(false, 'errors on the page', e); });
  console.log((bad ? '✗ ' + bad + ' of ' : '✅ ') + n + ' checks of the menu (' + Math.round((Date.now() - t0) / 1000) + ' s)'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('✗ ' + (e.stack || e)); process.exit(1); });
