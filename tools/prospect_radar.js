#!/usr/bin/env node
/* Prospect Radar data (run by the nightly refresh after tools/build_data.py and tools/research/scrape_news.py).

   Scores tonight's prospect pool with the app's own engine (assets/js/engine.js, E.prospectPool), adds the result to
   raw/<season>/prospects/history.json, and writes data/radar.js for the Prospect Radar page: every prospect's value
   and rank over time, this season's games and points at each date (so "last 14 days" is a real difference between two
   nights' NHL-API totals), and the headlines the scraper collected.

     node tools/prospect_radar.js              tonight's snapshot + data/radar.js
     node tools/prospect_radar.js --backfill   rebuild the whole history from the nightly data files in git
                                               (needs a full clone: git fetch --unshallow)

   History keeps every night for the last 21 days and Mondays before that. Every date is scored with the engine of
   today: the file records the engine version (a hash of engine.js) and the prospect model number, and when either
   changes the next run fetches the git history (the nightly job's checkout is shallow) and re-scores this season's
   nights by itself, as tools/value_history.js does; what doesn't fit in its time it does on the nights after ("from").
   Projection updates in the data build can't be replayed on old nights, so data/radar.js shifts each prospect's stock
   before a model break (tools/model_breaks.js, shared with Market Movers) by his step across it; history.json keeps the
   raw numbers. (Until 2026-12-13 the Radar did neither, and its 7-day moves disagreed with Market Movers: Martone -23.2
   vs -3.1, nearly all of it the 2026-12-12 projection update.) */
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto'), { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'league.json'), 'utf8'));
const RAW = path.join(ROOT, ...(cfg.rawFolder || 'raw/2026-27').split('/'), 'prospects');
const HIST = path.join(RAW, 'history.json'), NEWS = path.join(RAW, 'news.json'), OUT = path.join(ROOT, 'data', 'radar.js');
const ENGINE = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'engine.js'), 'utf8');
const ENGINE_V = crypto.createHash('sha1').update(ENGINE).digest('hex').slice(0, 10);
const SECS = +process.env.DP_RADAR_SECS || 240;   // the nightly stops this script after 300 seconds, and what isn't saved by then is lost
const DAILY_DAYS = 21, SERIES = ['v', 'g', 's', 'c', 'e', 'k'], WINDOWS = [7, 14, 30];
const r2 = (x) => Math.round(x * 100) / 100;
const BREAKS = require('./model_breaks.js');

// one night's data files -> { date, model, rows: { key: [v, g, s, c, e, k] } }:
//   v stock (value as an MNR asset), g games this season, s points this season (wins for goalies), c career NHL games,
//   e NHL games projected for this season, k the model's read: peak points per 82 (skaters) or save % against the
//   league's usual level, -1.5 to +1.5 (goalies)
function score(leagueSrc, prospectsSrc, pinNow) {
  const ctx = vm.createContext({ console });
  ctx.window = ctx; ctx.self = ctx;
  vm.runInContext(leagueSrc, ctx, { filename: 'data/league.js' });
  vm.runInContext(prospectsSrc, ctx, { filename: 'data/prospects.js' });
  vm.runInContext(ENGINE, ctx, { filename: 'assets/js/engine.js' });
  const built = ctx.DP.meta.built;
  if (pinNow) ctx.DP.nowOverride = built + ':00Z';   // score an old file as of the moment it was built
  const E = ctx.DP.E; E.init();
  const rows = {};
  E.prospectPool().forEach((x) => {
    const L = E.seasonLines(x.p), g = x.p.slot === 'G';
    const pr = x.pros || {}, k = g ? (pr.form ? r2(pr.form.score * pr.form.rel) : null) : (pr.peakPts ? Math.round(pr.peakPts * 10) / 10 : null);
    rows[x.key] = [r2(x.stock), L.reduce((a, l) => a + l[2], 0), L.reduce((a, l) => a + (g ? l[3] : l[5]), 0), x.p.cgp || 0, Math.round(x.p.projGP || 0), k];
  });
  return { date: built.slice(0, 10), model: E.PROSPECT_MODEL, rows };
}

