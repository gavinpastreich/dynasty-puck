/* Dynasty Puck HQ - League History, "This season" and "Records" (it was the Record Book): this season's records from the real weekly results (each team's locked Fantrax lineup x
   NHL stats): best single weeks by category, matchup records, all-play bests, streaks, and individual weekly highs from
   the locked starters' lines (data/weeks/wNN.js), every team's badges (pages-trophies.js) and the season in review
   (pages-review.js). */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};

  // category streaks: weeks in a row each team won (or lost) each category, from the weekly results.
  // A goalie category forfeited under the goalie minimum counts as a loss (it is one in the standings); a tie ends a streak.
  DP.catStreaks = function () {
    var E = DP.E, W = E.history().weeks.filter(function (w) { return w.games && w.games.length; }), seq = {};
    E.teams.forEach(function (t) { seq[t] = E.CATS.map(function () { return []; }); });
    W.forEach(function (w) {
      w.games.forEach(function (g) {
        [[g.a, g.b], [g.b, g.a]].forEach(function (pr) {
          if (!seq[pr[0]]) return;
          E.catResults(w.vec[pr[0]], w.vec[pr[1]]).forEach(function (r, c) { seq[pr[0]][c].push({ n: w.n, r: r === 1 ? 'W' : r === 0 ? 'T' : 'L' }); });
        });
      });
    });
    var cur = [], best = [];
    E.teams.forEach(function (t) {
      seq[t].forEach(function (a, c) {
        if (!a.length) return;
        var k = a[a.length - 1].r, n = 0;
        for (var i = a.length - 1; i >= 0 && a[i].r === k; i--) n++;
        if (k !== 'T') cur.push({ t: t, c: c, k: k, n: n, from: a[a.length - n].n, to: a[a.length - 1].n });
        var run = 0, bw = null;
        a.forEach(function (x, j) { run = x.r === 'W' ? run + 1 : 0; if (run && (!bw || run > bw.n)) bw = { t: t, c: c, n: run, from: a[j - run + 1].n, to: x.n }; });
        if (bw) best.push(bw);
      });
    });
    cur.sort(function (a, b) { return b.n - a.n || (a.k === 'W' ? -1 : 1); });
    best.sort(function (a, b) { return b.n - a.n || b.to - a.to; });
    return { cur: cur, best: best, weeks: W.length };
  };
  DP.recordData = function () {
    var E = DP.E, H = E.history(), W = H.weeks.filter(function (w) { return w.games && w.games.length; }), minG = E.RULES.goalieMinGP || 2;
    var cats = E.CATS.map(function (cat, c) {
      var best = null, sum = 0, n = 0;
      W.forEach(function (w) {
        E.teams.forEach(function (t) {
          var v = w.vec[t][c], tot = w.tot[t];
          if (v === null || v === undefined || isNaN(v)) return;
          if (E.GMIN[c] && (tot.GGP || 0) < minG) return;   // a week under the goalie minimum doesn't count for the categories it decides
          sum += v; n++;
          if (!best || (cat.low ? v < best.v : v > best.v)) best = { v: v, t: t, n: w.n, tied: [] };
          else if (Math.abs(v - best.v) < 1e-9) best.tied.push({ t: t, n: w.n });   // a tie shares the record (eighth data audit: G 23 twice)
        });
      });
      return { c: c, best: best, avg: n ? sum / n : null };
    });
    var games = [];
    W.forEach(function (w) { w.games.forEach(function (g) { games.push({ n: w.n, g: g, margin: Math.abs(g.sa.W - g.sb.W), top: Math.max(g.sa.W, g.sb.W), ties: g.sa.T }); }); });
    var ap = [];
    W.forEach(function (w) { E.teams.forEach(function (t) { var a = w.ap && w.ap[t]; if (a) ap.push({ t: t, n: w.n, v: E.sum(a) / a.length }); }); });
    ap.sort(function (a, b) { return b.v - a.v; });
    // streaks of matchup results (W / L / T) from each team's weeks
    var streaks = E.teams.map(function (t) {
      var R = DP.seasonRows ? DP.seasonRows(t) : [], bestW = 0, bestL = 0, cur = 0, curK = null, runW = 0, runL = 0;
      R.forEach(function (r) {
        runW = r.res === 'W' ? runW + 1 : 0; runL = r.res === 'L' ? runL + 1 : 0;
        bestW = Math.max(bestW, runW); bestL = Math.max(bestL, runL);
      });
      for (var i = R.length - 1; i >= 0; i--) { if (curK === null) curK = R[i].res; if (R[i].res !== curK) break; cur++; }
      return { t: t, bestW: bestW, bestL: bestL, cur: cur, curK: curK };
    });
    return { weeks: W, cats: cats, games: games, ap: ap, streaks: streaks };
  };
  // individual weekly highs from the locked starters' lines
  var SKI = [['Goals', 1], ['Assists', 2], ['Points', -1], ['Shots', 4], ['Hits', 6], ['Blocks', 7], ['PIM', 3], ['Special-teams points', 5], ['Takeaways', 8]];
  DP.playerRecords = function (details) {
    var E = DP.E, sk = SKI.map(function (x) { return { l: x[0], i: x[1], top: [] }; }), gk = [{ l: 'Goalie wins', top: [] }, { l: 'Saves', top: [] }, { l: 'Shutouts', top: [] }, { l: 'Save % (2+ GP)', top: [] }];
    var push = function (rec, v, row) { if (!(v > 0)) return; rec.top.push(Object.assign({ v: v }, row)); };
    details.forEach(function (d) {
      Object.keys(d.teams || {}).forEach(function (t) {
        var T = d.teams[t], act = {}; (T.active || []).forEach(function (id) { act[id] = 1; });
        Object.keys(T.pl || {}).forEach(function (id) {
          if (!act[id]) return;                                   // starters only: the lines that counted
          var l = T.pl[id], p = E.byId[id], row = { id: id, p: p, t: t, n: d.n, l: l };
          if (!p) return;
          if (p.G) {
            push(gk[0], l[1], row); push(gk[1], U.gSaves(l), row); push(gk[2], l[4], row);
            if (l[0] >= 2 && l[3] > 0) push(gk[3], U.gSv(l), row);
          } else sk.forEach(function (r) { push(r, r.i < 0 ? l[1] + l[2] : l[r.i], row); });
        });
      });
    });
    sk.concat(gk).forEach(function (r) {
      r.top.sort(function (a, b) { return b.v - a.v || a.n - b.n; });       // ties: who did it first
      var cut = r.top.length > 3 ? r.top[2].v : null;
      r.more = cut === null ? 0 : r.top.slice(3).filter(function (x) { return x.v === cut; }).length;   // tied with third, not shown
      r.top = r.top.slice(0, 3);
    });
    return { sk: sk, gk: gk };
  };

  // best single-day team totals (data/weeks/dNN.js: each day of each week scored on its own)
  var DAYCATS = [['PtD', 'Pt-D'], ['G', 'G'], ['A', 'A'], ['GA2', '2G+A'], ['PIM', 'PIM'], ['SOG', 'SOG'], ['STP', 'STP'], ['Hit', 'Hit'], ['Blk', 'Blk'], ['Tk', 'Tk'], ['Cor', 'Cor'], ['W', 'W'], ['SHO', 'SHO']];
  DP.dayRecords = function (weeks) {
    var out = DAYCATS.map(function (c) { return { k: c[0], l: c[1], best: null, sum: 0, n: 0 }; });
    weeks.forEach(function (W) {
      (W.days || []).forEach(function (x) {
        Object.keys(x.teams).forEach(function (t) {
          var T = x.teams[t];
          out.forEach(function (r) { var v = T[r.k] || 0; r.sum += v; r.n++; if (!r.best || v > r.best.v) { r.best = { v: v, t: t, d: x.d, n: W.n }; r.ties = 1; } else if (v === r.best.v) r.ties++; });
        });
      });
    });
    out.forEach(function (r) { r.avg = r.n ? r.sum / r.n : 0; });
    return out;
  };

  // MVP race: every starter's weekly lines in "category units" (his number divided by the spread of the 14 teams' weekly
  // totals in that category that week), summed over the weeks he was in a locked lineup. Skaters: G, A, 2G+A, PIM, SOG,
  // STP, Hit, Blk, Tk, Cor (+ Pt-D for defensemen). Goalies: W, SHO and goals saved above that week's league save % (x2:
  // it drives both GAA and SV%).
  DP.mvpRace = function (weeks, details) {
    var E = DP.E, by = {}, keyOf = {}, sdOf = function (vals) { var m = E.sum(vals) / vals.length; return Math.sqrt(E.sum(vals.map(function (x) { return (x - m) * (x - m); })) / vals.length) || 1; };
    E.CATS.forEach(function (c, i) { keyOf[c.k] = i; });
    details.forEach(function (W) {
      var w = weeks.filter(function (x) { return x.n === W.n; })[0]; if (!w) return;
      var col = function (k) { return E.teams.map(function (t) { return w.tot[t][k] || 0; }); };
      var sd = {}; ['G', 'A', 'GA2', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor', 'PtD', 'W', 'SHO'].forEach(function (k) { sd[k] = sdOf(col(k)); });
      var SA = E.sum(col('SA')), GA = E.sum(col('GA')), lg = SA ? 1 - GA / SA : 0.9;
      sd.GSAX = sdOf(E.teams.map(function (t) { var x = w.tot[t]; return (x.SA || 0) * ((x.SA ? 1 - (x.GA || 0) / x.SA : lg) - lg); }));
      Object.keys(W.teams || {}).forEach(function (t) {
        var T = W.teams[t];
        (T.active || []).forEach(function (id) {
          var p = E.byId[id], l = (T.pl || {})[id]; if (!p || !l) return;
          var v;
          if (p.G) v = l[1] / sd.W + l[4] / sd.SHO + 2 * (U.gSaves(l) - l[3] * lg) / sd.GSAX;
          else {
            v = l[1] / sd.G + l[2] / sd.A + (2 * l[1] + l[2]) / sd.GA2 + l[3] / sd.PIM + l[4] / sd.SOG + l[5] / sd.STP + l[6] / sd.Hit + l[7] / sd.Blk + l[8] / sd.Tk + l[9] / sd.Cor;
            if (p.pos === 'D') v += (l[1] + l[2]) / sd.PtD;
          }
          var o = by[id] || (by[id] = { p: p, v: 0, wk: 0, teams: {}, gp: 0 });
          o.v += v; o.wk++; o.teams[t] = 1; o.gp += l[0];
        });
      });
    });
    var all = Object.keys(by).map(function (k) { var o = by[k]; o.per = o.v / o.wk; o.teams = Object.keys(o.teams); return o; });
    return { sk: all.filter(function (o) { return !o.p.G; }).sort(function (a, b) { return b.v - a.v; }), gk: all.filter(function (o) { return o.p.G; }).sort(function (a, b) { return b.v - a.v; }) };
  };

  DP.pages.records = {
    title: 'League History',
    render: function (el, hsh) {
      var E = DP.E, me = DP.state.team, R = DP.recordData();
      var past = DP.pastSeasons && DP.pastSeasons(), q = (hsh && hsh.q) || {};
      // two of the buttons of League History are this page (HUBS in app.js): "This season" (view=review) and "Records", whose
      // records are a list to choose from. Only the one that is open is worked out. view=badges: a card of "This season" (app.js)
      var KIND = [['teams', 'Team weeks'], ['days', 'Single days'], ['runs', 'Streaks'], ['players', 'Players and lineups']].concat(past ? [['past', 'Past seasons']] : []);
      var season = q.view === 'review', view = season ? 'review' : KIND.some(function (k) { return k[0] === q.view; }) ? q.view : 'teams';
      var h = '<div class="page-head"><h1>' + DP.pageHead('records') + '</h1><p class="sub">' + (season ? (E.poSeeds() ? 'The season in review: ' : 'The season so far: ') + 'what happened, and one team\'s year. Every card can go to the chat as a picture.' : view === 'past' ? 'The seasons before this one, as they ended.' : 'This season\'s records from the real weekly results: each team\'s locked Fantrax lineup × NHL stats, ' + R.weeks.length + ' week' + (R.weeks.length === 1 ? '' : 's') + ' so far. Updated every night.') + '</p></div>';
      if (!R.weeks.length) {   // the summer and the first week of a season: the seasons before it, if there are any
        el.innerHTML = h + '<div class="callout">The records of ' + esc(DP.sy(0)) + ' start after week 1.' + (past ? ' Until then: the seasons before it.' : '') + '</div>' + (past ? '<div id="rb-past" class="u-mt"></div>' : '');
        if (past) DP.pastView(U.qs('#rb-past', el), q);
        return;
      }
      var fmtV = function (c, v) { return c === 12 ? v.toFixed(2) : c === 13 ? U.rate(v) : c === 10 ? U.fmt(v, 0) : U.fmt(v, 0); };
      var fmtA = function (c, v) { return c === 12 || c === 13 ? fmtV(c, v) : U.fmt(v, v < 10 ? 1 : 0); };   // "avg 0" shutouts said nothing
      // a matchup two weeks long holds about twice the games: said beside its records
      var wk = function (n) { var d = (E.weeks[n - 1] || {}).days || 7; return '<a href="' + U.hash('weekly', null, { w: n }) + '">week\u00a0' + n + '</a>' + (d > 10 ? ' (' + Math.round(d / 7) + ' weeks long)' : ''); };
      if (season) {
        // a link to the badges: they come first, and the story of the season after them (it fills in for a second or two, and pushed them down)
        var bf = DP.atNow() === 'rb-badges', rv = '<div id="rb-review"></div>', bh = '<details class="' + (bf ? 'u-mb' : 'u-mt') + ' card fold" id="rb-badges"' + (bf ? ' open' : '') + '><summary><h2>Badges <span class="small muted">what every team has earned</span></h2></summary><div></div></details>';
        el.innerHTML = h + (bf ? bh + rv : rv + bh);
        var bd = U.qs('#rb-badges', el), story = function () { var b = U.qs('#rb-review', el); if (b && !b.firstChild) DP.reviewView(b, q.team); };
        if (bf) DP.badgesView(bd.lastChild, story); else { story(); bd.addEventListener('toggle', function () { if (bd.open && !bd.lastChild.innerHTML) DP.badgesView(bd.lastChild); }); }
        return;
      }
      h += '<div class="controls"><label>Records of <select id="rb-kind">' + KIND.map(function (k) { return '<option value="' + k[0] + '"' + (k[0] === view ? ' selected' : '') + '>' + k[1] + '</option>'; }).join('') + '</select></label></div>';
      var kinds = function () { U.qs('#rb-kind', el).addEventListener('change', function (e) { DP.go('records', null, { view: e.target.value }); }); };
      if (view === 'past') { el.innerHTML = h + '<div id="rb-past"></div>'; kinds(); DP.pastView(U.qs('#rb-past', el), q); return; }
      if (view === 'teams') {
        h += '<div class="card"><h2>Best single week, by category</h2><div class="hint">The best team week in each category (goalie categories only from weeks that met the ' + (E.RULES.goalieMinGP || 2) + '-GP minimum), next to the average team week.</div><div class="recgrid">' +
          R.cats.map(function (x) {
            var b = x.best; if (!b) return '';
            return '<div class="rec' + (b.t === me ? ' mine' : '') + '"><div class="rl">' + esc(E.CATS[x.c].l) + '</div><div class="rv num">' + fmtV(x.c, b.v) + '</div><div class="rt">' + U.teamChip(b.t, { link: 1 }) + '</div><div class="small muted">' + wk(b.n) + ' · avg ' + fmtA(x.c, x.avg) + (b.tied.length ? '<br>Tied: ' + b.tied.map(function (o) { return esc(U.teamName(o.t)) + ' (' + wk(o.n) + ')'; }).join(', ') : '') + '</div></div>';
          }).join('') + '</div></div>';
        var gl = function (x, label) { var g = x.g; return '<li>' + U.teamChip(g.sa.W >= g.sb.W ? g.a : g.b, { link: 1, b: 1 }) + ' <span class="num">' + Math.max(g.sa.W, g.sb.W) + '-' + Math.min(g.sa.W, g.sb.W) + '</span> <span class="muted small">vs</span> ' + U.teamChip(g.sa.W >= g.sb.W ? g.b : g.a, { link: 1 }) + '<span class="u-right nw small muted">' + label + ' · ' + wk(x.n) + '</span></li>'; };
        var blow = R.games.slice().sort(function (a, b) { return b.margin - a.margin || b.top - a.top; }).slice(0, 5);
        var ties = R.games.slice().sort(function (a, b) { return b.ties - a.ties; }).slice(0, 3);
        h += '<div class="u-mt grid g2"><div class="card"><h2>Biggest wins</h2><div class="hint">Widest category margins in a matchup.</div><ul class="list-plain">' + blow.map(function (x) { return gl(x, 'by ' + x.margin); }).join('') + '</ul>' +
          '<h3 class="u-mt small">Most tied categories</h3><ul class="list-plain">' + ties.map(function (x) { return gl(x, x.ties + ' tied'); }).join('') + '</ul></div>';
        var apl = function (x) { return '<li>' + U.teamChip(x.t, { link: 1 }) + '<span class="u-right small muted">' + wk(x.n) + ' · beat <b class="num">' + U.pct(x.v) + '</b> of the league</span></li>'; };
        h += '<div class="card" data-fold="The share of the league each team week would have beaten"><h2>Best and worst weeks (all-play)</h2><div class="hint">A team week\'s 15 categories against every other team\'s that week: the share it would have beaten.</div><ul class="list-plain">' + R.ap.slice(0, 5).map(apl).join('') + '</ul><h3 class="u-mt small">Toughest weeks</h3><ul class="list-plain">' + R.ap.slice(-3).reverse().map(apl).join('') + '</ul></div></div>';
        var cc = []; R.weeks.forEach(function (w) { cc = cc.concat(DP.closeCalls ? DP.closeCalls(w) : []); });
        cc.sort(function (a, b) { return a.z - b.z; });
        var perCat = {}; cc = cc.filter(function (x) { perCat[x.c] = (perCat[x.c] || 0) + 1; return perCat[x.c] <= 2; });   // at most two per category
        if (cc.length) h += '<div class="u-mt card" data-fold="Categories decided by the smallest margins"><h2>Closest calls</h2><div class="hint">Categories won by the smallest margins of the season, measured against how spread out the league was in that category that week. Ties not included.</div><ul class="list-plain two">' +
          cc.slice(0, 8).map(function (x) { return '<li><span class="small">' + DP.closeTxt(x) + '</span><span class="u-right small muted">' + wk(x.n) + '</span></li>'; }).join('') + '</ul></div>';
      } else if (view === 'runs') {
        var st = R.streaks.slice().sort(function (a, b) { return b.bestW - a.bestW; });
        var cur = R.streaks.filter(function (x) { return x.cur >= 2 && x.curK !== 'T'; }).sort(function (a, b) { return b.cur - a.cur; });
        h += '<div class="card"><h2>Streaks</h2><div class="hint">Matchup results in a row (won or lost the week).</div><div class="grid g2"><div><h3 class="small">Longest winning streaks</h3><ul class="list-plain">' +
          st.slice(0, Math.max(4, Math.min(8, cur.length))).map(function (x) { return '<li>' + U.teamChip(x.t, { link: 1 }) + '<span class="u-right small muted"><b class="num">' + x.bestW + '</b> week' + (x.bestW === 1 ? '' : 's') + '</span></li>'; }).join('') + '</ul></div>' +
          '<div><h3 class="small">On a run right now</h3>' + (cur.length ? '<ul class="list-plain">' + cur.map(function (x) { return '<li>' + U.teamChip(x.t, { link: 1 }) + '<span class="u-right small ' + (x.curK === 'W' ? 'good' : 'bad') + '">' + (x.curK === 'W' ? 'won ' : 'lost ') + x.cur + ' straight</span></li>'; }).join('') + '</ul>' : '<p class="small muted">Nobody has two in a row right now.</p>') + '</div></div></div>';
        var CS = DP.catStreaks(), cl = function (c) { return esc(E.CATS[c].l || E.CATS[c].k); };
        var csW = CS.cur.filter(function (x) { return x.k === 'W' && x.n >= 3; }), csL = CS.cur.filter(function (x) { return x.k === 'L' && x.n >= 3; });
        var csLi = function (x, lost) { return '<li>' + U.teamChip(x.t, { link: 1 }) + '<span class="u-right small">' + (lost ? 'lost ' : 'won ') + '<b>' + cl(x.c) + '</b> <b class="num ' + (lost ? 'bad' : 'good') + '">' + x.n + '</b> weeks running</span></li>'; };
        h += '<div class="u-mt card" id="rb-cstreak"><h2>Category streaks</h2><div class="hint">Weeks in a row a team won (or lost) a category in its matchup. A goalie category forfeited under the goalie minimum counts as lost; a tie ends a streak.</div><div class="grid g3">' +
          '<div><h3 class="small">Winning runs now</h3>' + (csW.length ? '<ul class="list-plain">' + csW.slice(0, 8).map(function (x) { return csLi(x); }).join('') + '</ul>' : '<p class="small muted">None of 3+ weeks.</p>') + '</div>' +
          '<div><h3 class="small">Losing runs now</h3>' + (csL.length ? '<ul class="list-plain">' + csL.slice(0, 8).map(function (x) { return csLi(x, 1); }).join('') + '</ul>' : '<p class="small muted">None of 3+ weeks.</p>') + '</div>' +
          '<div><h3 class="small">Longest this season</h3><ul class="list-plain">' + CS.best.slice(0, 8).map(function (x) { return '<li>' + U.teamChip(x.t, { link: 1 }) + '<span class="u-right small"><b>' + cl(x.c) + '</b> <b class="num good">' + x.n + '</b> <span class="faint">wk ' + x.from + '–' + x.to + '</span></span></li>'; }).join('') + '</ul></div></div></div>';
      } else if (view === 'players') {
        h += '<div class="card"><h2>Individual weekly highs</h2><div class="hint">The best single weeks by players in a locked starting lineup (the lines that counted).</div><div id="rb-ind"><p class="small muted">Loading the weekly lines…</p></div></div>';
        h += '<div class="u-mt card" data-fold="The most category impact from locked starters"><h2>MVP race</h2><div class="hint">The most category impact from locked starters this season: each week\'s line measured against how spread out the ' + E.teams.length + ' teams were in each category that week, summed over the weeks he started (see Rules & Methods).</div><div id="rb-mvp"><p class="small muted">Loading the weekly lines…</p></div></div>';
        h += '<div class="u-mt card" data-fold="The one swap that would have changed a week most"><h2>Biggest lineup regrets</h2><div class="hint">The one swap that would have changed a week most: a bench player (or a minor-leaguer who played NHL games that week) in place of a starter at the same position, the week re-scored like the standings.</div><div id="rb-regret"><p class="small muted">Loading the weekly lines…</p></div></div>';
      } else {
        h += '<div class="card"><h2>Best single days</h2><div class="hint">The best one-day team total in each counting category (one NHL game day, the locked starters), next to the average team day.</div><div id="rb-days"><p class="small muted">Loading the days…</p></div></div>';
      }
      el.innerHTML = h;
      kinds();
      if (view === 'players') DP.loadWeeks(R.weeks.map(function (w) { return w.n; }), function (details) {
        var box = U.qs('#rb-ind', el); if (!box) return;
        var P = DP.playerRecords(details);
        var one = function (r, fmt) { return r.top.length ? '<li><span class="rk">' + esc(r.l) + '</span><span class="who">' + r.top.map(function (x, i) { return (i ? '<span class="faint small">' : '<b>') + '<span class="num">' + (fmt ? fmt(x.v) : x.v) + '</span> ' + ui.plink(x.p) + (i ? '' : '</b>') + ' <span class="small muted">' + esc(U.teamName(x.t)) + ', wk ' + x.n + '</span>' + (i ? '</span>' : ''); }).join('<br>') + (r.more ? '<br><span class="faint small">+' + r.more + ' more tied at ' + (fmt ? fmt(r.top[2].v) : r.top[2].v) + '</span>' : '') + '</span></li>' : ''; };
        box.innerHTML = '<ul class="list-plain recind">' + P.sk.map(function (r) { return one(r); }).join('') + P.gk.map(function (r, i) { return one(r, i === 3 ? U.rate : null); }).join('') + '</ul>';
        var rgb = U.qs('#rb-regret', el);
        if (rgb && DP.lineupRegrets) {
          // a week (14 team-weeks of swaps) per turn: the whole season in one go froze a phone-speed CPU for 0.16 s
          var all = [];
          U.inTurns(R.weeks, function (w) { (DP.lineupRegrets(w.n) || []).forEach(function (x) { all.push(x); }); }, function () {
            all.sort(function (a, b) { return (b.flip - a.flip) || b.gain - a.gain || b.n - a.n; });
            rgb.innerHTML = all.length ? '<ul class="list-plain">' + all.slice(0, 6).map(function (x) { return '<li><span class="small">' + DP.regretText(x) + '</span><span class="u-right nw small muted">' + wk(x.n) + '</span></li>'; }).join('') + '</ul><p class="small muted">' + all.filter(function (x) { return x.flip; }).length + ' matchups this season would have flipped with one different start.</p>' : '<p class="small muted">Bench lines aren\'t published for these weeks yet.</p>';
          }, function () { return document.body.contains(rgb); });
        }
        var mb = U.qs('#rb-mvp', el);
        if (mb) {
          var MV = DP.mvpRace(R.weeks, details), row = function (o, i) { return '<li><div class="fml">' + ui.pcell(o.p, { pos: 1 }) + '<div class="fmd small muted">' + (i + 1) + '. ' + o.teams.map(function (t) { return U.teamLabel(t); }).join(', ') + ' · ' + o.wk + ' week' + (o.wk === 1 ? '' : 's') + ' · ' + o.gp + ' GP</div></div><span class="fmr num"><b>' + U.fmt(o.v, 1) + '</b><br><span class="faint small">' + U.fmt(o.per, 2) + '/wk</span></span></li>'; };
          mb.innerHTML = '<div class="grid g2"><div><h3 class="small">Skaters</h3><ol class="list-plain fmlist">' + MV.sk.slice(0, 10).map(row).join('') + '</ol></div><div><h3 class="small">Goalies</h3><ol class="list-plain fmlist">' + MV.gk.slice(0, 6).map(row).join('') + '</ol></div></div>';
        }
      });
      if (view === 'days' && DP.loadDays) {
        var ns = R.weeks.map(function (w) { return w.n; }), sc = DP.league.score; if (sc && sc.week && ns.indexOf(sc.week) < 0) ns.push(sc.week);
        var got = [], i = 0;
        (function next() {
          if (i < ns.length) return DP.loadDays(ns[i++], function (D) { if (D) got.push(D); next(); });
          var db = U.qs('#rb-days', el); if (!db) return;
          if (!got.length) { db.innerHTML = '<p class="small muted">Day-by-day numbers aren\'t published yet.</p>'; return; }
          db.innerHTML = '<div class="recgrid">' + DP.dayRecords(got).map(function (r) {
            var b = r.best; if (!b) return '';
            return '<div class="rec' + (b.t === me ? ' mine' : '') + '"><div class="rl">' + esc(r.l) + '</div><div class="rv num">' + (r.k === 'Cor' ? U.fmt1(b.v) : U.fmt(b.v, 0)) + '</div><div class="rt">' + U.teamChip(b.t, { link: 1 }) + '</div><div class="small muted">' + esc(U.date(new Date(b.d + 'T12:00:00Z'))) + (r.ties > 1 ? ' (first of ' + r.ties + ')' : '') + ' · avg ' + U.fmt(r.avg, 1) + '</div></div>';
          }).join('') + '</div>';
        })();
      }
    }
  };
})();
