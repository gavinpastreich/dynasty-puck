/* Dynasty Puck app prototype - the league's own weekly scoring, so the app needs no other site to keep score.
 *
 * At each weekly lock the league clock keeps every team's starters as they were (s.lus[week] = {at, t: {team: {player
 * id: slot}}}: F, D and G slots only; FX.lockLineups, run by FX.runDue: the league server in a shared league, the app in
 * the sandbox). The week is then scored from the NHL game logs (data/gl/<NHL team>.js, nightly from
 * tools/research/game_log.py: every game's line in the league's categories, Cor counted from the NHL play-by-play by
 * tools/pbp_cor.py, or the published Cor model for a day not counted, the same as the live scoreboard), the way tools/scoreboard.py scores Fantrax's locked lineups:
 * every game a locked starter plays that week counts, Pt-D counts points from D slots only, goalies' games count toward
 * the goalie minimum, GAA and SV% come from the week's goals, shots and minutes. Matchups are E.catResults on E.weekVec,
 * as in the standings. A starter dropped or traded mid-week counts through the day of the move (FX.lusOut). Weeks that locked before the league started in the app have no lineups here and keep Fantrax's
 * official results. Checked against Fantrax's real weeks by tools/test/check_appscore.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, FX = DP.FX;
  if (!FX) return;
  var KEYS = ['PtD', 'G', 'A', 'GA2', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor', 'W', 'GA', 'SA', 'SHO', 'GGP', 'GTOI', 'SGP', 'SVx'];
  var SK = ['G', 'A', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor'];

  // ------------------------------------------------------------------ the game logs
  // every NHL team a player is on; the files are loaded once (on a page that needs them; the league server has them all)
  FX.glTeams = function () { var o = {}; DP.E.P.forEach(function (p) { if (p.nt && /^[A-Z]{2,3}$/.test(p.nt)) o[p.nt] = 1; }); return Object.keys(o).sort(); };
  var tried = {}, waiting = [];
  FX.glReady = function () { return FX.glTeams().every(function (t) { return (DP.gl && DP.gl[t]) || tried[t] === 1; }); };   // loaded, or tried and missing
  FX.glLoad = function (cb) {
    if (FX.glReady()) { if (cb) cb(); return; }
    if (cb) waiting.push(cb);
    FX.glTeams().forEach(function (t) {
      if ((DP.gl && DP.gl[t]) || tried[t] === 'loading') return;
      tried[t] = 'loading';
      var s = document.createElement('script'), end = function () { tried[t] = 1; if (FX.glReady()) { var w = waiting; waiting = []; idx = null; w.forEach(function (f) { try { f(); } catch (e) { /* a page gone */ } }); } };
      s.src = 'data/gl/' + t + '.js?v=' + encodeURIComponent((DP.meta && DP.meta.built) || '');
      s.onload = end; s.onerror = end; document.head.appendChild(s);
    });
  };
  // tonight's games: the live file (score.json, rewritten every few minutes on game nights) carries every player's line
  // so far tonight in the same row format (live.gl, {NHL id: row without the day}; tools/scoreboard.py live_day)
  function liveFeed() { var sc = DP.league.score, lv = sc && !sc.test && sc.live; return lv && lv.gl && lv.date ? lv : null; }
  // every player's games across the team files (a player traded in the NHL is in two), on the league's day numbers,
  // then tonight's live lines for a day the files don't have yet (the nightly log replaces them once it has the day)
  var idx = null, idxN = '';
  function index() {
    var files = DP.gl || {}, lv = liveFeed(), n = Object.keys(files).length + '|' + (lv ? DP.league.score.asOf + '|' + lv.date : '');
    if (idx && idxN === n) return idx;
    var E = DP.E, o = {}, seen = {}, last = null;
    Object.keys(files).forEach(function (t) {
      var f = files[t], off = E.dayIndex(f.day0);
      Object.keys(f.p || {}).forEach(function (id) {
        (f.p[id] || []).forEach(function (r) {
          var d = r[0] + off, k = id + '|' + d + '|' + r[2]; if (seen[k]) return; seen[k] = 1;
          (o[id] = o[id] || []).push({ d: d, r: r });
          if (last === null || d > last) last = d;
        });
      });
    });
    idx = o; idxN = n; idx._last = last; idx._live = null;
    if (lv) {
      var d = E.dayIndex(lv.date), byNhl = {}, got = 0;
      E.P.forEach(function (p) { if (p.nhl) byNhl[p.nhl] = p.id; });
      Object.keys(lv.gl).forEach(function (nhl) {
        var id = byNhl[nhl], row = lv.gl[nhl]; if (!id || !row) return;
        var k = id + '|' + d + '|' + row[1]; if (seen[k]) return; seen[k] = 1;
        (o[id] = o[id] || []).push({ d: d, r: [d].concat(row), live: 1 }); got++;
      });
      if (got) {
        var gs = lv.games || [];
        idx._live = { d: d, date: lv.date, asOf: DP.league.score.asOf, n: got, live: gs.filter(function (g) { return g.st === 'live'; }).length,
          final: gs.filter(function (g) { return g.st === 'final'; }).length, games: gs.length };
      }
    }
    return idx;
  }
  // tonight's live lines in the scoring ({d, date, asOf, n players, live / final / games}), or null: none, or the
  // nightly logs already have that day
  FX.glLive = function () { return index()._live || null; };
  // the last day (league day number) with games in the logs: a week is final once its last day is in
  FX.glThru = function () { var x = index(); return x._last === undefined ? null : x._last; };

  // ------------------------------------------------------------------ scoring
  // one team's week from its locked starters ({player id: slot}): the totals the standings use and each player's line
  // (skaters [GP, G, A, PIM, SOG, STP, Hit, Blk, Tk, Cor], goalies [GP, W, GA, SA, SHO, minutes])
  FX.scoreTeam = function (lu, w, cut) {
    var E = DP.E, wk = E.weeks[w], tot = {}, pl = {}, ix = index(); cut = cut || {};
    KEYS.forEach(function (k) { tot[k] = 0; });
    if (!wk) return { tot: tot, pl: pl };
    var a = E.dayIndex(wk.start), b = E.dayIndex(wk.end);
    Object.keys(lu || {}).forEach(function (id) {
      var p = E.byId[id], slot = lu[id], line = null, svx = 0; if (!p) return;
      (ix[id] || []).forEach(function (x) {
        if (x.d < a || x.d > b || (cut[id] !== undefined && x.d > cut[id])) return;
        var r = x.r;
        if (p.G) { line = line || [0, 0, 0, 0, 0, 0]; line[0]++; line[1] += r[5]; line[2] += r[6]; line[3] += r[7]; line[4] += r[8]; line[5] += r[9]; if (r[10] != null) svx += r[10] - (r[7] - r[6]); }
        else { line = line || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; line[0]++; for (var i = 1; i <= 9; i++) line[i] += r[i + 3] || 0; }
      });
      if (!line) return;
      if (p.G) { tot.W += line[1]; tot.GA += line[2]; tot.SA += line[3]; tot.SHO += line[4]; tot.GGP += line[0]; tot.GTOI += line[5]; tot.SVx += svx; line[5] = Math.round(line[5] * 10) / 10; }
      else {
        if (slot === 'D' || (!slot && p.D)) tot.PtD += line[1] + line[2];   // Pt-D: points from the D slots
        SK.forEach(function (k, i) { tot[k] += line[i + 1]; });
        tot.GA2 += 2 * line[1] + line[2]; tot.SGP += line[0];
        line[9] = Math.round(line[9] * 10) / 10;
      }
      pl[id] = line;
    });
    KEYS.forEach(function (k) { tot[k] = Math.round(tot[k] * 100) / 100; });
    return { tot: tot, pl: pl };
  };
  // a matchup's category record from one side: r from E.catResults (1 win, -1 loss, 0 tie, -2 both lose)
  FX.wlt = function (r, side) { var o = { W: 0, L: 0, T: 0 }; r.forEach(function (x) { var y = x === -2 ? -2 : x * side; if (y === 1) o.W++; else if (y === -1 || y === -2) o.L++; else o.T++; }); return o; };
  // a week scored from locked lineups (default: the app's own for that week); null when the app didn't lock it
  FX.scoreWeek = function (w, lus) {
    var E = DP.E, mine = !lus; lus = lus || ((FX.st().lus || {})[w]);
    if (!lus || !lus.t || !E.weeks[w]) return null;
    var left = lus.out || (mine ? FX.lusOut(w) : {});
    var lvx = FX.glLive(), wk0 = E.dayIndex(E.weeks[w].start), wk1 = E.dayIndex(E.weeks[w].end);
    var out = { w: w, at: lus.at || '', tot: {}, pl: {}, vec: {}, games: [], thru: FX.glThru(), left: left, live: lvx && lvx.d >= wk0 && lvx.d <= wk1 ? lvx : null };
    Object.keys(lus.t).forEach(function (t) {
      var cut = {}; Object.keys(left).forEach(function (id) { if (left[id][0] === t) cut[id] = left[id][1]; });
      var x = FX.scoreTeam(lus.t[t], w, cut); out.tot[t] = x.tot; out.pl[t] = x.pl; out.vec[t] = E.weekVec(x.tot);
    });
    (DP.meta.h2h || []).forEach(function (m) {
      if (m[0] !== w + 1 || !out.vec[m[1]] || !out.vec[m[2]]) return;
      var r = E.catResults(out.vec[m[1]], out.vec[m[2]]);
      out.games.push({ a: m[1], b: m[2], r: r, sa: FX.wlt(r, 1), sb: FX.wlt(r, -1) });
    });
    out.final = out.thru !== null && out.thru >= E.dayIndex(E.weeks[w].end);
    return out;
  };
  // weeks the app scores itself (it locked their lineups), oldest first
  FX.ownWeeks = function () { var l = FX.st().lus || {}; return Object.keys(l).map(Number).filter(function (w) { return l[w] && l[w].t; }).sort(function (a, b) { return a - b; }); };

  // the season's standings with the app keeping score: Fantrax's official record for each finished week the app didn't
  // lock, the app's own scoring (so far, for the week in progress) for each week it did
  FX.ownStandings = function (upTo) {
    var E = DP.E, own = FX.ownWeeks(), fx = DP.league.fxWeeks || {}, rec = {}, last = Math.min(E.nowWeek(), upTo === undefined ? 1e9 : upTo), nFx = 0;
    E.teams.forEach(function (t) { rec[t] = { t: t, W: 0, L: 0, T: 0, wk: 0 }; });
    for (var w = 0; w <= last && w < E.NW; w++) {
      if (own.indexOf(w) >= 0) {
        var sc = FX.scoreWeek(w); if (!sc) continue;
        sc.games.forEach(function (g) { [[g.a, g.sa], [g.b, g.sb]].forEach(function (x) { var r = rec[x[0]]; if (!r) return; r.W += x[1].W; r.L += x[1].L; r.T += x[1].T; r.wk++; }); });
      } else if (fx[w + 1]) {
        nFx++;
        Object.keys(fx[w + 1]).forEach(function (t) { var r = rec[t], o = fx[w + 1][t]; if (!r || !o) return; r.W += o[0]; r.L += o[1]; r.T += o[2]; r.wk++; });
      }
    }
    var rows = Object.keys(rec).map(function (t) { var r = rec[t], g = r.W + r.L + r.T; r.pct = g ? (r.W + r.T / 2) / g : 0; return r; })
      .sort(function (a, b) { return b.pct - a.pct || b.W - a.W; });
    rows.forEach(function (r, i) { r.rank = i + 1; });
    return { rows: rows, own: own, nFx: nFx };
  };

  // the playoffs with the app keeping score: seeds from the regular season's standings (FX.ownStandings, division
  // winners first when the league says so, the same order as the standings page), each round from the lineups the app
  // locked that week; the higher seed takes a tied matchup (the league's rule). A round the app didn't lock is pending,
  // and a round still being played has no winner yet. Null during the regular season.
  FX.ownPlayoffs = function () {
    var E = DP.E, P = DP.meta.playoffs || {}, R0 = E.REG_WEEKS, nP = P.teams || 8;
    if (E.nowWeek() < R0 || R0 >= E.NW) return null;
    var st = FX.ownStandings(R0 - 1).rows, order = st.map(function (r) { return r.t; }), div = ((DP.league.fantrax || {}).divisions) || {}, seeds = order;
    if (P.divisionWinnersTopSeeds) { var won = {}, top = []; order.forEach(function (t) { var d = div[t]; if (d && !won[d]) { won[d] = 1; top.push(t); } }); seeds = top.concat(order.filter(function (t) { return top.indexOf(t) < 0; })); }
    seeds = seeds.slice(0, nP);
    var seedOf = function (t) { return seeds.indexOf(t); };
    var round = (P.bracket || [[1, 8], [4, 5], [3, 6], [2, 7]]).map(function (m) { return [seeds[m[0] - 1], seeds[m[1] - 1]]; }), out = { seeds: seeds, rounds: [], champ: null, exit: {} };
    for (var wi = R0; round.length && wi < E.NW; wi++) {
      var sc = FX.scoreWeek(wi), done = true;
      var games = round.map(function (m) {
        var a = m[0], b = m[1], g = { a: a, b: b, w: wi };
        if (!sc || !sc.vec[a] || !sc.vec[b]) { g.pending = 1; done = false; return g; }
        g.r = E.catResults(sc.vec[a], sc.vec[b]); g.sa = FX.wlt(g.r, 1); g.sb = FX.wlt(g.r, -1);
        if (!sc.final) { g.live = 1; done = false; return g; }
        g.win = g.sb.W > g.sa.W ? b : a;   // a tie goes to the higher seed (a)
        out.exit[g.win === a ? b : a] = out.rounds.length + 1;
        return g;
      });
      out.rounds.push({ w: wi, games: games });
      if (!done) break;
      if (games.length === 1) { out.champ = games[0].win; break; }
      var nx = [];
      for (var k = 0; k + 1 < games.length; k += 2) { var p1 = games[k].win, p2 = games[k + 1].win; nx.push(seedOf(p1) < seedOf(p2) ? [p1, p2] : [p2, p1]); }
      round = nx;
    }
    return out;
  };

  // ------------------------------------------------------------------ moves in the middle of a week
  // A locked starter who leaves his team mid-week (dropped, traded, or moved by the commissioner) stops counting for it
  // after the day of the move (the league's days are Eastern time): his games that day still count, later ones don't,
  // and he doesn't count for a team that gets him (its lineup is locked too) until the next lock. A move the
  // commissioner reversed or undid, or a manager undid, doesn't count. Read from the transaction log while the week is
  // on and kept with the week's lineups at the next lock (s.lus[w].out = {player id: [team, last day, how]}), since the
  // log keeps only the latest 400 moves.
  var etFmt = null;
  FX.etDay = function (iso) {
    var d = new Date(iso); if (isNaN(d.getTime())) return null;
    try {
      etFmt = etFmt || new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
      var o = {}; etFmt.formatToParts(d).forEach(function (x) { o[x.type] = x.value; });
      return DP.E.dayIndex(o.year + '-' + o.month + '-' + o.day);
    } catch (e) { return DP.E.dayIndex(new Date(d.getTime() - 5 * 3600e3).toISOString().slice(0, 10)); }
  };
  FX.lusOut = function (w) {
    var s = FX.st(), lu = (s.lus || {})[w], E = DP.E; if (!lu || !lu.t) return {};
    if (lu.out) return lu.out;
    var a = E.lockTime(w).getTime(), b = w + 1 < E.NW ? E.lockTime(w + 1).getTime() : Infinity, team = {}, out = {}, when = {};
    Object.keys(lu.t).forEach(function (t) { Object.keys(lu.t[t]).forEach(function (id) { team[id] = t; }); });
    var own = function (st, id) { return st && st.own !== undefined ? st.own : (E.byId[id] && E.byId[id].gm) || null; };
    (s.log || []).forEach(function (e) {   // the first move that took him away
      var at = Date.parse(e.d || ''); if (!(at >= a && at < b)) return;
      var ch = [];
      if (e.rev && !e.rev.done) (e.rev.ps || []).forEach(function (x) { ch.push([x.id, x.b, x.a]); });
      if (e.cm && e.cm.type === 'p' && !e.cm.undone) ch.push([e.cm.id, e.cm.before, e.cm.after]);
      ch.forEach(function (x) {
        var id = x[0], t = team[id]; if (!t || (when[id] !== undefined && when[id] <= at)) return;
        if (own(x[1], id) === t && own(x[2], id) !== t) { when[id] = at; out[id] = [t, FX.etDay(e.d), e.kind === 'trade' ? 'traded' : e.kind === 'commish' ? 'moved by the commissioner' : 'dropped']; }
      });
    });
    return out;
  };

  // ------------------------------------------------------------------ the lock
  // the week that locked most recently gets each team's starters as they are now, once. A week that locked before this
  // league began in the app (s.at) isn't taken: its lineups were set elsewhere. Run by the league clock (FX.runDue).
  FX.lockLineups = function () {
    var E = DP.E, s = FX.st(), now = E.now().getTime(), born = Date.parse(s.at || '') || 0, w = E.nowWeek(), made = [];
    if (w < 0 || !E.weeks[w]) return made;
    var lt = E.lockTime(w); if (!lt || lt.getTime() > now || lt.getTime() < born) return made;
    s.lus = s.lus || {};
    if (s.lus[w]) return made;
    // the weeks before keep who left them mid-week, while the log still has it
    Object.keys(s.lus).forEach(function (k) { if (+k < w && s.lus[k] && s.lus[k].t && !s.lus[k].out) s.lus[k].out = FX.lusOut(+k); });
    var t = {};
    E.teams.forEach(function (tm) { var o = {}; FX.roster(tm).forEach(function (p) { var sl = FX.slot(p); if (sl === 'F' || sl === 'D' || sl === 'G') o[p.id] = sl; }); t[tm] = o; });
    s.lus[w] = { at: new Date(now).toISOString(), t: t }; made.push(w);
    return made;
  };
})();
