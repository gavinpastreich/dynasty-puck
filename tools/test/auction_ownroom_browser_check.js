// node tools/test/auction_ownroom_browser_check.js   (needs Playwright; PORT=8890; about a minute; SHOTS=<folder> for pictures)
// The real auction room in a layout from "Build your room" (assets/js/pages-auctionmine.js), in a full room (auction_busy.js): every piece in every
// style at three window sizes with nothing cut off and no page that scrolls; bids from the big card, the bid box and "What needs me" arrive; a player
// who only just came to stand there can't be bid on by accident; what a layout leaves out opens as a drawer; the menu, a reload, a link and a
// code nobody can read; the draft room and the phone stay as they are
'use strict';
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright'), busy = require('./auction_busy');
const PORT = +(process.env.PORT || 8890), SHOTS = process.env.SHOTS || ''; let n = 0, bad = 0;
const ok = (c, m, x) => { n++; if (c) return; bad++; console.log('✗ ' + m + (x === undefined ? '' : ': ' + JSON.stringify(x).slice(0, 700))); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => { console.log('✗ no answer for too long after ' + n + ' checks'); process.exit(1); }, 280e3).unref();
const until = async (pg, f, arg, ms) => { try { await pg.waitForFunction(f, arg, { timeout: ms || 6000 }); return true; } catch (e) { return false; } };
// every piece in every style it has, spread over a few layouts
const CODES = {
  start: 'R316k062C308f066a0w626R250p050q022C256h044g0', needs: 'R268C310f046e044a132C255h045p0', sheet: 'R274C210f190a226C255c045g0', tv: 'C346R262b138q040j014a3', small: 'R320C250b050d045C334r133s033m035C260c040t0',
  odd: 'R222r178C250j0w450R340n030x030a3w4', wide: 'C230b170a0w8', wall: 'C346R262b138q040j114a4', one: 'a0'
};

