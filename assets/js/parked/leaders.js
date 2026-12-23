/* Dynasty Puck HQ - Leaderboards: put away (docs/STAGING_REVIEW.md), not loaded. The page as it was: contracts, dynasty value, prospect pools, roster age, cap efficiency and projected category leaders. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, C = DP.C;
  DP.pages = DP.pages || {};
  // ------------------------------------------------------------ Leaderboards
  DP.pages.leaders = {
    title: 'Leaderboards',
    render: function (el, hsh) {
      var E = DP.E, TS = DP.teamSummary(), me = DP.state.team;
      var owned = E.P.filter(function (p) { return p.gm; });
      var V = ui.views([['players', 'Players'], ['teams', 'Teams'], ['cats', 'Category leaders']], hsh && hsh.q.view, 'leadView', 'Leaderboards views');
      var h = '<div class="page-head"><h1>' + ui.icon('leaders') + 'Leaderboards</h1><p class="sub">Contracts, dynasty value, prospect pools, roster age and cap efficiency across the league.</p></div>' + V.html + '<div class="grid g2">';
      var top = function (title, hint, rows, f) { return '<div class="card" data-tv="players"><h2>' + title + '</h2><div class="hint">' + hint + '</div><ol class="list-plain">' + rows.map(function (p, i) { return '<li><span class="rank">' + (i + 1) + '</span>' + f(p) + '</li>'; }).join('') + '</ol></div>'; };
      var pl = function (right) { return function (p) { return ui.pcell(p, { pos: 1, more: U.teamLabel(p.gm) + ' · ' + ui.pill(p.ct) + ' ' + U.m(p.sal26) }) + '<span class="u-right num">' + right(p) + '</span>'; }; };
      h += top('Best contracts (surplus)', 'Market value minus ' + DP.sy(0) + ' salary. MNR at $0 excluded.', owned.filter(function (p) { return p.ct !== 'MNR'; }).sort(U.by(function (p) { return p.surplus; }, true)).slice(0, 10), pl(function (p) { return '<b class="good">' + U.sm(p.surplus) + '</b>'; }));
      h += top('Toughest contracts', 'Salary furthest above market value in 2026-27. Dropping a BID, RFA1 or ELC deal keeps 50% of each remaining year on the cap.', owned.filter(function (p) { return p.ct !== 'MNR'; }).sort(U.by(function (p) { return p.surplus; })).slice(0, 10), pl(function (p) { return '<b class="bad">' + U.sm(p.surplus) + '</b>'; }));
      h += top('Most valuable MNR contracts', 'MNR players produce at $0 until they graduate; ranked by this-season WAR.', owned.filter(function (p) { return p.ct === 'MNR' && p.r; }).sort(U.by(function (p) { return p.WAR; }, true)).slice(0, 10), pl(function (p) { return '<b>' + U.fmt(p.WAR, 1) + '</b> WAR'; }));
      h += top('Dynasty value', 'Discounted category wins over 7 seasons net of cap cost.', E.P.slice().sort(U.by(function (p) { return p.DV; }, true)).slice(0, 10), pl(function (p) { return '<b>' + U.fmt(p.DV, 1) + '</b>'; }));
      h += top('Cap efficiency', 'WAR per $1M of salary (min $3M salary).', owned.filter(function (p) { return p.sal26 >= 3 && p.r; }).sort(U.by(function (p) { return p.WAR / p.sal26; }, true)).slice(0, 10), pl(function (p) { return '<b>' + U.fmt(p.WAR / p.sal26, 2) + '</b> /$M'; }));
      var teams = E.teams.map(function (t) { return TS[t]; });
      var tt = function (title, hint, key, fmt, asc) {
        var rows = teams.slice().sort(function (a, b) { return asc ? a[key] - b[key] : b[key] - a[key]; });
        return '<div class="card" data-tv="teams"><h2>' + title + '</h2><div class="hint">' + hint + '</div>' + C.hbars(rows.map(function (r) { return { label: U.teamName(r.t), value: r[key], hl: r.t === me, color: U.teamColor(r.t) }; }), { fmt: fmt, labelW: 150, title: title }) + '</div>';
      };
      teams.forEach(function (r) {
        var ros = E.rosters[r.t];
        r.effic = r.war / Math.max(1, r.pay);
        r.rosterAge = E.sum(ros.map(function (p) { return p.age || 25; })) / ros.length;
      });
      h += tt('Prospect pools', 'Sum of dynasty value of each team\'s MNR players.', 'pros', function (v) { return U.fmt(v, 1); });
      h += tt('Team dynasty value', 'Sum of every owned player\'s dynasty value.', 'dv', function (v) { return U.fmt(v, 0); });
      h += tt('Youngest rosters', 'Average age of all owned players (ascending).', 'rosterAge', function (v) { return U.fmt(v, 1); }, true);
      h += tt('Cap efficiency', 'Starter WAR per $1M of payroll.', 'effic', function (v) { return U.fmt(v, 2); });
      h += '<div class="card span2" data-tv="cats"><h2>Projected category leaders (2026-27)</h2><div class="hint">Top 5 projected totals in each category (goalies: 30+ GP for GAA/SV%). ★ = owned by your team.</div><div id="leaders" class="grid g4"></div></div>';
      h += '</div>';
      el.innerHTML = h;
      V.wire(el);
      // leaders
      var cats = [['Pt-D', function (p) { return p.D ? p.p26[1] : null; }], ['G', function (p) { return p.p26[2]; }], ['A', function (p) { return p.p26[3]; }], ['2G+A', function (p) { return 2 * p.p26[2] + p.p26[3]; }], ['PIM', function (p) { return p.p26[4]; }], ['SOG', function (p) { return p.p26[5]; }], ['STP', function (p) { return p.p26[6]; }], ['Hit', function (p) { return p.p26[7]; }], ['Blk', function (p) { return p.p26[8]; }], ['Tk', function (p) { return p.p26[9]; }], ['Cor', function (p) { return p.p26[10]; }]];
      var gcats = [['W', function (p) { return p.p26[1]; }], ['GAA', function (p) { return p.p26[0] >= 30 ? -p.p26[2] : null; }, function (v) { return (-v).toFixed(2); }], ['SV%', function (p) { return p.p26[0] >= 30 ? p.p26[3] : null; }, function (v) { return U.rate(v); }], ['SHO', function (p) { return p.p26[4]; }]];
      var lh = '';
      cats.concat(gcats).forEach(function (c, ci) {
        var pool = E.P.filter(function (p) { return ci < cats.length ? !p.G : p.G; });
        var top = pool.map(function (p) { return [p, c[1](p)]; }).filter(function (x) { return x[1] !== null && x[1] > -99; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 5);
        lh += '<div><h3 class="u-mt0 u-mbs small">' + esc(c[0]) + '</h3><ol class="u-ul small">' + top.map(function (x) {
          return '<li>' + ui.plink(x[0]) + (x[0].gm === me && me ? ' ★' : '') + ' <span class="muted">' + (c[2] ? c[2](x[1]) : U.fmt(x[1])) + ' · ' + U.teamLabel(x[0].gm) + '</span></li>';
        }).join('') + '</ol></div>';
      });
      U.qs('#leaders', el).innerHTML = lh;
    }
  };
})();
