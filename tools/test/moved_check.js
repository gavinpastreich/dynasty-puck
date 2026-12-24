// Pages that moved into another page or were put away (DP.MOVED in assets/js/app.js, docs/STAGING_REVIEW.md):
//   node tools/test/moved_check.js            all of it, about a minute
//   node tools/test/moved_check.js scout      only the old addresses that start with "scout"
// 1. every old address opens its new place without a note, with the parts of the link that still mean something, and the
//    card it was about on screen; Back goes to the page before it, not to the old address
//    (and an address with a team or a week that isn't there still opens the page)
// 2. favorites, the phone bar and My Page's quick links saved under an old name show the page it is now
// 3. every page put away (assets/js/parked/) works again when its script line is back in index.html, and is in the menu
const fs = require('fs'), path = require('path');
const K = require('./page_kit.js');
const only = process.argv[2] || '';
let fails = 0, n = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 400)); } else console.log('ok  ', m); };

// [old address, new address, what must be on screen (a selector) or null, words on it]
const CASES = [
  ['auction', 'offseason?tab=auction', '#au-plan', 'Who fits'], ['auction?team=SPG', 'offseason?tab=auction&team=SPG', '#au-plan', 'Who fits'], ['signing', 'offseason?tab=try', '#g-fa', ''], ['signing?team=SPG', 'offseason?tab=try&team=SPG', '#g-fa', ''],
  ['rules?view=sources', 'data', '#data-sources', 'Fantrax'], ['cap?view=summer', 'offseason?tab=dec', '#os-dec', 'Site\'s pick'], ['cap?view=tools', 'cap?view=tools', '.page-head', 'Contracts'],
  ['schedule?tab=stream&w=16', 'pickup?w=16', '.page-head', 'Free Agents'], ['schedule?tab=sos', 'fixtures', '#fx-starts', 'Starter games'],
  ['stacks', 'schedule'], ['stacks?all=1', 'schedule'], ['leaders', 'players'], ['leaders?view=teams', 'players'],
  ['nhlteams', 'schedule?tab=opp'], ['nhlteams?v=stats', 'schedule?tab=opp'], ['adp', 'values'],
  ['scout', 'matchup', '#m-beat', 'Lineup to beat'], ['scout?team=CGN&w=15', 'matchup?a=CGN&w=15', '#main .stats', 'Colganites'],
  ['rankings', 'power', '#pw-all', 'Every ranking side by side'], ['elo', 'power', '#pw-luck', 'Schedule luck'],
  ['outlook', 'cats?v=next', '#ct-next', 'by category'], ['outlook?w=16', 'cats?v=next&w=16', '#ct-next', 'Week 16 by category'],
  ['draftrace', 'picks', '#p-race', 'Who gets the top picks'], ['draftrace?t=CGN', 'picks', '#p-race'],
  ['moves', 'feed?view=moves', '#fd-moves', 'got away'], ['moves?team=SPG', 'feed?view=moves&team=SPG', '#fd-moves', 'got away'], ['preview', 'weekly?w=next', '#pv-out', ''], ['preview?w=2', 'weekly?w=2', '.page-head', 'The Weekly'],
  ['usage', 'lines?view=ice', '#ln-ice', 'Underused scorers'], ['usage?sort=dS&owner=fa', 'lines?view=ice&sort=dS&owner=fa', '#ln-ice', 'Rising'], ['shots', 'luck', '.page-head', 'Buy or Sell'], ['shots?k=G', 'luck?k=G', '.page-head', 'Buy or Sell'],
  ['trophies', 'records?view=review', '#rb-badges[open]', 'badge'], ['records?view=badges', 'records?view=review', '#rb-badges[open]', 'badge'], ['awards', 'records?view=review', '#rb-review', 'Weeks in first place'], ['awards?team=SPG', 'records?view=review&team=SPG', '#yr-team', 'South Philly Gravy'],
  ['tape', 'rivals', '#rv-two', 'Head to head'], ['tape?a=CGN&b=SPG', 'rivals?a=CGN&b=SPG', '#rv-two', 'Colganites'],
  ['season', 'playoffs'], ['season?n=500&po=6&noise=3.5', 'playoffs?n=500&po=6&noise=3.5', '#po-again #s-table tbody', '%'],
  ['scenarios', 'race', '#rc-whatif[open] .scn', 'no pick'], ['scenarios?f=14!ROO!SPG!1~14!CGN!BUZ!-1', 'race?f=14!ROO!SPG!1~14!CGN!BUZ!-1', '#rc-whatif[open] .scn', 'no pick'], ['path?team=CGN&n=500', 'deadline?team=CGN&n=500', '#dl-path', 'Which one player would help most?'],
  ['draft?tab=c27', 'draft', '#dc-mine', 'Your picks'], ['draft?tab=b2027', 'draft', '#dc-mine', 'Your picks'], ['draft?tab=nhl26', 'draft?tab=league&d=nhl', '#pd-w', 'NHL draft'], ['draft?tab=b2028', 'draft?tab=later&y=2028', '#lc-y', '2028'], ['draft?tab=b2029', 'draft?tab=later&y=2029', '#lc-y', '2029'],
  ['punt', 'cats?view=mine'], ['punt?p=Hit,PIM&team=CGN', 'cats?view=mine&team=CGN'],
];
module.exports = { CASES };

