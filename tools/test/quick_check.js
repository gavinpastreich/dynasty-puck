// "What needs me today" (needs.js), the player quick view (quick.js) and Jump anywhere (jump.js), in a browser:
//   PW_PATH=... node tools/test/quick_check.js            all three parts (about a minute)
//   PW_PATH=... node tools/test/quick_check.js needs      one part alone (needs, view or jump)
// needs: the card's lines against the pages they link to, for every team; made-up rosters for the lines no team has today
// view:  the panel's numbers against the player page for 40 random players, how fast it opens on a slow phone, how it closes
const path = require('path');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const ROOT = process.env.DP_ROOT || path.join(__dirname, '..', '..'); // DP_ROOT: test a built site (e.g. _site/staging)
const URL = 'file://' + path.join(ROOT, 'index.html') + '#/';
const only = process.argv.slice(2);
let fails = 0, n = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + (typeof more === 'string' ? more : JSON.stringify(more)).slice(0, 600)); } else console.log('ok  ', m); };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, DESK = { viewport: { width: 1360, height: 900 } };

const PARTS = {};
PARTS.needs = async (open) => {
  let page = await open(DESK, null);
  await page.goto(URL + 'home'); await page.waitForSelector('.page-head');
  ok(await page.evaluate(() => !document.querySelector('.needs')), 'needs: no team chosen, no card on the home page');
  await page.goto(URL + 'team/ROO'); await page.waitForSelector('#tj-lineup');
  ok(await page.evaluate(() => !document.querySelector('.needs')), 'needs: no team chosen, no card on a Team Hub');

  // every team: home and Team Hub show the same card, and each line's names and numbers are on the part of the site it opens
  const bad = [], kinds = {}; let lines = 0;
  const teams = await page.evaluate(() => DP.E.teams.slice());
  await page.evaluate(() => { DP.U.store.set('teamView', 'week'); });
  for (const t of teams) {
    const r = await page.evaluate((t) => {
      DP.state.team = t; const E = DP.E, box = () => document.createElement('div'), out = { bad: [], kinds: [] };
      const home = box(), hub = box(), h = { q: {}, arg: t, route: 'team' };
      DP.pages.home.render(home, { q: {} }); DP.pages.team.render(hub, h);
      const ch = home.querySelector('.needs'), ct = hub.querySelector('.needs');
      if (!ch || !ct) return { bad: ['no card'], kinds: [] };
      if (ch.innerHTML !== ct.innerHTML) out.bad.push('home and Team Hub differ');
      if (home.children[1] !== ch) out.bad.push('not the first card on the home page');
      const N = DP.needs(t), tx = (e) => (e ? e.textContent.replace(/\s+/g, ' ') : ''), pages = {};
      if (N.items.length !== ct.querySelectorAll('.needs-l:not(.needs-n) li').length) out.bad.push('lines missing');
      const target = (x) => {
        if (x.sec) return tx(hub.querySelector('#' + x.sec));
        const m = /^#\/([a-z]+)/.exec(x.href)[1], q = {}; (x.href.split('?')[1] || '').split('&').forEach((s) => { const k = s.split('='); if (k[0]) q[k[0]] = decodeURIComponent(k[1]); });
        const key = m + JSON.stringify(q); if (!pages[key]) { pages[key] = box(); document.body.appendChild(pages[key]); DP.pages[m].render(pages[key], { route: m, q, arg: null }); }
        return tx(pages[key]);
      };
      N.items.forEach((x) => {
        out.kinds.push(x.k); const d = box(); d.innerHTML = x.html; const T = target(x);
        if (!T) { out.bad.push(x.k + ': nothing at ' + x.href + ' ' + x.sec); return; }
        const names = [...d.querySelectorAll('b')].map((b) => b.textContent).filter((s) => E.P.some((p) => p.n === s));
        names.forEach((s) => { if (T.indexOf(s) < 0) out.bad.push(x.k + ': ' + s + ' is not on ' + (x.sec || x.href)); });
        const money = x.sec === 'tj-ir' ? (tx(d).match(/\(\$[\d.]+M left\)|needs \$[\d.]+M more/g) || []).map((s) => /\$[\d.]+M/.exec(s)[0]) : [];
        money.forEach((s) => { if (T.indexOf(s) < 0) out.bad.push(x.k + ': ' + s + ' is not on the IR card'); });
        if (x.k === 'gmin' && tx(hub.querySelector('#tj-lineup')).indexOf(/\d+%/.exec(tx(d))[0] + ' chance of fewer') < 0) out.bad.push('gmin: the lineup check has another chance');
      });
      // and the other way round: what those cards flag is on the list
      const L = tx(hub.querySelector('#tj-lineup')), has = (k) => N.items.some((x) => x.k === k), all = tx(ct);
      if (/lineup is optimal/.test(L) && (has('swap') || has('waste') || has('empty'))) out.bad.push('the lineup check says optimal');
      if (!/lineup is optimal/.test(L) && /As set in Fantrax/.test(L) && !(has('swap') || has('waste') || has('empty'))) out.bad.push('the lineup check has changes, the card none');
      if (/Goalie minimum: your set lineup/.test(L) !== has('gmin')) out.bad.push('goalie minimum on one only');
      const X = DP.irCheck(t);
      X.rows.filter((r) => r.st === 'healthy').forEach((r) => { if (all.indexOf(r.p.n) < 0) out.bad.push(r.p.n + ' healthy in IR, not on the card'); });
      if (!!X.toIR.length !== has('toir')) out.bad.push('IR moves on one only');
      if ((E.teamCap(t)[0].space < -0.0005) !== has('cap') || (X.n > X.lim) !== has('roster')) out.bad.push('cap or roster limit');
      if (!N.items.length && !/Nothing needs you today\. Next: /.test(all)) out.bad.push('no "nothing" line');
      Object.values(pages).forEach((b) => b.remove());
      return out;
    }, t);
    r.kinds.forEach((k) => { kinds[k] = (kinds[k] || 0) + 1; lines++; });
    r.bad.forEach((b) => bad.push(t + ': ' + b));
  }
  ok(!bad.length, 'needs: ' + lines + ' lines of ' + teams.length + ' teams agree with the pages they open (' + Object.keys(kinds).map((k) => k + ' ' + kinds[k]).join(', ') + ')', bad);

  // lines no team may have today: made-up rosters and clocks (put back afterwards)
  const S = await page.evaluate(() => {
    const E = DP.E, out = {}, t = E.teams[0], save = DP.nowOverride, txt = () => { E.version++; const d = document.createElement('div'); d.innerHTML = DP.needsCard(t); return d.textContent.replace(/\s+/g, ' '); };
    DP.state.team = t; if (E.lockWeek() === null) return null;
    const ros = E.rosters[t], fs = ros.map((p) => [p, p.fs]), back = () => fs.forEach((x) => { x[0].fs = x[1]; });
    ros.filter((p) => p.fs === 'A' && !p.G).slice(0, 2).forEach((p) => { p.fs = 'M'; }); out.empty = txt(); back();
    ros.forEach((p) => { if (p.fs === 'A') p.fs = 'R'; }); out.none = txt(); back();
    ros.filter((p) => p.fs === 'M').slice(0, 6).forEach((p) => { p.fs = 'R'; }); out.over = txt(); back();
    const b = ros.find((p) => p.fs === 'A' && typeof p.cy[0] === 'number'); b.cy[0] += 150; out.cap = txt(); b.cy[0] -= 150;
    // lineups lock tonight and one goalie of the lineup isn't confirmed
    const wi = E.lockWeek(), lock = E.lockTime(wi), et = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    const g = ros.find((p) => p.G && p.fs === 'A' && p.nt26 && p.nhl), sc = DP.league.score, live = sc && sc.live;
    if (g && sc) {
      const sched = DP.nhl.sched[g.nt26], d = E.dayIndex(et(lock)), add = !sched.some((r) => r[0] === d); if (add) sched.push([d, 'BOS', 1, 0]);
      DP.nowOverride = new Date(lock - 2 * 36e5).toISOString();
      const L = (e) => { sc.live = { date: et(lock), sg: { [g.nt26]: e } }; return txt(); };
      out.g = g.n; out.unconf = L([['12:00', g.n, 'L', g.nhl]]); out.other = L([['12:00', 'Another Goalie', 'C', 1]]); out.conf = L([['12:00', g.n, 'C', g.nhl]]);
      sc.live = { date: et(lock), sg: { [g.nt26]: [['12:00', g.n, 'L', g.nhl]] } }; DP.nowOverride = new Date(+lock + 36e5).toISOString(); out.locked = txt();
      if (add) sched.pop(); sc.live = live;
    }
    DP.nowOverride = save; back(); E.version++;
    return out;
  });
  if (S) {
    ok(/2 starting spots are empty/.test(S.empty), 'needs: empty starting spots', S.empty);
    ok(/No starters are set in Fantrax/.test(S.none), 'needs: no lineup set', S.none);
    ok(/\d over the limit of \d+/.test(S.over), 'needs: Active + Bench over the limit', S.over);
    ok(/You are \$[\d.]+M over the/.test(S.cap), 'needs: over the cap', S.cap);
    if (S.g) {
      ok(S.unconf.indexOf(S.g + " isn't confirmed to start tonight: lineups lock at") >= 0, 'needs: lock day, a goalie not confirmed', S.unconf);
      ok(S.other.indexOf(S.g + ' is not starting tonight (Another Goalie is confirmed)') >= 0, 'needs: lock day, another goalie confirmed', S.other);
      ok(S.conf.indexOf(S.g + " isn't confirmed") < 0, 'needs: lock day, own goalie confirmed: nothing to say', S.conf);
      ok(!/confirmed/.test(S.locked), 'needs: after the lock nothing about tonight\'s goalie', S.locked);
    }
  }
  // one tap: a line opens the Team Hub on its card, on a phone too, whatever view was used last
  page = await open(PHONE, teams.find((t) => t) && (await page.evaluate(() => DP.E.teams.find((t) => DP.needs(t).items.some((x) => x.sec === 'tj-ir')) || DP.E.teams.find((t) => DP.needs(t).items.some((x) => x.sec)))));
  await page.goto(URL + 'home'); await page.waitForSelector('.needs');
  await page.evaluate(() => DP.U.store.set('teamView', 'season'));
  const sec = await page.evaluate(() => { const a = [...document.querySelectorAll('.needs a[data-needsec]')]; return a.length ? a[a.length - 1].dataset.needsec : null; });
  if (sec) {
    await page.locator('.needs a[data-needsec="' + sec + '"]').last().click(); await page.waitForTimeout(2500);
    const at = await page.evaluate((s) => { const c = document.getElementById(s), r = c && c.getBoundingClientRect(); return { hash: location.hash, top: r && Math.round(r.top), h: r && Math.round(r.height), focus: !!c && c.contains(document.activeElement) }; }, sec);
    ok(/^#\/team\//.test(at.hash) && at.h > 0 && at.top > 30 && at.top < 500 && at.focus, 'needs: one tap opens the Team Hub on that card', at);
    await page.goBack(); await page.waitForTimeout(500);
    ok(await page.evaluate(() => /^#\/(home)?$|^$/.test(location.hash) && !!document.querySelector('.needs')), 'needs: Back returns to the home page');
  }
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'needs: no sideways scroll on a phone');
};

PARTS.view = async (open) => {
  let page = await open(DESK, 'ROO');
  await page.goto(URL + 'players'); await page.waitForSelector('#main a[data-pid]'); await page.waitForTimeout(800);
  // 40 random players (half of them owned, a few on the injury report, a few prospects): panel against player page
  await page.evaluate(() => new Promise((r) => (DP.withCareer ? DP.withCareer(r) : r())));
  const cmp = await page.evaluate(() => {
    const E = DP.E, U = DP.U, tx = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : ''), bad = [], pick = (L, n) => { const a = L.slice(), o = []; while (o.length < n && a.length) o.push(a.splice(Math.floor(Math.random() * a.length), 1)[0]); return o; };
    const Q = [...new Set([].concat(pick(E.P.filter((p) => p.gm && p.ytd), 16), pick(E.P.filter((p) => !p.gm), 9), pick(E.P.filter((p) => p.inj), 6), pick(E.P.filter((p) => p.ct === 'MNR'), 9), pick(E.P.filter((p) => p.G && p.ytd), 3)))];
    const order = E.P.slice().sort((a, b) => b.DV - a.DV);
    Q.forEach((p) => {
      const v = document.createElement('div'), f = document.createElement('div'); v.innerHTML = DP.quickHtml(p); f.innerHTML = DP.playerHtml(p, true);
      const eq = (w, a, b) => { if (a !== b) bad.push(p.n + ' ' + w + ': "' + a + '" / page "' + b + '"'); };
      const head = tx(f.querySelector('.phead')), T = {}; f.querySelectorAll('.stats .stat').forEach((s) => { T[tx(s.querySelector('.l'))] = [tx(s.querySelector('.v')), tx(s.querySelector('.d'))]; });
      const sub = tx(v.querySelector('.qv-h .muted')); sub.split(' · ').forEach((x) => { if (head.indexOf(x) < 0 && x !== 'No NHL team') bad.push(p.n + ' header: ' + x); });
      if (p.gm && (head.indexOf(U.teamName(p.gm)) < 0 || head.indexOf(tx(v.querySelector('.qv-c b:not(.tn)')) || '$') < 0)) bad.push(p.n + ': owner or salary');
      v.querySelectorAll('.qv-t').forEach((t) => { const l = tx(t.querySelector('.l')), val = tx(t.querySelector('.v')), d = tx(t.querySelector('.d')), P = T[l === 'Career NHL games' ? 'Career NHL GP' : l]; if (!P) { bad.push(p.n + ': no tile ' + l); return; } eq(l, val, P[0]); if (/overall|among/.test(d) && P[1].indexOf(d) < 0) bad.push(p.n + ' ' + l + ': "' + d + '" / page "' + P[1] + '"'); });
      const S = {}; if (p.ytd) f.querySelectorAll('table.pstat tbody tr').forEach((r) => { S[tx(r.cells[0])] = tx(r.cells[2]); });
      const cells = [...v.querySelectorAll('.qv-s dl > div')].map((c) => [tx(c.querySelector('dt')), tx(c.querySelector('dd'))]);
      if (p.ytd) { cells.forEach((c) => eq(c[0], c[1], S[c[0]])); if (cells.length < (p.G ? 5 : 11)) bad.push(p.n + ': short season line'); }
      else if (cells.length) { const row = [...f.querySelectorAll('.p-career table tr')].map((r) => [...r.cells].map(tx)).find((r) => r[0] === DP.sy(0) && cells[0][1] === r[3]); if (!row) bad.push(p.n + ': club line not on the page'); }
      const by = (root, re) => tx([...root.querySelectorAll('p, .pc-next')].find((x) => re.test(tx(x))));
      eq('last 14 days', by(v, /^Last 14 days/), by(f, /^Last 14 days/)); eq('next 7 days', tx(v.querySelector('.pc-next')), tx(f.querySelector('.pc-next'))); eq('injury', tx(v.querySelector('.pinj')), tx(f.querySelector('.pinj')));
      const th = /through (\d{4}-\d\d)/.exec(tx(v.querySelector('.qv-c'))), rows = [...f.querySelectorAll('table.pout tr')], st = rows.find((r) => /^Status/.test(tx(r))), cap = rows.find((r) => /^Cap hit/.test(tx(r)));
      if (th) { let last = -1; [...st.cells].forEach((c, i) => { if (i && (!tx(c) || tx(c) === p.ct || p.ct.indexOf(tx(c)) === 0) && /\$/.test(tx(cap.cells[i]))) last = i - 1; }); eq('contract end', th[1], DP.sy(last)); }
      const r = DP.dvRank(p); if (r && order[r.all - 1].DV !== p.DV) bad.push(p.n + ': rank ' + r.all);
      if (/NaN|undefined|null/.test(tx(v))) bad.push(p.n + ': junk text');
    });
    const pool = E.prospectPool(), keys = E.P.filter((p) => { const x = pool.by[p.id]; return (x && x.inPool ? x.key : null) !== DP.radarKey(p); });
    return { n: Q.length, bad, keys: keys.length };
  }).catch((e) => ({ n: 0, bad: [e.message] }));
  ok(cmp.n >= 38 && !cmp.bad.length, 'view: ' + cmp.n + ' random players, every number the same as on the player page', cmp.bad.slice(0, 8));
  ok(cmp.keys === 0, 'view: watchlist keys match the Prospect Radar\'s', cmp.keys);

  const st = () => page.evaluate(() => { const b = document.getElementById('modal-bg'), m = b.querySelector('.modal'), r = m.getBoundingClientRect(); return { open: b.classList.contains('open'), qv: b.classList.contains('qv'), name: b.querySelector('h2') ? b.querySelector('h2').textContent : '', l: Math.round(r.left), t: Math.round(r.top), r: Math.round(innerWidth - r.right), bt: Math.round(innerHeight - r.bottom), full: !!b.querySelector('table.pstat'), hash: location.hash, y: Math.round(scrollY), sw: document.documentElement.scrollWidth - innerWidth, inside: b.contains(document.activeElement), foc: document.activeElement.dataset ? document.activeElement.dataset.pid || '' : '' }; });
  const links = await page.evaluate(() => [...document.querySelectorAll('#main table a[data-pid]')].slice(0, 12).map((a) => [a.dataset.pid, a.textContent]));
  const L = (i) => '#main table a[data-pid="' + links[i][0] + '"]';
  await page.evaluate(() => window.scrollTo(0, 200)); await page.click(L(5)); await page.waitForTimeout(150);
  let s = await st();
  ok(s.open && s.qv && s.name.indexOf(links[5][1]) === 0 && s.r === 0 && s.l > 700 && s.t === 0 && /^#\/players/.test(s.hash), 'view: a click on a name opens the side panel', s);
  ok(await page.evaluate(() => { const b = document.getElementById('modal-bg'); return b.getAttribute('role') === 'dialog' && b.getAttribute('aria-modal') === 'true' && document.getElementById(b.getAttribute('aria-labelledby')) === b.querySelector('h2') && !!document.querySelector('#main').closest('[inert]') && !!document.getElementById('modal-close').getAttribute('aria-label'); }), 'view: a labelled dialog for screen readers, the page behind it out of reach');
  let out = false; for (let i = 0; i < 16; i++) { await page.keyboard.press(i % 5 === 4 ? 'Shift+Tab' : 'Tab'); if (!(await st()).inside) out = true; }
  ok(!out, 'view: Tab stays inside the panel');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200); s = await st();
  ok(!s.open && s.foc === links[5][0] && s.y === 200, 'view: Escape closes it and the focus goes back to the name', s);
  await page.keyboard.press('Enter'); await page.waitForTimeout(150); s = await st(); ok(s.open && s.qv, 'view: Enter on a name opens it');
  const box = await page.locator(L(6)).boundingBox(); await page.mouse.click(box.x + 8, box.y + box.height / 2); await page.waitForTimeout(150); s = await st();
  ok(s.open && s.name.indexOf(links[6][1]) === 0, 'view: a click on another name beside the panel shows that player', s);
  await page.goBack(); await page.waitForTimeout(250); s = await st(); ok(!s.open && /^#\/players/.test(s.hash) && s.y === 200, 'view: Back closes it and stays on the page', s);
  // ctrl click and middle click: the full page in a new tab, no panel here
  for (const [w, o] of [['ctrl click', { modifiers: ['Control'] }], ['middle click', { button: 'middle' }]]) {
    const [tab] = await Promise.all([page.context().waitForEvent('page', { timeout: 5000 }).catch(() => null), page.click(L(4), o)]);
    ok(tab && /#\/player\//.test(tab.url()) && !(await st()).open, 'view: ' + w + ' opens the full page in a new tab', tab && tab.url()); if (tab) await tab.close();
  }
  // buttons
  const other = await page.evaluate(() => { const t = DP.state.team, p = DP.E.P.find((x) => x.gm && x.gm !== t && x.ytd && x.ct !== 'MNR'); DP.quickOpen(p.id); return { id: p.id, n: p.n }; });
  await page.click('.qv [data-cmp]'); await page.click('.qv [data-watch]'); await page.waitForTimeout(150);
  ok(await page.evaluate((o) => DP.cmp.indexOf(o.id) >= 0 && DP.watch.has(o.id) && document.querySelector('.qv [data-watch]').getAttribute('aria-pressed') === 'true', other), 'view: Compare and Watch');
  await page.click('.qv-b a:has-text("Trade for")'); await page.waitForTimeout(900);
  ok(await page.evaluate((o) => /^#\/trade\?p=/.test(location.hash) && document.querySelector('#main').innerText.indexOf(o.n) >= 0 && !document.querySelector('#modal-bg.open'), other), 'view: Trade for opens the trade page with that player');
  await page.goto(URL + 'radar?tab=watch'); await page.waitForTimeout(1500);
  ok(await page.evaluate((o) => { const t = document.querySelector('#wl-n'); return !!t && t.innerText.indexOf(o.n) >= 0 && !/no longer in the pool/.test(document.querySelector('#main').innerText); }, other), 'view: a watched NHL player is on the Watchlist');
  // settings: Enter to the full page, the panel off (the full card), straight to the page
  await page.goto(URL + 'players'); await page.waitForTimeout(700);
  await page.click(L(1)); await page.click('.qv-set summary'); await page.check('.qv [data-qset="enter"]'); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.focus(L(1)); await page.keyboard.press('Enter'); await page.waitForTimeout(700); s = await st();
  ok(!s.open && /^#\/player\//.test(s.hash), 'view: setting "Enter opens the full page"', s);
  await page.goBack(); await page.waitForTimeout(700); await page.click(L(1)); await page.click('.qv-set summary'); await page.selectOption('.qv [data-qset="mode"]', 'card'); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.click(L(1)); await page.waitForTimeout(300); s = await st(); ok(s.open && !s.qv && s.full, 'view: turned off, a name opens the full card as before', s);
  await page.keyboard.press('Escape'); await page.goto(URL + 'mypage'); await page.waitForTimeout(700); await page.click('.mp-cust summary'); await page.selectOption('.mp-cust [data-qset="mode"]', 'page');
  await page.goto(URL + 'players'); await page.waitForTimeout(700); await page.click(L(1)); await page.waitForTimeout(500); s = await st();
  ok(!s.open && /^#\/player\//.test(s.hash), 'view: set on My Page to open the full page', s);

  // phone: a sheet from the bottom, swipe down, Back; how long it takes at a quarter of this machine's speed
  page = await open(PHONE, null, { quick: 'panel' });
  await page.goto(URL + 'players'); await page.waitForSelector('#main a[data-pid]'); await page.waitForTimeout(2500);
  const cdp = await page.context().newCDPSession(page);
  const touch = async (y0, y1, steps, wait) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 180, y: y0 }] }); for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 180, y: y0 + (y1 - y0) * i / steps }] }); await page.waitForTimeout(wait); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(400); };
  const P = (i) => page.locator('#main a[data-pid]').nth(i);
  await P(2).tap(); await page.waitForTimeout(350); s = await st();
  ok(s.open && s.qv && s.bt === 0 && s.l === 0 && s.r === 0 && s.t > 60 && s.sw <= 0, 'view: on a phone a sheet at the bottom', s);
  await touch(s.t + 40, s.t + 80, 4, 60); ok((await st()).open, 'view: a short pull springs back');
  await touch(s.t + 40, s.t + 300, 8, 16); s = await st(); ok(!s.open && /^#\/players/.test(s.hash), 'view: a swipe down closes it', s);
  await P(3).tap(); await page.waitForTimeout(300); await page.goBack(); await page.waitForTimeout(300); s = await st(); ok(!s.open && /^#\/players/.test(s.hash), 'view: the Back button closes it', s);
  await page.evaluate(() => { window._t = []; addEventListener('click', (e) => { if (!e.target.closest('[data-pid]')) return; const t = e.timeStamp; requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = () => _t.push(Math.round(performance.now() - t)); c.port2.postMessage(0); }); }, true); });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  for (let i = 0; i < 9; i++) { await P(i + 2).tap(); await page.waitForTimeout(350); await page.evaluate(() => DP.ui.closeModal()); await page.waitForTimeout(300); }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const ms = (await page.evaluate(() => _t)).sort((a, b) => a - b), load = require('os').loadavg()[0] / require('os').cpus().length;
  // a busy machine slows the page more than the throttling does: the limit then grows with the load
  ok(ms.length === 9 && ms[4] < 100 * Math.max(1, load), 'view: from tap to picture, 4x slower: ' + ms[4] + ' ms in the middle of nine (' + ms.join(', ') + '; load ' + load.toFixed(1) + ' per core)');
};

(async () => {
  const browser = await chromium.launch(), errs = [];
  const open = async (o, team, more) => {
    const ctx = await browser.newContext(o);
    await ctx.addInitScript(([t, s]) => { try { if (!sessionStorage.getItem('qc')) { sessionStorage.setItem('qc', 1); if (t) localStorage.setItem('dp_team', JSON.stringify(t)); localStorage.setItem('dp_tourSeen', 'true'); Object.keys(s).forEach((k) => localStorage.setItem('dp_' + k, JSON.stringify(s[k]))); } } catch (e) {} }, [team, more || {}]);
    await ctx.route('https://**', (r) => r.abort());
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errs.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
    return page;
  };
  for (const k of Object.keys(PARTS)) {
    if (only.length && only.indexOf(k) < 0) continue;
    const t0 = Date.now();
    try { await PARTS[k](open); } catch (e) { ok(false, k + ': stopped', e.message); }
    for (const c of browser.contexts()) await c.close();
    console.log('     ' + k + ' took ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  }
  ok(!errs.length, 'no page errors', errs.slice(0, 5));
  await browser.close();
  console.log((n - fails) + '/' + n + ' quick checks passed');
  process.exit(fails ? 1 : 0);
})();
