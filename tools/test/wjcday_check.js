// The World Juniors card ("Yesterday at the World Juniors") and its line on the Dashboard on made-up tournament days, the
// clock moved, in a browser:
//   PW_PATH=... node tools/test/wjcday_check.js [day names]      (about three minutes for all)
//   SHOTS=<folder> ...    also saves pictures and prints what each day says        PORT=<n> ... the local port to use
// The days come from tools/test/wjc_fake.py: the real rosters, schedule and nightly publisher, invented games. The site is
// served over http from here, so a file that isn't there is a real 404. Nothing is written to data/ or raw/.
const path = require('path'), cp = require('child_process'), fs = require('fs'), http = require('http');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const ROOT = process.env.DP_ROOT || path.join(__dirname, '..', '..'), SHOTS = process.env.SHOTS;
let fails = 0, n = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + (typeof more === 'string' ? more : JSON.stringify(more)).slice(0, 900)); } };
const W = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/research/wjc.json'), 'utf8')), GD = [...new Set(W.games.concat(W.playoffs).map((g) => g.d))].sort();
const add = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10), Y = W.start.slice(0, 4);
const run = (d) => d + 'T10:17', MORN = [], before = add(W.start, -1), last = GD[GD.length - 1];
for (let d = before; d <= add(last, 2); d = add(d, 1)) MORN.push(d);
const upto = (d) => MORN.filter((x) => x <= d).map(run);

// name: { now: the clock (UTC), runs: the nightly runs so far (the last one built the site), log: another file than theirs (null = none) }
const DAYS = {};
MORN.forEach((d) => { DAYS['morning-' + d] = { now: d + 'T13:00:00Z', runs: upto(d) }; });
const first = 'morning-' + add(W.start, 1);
Object.assign(DAYS, {
  'opening-night': { now: add(W.start, 1) + 'T01:30:00Z', runs: upto(W.start) },                                   // no update since the first game
  'opening-night-update': { now: add(W.start, 1) + 'T02:45:00Z', runs: upto(W.start).concat([add(W.start, 1) + 'T02:40']) },   // one by hand, games still on
  'night-run': { now: add(W.start, 1) + 'T05:45:00Z', runs: upto(W.start).concat([add(W.start, 1) + 'T05:17']) },      // right after midnight Eastern
  'failed-night': { now: add(W.start, 2) + 'T13:00:00Z', runs: upto(add(W.start, 1)) },                              // the update of the third day didn't run
  'after-failed-night': { now: add(W.start, 3) + 'T13:00:00Z', runs: upto(add(W.start, 1)).concat([run(add(W.start, 3))]) },
  'march': { now: (+Y + 1) + '-03-10T13:00:00Z', runs: upto(add(last, 2)) },
});
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, DESK = { viewport: { width: 1360, height: 900 } };
const only = process.argv.slice(2).filter((a) => !/^--/.test(a));

