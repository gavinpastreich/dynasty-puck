// The Offseason Planner and the auction room as one path (docs/BUILD_NOTES.md "My summer"), about 30 seconds:
//   node tools/test/summer_check.js        needs Playwright
// 1. cap space, open spots, money per open spot and the most on one player: the planner (DP.auctionMoney), the auction room's
//    rules on the same calls and HQ's projected setup say the same for all 14 teams, on HQ's calls and on random ones; and
//    three teams read them off both pages
// 2. a manager's way through it on a phone: calls, the space each choice leaves, targets, My plan, then the calls suggested
//    in the auction room, sent only on a tap; nothing of the plan in any request
// 3. what is kept on the device: one place for each thing, old "win him back" marks moved over, last summer's calls gone
// 4. the next step in December, after the season, and in the auction room before, during and after the auction
const K = require('./page_kit.js');
let n = 0, fails = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 500)); } else console.log('ok  ', m); };
(async () => {
  const asked = [], S = await K.open({ phone: true, team: 'BHHC', first: 'offseason', ask: (d) => { asked.push(d.message()); d.accept(); } }), { page, errs, browser } = S, sent = [];
  page.on('request', (r) => { if (/^https?:/.test(r.url()) && !(r.method() === 'GET' && /^http:\/\/127\.0\.0\.1:\d+\/[^?]*(\?v=\d{4}-\d\d-\d\d[T0-9%A:]*)?$/.test(r.url()))) sent.push(r.url() + ' ' + (r.postData() || '')); });   // (the site's own files, with their version, are what a server on this machine hands out; headshots don't count, below)
  const step = () => page.locator('#os-step').innerText().then((t) => t.replace(/\s+/g, ' ')), go = (r) => K.go(page, r, 20000);
  const store = (k) => page.evaluate((x) => DP.U.store.get(x, null), k), wide = () => page.evaluate(() => document.documentElement.scrollWidth > 391);

  // ---- 1. the four figures
  const num = await page.evaluate(() => {
    const E = DP.E, bad = [], F = (x) => [x.space, x.open, x.per, x.most].join('/');
    let seed = 7, tried = 0; const rnd = (k) => { seed = (seed * 48271) % 2147483647; return seed % k; };
    E.teams.forEach((t) => {
      const calls = DP.planFor(t, {}).rows.filter((r) => r.ch && r.ch.y === 1 && r.ch.kind !== 'rebuy');
      for (let i = 0; i < 5; i++) {
        const pl = { _s: E.YEARS[1] }; if (i) calls.forEach((r) => { if (rnd(3)) { const v = +r.ch.opts[rnd(r.ch.opts.length)][0]; pl[r.p.id] = r.ch.kind === 'elc' ? { elc: v } : { dec: { 1: v } }; } });
        if (i) DP.U.store.set('plan_' + t, pl); else DP.U.store.del('plan_' + t);
        const a = DP.auctionMoney(t), S0 = DPA.create(DP.AU.hqSetup({ paths: DP.planPaths(t) }), 1), r = DPA.room(S0, t), b = { space: r.money, open: r.spotsLeft, per: r.spotsLeft > 0 ? Math.max(0, Math.round(r.money / r.spotsLeft)) : 0, most: DPA.capFor(S0, t, '') };
        if (F(a) !== F(b)) bad.push([t, i, F(a), F(b)]);
        // the same calls made in the room, one by one, on the auction as the commissioner sets it up
        const S1 = DPA.create(DP.AU.hqSetup(), 1); let err = '';
        calls.forEach((c) => { const e = pl[c.p.id]; if (!e) return; const x = DPA.apply(S1, { a: { type: 'call', pid: String(c.p.id), y: e.elc !== undefined ? e.elc : e.dec[1] }, by: { t: t }, at: 2 }); if (x && (x.err || x.ok === false)) err = x.err; });
        const q = DPA.room(S1, t); if (err || [q.money, q.spotsLeft].join('/') !== [a.space, a.open].join('/')) bad.push([t, i, 'made in the room', err || [q.money, q.spotsLeft].join('/'), F(a)]);
        // later seasons too, where every call runs on as HQ has it
        for (let k = 1; k < 5; k++) { const y = DP.planFor(t, DP.planOf(t)).yrs[k + 1], s = DPA.seasonRoom(S0, t, k); if (Math.abs(Math.round(y.space * 100) - s) > 12) bad.push([t, i, 'season ' + k, y.space, s]); }
        tried++;
      }
      DP.U.store.del('plan_' + t);
    });
    return { bad, tried, teams: E.teams.length };
  });
  ok(num.teams === 14 && num.tried === 70 && !num.bad.length, `the planner, the room's projected setup and calls made in the room give the same cap space and open spots (${num.teams} teams, ${num.tried} sets of calls)`, num.bad.slice(0, 5));
  for (const t of ['BHHC', 'M.M', 'SPG']) {
    await page.evaluate((x) => { const r = DP.planFor(x, {}).rows.filter((y) => y.ch && y.ch.y === 1 && y.ch.kind === 'dec')[0]; if (r) DP.U.store.set('plan_' + x, { [r.p.id]: { dec: { 1: +r.ch.opts[1][0] } } }); }, t);
    const read = (sel) => page.$$eval(sel, (a) => a.map((e) => e.textContent.trim()));
    await go('offseason?team=' + t); const a = await read('.pl-money .v');
    await go('offseason?tab=auction&team=' + t); const b = await read('.pl-money .v');
    await go('auction-plan?team=' + t); const c = await read('.aur-gpf b');
    ok(a.length === 4 && a.join() === b.join() && a.join() === c.join(), `${t}: the roster planner, the auction plan and My plan read ${a.join(', ')}`, { b, c });
  }
  await page.evaluate(() => ['BHHC', 'M.M', 'SPG'].forEach((t) => DP.U.store.del('plan_' + t)));

  // ---- 2. a manager's way through it
  const Y0 = await page.evaluate(() => DP.yr(0)); await page.evaluate((y) => { DP.nowOverride = y + '-12-20T15:00:00Z'; }, Y0);
  await go('offseason');
  const N = await page.locator('#pl-calls .aur-call').count();
  ok(N > 3 && (await step()).includes(`decide on your ${N} contract calls`) && /trades are open until \w+ \d+/.test(await step()), 'December: the first step is the calls, and it is a draft: ' + (await step()));
  await page.tap('[data-step]');
  // (the whole box between the header and the bottom bar: it only drew a ring around a select under the bar)
  const inView = () => page.evaluate(() => { const a = document.activeElement, b = a.closest('.aur-call'), r = b && b.getBoundingClientRect(); return !!r && a === document.querySelector('#pl-calls select') && r.top >= document.querySelector('header.top').getBoundingClientRect().bottom && r.bottom <= document.getElementById('tabbar').getBoundingClientRect().top; });
  ok(await page.waitForFunction(() => { const y = window.scrollY, was = window._y; window._y = y; return y > 50 && y === was; }, null, { timeout: 5000, polling: 150 }).then(inView, inView), '"Start" goes to the first one, in view between the header and the bottom bar');
  // what the space counts stands under it, in numbers that add up, and the players leaving are in order of salary, all of them a tap away
  const cn = await page.evaluate(() => { const E = DP.E; return { note: document.querySelector('.pl-counts').textContent, bad: E.teams.filter((t) => { const X = DP.callsIn(t), M = DP.auctionMoney(t); const cost = DP.planFor(t, {}).rows.filter((r) => r.ch && r.ch.y === 1 && r.ch.kind !== 'rebuy').map((r) => r.cost[1] || 0); return X.list.length !== cost.length || Math.abs(X.signed - M.space - 100 * E.sum(cost)) > 0.6 || Math.abs(X.signed / 100 - E.teamCap(t)[1].space) > 0.006; }), signed: DPA.fmtM(DP.callsIn('BHHC').signed) }; });
  ok(!cn.bad.length && cn.note.includes(`the site's pick (★) on your ${N} contract calls until you decide`) && cn.note.includes('it is ' + cn.signed), 'the cap space says what it counts, and what it is without that (the cap page\'s space, all 14 teams): ' + cn.note, cn.bad);
  await page.tap('.pl-gone [data-xrows]');
  const gone = await page.evaluate(() => { const a = [...document.querySelectorAll('.pl-gone li .plink')].filter((x) => x.getClientRects().length).map((x) => x.dataset.pid), sal = a.map((id) => DP.E.byId[id].sal26); return { a, sal, all: DP.planFor('BHHC', {}).rows.filter((r) => r.ch && r.ch.kind === 'rebuy' && r.status[0] !== 'UFA').length, focus: document.activeElement.dataset.pid, pay: a.map((id) => { const E = DP.E, p = E.byId[id], b = E.auctionPrice(p, 1), li = document.querySelector('.pl-gone li [data-pid="' + id + '"]').closest('li').textContent; return !b || li.includes('pay about ' + DP.U.m(E.htdTeam(p) === 'BHHC' ? E.htdPrice(b.mid) : b.mid)); }) }; });
  ok(gone.a.length === gone.all && gone.all > 6 && gone.sal.every((x, i) => !i || x <= gone.sal[i - 1]) && gone.focus === gone.a[5] && gone.pay.every(Boolean), `the ${gone.all} who leave are all there after a tap, highest salary first, each with what he would cost to win back`, gone);
  const lv = await page.evaluate(() => { const M = DP.auctionMoney('BHHC'), c = document.querySelector('#pl-calls select[data-kind=dec]'), id = c.dataset.plan; return [...c.options].filter((o) => o.value).map((o) => { const m = DP.auctionMoney('BHHC', { [id]: { dec: { 1: +o.value } } }); return [o.textContent, DPA.fmtM(m.space), M.space]; }); });
  ok(lv.length > 5 && lv.every((x) => x[0].includes('leaves ' + x[1])), 'each choice says the cap space it leaves: ' + lv[1][0], lv);
  const dec = page.locator('#pl-calls select[data-kind=dec]').first(), id = await dec.getAttribute('data-plan'), who = await page.evaluate((x) => DP.E.byId[x].n, id);
  await dec.focus(); await dec.selectOption('2'); await K.settle(page);
  ok(await page.evaluate((x) => document.activeElement.dataset.plan === x && document.activeElement.value === '2', id), 'the choice stays under the finger after the page follows it');
  ok((await step()).includes((N - 1) + ' of your ' + N) && /1 of \d+ decided/.test(await page.innerText('#pl-calls h2')), 'the count goes down: ' + (await step()));
  // the rest at HQ's own call, picked on purpose: they count as decided
  for (let i = 1; i < N; i++) { const s = page.locator('#pl-calls .aur-call.todo select').first(); await s.selectOption(await s.getAttribute('data-model')); await K.settle(page); }
  ok(/all decided/.test(await page.innerText('#pl-calls h2')) && /pick who to go after with \$[\d.]+M for \d+ open spot/.test(await step()), 'then the targets: ' + (await step()));
  ok(!(await wide()), 'nothing sticks out on a phone');
  await page.tap('#os-step a'); await page.waitForSelector('#ap-pool table', { state: 'attached', timeout: 20000 });
  await page.$$eval('#main .card[data-fold]:not(.fo) .fold-b', (b) => b.forEach((x) => x.click())); await K.settle(page);   // the budgets and the pool start closed on a phone
  ok(await page.evaluate((x) => /tab=auction/.test(location.hash) && ![...document.querySelectorAll('#au-plan [data-gpadd]')].some((b) => b.dataset.gpadd === x), id), who + ', kept for 2 years, is not among the players to win');
  const pick = await page.$$eval('#au-plan [data-gpadd]', (b) => [b[0].dataset.gpadd, b[1].dataset.gpadd]);
  for (const p of pick) await page.tap('#au-plan [data-gpadd="' + p + '"]');
  const mine = (await page.innerText('#au-mine')).replace(/\s+/g, ' ');
  ok((mine.match(/no price yet/g) || []).length === 2 && /of \$[\d.]+M at your prices \(the minimum bid where you typed none\), leaving/.test(mine) && !/the site's/.test(mine) && /set your own prices: your 2 targets have none yet/.test(await step()), 'two targets go on the plan, with no price from the site, and add up at the minimum bid: ' + (await step()));
  ok(!(await wide()), 'and that fits a phone too');
  const key = await page.evaluate(() => 'aur_plan_dp-' + DP.E.YEARS[1] + '_BHHC');
  const P = await store(key); ok(P && P.L.map((r) => r.id).join() === pick.join(), 'they are in the plan the auction room reads, not in a second one');
  await go('offseason'); await page.evaluate(() => DP.unfold(document.querySelector('table.plan')));
  ok(await page.evaluate(() => { const T = DP.myPlan.won('BHHC'), a = DP.planFor('BHHC', DP.planOf('BHHC')).yrs[1], b = DP.planFor('BHHC', DP.planOf('BHHC'), T).yrs[1], f = [...document.querySelectorAll('table.plan tfoot tr')].map((r) => r.innerText).join(' ');
    return b.n === a.n + 2 && Math.abs(a.space - b.space - DP.E.sum(T.map((x) => x.pay))) < 0.001 && f.includes('with your 2 targets won') && f.includes(DP.U.m(b.space)); }), 'the season table counts both at their target price');
  await page.tap('#os-step a'); await page.waitForSelector('.aur-gpr'); await K.settle(page);
  ok(await page.locator('.aur-gpr').count() === 2 && /your \d+ calls as you picked them on HQ's Offseason Planner/.test(await page.innerText('#aur-gps')), 'My plan has them, on the calls from the planner');
  for (const i of [0, 1]) { await page.fill('.aur-gpr >> nth=' + i + ' >> [data-gpi=t]', '3'); await page.fill('.aur-gpr >> nth=' + i + ' >> [data-gpi=s]', '4'); }
  await go('offseason'); ok(/Your plan is set: 2 targets, \$[\d.]+M of your/.test(await step()) && /next summer/.test(await step()), 'with prices of their own it is set: ' + (await step()));

  // a practice room with the calls still to make: suggested, never sent without the tap
  asked.length = 0;
  await page.evaluate(() => { DP.nowOverride = null; }); await go('auction-setup?practice=1');
  const box = page.locator('label', { hasText: 'Make my contract calls first' }).locator('input'); await box.check();
  await page.locator('button', { hasText: /Start a practice auction/ }).first().click(); await page.waitForFunction(() => DP.AU.v && DP.AU.v.status === 'setup', null, { timeout: 15000 });
  await page.evaluate(() => { if (DP.AU.me().t !== 'BHHC') throw new Error('practice as ' + DP.AU.me().t); });
  await go('auction-calls');
  const made = () => page.evaluate(() => DP.AU.v.calls.filter((c) => c.t === 'BHHC' && c.pick != null).length);
  const inf = (await page.innerText('#aur-cxm')).replace(/\s+/g, ' ');
  ok(/From your Offseason Planner on this device/.test(inf) && inf.includes(who + ', 2 yrs') && await made() === 0, 'the room\'s Contract calls suggest them, and none is made yet');
  ok(await page.evaluate((x) => { const b = document.querySelector('[data-call="' + x + '"].idea'); return !!b && b.dataset.y === '2' && b.getAttribute('aria-pressed') === 'false'; }, id), 'the suggested button is marked, not pressed');
  ok(!(await wide()), 'and it fits a phone');
  const b4 = await page.evaluate(() => { const a = DP.auctionMoney('BHHC'); return [a.space, a.open]; });
  await page.tap('[data-cx=ideas]'); await page.waitForFunction((k) => DP.AU.v.calls.filter((c) => c.t === 'BHHC' && c.pick != null).length === k, N, { timeout: 15000 }).catch(() => {});
  await page.waitForFunction(() => !document.querySelector('[data-cx=ideas]'), null, { timeout: 5000 }).catch(() => {});   // the page redraws a moment after the last call
  const r5 = await page.evaluate(() => { const r = DPA.room(DP.AU.state(), 'BHHC'); return [r.money, r.spotsLeft]; });
  ok(asked.length === 1 && asked[0].includes(who + ': 2 yrs') && await made() === N && r5.join() === b4.join() && !(await page.locator('[data-cx=ideas]').count()), `one tap and a yes make all ${N}, and the room then has the planner's cap space and open spots`, { asked, r5, b4 });
  // the same room run to its end: one target won, one lost past the stop, one never put up
  const R9 = await page.evaluate(async ([a, b]) => { const U = DP.AU, out = [], act = async (x) => { const r = await U.act(x); if (!r.ok) out.push(x.type + ': ' + r.err); }, S = () => U.state();
    await act({ type: 'cm.start' }); await act({ type: 'cm.pause' }); const c = Object.keys(S().pool).find((x) => x !== a && x !== b && !S().pool[x].out && !S().lots.some((l) => l.pid === x)); U.planToggle(c);
    await act({ type: 'cm.assign', pid: a, team: 'BHHC', amt: 350 }); await act({ type: 'cm.assign', pid: b, team: 'SPG', amt: 500 }); await act({ type: 'cm.end' }); return out; }, pick);
  await go('auction-plan'); const went = (await page.innerText('#aur-gps')).replace(/\s+/g, ' ');
  ok(!R9.length && /How your plan went You won 1 of the 2 targets that sold, for \$[\d.]+M \(\$[\d.]+M at your target prices\)\. The one you lost went past your stop\. 1 target never came up/.test(went), 'after the auction: ' + went.slice(went.indexOf('How your plan')), { R9, went });
  await go('offseason'); ok(/Your plan is set/.test(await step()) && !(await page.innerText('#pl-calls')).includes('Made in the auction room'), 'a practice room changes nothing on the planner');
  ok(await page.evaluate(() => /real=1/.test(document.querySelector('#os-step a').getAttribute('href'))), '... and "My plan" opens the real one from there');

  // ---- 3. what is kept
  await page.evaluate(() => { const t = 'BHHC', p = DP.planFor(t, {}).rows.find((r) => r.ch && r.ch.kind === 'rebuy').p, U = DP.U; window.__p = p.id; U.store.set('plan_' + t, { [p.id]: { rebuy: 1 }, '*nobody*': { elc: 1 } }); });
  await go('rules'); await go('offseason');
  ok(await page.evaluate(() => { const U = DP.U, a = U.store.get('plan_BHHC', {}), b = U.store.get('aur_plan_dp-' + DP.E.YEARS[1] + '_BHHC', null); return !a[window.__p] && b.L.filter((r) => r.id === window.__p).length === 1 && b.L.length === 3 && b.L[0].t === 300 && !DP.planOf('BHHC')['*nobody*']; }), 'an old "win him back" mark moves to the plan once, and a player who left the team is dropped');
  await page.evaluate((x) => DP.U.store.set('plan_BHHC', { _s: '1999-00', [x]: { dec: { 1: 3 } } }), id); await go('rules'); await go('offseason');
  ok(/0 of \d+ decided/.test(await page.innerText('#pl-calls h2')), 'calls kept for another summer don\'t count for this one');

  // ---- 4. the next step through the year (the clock moved; the auction room's answers made up)
  const at = async (d, room, calls) => { await page.evaluate(([d, room, calls]) => { DP.nowOverride = d; window.__r = window.__r || [DP.roomNow, DP.roomCalls]; DP.roomNow = room ? () => room : window.__r[0]; DP.roomCalls = calls ? () => calls : window.__r[1]; }, [d, room, calls]); await go('rules'); await go('offseason'); const l = page.locator('#os-step a'); return [await step(), (await l.count()) ? await l.getAttribute('href') : null]; };
  const Y1 = await page.evaluate(() => DP.yr(1)); let r = await at(Y1 + '-02-20T15:00:00Z');
  ok(/decide on your/.test(r[0]) && !/trades are open/.test(r[0]), 'after the trade deadline: no word on open trades', r);
  r = await at(Y1 + '-07-05T15:00:00Z'); ok(/You make them for real in the auction room, before it opens/.test(r[0]), 'July: ' + r[0], r);
  const R = { status: 'setup', left: 3, open: true, by: 'Fri, Jul 9, 8:00 PM', at: 'Mon, Jul 12' };
  r = await at(Y1 + '-07-05T15:00:00Z', R); ok(/make your 3 contract calls in the auction room by Fri, Jul 9/.test(r[0]) && r[1] === '#/auction-calls', 'signed in, calls to make: ' + r[0], r);
  r = await at(Y1 + '-07-05T15:00:00Z', Object.assign({}, R, { left: 0, open: false }), { [id]: 3 });
  ok(/target/.test(r[0]) && (await page.innerText('#pl-calls')).includes('Made in the auction room: 3 yrs') && await page.evaluate((x) => DP.planOf('BHHC')[x].r === 1, id), 'calls made in the room stand on the planner: ' + r[0], r);
  r = await at(Y1 + '-07-15T15:00:00Z', { status: 'live', left: 0 }); ok(r[1] === '#/auction-room', 'while it runs: ' + r[0], r);
  r = await at(Y1 + '-07-25T15:00:00Z', { status: 'done', left: 0 }); ok(/auction-plan/.test(r[1]), 'after it: ' + r[0], r);
  await go('fa'); const rise = await page.locator('#fa-rise').textContent().catch(() => ''); ok(/Free agents who finished \d{4}-\d\d on the rise/.test(rise) && /when the season ended/.test(rise) && !/recent promotions/.test(rise), 'Free Agents in the summer: the list says it is how the season ended', rise.slice(0, 200));
  await go('player/' + await page.evaluate(() => encodeURIComponent(DP.E.P.filter((p) => p.pre && p.nt26 && typeof p.av === 'number' && !DP.offNhl(p)).sort((a, b) => b.DV - a.DV)[0].id)));
  const pt = (await page.locator('#main').innerText()).replace(/\s+/g, ' ');
  ok(/Next 7 days no games/.test(pt) && !/games left \(|Playoff final \(\d/.test(pt), 'a player in the summer: no games left to share out, none counted for the finished final', (/.{0,80}(games left|Playoff final \().{0,60}/.exec(pt) || [pt.slice(0, 200)])[0]);
  await at(null);
  const out = sent.filter((u) => !/^https:\/\/assets\.nhle\.com\/mugs\/\S+ $|\/api\/hello $/.test(u));   // (nor does asking whether there is an auction server: nothing goes with it)
  ok(!out.length, 'nothing about any of it was sent anywhere', out.slice(0, 3));
  ok(!errs.length, 'no errors on any page', errs.slice(0, 3));
  await browser.close();
  console.log('My summer: ' + (n - fails) + ' checks passed, ' + fails + ' failed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