if (require.main === module) (async () => {
  const S = await K.open({ team: 'ROO', first: 'rules' });
  const { page, errs, browser } = S;
  if (!only) { // the league guide (tools/guide/guide.html) links pages, some with the name it gives them: each has to be there under that name
    const N = require('../guide/names'), L = N.links(fs.readFileSync(path.join(K.ROOT, 'tools/guide/guide.html'), 'utf8')), W = await page.evaluate(N.where, L.map((x) => x.a));
    const odd = L.filter((x) => !W.where[x.a] || (x.name && !W.names[x.a].includes(x.name))), bad = [];
    for (const x of odd) {   // or the name of the page's own button that the address turns on (Contracts & Cap: "Make room")
      if (W.where[x.a]) { await K.go(page, x.a, 20000); if ((await page.evaluate(() => [...document.querySelectorAll('#main .tviews .on')].map((e) => e.textContent.trim()))).includes(x.name)) continue; }
      bad.push([x.a, x.name || '']);
    }
    ok(L.length > 15 && !bad.length, `the league guide's ${L.length} links are pages of the site, under the names it gives them`, bad);
  }
  if (!only) { // the names of pages that are a button of another page now: the search opens the right one, and "Where did it go?" has them
    const G = { 'Weekly Calendar': 'calendar', 'Schedule Tools': 'schedule', 'Season Grid': 'fixtures', 'Pickup Planner': 'pickup', 'Player Rater': 'rater', 'Hot & Cold': 'form', 'Buy Low / Sell High': 'luck', 'Breakout Watch': 'breakout', 'Injuries & Depth': 'injuries', 'Lines & Ice Time': 'lines', 'Line & PP Changes': 'lines',
      'Trade Value Chart': 'values', 'Market Movers': 'movers', 'Trade History': 'history', 'Playoff Race': 'race', 'Playoff Picture': 'playoffs', 'Contention Windows': 'windows', 'Record Book': 'records', 'Rivalries': 'rivals', 'GM Report Cards': 'grades', 'Data & Updates': 'data', 'Model Scorecard': 'scorecard', 'Aging Curves': 'aging', 'Alerts': 'alerts', 'Compare': 'compare' };
    const bad = await page.evaluate((G) => { const L = DP.tourWent(); return Object.keys(G).filter((n) => { const f = DP.jumpFind(n)[0] || {}; return f.route !== G[n]; }).map((n) => n + ': ' + (DP.jumpFind(n)[0] || {}).label).concat(Object.keys(DP.PAGE_WAS).filter((r) => !DP.NEVER_OLD.test(r) && DP.pageName(r).indexOf(DP.PAGE_WAS[r]) && !L.some((x) => x[0] === r)).map((r) => 'not in the list: ' + r)).concat(L.filter((x) => { const l = DP.U.parseHash(DP.linkNow(x[0])); return !DP.pages[l.route] || !DP.pageInfo(l.route); }).map((x) => 'leads nowhere: ' + x[1])); }, G);
    ok(!bad.length, Object.keys(G).length + ' names of pages that joined another are found, and each has its line in "Where did it go?"', bad);
  }
  if (!only) { // a team or a week the season doesn't have (an old link, a typo): the page opens as if none was named
    const broke = []; for (const a of ['trade?team=constructor', 'alerts?team=nobody', 'cap?team=constructor', 'schedule?tab=opp&w=99', 'schedule?tab=opp&w=x', 'pickup?w=0', 'matchup?w=99', 'fa?view=constructor', 'radar?view=constructor', 'radar?tab=constructor', 'draft?tab=constructor', 'records?view=constructor']) { errs.length = 0; await K.go(page, a, 15000); if (errs.length || /Something went wrong/.test(await page.innerText('#main'))) broke.push([a, errs[0]]); }
    ok(!broke.length, 'a team or week that isn\'t there never stops a page', broke);
  }
  const hash = () => page.evaluate(() => location.hash.slice(2));
  // ---- 1. old addresses
  const listed = await page.evaluate(() => Object.keys(DP.MOVED));
  const tested = new Set(CASES.map((c) => c[0].split('?')[0].split('/')[0]));
  listed.forEach((r) => { if (!tested.has(r)) ok(false, 'every old address is tested: ' + r); });
  for (const [from, to, sel, words] of CASES.filter((c) => c[0].indexOf(only) === 0)) {
    errs.length = 0;
    await K.go(page, 'rules');
    await K.go(page, from, 25000);
    // a part worked out in the background (the season sim) is drawn late on a busy machine
    if (sel) await page.waitForFunction((q) => [...document.querySelectorAll('#main ' + q)].some((x) => { const b = x.getBoundingClientRect(); return b.height && b.top < innerHeight - 40 && b.bottom > 60; }), sel.replace(/,\s*/g, ', #main '), { timeout: 8000 }).catch(() => {});
    const r = await page.evaluate(({ sel, words }) => {
      const m = document.querySelector('#main'), e = sel ? [...m.querySelectorAll(sel)].filter((x) => x.getClientRects().length)[0] : null, b = e && e.getBoundingClientRect();
      return { h: location.hash.slice(2), note: /There is no page called/.test(m.innerText), broke: /Something went wrong/.test(m.innerText), h1: (m.querySelector('h1') || {}).innerText, sel: !sel || !!e,
        seen: !sel || !!(b && b.top < innerHeight - 40 && b.bottom > 60), y: b ? Math.round(b.top) : null, words: !words || (e && (e.innerText + [e, ...e.querySelectorAll('select')].filter((x) => x.matches('select')).map((x) => (x.selectedOptions[0] || {}).text).join(' ')).indexOf(words) >= 0), nav: document.querySelectorAll('#nav a.on').length };
    }, { sel, words });
    ok(r.h === to && !r.note && !r.broke && r.sel && r.seen && r.words && r.nav > 0 && !errs.length, `#/${from} opens #/${to}` + (sel ? ' at ' + sel : ''), Object.assign(r, { errs }));
    const len = await page.evaluate(() => { history.back(); return true; }); await page.waitForFunction(() => location.hash === '#/rules', null, { timeout: 5000 }).catch(() => {});
    if (len && (await hash()) !== 'rules') ok(false, `#/${from}: Back goes to the page before`, await hash());
  }
  if (!only) {
    // ---- 2. saved under an old name
    const olds = listed.slice(), sv = await page.evaluate((olds) => {
      const U = DP.U, out = {};
      U.store.set('favs', ['radar'].concat(olds)); const f = DP.favs(); out.favs = f; out.favOk = f.every((r) => DP.pageInfo(r)) && new Set(f).size === f.length && f[0] === 'radar' && olds.every((r) => f.indexOf(DP.routeNow(r)) >= 0);
      U.store.set('tabs', ['live', olds[0], 'trade', olds[1]]); const t = DP.tabRoutes(); out.tabs = t; out.tabOk = t.length === 4 && new Set(t).size === 4 && t.every((r) => DP.pageInfo(r)) && t[0] === 'live' && t.indexOf(DP.routeNow(olds[0])) >= 0;
      const b = document.createElement('div'); DP.WIDGETS.links.render(b, { pages: ['live'].concat(olds) }); const L = [...b.querySelectorAll('a')].map((a) => a.getAttribute('href').slice(2)); out.links = L; out.linkOk = L.length === new Set(L).size && L.every((r) => DP.pages[r]) && olds.every((r) => L.indexOf(DP.routeNow(r)) >= 0);
      U.store.set('favs', []); U.store.set('tabs', null); return out;
    }, olds);
    ok(sv.favOk, 'favorites saved under an old name', sv.favs); ok(sv.tabOk, 'the phone bar with an old page in it keeps its other pages', sv.tabs); ok(sv.linkOk, 'My Page quick links to old pages', sv.links);
    // links inside the site point at the new places (the redirect is for old links from outside)
    const src = fs.readdirSync(path.join(K.ROOT, 'assets/js')).filter((f) => /^(pages-|player|quick|needs|jump|live|ui)/.test(f) && f !== 'pages-info.js' && f !== 'pages-about.js').map((f) => [f, fs.readFileSync(path.join(K.ROOT, 'assets/js', f), 'utf8')]);
    const re = new RegExp("#/(" + listed.join('|') + ")\\b(?!-)|(?:DP\\.go|U\\.hash)\\('(" + listed.join('|') + ")'");
    const stale = []; src.forEach(([f, s]) => s.split('\n').forEach((l, i) => { const m = re.exec(l); if (m) stale.push(f + ':' + (i + 1) + ' ' + m[0]); }));
    ok(!stale.length, 'no page links to an old address', stale);
  }
  // ---- pages that wait for their time of the year: out of the menu and the tabs, never out of reach
  if (!only) {
    const when = await page.evaluate(() => { const E = DP.E, end = E.seasonEnd(), d = (x) => new Date(x).toISOString(), day = 864e5, W = DP.research.wjc, dl = Date.parse(E.RULES.tradeDeadline), all = ['deadline', 'wjc', 'mock', 'plweeks'], r = {};
      const at = { september: Date.parse(E.weeks[0].start + 'T12:00:00Z') - 10 * day, november: Date.parse(W.start) - 40 * day, tournament: Date.parse(W.start) + 2 * day, afterDeadline: dl + 5 * day, lastWeek: Date.parse(E.weeks[E.REG_WEEKS - 1].start + 'T12:00:00Z') + day, summer: end.getTime() + 20 * day };
      Object.keys(at).forEach((k) => { DP.nowOverride = d(at[k]); r[k] = all.filter((x) => DP.inSeason(x)).join(' '); }); DP.nowOverride = null; return r; });
    ok(when.september === '' && when.november === 'deadline' && when.tournament === 'deadline wjc' && when.afterDeadline === 'plweeks' && when.lastWeek === 'plweeks' && when.summer === 'mock plweeks', 'pages for one part of the year show then', when);
    const hid = await page.evaluate(async () => { DP.nowOverride = new Date(DP.E.seasonEnd().getTime() - 5 * 864e5).toISOString(); const wait = (ms) => new Promise((r) => setTimeout(r, ms)), has = (r) => !!document.querySelector('#nav a[href="#/' + r + '"], #famtabs a[href="#/' + r + '"]'), o = {};
      location.hash = '#/trade'; await wait(1500); o.trade = has('deadline'); location.hash = '#/radar'; await wait(1500); o.mock = has('mock'); location.hash = '#/deadline'; await wait(2500); o.open = has('deadline') && /Trade Deadline/.test(document.querySelector('#main h1').innerText); DP.nowOverride = null; return o; });
    ok(!hid.trade && !hid.mock && hid.open, 'out of its season a page is not in the menu, its address still opens it', hid);
  }
  await S.ctx.close();
  // ---- 3. pages put away come back with their script line
  if (!only) {
    const files = fs.readdirSync(path.join(K.ROOT, 'assets/js/parked')).filter((f) => /\.js$/.test(f)), html = fs.readFileSync(path.join(K.ROOT, 'index.html'), 'utf8');
    ok(files.every((f) => html.indexOf('assets/js/parked/' + f) > 0) && !/src="assets\/js\/parked/.test(html), 'index.html lists every page put away and loads none', files);
    const ctx = await browser.newContext({ viewport: K.DESK });
    await ctx.addInitScript(() => { try { localStorage.setItem('dp_team', JSON.stringify('ROO')); } catch (e) { /* none */ } });
    await ctx.route(/^https?:/, (r) => r.abort());
    const p2 = await ctx.newPage(), e2 = []; p2.on('pageerror', (e) => e2.push(e.message));
    const back = path.join(K.ROOT, 'index.parked-test.html');   // next to index.html, so its links work; removed below
    fs.writeFileSync(back, html.replace('  <script src="assets/js/live.js"></script>', files.map((f) => '  <script src="assets/js/parked/' + f + '"></script>\n').join('') + '  <script src="assets/js/live.js"></script>'));
    try {
      await p2.goto('file://' + back + '#/rules'); await p2.waitForFunction(() => window.DP && DP.E && DP.E.P && document.querySelector('#main .foot'), null, { timeout: 20000 });
      await K.go(p2, 'cats?view=league', 20000);   // a single card, not a page: its page shows it again
      ok(await p2.evaluate(() => document.querySelectorAll('.ccmap tbody tr').length > 5), 'put away, and back with its script line: which categories come together');
      for (const f of files.filter((x) => x !== 'catmap.js')) {
        const r = f.replace(/\.js$/, ''); e2.length = 0; await K.go(p2, r, 20000);
        const x = await p2.evaluate((r) => { const m = document.querySelector('#main'); return { h: location.hash.slice(2), menu: !!document.querySelector('#nav a.on[href="#/' + r + '"]') || !!document.querySelector('#famtabs a.on[href="#/' + r + '"]'), len: m.innerText.length, broke: /Something went wrong|There is no page/.test(m.innerText), icon: !!m.querySelector('h1 svg') }; }, r);
        ok(x.h === r && x.menu && x.len > 400 && !x.broke && !e2.length, `put away, and back with its script line: ${r}`, Object.assign(x, { e2 }));
      }
    } finally { fs.unlinkSync(back); }
    await ctx.close();
  }
  await browser.close();
  console.log((n - fails) + '/' + n + ' moved-page checks passed');
  process.exit(fails ? 1 : 0);
})();
