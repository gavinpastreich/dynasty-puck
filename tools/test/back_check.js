// Back to where you were: on each page a manager sets things (filters, a sort, "show more", a search, open cards, "More", a
// place far down), opens a player's full page from there and comes back. Is it all as it was left?
//   node tools/test/back_check.js                 the pages used most, phone and laptop; exit 1 on a difference
//   node tools/test/back_check.js all [phone]     every page (about three minutes)
//   node tools/test/back_check.js fa,prospects    these pages
//   DP_ROOT=path                                  another copy of the site
const K = require('./page_kit.js');
const MOST = ['home', 'mypage', 'players', 'fa', 'prospects', 'radar?tab=rank', 'pickup', 'values', 'injuries', 'team/ROO?view=roster', 'movers', 'breakout', 'form', 'finder', 'cap?view=calls', 'draft'];
const arg = process.argv[2], only = arg && !/^(all|phone|laptop)$/.test(arg) ? arg.split(',') : null, t0 = Date.now(), size = process.argv.slice(2).filter((a) => /^(phone|laptop)$/.test(a))[0];

// two long states: from a little before the place where they part
const differ = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; const f = (t) => (i > 30 ? '…' : '') + t.slice(Math.max(0, i - 30), i + 80); return f(a) + ' -> ' + f(b); };
// the state of what a manager can set on a page, as text
const STATE = () => {
  const m0 = document.getElementById('main'), vis = (e) => e.getClientRects().length > 0, out = {}, near = (e) => { const c = e.closest('.card, details'), h = c && c.querySelector('h2, h3, summary'); return h ? h.textContent.trim().slice(0, 30) : ''; };
  // (a view made ready out of sight and not opened yet isn't something that was left in a state)
  const m = { querySelectorAll: (q) => [...m0.querySelectorAll(q)].filter((e) => !e.closest('[data-ahead]')) };
  // (a headshot that can't be loaded turns into the player's initials, whenever the browser gets to it: not something that was set)
  const said = (e) => { const c = e.cloneNode(true); c.querySelectorAll('.av, .noimg').forEach((x) => x.remove()); return c.textContent.trim(); };
  const put = (k, v) => { let n = 1, q = k; while (q in out) q = k + ' #' + ++n; out[q] = v; };
  m.querySelectorAll('select, input[type=search], input[type=text], input[type=number], input[type=range], input:not([type])').forEach((e) => put('control ' + (e.id || e.dataset.r || e.getAttribute('aria-label') || ''), e.value));
  m.querySelectorAll('input[type=checkbox], input[type=radio]').forEach((e) => put('box ' + (e.id || e.name || ''), e.checked));
  m.querySelectorAll('details').forEach((e) => put('card "' + e.querySelector('summary').textContent.trim().slice(0, 40) + '"', e.open));
  m.querySelectorAll('[aria-expanded]').forEach((e) => put('open ' + (e.getAttribute('aria-label') || said(e)).slice(0, 40), e.getAttribute('aria-expanded')));
  m.querySelectorAll('.seg button, [role=tab], [aria-pressed]').forEach((e) => put('choice ' + said(e).slice(0, 30) + ' [' + near(e) + ']', e.classList.contains('on') || e.getAttribute('aria-selected') === 'true' || e.getAttribute('aria-pressed') === 'true'));
  m.querySelectorAll('.tbl-wrap').forEach((w) => { const t = w.querySelector('table'); if (t && t.tBodies[0] && vis(w)) put('table [' + near(w) + ']', t.tBodies[0].rows.length + ' rows, ' + (t.tHead ? t.tHead.textContent.replace(/\s+/g, ' ').slice(0, 200) : '') + ' ' + [...t.tBodies[0].rows].slice(0, 2).map((r) => said(r.cells[0]).slice(0, 30)).join(' / ') + ', across ' + Math.round(w.scrollLeft)); });
  put('hidden rows shown', m.querySelectorAll('.xall').length);
  put('place', PLACE()); put('address', location.hash);
  return out;
};
// how far off is still the same place: Firefox lays a long table out a second time once it is all there, which moves a row by up to half
// its height (18 px on the free agents, Dec 23); a row is 30 px or more, so the wrong player still fails
const NEAR = !process.env.DP_BROWSER || /^(chromium|http)$/.test(process.env.DP_BROWSER) ? 3 : 20;
// the place as the person sees it: how far down the screen the player's name stands that was left from (no name: the page's own position).
// (Not the page's position alone: Firefox lays a table out again when it comes back, a line higher or lower above the screen, and holds what is on it still)
const PLACE = () => { const L = window.__pid ? [...document.querySelectorAll('#main a[data-pid]')].filter((x) => x.dataset.pid === window.__pid && x.getClientRects().length).map((x) => x.getBoundingClientRect().top) : []; return Math.round(L.length ? L.sort((a, b) => Math.abs(a - 420) - Math.abs(b - 420))[0] : -window.scrollY); };
// change what can be changed without leaving the page's address
const SET = async () => {
  const m = () => document.getElementById('main'), h0 = location.hash, wait = (ms) => new Promise((f) => setTimeout(f, ms)), vis = (e) => e.getClientRects().length > 0, fire = (e, t) => e.dispatchEvent(new Event(t, { bubbles: true })), did = [];
  const tabs = [...m().querySelectorAll('.seg button:not(.on)')].filter((b) => vis(b) && !b.closest('.tbl-tools') && !/share|copy/i.test(b.textContent)).slice(0, 1);
  for (const b of tabs) { const was = location.hash; b.click(); await wait(250); if (location.hash !== was) { did.push('(address) ' + b.textContent.trim()); } else did.push(b.textContent.trim()); }
  const hs = location.hash;
  const own = [...m().querySelectorAll('select')].filter((s) => vis(s) && s.options.length > 1 && !s.closest('.tbl-tools'));
  if (own[0] && hs === h0) { const s = own[own.length - 1]; s.selectedIndex = (s.selectedIndex + 1) % s.options.length; fire(s, 'change'); did.push('select ' + (s.id || '')); await wait(400); }
  for (const t of [...m().querySelectorAll('.tbl-tools')].filter(vis).slice(0, 2)) {
    const box = t.parentNode, f = t.querySelector('select'), th = () => [...box.querySelectorAll('th.sortable')].filter(vis);
    if (f && f.options.length > 1) { f.selectedIndex = 1; fire(f, 'change'); did.push('filter'); }
    if (th().length > 3) { th()[2].click(); did.push('sort'); }
    const more = box.querySelector('[data-more=page]'); if (more) { more.click(); did.push('show more'); }
    const w = box.querySelector('.tbl-wrap'); if (w && w.scrollWidth > w.clientWidth + 60) { w.scrollLeft = 50; did.push('sideways'); }
  }
  [...m().querySelectorAll('details:not([open]) > summary')].filter(vis).slice(0, 2).forEach((s) => { s.click(); did.push('open ' + s.textContent.trim().slice(0, 20)); });
  [...m().querySelectorAll('.fold-b[aria-expanded=false], .hm[aria-expanded=false], [data-xrows]')].filter(vis).slice(0, 3).forEach((s) => { s.click(); did.push('more'); });
  return did;
};
(async () => {
  const bad = []; let n = 0, did = 0;
  for (const phone of size ? [size === 'phone'] : [true, false]) {
    const S = await K.open({ team: 'ROO', phone, size: { width: 1280, height: 860 } }), P = S.page;
    await S.ctx.addInitScript('window.PLACE = ' + PLACE); await P.evaluate('window.PLACE = ' + PLACE);
    // on a slow phone "Full page" is tapped before the panel's own file is there (his value's history): the list is still the one to come back to
    let slow = true; await S.ctx.route(/\/data\/[^?]+\.js/, async (r) => { if (slow) await new Promise((f) => setTimeout(f, 700)); r.continue().catch(() => {}); });
    await K.go(P, 'players'); await P.waitForTimeout(1200);
    const early = await P.evaluate(async () => { const m = document.getElementById('main'), wait = (ms) => new Promise((f) => setTimeout(f, ms)), files = () => [...document.querySelectorAll('head script[src*="data/"]')].filter((x) => !x._done).length, n0 = files(); m.querySelector('td a[data-pid]').click(); await wait(80); const n = files(); document.querySelector('#modal-bg.qv.open .qv-b a.primary').click(); await wait(150); return [n0, n, DP.keptPages().indexOf(m) >= 0]; });
    slow = false; await K.settle(P, 8000);
    if (early[0] || !early[1]) bad.push('players: the check itself: no file of the panel was on its way (' + early + ')'); else if (!early[2]) bad.push((phone ? 'phone' : 'laptop') + ' players: left while the panel was still loading, and not kept for the way back');
    // a choice remembered for the next time (the team you trade with, whose prospects) isn't one the page left behind shows: it is still put back as it was
    // (350 ms: a page that was only passed through, open for less than 0.3 s, isn't kept)
    await K.go(P, 'players'); await K.settle(P, 8000); await P.waitForTimeout(350); await P.evaluate(() => { window.__main = document.getElementById('main'); }); await K.go(P, 'trade'); await K.settle(P, 8000);
    const went = await P.evaluate(async () => { const kept = DP.keptPages().indexOf(__main) >= 0; DP.U.store.set('tradeWith', DP.E.teams.find((t) => t !== DP.state.team)); DP.U.store.set('radarShow', 'fa'); history.back(); for (let i = 0; i < 200 && document.getElementById('main') !== __main; i++) await new Promise((f) => setTimeout(f, 50)); DP.U.store.del('radarShow'); return !kept ? 'not kept' : document.getElementById('main') === __main ? '' : 'drawn again on the way back from a trade'; }); if (went) bad.push((phone ? 'phone' : 'laptop') + ' players: ' + went);
    const pages = only || (arg === 'all' ? (await K.routes(P)).filter((r) => !/^player$/.test(r)) : MOST);
    for (const r of pages) {
      await K.go(P, r); const a = await P.evaluate(SET); await K.settle(P, 6000);
      // a name well down the page: scrolled there, then its panel and "Full page"
      const y = await P.evaluate(() => { const L = [...document.querySelectorAll('#main a[data-pid]')].filter((e) => e.getClientRects().length), e = L[Math.floor(L.length * 0.6)]; window.__pid = e ? e.dataset.pid : null; if (e) window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 420); else window.scrollTo(0, 500); return scrollY; });
      await P.waitForFunction(() => !(DP.U.working && DP.U.working(document.getElementById('main'))), null, { timeout: 20000 }).catch(() => {}); await P.waitForTimeout(350);
      const was = await P.evaluate(STATE); await P.evaluate(() => { window.__main = document.getElementById('main'); });
      if (await P.evaluate(() => { const e = window.__pid && [...document.querySelectorAll('#main a[data-pid]')].filter((x) => x.dataset.pid === __pid && x.getClientRects().length).sort((a, b) => Math.abs(a.getBoundingClientRect().top - 420) - Math.abs(b.getBoundingClientRect().top - 420))[0]; if (!e) return false; e.click(); return true; })) await P.waitForTimeout(80);
      if (!(await P.evaluate(() => { const b = document.querySelector('#modal-bg.qv.open .qv-b a.primary'); if (b) b.click(); return !!b; }))) await P.evaluate(() => DP.go('player', DP.E.P[3].id));
      await P.waitForFunction(() => /^#\/player\//.test(location.hash) && document.querySelector('#main .phead'));
      // the page waits as it is for the way back; drawn again it only looks the same on a fast machine (every fit is worked out anew)
      if (r !== 'live' && !(await P.evaluate(() => DP.keptPages().indexOf(__main) >= 0))) bad.push((phone ? 'phone' : 'laptop') + ' ' + r + ': not kept for the way back, Back draws it again');
      await P.waitForTimeout(450);
      // (put away, My Page's cards measure nothing: they came back on top of each other until they were measured again)
      if (r === 'mypage' && !(await P.evaluate(() => [...__main.querySelectorAll('.mw')].every((c) => parseInt(c.style.getPropertyValue('--rows'), 10) > 10)))) bad.push((phone ? 'phone' : 'laptop') + ' mypage: the cards gave up their places while it was away');
      await P.goBack(); await P.waitForFunction((h) => location.hash === h, was.address, { timeout: 3000 }).catch(() => {});
      await P.waitForTimeout(150); const soon = await P.evaluate(PLACE); await K.settle(P, 8000); await P.waitForTimeout(phone ? 350 : 250);
      const now = await P.evaluate(STATE), diff = Object.keys(was).filter((k) => k === 'place' ? r !== 'live' && Math.abs(was[k] - now[k]) > NEAR : was[k] !== now[k]);
      n++; did += a.length;
      diff.forEach((k) => bad.push((phone ? 'phone' : 'laptop') + ' ' + r + ': ' + k + ': ' + differ(String(was[k]), String(now[k]))));
      if (!diff.length && Math.abs(soon - was.place) > NEAR) bad.push((phone ? 'phone' : 'laptop') + ' ' + r + ': the place comes back late (' + soon + ', then ' + was.place + ')');
      S.errs.splice(0).forEach((e) => bad.push(r + ': ' + e));
      if (process.env.VERBOSE) diff.forEach((k) => console.log('    ' + k + ': ' + String(was[k]).slice(0, 260) + ' -> ' + String(now[k]).slice(0, 260)));
      if (process.env.VERBOSE) console.log((phone ? 'phone ' : 'laptop ') + r + ': ' + (diff.length || 'ok') + '  [' + a.join(', ') + ', at ' + y + ']');
    }
    await S.browser.close();
  }
  bad.forEach((b) => console.log('✗ ' + b));
  console.log((bad.length ? '✗ ' : '✓ ') + n + ' pages left for a player and come back to, ' + did + ' things set, ' + bad.length + ' not as they were left (' + Math.round((Date.now() - t0) / 1000) + ' s)');
  process.exit(bad.length ? 1 : 0);
})();
