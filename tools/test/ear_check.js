// The site's main errands by ear alone: only what a screen reader says is looked at (names, roles, states, live messages) and
// where the keyboard is, never the picture:
//   node tools/test/ear_check.js [part]   about 40 s; exit 1 when something isn't said, or the keyboard is lost on the way
//                                         (part: site or room, else both; room = an auction on its own server, PORT= or 9840-9879)
// It holds what went missing when the errands were done that way (December 2026): a trade that changed without a word, a player's
// card that gave the keyboard back at the top of the page, "Nominate" ten times without a name, a leader told by color only;
// in a real auction a pause heard twice, whose turn it is not at all, and the keyboard gone after every bid.
'use strict';
if (process.env.DP_BROWSER && !/^(chromium|http)$/.test(process.env.DP_BROWSER)) { console.log('✓ runs in Chromium only (names are read the way Chromium tells them)'); process.exit(0); }
const K = require('./page_kit.js'), t0 = Date.now(); let n = 0, bad = 0;
const ok = (c, m, more) => { n++; if (!c) { bad++; console.log('✗ ' + m + (more === undefined ? '' : ' (' + JSON.stringify(more).slice(0, 260) + ')')); } };

// every change of a live region, in words: what is said without being asked for
const EAR = () => { if (window.__ear) return; window.__ear = []; const go = () => new MutationObserver((ms) => { const S = new Set(); ms.forEach((m) => { const e = m.target.nodeType === 1 ? m.target : m.target.parentElement, r = e && e.closest('[aria-live]:not([aria-live=off]), [role=status], [role=alert], [role=log]'); if (r) S.add(r); }); S.forEach((r) => { const t = r.textContent.replace(/\s+/g, ' ').trim(); if (t) __ear.push(t); }); }).observe(document.body, { childList: true, subtree: true, characterData: true }); if (document.body) go(); else document.addEventListener('DOMContentLoaded', go); };
async function site(browser, o) { const S = await K.open(Object.assign({ browser, team: 'ROO' }, o)), P = S.page; await S.ctx.addInitScript(EAR); await P.evaluate(EAR); return Object.assign(S, ear(P)); }
function ear(P) {
  const key = (k) => P.keyboard.press(k);
  // the first live message that fits, for at most ms
  const heard = async (re, ms) => { const t1 = Date.now(); for (;;) { const L = await P.evaluate(() => window.__ear), hit = L.find((x) => re.test(x)); if (hit) return hit; if (Date.now() - t1 > (ms || 2500)) return null; await P.waitForTimeout(60); } };
  return { P, key, heard, quiet: () => P.evaluate(() => { window.__ear.length = 0; }), all: () => P.evaluate(() => window.__ear),
    at: () => P.evaluate(() => { const a = document.activeElement; return !a || a === document.body ? 'nowhere' : (a.getAttribute('aria-label') || a.textContent).replace(/\s+/g, ' ').trim().slice(0, 80); }),
    // buttons and links that a screen reader can't tell apart: the same name more than once
    twins: (sel) => P.evaluate((q) => { const N = {}; document.querySelectorAll(q).forEach((b) => { if (b.getClientRects().length) { const x = (b.getAttribute('aria-label') || b.textContent).trim(); N[x] = (N[x] || 0) + 1; } }); return Object.keys(N).filter((x) => N[x] > 1); }, sel) };
}

