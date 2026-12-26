// What the page checks share (links_check.js, monkey_check.js, agree_check.js): a browser on the built site with
// nothing fetched from outside, and "wait until this page has finished drawing itself".
//   DP_ROOT=path      test another copy of the site (a built site, another checkout)
const onAsk = require('./ask_kit');
const path = require('path');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const ROOT = path.resolve(process.env.DP_ROOT || path.join(__dirname, '..', '..'));
const URL0 = 'file://' + path.join(ROOT, 'index.html');
const PHONE = { width: 390, height: 844 }, DESK = { width: 1360, height: 900 };
// words and values that never belong on screen
const JUNK = /\bNaN\b|\bundefined\b|\[object \w+\]|-?\bInfinity\b|\bInvalid Date\b|\bnull\b(?! and void)/;
const LOADING = /\b(Loading|Simulating|Projecting|Crunching|Counting|Reading|Running|Working|Checking|Writing|Searching|Scoring|Rebuilding|Sizing)\b[^.…]{0,60}…/;

// Seen once, and likely a second time (2026-12-24, on a machine doing far too much): after a reload everything the browser had
// kept was gone, for the next tab too. The site never empties it, and it saves a choice in the press itself (read back right after the press, then reloaded at
// once, on one core with four busy loops: 148 times, never lost). So a reload leaves a mark of its own first: when that is gone as well it
// was the browser, and lost() starts the check, or its part, again: once (DP_AGAIN)
function keepsStorage(page, lost) {
  const plain = page.reload.bind(page);
  page.reload = async (o) => {
    const mark = (k) => page.evaluate((k) => { try { const v = localStorage.getItem('zz_kit'); if (k) localStorage.setItem('zz_kit', '1'); else localStorage.removeItem('zz_kit'); return v || !!k; } catch (e) { return true; } }, k).catch(() => true);
    await mark(1); const r = await plain(o); if (await mark(0) || process.env.DP_AGAIN) return r;
    console.log('(the browser lost everything it had kept, this check\'s own mark too: once more with a new one)'); await lost(); return r;
  };
}

