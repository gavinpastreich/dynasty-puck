/* Dynasty Puck HQ - Weekly Matchup, the season simulation with other settings (Playoff Picture), Offseason Signing
   Simulator. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, C = DP.C;
  DP.pages = DP.pages || {};

  var catFmt = DP.muFmt;   // (pages-overview.js)
  var out1 = null;   // a starter just taken out with his ✕: said, with the new odds, once the page is drawn again
  function weekOptions(sel) {
    return DP.E.weeks.map(function (w, i) {
      var lab = U.wk(w, 'sh');
      return '<option value="' + (i + 1) + '"' + (i + 1 === sel ? ' selected' : '') + '>' + lab + ' · ' + U.date(new Date(w.start + 'T12:00:00Z')) + '–' + U.date(new Date(w.end + 'T12:00:00Z')) + '</option>';
    }).join('');
  }
  // ------------------------------------------------------------ Weekly matchup
  DP.pages.matchup = {
    title: 'Weekly Matchup',
    render: function (el, hsh) {
      var E = DP.E, q = hsh.q, me = DP.state.team;
      if (q.view === 'try' && DP.tryLu) return DP.tryLu.render(el, hsh);   // Try a lineup (pages-trylineup.js)
      // the next lock: a week already locked is simulated from its start with best lineups, which isn't the live picture
      // (fourth HQ usability test: Week 12 opened here at 86% while Live and the dashboard said 100%)
      var lk = DP.lockWeekNo(), w = +(q.w || (E.weekGames(lk).length || E.nowWeek() < 0 ? lk : DP.currentWeek())), wi = w - 1;   // a playoff round nobody is paired for yet: the one being played
      var games = DP.E.weekGames(w);
      // (a link can be cut short, old or typed by hand: a team or a player the site doesn't know is left out, and a player's id
      // whose stars a chat has eaten still counts)
      var team = function (t) { return E.teams.indexOf(t) >= 0 ? t : ''; }, a = team(q.a) || me, b = team(q.b);
      if (a && !b) { var g0 = games.find(function (g) { return g[1] === a || g[2] === a; }); if (g0) b = g0[1] === a ? g0[2] : g0[1]; }
      if (!a || !b) { a = a || (games[0] ? games[0][1] : E.teams[0]); b = b || (games[0] ? games[0][2] : E.teams[1]); }
      if (a === b) b = E.teams.find(function (t) { return t !== a; });
      var excl = {}; (q.x || '').split(',').forEach(function (x) { [x, '*' + x + '*'].forEach(function (id) { if (Object.prototype.hasOwnProperty.call(E.byId, id)) excl[id] = 1; }); }); var x0 = Object.keys(excl).join(',');
      var autoInj = q.inj !== '0', useSet = q.set === '1';
      var h = '<div class="page-head"><h1>' + ui.icon('matchup') + 'Weekly Matchup</h1><p class="sub">Who wins the week, in which categories, and the lineup that gives you the best chance. Projected from each side\'s lineup and the NHL games its players have that week.</p></div>';
      h += '<div class="controls"><label>Week <select id="m-w">' + weekOptions(w) + '</select></label><label>Team A <select id="m-a">' + U.teamOptions(a) + '</select></label><label>Team B <select id="m-b">' + U.teamOptions(b) + '</select></label>' +
        (E.opponent(a, wi) && E.opponent(a, wi) !== b ? '<button class="btn sm" id="m-sched">Use scheduled opponent</button>' : '') + '<span class="togs"><label class="tog" title="Bench players listed OUT / on IR / holding out on Daily Faceoff for the weeks their status implies"><input type="checkbox" id="m-inj"' + (autoInj ? ' checked' : '') + '> Bench the injured</label>' +
        '<label class="tog" title="Use the lineups each team has set in Fantrax (Active slots) instead of the optimal lineup"><input type="checkbox" id="m-set"' + (useSet ? ' checked' : '') + '> Lineups as set in Fantrax</label></span></div>';
      var oA = { exclude: excl, injuries: autoInj, only: useSet ? E.setLineupIds(a) : null }, oB = { exclude: excl, injuries: autoInj, only: useSet ? E.setLineupIds(b) : null };
      var lineup = function (t, o) { return o.only || !autoInj ? E.teamWeek(E.rosters[t], wi, o) : DP.weekLu(t, wi, excl); }, A = lineup(a, oA), B = lineup(b, oB);   // (the best lineup is the one every page means)
      if (useSet && (!oA.only || !oB.only)) h += '<div class="callout warn small">' + [a, b].filter(function (t) { return !E.setLineupIds(t); }).map(function (t) { return esc(U.teamName(t)); }).join(' and ') + ': no Fantrax lineup set, so the best lineup is used.</div>';
      var pr = E.matchupProbs(A, B), ca = E.catVec(A), cb = E.catVec(B);
      // each side's own expected cats: when both miss the goalie minimum both lose GAA and SV%, so the two don't add up
      // to 15 (B was shown as 15 - A: 9.4 here, 9.3 in the table below. HQ usability test)
      var eCats = function (X, Y) { return E.sum(E.matchupProbs(X, Y).map(function (x) { return x.w + x.t / 2; })); };
      var expA = E.sum(pr.map(function (x) { return x.w + x.t / 2; })), expB = eCats(B, A), mc = DP.weekSim(a, b, A, B, w);
      var wk = E.weeks[wi];
      var yours = DP.tryLu && (a === me || b === me) && E.lockWeek() !== null && wi >= E.lockWeek() && E.opponent(me, wi) === (a === me ? b : a);   // your own matchup, still to lock
      var side1 = function (t, win, ex) { return DP.statTile(U.teamName(t) + ' wins the week', U.odds(win), U.fmt(ex, 1) + ' of ' + E.NC + ' categories expected'); };
      // somebody's link on a phone that has no team yet: what this is, and the way to your own
      if (!me) h += '<div class="callout small mu-pick"><span><b>' + esc(U.teamName(a)) + ' against ' + esc(U.teamName(b)) + '</b>, ' + esc(DP.weekName(wi).replace(/^W/, 'w')) + '. Pick your team for your own matchup and the lineup that gives it the best chance.</span> <button type="button" class="btn sm primary" data-act="pick-team">Pick your team</button></div>';
      // opened without a week while one is being played: it shows the next one, so say who this week is against
      var nw = E.nowWeek(), opN = me && !q.w && nw >= 0 && nw < wi ? E.opponent(me, nw) : null;
      if (opN) h += '<p class="small muted">' + esc(DP.weekName(nw).replace(/^p/, 'P')) + ' against ' + esc(U.teamName(opN)) + ' is under way: <a href="#/live">Live</a> has the score. This is the next one to lock.</p>';
      h += DP.earlyNote('matchup') + '<div class="stats">' + side1(a, mc.win, expA) + side1(b, mc.loss, expB) + '</div>' +
        '<p class="small muted u-mts"><b>' + U.odds(mc.tie) + '</b> tie' + (wk.po ? ' (goes to the higher seed in the playoffs, the site\'s assumption)' : '') + '. ' + (useSet ? 'Both lineups as set in Fantrax' : 'Both teams\' best lineups') + ', ' + U.fmt(DP.WEEK_SIMS) + ' simulated weeks. ' + U.date(new Date(wk.start + 'T12:00:00Z')) + ' – ' + U.date(new Date(wk.end + 'T12:00:00Z')) + ', ' + wk.days + ' days.' + (wk.po && !E.opponent(a, wi) && a === me ? ' ' + DP.noOppText(a, wi) : wk.po && E.opponent(a, wi) !== b ? ' Playoff pairings depend on the final seeds: see <a href="#/playoffs">Playoff odds</a>.' : '') + '</p><div id="m-alt"></div><div class="controls u-mts">' + (yours ? '<a class="btn sm" href="' + U.hash('matchup', null, { view: 'try', w: w, from: useSet ? 'set' : 'best', vs: useSet ? 'set' : 'best' }) + '">' + ui.icon('swap') + 'Try a lineup</a>' : me && a !== me && b !== me && E.opponent(me, wi) ? '<a class="btn sm" href="' + U.hash('matchup', null, { w: w }) + '">' + ui.icon('matchup') + 'My own matchup</a>' : '') + DP.chat.btn('matchup', '') + '<button type="button" class="btn sm" id="m-img">' + ui.icon('image') + 'Share as image</button></div>';
      var lw0 = E.lockWeek(), wlab0 = U.wk(wk);
      if (lw0 === null || wi < lw0) h += '<div class="callout small">' + esc(wlab0) + (wi === E.nowWeek() && !E.seasonOver() ? ' is under way' : ' has been played') + ': this simulates it from the start with ' +
        (useSet ? 'the lineups as set in Fantrax' : 'each team\'s best lineup') + ', not the lineups that locked or the games so far. <a href="' + U.hash('live', null, { w: w }) + '">Live</a> has the score' + (wi === E.nowWeek() && !E.seasonOver() ? ' and the odds from here' : '') + '.</div>';
      if (Object.keys(excl).length) h += '<div class="callout warn">What-if: ' + Object.keys(excl).map(function (id) { return ui.plink(E.byId[id]); }).join(', ') + ' removed from lineups. <a href="' + U.hash('matchup', null, { w: w, a: a, b: b }) + '">Reset</a></div>';
      // a real matchup still to lock, with nothing changed by hand: also the lineup to beat them, the odds with other lineups
      // and their season
      var us = b === me ? b : a, them = us === a ? b : a, scout = !useSet && autoInj && !Object.keys(excl).length && lw0 !== null && wi >= lw0 && E.opponent(us, wi) === them;
      if (scout) h = h.replace('<div id="m-alt"></div>', '<div id="m-alt" class="wait"></div>');
      h += '<div class="grid g2 pgrid"><div class="card' + (scout ? '' : ' span2') + '"><h2>Category by category</h2><div class="hint">Who wins each category, from the projected difference and how much it swings week to week. Fewer than ' + E.RULES.goalieMinGP + ' goalie games loses ' + esc(E.gMinLabel()) + '.</div>' + DP.catTags(pr, a, b);
      // each team's name stands on its side of the bars, and the side ahead has the bold number: the two colors alone don't say whose is whose to everybody
      h += '<div class="legend probkey"><span><span class="k" style="background:var(--s1)"></span>' + esc(U.teamName(a)) + '</span><span><span class="k" style="background:var(--line)"></span>tie</span><span>' + esc(U.teamName(b)) + '<span class="k" style="background:var(--s2)"></span></span>' + '</div>' + (pr.some(function (x) { return (x.bl || 0) >= 0.005; }) ? '<div class="legend"><span><span class="k" style="background:var(--muted)"></span>both lose (both under the goalie minimum)</span></div>' : '');
      pr.forEach(function (x, c) {
        var cat = E.CATS[c];
        // bl: both under the goalie minimum, so both lose it (its own grey band; B's share is what B wins)
        var bl = x.bl || 0, bw = x.l - bl, up = DP.catPct(x.w) === DP.catPct(bw) ? 0 : x.w - bw;
        var tip = '<div class="tv">' + esc(U.teamName(a)) + ' ' + DP.catPct(x.w) + ' · tie ' + DP.catPct(x.t) + ' · ' + esc(U.teamName(b)) + ' ' + DP.catPct(bw) + (bl >= 0.005 ? ' · both lose (goalie minimum) ' + DP.catPct(bl) : '') + '</div><div class="tl">' + esc(cat.name) + ': ' + catFmt(c, ca.mu[c]) + ' vs ' + catFmt(c, cb.mu[c]) + '</div>';
        // (one sentence for a screen reader: the two shares and the two totals are told apart by where they stand)
        var say = cat.l + ': ' + U.teamName(a) + ' ' + DP.catPct(x.w) + ', ' + U.teamName(b) + ' ' + DP.catPct(bw) + ', tie ' + DP.catPct(x.t) + (bl >= 0.005 ? ', both lose ' + DP.catPct(bl) : '') + '. Projected ' + catFmt(c, ca.mu[c]) + ' to ' + catFmt(c, cb.mu[c]);
        h += '<div class="probrow" role="img" aria-label="' + esc(say) + '" data-tip="' + esc(tip) + '"><b>' + esc(cat.l) + '</b><span class="num small pa' + (up > 0 ? ' up' : '') + '">' + DP.catPct(x.w) + '</span><div class="probbar"><span style="width:' + (x.w * 100).toFixed(1) + '%;background:var(--s1)"></span><span style="width:' + (x.t * 100).toFixed(1) + '%;background:var(--line)"></span><span style="width:' + (bw * 100).toFixed(1) + '%;background:var(--s2)"></span>' + (bl > 0 ? '<span style="width:' + (bl * 100).toFixed(1) + '%;background:var(--muted)" title="Both under the goalie minimum: both lose it"></span>' : '') + '</div><span class="num small pb' + (up < 0 ? ' up' : '') + '">' + DP.catPct(bw) + '</span><span class="num small">' + catFmt(c, ca.mu[c]) + ' – ' + catFmt(c, cb.mu[c]) + '</span></div>';
      });
      h += '<p class="small muted">Goalie minimum risk: ' + esc(U.teamName(a)) + ' ' + U.odds(ca.gFail) + ' · ' + esc(U.teamName(b)) + ' ' + U.odds(cb.gFail) + ' chance of fewer than ' + (E.RULES.goalieMinGP || 2) + ' goalie GP' + (useSet ? ' (lineups as set in Fantrax)' : ' (each side\'s best lineup)') + '.</p>';
      var dist = Object.keys(mc.dist).map(function (k) { return [k, mc.dist[k]]; }).sort(function (x, y) { return y[1] - x[1]; }).slice(0, 6);
      h += '<details class="small muted" id="m-dist"><summary>The likeliest final scores</summary>' + esc(U.teamName(a)) + '–' + esc(U.teamName(b)) + ': ' + dist.map(function (d) { return d[0] + ' (' + U.pct(d[1] / DP.WEEK_SIMS) + ')'; }).join(', ') + '.</details><p class="small u-mb0"><a href="' + esc(U.hash('rivals', null, { view: 'two', a: a, b: b })) + '">All their meetings, side by side →</a></p></div>';
      h += (scout ? '<div class="mu-side"><div class="card" id="m-beat"><p class="small muted">Trying lineups…</p></div><div id="m-them"></div></div>' : '') + '</div>';
      h += '<div class="u-mt card"' + (Object.keys(excl).length ? '' : ' data-fold="Who starts for each team; take a player out to see what changes"') + '><h2>Starting lineups</h2><div class="hint">' + (useSet ? 'As set in Fantrax' + esc(U.fxAsOf()) : 'Each team\'s best ' + U.rule('lineup') + ' for the week') + '. G = NHL games that week. Click ✕ to take a player out (injury what-if).</div><div class="grid g2 mu-lu">' + side(A, a, wi, 'a', !useSet && autoInj) + side(B, b, wi, 'b', !useSet && autoInj) + '</div></div>';
      el.innerHTML = h;
      if (out1 && Date.now() - out1.at < 3000) U.say(out1.n + ' is out. ' + U.teamName(a) + ' ' + U.odds(mc.win) + ' to win, ' + U.teamName(b) + ' ' + U.odds(mc.loss)); out1 = null;
      var how = useSet ? 'lineups as set in Fantrax' : 'both best lineups', gone = Object.keys(excl).map(function (id) { return E.byId[id].n; });
      if (gone.length) how += ', without ' + gone.join(' and ');
      var M = { w: w, a: a, b: b, mc: mc, pr: pr, how: how, hash: U.hash('matchup', null, { w: w, a: a, b: b, x: x0, inj: q.inj, set: q.set }) };
      DP.chat.make.matchup = function () { return DP.chat.matchup(M); };
      DP.chat.make.lineup = function (k) { return DP.chat.lineup(k === 'a' ? a : b, (k === 'a' ? A : B).lu, wi, (useSet ? 'As set in Fantrax' : 'Best lineup, projected') + (gone.length ? ', without ' + gone.join(' and ') : '')); };
      U.qs('#m-img', el).addEventListener('click', function () {
        var T = DP.chat.matchup(M).split('\n').slice(2).filter(function (x) { return /(ahead|grabs): /.test(x); });
        var rows = [{ kind: 'game', a: a, b: b, sa: U.odds(mc.win), sb: U.odds(mc.loss), win: mc.win > mc.loss ? a : b, note: 'level ' + U.odds(mc.tie) }];
        T.forEach(function (x) { var i = x.indexOf(': '); rows.push({ kind: 'head', text: x.slice(0, i) }, { kind: 'text', text: x.slice(i + 2) }); });
        rows.push({ kind: 'text', text: 'Projected, ' + how, muted: true });
        DP.shareCard({ title: DP.chat.week(wi).replace(/ \(.*/, ''), sub: DP.chat.week(wi).replace(/^[^(]*\(|\)$/g, '') + ' · who wins the week', rows: rows, chat: DP.chat.matchup(M), foot: DP.chat.link(M.hash) }, 'dynasty-puck-week-' + w + '-' + a + '-' + b + '.png');
      });
      if (scout) setTimeout(function () {   // a moment later: it tries a few lineups
        var box = U.qs('#m-them', el); if (!box || !document.body.contains(box)) return;
        var X = DP.scoutData(us, wi);
        var se = DP.scoutSeason(X);
        U.qs('#m-beat', el).innerHTML = DP.scoutLineup(X);
        box.innerHTML = se ? '<div class="card" id="m-season" data-fold="Their record, last three weeks and rank in every category">' + se + '</div>' : '';
        var alt = U.qs('#m-alt', el), dt; alt.className = ''; alt.innerHTML = DP.scoutMore(X); dt = U.qs('details', alt);
        if (dt) dt.addEventListener('toggle', function () { var d = U.qs('div', dt); if (dt.open && !d.innerHTML) { d.innerHTML = '<p class="muted">Working them out…</p>'; setTimeout(function () { d.innerHTML = DP.scoutOdds(X); d.setAttribute('data-done', ''); }, 20); } });
      }, 20);
      var go = function (o) { DP.go('matchup', null, Object.assign({ w: w, a: a, b: b, x: x0, inj: q.inj, set: q.set }, o)); };
      U.qs('#m-w', el).addEventListener('change', function (e) { go({ w: e.target.value, b: '', x: '' }); });
      U.qs('#m-a', el).addEventListener('change', function (e) { go({ a: e.target.value, b: '' }); });
      U.qs('#m-b', el).addEventListener('change', function (e) { go({ b: e.target.value }); });
      var ms = U.qs('#m-sched', el); if (ms) ms.addEventListener('click', function () { go({ b: '' }); });
      U.qs('#m-inj', el).addEventListener('change', function (e) { go({ inj: e.target.checked ? '' : '0' }); });
      U.qs('#m-set', el).addEventListener('change', function (e) { go({ set: e.target.checked ? '1' : '' }); });
      el.addEventListener('click', function (e) {
        var x = e.target.closest('[data-out]'); if (!x) return;
        var ids = Object.keys(excl); ids.push(x.dataset.out); out1 = { n: E.byId[x.dataset.out].n, at: Date.now() }; go({ x: ids.join(',') });
      });
    }
  };
  // which categories are safe, close or gone, by the win chance plus half the tie chance (what a category is worth)
  DP.catTags = function (pr, a, b) {
    var me = DP.state.team, na = U.teamName(a), nb = U.teamName(b), G = [[], [], [], [], []];
    var T = a === me ? [['Safe', 'good'], ['Leaning yours', 'good'], ['Up for grabs', 'warn'], ['Leaning theirs', 'bad'], ['Uphill', 'bad']]
      : b === me ? [['Uphill', 'bad'], ['Leaning theirs', 'bad'], ['Up for grabs', 'warn'], ['Leaning yours', 'good'], ['Safe', 'good']]
      : [['Safe for ' + na, 'info'], ['Leaning ' + na, 'info'], ['Up for grabs', 'warn'], ['Leaning ' + nb, 'info'], ['Safe for ' + nb, 'info']];
    pr.forEach(function (x, c) { var p = x.w + x.t / 2; G[p >= 0.8 ? 0 : p >= 0.6 ? 1 : p > 0.4 ? 2 : p > 0.2 ? 3 : 4].push(DP.E.CATS[c].l); });
    return '<p class="small mu-tags">' + G.map(function (g, i) { return g.length ? '<span><span class="badge ' + T[i][1] + '">' + esc(T[i][0]) + '</span> ' + g.map(esc).join(', ') + '</span>' : ''; }).join('') + '</p>';
  };
  // what a team has to do before that lineup can be set, when it starts somebody from an IR or Minors slot: "" when nobody is
  DP.weekLuNeeds = function (t, wi) {
    var E = DP.E, c = wi === E.lockWeek() ? DP.lineupChk(t, wi) : null; if (!c) return '';
    var up = c.opt.lu.F.concat(c.opt.lu.D, c.opt.lu.G).map(function (x) { return x.p; }).filter(function (p) { return p.fs === 'IR' || p.fs === 'M'; }); if (!up.length) return '';
    return 'Needs ' + up.map(function (p) { return ui.plink(p) + (p.fs === 'IR' ? ' activated from his IR slot' : ' called up from the minors'); }).join(' and ') + ' (' + (c.irCap ? U.sal(c.irCap.sal) + ' of cap, ' : '') + (up.length > 1 ? up.length + ' roster spots' : 'a roster spot') + (c.room ? '; ' + (c.room.over > 1 ? c.room.over + ' players have' : 'one player has') + ' to go' : '') + ').';
  };
  function side(agg, t, wi, key, best) {
    var E = DP.E, lu = agg.lu;
    var row = function (x) {
      var g = E.games(x.p, wi);
      return '<div class="slot" role="listitem">' + ui.pos(x.p) + ui.plink(x.p) + ui.injBadge(x.p) + (best && (x.p.fs === 'IR' || x.p.fs === 'M') ? DP.fsTag(x.p) : '') + '<span class="gms">' + g.N + 'G</span>' + DP.oppTag(x.p, g) + '<button class="btn sm ghost xout" data-out="' + esc(x.p.id) + '" title="Take out of the lineup" aria-label="Remove ' + esc(x.p.n) + '">✕</button></div>';
    };
    var ng = E.sum(lu.F.concat(lu.D).map(function (x) { return E.games(x.p, wi).N; })), need = best ? DP.weekLuNeeds(t, wi) : '';
    return '<div><h3>' + U.teamBadge(t) + ' ' + esc(U.teamName(t)) + '</h3><p class="small muted">' + ng + ' skater games · goalies ' + U.fmt(agg.m.GGP, 1) + ' exp GP</p>' + (need ? '<p class="small warn">' + need + '</p>' : '') + '<div class="lineup" role="list" aria-label="' + esc(U.teamName(t)) + ', starters" style="grid-template-columns:1fr">' + lu.F.concat(lu.D, lu.G).map(row).join('') + '</div><p class="u-mts">' + DP.chat.btn('lineup', key, 'Copy this lineup') + '</p></div>';
  }

  // ------------------------------------------------------------ the season simulation with other settings
  // a closed block at the bottom of the Playoff Picture: how many seasons, how many playoff teams, how unsure the
  // projections are. Opened, it shows tonight's run (E.baseSim, the one every page uses) seed by seed; a run from here is a
  // fresh draw that stays in the block (ninth data audit: it used to replace the Playoff Picture's, Standings' and Draft
  // Picks' numbers but not the Team Hub's, Contention Windows' or the Trade Value Chart's, so pages disagreed until a reload)
  DP.simAgainHtml = function (open) {
    return '<details class="u-mt card fold" id="po-again"' + (open ? ' open' : '') + '><summary><h2>Run it again with other settings</h2></summary>' +
      '<div class="hint">Plays the rest of the ' + DP.E.REG_WEEKS + '-week schedule and the playoffs many times, from the real standings. Every week left, each category is drawn from its projected spread, and each team gets one season-long push up or down (how unsure the projections are). A run from here stays in this block: every other number on the site keeps tonight\'s run.</div><div id="s-body"></div></details>';
  };
  DP.simAgain = function (root, q) {
    var E = DP.E, me = DP.state.team, dt = U.qs('#po-again', root), el = U.qs('#s-body', root); if (!dt || !el) return;
    // the choices, and the link's setting when it is one of them (another number of playoff teams stopped the run with an error)
    var NZ = +(E.SEASON_NOISE * 100).toFixed(1);   // (the site's own setting, in %)
    var OPT = { n: [500, 1000, 1500, 2000, 5000], po: [8, 6, 4], noise: [0, 3.5, NZ, 10] }, had = function (k) { return !!q[k] && OPT[k].indexOf(+q[k]) >= 0; };
    var S = { n: had('n') ? +q.n : 1500, po: had('po') ? +q.po : 8, noise: had('noise') ? +q.noise : NZ }, asked = had('n') || had('po') || had('noise'), drawn = false, runId = 0;   // "Run" while a run is going starts over
    var opt = function (list, v) { return list.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === v ? ' selected' : '') + '>' + x[1] + '</option>'; }).join(''); };
    var table = function (res) {
      ui.table(U.qs('#s-table', el), {
        rows: res, sort: 'pct', csv: 'season-sim.csv', rowCls: function (r) { return r.t === me ? 'mine' : ''; },
        cols: [
          { k: 't', l: 'Team', v: function (r) { return U.teamName(r.t); }, f: function (r) { return U.teamChip(r.t, { link: 1, b: 1 }); } },
          { k: 'rec', l: 'Avg W-L-T', title: 'The average record of these seasons. It can be a category off the projected record on the Standings, which is worked out, not drawn', v: function (r) { return r.W; }, f: function (r) { return U.wlt(r); }, cls: 'num' },
          { k: 'pct', l: 'Win%', v: function (r) { return r.pct; }, f: function (r) { return U.rate(r.pct); }, cls: 'num' },
          { k: 'avgSeed', l: 'Avg seed', v: function (r) { return r.avgSeed; }, f: function (r) { return U.fmt(r.avgSeed, 1); }, cls: 'num', asc: true },
          { k: 'po', ph: 1, l: 'Playoffs', v: function (r) { return r.po; }, f: function (r) { return '<div class="pbar">' + ui.meter(r.po, r.po > .75 ? 'good' : r.po < .25 ? 'bad' : '') + '<span class="num" style="width:40px">' + DP.poPct(r.po) + '</span></div>'; } },
          { k: 'r2', l: 'Round 2', v: function (r) { return r.r2; }, f: function (r) { return DP.poPct(r.r2); }, cls: 'num' },
          { k: 'fin', l: 'Final', v: function (r) { return r.fin; }, f: function (r) { return DP.poPct(r.fin, 1); }, cls: 'num' },
          { k: 'champ', ph: 1, l: 'Champion', v: function (r) { return r.champ; }, f: function (r) { return '<b>' + DP.poPct(r.champ, 1) + '</b>'; }, cls: 'num' }
        ]
      });
    };
    var seeds = function (res) {
      var sh = '<div class="tbl-wrap"><table class="t heat"><thead><tr><th>Team</th>' + E.teams.map(function (_, k) { return '<th class="num hc">' + (k + 1) + '</th>'; }).join('') + '</tr></thead><tbody>';
      res.slice().sort(function (a, b) { return b.pct - a.pct; }).forEach(function (r) {
        sh += '<tr class="' + (r.t === me ? 'mine' : '') + '"><td class="nowrap">' + U.teamChip(r.t) + '</td>' + r.seed.map(function (x, k) {
          var t = Math.min(1, x / 0.45);
          return '<td class="hc" style="background:' + C.heat(t) + ';color:' + C.heatInk(t) + '" data-tip="' + esc('<div class="tv">' + DP.poPct(x, 1) + '</div><div class="tl">' + U.teamName(r.t) + ' is seed ' + (k + 1) + '</div>') + '">' + (x >= 0.005 ? Math.round(x * 100) : '') + '</td>';
        }).join('') + '</tr>';
      });
      U.qs('#s-seeds', el).innerHTML = '<h3>Which seed each team gets</h3><p class="small muted">Out of 100 seasons. ' + ((DP.meta.playoffs || {}).divisionWinnersTopSeeds ? 'The two division winners are seeds 1 and 2, then everyone else' : 'Seeded') + ' by category win % (so this is not the same as the place in the standings). Top ' + S.po + ' make the playoffs; the rest miss, best first.</p>' + sh + '</tbody></table></div>';
    };
    var run = function () {
      var my = ++runId, box = U.qs('#s-table', el), st = U.qs('#s-status', el), t0 = Date.now(), n = S.n; st.textContent = 'Running ' + n.toLocaleString('en-US') + ' seasons…'; st.dataset.simrun = '#s-run';
      // a slice at a time (a phone-speed CPU froze for seconds); the time shown is the wall time
      setTimeout(function () {
        E.simSeason({ n: n, playoffTeams: S.po, noise: S.noise / 100, stakes: 0, round: DP.roundOpt(), seed: Date.now() % 100000, alive: function () { return my === runId && document.body.contains(box); }, then: function (res) {
          delete st.dataset.simrun; st.textContent = n.toLocaleString('en-US') + ' seasons in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s: a fresh draw, for this block only.';
          table(res); seeds(res);
        } });
      }, 30);
    };
    var draw = function () {
      if (drawn) return; drawn = true;
      el.innerHTML = '<div class="controls"><label>Seasons <select id="s-n">' + opt(OPT.n.map(function (x) { return [x, x.toLocaleString('en-US')]; }), S.n) + '</select></label>' +
        '<label>Playoff teams <select id="s-po">' + opt([[8, '8 (our league)'], [6, '6 (top 2 get a bye)'], [4, '4']], S.po) + '</select></label>' +
        '<label title="The spread of a season-long push up or down for each team">Unsure projections <select id="s-noise">' + opt([[0, 'not at all'], [3.5, 'a little'], [NZ, 'medium'], [10, 'a lot']], S.noise) + '</select></label>' +
        '<button class="btn primary" id="s-run">Run</button> <span class="small muted" id="s-status"></span></div><div id="s-table"></div><div id="s-seeds" class="u-mt"></div>';
      [['#s-n', 'n'], ['#s-po', 'po'], ['#s-noise', 'noise']].forEach(function (x) { U.qs(x[0], el).addEventListener('change', function (e) { S[x[1]] = +e.target.value; U.setQuery({ n: S.n === 1500 ? '' : S.n, po: S.po === 8 ? '' : S.po, noise: S.noise === NZ ? '' : S.noise }); run(); }); });
      U.qs('#s-run', el).addEventListener('click', run);
      if (asked) return run();
      U.qs('#s-status', el).textContent = 'Tonight\'s run is in the table above; its seeds are below.';
      DP.getSim(function (res) { if (!runId && document.body.contains(el)) seeds(res); });
    };
    dt.addEventListener('toggle', function () { if (dt.open) draw(); });
    if (dt.open) draw();
  };

  // ------------------------------------------------------------ Signing Sim: a tab of the Offseason Planner (pages-planner.js)
  // the plan's cap by season (st: { adds: [{ id, sal, kind: 'fa' | 'own' }], drops: [ids] }). A free agent counts this season, as a
  // one-year deal. During the season your own MNR and ELC players sign for the next one: until then a graduated MNR player
  // stays at $0 and an ELC at its salary (before the first lock an MNR player's ELC is for the season about to start)
  DP.signCap = function (t, st) {
    var E = DP.E, y0 = E.nowWeek() >= 0 ? 1 : 0, drops = st.drops.map(function (id) { return E.byId[id]; });
    var cap = E.teamCap(t, E.rosters[t].filter(function (p) { return st.drops.indexOf(p.id) < 0; }), drops.map(function (p) { return { amt: E.deadCap(p) }; }));
    st.adds.forEach(function (a) {
      var p = E.byId[a.id];
      if (a.kind === 'fa') { cap[0].total += a.sal; cap[0].n++; return; }
      for (var y = y0; y <= (p.ct === 'MNR' ? 1 : y0); y++) if (y || !E.offCap(p)) cap[y].total += a.sal - (typeof p.cy[y] === 'number' ? p.cy[y] : 0);   // IR or Minors slot: off this season's cap either way
    });
    cap.forEach(function (x) { x.space = x.cap - x.total; });
    return cap;
  };
  DP.signingView = function (el, t) {
    var E = DP.E, h = '<p class="small muted">Try signings and drops now, and see what they do to your cap, your roster and your rank in every category. Free agents and your own MNR and ELC players are in separate lists, and every signing takes the salary you type.</p>';
    var st = U.store.get('sign_' + t, { adds: [], drops: [] }), sure = function (L, f) { return Array.isArray(L) ? L.filter(f) : []; };
    st = { adds: sure(st.adds, function (a) { return a && typeof a.id === 'string' && isFinite(a.sal) && typeof a.sal === 'number' && /^(fa|own)$/.test(a.kind); }), drops: sure(st.drops, function (d) { return typeof d === 'string'; }) };   // (half a plan, left by an older version: what is whole of it)
    var ros = E.rosters[t];
    // the ones with NHL games to come, best first; the others (no NHL team, WAR 0.0) stood between them, a few hundred: by name only
    var free = E.P.filter(function (p) { return !p.gm; }).sort(U.by(function (p) { return p.WAR; }, true)), fas = free.filter(function (p) { return p.r && p.projGP > 0; });
    var own = ros.filter(function (p) { return p.ct === 'MNR' || p.ct === 'ELC1'; }).sort(U.by(function (p) { return p.DV; }, true));
    var opt = function (p, extra) { return '<option value="' + esc(p.id) + '">' + esc(p.n + ' (' + p.slot + ', ' + (p.t || 'no NHL team') + ')' + (p.r && p.projGP > 0 ? ' · WAR ' + U.fmt(p.WAR, 1) : '') + (extra ? ' · ' + extra : '')) + '</option>'; };
    var faOpts = function (L) { return L.slice(0, 600).map(function (p) { return opt(p, U.m(p.mkt)); }).join(''); };
    h += '<div class="grid g3">';
    h += '<div class="card"><h2>1 · Sign a free agent</h2><div class="hint">The ' + fas.length + ' unowned players with a projection (incl. waivers), best first. Type a name for any of the ' + free.length + '. Default salary = model market value.</div><input type="search" id="g-fa-q" class="u-full" placeholder="Find by name…" aria-label="Find a free agent by name" autocomplete="off"><select id="g-fa" class="u-full" aria-label="Free agent to sign">' + faOpts(fas) + '</select><div class="u-mts controls"><label>Salary $M <input type="number" id="g-fa-sal" step="0.1" min="0" value=""></label><button class="btn primary" id="g-fa-add">Add</button></div></div>';
    h += '<div class="card"><h2>2 · Sign / re-sign your MNR & ELC players</h2><div class="hint">MNR players who graduated (' + E.RULES.gradSkater + ' career GP skaters / ' + E.RULES.gradGoalie + ' goalies) sign an ELC at ' + U.rule('elc') + ' in the offseason or are dropped; non-graduated MNR stay at $0.</div><select id="g-own" class="u-full" aria-label="Your player to sign">' + own.map(function (p) { var g = E.graduation(p); return opt(p, p.ct === 'MNR' ? (p.cgp || 0) + '/' + p.gradThr + ' GP' + (g.status === 'graduated' ? ' GRADUATED' : g.week !== null ? ' grad ~wk ' + (g.week + 1) : '') : 'ELC'); }).join('') + '</select><div class="u-mts controls"><label>Salary $M <input type="number" id="g-own-sal" step="0.1" min="0" value=""></label><button class="btn primary" id="g-own-add">Set salary</button></div></div>';
    h += '<div class="card"><h2>3 · Drop a player</h2><div class="hint">Dead cap: ' + U.rule('dead') + ' of each remaining contract year for a ' + U.rule('drop') + ' deal; dropping an FA contract is free.</div><select id="g-drop" class="u-full" aria-label="Player to drop">' + ros.slice().sort(U.by(function (p) { return p.surplus; })).map(function (p) { return opt(p, ui.pill ? p.ct + ' ' + U.sal(p.sal26) : ''); }).join('') + '</select><div class="u-mts controls"><button class="btn" id="g-drop-add">Drop</button><button class="btn ghost" id="g-reset">Reset plan</button></div></div>';
    h += '</div><div id="g-out" class="u-mt"></div>';
    el.innerHTML = h;
    var faSel = U.qs('#g-fa', el), ownSel = U.qs('#g-own', el);
    var setDef = function () {
      var p = E.byId[faSel.value]; if (p) U.qs('#g-fa-sal', el).value = Math.max(1, Math.round(p.mkt * 10) / 10).toFixed(1);
      var o = E.byId[ownSel.value]; if (o) { var g = E.graduation(o); U.qs('#g-own-sal', el).value = (o.ct === 'ELC1' ? o.sal26 : (g.status === 'graduated' || g.week !== null ? 1.5 : 0)).toFixed(1); }
    };
    U.qs('#g-fa-q', el).addEventListener('input', function (e) {
      var q = DP.jumpNorm(e.target.value.trim()), L = q ? free.filter(function (p) { return DP.jumpNorm(p.n).indexOf(q) >= 0; }) : fas, was = faSel.value;
      faSel.innerHTML = L.length ? faOpts(L) : '<option value="">Nobody of that name is unowned</option>'; if (L.some(function (p) { return p.id === was; })) faSel.value = was; else setDef();
    });
    faSel.addEventListener('change', setDef); ownSel.addEventListener('change', setDef); setDef();
    var save = function () { U.store.set('sign_' + t, st); out(); };
    U.qs('#g-fa-add', el).addEventListener('click', function () { if (!faSel.value) return; if (!st.adds.some(function (a) { return a.id === faSel.value; })) st.adds.push({ id: faSel.value, sal: +U.qs('#g-fa-sal', el).value || 0, kind: 'fa' }); save(); });
    U.qs('#g-own-add', el).addEventListener('click', function () { st.adds = st.adds.filter(function (a) { return a.id !== ownSel.value; }); st.drops = st.drops.filter(function (d) { return d !== ownSel.value; }); st.adds.push({ id: ownSel.value, sal: +U.qs('#g-own-sal', el).value || 0, kind: 'own' }); save(); });
    U.qs('#g-drop-add', el).addEventListener('click', function () { var id = U.qs('#g-drop', el).value; st.adds = st.adds.filter(function (a) { return a.id !== id; }); if (st.drops.indexOf(id) < 0) st.drops.push(id); save(); });
    U.qs('#g-reset', el).addEventListener('click', function () {
      var was = st, any = st.adds.length + st.drops.length; st = { adds: [], drops: [] }; save();
      if (any) U.undo('Plan cleared', function () { U.store.set('sign_' + t, was); if (el.isConnected) { st = was; out(); } });
    });
    U.qs('#g-out', el).addEventListener('click', function (e) {
      var r = e.target.closest('[data-rm]'); if (!r) return;
      var id = r.dataset.rm, was = { adds: st.adds, drops: st.drops }; st.adds = st.adds.filter(function (a) { return a.id !== id; }); st.drops = st.drops.filter(function (d) { return d !== id; }); save();
      U.undo(((E.byId[id] || {}).n || 'That move') + ' is off the plan', function () { U.store.set('sign_' + t, was); if (el.isConnected) { st = was; out(); } });
    });
    function out() {
      var box = U.qs('#g-out', el);
      // plans are saved in the browser: drop entries the league has moved past (FA signed elsewhere, player traded away)
      var stale = st.adds.filter(function (a) { var p = E.byId[a.id]; return !p || (a.kind === 'fa' ? p.gm : p.gm !== t); }).map(function (a) { return E.byId[a.id]; })
        .concat(st.drops.filter(function (d) { var p = E.byId[d]; return !p || p.gm !== t; }).map(function (d) { return E.byId[d]; })).filter(Boolean);
      st.adds = st.adds.filter(function (a) { var p = E.byId[a.id]; return p && (a.kind === 'fa' ? !p.gm : p.gm === t); });
      st.drops = st.drops.filter(function (d) { var p = E.byId[d]; return p && p.gm === t; });
      if (stale.length) U.store.set('sign_' + t, st);
      var drops = st.drops.map(function (id) { return E.byId[id]; });
      var faAdds = st.adds.filter(function (a) { return a.kind === 'fa'; }).map(function (a) { return E.byId[a.id]; });
      var after = ros.filter(function (p) { return st.drops.indexOf(p.id) < 0; }).concat(faAdds);
      var capB = E.teamCap(t), capA = DP.signCap(t, st);
      var winsB = E.baseWins(t), winsA = E.seasonCatWins(t, after);
      var wb = {}; wb[t] = E.baseline[t];
      var weeksA = {}; E.teams.forEach(function (u) { weeksA[u] = E.baseline[u]; }); weeksA[t] = E.weeks.map(function (_, wi) { return E.teamWeek(after, wi, E.weekOpts(wi)); });
      // the ranks over the weeks still to come, as on the Team Hub and Category Insights (DP.catsOver). Counted from week 1 they said others: SV% 6th here, 11th there
      var catsB = E.teamCats(null, E.openFrom()), catsA = E.teamCats(weeksA, E.openFrom());
      var stA = E.expectedStandings(weeksA), rB = E.expStandings.find(function (r) { return r.t === t; }), rA = stA.find(function (r) { return r.t === t; });
      var h2 = '<div class="grid g2"><div class="card"><h2>Your plan</h2>';
      if (stale.length) h2 += '<p class="small warn">Removed from your saved plan (the league moved on): ' + stale.map(function (p) { return ui.plink(p) + (p.gm ? ' (now on ' + esc(U.teamName(p.gm)) + ')' : ' (no longer on your roster)'); }).join(', ') + '.</p>';
      if (!st.adds.length && !st.drops.length) h2 += '<p class="muted">No moves yet. Add signings or drops above.</p>';
      h2 += '<ul class="list-plain">' + st.adds.map(function (a) { var p = E.byId[a.id]; return '<li>' + ui.pos(p) + '<span>' + (a.kind === 'fa' ? 'Sign ' : 'Re-sign ') + ui.plink(p) + ' <span class="muted small">WAR ' + U.fmt(p.WAR, 1) + (a.kind === 'own' && E.nowWeek() >= 0 ? ' · from ' + DP.sy(1) : '') + '</span></span><span class="u-right num">' + U.sal(a.sal) + '</span><button class="btn sm ghost" data-rm="' + esc(a.id) + '" aria-label="Remove">✕</button></li>'; }).join('') +
        drops.map(function (p) { return '<li>' + ui.pos(p) + '<span>Drop ' + ui.plink(p) + ' <span class="muted small">dead cap ' + U.m(E.deadCap(p)[0]) + ' this season</span></span><span class="u-right num bad">-' + U.sal(p.sal26) + '</span><button class="btn sm ghost" data-rm="' + esc(p.id) + '" aria-label="Remove">✕</button></li>'; }).join('') + '</ul>';
      h2 += '<div class="u-mt stats">' + DP.statTile('Cap ' + DP.sy(0), U.m(capA[0].total), 'was ' + U.m(capB[0].total) + ' · space ' + U.m(capA[0].space)) +
        DP.statTile('Cap ' + DP.sy(1), U.m(capA[1].total), 'was ' + U.m(capB[1].total)) +
        DP.statTile('Roster', String(after.length), 'was ' + ros.length) +
        DP.statTile('Exp. cat wins', U.fmt(winsA.total, 1), ui.delta(winsA.total - winsB.total, 1).replace(/<[^>]+>/g, '') + ' vs now') +
        (DP.early(0) ? '' : DP.statTile('Projected finish', U.ord(rA.rank), 'was ' + U.ord(rB.rank))) + '</div>';
      if (capA[0].space < 0) h2 += '<div class="callout bad">Over the $' + capA[0].cap + 'M cap by ' + U.m(-capA[0].space) + '.</div>';
      h2 += '</div><div class="card"><h2>Category ranks before → after</h2><div class="hint">The best lineups ' + DP.catsOver() + ', rank of ' + E.teams.length + '.</div><div class="tbl-wrap"><table class="t"><thead><tr><th>Cat</th><th class="num">Before</th><th class="num">After</th><th class="num">Δ exp. wins</th></tr></thead><tbody>' +
        E.CATS.map(function (c, i) { var b = catsB.rank[t][i], a2 = catsA.rank[t][i]; return '<tr><td><b>' + esc(c.l) + '</b></td><td class="num">' + U.ord(b) + '</td><td class="num ' + (a2 < b ? 'good' : a2 > b ? 'bad' : '') + '">' + U.ord(a2) + '</td><td class="num">' + ui.delta(winsA.byCat[i] - winsB.byCat[i], 2) + '</td></tr>'; }).join('') + '</tbody></table></div></div></div>';
      box.innerHTML = h2;
    }
    out();
  };
})();
