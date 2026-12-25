// The site's live Fantrax sync reads fx.json (published next to score.json by the live scoreboard job, which holds the
// Fantrax API key) and never calls Fantrax itself. Cases: no key yet (no request), no fx.json, one no newer than the nightly build, one for a
// lock that has passed, and a fresh one with a trade in it. Needs Playwright; serves the site itself on PORT (8879):
//   node tools/test/live_fx_check.js          (DP_BASE=http://...: a site that is served already)
const { chromium } = require('playwright');
const PORT = +process.env.PORT || 8879, BASE = process.env.DP_BASE || 'http://127.0.0.1:' + PORT + '/';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..', '..'), TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2' };
const serve = () => new Promise((ok1) => { const h = require('http').createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; const f = path.join(ROOT, path.normalize(u));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(PORT, '127.0.0.1', () => ok1(h)); });
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } };

(async () => {
  const web = process.env.DP_BASE ? null : await serve();
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const fantrax = [], errs = [];
  await ctx.route('https://www.fantrax.com/**', (r) => { fantrax.push(r.request().url()); r.abort(); });
  await ctx.route('https://api.github.com/**', (r) => r.abort());
  let fx = null, delay = 0, fail = false, held = null; // what the fx.json address answers (null = 404), and after how long (held: once this promise is kept)
  await ctx.route('https://raw.githubusercontent.com/**', async (r) => {
    const u = r.request().url();
    if (held && /\/fx\.json(\?|$)/.test(u)) await held;
    if (delay && /\/fx\.json(\?|$)/.test(u)) await new Promise((res) => setTimeout(res, delay));
    if (fail && /\/fx\.json(\?|$)/.test(u)) return r.abort();
    if (/\/fx\.json(\?|$)/.test(u)) return fx ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fx) }) : r.fulfill({ status: 404, body: '404: Not Found' });
    return r.fulfill({ status: 404, body: '404: Not Found' });
  });
  // the nightly build says whether it read Fantrax with the key (DP.league.fantrax.keyed): without, the page doesn't ask
  let keyed = false, fxAsks = 0;
  await ctx.route('**/data/league.js*', async (r) => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()) + '\n;DP.league.fantrax.keyed = ' + keyed + ';' }); });
  ctx.on('request', (q) => { if (/\/fx\.json(\?|$)/.test(q.url())) fxAsks++; });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(e.message));
  // closing the panel steps the history back once; a page load that starts before that has landed is cancelled by it
  const shut = async () => { await page.keyboard.press('Escape'); await page.waitForFunction(() => !(history.state && history.state.dpModal)); };
  let visit = 0; // a new query each time: going to the same address with only a # doesn't reload the page
  const load = async () => {
    if (visit) await page.waitForTimeout(250);   // (Escape closes the panel through the browser's Back; a visit started before that is done is cancelled)
    await page.goto(BASE + '?v=' + (++visit) + '#/home'); await page.waitForFunction(() => window.DP && DP.live && ['ok', 'nightly', 'fail', 'off'].indexOf(DP.live.state) >= 0, null, { timeout: 15000 });
    return page.evaluate(() => ({ state: DP.live.state, why: DP.live.why, changes: DP.live.changes.length, chip: (document.querySelector('#livebtn .lt') || {}).textContent, stale: DP.U.fxStale() }));
  };

  // 0. no Fantrax key yet: the page doesn't ask for fx.json (it could only answer 404, a console error on every visit)
  let r = await load();
  const p0 = await page.evaluate(() => { document.querySelector('#livebtn').click(); return (document.querySelector('.modal') || document.body).innerText; });
  // the chip says "Nightly", or the day of the Fantrax copy ("Fantrax Dec 15") once that copy is over 30 hours old
  const nightlyChip = (r) => r.stale ? /^Fantrax [A-Z][a-z]{2} \d{1,2}$/.test(r.chip) : r.chip === 'Nightly';
  ok(r.state === 'nightly' && r.why === 'nokey' && nightlyChip(r) && fxAsks === 0, `no key: no fx.json request, stays on the nightly data (${JSON.stringify(r)}, ${fxAsks} requests)`);
  ok(/Newer ones during the day come once the commissioner has put the league's Fantrax key in place/.test(p0), 'no key: the panel says live reads start with the key (' + (p0.match(/Rosters, lineups[^\n]*/) || [''])[0].slice(0, 160) + ')');
  await shut();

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
  ok(/as Fantrax had them at/.test(panel) && /1 change since the nightly update/.test(panel), 'the panel says when Fantrax had them and lists the change');

  // a trade reads as one line, with who got whom; a player going one way, a drop and cap space have their own
  const say = await page.evaluate(() => {
    const E = DP.E, T = E.teams, was = DP.live.changes, mv = (a, i, b) => ({ type: 'move', p: E.rosters[a][i], from: a, to: b, ct: 'BID', sal: 1e6 }), text = (l) => { DP.live.changes = l; const d = document.createElement('div'); return DP.live.lines().map((h) => { d.innerHTML = h; return d.textContent; }); };
    const n = (a, i) => E.rosters[a][i].n, nm = E.teamName, x = {
      two: text([mv(T[0], 0, T[1]), mv(T[2], 0, T[3]), mv(T[1], 0, T[0]), mv(T[0], 1, T[1]), { type: 'drop', p: E.rosters[T[4]][0], from: T[4] }]),
      three: text([mv(T[0], 0, T[1]), mv(T[1], 0, T[2]), mv(T[2], 0, T[0])]), both: text([mv(T[0], 0, T[1]), mv(T[1], 0, T[0]), mv(T[0], 1, T[2]), mv(T[2], 0, T[0])]) };
    DP.live.changes = was;
    return Object.assign(x, { want: `Trade: ${nm[T[0]]} got ${n(T[1], 0)}; ${nm[T[1]]} got ${n(T[0], 0)}, ${n(T[0], 1)}` });
  });
  ok(say.two.length === 3 && say.two[0] === say.want && / → /.test(say.two[1]) && / dropped /.test(say.two[2]), `a trade since the nightly update is one line (${JSON.stringify(say.two)})`);
  ok(say.three.length === 1 && say.three[0].split(' got ').length === 4 && say.both.length === 2, `... also with three teams, and two trades of one team stay two (${JSON.stringify([say.three, say.both])})`);

  // "Check again" on the same visit: the players carry the new rosters by now, and the panel still lists what changed
  const again = async (go) => {
    await page.evaluate(() => { if (!document.querySelector('.modal-bg.open')) document.querySelector('#livebtn').click(); }); await page.waitForTimeout(150); if (go) await go(); await page.evaluate(() => document.querySelector('.modal-bg.open [data-live="sync"]').click());
    await page.waitForFunction(() => DP.live.state !== 'loading', null, { timeout: 15000 }); await page.waitForTimeout(300);
    return page.evaluate(() => { document.querySelector('#livebtn').click(); return DP.live.state + ' ' + DP.live.changes.length + ' ' + document.querySelector('.modal').innerText; });
  };
  let p2 = await again();
  ok(/^ok 1 /.test(p2) && /1 change since the nightly update/.test(p2), `"Check again" keeps the list of changes (${p2.slice(0, 300)})`);
  fail = true; p2 = await again(); fail = false;
  ok(/^ok 1 /.test(p2), `... and one that gets no answer leaves what was read before (${p2.slice(0, 200)})`);
  await shut();

  // 4a0. they come while a player's card is open: the page under it is drawn again once the card is closed, not left as it was
  let go0; held = new Promise((res) => { go0 = res; }); fx = { at: new Date().toISOString(), period: base.period, rosters: moved, standings: null }; await page.waitForTimeout(250);
  await page.goto(BASE + '?v=' + (++visit) + '#/team/' + base.teamIds[tids[1]] + '?view=roster'); await page.waitForSelector('#t-roster tbody tr'); const late = await page.evaluate((id) => { const p = DP.E.byId['*' + id + '*']; DP.openPlayer(DP.E.rosters[DP.meta.gms[5].code][0].id); return { n: p.n, st: DP.live.state }; }, mover.id);
  held = null; go0(); await page.waitForFunction(() => DP.live.state === 'ok', null, { timeout: 15000 }); await page.waitForTimeout(300);
  const has = () => page.evaluate((n) => document.querySelector('#t-roster').textContent.includes(n), late.n), under = [await has(), await page.evaluate(() => !!document.querySelector('.modal-bg.open'))]; await page.keyboard.press('Escape');
  const after = await page.waitForFunction((n) => document.querySelector('#t-roster') && document.querySelector('#t-roster').textContent.includes(n), late.n, { timeout: 5000 }).then(() => true, () => false);
  ok(late.st === 'loading' && !under[0] && under[1] && after, `newer rosters under an open card: the page has them once it is closed (${JSON.stringify([late, under, after])})`);
  await page.waitForTimeout(300);

  // a tab left open: read again when it is looked at after half an hour, not before, and once; what changed is on the page where it stands. The same file
  // again draws nothing, one that can't be used or doesn't come leaves what was read before, without a word; the auction room isn't disturbed
  { const more = JSON.parse(JSON.stringify(moved)), him = more[tids[0]].rosterItems.shift(); more[tids[1]].rosterItems.push(him);
    const look = async (min) => { const a = fxAsks; await page.evaluate((m) => { document.querySelector('#main .foot').id = 'same'; document.querySelector('#toast').textContent = ''; DP.live.asked = Date.now() - m * 6e4; [1, 2].forEach(() => document.dispatchEvent(new Event('visibilitychange'))); }, min); await page.waitForTimeout(400);
      return [fxAsks - a, await page.evaluate(() => [DP.live.state, DP.live.changes.length, document.querySelector('#same') ? 'same' : 'drawn', document.querySelector('#toast').textContent].join())].join(); }, now = () => new Date(Date.now() + 60e3).toISOString();
    fx = { at: now(), period: base.period, rosters: more, standings: null }; const a = await look(29), b1 = await look(31), there = await page.waitForFunction((id) => document.querySelector('#t-roster') && document.querySelector('#t-roster').textContent.includes(DP.E.byId['*' + id + '*'].n), him.id, { timeout: 8000 }).then(() => true, () => false);
    ok(a === '0,ok,1,same,' && /^1,ok,2,/.test(b1) && there, `a tab left open: the rosters are read again after half an hour (${JSON.stringify([a, b1, there])})`); await page.waitForTimeout(300);
    const c = await look(31); fx = { at: now(), period: base.period - 1, rosters: moved, standings: null }; const d = await look(31); fail = true; const e = await look(31), wait = await page.evaluate(() => Math.round((Date.now() - DP.live.asked) / 6e4)); fail = false;
    ok([c, d, e].every((x) => x === '1,ok,2,same,') && wait === 28, `... nothing new, a file for another week, no answer: nothing moves (${JSON.stringify([c, d, e, wait])})`);
    await page.evaluate(() => { localStorage.setItem('dp_aur_link', '1'); location.hash = '#/auction-room'; }); await page.waitForFunction(() => DP.U.parseHash().route === 'auction-room' && document.querySelector('#main .foot'), null, { timeout: 15000 }); await page.waitForTimeout(300); const f = await look(90); ok(/^0,/.test(f), `... and in the auction room nobody asks (${f})`); fx = { at: new Date().toISOString(), period: base.period, rosters: moved, standings: null }; }

  // ... a page opened while the season is simulated again with them (it has them already) isn't drawn a second time, the auction room least of all
  let go1; held = new Promise((res) => { go1 = res; }); await page.goto(BASE + '?v=' + (++visit) + '#/standings'); await page.waitForFunction(() => window.DP && DP.live && DP.live.state === 'loading', null, { timeout: 15000 });
  await page.evaluate(() => { localStorage.setItem('dp_aur_link', '1');   // (or the room opens anew the first time: app.js)
    const E = DP.E, f = E.simSeason, P = DP.pages['auction-room'], d = P.render; window.aur = { n: 0, sim: 0 };   // the simulation takes a second, as on a phone; the room is opened in it
    P.render = function () { aur.n++; return d.apply(this, arguments); };
    E.simSeason = function (o) { const then = o && o.then; if (then) { aur.sim = 1; o.then = (r) => setTimeout(() => { then(r); setTimeout(() => { aur.sim = 2; }, 300); }, 1200); } return f.apply(this, arguments); }; });
  held = null; go1(); await page.waitForFunction(() => aur.sim === 1, null, { timeout: 15000 }); await page.evaluate(() => { location.hash = '#/auction-room'; }); await page.waitForFunction(() => aur.sim === 2, null, { timeout: 15000 });
  const aur = await page.evaluate(() => aur.n + ' ' + DP.live.state); ok(aur === '1 ok', `the auction room opened while newer rosters are worked in: drawn once (${aur})`);

  // 4a. a contract dropped since the nightly update leaves its dead cap at once, as the build works it out (the team's cap
  // space read as if all of his salary was back); picked up as a free agent it stays; back with the same contract it goes
  await shut();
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

  // 4a2. a pick traded with a player since the nightly update: the new owner has it, the trade is one line, and a list of picks
  // older than the build's, or a round Fantrax didn't list, changes nothing
  await shut();
  const pickAt = await page.evaluate((T) => { const pk = DP.league.picks.find((x) => x.year === DP.E.Y0 + 1 && x.round === 2 && x.orig === T[1] && x.owner === T[1]) || DP.league.picks.find((x) => x.year > DP.E.Y0 && x.owner === T[1]); return { y: pk.year, r: pk.round, o: pk.orig }; }, tids.slice(0, 2).map((t) => base.teamIds[t]));
  const own = await page.evaluate(() => DP.league.picks.filter((x) => x.year > DP.E.Y0 && x.owner !== x.orig).map((x) => [x.year, x.round, x.orig, x.owner])), idOf = (c) => Object.keys(base.teamIds).find((k) => base.teamIds[k] === c);
  const rounds = await page.evaluate(() => [...new Set(DP.league.picks.filter((x) => x.year > DP.E.Y0).map((x) => x.year + '-' + x.round))]), same = own.map((x) => [x[0], x[1], idOf(x[2]), idOf(x[3])]);
  const withPick = same.filter((x) => !(x[0] === pickAt.y && x[1] === pickAt.r && x[2] === idOf(pickAt.o))).concat([[pickAt.y, pickAt.r, idOf(pickAt.o), tids[0]]]);
  const pickNow = async (more, ros) => { fx = Object.assign({ at: new Date().toISOString(), period: base.period, rosters: ros || base.rosters, standings: null }, more); const x = await load(); return page.evaluate((k) => ({ own: DP.league.picks.find((q) => q.year === k.y && q.round === k.r && q.orig === k.o).owner, n: DP.live.changes.length, lines: DP.live.lines().map((h) => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent; }), mine: DP.E.picksOf(k.t).length }), Object.assign({ t: base.teamIds[tids[0]] }, pickAt)).then((y) => Object.assign(y, { state: x.state })); };
  let q = await pickNow({ picks: { rounds, moved: same } }); const q0 = q;
  ok(q.state === 'ok' && q.n === 0, `picks as the build has them: nothing changes (${JSON.stringify(q)})`);
  q = await pickNow({ picks: { rounds, moved: withPick } }, moved);
  ok(q.own === base.teamIds[tids[0]] && q.mine === q0.mine + 1 && q.n === 2 && q.lines.length === 1 && q.lines[0].includes(pickAt.y + ' R' + pickAt.r) && / got /.test(q.lines[0]), `a pick traded for a player: its new owner has it, one line (${JSON.stringify(q)})`);
  // with cap space in it: still one line, and the log has the trade as the next nightly build will write it (live.log), so the League Feed,
  // Past trades, his own page and "since your last visit" know of it now; the prices "our trades paid" wait for that build
  const capped = JSON.parse(JSON.stringify(moved)), adj = await page.evaluate(() => DP.league.capAdj || {}), n0 = await page.evaluate(() => DP.league.trades.filter((t) => !t.live).length);
  Object.keys(capped).forEach((t) => { capped[t].salaryCap = 104e6 + 1e6 * ((adj[base.teamIds[t]] || [])[0] || 0) + (t === tids[0] ? 1.5e6 : t === tids[1] ? -1.5e6 : 0); });
  q = await pickNow({ picks: { rounds, moved: withPick } }, capped);
  ok(q.lines.length === 1 && / got /.test(q.lines[0]) && /\$1\.50M of cap space/.test(q.lines[0]), `... and one with cap space in it (${JSON.stringify(q.lines)})`);
  // (the league's own trades of these days aren't part of this: on 2026-12-24 a real one stood beside the made-up one)
  await page.evaluate(() => { const L = DP.league, d = new Date(Date.now() - 4 * 864e5).toISOString().slice(0, 10), T = L.trades.filter((t) => !t.live && t.date >= d); L.trades.forEach((t) => { if (T.includes(t)) { t.date = d; t.seen = t.prev = undefined; } });
    L.moves.filter((m) => !m.live && m.d >= d).forEach((m) => { m.d = d; m.seen = m.prev = m.rest = undefined; }); });
  // (the feed's own lines about trades, on whatever day: in a league evening the day's value swings already stand under tomorrow's date, above it)
  const log = await page.evaluate(async (id) => {
    const T = DP.league.trades, t = T[0], P = DP.E.byId['*' + id + '*'], has = async (h, s) => { location.hash = h; for (let i = 0; i < 60; i++) { await new Promise((r) => setTimeout(r, 100)); if ([...document.querySelectorAll(s)].some((e) => e.innerText.includes(P.n))) return true; } return false; };
    return { n: T.length, live: t.live, kinds: t.moves.map((m) => m.kind).sort().join(), M: DP.league.moves.filter((m) => m.live).map((m) => m.type).sort().join(), of: DP.league.moves.filter((m) => m.live).every((m) => DP.E.tradeOf(m) === t), his: DP.playerMoves(P)[0].k, since: ((all) => { DP.league.trades = all.filter((x) => x.live); const is = DP.sinceData(DP.state.team, Date.now() - 36e5).items.some((x) => /^1 trade:/.test(x.html)); DP.league.trades = all; return is; })(T),
      fit: DP.E.fitLeagueLens().n, feed: await has('#/feed', '#main .feed-trade'), past: await has(DP.tradeHref(t), '#h-one'), day: await has(DP.tradeHref(t).replace(t.date, new Date(Date.parse(t.date) - 864e5).toISOString().slice(0, 10)), '#h-one'), home: await has('#/home', '#main') };
  }, mover.id);
  ok(log.n === n0 + 1 && log.live === 1 && log.kinds === 'cap,pick,player' && log.M === 'cap,move,pick' && log.of, `the log has it as one trade (${JSON.stringify(log)})`);
  ok(log.his === 'trade' && log.since && log.feed && log.past && log.day && log.home && log.fit <= n0, `... for the League Feed, Past trades, the Dashboard and his own page (${JSON.stringify(log)})`);
  // the morning after, the nightly build has the same trade with its own, later time: whoever saw it live isn't told again, somebody who wasn't here is
  const twice = await page.evaluate(() => {
    const L = DP.league, t = L.trades[0], M = L.moves.filter((m) => m.live), was = [L.trades, L.moves], at = DP.live.toldAt(t), seen = new Date(at + 20 * 36e5).toISOString(), n = (x) => Object.assign({}, x, { live: undefined, seen, prev: t.seen, date: seen.slice(0, 10) }), old = (x) => !(Date.parse(x.rest || x.seen) > at - 864e5);   // (a real trade or pickup of the last day isn't what is asked here)
    L.trades = [n(t)].concat(was[0].slice(1).filter(old)); L.moves = was[1].filter((m) => !m.live && old(m)).concat(M.map(n), [{ d: seen.slice(0, 10), type: 'add', id: M[0].id, n: 'x', to: t.teams[0], prev: t.seen, seen }]);
    const say = (since) => DP.sinceData(DP.state.team, since).items.map((x) => x.html.replace(/<[^>]*>/g, '')).filter((x) => /trade|pickup/.test(x)).map((x) => x.slice(0, 22)).join(' / '), out = [say(at + 60e3), say(at - 36e5)];
    [L.trades, L.moves] = was; return out;
  });
  ok(/^1 pickup and 0 drops/.test(twice[0]) && /^1 trade: .* \/ 1 pickup/.test(twice[1]), `... the next morning it isn't news again for whoever saw it live (${JSON.stringify(twice)})`);
  q = await pickNow({ picks: { rounds, moved: withPick }, picksAt: new Date(Date.parse(base.fetched) - 36e5).toISOString() });
  ok(q.n === 0 && q.own === q0.own, `picks read before the nightly update: not used (${JSON.stringify(q)})`);
  q = await pickNow({ picks: { rounds: rounds.filter((x) => x !== pickAt.y + '-' + pickAt.r), moved: withPick } }); const q2 = await pickNow({ picks: 'x' });
  ok(q.n === 0 && q2.n === 0 && q2.state === 'ok', `a round Fantrax didn't list whole, or an odd answer: the build's picks stay (${JSON.stringify([q, q2])})`);

  // 4b. standings the job carried over from an earlier read (standingsAt): used only when newer than the nightly build's
  await shut();
  const stand = tids.map((t, i) => ({ teamId: t, teamName: '', rank: i + 1, points: '99-1-0', gamesBack: 0, winPercentage: 0.99 }));
  const stAt = async (h) => {
    fx = { at: new Date().toISOString(), period: base.period, rosters: base.rosters, standings: stand };
    if (h !== null) fx.standingsAt = new Date(Date.parse(base.fetched) + h * 36e5).toISOString();
    const x = await load(); return x.state + ' ' + await page.evaluate(() => (DP.live.standings || []).length);
  };
  const got = [await stAt(null), await stAt(0.01), await stAt(-2)];
  ok(got.join() === `ok ${tids.length},ok ${tids.length},ok 0`, `carried-over standings: used when newer than the build's, else the build's stay (${got})`);

  // 5. the job's last read is days old and still newer than the build's (an expired key): used, but not called live
  await shut();
  const oldBuild = async (x) => { const res = await x.fetch(); x.fulfill({ response: res, body: (await res.text()) + '\n;DP.league.fantrax.keyed = true; DP.league.fantrax.fetched = new Date(Date.now() - 80 * 36e5).toISOString();' }); };
  await ctx.route('**/data/league.js*', oldBuild);
  fx = { at: new Date(Date.now() - 50 * 36e5).toISOString(), period: base.period, rosters: moved, standings: null };
  r = await load();
  const oldPanel = await page.evaluate(() => { document.querySelector('#livebtn').click(); return (document.querySelector('.modal') || document.body).innerText; });
  ok(r.state === 'nightly' && r.why === 'stale' && r.changes === 1 && r.stale && nightlyChip(r), `a two-day-old fx.json: applied, the chip shows its date (${JSON.stringify(r)})`);
  ok(/as Fantrax had them at/.test(oldPanel) && /Nothing newer has come in since then/.test(oldPanel), `... and the panel says so (${(oldPanel.match(/Rosters, lineups[^\n]*/) || [''])[0].slice(0, 200)})`);
  await ctx.unroute('**/data/league.js*', oldBuild);

  // 6. one team missing from the file: nothing is dropped, the panel says why
  const less = JSON.parse(JSON.stringify(base.rosters)); delete less[tids[2]];
  fx = { at: new Date().toISOString(), period: base.period, rosters: less, standings: null };
  r = await load();
  const err = await page.evaluate(() => DP.live.err);
  ok(r.state === 'fail' && r.changes === 0 && /no roster for/.test(err || ''), `a file missing a team changes nothing (${JSON.stringify(r)}, ${err})`);

  // the Data page's copy of the panel follows the sync instead of staying on "Checking…" (the file answers after the
  // page has drawn; with nothing published the page isn't redrawn, so only the panel's own update shows it)
  delay = 2500; fx = null;
  await page.goto(BASE + '?v=' + (++visit) + '#/data');
  await page.waitForFunction(() => window.DP && DP.live && DP.live.state === 'nightly', null, { timeout: 15000 }); await page.waitForTimeout(300);
  const dp = await page.evaluate(() => (document.querySelector('#fx-live') || {}).innerText || '');
  ok(/as Fantrax had them at/.test(dp) && !/Checking/.test(dp), `the Data page panel follows the sync (${dp.slice(0, 80)})`);

  // "Only use the nightly update" while the file is on its way: it isn't used when it comes
  let letGo; held = new Promise((res) => { letGo = res; }); delay = 0;   // (with a set time, a slow machine had its answer before anybody could look)
  fx = { at: new Date().toISOString(), period: base.period, rosters: moved, standings: null };
  await page.goto(BASE + '?v=' + (++visit) + '#/home'); await page.waitForFunction(() => window.DP && DP.live && DP.live.state === 'loading', null, { timeout: 15000 });
  await page.evaluate(() => { document.querySelector('#livebtn').click(); document.querySelector('[data-live="toggle"]').click(); }); letGo(); held = null; await page.waitForTimeout(1200);
  const off = await page.evaluate(() => { DP.U.store.set('liveOff', false); return DP.live.state + ' ' + DP.live.changes.length; }); ok(off === 'off 0', 'switched off while it was loading: stays off (' + off + ')');
  // the same once the newer rosters are on the page: it goes back to the nightly's
  delay = 0; fx.at = new Date().toISOString(); await page.goto(BASE + '?v=' + (++visit) + '#/home'); await page.waitForFunction(() => window.DP && DP.live && DP.live.state === 'ok', null, { timeout: 15000 });
  const had = await page.evaluate(() => { const n = DP.live.changes.length; window.old = 1; document.querySelector('#livebtn').click(); document.querySelector('[data-live="toggle"]').click(); return n; });
  await page.waitForFunction(() => !window.old && window.DP && DP.live && DP.live.state === 'off', null, { timeout: 15000 }); const back = await page.evaluate(() => { DP.U.store.set('liveOff', false); return DP.live.changes.length; });
  ok(had > 0 && back === 0, 'switched off with newer rosters on the page: back to the nightly\'s (' + had + ' changes, then ' + back + ')');

  // only a slot has changed (a paid player came off IR): the cap space is the new one everywhere, on the page that is open and in what was
  // worked out before Fantrax's rosters came (the Team Hub's "over the cap", New to this team?)
  { const back = JSON.parse(JSON.stringify(base.rosters)), it = tids.map((k) => back[k].rosterItems.find((x) => x.status === 'INJURED_RESERVE' && x.salary > 1e6)), at = it.findIndex(Boolean), team = base.teamIds[tids[at]];
    if (at >= 0) {
      it[at].status = 'RESERVE'; fx = { at: new Date().toISOString(), period: base.period, rosters: back, standings: null }; let go2; held = new Promise((res) => { go2 = res; });
      await page.goto(BASE + '?v=' + (++visit) + '#/cap'); await page.waitForFunction(() => window.DP && DP.live && DP.E.teams && document.querySelector('#main table.t'), null, { timeout: 15000 });
      const row = (t) => page.evaluate((c) => { const E = DP.E, a = [...document.querySelectorAll('#main tr')].find((x) => x.querySelector('[data-team="' + c + '"], a[href*="' + encodeURIComponent(c) + '"]')); return { sum: +DP.teamSummary()[c].space.toFixed(3), now: +E.teamCap(c)[0].space.toFixed(3), row: a ? a.innerText.replace(/\s+/g, ' ') : '', say: DP.U.m(E.teamCap(c)[0].space), state: DP.live.state }; }, t);
      const was = await row(team); held = null; go2(); await page.waitForFunction(() => DP.live.state === 'ok', null, { timeout: 15000 }); await page.waitForTimeout(700); const is = await row(team);
      ok(was.state === 'loading' && was.row.includes(was.say) && is.now < was.now - 1 && is.sum === is.now && is.row.includes(is.say), `a player off IR: the cap space is the new one on the page and in the summary (${JSON.stringify([it[at].salary, was, is])})`);
    } }

  ok(!fantrax.length, `the page never called Fantrax (${fantrax.slice(0, 3).join(', ')})`);
  ok(!errs.length, `no page errors (${errs.join(' | ')})`);
  await b.close();
  console.log(`live_fx_check: ${n - fails}/${n} ok`);
  process.exit(fails ? 1 : 0);
})();
