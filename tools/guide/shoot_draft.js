// The steps of the draft room's paper for the commissioner (tools/guide/draft_commissioner.html), done exactly as it says them, and its pictures.
//   node tools/guide/shoot_draft.js <outdir>        the practice part on a phone and on a laptop, then the part with others on a server of its own
//   ... --only=practice | --only=others             one of the two
//   ... --link=ADDRESS                           what the square code opens (build_draft_commissioner.py gives it)
//   ... --url=https://gavinpastreich.github.io/dynasty-puck/staging/     the practice part on the published site instead of this folder
// PORT=8967 by default, and the one after it; needs Playwright (PW_PATH to point at it). About two minutes. Every button the paper names is
// pressed by its name, and a step that doesn't do what the paper says stops the script. Nothing outside this computer is asked for.
const { chromium } = require(process.env.PW_PATH || 'playwright');
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const REPO = path.resolve(__dirname, '../..'), arg = (k) => (process.argv.find((a) => a.startsWith('--' + k + '=')) || '').split('=').slice(1).join('=');
const OUT = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || 'shots'), PORT = +process.env.PORT || 8967, SUB = '/dynasty-puck/staging/', LINK = '#/draft-room', QR = arg('link') || 'https://gavinpastreich.github.io' + SUB + LINK;
const URL0 = arg('url') || 'http://localhost:' + PORT + SUB, SRV = 'http://localhost:' + (PORT + 1), TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/json' };
const ME = 'ROO', PHONE = { width: 375, height: 812 }, LAPTOP = { width: 1000, height: 470 };   // (a small phone, a small laptop: the letters come out bigger on paper)
const need = (c, m) => { if (!c) throw new Error(m); }, t0 = Date.now(), step = (x) => console.log(String(Math.round((Date.now() - t0) / 1000)).padStart(4) + ' s  ' + x);
let last = null;   // (the page that was used last: stopped.png)

