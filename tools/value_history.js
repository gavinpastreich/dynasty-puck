#!/usr/bin/env node
/* Market Movers data (run by the nightly refresh after tools/build_data.py).

   Scores tonight's player universe with the app's own engine (assets/js/engine.js): every player's dynasty value (DV),
   projected 2026-27 WAR, owner and contract. Adds it to raw/<season>/values/history.json and writes data/values.js for
   the Market Movers page (loaded only by that page).

     node tools/value_history.js              tonight's snapshot + data/values.js
     node tools/value_history.js --backfill   re-score every night's data/league.js in git with today's engine
                                              (needs a full clone), so old and new values are comparable

   Matchup calls (Model Scorecard, Luck meter, Trophy Case): "calls" are re-scored with today's engine like the values
   (that night's data, today's model); "asCalled" keeps each week's call as the site made it: the last build before the
   lock, scored with the engine that was live then. A nightly run records tonight's call there as it is made; weeks
   locked before that record started are rebuilt from git (the league.js and engine.js commits before each lock) when
   the clone has the history, and re-scoring never touches them. (Eighth data audit, 2026-12-18: the page called
   re-scored calls "the odds before the lock".)

   History keeps every night for the last 21 days and Mondays before that. The file records the engine version it
   was scored with; when engine.js changes, the next run fetches the git history (the nightly job's checkout is
   shallow) and re-scores every night by itself. If that fails, the page warns until someone runs --backfill. */
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto'), { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'league.json'), 'utf8'));
const RAW = path.join(ROOT, ...(cfg.rawFolder || 'raw/2026-27').split('/'), 'values');
const HIST = path.join(RAW, 'history.json'), OUT = path.join(ROOT, 'data', 'values.js');
const ENGINE = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'engine.js'), 'utf8');
const ENGINE_V = crypto.createHash('sha1').update(ENGINE).digest('hex').slice(0, 10);
const DAILY_DAYS = 21, SERIES = ['v', 'w', 'o', 'c'], WINDOWS = [1, 7, 30];
// Projection-model changes in the data build: see tools/model_breaks.js (the Prospect Radar shifts its history the same way)
const BREAKS = require('./model_breaks.js');
const r2 = (x) => Math.round(x * 100) / 100;

// Weeks that were over that night but not in Fantrax's table yet (Fantrax gave no answer from December 16 to 22, 2026) count with the
// result the site worked out. Without it the season sim plays such a week again, and the recap told a team that had lost 3-10-2 that
// its playoff odds had gone up by 13 points. (The pages say so themselves: DP.midWeekNote.) Not the last regular week: the seeds come
// from Fantrax's table.
function bookLate(DP) {
  const E = DP.E, a = E.actual && E.actual(), H = a && !a.odd && a.done && E.history ? E.history() : null; if (!H) return 0;
  const late = H.weeks.filter((w) => w.n > a.done && w.n < E.REG_WEEKS).sort((x, y) => x.n - y.n), rec = {}; let n = a.done;
  a.list.forEach((r) => { rec[r.t] = Object.assign({}, r); });
  for (const w of late) {
    if (w.n !== n + 1 || !w.games || w.games.length * 2 !== E.teams.length || !w.games.every((g) => g.sa && g.sb && rec[g.a] && rec[g.b])) break;
    w.games.forEach((g) => [[g.a, g.sa], [g.b, g.sb]].forEach(([t, s]) => { rec[t].W += s.W; rec[t].L += s.L; rec[t].T += s.T; })); n = w.n;
  }
  if (n > a.done) DP.live = Object.assign({}, DP.live, { standings: a.list.map((r) => rec[r.t]) });
  return n - a.done;
}