// A real auction by ear: a server, a manager on a phone, a rival over HTTP and the commissioner's own page
const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');   // (the site's questions are answered by keyboard here)
async function room(browser) {
  const REPO = path.resolve(__dirname, '../..'), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-ear-')), PORT = +process.env.PORT || 9840 + Math.floor(Math.random() * 40), U0 = 'http://localhost:' + PORT, wait = (ms) => new Promise((r) => setTimeout(r, ms)), errs = [];
  const srv = cp.spawn(process.execPath, [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '200'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; }); process.on('exit', () => { try { srv.kill('SIGTERM'); } catch (e) { /* gone */ } });
  for (let i = 0; i < 300 && !/SETUP KEY: (\S+)/.test(out); i++) await wait(100);
  const post = async (p, tok, b) => (await fetch(U0 + p, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(b) })).json();
  const T = JSON.parse(fs.readFileSync(path.join(REPO, 'config/league.json'), 'utf8')).teams.slice(0, 4).map((x) => x.code), name = (i) => 'Club ' + (i + 1), pl = (id, n, v) => ({ id, n, pos: 'C', nhl: 'TOR', age: 24, v });
  const doc = { id: 'ear', settings: { name: 'By ear', openSecs: 900, extSecs: 600, nomPerTeam: 4, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' }, caps: [4000, 4200, 4400], floors: [0, 0, 0] },
    teams: T.map((t, i) => ({ t, name: name(i), budget: 2000, spots: 8, cap: { com: [2000, 1000, 500], adj: [0, 0, 0] } })), pool: ['Adam Ash', 'Ben Birch', 'Carl Cedar', 'Dan Doe', 'Emil Elm', 'Finn Fir'].map((x, i) => pl('p' + i, x, 600 - i * 50)),
    calls: [Object.assign(pl('c1', 'Gus Gale', 500), { t: T[0], kind: 'elc', sal: 150, opts: [[2, 250], [3, 400]], proj: 0, base: { c: [], sp: 0 } })] };
  const su = await post('/api/setup', null, { key: (/SETUP KEY: (\S+)/.exec(out) || [])[1], setup: doc, commishPassword: 'commish-pass-1' }); ok(su.ok, 'auction: set up', su.err || out.slice(-200)); if (!su.ok) return;
  const act = async (a, tok) => { const r = await post('/api/act', tok || su.token, { a }); if (!r.ok) ok(false, 'auction: a move the check needs was refused', [a, r.err]); return r; }, riv = (await post('/api/login', null, { team: T[1], password: su.passwords[T[1]] })).token;
  const open = async (o, first) => { const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'block' }, o)); await ctx.route((u) => u.host !== 'localhost:' + PORT, (r) => r.abort()); await ctx.addInitScript(EAR); const P = await ctx.newPage(); P.setDefaultTimeout(12000);
    P.on('pageerror', (e) => errs.push('auction, page error: ' + e.message)); P.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push('auction, console: ' + m.text()); }); await P.goto(U0 + '/#/' + first); return Object.assign({ ctx }, ear(P)); };
  const [M, C] = await Promise.all([open({ viewport: K.PHONE, isMobile: true, hasTouch: true }, 'auction-setup'), open({ viewport: K.DESK }, 'auction-setup')]), P = M.P;
  const go = async (r, sel) => { await P.evaluate((r) => { location.hash = '#/' + r; }, r); await P.waitForSelector(sel); await P.waitForTimeout(150); }, on = (sel) => P.locator(sel).first().focus();
  // once: a message that fits, and no second one of the same kind a little later
  const once = async (E, re, m) => { const h = await E.heard(re, 4000); await wait(350); const L = (await E.all()).filter((x) => re.test(x)); ok(h && L.length === 1, m, await E.all()); };

  // ---- 1. sign in; contract calls
  await P.waitForSelector('#aur-lt'); await P.focus('#aur-lt'); await P.selectOption('#aur-lt', T[0]); await M.key('Tab'); await P.keyboard.type(su.passwords[T[0]]); await M.quiet(); await M.key('Enter'); ok(await M.heard(/Signed in as Club 1/, 6000), 'auction: signed in, said', await M.all());
  await go('auction-calls', '[data-call]'); await on('[data-call="c1"][data-y="3"]'); await M.quiet(); await M.key('Enter'); ok(await M.heard(/Gus Gale kept: .*You go in with \$16\.0M of cap space and 7 open spots/), 'contract call: made, with the cap space it leaves', await M.all()); await wait(380); ok(/Gus Gale/.test(await M.at()), 'contract call: the keyboard stays on it', await M.at());
  await on('[data-call="c1"][data-y="0"]'); await M.quiet(); await M.key('Enter'); ok(await M.heard(/Gus Gale is let go.*You go in with \$20\.0M of cap space and 8 open spots/), 'contract call: changed, with the cap space it leaves', await M.all());

  // ---- 2. nominate: search, choose, the opening bid
  await go('auction-room', '#aur-bar'); await M.quiet(); await act({ type: 'cm.start', force: 1 }); await once(M, /auction is open/, 'auction: it opens, said once');
  const tab = async (t, sel) => { await on('#aur-tabs a:has-text("' + t + '")'); await M.key('Enter'); await P.waitForSelector(sel); };
  await tab('Nominate', '#aur-q'); await on('#aur-q'); await M.quiet(); await P.keyboard.type('zzz'); ok(await M.heard(/^No available player matches$/), 'nominate: a search that finds nobody says so', await M.all()); await P.fill('#aur-q', ''); await P.keyboard.type('ash'); ok(await M.heard(/^1 player found$/), 'nominate: a search says how many it finds', await M.all());
  await on('[data-nom]'); ok(await M.at() === 'Nominate Adam Ash', 'nominate: the button names the player', await M.at()); await M.key('Enter'); await P.waitForSelector('#aur-nb'); await on('#aur-nb'); await P.fill('#aur-nb', ''); await M.quiet(); await P.keyboard.type('1.5'); ok(await M.heard(/^At \$1\.5M: /), 'nominate: what the opening bid means is said', await M.all());
  await M.quiet(); await M.key('Enter'); ok(await M.heard(/Adam Ash is up at \$1\.5M/), 'nominate: he is up, said', await M.all()); await wait(380); ok(await M.at() !== 'nowhere', 'nominate: the keyboard is still somewhere');

  // ---- 3. a max: set, changed, holding, taken off
  await act({ type: 'nominate', pid: 'p1', amt: 100 }, riv); await tab('Players', '[data-quick]'); const card = '.aur-lot:has-text("Ben Birch") ', max = async (v) => { await on(card + '[data-bidm]'); await M.key('Enter'); await P.waitForSelector('#aur-bma'); if (v) { await P.waitForTimeout(80); await P.keyboard.type(v); await M.quiet(); await M.key('Enter'); } };
  await max('2.5'); ok(await M.heard(/^Max bid set: \$2\.5M\. You lead at \$1\.1M/), 'max: saved, and that you lead', await M.all()); await wait(380); ok(/Ben Birch/.test(await M.at()), 'max: the keyboard is back at the player', await M.at());
  await max('3'); ok(await M.heard(/^Max bid set: \$3\.0M\. You lead/), 'max: changed, said', await M.all()); const lot = (await P.evaluate(() => DP.AU.v.lots.filter((l) => l.pid === 'p1')[0].id));
  await M.quiet(); await act({ type: 'bid', lot, amt: 200 }, riv); await once(M, /Your max held Ben Birch: \$2\.1M, you lead/, 'max: it answers a bid, said once');
  await max(''); await on('#aur-bmo'); await M.quiet(); await M.key('Enter'); ok(await M.heard(/^Max bid cleared: you still lead at \$2\.1M/), 'max: taken off, said', await M.all()); await wait(380); ok(/Ben Birch/.test(await M.at()), 'max: the keyboard is back at the player after that too', await M.at());

  // ---- 4. outbid while writing in the chat; back to him and bid again
  const chat = '[data-form=chat] input'; await tab('Chat', chat);
  await on(chat); await P.keyboard.type('hel'); await M.quiet(); await act({ type: 'bid', lot, amt: 250 }, riv); await once(M, /^Outbid on Ben Birch: \$2\.5M, Club 2/, 'outbid: said once, with the price and by whom'); await P.keyboard.type('lo'); ok(await P.inputValue(chat) === 'hello', 'outbid: what you were writing is untouched', await P.inputValue(chat));
  await tab('Players', card + '[data-quick]'); await wait(1000); await on(card + '[data-quick]'); ok(await M.at() === 'Bid $2.6M on Ben Birch', 'outbid: the button says how much, and on whom', await M.at()); await M.quiet(); await M.key('Enter'); ok(await M.heard(/^Bid in: \$2\.6M\. You lead/), 'the new bid: in, and that you lead', await M.all()); await wait(380); ok(/Ben Birch/.test(await M.at()), 'the new bid: the keyboard stays at the player', await M.at());

  // ---- 5. the commissioner, by keyboard: pause, resume, the clocks, a bid undone
  { const Q = C.P; await Q.waitForSelector('#aur-lt'); await Q.selectOption('#aur-lt', '*commish*'); await Q.focus('#aur-lp'); await Q.keyboard.type('commish-pass-1'); await C.key('Enter'); await Q.waitForFunction(() => DP.AU && DP.AU.v && DP.AU.v.me.c, null, { timeout: 8000 });
    await Q.evaluate(() => { location.hash = '#/auction-admin'; }); await Q.waitForSelector('[data-cm=pause]'); const press = async (sel) => { await Q.locator(sel).first().focus(); await C.key('Enter'); }, yes = async () => { await Q.waitForSelector('dialog.ask'); await wait(350); await C.quiet(); await M.quiet(); await C.key('Enter'); };
    await press('[data-cm=pause]'); await yes(); await once(M, /paused/i, 'pause: the others hear it once'); ok(await C.heard(/Paused/), 'pause: the commissioner hears it', await C.all()); ok(/Resume/.test(await C.at()), 'pause: the keyboard is on Resume', await C.at());
    await C.key('Enter'); await yes(); await once(M, /running again/i, 'resume: the others hear it once'); ok(/Pause/.test(await C.at()), 'resume: the keyboard is on Pause', await C.at());
    await press('[data-cm=clocks]'); await Q.waitForSelector('#modal-bg.open'); await wait(80); await Q.keyboard.press('Control+A'); await Q.keyboard.type('30'); await C.quiet(); await M.quiet(); await C.key('Enter'); await once(M, /changed the clocks/, 'the clocks: the others hear the new ones once'); ok(await C.at() === 'Change the clocks', 'the clocks: the keyboard is back at the button', await C.at());
    await act({ type: 'bid', lot, amt: 300 }, riv); await M.heard(/^Outbid on Ben Birch: \$3\.0M/); await Q.waitForFunction(() => DP.AU.v.lots.some((l) => l.bid === 300)); ok(!(await C.twins('#main [data-undo], #main [data-bidfor], #main [data-clockl], #main [data-void], #main [data-tsave], #main [data-tcap], #main [data-tpw]')).length, 'commissioner: every button says on whom', await C.twins('#main [data-undo], #main [data-void], #main [data-tsave]'));
    await press('[data-undo="' + lot + '"]'); await yes(); ok(await C.heard(/^Bid undone: now \$2\.6M, Club 1 leads/), 'an undo: the commissioner hears who leads now', await C.all()); await once(M, /undid the last bid on Ben Birch: now \$2\.6M, you lead/, 'an undo: the manager hears it once'); ok(/^Undo last bid on Ben Birch/.test(await C.at()), 'an undo: the keyboard is still there', await C.at()); }

  // ---- 6. the night begins and ends
  { const h = new Date().getUTCHours() * 60 + new Date().getUTCMinutes(), night = (on) => act({ type: 'cm.settings', patch: { sleep: { on, from: (h + 1430) % 1440, to: (h + 120) % 1440, tz: 'UTC' } } });
    await M.quiet(); await night(true); await once(M, /Overnight pause: clocks are stopped until/, 'the overnight pause: said once'); await M.quiet(); await night(false); await once(M, /overnight pause is over/, 'the overnight pause: its end is said once'); }

  // ---- 7. in turn: whose turn it is; and signed out from another device
  await act({ type: 'cm.settings', patch: { nomMode: 'turns', nomSecs: 600 } }); await act({ type: 'cm.turn', team: T[1] }); await wait(300); await M.quiet(); await act({ type: 'nominate', pid: 'p2', amt: 100 }, riv); await once(M, /Carl Cedar is up: \$1\.0M, Club 2\. On the clock to nominate: Club 3/, 'turns: who is up, and whose turn it is now, said once');
  await M.quiet(); await act({ type: 'cm.turn', team: T[0] }); await once(M, /Your turn to nominate/, 'turns: your own turn, said once');
  // ended during a pause (an auction where nobody puts anybody up pauses by itself): it isn't "running again" for anybody
  { const V = await open({ viewport: K.DESK }, 'auction-setup?server=' + encodeURIComponent(U0) + '&watch=' + (await post('/api/watch-link', su.token, {})).key); await V.P.waitForFunction(() => window.DP && DP.AU && DP.AU.v && !DP.AU.v.me.t, null, { timeout: 12000 }); await V.P.evaluate(() => { location.hash = '#/auction-room'; }); await V.P.waitForSelector('#aur-lots .aur-lot'); await V.P.waitForTimeout(1200);
    for (const l of await P.evaluate(() => DP.AU.v.lots.map((x) => x.id))) await act({ type: 'cm.void', lot: l });
    await V.quiet(); await act({ type: 'cm.pause', why: 'a short break' }); await once(V, /^Auction paused: a short break/, 'only looking on: a pause, said once'); await V.quiet(); await M.quiet(); await act({ type: 'cm.end' });
    await once(M, /The auction is over/, 'ended during a pause: a manager hears it once'); await once(V, /^The auction is over/, '... and so does one who only looks on'); for (const [E, w] of [[M, 'a manager'], [V, 'one who only looks on']]) ok(!(await E.all()).some((x) => /running again/.test(x)), '... and nothing about running again: ' + w, await E.all()); await V.ctx.close(); }
  { const t2 = (await post('/api/login', null, { team: T[0], password: su.passwords[T[0]] })).token; await M.quiet(); await post('/api/logout', t2, { all: true }); await once(M, /signed out of every device.*Sign in again/i, 'signed out from another device: said once'); }
  errs.forEach((e) => ok(false, e)); await M.ctx.close(); await C.ctx.close(); srv.kill('SIGTERM');
}

