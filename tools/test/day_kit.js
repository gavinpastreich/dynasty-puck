// What days_check.js and baddata_check.js share: the site served from this checkout by a small local web server that can
// answer any file differently (missing, cut off, changed), and the data files moved to another day of the season. Nothing
// is written to disk: the changed files only exist in the server's memory.
//   DAY_PORT=9510   first port to try (each server takes the next free one)
const fs = require('fs'), path = require('path'), http = require('http'), vm = require('vm');
const ROOT = path.resolve(process.env.DP_ROOT || path.join(__dirname, '..', '..'));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ics': 'text/calendar', '.woff2': 'font/woff2' };
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

// files: { 'data/league.js': 'new text' | null (404) | { status, body } | (text) => new text }
function serve(files) {
  files = files || {};
  const srv = http.createServer((q, r) => {
    let f = decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
    const send = (st, body, type) => { r.writeHead(st, { 'content-type': type || 'text/plain', 'cache-control': 'no-store' }); r.end(body); };
    if (f.indexOf('..') >= 0) return send(400, 'no');
    const full = path.join(ROOT, f), type = MIME[path.extname(f)];
    if (Object.prototype.hasOwnProperty.call(files, f)) {
      let x = files[f];
      if (typeof x === 'function') x = x(fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : '');
      if (x === null || x === undefined) return send(404, 'not found');
      return typeof x === 'string' ? send(200, x, type) : send(x.status || 200, x.body || '', type);
    }
    fs.readFile(full, (e, b) => (e ? send(404, 'not found') : send(200, b, type)));
  });
  const p0 = +(process.env.DAY_PORT || 9510);
  return new Promise((ok, no) => {
    let p = p0;
    srv.on('error', (e) => { if (e.code === 'EADDRINUSE' && p < p0 + 9) srv.listen(++p, '127.0.0.1'); else no(e); });
    srv.on('listening', () => ok({ url: 'http://127.0.0.1:' + srv.address().port + '/', files, close: () => new Promise((f) => { srv.closeAllConnections && srv.closeAllConnections(); srv.close(f); }) }));
    srv.listen(p, '127.0.0.1');
  });
}

