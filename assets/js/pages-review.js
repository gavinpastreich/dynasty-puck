/* Dynasty Puck HQ - the season in review (League History, "This season": records?view=review): the league's
   year as a story in cards, each of which can go to the group chat as a picture.
   A card is one list of rows. rows() draws it on the page and DP.drawCard (share.js) draws the same list as the picture, so
   the two can't say different things. A row's words are a string, or parts: 'text', { p: player }, { t: team code } and
   { w: week number, s: 'Week 2' }, which are links on the page and plain words in the picture.
   Everything comes from what other pages already use: the weekly results (E.history), the locked starters' lines
   (data/weeks/wNN.js), the odds before each lock (DP.modelCalls), the Fantrax log (DP.transactions, DP.league.trades) and
   the nightly dynasty values (data/values.js). The parts of a finished season (final table, playoffs, champion) come from
   E.poSeeds, E.poWeeks and E.champion, which are empty until those weeks are on file. docs/BUILD_NOTES.md "Season in review" */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, tn = U.teamName;
  var MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function wlt(r) { return r.W + '-' + r.L + '-' + r.T; }
  function n1(n, one, many) { return U.fmt(n) + ' ' + (n === 1 ? one : many || one + 's'); }
  function day(d) { return U.date(new Date(d + 'T12:00:00Z')); }
  function names(ts) { return ts.map(tn).join(', ').replace(/, ([^,]*)$/, ' and $1'); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function catWord(c) { var k = DP.E.CATS[c]; return k.k === 'GA2' ? '2G+A' : k.k === 'Cor' ? 'Corsi' : k.name.replace(/ \(.*\)/, '').replace(/^./, function (x) { return x.toLowerCase(); }); }
  function catVal(c, v, o) {   // o: the other side's number, so that two that round the same get one more decimal
    var k = DP.E.CATS[c].k, d = k === 'SV' ? 3 : k === 'GAA' ? 2 : 0, f = function (x, n) { return k === 'SV' ? x.toFixed(n).replace(/^0/, '') : U.fmt(x, n); };
    return f(v, o !== undefined && v !== o && f(v, d) === f(o, d) ? d + 1 : d);
  }
  function catAvg(y, t, c) { var k = y.E.CATS[c].k, v = y.H.avg[t][c]; return k === 'SV' || k === 'GAA' ? catVal(c, v) : U.fmt(v, 1); }
  function line(p, l) {   // [GP, G, A, PIM, SOG, STP, Hit, Blk, Tk, Cor]; goalies [GP, W, GA, SA, SHO, TOI, SVx?]
    return p.G ? n1(l[1], 'win') + ' in ' + n1(l[0], 'game') + (l[3] ? ', ' + U.rate(U.gSv(l)) + ' save percentage' : '') + (l[4] ? ', ' + n1(l[4], 'shutout') : '') : n1(l[1], 'goal') + ' and ' + n1(l[2], 'assist') + ' in ' + n1(l[0], 'game');
  }
  var plain = function (x) { return typeof x === 'string' ? x : (x || []).map(function (y) { return typeof y === 'string' ? y : y.p ? y.n || y.p.n : y.t ? y.n || tn(y.t) : y.s; }).join(''); };
  var linked = function (x) {
    return typeof x === 'string' ? esc(x) : (x || []).map(function (y) {
      return typeof y === 'string' ? esc(y) : y.n ? old(y) : y.p ? ui.plink(y.p) : y.t ? '<a href="' + U.hash('team', y.t) + '">' + esc(tn(y.t)) + '</a>' : '<a href="' + U.hash('weekly', null, { w: y.w }) + '">' + esc(y.s) + '</a>';
    }).join('');
  };
  // a name in a season that is over (data/seasons): a link while the league still knows the player or the team, under the name of then
  function old(y) { var E = DP.E, p = y.p && E.byId[y.p]; return p ? '<a href="' + U.hash('player', y.p) + '">' + esc(y.n) + '</a>' : y.t && E.rosters[y.t] ? '<a href="' + U.hash('team', y.t) + '">' + esc(y.n) + '</a>' : esc(y.n); }
  function wk(n, low) { return { w: n, s: (low ? 'week ' : 'Week ') + n }; }

  // ------------------------------------------------------------ what the cards read
  // the weeks, the table after each of them, how far the season is; no files needed
  function base() {
    var E = DP.E, H = E.history(), W = H.weeks.filter(function (w) { return w.games && w.games.length; }), act = E.actual(), n = W.length;
    var T = W.map(function (w) { return DP._weekly.standingsAfter(H, w.n); }), y = { E: E, H: H, W: W, T: T, n: n, y0: DP.yr(0) + '-07-01', seeds: E.poSeeds(), champ: E.champion() };
    // the table to show: Fantrax's own when it stands at the same week as the results here
    y.table = act && !act.odd && act.done === n ? act.list : n ? T[n - 1].list : [];
    y.place = {}; y.table.forEach(function (r, i) { y.place[r.t] = i + 1; });
    y.span = DP.sy(0) + ' · ' + (y.champ ? 'the whole season' : y.seeds ? 'all ' + E.REG_WEEKS + ' weeks played' : n + ' of ' + E.REG_WEEKS + ' weeks played');
    y.soFar = y.seeds ? '' : ' so far';
    return y;
  }
  // with the weekly lines and the value history loaded
  function more(y, details) {
    y.details = details; y.V = DP.values || null; y.X = DP.transactions(details);
    y.trades = ((DP.league || {}).trades || []).filter(function (t) { return String(t.date || '') >= y.y0; });
    return y;
  }
  // everything a set of teams' locked starters did, player by player, with the teams they did it for
  function starters(y, only) {
    var by = {};
    y.details.forEach(function (d) {
      if (!y.W.some(function (w) { return w.n === d.n; })) return;
      Object.keys(d.teams || {}).forEach(function (t) {
        if (only && t !== only) return;
        (d.teams[t].active || []).forEach(function (id) {
          var p = y.E.byId[id], l = (d.teams[t].pl || {})[id]; if (!p) return;
          var o = by[id] || (by[id] = { p: p, wk: 0, l: null, ts: [] });
          o.wk++; if (o.ts.indexOf(t) < 0) o.ts.push(t);
          if (l) o.l = o.l ? o.l.map(function (v, i) { return v + (l[i] || 0); }) : l.slice();
        });
      });
    });
    return by;
  }
  // the most category impact from locked starters (the MVP race of League History), for one team or the league
  function mvp(y, only) {
    var d = only ? y.details.map(function (x) { var o = { n: x.n, teams: {} }; if ((x.teams || {})[only]) o.teams[only] = x.teams[only]; return o; }) : y.details;
    return DP.mvpRace(y.W, d);
  }
  // the value history's first night, and a player's value then and now
  function then(y, id) { var o = y.V && y.V.p[id], a = o ? o.v[0] : null, b = o ? DP.valueNow(id) : null; return typeof a === 'number' && typeof b === 'number' ? { a: a, b: b, d: b - a } : null; }

  // ------------------------------------------------------------ the cards: { id, title, sub, rows, note, links } or null
  var CARD = {};
  CARD.year = function (y) {
    var E = y.E, first = {}, order = [];
    y.T.forEach(function (t) { var a = t.list[0].t; if (!first[a]) { first[a] = 0; order.push(a); } first[a]++; });
    var top = y.table[0], M = DP.league.moves || [], tr = (DP.league.trades || []).filter(function (t) { return String(t.date || '') >= y.y0; }), ch = y.champ, st = ch && DP.poStatus(ch), fin = ch && E.poPairs(E.NW - 1)[0], sc = fin && E.poScore(fin[0], fin[1], E.NW - 1), lose = fin && (fin[0] === ch ? fin[1] : fin[0]);
    var rows = [ch ? { kind: 'lead', t: ch, top: 'Champions', text: [{ t: ch }], sub: cap(st.text) + '. The final: ' + (fin[0] === ch ? sc[0] + '-' + sc[1] : sc[1] + '-' + sc[0]) + ' over ' + tn(lose) + (sc[0] === sc[1] ? ', level, so the higher seed took it.' : '.') }
      : { kind: 'lead', t: top.t, top: y.seeds ? 'First in the regular season' : 'On top', text: [{ t: top.t }], sub: wlt(top) + ', ahead of ' + tn(y.table[1].t) + ' (' + wlt(y.table[1]) + ') and ' + tn(y.table[2].t) + ' (' + wlt(y.table[2]) + ').' }];
    if (ch) rows.push({ kind: 'text', flat: 1, text: 'First in the regular season: ' + tn(top.t) + ', ' + wlt(top) + '.' });
    rows.push({ kind: 'nums', list: [[E.sum(y.W.map(function (w) { return w.games.length; })), 'Matchups played'], [order.length, order.length === 1 ? 'Team has led the table' : 'Teams have led the table'], [M.filter(function (m) { return m.type === 'add'; }).length, 'Pickups'], [tr.length, 'Trades since July']] });
    rows.push({ kind: 'text', flat: 1, text: 'Weeks in first place: ' + order.map(function (t) { return tn(t) + ' ' + first[t]; }).join(', ') + '.' });
    return { id: 'year', title: ch ? 'The season in review' : y.seeds ? 'The regular season in review' : 'The season so far', sub: y.span, rows: rows, links: [['standings', 'Standings, week by week']] };
  };
  CARD.table = function (y) {
    if (!y.seeds) return null;
    return { id: 'table', title: 'The final table', sub: DP.sy(0) + ' · category wins, losses and ties', rows: y.table.map(function (r, i) {
      var s = DP.poStatus(r.t), w = !s ? '' : s.champ ? 'champions' : !s.made ? '' : s.out ? s.short.toLowerCase() : 'in the playoffs';
      return { kind: 'team', t: r.t, text: [(i + 1) + '. ', { t: r.t }, w ? ' · ' + w : ''], right: wlt(r) };
    }), links: [['standings', 'Standings']] };
  };
  CARD.playoffs = function (y) {
    var E = y.E, past = E.poWeeks(), wks = Object.keys(past).map(Number).sort(function (a, b) { return a - b; }), rows = [];
    if (!y.seeds || !wks.length) return null;
    wks.forEach(function (wi) {
      var pr = E.poPairs(wi) || [], fin = pr.length === 1;
      if (!pr.length) return;
      rows.push({ kind: 'head', text: (fin ? 'The final' : 'Round ' + E.weeks[wi].po) + ' · week ' + (wi + 1) });
      pr.forEach(function (m) {
        var sc = E.poScore(m[0], m[1], wi), win = E.poWinner(m[0], m[1], wi), a = y.seeds.indexOf(m[0]) + 1, b = y.seeds.indexOf(m[1]) + 1;
        rows.push({ kind: 'game', a: m[0], b: m[1], sa: sc[0], sb: sc[1], win: win, note: sc[0] === sc[1] ? 'level: seed ' + a + ' goes through' : 'seeds ' + a + ' and ' + b });
      });
    });
    return { id: 'playoffs', title: y.champ ? 'The road to the title' : 'The playoffs so far', sub: DP.sy(0) + ' · categories won in each matchup', rows: rows, links: [['playoffs', 'The bracket']] };
  };
  CARD.months = function (y) {
    var E = y.E, G = [], M = DP.league.moves || [], TR = DP.league.trades || [], mid = function (from) { var d = new Date(from + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 3); return d.toISOString().slice(0, 7); };
    y.W.forEach(function (w, i) { var k = mid(w.from), g = G[G.length - 1]; if (!g || g.k !== k) G.push(g = { k: k, i0: i }); g.i1 = i; });
    var rows = G.map(function (g, gi) {
      var ws = y.W.slice(g.i0, g.i1 + 1), rec = {}, end = y.T[g.i1], was = y.T[g.i0 ? g.i0 - 1 : 0], open = gi === G.length - 1 && !y.seeds && E.weeks.some(function (w) { return !w.po && w.n > ws[ws.length - 1].n && mid(w.start) === g.k; });
      E.teams.forEach(function (t) { rec[t] = { t: t, W: 0, L: 0, T: 0 }; });
      ws.forEach(function (w) { w.games.forEach(function (x) { ['W', 'L', 'T'].forEach(function (k) { rec[x.a][k] += x.sa[k]; rec[x.b][k] += x.sb[k]; }); }); });
      var best = E.teams.map(function (t) { return rec[t]; }).sort(function (a, b) { return (b.W + b.T / 2) - (a.W + a.T / 2) || b.W - a.W; })[0];
      var up = E.teams.map(function (t) { return { t: t, a: was.by[t].rank, b: end.by[t].rank }; }).sort(function (a, b) { return (b.a - b.b) - (a.a - a.b) || a.b - b.b; })[0];
      var inG = function (m) { return ws.some(function (w) { return DP.moveInWeek(m, w); }); }, nA = M.filter(function (m) { return m.type === 'add' && inG(m); }).length, nT = TR.filter(inG).length;
      return { kind: 'item', t: end.list[0].t, top: MONTH[+g.k.slice(5) - 1] + (open ? ' so far' : ''), text: [{ t: end.list[0].t }, gi === G.length - 1 && !y.seeds ? ' on top now' : ' on top at the end'],
        sub: 'Best record: ' + tn(best.t) + ', ' + wlt(best) + '.' + (up.a - up.b >= 2 ? ' Biggest climb: ' + tn(up.t) + ', ' + U.ord(up.a) + ' to ' + U.ord(up.b) + '.' : '') + (nA || nT ? ' ' + [nA ? n1(nA, 'pickup') : '', nT ? n1(nT, 'trade') : ''].filter(Boolean).join(' and ') + '.' : '') };
    });
    return { id: 'months', title: 'Month by month', sub: y.span, rows: rows, note: 'A week belongs to the month most of its days are in. Climbs in the first month count from the table after week 1.', links: [['weekly', 'The Weekly: every week\'s recap']] };
  };
  // the matchups people remember
  CARD.moments = function (y) {
    var E = y.E, games = [], rows = [], score = function (s) { return s.W + '-' + s.L + (s.T ? '-' + s.T : ''); };
    y.W.forEach(function (w) { w.games.forEach(function (g) { var a = g.sa.W >= g.sb.W; games.push({ w: w, g: g, win: a ? g.a : g.b, lose: a ? g.b : g.a, s: E.seat(g, a ? g.a : g.b), m: Math.abs(g.sa.W - g.sb.W) }); }); });
    // the closest: won by the fewest categories, and of those the one whose narrowest category was the narrowest. A matchup
    // Fantrax scored differently from the categories rebuilt here is left out: which category decided it isn't certain
    var dec = games.filter(function (x) { return x.m > 0 && !x.g.off; }), lo = dec.length ? Math.min.apply(null, dec.map(function (x) { return x.m; })) : 0, hair = null;
    dec.filter(function (x) { return x.m === lo; }).forEach(function (x) { DP.closeCalls(x.w).forEach(function (c) { if (c.win === x.win && c.lose === x.lose && (!hair || c.z < hair.c.z)) hair = { x: x, c: c }; }); });
    if (hair) rows.push({ kind: 'item', t: hair.x.win, top: 'The closest', text: [{ t: hair.x.win }, ' ' + score(hair.x.s) + ' over ', { t: hair.x.lose }], sub: [wk(hair.x.w.n), '. The narrowest category the winners took: ' + catWord(hair.c.c) + ', ' + catVal(hair.c.c, hair.c.vw, hair.c.vl) + ' to ' + catVal(hair.c.c, hair.c.vl, hair.c.vw) + '.'] });
    // only odds that were on the site then (m.re: a week whose call was worked out afterwards)
    var up = (DP.modelCalls ? DP.modelCalls() || [] : []).filter(function (m) { return m.res === 0 && !m.re; }).sort(function (a, b) { return a.pd - b.pd; })[0];
    if (up) rows.push({ kind: 'item', t: up.dog, top: 'Against the odds', text: [{ t: up.dog }, ' ' + score(up.sd) + ' over ', { t: up.fav }], sub: [wk(up.n), '. The site\'s last odds before the lineups locked gave the winners a chance of ' + U.odds(up.pd) + '.'] });
    var big = games.slice().sort(function (a, b) { return b.m - a.m || b.s.W - a.s.W; })[0];
    if (big && big.m > 1) rows.push({ kind: 'item', t: big.win, top: 'The biggest win', text: [{ t: big.win }, ' ' + score(big.s) + ' over ', { t: big.lose }], sub: [wk(big.w.n), ', the widest margin of the season' + y.soFar + '.'] });
    var ap = E.teams.map(function (t) { return Object.assign({ t: t }, bestWeek(y, t)); }).sort(function (a, b) { return b.v - a.v || a.w.n - b.w.n; })[0];
    rows.push({ kind: 'item', t: ap.t, top: 'The best week', text: [{ t: ap.t }, ', ', wk(ap.w.n, 1)], sub: 'Category by category, its numbers would have beaten ' + U.pct(ap.v) + ' of the league.' });
    var runs = E.teams.map(function (t) { return run(y, t); }), mx = Math.max.apply(null, runs.map(function (r) { return r.n; })), rs = runs.filter(function (r) { return r.n === mx; });
    if (mx >= 3) rows.push({ kind: 'item', t: rs[0].t, top: 'The longest winning run', text: (rs.length > 3 ? rs.length + ' teams' : names(rs.map(function (r) { return r.t; }))) + ', ' + mx + ' in a row', sub: rs.length === 1 ? 'Weeks ' + rs[0].a + ' to ' + rs[0].b + (rs[0].b === y.W[y.n - 1].n && !y.seeds ? ', and still going.' : '.') : rs.length > 3 ? names(rs.map(function (r) { return r.t; })) + '.' : rs.map(function (r) { return tn(r.t) + ' weeks ' + r.a + ' to ' + r.b; }).join('; ') + '.' });
    return rows.length ? { id: 'moments', title: 'Weeks to remember', sub: y.span, rows: rows, note: 'The closest: won by the fewest categories, and of those the one where the winners\' narrowest category was the narrowest. A matchup where Fantrax\'s score and this site\'s count of the categories differ is left out of that one. Best week: the share of the other teams its 15 totals would have beaten.', links: [['records?view=teams', 'All the records'], ['scorecard', 'How the odds have done']] } : null;
  };
  // a team's longest run of won matchups, of equal ones the latest (it may still be going): { n, a (first week), b (last week) }
  function run(y, t) {
    var best = { t: t, n: 0 }, n = 0, a = 0;
    y.W.forEach(function (w) { var g = game(w, t); if (g && g.me.W > g.me.L) { if (!n++) a = w.n; if (n >= best.n) best = { t: t, n: n, a: a, b: w.n }; } else n = 0; });
    return best;
  }
  function game(w, t) { var g = w.games.filter(function (x) { return x.a === t || x.b === t; })[0]; return g ? { me: DP.E.seat(g, t), opp: g.a === t ? g.b : g.a } : null; }
  // when the team let the best pickup go ("Best pickup: Gabriel Landeskog" to a manager who had dropped him in the same month)
  function left(a) { var g = DP.pickupGone(a); return g ? ' ' + g.charAt(0).toUpperCase() + g.slice(1) + '.' : ''; }
  // value gained since the pickup plus 0.6 for each week in the lineup: the order of the Moves view of the League Feed
  function pickup(y, t) {
    return DP.goodPickups(y.X.adds.filter(function (a) { return !t || a.m.to === t; }))[0] || null;
  }
  // what each side of a trade received, by dynasty value on the night of the trade (or the first night on file) and now:
  // players, and the players taken with picks that have been used. Picks still to come and cap space have no value history
  function tradeMove(y, tr) {
    var V = y.V, d0 = V && !V.half && tr.date < V.dates[0] ? V.dates[0] : tr.date, S = {};
    if (!V) return null;
    tr.teams.forEach(function (t) { S[t] = { t: t, d: 0, k: 0, ps: [] }; });
    tr.moves.forEach(function (m) {
      var p = m.kind === 'player' ? m.id && y.E.byId[m.id] : m.kind === 'pick' && m.year <= y.E.Y0 ? U.draftee(m.year, m.round, m.orig) : null, a = p ? DP.valueAt(p.id, d0) : null, b = p ? DP.valueNow(p.id) : null;
      if (!S[m.to] || typeof a !== 'number' || typeof b !== 'number') return;
      S[m.to].d += b - a; S[m.to].k++; S[m.to].ps.push({ p: p, d: b - a });
    });
    var L = tr.teams.map(function (t) { return S[t]; }).sort(function (a, b) { return b.d - a.d; });
    return L.some(function (s) { return s.k; }) ? { tr: tr, from: d0, sides: L, gap: L[0].d - L[L.length - 1].d } : null;
  }
  CARD.moves = function (y) {
    var rows = [], a = pickup(y), side = function (s) { var ps = s.ps.slice().sort(function (p, q) { return Math.abs(q.d) - Math.abs(p.d); }), o = []; ps.slice(0, 3).forEach(function (x, i) { if (i) o.push(', '); o.push({ p: x.p }); }); if (ps.length > 3) o.push(' and ' + (ps.length - 3) + ' more'); return o; };
    if (a) rows.push({ kind: 'item', t: a.m.to, top: 'The best pickup', text: [{ p: a.p }, ', ', { t: a.m.to }], sub: 'Added ' + U.moveDate(a.m) + '.' + (a.st.wk ? ' In the lineup for ' + n1(a.st.wk, 'week') + (a.st.line ? ': ' + line(a.p, a.st.line) : '') + '.' : '') + (a.d !== null ? ' Dynasty value ' + U.fmt(a.v0, 1) + ' then, ' + U.fmt(a.v1, 1) + ' now.' : '') + left(a) });
    var T = y.trades.map(function (t) { return tradeMove(y, t); }).filter(Boolean).sort(function (p, q) { return q.gap - p.gap; })[0];
    if (T && T.gap >= 0.5) {
      var on = T.sides.filter(function (s) { return s.k; });
      rows.push({ kind: 'item', t: T.sides[0].t, top: 'The trade that has moved most', text: names(T.tr.teams) + ', ' + U.moveDate(T.tr), sub: [].concat.apply(['What each side got, in dynasty value since ' + (T.from === T.tr.date ? 'the trade' : day(T.from)) + ': '], on.map(function (s, i) { return [i ? '; ' : '', tn(s.t) + ' ' + U.sgn(s.d, 1) + ' ('].concat(side(s), [')']); })).concat(['.']) });
    }
    var act = y.X.act.slice().sort(function (p, q) { return q.add - p.add; }), mx = act[0] ? act[0].add : 0, w = act.filter(function (x) { return x.add === mx; });
    if (mx) rows.push({ kind: 'item', t: w[0].t, top: 'The most pickups', text: names(w.map(function (x) { return x.t; })) + ', ' + mx, sub: 'The league has made ' + n1(y.X.adds.length, 'pickup') + ' and ' + n1(y.trades.length, 'trade') + ' since July.' });
    return rows.length ? { id: 'moves', title: 'Moves of the year', sub: y.span, rows: rows, note: 'Best pickup: the dynasty value gained since the add plus 0.6 for each week in the lineup, as in the League Feed. Trades: the players each side received (and the players taken with picks used since), valued on the first night on file after the deal and tonight; picks still to come and cap space are left out. Dynasty values are model estimates.', links: [['feed?view=moves', 'Every move'], ['history', 'Past trades']] } : null;
  };
  CARD.players = function (y) {
    var MV = mvp(y), S = starters(y), rows = [], who = function (o, top) {
      var s = S[o.p.id]; rows.push({ kind: 'item', t: o.teams[o.teams.length - 1], top: top, text: [{ p: o.p }], sub: names(o.teams) + ', ' + n1(o.wk, 'week') + ' in the lineup: ' + line(o.p, s.l) + '.' });
    };
    if (MV.sk[0]) who(MV.sk[0], 'The skater of the year' + y.soFar);
    if (MV.gk[0]) who(MV.gk[0], 'The goalie of the year' + y.soFar);
    var rk = MV.sk.concat(MV.gk).filter(function (o) { return o.p.ct === 'MNR' || o.p.ct === 'ELC1'; }).sort(function (a, b) { return b.v - a.v; })[0];
    if (rk && rk !== MV.sk[0] && rk !== MV.gk[0]) who(rk, 'The best on a rookie deal');
    var gp = Object.keys(S).map(function (k) { return S[k]; }).filter(function (o) { return o.l && !o.p.G; }), mx = Math.max.apply(null, gp.map(function (o) { return o.l[0]; }).concat(0)), iron = gp.filter(function (o) { return o.l[0] === mx; }).sort(function (a, b) { return b.l[1] + b.l[2] - a.l[1] - a.l[2]; });
    if (iron.length) { var tx = []; iron.slice(0, 3).forEach(function (o, i) { if (i) tx.push(', '); tx.push({ p: o.p }); }); if (iron.length > 3) tx.push(' and ' + (iron.length - 3) + ' more'); rows.push({ kind: 'item', t: iron[0].ts[iron[0].ts.length - 1], top: iron.length > 1 ? 'The iron men' : 'The iron man', text: tx, sub: n1(mx, 'game') + (iron.length > 1 ? ' each' : '') + ' in a locked lineup, the most of any skater.' }); }
    var up = y.E.P.filter(function (p) { return p.gm; }).map(function (p) { return { p: p, x: then(y, p.id) }; }).filter(function (o) { return o.x && o.x.d > 0; }).sort(function (a, b) { return b.x.d - a.x.d; })[0];
    if (up) rows.push({ kind: 'item', t: up.p.gm, top: 'The riser of the year' + y.soFar, text: [{ p: up.p }], sub: tn(up.p.gm) + '. Dynasty value ' + U.fmt(up.x.a, 1) + ' on ' + day(y.V.dates[0]) + ', ' + U.fmt(up.x.b, 1) + ' now.' });
    return rows.length ? { id: 'players', title: 'Players of the year', sub: y.span, rows: rows, note: 'Skater, goalie and rookie deal: the most category impact from locked starters, as in the MVP race. Rookie deal = on an MNR or ELC contract now. Dynasty values are model estimates.', links: [['records?view=players', 'The MVP race and the best single weeks'], ['movers?w=s', 'What moved this season']] } : null;
  };
  CARD.luck = function (y) {
    var L = y.E.teams.map(function (t) { return { t: t, v: y.H.luck[t] }; }).sort(function (a, b) { return b.v - a.v; }), a = L[0], b = L[L.length - 1];
    if (!(a.v > 0 && b.v < 0)) return null;
    return { id: 'luck', title: 'The luck of the schedule', sub: y.span, rows: [
      { kind: 'text', flat: 1, text: 'If every team had played every other team every week, ' + tn(a.t) + ' would have ' + U.fmt(a.v, 1) + ' fewer category wins, and ' + tn(b.t) + ' ' + U.fmt(-b.v, 1) + ' more.' },
      { kind: 'bars', list: L.map(function (x) { return { t: x.t, v: x.v, s: U.sgn(x.v, 1) }; }), title: 'Category wins above or below what each team\'s numbers would have earned' }], note: 'A team\'s category wins (a tie counts half) minus what the same weekly numbers would have won on average against the other ' + (L.length - 1) + '.', links: [['power?at=pw-luck', 'Schedule luck, week by week']] };
  };
  CARD.totals = function (y) {
    var s = {}; y.W.forEach(function (w) { y.E.teams.forEach(function (t) { var o = w.tot[t]; Object.keys(o).forEach(function (k) { s[k] = (s[k] || 0) + o[k]; }); }); });
    var saves = Math.round((s.SA || 0) - (s.GA || 0) + (s.SVx || 0)), f = function (v) { return U.fmt(Math.round(v || 0)); }, days = function (min) { return U.fmt(min / 1440, 1); };
    return { id: 'totals', title: 'The league in numbers', sub: y.span, rows: [
      { kind: 'nums', per: 3, list: [[f(s.G), 'Goals'], [f(s.A), 'Assists'], [f(s.SOG), 'Shots'], [f(s.Hit), 'Hits'], [f(s.Blk), 'Blocked shots'], [f(s.Tk), 'Takeaways'], [f(saves), 'Saves'], [f(s.SHO), 'Shutouts'], [f(s.PIM), 'Penalty minutes']] },
      { kind: 'text', flat: 1, text: 'All of it by players in a locked lineup, in ' + f((s.SGP || 0) + (s.GGP || 0)) + ' games. The penalties come to ' + days(s.PIM || 0) + ' days in the box, and the goalies have spent ' + days(s.GTOI || 0) + ' days in net.' }], links: [['cats', 'Every category, team by team']] };
  };

  // ------------------------------------------------------------ one team's year
  // the one fact that stands out most, from its own results: [words, where it comes from]
  function headline(y, t) {
    var E = y.E, st = DP.poStatus(t), rows = y.T.map(function (x) { return x.by[t].rank; }), now = y.place[t], low = 0, r = run(y, t);
    rows.forEach(function (p, i) { if (p >= rows[low]) low = i; });
    if (st && st.champ) return ['Champions', cap(st.text) + '.'];
    if (st && st.rd === 'the final') return ['Played for the title', cap(st.text) + '.'];
    if (now === 1) return [y.seeds ? 'First in the regular season' : 'On top of the league', wlt(y.table[0]) + ' after ' + n1(y.n, 'week') + '.'];
    if (r.n >= 5) return ['Won ' + r.n + ' in a row', 'Weeks ' + r.a + ' to ' + r.b + '.'];
    if (rows[low] - now >= 5) return ['From ' + U.ord(rows[low]) + ' to ' + U.ord(now), 'It was ' + U.ord(rows[low]) + ' after week ' + y.W[low].n + '.'];
    var c1 = E.CATS.map(function (c, i) { return i; }).filter(function (i) { return y.H.rankT[t][i] === 1; });
    if (c1.length) return ['First in the league in ' + (c1.length > 2 ? c1.length + ' categories' : c1.map(catWord).join(' and ')), 'On its average week' + (c1.length > 2 ? ': ' + c1.map(catWord).join(', ').replace(/, ([^,]*)$/, ' and $1') : ', ' + c1.map(function (i) { return catAvg(y, t, i) + (c1.length > 1 ? ' ' + catWord(i) : ''); }).join(' and ')) + '.'];
    if (r.n >= 3) return ['Won ' + r.n + ' in a row', 'Weeks ' + r.a + ' to ' + r.b + '.'];
    if (rows[low] - now >= 3) return ['From ' + U.ord(rows[low]) + ' to ' + U.ord(now), 'It was ' + U.ord(rows[low]) + ' after week ' + y.W[low].n + '.'];
    if (now <= 3) return [U.ord(now) + ' in the league', wlt(y.table[now - 1]) + ' after ' + n1(y.n, 'week') + '.'];
    if (y.H.luck[t] <= -4) return ['Better than its record', 'Against the whole league every week, its numbers would have won ' + U.fmt(-y.H.luck[t], 1) + ' more categories.'];
    var b = bestWeek(y, t);
    return [U.pct(b.v) + ' of the league beaten in week ' + b.w.n, 'Its best week, category by category.'];
  }
  // the week a team's numbers would have beaten most of the league: { w, v (that share) }
  function bestWeek(y, t) { var b = null; y.W.forEach(function (w) { var v = y.E.sum(w.ap[t]) / y.E.NC; if (!b || v > b.v + 1e-9) b = { w: w, v: v }; }); return b; }
  function team(y, t) {
    var E = y.E, hl = headline(y, t), rec = y.table[y.place[t] - 1], st = DP.poStatus(t), path = [], mu = { W: 0, L: 0, T: 0 }, best = bestWeek(y, t), big = null;
    y.W.forEach(function (w, i) {
      var g = game(w, t), res = g.me.W > g.me.L ? 'W' : g.me.W < g.me.L ? 'L' : 'T'; mu[res]++;
      path.push({ n: w.n, p: y.T[i].by[t].rank, r: res }); if (w === best.w) { best.g = g; best.r = res; } if (!big || g.me.W - g.me.L > big.g.me.W - big.g.me.L) big = { w: w, g: g };
    });
    var M = DP.league.moves || [], adds = M.filter(function (m) { return m.type === 'add' && m.to === t; }).length, tr = y.trades.filter(function (x) { return x.teams.indexOf(t) >= 0; }).length;
    var rows = [{ kind: 'lead', t: t, top: DP.sy(0), text: hl[0], sub: hl[1] },
      { kind: 'nums', per: 3, list: [[wlt(rec), 'Category record'], [U.ord(y.place[t]), 'In the league'], [wlt(mu), 'Matchups'], [U.pct(E.sum(y.H.ap[t]) / E.NC), 'Of the league beaten in an average week'], [adds, adds === 1 ? 'Pickup' : 'Pickups'], [tr, (tr === 1 ? 'Trade' : 'Trades') + ' since July']] }];
    if (path.length > 1) rows.push({ kind: 'path', t: t, list: path, of: E.teams.length, line: (DP.meta.playoffs || {}).teams || 8, title: 'Place in the league after each week' });
    if (st && hl[1] !== cap(st.text) + '.') rows.push({ kind: 'item', top: 'The playoffs', text: cap(st.short), sub: cap(st.text) + '.' });
    rows.push({ kind: 'item', top: 'Best week', text: [wk(best.w.n), ': its numbers beat ' + U.pct(best.v) + ' of the league'], sub: [(best.r === 'W' ? 'Won ' : best.r === 'L' ? 'Lost ' : 'Level ') + wlt(best.g.me) + ' against ', { t: best.g.opp }, '.'] });
    if (big.w !== best.w && big.g.me.W - big.g.me.L > 1) rows.push({ kind: 'item', top: 'Biggest win', text: [wlt(big.g.me) + ' over ', { t: big.g.opp }], sub: [wk(big.w.n), ', its widest margin of the season' + y.soFar + '.'] });
    var cs = E.CATS.map(function (c, i) { return i; }).sort(function (a, b) { return y.H.rankT[t][a] - y.H.rankT[t][b]; }).slice(0, 3);
    rows.push({ kind: 'item', top: 'Best categories', text: cap(cs.map(function (c) { return catWord(c) + ' (' + U.ord(y.H.rankT[t][c]) + ')'; }).join(', ')), sub: 'Rank in the league on weekly averages.' });
    var MV = mvp(y, t), S = starters(y, t), who = function (o, top) { if (o) rows.push({ kind: 'item', top: top, text: [{ p: o.p }], sub: cap(line(o.p, S[o.p.id].l)) + ' over ' + n1(o.wk, 'week') + ' in this lineup.' }); };
    who(MV.sk[0], 'Skater of the year' + y.soFar); who(MV.gk[0], 'Goalie of the year' + y.soFar);
    var up = (E.rosters[t] || []).map(function (p) { return { p: p, x: then(y, p.id) }; }).filter(function (o) { return o.x && o.x.d >= 0.5; }).sort(function (a, b) { return b.x.d - a.x.d; })[0];
    if (up) rows.push({ kind: 'item', top: 'Biggest riser on the roster', text: [{ p: up.p }], sub: 'Dynasty value ' + U.fmt(up.x.a, 1) + ' on ' + day(y.V.dates[0]) + ', ' + U.fmt(up.x.b, 1) + ' now.' });
    var a = pickup(y, t); if (a) rows.push({ kind: 'item', top: 'Best pickup', text: [{ p: a.p }], sub: 'Added ' + U.moveDate(a.m) + (a.st.wk ? ', in the lineup for ' + n1(a.st.wk, 'week') : '') + (a.d !== null ? '. Dynasty value ' + U.fmt(a.v0, 1) + ' then, ' + U.fmt(a.v1, 1) + ' now.' : '.') + left(a) });
    return { id: 'team', t: t, title: tn(t), sub: y.span, rows: rows, accent: U.teamColor(t), note: 'Of the league beaten: the share of the other teams each week\'s 15 category totals would have beaten. Skater and goalie: the most category impact in this team\'s locked lineups, as in the MVP race. Best pickup: the dynasty value gained since the add plus 0.6 for each week in the lineup. Dynasty values are model estimates; the first night on file is ' + (y.V ? day(y.V.dates[0]) : 'in September') + '.', links: [['team/' + encodeURIComponent(t), 'Team Hub'], ['grades', 'Report cards'], ['records?view=review&at=rb-badges', 'Badges']] };
  }

  // ------------------------------------------------------------ on the page
  function pathSvg(r) {
    var W = Math.min(1040, DP.C.full()), H = W > 700 ? 210 : 170, L = 30, R = 14, T = 12, B = 24, n = r.list.length, px = function (i) { return L + i / Math.max(1, n - 1) * (W - L - R); }, py = function (p) { return T + (p - 1) / (r.of - 1) * (H - T - B); }, col = { W: 'var(--good)', L: 'var(--bad)', T: 'var(--faint)' };
    var every = Math.max(1, Math.ceil(n * 30 / (W - L - R))), s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(r.title + ': ' + r.list.map(function (x) { return U.ord(x.p); }).join(', ')) + '">';
    [1, r.line, r.of].forEach(function (p) { s += '<line class="gridl" x1="' + L + '" x2="' + (W - R) + '" y1="' + py(p) + '" y2="' + py(p) + '"' + (p === r.line ? ' stroke-dasharray="5 4"' : '') + '/><text class="axis" x="' + (L - 6) + '" y="' + (py(p) + 4) + '" text-anchor="end">' + U.ord(p) + '</text>'; });
    s += '<path d="' + r.list.map(function (x, i) { return (i ? 'L' : 'M') + px(i).toFixed(1) + ',' + py(x.p).toFixed(1); }).join('') + '" fill="none" stroke="var(--ink2)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>';
    r.list.forEach(function (x, i) {
      s += '<g data-tip="' + esc(ui.tip('Week ' + x.n + ': ' + U.ord(x.p), x.r === 'W' ? 'won the matchup' : x.r === 'L' ? 'lost the matchup' : 'level')) + '"><circle cx="' + px(i).toFixed(1) + '" cy="' + py(x.p).toFixed(1) + '" r="12" class="hit"/><circle cx="' + px(i).toFixed(1) + '" cy="' + py(x.p).toFixed(1) + '" r="5" fill="' + col[x.r] + '" stroke="var(--card)" stroke-width="2"/></g>';
      if ((n - 1 - i) % every === 0) s += '<text class="axis" x="' + px(i).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + x.n + '</text>';
    });
    return '<div class="yr-path"><div class="lab">' + esc(r.title) + '</div><div class="chart">' + s + '</svg></div><div class="legend">' + [['good', 'won the week'], ['bad', 'lost it'], ['faint', 'level']].map(function (k) { return '<span><span class="k" style="background:var(--' + k[0] + ')"></span>' + k[1] + '</span>'; }).join('') + '<span class="muted">dashed: the last playoff place</span></div></div>';
  }
  function rows(list, me) {
    var h = '', ul = false, li = { item: 1, team: 1, game: 1 }, mine = function (r) { return me && (r.t === me || r.a === me || r.b === me) ? ' class="mine-li"' : ''; };
    list.forEach(function (r) {
      if (!li[r.kind] && ul) { h += '</ul>'; ul = false; } else if (li[r.kind] && !ul) { h += '<ul class="list-plain yr-list">'; ul = true; }
      if (r.kind === 'lead') h += '<div class="yr-lead">' + U.teamBadge(r.t, 'lg') + '<div><div class="lab">' + esc(r.top) + '</div><div class="yr-big">' + linked(r.text) + '</div><p>' + linked(r.sub) + '</p></div></div>';
      else if (r.kind === 'nums') h += '<div class="stats">' + r.list.map(function (x) { return DP.statTile(x[1], esc(typeof x[0] === 'number' ? U.fmt(x[0]) : x[0])); }).join('') + '</div>';
      else if (r.kind === 'path') h += pathSvg(r);
      else if (r.kind === 'bars') { var mb = Math.max.apply(null, r.list.map(function (x) { return Math.abs(x.v); })) * 1.3; h += DP.C.hbars(r.list.map(function (x) { return { label: tn(x.t), value: x.v, hl: x.t === me }; }), { divergent: true, title: r.title, fmt: function (v) { return U.sgn(v, 1); }, tickFmt: function (v) { return U.sgn(v, 0); }, width: Math.min(560, matchMedia('(min-width: 1000px)').matches ? DP.C.half() : DP.C.full()), labelW: 150, min: -mb, max: mb }); }
      else if (r.kind === 'head') h += '<h3>' + esc(r.text) + '</h3>';
      else if (r.kind === 'text') h += '<p>' + linked(r.text) + '</p>';
      else if (r.kind === 'item') h += '<li' + mine(r) + '>' + (r.t ? U.teamBadge(r.t) : '') + '<div><div class="lab">' + esc(r.top) + '</div><b>' + linked(r.text) + '</b><div class="small muted">' + linked(r.sub) + '</div></div></li>';
      else if (r.kind === 'team') h += '<li' + mine(r) + '>' + U.teamBadge(r.t, 'sm') + '<span>' + linked(r.text) + '</span><b class="u-right num">' + esc(r.right) + '</b></li>';
      else if (r.kind === 'game') { var a = r.win === r.a, x = [a ? r.a : r.b, a ? r.b : r.a], s = a ? [r.sa, r.sb] : [r.sb, r.sa]; h += '<li' + mine(r) + '>' + U.teamBadge(x[0]) + '<div><b>' + esc(tn(x[0])) + ' ' + s[0] + '-' + s[1] + '</b> over ' + esc(tn(x[1])) + '<div class="small muted">' + esc(cap(r.note)) + '</div></div></li>'; }
    });
    return h + (ul ? '</ul>' : '');
  }
  function inner(c, me) {
    return rows(c.rows, me) + (c.note ? '<details class="fine"><summary>How it is measured</summary><p>' + esc(c.note) + '</p></details>' : '') +
      (c.links ? '<p class="small u-mts yr-links">' + c.links.map(function (l) { return '<a href="#/' + l[0] + '">' + esc(l[1]) + '</a>'; }).join('') + '</p>' : '');
  }
  function shareBtn(c, what) { return '<button type="button" class="btn sm u-right" data-yr="' + c.id + '" aria-label="Share as a picture: ' + esc(what || c.title) + '">' + ui.icon('image') + 'Share</button>'; }
  function cardHtml(c, me) { return '<section class="card yr-card" id="yr-' + c.id + '"><h2>' + esc(c.title) + shareBtn(c) + '</h2><p class="small muted yr-sub">' + esc(c.sub) + '</p>' + inner(c, me) + '</section>'; }
  // the same card for DP.shareCard: words instead of parts
  function picture(c) {
    var o = { title: c.title, sub: c.sub, accent: c.accent, link: '#/records?view=' + (c.season ? 'past&season=' + c.season : 'review') + (c.t ? '&team=' + encodeURIComponent(c.t) : '') };
    o.rows = c.rows.map(function (r) { var x = Object.assign({}, r); ['text', 'sub'].forEach(function (k) { if (r[k] !== undefined) x[k] = plain(r[k]); }); return x; });
    if (o.rows.some(function (r) { return /Dynasty value|in dynasty value/.test(r.sub || ''); })) o.rows.push({ kind: 'text', flat: 1, muted: 1, text: 'Dynasty values are this site\'s estimates.' });
    return o;
  }
  DP.review = { base: base, more: more, card: CARD, team: team, picture: picture, plain: plain };   // for tools/test/review_check.js

  var ORDER = ['table', 'playoffs', 'months', 'moments', 'moves', 'players', 'luck', 'totals'];
  // draws the view into box; t: the team whose year is shown first
  DP.reviewView = function (box, t) {
    var y = base(), E = DP.E, me = DP.state.team, C = {}, alive = function () { return document.body.contains(box); };
    if (!y.n) { box.innerHTML = '<div class="callout">The story of the season starts after week 1.</div>'; return; }
    if (!E.rosters[t]) t = me && E.rosters[me] ? me : y.champ || y.table[0].t;
    C.year = CARD.year(y);
    box.innerHTML = '<div class="yr">' + cardHtml(C.year, me) + '</div><p class="muted small" id="yr-wait">Loading the season…</p>';
    var grid = box.firstChild, wait = box.lastChild;
    box.onclick = function (e) {
      var b = e.target.closest && e.target.closest('[data-yr]'), c = b && C[b.dataset.yr]; if (!c) return;
      DP.shareCard(picture(c), ['dynasty-puck', DP.sy(0), c.t ? tn(c.t).replace(/[^A-Za-z0-9]+/g, '-').toLowerCase() : c.id].join('-') + '.png');
    };
    var drawTeam = function () { C.team = team(y, t); U.qs('#yr-tb', box).innerHTML = '<p class="small muted yr-sub">' + esc(C.team.sub) + '</p>' + inner(C.team, null); var b = U.qs('#yr-team [data-yr]', box); b.setAttribute('aria-label', 'Share as a picture: the year of ' + tn(t)); };
    DP.loadValues(function () {
      DP.loadWeeks(y.W.map(function (w) { return w.n; }), function (details) {
        if (!alive()) return;
        // a card at a time, top to bottom, so nothing on screen moves and a phone stays usable in between
        U.inTurns(['more', 'team'].concat(ORDER), function (k) {
          if (k === 'more') { more(y, details); return; }
          if (k === 'team') {
            grid.insertAdjacentHTML('beforeend', '<section class="card yr-card yr-wide" id="yr-team"><h2>' + (t === me ? 'Your year' : 'One team\'s year') + shareBtn({ id: 'team' }, '') + '</h2><div class="controls"><label>Team ' + ui.teamSelect('yr-sel', t) + '</label></div><div id="yr-tb"></div></section>');
            drawTeam();
            U.qs('#yr-sel', box).addEventListener('change', function (e) { t = e.target.value; U.qs('#yr-team h2', box).firstChild.textContent = t === me ? 'Your year' : 'One team\'s year'; drawTeam(); U.setQuery({ view: 'review', team: t }); });
            if (DP.steppers) DP.steppers();
            return;
          }
          C[k] = CARD[k](y); if (C[k]) grid.insertAdjacentHTML('beforeend', cardHtml(C[k], me));
        }, function () { wait.outerHTML = '<p class="small muted" id="yr-end">From the weekly results, the locked lineups, the Fantrax log and the nightly values on this site. Updated every night' + (y.champ ? '' : '; the final table, the playoffs and the champion join it when they are settled') + '.</p>'; }, alive);
      });
    });
  };

  // ------------------------------------------------------------ a season that is over (data/seasons/<season>.js, tools/season_book.js)
  DP.loadBook = function (season, done) {
    var has = function () { return (DP.seasonBook || {})[season] || null; };
    if (has()) return done(has());
    U.dataFile('data/seasons/' + season + '.js', function () { done(has()); });
  };
  // its cards, as they were when it ended, in box; t: the team whose year is shown; pick: told when another team is chosen
  DP.bookView = function (box, season, t, pick) {
    box.innerHTML = '<p class="muted small">Loading ' + esc(season) + '…</p>';
    DP.loadBook(season, function (B) {
      if (!document.body.contains(box)) return;
      if (!B) { box.innerHTML = '<div class="callout">The story of ' + esc(season) + ' couldn\'t be loaded. Try again when you are online.</div>'; return; }
      var ts = Object.keys(B.team).sort(function (a, b) { return B.teams[a].n < B.teams[b].n ? -1 : 1; }), me = DP.state.team, C = {}, champ = (B.cards.year.rows[0] || {}).t;
      if (!B.team[t]) t = B.team[me] ? me : B.team[champ] ? champ : ts[0];
      var teamCard = function () { return Object.assign({ season: season, accent: B.teams[t].c, note: B.teamNote }, B.team[t]); };
      var teamIn = function () { C.team = teamCard(); return '<p class="small muted yr-sub">' + esc(C.team.sub) + '</p>' + inner(C.team, null); };
      U.asTeams(B.teams, function () {
        var h = '<div class="yr">';
        ['year', 'team'].concat(ORDER).forEach(function (k) {
          if (k === 'team') h += '<section class="card yr-card yr-wide" id="yr-team"><h2>One team\'s year' + shareBtn({ id: 'team' }, 'the year of the team picked') + '</h2><div class="controls"><label>Team <select id="yr-sel">' +
            ts.map(function (x) { return '<option value="' + esc(x) + '"' + (x === t ? ' selected' : '') + '>' + esc(B.teams[x].n) + '</option>'; }).join('') + '</select></label></div><div id="yr-tb">' + teamIn() + '</div></section>';
          else if (B.cards[k]) { C[k] = Object.assign({ season: season }, B.cards[k]); h += cardHtml(C[k], me); }
        });
        box.innerHTML = h + '</div>';
      });
      if (DP.steppers) DP.steppers();
      U.qs('#yr-sel', box).addEventListener('change', function (e) { t = e.target.value; U.asTeams(B.teams, function () { U.qs('#yr-tb', box).innerHTML = teamIn(); }); if (pick) pick(t); });
      box.onclick = function (e) {
        var b = e.target.closest && e.target.closest('[data-yr]'), c = b && C[b.dataset.yr]; if (!c) return;
        U.asTeams(B.teams, function () { var o = picture(c); o.chat = DP.chat.card(o); DP.shareCard(o, ['dynasty-puck', season, c.t ? tn(c.t).replace(/[^A-Za-z0-9]+/g, '-').toLowerCase() : c.id].join('-') + '.png'); });
      };
    });
  };

  // ------------------------------------------------------------ all of them together (data/seasons.js: a few lines per season)
  DP.pastSeasons = function () { return DP.meta && DP.meta.past && DP.meta.past.length ? DP.meta.past : null; };
  DP.loadSeasons = function (done) { if (DP.seasons) return done(DP.seasons); U.dataFile('data/seasons.js', function () { done(DP.seasons || null); }); };
  // [the seasons that are over, newest first] with the one going on in front once it has a week: the same shape as in the file
  function allSeasons(list) {
    var E = DP.E, L = list.filter(function (b) { return b.season !== DP.sy(0); }).slice().sort(function (a, b) { return a.season < b.season ? 1 : -1; }), y = base(); if (!y.n) return L;
    var T = {}, fin = y.champ && E.poPairs(E.NW - 1)[0], sc = fin && E.poScore(fin[0], fin[1], E.NW - 1), up = fin && fin[0] !== y.champ;
    E.teams.forEach(function (t) { T[t] = { n: tn(t), c: U.teamColor(t), a: U.teamAbbr(t), b: U.badgeCode(t) || undefined }; });
    return [{ season: DP.sy(0), now: 1, weeks: y.n, done: y.champ ? 2 : y.seeds ? 1 : 0, teams: T, champion: y.champ || null, runnerUp: fin ? fin[up ? 0 : 1] : null, final: sc ? (up ? [sc[1], sc[0]] : sc) : null, seeds: y.seeds ? y.seeds.slice(0, (DP.meta.playoffs || {}).teams || 8) : null,
      table: y.table.map(function (r) { return [r.t, r.W, r.L, r.T]; }), records: DP.recordData().cats.filter(function (x) { return x.best; }).map(function (x) { return [E.CATS[x.c].k, x.best.v, [x.best.t, x.best.n], x.best.tied.map(function (o) { return [o.t, o.n]; })]; }) }].concat(L);
  }
  DP.allTime = function (list) {
    var S = allSeasons(list), by = {}, rec = {};
    S.forEach(function (b) {
      (b.table || []).forEach(function (r, i) {
        var o = by[r[0]] || (by[r[0]] = { t: r[0], n: b.teams[r[0]].n, st: b, yrs: 0, W: 0, L: 0, T: 0, best: 99, titles: 0, finals: 0, po: 0 });   // the newest name comes first
        o.yrs++; o.W += r[1]; o.L += r[2]; o.T += r[3]; if (b.done && i + 1 < o.best) o.best = i + 1;
      });
      [[b.champion, 'titles'], [b.champion, 'finals'], [b.runnerUp, 'finals']].concat((b.seeds || []).map(function (t) { return [t, 'po']; })).forEach(function (x) {
        if (!x[0]) return; var o = by[x[0]] || (by[x[0]] = { t: x[0], n: b.teams[x[0]].n, st: b, yrs: 0, W: 0, L: 0, T: 0, best: 99, titles: 0, finals: 0, po: 0 }); o[x[1]]++;
      });
      (b.records || []).forEach(function (r) {
        var low = DP.E.CATS.some(function (c) { return c.k === r[0] && c.low; }), o = rec[r[0]], at = [[b, r[2]]].concat((r[3] || []).map(function (x) { return [b, x]; }));
        if (!o || (low ? r[1] < o.v - 1e-9 : r[1] > o.v + 1e-9)) rec[r[0]] = { k: r[0], v: r[1], at: at }; else if (Math.abs(r[1] - o.v) < 1e-9) o.at = at.concat(o.at);   // the first to do it stays in front
      });
    });
    return { seasons: S, teams: Object.keys(by).map(function (k) { return by[k]; }), rec: rec };
  };
  DP.pastView = function (box, q) {
    q = q || {}; var past = DP.pastSeasons() || [], E = DP.E, me = DP.state.team;
    if (q.season && past.indexOf(q.season) >= 0) {
      box.innerHTML = '<p class="u-m0"><a class="btn sm" href="#/records?view=past">← Every season</a></p><h2 class="u-mt u-mb0">' + esc(q.season) + ', as it ended</h2><p class="small muted">Names, places and values are the ones of that season.</p><div id="rb-book"></div>';
      DP.bookView(U.qs('#rb-book', box), q.season, q.team, function (t) { U.setQuery({ view: 'past', season: q.season, team: t }); });
      return;
    }
    box.innerHTML = '<p class="small muted">Loading the past seasons…</p>';
    DP.loadSeasons(function (list) {
      if (!document.body.contains(box)) return;
      if (!list) { box.innerHTML = '<div class="callout">The past seasons couldn\'t be loaded. Try again when you are online.</div>'; return; }
      var A = DP.allTime(list), over = A.seasons.filter(function (b) { return b.champion || !b.now; }), h = '<div class="grid g2"><div class="card"><h2>Champions</h2><ul class="list-plain yr-list">';
      over.forEach(function (b) {
        U.asTeams(b.teams, function () {
          var c = b.champion, first = b.first || (b.table[0] || [])[0], bits = [];
          if (b.runnerUp) bits.push((b.final ? b.final[0] + '-' + b.final[1] + ' over ' : 'Beat ') + esc(tn(b.runnerUp)) + ' in the final.');
          if (first) bits.push(first === c ? 'First in the regular season too.' : 'First in the regular season: ' + esc(tn(first)) + '.');
          if (b.note) bits.push(esc(b.note));
          h += '<li' + (c && c === me ? ' class="mine-li"' : '') + '>' + (c ? U.teamBadge(c) : '') + '<div><div class="lab">' + esc(b.season) + '</div><b>' + (c ? esc(tn(c)) : 'Champion not on file') + '</b>' + (bits.length ? '<div class="small muted">' + bits.join(' ') + '</div>' : '') +
            (b.now ? '<div class="small"><a href="#/records?view=review">This season\'s review</a></div>' : b.read ? '<div class="small"><a href="' + U.hash('records', null, { view: 'past', season: b.season }) + '">Read the season<span class="sr-only"> ' + esc(b.season) + '</span></a></div>' : '') + '</div></li>';
        });
      });
      h += '</ul></div><div class="card"><h2>Best weeks of all time</h2><div class="hint">The best single team week in each category, over every season on file' + (A.seasons[0] && A.seasons[0].now ? ', this one included' : '') + '.</div>';
      var cats = E.CATS.filter(function (c) { return A.rec[c.k]; });
      h += cats.length ? '<ul class="list-plain">' + cats.map(function (c) {
        var r = A.rec[c.k], x = r.at[0], v = c.k === 'GAA' ? r.v.toFixed(2) : c.k === 'SV' ? U.rate(r.v) : U.fmt(r.v, 0);
        return '<li' + (x[1][0] === me ? ' class="mine-li"' : '') + '><span class="rk nw">' + esc(c.l) + '</span><b class="num">' + v + '</b> <span class="u-right small muted">' + esc(x[0].teams[x[1][0]].n) + ', ' + (x[0].now ? 'this season' : esc(x[0].season)) + ' week ' + x[1][1] + (r.at.length > 1 ? ' and ' + (r.at.length - 1) + ' more' : '') + '</span></li>';
      }).join('') + '</ul>' : '<p class="small muted">No weekly records on file.</p>';
      h += '</div></div><div class="card" id="rb-ever"><h2>Every team, all seasons</h2><div class="hint">Regular seasons added up' + (A.seasons[0] && A.seasons[0].now && !A.seasons[0].done ? ', this one so far included; best place counts finished seasons only' : '') + '.</div><div id="rb-evert"></div></div>';
      box.innerHTML = h;
      var pc = function (o) { var n = o.W + o.L + o.T; return n ? (o.W + o.T / 2) / n : 0; };
      ui.table(U.qs('#rb-evert', box), { rows: A.teams, sort: 'titles', cols: [
        { k: 'n', l: 'Team', v: function (o) { return E.rosters[o.t] ? tn(o.t) : o.n; }, asc: true, f: function (o) { return E.rosters[o.t] ? U.teamChip(o.t, { link: 1 }) : U.asTeams(o.st.teams, function () { return U.teamChip(o.t); }); } },
        { k: 'titles', cls: 'num', l: 'Titles', v: function (o) { return o.titles + o.finals / 100 + pc(o) / 1e4; }, f: function (o) { return o.titles || '<span class="faint">0</span>'; }, csv: function (o) { return o.titles; }, title: 'Championships' },
        { k: 'finals', cls: 'num', l: 'Finals', v: function (o) { return o.finals; }, title: 'Times in the final' },
        { k: 'po', cls: 'num', l: 'Playoffs', v: function (o) { return o.po; }, title: 'Seasons in the playoffs (seasons with their table on file)' },
        { k: 'best', cls: 'num', l: 'Best place', v: function (o) { return -o.best; }, f: function (o) { return o.best < 99 ? U.ord(o.best) : '–'; }, csv: function (o) { return o.best < 99 ? o.best : ''; }, title: 'Best regular season' },
        { k: 'yrs', cls: 'num', l: 'Seasons', v: function (o) { return o.yrs; } },
        { k: 'rec', cls: 'num', l: 'W-L-T', v: function (o) { return o.W; }, f: function (o) { return o.yrs ? wlt(o) : '–'; }, csv: function (o) { return wlt(o); }, title: 'Category wins, losses and ties' },
        { k: 'pct', cls: 'num', l: 'Share won', v: pc, f: function (o) { return o.yrs ? U.pct(pc(o)) : '–'; }, title: 'Of all categories; a tie counts half' }
      ], rowCls: function (o) { return o.t === me ? 'mine' : ''; } });
    });
  };
})();
