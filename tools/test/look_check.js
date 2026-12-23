// The look, where a computer can judge it: on a phone (390), a tablet (768, dark and light) and a laptop (1366), does anything
//   run into the next column of its table · break a name in the middle of a word · stand under a heading that is set to the
//   other side of its colored cells · lose its green or red in your own row · take two lines in the side menu · touch the
//   card above or below it, or its own card's edge
//   and the auction's pages with a practice auction running, on the phone and the tablet
//   node tools/test/look_check.js              the pages these were found on, about a minute
//   node tools/test/look_check.js all          every page (several minutes)
//   node tools/test/look_check.js cats,race    these pages only
const K = require('./page_kit.js');
const TEAM = 'ROO', t0 = Date.now(), arg = process.argv[2];
const PAGES = ['cats?v=next', 'cats', 'race?at=rc-whatif', 'pickup', 'aging', 'schedule', 'fixtures', 'windows', 'records', 'injuries', 'wjc', 'team'];
const AUCTION = ['auction-room', 'auction-plan', 'auction-teams', 'auction-market', 'auction-results', 'auction-recap?example=1', 'auction-log', 'auction-rules', 'auction-setup', 'auction-admin'];
(async () => {
  let browser = null, n = 0; const bad = {}, add = (k, h) => { (bad[k] = bad[k] || []).push(h); };
  for (const [w, theme] of [[390, 'dark'], [768, 'dark'], [768, 'light'], [1366, 'dark']]) {
    const S = await K.open({ browser, team: TEAM, theme, phone: w < 600, size: { width: w, height: 900 } }), P = S.page; browser = S.browser;
    let pages = arg === 'all' ? await K.routes(P) : arg ? arg.split(',') : PAGES;
    const at = ' at ' + w + (theme === 'light' ? ' light' : '');
    if (w < 900 && (w < 600 || theme === 'light')) { const a = arg && arg !== 'all' ? pages.filter((h) => /^auction-/.test(h)) : AUCTION; pages = pages.filter((h) => a.indexOf(h) < 0).concat(a.length ? ['practice'] : [], a); }
    for (const h of pages) {
      if (h === 'practice') { await K.go(P, 'auction-setup?practice=1'); await P.click('#aur-pf button'); await P.waitForFunction(() => DP.AU && DP.AU.v && DP.AU.live === 'practice', null, { timeout: 15000 }); await P.waitForTimeout(500); continue; }
      await K.go(P, h); n++;
      (await P.evaluate(() => {
        const out = [], say = (s) => { if (out.indexOf(s) < 0) out.push(s); }, seen = (e) => e.getClientRects().length > 0, txt = (e) => e.textContent.replace(/\s+/g, ' ').trim().slice(0, 40);
        const words = (e, f) => { const W = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); for (let t; (t = W.nextNode());) for (const m of t.data.matchAll(/[\p{L}\p{N}.'’-]+/gu)) { const r = document.createRange(); r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length); f(m[0], r.getClientRects(), t.parentElement); } };
        document.querySelectorAll('#main table.t').forEach((T) => {
          if (!seen(T)) return;
          T.querySelectorAll('tbody td').forEach((td) => {
            if (!seen(td) || !td.nextElementSibling || !seen(td.nextElementSibling) || getComputedStyle(td).overflowX !== 'visible') return;
            const edge = td.getBoundingClientRect().right;
            words(td, (word, R, e) => { if (e.closest('.sr-only') || !R.length) return; let box = e; while (box !== td && getComputedStyle(box).overflowX === 'visible') box = box.parentElement; if (box === td && Math.max(...[...R].map((r) => r.right)) > edge + 1.5) say('"' + txt(td) + '" runs into the next column'); });
          });
          if (T.matches('.heat')) { const row = T.querySelector('tbody tr:has(td.hc)'); if (row) [...T.querySelectorAll('thead th')].forEach((th, i) => { const c = row.children[i]; if (c && c.matches('.hc') && seen(c) && getComputedStyle(th).textAlign !== getComputedStyle(c).textAlign) say('the headings of ' + txt(T.querySelector('thead')).slice(0, 20) + '… aren\'t over their colored cells'); }); }
          const plain = T.querySelector('tr.mine td:not(.hot, .cold, .adr, .hc)'); if (plain) T.querySelectorAll('tr.mine td:is(.hot, .cold, .adr)').forEach((c) => { if (getComputedStyle(c).backgroundColor === getComputedStyle(plain).backgroundColor) say('"' + txt(c) + '" in your own row has lost its color'); });
        });
        document.querySelectorAll('#main :is(.tn, .scn-nm, .plink)').forEach((e) => { if (seen(e)) words(e, (word, R) => { if (!/[-.]/.test(word) && new Set([...R].map((r) => Math.round(r.top))).size > 1) say('"' + word + '" breaks in the middle'); }); });
        // cards: air between one and the next, and between the text and its own card's edge
        const box = '.card, .callout, .hero, .tile', nm = (e) => '"' + (txt(e.querySelector('h2, h3, summary, b') || e) || e.className).slice(0, 30) + '"', flows = (e) => !/absolute|fixed/.test(getComputedStyle(e).position);
        document.querySelectorAll('#main :is(' + box + ')').forEach((e) => {
          if (!seen(e) || !flows(e)) return; const a = e.getBoundingClientRect(); if (a.width < 40 || a.height < 12) return;
          for (let x = e.nextElementSibling; x; x = x.nextElementSibling) {
            if (!seen(x) || !flows(x)) continue; const b = x.getBoundingClientRect(); if (b.height < 4 || b.width < 4) continue;
            const over = Math.min(a.right, b.right) - Math.max(a.left, b.left) > 10, side = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 10;
            if (over && b.top - a.bottom < 5 && b.top - a.bottom > -200 && x.matches(box)) say(nm(e) + ' and ' + nm(x) + ' touch');
            if (side && !over && x.matches(box) && Math.max(b.left - a.right, a.left - b.right) < 5) say(nm(e) + ' and ' + nm(x) + ' touch side by side');
            break;
          }
          if (!e.matches('.card, .callout')) return;
          words(e, (word, R, t) => { if (!R.length || t.closest('.sr-only') || t.closest('.card, .callout') !== e) return; for (let y = t; y !== e; y = y.parentElement) { const s = getComputedStyle(y); if (s.overflowX !== 'visible' || /absolute|fixed/.test(s.position)) return; }
            if (Math.min(...[...R].map((r) => r.left)) < a.left + 5 || Math.max(...[...R].map((r) => r.right)) > a.right - 5) say('"' + word + '" in ' + nm(e) + ' stands on the card\'s edge'); });
        });
        document.querySelectorAll('nav.side .hubp .navi a').forEach((a) => { const top = new Set(); if (seen(a)) words(a, (word, R) => { for (const r of R) top.add(Math.round(r.top)); }); if (top.size > 1) say('the menu\'s "' + txt(a) + '" takes two lines'); });
        return out;
      })).forEach((f) => add(f, h + at));
      S.errs.splice(0).forEach((e) => add(e, h + at));
    }
    await S.ctx.close();
  }
  await browser.close();
  Object.keys(bad).forEach((k) => console.log('✗ ' + k + '   [' + bad[k].slice(0, 6).join(', ') + (bad[k].length > 6 ? ' +' + (bad[k].length - 6) + ' more' : '') + ']'));
  const f = Object.keys(bad).length;
  console.log((f ? '✗ ' : '✓ ') + n + ' pages, ' + f + ' findings (' + Math.round((Date.now() - t0) / 1000) + ' s)');
  process.exit(f ? 1 : 0);
})();
