// The short films, without sound. For the group chat: how to bid in the auction room, and what's new on the site. In the site's own menu
// ("Watch the video"): the tour of "Show me around" (assets/js/showme.js), once for phones and once for wide screens.
//
//     node tools/guide/build_video.js auction [out.mp4]     docs/AUCTION_IN_40_SECONDS.mp4
//     node tools/guide/build_video.js site [out.mp4]        docs/NEW_SITE_IN_40_SECONDS.mp4
//     node tools/guide/build_video.js tour-phone            assets/film/tour-phone.mp4 and .jpg (its first picture)
//     node tools/guide/build_video.js tour-laptop           assets/film/tour-laptop.mp4 and .jpg; both again when the tour's words change
//
// Each opens the real pages of this checkout at a phone's size (needs Playwright, PW_PATH to point at it, and ffmpeg, FFMPEG to
// point at it), keeps a picture at every step, and cuts them together at 1080 x 1920: the words on top, a finger's mark on the button
// that is pressed next. About two minutes. The auction is a test auction on a throwaway server of its own (PORT=8965 by default),
// with every bid made by this script.
//   --keep DIR   leaves the pictures and film.json in DIR      --from DIR   only cuts them together again (a new wording: the
//   captions are in film.json too)
// The words are in the snap() calls below. It stops when a page shows an address, an email or a password, when the button it
// would mark isn't on the picture, and when a caption needs more than two lines.
'use strict';
const { chromium } = require(process.env.PW_PATH || 'playwright');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const REPO = path.resolve(__dirname, '../..'), argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(k); return i < 0 ? null : argv.splice(i, 2)[1]; };
const KEEP = opt('--keep'), FROM = opt('--from'), KIND = argv[0];
const FILMS = { auction: { out: 'docs/AUCTION_IN_40_SECONDS.mp4', shoot: auction }, site: { out: 'docs/NEW_SITE_IN_40_SECONDS.mp4', shoot: site }, 'tour-phone': { out: 'assets/film/tour-phone.mp4', shoot: tour, still: 1 }, 'tour-laptop': { out: 'assets/film/tour-laptop.mp4', shoot: tour, still: 1, wide: 1 } };
if (!FILMS[KIND]) { console.log('node tools/guide/build_video.js auction|site|tour-phone|tour-laptop [out.mp4] [--keep DIR | --from DIR]'); process.exit(1); }
const OUT = path.resolve(argv[1] || path.join(REPO, FILMS[KIND].out)), WORK = path.resolve(FROM || KEEP || fs.mkdtempSync(path.join(os.tmpdir(), 'dp-video-')));
const WIDE = FILMS[KIND].wide, W = WIDE ? 1920 : 1080, H = WIDE ? 1080 : 1920, FPS = 30, SCALE = W / 390, PHONE = { width: 390, height: 609 }, HEAD = Math.round(H - PHONE.height * SCALE);   // (609: what a browser's own bars leave of a phone 844 high, so nothing is cut off under the words)
const film = [], wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- a picture of what the phone shows. cap: the words over it ("" = the ones before stay); tap: the button pressed next; box: what the
// words are about, framed; s: seconds, else as long as the words take to read; toast: the page's own message at the bottom is part of it
async function snap(pg, name, cap, o) {
  o = o || {}; if (!o.toast) await pg.waitForFunction(() => { const t = document.querySelector('#toast'); return !t || getComputedStyle(t).display === 'none'; });
  const text = await pg.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => !e.children.length && e.checkVisibility() && e.getBoundingClientRect().bottom > 0 && e.getBoundingClientRect().top < innerHeight).map((e) => e.textContent + ' ' + (e.type === 'password' ? '' : e.value || '')).join('\n'));
  const leak = /\S+@\S+\.\w+|https?:\/\/\S+|localhost\S*|\b[A-Z2-9]{4}-[A-Z2-9]{4}\b/.exec(text); if (leak) throw new Error(name + ': the page shows "' + leak[0] + '"');
  const at = async (e, what) => {
    const b = await (typeof e === 'string' ? pg.locator(e).first() : e).boundingBox(); if (!b || b.y < 0 || b.y + b.height > PHONE.height + 1 || b.x < -1 || b.x + b.width > PHONE.width + 1) throw new Error(name + ': ' + what + ' isn\'t (whole) on the picture ' + JSON.stringify(b)); return b;
  };
  const t = o.tap && await at(o.tap, 'the button to mark'), box = o.box ? await at(o.box, 'the part to frame') : null;
  await pg.screenshot({ path: path.join(WORK, name + '.png') });
  // (the finger beside the button's words where there is room, not on them)
  film.push({ img: name + '.png', cap: cap || film[film.length - 1].cap, tap: t ? { x: t.x + t.width * (t.width > 300 ? 0.64 : t.width > 120 ? 0.88 : 0.5), y: t.y + t.height * (t.width < 100 && t.height > 46 ? 0.36 : 0.6) } : null, box, s: o.s || null }); console.log('  ' + name + (cap ? ': ' + cap.replace('\n', ' ') : ''));
}
// scrolls until the element's top edge is y down the screen (under the bars that stay)
const under = (pg, sel, y) => pg.locator(sel).first().evaluate(async (e, y) => { for (let i = 0; i < 3; i++) { scrollBy(0, e.getBoundingClientRect().top - y); await new Promise((r) => setTimeout(r, 180)); } }, y);
// a touch at the start and the end: the site's icon and a few words
const card = (title, text, s) => film.push({ title, text, s });

