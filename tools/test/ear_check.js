// The site's main errands by ear alone: only what a screen reader says is looked at (names, roles, states, live messages) and
// where the keyboard is, never the picture:
//   node tools/test/ear_check.js        under a minute; exit 1 when something isn't said, or the keyboard is lost on the way
// It holds what went missing when the errands were done that way (December 2026): a trade that changed without a word, a player's
// card that gave the keyboard back at the top of the page, "Nominate" ten times without a name, a leader told by color only.
'use strict';
if (process.env.DP_BROWSER && !/^(chromium|http)$/.test(process.env.DP_BROWSER)) { console.log('✓ runs in Chromium only (names are read the way Chromium tells them)'); process.exit(0); }
const K = require('./page_kit.js'), t0 = Date.now(); let n = 0, bad = 0;
const ok = (c, m, more) => { n++; if (!c) { bad++; console.log('✗ ' + m + (more === undefined ? '' : ' (' + JSON.stringify(more).slice(0, 260) + ')')); } };

// every change of a live region, in words: what is said without being asked for
const EAR = () => { if (window.__ear) return; window.__ear = []; const go = () => new MutationObserver((ms) => { const S = new Set(); ms.forEach((m) => { const e = m.target.nodeType === 1 ? m.target : m.target.parentElement, r = e && e.closest('[aria-live]:not([aria-live=off]), [role=status], [role=alert], [role=log]'); if (r) S.add(r); }); S.forEach((r) => { const t = r.textContent.replace(/\s+/g, ' ').trim(); if (t) __ear.push(t); }); }).observe(document.body, { childList: true, subtree: true, characterData: true }); if (document.body) go(); else document.addEventListener('DOMContentLoaded', go); };
async function site(browser, o) {
  const S = await K.open(Object.assign({ browser, team: 'ROO' }, o)), P = S.page; await S.ctx.addInitScript(EAR); await P.evaluate(EAR);
  const key = (k) => P.keyboard.press(k);
  // the first live message that fits, for at most ms
  const heard = async (re, ms) => { const t1 = Date.now(); for (;;) { const L = await P.evaluate(() => window.__ear), hit = L.find((x) => re.test(x)); if (hit) return hit; if (Date.now() - t1 > (ms || 2500)) return null; await P.waitForTimeout(60); } };
  return Object.assign(S, { P, key, heard, quiet: () => P.evaluate(() => { window.__ear.length = 0; }), all: () => P.evaluate(() => window.__ear),
    at: () => P.evaluate(() => { const a = document.activeElement; return !a || a === document.body ? 'nowhere' : (a.getAttribute('aria-label') || a.textContent).replace(/\s+/g, ' ').trim().slice(0, 80); }),
    // buttons and links that a screen reader can't tell apart: the same name more than once
    twins: (sel) => P.evaluate((q) => { const N = {}; document.querySelectorAll(q).forEach((b) => { if (b.getClientRects().length) { const x = (b.getAttribute('aria-label') || b.textContent).trim(); N[x] = (N[x] || 0) + 1; } }); return Object.keys(N).filter((x) => N[x] > 1); }, sel) });
}

