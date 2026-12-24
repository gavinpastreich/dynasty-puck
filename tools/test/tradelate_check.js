// The trade pages when a deal can only be made for next season: two days after the trade deadline, and in the summer. About 30 seconds.
//   node tools/test/tradelate_check.js        needs Playwright
// Which season's cap a deal is checked against (Trade Machine, Trade Finder, Team Hub), who still carries a hometown discount on the Trade
// Deadline page, a custom view in a link, what the graduation and commissioner pages say once the season is over, and a new season with nothing played
const kit = require('./day_kit.js');
let n = 0, bad = 0;
const ok = (c, what, got) => { n++; if (!c) { bad++; console.log('  ✗ ' + what + (got === undefined ? '' : ' | ' + JSON.stringify(got).slice(0, 500))); } else console.log('  ok ' + what); };
(async () => {
  for (const [name, at] of [['after the deadline', '2027-01-31T18:00:00Z'], ['the summer', '2027-05-20T18:00:00Z']]) {
    const S = await kit.serve(kit.movedFiles(at).files), o = await kit.open({ url: S.url, at, team: 'ROO', phone: true, first: 'rules', wait: 60000 }), page = o.page;
    const go = async (h) => { await page.evaluate((x) => { location.hash = '#/' + x; }, h); await page.waitForTimeout(700); await page.waitForFunction(() => document.querySelector('#main h1') && !document.querySelector('#main .loading'), null, { timeout: 20000 }).catch(() => {}); };
    const text = (sel) => page.evaluate((s) => { document.querySelectorAll('#main details').forEach((d) => { d.open = true; }); return [...document.querySelectorAll(s)].map((x) => x.textContent.replace(/\s+/g, ' ')).join('\n'); }, sel);
    // a team this season's cap has no room for the deal of, and next season's has; and one it is the other way round for
    const D = await page.evaluate(() => {
      const E = DP.E, me = 'ROO', R = { n: 0, wrong: [] };
      const after = (t, inn, out) => E.teamCap(t, E.rosters[t].filter((p) => p !== out).concat([inn]))[1].space;
      E.teams.forEach((u) => { if (u === me) return; E.rosters[u].slice(0, 12).forEach((y) => E.rosters[me].slice(0, 12).forEach((x) => {
        const c = DP.tradeCap(me, [y], [x]), s = after(me, y, x), d = DP.tradeCap(u, [x], [y]), z = after(u, x, y); R.n++;
        if (c.y !== 1 || Math.abs(c.space - s) > 1e-6 || c.low !== c.space || Math.abs(d.space - z) > 1e-6 || (s >= 0) !== c.ok) R.wrong.push([y.n, x.n, c, s]);
        const now = E.capWithIR(me, E.rosters[me].filter((p) => p !== x).concat([y])).low, un = E.capWithIR(u, E.rosters[u].filter((p) => p !== y).concat([x])).low;
        if (s >= 0 && z >= 0 && Math.min(now, un) < -0.1 && !R.fits) R.fits = 'trade?t=' + me + ',' + u + '&a=' + encodeURIComponent('p:' + x.id + '>' + u + '|p:' + y.id + '>' + me);
      })); });
      const u = E.teams.filter((t) => t !== me)[0], room = E.teamCap(me)[1].space; let sum = 0; const pay = [];   // enough signed salary to be over next season
      E.rosters[u].slice().sort((a, b) => (+b.cy[1] || 0) - (+a.cy[1] || 0)).forEach((p) => { if (sum <= room + 1 && +p.cy[1] > 0) { sum += +p.cy[1]; pay.push(p); } });
      R.over = 'trade?t=' + me + ',' + u + '&a=' + encodeURIComponent(pay.map((p) => 'p:' + p.id + '>' + me).join('|')); R.by = DP.U.m(sum - room); R.sum = sum - room; R.sy = [DP.sy(0), DP.sy(1)];
      return R;
    });
    ok(D.n > 1000 && !D.wrong.length, name + ': ' + D.n + ' one-for-one deals are checked against the ' + D.sy[1] + ' cap', D.wrong[0]);
    if (D.fits) { await go(D.fits); const t = await text('#main'); ok(!/Not legal as built|Legal today, but/.test(t), 'a deal that only this season\'s cap is short for reads as legal', /(Not legal|Legal today)[^.]*\./.exec(t)); } else ok(true, 'no deal here that only this season\'s cap is short for');
    await go(D.over); const T = await text('#main .callout.bad');
    ok(D.sum > 0 && T.includes('over its ' + D.sy[1] + ' cap') && T.includes(D.by) && !T.includes('over its ' + D.sy[0]) && !/send cap space/.test(T), 'one that puts a team over next season says so: ' + (/Not legal[^.]*\.\d+M[^.]*\./.exec(T) || [T])[0], [D.by, T]);
    // a team that is over it already (contracts signed at an auction): only a deal that makes that worse is called not legal
    const Q = await page.evaluate(() => {
      const E = DP.E, me = 'ROO', u = 'M.M', sp = (t, a, b) => E.teamCap(t, E.rosters[t].filter((p) => p !== a).concat([b]))[1].space, was = [me, u].map((t) => E.teamCap(t)[1].space); let R = null;
      E.rosters[me].forEach((x) => E.rosters[u].forEach((y) => { if (!R && sp(me, x, y) >= was[0] && sp(u, y, x) >= was[1]) R = 'trade?t=' + me + ',' + u + '&a=' + encodeURIComponent('p:' + x.id + '>' + u + '|p:' + y.id + '>' + me); }));
      const p = E.rosters[me].find((q) => q.cy[1] > 0 && !R.includes(encodeURIComponent('p:' + q.id + '>'))), cy = p.cy; p.cy = cy.slice(); p.cy[1] += was[0] + 1; window.putBack = () => { p.cy = cy; }; return { h: R, space: E.teamCap(me)[1].space };
    });
    await go(Q.h); const O = await text('#main'); ok(Math.abs(Q.space + 1) < 0.01 && /In short/.test(O) && !/Not legal as built/.test(O), 'a team over next season\'s cap already: an even swap isn\'t called not legal', [Q, (/Not legal[^.]*\./.exec(O) || [])[0]]);
    await go(D.over); ok(/Not legal as built/.test(await text('#main')), 'one that adds to it is'); await page.evaluate(() => window.putBack()); await go('rules'); await go(D.over);
    ok(/This season: weighted ×[\d.]*[1-9]/.test(await text('#tr-league')), 'how the league values things: the weight its trades fit, not the 0 of a closed season', (/This season:[^.]*\./.exec(await text('#tr-league')) || [])[0]);
    await go('trade?t=ROO,M.M&lens=custom&lam=0.5&disc=0.85&pick=1&now=2');
    await page.evaluate(() => { const s = document.querySelector('[data-add="ROO"]'); if (s) { s.selectedIndex = 3; s.dispatchEvent(new Event('change', { bubbles: true })); } }); await page.waitForTimeout(700);
    ok(/now=2(&|$)/.test(await page.evaluate(() => location.hash)), 'a custom view keeps its win-now weight for when trades reopen', await page.evaluate(() => location.hash));
    ok(await page.evaluate(() => { const s = document.querySelector('[data-add="ROO"]'); return !!s && !/cap space/i.test(s.textContent); }), 'this season\'s cap space is not on the list of pieces any more');
    // in the summer the auction is still to come: nobody is a contender yet, a team has its number of signed starters instead. Then as if it were over
    if (await page.evaluate(() => !!DP.early(1))) {
      await go('team?view=strat'); await page.waitForFunction(() => /signed/.test((document.querySelector('#t-tier') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
      const A = await page.evaluate(() => { const E = DP.E, D = DP.early(1), T = (h) => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent; }; return { bad: E.teams.filter((t) => T(DP.tierBadge(t, 1)) !== D.by[t] + ' of ' + D.one + ' signed'), card: T(document.querySelector('#t-tier').innerHTML), want: D.by.ROO + ' of ' + D.one + ' signed', line: /Contenders for/.test(document.querySelector('#main').textContent) }; });
      ok(!A.bad.length && A.card === A.want && !A.line, 'before the auction: how many starters a team has signed (' + A.want + ') and no contenders', A);
      await page.evaluate(() => { const E = DP.E; E.auctionDue = () => null; E.version++; }); await go('rules');
    }
    await go('team?view=strat'); await page.waitForFunction(() => /Contenders for/.test((document.querySelector('#main') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
    const C = await page.evaluate(() => { const E = DP.E, t = document.querySelector('#main').textContent, m = /Contenders for [^:]*: (.*?)\. Not contending/.exec(t); return { line: m && m[1], bad: E.teams.filter((u) => m && m[1].includes(DP.U.teamName(u) + ' ') && !m[1].includes(DP.U.m(E.teamCap(u)[1].space) + ' ' + E.YEARS[1] + ' space')) }; });
    ok(C.line && !C.bad.length, 'the Team Hub gives the contenders\' ' + D.sy[1] + ' cap space: ' + C.line, C.bad);
    // the status beside a team on the trade pages is about the season the deal is for
    const W = await page.evaluate(() => { const E = DP.E, c = E.contention(), T = (h) => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent; }; return { bad: E.teams.filter((t) => T(DP.tierBadge(t, 1)) !== E.TIER[c[t].at(1).tier]), differ: E.teams.filter((t) => c[t].at(1).tier !== c[t].at(c[t].y0).tier).length, card: T((document.querySelector('#t-tier') || {}).innerHTML || ''), me: E.TIER[c.ROO.at(1).tier] }; });
    ok(!W.bad.length && W.card === W.me, 'a team\'s status on the trade pages is its ' + D.sy[1] + ' one (it differs from this season\'s for ' + W.differ + ')', W);
    // a player picked up after the deadline brings his team no hometown discount
    const H = await page.evaluate(() => {
      const E = DP.E, l = (t) => E.rosters[t].filter((p) => p.r && DP.pendingUFA(p)).sort((a, b) => b.WAR - a.WAR), a = l('M.M').concat(l('CGN'))[0], b = l('ROO')[0], add = (p) => (DP.league.moves = DP.league.moves || []).push({ d: '2027-02-02', type: 'add', id: p.id, n: p.n, to: p.gm, prev: '2027-01-30T18:00:00Z', seen: '2027-01-31T06:00:00Z' });
      const all = E.P.filter((p) => p.gm && p.gm !== 'ROO' && p.r && DP.pendingUFA(p)).length; if (a) add(a); if (b) add(b); return { a: a && a.n, b: b && b.n, all, t: a && E.htdTeam(a) };
    });
    await go('deadline'); const row = async (box, who) => (await page.evaluate(([b, w]) => [...document.querySelectorAll(b + ' tr')].map((x) => x.textContent).filter((x) => x.includes(w))[0] || '', [box, who]));
    if (H.b) ok(/not held since the deadline/.test(await row('#dl-mine', H.b)), 'your own pending free agent got after the deadline: no hometown discount', [H.b, await row('#dl-mine', H.b)]);
    const shown = await page.evaluate(() => document.querySelector('#dl-rent').textContent); ok(H.t === null && shown.includes(String(H.all)), 'the other teams\' list says how many there are: ' + H.all, [H, shown.slice(-200)]);
    if (name === 'the summer') {
      const B = await page.evaluate(() => { const E = DP.E, r = [...document.querySelectorAll('#dl-teams tbody tr')].map((x) => x.textContent); return { head: document.querySelector('#dl-teams thead').textContent.includes('Cap space ' + DP.sy(1)), bad: E.teams.filter((t) => !r.some((x) => x.includes(DP.U.teamName(t)) && x.includes(DP.U.m(E.teamCap(t)[1].space)))) }; });
      ok(B.head && !B.bad.length, 'the Trade Deadline page has next season\'s cap space', B);
      // the dead-cap calculator: the season that is over is not one of the years left
      const dc = await page.evaluate(() => { const E = DP.E, P = E.P.filter((p) => p.gm && p.sal26 > 0 && E.deadCapCounts(p)); return [P.filter((p) => +p.cy[1] > 0)[0], P.filter((p) => !(+p.cy[1] > 0))[0]].map((p) => p && { id: p.id, sum: DP.U.m(E.sum(E.deadCap(p).slice(1))), save: DP.U.m((+p.cy[1] || 0) * (1 - E.RULES.deadCapPct)) }); });
      await go('cap?view=tools'); for (const x of dc.filter(Boolean)) {
        await page.evaluate((id) => { const s = document.querySelector('#dc-p'); s.value = id; s.dispatchEvent(new Event('change', { bubbles: true })); }, x.id); const o1 = await text('#dc-out'), h1 = await text('#dc-out thead');
        ok(!/this season/.test(o1) && !h1.includes(D.sy[0].slice(2)) && h1.includes(D.sy[1].slice(2)) && (x === dc[0] ? o1.includes(x.sum) && o1.includes('dropping frees ' + x.save + ' that season') : /nothing left on it to drop/.test(o1)), 'the dead-cap calculator starts with ' + D.sy[1] + (x === dc[0] ? '' : '; a deal that has ended has nothing to drop'), [x, o1]);
      }
      await go('commish'); const c = await text('#cm-week');
      ok(!/graduates in|has to stay up|get under it|off IR|in an IR slot/.test(c), 'Commissioner Checks asks nobody to act on a season that is over', c.slice(0, 400));
      await go('prospects'); const p = await text('#pr-body .stat');
      ok(/Graduated by the end of/.test(p) && !/weeks \d/.test(p), 'Prospects & MNR counts who graduated, without the "next 4 weeks"', p.slice(0, 300));
      const g = await page.evaluate(() => DP.E.P.filter((x) => x.gm && x.ct === 'MNR' && DP.E.graduation(x).status === 'graduated')[0].id); await go('player/' + encodeURIComponent(g));
      const q = await text('#main .callout'); ok(/signs him to an ELC \(\$1\.5M, 1 or 2 years\) this summer or drops him/.test(q) && !/for the rest of the season/.test(q), 'a graduate\'s page says what happens this summer', q.slice(0, 300));
    }
    ok(!o.errs.length, 'no errors', o.errs); await o.browser.close(); await S.close();
  }
  // a new season, two months before its first lock and with nothing played
  {
    const at = '2027-07-20T18:00:00Z', S = await kit.serve(kit.newSeason(at).files), o = await kit.open({ url: S.url, at, team: 'ROO', phone: true, first: 'commish', wait: 60000 }), page = o.page;
    const t = await page.evaluate(() => document.querySelector('#cm-week').textContent); ok(!/risk of missing the/.test(t), 'a new season: nobody is told in July about the goalies of week 1', t.slice(0, 300));
    await page.evaluate(() => { location.hash = '#/grades'; }); await page.waitForSelector('.grtab', { timeout: 30000 });
    const G = await page.evaluate(() => [...document.querySelectorAll('.grtab tbody tr')].map((r) => r.children[5].textContent.trim())); ok(G.length === 14 && G.every((x) => /^–/.test(x)), 'the report cards give no letter for a waiver wire nobody has used yet', G.slice(0, 3));
    await page.evaluate(() => { location.hash = '#/draft?tab=nhl26'; }); await page.waitForTimeout(1200);
    const d = await page.evaluate(() => [((DP.prospects || {})['draft' + DP.yr(0)] || []).length, document.querySelector('#dc-body').textContent]); ok(d[0] || /picks aren't in the data yet/.test(d[1]), 'an NHL draft that isn\'t in the data yet is said to be missing', d);
    await page.evaluate(() => { location.hash = '#/draft?tab=league'; }); await page.waitForTimeout(1200);
    ok(await page.evaluate(() => document.querySelectorAll('#ld tbody tr').length > 20), 'League drafts opens on the last draft there was');
    ok(!o.errs.length, 'no errors', o.errs); await o.browser.close(); await S.close();
  }
  console.log((bad ? '✗ ' : '✅ ') + (n - bad) + '/' + n + ' checks: the trade pages when only next season counts, and a new season'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('✗ ' + (e && e.stack || e)); process.exit(1); });
