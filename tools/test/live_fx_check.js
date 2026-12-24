// The site's live Fantrax sync reads fx.json (published next to score.json by the live scoreboard job, which holds the
// Fantrax API key) and never calls Fantrax itself. Cases: no key yet (no request), no fx.json, one no newer than the nightly build, one for a
// lock that has passed, and a fresh one with a trade in it. Needs Playwright and the site served locally:
//   python3 -m http.server 8879 --bind 127.0.0.1 &   node tools/test/live_fx_check.js
const { chromium } = require('playwright');
const BASE = process.env.DP_BASE || 'http://127.0.0.1:8879/';
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const fantrax = [], errs = [];
  await ctx.route('https://www.fantrax.com/**', (r) => { fantrax.push(r.request().url()); r.abort(); });
  await ctx.route('https://api.github.com/**', (r) => r.abort());
  let fx = null, delay = 0; // what the fx.json address answers (null = 404), and after how long
  await ctx.route('https://raw.githubusercontent.com/**', async (r) => {
    const u = r.request().url();
    if (delay && /\/fx\.json(\?|$)/.test(u)) await new Promise((res) => setTimeout(res, delay));
    if (/\/fx\.json(\?|$)/.test(u)) return fx ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fx) }) : r.fulfill({ status: 404, body: '404: Not Found' });
    return r.fulfill({ status: 404, body: '404: Not Found' });
  });
  // the nightly build says whether it read Fantrax with the key (DP.league.fantrax.keyed): without, the page doesn't ask
  let keyed = false, fxAsks = 0;
  await ctx.route('**/data/league.js*', async (r) => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()) + '\n;DP.league.fantrax.keyed = ' + keyed + ';' }); });
  ctx.on('request', (q) => { if (/\/fx\.json(\?|$)/.test(q.url())) fxAsks++; });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(e.message));
  let visit = 0; // a new query each time: going to the same address with only a # doesn't reload the page
  const load = async () => {
    await page.goto(BASE + '?v=' + (++visit) + '#/home'); await page.waitForFunction(() => window.DP && DP.live && ['ok', 'nightly', 'fail', 'off'].indexOf(DP.live.state) >= 0, null, { timeout: 15000 });
    return page.evaluate(() => ({ state: DP.live.state, why: DP.live.why, changes: DP.live.changes.length, chip: (document.querySelector('#livebtn .lt') || {}).textContent, stale: DP.U.fxStale() }));
  };

  // 0. no Fantrax key yet: the page doesn't ask for fx.json (it could only answer 404, a console error on every visit)
  let r = await load();
  const p0 = await page.evaluate(() => { document.querySelector('#livebtn').click(); return (document.querySelector('.modal') || document.body).innerText; });
  // the chip says "Nightly", or the day of the Fantrax copy ("Fantrax Dec 15") once that copy is over 30 hours old
  const nightlyChip = (r) => r.stale ? /^Fantrax [A-Z][a-z]{2} \d{1,2}$/.test(r.chip) : r.chip === 'Nightly';
  ok(r.state === 'nightly' && r.why === 'nokey' && nightlyChip(r) && fxAsks === 0, `no key: no fx.json request, stays on the nightly data (${JSON.stringify(r)}, ${fxAsks} requests)`);
  ok(/Live reads start once the league's Fantrax key is in place/.test(p0), 'no key: the panel says live reads start with the key (' + (p0.match(/Showing[^\n]*/) || [''])[0].slice(0, 160) + ')');
  await page.keyboard.press('Escape');

  // 1. read with the key, nothing published yet
  keyed = true;
  r = await load();
  ok(r.state === 'nightly' && r.why === 'none' && nightlyChip(r) && fxAsks > 0, `no fx.json: stays on the nightly data (${JSON.stringify(r)})`);

  // the league as the nightly build has it, in Fantrax's roster shape
  const base = await page.evaluate(() => {
    const FX = DP.league.fantrax, tid = {}, SL = { A: 'ACTIVE', R: 'RESERVE', M: 'MINORS', IR: 'INJURED_RESERVE' }, ros = {};
    Object.keys(FX.teamIds).forEach((k) => { tid[FX.teamIds[k]] = k; });
    DP.players.forEach((p) => {
      if (!p.gm || !tid[p.gm]) return;
      const t = ros[tid[p.gm]] = ros[tid[p.gm]] || { teamName: '', rosterItems: [] };
      t.rosterItems.push({ id: String(p.id).replace(/\*/g, ''), position: p.pos, status: SL[p.fs] || 'RESERVE', salary: p.sal, contract: { name: p.ct } });
    });
    const lw = DP.E.lockWeek();
    return { rosters: ros, period: lw === null ? DP.E.NW : lw + 1, fetched: FX.fetched, teamIds: FX.teamIds };
  });
  const tids = Object.keys(base.rosters);
  const mover = base.rosters[tids[0]].rosterItems[0];

  // 2. a file no newer than the nightly build
  fx = { at: new Date(Date.parse(base.fetched) - 3600e3).toISOString(), period: base.period, rosters: base.rosters, standings: null };
  r = await load();
  ok(r.state === 'nightly' && r.why === 'older' && r.changes === 0, `fx.json older than the build: ignored (${JSON.stringify(r)})`);

  // 3. a fresh file for a lock that has passed since
  fx = { at: new Date().toISOString(), period: base.period - 1, rosters: base.rosters, standings: null };
  r = await load();
  ok(r.state === 'nightly' && r.why === 'period', `fx.json for the previous lock: ignored (${JSON.stringify(r)})`);

  // 4. a fresh file with one trade in it: applied, the chip says Live
  const moved = JSON.parse(JSON.stringify(base.rosters));
  moved[tids[0]].rosterItems = moved[tids[0]].rosterItems.slice(1);
  moved[tids[1]].rosterItems.push(mover);
  fx = { at: new Date().toISOString(), period: base.period, rosters: moved, standings: null };
  r = await load();
  const who = await page.evaluate((id) => { const p = DP.players.find((x) => x.id === '*' + id + '*'); return p && p.gm; }, mover.id);
  ok(r.state === 'ok' && r.chip === 'Live' && r.changes === 1 && who === base.teamIds[tids[1]], `fresh fx.json: the trade is applied (${JSON.stringify(r)}, now with ${who})`);
  const panel = await page.evaluate(() => { document.querySelector('#livebtn').click(); return (document.querySelector('.modal') || document.body).innerText; });
  ok(/As Fantrax had them at/.test(panel) && /1 change since the nightly build/.test(panel), 'the panel says when Fantrax had them and lists the change');

  // 4a. a contract dropped since the nightly update leaves its dead cap at once, as the build works it out (the team's cap
  // space read as if all of his salary was back); picked up as a free agent it stays; back with the same contract it goes
  await page.keyboard.press('Escape');
  const drop = await page.evaluate((not) => { const E = DP.E, p = DP.players.find((x) => x.gm && not.indexOf(x.gm) < 0 && x.ct === 'BID' && x.fs !== 'IR' && typeof x.cy[1] === 'number'); return { id: p.id.replace(/\*/g, ''), n: p.n, gm: p.gm, sal: p.sal26, next: p.cy[1], pct: E.RULES.deadCapPct, space: E.teamCap(p.gm).slice(0, 2).map((x) => x.space) }; }, [tids[0], tids[1]].map((t) => base.teamIds[t]));
  const dropT = tids.find((t) => base.teamIds[t] === drop.gm), without = JSON.parse(JSON.stringify(base.rosters)), him = without[dropT].rosterItems.find((x) => x.id === drop.id);
  without[dropT].rosterItems = without[dropT].rosterItems.filter((x) => x !== him);
  const claimed = JSON.parse(JSON.stringify(without)); claimed[tids[0]].rosterItems.push(Object.assign({}, him, { salary: 1000000, contract: { name: 'FA' } }));
  const capNow = async (ros) => { fx = { at: new Date().toISOString(), period: base.period, rosters: ros, standings: null }; await load(); return page.evaluate((d) => ({ space: DP.E.teamCap(d.gm).slice(0, 2).map((x) => x.space), dead: DP.E.penaltiesOf(d.gm).filter((x) => x.n === d.n).map((x) => x.amt.slice(0, 2)), cy: DP.E.byId['*' + d.id + '*'].cy[1] }), drop); };
  const near = (x, y) => x.every((v, i) => Math.abs(v - y[i]) < 0.002), half = [drop.sal * drop.pct, drop.next * drop.pct];
  let c = await capNow(without);
  ok(c.dead.length === 1 && near(c.dead[0], half) && near(c.space, drop.space.map((v, i) => v + half[i])), `a contract dropped live: half of every year left stays on the books (${JSON.stringify([drop, c])})`);
  c = await capNow(claimed);
  ok(c.dead.length === 1 && near(c.dead[0], half) && c.cy === 'UFA', `... also when another team has picked him up as a free agent, whose own deal is one year (${JSON.stringify(c)})`);
  c = await page.evaluate((x) => { DP.live.apply({ rosters: x.a }); DP.live.apply({ rosters: x.b }); return DP.E.penaltiesOf(x.d.gm).filter((y) => y.n === x.d.n).length; }, { a: without, b: base.rosters, d: drop }).catch((e) => e.message);
  ok(c === 0, `... and a drop undone the same day costs nothing (${c})`);

  // 4b. standings the job carried over from an earlier read (standingsAt): used only when newer than the nightly build's
  await page.keyboard.press('Escape');
  const stand = tids.map((t, i) => ({ teamId: t, teamName: '', rank: i + 1, points: '99-1-0', gamesBack: 0, winPercentage: 0.99 }));
  const stAt = async (h) => {
    fx = { at: new Date().toISOString(), period: base.period, rosters: base.rosters, standings: stand };
    if (h !== null) fx.standingsAt = new Date(Date.parse(base.fetched) + h * 36e5).toISOString();
    const x = await load(); return x.state + ' ' + await page.evaluate(() => (DP.live.standings || []).length);
  };
  const got = [await stAt(null), await stAt(0.01), await stAt(-2)];
  ok(got.join() === `ok ${tids.length},ok ${tids.length},ok 0`, `carried-over standings: used when newer than the build's, else the build's stay (${got})`);

  // 5. the job's last read is days old and still newer than the build's (an expired key): used, but not called live
  await page.keyboard.press('Escape');
  const oldBuild = async (x) => { const res = await x.fetch(); x.fulfill({ response: res, body: (await res.text()) + '\n;DP.league.fantrax.keyed = true; DP.league.fantrax.fetched = new Date(Date.now() - 80 * 36e5).toISOString();' }); };
  await ctx.route('**/data/league.js*', oldBuild);
  fx = { at: new Date(Date.now() - 50 * 36e5).toISOString(), period: base.period, rosters: moved, standings: null };
  r = await load();
  const oldPanel = await page.evaluate(() => { document.querySelector('#livebtn').click(); return (document.querySelector('.modal') || document.body).innerText; });
  ok(r.state === 'nightly' && r.why === 'stale' && r.changes === 1 && r.stale && nightlyChip(r), `a two-day-old fx.json: applied, the chip shows its date (${JSON.stringify(r)})`);
  ok(/live job's last read/.test(oldPanel) && /Nothing newer has come in since then/.test(oldPanel), `... and the panel says so (${(oldPanel.match(/Showing[^\n]*/) || [''])[0].slice(0, 200)})`);
  await ctx.unroute('**/data/league.js*', oldBuild);

  // 6. one team missing from the file: nothing is dropped, the panel says why
  const less = JSON.parse(JSON.stringify(base.rosters)); delete less[tids[2]];
  fx = { at: new Date().toISOString(), period: base.period, rosters: less, standings: null };
  r = await load();
  const err = await page.evaluate(() => DP.live.err);
  ok(r.state === 'fail' && r.changes === 0 && /no roster for/.test(err || ''), `a file missing a team changes nothing (${JSON.stringify(r)}, ${err})`);

  // the Data page's copy of the panel follows the sync instead of staying on "Syncing…" (the file answers after the
  // page has drawn; with nothing published the page isn't redrawn, so only the panel's own update shows it)
  delay = 2500; fx = null;
  await page.goto(BASE + '?v=' + (++visit) + '#/data');
  await page.waitForFunction(() => window.DP && DP.live && DP.live.state === 'nightly', null, { timeout: 15000 }); await page.waitForTimeout(300);
  const dp = await page.evaluate(() => (document.querySelector('#fx-live') || {}).innerText || '');
  ok(/from the nightly build/.test(dp) && !/Syncing/.test(dp), `the Data page panel follows the sync (${dp.slice(0, 80)})`);

  // only a slot has changed (a paid player came off IR): the cap space on the open page and in the summary is the new one
  { const back = JSON.parse(JSON.stringify(base.rosters)), tids2 = Object.keys(back), tk = tids2.find((k) => back[k].rosterItems.some((x) => x.status === 'INJURED_RESERVE' && x.salary > 1e6));
    if (tk) { const it = back[tk].rosterItems.find((x) => x.status === 'INJURED_RESERVE' && x.salary > 1e6), team = base.teamIds[tk]; it.status = 'RESERVE'; keyed = true;
      fx = { at: new Date().toISOString(), period: base.period, rosters: back, standings: null }; delay = 2500; await page.goto(BASE + '?v=' + (++visit) + '#/cap'); await page.waitForFunction(() => window.DP && DP.live && DP.E.teams && document.querySelector('#main table.t'), null, { timeout: 15000 });
      const row = () => page.evaluate((c) => { const a = [...document.querySelectorAll('#main tr')].find((x) => x.querySelector('[data-team="' + c + '"], a[href*="' + encodeURIComponent(c) + '"]')), s = DP.E.teamCap(c)[0].space; return { sum: +DP.teamSummary()[c].space.toFixed(3), now: +s.toFixed(3), on: !!a && a.innerText.includes(DP.U.m(s)), state: DP.live.state }; }, team);
      const was = await row(); await page.waitForFunction(() => DP.live.state === 'ok', null, { timeout: 15000 }); await page.waitForTimeout(700); const is = await row(); delay = 0;
      ok(was.state === 'loading' && is.now < was.now - 1 && is.sum === is.now && is.on, `a player off IR: the cap space is the new one on the page and in the summary (${JSON.stringify([it.salary, was, is])})`); } }
  ok(!fantrax.length, `the page never called Fantrax (${fantrax.slice(0, 3).join(', ')})`);
  ok(!errs.length, `no page errors (${errs.join(' | ')})`);
  await b.close();
  console.log(`live_fx_check: ${n - fails}/${n} ok`);
  process.exit(fails ? 1 : 0);
})();
