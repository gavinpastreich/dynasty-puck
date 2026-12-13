/* Dynasty Puck app prototype - play out the season: one possible rest of the season drawn from the HQ weekly model with
   the sandbox rosters and lineups, through the playoffs (weeks 25-27, 1v8 / 4v5 / 3v6 / 2v7, division winners seeded
   1-2, a tied matchup goes to the higher seed), to a champion and the 2027 prospect-draft order. Finished weeks are the
   real results; the week in progress uses its live odds per category; later weeks draw each team's category totals
   (E.catVec of the sandbox lineup, categories that move together via E.catZ, the same as the Season Sim). Stored in the
   sandbox (s.season) so it survives a reload; "Play it again" draws another. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, FX = DP.FX;
  if (!FX) return;

  var ROUND = ['Quarterfinals', 'Semifinals', 'Final'];

  // one team-week draw (as E.simSeason's sample): 15 category values, v.ggp = goalie games
  function draw(cv, nrm, rand, eps) {
    var mu = cv.mu, sd = cv.va.map(Math.sqrt), v = new Array(DP.E.NC), sm = 1 + eps, z = DP.E.catZ(nrm);
    var G = Math.max(0, Math.round(mu[1] * sm + sd[1] * z[1])), A = Math.max(0, Math.round(mu[2] * sm + sd[2] * z[2]));
    v[0] = Math.max(0, Math.round(mu[0] * sm + sd[0] * z[0])); v[1] = G; v[2] = A; v[3] = 2 * G + A;
    for (var c = 4; c <= 10; c++) { var x = Math.round(mu[c] * (c === 10 ? 1 : sm) + sd[c] * z[c] + (c === 10 ? eps * 40 : 0)); v[c] = c === 10 ? x : Math.max(0, x); }
    var acc = 0, cdf = cv.gpmf.map(function (x) { acc += x; return acc; }), u = rand(), g = 0;
    while (g < cdf.length - 1 && u > cdf[g]) g++;
    v.ggp = g;
    var gg = cv.ggp || 0;
    if (!g) { v[11] = 0; v[12] = null; v[13] = null; v[14] = 0; return v; }
    var sc = gg > 0 ? g / gg : 1;
    v[11] = Math.max(0, Math.round(mu[11] * sc + sd[11] * Math.sqrt(sc) * nrm()));
    v[12] = Math.max(0, mu[12] * (1 - eps * 0.5) + sd[12] * nrm());
    v[13] = Math.min(1, mu[13] + eps * 0.004 + sd[13] * nrm());
    v[14] = Math.max(0, Math.round(mu[14] * sc + sd[14] * Math.sqrt(sc) * nrm()));
    return v;
  }
  // category result of a matchup: r[c] = 1 (A), -1 (B), 0 (tie or both forfeited); goalie minimum as in the standings
  function compare(a, b) {
    var E = DP.E, minGP = E.RULES.goalieMinGP, fa = a.ggp < minGP, fb = b.ggp < minGP, r = [], wa = 0, wb = 0, ti = 0;
    for (var c = 0; c < E.NC; c++) {
      if (E.GMIN[c] && (fa || fb)) { r.push(fa && fb ? 0 : fa ? -1 : 1); if (!(fa && fb)) { if (fa) wb++; else wa++; } continue; }
      var x = a[c], y = b[c];
      if (x === y || x === null || y === null) { r.push(0); ti++; continue; }
      var aw = E.CATS[c].low ? x < y : x > y; r.push(aw ? 1 : -1); if (aw) wa++; else wb++;
    }
    return { r: r, wa: wa, wb: wb, ti: ti, lost: E.NC - wa - wb - ti };
  }

  FX.playSeason = function (seed) {
    var E = DP.E, rand = E.rng(seed), nrm = E.normalSampler(rand), teams = E.teams, P = DP.meta.playoffs || {};
    var act = E.actual(), done = act ? act.done : 0, out = { seed: seed, at: Date.now(), done: done, weeks: {}, rec: {}, sim: {} };
    teams.forEach(function (t) { var r = act && act.rec[t]; out.rec[t] = { W: r ? r.W : 0, L: r ? r.L : 0, T: r ? r.T : 0 }; out.sim[t] = { W: 0, L: 0, T: 0 }; });
    var eps = {}; teams.forEach(function (t) { eps[t] = 0.035 * nrm(); });   // season-long form, as the Season Sim
    var cvCache = {};
    var cv = function (t, wi) { var k = t + '|' + wi; if (!cvCache[k]) { var agg = FX.teamWeek(t, wi), c = E.catVec(agg); c.ggp = agg.m.GGP; cvCache[k] = c; } return cvCache[k]; };
    var play = function (a, b, wi) { var x = draw(cv(a, wi), nrm, rand, eps[a]), y = draw(cv(b, wi), nrm, rand, eps[b]); return { a: a, b: b, va: x, vb: y, ga: x.ggp, gb: y.ggp, res: compare(x, y) }; };
    var sc = DP.league.score;
    DP.meta.h2h.forEach(function (g) {
      var wi = g[0] - 1; if (wi < done) return;
      var a = g[1], b = g[2], m;
      if (sc && sc.teams && sc.week === g[0] && sc.final && sc.teams[a] && sc.teams[b]) {
        // a week just finished (before the standings are updated): its real result, goalie minimum included
        var va = E.weekVec(sc.teams[a].tot), vb = E.weekVec(sc.teams[b].tot), rr = E.catResults(va, vb);
        var cnt = function (k) { return rr.filter(function (x) { return x === k; }).length; };
        m = { a: a, b: b, fin: 1, va: va.slice(0, E.NC), vb: vb.slice(0, E.NC), res: { r: rr, wa: cnt(1), wb: cnt(-1), ti: cnt(0), lost: cnt(-2) } };
      } else if (sc && sc.teams && sc.week === g[0] && !sc.final && sc.teams[a] && sc.teams[b] && DP.liveOdds) {
        // the week in progress: one whole simulated week from the live odds (who leads now + the rest of the week), so
        // categories that move together stay together and a team short of the goalie minimum loses the goalie
        // categories it decides (E.GMIN) at once (both short: both lose them, -2, counted for neither)
        var o = DP.liveOdds(a, b), r = [], wa = 0, wb = 0, ti = 0, smp = o.samp && o.samp.length ? o.samp[Math.floor(rand() * o.samp.length)] : null;
        if (smp) r = smp.slice();
        else o.cats.forEach(function (c) { var u = rand(), pl = c.pl !== undefined ? c.pl : 1 - c.pw - c.pt; r.push(u < c.pw ? 1 : u < c.pw + c.pt ? 0 : u < c.pw + c.pt + pl ? -1 : -2); });
        r.forEach(function (x) { if (x === 1) wa++; else if (x === -1) wb++; else if (x === 0) ti++; });
        m = { a: a, b: b, live: 1, pa: o.cats.map(function (c) { return c.pa; }), pb: o.cats.map(function (c) { return c.pb; }), res: { r: r, wa: wa, wb: wb, ti: ti, lost: E.NC - wa - wb - ti } };
      } else m = play(a, b, wi);
      (out.weeks[wi] = out.weeks[wi] || []).push(m);
      var R = m.res;
      [[a, R.wa, R.wb], [b, R.wb, R.wa]].forEach(function (x) { var s = out.sim[x[0]]; s.W += x[1]; s.T += R.ti; s.L += E.NC - x[1] - R.ti; });
    });
    // final standings and seeds (division winners first when the league says so)
    var tot = {}; teams.forEach(function (t) { var a = out.rec[t], s = out.sim[t]; tot[t] = { W: a.W + s.W, L: a.L + s.L, T: a.T + s.T }; tot[t].pct = (tot[t].W + 0.5 * tot[t].T) / Math.max(1, tot[t].W + tot[t].L + tot[t].T); tot[t].flip = rand(); });
    // ties in category win %: more category wins, then a coin flip (the same order as the standings page and the
    // Season Sim; Fantrax's own tiebreak isn't in its public feed)
    var order = teams.slice().sort(function (x, y) { return tot[y].pct - tot[x].pct || tot[y].W - tot[x].W || tot[y].flip - tot[x].flip; });
    var div = ((DP.league.fantrax || {}).divisions) || {}, seeds = order;
    if (P.divisionWinnersTopSeeds) { var won = {}, top = []; order.forEach(function (t) { var d = div[t]; if (d && !won[d]) { won[d] = 1; top.push(t); } }); seeds = top.concat(order.filter(function (t) { return top.indexOf(t) < 0; })); }
    out.tot = tot; out.order = order; out.seeds = seeds.slice(0, P.teams || 8);
    // playoffs
    var nPO = out.seeds.length, br = (P.bracket || [[1, 8], [4, 5], [3, 6], [2, 7]]).map(function (m) { return [out.seeds[m[0] - 1], out.seeds[m[1] - 1]]; });
    var round = br, wi = E.REG_WEEKS, rounds = [], exit = {};
    while (round.length) {
      var games = round.map(function (m) { var g = play(m[0], m[1], Math.min(wi, E.NW - 1)); g.win = g.res.wb > g.res.wa ? m[1] : m[0]; g.wk = wi; return g; });
      rounds.push(games);
      games.forEach(function (g) { exit[g.win === g.a ? g.b : g.a] = rounds.length; });
      if (games.length === 1) { out.champ = games[0].win; break; }
      var nx = [];
      for (var k = 0; k < games.length; k += 2) { var p1 = games[k].win, p2 = games[k + 1].win; nx.push(out.seeds.indexOf(p1) < out.seeds.indexOf(p2) ? [p1, p2] : [p2, p1]); }
      round = nx; wi++;
    }
    out.rounds = rounds; out.exit = exit;
    // 2027 prospect draft order: non-playoff teams worst first, then playoff teams by round of elimination (worse record
    // first), the champion last (as the Season Sim)
    var nonPO = order.filter(function (t) { return out.seeds.indexOf(t) < 0; }).reverse(), dr = nonPO.slice();
    for (var rr = 1; rr <= rounds.length; rr++) dr = dr.concat(order.filter(function (t) { return exit[t] === rr; }).reverse());
    if (out.champ) dr.push(out.champ);
    out.draft = dr; out.nPO = nPO;
    return out;
  };

  function score(R, flip) { return flip ? R.wb + '-' + R.wa + '-' + R.ti : R.wa + '-' + R.wb + '-' + R.ti; }
  function fmtV(c, v) { if (v === null || v === undefined) return '–'; return c === 12 ? v.toFixed(2) : c === 13 ? U.rate(v) : c === 10 ? U.fmt(v, 0) : U.fmt(v, 0); }
  function boxHtml(m, wi) {
    var E = DP.E, R = m.res, a = m.a, b = m.b, A = m.va || m.pa, B = m.vb || m.pb;
    var h = '<h2 style="margin-top:0">Week ' + (wi + 1) + (wi >= E.REG_WEEKS ? ' · ' + ROUND[wi - E.REG_WEEKS] : '') + '</h2><p>' + FX.chip(a) + ' <b>' + score(R) + '</b> ' + FX.chip(b) + '</p>' +
      '<p class="small muted">' + (m.fin ? 'Final: the real result of the week (the league standings update overnight).' : m.live ? 'The week in progress: each category drawn from its live odds; totals shown are the projected week-end totals.' : 'Drawn from the HQ weekly model for these lineups (sandbox).') + '</p>';
    h += '<div class="tbl-wrap"><table class="t compact"><thead><tr><th>Cat</th><th class="num">' + esc(U.teamAbbr(a)) + '</th><th class="num">' + esc(U.teamAbbr(b)) + '</th></tr></thead><tbody>' + E.CATS.map(function (cat, c) {
      var r = R.r[c], ca = r === 1 ? ' class="num good"' : ' class="num"', cb = r === -1 ? ' class="num good"' : ' class="num"';
      return '<tr><td>' + esc(cat.l) + '</td><td' + ca + '>' + (r === 1 ? '<b>' + fmtV(c, A[c]) + '</b>' : fmtV(c, A[c])) + '</td><td' + cb + '>' + (r === -1 ? '<b>' + fmtV(c, B[c]) + '</b>' : fmtV(c, B[c])) + '</td></tr>';
    }).join('') + '</tbody></table></div>';
    if (m.ga !== undefined) h += '<p class="small faint">Goalie games: ' + m.ga + ' vs ' + m.gb + ' (minimum ' + E.RULES.goalieMinGP + ').</p>';
    return h;
  }

  DP.pages['app-season'] = {
    title: 'Play the season · app prototype',
    render: function (el, hsh) {
      var E = DP.E, s = FX.st(), me = FX.me(), S = s.season, P = DP.meta.playoffs || {}, act = E.actual(), done = act ? act.done : 0;
      var h = FX.head('🏆 Playoffs & the rest of the season', 'Play out one possible rest of the season, through the playoffs to a champion, with the rosters and lineups ' + FX.sb('in your sandbox', 'in the league') + '. Finished weeks are the real results; the rest is drawn from the HQ weekly model.');
      // in a shared league the playout is the league's (everyone sees the same one): the commissioner draws it
      var canPlay = FX.isCommish();
      // once the prospect draft has opened in this playout's order, drawing again would change the order under picks made
      // (eleventh usability test): the playout stays until the draft room is reset
      var drUsed = !!(S && s.dr && s.dr.src === 'season');
      h += '<div class="card"><div class="fxseason-act">' + (canPlay && drUsed ? '<span class="small">🔒 The 2027 prospect draft ' + (s.dr.done ? 'was made' : 'is running') + ' in this playout\'s order, so it stays as drawn' + (s.dr.done ? '.' : ' (resetting the draft room frees it).') + '</span> ' : canPlay ? '<button class="btn primary" type="button" id="fxs-go">' + (S ? '🎲 Play it again' : '▶ Play out the rest of the season') + '</button>' + (S ? ' <button class="btn ghost" type="button" id="fxs-clear">Clear</button>' : '') : '<span class="small">🌐 In the shared league the commissioner plays out the season, and everyone sees the same draw.</span> ') +
        '<span class="small muted">' + (done >= E.REG_WEEKS ? 'The regular season is over: only the playoffs are drawn.' : (E.REG_WEEKS - done) + ' regular-season weeks left, then ' + (P.teams || 8) + ' teams in the playoffs (weeks ' + (P.weeks || []).join(', ') + ').') + ' One draw, not a forecast: the <a href="#/season">Season Sim</a> plays it 1,500 times for the odds.</span></div></div>';
      if (!S) {
        h += '<div class="card" style="margin-top:14px"><h2>How it works</h2><ul class="small"><li>Every matchup left on the schedule is played once: each team\'s category totals are drawn from the same model as the matchup odds (its lineup ' + FX.sb('in the sandbox', 'in the app') + ', NHL games that week, injuries out), so a team ' + FX.sb('you strengthened in the sandbox', 'that got stronger since') + ' plays stronger.</li><li>The week in progress keeps what has happened: each category is drawn from its live odds.</li><li>Seeds: division winners 1-2, then category win %. Bracket 1v8, 4v5, 3v6, 2v7; a tied matchup goes to the higher seed.</li><li>The 2027 prospect-draft order follows: non-playoff teams worst first, then playoff teams by the round they went out, the champion last.</li></ul></div>';
      } else h += resultsHtml(S, me);
      el.innerHTML = h + FX.sandboxNote(); FX.wire(el);
      var goB = U.qs('#fxs-go', el); if (goB) goB.addEventListener('click', function () {
        var b = this; b.disabled = true; b.textContent = 'Playing…';
        setTimeout(function () {
          var t0 = performance.now(), R = FX.playSeason((Date.now() % 2147483647) || 7);
          R.ms = Math.round(performance.now() - t0);
          s.season = R; FX.post('', FX.sb('🏆 Sandbox: the rest of the season was played out. ', '🏆 The commissioner played out the rest of the season (one draw from the model, not the real result). ') + U.teamName(R.champ) + ' won the title (one draw from the model).', true); FX.save(); DP.render();
        }, 20);
      });
      var cl = U.qs('#fxs-clear', el); if (cl) cl.addEventListener('click', function () { delete s.season; FX.save(); DP.render(); });
      U.qsa('[data-box]', el).forEach(function (a) {
        a.addEventListener('click', function () { var k = a.dataset.box.split('|'), wi = +k[0], m = (wi >= E.REG_WEEKS ? S.rounds[wi - E.REG_WEEKS] : S.weeks[wi])[+k[1]]; ui.modal(boxHtml(m, wi)); });
      });
      var ws = U.qs('#fxs-wk', el); if (ws) ws.addEventListener('change', function () { U.qs('#fxs-wkl', el).innerHTML = weekList(S, +ws.value, me); wireBox(el, S); });
    }
  };
  function wireBox(el, S) {
    U.qsa('#fxs-wkl [data-box]', el).forEach(function (a) {
      a.addEventListener('click', function () { var k = a.dataset.box.split('|'), m = S.weeks[+k[0]][+k[1]]; ui.modal(boxHtml(m, +k[0])); });
    });
  }
  function weekList(S, wi, me) {
    var L = S.weeks[wi] || [];
    return '<ul class="list-plain fxs-games">' + L.map(function (m, i) {
      var R = m.res, aw = R.wa > R.wb, bw = R.wb > R.wa, mine = m.a === me || m.b === me;
      return '<li class="' + (mine ? 'mine' : '') + '"><span class="' + (aw ? 'fxs-w' : '') + '">' + FX.chip(m.a, { short: 1 }) + '</span><button class="btn sm ghost" type="button" data-box="' + wi + '|' + i + '" aria-label="Box score, week ' + (wi + 1) + ': ' + esc(U.teamName(m.a)) + ' ' + R.wa + ', ' + esc(U.teamName(m.b)) + ' ' + R.wb + '">' + R.wa + '-' + R.wb + '-' + R.ti + '</button><span class="' + (bw ? 'fxs-w' : '') + '">' + FX.chip(m.b, { short: 1 }) + '</span>' + (m.live ? ' <span class="badge info">live week</span>' : m.fin ? ' <span class="badge">final</span>' : '') + '</li>';
    }).join('') + '</ul>';
  }
  function resultsHtml(S, me) {
    var E = DP.E, P = DP.meta.playoffs || {}, h = '';
    var stage = function (t) { if (t === S.champ) return '<span class="badge good">🏆 Champion</span>'; var x = S.exit[t]; return x ? '<span class="badge">' + esc(['Lost in the quarterfinals', 'Lost in the semifinals', 'Lost in the final'][x - 1]) + '</span>' : '<span class="faint small">missed</span>'; };
    h += '<div class="card fxs-champ" style="margin-top:14px;--tc:' + U.teamColor(S.champ) + '"><div class="fxs-trophy" aria-hidden="true">🏆</div><div><div class="small muted">In this simulated season</div><h2 style="margin:2px 0">' + esc(U.teamName(S.champ)) + ' win the 2026-27 title</h2><div class="small">' +
      (S.champ === me ? 'That\'s you. ' : me ? 'Your team: ' + (S.exit[me] ? stage(me) : S.seeds.indexOf(me) < 0 ? 'missed the playoffs' : '') + '. ' : '') + 'Drawn ' + esc(FX.ago(S.at)) + (S.ms ? ' in ' + S.ms + ' ms' : '') + '.</div></div></div>';
    // bracket
    h += '<div class="card" style="margin-top:14px"><h2>🏒 Playoff bracket</h2><div class="fxs-br">' + S.rounds.map(function (games, ri) {
      return '<div class="fxs-rd"><h3 class="small">' + ROUND[ri] + ' · week ' + (games[0].wk + 1) + '</h3>' + games.map(function (g, gi) {
        var sa = S.seeds.indexOf(g.a) + 1, sb = S.seeds.indexOf(g.b) + 1, R = g.res;
        return '<div class="fxs-m"><div class="' + (g.win === g.a ? 'fxs-w' : 'fxs-l') + '"><span class="faint">' + sa + '</span> ' + FX.chip(g.a, { short: 1 }) + ' <b>' + R.wa + '</b></div><div class="' + (g.win === g.b ? 'fxs-w' : 'fxs-l') + '"><span class="faint">' + sb + '</span> ' + FX.chip(g.b, { short: 1 }) + ' <b>' + R.wb + '</b></div>' +
          '<button class="btn sm ghost" type="button" data-box="' + g.wk + '|' + gi + '" aria-label="Box score: ' + esc(U.teamName(g.a)) + ' vs ' + esc(U.teamName(g.b)) + ', ' + ROUND[ri] + '">Box score' + (R.wa === R.wb ? ' · tie, higher seed' : '') + '</button></div>';
      }).join('') + '</div>';
    }).join('') + '</div><p class="small faint">Category wins; ties in a category not shown. ' + esc(P.note || '') + '</p></div>';
    // final standings
    h += '<div class="grid g2" style="margin-top:14px"><div class="card"><h2>Final standings</h2><div class="tbl-wrap" tabindex="0" role="region" aria-label="Final standings in the simulated season"><table class="t"><thead><tr><th class="num">Rk</th><th>Team</th><th class="num">W-L-T</th><th class="num fxc-ph" title="Category record added by the simulated weeks">Rest of season</th><th>Playoffs</th></tr></thead><tbody>' +
      S.order.map(function (t, i) { var T = S.tot[t], x = S.sim[t], sd = S.seeds.indexOf(t); return '<tr class="' + (t === me ? 'mine' : '') + '"><td class="num">' + (i + 1) + '</td><td>' + FX.chip(t, { short: 1 }) + (sd >= 0 ? ' <span class="faint small nowrap">seed ' + (sd + 1) + '</span>' : '') + '</td><td class="num">' + T.W + '-' + T.L + '-' + T.T + '</td><td class="num small fxc-ph">' + (x.W + x.L + x.T ? x.W + '-' + x.L + '-' + x.T : '–') + '</td><td class="fxs-po">' + stage(t) + '</td></tr>'; }).join('') +
      '</tbody></table></div></div>';
    h += '<div class="card"><h2>🎯 2027 prospect draft order</h2><div class="hint">From this season: non-playoff teams worst first, then by playoff round, the champion last. Round 1 shown; later rounds repeat it. Traded picks go to their owners (the <a href="#/app-draft">draft room</a> shows who holds each).</div><ol class="small fxs-dr">' + S.draft.map(function (t) { return '<li class="' + (t === me ? 'mine' : '') + '">' + FX.chip(t, { short: 1 }) + '</li>'; }).join('') + '</ol></div></div>';
    // week by week
    var wks = Object.keys(S.weeks).map(Number).sort(function (a, b) { return a - b; });
    if (wks.length) {
      var my = me ? wks.map(function (wi) { var m = (S.weeks[wi] || []).filter(function (x) { return x.a === me || x.b === me; })[0]; if (!m) return ''; var fl = m.b === me, R = m.res, w = fl ? R.wb : R.wa, l = fl ? R.wa : R.wb; return '<span class="fxs-pill ' + (w > l ? 'w' : w < l ? 'l' : 't') + '" title="Week ' + (wi + 1) + ' vs ' + esc(U.teamName(fl ? m.a : m.b)) + ': ' + w + '-' + l + '-' + R.ti + '">' + (wi + 1) + '</span>'; }).join('') : '';
      h += '<div class="card" style="margin-top:14px"><h2>Week by week</h2>' + (my ? '<div class="small">Your weeks: <span class="fxs-pills">' + my + '</span> <span class="faint">(<span class="fxs-pill w" aria-hidden="true"></span> won, <span class="fxs-pill l" aria-hidden="true"></span> lost, <span class="fxs-pill t" aria-hidden="true"></span> tied; the number is the week, and the list below has every score)</span></div>' : '') +
        '<div class="controls"><label>Week <select id="fxs-wk">' + wks.map(function (wi) { return '<option value="' + wi + '">' + (wi + 1) + ' · ' + esc(FX.fmtRange ? FX.fmtRange(wi + 1) : '') + '</option>'; }).join('') + '</select></label></div><div id="fxs-wkl">' + weekList(S, wks[0], me) + '</div></div>';
    }
    return h;
  }
})();
