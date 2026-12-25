/* Dynasty Puck HQ - Team Hub (#/team): its four views, the strengths and contract notes, the trade strategy card and the
   roster table. What it shares with the Dashboard (the lineup check, the simulation, team summaries) is in pages-overview.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, C = DP.C;
  DP.pages = DP.pages || {};

  // ------------------------------------------------------------ Team Hub
  // four views, each with its cards in the order it has them (dash.js): one arrangement for all teams. The card's id is
  // "tj-" + its key, for a link to it (needs.js, at=). Only the open view is built, the others when their tab is opened
  var HUB = DP.dash.page('team', { key: 'dash_team', name: 'Team Hub', first: function (me) { return 'Each view has its own order, the same for every team.' + (me ? ' “What needs me today” always stays on top of the first one.' : ''); }, views: [
    ['week', 'This week', [['lineup', 'Fantrax lineup check'], ['slots', 'Roster by slot'], ['ir', 'IR slots and the cap']]],
    ['season', 'Season', [['season', 'Season so far'], ['regret', 'Lineup regrets'], ['carry', 'Category carriers'], ['usage', 'Lineup usage by week']]],
    ['strat', 'Strategy', [['strat', 'Trade strategy'], ['cats', 'Category profile'], ['recs', 'Strengths and contract notes']]],
    ['roster', 'Roster', [['roster', 'Full roster'], ['new', 'New to this team?'], ['pipe', 'Age profile and pipeline'], ['radar', 'Prospects this week'], ['age', 'Veterans and age']]]
  ] });
  DP.pages.team = {
    title: 'Team Hub',
    render: function (el, hsh) {
      var E = DP.E, t = hsh.arg || DP.state.team, edit = !!hsh.q.arrange;
      if (!t || !E.rosters[t]) {
        el.innerHTML = '<div class="page-head"><h1>' + ui.icon('team') + 'Team Hub</h1></div><div class="controls"><label>Team ' + ui.teamSelect('tsel', null, 'Choose a team…') + '</label></div>' + ui.teamAsk('its lineup, needs, contracts and next matchup', true);
        U.qs('#tsel', el).addEventListener('change', function (e) { DP.go('team', e.target.value); });
        return;
      }
      var TS = DP.teamSummary(), s = TS[t], ros = E.rosters[t], h = '', wk0 = DP.lockWeekNo() - 1, wkS = E.weeks[hsh.q.wk - 1] ? hsh.q.wk - 1 : wk0;   // wkS: the week "Roster by slot" opens on
      // once the season is over there is no lineup to set: no "This week", and what to do with the team first (the choice is kept
      // apart, so in autumn the page opens where it used to)
      var off = E.seasonOver(), VW = off ? ['strat', 'roster', 'season'].map(function (k) { return HUB.views.filter(function (v) { return v[0] === k; })[0]; }) : HUB.views;
      var TV = ui.views(VW, hsh.q.view, off ? 'teamViewOff' : 'teamView', 'Team Hub views');   // one at a time (remembered on this device): the page used to be 16 cards long
      var wait = function (say) { return edit ? '' : '<p class="small muted">' + say + '</p>'; };   // (while arranging nothing is on its way)

      // ---- the cards: CARD[key](view) = its HTML ('' when there is nothing in it now), FILL[key]() = what goes in after it is on the page
      var CARD = {
        lineup: function () { return '<div class="card span2" id="tj-lineup"><h2>Fantrax lineup check</h2><div class="hint">The lineup set in Fantrax (Active slots) ' + (U.fxStale() ? esc(U.fxAsOf().trim().slice(1, -1)) + ',' : 'right now') + ' against the optimal weekly-lock lineup, for the next lock.</div>' + DP.lineupCheckHtml(t, false, edit ? null : U.qs('.needs', el)) + '</div>'; },
        season: function () { return '<div class="card span2" id="tj-season"><h2>Season so far <a class="u-right btn sm" href="#/weekly">The Weekly →</a></h2><div class="hint">Place in the standings after each week (rebuilt from the weekly category results) and each matchup. Dot color: won / lost / tied the week. The small line in each week = the chance to win it after each day. Click a week for its recap.</div>' + (DP.seasonStrip ? DP.seasonStrip(t) : '') + '<p class="small u-mt" id="t-grade" hidden></p><div class="small" id="t-troph" hidden></div></div>'; },   // (these two come late: over the chart they pushed it down)
        regret: function () { return '<div class="card span2" id="tj-regret"><h2>Lineup regrets</h2><div class="hint">Each week played, the one swap that would have helped most: a bench player (or a minor-leaguer who played NHL games) in place of a starter at the same position, with the week re-scored like the standings.</div><div id="t-regret">' + wait('Loading the weekly lines…') + '</div></div>'; },
        carry: function () { return '<div class="card span2" id="tj-carry"><h2>Category carriers</h2><div class="hint">Who produced this team\'s totals in each category this season: the players in its locked lineups, from their weekly lines. Goalies: wins, shutouts and saves. Cor shows each player\'s own total (it can be negative).</div><div id="t-carry">' + wait('Loading the weekly lines…') + '</div></div>'; },
        strat: function () { return '<div class="card span2" id="tj-strat"><h2>Trade strategy <span id="t-tier"></span></h2>' + DP.mycats.line(t, { say: 'Your side of the lists below leaves them out.' }) + '<div id="t-strat">' + (edit ? '<p>' + esc(DP.strategy(t).text) + '</p>' : '<p class="muted wait-tall">Sizing up the market…</p>') + '</div></div>'; },
        cats: function () {
          return '<div class="card" id="tj-cats"><h2>Category profile</h2><div class="hint">Projected, not this season\'s results: the average weekly totals of the best lineup ' + DP.catsOver() + ' (today\'s roster and projections) vs the other teams\' (rank of ' + E.teams.length + '). Blue = strength, orange = weakness. This season\'s actual results by category are on <a href="#/cats">Category Insights</a>.</div>' + C.catProfile(s.z, s.rank) + (function () {
            if (!DP.catStreaks) return '';
            var cs = DP.catStreaks().cur.filter(function (x) { return x.t === t && x.n >= 3; }).slice(0, 5);
            return cs.length ? '<p class="u-mts small">' + ui.icon('sliders') + ' Streaks: ' + cs.map(function (x) { return (x.k === 'W' ? '<span class="good">won ' : '<span class="bad">lost ') + esc(E.CATS[x.c].l) + ' ' + x.n + ' straight</span>'; }).join(' · ') + ' <a href="#/records">The league\'s records →</a></p>' : '';
          })() + '</div>';
        },
        recs: function () { return '<div class="card" id="tj-recs"><h2>Strengths and contract notes</h2><div id="recs"></div></div>'; },
        slots: function () { return '<div class="card span2" id="tj-slots" data-fold="' + esc('The best lineup for ' + DP.weekName(wkS) + ', player by player, and who sits') + '"><h2>Roster by slot</h2><div class="hint">The best lineup for the week you pick (' + U.rule('lineup') + ' + ' + E.RULES.lineup.bench + ' bench), MNR players included. G = NHL games that week. Tags show a player\'s current Fantrax slot when it isn\'t Active.</div><div class="controls"><label>Week <select id="t-week">' + E.weeks.map(function (w, i) { return '<option value="' + i + '"' + (i === wkS ? ' selected' : '') + '>' + U.wk(w, 'sh') + ' (' + U.date(new Date(w.start + 'T12:00:00Z')) + ')</option>'; }).join('') + '</select></label></div><div id="t-lineup"></div></div>'; },
        pipe: function () { return '<div class="card" id="tj-pipe"><h2>Age profile & pipeline</h2><div id="t-age"></div>' + DP.picksSummary(t) + '</div>'; },
        ir: function () { return DP.irCard ? DP.irCard(t) : ''; },
        new: function () { return DP.newTeamCard ? DP.newTeamCard(t) : ''; },   // pages-newteam.js
        age: function () { return DP.agingCard ? DP.agingCard(t) : ''; },   // pages-aging.js
        // a turn later: the first one builds the whole radar (a tenth of a second on a phone)
        radar: function () { return !DP.radarTeamCard ? '' : edit ? DP.radarTeamCard(t) : '<div id="t-radar" hidden></div>'; },
        usage: function () { return '<div class="card span2" id="tj-usage"><h2>Lineup usage by week</h2><div class="hint">How often each player makes the best weekly lineup over the ' + E.REG_WEEKS + ' regular-season weeks. Part-time starters are the streaming and trade chips.</div><div id="t-usage"></div></div>'; },
        roster: function () { return '<div class="card span2" id="tj-roster"><h2>Full roster <span class="faint small">' + ros.length + ' players</span> <a class="u-right btn sm" href="' + U.hash('cap', null, { view: 'cap', team: t === DP.state.team ? undefined : t }) + '">Cap by season →</a></h2><div class="hint">Contracts: ' + ['BID', 'RFA1', 'ELC1', 'MNR', 'FA'].map(function (k) { return '<b>' + k + '</b> ' + esc(ui.CT_DESC[k]); }).join(' · ') + '. <b>Thru</b> = last season of the deal.</div><div id="t-roster"></div></div>'; }
      };
      // a box of a card just built, once: a card that is put in later finds its own, not the ones that are full already
      var take = function (id) { var b = U.qs(id, el); if (!b || b._took) return null; b._took = true; return b; };
      var here = function (x) { return x && document.body.contains(x); };
      var weeks = function () {   // what comes from the weekly lines: three cards, read once
        // the boxes this render made: the page frame stays when the route changes, so a look-up by id after the week
        // files load could find the next team's page and fill it with this team's numbers
        var rbox = take('#t-regret'), cbx = take('#t-carry'), tbx = take('#t-troph'), gbx = take('#t-grade');
        if (!(rbox || cbx || tbx) || !DP.teamRegrets || !DP.loadWeeks) return;
        var rns = E.history().weeks.map(function (w) { return w.n; });
        DP.loadWeeks(rns, function (details) {
          if (!here(rbox || cbx || tbx)) return;
          if (cbx && DP.carriers) cbx.innerHTML = DP.carriersHtml(DP.carriers(t, details));
          // the trophy case and the GM report card a turn each: both look at every team's season, and with the regrets
          // in the same turn it froze a phone-speed CPU for 0.15 s
          if (tbx && DP.trophies && DP.loadValues && rns.length) DP.loadValues(function () { setTimeout(function () {
            if (!here(tbx)) return;
            var T = DP.trophies(details, t)[t] || []; if (!T.length) return;
            tbx.hidden = false; tbx.innerHTML = '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:4px 0 8px"><span>' + ui.icon('medal') + ' Trophy case:</span>' + DP.trophyHtml(T) + '<a href="#/records?view=badges">All teams →</a></div>';
          }, 0); });
          // (the report card weighs every team's lineups: a week at a time first, then the card itself)
          if (gbx && DP.gmReport && DP.loadValues && rns.length) DP.loadValues(function () { U.inTurns(rns, function (n) { if (DP.lineupRegrets) DP.lineupRegrets(n); }, function () { setTimeout(function () { DP.withOdds(function () {
            if (!here(gbx)) return;
            var G = DP.gmReport(details), r = G.by[t]; if (!r || r.gpa === null) return;
            gbx.hidden = false;
            gbx.innerHTML = 'GM report card: ' + DP.gradeChip(r.overall) + ' <span class="muted">(' + U.ord(r.rank) + ' of ' + G.rows.length + ')</span> · ' + DP.GRADE_KEYS.map(function (k) { return esc(k[1]) + (k[0] === 'val' && G.from ? ' since ' + U.date(new Date(G.from + 'T12:00:00Z')) : '') + ' ' + (r.g[k[0]] ? DP.gradeChip(r.g[k[0]].l) : '–'); }).join(' · ') + ' <a href="#/grades">All report cards →</a>';
          }); }, 0); }, function () { return here(gbx); }); });
          if (!rbox) return;
          var nChk = details.filter(function (W) { return !W.noBench; }).length;   // weeks with bench lines to check
          var RR = DP.teamRegrets(t, rns).sort(function (a, b) { return b.n - a.n; });
          var flips = RR.filter(function (x) { return x.flip; }).length, cats = E.sum(RR.map(function (x) { return x.gain / 2; }));
          rbox.innerHTML = !nChk ? '<p class="small muted">After the first week.</p>' : !RR.length ? '<p class="small">No week where a bench swap would have helped. A clean sheet.</p>' :
            '<p class="small"><b>' + RR.length + '</b> of ' + nChk + ' weeks had a better option on the bench or in the minors; ' + (flips ? 'one swap would have flipped <b>' + flips + '</b> matchup' + (flips === 1 ? '' : 's') : 'no single swap would have flipped a matchup') + ' (about ' + U.fmt(cats, 1) + ' categories in all).</p>' + lines(RR.filter(function (x) { return x.flip; })) +
            (flips < RR.length ? '<details class="small"><summary>' + (flips ? 'The other ' + (RR.length - flips) + ' week' + (RR.length - flips === 1 ? '' : 's') + ', where a swap was worth categories but not the matchup' : (RR.length > 1 ? 'Those ' + RR.length + ' weeks' : 'That week') + ', and what the swap was worth') + '</summary>' + lines(RR.filter(function (x) { return !x.flip; })) + '</details>' : '');
          function lines(L) { return !L.length ? '' : '<ul class="list-plain">' + L.map(function (x) { return '<li><span class="wkchip ' + (x.flip ? 'L' : 'T') + '"><span class="wk">W' + x.n + '</span>' + (x.flip ? '<b>flip</b>' : '+' + U.fmt(x.gain / 2, 1)) + '</span><span class="small">' + DP.regretText(x, { team: false }) + '</span></li>'; }).join('') + '</ul>'; }
        });
      };
      // the strategy card weighs a lot of players: after the page is up, the notes first and then the market in a turn of its own
      // (together they were most of a second's freeze on a phone-speed CPU), a slice at a time (a third of a second apiece on a phone)
      var market = function () {
        var rb = take('#recs'), sb = take('#t-strat'); if (!rb && !sb) return;
        setTimeout(function () { recs(t, s, rb, function () { setTimeout(function () { strategyCard(t, s, sb); }, 0); }); }, 30);
      };
      var FILL = {
        regret: weeks, carry: weeks, recs: market, strat: market, new: function () { if (DP.newTeamFill) DP.newTeamFill(t, U.qs('#t-new', el)); }, age: function () { if (DP.agingFill) DP.agingFill(t, U.qs('#t-vets', el)); },
        season: function () {
          var sc = U.qs('#tj-season', el); if (DP.fillWeekFlows) DP.fillWeekFlows(sc); weeks();
        },
        slots: function () { lineup(wkS); U.qs('#t-week', el).addEventListener('change', function (e) { lineup(+e.target.value); }); },
        radar: function () {   // (its lists are in the part of the data that comes after the first page)
          (DP.loadPart || function (k, f) { f(); })('more', function () { setTimeout(function () {
            var rb = U.qs('#t-radar', el); if (!rb) return;
            var w = document.createElement('div'), g = rb.parentNode; w.innerHTML = DP.radarTeamCard(t); var c = w.firstElementChild;
            if (c) { c.id = 'tj-radar'; c.dataset.hc = 'radar'; rb.replaceWith(c); } else rb.remove();
            DP.dash.pair(g);
          }, 0); });
        },
        pipe: function () {   // age & pipeline
          var buckets = [['≤21', 0, 21.99], ['22-24', 22, 24.99], ['25-27', 25, 27.99], ['28-30', 28, 30.99], ['31-33', 31, 33.99], ['34+', 34, 99]];
          var ageData = buckets.map(function (b) { return { label: b[0], value: ros.filter(function (p) { return p.age >= b[1] && p.age <= b[2]; }).length }; });
          var pipe = ros.filter(function (p) { return p.ct === 'MNR'; }).sort(U.by(function (p) { return p.DV; }, true));
          U.qs('#t-age', el).innerHTML = C.hbars(ageData, { title: 'Players by age', labelW: 60, fmt: function (v) { return v + (v === 1 ? ' player' : ' players'); }, rowH: 22 }) +
            '<h3 class="u-mt">Top MNR prospects</h3><ul class="list-plain">' + pipe.slice(0, 8).map(function (p) {
              var g = E.graduation(p);
              return '<li>' + ui.pcell(p, { pos: 1, more: (p.cgp || 0) + '/' + p.gradThr + ' GP · ' + (g.week !== null ? 'grad ~wk ' + (g.week + 1) : DP.gradSay(p, g)) }) + '<span class="u-right num">DV <b>' + U.fmt(p.DV, 1) + '</b></span></li>';
            }).join('') + '</ul><p><a href="' + U.hash('prospects', null, { team: t }) + '">Call-ups and graduation (' + pipe.length + ' MNR) →</a> · <a href="' + U.hash('radar', null, { tab: 'rank', scope: t }) + '">Prospect rankings →</a></p>';
        },
        roster: function () { DP.rosterTable(U.qs('#t-roster', el), ros, { csv: 'roster-' + t + '.csv', owner: false, team: true }); },
        usage: function () {
          var starts = {}, benchW = {};
          for (var wi2 = 0; wi2 < E.REG_WEEKS; wi2++) {
            var lu2 = E.baseline[t][wi2].lu, on = {};
            lu2.F.concat(lu2.D, lu2.G).forEach(function (x) { starts[x.p.id] = (starts[x.p.id] || 0) + 1; on[x.p.id] = 1; });
            ros.forEach(function (p) { if (p.r && !on[p.id]) (benchW[p.id] = benchW[p.id] || []).push(wi2 + 1); });
          }
          var usage = ros.filter(function (p) { return p.r && starts[p.id]; }).sort(function (a, b) { return (starts[b.id] || 0) - (starts[a.id] || 0); });
          var part = usage.filter(function (p) { return starts[p.id] < E.REG_WEEKS; }), nm = part.slice(0, 6).map(function (p) { return ui.plink(p) + ' ' + starts[p.id]; });
          U.qs('#t-usage', el).innerHTML = '<p class="small"><b>' + (usage.length - part.length) + '</b> players start every week, <b>' + part.length + '</b> only in some' + (nm.length ? ': ' + nm.join(', ') + (part.length > nm.length ? ' and ' + (part.length - nm.length) + ' more' : '') + ' (weeks started)' : '') + '.</p><details class="small"><summary>Every player, and the weeks he sits</summary><div class="tbl-wrap" style="max-height:360px;overflow:auto"><table class="t"><thead><tr><th>Player</th><th class="num">Starts</th><th>Sits in weeks</th></tr></thead><tbody>' + usage.map(function (p) {
            var n = starts[p.id], bw = benchW[p.id] || [];
            return '<tr><td>' + ui.pcell(p, { pos: 1, av: false }) + '</td><td class="num">' + n + '/' + E.REG_WEEKS + '</td><td class="small muted">' + (n === E.REG_WEEKS ? 'none' : bw.length > 10 ? bw.length + ' weeks' : bw.join(', ')) + '</td></tr>';
          }).join('') + '</tbody></table></div></details>';
        }
      };
      // what the marks after the games mean, only the ones in this lineup (in words: a phone has nothing to point with, and "~2.4"
      // stood there unexplained)
      function marks(all, wi) {
        var tag = function (x) { return DP.avTag(x.p, wi); }, hurt = all.filter(function (x) { return /injtag/.test(tag(x)); })[0], part = all.filter(function (x) { return /%</.test(tag(x)); })[0], opp = all.some(function (x) { return DP.oppTag(x.p, E.games(x.p, wi)); }), L = [];
        if (hurt) L.push('<b>' + esc(tag(hurt).replace(/<[^>]*>/g, '')) + '</b> (' + esc(hurt.p.n) + '): on the injury list, and players listed the same way played about that many of the ' + E.injWeek(hurt.p, wi).N + ' games');
        if (part) L.push('<b>' + esc(tag(part).replace(/<[^>]*>/g, '')) + '</b> (' + esc(part.p.n) + '): the share of his team\'s games he has been playing lately');
        if (opp) L.push('<span class="good">▲</span>/<span class="bad">▼</span>: soft or tough opponents this week compared with his usual schedule (<a href="#/schedule?tab=opp">all teams</a>)');
        return L.length ? '<p class="small muted" id="t-marks">' + L.join('.<br>') + '.<br>More on each: point at the mark, or hold a finger on it.</p>' : '';
      }
      function lineup(wi) {
        var agg = DP.bestWeek(t, wi), lu = agg.lu;   // the next lock: the lineup the check above suggests
        var slot = function (x) { var g = E.games(x.p, wi); return '<div class="slot">' + ui.pos(x.p) + ui.plink(x.p) + ui.injBadge(x.p) + DP.fsTag(x.p) + ' ' + (x.p.ct === 'MNR' ? ui.pill('MNR') : '') + '<span class="gms" title="NHL games this week × availability">' + (g.N || 0) + 'G</span>' + DP.avTag(x.p, wi) + DP.oppTag(x.p, g) + '</div>'; };
        var starters = {}; lu.F.concat(lu.D, lu.G, lu.bench).forEach(function (x) { starters[x.p.id] = 1; });
        var rest = ros.filter(function (p) { return !starters[p.id]; });
        DP.chat.make.lineup = function () { return DP.chat.lineup(t, lu, wi, 'Best lineup, projected'); };
        var sum = DP.starterSum(lu);
        U.qs('#t-lineup', el).innerHTML = '<p class="small">' + (t === DP.state.team ? 'Your ' : 'Its ') + sum.n + ' starters: <b>' + U.fmt(sum.war, 1) + '</b> season WAR, average age ' + U.fmt(sum.age, 1) + '.</p><h3 class="small muted">Forwards (12)</h3><div class="lineup">' + lu.F.map(slot).join('') + '</div>' +
          '<h3 class="u-mt small muted">Defense (6)</h3><div class="lineup">' + lu.D.map(slot).join('') + '</div>' +
          '<h3 class="u-mt small muted">Goalies (2)</h3><div class="lineup">' + lu.G.map(slot).join('') + '</div>' +
          '<p class="small ' + (agg.r.gFail > 0.1 ? 'bad' : 'muted') + '">Goalie minimum: ' + U.odds(1 - agg.r.gFail) + ' chance of reaching ' + (E.RULES.goalieMinGP || 2) + ' goalie GP in ' + DP.weekName(wi) + ' (expected ' + U.fmt(agg.m.GGP, 1) + ').</p>' +
          '<h3 class="u-mt small muted">Bench (3)</h3><div class="lineup">' + lu.bench.map(slot).join('') + '</div>' +
          '<p class="u-mts">' + DP.chat.btn('lineup', '') + '</p>' +
          marks(lu.F.concat(lu.D, lu.G, lu.bench), wi) +
          '<details class="u-mts"><summary>Reserves / minors (' + rest.length + ')</summary><div class="u-mts lineup">' + rest.map(function (p) { return '<div class="slot">' + ui.pos(p) + ui.plink(p) + ' ' + ui.pill(p.ct) + '<span class="gms">' + (p.projGP ? p.projGP + ' GP proj' : 'no NHL proj') + '</span></div>'; }).join('') + '</div></details>';
      }

      // ---- arranging: the open view's cards, cut to their top, and nothing above them but the tabs
      if (edit) {
        var EC = {}; HUB.keys(TV.cur).forEach(function (k) { EC[k] = CARD[k](TV.cur); });
        el.innerHTML = '<div class="page-head"><h1>' + ui.icon('team') + 'Team Hub</h1><p class="sub">Shown with the cards of ' + esc(U.teamName(t)) + '.</p></div>' + TV.html + HUB.edit(EC, DP.state.team, TV.cur);
        ['recs', 'pipe', 'usage'].forEach(function (k) { if (EC[k]) (k === 'recs' ? recs(t, s, U.qs('#recs', el)) : FILL[k]()); });
        var open = TV.cur; TV.wire(el, function (v) { if (v !== open) { U.setQuery({ view: v }); DP.render(); } });
        HUB.wire(el, DP.state.team, function () { return open; });
        return;
      }

      // header: the team's color, its official record and place (Fantrax), then six tiles
      var act = E.actual(), arec = act && !act.odd ? act.rec[t] : null, divs = (DP.league.fantrax || {}).divisions || {}, aRank = DP.standPlace(t);
      h += '<div class="hero" style="' + U.heroTc(t) + '"><div class="hero-id">' + U.teamBadge(t, 'xl') + '<div class="hero-tx"><h1>' + esc(U.teamName(t)) + '</h1>' +
        '<p class="sub">' + (divs[t] ? esc(divs[t]) + ' division · ' : '') + ros.length + ' players (' + s.nMnr + ' MNR) · dynasty power #' + s.prank + ' <span class="faint">(' + DP.powerOf() + ')</span></p></div></div>' +
        '<div class="hero-rec">' + (arec ? '<div class="big num">' + arec.W + '-' + arec.L + '-' + arec.T + '</div><div class="small">' + U.ord(aRank) + ' of ' + E.teams.length + ' · ' + act.done + ' week' + (act.done === 1 ? '' : 's') + ' played</div>' + (DP.withWeekText(t) ? '<div class="small">' + DP.withWeekText(t) + '</div>' : '') : '<div class="small muted">Season not started</div>') + '</div>' +
        '<label class="hero-sel small muted">Team ' + ui.teamSelect('tsel', t) + '</label></div>';
      // your own team only (needs.js): the whole list on the first view, its sum in a line on the others. The four views come before it: they
      // were more than a screen down on a phone, and on a computer they would jump with the list
      var tabs = TV.html.replace('tvrow', 'tvrow stay'), need = DP.needsCard ? DP.needsCard(t) : '';
      if (need) need = '<div data-tv="' + VW[0][0] + '">' + need + '</div><p class="small need1" data-tv="' + VW.slice(1).map(function (v) { return v[0]; }).join(' ') + '">' + DP.needsLine(t) + '</p>';
      if (t === DP.state.team && DP.noticeHtml) h = DP.noticeHtml() + h;   // the commissioner's line, on your own team
      h += tabs + need;
      var HL = off ? null : DP.hubLineup(t), PS = DP.poStatus ? DP.poStatus(t) : null;   // the playoffs are on or over: the result, not odds
      // your own: the numbers alone, the Dashboard has them with their explanations (and "More on these numbers" here). Before the
      // auction the first one says why there are no odds yet, so then they stay whole
      var own = t === DP.state.team && !DP.early(0);
      h += '<div id="hub-now" data-tvph="1"><div class="stats stats6' + (own ? ' slim' : '') + '">' +
        (DP.early(0) ? DP.earlyTile(t) : DP.statTile(PS ? 'Final standing' : 'Projected finish', U.ord(PS ? aRank : s.exp.rank), U.wlt(PS && arec ? arec : s.exp) + ' category record', '', DP.tileTo('finish', t)) +
        (PS && !PS.out && !PS.champ ? DP.statTile('Playoffs', PS.short, { h: U.ord(PS.seed) + ' seed · <span id="t-champ">title odds …</span>' }, '', DP.tileTo('odds', t))
          : PS ? DP.statTile('Playoffs', PS.short, PS.made ? U.ord(PS.seed) + ' seed' + (PS.by ? ' · lost to ' + U.teamName(PS.by) : '') : U.rule('po') + ' made it', '', DP.tileTo('odds', t))
          : DP.statTile('Playoff odds', '…', { h: '<span id="t-champ">title odds …</span>' }, '', DP.tileTo('odds', t), 'id="t-po"'))) +
        DP.capTile(t) +
        // the lineup of the week in progress or to come; once the season is over, what the roster holds
        (off ? DP.statTile('Roster', String(ros.length), 'players, ' + s.nMnr + ' of them MNR', '', U.hash('team', t, { view: 'roster', at: 'tj-roster' }))
          : DP.statTile(U.wk(E.weeks[DP.planWeek() - 1]) + ' lineup', U.fmt(HL.war, 1) + ' <span class="unit">WAR</span>', (DP.planWeek() < DP.lockWeekNo() ? 'under way · ' : '') + 'its starters\' season WAR · average age ' + U.fmt(HL.age, 1), '', U.hash('team', t, { view: 'week', wk: DP.planWeek() - 1 === wk0 ? undefined : DP.planWeek(), at: 'tj-slots' }))) +
        DP.statTile('Dynasty value', U.fmt(s.dv, 0), U.ord(Object.keys(TS).filter(function (k) { return TS[k].dv > s.dv; }).length + 1) + ' in league · players, all seasons', '', DP.tileTo('value', t)) +
        DP.statTile('Prospect pool', s.prosGrade, '#' + s.prosRank + ' of ' + E.teams.length + ' · ' + s.nMnr + ' MNR', '', DP.tileTo('pool', t)) + '</div>';
      h += '<details class="small muted"' + (own ? ' id="hub-more"' : '') + ' style="margin:-4px 0 10px"><summary>' + (own ? 'More on these numbers' : 'What WAR and dynasty value mean') + '</summary>' + (own ? '<p id="t-why" hidden><b>Why the title odds are where they are:</b> <span></span></p>' : '') + '<b>WAR</b> = projected ' + DP.sy(0) + ' category wins above replacement level (the players just outside the league\'s 14 starting lineups, about what the waiver wire offers): a 3.0 WAR player adds about three category wins over the season compared with one of them. <b>Dynasty value</b> = WAR in every season from now to ' + DP.sy(6) + ', less what his contract costs, with later seasons counting less (<a href="#/rules?view=methods&amp;at=m-4">how it is worked out</a>). A team\'s dynasty value adds up its players\'. The lineup\'s WAR counts only the starters of that one week. Power Rankings, This year or later, takes the best ' + U.rule('lineup') + ' of the whole roster over a full season, so its number is higher.</details>' +
        (own ? '' : '<details class="small muted" id="t-why" hidden style="margin:-4px 0 12px"><summary>Why the title odds are where they are</summary><span></span></details>') + '</div>';
      h += '<div id="hub-v"></div>';
      el.innerHTML = h;
      U.qs('#tsel', el).addEventListener('change', function (e) { DP.go('team', e.target.value); });
      var more = U.qs('#hub-more', el); if (more) more.addEventListener('toggle', function () { U.qs('#hub-now .stats', el).classList.toggle('slim', !more.open); });

      var grids = {};
      var add = function (v, k) {   // one card in its place among the ones that are there
        var d = document.createElement('div'); d.innerHTML = CARD[k](v); var c = d.firstElementChild, O = HUB.order(v); if (!c) return null;
        c.dataset.hc = k; grids[v].insertBefore(c, U.qsa('[data-hc]', grids[v]).filter(function (x) { return O.indexOf(x.dataset.hc) > O.indexOf(k); })[0] || null); return c;
      };
      var fill = function (k) { if (FILL[k]) FILL[k](); };
      // a view in steps: each card, all of them onto the page, then what fills each one. steps[v] = what is left of it;
      // build(v) does the rest at once
      var hub = U.qs('#hub-v', el), steps = {}, start = function (v) {
        var w = document.createElement('div'), L = []; w.dataset.tv = v; w.innerHTML = '<div class="grid g2"></div>' + HUB.foot(v, DP.state.team); grids[v] = w.firstElementChild;
        steps[v] = HUB.keys(v).map(function (k) { return function () { if (add(v, k)) L.push(k); }; }).concat(function () {
          DP.dash.pair(grids[v]); w.classList.toggle('tv-off', v !== TV.cur); hub.appendChild(w); steps[v] = L.map(function (k) { return function () { fill(k); }; });
        });
      };
      var build = function (v) { if (!grids[v]) start(v); while (steps[v].length) steps[v].shift()(); delete grids[v].parentNode.dataset.ahead; };
      // Season is the one view with work to wait for (every week's lines, the report card: 0.4 s after the tap on a phone). It is
      // made ready behind the one being read, a step at a time and only while the phone has nothing else to do; not when it
      // asks to save data or is on a very slow line, nor once the page is out of sight or gone
      var ahead = function () {
        var net = navigator.connection || {}, idle = window.requestIdleCallback || function (f) { setTimeout(f, 60); };
        if (net.saveData || /2g/.test(net.effectiveType || '')) return;
        setTimeout(function next() {
          idle(function () {
            if (document.hidden || !here(hub) || (grids.season && !grids.season.parentNode.dataset.ahead)) return;   // (or it has been opened meanwhile)
            if (!grids.season) { start('season'); grids.season.parentNode.dataset.ahead = '1'; files(el); }
            if (steps.season.length) steps.season.shift()(); if (steps.season.length) next();
          });
        }, 1200);
      };
      // the page is left before that view was ever opened: without it the page is finished, and Back finds it as it was
      // (the files asked for since it was begun were for it)
      var files = function (who) { U.qsa('head script[src*="data/"]').forEach(function (x) { if (!x._pg) x._pg = who; }); };
      el._leave = function () { var w = grids.season && grids.season.parentNode; if (w && w.dataset.ahead) { w.remove(); files(w); delete grids.season; delete steps.season; } };
      // on a phone the tiles belong to the first view: they were 700 px between the buttons and what the button had changed
      TV.wire(el, function (v) { U.qs('#hub-now', el).classList.toggle('no-ph', v !== VW[0][0]); build(v); });
      HUB.wire(el, DP.state.team, function () { return TV.cur; }); if (HUB.keys('season').length) ahead();
      // a link names a card (ui.bring): its view is built now, and a card that was put away is there for this visit
      el._bring = function (id) {
        var k = (/^tj-([a-z]+)(-season)?$/.exec(id) || [])[1], V = VW.filter(function (x) { return HUB.has(k, x[0]); }).map(function (x) { return x[0]; }), v = V.indexOf(TV.cur) >= 0 ? TV.cur : V[0]; if (!v) return null;
        build(v); if (k === 'radar') return grids[v].querySelector('[data-hc=radar]');
        var c = U.qs('[data-hc="' + k + '"]', grids[v]); if (c || HUB.on(k, v)) return c;
        if ((c = add(v, k))) { c.insertAdjacentHTML('beforeend', '<p class="small muted u-mts u-mb0">You have put this card away. It is here because you followed a link to it.</p>'); DP.dash.pair(grids[v]); fill(k); }
        return c;
      };
      if (DP.teamValueTrend) { var dvTile = U.qsa('.stat', el).filter(function (x) { return /Dynasty value/.test((U.qs('.l', x) || {}).textContent || ''); })[0]; if (dvTile && U.qs('.d', dvTile)) { var dvBox = document.createElement('span'); U.qs('.d', dvTile).appendChild(dvBox); DP.teamValueTrend(t, dvBox); } }

      if (!DP.early(0)) DP.getSim(function (sim) {
        var r = sim.find(function (x) { return x.t === t; });
        var a = U.qs('#t-po', el), b = U.qs('#t-champ', el);
        if (a) a.textContent = DP.poPct(r.po); if (b) b.textContent = 'title odds ' + DP.poPct(r.champ, 1) + (a ? ' · avg seed ' + U.fmt(r.avgSeed, 1) : '');
        // why the title odds sit where they do: ~30 ms (a playoff-week all-play and one simulated final), after this draw
        var why = U.qs('#t-why', el);
        if (why && DP.titleWhy) setTimeout(function () { if (!document.body.contains(why)) return; var wt = DP.titleWhy(t, sim); if (wt) { U.qs('span', why).innerHTML = wt + ' <a href="#/playoffs">Playoff odds →</a>'; why.hidden = false; } }, 0);
        // mid-week: the same odds with this week's live score (the sim plays the week out from the nightly whole-week projection);
        // after the first draw, since it simulates the rest of the matchup
        // (el._live: a new score came in while the page is open; the line is worked out again and nothing else moves)
        if (b && DP.poLive) setTimeout(el._live = function () {
          if (!document.body.contains(b)) return;
          var Lv = DP.poLive(t, sim), was = U.qs('.t-live', b); if (was) { was.nextSibling.remove(); was.remove(); }
          var wl = Lv && DP.poWithScore(Lv.po, Lv.live, ' with week ' + Lv.wk + '\'s live score'); if (wl) b.insertAdjacentHTML('afterbegin', '<span class="t-live" title="The odds above play week ' + Lv.wk + ' out from the nightly whole-week projection, not the score so far. This weights the odds if you win, tie or lose it by the Live Scoreboard\'s chances (' + U.odds(Lv.pw) + ' to win).">' + wl + '</span><br>');
        }, 0);
        // 30 days ago, from the nightly odds history (Playoff Picture chart)
        if (b && DP.loadValues) DP.loadValues(function (V) {
          var o = V && V.odds && V.odds[t]; if (!o || !document.body.contains(b)) return;
          var x = o.po[V.ref[3]]; if (a && x !== null && x !== undefined) b.insertAdjacentHTML('beforeend', '<br>' + (DP.valueWin ? DP.valueWin(3) : '30 days') + ' ago ' + DP.poPct(x) + (Math.round(r.po * 100) === Math.round(x * 100) ? '' : ' ' + ui.delta(Math.round(r.po * 100) - Math.round(x * 100), 0) + ' pts'));   // (the two numbers shown, taken from each other: "34%, 30 days ago 41% -6 pts")
        });
      });
    }
  };

  // the contract calls of DP.callsIn by name, each with what it is
  DP.callNames = function (L) {
    var UP = { ufa: 'UFA', rfa: 'RFA', elcup: 'ELC up', sign: 'ELC to sign' };
    return L.map(function (r) { var e = DP.contractEvent(r.p), g = r.p.ct === 'MNR' ? DP.E.graduation(r.p) : null; return ui.plink(r.p) + ' <span class="faint">(' + (g && g.status !== 'graduated' ? 'due to graduate, ELC to sign' : UP[e && e.type] || 'RFA') + ')</span>'; }).join(', ');
  };
  function recs(t, s, box, then) {
    if (!box) return then && then();
    var E = DP.E, h = '';
    // only categories in the right half of the league (a strong team's four lowest can all be in the top half: seventh
    // HQ usability test, Blk and SV% "weaknesses" at 5th and 6th), by rank as on the Trade Deadline (DP.weakCats)
    var gone = DP.mycats.on(t), given = function (c) { return gone.indexOf(E.CATS[c].k) >= 0; };   // the ones you give up aren't a weakness
    var weak = DP.weakCats(s, gone.length ? E.NC : 4).filter(function (c) { return !given(c); }).slice(0, 4), strong = DP.strongCats(s, 4);
    var cl = function (c) { return E.CATS[c].l + ' (' + U.ord(s.rank[c]) + ')'; };
    h += '<p class="u-mb0"><b>Projected strengths:</b> ' + (strong.map(cl).join(', ') || 'none in the top half') + '<br><b>Projected weaknesses:</b> ' + (weak.map(cl).join(', ') || 'none in the bottom half') + (gone.length ? '<br><b>Giving up:</b> ' + E.CATS.map(function (_, c) { return c; }).filter(given).map(cl).join(', ') : '') + '<br><span class="faint small">The best lineup from today\'s roster ' + DP.catsOver() + ', rank of ' + E.teams.length + '.</span></p>';
    // the season so far is another list: Category Insights' All-play, where a tester found GAA last (10%) and this card's first
    // weakness, G, at 26%. Both stand here, each with what it measures
    var H = E.history(), low = !H.nReg ? [] : E.CATS.map(function (_, c) { return c; }).filter(function (c) { return !given(c) && H.ap[t][c] < 0.5; }).sort(function (a, b) { return H.ap[t][a] - H.ap[t][b]; }).slice(0, 4);
    if (H.nReg) h += '<p id="t-sofar"><b>Weakest so far:</b> ' + (low.map(function (c) { return esc(E.CATS[c].l) + ' (' + U.pct(H.ap[t][c]) + ')'; }).join(', ') || 'none under half') + '<br><span class="faint small">The share of the other teams this one beat, week by week, in ' + H.nReg + ' week' + (H.nReg === 1 ? '' : 's') + ': All-play on <a href="' + U.hash('cats', null, { view: 'mine', team: t === DP.state.team ? undefined : t }) + '">Category Insights</a>.</span></p>';
    // cap / contract flags
    var flags = [];
    var ros = E.rosters[t];
    var nextYr = s.cap[1];
    if (s.space < 0) flags.push('<span class="bad">Over the cap by ' + U.m(-s.space) + ' in ' + DP.sy(0) + '.</span> <a class="nw" href="' + DP.makeRoom.href(t, -s.space) + '">Cheapest ways to make room →</a>');
    // next season's space and the contract calls, as the Offseason Planner counts them (DP.callsIn): this card gave the space under
    // the deals signed today ($41.0M) and the contract sheet's list (2 players) where the planner had $37.95M and 4 calls. The
    // sheet's list against the planner's is Commissioner Checks' business (DP.sheetCalls)
    var K = DP.callsIn(t);
    flags.push(esc(DP.sy(1)) + ' cap space: <b>' + DP.fmM(K.list.length ? DP.auctionMoney(t).space : K.signed) + '</b>' + (K.list.length ? ' with ' + (K.left === K.list.length ? 'the site\'s pick on each contract call' : K.left ? 'your calls so far and the site\'s picks for the rest' : 'your calls') + ': ' + K.kept + '. With only the contracts signed today it is <b>' + DP.fmM(K.signed) + '</b>' : ' with the contracts signed today') +
      ' (' + U.m(nextYr.total) + ' of a ' + U.m(nextYr.cap, 1) + ' cap).');
    if (K.list.length) flags.push('<b>' + K.list.length + ' contract call' + (K.list.length > 1 ? 's' : '') + '</b> ' + (E.seasonOver() ? 'this' : 'next') + ' summer: ' + DP.callNames(K.list) + '. <a href="' + U.hash('offseason', null, { team: t === DP.state.team ? '' : t }) + '">Plan ' + (K.list.length > 1 ? 'them' : 'it') + ' →</a>');
    var dead = ros.filter(function (p) { return p.gm && p.r && p.ct === 'BID' && p.surplus < -3; });
    if (dead.length) flags.push('Salary well above this season\'s market value: ' + dead.map(function (p) { return ui.plink(p) + ' (by ' + U.m(-p.surplus) + ')'; }).join(', ') + '.');
    h += '<h3>Cap & contract notes</h3><ul class="u-ul">' + flags.map(function (f) { return '<li class="small">' + f + '</li>'; }).join('') + '</ul>';
    box.innerHTML = h;
    if (then) then();
  }

  // Trade strategy: status from the title odds, then the players whose value differs most between this team and the
  // rest of the league (exact roster-fit use value for the shortlist)
  function strategyCard(t, s, box) {
    if (!box) return;
    var E = DP.E, C = E.contention(), st = DP.strategy(t), me = t, tb = box.closest('.card') && box.closest('.card').querySelector('#t-tier');
    if (tb) tb.innerHTML = DP.tierBadge(t, 1);
    // the season a deal can still help: this one, or the next once trades are closed or it is over
    var ky = E.nextOnly() && E.YEARS.length > 1 ? 1 : 0, sy = E.teams.reduce(function (o, u) { o[u] = C[u].at(ky); return o; }, {});
    var h = DP.deadlineNote({ noSoon: 1 }) + '<p>' + (st.lead ? '<b>' + esc(st.lead) + '</b>' + esc(st.text.slice(st.lead.length)) : esc(st.text)) + '</p>';
    // a player, the number, the way to his deals, and two short lines under him (on a phone four in all: they were seven)
    var row = function (p, num, title, mode, a, b) {
      return '<li>' + ui.pcell(p, { pos: 1 }) + '<span class="u-right num" title="' + title + '">' + num + '</span><a class="btn sm" href="' + U.hash('finder', null, { mode: mode, p: p.id }) + '" aria-label="Deals for ' + esc(p.n) + '">Deals</a><span class="smore small muted"><span>' + a + '</span>' + (b ? '<span>' + b + '</span>' : '') + '</span></li>';
    }, pay = function (p) { return U.m(p.sal26) + ' ' + esc(p.ct); }, val = function (p) { return 'value ' + U.fmt(p.DV, 1); }, only = function (t) { return '<span class="no-ph">' + t + '</span>'; };
    var li = function (x, side) {
      var p = x.p, who = side === 'buy' ? p.gm : x.to, at = esc(U.teamName(who)) + only(' ' + DP.tierBadge(who, 1));
      var end = side === 'sell' && !ky && DP.pendingUFA(p), when = typeof x.now === 'number' && !end ? (ky ? '' : U.sgn(x.now, 1) + ' this season, ') + U.sgn(x.gap - x.now, 1) + ' later' + drive(x, side) : '';   // (a contract that ends: all of it is this season's)
      if (side === 'buy') return row(p, ui.delta(x.gap, 1), 'Category wins he is worth more to you than to his team, over the seasons (use value)', 'get', 'on ' + at + ' · ' + pay(p), val(p) + (DP.core(p) ? ' · probably not a thing' + only(': ' + DP.holdSay(p)) : when ? ' · ' + when : ''));
      // (on a phone the badges alone: two more names made a fifth line)
      var next = (x.more || []).length ? '<span class="no-ph">, then ' + x.more.map(function (u) { return esc(U.teamName(u)); }).join(' and ') + '</span>' + (x.over ? '' : '<span class="ph-in nw">, then ' + x.more.map(U.teamLabel).join(' ') + '</span>') : '';
      var back = x.over > 0.0005 ? ', <span class="bad">' + only('with ') + U.m(x.over) + only(' coming') + ' back</span>' : '', his = pay(p) + only(' · ' + val(p)) + (when ? ' · ' + when : '');
      return row(p, ui.delta(x.gap, 1), 'Category wins he is worth more to that team than to you' + (end ? ' this season' : ', over the seasons') + ' (use value)', 'give', 'best for ' + at + back + next, his);
    };
    // the later season that drives most of the gap, with both teams' win-now weights for it (seventh HQ usability test: a
    // prospect's "+16.3 later" came almost all from one team's x2.12 weight for 2027-28, which nothing on the line said)
    var drive = function (x, side) {
      if (!x.by) return '';
      var later = x.gap - x.now, iy = 0;
      for (var y = 1; y < x.by.length; y++) if (!iy || x.by[y] > x.by[iy]) iy = y;
      if (!iy || later <= 0.5 || x.by[iy] < 0.5 * later) return '';
      (wts[side][iy] = wts[side][iy] || {})[side === 'buy' ? x.p.gm : x.to] = 1;
      return only(' (mostly ' + esc(E.YEARS[iy]) + ')');
    };
    // the weights themselves once, in "How this is worked out" (they stood on every line, then under each list)
    var wts = { buy: {}, sell: {} };
    var wline = function (side) {
      var ys = Object.keys(wts[side]); if (!ys.length) return '';
      return '<p>' + ys.map(function (iy) {
        var L = Object.keys(wts[side][iy]).sort(function (a, b) { return C[b].k[iy] - C[a].k[iy]; });
        return 'A category win in ' + esc(E.YEARS[iy]) + ' counts ×' + U.fmt(C[me].k[iy], 2) + ' for ' + (own ? 'you' : esc(U.teamName(me))) + ', ' + L.map(function (u) { return '×' + U.fmt(C[u].k[iy], 2) + ' for ' + esc(U.teamName(u)); }).join(', ');
      }).join('. ') + ': the closer a team is to a title that season, the more.</p>';
    };
    var byY = function (a, m) { return a.byYear.map(function (v, i) { return v + (m.byYear[i] || 0); }); };
    var alive = function () { return document.body.contains(box); }, own = me === DP.state.team, punt = DP.mycats.on(me), yr = own ? 'your' : 'their', yu = own ? 'you' : 'them';   // own: your tags and the categories you give up count on your own page only
    // one who came by trade days ago is no one to ask for or to sell (notes.js): the first n of a list without him, and who that leaves out
    var fresh = function (x) { return !!DP.justGot(x.p); }, first = function (L, n) { var l = L.filter(function (x) { return !fresh(x); }).slice(0, n); l.fresh = L.slice(0, n).filter(fresh).map(function (x) { return x.p; }); return l; };
    var newHtml = function (r) { return r.fresh.length ? '<p>' + DP.leftNew(r.fresh) + '</p>' : ''; };
    var buy = function (done) {
      var shortlist = E.P.filter(function (p) { return p.gm && p.gm !== me && p.yVal && p.yVal[ky] > 0.5 && sy[p.gm].k < sy[me].k && !DP.sentBack(p, me) && !(own && DP.notes.off(p)); })
        .map(function (p) { return { p: p, q: E.valueGap(p, me) }; }).sort(function (a, b) { return b.q - a.q; }), star = function (x) { return DP.core(x.p); }, not = function (x) { return !star(x); };
      // whom their teams are probably not selling: the two worth most to you at the end, with the reason. They were 23 of the 30 names five contenders were told to buy
      shortlist = shortlist.filter(not).slice(0, punt.length ? 40 : 18).concat(shortlist.filter(star).slice(0, punt.length ? 16 : 8));   // (the quick order counts every category)
      U.inTurns(shortlist, function (x) { var a = E.useValue(me, [x.p], [], undefined, punt), m = E.useValue(x.p.gm, [], [x.p]); x.gap = a.total + m.total; x.now = a.now + m.now; x.by = byY(a, m); }, function () {
        var l = shortlist.filter(function (x) { return x.gap >= DP.DEAL_MIN; }).sort(function (a, b) { return b.gap - a.gap; }), S = first(l.filter(star), 2), O = first(l.filter(not), 6 - S.length), r = O.concat(S); r.fresh = O.fresh.concat(S.fresh); done(r);
      }, alive);
    };
    var sell = function (done) {
      // (a team that isn't contending is no buyer, though its window may be a little better than a seller's: "best fit: Worcester Gators
      // Not contending" stood over a line that calls it a seller. Only if nobody else is ahead)
      var ahead = E.teams.filter(function (u) { return u !== me && sy[u].k > sy[me].k; }), inIt = ahead.filter(function (u) { return sy[u].tier !== 'out'; }), buyers = inIt.length ? inIt : ahead;
      // the best fit is a buyer that can take his salary with nothing coming back, counting the cap space left once its IR
      // players are back (ninth HQ usability test: all six pointed at one team that was over the cap with its IR back);
      // when none can, the best buyer, with the salary that has to come back
      // (once trades are closed or the season is over: next season's cap, and what he is signed for then)
      var room = {}; buyers.forEach(function (u) { room[u] = ky ? E.teamCap(u)[1].space : E.capWithIR(u).low; });
      var salOf = function (p) { var v = p.cy && p.cy[ky]; return typeof v === 'number' ? v : ky ? 0 : (p.sal26 || 0); };
      // shortlist: a quick order by the teams' weights. Which of them gains most depends on its lineup too, so that is worked out below for
      // every buyer (the quick order's own pick stood here: a seller's rentals went to a team that gained less than another with the room)
      // Cap room alone is no fit: he has to be worth `min` to that team
      var pick = function (p, val, min) {
        var best = null, fit = null, s = salOf(p), want = [];
        buyers.forEach(function (u) { if (DP.sentBack(p, u)) return; var x = val(u); x.u = u; if (x.total >= min) want.push(x); if (!best || x.total > best.total) best = x; if (room[u] >= s - 0.0005 && x.total >= min && (!fit || x.total > fit.total)) fit = x; });
        // more: the next two that want him (one name alone read as if nobody else did; the owner on Timo Meier, 2026-12-24)
        return best && { to: (fit || best).u, u: fit || best, over: fit ? 0 : s - room[best.u], more: want.filter(function (x) { return x !== (fit || best); }).sort(function (a, b) { return b.total - a.total; }).slice(0, 2).map(function (x) { return x.u; }) };
      };
      var shortlist = E.rosters[me].filter(function (p) { return p.yVal && p.yVal[ky] > 0.5 && !(own && DP.notes.off(p)); }).map(function (p) {
        var b = pick(p, function (u) { return { total: E.valueGap(p, u) }; }, DP.DEAL_MIN);
        return b ? { p: p, q: b.u.total } : null;
      }).filter(Boolean).sort(function (a, b) { return b.q - a.q; });
      // who is probably not for sale apart: a contender's window puts the highest price on the best young players, and a list of whom to sell that
      // opened with a 20-year-old on an entry deal was no advice (the deadline days, lived)
      // The contracts that end this season stand by themselves: they are what a team that sells has to sell, and it loses them in the summer
      var ends = function (x) { return !ky && DP.pendingUFA(x.p); }, some = function (n, f) { return shortlist.filter(function (x) { return !fresh(x) && f(x); }).slice(0, n); };
      shortlist = some(12, ends).concat(some(10, function (x) { return !ends(x) && !DP.core(x.p); }), some(5, function (x) { return !ends(x) && DP.core(x.p); }), shortlist.filter(fresh).slice(0, 8));
      U.inTurns(shortlist, function (x) {
        var m = E.useValue(me, [], [x.p], undefined, punt), b = pick(x.p, function (u) { return E.useValue(u, [x.p], []); }, DP.DEAL_MIN - m.total), a = b.u;
        x.to = b.to; x.over = b.over; x.more = b.more; x.gap = a.total + m.total; x.now = a.now + m.now; x.by = byY(a, m);
      }, function () {
        var L = shortlist.filter(function (x) { return x.gap >= (ends(x) || !DP.core(x.p) ? DP.DEAL_MIN : 1); }).sort(function (a, b) { return b.gap - a.gap; }), F = L.filter(fresh); L = L.filter(function (x) { return !fresh(x); });
        done({ ends: L.filter(ends), long: L.filter(function (x) { return !ends(x) && !DP.core(x.p); }), core: L.filter(function (x) { return !ends(x) && DP.core(x.p); }), fresh: F.map(function (x) { return x.p; }) });
      }, alive);
    };
    // a contender before the deadline: who helps most this season for a small price. The buy targets are ranked over every season, so
    // they are the league's young stars, most of them for next year. Small = no more, at market value, than your best pick.
    // The same for a team nearly sure of the playoffs: "small upgrades fit" stood above a list of whom to sell, and none of small upgrades
    var best = E.picksOf(me).map(function (pk) { return { pk: pk, v: E.pickValue(pk) }; }).sort(function (x, y) { return y.v - x.v; })[0];
    var buys = !ky && (sy[me].tier === 'contender' || st.key === 'in' || st.lean === 'buy');
    var help = function (done) {
      if (!buys || !best) return done(null);
      var L = E.P.filter(function (p) { return p.gm && p.gm !== me && p.r && sy[p.gm].tier === 'out' && p.yVal && p.yVal[0] > 0.5 && p.DV < best.v && !DP.sentBack(p, me) && !(own && DP.notes.off(p)); }).map(function (p) { return { p: p }; }), sp = Math.max(0, E.capWithIR(me).low);   // (once your own injured players are back, as the Trade Finder counts it)
      U.inTurns(L, function (x) { var a = E.useValue(me, [x.p], [], undefined, punt); x.g = a.g0; x.now = a.now; x.over = x.p.sal26 - sp; }, function () {
        done(first(L.filter(function (x) { return x.g >= 0.3 && x.now > 0; }).sort(function (a, b) { return b.now - a.now; }), 6));
      }, alive);
    };
    // ---- the lists in words
    var list = function (L, side) { return '<ul class="list-plain st-l">' + L.map(function (x) { return li(x, side); }).join('') + '</ul>'; }, no = function (t) { return '<p class="small muted">' + t + '</p>'; };
    var also = function (t, L) { return L.length ? '<p class="small"><b>' + t + ':</b> ' + L.map(function (x) { return ui.plink(x.p) + ' <span class="faint">(' + U.sgn(x.gap, 1) + ' for ' + esc(U.teamName(x.to)) + ')</span>'; }).join(', ') + '.' : ''; };
    var helpHtml = function (now) {
      return '<h3>Help for this season</h3>' + no('On teams not contending, for a small price: on the market each is worth less than ' + yr + ' best pick (' + esc(E.pickLabel(best.pk)) + ', ' + U.fmt(best.v, 1) + '). In order of the category wins each adds to ' + yr + ' lineups in the weeks still to lock, less his salary.') + (now.length ? '<ul class="list-plain st-l">' + now.map(function (x) {
        var p = x.p;
        return row(p, ui.delta(x.g, 1) + only(' <span class="faint small">wins</span>'), 'Expected category wins he adds over the weeks still to lock', 'get', 'on ' + esc(U.teamName(p.gm)) + ' · ' + pay(p),
          (DP.pendingUFA(p) ? 'ends this season' : 'signed past this season') + (x.over > 0.0005 ? only(' · ' + val(p)) : ' · ' + val(p)) + (x.over > 0.0005 ? ' · <span class="bad">send back ' + U.m(x.over) + only(' for the cap' + (E.capWithIR(me).back.length ? ', with ' + yr + ' IR players back' : '')) + '</span>' : ''));
      }).join('') + '</ul>' + no('All rentals: <a href="#/deadline">Trade Deadline</a>.') : no('Nobody at that price adds much to ' + yr + ' lineups.')) + newHtml(now);
    };
    var buyHtml = function (b) { return no('Worth more on ' + (own ? 'your roster and in your window' : 'this roster and in this team\'s window') + ' than to their current team, by so many category wins over the seasons.') + (b.length ? list(b, 'buy') : no('Nobody stands out right now.')) + newHtml(b); };
    var sellSay = 'Worth more to a team ahead of ' + yu + ' than to ' + yu + ', by so many category wins ' + (ky ? 'from ' + esc(E.YEARS[1]) + ' on' : 'over the seasons he is signed or projected for') + '. The first team named gains most of those with the ' + (ky ? esc(E.YEARS[1]) + ' ' : '') + 'cap room for him (if none has it: what has to come back). <b>Deals</b> has every team that could want him, with the reasons.';
    var longHtml = function (r, n) { return (r.long.length ? list(r.long.slice(0, n), 'sell') : no('Nobody else' + (ky ? ' here' : ' signed past this season') + ' is worth much more elsewhere.')) + (r.core.length ? '<h4>Would bring a lot, but probably not a thing</h4><ul class="list-plain small st-no">' + r.core.map(function (x) { return '<li>' + ui.plink(x.p) + ' <span class="faint">(' + U.sgn(x.gap, 1) + ' for ' + esc(U.teamName(x.to)) + ')</span>: ' + DP.holdSay(x.p) + '.</li>'; }).join('') + '</ul>' : ''); };
    var endsHtml = function (r, n) { return r.ends.length ? list(r.ends.slice(0, n), 'sell') + (r.ends.length > n ? also('Ending too', r.ends.slice(n)) + '</p>' : '') : no('None of them is worth much more elsewhere.'); };
    // a list that isn't what this team should do now: behind a line, worked out when it is opened
    var LATE = {
      buy: function (put) { buy(function (r) { put(buyHtml(r)); }); },
      sell: function (put) { sell(function (r) { put(no(sellSay) + '<h4>Contracts that end this season</h4>' + endsHtml(r, 4) + '<h4>Signed for longer</h4>' + longHtml(r, 5) + newHtml(r)); }); },
      long: function (put) { put(longHtml(sold, 6)); }
    }, sold = null;
    var fold = function (k, name, say) { return '<details class="st-late" data-late="' + k + '"><summary><h3>' + name + '</h3> <span class="small muted">' + say + '</span></summary><div>' + no('Working it out…') + '</div></details>'; };
    var how = function () {
      var others = E.teams.filter(function (u) { return u !== me; }), contenders = others.filter(function (u) { return sy[u].tier === 'contender'; }).sort(function (a, b) { return sy[b].odds - sy[a].odds; }), sellers = others.filter(function (u) { return sy[u].tier === 'out'; });
      return '<p>Contenders ' + (ky ? 'for ' + esc(E.YEARS[1]) + ' (projected title share)' : '(buyers; cap space once their IR players are back)') + ': ' + (contenders.map(function (u) { return esc(U.teamName(u)) + ' ' + DP.poPct(sy[u].odds, 0) + ' · ' + U.m(ky ? E.teamCap(u)[1].space : E.capWithIR(u).low) + (ky ? ' ' + esc(E.YEARS[1]) : '') + ' space'; }).join(', ') || 'none') + '. Not contending' + (ky ? '' : ' (sellers)') + ': ' + (sellers.map(function (u) { return esc(U.teamName(u)); }).join(', ') || 'none') + '.</p>' +
        '<p>Value gap = what the player is worth to the new team minus what he is worth to the old one: what he adds to each one\'s lineup, times how much a category win counts for it (its win-now weight), over all seasons, the later ones a little less.</p>' + wline('buy') + wline('sell') + '<p><a href="#/windows">How status is set →</a></p>';
    };
    var finish = function (cols) {
      if (!alive()) return;
      box.innerHTML = h + '<div class="grid g2">' + cols.map(function (c) { return '<div>' + c + '</div>'; }).join('') + '</div>' + (sy[me].tier === 'early' ? '' : '<details class="fine"><summary>Who else buys and sells, and how this is worked out</summary><div class="st-how">' + how() + '</div></details>');
      U.qsa('[data-late]', box).forEach(function (d) {
        d.addEventListener('toggle', function () { if (d.done || !d.open) return; d.done = 1; LATE[d.dataset.late](function (x) { if (!alive()) return; d.lastElementChild.innerHTML = x; var w = U.qs('.st-how', box); if (w) w.innerHTML = how(); }); });
      });
      // side by side on a wide screen: a column of nothing but closed lines left half of the card empty, so its first one is open there
      if (U.vw() >= 1000) U.qsa('.grid > div', box).forEach(function (c) { var d = c.firstElementChild; if (d && d.matches('.st-late')) d.open = true; });
    };
    var sells = function (then) { sell(function (r) { sold = r; then(r); }); }, buyFold = fold('buy', 'Buy targets', 'Bigger names, worth more to ' + (own ? 'you' : 'this team') + ' than to their own');
    if (ky) {
      var all = function (b) { sells(function (r) { finish((b ? ['<h3>Buy targets</h3>' + buyHtml(b)] : []).concat('<h3>Sell candidates</h3>' + no(sellSay) + longHtml(r, 6) + newHtml(r))); }); };
      if (sy[me].tier === 'contender') buy(function (b) { finish(['<h3>Buy targets</h3>' + buyHtml(b)]); }); else if (sy[me].tier !== 'out') buy(all); else all();
    } else if (buys) help(function (now) {
      now = now ? [helpHtml(now)] : [];
      if (sy[me].tier === 'contender') buy(function (b) { finish(now.concat('<h3>Buy targets</h3>' + buyHtml(b))); });
      else finish(now.concat(buyFold + (st.lean ? fold('sell', 'Sell candidates', 'Who is worth more to a team ahead of ' + yu) : '')));
    });
    else if (sy[me].tier === 'out' || st.lean === 'sell') sells(function (r) {
      finish(['<h3>Sell candidates</h3>' + no(sellSay) + '<h4>Contracts that end this season</h4>' + endsHtml(r, 6) + newHtml(r), sy[me].tier === 'out' ? '<h3>Signed for longer</h3>' + longHtml(r, 5) : fold('long', 'Signed for longer', 'Who else is worth more to a team ahead of ' + yu) + buyFold]);
    });
    else buy(function (b) { sells(function (r) { finish(['<h3>Buy targets</h3>' + buyHtml(b), '<h3>Sell candidates</h3>' + no(sellSay) + '<h4>Contracts that end this season</h4>' + endsHtml(r, 4) + '<h4>Signed for longer</h4>' + longHtml(r, 4) + newHtml(r)]); }); });
  }

  // shared roster table (Team Hub, Players)
  DP.rosterTable = function (el, rows, o) {
    var E = DP.E, lead = o && o.sort && o.sort !== 'DV' ? o.sort : null;   // on a phone the column in use comes up next to the name (o.ph: or these)
    o = o || {}; var own = o.ph && U.vw() <= 600;   // (with three columns beside the name, his owner stands under it)
    return ui.table(el, {
      rows: rows, sort: o.sort || 'DV', desc: o.desc, start: o.start, search: function (p) { return p.n + ' ' + p.t + ' ' + (p.gm || ''); }, csv: o.csv || 'players.csv', page: o.page || 60,
      filters: o.filters || [
        { l: 'Pos', opts: [['', 'All'], ['F', 'F'], ['D', 'D'], ['G', 'G']], fn: function (p, v) { return p.slot === v || (v === 'D' && p.fd); } },
        { l: 'Contract', opts: [['', 'All'], ['BID', 'BID'], ['RFA1', 'RFA1'], ['ELC1', 'ELC1'], ['MNR', 'MNR'], ['FA', 'FA']], fn: function (p, v) { return p.ct === v; } }
      ].concat(o.extraFilters || [], DP.notes ? DP.notes.filter() : []),
      rowCls: function (p) { return DP.state.team && p.gm === DP.state.team && o.mark !== false ? 'mine' : ''; },
      cols: [
        { k: 'n', l: 'Player', v: function (p) { return p.n; }, f: function (p) { return ui.pcell(p, own && p.gm ? { team: false, age: false, more: esc(U.teamName(p.gm)) } : null); }, asc: true },
        { k: 'pos', l: 'Pos', v: function (p) { return p.slot; }, f: function (p) { return ui.pos(p); } },
        o.owner === false ? null : { k: 'gm', l: 'Owner', v: function (p) { return p.gm || 'zz'; }, f: ui.owner },
        { k: 'age', l: 'Age', cls: 'num', v: function (p) { return p.age ? U.ageNow(p) : null; }, f: function (p) { return p.age ? U.fmt(U.ageNow(p), 1) : '–'; } },
        { k: 'ct', l: 'Contract', v: function (p) { return p.ct; }, f: function (p) { return ui.pill(p.ct); } },
        // phones: on a team's own roster the contract columns come up next to the name (the owner column, the same team on
        // every row, is left out); elsewhere the dynasty value does. HQ usability test 10
        { k: 'sal', ph: o.team ? 1 : 0, l: 'Salary', cls: 'num', v: function (p) { return p.gm ? p.sal26 : null; }, f: function (p) { return p.gm ? U.m(p.sal26) : '–'; } },
        { k: 'thru', ph: o.team ? 1 : 0, l: 'Thru', cls: 'num', title: 'Last season under the current contract', v: function (p) { var i = p.cy.map(function (x) { return typeof x === 'number'; }).lastIndexOf(true); return p.gm ? i : null; }, f: function (p) { var i = p.cy.map(function (x) { return typeof x === 'number'; }).lastIndexOf(true); if (!p.gm || i < 0) return '–'; var nx = p.cy[i + 1]; return E.YEARS[i].slice(5) + (nx === 'RFA' && p.ct === 'ELC1' ? ' <span class="small warn" title="The ELC ends: re-sign from the league\'s ELC menu, one more ELC year, or let him go">ELC up</span>' : nx === 'RFA' ? ' <span class="small warn">RFA</span>' : nx === 'UFA' ? ' <span class="small muted">UFA</span>' : ''); } },
        { k: 'gp', l: 'GP', cls: 'num', title: 'Projected ' + DP.sy(0) + ' GP', v: function (p) { return p.projGP; }, f: function (p) { return U.fmt(p.projGP, 1); } },
        { k: 'WAR', l: 'WAR', cls: 'num', title: 'Projected ' + DP.sy(0) + ' category wins above replacement', v: function (p) { return p.r ? p.WAR : null; }, f: function (p) { return p.r ? ui.warCell(p.WAR, p) : '–'; } },
        { k: 'mkt', l: 'Worth $', cls: 'num', title: 'What his ' + DP.sy(0) + ' WAR is worth in cap dollars (the minimum salary + WAR × the league\'s $ per WAR); compare with his salary. Not a trade value.', v: function (p) { return p.mkt; }, f: function (p) { return U.m(p.mkt); } },
        { k: 'sur', l: 'Surplus', cls: 'num', v: function (p) { return p.surplus; }, f: function (p) { return ui.delta(p.surplus, 1); } },
        { k: 'DV', ph: 1, l: 'Dynasty', cls: 'num', title: 'Dynasty value: discounted wins over 7 seasons net of cap cost', v: function (p) { return p.DV; }, f: function (p) { return '<b>' + U.fmt(p.DV, 1) + '</b>'; } },
        { k: 'cgp', l: 'Career GP', cls: 'num', v: function (p) { return p.cgp || 0; }, f: function (p) { return p.ct === 'MNR' ? (p.cgp || 0) + '<span class="faint">/' + p.gradThr + '</span>' : U.fmt(p.cgp || 0); } }
      ].filter(Boolean).map(function (c) { if (lead && !o.team) c.ph = (o.ph || [lead]).indexOf(c.k) >= 0 ? 1 : 0; return c; })
    });
  };
})();
