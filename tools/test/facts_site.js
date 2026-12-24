// What the site says, for check_facts.py: the data files, the engine and the pages' own functions run in Node (no browser)
// and the league facts they give written out as one JSON document. Nothing is judged here: check_facts.py works the same
// facts out from raw/ and config/ with its own code and compares.
//   node tools/test/facts_site.js            the facts, to standard output
//   node tools/test/facts_site.js --pages    the pages as drawn in a browser: every table, card and list check_facts.py reads
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..'), out = (o) => { const b = Buffer.from(JSON.stringify(o)); for (let i = 0; i < b.length;) { try { i += fs.writeSync(1, b, i); } catch (e) { if (e.code !== 'EAGAIN') throw e; } } process.exit(0); };

if (!process.argv.includes('--pages')) {
  global.document = { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, createElement() { return { getContext() { return null; } }; }, head: { appendChild() {} }, documentElement: { dataset: {} } };
  const has = (f) => fs.existsSync(path.join(ROOT, f)), dir = (d) => (has(d) ? fs.readdirSync(path.join(ROOT, d)).filter((f) => /\.js$/.test(f)).map((f) => d + '/' + f) : []);
  require('./load.js')(['data/league.js', 'data/prospects.js', 'data/career.js', 'data/streaks.js'].filter(has).concat(dir('data/weeks'), dir('data/gl'))
    .concat(['util', 'engine', 'ui', 'charts', 'dash', 'player', 'pages-overview', 'pages-season', 'pages-live', 'pages-weekly', 'pages-rivals', 'pages-records'].map((f) => 'assets/js/' + f + '.js')));
  const DP = global.DP, E = DP.E, L = DP.league, M = DP.meta; E.init();
  const H = E.history(), wk = H.weeks.filter((w) => w.games && w.games.length), by = (f) => Object.fromEntries(E.teams.map((t) => [t, f(t)])), id = (p) => p.id;
  const R = DP.recordData(), S = DP.catStreaks(), detail = wk.map((w) => DP.weekDetail && DP.weekDetail[w.n]).filter(Boolean), PR = DP.playerRecords(detail), hi = (a) => a.map((r) => [r.l, r.top.map((x) => [x.v, x.id, x.t, x.n]), r.more]);
  out({
    season: M.season, built: M.built, years: E.YEARS, capByYear: M.capByYear, weeks: M.weeks, h2h: M.h2h, cats: E.CATS.map((c) => c.k), names: by((t) => DP.U.teamName(t)),
    grad: [E.RULES.gradSkater, E.RULES.gradGoalie], form: L.form, period: (L.fantrax || {}).period, fetched: (L.fantrax || {}).fetched, divisions: (L.fantrax || {}).divisions,
    players: E.P.map((p) => ({ id: p.id, n: p.n, pos: p.pos, G: p.G, gm: p.gm, fs: p.fs, ct: p.ct, sal: p.sal, sal26: p.sal26, wv: p.wv, nhl: p.nhl, nt: p.nt, fd: p.fd, cgp: p.cgp, est: p.cgps, ytd: p.ytd, l14: p.l14, sa: p.sa, s25: p.s25, adp: p.adp, cy: p.cy, c: p.c, car: p.car, h: p.h,
      need: p.gm && p.ct === 'MNR' ? E.graduation(p).need : null, off: E.offCap(p) })),
    career: DP.careerOld || {}, rosters: by((t) => E.rosters[t].map(id)),
    standings: L.standings, act: E.actual(), fxWeeks: L.fxWeeks, liveWeek: L.score,
    history: wk.map((w) => ({ n: w.n, from: w.from, to: w.to, cor: w.cor, tot: w.tot, vec: by((t) => w.vec[t].slice()), games: w.games.map((g) => ({ a: g.a, b: g.b, r: g.r, sa: g.sa, sb: g.sb, off: g.off || 0 })), after: DP._weekly.standingsAfter(H, w.n).list.map((r) => [r.t, r.W, r.L, r.T]) })),
    rows: by((t) => DP.seasonRows(t).map((r) => [r.n, r.opp, r.W, r.L, r.T, r.res, r.place])), wl: H.wl, rec: H.rec, avg: H.avg, rankT: H.rankT, allPlay: H.allPlay,
    streaks: R.streaks, recCats: R.cats.map((x) => ({ c: x.c, v: x.best && x.best.v, at: x.best ? [[x.best.t, x.best.n]].concat(x.best.tied.map((o) => [o.t, o.n])) : [], avg: x.avg })), catCur: S.cur, catBest: S.best, highs: hi(PR.sk).concat(hi(PR.gk)),
    days: DP.dayRecords(Object.values(DP.weekDays || {})).map((r) => ({ k: r.k, best: r.best, ties: r.ties, n: r.n, sum: r.sum })), h2hAll: DP.allPlayH2H().M,
    cap: by((t) => E.teamCap(t).map((y) => ({ total: y.total, cap: y.cap, space: y.space, adj: y.adj, ir: y.ir, mn: y.mn, n: y.n, irP: y.irP.map(id), mnP: y.mnP.map(id), dead: y.byType.Dead || 0 }))), capMoves: by((t) => E.capMoves(t)), penalties: L.penalties,
    picks: L.picks, picksOf: by((t) => E.picksOf(t).map(E.pickKey)), trades: L.trades, moves: L.moves, grads: L.grads, logs: DP.gl || {}, streakFile: DP.streaks || null
  });
}

