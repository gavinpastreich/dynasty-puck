/* Dynasty Puck HQ - Players database, Free-agent finder, Compare. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, C = DP.C;
  DP.pages = DP.pages || {};

  // ------------------------------------------------------------ Players database
  DP.pages.players = {
    title: 'Players',
    render: function (el, hsh) {
      var E = DP.E, q = hsh.q, view = q.view || 'value', RATE_GP = 5;   // (a call-up projected for a fifth of a game, off a goal in his only one, led the goals per game)
      // ready-made orders (they were the Leaderboards): [key, name, column, highest first, contracts only, what it says, the columns next to the name on a phone]
      var MONEY = ['sal', 'mkt', 'sur'], FIRST = [['', 'Value & contract', 'DV', true], ['war', 'Best this season (WAR)', 'WAR', true],
        ['best', 'Best contracts', 'sur', true, true, 'Surplus = what his ' + DP.sy(0) + ' WAR is worth minus his salary. MNR players ($0) are left out.', MONEY],
        ['worst', 'Toughest contracts', 'sur', false, true, 'Salary furthest above what his ' + DP.sy(0) + ' WAR is worth. Dropping a ' + U.rule('drop') + ' deal keeps ' + U.rule('dead') + ' of each remaining year on the cap.', MONEY],
        ['mnr', 'Best MNR players', 'WAR', true, false, 'MNR players cost $0 until they graduate.']];
      var first = FIRST.filter(function (x) { return x[0] === (q.first || ''); })[0] || FIRST[0];
      var h = '<div class="page-head"><h1>' + DP.pageHead('players') + '</h1><p class="sub">Every rostered player plus every free agent with ' + DP.sy(-1) + ' NHL games or a ' + DP.sy(0) + ' projection (' + E.P.length + ' players). Dynasty is the model\'s value of him, with his contract. What our own trades say he is worth: <a href="' + U.hash('values') + '">Trade Values</a>.</p></div>';
      // one list for what to look at: a tester after the best contracts needed three taps on a phone, as the orders were a second list behind Filters
      h += '<div class="controls">' + ui.choice('pl-view', 'Show', FIRST.map(function (x) { return [x[0], x[1]]; }).concat([['proj', DP.sy(0) + ' projection'], ['last', DP.sy(-1) + ' actual'], ['rates', 'Per-game rates']]), view === 'value' ? first[0] : view) + '</div>' +
        (view === 'value' && first[5] ? '<p class="small muted">' + first[5] + '</p>' : '') +
        (view === 'proj' ? '<p class="small muted">Season totals: what each player has so far plus his projected games left at his rest-of-season rates (the Final proj on his page).</p>' : view === 'rates' ? '<p class="small muted">Projected per game for the rest of the season: the preseason projection blended with what he has done so far. Players projected for fewer than ' + RATE_GP + ' games in all are left out: a rate from one game says nothing.</p>' : '') + '<div id="pl-t"></div>';
      el.innerHTML = h;
      U.qs('#pl-view', el).addEventListener('change', function (e) { var v = e.target.value, f = FIRST.some(function (x) { return x[0] === v; }); DP.go('players', null, { view: f ? undefined : v, first: f && v || undefined }); });
      var ownerF = { l: 'Owner', opts: [['', 'All'], ['__owned', 'Owned'], ['__fa', 'Free agents']].concat(DP.meta.gms.map(function (g) { return [g.code, g.name]; })), fn: function (p, v) { return v === '__owned' ? !!p.gm : v === '__fa' ? !p.gm : p.gm === v; } };
      if (view === 'value') {
        DP.rosterTable(U.qs('#pl-t', el), first[4] ? E.P.filter(function (p) { return p.gm && p.ct !== 'MNR'; }) : E.P, { csv: 'dynasty-puck-players.csv', extraFilters: [ownerF], sort: first[2], desc: first[3], start: first[0] === 'mnr' ? { 1: 'MNR' } : null, ph: first[6] });
        return;
      }
      // one player's number in category i: last season's total, his projected season total (DP.finProj, as on his page), or
      // his projected rate a game from here (GAA and SV% are rates already)
      var num = view === 'last' ? function (p, i) { return p.s25[i]; } : view === 'rates' ? function (p, i) { return i === 0 || (p.G && (i === 2 || i === 3)) ? p.p26[i] : p.p26[0] ? p.p26[i] / p.p26[0] : null; } : DP.finProj;
      var skCols = function (arr, per) {
        var na = '<span class="faint">–</span>', fmt = function (x, d) { return x === null || x === undefined ? '–' : U.fmt(x, d); };
        var labs = ['GP', 'Pt-D', 'G', 'A', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor'];
        var col = function (k, l, goalie, v, f, o) {
          return Object.assign({ k: arr + k, l: l, cls: 'num', v: function (p) { return p.G === goalie ? v(p) : null; }, f: function (p) { return p.G === goalie ? f(v(p)) : goalie ? '' : na; } }, o);
        };
        return labs.map(function (l, i) {
          if (i === 0) return { k: arr + i, l: l, cls: 'num', title: view === 'last' ? '' : 'Projected games this season: played so far plus the games left', v: function (p) { return num(p, 0); }, f: function (p) { return U.fmt(num(p, 0)); } };
          return col(i, l, false, function (p) { return num(p, i); }, function (x) { return fmt(x, per ? (i === 10 ? 1 : 2) : 0); });
        }).concat([
          col('ga', '2G+A', false, function (p) { var g = num(p, 2); return g === null ? null : 2 * g + num(p, 3); }, function (x) { return fmt(x, per ? 2 : 0); }),
          col('w', 'W', true, function (p) { return num(p, 1); }, function (x) { return fmt(x, per ? 2 : 0); }),
          col('gaa', 'GAA', true, function (p) { return p[arr][0] ? num(p, 2) : null; }, function (x) { return x === null ? '' : x.toFixed(2); }, { asc: true }),
          col('sv', 'SV%', true, function (p) { return p[arr][0] ? num(p, 3) : null; }, function (x) { return x === null ? '' : U.rate(x); }),
          col('sho', 'SHO', true, function (p) { return num(p, 4); }, function (x) { return fmt(x, per ? 2 : 0); })]);
      };
      var arr = view === 'last' ? 's25' : 'p26';
      ui.table(U.qs('#pl-t', el), {
        rows: E.P.filter(function (p) { return p[arr][0] >= (view === 'rates' ? RATE_GP : 0.05); }), sort: view === 'rates' ? 'p262' : arr + '2', variant: view, csv: 'dynasty-puck-' + view + '.csv',
        search: function (p) { return p.n + ' ' + p.t + ' ' + (p.gm || ''); },
        filters: [{ l: 'Pos', opts: [['', 'All'], ['F', 'F'], ['D', 'D'], ['G', 'G']], fn: function (p, v) { return p.slot === v; } }, ownerF],
        rowCls: function (p) { return DP.state.team && p.gm === DP.state.team ? 'mine' : ''; },
        cols: [{ k: 'n', l: 'Player', v: function (p) { return p.n; }, f: function (p) { return ui.pcell(p); } }, { k: 'pos', l: 'Pos', v: function (p) { return p.slot; }, f: ui.pos }, { k: 'gm', l: 'Owner', v: function (p) { return p.gm || 'zz'; }, f: ui.owner }]
          .concat(skCols(arr, view === 'rates')).concat([{ k: 'WAR', l: 'WAR', cls: 'num', v: function (p) { return p.r ? p.WAR : null; }, f: function (p) { return p.r ? ui.warCell(p.WAR, p) : '–'; } }])
      });
    }
  };

  // ------------------------------------------------------------ Free-agent finder
  DP.pages.fa = {
    title: 'Free Agents',
    render: function (el, hsh) {
      var E = DP.E, me = hsh.q.team || DP.state.team, P = DP.mycats.on(me);   // P: the categories this team gives up (your own only)
      var fas = E.P.filter(function (p) { return !p.gm && p.r && p.projGP >= 5; });
      // later: no games left to set a lineup for (the season is over, or for this team it is): no fit to work out, the list
      // goes by next season's projection (every fit was 0.0, with a goalie of -1.0 WAR on top)
      var S0 = me && !E.seasonOver() && DP.poStatus ? DP.poStatus(me) : null, later = E.seasonOver() || !!(S0 && S0.out);
      var h = '<div class="page-head"><h1>' + DP.pageHead('fa') + '</h1><p class="sub">' + fas.length + ' unowned players with a ' + DP.sy(0) + ' projection' + (later ? '. ' + (E.seasonOver() ? 'The season is over' : U.teamChip(me, { b: 1 }) + ' has no games left this season') + ', so they are ranked by next season\'s projection.' : me ? ', ranked by the category wins each would add for ' + U.teamChip(me, { b: 1 }) + ' over the rest of the season (your lineup re-optimized every week, replacing whoever he bumps).' : '. Pick a team to rank them by what they would add for it.') + '</p></div>';
      if (E.seasonOver()) h += '<div class="callout">Except for that column, the numbers here are from ' + DP.sy(0) + '. What they are likely to cost in the auction is in the <a href="#/offseason?tab=auction">Offseason Planner</a>.</div>';
      h += '<div class="controls"><label>Ranked for ' + ui.teamSelect('fa-team', me, 'No team (rank by WAR)') + '</label><span class="small muted" id="fa-status"></span>' + (DP.breakoutData && DP.loadDepthLog ? '<a class="small" id="fa-torise" href="#/fa?at=fa-rise">On the rise ↓</a>' : '') + '</div>';
      if (later) h += '<div id="fa-ctx"></div>';
      else if (me) {
        var s = DP.teamSummary()[me], weak = DP.weakCats(s, E.NC).filter(function (c) { return P.indexOf(E.CATS[c].k) < 0; }).slice(0, 5);   // (as on the Team Hub: it called SHO, 5th of 14, a weakness here)
        h += '<div class="callout">' + (weak.length ? 'Weakest categories' + (E.openFrom() < E.REG_WEEKS ? ' for the rest of the season' : '') + ': ' + weak.map(function (c) { return '<span class="nw"><b>' + esc(E.CATS[c].l) + '</b> (' + U.ord(s.rank[c]) + ')</span>'; }).join(', ') + '. The ranking already counts them.' : 'No category in the bottom half of the league' + (P.length ? ' but the ones you give up' : '') + '.') + '</div>' + DP.mycats.line(me, { always: true, say: 'The wins added leave them out.' }) + '<div id="fa-ctx"><div class="callout fa-wait1 muted">Working out what a category win is worth to your team…</div></div>';
      }
      // under the table (the link beside the team goes there): the first free agent is on the first screen
      var rise = '<div class="card" id="fa-rise" data-fold="Unowned players with a bigger role or better numbers than expected"><h2>' + (E.seasonOver() ? 'Free agents who finished ' + DP.sy(0) + ' on the rise' : 'Free agents on the rise') + '</h2><div class="hint">' + (E.seasonOver() ? 'How they stood when the season ended, by the signal of Buy or Sell, Breakouts, for every age: producing above their projection, a bigger role on the depth chart, more ice time than the season before. A reason to look closer before the auction, not a forecast.' : 'The signal of Buy or Sell, Breakouts, for every age: producing above their projection, a bigger role on the depth chart, recent promotions, more ice time than last season and a hot two weeks. A reason to look closer, not a forecast.') + '</div>';
      h += '<div id="fa-t"></div><div id="fa-rw" class="u-mt">' + (DP.breakoutData && DP.loadDepthLog ? rise + '<p class="muted">Reading the depth charts…</p></div>' : '') + '</div>';
      el.innerHTML = h;
      // free agents on the rise: the Breakout Watch signal for every age (role, promotions, ice time, form, production)
      if (DP.breakoutData && DP.loadDepthLog) DP.loadDepthLog(function (L) {
        var box = U.qs('#fa-rw', el), tr = U.qs('#fa-torise', el); if (!box) return;
        var B = DP.breakoutData(L, { maxAge: 99, fa: true }).filter(function (x) { return x.score > 1 && !(me === DP.state.team && DP.notes.off(x.p)); }).slice(0, 8);
        if (!B.length) { box.innerHTML = ''; if (tr) tr.remove(); return; }
        box.innerHTML = rise + '<ul class="list-plain uslist two">' +
          B.map(function (x, i) { var d = x.p.dep || {}, io = x.io; return '<li class="' + ui.xm(i, 4) + '"><span class="us-p">' + ui.pcell(x.p, { pos: 1 }) + '</span><span class="us-o small muted">' + esc([d.ln, d.pp ? 'PP' + d.pp : ''].filter(Boolean).join(' · ') || '–') + (io && io.dS !== null ? ' · ice ' + (io.dS >= 0 ? '+' : '-') + DP.mmss(Math.abs(io.dS)) : '') + '</span><span class="us-v num">signal <b>' + U.fmt(x.score, 1) + '</b></span></li>'; }).join('') + '</ul>' + ui.xmore(B.length, 4) + '<p class="small"><a href="' + U.hash('breakout', null, { owner: 'fa' }) + '">Breakouts, 25 and under →</a></p></div>';
      });
      if (me) DP.getSim(function (sim) {
        var box = U.qs('#fa-ctx', el), c = E.contention()[me], ch = sim.filter(function (r) { return r.t === me; })[0].champ, S = DP.poStatus ? DP.poStatus(me) : null; if (!box || !c) return;
        if (E.seasonOver()) { box.innerHTML = ''; return; }
        if (S && S.out) { box.innerHTML = '<div class="callout">' + esc(U.teamName(me)) + ' ' + esc(S.text) + ': a pickup now is only worth what he brings in later seasons.</div>'; return; }
        if (DP.early(0)) { box.innerHTML = DP.earlyHtml(0, me); return; }
        // in the playoffs a pickup counts from the next round on, if the team gets there
        if (S && S.made && !S.champ) { var nx = E.lockWeek(); box.innerHTML = '<div class="callout">' + esc(U.teamName(me)) + ' is still in the playoffs (' + DP.poPct(ch, 1) + ' title odds). ' + (nx === null ? 'No lineup locks are left, so a pickup now is for later seasons.' : 'A pickup now can play from ' + esc(U.wk(E.weeks[nx], 'in')) + ' on' + (E.weeks[nx].po > 1 && !E.poWeeks()[nx - 1] ? ', if you go through' : '') + '.') + '</div>'; return; }
        // (until December 24 it said that players with a future come first: the list never had them first, and nobody signed in the season stays past it)
        var D0 = E.RULES.tradeDeadline ? new Date(E.RULES.tradeDeadline) : null, dl = D0 && E.now() < D0 ? D0.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' }) : '';
        box.innerHTML = c.tier === 'contender' ? '<div class="callout good">' + DP.tierBadge(me) + ' ' + esc(U.teamName(me)) + ' has ' + DP.poPct(ch, 1) + ' title odds: a category win this season is worth ×' + U.fmt(c.k[0], 2) + ' the league average to you, so use your pickups.</div>'
          : '<div class="callout">' + DP.tierBadge(me) + ' ' + esc(U.teamName(me)) + ' has ' + DP.poPct(ch, 1) + ' title odds: a category win this season is worth ×' + U.fmt(c.k[0], 2) + ' the league average to you. Whoever you sign during the season is a free agent again in the summer' + (dl ? '; hold him from the trade deadline (' + dl + ') on and winning him back costs you ' + Math.round(100 * (E.RULES.htdPct || 0)) + '% less' : '') + '. <a href="#/windows">Why →</a></div>';
      });
      U.qs('#fa-team', el).addEventListener('change', function (e) { DP.go('fa', null, { team: e.target.value }); });
      var tr = U.qs('#fa-torise', el); if (tr) tr.addEventListener('click', function (e) { e.preventDefault(); DP.goAt('fa-rise'); });
      // fit: [Δ category wins, by category] for each player, this page's own: kept on the players, they were the other team's after
      // looking at a second one and coming Back to the first
      var fit = {}, tbl = null, draw = function () {
        if (tbl) { tbl.update(); return; }   // the fits are in: the same table, with whatever was sorted, searched or filtered meanwhile
        tbl = ui.table(U.qs('#fa-t', el), {
          rows: fas, sort: later ? 'nx' : me ? 'fit' : 'WAR', csv: 'free-agents' + (me ? '-' + me : '') + '.csv', search: function (p) { return p.n + ' ' + p.t; },
          filters: [{ l: 'Pos', opts: [['', 'All'], ['F', 'F'], ['D', 'D'], ['G', 'G']], fn: function (p, v) { return p.slot === v || (v === 'D' && p.fd); } },
            { l: 'Status', opts: [['', 'All'], ['wv', 'On waivers'], ['young', 'Age ≤ 23']], fn: function (p, v) { return v === 'wv' ? p.wv : (p.age || 30) <= 23; } }],
          cols: [
            { k: 'n', l: 'Player', v: function (p) { return p.n; }, f: function (p) { return ui.pcell(p); } }, { k: 'pos', l: 'Pos', v: function (p) { return p.slot; }, f: ui.pos },
            later ? { k: 'nx', l: DP.sy(1).slice(2) + ' WAR', cls: 'num', title: 'Projected WAR next season (' + DP.sy(1) + ')', v: function (p) { return p.yWar[1]; }, f: function (p) { return '<b>' + U.fmt(p.yWar[1], 1) + '</b>'; } } : null,
            me && !later ? { k: 'fit', l: 'Wins added, rest of season', cls: 'num hw3', title: 'Category wins he would add for your team over the rest of the season' + (P.length ? ', without ' + DP.mycats.names(P) : ''), v: function (p) { return fit[p.id] ? fit[p.id][0] : null; }, f: function (p) { return fit[p.id] ? '<b>' + ui.delta(fit[p.id][0], 1) + '</b>' : '<span class="faint" title="Being worked out">…</span>'; } } : null,
            me && !later && DP.tryLu && E.lockWeek() !== null ? { k: 'try', l: 'Try', title: 'See ' + DP.weekName(E.lockWeek()) + ' with this player in the lineup, and who makes room', cls: 'nw', v: null, f: function (p) { return DP.tryLu.link(p, me, 1); } } : null,
            me && !later ? { k: 'helps', l: 'Categories helped', cls: 'fa-nw', title: 'The categories where he adds the most for your team', v: null, f: function (p) { if (!fit[p.id]) return ''; return '<span class="small">' + fit[p.id][1].map(function (x, c) { return [c, x]; }).filter(function (x) { return P.indexOf(E.CATS[x[0]].k) < 0; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 3).filter(function (x) { return x[1] > 0.05; }).map(function (x) { return esc(E.CATS[x[0]].l); }).join(', ') + '</span>'; } } : null,
            // next to the wins he would add for this team the season WAR only confused (-1.8 with a footnote for the best pickup): under Columns
            { k: 'WAR', l: 'WAR', cls: 'num', off: me && !later ? 1 : 0, v: function (p) { return p.WAR; }, f: function (p) { return ui.warCell(p.WAR, p); } },
            { k: 'l14', l: 'Last 14 days', cls: 'num', title: 'Last 14 days of NHL games vs his projection, in our categories (goalies: goals saved vs projected save %). Buy or Sell, Hot & cold.', v: function (p) { var f = DP.formOf ? DP.formOf(p) : null; return f ? (f.kind === 'S' ? f.pct : f.gsax / 10) : null; }, f: function (p) { var f = DP.formOf ? DP.formOf(p) : null; if (!f) return '<span class="faint">–</span>'; return (DP.formBadge(p) || '') + ' <span class="small">' + (f.kind === 'S' ? (f.pct === null ? '' : ui.delta(f.pct * 100, 0).replace('</span>', '%</span>')) : U.sgn(f.gsax, 1) + ' GSAx') + '</span>'; } },
            // season totals are expected values (82.2 games, 14.28 goals): shown whole, sorted on the exact figure
            { k: 'gp', l: 'Proj GP', cls: 'num', v: function (p) { return p.projGP; }, f: function (p) { return U.fmt(p.projGP, 0); } },
            { k: 'g', l: 'G', cls: 'num', v: function (p) { return p.G ? DP.finProj(p, 1) : DP.finProj(p, 2); }, f: function (p) { return U.fmt(p.G ? DP.finProj(p, 1) : DP.finProj(p, 2), 0); }, title: 'Projected season total: goals so far plus the rest of the season (goalies: wins)' },
            { k: 'a', l: 'A', cls: 'num', title: 'Projected season total: assists so far plus the rest of the season', v: function (p) { return p.G ? null : DP.finProj(p, 3); }, f: function (p) { return p.G ? '' : U.fmt(DP.finProj(p, 3), 0); } },
            { k: 'hit', l: 'Hit', cls: 'num', title: 'Projected season total', v: function (p) { return p.G ? null : DP.finProj(p, 7); }, f: function (p) { return p.G ? '' : U.fmt(DP.finProj(p, 7), 0); } },
            { k: 'blk', l: 'Blk', cls: 'num', title: 'Projected season total', v: function (p) { return p.G ? null : DP.finProj(p, 8); }, f: function (p) { return p.G ? '' : U.fmt(DP.finProj(p, 8), 0); } },
            { k: 'age', l: 'Age', cls: 'num', v: function (p) { return p.age ? U.ageNow(p) : null; }, f: function (p) { return U.fmt(U.ageNow(p), 1); } },
            { k: 'mkt', l: 'Auction estimate', cls: 'num hw2', title: 'What the auction would pay for his WAR at the league\'s prices. In the season he costs his Fantrax salary', v: function (p) { return p.mkt; }, f: function (p) { return U.m(p.mkt); } }
          ].filter(Boolean)
        });
      };
      if (!me || later) { draw(); return; }
      // the exact fit (lineup re-optimized every week) for every free agent, in chunks so the page stays responsive,
      // the likeliest fits first. (It used to stop at the quick estimate's top 80 and show the rest as that estimate,
      // which is on another scale (~10 vs ~1.5: it counts every game the player plays, not the starter he replaces), so
      // the estimates sorted above every exact fit and the best pickup sat at row 323. HQ usability test, 2026-12-13.)
      // kept while nothing they depend on has changed: coming back to the page is no new wait
      var key = [me, E.version, E.openFrom(), P.join()].join('|'), tok = el._faTok = {}, box = U.qs('#fa-t', el), K = DP._faFits;
      if (K && K.key === key && fas.every(function (p) { return K.by[p.id]; })) { fit = K.by; draw(); U.qs('#fa-status', el).textContent = 'Worked out for all ' + fas.length + ' free agents.'; return; }
      fas.forEach(function (p) { p._q = E.quickGain(me, p); });
      var queue = fas.slice().sort(U.by(function (p) { return p._q; }, true));
      // until the fits are in, the rows have no order: a list that isn't one stood there for a second (a goalie worth -1.2 WAR
      // on top), and a name changed under the finger. They stay out of sight, unless somebody searches, filters or sorts meanwhile, or it takes very long
      draw(); box.classList.add('fa-wait'); var show = function () { box.classList.remove('fa-wait'); }; setTimeout(show, 8000);
      ['input', 'change', 'click'].forEach(function (ev) { box.addEventListener(ev, function (e) { if (ev !== 'click' || e.target.closest('th')) show(); }); });
      U.qs('#fa-status', el).textContent = 'Working out what each would add…';
      // about 40 ms of fits a turn (U.inTurns; fixed 60-player batches took 0.15 s each on a phone-speed CPU)
      var alive = function () { return el._faTok === tok && !!U.qs('#fa-t', el); };   // the page was left or drawn again (another team)
      setTimeout(function () {
        U.inTurns(queue, function (p, i) {
          var g = E.gain(me, [p], []); fit[p.id] = [P.length ? DP.mycats.kept(g.byCat, P) : g.total, g.byCat];
          if ((i + 1) % 20 === 0 && i + 1 < queue.length) { var st = U.qs('#fa-status', el); if (st) st.textContent = 'Working out what each would add: ' + (i + 1) + ' of ' + queue.length + '…'; }
        }, function () {
          DP._faFits = { key: key, by: fit };
          draw(); show();
          var st = U.qs('#fa-status', el);
          if (st) st.textContent = 'Worked out for all ' + queue.length + ' free agents.';
        }, alive);
      }, 40);
    }
  };

  // ------------------------------------------------------------ Compare
  DP.pages.compare = {
    title: 'Compare',
    render: function (el, hsh) {
      var E = DP.E;
      var ids = (hsh.q.ids ? hsh.q.ids.split(',') : DP.cmp).filter(function (id) { return E.byId[id]; }).slice(0, 4);
      var ps = ids.map(function (id) { return E.byId[id]; });
      var h = '<div class="page-head"><h1>' + DP.pageHead('compare') + '</h1><p class="sub">Up to four players side by side. Add from any player card (＋ Compare) or search here.</p></div>';
      h += '<div class="controls"><label>Add player <input type="search" id="c-q" placeholder="Type a name…" list="c-list" aria-label="Add player to compare"></label><datalist id="c-list">' + E.P.slice().sort(U.by(function (p) { return p.WAR; }, true)).slice(0, 900).map(function (p) { return '<option value="' + esc(p.n) + '">'; }).join('') + '</datalist>' +
        '<button class="btn sm ghost" id="c-clear">Clear</button>' + (ps.length ? '<button class="btn sm" id="c-share">' + ui.icon('link') + 'Copy link</button>' : '') + '</div>';
      // one tap instead of typing: who you looked at last and who you watch; with somebody in the list, players like the first
      var inIt = function (p) { return ids.indexOf(p.id) >= 0; }, chips = function (t, L) { return L.length ? '<p class="cmp-add"><span class="small muted">' + t + '</span> ' + L.map(function (p) { return '<button type="button" class="btn sm" data-addc="' + esc(p.id) + '" aria-label="Add ' + esc(p.n) + '">+ ' + esc(p.n) + (p.gm ? ' ' + U.teamBadge(p.gm) : '') + '</button>'; }).join(' ') + '</p>' : ''; };
      if (!ps.length) {
        var seen = DP.recentPlayers ? DP.recentPlayers(6) : [], w = DP.watch ? E.P.filter(function (p) { return seen.indexOf(p) < 0 && DP.watch.has(DP.watchKey(p)); }).slice(0, 6) : [];
        el.innerHTML = h + '<div class="card"><h2>Nobody to compare yet</h2><p class="small muted">Type a name above, or tap one of these.</p>' + chips('Looked at lately', seen) + chips('Your watchlist', w) + (seen.length || w.length ? '' : chips('The most valuable', E.P.filter(function (p) { return p.gm; }).sort(U.by(function (p) { return p.DV; }, true)).slice(0, 6))) + '</div>'; wire(); return;
      }
      // free agents and nobody of yours beside them: the ones you'd drop for them, cheapest to lose first (as the Pickup Planner has it)
      var me = DP.state.team, cut = ps.length < 4 && me && E.rosters[me] && ps.some(function (p) { return !p.gm; }) && !ps.some(function (p) { return p.gm === me; }) ? DP.roomMoves(me, E.lockWeek()).filter(function (x) { return x.how === 'drop'; }).slice(0, 4).map(function (x) { return x.p; }) : [];
      if (ps.length < 4) h += cut.length ? chips('Cheapest to drop on your team:', cut) : chips('Like ' + esc(ps[0].n) + ':', DP.similarPlayers ? DP.similarPlayers(ps[0], 8).map(function (x) { return x.p; }).filter(function (p) { return !inIt(p); }).slice(0, 4) : []);
      var OP = DP.ourPrices();   // what our own trades paid, as on Trade Values
      var row = function (label, f, best) {
        var vals = ps.map(f), nums = vals.map(function (v) { return typeof v === 'number' ? v : null; });
        var valid = nums.filter(function (v) { return v !== null; }), top = best === 'min' ? Math.min.apply(null, valid) : Math.max.apply(null, valid);
        var dec = /\$M|^GAA/.test(label) ? 2 : /^(Dynasty|WAR|Age)/.test(label) ? 1 : null;   // values keep their decimals at 10 and up (66.5, not 67)
        return '<tr><td>' + esc(label) + '</td>' + vals.map(function (v, i) {
          var isBest = best && valid.length > 1 && nums[i] === top;
          return '<td class="num' + (isBest ? ' hot' : '') + '">' + (typeof v === 'number' ? U.fmt(v, dec !== null ? dec : Math.abs(v) < 10 && v % 1 ? (label.indexOf('SV') >= 0 ? 3 : 1) : 0) : (v || '–')) + '</td>';
        }).join('') + '</tr>';
      };
      h += '<div class="card"><div class="tbl-wrap"><table class="t"><thead><tr><th><span class="sr-only">Stat</span></th>' + ps.map(function (p) { return '<th class="num cmp-h">' + DP.headshot(p, 46) + '<br>' + ui.plink(p) + '<br><span class="faint small">' + esc(p.slot + ' · ' + (p.gm ? U.teamName(p.gm) : 'FA')) + '</span> <button class="btn sm ghost" data-rmc="' + esc(p.id) + '" aria-label="Remove ' + esc(p.n) + '">✕</button></th>'; }).join('') + '</tr></thead><tbody>';
      h += row('Age', function (p) { return p.age ? +U.ageNow(p).toFixed(1) : null; }) + row('Contract', function (p) { return ui.ct(p) + (p.gm ? ' ' + U.sal(p.sal26) : ''); }) +
        row('WAR (' + DP.sy(0) + ')', function (p) { return p.r ? +p.WAR.toFixed(1) : null; }, 'max') + row('Market value $M', function (p) { return +p.mkt.toFixed(2); }, 'max') +
        row('Surplus $M', function (p) { return +p.surplus.toFixed(2); }, 'max') + row('Dynasty value', function (p) { return +p.DV.toFixed(1); }, 'max') + (OP ? row('Dynasty value by our trades', function (p) { return +(E.dvWith(p, OP.L) * OP.k).toFixed(1); }, 'max') : '') +
        row('Career NHL GP', function (p) { return p.cgp || (p.cgps ? null : 0); }) + row('Proj GP', function (p) { return p.projGP; }, 'max') +
        row('Dynasty floor', function (p) { return +DP.E.dvRange(p).lo.toFixed(1); }, 'max') + row('Dynasty ceiling', function (p) { return +DP.E.dvRange(p).hi.toFixed(1); }, 'max') +
        (DP.iceOf && ps.some(function (p) { return DP.iceOf(p); }) ? row('Ice time a game', function (p) { var o = DP.iceOf(p); return o ? DP.mmss(o.toi) : null; }) + row('Power play a game', function (p) { var o = DP.iceOf(p); return o ? DP.mmss(o.pp) : null; }) + row('Ice time vs last season', function (p) { var o = DP.iceOf(p); return o && o.dS !== null ? (o.dS >= 0 ? '+' : '-') + DP.mmss(Math.abs(o.dS)) : null; }) : '');
      var skaters = ps.filter(function (p) { return !p.G; }).length, goalies = ps.length - skaters;
      // the categories over the full season (season-end totals, as on the player cards), what is left of it, or what he has
      var SP = E.seasonOver() || !ps.some(function (p) { return p.ytd; }) ? [] : [['full', 'Full season', 'proj'], ['rest', 'Rest of season', 'left'], ['far', 'So far', 'so far']];
      var span = hsh.q.s !== undefined ? hsh.q.s : U.store.get('cmpSpan', ''), S1 = SP.filter(function (x) { return x[0] === span; })[0] || SP[0] || ['full', '', 'proj'], tag = ' (' + S1[2] + ')';
      var cat = function (p, i) {
        var Y = p.ytd, all = DP.finProj(p, i); if (S1[0] === 'full') return all;
        if (S1[0] === 'far') return Y ? Y[i] : null;
        if (p.G && (i === 2 || i === 3)) return p.r ? (i === 2 ? p.r.gaa : p.r.sv) : null;   // his rates from here on
        return typeof all === 'number' ? all - (Y ? Y[i] || 0 : 0) : null;
      };
      if (SP.length) h += '<tr class="cmp-span"><td colspan="' + (ps.length + 1) + '">' + ui.choice('c-span', 'Categories over', SP.map(function (x) { return [x[0], x[1]]; }), S1[0]) + '</td></tr>' + row('Games' + tag, function (p) { return p.p26 || p.ytd ? Math.round(cat(p, 0) || 0) : null; }, 'max');
      if (skaters) {
        ['Pt-D', 'G', 'A', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor'].forEach(function (l, j) {
          var i = j + 1; if (i === 1 && !ps.some(function (p) { return p.D; })) return;   // defensemen's points: only with one here
          h += row(l + tag, function (p) { var v = p.G ? null : cat(p, i); return v === null || v === undefined ? null : Math.round(v); }, 'max');
        });
        h += row('2G+A' + tag, function (p) { return p.G || cat(p, 2) == null ? null : Math.round(2 * cat(p, 2) + cat(p, 3)); }, 'max');
      }
      if (goalies) {
        var gl = function (i) { return function (p) { var v = p.G ? cat(p, i) : null; return v === undefined ? null : v; }; };
        h += row('W' + tag, gl(1), 'max') + row('GAA' + tag, gl(2), 'min') + row('SV%' + tag, gl(3), 'max') + row('SHO' + tag, gl(4), 'max');
      }
      h += '</tbody></table></div><p class="small muted">' + U.hue('Green') + ' = best in the row.</p></div>';
      h += '<div class="u-mt card"><h2>Dynasty curves</h2><div class="hint">Projected WAR per season.' + DP.war0Note(ps) + (ps.map(DP.packNote).filter(Boolean)[0] || '') + '</div>' + C.lines(E.YEARS.map(function (y) { return y.slice(2); }), ps.map(function (p, i) { return { name: p.n, values: p.yWar.map(function (x) { return +x.toFixed(2); }), color: C.SERIES[i] }; }), { height: 240, width: C.full(), title: 'Projected WAR by season' }) + '</div>';
      h += '<div class="u-mt card"><h2>Dynasty value through the season</h2><div class="hint">Each player\'s dynasty value on every night on file (every night for the last three weeks, Mondays before that), scored with today\'s model.</div><div id="cmp-vt"><p class="small muted">Loading the value history…</p></div></div>';
      el.innerHTML = h;
      if (DP.loadValues) DP.loadValues(function (V) {
        var box = U.qs('#cmp-vt', el); if (!box) return;
        var have = V ? ps.filter(function (p) { return V.p[p.id]; }) : [];
        if (!have.length) { box.innerHTML = '<p class="small muted">No value history for these players (unowned players with next to no value aren\'t tracked).</p>'; return; }
        box.innerHTML = C.lines(V.dates.map(function (d) { return U.date(new Date(d + 'T12:00:00Z')).replace(/,.*/, ''); }), have.map(function (p) { return { name: p.n, values: V.p[p.id].v, color: C.SERIES[ps.indexOf(p)], dots: false }; }), { height: 220, width: C.full(), zero: false, maxLabels: 8, title: 'Dynasty value by night' });
      });
      var sp = U.qs('#c-span', el); if (sp) sp.addEventListener('change', function () { U.store.set('cmpSpan', sp.value); U.setQuery({ s: sp.value }); DP.render(); var n = U.qs('#c-span'); if (n) n.focus({ preventScroll: true }); });
      wire();
      function wire() {
        var inp = U.qs('#c-q', el), did = '';
        // picked from the list, or Enter (Safari doesn't always say "change" for Enter): once for what is typed
        var take = function () {
          var t = inp.value.trim(); if (!t || t === did) return; did = t;
          var same = E.P.filter(function (x) { return x.n.toLowerCase() === t.toLowerCase(); });
          var p = same.filter(function (x) { return !inIt(x); })[0] || same[0] || (DP.jumpFind(t).filter(function (x) { return x.p; })[0] || {}).p;   // a last name will do, and a slip or two; two players of one name: the second time, the other one
          if (p) add(p.id); else U.toast('No player found for "' + t + '"');
        };
        inp.addEventListener('change', take); inp.addEventListener('input', function () { did = ''; });
        inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) take(); });
        // a list opened from a link or the search ("compare makar and hughes") is kept, and becomes yours with the first change
        function put(L) { DP.cmp = L.slice(-4); U.store.set('cmp', DP.cmp); if (hsh.q.ids) DP.go('compare'); else DP.render(); var i = U.qs('#c-q'); if (i && window.matchMedia && matchMedia('(hover: hover)').matches) i.focus({ preventScroll: true }); }
        function add(id) { if (ids.indexOf(id) >= 0) { inp.value = ''; return U.toast(E.byId[id].n + ' is already here'); } put(ids.concat(id)); }
        U.qs('#c-clear', el).addEventListener('click', DP.clearCmp);
        var sh = U.qs('#c-share', el);
        if (sh) sh.addEventListener('click', function () { var url = location.href.split('#')[0] + U.hash('compare', null, { ids: ids.join(','), s: SP.length ? S1[0] : undefined }); U.copy(url, 'Link copied'); });   // with the span, "Full season" too: without one, whoever opens it sees their own last choice
        U.qsa('[data-rmc]', el).forEach(function (b) { b.addEventListener('click', function () { put(ids.filter(function (x) { return x !== b.dataset.rmc; })); }); });
        U.qsa('[data-addc]', el).forEach(function (b) { b.addEventListener('click', function () { add(b.dataset.addc); }); });
      }
    }
  };
})();
