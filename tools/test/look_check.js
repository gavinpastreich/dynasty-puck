// The look, where a computer can judge it: on a phone (390), a tablet (768) and a laptop (1366), does anything
//   run into the next column of its table · break a name in the middle of a word · stand under a heading that is set to the
//   other side of its colored cells · lose its green or red in your own row · take two lines in the side menu
//   node tools/test/look_check.js              the pages these were found on, about 40 seconds
//   node tools/test/look_check.js all          every page (several minutes)
//   node tools/test/look_check.js cats,race    these pages only
const K = require('./page_kit.js');
const TEAM = 'ROO', t0 = Date.now(), arg = process.argv[2];
const PAGES = ['cats?v=next', 'cats', 'race?at=rc-whatif', 'pickup', 'aging', 'schedule', 'fixtures', 'windows', 'records', 'injuries', 'wjc', 'team'];
(async () => {
  let browser = null, n = 0; const bad = {}, add = (k, h) => { (bad[k] = bad[k] || []).push(h); };
  for (const w of [390, 768, 1366]) {
    const S = await K.open({ browser, team: TEAM, phone: w < 600, size: { width: w, height: 900 } }), P = S.page; browser = S.browser;
    for (const h of arg === 'all' ? await K.routes(P) : arg ? arg.split(',') : PAGES) {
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
        document.querySelectorAll('nav.side .hubp .navi a').forEach((a) => { const top = new Set(); if (seen(a)) words(a, (word, R) => { for (const r of R) top.add(Math.round(r.top)); }); if (top.size > 1) say('the menu\'s "' + txt(a) + '" takes two lines'); });
        return out;
      })).forEach((f) => add(f, h + ' at ' + w));
      S.errs.splice(0).forEach((e) => add(e, h + ' at ' + w));
    }
    await S.ctx.close();
  }
  await browser.close();
  Object.keys(bad).forEach((k) => console.log('✗ ' + k + '   [' + bad[k].slice(0, 6).join(', ') + (bad[k].length > 6 ? ' +' + (bad[k].length - 6) + ' more' : '') + ']'));
  const f = Object.keys(bad).length;
  console.log((f ? '✗ ' : '✓ ') + n + ' pages, ' + f + ' findings (' + Math.round((Date.now() - t0) / 1000) + ' s)');
  process.exit(f ? 1 : 0);
})();
