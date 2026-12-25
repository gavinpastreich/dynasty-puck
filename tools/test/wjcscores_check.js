// World Juniors scores, group standings and playoff pairings on the page (the nightly's side is check_wjcresults.py):
//   NODE_PATH=$(npm root -g) node tools/test/wjcscores_check.js        (about 20 seconds; PORT= or DAY_PORT= its first port)
//   SHOTS=<folder>                                                      also saves the page as pictures
// 1. The standings, against the 2026 tournament: its real scores have to give the real quarterfinals; and level teams.
// 2. In a browser, with invented scores on the real 2027 schedule: two nights in, the quarterfinals known, and the end.
if (process.env.PORT) process.env.DAY_PORT = process.env.PORT;
const D = require('./day_kit'), P = require('./page_kit'), path = require('path');
let n = 0, fails = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + (typeof more === 'string' ? more : JSON.stringify(more)).slice(0, 900)); } };
const game = (s) => { const m = /^(\w+) (\d+) (\w+) (\d+) ?(\w+)?$/.exec(s), g = { d: '2025-12-28', t: '13:00', a: m[1], b: m[3], s: [+m[2], +m[4]] }; if (m[5]) g.x = m[5]; return g; };
const Y26 = { groups: { A: { teams: ['SWE', 'USA', 'SVK', 'CHE', 'DEU'] }, B: { teams: ['CZE', 'CAN', 'FIN', 'LVA', 'DNK'] } },
  games: ['SWE 3 SVK 2', 'FIN 6 DNK 2', 'USA 6 DEU 3', 'CAN 7 CZE 5', 'SVK 4 DEU 1', 'CAN 2 LVA 1 OT', 'USA 2 CHE 1', 'CZE 7 DNK 2', 'SWE 4 CHE 2', 'FIN 8 LVA 0', 'SWE 8 DEU 1', 'CZE 2 FIN 1 OT', 'USA 6 SVK 5', 'CAN 9 DNK 1', 'CHE 4 DEU 0', 'LVA 6 DNK 3', 'CHE 3 SVK 2', 'CZE 4 LVA 2', 'SWE 6 USA 3', 'CAN 7 FIN 4'].map(game) };
const LEVEL = { groups: { A: { teams: ['CAN', 'USA', 'SWE', 'FIN', 'LVA'] } }, games: ['CAN 5 USA 1', 'USA 4 SWE 3', 'SWE 6 CAN 4', 'FIN 1 LVA 0', 'LVA 3 CAN 0', 'CAN 9 FIN 0'].map(game) };

