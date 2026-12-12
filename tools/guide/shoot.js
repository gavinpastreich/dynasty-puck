// Screenshots for the league guide PDF (tools/guide/build.sh). Usage: PW_PATH=... node tools/guide/shoot.js <outdir> [only...]
// Opens the local site, relays Fantrax through curl (sandbox CA) so the Live chip is on, and captures pages or cards.
// Every shot is the real site on real data (the Live Scoreboard shot is the week in progress).
const path = require('path'), fs = require('fs');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const ROOT = path.join(__dirname, '..', '..');
const OUT = process.argv[2] || path.join(ROOT, 'tools', 'guide', 'shots');
const ONLY = process.argv.slice(3);
const URL = 'file://' + path.join(ROOT, 'index.html') + '#/';

// [name, route, team, {card: 'heading text' | selector, phone, h, before(page)}]
const SHOTS = [
  ['dashboard', 'home', 'SPG', { h: 1000 }],
  ['lineupcheck', 'team/ROO', 'ROO', { card: 'Fantrax lineup check' }],
  ['teamhub', 'team/ROO', 'ROO', { h: 900, scrollTo: 'Category profile' }],
  ['standings', 'standings', 'M.M', { h: 900 }],
  ['matchup', 'matchup?w=1&a=SPG&b=PuckLuck&set=1', 'SPG', { h: 1000 }],
  ['lineupwatch', 'preview', 'CGN', { card: 'Lineup watch', wait: 2500, lockWeek: true }],
  ['alerts', 'alerts?team=btsay45', 'btsay45', { h: 900 }],
  ['players', 'players', 'Wags8210', { h: 900 }],
  ['player', 'player/*05w9c*', 'SPG', { h: 1000 }],
  ['decision', 'player/*06xmq*', 'TommyG10', { card: 'Next contract decision', lookup: 'Matthew Schaefer' }],
  ['fa', 'fa', 'mertin', { h: 900 }],
  ['trade', 'trade?t=M.M,ROO&a=p:*04lc0*>M.M', 'M.M', { h: 1050 }],
  ['tradectx', 'trade?t=SPG,CGN', 'SPG', { card: 'Team context', tradeLookup: ['Charlie McAvoy', 'SPG'] }],
  ['strategy', 'team/CGN', 'CGN', { card: 'Trade strategy', wait: 3500 }],
  ['values', 'values', 'nebsnave', { h: 900 }],
  ['personas', 'history', 'BHHC', { card: 'GM trade personas' }],
  ['picks', 'picks', 'PuckLuck', { h: 850 }],
  ['cap', 'cap', 'TommyG10', { h: 900 }],
  ['penalties', 'cap', 'TommyG10', { card: 'Cap hit penalties' }],
  ['offseason', 'offseason?team=M.M', 'M.M', { h: 1000 }],
  ['auction', 'auction?team=BULLIES', 'BULLIES', { h: 1050 }],
  ['prospects', 'prospects', 'CGN', { h: 900 }],
  ['board2027', 'draft', 'CGN', { h: 900 }],
  ['mock', 'mock?team=nbracken', 'nbracken', { h: 860, clickFirst: '[data-draft]' }],
  ['awards', 'awards?team=CGN', 'CGN', { h: 1000 }],
  ['wrapped', 'awards?team=mcianfra', 'mcianfra', { card: 'Team Wrapped' }],
  ['windows', 'windows', 'SPG', { h: 900 }],
  ['live', 'live', 'M.M', { card: '.card', wait: 5000 }],
  ['cats', 'cats', 'M.M', { card: 'League by category' }],
  ['partners', 'cats', 'SPG', { h: 760, scrollTo: 'Trade partners' }],
  ['radar', 'radar', 'ROO', { h: 740 }],
  ['radarrank', 'radar?tab=rank', 'CGN', { h: 700 }],
  ['radarreport', 'radar?p=n8484170', 'TommyG10', { h: 960 }],
  ['radarteam', 'team/ROO', 'ROO', { card: 'Prospect Radar: this week' }],
  // added 2026-11-20
  ['flow', 'live?w=1', 'mcianfra', { clickFirst: '[data-flowbtn]', sel: 'div[id^="fp"]:not([hidden]) svg.flow', wait: 3000 }],
  ['pickup', 'pickup', 'PuckLuck', { card: 'Best adds this week' }],
  ['scout', 'scout', 'SPG', { card: 'Category battle' }],
  ['form', 'form', 'ROO', { card: 'Hottest' }],
  ['lines', 'lines', 'CGN', { card: 'Free agents moving up', wait: 3500 }],
  ['movers', 'movers', 'mcianfra', { card: 'Team value through the season', wait: 3500 }],
  ['power', 'power', 'M.M', { h: 700 }],
  ['weekly', 'weekly', 'SPG', { card: 'The story', wait: 5000 }],
  ['mvp', 'records', 'TommyG10', { card: 'MVP race', wait: 5000 }],
  ['moves', 'moves', 'Wags8210', { card: 'Best pickups of the season', wait: 5000 }],
  ['tape', 'tape?a=SPG&b=CGN', 'SPG', { card: 'The tale', w: 1040 }],
  // added 2026-11-21
  ['mypage', 'mypage', 'SPG', { h: 1100, wait: 6000, layout: [['reportcard', 1], ['cap', 1], ['value', 2], ['movers', 1], ['picks', 1], ['mnr', 1], ['partners', 1], ['oddschart', 2]] }],
  ['feed', 'feed', 'ROO', { h: 1000, wait: 4000, w: 900 }],
  ['grades', 'grades', 'CGN', { h: 900, wait: 6000 }],
  ['trophies', 'trophies', 'M.M', { h: 820, wait: 5000, w: 1000 }],
  ['elo', 'elo', 'SPG', { h: 860, w: 1360 }],
  ['rankings', 'rankings', 'TommyG10', { h: 760, wait: 6000 }],
  ['scenarios', 'scenarios', 'PuckLuck', { h: 980, wait: 6000, w: 1000 }],
  ['path', 'path', 'mertin', { h: 1000, wait: 2500, w: 1000, clickFirst: '#pt-go', after: 45000 }],
  ['outlook', 'outlook', 'SPG', { h: 820, wait: 5000 }],
  ['scorecard', 'scorecard', 'M.M', { card: 'Calibration', wait: 5000, w: 1000 }],
  ['fixtures', 'fixtures', 'ROO', { h: 760, wait: 5000 }],
  ['calendar', 'calendar', 'CGN', { h: 860, w: 1100 }],
  ['stacks', 'stacks', 'BHHC', { h: 860, w: 1100 }],
  ['dvr', 'home', 'TommyG10', { sel: '.dvr', w: 1100, pick: "(() => { const E = DP.E; return E.P.filter((p) => p.gm && p.ct === 'MNR' && !p.G).sort((a, b) => b.DV - a.DV)[0].id; })()" }],
  ['devcurve', 'home', 'nebsnave', { card: 'Development curve', w: 900, pick: "(() => { const E = DP.E; const c = E.P.filter((p) => p.gm && !p.G && p.age && p.age < 24 && DP.devCurve(p) && DP.devCurve(p).trend && DP.devCurve(p).trend.label === 'ahead' && DP.devCurve(p).rows.length >= 3).sort((a, b) => b.DV - a.DV); return (c[0] || {}).id; })()" }],
  ['breakout', 'breakout', 'Wags8210', { h: 860, wait: 4000 }],
  ['rater', 'rater', 'ROO', { h: 860, wait: 3000 }],
  ['usage', 'usage', 'SPG', { h: 760, wait: 3000 }],
  ['aging', 'aging', 'TommyG10', { h: 860, wait: 3000 }],
  ['draftrace', 'draftrace', 'CGN', { sel: '.dr-t', wait: 5000, w: 1200 }],
  ['winc', 'draftrace', 'CGN', { card: 'What a win costs', wait: 6000, w: 1200 }],
  ['tickets', 'draftrace', 'CGN', { card: 'Who holds the tickets', wait: 5000, w: 1200 }],
  ['market', 'adp', 'ROO', { sel: '.grid.g2', wait: 3000, w: 1200 }],
  ['puntswap', 'punt?p=Hit,PIM', 'TommyG10', { card: 'Swap ideas', wait: 4000, w: 860 }],
  ['underused', 'usage', 'SPG', { card: 'Underused scorers', wait: 3000, w: 900 }],
  ['comps', 'home', 'ROO', { card: 'seasons like his', wait: 3500, w: 1000, pick: "(() => DP.E.P.find((p) => p.n === 'Lane Hutson').id)()" }],
  ['agingG', 'aging?pos=G', 'ROO', { sel: '.lz .grid.g2', wait: 3500, w: 1200 }],
  // added 2026-12-12
  ['gamelog', 'home', 'SPG', { card: 'Game log', wait: 5000, w: 1100, lookup: 'Macklin Celebrini' }],
  ['splits', 'home', 'SPG', { card: 'Game log', wait: 5000, w: 1100, lookup: 'Macklin Celebrini', clickFirst: '[data-glmode="splits"]' }],
  ['pointstreaks', 'form', 'ROO', { card: 'Point streaks', wait: 4500, w: 1200 }],
  ['streakcarry', 'form', 'ROO', { card: 'Do streaks carry on?', wait: 4500, w: 1500 }],
  ['nhlteams', 'nhlteams', 'SPG', { h: 900, wait: 3500 }],
  ['nhlmoves', 'lines', 'CGN', { card: 'NHL roster moves', wait: 4000, w: 1000 }],
  ['injproj', 'home', 'M.M', { para: 'Availability', wait: 4000, w: 1100, pick: "(() => { const E = DP.E; const c = E.P.filter((p) => p.gm && !p.G && p.inj && (p.mis || 0) >= 8).sort((a, b) => b.DV - a.DV); return (c[0] || {}).id; })()" }],
  ['finderpunt', 'finder', 'CGN', { h: 1020, wait: 6000, routeFn: "(() => 'finder?punt=Hit,PIM&p=' + encodeURIComponent(DP.E.P.find((p) => p.n === 'Charlie McAvoy').id))()" }],
  ['pcomps', 'home', 'CGN', { card: 'past prospects like him', wait: 5000, w: 1100, pick: "(() => { const E = DP.E; const c = E.P.filter((p) => p.gm && p.ct === 'MNR' && !p.G && !(p.cgp > 0)).sort((a, b) => b.DV - a.DV); return (c[0] || {}).id; })()" }],
  ['qc', 'data', 'SPG', { card: 'Source check', wait: 4500, w: 1000 }],
  ['phone_home', 'home', 'BHHC', { phone: true }],
  ['phone_team', 'team/mertin', 'mertin', { phone: true, scrollTo: 'Fantrax lineup check' }],
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {});
  for (const [name, route, team, o] of SHOTS) {
    if (ONLY.length && !ONLY.includes(name)) continue;
    const ctx = await browser.newContext(o.phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true } : { viewport: { width: o.w || 1360, height: o.h || 900 }, deviceScaleFactor: 2 });
    await ctx.route('https://www.fantrax.com/**', (r) => {
      try { r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: require('child_process').execFileSync('curl', ['-sS', '--max-time', '20', r.request().url()]) }); } catch (e) { r.abort(); }
    });
    await ctx.route('https://assets.nhle.com/**', async (r) => { // headshots via curl too
      try { r.fulfill({ status: 200, contentType: 'image/png', body: require('child_process').execFileSync('curl', ['-sS', '--max-time', '20', r.request().url()]) }); } catch (e) { r.abort(); }
    });
    await ctx.addInitScript((t) => { try { localStorage.setItem('dp_team', JSON.stringify(t)); localStorage.setItem('dp_newsTop', JSON.stringify('*')); } catch (e) {} }, team); // no "new on the site" card in the shots
    const page = await ctx.newPage();
    let r = route;
    if (o.tradeLookup) { // a contender buying a veteran from a rebuilding team for its 2027 1st + a prospect
      await page.goto(URL + 'home'); await page.waitForTimeout(800);
      r = await page.evaluate(([n, buyer]) => {
        const E = DP.E, p = E.P.find((x) => x.n === n), pr = E.rosters[buyer].filter((x) => x.ct === 'MNR').sort((a, b) => b.DV - a.DV)[3];
        const pk = E.picksOf(buyer).find((x) => x.year === 2027 && x.round === 1);
        return 'trade?t=' + buyer + ',' + p.gm + '&a=' + encodeURIComponent('p:' + p.id + '>' + buyer + '|p:' + pr.id + '>' + p.gm + (pk ? '|k:' + E.pickKey(pk) + '>' + p.gm : ''));
      }, o.tradeLookup);
    }
    if (o.lockWeek) { // the week lineups are being set for (the lineup watch only shows there)
      await page.goto(URL + 'home'); await page.waitForTimeout(800);
      const lw = await page.evaluate(() => DP.E.lockWeek());
      if (lw !== null) r = route + '?w=' + (lw + 1);
    }
    if (o.pick) { // a player id picked from the live data (a JS expression run on the page)
      await page.goto(URL + 'home'); await page.waitForTimeout(1500);
      const id = await page.evaluate(o.pick);
      if (id) r = 'player/' + encodeURIComponent(id); else console.log('  ! no player picked', name);
    }
    if (o.routeFn) { // a route built from the live data (a JS expression run on the page)
      await page.goto(URL + 'home'); await page.waitForTimeout(1500);
      r = await page.evaluate(o.routeFn);
    }
    if (o.layout) await ctx.addInitScript((w) => { try { localStorage.setItem('dp_mypage', JSON.stringify({ v: 1, w: w.map((x) => ({ k: x[0], s: x[1], o: {} })) })); } catch (e) {} }, o.layout);
    if (o.lookup) { // resolve a player id by name
      await page.goto(URL + 'home'); await page.waitForTimeout(800);
      const id = await page.evaluate((n) => (DP.E.P.find((p) => p.n === n) || {}).id, o.lookup);
      r = 'player/' + encodeURIComponent(id);
    }
    await page.goto(URL + r);
    await page.waitForTimeout(o.wait || 2600);
    await page.evaluate(() => { const bg = document.querySelector('#picker-bg'); if (bg) bg.classList.remove('open'); });
    if (o.clickFirst) { const b = await page.$(o.clickFirst); if (b) { await b.click(); await page.waitForTimeout(o.after || 800); } }
    if (o.scrollTo) { await page.evaluate((t) => { const h = [...document.querySelectorAll('h2')].find((x) => x.textContent.includes(t)); if (h) h.scrollIntoView({ block: 'start' }); window.scrollBy(0, -70); }, o.scrollTo); await page.waitForTimeout(400); }
    const file = path.join(OUT, name + '.jpg');
    if (o.para) { // one paragraph, found by its text
      await page.waitForTimeout(800);
      const el = await page.evaluateHandle((t) => [...document.querySelectorAll('p')].find((x) => x.textContent.includes(t)) || null, o.para);
      const e = el && el.asElement ? el.asElement() : null;
      if (e) { await e.evaluate((x) => { x.style.padding = '10px 14px'; x.style.background = getComputedStyle(document.body).backgroundColor; }); await e.screenshot({ path: file, type: 'jpeg', quality: 86 }); } else console.log('  ! paragraph not found', name);
    } else if (o.sel) {
      await page.waitForTimeout(1500);
      const e = await page.$(o.sel);
      if (e) await e.screenshot({ path: file, type: 'jpeg', quality: 86 }); else console.log('  ! element not found', name);
    } else if (o.card) {
      const el = o.card.startsWith('.') ? await page.$('#live-games ' + o.card) : await page.evaluateHandle((t) => { const h = [...document.querySelectorAll('h2,h3')].find((x) => x.textContent.includes(t)); return h ? h.closest('.card') : null; }, o.card);
      const e = el && el.asElement ? el.asElement() : el;
      if (e) await e.screenshot({ path: file, type: 'jpeg', quality: 86 }); else console.log('  ! card not found', name);
    } else {
      await page.screenshot({ path: file, type: 'jpeg', quality: 86 });
    }
    console.log('shot', name);
    await ctx.close();
  }
  await browser.close();
})();
