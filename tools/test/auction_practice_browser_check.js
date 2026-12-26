// node tools/test/auction_practice_browser_check.js        about a minute; SHOTS_DIR=folder keeps pictures of what it saw
// The practice auction as somebody from outside meets it (its link is in the commissioner's PDF): the link opens the practice
// card alone, "Yours" lists your own free agents, no page warns about what the practice chose itself, everything stands still
// while the page is out of sight or closed and goes on with one button, and its results say they are made up, without a file
// name or the site's folders anywhere. On a phone and on a laptop.
const RK = require('./room_kit');
const K = require('./page_kit.js'), path = require('path');
let fails = 0, n = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 600)); } else console.log('ok  ', m); };
const FILES = /\bdocs\/|\braw\/|\bconfig\/|GitHub|\.md\b|\.json\b|repositor|contract sheet folder/i, LINK = 'auction-setup?practice=1';

(async () => {
  let browser;
  for (const phone of [true, false]) {
    const at = phone ? 'phone: ' : 'laptop: ', S = await K.open({ team: 'SPG', first: LINK, phone, size: phone ? undefined : { width: 1280, height: 800 }, theme: phone ? 'light' : 'dark', browser, ask: (d) => d.accept().catch(() => {}) }), P = S.page; browser = S.browser; P.setDefaultTimeout(12000);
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
    await K.go(P, 'auction-room?s=nom'); await P.waitForSelector('[data-nomp=Y]:visible', { timeout: 8000 }); await P.click('[data-nomp=Y]'); await P.waitForTimeout(400);
    const y = await P.evaluate((me) => { const pool = DP.AU.pool, li = [...document.querySelectorAll('#aur-nom .aur-pl li')], ids = li.map((e) => (e.querySelector('[data-pre]') || { dataset: {} }).dataset.pre).filter(Boolean), r = document.querySelector('.aur-nomf').getBoundingClientRect(); return { ids: ids.length, own: ids.every((i) => pool[i].from === me || pool[i].htd === me), byp: ids.map((id) => (DP.AU.lastLine(id) || [0, -1])[1]).every((x, i, a) => !i || a[i - 1] >= x), on: document.querySelector('[data-nomp=Y]').getAttribute('aria-pressed'), fits: [...document.querySelectorAll('.aur-nomf .btn, .aur-nomf select')].every((e) => { const q = e.getBoundingClientRect(); return q.right <= r.right + 1; }), one: r.height < 90 }; }, me);
    ok(y.ids > 0 && y.own && y.byp && y.on === 'true' && y.fits && y.one, at + '"Yours" lists only your own free agents, the most points first, with the buttons in two rows at most', y); await shot('yours');
    if (phone) { await P.setViewportSize({ width: 360, height: 780 }); await P.waitForTimeout(400); const h = await P.evaluate(() => { const r = document.querySelector('.aur-nomf').getBoundingClientRect(); return [Math.round(r.height), Math.max(...[...document.querySelectorAll('.aur-nomf .btn, .aur-nomf select')].map((e) => Math.round(e.getBoundingClientRect().right - r.right)))]; }); ok(h[0] < 90 && h[1] <= 1, at + 'also at 360 px', h); await P.setViewportSize(K.PHONE); await P.waitForTimeout(300); }
    const none = await P.evaluate(async (me) => { const L = Object.values(DP.AU.pool).filter((p) => p.from === me || p.htd === me), was = L.map((p) => [p, p.from, p.htd]); L.forEach((p) => { p.from = p.htd = null; }); location.hash = '#/auction-room?s=bids'; await new Promise((f) => setTimeout(f, 500)); location.hash = '#/auction-room?s=nom'; await new Promise((f) => setTimeout(f, 900)); const o = { b: !!document.querySelector('[data-nomp=Y]'), li: document.querySelectorAll('#aur-nom .aur-pl li').length }; was.forEach((x) => { x[0].from = x[1]; x[0].htd = x[2]; }); return o; }, me);
    ok(!none.b && none.li > 0, at + 'none of your own left: no such button, and the whole list is back', none);

    // ---- nothing warns about the practice's own numbers
    await K.go(P, 'auction-admin'); let t = await P.innerText('#main'); ok(!/contract calls? you didn't make/.test(t), at + 'and none about calls nobody was asked to make'); ok(!/Many players can be up/.test(t), at + 'the Commissioner page has no warning about the players up');
    await P.evaluate(() => DP.AU.act({ type: 'cm.settings', patch: { openSecs: 300 } })); await P.waitForTimeout(700); ok(!/Many players can be up/.test(await P.innerText('#main')), at + 'nor after a change of the clocks');
    await P.evaluate(() => DP.AU.act({ type: 'cm.settings', patch: { nomPerTeam: 3, openSecs: 120 } })); await P.waitForTimeout(700); ok(/Many players can be up/.test(await P.textContent('#main')), at + 'your own change to three a team is warned about');
    await P.evaluate(() => DP.AU.act({ type: 'cm.settings', patch: { nomPerTeam: 2 } }));

    // ---- the number boxes: a tap takes all of what's in one, a second tap puts the cursor there, and a redraw meanwhile adds nothing
    const say = () => P.evaluate(() => { const e = document.activeElement; return { v: e.value, one: e.type === 'number' ? null : e.selectionStart === e.selectionEnd }; });
    const press = async (sel) => { const e = P.locator(sel + ':visible').first(); await e.scrollIntoViewIfNeeded(); if (phone) await e.tap(); else await e.click(); await P.waitForTimeout(130); };
    await P.evaluate(() => { window.__sel = []; for (const k of ['select', 'setSelectionRange']) { const f = HTMLInputElement.prototype[k]; HTMLInputElement.prototype[k] = function () { window.__sel.push(k + ' ' + (new Error().stack || '').split('\n').slice(2, 4).map((x) => x.replace(/^.*\/|\)$/g, '')).join(' < ')); return f.apply(this, arguments); }; } });
    const box = async (sel, what) => {
      await press(sel); const was = (await say()).v; await P.keyboard.type('7'); const a = (await say()).v; await P.waitForTimeout(450); await P.evaluate(() => { window.__sel = []; }); await press(sel); const b = await say(), why = await P.evaluate(() => window.__sel); await P.evaluate(() => DP.AU.h.emit()); await P.waitForTimeout(60); await P.keyboard.type('5'); const c = (await say()).v;
      ok(was !== '' && a === '7' && b.one !== false && /^(75|57)$/.test(c), at + what + ': a tap and a 7 make it 7, not ' + was + '7, and a second tap only moves the cursor', { was, a, b, c, why });
    };
    const cmA = (a) => P.evaluate((a) => DP.AU.act(a).then((r) => r.err || ''), a), shut = async () => { await P.keyboard.press('Escape'); await P.waitForTimeout(300); };
    const up = (k) => P.evaluate(async ([k, me]) => { const AU = DP.AU, est = (p) => (AU.P.pool[p.id] || {}).v || 0, T = AU.v.teams.map((x) => x.t).filter((t) => t !== me); for (let i = 0; i < 40 && AU.v.lots.length < k; i++) { const S = AU.state(), L = Object.values(AU.pool).filter((p) => DPA.available(S, p.id) && p.htd !== me && est(p) > 150).sort((a, b) => est(b) - est(a)); await AU.act({ type: 'cm.nominate', team: T[i % T.length], pid: L[i % L.length].id, amt: 100 }); } return AU.v.lots.length; }, [k, me]);   // (players up without waiting for the computers to think of it)
    await up(3); await cmA({ type: 'cm.pause' }); const free = await P.evaluate(([me, V]) => { const S = DP.AU.state(), T = S.teams.filter((x) => x.t !== me)[0].t, L = Object.values(DP.AU.pool).filter((p) => DPA.available(S, p.id)).sort((a, b) => (V[a.id] || 0) - (V[b.id] || 0)); return { t: T, ids: L.slice(0, 4).map((p) => p.id), own: L.filter((p) => p.htd === me).map((p) => p.id)[0] }; }, [me, require('./auction_bots').prices()]);
    await cmA({ type: 'cm.assign', team: free.t, pid: free.ids[0], amt: 400 }); await K.go(P, 'auction-admin');
    await P.click('[data-cm=clocks]'); await P.waitForSelector('#aur-ckf'); await P.waitForTimeout(300);
    if (!phone) { const f = await P.evaluate(() => { const e = document.activeElement; return [e.name, e.value.slice(e.selectionStart, e.selectionEnd) === e.value]; }); ok(f.join() === 'openH,true', at + 'the clocks open with the first box ready to type in', f); }
    await box('#aur-ckf [name=openH]', 'the clocks'); await shut();
    if (phone) for (const w of [390, 320]) { await P.setViewportSize({ width: w, height: 844 }); await P.locator('[data-tcap]').first().click(); await P.waitForSelector('#aur-capf'); await P.waitForTimeout(300); const c = await P.evaluate(() => { const b = document.querySelector('#aur-capf .tbl-wrap'), r = b.getBoundingClientRect(), i = [...b.querySelectorAll('[data-ccom]')]; return [i.length, b.scrollWidth - b.clientWidth, Math.max(...i.map((e) => Math.round(e.getBoundingClientRect().right - r.right)))]; }); ok(c[0] > 1 && c[1] <= 1 && c[2] <= 0, at + 'a cap sheet has "On the books" on a ' + w + ' px screen too', c); if (w === 390) await shot('capsheet'); await shut(); }
    if (phone) { await P.setViewportSize({ width: 390, height: 844 }); await P.waitForTimeout(300); }
    else await K.jumps(P, ok, at + 'as the commissioner with a team');
    await P.click('[data-fixs]'); await P.waitForSelector('#aur-fxa'); await P.waitForTimeout(300); await box('#aur-fxa', 'the price of a sale'); await shut();
    await box('[data-tb]', 'a budget'); await box('[data-ts]', 'open spots'); await box('[data-tk]', 'nominations');
    await P.evaluate(() => { document.querySelector('#aur-setd').open = true; }); await box('#aur-setd [name=minBid]', 'the lowest bid'); await K.go(P, 'auction-room?s=nom');
    await P.evaluate((id) => DP.AU.act({ type: 'max', pid: id, amt: 300 }), free.ids[1]); await P.evaluate((id) => DP.AU.h.nominateModal(id), free.own); await P.waitForSelector('#aur-nb'); await P.waitForTimeout(200); await box('#aur-nb', 'the opening bid');
    const cap = await P.evaluate(([me, id]) => { const S = DP.AU.state(), c = DPA.capFor(S, me, id), f = DPA.fmtM; return { t: document.querySelector('#aur-ncap').innerText, want: f(c) + ' on him (you\'d pay ' + f(DPA.payFor(S, me, id, c)) + ', after your 10% discount)', top: f(DPA.capFor(S, me, '')), pay: f(DPA.payFor(S, me, id, c)) }; }, [me, free.own]);
    ok(cap.t === cap.want && cap.pay === cap.top, at + 'on your own player the box says why it is more than the top of the page: ' + cap.t, cap); await shot('own-limit'); await shut();
    await P.evaluate((id) => DP.AU.h.maxModal(id), free.ids[1]); await P.waitForSelector('#aur-mx'); await P.waitForTimeout(200); await box('#aur-mx', 'a private max'); await shut();
    // ---- a max over your limit, an undone bid's history, a sale entered by hand
    const L0 = await P.evaluate((me) => { const v = DP.AU.v, S = DP.AU.state(); return v.lots.filter((l) => l.by !== me && DPA.capFor(S, me, l.pid) > l.bid + 100).map((l) => ({ id: l.id, pid: l.pid }))[0]; }, me);
    await cmA({ type: 'cm.resume', minSecs: 60 }); const e6 = await cmA({ type: 'max', pid: L0.pid, amt: 6000 }); await cmA({ type: 'cm.pause' }); await K.go(P, 'auction-room'); await P.waitForTimeout(500);
    const rs = () => P.evaluate(() => [...document.querySelectorAll('#aur-bar .callout a')].filter((e) => e.offsetHeight && e.getAttribute('href') === '#/auction-admin').length); const r1 = await rs(); await K.go(P, 'auction-admin'); const r2 = await rs(); await K.go(P, 'auction-room'); await P.waitForTimeout(500); ok(r1 === 1 && r2 === 0, at + 'paused: the room links to the page with Resume, that page itself doesn\'t', [r1, r2]);
    t = (await P.innerText('.aur-lot[data-l="' + L0.id + '"]')).replace(/\s+/g, ' '); if (!phone) { await RK.open(P, L0.id); t += ' ' + await P.innerText('#aur-bmh'); }
    ok(!e6 && /You lead/.test(t) && /Your max(: | is )\$60\.0M \(bids up to your limit, \$[\d.]+M now\)/.test(t), at + 'a max over your limit says where it stops', [e6, t]); await shot('max');
    if (!phone) await shut(); await cmA({ type: 'cm.undo', lot: L0.id }); if (phone) { await P.click('.aur-lot[data-l="' + L0.id + '"] [data-hist]'); await P.waitForSelector('#modal-bg.open table'); } else await RK.open(P, L0.id);
    t = await P.innerText('#modal-body'); ok((phone ? /leads again: the commissioner undid the last bid/ : /\(undone\)/).test(t), at + 'the bid history says who undid a bid', t.slice(-300)); await shut();
    await K.go(P, 'auction-admin'); await P.fill('#aur-aq', await P.evaluate((id) => DP.AU.pool[id].n, free.ids[2])); await P.waitForFunction((id) => [...document.querySelectorAll('#aur-assign [name=pid] option')].some((o) => o.value === id), free.ids[2]); await P.selectOption('#aur-assign [name=pid]', free.ids[2]); await P.selectOption('#aur-assign [name=team]', free.t); await P.fill('#aur-assign [name=amt]', '1');
    await P.click('#aur-assign button.primary'); await P.waitForFunction((id) => DP.AU.v.done.some((d) => d.pid === id), free.ids[2]); await P.waitForTimeout(300); const f0 = await P.evaluate(() => [...document.querySelectorAll('#aur-assign input, #aur-assign select')].map((e) => (e.type === 'checkbox' ? e.checked : e.value))); ok(f0.join() === ',,,,sell,false,', at + 'a sale entered by hand leaves the form empty', f0);
    if (phone) { await P.evaluate(() => scrollTo(0, 0)); await P.waitForTimeout(200); await P.tap('[data-cjump=aur-assign]'); await P.waitForTimeout(900); } else { await P.evaluate(() => document.querySelector('#aur-assign').closest('.card').scrollIntoView()); await P.waitForTimeout(300); }
    const hd = await P.evaluate(() => { const c = document.querySelector('#aur-assign').closest('.card').querySelector('h2').getBoundingClientRect(), m = document.querySelector('#aur-bar .aur-me').getBoundingClientRect(); return [Math.round(c.top), Math.round(m.bottom), innerHeight]; }); ok(hd[0] >= hd[1] - 1 && hd[0] < hd[2] / 2, at + '"Enter a sale" lands under the line at the top, not behind it', hd); await cmA({ type: 'cm.resume', minSecs: 30 });

    // ---- the board before Full screen, one or two up: nothing sticks out of its card
    if (!phone) for (const k of [2, 1]) { await cmA({ type: 'cm.pause' }); await P.evaluate(async (k) => { for (const l of DP.AU.v.lots.slice(k)) await DP.AU.act({ type: 'cm.void', lot: l.id }); }, k); await K.go(P, 'auction-board'); await P.waitForTimeout(400); const o = await P.evaluate(() => [...document.querySelectorAll('.bd-lot')].map((c) => { const r = c.getBoundingClientRect(); return [...c.querySelectorAll('*')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > r.right + 1).map((e) => e.className || e.tagName)[0] || ''; })); ok(o.length === k && !o.join(''), at + 'the board with ' + k + ' up keeps everything inside its cards', o); await shot('board' + k); }
    if (!phone) await cmA({ type: 'cm.resume', minSecs: 30 });

    // ---- out of sight
    await K.go(P, 'auction-room'); ok(await up(4) >= 4, at + 'players up, the clocks running');
    let a = await now(); await hide(true); await P.waitForTimeout(1500); await hide(false); await P.waitForTimeout(700); ok(!(await now()).away && !(await line()), at + 'a second away changes nothing');
    a = await now(); await hide(true); await P.waitForTimeout(5500); let b = await now(); await P.waitForTimeout(3500); let c = await now();
    ok(b.away && c.log === b.log && b.bids === a.bids && c.bids === a.bids && b.log === a.log + 1, at + 'out of sight for more than a moment it pauses, and no computer bids', [a, b, c]);
    ok(a.left.every((x, i) => Math.abs(x - b.left[i]) <= 1), at + 'every clock stands where it was', [a.left, b.left]);
    await hide(false); await P.waitForTimeout(600); await P.evaluate(() => scrollTo(0, 500)); await P.waitForTimeout(400); let l = await line();
    ok(l && /^Paused while you were away\./.test(l.t) && l.b === 'Go on' && l.n === 1 && l.inside && l.tall >= (phone ? 38 : 28), at + 'back again the line at the top says so, with one button, also further down the page', l); await shot('away');
    const other = await P.evaluate(() => [document.querySelector('#toasts, .toasts') ? document.querySelector('#toasts, .toasts').innerText : '', /commissioner (has paused|resumes)|Paused automatically/.test(document.querySelector('#main').innerText)]); ok(!/paused/i.test(other[0]) && !other[1], at + 'and nothing else speaks of a pause by the commissioner', other);
    await P.click('[data-goon]'); await P.waitForFunction(() => !DP.AU.v.paused, null, { timeout: 5000 }); ok(!(await line()) && (await now()).left.every((x) => x >= 15), at + 'Go on: it runs again, without a question, and no player goes in a second', (await now()).left);
    await P.waitForFunction((k) => DP.AU.P.log.length > k, (await now()).log, { timeout: 40000 }); ok(true, at + 'and the computers bid on');

    // ---- another page of the site
    a = await now(); await P.evaluate(() => { location.hash = '#/players'; }); await P.waitForTimeout(7000); b = await now(); await P.waitForTimeout(3000); c = await now();
    ok(b.away && b.bids === a.bids && c.log === b.log, at + 'on another page of the site it waits too', [a, b, c]);
    await K.go(P, 'auction-room'); l = await line(); ok(l && l.b === 'Go on', at + '... and says so back in the room', l); await P.click('[data-goon]'); await P.waitForFunction(() => !DP.AU.v.paused);

    // ---- closed, and opened again a good while later
    await P.evaluate(() => { window.dispatchEvent(new Event('pagehide')); }); a = await now();
    await P.evaluate(() => { const k = Object.keys(localStorage).find((x) => /aur_practice$/.test(x)), s = localStorage.getItem(k), back = 9 * 60e3, o = JSON.parse(s), shift = (x) => { if (x && typeof x === 'object') Object.keys(x).forEach((q) => { if (typeof x[q] === 'number' && x[q] > 1.5e12 && x[q] < 4e12) x[q] -= back; else shift(x[q]); }); }; shift(o); Storage.prototype.setItem.call(localStorage, k, JSON.stringify(o)); const set = Storage.prototype.setItem; Storage.prototype.setItem = function (q, x) { if (q !== k) set.call(this, q, x); }; });
    await P.reload(); await P.waitForFunction(() => window.DP && DP.AU && DP.AU.v, null, { timeout: 20000 }); await P.waitForTimeout(900); b = await now(); l = await line();
    ok(b.away && l && b.sold === a.sold && b.bids === a.bids && a.left.every((x, i) => Math.abs(x - b.left[i]) <= 2), at + 'closed for nine minutes: not a bid and not a sale meanwhile, and it says so', [a, b, l]);
    await K.go(P, 'auction-admin'); await P.waitForTimeout(400); l = await line(); ok(l && l.b === 'Go on', at + 'the same line on the Commissioner page'); await shot('away-admin');
    await P.click('[data-goon]'); await P.waitForFunction(() => !DP.AU.v.paused);
    await P.evaluate(() => DP.AU.act({ type: 'cm.pause' })); await P.waitForTimeout(500); ok(!(await line()), at + 'a pause of your own stays the commissioner\'s'); await hide(true); await P.waitForTimeout(5000); await hide(false); await P.waitForTimeout(400); ok(!(await line()), at + 'also after a look elsewhere');

    // ---- the same practice auction in a second tab: the first one, coming back from another page, doesn't put its older one over it
    if (!phone) {
      await K.go(P, 'standings'); const Q = await S.ctx.newPage(), made = (p) => p.evaluate(() => [DP.AU.P.log.length, JSON.parse(localStorage.getItem(Object.keys(localStorage).find((x) => /aur_practice$/.test(x)))).log.length]); await Q.goto(P.url().split('#')[0] + '#/auction-room'); await Q.waitForFunction(() => window.DP && DP.AU && DP.AU.v, null, { timeout: 20000 });
      await Q.evaluate(async () => { for (const x of ['one', 'two', 'three']) await DP.AU.act({ type: 'chat', text: 'From the second tab ' + x }); }); await Q.waitForTimeout(1200); const q1 = await made(Q), p0 = await made(P);
      await P.bringToFront(); await K.go(P, 'auction-room'); await P.waitForTimeout(500); const p1 = await made(P); await P.reload(); await P.waitForFunction(() => window.DP && DP.AU && DP.AU.v, null, { timeout: 20000 }); const p2 = await made(P);
      ok(q1[0] >= p0[0] + 3 && p1.concat(p2).every((x) => x >= q1[0]), at + 'played on in a second tab: the first one goes on from there', [p0, q1, p1, p2]); await Q.close();
      // ---- two windows side by side, both in sight: one auction, not two that overwrite each other. A move in either counts in both, and the one that is left goes on
      await P.evaluate(() => DP.AU.practice(DP.AU.conn.me.t, { each: 3, openSecs: 300, ahead: 60 })); await K.go(P, 'auction-room'); const R2 = await S.ctx.newPage(); await R2.goto(P.url().split('#')[0] + '#/auction-room'); await R2.waitForFunction(() => window.DP && DP.AU && DP.AU.v, null, { timeout: 20000 });
      const log = (p) => p.evaluate(() => DP.AU.P.log.map((e) => [e.s, e.at, e.k, e.t, e.pid, e.amt].join(' '))), same = async () => { for (let i = 0; i < 30; i++) { const [a, b] = await Promise.all([log(P), log(R2)]); if (a.join() === b.join()) return a.length; await P.waitForTimeout(100); } const [a, b] = await Promise.all([log(P), log(R2)]); return 'not the same: ' + a.length + ' and ' + b.length + ' lines, from ' + a.findIndex((x, i) => x !== b[i]); };
      const len = [await same()]; for (let i = 0; i < 4; i++) { await P.waitForTimeout(3000); len.push(await same()); }
      ok(len.every((x) => typeof x === 'number') && len[4] > len[0], at + 'two windows side by side show one auction, and it goes on', len);
      const say = async (p, text) => { await p.evaluate((x) => DP.AU.act({ type: 'chat', text: x }), text); const n = await same(), has = await Promise.all([P, R2].map((q) => q.evaluate((x) => DP.AU.P.log.filter((e) => e.x === x).length, text))); return [n, has.join()]; };
      const said = []; for (let i = 0; i < 3; i++) { said.push(await say(P, 'left ' + i)); said.push(await say(R2, 'right ' + i)); } ok(said.every((x) => typeof x[0] === 'number' && x[1] === '1,1'), at + 'a move in either of them counts once, in both', said);
      await P.waitForTimeout(1500); await R2.reload(); await R2.waitForFunction(() => window.DP && DP.AU && DP.AU.v, null, { timeout: 20000 }); const re = [await same(), await R2.evaluate(() => !!DP.AU.v.paused)]; ok(typeof re[0] === 'number' && !re[1], at + 'one of them reloaded: the same auction, not paused', re);
      await R2.evaluate(() => DP.AU.act({ type: 'chat', text: 'mine now' })); await P.waitForTimeout(800); const n1 = (await log(P)).length; await R2.close(); await P.waitForTimeout(9000); const n2 = [(await log(P)).length, await P.evaluate(() => !!DP.AU.v.paused)]; ok(n2[0] > n1 && !n2[1], at + 'the one that ran it is shut: the other one goes on', [n1, n2]);
    }

    // ---- sold out: the results, and every page of the room read for words of the workshop
    const sold = await P.evaluate(async () => { const AU = DP.AU, V = {}, act = (x) => AU.act(x), T = AU.v.teams.map((x) => x.t), ids = Object.keys(AU.pool).filter((p) => DPA.available(AU.state(), p)).sort((x, y) => (AU.P.pool[y].v || 0) - (AU.P.pool[x].v || 0)); ids.forEach((p) => { V[p] = AU.P.pool[p].v || 0; }); let k = 0; for (let i = 0; i < 40; i++) for (let j = 0; j < T.length; j++) if (((await act({ type: 'cm.assign', team: T[(i * 5 + j) % T.length], pid: ids[i], amt: Math.max(100, V[ids[i]]) })) || {}).ok) { k++; break; } return k; });
    const read = async (when) => { for (const h of ['auction-room', 'auction-room?s=nom', 'auction-room?s=team', 'auction-room?s=chat', 'auction-teams', 'auction-plan', 'auction-market', 'auction-board', 'auction-results', 'auction-recap', 'auction-log', 'auction-rules', 'auction-admin', 'auction-calls', LINK]) { await K.go(P, h); await P.waitForTimeout(150); const w = await P.evaluate((re) => { document.querySelectorAll('#main details').forEach((d) => { d.open = true; }); const e = document.querySelector('#main'), t = e.innerText + ' ' + [...e.querySelectorAll('[title]')].map((x) => x.title).join(' '), m = new RegExp('.{0,50}(' + re + ').{0,30}', 'i').exec(t); return m ? m[0] : ''; }, FILES.source); if (w) ok(false, at + when + ', ' + h + ': a file name or the site\'s folders', w); } };
    await read('while it runs'); await P.evaluate(async () => { for (const l of DP.AU.v.lots.slice()) await DP.AU.act({ type: 'cm.void', lot: l.id }); await DP.AU.act({ type: 'cm.end' }); }); await read('once it is over'); ok(sold > 25, at + 'every page of the room read, running and over (' + sold + ' sales): no file names, no folders');
    await K.go(P, 'auction-results'); await P.waitForTimeout(500); t = await P.innerText('#main');
    ok(/A practice auction: these sales are made up\./.test(t) && /Leave Fantrax as it is/.test(t) && /After a real auction each contract is typed in there by hand/.test(t) && !/Keep this auction/.test(t), at + 'the results say they are made up and Fantrax stays as it is'); await P.evaluate(() => scrollTo(0, 0)); await shot('results');
    await P.evaluate(() => document.querySelector('#aur-ent').scrollIntoView()); await P.waitForTimeout(300); await shot('entries');
    await P.click('[data-nsheet=check]'); await P.waitForSelector('#modal-bg.open [data-nsheet=get]'); t = await P.innerText('#modal-body'); ok(/the sales in this file are made up/.test(t) && !FILES.test(t) && !/new season's folder/.test(t), at + 'so does the contract sheet', t.slice(0, 500)); await shot('sheet');
    // ---- a second round, contract calls first (the commissioner's PDF, page 4), and what a commissioner on a phone stumbled over
    if (phone) {
      await shut(); await K.go(P, LINK); await P.check('#aur-pf input[type=checkbox] >> nth=0'); await P.click('#aur-pf button'); await P.waitForFunction(() => /auction-calls/.test(location.hash) && DP.AU.v && DP.AU.v.status === 'setup', null, { timeout: 15000 });
      await P.click('[data-cx=start]'); await P.waitForFunction(() => DP.AU.v.status === 'live'); ok(await P.waitForFunction(() => /auction-room/.test(location.hash), null, { timeout: 4000 }).then(() => true, () => false), at + 'opened from Contract calls, it goes to the room, where the players are');
      // a max over the leader's own max: the leader's answer is written first, but it's the other team's bid that is undone
      await P.evaluate(() => { window.__asks = []; const f = DP.ui.ask; DP.ui.ask = function (m) { window.__asks.push(m); return f.apply(this, arguments); }; });
      const L1 = await P.evaluate(async () => {
        const AU = DP.AU, me = AU.me().t, T = AU.v.teams.filter((x) => x.t !== me && x.money > 2500 && x.spotsLeft > 3).map((x) => x.t), cm = (a) => AU.act(a), by = (t, a) => DPA.apply(AU.P, { at: Date.now(), by: { t }, a }), z = () => new Promise((f) => setTimeout(f, 20));
        const ids = Object.values(AU.pool).filter((p) => DPA.available(AU.state(), p.id) && !p.htd).sort((a, b) => (AU.P.pool[b.id].v || 0) - (AU.P.pool[a.id].v || 0)).map((p) => p.id), nm = (t) => AU.v.teams.find((x) => x.t === t).name;
        await cm({ type: 'cm.nominate', team: T[0], pid: ids[0], amt: 100 }); await z(); by(T[1], { type: 'max', pid: ids[0], amt: 590 }); await z(); by(T[2], { type: 'max', pid: ids[0], amt: 700 }); await z();
        await cm({ type: 'cm.nominate', team: me, pid: ids[1], amt: 100 }); await cm({ type: 'max', pid: ids[1], amt: 500 }); await z(); by(T[0], { type: 'bid', lot: AU.P.lots.find((l) => l.pid === ids[1]).id, amt: 200 }); await cm({ type: 'cm.pause' });
        return { id: AU.v.lots.find((l) => l.pid === ids[0]).id, was: nm(T[1]), top: nm(T[2]), mine: AU.v.lots.find((l) => l.pid === ids[1]).by === me, back: (DP.AU.tryHtml(AU.v), DP.U.store.get('aur_tried', {}).back) };
      });
      ok(L1.mine && !L1.back, at + 'a max that answered at once isn\'t "Get outbid, then bid again"', L1);
      await K.go(P, 'auction-admin'); await P.tap('[data-undo="' + L1.id + '"]'); await P.waitForFunction((id) => DP.AU.v.lots.find((l) => l.id === id).bid === 110, L1.id); const q = await P.evaluate(() => window.__asks[0]);
      ok(q.startsWith('Undo ' + L1.top) && /\$6\.0M bid/.test(q) && q.includes('answered it goes too (' + L1.was + ', $5.9M)'), at + 'the undo question names the team whose bid it was, not the max that answered it', q);
      const wide = (sel) => P.evaluate((s) => { const w = document.querySelector(s); return w.scrollWidth - w.clientWidth; }, sel); await K.go(P, 'auction-room'); await P.tap('.aur-lot[data-l="' + L1.id + '"] [data-hist]'); await P.waitForSelector('#modal-bg.open table'); await P.waitForTimeout(300);
      const w1 = await wide('#modal-body .tbl-wrap'); ok(w1 <= 1, at + 'with an undone bid the history still fits, its last column too', w1); await shot('history'); await shut();
      // a sale entered by hand says what went in; the list to type into Fantrax has the years on the screen
      const s1 = await P.evaluate(() => { const S = DP.AU.state(), p = Object.values(DP.AU.pool).filter((x) => DPA.available(S, x.id) && DP.AU.P.pool[x.id].v > 150 && DP.AU.P.pool[x.id].v < 400).sort((a, b) => b.n.length - a.n.length)[0], x = DP.AU.v.teams.filter((y) => y.money > 1500 && y.spotsLeft > 1)[0]; return { id: p.id, n: p.n, t: x.t, team: x.name }; });
      await K.go(P, 'auction-admin'); await P.fill('#aur-aq', s1.n); await P.waitForFunction((id) => document.querySelector('#aur-assign [name=pid]').value === id, s1.id); await P.selectOption('#aur-assign [name=team]', s1.t); await P.fill('#aur-assign [name=amt]', '2.5'); await P.tap('#aur-assign button.primary'); await P.waitForFunction((id) => DP.AU.v.done.some((d) => d.pid === id), s1.id);
      t = await P.innerText('#toast'); ok(t.includes('Sale entered: ' + s1.n + ', ' + s1.team + ', $2.5M'), at + 'a sale entered by hand says who went where, and for how much', t);
      await K.go(P, 'auction-log'); await P.waitForTimeout(300); t = (await P.innerText('#aur-lt')).match(/(\d+) commissioner changes?/); const own = await P.evaluate(() => DP.AU.log.filter((e) => e.cm && /^(start|pause|resume|set)$/.test(e.k)).length); ok(t && +t[1] === own, at + 'Every bid counts what the commissioner changed, not every contract call', [t && t[1], own]);
      await P.evaluate(async () => { for (const l of DP.AU.v.lots.slice()) await DP.AU.act({ type: 'cm.void', lot: l.id }); await DP.AU.act({ type: 'cm.end' }); }); await K.go(P, 'auction-results'); await P.waitForSelector('#aur-ent details'); await P.evaluate((x) => { document.querySelector('#aur-ent [data-entt="' + x + '"]').open = true; }, s1.t); await P.waitForTimeout(300);
      const w2 = await wide('#aur-ent details[open] .tbl-wrap'), hd2 = await P.innerText('#aur-ent details[open] thead'); ok(w2 <= 1 && /Entered/.test(hd2) && /Years/.test(hd2), at + '"Enter on Fantrax" shows the years without a sideways scroll', [w2, hd2]); await P.evaluate(() => document.querySelector('#aur-ent').scrollIntoView()); await shot('entries2');
    }
    ok(!S.errs.length, at + 'no errors in the console', S.errs); await S.ctx.close();
  }
  await browser.close(); console.log(fails ? fails + ' of ' + n + ' failed' : 'all ' + n + ' passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
