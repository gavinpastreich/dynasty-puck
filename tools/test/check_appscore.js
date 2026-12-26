// The app's own weekly scoring (assets/js/fx-score.js) against the real season: every finished week's locked lineups
// (Fantrax's Active players, raw/2026-27/weekly/week_NN.json) scored from the NHL game logs (data/gl/*.js), compared
// with the live scoreboard's totals for the same lineups (tools/scoreboard.py, from the NHL's summary reports) and with
// Fantrax's official category records (DP.league.fxWeeks). Then the lock itself: the clock keeps the lineups once, at
// the lock, and a week the app didn't lock keeps no lineups.
//   node tools/test/check_appscore.js            (VERBOSE=1 for every check)
const path = require('path'), fs = require('fs');
const ROOT = process.env.DP_ROOT || path.join(__dirname, '..', '..');
const C = require(path.join(ROOT, 'tools', 'app-server', 'clock.js'));
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } else if (process.env.VERBOSE) console.log('ok  ', m); };

const K = C.make(ROOT), DP = K.app(), FX = DP.FX, E = DP.E;
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'league.json'), 'utf8'));
const WDIR = path.join(ROOT, cfg.rawFolder || 'raw/2026-27', 'weekly');
const files = fs.existsSync(WDIR) ? fs.readdirSync(WDIR).filter((f) => /^week_\d+\.json$/.test(f)).sort() : [];
ok(Object.keys(DP.gl || {}).length >= 30, 'the game logs are loaded (' + Object.keys(DP.gl || {}).length + ' NHL teams)');
const thru = FX.glThru();

// category by category: exact counts must match; Cor (per game here, per week there; counted or both the model) and minutes nearly
const EXACT = ['G', 'A', 'GA2', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'W', 'GA', 'SA', 'SHO', 'GGP', 'PtD'];
const cnt = { cells: 0, same: 0, off: {} }, cor = [], toi = [];
let weeks = 0, games = 0, gSame = 0, cats = 0, cSame = 0;
const worst = [], svx = [];
for (const f of files) {
  const wk = JSON.parse(fs.readFileSync(path.join(WDIR, f), 'utf8'));
  const w = wk.n - 1;
  if (!wk.final || !E.weeks[w] || thru === null || thru < E.dayIndex(E.weeks[w].end)) continue;
  weeks++;
  // the locked lineups, with no slots (as the archive keeps them): Pt-D from the player's position, as the scoreboard
  // does without slots
  const lus = { t: {} };
  Object.keys(wk.teams).forEach((t) => { const o = {}; (wk.teams[t].active || []).forEach((id) => { o[id] = ''; }); lus.t[t] = o; });
  const sc = FX.scoreWeek(w, lus);
  for (const t of Object.keys(wk.teams)) {
    const a = sc.tot[t], b = wk.teams[t].tot || {};
    for (const k of EXACT) {
      cnt.cells++;
      if (Math.abs((a[k] || 0) - (b[k] || 0)) < 1e-6) cnt.same++;
      else { cnt.off[k] = (cnt.off[k] || 0) + 1; if (worst.length < 12) worst.push('wk' + wk.n + ' ' + t + ' ' + k + ' app ' + a[k] + ' vs ' + b[k]); }
    }
    cor.push(Math.abs(a.Cor - (b.Cor || 0))); toi.push(Math.abs(a.GTOI - (b.GTOI || 0)));
    if (a.SVx) svx.push(a);
  }
  // each matchup's category record against Fantrax's official one
  const fx = (DP.league.fxWeeks || {})[wk.n] || {};
  for (const g of sc.games) {
    const o = fx[g.a]; if (!o) continue;
    games++;
    if (o[0] === g.sa.W && o[1] === g.sa.L && o[2] === g.sa.T) gSame++;
    // the scoreboard's own categories for the same matchup (what the standings page rebuilds)
    const va = E.weekVec(wk.teams[g.a].tot), vb = E.weekVec(wk.teams[g.b].tot), r0 = E.catResults(va, vb);
    r0.forEach((x, c) => { cats++; if (x === g.r[c]) cSame++; });
  }
}
const pct = (a, b) => (b ? (100 * a / b).toFixed(1) : '–') + '%';
const avg = (v) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0);
console.log('weeks scored: ' + weeks + ' (game logs through league day ' + thru + ')');
console.log('team-week totals equal to the scoreboard\'s: ' + cnt.same + ' of ' + cnt.cells + ' (' + pct(cnt.same, cnt.cells) + ')' + (Object.keys(cnt.off).length ? ', differences in ' + JSON.stringify(cnt.off) : ''));
if (worst.length && process.env.VERBOSE) console.log('  ' + worst.join('\n  '));
console.log('Cor: mean absolute difference ' + avg(cor).toFixed(2) + ' (both counted from play-by-play when the days are; else the model); goalie minutes ' + avg(toi).toFixed(2));
console.log('category results equal to the scoreboard\'s: ' + cSame + ' of ' + cats + ' (' + pct(cSame, cats) + ')');
console.log('matchup records equal to Fantrax\'s official ones: ' + gSame + ' of ' + games + ' (' + pct(gSame, games) + ')');
ok(weeks >= 5, 'at least five finished weeks to check (' + weeks + ')');
ok(cnt.same / Math.max(1, cnt.cells) >= 0.97, 'the app\'s totals match the scoreboard\'s on 97%+ of counting categories (' + pct(cnt.same, cnt.cells) + ')');
ok(avg(cor) < 3, 'Cor within 3 a team-week on average (' + avg(cor).toFixed(2) + ')');
ok(cSame / Math.max(1, cats) >= 0.97, 'category results match the scoreboard\'s on 97%+ (' + pct(cSame, cats) + ')');
ok(gSame / Math.max(1, games) >= 0.85, 'matchup records match Fantrax\'s official ones on 85%+ (' + pct(gSame, games) + ')');
// save %: the NHL's saves over shots (a goal isn't always a shot on goal), as Fantrax scores it, not 1 - GA/SA
ok(svx.length >= 1 && svx.every((a) => a.SVx > 0 && Math.abs(E.weekVec(a)[13] - (a.SA - a.GA + a.SVx) / a.SA) < 1e-12), 'save % from the NHL\'s saves where a goal wasn\'t a shot (' + svx.length + ' team-weeks)');
ok(E.weekVec({ GA: 10, SA: 100, GTOI: 120 })[13] === 0.9, 'a week without saves kept scores 1 - GA/SA');