(async () => {
  const browser = await K.chromium.launch(), part = process.argv[2] || '', end = async () => { await browser.close(); console.log((bad ? '✗ ' : '✓ ') + n + ' things a screen reader has to say, ' + bad + ' missing (' + Math.round((Date.now() - t0) / 1000) + ' s)'); process.exit(bad ? 1 : 0); };
  if (part !== 'site') await room(browser);
  if (part === 'room') return end();
  const S = await site(browser, { first: 'home' }), { P, key, heard, quiet, at, twins } = S;
  // ---- the colors, from the button at the top
  await P.focus('#themebtn'); await quiet(); await key('Enter'); await P.waitForSelector('.pal-b'); ok(await P.evaluate(() => { const d = document.querySelector('#modal-bg'), h = document.getElementById(d.getAttribute('aria-labelledby')); return h && h.textContent; }) === 'Colors', 'the colors: the panel says what it is');
  const pick = async (s) => { await P.focus('.pal-b ' + s); await quiet(); await key('Enter'); }; await pick('[data-v="light"]'); ok(await heard(/^Light colors$/), 'the colors: a choice says which ones they are now', await S.all()); await pick('[data-v="dark"]'); ok(await heard(/^Dark colors$/), 'the colors: and back'); await pick('[data-v="midnight"]'); ok(await heard(/^Midnight$/), 'the colors: a scheme says its name', await S.all()); await pick('[data-set="scheme"][data-v=""]'); await key('Escape');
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
  await P.focus('#tr-odds'); await quiet(); await key('Enter'); ok(await heard(/^(Simulating\. )?Playoff odds: .+%.*Title odds: .+%/, 15000), 'trade: the odds before and after are said, not only shown', await S.all()); ok(await at() !== 'nowhere', 'trade: the keyboard is still somewhere');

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
    await R.locator('.aur-lot [data-bidm]').first().focus(); await A.key('Enter'); await R.waitForSelector('#aur-bma'); await R.fill('#aur-bma', '2'); const hint = await R.evaluate(async () => { const h = document.querySelector('#aur-bmh'), was = [h.getAttribute('aria-live'), !!h.textContent]; let n = 0; const o = new MutationObserver((m) => { n += m.length; }); o.observe(h, { childList: true, subtree: true, characterData: true }); DP.AU.lotSig = null; DP.AU.redraw(); await new Promise((r) => setTimeout(r, 300)); o.disconnect(); return was.concat(n).join(); });
    ok(hint === 'polite,true,0', 'practice auction: what a typed bid would mean is said once, not again with every bid that redraws the room', hint); await R.keyboard.press('Escape'); await R.waitForTimeout(400);
    if (o) { await R.locator('.aur-lot.out [data-quick]').first().focus(); ok(/^Bid \$[\d.]+M on /.test(await A.at()), 'practice auction: the next bid says how much, and on whom', await A.at()); await A.quiet(); await A.key('Enter'); ok(await A.heard(/you lead|bid|leads/i, 4000), 'practice auction: the new bid is said', await A.all()); ok(await A.at() !== 'nowhere', 'practice auction: the keyboard is still somewhere'); }
    A.errs.forEach((e) => ok(false, e)); await A.ctx.close(); }
  // ---- on a phone: the size of the text, and a starter out in Try a lineup
  { const A = await site(browser, { first: 'settings', phone: true, team: 'CGN' }), R = A.P, on = (sel) => R.locator(sel).first().focus(); await on('[data-set=text][aria-pressed=false]'); await A.key('Enter'); await R.waitForTimeout(250); ok(await R.evaluate(() => document.activeElement.dataset.set === 'text' && document.activeElement.getAttribute('aria-pressed') === 'true'), 'phone, Settings: the size of the text is chosen, and the keyboard is on it', await A.at());
    await K.go(R, 'matchup?view=try'); const out = '#main button:has-text("Take him out")'; if (await R.locator(out).count()) { await on(out); await A.key('Enter'); await R.waitForSelector('#modal-bg.open'); await R.waitForTimeout(380); await A.key('Tab'); ok(/[-+]?\d\.\d\d$/.test(await A.at()), 'phone, Try a lineup: who could go in, and what it does', await A.at()); await A.quiet(); await A.key('Enter'); ok(await A.heard(/^\d+% to win.* of 15 categories/, 5000), 'phone, Try a lineup: the new odds are said', await A.all()); ok(/Take him out$/.test(await A.at()), 'phone, Try a lineup: the keyboard is on the one who came in', await A.at()); }
    A.errs.forEach((e) => ok(false, e)); await A.ctx.close(); }
  S.errs.forEach((e) => ok(false, e)); await end();
})().catch((e) => { console.log('✗ the check stopped: ' + e.message.split('\n').slice(0, 3).join(' ') + ' ' + ((/ear_check\.js:\d+:\d+/.exec(e.stack) || [''])[0])); process.exit(1); });
