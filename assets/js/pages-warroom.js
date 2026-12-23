/* Dynasty Puck HQ - long-range tools: the auction plan for next summer. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};

  // ================================================================== 2027 Auction War Room
  var AKEY = 'auction27';
  function surplusAt(p, price, term) { // discounted market value minus price over the band term, starting 2027-28
    var E = DP.E, v = 0, mn = E.RULES.minSalary;
    for (var k = 0; k < term; k++) { var y = Math.min(6, 1 + k); v += Math.pow(E.DISCOUNT, k) * (mn + Math.max(0, p.yWar[y]) * E.dpwY(y) - price); }
    return v;
  }
  // each pool player's fit for your team (E.gain: the whole rest of the season re-optimised with him added) is kept for
  // the same data, team and open weeks, so marking a sale (which redraws the page) doesn't work them all out again
  var FIT = { k: null, m: {} };
  function fitKnown(me, p) {
    var E = DP.E, k = E.version + '|' + me + '|' + E.openFrom();
    if (FIT.k !== k) FIT = { k: k, m: {} };
    return p.id in FIT.m;
  }
  function fitFor(me, p) {
    var E = DP.E;
    if (!fitKnown(me, p)) FIT.m[p.id] = p.gm === me ? -E.gain(me, [], [p]).total : E.gain(me, [p], []).total;
    return FIT.m[p.id];
  }
  function auctionPool() {
    var E = DP.E;
    return E.P.filter(function (p) {
      if (p.gm) return p.yStatus && p.yStatus[1] === 'UFA';
      return p.r && E.auctionValue(p, 1) > 1;
    });
  }
  DP.pages.auction = {
    title: 'Auction War Room',
    render: function (el, hsh) {
      var E = DP.E, A = E.auction, me = hsh.q.team || DP.state.team;
      var st = U.store.get(AKEY, null) || { sold: {} };
      var pool = auctionPool(), base = E.leagueSpace(1), spent = {}, bought = {};
      E.teams.forEach(function (t) { spent[t] = 0; bought[t] = 0; });
      Object.keys(st.sold).forEach(function (id) { var s = st.sold[id]; if (spent[s.t] !== undefined) { spent[s.t] += s.price; bought[s.t]++; } });
      // live price level: what's left to spend vs what's left to buy, relative to the start of the auction
      var supply0 = E.sum(pool.map(function (p) { return E.auctionValue(p, 1); }));
      var supplyLeft = E.sum(pool.filter(function (p) { return !st.sold[p.id]; }).map(function (p) { return E.auctionValue(p, 1); }));
      var spaceLeft = E.sum(E.teams.map(function (t) { return Math.max(0, base.byTeam[t] - spent[t]); }));
      var live = Object.keys(st.sold).length ? Math.max(0.6, Math.min(1.6, (spaceLeft / Math.max(1, base.total)) / Math.max(0.05, supplyLeft / Math.max(1, supply0)))) : 1;
      var price = function (p) { var ap = E.auctionPrice(p, 1); return { mid: Math.max(1, ap.mid * live), lo: Math.max(1, ap.lo * live), hi: Math.max(1, ap.hi * live) }; };
      var count27 = function (t) { return E.rosters[t].filter(function (p) { return typeof p.yCost[1] === 'number' && p.yStatus[1] !== 'MNR'; }).length + bought[t]; };
      var rosterMax = ((DP.league.fantrax || {}).roster || {}).maxTotalPlayers || 23;
      var budgets = E.teams.map(function (t) {
        var space = base.byTeam[t] - spent[t], open = Math.max(0, rosterMax - count27(t));
        return { t: t, space: space, open: open, max: Math.max(0, space - Math.max(0, open - 1) * E.RULES.minSalary), spent: spent[t], n: bought[t] };
      });
      var h = '<div class="page-head"><h1>' + ui.icon('auction') + '' + DP.yr(1) + ' Auction War Room</h1><p class="sub">Plan next summer\'s UFA auction: every team\'s projected budget and max bid, the player pool with projected prices and the contract length each price implies ($104M bands), who holds the hometown discount (10% off their winning bid), targets and nomination ideas for your team, and a live tracker to log sales during the auction (saved in this browser only).</p></div>';
      h += '<div class="controls"><label>My team ' + ui.teamSelect('au-team', me, 'Choose…') + '</label>' + (Object.keys(st.sold).length ? '<span class="badge warn">' + Object.keys(st.sold).length + ' sales logged · prices ×' + U.fmt(live, 2) + '</span> <button class="btn sm ghost" id="au-reset">Reset tracker</button>' : '') + '</div>';
      h += '<div class="stats">' + DP.statTile('League cap space', U.m(base.total, 0), DP.sy(1) + ' at $' + E.capY(1) + 'M, after modeled ELC/RFA calls') + DP.statTile('Players in the pool', pool.length, pool.filter(function (p) { return p.gm; }).length + ' coming off contracts') +
        DP.statTile('Price level vs ' + DP.yr(0), '×' + U.fmt(A.scale27 * live, 2), 'space ÷ supply, calibrated on the ' + DP.yr(0) + ' auction') + '</div>';
      h += '<div class="grid g2"><div class="card"><h2>Budgets</h2><div class="hint">Max bid = cap space minus $' + E.RULES.minSalary + 'M for every other open spot (' + rosterMax + ' active + bench).</div><div id="au-bud"></div></div>';
      h += '<div class="card"><h2>' + (me ? 'Plan for ' + esc(U.teamName(me)) : 'Your plan') + '</h2><div id="au-plan"></div></div></div>';
      h += '<div class="u-mt card"><h2>Player pool</h2><div class="hint">Projected price (middle half of outcomes) · band term · value over the next 3 seasons · surplus at the projected price. <b>Mark sold</b> during the auction to track budgets; prices re-adjust to money and talent left.</div><div id="au-pool"></div></div>';
      el.innerHTML = h;
      U.qs('#au-team', el).addEventListener('change', function (e) { DP.go('auction', null, { team: e.target.value }); });
      var rs = U.qs('#au-reset', el); if (rs) rs.addEventListener('click', function () { if (confirm('Clear all logged sales?')) { U.store.del(AKEY); DP.render(); } });
      ui.table(U.qs('#au-bud', el), {
        rows: budgets, sort: 'max', rowCls: function (r) { return r.t === me ? 'mine' : ''; },
        cols: [{ k: 't', l: 'Team', v: function (r) { return U.teamName(r.t); }, f: function (r) { return U.teamChip(r.t, { b: 1 }); } },
          { k: 'space', l: 'Space', cls: 'num', v: function (r) { return r.space; }, f: function (r) { return '<span class="' + (r.space < 0 ? 'bad' : '') + '">' + U.m(r.space, 1) + '</span>'; } },
          { k: 'open', l: 'Open spots', cls: 'num', v: function (r) { return r.open; } },
          { k: 'max', l: 'Max bid', cls: 'num', v: function (r) { return r.max; }, f: function (r) { return '<b>' + U.m(r.max, 1) + '</b>'; } },
          { k: 'n', l: 'Bought', cls: 'num', v: function (r) { return r.n; }, f: function (r) { return r.n ? r.n + ' · ' + U.m(r.spent, 1) : '–'; } }]
      });
      // the fits not worked out yet are done a few players per turn (all at once froze a phone-speed CPU for most of a
      // second), then the plan and the pool are drawn. Once they're known (a sale logged, Back to the page) the page is
      // drawn at once, so the pool keeps its place, sort and search
      var need = me ? pool.filter(function (p) { return p.r && !fitKnown(me, p); }) : [], wait = U.qs('#au-plan', el), fi = 0, restore = ui.restore;
      if (!need.length) draw();
      else {
        wait.innerHTML = '<p class="muted small">Working out how each player fits your roster…</p>'; U.qs('#au-pool', el).innerHTML = '<p class="muted small">Pricing the pool…</p>';
        (function warm() {
          if (!document.body.contains(wait)) return;
          for (var e = fi + 6; fi < need.length && fi < e; fi++) fitFor(me, need[fi]);
          if (fi < need.length) return setTimeout(warm, 0);
          var was = ui.restore; ui.restore = restore;   // Back/Forward: the table comes back as it was left (ui.table)
          try { draw(); } finally { ui.restore = was; }
        })();
      }
      function draw() {
        var htd = {}, htdT = function (p) { return p.id in htd ? htd[p.id] : (htd[p.id] = E.htdTeam(p)); };   // asked several times per player
        var rows = pool.map(function (p) {
          var pr = price(p), ap = E.auctionPrice(p, 1), term = E.bandTerm(pr.mid, 1);
          return { p: p, pr: pr, term: term, val: E.auctionValue(p, 1), sur: surplusAt(p, pr.mid, term), fit: me && p.r ? fitFor(me, p) : 0, sold: st.sold[p.id], base: ap };
        });
        // plan
        if (me) {
          var myB = budgets.find(function (b) { return b.t === me; }), open = rows.filter(function (r) { return !r.sold; });
          var targets = open.filter(function (r) { return r.pr.mid <= myB.max && r.sur > 0; }).sort(function (a, b) { return (b.sur + b.fit * 3) - (a.sur + a.fit * 3); }).slice(0, 8);
          var rich = budgets.filter(function (b) { return b.t !== me; }).sort(function (a, b) { return b.max - a.max; }).slice(0, 3).map(function (b) { return b.t; });
          var pricey = open.filter(function (r) { return r.pr.mid >= 3; }), fits = pricey.map(function (r) { return r.fit; }).sort(function (a, b) { return a - b; });
          var medFit = fits.length ? fits[Math.floor(fits.length / 2)] : 0;
          var nominate = pricey.filter(function (r) { return r.fit <= medFit && targets.indexOf(r) < 0 && r.p.gm !== me && htdT(r.p) !== me; }).sort(function (a, b) { return b.pr.mid - a.pr.mid; }).slice(0, 6);
          var li = function (r, right) { return '<li>' + ui.pcell(r.p, { pos: 1, more: '~' + U.m(r.pr.mid) + ' · ' + r.term + ' yr' + (r.term > 1 ? 's' : '') }) + '<span class="u-right num small">' + right + '</span></li>'; };
          var homeAll = open.filter(function (r) { return htdT(r.p) === me; }).sort(function (a, b) { return b.val - a.val; }), home = homeAll.slice(0, 8);
          U.qs('#au-plan', el).innerHTML = '<div class="u-mt0 u-mbs stats">' + DP.statTile('Your space', U.m(myB.space, 1), myB.open + ' open spots') + DP.statTile('Your max bid', U.m(myB.max, 1), 'keeps $1M per remaining spot') + '</div>' +
            '<h3 class="small">Targets (surplus + fit, within your max bid)</h3><ul class="list-plain">' + (targets.map(function (r) { return li(r, ui.delta(r.sur, 1) + ' surplus'); }).join('') || '<li class="muted small">Nothing affordable projects a surplus.</li>') + '</ul>' +
            (home.length ? '<h3 class="small">Your hometown players (you pay ' + Math.round((1 - E.RULES.htdPct) * 100) + '% of your winning bid' + U.htdIf(1) + ')</h3><ul class="list-plain">' + home.map(function (r) { return li(r, 'you pay ' + U.m(E.htdPrice(r.pr.mid)) + U.htdQ(r.p)); }).join('') + '</ul>' + (homeAll.length > home.length ? '<p class="small muted">' + (homeAll.length - home.length) + ' more, by value: ' + homeAll.slice(8).map(function (r) { return esc(r.p.n) + ' ' + U.m(E.htdPrice(r.pr.mid)); }).join(', ') + '.</p>' : '') : '') +
            '<h3 class="small">Nominate early (pricey, little help to you)</h3><p class="small muted">Put these up first so the biggest budgets (' + rich.map(function (t) { return esc(U.teamName(t)); }).join(', ') + ') spend on them before your targets come up.</p><ul class="list-plain">' + nominate.map(function (r) { return li(r, U.m(r.pr.mid)); }).join('') + '</ul>';
        } else U.qs('#au-plan', el).innerHTML = '<p class="muted small">Choose your team for targets, max bid and nomination ideas.</p>';
        ui.table(U.qs('#au-pool', el), {
          rows: rows, sort: 'price', page: 60, csv: 'auction-' + DP.yr(1) + '-pool.csv', search: function (r) { return r.p.n + ' ' + (r.p.gm || '') + ' ' + r.p.t; },
          rowCls: function (r) { return r.sold ? 'faint' : ''; },
          filters: [{ l: 'Pos', opts: [['', 'All'], ['F', 'F'], ['D', 'D'], ['G', 'G']], fn: function (r, v) { return r.p.slot === v; } },
            { l: 'Status', opts: [['', 'All'], ['open', 'Still available'], ['sold', 'Sold']], fn: function (r, v) { return v === 'sold' ? !!r.sold : !r.sold; } }],
          cols: [{ k: 'n', l: 'Player', v: function (r) { return r.p.n; }, f: function (r) { return ui.pcell(r.p); } },
            { k: 'pos', l: 'Pos', v: function (r) { return r.p.slot; }, f: function (r) { return ui.pos(r.p); } },
            { k: 'from', l: 'From', v: function (r) { return r.p.gm || 'FA'; }, f: function (r) { return U.teamLabel(r.p.gm); } },
            { k: 'age', l: 'Age', cls: 'num', v: function (r) { return E.ageJune30(r.p, 1); }, f: function (r) { return U.fmt(E.ageJune30(r.p, 1), 1); }, title: 'Age on June 30, ' + DP.yr(1) + ', just before the auction' },
            { k: 'val', l: '3-yr value', cls: 'num', v: function (r) { return r.val; }, f: function (r) { return U.fmt(r.val, 1); }, title: 'Discounted WAR over ' + DP.sy(1) + ' to ' + DP.sy(3) },
            { k: 'price', l: 'Proj price', cls: 'num', v: function (r) { return r.pr.mid; }, f: function (r) { return '<b>' + U.m(r.pr.mid) + '</b><br><span class="faint small">' + U.m(r.pr.lo) + '–' + U.m(r.pr.hi) + '</span>'; } },
            { k: 'term', l: 'Band', cls: 'num', v: function (r) { return r.term; }, f: function (r) { return r.term + ' yr'; } },
            { k: 'htd', l: 'Hometown', v: function (r) { return htdT(r.p) || ''; }, f: function (r) { var t = htdT(r.p); return t ? '<span class="small">' + U.teamLabel(t) + ' pays ' + U.m(E.htdPrice(r.pr.mid)) + '</span>' + U.htdQ(r.p) : '<span class="faint">–</span>'; }, title: 'Team with the hometown discount (has him from the trade deadline until he becomes a free agent; before the deadline, his current team if it keeps him) and what it would pay for the projected winning bid' },
            { k: 'sur', l: 'Surplus', cls: 'num', v: function (r) { return r.sur; }, f: function (r) { return ui.delta(r.sur, 1); } },
            me ? { k: 'fit', l: 'Fit for ' + U.teamAbbr(me), cls: 'num', v: function (r) { return r.fit; }, f: function (r) { return ui.delta(r.fit, 1); }, title: 'Change in your expected ' + DP.sy(0) + ' category wins if he were in your lineup now (the lineup re-optimized every week, replacing whoever he beats out): this season\'s rates, as a guide to how he fits next season. For your own players: what your lineup would lose without him. It used to show a quick estimate on another scale (about 7 times larger).' } : null,
            { k: 'sold', l: 'Tracker', v: function (r) { return r.sold ? r.sold.price : -1; }, f: function (r) { return r.sold ? '<span class="small">' + esc(r.sold.t) + ' @ ' + U.m(r.sold.price) + '</span> <button class="btn sm ghost" data-unsell="' + esc(r.p.id) + '">undo</button>' : '<button class="btn sm" data-sell="' + esc(r.p.id) + '">Mark sold</button>'; } }]
        });
      }
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-sell]'), u = e.target.closest('[data-unsell]');
        if (!b && !u) return;
        var s = U.store.get(AKEY, null) || { sold: {} };
        if (u) { delete s.sold[u.dataset.unsell]; U.store.set(AKEY, s); DP.render(); return; }
        var p = E.byId[b.dataset.sell], team = prompt('Who won ' + p.n + '? Team code (' + E.teams.join(', ') + ')', me || '');
        if (!team) return;
        team = E.teams.find(function (t) { return t.toLowerCase() === team.trim().toLowerCase(); });
        if (!team) { U.toast('Unknown team code'); return; }
        var amt = parseFloat(prompt('Winning bid in $M for ' + p.n, E.auctionPrice(p, 1).mid.toFixed(1)));
        if (!(amt > 0)) return;
        s.sold[p.id] = { t: team, price: amt }; U.store.set(AKEY, s); DP.render();
      });
    }
  };
})();