// ---- the lock: a league begun before a week's lock keeps its lineups at the lock, once; Pt-D from D slots only
{
  const w = E.nowWeek();
  const s = FX.freshDoc(); s.at = '2026-09-01T00:00:00Z'; FX._set(s);
  const made = FX.lockLineups();
  ok(w >= 0 ? made.length === 1 && made[0] === w : made.length === 0, 'the clock keeps the lineups of the week that locked (' + JSON.stringify(made) + ', week ' + (w + 1) + ')');
  if (w >= 0) {
    const lu = FX.st().lus[w], t0 = E.teams[0];
    ok(lu && lu.t[t0] && Object.keys(lu.t[t0]).length > 0 && Object.values(lu.t[t0]).every((x) => x === 'F' || x === 'D' || x === 'G'), 'starters only, with their slots');
    ok(FX.lockLineups().length === 0, 'once: a second run keeps the first lineups');
    // a lineup change after the lock doesn't reach the locked week
    const before = JSON.stringify(FX.st().lus[w]);
    const p = FX.roster(t0).find((x) => FX.slot(x) === 'F'); FX.st().slot[p.id] = 'BN';
    ok(JSON.stringify(FX.st().lus[w]) === before, 'a lineup change after the lock doesn\'t change the locked week');
    // Pt-D: a defenseman's points count from a D slot, not from F
    const dman = Object.keys(lu.t[t0]).map((id) => E.byId[id]).find((x) => x && x.D && (FX.scoreTeam({ [x.id]: 'D' }, w - 1 >= 0 ? w - 1 : w).tot.G + FX.scoreTeam({ [x.id]: 'D' }, w - 1 >= 0 ? w - 1 : w).tot.A) > 0);
    if (dman) {
      const wq = w - 1 >= 0 ? w - 1 : w, inD = FX.scoreTeam({ [dman.id]: 'D' }, wq).tot, inF = FX.scoreTeam({ [dman.id]: 'F' }, wq).tot;
      ok(inD.PtD === inD.G + inD.A && inF.PtD === 0 && inF.G === inD.G, 'Pt-D counts a defenseman\'s points from a D slot only (' + dman.n + ': ' + inD.PtD + ' / ' + inF.PtD + ')');
    }
    const sc = FX.scoreWeek(w);
    // 15 categories a side; one side's wins are the other's losses, except a goalie-minimum category both teams lose
    // when both are short (E.catResults: -2), at most E.GMIN's categories (PuckLuck and BULLIES mid-week 12)
    const nMin = E.CATS.filter((_, c) => E.GMIN[c]).length, dbl = (g) => g.sa.L - g.sb.W;
    ok(sc && sc.games.length === 7 && sc.games.every((g) => g.sa.W + g.sa.L + g.sa.T === 15 && g.sb.W + g.sb.L + g.sb.T === 15 && g.sa.T === g.sb.T &&
      dbl(g) === g.sb.L - g.sa.W && dbl(g) >= 0 && dbl(g) <= nMin), 'the week is scored: 7 matchups, 15 categories each (' + (sc && sc.games.length) + ')');
  }
  const late = FX.freshDoc(); late.at = new Date().toISOString(); FX._set(late);
  ok(FX.lockLineups().length === 0 && !(FX.st().lus || {})[w], 'a league begun after the lock doesn\'t take that week\'s lineups (they were set elsewhere)');
}

