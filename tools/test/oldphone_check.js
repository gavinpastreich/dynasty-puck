// The site and the auction room as an older phone sees them (old_phone.js: an iPhone on iOS 15.0 / Chrome 95, and one on iOS 15.8
// to 16.1), about a minute:
//   node tools/test/oldphone_check.js            --port=8661    parts: css pages room tooold    --shots=<folder> also keeps pictures
//   node tools/test/oldphone_check.js pages --all            every page (several minutes); --pages=cap,trade: only these
// css      the published style sheet (tools/old_css.py) holds every rule of assets/app.css, in order, so nothing changes in today's
//          browsers; tools/bundle_site.py puts it in place
// pages    the main pages in dark and light at 390 px: no script error, nothing wider than the screen, and against a new browser no
//          colored field, frame or text that lost its color, and no button that is covered or gone
// room     the auction room by hand: the commissioner sets it up, a manager signs in, puts a player up, bids and sets a max; the
//          bar at the bottom; the Alerts window says in a sentence what this iPhone can't do
// tooold   a browser from before iOS 14.5 or Chrome 87 gets one plain sentence, and nothing else runs; "Open it anyway" does
'use strict';
const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const { chromium } = require(process.env.PW_PATH || 'playwright'), old = require('./old_phone.js'), { tooWide } = require('./page_kit.js');
const REPO = path.join(__dirname, '..', '..'), arg = (k) => (process.argv.find((a) => a.startsWith('--' + k + '=')) || '=').split('=')[1], PORT = +(process.env.PORT || arg('port') || 8661), AT = 'http://localhost:' + PORT + '/';
const ONLY = process.argv.slice(2).filter((a) => !/^-/.test(a)), run = (p) => !ONLY.length || ONLY.includes(p), SHOTS = arg('shots'), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-oldphone-'));
const PAGES = ['home', 'team', 'live', 'matchup', 'trade', 'fa', 'player', 'cap', 'standings', 'settings', 'cats?view=mine', 'rivals?view=all', 'players', 'auction-board'];
let n = 0, bad = 0; const ok = (c, m, more) => { n++; if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (c || more === undefined ? '' : ': ' + (typeof more === 'string' ? more : JSON.stringify(more)).slice(0, 900))); return c; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// what is on the screen, element by element (runs in the page)
function looks() {
  const out = {}, alpha = (c) => { const m = /rgba\([^)]*, ([\d.]+)\)|\/ ([\d.]+)\)/.exec(c); return m ? +(m[1] || m[2]) : c === 'transparent' ? 0 : 1; };
  const at = (e) => { let p = ''; for (; e && e !== document.body; e = e.parentElement) p = '/' + e.tagName + [...e.parentElement.children].indexOf(e) + p; return p; };
  document.querySelectorAll('.top, .top *, .famtabs, .famtabs *, #main, #main *, .tabbar, .tabbar *, #modal-bg.open *').forEach((e) => {
    if (e.closest('svg, .sr-only, .tog') || !e.getClientRects().length) return;
    const s = getComputedStyle(e), r = e.getClientRects()[0], o = { t: (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30), c: s.color, bg: s.backgroundImage !== 'none' ? 1 : alpha(s.backgroundColor), b: '' };
    ['Top', 'Left', 'Bottom'].forEach((k) => { if (s['border' + k + 'Style'] !== 'none' && parseFloat(s['border' + k + 'Width'])) o.b += (s['border' + k + 'Color'] === s.color ? 'text' : 'own') + ' '; });
    if (/^(A|BUTTON|SELECT|INPUT)$/.test(e.tagName) && !e.disabled && r.width && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= document.documentElement.clientWidth) { const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!h || e.closest('.top, .famtabs, .tabbar') || !h.closest('.top, .famtabs, .tabbar')) { o.hit = h && (e.contains(h) || h.contains(e)) ? 1 : 0; o.over = h ? h.tagName + ' ' + (h.getAttribute('class') || h.id) : ''; } }   // (what the page scrolls under is no cover)
    out[at(e)] = o;
  });
  return { all: out };
}
// what a new browser shows (a) and an old one (b) doesn't
function lost(a, b) {
  const L = []; let same = 0;
  for (const k in a.all) {
    const x = a.all[k], y = b.all[k]; if (!y || x.t !== y.t) continue; same++;
    if (x.bg > 0.02 && !y.bg) L.push('no background: "' + x.t + '" ' + k.slice(-60)); if (x.c !== y.c) L.push('text color ' + x.c + ' → ' + y.c + ': "' + x.t + '" ' + k.slice(-60));
    if (x.b !== y.b && /text/.test(y.b)) L.push('frame in the text\'s color: "' + x.t + '" ' + k.slice(-60)); if (x.hit === 1 && y.hit === 0) L.push('covered by ' + y.over + ': "' + x.t + '" ' + k.slice(-60));
  }
  const gone = Object.keys(a.all).filter((k) => a.all[k].hit === 1 && !b.all[k]); if (gone.length > 3) L.push('gone: ' + gone.length + ' buttons, ' + a.all[gone[0]].t);
  return { same, of: Object.keys(a.all).length, L };
}
(async () => {
  const t0 = Date.now(); process.on('exit', () => fs.rmSync(DIR, { recursive: true, force: true }));
  const browser = await chromium.launch(), errs = [], said = [];
  const phone = async (as, who, more) => {
    const c = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1' }, more));
    await c.route(/^https:/, (r) => r.abort()); if (as !== 'none') await old(c, as); await c.addInitScript(() => { localStorage.setItem('dp_aur_link', '1'); if (!localStorage.getItem('dp_team')) { localStorage.setItem('dp_team', '"ROO"');   // (the link: else the first auction page opens anew, app.js, while it is read)
      localStorage.setItem('dp_newlook', '{"done":1}'); } });
    const p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => { p.errs.push(e.message); errs.push(who + ': ' + e.message); }); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|status of/.test(m.text())) errs.push(who + ': ' + m.text()); });
    p.on('dialog', (d) => { said.push(d.message()); d.accept(); }); return p;
  };
  const wide = [], shot = async (p, name) => { if (/^room/.test(name)) { const w = await p.evaluate(tooWide); if (w.over > 1) wide.push(name + ': ' + w.over + ' px, ' + w.who); } if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, name.replace(/\W+/g, '-') + '.png') }); } };
  const theme = (p, t) => p.evaluate((x) => { localStorage.setItem('dp_theme', JSON.stringify(x)); window.dpLook(); }, t);
  const still = async (p) => { let h = '', k = 0; for (let i = 0; i < 60 && k < 3; i++) { await wait(120); const x = await p.evaluate(() => document.getElementById('main').innerHTML.length + location.hash); k = x === h ? k + 1 : 0; h = x; } };

  if (run('css')) {
    // both sheets, every selector with its rule and where it stands, read by this browser
    const p = await browser.newPage(), raw = fs.readFileSync(path.join(REPO, 'assets/app.css'), 'utf8');
    const r = await p.evaluate(([a, b]) => {
      const cut = (s) => { const o = ['']; let d = 0; for (const c of s) { if ('(['.includes(c)) d++; if (')]'.includes(c)) d--; if (c === ',' && !d) o.push(''); else o[o.length - 1] += c; } return o.map((x) => x.trim()); };
      const flat = (css) => { const s = new window.CSSStyleSheet(); s.replaceSync(css); const out = []; let g = 0; const go = (L, w) => [...L].forEach((x) => { if (x instanceof window.CSSSupportsRule && /^not \((color: color-mix|container-type)/.test(x.conditionText)) return; g++; if (x.selectorText) cut(x.selectorText).forEach((y) => out.push(w + ' ' + y + ' {' + x.style.cssText)); else if (x.cssRules && !/^@(-webkit-)?keyframes/.test(x.cssText)) go(x.cssRules, w + x.cssText.split('{')[0]); else out.push(w + x.cssText); }); go(s.cssRules, ''); return out; };
      const A = flat(a), B = flat(b); let far = 0; const left = new Map(); B.forEach((x, i) => { if (!left.has(x)) left.set(x, []); left.get(x).push(i); }); const no = A.filter((x, i) => { const at = left.get(x); if (!at || !at.length) return true; far = Math.max(far, Math.abs(at.shift() - i)); return false; });
      return { n: A.length, m: B.length, no: no.slice(0, 3), far };
    }, [raw, old.sheet()]);
    ok(r.n > 2500 && r.n === r.m && !r.no.length && r.far < 6, 'css: the published sheet has the same ' + r.n + ' rules in the same order for today\'s browsers', r); await p.close();
    const left = old.css(old.sheet(), 'old').replace(/\/\*[\s\S]*?\*\//g, '').match(/@supports not \(color: x-mix[^{]*\{ [^}]*x-mix[^}]*\}/g); ok(!left, 'css: none of the lines for older phones needs color-mix() itself', left && left.slice(0, 2));
    // a ground in the text's own color would hide the text (the contract pills in the schemes that are easier to tell apart)
    const own = old.sheet().replace(/\/\*[\s\S]*?\*\//g, '').match(/background(-color)?:\s*currentcolor/gi); ok(!own, 'css: no ground in the color of its own text for older phones', own);
    const d = path.join(DIR, 'site'); fs.mkdirSync(d + '/assets/js', { recursive: true }); fs.writeFileSync(d + '/index.html', '<script src="assets/js/a.js"></script>\n'); fs.writeFileSync(d + '/assets/js/a.js', 'var a;'); fs.writeFileSync(d + '/assets/app.css', raw);
    cp.execFileSync('python3', [path.join(REPO, 'tools/bundle_site.py'), d, '--plain']); ok(fs.readFileSync(d + '/assets/app.css', 'utf8') === old.sheet(), 'css: tools/bundle_site.py publishes that sheet');
  }

  let out = '', key = ''; const srv = cp.spawn(process.execPath, [path.join(REPO, 'tools/auction-server/server.js'), '--port', String(PORT), '--dir', path.join(DIR, 'data'), '--site', '--tick-ms', '300', '--vapid-subject', 'mailto:auction@example.test'], { stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', (x) => { out += x; }); srv.stderr.on('data', (x) => { out += x; }); process.on('exit', () => { try { srv.kill(); } catch (e) { /* gone */ } });
  for (let i = 0; i < 300 && !key; i++) { await wait(100); key = (/SETUP KEY: (\S+)/.exec(out) || [])[1] || ''; } if (!key) throw new Error('the server did not start: ' + out.slice(-400));

  if (run('pages')) {
    const [N, O] = await Promise.all([phone('now', 'new'), phone('old', 'old')]); await Promise.all([N, O].map((p) => p.goto(AT + '#/home').then(() => p.waitForSelector('#main .foot', { state: 'attached', timeout: 30000 }))));
    ok(await O.evaluate(() => !CSS.supports('selector(:x-has(a))') && !window.PushManager && !document.createElement('dialog').showModal && ![].at && getComputedStyle(document.documentElement).getPropertyValue('--accent-n').length > 5), 'pages: the old phone is one');
    const LIST = process.argv.includes('--all') ? await O.evaluate(() => Object.keys(DP.pages).filter((r) => !/^app(-|$)/.test(r)).concat(Object.keys(DP.MOVED || {}).map((r) => DP.linkNow(r).replace(/^#\//, '')))) : arg('pages') ? arg('pages').split(',') : PAGES;
    for (const r of LIST) {
      const L = []; let same = 0, of = 0;
      await Promise.all([N, O].map(async (p) => { await p.evaluate((x) => { location.hash = '#/' + (x === 'player' ? 'player/' + encodeURIComponent(DP.E.P.filter((q) => q.gm && q.ytd)[0].id) : x); }, r); await still(p); await p.evaluate(() => scrollTo(0, 0)); }));
      for (const t of ['light', 'dark']) { await Promise.all([N, O].map((p) => theme(p, t))); await wait(60); const [a, b] = await Promise.all([N, O].map((p) => p.evaluate(looks))), x = lost(a, b); same += x.same; of += x.of; x.L.forEach((y) => L.push(t + ': ' + y)); await shot(O, r + ' ' + t); }
      for (const [p, who] of [[N, 'a new browser'], [O, 'the old phone']]) { const w = await p.evaluate(tooWide); if (w.over > 1) L.unshift(who + ': the page is ' + w.over + ' px wider than the screen: ' + w.who); }
      ok(!L.length && same > of * 0.8, 'pages: ' + r + ' (' + same + ' parts compared)', L.length ? L.slice(0, 5).concat(L.length + ' in all') : same + ' of ' + of);
    }
    // (.tog, left out above: its tick shows in place of its color)
    await O.evaluate(() => { location.hash = '#/matchup'; }); await still(O); ok(await O.evaluate(() => { const i = document.querySelector('#m-inj'), r = i.getBoundingClientRect(); return i.checked && r.width >= 16 && getComputedStyle(i).opacity === '1' && document.elementFromPoint(r.left + 8, r.top + 8) === i; }), 'pages: a toggle without :has() shows its tick');
    await N.context().close(); await O.context().close();
    // a phone in between (color-mix() and @container missing, :has() there)
    const M = await phone('mid', 'mid'); await M.goto(AT + '#/home'); await M.waitForSelector('#main .foot', { state: 'attached', timeout: 30000 }); ok(await M.evaluate(() => { const s = getComputedStyle(document.querySelector('.top')).backgroundColor; return /0\.88\)$/.test(s); }), 'pages: iOS 15.8: the bar at the top isn\'t see-through'); await M.context().close();
  }

  if (run('room')) {
    const cm = await phone('old', 'commissioner'); await cm.goto(AT + '#/auction-setup?setup=1'); await cm.waitForSelector('#aur-sf'); await cm.waitForFunction(() => document.querySelector('#aur-surl').value); await cm.fill('#aur-skey', key); await cm.fill('#aur-scp', 'commish-pass-1'); await shot(cm, 'room setup'); await cm.tap('#aur-sf button.btn.primary'); await cm.waitForSelector('.aur-pw');
    const pws = await cm.$$eval('#modal-body tr', (R) => R.map((r) => [r.cells[0].textContent.replace(' (you)', '').trim(), r.cells[1].textContent.trim()])), teams = await cm.evaluate(() => DP.AU.v.teams.map((x) => [x.t, x.name])); await cm.tap('text=Done'); await cm.waitForSelector('[data-cm="start"]'); await cm.evaluate(() => DP.AU.act({ type: 'cm.settings', patch: { sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' }, openSecs: 3600, extSecs: 60, nomPerTeam: 3 } }));
    await shot(cm, 'room commissioner'); said.length = 0; await cm.tap('[data-cm="start"]'); await cm.waitForSelector('[data-cm="pause"]', { timeout: 8000 }).catch(() => {});
    ok(await cm.evaluate(() => DP.AU.v.status === 'live') && /^Open the auction now\?/.test(said[0] || ''), 'room: set up, and opened by the commissioner (asked the browser\'s own way)', said);
    const sign = async (p, i) => { await p.goto(AT + '#/auction-setup'); await p.waitForSelector('#aur-lt'); await p.selectOption('#aur-lt', teams[i][0]); await p.fill('#aur-lp', pws.find((x) => x[0] === teams[i][1])[1]); await p.tap('#aur-lf2 button'); await p.waitForSelector('.aur-me'); await p.waitForFunction(() => DP.AU.live === 'live'); };
    const a = await phone('old', 'manager'), b = await phone('mid', 'other manager'); await Promise.all([sign(a, 0), sign(b, 1)]); await shot(a, 'room signed in');
    // the room's own bar, on both: every tab can be tapped (a covered one can't)
    for (const p of [a, b]) { const got = []; for (const k of ['nom', 'team', 'chat', 'bids', 'nom']) { await p.tap('#aur-tabs [data-sec=' + k + ']', { timeout: 3000 }).catch(() => {}); got.push(await p.evaluate(() => document.querySelector('.aur').dataset.sec)); await shot(p, 'room ' + (p === a ? 'old ' : 'mid ') + k); } ok(got.join() === 'nom,team,chat,bids,nom', 'room: the bar at the bottom changes the part shown' + (p === a ? '' : ' (iOS 15.8)'), got); }
    await a.tap('[data-nom]'); await a.waitForSelector('#aur-nok'); await a.waitForTimeout(400); await shot(a, 'room put up'); await a.tap('#aur-nok'); await a.waitForFunction(() => DP.AU.v.lots.length === 1, null, { timeout: 6000 }).catch(() => {}); ok(await a.evaluate(() => DP.AU.v.lots.length === 1 && DP.AU.v.lots[0].by === DP.AU.me().t), 'room: a player is put up');
    await b.tap('#aur-tabs [data-sec=bids]'); await b.waitForSelector('[data-quick]'); await b.waitForTimeout(1900); await b.tap('[data-quick]'); const t1 = teams[1][0]; ok(await b.waitForFunction((t) => DP.AU.v.lots[0].by === t, t1, { timeout: 6000 }).then(() => 1, () => 0), 'room: iOS 15.8: outbid with one tap');
    await a.tap('#aur-tabs [data-sec=bids]'); await a.waitForFunction((t) => DP.AU.v.lots[0].by === t, t1); await a.waitForTimeout(1900); await shot(a, 'room outbid'); await a.tap('.aur-lot [data-bidm]'); await a.waitForSelector('#aur-bma'); await a.fill('#aur-bma', '3'); await a.waitForTimeout(300); await shot(a, 'room bid window'); await a.tap('#aur-bmx'); await a.waitForTimeout(900); await shot(a, 'room max');
    ok(await a.evaluate(() => DP.AU.v.lots[0].by === DP.AU.me().t && /Your max: \$3\.0M/.test(document.querySelector('.aur-lot').innerText)), 'room: a max of $3M takes the lead back', await a.evaluate(() => document.querySelector('.aur-lot').innerText));
    ok(await a.evaluate(() => { const c = document.querySelector('.aur-me'), s = getComputedStyle(c); return s.position === 'sticky' && !/rgba\([^)]*, 0(\.\d+)?\)|transparent/.test(s.backgroundColor); }), 'room: the bar with the money isn\'t see-through');
    // the last seconds: the colored strip that empties is there, and the sale goes through
    await a.tap('[data-act=big]'); await a.waitForSelector('.aur-bigb'); await shot(a, 'room big buttons'); await cm.evaluate(() => DP.AU.act({ type: 'cm.clock', lot: DP.AU.v.lots[0].id, secs: 12 })); await a.waitForSelector('.aur-go > i', { timeout: 9000 }).catch(() => {}); await shot(a, 'room going');
    ok(await a.evaluate(() => { const i = document.querySelector('.aur-go > i'); return !!i && /0\.26\)$/.test(getComputedStyle(i).backgroundColor); }), 'room: the last seconds show their strip'); await a.tap('[data-act=big]');
    ok(await a.waitForFunction(() => DP.AU.v.done.length === 1 && DP.AU.v.done[0].by === DP.AU.me().t, null, { timeout: 16000 }).then(() => 1, () => 0), 'room: and the player is won', await a.evaluate(() => DP.AU.v.done)); await a.waitForTimeout(500); await shot(a, 'room won');
    await a.evaluate(() => document.querySelector('[data-alerts], .aur-bar button[aria-label*="lert"]').click()); await a.waitForSelector('#aur-alnow'); await a.waitForTimeout(700); await shot(a, 'room alerts'); const al = await a.evaluate(() => document.querySelector('#modal-body').innerText.replace(/\s+/g, ' '));
    ok(/from iOS 16\.4 on, and this one has 15\.0/.test(al) && !/Add to Home Screen/.test(al) && /can't keep the screen on/.test(al), 'room: Alerts says what this iPhone can\'t do', al);
    await cm.evaluate(() => { document.querySelectorAll('#main details').forEach((d) => { d.open = true; }); }); await shot(cm, 'room commissioner, all open'); ok(!wide.length, 'room: none of these screens is wider than the phone', wide.slice(0, 3));
    await Promise.all([a, b, cm].map((p) => p.context().close()));
  }

  if (run('tooold')) {
    const p = await phone('now', 'too old'); await p.addInitScript(() => { const s = CSS.supports.bind(CSS); CSS.supports = function (k, v) { return k === 'inset' ? false : s.apply(null, arguments); }; }); await p.goto(AT + '#/auction-room'); await p.waitForTimeout(500); await shot(p, 'too old');
    const x = await p.evaluate(() => [document.getElementById('main').innerText.trim(), !!window.DP, [...document.querySelectorAll('.top, .tabbar')].filter((e) => e.offsetHeight).map((e) => e.className)]); ok(/^This browser is too old for our site/.test(x[0]) && /Software Update/.test(x[0]) && x[0].length < 600 && !x[1] && !x[2].length && !p.errs.length, 'tooold: one plain sentence, and nothing else runs', [x, p.errs]);
    await p.tap('text=Open it anyway'); ok(await p.waitForSelector('#main .foot', { state: 'attached', timeout: 20000 }).then(() => 1, () => 0), 'tooold: "Open it anyway" opens the page');
    await p.context().close();
  }
  ok(!errs.length, 'no script error on any of them', [...new Set(errs)].slice(0, 6));
  await browser.close(); console.log((bad ? '✗ ' : '✓ ') + (n - bad) + '/' + n + ' checks of older phones passed (' + Math.round((Date.now() - t0) / 1000) + ' s)'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
