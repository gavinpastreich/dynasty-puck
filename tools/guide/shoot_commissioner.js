// The steps of the commissioner's PDF (tools/guide/auction_commissioner.html), done exactly as it says them, and its pictures.
//   node tools/guide/shoot_commissioner.js <outdir>        on a phone-size screen, with pictures, then on a laptop-size one without
//   ... --only=phone | --only=laptop                       one of the two
//   ... --url=https://gavinpastreich.github.io/dynasty-puck/staging/     the published test site instead of this folder
// PORT=8963 by default; needs Playwright (PW_PATH to point at it). It plays a whole practice auction (about 6 minutes each):
// every button the PDF names is pressed by its name, and a step that doesn't do what the PDF says stops the script.
const { chromium } = require(process.env.PW_PATH || 'playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '../..'), arg = (k) => (process.argv.find((a) => a.startsWith('--' + k + '=')) || '').split('=').slice(1).join('=');
const OUT = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || 'shots'), PORT = +process.env.PORT || 8963, SUB = '/dynasty-puck/staging/', LINK = '#/auction-setup?practice=1';
const URL0 = arg('url') || 'http://localhost:' + PORT + SUB, TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/json' };
const PRICES = require('../test/auction_bots').prices();
const need = (c, m) => { if (!c) throw new Error(m); };

