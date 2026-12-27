/* Dynasty Puck HQ - Schedule (NHL games, Goalies, Opponents), Injuries, the news on the Dashboard, data files and exports.
 * Rules & Methods and Data & updates: pages-about.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, C = DP.C;
  DP.pages = DP.pages || {};

  // a fantasy week's dates from the schedule: "Mar 22–28", "Mar 29–Apr 4"
  function wkDates(w) {
    var a = U.date(new Date(w.start + 'T12:00:00Z')), b = U.date(new Date(w.end + 'T12:00:00Z'));
    return a + '–' + (a.slice(0, 3) === b.slice(0, 3) ? b.slice(4) : b);
  }
  DP.wkDates = wkDates;
  function dayT(d) { return /^\d{4}-/.test(d) ? U.date(new Date(d + 'T12:00:00Z')) : esc(d); }
  // ------------------------------------------------------------ Schedule: tab = heat (NHL games), goalie or opp, the buttons in the row under the tabs (app.js)
  DP.pages.schedule = {
    title: 'Schedule',
    render: function (el, hsh) {
      var E = DP.E, q = hsh.q, tab = q.tab === 'goalie' || q.tab === 'opp' ? q.tab : 'heat', me = DP.state.team;
      var h = '<div class="page-head"><h1>' + DP.pageHead('schedule') + '</h1><p class="sub">' + (tab === 'goalie' ? 'How many starts to expect from a team\'s goalies each week, and the chance they reach the ' + E.RULES.goalieMinGP + ' goalie games a week needs.' :
        tab === 'opp' ? 'Which NHL teams meet easy opponents in the weeks ahead and which hard ones, for skaters and for goalies.' :
          'How many games each NHL team plays in each of the league\'s weeks. Lineups lock for the week, so a player whose team plays four times has more chances to score than one whose team plays twice.') + '</p></div>';
      el.innerHTML = h + '<div id="sc-body"></div>';
      var body = U.qs('#sc-body', el), W = E.weeks, teams = Object.keys(E.wg).sort();
      var wkLab = function (w, i) { return w.po ? 'P' + w.po : String(w.n); };
      if (tab === 'heat') {
        var nw = E.nowWeek() < 0 ? -1 : DP.weekAhead(), noon = function (d) { return new Date(d + 'T12:00:00Z'); }, two = W.filter(function (w) { return noon(w.end) - noon(w.start) > 10 * 864e5; }).map(function (w) { return '; ' + (w.po ? 'P' + w.po : 'week ' + w.n) + ' is two weeks long, ' + U.date(noon(w.start)) + '–' + U.date(noon(w.end)); }).join('');
        var hh = '<p class="small muted">Games per NHL team per fantasy week (P1–P3 = playoff weeks' + two + '). The stronger the blue, the more games. Point at or tap a cell for dates and back-to-backs.</p><div class="tbl-wrap"><table class="t heat"><thead><tr><th>Team</th>' + W.map(function (w, i) { return '<th class="num hc' + (i === nw ? ' wk-now' : '') + '" title="' + esc((i === nw ? 'This week: ' : '') + w.start + ' to ' + w.end) + '">' + wkLab(w, i) + '</th>'; }).join('') + '<th class="num">Tot</th><th class="num" title="Games in the three playoff weeks">PO</th></tr></thead><tbody>';
        teams.forEach(function (t) {
          var g = E.wg[t];
          hh += '<tr><td><b>' + esc(t) + '</b></td>' + g.map(function (x, i) {
            var avg = E.avgWeekGames[i], tt = [0, 0, 0.2, 0.4, 0.8][x] === undefined ? 1 : [0, 0, 0.2, 0.4, 0.8][x];   // one shade for one number, in every week (by the week's average, a 3 was dark here and light there); the usual 3 stays quiet, a 4 stands out
            return '<td class="hc" style="background:' + C.heat(tt) + ';color:' + C.heatInk(tt) + '" data-tip="' + esc('<div class="tv">' + x + (x === 1 ? ' game' : ' games') + '</div><div class="tl">' + t + ' · ' + U.wk(W[i], 'sh') + ' · league avg ' + avg.toFixed(1) + (E.b2b[t][i] ? ' · ' + E.b2b[t][i] + ' back-to-back' : '') + '</div>') + '">' + x + '</td>';
          }).join('') + '<td class="num">' + E.sum(g) + '</td><td class="num"><b>' + E.sum(g.slice(E.REG_WEEKS)) + '</b></td></tr>';
        });
        // weeks with days off for the whole NHL (fourth HQ usability test: the holiday break wasn't labeled anywhere)
        var idleW = DP.idleText ? W.map(function (w, i) { var t = DP.idleText(i); return t ? '<li><b>' + (w.po ? 'Playoffs ' + w.po : 'Week ' + w.n) + '</b>: ' + esc(t.replace(/^No NHL games /, '')) + '</li>' : ''; }).filter(Boolean) : [];
        body.innerHTML = hh + '</tbody></table></div>' + (idleW.length ? '<p class="small" style="margin:10px 0 2px"><b>Days with no NHL games at all</b> (from the schedule):</p><ul class="small" style="margin-top:0">' + idleW.join('') + '</ul>' : '');
        ui.toNow(U.qs('.tbl-wrap', body));
      } else if (tab === 'goalie') {
        var t = q.team || me;
        var gh = '<div class="controls"><label>Team ' + ui.teamSelect('gp-team', t, 'Choose a team…') + '</label></div>';
        if (!t) { body.innerHTML = gh + ui.teamAsk('its goalies\' games, week by week', true); U.qs('#gp-team', body).addEventListener('change', function (e) { DP.go('schedule', null, { tab: 'goalie', team: e.target.value }); }); return; }
        var gs = E.rosters[t].filter(function (p) { return p.G; }).sort(U.by(function (p) { return p.projGP; }, true));
        var wk0 = E.seasonOver() ? 0 : Math.max(0, E.nowWeek());   // from this week on: what is played is on The league's season
        gh += '<p class="small">Fewer than ' + E.RULES.goalieMinGP + ' goalie games in a week loses ' + esc(E.gMinLabel()) + '. Each cell: his NHL team\'s games, then the starts to expect from him; ' + U.hue('green') + ' = the goalies in the best lineup that week.</p><div class="tbl-wrap"><table class="t"><thead><tr><th>Week</th>' + gs.map(function (p) { return '<th class="num">' + ui.plink(p) + '<br><span class="faint small">' + esc(p.nt || p.t) + ' · ' + U.pct(p.avail) + ' share</span></th>'; }).join('') + '<th class="num">Starts, both</th><th class="num">Chance of ' + E.RULES.goalieMinGP + '+</th></tr></thead><tbody>';
        W.forEach(function (w, wi) {
          if (wi < wk0) return;
          var agg = DP.bestWeek(t, wi), starters = agg.lu.G.map(function (x) { return x.p.id; });
          gh += '<tr><td>' + U.wk(w, 'sh') + '</td>' + gs.map(function (p) {
            var g = E.games(p, wi), on = starters.indexOf(p.id) >= 0;
            return '<td class="num" style="' + (on ? 'background:var(--good-bg)' : '') + '">' + g.N + 'G · ' + g.m.toFixed(1) + (E.b2b[p.nt26] && E.b2b[p.nt26][wi] ? ' <span class="badge warn" title="Back-to-backs that week. In the second game NHL teams average about 8% fewer goals and 4% fewer shots, and their opponents about 8% more goals (2021-22 to 2025-26); not in the projection, which was no better with it">B2B×' + E.b2b[p.nt26][wi] + '</span>' : '') + '</td>';
          }).join('') + '<td class="num">' + agg.m.GGP.toFixed(1) + '</td><td class="num ' + (agg.r.gFail > 0.1 ? 'bad' : '') + '">' + U.odds(1 - agg.r.gFail) + '</td></tr>';
        });
        body.innerHTML = gh + '</tbody></table></div><details class="fine"><summary>What a back-to-back changes, and how the starts are counted</summary><p>In 2024-25 and 2025-26, goalies with 60%+ of their team\'s starts started only 33% of second nights of a back-to-back (75% of other games), and backups under 40% started 44% of them (24% otherwise). A week with a back-to-back (B2B) usually means one fewer start for a No. 1 than his share suggests and one more for his backup. From the NHL\'s goalie game logs, 2,624 regular-season games. The projections use each goalie\'s overall share; adding the back-to-back pattern changed weekly start forecasts by only about 1% in testing, so it is shown here rather than built in.</p>' +
          '<p>The goalie minimum, ' + esc(E.gMinWhy().replace(/\. The commissioner.*$/, '')) + '. Starts to expect = his team\'s games × his share of them (' + (DP.league && DP.league.ros && DP.league.ros.av ? 'from recent weeks with his preseason share mixed in: <a href="#/rules?view=methods&amp;at=m-1">how</a>' : 'projected GP ÷ ' + E.GP_SEASON) + '). Lineups lock for the week, so the goalies you start are fixed for it.</p></details>';
        U.qs('#gp-team', body).addEventListener('change', function (e) { DP.go('schedule', null, { tab: 'goalie', team: e.target.value }); });
      } else DP.oppTab(body, q);
    }
  };

  // ------------------------------------------------------------ Injuries & depth
  DP.pages.injuries = {
    title: 'Injuries & Lines',
    render: function (el) {
      var E = DP.E, R = DP.research || {}, inj = (R.injuries && R.injuries.items) || [], dep = R.depth || null, me = DP.state.team;
      var h = '<div class="page-head"><h1>' + DP.pageHead('injuries') + '</h1><p class="sub">Who is hurt and for how long, and each NHL team\'s power-play units and goalies, from Daily Faceoff every night.</p></div>';
      if (!inj.length && !dep) { el.innerHTML = h + '<div class="callout warn">Injury research is compiled at build time (tools/research/injuries.json) and will appear here once available.</div>'; return; }
      var norm = function (s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, ''); };
      var idx = {}, byLast = {}; E.P.forEach(function (p) { idx[norm(p.n)] = p; var k = norm(String(p.n).split(' ').slice(1).join(' ')) + '|' + (p.nt || p.t || ''); byLast[k] = byLast[k] === undefined ? p : null; });
      // a short first name ("Dan Vladar" for Daniel Vladar): same last name on the same NHL club, when only one player
      // fits (third HQ usability test: he showed as unowned here while the IR table on this page had him)
      inj.forEach(function (x) { x.p = x.id && E.byId[x.id] ? E.byId[x.id] : idx[norm(x.name)] || byLast[norm(String(x.name).split(' ').slice(1).join(' ')) + '|' + x.team] || undefined; });
      if (DP.irLeagueHtml) h += DP.irLeagueHtml();
      h += '<div class="card flush"><h2>Injury report</h2><div class="hint">' + esc((R.injuries && R.injuries.note) || '') + (R.injuries && R.injuries.updated ? ' Read ' + dayT(R.injuries.updated) + '.' : '') + '</div><div id="inj" class="u-pad u-padb"></div></div>';
      if (dep && dep.teams) h += '<details class="u-mt card fold"><summary><h2>Depth notes: power play & goalie tandems <span class="small muted">' + Object.keys(dep.teams).length + ' teams</span></h2></summary><div class="hint">' + esc(dep.note || '') + (dep.updated ? ' Read ' + dayT(dep.updated) + '.' : '') + '</div><div id="dep"></div></details>';
      el.innerHTML = h;
      ui.table(U.qs('#inj', el), {
        rows: inj, sort: 'own', desc: false, page: 15, /* your team first, then the league's, free agents last (a table sorts high to low unless told, so they came first) */ search: function (x) { return x.name + ' ' + x.team + ' ' + (x.injury || ''); }, csv: 'injury-report.csv',
        filters: [{ l: 'Show', opts: [['', 'All'], ['owned', 'Owned in league'], ['mine', 'My team']], fn: function (x, v) { return v === 'owned' ? x.p && x.p.gm : x.p && x.p.gm === me; } }],
        rowCls: function (x) { return x.p && x.p.gm === me && me ? 'mine' : ''; },
        cols: [{ k: 'name', l: 'Player', v: function (x) { return x.name; }, f: function (x) { return x.p ? ui.plink(x.p) : esc(x.name); } }, { k: 'team', l: 'NHL', v: function (x) { return x.team; } },
          { k: 'own', ph: 1, l: 'League', v: function (x) { return x.p && x.p.gm ? (me && x.p.gm === me ? ' ' : '') + x.p.gm : 'zz'; }, f: function (x) { return !x.p ? '<span class="faint">–</span>' : x.p.gm && C.phone() ? '<span title="' + esc(U.teamName(x.p.gm)) + '">' + U.teamBadge(x.p.gm) + '<span class="sr-only">' + esc(U.teamName(x.p.gm)) + '</span></span>' : ui.owner(x.p); }, asc: true },   // (a phone: the badge alone, so the expected return is on the screen too)
          { k: 'status', ph: 1, l: 'Status', v: function (x) { return x.status; }, f: function (x) { var s = String(x.status || ''), w = C.phone() && s.length > 4 ? (x.p && ui.injWord(x.p)) || 'DTD' : s; return '<span class="badge ' + (/out|ir|lt/i.test(s) ? 'bad' : 'warn') + '"' + (w !== s ? ' title="' + esc(s) + '" aria-label="' + esc(s) + '"' : '') + '>' + esc(w) + '</span>' + (C.phone() && x.injury ? '<br><span class="small muted' + (x.injury.length < 13 ? ' nw' : '') + '">' + esc(x.injury.replace('-', ' ')) + '</span>' : ''); } },   // (a phone: the short word; one "Game-time decision" pushed the return off the screen. And what hurts under it: its own column was a swipe away)
          { k: 'injury', off: C.phone() ? 1 : 0, l: 'Injury', v: function (x) { return x.injury; } }, { k: 'ret', ph: 1, l: C.phone() ? 'Return' : 'Expected return', title: 'When he is expected back, where the source says so', v: function (x) { return x.ret || ''; }, f: function (x) { return x.ret ? esc(x.ret) : '<span class="faint">–</span>'; } },
          { k: 'war', l: 'WAR', cls: 'num', title: 'Projected wins above replacement this season: how much the absence costs a fantasy team', v: function (x) { return x.p ? x.p.WAR : null; }, f: function (x) { return x.p && x.p.r ? U.fmt(x.p.WAR, 1) : '–'; } },
          { k: 'src', l: 'Source', cls: 'cw-m', v: null, f: function (x) { return '<span class="small">' + (x.url ? '<a target="_blank" rel="noopener" href="' + esc(x.url) + '" aria-label="' + esc((x.source || 'link') + ' on ' + ((x.p && x.p.n) || x.n || x.name || '')) + '">' + esc(x.source || 'link') + '</a>' : esc(x.source || '')) + (x.date ? ' <span class="nw">· ' + dayT(x.date) + '</span>' + ((E.now() - new Date(x.date + 'T12:00:00Z')) / 864e5 > 60 ? ' <span class="badge warn" title="The latest news on this player is over two months old and Daily Faceoff still lists the player: check before relying on the return date">old news</span>' : '') : '') + '</span>'; } }]
      });
      if (dep && dep.teams) {
        // one compact table (it was 32 cards): the NHL teams your players are on, or every team
        var mine = {}; (E.rosters[me] || []).forEach(function (p) { if (p.nt) mine[p.nt] = 1; });
        var depMode = Object.keys(mine).length && U.store.get('depAll', false) !== true ? 'mine' : 'all';
        var drawDep = function () {
          // a depth chart's own ids first: two players with one name on one club (Vancouver's Elias Petterssons)
          var nmOf = function (d) { return function (n) { var p = (d.ids && d.ids[n] && E.byId[d.ids[n]]) || idx[norm(n)]; return p ? ui.plink(p) + (p.gm ? ' ' + U.teamLabel(p.gm) : '') : esc(n); }; };
          var ts = Object.keys(dep.teams).sort().filter(function (t) { return depMode === 'all' || mine[t]; });
          U.qs('#dep', el).innerHTML = (Object.keys(mine).length ? '<div class="u-mbs seg" role="group" aria-label="Which teams"><button type="button" data-dep="mine" class="' + (depMode === 'mine' ? 'on' : '') + '">Your players\' teams (' + Object.keys(mine).length + ')</button><button type="button" data-dep="all" class="' + (depMode === 'all' ? 'on' : '') + '">All ' + Object.keys(dep.teams).length + ' teams</button></div>' : '') +
            '<div class="tbl-wrap" tabindex="0" role="region" aria-label="Depth notes"><table class="t small stk"><thead><tr><th>Team</th><th>PP1</th><th>PP2</th><th>Goalies</th><th>Note</th></tr></thead><tbody>' + ts.map(function (t) {
              var d = dep.teams[t], nm = nmOf(d);
              return '<tr><td class="nw"><b>' + esc(t) + '</b>' + (d.url ? ' <a target="_blank" rel="noopener" href="' + esc(d.url) + '" class="small" aria-label="source for ' + esc(t) + '">source</a>' : '') + '</td><td class="cw-l" data-l="First power play">' + (d.pp1 ? d.pp1.map(nm).join(', ') : '–') + '</td><td class="cw-l" data-l="Second power play">' + (d.pp2 ? d.pp2.map(nm).join(', ') : '–') + '</td><td class="cw-m" data-l="Goalies">' + (d.goalies ? d.goalies.map(nm).join(' / ') : '–') + '</td><td class="muted cw-m">' + esc(d.note || '') + '</td></tr>';
            }).join('') + '</tbody></table></div>';
          U.qsa('[data-dep]', el).forEach(function (b) { b.addEventListener('click', function () { depMode = b.dataset.dep; U.store.set('depAll', depMode === 'all'); drawDep(); }); });
        };
        drawDep();
      }
    }
  };

  // ------------------------------------------------------------ Data & updates
  var OV_KEY = 'overrides_v1';
  // the uploaded files as they are kept, and only what is whole: something odd in there (edited by hand, left by an older version) counts as not
  // there. A team nobody has, or half a schedule, stopped the site
  function kept() {
    var obj = function (x) { return !!x && typeof x === 'object' && !Array.isArray(x); }, num = function (x) { return typeof x === 'number' && isFinite(x); }, v = U.store.get(OV_KEY, null), out = { players: {}, what: [], when: '' }, gms = {};
    if (!obj(v)) return out;
    (DP.meta.gms || []).forEach(function (g) { gms[g.code] = 1; });
    DP.players.forEach(function (p) {
      var o = obj(v.players) && v.players[p.id], q = {}, arr = function (k) { if (Array.isArray(o[k]) && p[k] && o[k].length === p[k].length && o[k].every(num)) q[k] = o[k]; };
      if (!obj(o)) return;
      if (o.gm === null || gms[o.gm] === 1) q.gm = o.gm;
      if (o.wv === 0 || o.wv === 1) q.wv = o.wv;
      if (typeof o.ct === 'string' && /^[A-Z0-9]{2,5}$/.test(o.ct)) q.ct = o.ct;
      if (num(o.sal) && o.sal >= 0) q.sal = o.sal;
      arr('s25'); arr('p26'); if (Object.keys(q).length) out.players[p.id] = q;
    });
    if (Array.isArray(v.h2h) && v.h2h.length >= 50 && v.h2h.every(function (g) { return Array.isArray(g) && num(g[0]) && gms[g[1]] === 1 && gms[g[2]] === 1; })) out.h2h = v.h2h;
    out.what = (Array.isArray(v.what) ? v.what : []).filter(function (x) { return typeof x === 'string'; }); if (typeof v.when === 'string') out.when = v.when;
    return out;
  }
  DP.applyOverrides = function () {
    var ov = kept(), E = DP.E;
    if (!ov.h2h && !Object.keys(ov.players).length) return false;
    var byId = {}; DP.players.forEach(function (p) { byId[p.id] = p; });
    Object.keys(ov.players).forEach(function (id) {
      var o = ov.players[id], p = byId[id];
      if (!p) return;
      if (o.gm !== undefined) p.gm = o.gm || null;
      if (o.wv !== undefined) p.wv = o.wv;
      if (o.ct) p.ct = o.ct;
      if (o.sal !== undefined) { p.sal = o.sal; if (p.c && p.c.y && typeof p.c.y[0] === 'number' && p.gm) p.c.y[0] = o.sal / 1e6; }
      if (o.s25) p.s25 = o.s25;
      if (o.p26) p.p26 = o.p26;
    });
    if (ov.h2h) DP.meta.h2h = ov.h2h;
    E.init();
    DP.overrideInfo = ov;
    return true;
  };

  // Schedule Tools -> Opponents: the week's opponent multipliers per NHL team (what the weekly projections use) and
  // the league table of what each team gives up. DP.nhl.opp comes from the nightly build (Rules & Methods, section 2).
  DP.oppPct = function (x, lowGood) {
    if (x === null || x === undefined) return '<span class="faint">–</span>';
    var d = (x - 1) * 100, r = Math.round(d), cls = Math.abs(d) < 2 ? 'muted' : ((d > 0) !== !!lowGood ? 'good' : 'bad');
    return '<span class="' + cls + '">' + (r > 0 ? '+' : r < 0 ? '-' : '±') + Math.abs(r) + '%</span>';
  };
  // his share of his team's games when it is low (p.av from the build): "· 44%" after the games count
  // goalies: most play about half their team's games, so only a backup-level share (under 40%) is flagged
  // wi (optional, a week index): a player on the injury list gets "~0.8" instead, the games players listed the same way
  // played that week (the return curves), so a phone shows what the badge's tooltip says
  DP.avTag = function (p, wi) {
    var E = DP.E, iw = p.inj && wi !== undefined && wi !== null && E.injWeek ? E.injWeek(p, wi) : null;
    if (iw) {
      var ti = 'Listed ' + p.inj[0] + (p.inj[2] ? ' (' + p.inj[2] + ')' : '') + ': players listed this way played about ' + U.fmt(iw.curve, 1) + ' of his ' + iw.N + (iw.N === 1 ? ' game' : ' games') + ' in week ' + (wi + 1) + (U.fmt(iw.set, 1) === U.fmt(iw.curve, 1) ? '' : ' (' + U.fmt(iw.set, 1) + ' when their manager locked them in)') + '. Check the news before the lock.';
      return '<span class="avtag injtag ' + (/OUT|IR|Injured/i.test(p.inj[0]) ? 'bad' : 'warn') + '" title="' + U.esc(ti) + '" aria-label="' + U.esc(ti) + '">~' + U.fmt(iw.curve, 1) + '</span>';
    }
    if (typeof p.av !== 'number' || p.av >= (p.G ? 0.4 : 0.6)) return '';
    var t = (p.G ? 'Has been in net for ' : 'Has been playing ') + Math.round(p.av * 100) + '% of his team\'s games lately (recent weeks, injuries aside' + (p.G ? '' : p.inj ? '; listed ' + p.inj[0] : '; ' + (p.dep && p.dep.ln ? 'in' : 'not in') + ' his team\'s latest lineup') + '), so the projection counts that share of the games';
    return '<span class="avtag" title="' + t + '" aria-label="' + t + '">' + Math.round(p.av * 100) + '%</span>';
  };
  // a small ▲/▼ after a player's weekly games count when this week's opponents are softer/tougher than his usual schedule (±3%)
  DP.oppTag = function (p, g) {
    var k = g && g.k; if (!k || !g.N) return '';
    var sc = p.G ? DP.gOpp(k) : (k.SOG + k.Hit + k.Blk + 2 * k.G) / 5, d = sc - 1;
    if (Math.abs(d) < 0.03) return '';
    var f = function (x) { var r = Math.round((x - 1) * 100); return (r > 0 ? '+' : r < 0 ? '-' : '±') + Math.abs(r) + '%'; };
    var tip = (d > 0 ? 'Soft' : 'Tough') + ' opponents this week vs his usual schedule: ' + (p.G
      ? 'they score ' + f(k.GF) + ' and shoot ' + f(k.SF) + (DP.oppHasW() ? '; goalies facing them win ' + f(k.W || 1) : '')
      : 'they allow shots ' + f(k.SOG) + ', goals ' + f(k.G) + ', hits ' + f(k.Hit) + ', blocks ' + f(k.Blk));
    return '<span class="opptag ' + (d > 0 ? 'good' : 'bad') + '" role="img" title="' + tip + '" aria-label="' + tip + '">' + (d > 0 ? '▲' : '▼') + '</span>';
  };
  // a player's opponents over a set of days: games-weighted multipliers vs his team's usual schedule
  // the nightly data has a wins factor (W) from 2026-12-12; older files don't
  DP.oppHasW = function () { var O = DP.nhl && DP.nhl.opp && DP.nhl.opp.t; return !!O && Object.keys(O).some(function (t) { return O[t].W !== undefined; }); };
  // one number for a goalie's opponents: goals against (lower is better) and wins, averaged
  DP.gOpp = function (k) { return DP.oppHasW() ? ((2 - k.GF) + (k.W || 1)) / 2 : 2 - k.GF; };
  DP.oppMix = function (team, days) {
    var E = DP.E, od = E.omDay && E.omDay[team]; if (!od) return null;
    var k = { SOG: 0, Hit: 0, Blk: 0, G: 0, SF: 0, GF: 0, W: 0 }, n = 0;
    days.forEach(function (d) { var m = od[d]; if (!m) return; n++; Object.keys(k).forEach(function (q) { k[q] += m[q] === undefined ? 1 : m[q]; }); });
    if (!n) return null;
    Object.keys(k).forEach(function (q) { k[q] /= n; }); k.n = n; return k;
  };
  DP.oppTab = function (body, q) {
    var E = DP.E, O = DP.nhl && DP.nhl.opp, W = E.weeks, esc = U.esc;
    if (!O || !E.om) { body.innerHTML = '<p class="muted">Opponent factors are not in tonight\'s data.</p>'; return; }
    var base = E.lockWeek(); if (base === null) base = Math.max(0, E.nowWeek());
    var span = q.span === '3' ? 3 : 1, wsel = q.w ? +q.w - 1 : base;
    var wks = []; for (var i = wsel; i < Math.min(E.NW, wsel + span); i++) wks.push(i);
    var lab = function (i) { return U.wk(W[i], 'sh'); };
    var h = '<div class="controls"><label>From <select id="op-w">' + W.map(function (w, i) { return '<option value="' + (i + 1) + '"' + (i === wsel ? ' selected' : '') + '>' + lab(i) + ' · ' + U.date(new Date(w.start + 'T12:00:00Z')) + (i === base ? ' (next lock)' : '') + '</option>'; }).join('') + '</select></label>' +
      ui.choice('op-span', 'For', [['1', '1 week'], ['3', '3 weeks']], span) + '</div>';
    h += '<p class="small muted">How each NHL team\'s opponents ' + (span === 1 ? 'in ' + lab(wsel) : 'over ' + lab(wks[0]) + ' to ' + lab(wks[wks.length - 1])) + ' compare with its usual schedule: <b>skaters</b> get more shots, hits, blocks and scoring against teams that give them up, <b>goalies</b> face fewer shots and goals against teams that don\'t generate them, and win more often against teams that lose a lot. These are the multipliers the weekly projections, lineup optimizer and matchup odds use (<a href="#/rules?view=methods&amp;at=m-2">the weekly model</a>). ' + U.hue('Green') + ' helps the player, ' + U.hue('red') + ' hurts: more is better, but fewer shots faced and goals against.</p><div id="op-t"></div>';
    h += '<div class="u-mt card"><h2>What each team gives up</h2><p class="small muted">Per game, vs the league average: what opponents record against the team (shots, hits, blocks, goals) and what the team itself generates (the goalie side: there a minus is good for a goalie who meets them). This season\'s ' + O.games + ' games blended with last season\'s, so early numbers move slowly. Source: NHL stats API, per-game team reports, updated nightly.</p><div id="op-l"></div></div>';
    body.innerHTML = h;
    U.qs('#op-w', body).addEventListener('change', function (e) { DP.go('schedule', null, { tab: 'opp', w: e.target.value, span: String(span) }); });
    U.qs('#op-span', body).addEventListener('change', function (e) { DP.go('schedule', null, { tab: 'opp', w: String(wsel + 1), span: e.target.value }); });
    var rows = Object.keys(E.om).sort().map(function (t) {
      var days = (DP.nhl.sched[t] || []).filter(function (r) { var wi = E.dayWeek[r[0]]; return wks.indexOf(wi) >= 0; });
      var k = DP.oppMix(t, days.map(function (r) { return r[0]; })) || {};
      return { t: t, n: days.length, opp: days.map(function (r) { return (r[2] ? '' : '@') + r[1]; }).join(' '), k: k,
        sk: k.n ? (k.SOG + k.Hit + k.Blk + 2 * k.G) / 5 : null };
    });
    var pc = function (key, low) { return function (r) { return DP.oppPct(r.k.n ? r.k[key] : null, low); }; };
    ui.table(U.qs('#op-t', body), {
      rows: rows, sort: 'sk', csv: 'opponents-' + (wsel + 1) + (span > 1 ? '-3wk' : '') + '.csv', search: function (r) { return r.t + ' ' + r.opp; },
      cols: [{ k: 't', l: 'NHL team', v: function (r) { return r.t; }, f: function (r) { return '<b>' + esc(r.t) + '</b>'; } },
        { k: 'n', l: 'Games', cls: 'num', v: function (r) { return r.n; } },
        { k: 'opp', l: 'Opponents', cls: 'opp-c', v: function (r) { return r.opp; }, f: function (r) { return '<span class="small">' + esc(r.opp || '–') + '</span>'; } },
        { k: 'sk', l: 'Skaters overall', cls: 'num', title: 'Average of shots, hits, blocks and scoring (scoring counted twice)', v: function (r) { return r.sk === null ? -9 : r.sk; }, f: function (r) { return DP.oppPct(r.sk); } },
        { k: 'SOG', l: 'Shots', cls: 'num', v: function (r) { return r.k.SOG || 0; }, f: pc('SOG') },
        { k: 'G', l: 'Scoring', cls: 'num', title: 'Goals, assists, Pt-D, STP', v: function (r) { return r.k.G || 0; }, f: pc('G') },
        { k: 'Hit', l: 'Hits', cls: 'num', v: function (r) { return r.k.Hit || 0; }, f: pc('Hit') },
        { k: 'Blk', l: 'Blocks', cls: 'num', v: function (r) { return r.k.Blk || 0; }, f: pc('Blk') },
        { k: 'SF', l: 'G: shots faced', cls: 'num', v: function (r) { return r.k.SF || 0; }, f: pc('SF', true) },
        { k: 'GF', l: 'G: goals against', cls: 'num', v: function (r) { return r.k.GF || 0; }, f: pc('GF', true) }]
        .concat(DP.oppHasW() ? [{ k: 'W', l: 'G: wins', cls: 'num', title: 'How often teams beat these opponents, vs his team\'s usual schedule: a goalie\'s wins per start move with it', v: function (r) { return r.k.W || 0; }, f: pc('W') }] : [])
    });
    var lr = Object.keys(O.t).sort().map(function (t) { return { t: t, f: O.t[t] }; });
    var raw = function (key, low) { return function (r) { return DP.oppPct(r.f[key], low); }; };
    ui.table(U.qs('#op-l', body), {
      rows: lr, sort: 'G', csv: 'nhl-team-opponent-factors.csv',
      cols: [{ k: 't', l: 'NHL team', v: function (r) { return r.t; }, f: function (r) { return '<b>' + esc(r.t) + '</b>'; } },
        { k: 'n', l: 'GP', cls: 'num', v: function (r) { return r.f.n || 0; } },
        { k: 'SOG', l: 'Shots allowed', cls: 'num', v: function (r) { return r.f.SOG; }, f: raw('SOG') },
        { k: 'G', l: 'Goals allowed', cls: 'num', v: function (r) { return r.f.G; }, f: raw('G') },
        { k: 'Hit', l: 'Hits by opponents', cls: 'num', v: function (r) { return r.f.Hit; }, f: raw('Hit') },
        { k: 'Blk', l: 'Blocks by opponents', cls: 'num', v: function (r) { return r.f.Blk; }, f: raw('Blk') },
        { k: 'SF', l: 'Shots for', cls: 'num', title: 'Shots the team takes: what a goalie facing it sees', v: function (r) { return r.f.SF; }, f: raw('SF', true) },
        { k: 'GF', l: 'Goals for', cls: 'num', title: 'Goals the team scores', v: function (r) { return r.f.GF; }, f: raw('GF', true) }]
        .concat(DP.oppHasW() ? [{ k: 'W', l: 'Wins against', cls: 'num', title: 'How often teams beat it, vs .500: what a goalie facing it can expect', v: function (r) { return r.f.W; }, f: raw('W') }] : [])
    });
  };

  // What changed on the site, newest first: [date, title, what it does, route to open]. The Dashboard shows the
  // entries a visitor hasn't dismissed yet; the full list lives on Data & Updates. The older ones: pages-about.js
  DP.NEWS = [
    ['2026-12-26', 'Goalies, and who starts tonight', 'Over 21 NHL seasons the best goalies fell back toward the average, and the site carried a big season on for years. Their later seasons now start closer to an average starter: some stars lose value, some young goalies gain, and this season\'s numbers stay the same. A regular who is hurt early keeps a future. And the live odds count the starter Daily Faceoff lists for tonight before he is confirmed.', 'values'],
    ['2026-12-26', 'A player\'s card as a picture', 'Tap a name, then "Save as a picture" at the bottom of the card, and send it to the group chat.', 'players'],
    ['2026-12-26', 'Auction room: show the commissioner around', 'Whoever runs the auction has a tour too: the rules before the start, a pause, one player\'s clock, a wrong bid, a wrong sale, a manager who isn\'t there. Nine short steps on a practice auction, so nothing you press counts. “Show me around” is at the top of the Commissioner page.', 'auction-admin?show=1'],
    ['2026-12-26', 'Auction room: show me around', 'The auction room has a tour of its own: how to bid, the max that bids for you, what you can still spend, putting a player up. It runs on a practice auction, so you try each thing as you read about it, and nothing counts. Search for “how do I bid”, or press “Show me around” on the auction room\'s first page.', 'auction-room?show=1'],
    ['2026-12-26', 'Your team\'s colors, and five small things', 'Make it yours has a scheme made from your own team\'s color. A player named under "What needs me today" opens his card. The Trade Machine offers the last deal you had open. The bars on the Weekly Matchup and the lines of the Aging Curves have their names beside them, so nobody needs the colors to read them. The lineup card on the Weekly Matchup leads on to Fantrax. And The Weekly says who won a week the way the league counts it: more categories than the other team.', 'yours'],
    ['2026-12-25', 'Show me around', 'A tour of the whole site on its real pages, with your own team: what each part of the menu is for, one line a page, in two or three minutes. The same as a video, without sound. Both are in the menu, at the top until you have seen the tour once, then next to the league guide.', 'tour?show=1'],
    ['2026-12-25', 'Make it yours', 'The palette at the top right changes the colors of the whole site on every page: dark or light, 90 color schemes with your NHL club\'s among them, and four that are easier to tell apart for color-blind eyes. Behind it is a page with pictures of everything else you can change: your own colors, the menu, the Dashboard, the player card, the tabs on your phone. Only you see it.', 'yours'],
    ['2026-12-24', 'A trade, the hour it is made', 'As soon as Fantrax has a trade it is in the League Feed, on the players\' pages and under Past trades with what each side is worth, cap space included. Until now it took until the next morning.', 'feed'],
    ['2026-12-24', 'Less on each page', 'One chance to win up front on the Weekly Matchup, no clinch columns before the math can settle anything, prospects with no NHL games behind one line, the methods sorted by subject, and texts for the chat of a line or two. Columns say what they are: "Category wins added", "Auction estimate", "Prospect value". Nothing is gone: it is under Columns, or behind the line that says how many more there are.', 'matchup'],
    ['2026-12-24', 'The league\'s year on one card', 'Start Here opens with everything the season asks of you: the weekly lock, the trade deadline, the playoffs, and in summer the contract calls, the auction and the rookie draft, each with its day and the page for it. The Dashboard shows the next one.', 'tour?at=league-year'],
    ['2026-12-24', 'Three questions the site now answers', 'Make room, on Contracts & Cap: say how much cap space you need and see the cheapest ways to free it, with what each one costs you. Call him up or keep him down, with the prospects: a clear answer for each of your minor leaguers before the next lock. Your picks, on top of the Draft Center: where each one should fall, what it is worth and who is likely still there.', 'cap?view=room'],
    ['2026-12-24', 'Took over a team? Start with one card', 'The Team Hub has a closed card, "New to this team?", with the roster, the cap, who is up in the summer, the prospects closest to the NHL, the picks, and three things to do first.', 'team?at=tj-new'],
    ['2026-12-24', 'What changed in the rules, and when', 'Under the league rules there is now a list of the changes with their dates. The commissioner can also put a notice on top of everybody\'s Dashboard, and the league\'s own dates on the calendar.', 'rules?view=rules&at=rl-changes'],
    ['2026-12-24', 'Auction: hide a player, quiet hours, ask before a bid', 'A player you don\'t want can leave your list. Alerts can wait for the morning. And a switch asks once more before every bid. All of it is under the bell or on a player\'s card, and off until you turn it on.', 'auction-room'],
    ['2026-12-24', 'No more jumps on Tuesdays', 'When a new week began, players whose team hadn\'t played yet lost or gained value without a game, and got it back days later. How often a player plays now changes only when his team plays. Tested on every morning since October 20.', 'movers'],
    ['2026-12-24', 'Playoff and title odds, a little less sure', 'Trades, long injuries and surprises move teams more than the season simulation allowed. On practice leagues from six NHL seasons, teams told 88% made the playoffs only 84% of the time. Now the odds leave more room, mostly for teams near the line. A single matchup\'s odds don\'t change.', 'race'],
    ['2026-12-24', 'The league\'s numbers in your own Google Sheet', 'Copy one formula into a sheet and it fills itself with rosters and contracts, cap space, standings, scores or stats, and stays current with every nightly update. For the whole league or only your team.', 'data?at=sheets'],
    ['2026-12-24', 'Every lineup change has to earn its place', 'The Team Hub, Weekly Matchup, Free Agents and the alerts now name the same players to start, and only changes that are worth making one by one. A call-up that would win you nothing is no longer suggested.', 'matchup'],
    ['2026-12-23', 'Auction: last players at a set time', 'The commissioner can also set a time, like "no new players after 10:00 PM". Everyone sees it in their own time zone, and it happens by itself. With alerts on, your phone says so when it\'s set and again 15 minutes before.', 'auction-room'],
    ['2026-12-23', 'Your tags count for pickups too', 'A free agent you tagged "Not interested" is no longer named as your best pickup, and somebody you tagged "Untouchable" is the last one named to drop. The tables still list everybody. The Trade Machine and the Prospects page also open as you left them.', 'radar?tab=watch'],
    ['2026-12-23', 'Your week, day by day, in one tap', 'The small line on the Dashboard opens the whole chart: your chance to win after each day, and how the categories stood.', 'live?flow=1'],
    ['2026-12-23', 'Help in one category', 'Category Insights lists what your team needs. Each need now has a link to the trades that would help with it, already filtered to that category.', 'cats?view=mine'],
    ['2026-12-23', 'A page left open keeps up', 'Leave the site open on your phone or a second screen and it says when newer numbers are out. One tap loads them.', 'data'],
    ['2026-12-23', 'Auction: ending the evening', 'The commissioner\'s "Last players" button: nobody new goes up, the players on the board run on, and the auction ends when the last one is sold. Everyone is told.', 'auction-room'],
    ['2026-12-23', 'Contract by season on every player', 'His page shows what he costs each season: the years he has signed, then what the site expects his next deal to be (in italics, with a ~). A negative dynasty value now says why: the wins he should bring, less his salary.', 'players'],
    ['2026-12-23', 'Compare the rest of the season', 'Compare players over the full season, only the games still to come, or what they have done so far. The switch is above the numbers.', 'compare'],
    ['2026-12-23', 'Watch a player from his page', 'The ☆ Watch button is on every player\'s page now, and the message after it takes you to your list.', 'radar?tab=watch'],
    ['2026-12-23', 'Lineup locks in your own time', 'Not on Eastern time? Every lock time also says what your clock will show. Settings can switch the whole site to your time zone.', 'settings'],
    ['2026-12-23', 'Type a trade', 'Write a deal in the search box the way you would in the chat: "Makar for Quinn Hughes", "Leonard and a 2027 1st for Makar", "$2M cap for ...". Enter opens it in the Trade Machine with both sides filled in. "Makar vs Hutson" compares two players, "Gators vs Bullies" two teams.', 'trade'],
    ['2026-12-23', 'What became of it', 'Every trade under Trade Values, Past trades, now says where its pieces went next: traded on when, to whom and for what, or dropped. Follow the links to walk through a chain of deals.', 'history'],
    ['2026-12-23', 'Ask the search box', 'Type a question and it answers on the spot: "when do lineups lock", "who do I play next week", "cap space Gators", "who has Makar", "is Hughes hurt", "my playoff odds". Enter opens the page behind the answer. With nothing typed it shows a few examples.', 'home'],
    ['2026-12-23', 'The new version in five lines', 'For everybody who knew the site before: the shorter menu, what comes first on the Dashboard, what a tap on a player does, the buttons above the tables, and the search. With a list of every page that has another name or place. The search box knows the old names too.', 'tour?at=tour-went'],
    ['2026-12-23', 'A star keeps what you see', 'Tap the ☆ next to a page\'s title. On another view, another team or a table with your filters, it asks for a name and keeps exactly that: "Free goalies", "Gators\' cap". It waits at the top of the menu, and Settings can put it in the bar at the bottom of a phone.', 'settings?at=set-favs'],
    ['2026-12-23', 'Your Dashboard and Team Hub, your order', 'At the foot of the Dashboard and of each view of the Team Hub, "Arrange this page" lets you move the cards and hide the ones you never read. On the Team Hub it counts for every team\'s page. One tap brings everything back. What needs you today always stays first. The Team Hub also opens faster now, and under Settings the site can open on a view you starred.', 'home?arrange=1'],
    ['2026-12-23', 'A trade in short', 'The Trade Machine now opens its answer with one card: a line per team saying whether the deal helps and why, with value, category wins this season, projected finish and cap space side by side. And a trade partner only fits when both sides have something the other needs.', 'trade'],
    ['2026-12-23', 'Deals you\'re working on', '"Keep this deal" under a trade\'s answer puts it on a list on the Trade Machine: what it is worth to you now against the day you kept it, and what has happened since, like a player who went to another team. The to-do list on the Dashboard says when one can\'t be made any more. Only you see it.', 'trade'],
    ['2026-12-23', 'Your auction plan on paper', '"Print this plan" on My plan: your players in order with your target and your stop, room to write who got them and for how much, your budget by position, and who else is in the pool, on one page for up to 19 players. For the day the phone dies or the wifi does.', 'auction-plan'],
    ['2026-12-23', 'A player\'s page, shorter on a phone', 'The cards after his games start as a heading and a line that says what is inside, like the team he is worth most to. Tap one open and it is open on every player\'s page from then on. The same goes for every closed card on the site: what you open stays open on your phone.', 'players'],
    ['2026-12-23', 'Ready for the trade deadline', 'The Deadline page opens with your own side of it: what to buy for this season\'s race, or what your veterans could bring. The Trade Machine counts Active and Bench spots and names the cheapest player to drop, and every trade in the league has its own address: tap it in the feed, on a player\'s page or on My Page and see what it is worth today.', 'deadline'],
    ['2026-12-23', 'The site knows what time of year it is', 'In the playoffs the Dashboard, the matchup and the standings go by the round and the bracket. After the season they turn to what comes next: the draft, the contracts and the auction, with your team\'s next step on top.', 'home'],
    ['2026-12-23', 'Standings with this week\'s score', 'Fantrax adds a week to the standings hours after its last game. Until then the Standings show a second column with the week\'s score added, so you know on Sunday night where you are.', 'standings']
  ];
  // (the auction room's stay out while it is only there by a link: DP.auctionQuiet in util.js; the draft room's the same way: DP.draftQuiet)
  DP.news = function () {
    var a = DP.auctionQuiet(), d = DP.draftQuiet(), to = function (x) { return (x[3] || '').split(/[?\/]/)[0]; };
    return a || d ? DP.NEWS.filter(function (x) { return !(a && (DP.AUC_LINK.test(to(x)) || /auction room/i.test(x[1] + x[2]))) && !(d && to(x) === 'draft-room'); }) : DP.NEWS;
  };
  DP.newsHtml = function (since, max, from) { // the newest `since` entries (all when not a number), at most `max` of them, skipping the first `from`
    var day = function (d) { return U.date(new Date(d + 'T12:00:00Z')); };
    var N = DP.news(); return N.slice(0, typeof since === 'number' ? since : N.length).slice(from || 0).slice(0, max || 99).map(function (x) {
      return '<li><span class="faint small">' + esc(day(x[0])) + '</span> <b>' + esc(x[1]) + (/[.?!]$/.test(x[1]) ? '' : '.') + '</b> <span class="newsd">' + esc(x[2]) + '</span>' + (x[3] ? ' <a href="' + DP.linkNow(x[3]) + '" aria-label="Open: ' + esc(x[1]) + '">Open →</a>' : '') + '</li>';
    }).join('');
  };
  DP.newsCard = function () { // Dashboard: what's new since this visitor last dismissed it
    // dp_newsTop = the title of the newest entry this visitor dismissed ('*' = never show); everything above it is new
    var top = U.store.get('newsTop', null);
    if (top === '*') return '';
    if (top === null && U.store.get('newsSeen', '')) top = 'Traded cap space'; // dismissed back when a date was stored
    if (top === null && DP.newHere && DP.newHere()) { U.store.set('newsTop', DP.news()[0][1]); return ''; }   // somebody new: what comes after today is news, what is here isn't
    // (its place among all of them: the one put away may be one this visitor doesn't see here, like the auction room's after a look at the preview)
    var at = top === null ? -1 : DP.NEWS.findIndex(function (x) { return x[1] === top; }), i = at < 0 ? -1 : DP.news().filter(function (x) { return DP.NEWS.indexOf(x) < at; }).length;
    var items = DP.newsHtml(i < 0 ? null : i, 3);
    if (!items) return '';
    return '<div class="callout" id="newscard"><div style="display:flex;gap:8px;align-items:baseline"><b>New on the site</b><span class="u-right nw"><a class="small" href="#/data">all updates</a> <button class="btn sm" data-act="news-seen">Got it</button></span></div><ul class="u-ul u-mts small">' + items + '</ul></div>';
  };
  if (typeof document !== 'undefined') document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-act="news-seen"]'); if (!b) return;
    U.store.set('newsTop', DP.news()[0][1]);
    var c = document.getElementById('newscard'); if (c) c.parentNode.removeChild(c);
  });

  // Tools for the commissioner (on Commissioner Checks): try new Fantrax files or a schedule in this browser, download the
  // whole model, and what a full rebuild takes
  DP.dataTools = {
    html: function () {
      var E = DP.E;
      var h = '<div class="grid g2"><div class="card"><h2>Drop Fantrax CSVs</h2><div class="hint">Fantrax → Players → (Skaters or Goalies) → export CSV. Choose what the file contains, then drop it. Rosters, contracts and salaries update from the Status/Contract/Salary columns.</div>' +
        '<div class="controls"><label>This file is <select id="up-kind"><option value="p26">' + DP.sy(0) + ' projections</option><option value="s25">' + DP.sy(-1) + ' season stats</option><option value="roster">Rosters & salaries only</option></select></label></div>' +
        '<div class="drop" id="drop" tabindex="0" role="button" aria-label="Drop CSV files or click to choose">Drop Fantrax CSV files here or <u>click to choose</u><input type="file" id="up-file" accept=".csv" multiple hidden></div><div id="up-log" class="u-mts small"></div></div>';
      h += '<div class="card"><h2>Paste the H2H schedule</h2><div class="hint">Copy the Fantrax schedule page (League → Schedule) and paste it here, in the same format the commissioner used. Team names are matched to GMs.</div><textarea id="sch-text" aria-label="The schedule, pasted from Fantrax" placeholder="Scoring Period 1&#10;(Tue Sep 29, 2026 - Sun Oct 4, 2026)&#10;nebsnave&#10;vs&#10;Worcester Gators&#10;…"></textarea><div class="u-mts controls"><button class="btn" id="sch-apply">Apply schedule</button><span id="sch-log" class="small"></span></div></div>';
      h += '<div class="card"><h2>Export</h2><p>Download the current model (projections, values, contracts) as CSV for spreadsheets.</p><button class="btn" id="exp-all">' + ui.icon('download') + 'All players (values)</button> <button class="btn" id="exp-json">' + ui.icon('download') + 'Raw data (JSON)</button></div>';
      h += '<div class="card"><h2>Full rebuild</h2><ol class="small"><li>Put new exports in <code>raw/' + DP.sy(0) + '/</code> (same file names), the contract sheet as <code>Contract Sheet ' + DP.sy(0) + '.xlsx</code>, trades in <code>raw/' + DP.sy(0) + '/league/</code>.</li><li>Run <code>UPDATE_DATA.bat</code> (Windows) or <code>python tools/build_data.py</code>. It fetches NHL data (cached in tools/cache), rebuilds <code>data/*.js</code> and writes <code>tools/build_report.txt</code> with the sanity checks.</li><li>Commit and push to <code>main</code>; GitHub Pages redeploys in about a minute.</li></ol><p class="small muted">Build: ' + esc(DP.meta.built) + ' · ' + E.P.length + ' players · engine init ' + E.initMs + ' ms.</p></div></div>';
      return h;
    },
    wire: function (el) {
      var E = DP.E;
      var drop = U.qs('#drop', el), file = U.qs('#up-file', el), logEl = U.qs('#up-log', el);
      drop.addEventListener('click', function () { file.click(); });
      drop.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') file.click(); });
      ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
      ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
      drop.addEventListener('drop', function (e) { handle(e.dataTransfer.files); });
      file.addEventListener('change', function () { handle(file.files); });
      function handle(files) {
        var kind = U.qs('#up-kind', el).value;
        Array.prototype.forEach.call(files, function (f) {
          var rd = new FileReader();
          rd.onload = function () {
            try {
              var rows = U.parseCSV(rd.result), res = ingest(rows, kind);
              logEl.innerHTML += '<div>✓ ' + esc(f.name) + ': ' + res + '</div>';
            } catch (err) { logEl.innerHTML += '<div class="bad">✗ ' + esc(f.name) + ': ' + esc(err.message) + '</div>'; }
          };
          rd.readAsText(f);
        });
      }
      function num(x) { var v = parseFloat(String(x || '').replace(/[,%$]/g, '')); return isNaN(v) ? 0 : v; }
      function ingest(rows, kind) {
        if (!rows.length || !rows[0].ID) throw new Error('not a Fantrax player export (no ID column)');
        var goalie = rows[0].W !== undefined && rows[0]['Pt-D'] === undefined;
        var ov2 = kept();
        var byId = {}; DP.players.forEach(function (p) { byId[p.id] = p; });
        var n = 0, rosterChanges = 0;
        rows.forEach(function (r) {
          var p = byId[r.ID]; if (!p) return;
          var o = ov2.players[r.ID] || {};
          var st = (r.Status || '').trim(), wv = /small|^W </.test(st), gm = st === 'FA' || wv ? null : st;
          if (gm !== p.gm) rosterChanges++;
          o.gm = gm; o.wv = wv ? 1 : 0; o.ct = (r.Contract || p.ct).trim(); o.sal = num(r.Salary);
          if (kind !== 'roster') {
            var arr = goalie ? ['GP', 'W', 'GAA', 'SV%', 'SHO'].map(function (k) { return num(r[k]); }) : ['GP', 'Pt-D', 'G', 'A', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor'].map(function (k) { return num(r[k]); });
            if (kind === 'p26' && !goalie && arr[9] === 0 && arr[10] === 0) { arr[9] = p.p26[9] / Math.max(1, p.p26[0]) * arr[0]; arr[10] = p.p26[10] / Math.max(1, p.p26[0]) * arr[0]; }
            o[kind] = arr;
          }
          ov2.players[r.ID] = o; n++;
        });
        ov2.what = U.uniq(ov2.what.concat([(goalie ? 'goalies ' : 'skaters ') + kind]));
        ov2.when = new Date().toLocaleString();
        U.store.set(OV_KEY, ov2);
        DP.applyOverrides(); DP._ts = null;
        return n + ' players matched, ' + rosterChanges + ' roster changes. Model recomputed.' + (kind === 'p26' && !goalie ? ' Tk/Cor rates carried over from the build (Fantrax projects them as 0).' : '');
      }
      U.qs('#sch-apply', el).addEventListener('click', function () {
        var txt = U.qs('#sch-text', el).value, games = [], cur = null, names = {};
        DP.meta.gms.forEach(function (g) { names[g.name.toLowerCase()] = g.code; names[g.code.toLowerCase()] = g.code; });
        var lines = txt.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean), pend = [];
        lines.forEach(function (l) {
          var m = l.match(/^Scoring Period (\d+)/i);
          if (m) { cur = +m[1]; pend = []; return; }
          if (/^Playoffs/i.test(l)) { cur = null; return; }
          if (!cur) return;
          if (/ vs /i.test(l)) { var ab = l.split(/ vs /i); pend = [ab[0], ab[1]]; }
          else if (names[l.toLowerCase()]) pend.push(l);
          if (pend.length === 2) { var a = names[pend[0].toLowerCase()], b = names[pend[1].toLowerCase()]; if (a && b) games.push([cur, a, b]); pend = []; }
        });
        var log2 = U.qs('#sch-log', el);
        if (games.length < 50) { log2.innerHTML = '<span class="bad">Only ' + games.length + ' matchups recognized. Check the format.</span>'; return; }
        var ov3 = kept();
        ov3.h2h = games; ov3.what = U.uniq(ov3.what.concat(['H2H schedule'])); ov3.when = new Date().toLocaleString();
        U.store.set(OV_KEY, ov3); DP.applyOverrides(); DP._ts = null;
        log2.innerHTML = '<span class="good">✓ ' + games.length + ' matchups applied.</span>';
      });
      U.qs('#exp-all', el).addEventListener('click', function () {
        var cols = [{ l: 'Fantrax ID', v: function (p) { return p.id; } }, { l: 'NHL ID', v: function (p) { return p.nhl || ''; } }, { l: 'Player', v: function (p) { return p.n; } }, { l: 'NHL team', v: function (p) { return p.t; } }, { l: 'Pos', v: function (p) { return p.slot; } }, { l: 'Owner', v: function (p) { return p.gm ? U.teamName(p.gm) : 'FA'; } }, { l: 'Contract', v: function (p) { return p.ct; } }, { l: 'Salary $M', v: function (p) { return p.sal26; } }, { l: 'Age', v: function (p) { return p.age; } }, { l: 'Proj GP', v: function (p) { return p.projGP; } }, { l: 'Proj Tk', v: function (p) { return p.G ? '' : DP.finProj(p, 9); } }, { l: 'Proj Cor', v: function (p) { return p.G ? '' : DP.finProj(p, 10); } }, { l: 'WAR', v: function (p) { return p.WAR; } }, { l: 'Market $M', v: function (p) { return p.mkt; } }, { l: 'Surplus $M', v: function (p) { return p.surplus; } }, { l: 'Dynasty value', v: function (p) { return p.DV; } }, { l: 'Career NHL GP', v: function (p) { return p.cgp || 0; } }];
        U.download('dynasty-puck-model.csv', U.csv(E.P, cols));
      });
      U.qs('#exp-json', el).addEventListener('click', function () { (DP.withCareer || function (f) { f(); })(function () { U.download('dynasty-puck-data.json', JSON.stringify({ meta: DP.meta, players: DP.players, league: DP.league }), 'application/json'); }); });   // whole careers (data/career.js)
    }
  };
})();
