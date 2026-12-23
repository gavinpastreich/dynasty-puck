/* Dynasty Puck HQ - Try a lineup, a view of the Weekly Matchup page (#/matchup?view=try): put players in and out of next
   week's lineup and see the win chance, the expected categories and every category move at once.
   The numbers are the other pages' own: a lineup is scored by E.teamWeek and E.matchupProbs and simulated by DP.weekSim, and
   a lineup that is one of the site's own (as set in Fantrax, the best one, the one to beat this opponent) is that very
   object, so with nothing changed it reads as on the Weekly Matchup.
     start  'set' (as set in Fantrax) | 'best' (E.baseline) | 'beat' (DP.tunedLineup, as on the Weekly Matchup)
     vs     'best' (their best lineup) | 'set' (theirs as set in Fantrax)
     store  dp_trylu = { s: season, t: { team: { week: { from, vs, mv: { set: [[out, in], ...], best: [], beat: [] } } } } }
            out or in = '' for an empty spot. Weeks that have locked go, and so does a swap whose player left the roster
   DP.tryLu.no(list, out, in, wi)   why a swap can't be made, in words, or ''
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
  T.no = function (list, out, inn, wi) {
    var o = out && P(out), p = inn && P(inn), L = DP.E.RULES.lineup, s;
    if (out && list.indexOf(out) < 0) return (o ? o.n : 'He') + ' isn\'t in this lineup.';
    if (!inn) return '';
    if (!p) return 'He isn\'t on this roster.';
    if (list.indexOf(inn) >= 0) return p.n + ' is already in this lineup.';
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
    if (none && S.from === d && S.vs === 'best') { delete t[w]; if (!Object.keys(t).length) delete a.t[S.t]; } else t[w] = { from: S.from, vs: S.vs, mv: S.mv };
    if (Object.keys(a.t).length) { if (!U.store.set('trylu', a)) U.toast('This browser won\'t keep it: its storage is full or switched off', 6000); } else U.store.del('trylu');
  }
  // the saved swaps on today's roster. One made in Fantrax since is done; one whose player is gone is dropped, and said so
  function sound(S, k, mv) {
    var list = S.start(k).ids, out = [];
    (Array.isArray(mv) ? mv : []).forEach(function (m) {
      if (!Array.isArray(m)) return;
      var o = String(m[0] || ''), i = String(m[1] || ''), gone = [o, i].filter(function (id) { return id && !S.on[id]; });
      if (gone.length) { gone.forEach(function (id) { var n = P(id) ? P(id).n : 'A player'; if (S.gone.indexOf(n) < 0) S.gone.push(n); }); return; }
      if ((!o && !i) || (i && list.indexOf(i) >= 0) || (o && list.indexOf(o) < 0) || T.no(list, o, i, S.wi)) return;
      out.push([o, i]); list = T.after(list, o, i);
    });
    return out;
  }

  // ------------------------------------------------------------ the numbers
  var key = function (ids) { return ids.slice().sort().join(); };
  var ids = function (A) { return A.lu.F.concat(A.lu.D, A.lu.G).map(function (x) { return x.p.id; }); };
  function exp(X) { return DP.E.sum(X.map(function (x) { return x.w + x.t / 2; })); }
  function kept(X, punt) { return punt.length ? DP.mycats.kept(X.map(function (x) { return x.w + x.t / 2; }), punt) : exp(X); }
  // everything about one team's week: its possible starting points, their lineup, and what is scored so far
  T.state = function (team, wi) {
    var E = DP.E, ros = E.rosters[team], opp = E.opponent(team, wi), O = { injuries: true }, mine = E.setLineupIds(team), theirs = E.setLineupIds(opp), M = {}, B = {}, W = {}, seen = {}, S;
    var week = function (t, only) { return E.teamWeek(E.rosters[t], wi, only ? { only: only, injuries: true } : O); }, best = function (t) { return (E.baseline[t] && E.baseline[t][wi]) || week(t); };
    S = { t: team, wi: wi, opp: opp, ros: ros, on: {}, punt: DP.mycats ? DP.mycats.on(team) : [], first: mine ? 'set' : 'best', from: mine ? 'set' : 'best', vs: 'best', mv: { set: [], best: [], beat: [] }, gone: [], hasSet: !!mine, oppSet: !!theirs };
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
    // 3,000 simulated weeks: only what has been worked out already, unless `now`
    S.odds = function (list, now) { var k = S.vs + key(list); if (!seen[k] && now) seen[k] = DP.weekSim(team, opp, S.score(list).A, S.them(S.vs), wi + 1); return seen[k] || null; };
    var was = (all().t[team] || {})[wi + 1];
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
  var NOW = { R: 'on your bench', M: 'in a Minors slot', IR: 'in an IR slot' };
  T.text = function (S) {
    var E = DP.E, list = S.list(), n = S.score(list), o = S.odds(list, true), head = [U.teamName(S.t) + ', ' + DP.chat.week(S.wi)], w;
    var tail = U.odds(o.win) + ' to win against ' + U.teamName(S.opp) + ', ' + U.fmt(n.e, 1) + ' of ' + E.NC + ' categories expected';
    if (!S.hasSet) return DP.chat.lineup(S.t, T.lu(S, list), S.wi, tail);
    T.pairs(S.start('set').ids, list).forEach(function (x) { head.push((x[0] ? 'Bench ' + P(x[0]).n : '') + (x[0] && x[1] ? ', start ' : x[1] ? 'Start ' : '') + (x[1] ? P(x[1]).n + (/^(M|IR)$/.test(P(x[1]).fs) ? ' (' + NOW[P(x[1]).fs] + ')' : '') : '')); });
    w = S.odds(S.start('set').ids, true);
    return head.concat(tail + (head.length > 1 ? '. As set in Fantrax now: ' + U.odds(w.win) : ''), 'Projected by Dynasty Puck HQ').join('\n');
  };
  T.lu = function (S, list) { var s = T.spots(list), f = function (id) { return { p: P(id) }; }; return { F: s.F.map(f), D: s.D.map(f), G: s.G.map(f) }; };

  // ------------------------------------------------------------ the page
  function gamesOf(p, wi) { var g = DP.E.games(p, wi); return '<span class="gms">' + (g.N || 0) + 'G' + (p.inj && g.N && g.m < g.N - 0.2 ? ' <span title="Games he is expected to play">(' + U.fmt(g.m, 1) + ')</span>' : '') + '</span>' + DP.oppTag(p, g); }
  function row(S, id, cls, tag, say) {
    var p = P(id);
    return '<button type="button" class="slot tl-row' + cls + '" data-tl="' + esc(id) + '">' + ui.pos(p) + '<span class="plink">' + esc(p.n) + '</span>' + ui.injBadge(p) + (tag || DP.fsTag(p)) + gamesOf(p, S.wi) + '<span class="sr-only">' + say + '</span></button>';
  }
  var lab = function (k) { return k === 'set' ? 'Set in Fantrax' : k === 'best' ? 'Site\'s best' : 'To beat them'; };
  var pts = function (x) { return +(x * 100).toFixed(0); };

  T.render = function (el, hsh) {
    var E = DP.E, q = hsh.q, me = q.team || DP.state.team, lw = E.lockWeek(), wi = q.w ? +q.w - 1 : lw, whose = me === DP.state.team ? 'your' : esc(U.poss(U.teamName(me)));
    document.title = 'Try a lineup · Dynasty Puck HQ';
    var h = '<div class="page-head"><h1>' + ui.icon('swap') + 'Try a lineup</h1><p class="sub">Put players in and out of ' + (me ? whose : 'your') + ' lineup and see at once what it does to the week. Nothing changes in Fantrax.</p></div>';
    var say = function (x) { el.innerHTML = h + '<div class="callout">' + x + '</div>'; }, link = function (i) { return U.hash('matchup', null, { view: 'try', w: i + 1, team: q.team }); };
    if (!me) { el.innerHTML = h; ui.needTeam(el.appendChild(document.createElement('div')), 'what your own lineup is worth'); return; }
    if (lw === null) return say('No lineups left to set this season.');
    if (wi < lw) return say(ui.icon('lock') + ' <b>' + esc(weekName(wi)) + ' is locked</b>: those lineups can\'t be changed any more. ' + (E.opponent(me, lw) ? '<a class="btn sm primary" href="' + link(lw) + '">Try ' + esc(weekName(lw)) + '</a> ' : '') + '<a class="btn sm" href="' + U.hash('live', null, { w: wi + 1 }) + '">' + (wi === E.nowWeek() ? 'The score so far' : 'How it went') + '</a>');
    if (!E.opponent(me, wi)) return say(DP.noOppText(me, wi));

    var S = T.state(me, wi), run = 0, opp = esc(U.teamName(S.opp)), nw = E.nowWeek();
    // a link says where to start, but a lineup already being worked on comes back
    if (KEYS.indexOf(q.from) >= 0 && (q.from !== 'set' || S.hasSet) && (q.from === 'beat' || !S.mv[S.from].length)) S.from = q.from;
    if (/^(best|set)$/.test(q.vs)) S.vs = q.vs === 'set' && S.oppSet ? 'set' : 'best';
    save(S); if (q.from || q.vs) U.setQuery({ from: '', vs: '' });   // (a page drawn again keeps what was picked since)
    var weeks = E.weeks.map(function (_, i) { return i; }).filter(function (i) { return i >= lw && E.opponent(me, i); }); weeks = weeks.filter(function (i, k) { return k < 4 || i === wi; });
    h += '<div class="controls"><label>Week <select id="m-w">' + weeks.map(function (i) { return '<option value="' + (i + 1) + '"' + (i === wi ? ' selected' : '') + '>' + esc(weekName(i)) + ' · vs ' + esc(U.teamName(E.opponent(me, i))) + '</option>'; }).join('') + '</select></label>' +
      (S.oppSet ? '<label>Against <select id="tl-vs"><option value="best">their best lineup</option><option value="set"' + (S.vs === 'set' ? ' selected' : '') + '>their lineup set in Fantrax</option></select></label>' : '') + '<a class="btn sm" href="' + U.hash('matchup', null, { w: wi + 1, a: q.team }) + '">' + ui.icon('eye') + 'The whole matchup</a></div>' +
      '<p class="small muted">' + (nw >= 0 && wi === lw ? esc(weekName(nw)) + ' is locked, so this is for ' + esc(weekName(wi)) + ': it ' : esc(weekName(wi)) + ' ') + esc(DP.lockText(wi)) + '.</p>' +
      (DP.mycats ? DP.mycats.line(me, { say: 'The players to swap are ranked without them; win chances count all ' + E.NC + '.' }) : '') +
      (S.gone.length ? '<div class="callout warn small">' + esc(S.gone.join(' and ')) + (S.gone.length > 1 ? ' are' : ' is') + ' no longer on this roster, so the swap you tried is gone too.</div>' : '') +
      '<div class="tl-from"><span class="small muted" id="tl-fl">Start from</span><div class="seg" role="group" aria-labelledby="tl-fl"></div></div><div class="card tl-bar"></div><p class="sr-only" role="status" id="tl-say"></p>' +
      '<div class="grid g2 tl-g"><div class="card" id="tl-lu"></div><div class="tl-side"><div class="card" id="tl-do"></div><div class="card flush" id="tl-cats"></div></div></div>';
    el.innerHTML = h;

    var box = function (s) { return U.qs(s, el); }, here = function () { return document.body.contains(box('.tl-bar')); };
    var changed = function () { return S.mv[S.from].length > 0; };
    // the lineup to beat them is only a choice of its own when it isn't one of the other two
    var chips = function () { return KEYS.filter(function (k) { return k !== 'set' || S.hasSet; }).filter(function (k) { return k !== 'beat' || S.from === k || S.mv.beat.length || key(S.start(k).ids) !== key(S.start('best').ids); }); };
    function pct(list) { var o = S.odds(list); return o ? U.odds(o.win) : '…'; }

    function drawTop() {
      var list = S.list(), n = S.score(list), s = S.score(S.start(S.from).ids), ch = changed(), few = U.vw() <= 600 ? 3 : 6;
      box('.tl-from .seg').innerHTML = chips().map(function (k) { return '<button type="button" data-tlfrom="' + k + '" class="' + (k === S.from ? 'on' : '') + '" aria-pressed="' + (k === S.from) + '"><b class="num">' + pct(S.start(k).ids) + '</b> ' + lab(k) + (k !== S.from && S.mv[k].length ? ' <span class="muted nw">+' + S.mv[k].length + (S.mv[k].length > 1 ? ' swaps' : ' swap') + '</span>' : '') + '</button>'; }).join('');
      var mv = E.CATS.map(function (c, i) { return [c, pts(n.pr[i].w) - pts(s.pr[i].w)]; }).filter(function (x) { return x[1] && S.punt.indexOf(x[0].k) < 0; }).sort(function (a, b) { return Math.abs(b[1]) - Math.abs(a[1]); });
      box('.tl-bar').innerHTML = '<div class="tl-n"><b class="num" id="tl-odds">' + pct(list) + '</b><span class="small">to win' + (ch ? '<br><span class="muted">was ' + pct(S.start(S.from).ids) + '</span>' : ' against<br>' + opp) + '</span></div>' +
        '<div class="tl-n"><b class="num" id="tl-exp">' + U.fmt(n.e, 1) + '</b><span class="small">of ' + E.NC + ' categories' + (ch ? '<br><span class="muted">was ' + U.fmt(s.e, 1) + '</span>' : '<br>expected') + '</span></div>' +
        '<p class="small tl-mv">' + (!ch ? '<span class="muted">Tap a player to swap him.</span>' : mv.length ? mv.slice(0, few).map(function (x) { return '<span class="nw">' + esc(x[0].l) + ' ' + ui.delta(x[1], 0) + '%</span>'; }).join(' · ') + (mv.length > few ? ' <span class="muted nw">+' + (mv.length - few) + ' more</span>' : '') : '<span class="muted">No category moves by a whole percent.</span>') + '</p>' + (ch ? '<button type="button" class="btn sm" data-tlundo>' + ui.icon('refresh', 'tl-ccw') + 'Undo</button>' : '');
    }
    // the players who could go in: healthy or not, with an NHL game that week
    function bench(list) { return S.ros.filter(function (p) { return list.indexOf(p.id) < 0 && p.r && E.games(p, wi).N; }).map(function (p) { return [p, E.weeklyValue(p, wi)]; }).sort(function (a, b) { return b[1] - a[1]; }).map(function (x) { return x[0].id; }); }
    function drawLineup() {
      var list = S.list(), s = T.spots(list), st = S.start(S.from).ids, L = E.RULES.lineup, out = bench(list), rest = S.ros.filter(function (p) { return list.indexOf(p.id) < 0 && out.indexOf(p.id) < 0; });
      var grp = function (k) {
        var free = Math.max(0, L[k] - s[k].length), x = s[k].map(function (id) { var nu = st.indexOf(id) < 0; return row(S, id, nu ? ' tl-new' : '', nu ? '<span class="badge good">in</span>' : '', ', starting. Take him out'); });
        for (var i = 0; i < free; i++) x.push('<button type="button" class="slot tl-row tl-empty" data-tlfill="' + k + '">' + ui.icon('useradd') + '<span>Empty ' + SPOT[k] + ' spot<span class="sr-only">. Put somebody in</span></span></button>');
        return '<h3>' + HEAD[k] + ' (' + L[k] + ')</h3><div class="lineup">' + x.join('') + '</div>';
      };
      box('#tl-lu').innerHTML = '<h2>Starting</h2><div class="hint">G = NHL games that week.</div>' + grp('F') + grp('D') + grp('G') +
        '<h2 class="tl-h2">Not starting</h2><div class="lineup">' + out.map(function (id) { var was = st.indexOf(id) >= 0; return row(S, id, '', was ? '<span class="badge bad">out</span>' : '', ', not starting. Put him in'); }).join('') + '</div>' + (out.length ? '' : '<p class="small muted">Nobody else on this roster has an NHL game that week.</p>') +
        (rest.length ? '<details class="fine"><summary>' + rest.length + ' more with no NHL games or no projection that week</summary><p>' + rest.map(function (p) { return ui.plink(p); }).join(', ') + '</p></details>' : '');
    }
    function drawDo() {
      var list = S.list(), sw = S.hasSet ? T.pairs(S.start('set').ids, list) : [], ps = list.map(P), up = sw.map(function (x) { return P(x[1]); }).filter(function (p) { return p && (p.fs === 'M' || p.fs === 'IR'); }), url = (DP.league.fantrax || {}).url, g = S.score(list).A.r.gFail, notes = [];
      var hurt = ps.filter(function (p) { return E.injuredOut(p, wi); }), nm = function (a) { return a.map(function (p) { return ui.plink(p); }).join(', '); };
      if (g > 0.12) notes.push('<p class="small warn">' + U.pct(g) + ' chance of fewer than ' + E.RULES.goalieMinGP + ' goalie games, which loses ' + esc(E.gMinLabel()) + '.</p>');
      if (hurt.length) notes.push('<p class="small warn">On the injury list and probably out that week: ' + nm(hurt) + '.</p>');
      if (up.length) notes.push(callUps(S, list, up));
      box('#tl-do').innerHTML = '<h2>' + (S.hasSet ? 'What to change in Fantrax' : 'Your lineup for Fantrax') + '</h2>' +
        (!S.hasSet ? '<p class="small">No lineup is set in Fantrax yet, so the copy has all of it.</p>' : !sw.length ? '<p class="small">Nothing: this is the lineup set in Fantrax' + esc(U.fxAsOf()) + '.</p>' :
          '<ul class="list-plain">' + sw.map(function (x) { return '<li><span>' + (x[0] ? 'Bench ' + ui.plink(P(x[0])) : '') + (x[0] && x[1] ? ', start ' : x[1] ? 'Start ' : ', spot left empty') + (x[1] ? ui.plink(P(x[1])) + DP.fsTag(P(x[1])) : '') + '</span></li>'; }).join('') + '</ul>') + notes.join('') +
        '<div class="controls u-mts">' + (sw.length || !S.hasSet ? '<button type="button" class="btn sm" data-tlcopy>' + ui.icon('copy') + (S.hasSet ? 'Copy the swaps' : 'Copy the lineup') + '</button>' : '') + (changed() ? '<button type="button" class="btn sm" data-tlover>Start over</button>' : '') + (url ? '<a class="btn sm" href="' + esc(url) + '" target="_blank" rel="noopener">Open Fantrax ↗</a>' : '') + '</div>';
    }
    function drawCats() {
      var n = S.score(S.list()), s = S.score(S.start(S.from).ids), a = E.catVec(n.A), b = E.catVec(S.them(S.vs)), ch = changed();
      box('#tl-cats').innerHTML = '<h2>Category by category</h2><div class="hint">' + (me === DP.state.team ? 'Your' : 'Their') + ' chance to win each one' + (ch ? ', and what your changes did to it' : '') + '. Then the week\'s projected totals.' + (S.punt.length ? ' In the ' + (E.NC - S.punt.length) + ' you keep: <b>' + U.fmt(n.k, 1) + '</b> expected' + (ch ? ', was ' + U.fmt(s.k, 1) : '') + '.' : '') + '</div><div class="tbl-wrap"><table class="t"><thead><tr><th>Category</th><th class="num">To win</th>' + (ch ? '<th class="num">Was</th><th class="num">Change</th>' : '') + '<th class="num">' + (me === DP.state.team ? 'You</th><th class="num">Them' : esc(U.teamAbbr(me)) + '</th><th class="num">' + esc(U.teamAbbr(S.opp))) + '</th></tr></thead><tbody>' + E.CATS.map(function (c, i) {
        var d = pts(n.pr[i].w) - pts(s.pr[i].w), off = S.punt.indexOf(c.k) >= 0;
        return '<tr><td title="' + esc(c.name) + '">' + (off ? '<span class="muted">' + ui.icon('ban') + ' ' + esc(c.l) + '<span class="sr-only"> (you\'re giving it up)</span></span>' : '<b>' + esc(c.l) + '</b>') + '</td><td class="num"><b>' + U.pct(n.pr[i].w) + '</b></td>' + (ch ? '<td class="num muted">' + U.pct(s.pr[i].w) + '</td><td class="num">' + (d ? ui.delta(d, 0) : '<span class="faint">0</span>') + '</td>' : '') + '<td class="num">' + DP.muFmt(i, a.mu[i]) + '</td><td class="num muted">' + DP.muFmt(i, b.mu[i]) + '</td></tr>';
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
    function look(id) { var b = U.qsa('.tl-row', el).filter(function (x) { return x.dataset.tl === id; })[0]; if (b) b.focus({ preventScroll: true }); }

    // ---------------------------------------------------------- one swap: who goes in for him, or who makes room for him
    S.swap = function (out, inn) {
      if (shut()) return false;
      var no = T.no(S.list(), out, inn, wi); if (no) { U.toast(no, 5000); return false; }
      S.mv[S.from].push([out, inn]); save(S); ui.closeModal(); draw(function () { look(inn || out); }); return true;
    };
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
        '<ul class="list-plain">' + opts.map(line).join('') + '</ul>' + (no ? '<details class="fine"><summary>Why not the others?</summary>' + no + '</details>' : '') + (p ? '<p class="small">' + ui.plink(p, 'More about ' + p.n) + '</p>' : '') + '</div>');
      U.qs('.tl-sheet', m).addEventListener('click', function (e) {
        var b = e.target.closest('[data-o]'); if (b && Date.now() - t0 > 300) S.swap(b.dataset.o, b.dataset.i);   // (the second tap of a double tap isn't a choice)
      });
    }
    el.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-tl], [data-tlfill], [data-tlfrom], [data-tlundo], [data-tlover], [data-tlcopy]'); if (!b) return;
      var d = b.dataset, last;
      if (d.tlcopy !== undefined) DP.chat.copy(T.text(S));
      else if (d.tl) sheet(d.tl); else if (d.tlfill) sheet('', d.tlfill);
      else if (shut()) return;
      else if (d.tlfrom) { S.from = d.tlfrom; save(S); draw(aloud); }
      else if (d.tlundo !== undefined) { last = S.mv[S.from].pop(); save(S); draw(function () { if (!changed()) look(last[0] || last[1]); }); }
      else { last = S.mv[S.from]; S.mv[S.from] = []; save(S); draw(function () { box('.tl-row').focus({ preventScroll: true }); }); U.undo('Back to the lineup you started from', function () { S.mv[S.from] = last; save(S); draw(aloud); }); }
    });
    box('#m-w').addEventListener('change', function (e) { DP.go('matchup', null, { view: 'try', w: e.target.value, team: q.team }); });
    if (box('#tl-vs')) box('#tl-vs').addEventListener('change', function (e) { if (shut()) return; S.vs = e.target.value; save(S); draw(aloud); });
    T.now = S; draw();
  };

  // players called up from a Minors or IR slot take a roster spot, and his salary counts on the cap again: what has to go
  // first, cheapest first, as on the Team Hub (E.roomMoves). Then whether one can go back down (DP.minorsNote)
  function callUps(S, list, up) {
    var E = DP.E, lim = E.rosterLimit(), n = S.ros.filter(function (p) { return p.fs === 'A' || p.fs === 'R'; }).length + up.length, over = n - lim, keep = {}, sal = E.sum(up.map(function (p) { return E.offCap(p) && typeof p.cy[0] === 'number' ? p.cy[0] : 0; })), mv, room, h = [];
    list.forEach(function (id) { keep[id] = 1; });
    mv = over > 0 ? E.roomMoves(S.t, S.wi, keep).slice(0, over) : [];
    room = E.teamCap(S.t)[0].space - sal + E.sum(mv.map(function (x) { return x.how === 'minors' ? 0 : x.free; }));
    if (over > 0) h.push('That makes ' + n + ' players on Active + Bench (max ' + lim + '), so ' + over + (over > 1 ? ' have' : ' has') + ' to go, cheapest first: ' + (mv.map(function (x) { return DP.roomMoveText(x, true); }).join(', ') || 'nobody can go for free') + '.');
    if (sal > 0 || room < 0) h.push(DP.sy(0) + ' cap space after that: ' + (room < 0 ? '<b class="bad">' + U.m(room) + ', so clear room first</b>' : U.m(room)) + '.');
    return (h.length ? '<div class="callout warn small">' + h.join(' ') + '</div>' : '') + (DP.minorsNote(up) ? '<p class="small muted">' + DP.minorsNote(up) + '</p>' : '');
  }
})();