// one person at one screen
async function person(browser, size, url, who) {
  const phone = size.width < 800, ctx = await browser.newContext(Object.assign({ serviceWorkers: url.indexOf(SRV) ? 'block' : 'allow', timezoneId: 'America/New_York', viewport: size, deviceScaleFactor: phone ? 3 : 2.4 }, phone ? { hasTouch: true, isMobile: true } : {}, { permissions: ['notifications'] })), pg = await ctx.newPage(), errs = [];
  if (!arg('url')) await ctx.route(/^https?:/, (r) => /^http:\/\/localhost:/.test(r.request().url()) ? r.continue() : r.abort());
  pg.setDefaultTimeout(20000); pg.on('pageerror', (e) => errs.push(e.message)); const rx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), wait = (ms) => pg.waitForTimeout(ms);
  await ctx.addInitScript(() => { let s = 20270701; Math.random = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; const go = () => { const c = document.createElement('style'); c.textContent = '*, *::before, *::after { transition: none !important; animation: none !important; caret-color: transparent !important; } .modal { border-radius: 0 !important; box-shadow: none !important; } #tabbar.hid { visibility: hidden; } :focus { outline: 0 !important; }'; document.head.appendChild(c); }; if (document.head) go(); else document.addEventListener('DOMContentLoaded', go); if (!sessionStorage.getItem('g')) { sessionStorage.setItem('g', 1); ['dp_', 'dps_'].forEach((p) => localStorage.setItem(p + 'theme', '"light"')); } });   // (light: these are for paper)
  const P = {
    pg, phone, errs, wait, who: who || '',
    st: (f, a) => pg.evaluate(f, a), until: (f, a, ms) => pg.waitForFunction(f, a, { timeout: ms || 20000 }), text: (sel) => pg.locator(sel).first().innerText().then((t) => t.replace(/\s+/g, ' ').trim()),
    // a button by the name on it, as somebody reading would look for it: in the open window or question if there is one
    tap: async (name, where) => {
      last = pg; const re = name instanceof RegExp ? name : new RegExp('^\\W*' + rx(name) + '\\W*$'), top = where || (await pg.locator('dialog[open]').count() ? pg.locator('dialog[open]') : await pg.locator('#modal-bg.open').count() ? pg.locator('#modal-bg.open') : pg), b = top.locator('button:visible, a:visible, summary:visible').filter({ hasText: re }).first();
      if (await pg.locator('dialog[open]').count()) await wait(480);   // (a question doesn't take the second tap of a double tap)
      await b.waitFor(); await b.scrollIntoViewIfNeeded(); if (phone) await b.tap(); else await b.click(); await wait(350);
    },
    menu: async (name) => { last = pg; const s = pg.locator('#dr-menu summary'); if (phone) await s.tap(); else await s.click(); await wait(200); await P.tap(name, pg.locator('.drr-mp')); },
    star: async (n, from) => { for (let i = 0, bad = 0; i < n; i++) try { await pg.locator('#dr-mid [aria-label^="Add to your queue"]').nth(from).click({ timeout: 4000 }); await wait(250); } catch (e) { if (++bad > 5) throw e; i--; } },
    cell: async (i) => { last = pg; const c = pg.locator('[data-dr="cell:' + i + '"]'); await c.scrollIntoViewIfNeeded(); if (phone) await c.tap(); else await c.click(); await wait(350); },
    // a part of the screen as it stands. sel: from this element's top (or the page's), h: so many pixels, up to the end of a line or a box
    shot: async (name, sel, o) => {
      o = o || {}; await pg.evaluate(() => { if (document.activeElement) document.activeElement.blur(); document.querySelector('#tabbar').classList.add('hid'); const t = document.querySelector('#toast'); if (t) t.style.display = 'none'; }); await wait(150);
      const c = await pg.evaluate(({ sel, o }) => {
        const e = document.querySelector(sel), r = e.getBoundingClientRect(), g = o.pad || 0; let y = Math.max(0, r.top - (o.up === undefined ? g : o.up)), end = Math.min(innerHeight, r.bottom + g);
        if (o.to) { const z = document.querySelectorAll(o.to), q = z[Math.min(z.length - 1, o.nth || 0)].getBoundingClientRect(); end = Math.min(innerHeight, q.bottom + (o.more === undefined ? g : o.more)); }
        const x = Math.max(0, r.left - g); return { x, y, width: Math.min(innerWidth, r.right + g) - x, height: end - y };
      }, { sel, o }); fs.mkdirSync(OUT, { recursive: true }); await pg.screenshot({ path: path.join(OUT, name + '.png'), clip: c }); await pg.evaluate(() => document.querySelector('#tabbar').classList.remove('hid')); console.log('       shot ' + name + ' ' + Math.round(c.width) + 'x' + Math.round(c.height));
    }
  };
  last = pg; await pg.goto(url, { timeout: 60000 }); await pg.waitForSelector('#dr-go, #dr-top .drr-big', { timeout: 60000 }); await wait(900); return P;
}
const V = (P) => P.st(() => { const r = DP.draftRoom.now(), v = r.v; return { at: v.turn ? v.turn.i : -1, up: v.turn && v.turn.t, me: r.me.t, status: v.status, paused: !!v.paused, q: v.my ? v.my.l.length : 0, o: v.order.map((x) => [x.t, x.n || '', x.x || 0, x.f, x.r]) }; });
const lab = (P, i) => P.st((i) => DPD.lab(DP.draftRoom.now().v, i), i);

