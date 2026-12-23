// "What needs me today" (needs.js), the player quick view (quick.js) and Jump anywhere (jump.js), in a browser:
//   PW_PATH=... node tools/test/quick_check.js            all three parts (about a minute)
//   PW_PATH=... node tools/test/quick_check.js needs      one part alone (needs, view or jump)
// needs: the card's lines against the pages they link to, for every team; made-up rosters for the lines no team has today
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
