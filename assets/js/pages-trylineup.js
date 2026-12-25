/* Dynasty Puck HQ - Try a lineup, a view of the Weekly Matchup page (#/matchup?view=try): put players in and out of next
   week's lineup and see the win chance, the expected categories and every category move at once.
   The numbers are the other pages' own: a lineup is scored by E.teamWeek and E.matchupProbs and simulated by DP.weekSim, and
   a lineup that is one of the site's own (as set in Fantrax, the best one, the one to beat this opponent) is that very
   object, so with nothing changed it reads as on the Weekly Matchup.
     start  'set' (as set in Fantrax) | 'best' (DP.weekLu) | 'beat' (DP.tunedLineup, as on the Weekly Matchup)
     vs     'best' (their best lineup) | 'set' (theirs as set in Fantrax)
     store  dp_trylu = { s: season, t: { team: { week: { from, vs, fa: [id, ...], mv: { set: [[out, in, goes, ...], ...], best: [], beat: [] } } } } }
            out or in = '' for an empty spot. Weeks that have locked go, and so does a swap whose player left the roster
     fa     the free agents among them: one is on the roster here only while in the lineup. goes: who was picked to make room
            (S.room: a spot on Active + Bench, or cap), kept with the swap that needed it, so Undo takes both back
     link   lu=, add=, drop= (ids without their stars, a dot between) with team, w, from and vs: that lineup exactly. It lives in
            the address, never in dp_trylu. add= without lu= comes from the Pickup Planner: the best lineup with that player in it
   DP.tryLu.no(list, out, in, wi, team)   why a swap can't be made, in words, or ''
   Test: tools/test/trylineup_check.js */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  var IS = { F: 'a forward', D: 'a defenseman', G: 'a goalie' }, SPOT = { F: 'forward', D: 'defense', G: 'goalie' }, HEAD = { F: 'Forwards', D: 'Defense', G: 'Goalies' }, KEYS = ['set', 'best', 'beat'];
  var T = DP.tryLu = {}, P = function (id) { return DP.E.byId[id]; }, dual = function (p) { return p.fd && !p.G; };
  var weekName = function (wi) { return DP.weekName(wi).replace(/^p/, 'P'); };

  // ------------------------------------------------------------ the rules: 12F / 6D / 2G, an F/D player in either
  // players by the spot they take: defensemen and forwards first, then F/D players where there is room (as E.lineup does)
  T.spots = function (list) {
    var L = DP.E.RULES.lineup, o = { F: [], D: [], G: [], over: 0 }, both = [];
    list.forEach(function (id) { var p = P(id); if (dual(p)) both.push(id); else o[p.slot].push(id); });
    both.forEach(function (id) { o[o.D.length < L.D ? 'D' : 'F'].push(id); });
    ['F', 'D', 'G'].forEach(function (k) { o.over += Math.max(0, o[k].length - L[k]); });
    return o;
  };
  T.after = function (list, out, inn) {
    var l = list.slice(), i = out ? l.indexOf(out) : -1;
    if (i >= 0) { if (inn) l[i] = inn; else l.splice(i, 1); } else if (inn) l.push(inn);
    return l;
  };
  T.no = function (list, out, inn, wi, team) {
    var o = out && P(out), p = inn && P(inn), L = DP.E.RULES.lineup, s;
    if (out && list.indexOf(out) < 0) return (o ? o.n : 'He') + ' isn\'t in this lineup.';
    if (!inn) return '';
    if (!p) return 'He isn\'t on this roster.';
    if (list.indexOf(inn) >= 0) return p.n + ' is already in this lineup.';
    if (team && p.gm && p.gm !== team) return p.n + ' is on ' + U.teamName(p.gm) + ', not a free agent.';
    if (!p.r) return p.n + ' has no NHL projection, so there is nothing to count for him.';
    if (!DP.E.games(p, wi).N) return p.n + ' has no NHL games that week.';
    if (T.spots(T.after(list, out, inn)).over <= T.spots(list).over) return '';
    s = p.slot; if (o && dual(p)) return p.n + ' plays forward and defense, so he can\'t go in for ' + IS[o.slot] + '.';
    if (o) return p.n + ' is ' + IS[s] + ', so he can only go in for ' + IS[s] + (s !== 'G' && list.some(function (id) { return dual(P(id)); }) ? ' or an F/D player' : '') + '.';
    return p.n + ' is ' + IS[s] + ', and the ' + L[s] + ' ' + SPOT[s] + ' spots are taken.';
  };

  // ------------------------------------------------------------ what is kept on this device
  function all() {
    var E = DP.E, x = U.store.get('trylu', null), lw = E.lockWeek(), o = { s: E.Y0, t: {} };
    if (!x || x.s !== E.Y0 || !x.t || lw === null) return o;
    Object.keys(x.t).forEach(function (t) {
      if (E.rosters[t]) Object.keys(x.t[t] || {}).forEach(function (w) { if (w - 1 >= lw && x.t[t][w]) (o.t[t] = o.t[t] || {})[w] = x.t[t][w]; });
    });
    return o;
  }
  function save(S) {
    var a = all(), w = S.wi + 1, t = a.t[S.t] = a.t[S.t] || {}, d = S.first, none = KEYS.every(function (k) { return !S.mv[k].length; });
    if (S.link) { U.setQuery(S.q()); return; }   // somebody else's lineup: it stays in the address
    if (none && S.from === d && S.vs === 'best') { delete t[w]; if (!Object.keys(t).length) delete a.t[S.t]; } else { t[w] = { from: S.from, vs: S.vs, mv: S.mv }; if (S.used().length) t[w].fa = S.used(); }
    if (Object.keys(a.t).length) { if (!U.store.set('trylu', a)) U.toast('This browser won\'t keep it: its storage is full or switched off', 6000); } else U.store.del('trylu');
  }
  // the saved swaps on today's roster. One made in Fantrax since is done; one whose player is gone is dropped, and said so
  function sound(S, k, mv) {
    var list = S.start(k).ids, out = [];
    (Array.isArray(mv) ? mv : []).forEach(function (m) {
      if (!Array.isArray(m)) return;
      var o = String(m[0] || ''), i = String(m[1] || ''), gone = [o, i].filter(function (id) { return id && !S.has(id); });
      if (gone.length) { gone.forEach(S.lose); return; }
      if (!o && !i && m.length > 2) out.push(['', ''].concat(m.slice(2).map(String)));   // (only who goes: a starting point that calls somebody up itself)
      if ((!o && !i) || (i && list.indexOf(i) >= 0) || (o && list.indexOf(o) < 0) || T.no(list, o, i, S.wi, S.t)) return;
      out.push([o, i].concat(m.slice(2).map(String))); list = T.after(list, o, i);
    });
    return out;
  }

  // players in an address: every id is '*02nqb*', so '02nqb' says it
  var short = function (l) { return l.map(function (id) { return id.replace(/^\*|\*$/g, ''); }).join('.'); };
  var long = function (s) { return U.uniq(String(s || '').split('.').filter(Boolean)).slice(0, 40).map(function (x) { return ['*' + x + '*', x].filter(function (id) { return Object.prototype.hasOwnProperty.call(DP.E.byId, id); })[0] || '?' + x; }); };

  // the Pickup Planner's way in: its own lineup (the one to beat them with the free agent in it, against the lineup it counts),
  // so the win chance there is the one here
  T.href = function (id, wi, vs, team) { return U.hash('matchup', null, { view: 'try', w: wi + 1, from: 'beat', vs: vs, add: short([id]), team: team === DP.state.team ? '' : team }); };

  // the way in from anywhere else (the quick view, Free Agents): one small link, or '' when there is nothing to try: no team
  // chosen, no lineup left to set, the player on another team, or with no games to play that week. Your own player goes in
  // where he's worth most in the lineup you're working on; one already in it opens with who could go in for him.
  // team: whose lineup (yours unless said); icon: only the picture, for a table
  T.link = function (p, team, icon) {
    var E = DP.E, me = team || DP.state.team, lw = me && p ? E.lockWeek() : null, opp = lw === null ? null : E.opponent(me, lw), g;
    if (!opp || !p.r || (p.gm && p.gm !== me) || E.injuredOut(p, lw)) return '';
    g = E.games(p, lw); if (!g.N || !(g.m > 0)) return '';
    var inn = p.gm && T.state(me, lw).list().indexOf(p.id) >= 0, mine = me === DP.state.team, say = inn ? 'Try without him' : 'Try in ' + (mine ? 'my' : 'this') + ' lineup';
    var to = p.gm ? U.hash('matchup', null, { view: 'try', w: lw + 1, add: short([p.id]), team: mine ? '' : team }) : T.href(p.id, lw, E.setLineupIds(opp) ? 'set' : 'best', me);
    return '<a class="btn sm tl-in" href="' + to + '" title="' + esc(weekName(lw) + (inn ? ' with somebody else in for ' + p.n : ' with ' + p.n + ' in the lineup')) + '"' + (icon ? ' aria-label="' + esc(say + ': ' + p.n) + '"' : '') + '>' + ui.icon('swap') + (icon ? '' : say) + '</a>';
  };

  // ------------------------------------------------------------ the numbers
  var key = function (ids) { return ids.slice().sort().join(); };
  var ids = function (A) { return A.lu.F.concat(A.lu.D, A.lu.G).map(function (x) { return x.p.id; }); };
  function exp(X) { return DP.E.sum(X.map(function (x) { return x.w + x.t / 2; })); }
  function kept(X, punt) { return punt.length ? DP.mycats.kept(X.map(function (x) { return x.w + x.t / 2; }), punt) : exp(X); }
  // everything about one team's week: its possible starting points, their lineup, and what is scored so far
  T.state = function (team, wi) {
    var E = DP.E, ros = E.rosters[team], opp = E.opponent(team, wi), O = { injuries: true }, mine = E.setLineupIds(team), theirs = E.setLineupIds(opp), M = {}, B = {}, W = {}, seen = {}, S;
    var week = function (t, only) { var r = E.rosters[t]; if (only && t === team) r = r.concat(Object.keys(only).filter(function (id) { return !S.on[id]; }).map(P)); return E.teamWeek(r, wi, only ? { only: only, injuries: true } : O); }, best = function (t) { return DP.weekLu(t, wi); };
    S = { t: team, wi: wi, opp: opp, ros: ros, on: {}, punt: DP.mycats ? DP.mycats.on(team) : [], first: mine ? 'set' : 'best', from: mine ? 'set' : 'best', vs: 'best', mv: { set: [], best: [], beat: [] }, fa: {}, lost: [], hasSet: !!mine, oppSet: !!theirs };
    ros.forEach(function (p) { S.on[p.id] = p; });
    S.them = function (v) { return B[v] || (B[v] = v === 'set' && theirs ? week(opp, theirs) : best(opp)); };
    S.start = function (k) {
      if (M[k]) return M[k];
      // the lineup to beat them is chosen against theirs as set in Fantrax, as on the Weekly Matchup
      var A = k === 'set' && mine ? week(team, mine) : k === 'beat' ? DP.tunedLineup(team, wi, S.them('set'), { punt: S.punt }).tuned : best(team), l = ids(A);
      if (k === 'set' && mine) ros.forEach(function (p) { if (mine[p.id] && l.indexOf(p.id) < 0) l.push(p.id); });   // (active in Fantrax without an NHL projection: he counts nothing, but he has the spot)
      M[k] = { ids: l, A: A }; W[key(l)] = W[key(l)] || A; return M[k];
    };
    S.list = function (k) { return S.mv[k || S.from].reduce(function (l, m) { return T.after(l, m[0], m[1]); }, S.start(k || S.from).ids); };
    S.score = function (list) {
      var k = key(list), o = {}; if (!W[k]) { list.forEach(function (id) { o[id] = 1; }); W[k] = week(team, o); }
      var X = E.matchupProbs(W[k], S.them(S.vs)); return { A: W[k], pr: X, e: exp(X), k: kept(X, S.punt) };
    };
    // the same for a list nobody has picked yet (hundreds of them to rank the free agents): nothing is kept
    S.worth = function (list) { var o = {}; list.forEach(function (id) { o[id] = 1; }); return kept(E.matchupProbs(W[key(list)] || week(team, o), S.them(S.vs)), S.punt); };
    // 3,000 simulated weeks: only what has been worked out already, unless `now`
    S.odds = function (list, now) { var k = S.vs + key(list); if (!seen[k] && now) seen[k] = DP.weekSim(team, opp, S.score(list).A, S.them(S.vs), wi + 1); return seen[k] || null; };
    // on the roster, or a free agent brought in here who still is one; and who isn't any more
    S.has = function (id) { return !!S.on[id] || !!(S.fa[id] && P(id) && !P(id).gm); };
    S.lose = function (id) { var p = P(id), n = p ? p.n : 'A player'; if (!S.lost.some(function (x) { return x.n === n; })) S.lost.push({ n: n, fa: !!S.fa[id], at: p && p.gm && p.gm !== team ? U.teamName(p.gm) : '' }); };
    S.used = function () { var o = {}; KEYS.forEach(function (k) { S.mv[k].forEach(function (m) { [m[0], m[1]].forEach(function (id) { if (S.fa[id] && !S.on[id]) o[id] = 1; }); }); }); return Object.keys(o); };
    // what a lineup does to the roster: free agents added, players called up from a Minors or IR slot, whether Active + Bench
    // still holds them all (DP.lineupRoom, the count the Pickup Planner uses), who goes (the ones picked, as long as a spot or
    // cap is short), who else could, and the cap space after it. skip: as if this one hadn't been picked
    S.room = function (list, skip) {
      var R = DP.lineupRoom(team, wi, list), r = R.moves, go = [], over = R.over, cap = R.cap;
      if (R.add.length + R.up.length) S.mv[S.from].forEach(function (m) { m.slice(2).forEach(function (id) { var x = r.filter(function (y) { return y.p.id === id; })[0]; if (x && id !== skip && go.indexOf(x) < 0 && (go.length < over || cap < 0)) { go.push(x); cap += DP.roomFrees(x); } }); });
      return { add: R.add, up: R.up, n: R.n, over: over, go: go, left: over - go.length, sal: R.sal, cap: cap, can: r.filter(function (x) { return go.indexOf(x) < 0; }), stuck: R.stuck };
    };
    // whoever is picked belongs to the swap that needs the room: the last one that brings somebody in from outside. With no
    // swap made (the site's best lineup can call somebody up itself) the pick stands alone, as ['', '', id]
    S.go = function (id, old) {
      var L = S.mv[S.from], m = L.filter(function (x) { return old && x.indexOf(old, 2) > 0; })[0], i;
      if (m) { m[m.indexOf(old, 2)] = id; return; }
      for (i = L.length - 1; i > 0 && !(L[i][1] && (!S.on[L[i][1]] || /^(M|IR)$/.test(P(L[i][1]).fs))); i--) { /* look further back */ }
      if (L[i]) L[i].push(id); else L.push(['', '', id]);
    };
    // the way a list differs from where it starts, as swaps, with who goes
    S.set = function (list, go) { S.mv[S.from] = T.pairs(S.start(S.from).ids, list); (go || []).forEach(function (id) { S.go(id); }); };
    // this lineup as an address, and one read from an address: whoever has moved since is left out, and said so
    S.q = function () { var l = S.list(), r = S.room(l); return { view: 'try', team: team, w: wi + 1, from: S.from, vs: S.vs, lu: short(l), add: short(r.add.map(function (p) { return p.id; })), drop: short(r.go.map(function (x) { return x.p.id; })) }; };
    S.open = function (q) {
      var l = [], st = S.start(S.from).ids; S.link = true; S.mv = { set: [], best: [], beat: [] }; S.fa = {}; S.lost = [];
      long(q.add).forEach(function (id) { S.fa[id] = 1; });
      long(q.lu).forEach(function (id) {
        if (!S.has(id)) return S.lose(id);
        var no = st.indexOf(id) >= 0 ? (T.spots(l.concat(id)).over > 0 ? P(id).n + ' has no spot in it.' : '') : T.no(l, '', id, wi, team);
        if (no) S.lost.push({ n: P(id).n, why: no }); else l.push(id);
      });
      S.set(l, long(q.drop));
    };
    var was = (all().t[team] || {})[wi + 1];
    if (was) (Array.isArray(was.fa) ? was.fa : []).forEach(function (id) { if (!S.on[id]) S.fa[id] = 1; });
    if (was) { if (KEYS.indexOf(was.from) >= 0 && (was.from !== 'set' || mine)) S.from = was.from; if (was.vs === 'set' && theirs) S.vs = 'set'; KEYS.forEach(function (k) { if (((was.mv || {})[k] || []).length && (k !== 'set' || mine)) S.mv[k] = sound(S, k, was.mv[k]); }); }
    return S;
  };
  // the way from one lineup to another as pairs: whoever has his place in the list, then a forward for a forward and so on,
  // then whoever is left
  T.pairs = function (from, to) {
    var out = from.filter(function (x) { return to.indexOf(x) < 0; }), inn = to.filter(function (x) { return from.indexOf(x) < 0; }), r = [], alike = function (a, b) { return P(a).slot === P(b).slot; };
    [function (a, b) { return alike(a, b) && from.indexOf(a) === to.indexOf(b); }, alike, function () { return true; }].forEach(function (fit) {
      out = out.filter(function (a) { var j = inn.findIndex(function (b) { return fit(a, b); }); if (j >= 0) r.push([a, inn.splice(j, 1)[0]]); return j < 0; });
    });
    var at = function (x) { return 'FDG'.indexOf(P(x[0] || x[1]).slot); };
    return r.concat(out.map(function (x) { return [x, '']; }), inn.map(function (x) { return ['', x]; })).sort(function (a, b) { return at(a) - at(b); });
  };
  // one way to make room, in words. (A player an IR slot may not take is marked as on the Pickup Planner)
  T.goText = function (x) { return x.how === 'IR' ? 'Move ' + x.p.n + ' to IR' : x.how === 'minors' ? 'Move ' + x.p.n + ' to a Minors slot' : 'Drop ' + x.p.n + ' (' + DP.deadText(x.p) + ')'; };
  T.addText = function (p) { return 'Add ' + p.n + ' (' + (p.wv ? 'on waivers' : 'free agent') + ', ' + U.m(DP.faSalary(p)) + ')'; };
  T.short = function (r) { return r.left > 0 ? (r.left > 1 ? r.left + ' more have' : 'One more has') + ' to go to make room' : ''; };
  var NOW = { R: 'on your bench', M: 'in a Minors slot', IR: 'in an IR slot' };
  T.text = function (S) {
    var E = DP.E, list = S.list(), n = S.score(list), o = S.odds(list, true), head = [U.teamName(S.t) + ', ' + DP.chat.week(S.wi)], w;
    var tail = U.odds(o.win) + ' to win against ' + U.teamName(S.opp) + ', ' + U.fmt(n.e, 1) + ' of ' + E.NC + ' categories expected';
    var r = S.room(list), gone = r.go.map(function (x) { return x.p.id; }), moves = r.add.map(T.addText).concat(r.go.map(T.goText), T.short(r) || []);
    if (!S.hasSet) { w = DP.chat.lineup(S.t, T.lu(S, list), S.wi, tail).split('\n'); return w.slice(0, 1).concat(moves, w.slice(1)).join('\n'); }
    head = head.concat(moves);
    T.pairs(S.start('set').ids, list).forEach(function (x) { if (gone.indexOf(x[0]) >= 0) x = ['', x[1]]; if (x[0] || x[1]) head.push((x[0] ? 'Bench ' + P(x[0]).n : '') + (x[0] && x[1] ? ', start ' : x[1] ? 'Start ' : '') + (x[1] ? P(x[1]).n + (/^(M|IR)$/.test(P(x[1]).fs) ? ' (' + NOW[P(x[1]).fs] + ')' : '') : '')); });
    w = S.odds(S.start('set').ids, true);
    return head.concat(tail + (head.length > 1 ? '. As set in Fantrax now: ' + U.odds(w.win) : ''), 'Projected by Dynasty Puck HQ').join('\n');
  };
  T.lu = function (S, list) { var s = T.spots(list), f = function (id) { return { p: P(id) }; }; return { F: s.F.map(f), D: s.D.map(f), G: s.G.map(f) }; };

  // ------------------------------------------------------------ the page
  // (somebody on the injury list: "~1.8", as in the Team Hub's lineup and everywhere else; "(3.4)" stood here for the same week)
  function gamesOf(p, wi) { var g = DP.E.games(p, wi), it = p.inj && g.N && DP.E.injWeek(p, wi) ? DP.avTag(p, wi) : ''; return '<span class="gms">' + (g.N || 0) + 'G' + (it ? ' ' + it : p.inj && g.N && g.m < g.N - 0.2 ? ' <span title="Games he is expected to play">(' + U.fmt(g.m, 1) + ')</span>' : '') + '</span>' + DP.oppTag(p, g); }
  function row(S, id, cls, tag, say) {
    var p = P(id);
    return '<button type="button" class="slot tl-row' + cls + '" data-tl="' + esc(id) + '">' + ui.pos(p) + '<span class="plink">' + esc(p.n) + '</span>' + ui.injBadge(p) + (tag || DP.fsTag(p)) + gamesOf(p, S.wi) + '<span class="sr-only">' + say + '</span></button>';
  }
  var lab = function (k) { return k === 'set' ? 'Set in Fantrax' : k === 'best' ? 'Site\'s best' : 'To beat them'; };
  var pts = function (x) { return +(x * 100).toFixed(0); };

  T.render = function (el, hsh) {
    var E = DP.E, q = hsh.q, me = q.team || DP.state.team, lw = E.lockWeek(), wi = q.w ? +q.w - 1 : lw, whose = me === DP.state.team ? 'your' : esc(U.poss(U.teamName(me)));
    document.title = 'Try a lineup · Dynasty Puck HQ';
    var h = '<div class="page-head"><h1>' + ui.icon('swap') + 'Try a lineup</h1><p class="sub">Put players in and out of ' + (me ? whose : 'your') + ' lineup, free agents too, and see at once what it does to the week. Nothing changes in Fantrax.</p></div>';
    var say = function (x) { el.innerHTML = h + '<div class="callout">' + x + '</div>'; }, link = function (i) { return U.hash('matchup', null, { view: 'try', w: i + 1, team: q.team }); };
    if (q.lu && !q.team) return say('That link names a team this site doesn\'t know. <a class="btn sm" href="' + U.hash('matchup', null, { view: 'try' }) + '">Try your own lineup</a>');   // (app.js takes out a team there isn't)
    if (!me) { el.innerHTML = h; ui.needTeam(el.appendChild(document.createElement('div')), 'what your own lineup is worth'); return; }
    if (lw === null) return say('No lineups left to set this season.');
    if (wi < lw) return say(ui.icon('lock') + ' <b>' + esc(weekName(wi)) + ' is locked</b>: those lineups can\'t be changed any more. ' + (E.opponent(me, lw) ? '<a class="btn sm primary" href="' + link(lw) + '">Try ' + esc(weekName(lw)) + '</a> ' : '') + '<a class="btn sm" href="' + U.hash('live', null, { w: wi + 1 }) + '">' + (wi === E.nowWeek() ? 'The score so far' : 'How it went') + '</a>');
    if (!E.opponent(me, wi)) return say(DP.noOppText(me, wi));

    var S = T.state(me, wi), run = 0, opp = esc(U.teamName(S.opp)), nw = E.nowWeek();
    // a link says where to start, but a lineup already being worked on comes back
    if (KEYS.indexOf(q.from) >= 0 && (q.from !== 'set' || S.hasSet) && (q.from === 'beat' || q.lu || q.add || !S.mv[S.from].length)) S.from = q.from;
    if (/^(best|set)$/.test(q.vs)) S.vs = q.vs === 'set' && S.oppSet ? 'set' : 'best';
    var came = '', aside = null, starts = false, forced = false;   // the player another page sent, the swaps put aside to show the week with that one alone, whether your lineup has him already, and whether the best lineup would leave him on the bench
    if (q.lu) S.open(q); else if (q.add) came = bring(long(q.add)[0]);
    if (!S.link) save(S); if (!S.link && (q.from || q.vs || q.add)) U.setQuery({ from: '', vs: '', add: '' });   // (a page drawn again keeps what was picked since)
    var tried = Object.keys(all().t).length > 0;
    var weeks = E.weeks.map(function (_, i) { return i; }).filter(function (i) { return i >= lw && E.opponent(me, i); }); weeks = weeks.filter(function (i, k) { return k < 4 || i === wi; });
    h += '<div class="controls"><label>Week <select id="m-w">' + weeks.map(function (i) { return '<option value="' + (i + 1) + '"' + (i === wi ? ' selected' : '') + '>' + esc(weekName(i)) + ' · vs ' + esc(U.teamName(E.opponent(me, i))) + '</option>'; }).join('') + '</select></label>' +
      (S.oppSet ? '<label>Against <select id="tl-vs"><option value="best">their best lineup</option><option value="set"' + (S.vs === 'set' ? ' selected' : '') + '>their lineup set in Fantrax</option></select></label>' : '') + '<a class="btn sm" href="' + U.hash('matchup', null, { w: wi + 1, a: q.team }) + '">' + ui.icon('eye') + 'The whole matchup</a></div>' +
      '<p class="small muted">' + (nw >= 0 && wi === lw ? esc(weekName(nw)) + ' is locked, so this is for ' + esc(weekName(wi)) + ': it ' : esc(weekName(wi)) + ' ') + esc(DP.lockText(wi)) + '.</p>' +
      (DP.mycats ? DP.mycats.line(me, { say: 'The players to swap are ranked without them; win chances count all ' + E.NC + '.' }) : '') +
      (S.link ? '<div class="callout small tl-link"><span>' + (me === DP.state.team ? 'A lineup for your team' : 'A lineup for <b>' + esc(U.teamName(me)) + '</b>') + ', from a link. ' + (!DP.state.team ? 'Change what you like: only you see it. For your own lineup, pick your team.' : tried ? 'What you tried yourself is still there.' : 'Change what you like: only you see it.') + '</span> <span class="tl-lb">' +
        (DP.state.team ? '<a class="btn sm" href="' + U.hash('matchup', null, { view: 'try', w: E.opponent(DP.state.team, wi) ? wi + 1 : '' }) + '">' + (tried ? 'Use' : 'Try') + ' my own</a>' : '<button type="button" class="btn sm primary" data-act="pick-team">Pick your team</button>') + (me === DP.state.team ? ' <button type="button" class="btn sm" data-tlkeep>Keep this one</button>' : '') + '</span></div>' : '') +
      (aside ? '<div class="callout small tl-link" id="tl-aside"><span>This starts again from the ' + (S.from === 'set' ? 'same lineup' : 'site\'s best lineup') + ', with ' + esc(P(came).n) + ' in it.</span> <button type="button" class="btn sm" data-tlback>Bring back your swaps</button></div>' : '') +
      (forced ? '<p class="small muted" id="tl-forced">The best lineup has no place for ' + esc(P(came).n) + ' that week: Free Agents, For next week, counts that one on the bench. Here you see the starting spot where it costs least.</p>' : '') +
      (S.lost.length ? '<div class="callout warn small" id="tl-lost">' + lostText(S) + '</div>' : '') +
      '<div class="tl-from"><span class="small muted" id="tl-fl">Start from</span><div class="seg" role="group" aria-labelledby="tl-fl"></div></div><div class="card tl-bar"></div><p class="sr-only" role="status" id="tl-say"></p>' +
      '<div class="grid g2 tl-g"><div class="card" id="tl-lu"></div><div class="tl-side"><div class="card" id="tl-do"></div><div class="card flush" id="tl-cats"></div></div></div>';
    el.innerHTML = h;

    var box = function (s) { return U.qs(s, el); }, here = function () { return document.body.contains(box('.tl-bar')); };
    var changed = function () { return S.mv[S.from].length > 0; }, nSw = function (k) { return S.mv[k].filter(function (m) { return m[0] || m[1]; }).length; };
    // the lineup to beat them is only a choice of its own when it isn't one of the other two; and it is chosen against the lineup they
    // have set, so against their best one it could read 53% next to the site's best at 54%
    var chips = function () { return KEYS.filter(function (k) { return k !== 'set' || S.hasSet; }).filter(function (k) { return k !== 'beat' || S.from === k || S.mv.beat.length || ((S.vs === 'set' || !S.oppSet) && key(S.start(k).ids) !== key(S.start('best').ids)); }); };
    // the lineup the planner means: the one to set with the free agent on the roster (DP.pickupWeek);
    // where that lineup has no place for the player, the spot where it costs least
    function bring(id) {
      var p = P(id), st = S.start(S.from).ids, l; if (!p) return '';
      if (S.on[id]) {   // your own player: into the lineup as it is now; one who starts already is asked about once the page is drawn
        var now = S.list(), at; if (now.indexOf(id) >= 0) { starts = true; return id; }
        at = best(p, now, ['']); if (at) S.mv[S.from].push([at.o, id]); else S.lost.push({ n: p.n, why: T.no(now, '', id, wi, me) });
        return at ? id : '';
      }
      S.fa[id] = 1; if (!S.has(id)) { S.lose(id); return ''; }
      if (S.from !== 'set' && p.r) { l = ids(DP.pickupWeek(me, wi, p, S.them(S.vs), S.punt).A); if (l.indexOf(id) < 0) l = null; }
      if (!l) { var w = best(p, st, ['']); forced = !!w && S.from !== 'set'; if (!w) { S.lost.push({ n: p.n, why: T.no(st, '', id, wi, me) }); return ''; } l = T.after(st, w.o, id); }
      var old = S.mv[S.from], two = function (m) { return m.slice(0, 2).join(); }; S.set(l);
      if (old.map(two).join(';') !== S.mv[S.from].map(two).join(';')) { if (old.length) aside = T.kept = { k: S.from, mv: old, fa: Object.keys(S.fa), at: Date.now(), who: [me, wi, id].join() }; }
      else { S.mv[S.from] = old; if (T.kept && T.kept.who === [me, wi, id].join() && Date.now() - T.kept.at < 5000) aside = T.kept; }   // (the same again: who goes has been picked. A page opened while a box is closing is drawn twice, app.js: the swaps put aside are still offered)
      return id;
    }
    // where a player is worth most: in for one of `outs` (an empty spot first)
    function best(p, list, outs) {
      var b = null, base = S.worth(list);
      if (outs[0] === '' && T.no(list, '', p.id, wi, me)) outs = list;
      outs.forEach(function (o) { if (T.no(list, o, p.id, wi, me)) return; var d = S.worth(T.after(list, o, p.id)) - base; if (!b || d > b.d) b = { p: p, o: o, d: d }; });
      return b;
    }
    function pct(list) { var o = S.odds(list); return o ? U.odds(o.win) : '…'; }

    function drawTop() {
      var list = S.list(), n = S.score(list), s = S.score(S.start(S.from).ids), ch = changed(), few = U.vw() <= 600 ? 3 : 6;
      box('.tl-from .seg').innerHTML = chips().map(function (k) { return '<button type="button" data-tlfrom="' + k + '" class="' + (k === S.from ? 'on' : '') + '" aria-pressed="' + (k === S.from) + '"><b class="num">' + pct(S.start(k).ids) + '</b> ' + lab(k) + (k !== S.from && nSw(k) ? ' <span class="muted nw">+' + nSw(k) + (nSw(k) > 1 ? ' swaps' : ' swap') + '</span>' : '') + '</button>'; }).join('');
      var mv = E.CATS.map(function (c, i) { return [c, pts(n.pr[i].w) - pts(s.pr[i].w)]; }).filter(function (x) { return x[1] && S.punt.indexOf(x[0].k) < 0; }).sort(function (a, b) { return Math.abs(b[1]) - Math.abs(a[1]); });
      box('.tl-bar').innerHTML = '<div class="tl-n"><b class="num" id="tl-odds">' + pct(list) + '</b><span class="small">to win' + (ch ? '<br><span class="muted">was ' + pct(S.start(S.from).ids) + '</span>' : ' against<br>' + opp) + '</span></div>' +
        '<div class="tl-n"><b class="num" id="tl-exp">' + U.fmt(n.e, 1) + '</b><span class="small">of ' + E.NC + ' categories' + (ch ? '<br><span class="muted">was ' + U.fmt(s.e, 1) + '</span>' : '<br>expected') + '</span></div>' +
        '<p class="small tl-mv">' + (!ch ? '<span class="muted">Tap a player to swap him.</span>' : mv.length ? mv.slice(0, few).map(function (x) { return '<span class="nw">' + esc(x[0].l) + ' ' + ui.delta(x[1], 0) + '%</span>'; }).join(' · ') + (mv.length > few ? ' <span class="muted nw">+' + (mv.length - few) + ' more</span>' : '') : '<span class="muted">No category moves by a whole percent.</span>') + '</p>' + (ch ? '<button type="button" class="btn sm" data-tlundo>' + ui.icon('refresh', 'tl-ccw') + 'Undo</button>' : '');
    }
    // the players who could go in: healthy or not, with an NHL game that week
    function bench(list) { var go = S.room(list).go; return S.ros.filter(function (p) { return list.indexOf(p.id) < 0 && !go.some(function (x) { return x.p === p; }) && p.r && E.games(p, wi).N; }).map(function (p) { return [p, E.weeklyValue(p, wi)]; }).sort(function (a, b) { return b[1] - a[1]; }).map(function (x) { return x[0].id; }); }
    function drawLineup() {
      var list = S.list(), s = T.spots(list), st = S.start(S.from).ids, L = E.RULES.lineup, out = bench(list), go = S.room(list).go, rest = S.ros.filter(function (p) { return list.indexOf(p.id) < 0 && out.indexOf(p.id) < 0 && !go.some(function (x) { return x.p === p; }); });
      var grp = function (k) {
        var free = Math.max(0, L[k] - s[k].length), x = s[k].map(function (id) { var nu = st.indexOf(id) < 0; return row(S, id, nu ? ' tl-new' : '', nu ? '<span class="badge good">' + (S.on[id] ? 'in' : 'add') + '</span>' : '', ', starting. Take him out'); });
        for (var i = 0; i < free; i++) x.push('<button type="button" class="slot tl-row tl-empty" data-tlfill="' + k + '">' + ui.icon('useradd') + '<span>Empty ' + SPOT[k] + ' spot<span class="sr-only">. Put somebody in</span></span></button>');
        return '<h3>' + HEAD[k] + ' (' + L[k] + ')</h3><div class="lineup">' + x.join('') + '</div>';
      };
      box('#tl-lu').innerHTML = '<div class="tl-hd"><h2>Starting</h2><button type="button" class="btn sm" data-tlfree>' + ui.icon('pickup') + 'Try a free agent</button></div><div class="hint">G = NHL games that week. ▲ ▼ = against easier or harder opponents than his usual ones.</div>' + grp('F') + grp('D') + grp('G') +
        '<h2 class="tl-h2">Not starting</h2><div class="lineup">' + out.map(function (id) { var was = st.indexOf(id) >= 0; return row(S, id, '', was ? '<span class="badge bad">out</span>' : '', ', not starting. Put him in'); }).join('') +
        go.map(function (x) { return '<button type="button" class="slot tl-row tl-go" data-tlgo="' + esc(x.p.id) + '">' + ui.pos(x.p) + '<span class="plink">' + esc(x.p.n) + '</span><span class="badge bad">' + (x.how === 'IR' ? 'to IR' : x.how === 'minors' ? 'to Minors' : 'drop') + '</span><span class="gms">makes room</span><span class="sr-only">. Pick somebody else</span></button>'; }).join('') + '</div>' + (out.length || go.length ? '' : '<p class="small muted">Nobody else on this roster has an NHL game that week.</p>') +
        (rest.length ? '<details class="fine"><summary>' + rest.length + ' more with no NHL games or no projection that week</summary><p>' + rest.map(function (p) { return ui.plink(p); }).join(', ') + '</p></details>' : '');
    }
    function drawDo() {
      var list = S.list(), r = S.room(list), gone = r.go.map(function (x) { return x.p.id; }), sw = (S.hasSet ? T.pairs(S.start('set').ids, list) : []).map(function (x) { return [gone.indexOf(x[0]) >= 0 ? '' : x[0], x[1]]; }).filter(function (x) { return x[0] || x[1]; });
      var url = (DP.league.fantrax || {}).url, g = S.score(list).A.r.gFail, notes = [], li = [], y0 = DP.sy(0);
      var hurt = list.map(P).filter(function (p) { return E.injuredOut(p, wi); }), nm = function (a) { return a.map(function (p) { return ui.plink(p); }).join(', '); }, wv = r.add.filter(function (p) { return p.wv; });
      r.add.forEach(function (p) { li.push('<span>Add ' + ui.plink(p) + ' <span class="muted">' + (p.wv ? 'on waivers' : 'free agent') + ', ' + U.m(DP.faSalary(p)) + '</span></span>'); });
      r.go.forEach(function (x) { li.push('<span>' + (x.how === 'drop' ? 'Drop ' : 'Move ') + ui.plink(x.p) + (x.how === 'IR' ? ' to IR' : x.how === 'minors' ? ' to a Minors slot' : ' <span class="muted">' + DP.deadText(x.p) + '</span>') + '</span><button type="button" class="btn sm" data-tlgo="' + esc(x.p.id) + '">Change<span class="sr-only"> who makes room</span></button>'); });
      sw.forEach(function (x) { li.push('<span>' + (x[0] ? 'Bench ' + ui.plink(P(x[0])) : '') + (x[0] && x[1] ? ', start ' : x[1] ? 'Start ' : ', spot left empty') + (x[1] ? ui.plink(P(x[1])) + DP.fsTag(P(x[1])) : '') + '</span>'); });
      if (r.left > 0) notes.push('<div class="callout warn small tl-room"><span>That makes ' + (r.n - r.go.length) + ' players on Active + Bench, and ' + E.rosterLimit() + ' is the most: ' + (r.left > 1 ? r.left + ' have' : 'one has') + ' to go.</span> <button type="button" class="btn sm primary" data-tlgo="">Choose who goes</button></div>');
      if (r.sal > 0 || r.go.length || (r.cap < 0 && r.add.length + r.up.length)) notes.push(r.cap < 0 ? '<div class="callout warn small tl-room"><span>That is <b class="bad">' + U.m(-r.cap) + ' over the ' + y0 + ' cap</b>: clear room first. <a class="nw" href="' + DP.makeRoom.href(me, -r.cap) + '">Cheapest ways →</a></span>' + (r.left > 0 ? '' : ' <button type="button" class="btn sm" data-tlgo="">Choose who goes</button>') + '</div>' : '<p class="small muted">' + y0 + ' cap space after that: ' + U.m(r.cap) + '.</p>');
      if (wv.length) notes.push('<p class="small muted">' + nm(wv) + (wv.length > 1 ? ' are' : ' is') + ' on waivers: that takes a claim, and another team may win it.</p>');
      if (DP.minorsNote(r.up)) notes.push('<p class="small muted">' + DP.minorsNote(r.up) + '</p>');
      if (g > 0.12) notes.push('<p class="small warn">' + DP.catPct(g) + ' chance of fewer than ' + E.RULES.goalieMinGP + ' goalie games, which loses ' + esc(E.gMinLabel()) + '.</p>');
      if (hurt.length) notes.push('<p class="small warn">On the injury list and probably out that week: ' + nm(hurt) + '.</p>');
      box('#tl-do').innerHTML = '<h2>' + (S.hasSet ? 'What to change in Fantrax' : 'Your lineup for Fantrax') + '</h2>' +
        (!S.hasSet ? '<p class="small">No lineup is set in Fantrax yet, so the copy has all of it.</p>' : !li.length ? '<p class="small">Nothing: this is the lineup set in Fantrax' + esc(U.fxAsOf()) + '.</p>' : '') + (li.length ? '<ul class="list-plain tl-todo"><li>' + li.join('</li><li>') + '</li></ul>' : '') + notes.join('') +
        '<div class="controls u-mts">' + (sw.length || !S.hasSet ? '<button type="button" class="btn sm" data-tlcopy>' + ui.icon('copy') + (S.hasSet ? 'Copy the swaps' : 'Copy the lineup') + '</button>' : '') + '<button type="button" class="btn sm" data-tllink title="A link that opens exactly this lineup">' + ui.icon('link') + 'Copy link</button>' + (changed() ? '<button type="button" class="btn sm" data-tlover>Start over</button>' : '') + (url ? '<a class="btn sm" href="' + esc(url) + '" target="_blank" rel="noopener">Open Fantrax ↗</a>' : '') + '</div>';
    }
    function drawCats() {
      var n = S.score(S.list()), s = S.score(S.start(S.from).ids), a = E.catVec(n.A), b = E.catVec(S.them(S.vs)), ch = changed();
      box('#tl-cats').innerHTML = '<h2>Category by category</h2><div class="hint">' + (me === DP.state.team ? 'Your' : 'Their') + ' chance to win each one' + (ch ? ', and what your changes did to it' : '') + '. Then the week\'s projected totals. Fewer than ' + E.RULES.goalieMinGP + ' goalie games loses ' + esc(E.gMinLabel()) + ', which counts in the chances.' + (S.punt.length ? ' In the ' + (E.NC - S.punt.length) + ' you keep: <b>' + U.fmt(n.k, 1) + '</b> expected' + (ch ? ', was ' + U.fmt(s.k, 1) : '') + '.' : '') + '</div><div class="tbl-wrap"><table class="t"><thead><tr><th>Category</th><th class="num">To win</th>' + (ch ? '<th class="num">Was</th><th class="num">Change</th>' : '') + '<th class="num">' + (me === DP.state.team ? 'You</th><th class="num">Them' : U.teamShort(me) + '</th><th class="num">' + U.teamShort(S.opp)) + '</th></tr></thead><tbody>' + E.CATS.map(function (c, i) {
        var d = pts(n.pr[i].w) - pts(s.pr[i].w), off = S.punt.indexOf(c.k) >= 0;
        return '<tr><td title="' + esc(c.name) + '">' + (off ? '<span class="muted">' + ui.icon('ban') + ' ' + esc(c.l) + '<span class="sr-only"> (you\'re giving it up)</span></span>' : '<b>' + esc(c.l) + '</b>') + '</td><td class="num"><b>' + DP.catPct(n.pr[i].w) + '</b></td>' + (ch ? '<td class="num muted">' + DP.catPct(s.pr[i].w) + '</td><td class="num">' + (d ? ui.delta(d, 0) : '<span class="faint">0</span>') + '</td>' : '') + '<td class="num">' + DP.muFmt(i, a.mu[i]) + '</td><td class="num muted">' + DP.muFmt(i, b.mu[i]) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    }
    function aloud() {}   // (for draw: nobody to focus, but say the new numbers)
    // everything but the win chances is there at once; those are 3,000 simulated weeks each and come a turn later, this
    // lineup's first. after: who gets the focus once it's drawn; with one, a screen reader hears the numbers when they are in
    function draw(after) {
      var my = ++run; DP.keepFocus(el, function () { drawTop(); drawLineup(); drawDo(); drawCats(); });
      if (after) after();
      var todo = [S.list(), S.start(S.from).ids].concat(chips().map(function (k) { return S.start(k).ids; })).filter(function (l) { return !S.odds(l); });
      U.inTurns(todo, function (l, i) { S.odds(l, true); DP.keepFocus(el, drawTop); if (!i && after) tell(); }, null, function () { return my === run && here(); });
      if (!todo.length && after) tell();
    }
    function tell() { var n = S.score(S.list()), o = S.odds(S.list()), s = S.odds(S.start(S.from).ids, true); box('#tl-say').textContent = U.odds(o.win) + ' to win' + (changed() ? ', was ' + U.odds(s.win) : '') + '. ' + U.fmt(n.e, 1) + ' of ' + E.NC + ' categories' + (changed() ? ', was ' + U.fmt(S.score(S.start(S.from).ids).e, 1) : '') + '.'; }
    function shut() { if (!E.weekLocked(wi)) return false; ui.closeModal(); U.toast(weekName(wi) + ' has just locked', 5000); DP.render(); return true; }
    function look(id) { var b = id ? U.qsa('.tl-row', el).filter(function (x) { return x.dataset.tl === id; })[0] : box('#tl-do [data-tlgo]'); if (b) b.focus({ preventScroll: true }); }

    // ---------------------------------------------------------- one swap: who goes in for him, or who makes room for him
    S.swap = function (out, inn) {
      if (shut()) return false;
      var no = T.no(S.list(), out, inn, wi, me); if (no) { U.toast(no, 5000); return false; }
      if (inn && !S.on[inn]) S.fa[inn] = 1;
      S.mv[S.from].push([out, inn]); save(S); then(inn || out, inn && !S.on[inn]); return true;
    };
    // the page with that done. ask: when a spot or the cap is short, who goes is asked at once (closing the question leaves
    // it on the page); calling up your own player only says so on the page
    function then(id, ask) {
      var r = S.room(S.list()), nw = r.add[r.add.length - 1];
      if (ask && (r.left > 0 || (r.cap < 0 && r.can.some(function (x) { return DP.roomFrees(x) > 0; })))) { draw(); makeRoom(); } else { ui.closeModal(); draw(function () { look(id || (nw && nw.id)); }); }
    }
    var amount = function (x) { return '<span class="tl-d num">' + x + '</span>'; };
    function makeRoom(old) {
      if (shut()) return;
      var r = S.room(S.list(), old), who = r.add.concat(r.up), t0 = Date.now(), spot = r.left > 0, L = r.can.filter(function (x) { return spot || DP.roomFrees(x) > 0; });
      var m = DP.sidePanel('<div class="qv-grab" aria-hidden="true"></div><div class="tl-sheet"><h2>Who goes to make room' + (who.length < 4 ? ' for ' + esc(who.map(function (p) { return p.n; }).join(', ').replace(/, ([^,]*)$/, ' and $1')) : '') + '?</h2>' +
        '<p class="small muted">' + (spot ? 'Active + Bench would hold ' + (r.n - r.go.length) + ' players, and ' + E.rosterLimit() + ' is the most.' : 'The ' + DP.sy(0) + ' cap would be ' + U.m(-r.cap) + ' short.') + ' Cheapest to lose first. The amount is your ' + DP.sy(0) + ' cap space after it.</p>' +
        '<ul class="list-plain">' + L.map(function (x) {
          var p = x.p, c = r.cap + DP.roomFrees(x);
          return '<li><button type="button" class="slot tl-row' + (p.id === old ? ' tl-new' : '') + '" data-go="' + esc(p.id) + '"' + (old ? ' aria-pressed="' + (p.id === old) + '"' : '') + '>' + ui.pos(p) + '<span class="tl-2"><span class="plink">' + esc(p.n) + '</span><span class="small muted">' +
            (x.how === 'IR' ? 'injured: move to IR' + (/OUT|IR|Injured/i.test(p.inj[0]) ? '' : ' (listed ' + esc(p.inj[0]) + ': if Fantrax lets him into an IR slot)') : x.how === 'minors' ? 'move to a Minors slot' : 'drop (' + esc(p.ct) + ' ' + U.sal(p.sal26) + ') · ' + DP.deadText(p) + (p.DV >= 0.5 ? ' · dynasty value ' + U.fmt(p.DV, 1) : '')) + '</span></span>' + amount('<span class="' + (c < 0 ? 'bad' : '') + '">' + U.m(c) + '</span>') + '</button></li>';
        }).join('') + '</ul>' + (L.length ? '' : '<p class="small">Nobody on the bench can go' + (spot ? '' : ' and free cap') + '. Take a starter out first, or undo this.</p>') +
        (r.stuck.length ? '<p class="small muted">Not offered: ' + r.stuck.map(function (p) { return esc(p.n); }).join(', ') + '. A prospect past the games limit can\'t go back to the minors, and a drop gives the player away.</p>' : '') + '</div>');
      U.qs('.tl-sheet', m).addEventListener('click', function (e) {
        var b = e.target.closest('[data-go]'); if (!b || Date.now() - t0 < 300 || shut()) return;
        S.go(b.dataset.go, old); save(S); then('', true);
      });
    }
    // the free agents, best for this matchup first: for one starter's place (out), an empty spot, or wherever each is worth most
    function freeSheet(out, spot) {
      if (shut()) return;
      var list = S.list(), k0 = key(list) + S.vs + out + spot, t0 = Date.now(), slot = '', typed = '', L = S.top && S.top.k === k0 ? S.top.L : null, more = 12, pool = L ? [] : DP.faPool(wi, S.punt, 80).filter(function (p) { return me !== DP.state.team || !DP.notes.off(p); }), found = [];
      var one = function (p) { var o = best(p, list, [out]); return o && (!spot || T.spots(T.after(list, '', p.id))[spot].length > T.spots(list)[spot].length) && (!spot || !o.o) ? o : null; };
      var m = DP.sidePanel('<div class="qv-grab" aria-hidden="true"></div><div class="tl-sheet"><h2>' + (out ? 'A free agent for ' + esc(U.poss(P(out).n)) + ' spot' : spot ? 'A free agent for the empty ' + SPOT[spot] + ' spot' : 'Try a free agent') + '</h2>' +
        '<p class="small muted">Best for this week first: what each does to the categories you can expect to win against ' + opp + (S.punt.length ? ', without ' + DP.mycats.names(S.punt) : '') + '.</p>' +
        '<div class="tl-find"><input type="search" placeholder="Find by name" aria-label="Find a free agent by name" autocomplete="off">' + (out || spot ? '' : '<div class="seg" role="group" aria-label="Position">' + [['', 'All'], ['F', 'F'], ['D', 'D'], ['G', 'G']].map(function (x) { return '<button type="button" data-slot="' + x[0] + '" class="' + (x[0] ? '' : 'on') + '" aria-pressed="' + !x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>') + '</div>' +
        '<ul class="list-plain"></ul><p class="small" id="tl-fmsg" role="status"></p></div>'), w = U.qs('.tl-sheet', m), alive = function () { return document.body.contains(w); };
      var line = function (x) {
        var p = x.p, sub = (x.no ? x.no : (out || spot ? '' : (x.o ? 'in for ' + P(x.o).n : 'for the empty spot') + ' · ') + U.m(DP.faSalary(p))) + (p.wv ? ' · on waivers' : '');
        return '<li><button type="button" class="slot tl-row"' + (x.no ? ' disabled' : ' data-o="' + esc(x.o) + '" data-i="' + esc(p.id) + '"') + '>' + ui.pos(p) + '<span class="tl-2"><span class="plink">' + esc(p.n) + '</span><span class="small muted">' + esc(sub) + '</span></span>' + ui.injBadge(p) + (x.no ? '' : gamesOf(p, wi) + amount(Math.abs(x.d) < 0.005 ? '<span class="muted">0</span>' : ui.delta(x.d, 2))) + '</button></li>';
      };
      function show() {
        var words = DP.jumpNorm(typed).split(' ').filter(Boolean), hit = function (p) { var n = DP.jumpNorm(p.n).split(' '); return words.every(function (x) { return n.some(function (y) { return y.indexOf(x) === 0; }); }); }, r = (L || []).filter(function (x) { return !slot || x.p.slot === slot || (slot === 'D' && x.p.fd); }), msg = '', owned;
        if (words.length) {
          found = E.P.filter(function (p) { return !p.gm && hit(p); }).slice(0, 30).map(function (p) { return one(p) || { p: p, o: '', d: -99, no: T.no(list, out, p.id, wi, me) || 'No spot for this position.' }; }).sort(function (a, b) { return b.d - a.d; });
          owned = found.length ? [] : E.P.filter(function (p) { return p.gm && hit(p); }).slice(0, 3);
          r = found; msg = found.length ? '' : owned.length ? owned.map(function (p) { return p.n + (p.gm === me ? ' is on this roster already.' : ' is on ' + U.teamName(p.gm) + '.'); }).join(' ') : 'No free agent by that name.';
        } else if (!L) msg = 'Working out who helps most…'; else if (!r.length) msg = 'No free agent with a game that week fits.';
        U.qs('ul', w).innerHTML = r.slice(0, more).map(line).join('') + (r.length > more ? '<li><button type="button" class="btn sm" data-more>Show more</button></li>' : ''); U.qs('#tl-fmsg', w).textContent = msg;
      }
      if (!L) { found = []; U.inTurns(pool, function (p) { var o = one(p); if (o) found.push(o); }, function () { L = found.slice().sort(function (a, b) { return b.d - a.d; }); S.top = { k: k0, L: L }; show(); }, alive); }
      show();
      U.qs('input', w).addEventListener('input', function (e) { typed = e.target.value; more = 12; show(); });
      w.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b || Date.now() - t0 < 300) return;
        if (b.dataset.i) S.swap(b.dataset.o, b.dataset.i);
        else if (b.dataset.more !== undefined) { more += 20; show(); }
        else if (b.dataset.slot !== undefined) { slot = b.dataset.slot; more = 12; U.qsa('[data-slot]', w).forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); show(); }
      });
    }
    function sheet(id, spot) {
      if (shut()) return;
      var list = S.list(), p = id ? P(id) : null, starts = p && list.indexOf(id) >= 0, coming = p && !starts, base = S.score(list).k, t0 = Date.now(), bad = {}, opts = [];
      var opt = function (o, i) { opts.push({ o: o, i: i, d: S.score(T.after(list, o, i)).k - base }); };
      if (coming) { if (!T.no(list, '', id, wi)) opt('', id); else list.forEach(function (o) { if (!T.no(list, o, id, wi)) opt(o, id); }); }
      else {
        bench(list).forEach(function (i) { if (!T.no(list, starts ? id : '', i, wi) && (starts || T.spots(T.after(list, '', i))[spot].length > T.spots(list)[spot].length)) opt(starts ? id : '', i); else (bad[P(i).slot] = bad[P(i).slot] || []).push(P(i)); });
      }
      opts.sort(function (a, b) { return b.d - a.d; });
      if (starts) opt(id, '');
      var line = function (x) {
        var q0 = coming ? x.o && P(x.o) : x.i && P(x.i);
        return '<li><button type="button" class="slot tl-row" data-o="' + esc(x.o) + '" data-i="' + esc(x.i) + '">' + (q0 ? ui.pos(q0) + '<span class="plink">' + esc(q0.n) + '</span>' + ui.injBadge(q0) + DP.fsTag(q0) + gamesOf(q0, wi) : '<span>' + (coming ? 'Take the empty spot' : 'Leave his spot empty') + '</span><span class="gms"></span>') + '<span class="tl-d num">' + (Math.abs(x.d) < 0.005 ? '<span class="muted">0</span>' : ui.delta(x.d, 2)) + '</span></button></li>';
      };
      var no = Object.keys(bad).map(function (k) { return '<p>' + bad[k].map(function (x) { return esc(x.n); }).join(', ') + ': ' + (bad[k].length > 1 ? { F: 'forwards', D: 'defensemen', G: 'goalies' }[k] : IS[k]) + ', and those spots are taken.</p>'; }).join('');
      var m = DP.sidePanel('<div class="qv-grab" aria-hidden="true"></div><div class="tl-sheet"><h2>' + (starts ? 'Who goes in for ' + esc(p.n) + '?' : coming ? 'Who makes room for ' + esc(p.n) + '?' : 'Who takes the empty ' + SPOT[spot] + ' spot?') + '</h2>' +
        '<p class="small muted">The number is what the swap does to the categories you can expect to win against ' + opp + (S.punt.length ? ', without ' + DP.mycats.names(S.punt) : '') + '.</p>' +
        (opts.length > (starts ? 1 : 0) ? '' : '<p class="small">' + (coming ? esc(T.no(list, '', id, wi)) : 'Nobody else on this roster can take ' + (starts ? 'his' : 'that') + ' spot that week.') + '</p>') +
        '<ul class="list-plain">' + opts.map(line).join('') + '</ul>' + (coming ? '' : '<p><button type="button" class="btn sm" data-free>' + ui.icon('pickup') + 'Free agents for this spot</button></p>') + (no ? '<details class="fine"><summary>Why not the others?</summary>' + no + '</details>' : '') + (p ? '<p class="small">' + ui.plink(p, 'More about ' + p.n) + '</p>' : '') + '</div>');
      U.qs('.tl-sheet', m).addEventListener('click', function (e) {
        if (e.target.closest('[data-free]')) return freeSheet(starts ? id : '', starts ? '' : spot);
        var b = e.target.closest('[data-o]'); if (b && Date.now() - t0 > 300) S.swap(b.dataset.o, b.dataset.i);   // (the second tap of a double tap isn't a choice)
      });
    }
    el.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-tl], [data-tlfill], [data-tlfrom], [data-tlundo], [data-tlover], [data-tlcopy], [data-tllink], [data-tlfree], [data-tlgo], [data-tlkeep], [data-tlback]'); if (!b) return;
      var d = b.dataset, last;
      if (d.tlcopy !== undefined) DP.chat.copy(T.text(S));
      else if (d.tllink !== undefined) U.copy(DP.chat.link(U.hash('matchup', null, S.q())), 'Link copied. It opens exactly this lineup.');
      else if (d.tlkeep !== undefined) keepIt();
      else if (d.tlfree !== undefined) freeSheet('', '');
      else if (d.tlgo !== undefined) makeRoom(d.tlgo);
      else if (d.tl) sheet(d.tl); else if (d.tlfill) sheet('', d.tlfill);
      else if (shut()) return;
      else if (d.tlback !== undefined) { S.from = aside.k; S.mv[aside.k] = aside.mv; aside.fa.forEach(function (i) { S.fa[i] = 1; }); box('#tl-aside').remove(); save(S); draw(aloud); }
      else if (d.tlfrom) { S.from = d.tlfrom; save(S); draw(aloud); }
      else if (d.tlundo !== undefined) { last = S.mv[S.from].pop(); save(S); draw(function () { if (!changed()) look(last[0] || last[1]); }); }
      else { last = S.mv[S.from]; S.mv[S.from] = []; save(S); draw(function () { box('.tl-row').focus({ preventScroll: true }); }); U.undo('Back to the lineup you started from', function () { S.mv[S.from] = last; save(S); draw(aloud); }); }
    });
    box('#m-w').addEventListener('change', function (e) { DP.go('matchup', null, { view: 'try', w: e.target.value, team: q.team }); });
    if (box('#tl-vs')) box('#tl-vs').addEventListener('change', function (e) { if (shut()) return; S.vs = e.target.value; save(S); draw(aloud); });
    // a link to your own team's lineup becomes the one this device keeps
    function keepIt() {
      var was = U.store.get('trylu', null), at = S.q(); if (shut()) return;
      S.link = false; save(S); U.setQuery({ lu: '', add: '', drop: '', from: '', vs: '', team: '' }); DP.render();
      U.undo('This is your own lineup to work on now', function () { if (was) U.store.set('trylu', was); else U.store.del('trylu'); DP.go('matchup', null, at); });
    }
    T.now = S; draw();
    if (starts) sheet(came); else if (came && !S.on[came] && S.room(S.list()).left > 0) makeRoom();
  };

  // whoever has moved since a swap was kept or a link was sent, in words
  function lostText(S) {
    var on = S.lost.filter(function (x) { return !x.fa && !x.why; }), h = [];
    if (on.length) h.push(on.map(function (x) { return x.n; }).join(' and ') + (on.length > 1 ? ' are' : ' is') + ' no longer on this roster' + (on.length === 1 && on[0].at ? ' (' + on[0].at + ' now)' : '') + ', so ' + (S.link ? (on.length > 1 ? 'those spots are' : 'that spot is') + ' empty.' : 'the swap you tried is gone too.'));
    S.lost.forEach(function (x) { if (x.why) h.push(x.why); else if (x.fa) h.push(x.n + (x.at ? ' is on ' + x.at + ' now, so no longer a free agent' : ' is no longer in the player list') + (S.link ? ': that spot is empty.' : '.')); });
    return esc(h.join(' ')) + (S.link ? ' The numbers are for what is left of the lineup.' : '');
  }
})();
