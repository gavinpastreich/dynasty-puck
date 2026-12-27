// The look, where a computer can judge it: on a phone (390, also with "Larger" text), a tablet (768, dark and light, and held
//   sideways: 1024, where the side menu leaves the least room beside it, and 1180), a laptop (1366) and a wide screen (1920), does anything run into the next column of its table · break a name in
//   the middle of a word · stand under a heading that is set to the other side of its colored cells · lose its green or red in
//   your own row · take two lines in the side menu · touch the card above or below it, or its own card's edge · lose the end of
//   a name or a button's words · leave one side of a card empty · draw a chart much larger or smaller than it was made for (its
//   words with it) · run a line of text past what an eye can follow back · make the page scroll sideways · hide some of a row
//   of buttons without saying so (it fades, or has an arrow: ui.moreRow) · split a clock time over two lines · let the numbers of one column start at another place
//   on every line (Power's ranks side by side, the standings with this week so far; a lineup's games, a week's scores) · cut off a phone's table that has to fit
//   and on the smallest phone (320), with normal and with the largest text, on more pages: all of that, and one text over another in a list,
//   a number on two lines in a tile, a report card's letter away from its name
//   and the auction's pages with a practice auction running, on the phone and the tablet, and its board on a TV (letters large
//   enough to read from the couch, nothing below the screen)
//   node tools/test/look_check.js              the pages these were found on, a minute or two
//   node tools/test/look_check.js all          every page (several minutes)
//   node tools/test/look_check.js cats,race    these pages only
const K = require('./page_kit.js');
const TEAM = 'ROO', t0 = Date.now(), arg = process.argv[2];
const PAGES = ['home', 'cats?v=next', 'cats', 'race?at=rc-whatif', 'pickup', 'aging', 'schedule', 'fixtures', 'windows', 'records', 'injuries', 'wjc', 'team', 'live', 'playoffs', 'fa', 'mypage', 'tour'];
const SMALL = ['lines?view=ice', 'team?view=roster', 'team-colors', 'cap?view=room', 'grades', 'standings', 'power', 'rivals', 'weekly', 'weekly?w=next', 'matchup', 'yours', 'settings', 'draft', 'prospects', 'trade', 'commish'];
const LOOKS = [[320, 'dark'], [320, 'light', { text: 'xl' }], [360, 'dark', { text: 'l' }], [390, 'dark'], [390, 'light', { text: 'xl' }], [768, 'dark'], [768, 'light'], [1024, 'dark', null, 768], [1180, 'light', null, 820], [1366, 'dark'], [1920, 'dark', null, 1080]];
const AUCTION = ['try-rooms', 'auction-room', 'auction-plan', 'auction-teams', 'auction-market', 'auction-results', 'auction-recap?example=1', 'auction-log', 'auction-rules', 'auction-setup', 'auction-admin', ...['draft', 'list', 'inbox', 'stage', 'clock', 'holes', 'thumb', 'chat', 'board', 'sheet', 'steps', 'desk', 'arena'].map((r) => 'try-rooms?r=' + r)];
(async () => {
  let browser = null, n = 0; const bad = {}, add = (k, h) => { (bad[k] = bad[k] || []).push(h); };
  for (const [w, theme, look, tall] of LOOKS) {
    const S = await K.open({ browser, team: TEAM, theme, phone: w < 600, size: { width: w, height: tall || 900 } }), P = S.page; browser = S.browser; if (w < 390) await P.setViewportSize({ width: w, height: 700 });
    if (look) await P.evaluate((L) => { DP.U.store.set('look', L); DP.applyLook(); }, look);
    let pages = arg === 'all' ? await K.routes(P) : arg ? arg.split(',') : w < 390 ? PAGES.concat(SMALL) : PAGES;
    // the best prospect's report and player page too: their curves were drawn for a wide card and shrunk to 6 px letters at 1024
    if (!arg || arg === 'all') { const id = await P.evaluate(() => encodeURIComponent(DP.players.filter((p) => p._pros && p.gm && p.ct === 'MNR').sort((a, b) => b.DV - a.DV)[0].id)); pages = pages.concat('radar?p=' + id, 'player/' + id); }
    const at = ' at ' + w + (look ? ' text ' + look.text : theme === 'light' ? ' light' : '');
    if (w >= 390 && w < 900 && (w < 600 ? !look || arg : theme === 'light')) { const a = arg && arg !== 'all' ? pages.filter((h) => /^auction-/.test(h)) : AUCTION; pages = pages.filter((h) => a.indexOf(h) < 0).concat(a.length ? ['practice'] : [], a); }
    if (w === 1920 && (!arg || arg === 'all' || /auction-board/.test(arg))) pages = pages.filter((h) => h !== 'auction-board').concat('practice', 'auction-board', 'sold out', 'auction-board');
    for (const h of pages) {
      if (h === 'practice') { await K.go(P, 'auction-setup?practice=1'); await P.click('#aur-pf button'); await P.waitForFunction(() => DP.AU && DP.AU.v && DP.AU.live === 'practice', null, { timeout: 15000 }); await P.waitForTimeout(500); continue; }
      // the same auction once it is over, with about a hundred sales: the board then has the biggest ones and what every team won
      if (h === 'sold out') {
        await P.evaluate(() => document.fullscreenElement && document.exitFullscreen()); await K.go(P, 'auction-results');
        const k = await P.evaluate(async () => { const AU = DP.AU, act = (a) => AU.act(a), T = AU.v.teams.map((x) => x.t), ids = Object.keys(AU.pool).filter((p) => DPA.available(AU.state(), p)).sort((a, b) => AU.pool[b].v - AU.pool[a].v); let k = 0;
          await act({ type: 'cm.pause' }); for (let i = 0; i < ids.length && k < 100; i++) for (let j = 0; j < T.length; j++) if (((await act({ type: 'cm.assign', team: T[(i * 5 + j) % T.length], pid: ids[i], amt: Math.max(100, AU.pool[ids[i]].v || 0) })) || {}).ok) { k++; break; }
          for (const l of AU.v.lots.slice()) await act({ type: 'cm.void', lot: l.id }); await act({ type: 'cm.end' }); return AU.v.status === 'done' ? k : 0; });
        if (k < 60) add('the practice auction could not be sold out (' + k + ' sales): the board at the end was not looked at', h + at); continue;
      }
      await K.go(P, h); n++;
      if (h === 'auction-board' && w === 1920) { await P.click('#aur-fs'); await P.waitForFunction(() => document.fullscreenElement, null, { timeout: 5000 }); await P.waitForTimeout(400); }
      (await P.evaluate(() => {
        const out = [], say = (s) => { if (out.indexOf(s) < 0) out.push(s); }, seen = (e) => e.getClientRects().length > 0 && (!e.checkVisibility || e.checkVisibility()), txt = (e) => e.textContent.replace(/\s+/g, ' ').trim().slice(0, 40);
        // (what is inside a closed <details> has a size in Firefox, and no words)
        const words = (e, f) => { const W = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); for (let t; (t = W.nextNode());) for (const m of t.data.matchAll(/[\p{L}\p{N}.'’-]+/gu)) { const r = document.createRange(); r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length); f(m[0], r.getClientRects(), t.parentElement); } };
        document.querySelectorAll('#main table.t').forEach((T) => {
          if (!seen(T)) return;
          T.querySelectorAll('tbody td').forEach((td) => {
            if (!seen(td) || !td.nextElementSibling || !seen(td.nextElementSibling) || getComputedStyle(td).overflowX !== 'visible') return;
            const edge = td.getBoundingClientRect().right;
            words(td, (word, R, e) => { if (e.closest('.sr-only') || !R.length) return; let box = e; while (box !== td && getComputedStyle(box).overflowX === 'visible') box = box.parentElement; if (box === td && Math.max(...[...R].map((r) => r.right)) > edge + 1.5) say('"' + txt(td) + '" runs into the next column'); });
          });
          // one place for every number of a column: the colored ranks, and the record with its place behind it
          T.querySelectorAll('tbody tr:first-child > td').forEach((c0, i) => ['.gr', '.st-pl', '.st-mv'].forEach((q) => { const x = [...T.querySelectorAll('tbody tr')].map((r) => r.children[i] && r.children[i].querySelector(q)).filter((e) => e && seen(e)).map((e) => e.getBoundingClientRect()); if (T.matches('.rkhub, #st-table .t') && x.length > 5 && Math.max(...x.map((b) => b.left)) - Math.min(...x.map((b) => b.left)) > 2) say('the numbers in column ' + (i + 1) + ' of ' + txt(T.querySelector('thead')).slice(0, 20) + '… start at different places'); }));
          if (innerWidth >= 390 && innerWidth < 600 && !DP.U.store.get('look', {}).text && T.matches('.pstat, #st-table .t')) { const w = T.closest('.tbl-wrap'), c = T.tHead.rows[0].children[T.matches('.pstat') ? T.tHead.rows[0].children.length - 1 : 3]; if (w && c.getBoundingClientRect().right > w.getBoundingClientRect().right + 5) say('the table ' + txt(T.querySelector('thead')).slice(0, 20) + '…, up to its "' + txt(c) + '", is wider than the phone'); }
          if (T.matches('.heat')) { const row = T.querySelector('tbody tr:has(td.hc)'); if (row) [...T.querySelectorAll('thead th')].forEach((th, i) => { const c = row.children[i]; if (c && c.matches('.hc') && seen(c) && getComputedStyle(th).textAlign !== getComputedStyle(c).textAlign) say('the headings of ' + txt(T.querySelector('thead')).slice(0, 20) + '… aren\'t over their colored cells'); }); }
          const plain = T.querySelector('tr.mine td:not(.hot, .cold, .agd, .hc)'); if (plain) T.querySelectorAll('tr.mine td:is(.hot, .cold, .agd)').forEach((c) => { if (getComputedStyle(c).backgroundColor === getComputedStyle(plain).backgroundColor) say('"' + txt(c) + '" in your own row has lost its color'); });
        });
        // lists: the games of a lineup and the scores of a week end under each other, and a sentence isn't set in columns
        const ends = {}; document.querySelectorAll('#main .lineup .slot:not(:has(> .avtag)) > .gms, #main .wk-res .num').forEach((e) => { if (!seen(e)) return; const li = e.closest('.slot, li'), k = (li.matches('.slot') ? 'games of a lineup' : 'scores of the results') + ' at ' + Math.round(li.getBoundingClientRect().left); (ends[k] = ends[k] || new Set()).add(Math.round(e.getBoundingClientRect().right)); });
        Object.keys(ends).forEach((k) => { const x = [...ends[k]]; if (Math.max(...x) - Math.min(...x) > 2) say('the ' + k + ' do not end under each other'); });
        document.querySelectorAll('#main .list-plain > li').forEach((e) => { if (/flex/.test(getComputedStyle(e).display) && seen(e) && [...e.childNodes].filter((x) => x.nodeType === 3 && x.data.trim()).length > 1) say('a sentence of a list set in columns: "' + txt(e).slice(0, 50) + '"'); });
        document.querySelectorAll('#main :is(.tn, .scn-nm, .plink)').forEach((e) => { if (seen(e)) words(e, (word, R) => { if (!/[-.]/.test(word) && new Set([...R].map((r) => Math.round(r.top))).size > 1) say('"' + word + '" breaks in the middle'); }); });
        // a tile's number stays whole ("$8.48" and "M" on two lines), and a report card's letter stays with its name
        document.querySelectorAll('#main .stat .v').forEach((e) => { if (seen(e)) words(e, (word, R) => { if (/\d/.test(word) && !/-/.test(word) && new Set([...R].map((r) => Math.round(r.top))).size > 1) say('the number "' + word + '" of "' + txt(e.parentElement) + '" breaks in the middle'); }); });
        { const C = [...document.querySelectorAll('#main .grcell')].filter((e) => seen(e) && e.children.length > 1 && e.children[1].matches('.gr')).map((e) => ({ e, y: Math.round(e.getBoundingClientRect().top), n: e.children[0].getBoundingClientRect(), g: e.children[1].getBoundingClientRect() }));
          C.forEach((c) => { if (c.g.top - Math.max(...C.filter((x) => Math.abs(x.y - c.y) < 3).map((x) => x.n.bottom)) > 8) say('the letter of "' + txt(c.e) + '" stands away from its name'); }); }
        // a clock time with its AM or PM and its zone (U.tie in util.js)
        { const W = document.createTreeWalker(document.getElementById('main'), NodeFilter.SHOW_TEXT); for (let t; (t = W.nextNode());) for (const m of t.data.matchAll(/\d{1,2}(:\d\d)?\s([AP]M\b|[ap]\.m\.)(\s([A-Z]{2,4}\b|your time))?/g)) { const r = document.createRange(); r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length); if (new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1 && seen(t.parentElement)) say('the time "' + m[0] + '" stands on two lines'); } }
        // a list's lines: a number lay over the end of a name (Ice Time's underused scorers, 320 px and the largest text)
        if (innerWidth < 600) document.querySelectorAll('#main :is(.list-plain, .uslist, .gw-l) > li').forEach((li) => { if (!seen(li)) return; const L = [...li.children].filter((x) => seen(x) && !/absolute|fixed/.test(getComputedStyle(x).position)).map((x) => { const r = []; words(x, (word, R, t) => { if (!t.closest('.sr-only, .clamp') && !/hidden|clip/.test(getComputedStyle(t).overflowX)) r.push(...R); }); return r; });
          L.forEach((A, i) => L.slice(i + 1).forEach((B) => { if (A.some((p) => B.some((q) => Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > Math.min(p.height, q.height) * 0.45))) say('one text over another in "' + txt(li) + '"'); })); });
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
        // words cut off where they can't be read by scrolling, charts out of scale, lines too long, a page wider than its screen
        document.querySelectorAll('#main :is(button, .btn, .badge, h1, h2, h3, .tn)').forEach((e) => { if (seen(e) && !e.closest('.sr-only') && getComputedStyle(e).overflowX !== 'visible' && e.clientWidth > 4 && e.scrollWidth > e.clientWidth + 1 && !/auto|scroll/.test(getComputedStyle(e).overflowX)) say('"' + txt(e) + '" is cut off'); });
        document.querySelectorAll('#main svg[viewBox] text').forEach((e) => { const a = e.getBoundingClientRect(), b = e.ownerSVGElement.getBoundingClientRect(); if (a.width && b.width > 200 && (a.right > b.right + 2 || a.left < b.left - 2)) say('"' + txt(e) + '" runs out of its chart'); });
        document.querySelectorAll('#main svg[viewBox]').forEach((e) => { const b = e.getBoundingClientRect(), k = b.width / e.viewBox.baseVal.width; if (b.width > 300 && e.querySelector('text') && (k > 1.3 || k < 0.75)) say('the chart "' + (e.getAttribute('aria-label') || '').slice(0, 40) + '" is drawn at ' + Math.round(k * 100) + '% of its size'); });
        document.querySelectorAll('#main :is(p, li, .hint, .callout)').forEach((e) => {
          if (!seen(e) || ![...e.childNodes].some((x) => x.nodeType === 3 && x.data.trim().length > 20)) return; const s = getComputedStyle(e), f = parseFloat(s.fontSize), b = e.getBoundingClientRect();
          const letters = Math.round((b.width - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)) / (f * 0.49)); if (letters > 175 && e.textContent.trim().length > letters * 1.1) say('"' + txt(e) + '…" runs ' + letters + ' letters to the line');
        });
        // two or three columns in a card: what belongs in the wide first one fell beside it
        document.querySelectorAll('#main .card *').forEach((e) => {
          if (e.childElementCount < 2 || !seen(e) || getComputedStyle(e).display !== 'grid') return; const a = e.getBoundingClientRect(), T = getComputedStyle(e).gridTemplateColumns.split(' ').map(parseFloat); if (a.width < 520 || a.height < 300 || T.length < 2 || T.length > 3) return;
          const H = [[a.top, a.top], [a.bottom, a.bottom]], put = (b) => { if (b.width > 1 && b.height > 1 && b.left < a.left + T[0] * 0.9) H.push([b.top, b.bottom]); };
          words(e, (word, R) => [...R].forEach(put)); e.querySelectorAll('svg, img, canvas, input, select, button, td, .meter').forEach((x) => put(x.getBoundingClientRect()));
          H.sort((x, y) => x[0] - y[0]); let end = a.top, gap = 0; H.forEach((x) => { gap = Math.max(gap, x[0] - end); end = Math.max(end, x[1]); }); if (gap > a.height * 0.5) say(nm(e.closest('.card')) + ' has an empty first column for ' + Math.round(gap) + ' px');
        });
        const tv = document.fullscreenElement && document.querySelector('#aur-bd');
        if (tv) { words(tv, (word, R, e) => { const f = parseFloat(getComputedStyle(e).fontSize); if (R.length && !e.closest('.tbadge, .sr-only') && f < innerWidth * 0.011) say('"' + word + '" on the TV board is ' + Math.round(f) + ' px'); }); if (tv.getBoundingClientRect().bottom > innerHeight + 1) say('the TV board is taller than the screen'); }
        if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 1) say('the page scrolls sideways');
        document.querySelectorAll('#famtabs *, #main *').forEach((e) => { if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 4 && /auto|scroll/.test(getComputedStyle(e).overflowX) && !/more-/.test(e.className) && !e.matches('table, select, textarea, pre') && !e.querySelector('table') && e.querySelector('button, a') && seen(e)) say('a row of buttons goes on past the side and nothing says so: ' + e.textContent.trim().slice(0, 50)); });
        if (innerWidth >= 390) document.querySelectorAll('nav.side :is(.hubp .navi a, .hub .hubl)').forEach((a) => { const top = []; if (seen(a)) words(a, (word, R, e) => { if (!e.closest('.sr-only')) for (const r of R) top.push(r.top); }); if (top.length && Math.max(...top) - Math.min(...top) > 12) say('the menu\'s "' + txt(a) + '" takes two lines'); });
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
