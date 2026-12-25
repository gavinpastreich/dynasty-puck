// "Today's site and the new one": the same pages in both, side by side, for the go-live decision (docs/BEFORE_AND_AFTER.pdf on main).
//   NODE_PATH=$(npm root -g) node tools/guide/before_after.js <checkout of main> <checkout of the preview branch> <out.pdf>
// Two builds of the same night's data should be compared, so give the second one main's data folder. About a minute. The words are in PH and PC below;
// a phone's page lengths are measured, the first-visit seconds in FACTS were measured by hand on December 23, 2026 (docs/BUILD_NOTES.md, the note about the Dashboard coming first).
const { chromium } = require('playwright'), path = require('path'), http = require('http'), fs = require('fs');
const [oldRoot, newRoot, out] = process.argv.slice(2);
const TYPE = { js: 'text/javascript', css: 'text/css', html: 'text/html', png: 'image/png', svg: 'image/svg+xml', json: 'application/json', woff2: 'font/woff2' };
const PH = [
  ['home', 'The first page', 'What needs you today comes first: your lineup, injuries, prospects about to graduate, deadlines. The rest is shorter, and you can move or hide any card.'],
  ['team', 'Your team', 'The one very long page is now four short views: This week, Season, Strategy and Roster.'],
  ['matchup', 'Your next matchup', 'Opponent Scouting is part of it, so there is one chance to win instead of two that disagreed. "Try a lineup" is new.'],
  ['trade', 'A trade', '"In short" is new: who the deal helps and why, before all the detail. On a phone the detail is folded, and a tap opens it.'],
  ['players', 'Players', 'One list, "Show", for what to look at, the best contracts too. Filters and columns sit behind a button each, and more of the list fits on the first screen.'],
  ['player', 'One player', 'A tap on a name opens his card first, with his club\'s colors, his photo and three tabs (season, contract, lately); this is the full page. Tags ("target", "not interested") and a private note are new.'],
  ['standings', 'Standings', 'Under each record: what it becomes with this week\'s score so far.'],
  ['menu', 'The menu', 'Groups that open, instead of one long list. Pages that answered the same question are one page now.']
];
const PC = [['home', 'The first page on a computer'], ['trade', 'A trade on a computer'], ['team', 'Your team on a computer'], ['players', 'Players on a computer']];
const LOSE = ['Leaderboards: the top-10 list for each statistic. Players sorts by any column instead.', 'NHL Standings with the NHL teams\' own stats, and NHL Team Stacks.', 'Punt Planner. The Trade Finder keeps a small version, and you can tell the site which categories you\'re giving up.',
  'Market Check: the whole list next to other leagues\' drafts. A player\'s page still has his own line.', 'A few cards: how active each GM is, what a win costs in the draft race, the awards for contract, trade and pickup of the year, which categories come together.'];

async function shoot(b, root) {
  const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[f.split('.').pop()] || 'application/octet-stream' }); r.end(e ? '' : d); }); });
  await new Promise((f) => srv.listen(0, '127.0.0.1', f)); const url = 'http://127.0.0.1:' + srv.address().port + '/', R = { len: {} };
  for (const ph of [true, false]) {
    const ctx = await b.newContext(ph ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, timezoneId: 'America/New_York' } : { viewport: { width: 1360, height: 860 }, deviceScaleFactor: 1.5, timezoneId: 'America/New_York' });
    await ctx.addInitScript(() => { if (localStorage.getItem('dp_team')) return; const o = { team: 'ROO', theme: 'light', newlook: { at: Date.now(), ok: 1 }, newsTop: '*', tourSeen: 1, visitAt: Date.now() - 864e5 }; Object.keys(o).forEach((k) => localStorage.setItem('dp_' + k, JSON.stringify(o[k]))); });
    await ctx.route((u) => !u.href.startsWith(url) && !/assets\.nhle\.com/.test(u.href), (r) => r.abort());
    const p = await ctx.newPage(); await p.goto(url + '#/home'); await p.waitForFunction(() => window.DP && DP.E && document.querySelector('#main .page-head'), null, { timeout: 30000 }); await p.waitForTimeout(3000);
    // a page made of several counts once; the auction room's (but My plan) and the hidden app's don't
    if (ph) R.pages = await p.evaluate(() => { const on = (r) => DP.pages[r] && !/^(app-|auction-(?!plan))/.test(r) && (!DP.inSeason || DP.inSeason(r)); return DP.JOINED ? DP.HUBS.reduce((n, h) => n + h[3].reduce((k, t) => k + (t.J ? +t[1].some(on) : t[1].filter(on).length), 0), 0) : DP.NAV.reduce((a, g) => a + g[1].filter((x) => on(x[0])).length, 0); });
    const id = await p.evaluate(() => { const E = DP.E, top = (t, i) => E.rosters[t].slice().sort((a, b) => b.DV - a.DV)[i].id; return { p: (E.P.find((x) => x.n === 'Cale Makar') || E.P[0]).id, a: top('ROO', 1), b: top('SPG', 2) }; });
    const at = { player: 'player/' + id.p, trade: 'trade?t=ROO,SPG&a=p:' + id.b + '>ROO|p:' + id.a + '>SPG', menu: 'standings' };
    for (const [n] of ph ? PH : PC) {
      await p.evaluate((h) => { location.hash = '#/' + h; }, at[n] || n); await p.waitForTimeout(n === 'trade' ? 5000 : 2200);
      await p.evaluate(() => { scrollTo(0, 0); const t = document.querySelector('#toast'); if (t) t.style.display = 'none'; });
      if (ph && n !== 'menu') R.len[n] = await p.evaluate(() => document.documentElement.scrollHeight / innerHeight);
      if (n === 'menu') { await p.tap('#menubtn'); await p.waitForTimeout(500); }
      R[(ph ? 'p' : 'd') + n] = 'data:image/jpeg;base64,' + (await p.screenshot({ type: 'jpeg', quality: 80 })).toString('base64');
    }
    await ctx.close();
  }
  srv.close(); return R;
}

