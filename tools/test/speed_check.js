// Has a page become slow? Every page on a phone with a team chosen, each held to its own budget (speed_budget.json):
//   node tools/test/speed_check.js             about a minute; exit 1 when a page is over its budget
//   node tools/test/speed_check.js home,cap    these pages only
//   node tools/test/speed_check.js --all       also prints every page's numbers (DP_ROOT=path measures another copy of the site)
//   node tools/test/speed_check.js home --first=home,matchup   the site opened fresh on these pages (home and the Team Hub otherwise)
//   node tools/test/speed_check.js --write     measure and set the budgets anew (after a change that is meant to cost something)
// Counted rather than timed, so a busy machine gives about the same answer: the elements on the page, how often the browser had
// to lay it out, how far it jumps while it fills in, all the work it takes and the longest single piece of it (the screen doesn't
// answer meanwhile); for the site opened fresh also the kilobytes and the work before anything shows. Work is the processor time the page itself used (Chromium's trace), not the time that went by, in units: 1 = a
// fixed piece of the same kind of work, measured next to it (about 0.03 s on a laptop, 0.12 s on a slow phone).
// The site opened fresh is measured three times, for the budget as for the check, and the lowest work counts: nothing makes a load do less than it has to.
'use strict';
if (process.env.DP_BROWSER && !/^(chromium|http)$/.test(process.env.DP_BROWSER)) { console.log('✓ runs in Chromium only (it reads Chromium\'s trace)'); process.exit(0); }
const fs = require('fs'), path = require('path');
const K = require('./page_kit.js');
const ARG = process.argv.slice(2), ONLY = (ARG.find((a) => !a.startsWith('--')) || '').split(',').filter(Boolean), WRITE = ARG.includes('--write'), ALL = ARG.includes('--all') || WRITE;
const FILE = path.join(__dirname, 'speed_budget.json'), B = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {}, TEAM = 'ROO', t0 = Date.now();
const EXTRA = ['team/' + TEAM + '?view=season', 'team/' + TEAM + '?view=strat', 'team/' + TEAM + '?view=roster', 'player/*05w9c*', 'player/*0457k*', 'matchup?view=try', 'draft?tab=day'], FIRST = ((ARG.find((a) => a.startsWith('--first=')) || '').slice(8) || 'home,team/' + TEAM).split(',');
const DEF = (t) => [].concat(...[...t.matchAll(/src="([^"]+)"/g)].map((m) => [...fs.readFileSync(path.join(K.ROOT, m[1]), 'utf8').matchAll(/DP\.pages(?:\.|\[')([\w-]+)(?:'\])? = \{/g)].map((x) => x[1])));   // the pages a part's files define
// kilobytes: what a visit really fetches. In a checkout every script stands in index.html by itself, and the parts nobody gets before one of their
// pages is opened (tools/bundle_site.py: the rooms, the draft room, the long texts) would count too; "rest" comes right after the first page, so it does
const LATER = new Set(); fs.readFileSync(path.join(K.ROOT, 'index.html'), 'utf8').replace(/<!-- part:(\w+)\b[\s\S]*?<!-- \/part:\1 -->/g, (t, k) => { if (k !== 'rest' && !FIRST.some((h) => DEF(t).includes(h.split(/[/?]/)[0]))) t.replace(/src="([^"]+)"/g, (x, f) => LATER.add(path.join(K.ROOT, f))); return t; });
const NAME = { n: 'elements', w: 'units of work', max: 'units in one piece', first: 'units before anything shows', lay: 'layouts', kb: 'KB', cls: 'jump' };
// what a page may take: its budget with room for a week's new games and trades; a page without one yet gets the last line.
// first: code that runs for the first time costs more units on GitHub's machine than on the one the budgets come from: 9.6 and 10.0 for a commit
// that takes 7.2 to 7.6 here (a5b53988, five runs), 1.3 times. That, and 12% to grow (docs/BUILD_NOTES.md "The Dashboard's first look")
const room = (b) => ({ n: b.n * 1.35 + 150, w: b.w * 1.5 + 1.5, max: b.max * 1.5 + 0.8, first: (b.first || 0) * 1.3 * 1.12, lay: b.lay * 1.5 + 12, kb: b.kb ? b.kb * 1.15 : 1e9, cls: Math.max(0.05, b.cls + 0.03) }), NEW = { n: 4000, w: 9, max: 5, first: 99, lay: 30, kb: 1e9, cls: 0.05 };

(async () => {
  const S = await K.open({ team: TEAM, phone: true }), got = {}, size = {};
  let kb = 0; const count = (P) => P.on('request', (r) => { const f = r.url().replace(/^file:\/\//, '').replace(/[?#].*$/, ''); if (r.url().startsWith('file:') && !LATER.has(f)) { try { kb += (size[f] = size[f] || fs.statSync(f).size) / 1024; } catch (e) { /* not a file */ } } });
  // jumps, and a cheap way to see that a page has finished: nothing added for a moment, and it doesn't say it is loading
  const watch = () => { window.__cls = 0; window.__mut = 0; new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) window.__cls += e.value; })).observe({ type: 'layout-shift' }); new MutationObserver((m) => { window.__mut += m.length; const b = document.getElementById('main'); if (!window.__shown && b && b.querySelector('h1, h2') && b.textContent.length > 250) { window.__shown = 1; performance.mark('shown'); } }).observe(document, { childList: true, subtree: true, characterData: true }); };
  // (idle by the processor time it uses, not by the clock: work done in slices leaves gaps, and a busy machine makes them long)
  const quiet = async (P, re) => {
    const c = P.__cd = P.__cd || await S.ctx.newCDPSession(P); if (!P.__on) { P.__on = 1; await c.send('Performance.enable', { timeDomain: 'threadTicks' }); }
    const st = async () => [(await c.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration').value, await P.evaluate(() => window.__mut)];
    let a = await st(), calm = 0; for (let i = 0; i < 120 && calm < 2; i++) { await P.waitForTimeout(100); const b = await st(); calm = b[1] === a[1] && b[0] - a[0] < 0.006 && !(calm && i < 60 && await P.evaluate((x) => new RegExp(x).test(document.getElementById('main').innerText), re)) ? calm + 1 : 0; a = b; }
  };
  const LOAD = K.LOADING.source, mark = (P, x) => P.evaluate((m) => { performance.mark(m); }, x);
  // the fixed piece of work: arithmetic, text, and a table of 1,500 cells laid out
  const unit = async (P) => { await mark(P, 'dp:unit'); await P.evaluate(() => {
    let s = 0; for (let i = 0; i < 3e6; i++) s = (s * 31 + i) % 1000003; const d = document.createElement('div'); let h = '<table>'; for (let r = 0; r < 150; r++) { h += '<tr>'; for (let c = 0; c < 10; c++) h += '<td class="num"><b>' + (r * c + s % 7) + '</b></td>'; h += '</tr>'; }
    d.innerHTML = h + '</table>'; document.body.appendChild(d); const y = d.offsetHeight; d.remove(); return y; }); await mark(P, 'dp:end'); };
  const layouts = async (P) => (await P.__cd.send('Performance.getMetrics')).metrics.find((m) => m.name === 'LayoutCount').value;
  // (kilobytes only for a fresh load: later on it depends on which pages came before)
  const seen = async (P, h, k0, l0) => { const l = await layouts(P); const c = await P.evaluate(() => [document.querySelectorAll('*').length, window.__cls]); got[h] = { n: c[0], cls: c[1], lay: l - l0, kb: Math.round(kb - k0) }; };

  // measure these pages; the work is read from the trace afterwards
  const run = async (list, first) => {
    const P = S.page; await P.evaluate(() => { location.hash = '#/rules'; }); await quiet(P, LOAD); await S.browser.startTracing(P, { categories: ['disabled-by-default-devtools.timeline', 'blink.user_timing'] });
    for (const h of list) {
      await unit(P); await P.evaluate(() => { window.__cls = 0; }); const l0 = await layouts(P);
      await P.evaluate((r) => { performance.mark('dp:' + r); location.hash = '#/' + r; }, h); await quiet(P, LOAD); await mark(P, 'dp:end'); await seen(P, h, kb, l0);
    }
    // the site opened fresh on a page
    for (const h of first) for (const k of [1, 2, 3]) {
      const Q = await S.ctx.newPage(), at = 'first load: ' + h + '#' + k; count(Q); await Q.addInitScript((m) => { performance.mark('dp:' + m); }, at); await Q.addInitScript(watch); const k0 = kb;
      await Q.goto(K.URL0 + '#/' + h); await Q.waitForFunction(() => window.DP && document.querySelector('#main .foot'));
      // (the Team Hub starts on its next view 1.2 s later: ended before that, one load had 824 elements and the next 1,675)
      await Q.waitForTimeout(1600); await quiet(Q, LOAD);
      await mark(Q, 'dp:end'); await seen(Q, at, k0, 0); await unit(Q); await Q.close();
    }
    const ev = JSON.parse(await S.browser.stopTracing()).traceEvents, M = ev.filter((e) => /^dp:/.test(e.name)).sort((a, b) => a.ts - b.ts), task = {}, units = [], seg = [];
    ev.forEach((e) => { if (e.name === 'RunTask' && e.ph === 'X' && e.tdur) (task[e.pid + '|' + e.tid] = task[e.pid + '|' + e.tid] || []).push(e); });
    M.forEach((m, i) => { if (m.name === 'dp:end') return; const z = M.slice(i + 1).find((x) => x.name === 'dp:end' && x.pid === m.pid); if (!z) return;
      // (a task that is running when the mark is made counts: it is the one that draws the page)
      const T = (task[m.pid + '|' + m.tid] || []).filter((e) => e.ts + e.dur > m.ts && e.ts < z.ts).map((e) => e.tdur / 1000); const sh = /first load/.test(m.name) && ev.find((e) => e.name === 'shown' && e.pid === m.pid && e.ts > m.ts && e.ts < z.ts), F = sh ? (task[m.pid + '|' + m.tid] || []).filter((e) => e.ts + e.dur > m.ts && e.ts < sh.ts).reduce((a, e) => a + e.tdur / 1000, 0) : 0; seg.push([m.name.slice(3), T.reduce((a, b) => a + b, 0), Math.max(0, ...T), F]); });
    seg.forEach((s, i) => { if (s[0] === 'unit') units.push([i, s[1]]); });
    seg.forEach((s, i) => { if (s[0] === 'unit') return; const near = units.slice().sort((a, b) => Math.abs(a[0] - i) - Math.abs(b[0] - i)).slice(0, 5).map((x) => x[1]).sort((a, b) => a - b), u = near[near.length >> 1]; Object.assign(got[s[0]], { w: +(s[1] / u).toFixed(2), max: +(s[2] / u).toFixed(2), first: +(s[3] / u).toFixed(2), u: Math.round(u) }); });
    // three loads, one answer: the lowest work, of the ones that filled in all the way; the most elements and kilobytes; the middle jump
    for (const h of first) {
      const at = 'first load: ' + h, L = [1, 2, 3].map((k) => { const g = got[at + '#' + k]; delete got[at + '#' + k]; return g; }), top = Math.max(...L.map((g) => g.n)), full = L.filter((g) => g.n >= top * 0.95), lo = (A, k) => Math.min(...A.map((g) => g[k]));
      got[at] = { n: top, cls: L.map((g) => g.cls).sort((a, b) => a - b)[1], lay: lo(full, 'lay'), kb: Math.max(...L.map((g) => g.kb)), w: lo(full, 'w'), max: lo(full, 'max'), first: lo(L, 'first'), u: L[1].u };
      if (process.env.V) console.log(at + ': ' + L.map((g) => g.n + ' elements, ' + g.w + ' units, first look ' + g.first).join(' | '));
    }
  };
  count(S.page); await S.page.evaluate(watch);
  const R = ONLY.length ? ONLY.filter((h) => !/^first/.test(h)) : (await K.routes(S.page)).concat(EXTRA), F = ONLY.length && !ARG.some((a) => a.startsWith('--first=')) ? [] : FIRST;
  await run(R, F);
  const over = (h) => { const g = got[h], L = B.pages && B.pages[h] ? room(B.pages[h]) : NEW; return Object.keys(NAME).filter((k) => g[k] > L[k] && !(h.startsWith('first') && !B.pages)).map((k) => NAME[k] + ' ' + (k === 'cls' ? g[k].toFixed(3) : Math.round(g[k] * 10) / 10) + ' (up to ' + (k === 'cls' ? L[k].toFixed(3) : Math.round(L[k] * 10) / 10) + (B.pages && B.pages[h] ? '' : ', it has no budget of its own yet') + ')'); };
  // a page over its budget is measured once more: the smaller number counts
  if (!WRITE) { const bad = Object.keys(got).filter((h) => over(h).length); if (bad.length) { const was = {}; bad.forEach((h) => { was[h] = got[h]; }); await run(bad.filter((h) => !/^first/.test(h)), bad.filter((h) => /^first/.test(h)).map((h) => h.slice(12))); bad.forEach((h) => { Object.keys(NAME).forEach((k) => { got[h][k] = Math.min(got[h][k], was[h][k]); }); }); } }
  if (ALL) Object.keys(got).forEach((h) => { const g = got[h]; console.log(h.padEnd(28) + 'elements ' + String(g.n).padStart(5) + '  work ' + g.w.toFixed(1).padStart(5) + '  longest ' + g.max.toFixed(1).padStart(4) + (g.first ? '  first look ' + g.first.toFixed(1) : '') + '  layouts ' + String(g.lay).padStart(3) + '  jump ' + g.cls.toFixed(3) + '  KB ' + String(g.kb).padStart(5) + '  unit ' + g.u + ' ms'); });
  if (WRITE) {
    const O = ONLY.length ? B.pages || {} : {}; Object.keys(got).forEach((h) => { const g = got[h]; O[h] = { n: g.n, w: g.w, max: g.max, lay: g.lay, kb: g.kb, cls: +g.cls.toFixed(3) }; if (g.first) O[h].first = g.first; });
    fs.writeFileSync(FILE, '{ "about": "What each page took when this was written (tools/test/speed_check.js --write); the check allows some room on top. KB of a first load: what a visit fetches, without the parts that come with a page of theirs (rooms, draft room, long texts)",\n  "pages": {\n' + Object.keys(O).map((h) => '    ' + JSON.stringify(h) + ': ' + JSON.stringify(O[h])).join(',\n') + '\n  } }\n'); console.log('✓ budgets for ' + Object.keys(got).length + ' pages written');
  }
  const L = WRITE ? [] : Object.keys(got).map((h) => [h, over(h)]).filter((x) => x[1].length); L.forEach((x) => console.log('✗ ' + x[0] + ': ' + x[1].join(', ')));
  if (L.some((x) => x[1].some((y) => /^layouts/.test(y)))) console.log('  (many layouts: something asks for a size, like innerWidth or offsetHeight, while the page draws; U.vw() keeps the width)');
  const sum = (k) => Object.keys(got).reduce((a, h) => a + got[h][k], 0); await S.browser.close();
  console.log((L.length ? '✗ ' : '✓ ') + Object.keys(got).length + ' pages, ' + Math.round(sum('w')) + ' units of work in all, longest piece ' + Math.max(...Object.keys(got).map((h) => got[h].max)).toFixed(1) + ', ' + L.length + ' over budget' + Object.keys(got).filter((h) => got[h].first).map((h) => ', ' + h + ' ' + got[h].first.toFixed(1) + (B.pages && B.pages[h] ? ' of ' + room(B.pages[h]).first.toFixed(1) : '')).join('') + ' (' + Math.round((Date.now() - t0) / 1000) + ' s)');
  process.exit(L.length ? 1 : 0);
})().catch((e) => { console.log('✗ the check stopped: ' + e.message.split('\n')[0]); process.exit(1); });
