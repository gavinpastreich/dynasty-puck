// Draft day (assets/js/pages-draftday.js: the Draft Center's tab that follows the league's prospect draft), about 20 seconds:
//   node tools/test/draftday_check.js        needs Playwright
// 1. the order is a projection and says so, every pick with its owner; a whole draft entered on a phone: from the list, by name,
//    a name the site doesn't know, nobody twice, a skipped, a forfeited and a traded pick, an earlier one corrected, undo
// 2. all of it there after a reload; a setup code takes it along; a damaged copy never stops the page
// 3. results: by pick and by team, as text, picture and CSV; the board for a TV, which follows a second window; no sideways scroll
const K = require('./page_kit.js');
let n = 0, fails = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 500)); } else console.log('ok  ', m); };
(async () => {
  const asked = [], S = await K.open({ phone: true, team: 'BHHC', ask: (d) => { asked.push(d.message()); d.accept(); } }), { page, errs, browser, ctx } = S, sent = [];
  page.on('request', (r) => { if (/^https?:/.test(r.url()) && !(r.method() === 'GET' && /^http:\/\/127\.0\.0\.1:\d+\/[^?]*(\?v=\d{4}-\d\d-\d\d[T0-9%A:]*)?$/.test(r.url())) && (r.postData() || !/live-data/.test(r.url()))) sent.push(r.url()); });   // (the live job's files are only read)
  const go = (v) => K.go(page, 'draft?tab=day' + (v ? '&v=' + v : ''), 20000), wide = () => page.evaluate(() => document.documentElement.scrollWidth > 391);
  const st = () => page.evaluate(() => { const s = DP.draftDay.board(); return { o: s.o, live: !!s.live, fin: s.fin, at: DP.draftDay.clockAt(s.o), u: s.u.length }; });
  const kept = () => page.evaluate(() => localStorage.getItem('dp_' + DP.draftDay.key())), text = (sel) => page.innerText(sel).then((t) => t.replace(/\s+/g, ' '));
  const tap = async (sel) => { await page.tap(sel); await page.waitForTimeout(60); }, first = () => page.evaluate(() => document.querySelector('[data-pick]').closest('li').querySelector('a, b').textContent);

  // ---- before the first pick
  await go();
  let s = await st(); const truth = await page.evaluate(() => ({ rounds: DP.league.rounds, n: DP.E.teams.length, y: DP.E.Y0 + 1, order: DP._mock.order().map((x) => [x.r, x.orig, x.owner].join()), over: DP.E.seasonOver() }));
  ok(s.live && s.o.length === truth.rounds * truth.n && !(await kept()), truth.rounds + ' rounds of ' + truth.n + ', nothing kept yet');
  ok(s.o.map((x) => [x.r, x.f, x.t].join()).join('|') === truth.order.join('|'), 'the Mock Draft\'s order, each pick with its owner on Fantrax');
  ok(truth.over || /projection until the season is over/.test(await text('#dd-st')), 'the order says it is a projection');
  if (!truth.over) {   // in December it read like the draft itself: "On the clock", and nothing about when
    ok(/^The draft is in the summer, after the season \(no day set yet\)\. Until then this page is a try-out/.test(await text('#dd-st')) || await page.evaluate(() => !!DP.leagueDay('draft')), 'it says when the draft is, and that this is a try-out', await text('#dd-st'));
    const day = await page.evaluate(() => { const was = DP.meta.dates; DP.meta.dates = [{ date: DP.E.Y0 + 1 + '-07-11', name: 'Prospect draft' }]; DP.render(); const t = document.querySelector('#dd-st').innerText; DP.meta.dates = was; DP.render(); return t.replace(/\s+/g, ' '); });
    ok(/^The draft is \w{3}, Jul 11\. Until then/.test(day), '... with the day once the commissioner has set one', day); await K.settle(page, 20000);
    ok(/On the clock in this try-out/i.test(await text('#dd-top')) && /^Who would /.test(await text('#dd-avh')), 'who would take whom, not who did');
    const off = await page.evaluate(() => { const o = DP.draftDay.board().o; return [...document.querySelectorAll('.dd-or li')].map((l, i) => { const a = DP.pickAt({ year: DP.E.Y0 + 1, round: o[i].r, orig: o[i].f }), m = /\(([\d.]+) on average\)/.exec(l.innerText); return (m ? m[1] : DP.pickLabel(i + 1)) === a ? 0 : DP.pickLabel(i + 1) + ' / ' + a; }).filter(Boolean); });
    ok(!off.length, 'a pick whose average place, as on every other page, is another one says so', off);
  }
  const mine = s.o.findIndex((x) => x.t === 'BHHC');
  ok(new RegExp('You pick ' + (await page.evaluate((i) => DP.U.ord(i + 1), mine)) + ', in ' + mine + ' picks?').test(await text('#dd-top')) || mine === 0, 'your next pick and how far off it is', await text('#dd-top'));
  const tr = s.o.findIndex((x) => x.t !== x.f); if (tr >= 0) ok(/ from /.test(await text('.dd-or li >> nth=' + tr)), 'a traded pick says whose it was');
  await page.waitForSelector('.dd-s .nw', { timeout: 5000 }); ok(/still there at/.test(await text('#dd-av')), 'the odds a player lasts to your pick');
  ok(!(await wide()) && await page.evaluate(() => [...document.querySelectorAll('.dd-pick, .dd-star, .dd-ed, .dd-act .btn')].every((b) => b.getBoundingClientRect().height >= 40)), 'it fits a phone, with buttons a thumb can hit');

  // ---- the first picks, by hand
  const p1 = await first(); await tap('[data-pick]'); s = await st();
  ok(s.o[0].p.n === p1 && s.at === 1 && !s.live && (await text('#toast')).includes(p1 + ' to '), 'one tap: the player goes to the team on the clock', s.o[0]);
  await tap('#toast button'); s = await st(); ok(s.at === 0 && s.live && !(await kept()), 'Undo on the message puts everything back');
  await tap('[data-pick]'); const p2 = await first(); await tap('[data-pick]'); await tap('[data-dd=undo]'); s = await st(); ok(s.at === 1 && s.o[0].p.n === p1 && !s.o[1].p, 'the Undo button takes back the last one only');
  await page.fill('#dd-q', p1); await page.waitForTimeout(80); ok(/went at 1\.01/.test(await text('#dd-av')) && !(await page.$('[data-pick], [data-add]')), 'a player who is gone can\'t be picked again, and it says where he went', await text('#dd-av'));
  await page.fill('#dd-q', p2.split(' ').pop().slice(0, 5).toLowerCase()); await page.waitForTimeout(80); await tap('[data-pick]'); s = await st(); ok(s.o[1].p.n === p2, 'found by a part of his name');
  await page.fill('#dd-q', 'Sven "Zz" <i>Testman'); await page.waitForTimeout(80); await tap('[data-add=G]'); s = await st();
  ok(s.o[2].p.n === 'Sven "Zz" <i>Testman' && s.o[2].p.g === 'G' && !(await page.$('#dd i')) && !(await page.inputValue('#dd-q')), 'a name the site doesn\'t know goes in as typed', s.o[2].p);
  ok(await page.evaluate(() => { const p = DP.E.P.filter((x) => x.gm)[0]; const i = document.querySelector('#dd-q'); i.value = p.n; i.dispatchEvent(new Event('input')); return /On a roster already/.test(document.querySelector('#dd-av').innerText) && !document.querySelector('[data-pick], [data-add]'); }), 'a player on a roster isn\'t offered');
  await page.fill('#dd-q', '');

  // ---- skipped, forfeited, traded, corrected
  await tap('[data-dd=skip]'); s = await st(); ok(s.o[3].x === 1 && s.at === 4, 'a skipped pick: the next team is on the clock');
  await tap('[data-ed="5"]'); await tap('[data-a=gone]'); s = await st(); ok(s.o[5].x === 2 && s.at === 4, 'a forfeited pick');
  await page.waitForTimeout(500); await tap('[data-pick]'); s = await st(); ok(s.at === 6, '... is passed over');
  const A = s.o[6].t, B = s.o.find((x, i) => i > 6 && x.t !== A).t;
  await tap('[data-dd=trade]'); await page.selectOption('#dd-A', A); await page.selectOption('#dd-B', B); await tap('.dd-tr > div:nth-child(1) .tog'); await tap('.dd-tr > div:nth-child(2) .tog'); await tap('#dd-do'); const s2 = await st(), moved = s2.o.map((x, i) => (x.t !== s.o[i].t ? i : -1)).filter((i) => i >= 0);
  ok(moved.length === 2 && moved[0] === 6 && s2.o[6].t === B && s2.o[moved[1]].t === A && /from /.test(await text('.dd-or li >> nth=6')), 'two picks change hands in a trade', moved);
  await page.waitForTimeout(500); const p6 = await first(); await tap('[data-pick]'); s = await st(); ok(s.o[6].p.n === p6 && s.o[6].t === B, 'the new owner makes the pick');
  await tap('[data-ed="1"]'); await tap('[data-a=who]'); await page.waitForTimeout(900);
  ok(/^1\.02: who did/.test(await text('#dd-avh')) && await page.evaluate(() => { const r = document.querySelector('#dd-avh').getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }), 'correcting an earlier pick: the list asks about that one, in view');
  const c2 = await first(); await tap('[data-pick]'); s = await st(); ok(s.o[1].p.n === c2 && s.at === 7 && (await page.evaluate((x) => [...document.querySelectorAll('#dd-av li')].some((l) => l.innerText.includes(x)), p2)), '... and the first one is back on the list');
  await tap('[data-ed="3"]'); await tap('[data-a=who]'); await page.waitForTimeout(500); await tap('[data-pick]'); s = await st(); ok(s.o[3].p && !s.o[3].x && s.at === 7, 'the skipped pick is made later');

  // ---- a reload, the order by hand, the rest of the draft
  const was = await kept(); await page.reload(); await K.settle(page, 20000); ok(await kept() === was && (await st()).at === 7, 'all there after a reload');
  await tap('[data-dd=order]'); await tap('.dd-set li:nth-child(13) [data-mv="1"]'); await page.selectOption('.dd-set li:nth-child(14) select', { value: '11' }); await tap('#dd-ok'); const s3 = await st();
  const r1 = s.o.slice(0, truth.n).map((x) => x.f), want = r1.slice(); want.splice(12, 0, want.splice(13, 1)[0]); want.splice(11, 0, want.splice(13, 1)[0]);
  ok(s3.fin && [0, 1, 2].slice(0, truth.rounds).every((r) => s3.o.slice(r * truth.n, (r + 1) * truth.n).map((x) => x.f).join() === want.join()) && s3.o[1].p.n === c2, 'the order set by hand counts in every round, and entered picks stay', want);
  await page.waitForTimeout(500);
  const left = await page.evaluate(() => { let k = 0; while (document.querySelector('[data-pick]') && DP.draftDay.clockAt(DP.draftDay.board().o) >= 0 && k < 60) { document.querySelector('[data-pick]').click(); k++; } return k; });
  s = await st(); const names = s.o.filter((x) => x.p).map((x) => x.p.n);
  ok(s.at === -1 && left === s.o.length - 7 && names.length === s.o.length - 1 && new Set(names).size === names.length && /The draft is over/.test(await text('#dd-top')), 'the whole draft: ' + names.length + ' players, nobody twice, one pick forfeited', [left, names.length]);
  ok(!(await wide()), 'still no sideways scroll');

  // ---- results
  await go('results'); ok((await page.$$('#dd-rt tbody tr')).length === s.o.length && !(await wide()), 'results by pick');
  const grab = () => page.evaluate(() => { let t; const c = DP.U.copy; DP.U.copy = (x) => { t = x; }; document.querySelector('[data-do=copy]').click(); DP.U.copy = c; return t; });
  let t = await grab(); ok(s.o.every((x, i) => !x.p || t.includes(Math.ceil((i + 1) / truth.n) + '.' + String(i % truth.n + 1).padStart(2, '0') + ' ')) && names.every((x) => t.includes(x)) && /forfeited/.test(t) && / \(from /.test(t) && !/undefined|NaN/.test(t), 'copied as text: every pick, traded ones marked');
  ok(await page.evaluate(() => { let spec, csv; const c = DP.shareCard, d = DP.U.download; DP.shareCard = (x) => { spec = x; }; DP.U.download = (f, x) => { csv = x; }; document.querySelector('[data-do=img]').click(); document.querySelector('[data-do=csv]').click(); DP.shareCard = c; DP.U.download = d;
    const cv = DP.drawCard(spec), o = DP.draftDay.board().o; return cv.width === 1080 && spec.rows.filter((r) => r.kind === 'team').length === o.length && csv.split('\n').length === o.length + 1 && /^Pick,Overall,Round,Team,From,Player/.test(csv); }), 'as a picture and as CSV');
  await tap('[data-by=team]'); await page.selectOption('#dd-rd', '1'); t = await grab(); const teams = new Set(s.o.slice(0, truth.n).filter((x) => x.p).map((x) => x.t)).size;
  ok((await page.$$('.dd-teams > section')).length === teams && t.split('\n').filter((l) => /: 1\.\d\d /.test(l)).length === teams && !(await wide()), 'by team, for one round');

  // ---- the TV, and a second window
  const tv = await ctx.newPage(); tv.on('pageerror', (e) => errs.push(e.message)); await tv.setViewportSize({ width: 1920, height: 1080 }); await tv.goto(K.URL0 + '#/draft?tab=day&v=tv'); await tv.waitForSelector('.dd-tva', { timeout: 20000 });
  ok((await tv.$$('.dd-tva li')).length === s.o.length, 'the TV shows the whole draft once it is over');
  await go(); await tap('[data-dd=undo]'); await tap('[data-dd=undo]'); s = await st(); await tv.waitForSelector('.dd-tvc', { timeout: 5000 });
  const tvt = await tv.evaluate(() => { const px = (q) => { const e = document.querySelector(q); return parseFloat(getComputedStyle(e).fontSize); }; return { on: document.querySelector('.dd-tvc div b').textContent, last: document.querySelector('.dd-tvl li b').textContent, next: document.querySelectorAll('.dd-tvn li').length, big: px('.dd-tvc div b'), nm: px('.dd-tvl li b') }; });
  ok(tvt.on === await page.evaluate((c) => DP.U.teamName(c), s.o[s.at].t) && s.o.some((x) => x.p && x.p.n === tvt.last) && tvt.next >= 1 && tvt.big > 60 && tvt.nm > 30, 'and follows what is entered in another window, in big letters', tvt);
  await tv.close(); await go('tv'); ok(!(await wide()), 'the TV board on a phone: no sideways scroll');

  // ---- taken along, started over, damaged
  ok(await page.evaluate(() => { const k = DP.draftDay.key(), v = DP.setupNow()[k]; return !!v && !v.u && v.o.filter((x) => x.p).length > 30 && DP.SETUP.filter((x) => x.k.test && x.k.test(k))[0].ok({ y: 2027, o: [{ r: 1, f: 'nobody', t: '<b>' }] }) === undefined; }), 'a setup code takes the board along, and only a real one');
  await go(); await page.evaluate(() => { document.querySelector('.dd-more').open = true; }); await page.selectOption('#dd-lim', '2'); await page.waitForTimeout(1100); ok(/1:[0-5]\d left/.test(await text('.dd-now')), 'a time per pick, when one is set', await text('.dd-now'));
  await tap('[data-dd=clear]'); await page.waitForTimeout(700); s = await st(); ok(s.live && !(await kept()) && /Start over/.test(asked.join()), 'starting over asks first'); await tap('#toast button'); ok((await st()).o.filter((x) => x.p).length > 30, '... and can be undone');
  for (const bad of ['{"y":' + truth.y + ',"o":[{"r":1}],"u":[{"c":[[99,null]]}]}', '[1,2]', '"x"', '{"y":' + truth.y + ',"o":"x","s":"y"}']) { await page.evaluate((x) => { localStorage.setItem('dp_' + DP.draftDay.key(), x); DP.render(); }, bad); s = await st(); if (!s.live || s.o.length !== truth.rounds * truth.n) ok(false, 'a damaged board: ' + bad, s.o.length); }
  ok((await page.$$('[data-pick]')).length > 5, 'a damaged board: the page opens with the projection');
  await page.evaluate(() => { localStorage.removeItem('dp_' + DP.draftDay.key()); DP.render(); }); await tap('[data-pick]');
  await page.evaluate(() => { DP.nowOverride = new Date(+DP.E.seasonEnd() + 60 * 864e5).toISOString(); DP.render(); }); await page.waitForTimeout(300); ok(/started on .*before the season was over/.test(await text('#dd-st')), 'in the summer, a trial from the winter says so', await text('#dd-st'));
  await tap('#dd-st [data-dd=clear]'); await page.waitForTimeout(700); ok(/final standings and playoffs/.test(await text('#dd-st')), '... and once cleared, the order is the final one, to be checked');
  ok(await page.evaluate((y) => { const E = DP.E, was = [E.Y0, E.weeks[0].start]; E.Y0 = y; DP.nowOverride = y + '-09-15T12:00:00Z'; E.weeks[0].start = y + '-10-05'; DP.render(); const s = DP.draftDay.board(), o = [DP.draftDay.year() === y, s.o.length, /no longer has last season/.test(document.querySelector('#dd-st').innerText), s.o.every((x) => DP.league.picks.some((p) => p.year === y && p.round === x.r && p.orig === x.f && p.owner === x.t))];
    DP.league.drafts[y] = { picks: [1] }; o.push(DP.draftDay.year() === y + 1); delete DP.league.drafts[y]; E.Y0 = was[0]; E.weeks[0].start = was[1]; return o.join(); }, truth.y) === 'true,' + truth.rounds * truth.n + ',true,true,true', 'HQ on the new season before the draft: still this summer\'s, its order to be set');
  ok(!sent.length, 'nothing is sent anywhere', sent.slice(0, 3)); ok(!errs.length, 'no errors', errs.slice(0, 3));
  await browser.close(); console.log(fails ? '\n✗ ' + fails + ' of ' + n + ' failed' : '\n✓ draft day: ' + n + ' checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('✗ ' + (e.stack || e)); process.exit(1); });