// one night's data files -> { date, rows: { id: [DV, WAR, owner, contract + salary] } }
function score(leagueSrc, prospectsSrc, pinNow, simN, engineSrc) {
  const ctx = vm.createContext({ console });
  ctx.window = ctx; ctx.self = ctx;
  vm.runInContext(leagueSrc, ctx, { filename: 'data/league.js' });
  vm.runInContext(prospectsSrc, ctx, { filename: 'data/prospects.js' });
  vm.runInContext(engineSrc || ENGINE, ctx, { filename: 'assets/js/engine.js' });
  const built = ctx.DP.meta.built;
  if (pinNow) ctx.DP.nowOverride = built + ':00Z';
  const E = ctx.DP.E; E.init();
  const rows = {};
  // the season simulation as of that night (today's engine): playoff and title odds per team
  const odds = {}; bookLate(ctx.DP);
  if (simN !== 0) try { (simN ? E.simSeason({ n: simN }) : E.baseSim()).forEach((r) => { odds[r.t] = [Math.round(r.po * 1000) / 1000, Math.round(r.champ * 1000) / 1000]; }); } catch (e) { /* a night the sim can't run: no odds */ }
  // the model's call for the next lineup lock (Model Scorecard): every matchup of that week as the site showed it that
  // night (optimal lineups, injured players benched, the pages' own draw: DP.bestWeekSim in pages-season.js, 3,000 weeks
  // seeded by the week and the game's place in it): win and tie chance, expected categories
  let call = null;
  try {
    const lw = E.lockWeek(), n = lw === null ? 0 : lw + 1, games = ctx.DP.meta.h2h.filter((g) => g[0] === n);
    if (games.length) {
      const r3 = (x) => Math.round(x * 1000) / 1000;
      call = { n, d: built.slice(0, 10), t: built, g: games.map((g, gi) => {
        const A = E.teamWeek(E.rosters[g[1]], lw, { injuries: true }), B = E.teamWeek(E.rosters[g[2]], lw, { injuries: true });
        const pr = E.matchupProbs(A, B), mc = E.simWeek(A, B, 3000, n * 97 + gi), ex = E.sum(pr.map((x) => x.w + x.t / 2));
        // [a, b, a wins, tie, a's expected cats, b's]: b's is not 15 - a's when both can miss the goalie minimum
        const exB = E.flipProbs ? E.sum(E.flipProbs(pr).map((x) => x.w + x.t / 2)) : E.NC - ex;
        return [g[1], g[2], r3(mc.win), r3(mc.tie), r2(ex), r2(exB)];
      }) };
    }
  } catch (e) { call = null; }
  E.P.forEach((p) => {
    if (typeof p.DV !== 'number' || isNaN(p.DV)) return;
    if (!p.gm && p.DV < 0.5) return;   // unowned players with next to no value: left out to keep the file small
    rows[p.id] = [r2(p.DV), Math.round((p.WAR || 0) * 10) / 10, p.gm || '', (p.ct || '') + (p.sal26 ? ' ' + p.sal26 : '')];
  });
  return { date: built.slice(0, 10), rows, odds, call };
}
function put(hist, snap, live) {
  hist.odds = hist.odds || {};
  // the latest night before each week's lock keeps its call (later nights overwrite earlier ones until the lock)
  if (snap.call) { hist.calls = hist.calls || {}; const c = hist.calls[snap.call.n]; if (!c || c.t <= snap.call.t) hist.calls[snap.call.n] = snap.call; }
  // tonight's build scored with tonight's engine: the call as the site makes it (never re-scored)
  if (live && snap.call) {
    hist.asCalled = hist.asCalled || {}; const c = hist.asCalled[snap.call.n];
    if (!c || c.t <= snap.call.t) hist.asCalled[snap.call.n] = Object.assign({}, snap.call, { eng: ENGINE_V });
  }
  let i = hist.dates.indexOf(snap.date);
  if (i < 0) {
    i = hist.dates.findIndex((d) => d > snap.date); if (i < 0) i = hist.dates.length;
    hist.dates.splice(i, 0, snap.date);
    Object.values(hist.p).forEach((o) => SERIES.forEach((k) => o[k].splice(i, 0, null)));
    Object.values(hist.odds).forEach((o) => { o.po.splice(i, 0, null); o.ch.splice(i, 0, null); });
  }
  const nn = hist.dates.length;
  Object.keys(snap.odds || {}).forEach((t) => {
    const o = hist.odds[t] || (hist.odds[t] = { po: new Array(nn).fill(null), ch: new Array(nn).fill(null) });
    o.po[i] = snap.odds[t][0]; o.ch[i] = snap.odds[t][1];
  });
  const n = hist.dates.length;
  Object.keys(snap.rows).forEach((id) => {
    const o = hist.p[id] || (hist.p[id] = {});
    SERIES.forEach((k, j) => { if (!o[k]) o[k] = new Array(n).fill(null); o[k][i] = snap.rows[id][j]; });
  });
  Object.keys(hist.p).forEach((id) => { if (!snap.rows[id]) SERIES.forEach((k) => { hist.p[id][k][i] = null; }); });
}
function thin(hist) {
  const last = new Date(hist.dates[hist.dates.length - 1] + 'T12:00:00Z');
  const brk = BREAKS.map((b) => b.date);
  const keep = hist.dates.map((d, i) => i === 0 || (last - new Date(d + 'T12:00:00Z')) / 864e5 <= DAILY_DAYS || new Date(d + 'T12:00:00Z').getUTCDay() === 1 ||
    brk.includes(d) || brk.includes(hist.dates[i + 1]));
  hist.dates = hist.dates.filter((_, i) => keep[i]);
  Object.values(hist.odds || {}).forEach((o) => { o.po = o.po.filter((_, i) => keep[i]); o.ch = o.ch.filter((_, i) => keep[i]); });
  Object.keys(hist.p).forEach((id) => {
    SERIES.forEach((k) => { hist.p[id][k] = hist.p[id][k].filter((_, i) => keep[i]); });
    if (hist.p[id].v.every((x) => x === null)) delete hist.p[id];
  });
}
function save(hist) {
  const ids = Object.keys(hist.p).sort();
  const body = ids.map((k) => '    ' + JSON.stringify(k) + ': ' + JSON.stringify(hist.p[k])).join(',\n');
  fs.mkdirSync(RAW, { recursive: true });
  fs.writeFileSync(HIST, '{\n  "_what": ' + JSON.stringify('Market Movers history (tools/value_history.js). Per Fantrax player id, aligned with "dates": v = dynasty value, w = projected 2026-27 WAR, o = owner (team code, empty = free agent), c = contract type and 2026-27 salary; "odds" = every team\'s playoff and title odds from the season simulation that night; "calls" = per week, every matchup\'s win chance, tie chance and expected categories (first team) on the last night before the lineup lock. Every date is scored with the engine version in "engine".') +
    ',\n  "engine": ' + JSON.stringify(hist.engine) + ',\n  "dates": ' + JSON.stringify(hist.dates) + ',\n  "odds": ' + JSON.stringify(hist.odds || {}) + ',\n  "calls": ' + JSON.stringify(hist.calls || {}) + ',\n  "asCalled": ' + JSON.stringify(hist.asCalled || {}) + ',\n  "p": {\n' + body + '\n  }\n}\n');
}
// a night whose build lost the league's rosters (Fantrax refusing requests on 2026-12-16 blanked every team) scores
// almost nobody: it isn't a night of the history (its odds and matchup calls would be wrong too)
function valued(snap) { return Object.values(snap.rows).filter((r) => Number.isFinite(r[0])).length; }   // NaN values: no rosters
function broken(snap, prev) { const n = valued(snap); return n < 300 || (prev > 0 && n < prev * 0.5); }
function tracked(hist) { const i = hist.dates.length - 1; return i < 0 ? 0 : Object.values(hist.p).filter((o) => o.v[i] !== null).length; }

