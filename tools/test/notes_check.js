// Your own tags and notes on players (assets/js/notes.js), about a minute:
//   node tools/test/notes_check.js        needs Playwright
// 1. marked in the quick view: the sign beside the name, the note saved by itself, all there after a reload, on a phone
// 2. the trade tools follow it: an untouchable is never in what the Finder, "Search every team" or the Team Hub's sell
//    list offers, a "not interested" player never in what comes back; without tags every list is what it was. The same for
//    who to pick up (Pickup Planner, Dashboard) and who to drop for him
// 3. a tag only counts while the player is (or isn't) yours; the list, removing, a table's filter; nothing is sent
const K = require('./page_kit.js');
let n = 0, fails = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 500)); } else console.log('ok  ', m); };
(async () => {
  const S = await K.open({ phone: true, team: 'BHHC', first: 'team', ask: (d) => d.accept() }), { page, errs, browser } = S, sent = [];
  page.on('request', (r) => { if (/^https?:/.test(r.url()) && !(r.method() === 'GET' && /^http:\/\/127\.0\.0\.1:\d+\/[^?]*(\?v=\d{4}-\d\d-\d\d[T0-9%A:]*)?$/.test(r.url()))) sent.push(r.url() + ' ' + (r.postData() || '')); });
  const go = (r) => K.go(page, r, 30000), wide = () => page.evaluate(() => document.documentElement.scrollWidth > 391), store = () => page.evaluate(() => JSON.parse(localStorage.getItem('dp_notes') || '{}'));
  const T = (id, g) => page.evaluate(([i, x]) => DP.notes.set(i, x), [id, g]);

  // ---- without tags: what the tools say
  const ids = (sel) => page.$$eval(sel + ' a.plink[data-pid]', (a) => [...new Set(a.map((x) => x.dataset.pid))]);
  const deals = async () => { await go('finder?mode=all'); await page.waitForSelector('#ds-out .deal, #ds-out .callout', { timeout: 60000 }); return page.$$eval('#ds-out .deal', (d) => d.map((x) => { const c = x.querySelectorAll('.deal-s > div'), f = (e) => [...e.querySelectorAll('a.plink')].map((a) => a.dataset.pid); return { get: f(c[0]), give: f(c[1]) }; })); };
  const d0 = await deals(); ok(d0.length > 2 && !(await page.locator('text=left out, by your own tags').count()), 'no tags: ' + d0.length + ' deals, nothing said about tags');
  const give0 = [...new Set(d0.flatMap((d) => d.give))], get0 = [...new Set(d0.flatMap((d) => d.get))], K1 = give0[0], N1 = get0[0];
  const target = await page.evaluate((x) => DP.E.P.filter((p) => p.gm && p.gm !== 'BHHC' && p.id !== x).sort((a, b) => b.DV - a.DV)[25].id, N1);
  await go('finder?mode=get&p=' + encodeURIComponent(target)); await page.waitForSelector('#f-out table, #f-out .muted + .muted');
  const pk0 = await ids('#f-out');

  // ---- marked in the quick view
  await go('team?view=roster'); await page.waitForFunction((x) => !!document.querySelector('#main a.plink[data-pid="' + x + '"]'), K1);
  const name = await page.evaluate((x) => DP.E.byId[x].n, K1);
  await page.evaluate((x) => document.querySelector('#main a.plink[data-pid="' + x + '"]').click(), K1); await page.waitForSelector('.nbox');
  ok((await page.$$eval('.nbox [data-ntag]', (b) => b.map((x) => x.innerText.trim()))).join() === 'Untouchable,Would trade', 'one of your own: Untouchable or Would trade');
  await page.tap('.nbox [data-ntag=keep]'); await page.tap('.nbox [data-nadd]'); await page.keyboard.type('Asked for in October. <b>No</b>'); await page.waitForTimeout(700);
  let r = (await store())[K1]; ok(r && r.g === 'keep' && r.t === 'Asked for in October. <b>No</b>' && r.n === name, 'the tag and the note are kept, without a Save button', r);
  ok(!(await wide()) && await page.evaluate(() => [...document.querySelectorAll('.nbox .chip')].every((b) => b.getBoundingClientRect().height >= 40)), 'it fits a phone, with buttons a thumb can hit');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  ok(await page.evaluate((x) => { const m = [...document.querySelectorAll('#main .nmk')].filter((e) => e.dataset.nmk === x); return m.length > 0 && m.every((e) => /Untouchable\. Your note: Asked/.test(e.title) && !e.querySelector('b')); }, K1), 'the sign is beside the name at once, the note as plain text');
  await page.reload(); await K.settle(page, 30000); await go('team'); await page.waitForSelector('#main .nmk', { state: 'attached' });
  ok((await page.$$eval('#main .nmk', (m) => [...new Set(m.map((x) => x.dataset.nmk))])).join() === K1, 'and still there after a reload, on nobody else');

  // ---- the trade tools
  await T(N1, 'no');
  const d1 = await deals(), give1 = d1.flatMap((d) => d.give), get1 = d1.flatMap((d) => d.get);
  ok(d1.length > 0 && !give1.includes(K1) && !get1.includes(N1) && await page.locator('text=left out, by your own tags').count() === 1, 'Search every team: the untouchable is never offered, the other never comes back (' + d1.length + ' deals)');
  await page.click('.ds-keep summary'); ok(await page.evaluate((x) => document.querySelector('#ds-k [data-k="p:' + x + '"]').getAttribute('aria-pressed'), K1) === 'true', '... and he is marked under "Players I won\'t offer"');
  const K2 = give1.find((x) => x !== K1) || give0[1];
  await page.evaluate((x) => document.querySelector('#ds-k [data-k="p:' + x + '"]').click(), K2); await page.waitForTimeout(300);
  ok((await store())[K2].g === 'keep' && !(await page.$$eval('#ds-out .deal', (d) => d.flatMap((x) => [...x.querySelectorAll('.deal-s > div:nth-child(2) a.plink')].map((a) => a.dataset.pid)))).includes(K2), '... a player marked there gets the same tag, and the deals change');
  await go('finder?mode=get&p=' + encodeURIComponent(target)); await page.waitForSelector('#f-out table, #f-out .muted + .muted');
  const pk1 = await ids('#f-out'); ok(!pk1.includes(K1) && !pk1.includes(K2) && /2 untouchables left out/.test(await page.innerText('#f-out')), 'the Finder builds no package with an untouchable, and says so (' + pk0.length + ' of my players before, ' + pk1.length + ' now)');
  // (a player of mine for whom somebody would come back, and the first of those on the page: the one elsewhere closest to him in value, taken from the data, can be hurt
  // or further down the list, as on December 21, 2026; and N1 may be the smaller half of a deal, worth nobody of mine)
  const mine = await page.evaluate(() => { const E = DP.E, L = DP.lenses({}, true).model, v = (p) => E.dvWith(p, L), r = E.rosters.BHHC.slice().sort((a, b) => v(b) - v(a)).map((p) => p.id); return [5, 4, 6, 3, 7, 2, 8].map((i) => r[i]); });
  let x = mine[0], y = null;
  const give = async () => { await go('finder?mode=give&p=' + encodeURIComponent(x)); await page.waitForSelector('#f-t table'); };
  const nLeft = async () => +(/(\d+) "not interested" players? left out, by your own tags/.exec(await page.innerText('#f-out')) || [0, 0])[1];
  for (const m of mine) { x = m; await give(); y = (await ids('#f-t')).filter((id) => id !== N1)[0]; if (y) break; }
  const n0 = await nLeft(), there = !!y; await T(y, 'no'); await go('home'); await give();
  ok(there && !(await ids('#f-t')).includes(y) && await nLeft() === n0 + 1, '"Who could I get" leaves out a player you aren\'t interested in', [there, n0, await nLeft()]);
  await T(y, null);
  await T(N1, 'want'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => !/left out/.test(document.querySelector('#f-out').innerText)), '... and redraws when the tag changes');
  await go('finder?mode=get'); ok(await page.evaluate((id) => document.querySelector('#f-p option').value === id && /· target$/.test(document.querySelector('#f-p option').textContent), N1), 'a target comes first in the list');
  await T(N1, 'no');
  await go('team?view=strat'); await page.waitForFunction(() => /Buy targets|Sell candidates/.test(document.querySelector('#main').innerText), null, { timeout: 60000 }).catch(() => {});
  // (the list a team on the edge doesn't lean to is behind a line: opened here)
  for (const d of await page.$$('#t-strat details.st-late')) { await d.$eval('summary', (x) => x.click()); await page.waitForFunction((x) => !/Working it out/.test(x.textContent), d, { timeout: 60000 }).catch(() => {}); }
  const hub = await page.evaluate(() => [...document.querySelectorAll('#t-strat li a.plink')].map((a) => a.dataset.pid));
  const kids = await page.evaluate(() => { const l = [...document.querySelectorAll('#t-strat li')].map((x) => [x, DP.E.byId[(x.querySelector('a.plink') || { dataset: {} }).dataset.pid]]).filter((x) => x[1] && x[1].gm === DP.state.team), no = (x) => !!x.closest('.st-no'); return [l.filter((x) => !no(x[0]) && DP.core(x[1])).length, l.filter((x) => no(x[0]) && !(DP.core(x[1]) && /under team control|you sent /.test(x[0].textContent))).length]; });
  ok(!kids[0] && !kids[1], 'who is probably not for sale stands apart from the sell list, each with the reason', kids);
  ok(hub.length > 0 && !hub.includes(K1) && !hub.includes(K2) && !hub.includes(N1), 'the Team Hub\'s buy and sell lists leave them out');

  // ---- who to pick up and who to drop: the best pickup tagged "not interested", the first drop made an untouchable
  const pk = () => page.evaluate(() => { const E = DP.E, wi = E.lockWeek(), X = DP.pickupData('BHHC', wi), r = X.good[0], C = DP.lineupChk('BHHC', wi), f = (L) => L.filter((x) => x.how === 'drop').map((x) => x.p.id);
    return { best: r && r.gain > 0.01 ? r.p.id : '', drops: f(r ? r.R.moves : []), n: X.rows.length, room: C && C.room ? f(C.room.moves.concat(C.room.alt)) : [], low: DP.irCheck('BHHC').low.map((o) => o.p.id) }; });
  const p0 = await pk(), D1 = p0.drops[0] || p0.low[0]; await T(p0.best, 'no'); await T(D1, 'keep'); const p1 = await pk();
  ok(p0.best && p1.best && p1.best !== p0.best && p1.n === p0.n, 'the best pickup is somebody else once he is "not interested"; the table keeps him', [p0.best, p1.best]);
  ok(D1 && (!p1.drops.includes(D1) || p1.drops[p1.drops.length - 1] === D1 && p1.drops.length > 1) && !p1.low.includes(D1) && (!p1.room.length || p1.room[0] !== D1), 'an untouchable is the last one named to drop, or not named (Pickup Planner, lineup check, IR card)', [D1, p0.drops, p1]);
  await go('pickup'); await page.waitForSelector('#pk-best li, #pk-room'); const pp = await page.evaluate(() => [[...document.querySelectorAll('#pk-best a.plink[data-pid]')].map((a) => a.dataset.pid), [...document.querySelectorAll('#pk-room li a.plink[data-pid]')].map((a) => a.dataset.pid), document.querySelector('#pk-best').parentNode.innerText]);
  ok(pp[0].length && !pp[0].includes(p0.best) && !pp[1].includes(D1) && /1 "not interested" player left out, by your own tags/.test(pp[2]), 'the Pickup Planner names neither, and says so', pp);
  // all of them tagged: "nobody helps, your lineup is as good as the pool allows" was untrue
  const all = await page.evaluate((x) => DP.pickupData('BHHC', DP.E.lockWeek()).good.map((r) => r.p.id).filter((i) => i !== x), p0.best); await page.evaluate((L) => L.forEach((i) => DP.notes.set(i, 'no')), all); await go('home'); await go('pickup');
  ok(/Everyone who would help you that week is a player you aren't interested in\..*left out, by your own tags/.test((await page.innerText('#main')).replace(/\s+/g, ' ')) && !(await page.locator('#pk-best').count()), 'with every one of them tagged, it says that and not that nobody helps'); await page.evaluate((L) => L.forEach((i) => DP.notes.set(i, '')), all);
  await T(p0.best, ''); await T(D1, ''); ok(JSON.stringify(await pk()) === JSON.stringify(p0), 'without the tags it is as it was');

  // ---- yours or not; the list; the filter
  const m = await page.evaluate(([a, b]) => { const E = DP.E, p = E.byId[a], q = E.byId[b], g = [p.gm, q.gm], N = DP.notes; p.gm = 'SPG'; q.gm = 'BHHC'; const o = [N.tag(p), N.text(p) !== '', N.tag(q), N.off(p), N.off(q)]; p.gm = g[0]; q.gm = g[1]; return o.concat(N.tag(p), N.tag(q)); }, [K1, N1]);
  ok(JSON.stringify(m) === JSON.stringify(['', true, '', false, false, 'keep', 'no']), 'a tag stops counting when the player changes sides, the note stays', m);
  await go('radar?tab=watch&at=my-notes'); await page.waitForSelector('#wl-notes table');
  ok(await page.locator('#wl-notes tbody tr').count() === 3 && /Asked for in October\. <b>No<\/b>/.test(await page.evaluate(() => document.querySelector('#wl-notes').textContent)) && !(await wide()), 'the list has all three, the note as typed');
  await page.evaluate((id) => document.querySelector('[data-ndel="' + id + '"]').click(), K2); await page.waitForTimeout(200);
  ok(await page.locator('#wl-notes tbody tr').count() === 2 && !(await store())[K2], 'one is removed');
  await page.evaluate((id) => DP.notes.note(id, 'Written meanwhile'), N1); await page.click('#undo'); await page.waitForTimeout(200); r = await store();
  ok(r[K2] && r[K2].g === 'keep' && r[N1].t === 'Written meanwhile', 'and put back, without losing what was written about another player meanwhile', r);
  await page.evaluate(([a, b]) => { DP.notes.del(a); DP.notes.note(b, ''); }, [K2, N1]);
  // a starred prospect who signs his ELC isn't a Radar prospect any more: his star is still lit, and a tap takes it off
  const w = await page.evaluate(() => { const W = DP.watch, p = DP.E.P.find((x) => x.gm && x.nhl && x.ct === 'MNR'), k = DP.watchKey(p); W.toggle(k); p.ct = 'ELC1'; const o = [W.has(DP.watchKey(p))]; W.toggle(DP.watchKey(p)); o.push(Object.keys(W.all()).length); p.ct = 'MNR'; return o; });
  ok(w.join() === 'true,0', 'a star stays with a prospect who signs his ELC', w);
  { // an evening on the west coast: Greenwich is a day ahead, the reader isn't
    const c = await browser.newContext({ timezoneId: 'America/Los_Angeles' }), q = await c.newPage(); await q.clock.setFixedTime(new Date('2026-12-24T03:30:00Z')); await c.route(/^https?:/, (x) => x.abort()); await q.goto(K.URL0 + '#/rules'); await q.waitForSelector('#main .foot', { state: 'attached' });
    const d = await q.evaluate((id) => { DP.notes.set(id, 'want'); DP.watch.toggle(Object.keys(DP.radarView().by)[0]); window.dispatchEvent(new Event('beforeprint')); return [DP.notes.all()[id].d, Object.values(DP.watch.all())[0].d, (document.querySelector('.prt-h').textContent.match(/Printed (\w+ \d+)/) || [])[1]]; }, N1);
    ok(d.join() === '2026-12-23,2026-12-23,Dec 23', 'a tag, a star and a printed page carry the day it is where the reader is', d); await c.close(); }
  await go('players'); await page.waitForSelector('#main table');
  const F = page.locator('#main select').filter({ has: page.locator('option[value="t"]', { hasText: 'With a note' }) });
  if (await F.count()) { await page.tap('#main [data-r=flt]'); await F.first().selectOption('any'); await page.waitForTimeout(400); ok(await page.locator('#main .tbl-wrap tbody tr:visible').count() === 2, 'the Players table can show only them'); } else ok(false, 'the Players table has the filter');
  // hostile and broken stores
  const bad = []; for (const v of ['null', '[]', '"x"', '{"a":null}', '{"*zz*":{"g":"constructor","t":5}}', '{"__proto__":{"g":"keep"}}', '{broken']) { await page.evaluate((x) => localStorage.setItem('dp_notes', x), v); await page.reload(); await K.settle(page, 30000); await go('radar?tab=watch'); if (!(await page.locator('#wl-notes').count())) bad.push(v); }
  ok(!bad.length, 'a broken store never stops a page', bad);
  const out = sent.filter((u) => /notes|October|untouch/i.test(u)); ok(!out.length, 'nothing about any of it was sent anywhere', out);
  ok(!errs.length, 'no page errors', errs);
  console.log(`tags and notes: ${n - fails} checks passed, ${fails} failed`); await browser.close(); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