// ---------------------------------------------------------------- the data on another day
const DAY = 864e5, iso = (t) => new Date(t).toISOString().slice(0, 10), noon = (d) => Date.parse(d + 'T12:00:00Z');
const etDay = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
const addDays = (d, n) => iso(noon(d) + n * DAY);
function loadData() {   // data/league.js in its own box, with the engine for the week-by-week results (getElementById: in a built site bundle_site.py puts a line in front of every script that asks for it)
  const box = vm.createContext({ console }); box.window = box; box.self = box;
  box.document = { addEventListener() {}, querySelector() { return null; }, getElementById() { return null; }, querySelectorAll() { return []; }, createElement() { return {}; }, head: { appendChild() {} }, documentElement: { dataset: {} } };
  ['data/league.js', 'data/prospects.js'].forEach((f) => vm.runInContext(read(f), box));
  return box;
}
// The data files as the refresh before `at` would have left them. Weeks not played yet are filled with copies of weeks
// that were (made-up results, only good for testing), so records, standings and history grow as they will. Player stats
// stay today's. opts: { build: ISO time of the last refresh (default: 10:40 UTC that day, or the day before if that is
// later than `at`), live: true = the live scoreboard's newer score is in the data too, st: 'pre' | 'live' | 'final' }
function movedFiles(at, opts) {
  opts = opts || {};
  const box = loadData(), DP = box.DP, L = DP.league, M = DP.meta, t = Date.parse(at);
  let built = opts.build ? Date.parse(opts.build) : Date.parse(new Date(t).toISOString().slice(0, 10) + 'T10:40:00Z');
  if (built > t) built -= DAY;
  const was = String(M.built).slice(0, 16), wasDay = was.slice(0, 10), day = etDay(built), move = Math.round((noon(iso(built)) - noon(wasDay)) / DAY);   // by UTC days: a refresh's own dates (injuries) are
  const stamp = new Date(built).toISOString(), W = M.weeks, files = {};
  M.built = stamp.slice(0, 16); M.nrosDate = day;
  // finished weeks: the real ones, then copies of real ones
  const real = (L.hist || []).slice().sort((a, b) => a.n - b.n), nReal = real.length, hist = real.slice();
  const over = W.filter((w) => w.end < day).length, weekFile = (k, n) => 'data/weeks/' + k + String(n).padStart(2, '0') + '.js';
  for (let n = nReal + 1; n <= over; n++) {
    const src = real[(n * 5) % nReal], w = W[n - 1];
    hist.push(Object.assign({}, src, { n, from: w.start, to: w.end, final: (noon(day) - noon(w.end)) / DAY >= 3 }));
    const k = src.n, wt = fs.existsSync(path.join(ROOT, weekFile('w', k))) ? read(weekFile('w', k)) : null, dt = fs.existsSync(path.join(ROOT, weekFile('d', k))) ? read(weekFile('d', k)) : null;
    if (wt) files[weekFile('w', n)] = wt.split('DP.weekDetail[' + k + ']={"n":' + k + ',').join('DP.weekDetail[' + n + ']={"n":' + n + ',');
    if (dt) { const off = Math.round((noon(w.start) - noon(src.from)) / DAY); files[weekFile('d', n)] = dt.split('DP.weekDays[' + k + ']=').join('DP.weekDays[' + n + ']=').replace(/"n":\d+\}/, '"n":' + n + '}').replace(/"d":"(\d{4}-\d\d-\d\d)"/g, (m, d) => '"d":"' + addDays(d, off) + '"'); }
  }
  L.hist = hist;
  // the week in progress, as the refresh scores it: the last week whose lineups have locked by then
  const cur = W.filter((w) => Date.parse(w.lock) <= (opts.live ? t : built)).slice(-1)[0], sc0 = L.score, now = opts.live ? t : built;
  if (cur && sc0) {
    const d = etDay(now - 4 * 36e5), wk = JSON.parse(JSON.stringify(sc0)), n = cur.n, last = [cur.end, addDays(d, -1)].sort()[0], done = d > cur.end;
    const h = hist.filter((x) => x.n === n)[0] || (done ? hist[hist.length - 1] : null), played = Math.round((noon(last) - noon(cur.start)) / DAY) + 1;
    Object.assign(wk, { week: n, period: n, from: cur.start, to: last >= cur.start ? last : null, asOf: new Date(now).toISOString().slice(0, 16) + '+00:00', final: done, live: null, est: undefined });
    if (done || played >= 4) {   // most of a week: a finished week's numbers
      const s = h || real[nReal - 1], b2 = { DP: {} }; b2.window = b2; vm.runInNewContext(read(weekFile('w', real[nReal - 1].n)), b2);
      Object.keys(wk.teams).forEach((c) => { const x = b2.DP.weekDetail[real[nReal - 1].n].teams[c]; wk.teams[c] = { tot: s.teams[c], pl: Object.assign({}, x.bench, x.pl), active: x.active }; });
    } else if (played < 1) Object.keys(wk.teams).forEach((c) => { const x = wk.teams[c]; Object.keys(x.tot).forEach((k) => { x.tot[k] = 0; }); x.pl = {}; });
    const di = Math.round((noon(d) - noon(W[0].start)) / DAY), S = DP.nhl.sched, games = [], left = {};
    if (!done) Object.keys(S).forEach((a) => S[a].forEach((g) => { if (g[0] === di && !g[2]) games.push([a, g[1]]); }));
    if (games.length) {
      const st = opts.st || 'pre', lf = st === 'final' ? 0 : st === 'live' ? 0.5 : 1; games.forEach((g) => { left[g[0]] = lf; left[g[1]] = lf; });
      const off = /-04:00$/.test(cur.lock) ? 4 : 5;
      wk.live = { date: d, games: games.map((g, i) => ({ id: 2026029000 + i, a: g[0], h: g[1], as: st === 'pre' ? null : 2, hs: st === 'pre' ? null : 3, start: d.replace(/$/, 'T') + String(19 + off).padStart(2, '0') + ':00:00Z', st, note: st === 'live' ? 'P2 10:00' : '', box: st !== 'pre' })), left, on: [], corEst: true, corOk: true, gl: {} };
      wk.live.games.forEach((g) => { const h2 = 19 + off; if (h2 >= 24) g.start = addDays(d, 1) + 'T' + String(h2 - 24).padStart(2, '0') + ':00:00Z'; });
    }
    L.score = JSON.parse(JSON.stringify(wk));
  } else L.score = null;
  // standings: Fantrax's so far plus the copied weeks
  vm.runInContext(read('assets/js/engine.js'), box); DP.nowOverride = new Date(built).toISOString(); DP.E.init();
  const sc = L.score; L.score = null; const H = DP.E.history(), reg = W.filter((w) => !w.po).length, st = {}, act = DP.E.actual(), inTable = act && !act.odd ? Math.min(nReal, act.done) : nReal;   // (Fantrax out of reach: its table can lack a week that is over)
  (L.standings || []).forEach((r) => { st[r.t] = { t: r.t, W: r.W, L: r.L, T: r.T }; });
  H.weeks.forEach((w) => { if (w.n <= inTable || w.n > reg) return; L.fxWeeks[w.n] = {}; w.games.forEach((g) => [[g.a, g.sa], [g.b, g.sb]].forEach(([c, s]) => { ['W', 'L', 'T'].forEach((k) => { st[c][k] += s[k]; }); L.fxWeeks[w.n][c] = [s.W, s.L, s.T]; })); });
  L.score = sc; delete DP.nowOverride;
  const rows = Object.values(st).map((r) => Object.assign(r, { pct: +((r.W + r.T / 2) / Math.max(1, r.W + r.L + r.T)).toFixed(3) })).sort((a, b) => b.pct - a.pct), top = rows[0];
  L.standings = rows.map((r, i) => ({ t: r.t, rank: i + 1, W: r.W, L: r.L, T: r.T, gb: (top.W - r.W + r.L - top.L) / 2, pct: r.pct }));
  const nl = W.filter((w) => Date.parse(w.lock) > built)[0];
  Object.assign(L.fantrax, { fetched: stamp.slice(0, 19) + '+00:00', period: nl ? nl.n : null });
  if (L.form) { L.form.to = addDays(day, -1); L.form.from = addDays(day, -14); }
  if (opts.league) opts.league(DP);
  const out = {}; ['meta', 'nhl', 'offseason', 'league', 'players'].forEach((k) => { out[k] = DP[k]; });
  files['data/league.js'] = '/* moved to ' + M.built + ' by tools/test/day_kit.js */\nwindow.DP=Object.assign(window.DP||{},' + JSON.stringify(out) + ');\n';
  // the nightly history files: every date moved by as many days as the build
  const shift = (s) => s.replace(/"(20\d\d-\d\d-\d\d)(?=[T"])/g, (m, d) => '"' + addDays(d, move));
  ['values', 'depthlog', 'nhlmoves', 'nhlteams', 'streaks', 'qc'].forEach((f) => { files['data/' + f + '.js'] = shift; });
  ['radar', 'draft'].forEach((f) => { files['data/' + f + '.js'] = (s) => shift(s); });
  files['data/research.js'] = (s) => { const b = { DP: {} }; b.window = b; vm.runInNewContext(s, b); b.DP.research.injuries = JSON.parse(shift(JSON.stringify(b.DP.research.injuries))); return 'window.DP=window.DP||{};DP.research=' + JSON.stringify(b.DP.research) + ';'; };
  files['data/sim.js'] = null;   // the season simulation runs in the browser instead
  Object.keys(files).forEach((f) => { if (typeof files[f] === 'function') files[f] = files[f](read(f)); });
  return { files, DP, built: M.built, day: etDay(t) };
}