// the lineup lock instants (ms) from tonight's schedule
function lockTimes() {
  const ctx = vm.createContext({ console }); ctx.window = ctx; ctx.self = ctx;
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'data', 'league.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'data', 'prospects.js'), 'utf8'), ctx);
  vm.runInContext(ENGINE, ctx);
  const E = ctx.DP.E; E.init();
  return E.weeks.map((w, i) => E.lockTime(i).getTime());
}
// weeks already locked with no call as made: rebuild it from git (the last league.js build before the lock, scored
// with the engine.js that was live at the lock). Needs the history (a full clone); the nightly's shallow one skips it.
function fillAsCalled(hist, force) {
  const git = (c) => execSync('git ' + c, { cwd: ROOT, maxBuffer: 3e8 }).toString();
  if (git('rev-parse --is-shallow-repository').trim() === 'true') return;
  hist.asCalled = hist.asCalled || {};
  const now = Date.now();
  lockTimes().forEach((L, i) => {
    const n = i + 1; if (L > now || (hist.asCalled[n] && !force)) return;
    const iso = new Date(L).toISOString(), dc = git('log -1 --format=%H --before=' + iso + ' -- data/league.js').trim(), ec = git('log -1 --format=%H --before=' + iso + ' -- assets/js/engine.js').trim();
    if (!dc || !ec) return;
    try {
      const snap = score(git('show ' + dc + ':data/league.js'), git('show ' + dc + ':data/prospects.js'), true, 0, git('show ' + ec + ':assets/js/engine.js'));
      if (!snap.call || snap.call.n !== n) { console.log('  ! week ' + n + ': the build before the lock (' + dc.slice(0, 7) + ') has no call for it'); return; }
      hist.asCalled[n] = Object.assign({}, snap.call, { eng: 'git ' + ec.slice(0, 7), src: dc.slice(0, 7) });
      console.log('  week ' + n + ' as called: build ' + dc.slice(0, 7) + ' (' + snap.call.t + '), engine ' + ec.slice(0, 7));
    } catch (e) { console.log('  ! week ' + n + ' could not be rebuilt as called: ' + String(e.message).slice(0, 120)); }
  });
}