// the pages named after --pages as drawn: each table (the heading above it, its column names, each row's cells with the text,
// the team badges and the players in them), each number tile, and the whole text. Read as a reader sees it, never from the data.
if (process.argv.includes('--pages')) (async () => {
  const K = require('./page_kit.js'), named = process.argv.slice(process.argv.indexOf('--pages') + 1);
  const { browser, page, errs } = await K.open({ size: { width: 1600, height: 1000 } }), pages = {};
  for (const r of named) {
    const stuck = await K.go(page, r, 15000);
    if (stuck) errs.push(r + ': still ' + stuck);
    await page.evaluate(() => { document.querySelectorAll('#main details').forEach((d) => { d.open = true; }); document.querySelectorAll('#main [data-more="all"], #main [data-xrows], #main #h-more').forEach((b) => b.click()); });
    await K.settle(page, 8000);
    pages[r] = await page.evaluate(() => {
      const M = document.getElementById('main');
      const txt = (e) => { const o = [], w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const s = w.currentNode.nodeValue.trim(); if (s) o.push(s); } return o.join(' ').replace(/\s+/g, ' ').replace(/[\u2212\u2013](?=[\d$.])/g, '-').trim(); };
      const all = (e, q) => (e.matches(q) ? [e] : []).concat([...e.querySelectorAll(q)]);
      const cell = (e) => ({ x: txt(e), b: all(e, '.tbadge').map((b) => txt(b)), p: [...new Set(all(e, '[data-pid]').map((b) => b.dataset.pid))] });
      const above = (t) => { for (let e = t; e && e !== M; e = e.parentElement) for (let s = e.previousElementSibling; s; s = s.previousElementSibling) { const h = /^H[1-4]$/.test(s.tagName) ? s : s.querySelector('h1,h2,h3,h4'); if (h) return txt(h); } return ''; };
      return { text: txt(M), tiles: [...M.querySelectorAll('.stat')].map((s) => ['.l', '.v', '.d'].map((q) => { const e = s.querySelector(q); return e ? txt(e) : ''; })),
        cards: [...M.querySelectorAll('.card')].map((c) => cell(c)),
        tables: [...M.querySelectorAll('table')].map((t) => ({ title: above(t), head: [...t.querySelectorAll('thead tr:last-child th')].map((h) => txt(h).replace(/\s*[▾▴]\s*$/, '')), rows: [...t.querySelectorAll('tbody tr')].map((r) => [...r.cells].map(cell)) })) };
    });
  }
  await browser.close();
  out({ pages, errs });
})().catch((e) => { console.error(e.stack || e); process.exit(/Cannot find module 'playwright'|Executable doesn't exist/.test(String(e)) ? 77 : 1); });