(async () => {
  const b = await chromium.launch(), [O, N] = await Promise.all([shoot(b, oldRoot), shoot(b, newRoot)]), scr = (x) => x < 9.95 ? x.toFixed(1) : String(Math.round(x));
  const FACTS = [['Pages in the menu now', O.pages, N.pages], ['First page on a phone, in screens', scr(O.len.home), scr(N.len.home)], ['Your team on a phone, in screens (new: the first of four views)', scr(O.len.team), scr(N.len.team)], ['First visit on a slow phone (simulated, measured December 23)', '8.7 s', '5.0 s']];
  const pair = (k, x) => { const l = O.len[x[0]] ? '<p class="len">On a phone: ' + scr(O.len[x[0]]) + ' screens today, ' + scr(N.len[x[0]]) + ' in the new version' + (x[0] === 'team' ? ' (the first view)' : '') + '.</p>' : ''; return '<section class="pair ' + k + '"><div><h2>' + x[1] + '</h2>' + (x[2] ? '<p>' + x[2] + '</p>' : '') + (k === 'p' ? l : '') + '</div><div class="two"><figure><figcaption>Today</figcaption><img src="' + O[k + x[0]] + '" alt=""></figure><figure><figcaption class="n">New</figcaption><img src="' + N[k + x[0]] + '" alt=""></figure></div></section>'; };
  const day = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/Chicago' });
  const html = '<!doctype html><meta charset="utf-8"><title>Today\'s site and the new one</title><style>@page{size:Letter;margin:.55in}*{box-sizing:border-box}body{font:11pt/1.45 -apple-system,"Segoe UI",Inter,"DejaVu Sans",Arial,sans-serif;color:#1c2128;margin:0}h1{font-size:24pt;margin:0 0 4pt;letter-spacing:-.01em}h2{font-size:14pt;margin:0 0 3pt}p{margin:0 0 6pt}.sub{color:#57606a}' +
    'table{border-collapse:collapse;width:100%;margin:12pt 0 16pt}th,td{text-align:left;padding:6pt 8pt;border-bottom:1px solid #d0d7de}td+td,th+th{text-align:right;font-variant-numeric:tabular-nums}td:last-child{font-weight:700}ul{margin:4pt 0 14pt;padding-left:16pt}li{margin:3pt 0}' +
    '.sheet{break-before:page;display:grid;gap:14pt}.pair{break-inside:avoid}.pair.p{display:grid;grid-template-columns:1fr 4.35in;gap:16pt;align-items:start}.pair.p .len{color:#57606a;font-size:9.5pt}.two{display:grid;grid-template-columns:1fr 1fr;gap:9pt}figure{margin:0}figcaption{font-size:9pt;font-weight:700;color:#57606a;margin-bottom:3pt}figcaption.n{color:#a5400a}img{width:100%;display:block;border:1px solid #d0d7de;border-radius:6pt}.wide{break-before:page}.pair.d .two{grid-template-columns:1fr;gap:8pt}.pair.d img{width:6.85in}</style>' +
    '<h1>Today\'s site and the new one</h1><p class="sub">Dynasty Puck HQ, ' + day + '. The same pages from the same night\'s data: on the left what the league sees today, on the right the version on staging. Some odds and values differ a little, because the new version works them out a little differently. The new one goes live on Saturday, December 26, mid-morning Central.</p>' +
    '<table><tr><th></th><th>Today</th><th>New</th></tr>' + FACTS.map((f) => '<tr><td>' + f[0] + '</td><td>' + f[1] + '</td><td>' + f[2] + '</td></tr>').join('') + '</table>' +
    '<h2>What everybody notices</h2><ul><li>A shorter menu. Every old link, bookmark and favorite still opens the right page.</li><li>"What needs me today" on top of the first page.</li><li>A trade explained in one card before the numbers.</li><li>The search box answers questions: "cap space Gators", "who has Makar", "when do lineups lock".</li><li>Make it yours: the palette at the top right has 90 color schemes in dark and light, four of them for color-blind eyes. A menu of your own, twelve looks for a player\'s card or one you build.</li></ul>' +
    '<h2>What is gone</h2><ul>' + LOSE.map((x) => '<li>' + x + '</li>').join('') + '</ul><h2>Going live</h2><p>One command, rehearsed on a copy, and one to go back. Everybody\'s team, favorites, watch list and plans stay. Saturday, December 26, is a good day for it: no lineup lock until Monday, and the World Juniors page is there for the first game at noon Central. What changed, on one page: docs/STAGING_REVIEW.md. The steps: docs/GO_LIVE.md. Until then you can try it at gavinpastreich.github.io/dynasty-puck/staging/.</p>' +
    [0, 2, 4, 6].map((i) => '<div class="sheet">' + pair('p', PH[i]) + pair('p', PH[i + 1]) + '</div>').join('') + PC.map((x) => '<div class="wide">' + pair('d', x) + '</div>').join('');
  const p = await b.newPage(); await p.setContent(html, { waitUntil: 'load' }); await p.pdf({ path: out, preferCSSPageSize: true, printBackground: true }); await b.close();
  console.log(out, Math.round(fs.statSync(out).size / 1024) + ' KB', JSON.stringify(FACTS));
})().catch((e) => { console.error(e); process.exit(1); });