// ---- a locked starter who leaves mid-week counts through the day of the move, not after (a finished week)
{
  const wq = E.nowWeek() - 1;
  if (wq >= 0) {
    const s = FX.freshDoc(); s.at = '2026-09-01T00:00:00Z'; FX._set(s);
    const t = {}; E.teams.forEach((tm) => { const o = {}; FX.roster(tm).forEach((p) => { const sl = FX.slot(p); if (sl === 'F' || sl === 'D' || sl === 'G') o[p.id] = sl; }); t[tm] = o; });
    s.lus = { [wq]: { at: E.lockTime(wq).toISOString(), t } };
    const d0 = E.dayIndex(E.weeks[wq].start), dCut = d0 + 2, day = (k) => new Date(Date.parse(E.weeks[wq].start + 'T17:00:00Z') + (k - d0) * 864e5).toISOString();
    let pick = null;
    for (const tm of E.teams) {
      for (const id of Object.keys(t[tm])) {
        const p = E.byId[id]; if (!p || p.G) continue;
        const full = FX.scoreTeam({ [id]: t[tm][id] }, wq).pl[id], part = FX.scoreTeam({ [id]: t[tm][id] }, wq, { [id]: dCut }).pl[id];
        if (full && part && part[0] > 0 && part[0] < full[0]) { pick = { p, tm, full, part }; break; }
      }
      if (pick) break;
    }
    ok(!!pick, 'a starter with games on both sides of the move day (' + (pick ? pick.p.n : 'none') + ')');
    if (pick) {
      const { p, tm } = pick, cutTot = FX.scoreTeam(t[tm], wq, { [p.id]: dCut }).tot;
      ok(FX.etDay('2026-12-02T04:30:00Z') === E.dayIndex('2026-12-01') && FX.etDay('2026-12-02T05:30:00Z') === E.dayIndex('2026-12-02'), 'the league\'s days are Eastern time');
      FX.drop(p); const e = FX.st().log[0]; e.d = day(dCut);
      let sc = FX.scoreWeek(wq);
      ok(sc.left[p.id] && sc.left[p.id][0] === tm && sc.left[p.id][1] === dCut && sc.left[p.id][2] === 'dropped', 'the drop is read from the log: team, day, how (' + JSON.stringify(sc.left[p.id]) + ')');
      ok(sc.pl[tm][p.id][0] === pick.part[0] && JSON.stringify(sc.tot[tm]) === JSON.stringify(cutTot), 'his games after the drop day don\'t count (' + pick.part[0] + ' of ' + pick.full[0] + ' games)');
      ok(FX.reverse(e, 'test') === '' && !FX.scoreWeek(wq).left[p.id] && FX.scoreWeek(wq).pl[tm][p.id][0] === pick.full[0], 'a move the commissioner reversed doesn\'t count: all his games are back');
      FX.drop(p); FX.st().log[0].d = E.lockTime(wq + 1 < E.NW ? wq + 1 : wq).toISOString();
      ok(!FX.scoreWeek(wq).left[p.id], 'a move after the week\'s last lock doesn\'t touch that week');
      FX.st().log[0].d = day(dCut);
      // a commissioner's roster change (and its undo)
      const fake = { d: day(dCut + 1), kind: 'commish', team: tm, t: 'test', cm: { type: 'p', id: p.id, before: { own: tm }, after: { own: null } } };
      FX.st().log.splice(1, 0, fake);
      ok(FX.scoreWeek(wq).left[p.id][1] === dCut, 'the first move that took him away counts');
      FX.st().log.shift();
      ok(FX.scoreWeek(wq).left[p.id][2] === 'moved by the commissioner' && FX.scoreWeek(wq).left[p.id][1] === dCut + 1, 'a commissioner\'s roster change counts too');
      fake.cm.undone = '2026-12-01T00:00:00Z';
      ok(!FX.scoreWeek(wq).left[p.id], '...unless the commissioner undid it');
      delete fake.cm.undone;
      // kept at the next lock: the log can lose it after that
      const lk = FX.lockLineups(), kept = (FX.st().lus[wq] || {}).out;
      ok(lk.length === 1 && kept && kept[p.id] && kept[p.id][1] === dCut + 1, 'the next lock keeps who left the week before (' + JSON.stringify(kept && kept[p.id]) + ')');
      FX.st().log = [];
      ok(FX.scoreWeek(wq).left[p.id] && FX.scoreWeek(wq).left[p.id][1] === dCut + 1, 'with the log emptied, the week still knows');
    }
  }
}

