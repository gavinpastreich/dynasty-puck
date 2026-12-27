/* Dynasty Puck HQ - The Weekly: an auto-written recap of each finished week, ready to paste in the league chat.
 * Everything in it is computed from the site's data: the real weekly category results (E.history: locked Fantrax
 * lineups x NHL stats), the standings they add up to, the locked starters' player lines (data/weeks/wNN.js), the
 * Fantrax roster log, and for the latest week the Prospect Radar, the draft tracker, the regression watch and next
 * week's projected matchups. Templates only: no number is made up. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  function day(d) { return U.date(new Date(d + 'T12:00:00Z')); }
  var STOLE = 0.45;   // "stole one": the winner's numbers beat less than this share of the league (50% was called a steal)
  function addDays(d, n) { var t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
  function tn(t) { return U.teamName(t); }
  function score(g, side) { var s = DP.E.seat(g, side === 'a' ? g.a : g.b); return s.W + '-' + s.L + '-' + s.T; }

  // both teams under the goalie minimum: the categories nobody won, or the numbers wouldn't add up to 15
  function bothLost(g) { return DP.E.lostByBoth(g) ? DP.E.gMinLabel() + ' lost by both teams (under ' + (DP.E.RULES.goalieMinGP || 2) + ' goalie games)' : ''; }

  // standings after each finished week (category W-L-T, ranked by W + T/2, then W; exact ties in Fantrax's order today)
  function standingsAfter(H, upto) {
    var E = DP.E, wl = {}, fx = ((E.actual() || {}).list || []).map(function (r) { return r.t; });
    E.teams.forEach(function (t) { wl[t] = { t: t, W: 0, L: 0, T: 0 }; });
    H.weeks.forEach(function (w) {
      if (w.n > upto) return;
      (w.games || []).forEach(function (g) { ['W', 'L', 'T'].forEach(function (k) { wl[g.a][k] += g.sa[k]; wl[g.b][k] += g.sb[k]; }); });
    });
    var list = E.teams.map(function (t) { return wl[t]; }).sort(function (a, b) { return (b.W + b.T / 2) - (a.W + a.T / 2) || b.W - a.W || fx.indexOf(a.t) - fx.indexOf(b.t); });
    list.forEach(function (r, i) { r.rank = i + 1; r.pct = (r.W + r.T / 2) / Math.max(1, r.W + r.L + r.T); });
    var by = {}; list.forEach(function (r) { by[r.t] = r; });
    return { list: list, by: by };
  }
  // the week's strength (all-play: share of the other 13 teams each team's numbers would have beaten), 0..1
  function strength(w, t) { var a = w.ap && w.ap[t]; return a ? DP.E.sum(a) / a.length : null; }

  // categories decided by a hair: the margin relative to how spread out the 14 teams were in that category that week
  // (standard deviation), ties, goalie-minimum forfeits and matchups Fantrax scored differently left out
  DP.closeCalls = function (w) {
    var E = DP.E, minG = E.RULES.goalieMinGP || 2, out = [];
    var sd = E.CATS.map(function (cat, c) {
      var v = E.teams.map(function (t) { return w.vec[t][c]; }).filter(function (x) { return x !== null && x !== undefined && !isNaN(x); });
      var m = E.sum(v) / Math.max(1, v.length); return Math.sqrt(E.sum(v.map(function (x) { return (x - m) * (x - m); })) / Math.max(1, v.length)) || 1;
    });
    (w.games || []).forEach(function (g) {
      if (g.off) return;   // Fantrax's score differs from these numbers: the close one may be what differs
      var under = (w.tot[g.a].GGP || 0) < minG || (w.tot[g.b].GGP || 0) < minG;
      E.CATS.forEach(function (cat, c) {
        var r = g.r[c], a = w.vec[g.a][c], b = w.vec[g.b][c];
        if (r !== 1 && r !== -1) return;
        if (E.GMIN[c] && under) return;
        if (a === null || b === null) return;
        out.push({ n: w.n, c: c, win: r === 1 ? g.a : g.b, lose: r === 1 ? g.b : g.a, vw: r === 1 ? a : b, vl: r === 1 ? b : a, z: Math.abs(a - b) / sd[c] });
      });
    });
    return out.sort(function (x, y) { return x.z - y.z; });
  };
  DP.closeTxt = function (x) {
    var c = x.c, d = c === 12 ? 2 : 3, f = function (v) { return c === 12 || c === 13 ? v.toFixed(d).replace(c === 13 ? /^0/ : /^$/, '') : (c === 10 ? U.fmt1(v) : U.fmt(v, 0)); };
    if (c === 12 || c === 13) while (d < 6 && f(x.vw) === f(x.vl)) d++;   // ".892 vs .892" read as a tie
    return esc(DP.E.CATS[c].l) + ' ' + f(x.vw) + ' vs ' + f(x.vl) + ' (' + esc(U.teamName(x.win)) + ' over ' + esc(U.teamName(x.lose)) + ')';
  };

  // whether a logged move or trade belongs to a finished week: the week holding the middle of the time between the two
  // Fantrax snapshots it came between (the 17 moves of Dec 15-22 were all dated Dec 22, so week 12's recap had none of
  // them). Older entries have no times: the nightly sync dates a move the morning after, so the day before counts (one
  // seen on a Monday was in both weeks' recaps). A trade from an uploaded trade export has its real date.
  DP.moveInWeek = function (m, w) {
    var a = Date.parse(m.prev), b = Date.parse(m.seen), d = m.d || (m.src && /nightly log/.test(m.src) ? m.date : null);
    if (!isNaN(a) && !isNaN(b)) d = new Date((a + b) / 2).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
    else d = d ? addDays(d, -1) : m.date;
    return d >= (w.n === 1 ? addDays(w.from, -1) : w.from) && d <= w.to;   // (week 1 takes the day before it: the last preseason pickups)
  };
  DP.weeklyData = function (n) {
    var E = DP.E, H = E.history(), w = H.weeks.filter(function (x) { return x.n === n && x.games && x.games.length; })[0];
    if (!w) return null;
    var games = w.games.map(function (g) {
      var m = g.sa.W - g.sb.W, win = m > 0 ? g.a : m < 0 ? g.b : null, lose = m > 0 ? g.b : m < 0 ? g.a : null;
      return { g: g, a: g.a, b: g.b, margin: Math.abs(m), win: win, lose: lose, sw: win ? strength(w, win) : null, sl: lose ? strength(w, lose) : null };
    });
    var sorted = games.slice().sort(function (x, y) { return y.margin - x.margin; });
    var blow = sorted[0], close = sorted[sorted.length - 1];
    var decided = games.filter(function (x) { return x.win; });
    var unlucky = decided.slice().sort(function (x, y) { return y.sl - x.sl; })[0], lucky = decided.slice().sort(function (x, y) { return x.sw - y.sw; })[0];
    var best = E.teams.slice().sort(function (a, b) { return strength(w, b) - strength(w, a); });
    var before = standingsAfter(H, n - 1), after = standingsAfter(H, n);
    // nobody climbs or drops in the first week: before it everyone is level, and the order then is only a list
    var moves = !before.list.some(function (r) { return r.W + r.L + r.T; }) ? [] : E.teams.map(function (t) { return { t: t, from: before.by[t].rank, to: after.by[t].rank, d: before.by[t].rank - after.by[t].rank }; });
    var up = moves.filter(function (m) { return m.d > 0; }).sort(function (a, b) { return b.d - a.d; })[0], down = moves.filter(function (m) { return m.d < 0; }).sort(function (a, b) { return a.d - b.d; })[0];
    // worth a line: a move of 2 places or more by one or two teams, or the only team that moved a place ("Biggest drop:
    // 7th -> 8th" was one of four teams that had dropped one place)
    var ext = function (d) { var L = moves.filter(function (m) { return m.d && m.d === d; }); return L.length === 1 || (L.length === 2 && Math.abs(d) >= 2) ? L.sort(function (a, b) { return a.to - b.to; }) : []; };
    var ups = up ? ext(up.d) : [], downs = down ? ext(down.d) : [];
    // category records of the week: the best number league-wide in each category, with every team that had it. A week under
    // the goalie minimum lost the categories it decides, so it can't be the best in them (as in League History)
    var minG = E.RULES.goalieMinGP || 2;
    var cats = E.CATS.map(function (cat, c) {
      var vals = E.teams.map(function (t) { return { t: t, v: w.vec[t][c] }; }).filter(function (x) { return x.v !== null && x.v !== undefined && !(E.GMIN[c] && ((w.tot[x.t] || {}).GGP || 0) < minG); });
      vals.sort(function (x, y) { return cat.low ? x.v - y.v : y.v - x.v; });
      return { cat: cat, c: c, top: vals[0], ts: vals.filter(function (x) { return Math.abs(x.v - vals[0].v) < 1e-9; }).map(function (x) { return x.t; }) };
    });
    // the Fantrax log: trades and pickups that week, each in one week's recap only
    var trades = ((DP.league && DP.league.trades) || []).filter(function (t) { return DP.moveInWeek(t, w); });
    var adds = ((DP.league && DP.league.moves) || []).filter(function (m) { return m.type === 'add' && DP.moveInWeek(m, w) && E.byId[m.id]; })
      .map(function (m) { return { m: m, p: E.byId[m.id] }; }).sort(function (a, b) { return (b.p.WAR || 0) - (a.p.WAR || 0); });
    var latest = H.weeks[H.weeks.length - 1];   // (a playoff week too: "What to watch" under week 24's recap was still there in July)
    return { n: n, w: w, games: games, sorted: sorted, blow: blow, close: close, unlucky: unlucky, lucky: lucky, best: best, before: before, after: after, up: up, down: down, ups: ups, downs: downs, cats: cats, trades: trades, adds: adds, isLatest: latest && latest.n === n };
  };
  // "Biggest climb: A (5th → 2nd) and B (9th → 6th)", '' when there is nothing to say
  function movesTxt(D, arrow) {
    var f = function (l, L) { return L.length ? l + L.map(function (m) { return tn(m.t) + ' (' + U.ord(m.from) + arrow + U.ord(m.to) + ')'; }).join(' and ') : ''; };
    return [f('biggest climb: ', D.ups), f('biggest drop: ', D.downs)].filter(Boolean);
  }
  // a pickup's worth, by today's projection and only when it is one ("added Jonathan Castagna (-4.4 WAR projected)")
  function pickTxt(x) {
    var bits = [x.p.WAR >= 0.05 ? U.fmt(x.p.WAR, 1) + ' WAR projected today' : '', U.moveSpan(x.m) ? 'some time ' + esc(U.moveDate(x.m)) : ''].filter(Boolean);
    return bits.length ? ' (' + bits.join('; ') + ')' : '';
  }
  // what changed hands: "Stuart Skinner, picks and cap space"
  function dealTxt(tr) {
    var has = function (k) { return tr.moves.some(function (m) { return m.kind === k; }); };
    return tr.moves.filter(function (m) { return m.kind === 'player'; }).map(function (m) { return m.label; }).concat(has('pick') ? ['picks'] : [], has('cap') ? ['cap space'] : []).join(', ').replace(/, ([^,]*)$/, ' and $1');
  }
  // the close ones worth telling: Corsi's spread is so wide that 7 to -4 counted as a hair
  function closest(w) { return DP.closeCalls(w).filter(function (x) { return x.c !== 10 || Math.abs(x.vw - x.vl) <= 5; }).slice(0, 3); }
  // the playoff odds that moved most over the week. Odds also move with trades, injuries and everybody else's results, so a
  // team that won and dropped, or lost and rose, has its result beside them (week 4: Kalamazoo lost 6-8-1 and went from 25%
  // to 58%; it had traded for Crosby and Stamkos that week)
  function oddsMoves(D, O) {
    var mv = DP.E.teams.filter(function (t) { return O && O[t]; }).map(function (t) {
      var g = D.games.filter(function (x) { return x.a === t || x.b === t; })[0], d = O[t].d;
      var res = g && g.win ? (g.win === t ? 1 : -1) : 0, odd = !!res && res !== (d > 0 ? 1 : -1);
      return { t: t, a: O[t].a, b: O[t].b, d: d, res: res, odd: odd, why: odd ? (res > 0 ? 'won ' : 'lost ') + score(g.g, t === g.a ? 'a' : 'b') + (D.trades.some(function (x) { return x.teams.indexOf(t) >= 0; }) ? ', made a trade' : '') : '' };
    }).sort(function (a, b) { return b.d - a.d; });
    return { up: mv.filter(function (x) { return x.d >= 0.05; }).slice(0, 2), dn: mv.filter(function (x) { return x.d <= -0.05; }).reverse().slice(0, 2) };
  }
  // the week's swings, from the seven matchups' win odds rebuilt after each day (F: [{ f, s, x }]) and the odds the site gave
  // before the week. A comeback happens during the week; an upset is one against the odds that were on the site then (the
  // rebuilt ones know today's projections: week 2's gave mcianfrani 22%, the site had said 8%)
  function swingBits(n, F) {
    var y = F.map(function (z) {
      var win = z.s.t, lo = null;
      z.f.pts.slice(0, -1).forEach(function (p) { if (p.d === null) return; var v = win === z.f.a ? p.win : p.loss; if (!lo || v < lo.p) lo = { p: v, d: p.d }; });
      return { z: z, t: win, lose: win === z.f.a ? z.f.b : z.f.a, low: lo };
    }).filter(function (q) { return q.low; }).sort(function (a, b) { return a.low.p - b.low.p; });
    var ups = (DP.values && DP.modelCalls ? DP.modelCalls() || [] : []).filter(function (m) { return m.n === n && m.res === 0 && !m.re; }).sort(function (a, b) { return a.pd - b.pd; })[0];
    var ww = y.filter(function (q) { return q.low.p >= 0.5; }).pop();
    return { low: y[0] || null, comeback: y[0] && y[0].low.p < 0.35 ? y[0] : null, upset: ups && ups.pd < 0.35 ? ups : null, wire: ww && ww !== y[0] ? ww : null };
  }
  // trade value by today's model, per receiving team
  function tradeTake(tr) {
    var E = DP.E, got = {};
    tr.moves.forEach(function (m) {
      var v = 0;
      if (m.kind === 'player' && m.id && E.byId[m.id]) v = E.dvWith(E.byId[m.id]);
      else if (m.kind === 'pick' && m.year > DP.E.Y0) v = E.pickValue({ year: m.year, round: m.round, orig: m.orig });
      else if (m.kind === 'pick' && U.draftee(m.year, m.round, m.orig)) v = E.dvWith(U.draftee(m.year, m.round, m.orig));   // used: the player taken with it
      else if (m.kind === 'cap') v = E.assetValue({ kind: 'cap', amt: m.amt, cur: tr.season === DP.meta.season });
      got[m.to] = (got[m.to] || 0) + v;
    });
    var ts = Object.keys(got).sort(function (a, b) { return got[b] - got[a]; });
    return { got: got, best: ts[0], teams: tr.teams };
  }
  // the latest week only: what is happening now (Radar, draft board, regression, next week)
  function nowBits(n) {
    var E = DP.E, out = {};
    if (DP.radar && DP.radarView) {
      var rows = DP.radarView().rows.filter(function (r) { return r.d['7'] && r.d['7'].dv > 0; }).sort(function (a, b) { return b.d['7'].dv - a.d['7'].dv; });
      out.prospect = rows[0] || null;
    }
    if (DP.draft && DP.draftView) {
      var dr = DP.draftView().rows.filter(function (x) { return x.m.up && x.m.up.dr > 0; }).sort(function (a, b) { return b.m.up.dr - a.m.up.dr; });
      out.draft = dr[0] || null;
    }
    if (DP.luck) {
      var L = DP.luck().rows.filter(function (r) { return r.p.gm && r.sig; });
      out.hot = L.filter(function (r) { return r.sig === 'sell'; }).sort(function (a, b) { return b.z - a.z; })[0] || null;
      out.cold = L.filter(function (r) { return r.sig === 'buy'; }).sort(function (a, b) { return a.z - b.z; })[0] || null;
    }
    var wi = n, wk = E.weeks[wi];
    if (wk && !wk.po) {
      var gs = DP.E.weekGames(n + 1).map(function (g) {
        var x = DP.weekLu(g[1], wi), y = DP.weekLu(g[2], wi), ex = function (P) { return E.sum(P.map(function (z) { return z.w + z.t / 2; })); };
        // each side's own (both missing the goalie minimum both lose GAA and SV%, so they needn't add up to 15)
        return { a: g[1], b: g[2], ea: ex(E.matchupProbs(x, y)), eb: ex(E.matchupProbs(y, x)) };
      });
      var st = standingsAfter(E.history(), n).by;
      out.next = { n: n + 1, start: wk.start, live: E.nowWeek() === wi, over: !!(DP.weekPast && DP.weekPast(n + 1)), marquee: gs.slice().sort(function (x, y) { return (st[x.a].rank + st[x.b].rank) - (st[y.a].rank + st[y.b].rank); })[0], closest: gs.slice().sort(function (x, y) { return Math.abs(x.ea - x.eb) - Math.abs(y.ea - y.eb); })[0] };
    }
    return out;
  }
  // Goalie of the week: what the league counts. Wins, shutouts, goals kept out against the week's goals-against average over his
  // minutes, and saves above the week's save percentage on his shots, each divided by the spread of the 14 teams' totals in it
  // (as in the MVP race). Two games at least and no save percentage under the league's, where anybody has that (three wins at .879
  // beat a week of .950: .879 is a good offense). gk = [{t, l: [GP, W, GA, SA, SHO, Min]}]
  function goalieOfWeek(gk) {
    var E = DP.E, minG = E.RULES.goalieMinGP || 2, sum = function (f) { return E.sum(gk.map(f)); }, SA = sum(function (x) { return x.l[3]; }), min = sum(function (x) { return x.l[5]; });
    if (!SA || !min) return undefined;
    var sv = sum(function (x) { return U.gSaves(x.l); }) / SA, gaa = sum(function (x) { return x.l[2]; }) / min;
    var part = [function (l) { return l[1]; }, function (l) { return l[4]; }, function (l) { return gaa * l[5] - l[2]; }, function (l) { return U.gSaves(l) - sv * l[3]; }];
    var sd = part.map(function (f) {
      var by = {}; gk.forEach(function (x) { by[x.t] = (by[x.t] || 0) + f(x.l); });
      var v = E.teams.map(function (t) { return by[t] || 0; }), m = E.sum(v) / v.length; return Math.sqrt(E.sum(v.map(function (y) { return (y - m) * (y - m); })) / v.length) || 1;
    });
    var some = function (L, f) { var M = L.filter(f); return M.length ? M : L; }, L = some(gk, function (x) { return x.l[0] >= minG; });
    L = some(L, function (x) { return x.l[3] && U.gSaves(x.l) / x.l[3] >= sv; });
    L.forEach(function (x) { x.gv = E.sum(part.map(function (f, i) { return f(x.l) / sd[i]; })); });
    return L.slice().sort(function (a, b) { return b.gv - a.gv; })[0];
  }
  // players of the week from the locked starters' lines (data/weeks/wNN.js): [GP, G, A, PIM, SOG, STP, Hit, Blk, Tk, Cor]; goalies [GP, W, GA, SA, SHO, Min]
  function stars(W) {
    var E = DP.E, sk = [], gk = [];
    Object.keys(W.teams || {}).forEach(function (t) {
      var T = W.teams[t];
      Object.keys(T.pl || {}).forEach(function (id) { var p = E.byId[id], l = T.pl[id]; if (!p) return; (p.G ? gk : sk).push({ p: p, t: t, l: l }); });
    });
    var top = function (list, f) { return list.slice().sort(function (a, b) { return f(b) - f(a); })[0]; };
    var pts = function (x) { return x.l[1] + x.l[2] + x.l[1] * 0.01; };
    return {
      skater: top(sk, function (x) { return pts(x) + x.l[4] * 0.001; }),
      d: top(sk.filter(function (x) { return x.p.D; }), function (x) { return pts(x) + x.l[4] * 0.001; }),
      grinder: top(sk, function (x) { return x.l[6] + x.l[7]; }),
      sniper: top(sk, function (x) { return x.l[1] * 10 + x.l[4] * 0.01; }),
      goalie: goalieOfWeek(gk)
    };
  }
  function pl(k, one, many) { return k + ' ' + (k === 1 ? one : many); }
  function lineTxt(x) {
    if (!x) return '';
    var l = x.l;
    return x.p.G ? pl(l[1], 'win', 'wins') + (l[3] ? ', ' + U.rate(U.gSv(l)) + ' on ' + l[3] + ' shots' : '') + (l[4] ? ', ' + pl(l[4], 'shutout', 'shutouts') : '')
      : l[1] + 'G ' + l[2] + 'A in ' + l[0] + ' GP, ' + l[4] + ' SOG' + (l[6] + l[7] ? ', ' + pl(l[6], 'hit', 'hits') + ', ' + pl(l[7], 'block', 'blocks') : '');
  }
  // A team's season so far, week by week: the result, the opponent, its place in the standings after the week (rebuilt
  // from the weekly results, the same way The Weekly does) and its all-play strength. Used by the Team Hub.
  DP.seasonRows = function (t) {
    var E = DP.E, H = E.history();
    return H.weeks.filter(function (w) { return w.games && w.games.length; }).map(function (w) {
      var g = w.games.filter(function (x) { return x.a === t || x.b === t; })[0];
      if (!g) return null;
      var me = E.seat(g, t), after = standingsAfter(H, w.n);
      return { n: w.n, from: w.from, to: w.to, opp: g.a === t ? g.b : g.a, W: me.W, L: me.L, T: me.T, res: me.W > me.L ? 'W' : me.W < me.L ? 'L' : 'T', place: after.by[t].rank, ap: strength(w, t), rec: after.by[t] };
    }).filter(Boolean);
  };
  DP.seasonStrip = function (t) {
    var R = DP.seasonRows(t), nT = DP.E.teams.length;
    if (!R.length) return '<p class="muted small">This fills in after the first week is played.</p>';
    var W = DP.C.full(), H = 170, padL = 30, padR = 16, padT = 14, padB = 24, n = R.length, every = Math.max(1, Math.ceil(n * 28 / (W - padL - padR)));
    var px = function (i) { return padL + (n === 1 ? (W - padL - padR) / 2 : i / (n - 1) * (W - padL - padR)); };
    var py = function (r) { return padT + (r - 1) / (nT - 1) * (H - padT - padB); };
    var col = U.teamColor(t), resCol = { W: 'var(--good)', L: 'var(--bad)', T: 'var(--faint)' };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="max-width:' + W + 'px" role="img" aria-label="Place in the standings after each week">';
    [1, 4, 8, 11, 14].forEach(function (r) { if (r > nT) return; s += '<line class="gridl" x1="' + padL + '" x2="' + (W - padR) + '" y1="' + py(r) + '" y2="' + py(r) + '"' + (r === 8 ? ' stroke-dasharray="5 4"' : '') + '/><text class="axis" x="' + (padL - 6) + '" y="' + (py(r) + 4) + '" text-anchor="end">' + U.ord(r) + '</text>'; });
    var po = (DP.meta.playoffs || {}).teams || 8;
    // its name goes to the end (or the middle) where the team's own line is furthest from it
    var gap = function (a, b) { return Math.min.apply(null, R.slice(Math.max(0, a), b).map(function (r) { return Math.abs(r.place - po + 0.6); })); }, m = Math.floor(n / 2);
    var at = [[W - padR, 'end', gap(n - 3, n)], [padL + 4, 'start', gap(0, 3)], [px(m), 'middle', gap(m - 1, m + 2)]].sort(function (a, b) { return b[2] - a[2]; })[0];
    s += '<text class="axis" x="' + at[0] + '" y="' + (py(po) - 5) + '" text-anchor="' + at[1] + '">playoff line</text>';
    s += '<path d="' + R.map(function (r, i) { return (i ? 'L' : 'M') + px(i).toFixed(1) + ',' + py(r.place).toFixed(1); }).join('') + '" fill="none" stroke="' + col + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>';
    R.forEach(function (r, i) {
      var tip = '<div class="tv">Week ' + r.n + ': ' + (r.res === 'W' ? 'beat ' : r.res === 'L' ? 'lost to ' : 'tied ') + esc(U.teamName(r.opp)) + ' ' + r.W + '-' + r.L + '-' + r.T + '</div><div class="tl">' + U.ord(r.place) + ' after the week (' + r.rec.W + '-' + r.rec.L + '-' + r.rec.T + ')' + (r.ap !== null ? ' · numbers beat ' + U.pct(r.ap) + ' of the league' : '') + '</div>';
      var bw = (W - padL - padR) / Math.max(1, n - 1);
      s += '<g data-tip="' + esc(tip) + '"><rect class="hit" x="' + (px(i) - bw / 2) + '" y="0" width="' + bw + '" height="' + H + '"/><circle cx="' + px(i) + '" cy="' + py(r.place) + '" r="5.5" fill="' + resCol[r.res] + '" stroke="var(--card)" stroke-width="2"/></g>';
      if ((n - 1 - i) % every === 0) s += '<text class="axis" x="' + px(i) + '" y="' + (H - 6) + '" text-anchor="middle">W' + r.n + '</text>';
    });
    s += '</svg>';
    var chips = '<div class="wkchips all">' + R.map(function (r) {
      return '<a class="wkchip ' + r.res + '" href="' + U.hash('weekly', null, { w: r.n }) + '" title="' + esc('Week ' + r.n + ' recap') + '"><span class="wk">W' + r.n + '</span><b>' + r.res + '</b> <span class="num">' + r.W + '-' + r.L + '-' + r.T + '</span> ' + U.teamBadge(r.opp, 'sm') + '<span class="wkflow" data-wf="' + r.n + '|' + esc(t) + '|' + esc(r.opp) + '"></span></a>';
    }).join('') + '</div>';
    var w = R.filter(function (r) { return r.res === 'W'; }).length, l = R.filter(function (r) { return r.res === 'L'; }).length, tt = R.length - w - l;
    var streak = 1; for (var i = R.length - 2; i >= 0 && R[i].res === R[R.length - 1].res; i--) streak++;
    var aps = R.map(function (r) { return r.ap; }).filter(function (x) { return x !== null; }), apAvg = aps.length ? DP.E.sum(aps) / aps.length : null;
    var head = '<p class="small">Matchups <b>' + w + '-' + l + '-' + tt + '</b> · ' + (R[R.length - 1].res === 'T' ? 'tied last week' : (R[R.length - 1].res === 'W' ? 'won ' : 'lost ') + (streak > 1 ? streak + ' straight' : 'last week')) +
      (apAvg !== null ? ' · on average its weekly numbers beat <b>' + U.pct(apAvg) + '</b> of the league (all-play)' : '') + '.</p>';
    return head + '<div class="chart">' + s + '</div>' + chips;
  };

  DP._weekly = { standingsAfter: standingsAfter, strength: strength, stars: stars, goalieOfWeek: goalieOfWeek, nowBits: nowBits, movesTxt: movesTxt, dealTxt: dealTxt, pickTxt: pickTxt, closest: closest, oddsMoves: oddsMoves, swingBits: swingBits, chatText: chatText, STOLE: STOLE }; // for tools/test/check_weekly.js
  DP.weekDetail = DP.weekDetail || {};
  // a week whose last games ended tonight has no file until the next morning's build (its bench lines come with it): its
  // player lines are the live scoreboard's, final, the same ones E.history counts the week from. Without this the MVP
  // race and the week's stars left the week out while the standings and the player's season log had it (every Sunday night)
  DP.scoreWeek = function (n) {
    var sc = DP.league && DP.league.score, c = DP.weekDetail[n];
    if (c && !c.sc) return c;                       // the week's own file
    if (!sc || sc.week !== n || !sc.final || sc.est || !sc.teams) return null;
    return c && c.sc === sc ? c : (DP.weekDetail[n] = { n: n, teams: sc.teams, sc: sc, noBench: true });
  };
  function loadWeek(n, done) {
    var ended = DP.scoreWeek(n);
    if (ended) return done(ended);
    // only weeks in the build's history have a file (data/weeks/wNN.js): none for the week in progress, so don't ask
    // (each "Day by day" click logged a 404. HQ usability test)
    if (DP.league && DP.league.hist && !DP.league.hist.some(function (h) { return h.n === n; })) return done(null);
    U.dataFile('data/weeks/w' + (n < 10 ? '0' : '') + n + '.js', function () { done(DP.weekDetail[n] || null); });
  }
  DP.loadWeek = loadWeek;
  // every finished week's player lines, then done(list of weekDetail)
  DP.loadWeeks = function (ns, done) {
    var out = [], i = 0;
    (function next() { if (i >= ns.length) return done(out); loadWeek(ns[i++], function (d) { if (d) out.push(d); next(); }); })();
  };

  // a playoff round that has been played: [{w, l: who went through and who is out, s: [its, their categories], lv: level, the higher
  // seed went through}]; null before that. It has no recap: the all-play, the awards and the standings are about 14 teams' weeks
  DP.poResults = function (n) {
    var E = DP.E, wi = n - 1; if (!E.weeks[wi] || !E.weeks[wi].po || !E.poWeeks()[wi]) return null;
    var R = (E.poPairs(wi) || []).map(function (m) {
      var s = E.poScore(m[0], m[1], wi), w = E.poWinner(m[0], m[1], wi); if (!s) return null;
      return { w: w, l: w === m[0] ? m[1] : m[0], s: w === m[0] ? s : [s[1], s[0]], lv: s[0] === s[1] };
    }).filter(Boolean);
    return R.length ? R : null;
  };

  DP.pages.weekly = {
    title: 'The Weekly',
    render: function (el, hsh) {
      // a finished week is a recap, any other a preview; one week picker for both. w = a week number, or "next" (the week
      // the next lock applies to: what the old Weekly Preview page opened on)
      var E = DP.E, H = E.history(), done = H.weeks.filter(function (x) { return x.games && x.games.length; }), me = DP.state.team;
      var isDone = function (n) { return done.some(function (x) { return x.n === n; }); }, poDone = E.weeks.filter(function (x) { return x.po && DP.poResults(x.n); }), last = poDone.length ? poDone[poDone.length - 1].n : done.length ? done[done.length - 1].n : 0, next = DP.lockWeekNo(), hasGames = function (k) { return E.weekGames(k).length > 0; }, planned = E.weeks[next - 1] && !isDone(next) && hasGames(next);
      var n = hsh.q.w === 'next' ? next : +hsh.q.w;
      if (!isDone(n) && !E.weeks[n - 1]) n = last || next;
      var recap = isDone(n), wn = E.weeks[n - 1], PR = DP.poResults(n), D = recap ? DP.weeklyData(n) : null, w = recap ? D.w : null;
      var h = '<div class="page-head"><h1>' + ui.icon('weekly') + 'The Weekly</h1><p class="sub">A preview of every matchup before the week is played, the recap after. Copy either into the league chat.</p></div>';
      var opt = function (x, k) { return '<option value="' + x.n + '"' + (x.n === n ? ' selected' : '') + '>' + U.wk(E.weeks[x.n - 1]) + ' · ' + esc(k === 'r' ? day(x.from) + '–' + day(x.to) : U.date(new Date(x.start + 'T12:00:00Z')) + '–' + U.date(new Date(x.end + 'T12:00:00Z'))) + '</option>'; };
      var ahead = E.weeks.filter(function (x) { return !isDone(x.n) && x.n > last && (hasGames(x.n) || x.n === n); });   // a playoff round is listed once its pairs are known
      var quick = [last ? [last, 'Last week'] : null, planned ? [next, 'Next week'] : null].filter(Boolean);
      h += '<div class="controls">' + (quick.length > 1 ? '<div class="seg" role="group" aria-label="Week">' + quick.map(function (x) { return '<button type="button" data-wk="' + x[0] + '" class="' + (x[0] === n ? 'on' : '') + '" aria-pressed="' + (x[0] === n) + '">' + x[1] + '</button>'; }).join('') + '</div>' : '') +
        '<label>Week <select id="wk-n">' + (ahead.length ? '<optgroup label="Previews">' + ahead.map(function (x) { return opt(x); }).join('') + '</optgroup>' : '') + (done.length ? '<optgroup label="Recaps">' + poDone.slice().reverse().map(function (x) { return opt(x); }).join('') + done.slice().reverse().map(function (x) { return opt(x, 'r'); }).join('') + '</optgroup>' : '') + '</select></label>' +
        '<button class="btn" id="' + (recap ? 'wk-copy' : 'pv-copy') + '">' + ui.icon('copy') + 'Copy for the chat</button>' + (recap ? '<button class="btn" id="wk-img">' + ui.icon('image') + 'Share as image</button><a class="btn ghost" href="' + U.hash('live', null, { w: n }) + '">Full box scores →</a>' : '') + '</div>';
      var wire = function () {
        U.qs('#wk-n', el).addEventListener('change', function (e) { DP.go('weekly', null, { w: e.target.value }); });
        U.qsa('[data-wk]', el).forEach(function (b) { b.addEventListener('click', function () { DP.go('weekly', null, { w: b.dataset.wk }); }); });
      };
      h += '<h2 style="margin:6px 0 10px">' + U.wk(wn) + (recap ? ' recap · ' + esc(day(w.from)) + '–' + esc(day(w.to)) + (w.final ? '' : ' <span class="badge warn">provisional</span>')
        : (PR ? ' results · ' : ' preview · ') + esc(U.date(new Date(wn.start + 'T12:00:00Z'))) + '–' + esc(U.date(new Date(wn.end + 'T12:00:00Z')))) + '</h2>' + (recap && !w.final ? '<p class="small muted">Provisional: stat corrections can still move a number for a day or two.</p>' : '');
      if (PR) {
        var rd = U.wk(wn, 'in'), ch = E.champion();
        el.innerHTML = h + '<div class="card"><h2>Results</h2><ul class="list-plain wk-res">' + PR.map(function (x) {
          return '<li' + (x.w === me || x.l === me ? ' class="mine-li"' : '') + '>' + U.teamChip(x.w, { b: 1 }) + ' ' + (x.lv ? 'went through against' : 'beat') + ' <i class="wk-br"></i>' + U.teamChip(x.l, { b: 1 }) + ' <span class="num">' + x.s[0] + '-' + x.s[1] + '</span>' + (x.lv ? ' <span class="small muted">level: the higher seed goes through, as the site assumes</span>' : '') + '</li>';
        }).join('') + '</ul>' + (ch && wn.n === E.NW ? '<p><b>' + esc(tn(ch)) + ' won the title.</b></p>' : '') + '<p class="small muted">Categories won that week, rebuilt from the locked lineups and NHL stats. Fantrax has the official result. <a href="' + U.hash('live', null, { w: n }) + '">Box scores</a> · <a href="#/playoffs">The bracket</a></p></div>';
        U.qs('#pv-copy', el).onclick = function () { U.copy(['THE WEEKLY · Dynasty Puck, ' + rd + ' (' + day(wn.start) + '–' + day(wn.end) + ')', ''].concat(PR.map(function (x) { return tn(x.w) + (x.lv ? ' went through as the higher seed, level with ' : ' def. ') + tn(x.l) + ' ' + x.s[0] + '-' + x.s[1]; })).join('\n'), 'Results copied. Paste them in the league chat.'); };
        wire(); return;
      }
      if (!recap && !hasGames(n)) {
        el.innerHTML = h + '<p class="muted">Who meets whom here is settled by ' + (wn.po > 1 ? 'playoffs round ' + (wn.po - 1) : 'the final standings') + '. The bracket as it looks now is under <a href="#/playoffs">Playoff odds</a>.</p>';
        U.qs('#pv-copy', el).disabled = true; wire(); return;
      }
      if (!recap) {
        el.innerHTML = h + '<p class="small muted">Win chances pit both teams\' best lineups, 3,000 simulated weeks each.' + (last ? '' : ' The first recap appears the morning after week 1 ends.') + '</p>' + (DP.weekPast(n) ? '<div class="callout small">This week has been played and its recap isn\'t in yet. Below is what a preview says with today\'s rosters and projections.</div>' : '') + '<div id="pv-out"></div>';
        wire(); DP.weekPreview(el, n); return;
      }
      // results
      h += '<div class="grid g2 tallr"><div class="card"><h2>Results</h2><ul class="list-plain wk-res">' + D.sorted.map(function (x) {
        var g = x.g, mine = g.a === me || g.b === me;
        return '<li' + (mine ? ' class="mine-li"' : '') + '>' + U.teamChip(x.win || g.a, { b: 1 }) + ' ' + (x.win ? 'beat' : 'tied') + ' <i class="wk-br"></i>' + U.teamChip(x.win ? x.lose : g.b, { b: 1 }) + ' <span class="num">' + (x.win === g.b ? score(g, 'b') : score(g, 'a')) + '</span>' +
          (x === D.blow && x.margin >= 5 ? ' <span class="badge info">blowout</span>' : '') + (x === D.close && x.margin <= 1 ? ' <span class="badge warn">nail-biter</span>' : '') + (bothLost(g) ? ' <span class="small muted">' + esc(bothLost(g)) + '</span>' : '') + '</li>';
      }).join('') + '</ul></div>';
      // stories
      var S = [];
      var b0 = D.best[0], lead = D.after.list[0];
      S.push('<b>Team of the week:</b> ' + esc(tn(b0)) + '. Its numbers would have beaten ' + U.pct(strength(w, b0)) + ' of the league category by category (all-play).');
      if (D.unlucky && D.unlucky.sl >= 0.5) S.push('<b>Hard luck:</b> ' + esc(tn(D.unlucky.lose)) + ' lost ' + esc(score(D.unlucky.g, D.unlucky.lose === D.unlucky.g.a ? 'a' : 'b')) + ' to ' + esc(tn(D.unlucky.win)) + ' with a week that beat ' + U.pct(D.unlucky.sl) + ' of the league.');
      if (D.lucky && D.lucky.sw < STOLE) S.push('<b>Stole one:</b> ' + esc(tn(D.lucky.win)) + ' won with numbers that beat only ' + U.pct(D.lucky.sw) + ' of the league.');
      S.push('<b>Standings:</b> ' + esc(tn(lead.t)) + ' lead' + (lead.t.slice(-1) === 's' ? '' : 's') + ' at ' + lead.W + '-' + lead.L + '-' + lead.T + '.' + movesTxt(D, ' → ').map(function (x) { return ' ' + esc(x.charAt(0).toUpperCase() + x.slice(1)) + '.'; }).join(''));
      var ck = D.cats.filter(function (x) { return /^(G|Hit|SOG|SV|GAA)$/.test(x.cat.k) && x.top; }).map(function (x) { var v = x.top.v; return esc(x.cat.l) + ' ' + (x.ts.length > 3 ? x.ts.length + ' teams' : x.ts.map(function (t) { return esc(tn(t)); }).join(', ').replace(/, ([^,]*)$/, ' and $1')) + ' (' + (x.cat.k === 'SV' ? U.rate(v) : x.cat.k === 'GAA' ? U.fmt(v, 2) : U.fmt(v, 0)) + ')'; });
      if (ck.length) S.push('<b>League highs:</b> ' + ck.join(' · ') + '.');
      h += '<div class="card"><h2>The story</h2><ul class="u-ul small">' + S.map(function (s) { return '<li class="u-mbs">' + s + '</li>'; }).join('') + '<li id="wk-stars" class="u-mbs muted">Loading the players of the week…</li><li id="wk-swing" class="u-mbs" hidden></li><li id="wk-odds" class="u-mbs" hidden></li><li id="wk-regret" class="u-mbs" hidden></li>' + (function () { var cc = closest(D.w); return cc.length ? '<li class="u-mbs"><b>Closest calls:</b> ' + cc.map(DP.closeTxt).join('; ') + '.</li>' : ''; })() + '</ul></div>';
      // moves
      var M = [];
      D.trades.forEach(function (tr) { var tk = tradeTake(tr); M.push('<b>Trade:</b> ' + tr.teams.map(function (t) { return esc(tn(t)); }).join(' / ') + ' (' + esc(dealTxt(tr)) + '). By today\'s model ' + esc(tn(tk.best)) + ' came out ahead. <a href="' + DP.tradeHref(tr) + '">The trade →</a>'); });
      D.adds.slice(0, 3).forEach(function (x) { M.push('<b>Pickup:</b> ' + esc(U.teamName(x.m.to)) + ' added ' + ui.plink(x.p) + pickTxt(x) + '.'); });
      if (M.length) h += '<div class="card"><h2>Moves</h2><ul class="u-ul small">' + M.map(function (s) { return '<li class="u-mbs">' + s + '</li>'; }).join('') + '</ul></div>';
      var X = D.isLatest ? nowBits(n) : {};
      var W2 = [];
      if (X.hot) W2.push('<b>Sell-high alert:</b> ' + ui.plink(X.hot.p) + ' (' + esc(U.teamName(X.hot.p.gm)) + '): ' + esc(DP.luckWhy(X.hot)) + '. <a href="#/luck">Buy low, sell high →</a>');
      if (X.cold) W2.push('<b>Buy-low watch:</b> ' + ui.plink(X.cold.p) + ' (' + esc(U.teamName(X.cold.p.gm)) + '): ' + esc(DP.luckWhy(X.cold)) + '.');
      if (X.prospect) W2.push('<b>Prospect of the week:</b> <a href="' + U.hash('radar', null, { p: X.prospect.key }) + '">' + esc(X.prospect.p.n) + '</a>' + (X.prospect.x.owned ? ' (' + esc(U.teamName(X.prospect.p.gm)) + ')' : ' (unowned)') + ', up ' + U.fmt(X.prospect.d['7'].dv, 1) + ' in stock (value as a prospect) over 7 days.');
      if (X.draft) W2.push('<b>' + DP.yr(1) + ' draft riser:</b> <a href="' + U.hash('draft', null, { p: X.draft.k }) + '">' + esc(X.draft.n) + '</a>, #' + X.draft.m.up.then + ' → #' + X.draft.rk + ' on Tankathon\'s board.');
      if (X.next && X.next.marquee) {
        var mq = X.next.marquee, cl = X.next.closest;
        W2.push('<b>Week ' + X.next.n + (X.next.over ? ' (just ended)' : X.next.live ? ' (under way)' : '') + ' best-placed pairing:</b> ' + esc(tn(mq.a)) + ' (' + U.ord(D.after.by[mq.a].rank) + ') vs ' + esc(tn(mq.b)) + ' (' + U.ord(D.after.by[mq.b].rank) + '; projected ' + U.fmt(mq.ea, 1) + ' – ' + U.fmt(mq.eb, 1) + ' categories).' + (cl && cl !== mq ? ' Closest on paper: ' + esc(tn(cl.a)) + ' vs ' + esc(tn(cl.b)) + ' (' + U.fmt(cl.ea, 1) + ' – ' + U.fmt(cl.eb, 1) + ').' : '') +
          (X.next.live ? ' <a href="#/live">Live scoreboard →</a>' : ' <a href="' + U.hash('weekly', null, { w: X.next.n }) + '">Preview →</a>'));
      }
      if (W2.length) h += '<div class="card"><h2>What to watch</h2><ul class="u-ul small">' + W2.map(function (s) { return '<li class="u-mbs">' + s + '</li>'; }).join('') + '</ul><p class="small muted">From Prospects, the Draft Center, Buy or Sell and next week\'s projections, as of today.</p></div>';
      h += '</div><div id="wk-flow"></div>';
      // standings table
      var mr = me && D.after.by[me], md = mr ? D.before.by[me].rank - mr.rank : 0;
      h += '<div class="u-mt card" data-fold="' + esc(tn(lead.t) + ' first at ' + lead.W + '-' + lead.L + '-' + lead.T + (mr && lead.t !== me ? '; you ' + U.ord(mr.rank) + (n > 1 && md ? ', ' + (md > 0 ? 'up ' : 'down ') + Math.abs(md) : '') : '')) + '"><h2>Standings after week ' + n + '</h2><div class="tbl-wrap"><table class="t"><thead><tr><th class="num">#</th><th>Team</th><th class="num">W-L-T</th><th class="num">Win %</th><th class="num">Move</th><th class="num">This week</th></tr></thead><tbody>' + D.after.list.map(function (r) {
        var b = D.before.by[r.t], d = b.rank - r.rank, x = D.games.filter(function (g) { return g.a === r.t || g.b === r.t; })[0];
        return '<tr class="' + (r.t === me ? 'mine' : '') + '"><td class="num">' + r.rank + '</td><td>' + U.teamChip(r.t, { b: 1 }) + '</td><td class="num">' + r.W + '-' + r.L + '-' + r.T + '</td><td class="num">' + U.rate(r.pct) + '</td><td class="num">' + (n > 1 && d ? '<span class="' + (d > 0 ? 'good' : 'bad') + '">' + (d > 0 ? '▲' : '▼') + Math.abs(d) + '</span>' : '<span class="faint">–</span>') + '</td><td class="num">' + (x ? score(x.g, x.g.a === r.t ? 'a' : 'b') : '') + '</td></tr>';
      }).join('') + '</tbody></table></div><p class="small muted">' + (E.history().weeks.every(function (x) { return x.n > n || !(x.games || []).length || x.fx; }) ? 'From Fantrax\'s official score of every matchup.' : 'Added up from the weekly results: Fantrax\'s official scores where they are on file, the site\'s own count of the categories where they aren\'t yet.') + '</p></div>';
      el.innerHTML = h;
      wire();
      var starsTxt = [];
      loadWeek(n, function (W) {
        var li = U.qs('#wk-stars', el); if (!li) return;
        if (!W || !W.teams) { li.textContent = 'Player lines for this week aren\'t published.'; return; }
        var st = stars(W), parts = [];
        if (st.skater) parts.push(['Star of the week', st.skater]);
        if (st.d && st.d !== st.skater) parts.push(['Top defenseman', st.d]);
        if (st.sniper && st.sniper !== st.skater && st.sniper.l[1] >= 3) parts.push(['Sniper', st.sniper]);
        if (st.grinder && st.grinder.l[6] + st.grinder.l[7] >= 12) parts.push(['Grinder', st.grinder]);
        if (st.goalie) parts.push(['Goalie of the week', st.goalie]);
        li.className = 'u-mbs';
        li.innerHTML = '<b>Players of the week</b> (locked starters):<ul class="wk-pl">' + parts.map(function (x) { return '<li><span class="muted">' + x[0] + ':</span> ' + ui.plink(x[1].p) + ' (' + esc(U.teamName(x[1].t)) + '), ' + lineTxt(x[1]).split(', ').map(function (y) { return '<span class="nw">' + esc(y) + '</span>'; }).join(', ') + '</li>'; }).join('') + '</ul>';
        starsTxt = parts.map(function (x) { return x[0] + ': ' + x[1].p.n + ' (' + U.teamName(x[1].t) + '), ' + lineTxt(x[1]); });
        // lineup regret of the week: the one swap that would have changed a result most
        var RG = DP.lineupRegrets ? DP.lineupRegrets(n) : null, rg = RG && RG[0], rli = U.qs('#wk-regret', el);
        if (rli && rg && rg.gain >= 2) { rli.hidden = false; rli.innerHTML = '<b>Lineup regret of the week:</b> ' + DP.regretText(rg) + ' <span class="muted">(' + (RG.filter(function (x) { return x.flip; }).length || 'no') + ' matchup' + (RG.filter(function (x) { return x.flip; }).length === 1 ? '' : 's') + ' a single swap would have flipped)</span>'; }
        // playoff odds movers over the week (odds history in data/values.js)
        if (DP.loadValues && DP.oddsBetween) DP.loadValues(function () {
          var oi = U.qs('#wk-odds', el), O = DP.oddsBetween(D.w.from, addDays(D.w.to, 1), true); if (!oi || !O) return;
          var OM = oddsMoves(D, O), up = OM.up, dn = OM.dn;
          if (!up.length && !dn.length) return;
          var f = function (x) { return esc(tn(x.t)) + ' ' + DP.poPct(x.a) + ' → <b>' + DP.poPct(x.b) + '</b>' + (x.why ? ' (' + esc(x.why) + ')' : ''); };
          oi.hidden = false;
          oi.innerHTML = '<b>Playoff odds:</b> ' + (up.length ? 'up: ' + up.map(f).join(', ') : '') + (up.length && dn.length ? '; ' : '') + (dn.length ? 'down: ' + dn.map(f).join(', ') : '') + '.' + (up.concat(dn).some(function (x) { return x.odd; }) ? ' Trades, injuries and the other matchups move them too.' : '') + ' <a href="#/playoffs">Odds through the season</a>';
        });
        // the day-by-day swings: biggest comeback and who led wire to wire (data/weeks/dNN.js)
        if (DP.loadDays) DP.loadDays(n, function (Dd) {
          var sw = U.qs('#wk-swing', el); if (!sw || !Dd) return;
          // one matchup at a time, each a few days per turn, so a phone can still scroll and tap while the seven are worked
          // out (all at once was over a second's freeze on a phone-speed CPU, one matchup a turn 0.1-0.2 s each)
          var F = [], fi = 0, alive = function () { return document.body.contains(sw); };
          (function next() {
            if (!alive()) return;
            if (fi < D.sorted.length) {
              var x = D.sorted[fi++];
              DP.matchFlow(n, x.g.a, x.g.b, 1000, function (f) {
                var y = f && f.ok && f.done ? { f: f, s: DP.flowSwing(f), x: x } : null;
                if (y && y.s && y.s.low) F.push(y);
                setTimeout(next, 0);
              }, alive);
              return;
            }
            swings(F);
          })();
        });
        function swings(F) {
          if (DP.loadValues) DP.loadValues(function () { showSwings(F); }); else showSwings(F);
        }
        function showSwings(F) {
          var sw = U.qs('#wk-swing', el); if (!sw || !F.length) return;
          var B = swingBits(n, F), cb = B.comeback, DOWS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
          var sc = function (t) { var x = D.games.filter(function (y) { return y.a === t || y.b === t; })[0]; return t === x.a ? score(x.g, 'a') : score(x.g, 'b'); };
          var when = function (d) { return 'after ' + DOWS[new Date(d + 'T12:00:00Z').getUTCDay()] + '\'s games'; };
          sw.hidden = false;
          sw.innerHTML = [B.upset ? '<b>Upset of the week:</b> the site gave ' + esc(tn(B.upset.dog)) + ' ' + U.an(U.odds(B.upset.pd)) + ' chance before the lineups locked, and it beat ' + esc(tn(B.upset.fav)) + ' ' + esc(sc(B.upset.dog)) + '.' : '',
            cb ? '<b>Comeback of the week:</b> ' + esc(tn(cb.t)) + ' was down to ' + U.an(U.odds(cb.low.p)) + ' chance ' + esc(when(cb.low.d)) + ' and still beat ' + esc(tn(cb.lose)) + ' ' + esc(sc(cb.t)) + '.'
              : B.low ? '<b>No real comebacks:</b> once the games began, no winner\'s chance fell below ' + U.odds(B.low.low.p) + '.' : '',
            B.wire ? '<b>Wire to wire:</b> ' + esc(tn(B.wire.t)) + ' was at ' + U.odds(B.wire.low.p) + ' or better after every day.' : ''].filter(Boolean).join(' ') +
            ' <span class="muted">(win odds rebuilt after each day; <a href="#/live?w=' + n + '">day by day on the scoreboard</a>)</span>';
          if (cb) { var fb = U.qs('#wk-flow', el); if (fb) fb.innerHTML = '<div class="u-mt card"><h2>How the comeback happened</h2><div class="hint">' + esc(U.poss(tn(cb.z.f.a))) + ' chance to win after each day (above the line = ' + esc(U.teamAbbr(cb.z.f.a)) + ' favored). Numbers under the days = categories each side led.</div>' + DP.flowChart(cb.z.f) + '</div>'; }
        }
      });
      U.qs('#wk-copy', el).addEventListener('click', function () { U.copy(chatText(D, X, starsTxt), 'The Weekly copied. Paste it in the league chat.'); });
      U.qs('#wk-img', el).addEventListener('click', function () {
        var rows = [{ kind: 'head', text: 'Results' }].concat(D.sorted.map(function (x) {
          var g = x.g, note = [g.sa.T ? g.sa.T + ' tied' : '', x === D.blow && x.margin >= 5 ? 'blowout' : x === D.close && x.margin <= 1 ? 'nail-biter' : ''].filter(Boolean).join(' · ');
          return { kind: 'game', a: g.a, b: g.b, sa: g.sa.W, sb: g.sb.W, win: x.win, note: note };
        }));
        if (D.best && D.best[0]) rows.push({ kind: 'head', text: 'Team of the week' }, { kind: 'team', t: D.best[0], text: tn(D.best[0]), right: 'beat ' + U.pct(strength(D.w, D.best[0])) + ' of the league' });
        if (starsTxt && starsTxt.length) { rows.push({ kind: 'head', text: 'Players of the week' }); starsTxt.slice(0, 4).forEach(function (t) { rows.push({ kind: 'text', text: t }); }); }
        rows.push({ kind: 'head', text: 'Standings' });
        D.after.list.slice(0, 5).forEach(function (r) { rows.push({ kind: 'team', t: r.t, text: r.rank + '. ' + tn(r.t), right: r.W + '-' + r.L + '-' + r.T }); });
        DP.shareCard({ title: 'The Weekly · Week ' + D.n, sub: day(D.w.from) + ' – ' + day(D.w.to) + ' · category record W-L in each matchup', rows: rows, foot: ((DP.meta.alerts || {}).siteUrl || '') + '#/weekly?w=' + D.n }, 'dynasty-puck-week-' + D.n + '.png');
      });
    }
  };
  function chatText(D, X, starsTxt) {
    var w = D.w, out = ['THE WEEKLY · Dynasty Puck week ' + D.n + ' (' + day(w.from) + '–' + day(w.to) + ')', ''];
    D.sorted.forEach(function (x) { var g = x.g; out.push((x.win ? tn(x.win) + ' def. ' + tn(x.lose) + ' ' + (x.win === g.b ? score(g, 'b') : score(g, 'a')) : tn(g.a) + ' tied ' + tn(g.b) + ' ' + score(g, 'a')) + (x === D.blow && x.margin >= 5 ? '  (blowout)' : x === D.close && x.margin <= 1 ? '  (nail-biter)' : '') + (bothLost(g) ? '  (' + bothLost(g) + ')' : '')); });
    out.push('');
    out.push('Team of the week: ' + tn(D.best[0]) + ' (beat ' + U.pct(strength(w, D.best[0])) + ' of the league category by category)');
    if (D.unlucky && D.unlucky.sl >= 0.5) out.push('Hard luck: ' + tn(D.unlucky.lose) + ' lost with a week that beat ' + U.pct(D.unlucky.sl) + ' of the league');
    if (D.lucky && D.lucky.sw < STOLE) out.push('Stole one: ' + tn(D.lucky.win) + ' won with numbers that beat only ' + U.pct(D.lucky.sw) + ' of the league');
    var lead = D.after.list[0];
    out.push('Standings: ' + tn(lead.t) + ' on top at ' + lead.W + '-' + lead.L + '-' + lead.T + movesTxt(D, ' to ').map(function (x) { return '; ' + x; }).join(''));
    starsTxt.forEach(function (s) { out.push(s); });
    D.trades.forEach(function (tr) { out.push('Trade: ' + tr.teams.map(tn).join(' / ') + ' (' + dealTxt(tr) + ')'); });
    if (X.hot) out.push('Sell-high alert: ' + X.hot.p.n + ' (' + tn(X.hot.p.gm) + '), ' + DP.luckWhy(X.hot));
    if (X.prospect) out.push('Prospect of the week: ' + X.prospect.p.n + (X.prospect.x.owned ? ' (' + tn(X.prospect.p.gm) + ')' : ' (unowned)'));
    if (X.draft) out.push(DP.yr(1) + ' draft riser: ' + X.draft.n + ', #' + X.draft.m.up.then + ' to #' + X.draft.rk + ' on Tankathon');
    if (X.next && X.next.marquee) out.push('Week ' + X.next.n + (X.next.over ? ' (just ended)' : X.next.live ? ' (under way)' : '') + ' best-placed pairing: ' + tn(X.next.marquee.a) + ' (' + U.ord(D.after.by[X.next.marquee.a].rank) + ') vs ' + tn(X.next.marquee.b) + ' (' + U.ord(D.after.by[X.next.marquee.b].rank) + ')');
    out.push('', 'Full recap: ' + ((DP.meta.alerts && DP.meta.alerts.siteUrl) || '') + '#/weekly?w=' + D.n);
    return out.join('\n');
  }
})();