async function phones(route) {
  const browser = await chromium.launch(), onAsk = require('../test/ask_kit');
  return { browser, open: async (o) => {
    const ctx = await browser.newContext(Object.assign({ viewport: PHONE, deviceScaleFactor: 3, isMobile: true, hasTouch: true, serviceWorkers: 'block', timezoneId: 'America/New_York' }, o || {}));
    if (route) await route(ctx); const pg = await ctx.newPage(); pg.setDefaultTimeout(20000); onAsk(pg, (d) => d.accept(d.defaultValue())); return pg;
  } };
}

// ---------------------------------------------------------------- the auction room
async function auction() {
  const PORT = +process.env.PORT || 8965, URL0 = 'http://localhost:' + PORT, DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-video-au-'));
  const srv = spawn(process.execPath, [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', DIR, '--site', '--tick-ms', '200'], { stdio: ['ignore', 'pipe', 'pipe'] });
  process.on('exit', () => srv.kill()); let out = ''; srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 300 && !/SETUP KEY: (\S+)/.test(out) && srv.exitCode === null; i++) await wait(100);
  if (!/SETUP KEY: (\S+)/.test(out)) throw new Error('the auction server did not start: ' + (out.trim() || 'no output in 30 seconds'));
  const key = /SETUP KEY: (\S+)/.exec(out)[1], { browser, open } = await phones();
  const act = async (pg, a) => { const r = await pg.evaluate((x) => DP.AU.act(x), a); if (r && r.ok === false) throw new Error(a.type + ': ' + r.err); };
  const cm = await open({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false });
  await cm.goto(URL0 + '/#/auction-setup?setup=1&test=1'); await cm.waitForSelector('#aur-sf'); await cm.waitForFunction(() => document.querySelector('#aur-surl').value);
  await cm.fill('#aur-skey', key); await cm.fill('#aur-scp', 'video-shots-only'); await cm.uncheck('#aur-sbots');   // (the other teams' bids are the ones below, not the computer's)
  await cm.click('#aur-sf button.btn.primary'); await cm.waitForSelector('.aur-pw');
  const pws = await cm.$$eval('#modal-body tr', (rs) => rs.map((r) => [r.cells[0].textContent.trim(), r.cells[1].textContent.trim()])); await cm.click('text=Done');
  // the teams with a real team name (a space in it, not somebody's user name), and players whose old team is one of them
  const st = await cm.evaluate((V) => ({ teams: DP.AU.v.teams.filter((x) => / /.test(x.name)).sort((a, b) => b.maxNow - a.maxNow).map((x) => ({ t: x.t, n: x.name })), pool: Object.values(DP.AU.pool).filter((p) => V[p.id] >= 100 && V[p.id] <= 600).sort((a, b) => V[b.id] - V[a.id]).map((p) => ({ id: p.id, n: p.n, v: V[p.id], htd: p.htd || '' })) }), require('../test/auction_bots').prices());   // (the room itself knows no estimates)
  const ME = st.teams[1], named = st.pool.filter((p) => p.htd !== ME.t && st.teams.some((x) => x.t === p.htd)), [M, N] = named;
  const [T2, T3, T4] = st.teams.filter((x) => x !== ME && ![M, N].some((p) => p.htd === x.t)), [A, B, S1, S2] = named.slice(2).filter((p) => ![T2, T3, T4].some((x) => x.t === p.htd));   // (nobody bids on his own hometown player: one thing less to explain)
  const login = async (team, link) => {
    const pg = await open(); await pg.goto(URL0 + '/#/auction-setup?server=' + encodeURIComponent(URL0) + '&team=' + encodeURIComponent(team.t)); await pg.waitForSelector('#aur-lt'); await pg.waitForTimeout(500);
    await pg.fill('#aur-lp', pws.find((x) => x[0] === team.n)[1]); if (link) await link(pg);
    await pg.click('#aur-lf2 button'); await pg.waitForFunction(() => DP.AU.live === 'live'); return pg;
  };
  await act(cm, { type: 'cm.start' }); const b = await login(T2), c = await login(T3), d = await login(T4), lotId = (id) => cm.evaluate((x) => DP.AU.v.lots.find((l) => l.pid === x).id, id);

  card('How to bid in our auction room', 'A test auction: every bid here is made up.', 1.8);
  const a = await login(ME, async (pg) => { await under(pg, '#aur-si', 66); await snap(pg, 'signin', 'Open the link, pick your team,\ntype your password', { tap: '#aur-lf2 button' }); });
  await a.waitForSelector('[data-act=alhintoff]'); await a.click('[data-act=alhintoff]');
  await act(b, { type: 'nominate', pid: M.id, amt: 150 }); await act(c, { type: 'nominate', pid: A.id, amt: 100 }); await act(d, { type: 'nominate', pid: B.id, amt: 120 });
  await a.waitForFunction(() => document.querySelectorAll('.aur-lot').length === 3);
  const lot = a.locator('.aur-lot', { hasText: M.n }), first = () => under(a, '.aur-lots', 104), now = (f, x) => a.waitForFunction(f, x), bid = async (pg, amt) => act(pg, { type: 'bid', lot: await lotId(M.id), amt });
  const ready = () => now(() => !document.querySelector('.aur-wait'));   // (a Bid button is held back for a moment when the price has just changed)
  await first(); await ready(); await snap(a, 'room', 'Every player up, the price\nand the time left');
  await snap(a, 'bid', 'Tap Bid to go one step up', { tap: lot.locator('[data-quick]') });
  await lot.locator('[data-quick]').tap(); await now(() => document.querySelector('.aur-lot.lead')); await first(); await snap(a, 'lead', 'Green: you lead', { s: 1.4, toast: 1 });
  await bid(c, 300); await now(() => document.querySelector('.aur-lot.out')); await first(); await snap(a, 'out', 'Red: somebody outbid you', { s: 1.8, toast: 1 }); await ready();
  await snap(a, 'max', 'Don\'t want to keep watching?\nSet a max', { tap: lot.locator('[data-bidm]') });
  const MAX = Math.max(550, Math.round(M.v * 1.3 / 50) * 50); await lot.locator('[data-bidm]').tap(); await a.waitForSelector('#aur-bma'); await a.fill('#aur-bma', String(MAX / 100)); await now(() => !document.querySelector('#aur-bmx').disabled); await a.waitForTimeout(400);
  await snap(a, 'maxform', 'Type the most you\'d pay.\nOnly you see it', { tap: '#aur-bmx' });
  await a.locator('#aur-bmx').tap(); await now(() => !document.querySelector('#modal-bg.open') && document.querySelector('.aur-lot.lead')); await first(); await snap(a, 'maxset', 'Now the room bids for you,\none step at a time', { s: 1.7, toast: 1 });
  await act(b, { type: 'bid', lot: await lotId(M.id), amt: MAX - 150 }); await now((x) => document.querySelector('.aur-lot.lead .aur-bid').textContent.indexOf(x) >= 0, ((MAX - 140) / 100).toFixed(1)); await ready(); await first(); await snap(a, 'answered', '', { s: 1.4 });
  await snap(a, 'money', '"Can bid up to": the most you can spend on one player', { box: '.aur-me' });
  await snap(a, 'nomtab', 'Put a player up yourself:\ntap Nominate', { tap: a.locator('#aur-tabs a, #aur-tabs button').filter({ hasText: 'Nominate' }) });
  await a.locator('#aur-tabs a, #aur-tabs button').filter({ hasText: 'Nominate' }).tap(); await a.waitForSelector('#aur-nom [data-nom]'); const last = N.n.split(' ').slice(1).join(' ');   // ("eriksson ek": "ek" alone finds half the league)
  await a.fill('#aur-q', last.toLowerCase()); await now((id) => document.querySelectorAll('#aur-nom [data-nom]').length < 4 && document.querySelector('#aur-nom [data-nom="' + id + '"]'), N.id); await under(a, '#aur-nom', 104);
  await snap(a, 'find', 'Find him by name', { tap: '#aur-nom [data-nom="' + N.id + '"]' });
  await a.locator('#aur-nom [data-nom="' + N.id + '"]').tap(); await a.waitForSelector('#modal-bg.open'); await a.waitForTimeout(500);
  await snap(a, 'nomform', 'Pick an opening bid\nand put him up', { tap: a.locator('#modal-body button').filter({ hasText: 'Put him up' }) });
  await a.locator('#modal-body button').filter({ hasText: 'Put him up' }).tap(); await now((id) => DP.AU.v.lots.some((l) => l.pid === id), N.id);
  // two sales made by the commissioner, for a list worth looking at, and his clock run down
  await act(cm, { type: 'cm.assign', pid: S1.id, team: T3.t, amt: 340 }); await act(cm, { type: 'cm.assign', pid: S2.id, team: T4.t, amt: 260 });
  await a.evaluate(() => { location.hash = '#/auction-room?s=bids'; }); await a.waitForSelector('.aur-lot'); await act(cm, { type: 'cm.clock', lot: await lotId(M.id), secs: 0 });
  await now((id) => DP.AU.v.done.some((x) => x.pid === id), M.id); await under(a, '#aur-done', 290); await snap(a, 'won', 'His clock ran out with you on top: he\'s yours', { toast: 1 });
  await a.evaluate(() => { location.hash = '#/auction-results'; }); await a.waitForSelector('#main table'); await a.waitForTimeout(500); await a.evaluate(() => scrollTo(0, 0)); await snap(a, 'results', 'Every sale is under Results,\nin the row at the top', { s: 2.2, box: a.locator('.tabs1 a', { hasText: 'Results' }) });
  await under(a, '#main .card:has(table)', 104); await snap(a, 'sales', '', { s: 1.6 });
  card('Want to try it alone first?', 'Open the Practice room on the sign-in page: you against the computer, on your own phone.', 2.8);
  await browser.close(); srv.kill();
}

// the site with nothing fetched from outside but the NHL teams' logos, and drawn figures for the players' photos. know(page): once a page is open, their clubs' colors
async function drawn() {
  const figure = require('./figure.js'), photos = {}; let club = {}, inNet = {}; const P = await phones(async (ctx) => {
    await ctx.route(/^https?:/, (r) => r.abort());   // only the NHL teams' logos come from outside; a drawn figure stands in for a player's photo, as in card_pictures.js
    await ctx.route('https://assets.nhle.com/**', (r) => { const u = r.request().url(), m = /\/mugs\/nhl\/\d+\/([A-Z]+)\/(\d+)\.png/.exec(u); if (m) return r.fulfill({ contentType: 'image/svg+xml', body: figure(club[m[1]] || ['#5b6675', '#8b96a5'], inNet[m[2]]) }); try { photos[u] = photos[u] || execFileSync('curl', ['-sSf', '--max-time', '20', u], { maxBuffer: 1e8 }); r.fulfill({ status: 200, contentType: /\.svg/.test(u) ? 'image/svg+xml' : 'image/png', body: photos[u] }); } catch (e) { r.abort(); } });
  });
  // the live scores' file, as anybody gets it (ask_kit.js keeps the feed out, and the Live Scoreboard would say that it can't be reached)
  const open = P.open, live = require('../../config/league.json').live.url; P.open = async (o) => { const pg = await open(o); await pg.route((u) => u.href.split('?')[0] === live, (r) => { try { photos[live] = photos[live] || execFileSync('curl', ['-sSf', '--max-time', '20', live], { maxBuffer: 1e8 }); r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: photos[live] }); } catch (e) { r.abort(); } }); return pg; };
  P.know = async (p) => { [club, inNet] = await p.evaluate(() => { const c = {}, g = {}; DP.E.P.forEach((x) => { if (x.nhl && x.pos === 'G') g[x.nhl] = 1; }); Object.keys(window.PAINT.PRESETS).forEach((k) => { c[k.toUpperCase()] = window.PAINT.PRESETS[k].slice(1, 3); }); return [c, g]; }); };
  return P;
}

