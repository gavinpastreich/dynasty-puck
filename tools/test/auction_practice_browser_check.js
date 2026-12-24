// node tools/test/auction_practice_browser_check.js        about a minute; SHOTS_DIR=folder keeps pictures of what it saw
// The practice auction as somebody from outside meets it (its link is in the commissioner's PDF): the link opens the practice
// card alone, "Yours" lists your own free agents, no page warns about what the practice chose itself, everything stands still
// while the page is out of sight or closed and goes on with one button, and its results say they are made up, without a file
// name or the site's folders anywhere. On a phone and on a laptop.
const K = require('./page_kit.js'), path = require('path');
let fails = 0, n = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 600)); } else console.log('ok  ', m); };
const FILES = /\bdocs\/|\braw\/|\bconfig\/|GitHub|\.md\b|\.json\b|repositor|contract sheet folder/i, LINK = 'auction-setup?practice=1';

(async () => {
  let browser;
  for (const phone of [true, false]) {
    const at = phone ? 'phone: ' : 'laptop: ', S = await K.open({ team: 'SPG', first: LINK, phone, size: phone ? undefined : { width: 1280, height: 800 }, theme: phone ? 'light' : 'dark', browser, ask: (d) => d.accept().catch(() => {}) }), P = S.page; browser = S.browser;
    const shot = async (name) => { if (process.env.SHOTS_DIR) await P.screenshot({ path: path.join(process.env.SHOTS_DIR, 'practice-' + (phone ? 'phone-' : 'laptop-') + name + '.png') }); };
    const hide = (on) => P.evaluate((on) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (on ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); }, on);
    const now = () => P.evaluate(() => { const S = DP.AU.P, v = DP.AU.v; return { log: S.log.length, sold: v.done.length, bids: S.lots.map((l) => l.id + ':' + l.bid).join(), away: !!(v.paused && v.paused.away), left: v.lots.map((l) => Math.round((l.ends - (v.paused ? v.paused.at : Date.now())) / 1000)) }; });
    const line = () => P.evaluate(() => { const e = document.querySelector('#aur-bar .aur-awayl'), b = e && e.querySelector('button'), r = e && e.getBoundingClientRect(), k = b && b.getBoundingClientRect(); return e ? { t: e.innerText.replace(/\s+/g, ' ').trim(), b: b.innerText.trim(), n: e.querySelectorAll('button').length, tall: k.height, inside: k.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight } : null; });

    // ---- the link
    const door = await P.evaluate(() => ({ h: document.querySelector('#main h1').innerText, shown: [...document.querySelectorAll('#main .card')].filter((e) => e.offsetHeight).map((e) => e.id), real: [...document.querySelectorAll('#main a')].filter((a) => a.offsetHeight && a.getAttribute('href') === '#/auction-setup').length, set: /set up the auction/i.test(document.querySelector('#main').innerText) }));
    ok(door.shown.join() === 'aur-pr0' && door.real === 1 && !door.set, at + 'its link opens the practice card alone, with one line to the real sign-in', door); await shot('link');
    await P.click('#main a[href="#/auction-setup"]'); await P.waitForFunction(() => document.querySelector('#aur-new > details') && document.querySelector('#aur-new').offsetHeight && document.querySelector('#aur-si').offsetHeight); ok(true, at + 'which has the sign-in and the set-up as before');
    await K.go(P, LINK);
    // a team with players of its own in the pool
    const me = await P.evaluate(() => { const n = {}; DP.AU.hqSetup().pool.forEach((p) => { const t = p.htd || p.from; if (t) n[t] = (n[t] || 0) + 1; }); return Object.keys(n).sort((a, b) => n[b] - n[a])[0]; });
    await P.selectOption('#aur-pt', me); await P.click('#aur-pf button'); await P.waitForFunction(() => DP.AU && DP.AU.v && DP.AU.live === 'practice' && DP.AU.v.status === 'live' && /auction-room/.test(location.hash), null, { timeout: 15000 });

    // ---- Yours
    await K.go(P, 'auction-room?s=nominate'); await P.waitForSelector('[data-nomp=Y]:visible', { timeout: 8000 }); await P.click('[data-nomp=Y]'); await P.waitForTimeout(400);
    const y = await P.evaluate((me) => { const pool = DP.AU.pool, li = [...document.querySelectorAll('#aur-nom .aur-pl li')], ids = li.map((e) => (e.querySelector('[data-pre]') || { dataset: {} }).dataset.pre).filter(Boolean), r = document.querySelector('.aur-nomf').getBoundingClientRect(); return { ids: ids.length, own: ids.every((i) => pool[i].from === me || pool[i].htd === me), byv: ids.every((id, i) => !i || pool[ids[i - 1]].v >= pool[id].v), on: document.querySelector('[data-nomp=Y]').getAttribute('aria-pressed'), fits: [...document.querySelectorAll('.aur-nomf .btn, .aur-nomf label')].every((e) => { const q = e.getBoundingClientRect(); return q.right <= r.right + 1; }), one: r.height < 60 }; }, me);
    ok(y.ids > 0 && y.own && y.byv && y.on === 'true' && y.fits && y.one, at + '"Yours" lists only your own free agents, the dearest first, in the same row of buttons', y); await shot('yours');
    const none = await P.evaluate(async (me) => { const L = Object.values(DP.AU.pool).filter((p) => p.from === me || p.htd === me), was = L.map((p) => [p, p.from, p.htd]); L.forEach((p) => { p.from = p.htd = null; }); location.hash = '#/auction-room?s=players'; await new Promise((f) => setTimeout(f, 500)); location.hash = '#/auction-room?s=nominate'; await new Promise((f) => setTimeout(f, 900)); const o = { b: !!document.querySelector('[data-nomp=Y]'), li: document.querySelectorAll('#aur-nom .aur-pl li').length }; was.forEach((x) => { x[0].from = x[1]; x[0].htd = x[2]; }); return o; }, me);
    ok(!none.b && none.li > 0, at + 'none of your own left: no such button, and the whole list is back', none);

    // ---- nothing warns about the practice's own numbers
    await K.go(P, 'auction-admin'); let t = await P.innerText('#main'); ok(!/Many players can be up/.test(t), at + 'the Commissioner page has no warning about the players up');
    await P.evaluate(() => DP.AU.act({ type: 'cm.settings', set: { openSecs: 300 } })); await P.waitForTimeout(700); ok(!/Many players can be up/.test(await P.innerText('#main')), at + 'nor after a change of the clocks');
    await P.evaluate(() => DP.AU.act({ type: 'cm.settings', set: { nomPerTeam: 3, openSecs: 120 } })); await P.waitForTimeout(700); ok(/Many players can be up/.test(await P.textContent('#main')), at + 'your own change to three a team is warned about');
    await P.evaluate(() => DP.AU.act({ type: 'cm.settings', set: { nomPerTeam: 2 } }));

    // ---- out of sight
    await K.go(P, 'auction-room'); await P.waitForFunction(() => DP.AU.v.lots.length > 3, null, { timeout: 30000 });
    let a = await now(); await hide(true); await P.waitForTimeout(1500); await hide(false); await P.waitForTimeout(700); ok(!(await now()).away && !(await line()), at + 'a second away changes nothing');
    a = await now(); await hide(true); await P.waitForTimeout(5500); let b = await now(); await P.waitForTimeout(3500); let c = await now();
    ok(b.away && c.log === b.log && b.bids === a.bids && c.bids === a.bids && b.log === a.log + 1, at + 'out of sight for more than a moment it pauses, and no computer bids', [a, b, c]);
    ok(a.left.every((x, i) => Math.abs(x - b.left[i]) <= 1), at + 'every clock stands where it was', [a.left, b.left]);
    await hide(false); await P.waitForTimeout(600); await P.evaluate(() => scrollTo(0, 500)); await P.waitForTimeout(400); let l = await line();
    ok(l && /^Paused while you were away\./.test(l.t) && l.b === 'Go on' && l.n === 1 && l.inside && l.tall >= (phone ? 38 : 28), at + 'back again the line at the top says so, with one button, also further down the page', l); await shot('away');
    const other = await P.evaluate(() => [document.querySelector('#toasts, .toasts') ? document.querySelector('#toasts, .toasts').innerText : '', /commissioner (has paused|resumes)|Paused automatically/.test(document.querySelector('#main').innerText)]); ok(!/paused/i.test(other[0]) && !other[1], at + 'and nothing else speaks of a pause by the commissioner', other);
    await P.click('[data-goon]'); await P.waitForFunction(() => !DP.AU.v.paused, null, { timeout: 5000 }); ok(!(await line()) && (await now()).left.every((x) => x >= 15), at + 'Go on: it runs again, without a question, and no player goes in a second', (await now()).left);
    await P.waitForFunction((k) => DP.AU.P.log.length > k, (await now()).log, { timeout: 40000 }); ok(true, at + 'and the computers bid on');

    // ---- closed, and opened again a good while later
    await P.evaluate(() => { dispatchEvent(new Event('pagehide')); }); a = await now();
    await P.evaluate(() => { const k = Object.keys(localStorage).find((x) => /aur_practice$/.test(x)), s = localStorage.getItem(k), back = 9 * 60e3, o = JSON.parse(s), shift = (x) => { if (x && typeof x === 'object') Object.keys(x).forEach((q) => { if (typeof x[q] === 'number' && x[q] > 1.5e12 && x[q] < 4e12) x[q] -= back; else shift(x[q]); }); }; shift(o); Storage.prototype.setItem.call(localStorage, k, JSON.stringify(o)); const set = Storage.prototype.setItem; Storage.prototype.setItem = function (q, x) { if (q !== k) set.call(this, q, x); }; });
    await P.reload(); await P.waitForFunction(() => window.DP && DP.AU && DP.AU.v, null, { timeout: 20000 }); await P.waitForTimeout(900); b = await now(); l = await line();
    ok(b.away && l && b.sold === a.sold && b.bids === a.bids && a.left.every((x, i) => Math.abs(x - b.left[i]) <= 2), at + 'closed for nine minutes: not a bid and not a sale meanwhile, and it says so', [a, b, l]);
    await K.go(P, 'auction-admin'); await P.waitForTimeout(400); l = await line(); ok(l && l.b === 'Go on', at + 'the same line on the Commissioner page'); await shot('away-admin');
    await P.click('[data-goon]'); await P.waitForFunction(() => !DP.AU.v.paused);
    await P.evaluate(() => DP.AU.act({ type: 'cm.pause' })); await P.waitForTimeout(500); ok(!(await line()), at + 'a pause of your own stays the commissioner\'s'); await hide(true); await P.waitForTimeout(5000); await hide(false); await P.waitForTimeout(400); ok(!(await line()), at + 'also after a look elsewhere');

    // ---- sold out: the results, and every page of the room read for words of the workshop
    const sold = await P.evaluate(async () => { const AU = DP.AU, act = (x) => AU.act(x), T = AU.v.teams.map((x) => x.t), ids = Object.keys(AU.pool).filter((p) => DPA.available(AU.state(), p)).sort((x, y) => AU.pool[y].v - AU.pool[x].v); let k = 0; for (let i = 0; i < 40; i++) for (let j = 0; j < T.length; j++) if (((await act({ type: 'cm.assign', team: T[(i * 5 + j) % T.length], pid: ids[i], amt: Math.max(100, AU.pool[ids[i]].v || 0) })) || {}).ok) { k++; break; } return k; });
    const read = async (when) => { for (const h of ['auction-room', 'auction-room?s=nominate', 'auction-room?s=mine', 'auction-room?s=more', 'auction-teams', 'auction-plan', 'auction-results', 'auction-rules', 'auction-admin', 'auction-calls', LINK]) { await K.go(P, h); await P.waitForTimeout(150); const w = await P.evaluate((re) => { document.querySelectorAll('#main details').forEach((d) => { d.open = true; }); const e = document.querySelector('#main'), t = e.innerText + ' ' + [...e.querySelectorAll('[title]')].map((x) => x.title).join(' '), m = new RegExp('.{0,50}(' + re + ').{0,30}', 'i').exec(t); return m ? m[0] : ''; }, FILES.source); if (w) ok(false, at + when + ', ' + h + ': a file name or the site\'s folders', w); } };
    await read('while it runs'); await P.evaluate(async () => { for (const l of DP.AU.v.lots.slice()) await DP.AU.act({ type: 'cm.void', lot: l.id }); await DP.AU.act({ type: 'cm.end' }); }); await read('once it is over'); ok(sold > 25, at + 'every page of the room read, running and over (' + sold + ' sales): no file names, no folders');
    await K.go(P, 'auction-results'); await P.waitForTimeout(500); t = await P.innerText('#main');
    ok(/A practice auction: these sales are made up\./.test(t) && /Leave Fantrax as it is/.test(t) && /After a real auction each contract is typed in there by hand/.test(t) && !/Keep this auction/.test(t), at + 'the results say they are made up and Fantrax stays as it is'); await P.evaluate(() => scrollTo(0, 0)); await shot('results');
    await P.evaluate(() => document.querySelector('#aur-ent').scrollIntoView()); await P.waitForTimeout(300); await shot('entries');
    await P.click('[data-nsheet=check]'); await P.waitForSelector('#modal-bg.open [data-nsheet=get]'); t = await P.innerText('#modal-body'); ok(/the sales in this file are made up/.test(t) && !FILES.test(t) && !/new season's folder/.test(t), at + 'so does the contract sheet', t.slice(0, 500)); await shot('sheet');
    ok(!S.errs.length, at + 'no errors in the console', S.errs); await S.ctx.close();
  }
  await browser.close(); console.log(fails ? fails + ' of ' + n + ' failed' : 'all ' + n + ' passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