// The summer after the switch to the next season (docs/COMMISSIONER.md "New season checklist"): the season setting and every
// contract one year on, next season's calendar (this one's, 52 weeks later), nothing played, no standings. Deals that ended
// are gone, restricted players count as re-signed at the same salary; projections stay today's. Good for reading the pages
// in that state, not for the numbers.
function newSeason(at) {
  const DP = loadData().DP, L = DP.league, M = DP.meta, t = Date.parse(at), Y = 364, y0 = +M.season.slice(0, 4) + 1, lab = (y) => y + '-' + String(y + 1).slice(2);
  let built = Date.parse(new Date(t).toISOString().slice(0, 10) + 'T10:40:00Z'); if (built > t) built -= DAY;
  const was = Date.parse(M.built + ':00Z');
  M.built = new Date(built).toISOString().slice(0, 16); M.nrosDate = etDay(built); M.season = lab(y0); M.seasonId = +(String(y0) + (y0 + 1));
  M.years = M.years.map((y, i) => lab(y0 + i)); M.capByYear = M.capByYear.slice(1).concat(M.capByYear.slice(-1)); M.cap = M.capByYear[0] * 1e6;
  M.weeks.forEach((w) => { w.start = addDays(w.start, Y); w.end = addDays(w.end, Y); w.lock = addDays(w.lock.slice(0, 10), Y) + w.lock.slice(10); });
  if (M.rules && M.rules.tradeDeadline) M.rules.tradeDeadline = addDays(M.rules.tradeDeadline.slice(0, 10), Y) + M.rules.tradeDeadline.slice(10);
  DP.players.forEach((p) => {
    ['ytd', 'l14', 'ice', 'i14', 'sa', 'inj', 'av', 'mis', 'act27'].forEach((k) => { delete p[k]; });
    if (!p.c || !p.c.y || !p.gm) return;
    const y = p.c.y = p.c.y.slice(1).concat([null]);
    if (typeof y[0] === 'number') p.sal = Math.round(y[0] * 1e6); else if (p.ct !== 'MNR' && !/^RFA/.test(String(y[0] || ''))) { p.gm = null; p.fs = null; delete p.c; } else if (p.ct !== 'MNR') y[0] = p.sal / 1e6;
  });
  Object.assign(L, { score: null, hist: [], fxWeeks: {}, standings: [], moves: [], form: null, ros: null, capAdj: {}, picks: L.picks.filter((x) => x.year >= y0), pickYears: L.pickYears.map((y) => y + 1), penalties: L.penalties.map((x) => Object.assign({}, x, { amt: x.amt.slice(1).concat([0]) })) });
  if (L.fantrax) L.fantrax.fetched = new Date(built).toISOString();
  DP.offseason = {};
  const out = {}; ['meta', 'nhl', 'offseason', 'league', 'players'].forEach((k) => { out[k] = DP[k]; });
  const move = Math.round((built - was) / DAY), values = read('data/values.js').replace(/"(20\d\d-\d\d-\d\d)(?=[T"])/g, (m, d) => '"' + addDays(d, move));
  return { files: { 'data/league.js': 'window.DP=Object.assign(window.DP||{},' + JSON.stringify(out) + ');', 'data/sim.js': null, 'data/values.js': values }, DP, built: M.built, day: etDay(t) };
}

