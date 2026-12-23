/* Dynasty Puck HQ - Players database, Free-agent finder, Compare, Leaderboards. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, C = DP.C;
  DP.pages = DP.pages || {};

  // ------------------------------------------------------------ Players database
  DP.pages.players = {
    title: 'Players',
    render: function (el, hsh) {
      var E = DP.E, q = hsh.q, view = q.view || 'value';
      var h = '<div class="page-head"><h1>' + ui.icon('players') + 'Players</h1><p class="sub">Every rostered player plus every free agent with ' + DP.sy(-1) + ' NHL games or a ' + DP.sy(0) + ' projection (' + E.P.length + ' players). Click a name for the full card. Values are model estimates (see Rules & Methods).</p></div>';
      h += '<div class="controls"><div class="seg" role="group">' + [['value', 'Value & contract'], ['proj', DP.sy(0) + ' projection'], ['last', DP.sy(-1) + ' actual'], ['rates', 'Per-game rates']].map(function (v) { return '<button data-view="' + v[0] + '" class="' + (view === v[0] ? 'on' : '') + '">' + v[1] + '</button>'; }).join('') + '</div></div>' +
        (view === 'proj' ? '<p class="small muted">Season totals: what each player has so far plus his projected games left at his rest-of-season rates (the Final proj on his page).</p>' : view === 'rates' ? '<p class="small muted">Projected per game for the rest of the season: the preseason projection blended with what he has done so far.</p>' : '') + '<div id="pl-t"></div>';
      el.innerHTML = h;
      U.qsa('[data-view]', el).forEach(function (b) { b.addEventListener('click', function () { DP.go('players', null, { view: b.dataset.view }); }); });
      var ownerF = { l: 'Owner', opts: [['', 'All'], ['__owned', 'Owned'], ['__fa', 'Free agents']].concat(DP.meta.gms.map(function (g) { return [g.code, g.name]; })), fn: function (p, v) { return v === '__owned' ? !!p.gm : v === '__fa' ? !p.gm : p.gm === v; } };
      if (view === 'value') { DP.rosterTable(U.qs('#pl-t', el), E.P, { csv: 'dynasty-puck-players.csv', extraFilters: [ownerF] }); return; }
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
        rows: E.P.filter(function (p) { return p[arr][0] > 0; }), sort: arr + '1' === arr + '1' ? (view === 'rates' ? 'p262' : arr + '2') : null, csv: 'dynasty-puck-' + view + '.csv',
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
      var E = DP.E, me = hsh.q.team || DP.state.team;
      var fas = E.P.filter(function (p) { return !p.gm && p.r && p.projGP >= 5; });
      var h = '<div class="page-head"><h1>' + ui.icon('fa') + 'Free-Agent Finder</h1><p class="sub">' + fas.length + ' unowned players with a ' + DP.sy(0) + ' projection' + (me ? ', ranked by fit for ' + U.teamChip(me, { b: 1 }) + ': the change in your expected ' + DP.sy(0) + ' category wins if you add the player (your lineup re-optimized every week, replacing whoever he bumps).' : '. Pick a team to rank them by fit.') + '</p></div>';
      if (E.seasonOver()) h += '<div class="callout">The ' + DP.sy(0) + ' season is over: the numbers here are that season\'s. For who is worth signing next, see the auction prices in the <a href="#/auction">Auction War Room</a> and your own <a href="#/offseason">Offseason Planner</a>.</div>';
      h += '<div class="controls"><label>Fit for ' + ui.teamSelect('fa-team', me, 'No team (rank by WAR)') + '</label><span class="small muted" id="fa-status"></span></div>';
      if (me) {
        var s = DP.teamSummary()[me], order = E.CATS.map(function (c, i) { return i; }).sort(function (a, b) { return s.z[a] - s.z[b]; });
        h += '<div class="callout">Weakest categories for ' + esc(U.teamName(me)) + ': ' + order.slice(0, 5).map(function (c) { return '<b>' + esc(E.CATS[c].l) + '</b> (' + U.ord(s.rank[c]) + ')'; }).join(', ') + '. The fit score already weights these by how often they swing your matchups.</div>' + '<div id="fa-ctx"><div class="callout fa-wait1 muted">Working out what a category win is worth to your team…</div></div>';
      }
      // the list below comes with the depth-chart log a moment later: its card holds the place, so the table doesn't jump
      var rise = '<div class="u-mb card fa-wait2"><h2>Free agents on the rise</h2><div class="hint">The Breakout Watch signal for every age: producing above their projection, a bigger role on the depth chart, recent promotions, more ice time than last season and a hot two weeks. A reason to look closer, not a forecast.</div>';
      h += '<div id="fa-rise">' + (DP.breakoutData && DP.loadDepthLog ? rise + '<p class="muted">Reading the depth charts…</p></div>' : '') + '</div><div id="fa-t"></div>';
      el.innerHTML = h;
      // free agents on the rise: the Breakout Watch signal for every age (role, promotions, ice time, form, production)
      if (DP.breakoutData && DP.loadDepthLog) DP.loadDepthLog(function (L) {
        var box = U.qs('#fa-rise', el); if (!box) return;
        var B = DP.breakoutData(L, { maxAge: 99, fa: true }).filter(function (x) { return x.score > 1; }).slice(0, 8);
        if (!B.length) { box.innerHTML = ''; return; }
        box.innerHTML = rise + '<ul class="list-plain uslist">' +
          B.map(function (x, i) { var d = x.p.dep || {}, io = x.io; return '<li class="' + ui.xm(i, 4) + '"><span class="us-p">' + ui.pcell(x.p, { pos: 1 }) + '</span><span class="us-o small muted">' + esc([d.ln, d.pp ? 'PP' + d.pp : ''].filter(Boolean).join(' · ') || '–') + (io && io.dS !== null ? ' · ice ' + (io.dS >= 0 ? '+' : '−') + DP.mmss(Math.abs(io.dS)) : '') + '</span><span class="us-v num">signal <b>' + U.fmt(x.score, 1) + '</b></span></li>'; }).join('') + '</ul>' + ui.xmore(B.length, 4) + '<p class="small"><a href="' + U.hash('breakout', null, { owner: 'fa' }) + '">Breakout Watch (25 and under) →</a></p></div>';
      });
      if (me) DP.getSim(function () {
        var box = U.qs('#fa-ctx', el), c = E.contention()[me], S = DP.poStatus ? DP.poStatus(me) : null; if (!box || !c) return;
        if (E.seasonOver()) { box.innerHTML = ''; return; }
        if (S && S.out) { box.innerHTML = '<div class="callout">' + esc(U.teamName(me)) + ' ' + esc(S.text) + ': a pickup now is only worth what he brings in later seasons.</div>'; return; }
        box.innerHTML = c.tier === 'contender' ? '<div class="callout good">' + DP.tierBadge(me) + ' ' + esc(U.teamName(me)) + ' has ' + U.pct(c.champ, 1) + ' title odds: every ' + DP.sy(0) + ' category win here is worth ×' + U.fmt(c.k[0], 2) + ' the league average, so stream aggressively.</div>'
          : '<div class="callout">' + DP.tierBadge(me) + ' ' + esc(U.teamName(me)) + ' has ' + U.pct(c.champ, 1) + ' title odds, so a ' + DP.sy(0) + ' category win is worth ×' + U.fmt(c.k[0], 2) + ' the league average to you. Use roster spots on players with a future (try the <b>Age ≤ 23</b> filter) unless the pickup is cheap to cut. <a href="#/windows">Why →</a></div>';
      }, 1500);
      U.qs('#fa-team', el).addEventListener('change', function (e) { DP.go('fa', null, { team: e.target.value }); });
      var draw = function () {
        ui.table(U.qs('#fa-t', el), {
          rows: fas, sort: me ? 'fit' : 'WAR', csv: 'free-agents' + (me ? '-' + me : '') + '.csv', search: function (p) { return p.n + ' ' + p.t; },
          filters: [{ l: 'Pos', opts: [['', 'All'], ['F', 'F'], ['D', 'D'], ['G', 'G']], fn: function (p, v) { return p.slot === v || (v === 'D' && p.fd); } },
            { l: 'Status', opts: [['', 'All'], ['wv', 'On waivers'], ['young', 'Age ≤ 23']], fn: function (p, v) { return v === 'wv' ? p.wv : (p.age || 30) <= 23; } }],
          cols: [
            { k: 'n', l: 'Player', v: function (p) { return p.n; }, f: function (p) { return ui.pcell(p); } }, { k: 'pos', l: 'Pos', v: function (p) { return p.slot; }, f: ui.pos },
            me ? { k: 'fit', l: 'Fit (Δ cat W)', cls: 'num', title: 'Change in expected ' + DP.sy(0) + ' category wins for your team', v: function (p) { return p._fit !== undefined ? p._fit : null; }, f: function (p) { return p._fit !== undefined ? '<b>' + ui.delta(p._fit, 1) + '</b>' : '<span class="faint" title="Being worked out">…</span>'; } } : null,
            me ? { k: 'helps', l: 'Helps most', v: null, f: function (p) { if (!p._by) return ''; return '<span class="small">' + p._by.map(function (x, c) { return [c, x]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 3).filter(function (x) { return x[1] > 0.05; }).map(function (x) { return esc(E.CATS[x[0]].l); }).join(', ') + '</span>'; } } : null,
            { k: 'WAR', l: 'WAR', cls: 'num', v: function (p) { return p.WAR; }, f: function (p) { return ui.warCell(p.WAR, p); } },
            { k: 'l14', l: 'Last 14 days', cls: 'num', title: 'Last 14 days of NHL games vs his projection, in our categories (goalies: goals saved vs projected save %). Hot & Cold page.', v: function (p) { var f = DP.formOf ? DP.formOf(p) : null; return f ? (f.kind === 'S' ? f.pct : f.gsax / 10) : null; }, f: function (p) { var f = DP.formOf ? DP.formOf(p) : null; if (!f) return '<span class="faint">–</span>'; return (DP.formBadge(p) || '') + ' <span class="small">' + (f.kind === 'S' ? (f.pct === null ? '' : ui.delta(f.pct * 100, 0) + '%') : U.sgn(f.gsax, 1) + ' GSAx') + '</span>'; } },
            // season totals are expected values (82.2 games, 14.28 goals): shown whole, sorted on the exact figure
            { k: 'gp', l: 'Proj GP', cls: 'num', v: function (p) { return p.projGP; }, f: function (p) { return U.fmt(p.projGP, 0); } },
            { k: 'g', l: 'G', cls: 'num', v: function (p) { return p.G ? DP.finProj(p, 1) : DP.finProj(p, 2); }, f: function (p) { return U.fmt(p.G ? DP.finProj(p, 1) : DP.finProj(p, 2), 0); }, title: 'Projected season total: goals so far plus the rest of the season (goalies: wins)' },
            { k: 'a', l: 'A', cls: 'num', title: 'Projected season total: assists so far plus the rest of the season', v: function (p) { return p.G ? null : DP.finProj(p, 3); }, f: function (p) { return p.G ? '' : U.fmt(DP.finProj(p, 3), 0); } },
            { k: 'hit', l: 'Hit', cls: 'num', title: 'Projected season total', v: function (p) { return p.G ? null : DP.finProj(p, 7); }, f: function (p) { return p.G ? '' : U.fmt(DP.finProj(p, 7), 0); } },
            { k: 'blk', l: 'Blk', cls: 'num', title: 'Projected season total', v: function (p) { return p.G ? null : DP.finProj(p, 8); }, f: function (p) { return p.G ? '' : U.fmt(DP.finProj(p, 8), 0); } },
            { k: 'age', l: 'Age', cls: 'num', v: function (p) { return p.age; }, f: function (p) { return U.fmt(U.ageNow(p), 1); } },
            { k: 'mkt', l: 'Market $', cls: 'num', v: function (p) { return p.mkt; }, f: function (p) { return U.m(p.mkt); } }
          ].filter(Boolean)
        });
      };
      if (!me) { draw(); return; }
      // the exact fit (lineup re-optimized every week) for every free agent, in chunks so the page stays responsive,
      // the likeliest fits first. (It used to stop at the quick estimate's top 80 and show the rest as that estimate,
      // which is on another scale (~10 vs ~1.5: it counts every game the player plays, not the starter he replaces), so
      // the estimates sorted above every exact fit and the best pickup sat at row 323. HQ usability test, 2026-12-13.)
      fas.forEach(function (p) { p._q = E.quickGain(me, p); delete p._fit; delete p._by; });
      var queue = fas.slice().sort(U.by(function (p) { return p._q; }, true)), tok = el._faTok = {};
      draw();
      U.qs('#fa-status', el).textContent = 'Working out each player\'s fit…';
      // about 40 ms of fits a turn (U.inTurns; fixed 60-player batches took 0.15 s each on a phone-speed CPU)
      var alive = function () { return el._faTok === tok && !!U.qs('#fa-t', el); };   // the page was left or drawn again (another team)
      setTimeout(function () {
        U.inTurns(queue, function (p, i) {
          var g = E.gain(me, [p], []); p._fit = g.total; p._by = g.byCat;
          if ((i + 1) % 20 === 0 && i + 1 < queue.length) { var st = U.qs('#fa-status', el); if (st) st.textContent = 'Working out each player\'s fit: ' + (i + 1) + ' of ' + queue.length + '…'; }
        }, function () {
          draw();
          var st = U.qs('#fa-status', el);
          if (st) st.textContent = 'Fit worked out for all ' + queue.length + ' free agents.';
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
      var h = '<div class="page-head"><h1>' + ui.icon('compare') + 'Compare players</h1><p class="sub">Up to four players side by side. Add from any player card (＋ Compare) or search here.</p></div>';
      h += '<div class="controls"><label>Add player <input type="search" id="c-q" placeholder="Type a name…" list="c-list" aria-label="Add player to compare"></label><datalist id="c-list">' + E.P.slice().sort(U.by(function (p) { return p.WAR; }, true)).slice(0, 900).map(function (p) { return '<option value="' + esc(p.n) + '">'; }).join('') + '</datalist>' +
        '<button class="btn sm ghost" id="c-clear">Clear</button>' + (ps.length ? '<button class="btn sm" id="c-share">' + ui.icon('link') + 'Copy link</button>' : '') + '</div>';
      if (!ps.length) { el.innerHTML = h + '<div class="callout">Nothing to compare yet. Add players above.</div>'; wire(); return; }
      var row = function (label, f, best) {
        var vals = ps.map(f), nums = vals.map(function (v) { return typeof v === 'number' ? v : null; });
        var valid = nums.filter(function (v) { return v !== null; }), top = best === 'min' ? Math.min.apply(null, valid) : Math.max.apply(null, valid);
        var dec = /\$M|^GAA/.test(label) ? 2 : /^(Dynasty|WAR|Age)/.test(label) ? 1 : null;   // values keep their decimals at 10 and up (66.5, not 67)
        return '<tr><td>' + esc(label) + '</td>' + vals.map(function (v, i) {
          var isBest = best && valid.length > 1 && nums[i] === top;
          return '<td class="num' + (isBest ? ' hot' : '') + '">' + (typeof v === 'number' ? U.fmt(v, dec !== null ? dec : Math.abs(v) < 10 && v % 1 ? (label.indexOf('SV') >= 0 ? 3 : 1) : 0) : (v || '–')) + '</td>';
        }).join('') + '</tr>';
      };
      h += '<div class="card"><div class="tbl-wrap"><table class="t"><thead><tr><th></th>' + ps.map(function (p) { return '<th class="num" style="min-width:150px">' + DP.headshot(p, 46) + '<br>' + ui.plink(p) + '<br><span class="faint small">' + esc(p.slot + ' · ' + (p.gm ? U.teamName(p.gm) : 'FA')) + '</span> <button class="btn sm ghost" data-rmc="' + esc(p.id) + '" aria-label="Remove">✕</button></th>'; }).join('') + '</tr></thead><tbody>';
      h += row('Age', function (p) { return p.age ? +U.ageNow(p).toFixed(1) : null; }) + row('Contract', function (p) { return p.ct + (p.gm ? ' ' + U.m(p.sal26) : ''); }) +
        row('WAR (' + DP.sy(0) + ')', function (p) { return p.r ? +p.WAR.toFixed(1) : null; }, 'max') + row('Market value $M', function (p) { return +p.mkt.toFixed(2); }, 'max') +
        row('Surplus $M', function (p) { return +p.surplus.toFixed(2); }, 'max') + row('Dynasty value', function (p) { return +p.DV.toFixed(1); }, 'max') + row('Dynasty (league lens)', function (p) { return +E.dvWith(p, E.fitLeagueLens()).toFixed(1); }, 'max') +
        row('Career NHL GP', function (p) { return p.cgp || 0; }) + row('Proj GP', function (p) { return p.projGP; }, 'max') +
        row('Dynasty floor', function (p) { return +DP.E.dvRange(p).lo.toFixed(1); }, 'max') + row('Dynasty ceiling', function (p) { return +DP.E.dvRange(p).hi.toFixed(1); }, 'max') +
        (DP.iceOf && ps.some(function (p) { return DP.iceOf(p); }) ? row('Ice time a game', function (p) { var o = DP.iceOf(p); return o ? DP.mmss(o.toi) : null; }) + row('Power play a game', function (p) { var o = DP.iceOf(p); return o ? DP.mmss(o.pp) : null; }) + row('Ice time vs last season', function (p) { var o = DP.iceOf(p); return o && o.dS !== null ? (o.dS >= 0 ? '+' : '−') + DP.mmss(Math.abs(o.dS)) : null; }) : '');
      var skaters = ps.filter(function (p) { return !p.G; }).length, goalies = ps.length - skaters;
      if (skaters) {
        ['Pt-D', 'G', 'A', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor'].forEach(function (l, j) {
          var i = j + 1;
          h += row(l + ' (proj)', function (p) { return p.G ? null : Math.round(DP.finProj(p, i)); }, 'max');   // season-end totals, as on the player cards
        });
        h += row('2G+A (proj)', function (p) { return p.G ? null : Math.round(2 * DP.finProj(p, 2) + DP.finProj(p, 3)); }, 'max');
      }
      if (goalies) {
        h += row('W (proj)', function (p) { return p.G ? DP.finProj(p, 1) : null; }, 'max') + row('GAA (proj)', function (p) { return p.G ? DP.finProj(p, 2) : null; }, 'min') + row('SV% (proj)', function (p) { return p.G ? DP.finProj(p, 3) : null; }, 'max') + row('SHO (proj)', function (p) { return p.G ? DP.finProj(p, 4) : null; }, 'max');
      }
      h += '</tbody></table></div><p class="small muted">Green = best in the row.</p></div>';
      h += '<div class="u-mt card"><h2>Dynasty curves</h2><div class="hint">Projected WAR per season.</div>' + C.lines(E.YEARS.map(function (y) { return y.slice(2); }), ps.map(function (p, i) { return { name: p.n, values: p.yWar.map(function (x) { return +x.toFixed(2); }), color: C.SERIES[i] }; }), { height: 240, width: 900, title: 'Projected WAR by season' }) + '</div>';
      h += '<div class="u-mt card"><h2>Dynasty value through the season</h2><div class="hint">Each player\'s dynasty value on every night on file (every night for the last three weeks, Mondays before that), scored with today\'s model (Market Movers).</div><div id="cmp-vt"><p class="small muted">Loading the value history…</p></div></div>';
      el.innerHTML = h;
      if (DP.loadValues) DP.loadValues(function (V) {
        var box = U.qs('#cmp-vt', el); if (!box) return;
        var have = V ? ps.filter(function (p) { return V.p[p.id]; }) : [];
        if (!have.length) { box.innerHTML = '<p class="small muted">No value history for these players (unowned players with next to no value aren\'t tracked).</p>'; return; }
        box.innerHTML = C.lines(V.dates.map(function (d) { return U.date(new Date(d + 'T12:00:00Z')).replace(/,.*/, ''); }), have.map(function (p) { return { name: p.n, values: V.p[p.id].v, color: C.SERIES[ps.indexOf(p)], dots: false }; }), { height: 220, width: 900, zero: false, maxLabels: 8, title: 'Dynasty value by night' });
      });
      wire();
      function wire() {
        var inp = U.qs('#c-q', el);
        inp.addEventListener('change', function () {
          var p = E.P.find(function (x) { return x.n.toLowerCase() === inp.value.trim().toLowerCase(); });
          if (p) { if (DP.cmp.indexOf(p.id) < 0) DP.cmp.push(p.id); if (DP.cmp.length > 4) DP.cmp.shift(); U.store.set('cmp', DP.cmp); DP.go('compare'); DP.render(); }
        });
        U.qs('#c-clear', el).addEventListener('click', function () { DP.cmp = []; U.store.set('cmp', []); DP.go('compare'); DP.render(); });
        var sh = U.qs('#c-share', el);
        if (sh) sh.addEventListener('click', function () { var url = location.href.split('#')[0] + U.hash('compare', null, { ids: ids.join(',') }); U.copy(url, 'Link copied'); });
        el.addEventListener('click', function (e) { var b = e.target.closest('[data-rmc]'); if (!b) return; DP.cmp = DP.cmp.filter(function (x) { return x !== b.dataset.rmc; }); U.store.set('cmp', DP.cmp); DP.go('compare'); DP.render(); });
      }
    }
  };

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
      h += top('Toughest contracts', 'Salary furthest above market value in ' + DP.sy(0) + '. Dropping a BID, RFA1 or ELC deal keeps 50% of each remaining year on the cap.', owned.filter(function (p) { return p.ct !== 'MNR'; }).sort(U.by(function (p) { return p.surplus; })).slice(0, 10), pl(function (p) { return '<b class="bad">' + U.sm(p.surplus) + '</b>'; }));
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
      h += '<div class="card span2" data-tv="cats"><h2>Projected category leaders (' + DP.sy(0) + ')</h2><div class="hint">Top 5 in each category by where the season ends up: so far plus the projected games left, as on the player pages (GAA and SV%: goalies projected for 30+ games). ★ = owned by your team.</div><div id="leaders" class="grid g4"></div></div>';
      h += '</div>';
      el.innerHTML = h;
      V.wire(el);
      // leaders
      var fin = function (i) { return function (p) { return DP.finProj(p, i); }; };   // season-end totals, as on the player pages
      var cats = [['Pt-D', function (p) { return p.D ? DP.finProj(p, 1) : null; }], ['G', fin(2)], ['A', fin(3)], ['2G+A', function (p) { return 2 * DP.finProj(p, 2) + DP.finProj(p, 3); }], ['PIM', fin(4)], ['SOG', fin(5)], ['STP', fin(6)], ['Hit', fin(7)], ['Blk', fin(8)], ['Tk', fin(9)], ['Cor', fin(10)]];
      var gcats = [['W', fin(1)], ['GAA', function (p) { return p.p26[0] >= 30 ? -DP.finProj(p, 2) : null; }, function (v) { return (-v).toFixed(2); }], ['SV%', function (p) { return p.p26[0] >= 30 ? DP.finProj(p, 3) : null; }, function (v) { return U.rate(v); }], ['SHO', fin(4)]];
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