function backfill(hist) {
  const git = (c) => execSync('git ' + c, { cwd: ROOT, maxBuffer: 3e8 }).toString();
  if (git('rev-parse --is-shallow-repository').trim() === 'true') console.log('  ! shallow clone: only the nights in the fetched history can be re-scored (git fetch --unshallow for all of them)');
  const byDay = {}, log = git('log --format=%H_%cI -- data/league.js').trim().split('\n').map((l) => { const [h, t] = l.split('_'); return { h, t, ms: Date.parse(t) }; });
  // the newest commit of each day (by the commit's own UTC date)
  log.forEach((c) => { const d = new Date(c.ms).toISOString().slice(0, 10); if (!byDay[d]) byDay[d] = c.h; });
  // and the last build before each lineup lock: on a lock day the newest commit is usually after the lock, and its call
  // is for the next week, so the week's own call came from the day before (eighth data audit: weeks 3, 7, 10-12)
  const preLock = {};
  lockTimes().forEach((L) => { const c = log.find((x) => x.ms < L); if (c) { const d = new Date(c.ms).toISOString().slice(0, 10); if (byDay[d] !== c.h) (preLock[d] = preLock[d] || []).push(c.h); } });
  const days = Object.keys(byDay).sort();
  // odds only for the nights the history keeps (every night for 21 days, Mondays before, the first night), 800 seasons each
  const lastT = Date.parse(days[days.length - 1] + 'T12:00:00Z');
  const kept = (d) => d === days[0] || (lastT - Date.parse(d + 'T12:00:00Z')) / 864e5 <= DAILY_DAYS || new Date(d + 'T12:00:00Z').getUTCDay() === 1;
  let ok = 0, last = 0;
  days.forEach((d) => {
    (preLock[d] || []).forEach((h) => {   // calls only: the day's newest build below sets the day's values and odds
      try { const snap = score(git('show ' + h + ':data/league.js'), git('show ' + h + ':data/prospects.js'), true, 0); if (!broken(snap, last)) put(hist, snap); }
      catch (e) { console.log('  ! pre-lock build ' + h.slice(0, 7) + ' could not be scored: ' + String(e.message).slice(0, 120)); }
    });
    try {
      const snap = score(git('show ' + byDay[d] + ':data/league.js'), git('show ' + byDay[d] + ':data/prospects.js'), true, kept(d) ? 800 : 0);
      if (broken(snap, last)) { console.log('  ! ' + d + ' skipped: only ' + valued(snap) + ' players (a build that lost the league\'s rosters)'); return; }
      put(hist, snap); ok++; last = valued(snap);
    } catch (e) { console.log('  ! ' + d + ' (' + byDay[d].slice(0, 7) + ') could not be scored: ' + String(e.message).slice(0, 120)); }
  });
  console.log('  backfill: ' + ok + ' of ' + days.length + ' nights re-scored (' + days[0] + ' to ' + days[days.length - 1] + ')');
}

// a copy of the history with every value and WAR before each break shifted by the player's step at the break
function rebase(hist) {
  const H = JSON.parse(JSON.stringify(hist));
  BREAKS.forEach((b) => {
    const i = H.dates.indexOf(b.date);
    if (i <= 0) return;
    Object.keys(H.p).forEach((id) => ['v', 'w'].forEach((k) => {
      const s = H.p[id][k], a = s[i - 1], c = s[i];
      if (a === null || a === undefined || c === null || c === undefined) return;
      for (let j = 0; j < i; j++) if (s[j] !== null && s[j] !== undefined) s[j] = r2(s[j] + c - a);
    }));
  });
  return H;
}