function put(hist, snap) {
  let i = hist.dates.indexOf(snap.date);
  if (i < 0) {
    i = hist.dates.findIndex((d) => d > snap.date); if (i < 0) i = hist.dates.length;
    hist.dates.splice(i, 0, snap.date);
    Object.values(hist.p).forEach((o) => SERIES.forEach((k) => o[k].splice(i, 0, null)));
  }
  const n = hist.dates.length;
  Object.keys(snap.rows).forEach((key) => {
    const o = hist.p[key] || (hist.p[key] = {});
    SERIES.forEach((k, j) => { if (!o[k]) o[k] = new Array(n).fill(null); o[k][i] = snap.rows[key][j]; });
  });
  Object.keys(hist.p).forEach((key) => { if (!snap.rows[key]) SERIES.forEach((k) => { hist.p[key][k][i] = null; }); });
}
// every night for the last 21 days, Mondays (and the first night) before that, and the two nights around a model break:
// is the night of `d` kept when the last one is `end` and the one after it is `after`?
function kept(d, end, after) {
  const day = (x) => new Date(x + 'T12:00:00Z');
  return (day(end) - day(d)) / 864e5 <= DAILY_DAYS || day(d).getUTCDay() === 1 || BREAKS.some((b) => b.date === d || b.date === after);
}
function thin(hist) {
  const keep = hist.dates.map((d, i) => i === 0 || kept(d, hist.dates[hist.dates.length - 1], hist.dates[i + 1]));
  hist.dates = hist.dates.filter((_, i) => keep[i]);
  Object.keys(hist.p).forEach((key) => {
    SERIES.forEach((k) => { hist.p[key][k] = hist.p[key][k].filter((_, i) => keep[i]); });
    if (hist.p[key].v.every((x) => x === null)) delete hist.p[key];
  });
}
function save(hist) {
  const keys = Object.keys(hist.p).sort();
  const body = keys.map((k) => '    ' + JSON.stringify(k) + ': ' + JSON.stringify(hist.p[k])).join(',\n');
  fs.mkdirSync(RAW, { recursive: true });
  fs.writeFileSync(HIST, '{\n  "_what": ' + JSON.stringify('Prospect Radar history (tools/prospect_radar.js). Per player, aligned with "dates": v = model value as an MNR asset, g = games this season, s = points this season (wins for goalies), c = career NHL games, e = NHL games projected this season, k = peak points per 82 in the model (goalies: save % against league level, -1.5 to 1.5). Keys are n + NHL id. Every date is scored with prospect model ' + hist.model + ' and the engine version in "engine".') +
    ',\n  "model": ' + hist.model + ',\n  "engine": ' + JSON.stringify(hist.engine || null) + ',\n' + (hist.from ? '  "from": ' + JSON.stringify(hist.from) + ',\n' : '') + '  "dates": ' + JSON.stringify(hist.dates) + ',\n  "p": {\n' + body + '\n  }\n}\n');
}

// a night whose build lost the league's rosters (Fantrax refusing requests on 2026-12-16 blanked every team) scores
// almost no prospects: it isn't a night of the history
function valued(snap) { return Object.values(snap.rows).filter((r) => Number.isFinite(r[0])).length; }   // NaN values: no rosters
function broken(snap, prev) { const n = valued(snap); return n < 100 || (prev > 0 && n < prev * 0.5); }
function tracked(hist) { const i = hist.dates.length - 1; return i < 0 ? 0 : Object.values(hist.p).filter((o) => o.v[i] !== null).length; }

/* Every night that is kept, scored again from its data files in git, the newest first. Only this season's nights: the season
   before has other rosters, prospects and rules (tools/value_history.js does the same). Out of time (secs, counted from the
   start of the script) it stops there: hist.from is the day the next run goes on from, and the nights before it are missing
   until then, not mixed in with the old formulas' numbers. */
