// Printing (assets/js/print.js, "On paper" in assets/app.css), about 25 seconds. Pages are printed to PDF from the dark look:
// dark text on white, no menus, no buttons and no boxes to type in, the line on top, the numbers still there, and the site back
// as it was afterwards. Also: trade links that are out of date or half copied.
//   NODE_PATH=$(npm root -g) node tools/test/print_check.js      PORT=8970 sets the port, OUT=<folder>/ keeps the PDFs
'use strict';
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..'), PORT = +process.env.PORT || 8970;
const PDF = !/webkit|firefox/.test(process.env.DP_BROWSER || '');   // only Chromium prints to a file for a test: the others are looked at as the printer sees them
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
// route, the most pages of paper, words that have to be on it
const PAGES = [['matchup', 3, /Category by category[^]*Starting lineups/], ['team/ROO?view=roster', 5, /Full roster/], ['live', 3, /Live Scoreboard/], ['draft?tab=day', 6, /On the clock/], ['weekly', 3, /Standings after week/], ['cap', 4, /Cap/], ['commish', 4, /This week[^]*Cap and roster/]];
const lum = (s) => { const m = /rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?/.exec(s); return m && (m[4] === undefined || +m[4] > 0.5) ? (0.299 * m[1] + 0.587 * m[2] + 0.114 * m[3]) / 255 : null; };
(async () => {
  await new Promise((r) => srv.listen(PORT, '127.0.0.1', r)); const b = await chromium.launch(), errs = [];
  const c = await b.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }); await c.addInitScript(() => { localStorage.setItem('dp_team', '"ROO"'); localStorage.setItem('dp_theme', '"dark"'); window.addEventListener('beforeprint', () => { window.__p = 1; }); });
  const p = await c.newPage(), url = (h) => `http://127.0.0.1:${PORT}/#/${h}`; p.on('pageerror', (e) => errs.push(e.message)); await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  const open = async (h) => { await p.goto(url('rules')); await p.goto(url(h)); await p.waitForFunction(() => document.querySelector('#main .card, #main .callout') && !document.querySelector('#main .spin')); await p.waitForTimeout(900); };
  for (const [r, most, words] of PAGES) {
    await open(r); if (PDF) { const buf = await p.pdf({ format: 'Letter' }), k = (buf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length; if (process.env.OUT) fs.writeFileSync(process.env.OUT + r.replace(/\W+/g, '_') + '.pdf', buf);
    ok(k >= 1 && k <= most, `${r}: ${k} page${k > 1 ? 's' : ''} of paper (at most ${most})`);
    ok(await p.evaluate(() => window.__p === 1 && document.documentElement.dataset.theme === 'dark' && !document.querySelector('.prt-h, .prt-v')), `${r}: the site is back in the dark look afterwards`); }
    // the same page as the printer sees it
    await p.emulateMedia({ media: 'print' }); await p.setViewportSize({ width: 733, height: 960 }); await p.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
    const s = await p.evaluate(() => { const vis = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden', all = [...document.querySelectorAll('#main *')].filter(vis), T = all.filter((e) => [...e.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim())); return { text: document.querySelector('#main').innerText, head: (document.querySelector('.prt-h') || {}).innerText || '', left: all.filter((e) => e.matches('button,select,textarea,input:not([type=checkbox]):not([type=radio]),.btn')).length, frame: [...document.querySelectorAll('.top,nav.side,.tabbar,.famtabs')].filter(vis).length, body: getComputedStyle(document.body).backgroundColor, cards: [...document.querySelectorAll('#main .card')].filter(vis).map((e) => getComputedStyle(e).backgroundColor), ink: T.filter((e) => e.closest('p,td,h2,li')).slice(0, 400).map((e) => { let b = e, v = ''; for (; b; b = b.parentElement) { v = getComputedStyle(b).backgroundColor; if (v !== 'rgba(0, 0, 0, 0)' && !/, 0?\.[0-4]\d*\)$/.test(v)) break; } return [getComputedStyle(e).color, b ? v : 'rgb(255, 255, 255)', e.textContent.trim().slice(0, 30)]; }), wide: document.documentElement.scrollWidth }; });
    ok(words.test(s.text) && !/undefined|NaN/.test(s.text), `${r}: what matters is on it`); ok(/Dynasty Puck HQ[^]*Printed .* data of /.test(s.head), `${r}: ${s.head.replace(/\s+/g, ' ')}`);
    ok(!s.left && !s.frame, `${r}: no buttons, boxes or menus (${s.left}, ${s.frame})`); ok(lum(s.body) > 0.98 && s.cards.every((x) => (lum(x) ?? 1) > 0.9), `${r}: white paper`);
    const pale = s.ink.filter((x) => Math.abs((lum(x[0]) ?? 0) - (lum(x[1]) ?? 1)) < 0.38); ok(!pale.length, `${r}: every word stands out from the paper ${pale.slice(0, 4).map((x) => x.join(' ')).join(' | ')}`); ok(s.wide <= 733, `${r}: nothing off the side of the paper (${s.wide})`);
    await p.evaluate(() => window.dispatchEvent(new Event('afterprint'))); await p.emulateMedia({ media: null }); await p.setViewportSize({ width: 1280, height: 900 });
  }
  // "Print this page" in the search
  await open('matchup'); await p.evaluate(() => { window.__calls = 0; window.print = () => { window.__calls++; }; }); await p.keyboard.press('/'); await p.keyboard.type('print this'); await p.waitForTimeout(300); await p.keyboard.press('Enter'); await p.waitForTimeout(300); ok(await p.evaluate(() => window.__calls === 1), 'Jump to: "Print this page"');
  // trade links: a player without a team is left out by name, a half-copied link still opens
  const L = await p.evaluate(() => { const E = DP.E, g = (t, k) => E.rosters[t].slice().sort((x, y) => y.WAR - x.WAR)[k], fa = E.P.filter((x) => !x.gm).sort((x, y) => y.WAR - x.WAR)[0], a = g('ROO', 3), q = g('CGN', 4), u = (s) => 'trade?t=ROO,CGN&a=' + encodeURIComponent(s); return [['a good link', u('p:' + a.id + '>CGN|p:' + q.id + '>ROO'), [a.n, q.n], ''], ['a player dropped since', u('p:' + a.id + '>CGN|p:' + fa.id + '>ROO'), [a.n], fa.n + ' isn\'t on a team any more'], ['half copied', u('p:' + a.id + '>CGN|p:' + q.id + '>R'), [a.n], ''], ['nonsense', u('p:' + a.id + '>XX|k:1-2-3>ROO|p:zz|>|p:' + q.id + '>CGN'), [], '']]; });
  for (const [say, h, names, note] of L) { await open(h); const t = (await p.locator('#main').innerText()).replace(/\s+/g, ' '); ok(!/went wrong/.test(t) && names.every((x) => t.includes(x)) && (note ? t.includes(note) : !/on a team any more/.test(t)), 'trade link, ' + say); }
  await open(L[0][1]); const T = await p.evaluate(() => { window.dispatchEvent(new Event('beforeprint')); const t = [...document.querySelectorAll('.prt-v')].map((x) => x.textContent.trim()); window.dispatchEvent(new Event('afterprint')); return t; }); ok(T.length >= 3 && !T.some((x) => /Add player/.test(x)), 'trade: the lists to add something from aren\'t on the paper: ' + T.join(', '));
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); srv.close(); console.log(`${n - bad}/${n} print checks passed`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.stack || e); process.exit(1); });
