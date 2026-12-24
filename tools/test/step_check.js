// One step at a time (assets/js/step.js), about 40 seconds:
//   node tools/test/step_check.js        needs Playwright
// 1. ‹ and › beside a page's week or team: the right neighbour (some lists run newest first), nothing past either end, the
//    keyboard's focus stays on the button, the arrow keys
// 2. a player opened from a list: the next one in the order shown, on the quick view and on the full page, by tap, arrow key
//    and swipe; Back goes to the list; a name that isn't in a list has no steps
const K = require('./page_kit.js');
let n = 0, fails = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 500)); } else console.log('ok  ', m); };
(async () => {
  const S = await K.open({ phone: true, team: 'ROO', first: 'matchup' }), { page, errs, browser } = S;
  const go = (r) => K.go(page, r, 30000), hash = () => page.evaluate(() => location.hash), wide = () => page.evaluate(() => document.documentElement.scrollWidth > 391);
  const sel = (id) => page.evaluate((i) => { const s = document.querySelector(i), w = s && s.closest('.stepper'); return w && { v: s.value, t: s.selectedOptions[0].textContent.trim(), b: [...w.querySelectorAll('.stepb')].map((x) => [x.disabled, x.getAttribute('aria-label')]) }; }, id);
  const press = async (id, d) => { await page.evaluate(([i, x]) => { const b = document.querySelector(i).closest('.stepper').querySelector('.stepb[data-step="' + x + '"]'); b.focus(); b.click(); }, [id, d]); await K.settle(page); await page.waitForTimeout(150); };

  // ---- weeks
  let a = await sel('#m-w'); ok(a && a.b.length === 2, 'matchup: ‹ week ›', a);
  await press('#m-w', 1); let b = await sel('#m-w'); ok(+b.v === +a.v + 1 && b.b[0][1] === 'Previous: ' + a.t, 'matchup: one week on, and the label says where each button goes', b);
  ok(await page.evaluate(() => document.activeElement.className === 'stepb' && document.activeElement.dataset.step === '1'), 'the focus stays on the button after the page is drawn again');
  await page.keyboard.press('Enter'); await K.settle(page); await page.waitForTimeout(150); ok(+(await sel('#m-w')).v === +a.v + 2, 'so Enter goes one more');
  await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press('ArrowLeft'); await K.settle(page); await page.waitForTimeout(150); ok(+(await sel('#m-w')).v === +a.v + 1, 'the left arrow key goes one back');
  await page.focus('#m-a'); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(200); ok(+(await sel('#m-w')).v === +a.v + 1, 'with a list in use the arrow keys are the list\'s');
  // the word beside the list means the list, not the first button
  ok(await page.evaluate(() => { const s = document.querySelector('#m-w'); return s.closest('label').control === s && document.querySelector('#m-a').closest('label').control.id === 'm-a'; }), 'a tap on the word "Week" goes to the list'); ok(await page.evaluate(() => document.querySelector('#m-w').getAttribute('aria-label')) === 'Week', 'a screen reader hears "Week", not the names of the buttons too'); ok(!(await wide()), 'matchup: no sideways scroll');
  await go('matchup?w=1'); a = await sel('#m-w'); ok(a.b[0][0] && !a.b[1][0], 'the first week has no previous one', a); const h0 = await hash(); await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(200); ok(await hash() === h0, 'and the arrow key does nothing there');
  for (const [r, id] of [['live', '#lv-week'], ['weekly', '#wk-n'], ['power', '#pw-w'], ['pickup', '#pk-w'], ['calendar', '#cl-w']]) {
    await go(r); a = await sel(id); if (!a) { ok(false, r + ': has the buttons'); continue; }
    const d = a.b[0][0] ? 1 : -1; await press(id, d); b = await sel(id); ok(b && +b.v === +a.v + d && !(await wide()), r + ': ' + (d < 0 ? 'previous' : 'next') + ' is one week ' + (d < 0 ? 'earlier' : 'later'), [a.v, b && b.v]);
  }
  await go('team'); a = await sel('#tsel'); const d = a.b[1][0] ? -1 : 1; await press('#tsel', d); b = await sel('#tsel'); ok(b.v !== a.v && /^#\/team/.test(await hash()) && !(await wide()), 'Team Hub: the next team', [a.v, b.v]);

  // ---- players, from a table
  await go('players'); await page.waitForSelector('#main table a.plink'); await K.settle(page);
  const list = await page.$$eval('#main table tbody tr', (R) => R.filter((r) => r.offsetParent).map((r) => (r.querySelector('a.plink[data-pid]') || {}).textContent).filter(Boolean));
  const qv = () => page.evaluate(() => { const m = document.querySelector('#modal-bg.qv.open'), t = m && m.querySelector('.trail'); return m && { n: [...m.querySelector('h2').childNodes].filter((x) => !(x.matches && x.matches('.pos, .nmk'))).map((x) => x.textContent).join('').trim(), t: t && t.querySelector('.small').textContent, b: t && [...t.querySelectorAll('button')].map((x) => x.disabled), y: t && Math.round(t.getBoundingClientRect().bottom - innerHeight) }; });
  await page.locator('#main table a.plink').nth(2).tap(); await page.waitForSelector('.qv .trail'); await page.waitForTimeout(600);
  let q = await qv(); ok(q.n === list[2] && q.t === '3 of ' + list.length && q.y <= 0, 'quick view: 3rd of the ' + list.length + ' names shown, the buttons in sight', q);
  await page.tap('.qv [data-trail="1"]'); await page.waitForTimeout(150); q = await qv(); ok(q.n === list[3], 'next is the row below', q);
  await page.tap('.qv [data-trail="-1"]'); await page.waitForTimeout(150); await page.tap('.qv [data-trail="-1"]'); await page.waitForTimeout(150); q = await qv(); ok(q.n === list[1], 'previous, twice', q);
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(150); q = await qv(); ok(q.n === list[0] && q.b[0] && !q.b[1], 'the left arrow key; the first has no previous one', q);
  const swipe = (x0, x1, y1) => page.evaluate(([x0, x1, y1]) => { const m = document.querySelector('.qv h2'), t = (x, y) => new Touch({ identifier: 1, target: m, clientX: x, clientY: y }), f = (n, x, y) => m.dispatchEvent(new TouchEvent(n, { bubbles: true, cancelable: true, touches: n === 'touchend' ? [] : [t(x, y)], changedTouches: [t(x, y)] })); f('touchstart', x0, 300); f('touchend', x1, y1); }, [x0, x1, y1]);
  if (await page.evaluate(() => { try { return !!new Touch({ identifier: 1, target: document.body }); } catch (e) { return false; } })) {   // (a made-up touch: not in every browser)
    await swipe(300, 120, 310); await page.waitForTimeout(150); q = await qv(); ok(q.n === list[1], 'a swipe to the left: the next one', q);
    await swipe(300, 200, 420); await page.waitForTimeout(150); q = await qv(); ok(q.n === list[1], 'a slanted one does nothing', q);
    await swipe(5, 200, 300); await page.waitForTimeout(150); q = await qv(); ok(q.n === list[1], 'nor one from the edge of the screen (the phone\'s Back)', q);
  }
  // Back closes it, and the page is where it was: one step in the history however many were seen
  await page.goBack(); await page.waitForTimeout(400); ok(!(await qv()) && await hash() === '#/players', 'Back closes the quick view');

  // ---- the full page
  await page.locator('#main table a.plink').nth(2).tap(); await page.waitForSelector('.qv .trail'); await page.waitForTimeout(600); await page.click('.qv .btn.primary'); await page.waitForSelector('#main > .trail, #main .trail'); await K.settle(page);
  const h1 = () => page.$eval('#main h1', (x) => x.firstChild.textContent.trim());
  ok(await h1() === list[2], 'the full page has the same steps'); await page.tap('#main .trail [data-trail="1"]'); await K.settle(page); await page.waitForTimeout(200); ok(await h1() === list[3], 'its next one', await h1());
  await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press('ArrowRight'); await K.settle(page); await page.waitForTimeout(200); ok(await h1() === list[4] && !(await wide()), 'and the arrow key', await h1());
  await page.reload(); await page.waitForSelector('#main h1'); await K.settle(page); ok(await page.locator('#main .trail').count() === 1 || await page.evaluate(() => !sessionStorage.getItem('dp_trail')), 'still there after a reload');
  await page.goBack(); await K.settle(page); await page.waitForTimeout(300); ok(await hash() === '#/players', 'Back goes to the list, not through everyone seen', await hash());

  // ---- a name that isn't in a list, and a filtered table
  await page.fill('#main .tbl-tools input[type=search], #main input[type=search]', 'son'); await page.waitForTimeout(700);
  const some = await page.$$eval('#main table tbody tr', (R) => R.filter((r) => r.offsetParent && r.querySelector('a.plink')).length);
  await page.locator('#main table a.plink').first().tap(); await page.waitForSelector('.qv h2'); q = await qv(); ok(some > 1 && some < list.length + 1 && q.t === '1 of ' + some, 'a search leaves only what it found in the steps', [some, q]);
  await page.evaluate(() => { DP.ui.closeModal(); sessionStorage.removeItem('dp_trail'); }); await page.waitForTimeout(400);
  await go('player/' + encodeURIComponent(await page.evaluate(() => DP.E.P[0].id))); ok(true, 'opened by a link');
  ok(!errs.length, 'no page errors', errs);
  await browser.close(); console.log((fails ? fails + ' of ' + n + ' FAILED' : n + '/' + n + ' step checks passed')); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 600)); process.exit(1); });