function backfill(hist, secs) {
  const git = (c) => execSync('git ' + c, { cwd: ROOT, maxBuffer: 3e8 }).toString();
  if (git('rev-parse --is-shallow-repository').trim() === 'true') console.log('  ! shallow clone: only the nights in the fetched history can be rebuilt (git fetch --unshallow for all of them)');
  const byDay = {};
  git("log --format=%H_%cd --date=short -- data/league.js").trim().split('\n').forEach((l) => { const [h, d] = l.split('_'); if (!byDay[d]) byDay[d] = h; });   // newest commit of each day
  const days = Object.keys(byDay).filter((d) => !hist.from || d <= hist.from).sort().reverse(), end = hist.dates[hist.dates.length - 1] || days[0];
  let ok = 0, next = Object.values(hist.p).filter((o) => o.v[0] !== null).length, i = 0;
  const DONE = 1, LAST_SEASON = 2;
  const night = (d, any) => {
    try {
      const league = git('show ' + byDay[d] + ':data/league.js'), own = /"season":"(\d{4}-\d\d)"/.exec(league), at = (/"built":"([\d-]{10})/.exec(league) || [0, d])[1];
      if (own && cfg.season && own[1] !== cfg.season) return LAST_SEASON;
      if (hist.dates.includes(at) || (!any && !kept(at, end, hist.dates[0]))) return DONE;
      const snap = score(league, git('show ' + byDay[d] + ':data/prospects.js'), true);
      if (broken(snap, next)) { console.log('  ! ' + d + ' skipped: only ' + valued(snap) + ' prospects (a build that lost the league\'s rosters)'); return 0; }
      put(hist, snap); ok++; next = valued(snap); return DONE;
    } catch (e) { console.log('  ! ' + d + ' (' + byDay[d].slice(0, 7) + ') could not be scored: ' + String(e.message).slice(0, 120)); return 0; }
  };
  delete hist.from;
  for (; i < days.length; i++) {
    if (ok && process.uptime() > secs) { hist.from = days[i]; break; }   // one night at least each time, so it gets there
    if (night(days[i]) === LAST_SEASON) break;
  }
  // the season's first night is kept too, whatever its weekday
  if (!hist.from) for (let j = i - 1; j >= 0 && night(days[j], true) !== DONE; j--);
  console.log('  backfill: nights re-scored: ' + ok + (ok ? ' (' + hist.dates[0] + ' to ' + hist.dates[hist.dates.length - 1] + ')' : '') + ', ' + Math.round(process.uptime()) + ' s' +
    (hist.from ? '; out of time, the next run goes on from ' + hist.from : ''));
}

// stock before each model break shifted by the prospect's step across it (as tools/value_history.js does for values)
function rebased(hist) {
  const V = {};
  Object.keys(hist.p).forEach((k) => { V[k] = hist.p[k].v.slice(); });
  BREAKS.forEach((b) => {
    const i = hist.dates.indexOf(b.date);
    if (i <= 0) return;
    Object.keys(V).forEach((k) => {
      const s = V[k], a = s[i - 1], c = s[i];
      if (a === null || a === undefined || c === null || c === undefined) return;
      for (let j = 0; j < i; j++) if (s[j] !== null && s[j] !== undefined) s[j] = r2(s[j] + c - a);
    });
  });
  return V;
}

function main() {
  BREAKS.keep();
  const doBackfill = process.argv.includes('--backfill');
  const today = score(fs.readFileSync(path.join(ROOT, 'data', 'league.js'), 'utf8'), fs.readFileSync(path.join(ROOT, 'data', 'prospects.js'), 'utf8'), false);
  let hist = { model: today.model, engine: ENGINE_V, dates: [], p: {} };
  if (!doBackfill && fs.existsSync(HIST)) hist = JSON.parse(fs.readFileSync(HIST, 'utf8'));
  let stale = hist.model !== today.model || hist.engine !== ENGINE_V, again = doBackfill;
  if ((stale || hist.from) && !doBackfill) {
    console.log(stale ? 'prospect history was scored with model ' + hist.model + ' / engine ' + hist.engine + ', now model ' + today.model + ' / engine ' + ENGINE_V + ': re-scoring every night' :
      'the nights up to ' + hist.from + ' are still to be re-scored: going on from there');
    try {
      if (execSync('git rev-parse --is-shallow-repository', { cwd: ROOT }).toString().trim() === 'true') execSync('git fetch --unshallow --quiet origin', { cwd: ROOT, stdio: 'inherit', timeout: Math.max(60, Math.round(SECS - process.uptime())) * 1000 });
      again = true;
    } catch (e) { console.log('!! could not fetch the history (' + String(e.message).slice(0, 100) + '): run  node tools/prospect_radar.js --backfill  in a full clone'); }
  }
  if (again) {
    if (stale || doBackfill) hist = { model: today.model, engine: ENGINE_V, dates: [], p: {} };
    backfill(hist, doBackfill ? Infinity : SECS); stale = false;
  }
  if (broken(today, tracked(hist))) console.log('!! tonight\'s build has only ' + valued(today) + ' prospects (the league\'s rosters are missing): the history keeps its last good night');
  else put(hist, today);
  thin(hist);
  save(hist);

  // ---- data/radar.js: value and rank at every kept date; games, points, NHL games, projection and model read at the
  // comparison dates only (now, 7, 14 and 30 days back, first night) to keep the file small
  const V = rebased(hist), n = hist.dates.length, P = {}, lastT = new Date(hist.dates[n - 1] + 'T12:00:00Z').getTime();
  const back = (days) => { let b = 0; hist.dates.forEach((d, i) => { if (new Date(d + 'T12:00:00Z').getTime() <= lastT - days * 864e5) b = i; }); return b; };
  const ref = [n - 1].concat(WINDOWS.map(back)).concat([0]);
  Object.keys(today.rows).forEach((k) => {
    const o = hist.p[k];
    P[k] = { v: V[k], r: new Array(n).fill(null), m: ref.map((i) => (o.v[i] === null ? null : [o.g[i], o.s[i], o.c[i], o.e[i], o.k[i]])) };
  });
  for (let i = 0; i < n; i++) {
    Object.keys(V).filter((k) => V[k][i] !== null).sort((a, b) => V[b][i] - V[a][i] || (a < b ? -1 : 1))   // (a tie goes by the key, as in the saved file)
      .forEach((k, j) => { if (P[k]) P[k].r[i] = j + 1; });
  }
  let news = { items: {}, sources: [], fetched: null };
  if (fs.existsSync(NEWS)) news = JSON.parse(fs.readFileSync(NEWS, 'utf8'));
  const items = {};
  Object.keys(news.items || {}).forEach((k) => {
    if (!P[k]) return;
    items[k] = news.items[k].slice().sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : (b.w || 0) - (a.w || 0)));
  });
  const radar = { built: new Date().toISOString().slice(0, 16), model: today.model, stale: stale, dates: hist.dates, ref: ref, windows: WINDOWS, breaks: BREAKS.filter((b) => hist.dates.indexOf(b.date) > 0), rules: BREAKS.tonight.map((r) => ({ date: r.date, note: r.note })), p: P, news: items, sources: news.sources || [], newsAsOf: news.fetched || null };
  const js = '/* generated by tools/prospect_radar.js - do not edit */\nwindow.DP=window.DP||{};DP.radar=' + JSON.stringify(radar) + ';\n';
  const strip = (s) => s.replace(/"built":"[^"]*"/, '');
  if (!fs.existsSync(OUT) || strip(fs.readFileSync(OUT, 'utf8')) !== strip(js)) fs.writeFileSync(OUT, js);
  const nNews = Object.values(items).reduce((a, l) => a + l.length, 0);
  console.log('Prospect Radar: ' + Object.keys(P).length + ' prospects, ' + n + ' dates (' + hist.dates[0] + ' to ' + hist.dates[n - 1] + '), ' + nNews + ' headlines, ' + Math.round(js.length / 1024) + ' KB');
}
main();
