// "What needs me today" (needs.js), the player quick view (quick.js) and Jump anywhere (jump.js), in a browser:
//   PW_PATH=... node tools/test/quick_check.js            all seven parts (about a minute)
//   PW_PATH=... node tools/test/quick_check.js needs      one part alone (needs, view, pros, jump, rules, notes or once)
// rules: the league's rules by subject: findable, at their card, the numbers those of config/league.json
// needs: the card's lines against the pages they link to, for every team; made-up rosters for the lines no team has today
// notes: what the commissioner writes in the settings (league-notes.js), made up here: the notice, shown and hidden; odd values show
//        nothing. SHOTS=<folder>/ keeps a phone picture of each
// once:  what stood on a page or on two pages twice, lines of a phone that didn't say what they mean, two tabs with two teams
// jump:  what the search finds for things people type, the keys, recents, actions, on a desk and a phone
// oneway: the same thing said the same way on the pages that say it (a veteran's reading, 2026-12-24)
// eyes:  what three people with a phone tripped over (2026-12-24): a word or a number that needs the one beside it
// view:  the panel's numbers against the player page for 40 random players, how fast it opens on a slow phone, how it closes
// pros:  the same panel for prospects (Radar, Draft Center, World Juniors, Mock Draft) against their full reports
const path = require('path');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const { keepsStorage } = require('./page_kit');
const ROOT = process.env.DP_ROOT || path.join(__dirname, '..', '..'); // DP_ROOT: test a built site (e.g. _site/staging)
const URL = 'file://' + path.join(ROOT, 'index.html') + '#/';
const only = process.argv.slice(2);
let fails = 0, n = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + (typeof more === 'string' ? more : JSON.stringify(more)).slice(0, 600)); } else console.log('ok  ', m); };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, DESK = { viewport: { width: 1360, height: 900 } };

