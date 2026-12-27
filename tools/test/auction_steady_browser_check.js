// node tools/test/auction_steady_browser_check.js   (needs Playwright; PORT=8841 by default)
// Nothing moves, closes or gets lost under a manager's hands while the auction goes on: the page and its lists stay where
// they were scrolled to when a rival bids, boxes being typed in are the same boxes afterwards, an answer that comes late
// doesn't close another dialog, the practice room gives the sign-in back, a password half typed stays, the setup form keeps every kind of change, a bid
// from a player's card asks and answers like the room's own, and the commissioner's minutes are read as typed.
const onAsk = require('./ask_kit');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '../..'), SP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dp-auction-steady-'));
const SHOTS = process.env.SHOTS_DIR || SP, DIR = path.join(SP, 'data'); fs.mkdirSync(DIR);
const PORT = +process.env.PORT || 8841, URL0 = 'http://localhost:' + PORT;
let pass = 0, fail = 0, proc = null;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const srv = proc = spawn('node', [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '200'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 300 && !/SETUP KEY: (\S+)/.test(out); i++) await wait(100);
  if (!/SETUP KEY: /.test(out)) throw new Error('the auction server did not start: ' + (out.slice(-500) || 'it said nothing in 30 seconds'));
  const key = /SETUP KEY: (\S+)/.exec(out)[1], browser = await chromium.launch(), errs = [], asked = [];
  const mk = async (name, o) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 1366, height: 800 }, serviceWorkers: 'block' }, o || {})), pg = await ctx.newPage(); pg.setDefaultTimeout(12000);
    pg.on('console', (m) => { if (m.type() === 'error' && !/live-data/.test(m.location().url) && !/status of 40\d/.test(m.text())) errs.push(name + ': ' + m.text()); });
    pg.on('pageerror', (e) => errs.push(name + ' pageerror: ' + e.message));
    onAsk(pg, (d) => { asked.push(d.message()); if (pg._hold) { pg._hold = 0; pg._held = d; return; } if (pg._no) { pg._no = 0; d.dismiss(); } else d.accept(pg._say === undefined ? d.defaultValue() : pg._say); });
    await pg.addInitScript(() => { window.__t = []; new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { const e = n.nodeType === 1 ? n : n.parentElement; if (e && e.closest && e.closest('#toast, .toast, .toasts')) window.__t.push(e.textContent); }))).observe(document, { childList: true, subtree: true }); });
    return pg;
  };
  const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  const go = async (pg, r, sel) => { await pg.evaluate((x) => { location.hash = '#/' + x; }, r); await pg.waitForSelector(sel, { state: 'attached' }); };
  const until = (pg, fn, arg, ms) => pg.waitForFunction(fn, arg, { timeout: ms || 6000 }).then(() => true, () => false);
  const act = (pg, a) => pg.evaluate((x) => DP.AU.act(x), a);
  const toasts = (pg) => pg.evaluate(() => window.__t.splice(0));
  const shot = (pg, n) => pg.screenshot({ path: path.join(SHOTS, n + '.png') });

  // ================================================================ the setup form
  const cm = await mk('cm');
  const form = async () => { await go(cm, 'auction-setup?setup=1', '#aur-sf'); await cm.waitForFunction(() => document.querySelector('#aur-surl').value); await cm.evaluate(() => document.querySelectorAll('#aur-sf details').forEach((d) => { d.open = true; })); };
  const val = (n) => cm.evaluate((x) => document.querySelector('#aur-sf').elements[x].value, n);
  await cm.goto(URL0 + '/#/auction-setup?setup=1'); await form();
  const real0 = { name: await val('name'), open: await val('openH') };
  await cm.fill('#aur-sf [name=name]', 'The Big One'); await cm.fill('#aur-sf [name=openH]', '7');
  await cm.check('#aur-sf [name=why][value=test]'); const t1 = [await val('name'), await val('openH') + await val('openHU')];
  await cm.fill('#aur-sf [name=name]', 'Tuesday test');
  await cm.check('#aur-sf [name=why][value=real]'); const t2 = [await val('name'), await val('openH') + await val('openHU')];
  await cm.check('#aur-sf [name=why][value=test]'); const t3 = await val('name');
  ok(t1[0] === 'Test auction' && t2[0] === 'The Big One' && t2[1] === '7h' && t3 === 'Tuesday test', 'setup: a look at "A test" and back gives the name and the clocks typed for each: ' + JSON.stringify([real0, t1, t2, t3]));
  await cm.check('#aur-sf [name=why][value=real]');
  // a cap typed, and the page left before the box was: the budgets still follow it
  const bud = () => cm.$eval('#aur-sf [data-sb]', (i) => +i.value), b0 = await bud(), c0 = +await val('cap0');
  await cm.fill('#aur-sf [name=cap0]', String(c0 + 2)); await wait(50);
  await cm.reload(); await form(); const b1 = await bud(), c1 = +await val('cap0');
  ok(Math.abs(c1 - c0 - 2) < 0.001 && Math.abs(b1 - b0 - 2) < 0.001, `setup: a cap typed just before leaving the page still moves the budgets (${b0} -> ${b1}, cap ${c0} -> ${c1})`);
  // a budget typed by hand, then newer rosters
  await cm.locator('#aur-sf [data-sb]').nth(1).fill('50'); await cm.locator('#aur-sf [data-ss]').nth(1).fill('9'); await wait(50);
  await cm.evaluate(() => { location.hash = '#/standings'; }); await cm.waitForFunction(() => !document.querySelector('#aur-sf')); await wait(100);
  await cm.evaluate(() => { const k = Object.keys(localStorage).find((x) => /aur_form$/.test(x)), d = JSON.parse(localStorage[k]); d.at = 'yesterday'; localStorage[k] = JSON.stringify(d); });
  await form();
  const n2 = await cm.evaluate(() => ({ b: document.querySelectorAll('#aur-sf [data-sb]')[1].value, s: document.querySelectorAll('#aur-sf [data-ss]')[1].value, say: document.querySelector('.aur-kept').innerText }));
  ok(+n2.b === 50 && n2.s === '9' && /rosters are newer now/.test(n2.say) && /\(5 fields\)/.test(n2.say), 'setup: after newer rosters a budget and open spots typed by hand are still there, and it says so: ' + JSON.stringify(n2));
  await cm.locator('.aur-kept').scrollIntoViewIfNeeded(); await shot(cm, 'setup-kept'); await cm.setViewportSize({ width: 390, height: 844 }); await wait(200); await shot(cm, 'setup-kept-phone'); await cm.setViewportSize({ width: 1366, height: 800 }); await cm.click('[data-si=formnew]');
  await cm.evaluate(() => document.querySelectorAll('#aur-sf details').forEach((d) => { d.open = true; })); await cm.uncheck('#aur-scalls');
  await cm.fill('#aur-skey', key); await cm.fill('#aur-scp', 'commish-pass-1'); await cm.click('#aur-sf button.btn.primary'); await cm.waitForSelector('.aur-pw');
  const pws = await cm.$$eval('#modal-body tr', (rs) => rs.map((r) => [r.cells[0].textContent.trim(), r.cells[1].textContent.trim()]));
  await cm.click('text=Done'); await cm.waitForFunction(() => /auction-admin/.test(location.hash));
  await act(cm, { type: 'cm.settings', patch: { sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' }, openSecs: 7200, extSecs: 3600, nomPerTeam: 9, futureCap: 'off' } });
  // the sign-in's boxes while the page draws itself again: a view-only device whose manager is typing the team's password when the auction opens by itself
  { const at = Date.now() + 14000; await act(cm, { type: 'cm.settings', patch: { startAt: at }, force: true });
    const wl = await cm.evaluate(() => DP.AU.h.api('POST', '/api/watch-link', {})), w = await mk('watch'), boxes = () => w.evaluate(() => { const v = (id) => document.getElementById(id), l = v('aur-lt'); return [l.value, v('aur-lp').value, v('aur-lp').type, v('aur-lshow').checked, v('aur-lpn').textContent].join('|'); });
    await w.goto(URL0 + '/#/auction-setup?server=' + encodeURIComponent(URL0) + '&watch=' + wl.key); await w.waitForFunction(() => window.DP && DP.AU && DP.AU.v, null, { timeout: 20000 }); await go(w, 'auction-setup', '#aur-lt');
    await w.selectOption('#aur-lt', '*commish*'); await w.click('#aur-lp'); await w.keyboard.type('half a pass'); await w.click('#aur-lshow'); await w.evaluate(() => { document.getElementById('aur-lf2')._was = 1; }); const b4 = await boxes(), early = Date.now() < at;
    const redrawn = await until(w, () => !document.getElementById('aur-lf2')._was, null, 25000), now = await boxes();
    ok(early && redrawn && now === b4 && /^\*commish\*\|half a pass\|text\|true\|The commissioner/.test(now), 'the auction opens while somebody is signing in: the team, the password and "Show it" stay: ' + JSON.stringify([early, redrawn, b4, now]));
    // ... but not into another server's form (the same one under its other name here): the password typed for this one stood in it
    await w.click('.aur-addr summary'); await w.fill('#aur-url', URL0.replace('localhost', '127.0.0.1')); await w.click('#aur-cf button'); await until(w, () => /127\.0/.test(document.getElementById('aur-url').defaultValue) && !!document.getElementById('aur-lp'), null, 10000);
    const else1 = await boxes(); ok(/^[^|*]*\|\|password\|false\|Its password/.test(else1), 'another server\'s address typed: its form is empty: ' + else1); await w.context().close(); }
  await act(cm, { type: 'cm.start', force: true }); await cm.waitForFunction(() => DP.AU.v.status === 'live');
  const st = await cm.evaluate((V) => ({ teams: DP.AU.v.teams.map((x) => [x.t, x.name, x.money]), pool: Object.values(DP.AU.pool).filter((p) => !p.out && V[p.id] < 900).sort((a, b) => V[b.id] - V[a.id]).slice(0, 24).map((p) => p.id) }), require('./auction_bots').prices());
  const rich = st.teams.slice().sort((a, b) => b[2] - a[2]), [T1, T2, T3] = rich.map((x) => x[0]), nameOf = (t) => st.teams.find((x) => x[0] === t)[1];
  for (const t of [T1, T2, T3]) await act(cm, { type: 'cm.team', team: t, budget: 9000, spots: 23, force: true });
  const login = async (t, o) => {
    const pg = await mk(t, o); await pg.goto(URL0 + '/#/auction-setup'); await pg.waitForSelector('#aur-lt');
    await pg.selectOption('#aur-lt', t); await pg.fill('#aur-lp', pws.find((x) => x[0] === nameOf(t))[1]); await pg.click('#aur-lf2 button'); await pg.waitForFunction(() => DP.AU.live === 'live'); return pg;
  };
  const [ph, dk, ot] = [await login(T1, PHONE), await login(T2), await login(T3)];
  for (let i = 0; i < 9; i++) for (const pg of [ph, dk, ot]) { const r = await act(pg, { type: 'nominate', pid: st.pool[i * 3 + [ph, dk, ot].indexOf(pg)], amt: 100 }); if (!r.ok && i < 3) console.log('    (nominate: ' + r.err + ')'); }
  const seq = (pg) => pg.evaluate(() => DP.AU.seq), caught = async (pg, n) => { await until(pg, (x) => DP.AU.seq >= x, n); await wait(250); };
  // a bid from the third team on a player it doesn't lead
  const rival = async (seen) => { const r = await ot.evaluate(async (me) => { const v = DP.AU.v, L = v.lots.filter((l) => l.by !== me)[0], r = await DP.AU.act({ type: 'bid', lot: L.id, pid: L.pid, amt: DPA.nextBid(DP.AU.state(), L) }); return r.ok ? '' : r.err; }, T3); if (r) console.log('    (rival bid: ' + r + ')'); await caught(seen, await seq(ot)); };

  // ================================================================ the page stays where it is
  for (const [pg, nm] of [[ph, 'phone'], [dk, 'computer']]) {
    const size = pg.viewportSize(); if (nm === 'computer') await pg.setViewportSize({ width: 1280, height: 640 });   // (a window low enough that the list scrolls in every browser's letters)
    await go(pg, 'auction-room', '.aur-lot'); await pg.waitForFunction(() => { const b = document.querySelector('.adr-scroll'); return !b || b.scrollHeight > b.clientHeight + 60; }, null, { timeout: 5000 }).catch(() => {}); await wait(300);
    // (scrolled down again until it stays there: a window that was just made smaller can still draw its room anew. WebKit tells a window behind another nothing about its scrolling)
    const went = await pg.evaluate(async () => {
      document.querySelector('.aur-lot button[data-star], .aur-lot button').focus(); const T = []; let was = null, held = 0;
      for (let i = 0; i < 20 && held < 3; i++) { const b = document.querySelector('.adr-scroll'), y = b ? b.scrollTop : scrollY; T.push(Math.round(y) + (b && was && b !== was ? ' new list' : '')); was = b; if (y > 50) held++; else { held = 0; if (b) { b.scrollTop = 1500; b.dispatchEvent(new Event('scroll')); } else window.scrollTo(0, 1500); } await new Promise((f) => setTimeout(f, 150)); }
      return T.join(' ');
    });
    // (a computer's players have a list of their own that scrolls)
    const at = () => pg.evaluate(() => { const b = document.querySelector('.adr-scroll'); return b ? b.scrollTop : scrollY; }), y0 = await at(); await rival(pg); const y1 = await at();
    ok(y0 > (nm === 'phone' ? 300 : 50) && Math.abs(y1 - y0) < 30, `${nm}: scrolled down from the button pressed last, a rival's bid doesn't pull the page back up (${y0} -> ${y1}${y0 ? '' : ', ' + JSON.stringify(await pg.evaluate(() => { const b = document.querySelector('.adr-scroll'); return b ? [b.scrollHeight, b.clientHeight, b.querySelectorAll('.adr-lot').length, innerWidth, innerHeight] : 'no list'; })) + ', ' + went})`);
    await pg.setViewportSize(size);
  }
  // lists that scroll inside the page (a finger's scroll is told to the page with the next picture; WebKit draws none for a window behind another, so it is told here)
  await dk.evaluate(() => window.scrollTo(0, 0));
  const chat = (n) => ot.evaluate(async (k) => { for (let i = 0; i < k; i++) await DP.AU.act({ type: 'chat', text: 'line ' + i }); }, n);
  await chat(3); for (let i = 0; i < 4; i++) await rival(dk);
  if (await dk.$('.adr-foot.folded')) await dk.click('#t-activity');
  const feed = await dk.evaluate(() => { const f = document.querySelector('#aur-feed'); f.scrollTop = 200; f.dispatchEvent(new Event('scroll')); return [f.scrollTop, f.scrollHeight, f.clientHeight]; });
  const topOf = () => dk.evaluate(() => { const f = document.querySelector('#aur-feed'), b = f.getBoundingClientRect(), li = [].find.call(f.querySelectorAll('ol.aur-feed > li'), (x) => x.getBoundingClientRect().bottom > b.top + 5); return [f.scrollTop, li.textContent.slice(0, 60)]; });
  const f0 = await topOf(); await rival(dk); const f1 = await topOf();
  ok(feed[0] > 50 && f0[1] === f1[1], 'the history under the players stays on the line being read when a new one comes in: ' + JSON.stringify([feed, f0, f1]));
  await go(ph, 'auction-teams', '.tbl-wrap'); await wait(300);
  const sx = await ph.evaluate(() => { const w = [].filter.call(document.querySelectorAll('#main .tbl-wrap'), (x) => x.scrollWidth > x.clientWidth + 60)[0]; if (!w) return -1; w.scrollLeft = 60; return w.scrollLeft; });
  await rival(ph);
  const sx1 = await ph.evaluate(() => { const w = [].filter.call(document.querySelectorAll('#main .tbl-wrap'), (x) => x.scrollWidth > x.clientWidth + 60)[0]; return w ? w.scrollLeft : -1; });
  ok(sx > 20 && sx1 === sx, `phone: a wide table swiped sideways stays there on the next bid (${sx} -> ${sx1})`);
  // the teams in the order of the heading tapped: the most money left first to begin with; it stays when a bid comes in, after a reload, and with the keyboard on it
  const byN = () => ph.evaluate(() => { const v = DP.AU.v, T = [...document.querySelectorAll('.aur-tsr tbody [data-team]')].map((b) => v.teams.find((x) => x.t === b.dataset.team)), h = [...document.querySelectorAll('.aur-tsr th')].find((x) => /ending$/.test(x.getAttribute('aria-sort'))), f = { money: (x) => -x.money, max: (x) => -Math.max(0, x.maxNow), spots: (x) => -x.spotsLeft, name: (x) => x.name.toLowerCase() }, k = h.querySelector('button').dataset.tsort, up = h.getAttribute('aria-sort') === (k === 'name' ? 'ascending' : 'descending');
    return k + (up ? '' : ' back') + ' ' + (T.length === v.teams.length && T.every((x, i) => !i || (up ? f[k](T[i - 1]) <= f[k](x) : f[k](T[i - 1]) >= f[k](x)))); });
  const od = [await byN()]; for (const k of ['max', 'name', 'spots']) { await ph.tap('[data-tsort=' + k + ']'); od.push(await byN()); } await rival(ph); od.push(await byN()); await ph.reload(); await ph.waitForSelector('.aur-tsr'); od.push(await byN());
  await ph.focus('[data-tsort=money]'); await ph.keyboard.press('Enter'); od.push(await byN()); await ph.keyboard.press('Enter'); od.push(await byN()); await rival(ph); const kf = await ph.evaluate(() => document.activeElement.dataset.tsort), th = await ph.$$eval('.aur-ths', (x) => Math.min(...x.map((b) => b.getBoundingClientRect().height)));
  ok(od.join() === 'money true,max true,name true,spots true,spots true,spots true,money true,money back true' && kf === 'money' && th >= 40, 'phone: Teams & cap sorts by the heading tapped, and stays so: ' + od.join(', ') + '; the keyboard is still on ' + kf + ', ' + th + ' px high');

  // ================================================================ the boxes being typed in
  await go(dk, 'auction-room', '#t-chat'); await dk.click('#t-chat'); await dk.waitForSelector('[data-keep=chat]'); await wait(200);
  const same = async (pg, sel, txt) => { await pg.locator(sel).first().scrollIntoViewIfNeeded(); await pg.click(sel); await pg.keyboard.type(txt); await pg.evaluate((s) => { window.__i = document.querySelector(s); }, sel); await rival(pg); return pg.evaluate((s) => [document.querySelector(s) === window.__i, document.activeElement === document.querySelector(s), document.querySelector(s).value], sel); };
  const c = await same(dk, '[data-keep=chat]', 'hello'); ok(c[0] && c[1] && c[2] === 'hello', 'the chat box stays the same box while bids come in (a new one drops an accent or a suggestion half typed): ' + JSON.stringify(c));
  await dk.fill('[data-keep=chat]', '');
  const n = await same(dk, '#aur-q, [data-keep=q]', 'mat'); ok(n[0] && n[1] && n[2] === 'mat', 'the search in Nominate stays the same box: ' + JSON.stringify(n));

  // names as phones type them: an iPhone's own apostrophe, initials without dots, accents
  const odd = await dk.evaluate(() => { const L = Object.values(DP.AU.pool).filter((p) => DPA.available(DP.AU.state(), p.id)), a = L.find((p) => /'/.test(p.n)), b = L.find((p) => /[A-Z]\.[A-Z]\./.test(p.n)), c = L.find((p) => /[aeiou]/.test(p.n.split(' ')[1] || '')); return [a && [a.id, a.n.replace("'", '\u2019')], b && [b.id, b.n.replace(/\./g, '').toLowerCase()], [c.id, c.n.split(' ')[1].replace(/a/, 'á').replace(/e/, 'é').replace(/o/, 'ö')]].filter(Boolean); });
  const found = []; for (const [id, t] of odd) { await dk.fill('#aur-q', t); found.push([t, await dk.evaluate((x) => !!document.querySelector('#aur-nom [data-want="' + x + '"]'), id)]); } await dk.fill('#aur-q', '');
  ok(found.length > 1 && found.every((x) => x[1]), 'the search finds names as phones type them: ' + JSON.stringify(found));

  // ================================================================ a late answer
  let hold = 0; await dk.route('**/api/act', async (r) => { if (hold) await wait(hold); r.continue().catch(() => {}); });
  await dk.evaluate(() => { const p = Object.values(DP.AU.pool).filter((x) => !x.out && !DP.AU.v.lots.some((l) => l.pid === x.id))[40]; window.__p = p.id; DP.AU.h.maxModal(p.id); });
  await dk.fill('#aur-mx', '1.0'); hold = 1200; await dk.click('#aur-mxok'); await wait(100); await dk.keyboard.press('Escape'); await wait(150);
  await dk.evaluate(() => { const p = Object.values(DP.AU.pool).filter((x) => !x.out && !DP.AU.v.lots.some((l) => l.pid === x.id))[41]; DP.AU.h.nominateModal(p.id); });
  await dk.waitForSelector('#aur-nb'); await dk.fill('#aur-nb', '1.5'); await wait(1700); hold = 0;
  ok(await dk.evaluate(() => document.querySelector('#modal-bg').classList.contains('open') && !!document.querySelector('#aur-nb') && document.querySelector('#aur-nb').value === '1.5'), 'an answer that comes late doesn\'t close the dialog opened after it');
  await dk.keyboard.press('Escape'); await wait(200);

  // ================================================================ a bid from his card
  await go(dk, 'auction-room', '.aur-lot');
  const cid = await dk.evaluate((me) => DP.AU.v.lots.filter((l) => l.by !== me)[0].pid, T2);
  // the leader's max is far higher: the bid is outbid at once
  await ot.evaluate(async (pid) => { const L = DP.AU.v.lots.find((l) => l.pid === pid); if (L.by !== DP.AU.me().t) await DP.AU.act({ type: 'bid', lot: L.id, pid, amt: DPA.nextBid(DP.AU.state(), L) }); await DP.AU.act({ type: 'max', pid, amt: 900 }); }, cid); await caught(dk, await seq(ot));
  await wait(1700); await toasts(dk);
  await dk.evaluate((id) => DP.AU.card(id), cid); await dk.waitForSelector('[data-cbid]'); await shot(dk, 'card'); await dk.click('[data-cbid]'); await wait(900);
  const ct = await toasts(dk); ok(ct.some((x) => /still leads/.test(x)) && !ct.some((x) => /^You bid/.test(x)), 'a bid from his card that a max beats at once says so: ' + JSON.stringify(ct));
  // tapped the moment the price changed under the finger: held back, as on the room's own cards
  await wait(1300); let sent = 0; const count = (r) => { if (/api\/act$/.test(r.url())) sent++; }; dk.on('request', count);
  const tap = dk.evaluate((id) => new Promise((res) => { const bid = () => DP.AU.v.lots.find((l) => l.pid === id).bid, b0 = bid(), t = setInterval(() => { if (bid() === b0) return; clearInterval(t); setTimeout(() => { document.querySelector('[data-cbid]').click(); setTimeout(() => res(bid() - b0), 600); }, 80); }, 5); setTimeout(() => res(0), 8000); }), cid);
  await wait(100); await ph.evaluate(async (pid) => { const L = DP.AU.v.lots.find((l) => l.pid === pid); await DP.AU.act({ type: 'bid', lot: L.id, pid, amt: DPA.nextBid(DP.AU.state(), L) }); }, cid);
  const rose = await tap, tt = await toasts(dk); dk.off('request', count);
  ok(rose > 0 && !sent && tt.some((x) => /just changed/.test(x)), `a tap on his card just as the price goes up is held back (up ${rose}, ${sent} sent): ` + JSON.stringify(tt));
  await dk.keyboard.press('Escape'); await wait(200);

  // ================================================================ the commissioner's minutes
  await go(cm, 'auction-admin', '[data-cm=pause]');
  await act(cm, { type: 'cm.clock', lot: await cm.evaluate(() => DP.AU.v.lots[0].id), secs: 40 }); const lot0 = await cm.evaluate(() => DP.AU.v.lots.slice().sort((a, b) => a.ends - b.ends)[0].id);
  await act(cm, { type: 'cm.pause', why: '' }); await cm.waitForSelector('[data-cm=resume]'); await cm.waitForFunction(() => DP.AU.v.paused);
  asked.length = 0; cm._say = '1,5'; await cm.click('[data-cm=resume]'); await cm.waitForFunction(() => !DP.AU.v.paused, null, { timeout: 5000 }).catch(() => {}); await wait(300);
  const lf = await cm.evaluate((id) => { const L = DP.AU.v.lots.find((l) => l.id === id); return L ? Math.round((L.ends - DP.AU.now()) / 1000) : -1; }, lot0);
  ok(lf > 80 && lf < 92, `"1,5" minutes back on the clocks is a minute and a half (${lf} s; asked: ${(asked[0] || '').slice(0, 80)})`);

  // a bid that comes in while the commissioner types the reason isn't the one undone: it asks again, by name
  const ul = await cm.evaluate(() => DP.AU.v.lots.slice(-1)[0].id), raise = (pg) => pg.evaluate(async (id) => { const L = DP.AU.v.lots.find((l) => l.id === id), r = await DP.AU.act({ type: 'bid', lot: id, pid: L.pid, amt: DPA.nextBid(DP.AU.state(), L) }); return r.ok ? '' : r.err; }, ul), lead = () => cm.evaluate((id) => { const L = DP.AU.v.lots.find((l) => l.id === id); return [L.by, L.bid]; }, ul);
  const [u1, u2] = (await lead())[0] === T1 ? [dk, ph] : [ph, dk]; const r1 = await raise(u1); await caught(cm, await seq(u1)); await wait(300);
  asked.length = 0; cm._say = 'his slip'; cm._hold = 1; await cm.click(`[data-undo="${ul}"]`); await wait(500); const r2 = await raise(u2); await caught(cm, await seq(u2)); const l1 = await lead();
  cm._no = 1; cm._held.accept('his slip'); await wait(1200); const l2 = await lead();
  ok(!r1 && !r2 && l1.join() === l2.join() && asked.length === 2 && /new bid came in/.test(asked[1]), 'a bid that comes in while an undo is being confirmed isn\'t undone in its place: ' + JSON.stringify([r1, r2, l1, l2, asked.map((x) => x.slice(0, 110))]));

  // a bid the commissioner entered for a team is that bid, not a private max its manager never set
  await go(ph, 'auction-room', '.aur-lot');
  const cb = await cm.evaluate(async (t) => { const L = DP.AU.v.lots.filter((l) => l.by !== t && !(DP.AU.log.some((e) => e.l === l.id && e.t === t)))[0], r = await DP.AU.act({ type: 'cm.bid', team: t, lot: L.id, pid: L.pid, amt: L.bid + 100 }); return [L.pid, r.ok || r.err]; }, T1); await caught(ph, await seq(cm));
  const cl = await ph.evaluate((pid) => { const L = DP.AU.v.lots.find((l) => l.pid === pid), n = DP.AU.pool[pid].n, c = [...document.querySelectorAll('.aur-lot')].find((x) => x.innerText.includes(n)); return [L.by, c ? c.innerText.replace(/\s+/g, ' ') : '']; }, cb[0]);
  ok(cb[1] === true && cl[0] === T1 && /You lead/.test(cl[1]) && !/Your max/.test(cl[1]), 'a bid the commissioner entered for the team isn\'t shown as its own max: ' + cl[1].slice(0, 160));

  // ================================================================ the practice room gives the sign-in back
  await go(ph, 'auction-setup', '#aur-pf');
  await ph.selectOption('#aur-pt', T3); await ph.click('#aur-pf button.btn'); await ph.waitForFunction(() => DP.AU.conn.mode === 'practice' && DP.AU.state());
  await wait(500); await shot(ph, 'practice-bar'); const back = await ph.evaluate(() => [...document.querySelectorAll('#aur-bar [data-auback], #aur-bar a, #aur-bar button')].map((x) => x.textContent.trim()));
  await ph.reload(); await ph.waitForFunction(() => DP.AU.conn && DP.AU.conn.mode === 'practice' && DP.AU.state());
  await go(ph, 'auction-setup', '#aur-si h2'); await wait(300); await shot(ph, 'practice-signin'); await go(ph, 'auction-room', '#aur-bar .aur-me, #aur-bar *');
  const bk = ph.locator('[data-auback]').first(); const has = await bk.count();
  if (has) { await bk.click(); await until(ph, () => DP.AU.conn.mode === 'server' && DP.AU.live === 'live'); }
  ok(has && await ph.evaluate((t) => DP.AU.conn.mode === 'server' && DP.AU.me().t === t && DP.AU.live === 'live', T1), 'a signed-in manager who tries the practice room gets back to the auction without the password: ' + JSON.stringify(back));
  await go(ph, 'auction-setup', '#aur-pf'); const rs = await ph.locator('[data-si=resume]').count(); if (rs) await ph.click('[data-si=resume]'); await ph.waitForFunction(() => DP.AU.conn.mode === 'practice');
  ok(await ph.evaluate((t) => DP.AU.me().t === t, T3), 'and "Go back to the practice auction" is as the team they played (' + await ph.evaluate(() => DP.AU.me().t) + ')');

  // the pool empty: it says so, and doesn't ask anybody to put a player up
  await go(ph, 'auction-room', '#aur-nom'); await ph.evaluate(async () => { for (const p of Object.keys(DP.AU.pool)) if (DPA.available(DP.AU.state(), p)) await DP.AU.act({ type: 'cm.pool', remove: 1, pid: p }); }); await wait(400);
  const pt = await ph.evaluate(() => document.querySelector('#aur-lots, #main').innerText.includes('Put one up')); await ph.tap('#aur-tabs [data-sec=nom]'); await wait(200);   // (a phone draws the part that is open)
  const po = await ph.evaluate(() => [document.querySelector('#aur-nom').textContent, document.querySelector('#main').innerText.includes('Put one up'), !!document.querySelector('#aur-q')]);
  ok(/Nobody is left to put up/.test(po[0]) && !/You can put a player up now/.test(po[0]) && !pt && !po[1] && !po[2], 'with nobody left in the pool, Nominate says so: ' + JSON.stringify(po)); await shot(ph, 'pool-empty');

  // the players up and the history are changed row by row: whatever comes, goes, moves or changes, the list is what drawing it whole would give, and a row that stayed the same stays itself
  const pr = await cm.evaluate(() => {
    let z = 7; const rnd = (n) => (z = (z * 48271) % 2147483647) % n, a = document.createElement('div'), b = document.createElement('div'), row = (x) => '<li class="k' + x.k + '">' + x.k + '<b>' + x.n + '</b> <span class="aur-clk" data-ends="1">' + rnd(60) + 's</span></li>', bare = (h) => h.replace(/\d+s<\/span>/g, '</span>');
    let L = [], id = 0, bad = 0, kept = 0, moved = 0; const put = () => { const pre = L.length % 7 === 3 ? '<p>few</p><ol>' : '<ol>', rows = L.map((x) => [x.k, row(x)]), post = '</ol>' + (L.length > 9 ? '<p>more</p>' : ''); DP.AU.h.paintRows(a, 'ol', pre, rows, post); b.innerHTML = pre + rows.map((x) => x[1]).join('') + post; if (bare(a.innerHTML) !== bare(b.innerHTML)) bad++; };
    for (let i = 0; i < 1500; i++) {
      const same = L.map((x) => [x, x.n, x.e = a.querySelector('.k' + x.k)]), len = L.length;
      for (let j = rnd(3); j >= 0; j--) { const w = rnd(6), at = rnd(L.length + 1); if (w < 2) L.splice(at, 0, { k: ++id, n: 0 }); else if (w === 2) L.splice(at, 1); else if (w === 3 && L[at]) L[at].n++; else if (w === 4 && L[at]) L.splice(rnd(L.length), 0, L.splice(at, 1)[0]); else if (!rnd(9)) L.reverse(); }
      if (L.length > 14) L = L.slice(0, 5); put(); if (L.length % 7 === 3 || len % 7 === 3 || (L.length > 9) !== (len > 9)) continue;
      same.forEach(([x, n, e]) => { if (e && x.n === n && L.includes(x)) { if (a.querySelector('.k' + x.k) === e) kept++; else moved++; } });
    }
    L = [{ k: 1, n: 0 }, { k: 1, n: 5 }]; put(); L.unshift({ k: 2, n: 0 }); put(); L.push({ k: 2, n: 1 }); put(); L = []; put(); L = [{ k: 3, n: 1 }]; put(); a.querySelector('ol').innerHTML = ''; L[0].n++; put(); return { bad, kept, moved };
  });
  ok(pr.bad === 0 && pr.kept > 2000 && pr.moved === 0, 'lists changed row by row come out as if drawn whole, and keep the rows that stayed: ' + JSON.stringify(pr));

  // how a typed amount is read
  const pm = await cm.evaluate(() => ['2,5', '2.5m', '.9', '$3', '0,900', '0,75', '5,500', '1,000', '12,500', '5500000', '0.900', ',9', '5..5', '2.5.'].map((x) => [x, DP.AU.h.parseM(x)]));
  ok(JSON.stringify(pm.map((x) => x[1])) === JSON.stringify([250, 250, 90, 300, 90, 75, 550, 100, 1250, 550, 90, 90, null, null]), 'amounts as people type them: ' + JSON.stringify(pm));

  // signing out leaves the sign-in form there, not "Looking for the auction…" until a reload
  const signIn = async (pg, t) => { await pg.selectOption('#aur-lt', t); await pg.fill('#aur-lp', pws.find((x) => x[0] === nameOf(t))[1]); await pg.click('#aur-lf2 button'); await pg.waitForFunction(() => DP.AU.live === 'live'); };
  // changing the password while the page is still asking how many devices the team has
  { let go1 = null; await dk.route('**/api/me', async (r) => { await new Promise((f) => { go1 = f; }); r.continue(); }); await go(dk, 'auction-setup', '#aur-pwf'); await dk.click('summary:has-text("Change my password")'); await dk.click('#aur-p0'); await dk.keyboard.type('the old one'); await dk.click('#aur-p2'); await dk.click('#aur-p1'); await dk.keyboard.type('the n');
    for (let i = 0; i < 50 && !go1; i++) await wait(100); const no = await dk.$('#aur-devs'); go1(); const came = await until(dk, () => !!document.querySelector('#aur-devs')); await dk.unroute('**/api/me');
    const p3 = await dk.evaluate(() => [document.getElementById('aur-p0').value, document.getElementById('aur-p1').value, document.getElementById('aur-p2').checked, document.activeElement.id]); ok(!no && came && p3.join('|') === 'the old one|the n|false|aur-p1', 'the number of devices comes while the password is being changed: both boxes and "Sign out my other devices" stay as they were: ' + JSON.stringify(p3)); }
  await go(dk, 'auction-setup', '[data-si=out]'); await dk.click('[data-si=out]'); const f3 = await until(dk, () => !!document.querySelector('#aur-lt'));
  ok(f3, 'signed out on the sign-in page: the form to sign in again is there'); if (!f3) { await dk.reload(); await dk.waitForSelector('#aur-lt'); } await signIn(dk, T2);

  // another tab signed in anew while this one slept and missed it: when the old sign-in ends, this one goes on with the new
  const tabs = await dk.evaluate(async ([t, password]) => {
    const c = DP.AU.conn, old = c.token, j = await DP.AU.h.api('POST', '/api/login', { team: t, password }, c.url, null), k = Object.keys(localStorage).find((x) => /aur_conn$/.test(x));
    localStorage[k] = JSON.stringify({ mode: 'server', url: c.url, token: j.token, me: j.me }); await DP.AU.h.api('POST', '/api/logout', {}, c.url, old); await DP.AU.h.api('GET', '/api/me'); await new Promise((r) => setTimeout(r, 1500));
    return [j.ok && j.token !== old, DP.AU.live, !!DP.AU.conn.token && DP.AU.conn.token === j.token, JSON.parse(localStorage[k]).token === j.token];
  }, [T2, pws.find((x) => x[0] === nameOf(T2))[1]]);
  ok(tabs.join() === 'true,live,true,true', 'a tab whose old sign-in ended goes on with the one made in another tab: ' + tabs.join()); if (tabs[1] !== 'live') { await go(dk, 'auction-setup', '#aur-lt'); await signIn(dk, T2); }

  // ================================================================ the board on a TV, and the server gone
  await go(dk, 'auction-board', '.bd-lot'); await dk.click('#aur-fs'); await until(dk, () => document.fullscreenElement); await shot(dk, 'board-full'); proc.kill();
  ok(await until(dk, () => { const f = document.fullscreenElement, o = f && f.querySelector('#aur-off'); return !!o && !o.hidden && o.getClientRects().length > 0; }, null, 20000), 'a board in full screen says so when it isn\'t up to date any more'); await shot(dk, 'board-off');

  errs.splice(0, errs.length, ...errs.filter((e) => !/ERR_CONNECTION|Failed to load resource|ERR_INCOMPLETE/.test(e)));
  ok(!errs.length, 'no errors in any browser' + (errs.length ? ': ' + errs.slice(0, 4).join(' | ') : ''));
  console.log(fail ? fail + ' FAILED, ' + pass + ' passed' : 'all ' + pass + ' passed'); await browser.close(); proc.kill(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); if (proc) proc.kill(); process.exit(1); });
