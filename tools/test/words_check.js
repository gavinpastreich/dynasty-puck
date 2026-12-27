// The site's dictionary (assets/js/words.js), about 20 seconds: "Words on this page" lists the headings and words that are there,
// the search box answers "war" and "what is dead cap", a held finger explains a heading without sorting its table, and every
// category and contract type of the league has its word.
//   NODE_PATH=$(npm root -g) node tools/test/words_check.js      PORT=8995 sets the port, SHOTS=<folder>/ keeps pictures
'use strict';
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..'), PORT = +process.env.PORT || 8995;
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise((r) => srv.listen(PORT, '127.0.0.1', r)); const b = await chromium.launch(), errs = [];
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }); await c.addInitScript(() => { localStorage.setItem('dp_team', '"ROO"'); localStorage.setItem('dp_aur_link', '1'); });
  const p = await c.newPage(), shot = async (f) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + f + '.png' }); };
  p.on('pageerror', (e) => errs.push(e.message)); await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  const open = async (h) => { await p.goto(`http://127.0.0.1:${PORT}/#/rules`); await p.goto(`http://127.0.0.1:${PORT}/#/${h}`); await p.waitForFunction(() => document.querySelector('#main .foot-w') && document.querySelector('#main .card, #main table')); await p.waitForTimeout(700); };
  const panel = () => p.evaluate(() => { const m = document.querySelector('#modal-body .wd'); return m && document.querySelector('#modal-bg').classList.contains('open') ? { h: m.querySelector('h2').textContent, d: [...m.querySelectorAll(':scope > .wd-l dt')].map((x) => x.textContent), t: m.innerText, links: [...m.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')) } : null; });
  const shut = async () => { await p.evaluate(() => DP.ui.closeModal()); await p.waitForFunction(() => !document.querySelector('#modal-bg').classList.contains('open')); await p.waitForTimeout(150); };

  await open('players');
  const W = await p.evaluate(() => DP.WORDS().map((x) => [x.w, x.m, x.a, x.r]));
  const miss = await p.evaluate(() => { const L = DP.WORDS(), find = (s) => L.some((x) => [x.w].concat(x.a.split(',')).some((a) => DP.jumpNorm(a) === DP.jumpNorm(s))); return DP.E.CATS.map((c) => c.l).filter((l) => !/^(G|A|W)$/.test(l)).concat(Object.keys(DP.ui.CT_DESC)).filter((s) => !find(s)); });
  ok(!miss.length, `every category and contract type has its word (${W.length} words) ${miss.join(', ')}`);
  ok(W.every((x) => x[1].length > 12 && x[1].length < 330 && /[.)]$/.test(x[1]) && !/undefined|NaN|null/.test(x[1])), 'every meaning is a short whole sentence ' + W.filter((x) => !(x[1].length > 12 && x[1].length < 330 && /[.)]$/.test(x[1]))).map((x) => x[0] + ' ' + x[1].length).join(', '));
  ok(new Set(W.map((x) => x[0])).size === W.length, 'no word twice');
  const dc = await p.evaluate(() => { const R = DP.E.RULES, was = R.deadCapPct, say = (x) => { R.deadCapPct = x; return DP.WORDS().find((w) => w.w === 'Dead cap').m; }; const r = [say(0.5), say(0.25)]; R.deadCapPct = was; return r; });
  ok(/: 50% of his salary/.test(dc[0]) && /: 25% of his salary/.test(dc[1]), 'the share of a dropped salary is the one in the settings: ' + dc[1].slice(0, 70));
  // from the foot of the page
  await p.evaluate(() => document.querySelector('.foot-w').scrollIntoView()); await p.tap('.foot-w'); await p.waitForTimeout(400); let s = await panel(); await shot('here');
  ok(s && s.h === 'Words on this page' && ['WAR', 'Surplus', 'Worth $'].every((w) => s.d.includes(w)) && !s.d.includes('NHLe'), 'the foot of Players lists the words that are on it: ' + (s ? s.d.join(', ').slice(0, 160) : 'no panel'));
  ok(s && /Headings in its tables/.test(s.t) && /other \d+ words/i.test(s.t), 'the headings of its table, and the other words behind a tap');
  const dead = await p.evaluate(() => DP.WORDS().filter((x) => x.r && !(DP.pages[x.r.split('?')[0]] || DP.pages[DP.routeNow(x.r.split('?')[0])])).map((x) => x.w)); ok(!dead.length, 'every "More" leads to a page ' + dead.join(', '));
  await shut();
  // a held finger: the heading's meaning, and the table stays as it was sorted
  const hold = async (sel, ms) => {
    const r = await p.evaluate((q) => { const e = [...document.querySelectorAll(q)].find((x) => { const b = x.getBoundingClientRect(); return b.width && b.x > 60 && b.x < 330; }); e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2, e.getAttribute('title')]; }, sel); await p.waitForTimeout(150);
    if (b.browserType().name() === 'chromium') { const cdp = await c.newCDPSession(p); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r[0], y: r[1] }] }); await p.waitForTimeout(ms); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    else { // a real finger only Chromium's driver has: the same events, sent by hand
      const ev = (list) => p.evaluate(([x, y, l]) => { const e = document.elementFromPoint(x, y); l.forEach((t) => e.dispatchEvent(new (t === 'click' ? MouseEvent : PointerEvent)(t, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerType: 'touch', isPrimary: true }))); }, [r[0], r[1], list]);
      await ev(['pointerover', 'pointerdown']); await p.waitForTimeout(ms); await ev(['pointerup', 'click']);
    }
    await p.waitForTimeout(250); return r[2]; };
  const order = () => p.evaluate(() => [...document.querySelectorAll('#main table.t tbody tr')].slice(0, 5).map((r) => r.innerText).join('|')), tip = () => p.evaluate(() => { const t = document.querySelector('#tip'); return t && t.style.display === 'block' ? t.innerText.replace(/\s+/g, ' ') : ''; });
  const was = await order(); const want = await hold('#main table.t th[title]', 700); const got = await tip(); await shot('held');
  ok(want && got.includes(want.slice(0, 40)), 'a finger held on a heading shows its meaning: ' + got.slice(0, 80)); ok(await order() === was, '...and the table keeps its order');
  await hold('#main table.t th[title]', 60); ok(await order() !== was, 'a short tap still sorts');
  // a heading without a line of its own gets the dictionary's, one that has its own keeps it
  const own = await p.evaluate(() => { const T = document.createElement('table'); T.innerHTML = '<tr><th>AAV</th><th>Surplus ▾</th><th title="mine">WAR</th><th>Player</th></tr>'; document.querySelector('#main').append(T); const r = [...T.querySelectorAll('th')].map((h) => { h.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); return h.title; }); T.remove(); return r; });
  ok(/average/i.test(own[0]) && /salary/i.test(own[1]) && own[2] === 'mine' && own[3] === '', 'pointing at a bare heading shows the dictionary\'s line: ' + own.map((x) => x.slice(0, 30)).join(' / '));
  // the search box
  const find = async (q) => { await p.evaluate(() => { const g = document.querySelector('#gsearch'); g.blur(); g.value = ''; }); await p.click('#gsearch').catch(() => p.evaluate(() => document.querySelector('#gsearch').focus())); await p.fill('#gsearch', q); await p.waitForTimeout(120); return p.evaluate(() => [...document.querySelectorAll('#gresults > *')].map((e) => e.innerText.replace(/\s+/g, ' ').trim())); };
  let r = await find('war'); await shot('search'); ok(r[0] === 'What it means' || /what it means/i.test(r[0]) && /^WAR Wins above replacement/.test(r[1]), '"war": ' + r.slice(0, 2).join(' / ').slice(0, 90));
  await p.keyboard.press('Enter'); await p.waitForTimeout(400); s = await panel(); ok(s && s.h === 'WAR' && /free/.test(s.t), 'Enter opens it'); if (s) await shut();
  for (const [q, w] of [['what is dead cap', 'Dead cap'], ['what does cor mean?', 'Cor'], ['htd', 'Hometown discount'], ['rfa1', 'RFA'], ['sv%', 'SV%'], ["what's a punt", 'Punt']]) { r = await find(q); ok(/what it means/i.test(r[0] || '') && (r[1] || '').startsWith(w), `"${q}": ${(r[1] || 'nothing').slice(0, 60)}`); }
  r = await find('ward'); ok(!r.some((x) => /what it means/i.test(x)), '"ward" is a player\'s name, not a word'); r = await find('injuries'); ok(/^pages$/i.test(r[0]), '"injuries" opens the page first'); r = await find('trade'); ok(/^pages$/i.test(r[0]), '"trade" too');
  await p.evaluate(() => { document.querySelector('#gsearch').value = ''; document.querySelector('#gsearch').blur(); });
  // other pages: nothing breaks, something is explained
  for (const h of ['home', 'team/ROO', 'matchup', 'cap', 'radar', 'cats', 'race']) { await open(h); await p.evaluate(() => DP.wordsHere()); await p.waitForTimeout(250); s = await panel(); ok(s && s.d.length >= 2, `${h}: ${s ? s.d.length : 0} explained (${s ? s.d.slice(0, 6).join(', ') : ''})`); ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), `${h}: nothing sticks out`); if (h === 'cap') await shot('cap'); await shut(); }
  // "Something wrong here?" next to it: a message for the group chat, with the page, the data's date, the device and the page's own error
  await open('matchup?view=try'); await p.evaluate(() => { navigator.share = (x) => { window.shared = x.text; return Promise.resolve(); }; setTimeout(() => { throw new Error('made up for the check'); }, 0); }); await p.waitForTimeout(100); errs.splice(0, errs.length, ...errs.filter((e) => !/made up/.test(e)));
  await p.evaluate(() => document.querySelector('[data-wrong]').scrollIntoView()); await p.tap('[data-wrong]'); await p.waitForTimeout(300); await shot('report');
  await p.tap('#rep-s'); ok(await p.evaluate(() => !window.shared && document.activeElement.id === 'rep-t'), 'report: nothing goes out without a word on what is wrong');
  await p.fill('#rep-t', 'The odds say 110%'); await p.tap('#rep-s'); await p.waitForTimeout(500); const rp = await p.evaluate(() => [window.shared || '', document.querySelector('#modal-bg').classList.contains('open')]);
  ok(/problem on Weekly Matchup:\nThe odds say 110%\n\nhttp\S+#\/matchup\?view=try\nKalamazoo Kangaroo · data from .+\n.+390 × 844 · (dark|light) mode/.test(rp[0]) && /Error: .*made up for the check/.test(rp[0]) && !rp[1], 'report: the message names the page, the team, the data and the device ' + JSON.stringify(rp));
  await p.evaluate(() => { location.hash = '#/auction-room'; }); await p.waitForTimeout(900); const q = await p.evaluate(() => { document.querySelector('[data-wrong]').click(); return [document.querySelector('#modal-body').innerText, DP.reportText('x')]; }); await p.keyboard.press('Escape');
  ok(/whoever gave you the link|league's chat/.test(q[0]) && /problem on Auction, Room:\nx\n/.test(q[1]), 'report: from the auction room too', q);
  await p.evaluate(() => { const k = Object.keys(localStorage).find((x) => /dp_team$/.test(x)).replace(/team$/, 'aur_conn'); localStorage.setItem(k, JSON.stringify({ mode: 'server', url: '', token: '', me: null })); location.hash = '#/auction-rules'; }); await p.waitForTimeout(700);
  ok(await p.evaluate(() => !!document.querySelector('.foot-w') && !document.querySelector('[data-wrong]')), 'report: an auction on a server keeps its own, to the commissioner');
  ok(!errs.length, 'no page errors ' + errs.slice(0, 2).join(' | '));
  await b.close(); srv.close(); console.log(`${n - bad}/${n} word checks passed`); process.exit(bad ? 1 : 0);
})();
