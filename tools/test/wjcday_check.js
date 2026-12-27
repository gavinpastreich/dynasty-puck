// The World Juniors card and its line in "What needs me today" on made-up tournament days, the clock moved, in a browser:
//   PW_PATH=... node tools/test/wjcday_check.js            (about a minute)
//   SHOTS=<folder> ...                                     also saves a picture of each day, phone and desktop
//   ... wjcday_check.js scores                             only the scores of the day (wjc.json laid over the nightly's)
// The days come from tools/test/wjc_fake.py: the real rosters, schedule and nightly publisher, invented games.
const path = require('path'), cp = require('child_process'), fs = require('fs');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const ROOT = process.env.DP_ROOT || path.join(__dirname, '..', '..'), URL = 'file://' + path.join(ROOT, 'index.html') + '#/';
let fails = 0, n = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + (typeof more === 'string' ? more : JSON.stringify(more)).slice(0, 700)); } };
const am = (...d) => d.map((x) => x + 'T10:17');
// name: [the clock (UTC), the nightly runs so far]
const M = ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07'];
const upto = (d) => am(...M.filter((x) => x <= d));
const DAYS = {
  'dec25': ['2026-12-25T15:00:00Z', am('2026-12-25')],
  'dec26-morning': ['2026-12-26T15:00:00Z', am('2026-12-25')],
  'dec26-evening': ['2026-12-27T01:30:00Z', am('2026-12-25')],
  'dec26-night': ['2026-12-27T04:20:00Z', am('2026-12-25')],
  'dec26-evening-run': ['2026-12-27T02:45:00Z', ['2026-12-27T02:40']],
  'dec27': ['2026-12-27T13:00:00Z', am('2026-12-27')],
  'dec27-evening': ['2026-12-28T02:00:00Z', am('2026-12-27')],
  'dec28-failed-night': ['2026-12-28T13:00:00Z', am('2026-12-27')],
  'dec29-after-missed-night': ['2026-12-29T13:00:00Z', am('2026-12-27', '2026-12-29')],
  'jan2': ['2027-01-02T13:00:00Z', upto('2027-01-02')],
  'jan5': ['2027-01-05T13:00:00Z', upto('2027-01-05')],
  'jan6': ['2027-01-06T13:00:00Z', upto('2027-01-06')],
  'jan7': ['2027-01-07T13:00:00Z', upto('2027-01-07')],
  'march': ['2027-03-10T13:00:00Z', upto('2027-01-07')],
};
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, DESK = { viewport: { width: 1360, height: 900 } };
const only = process.argv.slice(2).filter((a) => !/^--/.test(a));   // day names from the list above