function main() {
  const doBackfill = process.argv.includes('--backfill');
  const today = score(fs.readFileSync(path.join(ROOT, 'data', 'league.js'), 'utf8'), fs.readFileSync(path.join(ROOT, 'data', 'prospects.js'), 'utf8'), false);
  let hist = { engine: ENGINE_V, dates: [], p: {} };
  const old = fs.existsSync(HIST) ? JSON.parse(fs.readFileSync(HIST, 'utf8')) : null;
  if (!doBackfill && old) hist = old;
  const asCalled = (old && old.asCalled) || {};   // calls as made: kept through every re-score
  let stale = hist.engine !== ENGINE_V, again = doBackfill;
  if (stale && !doBackfill) {
    // the valuation changed: re-score every night with it so old and new values compare. The nightly job checks out
    // only the last commit, so fetch the history first (about 250 MB; only on the nights the engine changed).
    console.log('value history was scored with engine ' + hist.engine + ', the engine is now ' + ENGINE_V + ': re-scoring every night');
    try {
      if (execSync('git rev-parse --is-shallow-repository', { cwd: ROOT }).toString().trim() === 'true') execSync('git fetch --unshallow --quiet origin', { cwd: ROOT, stdio: 'inherit', timeout: 600000 });
      again = true; hist = { engine: ENGINE_V, dates: [], p: {}, asCalled };
    } catch (e) { console.log('!! could not fetch the history (' + String(e.message).slice(0, 100) + '): run  node tools/value_history.js --backfill  in a full clone'); }
  }
  if (again) { hist.engine = ENGINE_V; hist.asCalled = asCalled; backfill(hist); stale = false; }
  try { fillAsCalled(hist, process.argv.includes('--as-called')); } catch (e) { console.log('!! as-called calls: ' + String(e.message).slice(0, 120)); }
  if (broken(today, tracked(hist))) console.log('!! tonight\'s build has only ' + valued(today) + ' players (the league\'s rosters are missing): the history keeps its last good night');
  else put(hist, today, true);
  thin(hist);
  save(hist);
  hist = rebase(hist);
  // data/values.js: value at every kept date; WAR, owner and contract only at the comparison dates (now, 1, 7, 30 days
  // back, first night) to keep the file small
  const n = hist.dates.length, lastT = new Date(hist.dates[n - 1] + 'T12:00:00Z').getTime();
  const back = (days) => { let b = 0; hist.dates.forEach((d, i) => { if (new Date(d + 'T12:00:00Z').getTime() <= lastT - days * 864e5) b = i; }); return b; };
  const ref = [n - 1].concat(WINDOWS.map(back)).concat([0]);
  const P = {};
  // tonight's players, plus anyone a team owned on one of the comparison nights: a player dropped since and now worth
  // under 0.5 isn't scored tonight, but his old team's total that night counted him (V.teams, the chart), so the team
  // table's "then" (DP.teamValueMoves) needs him too
  const ids = new Set(Object.keys(today.rows));
  Object.keys(hist.p).forEach((id) => { const o = hist.p[id]; if (ref.some((i) => o.o[i] && o.v[i] !== null)) ids.add(id); });
  ids.forEach((id) => {
    const o = hist.p[id]; if (!o) return;
    P[id] = { v: o.v, m: ref.map((i) => (o.v[i] === null ? null : [o.w[i], o.o[i], o.c[i]])) };
  });
  // each team's total value on every kept night (the players it owned that night)
  const teams = {};
  Object.keys(hist.p).forEach((id) => {
    const o = hist.p[id];
    o.o.forEach((t, i) => { if (t && o.v[i] !== null) { (teams[t] = teams[t] || new Array(n).fill(0))[i] += o.v[i]; } });
  });
  Object.keys(teams).forEach((t) => { teams[t] = teams[t].map((x) => Math.round(x * 10) / 10); });
  const out = { built: new Date().toISOString().slice(0, 16), engine: ENGINE_V, stale: stale, dates: hist.dates, ref: ref, windows: WINDOWS, teams: teams, odds: hist.odds || {}, calls: hist.calls || {}, asCalled: hist.asCalled || {}, breaks: BREAKS.filter((b) => hist.dates.indexOf(b.date) > 0), p: P };
  const js = '/* generated by tools/value_history.js - do not edit */\nwindow.DP=window.DP||{};DP.values=' + JSON.stringify(out) + ';\n';
  const strip = (s) => s.replace(/"built":"[^"]*"/, '');
  if (!fs.existsSync(OUT) || strip(fs.readFileSync(OUT, 'utf8')) !== strip(js)) fs.writeFileSync(OUT, js);
  console.log('Market Movers: ' + Object.keys(P).length + ' players, ' + n + ' dates (' + hist.dates[0] + ' to ' + hist.dates[n - 1] + '), ' + Math.round(js.length / 1024) + ' KB');
}
main();
