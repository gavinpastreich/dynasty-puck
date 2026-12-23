/* Dynasty Puck HQ - lineup regrets: for every finished week, what one swap would have changed. Each bench player (and
   each minor-leaguer who played NHL games that week: MNR players can be started) is put in place of each starter at
   a place he can fill (someone Fantrax lists at forward and defense fits both), the team's week totals are recomputed, and the matchup is re-scored exactly like the standings
   (E.weekVec + E.catResults, goalie minimum included). Lines come from data/weeks/wNN.js (bench / minors lines from
   tools/scoreboard.py bench_lines). */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;

  // the place each starter had: goal, defense or forward. The week files don't say where a player listed at both stood: on
  // defense as long as the lineup is short of defensemen without him, else at forward (as E.lineup fills it). Points count
  // for Pt-D from a defense place only
  function places(E, ids) {
    var out = {}, both = [], nD = 0, L = E.RULES.lineup;
    ids.forEach(function (id) { var p = E.byId[id]; if (!p) return; if (!p.G && p.fd) both.push(id); else if ((out[id] = p.slot) === 'D') nD++; });
    both.forEach(function (id) { out[id] = nD < L.D ? 'D' : 'F'; if (out[id] === 'D') nD++; });
    return out;
  }
  function fits(p, at) { return p.G || at === 'G' ? !!p.G && at === 'G' : !!p.fd || p.slot === at; }
  // a player's weekly line as additions to the team's week totals
  function delta(p, l, isD) {
    if (p.G) return { W: l[1], GA: l[2], SA: l[3], SHO: l[4], GGP: l[0], GTOI: l[5], SVx: l[6] || 0 };
    var d = { G: l[1], A: l[2], GA2: 2 * l[1] + l[2], PIM: l[3], SOG: l[4], STP: l[5], Hit: l[6], Blk: l[7], Tk: l[8], Cor: l[9], SGP: l[0] };
    if (isD) d.PtD = l[1] + l[2];
    return d;
  }
  function score(r) { var x = [0, 0, 0]; r.forEach(function (v) { if (v === 1) x[0]++; else if (v === -1 || v === -2) x[1]++; else x[2]++; }); return x; }
  DP.regretLine = function (p, l) {
    if (!l) return 'no games';
    return p.G ? l[0] + ' GP, ' + l[1] + ' W, ' + (l[3] ? U.rate(U.gSv(l)) : '–') + ' SV%' : l[0] + ' GP, ' + l[1] + ' G, ' + l[2] + ' A, ' + l[4] + ' SOG, ' + (l[6] + l[7]) + ' Hit+Blk';
  };
  // every team's best single swap in week n: { t, o, s0, s1, gain, flip, inP, inL, outP, outL, from }; only: just that
  // team's. Each team-week is worked out once and kept (for the same data and week file): Trophies, the Team Hub, the
  // Weekly, Grades and Records all ask, Trophies once per team, and on a phone-speed CPU that took a second or more
  var RC = { v: null, m: {} };
  DP.lineupRegrets = function (n, only) {
    var E = DP.E, W = DP.weekDetail && DP.weekDetail[n], w = E.history().weeks.filter(function (x) { return x.n === n; })[0];
    if (!W || !w || !w.games || W.noBench) return null;   // noBench: a week that ended tonight, bench lines come in the morning
    if (RC.v !== E.version) RC = { v: E.version, m: {} };
    var out = [];
    w.games.forEach(function (g) {
      [[g.a, g.b], [g.b, g.a]].forEach(function (pr) {
        if (only && pr[0] !== only) return;
        var k = n + '|' + pr[0] + '|' + pr[1], c = RC.m[k];
        if (!c || c.W !== W || c.w !== w || c.g !== g) c = RC.m[k] = { W: W, w: w, g: g, r: bestSwap(E, n, W, w, g, pr[0], pr[1]) };
        if (c.r) out.push(c.r);
      });
    });
    return out.sort(function (a, b) { return (b.flip - a.flip) || b.gain - a.gain; });
  };
  // team t's best single swap against o in week n (null when no swap would have helped)
  function bestSwap(E, n, W, w, g, t, o) {
    var minG = (E.RULES && E.RULES.goalieMinGP) || 2;
    var T = W.teams[t]; if (!T || !T.bench) return null;
    // the official (Fantrax) score when it differs from the rebuilt categories: both scores move by the same offset
    var ofs = g.off && g.rb ? (t === g.a ? [g.sa.W - g.rb.a.W, g.sa.L - g.rb.a.L, g.sa.T - g.rb.a.T] : [g.sb.W - g.rb.b.W, g.sb.L - g.rb.b.L, g.sb.T - g.rb.b.T]) : [0, 0, 0];
    var adj = function (x) { return [x[0] + ofs[0], x[1] + ofs[1], x[2] + ofs[2]]; };
    var s0 = adj(score(E.catResults(w.vec[t], w.vec[o]))), best = null, at = places(E, T.active || []);
    ['bench', 'minors'].forEach(function (from) {
      Object.keys(T[from] || {}).forEach(function (bid) {
        var pb = E.byId[bid], lb = T[from][bid]; if (!pb || !lb || !lb[0]) return;
        (T.active || []).forEach(function (sid) {
          var ps = E.byId[sid]; if (!ps || !fits(pb, at[sid])) return;
          var ls = (T.pl || {})[sid] || null, tot = Object.assign({}, w.tot[t]);
          var din = delta(pb, lb, at[sid] === 'D'), dout = ls ? delta(ps, ls, at[sid] === 'D') : {};
          Object.keys(din).forEach(function (k) { tot[k] = (tot[k] || 0) + din[k]; });
          Object.keys(dout).forEach(function (k) { tot[k] = (tot[k] || 0) - dout[k]; });
          var s1 = adj(score(E.catResults(E.weekVec(tot), w.vec[o]))), gain = (s1[0] - s1[1]) - (s0[0] - s0[1]);
          if (gain > 0 && (!best || gain > best.gain || (gain === best.gain && from === 'bench' && best.from !== 'bench'))) best = { gain: gain, s1: s1, inP: pb, inL: lb, outP: ps, outL: ls, from: from, gmin: (w.tot[t].GGP || 0) < minG && (tot.GGP || 0) >= minG };
        });
      });
    });
    return best ? Object.assign({ n: n, t: t, o: o, s0: s0, flip: (s0[0] <= s0[1]) && best.s1[0] > best.s1[1] }, best) : null;
  }
  DP.regretText = function (r, opt) {
    var tie = (r.s0 && r.s0[2]) || (r.s1 && r.s1[2]), res = function (s) { return '<span class="nw">' + s[0] + '-' + s[1] + (tie ? '-' + (s[2] || 0) : '') + '</span>'; };   // "14-1-0 instead of 13-1-1", not "14-1 instead of 13-1-1"
    return (opt && opt.team === false ? '' : '<b>' + esc(U.teamName(r.t)) + '</b>: ') + 'starting ' + ui.plink(r.inP) + ' (' + esc(DP.regretLine(r.inP, r.inL)) + (r.from === 'minors' ? ', in the minors' : ', on the bench') + ') instead of ' + ui.plink(r.outP) + ' (' + esc(DP.regretLine(r.outP, r.outL)) + ') would have made it ' + res(r.s1) + ' instead of ' + res(r.s0) + (r.gmin ? ' (the swap gets the team to the ' + ((DP.E.RULES && DP.E.RULES.goalieMinGP) || 2) + '-start goalie minimum)' : '') + (r.flip ?' and <b>won the matchup</b>' : '') + '.';
  };
  // a team's regrets over every finished week (needs the week files loaded)
  DP.teamRegrets = function (t, ns) {
    var out = [];
    ns.forEach(function (n) { var R = DP.lineupRegrets(n, t); if (R) R.forEach(function (r) { out.push(r); }); });
    return out;
  };
})();
