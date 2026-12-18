// Headless browser smoke test: node tools/test/browser_check.js [routes...]
// Opens every route at desktop and phone width, reports console errors and page errors, saves screenshots.
const path = require('path');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const ROOT = process.env.DP_ROOT || path.join(__dirname, '..', '..'); // DP_ROOT: test a built site (e.g. _site/staging)
const OUT = process.env.SHOTS || path.join(__dirname, 'shots');
const routes = process.argv.slice(2).length ? process.argv.slice(2) : ['home', 'team/ROO', 'players', 'fa', 'compare', 'leaders', 'matchup', 'season', 'trade', 'finder', 'signing', 'cap', 'offseason', 'offseason?tab=league', 'offseason?tab=dec', 'prospects', 'draft', 'schedule', 'injuries', 'rules', 'data', 'history', 'picks', 'values', 'windows', 'preview', 'standings', 'radar', 'radar?tab=rank&scope=un', 'radar?tab=news', 'radar?p=n8484170', 'radar?p=n8486103&w=30', 'cats', 'cats?v=act&show=rec', 'cats?v=proj&cat=7&team=SPG', 'live?w=3', 'alerts', 'alerts?team=M.M', 'live', 'auction', 'auction?team=M.M', 'mock', 'mock?team=M.M', 'awards', 'awards?team=M.M', 'draft?tab=league', 'draft?tab=b2027', 'draft?tab=news', 'draft?tab=nhl26', 'draft?tab=b2028', 'draft?p=brockcripps', 'draft?p=maddoxschultz&y=2028', 'mock?team=none', 'luck', 'shots', 'shots?k=G', 'shots?k=E', 'luck?k=G', 'luck?owner=fa&sig=all', 'weekly', 'weekly?w=1', 'deadline', 'playoffs', 'commish', 'scout', 'scout?w=12', 'wjc', 'wjc?f=all', 'pickup', 'pickup?w=11', 'pickup?cat=7', 'form', 'form?k=G', 'rivals', 'records', 'power', 'power?w=3', 'grades', 'player/*04dwk*', 'scorecard', 'mypage', 'mypage?edit=1', 'path', 'stacks', 'stacks?all=1', 'feed', 'feed?days=all', 'trophies', 'fixtures', 'fixtures?sort=sos', 'rater', 'rater?per=1&pos=G', 'calendar', 'calendar?team=SPG&w=12', 'scenarios', 'elo', 'breakout', 'usage', 'aging', 'draftrace', 'punt', 'adp', 'punt?p=GAA,SV', 'draftrace?t=CGN', 'usage?owner=fa&age=25', 'aging?pos=D', 'breakout?owner=fa', 'rankings', 'outlook', 'moves', 'moves?team=ROO', 'movers', 'movers?w=30', 'movers?w=s', 'lines', 'lines?days=30&all=1', 'tape', 'tape?a=SPG&b=CGN', 'tour', 'radar?tab=watch', 'prospects?tab=rank', 'prospects?tab=pipes', 'schedule?tab=sos', 'schedule?tab=goalie', 'schedule?tab=stream', 'trade?t=M.M,ROO&a=p:*04lc0*>M.M', 'finder?mode=get', 'finder?punt=Hit,PIM', 'finder?mode=get&punt=GAA,SV', 'player/*04lc0*'];
(async () => {
  require('fs').mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {});
  let bad = 0;
  for (const vp of [{ n: 'desk', w: 1360, h: 900 }, { n: 'phone', w: 390, h: 844 }]) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 1 });
    await ctx.addInitScript(() => { try { localStorage.setItem('dp_team', JSON.stringify('ROO')); } catch (e) {} });
    // Live data (score.json, fx.json on raw.githubusercontent.com): headless Chromium here doesn't trust the sandbox
    // proxy's CA, so relay those requests through curl (which does) instead of loosening TLS checks. The page never
    // calls Fantrax itself (the live job reads it with the key and publishes fx.json).
    if (process.env.HTTPS_PROXY) await ctx.route('https://raw.githubusercontent.com/**', route => {
      try {
        const out = require('child_process').execFileSync('curl', ['-sS', '--max-time', '20', '-w', '\n%{http_code}', route.request().url()]).toString();
        const i = out.lastIndexOf('\n');
        route.fulfill({ status: +out.slice(i + 1) || 502, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: out.slice(0, i) });
      } catch (e) { route.abort(); }
    });
    const page = await ctx.newPage();
    const errs = [];
    page.on('console', m => { if (m.type() === 'error' && !/assets\.nhle\.com|Failed to load resource/.test(m.text())) errs.push('console: ' + m.text()); });
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    const url = 'file://' + path.join(ROOT, 'index.html');
    for (const r of routes) {
      errs.length = 0;
      const t0 = Date.now();
      await page.goto(url + '#/' + r);
      await page.waitForTimeout(r === 'home' || r.startsWith('team') || r === 'season' ? 2500 : 900);
      const main = await page.$eval('#main', el => el.innerText.slice(0, 160).replace(/\s+/g, ' '));
      if (r === 'home') console.log('   live sync:', await page.evaluate(() => DP.live && [DP.live.state, DP.live.period, DP.live.changes.length, (DP.live.standings || []).length].join(' ')));
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      // layout sanity: small inline widgets that blow up (e.g. a class-name clash giving a badge a full-page height)
      const blown = await page.evaluate(() => [...document.querySelectorAll('#main .badge, #main .pill, #main .btn, #main .pos')].filter((e) => e.getBoundingClientRect().height > 80).map((e) => e.className + ' "' + e.textContent.trim().slice(0, 30) + '" ' + Math.round(e.getBoundingClientRect().height) + 'px').slice(0, 3));
      blown.forEach((b) => errs.push('layout: oversized ' + b));
      // table cells that stopped being table cells (Dec 2026: the chip rule .pc { display: inline-flex } also matched the
      // Offseason Planner's td.pc, stacking its season columns). Tables marked .stackm stack into cards on phones on purpose.
      const cells = await page.evaluate(() => { const o = {}; document.querySelectorAll('#main td, #main th, #main tr').forEach((e) => { if (e.closest('table.stackm')) return; const d = getComputedStyle(e).display, want = e.tagName === 'TR' ? 'table-row' : 'table-cell'; if (d !== want && d !== 'none') { const k = e.tagName.toLowerCase() + (e.className ? '.' + String(e.className).trim().split(/\s+/).join('.') : '') + ' has display:' + d; o[k] = (o[k] || 0) + 1; } }); return Object.keys(o).map((k) => k + ' (x' + o[k] + ')'); });
      cells.forEach((c) => errs.push('layout: ' + c + ', not a table cell (a class-name clash?)'));
      // internal links that lead nowhere: a page that doesn't exist, or a player or team that isn't in the data
      const dead = await page.evaluate(() => { const o = {}; document.querySelectorAll('a[href^="#/"]').forEach((a) => { const h = a.getAttribute('href').slice(2), seg = h.split('?')[0].split('/'), id = seg[1] && decodeURIComponent(seg[1]);
        if (seg[0] && (!DP.pages[seg[0]] || (seg[0] === 'player' && id && !DP.E.byId[id]) || (seg[0] === 'team' && id && !DP.E.rosters[id]))) o[h] = 1; }); return Object.keys(o).slice(0, 5); });
      dead.forEach((h) => errs.push('link: #/' + h + ' leads nowhere'));
      const file = path.join(OUT, vp.n + '_' + r.replace(/[^a-z0-9]+/gi, '_') + '.png');
      await page.screenshot({ path: file, fullPage: false });
      const flag = errs.length || overflow > 2 ? '✗' : '✓';
      if (flag === '✗') bad++;
      console.log(flag, vp.n, r.padEnd(16), (Date.now() - t0) + 'ms', overflow > 2 ? 'H-OVERFLOW ' + overflow + 'px' : '', '|', main.slice(0, 90));
      errs.forEach(e => console.log('    ', e.slice(0, 300)));
    }
    await ctx.close();
  }
  await browser.close();
  process.exit(bad ? 1 : 0);
})();