(async () => {
  const browser = await K.chromium.launch(), S = await site(browser, { first: 'home' }), { P, key, heard, quiet, at, twins } = S;
  // ---- the colors, from the button at the top
  await P.focus('#themebtn'); await quiet(); await key('Enter'); ok(await heard(/^Light colors$/), 'the colors: the button says which ones it is now', await S.all()); await key('Enter'); ok(await heard(/^Dark colors$/), 'the colors: and back');
  await K.go(P, 'settings'); ok(await P.evaluate(() => [...document.querySelectorAll('#main h2')].filter((h) => h.querySelector('button') && !h.getAttribute('aria-label')).length) === 0, 'Settings: a heading is read without the button in it'); ok(!(await twins('#main [data-reset]')).length, 'Settings: every "Back to normal" says of what', await twins('#main [data-reset]'));

  // ---- a table: whose number it is, what is left after a search
  await K.go(P, 'fa'); ok(await P.evaluate(() => [...document.querySelectorAll('#main tbody tr')].slice(0, 9).every((r) => { const h = r.querySelector('[role=rowheader]'); return h && h.querySelector('a[data-pid]'); })), 'a table: each row is named by its player');
  await quiet(); await P.focus('#main [data-r=q]'); await P.keyboard.type('zuc', { delay: 30 }); ok(await heard(/^\d+ rows?$/), 'a table: the search says how many rows are left', await S.all()); ok((await S.all()).filter((x) => /row/.test(x)).length === 1, 'a table: once, not at every letter', await S.all());
  await K.go(P, 'standings'); await P.waitForTimeout(700); ok(await P.evaluate(() => [...document.querySelectorAll('#main tbody')].filter((t) => t.rows.length > 5).every((t) => t.querySelector('[role=rowheader], th'))), 'a table a page writes itself has them too');

  // ---- the search box: what it found, his card, and back to where I was
  await K.go(P, 'players'); await P.locator('#main tbody a[data-pid]').nth(3).focus(); const was = await at(); await quiet(); await key('/'); await P.keyboard.type('hedman', { delay: 30 });
  ok(await heard(/^\d+ results?.*Victor Hedman/), 'search: it says how many it found and who Enter opens', await S.all()); await key('Enter'); await P.waitForTimeout(150); await K.settle(P); await key('Escape'); await P.waitForTimeout(200);
  ok(await at() === was, 'search: the card closed, the keyboard is back on the name it came from', [was, await at()]); await quiet(); await key('/'); await P.keyboard.type('zzqx', { delay: 30 }); ok(await heard(/^Nothing found/), 'search: nothing found is said'); await key('Escape'); ok(await at() === was, 'search: Escape goes back too', await at());

  // ---- a 2-for-1 with a pick and cap space
  await K.go(P, 'trade?t=ROO,SPG');
  const add = async (t, k) => { await quiet(); return P.evaluate(([t, k]) => { const s = document.querySelector('[data-add="' + t + '"]'), o = [...s.options].filter((x) => x.value.startsWith(k)); s.focus(); s.value = o[Math.min(3, o.length - 1)].value; s.dispatchEvent(new Event('change', { bubbles: true })); }, [t, k]); };
  await add('ROO', 'p:'); ok(await heard(/ added$/), 'trade: a player put in is said', await S.all()); await add('ROO', 'k:'); ok(await heard(/pick added$/), 'trade: a pick too', await S.all()); await add('ROO', 'c:'); ok(await heard(/^\$[\d.]+M of cap space added$/), 'trade: and cap space', await S.all());
  await add('SPG', 'p:'); const v = await heard(/added\. Trade value: (Fair|Leans|Lopsided toward) ?.*\. (Everybody fits the cap|Over the cap: )/); ok(v, 'trade: with both sides in, the verdict and the cap are said', await S.all());
  ok(!(await twins('#tr-cols [data-rm]')).length && await P.evaluate(() => [...document.querySelectorAll('#tr-cols [data-rm]')].every((b) => /^Remove \S/.test(b.getAttribute('aria-label')))), 'trade: each ✕ says whom or what it takes out');
  await P.focus('#tr-odds'); await quiet(); await key('Enter'); ok(await heard(/^Playoff odds: .+%.*Title odds: .+%/, 15000), 'trade: the odds before and after are said, not only shown', await S.all()); ok(await at() !== 'nowhere', 'trade: the keyboard is still somewhere');

  // ---- who leads the week, and in which categories
  await K.go(P, 'live'); const lv = await P.evaluate(() => { const t = document.querySelector('.mine-card .lv-cats') || document.querySelector('.lv-cats'); if (!t) return null; const c = (r, i) => r.cells[i].textContent; return { head: [...t.tHead.rows[0].cells].map((x) => x.textContent).join(' | '), green: [...t.tBodies[0].rows].reduce((s, r) => s + r.querySelectorAll('td.good').length, 0), said: [...t.tBodies[0].rows].filter((r) => /ahead/.test(c(r, 1) + c(r, r.cells.length - 1))).length }; });
  ok(!lv || (lv.green === lv.said && /[a-z]{4}/i.test(lv.head.replace(/now|proj|wins|cat/gi, ''))), 'scoreboard: who is ahead in a category is said, and the columns have the teams\' names', lv);
  if (await P.$('#lv-refresh')) { await P.focus('#lv-refresh'); await quiet(); await key('Enter'); ok(await heard(/up to date|can't be reached|are new/, 6000), 'scoreboard: Refresh says what came of it', await S.all()); ok(/Refresh/.test(await at()), 'scoreboard: and keeps the keyboard', await at()); }
  if (await P.$('[data-lines]')) { await P.focus('[data-lines]'); await key('Enter'); ok(await P.evaluate(() => document.activeElement.getAttribute('aria-expanded')) === 'true', 'scoreboard: "Player lines" says it is open'); }

  // ---- the projected week: each category as a sentence; a starter taken out, and what that does
  await K.go(P, 'matchup'); const pb = await P.evaluate(() => [...document.querySelectorAll('.probrow')].map((r) => r.getAttribute('aria-label') || '')); ok(!pb.length || pb.every((x) => /^\S+: .+%, .+%, tie .+ Projected /.test(x)), 'matchup: a category\'s bar is a sentence', pb[0]);
  if (await P.$('.lineup [data-out]')) { await P.locator('.lineup [data-out]').first().focus(); await quiet(); await key('Enter'); ok(await heard(/ is out\. .+ to win/), 'matchup: a starter taken out is said, with the new odds', await S.all()); }
  await S.ctx.close();

  // ---- a phone: the closed menu isn't there, the open one has the keyboard
  { const F = await site(browser, { phone: true, first: 'home' }), Q = F.P;
    ok(await Q.evaluate(() => { const a = document.querySelector('#nav a'); a.focus(); return document.activeElement !== a; }), 'phone: the closed menu can\'t be walked into');
    await Q.focus('#tabbar [data-act=menu]'); await F.key('Enter'); await Q.waitForTimeout(300); ok(await Q.evaluate(() => document.activeElement.id === 'nav' && document.querySelector('#tabbar [data-act=menu]').getAttribute('aria-expanded') === 'true'), 'phone: "More" goes into the menu and says it is open', await F.at());
    await F.key('Tab'); ok(await Q.evaluate(() => !!document.activeElement.closest('#nav a, #nav button')), 'phone: the next thing is in the menu'); await F.key('Escape'); await Q.waitForTimeout(300); ok(/^More$/.test(await F.at()), 'phone: Escape closes it and gives the button back', await F.at());
    F.errs.forEach((e) => ok(false, e)); await F.ctx.close(); }

  // ---- the practice auction: whose button it is, "outbid", and no clock read out second by second
  { const A = await site(browser, { first: 'auction-setup?practice=1' }), R = A.P; await R.waitForSelector('#aur-pf button'); await R.locator('#aur-pf button').last().focus(); await A.key('Enter');
    await R.waitForFunction(() => DP.AU && DP.AU.v && DP.AU.live === 'practice' && document.querySelector('[data-nom]'), null, { timeout: 15000 }); await R.waitForTimeout(300); ok(/^Auction room/.test(await A.at()), 'practice auction: started, the keyboard is at the room\'s heading', await A.at());
    ok(!(await A.twins('#main [data-nom], #main [data-pre], #main [data-q], #main .aur-lot button')).length, 'practice auction: no two buttons with one name', await A.twins('#main [data-nom], #main [data-pre], #main [data-q], #main .aur-lot button'));
    await R.locator('[data-nom]').first().focus(); const who = (await A.at()).replace('Nominate ', ''); await A.key('Enter'); await R.waitForTimeout(200); await A.quiet(); await R.keyboard.press('Enter'); ok(await A.heard(/ is up at /), 'practice auction: he is up, said', await A.all());
    ok(await R.evaluate((w) => [...document.querySelectorAll('.aur-lot [role=heading]')].some((h) => h.textContent.trim() === w), who), 'practice auction: his name is a heading among the players up', who);
    const t1 = Date.now(), o = await A.heard(new RegExp('^Outbid on ' + who.replace(/[^\w ]/g, '.')), 25000); ok(o, 'practice auction: "Outbid" is said', await A.all()); const L = await A.all(), secs = (Date.now() - t1) / 1000;
    ok(!L.some((x) => /\d+m \d+s|^\d+s$/.test(x)) && L.filter((x) => / left on /.test(x)).length <= 4 && L.length <= 6 + secs, 'practice auction: no clock is read out second by second', [secs, L]);
    ok(await R.evaluate(() => ![...document.querySelectorAll('.aur-clk')].some((c) => c.closest('[aria-live], [role=status], [role=log], [role=alert], [role=timer]'))), 'practice auction: no clock stands in a part that is read out');
    const hint = await R.evaluate(async () => { const f = [...document.querySelectorAll('.aur-lot form[data-form] input')].filter((x) => x.getClientRects().length)[0]; if (!f) return null; f.focus(); f.value = '2'; f.dispatchEvent(new Event('input', { bubbles: true })); const h = () => { const x = document.querySelector('.aur-lot form[data-form] input').closest('.aur-lot').querySelector('.aur-hint'); return [x.getAttribute('aria-live'), !!x.textContent]; }, was = h(); DP.AU.lotSig = null; DP.AU.redraw(); await new Promise((r) => setTimeout(r, 60)); const again = h(); document.querySelectorAll('.aur-lot input').forEach((x) => { x.value = ''; }); return [was, again].join(); });
    ok(!hint || hint === 'polite,true,off,true', 'practice auction: what a typed bid would mean is said once, not again with every bid that redraws the card', hint);
    if (o) { await R.locator('.aur-lot.out [data-quick]').first().focus(); ok(/^Bid \$[\d.]+M on /.test(await A.at()), 'practice auction: the next bid says how much, and on whom', await A.at()); await A.quiet(); await A.key('Enter'); ok(await A.heard(/you lead|bid|leads/i, 4000), 'practice auction: the new bid is said', await A.all()); ok(await A.at() !== 'nowhere', 'practice auction: the keyboard is still somewhere'); }
    A.errs.forEach((e) => ok(false, e)); await A.ctx.close(); }
  S.errs.forEach((e) => ok(false, e)); await browser.close();
  console.log((bad ? '✗ ' : '✓ ') + n + ' things a screen reader has to say, ' + bad + ' missing (' + Math.round((Date.now() - t0) / 1000) + ' s)'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('✗ the check stopped: ' + e.message.split('\n')[0]); process.exit(1); });
