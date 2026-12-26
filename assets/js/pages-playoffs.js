/* Dynasty Puck HQ - the Playoff Picture page (#/playoffs) and its bracket. The math behind it is in pages-season.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  // whom a team could meet in a round it reaches in the share tot of the seasons. The precomputed simulation leaves out opponents it met too seldom:
  // for a 2% team there may be one ("Likeliest opponents:" stood before a single name) or none (it stood before nothing)
  DP.pathOpps = function (o, tot) {
    var top = Object.keys(o).sort(function (x, y) { return o[y] - o[x]; }).slice(0, 3);
    return top.length ? ' Likeliest opponent' + (top.length > 1 ? 's' : '') + ': ' + top.map(function (u) { return esc(U.teamName(u)) + ' ' + U.pct(o[u] / tot); }).join(', ') : ' Too seldom to say against whom.';
  };

  // the bracket once its seeds are settled: every matchup that is known, with its score when it has been played and the
  // simulation's chance to win it when it hasn't; "?" where the pair depends on a matchup still to come
  function realBracket(seeds, by, wks, me) {
    var E = DP.E, nPO = (DP.meta.playoffs || {}).teams || 8, keys = ['r2', 'fin', 'champ'], ch = E.champion(), past = E.poWeeks(), sc0 = DP.league.score, last = wks[wks.length - 1];
    // the round being played: the live odds, as Live and the home page show them; level goes to the higher seed. The season
    // simulation only knows the nightly projection, so it said 52% while Live said 82%
    var lv = function (m, wi) {
      if (past[wi] || !sc0 || sc0.final || !sc0.teams || sc0.week !== wi + 1 || !DP.liveOdds) return null;
      var o = DP.liveOdds(m[0], m[1]); return o ? [1 - o.loss, o.loss] : null;
    };
    var line = function (t, wi, k, sc, j, win, L) {
      var tx = L ? '<span class="num small muted" title="chance to go through, with the score so far (level goes to the higher seed)">' + U.odds(L[j]) + '</span>' : sc ? '<b class="num' + (win === t ? ' good' : '') + '" title="categories won">' + sc[j] + '</b>' : '<span class="num small muted" title="chance to win this matchup">' + U.odds(by[t][keys[k]]) + '</span>';
      return '<div class="bt' + (t === me ? ' mine' : '') + '"><span class="sd">' + (seeds.indexOf(t) + 1) + '</span>' + (win === t ? '<b>' + U.teamChip(t, { link: 1 }) + '</b>' : U.teamChip(t, { link: 1 })) + tx + '</div>';
    };
    var fin = null, b = '<div class="bracket">' + wks.map(function (wi, k) {
      var pr = E.poPairs(wi), n = Math.max(1, nPO / Math.pow(2, k + 1)), played = !!past[wi], h = '<div class="bcol"><div class="bh">' + (k === wks.length - 1 ? 'Final' : 'Round ' + (k + 1)) + ' · week ' + (wi + 1) + (played ? ' · final score' : wi === E.nowWeek() ? ' · being played' : '') + '</div>';
      if (!pr) { for (var q = 0; q < n; q++) h += '<div class="bm"><div class="bt muted small">Set by round ' + k + '</div></div>'; return h + '</div>'; }
      return h + pr.map(function (m) {
        var sc = played ? E.poScore(m[0], m[1], wi) : null, w = played ? E.poWinner(m[0], m[1], wi) : null, L = lv(m, wi);
        if (L && wi === last) { fin = {}; fin[m[0]] = L[0]; fin[m[1]] = L[1]; }
        return '<div class="bm">' + line(m[0], wi, k, sc, 0, w, L) + line(m[1], wi, k, sc, 1, w, L) + '</div>';
      }).join('') + '</div>';
    }).join('');
    var tOdds = function (t) { return fin ? fin[t] || 0 : by[t].champ; };
    var favs = E.teams.filter(function (t) { return tOdds(t) > 0; }).sort(function (x, y) { return tOdds(y) - tOdds(x); }).slice(0, 3);
    b += '<div class="bcol"><div class="bh">' + (ch ? 'Champion' : 'Title odds') + '</div><div class="bm champ">' + (ch ? [ch] : favs).map(function (t) { return '<div class="bt' + (t === me ? ' mine' : '') + '">' + U.teamChip(t, { link: 1 }) + (ch ? '' : '<span class="num small muted" title="title odds">' + DP.poPct(tOdds(t)) + '</span>') + '</div>'; }).join('') + '</div></div></div>';
    var S = DP.poStatus(me), tx = !S ? '' : S.champ || S.out ? '<b>' + esc(U.teamName(me)) + '</b> ' + esc(S.text) + '.' : DP.titleWhy(me, E.teams.map(function (t) { return by[t]; }));
    return b + (tx ? '<div class="u-mts callout small"><b>' + U.teamBadge(me) + ' Your ' + (S.champ || S.out ? 'season' : 'path') + '</b><p style="margin:4px 0">' + tx + '</p></div>' : '');
  }
  DP.pages.playoffs = {
    title: 'Playoff odds',
    render: function (el, hsh) {
      var E = DP.E, me = DP.state.team, act = E.actual(), M = DP.playoffMath(), divs = (DP.league.fantrax || {}).divisions || {};
      if (DP.early(0)) { el.innerHTML = '<div class="page-head"><h1>' + DP.pageHead('playoffs') + '</h1><p class="sub">The bracket and every team\'s odds round by round.</p></div>' + DP.earlyHtml(0, me); return; }
      var PO = DP.meta.playoffs || {}, wks = (PO.weeks || [25, 26, 27]).map(function (n) { return n - 1; });
      // once the regular season is in the standings the bracket is real: its seeds, then its results (null before that)
      var real = E.poSeeds(), champT = E.champion(), pastPo = E.poWeeks(), leftPo = wks.filter(function (wi) { return !pastPo[wi]; });
      // who is in or out, and the points that make sure of it: only once the math can settle anything ("not yet" stood there 14 times all winter)
      var FS = M && !real && DP.firstSettle ? DP.firstSettle() : null, from = FS ? Math.min(FS.in || 99, FS.out || 99) : 0, early = !!FS && from > FS.wk && E.teams.every(function (t) { return M[t].st === 'alive'; });
      var h = '<div class="page-head"><h1>' + DP.pageHead('playoffs') + '</h1><p class="sub">' + (champT ? 'The bracket as it was played, and how every team finished. ' : real ? 'The bracket with the results so far, each team\'s odds round by round (simulated from the results on file), and who has the most NHL games in the playoff weeks left. ' : 'The projected bracket, each team\'s odds round by round (simulated from the real standings)' + (early ? '' : ', what is already settled,') + ' and who has the most NHL games in the playoff weeks. ') + esc(String(PO.note || '').replace(/ \(commissioner[^)]*\)/g, '')).replace(/\b1-2\b/, '<span class="nw">1-2</span>') + '</p></div>';
      var one = ((hsh && hsh.q) || {}).team || me; if (one) h += '<div class="callout" id="po-me">' + DP.oddsLine(one) + '</div>';
      if (real) h += '<div class="card"><h2>Playoff bracket</h2><div class="hint">Seeds from the final standings' + (PO.divisionWinnersTopSeeds ? ', division winners in seeds 1-2' : '') + '. ' + (champT ? '' : 'Percentages: chance to win the matchup' + (DP.league.score && !DP.league.score.final && wks.indexOf(DP.league.score.week - 1) >= 0 ? ' (the round being played: with the score so far)' : '') + '. ') + (Object.keys(pastPo).length ? 'Scores: categories won that week, rebuilt from the locked lineups and NHL stats; a level matchup goes to the higher seed here. Fantrax has the official result.' : '') + '</div><div id="po-br"><p class="muted small">Simulating the season…</p></div></div>';
      else h += '<div class="card"><h2>Projected bracket</h2><div class="hint">Percentages: round 1 shows the chance to make the playoffs, the later rounds the chance to get that far. Seeds = projected standings (category win %: the real record plus the simulated weeks left)' + (PO.divisionWinnersTopSeeds ? ', with each division\'s projected leader in seeds 1-2' : '') + '.</div><div id="po-br"><p class="muted small">Simulating the season…</p></div></div>';
      h += '<div class="u-mt card flush"><h2>' + (champT ? 'How every team finished' : 'Odds by round') + '</h2><div class="hint">' + (act && !act.odd && !real ? act.done + ' of ' + E.REG_WEEKS + ' weeks played, ' + (M ? M[E.teams[0]].left : 0) + ' category decisions left for every team. ' : '') + (DP.midWeekNote() ? esc(DP.midWeekNote()) + ' ' : '') + (real ? 'The standings are final.' : early ? 'The math can\'t rule anybody in or out before week ' + from + '. From then on two more columns say who is in or out and the points that guarantee a place; until then they are under Columns.' : '"Settled" only when the math rules it in or out no matter what happens. "Points that guarantee a place": category points (W + ½T) for a top-' + (PO.teams || 8) + ' finish whatever the other teams do.') + '</div><div id="po-tbl" class="u-pad u-padb"><p class="muted small">…</p></div></div>';
      h += '<div class="u-mt card" data-fold="Every team\'s odds, night by night"><h2>Playoff odds through the season</h2><div class="hint">Every team\'s playoff odds on each night on file: the same season simulation run with that night\'s standings, rosters and projections (re-run with today\'s model, so the nights compare). Point at or tap a line to pick a team out' + (me ? '; yours is the thick one' : '') + '.</div><div id="po-hist"><p class="small muted">Loading…</p></div></div>';
      // closed until the playoffs come into view (two long tables, months ahead of time)
      var pw = DP.inSeason('plweeks') ? ' open' : '';
      if (leftPo.length) h += '<details class="u-mt card flush fold"' + pw + '><summary><h2>Playoff-week schedule</h2></summary><div class="hint">NHL games for each team\'s current optimal lineup (' + U.rule('lineup') + ') in the playoff weeks, from the real NHL schedule: the goalies\' team games count too, so these run above the games on Schedule, My week, which counts skaters only. More games = more counting stats in a one-week matchup. Rosters as they are today.</div><div id="po-sch" class="u-pad u-padb"></div></details>';
      if (me && E.rosters[me] && leftPo.length && !(real && real.indexOf(me) >= (PO.teams || 8))) h += '<details class="u-mt card flush fold"' + pw + '><summary><h2>Your players in the playoff weeks</h2></summary><div class="hint">NHL games for each player on ' + esc(U.teamName(me)) + ' in each playoff week, from the real NHL schedule (players not in the NHL left out). ★ = in the current optimal lineup for the final week.</div><div id="po-mine" class="u-pad u-padb"></div></details>';
      var q = (hsh && hsh.q) || {};
      h += DP.simAgainHtml(!!(q.n || q.po || q.noise !== undefined));
      el.innerHTML = h;
      DP.simAgain(el, q);
      // schedule edge: the playoff weeks still to play, for the teams that can still be in them
      var rl = function (wi, sh) { var k = wks.indexOf(wi); return (k === wks.length - 1 ? 'Final' : (sh ? 'R' : 'Round ') + (k + 1)) + ' (wk ' + (wi + 1) + ')'; };
      var pairN = real && leftPo.length ? E.poPairs(leftPo[0]) : null, inIt = real ? (pairN ? [].concat.apply([], pairN) : real.slice(0, PO.teams || 8)) : E.teams;
      if (leftPo.length) {
      var sch = inIt.map(function (t) {
        var g = leftPo.map(function (wi) { var lu = E.baseline[t][wi] && E.baseline[t][wi].lu; return lu ? E.sum(lu.F.concat(lu.D, lu.G).map(function (x) { return E.games(x.p, wi).N || 0; })) : 0; });
        return { t: t, g: g, tot: E.sum(g) };
      });
      var lo = Math.min.apply(null, sch.map(function (r) { return r.tot; })), hi = Math.max.apply(null, sch.map(function (r) { return r.tot; }));
      ui.table(U.qs('#po-sch', el), {
        rows: sch, sort: 'tot', csv: 'playoff-week-games.csv', rowCls: function (r) { return r.t === me ? 'mine' : ''; },
        cols: [{ k: 't', l: 'Team', v: function (r) { return U.teamName(r.t); }, f: function (r) { return U.teamChip(r.t, { link: 1 }); } }]
          .concat(leftPo.map(function (wi, k) { return { k: 'g' + k, l: rl(wi), cls: 'num', v: function (r) { return r.g[k]; } }; }))
          .concat([{ k: 'tot', ph: 1, l: 'Total', cls: 'num', v: function (r) { return r.tot; }, f: function (r) { var x = (r.tot - lo) / Math.max(1, hi - lo); return '<b class="' + (x > 0.75 ? 'good' : x < 0.25 ? 'bad' : '') + '">' + r.tot + '</b>'; } }])
      });
      }
      // per player (eighth HQ usability test: the team totals only, so finding who plays most meant flipping three weeks)
      if (U.qs('#po-mine', el)) {
        var luF = E.baseline[me][wks[wks.length - 1]] && E.baseline[me][wks[wks.length - 1]].lu, inLu = {};
        if (luF) luF.F.concat(luF.D, luF.G).forEach(function (x) { inLu[x.p.id] = 1; });
        var mrows = E.rosters[me].filter(function (p) { return p.r && p.nt26; }).map(function (p) {
          var g = leftPo.map(function (wi) { return E.games(p, wi).N || 0; }); return { p: p, g: g, tot: E.sum(g) };
        });
        ui.table(U.qs('#po-mine', el), {
          rows: mrows, sort: 'tot', csv: 'my-playoff-week-games.csv',
          cols: [{ k: 'n', l: 'Player', ph: 1, v: function (r) { return r.p.n; }, f: function (r) { return (inLu[r.p.id] ? '★ ' : '') + ui.pcell(r.p, { pos: 1 }); } }]
            .concat(leftPo.map(function (wi, k) { return { k: 'g' + k, l: rl(wi, 1), cls: 'num', v: function (r) { return r.g[k]; } }; }))
            .concat([{ k: 'tot', l: 'Total', ph: 1, cls: 'num', v: function (r) { return r.tot; }, f: function (r) { return '<b>' + r.tot + '</b>'; } }])
        });
      }
      if (DP.loadValues) DP.loadValues(function (V) { var hb = U.qs('#po-hist', el); if (!hb) return; if (!V || !V.odds || !Object.keys(V.odds).length) { hb.innerHTML = '<p class="small muted">The odds history comes with the nightly update.</p>'; return; } DP.getSim(function (sim) { if (U.qs('#po-hist', el) === hb) hb.innerHTML = DP.oddsChart(me, null, 0, sim); }); });
      DP.getSim(function (sim) {
        if (!U.qs('#po-br', el)) return;
        var by = {}; sim.forEach(function (r) { by[r.t] = r; });
        if (one) U.qs('#po-me', el).innerHTML = DP.oddsLine(one, sim);
        if (real) { U.qs('#po-br', el).innerHTML = realBracket(real, by, wks, me); return oddsTable(by); }
        // projected seeds: the projected standings (category win %), with each division's leader in the top seeds when
        // the league says so, as the simulation seeds every season (sixth HQ usability test: sorting by average seed put
        // two East teams in seeds 1-2)
        var order = sim.slice().sort(function (a, b) { return b.pct - a.pct || a.avgSeed - b.avgSeed; }).map(function (r) { return r.t; });
        var divs = (DP.league.fantrax || {}).divisions || {};
        if (PO.divisionWinnersTopSeeds && order.some(function (t) { return divs[t]; })) {
          var seenD = {}, winners = order.filter(function (t) { var d = divs[t]; if (!d || seenD[d]) return false; seenD[d] = 1; return true; });
          order = winners.concat(order.filter(function (t) { return winners.indexOf(t) < 0; }));
        }
        var seeds = order.slice(0, PO.teams || 8);
        var br = PO.bracket || [[1, 8], [4, 5], [3, 6], [2, 7]];
        var tm = function (t, k) { var r = by[t]; return '<div class="bt' + (t === me ? ' mine' : '') + '"><span class="sd">' + (k + 1) + '</span>' + U.teamChip(t, { link: 1 }) + '<span class="num small muted">' + DP.poPct(r.po) + '</span></div>'; };
        var b = '<div class="bracket"><div class="bcol"><div class="bh">Round 1 · week ' + (wks[0] + 1) + '</div>' + br.map(function (m) {
          return '<div class="bm">' + tm(seeds[m[0] - 1], m[0] - 1) + tm(seeds[m[1] - 1], m[1] - 1) + '</div>';
        }).join('') + '</div>';
        // later rounds: the more likely team of each pair, by its chance to reach that round
        var pairs = br.map(function (m) { return [seeds[m[0] - 1], seeds[m[1] - 1]]; });
        var adv = function (list, key) { return list.map(function (pr) { return by[pr[0]][key] >= by[pr[1]][key] ? pr[0] : pr[1]; }); };
        var r2 = adv(pairs, 'r2'), r2p = [[r2[0], r2[1]], [r2[2], r2[3]]], fin = adv(r2p, 'fin'), champ = by[fin[0]].champ >= by[fin[1]].champ ? fin[0] : fin[1];
        var cell = function (t, key, lab) { return '<div class="bt' + (t === me ? ' mine' : '') + '">' + U.teamChip(t, { link: 1 }) + '<span class="num small muted" title="' + esc(lab) + '">' + DP.poPct(by[t][key]) + '</span></div>'; };
        b += '<div class="bcol"><div class="bh">Round 2 · week ' + (wks[1] + 1) + '</div>' + r2p.map(function (pr) { return '<div class="bm">' + cell(pr[0], 'r2', 'chance to reach round 2') + cell(pr[1], 'r2', 'chance to reach round 2') + '</div>'; }).join('') + '</div>';
        b += '<div class="bcol"><div class="bh">Final · week ' + (wks[2] + 1) + '</div><div class="bm">' + cell(fin[0], 'fin', 'chance to reach the final') + cell(fin[1], 'fin', 'chance to reach the final') + '</div></div>';
        // the likeliest champions wherever they sit (eighth HQ usability test: the bracket moved on the likelier team of each
        // pair and crowned the 3rd favorite, with the favorite out in round 2)
        var favs = sim.slice().sort(function (x, y) { return y.champ - x.champ; }).slice(0, 3);
        b += '<div class="bcol"><div class="bh">Title odds</div><div class="bm champ">' + favs.map(function (x) { return cell(x.t, 'champ', 'title odds'); }).join('') + '</div></div></div>';
        b += '<p class="small muted">Later rounds show the more likely team from each pair, with its chance to get that far; a projection, not a forecast of any one matchup. Title odds are the three likeliest champions, wherever they sit' + (favs[0].t !== champ ? ' (' + esc(U.teamName(favs[0].t)) + ' is the favorite though the pairs above don\'t carry it to the final)' : '') + '.</p>';
        // my path: seed, likeliest opponents round by round (when the simulation counted them), and why the title odds
        // sit where they do
        var mine = me && by[me];
        if (mine && mine.po >= 0.005) {
          var labs = ['Round 1', 'Round 2', 'Final'], reach = [mine.po, mine.r2, mine.fin];
          var sd = mine.seed.map(function (x, k) { return [k, x]; }).filter(function (x) { return x[0] < (PO.teams || 8) && x[1] >= 0.005; }).sort(function (x, y) { return y[1] - x[1]; }).slice(0, 3);
          b += '<div class="u-mts callout small"><b class="path-h">' + U.teamBadge(me) + ' Your path</b>' +
            '<p style="margin:4px 0">' + DP.titleWhy(me, sim) + '</p>' +
            (sd.length ? '<p style="margin:4px 0">Seed: ' + sd.map(function (x) { return U.ord(x[0] + 1) + ' ' + DP.poPct(x[1]); }).join(', ') + '.</p>' : '') +
            (mine.opp && mine.opp.length ? '<ul class="list-plain">' + mine.opp.map(function (o, k) {
              var tot = reach[k]; if (!o || !(tot >= 0.005)) return '';
              return '<li><b class="nw">' + (labs[k] || 'Round ' + (k + 1)) + '</b><span>' + DP.poPct(tot) + ' to get there.' + DP.pathOpps(o, tot) + '</span></li>';
            }).join('') + '</ul><p class="faint" style="margin:2px 0 0">Opponent shares are of the seasons in which you reach that round.</p>' : '') + '</div>';
        }
        U.qs('#po-br', el).innerHTML = b;
        oddsTable(by);
      });
      function oddsTable(by) {
        var expPick = function (s) { return E.sum(s.slot.map(function (x, k) { return x * (k + 1); })); };
        // a round, or the title, for a team that didn't make the playoffs: nothing to give odds on
        var odd = function (r, x, d) { return real && !DP.poStatus(r.t).made ? '–' : DP.poPct(x, d); };
        var rows = E.teams.map(function (t) { return { t: t, s: by[t], m: M ? M[t] : null, a: act && !act.odd ? act.rec[t] : null }; });
        ui.table(U.qs('#po-tbl', el), {
          rows: rows, sort: champT ? 'st' : real ? 'champ' : 'po', csv: 'playoff-odds.csv', rowCls: function (r) { return r.t === me ? 'mine' : ''; },
          cols: [
            { k: 't', l: 'Team', v: function (r) { return U.teamName(r.t); }, f: function (r) { return U.teamChip(r.t, { link: 1, b: 1 }); } },
            { k: 'div', l: 'Div', v: function (r) { return divs[r.t] || ''; } },
            { k: 'rec', l: 'W-L-T', cls: 'num', v: function (r) { return r.m ? r.m.pts : null; }, f: function (r) { return r.a ? r.a.W + '-' + r.a.L + '-' + r.a.T : '–'; } },
            { k: 'seed', l: real ? 'Seed' : 'Avg seed', cls: 'num', v: function (r) { return real ? -real.indexOf(r.t) : -r.s.avgSeed; }, f: function (r) { return real ? (real.indexOf(r.t) < (PO.teams || 8) ? U.ord(real.indexOf(r.t) + 1) : '–') : U.fmt(r.s.avgSeed, 1); } },
            { k: 'po', ph: 1, l: 'Playoffs', cls: 'num', v: function (r) { return r.s.po; }, f: function (r) { return '<b>' + DP.poPct(r.s.po) + '</b>'; } },
            { k: 'r2', l: 'Round 2', cls: 'num', v: function (r) { return r.s.r2; }, f: function (r) { return odd(r, r.s.r2); } },
            { k: 'fin', l: 'Final', cls: 'num', v: function (r) { return r.s.fin; }, f: function (r) { return odd(r, r.s.fin, 1); } },
            { k: 'champ', ph: 1, l: 'Title', cls: 'num', v: function (r) { return r.s.champ; }, f: function (r) { return odd(r, r.s.champ, 1); } },
            { k: 'first', l: '1st place', cls: 'num', v: function (r) { return r.s.first; }, f: function (r) { return DP.poPct(r.s.first, 1); }, title: 'Chance to win the regular season' },
            { k: 'last', l: 'Last', cls: 'num', v: function (r) { return r.s.last; }, f: function (r) { return DP.poPct(r.s.last, 1); }, title: 'Chance to finish last' },
            { k: 'slot', l: DP.yr(1) + ' pick', cls: 'num', asc: true, v: function (r) { return expPick(r.s); }, f: function (r) { return '#' + U.fmt(expPick(r.s), 1); }, title: 'Expected spot in the ' + DP.yr(1) + ' league draft (the worst team picks first; playoff teams by the round they go out)' },
            { k: 'st', cls: 'nw', off: early ? 1 : 0, l: 'Settled', v: function (r) { return r.m ? (r.m.st === 'in' ? 2 : r.m.st === 'out' ? 0 : 1) : null; }, f: function (r) { return !r.m ? '–' : r.m.st === 'in' ? '<span class="badge good">' + 'clinched' + '</span>' + (r.m.div ? ' <span class="badge good">division</span>' : '') : r.m.st === 'out' ? '<span class="badge bad">' + 'eliminated' + '</span>' : '<span class="faint small">not yet</span>'; } },
            { k: 'need', l: 'Points that guarantee a place', cls: 'num nw', off: early ? 1 : 0, v: function (r) { return r.m ? r.m.need : null; }, f: function (r) { return r.m ? (r.m.st === 'in' ? '✓' : r.m.need > r.m.left ? '<span class="faint small">needs help</span>' : U.fmt(r.m.need, 1) + ' <span class="faint small">of ' + r.m.left + ' left</span>') : '–'; }, title: 'Category points (W + T/2) it would still need to be sure of a top-8 finish whatever anyone else does. "Needs help" = it can\'t be sure on its own results alone; it needs other teams to lose too.' }
          ].filter(function (c) { return !(real && /^(need|po|first|last|st)$/.test(c.k)) && !(champT && /^(r2|fin|champ)$/.test(c.k)); }).concat(real ? [
            // once the bracket is real: where each team's season stands
            { k: 'st', ph: 1, cls: 'nw', l: 'Playoffs', v: function (r) { var S = DP.poStatus(r.t); return S.champ ? 9 : !S.made ? 0 : S.out ? S.k + 1 : 8; }, f: function (r) { var S = DP.poStatus(r.t); return '<span class="badge ' + (S.champ || !S.out ? 'good' : S.made ? '' : 'bad') + '">' + esc(S.short) + '</span>'; } }
          ] : [])
        });
      }
    }
  };
})();