async function walk(browser, wide) {
  const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'block', timezoneId: 'America/New_York', acceptDownloads: true }, wide ? { viewport: { width: 1280, height: 800 } } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }));
  const pg = await ctx.newPage(), errs = []; pg.setDefaultTimeout(15000); pg.on('pageerror', (e) => errs.push(e.message));
  await ctx.addInitScript(() => { let s = 20270701; Math.random = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; });   // (the computer's teams bid alike each time)
  const t0 = Date.now(), step = (x) => console.log((wide ? 'laptop ' : 'phone  ') + String(Math.round((Date.now() - t0) / 1000)).padStart(4) + ' s  ' + x), wait = (ms) => pg.waitForTimeout(ms);
  const box = () => pg.locator('dialog[open], #modal-bg:visible').last();
  // a button or a link by the name on it, as somebody reading would look for it
  const tap = async (name, where) => { const re = name instanceof RegExp ? name : new RegExp('^\\W*' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\W*$'); await (where || pg).locator('button:visible, a:visible, [role=button]:visible').filter({ hasText: re }).last().click(); await wait(500); };
  const bar = async (name) => { await pg.locator('a[href^="#/auction-room?s="]:visible').filter({ hasText: new RegExp('^\\W*' + name + '\\W*\\d*\\W*$') }).last().click(); await wait(600); };   // (the phone's row at the bottom; its names carry a number)
  const page = async (name) => { if (wide) await pg.locator(await wait(500).then(() => st(() => document.body.classList.contains('inroom'))) ? '.adr-top a:visible' : 'nav a:visible, aside a:visible').filter({ hasText: new RegExp('^\\W*' + name + '\\W*$') }).first().click(); else { const L = await pg.locator('button:visible, a:visible').filter({ hasText: /^\W*More\W*$/ }).all(), y = await Promise.all(L.map(async (e) => (await e.boundingBox() || { y: -1 }).y)); await L[y.indexOf(Math.max(...y))].click(); await wait(700); await pg.locator('nav a:visible').filter({ hasText: new RegExp('^\\W*' + name + '\\W*$') }).first().click(); } await wait(900); };   // (phone: More, then its name; laptop: the menu on the left, in the room the bar above the players)
  const st = (fn, a) => pg.evaluate(fn, a), until = (fn, a, ms) => pg.waitForFunction(fn, a, { timeout: ms || 15000 });
  const shot = async (sel, name, h, y0, pad) => {
    if (wide) return;
    const el = typeof sel === 'string' ? pg.locator(sel).first() : sel, g = pad || 0;
    const modal = await el.evaluate((e) => { const m = !!e.closest('dialog, #modal-bg'); document.querySelectorAll('body *').forEach((x) => { const p = getComputedStyle(x).position; if (p === 'sticky') x.style.position = 'static'; else if (p === 'fixed' && !(m && (x.contains(e) || e.contains(x)))) { x.dataset.v = 1; x.style.visibility = 'hidden'; } }); if (document.activeElement) document.activeElement.blur(); return m; });
    if (!modal) await el.evaluate((e) => window.scrollBy(0, e.getBoundingClientRect().top - 60)); await wait(300);
    const b = await el.evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }), y = Math.max(0, b.y + (y0 || 0) - g), x = Math.max(0, b.x - g);
    const c = { x, y, width: Math.min(b.w + 2 * g, 390 - x), height: Math.min(Math.min(b.h - (y0 || 0), h || 1e5) + 2 * g, 844 - y) };
    await pg.screenshot({ path: path.join(OUT, name + '.png'), clip: c });
    await pg.evaluate(() => document.querySelectorAll('[data-v]').forEach((e) => { e.style.visibility = ''; delete e.dataset.v; }));
    console.log('       shot', name, Math.round(c.width) + 'x' + Math.round(c.height));
  };
  const clearSticky = () => pg.evaluate(() => document.querySelectorAll('[style*="position: static"]').forEach((e) => { e.style.position = ''; }));

  try {
    // ---- 1  start
    await pg.goto(URL0 + LINK, { timeout: 60000 }); await pg.waitForSelector('#aur-pf', { timeout: 60000 }); await wait(1200);
    need(await pg.locator('#aur-pf').evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight - 200; }), 'the link opens with the practice room in sight');
    if (!wide) { fs.writeFileSync(path.join(OUT, 'qr.svg'), await st((u) => DP.qr(u), 'https://gavinpastreich.github.io/dynasty-puck/staging/'.replace(process.env.DP_LIVE ? /staging\/$/ : /$^/, '') + LINK)); }
    await shot('#aur-pr0', 'start', 0, await pg.locator('#aur-pr0 label').filter({ hasText: 'Play as' }).first().evaluate((e) => e.getBoundingClientRect().top - document.querySelector('#aur-pr0').getBoundingClientRect().top - 12));   // (from "Play as" on)
    await tap('Start a practice auction'); await until(() => DP.AU.v && DP.AU.v.status === 'live' && /auction-room/.test(location.hash)); step('the practice auction is open');
    // (the rules as the real room sets them up from HQ, and the practice room's own clocks)
    if (!wide) fs.writeFileSync(path.join(OUT, 'facts.json'), JSON.stringify(await st(() => Object.assign({ practice: [DP.AU.v.settings.openSecs, DP.AU.v.settings.extSecs] }, DP.AU.hqSetup({ noPool: 1 }).settings, {
      // question 21: the players it is about, and the one the text takes as its example
      rfa21: ((L) => { const x = L.find((c) => /Edvinsson/.test(c.n)) || L[0]; return { n: x.n, salary: x.sal / 100, opts: x.opts, names: L.map((c) => c.n) }; })(DP.AU.hqSetup().calls.filter((c) => c.kind === 'rfa')) }))));
    // ---- 2  one of your own free agents, with a max
    const me = await st(() => DP.AU.me().t), P = await st(([t, V]) => { const L = Object.values(DP.AU.pool).filter((p) => p.htd === t).sort((a, b) => V[b.id] - V[a.id]), g = L.filter((p) => V[p.id] >= 150 && V[p.id] <= 280)[0] || L[0]; return { id: g.id, n: g.n, v: V[g.id] }; }, [me, PRICES]);   // (the room itself knows no estimates)
    const max = (Math.ceil(P.v / 50) * 0.5 + 1).toFixed(1);
    if (!wide) await bar('Nominate');
    await tap('Yours', pg.locator('#aur-nomb')); need(await pg.locator('#aur-nom button:visible', { hasText: /^\s*Nominate\s*$/ }).count() > 0, 'Yours lists players');
    need(!(await pg.locator('#aur-nom').innerText()).split('\n').some((l) => /^\W*\S.* would pay 10% less/.test(l)), 'Yours: nobody with another team\'s discount');
    const row = pg.locator('#aur-nom').locator('li, div').filter({ hasText: P.n }).filter({ has: pg.locator('button') }).last();
    need((wide ? /\byou\b/ : /Hometown discount: you'd pay 10% less/).test(await row.innerText()), 'the green line by your own player: ' + (await row.innerText()));
    await tap('Nominate', row); await box().getByLabel('Your max').fill(max); await wait(300);
    const say = await box().innerText(); need(/you pay \$/.test(say) && /cap space left after it/.test(say) && /\d yrs? through/.test(say), 'the box says years, price and cap left: ' + say);
    const top = await st(() => { const e = [...document.querySelectorAll('main *')].filter((x) => x.offsetHeight && /^Can bid up to \$[\d.]+M$/.test(x.innerText.trim())).pop(); return +/\$([\d.]+)M/.exec(e.innerText)[1]; }), can = +/You can bid up to \$([\d.]+)M/.exec(say)[1]; need(can > top, 'he can be bid higher than the line at the top: $' + can + 'M, there $' + top + 'M');
    await shot(pg.locator('#modal-bg > *').last(), 'nominate'); await clearSticky();
    await tap('Put him up'); await until((id) => DP.AU.v.lots.some((l) => l.pid === id), P.id); step(P.n + ' is up, max $' + max + 'M (HQ estimate $' + P.v / 100 + 'M)');
    // ---- 3  the max answers by itself
    if (!wide) await bar('Players');
    await until((id) => { const l = DP.AU.v.lots.find((x) => x.pid === id); return l && l.n >= 3; }, P.id, 90000);
    const LOT = wide ? '.adr-lot:visible' : '.aur-lot:visible', card = pg.locator(LOT).filter({ hasText: P.n }).first(); need(/You lead/.test(await card.innerText()) && (wide ? /Max \$/ : /Your max: \$/).test(await card.innerText()), 'you lead, and the card shows your max'); step('outbid and answered: ' + (await card.innerText()).replace(/\s+/g, ' ').slice(0, 120));
    // ---- 4  more than the cap allows
    const others = pg.locator(LOT).filter({ hasNotText: P.n }), plain = others.filter({ hasNotText: 'you\'d pay' }), other = (await plain.count() ? plain : others).first();   // (one without a discount of your own: the shorter answer)
    {
      if (wide) await other.click({ position: { x: 60, y: 45 } }); else await tap('Max or other bid', other); await wait(300); await box().locator('input').first().fill('60'); await wait(400);
      need(/The most you can bid on him is \$/.test(await box().innerText()) && await box().locator('button', { hasText: 'Bid $60.0M now' }).isDisabled(), 'the room says no: ' + await box().innerText());
      if (!wide) await shot(pg.locator('#modal-bg > *').last(), 'refused', await st(() => { const m = document.querySelector('#modal-bg').lastElementChild, w = [...m.querySelectorAll('*')].filter((e) => /The most you can bid on him/.test(e.textContent)).pop(); return w.getBoundingClientRect().bottom - m.getBoundingClientRect().top + 10; })); await clearSticky();   // (down to the end of the reason)
      await pg.locator('#modal-close').click(); await wait(400); need(!await st(() => document.querySelector('#modal-bg').classList.contains('open')), 'the ✕ closes it');
    }
    step('a $60M bid refused');
    if (!wide) {   // (the room as it stands: the money line, the players; the one-time notes above them are left out)
      await st(() => { document.activeElement.blur(); scrollTo(0, 0); [...document.querySelectorAll('main .card, main details, main div')].filter((e) => /^\s*(Hear it when you|Things to try)/.test(e.innerText || '') && e.offsetHeight && e.offsetHeight < 200).forEach((e) => { e.style.display = 'none'; }); }); await wait(400);
      const y = (await pg.locator('main').getByText('Can bid up to').locator('visible=true').first().boundingBox()).y - 9; await pg.screenshot({ path: path.join(OUT, 'room.png'), clip: { x: 0, y: y, width: 390, height: 844 - y } }); console.log('       shot room 390x' + Math.round(844 - y));
    }
    // ---- called away: the page closed for twenty seconds (it waits from fifteen on), then Go on
    if (!wide) { const at = pg.url(); await pg.goto('about:blank'); await wait(20000); await pg.goto(at); await until(() => DP.AU && DP.AU.v && !!DP.AU.v.paused, null, 60000); need(/Paused while you were away/.test(await pg.locator('main').innerText()), 'it says it waited'); await tap('Go on'); await until(() => !DP.AU.v.paused); step('closed for twenty seconds, then Go on'); }
    // ---- 5  the commissioner: pause (with enough players up for a list of results, however fast this ran)
    await until(() => DP.AU.v.lots.length >= 4, null, 90000); await page('Commissioner'); await until(() => /auction-admin/.test(location.hash)); await tap('Pause'); await tap('Pause', box()); await until(() => !!DP.AU.v.paused); step('paused');
    if (!wide) {   // (the bar that stays at the top, the row of buttons and the first card, as they stand)
      need(await pg.locator('.aur-cjump button', { hasText: 'Players up' }).isVisible(), 'the row of buttons on a phone'); await wait(5000);
      const a = await pg.locator('.aur-cjump').boundingBox(), b = await pg.locator('#aur-cs').boundingBox(), y = a.y - 58; await pg.screenshot({ path: path.join(OUT, 'pause.png'), clip: { x: 0, y: y, width: 390, height: b.y + 98 - y } }); console.log('       shot pause');
      await pg.locator('#aur-ct').scrollIntoViewIfNeeded(); await wait(300); need(await pg.locator('button:visible', { hasText: 'Resume' }).evaluateAll((L) => L.some((e) => { const q = e.getBoundingClientRect(); return q.top >= 0 && q.bottom < 200; })), 'Pause and Resume stay at the top of the screen on a phone'); await st(() => scrollTo(0, 0)); await wait(300);
    }
    // ---- 6  the clocks
    await tap('Change the clocks'); await box().locator('input').first().fill('5'); await tap('Save the clocks'); await until(() => DP.AU.v.settings.openSecs === 300); step('clocks changed to 5 minutes');
    // ---- 7  take back a bid
    const part = async (name) => { if (!wide) { if (await st(() => scrollY > 300)) await tap('↑ Top'); await until(() => scrollY < 100); await wait(200); await pg.locator('.aur-cjump button').filter({ hasText: new RegExp('^' + name + '$') }).click(); await wait(900); need(await pg.locator('h2:visible').filter({ hasText: name }).first().evaluate((e) => { const q = e.getBoundingClientRect(); return q.top >= 0 && q.top < 420; }), 'the button ' + name + ' goes there'); } };
    if (wide) need(await pg.locator('h2:visible').filter({ hasText: /^Players up/ }).isVisible(), 'Players up on a laptop'); await part('Players up'); const was = await st((id) => DP.AU.v.lots.find((l) => l.pid === id).bid, P.id), mine = pg.locator('#aur-cl li').filter({ hasText: P.n }).first();
    await shot(mine, 'undo', 0, 0, 8); await clearSticky();
    await tap('Undo last bid', mine); await tap('Undo it', box()); await until((a) => DP.AU.v.lots.find((l) => l.pid === a[0]).bid < a[1], [P.id, was]); step('a bid taken back');
    // (it stays on record: the number of bids on his card)
    await page('Room'); await until(() => /auction-room/.test(location.hash)); const c2 = pg.locator(LOT).filter({ hasText: P.n }).first(); if (wide) await c2.click({ position: { x: 60, y: 45 } }); else await tap(/^\s*\d+ bids?\s*$/, c2); await wait(400); need(/\(undone\)/.test(await box().innerText()), 'the history on his card has the undone bid: ' + (await box().innerText()).slice(0, 400)); step('his bids: ' + (await box().innerText()).replace(/\s+/g, ' ').slice(0, 160)); await pg.keyboard.press('Escape'); await wait(300); await page('Commissioner'); await until(() => /auction-admin/.test(location.hash));
    // ---- 8  a sale by hand, then corrected
    await part('Enter a sale'); const S = await st(([t, V]) => { const v = DP.AU.v, up = v.lots.map((l) => l.pid), p = Object.values(DP.AU.pool).filter((x) => x.htd && x.htd !== t && up.indexOf(x.id) < 0 && V[x.id] >= 200).sort((a, b) => V[a.id] - V[b.id])[0], T = v.teams.filter((x) => x.t !== t && x.t !== p.htd); return { n: p.n, h: p.htd, htd: v.teams.find((x) => x.t === p.htd).name, t: T[0].t, to: T[0].name }; }, [me, PRICES]), f = pg.locator('#aur-assign');
    await pg.getByPlaceholder('Find a player in the pool').fill(S.n.split(' ').pop()); await wait(600); const opt = await f.locator('select[name=pid] option').evaluateAll((L, n) => L.filter((o) => o.text.indexOf(n) === 0).map((o) => o.value)[0], S.n); await f.locator('select[name=pid]').selectOption(opt);
    await f.locator('select[name=team]').selectOption(S.t); await f.getByLabel('Price or opening bid').fill('4.0');
    await tap('Enter the sale'); need(/He's sold right away/.test(await box().innerText()), 'the question before a sale'); await tap('Enter the sale', box()); await until(() => DP.AU.v.done.length > 0); step(S.n + ' sold to ' + S.to + ' by hand');
    await part('Sales'); const sold = pg.locator('#aur-cd li').filter({ hasText: S.n }).first(); await tap('Correct the sale', sold); await box().locator('select').first().selectOption(S.h); await tap('Save', box()); await until((n) => /\$/.test(document.querySelector('#aur-cd').innerText) && document.querySelector('#aur-cd').innerText.indexOf(n) >= 0, S.htd); step('corrected: he went to ' + S.htd);
    // ---- 8b  a trade between two teams, with both caps before and after
    await part('Teams'); await pg.locator('#aur-trd > summary').click(); await wait(400); need(await pg.locator('#aur-trf').isVisible(), 'the form for a trade');
    const X = await st((t) => { const A = DPA, S = DP.AU.state(); return DP.AU.v.teams.filter((x) => x.t !== t && x.money > 1500 && x.spotsLeft > 2).map((x) => ({ t: x.t, p: (A.tradable(S, x.t).filter((y) => y.sp && y.a > 100 && !A.call(S, y.p)).sort((a, b) => a.a - b.a)[0] || {}).p })).filter((x) => x.p).slice(0, 2); }, me); need(X.length === 2, 'two teams that can trade');
    for (const i of [0, 1]) await pg.locator('#aur-trf [data-tr="t"][data-i="' + i + '"]').selectOption(X[i].t);
    for (const i of [0, 1]) await pg.locator('#aur-trf [data-tr="p"][data-i="' + i + '"]').selectOption(X[i].p);
    await wait(300); const both = (await pg.locator('#aur-trp').innerText()).replace(/\s+/g, ' '); need((both.match(/\$[\d.]+M → \$[\d.]+M/g) || []).length >= 2, 'both teams\' cap space before and after: ' + both);
    await tap('Enter the trade'); await until(() => DPA.tradesOn(DP.AU.state()).length === 1); step('a trade entered: ' + both.slice(0, 200));
    // ---- 9  finish
    await tap('Last players'); await tap('Call the last players'); await until(() => !!DP.AU.v.last); await tap('Resume'); await tap('Resume', box()); await until(() => !DP.AU.v.paused); const nUp = await st(() => DP.AU.v.lots.length), tr = Date.now(); step('last players, clocks on again, ' + nUp + ' up');
    await until(() => DP.AU.v.status === 'done', null, 6e5); step('over by itself after ' + Math.round((Date.now() - tr) / 1000) + ' s');
    // ---- 10  the results
    await page('Results'); await until(() => /auction-results/.test(location.hash)); const res = await pg.locator('main').innerText(); need(/players sold for/.test(res) && /Enter on Fantrax/.test(res), 'Results lists the sales and what to enter on Fantrax');
    await shot(pg.locator('#aur-rs .card').first(), 'results', await st(() => { const t = document.querySelector('#aur-rs .card'), y = t.getBoundingClientRect().top, b = [...t.querySelectorAll('tbody tr')].map((e) => e.getBoundingClientRect().bottom - y).filter((x) => x < 340); return b[b.length - 1]; })); await clearSticky();   // (whole rows)
    if (!wide) await st(() => scrollTo(0, 0));
    await tap('How it went'); await until(() => /auction-recap/.test(location.hash)); await tap('Every bid'); await until(() => /auction-log/.test(location.hash) && document.querySelectorAll('#aur-lt li').length > 10); await tap('Who won whom'); await until(() => /auction-results/.test(location.hash)); await wait(600); step('How it went, Every bid, Who won whom');
    const inView = (re) => until((r) => [...document.querySelectorAll('#aur-rs h2, .aur-noprint h2, h2')].some((h) => { const b = h.getBoundingClientRect(); return new RegExp(r).test(h.textContent) && b.height && b.top > 0 && b.top < innerHeight; }), re);
    await tap('Enter on Fantrax'); await inView('^Enter on Fantrax'); const eText = await pg.locator('#aur-ent').innerText(); need(/\d+ bought here and \d+ kept in a contract call/.test(eText) && /Then the trades/.test(eText), 'the list counts bought and kept players apart, and has the trade: ' + eText.slice(0, 700)); await st(() => scrollTo(0, 0)); await tap('Downloads and the sheet copy'); await inView('^Downloads'); step('the two buttons go to the Fantrax list and the downloads');
    const [dl] = await Promise.all([pg.waitForEvent('download'), tap('Results CSV')]), csv = fs.readFileSync(await dl.path(), 'utf8'); need(csv.split('\n').length > 5 && /Winning bid/.test(csv), 'the results file has the sales'); step('results file: ' + dl.suggestedFilename() + ', ' + (csv.trim().split('\n').length - 1) + ' sales');
    // ---- 11  once more, with contract calls
    await pg.goto(URL0 + LINK); await pg.waitForSelector('#aur-pcalls'); await wait(800); await pg.locator('label', { hasText: 'Make my contract calls first' }).click(); need(await pg.locator('#aur-pcalls').isChecked(), 'the box is ticked'); await tap('Start a new practice auction'); await tap('Start over', box());
    await until(() => /auction-calls/.test(location.hash) && DP.AU.v && DP.AU.v.status === 'setup'); need(/Let go/.test(await pg.locator('main').innerText()), 'a player to keep or let go'); await shot('.aur-call', 'calls', 420); await clearSticky();
    await tap('Let go', pg.locator('.aur-call').first()); await tap(/^Open the practice auction$/); await wait(600); if (await pg.locator('dialog[open]').count()) await box().locator('button.primary, button.danger').first().click(); await until(() => DP.AU.v.status === 'live'); step('contract calls, then open');
    await page('Commissioner'); await tap('Throw away this practice auction'); await wait(500); if (await pg.locator('dialog[open]').count()) await box().locator('button').first().click(); await wait(800); need(!(await st(() => DP.U.store.get('aur_practice', null))), 'thrown away'); step('thrown away');
    // ---- 12  the other looks (page 4), as somebody who has no team picked
    await pg.goto(URL0 + '#/try-rooms?all=1'); await pg.waitForSelector('.rm-card'); const kinds = await pg.locator('.rm-card').count(), rooms = await st(() => DP.rooms.list.filter((r) => /^(list|chat|stage)$/.test(r.k)).length); need(rooms === 3, 'a plain list, a group chat and one player at a time are among them');
    for (const [i, press] of [[1, 'Start'], [2, 'Just tell us what you think']]) {
      await pg.locator('.rm-card').nth(i).click(); await pg.waitForSelector('#rm-task button'); await wait(500); await tap(press, pg.locator('#rm-task'));
      for (let k = 0; k < 5 && press === 'Start'; k++) { await tap("I can't find it", pg.locator('#rm-task')); await tap(k < 4 ? 'Next' : 'Three short questions', pg.locator('#rm-task')); }
      need(await pg.locator('#rm-form legend, #rm-form > label').count() === 3, 'three questions'); await pg.locator('#rm-form label', { hasText: '4' }).first().click(); await pg.locator('#rm-form label', { hasText: /^\s*Maybe/ }).click(); await tap('Save', pg.locator('#rm-form')); await tap('All rooms and my answers'); await pg.waitForSelector('#rm-copy');
    }
    await tap('Copy my answers'); need((await pg.locator('.rm-txt').innerText()).split('\n').length >= 3, 'both rooms are in the answers'); if (!wide) { const F = path.join(OUT, 'facts.json'); fs.writeFileSync(F, JSON.stringify(Object.assign(JSON.parse(fs.readFileSync(F, 'utf8')), { rooms: kinds }))); } step(kinds + ' other looks, two tried, the answers copied');
    need(!errs.length, 'errors on the page: ' + errs.join(' | '));
  } catch (e) { await pg.screenshot({ path: path.join(OUT, 'stopped.png') }).catch(() => {}); e.message = (wide ? 'laptop: ' : 'phone: ') + e.message + '  (stopped.png shows where)'; throw e; }
  await ctx.close();
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = arg('url') ? null : http.createServer((q, r) => {
    const f = path.join(REPO, decodeURIComponent(q.url.split('?')[0]).replace(SUB, '/').replace(/\/$/, '/index.html'));
    fs.readFile(f.startsWith(REPO) ? f : '', (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); r.end(e ? '' : b); });
  }).listen(PORT);
  const px = /^https:/.test(arg('url')) && (process.env.HTTPS_PROXY || process.env.https_proxy), browser = await chromium.launch(px ? { proxy: { server: px } } : {});
  try { if (arg('only') !== 'laptop') await walk(browser, false); if (arg('only') !== 'phone') await walk(browser, true); console.log('every step of the PDF works as written'); } finally { await browser.close(); if (srv) srv.close(); }
})().catch((e) => { console.error('FAIL ' + e.message); process.exit(1); });