// ---- page 1: five minutes alone, as somebody who has only the link
async function practice(browser, size) {
  const P = await person(browser, size, URL0 + LINK), w = P.phone ? 'phone' : 'laptop', { pg } = P; need(!(await pg.locator('#picker-bg.open').count()), 'nothing lies over the page of somebody new');
  if (P.phone) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'qr.svg'), await P.st((u) => DP.qr(u), QR)); }
  // 1
  await pg.locator('#main label:visible').filter({ hasText: /^My team/ }).locator('select').selectOption(ME); await P.tap('Start a practice draft'); await P.until(() => DP.draftRoom.now() && DP.draftRoom.now().v.status === 'live'); step(w + ': the practice draft runs');
  // 2 and 3
  await P.star(1, 1); await P.star(4, 5); need((await V(P)).q >= 3, '☆ puts players in the queue (five, less those a team before you picked meanwhile)'); await P.tap('Skip to my pick'); let v = await V(P); need(v.up === ME && /You're on the clock/.test(await P.text('#dr-top')), 'Skip to my pick: on the clock'); step(w + ': on the clock with ' + await lab(P, v.at) + ', ' + v.q + ' in the queue');
  while ((await V(P)).q < 3) await P.star(1, 2);   // (some of them are gone by then)
  if (!P.phone) { await P.st(() => document.querySelectorAll('.adr *').forEach((e) => { e.scrollTop = 0; })); await P.shot('laptop', '.adr', { to: '.adr-body' }); }
  else { await P.st(() => scrollTo(0, 0)); await P.shot('turn', '.drr-stick', { to: '.drr-l > li', nth: 0, more: 0, pad: 5 }); }
  await P.tap('Pick', pg.locator('#dr-mid')); need(/Yes, make the pick/.test(await P.text('#modal-body')), 'it asks once more'); const at = v.at; await P.tap('Yes, make the pick'); await P.until((i) => !!DP.draftRoom.now().v.order[i].p, at); need(/Undo/.test(await P.text('#toast')), 'a line with Undo'); step(w + ': picked, and Undo is offered');
  // 4
  await P.tap('Board'); v = await V(P); const other = v.o.findIndex((x, i) => i > v.at && x[4] === 3 && x[0] !== ME && !x[1]), mine = v.o.findIndex((x, i) => i > v.at && x[0] === ME && !x[1]); need(mine > 0 && other > 0, 'both have a pick to come');
  await P.cell(other);   // (in practice one is the commissioner too: the window of a pick has more to press)
  await P.tap('Offer a trade for it'); await pg.locator('#modal-body fieldset').first().locator('label').filter({ hasText: await lab(P, mine) }).click(); await P.wait(200); need(/You give .* and get /.test(await P.text('#dr-od')), 'it says what the offer is'); await P.tap('Send the offer'); await P.until(() => /said no to your offer/.test(document.querySelector('#dr-note').innerText)); step(w + ': an offer from the board; the computer says no');
  // 5
  await P.menu('Pause'); await P.until(() => !!DP.draftRoom.now().v.paused); await P.tap('Go on'); await P.until(() => !DP.draftRoom.now().v.paused); await P.menu('Take back the last change'); await P.tap('Take it back'); step(w + ': paused, gone on, the last change taken back');
  // 6
  for (let i = 0; i < 6 && (await V(P)).status === 'live'; i++) { const b = pg.locator('#dr-top button').filter({ hasText: /Skip to my pick|Finish the draft/ }); if (await b.count()) await P.tap(/Skip to my pick|Finish the draft/); else { await P.tap('Players'); await P.tap('Pick', pg.locator('#dr-mid')); await P.tap('Yes, make the pick'); } await P.wait(300); }
  if (P.phone) fs.writeFileSync(path.join(OUT, 'facts.json'), JSON.stringify(await P.st(() => { const v = DP.draftRoom.now().v, d = DPD.defaults(), R = v.order.map((x) => x.r), n = Math.max.apply(null, R), f = (r) => v.order.filter((x) => x.r === r).map((x) => x.f).join(); return { clock: d.clock, ahead: !!d.ahead, takeBack: !!d.takeBack, offerOk: DPD.offerOk({ settings: d }), tell: DPD.tellSecs({ settings: d }), still: d.still, rounds: n, sameOrder: Array.from({ length: n }, (_, i) => f(i + 1)).every((x) => x === f(1)), teams: v.teams.length, year: v.settings.year }; })));
  need((await V(P)).status === 'done', 'the practice draft is over'); await P.tap('Results'); need(/Round, pick, team, player: the order Fantrax wants them typed in/.test(await P.text('#modal-body')), 'the results'); step(w + ': over, with its results');
  need(!P.errs.length, 'errors on the page: ' + P.errs.join(' | ')); await pg.context().close();
}

