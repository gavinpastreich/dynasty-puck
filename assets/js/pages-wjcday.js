/* Dynasty Puck HQ - World Juniors, day by day: the card at the top of the World Juniors page ("Yesterday at the World
   Juniors") and its line on the Dashboard. The NHL only gives a running total per player, so the nightly keeps each
   night's totals and publishes the change (data/wjclog.js, DP.wjcLog, from tools/research/wjc_log.py, which explains
   every field). Nothing is asked for or shown until the site was built after the first game, and nothing either when
   the file is missing or broken. After the final the card is a table by fantasy team. Players, countries and owners
   come from DP.wjcRows, so the card can't disagree with the page.
   Test: tools/test/wjcday_check.js (made-up tournament days, the clock moved). */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  var DAY = 864e5, GAME = 3.5 * 36e5;   // a game with overtime and a shootout is over by then (as in wjc_log.py)
  var pl = function (n, one) { return n + ' ' + one + (n === 1 ? '' : 's'); };
  var etDay = function (d) { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); };
  var noon = function (d) { return new Date(d + 'T12:00:00Z'); };
  var next = function (d, k) { return new Date(+noon(d) + k * DAY).toISOString().slice(0, 10); };
  var long = function (d) { return noon(d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }); };
  var short = function (d) { return U.date(noon(d)); };
  // "Dec 26", "Dec 26 and 27", "Dec 31 and Jan 2"
  var dates = function (a) { return a.map(function (d, i) { var s = short(d); return i && d.slice(0, 7) === a[i - 1].slice(0, 7) ? s.replace(/^\D+/, '') : s; }).join(' and '); };

  // ------------------------------------------------------------ the file
  // worth asking for once this copy of the site was built after the first game began: the same nightly writes both
  DP.wjcDue = function () {
    var W = (DP.research || {}).wjc, g = W && (W.games || [])[0]; if (!g || !DP.WJC) return false;
    var t0 = +DP.wjcAt(g);
    return +DP.E.now() > t0 && Date.parse(String((DP.meta || {}).built).slice(0, 16) + ':00Z') > t0;
  };
  // a file cut off or in another shape counts as none
  var obj = function (x) { return !!x && typeof x === 'object' && !Array.isArray(x); };
  var sound = function (L) { return obj(L) && obj(L.now) && obj(L.now.s) && obj(L.now.g) && Array.isArray(L.days) && L.days.every(function (E) { return obj(E) && /^\d{4}-\d\d-\d\d$/.test(E.d) && obj(E.s) && obj(E.g) && obj(E.fix); }); };
  var wait = null, asked = false;
  DP.loadWjcLog = function (done) {
    if (DP.wjcLog || asked) return done(DP.wjcLog || null);
    if (wait) { wait.push(done); return; }
    wait = [done];
    var end = function () { var w = wait || []; wait = null; asked = true; w.forEach(function (f) { f(DP.wjcLog || null); }); };
    var s = document.createElement('script');
    s.src = 'data/wjclog.js?v=' + encodeURIComponent((DP.meta && DP.meta.built) || '');
    s.onload = end; s.onerror = end;
    document.head.appendChild(s);
  };

  // ------------------------------------------------------------ what there is to show
  // null until the file is loaded and has a line in it. d = the day to show: a date, 'all', or nothing = the newest
  DP.wjcDay = function (d) {
    if (!sound(DP.wjcLog) || !DP.wjcRows || !DP.WJC) return null;
    var L = DP.wjcLog, R = DP.wjcRows(), W = R && R.W;
    if (!W || !(W.games || []).length || L.start !== W.start) return null;
    var now = DP.E.now(), games = W.games.concat(W.playoffs || []).slice().sort(function (a, b) { return DP.wjcAt(a) - DP.wjcAt(b); });
    if (now < DP.wjcAt(games[0])) return null;
    var today = etDay(now), by = {};
    R.rows.forEach(function (r) { if (r.p.nhl) by[r.p.nhl] = r; });
    var over = now >= +DP.wjcAt(games[games.length - 1]) + GAME;
    var one = function (k, id, x) {
      var r = by[id], t = L.now[k][id]; if (!r || !x || !Array.isArray(x.l)) return null;
      return { r: r, p: r.p, gm: r.p.gm || null, nat: r.nat, G: k === 'g', l: x.l, tot: Array.isArray(t) ? t.slice(1) : null, on: x.on || null, from: x.from || null, x: !!x.x };
    };
    var list = function (E) {
      return ['s', 'g'].reduce(function (a, k) { return a.concat(Object.keys(E[k] || {}).map(function (id) { return one(k, id, E[k][id]); })); }, []).filter(Boolean).sort(best);
    };
    var days = L.days.filter(function (E) { return Object.keys(E.s).length + Object.keys(E.g).length; });
    if (!days.length) return null;
    var newest = days[days.length - 1], E = days.filter(function (x) { return x.d === d; })[0] || newest;
    // the day it's about: usually the entry's, but when every line in it came in late, the day they were played
    var late = function (rows) { return rows.length && rows.every(function (x) { return x.on && x.on.length === 1 && x.on[0] === rows[0].on[0]; }) ? rows[0].on[0] : null; };
    var rows = list(E), on = late(rows), upto = late(list(newest)) || newest.d;
    var gdays = games.map(function (g) { return g.d; }).filter(function (x, i, A) { return A.indexOf(x) === i; });
    return {
      W: W, R: R, L: L, today: today, over: over, all: d === 'all' || (!d && over), days: days, E: E, newest: E === newest, rows: rows,
      day: on || E.d, from: E.from && !on ? E.from : null, full: E.full,
      fix: ['s', 'g'].reduce(function (a, k) { return a.concat(Object.keys(E.fix).filter(function (id) { return L.now[k][id] && by[id]; }).map(function (id) { return { p: by[id].p, r: by[id], G: k === 'g', l: E.fix[id].l || [] }; })); }, []),
      // days with games since the last reading, or whose reading had nothing in it yet: their lines are still to come
      missing: gdays.filter(function (x) { return x < today && x > upto; }),
      tonight: games.filter(function (g) { return g.d === today; }), next: games.filter(function (g) { return g.d > today; })[0] || null, one: one
    };
  };
  // the best first: points, then goals, then fewer games; goalies after the skaters, by wins, shutouts and share of shots stopped
  function best(a, b) {
    if (a.G !== b.G) return a.G ? 1 : -1;
    if (a.G) return b.l[1] - a.l[1] || b.l[5] - a.l[5] || svp(b.l) - svp(a.l);
    return b.l[3] - a.l[3] || b.l[1] - a.l[1] || (b.l[5] || 0) - (a.l[5] || 0) || a.l[4] - b.l[4];
  }
  var svp = function (l) { return l[4] ? 1 - l[3] / l[4] : 0; };
  var good = function (x) { return !x.x && (x.G ? x.l[1] > 0 || x.l[5] > 0 : x.l[3] > 0); };

  // ------------------------------------------------------------ a line in words
  // skaters [gp, g, a, points, PIM, +/-], goalies [gp, w, l, goals against, shots against, shutouts, minutes]
  var dayText = function (x) {
    var l = x.l, n = l[0] > 1 ? l[0] + ' games: ' : '';
    if (x.x) return 'played, line unclear';
    if (x.G) {
      var res = l[0] > 1 ? [l[1] ? pl(l[1], 'win') : '', l[2] ? l[2] + (l[2] === 1 ? ' loss' : ' losses') : ''].filter(Boolean).join(', ') : l[1] ? 'win' : l[2] ? 'loss' : '';
      var sv = l[3] === null || l[4] === null ? '' : pl(l[4] - l[3], 'save') + ' on ' + pl(l[4], 'shot');
      return n + [res, l[5] ? (l[5] > 1 ? l[5] + ' shutouts' : 'shutout') : '', sv, l[6] !== null && l[6] < 40 * l[0] ? Math.round(l[6]) + ' min' : ''].filter(Boolean).join(', ');
    }
    return n + ([l[1] ? l[1] + ' G' : '', l[2] ? l[2] + ' A' : ''].filter(Boolean).join(', ') || 'no points') + (l[4] ? ', ' + l[4] + ' PIM' : '');
  };
  var tip = function (x) { return x.x ? 'The NHL also corrected an earlier game that night, so only the total is sure' : !x.G && x.l[5] !== null ? 'Plus-minus ' + U.sgn(x.l[5], 0) : ''; };
  var sv3 = function (v) { return U.fmt(v, 3).replace(/^0/, ''); };
  var totText = function (x) {
    var t = x.tot; if (!t) return '';
    return x.G ? t[0] + ' GP, ' + t[1] + '-' + t[2] + (t[4] ? ', ' + sv3(svp(t)) : '') : t[0] + ' GP, ' + t[1] + '-' + t[2] + '-' + t[3];
  };
  // when the line isn't simply the day's: the date it is from, as far as the schedule settles it
  var when = function (x, D) {
    if (x.on) return x.on.length === 1 && x.on[0] === D.day ? '' : dates(x.on);
    if (x.from) return short(x.from) + ' to ' + short(D.E.d);
    return D.from ? short(D.E.d) : '';
  };
  var flag = function (c) { return DP.WJC.flag[c] || ''; }, nation = function (c) { return DP.WJC.nation[c] || c || ''; };
  var link = function (r) { return r.r ? '<a class="plink" href="' + U.hash('radar', null, { p: r.r.key }) + '">' + esc(r.p.n) + '</a>' : ui.plink(r.p); };

  // ------------------------------------------------------------ the card
  // one player: who and what he did; under it his owner and country, and the total
  function li(x, D, me) {
    var w = when(x, D), t = tip(x), own = me && x.gm === me, c = x.nat === 'USA' ? 'USA' : nation(x.nat);
    return '<li' + (own ? ' class="wjd-me"' : '') + '><span class="wjd-w"><span class="wjd-n">' + flag(x.nat) + ' ' + link(x.r) + '</span><span class="small muted">' + (own ? '' : (x.gm ? U.teamBadge(x.gm, 'sm') + ' ' + esc(U.teamName(x.gm)) : x.p.notInFantrax ? 'not in Fantrax yet' : 'unowned') + ' · ') + esc(c) + '</span></span>' +
      '<span class="wjd-l"' + (t ? ' title="' + esc(t) + '"' : '') + '><b>' + esc(dayText(x)) + '</b><span class="small muted">' + (w ? esc(w) + ' · ' : '') + '<span class="nw">' + (x.tot && x.tot[0] === x.l[0] ? 'first game' + (x.l[0] > 1 ? 's' : '') : 'total ' + esc(totText(x))) + '</span></span></span></li>';
  }
  var ul = function (rows, D, me) { return '<ul class="list-plain wjd">' + rows.map(function (x) { return li(x, D, me); }).join('') + '</ul>'; };
  function title(D) {
    if (D.all) return D.over ? 'How our prospects did' : 'Our prospects so far';
    if (D.day === D.today) return 'Today so far at the World Juniors';
    if (D.from) return dates([D.from, D.E.d]).replace(' and ', next(D.from, 1) === D.E.d ? ' and ' : ' to ') + ' at the World Juniors';
    return (D.day === next(D.today, -1) ? 'Yesterday' : long(D.day).replace(/,.*/, '')) + ' at the World Juniors';
  }
  function sub(D) {
    var s = [];
    if (!D.all) {
      if (D.from) s.push('A night\'s update was missed, so these lines cover more than one day. The date is next to each player where the schedule tells.');
      if (!D.full && D.day !== D.today) s.push('Read before the late games were over.');
    }
    if (D.missing.length) s.push('The lines from ' + dates(D.missing.slice(-2)) + ' aren\'t in yet: they come with the next update.');
    return s.join(' ');
  }
  // a game today: when, who plays, and which league prospects are named to those teams (yours by name)
  DP.wjcSides = function (g, D, me) {
    var R = D.W.rosters || {}, inIt = D.R.rows.filter(function (r) { return r.owned && (r.nat === g.a || r.nat === g.b) && (R[r.nat] ? r.named === r.nat : !r.nhl); });
    return { mine: inIt.filter(function (r) { return me && r.p.gm === me; }), other: inIt.filter(function (r) { return !me || r.p.gm !== me; }) };
  };
  // both countries, with the score once it's known (g.s = [a's goals, b's], g.x = 'OT' or 'SO', read from NHL.com each night)
  var side = function (c, won) { return '<span class="nw">' + flag(c) + ' ' + (won ? '<b>' : '') + esc(nation(c)) + (won ? '</b>' : '') + '</span>'; };
  var pair = function (g) {
    if (!g.s) return side(g.a) + ' vs ' + side(g.b);
    return side(g.a, g.s[0] > g.s[1]) + ' <span class="nw num wjd-r"><b>' + g.s[0] + '–' + g.s[1] + '</b></span> ' + side(g.b, g.s[1] > g.s[0]) + (g.x ? ' <span class="small muted">(' + esc(g.x) + ')</span>' : '');
  };
  var versus = function (g, plain) { return g.a && g.b ? (plain ? nation(g.a) + ' vs ' + nation(g.b) : pair(g)) : plain ? g.g : esc(g.g); };
  // "Canada 7, Czechia 5 (OT)": the winner first
  var ended = function (g) { var w = g.s[0] > g.s[1] ? 0 : 1, c = [g.a, g.b]; return nation(c[w]) + ' ' + g.s[w] + ', ' + nation(c[1 - w]) + ' ' + g.s[1 - w] + (g.x ? ' (' + g.x + ')' : ''); };
  // the day's scores, as far as they're known (a missed night: all the days the lines cover)
  var scores = function (D) { var lo = D.from || D.day; return D.all ? [] : D.W.games.concat(D.W.playoffs || []).filter(function (g) { return g.s && g.d >= lo && g.d <= D.day; }).sort(function (a, b) { return DP.wjcAt(a) - DP.wjcAt(b); }); };
  function games(D, me) {
    if (!D.tonight.length) return D.next ? '<p class="small muted" style="margin-bottom:0">No games today. Next: ' + esc(versus(D.next, 1)) + ', ' + esc(long(D.next.d)) + ', ' + esc(DP.wjcTime(D.next)) + '.</p>' : '';
    var now = DP.E.now();
    return '<h3>Today\'s games</h3><ul class="list-plain wjd-g">' + D.tonight.map(function (g) {
      var S = g.a && g.b ? DP.wjcSides(g, D, me) : null, st = now - DP.wjcAt(g), who = '';
      if (S && S.mine.length) who = '<b>Yours:</b> ' + S.mine.map(function (r) { return esc(DP.wjcShort(r)); }).join(', ') + (S.other.length ? ' · ' + S.other.length + ' more from the league' : '');
      else if (S && S.other.length) who = pl(S.other.length, 'prospect') + ' from the league';
      return '<li' + (S && S.mine.length ? ' class="wjd-me"' : '') + '><span class="small muted nw wjd-t">' + esc(DP.wjcTime(g)) + '</span><span class="wjd-w"><span>' + versus(g) + (g.s ? '' : st >= 0 ? (st < GAME - 36e5 ? ' <span class="badge good">on now</span>' : ' <span class="small muted">played</span>') : '') + '</span>' + (who ? '<span class="small muted">' + who + '</span>' : '') + '</span></li>';
    }).join('') + '</ul>' + (D.tonight.some(function (g) { return !g.a; }) ? '<p class="small muted" style="margin-bottom:0">The pairings aren\'t on this page yet.</p>' : '');
  }
  // yours with no line that day: his country was off, or it played and he has none
  function rest(D, me) {
    var on = {}, got = {}, lo = D.from || D.day;
    D.W.games.concat(D.W.playoffs || []).forEach(function (g) { if (g.d >= lo && g.d <= D.day) { if (g.a) on[g.a] = on[g.b] = 1; else on._ = 1; } });
    D.rows.forEach(function (x) { got[x.p.id] = 1; });
    if (on._ || D.day === D.today) return '';   // a playoff day without pairings, or a day still being played: nobody knows
    var mine = D.R.rows.filter(function (r) { return r.p.gm === me && r.named && !got[r.p.id]; }), nm = function (a) { return a.map(DP.wjcShort).map(esc).join(', '); };
    var off = mine.filter(function (r) { return !on[r.nat]; }), none = mine.filter(function (r) { return on[r.nat]; });
    return none.length + off.length ? '<p class="small muted">' + [none.length ? 'No line for ' + nm(none) + '.' : '', off.length ? 'Day off: ' + nm(off) + '.' : ''].filter(Boolean).join(' ') + '</p>' : '';
  }
  // the whole tournament (or so far) by fantasy team
  DP.wjcTeams = function (D) {
    var T = {};
    ['s', 'g'].forEach(function (k) {
      Object.keys(D.L.now[k]).forEach(function (id) {
        var t = D.L.now[k][id], x = Array.isArray(t) ? D.one(k, id, { l: t.slice(1) }) : null; if (!x || !x.gm) return;
        var o = T[x.gm] || (T[x.gm] = { t: x.gm, n: 0, gp: 0, g: 0, a: 0, pts: 0, w: 0, gk: 0, ps: [] });
        o.n++; o.gp += t[1]; o.ps.push(x);
        if (x.G) { o.gk++; o.w += t[2]; } else { o.g += t[2]; o.a += t[3]; o.pts += t[4]; }
      });
    });
    return Object.keys(T).map(function (k) { T[k].ps.sort(best); return T[k]; }).sort(function (a, b) { return b.pts - a.pts || b.w - a.w || b.g - a.g || a.gp - b.gp; });
  };
  function teams(D, me) {
    var T = DP.wjcTeams(D), none = DP.E.teams.filter(function (t) { return !T.some(function (o) { return o.t === t; }); });
    if (!T.length) return '<p class="muted">No league prospect has a line yet.</p>';
    return '<div class="tbl-wrap" tabindex="0" role="region" aria-label="World Juniors by fantasy team"><table class="t wjd-tb"><thead><tr><th>Team</th><th class="num">Points</th><th class="num">G</th><th class="num">A</th><th class="num" title="Wins by the team\'s goalies">Goalie wins</th><th class="num">Players</th><th class="num">GP</th><th>Best</th></tr></thead><tbody>' +
      T.map(function (o) {
        return '<tr' + (o.t === me ? ' class="mine"' : '') + '><td>' + U.teamChip(o.t, { link: 1 }) + '</td><td class="num"><b>' + o.pts + '</b></td><td class="num">' + o.g + '</td><td class="num">' + o.a + '</td><td class="num">' + (o.gk ? o.w : '–') + '</td><td class="num">' + o.n + '</td><td class="num">' + o.gp + '</td>' +
          '<td class="nw">' + o.ps.slice(0, 1).map(function (x) { return flag(x.nat) + ' ' + link(x.r) + ' <span class="small muted">' + esc(totText(x)) + '</span>'; }).join('') + '</td></tr>';
      }).join('') + '</tbody></table></div>' + (none.length ? '<p class="small muted">No prospect with a game: ' + none.map(function (t) { return esc(U.teamName(t)); }).join(', ') + '.</p>' : '');
  }
  var fixText = function (x) {
    var nm = x.G ? [['game'], ['win'], ['loss', 'losses'], ['goal against', 'goals against'], ['shot against', 'shots against'], ['shutout']] : [['game'], ['goal'], ['assist'], null, ['PIM', 'PIM']];
    return nm.map(function (k, i) { return k && x.l[i] ? U.sgn(x.l[i], 0) + ' ' + (Math.abs(x.l[i]) === 1 ? k[0] : k[1] || k[0] + 's') : ''; }).filter(Boolean).join(', ');
  };
  var MINE = 12, TOP = 6;
  function body(D, me) {
    if (D.all) return teams(D, me) + (D.over ? '' : games(D, me));
    var mine = me ? D.rows.filter(function (x) { return x.gm === me; }) : [], oth = D.rows.filter(function (x) { return x.gm && x.gm !== me; }), top = [], h = '';
    // the league's best: skaters with points, then up to two goalies who won
    top = oth.filter(function (x) { return !x.G && good(x); }).slice(0, TOP).concat(oth.filter(function (x) { return x.G && good(x); }).slice(0, 2));
    var more = oth.filter(function (x) { return top.indexOf(x) < 0; }), free = D.rows.filter(function (x) { return !x.gm && good(x); }).slice(0, 3);
    if (me) h += '<div class="wjd-a"><h3>Your prospects</h3>' + (mine.length ? ul(mine.slice(0, MINE), D, me) : '<p class="muted">None of yours has a line from ' + (D.from ? 'these days' : 'this day') + '.</p>') + rest(D, me) + '</div>';
    h += '<div class="wjd-b">';
    if (top.length) h += '<h3>' + (me ? 'Best of the other teams' : 'The league\'s best') + '</h3>' + ul(top, D, me);
    if (free.length) h += '<h3>Best of the unowned</h3>' + ul(free, D, me);
    if (more.length) h += '<details><summary class="small">' + (top.length ? pl(more.length, 'more league prospect') + ' played' : pl(more.length, 'league prospect') + ' played, none with a point') + '</summary>' + ul(more, D, me) + '</details>';
    if (D.fix.length) {
      var fx = D.fix.filter(function (x) { return x.p.gm && fixText(x); });
      if (fx.length) h += '<p class="small muted">Corrected by the NHL since: ' + fx.map(function (x) { return esc(x.p.n) + ' (' + esc(fixText(x)) + ')'; }).join(', ') + '.</p>';
    }
    var g = D.newest ? games(D, me) : '';
    return '<div class="wjd-2">' + h + '</div>' + (g ? '<div class="wjd-c2">' + g + '</div>' : '') + '</div>';
  }

  // ------------------------------------------------------------ for the group chat: the whole league, nobody's in front
  function share(D) {
    var url = ((DP.meta.alerts || {}).siteUrl || '') + '#/wjc', head = 'World Juniors, ' + (D.all ? (D.over ? 'how our prospects did' : 'our prospects so far') : D.from ? dates([D.from, D.E.d]) : D.day === D.today ? long(D.day) + ' so far' : long(D.day));
    if (D.all) {
      var T = DP.wjcTeams(D), tx = function (o) { return pl(o.pts, 'point') + (o.w ? ', ' + pl(o.w, 'goalie win') : ''); };
      return { head: head, url: url, lines: T.map(function (o, i) { return (i + 1) + '. ' + U.teamName(o.t) + ': ' + tx(o) + ' (' + pl(o.n, 'player') + ', best ' + o.ps[0].p.n + ' ' + totText(o.ps[0]).replace(/^\d+ GP, /, '') + ')'; }),
        rows: T.map(function (o) { return { kind: 'team', t: o.t, text: U.teamName(o.t) + ' · ' + o.ps[0].p.n + ' ' + totText(o.ps[0]).replace(/^\d+ GP, /, ''), right: tx(o).replace(/, .*/, '') }; }) };
    }
    var own = D.rows.filter(function (x) { return x.gm && good(x); }), top = own.filter(function (x) { return !x.G; }).slice(0, 10).concat(own.filter(function (x) { return x.G; }).slice(0, 4));
    var n = D.rows.filter(function (x) { return x.gm; }).length - top.length;
    return { head: head, url: url,
      lines: scores(D).map(ended).concat(scores(D).length ? [''] : []).concat(top.map(function (x) { return (flag(x.nat) + ' ' + x.p.n + ' (' + U.teamName(x.gm) + '): ' + dayText(x) + (x.tot && x.tot[0] > x.l[0] ? ', total ' + totText(x) : '')).trim(); })).concat(top.length ? [] : ['No points for league prospects.'], n > 0 ? [n + ' more played.'] : []),
      rows: top.map(function (x) { return { kind: 'team', t: x.gm, text: x.p.n + ' (' + nation(x.nat) + ')', right: dayText(x).replace(/ on \d+ shots?/, '') }; }).concat(n > 0 ? [{ kind: 'text', text: n + ' more league prospects played.', muted: true }] : []) };
  }
  DP.wjcShare = share;

  // the card, drawn into `box`; d = the day chosen in the list (nothing = the newest, or the table once it's over)
  DP.wjcCard = function (box, d) {
    var D = DP.wjcDay(d), me = DP.state.team;
    if (!D) { box.innerHTML = ''; return; }
    var h = '<section class="card wjd-c" aria-labelledby="wjd-t"><h2 id="wjd-t">' + esc(title(D)) + '</h2>', s = sub(D);
    if (s) h += '<p class="hint">' + esc(s) + '</p>';
    var sc = scores(D), P = D.W.playoffs || [], fin = P.filter(function (g) { return /^Champ/.test(g.g) && g.s; })[0];
    if (D.all && fin) h += '<p>' + [fin].concat(P.filter(function (g) { return /^Third/.test(g.g) && g.s; })).map(function (g) { return '<span class="muted">' + (g === fin ? 'Final' : 'Bronze') + '</span> ' + pair(g); }).join(' <span class="muted">·</span> ') + '</p>';
    var sel = D.all ? 'all' : D.E.d;
    h += '<div class="controls"><label>Day <select id="wjd-d">' + (D.over ? '<option value="all"' + (D.all ? ' selected' : '') + '>Whole tournament</option>' : '') +
      D.days.slice().reverse().map(function (E) { return '<option value="' + E.d + '"' + (sel === E.d ? ' selected' : '') + '>' + esc(E.from ? dates([E.from, E.d]).replace(' and ', next(E.from, 1) === E.d ? ' and ' : ' to ') : long(E.d)) + '</option>'; }).join('') +
      (D.over ? '' : '<option value="all"' + (D.all ? ' selected' : '') + '>All days so far</option>') + '</select></label>' +
      '<button type="button" class="btn sm" id="wjd-copy">📋 Copy for the chat</button>' + (DP.shareCard ? '<button type="button" class="btn sm" id="wjd-img">🖼️ Share as image</button>' : '') + '</div>';
    if (sc.length) h += '<ul class="wjd-s small" aria-label="Scores">' + sc.map(function (g) { return '<li>' + pair(g) + '</li>'; }).join('') + '</ul>';
    box.innerHTML = h + body(D, me) + '<details class="wjd-src"><summary class="small">Where these lines come from</summary><p class="small muted">The NHL\'s player pages, read each night: they give a total for the tournament, and a day\'s line is what the total gained since the night before. Skaters\' totals are goals-assists-points; goalies\' are wins-losses and save percentage. Game times are Eastern.</p></details></section>';
    var q = function (id) { return U.qs('#' + id, box); };
    if (q('wjd-d')) q('wjd-d').addEventListener('change', function (e) { DP.wjcCard(box, e.target.value); q('wjd-d').focus(); });
    if (q('wjd-copy')) q('wjd-copy').addEventListener('click', function () { var S = share(D); U.copy([S.head].concat(S.lines, [S.url]).join('\n'), 'Copied for the group chat'); });
    if (q('wjd-img')) q('wjd-img').addEventListener('click', function () { var S = share(D); DP.shareCard({ title: 'World Juniors', sub: S.head.replace('World Juniors, ', '').replace(/^./, function (c) { return c.toUpperCase(); }), rows: S.rows, foot: S.url }, 'dynasty-puck-world-juniors-' + (D.all ? 'teams' : D.day) + '.png'); });
  };
  // the page's slot (pages-season.js): filled when the file is there. One odd line in it must not cost the rest of the page
  DP.wjcDraw = function (box) {
    if (!box || !DP.wjcDue()) return;
    DP.loadWjcLog(function () {
      try { DP.wjcCard(box); } catch (e) { box.innerHTML = ''; if (window.console) console.warn('World Juniors card: ' + e.message); }
    });
  };

  // ------------------------------------------------------------ the line on the Dashboard
  // your prospects' last games and the league's best, from the first game to the day after the final; '' = nothing to add
  DP.wjcNews = function (me) {
    var D = DP.wjcDay(); if (!D || !me) return '';
    var nm = function (x) { return esc(DP.wjcShort(x.r)) + ' ' + flag(x.nat); };
    if (D.over) {
      var T = DP.wjcTeams(D), o = T.filter(function (y) { return y.t === me; })[0]; if (!o) return '';
      var place = T.indexOf(o) + 1;
      return 'The World Juniors are over. Your prospects: ' + pl(o.pts, 'point') + (o.gk ? ' and ' + pl(o.w, 'goalie win') : '') + ' (' + U.ord(place) + ' in the league), best ' + nm(o.ps[0]) + ' ' + esc(totText(o.ps[0]));
    }
    // only the newest news: yesterday's lines, or today's so far (after a day off there's nothing to say)
    if (D.missing.length || (D.day !== D.today && D.E.d !== next(D.today, -1))) return '';
    var mine = D.rows.filter(function (x) { return x.gm === me; }), top = D.rows.filter(function (x) { return x.gm && x.gm !== me && good(x); })[0];
    if (!mine.length && !top) return '';
    var say = function (x) { return nm(x) + ' ' + esc(dayText(x)); };   // (the totals are a tap away)
    // yours: the ones with a point or a win by name
    var up = mine.filter(good), skq = mine.every(function (x) { return good(x) || !x.G; });
    var ours = !mine.length ? 'no line for yours' : !up.length ? (mine.length === 1 ? say(mine[0]) : mine.length + ' of yours played, ' + (skq ? 'no points' : 'no points or wins')) :
      up.slice(0, 3).map(say).join(' · ') + (up.length > 3 ? ' and ' + (up.length - 3) + ' more with ' + (up.slice(3).some(function (x) { return x.G; }) ? 'a point or a win' : 'a point') : '');
    return 'World Juniors ' + (D.day === D.today ? 'today so far' : D.from ? dates([D.from, D.E.d]) : D.day === next(D.today, -1) ? 'yesterday' : short(D.day)) + ': ' + ours +
      (top ? '. Best of the others: ' + say(top) + ' for ' + esc(U.teamName(top.gm)) : '');
  };
  // put in the Dashboard's to-do list, above today's games for your prospects (DP.wjcTodo), for a manager with somebody
  // at the tournament; until the second day after the final
  DP.wjcHome = function (el, me) {
    var ul = me && U.qs('.yw-todo', el); if (!ul || !DP.wjcDue() || DP.E.now() - new Date(DP.research.wjc.end + 'T00:00:00-05:00') > 2 * DAY) return;
    DP.loadWjcLog(function () {
      try {
        var D = DP.wjcDay(); if (!D || !D.R.rows.some(function (r) { return r.p.gm === me && (r.named || r.out || DP.wjcLine(r.p)); })) return;
        var s = DP.wjcNews(me), li = document.createElement('li'), at = U.qs('a[href="#/wjc"]', ul); if (!s) return;
        li.innerHTML = '<a href="#/wjc"><span class="ic" aria-hidden="true">🌍</span><span>' + s + '</span></a>';
        ul.insertBefore(li, at ? at.parentNode : null);
      } catch (e) { if (window.console) console.warn('World Juniors line: ' + e.message); }
    });
  };
})();
