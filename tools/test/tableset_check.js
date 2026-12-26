// Tables your way (assets/js/tables.js and ui.table), in a browser: the Columns panel, saved views and their links, the heading
// row and the name column that stay, a phone's Filters button, and that somebody who changed nothing has nothing kept and sees
// the same table. About 40 seconds.   node tools/test/tableset_check.js
const K = require('./page_kit.js');
let bad = 0, n = 0; const t0 = Date.now();
const ok = (c, m, x) => { n++; if (!c) bad++; if (!c || process.env.VERBOSE) console.log((c ? '✓ ' : '✗ ') + m + (c || x === undefined ? '' : ': ' + JSON.stringify(x).slice(0, 300))); };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const heads = (P, id) => P.evaluate((id) => [...document.querySelectorAll('#' + id + ' thead th')].map((t) => t.textContent.replace(/\s[▾▴]$/, '')), id);
const rows = (P, id) => P.evaluate((id) => [...document.querySelectorAll('#' + id + ' tbody tr')].slice(0, 5).map((r) => r.querySelector('.plink') && r.querySelector('.plink').textContent), id);
const kept = (P) => P.evaluate(() => [localStorage.getItem('dp_tcols'), localStorage.getItem('dp_tviews')]);
async function open(o) {
  const S = await K.open(o), P = S.page;
  await P.evaluate(() => { window.__csv = null; DP.U.download = (n, t) => { window.__csv = t; }; });
  return S;
}
(async () => {
  let S = await open({ team: 'ROO', size: { width: 1280, height: 860 } }), P = S.page;

  // ---- the arithmetic: a choice against the columns the site has today
  const L = await P.evaluate(() => {
    const c = (s) => s.split('').map((k) => ({ k, l: k.toUpperCase() })), f = (s, x) => DP.tset.cols(c(s), 1, x).map((y) => y.k).join(''), offs = c('nabx'); offs[3].off = true;
    return { none: f('nabcd', null), moved: f('nabcd', { o: ['c', 'a', 'b', 'd'], h: [], s: [] }), added: f('nabxcd', { o: ['c', 'a', 'b', 'd'], h: [], s: [] }), first: f('nxab', { o: ['b', 'a'], h: [], s: [] }), gone: f('nacd', { o: ['c', 'b', 'a', 'd'], h: ['b', 'd'], s: [] }), name: f('nab', { o: ['b', 'n', 'a'], h: ['n'], s: [] }), off: DP.tset.cols(offs, 1, null).map((y) => y.k).join(''), on: DP.tset.cols(offs, 1, { o: [], h: [], s: ['x'] }).map((y) => y.k).join('') };
  });
  ok(eq(L, { none: 'nabcd', moved: 'ncabd', added: 'ncabxd', first: 'nxba', gone: 'nca', name: 'nba', off: 'nab', on: 'nabx' }), 'columns: moved, added, dropped and optional ones, and the name column always first', L);

  // ---- the panel, on a laptop
  await K.go(P, 'players'); const H0 = await heads(P, 'pl-t'), R0 = await rows(P, 'pl-t');
  ok(eq(await kept(P), [null, null]), 'nothing is kept before anything is changed');
  await K.go(P, 'history'); ok(await P.evaluate(() => { const t = document.getElementById('h-score'); return !!t && !t.querySelector('[data-r=cols]'); }), 'a table of a few columns has no Columns button');
  await K.go(P, 'players'); await P.click('#pl-t [data-r=cols]'); await P.waitForSelector('.tc-l li');
  ok(eq(await P.evaluate(() => [...document.querySelectorAll('.tc-l li label')].map((l) => l.textContent.trim())), H0.slice(1)), 'panel: every column but the name');
  await P.uncheck('.tc-l li[data-k=age] input'); let h = await heads(P, 'pl-t'); ok(h.indexOf('Age') < 0 && h.length === H0.length - 1, 'panel: unticked, gone from the table behind it at once', h);
  await P.focus('.tc-l li[data-k=DV] [data-mv="-1"]'); for (let i = 0; i < 3; i++) await P.keyboard.press('Enter');
  h = await heads(P, 'pl-t'); const st = await P.evaluate(() => ({ f: document.activeElement.dataset.mv + document.activeElement.closest('li').dataset.k, say: document.getElementById('tc-say').textContent }));
  ok(h.indexOf('Dynasty') === H0.indexOf('Dynasty') - 1 - 3 && st.f === '-1DV' && /Dynasty is number \d+ of 12/.test(st.say), 'panel: moved with the keyboard, which stays on its button, and it is said', [h, st]);
  const box = async (k) => P.locator('.tc-l li[data-k=' + k + '] .tc-h').boundingBox(), a = await box('cgp'), b = await box('pos');
  await P.mouse.move(a.x + 6, a.y + 15); await P.mouse.down(); await P.mouse.move(a.x + 6, a.y - 60, { steps: 4 }); await P.mouse.move(b.x + 6, b.y + 6, { steps: 8 }); await P.mouse.up();
  h = await heads(P, 'pl-t'); ok(h[1] === 'Career GP', 'panel: dragged to the front', h);
  await P.keyboard.press('Escape'); await P.waitForTimeout(150); ok(await P.evaluate(() => document.activeElement.dataset.r) === 'cols', 'panel: Escape closes it, back on the button');
  await P.evaluate(() => document.querySelector('#pl-t [data-r=csv]').click()); const csv1 = await P.evaluate(() => __csv.split('\n')[0].split(','));
  ok(eq(csv1, h), 'the CSV has the columns shown, in that order', [csv1, h]);
  await P.click('#pl-t [data-r=cols]'); await P.click('[data-tc=csv]'); ok(eq((await P.evaluate(() => __csv.split('\n')[0].split(','))).sort(), H0.slice().sort()), 'and all of them from the panel');
  await P.keyboard.press('Escape');
  await P.waitForTimeout(250); await P.reload(); await P.waitForSelector('#pl-t tbody tr'); ok(eq(await heads(P, 'pl-t'), h), 'kept after a reload');
  await K.go(P, 'players?view=proj'); ok((await heads(P, 'pl-t')).length === 20, 'another view of the page has its own columns');
  await K.go(P, 'players'); await P.click('#pl-t [data-r=cols]'); await P.click('[data-tc=reset]'); ok(eq(await heads(P, 'pl-t'), H0) && eq(await rows(P, 'pl-t'), R0) && (await kept(P))[0] === '{}', 'Back to normal: the table of before', await kept(P)); await P.keyboard.press('Escape');

  // ---- saved views
  const pick = (id, i, v) => P.selectOption('#' + id + ' [data-r=f' + i + ']', v), chips = () => P.evaluate(() => [...document.querySelectorAll('#pl-t .tv-row .chip')].map((c) => (c.getAttribute('aria-pressed') === 'true' ? '*' : '') + c.textContent)), sees = (s) => P.evaluate((s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }, s);
  const ask = (v) => P.evaluate((v) => { window.__name = v; if (!window.__asked) { window.__asked = DP.ui.ask; DP.ui.ask = (m, o, x) => Promise.resolve(window.__name === undefined ? x.input : window.__name); } }, v);
  await ask('Free D'); ok(!(await sees('#pl-t .tv-row')) && !(await sees('#pl-t .tv-s')), 'views: nothing about them before a filter is on');
  await pick('pl-t', 0, 'D'); await pick('pl-t', 2, '__fa'); await P.click('#pl-t th:has-text("Age")'); ok(await sees('#pl-t .tv-s'), 'views: "Save view" once a filter is on');
  await P.click('#pl-t .tv-s'); await P.waitForTimeout(60); const V1 = await rows(P, 'pl-t'); ok(eq(await chips(), ['Normal', '*Free D']), 'views: saved, and open', await chips());
  await P.click('#pl-t .chip:has-text("Normal")'); ok(eq(await rows(P, 'pl-t'), R0) && eq(await chips(), ['*Normal', 'Free D']), 'views: Normal is the page as it opens');
  await P.click('#pl-t .chip:has-text("Free D")'); ok(eq(await rows(P, 'pl-t'), V1) && await P.$eval('#pl-t [data-r=f0]', (e) => e.value) === 'D' && !(await sees('#pl-t [data-va=keep]')), 'views: opened, the filters and the order are back');
  await P.click('#pl-t [data-r=cols]'); await P.uncheck('.tc-l li[data-k=WAR] input'); await P.keyboard.press('Escape'); ok(await sees('#pl-t [data-va=keep]') && (await kept(P))[0] === '{}', 'views: columns changed in an open view belong to it, not to the page');
  await P.click('#pl-t [data-va=keep]'); await P.click('#pl-t .chip:has-text("Normal")'); const hN = await heads(P, 'pl-t'); await P.click('#pl-t .chip:has-text("Free D")'); ok(hN.indexOf('WAR') > 0 && (await heads(P, 'pl-t')).indexOf('WAR') < 0, 'views: "Keep changes" keeps them');
  // from another part of the page, and after a reload
  await K.go(P, 'players?view=rates'); ok(eq(await chips(), ['*Normal', 'Free D']), 'views: listed on the page\'s other parts'); await P.click('#pl-t .chip:has-text("Free D")'); await K.settle(P); ok(await P.evaluate(() => location.hash) === '#/players' && eq(await rows(P, 'pl-t'), V1) && (await chips())[1] === '*Free D', 'views: opened from there, on the part it was saved on', await chips());
  await P.goBack(); await K.settle(P); await P.goForward(); await K.settle(P); ok((await chips())[1] === '*Free D', 'views: Back and Forward keep the open view');
  // rename, link, delete
  await P.click('#pl-t [data-va=edit]'); await P.fill('.qv input[type=text]', 'D on the wire'); await P.keyboard.press('Enter'); await P.waitForTimeout(120); ok((await chips())[1] === '*D on the wire', 'views: renamed', await chips());
  await P.evaluate(() => { DP.U.copy = (t) => { window.__link = t; }; }); await P.click('#pl-t [data-va=edit]'); await P.click('[data-ve=link]'); const link = await P.evaluate(() => __link), hV = await heads(P, 'pl-t');
  const S2 = await open({ team: 'SPG', size: { width: 1280, height: 860 } }); await K.go(S2.page, link.split('#/')[1]); ok(eq(await rows(S2.page, 'pl-t'), V1) && eq(await heads(S2.page, 'pl-t'), hV) && eq(await kept(S2.page), [null, null]) && /D on the wire/.test(await S2.page.textContent('#pl-t .tv-row')), 'views: the link opens the same table for someone else, and keeps nothing there', link);
  await S2.page.click('#pl-t .chip:has-text("Normal")'); await K.settle(S2.page); ok(eq(await heads(S2.page, 'pl-t'), H0), 'views: Normal from a link is the plain page'); 
  await K.go(S2.page, 'players?tv=pl-t~s.nope.1~f.Pos.ZZ~f.Gone.1~o.zz.DV~q'); ok((await heads(S2.page, 'pl-t')).length === H0.length && (await rows(S2.page, 'pl-t'))[0] === R0[0], 'views: a link with things this site doesn\'t have still opens');
  const said = await S2.page.textContent('#toast'); ok(/^Left out of this view: the filter “Pos”, the filter “Gone”, its order\. This table doesn't have them/.test(said), 'views: and says what it left out', said);
  S2.errs.forEach((e) => ok(false, e)); await S2.browser.close();
  await P.click('[data-ve=del]'); await P.waitForTimeout(150); ok(!(await sees('#pl-t .tv-row')) && eq(await rows(P, 'pl-t'), R0) && (await kept(P))[1] === '{}', 'views: deleted, the row of chips goes with the last one');
  // "my team" in a link for somebody else: by name where the table or the address can say it, said where it can't
  await P.evaluate(() => { DP.U.copy = (t, m) => { window.__link = t; window.__msg = m; }; }); const mineLink = async (r, id, f) => { await K.go(P, r); await P.evaluate((id) => { const d = document.getElementById(id).closest('details'); if (d) d.open = true; }, id); await K.settle(P); if (f) await P.evaluate(([id, f]) => { const t = document.getElementById(id), i = t._table.T.o.filters.findIndex((x) => x.l === f), s = t.querySelector('[data-r=f' + i + ']'); s.value = 'mine'; s.dispatchEvent(new Event('change', { bubbles: true })); }, [id, f]); else await P.click('#' + id + ' th:has-text("Age")'); await P.click('#' + id + ' [data-r=link]'); return P.evaluate(() => [__link.split('#')[1], __msg]); };
  const m1 = await mineLink('team?view=roster', 't-roster'), m2 = await mineLink('radar?tab=rank', 'rk', 'Show'), m3 = await mineLink('form', 'fm-t', 'Owner');
  ok(/^\/team\/ROO\?/.test(m1[0]) && /f\.Show\.ROO/.test(m2[0]) && /as you see it/.test(m1[1] + m2[1]) && /f\.Owner\.mine/.test(m3[0]) && /“My team” in it is the team of whoever opens it/.test(m3[1]), 'links: your own team goes along by name, or the message says it doesn\'t', [m1, m2, m3]); await K.go(P, 'players');
  // broken settings (another version's, half written)
  await P.evaluate(() => { localStorage.setItem('dp_tcols', '{"players|pl-t":{"o":"x","h":[1,"WAR"]},"fa|fa-t":7}'); localStorage.setItem('dp_tviews', '{"players|pl-t":[null,{"id":"a"},{"id":"b","n":"Old"}]}'); }); await K.go(P, 'rules'); await K.go(P, 'players');
  h = await heads(P, 'pl-t'); await P.click('#pl-t .chip:has-text("Old")'); ok(h.length === H0.length - 1 && eq(await rows(P, 'pl-t'), R0), 'damaged settings: what can be read counts, the rest is passed over', h);
  await P.evaluate(() => { localStorage.removeItem('dp_tcols'); localStorage.removeItem('dp_tviews'); });

  // ---- a filter set while the fits are still being worked out stays
  await K.go(P, 'rules'); await P.evaluate(() => { DP.E.version++; location.hash = '#/fa'; }); await P.waitForSelector('#fa-t tbody tr', { state: 'attached' }); await pick('fa-t', 0, 'G'); await P.fill('#fa-t [data-r=q]', 'a');
  await P.waitForFunction(() => /Worked out for all/.test(document.getElementById('fa-status').textContent), null, { timeout: 30000 }); ok(await P.$eval('#fa-t [data-r=f0]', (e) => e.value) === 'G' && await P.$eval('#fa-t [data-r=q]', (e) => e.value) === 'a', 'Free agents: filters set while the fits come in stay');
  // two teams' free agents one after the other: Back at the first, sorted again, the fits are still that team's
  const fits = () => P.evaluate(() => { const th = (k) => [...document.querySelectorAll('#fa-t thead th')].filter((t) => t.textContent.startsWith(k))[0], i = [...th('Wins added').parentNode.children].indexOf(th('Wins added')); th('Last 14').click(); return [...document.querySelectorAll('#fa-t tbody tr')].slice(0, 12).map((r) => r.querySelector('.plink').textContent + ' ' + r.children[i].textContent).join(', '); });
  const fitsOf = async (t) => { await P.evaluate((x) => { location.hash = '#/fa?team=' + x; }, t); await P.waitForFunction((x) => location.hash.endsWith(x) && document.getElementById('fa-team').value === x && /Worked out for all/.test(document.getElementById('fa-status').textContent), t, { timeout: 30000 }); await K.settle(P); await P.waitForTimeout(700); const f = await fits(); await P.waitForTimeout(400); return f; };   // (a page left the moment it is ready isn't kept for Back)
  const f1 = await fitsOf('SPG'), f2 = await fitsOf('TommyG10'); await P.goBack(); await P.waitForFunction(() => document.getElementById('fa-team').value === 'SPG' && /Worked out for all/.test(document.getElementById('fa-status').textContent), null, { timeout: 30000 }); await fits(); const f3 = await fits();   // (the second press has it sorted the same way round again)
  ok(f1.length > 60 && f1 !== f2 && f3 === f1, 'Free agents: back from another team\'s list, the fits are the first team\'s', [f1, f2, f3]);

  // ---- the heading row and the name column that stay
  const head = async (Q, id, where) => Q.evaluate(async ([id, where]) => {
    const w = document.querySelector('#' + id + ' .tbl-wrap'), wait = (ms) => new Promise((f) => setTimeout(f, ms)), t = w.querySelector('table'), H = document.querySelector('header.top').getBoundingClientRect().bottom; await wait(650);
    const tall = document.documentElement.scrollHeight; scrollTo(0, w.getBoundingClientRect().top + scrollY + where); await wait(120); w.scrollLeft = 90; await wait(120); for (let i = 0; i < 15 && !document.querySelector('.fhead:not([hidden])'); i++) await wait(100);
    const f = document.querySelector('.fhead'), on = !!f && !f.hidden && f.getClientRects().length > 0, A = on ? [...f.querySelectorAll('th')] : [...t.tHead.rows[0].cells], B = [...t.tHead.rows[0].cells], name = t.tBodies[0].rows[0].querySelector('.stick'), apart = () => Math.max(...A.map((c, i) => Math.abs(c.getBoundingClientRect().left - B[i].getBoundingClientRect().left)));
    // (the heading follows the browser's scroll message, which comes late on a busy machine)
    for (let i = 0; i < 15 && apart() > 1; i++) await wait(100); const off = apart();
    return { on, top: Math.round((on ? f : t.tHead.rows[0].cells[0]).getBoundingClientRect().top - H), off: Math.round(off), name: Math.round(name.getBoundingClientRect().left - w.getBoundingClientRect().left), left: w.scrollLeft, grew: document.documentElement.scrollHeight - tall, same: A.map((c) => c.textContent).join() === B.map((c) => c.textContent).join() };
  }, [id, where]);
  // another team, on a page whose table opens on yours: its players, not the last team's. What was picked by hand stays picked
  { const seen = () => P.evaluate(() => [document.querySelector('#gt [data-r=f0]').value, [...new Set([...document.querySelectorAll('#gt tbody a.plink')].map((a) => (DP.E.byId[a.dataset.pid] || {}).gm))].join()]), as = async (t) => { await P.evaluate((c) => DP.setTeam(c), t); await K.settle(P); return seen(); };
    await K.go(P, 'prospects'); const a = await seen(), b = await as('SPG'); await pick('gt', 0, 'CGN'); const c = await as('ROO'), d = (await pick('gt', 0, ''), await as('SPG'));
    ok(eq(a, ['ROO', 'ROO']) && eq(b, ['SPG', 'SPG']) && eq(c, ['CGN', 'CGN']) && d[0] === '' && d[1].split(',').length > 3, 'a table that opens on your team follows a switch of teams', [a, b, c, d]); await P.evaluate(() => DP.setTeam('ROO')); await K.settle(P); }
  // (the graduation tracker opens on your team: everyone's players, for a long and wide table)
  await K.go(P, 'prospects'); if (await P.$('#gt [data-r=f0]')) await pick('gt', 0, ''); let x = await head(P, 'gt', 700); ok(x.on && x.top === 0 && x.off <= 1 && x.name === 0 && x.left >= 15 && !x.grew && x.same, 'laptop, a wide table: its heading under the site\'s, over its columns, the name in place, nothing moved', x);
  await P.click('.fhead th:has-text("WAR")'); await P.waitForTimeout(120); ok(await P.evaluate(() => document.querySelector('#gt th.sorted').textContent[0] + document.querySelector('.fhead th.sorted').textContent[0]) === 'WW', 'a press on it sorts');
  await P.evaluate(() => scrollTo(0, 0)); await P.waitForTimeout(120); ok(await P.evaluate(() => document.querySelector('.fhead').hidden), 'and it is gone at the top');
  await P.setViewportSize({ width: 1000, height: 860 });   // (it fits a wider screen)
  await K.go(P, 'cap'); x = await head(P, 'cap-league', 300); ok(x.on && x.top === 0 && x.off <= 1 && x.name === 0 && !x.grew, 'a small laptop, the cap table in its card', x);
  // a narrow window with a mouse: the site's header is 2px lower than the place kept for it, and the heading lay over the Team Hub's view buttons
  await P.setViewportSize({ width: 600, height: 860 }); await K.go(P, 'team/ROO?view=roster'); await head(P, 't-roster', 500);
  x = await P.evaluate(() => { const f = document.querySelector('.fhead:not([hidden])'), b = document.querySelector('.tvrow.stay').getBoundingClientRect(), r = f && f.getBoundingClientRect(); return { on: !!r, f: r && Math.round(r.top), b: Math.round(b.bottom), at: b.top < 80 }; });
  ok(x.on && x.at && Math.abs(x.f - x.b) <= 1, 'a narrow window with a mouse: the heading stands under the view buttons, not over them', x);
  await P.setViewportSize({ width: 1280, height: 860 });
  await K.go(P, 'players'); x = await head(P, 'pl-t', 700); ok(!x.on && Math.abs(x.top) <= 2, 'laptop, a table that fits: its own heading stays', x);

  // ---- back to where you were (page by page: back_check.js)
  await K.go(P, 'players'); await pick('pl-t', 0, 'G'); await P.click('#pl-t [data-more=page]').catch(() => {}); await P.evaluate(() => scrollTo(0, 900)); await P.waitForTimeout(400);
  const at = () => P.evaluate(() => [document.querySelector('#pl-t [data-r=f0]').value, document.querySelectorAll('#pl-t tbody tr').length, Math.round(scrollY)]), was = await at(), away = async (f) => { await P.waitForTimeout(350);   /* (a page left within 0.3 s of coming back isn't kept: it may still be moving) */ await P.evaluate(() => { window.__node = document.getElementById('main'); DP.go('player', DP.E.P[3].id); }); await P.waitForTimeout(200); await P.evaluate(f); await P.goBack(); await K.settle(P); return P.evaluate(() => document.getElementById('main') === window.__node); };
  ok(await away(() => {}) && eq(await at(), was), 'Back: the page as it was left', [was, await at()]);
  ok(await away(() => DP.U.store.set('recent', [DP.E.P[5].id])) && eq(await at(), was), 'Back: what was looked at meanwhile changes nothing');
  ok(!(await away(() => DP.U.store.set('fmt', 'x' + Date.now()))) && (await at())[0] === 'G', 'Back: after a setting changed the page is drawn again, its table as it was left', await at());
  // (a file:// page is sometimes opened again in a new process, without the tab's own storage: then once more. A real site always has it)
  let re = null; for (let i = 0; i < 6 && !re; i++) {
    await pick('pl-t', 0, 'G'); await P.waitForTimeout(750); await P.evaluate(() => { scrollTo(0, 700); sessionStorage.setItem('mark', '1'); }); await P.waitForTimeout(200);
    await P.reload(); await P.waitForSelector('#pl-t tbody tr'); await P.waitForTimeout(400); if (await P.evaluate(() => sessionStorage.getItem('mark'))) re = await at();
  }
  ok(re && re[0] === 'G' && Math.abs(re[2] - 700) < 5, 'a reload: filter and place kept', re);
  // two tables whose last columns come a moment after the rest
  for (const [r, id, k] of [['luck', 'lk-t', 'GP'], ['race', 'rc-line', 'To the line']]) {
    let up = null; for (let i = 0; i < 6 && !up; i++) {
      await K.go(P, r); await P.evaluate(([id, k]) => { [...document.querySelectorAll('#' + id + ' th[aria-sort]')].find((t) => t.textContent.startsWith(k)).click(); sessionStorage.setItem('mark', '1'); }, [id, k]);
      await P.waitForTimeout(350); await P.reload(); await P.waitForSelector('#main .foot', { state: 'attached' }); await K.settle(P); await P.waitForTimeout(400); await P.waitForFunction(([id, k]) => (document.querySelector('#' + id + ' th[aria-sort$="ending"]') || { textContent: '' }).textContent.startsWith(k), [id, k], { timeout: 3000 }).catch(() => 0); if (await P.evaluate(() => sessionStorage.getItem('mark'))) up = await P.evaluate((id) => document.querySelector('#' + id + ' th[aria-sort$="ending"]').textContent, id);
    }
    ok(up && up.startsWith(k), 'a reload of ' + r + ', where a column comes late: still sorted by ' + k, up);
  }
  await K.go(P, 'rules'); await K.go(P, 'players'); ok((await at())[0] === '', 'and a new visit starts plain');

  // ---- a page with two tables, opened by a link to a view of the second one: its other views still open, and an undo is seen
  await P.evaluate(() => { localStorage.removeItem('dp_tcols'); localStorage.setItem('dp_tviews', JSON.stringify({ 'form|fm-qs': [{ id: 'aa1', n: 'Mine', q: { k: 'G' }, v: '', s: 'n', d: 0, t: 'an', f: {}, c: null }, { id: 'aa2', n: 'Other', q: { k: 'G' }, v: '', s: 'n', d: 0, t: 'jo', f: {}, c: null }] })); });
  const chip = async (t) => { await P.evaluate((t) => [...document.querySelectorAll('#fm-qs .chip')].find((c) => c.textContent === t).click(), t); await K.settle(P); }, dev = async () => await P.waitForSelector('#fm-qs [data-r=q]') && P.evaluate(() => [...document.querySelectorAll('#fm-qs .chip')].map((c) => c.textContent + (c.getAttribute('aria-pressed') === 'true' ? '*' : '')).join() + ' ' + document.querySelector('#fm-qs [data-r=q]').value);
  await K.go(P, 'form?k=G&tv=fm-qs~n.Linked~t.ma'); const v2 = [await dev()]; await chip('Mine'); v2.push(await dev()); ok(eq(v2, ['Normal,Mine,Other,Linked* ma', 'Normal,Mine*,Other an']), 'a saved view of the second table opens from a link to another', v2);
  await K.go(P, 'form?k=G&tv=fm-qs~s.n.0~t.an'); await P.click('#fm-qs [data-va=edit]'); await P.click('[data-ve=del]'); await K.settle(P); const v3 = [await dev()]; await P.click('#undo'); await P.waitForTimeout(150); v3.push(await dev()); ok(eq(v3, ['Normal*,Other ', 'Normal*,Mine,Other ']), 'a deleted view that is put back is in the row again', v3);
  // "Back to normal" undone with the panel open: the panel has the old order too, so the next move starts from it
  await K.go(P, 'players'); await P.click('#pl-t [data-r=cols]'); await P.waitForSelector('.tc-l li'); await P.click('.tc-l li:nth-child(5) [data-mv="-1"]'); const o1 = await heads(P, 'pl-t'), li = () => P.$$eval('.tc-l li', (l) => l.map((x) => x.dataset.k).join()), l1 = await li();
  await P.click('[data-tc=reset]'); const l2 = await li(); await P.click('#undo'); ok(l1 !== l2 && await li() === l1 && eq(await heads(P, 'pl-t'), o1) && await P.isEnabled('[data-tc=reset]'), 'columns: an undone "Back to normal" shows in the panel as well', [l1, await li()]); await P.keyboard.press('Escape');
  S.errs.forEach((e) => ok(false, e)); await S.browser.close();

  // ---- a phone
  S = await open({ team: 'ROO', phone: true }); P = S.page; const first = (id) => P.evaluate((id) => { scrollTo(0, 0); return Math.round(document.querySelector('#' + id + ' tbody tr').getBoundingClientRect().top); }, id), wide = () => P.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  await K.go(P, 'players'); let y = await first('pl-t'); ok(y <= 420, 'phone: Players starts its first row at ' + y + ' px'); ok(await sees2('#pl-t [data-r=q]') && await sees2('#pl-t [data-r=flt]') && !(await sees2('#pl-t [data-r=f0]')) && await wide(), 'phone: the search box and Filters, the choices behind it');
  async function sees2(s) { return P.evaluate((s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }, s); }
  await P.tap('#pl-t [data-r=flt]'); ok(await sees2('#pl-t [data-r=f0]') && await P.getAttribute('#pl-t [data-r=flt]', 'aria-expanded') === 'true', 'phone: Filters opens them');
  await P.selectOption('#pl-t [data-r=f0]', 'G'); await P.selectOption('#pl-t [data-r=f2]', '__fa'); await P.tap('#pl-t [data-r=flt]');
  const u = await P.evaluate(() => [document.querySelector('#pl-t [data-r=flt]').textContent, [...document.querySelectorAll('#pl-t .tf-c .chip')].map((c) => c.textContent).join(' | ')]); ok(eq(u, ['Filters 2', 'Pos: G ✕ | Owner: Free agents ✕']) && await sees2('#pl-t .tf-c .chip') && await sees2('#pl-t [data-r=count]') && await wide(), 'phone: the filters in use are chips, counted on the button', u);
  await P.tap('#pl-t [data-fx="0"]'); ok(await P.$eval('#pl-t [data-r=f0]', (e) => e.value) === '' && await P.textContent('#pl-t [data-r=flt]') === 'Filters 1', 'phone: a tap on a chip takes it off');
  await P.tap('#pl-t [data-fx="2"]'); ok(await first('pl-t') === y, 'phone: with none in use the row is gone again');
  x = await head(P, 'pl-t', 500); ok(x.on && x.top === 0 && x.off <= 1 && x.name === 0 && !x.grew, 'phone: the heading stays, over its columns', x);
  await K.go(P, 'injuries'); x = await head(P, 'inj', 300); ok(x.on && x.same && x.off <= 1, 'phone: and is this table\'s, not that of a closed card above it', x);
  // a table with a column a phone hides (Who to cheer for: "Against"), then with a row above that spans several: every heading still over its own column
  const over = () => P.evaluate(async () => { const t = document.querySelector('#rc-cheer table'), wait = (ms) => new Promise((f) => setTimeout(f, ms)); let r = null; scrollTo(0, 0); await wait(250); scrollTo(0, t.getBoundingClientRect().top + scrollY - DP.ui.headH(t) + 70);
    for (let i = 0; i < 20; i++) { await wait(100); const f = document.querySelector('.fhead:not([hidden])'), vis = (x) => [...x.querySelectorAll('thead th')].filter((c) => c.getClientRects().length), A = f ? vis(f) : [], B = vis(t); r = { n: B.length, all: t.tHead.querySelectorAll('th').length, same: A.map((c) => c.textContent).join() === B.map((c) => c.textContent).join(), off: Math.max(...B.map((c, j) => { const a = A[j] && A[j].getBoundingClientRect(), b = c.getBoundingClientRect(); return a ? Math.max(Math.abs(a.left - b.left), Math.abs(a.width - b.width)) : 999; })) }; if (r.same && r.off <= 1.5) break; } return r; });
  await K.go(P, 'race', 30000); await P.waitForSelector('#rc-cheer table'); x = await over(); ok(x.n === 3 && x.all === 5 && x.same && x.off <= 1.5, 'phone: a table with a hidden column: the heading that stays has each name over its own numbers', x);
  await P.evaluate(() => { const h = document.querySelector('#rc-cheer thead'); h.insertAdjacentHTML('afterbegin', '<tr><th colspan="2">One</th><th class="fxc-ph"></th><th>Two</th><th class="no-ph"></th></tr>'); }); x = await over(); ok(x.n === 5 && x.same && x.off <= 1.5, 'phone: and so with two rows of headings', x);
  // the week's matchups, two rows for each: moved sideways, every row keeps its team's name (the matchup's cell stayed instead, and the second team's name covered it)
  await K.go(P, 'race', 30000); await P.waitForFunction(() => document.querySelector('#po-stakes table tbody tr'), null, { timeout: 30000 }).catch(() => {});
  x = await P.evaluate(() => { const t = document.querySelector('#po-stakes table'); if (!t) return null; DP.unfold(t); const w = t.closest('.tbl-wrap'); w.scrollLeft = 200; const L = w.getBoundingClientRect().left; return { rows: t.tBodies[0].rows.length, moved: w.scrollLeft, lost: [...t.tBodies[0].rows].filter((r) => { const c = r.querySelector('.teamchip').closest('td').getBoundingClientRect(); return Math.abs(c.left - L) > 1.5 || c.width < 60; }).length, over: [...t.querySelectorAll('td[rowspan]')].filter((c) => getComputedStyle(c).position === 'sticky').length }; });
  ok(x && x.rows === 14 && x.moved === 200 && !x.lost && !x.over, 'phone: what is riding on each matchup, moved sideways: every row keeps its team', x);
  // the seasons on Contracts & Cap: the team stays and the edge says that there is more
  await K.go(P, 'cap'); await P.waitForFunction(() => document.querySelector('#cap-league .more-r'), null, { timeout: 3000 }).catch(() => {});
  x = await P.evaluate(() => { const w = document.querySelector('#cap-league .tbl-wrap'), L = w.getBoundingClientRect().left, c = getComputedStyle(w), more = /gradient/.test(c.maskImage || c.webkitMaskImage); w.scrollLeft = 190; return { more, moved: w.scrollLeft, lost: [...w.querySelectorAll('tbody tr')].filter((r) => Math.abs(r.cells[0].getBoundingClientRect().left - L) > 1.5).length }; }); ok(eq(x, { more: true, moved: 190, lost: 0 }), 'phone: every team\'s contracts by season: the team stays, the edge fades', x);
  await K.go(P, 'players'); await head(P, 'pl-t', 500);
  await P.evaluate(() => { const w = document.querySelector('#pl-t .tbl-wrap'); scrollTo(0, scrollY + w.getBoundingClientRect().bottom - 70); }); await P.waitForTimeout(120); ok(await P.evaluate(() => { const f = document.querySelector('.fhead'), w = document.querySelector('#pl-t .tbl-wrap'); return f.hidden || f.getBoundingClientRect().bottom <= w.getBoundingClientRect().bottom + 1; }), 'phone: and leaves with the table');
  await P.evaluate(() => scrollTo(0, 0)); await P.tap('#pl-t [data-r=cols]'); await P.waitForSelector('.qv .tc-l'); await P.waitForTimeout(250); ok(await P.evaluate(() => { const r = document.querySelector('.modal').getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.width === document.documentElement.clientWidth; }) && await sees2('[data-tc=now]') && !(await sees2('#pl-t [data-r=csv]')), 'phone: the Columns sheet, with the CSV');
  await P.uncheck('.tc-l li[data-k=pos] input'); await P.goBack(); await P.waitForTimeout(200); ok((await heads(P, 'pl-t')).slice(0, 3).join() === 'Player,Dynasty,Owner' && await P.evaluate(() => location.hash) === '#/players', 'phone: Back closes the sheet; the table has the change', await heads(P, 'pl-t'));
  S.errs.forEach((e) => ok(false, e)); await S.browser.close();
  console.log((bad ? '✗ ' : '✓ ') + n + ' checks, ' + bad + ' failed (' + Math.round((Date.now() - t0) / 1000) + ' s)'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('✗ ' + (e.stack || e)); process.exit(1); });
