// The looks of a player's card (assets/js/card-looks.js, quick.js), half a minute:
//   node tools/test/cards_check.js        needs Playwright
// Every look, for every kind of player (forward, defenseman, goalie, in the minors, free agent, on waivers, hurt, no games yet), on a
// phone and a computer, in both themes: the same facts and buttons as the classic card, nothing off the side, no broken values, the
// numbers as on his page. The bars against a count of the players from scratch. All 32 clubs' colors: the name can be read. Then
// choosing a look on the card itself, after a reload, with a prospect's card, and what happens when the file isn't there yet.
const K = require('./page_kit.js');
let n = 0, fails = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 400)); } };
const LOOKS = ['', 'hockey', 'mix', 'bars', 'plain', 'sheet'];
(async () => {
  let browser = null;
  for (const [phone, theme] of [[false, 'dark'], [true, 'light']]) {
    const S = await K.open({ browser, phone, theme, team: 'ROO', first: 'players', ...(phone ? {} : { size: { width: 1366, height: 768 } }) }), { page, errs } = S, dev = phone ? 'phone' : 'computer'; browser = S.browser;
    await K.go(page, 'players', 30000); await page.waitForFunction(() => DP.CARDS && DP.whySlot);
    const who = await page.evaluate(() => {
      const P = DP.E.P, f = (g) => (P.filter(g).sort((a, b) => (b.DV || 0) - (a.DV || 0))[0] || {}).id;
      return { forward: f((p) => p.slot === 'F' && p.gm && p.ytd && p.ytd[0] > 20), defenseman: f((p) => p.slot === 'D' && p.gm && p.ytd && p.ytd[0] > 20), goalie: f((p) => p.slot === 'G' && p.gm && p.ytd && p.ytd[0] > 10), minors: f((p) => p.ct === 'MNR' && p.gm && !p.ytd), graduate: f((p) => p.ct === 'MNR' && p.gm && p.ytd), called: f((p) => p.ct === 'MNR' && p.gm && p.fs && p.fs !== 'M'),
        free: f((p) => !p.gm && !p.wv && p.ytd && p.ytd[0] > 15), waivers: f((p) => p.wv), hurt: f((p) => p.inj && p.gm), few: f((p) => p.gm && p.ytd && p.ytd[0] > 0 && p.ytd[0] < 8), dear: (P.filter((p) => p.gm && p.sal26 > 9).sort((a, b) => a.DV - b.DV)[0] || {}).id, longest: P.filter((p) => p.gm && p.ytd).sort((a, b) => b.n.length - a.n.length)[0].id };
    });
    for (const [kind, id] of Object.entries(who)) {
      if (!id) continue; let base = null;   // (nobody on waivers today)
      for (const k of LOOKS) {
        const at = dev + ', ' + kind + ', ' + (k || 'classic');
        const r = await page.evaluate(([id, k]) => {
          DP.U.store.set('cardLook', k); DP.quickView(id); const m = document.querySelector('#modal-bg .modal'), b = m.querySelector('.mbody') || m, p = DP.E.byId[id], t = b.innerText.replace(/\s+/g, ' ');
          const S = DP.seasonLine(p), num = (x) => String(x).replace(/<[^>]+>/g, '');
          return { t, name: p.n.split(' ').every((w) => t.includes(w)), over: Math.max(m.scrollWidth - m.clientWidth, ...[...b.querySelectorAll('*')].filter((e) => e.offsetParent && !e.closest('.sr-only')).map((e) => Math.round(e.getBoundingClientRect().right - m.getBoundingClientRect().right))), btns: [...b.querySelectorAll('.qv-b > *')].map((x) => x.textContent.trim()).join('|'), foot: !!b.querySelector('.qv-set [data-qset=look]'), h2: b.querySelectorAll('h2').length,
            dv: p.DV.toFixed(1), rank: DP.dvRankText(p), sal: p.gm && p.ct !== 'MNR' ? DP.U.m(p.sal26) : '', S: S && S.map((x) => [x[0], num(x[1])]), team: p.gm ? DP.U.teamName(p.gm) : '', inj: !!b.querySelector('.pinj') === !!p.inj, bars: b.querySelectorAll('.cl-bars > div').length, gp: p.ytd ? p.ytd[0] : 0, slot: p.slot, min: p.fs === 'M' };
        }, [id, k]);
        if (!k) base = r;
        ok(r.name && r.h2 === 1, at + ': his name, once, as the heading', r.t.slice(0, 80)); ok(!/NaN|undefined|null|\[object|Infinity/.test(r.t), at + ': no broken values', (/.{20}(NaN|undefined|null|\[object|Infinity).{20}/.exec(r.t) || [])[0]);
        ok(r.over <= 0, at + ': nothing off the side', r.over); ok(r.btns === base.btns && /Full page/.test(r.btns) && r.foot, at + ': the same buttons', r.btns); ok(r.inj, at + ': his injury when there is one'); ok(r.min || !/in the minors/.test(r.t), at + ': "in the minors" only when he is');
        ok(!r.team || r.t.includes(r.team), at + ': his team', r.team); ok(!r.sal || r.t.includes(r.sal), at + ': his salary', r.sal); ok(r.t.includes(r.dv) || (r.rank && r.t.includes(r.rank)), at + ': his dynasty value or its rank', [r.dv, r.rank]);
        const need = k === 'plain' ? (r.S || []).slice(0, r.slot === 'G' ? 4 : 3) : r.S || []; if (k !== 'mix' && k !== 'bars') ok(need.every((x) => r.t.includes(x[1])), at + ': his season', need);
        if (k === 'mix' || k === 'bars') { const enough = r.gp >= (r.slot === 'G' ? 8 : 15); ok(enough ? r.bars === { F: 9, D: 10, G: 4 }[r.slot] : r.bars === 0, at + ': a bar per category once he has played enough', [r.bars, r.gp]); if (!enough && r.S) ok(r.S.every((x) => r.t.includes(x[1])), at + ': his season in numbers instead'); }
      }
      await page.evaluate(() => DP.ui.closeModal());
    }
    // the bars: "better than x%" counted again, the slow way, for twelve players of each kind
    const off = await page.evaluate(() => {
      const bad = [], E = DP.E; for (const s of ['F', 'D', 'G']) { const need = s === 'G' ? 8 : 15, L = E.P.filter((p) => p.slot === s && p.ytd && p.ytd[0] >= need), LAB = DP.lineCats[s === 'G' ? 'G' : 'F'];
        for (let i = 0; i < 12; i++) { const p = L[Math.floor(i * L.length / 12)], R = DP.catRank(p); if (!R || R.n !== L.length) { bad.push([p.n, 'n', R && R.n]); continue; }
          for (const x of R.by) { const c = LAB.indexOf(x.l), g = (q) => (x.l === 'GAA' ? -q.ytd[c] : x.l === 'SV%' ? q.ytd[c] : q.ytd[c] / q.ytd[0]); let less = 0; for (const q of L) if (q !== p && g(q) < g(p)) less++; const want = Math.round(100 * less / (L.length - 1)); const best = L.every((q) => q === p || g(q) < g(p)); if (want !== x.q || x.top !== best || x.v !== DP.catFmt(x.l, p.ytd[c])) bad.push([p.n, x.l, x.q, want]); } } }
      return bad; }); ok(!off.length, dev + ': the bars are right', off.slice(0, 5));
    // every club: what stands on its color can be read
    const pale = await page.evaluate(() => { const out = []; DP.U.store.set('cardLook', 'hockey'); const seen = new Set();
      for (const p of DP.E.P) { const t = p.nt || p.t; if (!/^[A-Z]{3}$/.test(t || '') || seen.has(t)) continue; seen.add(t); const h = DP.quickHtml(p), m = /--ca:(#\w+);--c2:(#\w+);--cb:(#\w+);--ci:(#\w+)/.exec(h); if (!m || window.PAINT.contrast(m[4], m[1]) < 4.5 || window.PAINT.contrast(m[4], m[2]) < 4.5 || !window.PAINT.PRESETS[t.toLowerCase()]) out.push([t, m && m.slice(1)]); } return [seen.size, out]; });
    ok(pale[0] === 32 && !pale[1].length, dev + ': 32 clubs, and the name can be read on all of them', pale);
    // text twice as large (a phone's setting): still nothing off the side
    if (phone) { const big = await page.evaluate((ids) => { document.documentElement.style.fontSize = '200%'; const bad = []; for (const id of ids) for (const k of ['hockey', 'mix', 'bars', 'plain', 'sheet']) { DP.U.store.set('cardLook', k); DP.quickView(id); const m = document.querySelector('#modal-bg .modal'), o = m.scrollWidth - m.clientWidth; if (o > 1) bad.push([DP.E.byId[id].n, k, o]); } document.documentElement.style.fontSize = ''; return bad; }, [who.forward, who.goalie, who.longest, who.minors]); ok(!big.length, 'phone, text at 200%: nothing off the side', big); }
    // chosen on the card itself, kept, and back
    await page.evaluate((id) => { DP.U.store.set('cardLook', ''); DP.quickView(id); }, who.forward); await page.click('.qv-set summary'); await page.selectOption('.qv [data-qset=look]', 'mix');
    ok(await page.evaluate(() => !!document.querySelector('.qv .cl-top') && document.querySelector('.qv .qv-set').open && document.activeElement.matches('[data-qset=look]') && document.querySelector('#modal-bg .modal').scrollTop === 0 && document.activeElement.getBoundingClientRect().bottom <= innerHeight), dev + ': the card changes at once, from its top, and the choice stays on the screen');
    await page.reload(); await K.go(page, 'players', 30000); await page.waitForFunction(() => DP.CARDS); await page.evaluate((id) => DP.quickView(id), who.goalie); ok(await page.locator('.qv .cl-top').count() === 1 && await page.locator('.qv .cl-bars > div').count() === 4, dev + ': kept after a reload');
    await page.keyboard.press('Escape'); await page.waitForTimeout(150); ok(!await page.evaluate(() => document.querySelector('#modal-bg').classList.contains('open')), dev + ': Escape closes it');
    await page.evaluate((id) => { const c = DP.CARDS; DP.CARDS = null; DP.quickView(id); DP.CARDS = c; }, who.forward); ok(await page.locator('.qv .phead h2').count() === 1, dev + ': the classic card until the others are there');
    await page.evaluate(() => DP.U.store.set('cardLook', 'nonsense')); await page.evaluate((id) => DP.quickView(id), who.forward); ok(await page.locator('.qv .phead h2').count() === 1, dev + ': an unknown look is the classic one');
    ok(!errs.length, dev + ': no errors', errs.slice(0, 3)); await S.ctx.close();
  }
  await browser.close(); console.log((fails ? '✗ ' : '✓ ') + (n - fails) + '/' + n + ' checks: the looks of a player\'s card'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.stack.slice(0, 600)); process.exit(1); });