// DP_SCHEME=ice (or another key of tools/schemes.js) runs any check in that color scheme
// quiet: true = a device nobody has sent a link to the auction room (DP.auctionQuiet in util.js); the others have its section in the menu
// opts: { team: 'ROO' or null (nobody picked), size, phone, theme, ask: (d) => ... answers the site's questions (default: no),
//         init: a function that runs in the page before its own scripts }
async function open(opts) {
  opts = opts || {};
  const browser = opts.browser || await chromium.launch();
  const ctx = await browser.newContext(opts.phone ? { viewport: PHONE, isMobile: true, hasTouch: true } : { viewport: opts.size || DESK });
  // DP_WIDE=1: every page in a font wider than most phones' own (GitHub's machines have no narrower one)
  if (process.env.DP_WIDE) await ctx.addInitScript(() => { const put = () => { const s = document.createElement('style'); s.textContent = 'body, body * { font-family: "DejaVu Sans", Verdana, sans-serif !important; }'; document.documentElement.appendChild(s); }; if (document.documentElement) put(); else document.addEventListener('DOMContentLoaded', put, { once: true }); });
  await ctx.addInitScript((o) => { try { if (!sessionStorage.getItem('kit')) { sessionStorage.setItem('kit', '1'); if (!o.quiet) ['aur', 'dr'].forEach((r) => localStorage.setItem('dp_' + r + '_link', '1')); if (o.team) localStorage.setItem('dp_team', JSON.stringify(o.team)); if (o.theme) localStorage.setItem('dp_theme', JSON.stringify(o.theme)); if (o.scheme) localStorage.setItem('dp_look', JSON.stringify({ scheme: o.scheme })); } } catch (e) { /* no storage */ } }, { scheme: process.env.DP_SCHEME, team: opts.team || null, theme: opts.theme || null, quiet: !!opts.quiet });
  if (opts.init) await ctx.addInitScript(opts.init);
  await ctx.route(/^https?:/, (r) => r.abort());   // nothing outside is asked for: no live feed, photos or alerts
  const page = await ctx.newPage(), errs = [];
  keepsStorage(page, async () => {
    await browser.close().catch(() => {});
    process.exit(require('child_process').spawnSync(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: Object.assign({}, process.env, { DP_AGAIN: '1' }) }).status);
  });
  page.on('pageerror', (e) => errs.push('page error: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push('console: ' + m.text()); });
  onAsk(page, opts.ask || ((d) => d.dismiss().catch(() => {})));
  await page.goto(URL0 + '#/' + (opts.first || 'rules'));
  await page.waitForFunction(() => window.DP && DP.E && DP.E.P && document.querySelector('#main .foot'), null, { timeout: 20000 });
  return { browser, ctx, page, errs };
}

// wait until the page on screen has stopped changing and says nothing about loading; returns the loading text it is stuck
// on after `max` ms, or null
async function settle(page, max, quiet) {
  return page.evaluate(async ({ max, quiet, re }) => {
    const R = new RegExp(re), t0 = Date.now(), tick = () => new Promise((f) => setTimeout(f, 30));
    const box = () => (document.querySelector('#modal-bg.open') ? document.getElementById('modal-body') : document.getElementById('main'));
    let last = null, since = Date.now(), load = null;
    for (;;) {
      const b = box(), h = b ? b.innerHTML.length + '|' + (b.textContent || '').length + '|' + location.hash : '';
      if (h !== last) { last = h; since = Date.now(); }
      else if (Date.now() - since >= quiet) {
        // looked for in each piece of text by itself: in the page's whole text the word before it can stick to it ("signedSizing up…").
        // A message of that kind in a part that isn't shown (a closed fold still has a box of its own), or in the page's own wording, isn't a page still loading
        const e = b && [...b.querySelectorAll('*')].find((x) => !x.children.length && R.test(x.textContent) && (x.checkVisibility ? x.checkVisibility() : x.getClientRects().length)); load = e ? e.textContent.match(R)[0] : null;
        // (an empty page hasn't settled either: on data the nightly hasn't simulated the first one takes longer than `quiet`)
        if (!load && b && b.id === 'main' && !b.firstElementChild) load = 'an empty page';
        if (!load) return null;
      }
      if (Date.now() - t0 > max) return load || 'the page keeps changing';
      await tick();
    }
  }, { max: max || 8000, quiet: quiet || 140, re: LOADING.source });
}

async function go(page, route, max) {
  await page.evaluate((r) => { if (DP.closePicker) DP.closePicker(); if (DP.ui && DP.ui.closeModal && document.querySelector('#modal-bg.open')) DP.ui.closeModal(true); location.hash = '#/' + r; }, route);
  return settle(page, max);
}
// every page of the site (not the hidden app's or the auction room's), and each page that lives on as a part of another
// one at its new place ("usage" is lines?view=ice now, from DP.MOVED)
async function routes(page) {
  return page.evaluate(() => {
    const own = Object.keys(DP.pages).filter((r) => !/^app(-|$)|^auction-/.test(r)), at = Object.keys(DP.MOVED || {}).map((r) => DP.linkNow(r).replace(/^#\//, ''));
    (DP.JOINED || []).forEach((J) => J.b.forEach((b) => at.push(b[0])));   // the buttons of a page made of several ("radar?tab=rank")
    return own.concat(at.filter((h, i) => at.indexOf(h) === i && own.indexOf(h) < 0));
  });
}
// is the page wider than the screen, and which element is it, with what around it and which remedy? (runs in the page)
function tooWide() {
  const d = document.documentElement;
  const over = d.scrollWidth - d.clientWidth; let who = ''; if (over > 1) {   // the deepest element without which the page is no longer too wide
    const wide = () => d.scrollWidth - d.clientWidth > 1, without = (e) => { const o = e.style.cssText; e.style.setProperty('display', 'none', 'important'); const r = !wide(); e.style.cssText = o; return r; };
    let e = document.body, c; while (e.children.length < 400 && (c = [...e.children].find((x) => x.style && without(x)))) e = c;
    const cs = getComputedStyle(e), q = e.getBoundingClientRect(), nm = (x) => x ? x.tagName.toLowerCase() + (x.id ? '#' + x.id : '') + '.' + String(x.className.baseVal === undefined ? x.className : x.className.baseVal).trim().replace(/\s+/g, '.') : '';
    who = nm(e) + ' "' + (e.textContent || '').trim().slice(0, 30) + '" in ' + nm(e.parentElement) + ' in ' + nm(e.parentElement && e.parentElement.parentElement) + ', ' + Math.round(q.left) + ' to ' + Math.round(q.right) + ' px, ' + cs.position + ' ' + cs.display + ' overflow ' + cs.overflowX;
    // which remedy would cure it (one run on GitHub then says it: only there is a Safari)
    const st = document.head.appendChild(document.createElement('style')), cures = { 'select overflow hidden': 'select{overflow:hidden!important}', 'label clip': 'label{overflow-x:clip!important}', 'label overflow hidden': 'label{overflow:hidden!important}', 'controls clip': '.controls{overflow-x:clip!important}', 'select width 100%': 'select{width:100%!important;max-width:100%!important}', 'main clip': '#main{overflow-x:clip!important}', 'grid stepper': '.stepper{display:grid!important;grid-template-columns:44px minmax(0,1fr) 44px!important}.stepper select{width:100%!important;min-width:0!important}' };
    const W = (x) => x ? x.tagName.toLowerCase() + '.' + String(x.className).split(' ')[0] + ' ' + Math.round(x.getBoundingClientRect().left) + '-' + Math.round(x.getBoundingClientRect().right) : '';
    who += '; around it: ' + [e.parentElement && e.parentElement.parentElement, e.parentElement].concat([...(e.parentElement || e).children]).slice(0, 8).map(W).join(', ') + '; cured by: ' + (Object.keys(cures).filter((k) => { st.textContent = cures[k]; return !wide(); }).join(', ') || 'none of them'); st.remove();
    // what itself reaches past the right edge (what a box of its own cuts off or scrolls doesn't count)
    const past = (x) => x.getBoundingClientRect().right > d.clientWidth + 1, cut = (x) => { for (let y = x.parentElement; y && y !== document.body; y = y.parentElement) if (getComputedStyle(y).overflowX !== 'visible') return true; return false; };
    const out = [...document.querySelectorAll('body *')].filter((x) => past(x) && ![...x.children].some(past) && !cut(x)).slice(0, 3).map((x) => W(x) + ' "' + (x.textContent || '').trim().slice(0, 30) + '"'); if (out.length) who += '; past the edge: ' + out.join(', ');
    const sl = e.matches('select') ? e : e.querySelector('select'); if (sl) who += '; select ' + Math.round(sl.getBoundingClientRect().width) + ' wide, inside ' + sl.scrollWidth; }
  return { over, who };
}

// the auction's Commissioner page on a laptop: its buttons to each part stay in sight, under the line at the top and over nothing
async function jumps(P, ok, what) {
  const still = async () => { for (let a = -1, i = 0; i < 40; i++) { const b = await P.evaluate(() => Math.round(scrollY)); if (b === a) return b; a = b; await P.waitForTimeout(150); } };
  const at = (id) => P.evaluate((id) => {
    const q = (e) => e.getBoundingClientRect(), row = q(document.querySelector('.aur-jrow')), me = document.querySelector('#aur-bar .aur-me'), x = document.querySelector('#' + id), c = x.closest('.card') || x, b = document.querySelector('.aur-cjump button'), r = q(b), th = c.querySelector('.tbl-wrap.fits thead th');
    return { over: me ? Math.round(row.top - q(me).bottom) : Math.round(row.top - q(document.querySelector('.top')).bottom), row: Math.round(row.bottom), h2: Math.round(q(c.querySelector('h2')).top), end: innerHeight + scrollY >= document.documentElement.scrollHeight - 2, free: document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2) === b, th: th ? Math.round(q(th).top) : null };
  }, id);
  await P.evaluate(() => scrollTo(0, 0)); const parts = await P.$$eval('.aur-cjump [data-cjump]', (x) => x.map((b) => b.dataset.cjump)), off = [];
  for (const p of parts) { await P.click('.aur-cjump [data-cjump="' + p + '"]'); await still(); const g = await at(p); if (g.over < -1 || !g.free || g.h2 < g.row || (g.h2 > g.row + 60 && !g.end)) off.push(p + ' ' + JSON.stringify(g)); }
  ok(parts.length > 5 && !off.length, what + ': the buttons to each part stay in sight, and each part begins under them: ' + (off.join('; ') || parts.length));
  await P.click('.aur-cjump [data-cjump="aur-ct"]'); await still(); await P.evaluate(() => scrollBy(0, 330)); await still(); const t = await at('aur-ct'); ok(t.free && t.over >= -1 && (t.th === null || t.th >= t.row - 1), what + ': further down the teams the table\'s header stops under them', t);
  await P.click('.aur-jup'); const y = await still(); ok(y < 5 && await P.isHidden('.aur-jup'), what + ': "↑ Top" goes back up, and is gone there: ' + y);
}

module.exports = { ROOT, URL0, PHONE, DESK, JUNK, LOADING, open, keepsStorage, settle, go, routes, tooWide, jumps, chromium };
