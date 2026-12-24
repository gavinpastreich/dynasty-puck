/* Dynasty Puck HQ - Market Check: put away (docs/wip/staging-pages.md), not loaded. The page as it was: our categories against Fantrax average draft position. DP.marketData and the line on player pages are in pages-market.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, C = DP.C;
  DP.pages = DP.pages || {};
  var BIG = 30;
  var why = function (r, dir) {
    var L = dir > 0 ? r.up : r.dn; if (!L.length) return '<span class="faint">–</span>';
    return L.map(function (x) { return '<span class="' + (x.z > 0 ? 'good' : 'bad') + '">' + esc(x.l) + '</span>'; }).join(' · ');
  };

  DP.pages.adp = {
    title: 'Market Check',
    render: function (el, hsh) {
      var E = DP.E, me = DP.state.team, q = hsh.q, D = DP.marketData();
      var h = '<div class="page-head"><h1>' + ui.icon('adp') + 'Market Check</h1><p class="sub">Our 15 categories against the Fantrax market. Fantrax publishes the average draft position (ADP) of every player across its NHL drafts; most of those leagues score differently from ours. Players our categories like more than the typical drafter are the ones other managers may undervalue, and the reverse. A market signal from Fantrax, next to our model, not part of it. Planning the ' + DP.yr(1) + ' auction? Prices, budgets and the pool are in the <a href="#/auction">Auction War Room</a>.</p></div>';
      if (!D.n) { el.innerHTML = h + '<div class="callout">The Fantrax ADP arrives with the next nightly update.</div>'; return; }
      var R = D.rows;
      var list = function (rows, dir) {
        return rows.length ? '<ol class="list-plain uslist">' + rows.map(function (r) {
          return '<li class="' + (r.p.gm && r.p.gm === me ? 'mine' : '') + '"><span class="us-p">' + ui.pcell(r.p, { pos: 1 }) + '</span><span class="us-o small">' + ui.owner(r.p) + '</span><span class="us-v num"><b class="' + (dir > 0 ? 'good' : 'bad') + '">' + (dir > 0 ? '+' : '−') + Math.abs(r.gap) + '</b> <span class="faint small">#' + r.aR + ' → #' + r.wR + '</span><span class="mk-why small">' + (dir < 0 && r.dn.length ? 'weak in ' : '') + why(r, dir) + '</span></span></li>';
        }).join('') + '</ol>' : '<p class="small muted">Nobody yet.</p>';
      };
      // players out now (injury list or holdout) have a projection cut for the time they miss: not a category difference
      var out = function (r) { return r.p.inj && (/OUT|IR|Injured/i.test(r.p.inj[0]) || r.p.inj[4]); }, nOut = R.filter(out).length;
      var ours = R.filter(function (r) { return !out(r) && r.gap >= BIG && r.wR <= 150; }).sort(function (a, b) { return b.gap - a.gap; }).slice(0, 12);
      var theirs = R.filter(function (r) { return !out(r) && r.gap <= -BIG && r.aR <= 150; }).sort(function (a, b) { return a.gap - b.gap; }).slice(0, 12);
      h += '<div class="grid g2"><div class="card"><h3>Our categories like more</h3><div class="hint">In our top 150 and ranked ' + BIG + '+ places higher by our categories than by Fantrax drafters. Their best categories against the drafted pool are listed.</div>' + list(ours, 1) + '</div>' +
        '<div class="card"><h3>Fantrax drafters like more</h3><div class="hint">In the Fantrax top 150 and ranked ' + BIG + '+ places lower by our categories. Their weakest categories against the drafted pool are listed.</div>' + list(theirs, -1) + '</div></div>' +
        (nOut ? '<p class="small muted">' + nOut + ' drafted player' + (nOut === 1 ? ' is' : 's are') + ' out right now (injury list or holdout) and left out of these two lists: their projection is cut for the games they miss, which is not a category difference. They are in the table with their OUT badge.</p>' : '');
      el.innerHTML = h + '<div id="mk-t" class="u-mt"></div><p class="small muted">Fantrax rank = place by ADP among the ' + D.n + ' players drafted on average before pick 280 (later than that is rarely or never drafted, so not ranked). Our rank = place by projected ' + DP.sy(0) + ' WAR in our categories within the same players. Gap = Fantrax rank − our rank. ADP comes from drafts made before the season (one season, redraft); our rank uses the current projection, so part of a gap is the season so far. Dynasty value (age, contract, future seasons) is in its own column.</p>';
      ui.table(U.qs('#mk-t', el), {
        rows: R, sort: q.sort || 'gap', csv: 'market-check.csv', search: function (r) { return r.p.n + ' ' + (r.p.nt || '') + ' ' + (r.p.gm || ''); },
        rowCls: function (r) { return r.p.gm && r.p.gm === me ? 'mine' : ''; },
        filters: [{ l: 'Owner', opts: [['', 'Everyone'], ['mine', 'My team'], ['owned', 'Owned'], ['fa', 'Free agents']], def: q.owner || '', fn: function (r, v) { return v === 'mine' ? r.p.gm === me : v === 'owned' ? !!r.p.gm : !r.p.gm; } },
          { l: 'Position', opts: [['', 'All'], ['F', 'Forwards'], ['D', 'Defense'], ['G', 'Goalies']], fn: function (r, v) { return v === 'G' ? r.p.G : v === 'D' ? r.p.pos === 'D' : !r.p.G && r.p.pos !== 'D'; } }],
        cols: [
          { k: 'n', l: 'Player', v: function (r) { return r.p.n; }, f: function (r) { return ui.pcell(r.p, { pos: 1 }); } },
          { k: 'own', l: 'Owner', v: function (r) { return r.p.gm || 'zz'; }, f: function (r) { return ui.owner(r.p); }, asc: true },
          { k: 'adp', l: 'ADP', cls: 'num', v: function (r) { return r.adp; }, f: function (r) { return U.fmt(r.adp, 1); }, asc: true, title: 'Fantrax average draft position' },
          { k: 'aR', l: 'Fantrax #', cls: 'num', v: function (r) { return r.aR; }, asc: true },
          { k: 'wR', l: 'Our #', cls: 'num', v: function (r) { return r.wR; }, asc: true, title: 'Rank by projected ' + DP.sy(0) + ' WAR in our categories, within the drafted players' },
          { k: 'gap', l: 'Gap', cls: 'num', v: function (r) { return r.gap; }, f: function (r) { return r.gap ? '<span class="' + (r.gap >= BIG ? 'good' : r.gap <= -BIG ? 'bad' : 'muted') + '">' + (r.gap > 0 ? '+' : '−') + Math.abs(r.gap) + '</span>' : '<span class="faint">0</span>'; }, title: 'Fantrax rank minus our rank: positive = our categories like him more' },
          { k: 'war', l: 'WAR', cls: 'num', v: function (r) { return r.p.WAR; }, f: function (r) { return U.fmt(r.p.WAR, 1); } },
          { k: 'why', l: 'Stands out in', v: null, f: function (r) { return r.gap < 0 && r.dn.length ? '<span class="small">weak in ' + why(r, -1) + '</span>' : '<span class="small">' + why(r, 1) + '</span>'; } },
          { k: 'dv', l: 'Dynasty', cls: 'num', v: function (r) { return r.p.DV; }, f: function (r) { return U.fmt(r.p.DV, 1); } }
        ]
      });
    }
  };
})();