// ---------------------------------------------------------------- the tour in the menu, step by step, with every page it names
async function tour() {
  const kit = require('../test/page_kit'), { browser, open, know } = await drawn();
  const p = await open(WIDE ? { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2, isMobile: false, hasTouch: false } : { viewport: { width: 390, height: 693 } }), ready = () => p.waitForFunction(() => window.DP && DP.E && DP.E.P && document.querySelector('#main .foot'));
  await p.goto(kit.URL0 + '#/rules'); await ready(); await know(p);
  await p.evaluate(() => { DP.U.store.set('team', DP.E.rosters.ROO ? 'ROO' : DP.meta.gms[0].code); DP.U.store.set('newsTop', '*'); DP.U.store.set('tourSeen', true); });   // (a team as an example, the one of the other pictures too)
  await p.goto(kit.URL0 + '#/home'); await p.reload(); await ready(); await kit.settle(p, 20000);
  await p.emulateMedia({ reducedMotion: 'reduce' });   // (nothing slides: on a busy machine a picture was taken before the menu had come in)
  // the film turns its own pages, so the box goes without its buttons and its list of steps
  await p.addStyleTag({ content: '#showme .shm-t, #showme .shm-f, #showme .shm-x { display: none !important; } #showme .shm-b { padding: 8px 18px 20px !important; max-height: none !important; } #showme .shm-b ul { margin-bottom: 4px; } #showme button { outline: none !important; }' });
  const shot = async (name, words, least) => {
    const stuck = await kit.settle(p, 25000); if (stuck) throw new Error(name + ': ' + stuck);
    if (/finder/.test(name)) await p.waitForSelector('#ds-out .deal', { timeout: 60000 });   // (it thinks for a while)
    await p.waitForFunction(() => [...document.images].every((i) => i.complete || i.getBoundingClientRect().top > innerHeight)).catch(() => {}); await p.waitForTimeout(450);
    if (name === 'menu' && !WIDE && await p.evaluate(() => Math.round(document.querySelector('#nav').getBoundingClientRect().left)) !== 0) throw new Error('menu: it isn\'t open');
    const t = await p.evaluate(() => { const q = document.querySelector('#toast'); if (q) q.style.display = 'none'; return document.body.innerText; }), leak = /\S+@\S+\.\w+|localhost\S*|\bauction room\b/i.exec(t); if (leak) throw new Error(name + ': the page shows "' + leak[0] + '"');
    await p.screenshot({ path: path.join(WORK, name + '.png') }); film.push({ img: name + '.png', full: 1, s: Math.max(least, 0.7 + words / 21) }); console.log('  ' + name);
  };
  card('Find your way around', 'Every section of the league site and what it is for, in three minutes. There is no sound.', 3);
  await p.evaluate(() => DP.showAround()); await p.waitForSelector('#showme section');
  const now = () => p.evaluate(() => DP.showStep()), len = (q) => p.evaluate((q) => (document.querySelector('#showme ' + q) || { textContent: '' }).textContent.length, q);
  for (let i = 0; i < 40; i++) {
    const k = await now(); if (!k || k === 'bye') break;   // (its last box would say what the last picture says)
    const L = await p.$$eval('#showme li button', (b) => b.map((x) => x.dataset.k));
    if (k !== 'hello') await shot(k, (await len('p')) + (L.length ? await len('li button.on') : 0), 3);   // (the welcome is the film's first picture)
    for (const x of L.slice(1)) { await p.$eval('#showme li button[data-k="' + x + '"]', (b) => b.click()); await p.waitForFunction((x) => DP.showStep().endsWith(':' + x), x); await shot(k + '-' + x, await len('li button.on'), 2.2); }
    await p.keyboard.press('ArrowRight'); await p.waitForFunction((k) => DP.showStep().split(':')[0] !== k, k.split(':')[0]);
  }
  card('Now you', '“Show me around” in the menu does the same with your own team. Lineups, pickups and trades are still made in Fantrax.', 5);
  await browser.close();
}

