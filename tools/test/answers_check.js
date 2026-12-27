// The search box answers questions itself (assets/js/answers.js): what it says against the engine's own numbers for every team and for
// many players, what it must leave alone, and how it looks and works on a desk and a phone.
//   node tools/test/answers_check.js      (Playwright; about 30 s)
const kit = require('./day_kit.js');
let n = 0, bad = 0;
const ok = (c, what, got) => { n++; if (!c) { bad++; console.log('  ✗ ' + what + (got === undefined ? '' : ' | ' + JSON.stringify(got).slice(0, 500))); } };
(async () => {
  const t0 = Date.now(), { url } = await kit.serve({}), desk = await kit.open({ url, team: 'ROO', phone: false, first: 'standings' }), page = desk.page;
  const say = (q, p) => (p || page).evaluate((q) => DP.answers(q).map((x) => x.label), q);
  // about the league and my own team
  const R = await page.evaluate(() => { const E = DP.E, U = DP.U, lw = E.lockWeek(), me = 'ROO', wk = DP.planWeek(); return { lock: U.wk(E.weeks[lw]), dl: E.deadlineText(), opp: U.teamName(E.opponent(me, wk - 1)), nxt: U.teamName(E.opponent(me, E.nowWeek() + 1)), sp: U.m(E.teamCap(me)[0].space), sp1: U.m(E.teamCap(me)[1].space), pl: U.ord(DP.standPlace(me)), rec: (() => { const r = E.actual().rec[me]; return r.W + '-' + r.L + '-' + r.T; })(), po: E._bsim ? DP.poPct(E._bsim.res.find((x) => x.t === me).po) : null }; });
  const one = async (qs, words) => { for (const q of qs) { const a = await say(q); ok(a.length === 1 && words.every((w) => w === null || a[0].includes(w)), q, [a, words]); } };
  await one(['when do lineups lock', 'lock', 'When is the next lineup lock?', 'when do i have to set my lineup by'], [R.lock]);
  await one(['when is the trade deadline', 'deadline', "when's the deadline?", 'when do trades close'], [R.dl]);
  await one(['who do i play', 'my opponent', 'opponent', 'who am i playing this week'], [R.opp]);
  await one(['who do i play next week', 'next opponent'], [R.nxt]);
  await one(['cap space', 'how much cap space do i have', "what's my cap space", 'my cap', 'how much money do i have left'], [R.sp, R.sp1]);
  await one(['my record', 'what place am i in', 'my rank'], [R.pl, R.rec]);
  if (R.po) await one(['playoff odds', 'my playoff chances', 'can i make the playoffs', 'my title odds'], [R.po]);
  await one(['what week is it'], ['Week ']); await one(['when do the playoffs start', 'when does the season end'], ['playoffs']);
  // every team, by its name and by one word of it that no other team has
  const T = await page.evaluate(() => { const E = DP.E, U = DP.U, N = DP.jumpNorm, w = {}; E.teams.forEach((t) => N(U.teamName(t)).split(' ').forEach((x) => { w[x] = (w[x] || 0) + 1; }));
    return E.teams.map((t) => { const r = E.actual().rec[t], P = E.picksOf(t), y = Math.min(...P.map((p) => p.year)), g = E.history().weeks.filter((x) => x.games && x.games.length).slice(-1)[0].games.find((x) => x.a === t || x.b === t), m = g.a === t ? g.sa : g.sb;
      return { t, n: U.teamName(t), one: N(U.teamName(t)).split(' ').filter((x) => w[x] === 1 && x.length > 3).slice(-1)[0], sp: U.m(Math.abs(E.teamCap(t)[0].space)), rec: r.W + '-' + r.L + '-' + r.T, opp: U.teamName(E.opponent(t, DP.planWeek() - 1)), nr: P.filter((p) => p.year === y).length, y, last: m.W + '-' + m.L + '-' + m.T }; }); });
  for (const t of T) for (const name of [t.n, t.one].filter(Boolean)) {
    const A = await page.evaluate((nm) => ['cap space ' + nm, 'how much cap does ' + nm + ' have', nm + ' record', 'who does ' + nm + ' play', nm + "'s picks", 'did ' + nm + ' win last week'].map((q) => DP.answers(q).map((x) => x.label)), name);
    ok(A.every((a) => a.length === 1 && a[0].includes(t.n)), name + ': one line each, about that team', A);
    ok(A[0][0] === A[1][0] && A[0][0].includes(t.sp), name + ': cap space', [A[0], t.sp]); ok(A[2][0].includes(t.rec), name + ': record', A[2]); ok(A[3][0].includes(t.opp), name + ': opponent', A[3]);
    ok(A[4][0].includes(' ' + t.y + ' picks') && A[4][0].split(' · ')[0].split(': ')[1].split(', ').length === Math.max(1, t.nr), name + ': picks', A[4]); ok(A[5][0].endsWith(t.last), name + ': last week', [A[5], t.last]);
  }
  // players: 150 of them, by full name
  const P = await page.evaluate(() => { const E = DP.E, U = DP.U, seen = {}; E.P.forEach((p) => { seen[DP.jumpNorm(p.n)] = (seen[DP.jumpNorm(p.n)] || 0) + 1; }); const L = E.P.filter((p) => seen[DP.jumpNorm(p.n)] === 1), out = [];
    for (let i = 0; i < 150; i++) { const p = L[Math.floor(i * L.length / 150)], a = (q) => DP.answers(q).map((x) => x.label), who = a('who has ' + p.n), pay = a(p.n + "'s contract"), val = a(p.n + ' value'), inj = a('is ' + p.n + ' hurt');
      const bad = []; if (who.length !== 1 || !who[0].startsWith(p.n) || (p.gm ? !who[0].includes(U.teamName(p.gm)) : !/free agent|waivers/.test(who[0]))) bad.push(who);
      if (pay.length !== 1 || (p.gm && !pay[0].includes((p.sal26 ? U.sal(p.sal26) : '$0')))) bad.push(pay); if (val.length !== 1 || !val[0].includes(U.fmt(p.DV, 1))) bad.push(val); if (inj.length !== 1 || /not on the injury/.test(inj[0]) === !!p.inj) bad.push(inj); if (bad.length) out.push([p.n, bad]); }
    return out; });
  ok(!P.length, '150 players: whose, contract, value and injury', P.slice(0, 3));
  ok((await say('hughes contract')).length > 1, 'a last name of several: a line each', await say('hughes contract'));
  // left alone: pages, words and things it can't know
  for (const q of ['cap', 'salary', 'standings', 'picks', 'matchup', 'trade value', 'draft pick value', 'rank', 'who has the most goals', 'who should i trade', 'who plays today', 'who is hot', 'back to back', 'punt', 'what is dead cap', 'value', 'play', 'out', 'who to cheer for', 'compare makar and hughes', 'trade for makar', 'sell mackinnon', 'world juniors', 'season sim', 'rats', 'connor mcdavid', '2027', 'my', 'who', 'is', '???', ''])
    ok(!(await say(q)).length, 'no answer made up for "' + q + '"', await say(q));
  // in the box: first in the list, Enter opens the page behind it, and it reads whole on a phone
  await page.keyboard.press('/'); await page.keyboard.type('cap space gators'); await page.waitForTimeout(150);
  let s = await page.evaluate(() => ({ head: document.querySelector('#gresults .shead').textContent, first: document.querySelector('#gresults button').innerText.trim() })); ok(s.head === 'Answer' && /Worcester Gators.*cap space/.test(s.first), 'box: the answer comes first', s);
  await page.keyboard.press('Enter'); await page.waitForTimeout(500); ok(/^#\/cap\?.*team=btsay45/.test(await page.evaluate(() => location.hash)) && /Worcester Gators/.test(await page.evaluate(() => document.querySelector('#main').innerText)), 'box: Enter opens that team\'s cap page', await page.evaluate(() => location.hash));
  // deals and comparisons as people write them: every piece from somebody who has it, both sides where they belong
  { const D = await page.evaluate(() => { const E = DP.E, U = DP.U, me = 'ROO', last = (p) => p.n.split(' ').slice(1).join(' '), F = (q) => DP.jumpFind(q).filter((x) => x.kind === 'act').map((x) => x.label), opened = (q, i) => { const go = DP.go; let g = null; DP.go = (r, a, o) => { g = { r, o }; }; try { DP.jumpFind(q).filter((x) => x.kind === 'act')[i || 0].run(); } finally { DP.go = go; } return g; };
      const one = (t, k) => E.rosters[t].slice().sort((a, b) => b.DV - a.DV).filter((p) => DP.jumpPeople(last(p)).length === 1)[k || 0], R = [];
      E.teams.filter((t) => t !== me).forEach((t) => {
        const a = one(me), b = one(t), c = one(t, 1), pk = E.picksOf(me).filter((p) => p.round === 1).sort((x, y) => x.year - y.year || (x.orig === me ? -1 : 1))[0], out = { t, bad: [] }, ok = (v, w) => { if (!v) out.bad.push(w); };
        const g = opened(last(a) + ' for ' + last(b)); ok(g && g.r === 'trade' && g.o.t === me + ',' + t, ['teams', g]); const mv = g && DP.tradeCode.decode(g.o.a, [], []); ok(mv && mv.length === 2 && mv.every((m) => (m.asset.p === a && m.from === me && m.to === t) || (m.asset.p === b && m.from === t && m.to === me)), ['sides', g]);
        if (pk) { const h = opened('should I trade ' + last(a) + ' and a 1st for ' + last(b) + ' + ' + last(c) + '?'), m3 = h && DP.tradeCode.decode(h.o.a, [], []); ok(m3 && m3.length === 4 && m3.filter((m) => m.to === t).length === 2 && m3.some((m) => m.asset.pk && E.pickKey(m.asset.pk) === E.pickKey(pk) && m.from === me), ['two for two', h]); }
        const k = opened('$1.5m cap for ' + last(b)), m4 = k && DP.tradeCode.decode(k.o.a, [], []); ok(m4 && m4.some((m) => m.asset.kind === 'cap' && m.asset.amt === 1.5 && m.from === me && m.to === t), ['cap', k]);
        const v = opened(last(a) + ' vs ' + last(b)); ok(v && v.r === 'compare' && v.o.ids === a.id + ',' + b.id, ['compare', v]);
        const w = opened('trade with ' + U.teamName(t)); ok(w && w.r === 'trade' && w.o.t === me + ',' + t, ['with', w]); const x = opened(U.teamName(me) + ' vs ' + U.teamName(t)); ok(x && x.r === 'rivals' && x.o.a === me && x.o.b === t, ['teams vs', x]); [U.teamName(t) + ' rivalry', 'rivalry with ' + U.teamName(t), 'my record against ' + U.teamName(t)].forEach((q) => { const y = opened(q); ok(y && y.r === 'rivals' && y.o.a === me && y.o.b === t, [q, y]); });
        ok(F(last(b) + ' for ' + last(c)).length === 0, ['two of one team', last(b), last(c)]); R.push(out);
      });
      const mine = one(me), n = last(one('SPG')); return { R, none: ['word for word', 'best free agent for goalie', 'rfa or ufa', 'look for ' + n, 'news for ' + n, 'nobodyatall for ' + n, last(mine) + ' for ' + last(mine), n + ' for a 9th'].map((q) => [q, F(q).filter((x) => / for | and |Compare/.test(x) && !/^(What|Switch|Trade for)/.test(x))]).filter((x) => x[1].length), shop: F(last(mine) + ' for a first'), tf: F('trade for ' + n) }; });
    D.R.forEach((r) => ok(!r.bad.length, 'deals with ' + r.t, r.bad)); ok(!D.none.length, 'what is no deal stays without one', D.none); ok(D.shop.length === 1 && /^Who would trade for /.test(D.shop[0]), 'a player of yours for a pick, nobody named', D.shop); ok(/^Trade for /.test(D.tf[0]), '"trade for" one player', D.tf); }
  // the playoffs aren't "round 1 of 27", and once the season is over nobody "has no matchup in Playoff final"
  s = await page.evaluate(() => { const E = DP.E, was = [E.nowWeek, E.seasonOver], q = (x) => DP.answers(x).map((y) => y.label).join(), r = []; E.seasonOver = () => false; [0, E.REG_WEEKS, E.NW - 1].forEach((i) => { E.nowWeek = () => i; r.push(q('what week is it').split(':')[0]); }); E.seasonOver = () => true; r.push(q('who do i play'), q('who do i play next week')); E.nowWeek = was[0]; E.seasonOver = was[1]; return { r, reg: E.REG_WEEKS, over: 'The ' + DP.sy(0) + ' season is over' }; });
  ok(s.r.join('|') === ['Week 1 of ' + s.reg, 'Playoffs round 1', 'Playoff final', s.over, s.over].join('|'), 'the week in the playoffs, and no opponent once the season is over', s);
  // the season over: cap space is the coming season's, for one team and for the most of all (it named the finished one first)
  s = await page.evaluate(() => { const E = DP.E, was = E.seasonOver, U = DP.U, q = (x) => DP.answers(x).map((y) => y.label).join(), m = (x) => (x < 0 ? U.m(-x) + ' over the cap' : U.m(x)), c = E.teamCap(DP.state.team), top = E.teams.map((t) => [E.teamCap(t)[1].space, t]).sort((a, b) => b[0] - a[0])[0]; E.seasonOver = () => true; try { return { r: [q('my cap space'), q('most cap space')], w: [m(c[1].space), ' in ' + DP.sy(1) + ', ' + m(c[2].space) + ' in ' + DP.sy(2), 'Most cap space in ' + DP.sy(1) + ': ' + U.teamName(top[1]) + ' ' + U.m(top[0]), DP.sy(0)] }; } finally { E.seasonOver = was; } });
  ok(s.r[0].includes(s.w[0]) && s.r[0].includes(s.w[1]) && !s.r[0].includes(s.w[3]) && s.r[1].startsWith(s.w[2]), 'cap space once the season is over: the coming one', s);
  // nothing typed: a few examples, and picking one asks it
  await page.keyboard.press('/'); await page.waitForTimeout(150); s = await page.evaluate(() => ({ heads: [...document.querySelectorAll('#gresults .shead')].map((x) => x.textContent), rows: [...document.querySelectorAll('#gresults button')].map((b) => b.innerText.trim()) }));
  ok(s.heads.slice(-1)[0] === 'Ask it something' && s.rows.length >= 4, 'box: examples of questions when nothing is typed', s);
  for (const t of s.rows.slice(-3)) { await page.evaluate((t) => { const i = document.querySelector('#gsearch'); i.value = ''; i.dispatchEvent(new Event('input')); [...document.querySelectorAll('#gresults button')].find((b) => b.innerText.trim() === t).click(); }, t); await page.waitForTimeout(100);
    const g = await page.evaluate(() => [document.querySelector('#gsearch').value, (document.querySelector('#gresults .shead') || {}).textContent, document.querySelector('#gresults').classList.contains('open')]); ok(g[0] === t && g[1] === (/ for /.test(t) ? "Actions" : "Answer") && g[2], 'box: "' + t + '" is asked and answered', g); }
  ok(!desk.errs.length, 'no errors', desk.errs); await desk.browser.close();
  const ph = await kit.open({ url, team: null, first: 'home' }), pp = ph.page; await pp.evaluate(() => DP.closePicker && DP.closePicker());
  ok(!(await say('cap space', pp)).length && !(await say('my record', pp)).length && (await say('gators record', pp)).length === 1, 'no team chosen: nothing about "my" team, other teams still');
  await pp.evaluate(() => DP.setTeam('ROO')); await pp.waitForTimeout(300); await pp.tap('#gsearch'); await pp.keyboard.type('who do i play next week'); await pp.waitForTimeout(200);
  s = await pp.evaluate(() => { const b = document.querySelector('#gresults button'), t = b.querySelector('b').getBoundingClientRect(), r = b.getBoundingClientRect(); return { over: document.documentElement.scrollWidth - document.documentElement.clientWidth, cut: b.scrollWidth - b.clientWidth, inside: t.right <= r.right && t.bottom <= r.bottom + 1, h: r.height }; });
  ok(s.over <= 0 && s.cut <= 0 && s.inside && s.h >= 44, 'phone: the whole line shows', s);
  // the smallest phones: the box in the header is only its icon there; a tap on it is a box as wide as the screen, and what it finds can be tapped
  await pp.evaluate(() => { document.activeElement.blur(); document.querySelector('#gsearch').value = ''; }); await pp.setViewportSize({ width: 320, height: 568 }); await pp.waitForTimeout(200);
  const sm = () => pp.evaluate(() => { const i = document.querySelector('#gsearch'), b = i.getBoundingClientRect(), l = document.querySelector('#gresults').getBoundingClientRect(); return { on: document.activeElement === i, x: b.x, w: b.width, h: b.height, l: l.x, r: l.right, sel: getComputedStyle(i).color !== 'rgba(0, 0, 0, 0)' }; }), s0 = await sm();
  await pp.tap('#gsearch'); await pp.keyboard.type('standings'); await pp.waitForTimeout(250); const s1 = await sm(); await pp.tap('#gresults button'); await pp.waitForFunction(() => /^#\/standings/.test(location.hash), null, { timeout: 5000 }).catch(() => {});
  ok(s0.w >= 40 && s0.h >= 34 && s1.on && s1.w >= 280 && s1.x >= 0 && s1.x + s1.w <= 320 && s1.l >= 0 && s1.r <= 321 && await pp.evaluate(() => /^#\/standings/.test(location.hash)), 'at 320 px: the search icon opens a box across the screen, and a tap on a result goes there', [s0, s1]);
  ok(!ph.errs.length, 'phone: no errors', ph.errs);
  await ph.browser.close();
  console.log((bad ? '✗ ' : '✅ ') + (n - bad) + '/' + n + ' checks: the search box answers (' + Math.round((Date.now() - t0) / 1000) + ' s)'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('✗ ' + (e && e.stack || e)); process.exit(1); });
