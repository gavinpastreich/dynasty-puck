// Try a lineup (assets/js/pages-trylineup.js, #/matchup?view=try), about 15 seconds:
//   node tools/test/trylineup_check.js        needs Playwright; SHOTS=<folder>/ keeps pictures
// 1. with nothing changed: the Weekly Matchup's own numbers, both lineups best and both as set in Fantrax, and "to beat them" as there
// 2. a swap, by the starter and by the player coming in: the win chance, the expected categories, every category and every number in the
//    list of players against the engine's own sums, made here without the page's code
// 3. what can't be done isn't offered, says why, and is refused; an F/D player fits both; a week that has locked says so
// 4. undo, start over (and its Undo), the copied text, kept after a reload per team and week; gone with the week, the player or once it's
//    made in Fantrax; the categories you're giving up are left out of the ranking only
// 5. on a phone at 390 and 320 px: nothing off the side, rows of 44 px, a swap with the keyboard, no console errors, nothing sent
'use strict';
const K = require('./page_kit.js');
let n = 0, fails = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 600)); } else console.log('ok  ', m); };
let ME = 'BHHC'; const near = (a, b, d) => Math.abs(a - b) <= (d || 1e-9);
(async () => {
  const S = await K.open({ phone: true, team: ME, first: 'matchup', ask: (d) => d.accept() }), { page, errs, browser } = S, sent = [];
  // a team with a lineup set and an opponent in the week whose lineups can still be changed, and in the one after
  { const t = await page.evaluate((me) => { const E = DP.E, w = E.lockWeek(), fit = (x) => w !== null && E.setLineupIds(x) && E.opponent(x, w) && E.rosters[x].some((p) => p.fs === 'R' && !p.G && p.r && E.games(p, w).N), T = Object.keys(E.rosters); return fit(me) ? me : T.find(fit) || null; }, ME);
    if (!t) { console.log('no team has a lineup it can still change (the season is over, or no lineups are read): nothing to try'); await browser.close(); process.exit(0); }
    if (t !== ME) { ME = t; await page.evaluate((x) => DP.U.store.set('team', x), t); await page.reload(); await page.waitForFunction(() => window.DP && DP.E && DP.E.P && document.querySelector('#main .foot')); } }
  page.on('request', (r) => { if (/^https?:/.test(r.url()) && r.method() !== 'GET') sent.push(r.url()); });
  const shot = async (f) => { if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + f + '.png' }); };
  const done = () => page.waitForFunction(() => document.querySelector('.tl-bar') && !/…/.test(document.querySelector('.tl-bar').textContent + document.querySelector('.tl-from').textContent), null, { timeout: 20000 });
  const go = async (q) => { await K.go(page, 'matchup?view=try' + (q || ''), 20000); await done(); };
  const store = () => page.evaluate(() => JSON.parse(localStorage.getItem('dp_trylu') || 'null'));
  const clear = () => page.evaluate(() => { localStorage.removeItem('dp_trylu'); localStorage.removeItem('dp_mycats'); });
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  // what the page says: the two numbers, what they were, the categories, the chips, who starts
  const read = () => page.evaluate(() => {
    const t = (s) => (document.querySelector(s) || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim(), rows = [...document.querySelectorAll('#tl-cats tbody tr')].map((r) => [...r.cells].map((c) => c.textContent.trim())), ch = rows[0].length > 4;
    return { odds: t('#tl-odds'), exp: t('#tl-exp'), bar: t('.tl-bar'), was: (/was (\S+?)(?=[A-Z\d]|$| )/.exec(t('.tl-n')) || [])[1], cats: rows.map((r) => r[1]), wasCats: ch ? rows.map((r) => r[2]) : null, tot: rows.map((r) => r.slice(-2).join('–')), move: ch ? rows.map((r) => r[3]) : null,
      chips: [...document.querySelectorAll('.tl-from button')].map((b) => [b.dataset.tlfrom, b.querySelector('b').textContent, b.getAttribute('aria-pressed') === 'true']), starts: [...document.querySelectorAll('#tl-lu .lineup')].slice(0, 3).map((g) => [...g.querySelectorAll('[data-tl]')].map((b) => b.dataset.tl)), todo: t('#tl-do') };
  });
  // the same from the engine alone: ids (or null for the site's best), their lineup, week index
  const engine = (ids, vs, wi) => page.evaluate(({ ids, vs, wi, me }) => {
    const E = DP.E, U = DP.U, opp = E.opponent(me, wi), only = (l) => { const o = {}; l.forEach((i) => { o[i] = 1; }); return o; }, wk = (t, l) => E.teamWeek(E.rosters[t], wi, l ? { only: only(l), injuries: true } : { injuries: true });
    const A = wk(me, ids), th = vs === 'set' ? E.rosters[opp].filter((p) => p.fs === 'A').map((p) => p.id) : null, B = wk(opp, th), P = E.matchupProbs(A, B), gs = E.weekGames(wi + 1), gi = gs.findIndex((g) => g[1] === me || g[2] === me), first = gs[gi][1] === me;
    const mc = first ? E.simWeek(A, B, 3000, (wi + 1) * 97 + gi) : E.simWeek(B, A, 3000, (wi + 1) * 97 + gi), e = P.reduce((s, x) => s + x.w + x.t / 2, 0);
    return { odds: U.odds(first ? mc.win : mc.loss), exp: U.fmt(e, 1), e, cats: P.map((x) => U.pct(x.w)), n: A.lu.F.length + A.lu.D.length + A.lu.G.length };
  }, { ids, vs, wi, me: ME });
  const same = (r, e) => r.odds === e.odds && r.exp === e.exp && r.cats.join() === e.cats.join();
  const sheet = () => page.evaluate(() => { const m = document.querySelector('#modal-bg.open .tl-sheet'); return m && { h: m.querySelector('h2').textContent, list: [...m.querySelectorAll('[data-o]')].map((b) => [b.dataset.o, b.dataset.i, b.querySelector('.tl-d').textContent]), why: (m.querySelector('details') || { textContent: '' }).textContent }; });
  const tap = async (sel) => { await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), sel); await page.tap(sel); };
  const open = async (id) => { await tap(`[data-tl="${id}"]`); await page.waitForSelector('#modal-bg.open .tl-sheet'); await page.waitForTimeout(340); return sheet(); };   // (the second tap of a double tap isn't a choice)
  const pick = async (o, i) => { await page.tap(`.tl-sheet [data-o="${o}"][data-i="${i}"]`); await page.waitForFunction(() => !document.querySelector('#modal-bg.open')); await done(); await page.waitForTimeout(120); };

  // ---- 1. nothing changed: the Weekly Matchup's numbers
  await clear(); const wi = await page.evaluate(() => DP.E.lockWeek()); ok(wi !== null, 'a week still to lock'); if (wi === null) { await browser.close(); process.exit(fails ? 1 : 0); }
  const matchup = async (set) => { await K.go(page, 'matchup' + (set ? '?set=1' : ''), 20000); return page.evaluate((me) => { const first = document.querySelector('#m-a').value === me, d = document.createElement('div'), t = [...document.querySelectorAll('#main .stats .stat')][first ? 0 : 1].textContent; return { first, odds: /wins the week([<>]?[\d.]+%)/.exec(t)[1], exp: /%([\d.]+) of/.exec(t)[1], cats: [...document.querySelectorAll('#main .probrow')].map((r) => { d.innerHTML = r.dataset.tip; const m = /: (\S+) vs (\S+)$/.exec(d.querySelector('.tl').textContent); return [r.querySelector('.pa').textContent, m[1] + '–' + m[2]]; }), href: document.querySelector('#main .controls a[href*="view=try"]').getAttribute('href') }; }, ME); };
  for (const set of [false, true]) {
    const m = await matchup(set); await page.evaluate((h) => { location.hash = h; }, m.href); await done(); const r = await read();
    ok(m.first && r.odds === m.odds && r.exp === m.exp && r.cats.join() === m.cats.map((c) => c[0]).join() && r.tot.join() === m.cats.map((c) => c[1]).join(), 'nothing changed, ' + (set ? 'both lineups as set in Fantrax' : 'both best lineups') + ': the Weekly Matchup\'s ' + m.odds + ', ' + m.exp + ' categories and every row', [m, r]);
    ok(same(r, await engine(r.starts.flat(), set ? 'set' : 'best', wi)) && !/was/.test(r.bar), '... and the engine\'s own for the players shown');
  }
  await clear(); await go(); let r = await read();
  const setIds = await page.evaluate((me) => DP.E.rosters[me].filter((p) => p.fs === 'A').map((p) => p.id), ME);
  ok(r.starts.flat().sort().join() === setIds.slice().sort().join() && r.chips[0][0] === 'set' && r.chips[0][2] && r.starts.map((x) => x.length).join() === '12,6,2', 'it opens on the lineup set in Fantrax, 12F / 6D / 2G', r.starts);
  ok(/this is the lineup set in Fantrax/.test(r.todo) && !(await page.$('[data-tlcopy], [data-tlundo], [data-tlover]')) && await store() === null, 'nothing to change, copy or undo, and nothing is kept'); await shot('open');
  await page.tap('.tl-from [data-tlfrom=best]'); await done(); const best = await read(); const eb = await engine(null, 'best', wi); ok(best.odds === eb.odds && best.exp === eb.exp && best.chips[1][1] === eb.odds, 'one tap: from the site\'s best lineup', [best.odds, eb]);
  ok(best.chips[0][1] === r.odds, '... and both chances stand on the buttons'); await page.tap('.tl-from [data-tlfrom=set]'); await done();
  const beat = await page.evaluate(({ me, wi }) => { const X = DP.scoutData(me, wi), T = DP.tryLu.state(me, wi); T.vs = X.oppSet ? 'set' : 'best'; const l = T.start('beat').ids; return [X.odds.win, T.odds(l, true).win, T.score(l).k, X.T.eTuned]; }, { me: ME, wi });
  ok(beat[0] === beat[1] && near(beat[2], beat[3]), 'the lineup to beat them: the Weekly Matchup\'s own', beat);

  // ---- 2. a swap by the starter, checked against the engine alone
  const pos = (g) => page.evaluate(({ g, l }) => l.map((i) => DP.E.byId[i]).filter((p) => p.slot === g && !p.fd).map((p) => p.id), { g, l: r.starts.flat() });
  const F = await pos('F'), D = await pos('D'), G = await pos('G'), base = await engine(setIds, 'best', wi), out = F[F.length - 1];
  let s = await open(out); await shot('sheet'); ok(/^Who goes in for .+\?$/.test(s.h) && s.list.length > 2 && s.list.every((x) => x[0] === out), 'tap a starter: who could go in for him (' + (s.list.length - 1) + ')', s);
  const swapped = (l, o, i) => l.filter((x) => x !== o).concat(i ? [i] : []);
  let bad = []; for (const x of s.list) { const e = await engine(swapped(setIds, x[0], x[1]), 'best', wi), d = +x[2].replace('−', '-'); if (!near(d, e.e - base.e, 0.0051) || e.n !== (x[1] ? 20 : 19)) bad.push([x, e.e - base.e, e.n]); }
  ok(!bad.length, 'every number in the list is the engine\'s, and everyone in the lineup starts', bad); const ds = s.list.slice(0, -1).map((x) => +x[2]);
  ok(ds.every((x, i) => !i || ds[i - 1] >= x) && s.list[s.list.length - 1][1] === '', 'best first, "leave his spot empty" last');
  const inn = s.list[0][1]; await pick(out, inn); await shot('swap'); r = await read(); let e = await engine(swapped(setIds, out, inn), 'best', wi);
  ok(same(r, e) && r.starts.flat().includes(inn) && !r.starts.flat().includes(out), 'the swap: ' + e.odds + ', ' + e.exp + ' categories and all 15 rows as the engine has them', [r, e]);
  ok(new RegExp('was ' + base.odds.replace(/[<>]/g, '.')).test(r.bar) && r.bar.includes('was ' + base.exp) && r.wasCats.join() === base.cats.join() && r.move.every((x, i) => +x.replace('+', '') === parseInt(r.cats[i], 10) - parseInt(base.cats[i], 10)), 'next to it what each was before', r);
  ok(await page.evaluate((i) => document.activeElement.dataset.tl === i, inn) && /was/.test(await page.textContent('#tl-say')), 'the focus is on him, and a screen reader hears the new numbers');
  ok(await page.evaluate(() => { const b = document.querySelector('.tl-bar').getBoundingClientRect(); return b.top >= 0 && b.bottom < innerHeight / 3; }), 'the numbers stay in view while the list is scrolled');
  // the other way round: a defenseman who sits, then whose place he takes
  const dIn = await page.evaluate(() => [...document.querySelectorAll('#tl-lu .lineup')].slice(3).flatMap((g) => [...g.querySelectorAll('[data-tl]')]).map((b) => DP.E.byId[b.dataset.tl]).filter((p) => p.slot === 'D' && !p.fd)[0]?.id);
  if (dIn) {
    s = await open(dIn); ok(/^Who makes room for .+\?$/.test(s.h) && s.list.length === D.length && s.list.every((x) => x[1] === dIn && D.includes(x[0])), 'tap a defenseman who sits: only the ' + D.length + ' defensemen can make room', s);
    const dOut = s.list[0][0]; await pick(dOut, dIn); r = await read(); e = await engine(swapped(swapped(setIds, out, inn), dOut, dIn), 'best', wi); ok(same(r, e), 'both swaps together: ' + e.odds + ', ' + e.exp, [r, e]);
  } else console.log('–    no defenseman to bring in this week');
  // against their lineup as set
  await page.selectOption('#tl-vs', 'set'); await done(); r = await read(); ok(same(r, await engine(r.starts.flat(), 'set', wi)) && /was/.test(r.bar), 'against their lineup as set in Fantrax'); await page.selectOption('#tl-vs', 'best'); await done();

  // ---- 3. what can't be done
  const no = await page.evaluate(({ f, d, g, wi }) => {
    const T = DP.tryLu, S = T.now, E = DP.E, l = S.list(), sit = S.ros.filter((p) => l.indexOf(p.id) < 0), id = (t) => (sit.filter(t)[0] || {}).id, before = JSON.stringify(S.mv), play = (p) => p.r && E.games(p, wi).N;
    const goalie = id((p) => p.G && play(p)), none = id((p) => !p.r), other = E.P.filter((p) => p.gm && p.gm !== S.t && p.r)[0].id, L = [[f, goalie], [g, id((p) => p.slot === 'F' && play(p))], [d, id((p) => p.slot === 'F' && !p.fd && play(p))], [f, none], [f, d], [id(play), g]].filter((x) => x[0] && x[1]);
    // an F/D player in either place: made up, the league may have none on this team
    const fd = Object.assign(Object.create(E.byId[d]), { fd: true, id: 'both' }); E.byId.both = fd; const two = [T.no(l.filter((x) => x !== f), '', 'both', wi), T.no(l.filter((x) => x !== d), '', 'both', wi), T.no(l, g, 'both', wi)]; delete E.byId.both;
    return { said: L.map((x) => T.no(l, x[0], x[1], wi)), did: L.map((x) => S.swap(x[0], x[1])), kept: before === JSON.stringify(S.mv), toast: document.querySelector('#toast').textContent, two, other: DP.tryLu.no(l, f, 'nobody', wi) };
  }, { f: F[0], d: D[0], g: G[0], wi });
  ok(no.said.length >= 4 && no.said.every((x) => /[a-z].*\.$/.test(x) && x.length < 130) && no.did.every((x) => !x) && no.kept && no.toast.length > 10, 'refused, each with its reason: ' + no.said.slice(0, 3).join(' '), no);
  ok(!no.two[0] && !no.two[1] && no.two[2] && no.other, 'an F/D player fits a forward\'s place and a defenseman\'s, not a goalie\'s', no.two);
  s = await open(G[0]); ok(s.list.every((x) => !x[1] || !F.concat(D).includes(x[1])) && /those spots are taken/.test(s.why), 'for a goalie only goalies are offered, and "Why not the others?" says so', s); await page.tap('#modal-close'); await page.waitForTimeout(300);
  await tap('[data-tlundo]'); await done();

  // ---- 4. undo, start over, copy, kept
  await page.evaluate(() => { window.__c = []; DP.U.copy = (t) => window.__c.push(t); }); await tap('[data-tlcopy]'); const text = await page.evaluate(() => window.__c[0]), nm = await page.evaluate((l) => l.map((i) => DP.E.byId[i].n), [out, inn]), team = await page.evaluate((t) => DP.U.teamName(t), ME);
  r = await read(); ok(text.startsWith(team + ', ') && text.split('\n').length === 4 && text.split('\n')[1].startsWith('Bench ' + nm[0] + ', start ' + nm[1]) && text.includes(r.odds + ' to win') && text.includes('now: ' + base.odds) && !text.includes(ME), 'copied: ' + text.split('\n').slice(1, 3).join(' / '), text);
  ok(JSON.stringify((await store()).t[ME][wi + 1].mv.set) === JSON.stringify([[out, inn]]), 'undone one step, one swap kept for this team and week', await store());
  // (now and then Chromium starts a reloaded file:// page with an empty storage: a key of the check's own tells that apart)
  for (let i = 0; i < 4; i++) { const was = await page.evaluate(() => { localStorage.setItem('check_control', '1'); return localStorage.getItem('dp_trylu'); }); await page.waitForTimeout(150); await page.reload(); await page.waitForFunction(() => window.DP && DP.E && document.querySelector('#main .foot')); if (await page.evaluate(() => localStorage.getItem('check_control'))) break; await page.evaluate(([w, t]) => { localStorage.setItem('dp_trylu', w); localStorage.setItem('dp_team', JSON.stringify(t)); }, [was, ME]); await page.evaluate(() => { DP.state.team = 'BHHC'; DP.render(); }); }
  await done(); const back = await read(); ok(same(back, r) && back.starts.flat().includes(inn), 'there after a reload, with the same numbers', [back.odds, r.odds]);
  ok(await page.evaluate((wi) => { const w = DP.tryLu.state(DP.state.team, wi + 1), o = DP.E.opponent(DP.state.team, wi + 1) ? w.mv.set.length : 0, t = DP.tryLu.state(DP.state.team === 'CGN' ? 'ROO' : 'CGN', wi).mv.set.length; return !o && !t; }, wi), '... for that week and that team only');
  await tap('[data-tlover]'); await done(); r = await read(); ok(same(r, base) && await store() === null, 'start over: back to the lineup set in Fantrax'); await page.tap('#undo'); await done(); ok((await read()).starts.flat().includes(inn), '... and Undo puts the swap back');
  const keep = await store(), put = (o) => page.evaluate((x) => { localStorage.setItem('dp_trylu', JSON.stringify(x)); DP.render(); }, o);
  await page.evaluate((i) => { const p = DP.E.byId[i], R = DP.E.rosters[DP.state.team]; window.__p = [p, R.indexOf(p)]; R.splice(R.indexOf(p), 1); DP.render(); }, inn); await done(); r = await read(); let told = await page.textContent('#main');
  ok(!r.starts.flat().includes(inn) && r.starts.flat().includes(out) && /no longer on this roster/.test(told) && told.includes(nm[1]) && await store() === null, 'his swap goes when he leaves the roster, and it says so', r.starts); await page.evaluate(() => { DP.E.rosters[DP.state.team].splice(window.__p[1], 0, window.__p[0]); });
  await page.evaluate(([o, i]) => { DP.E.byId[o].fs = 'R'; DP.E.byId[i].fs = 'A'; }, [out, inn]); await put(keep); await done(); r = await read(); ok(!/was/.test(r.bar) && r.starts.flat().includes(inn) && /this is the lineup set/.test(r.todo), 'made in Fantrax since: nothing left to do'); await page.evaluate(([o, i]) => { DP.E.byId[o].fs = 'A'; DP.E.byId[i].fs = 'R'; }, [out, inn]);
  // the lock
  await put(keep); await done(); await page.evaluate((wi) => { DP.nowOverride = new Date(DP.E.lockTime(wi).getTime() + 6e4).toISOString(); }, wi); await tap(`[data-tl="${F[0]}"]`); await page.waitForTimeout(300); told = await page.textContent('#main');
  ok(/is locked: those lineups can't be changed/.test(told) || (/is locked, so this is for/.test(told) && !(await page.url()).includes('w=' + (wi + 1))), 'the week locks while the page is open: it says so and changes nothing', told.slice(0, 300));
  await K.go(page, 'matchup?view=try&w=' + (wi + 1), 20000); told = await page.textContent('#main'); const nxt = await page.$('#main .callout a.primary'); ok(/is locked: those lineups can't be changed/.test(told) && !(await page.$('[data-tl]')), 'a week that has locked says so' + (nxt ? ' and offers ' + await nxt.textContent() : '')); await shot('locked');
  if (nxt) { await nxt.tap(); await done(); r = await read(); ok(/is locked, so this is for/.test(await page.textContent('#main')) && !/was/.test(r.bar) && same(r, await engine(r.starts.flat(), 'best', wi + 1)), 'the next week, from the start, with its own opponent'); await tap('.tl-from [data-tlfrom=best]'); await done(); ok(!(await store()).t[ME][wi + 1], 'and the old week\'s swaps are gone from this device', await store()); }
  await page.evaluate(() => { DP.nowOverride = null; }); await clear();

  // ---- the categories you're giving up: out of the ranking, not out of the odds
  await page.evaluate(() => DP.U.store.set('mycats', { [DP.state.team]: ['PIM', 'Hit'] })); await go(); r = await read(); ok(same(r, base) && /giving up PIM, Hit/.test(await page.textContent('#main .mycats')), 'giving up PIM and Hit: the same win chance and all 15 rows');
  s = await open(out); const kept = await page.evaluate(({ L, set, wi }) => { const E = DP.E, B = E.teamWeek(E.rosters[E.opponent(DP.state.team, wi)], wi, { injuries: true }), k = (l) => { const o = {}; l.forEach((i) => { o[i] = 1; }); return E.matchupProbs(E.teamWeek(E.rosters[DP.state.team], wi, { only: o, injuries: true }), B).reduce((s, x, c) => s + (/^(PIM|Hit)$/.test(E.CATS[c].k) ? 0 : x.w + x.t / 2), 0); }, b = k(set); return L.map((x) => k(set.filter((i) => i !== x[0]).concat(x[1] ? [x[1]] : [])) - b); }, { L: s.list, set: setIds, wi });
  ok(s.list.every((x, i) => near(+x[2], kept[i], 0.0051)), 'the players to swap are ranked without them', s.list.map((x, i) => [x[2], kept[i]])); await page.tap('#modal-close'); await page.waitForTimeout(300); await clear();

  // ---- 5. sizes and the keyboard
  await go(); await page.waitForTimeout(150); const size = await page.evaluate(() => Math.min(...[...document.querySelectorAll('#main .tl-row')].map((b) => b.getBoundingClientRect().height))); ok(!(await wide()) && size >= 44, 'at 390 px nothing off the side, rows of ' + size + ' px');
  await page.focus(`[data-tl="${out}"]`); await page.keyboard.press('Enter'); await page.waitForSelector('#modal-bg.open .tl-sheet'); await page.waitForTimeout(340); await page.focus('.tl-sheet [data-o]'); await page.keyboard.press('Enter'); await done(); await page.waitForTimeout(150); ok(await page.evaluate(() => document.activeElement.classList.contains('tl-new')), 'a swap with the keyboard alone');
  await page.setViewportSize({ width: 320, height: 640 }); await page.waitForTimeout(250); ok(!(await wide()) && await page.evaluate(() => document.querySelector('.tl-bar').offsetHeight < 640 / 4), 'the same at 320 px, and the numbers take less than a quarter of the screen', await page.evaluate(() => [document.documentElement.scrollWidth, document.querySelector('.tl-bar').offsetHeight])); await shot('narrow');
  await page.evaluate(() => { DP.state.team = null; DP.render(); }); ok(/Which team is yours/.test(await page.textContent('#main')), 'without a team it asks for one');
  ok(!errs.length, 'no errors in the console', errs); ok(!sent.length, 'nothing is sent anywhere', sent);
  await browser.close(); console.log((fails ? '✗ ' : '✓ ') + n + ' checks, ' + fails + ' failed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