let M0 = null;
(async () => {
  const B = await busy({ port: PORT }), br = await chromium.launch(), me = B.teams[0];
  const M = M0 = await B.page(br, me), C = await B.page(br, '*commish*');
  const room = async (pg, q, wait) => { await pg.evaluate((x) => { location.hash = '#/auction-room' + x; }, q); await pg.reload(); await pg.waitForSelector(wait || '.amy-i'); await sleep(350); };
  const shot = async (pg, name) => { if (SHOTS) await pg.screenshot({ path: SHOTS + '/' + name + '.png' }); };
  // (somebody's private max can answer a bid in the same moment: what counts is that it is in the history)
  const seq = (pg) => pg.evaluate(() => DP.AU.seq), bid = (pg, id, s0, amt) => until(pg, (z) => DP.AU.log.some((e) => e.s > z[1] && e.l === z[0] && e.t === z[2] && /^(bid|auto)$/.test(e.k) && (!z[3] || e.a === z[3])), [id, s0, me, amt || 0]); let s0 = 0;
  const lot = async (id) => (await B.view()).lots.find((l) => l.id === id), v0 = await B.view(), mine = async () => (await B.view(me));

  // ---- every piece, three sizes
  const measure = () => {
    const R = (e) => e.getBoundingClientRect(), vis = (e) => e.offsetParent !== null && R(e).width > 0, S = [...document.querySelectorAll('.amy-i')], out = { page: [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight], n: S.length };
    out.off = S.filter((s) => R(s).right > innerWidth + 1 || R(s).bottom > innerHeight + 1 || R(s).left < 0).map((s) => s.dataset.p);
    out.over = []; S.forEach((a, i) => S.slice(i + 1).forEach((b) => { const x = R(a), y = R(b); if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1) out.over.push(a.dataset.p + b.dataset.p); }));
    out.empty = S.filter((s) => s.lastElementChild.textContent.trim().length < 8).map((s) => s.dataset.p);
    // (the league board and the hours in columns scroll to the side on purpose)
    out.wide = S.filter((s) => !/[jra]/.test(s.dataset.p)).map((s) => [s.dataset.p, s.lastElementChild.scrollWidth - s.lastElementChild.clientWidth]).filter((x) => x[1] > 1);
    out.high = S.filter((s) => /[bfx]/.test(s.dataset.p)).map((s) => [s.dataset.p, s.lastElementChild.scrollHeight - s.lastElementChild.clientHeight]).filter((x) => x[1] > 1);
    out.spill = [...document.querySelectorAll('.amy .adr-lot')].filter((k) => vis(k) && R(k).height > 20 && [...k.querySelectorAll('*')].some((e) => !e.closest('.aur-go') && R(e).width && (R(e).right > R(k).right + 0.5 || R(e).bottom > R(k).bottom + 0.5))).map((k) => k.textContent.slice(0, 40)).slice(0, 3);
    out.small = [...new Set([...document.querySelectorAll('.amy *')].filter((e) => vis(e) && [...e.childNodes].some((t) => t.nodeType === 3 && t.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 11.9 && !e.closest('.tbadge, .sr-only')).map((e) => e.className + ':' + e.textContent.trim().slice(0, 20)))].slice(0, 4);
    const tv = document.querySelector('.amy-j.amy-s1 .amy-cols'); if (tv && (tv.scrollWidth > tv.clientWidth + 1 || tv.children.length !== DP.AU.v.teams.length)) out.wide.push(['every team on the TV board', tv.scrollWidth - tv.clientWidth]);
    const cutTv = (box, its) => { const b = box && box.getBoundingClientRect(); return box ? [...its].filter((e) => { const r = e.getBoundingClientRect(); return r.top < b.bottom - 1 && r.left < r.width + e.parentElement.getBoundingClientRect().left && r.height > 3 && (r.bottom > b.bottom + 1 || e.scrollHeight > e.clientHeight + 1); }).map((e) => e.textContent.slice(0, 40)) : []; };
    if (tv) [...tv.children].forEach((s) => cutTv(tv, s.children).forEach((x) => out.high.push(['TV board', x]))); const wall = document.querySelector('.amy-a.amy-s4 .adr-grid'); cutTv(wall, wall ? wall.children : []).forEach((x) => out.high.push(['TV cards', x])); if (wall && !wall.querySelector('.adr-lot')) out.empty.push('TV cards');
    out.skew = S.filter((s) => { const t = s.querySelector('.amy-hd'); return t && !s.matches('.amy-a') && (R(t).left - R(s).left > 2 || getComputedStyle(s).fontWeight !== '400'); }).map((s) => s.dataset.p);   // (the letter h was the title's class too: the rosters stood in bold, pushed to the side)
    out.two = Object.entries([...document.querySelectorAll('[id]')].reduce((o, e) => { o[e.id] = (o[e.id] || 0) + 1; return o; }, {})).filter((x) => x[1] > 1).map((x) => x[0]);
    return out;
  };
  for (const [w, h] of [[1366, 768], [1024, 700], [1920, 1080]]) {
    await M.setViewportSize({ width: w, height: h });
    for (const k in CODES) {
      await room(M, '?layout=mine&l=' + CODES[k]); const m = await M.evaluate(measure), at = k + ' at ' + w + 'x' + h; await shot(M, k + '-' + w);
      ok(m.page.every((x) => x <= 0) && !m.off.length && !m.over.length, at + ': inside the window, nothing on top of anything', m); ok(!m.empty.length && !m.wide.length && !m.high.length && !m.spill.length, at + ': every piece has something in it, and nothing is cut off', m); ok(!m.small.length && !m.two.length && !m.skew.length, at + ': readable, no name twice on the page, the titles where they belong', m);
    }
  }
  await M.setViewportSize({ width: 1366, height: 768 });
  const known = await M.evaluate(() => Object.keys(DP.rooms.PIECES).sort().join('')); ok([...new Set(Object.values(CODES).join('').replace(/w\d/g, '').replace(/[RC]\d/g, '').replace(/\d/g, '').split(''))].sort().join('') === known, 'every piece of the builder is in one of these layouts', known);

  // ---- bids: the big card, the bid box, a card that picks its player
  await room(M, '?layout=mine&l=R260a040C340b030c030d0'); const V = await mine(), free = V.lots.filter((l) => l.by !== me && V.teams.find((t) => t.t === me).maxNow > l.bid + 500).sort((a, b) => a.ends - b.ends || (a.id < b.id ? -1 : 1)), X = free[2], Y = free[3];
  await M.click('.adr-lot[data-l="' + X.id + '"] .adr-l1'); ok(await until(M, (id) => [...document.querySelectorAll('.amy-one, .amy-c .aur-bidm')].every((e) => e.dataset.l === id), X.id) && !(await M.$('#modal-bg.open')), 'a click on a card: the big card and the bid box are about him, and no window opens');
  ok(await M.evaluate((n) => document.querySelector('.amy-d').textContent.includes(n) && document.activeElement.id === 'aur-bma', await M.evaluate((p) => DP.AU.pool[p].n, X.pid)), 'so are the bids on him, and the amount can be typed at once');
  await sleep(1100); s0 = await seq(M); await M.click('.amy-one [data-quick]'); ok(await bid(M, X.id, s0), 'the big card\'s button is a bid', (await lot(X.id)).by);
  // (the card a bid just moved leaves the others room to move up: a click in that moment picks the one who came to stand there, whose name is then on the box)
  const choose = async (id) => { for (let i = 0; i < 6; i++) { await M.click('.adr-lot[data-l="' + id + '"] .adr-l1'); if (await until(M, (z) => [...document.querySelectorAll('.amy-one, .amy-c .aur-bidm')].every((e) => e.dataset.l === z), id, 1500)) return true; } return false; };
  ok(await choose(Y.id), 'a click on another card picks that player'); await M.fill('.amy-c #aur-bma', ((Y.bid + 20) / 100).toFixed(1)); ok(await M.evaluate(() => /^Bid \$[\d.]+M now$/.test(document.querySelector('.amy-c #aur-bmn').textContent) && !document.querySelector('.amy-c #aur-bmn').disabled), 'the bid box reads the amount', await M.textContent('.amy-c #aur-bmn'));
  s0 = await seq(M); await M.click('.amy-c #aur-bmn'); ok(await bid(M, Y.id, s0, Y.bid + 20), 'a bid of another amount from the bid box', await lot(Y.id)); ok(await until(M, () => document.querySelector('.amy-c #aur-bma').value === '' && !document.querySelector('#modal-bg.open')), 'the box is empty again, and still there');
  const top = (await lot(Y.id)).bid + 100; await M.fill('.amy-c #aur-bma', (top / 100).toFixed(1)); await M.click('.amy-c #aur-bmx'); ok(await until(M, (z) => (DP.AU.v.my.maxes[z[0]] || 0) === z[1], [Y.pid, top]), 'and a private max', (await mine()).my.maxes[Y.pid]);
  // ---- whoever types keeps his player: a bid on somebody else changes nothing here, and neither does the clock
  await M.fill('.amy-c #aur-bma', '9.9'); { const o = (await B.view()).lots.find((l) => l.id !== Y.id && l.by !== me), t = (await B.view()).teams.filter((z) => z.t !== o.by && z.t !== me && z.maxNow > o.bid + 10)[0].t; await B.must(t, { type: 'bid', lot: o.id, amt: o.bid + 10 }); await until(M, (z) => DP.AU.v.lots.find((l) => l.id === z[0]).bid >= z[1], [o.id, o.bid + 10]); await sleep(150); }
  ok(await M.evaluate((id) => document.querySelector('.amy-c .aur-bidm').dataset.l === id && document.querySelector('.amy-c #aur-bma').value === '9.9', Y.id), 'an amount half typed stays, with its player, while others bid'); await M.fill('.amy-c #aur-bma', '');
  // ---- somebody else comes to stand on the big card: his button waits a moment
  await M.click('.amy-one [data-next]'); await sleep(1700); const first = await M.evaluate(() => document.querySelector('.amy-one').dataset.l), other = (await B.view()).lots.filter((l) => l.id !== first && l.by !== me && l.bid < 300)[5]; await B.must('cm', { type: 'cm.clock', lot: other.id, secs: 1500 });
  const held = await M.evaluate(async (id) => { for (let i = 0; i < 400 && document.querySelector('.amy-one').dataset.l !== id; i++) await new Promise((f) => setTimeout(f, 10)); const b = document.querySelector('.amy-one [data-quick]'), bid = DP.AU.v.lots.find((l) => l.id === id).bid; if (!b) return 'no button'; b.click(); await new Promise((f) => setTimeout(f, 500)); return [document.querySelector('.amy-one').dataset.l === id, DP.AU.v.lots.find((l) => l.id === id).bid === bid, /Tap again|tap again/.test(document.querySelector('#toast').textContent)]; }, other.id); ok(Array.isArray(held) && held.every(Boolean), 'another player on the big card: a click aimed at the one before is no bid, and it says why', held);
  await sleep(1300); s0 = await seq(M); await M.click('.amy-one [data-quick]'); ok(await bid(M, other.id, s0), 'a second click, a moment later, is one');
  // ---- sold while he is looked at: it says so, then the next one is there
  { const s = (await B.view()).lots.filter((l) => l.id !== other.id && l.by !== me)[4]; ok(await choose(s.id), 'and one more'); await B.must('cm', { type: 'cm.clock', lot: s.id, secs: 1 });
    ok(await until(M, () => /Sold/.test(document.querySelector('.amy-b').textContent) && /Sold to/.test(document.querySelector('.amy-c').textContent), null, 9000), 'sold while you look at him: the big card and the bid box say to whom', await M.evaluate((id) => [id, document.querySelector('.amy-b').innerText, document.querySelector('.amy-c').innerText.slice(0, 160), DP.AU.v.lots.filter((l) => l.id === id), DP.AU.v.done.filter((l) => l.id === id)], s.id)); ok(await until(M, () => /Closes next/.test(document.querySelector('.amy-b').textContent) && !!document.querySelector('.amy-c #aur-bmf'), null, 8000), 'then the one who closes next'); }

  // ---- what needs me: outbid players with their button
  await room(M, '?layout=mine&l=R260e040a1'); const o1 = await M.evaluate(() => { const l = document.querySelector('.amy-need .out'); return l && [l.dataset.l, DP.AU.v.lots.filter((x) => DP.AU.lotOut(DP.AU.ctx(), x)).length, document.querySelectorAll('.amy-need .out').length]; }); ok(o1 && o1[1] === o1[2], 'everybody you were outbid on is listed', o1);
  const can = await M.evaluate(() => { const b = document.querySelector('.amy-need .out [data-quick]:not(:disabled)'); return b && b.dataset.quick; }); await sleep(1600); s0 = await seq(M); await M.click('.amy-need [data-quick="' + can + '"]'); ok(await bid(M, can, s0) && await until(M, (id) => !!document.querySelector('.amy-need .' + (DP.AU.v.lots.find((l) => l.id === id).by === DP.AU.me().t ? 'lead' : 'out') + '[data-l="' + id + '"]'), can), 'a bid from there, and he stands where he belongs after it');
  // (no big card, no bid box: a click opens his window, as in the draft room)
  await M.click('.adr-lot[data-l] .adr-l1'); ok(await until(M, () => !!document.querySelector('#modal-bg.open .aur-bidm')), 'without a bid box a click on a player opens his window'); await M.keyboard.press('Escape');

  // ---- what the layout leaves out
  await room(M, '?layout=mine&l=R270a030g0'); ok(await M.evaluate(() => [...document.querySelectorAll('.adr-top [data-show]')].map((b) => b.dataset.show).join()) === 'nominate,roster,chat', 'nominations, rosters and the chat are buttons at the top when the layout has none');
  await B.must(B.teams[3], { type: 'chat', text: 'anybody there?' }); ok(await until(M, () => /\d/.test((document.querySelector('.adr-top [data-show="chat"] .adr-n') || {}).textContent || '')), 'the chat button counts what is new'); await M.click('.adr-top [data-show="chat"]'); await M.waitForSelector('.amy-dr .aur-chat input'); ok(await M.evaluate(() => /anybody there/.test(document.querySelector('.amy-dr').textContent) && document.activeElement.matches('.aur-chat input')), 'and opens it, ready to type');
  await M.keyboard.type('here'); await M.keyboard.press('Enter'); ok(await until(M, () => DP.AU.log.some((e) => e.k === 'chat' && e.x === 'here')), 'a message from there arrives'); await M.keyboard.press('Escape'); ok(!(await M.$('.amy-dr')) && await M.evaluate(() => document.activeElement.dataset.show === 'chat'), 'Escape closes it, back on its button');
  await M.click('.amy-g [data-tm]'); ok(await until(M, () => !!document.querySelector('.amy-dr .adr-rl')), 'a team\'s name opens its roster beside the room'); await M.click('.amy-dr [data-drx]'); await M.click('.adr-top [data-show="nominate"]'); await M.waitForSelector('.amy-dr #aur-q'); await M.keyboard.press('Escape');

  // ---- kept, the menu, a link, a code nobody can read
  await M.evaluate(() => { DP.AU.deskKeep('mine', { l: 'R270a030g0', n: '' }); DP.AU.deskKeep('layout', 'mine'); }); await room(M, ''); ok(await M.evaluate(() => document.querySelector('.adr').dataset.layout === 'mine' && document.querySelectorAll('.amy-i').length === 2), 'the layout that was sent here opens by itself');
  await M.click('.adr-menu summary'); await M.selectOption('[data-lay]', 'draft'); ok(await until(M, () => document.querySelector('.adr').dataset.layout === 'draft' && !!document.querySelector('.adr-left') && !document.querySelector('.amy')), 'the menu goes back to the draft room'); await M.click('.adr-menu summary'); ok(await M.evaluate(() => [...document.querySelectorAll('[data-lay] option')].map((o) => o.value).join()) === 'draft,mine', 'and still has yours'); await M.selectOption('[data-lay]', 'mine'); ok(await until(M, () => !!document.querySelector('.amy')), 'and to it again');
  await room(M, '?layout=mine&l=zz9'); ok(await M.evaluate(() => document.querySelectorAll('.amy-i').length > 3), 'a code nobody can read: the layout to start from'); await room(C, '', '.adr-lot'); ok(await C.evaluate(() => document.querySelector('.adr').dataset.layout === 'draft') && (await C.$$eval('[data-lay] option', (L) => L.length)) === 1, 'somebody who built nothing has the draft room, and nothing else in the menu');
  // ---- the commissioner without a team, and a phone
  await room(C, '?layout=mine&l=' + CODES.small); ok(await C.evaluate(() => !!document.querySelector('.amy-t [data-cm]') && !document.querySelector('.amy [data-quick]')), 'the commissioner\'s piece has his buttons, and nobody without a team has a bid button'); await room(C, '?layout=mine&l=' + CODES.needs);
  const P = await B.page(br, B.teams[1], { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, '#/auction-room?layout=mine&l=' + CODES.start); ok(await P.evaluate(() => !document.querySelector('.amy') && !!document.querySelector('.aur-lot')), 'a phone has the phone\'s room');

  // ---- from the builder, on a device that knows no auction: a practice one, in that layout; back to the builder and to the draft room
  { const cx = await br.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' }), N = await cx.newPage(); N.setDefaultTimeout(20000); N.on('pageerror', (e) => B.errs.push('builder: ' + e.message)); await N.addInitScript(() => { if (!localStorage.getItem('dp_team')) localStorage.setItem('dp_team', JSON.stringify('ROO')); });
    await N.goto(B.url + '/#/try-rooms?l=' + CODES.needs); await N.waitForSelector('#rb-use'); await N.waitForFunction(() => DP.AU && document.querySelectorAll('#rb-board .pz').length === 5); await sleep(300); await shot(N, 'builder-1366'); await N.click('#rb-use'); await N.waitForSelector('.amy-i'); await sleep(500); await shot(N, 'from-the-builder-1366');
    ok(await N.evaluate(() => DP.AU.conn.mode === 'practice' && DP.AU.me().t === 'ROO' && document.querySelector('.adr').dataset.layout === 'mine' && [...document.querySelectorAll('.amy-i')].map((s) => s.dataset.p).sort().join('') === 'aefhp'), '"Use it in the auction room": a practice auction as my team, with the pieces I put together'); ok((await N.evaluate(measure)).page.every((x) => x <= 0), 'and nothing of the builder left around it');
    await N.reload(); await N.waitForSelector('.amy-i'); ok(true, 'still so after a reload'); await N.click('.adr-menu summary'); await N.click('.adr-menu a[href="#/try-rooms"]'); await N.waitForSelector('#rb-use'); await N.waitForFunction(() => document.querySelectorAll('#rb-board .pz').length > 1); ok(true, '"Change my layout" goes back to building');
    // (somebody who builds for more than a few seconds comes back to a practice auction that waited: its "Go on" is there in a layout without the money line too)
    await N.click('#rb-use'); await N.waitForSelector('.amy-i'); await N.evaluate((l) => { DP.AU.deskKeep('mine', { l, n: '' }); location.hash = '#/rules'; }, 'R260b040c0'); await sleep(4400); await N.evaluate(() => { location.hash = '#/auction-room'; }); await N.waitForSelector('.amy-c'); await sleep(300);
    ok(await N.locator('.amy-top [data-goon]').isVisible() && await N.locator('[data-goon]').count() === 1, 'back after a while in a room of two pieces: "Go on" is on the screen, once', await N.innerText('.adr')); await shot(N, 'go-on-1366'); await N.click('[data-goon]'); ok(await until(N, () => !DP.AU.v.paused && !document.querySelector('[data-goon]')), 'and it goes on');
    await N.evaluate(() => { location.hash = '#/try-rooms'; }); await N.waitForSelector('#rb-use'); await sleep(300);
    await N.click('#rb-empty'); await N.click('#rb-use'); ok(await N.evaluate(() => /try-rooms/.test(location.hash) && /Empty/.test(document.querySelector('#rb-say').textContent)), 'an empty room isn\'t used'); await cx.close(); }

  ok(!B.errs.length, 'no errors in any browser', B.errs); await br.close(); B.stop(); console.log((bad ? '❌ ' + bad + ' of ' : '✅ the room in a layout of your own: ') + n + ' checks' + (bad ? ' failed' : ' passed')); process.exit(bad ? 1 : 0);
})().catch(async (e) => { console.log('✗ stopped: ' + e.stack + '\n' + (M0 ? await M0.evaluate(() => location.hash + ' | ' + ((document.querySelector('.adr') || { dataset: {} }).dataset.layout) + ' | ' + document.querySelector('#main').innerText.slice(0, 300)).catch((x) => x.message) : '')); process.exit(1); });