const PARTS = {};
// the league's rules by subject (Rules & Methods): every one findable, with its card, and its numbers the league file's
PARTS.rules = async (open) => {
  const C = JSON.parse(require('fs').readFileSync(path.join(ROOT, 'config/league.json'), 'utf8')), sheet = (y) => { const k = Object.keys(C.auctionBands).filter((x) => /^\d+$/.test(x) && +x <= y).sort().pop(); return C.auctionBands[k].bands; };
  for (const [name, D] of [['desk', DESK], ['phone', PHONE]]) {
    const p = await open(D, 'ROO'); await p.goto(URL + 'rules?view=methods'); await p.waitForSelector('#rl-week', { state: 'attached' });
    const r = await p.evaluate(() => { const c = [...document.querySelectorAll('.rl .card')].map((x) => x.id), b = [...document.querySelectorAll('[data-rl]')].map((x) => 'rl-' + x.dataset.rl), l = DP.RULES.map((x) => 'rl-' + x[0]); return { same: String(c) === String(l) && String(b) === String(l), lost: DP.RULES.filter((x) => !DP.jumpFind(x[1]).some((y) => y.key === 'rule:' + x[0])).map((x) => x[1]), first: ['cap', 'draft', 'playoffs', 'rules', 'auction', 'week'].filter((q) => DP.jumpFind(q)[0].kind !== 'page'), wide: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
    ok(r.same && !r.lost.length, 'rules ' + name + ': each has its card, its button and is found by its name', r); ok(!r.first.length && r.wide <= 0, 'rules ' + name + ': a page still comes before a rule, and nothing sticks out', r);
    await p.evaluate(() => DP.jumpFind('hometown discount').find((x) => x.kind === 'rule').run()); await p.waitForTimeout(500);
    ok(await p.evaluate(() => { const c = document.querySelector('#rl-htd').getBoundingClientRect(); return c.height > 0 && c.top > 0 && c.top < 160; }), 'rules ' + name + ': found from another view, it opens at its card');
    await p.click('[data-rl="rfa"]'); await p.waitForTimeout(400); ok(await p.evaluate(() => { const t = document.querySelector('#rl-rfa').getBoundingClientRect().top; return (t > 0 && t < 160 || window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) && document.activeElement.closest('#rl-rfa'); }), 'rules ' + name + ': a button goes to its card, the keyboard too');
    if (name === 'desk') {
      const t = (id) => p.evaluate((id) => [...document.querySelectorAll('#rl-' + id + ' table')].map((T) => [...T.querySelectorAll('tbody tr')].map((x) => [...x.children].map((y) => y.textContent.trim()))), id), num = (x) => (x.match(/[\d.]+/g) || []).map(Number), y = await p.evaluate(() => DP.E.Y0 + 1);
      const A = (await t('auction'))[0], S = sheet(y); ok(A.length === S.length && A.every((x, i) => num(x[0])[0] === S[i][0] && (i === S.length - 1 || num(x[0])[1] === S[i][1]) && num(x[1])[0] === S[i][2]), 'rules: the auction\'s years are the league file\'s', A);
      const X = (await t('elc'))[0], O = C.elcExpiry.options; ok(num(X[0][1])[0] === C.elcExpiry.extension1yr && Object.keys(O).every((k, i) => num(X[i + 1][0])[0] === +k && num(X[i + 1][1])[0] === O[k]), 'rules: the prices after an ELC too', X);
      const F = (await t('rfa'))[0], lo = O[Object.keys(O)[0]], hi = O[Object.keys(O).pop()], P = C.rfa.premium; ok(F.every((x) => { const n = num(x[0])[0]; return Math.abs(num(x[2])[0] - Math.max(lo, O[n]) * P[n - 1]) < 0.006 && Math.abs(num(x[3])[0] - Math.max(hi, O[n]) * P[n - 1]) < 0.006; }), 'rules: and after an RFA deal, from the higher starting price', F);
      for (const [b, w] of [[S[2][0], S[2][2]], [S[1][1] + 0.05, S[1][2]], [S[S.length - 1][0] + 3, S[S.length - 1][2]]]) { await p.fill('#rl-bid', String(b)); ok((await p.textContent('#rl-out')).startsWith(w + ' year'), 'rules: a bid of ' + b + ' is ' + w + ' years', await p.textContent('#rl-out')); }
      await p.fill('#rl-bid', '0.2'); ok(/smallest bid/.test(await p.textContent('#rl-out')), 'rules: under the smallest bid it says so');
    }
  }
};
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
        if (x.sec) {   // (a card of another view of the Team Hub: the one the line opens)
          const v = /[?&]view=(\w+)/.exec(x.href), own = hub.querySelector('#' + x.sec); if (own || !v) return tx(own);
          if (!pages['v' + v[1]]) { DP.pages.team.render(pages['v' + v[1]] = box(), { q: { view: v[1] }, arg: t, route: 'team' }); DP.U.store.set('teamView', 'week'); }   // (it remembers the view opened last)
          return tx(pages['v' + v[1]].querySelector('#' + x.sec));
        }
        const m = /^#\/([a-z]+)/.exec(x.href)[1], q = {}; (x.href.split('?')[1] || '').split('&').forEach((s) => { const k = s.split('='); if (k[0]) q[k[0]] = decodeURIComponent(k[1]); });
        const key = m + JSON.stringify(q); if (!pages[key]) { pages[key] = box(); document.body.appendChild(pages[key]); DP.pages[m].render(pages[key], { route: m, q, arg: null }); }
        return tx(pages[key]);
      };
      // a call-up who can't be sent back down is said to be one where the change is named
      { const wi = E.lockWeek(), c = wi === null ? null : DP.lineupChk(t, wi), good = c ? c.start.map((x) => x.p).filter((p) => p.fs === 'M' && p.ct === 'MNR' && (E.graduation(p).status === 'graduated' || (E.graduation(p).week !== null && E.graduation(p).week <= wi))) : [], txt = N.items.map((x) => x.html).join(' ');
        if (good.length && !/can't go back to the minors(;|\))/.test(txt)) out.bad.push('swap: ' + good.map((p) => p.n).join() + ' up for good, not said'); }
      N.items.forEach((x) => {
        out.kinds.push(x.k); const d = box(); d.innerHTML = x.html; const T = target(x);
        if (!T) { out.bad.push(x.k + ': nothing at ' + x.href + ' ' + x.sec); return; }
        const names = [...d.querySelectorAll('b')].map((b) => b.textContent).filter((s) => E.P.some((p) => p.n === s));
        names.forEach((s) => { if (T.indexOf(s) < 0) out.bad.push(x.k + ': ' + s + ' is not on ' + (x.sec || x.href)); });
        const money = x.sec === 'tj-ir' ? (tx(d).match(/\(\$[\d.]+M left\)|needs \$[\d.]+M more|leaves \$[\d.]+M of cap space/g) || []).map((s) => /\$[\d.]+M/.exec(s)[0]) : [];
        money.forEach((s) => { if (T.indexOf(s) < 0) out.bad.push(x.k + ': ' + s + ' is not on the IR card'); });
        const gm = /(\d+%) chance your .* goalies play fewer/.exec(tx(d)); if (gm && tx(hub.querySelector('#tj-lineup')).indexOf(gm[1] + ' chance of fewer') < 0) out.bad.push('gmin: the lineup check has another chance');
      });
      // and the other way round: what those cards flag is on the list
      const L = tx(hub.querySelector('#tj-lineup')), has = (k) => N.items.some((x) => x.k === k), all = tx(ct);
      if (/No change to this lineup|swaps below would be a wash/.test(L) && (has('swap') || has('waste') || has('empty'))) out.bad.push('the lineup check says optimal');
      if (!/No change to this lineup|swaps below would be a wash/.test(L) && /As set in Fantrax/.test(L) && !(has('swap') || has('waste') || has('empty'))) out.bad.push('the lineup check has changes, the card none');
      if (/Goalie minimum: your set lineup/.test(L) !== /goalies play fewer/.test(all)) out.bad.push('goalie minimum on one only');
      const starts = N.items.filter((x) => /start <b>/.test(x.html)); if (starts.length > 1) out.bad.push('the lineup changes are on ' + starts.length + ' lines');
      // ... with everybody who comes in and everybody who goes out, and the gain the lineup check has, to the same decimal
      const ck = N.chk, d0 = box(); d0.innerHTML = starts.length ? starts[0].html : ''; const line = tx(d0);
      if (ck && starts.length) {
        if (ck.start.length <= 4 && ck.sit.length <= 4) ck.start.concat(ck.sit).forEach((x) => { if (line.indexOf(x.p.n) < 0) out.bad.push('the lineup line leaves out ' + x.p.n); });
        const g1 = /\(\+([\d.]+) expected categories/.exec(line), g2 = /Left on the table ?([\d.]+?)expected/.exec(L); if (!g1 || !g2 || g1[1] !== g2[1]) out.bad.push('the gain is ' + (g1 && g1[1]) + ' on the card, ' + (g2 && g2[1]) + ' in the lineup check');
        const s1 = /As set in Fantrax ?(\d+\.\d\d)/.exec(L), s2 = /Optimal ?(\d+\.\d\d)/.exec(L); if (!s1 || !s2 || !g2 || (s2[1] - s1[1]).toFixed(2) !== (+g2[1]).toFixed(2)) out.bad.push('the lineup check: ' + (s2 && s2[1]) + ' less ' + (s1 && s1[1]) + ' isn\'t the ' + (g2 && g2[1]) + ' it says');
      }
      // starters who may play hurt: named, as something to know and not to do, and never one who is counted out
      const sits = ck && ck.start.length && ck.eOpt - ck.eSet >= E.WASH ? ck.sit.map((x) => x.p) : [], may = ck ? E.rosters[t].filter((p) => p.fs === 'A' && p.r && p.inj && !E.injuredOut(p, N.wi) && E.games(p, N.wi).N && !sits.includes(p)) : [], dtd = N.notes.filter((x) => x.k === 'dtd')[0];
      if (!!may.length !== !!dtd || has('dtd')) out.bad.push('day-to-day starters: ' + may.length + ', ' + (dtd ? 'a line' : 'no line'));
      if (dtd && sits.some((p) => dtd.html.indexOf(DP.U.esc(p.n)) >= 0)) out.bad.push('told to sit a player and to check on him');
      if (dtd && may.length) { out.kinds.push('dtd'); if (may.length <= 5) may.forEach((p) => { if (dtd.html.indexOf(DP.U.esc(p.n)) < 0) out.bad.push('day-to-day starter not named: ' + p.n); }); }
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

  // the number on the phone's My team tab: the card's red and orange lines, also when no page has drawn the card
  // "most urgent first": no gray line above a red or orange one, on any team's list
  const upside = await page.evaluate(() => DP.E.teams.filter((t) => DP.needs(t).items.some((x, i, a) => i && x.lvl && !a[i - 1].lvl))); ok(!upside.length, 'the lines that can\'t wait come first' + (upside.length ? ': ' + upside.join() : ''));
  const worst = await page.evaluate(() => { const was = DP.state.team, L = DP.E.teams.map((t) => { DP.state.team = t; return [t, DP.needs(t).items.filter((x) => x.lvl).length]; }); DP.state.team = was; return L; });
  const most = worst.slice().sort((x, y) => y[1] - x[1])[0], none = worst.filter((x) => !x[1])[0], tab = () => ph.evaluate(() => { const b = document.querySelector('#tabbar a[href="#/team"] .tab-n'); return b ? b.innerText.replace(/\s+/g, ' ').trim() : ''; });
  let ph = await open(PHONE, most[0]);
  if (most[1]) { await ph.goto(URL + 'rules'); const t = await ph.waitForFunction(() => document.querySelector('#tabbar .tab-n'), null, { timeout: 15000 }).then(tab, () => ''); ok(t === most[1] + ' ' + most[1] + ' thing' + (most[1] === 1 ? '' : 's') + ' to look at:', 'needs: ' + most[0] + ' has ' + most[1] + ' on the My team tab, from any page', t); }
  if (none) { await ph.evaluate((t) => { DP.setTeam ? DP.setTeam(t) : (DP.state.team = t); DP.go('home'); }, none[0]); await ph.waitForTimeout(1200); await ph.waitForFunction(() => document.querySelector('#main .needs')); ok(!(await tab()), 'needs: ' + none[0] + ' has nothing urgent and no number', await tab()); }

  // the same number on the app's icon, only when it is opened from the home screen
  const badge = (installed) => ph.evaluate(([t, home]) => { const got = [], mm = window.matchMedia; navigator.setAppBadge = (n) => { got.push(n); return Promise.resolve(); }; navigator.clearAppBadge = () => { got.push(0); return Promise.resolve(); }; window.matchMedia = (q) => (/standalone/.test(q) ? { matches: home } : mm.call(window, q)); const was = DP.state.team; DP.state.team = t; DP.needs(t); DP.state.team = was; window.matchMedia = mm; return got; }, [most[0], installed]);
  const inApp = await badge(true), inTab = await badge(false); ok(inApp.length === 1 && inApp[0] === most[1] && !inTab.length, 'needs: ' + most[1] + ' on the app\'s icon when it is on the home screen, nothing in a browser tab', [inApp, inTab]);

  // "10 players become free agents after this season and the trade deadline is in 36 days: who to sell": a team out of the race, in its last six weeks, with somebody left
  // to sell. Not for a team in the race, not sooner, not later, not when all of them are marked Untouchable; in the last two weeks one line, not two
  const SL = await page.evaluate(() => {
    const E = DP.E, C = E.contention(), DAY = 864e5, was = [DP.state.team, E.RULES.tradeDeadline], t = E.teams.find((x) => C[x].tier === 'out' && E.rosters[x].filter((p) => p.r && DP.pendingUFA(p) && p.yVal[0] > 0.5).length > 1), race = E.teams.filter((x) => C[x].tier !== 'out'); if (!t || E.nextOnly() || DP.early(0)) return null;
    DP.state.team = t; const L = E.rosters[t].filter((p) => p.r && DP.pendingUFA(p)), off = DP.notes.off, O = {}, at = (d, team) => { DP.state.team = team || t; E.RULES.tradeDeadline = new Date(+E.now() + d * DAY).toISOString(); const N = DP.needs(team || t), r = N.items.filter((x) => /trade deadline|who to sell/i.test(x.html)).map((x) => [x.k, x.lvl, x.html.replace(/<[^>]+>/g, ''), x.sec, x.href]); DP.state.team = t; return r; };
    O.n = L.length; O.d36 = at(36); O.d42 = at(42); O.d43 = at(43); O.d15 = at(15); O.d14 = at(14); O.d1 = at(1); O.past = at(-1); O.race = race.map((x) => at(36, x)).filter((r) => r.length); O.race14 = race.map((x) => at(10, x)).filter((r) => r.length !== 1 || /free agent/.test(r[0][2]));
    DP.notes.off = (p) => p === L[0]; O.less = at(36); DP.notes.off = (p) => L.includes(p); O.none = at(36); O.none14 = at(10); DP.notes.off = off;
    const v = E._bsim; E._bsim = null; O.noOdds = at(36); E._bsim = v; E.RULES.tradeDeadline = null; O.noDate = DP.needs(t).items.filter((x) => /deadline|to sell/.test(x.html)).length; DP.state.team = was[0]; E.RULES.tradeDeadline = was[1]; O.t = t; return O;
  });
  if (SL) {
    ok(SL.d36.length === 1 && SL.d36[0].slice(0, 4).join('|') === ['sell', '', SL.n + ' players become free agents after this season, and the trade deadline is in 36 days. See who to sell: the ones worth more to another team.', 'tj-strat'].join('|') && /view=strat/.test(SL.d36[0][4]), 'needs: out of the race, with contracts that end: who to sell, as something you could do', SL.d36);
    ok(SL.d42.length === 1 && !SL.d43.length && SL.d15.length === 1 && !SL.d15[0][1] && !SL.past.length && !SL.noDate && !SL.noOdds.length, '... only in the last six weeks before the deadline, and once the odds are there', SL);
    ok([SL.d14, SL.d1].every((r) => r.length === 1 && r[0][0] === 'deadline' && r[0][1] === 'warn' && r[0][2].includes(SL.n + ' players become free agents after this season, see who to sell.')), '... in the last two weeks one line, the deadline\'s own', [SL.d14, SL.d1]);
    ok(!SL.race.length && !SL.race14.length, '... never for a team in the race', [SL.race, SL.race14]);
    ok(SL.less[0][2].startsWith(SL.n - 1 + ' player') && !SL.none.length && SL.none14.length === 1 && !/free agent/.test(SL.none14[0][2]), '... without those marked Untouchable, and gone when nobody is left', [SL.less, SL.none, SL.none14]);
    // tapped on the Team Hub's own list it opens the Strategy view at the sell list
    await page.evaluate((t) => { const E = DP.E; window.__dl = [DP.state.team, E.RULES.tradeDeadline]; E.RULES.tradeDeadline = new Date(+E.now() + 36 * 864e5).toISOString(); DP.setTeam(t); DP.go('team?view=week'); }, SL.t); await page.waitForSelector('#main [data-need=sell]', { timeout: 20000 }).catch(() => {});
    await page.click('#main [data-need=sell]'); const got = await page.waitForFunction(() => { const c = document.querySelector('#tj-strat'), r = c && c.getBoundingClientRect(); return !!r && r.height > 0 && r.top < innerHeight && r.bottom > 0 && /Contracts that end this season/.test(c.textContent); }, null, { timeout: 20000 }).then(() => true, () => false); ok(got, '... and it opens the sell list');
    await page.evaluate(() => { DP.E.RULES.tradeDeadline = window.__dl[1]; if (window.__dl[0]) DP.setTeam(window.__dl[0]); });
  }

  // lines no team may have today: made-up rosters and clocks (put back afterwards)
  const S = await page.evaluate(() => {
    const E = DP.E, out = {}, t = E.teams[0], save = DP.nowOverride, txt = () => { E.version++; const d = document.createElement('div'); d.innerHTML = DP.needsCard(t); return d.textContent.replace(/\s+/g, ' '); };
    DP.state.team = t; if (E.lockWeek() === null) return null;
    const ros = E.rosters[t], fs = ros.map((p) => [p, p.fs]), back = () => fs.forEach((x) => { x[0].fs = x[1]; });
    ros.filter((p) => p.fs === 'A' && !p.G).slice(0, 2).forEach((p) => { p.fs = 'M'; }); out.empty = txt(); back();
    ros.forEach((p) => { if (p.fs === 'A') p.fs = 'R'; }); out.none = txt(); back();
    ros.filter((p) => p.fs === 'M').slice(0, 6).forEach((p) => { p.fs = 'R'; }); out.over = txt(); back();
    const b = ros.find((p) => p.fs === 'A' && typeof p.cy[0] === 'number'); b.cy[0] += 150; out.cap = txt(); b.cy[0] -= 150;
    // listed day-to-day but out week to week, with a slot open: worth a try, and not one of the lines that can't wait
    const hurt = ros.map((p) => [p, p.inj]); ros.forEach((p) => { if (p.fs === 'IR') p.fs = 'M'; else if (p.fs !== 'M') p.inj = null; }); b.inj = ['DTD', 'knee', 'Week-to-week', '2026-12-24', 0]; E.version++; out.may = [b.n, DP.needs(t).items.filter((x) => x.k === 'irmay').map((x) => x.lvl + '|' + x.sec + '|' + DP.U.m(b.sal26) + '|' + x.html.replace(/<[^>]*>/g, '')).join()]; hurt.forEach((x) => { x[0].inj = x[1]; }); back();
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
    { const [who, l] = S.may, sal = l.split('|')[2]; ok(l === `|tj-ir|${sal}|${who} (DTD, week-to-week) is on your active roster. If Fantrax lets him into an IR slot, that frees 1 roster spot and ${sal} of cap.`, 'needs: day-to-day but out for weeks', S.may); }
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
    await page.locator('.needs a[data-needsec="' + sec + '"]').last().click({ position: { x: 14, y: 14 } }); await page.waitForTimeout(2500);
    const at = await page.evaluate((s) => { const c = document.getElementById(s), r = c && c.getBoundingClientRect(); return { hash: location.hash, top: r && Math.round(r.top), h: r && Math.round(r.height), focus: !!c && c.contains(document.activeElement) }; }, sec);
    ok(/^#\/team\//.test(at.hash) && at.h > 0 && at.top > 30 && at.top < 500 && at.focus, 'needs: one tap opens the Team Hub on that card', at);
    await page.goBack(); await page.waitForTimeout(500);
    ok(await page.evaluate(() => /^#\/(home)?$|^$/.test(location.hash) && !!document.querySelector('.needs')), 'needs: Back returns to the home page');
  }
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'needs: no sideways scroll on a phone');
  // a name in a line opens his card, on a phone and by the keyboard; beside the name the line goes where it always went
  const said = await page.evaluate(() => { const L = [...document.querySelectorAll('.needs li')], E = DP.E, bare = []; L.forEach((li) => { li.querySelectorAll('b').forEach((b) => { if (E.P.some((p) => p.n === b.textContent) && !b.querySelector('.plink')) bare.push(b.textContent); }); });
    return { bare, nested: document.querySelectorAll('.needs a a').length, nd: document.querySelectorAll('.needs li.nd').length, noName: [...document.querySelectorAll('.needs .nd-go')].filter((a) => !/^Go to \S/.test(a.getAttribute('aria-label') || '')).length }; });
  ok(said.nd && !said.bare.length && !said.nested && !said.noName, 'needs: every player named in a line is a link to his card, beside the line\'s own', said);
  for (const how of ['tap', 'key']) { const n = page.locator('.needs li.nd .plink').first(), who = (await n.innerText()).trim(); if (how === 'tap') await n.click(); else { await n.focus(); await page.keyboard.press('Enter'); }
    const card = await page.waitForFunction((w) => { const m = document.querySelector('.modal-bg.open'); return m && m.innerText.replace(/\s+/g, ' ').indexOf(w) >= 0; }, who, { timeout: 8000 }).then(() => true, () => false); ok(card && await page.evaluate(() => /^#\/(home)?$|^$|player/.test(location.hash)), 'needs: ' + how + ' on ' + who + ' opens the player card'); await page.keyboard.press('Escape'); await page.waitForTimeout(500); }
  const want = await page.evaluate(() => document.querySelector('.needs li.nd .nd-go').getAttribute('href')); await page.locator('.needs li.nd').first().click({ position: { x: 14, y: 14 } }); await page.waitForTimeout(1200);
  ok(await page.evaluate((h) => location.hash.split('?')[0] === h.split('?')[0], want), 'needs: the rest of the line still opens its page', want);
};

PARTS.view = async (open) => {
  let page = await open(DESK, 'ROO');
  await page.goto(URL + 'players'); await page.waitForSelector('#main a[data-pid]'); await page.waitForTimeout(800);
  // 40 random players (half of them owned, a few on the injury report, a few prospects): panel against player page. The classic look, whose
  // parts are the page's own; what the others make of them is cards_check's
  await page.evaluate(() => DP.U.store.set('cardLook', 'classic'));
  await page.evaluate(() => new Promise((r) => (DP.withCareer ? DP.withCareer(r) : r())));
  const cmp = await page.evaluate(() => {
    const E = DP.E, U = DP.U, tx = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : ''), bad = [], pick = (L, n) => { const a = L.slice(), o = []; while (o.length < n && a.length) o.push(a.splice(Math.floor(Math.random() * a.length), 1)[0]); return o; };
    const Q = [...new Set([].concat(pick(E.P.filter((p) => p.gm && p.ytd), 16), pick(E.P.filter((p) => !p.gm), 9), pick(E.P.filter((p) => p.inj), 6), pick(E.P.filter((p) => p.ct === 'MNR'), 9), pick(E.P.filter((p) => p.G && p.ytd), 3)))];
    const order = E.P.slice().sort((a, b) => b.DV - a.DV);
    Q.forEach((p) => {
      const v = document.createElement('div'), f = document.createElement('div'); v.innerHTML = DP.quickHtml(p); f.innerHTML = DP.playerHtml(p, true);
      const eq = (w, a, b) => { if (a !== b) bad.push(p.n + ' ' + w + ': "' + a + '" / page "' + b + '"'); };
      const head = tx(f.querySelector('.phead')), T = {}; f.querySelectorAll('.stats .stat').forEach((s) => { T[tx(s.querySelector('.l'))] = [tx(s.querySelector('.v')), tx(s.querySelector('.d'))]; });
      const sub = tx(v.querySelector('.phead .muted')); sub.split(' · ').forEach((x) => { if (head.indexOf(x) < 0 && x !== 'No NHL team') bad.push(p.n + ' header: ' + x); });
      if (p.gm && (head.indexOf(U.teamName(p.gm)) < 0 || head.indexOf(tx(v.querySelector('.qv-c b:not(.tn)')) || '$') < 0)) bad.push(p.n + ': owner or salary');
      v.querySelectorAll('.stats .stat').forEach((t) => { const l = tx(t.querySelector('.l')), val = tx(t.querySelector('.v')), d = tx(t.querySelector('.d')), P = T[l === 'Career NHL games' ? 'Career NHL GP' : l]; if (!P) { bad.push(p.n + ': no tile ' + l); return; } eq(l, val, P[0]); if (/overall|among/.test(d) && P[1].indexOf(d) < 0) bad.push(p.n + ' ' + l + ': "' + d + '" / page "' + P[1] + '"'); });
      const S = {}; if (p.ytd) f.querySelectorAll('table.pstat tbody tr').forEach((r) => { S[tx(r.cells[0])] = tx(r.cells[2]); });
      const cells = [...v.querySelectorAll('.qv-s > div')].map((c) => [tx(c.querySelector('dt')), tx(c.querySelector('dd'))]);
      if (p.ytd) { cells.forEach((c) => eq(c[0], c[1], S[c[0]])); if (cells.length < (p.G ? 5 : 11)) bad.push(p.n + ': short season line'); }
      else if (cells.length) { const row = [...f.querySelectorAll('.p-career table tr')].map((r) => [...r.cells].map(tx)).find((r) => r[0] === DP.sy(0) && cells[0][1] === r[3]); if (!row) bad.push(p.n + ': club line not on the page'); }
      const by = (root, re) => tx([...root.querySelectorAll('p, .pc-next')].find((x) => re.test(tx(x))));
      eq('last 14 days', by(v, /^Last 14 days/), by(f, /^Last 14 days/)); eq('next 7 days', tx(v.querySelector('.pc-next')), tx(f.querySelector('.pc-next'))); eq('injury', tx(v.querySelector('.pinj')), tx(f.querySelector('.pinj')));
      const th = /through (\d{4}-\d\d)/.exec(tx(v.querySelector('.qv-c'))), rows = [...f.querySelectorAll('table.pout tr')], st = rows.find((r) => /^Status/.test(tx(r))), cap = rows.find((r) => /^Cap hit/.test(tx(r)));
      if (th) { let last = -1; [...st.cells].forEach((c, i) => { if (i && (!tx(c) || tx(c) === 'signed' || tx(c) === p.ct || p.ct.indexOf(tx(c)) === 0) && /\$/.test(tx(cap.cells[i]))) last = i - 1; }); eq('contract end', th[1], DP.sy(last)); }
      const r = DP.dvRank(p); if (r && order[r.all - 1].DV !== p.DV) bad.push(p.n + ': rank ' + r.all);
      if (/NaN|undefined|null/.test(tx(v))) bad.push(p.n + ': junk text');
    });
    const pool = E.prospectPool(), keys = E.P.filter((p) => { const x = pool.by[p.id]; return (x && x.inPool ? x.key : null) !== DP.radarKey(p); });
    DP.U.store.del('cardLook'); return { n: Q.length, bad, keys: keys.length };   // (the rest on the look everybody starts with)
  }).catch((e) => ({ n: 0, bad: [e.message] }));
  ok(cmp.n >= 38 && !cmp.bad.length, 'view: ' + cmp.n + ' random players, every number the same as on the player page', cmp.bad.slice(0, 8));
  ok(cmp.keys === 0, 'view: watchlist keys match the Prospect Radar\'s', cmp.keys);

  const st = () => page.evaluate(() => { const b = document.getElementById('modal-bg'), m = b.querySelector('.modal'), r = m.getBoundingClientRect(); return { open: b.classList.contains('open'), qv: b.classList.contains('qv'), name: b.querySelector('h2') ? b.querySelector('h2').textContent : '', l: Math.round(r.left), t: Math.round(r.top), r: Math.round(document.documentElement.clientWidth - r.right), bt: Math.round(innerHeight - r.bottom), full: !!b.querySelector('table.pstat'), hash: location.hash, y: Math.round(scrollY), sw: document.documentElement.scrollWidth - document.documentElement.clientWidth, inside: b.contains(document.activeElement), foc: document.activeElement.dataset ? document.activeElement.dataset.pid || '' : '' }; });
  const links = await page.evaluate(() => [...document.querySelectorAll('#main table a[data-pid]')].slice(0, 12).map((a) => [a.dataset.pid, a.textContent]));
  const L = (i) => '#main table a[data-pid="' + links[i][0] + '"]';
  await page.evaluate(() => window.scrollTo(0, 200)); await page.click(L(5)); await page.waitForTimeout(150);
  let s = await st(); for (let i = 0; i < 20 && s.r !== 0; i++) { await page.waitForTimeout(100); s = await st(); }   // (it slides in: slower on a busy machine)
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
    // (on GitHub's slow machine the new tab once took more than the five seconds it had; what is open is said when it still isn't there)
    // (and now and then Chromium there opens none at all, though the page let the click through: asked again then, but never when the page took the click itself)
    const T0 = Date.now(), had = page.context().pages().length; let tab = null, let0 = true;
    for (let i = 0; i < 3 && !tab && let0; i++) { await page.evaluate(() => { window.__let = null; const f = (e) => { window.__let = !e.defaultPrevented; }; ['click', 'auxclick'].forEach((k) => window.addEventListener(k, f, { once: true })); }); [tab] = await Promise.all([page.context().waitForEvent('page', { timeout: 9000 }).catch(() => null), page.click(L(4), o)]); let0 = await page.evaluate(() => window.__let !== false); }
    ok(tab && /#\/player\//.test(tab.url()) && !(await st()).open, 'view: ' + w + ' opens the full page in a new tab', tab ? tab.url() : { let0, waited: Date.now() - T0, had, now: page.context().pages().map((x) => x.url().slice(-40)), under: await page.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e && e.outerHTML.slice(0, 200); }, L(4)) }); if (tab) await tab.close();
  }
  // buttons
  const other = await page.evaluate(() => { const t = DP.state.team, p = DP.E.P.find((x) => x.gm && x.gm !== t && x.ytd && x.ct !== 'MNR'); DP.quickOpen(p.id); return { id: p.id, n: p.n }; });
  await page.click('.qv [data-cmp]'); await page.click('.qv [data-watch]'); await page.waitForTimeout(150);
  ok(await page.evaluate((o) => DP.cmp.indexOf(o.id) >= 0 && DP.watch.has(o.id) && document.querySelector('.qv [data-watch]').getAttribute('aria-pressed') === 'true', other), 'view: Compare and Watch');
  await page.click('.qv-b a:has-text("Trade")'); await page.waitForFunction((o) => /^#\/trade\?/.test(location.hash) && location.hash.indexOf(encodeURIComponent(o.id)) > 0 && document.querySelector('#main').innerText.indexOf(o.n) >= 0 && !document.querySelector('#modal-bg.open'), other, { timeout: 15000 }).catch(() => 0);
  ok(await page.evaluate((o) => /^#\/trade\?/.test(location.hash) && location.hash.indexOf(encodeURIComponent(o.id)) > 0 && document.querySelector('#main').innerText.indexOf(o.n) >= 0 && !document.querySelector('#modal-bg.open'), other), 'view: Trade for opens the trade page with that player', await page.evaluate(() => [location.hash, !!document.querySelector('#modal-bg.open'), document.querySelector('#main').innerText.slice(0, 160)]));
  await page.goto(URL + 'radar?tab=watch'); await page.waitForTimeout(1500);
  ok(await page.evaluate((o) => { const t = document.querySelector('#wl-n'); return !!t && t.innerText.indexOf(o.n) >= 0 && !/no longer in the pool/.test(document.querySelector('#main').innerText); }, other), 'view: a watched NHL player is on the Watchlist');
  // settings: Enter to the full page, the panel off (the full card), straight to the page
  await page.goto(URL + 'players'); await page.waitForTimeout(700);
  await page.click(L(1)); await page.click('.qv-set summary'); await page.check('.qv [data-qset="enter"]'); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.focus(L(1)); await page.keyboard.press('Enter'); await page.waitForTimeout(700); s = await st();
  ok(!s.open && /^#\/player\//.test(s.hash), 'view: setting "Enter opens the full page"', s);
  await page.goBack(); await page.waitForTimeout(700); await page.click(L(1)); await page.click('.qv-set summary'); await page.selectOption('.qv [data-qset="mode"]', 'card'); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.click(L(1)); await page.waitForTimeout(300); s = await st(); ok(s.open && !s.qv && s.full, 'view: turned off, a name opens the full card as before', s);
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  // a page opened right after a panel closes: closing steps the browser's history back, which must not undo that page
  const race = []; for (const ms of [0, 0, 1, 10, 40, 150]) race.push(await page.evaluate(async (ms) => {
    const w = (n) => new Promise((r) => setTimeout(r, n)), h1 = () => document.querySelector('#main h1').textContent.trim();
    if (location.hash !== '#/players') { location.hash = '#/players'; await w(900); }
    DP.ui.modal('<h2>x</h2><p>y</p>'); await w(250); DP.ui.closeModal(); if (ms) await w(ms); location.hash = '#/rules'; await w(1000);
    const a = [location.hash, /Rules/.test(h1())]; history.back(); await w(900); return ms + ': ' + a.concat(location.hash, /Players/.test(h1())).join(' '); }, ms));
  ok(race.every((x) => / #\/rules true #\/players true$/.test(x)), 'view: a page opened right after closing it stays open, and Back returns', race);
  // the same in an order of events only Safari has: the step back has landed, "a page opened" is said first, the step after it
  const saf = await page.evaluate(async () => { const w = (n) => new Promise((r) => setTimeout(r, n)); if (location.hash !== '#/players') { location.hash = '#/players'; await w(900); }
    DP.ui.modal('<h2>x</h2>'); await w(250); DP.ui.closeModal(true); DP.ui.selfBack = Date.now();
    window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL: location.href, newURL: location.href.split('#')[0] + '#/rules' })); await w(900);
    const a = [location.hash, /Rules/.test(document.querySelector('#main h1').textContent), DP.ui.selfBack]; history.back(); await w(900); return a.concat(location.hash).join(' '); });
  ok(saf === '#/rules true 0 #/players', 'view: ... also when the browser says it in the other order', saf);
  // a busy phone: the step back of the first box takes 1.6 seconds, and a second box is opened and closed meanwhile
  const slow = await page.evaluate(async () => { const w = (n) => new Promise((r) => setTimeout(r, n)), H = History.prototype, back = H.back; if (location.hash !== '#/players') { location.hash = '#/players'; await w(900); }
    H.back = function () { setTimeout(() => back.call(history), 1600); };
    DP.ui.modal('<h2>x</h2>'); await w(250); DP.ui.closeModal(); await w(1200); DP.ui.modal('<h2>y</h2>'); await w(100); DP.ui.closeModal(); await w(2600); H.back = back; return location.hash + ' ' + !!(history.state || {}).dpModal; });
  ok(slow === '#/players false', 'view: two boxes closed on a slow phone step back once', slow);
  // the page loaded again while a box was open: what is chosen then stays chosen when the next box closes
  await page.evaluate(() => DP.ui.modal('<h2>x</h2>')); await page.waitForTimeout(250); await page.reload(); await page.waitForSelector('#main a[data-pid]'); await page.waitForTimeout(500);
  const kept = await page.evaluate(async () => { const w = (n) => new Promise((r) => setTimeout(r, n)); DP.U.setQuery({ q: 'mak' }); DP.ui.modal('<h2>y</h2>'); await w(250); DP.ui.closeModal(); await w(900); return location.hash + ' ' + !!(history.state || {}).dpModal; });
  ok(kept === '#/players?q=mak false', 'view: a choice made after a reload with a box open outlives the next box', kept);
  await page.goto(URL + 'mypage'); await page.waitForTimeout(700); await page.click('.mp-cust summary'); await page.selectOption('.mp-cust [data-qset="mode"]', 'page');
  await page.goto(URL + 'players'); await page.waitForTimeout(700); await page.click(L(1)); await page.waitForTimeout(500); s = await st();
  ok(!s.open && /^#\/player\//.test(s.hash), 'view: set on My Page to open the full page', s);

  // phone: a sheet from the bottom, swipe down, Back; how long it takes at a quarter of this machine's speed
  page = await open(PHONE, null, { quick: 'panel' });
  await page.goto(URL + 'players'); await page.waitForSelector('#main a[data-pid]'); await page.waitForTimeout(2500);
  // (a swipe by hand and a slowed processor: Chrome's own tools, so the other two browsers stop here)
  if (process.env.DP_BROWSER && !/^(chromium|http)$/.test(process.env.DP_BROWSER)) return;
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
  // a busy machine slows the page more than the throttling does (and never speeds it up, so one of the quicker taps counts):
  // the limit then grows with the load (at 1.0 per core every core is taken already)
  ok(ms.length === 9 && ms[2] < 100 * Math.max(1, 1.3 * load), 'view: from tap to picture, 4x slower: ' + ms[2] + ' ms, the third of nine (' + ms.join(', ') + '; load ' + load.toFixed(1) + ' per core)');
};

PARTS.pros = async (open) => {
  let page = await open(DESK, 'ROO');
  await page.goto(URL + 'radar'); await page.waitForSelector('#main a.plink');
  // 60 prospects and the whole draft class: every number in the panel is on the full report
  const r = await page.evaluate(() => {
    const tx = (e) => e.textContent.replace(/\s+/g, ' ').trim(), bad = []; let n = 0;
    const V = DP.radarView(), D = DP.draftView(), pick = V.rows.filter((x, i) => i < 20 || i % Math.ceil(V.rows.length / 40) === 0), box = document.createElement('div'), full = document.createElement('div');
    const tiles = (e) => [...e.querySelectorAll('.stat')].map((x) => [tx(x.querySelector('.l')), tx(x.querySelector('.v'))]);
    const one = (kind, key, route) => {
      const q = DP.quickFor[kind](key); n++; if (!q) { bad.push(kind + ' ' + key + ': no panel'); return; }
      box.innerHTML = q.html; DP.pages[route].render(full, { q: { p: key } }); const f = tx(full), F = tiles(full);
      if (/undefined|NaN|null|\[object/.test(tx(box))) bad.push(q.n + ': ' + tx(box).match(/.{20}(undefined|NaN|null|\[object).{10}/)[0]);
      if (f.indexOf(q.n) < 0) bad.push(q.n + ': the report is someone else');
      tiles(box).forEach(([l, v]) => { const t = F.find((x) => x[0] === l); if (t ? t[1] !== v : f.indexOf(v) < 0) bad.push(q.n + ': ' + l + ' ' + v + ' / ' + (t && t[1])); });
      const cells = [...box.querySelectorAll('.qv-s dd')].map(tx);
      cells.forEach((c) => { if (f.indexOf(c) < 0) bad.push(q.n + ': ' + c + ' is not on the report'); });
      if (q.href !== '#/' + route + '?p=' + encodeURIComponent(key)) bad.push(q.n + ': link ' + q.href);
    };
    pick.forEach((x) => one('radar', x.key, 'radar')); D.rows.forEach((x) => one('draft', x.k, 'draft'));
    return { n, bad: bad.slice(0, 8), k: bad.length };
  });
  ok(r.n > 100 && !r.k, 'pros: ' + r.n + ' panels say what the full reports say', r);

  // a click on a name opens the panel, on every page that lists prospects; the list can be gone through
  const qv = () => page.evaluate(() => { const m = document.querySelector('#modal-bg.qv.open'), t = m && m.querySelector('.trail'); return m && { n: [...m.querySelector('h2').childNodes].filter((x) => !(x.matches && x.matches('.pos, .nmk'))).map((x) => x.textContent).join('').trim(), t: t && t.querySelector('.nw').textContent, full: m.querySelector('.qv-b a').getAttribute('href') }; });
  for (const route of ['radar?tab=rank', 'draft', 'wjc', 'mock', 'draft?tab=day', 'weekly']) {
    await page.goto(URL + route); await page.waitForTimeout(700);
    const L = page.locator('#main a.plink[href*="?p="]:visible'), k = await L.count(); if (!k) { ok(route === 'weekly', 'pros: names on ' + route, k); continue; }
    const name = (await L.nth(Math.min(1, k - 1)).textContent()).trim(); await L.nth(Math.min(1, k - 1)).click(); await page.waitForTimeout(250); const q = await qv();
    ok(q && q.n === name && (await page.evaluate(() => location.hash)).indexOf('?p=') < 0, 'pros: ' + route + ' opens the panel', [name, q]);
    if (route === 'draft') {
      await page.click('.qv [data-trail="1"]'); await page.waitForTimeout(150); const q2 = await qv(); ok(q2 && q2.n !== q.n && /^\d+ of \d+$/.test(q2.t), 'pros: next goes to the next of the class', q2);
      await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(150); ok((await qv()).n === q.n, 'pros: the left arrow goes back to the first');
      await page.click('.qv [data-dq]'); const on = await page.evaluate(() => JSON.parse(localStorage.getItem('dp_mockq_ROO') || '[]')); await page.click('.qv [data-dq]'); const off = await page.evaluate(() => JSON.parse(localStorage.getItem('dp_mockq_ROO') || '[]'));
      ok(on.length === 1 && !off.length, 'pros: his star is the draft list\'s', [on, off]);
      await page.click('.qv .qv-b a.primary'); await page.waitForTimeout(400); const at = await page.evaluate(() => [location.hash, document.querySelector('#main h1').textContent, (document.querySelector('#main .trail .nw') || {}).textContent]);
      ok(at[0] === q.full && at[1] === q.n && at[2] === q.t, 'pros: the full report, with the same next and previous', at);
      await page.goBack(); await page.waitForTimeout(400); ok(await page.evaluate(() => location.hash) === '#/draft', 'pros: Back returns to the class');
    } else { await page.keyboard.press('Escape'); await page.waitForTimeout(150); ok(!(await qv()), 'pros: ' + route + ', Escape closes it'); }
  }
  // names that should open the full page do
  await page.goto(URL + 'radar'); await page.waitForTimeout(400); await page.evaluate(() => DP.U.store.set('quick', 'page')); await page.locator('#main a.plink[href*="?p="]:visible').first().click(); await page.waitForTimeout(300);
  ok(/^#\/radar\?p=/.test(await page.evaluate(() => location.hash)) && !(await qv()), 'pros: set to the full page, a name opens the report');
  // a phone: fits, buttons big enough, a swipe down closes it (the dialog's own)
  page = await open(PHONE, 'ROO'); await page.goto(URL + 'draft'); await page.waitForSelector('#main a.plink[href*="?p="]');
  await page.locator('#main a.plink[href*="?p="]:visible').nth(2).tap(); await page.waitForTimeout(400);
  const f = await page.evaluate(() => { const m = document.querySelector('#modal-bg.qv.open .modal'); return m && { over: m.scrollWidth - m.clientWidth, page: document.documentElement.scrollWidth - document.documentElement.clientWidth, low: [...m.querySelectorAll('.qv-b .btn, .trail .btn')].filter((b) => b.getBoundingClientRect().height < 40).length }; });
  ok(f && f.over <= 0 && f.page <= 0 && !f.low, 'pros: the panel fits a phone', f);
};

PARTS.jump = async (open) => {
  let page = await open(DESK, null);
  await page.goto(URL + 'standings'); await page.waitForSelector('.page-head'); await page.evaluate(() => DP.closePicker());
  // [typed, the first result, or any result when it starts with ~]
  const T = [['cap', 'Contracts & Cap'], ['salary', 'Contracts & Cap'], ['waivers', '~Free Agents'], ['score', 'Live Scoreboard'], ['trade machine', 'Trade Machine'], ['go to the trade machine', 'Trade Machine'], ['who is hot', '~Buy or Sell'],
    ['what needs me today', 'Dashboard'], ['watchlist', '~Prospects: watchlist'], ['prospect radar', '~Prospects'], ['prospects & mnr', '~Prospects: graduation'], ['make room', 'Make room'], ['free up cap space', 'Make room'], ['call up', '~Call him up or keep him down?'], ['send down', '~Call him up or keep him down?'], ['minors', '~Call him up or keep him down?'], ['graduate', '~Call him up or keep him down?'], ['my picks', '~Your picks'], ['draft position', '~Your picks'], ['your picks', 'Your picks'], ['later classes', 'Draft Center: later classes'], ['past drafts', 'Draft Center: past drafts'], ['draft day', '~Draft Center: draft day'], ['standings', 'Standings'], ['standigns', 'Standings'], ['compre', 'Players: compare'], ['world juniors', 'World Juniors'], ['punt', '~Category Insights'], ['who to cheer for', 'Standings: this week\'s race'], ['clinch', '~Standings: this week\'s race'], ['season sim', 'Season Sim'], ['title path', '~Which one player would help most?'], ['ice time', '~Ice Time'], ['shot quality', '~Buy or Sell: buy low, sell high'], ['leaderboards', '~Players'], ['nhl standings', '~Schedule: opponents'], ['goalie planner', '~Schedule: goalies'], ['kalam', 'Kalamazoo Kangaroo'], ['kangaro', 'Kalamazoo Kangaroo'],
    ['trade block', 'Trade Finder'], ['sell mackinnon', 'Nathan MacKinnon'], ['switch team', '~Pick your team'], ['switch to colganites', 'Switch to Colganites'], ['dark mode', 'Light mode'], ['theme', 'Make it yours'], ['settings', 'Settings & Alerts'], ['text size', 'Settings & Alerts'], ['move my setup', 'Move my setup to another device'], ['favorite', '~Add this page to favorites'],
    ['new owner', '~New to this team?'], ['take over a team', '~New to this team?'], ['key dates', 'The league\'s year'], ['when is the auction', '~The league\'s year'], ['google sheet', '~Your own Google Sheet'], ['cap sheet', '~Your own Google Sheet'], ['sheet formulas', '~Your own Google Sheet'], ['what became of it', '~Trade Values: past trades'], ['who won the trade', '~Trade Values: past trades'], ['biggest trade', '~Trade Values: past trades'], ['who to bench', '~Buy or Sell'], ['coldest', '~Buy or Sell'], ['league rules', 'Rules & Methods'], ['alerts', '~Settings & Alerts'], ['rules & help', '~Rules & Methods']];
  const got = await page.evaluate((T) => T.map((t) => DP.jumpFind(t[0]).map((x) => (x.p ? x.p.n : x.label))), T);
  const miss = T.map((t, i) => (t[1][0] === '~' ? got[i].indexOf(t[1].slice(1)) >= 0 : got[i][0] === t[1]) ? null : t[0] + ' → ' + got[i].slice(0, 3).join(', ')).filter(Boolean);
  ok(!miss.length, 'jump: ' + T.length + ' things people type find the page, team or action', miss);
  // two things that are easy to miss have a link where somebody would want them, and it opens them
  for (const r of ['cap', 'standings']) {
    await page.goto(URL + r); const a = page.locator('#main a[href="#/data?at=sheets"]'); await a.waitFor(); await a.click(); await page.waitForSelector('#sheets[open]');
    ok(await page.evaluate(() => { const b = document.querySelector('#sheets').getBoundingClientRect(); return b.height > 200 && b.top < innerHeight; }), 'jump: the foot of ' + r + ' leads to the Google Sheet formulas');
  }
  await page.goto(URL + 'feed?k=trade&days=all'); await page.waitForSelector('#main .feed'); ok(await page.evaluate(() => [...document.querySelectorAll('#main .small a[href="#/history"]')].some((a) => /players and picks went next/.test(a.parentNode.textContent))), 'jump: the League Feed\'s trades lead to Trade History');
  await page.goto(URL + 'feed?k=result&days=all'); await page.waitForSelector('#main .feed, #main .feed-day, .lz p'); ok(!(await page.$('#main .lz a[href="#/history"]')), 'jump: without a trade on the feed, no word of it');
  await page.goto(URL + 'standings');
  // players: 60 of them without their accents, with a slip in the last name, by last name + club
  const pl = await page.evaluate(() => {
    const E = DP.E, bad = [], plain = DP.jumpNorm, L = E.P.filter((p) => p.gm), has = (q, p, n) => DP.jumpFind(q).filter((x) => x.p).slice(0, n).some((x) => x.p === p);
    const accents = E.P.filter((p) => /[^\x00-\x7f]/.test(p.n)); accents.slice(0, 40).forEach((p) => { if (!has(plain(p.n), p, 3)) bad.push(plain(p.n)); });
    for (let i = 0; i < 40; i++) {
      const p = L[Math.floor(Math.random() * L.length)], w = plain(p.n).split(' '), a = w.pop();
      if (!has(p.n, p, 3)) bad.push(p.n);
      if (a.length > 5) { const k = 2 + Math.floor(Math.random() * (a.length - 3)), swap = a.slice(0, k) + a[k + 1] + a[k] + a.slice(k + 2), drop = a.slice(0, k) + a.slice(k + 1); [swap, drop].forEach((s) => { if (!has(w[0] + ' ' + s, p, 5)) bad.push(w[0] + ' ' + s + ' (' + p.n + ')'); }); }
    }
    const slaf = ['Slafkovsky', 'Slafkovský', 'slafkovski', 'SLAFKOVSKY'].map((q) => (DP.jumpFind(q)[0] || {}).p).map((p) => (p ? plain(p.n) : ''));
    return { bad, n: accents.length, slaf: slaf.every((s) => s === 'juraj slafkovsky') };
  });
  ok(!pl.bad.length && pl.slaf, 'jump: players found without accents and with a letter wrong, missing or swapped', pl.bad);
  // keys
  const st = () => page.evaluate(() => ({ open: document.querySelector('#gresults').classList.contains('open'), foc: document.activeElement.id, sel: (document.querySelector('#gresults [aria-selected="true"]') || {}).innerText || '', act: document.querySelector('#gsearch').getAttribute('aria-activedescendant'), exp: document.querySelector('#gsearch').getAttribute('aria-expanded'), hash: location.hash, heads: [...document.querySelectorAll('#gresults .shead')].map((x) => x.textContent), txt: document.querySelector('#gresults').innerText, modal: document.querySelector('#modal-bg').classList.contains('open'), y: scrollY }));
  await page.keyboard.press('/'); await page.waitForTimeout(100); let s = await st(); ok(s.open && s.foc === 'gsearch' && s.exp === 'true' && /Pick your team/.test(s.txt), 'jump: "/" opens it, with a few actions when nothing was opened yet', s);
  await page.keyboard.press('Escape'); s = await st(); ok(!s.open && s.foc !== 'gsearch', 'jump: Escape closes it');
  await page.keyboard.press('Control+k'); await page.keyboard.type('hughes'); await page.waitForTimeout(150); s = await st(); const first = s.sel;
  await page.keyboard.press('ArrowDown'); const s2 = await st(); await page.keyboard.press('ArrowUp'); const s3 = await st(); await page.keyboard.press('ArrowUp'); const s4 = await st();
  ok(/Hughes/.test(first) && s.act === 'gopt0' && s2.act === 'gopt1' && s2.sel !== first && s3.sel === first && s4.act !== 'gopt0', 'jump: Ctrl+K, and the arrow keys move through the results', [s.act, s2.act, s3.act, s4.act]);
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await page.waitForTimeout(250); s = await st(); ok(s.modal && !s.open && s.hash === '#/standings', 'jump: Enter on a player opens the quick view', s);
  await page.keyboard.press('Control+k'); await page.waitForTimeout(200); s = await st(); ok(!s.modal && s.open && s.foc === 'gsearch' && s.heads[0] === 'Recently opened' && /Hughes/.test(s.txt), 'jump: Ctrl+K closes the panel first; the player is under "Recently opened"', s);
  await page.keyboard.type('breakout'); await page.keyboard.press('Enter'); await page.waitForTimeout(500); s = await st(); ok(s.hash === '#/breakout', 'jump: Enter opens a page', s.hash);
  await page.reload(); await page.waitForSelector('.page-head'); await page.keyboard.press('/'); await page.waitForTimeout(150); s = await st(); ok(/^\s*Recently opened\s+Buy or Sell: breakouts[^]*Hughes/i.test(s.txt), 'jump: recents are kept, newest first', s.txt.slice(0, 120));
  // the field itself: "/" typed in it (or in any other field) is a letter
  await page.keyboard.type('a/b'); ok(await page.evaluate(() => document.querySelector('#gsearch').value === 'a/b'), 'jump: "/" typed in a field stays a letter');
  // "?" lists the keys; G then a letter opens a page, not in a field, not with a panel open, not after a pause or another key
  const kp = () => page.evaluate(() => { const m = document.querySelector('#modal-bg'); return { open: m.classList.contains('open') && /Keyboard shortcuts/.test(m.innerText), n: m.querySelectorAll('.keys.two dt').length, hash: location.hash }; }), K = (k) => page.keyboard.press(k);
  await page.keyboard.type('g'); await page.keyboard.type('h?'); let ks = await kp(); ok(!ks.open && ks.hash === '#/breakout', 'keys: typed in a field they stay letters', ks);
  await K('Escape'); await K('?'); await page.waitForTimeout(150); ks = await kp(); ok(ks.open && ks.n >= 8, 'keys: "?" lists them, with the pages', ks);
  await K('g'); await K('h'); await page.waitForTimeout(200); ks = await kp(); ok(ks.open && ks.hash === '#/breakout', 'keys: nothing happens under an open panel', ks);
  await K('Escape'); await page.waitForTimeout(150); await K('g'); await K('b'); await K('h'); await page.waitForTimeout(200); ks = await kp(); ok(!ks.open && ks.hash === '#/breakout', 'keys: a letter after another one is just a letter', ks);
  for (const [k, h] of [['c', '#/cap'], ['m', '#/matchup'], ['x', '#/trade'], ['p', '#/players']]) { await K('g'); await K(k); await page.waitForTimeout(500); ks = await kp(); ok(ks.hash.indexOf(h) === 0, 'keys: G then ' + k.toUpperCase() + ' opens ' + h, ks.hash); }
  // closed, the search gives the keyboard back to what had it, and to nothing when nothing had it (the team button of an earlier search got it then)
  { const had = () => page.evaluate(() => { const a = document.activeElement; return a === document.body ? '' : a.dataset.pid || a.className || a.id; }), esc = async () => { await K('Escape'); await page.waitForTimeout(250); return had(); }, F = [];
    await page.focus('.teambtn'); await K('/'); F.push(await esc()); await K('/'); await page.keyboard.type('breakout'); await K('Enter'); await page.waitForTimeout(600); const lost = await had(); await K('/'); await page.waitForTimeout(100); F.push(lost || await esc());
    await page.evaluate(() => { location.hash = '#/standings'; }); await page.waitForTimeout(500); await page.focus('.teambtn'); await K('Control+k'); await page.keyboard.type('makar'); await page.waitForTimeout(120); await K('Enter'); await page.waitForTimeout(400); await K('Control+k'); await page.waitForTimeout(150); F.push(await esc());
    ok(F[0] === 'teambtn' && F[1] === '' && F[2] === 'teambtn', 'jump: closed, the keyboard is back at what had it, never at an older place', F); await page.evaluate(() => document.activeElement.blur()); }
  // actions
  const act = async (q) => { await page.evaluate(() => { const i = document.querySelector('#gsearch'); i.blur(); i.value = ''; }); await page.keyboard.press('Control+k'); await page.keyboard.type(q); await page.waitForTimeout(120); await page.keyboard.press('Enter'); await page.waitForTimeout(600); return st(); };
  await act('light mode'); ok(await page.evaluate(() => document.documentElement.dataset.theme === 'light'), 'jump: light mode'); await act('dark mode'); ok(await page.evaluate(() => document.documentElement.dataset.theme === 'dark'), 'jump: dark mode');
  await act('switch to colganites'); ok(await page.evaluate(() => DP.state.team === 'CGN'), 'jump: switch to a team');
  await act('switch team'); ok(await page.evaluate(() => document.querySelector('#picker-bg').classList.contains('open')), 'jump: switch team opens the team picker'); ok(await page.evaluate(() => [...document.querySelectorAll('.picker .teams button b')].every((b) => b.scrollWidth <= b.clientWidth + 1 && getComputedStyle(b).whiteSpace !== 'nowrap')), 'team picker: every team by its whole name ("Milwaukee Musket…")'); await page.keyboard.press('Escape');
  s = await act('compare makar and quinn hughes'); ok(/^#\/compare\?ids=/.test(s.hash) && await page.evaluate(() => /Makar/.test(document.querySelector('#main').innerText) && /Hughes/.test(document.querySelector('#main').innerText)), 'jump: "compare makar and quinn hughes"', s.hash);
  s = await act('trade for mcdavid'); ok(/^#\/(trade|finder)\?/.test(s.hash), 'jump: "trade for mcdavid"', s.hash);
  await act('watch makar'); ok(await page.evaluate(() => DP.watch.has(DP.watchKey(DP.E.P.find((p) => p.n === 'Cale Makar')))), 'jump: "watch makar"');
  await act('customize the site'); await page.waitForTimeout(200); ok(await page.evaluate(() => /^#\/settings/.test(location.hash) && !!document.querySelector('#set-move')), 'jump: customize opens the Settings page');
  await act('turn the player quick view off'); ok(await page.evaluate(() => DP.quickMode() === 'card'), 'jump: turn the quick view off');

  // left open, the list hung off the edge of a phone: it closes when Tab leaves the box and when the page changes under it
  await page.keyboard.press('Escape'); await page.focus('#gsearch'); await page.keyboard.type('makar'); await page.waitForTimeout(150); const open1 = (await st()).open;
  await page.keyboard.press('Tab'); await page.waitForTimeout(100); const tab = (await st()).open;
  await page.focus('#gsearch'); await page.waitForTimeout(150); const open2 = (await st()).open;
  await page.evaluate(() => { location.hash = '#/feed'; }); await page.waitForTimeout(400); s = await st(); ok(open1 && !tab && open2 && !s.open, 'jump: the list closes when Tab leaves the box and when the page changes', [open1, tab, open2, s.open]);
  // phone: the box says what it is, a tap opens the overlay, a tap on a result
  page = await open(PHONE, 'ROO');
  await page.goto(URL + 'standings'); await page.waitForSelector('.page-head');
  ok(await page.evaluate(() => { const i = document.querySelector('#gsearch'), r = i.getBoundingClientRect(); return /^(Jump to…|Search|Find)$/.test(i.placeholder) && r.width > 90 && r.height >= 32 && getComputedStyle(i, '::placeholder').color !== 'rgba(0, 0, 0, 0)' && parseFloat(getComputedStyle(i).fontSize) >= 16; }), 'jump: on a phone the box is labelled and big enough (no zoom on focus)');
  // its word is whole on a narrower phone and with larger text too (a shorter one, or only the magnifier; which one is up to the font)
  const vp = page.viewportSize(), words = []; for (const [w, t] of [[390, ''], [360, ''], [360, 'xl'], [320, 'xl']]) {
    await page.setViewportSize({ width: w, height: 844 }); await page.evaluate((t) => { document.documentElement.dataset.text = t; }, t); await page.waitForTimeout(250);
    // (and it looks as in a plain text box: a search box kept a place for its × while empty, over the word's last letters)
    const box = page.locator('#gsearch'), shot = await box.screenshot(); await page.evaluate(() => { document.querySelector('#gsearch').type = 'text'; }); const plain = await box.screenshot(); await page.evaluate(() => { document.querySelector('#gsearch').type = 'search'; }); 
    const off = await page.evaluate(async (two) => { const D = []; for (const b of two) { const m = new Image(); m.src = 'data:image/png;base64,' + b; await m.decode(); const c = document.createElement('canvas'); c.width = m.width; c.height = m.height; const x = c.getContext('2d'); x.drawImage(m, 0, 0); D.push(x.getImageData(0, 0, m.width, m.height).data); } return D[0].length === D[1].length ? D[0].filter((v, i) => Math.abs(v - D[1][i]) > 40).length : -1; }, [shot.toString('base64'), plain.toString('base64')]);
    ok(off === 0, `jump: nothing covers the word in the box at ${w} px ${t}`, off);
    // (typed into the box, the same word would have to be scrolled if it didn't fit)
    words.push(await page.evaluate(() => { const i = document.querySelector('#gsearch'); i.type = 'text'; i.value = i.placeholder; const r = [i.placeholder, i.clientWidth - i.scrollWidth]; i.value = ''; i.type = 'search'; return r; }));
  }
  ok(words.every((x) => !x[0] || x[1] >= -2) && words[3][0] !== 'Jump to…', 'jump: the word in the box is never cut', words); await page.evaluate(() => { delete document.documentElement.dataset.text; }); await page.setViewportSize(vp); await page.waitForTimeout(250);
  await page.tap('#gsearch'); await page.keyboard.type('makar'); await page.waitForTimeout(250);
  const g = await page.evaluate(() => { const r = document.querySelector('#gresults').getBoundingClientRect(), b = document.querySelector('#gresults button').getBoundingClientRect(); return { l: r.left, r: document.documentElement.clientWidth - r.right, h: b.height, sw: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
  ok(g.l >= 0 && g.r >= 0 && g.h >= 44 && g.sw <= 0, 'jump: results fit a phone, rows big enough to tap', g);
  await page.tap('#gresults button'); await page.waitForTimeout(300); s = await st(); ok(s.modal && !s.open, 'jump: a tap on a player opens the quick view');
  await page.goBack(); await page.waitForTimeout(300); s = await st(); ok(!s.modal && s.hash === '#/standings', 'jump: Back closes it');
};

// no team chosen: every page about one team offers the fourteen to tap (ui.teamAsk). And Compare: one tap to add, a last name is enough,
// and a list opened from a link keeps its players when one is added or taken out
PARTS.noteam = async (open) => {
  const page = await open(PHONE, null), at = async (r) => { await page.evaluate((x) => { location.hash = '#/' + x; }, r); await page.waitForTimeout(350); await page.evaluate(() => DP.closePicker()); };
  await page.goto(URL + 'rules'); await page.waitForSelector('.page-head');
  const bad = [];
  for (const r of ['team', 'mypage', 'calendar', 'offseason', 'alerts', 'pickup', 'finder', 'cats?view=mine', 'schedule?tab=goalie']) {
    await at(r); const g = await page.evaluate(() => [document.querySelectorAll('#main .teamask').length, document.querySelectorAll('#main [data-myteam]').length, document.documentElement.scrollWidth - document.documentElement.clientWidth, Math.min(...[...document.querySelectorAll('#main [data-myteam]')].map((b) => b.getBoundingClientRect().height))]);
    if (g[0] !== 1 || g[1] !== 14 || g[2] > 0 || g[3] < 44) bad.push([r, g]);
  }
  ok(!bad.length, 'no team: nine pages about a team show the fourteen once, big enough to tap', bad);
  await at('calendar'); await page.tap('[data-myteam="ROO"]'); await page.waitForTimeout(500);
  ok(await page.evaluate(() => DP.state.team === 'ROO' && location.hash === '#/calendar' && !document.querySelector('.teamask') && document.querySelector('#cl-team').value === 'ROO' && document.activeElement.tagName === 'H1'), 'no team: a tap makes it yours and the page fills in where you are');
  const cmp = () => page.evaluate(() => [...document.querySelectorAll('.cmp-h .plink, .cmp-h a')].map((a) => a.innerText.trim())), id = (n) => page.evaluate((x) => DP.E.P.find((p) => p.n === x).id, n);
  await page.evaluate((x) => DP.noteRecent(x), await id('Matt Boldy')); await at('compare'); let L = await page.evaluate(() => [...document.querySelectorAll('[data-addc]')].map((b) => b.innerText.replace(/\s+/g, ' ')));
  ok(/Matt Boldy/.test(L[0] || ''), 'compare: empty, it offers who you looked at last', L);
  await page.tap('[data-addc]'); await page.waitForTimeout(300); await page.fill('#c-q', 'makar'); await page.press('#c-q', 'Enter'); await page.waitForTimeout(300);
  ok(JSON.stringify(await cmp()) === '["Matt Boldy","Cale Makar"]', 'compare: a tap adds one, a last name the next', await cmp());
  // two players of one name (Elias Pettersson, the forward and the defenseman): typed again, the other one; the second could not be added by typing at all (Dec 25, 2026)
  await at('compare'); await page.evaluate(() => DP.clearCmp()); await page.waitForTimeout(200);
  { const two = await page.evaluate(() => { const by = {}; DP.E.P.forEach((p) => (by[p.n] = by[p.n] || []).push(p.id)); return Object.entries(by).filter((x) => x[1].length === 2)[0]; });
    if (two) { for (let i = 0; i < 2; i++) { await page.fill('#c-q', two[0]); await page.press('#c-q', 'Enter'); await page.waitForTimeout(300); } const got = await page.evaluate(() => DP.cmp.slice()); ok(got.slice().sort().join() === two[1].slice().sort().join(), 'compare: a name two players have, typed twice, adds both', [two, got]); } }
  await at('compare?ids=' + [await id('Connor McDavid'), await id('Quinn Hughes')].join(',')); const like = await page.evaluate(() => { const b = document.querySelector('[data-addc]'), p = DP.E.byId[b.dataset.addc]; b.click(); return p.n; }); await page.waitForTimeout(300);
  ok(JSON.stringify(await cmp()) === JSON.stringify(['Connor McDavid', 'Quinn Hughes', like]), 'compare: a list from a link keeps its two when a third is added', await cmp());
  await page.evaluate(() => document.querySelector('[data-rmc]').click()); await page.waitForTimeout(300); ok(JSON.stringify(await cmp()) === JSON.stringify(['Quinn Hughes', like]), 'compare: and the others when one is taken out', await cmp());
};
// a window closed, another opened and closed before the browser had taken its step back: it stepped back twice and left the
// page (the commissioner's "Take it back" was gone with it, once in a few test evenings)
PARTS.windows = async (open) => {
  const p = await open({ viewport: { width: 1280, height: 900 } }, 'ROO'); await p.goto(URL + 'standings'); await p.waitForSelector('#main table'); await p.evaluate(() => { location.hash = '#/values'; }); await p.waitForSelector('#main tbody .plink');
  const r = await p.evaluate(async () => {
    const w = (t) => new Promise((f) => setTimeout(f, t)), back = history.back.bind(history), n = []; let k = 0; history.back = () => { k++; setTimeout(back, 40); };   // (as long as a busy phone or Safari takes over it)
    for (let i = 0; i < 6; i++) { k = 0; DP.ui.modal('<h2>a</h2>'); await w(40); DP.ui.closeModal(); for (let j = 0; j < i % 3; j++) { if (i > 2) await w(1); DP.ui.modal('<h2>b</h2>'); DP.ui.closeModal(); } await w(250); n.push(k); }
    DP.ui.modal('<h2>a</h2>'); await w(40); DP.ui.closeModal(); DP.ui.modal('<h2>c</h2>'); await w(250); const open = document.querySelector('#modal-bg').classList.contains('open'); history.back(); await w(250);
    return { n, hash: location.hash, open, shut: !document.querySelector('#modal-bg').classList.contains('open') };
  });
  ok(r.n.every((x) => x === 1), 'windows: one step back however many were opened and closed meanwhile', r.n);
  ok(/^#\/values/.test(r.hash) && r.open && r.shut, 'windows: still on the page, and Back closes the one that is open', r);
};
PARTS.notes = async (open) => {
  const p = await open(PHONE, 'ROO'), go = async (h) => { await p.goto(URL + h); await p.waitForSelector('#main .foot'); await p.waitForTimeout(250); }, shot = async (f) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + f + '.png' }); };
  // the made-up settings, as the build would have put them into DP.meta (the site's own are taken away first)
  const put = (m) => p.evaluate((m) => { ['notice', 'ruleChanges', 'dates', 'setNotes'].forEach((k) => { delete DP.meta[k]; }); Object.assign(DP.meta, m); DP.render(); }, m), day = (k) => new Date(Date.now() + k * 864e5).toISOString();
  const bar = () => p.evaluate(() => [...document.querySelectorAll('[data-notice]')].map((x) => ({ t: x.textContent, b: x.querySelectorAll('span b').length, a: [...x.querySelectorAll('a')].map((y) => y.getAttribute('href')), top: x.getBoundingClientRect().top < document.querySelector('#main .needs').getBoundingClientRect().top, h: Math.round(x.getBoundingClientRect().height) })));
  const wide = () => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await go('home'); await put({}); ok(!(await bar()).length, 'notes: without a notice there is no line');
  const text = 'Playoff lineups lock on Monday, <b>two hours</b> early: the league office has moved the first games of the week. Questions go to the group chat, not to me at work, and please set your lineup by Sunday. Thanks';
  await put({ notice: { text, until: day(3), link: '#/cap' } }); let b = await bar(); await shot('notice');
  ok(b.length === 1 && b[0].t.includes(text) && b[0].b === 1 && b[0].top && b[0].a.join() === '#/cap' && /Contracts & Cap/.test(b[0].t) && await wide() <= 0, 'notes: the notice, plain text, once, above "What needs me today"', b);
  await go('team/ROO'); await put({ notice: { text, until: day(3), link: 'https://example.org/a' } }); b = await bar(); await shot('notice-hub');
  ok(b.length === 1 && b[0].top && b[0].a.join() === 'https://example.org/a' && await wide() <= 0, 'notes: on your own Team Hub too', b);
  await go('team/SPG'); await put({ notice: { text, until: day(3) } }); ok(await p.evaluate(() => !document.querySelector('[data-notice]')), 'notes: not on another team\'s');
  await go('home'); await put({ notice: { text, until: day(3) } }); await p.click('[data-noticehide]'); ok(!(await bar()).length && await p.evaluate(() => DP.U.store.get('noticeOff', null) === DP.meta.notice.text), 'notes: Hide takes it away, and it is saved at once');
  await p.reload(); await p.waitForSelector('#main .foot'); await put({ notice: { text, until: day(9) } }); ok(!(await bar()).length, 'notes: and it stays away after a reload, with a later last day too', await p.evaluate(() => 'the browser has: ' + JSON.stringify(localStorage)));
  await put({ notice: { text: 'Another one', until: day(3) } }); ok((await bar()).length === 1, 'notes: a new text shows again');
  await p.click('[data-noticehide]'); await p.click('#toast button'); await p.waitForTimeout(200); ok((await bar()).length === 1, 'notes: Undo brings it back');
  await put({ notice: { text: 'Old', until: day(-0.01) } }); ok(!(await bar()).length, 'notes: gone by itself once its last day is over');
  for (const x of [{ notice: 'text' }, { notice: {} }, { notice: { text: 5, until: day(3) } }, { notice: { text: 'x' } }, { notice: { text: 'x', until: 'soon' } }, { notice: null }]) { await put(x); ok(!(await bar()).length, 'notes: nothing for ' + JSON.stringify(x)); }
  await put({ notice: { text: 'x', until: day(3), link: 'javascript:alert(1)' } }); b = await bar(); ok(b.length === 1 && !b[0].a.length, 'notes: no link but https and the site\'s own pages', b);
  // the rule changes: closed at the foot of the rules, found by the search; without any there is neither
  await go('rules?view=rules'); await put({}); ok(await p.evaluate(() => !document.querySelector('#rl-changes') && !DP.jumpFind('rule changes').some((x) => x.key === 'rule:changes')), 'notes: no rule changes, no list and nothing in the search');
  await put({ ruleChanges: [{ date: '2026-11-13', text: 'Second <i>one</i>' }, { date: '2026-09-26', text: 'First one' }, { date: '2026-09-26', text: 'Same day' }, { date: 'soon', text: 'x' }, null, { date: '2026-09-26' }] });
  let r = await p.evaluate(() => { const d = document.querySelector('#rl-changes'); return { open: d.open, h: d.querySelector('summary').textContent, dt: [...d.querySelectorAll('dt')].map((x) => x.textContent), dd: [...d.querySelectorAll('dd')].map((x) => x.textContent) }; });
  ok(!r.open && /What changed in the rules, and when last Nov 13, 2026/.test(r.h) && r.dt.join('|') === 'Nov 13, 2026|Sep 26, 2026' && r.dd.join('|') === 'Second <i>one</i>|First one|Same day', 'notes: the rule changes, closed, a date once, odd entries left out', r);
  await go('home'); await p.evaluate(() => DP.jumpFind('what changed in the rules').find((x) => x.key === 'rule:changes').run()); await p.waitForTimeout(900); await shot('rules');
  r = await p.evaluate(() => { const d = document.querySelector('#rl-changes'), q = d.getBoundingClientRect(); return { open: d.open, top: Math.round(q.top), bot: q.bottom <= innerHeight + 1 || q.top < 160 }; }); ok(r.open && r.top > 0 && r.bot && await wide() <= 0, 'notes: the search opens it', r);
  // the league's dates: on the Weekly Calendar with the trade deadline, in their order, the ones that are over left out; three days before in "What needs me today"
  const et = (k) => new Date(Date.now() + k * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), D = () => p.evaluate(() => { const s = document.querySelector('#league-dates'); return s && [...s.querySelectorAll('li')].map((x) => ({ t: x.textContent, on: x.offsetHeight > 0 })); });
  await go('calendar'); await put({ dates: [] }); ok(await D() === null, 'notes: without dates the calendar is as it was'); await put({}); ok(await D() === null, 'notes: nor without the setting');
  await put({ dates: [{ date: et(200), name: 'Auction <b>opens</b>', note: 'In the auction room' }, { date: et(150), at: et(150) + 'T19:00:00-04:00', name: 'Rookie draft' }, { date: et(-1), name: 'Over' }, { date: et(2), name: 'Meeting', note: 'Bring your picks' }, { date: 'x', name: 'Odd' }, 7, { date: et(100), name: 'Calls due' }] });
  let d = await D(); await shot('dates'); const dl = await p.evaluate(() => { const x = DP.E.RULES.tradeDeadline; return x && new Date(x) > DP.E.now() ? 1 : 0; });
  ok(d.length === 4 + dl && /Meeting in 2 days/.test(d[0].t) && d.map((x) => (/Meeting|Calls due|Rookie draft|Auction <b>opens<\/b>/.exec(x.t) || [])[0]).filter(Boolean).join() === 'Meeting,Calls due,Rookie draft,Auction <b>opens</b>' && /[78]:00\sPM\sET/.test(d.find((x) => /Rookie/.test(x.t)).t) && !d.some((x) => /Over|Odd|undefined|Invalid/.test(x.t)), 'notes: the dates to come, in their order', d);
  ok(d.filter((x) => x.on).length === 3 && await wide() <= 0, 'notes: three of them on a phone, the rest behind a button', d); await p.click('#league-dates [data-xrows]'); d = await D(); ok(d.every((x) => x.on), 'notes: the button shows them all');
  await p.evaluate(() => { DP.state.team = null; DP.render(); }); ok((await D()).length === 4 + dl, 'notes: without a team too'); await p.evaluate(() => { DP.state.team = 'ROO'; DP.render(); });
  const near = await p.evaluate(() => { const N = DP.needs('ROO'); return { n: N.notes.filter((x) => x.k === 'date').map((x) => x.html), next: N.next }; }); ok(near.n.length === 1 && /<b>Meeting<\/b> is in 2 days \(.*\): Bring your picks\./.test(near.n[0]) && !/undefined/.test(near.next), 'notes: three days before it is in What needs me today', near);
  await go('alerts'); ok(await p.evaluate(() => /and the league's dates/.test(document.querySelector('#main').textContent)), 'notes: and the Alerts page says the feed has them');
};
// one of a thing is one: "1 game", never "1 games", with one trade in the log, one prospect a team, one week with one game, one game left
PARTS.ones = async (open) => {
  const p = await open(DESK, 'ROO'); await p.goto(URL + 'home'); await p.waitForSelector('#main .foot');
  const id = await p.evaluate(() => {
    const E = DP.E, L = DP.league, seen = {}, W = DP.meta.weeks, day = E.dataDay();
    L.trades = L.trades.slice(0, 1); DP.players.forEach((q) => { if (q.ct === 'MNR' && q.gm) { if (seen[q.gm]) q.gm = null; seen[q.gm] = 1; } });
    const q = E.rosters.ROO.find((x) => x.nt26 && typeof x.av === 'number' && !x.G && !x.inj), S = DP.nhl.sched, left = S[q.nt26].filter((r) => r[0] >= day); S[q.nt26] = S[q.nt26].filter((r) => r[0] < day).concat(left.slice(0, 1));
    E.init(); DP._ts = null; return q.id;
  });
  const bad = [], said = {}, of = async (h) => { await p.goto(URL + h); await p.waitForSelector('#main .foot'); await p.waitForTimeout(400); const t = await p.evaluate(() => { const m = document.querySelector('#modal-bg.open #modal-body') || document.getElementById('main'); return m.textContent + '\n' + [...m.querySelectorAll('[title],[aria-label],[data-tip]')].map((x) => [x.title, x.getAttribute('aria-label'), (x.dataset.tip || '').replace(/<[^>]+>/g, ' ')].join(' | ')).join('\n'); }); said[h.split('/')[0]] = t; (t.match(/[^\n]{0,40}(?<![\d.,$/–-])\b1 (?:games|trades|prospects|players|weeks|picks|days|teams|categories)\b[^\n]{0,20}/g) || []).forEach((x) => bad.push(h + ': ' + x.trim())); };
  for (const h of ['schedule', 'trade', 'history', 'prospects?tab=pipes', 'player/' + encodeURIComponent(id)]) await of(h);
  // ... nor in the Team Hub's ages, where one team has a single player of 28 to 30 (its words are the chart's, one after the other without a space)
  const t1 = await p.evaluate(() => DP.E.teams.find((t) => [[22, 25], [25, 28], [28, 31], [31, 34]].some(([a, b]) => DP.E.rosters[t].filter((x) => x.age >= a && x.age < b).length === 1)));
  if (t1) { await p.goto(URL + 'team/' + encodeURIComponent(t1) + '?view=roster'); await p.waitForSelector('#t-age text', { state: 'attached' }); const a = await p.evaluate(() => [...document.querySelectorAll('#t-age text')].map((x) => x.textContent)); ok(a.includes('1 player') && !a.includes('1 players'), 'ones: one player in an age group', a); }
  ok(!bad.length, 'ones: no "1 games" and the like', bad.slice(0, 6));
  ok(/\b1 trade\)/.test(said.history) && /the one prospect of /.test(said['prospects?tab=pipes']) && /last game/.test(said.player), 'ones: one trade, one prospect, the last game', [said.history.slice(0, 200), (said.player.match(/Availability[^\n]{0,120}/) || [''])[0], (said['prospects?tab=pipes'].match(/[^\n|]{0,30}prospects? of [^\n|]{0,20}/) || ['no label'])[0]]);
};

PARTS.once = async (open) => {
  const p = await open(PHONE, 'ROO'), T = (s) => p.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.innerText.replace(/\s+/g, ' ').trim()), s), idle = (ms) => p.waitForTimeout(ms || 700);
  const go = async (h, s) => { await p.goto(URL + h); await p.waitForSelector(s || '#main .foot', { state: 'attached', timeout: 20000 }); await idle(); };
  await go('rules');
  // when the lineups lock: once on a Team Hub, your own (What needs me today has it) and another's (the lineup check)
  const when = await p.evaluate(() => { const wi = DP.E.lockWeek(); return wi === null ? '' : DP.lockText(wi).replace(/^locks | \(in .*/g, '').replace(/\s/g, ' '); });
  if (when) for (const t of ['ROO', await p.evaluate(() => DP.E.teams.find((t) => t !== 'ROO'))]) { await go('team/' + encodeURIComponent(t) + '?view=week', '#tj-lineup'); const n = (await T('#main'))[0].split(when).length - 1; ok(n === 1 || n === 0 && !/expected cats/.test((await T('#tj-lineup'))[0]), 'once: ' + t + ', when the lineups lock', n); }
  // why a lower team has the better odds: answered on Standings, asked on the race with a link to it
  await go('standings', '#st-why'); await p.waitForFunction(() => DP.sim || !document.querySelector('#st-why').hidden, null, { timeout: 15000 }).catch(() => {}); await idle(1200); const why = (await T('#st-why'))[0];
  await go('race'); await p.waitForFunction(() => document.querySelector('#rc-line table'), null, { timeout: 15000 }).catch(() => {}); await idle(); const ask = (await T('#rc-why'))[0] || '';
  ok(why ? /^Why does .*\? The odds go by/.test(why) && ask === why.slice(0, why.indexOf('?') + 1) + ' →' : !ask, 'once: the odds of a lower team, explained on Standings and asked on the race', [why, ask]);
  if (ask) { await p.click('#rc-why a'); await p.waitForFunction(() => { const e = document.querySelector('#st-why'), r = e && e.getBoundingClientRect(); return r && r.height && r.top > 40 && r.top < 500; }, null, { timeout: 8000 }).then(() => ok(true, 'once: the link goes to the answer'), () => ok(false, 'once: the link goes to the answer')); }
  // injuries: what hurts is on a phone's first screen, not a swipe away; the column stays there to be chosen
  await go('injuries', '#inj tbody tr'); const inj = await p.evaluate(() => { const R = DP.research.injuries.items, tr = [...document.querySelectorAll('#inj tbody tr')]; return { n: tr.length, cut: tr.filter((r) => { const x = R.find((q) => q.name === r.cells[0].innerText.trim() || q.p && q.p.n === r.cells[0].innerText.trim()), s = x && x.injury && [...r.cells].find((c) => c.innerText.includes(x.injury.replace('-', ' '))); return x && x.injury && !(s && s.getBoundingClientRect().right <= innerWidth); }).map((r) => r.innerText.replace(/\s+/g, ' ').slice(0, 60)) }; });
  ok(inj.n > 5 && !inj.cut.length, 'once: injuries on a phone say what hurts, on the screen', inj);
  // a trade on a phone: rising or falling, in an arrow
  const deal = await p.evaluate(() => { const E = DP.E, o = E.teams.find((t) => t !== 'ROO'), top = (t) => E.rosters[t].slice().sort((a, b) => b.DV - a.DV).slice(0, 2); return 'trade?t=ROO,' + encodeURIComponent(o) + '&a=' + encodeURIComponent(top('ROO').map((x) => 'p:' + x.id + '>' + o).concat(top(o).map((x) => 'p:' + x.id + '>ROO')).join('|')); });
  await go(deal, '#tr-cols [data-vt]'); await p.waitForFunction(() => DP.values && [...document.querySelectorAll('#tr-cols [data-vt]')].some((x) => x.textContent), null, { timeout: 15000 }).catch(() => {}); const vt = (await T('#tr-cols [data-vt]')).filter(Boolean);
  ok(vt.length && vt.every((x) => /[▲▼]\d[\d.]* in \d+d|steady/.test(x) && !/[+−-]\d[\d.]* in \d/.test(x)), 'once: how a value moved has an arrow on a phone', vt);
  // a prospect who moved because he is expected in more or fewer games: the list says so, however few they are
  await go('radar', '#main .mv'); const mv = await p.evaluate(() => { const V = DP.radarView().rows, L = [...document.querySelectorAll('#main .mv')], D = (l) => { const r = V.find((x) => x.p.n === l.querySelector('.plink').textContent), d = r && r.d['7']; return d && d.e0 !== null && Math.abs(d.e1 - d.e0) >= 3 && d.e1 > d.e0 === d.dv > 0; }; return { n: L.length, dumb: L.filter((l) => D(l) && !/projected|outlook|save %|graduated/.test(l.textContent) && !l.querySelector('.who > div:last-child .badge')).map((l) => l.textContent.slice(0, 90)) }; });
  ok(mv.n > 0 && !mv.dumb.length, 'once: a prospect who moved with his projected games says so', mv);
  // the address a page changes by itself is still the same page's: drawn again, its tables come back as they were left
  for (const h of ['live?flow=1', 'trade?p=' + encodeURIComponent(await p.evaluate(() => DP.E.rosters[DP.E.teams.find((t) => t !== 'ROO')][0].id))]) { await go(h); const a = await p.evaluate(() => [location.hash, DP.ui._at]); ok(!/[?&](flow|p)=/.test(a[0]) && a[0] === a[1], 'once: ' + h.split('?')[0] + ' changes its own address and stays the same page', a); }
  // rosters newer than the nightly run: the pages that read the season odds while they draw have them worked out first, a slice at a time, never in one piece (a slow phone stood still for eight seconds)
  await p.evaluate(() => { const E = DP.E, f = E.simSeason; window.oneGo = []; E.simSeason = function (o) { if (!(o || {}).then) window.oneGo.push(location.hash + ' ' + new Error().stack.split('\n').slice(3, 9).map((l) => l.replace(/^.*\/js\//, '')).join(' < ')); return f.apply(this, arguments); }; });
  for (const h of ('trade finder history picks draft mock rivals values windows grades cats matchup deadline rules cap?view=room team?view=strat team?view=season ' + await p.evaluate(() => { const w = DP.scenarioWeeks()[0], g = DP.meta.h2h.find((x) => x[0] === w); return (g ? 'race?f=' + encodeURIComponent(DP.encodePicks({ [g.join('|')]: 1 })) + ' ' : '') + 'player/' + DP.E.rosters[DP.E.teams[0]][0].id; })).split(' ')) {
    await p.evaluate((h) => { DP.E.version++; location.hash = '#/' + h; }, h); await p.waitForFunction(() => DP.oddsReady() && !DP.simDue() && document.querySelector('#main .foot'), null, { timeout: 20000 }).catch(() => 0); await idle(200);
    const g = await p.evaluate(() => [window.oneGo.splice(0), document.querySelector('#main').innerText.length]); ok(!g[0].length && g[1] > 400, 'once: ' + h + ' waits for the season odds instead of standing still', g);
  }
  // a page that is on the screen already stays there while they are worked out, and the reader where they were: emptied for it, as for a page just
  // opened, Draft Picks and the Trade Machine went back to their top at the first press after a live roster change
  // (45: Firefox keeps the same text under the eye when what stands above it wraps differently, and moves the page by those lines, one or two of them,
  // and three with the data of 2026-12-27. More than that is right only if the text did stay: `eye` is how far what the reader was on has moved)
  const again = (what, press) => p.evaluate(async ([what, press]) => {
    const wait = (ms) => new Promise((f) => setTimeout(f, ms)), m0 = document.querySelector('#main'); scrollTo(0, 700); await wait(150); const y = scrollY;
    const said = (all) => [...document.querySelectorAll('#main :is(h2, h3, li, tr, p, .hint)')].map((x) => [x.textContent.replace(/\s+/g, ' ').trim().slice(0, 30), x.getBoundingClientRect()]).filter((x) => x[0] && x[1].height && (all || x[1].top > 60 && x[1].top < innerHeight)).map((x) => [x[0], x[1].top]);
    const seen = said(); DP.E.version++; eval(press); await wait(30);
    const mid = [scrollY, document.querySelector('#main') === m0 && !!m0.querySelector('.foot')], t0 = Date.now(); while ((DP.simDue() || document.querySelector('#main') === m0) && Date.now() - t0 < 20000) await wait(30); await wait(300);
    const now = said(1), same = seen.map((a) => { const b = now.filter((x) => x[0] === a[0]); return b.length === 1 ? b[0][1] - a[1] : null; }).filter((d) => d !== null).sort((a, b) => a - b);
    return { what, y, mid, after: scrollY, eye: same.length > 2 ? Math.round(same[same.length >> 1]) : 'nothing to go by', drawn: document.querySelector('#main') !== m0 && !!document.querySelector('#main .foot'), hash: location.hash, toast: getComputedStyle(document.querySelector('#toast')).display };
  }, [what, press]);
  for (const [h, press] of [['picks', 'DP.render()'], ['values', 'DP.renderSoon()'], ['draft', "DP.go('draft', null, { pos: 'D' })"]]) {
    await go(h); await idle(300); const r = await again(h, press), g = await p.evaluate(() => window.oneGo.splice(0)); ok(r.y > 300 && r.mid[0] === r.y && r.mid[1] && (Math.abs(r.after - r.y) < 45 || Math.abs(r.after - r.y) < 200 && Math.abs(r.eye) < 10) && r.drawn && r.toast === 'none' && !g.length, 'once: ' + h + ' stays where it is while the season odds are worked out again', [r, g]);
  }
  // the Trade Machine too when that takes longer than three seconds (a slow phone): a piece taken out of a deal
  const slowDeal = await p.evaluate(() => { const E = DP.E, B = E.teams.find((t) => t !== 'ROO'), a = E.rosters.ROO.slice(0, 2), b = E.rosters[B][0], f = E.simSeason; E.simSeason = window.slowSim = function (o) { const g = o && o.then; return f.call(this, g ? Object.assign({}, o, { then: (r) => setTimeout(() => g(r), 3200) }) : o); }; window.quickSim = f;
    return 'trade?t=ROO,' + encodeURIComponent(B) + '&a=' + encodeURIComponent(a.map((x) => 'p:' + x.id + '>' + B).concat('p:' + b.id + '>ROO').join('|')); });
  await go(slowDeal, '#main [data-rm]'); { const r = await again('trade', "document.querySelector('#main [data-rm]').click()"); ok(r.y > 100 && r.mid[1] && r.after > 60 && r.drawn && await p.evaluate(() => document.querySelectorAll('#main [data-rm]').length) === 2, 'once: a piece taken out of a deal while the odds are worked out: the page stays where it is', r); }
  // what is typed while it waits isn't lost: the page is redrawn once the field is left
  await go('values', '#main input[type=search]'); { const f = p.locator('#main input[type=search]').first(), stands = () => p.evaluate(() => !!(document.querySelector('#main').firstElementChild || {})._was); await p.evaluate(() => { document.querySelector('#main').firstElementChild._was = 1; DP.E.version++; DP.render(); }); await idle(300); await f.click(); await f.pressSequentially('mc', { delay: 40 });
    await p.waitForFunction(() => !DP.simDue(), null, { timeout: 25000 }).catch(() => 0); await idle(800); const v = [await f.inputValue(), await stands()]; await p.evaluate(() => document.activeElement.blur()); await p.waitForFunction(() => !(document.querySelector('#main').firstElementChild || {})._was, null, { timeout: 6000 }).catch(() => 0); await idle(300);
    ok(v[0] === 'mc' && v[1] && !await stands() && await f.inputValue() === 'mc', 'once: what is typed while the season odds are worked out again stays, and the page is redrawn after', v); await f.fill(''); }
  await p.evaluate(() => { DP.E.simSeason = window.quickSim; window.oneGo.splice(0); });
  // a run that breaks off: the page is drawn without it after DP.partWait, not "Working out the season odds…" for good
  await go('rules'); const broke = await p.evaluate(async () => {
    const E = DP.E, f = E.simSeason, was = DP.partWait; DP.partWait = 1200; E.simSeason = function (o) { return (o || {}).then ? undefined : f.apply(this, arguments); }; E.version++; location.hash = '#/picks';
    const t0 = Date.now(); while (!document.querySelector('#main .foot') && Date.now() - t0 < 8000 || location.hash !== '#/picks' || Date.now() - t0 < 500) await new Promise((f) => setTimeout(f, 50));
    const r = [Date.now() - t0, document.querySelector('#main').innerText.length]; E.simSeason = f; DP.partWait = was; E.version++; return r;
  }); ok(broke[0] < 4000 && broke[1] > 400, 'once: a season simulation that breaks off doesn\'t keep a page waiting for good', broke); await go('rules');
  // one with an error in it half way: at once, with the sentence the page has for it (it waited its 25 seconds first)
  const half = await p.evaluate(async () => {
    const E = DP.E, f = E.simSeason; E.simSeason = function (o) { let n = 0; const r = (o || {}).round; return f.call(this, Object.defineProperty(Object.assign({}, o), 'round', { get: () => { if (++n > 900) throw new Error('broken on purpose'); return r; } })); }; E.version++; location.hash = '#/picks';
    const t0 = Date.now(); while (!(document.querySelector('#main .foot') && location.hash === '#/picks' && Date.now() - t0 > 300) && Date.now() - t0 < 12000) await new Promise((f) => setTimeout(f, 50));
    const m = document.querySelector('#main').innerText, r = [Date.now() - t0, (/Something went wrong/.exec(m) || [m.slice(0, 80)])[0]]; E.simSeason = f; E.version++; return r;   // (not in the first line when Fantrax's data is old: that stands above it)
  }); ok(half[0] < 6000 && /Something went wrong/.test(half[1]), 'once: a season simulation with an error half way: the page says so at once', half); await go('rules');
  // Playoff odds, This week's race and the Draft Race say so in one line where the numbers would be, with a button that brings them; the same when nothing is heard of the run at all
  for (const how of ['breaks off', 'never answers']) for (const [r, box, rows] of [['playoffs', '#po-br', '.bracket .bcol'], ['race', '#po-stakes', '#po-stakes tbody tr'], ['picks', how === 'breaks off' ? '#main' : '', '.p-race tbody tr']]) {
    if (!box) continue; await go('rules'); await p.evaluate((how) => { const E = DP.E, f = E.simSeason; window.goodSim = f; window.wasWait = DP.partWait; if (how !== 'breaks off') DP.partWait = 1000;
      E.simSeason = how === 'breaks off' ? function (o) { let n = 0; const r = (o || {}).round; return f.call(this, Object.defineProperty(Object.assign({}, o), 'round', { get: () => { if (++n > 900) throw new Error('broken on purpose'); return r; } })); } : function (o) { return (o || {}).then ? undefined : f.apply(this, arguments); }; E.version++; }, how);
    await p.evaluate((r) => { location.hash = '#/' + r; }, r); await p.waitForSelector(box + ' [data-simagain]', { timeout: 12000 }).catch(() => 0); await idle(200);
    const a = await p.evaluate((box) => ({ say: (document.querySelector(box) || {}).innerText, wait: [...document.querySelectorAll('#main [data-simw]')].length, low: Math.max(0, ...[...document.querySelectorAll('#rc-line, #rc-cheer')].map((e) => e.getBoundingClientRect().height)) }), box);
    await p.evaluate(() => { DP.E.simSeason = window.goodSim; DP.partWait = window.wasWait; const b = document.querySelector('#main [data-simagain]'); if (b) b.click(); }); await p.waitForFunction((q) => document.querySelectorAll(q).length > 3, rows, { timeout: 15000 }).catch(() => 0);
    const b = await p.evaluate((q) => [document.querySelectorAll(q).length, document.querySelectorAll('#main [data-simagain], #main [data-simw]').length], rows); await p.waitForFunction(() => !document.querySelector('#main [data-simw]'), null, { timeout: 15000 }).catch(() => 0);
    ok((r === 'picks' || /^The season simulation (broke off|isn't answering)/.test(a.say || '')) && /Try again/.test(a.say || '') && !a.wait && a.low < 200 && b[0] > 3, 'once: ' + r + ' when the season simulation ' + how + ': one line says so, "Try again" brings the numbers', [a, b]);
  }
  // the two runs with a button of their own: the button can be pressed again
  for (const [r, run, out] of [['deadline', '#pt-go', '#pt-prog'], ['playoffs?n=500', '#s-run', '#s-status']]) {
    await go(r); await p.evaluate(() => { const d = document.querySelector('#po-again'); if (d) d.open = true; }); await p.waitForSelector(run, { state: 'attached' }); await p.waitForFunction(() => !document.querySelector('#main [data-simw]'), null, { timeout: 15000 }).catch(() => 0); await idle(1500);
    const said = await p.evaluate(async ([run, out]) => { const E = DP.E, f = E.simSeason; E.simSeason = function (o) { let n = 0; return f.call(this, Object.defineProperty(Object.assign({}, o), 'round', { get: () => (++n > 5 && n % 2 === 0 ? null : {}) })); };   // (null at its second reading: the error is engine.js's own. In Firefox one thrown in here has another file's name, and the page listens to its own only)
      document.querySelector(run).click(); for (const t0 = Date.now(); Date.now() - t0 < 15000 && !(/broke off/.test((document.querySelector(out) || {}).innerText || '') && !document.querySelector(run).disabled);) await new Promise((r) => setTimeout(r, 100)); E.simSeason = f; return [(document.querySelector(out) || {}).innerText, document.querySelector(run).disabled]; }, [run, out]);
    ok(/broke off/.test(said[0] || '') && !said[1], 'once: ' + run + ' when its simulation breaks off: it says so and can be pressed again', said);
  }
  await go('rules');
  // My Page: a layout kept with the old blocks still has them, under names that say what they show
  await p.evaluate(() => localStorage.setItem('dp_mypage', JSON.stringify({ w: [{ k: 'market' }, { k: 'elo' }] }))); await go('mypage'); await p.reload(); await p.waitForSelector('#main .foot'); await idle(1000); const my = (await T('#main'))[0];
  ok(/Our ranks vs other leagues/.test(my) && /Team ratings from results/.test(my) && !/Market check|Elo ratings/.test(my) && /ADP #\d|nightly update/.test(my), 'once: the two old blocks of My Page', my.slice(0, 300));
  // two tabs: another team picked in one; the other says so, changes nothing by itself, and goes along when asked
  await go('players', '#main input[type=search]'); await p.fill('#main input[type=search]', 'mcd'); const q = await p.context().newPage(), B = await p.evaluate(() => DP.E.teams.find((t) => t !== 'ROO')), pick = async (t) => { await q.evaluate((t) => DP.setTeam(t), t); await idle(500); };
  await q.goto(URL + 'home'); await q.waitForSelector('#main .foot'); await pick(B); const two = () => p.evaluate(() => { const b = document.querySelector('#two-tabs'), r = b && b.getBoundingClientRect(); return { t: DP.state.team, v: document.querySelector('#main input[type=search]').value, say: b ? b.innerText.replace(/\s+/g, ' ') : '', on: !!b && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; }), name = (t) => p.evaluate((t) => DP.U.teamName(t), t);
  await p.waitForSelector('#two-tabs', { timeout: 10000 }).catch(() => 0); let s = await two(); ok(s.t === 'ROO' && s.v === 'mcd' && s.on && s.say.includes('switched to ' + await name(B)) && s.say.includes('still about ' + await name('ROO')), 'once: two tabs: the other one says it, and keeps what was typed', s);
  await p.click('#two-tabs [data-tt=stay]'); s = await two(); ok(s.t === 'ROO' && !s.say && s.v === 'mcd', 'once: two tabs: left alone', s); await pick('ROO'); await pick(B); await p.waitForSelector('#two-tabs', { timeout: 10000 }).catch(() => 0); s = await two(); ok(s.on, 'once: two tabs: the next switch says it again', s);
  await p.click('#two-tabs [data-tt=go]'); await idle(); s = await two(); ok(s.t === B && !s.say, 'once: two tabs: goes along', s); await pick('ROO'); await p.waitForSelector('#two-tabs', { timeout: 10000 }).catch(() => 0); ok((await two()).on, 'once: two tabs: and back'); await pick(B); ok(!(await two()).say, 'once: two tabs: the same team again, nothing to say'); await q.close();
};

// one thing, one answer: the pages are drawn for every team and read as text
PARTS.oneway = async (open) => {
  const p = await open(DESK, 'ROO'); await p.goto(URL + 'home'); await p.waitForSelector('#main .foot');
  await p.evaluate(() => { window.__as = (t, route, q) => { DP.state.team = t; const d = document.createElement('div'); document.body.appendChild(d); DP.pages[route].render(d, { route, q: q || {}, arg: route === 'team' ? t : null }); return d; }; window.__tx = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : ''); });
  const each = async (what, fn) => { const bad = await p.evaluate(async (src) => { const f = eval('(' + src + ')'), out = [], was = DP.state.team; for (const t of DP.E.teams) { const x = await f(t); if (x) out.push(t + ': ' + x); } DP.state.team = was; return out; }, fn.toString()); ok(!bad.length, 'oneway: ' + what, bad); };
  const wi = await p.evaluate(() => DP.E.lockWeek());
  if (wi !== null) await each('the Weekly Matchup starts the Team Hub\'s best lineup, and says what a call-up in it needs', (t) => {
    const E = DP.E, wi = E.lockWeek(), c = DP.lineupChk(t, wi); if (!c || !E.opponent(t, wi)) return '';
    const m = __as(t, 'matchup'), h = __as(t, 'team', { view: 'week' }), who = (e) => [...e.querySelectorAll('.slot')].map((s) => s.querySelector('[data-pid]').dataset.pid);
    const A = who([...m.querySelectorAll('.lineup')][0]).sort().join(), H = [...h.querySelectorAll('#t-lineup > .lineup')].slice(0, 3).map(who).flat().sort().join(), side = m.querySelectorAll('.lineup')[0].parentElement, tx = __tx(side);
    const up = c.opt.lu.F.concat(c.opt.lu.D, c.opt.lu.G).map((x) => x.p).filter((x) => x.fs === 'IR' || x.fs === 'M'); m.remove(); h.remove();
    return A !== H ? 'another lineup' : up.length && !(/Needs .*(activated|called up)/.test(tx) && up.every((x) => tx.indexOf(x.n) >= 0)) ? 'nothing about ' + up.map((x) => x.n) : !up.length && /Needs /.test(tx) ? 'asks for a call-up nobody makes' : '';
  });
  if (wi !== null) await each('Free Agents: a cap space after the moves has what is left with the IR players back beside it', (t) => {
    const E = DP.E, X = DP.pickupData(t, E.lockWeek()); if (!X) return '';
    const d = __as(t, 'pickup'), room = d.querySelector('#pk-room'), tx = __tx(room), top = X.good.filter((r) => r.net >= E.WASH)[0], bad = [], rows = [...d.querySelectorAll('#pk-t tbody tr')]; d.remove();
    if (top && top.ir.back.length && tx.indexOf(DP.U.m(top.ir.low) + ' with IR back') < 0) bad.push('making room: ' + tx.slice(-200));
    if (top && !top.ir.back.length && /with IR back/.test(tx)) bad.push('nobody comes back');
    rows.forEach((r) => { const id = r.querySelector('[data-pid]').dataset.pid, x = X.rows.find((y) => y.p.id === id); if (x && x.ir.back.length && __tx(r).indexOf(DP.U.m(x.ir.low) + ' with IR back') < 0) bad.push(x.p.n); });
    return bad.slice(0, 3).join('; ');
  });
  if (wi !== null) await each('Free Agents: "Side by side" never puts a goalie next to skaters', (t) => {
    const d = __as(t, 'pickup'), a = d.querySelector('#pk-cmp'), L = a ? decodeURIComponent(a.hash.split('ids=')[1]).split(',').map((id) => DP.E.byId[id]) : []; d.remove();
    return L.some((p) => !p.G !== !L[0].G) ? L.map((p) => p.n + ' ' + p.slot).join(', ') : '';
  });
  if (wi !== null) await each('a weak category is the same one on Category Insights, Free Agents, the Trade Deadline and the Team Hub', (t) => {
    const E = DP.E, c = __as(t, 'cats', { view: 'mine' }), f = __as(t, 'fa'), g = __as(t, 'deadline'), h = __as(t, 'team', { view: 'strat' }), R = {}, bad = [];
    const T = [...c.querySelectorAll('table')].find((x) => /Verdict/.test(x.textContent)); [...T.querySelectorAll('tbody tr')].forEach((r) => { R[__tx(r.querySelector('b'))] = +(__tx(r.cells[1]).match(/ (\d+)(st|nd|rd|th)/) || [])[1]; });
    const low = E.CATS.map((x) => x.l).filter((l) => R[l] > E.teams.length / 2).sort((x, y) => R[y] - R[x]), say = [...f.querySelectorAll('.callout')].map(__tx).find((x) => /^Weakest categories/.test(x)) || '', hub = (__tx(h).match(/Projected weaknesses: (.*?)(Giving up|The best lineup)/) || [])[1] || '';
    const read = (s) => [...s.matchAll(/(\S+) \((\d+)(?:st|nd|rd|th)\)/g)].map((m) => [m[1], +m[2]]), F = read(say), H = read(hub);
    if (F.length !== Math.min(5, low.length) || F.concat(H).some((x) => R[x[0]] !== x[1]) || F.some((x) => R[x[0]] < R[low[F.length - 1]])) bad.push('Insights ' + low.map((l) => l + ' ' + R[l]) + ' / Free Agents ' + F.join(' ') + ' / Hub ' + H.join(' '));
    const row = [...g.querySelectorAll('table')].filter((x) => /Weakest cats/.test(x.textContent)).flatMap((x) => { const i = [...x.querySelectorAll('thead th')].findIndex((y) => /Weakest cats/.test(y.textContent)); return [...x.querySelectorAll('tbody tr')].filter((r) => r.textContent.indexOf(DP.U.teamName(t)) >= 0).map((r) => __tx(r.cells[i])); })[0];
    if (row !== undefined && row.split(', ').filter(Boolean).some((l) => !(R[l] > E.teams.length / 2))) bad.push('Trade Deadline ' + row);
    [c, f, g, h].forEach((x) => x.remove()); return bad.join('; ');
  });
  if (await p.evaluate(() => !DP.E.auction.none)) await each('a call that costs more than winning him back says so, whatever kind of call it is, on My calls and on Decisions', (t) => {
    const E = DP.E, a = __as(t, 'offseason'), b = __as(t, 'offseason', { tab: 'dec', team: t }), bad = [], say = /cheaper to win back at the auction/, seen = { a: 0, b: 0 };
    const price = (p) => { const x = E.auctionPrice(p, 1); return E.htdTeam(p) === t ? E.htdPrice(x.mid) : x.mid; }, look = (p, box, cost, where) => { if ((cost - price(p) >= 0.005) !== say.test(__tx(box))) bad.push(where + ' ' + p.n + ' ' + cost + ' / ' + price(p).toFixed(2)); };
    a.querySelectorAll('#pl-calls .aur-call').forEach((r) => { const s = r.querySelector('select'), p = s && E.byId[s.dataset.plan], m = s && /\(★ .*\$([\d.]+)M\)/.exec(s.options[0].textContent); if (!p) return; seen.a++; if (m) look(p, r, +m[1], 'My calls'); else if (say.test(__tx(r))) bad.push('My calls ' + p.n + ': HQ lets him go'); });
    b.querySelectorAll('#os-dec tbody tr').forEach((r) => { const p = E.byId[(r.querySelector('[data-pid]') || { dataset: {} }).dataset.pid], m = /(?:Re-sign \dyr|1-yr ELC ext) @ \$([\d.]+)M/.exec(__tx(r)); if (!p) return; seen.b++; if (m) look(p, r, +m[1], 'Decisions'); });
    b.querySelectorAll('#os-elc tbody tr').forEach((r) => { const p = E.byId[(r.querySelector('[data-pid]') || { dataset: {} }).dataset.pid]; if (p) look(p, r, E.RULES.elcSalary, 'Decisions, ELC'); });
    [a, b].forEach((x) => x.remove()); return bad.concat(!seen.a && E.rosters[t].some((p) => { const d = E.nextDecision(p); return d && d.y === 1; }) ? ['no calls read'] : []).join('; ');
  });
  // what a page says to one team and not to the next (read team by team, December 25, 2026)
  await each('another team\'s Team Hub talks about that team, not to its manager', async (t) => {
    const E = DP.E, me = E.teams.find((x) => x !== t), bad = []; DP.state.team = me;
    for (const view of ['strat', 'season', 'week']) { const d = document.createElement('div'); document.body.appendChild(d); DP.pages.team.render(d, { route: 'team', q: { view }, arg: t });
      const box = () => d.querySelector('#t-strat'), t0 = Date.now(); while (view === 'strat' && !(box() && /Sell candidates|Buy targets|Help for this season/.test(box().textContent)) && Date.now() - t0 < 20000) await new Promise((f) => setTimeout(f, 60));
      const tx = [...d.querySelectorAll('#tj-strat, #tj-season > .hint, #tj-cats > .hint, #tj-usage > .hint, #t-lineup')].map(__tx).join(' '), m = /.{0,60}\b(to|for|of|than) you\b.{0,30}|.{0,40}\byour (best|lineups?|roster|active|Active|IR|window|chance|veterans|streaming|20\d\d).{0,30}/.exec(tx.replace(/IR and Minors slots.*?your choice/g, '')); if (m) bad.push(view + ': ' + m[0]);
      if (view === 'strat' && !/Sell candidates|Buy targets|Help for this season/.test(tx)) bad.push('no strategy read'); d.remove(); }
    return bad.join('; ');
  });
  await each('Decisions: with prospects who need an ELC in the second table, the empty first one doesn\'t say there is nothing to decide', (t) => {
    const d = __as(t, 'offseason', { tab: 'dec', team: t }), one = d.querySelector('#os-dec'), two = d.querySelector('#os-elc'), n = two ? two.querySelectorAll('tbody [data-pid]').length : 0, tx = __tx(one); d.remove();
    return !one ? 'no table' : n && /No contract decisions/.test(tx) ? n + ' graduates under "No contract decisions"' : '';
  });
  await each('Offseason Planner: prospects further out are as old there as on their own page', (t) => {
    const E = DP.E, d = __as(t, 'offseason', { team: t }), L = [...d.querySelectorAll('details')].find((x) => /prospects further out/.test(x.textContent)), bad = [];
    if (L) L.querySelectorAll('li').forEach((li) => { const p = E.byId[(li.querySelector('[data-pid]') || { dataset: {} }).dataset.pid], m = /· (\d+)y ·/.exec(__tx(li)); if (p && m && +m[1] !== Math.floor(DP.U.ageNow(p))) bad.push(p.n + ' ' + m[1]); }); d.remove(); return bad.slice(0, 4).join(', ');
  });
  await each('Category Insights: "They have" lists no place the text above it leaves out', (t) => {
    const d = __as(t, 'cats', { view: 'mine' }), c = [...d.querySelectorAll('.card')].find((x) => /^Best trade partners/.test(__tx(x))), tx = __tx(c), n = +(/they are in the top (\d+)/.exec(tx) || [])[1]; d.remove(); if (!c) return '';
    return !n ? 'no "top N"' : n !== DP.E.partnerFit(t, DP.E.teams.find((x) => x !== t)).strong ? 'top ' + n + ', not the rule\'s' : '';
  });
  await each('Season so far: nobody "1 straight"', (t) => { const d = document.createElement('div'); d.innerHTML = DP.seasonStrip(t); return (/(won|lost) 1 straight/.exec(__tx(d)) || [''])[0]; });
  if (wi !== null) await each('Free Agents: the cap space beside "making room" says which moves are in it', (t) => {
    const d = __as(t, 'pickup'), room = d.querySelector('#pk-room'), tx = __tx(room), n = room ? room.querySelectorAll('ul.list-plain > li').length : 0, m = /so (one|\d+) players? ha(?:s|ve) to go/.exec(tx), go = !m ? 0 : m[1] === 'one' ? 1 : +m[1]; d.remove(); if (!room) return '';
    return !/Cap space now .* with .* signed/.test(tx) ? 'no cap space' : go && n > go && !(/the first (\d+ )?of these moves made/.test(tx)) ? n + ' names for ' + go + ', and not which are counted' : '';
  });
};

PARTS.eyes = async (open) => {
  const p = await open(PHONE, 'ROO'), go = async (r, sel) => { await p.goto(URL + r); await p.waitForSelector(sel, { state: 'attached', timeout: 20000 }); await p.waitForTimeout(150); }, tx = (sel) => p.$eval(sel, (e) => e.innerText.replace(/\s+/g, ' ').trim());
  // Rules, "A week": every category with its name, as text (chips with the name in a tooltip looked like buttons and did nothing)
  await go('rules', '#rl-week'); const R = await p.evaluate(() => { const c = document.querySelector('#rl-week'); return { li: [...c.querySelectorAll('.rl-c li')].map((x) => [x.querySelector('b').textContent, x.textContent.replace(x.querySelector('b').textContent, '').trim(), x.getClientRects().length]), l: DP.E.CATS.map((x) => x.l), chip: c.querySelectorAll('.chip, button').length }; });
  ok(R.li.map((x) => x[0]).sort().join() === R.l.slice().sort().join() && R.li.every((x) => x[1].length > 3 && x[2]) && !R.chip, 'eyes: the rules name every category in full, and nothing there looks like a button and isn\'t one', R);
  // ... and no salary is in two bands of an auction ("$9.0M – $12.5M" over "$12.5M and up")
  const B = await p.evaluate(() => [...document.querySelectorAll('.rl table')].filter((t) => /Winning bid/.test(t.textContent)).map((t) => [...t.querySelectorAll('tbody tr')].map((r) => [...r.cells[0].textContent.matchAll(/\$([\d.]+)M/g)].map((m) => +m[1]))));
  ok(B.length > 1 && B.every((T) => T.every((x, i) => !i || T[i - 1][1] < x[0])), 'eyes: the bands of an auction don\'t share a salary', B);
  // the league's season: the number beside a team has its name, the same one on a phone and a desk, and the note speaks of that
  await go('fixtures', '.sgrid tbody tr'); await p.waitForFunction(() => !/…/.test(document.querySelector('.sgrid tbody').innerText), null, { timeout: 20000 }).catch(() => {});
  const G = await p.evaluate(() => ({ cell: document.querySelector('.sgrid .sgn .ph-only').innerText.replace(/\s+/g, ' '), heads: [...document.querySelectorAll('.sgrid thead th')].map((x) => x.textContent.trim()), main: document.querySelector('#main').textContent }));
  ok(/^\d+-\d+-\d+( · avg\. odds \d+%)?$/.test(G.cell) && G.heads.includes('Avg. odds') && !/"Left"/.test(G.main) && /"Avg\. odds" = /.test(G.main), 'eyes: the average chance beside a team is called that', [G.cell, G.heads.slice(0, 4)]);
  // Compare: the chart starts at another number than the table's WAR when a player has missed games; it says so, with both
  const ids = await p.evaluate(() => { const E = DP.E, x = E.P.filter((q) => q.gm && q.r && q.yWar && q.yWar[0] - q.WAR > 1), y = E.P.filter((q) => q.gm && q.r && q.yWar && Math.abs(q.yWar[0] - q.WAR) <= 0.05); return x.length && y.length ? [x[0].id, y[0].id] : null; });
  if (ids) {
    const both = async (L) => { await go('compare?ids=' + L.map(encodeURIComponent).join(','), '#cmp-vt'); return p.evaluate((id) => { const c = [...document.querySelectorAll('#main .card')].find((x) => /^Dynasty curves/.test(x.innerText.trim())), t = [...document.querySelectorAll('#main table tr')].find((r) => /^WAR \(/.test(r.textContent)); return { hint: c.querySelector('.hint').innerText, war: t.cells[1].textContent, n: DP.U.fmt(DP.E.byId[id].yWar[0], 1), nm: DP.E.byId[id].n }; }, L[0]); };
    const C = await both(ids); ok(C.hint.includes(`${C.nm} ${C.n} here, ${C.war} there`), 'eyes: Compare says why the chart starts elsewhere than the table', C);
    const D = await both([ids[1]]); ok(!/ here, /.test(D.hint), '... only when it does', D);
  }
  // Prospect rankings: another number than the Players list's Dynasty value has another name, on a phone too, and is on the screen
  await go('radar?tab=rank', '#rk tbody tr'); const V = await p.evaluate(() => { const h = [...document.querySelectorAll('#rk thead th')].find((x) => /^Prospect value/.test(x.textContent)), r = h && h.getBoundingClientRect(); return { on: !!r && r.right <= innerWidth - 8, right: r && r.right, say: /It isn't the Dynasty value of the Players list/.test(document.querySelector('#main').innerText), heads: [...document.querySelectorAll('#rk thead th')].map((x) => x.textContent) }; });
  ok(V.on && V.say, 'eyes: the prospects\' own value has its own name, in view', V);
  // a goalie's page: his club's shots and goals against are counted from the nearer end ("30th fewest" of 32 teams)
  const gs = await p.evaluate(() => DP.E.P.filter((x) => x.G && x.gm && x.nt && x.ytd && x.ytd[0] > 8).slice(0, 12).filter((x, i, a) => a.findIndex((y) => y.nt === x.nt) === i).slice(0, 5).map((x) => x.id)), GL = [];
  for (const id of gs) { await go('player/' + encodeURIComponent(id), '#main .gl-team'); await p.waitForFunction((x) => location.hash.includes(encodeURIComponent(x)), id); await p.waitForTimeout(200); GL.push(await p.$eval('#main .gl-team', (e) => e.textContent)); }
  ok(GL.length > 2 && GL.every((s) => { const m = [...s.matchAll(/\((the|(\d+)(?:st|nd|rd|th)) (fewest|most)\)/g)]; return m.length === 2 && m.every((x) => !x[2] || +x[2] <= 17); }), 'eyes: a goalie\'s club, its place from the nearer end', GL);
  // a prospect's page says the same chance to graduate as the Graduation list
  const pid = await p.evaluate(() => { const E = DP.E, x = E.P.find((q) => { const g = q.gm && q.ct === 'MNR' && E.graduation(q); return g && g.status === 'stays MNR' && g.prob > 0.05; }); return x ? [x.id, DP.gradOdds(E.graduation(x))] : null; });
  if (pid) { await go('player/' + encodeURIComponent(pid[0]), '#main .stats'); await p.waitForTimeout(200); const s = await tx('#main .stats'); ok(s.includes('not projected to graduate in ') && s.includes('(' + pid[1] + ' chance)'), 'eyes: a prospect\'s page has the chance to graduate beside it', [pid, s.slice(0, 500)]); }
  // Decisions and the calculator on Contracts & Cap: the same call at the same price, called the same
  const DC = await p.evaluate(() => { const E = DP.E, L = E.P.filter((x) => { const d = x.gm && E.nextDecision(x); return d && d.y === 1 && d.pick; }); return { n: L.length, bad: L.filter((x) => { const d = document.createElement('div'); d.innerHTML = DP.decisionHtml(x); const r = [...d.querySelectorAll('tr')].filter((y) => /site's pick/.test(y.textContent)); return r.length !== 1 || !DP.resignCall(x).label.endsWith('@ ' + r[0].cells[1].textContent); }).map((x) => x.n) }; });
  ok(!DC.bad.length, 'eyes: the calculator and the Offseason Planner make the same call, ' + DC.n + ' players', DC);
  // the change under the playoff odds is the difference of the two numbers beside it ("34%", "41%", "-6 pts")
  await go('home', '#main .foot'); const O = await p.evaluate(async () => {
    const box = document.createElement('div'), out = [], real = DP.getSim, load = DP.loadValues, t = DP.state.team; document.body.appendChild(box);
    for (const [now, then] of [[0.344, 0.4051], [0.355, 0.4049], [0.62, 0.62], [0.5049, 0.4951], [0.499, 0.501]]) {
      DP.getSim = (f) => real((s) => f(s.map((x) => (x.t === t ? Object.assign({}, x, { po: now }) : x)))); DP.loadValues = (f) => f({ ref: [0, 0, 0, 0], dates: [], odds: { [t]: { po: [then], ch: [0.1] } }, teams: {}, p: {} });
      box.innerHTML = ''; DP.pages.team.render(box, { route: 'team', arg: t, q: {} }); await new Promise((f) => setTimeout(f, 400));
      const a = (box.querySelector('#t-po') || {}).textContent, b = (box.querySelector('#t-champ') || {}).innerText || ''; out.push([a, (b.match(/ago.*/) || [''])[0]]);
    }
    DP.getSim = real; DP.loadValues = load; box.remove(); return out; });
  ok(O.every(([a, b]) => { const m = /ago (\d+)%(?: ([+-]?\d+) pts)?/.exec(b); return m && parseInt(a, 10) - +m[1] === +(m[2] || 0); }), 'eyes: the change in the odds is the difference of the two shown', O);
};

(async () => {
  const browser = await chromium.launch(), errs = [];
  const open = async (o, team, more) => {
    const ctx = await browser.newContext(o);
    await ctx.addInitScript(([t, s]) => { try { if (!sessionStorage.getItem('qc')) { sessionStorage.setItem('qc', 1); if (t) localStorage.setItem('dp_team', JSON.stringify(t)); localStorage.setItem('dp_tourSeen', 'true'); Object.keys(s).forEach((k) => localStorage.setItem('dp_' + k, JSON.stringify(s[k]))); } } catch (e) {} }, [team, more || {}]);
    await ctx.route(/^https?:/, (r) => r.abort());   // the build's own data only: no live rosters, no pictures
    const page = await ctx.newPage(); keepsStorage(page, () => { throw new Error('LOST'); });
    page.on('pageerror', (e) => { if (!/^broken on purpose$|\bnull\b.*\bwi\b|\bwi\b.*\bnull\b/.test(e.message)) errs.push(e.message); });   // (the second: 'round' read as null, in each engine's words)
    // (Firefox says only "Error" for an error written there: its message is asked for, to tell the planted one from a real one)
    page.on('console', async (m) => { if (m.type() !== 'error' || /Failed to load resource|net::ERR|^Error: broken on purpose/.test(m.text())) return; const t = /^(Error|JSHandle@error)$/.test(m.text()) ? await m.args()[0].evaluate((e) => String(e && e.message)).catch(() => 'Error') : m.text(); if (t !== 'broken on purpose') errs.push(t); });
    return page;
  };
  for (const k of Object.keys(PARTS)) {
    if (only.length && only.indexOf(k) < 0) continue;
    const t0 = Date.now(), was = [fails, n];
    try { await PARTS[k](open); } catch (e) {
      if (e.message !== 'LOST') ok(false, k + ': stopped', e.message);
      else { [fails, n] = was; process.env.DP_AGAIN = '1'; for (const c of browser.contexts()) await c.close(); try { await PARTS[k](open); } catch (e2) { ok(false, k + ': stopped', e2.message); } delete process.env.DP_AGAIN; }
    }
    for (const c of browser.contexts()) await c.close();
    console.log('     ' + k + ' took ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  }
  ok(!errs.length, 'no page errors', errs.slice(0, 5));
  await browser.close();
  console.log((n - fails) + '/' + n + ' quick checks passed');
  process.exit(fails ? 1 : 0);
})();