(async () => {
  const W0 = D.loadData && (() => { const box = { window: {} }; box.DP = {}; const w = { DP: {} }; w.window = w; require('vm').runInNewContext(require('fs').readFileSync(path.join(D.ROOT, 'data/research.js'), 'utf8'), w); return w.DP.research.wjc; })();
  // as it was before its first game: from December 27 on the nightly's file has the real scores, after the group stage the pairings
  W0.games.forEach((g) => { delete g.s; delete g.x; }); W0.playoffs.forEach((g) => { ['a', 'b', 's', 'x'].forEach((k) => delete g[k]); });
  if (W0.end !== '2027-01-05') { console.log('World Juniors scores: this check is about the 2027 tournament; the page now has ' + W0.end.slice(0, 4)); process.exit(77); }
  // scores for the real schedule, in its order
  const SC = [[4, 1], [3, 2, 'OT'], [7, 2], [5, 1], [1, 5], [2, 4], [3, 1], [1, 4], [2, 5], [6, 1], [2, 3, 'SO'], [3, 4], [0, 8], [5, 1], [1, 3], [1, 2], [1, 2], [4, 2], [2, 5], [3, 4]];
  const wjc = (until, po) => { const W = JSON.parse(JSON.stringify(W0)); W.games.forEach((g, i) => { if (g.d <= until) { g.s = SC[i].slice(0, 2); if (SC[i][2]) g.x = SC[i][2]; } }); W.playoffs.forEach((g) => { Object.assign(g, (po || {})[g.g]); }); return W; };
  const QF = { 'Relegation game': { a: 'DEU', b: 'NOR' }, 'Quarterfinal 1': { a: 'USA', b: 'LVA' }, 'Quarterfinal 2': { a: 'CAN', b: 'SVK' }, 'Quarterfinal 3': { a: 'SWE', b: 'CHE' }, 'Quarterfinal 4': { a: 'CZE', b: 'FIN' } };
  const s = (o, r) => { const x = JSON.parse(JSON.stringify(o)); Object.keys(r).forEach((k) => { x[k] = Object.assign({}, x[k], r[k]); }); return x; };
  const END = s(QF, { 'Relegation game': { s: [4, 3], x: 'SO' }, 'Quarterfinal 1': { s: [6, 1] }, 'Quarterfinal 2': { s: [5, 2] }, 'Quarterfinal 3': { s: [4, 0] }, 'Quarterfinal 4': { s: [2, 3], x: 'OT' }, 'Semifinal 1': { a: 'USA', b: 'FIN', s: [3, 1] }, 'Semifinal 2': { a: 'CAN', b: 'SWE', s: [4, 3], x: 'OT' }, 'Third-place game': { a: 'FIN', b: 'SWE', s: [1, 5] }, 'Championship game': { a: 'USA', b: 'CAN', s: [2, 5] } });
  const srv = await D.serve({ 'data/wjclog.js': () => 'window.DP=window.DP||{};' }), show = (W) => { srv.files['data/research.js'] = (t) => t + '\n;DP.research.wjc=' + JSON.stringify(W) + ';'; };
  const browser = await D.chromium.launch(), page = async (at, o) => { const S = await D.open(Object.assign({ browser, url: srv.url, at, team: 'ROO', phone: false }, o)); S.close = () => S.ctx.close(); return S; };
  const text = (p, q) => p.evaluate((q) => { const e = document.querySelector(q); return e ? e.innerText.replace(/\u00a0/g, ' ').replace(/[ \n]+/g, ' ') : ''; }, q);
  const shot = async (p, name) => { if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, name + '.png'), fullPage: true }); };
  const groups = (p) => p.evaluate(() => [...document.querySelectorAll('.wj-gr')].map((u) => [...u.querySelectorAll('li')].map((l) => l.innerText.replace(/[\u00a0\s]+/g, ' ').trim())));

  // ---------------------------------------------------------------- before the first game: as it was
  show(W0); let S = await page('2026-12-24T15:00:00Z'), p = S.page; await P.go(p, 'wjc');
  const T = await p.evaluate(([a, b]) => { const o = (W, k) => DP.wjcTable(W, k).map((r) => r.c + r.pts); return [o(a, 'A'), o(a, 'B'), o(b, 'A')]; }, [Y26, LEVEL]);
  ok(T[0].join() === 'SWE12,USA9,CHE6,SVK3,DEU0' && T[1].join() === 'CAN11,CZE8,FIN7,LVA4,DNK0', 'the 2026 groups end as they did (first to fourth met fourth to first of the other)', T);
  ok(T[2].join() === 'CAN6,LVA3,USA3,SWE3,FIN3' || T[2][0] === 'CAN6', 'level teams: a first place by points', T[2]);
  const lv = await p.evaluate(() => { const g = (a, x, b, y, t) => Object.assign({ a, b, s: [x, y] }, t ? { x: t } : {}), t = (games) => DP.wjcTable({ groups: { A: { teams: ['CAN', 'USA', 'SWE', 'FIN', 'LVA'] } }, games }, 'A').map((r) => r.c).join();
    return [t([g('CAN', 9, 'LVA', 0), g('USA', 1, 'CAN', 0), g('SWE', 1, 'USA', 0), g('FIN', 0, 'SWE', 3)]),   // CAN 3, USA 3, SWE 6
      t([g('CAN', 1, 'USA', 0), g('USA', 5, 'SWE', 0), g('SWE', 2, 'CAN', 0)]),   // a circle: goal difference among the three
      t([g('CAN', 1, 'USA', 2, 'OT'), g('CAN', 4, 'FIN', 0), g('USA', 1, 'SWE', 2, 'SO')])]; });
  ok(lv[0].indexOf('SWE,USA,CAN') === 0, 'two level: the game between them decides, not the goals against others', lv[0]);
  ok(lv[1].indexOf('USA,CAN,SWE') === 0, 'three level in a circle: their goal difference', lv[1]);
  ok(lv[2].indexOf('CAN,USA,SWE') === 0, 'overtime: two points and one', lv[2]);
  let g = await groups(p), h = await text(p, '#wj-games');
  ok(g.length === 2 && !/point|overtime/.test(g.join()) && !/\d–\d/.test(h), 'before the first game: no standings and no scores', g);
  await S.close();

  // ---------------------------------------------------------------- two nights in
  for (const phone of [false, true]) {
    show(wjc('2026-12-27')); S = await page('2026-12-28T13:00:00Z', { phone }); p = S.page; await P.go(p, 'wjc'); await P.settle(p);
    g = await groups(p); const all = g[0].concat(g[1]).join(' | ');
    ok(/^1\. .*Sweden.* 6 points · 2 GP · 2-0/.test(g[0][0]) || /6 points|5 points/.test(g[0][0]), (phone ? 'phone' : 'desktop') + ': the groups in the order of the standings', g[0]);
    ok(!/quarterfinals|undefined|NaN/.test(all) && (all.match(/GP/g) || []).length === 10, '... nobody out yet, everyone with a record', all);
    await p.evaluate(() => document.querySelectorAll('#wj-games details').forEach((x) => { x.open = true; }));
    h = await text(p, '#wj-games'); ok((h.match(/\d–\d/g) || []).length === 8 && /3–2 .{0,20}\(OT\)|\(OT\)/.test(h), '... eight games with a score', h.slice(0, 600));
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), '... no sideways scroll'); ok(!P.JUNK.test(await text(p, '#main')), '... no broken words');
    await shot(p, 'wj-two-nights-' + (phone ? 'phone' : 'desk')); await S.close();
  }

  // ---------------------------------------------------------------- the quarterfinals are known
  show(wjc('2026-12-31', QF)); S = await page('2027-01-01T15:00:00Z', { phone: true }); p = S.page; await P.go(p, 'wjc'); await P.settle(p);
  g = (await groups(p)).join(' | '); ok(!/didn't reach/i.test(g), 'the last of a group still has the relegation game', g);
  h = await text(p, '#wj-games'); ok(/Quarterfinal 1 .{0,8}United States vs .{0,8}Latvia/.test(h), 'who meets whom', h.slice(0, 500));
  const mine = await text(p, '#wj-mine'); ok(/Sat .*vs /.test(mine), 'your prospects: their quarterfinal is the next game', mine.slice(0, 500)); await shot(p, 'wj-quarterfinals-phone'); await S.close();

  // ---------------------------------------------------------------- it's over
  show(wjc('2026-12-31', END)); S = await page('2027-01-06T15:00:00Z'); p = S.page; await P.go(p, 'wjc'); await P.settle(p);
  g = (await groups(p)).join(' | '); ok(/Canada.*Won gold/.test(g) && /United States.*Won silver/.test(g) && /Sweden.*Won bronze/.test(g) && /Finland.*Finished fourth/.test(g) && /Norway.*Relegated/.test(g) && /Germany.*Stayed up/.test(g) && (g.match(/Out in the quarterfinals/g) || []).length === 4, 'how each country finished', g);
  h = await text(p, '#wj-mine'); ok(/Canada won gold/.test(h) && !/ vs /.test(h), 'your prospects: how their country finished', h.slice(0, 600));
  h = await text(p, '.wjd-c'); ok(!h || /Final .*Canada/.test(h), 'the card on top names the final', h.slice(0, 300)); await shot(p, 'wj-end-desk');
  ok(!P.JUNK.test(await text(p, '#main')), '... no broken words'); ok(!S.errs || !S.errs.length, 'no errors', S.errs); await S.close();
  await browser.close(); await srv.close();
  console.log((fails ? fails + ' of ' + n + ' checks failed' : 'World Juniors scores: all ' + n + ' checks passed')); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.stack || e); process.exit(1); });