// ---------------------------------------------------------------- the site
async function site() {
  const kit = require('../test/page_kit'), { browser, open, know } = await drawn();
  const p = await open(), ready = () => p.waitForFunction(() => window.DP && DP.E && DP.E.P && document.querySelector('#main .foot')), go = async (r) => { const stuck = await kit.go(p, r, 20000); if (stuck) throw new Error(r + ': ' + stuck); };
  await p.goto(kit.URL0 + '#/rules'); await ready();
  await know(p);
  // whose phone it is: a team with a real team name (a space in it) and the closest week ahead, with one swap that helps. The trade: two
  // players of about the same value, his and another such team's, each the only one of his last name
  const W = await p.evaluate(() => {
    const E = DP.E, U = DP.U, w = E.lockWeek(), named = (t) => / /.test(U.teamName(t)), T = Object.keys(E.rosters).filter(named); let best = null; if (w === null) return null;
    T.forEach((t) => {
      const o = E.opponent(t, w); if (!o || !named(o)) return; const X = DP.tryLu.state(t, w), l = X.start('set').ids, k = X.score(l).k, win = X.odds(l, true).win; let sw = null;
      E.rosters[t].filter((x) => l.indexOf(x.id) < 0).forEach((y) => l.forEach((x) => { if (E.byId[x].G || DP.tryLu.no(l, x, y.id, w, t)) return; const g = X.score(DP.tryLu.after(l, x, y.id)).k - k; if (!sw || g > sw.g) sw = { g, out: x, in: y.id }; }));
      if (sw && sw.g > 0.02 && (!best || Math.abs(win - 0.5) < Math.abs(best.win - 0.5))) best = { t, win, sw };
    });
    if (!best) return null;
    const last = (x) => x.n.split(' ').pop(), one = (x) => E.P.filter((y) => y.gm && last(y) === last(x)).length === 1, top = (t) => E.P.filter((x) => x.gm === t && x.ct !== 'MNR' && !x.G && one(x)).sort((a, b) => b.DV - a.DV).slice(0, 7), tr = [];
    top(best.t).slice(1).forEach((a) => T.filter((t) => t !== best.t).forEach((t) => top(t).forEach((b) => { const v = Math.min(a.DV, b.DV); if (Math.abs(a.DV - b.DV) < v * 0.2) tr.push({ v, q: (last(a) + ' for ' + last(b)).toLowerCase(), say: a.n + ' for ' + b.n, go: 'trade?t=' + best.t + ',' + t + '&a=' + encodeURIComponent('p:' + a.id + '>' + t + '|p:' + b.id + '>' + best.t) }); })));
    best.tr = tr.sort((a, b) => b.v - a.v).slice(0, 25); U.store.set('team', best.t); U.store.set('newsTop', '*'); return best;
  });
  if (!W) throw new Error('no week ahead with a lineup to try');
  await p.goto(kit.URL0 + '#/home'); await p.reload(); await ready(); let deal = null;
  for (const x of W.tr) { await go(x.go); await p.waitForSelector('.tr-short'); if (!/Not legal|Costs/.test(await p.textContent('.tr-short'))) { deal = x; break; } }   // (the best known one that the cap allows and that hurts nobody)
  if (!deal) throw new Error('no trade to show'); console.log('  ' + W.t + ', ' + deal.q); await go('home');

  card('The league site has a new look', 'What\'s new, in under a minute.', 2.2);
  await p.locator('#main .callout button').filter({ hasText: 'Hide' }).first().click({ timeout: 3000 }).catch(() => {}); await kit.settle(p, 5000);
  const needs = '#main .card:has(h2:text("What needs me today"))'; await under(p, needs, 66); await snap(p, 'today', 'What needs you today\nis first on the Dashboard', { s: 3.2 });
  await snap(p, 'search', 'Got a question?\nTap the search box', { tap: '#gsearch' });
  const ask = async (q) => { await p.click('#gsearch'); await p.fill('#gsearch', q); await p.waitForTimeout(500); };
  await ask('cap space Gators'); await snap(p, 'answer', 'Ask it the way you\'d ask in the chat', { box: '#gresults' });
  await ask(deal.q); const hit = p.locator('#gresults').getByText(deal.say).first(); await snap(p, 'trade', 'Type a trade, and tap it', { tap: hit });
  await hit.click(); await p.waitForSelector('.tr-short'); await kit.settle(p, 20000); await under(p, '.tr-short', 66); await snap(p, 'short', 'In short: who it helps, and why', { s: 3.4 });
  await go('matchup?view=try'); const bar = () => p.waitForFunction(() => document.querySelector('.tl-bar') && !/…/.test(document.querySelector('.tl-bar').textContent)); await bar();
  await p.evaluate(() => scrollTo(0, 0)); await snap(p, 'try', 'Try a lineup is on the Matchup page', { box: '#main h1' });
  await under(p, '[data-tl="' + W.sw.out + '"]', 330); await snap(p, 'swap', 'Tap a player to see\nwho could go in for him', { tap: '[data-tl="' + W.sw.out + '"]' });
  await p.tap('[data-tl="' + W.sw.out + '"]'); await p.waitForSelector('#modal-bg.open .tl-sheet'); await p.waitForTimeout(700); const pick = '.tl-sheet [data-i="' + W.sw.in + '"]';
  await snap(p, 'who', 'Each number is what the swap does to your week', { tap: pick });
  await p.tap(pick); await p.waitForFunction(() => !document.querySelector('#modal-bg.open')); await bar(); await p.waitForTimeout(500); await p.evaluate(() => document.activeElement.blur());
  await snap(p, 'after', 'Your chance to win, before and after', { box: '.tl-bar' });
  await go('home'); await p.evaluate(() => scrollTo(0, 0)); await snap(p, 'more', 'Everything else is under More', { tap: '#tabbar [data-act=menu]' });
  await p.tap('#tabbar [data-act=menu]'); await p.waitForTimeout(600); await snap(p, 'menu', '', { s: 2 });
  await go('players'); await p.evaluate(() => scrollTo(0, 0)); const name = '#main table a.plink'; await under(p, name, 200); await snap(p, 'name', 'Tap any player\'s name', { tap: name });
  await p.tap(name); await p.waitForSelector('#modal-bg.open'); await p.waitForTimeout(900); await snap(p, 'card', 'His card has everything\nat a glance', { s: 3 }); await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.querySelector('#modal-bg.open'));
  await go('home'); await p.evaluate(() => scrollTo(0, 0)); await snap(p, 'palette', 'The palette changes the colors', { tap: '#themebtn' });
  await p.tap('#themebtn'); await p.waitForSelector('.pal-b'); await p.waitForTimeout(600); const n = /\d+/.exec(await p.textContent('.pal-e a'))[0], one = '.pal-b [data-set="scheme"][data-v="eggplant"]';
  await snap(p, 'schemes', n + ' color schemes,\nor your own', { tap: one }); await p.tap(one); await p.waitForTimeout(500); await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.querySelector('#modal-bg.open')); await go('home'); await under(p, needs, 66); await snap(p, 'colors', 'Every page in your colors', { s: 2.4 });
  card('Same address as before', 'Your team, favorites and plans are still there. Old links still work.', 3.4);
  await browser.close();
}

