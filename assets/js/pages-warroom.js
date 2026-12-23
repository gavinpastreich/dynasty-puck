/* Dynasty Puck HQ - long-range tools: 2027 Auction War Room, league Mock Draft, Awards & Team Wrapped, GM trade personas. */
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
      var h = '<div class="page-head"><h1>🔨 ' + DP.yr(1) + ' Auction War Room</h1><p class="sub">Plan next summer\'s UFA auction: every team\'s projected budget and max bid, the player pool with projected prices and the contract length each price implies ($104M bands), who holds the hometown discount (10% off their winning bid), targets and nomination ideas for your team, and a live tracker to log sales during the auction (saved in this browser only).</p></div>';
      h += '<div class="controls"><label>My team ' + ui.teamSelect('au-team', me, 'Choose…') + '</label>' + (Object.keys(st.sold).length ? '<span class="badge warn">' + Object.keys(st.sold).length + ' sales logged · prices ×' + U.fmt(live, 2) + '</span> <button class="btn sm ghost" id="au-reset">Reset tracker</button>' : '') + '</div>';
      h += '<div class="stats">' + DP.statTile('League cap space', U.m(base.total, 0), DP.sy(1) + ' at $' + E.capY(1) + 'M, after modeled ELC/RFA calls') + DP.statTile('Players in the pool', pool.length, pool.filter(function (p) { return p.gm; }).length + ' coming off contracts') +
        DP.statTile('Price level vs ' + DP.yr(0), '×' + U.fmt(A.scale27 * live, 2), 'space ÷ supply, calibrated on the ' + DP.yr(0) + ' auction') + '</div>';
      h += '<div class="grid g2"><div class="card"><h2>Budgets</h2><div class="hint">Max bid = cap space minus $' + E.RULES.minSalary + 'M for every other open spot (' + rosterMax + ' active + bench).</div><div id="au-bud"></div></div>';
      h += '<div class="card"><h2>' + (me ? 'Plan for ' + esc(U.teamName(me)) : 'Your plan') + '</h2><div id="au-plan"></div></div></div>';
      h += '<div class="card" style="margin-top:14px"><h2>Player pool</h2><div class="hint">Projected price (middle half of outcomes) · band term · value over the next 3 seasons · surplus at the projected price. <b>Mark sold</b> during the auction to track budgets; prices re-adjust to money and talent left.</div><div id="au-pool"></div></div>';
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
          var li = function (r, right) { return '<li>' + ui.pos(r.p) + '<span>' + ui.pcell(r.p) + '<br><span class="small muted">~' + U.m(r.pr.mid) + ' · ' + r.term + ' yr' + (r.term > 1 ? 's' : '') + '</span></span><span class="num small" style="margin-left:auto">' + right + '</span></li>'; };
          var homeAll = open.filter(function (r) { return htdT(r.p) === me; }).sort(function (a, b) { return b.val - a.val; }), home = homeAll.slice(0, 8);
          U.qs('#au-plan', el).innerHTML = '<div class="stats" style="margin:0 0 8px">' + DP.statTile('Your space', U.m(myB.space, 1), myB.open + ' open spots') + DP.statTile('Your max bid', U.m(myB.max, 1), 'keeps $1M per remaining spot') + '</div>' +
            '<h3 class="small">🎯 Targets (surplus + fit, within your max bid)</h3><ul class="list-plain">' + (targets.map(function (r) { return li(r, ui.delta(r.sur, 1) + ' surplus'); }).join('') || '<li class="muted small">Nothing affordable projects a surplus.</li>') + '</ul>' +
            (home.length ? '<h3 class="small">🏠 Your hometown players (you pay ' + Math.round((1 - E.RULES.htdPct) * 100) + '% of your winning bid' + U.htdIf(1) + ')</h3><ul class="list-plain">' + home.map(function (r) { return li(r, 'you pay ' + U.m(E.htdPrice(r.pr.mid)) + U.htdQ(r.p)); }).join('') + '</ul>' + (homeAll.length > home.length ? '<p class="small muted">' + (homeAll.length - home.length) + ' more, by value: ' + homeAll.slice(8).map(function (r) { return esc(r.p.n) + ' ' + U.m(E.htdPrice(r.pr.mid)); }).join(', ') + '.</p>' : '') : '') +
            '<h3 class="small">📣 Nominate early (pricey, little help to you)</h3><p class="small muted">Put these up first so the biggest budgets (' + rich.map(function (t) { return esc(U.teamName(t)); }).join(', ') + ') spend on them before your targets come up.</p><ul class="list-plain">' + nominate.map(function (r) { return li(r, U.m(r.pr.mid)); }).join('') + '</ul>';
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

  // ================================================================== Awards race + Team Wrapped
  function tradeNets() { // per trade: net value by team under the model lens (a used pick = the player taken with it, U.draftee)
    var E = DP.E;
    return ((DP.league && DP.league.trades) || []).map(function (tr) {
      var net = {};
      tr.teams.forEach(function (t) { net[t] = 0; });
      tr.moves.forEach(function (m) {
        var dp, v = m.kind === 'player' ? (m.id && E.byId[m.id] ? E.dvWith(E.byId[m.id]) : 0) : m.kind === 'pick' ? (m.year > DP.E.Y0 ? E.pickValue({ year: m.year, round: m.round, orig: m.orig }) : (dp = U.draftee(m.year, m.round, m.orig)) ? E.dvWith(dp) : 0)
          : m.kind === 'cap' && tr.season === DP.meta.season ? E.assetValue({ kind: 'cap', amt: m.amt, cur: true }) : 0; // cap space from a past season is used up
        if (net[m.to] !== undefined) net[m.to] += v; if (net[m.from] !== undefined) net[m.from] -= v;
      });
      return { tr: tr, net: net };
    });
  }
  // actual category points (W + T/2) vs what the odds expected before each lock in the weeks already played: each
  // week's call as the site made it (DP.weekCall, Model Scorecard: that night's rosters and injuries, the model live
  // then), loaded with data/values.js. A week with no recorded call falls back to today's model on today's rosters
  // (E.baseline), which is what every week used until 2026-12-18: it read last October's matchups with December's
  // rosters (eighth data audit: BHHC +12.5 by that, about even by the calls made at the time). r.nNow = such weeks.
  function luck() {
    var E = DP.E, act = E.actual(); if (!act || act.odd || !act.done) return null;
    var exp = {}, nNow = 0, wk = {}; E.teams.forEach(function (t) { exp[t] = 0; });
    DP.meta.h2h.forEach(function (g) {
      if (g[0] - 1 >= act.done) return;
      var C = DP.weekCall ? DP.weekCall(g[0]) : null, c = C && C.g.filter(function (x) { return (x[0] === g[1] && x[1] === g[2]) || (x[0] === g[2] && x[1] === g[1]); })[0];
      if (c) { var mine = c[0] === g[1]; exp[g[1]] += mine ? c[4] : DP.callExB(c); exp[g[2]] += mine ? DP.callExB(c) : c[4]; return; }
      wk[g[0]] = 1;
      var pr = E.matchupProbs(E.baseline[g[1]][g[0] - 1], E.baseline[g[2]][g[0] - 1]);
      exp[g[1]] += E.sum(pr.map(function (x) { return x.w + x.t / 2; })); exp[g[2]] += E.sum(E.flipProbs(pr).map(function (x) { return x.w + x.t / 2; }));
    });
    nNow = Object.keys(wk).length;
    var out = E.teams.map(function (t) { var a = act.rec[t] || { W: 0, T: 0 }; return { t: t, act: a.W + a.T / 2, exp: exp[t], luck: a.W + a.T / 2 - exp[t] }; }).sort(function (a, b) { return b.luck - a.luck; });
    out.nNow = nNow; out.weeks = act.done;
    return out;
  }
  DP.tradeNets = tradeNets; DP.luckMeter = luck;   // for the GM Report Cards
  DP.pages.awards = {
    title: 'Awards & Wrapped',
    render: function (el, hsh) {
      // the Luck meter needs the pre-lock calls (data/values.js, loaded on demand); without them it uses today's rosters
      if (!DP.values && DP.loadValues && !el._vTried) {
        el._vTried = 1; el.innerHTML = '<p class="muted small">Loading…</p>';
        var self = this; DP.loadValues(function () { if (document.body.contains(el)) self.render(el, hsh); }); return;
      }
      var E = DP.E, me = hsh.q.team || DP.state.team, own = E.P.filter(function (p) { return p.gm && p.r; });
      var top = function (arr, f, n) { return arr.slice().sort(function (a, b) { return f(b) - f(a); }).slice(0, n || 5); };
      var li = function (p, right) { return '<li>' + ui.pos(p) + '<span>' + ui.pcell(p) + '<br><span class="small muted">' + U.teamLabel(p.gm) + '</span></span><span class="num" style="margin-left:auto">' + right + '</span></li>'; };
      var h = '<div class="page-head"><h1>🎁 Awards race & Team Wrapped</h1><p class="sub">Season awards as they stand today (projections now, real results as the season goes), plus a season-in-review card for every team. Awards are for fun; every number comes from the model or the league\'s own data.</p></div>';
      h += '<div class="grid g3">';
      h += '<div class="card"><h2>🏆 MVP race</h2><div class="hint">Most category wins above replacement over the whole season: his games played and games left, all at his projected rates from here.</div><ul class="list-plain">' + top(own, function (p) { return p.WAR; }).map(function (p) { return li(p, '<b>' + U.fmt(p.WAR, 1) + '</b> WAR'); }).join('') + '</ul></div>';
      h += '<div class="card"><h2>💸 Contract of the year</h2><div class="hint">Biggest ' + DP.sy(0) + ' surplus: market value minus salary (MNR excluded).</div><ul class="list-plain">' + top(own.filter(function (p) { return p.ct !== 'MNR'; }), function (p) { return p.surplus; }).map(function (p) { return li(p, '<b class="good">' + U.sm(p.surplus) + '</b>'); }).join('') + '</ul></div>';
      h += '<div class="card"><h2>🌟 Rookie of the year</h2><div class="hint">MNR and ELC players by WAR.</div><ul class="list-plain">' + top(own.filter(function (p) { return p.ct === 'MNR' || p.ct === 'ELC1'; }), function (p) { return p.WAR; }).map(function (p) { return li(p, '<b>' + U.fmt(p.WAR, 1) + '</b> WAR'); }).join('') + '</ul></div>';
      // this season's trades only (from July 1, the offseason it began with): the list goes back to 2025-26 (fresh-eyes test)
      var y0 = String(E.YEARS[0]).slice(0, 4) + '-07-01', tn = tradeNets().filter(function (x) { return String(x.tr.date || '') >= y0; }), best = null;
      tn.forEach(function (x) { Object.keys(x.net).forEach(function (t) { if (!best || x.net[t] > best.v) best = { t: t, v: x.net[t], tr: x.tr }; }); });
      h += '<div class="card"><h2>🤝 Trade of the year</h2><div class="hint">The biggest value win in any single ' + esc(E.YEARS[0]) + ' trade (since July 1, at today\'s dynasty values).</div>' + (best ? '<p>' + U.teamChip(best.t, { b: 1 }) + ' won the ' + esc(U.moveDate(best.tr)) + ' deal by <b>' + U.fmt(best.v, 1) + '</b> dynasty value.</p><p class="small muted">' + best.tr.moves.map(function (m) { return esc(U.fxLabel(m.label)) + ' → ' + esc(U.teamName(m.to)); }).join(' · ') + '</p><p><a href="#/history">All trades →</a></p>' : '<p class="muted">No trades yet.</p>') + '</div>';
      var adds = (DP.league.moves || []).filter(function (m) { return m.type === 'add' && E.byId[m.id] && E.byId[m.id].gm === m.to; }).map(function (m) { return E.byId[m.id]; });
      h += '<div class="card"><h2>🛒 Pickup of the year</h2><div class="hint">Players added from free agency this season (Fantrax log), by WAR.</div>' + (adds.length ? '<ul class="list-plain">' + top(adds, function (p) { return p.WAR; }).map(function (p) { return li(p, '<b>' + U.fmt(p.WAR, 1) + '</b> WAR'); }).join('') + '</ul>' : '<p class="muted small">Fills in as GMs add free agents (logged nightly from Fantrax).</p>') + '</div>';
      var L = luck();
      h += '<div class="card"><h2>🍀 Luck meter (vs projections)</h2><div class="hint">Category points so far (W + ½T) minus what the odds expected for those matchups before each lock (the <a href="#/scorecard">Model Scorecard</a>\'s calls, as made at the time' + (L && L.nNow ? '; ' + L.nNow + ' week' + (L.nNow === 1 ? '' : 's') + ' with no recorded call use today\'s rosters' : '') + '): luck plus whatever the projections missed. Not the same number as <a href="#/elo">schedule luck</a>, which compares each week\'s results with what the same numbers would earn against the average opponent.</div>' + (L ? '<ul class="list-plain">' + [L[0], L[1], L[L.length - 2], L[L.length - 1]].map(function (x, i) { return '<li><span>' + U.teamChip(x.t, { b: 1 }) + '<br><span class="small muted">' + U.fmt(x.act, 1) + ' category points vs ' + U.fmt(x.exp, 1) + ' expected</span></span><span class="num ' + (x.luck >= 0 ? 'good' : 'bad') + '" style="margin-left:auto">' + U.sgn(x.luck, 1) + (i < 2 ? ' 🍀' : ' 🌧️') + '</span></li>'; }).join('') + '</ul>' : '<p class="muted small">Starts after week 1.</p>') + '</div>';
      h += '</div>';
      h += '<div class="card" style="margin-top:14px"><h2>🎁 Team Wrapped</h2><div class="controls"><label>Team ' + ui.teamSelect('aw-team', me, 'Choose a team…') + '</label></div><div id="aw-wrap"></div></div>';
      el.innerHTML = h;
      U.qs('#aw-team', el).addEventListener('change', function (e) { DP.go('awards', null, { team: e.target.value }); });
      if (me) U.qs('#aw-wrap', el).innerHTML = wrapped(me, tn, L);
    }
  };
  function wrapped(t, tn, L) {
    var E = DP.E, ros = E.rosters[t], TS = DP.teamSummary(), s = TS[t], act = E.actual();
    var mvp = ros.filter(function (p) { return p.r; }).sort(function (a, b) { return b.WAR - a.WAR; })[0];
    var bargain = ros.filter(function (p) { return p.r && p.ct !== 'MNR'; }).sort(function (a, b) { return b.surplus - a.surplus; })[0];
    var prospect = ros.filter(function (p) { return p.ct === 'MNR' && E.graduation(p).status !== 'graduated'; }).sort(function (a, b) { return b.DV - a.DV; })[0];   // past the GP line: no longer a prospect
    var myTrades = tn.filter(function (x) { return x.net[t] !== undefined; }), net = E.sum(myTrades.map(function (x) { return x.net[t]; }));
    var mv = (DP.league.moves || []).filter(function (m) { return m.to === t || m.from === t; });
    var gs = ros.filter(function (p) { return p.ct === 'MNR'; }).map(function (p) { return E.graduation(p); });
    var gDone = gs.filter(function (g) { return g.status === 'graduated'; }).length, gProj = gs.filter(function (g) { return g.status !== 'graduated' && g.week !== null; }).length;
    var nTr = mv.filter(function (m) { return m.type !== 'add' && m.type !== 'drop'; }).length;   // move / pick / cap: a trade's pieces
    var lk = L ? L.find(function (x) { return x.t === t; }) : null;
    var real = act && !act.odd && act.rec[t];
    var recV = real ? act.rec[t].W + '-' + act.rec[t].L + '-' + act.rec[t].T : U.wlt(s.exp);
    var tile = function (l, v, d) { return DP.statTile(l, v, d); };
    // this season's category ranks (per-week averages, E.history) once a week is final; the projection before that
    var H = E.history(), realR = H.nReg > 0 && H.rankT[t], strengths = E.CATS.map(function (c, i) { return [c.l, realR ? H.rankT[t][i] : s.rank[i]]; }).sort(function (a, b) { return a[1] - b[1]; });
    return '<div class="stats">' + tile('Category record', recV, real ? 'so far (Fantrax)' : 'projected for the season') + tile('Dynasty power', '#' + s.prank, 'now + dynasty + prospects') +
      tile('MVP', mvp ? esc(mvp.n) : '–', mvp ? U.fmt(mvp.WAR, 1) + ' WAR' : '') + tile('Best bargain', bargain ? esc(bargain.n) : '–', bargain ? U.sm(bargain.surplus) + ' surplus' : '') +
      tile('Top prospect', prospect ? esc(prospect.n) : '–', prospect ? 'DV ' + U.fmt(prospect.DV, 1) : '') + tile('Trades', myTrades.length, myTrades.length ? 'net ' + U.sgn(net, 1) + ' value' : 'none yet') +
      tile('Roster moves', mv.length, 'adds, drops and traded pieces' + (nTr ? ' (' + nTr + ' in trades)' : '')) + tile('Graduations', gDone + gProj, gDone + ' past the line, ' + gProj + ' projected to reach it') +
      tile('Cap used', U.m(s.pay, 1), U.m(s.space, 1) + ' left') + (lk ? tile('Luck vs projections', U.sgn(lk.luck, 1), 'cat points vs expected') : '') + '</div>' +
      '<p class="small">' + (realR ? 'This season\'s best categories (rank on per-week averages, ' + H.nReg + ' week' + (H.nReg === 1 ? '' : 's') + ')' : 'Projected best categories') + ': <b>' + strengths.slice(0, 3).map(function (x) { return esc(x[0]) + ' (' + U.ord(x[1]) + ')'; }).join(', ') + '</b> · needs work: ' + strengths.slice(-3).reverse().map(function (x) { return esc(x[0]) + ' (' + U.ord(x[1]) + ')'; }).join(', ') + '.</p>' +
      '<p class="small muted">Share it: <a href="' + U.hash('awards', null, { team: t }) + '">link to this card</a>. At season\'s end this becomes the final recap.</p>';
  }
})();