// ---- page 4: with two others. The host sets a try-out up (docs/DRAFT_AT_HOME.md, step 4), then the list in its order
let srv = null, out = '';
const stop = () => new Promise((r) => { if (!srv || srv.exitCode !== null) return r(); srv.once('exit', r); srv.kill(); });
async function others(browser) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-draft-paper-')), page = SRV + '/' + LINK, PW = 'commish-pass-1', NAMES = ['CGN', 'BULLIES'];   // (two teams with a name of their own, and picks near the front)
  try {
    srv = cp.spawn(process.execPath, [path.join(REPO, 'tools/auction-server/server.js'), '--room', 'draft', '--port', String(PORT + 1), '--dir', dir, '--site', '--tick-ms', '200', '--vapid-subject', 'mailto:draft@example.test'], { stdio: ['ignore', 'pipe', 'pipe'] }); srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; });
    for (let i = 0; i < 100 && !(await fetch(SRV + '/api/status').then((r) => r.ok).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 100));
    const H = await person(browser, { width: 1280, height: 800 }, page, 'host'); await H.pg.waitForSelector('#dr-key', { state: 'visible' }); await H.pg.fill('#dr-key', /SETUP KEY: (\S+)/.exec(out)[1]); await H.pg.fill('#dr-cpw', PW); await H.pg.locator('label:has(#dr-test)').click(); await H.tap('Set it up'); await H.pg.waitForSelector('.drr-pw');
    const pw = {}; (await H.pg.innerText('.drr-pw')).split('\n').forEach((l) => { const m = /^(.+): (\S+)$/.exec(l); if (m) pw[m[1]] = m[2]; }); const link = page + '?server=' + encodeURIComponent(SRV), nm = await H.st(() => DP.E.teams.reduce((o, t) => { o[t] = DP.U.teamName(t); return o; }, {})); await H.pg.context().close(); step('the host has set a try-out up');
    // 1  sign in
    const enter = async (t, size) => { const P = await person(browser, size, link, t); await P.pg.waitForSelector('#dr-lt'); await P.pg.selectOption('#dr-lt', { label: nm[t] }); await P.pg.fill('#dr-lp', pw[nm[t]]); await P.tap('Sign in'); await P.pg.waitForSelector('#dr-top .drr-big'); return P; };
    const A = await enter(ME, PHONE), B = await enter(NAMES[0], LAPTOP), C = await enter(NAMES[1], PHONE), all = [A, B, C]; step('1  three are signed in');
    // 2  the commissioner's buttons
    await A.menu('I run this draft too'); await A.pg.getByLabel("The commissioner's password").fill(PW); await A.tap('Turn it on here'); await A.until(() => DP.draftRoom.now().me.c); step('2  I run this draft too');
    // 3  the bell
    await B.pg.locator('#dr-bl button').click(); await B.pg.waitForSelector('#dr-bell [data-b=on]'); need(/Turn on for this device/.test(await B.text('#dr-bell')) && /Nothing at night/.test(await B.text('#dr-bell')), 'the bell has what the paper says'); await B.tap('Done'); step('3  the bell');
    // 4  a queue each, then the start (from further down: the computer's teams take the first ones)
    await B.star(3, 6); await C.star(3, 9); await A.star(3, 13); for (const P of all) need((await V(P)).q === 3, 'three in the queue before the start');
    await A.menu('Change the order'); await A.pg.locator('#modal-close').tap(); await A.wait(300); await A.tap('Start the draft'); await A.tap('Start it'); for (const P of all) await P.until(() => DP.draftRoom.now().v.status === 'live'); step('4  started');
    // 5  the first picks
    let v = await V(A); const turn = async (P) => { const v0 = await V(P); if (P.phone) await P.tap('Players', P.pg.locator('#dr-view')); await P.tap('Pick', P.pg.locator('#dr-mid')); await P.tap('Yes, make the pick'); await P.until((i) => !!DP.draftRoom.now().v.order[i].p, v0.at); return v0.at; };
    const by = (t) => all.find((P) => P.who === t), mine = async (P) => P.until((t) => { const T = DP.draftRoom.now().v.turn; return T && T.t === t; }, P.who, 90000);
    await mine(C); await turn(C); await mine(B); await turn(B); await mine(A); step('5  the first picks made, ' + ME + ' is up'); await A.tap(/^Mine/); await A.shot('queue', '#dr-mid li', { to: '.drr-auto', more: 8, pad: 8, up: 0 });
    // 6  an offer from the board, sent back changed, agreed, entered
    await A.tap('Board'); v = await V(A); const his = v.o.findIndex((x, i) => i > v.at && x[0] === B.who && !x[1]), my = v.o.findIndex((x, i) => i > v.at && x[0] === ME && !x[1]), my2 = v.o.findIndex((x, i) => i > my && x[0] === ME && !x[1]); need(his > 0 && my > 0 && my2 > 0, 'picks for an offer');
    const tick = async (P, side, i) => { await P.pg.locator('#modal-body fieldset').nth(side).locator('label').filter({ has: P.pg.locator('b', { hasText: new RegExp('^' + v.l[i].replace('.', '\\.') + '$') }) }).click(); await P.wait(200); }; v.l = await A.st(() => DP.draftRoom.now().v.order.map((x, i) => DPD.lab(DP.draftRoom.now().v, i)));
    const owner = (i) => A.st((i) => DP.draftRoom.now().v.order[i].t, i), later = v.o.map((x, i) => i).filter((i) => i > his && v.o[i][0] === B.who && !v.o[i][1]);
    await A.shot('board', '#dr-mid .drr-b', { to: '.drr-b tbody tr', nth: 2, more: 3, pad: 3 }); await B.tap('Board'); await B.cell(v.at); need(await B.pg.locator('#dr-oz').inputValue() === ME && /and get /.test(await B.text('#dr-od')), 'a pick pressed on the board: an offer for it, to its team'); await tick(B, 0, his); await tick(B, 0, later[0]); await B.pg.fill('#dr-ox', 'Would you move back one place?'); await B.tap('Send the offer');
    await A.until(() => /offers you a trade/.test(document.querySelector('#dr-note').innerText)); step('6  offered from the board'); await A.tap('Look at it'); await A.shot('offered', '.modal', {}); await A.tap('Change it and send back'); await tick(A, 0, v.at); await tick(A, 0, my); await tick(A, 0, my2); await A.tap('Send it back');
    await B.until(() => /sent your offer back, changed/.test(document.querySelector('#dr-note').innerText)); await B.tap('Look at it'); await B.tap('Yes, trade'); await A.until(() => !!document.querySelector('#dr-note [data-dr^="deal:"]')); step('6  sent back changed, and agreed'); await A.tap('Enter the trade'); await A.until(([i, t]) => DP.draftRoom.now().v.order[i].t === t, [his, ME]); need(await owner(my) === B.who, 'the trade is on the board'); step('7  entered with one press');
    // (a second one, between the two others: the picture of the commissioner's line)
    await C.tap('Board'); v = Object.assign(await V(A), { l: v.l }); const cs = v.o.map((x, i) => i).filter((i) => v.o[i][0] === C.who && !v.o[i][1]), bs = v.o.map((x, i) => i).filter((i) => v.o[i][0] === B.who && !v.o[i][1]); await C.cell(bs[1]); await tick(C, 0, cs[1]); await C.tap('Send the offer'); await B.until(() => !!document.querySelector('#dr-note [data-dr^="offer:"]')); await B.tap('Look at it'); await B.tap('Yes, trade'); await A.until(() => !!document.querySelector('#dr-note [data-dr^="deal:"]')); await A.st(() => scrollTo(0, 0)); await A.shot('deal', '#dr-note .drr-late', { pad: 1 }); await A.tap('Enter the trade'); await A.until(() => !document.querySelector('#dr-note [data-dr^="deal:"]'));
    // 8  ours, then somebody who is up and doesn't pick: skipped, and made later
    await A.st(() => scrollTo(0, 0)); await turn(A); await mine(A); await turn(A); await mine(B); const sk = (await V(A)).at; await A.menu('Skip the team on the clock'); await A.tap('Skip them'); await B.until(() => /is still yours to make/.test(document.querySelector('#dr-top').innerText)); await B.tap('Players'); await B.tap('Pick', B.pg.locator('#dr-mid')); await B.tap('Yes, make the pick'); await A.until((i) => !!DP.draftRoom.now().v.order[i].p, sk); step('8  skipped, and the pick made later');
    // 9  a pick entered for somebody who is away
    await mine(C); const ci = (await V(A)).at; await A.tap('Board'); await A.cell(ci); await A.shot('cell', '.modal', {}); await A.tap('Enter this pick'); await A.tap('Pick', A.pg.locator('#dr-mid')); await A.tap('Enter the pick'); await A.until((i) => !!DP.draftRoom.now().v.order[i].p, ci); step('9  a pick entered for another team');
    // page 3: the ones that aren't in the list
    { const p = (i) => A.st((i) => DP.draftRoom.now().v.order[i].p, i), was = await p(ci); await A.tap('Board'); await A.cell(ci); await A.tap('Change the player'); await A.tap('Pick', A.pg.locator('#dr-mid')); await A.tap('Enter the pick'); await A.until(([i, x]) => { const y = DP.draftRoom.now().v.order[i].p; return y && y !== x; }, [ci, was]);
      await A.tap('Board'); await A.cell(ci); await A.tap('Take this pick off the board'); await A.until((i) => !DP.draftRoom.now().v.order[i].p, ci); await A.tap('Board'); await A.cell(ci); await A.tap('Enter this pick'); await A.tap('Pick', A.pg.locator('#dr-mid')); await A.tap('Enter the pick'); await A.until((i) => !!DP.draftRoom.now().v.order[i].p, ci);
      await A.menu('Enter a trade of picks'); need(/trade/i.test(await A.text('#modal-body')), 'a trade made somewhere else'); await A.pg.locator('#modal-close').tap(); await A.wait(300); await A.menu('Teams and passwords'); need(await A.pg.locator('#modal-body button').filter({ hasText: 'New password' }).count() > 10, 'a new password for each team'); await A.pg.locator('#modal-close').tap(); await A.wait(300); step('page 3: an older pick changed and taken off, a trade from elsewhere, the passwords'); }
    // 10  pause, the last change taken back, go on
    await A.menu('Pause'); await A.pg.locator('dialog[open] input').fill('Back at eight'); await A.tap('Pause'); await C.until(() => /Paused\. Back at eight/.test(document.querySelector('#main').innerText)); const n = (await V(A)).o.filter((x) => x[1]).length; await A.menu('Take back the last change'); await A.tap('Take it back'); await A.until((n) => DP.draftRoom.now().v.order.filter((x) => x.p).length === n - 1, n); await A.tap('Go on'); await C.until(() => !DP.draftRoom.now().v.paused); step('10  paused, a pick taken back, gone on');
    // 11  the chat
    await C.tap('History'); await C.pg.fill('#dr-chat', 'Hello from the try-out'); await C.tap('Send'); await A.tap(/^History/); await A.until(() => /Hello from the try-out/.test(document.querySelector('#dr-mid').innerText)); step('11  a message to everybody');
    // 12  the end, and the results
    await A.menu('End the draft'); await A.tap('End it'); await A.until(() => DP.draftRoom.now().v.status === 'done'); await A.menu('Results and files'); need(/Copy as text for the chat/.test(await A.text('#modal-body')), 'the other ways to take it along'); await A.shot('results', '.modal', { to: '.drr-res tbody tr', nth: 3, more: 0 }); await A.tap('Copy'); step('12  ended, results copied');
    all.forEach((P) => need(!P.errs.length, 'errors on the page: ' + P.errs.join(' | ')));
  } finally { await stop(); fs.rmSync(dir, { recursive: true, force: true }); }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const web = arg('url') ? null : http.createServer((q, r) => { const f = path.join(REPO, decodeURIComponent(q.url.split('?')[0]).replace(SUB, '/').replace(/\/$/, '/index.html')); fs.readFile(f.startsWith(REPO) ? f : '', (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); r.end(e ? '' : b); }); }).listen(PORT);
  const px = /^https:/.test(arg('url')) && (process.env.HTTPS_PROXY || process.env.https_proxy), browser = await chromium.launch(px ? { proxy: { server: px } } : {});
  try {
    if (arg('only') !== 'others') { await practice(browser, PHONE); await practice(browser, LAPTOP); }
    if (arg('only') !== 'practice') await others(browser);
    console.log('every step of the paper works as written');
  } catch (e) { if (last) await last.screenshot({ path: path.join(OUT, 'stopped.png') }).catch(() => {}); e.message += '  (stopped.png shows where)'; throw e; } finally { await browser.close(); if (web) web.close(); }
})().catch((e) => { console.error('FAIL ' + e.message); process.exit(1); });
