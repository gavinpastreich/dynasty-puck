// node tools/test/auction_tour_admin_browser_check.js [phone small larger laptop tablet sideways zoomed big ways real]   (needs Playwright; PORT=8879; about two minutes; SHOTS_DIR=folder keeps a picture of every step)
// "Show the commissioner around" (assets/js/auction-tour-admin.js), by its link #/auction-admin?show=1. On a phone with every task done by hand, on a laptop with the
// keyboard alone, on a very small one with the largest text, and on a very small phone, a tablet, a phone held sideways, a browser at 200% and a wide screen without doing any. At every step: the box is whole on the
// screen, something is ringed and not under the box, the words are few, no clock has moved, and every name in “quotes” stands on the page (what only a real auction has: on
// the real commissioner's page). A pause left in the middle ends with the step. At the end the practice auction runs as before: open, not paused, not in its last players.
// Then a real server, as a manager and as its commissioner: asked first, nothing is sent to it, and every end leads back to the same sign-in.
'use strict';
const path = require('path'), K = require('./page_kit.js'), TK = require('./tour_kit.js')('Show the commissioner around');
const PORT = +process.env.PORT || 8879, LINK = '#/auction-admin?show=1', { ok, errs, sleep, step, until, on, see, good, clocks, runs, clean, ringed, free, press } = TK;
const start = async (p) => { await p.evaluate((h) => { location.hash = h; }, LINK); return on(p, 'rules'); };
const shot = async (p, name) => { if (process.env.SHOTS_DIR) await p.screenshot({ path: path.join(process.env.SHOTS_DIR, 'cmtour-' + name + '.png') }); };
const STEPS = 'rules,pause,clock,undo,sale,for,say,teams,end', head = (p, h) => until(p, (h) => { const x = document.querySelector('#shm-h'); return x && x.textContent === h; }, h, 6000);
// what stands on the page, or in a question that is open: buttons, headings, choices
const names = (p) => p.evaluate(() => [...document.querySelectorAll('#main button, #main h2, #main summary, #main option, #main a, .aur-me button, dialog.ask button, dialog.ask h2')].filter((e) => e.nodeName === 'OPTION' || e.getClientRects().length).map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
const quoted = (t) => (t.match(/“[^”]+”/g) || []).map((x) => x.slice(1, -1).replace(/,$/, '')), REAL = ['Nominations not used', 'New password', 'Server', 'Download everything'], LATER = ['Results', 'Reopen'], has = (N, q) => N.some((x) => x === q || x.replace(/^[^A-Za-z]+/, '') === q || /^(Bid rules and settings|Nominations not used|Download everything)$/.test(q) && x.indexOf(q) === 0);
const state = (p) => p.evaluate(() => { const v = DP.AU.v; return [v.status, !!v.paused, !!v.last, !!v.lastAt, DP.AU.conn.mode].join(); }), sane = 'live,false,false,false,practice';

// a way through: o.hand does the tasks with a finger, o.keys with the keyboard, else they are skipped
async function walk(p, w, o, asks) {
  ok(await on(p, 'rules'), w + 'the link starts it'); const c0 = await clocks(p), went = []; ok(await p.evaluate(() => document.querySelectorAll('#showme select option').length) === 9, w + 'nine steps'); ok(await state(p) === sane && await p.evaluate(() => DP.AU.isCm() && /auction-admin$/.test(location.hash)), w + 'on a practice auction, as its commissioner', await state(p));
  const tab = async (sel) => { await free(p); for (let i = 0; i < 70; i++) { await p.keyboard.press('Tab'); if (await p.evaluate((q) => document.activeElement.matches(q), sel)) return true; } return false; };
  const doIt = async (sel, what) => { asks.length = 0; if (o.keys) { ok(await tab(sel), w + 'Tab reaches ' + what); await p.keyboard.press('Enter'); } else ok(await press(p, sel), w + what + ' is there to press'); };
  const words = (s) => { const c = s.t.split(/\s+/).length; ok(c <= 50, w + s.k + ': few words', [c, s.t]); }, look = async (x) => { const s = await see(p); s.focus = s.focus || await p.evaluate(() => !!document.activeElement.closest('[data-cm=resume]')); good(w + x, s); words(s); return s; };   // (or on the button that is next)
  const seen = async (s, more) => { const N = (await names(p)).concat(more || []); quoted(s.t).filter((q) => !REAL.includes(q) && !LATER.includes(q)).forEach((q) => ok(has(N, q), w + s.k + ': “' + q + '” is on the page', N.length)); };
  for (;;) {
    const k = await step(p); if (!k || went.includes(k)) break; went.push(k); let s = await look(''); await shot(p, o.name + '-' + went.length + '-' + k);
    const task = { pause: 1, clock: 1, undo: 1 }[k]; ok(s.next === (task ? 'Skip' : k === 'end' ? 'Done' : 'Next'), w + k + ': the button to go on', s.next);
    if (!task) await seen(s);
    if (task && (o.hand || o.keys)) {
      if (k === 'pause') {
        await seen(s, ['Resume']); await doIt('[data-cm=pause]', 'Pause'); ok(await head(p, 'It\'s paused'), w + 'a pause is noticed', await see(p)); ok(await p.evaluate(() => !!DP.AU.v.paused), w + 'and it is one'); s = await look('paused, '); await shot(p, o.name + '-2-paused'); ok(s.next === 'Skip', w + 'still a task', s.next); await seen(s);
        await doIt('[data-cm=resume]', 'Resume'); ok(await head(p, 'It runs again'), w + 'so is going on', await see(p)); ok(await state(p) === sane, w + 'it is open again', await state(p));
      } else {
        const l0 = await p.evaluate(() => DP.AU.v.lots.map((l) => [l.id, l.bid, l.ends - DP.AU.now()])), b = k === 'clock' ? '[data-clockl]' : '[data-undo]';
        await doIt(b, k); ok(await head(p, k === 'clock' ? 'His clock is set' : 'The bid is gone'), w + k + ' is noticed', [await see(p), asks]);
        const l1 = await p.evaluate(() => DP.AU.v.lots.map((l) => [l.id, l.bid, l.ends - DP.AU.now()])), d = l1.filter((x) => { const y = l0.find((z) => z[0] === x[0]); return y && (k === 'clock' ? Math.abs(y[2] - x[2]) > 500 : y[1] !== x[1]); });
        ok(d.length === 1 && l1.length === l0.length && (k === 'clock' || d[0][1] < l0.find((x) => x[0] === d[0][0])[1]), w + k + ': one player changed, and nobody else', [l0, l1]); await seen(s, asks);
      }
      s = await look('done, '); ok(s.next === 'Next' && s.focus, w + k + ': the box says so, and Next', s); await seen(s, ['Pause']); await shot(p, o.name + '-' + went.length + '-' + k + '-done');
    }
    if (k === 'end') { const c1 = await clocks(p); ok(o.hand || o.keys ? c1.n === c0.n : c1.now === c0.now && c1.n === c0.n, w + 'nobody was sold and nobody new came up meanwhile', [c0, c1]); ok(/Done lets the clocks run/.test(s.t) && /Managers' tour/.test(await p.innerText('.shm-x')), w + 'the last one says what Done does'); }
    if (o.keys && k !== 'end') await p.keyboard.press('ArrowRight'); else await p.click('#showme .shm-f [data-a=next], #showme .shm-f [data-a=done]'); await until(p, (k) => DP.showStep() !== k, k);
  }
  ok(went.join() === STEPS, w + 'every step, in order', went); ok(await until(p, () => !document.querySelector('#showme')) && await clean(p) && await runs(p), w + 'Done leaves nothing behind, and the clocks run'); ok(await state(p) === sane, w + 'the practice auction is open, as before', await state(p));
  const e = await clocks(p); ok(e.left > 20000, w + 'with time left on every clock', e); ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), w + 'nothing wider than the screen');
}

(async () => {
  const B = await K.chromium.launch(), dev = async (o) => { const asks = [], S = await K.open(Object.assign({ browser: B, team: 'ROO', first: 'rules', ask: async (d) => { asks.push(...await S.page.evaluate(() => [...document.querySelectorAll('dialog.ask button, dialog.ask h2')].map((e) => e.textContent.trim()))); return S.no ? d.dismiss() : d.accept(); } }, o)); S.asks = asks; S.page.setDefaultTimeout(15000); errs.push([o.w || '', S.errs]); return S; };
  const ONLY = process.argv.slice(2), want = (x) => !ONLY.length || ONLY.includes(x);
  // ---- the way through, on every kind of screen
  for (const o of [{ name: 'phone', phone: true, hand: 1 }, { name: 'small', phone: true, size2: { width: 320, height: 568 }, theme: 'light' }, { name: 'larger', phone: true, size2: { width: 320, height: 640 }, text: 'xl', hand: 1 }, { name: 'laptop', size: { width: 1366, height: 768 }, keys: 1 }, { name: 'tablet', size: { width: 768, height: 1024 }, theme: 'light' }, { name: 'sideways', phone: true, size2: { width: 844, height: 390 }, hand: 1 }, { name: 'zoomed', size: { width: 683, height: 384 } }, { name: 'big', size: { width: 1920, height: 1080 }, hand: 1 }].filter((o) => want(o.name))) {
    const S = await dev(Object.assign({ w: o.name }, o)), p = S.page, w = o.name + ': '; if (o.size2) await p.setViewportSize(o.size2);
    if (o.text) { await p.evaluate((t) => DP.U.store.set('look', { text: t }), o.text); await p.reload(); await K.settle(p); }   // (Settings, Text)
    await p.evaluate((h) => { location.hash = h; }, LINK); await walk(p, w, o, S.asks); ok(await p.evaluate(() => !/show=/.test(location.hash)), w + 'the address no longer starts it');

    if (o.name === 'phone' || o.name === 'laptop') {
      // ---- out in the middle of a pause, and the other ways out
      const paused = async () => { await p.selectOption('#showme select', '1'); await on(p, 'pause'); await see(p); await press(p, '[data-cm=pause]'); return head(p, 'It\'s paused'); };
      await start(p); ok(await paused(), w + 'paused again'); await p.click('#showme [data-a=next]'); await on(p, 'clock'); ok(await p.evaluate(() => !DP.AU.v.paused), w + 'Skip in the middle of a pause lets it go on'); await see(p); await p.click('#showme [data-a=back]'); ok(await on(p, 'pause'), w + 'Back'); good(w + 'Back: ', await see(p));
      ok(await press(p, '[data-cm=pause]') && await head(p, 'It\'s paused'), w + 'and it can be done again'); await p.click('#showme [data-a=end]'); ok(await until(p, () => !document.querySelector('#showme')) && await clean(p) && await runs(p) && await state(p) === sane, w + 'End tour in a pause: it runs again', await state(p));
      await start(p); await paused(); await p.evaluate(() => { location.hash = '#/standings'; }); ok(await until(p, () => !document.querySelector('#showme')) && await clean(p) && await state(p) === sane, w + 'so does another page', await state(p));
      await start(p); await p.keyboard.press('Escape'); ok(await until(p, () => !document.querySelector('#showme')) && await runs(p), w + 'Escape'); await K.go(p, 'rules'); await start(p); await p.goBack(); ok(await until(p, () => !document.querySelector('#showme')) && await clean(p) && await state(p) === sane, w + 'the browser\'s Back');
      await start(p); await p.selectOption('#showme select', '8'); await on(p, 'end'); await see(p); await p.click('.shm-x a[href*="auction-room"]'); ok(await on(p, 'up'), w + 'on to the managers\' tour'); await p.keyboard.press('Escape'); await until(p, () => !document.querySelector('#showme')); ok(await runs(p), w + 'and the clocks run after that one');
      // ---- a practice auction somebody left paused is used as it is, and one in its last players or over only replaced after a question
      await p.evaluate(() => DP.AU.act({ type: 'cm.pause' })); ok(await start(p) && await state(p) === sane, w + 'one that was left paused', await state(p)); await p.keyboard.press('Escape'); await until(p, () => !document.querySelector('#showme'));
      await p.evaluate(() => DP.AU.act({ type: 'cm.last', on: true, end: true })); const id = await p.evaluate(() => DP.AU.v.id); await K.go(p, 'rules'); S.no = true; S.asks.length = 0; await p.evaluate((h) => { location.hash = h; }, LINK); ok(await until(p, () => document.querySelector('dialog.ask')), w + 'the last players called: asked first'); await until(p, () => !document.querySelector('dialog.ask')); await sleep(400);
      ok(!(await step(p)) && await p.evaluate(() => DP.AU.v.id) === id, w + '"Not now" leaves it as it was'); S.no = false; await K.go(p, 'rules'); ok(await start(p) && await p.evaluate(() => DP.AU.v.id) !== id && await state(p) === sane, w + 'yes: a new one', await state(p)); await p.keyboard.press('Escape');
    }
    await S.ctx.close();
  }

  // ---- the ways in, and a device that knows nothing of the room
  if (want('ways')) {
    const A = '#main a[href="' + LINK + '"]';
    { const S = await dev({ w: 'quiet', quiet: true }), p = S.page; for (const q of ['commissioner around', 'run the auction', 'pause']) ok(!(await p.evaluate((q) => DP.jumpFind(q).some((x) => x.key === 'act:aurshowcm'), q)), 'a device without the room: the search box says nothing of it'); for (const r of ['tour', 'rules', 'home']) { await K.go(p, r); ok(!(await p.$('a[href*="auction-admin?show"]')), 'nor ' + r); } await S.ctx.close(); }
    for (const phone of [true, false]) {
      const w = phone ? 'ways in, phone: ' : 'ways in, laptop: ', S = await dev({ w, phone }), p = S.page; for (const r of ['auction-room', 'auction-admin']) { await K.go(p, r); ok(await p.locator(A).first().isVisible(), w + 'the way in on ' + r); }
      ok(await p.locator('#main a[href="#/auction-room?show=1"]').count() === 0, w + 'the Commissioner page offers the commissioner\'s'); for (const q of ['show the commissioner around', 'commissioner tour', 'run the auction']) ok(await p.evaluate((q) => (DP.jumpFind(q)[0] || {}).key === 'act:aurshowcm', q), w + 'the search box: ' + q);
      await p.locator(A).first().click(); ok(await on(p, 'rules'), w + 'pressed there'); await p.keyboard.press('Escape'); await until(p, () => !document.querySelector('#showme')); ok(await p.locator('.page-head').locator('a[href="' + LINK + '"]').isVisible(), w + 'and a button at the top of the Commissioner page'); await p.locator('.page-head a[href="' + LINK + '"]').click(); ok(await on(p, 'rules'), w + 'which starts it again'); await S.ctx.close();
    }
    const S = await dev({ w: 'no team', team: null, phone: true }), p = S.page; await p.evaluate((h) => { location.hash = h; }, LINK); ok(await until(p, () => document.querySelector('#picker-bg.open')), 'no team picked: the picker first'); await p.click('#picker-teams button >> nth=3'); ok(await on(p, 'rules'), 'and then the tour'); await S.ctx.close();
  }

  // ---- signed in to a real auction: a manager on a phone, the commissioner on a laptop
  if (want('real')) {
    const R = await TK.server(B, PORT), { cm, sent, asked } = R; { const x = await cm.evaluate((t) => { const x = Object.values(DP.AU.pool)[0]; return DP.AU.act({ type: 'cm.nominate', pid: x.id, team: t, amt: 100 }).then((r) => r.err || DP.AU.v.lots.length); }, R.teams[1][0]); ok(x === 1, 'somebody is up in it', x); }
    await cm.evaluate(() => { location.hash = '#/auction-admin'; }); await cm.waitForSelector('[data-npw], .aur-tadm'); await sleep(400); { const N = await names(cm); for (const q of REAL.slice(1)) ok(has(N, q), 'a real auction: “' + q + '” is on the commissioner\'s page', N.slice(-60)); ok(await cm.locator('.page-head a[href="' + LINK + '"]').isVisible(), 'and the button for the tour at its top'); }
    await R.act({ type: 'cm.settings', patch: { openSecs: 86400 } }); await sleep(500); ok(has(await names(cm), REAL[0]), 'a slow one: “' + REAL[0] + '” is on it');
    for (const phone of [true, false]) {
      const w = phone ? 'a manager, phone: ' : 'the commissioner, laptop: ', p = phone ? await R.manager(true, R.teams[0]) : cm, who = () => R.who(p), was = await who(), log = await cm.evaluate(() => DP.AU.v.seq), whole = () => cm.evaluate(() => JSON.stringify([DP.AU.v.status, DP.AU.v.paused, DP.AU.v.lots.map((l) => [l.id, l.bid, l.ends])])), auction = await whole();
      R.yes(false); asked.length = 0; await p.evaluate(() => { location.hash = '#/rules'; }); await sleep(300); await p.evaluate((h) => { location.hash = h; }, LINK); for (let i = 0; i < 80 && !asked.length; i++) await sleep(100); await sleep(700); ok(/practice auction/.test(asked[0] || '') && asked.length === 1, w + 'asked first', asked); ok(!(await step(p)) && await who() === was, w + '"Not now" leaves everything as it was', [was, await who()]);
      R.yes(true); sent.length = 0; await p.evaluate(() => { location.hash = '#/rules'; }); await sleep(300); ok(await start(p), w + 'yes: it starts'); ok(/^practice/.test(await who()), w + 'in the practice room', await who()); { const N = await names(p); ok(!REAL.some((q) => has(N, q)) && has(N, 'Throw away this practice auction'), w + 'with nothing of the real one on the page', N.slice(-20)); }
      await p.click('#showme [data-a=next]'); await on(p, 'pause'); await see(p); ok(await press(p, '[data-cm=pause]') && await head(p, 'It\'s paused'), w + 'a pause counts there'); await see(p); await press(p, '[data-cm=resume]'); ok(await head(p, 'It runs again'), w + 'and going on');
      while (await step(p) !== 'end') { const k = await step(p); await p.click('#showme [data-a=next]'); await until(p, (k) => DP.showStep() !== k, k); } const s = await see(p); good(w, s); ok(/back to the real auction/.test(s.t), w + 'the last step says where Done leads', s); await shot(p, 'real-' + (phone ? 'phone' : 'laptop')); await p.click('#showme [data-a=done]');
      ok(await until(p, () => DP.AU.live === 'live') && await who() === was && await clean(p), w + 'Done: back, signed in as before', [was, await who()]); { let N = [], there = () => !has(N, 'Throw away this practice auction') && has(N, 'Server') === !phone; for (let i = 0; i < 25; i++) { N = await names(p); if (there()) break; await sleep(200); } ok(there(), w + 'on the page of the real one', N.slice(-20)); } await p.evaluate(() => { location.hash = '#/rules'; }); await sleep(300); await start(p); await p.keyboard.press('Escape'); ok(await until(p, () => DP.AU.live === 'live') && await who() === was, w + 'Escape as well');
      await p.evaluate(() => { location.hash = '#/rules'; }); await sleep(300); await start(p); await p.evaluate(() => { location.hash = '#/standings'; }); ok(await until(p, () => !document.querySelector('#showme')) && await until(p, () => DP.AU.conn.mode === 'server'), w + 'and leaving by a link', await who()); await until(p, () => DP.AU.live === 'live');
      ok(!sent.some((x) => /\/api\/act/.test(x)) && await cm.evaluate(() => DP.AU.v.seq) === log && await whole() === auction, w + 'nothing pressed in the tour went to the real auction', [sent, log, await cm.evaluate(() => DP.AU.v.seq), auction, await whole()]);
      await start(p); await p.selectOption('#showme select', '8'); await on(p, 'end'); await see(p); await p.click('#showme [data-a=stay]'); await sleep(500); ok(await clean(p) && /^practice/.test(await who()) && await runs(p), w + '"Go on practicing" stays'); await p.locator('[data-auback]').first().click(); ok(await until(p, () => DP.AU.live === 'live') && await who() === was, w + 'with the way back at the top'); if (phone) await p.context().close();
    }
    // what stands there once it's over
    await R.act({ type: 'cm.end' }).catch(() => ''); await cm.evaluate(async () => { for (const l of DP.AU.v.lots.slice()) await DP.AU.act({ type: 'cm.void', lot: l.id }); return DP.AU.act({ type: 'cm.end' }); }); await until(cm, () => DP.AU.v.status === 'done'); await cm.evaluate(() => { location.hash = '#/auction-admin'; }); await sleep(800); const N = await names(cm); for (const q of LATER) ok(has(N, q), 'an auction that is over: “' + q + '” is on the page', N.slice(0, 30));
    await R.stop();
  }
  await TK.end(B);
})().catch(TK.stopped);
