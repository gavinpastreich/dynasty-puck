// node tools/test/auction_layout_browser_check.js   (needs Playwright; PORT=8890; about a minute)
// The auction room's own layout on laptops and larger screens (assets/js/pages-auctiondraft.js), in a full room (auction_busy.js: 42 players up,
// 14 teams, 150 bids, a chat): at every size the page itself doesn't scroll, every part can be reached and read to its end, nothing lies on
// anything else, six players across, the least time left first, the teams' money right; tabs with the arrow keys, counts of what is new, what is
// folded or chosen kept after a reload; cards don't jump under the mouse; the commissioner's tools over the page; a phone as it was
'use strict';
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright'), busy = require('./auction_busy');
const PORT = +(process.env.PORT || 8890), SHOTS = process.env.SHOTS || '', T0 = Date.now(); let n = 0, bad = 0;
const ok = (c, m, x) => { n++; if (c) return; bad++; console.log('✗ ' + m + (x === undefined ? '' : ': ' + JSON.stringify(x).slice(0, 600))); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (pg, f, arg, ms) => { try { await pg.waitForFunction(f, arg, { timeout: ms || 6000 }); return true; } catch (e) { return false; } };

// what is on the screen, measured in the page
const measure = () => {
  const R = (e) => e.getBoundingClientRect(), q = (s) => document.querySelector(s), qa = (s) => [...document.querySelectorAll(s)], vis = (e) => e && e.offsetParent !== null && R(e).width > 0, out = {};
  out.page = [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth];
  // the parts, none over another
  const parts = ['.adr-top', '.adr-left', '.adr-side', '.adr-strip', '.adr-nl', '.adr-notes', '.adr-f', '.adr-scroll', '.adr-more', '.adr-foot', '.adr-right'].map((s) => [s, q(s)]).filter((x) => vis(x[1]) && R(x[1]).height > 0);
  out.over = []; parts.forEach((a, i) => parts.slice(i + 1).forEach((b) => { const x = R(a[1]), y = R(b[1]); if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 6 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 6) out.over.push(a[0] + ' ' + b[0]); }));
  out.outside = parts.filter((p) => R(p[1]).bottom > innerHeight + 1 || R(p[1]).right > innerWidth + 1 || R(p[1]).left < -1).map((p) => p[0]);
  // things wider than their box (cut off, or a bar that scrolls sideways)
  out.wide = qa('.adr-p, .adr-rb, .adr-strip, .adr-notes, .adr-top, .adr-scroll, .adr-tabs, .adr-cb').filter((e) => vis(e) && e.scrollWidth > e.clientWidth + 1).map((e) => e.className + ' +' + (e.scrollWidth - e.clientWidth));
  // the cards
  const cards = qa('.adr-lot[data-l]'), top = cards[0] && cards[0].offsetTop; out.n = cards.length; out.across = cards.filter((k) => k.offsetTop === top).length; out.cw = cards[0] && Math.round(R(cards[0]).width); out.whole = cards.filter((k) => R(k).bottom <= R(q('.adr-scroll')).bottom + 1).length;
  out.order = cards.map((k) => k.dataset.l).join() === DP.AU.v.lots.slice().sort((a, b) => a.ends - b.ends || (a.id < b.id ? -1 : 1)).map((l) => l.id).join();
  out.spill = cards.filter((k) => [...k.querySelectorAll('*')].some((e) => !e.closest('.aur-go') && R(e).width && (R(e).right > R(k).right + 0.5 || R(e).bottom > R(k).bottom + 0.5))).map((k) => k.textContent.slice(0, 40));
  out.cut = cards.filter((k) => { const b = k.querySelector('.adr-nm button'); return b.scrollWidth > b.clientWidth + 1 || R(b).height > R(k.querySelector('.adr-nm')).height + 1; }).map((k) => k.textContent.slice(0, 40));
  out.small = [...new Set(qa('.adr *').filter((e) => vis(e) && [...e.childNodes].some((t) => t.nodeType === 3 && t.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12 && !e.closest('.tbadge, .sr-only')).map((e) => e.className + ':' + e.textContent.trim().slice(0, 20)))].slice(0, 6);
  out.low = [...new Set(qa('.adr button, .adr select, .adr input').filter((e) => vis(e) && !e.closest('.sr-only') && R(e).height < (e.matches('.plink') ? 23.5 : 27.5) && !e.matches('.linkbtn, .adr-nm button, .aur-star, [type=checkbox], [type=radio], .aur-x')).map((e) => (e.id || e.className) + ' ' + e.textContent.trim().slice(0, 20) + ' ' + Math.round(R(e).height)))].slice(0, 6);
  return out;
};
// every tab: opened, scrolled to its end, and its last line really on the screen
const walkTabs = async (pg) => {
  const no = [];
  for (const k of await pg.$$eval('.adr [role=tab]', (L) => L.filter((e) => e.offsetParent).map((e) => e.dataset.tab))) {
    await pg.click('.adr #t-' + k); await sleep(40);
    const r = await pg.evaluate((k) => {
      const t = document.querySelector('#t-' + k), p = document.getElementById(t.getAttribute('aria-controls')); if (!p || p.hidden) return 'not shown'; if (t.getAttribute('aria-selected') !== 'true') return 'not selected';
      p.querySelectorAll('details').forEach((d) => { d.open = true; }); const s = p.querySelector('.adr-rb') || p; s.scrollTop = 1e6;
      const L = [...p.querySelectorAll('*')].filter((e) => e.offsetParent && !e.children.length && e.textContent.trim() && !e.closest('.sr-only')), e = L[L.length - 1]; if (!e) return 'empty';
      const b = e.getBoundingClientRect(), x = b.left + Math.min(8, b.width / 2), y = b.top + b.height / 2, hit = document.elementFromPoint(x, y); s.scrollTop = 0;
      return y > innerHeight || y < 0 ? 'its end is off the screen' : hit && (e.contains(hit) || hit.contains(e)) ? '' : 'its end is under ' + (hit && hit.className);
    }, k); if (r) no.push(k + ': ' + r);
  }
  return no;
};

(async () => {
  const B = await busy({ port: PORT }), br = await chromium.launch(), me = B.teams[0], other = B.teams[1];
  const v0 = await B.view(); ok(v0.lots.length === 42, '42 players up', v0.lots.length);
  const M = await B.page(br, me), C = await B.page(br, '*commish*');
  const shot = async (pg, name) => { if (SHOTS) await pg.screenshot({ path: SHOTS + '/' + name + '.png' }); };
  // (a team that can still bid on him: the one with the most open spots left)
  const rival = async (L) => (await B.view()).teams.filter((t) => t.t !== L.by && t.t !== me && t.maxNow >= L.bid + 10).sort((a, b) => b.spotsLeft - a.spotsLeft)[0].t;
  // ---- as somebody first sees it, on a laptop: rows of players enough, everything else on one line each; what was opened stays open
  const fresh = async (pg) => { await pg.evaluate(() => localStorage.removeItem('dp_aur_desk')); await pg.reload(); await pg.waitForSelector('.adr-lot'); await sleep(350); };
  const lines = () => M.evaluate(() => { const v = (e) => !!e && e.offsetParent !== null && e.offsetHeight > 0, l = document.querySelector('.adr-nl'), f = document.querySelector('.adr-foot'); return { l: v(l) && l.textContent, open: v(document.querySelector('.adr-notes')), notes: [...document.querySelectorAll('.adr-notes > div > *')].filter((e) => e.textContent.trim()).length, foot: f.classList.contains('folded'), last: v(document.querySelector('.adr-last')) && document.querySelector('.adr-last').textContent, tabs: [...f.querySelectorAll('[role=tab]')].filter(v).length }; });
  for (const [w, h, want] of [[1366, 768, 18], [1440, 900, 24], [1366, 650, 12]]) { await M.setViewportSize({ width: w, height: h }); await fresh(M); const m = await M.evaluate(measure), x = await lines(); ok(m.whole >= want, 'first look at ' + w + 'x' + h + ': ' + want + ' players fully in view', m.whole); await shot(M, 'first-' + w + 'x' + h);
    ok(x.notes === 2 && /^2 notices.+contract calls.+commissioner/i.test(x.l) && !x.open && x.foot && x.tabs === 3 && x.last && x.last.length > 12, 'and two notices on one line, the strip as its tabs with the latest thing that happened', x); }
  await M.setViewportSize({ width: 1366, height: 768 }); await sleep(200); await M.click('.adr-nl'); let nn = await lines(); ok(nn.open && /Close/.test(nn.l), 'the line opens both notices', nn); await M.reload(); await M.waitForSelector('.adr-lot'); await sleep(350); nn = await lines(); ok(nn.open, 'and they are open after a reload', nn);
  await M.click('.adr-nl'); nn = await lines(); ok(!nn.open, 'pressed again it closes them', nn); await M.click('.adr-nl'); await M.click('.adr-notes button:has-text("Got it")'); await sleep(200); nn = await lines(); ok(nn.notes === 1 && nn.open && !nn.l, 'one left, a short one: shown as it is, without a line for it', nn);
  { const L = (await B.view()).lots[5], b = await B.act(await rival(L), { type: 'bid', lot: L.id, amt: L.bid + 10 }); ok(b.ok && await until(M, () => /bid \$/.test(document.querySelector('.adr-last').textContent) && /^\d/.test(document.querySelector('#t-activity .adr-n').textContent)), 'a bid shows beside the folded tabs, and Activity counts it', [b.err, (await lines()).last]); }
  for (const [w, h] of [[1280, 720], [1366, 768], [1440, 900], [1536, 864], [1920, 1080], [1000, 740]]) for (const [pg, who] of [[M, 'manager'], [C, 'commissioner']]) {
    const at = who + ' ' + w + 'x' + h + ': '; await pg.setViewportSize({ width: w, height: h }); await sleep(350); const m = await pg.evaluate(measure); await shot(pg, 'after-' + who + '-' + w + 'x' + h);
    ok(m.page[0] <= 0 && m.page[1] <= 0, at + 'the page itself doesn\'t scroll', m.page); ok(!m.over.length, at + 'no part lies on another', m.over); ok(!m.outside.length, at + 'every part is inside the window', m.outside); ok(!m.wide.length, at + 'nothing is cut off sideways', m.wide);
    ok(m.n === 42 && m.order, at + 'all 42, the least time left first', m.n); ok(w < 1280 ? m.across >= 4 && m.across < 7 : m.across === 6, at + 'six players across', m.across + ' of ' + m.cw + ' px'); ok(m.cw >= 118, at + 'a card has room', m.cw); ok(m.whole >= m.across, at + 'a full row is in view with every notice showing', m.whole);
    ok(!m.spill.length, at + 'nothing sticks out of a card', m.spill); ok(!m.cut.length, at + 'no name is cut off', m.cut); ok(!m.small.length, at + 'no text under 12 px', m.small); ok(!m.low.length, at + 'buttons at least 28 px high, a name in a list 24', m.low);
    const no = await walkTabs(pg); ok(!no.length, at + 'every tab can be read to its end', no);
  }
  // ---- a manager at 1366: the numbers, the roster bar, the tabs
  await M.setViewportSize({ width: 1366, height: 768 }); await C.setViewportSize({ width: 1366, height: 768 }); await sleep(300);
  const money = await M.evaluate(() => { document.querySelector('#t-money').click(); return new Promise((f) => setTimeout(() => f([...document.querySelectorAll('.adr-mt tbody')].map((r) => { const b = r.querySelector('[data-tm]'), x = DP.AU.v.teams.find((t) => t.t === b.dataset.tm), c = [...r.querySelectorAll('td')].map((z) => z.textContent), fm = window.DPA.fmtM; return c[0] === fm(x.money) && c[2] === String(Math.max(0, x.spotsLeft)) && c[3] === String(x.leads) && (x.spotsLeft < 1 || c[1] === fm(Math.max(0, x.maxNow))); })), 100)); });
  ok(money.length === 14 && money.every(Boolean), 'All teams: 14 rows with the money, the most one can bid, the spots and the leads the server has', money);
  await M.click('.adr-mt [data-tm="' + other + '"]'); await sleep(100);
  const ros = () => M.evaluate(() => ({ t: document.querySelector('[data-rteam]').value, big: [...document.querySelectorAll('.adr-big b')].map((b) => b.textContent), free: document.querySelectorAll('.adr-free li').length, rows: document.querySelectorAll('.adr-rl li:not(.lead)').length - document.querySelectorAll('.adr-free li').length, leads: document.querySelectorAll('.adr-rl li.lead').length }));
  let r = await ros(), x = (await B.view()).teams.find((t) => t.t === other); const fm = require('../../assets/js/auction-core.js').fmtM;
  ok(r.t === other && r.big[0] === fm(x.money) && r.big[1] === String(Math.max(0, x.spotsLeft)) && r.big[2] === fm(Math.max(0, x.maxNow)) && r.free === Math.max(0, x.spotsLeft) && r.leads === x.leads, 'a click on a team shows its roster: cap space, spots, max bid, a line for each open spot', [r, x.money, x.spotsLeft, x.leads]);
  ok(r.rows + r.leads + r.free === x.spots + r.rows - x.won, 'its players, the ones it leads and the open spots fill the roster', [r, x.spots, x.won]);
  await M.click('[data-rgo="1"]'); await sleep(80); const r2 = await ros(); await M.click('[data-rgo="-1"]'); await sleep(80); ok(r2.t !== other && (await ros()).t === other, 'the arrows go to the next team and back');
  const by = await M.evaluate(() => { const k = document.querySelector('.adr-lot[data-l] .adr-who1'); k.click(); return k.dataset.tm; }); await sleep(80); ok((await ros()).t === by, 'a click on the team on a card opens that team\'s roster', by);
  await M.click('#t-activity'); await M.keyboard.press('ArrowRight'); await sleep(60); ok(await M.evaluate(() => document.activeElement.id === 't-chat' && !document.getElementById('adr-chat').hidden && document.getElementById('aur-feed').hidden), 'arrow keys go through the tabs');
  await M.keyboard.press('Home'); await sleep(60); await B.act(other, { type: 'chat', text: 'Anybody want Zadorov?' }); await B.act(other, { type: 'chat', text: 'Anybody?' });
  ok(await until(M, () => /^2/.test(document.querySelector('#t-chat .adr-n').textContent)), 'two chat lines with another tab open: the tab says 2', await M.textContent('#t-chat')); await M.click('#t-chat'); ok(await until(M, () => document.querySelector('#t-chat .adr-n').hidden && /Anybody want Zadorov/.test(document.querySelector('#adr-chat').textContent)), 'read: the count goes');
  { const L = (await B.view()).lots.find((l) => l.by !== me); const b = await B.act(await rival(L), { type: 'bid', lot: L.id, amt: L.bid + 10 }); ok(b.ok && await until(M, () => /^\d/.test(document.querySelector('#t-activity .adr-n').textContent)), 'a bid while the chat is open: Activity says there is something new', b.err); }
  // folded, chosen, and as high as it was after a reload
  await M.click('.adr-left [data-foldb]'); await M.click('#t-money'); await M.focus('.adr-grip'); await M.keyboard.press('ArrowUp'); await sleep(80); const look = () => M.evaluate(() => [document.querySelector('.adr-left').offsetWidth, document.querySelector('.adr-foot').offsetHeight, !document.querySelector('#adr-chat').hidden, !document.querySelector('#adr-mon').hidden, [...document.querySelectorAll('.adr-lot')].filter((k) => k.offsetTop === document.querySelector('.adr-lot').offsetTop).length]);
  const was = await look(); await M.reload(); await M.waitForSelector('.adr-lot'); await sleep(300); const now = await look(); ok(JSON.stringify(was) === JSON.stringify(now) && was[0] < 40 && was[2] && was[3] && was[4] === 6, 'the folded bar, the tabs and the height are kept after a reload', [was, now]); await M.click('.adr-left [data-foldb]');
  // ---- the filters
  for (const k of ['lead', 'out', 'none', 'all']) { await M.click('.adr [data-filter="' + k + '"]'); await sleep(120); const f = await M.evaluate((k) => { const b = document.querySelector('[data-filter="' + k + '"]'), L = [...document.querySelectorAll('.adr-lot[data-l]')], t = DP.AU.me().t, v = DP.AU.v; return [+b.querySelector('.adr-c').textContent, L.length, L.every((e) => { const l = v.lots.find((z) => z.id === e.dataset.l), mine = DP.AU.log.some((z) => z.l === l.id && z.t === t && !z.u); return k === 'all' || (k === 'lead' ? l.by === t : k === 'out' ? l.by !== t && mine : !mine); })]; }, k); ok(f[0] === f[1] && f[2], 'the filter "' + k + '" shows the players it counts', f); }
  // ---- the larger view, for a manager and for somebody without a team
  for (const [pg, who] of [[M, 'manager'], [C, 'commissioner']]) { await pg.click('.adr-lot[data-l] .adr-l1'); await pg.waitForSelector('.aur-bidm'); const m = await pg.evaluate(() => ({ t: document.querySelector('.aur-bidm').textContent, f: !document.querySelector('#aur-bmf').hidden, l: document.querySelectorAll('.aur-bmhl li').length })); ok(/through 20|Closes/.test(m.t) && m.l > 0 && m.f === (who === 'manager') && /Undo last bid/.test(m.t) === (who === 'commissioner'), who + ': a click on a card opens him: the deal, when it closes, every bid', m); await pg.keyboard.press('Escape'); await sleep(120); }
  // ---- nobody hits the wrong player: under the mouse the cards stay where they are; once it is away the one bid on goes to its new place
  await M.mouse.move(700, 400); const first = await M.evaluate(() => { const b = document.querySelectorAll('.adr-lot[data-l]')[7].getBoundingClientRect(); return [b.left + b.width / 2, b.top + 8]; }); await M.mouse.move(first[0], first[1]); await M.mouse.move(first[0] + 2, first[1]); await sleep(80);
  const ids = () => M.$$eval('.adr-lot[data-l]', (L) => L.map((k) => k.dataset.l)), i00 = await ids(); for (const j of [5, 6, 9]) await B.must('cm', { type: 'cm.clock', lot: i00[j], secs: 3600 }); await B.must('cm', { type: 'cm.clock', lot: i00[3], secs: 1800 }); await until(M, (id) => document.querySelector('.adr-lot[data-l]').dataset.l !== id && DP.AU.v.lots.find((l) => l.id === id).ends - DP.AU.now() < 2e6, i00[3], 1200);
  await M.mouse.move(700, 20); await sleep(150); await M.mouse.move(first[0], first[1]); await M.mouse.move(first[0] + 2, first[1]); await sleep(80); const i0 = await ids(), L0 = (await B.view()).lots.find((l) => l.id === i0[0]); ok(i0[0] === i00[3], 'half an hour left: he is first now', i0.slice(0, 4));
  { const who = await rival(L0), b = await B.act(who, { type: 'bid', lot: L0.id, amt: L0.bid + 10 }); await until(M, (z) => DP.AU.v.lots.find((l) => l.id === z[0]).bid === z[1], [L0.id, L0.bid + 10]); await sleep(120); const i1 = await ids(); ok(b.ok && i1.join() === i0.join(), 'a bid gives him more time while the mouse is over the players: nobody moves', [b.err, i0.slice(0, 3), i1.slice(0, 3)]);
    await M.mouse.move(700, 20); await sleep(120); const i2 = await ids(); ok(i2.indexOf(L0.id) === 3, 'the mouse gone, he moves to where his time puts him', i2.indexOf(L0.id));
    const q = await M.evaluate((id) => { const b = document.querySelector('.adr-lot[data-l] [data-quick]:not(:disabled)'), l = b.dataset.quick; const n0 = DP.AU.v.lots.find((z) => z.id === l).bid; b.click(); return new Promise((f) => setTimeout(() => f([l !== id, DP.AU.v.lots.find((z) => z.id === l).bid === n0]), 500)); }, L0.id); ok(q[0] && q[1], 'a click on a card that just moved is held back', q); }
  // ---- one that is sold under the mouse stays as a card that says so
  { await sleep(1600); const box = await M.evaluate(() => { const b = document.querySelectorAll('.adr-lot[data-l]')[8].getBoundingClientRect(); return [b.left + 20, b.top + 8]; }); await M.mouse.move(box[0], box[1]); await M.mouse.move(box[0] + 2, box[1]); await sleep(80); const a = await ids(); await B.must('cm', { type: 'cm.clock', lot: a[1], secs: 1 });
    ok(await until(M, () => /Sold/.test((document.querySelectorAll('.adr-lot')[1] || {}).textContent || '')) && (await M.$$eval('.adr-lot', (L) => L.map((k) => k.dataset.l || 'gone'))).slice(0, 4).join() === [a[0], 'gone', a[2], a[3]].join(), 'sold under the mouse: his card says so and the others stay put'); await M.mouse.move(700, 20); await sleep(150); ok((await ids()).indexOf(a[1]) < 0 && !(await M.$('.adr-lot.gone')), 'the mouse gone, so is he'); }
  // ---- the commissioner's tools, over the page
  await C.click('[data-cmo]'); await C.waitForSelector('.adr-cm #aur-cl li, .adr-cm #aur-cl .aur-row, .adr-cm #aur-cl > *'); const cp = await C.evaluate(() => { const b = document.querySelector('.adr-cm .adr-cb'); b.scrollTop = 1e6; const r = b.getBoundingClientRect(); return [r.bottom <= innerHeight + 1, b.scrollWidth <= b.clientWidth + 1, b.scrollHeight - b.scrollTop - b.clientHeight < 3, document.documentElement.scrollHeight <= innerHeight, !!b.querySelector('[data-cm], [data-act], button')]; }); ok(cp.every(Boolean), 'the commissioner\'s tools open over the page and scroll to their end', cp); await shot(C, 'after-commissioner-tools-1366x768');
  await C.keyboard.press('Escape'); await sleep(80); ok(!(await C.$('.adr-cm')) && await C.evaluate(() => document.activeElement.dataset.cmo === '1'), 'Escape closes them, back on their button');
  // ---- the board in a window of its own: all 42, the last sales and every team's money and spots, nothing of the site around it, and it follows the auction
  { const [W] = await Promise.all([M.context().waitForEvent('page'), M.click('[data-board]')]); await W.setViewportSize({ width: 1920, height: 1080 }); await W.waitForSelector('.bd-lot'); await sleep(400); await shot(W, 'board-window-1920x1080');
    const w = await W.evaluate(() => { const f = document.querySelector('#aur-bds'), r = f.getBoundingClientRect(), v = DP.AU.v; return { fills: [r.left, r.top, r.width - innerWidth, r.height - innerHeight].join(), scroll: f.scrollHeight - f.clientHeight, n: document.querySelectorAll('.bd-lot').length, up: v.lots.length, top: !!f.contains(document.elementFromPoint(100, 20)), sold: document.querySelectorAll('.bd-side li').length, teams: document.querySelectorAll('.bd-side tbody tr').length, small: [...f.querySelectorAll('.bd-lot *')].some((e) => parseFloat(getComputedStyle(e).fontSize) < 12 && !e.closest('.tbadge')) }; });
    ok(w.fills === '0,0,0,0' && w.scroll <= 0 && w.n === w.up && w.n > 38 && w.top && w.sold > 3 && w.teams === 14 && !w.small, 'the board\'s own window: everybody who is up, the last sales, 14 teams, without scrolling', w);
    const L = (await B.view()).lots[5], b = await B.act(await rival(L), { type: 'bid', lot: L.id, amt: L.bid + 10 }); ok(b.ok && await until(W, (z) => document.querySelector('.bd-lot[data-l="' + z[0] + '"] .bd-a').textContent === z[1], [L.id, fm(L.bid + 10)]), 'and a bid is on it', b.err); await W.close(); }
  // ---- out of the room and back: the rest of the site is as it was
  await M.evaluate(() => { location.hash = '#/auction-rules'; }); await M.waitForSelector('#main h1'); ok(await M.evaluate(() => !document.body.classList.contains('inroom') && !document.querySelector('.adr') && document.querySelector('nav.side').getBoundingClientRect().left >= 0), 'another page: the site\'s menu and scrolling are back'); await M.goBack(); await M.waitForSelector('.adr-lot');
  // ---- a phone is as it was
  await M.setViewportSize({ width: 390, height: 844 }); ok(await until(M, () => document.querySelector('.aur .aur-lot') && !document.querySelector('.adr') && document.documentElement.scrollWidth <= innerWidth && !document.body.classList.contains('inroom')), 'made as narrow as a phone: the phone\'s room, no sideways scrolling'); await shot(M, 'after-manager-390x844');
  ok(!B.errs.length, 'no errors on any page', B.errs.slice(0, 4)); await br.close(); B.stop();
  console.log(bad ? '❌ ' + bad + ' of ' + n + ' failed' : '✅ the auction room\'s layout: ' + n + ' checks passed, ' + Math.round((Date.now() - T0) / 1000) + ' s'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
