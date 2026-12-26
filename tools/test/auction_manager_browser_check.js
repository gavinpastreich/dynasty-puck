// node tools/test/auction_manager_browser_check.js   (needs Playwright; PORT=8823 by default; screenshots go to a temp folder)
// a manager's side of a slow auction, against a real auction server serving the site: signing in, the room before the
// start, a phone's fields (no iPhone zoom), the search box while the room repaints, a tap on a card that just moved,
// plain bids vs max bids, a max with no room, "since you were last here", alerts with the room closed (notifications on
// the phone through a stand-in push service, email with a code through a stand-in mail server), pauses, the overnight
// stop, a long list (one position, the order, a player hidden), "always ask before a bid", and Results on a phone
const onAsk = require('./ask_kit');
const R = require('./room_kit');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '../..'), SP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dp-auction-mgr-'));
const DIR = path.join(SP, 'data'); fs.mkdirSync(DIR);
const PORT = +process.env.PORT || 8823, URL0 = 'http://localhost:' + PORT;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  // the stand-ins for a browser's push service and a mail server (tools/test/auction_test_fakes.js)
  const FK = require(path.join(__dirname, 'auction_test_fakes.js')), FP = PORT + 40, MP = PORT + 41;
  const PS = FK.pushService(FP, 'mailto:auction@example.test'), MS = FK.mailServer(MP);
  await PS.listen(); await MS.listen();
  const srv = spawn('node', [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '300',
    '--push-hosts', '127.0.0.1:' + FP, '--vapid-subject', 'mailto:auction@example.test', '--mail-gap-ms', '1500', '--site-url', URL0 + '/'],
  { stdio: ['ignore', 'pipe', 'pipe'], env: Object.assign({}, process.env, { AUCTION_SMTP: 'smtp://localhost:' + MP, AUCTION_MAIL_FROM: 'auction@example.test' }) });
  let out = ''; srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; });
  process.on('exit', () => { try { srv.kill(); } catch (e) { /* gone */ } });   // a crash mid-test leaves no server behind
  for (let i = 0; i < 300 && !/SETUP KEY: (\S+)/.test(out); i++) await wait(100);
  if (!/SETUP KEY: /.test(out)) throw new Error('the auction server did not start: ' + (out.slice(-500) || 'it said nothing in 30 seconds'));
  const key = /SETUP KEY: (\S+)/.exec(out)[1];
  const browser = await chromium.launch();
  const errs = []; let cutOff = false;   // (cutOff: the check itself stops what goes to /api/alerts)
  // every toast a page shows, in order (one #toast element, rewritten each time)
  const toasts = async (pg) => pg.evaluate(() => (window._toasts || []).join(' | '));
  const TOASTS = "window._toasts = []; document.addEventListener('DOMContentLoaded', () => { const t = document.getElementById('toast'); if (t) new MutationObserver(() => window._toasts.push(t.textContent)).observe(t, { childList: true, characterData: true, subtree: true }); });";
  const newCtx = async (name, vp) => {
    const ctx = await browser.newContext(Object.assign({ viewport: vp || { width: 1280, height: 900 } }, vp && vp.width < 500 ? { isMobile: true, hasTouch: true } : {}));
    await ctx.addInitScript(TOASTS);
    ctx.on('page', (pg) => {
      pg.on('console', (m) => { if (m.type() === 'error' && !/live-data/.test(m.location().url + m.text()) && !/status of 409/.test(m.text()) && !(cutOff && /\/api\/alerts/.test(m.location().url + m.text()))) errs.push(name + ': ' + m.text()); });
      pg.on('pageerror', (e) => errs.push(name + ' pageerror: ' + e.message));
      onAsk(pg, (d) => d.accept());
    });
    return ctx;
  };
  // a phone shows one part of the room at a time: the bar at the bottom changes it (bids, nom, team, chat)
  const sec = async (pg, k) => { await pg.tap('#aur-tabs [data-sec=' + k + ']'); await pg.waitForSelector('.aur[data-sec=' + k + ']'); };
  // ---------------------------------------------------------------- the commissioner sets it up (not started yet)
  const cmCtx = await newCtx('cm'), cm = await cmCtx.newPage();
  await cm.goto(URL0 + '/#/auction-setup?setup=1');
  await cm.waitForSelector('#aur-sf');
  await cm.waitForFunction(() => document.querySelector('#aur-surl').value);
  await cm.fill('#aur-skey', key);
  await cm.fill('#aur-scp', 'commish-pass-1');
  await cm.click('#aur-sf button.btn.primary');
  await cm.waitForSelector('.aur-pw');
  const pws = await cm.$$eval('.modal-body tr, #modal-body tr', (rs) => rs.map((r) => [r.cells[0].textContent.trim(), r.cells[1].textContent.trim()]));
  await cm.click('text=Done');
  await cm.waitForFunction(() => /auction-admin/.test(location.hash), null, { timeout: 5000 }).catch(() => {});
  ok(/auction-admin/.test(await cm.evaluate(() => location.hash)), 'Done after setup lands on the commissioner page (' + await cm.evaluate(() => location.hash) + ')');
  let r = await cm.evaluate(() => DP.AU.act({ type: 'cm.settings', patch: { sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' }, openSecs: 3600, extSecs: 60, nomPerTeam: 3 } }));
  ok(r && r.ok, 'commissioner: clocks of an hour, no overnight pause, 3 nominations each');
  const teams = await cm.evaluate(() => DP.AU.v.teams.map((x) => [x.t, x.name]));
  const pwOf = (name) => pws.filter((x) => x[0] === name)[0][1];
  // ---------------------------------------------------------------- sign-in: the team list starts empty
  const aCtx = await newCtx('A'), a = await aCtx.newPage();
  await a.goto(URL0 + '/#/auction-setup');
  await a.waitForSelector('#aur-lt');
  const sel0 = await a.$eval('#aur-lt', (s) => [s.value, s.options[0].textContent]);
  ok(sel0[0] === '' && sel0[1] === 'Pick your team', `the team list starts at "Pick your team" (${sel0})`);
  // fresh Fantrax rosters landing now (live.js) leave the form alone: the page drew itself again and it was gone for a moment
  const kept = await a.evaluate(() => { const f = document.querySelector('#aur-lf2'), n = document.querySelector('#aur-new'); DP.AU.fresh(); return document.querySelector('#aur-lf2') === f && !!n.querySelector('#aur-sf'); });
  ok(kept && /auction-/.test(fs.readFileSync(path.join(REPO, 'assets/js/live.js'), 'utf8')), 'fresh rosters from Fantrax don\'t redraw the sign-in form');
  await a.fill('#aur-lp', pwOf(teams[0][1]));
  await a.click('#aur-lf2 button');
  await a.waitForTimeout(300);
  ok(/Pick your team first/.test(await a.locator('#aur-lerr').innerText()) && !(await a.evaluate(() => DP.AU.conn && DP.AU.conn.token)), 'signing in without a team says "Pick your team first" and sends nothing');
  // the per-team link from the commissioner (…&team=XXX) picks the team
  const bCtx = await newCtx('B', { width: 390, height: 844 }), b = await bCtx.newPage();
  await b.goto(URL0 + '/#/auction-setup?server=' + encodeURIComponent(URL0) + '&team=' + teams[1][0]);
  await b.waitForSelector('#aur-lt');
  ok(await b.$eval('#aur-lt', (s) => s.value) === teams[1][0], 'a link with &team= picks that team');
  await b.fill('#aur-lp', pwOf(teams[1][1]));
  await b.click('#aur-lf2 button');
  await b.waitForSelector('.aur-me');
  ok((await b.getAttribute('#teambtn', 'aria-label')).indexOf(teams[1][1]) >= 0, 'the site\'s own team button follows the sign-in');
  ok(new RegExp('Signed in as ' + teams[1][1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(await toasts(b)), 'the sign-in toast names the team: ' + (await toasts(b)).slice(0, 60));
  await a.selectOption('#aur-lt', teams[0][0]);
  await a.click('#aur-lf2 button');
  await a.waitForSelector('#aur-nom');
  await Promise.all([a, b].map((pg) => pg.waitForFunction(() => DP.AU.live === 'live')));
  // ---------------------------------------------------------------- before the start
  await sec(b, 'nom');
  const pre = [await b.$eval('#aur-nom', (x) => x.innerText)]; await sec(b, 'team'); pre.push(await b.$eval('#aur-mine', (x) => x.innerText)); await sec(b, 'nom');
  ok(/Nominations open when the commissioner starts the auction/.test(pre[0]), 'before the start, Nominate says when it opens: ' + (pre[0].match(/Nominations open[^\n]*/) || [''])[0]);
  ok(/Nominations\s*3\s*at the start/.test(pre[1]), 'before the start, My team shows the nominations you will have: ' + (pre[1].match(/Nominations[^\n]*/) || [''])[0]);
  // a phone's fields are 16 px, so an iPhone doesn't zoom the page on every tap
  const fsz = await b.evaluate(() => { const q = document.querySelector('#aur-q'); return q ? getComputedStyle(q).fontSize : 'none'; });
  ok(fsz === '16px', 'phone: the search box is 16 px (no iPhone zoom): ' + fsz);
  await cm.click('[data-cm="start"]');
  await cm.waitForSelector('[data-cm="pause"]');
  await b.waitForFunction(() => DP.AU.v.status === 'live');
  // ---------------------------------------------------------------- the search box while the room repaints
  const pool = await cm.evaluate((V) => Object.keys(DP.AU.pool).filter((p) => window.DPA.available(DP.AU.state(), p)).sort((x, y) => (V[y] || 0) - (V[x] || 0)).slice(0, 8), require('./auction_bots').prices());
  r = await a.evaluate((pid) => DP.AU.act({ type: 'nominate', pid: pid, amt: 100 }), pool[0]);
  ok(r && r.ok, 'A puts a player up');
  await b.waitForFunction(() => DP.AU.v.lots.length === 1);
  const typed = 'mcd';
  const noise = (async () => { for (let i = 0; i < 6; i++) { await a.evaluate(() => DP.AU.act({ type: 'chat', text: 'noise ' + Date.now() })); await wait(120); } })();
  await b.click('#aur-q');
  await b.locator('#aur-q').pressSequentially(typed, { delay: 140 });
  await noise;
  await b.waitForTimeout(300);
  const qv = await b.$eval('#aur-q', (i) => [i.value, i.selectionStart, document.activeElement === i]);
  ok(qv[0] === typed && qv[1] === typed.length && qv[2], `typing "${typed}" while the room repaints keeps the letters in order, the caret at the end and the focus (${qv})`);
  await b.fill('#aur-q', ''); await sec(b, 'bids');
  // ---------------------------------------------------------------- a tap on a card that just changed is held back
  const L1 = await b.evaluate(() => DP.AU.v.lots[0].id);
  await b.waitForFunction(() => Object.values(DP.AU.lotMoved || {}).every((t) => Date.now() - t > 1600), null, { timeout: 10000 });
  const cCtx = await newCtx('C'), c = await cCtx.newPage();
  await c.goto(URL0 + '/#/auction-setup');
  await c.waitForSelector('#aur-lt');
  await c.selectOption('#aur-lt', teams[2][0]); await c.fill('#aur-lp', pwOf(teams[2][1])); await c.click('#aur-lf2 button');
  await c.waitForSelector('#aur-nom'); await c.waitForFunction(() => DP.AU.live === 'live');
  r = await c.evaluate((l) => DP.AU.act({ type: 'bid', lot: l, amt: 110 }), L1);
  await b.waitForFunction((l) => DP.AU.v.lots.find((x) => x.id === l).bid === 110, L1);
  await b.click(`[data-quick="${L1}"]`);
  await b.waitForTimeout(400);
  const held = await b.evaluate((l) => DP.AU.v.lots.find((x) => x.id === l).by, L1);
  ok(r.ok && held === teams[2][0] && /just changed/.test(await toasts(b)), 'a quick bid a moment after the price changed is held back ("That card just changed")');
  await b.waitForTimeout(1700);
  await b.click(`[data-quick="${L1}"]`);
  await b.waitForFunction((l) => DP.AU.v.lots.find((x) => x.id === l).by === DP.AU.me().t, L1, { timeout: 5000 }).catch(() => {});
  const lb = await b.evaluate((l) => { const L = DP.AU.v.lots.find((x) => x.id === l); return [L.bid, L.by]; }, L1);
  ok(lb[1] === teams[1][0], `after a moment the same tap bids (${lb})`);
  // a plain bid is not "Your max"
  await b.waitForTimeout(300);
  const card1 = await b.$eval(`[data-quick="${L1}"], .aur-lot`, () => document.querySelector('.aur-lot').innerText);
  // (the max box's label for screen readers says "Your max bid on … in $M": the meta line is what counts)
  ok(!/Your max:? \$/.test(card1), 'a plain bid isn\'t shown as "Your max"' + (/Your max:? \$/.test(card1) ? ': ' + card1.replace(/\n+/g, ' / ') : ''));
  r = await b.evaluate((l) => DP.AU.act({ type: 'max', pid: DP.AU.v.lots.find((x) => x.id === l).pid, amt: 300 }), L1);
  await b.waitForTimeout(500);
  ok(r.ok && /Your max: \$3\.0M/.test(await b.$eval('.aur-lot', (x) => x.innerText)), 'a max bid shows as "Your max: $3.0M"');
  // ---------------------------------------------------------------- a max with no open spots says it can't bid yet
  r = await cm.evaluate((t) => DP.AU.act({ type: 'cm.team', team: t, spots: 0 }), teams[2][0]);
  ok(r && r.ok, 'commissioner sets C\'s open spots to 0');
  await c.waitForFunction((t) => DP.AU.v.teams.find((x) => x.t === t).spots === 0, teams[2][0]);
  await R.open(c); await R.type(c, 5); const noRoom = await c.evaluate(() => [document.querySelector('#aur-bmx').disabled, document.querySelector('#aur-bmh').textContent]);
  ok(noRoom[0] && /roster is full/.test(noRoom[1]), 'C, with no open spots, can\'t set a max in the window, and reads why: ' + noRoom[1]); await R.shut(c); await toasts(c);
  // room for less than the next bid: the max is taken, and the answer says it can't bid yet
  const c0 = await cm.evaluate((t) => DP.AU.v.teams.find((x) => x.t === t).budget, teams[2][0]);
  r = await cm.evaluate((t) => DP.AU.act({ type: 'cm.team', team: t, spots: 1, budget: 100, force: true }), teams[2][0]); await c.waitForFunction((t) => DP.AU.v.teams.find((x) => x.t === t).budget === 100, teams[2][0]);
  await R.max(c, L1, 5);
  await c.waitForTimeout(800);
  const cT = await toasts(c);
  ok(/can't bid yet/.test(cT) && /most you can bid/.test(cT), 'C\'s max with $1.0M left: "It can\'t bid yet", and why: ' + cT.slice(0, 200));
  const cMeta = await c.$eval('.aur-lot[data-l="' + L1 + '"] [data-quick]', (x) => [x.disabled, x.title]); await R.open(c, L1); const cWin = await c.innerText('#aur-bmh'); await R.shut(c);
  ok(cMeta[0] && /most you can bid/i.test(cMeta[1]) && /waiting/.test(cWin), 'C\'s bid button is off and says why, and so does his window: ' + cMeta[1] + ' / ' + cWin);
  // C takes the max back first: once C has room again it would bid at once (as it should) and outbid B before B leaves
  r = await c.evaluate((l) => DP.AU.act({ type: 'max', pid: DP.AU.v.lots.find((x) => x.id === l).pid, amt: 0 }), L1);
  ok(r && r.ok, 'C clears the max');
  await cm.evaluate(([t, b]) => DP.AU.act({ type: 'cm.team', team: t, spots: 6, budget: b, force: true }), [teams[2][0], c0]);
  // ---------------------------------------------------------------- since you were last here
  await b.waitForFunction(() => DP.AU.seq >= DP.AU.v.seq);
  await b.goto('about:blank');   // B puts the phone away (the page saves what B has seen)
  await c.waitForFunction((t) => DP.AU.v.teams.find((x) => x.t === t).spots === 6, teams[2][0]);
  r = await c.evaluate((l) => DP.AU.act({ type: 'bid', lot: l, amt: 400 }), L1);   // over B's $3M max
  const r2 = await cm.evaluate(([p, t]) => DP.AU.act({ type: 'cm.assign', pid: p, team: t, amt: 250, why: 'test' }), [pool[1], teams[1][0]]);
  const r3 = await a.evaluate((pid) => DP.AU.act({ type: 'nominate', pid: pid, amt: 100 }), pool[2]);
  const r4 = await c.evaluate(() => DP.AU.act({ type: 'chat', text: 'see you all tomorrow' }));
  ok(r.ok && r2.ok && r3.ok && r4.ok, 'while B is away: C outbids B, B is entered as winning a player, A puts one up, C chats');
  const b2 = await bCtx.newPage();
  await b2.goto(URL0 + '/#/auction-room');
  await b2.waitForSelector('.aur-since', { timeout: 10000 }).catch(() => {});
  const since = await b2.evaluate(() => (document.querySelector('.aur-since') || {}).innerText || '');
  console.log('    since:', since.replace(/\n+/g, ' / '));
  ok(/Since you were last here/.test(since), 'back in the room, B gets "Since you were last here"');
  ok(/You won/.test(since) && /Outbid on/.test(since) && /1 player put up/.test(since) && /message/.test(since), 'it lists the win, the outbid lot, the player put up and the chat');
  // a name in it opens his card, and so does an alert's link (?lot=), once: with thirty players up a manager who tapped "Outbid on him" had to look for him
  const onCard = (n) => b2.waitForFunction((x) => { const h = document.querySelector('#modal-bg.open .aur-pcard') && document.querySelector('#modal-body h2'); return !!h && h.textContent.indexOf(x) === 0; }, n, { timeout: 6000 }).then(() => true, () => false);
  const shutCard = async () => { await b2.click('#modal-close'); await b2.waitForFunction(() => !document.querySelector('#modal-bg.open')); await b2.waitForTimeout(300); }, outN = await b2.innerText('.aur-since .bad .plink');
  await b2.tap('.aur-since .bad .plink'); ok(await onCard(outN), 'the name in "Outbid on ..." opens his card: ' + outN); await shutCard();
  await b2.evaluate((l) => { location.hash = '#/auction-room?lot=' + l; }, L1); const byLink = await onCard(outN), adr = await b2.evaluate(() => location.hash); await shutCard();
  ok(byLink && adr === '#/auction-room', 'an alert about one player opens the room with his card on it, and the address forgets him: ' + adr);
  // the line that stays on top: what he can bid leads to why
  await b2.tap('#aur-bar .aur-me a[href*="s=team"]'); ok(await b2.waitForFunction(() => /[?&]s=team/.test(location.hash) && document.querySelector('#aur-mine').getClientRects().length > 0, null, { timeout: 5000 }).then(() => true, () => false), '"Can bid up to" in the line on top opens My team, where it is worked out');
  // the names the search finds lie over that line, not under it (at the top and further down)
  await b2.evaluate(() => { location.hash = '#/auction-room'; }); await b2.waitForSelector('.aur-since'); await b2.tap('#gsearch'); await b2.keyboard.type('mar'); await b2.waitForSelector('.search .results.open button');
  const under = await b2.evaluate(() => [...document.querySelectorAll('.search .results button')].filter((x) => { const r = x.getBoundingClientRect(), h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.bottom < innerHeight * .6 && !(h && x.contains(h)); }).map((x) => x.textContent));
  ok(!under.length, 'what the search finds is over the money line: ' + (under.join(' | ') || 'every name can be tapped')); await b2.fill('#gsearch', ''); await b2.evaluate(() => document.activeElement.blur()); await b2.waitForTimeout(300);
  // the outbid player is told by his card too: a red edge and "Outbid" beside the price, found with one tap from the note
  await b2.tap('.aur-since [data-filter=mine]'); await b2.waitForTimeout(500);
  const mineCards = await b2.$$eval('.aur-lot', (xs) => xs.map((x) => [x.className, /Outbid/.test(x.innerText)]));
  ok(mineCards.length === 1 && /\bout\b/.test(mineCards[0][0]) && mineCards[0][1], '"Show my bids" leaves the one B bid on, marked "Outbid": ' + JSON.stringify(mineCards));
  await b2.tap('[data-filter=all]');
  await b2.click('.aur-since [data-act=seen]');
  await b2.waitForTimeout(300);
  ok(!(await b2.$('.aur-since')), '"Got it" clears it');
  await b2.reload(); await b2.waitForSelector('.aur-lot'); await b2.waitForTimeout(1200);
  ok(!(await b2.$('.aur-since')), 'and it stays cleared after a reload');
  // ---------------------------------------------------------------- alerts with the room closed
  // the phone's push service is the stand-in: PushManager.subscribe() hands back that device's subscription (headless
  // Chromium has no push service of its own); the rest is real: the page's helper (assets/push-sw.js) registers, the
  // server encrypts each alert for the device and signs it, and the stand-in reads it with the device's key
  const dB = PS.device('phoneB');
  await bCtx.grantPermissions(['notifications'], { origin: URL0 });
  await bCtx.addInitScript((sub) => {
    const K = 'test_push_sub', mk = (key) => ({ endpoint: sub.endpoint, expirationTime: null, options: { applicationServerKey: key }, toJSON: () => sub, unsubscribe: () => { localStorage.removeItem(K); return Promise.resolve(true); } });
    if (window.PushManager) {
      PushManager.prototype.subscribe = function (o) { localStorage.setItem(K, '1'); return Promise.resolve(mk(o.applicationServerKey)); };
      PushManager.prototype.getSubscription = function () { return Promise.resolve(localStorage.getItem(K) ? mk(null) : null); };
    }
  }, dB.sub);
  await b2.reload(); await b2.waitForSelector('.aur-lot');
  await b2.waitForSelector('.aur-alnote', { timeout: 5000 }).catch(() => {});
  const note = await b2.evaluate(() => (document.querySelector('.aur-alnote') || {}).innerText || '');
  ok(/Get told when you're outbid/.test(note) && /room closed/.test(note), 'the room suggests alerts with the room closed: ' + note.replace(/\n+/g, ' / '));
  // (Safari's and Firefox's engines get no push service from Playwright: there only the rest is checked, email included)
  const PUSH = !process.env.DP_BROWSER || process.env.DP_BROWSER === 'chromium';
  await b2.click('.aur-alnote [data-alerts]');
  let k0 = PS.got.length;
  if (!PUSH) ok(await b2.waitForSelector('#aur-al form[data-alf=mail]', { timeout: 8000 }).then(() => 1, () => 0), 'without a push service the window offers email');
  else {
  await b2.waitForSelector('#aur-al [data-al=won]', { timeout: 8000 }).catch(async () => console.log('    alerts window:', await b2.evaluate(() => [(document.querySelector('#aur-al') || {}).innerText, window.isSecureContext, typeof window.PushManager, 'serviceWorker' in navigator, window.Notification && Notification.permission])));
  await b2.screenshot({ path: path.join(SP, 'aur-mgr-alerts.png') });
  // (it opened at the sounds, with this button two and a half screens further down)
  const seesOn = await b2.evaluate(() => { const r = document.querySelector('#aur-al [data-al=won]').getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom), innerHeight]; }); ok(seesOn[0] > 0 && seesOn[1] < seesOn[2], '"Turn on alerts" opens at the switch for this device: it stands at ' + seesOn.join(', '));
  await b2.click('#aur-al [data-al=won]');
  await b2.waitForSelector('#aur-al [data-al=wtest]', { timeout: 8000 }).catch(() => {});
  const on1 = await b2.evaluate(() => [document.querySelector('#aur-al').innerText, navigator.serviceWorker.getRegistration('assets/aupush/').then((r) => r && r.scope)]);
  const scope = await b2.evaluate(() => navigator.serviceWorker.getRegistration('assets/aupush/').then((r) => (r ? r.scope : '')));
  ok(/On for this device/.test(on1[0]) && /\/assets\/aupush\/$/.test(scope), 'Turn on for this device: on, with the helper under its own scope (' + scope + ')');
  k0 = PS.got.length;
  await b2.click('#aur-al [data-al=wtest]');
  await (async () => { for (let i = 0; i < 60 && !PS.to('phoneB', k0).length; i++) await wait(50); })();
  const tp = PS.to('phoneB', k0)[0];
  ok(tp && !tp.why.length && /^🔔 Test: alerts for /.test(tp.msg.body) && tp.msg.url === '#/auction-room', 'Send a test: the push reaches the phone, signed and readable only by it: ' + (tp && tp.msg.body));
  }
  // what to send: wins off
  await b2.click('#aur-al [data-alk=won]');
  await b2.waitForTimeout(500);
  const kinds = await b2.evaluate(() => DP.AU.api('GET', '/api/alerts').then((j) => j.kinds));
  ok(kinds && kinds.won === false && kinds.bids === true, 'unticking "Players you win" is saved on the server');
  await b2.click('#aur-al [data-alk=won]'); await b2.waitForTimeout(400);
  // one that can't be saved goes back to what it was
  await b2.route('**/api/alerts', (q) => q.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":false,"err":"Not now"}' })); await b2.click('#aur-al [data-alk=won]'); await b2.waitForTimeout(400);
  ok(await b2.isChecked('#aur-al [data-alk=won]') && /Not now/.test(await b2.textContent('#aur-almsg')), '... and one the server turns down goes back');
  await b2.unroute('**/api/alerts'); let lostAl = cutOff = 1; await b2.route('**/api/alerts', async (q) => { if (!lostAl || q.request().method() !== 'POST') return q.fallback(); lostAl = 0; await q.fetch(); return q.abort('connectionreset'); }); await b2.click('#aur-al [data-alk=won]'); await b2.waitForFunction(() => /This is how your alerts stand now/.test(document.querySelector('#aur-almsg').textContent), null, { timeout: 9000 }).catch(() => {});
  ok(!lostAl && !(await b2.isChecked('#aur-al [data-alk=won]')) && (await b2.evaluate(() => DP.AU.api('GET', '/api/alerts').then((j) => j.kinds.won))) === false, '... and one that was saved, its answer lost, shows as it is saved'); cutOff = 0; await b2.click('#aur-al [data-alk=won]'); await b2.waitForTimeout(400); await b2.unroute('**/api/alerts');
  // email with a code
  let m0 = MS.mails.length;
  await b2.fill('#aur-alm', 'manager.b@example.com');
  await b2.click('#aur-al form[data-alf=mail] button');
  await (async () => { for (let i = 0; i < 60 && MS.mails.length <= m0; i++) await wait(50); })();
  const code = MS.mails[m0] && (/: (\d{6})/.exec(MS.text(MS.mails[m0])) || [])[1];
  await b2.waitForSelector('#aur-alc');
  ok(!!code && MS.mails[m0].to === 'manager.b@example.com', 'Send me a code: a six-digit code by email');
  await b2.fill('#aur-alc', code);
  // a tick under "What to send" draws the window again: the code typed so far stays
  await b2.click('#aur-al [data-alk=won]'); await b2.waitForTimeout(500); await b2.click('#aur-al [data-alk=won]'); await b2.waitForTimeout(500);
  ok(await b2.$eval('#aur-alc', (i) => i.value) === code, '... the code typed is still there after a tick under "What to send"'); await b2.fill('#aur-alc', code);
  await b2.click('#aur-al form[data-alf=code] button');
  await b2.waitForSelector('#aur-al [data-al=mtest]', { timeout: 5000 }).catch(() => {});
  ok(/✓ To m•••@example\.com/.test(await b2.$eval('#aur-al', (x) => x.innerText)), 'the code turns email alerts on (the address shown masked)');
  await b2.screenshot({ path: path.join(SP, 'aur-mgr-alerts-on.png') });
  await b2.click('#aur-al [data-al=close]');
  await b2.waitForTimeout(400);
  ok(!(await b2.$('.aur-alnote')), 'with alerts on, the room\'s note is gone');
  // an outbid with the room closed: a push to the phone, then one email
  const bLead = await b2.evaluate(() => { const me = DP.AU.me().t; const L = DP.AU.v.lots.find((x) => x.by !== me); return L ? L.id : ''; });
  r = await b2.evaluate((l) => DP.AU.act({ type: 'bid', lot: l, amt: window.DPA.nextBid(DP.AU.state(), DP.AU.v.lots.find((x) => x.id === l)) }), bLead);
  await b2.goto('about:blank');
  k0 = PS.got.length; m0 = MS.mails.length;
  const nb = await c.evaluate((l) => { const L = DP.AU.v.lots.find((x) => x.id === l); return DP.AU.act({ type: 'bid', lot: l, amt: window.DPA.nextBid(DP.AU.state(), L) }); }, bLead);
  if (PUSH) await (async () => { for (let i = 0; i < 80 && !PS.bodies('phoneB', k0).some((x) => /Outbid/.test(x)); i++) await wait(50); })();
  if (PUSH) ok(r.ok && nb.ok && PS.bodies('phoneB', k0).some((x) => /^⚠️ Outbid on .*: .* leads at \$/.test(x)), 'outbid with the room closed: the phone gets it: ' + PS.bodies('phoneB', k0).join(' | '));
  await (async () => { for (let i = 0; i < 100 && MS.mails.length <= m0; i++) await wait(50); })();
  ok(MS.mails.length > m0 && /Outbid on/.test(MS.text(MS.mails[m0])) && MS.text(MS.mails[m0]).indexOf(URL0 + '/#/auction-room') >= 0, '... and an email a moment later, with the link to the room');
  await b2.goto(URL0 + '/#/auction-room'); await b2.waitForSelector('.aur-lot');
  // the commissioner sees who has alerts on, to nudge the rest
  await cm.goto(URL0 + '/#/auction-admin'); await cm.waitForSelector('[data-srv=devices]');
  await cm.click('[data-srv=devices]'); await cm.waitForSelector('#aur-srv table', { timeout: 5000 }).catch(() => {});
  const alTxt = await cm.$eval('#aur-srv', (x) => x.innerText).catch(() => '');
  ok(/Alerts with the room closed \(notifications and email\): 1 of 14 teams/.test(alTxt) && /None yet:/.test(alTxt) && !/manager\.b@/.test(alTxt), 'the commissioner\'s Devices view says which teams have alerts on: ' + alTxt.split('\n')[0].slice(0, 120));
  // ---------------------------------------------------------------- ★ my list: saved on the server, said when he's put up
  await sec(b2, 'nom');
  const wp = await b2.$eval('#aur-nom [data-want]', (x) => x.dataset.want);
  await b2.click('#aur-nom [data-want="' + wp + '"]');
  await b2.waitForFunction((p) => { const x = document.querySelector('#aur-nom [data-want="' + p + '"]'); return x && x.getAttribute('aria-pressed') === 'true'; }, wp, { timeout: 5000 }).catch(() => {});
  await b2.waitForTimeout(500);
  const srvWant = await b2.evaluate(() => DP.AU.api('GET', '/api/alerts').then((j) => j.want));
  ok(Array.isArray(srvWant) && srvWant.indexOf(wp) >= 0, 'tap ☆ in Nominate: the player is on the team\'s list, on the server (' + srvWant + ')');
  // the list follows the team: this phone's own copy wiped, a reload brings it back from the server
  await b2.evaluate(() => Object.keys(localStorage).filter((k) => /aur_want_/.test(k)).forEach((k) => localStorage.removeItem(k)));
  await b2.reload(); await b2.waitForSelector('#aur-nom [data-want]');   // (a phone draws only the part that shows)
  await b2.waitForFunction((p) => { const x = document.querySelector('#aur-nom [data-want="' + p + '"]'); return x && x.getAttribute('aria-pressed') === 'true'; }, wp, { timeout: 15000 }).catch(() => {});
  ok(await b2.evaluate((p) => { const x = document.querySelector('#aur-nom [data-want="' + p + '"]'); return !!x && x.getAttribute('aria-pressed') === 'true'; }, wp), '... and after a reload with this device\'s copy gone, the star is still on (the list is the team\'s, on the server)');
  // the list's answer in before the auction's own (a busy server): kept until the room knows whose list it is
  const starOn = (p, on) => b2.waitForFunction(([x, y]) => { const s = document.querySelector('#aur-nom [data-want="' + x + '"]'); return !!s && s.getAttribute('aria-pressed') === String(y); }, [p, on], { timeout: 15000 }).then(() => true, () => false), b2Al = () => fetch(URL0 + '/api/alerts', { headers: { Authorization: 'Bearer ' + b2Tok } }).then((x) => x.json()), b2Tok = await b2.evaluate(() => DP.AU.conn.token);
  await b2.evaluate(() => Object.keys(localStorage).filter((k) => /aur_want_/.test(k)).forEach((k) => localStorage.removeItem(k)));
  let first = ''; const VIEW = /\/api\/(state|since)/, ALR = /\/api\/alerts$/, seen1 = (x) => { if (ALR.test(x.url()) && x.request().method() === 'GET') first += 'list '; else if (VIEW.test(x.url())) first += 'auction '; };
  b2.on('response', seen1); await b2.route(VIEW, async (x) => { await wait(1200); await x.continue().catch(() => {}); });
  await b2.reload(); await b2.waitForSelector('#aur-nom [data-want]'); const late = await starOn(wp, true); await b2.unroute(VIEW); b2.off('response', seen1);
  ok(late && /^list .*auction/.test(first), '... also when the list comes before the auction itself (' + first.trim() + ')');
  // the page gone right after the tap, before the server heard of it: a star, a star taken off and a "hide him" are sent when it's back
  const wq = await b2.$eval('#aur-nom [data-want][aria-pressed=false]', (x) => x.dataset.want), gone = async (f) => {
    let cut = 0; await b2.route(ALR, async (x) => { if (x.request().method() !== 'POST') return x.continue(); cut++; await wait(1500); await x.abort().catch(() => {}); });
    await f(); for (let i = 0; i < 100 && !cut; i++) await wait(50); await b2.goto('about:blank'); await b2.unroute(ALR); return cut;
  }, back = async (f) => { await b2.goto(URL0 + '/#/auction-room?s=nom'); await b2.waitForSelector('#aur-nom [data-want]'); for (let i = 0; i < 100; i++) { if (f(await b2Al())) return true; await wait(100); } return false; };
  let cut = await gone(() => b2.tap('#aur-nom [data-want="' + wq + '"]')), had = (await b2Al()).want.indexOf(wq) >= 0;
  ok(cut === 1 && !had && await back((j) => j.want.indexOf(wq) >= 0) && await starOn(wq, true), 'a star tapped and the page gone before the server had it: it is sent when the page is back, and still on');
  cut = await gone(() => b2.tap('#aur-nom [data-want="' + wq + '"]')); had = (await b2Al()).want.indexOf(wq) >= 0;
  ok(cut === 1 && had && await back((j) => j.want.indexOf(wq) < 0) && await starOn(wq, false), '... the same for a star taken off');
  cut = await gone(() => b2.evaluate((p) => { DP.AU.hideToggle(p, true); }, wq)); had = !!(await b2Al()).hide[wq];
  ok(cut === 1 && !had && await back((j) => !!j.hide[wq]) && await b2.evaluate((p) => !!DP.AU.hides()[p], wq), '... and for a player hidden');
  ok(await b2.evaluate(() => !Object.keys(localStorage).some((k) => /aur_sent_/.test(k))), '... and nothing is left waiting on this phone');
  // no network at the tap: the star stays, the room says it is kept, and it goes with the next news
  cutOff = true; await b2.route(ALR, (x) => x.abort()); await b2.evaluate(() => { window._toasts = []; }); await b2.evaluate((p) => { DP.AU.hideToggle(p, false); }, wq); await b2.waitForFunction(() => window._toasts.length).catch(() => {}); await b2.tap('#aur-nom [data-want="' + wq + '"]');
  await b2.waitForTimeout(300); const kept2 = [await toasts(b2), await starOn(wq, true), (await b2Al()).want.indexOf(wq) >= 0]; await b2.unroute(ALR); cutOff = false; await cm.evaluate(() => DP.AU.act({ type: 'chat', text: 'All good?' }));
  let k2; for (let i = 0; i < 100; i++) { k2 = await b2Al(); if (k2.want.indexOf(wq) >= 0 && !k2.hide[wq]) break; await wait(100); }
  ok(/Your list is kept on this device and sent when the server answers/.test(kept2[0]) && kept2[1] && !kept2[2] && k2.want.indexOf(wq) >= 0 && !k2.hide[wq] && await starOn(wq, true), 'a star tapped with no network stays, the room says so, and the server has it once it answers: ' + kept2[0].split(' | ').pop());
  await b2.tap('#aur-nom [data-want="' + wq + '"]'); for (let i = 0; i < 60 && (await b2Al()).want.indexOf(wq) >= 0; i++) await wait(50);
  // another team puts him up with B's room closed: B's phone is told
  await b2.goto('about:blank');
  k0 = PS.got.length;
  r = await c.evaluate((pid) => DP.AU.act({ type: 'nominate', pid: pid, amt: 100 }), wp);
  if (PUSH) await (async () => { for (let i = 0; i < 80 && !PS.bodies('phoneB', k0).some((x) => /on your list/.test(x)); i++) await wait(50); })();
  if (PUSH) ok(r && r.ok && PS.bodies('phoneB', k0).some((x) => /^★ .+ \(on your list\) is up for bids: .+ leads at \$/.test(x)), 'another team puts him up with the room closed: the phone is told: ' + (r && r.err ? r.err : PS.bodies('phoneB', k0).join(' | ')));
  await b2.goto(URL0 + '/#/auction-room'); await b2.waitForSelector('.aur-lot');
  const wLot = await b2.evaluate((p) => { const L = DP.AU.v.lots.find((x) => x.pid === p); const card = L && document.querySelector('.aur-lot [data-want="' + p + '"]'); return [!!L, !!card && card.getAttribute('aria-pressed')]; }, wp);
  ok(wLot[0] && wLot[1] === 'true', 'back in the room, his card has the ★ on');
  await sec(b2, 'team');
  // max bids waiting for a nomination that add up to more than the team has: said, in amber
  const wm = await b2.evaluate(async () => { const S = DP.AU.state(), me = DP.AU.me().t, room = window.DPA.room(S, me).money; const ps = Object.keys(DP.AU.pool).filter((p) => window.DPA.available(S, p) && !(DP.AU.v.my.maxes || {})[p]).slice(-3); const rs = []; for (const p of ps) rs.push(await DP.AU.act({ type: 'max', pid: p, amt: Math.round(room * 0.6 / 10) * 10 })); return { ok: rs.every((x) => x.ok), ps }; });
  await b2.waitForTimeout(400);
  const mc = await b2.$eval('#aur-mcost', (x) => [x.className, x.innerText]).catch(() => ['', '']);
  ok(wm.ok && /warn/.test(mc[0]) && /^All \d+ at their max: \$[\d.]+M of the \$[\d.]+M you have left \(\$[\d.]+M over\)\. A max only bids what you can afford/.test(mc[1]), 'waiting max bids that add up to more than the money left: said, in amber: ' + mc[1]);
  await sec(b2, 'bids');
  for (const p of wm.ps) await b2.evaluate((pid) => DP.AU.act({ type: 'max', pid: pid, amt: 0 }), p);
  // ---------------------------------------------------------------- a pause: the reason in the toast, the buttons off
  r = await cm.evaluate(() => DP.AU.act({ type: 'cm.pause', why: 'checking a contract' }));
  await b2.waitForFunction(() => DP.AU.v.paused);
  await b2.waitForTimeout(300);
  ok(r.ok && /Auction paused: checking a contract/.test(await toasts(b2)), 'a pause tells managers why: ' + (await toasts(b2)).slice(0, 80));
  const pb = await b2.$$eval('.aur-lot .aur-quick, .aur-lot [data-bidm]', (bs) => bs.map((x) => x.disabled));
  ok(pb.length > 0 && pb.every(Boolean), `while paused the Bid buttons are off (${pb})`);
  await cm.evaluate(() => DP.AU.act({ type: 'cm.resume' }));
  await b2.waitForFunction(() => !DP.AU.v.paused);
  // ---------------------------------------------------------------- the overnight stop (bids closed overnight)
  const nowMin = await cm.evaluate(() => { const d = new Date(); return d.getUTCHours() * 60 + d.getUTCMinutes(); });
  r = await cm.evaluate(([f, t]) => DP.AU.act({ type: 'cm.settings', force: true, patch: { sleep: { on: true, from: f, to: t, tz: 'UTC' }, sleepBids: false } }), [(nowMin + 1440 - 30) % 1440, (nowMin + 60) % 1440]);
  ok(r && r.ok, 'commissioner: an overnight stop that covers now, bids closed overnight' + (r && r.err ? ' (' + r.err + ')' : ''));
  await b2.waitForFunction(() => document.querySelector('.aur-clk[data-wake]'), null, { timeout: 5000 }).catch(() => {});
  const night = await b2.evaluate(() => [Array.from(document.querySelectorAll('.aur-lot .aur-clk')).map((x) => x.textContent), Array.from(document.querySelectorAll('.aur-lot .aur-quick, .aur-lot [data-bidm]')).map((x) => x.disabled), document.querySelector('#aur-bar').innerText]);
  ok(night[0].length && night[0].every((x) => /stopped/.test(x)), `overnight, the lot clocks say "stopped" (${night[0]})`);
  ok(night[1].length && night[1].every(Boolean) && /Overnight/.test(night[2]), 'overnight, the Bid buttons are off and the top of the room says when bidding opens: ' + (night[2].match(/Overnight[^\n]*/) || [''])[0]);
  await b2.screenshot({ path: path.join(SP, 'aur-mgr-night.png'), fullPage: true });
  r = await cm.evaluate(() => DP.AU.act({ type: 'cm.settings', force: true, patch: { sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' }, sleepBids: true } }));
  await b2.waitForFunction(() => !document.querySelector('.aur-clk[data-wake]') && document.querySelector('.aur-lot .aur-clk[data-ends]'), null, { timeout: 5000 }).catch(() => {});
  ok(await b2.evaluate(() => Array.from(document.querySelectorAll('.aur-lot .aur-clk')).every((x) => /\d/.test(x.textContent))), 'morning: the clocks count down again');
  // ---------------------------------------------------------------- seven or more up: one position, another order; a player hidden; "always ask"
  await cm.evaluate(() => DP.AU.act({ type: 'cm.settings', force: true, patch: { nomPerTeam: 9, openSecs: 86400 } }));
  const upn = await a.evaluate(async () => { const S = DP.AU.state(), P = DP.AU.pool, n = { F: 2, D: 3, G: 2 }, out = []; for (const p of Object.keys(P).filter((x) => window.DPA.available(S, x) && !P[x].htd)) { const k = window.DPA.sheetPos(P[p].pos); if (!n[k]) continue; const r2 = await DP.AU.act({ type: 'nominate', pid: p, amt: 100 }); if (r2.ok) { n[k]--; out.push(P[p].n); } else return r2.err; } return out; });
  await b2.waitForSelector('[data-upp=D]', { state: 'attached', timeout: 5000 }).catch(() => {});
  const cards = () => b2.$$eval('#aur-lots > .aur-lots:first-of-type .aur-lot', (cs) => cs.map((c) => { const L = DP.AU.v.lots.find((l) => l.id === c.dataset.l); return window.DPA.sheetPos(DP.AU.pool[L.pid].pos) + L.bid; })), hidn = () => b2.$eval('.aur-hidn', (x) => x.innerText).catch(() => '');
  if (Array.isArray(upn)) await b2.waitForFunction((L) => { const t = [...document.querySelectorAll('#aur-lots > .aur-lots:first-of-type .aur-lot')].map((c) => c.innerText).join(' '); return L.every((n) => t.indexOf(n) >= 0); }, upn, { timeout: 8000 }).catch(() => {});   // (every one of them is on this phone too)
  const all0 = (await cards()).length; await b2.tap('[data-upp=D]'); const onlyD = await cards(), dLine = await b2.$eval('.aur-upl', (x) => x.innerText).catch(() => '');
  ok(Array.isArray(upn) && all0 > 6 && onlyD.length >= 3 && onlyD.every((x) => x[0] === 'D') && new RegExp('^Only defensemen: ' + onlyD.length + ' of ' + all0 + '\\.').test(dLine), 'over six up: D shows the defensemen, and a line says so: ' + dLine + (Array.isArray(upn) ? '' : ' ' + upn));
  await b2.reload(); await b2.waitForSelector('.aur-upl'); ok((await cards()).join() === onlyD.join(), '... still after a reload'); await b2.tap('.aur-upl button'); await b2.tap('[data-upo]');
  const byBid = (await cards()).map((x) => +x.slice(1)); await b2.tap('[data-upo]'); const byPos = (await cards()).map((x) => x[0]).join(''); await b2.tap('[data-upo]');
  ok(byBid.length === all0 && byBid.every((x, i) => !i || x <= byBid[i - 1]) && /^F+D+G+$/.test(byPos), 'the order: highest bid first, then by position: ' + byBid.join(' ') + ', ' + byPos);
  await b2.tap('#aur-lots .plink:text-is("' + upn[0] + '")'); await b2.tap('.aur-pcard [data-hide="1"]'); await b2.waitForSelector('.aur-hidn', { timeout: 8000 }).catch(() => {});   // (a busy machine draws the tap's answer later)
  const h1 = [await hidn(), (await cards()).length]; await b2.tap('.aur-hidn button'); const h2 = await b2.$$eval('[data-unhide]', (x) => x.length); await b2.tap('[data-unhide]'); await b2.waitForSelector('.aur-hidn', { state: 'detached', timeout: 8000 }).catch(() => {});
  ok(h1[0] === '1 hidden, show' && h1[1] === all0 - 1 && h2 === 1 && !(await hidn()) && (await cards()).length === all0, 'a player hidden from his card: gone from the list, "1 hidden, show" at its end, and back: ' + h1);
  // the arrow at the end of the row of buttons: tapped again and again on one spot it never leaves a button under the thumb, and at the end it goes back
  const vpA = b2.viewportSize(), rows = []; for (const w of [320, 375]) { await b2.setViewportSize({ width: w, height: 667 }); await b2.waitForTimeout(300); await b2.evaluate(() => { const r = document.querySelector('.aur-chips'); r.scrollLeft = 0; r.scrollIntoView({ block: 'center' }); }); await b2.waitForTimeout(300);
    const sp = await b2.$eval('.aur-chr .famnext', (x) => { const r = x.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }), hit = () => b2.evaluate((s) => { const r = document.querySelector('.aur-chips'), at = document.elementFromPoint(s[0], s[1]); return [at && at.className, r.scrollLeft < 2 ? 'start' : r.scrollLeft > r.scrollWidth - r.clientWidth - 2 ? 'end' : 'on the way'].join(' '); }, sp), was = await b2.evaluate(() => localStorage.getItem('aur_upf')), h = [];
    for (let i = 0; i < 6; i++) { await b2.touchscreen.tap(sp[0], sp[1]); await b2.waitForTimeout(400); h.push(await hit()); } const clear = await b2.evaluate(() => document.querySelector('[data-upo]').getBoundingClientRect().right <= document.querySelector('.aur-chr .famnext').getBoundingClientRect().left + 2); await b2.waitForTimeout(900); await b2.touchscreen.tap(sp[0], sp[1]); await b2.waitForTimeout(700); h.push(await hit());
    rows.push(clear && h.every((x) => /^famnext/.test(x)) && h[5] === 'famnext end' && h[6] === 'famnext start' && was === await b2.evaluate(() => localStorage.getItem('aur_upf')) ? '' : w + ': ' + h.join(', ')); }
  await b2.setViewportSize(vpA); ok(!rows.join(''), 'the arrow by the buttons over the players keeps its place to the end of the row, clear of the order, and then goes back' + (rows.join('') ? ': ' + rows.join(' | ') : ''));
  // a message on a phone stands on nothing in the room, wherever the page is: not the money line, not the lowest Bid button. With a window open it's at the foot; and with the page moved up by an iPhone's keyboard it's in sight
  await b2.setViewportSize({ width: 375, height: 667 }); await b2.waitForTimeout(300);
  const msg = await b2.evaluate(async () => { const out = [], T = () => document.querySelector('#toast').getBoundingClientRect(), w = (ms) => new Promise((r) => setTimeout(r, ms));
    for (const y of [0, 200, 420, 700]) { window.scrollTo(0, y); await w(80); DP.U.toast('$1.8M bid on a player is in', 20000); const t = T(), e = document.querySelector('#toast'), at = {}; e.style.display = 'none';   // (what's under it)
      for (let x = t.left + 1; x < t.right; x += 12) for (let z = Math.max(1, t.top); z <= t.bottom; z += 6) { const u = document.elementFromPoint(x, z); if (!u || !u.closest('.top')) at[u ? u.closest('button, a, .aur-me, .aur-lot, #main') ? u.innerText.trim().slice(0, 30) : u.className : '-'] = 1; } out.push(Object.keys(at).join('+')); e.style.display = 'block'; }
    const vv = window.visualViewport, set = (k, v) => Object.defineProperty(vv, k, { get: () => v, configurable: true }); set('offsetTop', 150); set('height', 400); vv.dispatchEvent(new Event('scroll')); const k = T().top; delete vv.offsetTop; delete vv.height; vv.dispatchEvent(new Event('scroll')); const k1 = T().top;
    document.querySelector('.aur-lot [data-bidm]:not([disabled])').click(); await w(200); const m = T().top; return [out.join(''), Math.round(k), Math.round(k1), Math.round(m)]; });
  await b2.keyboard.press('Escape'); await b2.evaluate(() => { document.querySelector('#toast').style.display = 'none'; window.scrollTo(0, 0); }); await b2.setViewportSize(vpA);
  ok(!msg[0] && msg[1] >= 150 && msg[1] < 200 && msg[2] >= 0 && msg[2] < 20 && msg[3] > 450, 'a message on a phone covers no button of the room and not the money line: ' + JSON.stringify(msg));
  // "find a player" among those who are up: whatever the buttons beside it leave out, and still there with its text when a bid draws the page again
  await b2.evaluate(() => { document.querySelector('#aur-filter [data-filter=list]').click(); }); const none = await b2.$eval('#aur-lots', (x, n) => x.innerText.indexOf(n) < 0, upn[2]); await b2.tap('[data-act=find]'); const f0 = await b2.evaluate(() => { window.fq = document.querySelector('#aur-upq'); const c = document.querySelector('.aur-findb').getBoundingClientRect(), x = document.querySelector('[data-act=findx]').getBoundingClientRect(); return [document.activeElement === window.fq, Math.min(c.width, c.height, x.width, x.height) >= 40]; });
  const ln = (n) => n.split(' ').slice(1).join(' ').toLowerCase(), found = () => b2.evaluate(() => [document.querySelector('#aur-find p').innerText, document.activeElement === window.fq && window.fq.isConnected && window.fq.value, [...document.querySelectorAll('#aur-lots .aur-lot')].map((c) => DP.AU.pool[DP.AU.v.lots.find((l) => l.id === c.dataset.l).pid].n).join()]);
  await b2.keyboard.type(ln(upn[2])); await b2.waitForTimeout(150); const f1 = await found(), v0 = await b2.evaluate(() => DP.AU.v.v); await cm.evaluate(() => DP.AU.act({ type: 'cm.settings', force: true, patch: { nomPerTeam: 8 } }));
  const oth = await b2.evaluate((n) => { const AU0 = DP.AU, S = DP.AU.state(), v = DP.AU.v, L = AU0.order(v).reverse().find((l) => n.indexOf(DP.AU.pool[l.pid].n) < 0 && l.by !== v.me.t); return L ? DP.AU.act({ type: 'bid', lot: L.id, amt: window.DPA.nextBid(S, L) }).then((x) => x.ok ? 'a bid came in' : x.err) : 'nobody to bid on'; }, [upn[2], upn[0], upn[upn.length - 1]]); await b2.waitForFunction((x) => DP.AU.v.v > x + 1 || DP.AU.v.v > x, v0); await b2.waitForTimeout(400); const f2 = await found();
  ok(none && f0.join() === 'true,true' && f1[0] === '1 of ' + all0 + ' who are up' && f1[1] === ln(upn[2]) && f1[2] === upn[2] && f2.join() === f1.join(), 'over six up: a player is found by his name, and the box keeps its place, its text and the keyboard when the page changes: ' + JSON.stringify([none, f0, f1, oth, f2]));
  const nup = await b2.evaluate(() => { const S = DP.AU.state(), P = DP.AU.pool, sh = (p) => P[p].n.split(' ').slice(1).join(' '), up = DP.AU.v.lots.map((l) => P[l.pid].n.toLowerCase()); const p = Object.keys(P).find((x) => window.DPA.available(S, x) && sh(x).length > 5 && !up.some((n) => n.indexOf(sh(x).toLowerCase()) >= 0)); return [p, P[p].n]; });
  await b2.fill('#aur-upq', ln(nup[1])); await b2.waitForTimeout(150); const f3 = await b2.evaluate((p) => [document.querySelector('#aur-find p').innerText, ['nom', 'pre', 'q'].map((k) => (document.querySelector('#aur-lots [data-' + k + '="' + p + '"]') ? k : '')).join(''), !!window.DPA.canNominate(DP.AU.state(), DP.AU.me().t, DP.AU.now())], nup[0]);
  await b2.tap('#aur-lots [data-q="' + nup[0] + '"]'); const qm = await b2.waitForSelector('#modal-bg.open [data-qm=""]', { timeout: 1500 }).catch(() => null); if (qm) await qm.tap(); await b2.waitForTimeout(400); const inQ = await b2.evaluate((p) => DP.AU.queue().items.some((i) => i.pid === p), nup[0]); await b2.tap('#aur-lots [data-q="' + nup[0] + '"]'); await b2.waitForTimeout(300);
  await b2.fill('#aur-upq', 'zzzz'); await b2.waitForTimeout(150); const f4 = await b2.$eval('#aur-lots', (x) => x.innerText); await b2.tap('[data-act=findx]'); await b2.tap('#aur-filter [data-filter=all]'); await b2.waitForTimeout(150);
  ok(f3[0] === 'Nobody who\'s up fits "' + ln(nup[1]) + '"' && f3[1] === (f3[2] ? '' : 'nom') + 'preq' && inQ && /^Nobody in the pool fits that either/.test(f4) && !(await b2.isVisible('#aur-upq')) && (await cards()).length === all0, 'nobody of that name is up: it says so, and he can be put up, given a max or queued from there: ' + JSON.stringify([f3, inQ, f4]));
  // ("Put him up": 300, a player whose line of numbers needs two lines pushes it down by one, 5 px of the button under the keyboard)
  // a small phone: the boxes' buttons end above the keyboard (an iPhone SE's leaves 290 px) and stand still while an amount is typed; the lowest bid needs no keyboard; a card is as tall when you lead as before
  const vp0 = b2.viewportSize(), foot = (q) => b2.$eval(q, (x) => Math.round(x.getBoundingClientRect().bottom)); await b2.setViewportSize({ width: 360, height: 640 }); await b2.reload(); await b2.waitForSelector('.aur-lot [data-bidm]:not([disabled])'); await b2.waitForTimeout(400);
  await b2.tap('.aur-lot [data-bidm]:not([disabled])'); await b2.waitForSelector('#aur-bmx'); const bx = [await foot('#aur-bmx')]; for (const a of ['0.1', '900', '']) { await b2.fill('#aur-bma', a); bx.push(await foot('#aur-bmn')); } await b2.keyboard.press('Escape');
  await b2.evaluate(() => { const S = DP.AU.state(); DP.AU.h.nominateModal(Object.keys(DP.AU.pool).find((p) => window.DPA.available(S, p))); }); await b2.waitForSelector('#aur-nok'); await b2.waitForTimeout(100); const nx2 = [await foot('#aur-nok'), await b2.evaluate(() => document.activeElement.tagName)]; await b2.keyboard.press('Escape');
  await b2.evaluate((n) => { const S = DP.AU.state(), L = S.lots.find((l) => DP.AU.pool[l.pid].n === n); return DP.AU.act({ type: 'max', pid: L.pid, amt: window.DPA.nextBid(S, L) + 100 }); }, upn[upn.length - 1]); await b2.waitForSelector('.aur-lot.lead'); await b2.waitForTimeout(400);
  const tall = () => b2.$$eval('.aur-lot', (x) => x.map((c) => [/ lead/.test(c.className) ? 1 : 0, Math.round(c.querySelector('.aur-lb').getBoundingClientRect().height)])), t9 = await tall(), l9 = t9.filter((x) => x[0]).map((x) => x[1]), o9 = t9.filter((x) => !x[0]).map((x) => x[1]);
  ok(Math.max(...bx) <= 290 && Math.max(...bx) - Math.min(...bx) <= 8 && nx2[0] <= 300 && nx2[1] !== 'INPUT' && l9.length && o9.length && Math.max(...l9) <= Math.max(...o9), 'a small phone: the bid box\'s buttons end at ' + bx.join(', ') + ' px, "Put him up" at ' + nx2.join(', ') + '; the price line of a player you lead is ' + l9.join() + ' px tall, of the others ' + o9.join());
  await b2.setViewportSize(vp0); await b2.reload(); await b2.waitForSelector('.aur-lot'); await b2.waitForTimeout(400);
  // hidden, then a ★ on him: in the list again. (Quiet hours in the alerts name who would go in them: every clock here ends within a day)
  await b2.tap('#aur-lots .plink:text-is("' + upn[0] + '")'); await b2.tap('.aur-pcard [data-hide="1"]'); await b2.waitForFunction(() => document.querySelector('.aur-hidn'));
  await b2.evaluate((n) => { const L = DP.AU.v.lots.find((l) => DP.AU.pool[l.pid].n === n); return DP.AU.wantToggle(L.pid); }, upn[0]); await b2.waitForTimeout(600);
  ok(!(await hidn()) && (await cards()).length === all0 && !Object.keys(await b2.evaluate(() => DP.AU.hides())).length, 'a ★ on a hidden player brings him back');
  // the bell on one player: under Alerts by name, one press opens his own window, which says where the messages go; off takes it out of the list
  const bp = await b2.evaluate((n) => { const L = DP.AU.v.lots.find((l) => DP.AU.pool[l.pid].n === n); return L.pid; }, upn[2]); await b2.evaluate((p) => DP.AU.tellSend({ [p]: { up: true, out: true, hour: true } }), bp);
  await b2.click('.aur-noprint[data-alerts]'); await b2.waitForSelector('#aur-al [data-tellme]'); const bl = await b2.$eval('#aur-al [data-tellme]', (x) => x.innerText + ' | ' + x.closest('p').innerText); await b2.click('#aur-al [data-tellme]');
  await b2.waitForSelector('[data-bigt=off]'); const bw = await b2.innerText('#big-t'); if (process.argv[2]) await b2.screenshot({ path: path.join(process.argv[2], 'bell.png') }); await b2.click('[data-bigt=off]'); await b2.waitForFunction(() => !Object.keys(DP.AU.al.tell).length, null, { timeout: 5000 }).catch(() => {});
  ok(bl.indexOf(upn[2] + ' | ') === 0 && /goes before the ticks above/.test(bl) && /They go to .*email \(m•••@example\.com\)/.test(bw) && !Object.keys(await b2.evaluate(() => DP.AU.al.tell)).length, 'the bell on one player: named under Alerts, his window says where the messages go, and off is off: ' + bw.replace(/\s+/g, ' ').slice(0, 260)); await b2.click('[data-bigt=ok]'); await b2.waitForTimeout(500);
  await b2.click('.aur-noprint[data-alerts]'); await b2.waitForSelector('[data-alq=on]'); const qOff = await b2.$eval('.aur-alk:has([data-alq=on])', (x) => x.innerText); await b2.tap('[data-alq=on]'); await b2.waitForSelector('[data-alq=from]');
  // (hours around the time the clocks run out: fixed ones, midnight to 23:30, had nobody in them when this ran in the last half hour of a day)
  const [q0, q1] = await b2.evaluate(() => { const E = DP.AU.v.lots.map((l) => l.ends).sort(), d = new Date(E[E.length >> 1]), m = Math.floor((d.getHours() * 60 + d.getMinutes()) / 30) * 30; return [(m - 300 + 1440) % 1440, (m + 360) % 1440].map(String); });
  // somebody who works nights: the start put on 8 AM, where they end as they come. Both the same is refused, so the end moves along and the length stays
  const ends = () => b2.$$eval('[data-alq=from], [data-alq=to]', (x) => x.map((y) => +y.value)), e0 = await ends(); await b2.selectOption('[data-alq=from]', String(e0[1])); await b2.waitForTimeout(500);
  const e1 = await ends(), l0 = (e0[1] - e0[0] + 1440) % 1440, sv = await b2.evaluate(() => { const m = document.querySelector('#aur-almsg'); return m && /can't start and end/.test(m.textContent); });
  ok(e1[0] === e0[1] && (e1[1] - e1[0] + 1440) % 1440 === l0 && !sv, 'quiet hours that start where they ended: the end moves along, ' + e0 + ' to ' + e1);
  for (const [k, v] of [['from', q0], ['to', q1]]) { await b2.selectOption('[data-alq=' + k + ']', v); await b2.waitForTimeout(500); }
  const qT = await b2.$eval('[data-alq=to]', (x) => { const p = x.closest('p').nextElementSibling; p.scrollIntoView({ block: 'center' }); return p.innerText; }); if (process.argv[2]) await b2.screenshot({ path: path.join(process.argv[2], 'quiet-hours.png') });
  ok(/Send nothing at night, not even when you're outbid/.test(qOff) && /set a max bid first/.test(qT) && /Without another bid, .+ and \d+ more go in these hours\.$/.test(qT), 'quiet hours: what they cost, and who would go in them now: ' + qT); await b2.tap('[data-alq=on]'); await b2.waitForTimeout(400); await b2.tap('[data-al=close]');
  await b2.evaluate(() => { window._asks = []; new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeName === 'DIALOG') window._asks.push(n.innerText); }))).observe(document.body, { childList: true }); document.querySelector('.aur-noprint[data-alerts]').click(); });
  await b2.waitForSelector('[data-askbid]'); const ask0 = await b2.$eval('[data-askbid]', (x) => x.checked); await b2.check('[data-askbid]'); await b2.tap('[data-al=close]');
  const qk = '.aur-lot:has(.plink:text-is("' + upn[1] + '")) .aur-quick'; await b2.waitForTimeout(1600); await b2.tap(qk); await b2.waitForFunction((n) => { const L = DP.AU.v.lots.find((l) => DP.AU.pool[l.pid].n === n); return L.by === DP.AU.me().t; }, upn[1], { timeout: 5000 }).catch(() => {});
  const asks = await b2.evaluate(() => { localStorage.removeItem(Object.keys(localStorage).find((k) => /aur_ask$/.test(k)) || ''); return window._asks; });
  ok(ask0 === false && asks.length === 1 && /^Bid \$1\.1M on .+\?/.test(asks[0]) && /1 year, through/.test(asks[0]), '"Always ask before a bid", off until it\'s switched on: one question, then the bid: ' + String(asks[0]).split('\n').slice(0, 3).join(' '));
  // a max from his card says whether it leads, like one from the bid window ("only you can see it" was all it said)
  await b2.evaluate((n) => { window._toasts = []; const L = DP.AU.v.lots.find((l) => DP.AU.pool[l.pid].n === n); DP.AU.h.maxModal(L.pid); }, upn[1]); await b2.fill('#aur-mx', '1.6'); await b2.tap('#aur-mxok'); await b2.waitForFunction(() => window._toasts.some((x) => /^Max saved/.test(x)), null, { timeout: 5000 }).catch(() => {});
  ok(/Max saved: \$1\.6M\. You lead at \$1\.1M/.test(await toasts(b2)), 'a max saved on a player who is up says whether it leads: ' + await toasts(b2));
  // ---------------------------------------------------------------- nominations not used: the commissioner's own closed list, a button only with the setting on
  await cm.goto(URL0 + '/#/auction-admin'); await cm.waitForSelector('#aur-cfree:not([hidden])', { timeout: 5000 }).catch(() => {});
  const cf = await cm.evaluate(() => { const d = document.querySelector('#aur-cfree'); return [!d.hidden, d.open, d.textContent]; }), rs0 = await cm.evaluate(() => document.querySelector('#aur-set [name=remind]') && document.querySelector('#aur-set [name=remind]').checked);
  await cm.evaluate(() => DP.AU.act({ type: 'cm.settings', force: true, patch: { remind: true } })); await cm.waitForFunction(() => /A reminder goes to/.test(document.querySelector('#aur-cfree').textContent), null, { timeout: 5000 }).catch(() => {});
  const cf2 = await cm.evaluate(() => [document.querySelector('#aur-cfree').textContent, !!document.querySelector('[data-remind]')]);
  ok(cf[0] && !cf[1] && /Nominations not used: \d+ teams/.test(cf[2]) && /no team is reminded/.test(cf[2]) && !rs0 && /at most every 12 hours/.test(cf2[0]) && !cf2[1], 'nominations not used: a closed list, reminders off; on, no button while nobody has had one free for an hour');
  // ---------------------------------------------------------------- Results on a phone: the sales first, downloads after
  await b2.goto(URL0 + '/#/auction-results');
  await b2.waitForSelector('#aur-rs table');
  const ord = await b2.evaluate(() => { const s = document.querySelector('#aur-rs table'), x = document.querySelector('#aur-exp'); return [!!(s.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING), s.getBoundingClientRect().top, x.getBoundingClientRect().top]; });
  ok(ord[0] && ord[1] < ord[2], `Results on a phone: the sales come before the downloads (${ord.slice(1).map(Math.round)})`);
  await b2.click('[data-act=toexp]'); await b2.waitForTimeout(900);
  ok(await b2.evaluate(() => { const t = document.querySelector('#aur-exp').getBoundingClientRect().top; return t >= -2 && t < innerHeight / 2; }), 'the "Downloads" button at the top scrolls to them');
  await b2.screenshot({ path: path.join(SP, 'aur-mgr-results.png'), fullPage: true });
  // Print, at the top and beside the downloads: the browser's own print window, once; on paper there are no buttons
  await b2.evaluate(() => { window.__p = 0; window.print = () => { window.__p++; window.dispatchEvent(new Event('beforeprint')); window.__th = document.documentElement.dataset.theme; window.dispatchEvent(new Event('afterprint')); }; }); const prs = b2.locator('[data-pr]:visible');
  const pn2 = await prs.count(); for (let i = 0; i < pn2; i++) { await prs.nth(i).click(); await b2.waitForTimeout(200); } const pr = await b2.evaluate(() => [window.__p, window.__th]); await b2.emulateMedia({ media: 'print' });
  ok(pn2 === 2 && pr[0] === 2 && pr[1] === 'light' && await prs.count() === 0 && await b2.isVisible('#aur-rs table'), 'Results: Print is beside the downloads and at the top, prints like "Print this page", and isn\'t on the paper: ' + JSON.stringify([pn2, pr])); await b2.emulateMedia({ media: 'screen' });
  ok(!errs.length, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 5).join(' | ') : ''));
  console.log('\nscreenshots in ' + SP);
  console.log((fail ? '❌ ' : '✅ ') + pass + ' passed, ' + fail + ' failed');
  await browser.close(); srv.kill(); PS.close(); MS.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
