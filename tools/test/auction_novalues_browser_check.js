// node tools/test/auction_novalues_browser_check.js   (needs Playwright; PORT=8890; about a minute)
// Nothing in the auction says what a player is worth (the owner, December 24, 2026: no projected values, "I don't want a ton of information
// influencing how much people spend and value players"). Every auction page and window is opened as a manager, as the commissioner and in the
// practice room, while the auction is set up and while it runs, and the check fails on
//   a word of that kind (WORDS) anywhere in it: text, folded parts, titles, labels, gray examples in boxes, copied and downloaded texts;
//   HQ's own estimate for a player next to his name (each player's estimate is made to end in 7, which no bid does, and not to be 90% of one either: the hometown price);
//   an estimate in what the server sends or the page keeps (AU.pool, the contract calls).
// Then the auction ends: only then "How it went" compares the prices with the estimates, which also shows that this check would see them.
'use strict';
const fs = require('fs'), path = require('path'), { chromium } = require(process.env.PLAYWRIGHT || 'playwright'), busy = require('./auction_busy');
const PORT = +(process.env.PORT || 8890), T0 = Date.now(), REPO = path.resolve(__dirname, '../..'); let n = 0, bad = 0;
const ok = (c, m, x) => { n++; if (c) return; bad++; console.log('✗ ' + m + (x === undefined ? '' : ': ' + JSON.stringify(x).slice(0, 700))); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const WORDS = 'project(ed|ion|s\\b)|estimat|\\bworth\\b|bargain|overpa(y|id)|underpa(y|id)|\\ba steal\\b|expected (price|cost|bid)|HQ (expects|suggests|thinks)|suggest(ed|s|ion)|likely|good value|player value|value left|inflation|best available|best of the rest|surplus|replacement level|price range|half go for|dynasty value|asking price|\\btiers?\\b';
// a page that only managers or only the commissioner have work on is opened by both anyway
const PAGES = ['auction-room', 'auction-board', 'auction-calls', 'auction-plan', 'auction-market', 'auction-teams', 'auction-results', 'auction-log', 'auction-recap', 'auction-rules', 'auction-admin', 'auction-setup'];

// what the page holds: words of the kind, and an estimate beside its player's name
const look = ([W, P]) => {
  const re = new RegExp('.{0,60}(' + W + ').{0,40}', 'gi'), out = [], boxes = ['#main', '#modal-body', '.adr-cm', '.toast', '#toast'].map((s) => document.querySelector(s)).filter(Boolean), seen = new Set();
  const txt = (e) => { let s = ''; const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); while (w.nextNode()) if (!/^(SCRIPT|STYLE)$/.test(w.currentNode.parentNode.nodeName) && !w.currentNode.parentNode.closest('.foot')) s += w.currentNode.data + ' '; return s.replace(/\s+/g, ' '); };
  boxes.forEach((b) => {
    let s = txt(b); b.querySelectorAll('[title], [aria-label], [placeholder], [data-tip]').forEach((e) => { ['title', 'aria-label', 'placeholder', 'data-tip'].forEach((a) => { if (e.hasAttribute(a)) s += ' | ' + e.getAttribute(a); }); });
    (s.match(re) || []).concat(s.match(/.{0,40}\bWAR\b.{0,20}/g) || []).forEach((m) => out.push(m.trim()));
    // the smallest box around a name: a row, a card, an item, a paragraph
    b.querySelectorAll('li, tr, p, .aur-lot, .adr-lot, .adr-q, .callout').forEach((e) => { if (e.querySelector('li, tr, .aur-lot, .adr-lot')) return; const t = txt(e); P.forEach(([nm, v]) => { if (t.includes(nm) && t.includes(v) && !seen.has(nm + v)) { seen.add(nm + v); out.push(nm + ' beside ' + v + ': ' + t.slice(0, 120)); } }); });
    if (b.id === 'modal-body') P.forEach(([nm, v]) => { const t = txt(b); if (t.includes(nm) && t.includes(v)) out.push(nm + ' beside ' + v + ' in a window'); });
  });
  const v0 = [...document.querySelectorAll('#main a[href], #modal-body a[href]')].map((e) => e.getAttribute('href')).filter((h) => /^#\/(player|prospect|rankings|values|market|warroom|auction|compare|offseason|movers)\b(?!-)/.test(h)); if (v0.length) out.push('a way to HQ\'s value pages: ' + [...new Set(v0)].slice(0, 3).join(', '));
  const A = DP.AU, k = Object.values(A.pool || {}).filter((p) => p.v != null).length + ((A.v && A.v.calls) || []).filter((c) => c.v != null).length; if (k && A.v && A.v.status !== 'done') out.push(k + ' estimates in what the page keeps');
  return [...new Set(out)];
};
const fm = (c) => '$' + (c / 100).toFixed(2) + 'M';

(async () => {
  const br = await chromium.launch(); let est = [], me = '';
  const clean = async (pg, what) => { const L = await pg.evaluate(look, [WORDS, est]); ok(!L.length, what, L.slice(0, 6)); };
  const go = async (pg, r) => { await pg.evaluate((x) => { DP.ui.closeModal && DP.ui.closeModal(); location.hash = '#/' + x; }, r); await pg.waitForFunction((x) => DP._navCur === x || location.hash.indexOf(x) < 0, r.split('?')[0]); await sleep(180); };
  const walk = async (pg, who) => {
    for (const r of PAGES) {
      await go(pg, r); await clean(pg, who + ', ' + r);
      for (const t of await pg.$$eval('#main [role=tab]', (L) => L.filter((e) => e.offsetParent).map((e) => e.id))) { await pg.click('#' + t); await sleep(50); await clean(pg, who + ', ' + r + ', ' + t); }
    }
  };
  // a player's windows: his card, the larger view of a card, putting him up, a max, an amount far over the price
  const windows = async (pg, who, up, free) => {
    const win = async (what, f, a) => { await pg.evaluate(f, a); await sleep(200); ok(await pg.isVisible('#modal-body'), who + ': ' + what + ' opens'); await clean(pg, who + ', ' + what); };
    await go(pg, 'auction-room');
    await win('the card of a player who is up', (id) => DP.AU.card(id), up.pid); await win('the card of a player in the pool', (id) => DP.AU.card(id), free);
    await win('the larger view', ([l, p]) => DP.AU.h.bidModal(l, p), [up.id, up.pid]);
    if (who !== 'commissioner') { await win('putting one up', (id) => DP.AU.h.nominateModal(id), free); await win('a max', (id) => DP.AU.h.maxModal(id), free); }
    await pg.evaluate(() => DP.ui.closeModal());
  };
  const B = await busy({
    port: PORT, bids: 60, chat: 6, sold: 8,
    doc: (d) => { d.pool.concat(d.calls || []).forEach((p) => { if (p.v) p.v = Math.max(107, p.v - (p.v % 10) + 7); if (p.v % 9 === 0) p.v += 10; }); est = d.pool.concat(d.calls || []).filter((p) => p.v).map((p) => [p.n, fm(p.v)]); },
    before: async (B0) => { me = B0.doc.calls && B0.doc.calls.length ? B0.doc.calls[0].t : B0.T[0]; const M = await B0.page(br, me), C = await B0.page(br, '*commish*'); ok(est.length > 100, 'the estimates are there to be found', est.length); await walk(M, 'before it opens, a manager'); await walk(C, 'before it opens, the commissioner'); await M.context().close(); await C.context().close(); }
  });
  const v = await B.view(), up = v.lots[0], free = B.free[8];
  ok(!Object.values((await B.call('GET', '/api/pool', B.tok[me])).pool).some((p) => p.v != null) && !(v.calls || []).some((c) => c.v != null), 'the server sends no estimate while the auction runs');
  me = B.teams[0]; const M = await B.page(br, me), C = await B.page(br, '*commish*');
  // a plan with somebody up, somebody led and somebody in the pool: no price of ours in it
  await go(M, 'auction-plan'); await M.evaluate(([t, L]) => DP.myPlan.add(t, L.map((id) => ({ id, n: DP.AU.pool[id].n }))), [me, [up.pid, free, B.free[9], v.lots.find((l) => l.by === me).pid]]); await sleep(150);
  await go(M, 'auction-rules'); await go(M, 'auction-plan');
  ok(await M.$$eval('#aur-gpl input', (L) => L.length >= 6 && L.every((i) => !i.value && !i.placeholder)), 'My plan: every price starts empty', await M.$$eval('#aur-gpl input', (L) => L.map((i) => i.dataset.gpi + ':' + i.value + ':' + i.placeholder))); ok(await M.$$eval('#aur-gpb input', (L) => L.length === 3 && L.every((i) => !i.value && !i.placeholder)), 'My plan: every budget starts empty');
  await walk(M, 'a manager'); await walk(C, 'the commissioner'); await windows(M, 'a manager', up, free); await windows(C, 'commissioner', up, free);
  // the questions about an amount, on paper, and what is copied or downloaded
  const said = await M.evaluate(([L, f]) => { const S = DP.AU.state(), l = S.lots.find((x) => x.id === L), h = DP.AU.h, o = [h.farOver ? h.farOver(l.pid, 5000) : '']; window.dispatchEvent(new Event('beforeprint')); o.push([...document.querySelectorAll('#main > *:not(.foot)')].map((e) => e.textContent).join(' '), DPA.resultsCsv(S), DPA.toCsv(DPA.contractRows(S, h.sheetOpts(S))), DPA.toCsv(DPA.callSheet(S)), DPA.logCsv ? DPA.logCsv(S, DP.AU.log) : '', DPA.recapText ? DPA.recapText(S) : '', JSON.stringify(DP.AU.log.map((e) => e.x || ''))); return o; }, [up.id, free]);
  said.forEach((t, i) => { const m = String(t).match(new RegExp('.{0,60}(' + WORDS + ').{0,40}', 'i')); ok(!m, 'texts that are asked, printed, copied or downloaded (' + i + ')', m && m[0]); });
  // the search box on top opens the auction's own card, and a phone's view is as clean
  await go(M, 'auction-market'); await M.keyboard.press('/'); await sleep(150); const nm = B.doc.pool.find((p) => p.id === free).n; await M.keyboard.type(nm); await sleep(350); await M.keyboard.press('Enter'); await sleep(350);
  ok(await M.evaluate((x) => { const b = document.querySelector('#modal-body'); return !!b && b.textContent.includes(x) && !!b.querySelector('.aur-pcard'); }, nm), 'a player looked up from an auction page opens the auction\'s card'); await clean(M, 'the card from the search');
  await M.setViewportSize({ width: 390, height: 844 }); await walk(M, 'a manager on a phone'); await windows(M, 'a manager on a phone', up, free);
  // the practice room
  const P = await (await br.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' })).newPage(), perr = []; P.on('pageerror', (e) => perr.push(e.message)); require('./ask_kit')(P, (d) => d.accept(d.defaultValue()));
  await P.goto(B.url + '/#/auction-setup'); await P.waitForFunction(() => window.DP && DP.E && DP.E.auction && document.querySelector('#main .foot')); await clean(P, 'not signed in, the way in');
  await go(P, 'auction-plan'); await P.waitForTimeout(400); if (await P.$('#aur-gpm')) { await P.selectOption('#aur-gpm', me); await sleep(400); } await clean(P, 'not signed in, My plan');
  await go(P, 'auction-recap'); await P.click('[data-arx=go]'); await P.waitForSelector('#arc-all', { timeout: 60000 }); await clean(P, 'the example of how it went'); ok(!(await P.$('#arc-est')), 'the example compares no price with an estimate'); await P.click('[data-arx=stop]');
  await go(P, 'auction-setup'); await P.click('#aur-pf button:not([type=button])'); await P.waitForFunction(() => DP.AU.v && DP.AU.conn.mode === 'practice'); await sleep(300); await walk(P, 'practice');
  // what the server writes by itself (emails, pushes, the calendar) and the words in the pages' code that no walk came to
  const src = ['tools/auction-server/alerts.js', 'tools/auction-server/server.js', 'assets/js/auction-core.js'].concat(fs.readdirSync(REPO + '/assets/js').filter((f) => /^pages-auction/.test(f)).map((f) => 'assets/js/' + f));
  src.forEach((f) => { fs.readFileSync(path.join(REPO, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').split('\n').forEach((l, i) => { const t = l.replace(/(^|\s)\/\/ .*$/, ''), S = (t.match(/'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`/g) || []).filter((s) => /\s/.test(s) && !/^'[.#\[]/.test(s) && !/^'\s*</.test(s) || />[^<]*\s/.test(s)).map((s) => s.replace(/<[^>]*>/g, ' ')); const m = S.join(' ').match(new RegExp('.{0,50}(' + WORDS + ').{0,30}', 'i')); if (m && !(/recap/.test(f) && /HQ\\?'s estimate|HQ thought|model|estimates|an estimate|Wanted more|'Estimate '/.test(l))) ok(false, f + ' says', m[0]); }); }); n++;
  // over: now it may compare, and this check sees it
  await B.must('cm', { type: 'cm.last', end: 1 }); for (const l of (await B.view()).lots) await B.act('cm', { type: 'cm.void', lot: l.id }); if ((await B.view()).status !== 'done') await B.act('cm', { type: 'cm.end' });
  const done = await B.view(); ok(done.status === 'done', 'the auction is over', done.status); await C.setViewportSize({ width: 1366, height: 768 }); await go(C, 'auction-recap'); await C.waitForFunction(() => DP.AU.v.status === 'done'); await C.waitForSelector('#arc-est', { timeout: 8000 }).catch(() => {});
  const L = await C.evaluate(look, [WORDS, est]); ok(L.some((x) => /estimate/i.test(x)) && L.some((x) => /beside/.test(x)), 'after the end "How it went" compares, and this check would have found it', L.slice(0, 4));
  ok(!B.errs.length && !perr.length, 'no errors', B.errs.concat(perr).slice(0, 4));
  await br.close(); B.stop(); console.log((bad ? bad + ' of ' + n + ' checks failed' : 'No values in the auction: all ' + n + ' checks passed') + ', ' + Math.round((Date.now() - T0) / 1000) + ' s'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
