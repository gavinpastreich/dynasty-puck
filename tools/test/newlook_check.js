// "What's different", for a manager who used the site before the new menu (assets/js/pages-tour.js), on a phone:
//   node tools/test/newlook_check.js        about 20 seconds
// 1. it shows once: on the page the site opens on, with nothing else beside it (no "New on the site", no "Start here"),
//    names the starred pages that have another name now, and Got it puts it away for good, along with the updates it stands for
// 2. who never sees it: somebody new, and after three days, somebody who left it alone
// 3. the way back to it, and to the list of old pages: Start Here, the menu, the search
// 4. an old address says where its page went, once
// 5. the old names in the search box: every page the old menu had finds the page it is now, first in the list
const K = require('./page_kit.js');
let fails = 0; const ok = (c, m, more) => { if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 400)); } else console.log('ok  ', m); };
const DAY = 864e5;

(async () => {
  let browser = null;
  // a phone with these things kept on it, open at `at`
  const visit = async (store, at) => {
    const S = await K.open({ browser, phone: true, team: store.team || null, first: 'rules' }); browser = S.browser;
    // (let into both rooms from the start, as page_kit.js does: it did so again at a reload where Chromium had dropped the page's sessionStorage, and their updates were news)
    for (let i = 0; ; i++) {   // (on a busy machine Chromium sometimes forgets what a file:// page kept when it reloads: that would be a stranger's visit, so once more)
      await S.page.evaluate((o) => { localStorage.clear(); localStorage.setItem('kept', '1'); ['aur', 'dr'].forEach((r) => localStorage.setItem('dp_' + r + '_link', '1')); Object.keys(o).forEach((k) => localStorage.setItem('dp_' + k, JSON.stringify(o[k]))); }, store);
      await S.page.evaluate((h) => { history.replaceState(null, '', '#/' + h); }, at || '');
      await S.page.reload(); await S.page.waitForFunction(() => window.DP && DP.E && document.querySelector('#main .foot'), null, { timeout: 20000 }); await K.settle(S.page);
      if (i > 2 || await S.page.evaluate(() => localStorage.getItem('kept') === '1')) return S;
      console.log('     (the browser lost its storage: again)');
    }
  };
  const kept = (p, k) => p.evaluate((k) => JSON.parse(localStorage.getItem('dp_' + k)), k), boxes = (p) => p.evaluate(() => ['#newlook', '#newscard', '#tour-nudge'].filter((q) => document.querySelector('#main ' + q)));
  const OLD = { team: 'ROO', visitAt: Date.now() - DAY, favs: ['scout', 'weekly', 'adp'], tabs: ['home', 'team', 'season', 'trade'] };

  // ---- 1
  let S = await visit(OLD), p = S.page, t = await p.evaluate(() => (document.querySelector('#newlook') || {}).innerText || '');
  ok(JSON.stringify(await boxes(p)) === '["#newlook"]', 'a manager who knew the site gets one box on Home', await boxes(p));
  ok((await p.evaluate(() => document.querySelectorAll('#newlook li').length)) === 5 && t.length < 900, 'five things, short', t.length);
  ok(/Opponent Scouting is now on Weekly Matchup/.test(t) && /Season Sim is now on Standings: playoff odds/.test(t) && /Market Check is gone, the closest is Trade Values/.test(t) && !/The Weekly/.test(t), 'it says where the starred pages went', t.slice(-300));
  await p.reload(); await K.settle(p); ok((await boxes(p))[0] === '#newlook', 'it is still there after a reload');
  await K.go(p, 'team'); ok(!(await boxes(p)).length, 'not on every page');
  await p.goBack(); await K.settle(p); await p.tap('#newlook [data-act=look-seen]');
  ok(!(await boxes(p)).includes('#newlook') && (await kept(p, 'newlook')).ok === 1, 'Got it puts it away');
  await p.reload(); await K.settle(p); ok(!(await boxes(p)).some((x) => x !== '#tour-nudge'), 'and it stays away, with the updates it stands for', await boxes(p));
  ok(!S.errs.length, 'no errors', S.errs); await S.ctx.close();
  S = await visit(Object.assign({}, OLD, { startPage: 'radar' })); p = S.page;
  ok((await p.evaluate(() => location.hash)) === '#/radar' && (await boxes(p))[0] === '#newlook', 'a site that opens on another page shows it there'); await S.ctx.close();

  // ---- 2
  S = await visit({ team: 'ROO' }); p = S.page; ok((await kept(p, 'newlook')).fresh === 1 && !(await boxes(p)).includes('#newlook'), 'somebody new isn\'t told what changed');
  const first = () => p.evaluate(() => { const n = document.querySelector('#tour-nudge'), w = document.querySelector('#main .needs'); return [!!n && !!w && !!(n.compareDocumentPosition(w) & 4), n ? Math.round(n.getBoundingClientRect().bottom) : -1]; });
  let f1 = await first(); ok(f1[0] && f1[1] < 420 && (await boxes(p)).join() === '#tour-nudge' && (await kept(p, 'newsTop')) === await p.evaluate(() => DP.news()[0][1]), 'the way in comes first, and nothing is "new" to them', [f1, await boxes(p)]);
  await p.reload(); await K.settle(p); ok(!(await boxes(p)).includes('#newlook') && await p.evaluate(() => /Where did it go/.test(document.querySelector('#nav').textContent)), 'nor on the next visit; "Where did it go?" stands in the menu for everybody, for good'); await S.ctx.close();
  S = await visit(Object.assign({}, OLD, { newlook: { at: Date.now() - 4 * DAY } })); p = S.page;
  ok(!(await boxes(p)).some((x) => x !== '#tour-nudge') && (await kept(p, 'newlook')).ok === 1, 'after three days it goes by itself', await boxes(p));

  // the update put away is one of the auction or the draft room (on the preview, where everybody sees those), and this device isn't let in there: only what came after it is new
  const again = await p.evaluate(() => { const K = ['dp_aur_link', 'dp_dr_link', 'dp_newsTop'], was = K.map((k) => localStorage.getItem(k)), bad = []; K.slice(0, 2).forEach((k) => localStorage.removeItem(k));
    const N = DP.news(), hidden = DP.NEWS.filter((x) => !N.includes(x)); hidden.forEach((x) => { localStorage.setItem('dp_newsTop', JSON.stringify(x[1])); const want = DP.NEWS.slice(0, DP.NEWS.indexOf(x)).filter((y) => N.includes(y)).length, got = (DP.newsCard().match(/<li>/g) || []).length; if (got !== Math.min(3, want)) bad.push([x[1], got, want]); });
    K.forEach((k, i) => (was[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, was[i]))); return [hidden.length, bad]; });
  ok(!again[1].length, 'put away on the preview, "New on the site" doesn\'t come back here (' + again[0] + ' updates of the two rooms)', again[1]);

  // ---- 3 (the same phone: it knew the old menu)
  await p.tap('#menubtn'); await p.waitForTimeout(250); await p.tap('#nav a[href="#/tour?at=went-list"]'); await K.settle(p); await p.waitForTimeout(400);
  const seen = (q) => p.evaluate((q) => { const e = document.querySelector(q), b = e && e.getBoundingClientRect(); return !!b && b.height > 0 && b.top > 40 && b.top < innerHeight / 2; }, q);
  ok(await seen('#went-list'), 'the menu\'s "Where did it go?" opens the list, on screen');
  await K.go(p, 'tour?at=tour-went'); await p.waitForTimeout(400); ok(await seen('#tour-went') && (await p.evaluate(() => document.querySelectorAll('#tour-went .five li').length)) === 5, 'the five things can be read again on Start Here');
  await p.fill('#gsearch', 'where did it go'); ok(/Where did it go/.test(await p.evaluate(() => document.querySelector('#gresults button').innerText)), 'and the search finds it');
  await p.fill('#gsearch', 'watch list'); ok(/My watchlist/.test(await p.evaluate(() => document.querySelector('#gresults button').innerText)), '"watch list" is the watchlist, not a player');
  await p.evaluate(() => document.activeElement.blur());

  // ---- 4
  const toast = () => p.evaluate(() => { const t = document.querySelector('#toast'); return t.style.display === 'block' ? t.innerText : ''; });
  await K.go(p, 'scout?team=CGN'); ok(/Opponent Scouting is part of Weekly Matchup now/.test(await toast()), 'an old address says where its page went', await toast());
  await p.evaluate(() => { document.querySelector('#toast').style.display = 'none'; }); await K.go(p, 'rules'); await K.go(p, 'scout'); ok(!(await toast()), 'once', await toast());
  ok(await p.evaluate(() => { const w = (x) => x.toLowerCase().split(' ').sort().join(' '); return DP.HUBS.every((h) => h[3].every((t) => t[1].every((r) => { const n = DP.pageInfo(r)[2]; return w(t[0]) !== w(n) || t[0].toLowerCase() === n.toLowerCase(); }))); }), 'a tab has its page\'s name in the same order: Contracts & Cap');
  await K.go(p, 'elo'); ok(/^Elo & Luck is part of Power Rankings.* now\. The Elo ratings are a block for My Page, "Team ratings from results"\.$/.test(await toast()) && await p.evaluate(() => !!DP.WIDGETS.elo), 'a page whose two halves went to two places names both', await toast());

  // ---- 5: the menu as it was on December 22, 2026 (name, old route)
  const MENU = { scout: 'Opponent Scouting', outlook: 'Category Outlook', season: 'Season Sim', scenarios: 'Scenario Builder', path: 'Title Path', punt: 'Punt Planner', signing: 'Signing Sim', rankings: 'Rankings Hub', elo: 'Elo & Luck', tape: 'Tale of the Tape', trophies: 'Trophy Case', awards: 'Awards & Wrapped', auction: 'Auction War Room', draftrace: 'Draft Race', stacks: 'NHL Team Stacks', nhlteams: 'NHL Standings', leaders: 'Leaderboards', adp: 'Market Check', moves: 'Transactions', usage: 'Ice Time', preview: 'Weekly Preview', weekly: 'The Weekly', home: 'Dashboard', fa: 'Free Agents', values: 'Trade Value Chart', cap: 'Contracts & Cap', prospects: 'Prospects & MNR' };
  const bad = await p.evaluate((M) => Object.keys(M).map((r) => { const f = DP.jumpFind(M[r])[0]; return f && f.kind === 'page' && (DP.routeNow(f.route) === DP.routeNow(r) || (DP.JOINED || []).some((j) => j.r.includes(f.route) && j.r.includes(DP.routeNow(r)))) ? null : [M[r], f ? f.label || f.p.n : 'nothing']; }).filter(Boolean), MENU);
  ok(!bad.length, 'every old name finds its page first', bad);
  ok((await p.evaluate(() => (DP.jumpFind('elo').filter((x) => x.kind !== 'word')[0] || {}).route)) === 'elo', 'the first word of an old name finds the page before players whose name starts that way');
  ok((await p.evaluate(() => (DP.jumpFind('perault')[0] || { p: {} }).p.n)) === 'Gabe Perreault', 'a name with two letters missing is found');
  await browser.close();
  console.log(fails ? fails + ' FAILED' : 'all newlook checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