// ---------------------------------------------------------------- the pictures, cut together
async function cut() {
  const F = JSON.parse(fs.readFileSync(path.join(WORK, 'film.json'), 'utf8')), browser = await chromium.launch(), pg = await browser.newPage({ viewport: { width: W, height: H } });
  const file = (p) => 'data:image/png;base64,' + fs.readFileSync(p).toString('base64');
  await pg.setContent('<canvas width="' + W + '" height="' + H + '"></canvas>');
  await pg.evaluate(async ({ W, H, HEAD, SCALE, icon }) => {
    const c = document.querySelector('canvas'), g = c.getContext('2d', { alpha: false }), font = (n, w) => w + ' ' + n + 'px Inter, "Segoe UI", Roboto, "DejaVu Sans", sans-serif';
    const load = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; }, ICON = await load(icon);
    // (two lines of about the same length, not one word alone on the second; \n = the second line starts here)
    const lines = (t, w) => t.split('\n').flatMap((x) => even(x, w)), even = (t, w) => { const n = wrap(t, w).length; while (n > 1 && w > 200 && wrap(t, w - 20).length === n) w -= 20; return wrap(t, w); };
    const wrap = (t, w) => { const out = ['']; t.split(' ').forEach((x) => { const a = out[out.length - 1], b = a ? a + ' ' + x : x; if (a && g.measureText(b).width > w) out.push(x); else out[out.length - 1] = b; }); return out; };
    const back = () => { const b = g.createRadialGradient(W * 0.85, -100, 0, W * 0.85, -100, 1400); b.addColorStop(0, '#4a2b16'); b.addColorStop(0.75, '#11161d'); g.fillStyle = '#11161d'; g.fillRect(0, 0, W, H); g.fillStyle = b; g.fillRect(0, 0, W, H); };
    // one whole picture, drawn once and kept: the words, how far the film is, and the phone's screen under them
    window.__scene = async (s, k, n) => {
      const o = document.createElement('canvas'); o.width = W; o.height = H; back(); g.textBaseline = 'alphabetic'; let bad = null;
      if (s.title) {
        const y0 = H / 2 - 490; g.textAlign = 'center'; g.drawImage(ICON, W / 2 - 130, y0, 260, 260); g.fillStyle = '#fff'; g.font = font(92, 800); const t = lines(s.title, 920); t.forEach((x, i) => g.fillText(x, W / 2, y0 + 420 + i * 106));
        g.fillStyle = '#c5ced8'; g.font = font(50, 500); const y = y0 + 420 + t.length * 106 + 10; lines(s.text, 880).forEach((x, i) => g.fillText(x, W / 2, y + i * 72));
      } else if (s.full) { g.imageSmoothingQuality = 'high'; g.drawImage(await load(s.src), 0, 0, W, H); }
      else {
        g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = font(60, 750); const t = lines(s.cap, W - 112); if (t.length > 2) bad = s.cap;
        t.forEach((x, i) => g.fillText(x, 56, (t.length > 1 ? 114 : 150) + i * 72));
        const im = await load(s.src); g.save(); g.beginPath(); g.roundRect(0, HEAD, W, H, [36, 36, 0, 0]); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, HEAD, W, im.height * W / im.width); g.restore();
        if (s.box) { g.strokeStyle = '#f0883e'; g.lineWidth = 9; g.beginPath(); g.roundRect(Math.max(8, s.box.x * SCALE - 8), HEAD + s.box.y * SCALE - 8, Math.min(W - 16, s.box.width * SCALE + 16), s.box.height * SCALE + 16, 20); g.stroke(); }
        g.strokeStyle = '#f0883e'; g.lineWidth = 4; g.beginPath(); g.roundRect(0, HEAD, W, H, [36, 36, 0, 0]); g.stroke();
      }
      const w = (W - 112 - (n - 1) * 8) / n; if (!s.full && !s.still) for (let i = 0; i < n; i++) { g.fillStyle = i <= k ? '#f0883e' : 'rgba(255,255,255,.22)'; g.beginPath(); g.roundRect(56 + i * (w + 8), 34, w, 8, 4); g.fill(); }
      o.getContext('2d').drawImage(c, 0, 0); s.o = o; (window.__S = window.__S || [])[k] = s; return bad;
    };
    // k: the picture; mix: how much of the one after it is there already (0 to 1); t: how far the tap is (0 = no finger yet, 1 = done)
    window.__frame = (k, mix, t) => {
      const s = __S[k]; g.globalAlpha = 1; g.drawImage(s.o, 0, 0);
      if (s.tap && t > 0) {
        const x = s.tap.x * SCALE, y = HEAD + s.tap.y * SCALE, on = Math.min(1, t / 0.25), down = t > 0.55, r = 58 * (down ? 0.82 : 1.25 - 0.25 * on), wave = down ? (t - 0.55) / 0.45 : 0;
        if (down) { g.globalAlpha = 0.85 * (1 - wave); g.strokeStyle = '#fff'; g.lineWidth = 9; g.beginPath(); g.arc(x, y, 58 + 74 * wave, 0, 7); g.stroke(); }
        g.globalAlpha = 0.45 * on; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.globalAlpha = on; g.strokeStyle = '#11161d'; g.lineWidth = 9; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 5; g.stroke();
      }
      if (mix > 0) { g.globalAlpha = mix; g.drawImage(__S[k + 1].o, 0, 0); } g.globalAlpha = 1;
      return c.toDataURL('image/png').slice(22);
    };
  }, { W, H, HEAD, SCALE, icon: file(path.join(REPO, 'assets/icon-192.png')) });
  for (let k = 0; k < F.length; k++) { const bad = await pg.evaluate(([s, i, n]) => __scene(s, i, n), [Object.assign({ still: FILMS[KIND].still }, F[k], F[k].img ? { src: file(path.join(WORK, F[k].img)) } : {}), k, F.length]); if (bad) throw new Error('more than two lines: ' + bad); }
  const ff = spawn(process.env.FFMPEG || 'ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'png', '-framerate', String(FPS), '-i', '-', '-an', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', FILMS[KIND].still ? '27' : '24', '-profile:v', 'high', '-level', '4.0',
    '-g', String((FILMS[KIND].still ? 10 : 2) * FPS), '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-threads', '2', '-map_metadata', '-1', '-movflags', '+faststart', OUT], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((r) => ff.on('close', r)); ff.stdin.on('error', () => {}); let n = 0;
  const put = async (k, mix, t, times) => { const b = Buffer.from(await pg.evaluate((a) => __frame(...a), [k, mix, t]), 'base64'); for (let i = 0; i < times; i++) { n++; if (!ff.stdin.write(b)) await Promise.race([new Promise((r) => ff.stdin.once('drain', r)), done]); } };
  const TAP = 20, MIX = 6;   // (frames: a tap, a change of picture)
  for (let k = 0; k < F.length; k++) {
    const s = F[k], sec = s.s || Math.max(s.tap ? 1.6 : 1.5, 0.7 + (s.cap || '').length / 21) - (s.tap ? (TAP + MIX) / FPS : 0);   // (the words' reading time goes on while the button is pressed)
    await put(k, 0, 0, Math.round(FPS * sec));
    if (s.tap) for (let i = 1; i <= TAP; i++) await put(k, 0, i / TAP, 1);
    if (k < F.length - 1) for (let i = 1; i <= MIX; i++) await put(k, i / (MIX + 1), s.tap ? 1 : 0, 1);
  }
  ff.stdin.end(); const code = await done; await browser.close(); if (code) throw new Error('ffmpeg stopped (' + code + ')');
  if (FILMS[KIND].still) execFileSync(process.env.FFMPEG || 'ffmpeg', ['-y', '-loglevel', 'error', '-ss', '0.5', '-i', OUT, '-frames:v', '1', '-vf', 'scale=iw*2/3:-2', '-q:v', '4', OUT.replace(/\.mp4$/, '.jpg')]);
  console.log(path.relative(process.cwd(), OUT) + ': ' + (n / FPS).toFixed(1) + ' seconds, ' + (fs.statSync(OUT).size / 1048576).toFixed(1) + ' MB');
}

(async () => {
  fs.mkdirSync(WORK, { recursive: true }); fs.mkdirSync(path.dirname(OUT), { recursive: true });
  if (!FROM) { await FILMS[KIND].shoot(); fs.writeFileSync(path.join(WORK, 'film.json'), JSON.stringify(film, null, 1)); }
  await cut();
})().catch((e) => { console.error('stopped: ' + (e.stack || e)); process.exitCode = 1; }).finally(() => process.exit());
