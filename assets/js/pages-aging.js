/* Dynasty Puck HQ - Aging Curves: how production in each of our categories changes with age, from ten NHL seasons
   (data/aging.js, built nightly by tools/build_data.py write_aging; the six oldest from raw/nhl-history). Goalies too:
   save % and wins per game (first season shrunk toward the league: regression to the mean). The delta method: every player with two straight
   seasons of 20+ GP gives one pair; his per-game rates (relative to the league's that season, so scoring trends and
   stat-keeping changes cancel out) in the second season over the first, weighted by the harmonic mean of the two GPs,
   averaged by position and age. The log ratios are smoothed over neighbouring ages (weights 1-2-1 times the number of
   pairs) and chained into a curve, scaled so the peak = 100. Ages need 8+ pairs. Players who leave the NHL can't give a
   second season, so decline is understated (survivor bias). Compared with the curve the dynasty values use (E.AGE). */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var MIN_N = 8;
  var LAB = { pts: 'Points', g: 'Goals', a: 'Assists', pim: 'PIM', sog: 'SOG', stp: 'STP', hit: 'Hits', blk: 'Blocks', tk: 'Takeaways', toi: 'Ice time', w: 'Wins a game', sv: 'Save %' };

  DP.loadAging = function (done) {
    if (DP.aging) return done(DP.aging);
    var s = document.createElement('script');
    s.src = 'data/aging.js';
    s.onload = function () { done(DP.aging || null); }; s.onerror = function () { done(null); };
    document.head.appendChild(s);
  };

  // { F: {ages, n, cur: {key: {age: 0..1}}, peak: {key: age}, step: {key: {age: ratio age -> age+1}}}, D: ... }
  // surv = also count players who left the NHL (fewer than 20 games the next season) as falling to replacement level
  // (the "d" sums from the build): corrects the survivor bias, steeper late-career declines
  DP.agingCurves = function (A, surv) {
    if (!A) return null;
    var ck = surv ? '_cs' : '_c'; if (A[ck]) return A[ck];
    var out = {};
    ['F', 'D', 'G'].forEach(function (pos) {
      var T0 = A[pos] || {}, T = {}, KEYS = pos === 'G' ? A.gkeys || [] : A.keys;
      Object.keys(T0).forEach(function (a) { var t = T0[a]; T[a] = surv && t.dn && pos !== 'G' ? { n: t.n + t.dn, a: t.a.map(function (v, i) { return v + t.da[i]; }), b: t.b.map(function (v, i) { return v + t.db[i]; }) } : t; });
      var ages = Object.keys(T).map(Number).filter(function (a) { return T[a].n >= MIN_N; }).sort(function (a, b) { return a - b; });
      // the longest run of consecutive ages
      var best = [], run = [];
      ages.forEach(function (a) { if (run.length && a !== run[run.length - 1] + 1) run = []; run.push(a); if (run.length > best.length) best = run.slice(); });
      ages = best;
      var o = { ages: ages.concat(ages.length ? [ages[ages.length - 1] + 1] : []), n: {}, cur: {}, peak: {}, step: {} };
      ages.forEach(function (a) { o.n[a] = T[a].n; });
      KEYS.forEach(function (k, i) {
        var lr = {}, sm = {};
        ages.forEach(function (a) { var t = T[a]; lr[a] = t.a[i] > 0 && t.b[i] > 0 ? Math.log(t.b[i] / t.a[i]) : 0; });
        ages.forEach(function (a) {
          var s = 0, w = 0;
          [[a - 1, 1], [a, 2], [a + 1, 1]].forEach(function (x) { if (lr[x[0]] !== undefined) { var ww = x[1] * T[x[0]].n; s += ww * lr[x[0]]; w += ww; } });
          sm[a] = w ? s / w : 0;
        });
        var c = 0, cur = {}, st = {};
        if (ages.length) cur[ages[0]] = 0;
        ages.forEach(function (a) { c += sm[a]; cur[a + 1] = c; st[a] = Math.exp(sm[a]); });
        var mx = -1e9, pk = null;
        Object.keys(cur).forEach(function (a) { if (cur[a] > mx) { mx = cur[a]; pk = +a; } });
        Object.keys(cur).forEach(function (a) { cur[a] = Math.exp(cur[a] - mx); });
        o.cur[k] = cur; o.peak[k] = pk; o.step[k] = st;
      });
      out[pos] = o;
    });
    A[ck] = out;
    return out;
  };

  // the model's own curve (E.AGE, WAR multiplier, peak = 1) at whole ages
  // (goalies: past the peak, the decline the values use, E.ageRatio from 27: the curve's decline doubled, measured)
  function modelCurve(pos, ages) { var E = DP.E, sl = pos === 'D' || pos === 'G' ? pos : 'F'; return ages.map(function (a) { return sl === 'G' && a > 27 ? E.ageRatio('G', 27, a) : E.ageMult(sl, a); }); }

  // whole years old on a date, by the calendar (no rounding: born Jan 1, 2004 is 22 on Dec 31, 2026)
  DP.yearsOld = function (dob, iso) { var b = dob.split('-'), d = iso.split('-'); return (+d[0] - +b[0]) - ((+d[1] < +b[1] || (+d[1] === +b[1] && +d[2] < +b[2])) ? 1 : 0); };

  // average change next season for a player of this position and age: {age, k: ratio} (null outside the data)
  DP.agingNext = function (p, Cv) {
    if (!p || !p.age || !Cv) return null;
    // the curves group a player-season by his whole age on Dec 31 of the season (write_aging in the build), so look him up
    // the same way: his age on Dec 31 of this season, not p.age (Sep 16), which is a year young for a fall birthday
    var o = Cv[p.G ? 'G' : p.pos === 'D' ? 'D' : 'F'], ref = p.G ? 'sv' : 'pts', a = p.dob ? DP.yearsOld(p.dob, new Date(DP.E.seasonStart || Date.now()).getUTCFullYear() + '-12-31') : Math.floor(p.age); if (!o || !o.step[ref] || o.step[ref][a] === undefined) return null;
    var r = { age: a }; Object.keys(o.step).forEach(function (k) { r[k] = o.step[k][a]; });
    return r;
  };

  // player page / card: what a typical skater of his position and age does next season, filled once data/aging.js loads
  DP.fillAgeOutlook = function (root) {
    if (!root) return;
    U.qsa('[data-ageout]', root).forEach(function (box) {
      var p = DP.E.byId[box.dataset.ageout]; if (!p || box.dataset.done) return; box.dataset.done = '1';
      DP.loadAging(function (A) {
        var nx = DP.agingNext(p, DP.agingCurves(A)); if (!nx || !document.body.contains(box)) return;
        if (p.G) {
          var gm = DP.E.ageRatio('G', nx.age, nx.age + 1), dsv = (nx.sv - 1) * 0.905;
          box.innerHTML = '<span class="pct-k">' + ui.icon('down') + ' Age outlook</span> From ' + nx.age + ' to ' + (nx.age + 1) + ', a typical goalie: <b class="' + (dsv >= 0.002 ? 'good' : dsv <= -0.002 ? 'bad' : '') + '">' + U.chg(dsv * 1000, 1) + '</b> saves per 1,000 shots, wins a game ' + pctCell(nx.w) + ' (NHL goalies, ten seasons; the dynasty value model: ' + pctCell(gm) + '). <a href="#/aging?pos=G">Aging Curves →</a>';
          box.classList.add('on'); return;
        }
        var sl = p.pos === 'D' ? 'D' : 'F', m = DP.E.ageMult(sl, nx.age + 1) / DP.E.ageMult(sl, nx.age);
        var f = function (k) { var d = (nx[k] - 1) * 100; return esc(LAB[k].toLowerCase().replace('pim', 'PIM').replace('sog', 'SOG')) + ' <b class="' + (d >= 3 ? 'good' : d <= -3 ? 'bad' : '') + '">' + U.chg(d, 0) + '%</b>'; };
        box.innerHTML = '<span class="pct-k">' + ui.icon('down') + ' Age outlook</span> From ' + nx.age + ' to ' + (nx.age + 1) + ', a typical ' + (sl === 'D' ? 'defenseman' : 'forward') + ': ' + ['g', 'a', 'sog', 'hit', 'blk'].map(f).join(', ') + ' a game (ten NHL seasons of data); the dynasty values assume ' + U.chg((m - 1) * 100, 0) + '%. <a href="#/aging' + (sl === 'D' ? '?pos=D' : '') + '">Aging Curves →</a>';
        box.classList.add('on');
      });
    });
  };
  // of a player's historical comps (data/comps.js), how many fell off the next season: "3/8"
  var compsFell = function (CP, p) { var c = CP && CP.by && CP.by[p.id], S = c && DP.compSummary ? DP.compSummary(c) : null; if (!S || !S.known) return '<span class="faint">–</span>'; var f = S.down + S.out; return '<span class="' + (f / S.known >= 0.5 ? 'bad' : f / S.known <= 0.2 ? 'good' : 'muted') + '">' + f + '/' + S.known + '</span>'; };
  // save % ratio -> change in saves per 1,000 shots at a .905 save %
  var svCell = function (r) { if (r === undefined || r === null) return '<span class="faint">–</span>'; var d = (r - 1) * 905; return '<span class="' + (d >= 2 ? 'good' : d <= -2 ? 'bad' : 'muted') + '">' + U.chg(d, 1) + '</span>'; };
  var pctCell = function (r) { if (r === undefined || r === null) return '<span class="faint">–</span>'; var d = (r - 1) * 100; return '<span class="' + (d >= 3 ? 'good' : d <= -3 ? 'bad' : 'muted') + '">' + U.chg(d, 0) + '%</span>'; };

  // a team's players of 27 and older, from this age to the next: here for your own team, and in a closed card of the Team Hub
  var VETSAY = 'The average change from this age to the next for a player of his position, per game (ten NHL seasons), next to the change the dynasty values assume (Model). A typical player, not a projection for him.';
  DP.agingVets = function (t, CV, CP, G) {
    var VK = G ? ['sv', 'w'] : ['g', 'a', 'sog', 'hit', 'blk', 'pim', 'toi'], vets = (DP.E.rosters[t] || []).filter(function (p) { return !!p.G === G && p.age >= 27; }).map(function (p) { return { p: p, nx: DP.agingNext(p, CV) }; }).filter(function (x) { return x.nx; }).sort(function (a, b) { return b.p.DV - a.p.DV; });
    return !vets.length ? '' : '<div class="tbl-wrap"><table class="t small"><thead><tr><th>Player</th><th class="num">Age</th>' + VK.map(function (k) { return '<th class="num">' + (k === 'sv' ? 'Saves per 1,000 shots' : esc(LAB[k])) + '</th>'; }).join('') + '<th class="num">Model</th><th class="num" title="Of his eight historical comps (similar seasons at his age, on his page): how many fell 20%+ in points per game (goalies: .005+ in save % against the league) or played under 20 games the next season">Comps fell</th></tr></thead><tbody>' +
      vets.map(function (x) { var sl = x.p.G ? 'G' : x.p.pos === 'D' ? 'D' : 'F', m = DP.E.ageRatio(sl, x.nx.age, x.nx.age + 1); return '<tr><td>' + ui.pcell(x.p, { pos: 1 }) + '</td><td class="num">' + x.nx.age + '</td>' + VK.map(function (k) { return '<td class="num">' + (k === 'sv' ? svCell(x.nx.sv) : pctCell(x.nx[k])) + '</td>'; }).join('') + '<td class="num">' + pctCell(m) + '</td><td class="num">' + compsFell(CP, x.p) + '</td></tr>'; }).join('') + '</tbody></table></div>';
  };
  // the Team Hub's card (#/team/<team>?at=tj-age): closed, and its data only fetched when it's opened
  DP.agingCard = function (t) {
    var n = DP.E.rosters[t].filter(function (p) { return p.age >= 27; }).length;
    return !n ? '' : '<details class="card fold span2" id="tj-age"><summary><h2>What does age do to ' + (t === DP.state.team ? 'your' : 'its') + ' veterans? <span class="faint small">' + n + ' players of 27 or older</span></h2></summary><div id="t-vets"></div></details>';
  };
  DP.agingFill = function (t, box) {
    var d = box && box.closest('details'); if (!d) return;
    var fill = function () {
      if (!d.open || box.innerHTML) return; box.innerHTML = '<p class="muted small">Loading ten seasons of NHL data…</p>';
      DP.loadAging(function (A) { (DP.loadComps || function (cb) { cb(null); })(function (CP) {
        var CV = DP.agingCurves(A), h = CV ? DP.agingVets(t, CV, CP, false) + DP.agingVets(t, CV, CP, true).replace('<div class="tbl-wrap">', '<h3>Goalies</h3><div class="tbl-wrap">') : '';
        box.innerHTML = h ? '<p class="small muted">' + VETSAY + '</p>' + h + '<p class="small u-mb0"><a href="#/aging">Aging curves, category by category →</a></p>' : '<p class="small muted">' + (CV ? 'Nobody here is of an age the curves cover.' : 'The aging data arrives with the next nightly update.') + '</p>';
      }); });
    };
    d.addEventListener('toggle', fill); fill();
  };

  DP.pages.aging = {
    title: 'Aging Curves',
    render: function (el, hsh) {
      var q = hsh.q, pos = q.pos === 'D' || q.pos === 'G' ? q.pos : 'F', me = DP.state.team, G = pos === 'G';
      var h = '<div class="page-head"><h1>' + DP.pageHead('aging') + '</h1><p class="sub">When do players peak in each of our categories, and how fast do they fall off? Built from every NHL player with two straight seasons of 20+ games over the last ten seasons (goalies too), compared with the curve the dynasty values use.</p></div>';
      h += '<div class="controls"><div class="seg" role="group" aria-label="Position"><button data-pos="F" class="' + (pos === 'F' ? 'on' : '') + '">Forwards</button><button data-pos="D" class="' + (pos === 'D' ? 'on' : '') + '">Defense</button><button data-pos="G" class="' + (pos === 'G' ? 'on' : '') + '">Goalies</button></div>' + (G ? '' : '<label class="small" title="Players who drop out of the NHL never give a second season, so the survivors make aging look gentler than it is. On: a player with 20+ games one season and fewer (or none) the next counts as falling to replacement level."><input type="checkbox" id="ag-surv"' + (q.surv === '1' ? ' checked' : '') + '> Count players who leave the NHL</label>') + '</div>';
      el.innerHTML = h + '<div class="lz"><p class="muted small">Loading ten seasons of NHL data…</p></div>';
      U.qsa('[data-pos]', el).forEach(function (b) { b.addEventListener('click', function () { DP.go('aging', null, { pos: b.dataset.pos === 'F' ? undefined : b.dataset.pos, surv: q.surv }); }); });
      var sv = U.qs('#ag-surv', el); if (sv) sv.addEventListener('change', function () { DP.go('aging', null, { pos: q.pos, surv: sv.checked ? '1' : undefined }); });
      DP.loadAging(function (A) { (DP.loadComps || function (cb) { cb(null); })(function (CP) {
        var box = U.qs('.lz', el); if (!box) return;
        var SV = q.surv === '1' && !G, CV = DP.agingCurves(A, SV);
        if (!CV || !CV[pos] || !CV[pos].ages.length) { box.innerHTML = '<div class="callout">The aging data arrives with the next nightly update.</div>'; return; }
        var o = CV[pos], ages = o.ages, labs = ages.map(String), C = DP.C, model = modelCurve(pos, ages), KEYS = G ? A.gkeys : A.keys;
        var ser = function (k, color, dash) { return { name: LAB[k], values: ages.map(function (a) { return o.cur[k][a] === undefined ? null : +(o.cur[k][a] * 100).toFixed(1); }), color: color, dash: dash, dots: false }; };
        var mser = { name: 'Dynasty value model', values: model.map(function (x) { return +(x * 100).toFixed(1); }), color: 'var(--muted)', dash: true, dots: false };
        var opt = function (t) { return { height: 220, width: C.half(), title: t, min: 20, max: 105, zero: false, fmt: function (v) { return Math.round(v) + '% of peak'; }, tickFmt: function (t) { return t + '%'; } }; };
        // findings, read off the curves
        var at = function (k, a) { return o.cur[k][a] === undefined ? null : Math.round(o.cur[k][a] * 100); };
        var late = G ? [] : ['hit', 'blk', 'pim'].sort(function (x, y) { return (at(y, 32) || 0) - (at(x, 32) || 0); });
        var svd = function (a) { var v = o.cur.sv && o.cur.sv[a]; return v === undefined ? null : (1 - v) * 0.905; };
        var hh = G ? '<div class="callout info"><b>Goalies</b>: save % peaks at <b>' + o.peak.sv + '</b> and barely moves: at 33 a typical goalie stops about ' + (svd(33) === null ? '–' : (svd(33) * 1000).toFixed(0)) + ' fewer shots per 1,000 than at his peak (a .905 save % becomes about ' + (svd(33) === null ? '–' : (0.905 - svd(33)).toFixed(3).replace(/^0/, '')) + '). Wins a game peak at <b>' + o.peak.w + '</b>; at 33 about ' + at('w', 33) + '% of peak (wins also depend on the team and on who starts). The dynasty values assume ' + Math.round(DP.E.ageRatio('G', 27, 33) * 100) + '% of peak value at 33 (the curve below, with goalies\' decline ' + DP.E.G_DECLINE + '× as steep: measured on twenty NHL seasons, see Rules & Methods). GAA and shutouts are left out: they depend mostly on the team in front of the goalie, and their year-to-year changes are noise.</div>' : '<div class="callout info"><b>' + (pos === 'D' ? 'Defensemen' : 'Forwards') + '</b>: goals peak at <b>' + o.peak.g + '</b>, assists at <b>' + o.peak.a + '</b>, points at <b>' + o.peak.pts + '</b>. At 32 a typical ' + (pos === 'D' ? 'defenseman' : 'forward') + ' keeps about ' + at('g', 32) + '% of his peak goals and ' + at('a', 32) + '% of his assists, but ' + at(late[0], 32) + '% of his ' + esc(/^[A-Z]+$/.test(LAB[late[0]]) ? LAB[late[0]] : LAB[late[0]].toLowerCase()) + ' (peak ' + o.peak[late[0]] + '). The dynasty values assume ' + Math.round(DP.E.ageMult(pos === 'D' ? 'D' : 'F', 32) * 100) + '% of peak value at 32.</div>';
        if (G) {
          var gopt = function (t, mn) { var x = opt(t); x.min = mn; return x; };
          hh += '<div class="grid g2"><div class="card"><h2>Save %</h2>' + C.lines(labs, [ser('sv', 'var(--s1)')], gopt('Save % by age (% of peak)', 95)) + '<p class="small muted">Close up: the scale runs from 95% of peak. 99% of peak is about nine fewer saves per 1,000 shots.</p></div>' +
            '<div class="card"><h2>Wins a game</h2>' + C.lines(labs, [ser('w', 'var(--s2)'), mser], opt('Wins per game by age')) + '</div></div>';
        } else
        hh += '<div class="grid g2 lvl"><div class="card"><h2>Scoring</h2>' + C.lines(labs, [ser('g', 'var(--s1)'), ser('a', 'var(--s2)'), ser('sog', 'var(--s3)'), ser('stp', 'var(--s4)'), mser], opt('Scoring categories by age')) + '</div>' +
          '<div class="card"><h2>Banger stats and ice time</h2>' + C.lines(labs, [ser('hit', 'var(--s1)'), ser('blk', 'var(--s2)'), ser('pim', 'var(--s3)'), ser('tk', 'var(--s4)'), ser('toi', 'var(--s5)'), mser], opt('Banger categories and ice time by age')) + '</div></div>';
        // heatmap
        var keys = KEYS;
        hh += '<div class="u-mt card flush" data-fold="' + esc('Peak ages: ' + keys.slice(0, G ? 2 : 5).map(function (k) { return LAB[k] + ' ' + o.peak[k]; }).join(', ') + (G ? '' : ' and more')) + '"><h2 class="u-pad u-padt">Every category, % of peak by age</h2><div class="tbl-wrap"><table class="t small olk"><thead><tr><th>Category</th><th class="num">Peak</th>' + ages.map(function (a) { return '<th class="num">' + a + '</th>'; }).join('') + '</tr></thead><tbody>' +
          keys.map(function (k) { return '<tr><td class="nw">' + esc(LAB[k]) + '</td><td class="num"><b>' + o.peak[k] + '</b></td>' + ages.map(function (a) { var v = o.cur[k][a]; return v === undefined ? '<td></td>' : '<td class="olc" style="--v:' + v.toFixed(2) + '">' + Math.round(v * 100) + '</td>'; }).join('') + '</tr>'; }).join('') +
          '<tr><td class="nw muted">Dynasty value model</td><td class="num muted">' + ages.filter(function (a, i) { return model[i] >= 0.999; })[0] + '</td>' + model.map(function (v) { return '<td class="olc" style="--v:' + v.toFixed(2) + '">' + Math.round(v * 100) + '</td>'; }).join('') + '</tr>' +
          '<tr><td class="nw faint">Season pairs</td><td></td>' + ages.map(function (a) { return '<td class="num faint">' + (o.n[a] || '') + '</td>'; }).join('') + '</tr></tbody></table></div></div>';
        if (DP.ageDriftCard && !G) hh += DP.ageDriftCard(CV, me);
        // veterans next season
        var vt = me && DP.agingVets(me, CV, CP, G);
        if (vt) hh += '<div class="u-mt card flush"><h2 class="u-pad u-padt">' + esc(U.teamName(me)) + ': your veterans next season</h2><div class="u-pad hint">' + VETSAY + '</div>' + vt + '</div>';
        hh += '<details class="fine"><summary>How the curves are made</summary><p>' + A.players + ' skaters' + (A.goalies ? ' and ' + A.goalies + ' goalies' : '') + ', seasons ' + esc(U.season(A.seasons[0])) + ' to ' + esc(U.season(A.seasons[A.seasons.length - 1])) + '. For every player with two straight seasons of ' + A.minGP + '+ games, his per-game rate in each category, relative to the league\'s that season (so league-wide changes don\'t look like aging), second season over first, weighted by the two seasons\' games; averaged by position and age on Dec 31; smoothed over neighbouring ages and chained into a curve (peak = 100; ages need ' + MIN_N + '+ pairs). Players who drop out of the NHL never give a second season, so the decline is if anything understated' + (A.dropouts ? '; tick “Count players who leave the NHL” to add the ' + A.dropouts.toLocaleString() + ' cases where a player with 20+ games had fewer (or none) the next season, counted as falling to replacement level (the average rate of the bottom quarter by ice time at his position the next season, or his own rate in a category where that is lower)' + (SV ? ' (on now)' : '') : '') + '. STP for defensemen is a small sample. Corsi is left out (it can be negative). Goalies: save % and wins per game relative to the league\'s goalies (20+ games) that season; because a goalie keeps his job after a good year and then falls back, his first season is shrunk toward the league first (save % by shots faced, half signal at 3,000; wins by games, half at 40). Fewer goalies, so their curves are noisier. The dashed line is the age curve the dynasty values use (Rules &amp; Methods).</p></details>';
        box.innerHTML = hh;
      }); });
    }
  };
})();
