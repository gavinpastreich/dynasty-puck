/* Dynasty Puck HQ - "Potential fantasy app replacement": league home, my team (lineup editor), matchup, players
 * (adds, claims, drops) and standings & schedule. Shared state and rules live in fx-core.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var FX = DP.FX;
  // cap money as exact as it is (one to three decimals: $104.0M, $98.75M, $4.025M), so payroll + dead + space add up
  // to the cap on screen (tenth usability test: rounded to tenths they were off by $0.1M)
  function mc(v) { var d = 1; while (d < 3 && Math.abs(v * Math.pow(10, d) - Math.round(v * Math.pow(10, d))) > 1e-6) d++; return U.m(v, d); }
  var CK = ['PtD', 'G', 'A', 'GA2', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor', 'W', 'GAA', 'SV', 'SHO'];
  function fmtCat(c, v) {
    if (v === null || v === undefined || isNaN(v)) return '–';
    if (c === 12) return v.toFixed(2);
    if (c === 13) return U.rate(v);
    if (c === 10) return U.fmt(Math.round(v), 0);
    return U.fmt(v, Math.abs(v) < 10 && v % 1 ? 1 : 0);
  }
  // this week's matchups with live / final scores
  function weekGames(n) { return DP.meta.h2h.filter(function (g) { return g[0] === n; }); }
  function liveFor(a, b, n) {
    var sc = DP.league.score;
    if (sc && sc.week === n && sc.teams && sc.teams[a] && sc.teams[b]) {
      var o = DP.liveOdds(a, b); if (!o) return null;
      var s = DP.E.liveScore(o);
      return { live: !sc.final, final: !!sc.final, sa: s[0], sb: s[1], st: s[2], pa: o.win, pb: o.loss, o: o };
    }
    var H = DP.E.history(), w = H && H.weeks ? H.weeks.filter(function (x) { return x.n === n; })[0] : null;
    if (w && w.games) {
      var g = w.games.filter(function (x) { return (x.a === a && x.b === b) || (x.a === b && x.b === a); })[0];
      if (g) { var fl = g.a === a; return { final: true, sa: fl ? g.sa.W : g.sb.W, sb: fl ? g.sb.W : g.sa.W, st: g.sa.T, r: fl ? g.r : g.r.map(function (x) { return x === 1 ? -1 : x === -1 ? 1 : x; }), w: w, g: g }; }
    }
    return null;
  }
  function projFor(a, b, wi) {
    var E = DP.E, A = FX.teamWeek(a, wi), B = FX.teamWeek(b, wi), pr = E.matchupProbs(A, B);
    var ea = E.sum(pr.map(function (x) { return x.w + x.t / 2; }));
    return { pr: pr, ea: ea, A: A, B: B };
  }
  function scoreLine(a, b, n) {
    var L = liveFor(a, b, n), tag;
    if (L) tag = L.final ? '<span class="badge">Final</span>' : '<span class="badge bad">Live</span>';
    else tag = '<span class="badge info">Projected</span>';
    var sa, sb, pa;
    if (L) { sa = L.sa; sb = L.sb; pa = L.pa; }
    else { var P = projFor(a, b, n - 1); sa = U.fmt(P.ea, 1); sb = U.fmt(15 - P.ea, 1); }
    return { L: L, tag: tag, sa: sa, sb: sb, pa: pa };
  }
  function matchCard(a, b, n, me) {
    var s = scoreLine(a, b, n), lead = +s.sa > +s.sb ? 'a' : +s.sb > +s.sa ? 'b' : '';
    var bar = s.pa !== undefined && s.pa !== null ? '<div class="fxwp" title="Chance to win the matchup (live simulation)"><span style="width:' + Math.round(s.pa * 100) + '%;background:' + U.teamColor(a) + '"></span><span style="width:' + Math.round((s.L.pb || 0) * 100) + '%;background:' + U.teamColor(b) + '"></span></div>' : '';
    return '<a class="fxmatch' + (me && (a === me || b === me) ? ' mine' : '') + '" href="' + U.hash('app-match', null, { w: n, t: a }) + '">' +
      '<span class="fxm-t ' + (lead === 'a' ? 'lead' : '') + '">' + U.teamBadge(a, 'sm') + '<span>' + esc(U.teamName(a)) + '</span><b>' + s.sa + '</b></span>' +
      '<span class="fxm-t ' + (lead === 'b' ? 'lead' : '') + '">' + U.teamBadge(b, 'sm') + '<span>' + esc(U.teamName(b)) + '</span><b>' + s.sb + '</b></span>' +
      '<span class="fxm-s">' + s.tag + (s.L && s.L.st ? ' <span class="faint small">' + s.L.st + ' tied</span>' : '') + (s.pa !== undefined && s.pa !== null && !s.L.final ? ' <span class="small muted">' + U.pct(s.pa, 0) + ' / ' + U.pct(s.L.pb, 0) + '</span>' : '') + '</span>' + bar + '</a>';
  }

  // ================================================================== League home
  DP.pages.app = {
    title: 'League home · app prototype',
    render: function (el) {
      var E = DP.E, s = FX.st(), me = FX.me(), wk = FX.week(), n = wk.cur + 1, sc = DP.league.score;
      if (sc && sc.week) n = sc.week;
      var h = FX.head('🏟️ League home', 'What a league app for Dynasty Puck could look like: matchups, standings, moves and the message board up front; lineups, trades, the auction and the prospect draft one tap away. Built on the real league\'s data.');
      // first visit: where to start (the Rulebook is far along the tab row); hidden once closed, on this device
      var hideNew = false; try { hideNew = !!U.store.get('fxnewhere', false); } catch (e) { /* storage off */ }
      if (!hideNew) h += '<div class="callout info fxnewhere" id="fxnew"><b>New here?</b> Three places to start: <a href="#/app-team">My team</a> (your lineup, cap and contracts), <a href="#/app-players">Players</a> (free agents, waivers and your watch list) and the <a href="#/app-rules">Rulebook</a> (the league\'s rules and the words the app uses). ' + (FX.shared() ? 'This is the shared league: every manager sees the same moves (Fantrax isn\'t changed).' : 'Nothing here changes the real league on Fantrax: it\'s a practice copy on this device.') + ' <button class="btn sm ghost" type="button" id="fxnew-x" aria-label="Hide the New here? tips">Got it</button></div>';
      h += annBox();
      h += '<div class="grid g2 fxtop"><div class="card"><h2>📺 Week ' + n + ' matchups</h2><div class="hint">' + esc(fmtRange(n)) + (FX.weekNote(n - 1) ? ' (' + esc(FX.weekNote(n - 1)) + ')' : '') + '. Live = categories each team leads right now; the bar is the chance to win the week (live simulation).</div><div class="fxmatches">' +
        weekGames(n).map(function (g) { return matchCard(g[1], g[2], n, me); }).join('') + '</div></div>';
      // on a phone the to-do list comes before the week's matchup cards (it was two screens down)
      h += '<div class="fxtodo-col"><div class="card fxtodo"><h2>✅ ' + (me ? 'Your to-do list' : 'Get started') + '</h2>' + todo(me) + '</div>' + FX.tonightHtml(me, n) + '</div></div>';
      h += '<div class="grid g2" style="margin-top:14px"><div class="card"><h2>📊 Standings</h2><div id="fxh-st"></div><p class="small"><a href="#/app-league">Full standings, schedule and playoff picture →</a> · ' + (FX.st().season ? FX.sb('🏆 In your sandbox season ', '🏆 In the commissioner\'s played-out season ') + esc(U.teamName(FX.st().season.champ)) + ' won the title: <a href="#/app-season">see it →</a>' : '<a href="#/app-season">Play out the rest of the season →</a>') + '</p></div>';
      h += '<div class="card"><h2>🧾 Latest moves</h2>' + movesList(12) + '<p class="small"><a href="#/app-trades">Trades →</a> · <a href="#/app-players">Free agents →</a></p></div></div>';
      h += '<div class="card" style="margin-top:14px" id="fxboard"><h2>💬 Message board</h2>' + board(me) + '</div>';
      h += FX.sandboxNote();
      el.innerHTML = h; FX.wire(el); wireAnn(el);
      standingsTable(U.qs('#fxh-st', el), true);
      wireBoard(el, me);
      var nx = U.qs('#fxnew-x', el); if (nx) nx.addEventListener('click', function () { try { U.store.set('fxnewhere', 1); } catch (e) { /* storage off */ } var c = U.qs('#fxnew', el); if (c) c.remove(); var h1 = U.qs('h1', el); if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus(); } });
      U.qsa('[data-todo-opt]', el).forEach(function (b) { b.addEventListener('click', function () { var wi0 = wk.lock !== null ? wk.lock : wk.cur, g = FX.lineupGain(me, wi0), c = FX.optimize(me, wi0); FX.toast(c ? 'Lineup optimized' + (FX.optWords(g) ? '. ' + FX.optWords(g) : ': ' + c + ' change' + (c > 1 ? 's' : '') + ' on the bench') : 'Your lineup was already the best one', null, null, 6000); DP.render(); }); });
    }
  };
  // Tonight in the NHL: the game day in the live feed (scores and clock) and, once that day is over, today's games
  // from the schedule, each with the starters of the two teams in the viewer's matchup who play in it
  FX.tonightHtml = function (me, n) {
    var E = DP.E, sc = DP.league.score, nyc = function (d) { return d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' }); };
    var today = nyc(new Date()), days = [];
    var live = sc && sc.live && sc.live.date && sc.live.games && sc.live.games.length ? sc.live : null;
    if (live) days.push({ d: live.date, games: live.games });
    if (!live || live.date < today || live.games.every(function (g) { return g.st === 'final'; })) {
      // the next day on the schedule from today (or tomorrow, once today's games in the feed are all final)
      var d0 = E.dayIndex(today) + (live && live.date === today ? 1 : 0), byDay = {};
      Object.keys(DP.nhl.sched).forEach(function (t) { DP.nhl.sched[t].forEach(function (r) { if (r[2] && r[0] >= d0 && r[0] <= d0 + 6) (byDay[r[0]] = byDay[r[0]] || []).push({ a: r[1], h: t, st: 'sched' }); }); });
      var nd = Object.keys(byDay).map(Number).sort(function (a, b) { return a - b; })[0];
      if (nd !== undefined) { var iso = new Date(E.seasonStart + nd * 864e5).toISOString().slice(0, 10); if (!live || iso !== live.date) days.push({ d: iso, games: byDay[nd] }); }
    }
    if (!days.length) return '';
    var opp = null; (DP.meta.h2h || []).forEach(function (g) { if (me && g[0] === n && (g[1] === me || g[2] === me)) opp = g[1] === me ? g[2] : g[1]; });
    var starters = function (t) {
      if (!t) return [];
      var ids = sc && sc.week === n && sc.teams && sc.teams[t] && sc.teams[t].active && sc.teams[t].active.length ? sc.teams[t].active : Object.keys(FX.activeIds(t));
      return ids.map(function (id) { return E.byId[id]; }).filter(Boolean);
    };
    var A = starters(me), B = starters(opp);
    var label = function (d) { return d === today ? 'Today' : d < today ? (E.dayIndex(today) - E.dayIndex(d) === 1 ? 'Last night' : '') : 'Next game day'; };
    var date = function (d) { return new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }); };
    var rank = { live: 0, pre: 1, sched: 1, final: 2 };
    var h = '<div class="card fxtn" style="margin-top:14px"><h2>🏒 Tonight in the NHL</h2>';
    days.forEach(function (D) {
      var gs = D.games.slice().sort(function (x, y) { return rank[x.st] - rank[y.st] || (x.start || '').localeCompare(y.start || ''); });
      var nMine = 0;
      var rows = gs.map(function (g) {
        var on = function (L) { return L.filter(function (p) { return p.nt26 === g.a || p.nt26 === g.h; }); }, a = on(A), b = on(B);
        nMine += a.length;
        // a game the live feed last saw in progress: red ● only while the feed is fresh; an old reading says when it was
        var st = g.st === 'final' ? '<span class="faint">' + esc(g.note || 'Final') + '</span>' : g.st === 'live' ? (FX.liveStale() ? '<span class="faint" title="The live feed has not updated since then">◌ ' + esc(g.note || 'Live') + ' at ' + esc(FX.asOfTime()) + '</span>' : '<span class="bad">●</span> ' + esc(g.note || 'Live')) : g.start ? esc(new Date(g.start).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })) : '';
        var sc2 = g.st === 'final' || g.st === 'live' ? [g.as, g.hs] : null;
        // a goalie in tonight's game: the starter as Daily Faceoff lists him (✓ confirmed, ? likely; ✗ someone else starts)
        var sgL = live && D.d === live.date && live.sg && g.st !== 'final' ? live.sg : null;
        var gTag = function (p) {
          if (!p.G || !sgL || !sgL[p.nt26] || !sgL[p.nt26].length) return '';
          var e = sgL[p.nt26][sgL[p.nt26].length - 1], his = e[3] && String(e[3]) === String(p.nhl);
          if (e[2] !== 'C' && e[2] !== 'L') return '';
          return his ? ' <span class="' + (e[2] === 'C' ? 'good' : 'faint') + '" title="' + (e[2] === 'C' ? 'Confirmed starter' : 'Likely starter') + ' (Daily Faceoff)">' + (e[2] === 'C' ? '✓' : '?') + '</span>' : ' <span class="bad" title="' + esc(e[1]) + ' ' + (e[2] === 'C' ? 'confirmed' : 'likely') + ' to start instead (Daily Faceoff)">✗</span>';
        };
        var who = function (t, L) { return L.length ? '<span class="nowrap">' + U.teamBadge(t, 'sm') + ' ' + L.map(function (p) { return esc(p.n.split(' ').slice(1).join(' ') || p.n) + gTag(p); }).join(', ') + '</span>' : ''; };
        return '<li' + (a.length || b.length ? ' class="fxtn-on"' : '') + '><span class="fxtn-g"><b>' + esc(g.a) + '</b>' + (sc2 ? ' <b class="num">' + sc2[0] + '</b>' : '') + ' @ <b>' + esc(g.h) + '</b>' + (sc2 ? ' <b class="num">' + sc2[1] + '</b>' : '') + '</span><span class="fxtn-s small">' + st + '</span>' +
          (a.length || b.length ? '<span class="fxtn-p small">' + [who(me, a), who(opp, b)].filter(Boolean).join(' · ') + '</span>' : '') + '</li>';
      });
      h += '<h3 class="small">' + esc([label(D.d), date(D.d)].filter(Boolean).join(' · ')) + ' <span class="faint fxtn-sub"><span class="fxtn-dot">· </span>' + gs.length + ' game' + (gs.length > 1 ? 's' : '') + (me ? ' · ' + nMine + ' of your starters' : '') + (live && D.d === live.date && sc.asOf && D.games.some(function (g) { return g.st !== 'final'; }) ? ' · scores as of ' + esc(new Date(sc.asOf.replace(/([+-]\d\d):?(\d\d)$/, '$1:$2')).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })) : '') + '</span></h3><ul class="list-plain fxtn-l">' + rows.join('') + '</ul>';
    });
    return h + '<p class="small faint">Scores from the NHL feed the live job reads on game nights' + (me && opp ? '; names are your starters and ' + esc(U.poss(U.teamName(opp))) + '' : '') + '.' + (live && live.sg ? ' Goalies: ✓ confirmed starter, ? likely, ✗ another goalie listed to start (starting goalies as listed by Daily Faceoff).' : '') + '</p></div>';
  };
  function fmtRange(n) { var w = DP.E.weeks[n - 1]; if (!w) return ''; var f = function (d) { return new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }); }; return f(w.start) + ' – ' + f(w.end) + (w.po ? ' · playoffs' : ''); }
  // what an optimize did, in names: "In: Necas, Hintz · out: Lauzon"
  FX.optWords = function (g) {
    var nm = function (L) { return L.slice(0, 3).map(function (p) { return p.n; }).join(', ') + (L.length > 3 ? ' +' + (L.length - 3) : ''); };
    return g && g.ins.length ? 'In: ' + nm(g.ins) + (g.outs.length ? ' · out: ' + nm(g.outs) : '') : '';
  };
  function todo(me) {
    if (!me) return '<p class="muted">Pick your team to see your lineup, trade offers and cap space here. You can look at any team without picking one.</p><button class="btn primary" type="button" data-fx="pick">Pick your team</button>';
    var s = FX.st(), wk = FX.week(), out = [], iss = FX.issues(me);
    var bad = iss.filter(function (x) { return x.lvl === 'bad'; }), warn = iss.filter(function (x) { return x.lvl === 'warn'; });
    var lg = !bad.length && !warn.length ? FX.lineupGain(me, wk.lock !== null ? wk.lock : wk.cur) : null, better = lg && lg.ins.length && lg.gain > 0;
    out.push('<li>' + (bad.length ? '🔴' : warn.length || better ? '🟡' : '🟢') + ' <span>Lineup' + (wk.lockAt ? ' for week ' + (wk.lock + 1) + ' (locks in ' + FX.until(wk.lockAt) + ')' : '') + ': ' + (bad.length + warn.length ? (bad.concat(warn).slice(0, 2).map(function (x) { return x.t; }).join('; ')) : better ? 'legal, but Optimize would start ' + esc(lg.ins.map(function (p) { return p.n; }).slice(0, 3).join(', ')) + ' over ' + esc(lg.outs.map(function (p) { return p.n; }).slice(0, 3).join(', ')) + ' (' + whyBetter(lg.ins[0], lg.outs[0], wk) + ')' : 'legal, and the best lineup for the week (HQ model)') + '</span><span class="grow"></span><a class="btn sm" href="#/app-team">Set lineup</a> <button class="btn sm ghost" type="button" data-todo-opt>Optimize</button></li>');
    var inc = s.trades.filter(function (x) { return FX.tradeAwaits(x, me); }).length, outT = s.trades.filter(function (x) { return x.status === 'pending' && x.from === me; }).length;
    out.push('<li>🔁 <span>' + (inc ? '<b>' + inc + ' trade offer' + (inc > 1 ? 's' : '') + ' waiting for you</b>' : 'No trade offers waiting') + (outT ? ' · ' + outT + ' of yours pending' : '') + '</span><span class="grow"></span><a class="btn sm" href="#/app-trades">Trades</a></li>');
    var rvN = s.set.tradeReview === 'commish' && FX.isCommish() && FX.shared() ? s.trades.filter(function (x) { return x.status === 'review'; }).length : 0;
    if (rvN) out.push('<li>⚖️ <span><b>' + rvN + ' trade' + (rvN > 1 ? 's' : '') + ' waiting for your review</b> (commissioner)</span><span class="grow"></span><a class="btn sm" href="#/app-commish">Review</a></li>');
    var cl = s.claims.filter(function (c) { return c.team === me; }).length;
    var c = FX.cap(me);
    out.push('<li>💰 <span>Cap space ' + U.m(c.space, 2) + ' · roster ' + FX.nonMinors(me) + '/' + s.set.rosterMax + (cl ? ' · ' + cl + ' waiver claim' + (cl > 1 ? 's' : '') + ' pending' : '') + '</span><span class="grow"></span><a class="btn sm" href="#/app-players">Free agents</a></li>');
    // the same rows the Offseason Center's decision table shows (RFA / ELC re-signings, MNR graduates; UFAs just leave)
    var xs = FX.decisionsOf ? FX.decisionsOf(me) : [], dec = xs.filter(function (x) { return x.kind !== 'ufa'; }), ufa = xs.length - dec.length;
    // graduates past the line and those projected to reach it are counted apart, as the Offseason Center lists them
    var kinds = { rfa: 'RFA', elc: 'ELC up', grad: 'MNR graduate', gradp: 'projected to graduate' }, by = {}; dec.forEach(function (x) { var k = x.kind === 'grad' && x.proj ? 'gradp' : x.kind; by[k] = (by[k] || 0) + 1; });
    out.push('<li>📅 <span>Offseason: ' + (dec.length ? '<b>' + dec.length + ' contract decision' + (dec.length > 1 ? 's' : '') + '</b> next summer (' + Object.keys(by).map(function (k) { return by[k] + ' ' + kinds[k] + (by[k] > 1 && k === 'grad' ? 's' : ''); }).join(', ') + ')' + (s.off && s.off.locked ? ' · <span class="good">decided and locked ✓</span>' : '') : 'no contract decisions next summer') + (ufa ? ' · ' + ufa + ' contract' + (ufa > 1 ? 's' : '') + ' end' + (ufa > 1 ? '' : 's') : '') + '.' + FX.sb(' The auction and prospect draft rooms are open for practice.', '') + '</span><span class="grow"></span><a class="btn sm" href="#/app-off">Offseason Center</a></li>');
    return '<ul class="list-plain fxtodo">' + out.join('') + '</ul>';
  }
  function movesList(nMax) {
    var s = FX.st(), rows = [];
    FX.logPublic().slice(0, nMax).forEach(function (e) { rows.push({ d: e.d, html: '<span class="badge warn" title="' + FX.sb('Made in this sandbox', 'Made in the shared league') + '">' + FX.sb('sandbox', 'app') + '</span> ' + esc(e.t) }); });
    var real = (DP.league.moves || []).filter(function (m) { return m.type === 'add' || m.type === 'drop' || m.type === 'claim'; }).slice(-nMax).reverse();
    real.forEach(function (m) { var p = DP.E.byId[m.id]; rows.push({ d: m.d + 'T12:00:00Z', day: m.d, html: U.teamBadge(m.to || m.from, 'sm') + ' ' + esc(U.teamName(m.to || m.from)) + ' ' + (m.type === 'drop' ? 'dropped' : 'added') + ' ' + (p ? ui.plink(p) : esc(m.n || '')) }); });
    (DP.league.trades || []).slice(-3).forEach(function (t) { rows.push({ d: t.date + 'T12:00:00Z', day: t.date, html: '🔁 Trade: ' + t.teams.map(function (x) { return esc(U.teamName(x)); }).join(' · ') + ' <a class="small" href="#/history">details</a>' }); });
    rows.sort(function (a, b) { return a.d < b.d ? 1 : -1; });
    return '<ul class="list-plain small">' + rows.slice(0, nMax).map(function (r) { return '<li><span class="faint nowrap" style="min-width:64px">' + esc(r.day ? FX.dayAgo(r.day) : FX.ago(r.d)) + '</span><span>' + r.html + '</span></li>'; }).join('') + '</ul>';
  }
  // the message board: posts, replies, reactions and polls (one vote per team, changeable until the poll closes)
  var RX = ['👍', '🔥', '😂', '😬'];
  function pkey(p) { return p.id || (p.d + '|' + (p.who || '') + '|' + (p.t || '').length); }
  function findPost(k) { var B = FX.st().board; for (var i = 0; i < B.length; i++) if (pkey(B[i]) === k) return B[i]; return null; }
  function author(p) { return p.cm ? '<span class="fxav sys" aria-hidden="true">🛠️</span>' : p.sys || !p.who ? '<span class="fxav sys" aria-hidden="true">📣</span>' : U.teamBadge(p.who, 'sm'); }
  function authorName(p) { return p.cm ? 'Commissioner' : p.sys || !p.who ? 'League' : esc(U.teamName(p.who)); }
  // the commissioner's announcements (board posts with ann): pinned at the top of League home until unpinned; every
  // team gets a note (and a phone alert, with alerts on) when one is posted
  function annBox() {
    var A = FX.st().board.filter(function (p) { return p.cm && p.ann; }).slice(-3).reverse();
    if (!A.length) return '';
    return '<section class="card fxann" id="fxann" aria-label="Announcements from the commissioner">' + A.map(function (p) {
      return '<div class="fxann-i"><div class="small"><b>📌 From the commissioner</b> <span class="faint">' + esc(FX.ago(p.d)) + '</span>' + (FX.isCommish() ? ' <button type="button" class="btn sm ghost" data-unpin="' + esc(pkey(p)) + '">Unpin</button>' : '') + '</div><div class="fxann-t">' + esc(p.t) + '</div></div>';
    }).join('') + '</section>';
  }
  function wireAnn(el) {
    var box = U.qs('#fxann', el); if (!box) return;
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-unpin]'); if (!b || !FX.isCommish()) return;
      var p = findPost(b.dataset.unpin); if (!p) return;
      delete p.ann; FX.save(); FX.toast('Unpinned: it stays on the message board'); DP.render();
    });
  }
  function pollHtml(p, k, me) {
    var P = p.poll, V = P.votes || {}, n = Object.keys(V).length, mine = me ? V[me] : undefined, tot = DP.E.teams.length;
    var h = '<div class="fxpoll-q"><b>📊 ' + esc(P.q) + '</b>' + (P.closed ? ' <span class="badge">closed</span>' : '') + '</div><ul class="list-plain fxpoll">';
    P.opts.forEach(function (o, i) {
      var who = Object.keys(V).filter(function (t) { return V[t] === i; }), pct = n ? who.length / n : 0;
      h += '<li><button type="button" class="btn sm' + (mine === i ? ' primary' : '') + '" data-vote="' + esc(k) + '" data-i="' + i + '" aria-pressed="' + (mine === i) + '"' + (!me || P.closed ? ' disabled' : '') + '>' + esc(o) + '</button><span class="fxpoll-bar" aria-hidden="true"><span style="width:' + Math.round(pct * 100) + '%"></span></span><span class="num small" title="' + esc(who.map(function (t) { return U.teamAbbr(t); }).join(', ')) + '"> ' + who.length + ' vote' + (who.length === 1 ? '' : 's') + (n ? ' (' + Math.round(pct * 100) + '%)' : '') + '</span></li>';
    });
    h += '</ul><div class="small faint">' + n + ' of ' + tot + ' teams voted' + (P.closed ? '' : ' · one vote per team; change it until the poll closes.' + FX.sb(' The other teams vote only in a shared league, not on this device.', '')) + '</div>';
    if (!P.closed && me && (p.who === me || FX.isCommish())) h += '<p class="small"><button class="btn sm ghost" type="button" data-pclose="' + esc(k) + '">Close the poll</button></p>';
    return h;
  }
  function board(me) {
    var s = FX.st(), posts = s.board.slice(-25).reverse();
    return '<form class="fxpost" id="fxpost"><label class="sr-only" for="fxpost-t">Message</label><input id="fxpost-t" maxlength="400" placeholder="' + (me ? 'Say something to the league…' : 'Pick your team to post') + '"' + (me ? '' : ' disabled') + '><button class="btn primary sm" type="submit"' + (me ? '' : ' disabled') + '>Post</button><button class="btn sm" type="button" id="fxpoll-new"' + (me ? '' : ' disabled') + ' title="Ask the league a question with choices">📊 Poll</button>' + (me && FX.isCommish() ? '<button class="btn sm" type="button" id="fxann-new" title="Commissioner: an announcement pinned at the top of League home that notifies every team">📌 Announce</button>' : '') + '</form>' +
      '<ul class="list-plain fxposts">' + posts.map(function (p) {
        var k = pkey(p), re = p.re || [];
        var rx = '<div class="fxrx">' + RX.map(function (e) {
          var who = (p.rx || {})[e] || [], on = me && who.indexOf(me) >= 0;
          return '<button type="button" class="fxrx-b' + (on ? ' on' : '') + '" data-rx="' + esc(k) + '" data-e="' + e + '" aria-pressed="' + !!on + '" aria-label="' + e + ' reaction' + (who.length ? ', ' + who.length : '') + '"' + (who.length ? ' title="' + esc(who.map(function (t) { return U.teamAbbr(t); }).join(', ')) + '"' : '') + (me ? '' : ' disabled') + '>' + e + (who.length ? ' <span class="num">' + who.length + '</span>' : '') + '</button>';
        }).join('') + (me ? '<button type="button" class="fxrx-b" data-reply="' + esc(k) + '">↩ Reply' + (re.length ? ' · ' + re.length : '') + '</button>' : '') + (FX.isCommish() && FX.shared() ? '<button type="button" class="fxrx-b" data-pdel="' + esc(k) + '" title="Commissioner: remove this post for everyone">🗑️ Remove</button>' : '') + '</div>';
        return '<li>' + author(p) + '<div><div class="small"><b>' + authorName(p) + '</b> <span class="faint">' + esc(FX.ago(p.d)) + '</span>' + (p.cm && p.ann ? ' <span class="badge info">📌 pinned</span>' : '') + '</div>' + (p.poll ? pollHtml(p, k, me) : '<div' + (p.cm ? ' class="fxann-t"' : '') + '>' + esc(p.t) + '</div>') + rx +
          (re.length ? '<ul class="list-plain fxreplies">' + re.map(function (r) { return '<li>' + U.teamBadge(r.who, 'sm') + '<div><div class="small"><b>' + esc(U.teamName(r.who)) + '</b> <span class="faint">' + esc(FX.ago(r.d)) + '</span></div><div>' + esc(r.t) + '</div></div></li>'; }).join('') + '</ul>' : '') +
          '<form class="fxpost fxreply" data-rform="' + esc(k) + '" hidden><label class="sr-only" for="rp-' + esc(k.replace(/[^A-Za-z0-9]/g, '')) + '">Reply</label><input id="rp-' + esc(k.replace(/[^A-Za-z0-9]/g, '')) + '" maxlength="300" placeholder="Reply…"><button class="btn sm primary" type="submit">Reply</button></form></div></li>';
      }).join('') + '</ul>';
  }
  function wireBoard(el, me) {
    var f = U.qs('#fxpost', el); if (!f) return;
    var B = U.qs('#fxboard', el) || el;
    f.addEventListener('submit', function (e) {
      e.preventDefault(); var inp = U.qs('#fxpost-t', f), t = (inp.value || '').trim(); if (!t || !me) return;
      FX.post(me, t); FX.save(); DP.render();
    });
    var an = U.qs('#fxann-new', f); if (an) an.addEventListener('click', function () { FX.announce(me); });
    var pn = U.qs('#fxpoll-new', f); if (pn) pn.addEventListener('click', function () {
      var body = ui.modal('<h2 style="margin-top:0">📊 New poll</h2><label class="small" for="pl-q">Question</label><input id="pl-q" maxlength="200" style="width:100%" placeholder="e.g. Move the trade deadline to Feb 5?">' +
        '<p class="small" style="margin:10px 0 4px">Choices (2 to 6)</p>' + [0, 1, 2, 3, 4, 5].map(function (i) { return '<input class="pl-o" maxlength="80" style="width:100%;margin-bottom:6px" aria-label="Choice ' + (i + 1) + '" placeholder="' + (i === 0 ? 'Yes' : i === 1 ? 'No' : 'Choice ' + (i + 1) + ' (optional)') + '">'; }).join('') +
        '<label class="small"><input type="checkbox" id="pl-cm"> Post it as the commissioner (a league vote)</label><p class="small muted">One vote per team; teams can change their vote until the poll is closed. The board shows who voted for what.</p><p><button class="btn primary" type="button" id="pl-go">Post the poll</button> <button class="btn ghost" type="button" id="pl-no">Cancel</button></p>');
      var q = U.qs('#pl-q', body); if (q) { q.focus(); setTimeout(function () { if (document.activeElement !== q) q.focus(); }, 60); }
      U.qs('#pl-no', body).addEventListener('click', function () { ui.closeModal(); });
      U.qs('#pl-go', body).addEventListener('click', function () {
        var qq = q.value.trim(), opts = U.qsa('.pl-o', body).map(function (x) { return x.value.trim(); }).filter(Boolean);
        if (!opts.length) opts = ['Yes', 'No'];
        if (qq.length < 3) { FX.toast('Write the question first'); q.focus(); return; }
        if (opts.length < 2) { FX.toast('A poll needs at least two choices'); return; }
        var cm = U.qs('#pl-cm', body).checked;
        FX.post(me, qq); var P = FX.st().board[FX.st().board.length - 1]; P.poll = { q: qq, opts: opts, votes: {} }; if (cm) { P.cm = 1; P.by = me; }
        FX.save(); ui.closeModal(); FX.toast('Poll posted'); DP.render();
      });
    });
    B.addEventListener('click', function (e) {
      var b = e.target.closest('[data-rx],[data-reply],[data-vote],[data-pclose],[data-pdel]'); if (!b || !me) return;
      var p = findPost(b.dataset.rx || b.dataset.reply || b.dataset.vote || b.dataset.pclose || b.dataset.pdel); if (!p) return;
      if (b.dataset.pdel) {   // the commissioner takes a post down (spam, a code posted by mistake, an outsize post)
        if (!FX.isCommish()) return;
        var why = prompt('Remove this post (and its replies) for everyone? The board will say a post was removed; add a reason if you like (optional):', '');
        if (why === null) return;
        why = String(why).trim().slice(0, 160);
        var bd = FX.st().board, ix = bd.indexOf(p); if (ix >= 0) bd.splice(ix, 1);
        var byWho = p.who ? U.teamName(p.who) : 'the league';
        FX.log('commish', '', 'Commissioner removed a message board post by ' + byWho + ' from ' + FX.ago(p.d) + (why ? ' (' + why + ')' : ''), {});
        FX.post('', '🛠️ The commissioner removed a post by ' + byWho + (why ? ': ' + why : '.'), 1);
        FX.save(); DP.render(); return;
      }
      if (b.dataset.reply) { var fm = B.querySelector('form[data-rform="' + CSS.escape(b.dataset.reply) + '"]'); if (fm) { fm.hidden = !fm.hidden; if (!fm.hidden) fm.querySelector('input').focus(); } return; }
      if (b.dataset.rx) { var R = p.rx = p.rx || {}, L = R[b.dataset.e] = R[b.dataset.e] || [], i = L.indexOf(me); if (i >= 0) L.splice(i, 1); else L.push(me); }
      if (b.dataset.vote && p.poll && !p.poll.closed) { var V = p.poll.votes = p.poll.votes || {}, n = +b.dataset.i; if (V[me] === n) delete V[me]; else V[me] = n; }
      if (b.dataset.pclose && p.poll && !confirm('Close the poll “' + p.poll.q + '”? Nobody can vote or change a vote after this.')) return;
      if (b.dataset.pclose && p.poll) { p.poll.closed = new Date().toISOString(); var V2 = p.poll.votes || {}, cnt = p.poll.opts.map(function (o, i) { return Object.keys(V2).filter(function (t) { return V2[t] === i; }).length; }), top = Math.max.apply(null, cnt);
        FX.post('', '📊 Poll closed: “' + p.poll.q + '”: ' + p.poll.opts.map(function (o, i) { return o + ' ' + cnt[i]; }).join(' · ') + (top > 0 && cnt.filter(function (c) { return c === top; }).length === 1 ? ' (' + p.poll.opts[cnt.indexOf(top)] + ')' : '') + '.', 1); }
      FX.save(); DP.render();
    });
    U.qsa('form[data-rform]', B).forEach(function (fm) {
      fm.addEventListener('submit', function (e) {
        e.preventDefault(); var p = findPost(fm.dataset.rform), t = (fm.querySelector('input').value || '').trim(); if (!p || !t || !me) return;
        (p.re = p.re || []).push({ d: new Date().toISOString(), who: me, t: t }); FX.save(); DP.render();
      });
    });
  }
  function standingsTable(box, compact) {
    var st = (DP.league.standings || []).slice(), div = ((DP.league.fantrax || {}).divisions) || {}, P = DP.meta.playoffs || {}, seeds = seedOrder();
    ui.table(box, {
      rows: st, sort: 'rank', desc: false, page: 20, cls: 'fxst',
      rowCls: function (r) { return (r.t === FX.me() ? 'mine ' : '') + (seeds.indexOf(r.t) === (P.teams || 8) - 1 ? 'fxcut' : ''); },
      cols: [{ k: 'rank', l: '#', cls: 'num', v: function (r) { return r.rank; } },
        { k: 't', l: 'Team', v: function (r) { return U.teamName(r.t); }, f: function (r) { return FX.chip(r.t, compact && window.innerWidth < 500 ? { short: true } : compact ? { resp: 1 } : {}); } },   // the full standings show team names on phones too
        compact ? null : { k: 'div', l: 'Div', cls: 'fx-wide', v: function (r) { return div[r.t] || ''; } },
        { k: 'rec', l: 'W-L-T', cls: 'num', v: function (r) { return r.pct; }, f: function (r) { return r.W + '-' + r.L + '-' + r.T; } },
        { k: 'pct', l: 'Pct', cls: 'num fx-wide', v: function (r) { return r.pct; }, f: function (r) { return r.pct.toFixed(3).replace(/^0/, ''); } },
        { k: 'gb', l: 'GB', cls: 'num', v: function (r) { return r.gb; }, f: function (r) { return r.gb ? U.fmt(r.gb, 1) : '–'; } },
        { k: 'seed', l: 'Seed', cls: 'num', title: 'Playoff seed if the season ended today (division winners are 1-2)', v: function (r) { var i = seeds.indexOf(r.t); return i < 0 ? 99 : i; }, f: function (r) { var i = seeds.indexOf(r.t); return i >= 0 && i < (P.teams || 8) ? '<b>' + (i + 1) + '</b>' : '<span class="faint">–</span>'; } }]
    });
  }
  // seeds today: division winners first, then by category win %
  function seedOrder() {
    var st = (DP.league.standings || []).slice().sort(function (a, b) { return b.pct - a.pct || b.W - a.W; }), div = ((DP.league.fantrax || {}).divisions) || {}, P = DP.meta.playoffs || {};
    if (!P.divisionWinnersTopSeeds) return st.map(function (r) { return r.t; });
    var won = {}, top = [];
    st.forEach(function (r) { var d = div[r.t]; if (d && !won[d]) { won[d] = 1; top.push(r.t); } });
    return top.concat(st.map(function (r) { return r.t; }).filter(function (t) { return top.indexOf(t) < 0; }));
  }
  FX.seedOrder = seedOrder;

  // ================================================================== My team: roster & lineup
  var sel = null;   // the player picked to move (id)
  // the commissioner's announcement: pinned at the top of League home, on the board, and a notification to every team.
  // Opened from the board and from the Commissioner tab (twelfth usability test: it was only on the board)
  FX.announce = function (me) {
      var body = ui.modal('<h2 style="margin-top:0">📌 Announcement</h2><label class="small" for="an-t">To every team, from the commissioner</label><textarea id="an-t" maxlength="1000" rows="5" style="width:100%" placeholder="e.g. The auction is Saturday, July 18 at 8 pm Eastern. Lock your contract decisions by Friday."></textarea>' +
        '<p class="small muted">It is pinned at the top of League home until you unpin it, posted on the message board, and every team gets a notification' + FX.sb(' (in a shared league, also on phones with alerts on).', ' (and a phone alert, if they turned alerts on).') + '</p><p><button class="btn primary" type="button" id="an-go">Post the announcement</button> <button class="btn" type="button" id="an-no">Cancel</button></p>');
      var ta = U.qs('#an-t', body); ta.focus();
      U.qs('#an-no', body).addEventListener('click', function () { ui.closeModal(); });
      U.qs('#an-go', body).addEventListener('click', function () {
        var t = ta.value.trim().slice(0, 1000);
        if (t.length < 3) { FX.toast('Write the announcement first'); ta.focus(); return; }
        FX.post(me, t); var P = FX.st().board[FX.st().board.length - 1]; P.cm = 1; P.ann = 1; P.by = me;
        FX.save(); ui.closeModal(); FX.toast('Announcement posted and pinned'); DP.render();
      });
  };

  DP.pages['app-team'] = {
    title: 'My team · app prototype',
    render: function (el, hsh) {
      var E = DP.E, me = FX.me(), t = hsh.q.t && E.rosters[hsh.q.t] ? hsh.q.t : me;
      if (!t) return FX.needMe(el, '🧢 My team', 'Pick your team to set your lineup. You can also open any team from the standings.');
      var mine = t === me, s = FX.st(), wk = FX.week(), wi = wk.lock !== null ? wk.lock : wk.cur, opp = E.opponent(t, wi), L = s.set.lineup;
      if (sel && (!E.byId[sel] || FX.owner(E.byId[sel]) !== t)) sel = null;
      var c = FX.cap(t), c1 = FX.cap(t, 1), iss = FX.issues(t);
      var exp = null; if (opp) { var P = projFor(t, opp, wi); exp = P.ea; }
      var h = FX.head(U.teamBadge(t, 'lg') + ' ' + esc(U.teamName(t)), (mine ? 'Your roster. Lineups lock once a week, at the first puck drop of the fantasy week; changes after that apply to the next week. Tap a player\'s slot (F ⇅) or <b>Move</b>, then where he should go. Tap a name for his card: stats, news, drop.' : 'Viewing another team. Tap a player to see his card, or propose a trade.'));
      h += '<div class="controls"><label>Team ' + ui.teamSelect('fxt-team', t) + '</label>' + (mine ? '<button class="btn primary" type="button" id="fxt-opt" title="Fill the lineup with the best projected players this week (HQ\'s lineup optimizer)">✨ Optimize week ' + (wi + 1) + '</button>' : '<a class="btn" href="' + U.hash('app-trades', null, { with: t }) + '">🔁 Propose a trade</a>' + (FX.shared() && FX.net && FX.net.on && !FX.ai(t) ? ' <a class="btn ghost" href="' + U.hash('app-msgs', null, { with: t }) + '">💬 Message</a>' : '')) + '<a class="btn ghost" href="' + U.hash('team', null, { t: t }) + '">Team Hub in HQ</a></div>';
      var capAdj = c.cap - E.capY(0);
      h += '<div class="stats fxtstats">' + DP.statTile('Cap space ' + E.YEARS[0], U.m(c.space, 2), 'payroll ' + mc(c.pay) + (c.dead ? ' + dead ' + mc(c.dead) : '') + ' of ' + mc(c.cap) + (Math.abs(capAdj) > 0.005 ? ' (league cap ' + mc(E.capY(0)) + (capAdj > 0 ? ' + ' + mc(capAdj) + ' traded in' : ' − ' + mc(-capAdj) + ' traded away') + ')' : '')) +
        DP.statTile('Roster', FX.nonMinors(t) + ' / ' + s.set.rosterMax, FX.inSlot(t, 'MIN').length + ' in the minors · ' + FX.inSlot(t, 'IR').length + ' on IR') +
        (function () { var N = practiced(t); return N ? DP.statTile(E.YEARS[1] + ' after the offseason', U.m(N.pay, 1), U.m(N.space, 2) + ' of space (' + FX.sb('your practice offseason', 'the offseason so far') + '; ' + U.m(c1.used, 1) + ' signed today)') : DP.statTile(E.YEARS[1] + ' committed', U.m(c1.used, 1), U.m(c1.space, 2) + ' of space'); })() +
        (opp ? DP.statTile('Week ' + (wi + 1) + ' vs ' + U.teamAbbr(opp), U.fmt(exp, 1) + ' – ' + U.fmt(15 - exp, 1), 'projected categories with these lineups') : '') + '</div>';
      if (mine) h += '<p class="small fxlockln">' + (wk.lock !== null ? '🔒 You are setting the lineup for <b>week ' + (wk.lock + 1) + '</b> (' + esc(fmtRange(wk.lock + 1)) + '). It locks <b>' + esc(FX.etTime(wk.lockAt)) + '</b> (in ' + FX.until(wk.lockAt) + ')' + (wk.cur >= 0 && wk.cur !== wk.lock ? '; week ' + (wk.cur + 1) + '\'s lineup is already locked' : '') + '. Every change saves as you make it.' : '🔒 The season\'s last lineup lock has passed.') + '</p>';
      var fix = iss.filter(function (x) { return x.lvl !== 'info'; }), notes = iss.filter(function (x) { return x.lvl === 'info'; });
      if (fix.length) h += '<div class="callout ' + (fix.some(function (x) { return x.lvl === 'bad'; }) ? 'bad' : 'warn') + ' small"><b>' + (mine ? 'Fix before the lock:' : 'Lineup notes:') + '</b> ' + fix.map(function (x) { return x.t; }).join(' · ') + '</div>';
      if (notes.length) h += '<div class="callout info small"><b>Worth a look before the lock:</b> ' + notes.map(function (x) { return x.t; }).join(' · ') + '</div>';
      // Optimize leaves the minors alone: say when a prospect down there would help this week
      var mb = mine ? FX.minorsBetter(t, wi) : [];
      if (mb.length) h += '<div class="callout info small fxminup"><b>From your minors:</b> ' + mb.map(function (x) {
        return esc(x.p.n) + ' projects more this week (HQ model) than ' + (x.over ? esc(x.over.n) + ' in your ' + FX.SLOT_NAME[x.slot].toLowerCase() + ' slot' : 'an empty ' + FX.SLOT_NAME[x.slot].toLowerCase() + ' slot') +
          (x.left !== null ? ' (MNR, ' + x.left + ' NHL game' + (x.left === 1 ? '' : 's') + ' from the graduation line; if he reaches it on the active roster he can\'t be sent back down)' : '');
      }).join(' · ') + '. ✨ Optimize only uses the active roster, so a call-up is your choice: his slot button or <b>Move</b> on his row.</div>';
      // claims waiting on the waiver period: shown here too (a claim used to show only on the home to-do and Players)
      var myCl = mine ? s.claims.filter(function (c) { return c.team === t; }) : [];
      if (myCl.length) h += '<div class="callout small fxtclaims"><b>Waiver claim' + (myCl.length > 1 ? 's' : '') + ' pending</b> (' + FX.wvOrder() + '):<ul class="list-plain fxclaims">' + myCl.map(function (c) {
        var p = E.byId[c.add], d = c.drop && E.byId[c.drop]; if (!p) return '';
        return '<li><span class="grow">' + esc(p.n) + ' <span class="muted">' + (d ? 'drops ' + esc(d.n) + ' if it wins' : 'no drop') + ' · ' + esc(FX.claimWhen(p.id)) + '</span></span> <button class="btn sm ghost" type="button" data-unclaim="' + esc(p.id) + '" aria-label="Cancel your claim on ' + esc(p.n) + '">Cancel claim</button></li>';
      }).join('') + '</ul><a class="small" href="' + U.hash('app-players') + '">Change a drop on Players →</a></div>';
      if (sel && mine) {
        var sp = E.byId[sel], rm = FX.roomFor(sp);
        h += '<div class="callout fxselbar"><b>Moving ' + esc(sp.n) + '</b> (' + FX.SLOT_NAME[FX.slot(sp)] + '): pick a slot or a player to swap with. <button class="btn sm" type="button" data-cancel>Cancel</button>' +
          (rm ? '<div class="small" style="margin-top:6px">Your roster is full (' + rm.n + ' of ' + rm.max + ' on the active roster and bench), so bringing him up needs a spot. ' +
            (rm.swaps.length ? 'Swap him with a player who can take his ' + FX.SLOT_NAME[rm.from].toLowerCase() + ' spot (⇄ Swap: ' + rm.swaps.length + ' option' + (rm.swaps.length > 1 ? 's' : '') + ', lowest projected value first: ' + rm.swaps.slice(0, 3).map(function (q) { return esc(q.n); }).join(', ') + ')' : 'Nobody on your active roster can take his ' + FX.SLOT_NAME[rm.from].toLowerCase() + ' spot' + (rm.from === 'MIN' ? ' (minors slots are for players under the career-games line)' : ' (IR is for injured players)')) +
            (rm.toIR.length ? ', move an injured player to IR (' + rm.toIR.slice(0, 3).map(function (q) { return esc(q.n); }).join(', ') + ')' : '') + ', or drop someone first (✕ on his row).</div>' : '') + '</div>';
      }
      var view = hsh.q.v === 'k' ? 'k' : 'l';
      h += '<div class="seg fxtview" role="group" aria-label="View">' + [['l', '🧢 Lineup'], ['k', '📄 Contracts']].map(function (x) { return '<button type="button" data-view="' + x[0] + '" class="' + (x[0] === view ? 'on' : '') + '" aria-pressed="' + (x[0] === view) + '">' + x[1] + '</button>'; }).join('') + '</div>';
      var groups = [['F', 'Forwards', L.F], ['D', 'Defense', L.D], ['G', 'Goalies', L.G], ['BN', 'Bench', L.BN], ['IR', 'Injured reserve', null], ['MIN', 'Minors', null]];
      if (view === 'k') h += contractsHtml(t);
      else {
      h += '<div class="card flush"><div class="tbl-wrap"><table class="t fxros"><thead><tr><th>Slot</th><th>Player</th><th class="num" title="NHL games this fantasy week">Wk ' + (wi + 1) + '</th><th class="num" title="This season: skaters G-A, goalies W / SV%">Season</th><th class="num fxc-l14" title="Last 14 days">L14</th><th class="fxc-k">Contract</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>';
      groups.forEach(function (g) {
        var ps = FX.inSlot(t, g[0]).sort(function (a, b) { return (b.WAR || 0) - (a.WAR || 0); }), n = g[2] === null ? ps.length : Math.max(g[2], ps.length);
        h += '<tr class="fxgrp"><th colspan="7">' + g[1] + ' <span class="faint small">' + ps.length + (g[2] !== null ? ' / ' + g[2] : '') + (g[0] === 'IR' || g[0] === 'MIN' ? ' · off this season\'s cap' : '') + '</span>' + (mine && sel && g[0] !== FX.slot(E.byId[sel]) && !FX.canSlot(E.byId[sel], g[0]) && (g[2] === null || ps.length < g[2]) ? ' <button class="btn sm primary" type="button" data-to="' + g[0] + '">Move here</button>' : '') + '</th></tr>';
        for (var i = 0; i < n; i++) h += rowHtml(ps[i], g[0], wi, mine);
      });
      h += '</tbody></table></div></div>';
      // what the columns mean (their header tips need a mouse)
      h += '<p class="small faint fxlegend"><b>Wk ' + (wi + 1) + '</b>: NHL games this fantasy week (▲ soft / ▼ tough opponents; a small % = share of his team\'s games he has been playing lately, ~0.3 = games an injured player is expected to play) · <b>Season</b>: goals-assists, goalies wins and save % · <span class="fx-wide"><b>L14</b>: points (goalie wins) in the last 14 days · </span>' + (mine ? 'Tap a slot pill (F ⇅) to move a player, then tap where he goes · ✕ drops him.' : '') + '</p>';
      }
      h += '<div class="grid g2" style="margin-top:14px"><div class="card"><h2>Cap by season</h2>' + capTable(t) + '</div><div class="card"><h2>Draft picks</h2>' + picksHtml(t) + '</div></div>';
      h += FX.sandboxNote();
      el.innerHTML = h; FX.wire(el);
      U.qs('#fxt-team', el).addEventListener('change', function (e) { sel = null; DP.go('app-team', null, { t: e.target.value === me ? undefined : e.target.value }); });
      var saved = function () { return wk.lock !== null ? 'Saved for week ' + (wk.lock + 1) : 'Saved'; };
      var ob = U.qs('#fxt-opt', el); if (ob) ob.addEventListener('click', function () {
        var before = {}; FX.roster(t).forEach(function (p) { before[p.id] = FX.st().slot[p.id]; });
        var g = FX.lineupGain(t, wi), n = FX.optimize(t, wi); sel = null;
        FX.toast(n ? 'Lineup optimized. ' + (FX.optWords(g) || n + ' change' + (n > 1 ? 's' : '') + ' on the bench') + '. ' + saved() : 'Already the best lineup', n ? 'Undo' : null, function () {
          var st = FX.st(); Object.keys(before).forEach(function (id) { if (FX.owner(DP.E.byId[id]) !== t) return; if (before[id] === undefined) delete st.slot[id]; else st.slot[id] = before[id]; });
          FX._idx = null; FX.save(); FX.toast('Lineup put back'); DP.render();
        });
        DP.render();
      });
      el.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b || !el.contains(b)) return;
        if (b.dataset.view) { sel = null; DP.go('app-team', null, { t: t === me ? undefined : t, v: b.dataset.view === 'k' ? 'k' : undefined }); return; }
        if (b.hasAttribute('data-cancel')) { sel = null; DP.render(); return; }
        // picking a player up: focus goes to the first place he can go (a keyboard user used to start below every
        // target and had to tab backwards through the roster), or to the note saying why there is none
        if (b.dataset.sel) { sel = sel === b.dataset.sel ? null : b.dataset.sel; DP.render(); if (sel) focusTarget(); return; }
        // each move can be undone from its message, as adds and drops can
        if (b.dataset.to && sel) { var mp = E.byId[sel], u1 = FX.undoable(), err = FX.move(mp, b.dataset.to); if (err) FX.toast(err.replace(/<[^>]+>/g, '')); else { sel = null; undoToast(mp.n + ' → ' + FX.SLOT_NAME[b.dataset.to] + '. ' + saved(), u1.arm()); } DP.render(); return; }
        if (b.dataset.swap && sel) { var a = E.byId[sel], o = E.byId[b.dataset.swap], u2 = FX.undoable(), err2 = FX.move(a, FX.slot(o), o); if (err2) FX.toast(err2.replace(/<[^>]+>/g, '')); else { sel = null; undoToast(a.n + ' ⇄ ' + o.n + '. ' + saved(), u2.arm()); } DP.render(); return; }
        if (b.dataset.drop) { dropDialog(E.byId[b.dataset.drop]); return; }
        if (b.dataset.unclaim) { var up = E.byId[b.dataset.unclaim], ur = FX.unclaim(t, b.dataset.unclaim); FX.toast(ur || 'Claim on ' + up.n + ' cancelled'); FX.rerender(); return; }
      });
      // Escape puts the player down again, and focus goes back to his Move button
      el.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape' || !sel) return;
        var id = sel; sel = null; e.preventDefault(); DP.render();
        var mb = U.qsa('#main [data-sel="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]').filter(function (x) { return x.offsetParent !== null && x.tabIndex >= 0; })[0];
        if (mb) mb.focus();
      });
      // one Tab stop per row for Move: where the Move / Swap button column shows (wider screens), the slot pill that does
      // the same thing on phones leaves the Tab order (a mouse or a tap still works on it)
      U.qsa('button.fxslot-b', el).forEach(function (pb) {
        var tr = pb.closest('tr'), twin = tr && U.qsa('button.fx-wide', tr).filter(function (x) { return x.offsetParent !== null && ((pb.dataset.sel && x.dataset.sel === pb.dataset.sel) || (pb.dataset.swap && x.dataset.swap === pb.dataset.swap)); })[0];
        if (twin) { pb.tabIndex = -1; pb.setAttribute('aria-hidden', 'true'); }
      });
      function focusTarget() {
        var m = U.qs('#main'), tg = U.qsa('[data-swap], [data-to]', m).filter(function (x) { return x.offsetParent !== null && x.tabIndex >= 0; })[0];
        if (!tg) { tg = U.qs('.fxselbar', m); if (tg) tg.setAttribute('tabindex', '-1'); }
        // the "Moving…" banner sticks to the top of the screen: what scrolls under it counts as hidden (its height feeds
        // the page's scroll padding, so tabbing to a row under it scrolls the row clear too)
        var bar = U.qs('.fxselbar', m), top = 60;
        if (bar) { top = Math.max(60, bar.getBoundingClientRect().bottom + 8); document.documentElement.style.setProperty('--fxsel-h', bar.offsetHeight + 'px'); }
        if (tg && tg !== bar) { try { tg.focus({ preventScroll: true }); } catch (e) { tg.focus(); } var r0 = tg.getBoundingClientRect(); if (r0.top < top && r0.bottom <= window.innerHeight) { window.scrollBy(0, r0.top - top); return; } }
        if (tg) { try { tg.focus({ preventScroll: true }); } catch (e) { tg.focus(); } var r = tg.getBoundingClientRect(); if (r.top < 60 || r.bottom > window.innerHeight) { try { tg.scrollIntoView({ block: 'center' }); } catch (e) { /* old browser */ } } }
      }
      function undoToast(msg, undo) {
        FX.toast(msg, 'Undo', function () { if (undo()) { FX.toast('Move undone. ' + saved()); DP.render(); } });
      }
    }
  };
  // roster name cell: on phones the name shortens to "J. Lauzon" and the position moves into the team line,
  // so Slot, Player, games and Season all fit a 390px screen (the way phone fantasy apps show a roster)
  function shortName(n) {
    var w = String(n || '').split(' ');
    if (w.length < 2 || /\.$/.test(w[0])) return n;
    return w[0].charAt(0) + '. ' + w.slice(1).join(' ');
  }
  // a short name another player on the same roster shares (two brothers: "H. Brzustewicz") stays long
  function rosCell(p) {
    var full = ui.plink(p), sn = shortName(p.n), t = FX.owner(p);
    if (sn !== p.n && t && FX.roster(t).some(function (q) { return q !== p && shortName(q.n) === sn; })) sn = p.n;
    var link = sn === p.n ? full : '<a class="plink" href="#/player/' + encodeURIComponent(p.id) + '" data-pid="' + esc(p.id) + '" aria-label="' + esc(p.n) + '"><span class="fx-wide">' + esc(p.n) + '</span><span class="fx-narrow">' + esc(sn) + '</span></a>';
    return ui.pcell(p, { pos: true }).replace(full, link).replace('<span class="faint small">', '<span class="faint small"><span class="fx-narrow">' + esc(p.fd ? 'F/D' : p.pos) + ' · </span>');
  }
  function rowHtml(p, slot, wi, mine) {
    var E = DP.E;
    if (!p) return '<tr class="fxemptyrow"><td><span class="fxslot s-' + slot + '">' + FX.SLOT_SHORT[slot] + '</span></td><td colspan="5" class="faint small">Empty</td><td></td></tr>';
    var g = E.games(p, wi), y = p.ytd, l = p.l14;
    var season = !y ? '<span class="faint">–</span>' : p.G ? y[1] + 'W · ' + U.rate(y[3]) : y[2] + '-' + y[3] + '<span class="faint fx-wide"> (' + y[0] + ')</span>';
    var l14 = !l ? '<span class="faint">–</span>' : p.G ? l[1] + 'W' : (l[2] + l[3]) + (l[2] + l[3] === 1 ? ' pt' : ' pts');
    var act = '';
    if (mine) {
      // on phones the slot pill does these (the action column is off to the side there)
      if (sel === p.id) act = '<button class="btn sm primary fx-wide" type="button" data-sel="' + esc(p.id) + '" aria-pressed="true" aria-label="Moving ' + esc(p.n) + ': pick who to swap him with, or press again to cancel">Moving…</button>';
      else if (sel) { var sp = E.byId[sel], from = FX.slot(sp); act = slot !== from && !FX.canSlot(sp, slot) && !FX.canSlot(p, from) ? '<button class="btn sm fx-wide" type="button" data-swap="' + esc(p.id) + '" aria-label="Swap ' + esc(p.n) + ' with ' + esc(sp.n) + '">⇄ Swap</button>' : ''; }
      else act = '<button class="btn sm fx-wide" type="button" data-sel="' + esc(p.id) + '" aria-label="Move ' + esc(p.n) + '">Move</button> <button class="btn sm ghost" type="button" data-drop="' + esc(p.id) + '" aria-label="Drop ' + esc(p.n) + '" title="Drop">✕</button>';
    }
    // the slot pill is the move control too (on a phone the action column is off to the side): tap to pick him up,
    // then tap another player's pill to swap
    var pill = '<span class="fxslot s-' + slot + '">' + FX.SLOT_SHORT[slot] + '</span>';
    if (mine && (!sel || sel === p.id)) pill = '<button class="fxslot fxslot-b s-' + slot + '" type="button" data-sel="' + esc(p.id) + '" aria-pressed="' + (sel === p.id) + '" aria-label="' + (sel === p.id ? 'Cancel moving ' : 'Move ') + esc(p.n) + '" title="' + (sel === p.id ? 'Cancel' : 'Move') + '">' + FX.SLOT_SHORT[slot] + ' ⇅</button>';
    else if (mine && /data-swap/.test(act)) pill = '<button class="fxslot fxslot-b fxslot-sw s-' + slot + '" type="button" data-swap="' + esc(p.id) + '" aria-label="Swap with ' + esc(p.n) + '" title="Swap">⇄ ' + FX.SLOT_SHORT[slot] + '</button>';
    return '<tr class="' + (sel === p.id ? 'fxsel' : '') + '"><td>' + pill + '</td><td>' + rosCell(p) + (FX.graduated(p) ? ' <span class="badge warn" title="Reached the MNR career-games line">grad</span>' : '') + (FX.st().block[p.id] ? ' <span class="badge info">on the block</span>' : '') + '</td>' +
      '<td class="num">' + (g.N ? g.N + DP.avTag(p, wi) + DP.oppTag(p, g) : '<span class="faint">0</span>') + '</td><td class="num">' + season + '</td><td class="num fxc-l14">' + l14 + '</td><td class="fxc-k">' + FX.kTxt(p) + '</td><td class="nowrap">' + act + '</td></tr>';
  }
  // Contracts view: every player's salary by season, as on the league's contract sheet, with the year his deal ends
  // (RFA or UFA, from the sheet), MNR players who have graduated (ELC or drop this offseason), and the season totals.
  function contractsHtml(t) {
    var E = DP.E, ps = FX.roster(t).slice(), NY = 2;
    var isMnr = function (p) { return FX.k(p).ct === 'MNR'; };
    ps.forEach(function (p) { FX.k(p).cy.forEach(function (v, y) { if (v !== null && v !== undefined && y + 1 > NY) NY = y + 1; }); });
    NY = Math.min(NY, E.YEARS.length);
    var tot = function (p) { var n = 0; FX.k(p).cy.forEach(function (v) { if (typeof v === 'number') n += v; }); return n; };
    ps.sort(function (a, b) { return isMnr(a) - isMnr(b) || FX.sal(b, 0) - FX.sal(a, 0) || tot(b) - tot(a) || (a.n < b.n ? -1 : 1); });
    var cell = function (p, y) {
      var k = FX.k(p), v = k.cy[y], sl = FX.slot(p);
      if (k.ct === 'MNR' && y > 0) return y === 1 ? '<td class="num">' + (FX.graduated(p) ? '<span class="badge warn" title="Reached the career-games line: signs his ELC ($1.5M) or is dropped this offseason">ELC</span>' : '<span class="faint" title="Stays at $0 in the minors until he reaches the career-games line">MNR</span>') + '</td>' : '<td></td>';
      if (typeof v === 'number') return '<td class="num' + (y === 0 && !FX.countsToCap(sl) ? ' faint' : '') + '"' + (y === 0 && !FX.countsToCap(sl) ? ' title="' + (sl === 'IR' ? 'On IR' : 'In the minors') + ': off this season\'s cap"' : '') + '>' + (v ? U.m(v, 2) : '$0') + '</td>';
      if (v === 'RFA' || v === 'UFA') return '<td class="num"><span class="badge ' + (v === 'RFA' ? 'info' : 'warn') + '" title="' + (v === 'RFA' ? 'Restricted free agent: you can keep him at the league\'s RFA price' : 'Unrestricted free agent: he goes to the auction') + '">' + v + '</span></td>';
      return '<td></td>';
    };
    var yrs = E.YEARS.slice(0, NY);
    var h = '<div class="card flush"><div class="tbl-wrap"><table class="t fxk-grid"><thead><tr><th>Player</th><th>Deal</th>' + yrs.map(function (y) { return '<th class="num">' + y + '</th>'; }).join('') + '</tr></thead><tbody>';
    var lastM = false;
    ps.forEach(function (p) {
      if (isMnr(p) && !lastM) { lastM = true; h += '<tr class="fxgrp"><th colspan="' + (NY + 2) + '">Minor-league contracts <span class="faint small">$0 until they reach ' + E.RULES.gradSkater + ' career NHL games (goalies ' + E.RULES.gradGoalie + ')</span></th></tr>'; }
      var sl = FX.slot(p);
      h += '<tr><td>' + rosCell(p) + (sl === 'IR' || (sl === 'MIN' && !isMnr(p)) ? ' <span class="fxslot s-' + sl + '">' + FX.SLOT_SHORT[sl] + '</span>' : '') + '</td><td>' + ui.pill(FX.k(p).ct) + '</td>' + yrs.map(function (_, y) { return cell(p, y); }).join('') + '</tr>';
    });
    var C = yrs.map(function (_, y) { return FX.cap(t, y); }), anyDead = C.some(function (c) { return c.dead; });
    var foot = function (l, f, cls) { return '<tr class="' + (cls || '') + '"><th colspan="2">' + l + '</th>' + C.map(function (c, y) { return '<td class="num">' + f(c, y) + '</td>'; }).join('') + '</tr>'; };
    h += '</tbody><tfoot>' + foot('Payroll', function (c) { return mc(c.pay); }) + (anyDead ? foot('Dead cap', function (c) { return c.dead ? mc(c.dead) : '–'; }) : '') +
      foot('Cap', function (c) { return mc(c.cap); }) + foot('Space', function (c) { return '<b class="' + (c.space < 0 ? 'bad' : '') + '">' + mc(c.space) + '</b>'; }, 'fxk-space') + '</tfoot></table></div></div>';
    // what ends after this season: the offseason's to-do list
    var rfa = [], ufa = [], grad = [];
    ps.forEach(function (p) { var v = FX.k(p).cy[1]; if (isMnr(p)) { if (FX.graduated(p)) grad.push(p); } else if (v === 'RFA') rfa.push(p); else if (v === 'UFA') ufa.push(p); });
    var names = function (L) { return L.map(function (p) { return ui.plink(p) + ' <span class="faint">' + U.m(FX.sal(p, 0), 1) + '</span>'; }).join(', '); };
    h += '<div class="card" style="margin-top:14px"><h2>Ending after ' + E.YEARS[0] + '</h2>' + (rfa.length + ufa.length + grad.length ?
      '<ul class="small fxk-end">' + (rfa.length ? '<li><span class="badge info">RFA</span> ' + names(rfa) + '</li>' : '') + (ufa.length ? '<li><span class="badge warn">UFA</span> ' + names(ufa) + '</li>' : '') +
      (grad.length ? '<li><span class="badge warn">ELC</span> ' + grad.map(function (p) { return ui.plink(p); }).join(', ') + ' <span class="faint">(graduated: sign his ELC or drop him)</span></li>' : '') + '</ul>' +
      (t === FX.me() && FX.st().off && FX.offLocked && FX.offLocked(t) ? '<p class="small">🔒 Your decisions for these players are locked in: see or change them in the <a href="' + U.hash('app-off') + '">Offseason Center</a>.</p>' : t === FX.me() ? '<p class="small">Decide on them in the <a href="' + U.hash('app-off') + '">Offseason Center</a>: RFA and ELC prices come from the league formulas.</p>' : '<p class="small faint">Their team decides on them in the Offseason Center (RFA and ELC prices come from the league formulas).</p>') : '<p class="small muted">No contracts end this season.</p>') +
      '<p class="small faint">Salaries and end years are the league contract sheet\'s (plus any changes made in ' + FX.sb('this sandbox', 'the app') + '). This season, IR and minors players (greyed) don\'t count against the cap.</p></div>';
    // the grid above is the contract sheet as it stands; the practice offseason (decisions, auction, draft) is next season's
    var N = practiced(t);
    if (N) {
      var auW = N.rows.filter(function (r) { return r.au; }), drW = N.rows.filter(function (r) { return /^Drafted/.test(r.how); });
      h += '<div class="card" style="margin-top:14px"><h2>🔮 ' + esc(E.YEARS[1]) + ' after the ' + FX.sb('practice offseason', 'offseason so far') + '</h2><p class="small">Payroll ' + U.m(N.pay, 1) + ' · space ' + U.m(N.space, 1) + ' · roster ' + N.n + ' + ' + N.mnr + ' in the minors' +
        (auW.length ? ' · won at the auction: ' + auW.map(function (r) { return esc(r.p.n) + ' <span class="faint">' + U.m(r.sal, 2) + ' × ' + (r.thru || 1) + 'y</span>'; }).join(', ') : '') +
        (drW.length ? ' · drafted: ' + drW.map(function (r) { return esc(r.p.n); }).join(', ') : '') + '.</p><p class="small faint">The contract grid above shows the contracts as they stand today. What the offseason rooms and your decisions change appears here and in the <a href="' + U.hash('app-off') + '">Offseason Center</a>.</p></div>';
    }
    return h;
  }
  // next season as the practice offseason (decisions, auction, draft) leaves it; null when nothing was practiced
  function practiced(t) {
    var s0 = FX.st();
    return FX.next27 && (s0.au || s0.dr || Object.keys((s0.off || {}).dec || {}).length) ? FX.next27(t) : null;
  }
  function capTable(t) {
    var E = DP.E, N = practiced(t);
    return '<div class="tbl-wrap"><table class="t fxcap"><thead><tr><th>Season</th><th class="num">Payroll</th><th class="num">Dead</th><th class="num">Cap</th><th class="num">Space</th></tr></thead><tbody>' +
      [0, 1, 2, 3].map(function (y) { var c = FX.cap(t, y); return '<tr><td>' + E.YEARS[y] + '</td><td class="num">' + U.m(c.pay, 1) + '</td><td class="num">' + (c.dead ? U.m(c.dead, 2) : '–') + '</td><td class="num">' + U.m(c.cap, 1) + '</td><td class="num ' + (c.space < 0 ? 'bad' : '') + '"><b>' + U.m(c.space, 2) + '</b></td></tr>'; }).join('') +
      '</tbody></table></div><p class="small faint">This season: IR and Minors slots don\'t count. Later seasons count every contract as it stands today.</p>' +
      (N ? '<p class="small">🔮 ' + E.YEARS[1] + ' after ' + FX.sb('your practice offseason', 'the offseason so far') + ': payroll ' + U.m(N.pay, 1) + ', space ' + U.m(N.space, 2) + ' (<a href="' + U.hash('app-team', null, { t: t === FX.me() ? undefined : t, v: 'k' }) + '">Contracts</a>).</p>' : '');
  }
  function picksHtml(t) {
    var pk = FX.picksOf(t).sort(function (a, b) { return a.year - b.year || a.round - b.round; });
    if (!pk.length) return '<p class="muted small">No picks from 2027 on.</p>';
    return '<div class="fxpicks">' + pk.map(function (x) { return '<span class="fxpk" title="' + esc(x.year + ' round ' + x.round + (x.orig !== t ? ', from ' + U.teamName(x.orig) : '')) + '">' + x.year + ' R' + x.round + (x.orig !== t ? ' <span class="faint">' + esc(U.teamAbbr(x.orig)) + '</span>' : '') + '</span>'; }).join('') + '</div>';
  }
  function dropDialog(p) {
    var pr = FX.promised(p.id);
    if (pr) { ui.modal('<h2>Drop ' + esc(p.n) + '?</h2><div class="callout warn small">' + esc(p.n) + ' is ' + esc(pr) + ': he can\'t be dropped until that deal is settled (approved, vetoed or backed out of).</div>'); return; }
    var dead = FX.deadOf(p), k = FX.k(p);
    // the Drop button this came from: after the drop the focus goes to the next one in the same list (eleventh usability test)
    var op = document.activeElement, opAll = op && op.dataset && op.dataset.drop ? U.qsa('[data-drop]').filter(function (x) { return x.tagName === 'BUTTON'; }) : [], opAt = opAll.indexOf(op);
    // an offseason call made for him goes with him (eleventh usability test: the dialog didn't say)
    var dec = FX.decOf ? FX.decOf(p) : null, decTxt = dec ? (dec.walk ? 'letting him go' : dec.release ? 'releasing him' : dec.elc ? 'signing his ELC' : dec.price ? 're-signing him at ' + U.m(dec.price, 2) + ' for ' + dec.L + ' yr' + (dec.L > 1 ? 's' : '') : 'your call on him') : '';
    ui.modal('<h2>Drop ' + esc(p.n) + '?</h2><p>' + ui.pill(k.ct) + ' ' + (k.ct === 'MNR' ? '$0' : U.m(k.cy[0] || 0, 2)) + '. ' + (dead.some(function (v) { return v > 0; }) ? 'Dropping ' + (k.ct === 'BID' ? 'a ' : 'an ') + esc(k.ct) + ' contract leaves ' + Math.round(DP.E.RULES.deadCapPct * 100) + '% of every remaining year on your cap: <b>' + dead.map(function (v, i) { return v > 0 ? DP.E.YEARS[i] + ' ' + U.m(v, 2) : null; }).filter(Boolean).join(', ') + '</b> (' + esc(FX.deadText(dead)) + ').' : 'No dead cap (' + esc(k.ct) + ' contracts can be dropped for free).') + '</p><p class="small muted">' + (FX.st().set.waiverHours > 0 ? 'He goes on waivers for ' + FX.st().set.waiverHours + ' hours' + (FX.st().set.autoRun === false ? ' (or until the next waiver run)' : '') + ': other teams can claim him, you can\'t, and then he is a free agent.' : 'He goes straight to free agency (the commissioner set no waiver period).') + '</p>' + (decTxt ? '<p class="small">📝 Your offseason decision on him (' + esc(decTxt) + ') no longer applies once he\'s gone.</p>' : '') + '<div class="controls"><button class="btn primary" type="button" id="fxdrop-ok">Drop him</button><button class="btn" type="button" id="fxdrop-no">Keep</button></div>');
    U.qs('#fxdrop-ok').addEventListener('click', function () {
      // a starter dropped: the best bench player who can play his spot moves up, as with Drop & add
      var t0 = FX.owner(p), sl0 = FX.slot(p), u = FX.undoable(), err = FX.drop(p), up = err ? null : FX.fillSpot(t0, sl0), undo = err ? null : u.arm(); ui.closeModal();
      FX.toast(err || p.n + ' dropped' + (FX.onWaivers(p) ? ': on waivers for ' + FX.st().set.waiverHours + ' hours' : '') + (up ? '. ' + up.n + ' moved up from the bench to take his spot' : ''), undo ? 'Undo' : null, function () { if (undo()) { FX.toast(p.n + ' is back on your roster'); FX.rerender(); } });
      FX.rerender();
      if (!err && opAt >= 0) setTimeout(function () { var L = U.qsa('[data-drop]').filter(function (x) { return x.tagName === 'BUTTON'; }); var n = L[Math.min(opAt, L.length - 1)]; if (n) n.focus(); }, 60);
    });
    U.qs('#fxdrop-no').addEventListener('click', function () { ui.closeModal(); });
  }
  FX.dropDialog = dropDialog;

  // ================================================================== Matchup
  DP.pages['app-match'] = {
    title: 'Matchup · app prototype',
    render: function (el, hsh) {
      var E = DP.E, me = FX.me(), wk = FX.week(), sc = DP.league.score;
      var n = +hsh.q.w || (sc && sc.week) || wk.cur + 1; n = Math.max(1, Math.min(E.NW, n));
      var games = weekGames(n), t = hsh.q.t || me || (games[0] && games[0][1]);
      var g = games.filter(function (x) { return x[1] === t || x[2] === t; })[0];
      var h = FX.head('🥊 Matchup', 'Head to head in all 15 categories. Live during the week (NHL stats, updated through the night), final once it ends, projected for weeks ahead (each team\'s lineup in this app × games that week).');
      h += '<div class="controls"><button class="btn sm" type="button" data-wk="' + (n - 1) + '"' + (n <= 1 ? ' disabled' : '') + ' aria-label="Previous week">◀</button><b>Week ' + n + '</b> <span class="small muted">' + esc(fmtRange(n)) + '</span><button class="btn sm" type="button" data-wk="' + (n + 1) + '"' + (n >= E.NW ? ' disabled' : '') + ' aria-label="Next week">▶</button><label>Team ' + ui.teamSelect('fxm-team', t) + '</label></div>' + (FX.weekNote(n - 1) ? '<p class="small muted">📅 Week ' + n + ' is ' + esc(FX.weekNote(n - 1)) + '.</p>' : '');
      if (!g) {
        // a playoff week: this team's playoff matchup as the app scores it (FX.ownPlayoffs), when it has one
        var pg = null, PO = E.weeks[n - 1] && E.weeks[n - 1].po && FX.ownPlayoffs && FX.glReady() ? FX.ownPlayoffs() : null;
        (PO ? PO.rounds : []).forEach(function (rd) { if (rd.w === n - 1) rd.games.forEach(function (x) { if (x.a === t || x.b === t) pg = x; }); });
        if (pg && !pg.pending) {
          var sd = function (x) { return PO.seeds.indexOf(x) + 1; };
          h += '<div class="card"><h2>🏆 Playoffs, week ' + n + '</h2><p>' + sd(pg.a) + '. ' + FX.chip(pg.a) + ' vs ' + sd(pg.b) + '. ' + FX.chip(pg.b) + (pg.win ? ' · <b>' + esc(U.teamName(pg.win)) + ' go through</b>' + (pg.sa.W === pg.sb.W ? ' (tied, the higher seed)' : '') : '') + '</p><p class="small"><a href="#/app-league">The bracket →</a></p></div>' + ownCard(pg.a, pg.b, n);
        } else if (E.weeks[n - 1] && E.weeks[n - 1].po && FX.ownPlayoffs && !FX.glReady()) h += '<div class="card fxown" id="fxown-wait"><p class="small muted">📒 Loading the NHL game logs for the playoff scoring…</p></div>';
        else h += '<div class="card"><p class="muted">' + esc(U.teamName(t)) + ' has no ' + (E.weeks[n - 1] && E.weeks[n - 1].po ? 'playoff matchup scored by this app' : 'regular-season matchup') + ' in week ' + n + (E.weeks[n - 1] && E.weeks[n - 1].po ? ' (see the bracket on <a href="#/app-league">Standings</a>)' : '') + '.</p></div>';
        el.innerHTML = h; FX.wire(el); wireMatch(el, n, t);
        if (U.qs('#fxown-wait', el)) FX.glLoad(function () { if (U.qs('#fxown-wait', el)) FX.rerender(); });
        return;
      }
      var a = g[1] === t ? g[1] : g[2], b = g[1] === t ? g[2] : g[1], Lv = liveFor(a, b, n), P = null;
      if (!Lv) P = projFor(a, b, n - 1);
      var sa = Lv ? Lv.sa : U.fmt(P.ea, 1), sb = Lv ? Lv.sb : U.fmt(15 - P.ea, 1);
      var state = Lv ? (Lv.final ? 'Final' : 'Live') : 'Projected';
      h += '<div class="card fxscore"><div class="fxs-team" style="--tc:' + U.teamColor(a) + '">' + U.teamBadge(a, 'lg') + '<div><b>' + esc(U.teamName(a)) + '</b><div class="small muted">' + recOf(a) + '</div></div><span class="fxs-n">' + sa + '</span></div>' +
        '<div class="fxs-mid"><span class="badge ' + (state === 'Live' ? 'bad' : state === 'Final' ? '' : 'info') + '">' + state + '</span>' + (Lv && Lv.st ? '<div class="small faint">' + Lv.st + ' tied</div>' : '') + (Lv && Lv.o && !Lv.final ? '<div class="small" title="Chance to win, tie or lose the week (HQ model: the stats so far plus each lineup\'s games left)">Win ' + U.pct(Lv.o.win, 0) + ' · Tie ' + U.pct(Lv.o.tie !== undefined ? Lv.o.tie : Math.max(0, 1 - Lv.o.win - Lv.o.loss), 0) + ' · Loss ' + U.pct(Lv.o.loss, 0) + '</div>' : '') +
          // a week still to come: the same three numbers from 2,000 simulated weeks of these two lineups (HQ model)
          (P ? (function () { var mc = E.simWeek(P.A, P.B, 2000, (n - 1) * 31 + 11); return '<div class="small" title="Chance to win, tie or lose the week with these lineups (HQ model: 2,000 simulated weeks)">Win ' + U.pct(mc.win, 0) + ' · Tie ' + U.pct(mc.tie, 0) + ' · Loss ' + U.pct(mc.loss, 0) + '</div>'; })() : '') + '</div>' +
        '<div class="fxs-team r" style="--tc:' + U.teamColor(b) + '"><span class="fxs-n">' + sb + '</span><div><b>' + esc(U.teamName(b)) + '</b><div class="small muted">' + recOf(b) + '</div></div>' + U.teamBadge(b, 'lg') + '</div></div>';
      // a week this app locked: its own scoring of the two locked lineups (fx-score.js)
      if (FX.scoreWeek && (FX.st().lus || {})[n - 1]) h += FX.glReady() ? ownCard(a, b, n) : '<div class="card fxown" id="fxown-wait"><p class="small muted">📒 Loading the NHL game logs for the league\'s own scoring…</p></div>';
      // a finished week whose official (Fantrax) score differs from the rebuilt categories says so
      if (Lv && Lv.g && Lv.g.off && DP.offNote) h += DP.offNote(Lv.w, Lv.g);
      // goalie minimum: under it, a team loses the goalie categories it decides (E.GMIN: GAA and SV%, as Fantrax scores it)
      if (Lv && Lv.o && typeof Lv.o.ggpA === 'number') {
        var mg = E.RULES.goalieMinGP || 2, ga = Lv.o.ggpA, gb = Lv.o.ggpB, W = !Lv.final && DP.goalieWatch ? DP.goalieWatch(sc).filter(function (x) { return x.t === a || x.t === b; }) : [];
        h += W.length ? DP.goalieWatchHtml(W) : '<p class="small muted">🥅 Goalie games: ' + esc(U.teamAbbr(a)) + ' ' + ga + ' · ' + esc(U.teamAbbr(b)) + ' ' + gb + ' (minimum ' + mg + ', or ' + esc(E.gMinLabel()) + (E.nGMIN === 1 ? ' is' : ' are') + ' lost)' + (Lv.final && (ga < mg || gb < mg) ? ': <b>' + [ga < mg ? U.teamAbbr(a) : '', gb < mg ? U.teamAbbr(b) : ''].filter(Boolean).join(' and ') + ' missed it</b>' : '') + '.</p>';
      }
      // category table
      var rows = E.CATS.map(function (cat, c) {
        var va, vb, pa, pb, pw = null, res = null;
        if (Lv && Lv.o) { var x = Lv.o.cats[c]; va = x.a; vb = x.b; pa = x.pa; pb = x.pb; pw = Lv.final ? null : x.pw + x.pt / 2; }
        else if (Lv && Lv.r) { var vec = Lv.w.vec; va = vec[a][c]; vb = vec[b][c]; res = Lv.r[c]; }
        else { var mu = E.catVec(P.A).mu, mv = E.catVec(P.B).mu; pa = mu[c]; pb = mv[c]; pw = P.pr[c].w + P.pr[c].t / 2; }
        var lead = va !== undefined && va !== null && vb !== null && vb !== undefined && va !== vb ? ((cat.low ? va < vb : va > vb) ? 'a' : 'b') : res === 1 ? 'a' : res === -1 ? 'b' : '';
        if (res !== null) lead = res === 1 ? 'a' : res === -1 ? 'b' : '';   // -2: both missed the goalie minimum, no winner
        if (Lv && Lv.o && Lv.final && E.GMIN[c]) { var mgp = E.RULES.goalieMinGP, fa = Lv.o.ggpA < mgp, fb = Lv.o.ggpB < mgp; if (fa || fb) lead = fa && fb ? '' : fa ? 'b' : 'a'; }
        return '<tr><td class="num ' + (lead === 'a' ? 'fxwin' : '') + '">' + (va !== undefined ? fmtCat(c, va) : '') + (pa !== undefined && pa !== null && !(Lv && Lv.final) ? ' <span class="faint small">→ ' + fmtCat(c, pa) + '</span>' : '') + '</td>' +
          '<th title="' + esc(cat.name) + '">' + cat.l + (pw !== null ? '<div class="fxcp" role="img" aria-label="' + esc(U.teamAbbr(a)) + ' ' + Math.round(pw * 100) + '% to win ' + esc(cat.l) + '"><span style="width:' + Math.round(pw * 100) + '%"></span></div><div class="fxcpn small' + (pw > 0.35 && pw < 0.65 ? ' fxclose' : ' faint') + '">' + Math.round(pw * 100) + '%' + (pw > 0.35 && pw < 0.65 ? ' · close' : '') + '</div>' : '') + '</th>' +
          '<td class="num ' + (lead === 'b' ? 'fxwin' : '') + '">' + (vb !== undefined ? fmtCat(c, vb) : '') + (pb !== undefined && pb !== null && !(Lv && Lv.final) ? ' <span class="faint small">→ ' + fmtCat(c, pb) + '</span>' : '') + '</td></tr>';
      }).join('');
      h += '<div class="grid g2" style="margin-top:14px"><div class="card"><h2>Categories</h2><div class="hint">' + (Lv && !Lv.final ? 'Now → projected final. The bar and % under each category are ' + esc(U.teamAbbr(a)) + '\'s chance to win it (35-65% is marked close).' : Lv ? 'Final totals; the winner of each category is highlighted. A team under ' + E.RULES.goalieMinGP + ' goalie GP loses ' + esc(E.gMinLabel()) + '.' : 'Projected totals with each team\'s current lineup in this app. The bar and % are ' + esc(U.teamAbbr(a)) + '\'s chance to win the category (35-65% is marked close).') + '</div><div class="tbl-wrap"><table class="t fxcats"><thead><tr><th class="num">' + esc(U.teamAbbr(a)) + '</th><th></th><th class="num">' + esc(U.teamAbbr(b)) + '</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
      h += '<div class="card"><h2>Players this week</h2>' + (me && (a === me || b === me) && wk.lock === n - 1 ? '<p class="small"><a href="#/app-team">🧢 Set your week ' + n + ' lineup →</a> (locks ' + esc(FX.etTime(wk.lockAt)) + ')</p>' : '') + '<div class="hint">' + (sc && sc.week === n ? (sc.final ? 'The real league\'s lineups, as each team locked them on Fantrax (the league still plays there; lineups set in this app don\'t change them), with their NHL stats for the week.' : 'The real league\'s lineups, as each team locked them on Fantrax (the league still plays there; lineups set in this app don\'t change them): NHL stats so far this week and the games each player has left (' + (FX.liveStale() ? '◌ = was playing at the last live update, ' + esc(FX.asOfTime()) : '● = playing right now') + ').') : n - 1 < wk.cur || (sc && n < sc.week) ? 'Lineup lines for finished weeks are on the Live Scoreboard in HQ.' : 'Each team\'s lineup in this app and its NHL games that week.') + '</div>' + playersBox(a, b, n) + '</div></div>';
      h += '<div class="card" style="margin-top:14px"><h2>Around the league · week ' + n + '</h2><div class="fxmatches">' + games.filter(function (x) { return x !== g; }).map(function (x) { return matchCard(x[1], x[2], n, me); }).join('') + '</div></div>';
      el.innerHTML = h; FX.wire(el); wireMatch(el, n, t);
      if (U.qs('#fxown-wait', el)) FX.glLoad(function () { if (U.qs('#fxown-wait', el)) FX.rerender(); });
    }
  };
  // the league's own scoring of a week this app locked: both locked lineups x the NHL game logs
  function ownCard(a, b, n) {
    var E = DP.E, s = FX.scoreWeek(n - 1); if (!s) return '';
    var g = s.games.filter(function (x) { return (x.a === a && x.b === b) || (x.a === b && x.b === a); })[0];
    // a playoff matchup isn't in the regular-season schedule: the two locked lineups head to head
    if (!g && E.weeks[n - 1] && E.weeks[n - 1].po && s.vec[a] && s.vec[b]) { var r0 = E.catResults(s.vec[a], s.vec[b]); g = { a: a, b: b, r: r0, sa: FX.wlt(r0, 1), sb: FX.wlt(r0, -1) }; }
    if (!g) return '';
    var fl = g.a !== a, ra = fl ? g.sb : g.sa, rb = fl ? g.sa : g.sb, va = s.vec[a], vb = s.vec[b];
    var thru = s.thru !== null ? E.dateOfDay(Math.min(s.thru, E.dayIndex(E.weeks[n - 1].end))).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '';
    var rows = E.CATS.map(function (cat, c) {
      var r = g.r[c]; if (fl && (r === 1 || r === -1)) r = -r;
      return '<tr><td class="num ' + (r === 1 ? 'fxwin' : '') + '">' + fmtCat(c, va[c]) + '</td><th title="' + esc(cat.name) + '">' + cat.l + '</th><td class="num ' + (r === -1 ? 'fxwin' : '') + '">' + fmtCat(c, vb[c]) + '</td></tr>';
    }).join('');
    var nLeft = Object.keys(s.left || {}).filter(function (id) { return s.left[id][0] === a || s.left[id][0] === b; }).length;
    var lockAt = s.at ? new Date(s.at).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) + ' ET' : '';
    return '<details class="card fxown" open><summary><b>📒 The league\'s own scoring</b> <span class="badge ' + (s.final ? '' : 'bad') + '">' + (s.final ? 'Final' : s.live && s.live.live && !FX.liveStale() ? '🔴 Live' : 'So far') + '</span> ' +
      '<b>' + esc(U.teamAbbr(a)) + ' ' + ra.W + '-' + ra.L + '-' + ra.T + '</b> <span class="faint">vs</span> <b>' + esc(U.teamAbbr(b)) + ' ' + rb.W + '-' + rb.L + '-' + rb.T + '</b></summary>' +
      '<div class="tbl-wrap"><table class="t fxcats"><thead><tr><th class="num">' + U.teamBadge(a, 'sm') + '</th><th>Cat</th><th class="num">' + U.teamBadge(b, 'sm') + '</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<details class="fxownpl"><summary class="small"><b>Starters\' lines</b>' + (nLeft ? ' <span class="faint">(' + nLeft + ' left mid-week)</span>' : '') + '</summary>' + ownLines(s, a, n) + ownLines(s, b, n) + '</details>' +
      '<p class="small faint">This app locked both lineups ' + (lockAt ? 'at ' + esc(lockAt) : 'at the lock') + ' and scores the week itself: every game a locked starter played (one dropped or traded mid-week counts through the day of the move), from the NHL game logs' + (thru ? ' through ' + esc(thru) : '') + (s.live ? ', plus tonight\'s games from the live feed (' + (s.live.live ? s.live.live + ' in progress' : 'final') + ', as of ' + esc(FX.asOfTime()) + (FX.liveStale() ? '; the feed hasn\'t updated for over 30 minutes' : '') + '; the nightly log replaces them in the morning)' : '') + ' (Cor counted from the NHL play-by-play, as on the live scoreboard). ' +
      'Checked on weeks 1–10 of this season (Dec 2026): the same totals as the live scoreboard in every category, and the same matchup records as Fantrax\'s official ones in 68 of 70 (the other 2 were near-ties in a category).</p></details>';
  }
  // each locked starter's week for one team (the app's scoring): his line, and the day he left if he was dropped or
  // traded mid-week (his games after it don't count)
  function ownLines(s, t, n) {
    var E = DP.E, lu = ((FX.st().lus || {})[n - 1] || {}).t || {}, mine = lu[t] || {}, pl = s.pl[t] || {}, left = s.left || {};
    var ord = { F: 0, D: 1, G: 2 }, f1 = function (x) { return U.fmt(x, x % 1 ? 1 : 0); };
    var day = function (d) { return E.dateOfDay(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }); };
    var ids = Object.keys(mine).filter(function (id) { return E.byId[id]; }).sort(function (x, y) { return ord[mine[x]] - ord[mine[y]] || E.byId[x].n.localeCompare(E.byId[y].n); });
    var row = function (id) {
      var p = E.byId[id], L = pl[id], txt;
      if (!L) txt = '<span class="faint">no games</span>';
      else if (p.G) txt = L[0] + ' GP · ' + L[1] + ' W · ' + (L[5] > 0 ? (L[2] * 60 / L[5]).toFixed(2) : '–') + ' GAA · ' + (L[3] > 0 ? U.rate((L[3] - L[2]) / L[3]) : '–') + ' SV%' + (L[4] ? ' · ' + L[4] + ' SO' : '');
      else txt = L[0] + ' GP · ' + L[1] + 'G ' + L[2] + 'A · ' + L[4] + ' SOG · ' + L[6] + ' H · ' + L[7] + ' B · ' + L[8] + ' Tk · ' + f1(L[9]) + ' Cor' + (L[3] ? ' · ' + L[3] + ' PIM' : '') + (L[5] ? ' · ' + L[5] + ' STP' : '');
      var lf = left[id] && left[id][0] === t ? ' <span class="badge bad" title="His games after that day don\'t count">' + esc(left[id][2]) + ' ' + esc(day(left[id][1])) + '</span>' : '';
      return '<tr><td><span class="faint">' + mine[id] + '</span> ' + esc(p.n) + lf + '</td><td class="small">' + txt + '</td></tr>';
    };
    return '<h4 class="small" style="margin:.6rem 0 .2rem">' + U.teamBadge(t, 'sm') + ' ' + esc(U.teamName(t)) + '</h4><div class="tbl-wrap"><table class="t"><tbody>' + ids.map(row).join('') + '</tbody></table></div>';
  }
  function recOf(t) { var r = (DP.league.standings || []).filter(function (x) { return x.t === t; })[0]; return r ? r.W + '-' + r.L + '-' + r.T + ' · ' + U.ord(r.rank) : ''; }
  function wireMatch(el, n, t) {
    U.qsa('[data-wk]', el).forEach(function (b) { b.addEventListener('click', function () { DP.go('app-match', null, { w: b.dataset.wk, t: t }); }); });
    var s = U.qs('#fxm-team', el); if (s) s.addEventListener('change', function (e) { DP.go('app-match', null, { w: n, t: e.target.value }); });
  }
  // one player's projected line for a week (HQ model), in the categories he adds to
  function projLine(p, wi) {
    var E = DP.E, o = {}; o[p.id] = 1;
    var A = E.teamWeek([p], wi, { only: o, injuries: true }), mu = E.catVec(A).mu, f = function (x) { return U.fmt(x || 0, 1); };
    if (p.G) return A.m.GGP > 0.05 ? '≈' + f(A.m.GGP) + ' starts · ' + f(mu[11]) + ' W · ' + (mu[12] !== null ? U.fmt(mu[12], 2) + ' GAA · ' : '') + (mu[13] !== null ? U.rate(mu[13]) + ' SV% · ' : '') + U.fmt(mu[14] || 0, 2) + ' SO' : 'no starts projected';
    if (!(mu[5] > 0)) return 'no games projected';
    return f(mu[1]) + 'G ' + f(mu[2]) + 'A · ' + f(mu[5]) + ' SOG · ' + f(mu[4]) + ' PIM · ' + f(mu[6]) + ' STP · ' + f(mu[7]) + ' H · ' + f(mu[8]) + ' B · ' + f(mu[9]) + ' Tk · ' + f(mu[10]) + ' Cor';
  }
  // why the optimizer would start one player over another this week, in words that match the numbers
  function whyBetter(pin, pout, wk) {
    if (!pin || !pout) return 'a better projected week, HQ model';
    var E = DP.E, wi = wk.lock !== null ? wk.lock : Math.max(0, wk.cur), gi = E.games(pin, wi).N, go = E.games(pout, wi).N;
    return gi > go ? 'more games: ' + gi + ' vs ' + go : 'a better projected week, HQ model: ' + gi + ' game' + (gi === 1 ? '' : 's') + ' vs ' + go + ', more per game';
  }
  function playersBox(a, b, n) {
    var E = DP.E, sc = DP.league.score, live = sc && sc.week === n && sc.teams;
    var one = function (t) {
      var rows;
      if (live && sc.teams[t]) {
        // every locked starter (one who hasn't played yet included), his line so far and his games left this week
        var pl = sc.teams[t].pl || {}, ids = (sc.teams[t].active || []).slice();
        Object.keys(pl).forEach(function (id) { if (ids.indexOf(id) < 0) ids.push(id); });
        var wi = sc.week - 1, d0 = sc.to ? E.dayIndex(sc.to) + 1 : E.weeks[wi].d0, today = null;
        if (sc.final) d0 = E.weeks[wi].d0 + E.weeks[wi].days;
        else if (sc.live && sc.live.date) { today = { d: E.dayIndex(sc.live.date), left: sc.live.left || {} }; d0 = today.d + 1; }
        var grp = function (p) { return p.G ? 2 : p.slot === 'D' ? 1 : 0; };
        rows = ids.map(function (id) {
          var p = E.byId[id], v = pl[id]; if (!p) return null; var gl = p.G, lf = today && p.nt26 ? today.left[p.nt26] : undefined;
          var left = E.gamesFrom(p, wi, d0, today).N;
          return { p: p, gp: v ? v[0] : 0, left: Math.ceil(left - 1e-9), now: lf > 0 && lf < 1,
            // every category a skater adds to (Pt-D only from a D slot; Cor counted from the NHL play-by-play, ≈ Fantrax's)
            line: !v ? '' : gl ? v[1] + ' W · ' + v[2] + ' GA on ' + v[3] + ' shots' + (v[4] ? ' · ' + v[4] + ' SO' : '') : v[1] + 'G ' + v[2] + 'A' + (p.D && !p.fd && v[1] + v[2] ? ' (Pt-D ' + (v[1] + v[2]) + ')' : '') + ' · ' + v[4] + ' SOG · ' + v[3] + ' PIM · ' + v[5] + ' STP · ' + v[6] + ' H · ' + v[7] + ' B · ' + v[8] + ' Tk · ≈' + U.fmt(v[9] || 0, 1) + ' Cor',
            s: !v ? -1 : gl ? v[1] * 5 + v[3] / 10 : v[1] * 3 + v[2] * 2 + v[4] * 0.3 + v[6] * 0.2 + v[7] * 0.2 };
        }).filter(Boolean).sort(function (x, y) { return grp(x.p) - grp(y.p) || y.s - x.s || y.left - x.left; });
      } else {
        var act = FX.activeIds(t);
        // a week still to come: each starter's projected line (HQ model: his rates x his games x the opponents faced,
        // injuries counted), which is what the team's projected categories add up from
        rows = FX.roster(t).filter(function (p) { return act[p.id]; }).map(function (p) { return { p: p, gp: E.games(p, n - 1).N, line: projLine(p, n - 1), proj: 1, s: E.weeklyValue(p, n - 1) }; }).sort(function (x, y) { return (x.p.G ? 1 : 0) - (y.p.G ? 1 : 0) || y.s - x.s; });
      }
      return '<div><h3 class="small">' + U.teamBadge(t, 'sm') + ' ' + esc(U.teamName(t)) + '</h3><ul class="list-plain small fxpl">' + rows.slice(0, 24).map(function (r) { return '<li>' + ui.pos(r.p) + '<span>' + ui.plink(r.p) + (r.p.inj ? ' ' + ui.injBadge(r.p) : '') + (r.now ? (FX.liveStale() ? ' <span class="faint" title="Was playing when the live feed last updated (' + esc(FX.asOfTime()) + ')">◌</span>' : ' <span class="bad" title="Playing right now">●</span>') : '') + (r.line ? '<br><span class="faint">' + (r.proj ? 'proj. ' : '') + esc(r.line) + '</span>' : r.left !== undefined ? '<br><span class="faint">Not played yet</span>' : '') + '</span><span class="grow"></span><span class="num faint" style="text-align:right">' + r.gp + ' GP' + (r.left !== undefined && !sc.final ? '<br><span class="' + (r.left ? '' : 'faint') + '" title="NHL games left this fantasy week' + (r.now ? ' (including the one being played)' : '') + '">' + r.left + ' left</span>' : '') + '</span></li>'; }).join('') + '</ul></div>';
    };
    return '<div class="grid g2 fxplg">' + one(a) + one(b) + '</div>';
  }

  // ================================================================== Players: free agents, adds, claims
  DP.pages['app-players'] = {
    title: 'Players · app prototype',
    render: function (el, hsh) {
      var E = DP.E, me = FX.me(), s = FX.st(), wk = FX.week(), wi = wk.lock !== null ? wk.lock : wk.cur;
      var h = FX.head('📋 Players', 'Every player in the league\'s pool. Free agents sign an FA contract at ' + U.m(s.set.faSalary, 1) + ' for the rest of the season (unsigned prospects come in on MNR at $0); players on waivers (on Fantrax\'s waiver list, or dropped here in the last ' + (+s.set.waiverHours || 0) + ' hours) take a claim, settled ' + (s.set.autoRun === false ? 'at the next waiver run' : 'when each one\'s waiver period ends') + ', ' + FX.wvOrder() + '. Every add checks the roster limit and the cap.');
      // stat views: a category league picks up players by category, so each view shows every category it can
      var view = hsh.q.v || '', VIEWS = [['', 'Overview'], ['s-ytd', 'Skaters: this season'], ['s-l14', 'Skaters: last 14 days'], ['s-wk', 'Skaters: projected week ' + (wi + 1)], ['s-pg', 'Skaters: projected per game'], ['g-ytd', 'Goalies: this season'], ['g-l14', 'Goalies: last 14 days'], ['g-wk', 'Goalies: projected week ' + (wi + 1)]];
      if (!VIEWS.some(function (x) { return x[0] === view; })) view = '';
      var claims = me ? s.claims.filter(function (c) { return c.team === me; }) : [];
      if (claims.length) h += '<div class="callout small"><b>Your waiver claims</b> (' + (FX.st().set.autoRun === false ? 'awarded at the next waiver run' : 'each settles when that player\'s waiver period ends') + '):<ul class="list-plain fxclaims">' + claims.map(function (c) { var p = E.byId[c.add], d = c.drop && E.byId[c.drop]; return '<li><span class="grow">' + esc(p.n) + (d ? ' <span class="muted">· drops ' + esc(d.n) + ' if it wins</span>' : ' <span class="muted">· no drop</span>') + '</span> <button class="btn sm ghost" type="button" data-reclaim="' + esc(p.id) + '">Change drop</button> <button class="btn sm ghost" type="button" data-unclaim="' + esc(p.id) + '">Cancel claim</button></li>'; }).join('') + '</ul>' + (FX.isCommish() ? '<button class="btn sm" type="button" id="fxp-proc">' + (FX.st().set.autoRun === false ? 'Run waivers now' : 'End every waiver period now') + '</button> <span class="faint">(the commissioner\'s tool: settles every claim now and makes everyone else on waivers a free agent' + (FX.st().set.autoRun === false ? '' : ', without waiting for their waiver periods; the league clock does this on its own when each period ends') + ')</span>' : '<span class="faint">The commissioner runs waivers; every team\'s claims count in waiver order.</span>') + '</div>';
      h += '<div class="card"><div class="fxlab-row"><label class="small muted" for="fxp-v">View</label><select id="fxp-v">' + VIEWS.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === view ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select>' +
        (view ? '<span class="small faint">' + (/wk$/.test(view) ? 'Projected: his rates (HQ model) x his games this week x the opponents faced; GAA and SV% are his projected rates.' : /pg$/.test(view) ? 'Projected per game for the rest of the season (HQ model); players with 10+ games this season or projected.' : /l14$/.test(view) ? 'NHL games in the last 14 days.' : 'This season\'s NHL totals.') + '</span>' : '') + '</div><div id="fxp-t"></div>' +
        // the column headers' tooltips need a mouse: the same words, visible
        '<details class="small fxlegend"><summary>What the columns and badges mean</summary><ul class="small">' +
        '<li><b>Value</b>: this season\'s projected wins above a replacement player (WAR, HQ model). "–" = fewer than 10 NHL games projected.</li>' +
        '<li><b>Dynasty</b>: value over the coming seasons net of salary, with age and contract (HQ model). Below 0 = his contract costs more than he is projected to give back (a star on a big deal can be below 0).</li>' +
        '<li><b>Wk N</b>: NHL games in that fantasy week; ▲ soft / ▼ tough opponents. <b>L14</b>: points (goalies: wins) in the last 14 days.</li>' +
        '<li><span class="badge good">FA</span> free agent: add him now. <span class="badge warn">Waivers</span> recently dropped: put in a claim, awarded ' + FX.wvWhen() + '. ☆ adds him to your watch list.</li>' +
        '<li>Contract words (BID, ELC, MNR, RFA, UFA…) are in the <a href="#/app-rules">Rulebook</a> under "Words used in the app".</li></ul></details></div>' + FX.sandboxNote();
      el.innerHTML = h; FX.wire(el);
      U.qs('#fxp-v', el).addEventListener('change', function (e) { DP.go('app-players', null, { v: e.target.value || undefined }); });
      var pb = U.qs('#fxp-proc', el); if (pb) pb.addEventListener('click', function () { FX.runWaiversAsk('no claim went through (the roster or cap no longer fit, or a team ahead in the order won)'); });
      var rows = E.P.filter(function (p) { return (p.r || FX.owner(p)) && (!view || (view[0] === 'g') === !!p.G) && (view !== 's-pg' || (p.nt26 && ((p.projGP || 0) >= 10 || (p.ytd && p.ytd[0] >= 10)))); });
      // star (watch list) and the add / claim / drop / trade button sit in the player cell, the sticky first column on phones
      // a toggle keeps one name and aria-pressed says whether it is on (the name used to flip to "Remove X from…", read
      // as "Remove X, pressed", and went stale after a click: tenth usability test)
      var watchBtn = function (p) {var on = !!s.watch[p.id]; return '<button class="btn sm ghost" type="button" data-watch="' + esc(p.id) + '" aria-pressed="' + on + '" aria-label="Watch ' + esc(p.n) + '" title="Watch list (on your watch list when filled)">' + (on ? '★' : '☆') + '</button>'; };
      var actBtn = function (p) {
            var o = FX.owner(p);
            if (!me) return '';
            if (!o && claims.some(function (c) { return c.add === p.id; })) return '<button class="btn sm ghost" type="button" data-unclaim="' + esc(p.id) + '" aria-label="Cancel your claim on ' + esc(p.n) + '" title="Cancel your claim">Claimed ✕</button>';
            if (!o) return FX.onWaivers(p) ? '<button class="btn sm" type="button" data-claim="' + esc(p.id) + '" aria-label="Claim ' + esc(p.n) + '">Claim</button>' : '<button class="btn sm primary" type="button" data-add="' + esc(p.id) + '" aria-label="Add ' + esc(p.n) + '">+<span class="fx-wide"> Add</span></button>';
            if (o === me) return '<button class="btn sm ghost" type="button" data-drop="' + esc(p.id) + '" aria-label="Drop ' + esc(p.n) + '">Drop</button>';
            return '<a class="btn sm ghost" href="' + U.hash('app-trades', null, { with: o, get: p.id }) + '">Trade</a>';
      };
      ui.table(U.qs('#fxp-t', el), {
        start: hsh.q.f ? { 0: hsh.q.f } : null,   // #/app-players?f=watch (the watch-list alert) or f=wv
        rows: rows, sort: view ? (view[0] === 'g' ? 'cW' : 'cG') : 'war', page: 50, search: function (p) { return p.n + ' ' + (p.t || '') + ' ' + (FX.owner(p) || 'FA'); }, searchPh: 'Search players…',
        rowCls: function (p) { return FX.owner(p) === me && me ? 'mine' : ''; },
        filters: [{ l: 'Status', def: 'fa', empty: { wv: function () { var h = FX.st().set.waiverHours; return 'Nobody is on waivers right now. ' + (h > 0 ? 'A player a team drops waits here for ' + h + ' hours' + (FX.st().set.autoRun === false ? ' (or until the next waiver run)' : '') + ' before he becomes a free agent.' : 'The commissioner set no waiver period, so dropped players go straight to free agency.') + (DP.E.P.some(function (q) { return q.wv; }) ? '' : ' Fantrax listed nobody on waivers at the last data update (' + U.builtText() + '), so players the real league dropped before then are free agents here, as they are there.'); }, watch: 'Your watch list is empty: tap ☆ next to a player to follow him.' }, opts: [['fa', 'Available'], ['wv', 'On waivers'], ['mnr', 'Available prospects (sign at $0, MNR)'], ['own', 'Rostered'], ['watch', 'My watch list'], ['', 'All']], fn: function (p, v) { var o = FX.owner(p); return v === 'fa' ? !o : v === 'wv' ? FX.onWaivers(p) : v === 'mnr' ? !o && (p.ct === 'MNR' || (p.rk && !p.cgp)) && !FX.graduated(p) : v === 'own' ? !!o : v === 'watch' ? !!s.watch[p.id] : true; } },
          { l: 'Pos', opts: [['', 'All'], ['F', 'F'], ['D', 'D'], ['G', 'G']], fn: function (p, v) { return p.slot === v; } },
          { l: 'Games in week ' + (wi + 1), opts: [['', 'Any'], ['3', '3+ games'], ['4', '4+ games']], fn: function (p, v) { return E.games(p, wi).N >= +v; } }],
        cols: (function () {
          var base = [{ k: 'n', l: 'Player', v: function (p) { return p.n; }, f: function (p) { return '<div class="fxpn">' + watchBtn(p) + actBtn(p) + ui.pcell(p, { pos: true }) + (FX.auTag ? FX.auTag(p) : '') + '</div>'; } },
          { k: 'own', l: 'Status', cls: 'fxc-ph', v: function (p) { return FX.owner(p) || (FX.onWaivers(p) ? 'W' : 'FA'); }, f: function (p) { var o = FX.owner(p); return o ? U.teamBadge(o, 'sm') + ' <span class="small">' + esc(U.teamAbbr(o)) + '</span>' : FX.onWaivers(p) ? '<span class="badge warn">Waivers</span>' : '<span class="badge good">FA</span>'; } }];
          if (!view) return base.concat([
          { k: 'gw', l: 'Wk ' + (wi + 1), cls: 'num', title: 'NHL games this fantasy week (▲ soft / ▼ tough opponents)', v: function (p) { return E.games(p, wi).N; }, f: function (p) { var g = E.games(p, wi); return g.N + DP.oppTag(p, g); } },
          { k: 'ytd', l: 'Season', cls: 'num', title: 'This season: skaters G-A (GP), goalies W and SV%', v: function (p) { return p.ytd ? (p.G ? p.ytd[1] : p.ytd[2] * 2 + p.ytd[3]) : -1; }, f: function (p) { var y = p.ytd; return !y ? '<span class="faint">–</span>' : p.G ? y[1] + 'W · ' + U.rate(y[3]) : y[2] + '-' + y[3] + ' <span class="faint">(' + y[0] + ')</span>'; } },
          { k: 'l14', l: 'L14', cls: 'num fxc-ph', title: 'Last 14 days: skater points, goalie wins', v: function (p) { var l = p.l14; return l ? (p.G ? l[1] : l[2] + l[3]) : -1; }, f: function (p) { var l = p.l14; return l ? (p.G ? l[1] + 'W' : (l[2] + l[3]) + (l[2] + l[3] === 1 ? ' pt' : ' pts')) : '<span class="faint">–</span>'; } },
          { k: 'war', l: 'Value', cls: 'num', title: 'This season\'s projected wins above a replacement player (HQ model). – = fewer than 10 NHL games projected (a player who doesn\'t play would show the whole replacement level as a minus)', v: function (p) { return (p.projGP || 0) >= 10 ? p.WAR || 0 : -99; }, f: function (p) { return (p.projGP || 0) >= 10 ? U.fmt(p.WAR || 0, 1) : '<span class="faint" title="' + Math.round(p.projGP || 0) + ' NHL games projected">–</span>'; } },
          { k: 'dv', l: 'Dynasty', cls: 'num', title: 'Dynasty value (HQ model): future seasons\' value net of salary, with age and contract. A star on a big contract can be below 0; a cheap young player above', v: function (p) { return p.DV || 0; }, f: function (p) { return U.fmt(p.DV || 0, 1); } }
          ]);
          return base.concat(statCols(view));
        })()
      });
      el.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b || !el.contains(b)) return;
        if (b.dataset.watch) { FX.watchSet(b.dataset.watch, !s.watch[b.dataset.watch]); b.textContent = s.watch[b.dataset.watch] ? '★' : '☆'; b.setAttribute('aria-pressed', !!s.watch[b.dataset.watch]); return; }
        if (b.dataset.add || b.dataset.claim) { addDialog(me, E.byId[b.dataset.add || b.dataset.claim], !!b.dataset.claim); return; }
        if (b.dataset.unclaim) { var up = E.byId[b.dataset.unclaim], ur = FX.unclaim(me, b.dataset.unclaim); FX.toast(ur || 'Claim on ' + up.n + ' cancelled'); FX.rerender(); return; }
        if (b.dataset.reclaim) { addDialog(me, E.byId[b.dataset.reclaim], true, false, true); return; }
        if (b.dataset.drop) { FX.dropDialog(E.byId[b.dataset.drop]); }
      });
    }
  };
  // the stat columns of a Players view: skaters' 11 categories (2G+A computed) or goalies' 4, as totals, last 14 days,
  // projected per game, or projected for the lock week (E.games: games x availability, with the opponent multipliers)
  function statCols(view) {
    var E = DP.E, wk = FX.week(), wi = wk.lock !== null ? wk.lock : wk.cur, g = view[0] === 'g', span = view.slice(2);
    var num = function (x, d) { return x === null || x === undefined || isNaN(x) ? '<span class="faint">–</span>' : U.fmt(x, d); };
    var proj = function (p) {
      if (p._fxpj && p._fxpj.wi === wi) return p._fxpj;
      var gm = E.games(p, wi), o = { wi: wi, gp: gm.m || 0, N: gm.N || 0 };
      if (p.G) { var r = E.gRates(p, gm); o.W = o.gp * r.w; o.GAA = r.gaa; o.SV = r.sv; o.SHO = o.gp * r.sho; }
      else E.SK.forEach(function (k) { o[k] = o.gp * p.r[k] * (gm.k && E.OPP_MAP[k] ? gm.k[E.OPP_MAP[k]] : 1); });
      if (!p.G) { var kg = gm.k ? gm.k.G : 1; o.GA2 = o.gp * (2 * p.r.G + p.r.A) * kg; }
      p._fxpj = o; return o;
    };
    var val = function (p, k) {
      if (!p.r && span !== 'ytd' && span !== 'l14') return null;
      if (span === 'wk') return proj(p)[k];
      if (span === 'pg') return k === 'gp' ? null : k === 'GA2' ? 2 * p.r.G + p.r.A : p.r[k];
      var a = span === 'l14' ? p.l14 : p.ytd; if (!a) return null;
      if (g) return { gp: a[0], W: a[1], GAA: a[2], SV: a[3], SHO: a[4] }[k];
      var ix = { gp: 0, PtD: 1, G: 2, A: 3, PIM: 4, SOG: 5, STP: 6, Hit: 7, Blk: 8, Tk: 9, Cor: 10 }[k];
      return k === 'GA2' ? 2 * a[2] + a[3] : a[ix];
    };
    var dTot = span === 'ytd' || span === 'l14' ? 0 : 1;
    var cols = [{ k: 'gp', l: span === 'wk' ? 'GP*' : 'GP', cls: 'num', title: span === 'wk' ? 'Expected games this week (his team\'s games x his chance to play)' : 'Games played', v: function (p) { var x = val(p, 'gp'); return x === null || x === undefined ? -1 : x; }, f: function (p) { return span === 'pg' ? '<span class="faint">–</span>' : num(val(p, 'gp'), span === 'wk' ? 1 : 0); } }];
    E.CATS.filter(function (c) { return c.grp === (g ? 'G' : 'S'); }).forEach(function (c) {
      var d = c.k === 'GAA' ? 2 : c.k === 'SV' ? 3 : span === 'pg' ? 2 : c.k === 'Cor' ? 1 : dTot;
      cols.push({ k: 'c' + c.k, l: c.l, cls: 'num', title: c.name, v: function (p) { var x = val(p, c.k); if (x === null || x === undefined || isNaN(x)) return c.low ? 99 : -99; return c.low ? -x : x; },
        f: function (p) { if (c.k === 'PtD' && !p.D) return '<span class="faint">–</span>'; var x = val(p, c.k); return c.k === 'SV' && x ? U.rate(x) : num(x, d); } });
    });
    return cols;
  }
  // change: replace this team's claim on p (a new drop, or none)
  // NHL clubs by their code: the add window spelled "MIN" (Minnesota), which read like the minors slot (eighth
  // usability test)
  var NHLN = { ANA: 'Anaheim Ducks', BOS: 'Boston Bruins', BUF: 'Buffalo Sabres', CAR: 'Carolina Hurricanes', CBJ: 'Columbus Blue Jackets', CGY: 'Calgary Flames', CHI: 'Chicago Blackhawks', COL: 'Colorado Avalanche', DAL: 'Dallas Stars', DET: 'Detroit Red Wings', EDM: 'Edmonton Oilers', FLA: 'Florida Panthers', LAK: 'Los Angeles Kings', MIN: 'Minnesota Wild', MTL: 'Montréal Canadiens', NJD: 'New Jersey Devils', NSH: 'Nashville Predators', NYI: 'New York Islanders', NYR: 'New York Rangers', OTT: 'Ottawa Senators', PHI: 'Philadelphia Flyers', PIT: 'Pittsburgh Penguins', SEA: 'Seattle Kraken', SJS: 'San Jose Sharks', STL: 'St. Louis Blues', TBL: 'Tampa Bay Lightning', TOR: 'Toronto Maple Leafs', UTA: 'Utah Mammoth', VAN: 'Vancouver Canucks', VGK: 'Vegas Golden Knights', WPG: 'Winnipeg Jets', WSH: 'Washington Capitals' };
  FX.nhlClub = function (p) { var c = p.nt || p.t || ''; return NHLN[c] || c; };
  function addDialog(me, p, claim, all, change) {
    var E = DP.E, s = FX.st(), set = s.set, wk = FX.week();
    var mine = claim && s.claims.filter(function (c) { return c.team === me && c.add === p.id; })[0];
    // a change of drop is judged without the old claim, which then goes back in its place (put back at the end, it
    // moved the other teams' claims along, and the league server refused the change)
    var at = change && mine ? s.claims.indexOf(mine) : -1;
    if (at >= 0) s.claims.splice(at, 1);
    var stop = claim ? FX.claimWhy(me, p) : '';   // a claim this team can't make at all
    var err = stop || FX.canAdd(me, p, null, claim);
    if (at >= 0) s.claims.splice(at, 0, mine);
    var mnr = FX.mnrAdd(p);
    // drop candidates: cheapest to lose first (FX.dropCost). Players on IR free no roster spot or cap, so they aren't offered
    var dropCost = FX.dropCost;
    var cands = FX.roster(me).filter(function (q) { var sl = FX.slot(q); return sl !== 'MIN' && sl !== 'IR'; }).sort(function (a, b) { return dropCost(a) - dropCost(b) || (a.DV || 0) - (b.DV || 0); });
    var nAll = cands.length; if (!all) cands = cands.slice(0, 12);
    var when = wk.lock === null ? 'The season\'s last lineup lock has passed.' : mnr ? 'To play him, move him up to your active roster: the earliest he can play is week ' + (wk.lock + 1) + ' (' + esc(fmtRange(wk.lock + 1)) + '), whose lineups lock ' + esc(FX.etTime(wk.lockAt)) + '.' : 'He can play from week ' + (wk.lock + 1) + ' (' + esc(fmtRange(wk.lock + 1)) + '): lineups lock ' + esc(FX.etTime(wk.lockAt)) + '.';
    var addSal = mnr ? 0 : +set.faSalary || 0, cs = FX.cap(me).space;
    var h = '<h2>' + (claim ? 'Claim ' : 'Add ') + esc(p.n) + '</h2><p class="small muted">' + esc(FX.nhlClub(p)) + ' · ' + esc(p.pos) + (p.projGP > 0 ? ' · projected value ' + U.fmt(p.WAR || 0, 1) + ' WAR this season <span class="faint">(WAR: wins in our 15 categories above a replacement-level player, HQ model; below 0, a typical pickup would give more over the season)</span> · ' : ' · no NHL games projected for him this season (HQ model) · ') +
      (mnr ? 'comes in on an MNR contract ($0)' : 'signs an FA contract at ' + U.m(set.faSalary, 1) + ' for the rest of the season' + (p.ct === 'MNR' ? ' (he was on an MNR contract, but he is past the MNR line of ' + (p.gradThr || (p.G ? 42 : 84)) + ' career NHL games, so he can\'t come in at $0)' : '')) + '</p>' +
      '<p class="small">💰 Your cap space: ' + U.m(cs, 2) + ' now, ' + U.m(cs - addSal, 2) + ' after ' + (claim ? 'the claim, if it wins' : 'adding him') + ' (before any drop; each drop below shows the space it leaves).</p>';
    h += '<p class="small">' + (mnr ? 'He goes to your minors (no roster spot or cap needed)' : 'He goes to your bench, or into the starting spot of the player you drop if he plays that position' + (FX.inSlot(me, 'BN').length >= ((FX.st().set.lineup || {}).BN || 99) ? ' (your bench is full: without a drop he goes into an open lineup spot he can play)' : '')) + '. ' + when + '</p>';
    if (claim) h += '<p class="small fxwvnote">⏳ A claim isn\'t a signing. It is awarded ' + (set.autoRun === false ? 'at the next <b>waiver run</b>, which the commissioner starts: the league clock is off.' : 'when his <b>waiver period</b> ends; the league clock settles it on its own.') + ' Claims go ' + FX.wvOrder() + '. Your roster and cap are checked again then.' + esc(FX.waiverText(p) ? ' He ' + FX.waiverText(p) + '.' : '') + '</p>';
    if (stop) { ui.modal(h + '<div class="callout warn small">' + stop + '</div>'); return; }
    h += err ? '<div class="callout warn small">' + err + '</div>' : '<p>' + (claim ? 'You have room to claim him without dropping anyone' : 'You have room to add him without a drop') + '. <button class="btn primary" type="button" data-go="">' + (claim ? 'Put in the claim' : 'Add him') + '</button></p>';
    h += '<h3 class="small">' + (err ? 'Pick someone to drop' : 'Or ' + (claim ? 'claim' : 'add') + ' him and drop') + '</h3><p class="small faint">Cheapest to lose first (HQ model): little value this season, little in the years ahead, and no dead cap. A dropped player goes on waivers for ' + set.waiverHours + ' hours (other teams can claim him; you can\'t take him back)' + ((E.RULES.deadCapContracts || []).length ? ' and ' + (E.RULES.deadCapContracts || []).join('/') + ' contracts leave ' + Math.round(E.RULES.deadCapPct * 100) + '% of every remaining year as dead cap' : '') + (claim ? '. He is only dropped if your claim wins' : '') + '.</p><ul class="list-plain fxadd-l">' + cands.map(function (q) {
      var dt = FX.deadText(FX.deadOf(q)), why = FX.canAdd(me, p, q, claim);
      return '<li>' + ui.pos(q) + '<span class="grow">' + esc(q.n) + ' <span class="faint small">' + FX.SLOT_SHORT[FX.slot(q)] + ' · ' + FX.warTxt(q) + ' · dynasty ' + U.fmt(q.DV || 0, 1) + ' · ' + esc(FX.k(q).ct) + ' · cap space after ' + U.m(cs - addSal + FX.sal(q) - (FX.deadOf(q)[0] || 0), 2) + '</span>' + (dt ? '<br><span class="small warn">dead cap ' + esc(dt) + ' (asks you to confirm)</span>' : '') + (why ? '<br><span class="small faint">' + why + '</span>' : '') + '</span><button class="btn sm" type="button" data-go="' + esc(q.id) + '" aria-label="Drop ' + esc(q.n) + ' and ' + (claim ? 'claim ' : 'add ') + esc(p.n) + '"' + (why ? ' disabled aria-disabled="true"' : '') + '>Drop &amp; ' + (claim ? 'claim' : 'add') + '</button></li>';
    }).join('') + '</ul>' + (!all && nAll > cands.length ? '<button class="btn sm ghost" type="button" id="fxadd-all">Show all ' + nAll + ' players</button>' : '');
    ui.modal(h);
    var ab = U.qs('#fxadd-all'); if (ab) ab.addEventListener('click', function () { addDialog(me, p, claim, true, change); });
    U.qsa('#modal-body [data-go]').forEach(function (b) {
      b.addEventListener('click', function () {
        var drop = b.dataset.go ? E.byId[b.dataset.go] : null;
        // a drop that leaves dead cap takes a second click
        if (drop && !b.dataset.armed && FX.deadText(FX.deadOf(drop))) { b.dataset.armed = '1'; b.textContent = 'Confirm: dead cap'; b.classList.add('danger'); b.setAttribute('aria-label', 'Confirm dropping ' + drop.n + ' with dead cap ' + FX.deadText(FX.deadOf(drop))); return; }
        var u = claim ? null : FX.undoable();
        var r = claim ? (change && mine ? FX.reclaim(me, p.id, drop) : FX.claim(me, p, drop)) : FX.add(me, p, drop), undo = !r && u ? u.arm() : null;
        ui.closeModal();
        if (r) { FX.toast(r.replace(/<[^>]+>/g, '')); return; }
        var sl = claim ? '' : FX.slot(p), where = { F: ' into your lineup at forward', D: ' into your lineup on defense', G: ' into your lineup in goal', BN: ' to your bench', MIN: ' to your minors', IR: ' to injured reserve' }[sl] || '';
        FX.toast(claim && change && mine ? 'Claim on ' + p.n + ' changed: ' + (drop ? 'it drops ' + drop.n + ' if it wins' : 'no drop') + '. Awarded ' + FX.wvWhen()
          : claim ? 'Claim on ' + p.n + ' put in' + (drop ? ' (dropping ' + drop.n + ' if it wins)' : '') + ': awarded ' + FX.wvWhen()
          : p.n + ' added' + where + (drop ? '; ' + drop.n + ' is on waivers' : '') + (FX.lastAddUp ? '; ' + FX.lastAddUp.n + ' moved up from the bench to take his spot' : '') + '.', claim ? null : 'Undo', function () { if (undo && undo()) { FX.toast(p.n + ' is off your roster again' + (drop ? ' and ' + drop.n + ' is back' : '')); FX.rerender(); } });
        FX.rerender();
      });
    });
  }

  // the playoffs as this app scores them (FX.ownPlayoffs): each round's matchups with the category record, the winner,
  // a round in progress (live) or not scored by the app (its lineups weren't locked here)
  function poHtml(PO, me) {
    var P = DP.meta.playoffs || {}, ROUND = ['Quarterfinals', 'Semifinals', 'Final'];
    if (!PO) return '<h2>🏆 Playoffs</h2><p class="muted">The regular season isn\'t over.</p>';
    var seed = function (t) { return PO.seeds.indexOf(t) + 1; }, nR = Math.ceil(Math.log2(Math.max(2, PO.seeds.length)));
    var side = function (g, t, x) { var w = g.win === t, l = g.win && !w; return '<div class="' + (w ? 'fxs-w' : l ? 'fxs-l' : '') + '"><span class="faint">' + seed(t) + '</span> ' + FX.chip(t, { short: 1 }) + (x ? ' <b>' + x.W + '</b>' : '') + '</div>'; };
    var h = '<h2>🏆 Playoffs' + (PO.champ ? ': ' + esc(U.teamName(PO.champ)) + ' win the title' : '') + '</h2><div class="hint">Seeds from the regular season (division winners 1-2), each round scored by this app from the lineups it locked that week; a tied matchup goes to the higher seed. ' + esc(P.note || '') + '</div>';
    if (PO.champ) h += '<div class="callout good small">🏆 <b>' + esc(U.teamName(PO.champ)) + '</b> are the champions' + (PO.champ === me ? ': that\'s you!' : '.') + '</div>';
    h += '<div class="fxs-br">' + PO.rounds.map(function (rd, ri) {
      return '<div class="fxs-rd"><h3 class="small">' + (ROUND[ri + 3 - nR] || 'Round ' + (ri + 1)) + ' · week ' + (rd.w + 1) + '</h3>' + rd.games.map(function (g) {
        var note = g.pending ? 'Not scored here: the app didn\'t lock this week\'s lineups' : g.live ? 'In progress: ' + g.sa.W + '-' + g.sb.W + '-' + g.sa.T + ' so far' : g.sa.W === g.sb.W ? 'Tied ' + g.sa.W + '-' + g.sb.W + ': the higher seed goes through' : '';
        return '<div class="fxs-m">' + side(g, g.a, g.pending ? null : g.sa) + side(g, g.b, g.pending ? null : g.sb) + (note ? '<div class="small faint">' + esc(note) + '</div>' : '') + (g.pending ? '' : '<a class="btn sm ghost" href="' + U.hash('app-match', null, { w: rd.w + 1, t: g.a }) + '" aria-label="Matchup: ' + esc(U.teamName(g.a)) + ' vs ' + esc(U.teamName(g.b)) + ', week ' + (rd.w + 1) + '">Matchup</a>') + '</div>';
      }).join('') + '</div>';
    }).join('') + '</div>';
    return h;
  }
  FX.poHtml = poHtml;
  // ================================================================== Standings, schedule, playoffs
  DP.pages['app-league'] = {
    title: 'Standings · app prototype',
    render: function (el, hsh) {
      var E = DP.E, me = FX.me(), wk = FX.week(), P = DP.meta.playoffs || {}, seeds = seedOrder();
      var h = FX.head('📊 Standings &amp; schedule', 'Season standings are total category wins, losses and ties (Fantrax). The top ' + (P.teams || 8) + ' make the playoffs (weeks ' + (P.weeks || []).join(', ') + '); division winners are seeds 1-2.');
      // after a played-out season this page still shows the real standings: say where the played-out result is
      if (FX.st().season && FX.st().season.champ) h += '<div class="callout small">🏆 ' + FX.sb('You played out the rest of the season in your sandbox', 'The commissioner played out the rest of the season (one draw)') + ': <b>' + esc(U.teamName(FX.st().season.champ)) + '</b> won the title. The standings below are the real ones so far. <a href="#/app-season">See the played-out season →</a></div>';
      h += '<div class="card"><h2>Standings</h2><div id="fxl-st"></div></div>';
      // weeks this app locked and scored itself: the standings it would keep (fx-score.js)
      if (FX.ownWeeks && FX.ownWeeks().length) h += '<details class="card" id="fxl-own" style="margin-top:14px"><summary><b>📒 Standings with this app keeping score</b> <span class="small muted">(week' + (FX.ownWeeks().length > 1 ? 's ' : ' ') + FX.ownWeeks().map(function (w) { return w + 1; }).join(', ') + ' scored here)</span></summary><div id="fxl-ownb"><p class="small muted">Loading the NHL game logs…</p></div></details>';
      var br = (P.bracket || []).map(function (m) { var a = seeds[m[0] - 1], b = seeds[m[1] - 1]; return '<div class="fxbr"><span>' + m[0] + '. ' + FX.chip(a, { resp: 1 }) + '</span><span>' + m[1] + '. ' + FX.chip(b, { resp: 1 }) + '</span></div>'; }).join('');
      var inPO = FX.ownPlayoffs && E.nowWeek() >= E.REG_WEEKS && E.REG_WEEKS < E.NW;
      if (inPO) h += '<div class="grid g2" style="margin-top:14px"><div class="card" id="fxl-po"><h2>🏆 Playoffs</h2><p class="muted small">Scoring the playoff weeks…</p></div>';
      else h += '<div class="grid g2" style="margin-top:14px"><div class="card"><h2>🏆 If the playoffs started today</h2><div class="hint">Quarterfinals in week ' + ((P.weeks || [])[0] || '') + ', then the semis and the final. ' + esc(P.note || '') + '</div><div class="fxbrs">' + br + '</div><p class="small"><a href="#/playoffs">Odds, clinching and magic numbers in HQ →</a></p></div>';
      var ns = FX.st().nextSched;
      h += '<div class="card"><h2>📅 Schedule</h2><div class="controls"><label>Team ' + ui.teamSelect('fxl-team', me || E.teams[0]) + '</label></div><div id="fxl-sch"></div><p class="small">' + (ns ? '📅 ' + esc(ns.season) + ' schedule drafted ' + esc(FX.ago(ns.at)) + ' (' + esc(ns.label) + '): <a href="' + esc(ns.link) + '">see it in the schedule maker</a>' + (me ? ' · ' + esc(U.teamName(me)) + ' opens with ' + ns.weeks.slice(0, 3).map(function (wk) { var g = wk.filter(function (x) { return x[0] === me || x[1] === me; })[0]; return g ? esc(U.teamAbbr(g[0] === me ? g[1] : g[0])) : '?'; }).join(', ') : '') : 'Next season: <a href="#/app-sched">draw a schedule in the schedule maker</a> (commissioner).') + '</p></div></div>';
      h += FX.sandboxNote();
      el.innerHTML = h; FX.wire(el);
      standingsTable(U.qs('#fxl-st', el), false);
      var ownB = U.qs('#fxl-ownb', el);
      if (ownB) FX.glLoad(function () {
        if (!document.body.contains(ownB)) return;
        var o = FX.ownStandings();
        ownB.innerHTML = '<div class="tbl-wrap"><table class="t"><thead><tr><th class="num">#</th><th>Team</th><th class="num">W</th><th class="num">L</th><th class="num">T</th><th class="num">Pct</th></tr></thead><tbody>' +
          o.rows.map(function (r) { return '<tr class="' + (r.t === me ? 'mine' : '') + '"><td class="num">' + r.rank + '</td><td>' + FX.chip(r.t, { short: window.innerWidth < 500 }) + '</td><td class="num">' + r.W + '</td><td class="num">' + r.L + '</td><td class="num">' + r.T + '</td><td class="num">' + U.fmt(r.pct, 3).replace(/^0/, '') + '</td></tr>'; }).join('') + '</tbody></table></div>' +
          '<p class="small faint">Fantrax\'s official records for the ' + o.nFx + ' finished week' + (o.nFx === 1 ? '' : 's') + ' before this app kept score, then this app\'s own scoring of the lineups it locked (the week in progress so far). The table above is Fantrax\'s.</p>';
      });
      var poB = U.qs('#fxl-po', el);
      if (poB) FX.glLoad(function () { if (document.body.contains(poB)) poB.innerHTML = poHtml(FX.ownPlayoffs(), me); });
      var draw = function (t) {
        var rows = E.weeks.map(function (w, i) {
          var o = E.opponent(t, i), L = o ? liveFor(t, o, i + 1) : null;
          var res = L ? (L.final ? '<b class="' + (L.sa > L.sb ? 'good' : L.sa < L.sb ? 'bad' : '') + '">' + (L.sa > L.sb ? 'W' : L.sa < L.sb ? 'L' : 'T') + ' ' + L.sa + '-' + L.sb + '-' + (L.st || 0) + '</b>' : '<span class="badge bad">Live ' + L.sa + '-' + L.sb + '</span>') : '';
          return '<tr class="' + (i === wk.cur ? 'mine' : '') + '"><td class="num">' + (i + 1) + '</td><td class="small">' + esc(fmtRange(i + 1)) + (FX.weekNote(i) ? '<br><span class="faint">' + esc(FX.weekNote(i)) + '</span>' : '') + '</td><td>' + (o ? '<a href="' + U.hash('app-match', null, { w: i + 1, t: t }) + '">' + U.teamBadge(o, 'sm') + ' ' + esc(U.teamName(o)) + '</a>' : '<span class="faint">' + (w.po ? 'Playoffs' : '–') + '</span>') + '</td><td class="num">' + res + '</td></tr>';
        }).join('');
        var H = E.history(), off = H.nOff || 0;
        U.qs('#fxl-sch', el).innerHTML = '<div class="tbl-wrap" style="max-height:520px;overflow:auto"><table class="t"><thead><tr><th class="num">Wk</th><th>Dates</th><th>Opponent</th><th class="num">Result</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
          (H.nFx ? '<p class="small muted">Results of finished weeks are Fantrax\'s official scores, so they add up to the standings. Each week\'s category numbers are rebuilt from the locked lineups and NHL stats (Corsi counted from the NHL play-by-play, not Fantrax\'s own records); in ' + off + ' of ' + H.nFx + ' matchups they come out a category different, and the matchup page says so.</p>' : '');
      };
      draw(me || E.teams[0]);
      U.qs('#fxl-team', el).addEventListener('change', function (e) { draw(e.target.value); });
    }
  };
  FX.addDialog = addDialog; FX.matchCard = matchCard; FX.weekGames = weekGames; FX.fmtRange = fmtRange; FX.movesList = movesList;
})();
