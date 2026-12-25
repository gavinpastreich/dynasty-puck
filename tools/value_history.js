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
   shallow) and re-scores this season's nights by itself, the kept ones and the last build before each lock, the newest
   first; what doesn't fit in its time it does on the nights after ("from"). If the fetch fails, the page warns until someone
   runs --backfill.

   Why a value moved (P[id].y, one entry per window in `why.j`): tools/value_why.js, from the earlier nights' files. */
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto'), { execSync, execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'league.json'), 'utf8'));
const RAW = path.join(ROOT, ...(cfg.rawFolder || 'raw/2026-27').split('/'), 'values');
const HIST = path.join(RAW, 'history.json'), OUT = path.join(ROOT, 'data', 'values.js');
const ENGINE = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'engine.js'), 'utf8');
const ENGINE_V = crypto.createHash('sha1').update(ENGINE).digest('hex').slice(0, 10);
const SECS = +process.env.DP_VALUES_SECS || 900;   // a re-score stops here: the nightly stops this script after 1200 seconds, and what isn't saved by then is lost
const DAILY_DAYS = 21, SERIES = ['v', 'w', 'o', 'c'], WINDOWS = [1, 7, 30];
// Projection-model changes in the data build: see tools/model_breaks.js (the Prospect Radar shifts its history the same way)
const BREAKS = require('./model_breaks.js');
const WHY = require('./value_why.js');
const r2 = (x) => Math.round(x * 100) / 100;

// The formula changes with a date (BREAKS.tonight) for the pages: { date, note, moved, from }, moved = the owned players who stand a point or more
// somewhere else because of it, the most first: [id, before, after]. On its own, a change is tonight's value without it and with it. On a night
// that the build's projections changed too (BREAKS), nobody can take the two apart: what the site said on the night before (`from`: that night's
// files, the formulas of then) and what it said on that night, which has the night's games in it. An update that came later is in neither of the two.
// raw = the history as scored.
function updates(raw, leagueSrc, prospectsSrc, today, files, rules, breaks) {
  const n = raw.dates.length, by = (x) => Math.abs(x[2] - x[1]), list = (L) => L.filter((x) => by(x) >= 1).sort((a, b) => by(b) - by(a) || (a[0] < b[0] ? -1 : 1)).slice(0, 80);
  return rules.map((r) => {
    const out = { date: r.date, note: r.note, moved: [] }, i = raw.dates.indexOf(r.date), old = (a, b, pin) => score(a, b, pin, 0, ENGINE + '\n' + r.off).rows, late = rules.filter((x) => x.date > r.date).map((x) => x.off).join('\n');
    if (i >= 0 && Date.parse(raw.dates[n - 1]) - Date.parse(r.date) > 31 * 864e5) return out;   // in no window any more
    try {
      if (i > 0 && breaks.some((b) => b.date === r.date)) {
        const f = files.get(raw.dates[i - 1]), g = late ? files.get(r.date) : null, then = (h, off) => score(h[0], h[1], true, 0, ENGINE + '\n' + off + (g ? late : '')).rows;
        if (f) {
          const was = then(f, r.off), is = g ? then(g, '') : null, v = (id) => (is ? is[id] && is[id][0] : raw.p[id].v[i]);
          out.moved = list(Object.keys(raw.p).filter((id) => raw.p[id].o[i] && was[id] && typeof v(id) === 'number').map((id) => [id, was[id][0], v(id)])); out.from = raw.dates[i - 1];
          return out;
        }
      }
    } catch (e) { console.log('  the night before the projection update of ' + r.date + ' could not be had: ' + String(e.message).split('\n')[0].slice(0, 120)); }
    try { const was = old(leagueSrc, prospectsSrc, false); out.moved = list(Object.keys(today.rows).filter((id) => today.rows[id][2] && was[id]).map((id) => [id, was[id][0], today.rows[id][0]])); } catch (e) { console.log('!! the values without the projection update of ' + r.date + ': ' + String(e.message).split('\n')[0].slice(0, 120)); }
    return out;
  });
}

