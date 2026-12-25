/* Dynasty Puck HQ - the "Auction plan" tab of the Offseason Planner (pages-planner.js; it was a page of its own, the
   Auction War Room, until December 2026): every team's budget and max bid for next summer's auction, the player pool with
   projected prices, and targets and nominations for one team, whose own space and players follow the calls it picked on the
   roster planner. A target goes on the private plan the auction room shows (DP.myPlan); the sales are kept by the room. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};

  function surplusAt(p, price, term) { // discounted market value minus price over the band term, starting 2027-28
    var E = DP.E, v = 0, mn = E.RULES.minSalary;
    for (var k = 0; k < term; k++) { var y = Math.min(6, 1 + k); v += Math.pow(E.DISCOUNT, k) * (mn + Math.max(0, p.yWar[y]) * E.dpwY(y) - price); }
    return v;
  }
  // each pool player's fit for your team (E.gain: the whole rest of the season re-optimised with him added) is kept for
  // the same data, team and open weeks, so coming back to the page doesn't work them all out again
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
  function auctionPool(paths) {
    var E = DP.E;
    return E.P.filter(function (p) {
      if (p.gm) { var s = paths[p.id] ? paths[p.id].status : p.yStatus; return s && s[1] === 'UFA'; }
      return p.r && E.auctionValue(p, 1) > 1;
    });
  }
  DP.auctionPlan = function (el, me) {
    var E = DP.E, A = E.auction, paths = me ? DP.planPaths(me) : {}, pool = auctionPool(paths), base = E.leagueSpace(1), M = me ? DP.auctionMoney(me) : null, MP = me ? DP.myPlan : null;
    var none = !!A.none, by = A.y || E.Y0;   // none: no price level yet (engine.js calibrateAuction); by: the auction the prices go by
    var price = function (p) { var ap = E.auctionPrice(p, 1); return none ? { mid: 0 } : { mid: Math.max(1, ap.mid), lo: Math.max(1, ap.lo), hi: Math.max(1, ap.hi) }; };
    var count27 = function (t) { return E.rosters[t].filter(function (p) { return typeof p.yCost[1] === 'number' && p.yStatus[1] !== 'MNR'; }).length; };
    var rosterMax = E.rosterLimit();
    var budgets = E.teams.map(function (t) {
      if (t === me) return { t: t, space: M.space / 100, open: Math.max(0, M.open), max: M.most / 100 };   // with its own calls
      var space = base.byTeam[t], open = Math.max(0, rosterMax - count27(t));
      return { t: t, space: space, open: open, max: Math.max(0, space - Math.max(0, open - 1) * E.RULES.minSalary) };
    });
    var h = me ? DP.auctionTiles(me, M) + '<div class="card"><h2>Plan for ' + esc(U.teamName(me)) + '</h2><div id="au-mine"></div><div id="au-plan"></div></div>' : '<div class="callout">Choose your team for targets, the most you can bid and who to put up first.</div>';
    h += '<h2 class="sec u-mt">The auction as it looks today</h2><div class="stats">' + DP.statTile('League cap space', U.m(base.total, 0), DP.sy(1) + ' at $' + E.capY(1) + 'M, after modeled ELC/RFA calls') + DP.statTile('Players in the pool', pool.length, pool.filter(function (p) { return p.gm; }).length + ' coming off contracts') +
      DP.statTile('Price level' + (none ? '' : ' vs ' + by), none ? '–' : '×' + U.fmt(A.scale27, 2), none ? 'no price estimates yet' : 'space ÷ supply, calibrated on the ' + by + ' auction') + '</div>';
    h += '<div class="card" data-fold="What each team can spend and its max bid"><h2>Budgets</h2><div class="hint">Max bid = cap space minus $' + E.RULES.minSalary + 'M for every other open spot (' + rosterMax + ' active + bench). ' + (me && Object.keys(paths).length ? 'Yours follows your calls on the roster planner; the others are' : 'Each team is') + ' at the site\'s picks.</div><div id="au-bud"></div></div>';
    h += '<div class="u-mt card" data-fold="' + pool.length + ' players' + (none ? ' and their value' : ': projected price, contract length and value') + '"><h2>Player pool</h2><div class="hint">Everyone whose rights end ' + (E.seasonOver() ? 'this' : 'next') + ' summer, and the unowned players worth more than ' + U.rule('min') + '. ' + (none ? 'With their value over the next 3 seasons.' : 'Projected price (middle half of outcomes) · contract length that price buys · value over the next 3 seasons · surplus at the projected price.') + ' The hometown team pays ' + Math.round((1 - E.RULES.htdPct) * 100) + '% of its winning bid. ' + esc(E.auctionOff()) + '</div><div id="ap-pool"></div></div>';
    h += '<div class="u-mt grid g2"><details class="card fold"><summary><h2>What a bid buys: contract lengths</h2></summary><div class="hint">The winning bid sets the length of the contract (' + DP.yr(0) + ' and ' + DP.yr(1) + ' auctions).</div>' + DP.bandsTable(1) + '</details><details class="card fold"><summary><h2>How the prices are worked out</h2></summary>' + DP.priceNote() + '</details></div>';
    el.innerHTML = h;
    ui.table(U.qs('#au-bud', el), {
      rows: budgets, sort: 'max', rowCls: function (r) { return r.t === me ? 'mine' : ''; },
      cols: [{ k: 't', l: 'Team', v: function (r) { return U.teamName(r.t); }, f: function (r) { return U.teamChip(r.t, { b: 1 }); } },
        { k: 'space', l: 'Space', cls: 'num', v: function (r) { return r.space; }, f: function (r) { return '<span class="' + (r.space < 0 ? 'bad' : '') + '">' + U.m(r.space) + '</span>'; } },
        { k: 'open', l: 'Open spots', cls: 'num', v: function (r) { return r.open; } },
        { k: 'max', ph: 1, l: 'Max bid', cls: 'num', v: function (r) { return r.max; }, f: function (r) { return '<b>' + U.m(r.max) + '</b>'; } }]
    });
    // the fits not worked out yet are done a few players per turn (all at once froze a phone-speed CPU for most of a
    // second), then the plan and the pool are drawn. Once they're known (Back to the page) the page is
    // drawn at once, so the pool keeps its place, sort and search
    var need = me ? pool.filter(function (p) { return p.r && !fitKnown(me, p); }) : [], wait = U.qs('#ap-pool', el), fi = 0, restore = ui.restore;
    if (!need.length) draw();
    else {
      U.qs('#au-plan', el).innerHTML = '<p class="muted small" style="min-height:900px">Working out how each player fits your roster…</p>';   // about as tall as the lists to come, so the cards below stay put
      wait.innerHTML = '<p class="muted small">Pricing the pool…</p>';
      (function warm() {
        if (!document.body.contains(wait)) return;
        for (var e = fi + 6; fi < need.length && fi < e; fi++) fitFor(me, need[fi]);
        if (fi < need.length) return setTimeout(warm, 0);
        var was = ui.restore; ui.restore = restore;   // Back/Forward: the table comes back as it was left (ui.table)
        try { draw(); } finally { ui.restore = was; }
      })();
    }
    // the targets already on the plan, drawn again on their own when one goes on or off
    function mine() {
      var box = U.qs('#au-mine', el); if (!box || !document.body.contains(box)) return false;
      var x = MP.of(me), F = window.DPA.fmtM, L = x.all.filter(function (r) { return !r.over; });
      box.innerHTML = '<h3 class="small">' + (!DP.state.team || DP.state.team === me ? 'Your targets' : 'Targets') + '</h3>' + (L.length ? '<ol class="list-plain pl-tg">' + L.map(function (r) { var p = E.byId[r.id]; return '<li>' + (p ? ui.pcell(p, { pos: 1, more: [r.t ? 'target ' + F(r.t) : '', r.s ? 'stop ' + F(r.s) : ''].filter(Boolean).join(', ') || 'no price yet' }) : esc(r.n)) + '<span class="u-right">' + MP.btn(r.id, me) + '</span></li>'; }).join('') + '</ol><p class="small"><b class="' + (x.left < 0 ? 'bad' : '') + '">' + F(x.cost) + '</b> of ' + F(Math.max(0, x.money)) + ' at your prices (the minimum bid where you typed none)' + (x.left < 0 ? ': ' + F(-x.left) + ' over' : x.more < 0 ? ': ' + (-x.more) + ' more than your open spots' : ', leaving ' + F(x.left) + ' for ' + x.more + ' more spot' + (x.more === 1 ? '' : 's')) + '. <a href="' + MP.href(me) + '">Prices, order and budgets on My plan</a></p>' :
        '<p class="small muted">Nobody yet. ＋ Plan puts a player on your private plan, for your own target price and a price to stop at.' + (DP.auctionQuiet() ? '' : ' The auction room shows it on the night.') + '</p>');
    }
    if (MP) { mine(); MP.watch(mine); }
    function draw() {
      var htd = {}, htdT = function (p) { return p.id in htd ? htd[p.id] : (htd[p.id] = E.htdTeam(p)); };   // asked several times per player
      var rows = pool.map(function (p) {
        var pr = price(p), term = none ? 0 : E.bandTerm(pr.mid, 1);
        return { p: p, pr: pr, term: term, val: E.auctionValue(p, 1), sur: none ? 0 : surplusAt(p, pr.mid, term), fit: me && p.r ? fitFor(me, p) : 0 };
      });
      // why his rights end: too old for RFA rights, the model would let him go, or a deal that ends in the auction
      var why = function (p) {
        if (paths[p.id]) return ['let go', 'Let go in the calls picked on the roster planner'];
        var d = E.nextDecision(p); if (d && d.y === 1) return d.why === 'age' ? [U.rule('age') + '+', U.rule('age') + ' or older on June 30: no RFA rights'] : ['let go', 'The model would let him go at the re-sign prices: his team may keep him'];
        return ['deal ends', p.ct === 'FA' ? 'An FA contract ends in the auction' : 'No RFA rights at any age on this deal (the contract sheet)'];
      };
      // plan
      if (me && none) U.qs('#au-plan', el).innerHTML = '<p class="small muted">Who fits at the right price, what your hometown players would cost and who to put up early need price estimates. ' + esc(E.auctionOff()) + '</p>';
      else if (me) {
        var myB = budgets.find(function (b) { return b.t === me; }), open = rows;
        var on = {}; if (MP) MP.of(me).all.forEach(function (x) { on[x.id] = 1; });   // (on the plan already: in the list above)
        var targets = open.filter(function (r) { return !on[r.p.id] && r.pr.mid <= myB.max && r.sur > 0; }).sort(function (a, b) { return (b.sur + b.fit * 3) - (a.sur + a.fit * 3); }).slice(0, 8);
        var rich = budgets.filter(function (b) { return b.t !== me; }).sort(function (a, b) { return b.max - a.max; }).slice(0, 3).map(function (b) { return b.t; });
        var pricey = open.filter(function (r) { return r.pr.mid >= 3; }), fits = pricey.map(function (r) { return r.fit; }).sort(function (a, b) { return a - b; });
        var medFit = fits.length ? fits[Math.floor(fits.length / 2)] : 0;
        var nominate = pricey.filter(function (r) { return r.fit <= medFit && !on[r.p.id] && targets.indexOf(r) < 0 && r.p.gm !== me && htdT(r.p) !== me; }).sort(function (a, b) { return b.pr.mid - a.pr.mid; }).slice(0, 6);
        var li = function (r, right, no) { return '<li>' + ui.pcell(r.p, { pos: 1, more: '~' + U.m(r.pr.mid) + ' · ' + r.term + ' yr' + (r.term > 1 ? 's' : '') }) + '<span class="u-right num small" style="text-align:right">' + right + '</span>' + (MP && !no ? MP.btn(r.p.id, me) : '') + '</li>'; };
        var homeAll = open.filter(function (r) { return !on[r.p.id] && htdT(r.p) === me; }).sort(function (a, b) { return b.val - a.val; }), home = homeAll.slice(0, 8);
        U.qs('#au-plan', el).innerHTML =
          '<h3 class="small u-mt">Who fits (good value, a fit for your lineup, within your max bid)</h3><ul class="list-plain twow">' + (targets.map(function (r) { return li(r, ui.delta(r.sur, 1) + ' surplus'); }).join('') || '<li class="muted small">Nothing affordable projects a surplus.</li>') + '</ul>' +
          (home.length ? '<h3 class="small u-mt">Your hometown players (you pay ' + Math.round((1 - E.RULES.htdPct) * 100) + '% of your winning bid' + U.htdIf(1) + ')</h3><ul class="list-plain twow">' + home.map(function (r) { return li(r, 'you pay<br><b>' + U.m(E.htdPrice(r.pr.mid)) + '</b>' + U.htdQ(r.p)); }).join('') + '</ul>' + (homeAll.length > home.length ? '<p class="small muted">' + (homeAll.length - home.length) + ' more, by value: ' + homeAll.slice(8).map(function (r) { return esc(r.p.n) + ' ' + U.m(E.htdPrice(r.pr.mid)); }).join(', ') + '.</p>' : '') : '') +
          '<details class="fold-in"><summary class="small"><b>Who to put up early</b> (pricey, little help to you)</summary><p class="small muted">Put these up first so the biggest budgets (' + rich.map(function (t) { return esc(U.teamName(t)); }).join(', ') + ') spend on them before your targets come up.</p><ul class="list-plain twow">' + nominate.map(function (r) { return li(r, U.m(r.pr.mid), 1); }).join('') + '</ul></details>';
      }
      ui.table(U.qs('#ap-pool', el), {
        rows: rows, sort: none ? 'val' : 'price', page: 60, csv: 'auction-' + DP.yr(1) + '-pool.csv', search: function (r) { return r.p.n + ' ' + (r.p.gm || '') + ' ' + r.p.t; },
        rowCls: function (r) { return r.p.gm && r.p.gm === me ? 'mine' : ''; },
        filters: [{ l: 'Pos', opts: [['', 'All'], ['F', 'F'], ['D', 'D'], ['G', 'G']], fn: function (r, v) { return r.p.slot === v; } },
          { l: 'From', opts: [['', 'All'], ['mine', 'My team'], ['own', 'Any team'], ['fa', 'Unowned now']], fn: function (r, v) { return v === 'mine' ? r.p.gm === me : v === 'own' ? !!r.p.gm : !r.p.gm; } }],
        cols: [{ k: 'n', l: 'Player', v: function (r) { return r.p.n; }, f: function (r) { return ui.pcell(r.p); } },
          { k: 'pos', l: 'Pos', v: function (r) { return r.p.slot; }, f: function (r) { return ui.pos(r.p); } },
          { k: 'from', l: 'From', v: function (r) { return r.p.gm || 'FA'; }, f: function (r) { return U.teamLabel(r.p.gm) + (r.p.gm ? '<br><span class="faint small nw" title="' + why(r.p)[1] + '">' + why(r.p)[0] + '</span>' : ''); } },
          { k: 'age', l: 'Age', cls: 'num', v: function (r) { return E.ageJune30(r.p, 1); }, f: function (r) { return U.fmt(E.ageJune30(r.p, 1), 1); }, title: 'Age on June 30, ' + DP.yr(1) + ', just before the auction' },
          { k: 'val', l: '3-yr value', cls: 'num', v: function (r) { return r.val; }, f: function (r) { return U.fmt(r.val, 1); }, title: 'Discounted WAR over ' + DP.sy(1) + ' to ' + DP.sy(3) },
          { k: 'price', ph: 1, l: 'Proj price', cls: 'num', v: function (r) { return none ? null : r.pr.mid; }, f: function (r) { return none ? '–' : '<b>' + U.m(r.pr.mid) + '</b><br><span class="faint small nw">' + U.m(r.pr.lo).replace('M', '') + '–' + U.m(r.pr.hi).slice(1) + '</span>'; } },
          { k: 'term', l: 'Band', cls: 'num', v: function (r) { return none ? null : r.term; }, f: function (r) { return none ? '–' : r.term + ' yr'; } },
          { k: 'htd', l: 'Hometown', v: function (r) { return htdT(r.p) || ''; }, f: function (r) { var t = htdT(r.p); return t ? '<span class="small">' + U.teamLabel(t) + (none ? '' : ' pays ' + U.m(E.htdPrice(r.pr.mid))) + '</span>' + U.htdQ(r.p) : '<span class="faint">–</span>'; }, title: 'Team with the hometown discount (has him from the trade deadline until he becomes a free agent; before the deadline, his current team if it keeps him) and what it would pay for the projected winning bid' },
          { k: 'sur', l: 'Surplus', cls: 'num', v: function (r) { return none ? null : r.sur; }, f: function (r) { return none ? '–' : ui.delta(r.sur, 1); } },
          MP ? { k: 'plan', ph: 1, l: 'Plan', v: null, f: function (r) { return MP.btn(r.p.id, me); } } : null,
          me ? { k: 'fit', l: 'Fit for ' + U.teamAbbr(me), cls: 'num', v: function (r) { return r.fit; }, f: function (r) { return ui.delta(r.fit, 1); }, title: 'Change in your expected ' + DP.sy(0) + ' category wins if he were in your lineup now (the lineup re-optimized every week, replacing whoever he beats out): this season\'s rates, as a guide to how he fits next season. For your own players: what your lineup would lose without him.' } : null]
      });
    }
  };
})();