// ---------------------------------------------------------------- a browser on it
let chromium = null; try { ({ chromium } = require(process.env.PW_PATH || 'playwright')); } catch (e) { /* the data of another day needs no browser (check_warm.js) */ }
// opts: { url, at (the browser's clock), tz, team, phone (default true), feeds: { 'score.json': text | null, 'fx.json': ... } }
async function open(opts) {
  const browser = opts.browser || await chromium.launch();
  const ctx = await browser.newContext(Object.assign(opts.phone === false ? { viewport: { width: 1360, height: 900 } } : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, { timezoneId: opts.tz || 'America/New_York' }));
  if (opts.at) await ctx.clock.setSystemTime(new Date(opts.at));
  // (link: a device that knows the auction room. Without it the pages are as the league has them until it is told, and the first auction page opens anew: app.js)
  await ctx.addInitScript((o) => { try { if (!sessionStorage.getItem('kit')) { sessionStorage.setItem('kit', '1'); if (o.link) ['aur', 'dr'].forEach((r) => localStorage.setItem('dp_' + r + '_link', '1')); if (o.team) localStorage.setItem('dp_team', JSON.stringify(o.team)); } } catch (e) { /* no storage */ } }, { team: opts.team === undefined ? 'ROO' : opts.team, link: !!opts.link });
  const feeds = opts.feeds || {};
  await ctx.route((u) => !u.href.startsWith(opts.url), (r) => {   // nothing outside is asked for; the two live files can be given
    const f = /(score|fx)\.json/.exec(r.request().url()), b = f && feeds[f[0]];
    if (b === undefined || b === null) return b === null ? r.fulfill({ status: 404, body: 'not found', headers: { 'access-control-allow-origin': '*' } }) : r.abort();
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: b });
  });
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', (e) => errs.push('page error: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push('console: ' + m.text()); });
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  await page.goto(opts.url + '#/' + (opts.first || 'rules'));
  const ready = await page.waitForFunction(() => window.DP && DP.E && DP.E.P && document.querySelector('#main .foot'), null, { timeout: opts.wait || 20000 }).then(() => true, () => false);
  return { browser, ctx, page, errs, ready };
}
module.exports = { ROOT, read, serve, movedFiles, newSeason, open, etDay, addDays, loadData, chromium };