// Weeks that were over that night but not in Fantrax's table yet (Fantrax gave no answer from December 16 to 22, 2026) count with the
// result the site worked out. Without it the season sim plays such a week again, and the recap told a team that had lost 3-10-2 that
// its playoff odds had gone from 42% to 54%. (The pages say so themselves: DP.midWeekNote.) Not the last regular week: the seeds come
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
  // the season simulation as of that night (today's engine): playoff and title odds per team. None before this season's auction, as
  // on the pages (E.auctionDue): the odds chart would start at 99% for whoever has the most players signed in August
  const odds = {}; bookLate(ctx.DP);
  if (simN !== 0 && !(E.auctionDue && E.auctionDue(0))) try { (simN ? E.simSeason({ n: simN }) : E.baseSim()).forEach((r) => { odds[r.t] = [Math.round(r.po * 1000) / 1000, Math.round(r.champ * 1000) / 1000]; }); } catch (e) { /* a night the sim can't run: no odds */ }
  // the model's call for the next lineup lock (Model Scorecard): every matchup of that week as the site showed it that
  // night (each team's lineup to set, DP.weekLu in util.js, the pages' own draw: DP.bestWeekSim in pages-season.js, 3,000 weeks
  // seeded by the week and the game's place in it): win and tie chance, expected categories
  let call = null;
  try {
    const lw = E.lockWeek(), n = lw === null ? 0 : lw + 1, games = ctx.DP.meta.h2h.filter((g) => g[0] === n);
    if (games.length) {
      const r3 = (x) => Math.round(x * 1000) / 1000;
      call = { n, d: built.slice(0, 10), t: built, g: games.map((g, gi) => {
        const best = (t) => { const c = E.lineupCheck(t, lw); return c ? c.opt : E.teamWeek(E.rosters[t], lw, { injuries: true }); }, A = best(g[1]), B = best(g[2]);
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
  // tonight's build scored with tonight's engine: the call as the site makes it (never re-scored, so not from the same build a
  // second time either: the preview's engine on the live site's data, tools/rescore_staging.sh)
  if (live && snap.call) {
    hist.asCalled = hist.asCalled || {}; const c = hist.asCalled[snap.call.n];
    if (!c || c.t < snap.call.t) hist.asCalled[snap.call.n] = Object.assign({}, snap.call, { eng: ENGINE_V });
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
// every night for the last 21 days, Mondays (and the first night) before that, and the two nights around a model break:
// is the night of `d` kept when the last one is `end` and the one after it is `after`?
function kept(d, end, after) {
  const day = (x) => new Date(x + 'T12:00:00Z');
  return (day(end) - day(d)) / 864e5 <= DAILY_DAYS || day(d).getUTCDay() === 1 || BREAKS.some((b) => b.date === d || b.date === after);
}
function thin(hist) {
  const keep = hist.dates.map((d, i) => i === 0 || kept(d, hist.dates[hist.dates.length - 1], hist.dates[i + 1]));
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
  fs.writeFileSync(HIST, '{\n  "_what": ' + JSON.stringify('Market Movers history (tools/value_history.js). Per Fantrax player id, aligned with "dates": v = dynasty value, w = projected WAR this season, o = owner (team code, empty = free agent), c = contract type and 2026-27 salary; "odds" = every team\'s playoff and title odds from the season simulation that night; "calls" = per week, every matchup\'s win chance, tie chance and expected categories (first team) on the last night before the lineup lock. Every date is scored with the engine version in "engine".') +
    ',\n  "engine": ' + JSON.stringify(hist.engine) + ',\n' + (hist.from ? '  "from": ' + JSON.stringify(hist.from) + ',\n' : '') + '  "dates": ' + JSON.stringify(hist.dates) + ',\n  "odds": ' + JSON.stringify(hist.odds || {}) + ',\n  "calls": ' + JSON.stringify(hist.calls || {}) + ',\n  "asCalled": ' + JSON.stringify(hist.asCalled || {}) + ',\n  "p": {\n' + body + '\n  }\n}\n');
}
// a night whose build lost the league's rosters (Fantrax refusing requests on 2026-12-16 blanked every team) scores
// almost nobody: it isn't a night of the history (its odds and matchup calls would be wrong too)
function valued(snap) { return Object.values(snap.rows).filter((r) => Number.isFinite(r[0])).length; }   // NaN values: no rosters
function broken(snap, prev) { const n = valued(snap); return n < 300 || (prev > 0 && n < prev * 0.5); }
function tracked(hist) { const i = hist.dates.length - 1; return i < 0 ? 0 : Object.values(hist.p).filter((o) => o.v[i] !== null).length; }

// the lineup lock instants (ms) from tonight's schedule; .games = the weeks with matchups
function lockTimes() {
  const ctx = vm.createContext({ console }); ctx.window = ctx; ctx.self = ctx;
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'data', 'league.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'data', 'prospects.js'), 'utf8'), ctx);
  vm.runInContext(ENGINE, ctx);
  const E = ctx.DP.E; E.init();
  return Object.assign(E.weeks.map((w, i) => E.lockTime(i).getTime()), { games: new Set(ctx.DP.meta.h2h.map((g) => g[0])) });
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

/* This season's nights scored again from their data files in git, the newest first: the nights the history keeps (800 seasons
   each for the odds) and, for the calls, the last build before each lineup lock. The season before is another league: its
   values and title odds stay out. Out of time (secs, counted from the start of the script) it stops there: hist.from is the
   commit the next run goes on from, and the nights before it are missing until then, not mixed in with the old formulas'. */
function backfill(hist, secs) {
  const git = (c) => execSync('git ' + c, { cwd: ROOT, maxBuffer: 3e8 }).toString();
  if (git('rev-parse --is-shallow-repository').trim() === 'true') console.log('  ! shallow clone: only the nights in the fetched history can be re-scored (git fetch --unshallow for all of them)');
  const log = git('log --format=%H_%cI -- data/league.js').trim().split('\n').map((l) => { const [h, t] = l.split('_'); return { h, t, ms: Date.parse(t) }; });
  // the newest commit of each day (by the commit's own UTC date), and the last build before each lineup lock: on a lock day the
  // newest commit is usually after the lock, and its call is for the next week (eighth data audit: weeks 3, 7, 10-12)
  const locks = lockTimes(), pick = new Set(), seen = {};
  log.forEach((c) => { const d = new Date(c.ms).toISOString().slice(0, 10); if (!seen[d]) { seen[d] = 1; pick.add(c); } });
  locks.forEach((L) => { const c = log.find((x) => x.ms < L); if (c) pick.add(c); });
  const from = hist.from ? Date.parse(hist.from) : Infinity, list = log.filter((c) => pick.has(c) && c.ms <= from), week = (ms) => locks.findIndex((L) => L > ms) + 1;
  if (!list.length) return;
  const end = hist.dates[hist.dates.length - 1] || new Date(list[0].ms).toISOString().slice(0, 10);
  let ok = 0, calls = 0, next = Object.values(hist.p).filter((o) => o.v[0] !== null).length, i = 0;
  const DONE = 1, LAST_SEASON = 2;
  const night = (c, any) => {
    try {
      const league = git('show ' + c.h + ':data/league.js'), own = /"season":"(\d{4}-\d\d)"/.exec(league), t = (/"built":"([^"]+)"/.exec(league) || [0, c.t.slice(0, 16)])[1], at = t.slice(0, 10);
      if (own && cfg.season && own[1] !== cfg.season) return LAST_SEASON;
      const row = !hist.dates.includes(at) && (any || kept(at, end, hist.dates[0])), n = week(Date.parse(t + ':00Z'));
      if (!row && (!locks.games.has(n) || (hist.calls || {})[n])) return DONE;   // (a later build before the same lock made that week's call)
      const snap = score(league, git('show ' + c.h + ':data/prospects.js'), true, row ? 800 : 0);
      if (broken(snap, next)) { console.log('  ! ' + at + ' skipped: only ' + valued(snap) + ' players (a build that lost the league\'s rosters)'); return 0; }
      const was = snap.call && (hist.calls || {})[snap.call.n]; if (was && was.t >= snap.call.t) snap.call = null;
      if (row) { put(hist, snap); ok++; next = valued(snap); } else if (snap.call) { (hist.calls = hist.calls || {})[snap.call.n] = snap.call; calls++; }
      return DONE;
    } catch (e) { console.log('  ! ' + c.t.slice(0, 10) + ' (' + c.h.slice(0, 7) + ') could not be scored: ' + String(e.message).slice(0, 120)); return 0; }
  };
  delete hist.from;
  for (; i < list.length; i++) {
    if (ok && process.uptime() > secs) { hist.from = list[i].t; break; }   // one night at least each time, so it gets there
    if (night(list[i]) === LAST_SEASON) break;
  }
  // the season's first night is kept too, whatever its weekday
  if (!hist.from) for (let j = i - 1; j >= 0 && night(list[j], true) !== DONE; j--);
  console.log('  backfill: nights re-scored: ' + ok + (ok ? ' (' + hist.dates[0] + ' to ' + hist.dates[hist.dates.length - 1] + ')' : '') + ', and ' + calls + ' more for a week\'s call, ' + Math.round(process.uptime()) + ' s' +
    (hist.from ? '; out of time, the next run goes on from ' + hist.from.slice(0, 10) : ''));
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

// Why each value moved, per window (tools/value_why.js): { id: [reason for window 1, 2, ...] } and the windows it was
// worked out for. raw = the history as scored, hist = the same with projection updates left out (rebase): what the pages
// show. An earlier night's files come from git: this clone when it has the history, else a commits-only copy (the nightly's
// checkout holds the last commit only; about 0.5 MB, plus the files of the nights asked for). A night that can't be had, or
// that today's engine doesn't value as the history has it, gives no reasons for its window; nothing here stops the build.
const WHY_SECONDS = 60;   // past this no more nights are fetched (normally 5 to 15 s in all)
function nightFiles(local) {   // local: this clone only, never the network
  const os = require('os'), run = (dir, a) => execFileSync('git', a, { cwd: dir, maxBuffer: 3e8, timeout: 30000, stdio: ['ignore', 'pipe', 'ignore'], env: Object.assign({}, process.env, { GIT_TERMINAL_PROMPT: '0' }) }).toString();
  let dir = ROOT, list = null, tmp = null;
  const start = () => {
    if (list) return;
    list = [];   // git that can't answer is asked once, not once a night
    let log;
    if (run(ROOT, ['rev-parse', '--is-shallow-repository']).trim() !== 'true') log = run(ROOT, ['log', '--format=%H_%cI', '--', 'data/league.js']);
    else if (local) return;
    else {
      const url = run(ROOT, ['remote', 'get-url', 'origin']).trim(); tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-nights-')); dir = path.join(tmp, 'g');
      run(ROOT, ['clone', '--bare', '--quiet', '--filter=tree:0', '--single-branch', url, dir]);
      log = run(dir, ['log', '--first-parent', '--format=%H_%cI']);
    }
    list = log.trim().split('\n').map((l) => { const [h, t] = l.split('_'); return { h, ms: Date.parse(t) }; });
  };
  const of = (d) => list.filter((c) => c.ms < Date.parse(d + 'T00:00:00Z') + 864e5).slice(0, 1);
  return {
    // the files of several nights at once into the commits-only copy: one after the other takes three times as long
    warm(days) {
      start(); if (!tmp) return;
      const hs = [...new Set(days.map((d) => (of(d)[0] || {}).h).filter(Boolean))];
      try { execFileSync('sh', ['-c', 'for h in "$@"; do (git show $h:data/league.js; git show $h:data/prospects.js) >/dev/null 2>&1 & done; wait', 'sh', ...hs], { cwd: dir, timeout: 30000, stdio: 'ignore' }); } catch (e) { /* get() asks again, one by one */ }
    },
    // the last build of day d: the newest commit of that day, or one just after midnight for a build that started before it
    get(d) {
      start();
      const end = Date.parse(d + 'T00:00:00Z') + 864e5, before = of(d), after = list.filter((c) => c.ms >= end && c.ms < end + 6 * 36e5).reverse().slice(0, 5);
      for (const c of before.concat(after)) {
        const league = run(dir, ['show', c.h + ':data/league.js']), m = /"built":"(\d{4}-\d\d-\d\d)/.exec(league);
        if (m && m[1] === d) return [league, run(dir, ['show', c.h + ':data/prospects.js'])];
        if (m && m[1] > d) break;
      }
      return null;
    },
    done() { if (tmp) try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* the temp folder goes with the job */ } }
  };
}
function whyMoved(raw, hist, ref, leagueSrc, prospectsSrc, given) {   // given: the night files to read, for the caller to put away
  const t0 = Date.now(), n = hist.dates.length, out = { j: [], p: {} }, worlds = {}, files = given || nightFiles();
  const W = WHY.world(leagueSrc, prospectsSrc, ENGINE, false);
  const at = (i) => {
    const d = raw.dates[i];
    if (i === n - 1) return W;
    if (d in worlds) return worlds[d];
    worlds[d] = null;
    if (Date.now() - t0 > WHY_SECONDS * 1000) { console.log('  why: no time left for ' + d); return null; }
    try {
      const f = files.get(d); if (!f) { console.log('  why: no build of ' + d + ' in git'); return null; }
      const w = WHY.world(f[0], f[1], ENGINE, true);
      // the history's value that night and this file's must be the same thing
      let same = 0, all = 0; Object.keys(raw.p).forEach((id) => { const v = raw.p[id].v[i]; if (v !== null && w.P[id]) { all++; if (Math.abs(w.DV[id] - v) < 0.011) same++; } });
      if (all < 300 || same < 0.97 * all) { console.log('  why: ' + d + ' is valued differently in the history (' + same + ' of ' + all + ' the same)'); return null; }
      worlds[d] = w;
    } catch (e) { console.log('  why: ' + d + ' could not be read: ' + String(e.message).split('\n')[0].slice(0, 120)); }
    return worlds[d];
  };
  try {
    const first = Math.min(...ref.filter((i, j) => j)), need = new Set(ref.filter((i, j) => j && i < n - 1));
    BREAKS.forEach((b) => { const k = hist.dates.indexOf(b.date); if (k > first) { need.add(k - 1); need.add(k); } });
    try { files.warm([...need].filter((i) => i < n - 1).map((i) => raw.dates[i])); } catch (e) { console.log('  why: the earlier nights are out of reach: ' + String(e.message).split('\n')[0].slice(0, 120));  return out; }
    ref.forEach((i0, j) => {
      if (!j || i0 >= n - 1) return;
      // a projection update inside the window: compared up to the night before it, and again from its night on
      const cut = BREAKS.map((b) => hist.dates.indexOf(b.date)).filter((k) => k > i0).sort((a, b) => a - b), ends = [i0].concat(...cut.map((k) => [k - 1, k]), [n - 1]), segs = [];
      for (let k = 0; k < ends.length; k += 2) if (ends[k] !== ends[k + 1]) segs.push([at(ends[k]), at(ends[k + 1])]);
      if (!segs.length || segs.some((s) => !s[0] || !s[1])) return;
      const shown = {};
      Object.keys(hist.p).forEach((id) => {
        const v = hist.p[id].v, r = raw.p[id].v; if (v[i0] === null || v[i0] === undefined || v[n - 1] === null) return;
        if (cut.some((k) => r[k] === null || r[k - 1] === null)) return;   // no step to leave out: his change has the update in it
        shown[id] = v[n - 1] - v[i0];
      });
      const R = WHY.reasons(W, segs, shown); out.j.push(j);
      Object.keys(R).forEach((id) => { (out.p[id] = out.p[id] || [])[j - 1] = R[id]; });
    });
  } finally { if (!given) files.done(); }
  Object.values(out.p).forEach((a) => { for (let k = 0; k < a.length; k++) if (!a[k]) a[k] = 0; });
  console.log('  why values moved: ' + Object.keys(out.p).length + ' players, windows ' + (out.j.join(' ') || 'none') + ', ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
  return out;
}

function main() {
  BREAKS.keep();
  const doBackfill = process.argv.includes('--backfill');
  const leagueSrc = fs.readFileSync(path.join(ROOT, 'data', 'league.js'), 'utf8'), prospectsSrc = fs.readFileSync(path.join(ROOT, 'data', 'prospects.js'), 'utf8');
  const today = score(leagueSrc, prospectsSrc, false);
  let hist = { engine: ENGINE_V, dates: [], p: {} };
  const old = fs.existsSync(HIST) ? JSON.parse(fs.readFileSync(HIST, 'utf8')) : null;
  if (!doBackfill && old) hist = old;
  const asCalled = (old && old.asCalled) || {};   // calls as made: kept through every re-score
  let stale = hist.engine !== ENGINE_V, again = doBackfill;
  if ((stale || hist.from) && !doBackfill) {
    // the valuation changed: re-score every night with it so old and new values compare. The nightly job checks out
    // only the last commit, so fetch the history first (about 250 MB; only on the nights the engine changed).
    console.log(stale ? 'value history was scored with engine ' + hist.engine + ', the engine is now ' + ENGINE_V + ': re-scoring every night' :
      'the nights up to ' + hist.from.slice(0, 10) + ' are still to be re-scored: going on from there');
    try {
      if (execSync('git rev-parse --is-shallow-repository', { cwd: ROOT }).toString().trim() === 'true') execSync('git fetch --unshallow --quiet origin', { cwd: ROOT, stdio: 'inherit', timeout: Math.max(60, Math.round(SECS - process.uptime())) * 1000 });
      again = true;
    } catch (e) { console.log('!! could not fetch the history (' + String(e.message).slice(0, 100) + '): run  node tools/value_history.js --backfill  in a full clone'); }
  }
  if (again) {
    if (stale || doBackfill) hist = { engine: ENGINE_V, dates: [], p: {}, asCalled };   // nothing of the old formulas' but the calls as made
    backfill(hist, doBackfill ? Infinity : SECS); stale = false;
  }
  try { fillAsCalled(hist, process.argv.includes('--as-called')); } catch (e) { console.log('!! as-called calls: ' + String(e.message).slice(0, 120)); }
  if (broken(today, tracked(hist))) console.log('!! tonight\'s build has only ' + valued(today) + ' players (the league\'s rosters are missing): the history keeps its last good night');
  else put(hist, today, true);
  thin(hist);
  save(hist);
  const raw = hist; hist = rebase(hist);
  // data/values.js: value at every kept date; WAR, owner and contract only at the comparison dates (now, 1, 7, 30 days
  // back, first night) to keep the file small
  const n = hist.dates.length, lastT = new Date(hist.dates[n - 1] + 'T12:00:00Z').getTime();
  const back = (days) => { let b = 0; hist.dates.forEach((d, i) => { if (new Date(d + 'T12:00:00Z').getTime() <= lastT - days * 864e5) b = i; }); return b; };
  const ref = [n - 1].concat(WINDOWS.map(back)).concat([0]);
  let why = { j: [], p: {} }, upd = []; const files = nightFiles();
  if (!stale && hist.dates[n - 1] === today.date && !broken(today, 0)) try { why = whyMoved(raw, hist, ref, leagueSrc, prospectsSrc, files); } catch (e) { console.log('!! no reasons for the moves: ' + String(e.message).split('\n')[0].slice(0, 160)); }
  try { upd = updates(raw, leagueSrc, prospectsSrc, today, files, BREAKS.tonight, BREAKS); } finally { files.done(); }
  const P = {};
  // tonight's players, plus anyone a team owned on one of the comparison nights: a player dropped since and now worth
  // under 0.5 isn't scored tonight, but his old team's total that night counted him (V.teams, the chart), so the team
  // value then needs him too
  const ids = new Set(Object.keys(today.rows));
  Object.keys(hist.p).sort().forEach((id) => { const o = hist.p[id]; if (ref.some((i) => o.o[i] && o.v[i] !== null)) ids.add(id); });
  ids.forEach((id) => {
    const o = hist.p[id]; if (!o) return;
    P[id] = { v: o.v, m: ref.map((i) => (o.v[i] === null ? null : [o.w[i], o.o[i], o.c[i]])) };
    if (why.p[id]) P[id].y = why.p[id];
  });
  // each team's total value on every kept night (the players it owned that night)
  const teams = {};
  Object.keys(hist.p).sort().forEach((id) => {   // (in the saved file's order: the sums' last digit goes by it)
    const o = hist.p[id];
    o.o.forEach((t, i) => { if (t && o.v[i] !== null) { (teams[t] = teams[t] || new Array(n).fill(0))[i] += o.v[i]; } });
  });
  Object.keys(teams).forEach((t) => { teams[t] = teams[t].map((x) => Math.round(x * 10) / 10); });
  const out = { built: new Date().toISOString().slice(0, 16), engine: ENGINE_V, stale: stale, half: hist.from ? 1 : undefined, dates: hist.dates, ref: ref, windows: WINDOWS, why: { min: WHY.MIN, j: why.j }, teams: teams, odds: hist.odds || {}, calls: hist.calls || {}, asCalled: hist.asCalled || {}, breaks: BREAKS.filter((b) => hist.dates.indexOf(b.date) > 0), rules: upd, p: P };
  const js = '/* generated by tools/value_history.js - do not edit */\nwindow.DP=window.DP||{};DP.values=' + JSON.stringify(out) + ';\n';
  const strip = (s) => s.replace(/"built":"[^"]*"/, '');
  if (!fs.existsSync(OUT) || strip(fs.readFileSync(OUT, 'utf8')) !== strip(js)) fs.writeFileSync(OUT, js);
  console.log('Market Movers: ' + Object.keys(P).length + ' players, ' + n + ' dates (' + hist.dates[0] + ' to ' + hist.dates[n - 1] + '), ' + Math.round(js.length / 1024) + ' KB');
}
if (require.main === module) main();
else module.exports = { updates, nightFiles, whyMoved, score, bookLate, ENGINE };   // tools/test/check_why.js
