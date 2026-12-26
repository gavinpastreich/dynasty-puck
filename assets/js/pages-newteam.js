/* Dynasty Puck HQ - "New to this team?": a closed card under the roster in the Team Hub's Roster view (above it, it pushed the first player off a phone's screen), for somebody who takes a team over
   (or thinks about it): what the roster is, the cap, who is up in the summer and what that means, the prospects closest to the NHL,
   the picks, and three things to do first. It only gathers: every number comes from the function its own page reads (DP.teamSummary,
   E.teamCap, DP.callsIn, DP.pendingUFA, E.graduation, DP.picksSummary, DP.strategy, DP.needs), so it can't disagree with one of
   them. Filled when it's opened. A link to it: #/team/<team>?at=tj-new. Test: tools/test/hub_check.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;

  DP.newTeamCard = function (t) {
    return '<details class="card fold span2" id="tj-new"><summary><h2>New to this team? <span class="faint small">' + esc(U.teamName(t)) + ' on one page</span></h2></summary><div id="t-new"></div></details>';
  };
  DP.newTeamFill = function (t, box) {
    var d = box && box.closest('details'); if (!d) return;
    var fill = function () { if (d.open && !box.innerHTML) box.innerHTML = DP.newTeamHtml(t); };
    d.addEventListener('toggle', fill); fill();
  };

  var some = function (a, n, more) { return a.slice(0, n).join(', ') + (a.length > n ? ' and ' + more(a.length - n) : ''); };
  DP.newTeamHtml = function (t) {
    var E = DP.E, s = DP.teamSummary()[t], ros = E.rosters[t], own = t === DP.state.team, over = E.seasonOver(), early = DP.early(0), k = over ? 1 : 0;
    var S = E.CATS.map(function (c, i) { return i; }), cl = function (c) { return esc(E.CATS[c].l) + ' ' + U.ord(s.rank[c]); }, grp = function (g) { return function (c) { return E.CATS[c].grp === g; }; }, tm = { team: own ? '' : t };
    var part = function (h, x) { return '<h3>' + h + '</h3>' + x; }, sum = over ? 'this summer' : 'next summer', h = '';

    // ---- the roster in a line, and how the starters rank
    var good = DP.strongCats(s, E.NC).filter(grp('S')).slice(0, 4), bad = DP.weakCats(s, E.NC).filter(grp('S')).slice(0, 4);
    h += part('The roster', '<p>' + s.n + ' players, ' + s.nMnr + ' of them minor leaguers at $0 (MNR). ' + (early ? early.by[t] + ' of ' + early.one + ' starting places have a player signed; the auction fills the rest. ' : over ? '' : 'Projected to finish <b>' + U.ord(s.exp.rank) + '</b> of ' + E.teams.length + '. ') +
      'Dynasty power #' + s.prank + ', prospects #' + s.prosRank + '.</p>' +
      (early || over ? '' : '<p>Where the best lineup ranks among the ' + E.teams.length + ' teams:<br><b>Skaters</b> ' + (good.length ? 'best in ' + good.map(cl).join(', ') : 'nothing in the top half') + '; ' + (bad.length ? 'weakest in ' + bad.map(cl).join(', ') : 'nothing in the bottom half') +
        '.<br><b>Goalies</b> ' + S.filter(grp('G')).map(cl).join(', ') + '. <a href="' + U.hash('team', t, { view: 'strat', at: 'tj-cats' }) + '">All categories →</a></p>'));

    // ---- the cap, this season and next, and where the money is
    var K = DP.callsIn(t), at = function (p) { return p.cy && typeof p.cy[k] === 'number' ? p.cy[k] : 0; }, big = ros.filter(function (p) { return at(p) > 0; }).sort(function (a, b) { return at(b) - at(a) || b.DV - a.DV; });
    var thru = function (p) { return E.YEARS[p.cy.map(function (x) { return typeof x === 'number'; }).lastIndexOf(true)]; }, next = K.list.length ? DP.auctionMoney(t).space : K.signed;
    h += part('The cap', '<p>' + (over ? '' : '<b>' + DP.sy(0) + ':</b> ' + (s.space < 0 ? '<span class="bad">' + U.m(-s.space) + ' over</span>' : U.m(s.space) + ' of space') + ' (' + U.m(s.pay) + ' of ' + U.m(s.cap[0].cap, s.cap[0].adj ? 1 : 0) + ').<br>') +
      '<b>' + DP.sy(1) + ':</b> ' + DP.fmM(next) + ' of space' + (K.list.length ? ', counting the contract decisions below' + (!K.left ? '' : K.left === K.list.length ? ' as the site would make them' : ', the ones still open as the site would make them') : '') + '.</p>' +
      '<p>Biggest contracts' + (over ? ' in ' + DP.sy(1) : '') + ':</p><ul class="u-ul">' + big.slice(0, 5).map(function (p) { return '<li>' + ui.plink(p) + ' ' + U.m(at(p)) + ' <span class="muted">through ' + esc(thru(p)) + '</span></li>'; }).join('') + '</ul>' +
      '<p><a href="' + U.hash('cap', null, { view: 'cap', team: own ? undefined : t }) + '">Cap by season →</a></p>');

    // ---- the summer: whose rights stay with the team, and who leaves
    var ufa = ros.filter(DP.pendingUFA).sort(function (a, b) { return b.DV - a.DV; }), pct = Math.round((E.RULES.htdPct || 0) * 100);
    h += part('Who is up ' + sum, (K.list.length ? '<p><b>' + K.list.length + (K.list.length === 1 ? ' decision' : ' decisions') + ':</b> ' + DP.callNames(K.list) + '. Each one signs at the price the rules set, or goes to the auction. <a href="' + U.hash('offseason', null, Object.assign({ tab: 'dec' }, tm)) + '">What each would cost →</a></p>' : '<p>No contract decisions.</p>') +
      (ufa.length ? '<p><b>Leaving for the auction:</b> ' + some(ufa.map(function (p) { return ui.plink(p); }), 8, function (n) { return n + ' more'; }) + '. Any team can win them there' + (pct ? '; one who was here from the trade deadline on costs this team ' + pct + '% less than its winning bid' : '') + '.</p>' : '<p>Nobody leaves for the auction.</p>'));

    // ---- prospects, by how much of the way to graduation is behind them (the Prospects & MNR page counts the same games)
    var pros = ros.filter(function (p) { return p.ct === 'MNR'; }).map(function (p) { return { p: p, g: E.graduation(p) }; }).filter(function (x) { return x.g.status !== 'graduated'; })
      .sort(function (a, b) { return b.g.cgp / b.g.thr - a.g.cgp / a.g.thr || b.p.DV - a.p.DV; });
    h += part('Prospects closest to the NHL', (pros.length ? '<p>At $0 until he has played ' + E.RULES.gradSkater + ' career NHL games, a goalie ' + E.RULES.gradGoalie + ':</p><ul class="u-ul">' + pros.slice(0, 4).map(function (x) {
      return '<li>' + ui.plink(x.p) + ' <span class="muted">' + (x.g.cgp ? x.g.cgp + ' of ' + x.g.thr + ' games' + (x.g.date ? ', about ' + U.date(x.g.date) : '') : 'no NHL games yet') + '</span></li>'; }).join('') + '</ul>' : '<p>None in the minors.</p>') +
      '<p><a href="' + U.hash('prospects', null, { team: t }) + '">All of them →</a></p>');
    h += part('Draft picks', DP.picksSummary(t));

    // ---- what to do first: today's most urgent line, what kind of team it is, the summer
    var st = DP.strategy(t), n = own && DP.needs ? DP.needs(t) : null, todo = [], sm = over && own && DP.summerStep ? DP.summerStep(t) : null, said = n && n.items[0] && n.items[0].k === 'summer';   // (the summer's step is already the first of the three)
    if (!own) todo.push('<b>Is it yours?</b> Pick it, and the whole site is about this team. <button type="button" class="btn sm" data-myteam="' + esc(t) + '">Make it my team</button>');
    else if (n && n.items.length) todo.push(n.items[0].html + ' <a href="' + n.items[0].href + '">Do it →</a>');
    else todo.push('<b>Nothing is urgent today.</b> ' + (over ? '' : 'See the lineup for the next lock. ') + '<a href="' + U.hash('team', t, over ? {} : { view: 'week' }) + '">' + (over ? 'Team Hub' : 'This week') + ' →</a>');
    todo.push('<b>' + esc(st.short) + '.</b> What this team should trade for, and whom it can offer. <a href="' + U.hash('team', t, { view: 'strat', at: 'tj-strat' }) + '">Trade strategy →</a>');
    todo.push(sm && !said ? sm.html + ' <a href="' + sm.href + '">Offseason Planner →</a>'
      : K.list.length && !said ? '<b>Go through the ' + (K.list.length === 1 ? 'contract decision' : K.list.length + ' contract decisions') + '</b> of ' + sum + ': they decide the ' + DP.sy(1) + ' cap. <a href="' + U.hash('offseason', null, tm) + '">Offseason Planner →</a>'
      : '<b>Turn on the alerts</b> for your phone. <a href="#/alerts">Alerts →</a>');
    h += part('Three things to do first', '<ol class="u-ul">' + todo.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>');
    return h + '<p class="small muted u-mb0">New to the league too? <a href="#/rules?view=rules">The rules</a>, and <a href="#/tour">what each page is for</a>.</p>';
  };
})();