(async () => {
  const py = cp.spawnSync('python3', [path.join(__dirname, 'wjc_fake.py'), JSON.stringify(Object.fromEntries(Object.entries(DAYS).map(([k, v]) => [k, v.runs])))], { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (py.status !== 0) { console.log(py.stderr); process.exit(1); }
  const logs = JSON.parse(py.stdout), good = logs[first], L1 = JSON.parse(good.match(/DP\.wjcLog=(.*);\n$/)[1]), js = (o) => 'window.DP=window.DP||{};\nDP.wjcLog=' + JSON.stringify(o) + ';\n';
  // files that aren't right, on the first morning
  const odd = (f) => { const o = JSON.parse(JSON.stringify(L1)); f(o); return js(o); }, id0 = Object.keys(L1.days[0].s)[0], id1 = Object.keys(L1.days[0].s)[1];
  const BAD = {
    'no-file': null,
    'cut-off': good.slice(0, 900),
    'no-lines-yet': odd((o) => { o.now = { s: {}, g: {} }; o.days = [{ d: W.start, full: true, s: {}, g: {}, fix: {} }]; }),
    'no-days': odd((o) => { o.days = null; }), 'no-totals': odd((o) => { delete o.now; }), 'a-list': js([1, 2]), 'last-years': odd((o) => { o.start = '2025-12-26'; }), 'empty-file': '',
  };
  Object.keys(BAD).forEach((k) => { DAYS[k] = Object.assign({ log: BAD[k] }, DAYS[first]); });
  DAYS['odd-rows'] = Object.assign({ log: odd((o) => { o.days[0].s[id0] = null; o.days[0].s[id1] = { c: 'CAN' }; o.now.s[id1] = 5; o.days[0].s['1'] = { c: 'CAN', l: [1, 1, 0, 1, 0, 0] }; }) }, DAYS[first]);

  // the site as the day's nightly left it: /<day>/index.html
  const asked = {}, TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
  const srv = http.createServer((q, r) => {
    const m = decodeURIComponent(q.url.split('?')[0]).match(/^\/([\w-]+)\/(.*)$/), D = m && DAYS[m[1]], f = m && path.join(ROOT, m[2] || 'index.html');
    const no = () => { r.writeHead(404); r.end(); };
    if (!D || !f.startsWith(path.resolve(ROOT))) return no();
    const send = (b) => { r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); r.end(b); };
    if (m[2] === 'data/wjclog.js') { asked[m[1]] = (asked[m[1]] || 0) + 1; const t = D.log === undefined ? logs[m[1]] : D.log; return t === null ? no() : send(t); }
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return no();
    let b = fs.readFileSync(f);
    if (/^data\/(league|sim)\.js$/.test(m[2])) b = String(b).replace(/"built":"[^"]+"/, '"built":"' + D.runs[D.runs.length - 1] + '"');
    send(b);
  });
  await new Promise((res) => srv.listen(+process.env.PORT || 0, '127.0.0.1', res));
  const BASE = 'http://127.0.0.1:' + srv.address().port + '/', b = await chromium.launch(), said = {};
  const logOf = (day) => { try { const w = {}; new Function('window', 'DP', String(DAYS[day].log === undefined ? logs[day] : DAYS[day].log).replace('window.DP=window.DP||{};', ''))(w, w); return w.wjcLog; } catch (e) { return null; } };
  const open = async (view, day, team, theme) => {
    const c = await b.newContext(Object.assign({ permissions: [], serviceWorkers: 'block' }, view)), page = await c.newPage(), errs = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error' && !(/Failed to load|ERR_/.test(m.text()) && !(m.location().url || BASE).startsWith(BASE))) errs.push(m.text() + ' ' + (m.location().url || '')); });
    await page.clock.setFixedTime(new Date(DAYS[day].now));
    await page.route((u) => !String(u).startsWith(BASE), (r) => (/^(data|blob):/.test(r.request().url()) ? r.continue() : r.abort()));
    await page.addInitScript(([team, theme]) => { try { localStorage.setItem('dp_tourSeen', 'true'); if (team) localStorage.setItem('dp_team', JSON.stringify(team)); if (theme) localStorage.setItem('dp_theme', JSON.stringify(theme)); } catch (e) { /* */ } }, [team, theme]);
    await page.goto(BASE + day + '/index.html#/rules'); await page.waitForFunction(() => window.DP && DP.E && DP.E.P && DP.wjcDay);
    // the totals and scores the build of that night puts in league.js and research.js, so the rest of the page is as it would be
    await page.evaluate(([L, pairs]) => {
      const id = DP.meta.seasonId, put = (p) => {
        const s = L && L.now && L.now.s[p.nhl], g = L && L.now && L.now.g[p.nhl]; if (!Array.isArray(s) && !g) return;
        p.car = (p.car || []).filter((x) => x[1] !== 'WJC-20').concat([s ? [id, 'WJC-20', 'U20', s[1], s[2], s[3], s[4], s[5]] : [id, 'WJC-20', 'U20', g[1], g[2], +(g[4] * 60 / g[7]).toFixed(2), +(1 - g[4] / g[5]).toFixed(3), g[6]]]);
      };
      DP.E.P.forEach(put); ((DP.prospects || {})['draft' + DP.E.Y0] || []).forEach(put); DP.E._pool = null;
      if (!L || !L.day) return;
      const w = DP.research.wjc, all = w.games.concat(w.playoffs), first = w.playoffs[0].d;
      w.playoffs.forEach((g, i) => { if (g.d <= L.day || (g.d > first && L.day >= first && g.d === w.playoffs.map((x) => x.d).filter((d) => d > L.day)[0])) { g.a = pairs[i][0]; g.b = pairs[i][1]; } });
      all.forEach((g, i) => { if (g.d < L.day || (g.d === L.day && L.full)) { g.s = i % 3 ? [2 + i % 4, 1] : [2, 3]; if (i % 3 === 0) g.x = i % 2 ? 'SO' : 'OT'; } });
    }, [logOf(day), [['NOR', 'DEU'], ['CAN', 'SVK'], ['SWE', 'CHE'], ['USA', 'LVA'], ['CZE', 'FIN'], ['CAN', 'SWE'], ['USA', 'CZE'], ['SWE', 'CZE'], ['CAN', 'USA']]]);
    return { page, errs, close: () => c.close() };
  };
  const wjc = async (P) => { await P.evaluate(() => { location.hash = '#/wjc'; }); await P.waitForSelector('#wj-t tbody tr', { state: 'attached' }); await P.waitForTimeout(250); };
  const card = (page) => page.evaluate(() => { const c = document.querySelector('.wjd-c'); if (!c) return '';
    const put = [...c.querySelectorAll('select')].map((x) => { const t = document.createElement('span'); t.textContent = (x.selectedOptions[0] || {}).textContent || ''; x.replaceWith(t); return [t, x]; });
    const t = c.innerText.replace(/\u00a0/g, ' '); put.forEach(([a, b]) => a.replaceWith(b)); return t; });
  const lines = async (P) => { await P.evaluate(() => { location.hash = '#/home'; }); await P.waitForSelector('.yw-todo li'); await P.waitForTimeout(250); return P.$$eval('.yw-todo a[href="#/wjc"]', (a) => a.map((x) => x.innerText.replace(/\s+/g, ' ').replace(/^🌍 ?/, '').trim())); };
  // the team with the most prospects at the tournament, as "me"
  let S = await open(DESK, 'morning-' + before, null), P = S.page;
  const info = await P.evaluate(() => { const n = {}; DP.wjcRows().rows.forEach((r) => { if (r.p.gm && (r.named || r.out)) n[r.p.gm] = (n[r.p.gm] || 0) + 1; }); const t = DP.E.teams.slice().sort((a, b) => (n[b] || 0) - (n[a] || 0)); return { me: t[0], none: t.filter((x) => !n[x])[0] || null }; });
  await S.close();

  for (const day of Object.keys(DAYS)) {
    if (only.length && !only.includes(day)) continue;
    const bad = day in BAD, dark = Object.keys(DAYS).indexOf(day) % 2;
    // phone and computer, each day in dark on one and light on the other; the first morning and the table in all four
    const views = [['desk', DESK, dark ? null : 'light'], ['phone', PHONE, dark ? 'light' : null]].concat(day === first || day === 'morning-' + add(last, 1) ? [['desk', DESK, dark ? 'light' : null], ['phone', PHONE, dark ? null : 'light']] : []);
    for (const [vn, view, theme] of views) {
      const nm = `${day} ${vn} ${theme || 'dark'}`;
      asked[day] = 0; S = await open(view, day, info.me, theme); P = S.page;
      await wjc(P);
      const t = await card(P), wide = () => P.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const el = await P.$('.wjd-c');
      if (SHOTS && el) await el.screenshot({ path: path.join(SHOTS, `${day}-${vn}-${theme || 'dark'}.png`) });
      ok(await wide() <= 0, `${nm}: no sideways scroll`, String(await wide()));
      ok(!/undefined|NaN|null/.test(t), `${nm}: no blanks`, t);
      if (!said[day]) {
        said[day] = { card: t };
        // the changes shown are the log's, and the totals the page's own
        const off = await P.evaluate(() => {
          const D = DP.wjcDay(), out = []; if (!D) return out;
          D.rows.forEach((x) => { const l = DP.wjcLine(x.p); if (!l || !x.tot || l.gp !== x.tot[0] || (l.G ? l.w !== x.tot[1] : l.pts !== x.tot[3])) out.push(x.p.n); });
          DP.wjcTeams(D).forEach((o) => { const s = DP.wjcRows().rows.filter((r) => r.p.gm === o.t && DP.wjcLine(r.p)); const pts = s.reduce((a, r) => { const l = DP.wjcLine(r.p); return a + (l.G ? 0 : l.pts); }, 0); if (s.length !== o.n || pts !== o.pts) out.push(o.t); });
          return out;
        });
        ok(!off.length || day === 'odd-rows', `${day}: totals as on the rest of the page`, off);
        said[day].share = await P.evaluate(() => { const D = DP.wjcDay(); if (!D) return ''; const s = DP.wjcShare(D); return [s.head].concat(s.lines, [s.url]).join('\n'); });
        if (await P.$('#wjd-img')) {
          await P.click('#wjd-img'); await P.waitForSelector('.modal img, #modal img');
          const im = await P.$eval('.modal img, #modal img', (i) => i.src);
          if (SHOTS) fs.writeFileSync(path.join(SHOTS, day + '-share.png'), Buffer.from(im.split(',')[1], 'base64'));
          ok(im.length > 20000, `${day}: a picture for the chat`);
          await P.keyboard.press('Escape');
        }
      }
      const l = await lines(P);
      if (!said[day].home) said[day].home = l;
      ok(await wide() <= 0, `${nm}: no sideways scroll on the Dashboard`, String(await wide()));
      ok(!/undefined|NaN|null/.test(l.join('')), `${nm}: no blanks on the Dashboard`, l);
      if (SHOTS && l.length) await (await P.$('.yw-todo')).screenshot({ path: path.join(SHOTS, `${day}-${vn}-${theme || 'dark'}-home.png`) });
      said[day].asked = asked[day];
      // a file cut off or not there is the only thing the browser itself complains about
      ok(!S.errs.filter((e) => !(day === 'cut-off' && /SyntaxError|Unexpected|Invalid/.test(e)) && !(day === 'no-file' && /404[\s\S]*data\/wjclog\.js/.test(e))).length, `${nm}: no errors`, S.errs);
      await S.close();
    }
    if (SHOTS) console.log('\n==== ' + day + ' (' + DAYS[day].now + ')\n' + said[day].card + '\n---- Dashboard: ' + said[day].home.join('\n                ') + '\n---- share:\n' + said[day].share);
    if (bad) ok(said[day].card === '' && !said[day].home.some((x) => /yesterday/.test(x)), `${day}: nothing shown, the page is as before`, said[day]);
  }
  const has = (d, re, m) => { if (said[d]) ok(re.test(said[d].card), `${d}: ${m}`, said[d].card); }, home = (d, re, m) => { if (said[d]) ok(re.test(said[d].home.join(' | ')), `${d}: ${m}`, said[d].home); };
  const wd = (d, o) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', Object.assign({ timeZone: 'UTC' }, o || { weekday: 'long' })), lg = (d) => wd(d, { weekday: 'long', month: 'long', day: 'numeric' });
  MORN.forEach((d) => {
    const k = 'morning-' + d, prev = GD.filter((x) => x < d).pop(); if (!said[k]) return;
    if (!prev) { ok(said[k].card === '' && !said[k].asked && said[k].home.length === 1, `${k}: no card, the file not even asked for`, said[k]); return; }
    if (d > last) { has(k, /^How our prospects did\s+(Final|Day)[\s\S]*Points/, 'after the final: by team'); return; }
    has(k, new RegExp('^' + (add(prev, 1) === d ? 'Yesterday' : wd(prev)) + ' at the World Juniors\\s+Day[\\s‹]+' + lg(prev)), 'the last day with games');
    has(k, GD.includes(d) ? /Today's games/ : /No games today\. Next: /, 'today\'s games, or the next one');
    ok(said[k].home.filter((x) => /^World Juniors yesterday: /.test(x)).length === (add(prev, 1) === d ? 1 : 0) && said[k].home.length === (add(prev, 1) === d ? 2 : 1), `${k}: yesterday on the Dashboard only on the morning after games`, said[k].home);
  });
  if (said['opening-night']) ok(said['opening-night'].card === '' && !said['opening-night'].asked, 'opening night before the first update: nothing, the file not asked for', said['opening-night']);
  has('opening-night-update', /^Today so far at the World Juniors/, 'an update during the evening');
  home('opening-night-update', /World Juniors today so far: /, 'so far on the Dashboard');
  has('night-run', /^Yesterday at the World Juniors/, 'the update after midnight');
  has('failed-night', new RegExp('^' + wd(W.start) + ' at the World Juniors[\\s\\S]*The lines from [\\w ]+ aren\'t in yet'), 'a failed night says so');
  if (said['failed-night']) ok(said['failed-night'].home.length === 1 && /^World Juniors( today)?: /.test(said['failed-night'].home[0]), 'a failed night: no old news on the Dashboard', said['failed-night'].home);
  has('after-failed-night', /^Dec 27 and 28 at the World Juniors\s+A night's update was missed/, 'two days in one');
  home('morning-' + add(last, 1), /^The World Juniors are over\. Your prospects: \d+ point/, 'one last line');
  if (said['morning-' + add(last, 2)]) ok(!said['morning-' + add(last, 2)].home.length, 'nothing on the Dashboard from the second day after', said['morning-' + add(last, 2)].home);
  has('march', /^How our prospects did/, 'the table stays'); if (said.march) ok(!said.march.home.length, 'march: nothing on the Dashboard', said.march.home);
  has('odd-rows', /^Yesterday at the World Juniors/, 'odd rows are left out, the rest shows');

  if (!only.length) {
    // no team chosen, choosing another day, the copy button, the days against the table
    S = await open(DESK, first, null); P = S.page; await wjc(P);
    let t = await card(P); ok(/The league's best/.test(t) && !/Your/i.test(t.replace(/Where these[\s\S]*/, '')) && !S.errs.length, 'no team chosen: the league\'s best', t);
    await S.close();
    S = await open(DESK, 'morning-' + add(last, 1), info.me); P = S.page; await wjc(P);
    ok((await P.$$eval('#wjd-d option', (o) => o.length)) === GD.length + 1, 'every day can be chosen', String(await P.$$eval('#wjd-d option', (o) => o.map((x) => x.textContent))));
    await P.selectOption('#wjd-d', last); t = await card(P);
    ok(/^Yesterday at the World Juniors\s+Day/.test(t), 'the last day, chosen after the final', t);
    await P.evaluate(() => { DP.U.copy = (x) => { window.__copied = x; }; }); await P.click('#wjd-copy');
    const cp1 = await P.evaluate(() => window.__copied || ''); ok(cp1.startsWith('World Juniors, ' + lg(last) + '\n') && /#\/wjc$/.test(cp1), 'copy as text', cp1);
    const off = await P.evaluate(() => { const D = DP.wjcDay('all'), sum = {}; D.days.forEach((E) => DP.wjcDay(E.d).rows.forEach((x) => { sum[x.p.nhl] = (sum[x.p.nhl] || 0) + (x.G ? 0 : x.l[3]); })); return DP.wjcTeams(D).filter((o) => o.ps.reduce((a, x) => a + (sum[x.p.nhl] || 0), 0) !== o.pts).map((o) => o.t); });
    ok(!off.length, 'the days add up to the table', off);
    await S.close();
    // a team with nobody there: the card without lines of its own, nothing on the Dashboard
    if (info.none) { S = await open(DESK, first, info.none); P = S.page; await wjc(P); t = await card(P); ok(/None of yours has a line/.test(t), 'a team with nobody there', t); ok(!(await lines(P)).length, '... and nothing on its Dashboard'); await S.close(); }
    // page files of different ages (the offline copy): the older World Juniors page or Dashboard without the card's helpers
    S = await open(DESK, first, info.me); P = S.page;
    await P.evaluate(() => { delete DP.WJC; }); await wjc(P); ok(await card(P) === '' && (await lines(P)).length === 1 && !S.errs.length, 'an older World Juniors page beside the new card: as before', S.errs);
    await S.close();
  }
  await b.close(); srv.close();
  if (!n) { console.log('FAIL nothing was checked: no such day (' + only.join(', ') + ')'); process.exit(1); }
  console.log(`${n - fails}/${n} World Juniors day checks passed`);
  process.exit(fails ? 1 : 0);
})();
