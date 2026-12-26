/* Dynasty Puck HQ - Historical comps on player pages (data/comps.js, built nightly by write_comps in
   tools/build_data.py): the eight NHL seasons since 2016-17 most like a player's last full season (goalies: by save %,
   wins a game and workload; outcome = save %), one per player, by
   players of the same position and about the same age (within a year). Similarity = distance between per-game rates
   in our categories and ice time, each relative to the league that season (z-scored), plus half a unit per year of
   age difference. Then what those players did: points per game in the next two seasons (-1 = under 20 games or out of
   the NHL, null = not played yet). A record of what happened to similar players, not a projection. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;

  DP.loadComps = function (done) {
    if (DP.comps) return done(DP.comps);
    var s = document.createElement('script');
    s.src = 'data/comps.js';
    s.onload = function () { done(DP.comps || null); }; s.onerror = function () { done(null); };
    document.head.appendChild(s);
  };

  // the whole percent beside him is the one that counts: "0 fell 20%+" stood over a -20% (0.803 of the season before)
  function pct(q) { return +U.chg((q - 1) * 100); }
  // next season against the comp season: skaters {known, up (+20% points per game), down (-20%), out, med (ratio)};
  // goalies (c.g) the same in save % points: up = +.005 or more, down = -.005 or more, med = the median difference
  DP.compSummary = function (c) {
    var rs = [], o = { known: 0, up: 0, down: 0, out: 0, med: null, g: !!(c && c.g) };
    (c && c.c || []).forEach(function (r) {
      var base = r[3], nx = r[4];
      if (nx === null || nx === undefined) return;
      o.known++;
      if (nx === -1) { o.out++; return; }
      if (o.g) { var dv = +(nx - base).toFixed(3); rs.push(dv); if (dv >= 0.005) o.up++; else if (dv <= -0.005) o.down++; return; }
      if (!(base > 0)) return;
      var q = nx / base, d = pct(q); rs.push(q);
      if (d >= 20) o.up++; else if (d <= -20) o.down++;
    });
    rs.sort(function (a, b) { return a - b; });
    o.nmed = rs.length;   // the median is over the comps who played 20+ games the next season
    if (rs.length) o.med = rs.length % 2 ? rs[(rs.length - 1) / 2] : (rs[rs.length / 2 - 1] + rs[rs.length / 2]) / 2;
    return o;
  };

  var byNhl = null, byNhlV = null;
  function current(nid) {
    var E = DP.E;
    if (!byNhl || byNhlV !== E.version) { byNhl = {}; byNhlV = E.version; E.P.forEach(function (q) { if (q.nhl) byNhl[q.nhl] = q; }); }
    return byNhl[nid] || null;
  }
  var chg = function (q) { return U.chg((q - 1) * 100) + '%'; };
  // goalie values are save % above the league's that season: +.008 = eight more saves per 1,000 shots than average
  var svs = function (v) { return v.toFixed(3).replace(/^0/, ''); }, svd = function (d) { return U.chg(d, 3).replace(/0\./, '.'); };
  function cell(base, v, g) {
    if (v === null || v === undefined) return '<span class="faint">not yet</span>';
    if (v === -1) return '<span class="bad">under 20 GP</span>';
    if (g) { var d = +(v - base).toFixed(3); return svd(v) + ' <span class="small ' + (d >= 0.005 ? 'good' : d <= -0.005 ? 'bad' : 'muted') + '">' + svd(d) + '</span>'; }
    var q = base > 0 ? v / base : 1;
    return U.fmt(v, 2) + ' <span class="small ' + (pct(q) >= 20 ? 'good' : pct(q) <= -20 ? 'bad' : 'muted') + '">' + chg(q) + '</span>';
  }

  DP.compsCard = function (p, el) {
    if (!p || !el) return;
    var holder = document.createElement('div'); holder.className = 'comps-holder'; el.appendChild(holder);
    DP.loadComps(function (C) {
      var c = C && C.by && C.by[p.id]; if (!c || !document.body.contains(holder)) return;
      var S = DP.compSummary(c), last = U.season(C.base), G = !!c.g, num = function (v) { return G ? svd(v) : U.fmt(v, 2); };
      var rows = c.c.map(function (r, i) {
        var q = current(r[0]), nm = C.names[r[0]] || String(r[0]);
        return '<tr' + (i >= 4 ? ' class="xrowm"' : '') + '><td>' + (q ? ui.plink(q) : esc(nm)) + '</td><td class="nw">' + esc(U.season(r[1])) + ' <span class="faint small">' + r[2] + 'y' + (r[6] ? ' · ' + esc(r[6]) : '') + '</span></td><td class="num">' + num(r[3]) + '</td><td class="num nw">' + cell(r[3], r[4], G) + '</td><td class="num nw">' + cell(r[3], r[5], G) + '</td></tr>';
      }).join('');
      holder.innerHTML = '<div class="u-mt card" data-fold="' + esc(c.c.length + ' seasons' + (S.med === null ? '' : '; the next one: median ' + (G ? svd(S.med) + ' in save %' : chg(S.med) + ' in points a game'))) + '"><h2>History: seasons like his</h2><div class="hint">The ' + c.c.length + ' NHL seasons since ' + esc(U.season(C.seasons[0])) + ' most like his ' + esc(last) + ' (' + (G ? svs(c.sv) + ' save %, ' + svd(c.svr) + ' vs the league' : U.fmt(c.pts, 2) + ' points a game') + ' in ' + c.gp + ' games at ' + c.age + '): ' + (G ? 'goalies within a year of his age, by save % and wins a game (each relative to the league that season) and workload; save % is shown against the league\'s that season, so a league-wide drop doesn\'t look like decline' : 'same position, age within a year, per-game rates in our categories and ice time, each relative to the league that season') + '. What those players did next is a record, not a projection.</div>' +
        '<p class="small">The next season: ' + (S.med === null ? '' : G ? 'median' + (S.nmed < S.known ? ' of the ' + S.nmed + ' who played 20+ games' : '') + ' <b class="' + (S.med >= 0.003 ? 'good' : S.med <= -0.003 ? 'bad' : '') + '">' + svd(S.med) + '</b> in save %; ' : 'median' + (S.nmed < S.known ? ' of the ' + S.nmed + ' who played 20+ games' : '') + ' <b class="' + (S.med >= 1.05 ? 'good' : S.med <= 0.95 ? 'bad' : '') + '">' + chg(S.med) + '</b> in points per game; ') + '<b class="good">' + S.up + '</b> ' + (G ? 'improved by .005+' : 'rose 20%+') + ', <b class="bad">' + S.down + '</b> ' + (G ? 'dropped by .005+' : 'fell 20%+') + (S.out ? ', <b class="bad">' + S.out + '</b> played under 20 games or left the NHL' : '') + ' (of ' + S.known + ').</p>' +
        '<div class="tbl-wrap" tabindex="0" role="region" aria-label="Historical comparables"><table class="t small"><thead><tr><th>Player</th><th>Season</th><th class="num" title="' + (G ? 'Save % minus the league\'s that season' : 'Points per game that season') + '">' + (G ? 'SV% vs lg' : 'P/GP') + '</th><th class="num">Next season</th><th class="num">Two seasons on</th></tr></thead><tbody>' + rows + '</tbody></table></div>' + ui.xmore(c.c.length, 4, 'seasons') + '</div>';
    });
  };
  // ---- Past prospects like him (data/pcomps.js, tools/research/prospect_comps.js): the 2005-2016 skater picks as the
  // prospect model saw them after each of their first six seasons after the draft, nearest first by NHL-equivalent
  // scoring (E.nhleBlend's age-adjusted peak, log, scale 0.25), draft slot (log, 0.5), age (0.5 years) and NHL games
  // (log 1+GP, 1; his to the end of this season, pr.gEnd, as the past picks' are season totals), same position, one
  // season per player. Checked leaving each draft class out (k = 1-2 seasons
  // after the draft): the share of regulars among a player's 20 nearest predicts whether he became one, log loss 0.45
  // against 0.49 for the 20 nearest by draft slot alone. What the comps became is real (career GP through 2025-26).
  DP.PCOMP = { sc: [0.25, 0.5, 0.5, 1], k: 20, show: 8, undrafted: 230 };
  DP.loadPcomps = function (done) {
    if (DP.pcomps) return done(DP.pcomps);
    var s = document.createElement('script');
    s.src = 'data/pcomps.js';
    s.onload = function () { done(DP.pcomps || null); }; s.onerror = function () { done(null); };
    document.head.appendChild(s);
  };
  // a player drafted twice (re-entered the draft) has two entries: keep his nearer one (rows carry the NHL id at index
  // idx since 2026-12-18; older files without it are left as they are)
  DP.compsOnce = function (sorted, idx) {
    var seen = {};
    return sorted.filter(function (x) { var id = x.q[idx]; if (!id) return true; if (seen[id]) return false; seen[id] = 1; return true; });
  };
  DP.pcompsFor = function (p, pr, C) {
    var E = DP.E, bl = pr && pr.blend, K = DP.PCOMP, S = K.sc;
    if (!C || !p || p.slot === 'G' || !bl || !(bl.peak > 0) || (p.cgp || 0) >= 200) return null;
    var cur = Math.floor(DP.meta.seasonId / 10000);
    var age = p.dob ? E.ageOn(p.dob, (cur + 1) + '-01-01') : (p.age || 20) + 0.3;
    var ov = p.dr && p.dr[2] ? p.dr[2] : K.undrafted, cg = pr.gEnd !== undefined ? pr.gEnd : (p.cgp || 0), pos = p.slot === 'D' ? 'D' : 'F';
    var sq = function (x) { return x * x; }, lp = Math.log(bl.peak), lo = Math.log(ov), lc = Math.log(1 + cg);
    var all = [];
    C.p.forEach(function (q) {
      if (q[1] !== pos) return;
      var bd = null, bs = null, dq = sq((Math.log(q[3]) - lo) / S[1]);
      q[6].forEach(function (sn) {
        var d = dq + sq((Math.log(sn[2]) - lp) / S[0]) + sq((sn[1] - age) / S[2]) + sq((Math.log(1 + sn[5]) - lc) / S[3]);
        if (bd === null || d < bd) { bd = d; bs = sn; }
      });
      if (bs) all.push({ d: bd, q: q, s: bs });
    });
    all.sort(function (a, b) { return a.d - b.d; });
    all = DP.compsOnce(all, 7);
    var nb = all.slice(0, K.k), reg = nb.filter(function (x) { return x.q[4] >= 200; }), some = nb.filter(function (x) { return x.q[4] > 0 && x.q[4] < 200; });
    var pk = reg.map(function (x) { return x.q[5]; }).filter(function (v) { return v !== null; }).sort(function (a, b) { return a - b; });
    var med = pk.length ? (pk.length % 2 ? pk[(pk.length - 1) / 2] : (pk[pk.length / 2 - 1] + pk[pk.length / 2]) / 2) : null;
    return { age: age, peak: bl.peak, ov: p.dr && p.dr[2] ? ov : null, cgp: cg, nb: nb, reg: reg.length, some: some.length, none: nb.length - reg.length - some.length, med: med, nPk: pk.length };
  };
  DP.pcompsCard = function (p, el, pr) {
    if (!p || !el || !pr || !pr.blend || p.slot === 'G' || (p.cgp || 0) >= 200) return;
    var holder = document.createElement('div'); holder.className = 'comps-holder'; el.appendChild(holder);
    DP.loadPcomps(function (C) {
      var R = C && DP.pcompsFor(p, pr, C);
      if (!R || !R.nb.length || !document.body.contains(holder)) return;
      var K = DP.PCOMP, show = R.nb.slice(0, K.show), lg = C.lgs;
      var became = function (q) {
        var g = q[4];
        if (g >= 200) return '<span class="good">' + g + ' GP</span>' + (q[5] !== null ? ' · peak ' + Math.round(q[5]) + ' pts/82' : '');
        if (g > 0) return '<span class="warn">' + g + ' GP</span>';
        return '<span class="faint">never played</span>';
      };
      var rows = show.map(function (x) {
        var q = x.q, s = x.s;
        return '<tr><td>' + esc(q[0]) + '</td><td class="nw small">' + q[2] + ' #' + q[3] + '</td><td class="nw small">' + U.fmt(s[1], 1) + 'y · ' + esc(lg[s[4]] || '') + (s[5] ? ' · ' + s[5] + ' NHL GP' : '') + '</td><td class="num">' + Math.round(s[2]) + '</td><td class="nw small">' + became(q) + '</td></tr>';
      }).join('');
      var cmp = Math.round(100 * R.reg / R.nb.length);
      holder.innerHTML = '<div class="u-mt card" data-fold="Of the ' + R.nb.length + ' closest, ' + R.reg + ' became NHL regulars"><h2>History: past prospects like him</h2><div class="hint">The ' + C.drafts[0] + '-' + C.drafts[1] + ' draft picks most like him at this point: ' + (p.slot === 'D' ? 'defensemen' : 'forwards') + ' of about his age (' + U.fmt(R.age, 1) + ' on Jan 1), drafted near ' + (R.ov ? '#' + R.ov : 'the end of the draft (he went undrafted)') + ', with about his NHL-equivalent scoring (' + Math.round(R.peak) + ' pts/82, age-adjusted: the model\'s reading of this season and last)' + (R.cgp ? ' and NHL games by the end of this season (' + R.cgp + (R.cgp > (p.cgp || 0) ? ', so far plus expected' : '') + ')' : '') + '. What they became is real: career NHL games through ' + esc(C.careerThrough) + '. On past drafts the share of regulars among the 20 closest told who makes it better than draft slot alone.</div>' +
        '<p class="small">Of the ' + R.nb.length + ' closest, <b>' + R.reg + '</b> became ' + (R.reg === 1 ? 'an NHL regular' : 'NHL regulars') + ' (200+ games), ' + R.some + ' played 1-199, ' + R.none + ' never played' + (R.med !== null ? (R.reg === 1 ? '; the regular peaked at <b>' : '; the regulars peaked at a median <b>') + Math.round(R.med) + '</b> pts/82 (today\'s scoring)' : '') + '. The model gives him <b>' + U.odds(pr.p) + '</b> to become a regular' + (Math.abs(cmp / 100 - pr.p) >= 0.15 ? ' <span class="muted">(' + (pr.p > cmp / 100 ? 'more' : 'less') + ' than these comps: it also weighs things they don\'t share exactly, like his scoring this season)</span>' : '') + '.</p>' +
        '<div class="tbl-wrap" tabindex="0" role="region" aria-label="Past prospects like him"><table class="t small"><thead><tr><th>Player</th><th>Drafted</th><th>Then</th><th class="num" title="NHL-equivalent points per 82, age-adjusted, at that point">NHLe</th><th>Became</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
    });
  };
  // ---- Goalies (data/gcomps.js, tools/research/goalie_comps.js): the 2005-2016 goalie picks as the prospect model saw
  // them after each of their first six seasons after the draft (until 100 NHL games), nearest first by draft slot (log,
  // 0.35), age (1 year), save % against his leagues' usual level (E.goalieForm's score, 0.35), how many games that is
  // (log, 0.7), the pro-league share (0.35) and NHL games so far (log 1+GP, 1), one season per goalie. Checked leaving
  // each draft class out (k = 1-2 seasons after the draft, 379 cases): the share of the 20 closest who reached 100 NHL
  // games predicts who did better than draft slot alone (log-likelihood -173.9 against -184.6). NHL games are matched
  // at the end of this season (so far plus expected, pr.gEnd), as the past goalies' are; the pool thins out past 50
  // NHL games or age 25.5 (25 seasons of its 1,232 are 50-99 games, 27 at 25+), so no card after that.
  DP.GCOMP = { maxGP: 50, maxAge: 25.5 };
  var gcOk = function (p, pr) {
    var g = pr && pr.gEnd !== undefined ? pr.gEnd : (p.cgp || 0);
    return p && p.slot === 'G' && pr && pr.form && g < DP.GCOMP.maxGP && DP.E.prosAge(p) <= DP.GCOMP.maxAge;
  };
  DP.loadGcomps = function (done) {
    if (DP.gcomps) return done(DP.gcomps);
    var s = document.createElement('script');
    s.src = 'data/gcomps.js';
    s.onload = function () { done(DP.gcomps || null); }; s.onerror = function () { done(null); };
    document.head.appendChild(s);
  };
  DP.gcompsFor = function (p, pr, C) {
    var E = DP.E, gf = pr && pr.form;
    if (!C || !gcOk(p, pr)) return null;
    var W = C.W, und = C.undrafted || 230, age = E.prosAge(p), ov = p.dr && p.dr[2] ? p.dr[2] : und, cg = pr.gEnd !== undefined ? pr.gEnd : (p.cgp || 0);
    var sq = function (x) { return x * x; }, lo = Math.log(ov), lg = Math.log(1 + gf.games), lc = Math.log(1 + cg), all = [];
    C.g.forEach(function (q) {
      var bd = null, bs = null, dq = sq((Math.log(q[2] || und) - lo) / W.ov);
      q[5].forEach(function (sn) {
        var d = dq + sq((sn[1] - age) / W.age) + sq((sn[2] - gf.score) / W.sc) + sq((Math.log(1 + sn[3]) - lg) / W.gm) + sq((sn[4] - gf.pro) / W.pro) + sq((Math.log(1 + sn[6]) - lc) / W.cg);
        if (bd === null || d < bd) { bd = d; bs = sn; }
      });
      if (bs) all.push({ d: bd, q: q, s: bs });
    });
    all.sort(function (a, b) { return a.d - b.d; });
    all = DP.compsOnce(all, 6);
    var nb = all.slice(0, C.K || 20), made = nb.filter(function (x) { return x.q[3] >= 100; }), some = nb.filter(function (x) { return x.q[3] > 0 && x.q[3] < 100; });
    var sv = made.map(function (x) { return x.q[4]; }).filter(function (v) { return v !== null; }).sort(function (a, b) { return a - b; });
    var med = sv.length ? (sv.length % 2 ? sv[(sv.length - 1) / 2] : (sv[sv.length / 2 - 1] + sv[sv.length / 2]) / 2) : null;
    return { age: age, ov: p.dr && p.dr[2] ? ov : null, cgp: cg, form: gf, nb: nb, made: made.length, some: some.length, none: nb.length - made.length - some.length, med: med };
  };
  DP.gcompsCard = function (p, el, pr) {
    if (!el || !gcOk(p, pr)) return;
    var holder = document.createElement('div'); holder.className = 'comps-holder'; el.appendChild(holder);
    DP.loadGcomps(function (C) {
      var R = C && DP.gcompsFor(p, pr, C);
      if (!R || !R.nb.length || !document.body.contains(holder)) return;
      var show = R.nb.slice(0, DP.PCOMP.show), lg = C.lgs;
      var rel = function (sc) { var d = sc * 0.010; return U.chg(d, 3).replace(/0\./, '.'); };
      var became = function (q) {
        var g = q[3], sv = q[4] !== null && g >= 10 ? ' · ' + q[4].toFixed(3).replace(/^0/, '') + ' NHL SV%' : '';
        if (g >= 100) return '<span class="good">' + g + ' GP</span>' + sv;
        if (g > 0) return '<span class="warn">' + g + ' GP</span>' + sv;
        return '<span class="faint">never played</span>';
      };
      var rows = show.map(function (x) {
        var q = x.q, s = x.s;
        return '<tr><td>' + esc(q[0]) + '</td><td class="nw small">' + q[1] + ' #' + q[2] + '</td><td class="nw small">' + U.fmt(s[1], 1) + 'y' + (lg[s[5]] ? ' · ' + esc(lg[s[5]]) : '') + (s[6] ? ' · ' + s[6] + ' NHL GP' : '') + '</td><td class="num">' + rel(s[2]) + '</td><td class="num">' + s[3] + '</td><td class="nw small">' + became(q) + '</td></tr>';
      }).join('');
      var cmp = Math.round(100 * R.made / R.nb.length);
      holder.innerHTML = '<div class="u-mt card" data-fold="Of the ' + R.nb.length + ' closest, ' + R.made + ' reached 100 NHL games"><h2>History: past goalie prospects like him</h2><div class="hint">The ' + C.drafts[0] + '-' + C.drafts[1] + ' goalie picks most like him at this point: about his age (' + U.fmt(R.age, 1) + ' on Jan 1), drafted near ' + (R.ov ? '#' + R.ov : 'the end of the draft (he went undrafted)') + ', with about his save % against his leagues\' usual level (' + rel(R.form.score) + ', this season and last, ' + Math.round(R.form.games) + ' weighted games' + (R.form.pro > 0 ? ', ' + Math.round(100 * R.form.pro) + '% in pro leagues' : '') + ')' + (R.cgp ? ' and NHL games by the end of this season (' + R.cgp + (R.cgp > (p.cgp || 0) ? ', so far plus expected' : '') + ')' : '') + '. What they became is real: career NHL games through ' + esc(C.careerThrough) + '. On past drafts the share of the 20 closest who reached 100 games told who makes it better than draft slot alone, but goalies are hard to call: even the comps miss often.</div>' +
        '<p class="small">Of the ' + R.nb.length + ' closest, <b>' + R.made + '</b> reached 100 NHL games, ' + R.some + ' played 1-99, ' + R.none + ' never played' + (R.med !== null ? '; the ones who made it stopped a median <b>' + R.med.toFixed(3).replace(/^0/, '') + '</b> in the NHL' : '') + '. The model gives him <b>' + U.odds(pr.p) + '</b> to reach 100 games' + (Math.abs(cmp / 100 - pr.p) >= 0.15 ? ' <span class="muted">(' + (pr.p > cmp / 100 ? 'more' : 'less') + ' than these comps: it reads his save % and draft slot through a fitted curve, not just these 20)</span>' : '') + '.</p>' +
        '<div class="tbl-wrap" tabindex="0" role="region" aria-label="Past goalie prospects like him"><table class="t small"><thead><tr><th>Goalie</th><th>Drafted</th><th>Then</th><th class="num" title="Save % against his leagues\' usual level, this season and last, weighted by games">SV% vs lg</th><th class="num" title="Games behind that number (weighted: this season full, last season less)">Games</th><th>Became</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
    });
  };
})();
