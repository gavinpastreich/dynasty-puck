// "Rooms to try" (assets/js/pages-rooms.js, rooms-kinds.js), about a minute:
//   node tools/test/rooms_check.js        needs Playwright
// Every room, on a laptop and on a phone: it opens, nothing is wider than the screen, no price or value of the site's models is in
// it, a bid goes through and adds the time the rules say, the bid box says no when it has to, a player can be put up, the clocks
// run. Then the things to do from the first to the last, the answers as text and read back, full screen, and typing in the chat room.
const K = require('./page_kit.js');
let n = 0, fails = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 500)); } };
const BAD = /project(ed|ion)|estimate|worth \$|market value|\bWAR\b|dynasty value|\bADP\b|\bNaN\b|undefined|\[object|Infinity/i;
(async () => {
  for (const phone of [false, true]) {
    const S = await K.open({ phone, team: 'ROO', first: 'try-rooms', ...(phone ? {} : { size: { width: 1366, height: 768 } }) }), { page, errs, browser } = S, dev = phone ? 'phone' : 'laptop';
    await K.go(page, 'try-rooms', 30000); await page.waitForSelector('.rm-card');
    const rooms = await page.evaluate(() => DP.rooms.list.map((r) => [r.k, r.n, !!r.tasks])), over = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok(rooms.length >= 12 && new Set(rooms.map((r) => r[0])).size === rooms.length && await page.locator('.rm-card').count() === rooms.length, dev + ': a card for every room', rooms.length); ok(await over() <= 0, dev + ': the gallery fits', await over());
    await page.click('.rm-for a:has-text("On a phone"), .rm-for button:has-text("On a phone")'); await page.waitForTimeout(150); const few = await page.locator('.rm-card').count(); ok(few > 0 && few < rooms.length, dev + ': the filter shows fewer', few);
    const st = (f, a) => page.evaluate(([f, a]) => { const X = DP.rooms.state(), c = DP.rooms.c; return new Function('X', 'c', 'a', 'return ' + f)(X, c, a); }, [f, a]);
    for (const [k, name, watch] of rooms) {
      const at = dev + ', ' + name; await page.evaluate((k) => { location.hash = '#/try-rooms?r=' + k; }, k); await page.waitForSelector('.rk-' + k); await page.evaluate(() => { document.querySelector('.rm-set').open = true; }); await page.click('#rm-again'); await page.waitForTimeout(120);   // (a fresh auction: the bids of the room before took the money)
      ok(await over() <= 0, at + ': nothing wider than the screen', await over());
      const t = await page.evaluate(() => document.querySelector('#main').innerText); ok(!BAD.test(t.replace(/projections are estimates, not facts/, '')), at + ': no value or price of the models', (BAD.exec(t) || [])[0]);
      const mute = await page.evaluate(() => [...document.querySelectorAll('.rm button, .rm a, .rm select')].filter((b) => b.offsetParent && !(b.textContent || b.getAttribute('aria-label') || b.value || '').trim()).map((b) => b.outerHTML.slice(0, 160))); ok(!mute.length, at + ': every button says something', mute);
      const c0 = await page.locator('.rm [data-end]').first().innerText(); await page.waitForTimeout(1300); ok(c0 !== await page.locator('.rm [data-end]').first().innerText(), at + ': the clock runs', c0);
      if (watch) { ok(await page.locator('.rm [data-bid]').count() === 0, at + ': nothing to press'); continue; }
      // one tap bids: on the first player who is not yours. (Another team's max can answer at once: then it's written down, and he goes up.)
      const b = await page.evaluate(() => { const e = [...document.querySelectorAll('.rm [data-bid], .rm [data-amt]')].filter((x) => x.offsetParent)[0]; if (!e) return null; const X = DP.rooms.state(), id = e.dataset.bid || e.dataset.id, L = X.S.lots.find((l) => l.id === id), was = { bid: L.bid, ends: L.ends }; e.click(); const N = X.S.lots.find((l) => l.id === id), mine = X.S.log.filter((x) => x.l === id && x.t === X.me && x.k === 'bid').pop(), i = X.S.log.indexOf(mine);
        return { was, mine: mine && mine.a, fresh: i >= 0 && X.S.log.length - i < 4, by: N.by === X.me, bid: N.bid, left: Math.round((N.ends - DP.rooms.c.now()) / 1000), had: Math.round((was.ends - DP.rooms.c.now()) / 1000), least: X.S.settings.resetSecs || X.S.settings.bidSecs }; });
      ok(b && b.fresh && b.mine > b.was.bid && (b.by || b.bid > b.mine) && b.left >= Math.min(b.had, 1) && b.left >= b.had - 1, at + ': one tap bids', b);
      // another amount: the box says what it costs, and no to too much
      const box = await page.evaluate(() => { const e = [...document.querySelectorAll('.rm [data-more]')].filter((x) => x.offsetParent)[0]; if (!e) return 0; e.click(); return 1; });
      if (box) {
        await page.waitForSelector('#rm-amt'); await page.fill('#rm-amt', '99'); ok(/More than you can bid/.test(await page.innerText('#rm-tell')) && await page.isDisabled('[data-say=max]'), at + ': 99 million is too much, and it says how much isn\'t');
        await page.fill('#rm-amt', '3.2'); const mt = await page.innerText('#rm-tell'); ok(/\$3\.2M/.test(mt) && /2 years/.test(mt) && /left for/.test(mt), at + ': 3.2 is two years, and what would be left', mt); ok(await over() <= 0, at + ': the box fits'); await page.keyboard.press('Escape'); await page.waitForTimeout(80);
      } else ok(false, at + ': another amount');
      // put a player up (when one is left to put up)
      const can = await st('c.noms()'), put = await page.evaluate(() => { const e = [...document.querySelectorAll('.rm [data-put]')].filter((x) => x.offsetParent)[0]; if (!e) return 0; e.click(); return 1; });
      ok(put, at + ': a button to put a player up');
      if (put && can > 0) { await page.waitForSelector('#rm-find'); await page.fill('#rm-find', 'g'); const u = await st('X.S.lots.length'); await page.click('#rm-found [data-nompid] >> nth=0'); await page.waitForTimeout(80); ok(await st('X.S.lots.length') === u + 1 && await st('X.S.lots[X.S.lots.length-1].by===X.me'), at + ': put up, and you lead'); ok(!await page.evaluate(() => document.querySelector('#modal-bg').classList.contains('open')), at + ': the box is closed again'); }
    }
    if (phone) { const say = () => page.locator('#main .sub').isVisible(); const was = await say(); await page.click('.sub-more'); ok(!was && await say(), 'phone: what the room is for comes with "More"'); }
    // his card opened from the bid window takes its place: the room goes on under it, and the card stays
    await page.evaluate(() => { location.hash = '#/try-rooms?r=draft'; }); await page.waitForSelector('.rk-draft [data-more]');
    const card = await page.evaluate(async () => { const e = [...document.querySelectorAll('.rm [data-more]')].filter((x) => x.offsetParent)[0]; e.click(); await new Promise((r) => setTimeout(r, 200)); const a = document.querySelector('#modal-body h2 a, #modal-body h2 [data-pid]') || document.querySelector('#modal-body a'); if (!a) return ['no link']; const n = a.textContent; a.click(); await new Promise((r) => setTimeout(r, 400)); document.querySelector('#themebtn').click(); await new Promise((r) => setTimeout(r, 1300)); document.querySelector('#themebtn').click(); const b = document.querySelector('#modal-bg.open #modal-body'); const o = [n, !!b && !document.querySelector('#rm-amt') && b.innerText.indexOf(n.split(' ').pop()) >= 0, !!b && b.classList.contains('rm-box')]; DP.ui.closeModal(true); return o; });
    ok(card[1] && !card[2], (phone ? 'phone' : 'laptop') + ': his card over the bid window stays, and the room goes on', card);
    // the things to do, from the first to the last, in the draft room; then the questions
    await page.evaluate(() => { location.hash = '#/try-rooms?r=draft'; }); await page.waitForSelector('.rk-draft'); await page.evaluate(() => { document.querySelector('.rm-set').open = true; }); await page.click('#rm-again'); await page.waitForTimeout(100); await page.click('[data-t=go]');
    const right = () => page.evaluate(() => { const T = DP.rooms.state().task; return T.right[0]; }), ans = async () => { const r = await right(); await page.click('[data-ans="' + r.replace(/"/g, '\\"') + '"]'); };
    const wrong = await page.evaluate(() => { const T = DP.rooms.state().task, b = [...document.querySelectorAll('[data-ans]')].find((x) => x.dataset.ans !== T.right[0]); b.click(); return document.querySelector('#rm-task').innerText; }); ok(/Not that one/.test(wrong), dev + ': a wrong answer says so', wrong);
    await ans(); ok(/seconds/.test(await page.innerText('#rm-task')), dev + ': who closes next'); await page.click('[data-t=next]');
    await page.evaluate(() => [...document.querySelectorAll('.rm [data-bid]')].filter((x) => x.offsetParent)[0].click()); await page.waitForSelector('[data-t=next]', { timeout: 3000 }); await page.click('[data-t=next]');
    await ans(); await page.click('[data-t=next]');
    await page.waitForFunction(() => DP.rooms.state().hit, null, { timeout: 9000 }); await page.waitForSelector('[data-t=letgo]'); const hit = await st('({by: (X.S.lots.find((l) => l.id === X.hit.id) || {}).by, me: X.me})'); ok(hit.by && hit.by !== hit.me, dev + ': somebody outbids you', hit); await page.click('[data-t=letgo]'); await page.click('[data-t=next]');
    await page.evaluate(() => [...document.querySelectorAll('.rm [data-put]')].filter((x) => x.offsetParent)[0].click()); await page.waitForSelector('#rm-found [data-nompid]'); await page.click('#rm-found [data-nompid] >> nth=0'); await page.waitForSelector('[data-t=next]', { timeout: 3000 }); await page.click('[data-t=next]');
    await page.check('[name=rm-ease][value="4"]'); await page.check('[name=rm-use][value=yes]'); await page.fill('#rm-note', 'Liked the clock [big], "chat" was far away'); await page.click('#rm-form button[type=submit]'); ok(/Thanks/.test(await page.innerText('#rm-task')), dev + ': saved');
    await page.evaluate(() => { location.hash = '#/try-rooms'; }); await page.waitForSelector('#rm-who'); await page.fill('#rm-who', 'Tester'); await page.selectOption('#rm-fav', 'draft'); const txt = await page.innerText('.rm-txt');
    ok(/\(Tester\)/.test(txt) && new RegExp('Draft room \\[' + (phone ? 'phone' : 'computer') + ', easy 4/5, use it: yes, next \\d+s, bid \\d+s, rich \\d+s, back \\d+s, nom \\d+s\\] Liked').test(txt) && /My pick: Draft room/.test(txt), dev + ': the answers as text', txt);
    const sum = await page.evaluate((t) => { const r = DP.rooms.read('Hello all\n' + t + '\nsent from my phone\n' + t.replace('use it: yes', 'use it: no').replace(/back \d+s/, 'back not found')); return { who: r.who, d: r.by.draft }; }, txt);
    ok(sum.who === 2 && sum.d.n === 2 && sum.d.fav === 2 && sum.d.use.yes === 1 && sum.d.use.no === 1 && sum.d.x.back === 1 && sum.d.t.next.length === 2 && /^Liked the clock \[big\]/.test(sum.d.notes[0]), dev + ': two people\'s answers read back', sum);
    await page.evaluate(() => { document.querySelector('#rm-res').open = true; }); await page.fill('#rm-paste', txt + '\n' + txt); ok(/Draft room/.test(await page.innerText('#rm-sum')) && /2 people/.test(await page.innerText('#rm-sum')) && await over() <= 0, dev + ': everybody\'s answers as a table', await page.innerText('#rm-sum'));
    // the chat room understands what people type
    await page.evaluate(() => { location.hash = '#/try-rooms?r=chat'; }); await page.waitForSelector('.rk-chat'); await page.evaluate(() => { document.querySelector('.rm-set').open = true; }); await page.click('#rm-again'); await page.waitForTimeout(150);
    const who = await st('(function(){ var L = c.lots().filter(function (l) { return l.by !== X.me && c.can(l); })[2], w = c.P(L.pid).n.split(" ").pop(); return { id: L.id, w: w, a: (L.bid + 40) / 100 }; })()');
    await page.fill('.rm-say input', who.a + ' ' + who.w.toLowerCase()); await page.keyboard.press('Enter'); await page.waitForTimeout(150); ok(await st('(function(){ var L = X.S.lots.find(function (l) { return l.id === a.id; }); return X.S.log.some(function (x) { return x.l === a.id && x.t === X.me && x.k === "bid" && (x.a === Math.round(a.a * 100) || (L.by === X.me && L.bid === Math.round(a.a * 100))); }); })()', who), dev + ': "' + who.a + ' ' + who.w + '" is a bid (another team\'s max may answer it at once)', await st('X.S.log.filter(function (x) { return x.l === a.id; }).slice(-3)', who));
    await page.fill('.rm-say input', 'who is up'); await page.keyboard.press('Enter'); await page.waitForTimeout(150); ok(await page.locator('#rm-ans').innerText().then((x) => x.length > 40), dev + ': "who is up" is answered');
    // full screen: only the room, and the bars come back
    await page.click('#rm-full'); await page.waitForTimeout(250); ok(await page.evaluate(() => getComputedStyle(document.querySelector('.top')).display === 'none'), dev + ': full screen takes the bars away'); await page.click('#rm-full'); await page.waitForTimeout(250); ok(await page.evaluate(() => getComputedStyle(document.querySelector('.top')).display !== 'none'), dev + ': and brings them back');
    // one evening instead of 24 hours; another page and back
    await page.evaluate(() => { document.querySelector('.rm-set').open = true; }); await page.click('[data-kind=live]'); await page.waitForTimeout(300); ok(await st('X.S.settings.openSecs') < 600 && /t=live/.test(await page.evaluate(() => location.hash)), dev + ': the one-evening auction');
    await page.click('#rm-full'); await page.waitForTimeout(150); await page.evaluate(() => { location.hash = '#/standings'; }); await K.settle(page); await page.waitForTimeout(700); ok(await page.evaluate(() => !document.documentElement.classList.contains('rm-full') && getComputedStyle(document.querySelector('.top')).display !== 'none'), dev + ': another page has its bars');
    ok(!errs.length, dev + ': no errors', errs.slice(0, 4)); await browser.close();
  }
  console.log((fails ? '✗ ' : '✓ ') + (n - fails) + '/' + n + ' checks: rooms to try'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.stack.slice(0, 600)); process.exit(1); });