(async () => {
  const py = cp.spawnSync('python3', [path.join(__dirname, 'wjc_fake.py'), JSON.stringify(Object.fromEntries(Object.entries(DAYS).map(([k, v]) => [k, v[1]])))], { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (py.status !== 0) { console.log(py.stderr); process.exit(1); }
  let feed, hold = null;
  const logs = JSON.parse(py.stdout), b = await chromium.launch(), said = {};
  const open = async (view, day, team, log, theme) => {
    const c = await b.newContext(Object.assign({ permissions: [] }, view)), page = await c.newPage(), errs = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load|net::/.test(m.text())) errs.push(m.text()); });
    await page.clock.setFixedTime(new Date(DAYS[day][0]));
    await page.route(/^https?:/, (r) => r.abort());
    let asked = 0, wj = 0;
    // wjc.json, the day's scores from the live scoreboard's job: `feed` = what the address answers (null = 404, nothing: no connection)
    await page.route(/\/wjc\.json/, async (r) => { wj++; if (hold) await hold; if (feed === undefined) return r.abort(); return r.fulfill({ status: feed === null ? 404 : 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: feed === null ? 'not found' : typeof feed === 'string' ? feed : JSON.stringify(feed) }); });
    await page.route(/data\/wjclog\.js/, (r) => { asked++; return log === null ? r.abort() : r.fulfill({ contentType: 'text/javascript', body: log || logs[day] }); });
    // the totals the build puts in league.js on the same nights (p.car), so the rest of the page is as it would be
    // ... and the tournament as it was before its first game, the site as built by the day's last run: from December 27 on the real data has scores, later the
    // playoff teams, and a build after these evenings, so this check would have been red until it was over
    await page.addInitScript((built) => {
      const D = window.DP = window.DP || {}, on = (k, f) => { let v; Object.defineProperty(D, k, { configurable: true, enumerable: true, get: () => v, set: (x) => { if (x) f(x); v = x; } }); };
      on('meta', (m) => { m.built = built; });
      on('research', (R) => { const W = R.wjc; if (!W) return; (W.games || []).forEach((g) => { delete g.s; delete g.x; }); (W.playoffs || []).forEach((g) => { ['a', 'b', 's', 'x'].forEach((k) => delete g[k]); }); });
    }, DAYS[day][1][DAYS[day][1].length - 1]);
    await page.addInitScript(([team, theme, log]) => {
      try { localStorage.setItem('dp_noTips', '1'); if (theme) localStorage.setItem('dp_theme', JSON.stringify(theme)); } catch (e) { /* */ }
      window.__team = team;
      const w = {}; if (log) new Function('window', log.replace('window.DP=window.DP||{};', 'var DP=window.DP={};') )(w); window.__log = w.DP && w.DP.wjcLog;
    }, [team, theme, log === null ? '' : log || logs[day]]);
    await page.goto(URL + 'rules'); await page.waitForFunction(() => window.DP && DP.E && DP.wjcDay);
    await page.evaluate(() => {
      DP.state.team = window.__team || null;
      const L = window.__log, id = DP.meta.seasonId, put = (p) => {
        const s = L && L.now.s[p.nhl], g = L && L.now.g[p.nhl]; if (!s && !g) return;
        p.car = (p.car || []).filter((x) => x[1] !== 'WJC-20').concat([s ? [id, 'WJC-20', 'U20', s[1], s[2], s[3], s[4], s[5]] : [id, 'WJC-20', 'U20', g[1], g[2], +(g[4] * 60 / g[7]).toFixed(2), +(1 - g[4] / g[5]).toFixed(3), g[6]]]);
      };
      const none = (p) => { if (p.car) p.car = p.car.filter((x) => x[1] !== 'WJC-20' || x[0] !== id); }; DP.E.P.forEach(none); ((DP.prospects || {})['draft' + DP.E.Y0] || []).forEach(none);
      DP.E.P.forEach(put); ((DP.prospects || {})['draft' + DP.E.Y0] || []).forEach(put); DP.E._pool = null;
    });
    return { page, errs, asked: () => asked, wj: () => wj, close: () => c.close() };
  };
  const card = (page) => page.evaluate(() => { const c = document.querySelector('.wjd-c'); if (!c) return '';
    // a dropdown reads as its chosen option (Chrome's innerText lists them all, Safari's and Firefox's none)
    const put = [...c.querySelectorAll('select')].map((x) => { const t = document.createElement('span'); t.textContent = (x.selectedOptions[0] || {}).textContent || ''; x.replaceWith(t); return [t, x]; });
    const t = c.innerText.replace(/\u00a0/g, ' '); put.forEach(([a, b]) => a.replaceWith(b)); return t; });
  // the team with the most prospects at the tournament, as "me"
  let S = await open(DESK, 'jan2', null), P = S.page;
  const info = await P.evaluate(() => { const n = {}; DP.wjcRows().rows.forEach((r) => { if (r.p.gm && r.named) n[r.p.gm] = (n[r.p.gm] || 0) + 1; }); const t = DP.E.teams.slice().sort((a, b) => (n[b] || 0) - (n[a] || 0)); return { me: t[0], none: t.filter((x) => !n[x])[0] || null }; });
  await S.close();

  for (const day of Object.keys(DAYS)) {
    if (only.length && !only.includes(day)) continue;
    for (const [vn, view] of [['desk', DESK], ['phone', PHONE]]) {
      S = await open(view, day, info.me); P = S.page;
      await P.evaluate(() => { location.hash = '#/wjc'; }); await P.waitForSelector('#wj-t tbody tr', { state: 'attached' }); await P.waitForTimeout(150);
      const t = await card(P), wide = await P.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const el = await P.$('.wjd-c');
      if (process.env.SHOTS && el) { await P.evaluate(() => document.querySelectorAll('.toast,#toast').forEach((x) => { x.style.display = 'none'; })); await el.screenshot({ path: path.join(process.env.SHOTS, day + '-' + vn + '.png') }); }
      ok(wide <= 0, `${day} ${vn}: no sideways scroll`, String(wide));
      ok(!/undefined|NaN|null/.test(t), `${day} ${vn}: no blanks`, t);
      if (vn === 'desk') {
        said[day] = { card: t, asked: S.asked(), clock: await P.evaluate(() => { const c = document.querySelector('.countdown'); return c ? c.innerText.replace(/\s+/g, ' ') : ''; }), games: await P.$eval('#wj-games .hint', (x) => x.textContent), rows: await P.evaluate(() => [...document.querySelectorAll('#main .card')].filter((c) => !c.matches('.wjd-c, #wj-games')).map((c) => c.textContent.replace(/\s+/g, ' ')).join(' | ')) };
        // the changes shown are the log's, and the totals the page's own
        const bad = await P.evaluate(() => {
          const D = DP.wjcDay(), out = []; if (!D || !D.L) return out;
          D.rows.forEach((x) => { const l = DP.wjcLine(x.p); if (!l || l.gp !== x.tot[0] || (l.G ? l.w !== x.tot[1] : l.pts !== x.tot[3])) out.push(x.p.n); });
          DP.wjcTeams(D).forEach((o) => { const s = DP.wjcRows().rows.filter((r) => r.p.gm === o.t && DP.wjcLine(r.p)); const pts = s.reduce((a, r) => { const l = DP.wjcLine(r.p); return a + (l.G ? 0 : l.pts); }, 0); if (s.length !== o.n || pts !== o.pts) out.push(o.t); });
          return out;
        });
        ok(!bad.length, `${day}: totals as on the rest of the page`, bad);
        said[day].share = await P.evaluate(() => { const D = DP.wjcDay(); if (!D || !D.days.length) return ''; const s = DP.wjcShare(D); return [s.head].concat(s.lines, [s.url]).join('\n'); });
        if (await P.$('#wjd-img')) {
          await P.click('#wjd-img'); await P.waitForSelector('.modal img');
          const im = await P.$eval('.modal img', (i) => i.src);
          if (process.env.SHOTS) fs.writeFileSync(path.join(process.env.SHOTS, day + '-share.png'), Buffer.from(im.split(',')[1], 'base64'));
          ok(im.length > 20000, `${day}: a picture for the chat`);
          await P.keyboard.press('Escape');
        }
      }
      // the home page's line
      await P.evaluate(() => { location.hash = '#/home'; }); await P.waitForSelector('.needs'); await P.waitForTimeout(200);
      const note = await P.evaluate(() => { const a = document.querySelector('.needs [data-need="wjc"]'); return a ? a.innerText.replace(/\s+/g, ' ').trim() : ''; });
      if (vn === 'desk') said[day].note = note;
      if (process.env.SHOTS && vn === 'phone') { const c = await P.$('.needs'); if (c) await c.screenshot({ path: path.join(process.env.SHOTS, day + '-needs-phone.png') }); }
      ok(!S.errs.length, `${day} ${vn}: no errors`, S.errs);
      await S.close();
    }
    if (process.env.SHOTS) console.log('\n==== ' + day + ' (' + DAYS[day][0] + ')\n' + said[day].card + '\n---- needs: ' + said[day].note + '\n---- share:\n' + said[day].share);
  }
  const has = (d, re, m) => { if (said[d]) ok(re.test(said[d].card), `${d}: ${m}`, said[d].card); }, note = (d, re, m) => { if (said[d]) ok(re.test(said[d].note), `${d}: ${m}`, said[d].note); };
  if (said.dec25) ok(said.dec25.card === '' && said.dec25.asked === 0, 'the day before: no card, the file not even asked for');
  note('dec25', /^World Juniors tomorrow: /, 'the countdown');
  if (said.dec25) ok(/^1 day /i.test(said.dec25.clock), 'dec25: the page counts the day', said.dec25.clock);
  if (said['dec26-morning']) ok(/^Today \d+(:\d\d)? [ap]\.m\. ET /i.test(said['dec26-morning'].clock), 'the morning of the first day: today, and the hour of the first game, not "0 days"', said['dec26-morning'].clock);
  if (said['dec26-evening']) ok(!said['dec26-evening'].clock, 'no countdown once they are playing', said['dec26-evening'].clock);
  has('dec26-evening', /^The World Juniors are on\s+Their goals and assists come in overnight\.[\s\S]*Today's games/, 'opening night before the first update');
  note('dec26-evening', /^World Juniors today: /, 'today\'s games');
  // (11:20 PM Eastern: the last game counts as played on the card, so nothing else says "Today 8:30" any more)
  note('dec26-night', /^World Juniors today: (.*vs \S+ played \()+/, 'today\'s games are over'); if (said['dec26-night']) ok(!/p\.m\./.test(said['dec26-night'].note) && !/Today \d/.test(said['dec26-night'].rows) && /(Sun|Mon) \d/.test(said['dec26-night'].rows), 'dec26-night: each prospect\'s next game is the next one', said['dec26-night'].rows.slice(0, 500));
  if (said['dec26-evening']) ok(/On now vs/.test(said['dec26-evening'].rows), 'dec26-evening: a game being played says so', said['dec26-evening'].rows.slice(0, 500));
  has('dec26-evening-run', /^Today so far at the World Juniors/, 'an update during the evening');
  has('dec27-evening', /^Yesterday at the World Juniors[\s\S]*Today's games(?![\s\S]*come in overnight)/, 'the second evening: yesterday\'s lines, and nothing said of today\'s goals while no score is in');
  has('dec27', /^Yesterday at the World Juniors\s+Day[\s‹]+Saturday, December 26[\s\S]*Your prospects[\s\S]*Today's games/, 'the first morning');
  note('dec27', /^World Juniors yesterday: .*Today: /, 'yesterday and today');
  has('dec28-failed-night', /^Saturday at the World Juniors[\s\S]*The lines from Dec 27 aren't in yet/, 'a failed night says so');
  note('dec28-failed-night', /^World Juniors: |^World Juniors today: /, 'no old news on the home page');
  has('dec29-after-missed-night', /^Dec 27 and 28 at the World Juniors\s+A night's update was missed/, 'two days in one');
  has('jan2', /^Thursday at the World Juniors\s+Day[\s‹]+Thursday, December 31[\s\S]*Quarterfinal/, 'after a day off: the last day with games, and the quarterfinals');
  for (const [d, re, no] of [['dec27', /pairings aren't set until the group stage ends/, /night after/], ['jan2', /pairings come in the night after they are set/, /aren't set until/], ['jan6', /as NHL\.com lists them/, /aren't set until|night after/]]) if (said[d]) ok(re.test(said[d].games) && !no.test(said[d].games), `${d}: the games card on the playoff pairings`, said[d].games);
  has('jan5', /^Yesterday at the World Juniors\s+Day[\s‹]+Monday, January 4[\s\S]*Championship game/, 'the morning of the final');
  has('jan6', /^How our prospects did[\s\S]*Points/, 'after the final: by team');
  note('jan6', /^The World Juniors are over\. Your prospects: \d+ point/, 'one last line');
  has('march', /^How our prospects did/, 'the table stays');
  if (said.jan7) ok(!said.jan7.note && (!said.march || !said.march.note), 'nothing on the home page from the second day after');

  if (!only.length) {
    // no team chosen, a file that isn't there, choosing another day, the copy button
    S = await open(DESK, 'dec27', null); P = S.page;
    await P.evaluate(() => { location.hash = '#/wjc'; }); await P.waitForSelector('.wjd-c');
    let t = await card(P); ok(/The league's best/.test(t) && !/Your/i.test(t.replace(/Where these[\s\S]*/, '')), 'no team chosen: the league\'s best', t);
    await S.close();
    S = await open(PHONE, 'dec27', info.me, null); P = S.page;
    await P.evaluate(() => { location.hash = '#/wjc'; }); await P.waitForSelector('.wjd-c');
    t = await card(P); ok(/^The World Juniors are on\s+The first lines, from Dec 26, aren't in yet/.test(t) && !S.errs.length, 'the file missing: says so, no error', t);
    await S.close();
    S = await open(DESK, 'jan6', info.me); P = S.page;
    await P.evaluate(() => { location.hash = '#/wjc'; }); await P.waitForSelector('#wjd-d');
    ok((await P.$$eval('#wjd-d option', (o) => o.length)) === await P.evaluate(() => { const W = DP.wjcRows().W; return new Set(W.games.concat(W.playoffs).map((g) => g.d)).size + 1; }), 'every day can be chosen', String(await P.$$eval('#wjd-d option', (o) => o.map((x) => x.textContent))));
    await P.selectOption('#wjd-d', '2027-01-05'); t = await card(P);
    ok(/^Yesterday at the World Juniors\s+Day[\s\S]*Championship game|^Yesterday at the World Juniors\s+Day/.test(t), 'the last day, chosen after the final', t);
    await P.evaluate(() => { DP.U.copy = (x) => { window.__copied = x; }; }); await P.click('#wjd-copy');
    ok(/^World Juniors, Tuesday, January 5\n[\s\S]*#\/wjc$/.test(await P.evaluate(() => window.__copied || '')), 'copy as text');
    // a score that comes in draws the page again: the day somebody reads stays, until the page is opened anew
    const val = () => P.$eval('#wjd-d', (e) => e.value); await P.evaluate(() => { document.activeElement.blur(); document.querySelector('#wj-day')._was = 1; DP.renderSoon(); }); await P.waitForFunction(() => { const e = document.querySelector('#wj-day'); return e && !e._was && e.querySelector('#wjd-d'); }, null, { timeout: 15000 });
    const kept = await val(); await P.evaluate(() => { location.hash = '#/rules'; }); await P.waitForFunction(() => !document.querySelector('#wj-day')); await P.evaluate(() => { location.hash = '#/wjc'; }); await P.waitForSelector('#wjd-d'); const anew = await val();
    ok(kept === '2027-01-05' && anew === 'all', 'the day chosen stays when a score comes in, and is the newest again when the page is opened anew', kept + ', ' + anew);
    // every day's rows of every player add up to the table
    const off = await P.evaluate(() => { const D = DP.wjcDay('all'), sum = {}; D.days.forEach((E) => DP.wjcDay(E.d).rows.forEach((x) => { sum[x.p.nhl] = (sum[x.p.nhl] || 0) + (x.G ? 0 : x.l[3]); })); return DP.wjcTeams(D).filter((o) => o.ps.reduce((a, x) => a + (sum[x.p.nhl] || 0), 0) !== o.pts).map((o) => o.t); });
    ok(!off.length, 'the days add up to the table', off);
    await S.close();
    // the playoff pairings filled in by hand (wjc.json "a" and "b"): countries and your players, on the page and the home page
    S = await open(PHONE, 'jan2', info.me); P = S.page;
    await P.evaluate(() => { const W = DP.wjcRows().W, c = DP.wjcRows().rows.find((r) => r.p.gm === DP.state.team && r.named).named; W.playoffs[1].a = c; W.playoffs[1].b = c === 'FIN' ? 'SWE' : 'FIN'; location.hash = '#/wjc'; });
    await P.waitForSelector('.wjd-g'); t = await P.$eval('.wjd-g', (x) => x.innerText);
    ok(/1\sp\.m\.\sET\s+\S+ [\w ]+ vs \S+ [\w ]+\s+Yours: /.test(t) && /Quarterfinal 2/.test(t), 'a playoff game with its countries', t);
    const wt = await P.evaluate(() => DP.wjcTodo(DP.state.team)[2].replace(/<[^>]+>/g, ''));
    ok(/^World Juniors today: \S+ vs \S+ 1\sp\.m\.\sET \(/.test(wt), '... and on the home page', wt);
    await S.close();
    // a team with nobody there
    if (info.none) { S = await open(DESK, 'dec27', info.none); P = S.page; await P.evaluate(() => { location.hash = '#/wjc'; }); await P.waitForSelector('.wjd-c'); t = await card(P); ok(/None of yours has a line/.test(t), 'a team with nobody there', t); await S.close(); }
  }
  if (!only.length || only.includes('scores')) {
    // ---------------------------------------------------------------- the scores of the day (wjc.json)
    const W0 = await (async () => { S = await open(DESK, 'dec25', null); const w = await S.page.evaluate(() => JSON.parse(JSON.stringify(DP.wjcOf()))); await S.close(); return w; })();
    // invented scores for the real schedule: all games started two hours before `at`
    const file = (at, more) => { const R = { at, start: W0.start, src: 'x', games: {}, playoffs: {} }; W0.games.forEach((g, i) => { if (Date.parse(g.d + 'T' + g.t + ':00-05:00') + 72e5 <= Date.parse(at)) R.games[[g.d, g.a, g.b].join(' ')] = i % 3 === 1 ? { s: [3, 2], x: 'OT' } : { s: [i % 4, 5] }; }); return Object.assign(R, more); };
    const words = (page) => page.evaluate(() => document.querySelector('#main').innerText.replace(/[\u00a0\s]+/g, ' '));
    const wjc = async (day, f, o) => {
      feed = f; const s = await open((o || {}).view || DESK, day, info.me); if ((o || {}).before) await s.page.evaluate(o.before);
      await s.page.evaluate(() => { location.hash = '#/wjc'; }); await s.page.waitForSelector('#wj-t tbody tr', { state: 'attached' }); await s.page.waitForTimeout(500);
      await s.page.waitForFunction(() => !document.querySelector('#main')._soon, null, { timeout: 6000 }).catch(() => 0); await s.page.waitForTimeout(400); return s;   // (_soon: about to be drawn again with the scores)
    };
    const plain = {}; for (const d of ['dec26-evening', 'dec27-evening']) { S = await wjc(d); plain[d] = await words(S.page); ok(S.wj() === 1 && !S.errs.length, `${d}: no connection: asked once, no error`, [S.wj(), S.errs]); await S.close(); }
    for (const [vn, view] of [['desk', DESK], ['phone', PHONE]]) {
      S = await wjc('dec26-evening', file('2026-12-27T01:15:00Z'), { view }); P = S.page; let t = await card(P), all = await words(P);
      if (process.env.SHOTS) await P.screenshot({ path: path.join(process.env.SHOTS, 'scores-dec26-' + vn + '.png'), fullPage: true });
      ok(/^The World Juniors are on\s+Their goals and assists come in overnight\.[\s\S]*Today's games/.test(t) && (t.match(/\d–\d/g) || []).length === 3, `scores, first evening, ${vn}: three games with their score, the lines still to come`, t);
      ok(/last new one: Dec 26, 8:15\sPM\sET/.test(await P.$eval('.wjd-c', (x) => x.textContent)), `scores, ${vn}: how fresh they are, in the small print`);
      ok(/\(OT\)/.test(t) && !/undefined|NaN|null/.test(all) && /3 points? · 1 GP/.test(all), `scores, ${vn}: the group standings count them`, all.slice(0, 900));
      ok(await P.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth) && S.wj() === 1 && !S.errs.length, `scores, ${vn}: no sideways scroll, one request, no error`, [S.wj(), S.errs]);
      // the Dashboard's line: the score as soon as it is there, also two hours after the start, when a game without one is still "on now"
      const line = await P.evaluate((me) => { const was = DP.nowOverride, g = DP.wjcOf().games[2], s = g.s, say = () => DP.wjcTodo(me)[2].replace(/<[^>]*>/g, '').replace(/[\u00a0 ]+/g, ' '), F = DP.WJC.flag; DP.nowOverride = new Date(+DP.wjcAt(g) + 125 * 6e4).toISOString(); const w = say(); delete g.s; const o = say(); g.s = s; DP.nowOverride = was; return [w, o, `${F[g.a]} ${s.join('–')} ${F[g.b]} (`, `${F[g.a]} vs ${F[g.b]} on now (`]; }, info.me);
      ok(line[0].includes(line[2]) && !/on now|played/.test(line[0]) && / \d–\d \S+ OT \(/.test(line[0]) && line[1].includes(line[3]), `scores, ${vn}: the Dashboard's line has them, not "on now"`, line);
      await S.close();
      S = await wjc('dec27-evening', file('2026-12-28T01:40:00Z'), { view }); P = S.page; t = await card(P); all = await words(P);
      if (process.env.SHOTS) await P.screenshot({ path: path.join(process.env.SHOTS, 'scores-dec27-' + vn + '.png'), fullPage: true });
      const list = (await P.$$eval('.wjd-s li', (x) => x.length)), sh = await P.evaluate(() => DP.wjcShare(DP.wjcDay()).lines.join('\n'));
      ok(/^Yesterday at the World Juniors/.test(t) && list === 4 && /Today's games[\s\S]*Today's goals and assists come in overnight\./.test(t) && (t.match(/\d–\d/g) || []).length === 7, `scores, second evening, ${vn}: yesterday's four, today's three under today, and its goals still to come`, t);
      ok((sh.match(/^[A-Z][A-Za-z ]+ \d, [A-Z][A-Za-z ]+ \d/gm) || []).length === 4, `scores, ${vn}: the text for the chat has yesterday's only`, sh);
      await P.evaluate(() => { location.hash = '#/home'; }); await P.waitForSelector('.needs'); await P.waitForTimeout(200);
      const nt = await P.evaluate(() => { const a = document.querySelector('.needs [data-need="wjc"]'); return a ? a.innerText.replace(/\s+/g, ' ').trim() : ''; });
      ok(/^World Juniors yesterday: /.test(nt), `scores, ${vn}: the home page's line is still about yesterday`, nt); await S.close();
    }
    // an update that ran during the evening: today's lines so far, and a later score doesn't make them look complete
    S = await wjc('dec26-evening-run', file('2026-12-27T02:42:00Z')); let t = await card(S.page);
    ok(/^Today so far at the World Juniors/.test(t) && /The rest of today's goals and assists come in overnight/.test(t) && (t.match(/\d–\d/g) || []).length === 3, 'scores: "today so far" stays that, each score once', t); await S.close();
    // files that change nothing
    const good = file('2026-12-27T01:15:00Z'), odd = (f) => { const x = JSON.parse(JSON.stringify(good)); f(x); return x; };
    const NOTHING = { 'not there': null, 'half a file': JSON.stringify(good).slice(0, -20), 'a web page': '<!DOCTYPE html><p>503', 'empty': '', 'null': 'null', 'a list': [], 'last year\'s': odd((x) => { x.start = '2025-12-26'; }), 'older than the nightly': odd((x) => { x.at = '2026-12-25T03:00:00Z'; }),
      'without a time': odd((x) => { delete x.at; }), 'without games': { at: good.at, start: good.start, games: null }, 'slips for scores': odd((x) => { Object.keys(x.games).forEach((k, i) => { x.games[k] = [{ s: [2, 2] }, { s: ['<b>3', 1] }, { s: [99, 1] }][i % 3]; }); x.playoffs = { 'Quarterfinal 1': { a: '<b>', b: 'CAN' }, 'Quarterfinal 2': 5 }; }) };
    for (const k of Object.keys(NOTHING)) { S = await wjc('dec26-evening', NOTHING[k]); const w = await words(S.page); ok(w === plain['dec26-evening'] && S.wj() === 1 && !S.errs.length, `scores: a file ${k}: the page as the nightly has it`, [w.length, plain['dec26-evening'].length, S.errs]); await S.close(); }
    // nothing it could have: not asked for. Nor by the other pages
    feed = good;
    for (const [d, m] of [['dec25', 'the day before'], ['dec26-morning', 'before the first game'], ['march', 'in March']]) { S = await wjc(d, good); ok(S.wj() === 0, `scores: ${m}: not asked for`); await S.close(); }
    S = await wjc('dec27', good, { before: () => { DP.wjcOf().games.forEach((g) => { if (g.d === '2026-12-26') g.s = [1, 0]; }); } }); ok(S.wj() === 0 && (await words(S.page)).indexOf('5–') < 0, 'scores: the nightly has them all: not asked for'); await S.close();
    S = await open(DESK, 'dec26-evening', info.me); for (const r of ['home', 'team', 'radar', 'live']) { await S.page.evaluate((x) => { location.hash = '#/' + x; }, r); await S.page.waitForTimeout(700); } ok(S.wj() === 0, 'scores: the other pages don\'t ask', String(S.wj())); await S.close();
    // the page left open: a new score comes in by itself; a page opened meanwhile isn't touched, and Back has the scores
    S = await wjc('dec26-evening', null); P = S.page; feed = good; await P.evaluate(() => { DP.wjcLive.asked = 0; document.dispatchEvent(new Event('visibilitychange')); }); await P.waitForTimeout(600);
    ok(((await card(P)).match(/\d–\d/g) || []).length === 3 && S.wj() === 2, 'scores: the page left open shows them once they are there', await card(P)); await S.close();
    // and leaves the day somebody has chosen
    S = await wjc('jan2', null); P = S.page; await P.waitForSelector('#wjd-d'); await P.selectOption('#wjd-d', { index: 2 }); await P.waitForTimeout(300); const day = () => P.evaluate(() => [document.querySelector('#wjd-d').value, document.querySelector('.wjd-c h2').textContent, !!document.querySelector('#main h1[data-old]')].join()), d1 = await day(); feed = file('2027-01-02T12:30:00Z'); await P.evaluate(() => { document.activeElement.blur(); document.querySelector('#main h1').setAttribute('data-old', 1); DP.wjcLive.asked = 0; document.dispatchEvent(new Event('visibilitychange')); }); await P.waitForFunction(() => !document.querySelector('#main h1[data-old]'), null, { timeout: 8000 }).catch(() => 0); await P.waitForTimeout(400);
    ok(d1 === await day() && /false$/.test(d1), 'scores: they come in while an earlier day is open: that day stays', [d1, await day()]); await S.close();
    let go; hold = new Promise((r) => { go = r; }); S = await wjc('dec26-evening', good); P = S.page; await P.evaluate(() => { location.hash = '#/rules'; document.querySelector('#main').innerHTML; }); await P.waitForTimeout(400); await P.evaluate(() => { document.querySelector('#main').dataset.same = '1'; }); go(); hold = null; await P.waitForTimeout(600);
    const same = await P.evaluate(() => document.querySelector('#main').dataset.same); await P.goBack(); await P.waitForSelector('.wjd-g'); await P.waitForTimeout(300);
    ok(same === '1' && ((await card(P)).match(/\d–\d/g) || []).length === 3, 'scores: they come in while another page is open: that one stays, Back has them', [same, await card(P)]); await S.close();
    // newest wins; countries typed in by hand stay, the pairings NHL.com has come in
    S = await open(DESK, 'jan2', info.me); const lay = await S.page.evaluate(([R0]) => {
      const W = DP.wjcOf(), was = JSON.stringify(W), built = DP.meta.built, go = (set, R) => { const w = JSON.parse(was); set(w); DP.research.wjc = w; const c = DP.wjcLive.lay(Object.assign({ at: '2027-01-02T12:00Z', start: w.start }, R)); return [c, w]; }, k = [W.games[0].d, W.games[0].a, W.games[0].b].join(' '), q = (w) => w.playoffs.filter((g) => g.g === 'Quarterfinal 1')[0];
      const out = {}, QF = (x) => ({ playoffs: { 'Quarterfinal 1': x } });
      DP.meta.built = '2027-01-02T10:00';
      out.newer = go((w) => { w.games[0].s = [1, 2]; w.games[0].x = 'SO'; }, { games: { [k]: { s: [1, 3] } } })[1].games[0];
      out.older = go((w) => { w.games[0].s = [1, 2]; }, { at: '2027-01-02T09:00Z', games: { [k]: { s: [1, 3] } } })[1].games[0].s;
      out.justBefore = go(() => {}, { at: '2027-01-02T09:45Z', games: { [k]: { s: [1, 3] } } })[1].games[0].s;
      out.same = go((w) => { w.games[0].s = [1, 3]; }, { games: { [k]: { s: [1, 3] } } })[0];
      out.pair = q(go(() => {}, QF({ a: 'SWE', b: 'LVA', t: '14:00' }))[1]);
      out.typed = q(go((w) => { Object.assign(q(w), { a: 'CAN', b: 'CHE' }); }, QF({ a: 'SWE', b: 'LVA', s: [4, 1] }))[1]);
      out.turned = q(go((w) => { Object.assign(q(w), { a: 'LVA', b: 'SWE' }); }, QF({ a: 'SWE', b: 'LVA', s: [4, 1], x: 'OT' }))[1]);
      DP.meta.built = built; DP.research.wjc = W; return out;
    }, [null]);
    ok(lay.newer.s.join() === '1,3' && !lay.newer.x && lay.older.join() === '1,2' && lay.justBefore.join() === '1,3' && lay.same === false, 'scores: the newer one wins', lay);
    ok(lay.pair.a === 'SWE' && lay.pair.b === 'LVA' && lay.pair.t === '14:00' && !lay.pair.s && lay.typed.a === 'CAN' && !lay.typed.s && lay.turned.a === 'LVA' && lay.turned.s.join() === '1,4' && lay.turned.x === 'OT', 'scores: pairings; countries typed in by hand win', lay); await S.close();
  }
  await b.close();
  if (!n) { console.log('FAIL nothing was checked: no such day (' + only.join(', ') + ')'); process.exit(1); }
  console.log(`${n - fails}/${n} World Juniors day checks passed`);
  process.exit(fails ? 1 : 0);
})();