// tonight's games from the live file (score.json live.gl): a day after the logs counts on top of them, a day the logs
// already have is taken from the logs, and the logs' last day doesn't move (a week isn't final on live lines)
{
  const thru0 = FX.glThru(), d = thru0 + 1, wl = E.weeks.findIndex((wk) => E.dayIndex(wk.start) <= d && d <= E.dayIndex(wk.end));
  const sk = E.P.filter((p) => !p.G && p.nhl && p.nt).slice(0, 2), gk = E.P.filter((p) => p.G && p.nhl && p.nt)[0];
  if (wl >= 0 && sk.length === 2 && gk) {
    const lu = {}; sk.forEach((p) => { lu[p.id] = 'F'; }); lu[gk.id] = 'G';
    // the baseline without any live file: the real score.json may already carry lines for that night
    const keep = DP.league.score; DP.league.score = null; const base = FX.scoreTeam(lu, wl).tot;
    const iso = (x) => E.dateOfDay(x).toISOString().slice(0, 10);
    const gl = {}; gl[sk[0].nhl] = [sk[0].nt, 'XXX', 1, 2, 1, 0, 4, 1, 3, 1, 0, 5]; gl[sk[1].nhl] = [sk[1].nt, 'XXX', 0, 0, 0, 2, 1, 0, 0, 2, 1, -3];
    gl[gk.nhl] = [gk.nt, 'XXX', 1, 1, 1, 2, 30, 0, 60];
    DP.league.score = { week: wl + 1, asOf: new Date().toISOString(), teams: {}, live: { date: iso(d), games: [{ st: 'live' }], gl: gl } };
    const t1 = FX.scoreTeam(lu, wl).tot, lv = FX.glLive();
    ok(lv && lv.d === d && lv.n === 3 && lv.live === 1, 'the live lines are read (' + JSON.stringify(lv) + ')');
    ok(t1.G === base.G + 2 && t1.A === base.A + 1 && t1.SOG === base.SOG + 5 && t1.Cor === Math.round((base.Cor + 2) * 100) / 100 && t1.SGP === base.SGP + 2 &&
       t1.W === base.W + 1 && t1.GA === base.GA + 2 && t1.SA === base.SA + 30 && t1.GGP === base.GGP + 1, 'tonight\'s lines add to the week');
    ok(FX.glThru() === thru0, 'the logs\' last day doesn\'t move (a week isn\'t final on live lines)');
    const sw = FX.scoreWeek(wl, { t: { [E.teams[0]]: lu } });
    ok(sw.live && sw.live.d === d && !sw.final, 'the week says it has live lines and isn\'t final');
    // a day the logs already have: the logs win, nothing is added twice
    const g2 = {}; Object.keys(gl).forEach((k) => { g2[k] = gl[k].slice(); });
    const old = Object.keys(DP.gl).map((t) => DP.gl[t]).find((f) => f && f.p && Object.keys(f.p).length);
    const pid = old && Object.keys(old.p).find((id) => E.byId[id] && !E.byId[id].G && E.byId[id].nhl), row = pid && old.p[pid][old.p[pid].length - 1];
    if (row) {
      const dd = row[0] + E.dayIndex(old.day0), w2 = E.weeks.findIndex((wk) => E.dayIndex(wk.start) <= dd && dd <= E.dayIndex(wk.end)), lu2 = { [pid]: 'F' };
      DP.league.score = null; const b2 = FX.scoreTeam(lu2, w2).tot;
      const g3 = {}; g3[E.byId[pid].nhl] = [row[1], row[2], row[3], 9, 9, 9, 9, 9, 9, 9, 9, 9];
      DP.league.score = { week: w2 + 1, asOf: new Date(Date.now() + 1000).toISOString(), teams: {}, live: { date: iso(dd), games: [{ st: 'final' }], gl: g3 } };
      ok(JSON.stringify(FX.scoreTeam(lu2, w2).tot) === JSON.stringify(b2) && FX.glLive() === null, 'a game the logs already have isn\'t counted twice (the logs win)');
    }
    DP.league.score = { week: wl + 1, asOf: new Date(Date.now() + 2000).toISOString(), test: true, teams: {}, live: { date: iso(d), games: [], gl: gl } };
    ok(FX.glLive() === null, 'a test file\'s lines are ignored');
    DP.league.score = null;
    ok(JSON.stringify(FX.scoreTeam(lu, wl).tot) === JSON.stringify(base), 'without the live file the week is the logs\' alone');
    DP.league.score = keep;
  }
}

console.log((fails ? 'FAILED ' + fails + ' of ' : 'passed ') + n + ' checks (the app\'s own scoring)');
process.exit(fails ? 1 : 0);
