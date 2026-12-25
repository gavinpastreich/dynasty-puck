/* Dynasty Puck HQ - two teams side by side, the first view of the Rivalries page (it was the Tale of the Tape page). This season (record, projected finish, odds),
   the dynasty picture (value, core by season, prospects, picks, cap), all 15 categories, every meeting (real and
   all-play) with the next scheduled one simulated, best players, and how the two fit as trade partners. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;

  function catFmt(c, v) {
    if (v === null || v === undefined || isNaN(v)) return '–';
    if (c === 12) return v.toFixed(2);
    if (c === 13) return U.rate(v);
    return U.fmt(v, v < 10 ? 1 : 0);
  }
  // both teams' numbers for one tale-of-the-tape line; better: 'hi' | 'lo' | null (no "better" side)
  // sim: the season simulation with the playoff results in it, once there are any (title odds of a team that is out are 0,
  // while E.contention keeps every team's as they were before the playoffs)
  DP.tapeData = function (a, b, sim) {
    var E = DP.E, TS = DP.teamSummary(), C = E.contention(), act = E.actual(), L = E.LENS_MODEL;
    var place = {}; [a, b].forEach(function (t) { place[t] = act && act.done ? DP.standPlace(t) : undefined; });
    var side = function (t) {
      var s = TS[t], ws = E.windowStrength(t), pk = E.picksOf(t), r = act && act.rec[t];
      return {
        t: t, s: s, c: C[t], rec: r || null, place: place[t] || null, ws: ws,
        picks: pk.length, pickV: E.sum(pk.map(function (x) { return E.pickValue(x, L); })),
        p1: pk.filter(function (x) { return x.round === 1; }).length
      };
    };
    var A = side(a), B = side(b), Y = E.YEARS, pa = DP.poStatus && DP.poStatus(a), pb = pa && DP.poStatus(b), done = !!(pa && pb);   // done: the regular season is over
    var early = DP.early(0);   // this season's auction is to come: no odds
    var champ = function (t) { return sim ? sim.filter(function (r) { return r.t === t; })[0].champ : C[t].champ; };
    var rows = [
      { g: 'This season' },
      act && act.done ? { l: 'Category record', a: A.rec ? (A.rec.W + A.rec.T / 2) / Math.max(1, A.rec.W + A.rec.L + A.rec.T) : null, b: B.rec ? (B.rec.W + B.rec.T / 2) / Math.max(1, B.rec.W + B.rec.L + B.rec.T) : null, better: 'hi',
        f: function (v, X) { return X.rec ? X.rec.W + '-' + X.rec.L + '-' + X.rec.T + ' <span class="faint">' + U.ord(X.place) + '</span>' : '–'; } } : null,
      early ? null : done ? { l: 'Final standing', a: pa.seed, b: pb.seed, better: 'lo', f: function (v) { return U.ord(v); } } : { l: 'Projected finish', a: A.s.exp.rank, b: B.s.exp.rank, better: 'lo', f: function (v, X) { return U.ord(v) + ' <span class="faint">' + U.fmt(X.s.exp.pct * 100, 1) + '%</span>'; } },
      early ? null : done ? { l: 'Playoffs', a: +pa.made, b: +pb.made, better: 'hi', f: function (v, X) { return (X === A ? pa : pb).short; } } : { l: 'Playoff odds', a: A.c.po, b: B.c.po, better: 'hi', f: function (v) { return DP.poPct(v, 0); } },
      early ? null : { l: 'Title odds', a: champ(a), b: champ(b), better: 'hi', f: function (v) { return DP.poPct(v, 1); } },
      { l: U.wk(E.weeks[(DP.planWeek ? DP.planWeek() : 1) - 1]) + ' lineup, ' + Y[0] + ' WAR', a: DP.hubLineup(a).war, b: DP.hubLineup(b).war, better: 'hi', f: function (v) { return U.fmt(v, 1); } },
      { l: 'Dynasty power rank', a: A.s.prank, b: B.s.prank, better: 'lo', f: function (v) { return U.ord(v); } },
      { g: 'Dynasty' },
      { l: 'Dynasty value (roster)', a: A.s.dv, b: B.s.dv, better: 'hi', f: function (v) { return U.fmt(v, 0); } },
      { l: 'Core strength ' + Y[1], a: A.ws[1], b: B.ws[1], better: 'hi', f: function (v) { return U.fmt(v, 1) + ' <span class="faint">WAR</span>'; } },
      { l: 'Core strength ' + Y[2], a: A.ws[2], b: B.ws[2], better: 'hi', f: function (v) { return U.fmt(v, 1) + ' <span class="faint">WAR</span>'; } },
      { l: 'Prospect pool', a: A.s.pros, b: B.s.pros, better: 'hi', f: function (v, X) { return U.fmt(v, 1) + ' <span class="faint">' + U.ord(X.s.prosRank) + ' · ' + X.s.nMnr + ' MNR</span>'; } },
      { l: 'Draft picks', a: A.pickV, b: B.pickV, better: 'hi', f: function (v, X) { return X.picks + ' <span class="faint">(' + X.p1 + ' first' + (X.p1 === 1 ? '' : 's') + ') <span class="nw">· value ' + U.fmt(v, 1) + '</span></span>'; } },
      { l: 'Avg starter age', a: A.s.age, b: B.s.age, better: null, f: function (v) { return U.fmt(v, 1); } },
      { g: 'Cap' },
      { l: 'Cap space ' + Y[0], a: A.s.cap[0].space, b: B.s.cap[0].space, better: 'hi', f: function (v) { return U.m(v); } },
      { l: 'Committed ' + Y[1], a: A.s.cap[1].total, b: B.s.cap[1].total, better: null, f: function (v, X) { return U.m(v) + ' <span class="faint">' + U.m(X.s.cap[1].space) + ' free</span>'; } },
      { l: 'Roster', a: A.s.n, b: B.s.n, better: null, f: function (v) { return v + ' players'; } }
    ].filter(Boolean);
    var edge = { a: 0, b: 0 };
    rows.forEach(function (r) {
      if (r.g || !r.better || r.a === null || r.b === null || r.a === r.b) return;
      r.win = (r.better === 'hi') === (r.a > r.b) ? 'a' : 'b'; edge[r.win]++;
    });
    return { A: A, B: B, rows: rows, edge: edge };
  };
  DP.tapeMeetings = function (a, b) {
    var E = DP.E, act = E.actual(), done = act ? act.done : 0, H = DP.allPlayH2H ? DP.allPlayH2H() : null;
    var real = H ? H.real.filter(function (g) { return (g.a === a && g.b === b) || (g.a === b && g.b === a); }).map(function (g) { return { n: g.n, s: g.a === a ? g.sa : g.sb }; }) : [];
    // a week that is over and not in the standings yet is among the real ones, not the next meeting
    var next = DP.meta.h2h.filter(function (m) { return m[0] > done && !real.some(function (g) { return g.n === m[0]; }) && ((m[1] === a && m[2] === b) || (m[1] === b && m[2] === a)); }).map(function (m) { return m[0]; });
    var sim = null, sc = DP.league.score;
    if (next.length && sc && sc.teams && sc.week === next[0] && !sc.final && DP.liveOdds) {
      // the week being played: odds from the score so far (as on the Live page), not the pre-week projection (seventh data audit)
      var o = DP.liveOdds(a, b);
      if (o) sim = { n: next[0], live: 1, gone: DP.oddsGone(sc, o), win: o.win, loss: o.loss, tie: o.tie, ls: E.liveScore(o) };
    }
    if (next.length && !sim) {
      var wi = next[0] - 1, s = DP.bestOdds(wi, a), pr = E.matchupProbs(DP.weekLu(a, wi), DP.weekLu(b, wi));
      sim = { n: next[0], win: s.win, loss: s.loss, tie: s.tie, cats: pr.map(function (x) { return x.w + x.t / 2; }) };
    }
    return { all: H ? H.M[a][b] : null, weeks: H ? H.weeks : 0, real: real, next: next, sim: sim };
  };

  // which two teams the page opens on: the ones asked for, else yours and this week's opponent (between weeks, the next one)
  DP.tapePair = function (q) {
    var E = DP.E, me = DP.state.team, T = E.teams;
    var a = T.indexOf(q.a) >= 0 ? q.a : (me || T[0]);
    var b = T.indexOf(q.b) >= 0 && q.b !== a ? q.b : null;
    if (!b) { var op = me && a === me && E.opponent ? E.opponent(me, Math.min(E.NW - 1, DP.weekAhead())) : null; b = op && op !== a ? op : T.filter(function (t) { return t !== a; })[0]; }
    return [a, b];
  };
  // no regular-season meeting left: what the playoffs made of the pair
  function poMeet(a, b) {
    var E = DP.E, PO = DP.meta.playoffs || {}, wks = PO.weeks || [25, 26, 27], pa = DP.poStatus && DP.poStatus(a), pb = pa && DP.poStatus(b), out = [];
    if (!pa || !pb) return 'No more scheduled meetings in the regular season. They could still meet in the <a href="#/playoffs">playoffs</a>.';
    wks.forEach(function (n, k) {
      var m = (E.poPairs(n - 1) || []).filter(function (x) { return x.indexOf(a) >= 0 && x.indexOf(b) >= 0; })[0]; if (!m) return;
      var rd = k === wks.length - 1 ? 'the final' : 'round ' + (k + 1), w = E.poWinner(m[0], m[1], n - 1), sc = E.poScore(m[0], m[1], n - 1);
      var lo = w === a ? b : a, x = sc && (w === m[0] ? sc : [sc[1], sc[0]]), at = rd + (rd === 'the final' ? '' : ' of the playoffs');
      out.push(!w ? 'They meet in ' + at + ' (Week ' + n + ').' : x[0] === x[1] ? '<b>' + esc(U.teamName(w)) + '</b> ' + (rd === 'the final' ? 'won the title' : 'went through') + ' as the higher seed in ' + at + ': ' + x[0] + '-' + x[1] + ' in categories against ' + esc(U.teamName(lo)) + '.' :
        '<b>' + esc(U.teamName(w)) + '</b> beat ' + esc(U.teamName(lo)) + ' ' + x[0] + '-' + x[1] + ' in ' + at + '.');
    });
    return out.join(' ') || (E.seasonOver() || pa.out || pb.out ? 'They didn\'t meet in the playoffs.' : 'The regular season is over. They could still meet in the <a href="#/playoffs">playoffs</a>.');
  }
  // the "Two teams" view of the Rivalries page: draws the cards into el (it was the Tale of the Tape page)
  DP.tapeView = function (el, a, b, sim) {
    if (!sim && DP.E.poSeeds()) return DP.getSim(function (r) { if (el.isConnected) DP.tapeView(el, a, b, r); });
    var E = DP.E, T = E.teams;
    var D = DP.tapeData(a, b, sim), M = DP.tapeMeetings(a, b), A = D.A, B = D.B;
    var h = '<div class="controls"><label>Team ' + ui.teamSelect('tp-a', a) + '</label><button class="btn sm" id="tp-swap" title="Swap sides" aria-label="Swap sides">⇄</button><label>vs ' + ui.teamSelect('tp-b', b) + '</label><button class="btn sm" id="tp-share">' + ui.icon('image') + 'Share as image</button></div>';
    var head = function (X, side) {
      return '<div class="tp-team ' + side + '" style="--tc:' + U.teamColor(X.t) + '"><a href="#/team/' + encodeURIComponent(X.t) + '" aria-label="' + esc(U.teamName(X.t)) + ' Team Hub">' + U.teamBadge(X.t, 'xl') + '</a><div><div class="tp-name">' + esc(U.teamName(X.t)) + '</div><div class="small muted">' + (X.rec ? X.rec.W + '-' + X.rec.L + '-' + X.rec.T + ' ' : '') + DP.tierBadge(X.t) + '</div></div></div>';
    };
    h += '<div class="card tp-head">' + head(A, 'l') + '<div class="tp-vs"><b>' + D.edge.a + '</b><span>edges</span><b>' + D.edge.b + '</b></div>' + head(B, 'r') + '</div>';
    // meetings: what the site has of them, said (somebody new took them for the whole rivalry)
    var since = DP.pastSeasons && DP.pastSeasons() ? 'Meetings of ' + DP.sy(0) + ' only. The seasons before it: <a href="#/records?view=past">Records</a>.' : 'Records here start with ' + DP.sy(0) + '.';
    h += '<div class="u-mt grid g2"><div class="card"><h2>Head to head</h2><div class="hint" id="tp-since">' + since + '</div>';
    if (M.real.length) h += '<ul class="list-plain">' + M.real.map(function (g) { var res = g.s.W > g.s.L ? 'W' : g.s.W < g.s.L ? 'L' : 'T'; return '<li><span class="wkchip ' + res + '"><span class="wk">W' + g.n + '</span><b>' + res + '</b> <span class="num">' + g.s.W + '-' + g.s.L + '-' + g.s.T + '</span></span> <span class="small muted">' + esc(U.poss(U.teamName(a))) + ' result</span></li>'; }).join('') + '</ul>';
    else h += '<p class="small muted">' + (M.sim && M.sim.live ? (M.sim.gone ? 'Week ' + M.sim.n : 'This week') + '\'s matchup is their first of ' + DP.sy(0) : 'They haven\'t met yet in ' + DP.sy(0)) + '.</p>';
    if (M.all && M.weeks) h += '<p class="small" id="tp-all">If they had met in every week so far: <b>' + esc(U.teamName(a)) + ' ' + M.all.wk[0] + '-' + M.all.wk[1] + '-' + M.all.wk[2] + '</b> in weeks, ' + M.all.W + '-' + M.all.L + '-' + M.all.T + ' in categories. <span class="muted">Their real totals compared, week by week (all-play); not games they played.</span></p>';
    if (M.sim && M.sim.gone) h += '<p class="small tp-sim">Week ' + M.sim.n + ', last score seen: <b>' + M.sim.ls[0] + '-' + M.sim.ls[1] + '-' + M.sim.ls[2] + '</b> <span class="muted">for ' + esc(U.teamName(a)) + '. The rest of that week isn\'t in here yet.' + (M.next[1] ? ' Next meeting: Week ' + M.next[1] + '.' : '') + '</span></p>';   // (an old copy: its odds were for games played since)
    else if (M.sim) h += '<div class="tp-sim"><div class="small muted">' + (M.sim.live ? 'This week, being played: Week ' : 'Next meeting: Week ') + M.sim.n + (M.next.length > 1 ? ' (then ' + M.next.slice(1).map(function (n) { return 'W' + n; }).join(', ') + ')' : '') + '</div>' +
      '<div class="tp-odds"><span style="width:' + (M.sim.win * 100).toFixed(1) + '%;background:' + U.teamColor(a) + '"></span><span style="width:' + (M.sim.tie * 100).toFixed(1) + '%" class="tie"></span><span style="width:' + (M.sim.loss * 100).toFixed(1) + '%;background:' + U.teamColor(b) + '"></span></div>' +
      '<div class="small"><b>' + U.odds(M.sim.win, 0) + '</b> ' + esc(U.teamName(a)) + ' · ' + U.odds(M.sim.tie, 0) + ' tie · <b>' + U.odds(M.sim.loss, 0) + '</b> ' + esc(U.teamName(b)) + ' <span class="muted">' + (M.sim.live ? '(score at the last update ' + M.sim.ls[0] + '-' + M.sim.ls[1] + '-' + M.sim.ls[2] + ', rest of the week simulated as on the <a href="#/live">Live Scoreboard</a>)' : '(projected lineups, 3,000 simulated weeks, as on the Weekly Matchup)') + '</span></div></div>';
    else h += '<p class="small muted">' + poMeet(a, b) + '</p>';
    var S = E.catStrength(DP.catMode()), fit = E.partnerFit(a, b, S), cl = function (x) { return x.map(function (y) { return E.CATS[y.c].l; }).join(', '); };
    h += '</div><div class="card"><h2>Trade fit</h2><div class="hint">Categories one side is strong in and the other needs (from the category ranks below).</div>' +
      '<p><b class="num">' + U.fmt(fit.score, 1) + '</b> <span class="small muted">fit score (Category Insights scale)</span></p>' +
      '<p class="small">' + esc(U.teamName(a)) + ' could get: <b>' + esc(cl(fit.get) || 'nothing obvious') + '</b><br>' + esc(U.teamName(b)) + ' could get: <b>' + esc(cl(fit.give) || 'nothing obvious') + '</b></p>' +
      '<a class="btn sm" href="' + U.hash('trade', null, { t: a + ',' + b }) + '">Open the Trade Machine with both</a></div></div>';
    // the tale
    h += '<div class="u-mt grid g2"><div class="card tp-card"><h2>Side by side</h2><div class="hint">The highlighted side is better on that line (age, roster size and next season\'s commitments have no better side). The edge count above adds them up.</div><div class="tp-rows">' + D.rows.map(function (r) {
      if (r.g) return '<div class="tp-g">' + esc(r.g) + '</div>';
      return '<div class="tp-row"><span class="tp-v l' + (r.win === 'a' ? ' win' : '') + '">' + (r.a === null ? '–' : r.f(r.a, A)) + '</span><span class="tp-l">' + esc(r.l).replace(/\d{4}-\d\d/, '<span class="nw">$&</span>') + '</span><span class="tp-v r' + (r.win === 'b' ? ' win' : '') + '">' + (r.b === null ? '–' : r.f(r.b, B)) + '</span></div>';
    }).join('') + '</div></div>';
    // categories
    var Hh = S.hist, P = S.avg, done = S.mode === 'act', nT = T.length, catEdge = [0, 0];
    h += '<div class="card tp-card" data-fold="Per week and league rank, all 15"><h2>Category by category</h2><div class="hint">' + (done ? 'Per week this season' : 'Projected per week ' + (E.openFrom() < E.REG_WEEKS ? 'for the rest of the season' : '(an average week)')) + ' and the league rank, as on Category Insights; the highlighted side ranks higher.' + (Hh.nReg && !done ? ' Tap a number for what the team has done so far.' : '') + '</div><div class="tp-rows">' + E.CATS.map(function (cat, c) {
      var ra = S.rank[a][c], rb = S.rank[b][c], va = P[a][c], vb = P[b][c];
      // one basis for the number, its rank, the bar and the highlight; what has happened is in the tip
      var far = function (t) { return Hh.nReg && !done ? ' data-tip="' + esc(esc(cat.l) + ' so far: ' + catFmt(c, Hh.avg[t][c]) + (cat.ratio ? '' : '/wk') + ' (' + U.ord(Hh.rankT[t][c]) + ')') + '"' : ''; };
      if (ra < rb) catEdge[0]++; else if (rb < ra) catEdge[1]++;
      var bar = function (r, side) { return '<span class="tp-bar ' + side + '" title="Rank: ' + U.ord(r) + '"><i style="width:' + Math.round((nT - r + 1) / nT * 100) + '%;background:' + U.teamColor(side === 'l' ? a : b) + '"></i></span>'; };
      return '<div class="tp-row cat"><span class="tp-v l' + (ra < rb ? ' win' : '') + '"' + far(a) + '>' + catFmt(c, va) + ' <span class="faint">' + U.ord(ra) + '</span></span>' + bar(ra, 'l') + '<span class="tp-l" title="' + esc(cat.name) + '">' + esc(cat.l) + '</span>' + bar(rb, 'r') + '<span class="tp-v r' + (rb < ra ? ' win' : '') + '"' + far(b) + '><span class="faint">' + U.ord(rb) + '</span> ' + catFmt(c, vb) + '</span></div>';
    }).join('') + '</div><p class="u-mts small muted">' + esc(U.teamName(a)) + ' ranks higher in <b>' + catEdge[0] + '</b>, ' + esc(U.teamName(b)) + ' in <b>' + catEdge[1] + '</b> of 15.</p></div></div>';
    // best players
    var top = function (t) { return E.rosters[t].slice().sort(function (x, y) { return y.DV - x.DV; }).slice(0, 10); };
    var col = function (t) { return '<ol class="list-plain tp-pl">' + top(t).map(function (p, i) { return '<li><span class="faint num">' + (i + 1) + '</span>' + ui.pcell(p, { pos: 1 }) + '<span class="u-right num small">' + U.fmt(p.DV, 1) + '</span></li>'; }).join('') + '</ol>'; };
    h += '<details class="u-mt card fold"><summary><h2>Best players by dynasty value</h2></summary><div class="grid g2"><div>' + U.teamChip(a, { b: 1 }) + col(a) + '</div><div>' + U.teamChip(b, { b: 1 }) + col(b) + '</div></div></details>';
    el.innerHTML = h;
    var go = function (x, y) { DP.go('rivals', null, { a: x, b: y }); };
    U.qs('#tp-a', el).addEventListener('change', function (e) { go(e.target.value, b === e.target.value ? a : b); });
    U.qs('#tp-b', el).addEventListener('change', function (e) { go(a === e.target.value ? b : a, e.target.value); });
    U.qs('#tp-swap', el).addEventListener('click', function () { go(b, a); });
    U.qs('#tp-share', el).addEventListener('click', function () {
      var rows = [{ kind: 'head', text: 'Edges ' + D.edge.a + ' – ' + D.edge.b + ' · categories ' + catEdge[0] + ' – ' + catEdge[1] }];
      D.rows.forEach(function (r) {
        if (r.g || r.a === null || r.b === null) return;
        var plain = function (v, X) { var d = document.createElement('div'); d.innerHTML = r.f(v, X); return d.textContent; };
        rows.push({ kind: 'text', text: r.l + ':  ' + plain(r.a, A) + (r.win === 'a' ? ' ◀' : '') + '   vs   ' + plain(r.b, B) + (r.win === 'b' ? ' ◀' : '') });
      });
      if (M.sim) rows.push({ kind: 'text', text: M.sim.gone ? 'Week ' + M.sim.n + ', last score seen: ' + M.sim.ls.join('-') : (M.sim.live ? 'This week (Week ' + M.sim.n + ', being played): ' : 'Next meeting (Week ' + M.sim.n + '): ') + U.odds(M.sim.win, 0) + ' / ' + U.odds(M.sim.tie, 0) + ' tie / ' + U.odds(M.sim.loss, 0) + (M.sim.live ? ' (score ' + M.sim.ls.join('-') + ' so far)' : ' (model)'), muted: true });
      DP.shareCard({ title: 'Head to head', sub: U.teamName(a) + ' vs ' + U.teamName(b), accent: U.teamColor(a), rows: rows, foot: ((DP.meta.alerts || {}).siteUrl || '') + U.hash('rivals', null, { a: a, b: b }) }, 'dynasty-puck-tape-' + a + '-' + b + '.png');
    });
  };
})();
