/* Dynasty Puck HQ - Contracts & Cap, 2027 Offseason Planner. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, C = DP.C;
  DP.pages = DP.pages || {};

  function lastYear(p) { var i = p.cy.map(function (x) { return typeof x === 'number'; }).lastIndexOf(true); return i; }
  function nextStatus(p) { var i = lastYear(p); return i >= 0 && i < 6 ? p.cy[i + 1] : null; }
  var KIND = { elcUp: 'ELC up', rfaInit: 'RFA (auction formula)', rfa: 'RFA (post-ELC)' };
  DP.KIND = KIND;
  // what happens when a player's current deal ends, per league rules + the model's choice
  DP.nextLabel = function (p) {
    var d = DP.E.nextDecision(p);
    if (d && d.why === 'age') return { t: 'UFA (27+)', cls: 'bad', d: d };
    if (d) return { t: KIND[d.kind] || 'RFA', cls: 'warn', d: d };
    var i = lastYear(p);
    return i >= 0 && i < 6 && p.yStatus && p.yStatus[i + 1] === 'UFA' ? { t: 'UFA', cls: 'bad' } : { t: '', cls: '' };
  };
  DP.decisionHtml = function (p, opts) {
    var E = DP.E; if (!p.gm || !p.yDec) return '';
    var d = E.nextDecision(p), h = '', yr = function (y) { return 'summer ' + (E.Y0 + y); };
    // an MNR player's ELC signing comes first (it isn't an option menu, so it isn't in p.yDec)
    var gi = p.ct === 'MNR' && p.yStatus ? p.yStatus.indexOf('ELC') : -1;
    var gst = gi > 0 ? E.graduation(p) : null;
    var grad = gi > 0 && (!d || gi < d.y) ? '<div class="callout small">First, ' + esc(yr(gi)) + ': ' + (gst && gst.status === 'graduated' ? 'already past ' + gst.thr + ' career NHL games (the MNR graduation line; he has ' + gst.cgp + '),' : 'projected to have passed ' + (p.G ? E.RULES.gradGoalie : E.RULES.gradSkater) + ' career NHL games (the MNR graduation line) by then,') + ' so the $1.5M ELC (1 or 2 years) gets signed, or the player is dropped. <a href="#/offseason">Offseason Planner →</a></div>' : '';
    h += grad;
    if (!d) {
      var i = p.yStatus.indexOf('UFA');
      if (i < 0) return h;
      var ap1 = i === 1 ? E.auctionPrice(p, 1) : null;
      return h + '<div class="callout small">Contract ends after ' + E.YEARS[i - 1] + ': goes back to the UFA auction in ' + yr(i) + '.' + (ap1 ? ' Projected auction price ~<b>' + U.m(ap1.mid) + '</b> (' + 'half the time ' + U.m(ap1.lo) + '–' + U.m(ap1.hi) + '; a ' + ap1.term + '-year band)' + (E.htdTeam(p) ? '; ' + esc(U.teamName(E.htdTeam(p))) + ' would pay ' + U.m(E.htdPrice(ap1.mid)) + ' with the hometown discount' + U.htdIf() + U.htdQ(p) : '') + '.' : '') + '</div>';
    }
    h += '<div class="u-mt card"><h3>Next contract decision · ' + esc(yr(d.y)) + '</h3>';
    if (d.why === 'age') {
      h += '<p class="small">Turns 27 before June 30, ' + (E.Y0 + d.y) + ', so there are no RFA rights: he goes to the UFA auction.</p>';
    } else {
      h += '<div class="hint">' + (d.kind === 'elcUp' ? 'ELC expires. League options: 2y $2.5M, 3y $4.0M, 4y $5.5M, 5y $7.0M, 6y $9.0M, one more ELC year at $1.75M (then UFA), or release.'
        : d.kind === 'rfa' ? 'RFA contract is up and he is under 27 on June 30: re-sign 2-6 years at 1.5x (2-4 yrs) or 1.75x (5-6 yrs) of the base; the base can\'t drop. Other teams can make offer sheets (offers or trade packages for his rights; no set compensation).'
          : 'RFA from an auction contract (BID or an RFA1 signed off one), priced with the league sheet formula: premium × current salary + add-on by length (this past summer\'s +$1M version).') + ' Surplus = projected market value − AAV over the term, discounted.</div>';
      // phones: the model's pick and the next-best options by surplus, the rest behind "Show all"
      var top = d.opts.slice().sort(function (a, b) { return b.v - a.v; }).slice(0, 3);
      h += '<div class="tbl-wrap"><table class="t"><thead><tr><th>Option</th><th class="num">AAV</th><th class="num">Total</th><th class="num">Surplus</th></tr></thead><tbody>' + d.opts.map(function (o) {
        var on = d.pick && d.pick === o, keep = !d.pick || on || top.indexOf(o) >= 0;
        return '<tr class="' + (on ? 'mine' : '') + (keep ? '' : ' xrowm') + '"><td>' + esc(o.label) + (on ? ' <span class="badge good">model pick</span>' : '') + '</td><td class="num">' + U.m(o.price) + '</td><td class="num">' + U.m(o.price * o.L, 1) + '</td><td class="num">' + ui.delta(o.v, 1) + '</td></tr>';
      }).join('') + '</tbody></table></div>' + (d.pick && d.opts.length > 3 ? ui.xmore(d.opts.length, 3, 'options') : '');
      if (!d.pick) h += '<p class="small bad">No option projects positive surplus: the model lets him walk.</p>';
    }
    var ap = d.y === 1 ? E.auctionPrice(p, 1) : null;
    if (ap) h += '<p class="small muted">If he reaches the ' + DP.yr(1) + ' UFA auction instead: ~<b>' + U.m(ap.mid) + '</b> (middle half of outcomes ' + U.m(ap.lo) + '–' + U.m(ap.hi) + ', a ' + ap.term + '-year band)' + (E.htdTeam(p) ? '; ' + esc(U.teamName(E.htdTeam(p))) + ' would pay ' + U.m(E.htdPrice(ap.mid)) + ' with the hometown discount' + U.htdIf() + U.htdQ(p) : '') + '.</p>';
    return h + '</div>';
  };
  function bandsTable(y) {
    var E = DP.E, b = E.bands(y);
    return '<div class="tbl-wrap"><table class="t"><thead><tr><th>Winning bid</th><th class="num">Term</th></tr></thead><tbody>' + b.map(function (r) {
      return '<tr><td>' + U.m(r[0]) + (r[1] === null ? '+' : ' – ' + U.m(r[1])) + '</td><td class="num">' + r[2] + ' yr' + (r[2] > 1 ? 's' : '') + '</td></tr>';
    }).join('') + '</tbody></table></div>';
  }
  DP.bandsTable = bandsTable;

  // ------------------------------------------------------------ Contracts & Cap
  DP.pages.cap = {
    title: 'Contracts & Cap',
    render: function (el, hsh) {
      var E = DP.E, me = DP.state.team, t = hsh.q.team || me || E.teams[0];
      var h = '<div class="page-head"><h1>' + ui.icon('cap') + 'Contracts & Cap</h1><p class="sub">Cap by season: ' + E.YEARS.slice(0, 4).map(function (y, i) { return y + ' <b>$' + E.capY(i) + 'M</b>'; }).join(' · ') + ' (' + esc(DP.meta.capNote || '') + ') ' + DP.sy(0) + ' salaries from Fantrax; later seasons from the contract sheet. Contract types: BID, RFA1, ELC1 ($1.5M), MNR ($0), FA. Dropped contracts leave 50% dead cap for each remaining year.</p></div>';
      var V = ui.views([['cap', 'Cap space'], ['summer', 'Next summer'], ['tools', 'Calculators & dead cap']], hsh.q.view, 'capView', 'Contracts & Cap views');
      h += V.html;
      h += '<div class="card flush" data-tv="cap"><h2>League cap table</h2><div class="hint">Committed salary by season. Red = over the cap. Only Active and Bench slots count against the ' + DP.sy(0) + ' cap: salaries in IR and Minors slots are shown as "IR" and "minors" off. A team that traded cap space has its own ' + DP.sy(0) + ' cap (marked ⇄, from Fantrax). Click a team for its chart.</div><div id="cap-league" class="u-pad u-padb"></div></div>';
      h += '<div class="u-mt grid g2"><div class="card" data-tv="cap"><h2>Team cap by season</h2><div class="controls"><label>Team ' + ui.teamSelect('cap-team', t) + '</label></div><div id="cap-chart"></div></div>';
      h += '<div class="card" data-tv="tools summer"><h2>Contract option calculator</h2><div class="hint">Pick a player to see every option at his next decision (ELC up, RFA re-sign, or auction) with the model\'s pick. Or price an auction-contract RFA by salary with the league formula (1yr S+1, 2yr 1.5S+1, 3yr 1.5S+2, 4yr 1.5S+3, 5yr 1.75S+4, 6yr 1.75S+5).</div>' +
        '<div class="controls"><label>Salary $M <input type="number" id="ext-s" step="0.1" min="0" value="3.0"></label><label>Formula <select id="ext-scale"><option value="ext2026">League formula (+$1M, summer 2026)</option><option value="ext2027">Sheet 2027 tab (+$1.5M)</option></select></label></div>' +
        '<div class="controls"><label>or player <select id="ext-p"><option value="">–</option>' + E.P.filter(function (p) { return p.gm && E.nextDecision(p); }).sort(U.by(function (p) { return p.n; })).map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.n + ' (' + U.teamName(p.gm) + ', ' + U.m(p.sal26) + ')') + '</option>'; }).join('') + '</select></label></div><div id="ext-out"></div></div>';
      h += '<div class="card span2" data-tv="cap"><h2>Salary vs value</h2><div class="hint">Every owned non-MNR contract: ' + DP.sy(0) + ' salary vs projected WAR. The dashed line is what the league pays per win (' + U.m(E.dollarPerWAR, 2) + '/WAR above the $1M minimum). Above the line = bargain, below = overpay. Your team in orange. Click a dot for the player.</div><div id="cap-scatter"></div></div>';
      h += '<div class="card" data-tv="summer"><h2>Auction bands (' + DP.yr(0) + ' & ' + DP.yr(1) + ' offseasons)</h2><div class="hint">The winning bid sets the contract length. Commissioner, 2026-09-26 ($104M-cap bands; the 2025 initial auction used $95.5M bands: $1-2.49M 1 yr … $12.5M+ 6 yrs).</div>' + bandsTable(1) + '</div>';
      h += '<div class="card" data-tv="summer"><h2>' + DP.yr(1) + ' auction market</h2><div class="hint">Projected price model, calibrated on the ' + DP.yr(0) + ' offseason auction.</div><div id="cap-mkt"></div></div>';
      h += '<div class="card span2" data-tv="summer"><h2>Expiring contracts & RFA / UFA timeline</h2><div class="hint">Last season of each current deal and what happens next under league rules: <b>ELC up</b> (ELC menu), <b>RFA</b> (under 27 on June 30: re-sign at formula prices), <b>UFA</b> (back to the auction; 27+ lose RFA rights). The model call is the option with the best projected surplus.</div><div id="cap-exp"></div></div>';
      h += '<div class="card span2" data-tv="summer"><h2>' + DP.yr(1) + ' offseason action list</h2><div class="hint">Who: the contract sheet ("27 Offseason Action Required"). Decide to re-sign (at the price for the chosen term) or drop. Prices by term follow the league\'s formulas, as on player pages and the Planner: auction-lineage RFAs at mult × salary + $1M-$5M (the sheet\'s tab adds $1.5M-$6M), ELCs from the ELC menu. <a href="#/offseason">Open the ' + DP.yr(1) + ' planner →</a></div><div id="cap-act"></div></div>';
      h += '<div class="card span2" data-tv="tools"><h2>Cap hit penalties</h2><div class="hint">Dead cap already on the books: dropped BID, RFA1 and ELC contracts keep ' + Math.round(E.RULES.deadCapPct * 100) + '% of each remaining season (dropping an FA contract is free). From the contract sheet (deals no longer on that roster), drops seen in Fantrax, and the commissioner\'s <code>cap_penalties.csv</code> (edit it to match Fantrax\'s "Cap hit penalties"). Included in every cap-space number.</div><div id="cap-pen"></div></div>';
      h += '<div class="card span2" data-tv="tools"><h2>Dead-cap calculator</h2><div class="controls"><label>Player <select id="dc-p"><option value="">Choose a contract…</option>' + E.P.filter(function (p) { return p.gm && p.sal26 > 0; }).sort(U.by(function (p) { return p.sal26; }, true)).map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.n + ' (' + U.teamName(p.gm) + ') ' + U.m(p.sal26)) + '</option>'; }).join('') + '</select></label></div><div id="dc-out" class="small muted">Dropping a BID, RFA1 or ELC contract keeps 50% of each remaining season\'s salary on your cap; dropping an FA contract costs nothing (commissioner, 2026-09-25/26).</div></div>';
      h += '</div>';
      el.innerHTML = h;
      V.wire(el);

      // league table
      var rows = E.teams.map(function (tm) { var c = E.teamCap(tm); return { t: tm, c: c }; });
      ui.table(U.qs('#cap-league', el), {
        rows: rows, sort: 'y0', csv: 'league-cap.csv', rowCls: function (r) { return r.t === me ? 'mine' : ''; },
        cols: [{ k: 't', l: 'Team', v: function (r) { return U.teamName(r.t); }, f: function (r) { return '<a href="' + U.hash('cap', null, { team: r.t }) + '">' + U.teamChip(r.t, { b: 1 }) + '</a>'; } }]
          .concat(E.YEARS.map(function (y, i) {
            return { k: 'y' + i, l: y, cls: 'num', v: function (r) { return r.c[i].total; }, f: function (r) { var v = r.c[i].total; return '<span class="' + (r.c[i].space < 0 ? 'bad' : '') + '">' + U.m(v, 1) + '</span><br><span class="small faint">' + U.m(r.c[i].space) + ' left of $' + r.c[i].cap + 'M' + (r.c[i].adj ? ' <span title="' + esc(DP.capTradeNote(r.t).replace(/<[^>]+>/g, '')) + '">⇄</span>' : '') + '</span>' + (r.c[i].ir ? '<br><span class="small faint" title="' + esc(r.c[i].irP.map(function (p) { return p.n + ' ' + U.m(p.cy[0]); }).join(', ')) + '">IR ' + U.m(r.c[i].ir, 1) + ' off</span>' : '') + (r.c[i].mn ? '<br><span class="small faint" title="' + esc(r.c[i].mnP.map(function (p) { return p.n + ' ' + U.m(p.cy[0]); }).join(', ')) + '">minors ' + U.m(r.c[i].mn, 1) + ' off</span>' : ''); }, csv: function (r) { return r.c[i].total.toFixed(2); } };
          })).concat([{ k: 'n', l: 'Players', cls: 'num', v: function (r) { return E.rosters[r.t].length; } }])
      });
      var sc = E.P.filter(function (p) { return p.gm && p.ct !== 'MNR' && p.r && p.sal26 > 0; });
      U.qs('#cap-scatter', el).innerHTML = C.scatter(sc.map(function (p) {
        return { x: p.sal26, y: p.WAR, hl: p.gm === me, pid: p.id, label: p.n, tip: '<div class="tv">' + esc(p.n) + '</div><div class="tl">' + esc(U.teamName(p.gm)) + ' · ' + U.m(p.sal26) + ' · WAR ' + U.fmt(p.WAR, 1) + ' · surplus ' + U.sm(p.surplus) + '</div>' };
      }), { width: 980, height: 380, xFmt: function (v) { return '$' + v + 'M'; }, yFmt: function (v) { return U.fmt(v); }, xLabel: DP.sy(0) + ' salary', yLabel: 'Projected WAR', line: { a: -E.RULES.minSalary / E.dollarPerWAR, b: 1 / E.dollarPerWAR, label: 'market rate' }, title: 'Salary vs WAR',
        legend: me ? '<span><span class="k" style="background:var(--accent);border-radius:50%"></span>' + esc(U.teamName(me)) + '</span><span><span class="k" style="background:var(--s1);border-radius:50%"></span>other teams</span>' : '' });
      // team chart
      function chart(tm) {
        var cap = E.teamCap(tm), types = ['BID', 'RFA1', 'ELC1', 'FA', 'MNR', 'Dead'];
        var series = types.map(function (ty, k) { return { name: ty, values: cap.map(function (y) { return y.byType[ty] || 0; }), color: C.SERIES[k] }; }).filter(function (s) { return s.values.some(function (v) { return v > 0; }); });
        U.qs('#cap-chart', el).innerHTML = C.stacked(E.YEARS.map(function (y) { return y.slice(2); }), series, { refLine: cap.map(function (y) { return y.cap; }), refLabel: 'cap', fmt: function (v) { return U.m(v); }, tickFmt: function (v) { return '$' + v + 'M'; }, title: 'Committed cap' }) +
          '<p class="small muted">' + esc(U.teamName(tm)) + ': ' + U.m(cap[0].total) + ' committed in ' + DP.sy(0) + (cap[0].adj ? ' against its ' + DP.capTradeNote(tm) : '') + (cap[0].ir ? ' (plus ' + U.m(cap[0].ir) + ' on IR, off the cap)' : '') + ', ' + U.m(cap[1].total) + ' of $' + cap[1].cap + 'M in ' + DP.sy(1) + ' before re-signings and ELC graduations.</p>';
      }
      chart(t);
      U.qs('#cap-team', el).addEventListener('change', function (e) { chart(e.target.value); U.setQuery({ team: e.target.value }); });
      // extension calc
      function ext() {
        var pid = U.qs('#ext-p', el).value, p = pid ? E.byId[pid] : null;
        if (p) { U.qs('#ext-out', el).innerHTML = DP.decisionHtml(p) || '<p class="small muted">No decision in the window.</p>'; return; }
        var S = p ? p.sal26 : +U.qs('#ext-s', el).value || 0, sc = E.RULES[U.qs('#ext-scale', el).value];
        if (p) U.qs('#ext-s', el).value = S.toFixed(2);
        var prices = E.extPrices(S, sc), hh = '<div class="tbl-wrap"><table class="t"><thead><tr><th>Term</th><th class="num">AAV</th><th class="num">Total</th>' + (p ? '<th class="num">Proj. market (avg)</th><th class="num">Surplus (disc.)</th>' : '') + '</tr></thead><tbody>';
        var best = null;
        prices.forEach(function (pr, i) {
          var yrs = i + 1, cells = '';
          if (p) {
            var start = Math.max(1, lastYear(p) + 1), mk = 0, sur = 0;
            for (var y = 0; y < yrs; y++) {
              var yi = Math.min(6, start + y), m = E.RULES.minSalary + Math.max(0, p.yWar[yi]) * E.dollarPerWAR;
              mk += m; sur += Math.pow(E.DISCOUNT, yi) * (m - pr);
            }
            if (!best || sur > best.s) best = { i: i, s: sur };
            cells = '<td class="num">' + U.m(mk / yrs) + '</td><td class="num">' + ui.delta(sur, 1) + '</td>';
          }
          hh += '<tr><td>' + yrs + ' yr' + (yrs > 1 ? 's' : '') + '</td><td class="num"><b>' + U.m(pr) + '</b></td><td class="num">' + U.m(pr * yrs, 1) + '</td>' + cells + '</tr>';
        });
        hh += '</tbody></table></div>';
        if (p && best) hh += '<p class="small">' + (best.s > 0 ? 'Best value: <b>' + (best.i + 1) + '-year</b> extension (projected surplus ' + U.sm(best.s) + ', discounted).' : '<b class="bad">Every length projects negative surplus. Consider letting him go.</b>') + ' Market = $1M + projected WAR × ' + U.m(E.dollarPerWAR, 2) + '.</p>';
        U.qs('#ext-out', el).innerHTML = hh;
      }
      ['#ext-s', '#ext-scale', '#ext-p'].forEach(function (s) { U.qs(s, el).addEventListener('input', ext); U.qs(s, el).addEventListener('change', ext); });
      ext();
      // expiring
      var exp = E.P.filter(function (p) { return p.gm && p.ct !== 'MNR' && lastYear(p) >= 0; });
      ui.table(U.qs('#cap-exp', el), {
        rows: exp, sort: 'last', desc: false, csv: 'expiring-contracts.csv', search: function (p) { return p.n + ' ' + p.gm; },
        filters: [{ l: 'Team', opts: [['', 'All']].concat(DP.meta.gms.map(function (g) { return [g.code, g.name]; })), def: me || '', fn: function (p, v) { return p.gm === v; } },
          { l: 'Next', opts: [['', 'All'], ['RFA', 'RFA / ELC up'], ['UFA', 'UFA']], fn: function (p, v) { var t = DP.nextLabel(p).t; return v === 'UFA' ? t.indexOf('UFA') === 0 : t && t.indexOf('UFA') !== 0; } }],
        cols: [{ k: 'n', l: 'Player', v: function (p) { return p.n; }, f: function (p) { return ui.pcell(p); } }, { k: 'gm', l: 'Team', v: function (p) { return p.gm; }, f: function (p) { return U.teamLabel(p.gm); } }, { k: 'ct', l: 'Contract', v: function (p) { return p.ct; }, f: function (p) { return ui.pill(p.ct); } },
          { k: 'sal', l: 'Salary', cls: 'num', v: function (p) { return p.sal26; }, f: function (p) { return U.m(p.sal26); } },
          { k: 'last', l: 'Last season', cls: 'num', v: function (p) { return lastYear(p); }, f: function (p) { return E.YEARS[lastYear(p)]; } },
          { k: 'next', l: 'Then', v: function (p) { return DP.nextLabel(p).t; }, f: function (p) { var x = DP.nextLabel(p); return x.t ? '<span class="badge ' + x.cls + '">' + esc(x.t) + '</span>' : '<span class="faint">–</span>'; } },
          { k: 'call', l: 'Model call', v: function (p) { var d = E.nextDecision(p); return d && d.pick ? d.pick.price : -1; }, f: function (p) { var d = E.nextDecision(p); if (!d || d.why) return '<span class="faint">–</span>'; return d.pick ? '<span class="small">' + d.pick.L + 'y @ ' + U.m(d.pick.price) + '</span>' : '<span class="small bad">let walk</span>'; } },
          { k: 'WAR', l: 'WAR', cls: 'num', v: function (p) { return p.WAR; }, f: function (p) { return ui.warCell(p.WAR, p); } },
          { k: 'DV', l: 'Dynasty', cls: 'num', v: function (p) { return p.DV; }, f: function (p) { return U.fmt(p.DV, 1); } }]
      });
      var pen = (DP.league.penalties || []).filter(function (x) { return !me || true; });
      U.qs('#cap-pen', el).innerHTML = pen.length ? '<div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th>Player</th>' + E.YEARS.map(function (y) { return '<th class="num">' + y.slice(2) + '</th>'; }).join('') + '<th>Source</th></tr></thead><tbody>' + pen.map(function (x) {
        return '<tr class="' + (x.gm === me ? 'mine' : '') + '"><td>' + U.teamLabel(x.gm) + '</td><td>' + esc(x.n) + '</td>' + x.amt.map(function (a) { return '<td class="num bad">' + (a ? U.m(a) : '<span class="faint">–</span>') + '</td>'; }).join('') + '<td class="small muted">' + esc(x.src) + (x.note ? ': ' + esc(x.note) : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<p class="small muted">No cap hit penalties on record.</p>';
      // action list
      DP.actionTable(U.qs('#cap-act', el));
      U.qs('#cap-mkt', el).innerHTML = DP.marketHtml();
      U.qs('#dc-p', el).addEventListener('change', function (e) {
        var p = E.byId[e.target.value]; if (!p) return;
        // a player in an IR or Minors slot is already off this season's cap, so dropping him frees nothing now (the
        // calculator said "frees $0.50M" for a Minors player and "Cap saved $8.10M" for one on IR: cap audit 2026-12-13)
        var d = E.deadCap(p), off = E.offCap(p);
        U.qs('#dc-out', el).innerHTML = '<div class="tbl-wrap"><table class="t"><thead><tr><th></th>' + E.YEARS.map(function (y) { return '<th class="num">' + y.slice(2) + '</th>'; }).join('') + '<th class="num">Total</th></tr></thead><tbody><tr><td>Salary</td>' + p.cy.map(function (v) { return '<td class="num">' + (typeof v === 'number' ? U.m(v) : '<span class="faint">' + esc(v || '–') + '</span>') + '</td>'; }).join('') + '<td></td></tr><tr><td><b>Dead cap if dropped</b></td>' + d.map(function (v) { return '<td class="num bad">' + (v ? U.m(v) : '–') + '</td>'; }).join('') + '<td class="num bad"><b>' + U.m(E.sum(d)) + '</b></td></tr><tr><td>Cap saved</td>' + p.cy.map(function (v, i) { var sv = typeof v === 'number' && v ? (i === 0 && off ? 0 : v) - d[i] : null; return sv === null ? '<td class="num">–</td>' : '<td class="num ' + (sv < 0 ? 'bad' : sv > 0 ? 'good' : '') + '">' + U.m(sv) + '</td>'; }).join('') + '<td></td></tr></tbody></table></div><p class="small muted">' + esc(p.n) + ' projects ' + U.fmt(p.WAR, 1) + ' WAR (market ' + U.m(p.mkt) + '). ' + (off ? 'He is ' + (off === 'IR' ? 'in an IR slot' : 'in a Minors slot') + ', so his salary is already off the ' + DP.sy(0) + ' cap: dropping him frees nothing this season' + (d[0] ? ' and adds ' + U.m(d[0]) + ' of dead cap.' : ' (no dead cap on his contract).') : 'Dropping frees ' + U.m(p.sal26 - d[0]) + ' this season.') + '</p>';
      });
    }
  };

  // the sheet's spelling of a name -> Fantrax's (as tools/build_data.py's aliases)
  var ALIAS = { matthewsavoie: 'mattsavoie' };
  DP.actionTable = function (box, team) {
    var E = DP.E, acts = DP.offseason.act27 || [];
    var norm = function (s) { return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, ''); };
    var rows = acts.map(function (a) { var p = E.P.find(function (x) { return norm(x.n) === norm(a.name) && x.gm; }) || E.P.find(function (x) { return norm(x.n) === norm(a.name); }) || (ALIAS[norm(a.name)] && E.P.find(function (x) { return norm(x.n) === ALIAS[norm(a.name)]; })); return { a: a, p: p }; });
    // the sheet is a snapshot: a player since dropped (on no roster now) has no decision to make, and one traded since
    // belongs to his new team (fifth HQ usability test: Matt Rempe, dropped, was still on Beginner's Luck's list)
    var gone = rows.filter(function (r) { return r.p && !r.p.gm; });
    rows = rows.filter(function (r) { return !(r.p && !r.p.gm) && (!team || (r.p ? r.p.gm : r.a.gm) === team); });
    if (gone.length && !team) box.insertAdjacentHTML('afterend', '<p class="small muted">Left off: ' + gone.map(function (r) { return esc(r.a.name); }).join(', ') + ' (on the contract sheet, but on no roster now).</p>');
    // the price for each term: the league's own formulas, as the Model call, the option calculator, the Planner and the
    // player pages use them (BID/RFA1: mult x salary + $1M style, commissioner 2026-09-26; ELCs: the ELC menu; post-ELC
    // RFAs: base x premium). The sheet's 2027 tab adds $1.5M (config: initialAuctionRfa.sheet2027Tab) and prices ELCs
    // like auction contracts, so its numbers disagreed with the Model call on the same row (cap audit 2026-12-13). Only
    // a player the model can't match keeps the sheet's number, marked *.
    var price = function (r, L) {
      var d = r.p && E.nextDecision(r.p);
      if (d && d.y === 1) { var o = (d.opts || []).filter(function (x) { return x.L === L; })[0]; return { v: o ? o.price : null }; }
      var e = r.a.ext[L - 1]; return { v: e !== null && e !== undefined ? +e : null, sheet: true };
    };
    ui.table(box, {
      rows: rows, sort: 'gm', desc: false, csv: DP.yr(1) + '-offseason-actions.csv',
      cols: [{ k: 'n', l: 'Player', v: function (r) { return r.a.name; }, f: function (r) { return r.p ? ui.pcell(r.p) : esc(r.a.name); } }, { k: 'gm', l: 'GM', v: function (r) { return r.p && r.p.gm ? r.p.gm : r.a.gm; }, f: function (r) { return U.teamLabel(r.p && r.p.gm ? r.p.gm : r.a.gm); } },
        { k: 'ct', l: 'Contract', v: function (r) { return r.a.ct; }, f: function (r) { return ui.pill(r.a.ct); } },
        { k: 'sal', l: 'Salary', cls: 'num', v: function (r) { return r.a.sal; }, f: function (r) { return U.m(r.a.sal / 1e6); } },
        // what happens next under league rules (ELC up / RFA / UFA), as the expiring-contracts table says it; the sheet's
        // column called ELCs "RFA"
        { k: 'to', l: DP.sy(1), v: function (r) { return r.p && DP.nextLabel(r.p).t || r.a.y2728; } }]
        .concat([1, 2, 3, 4, 5, 6].map(function (y) { return { k: 'e' + y, ph: 1, l: y + 'yr', cls: 'num', v: function (r) { return price(r, y).v; }, f: function (r) { var x = price(r, y); return x.v === null ? '–' : x.sheet ? '<span title="The contract sheet\'s 2027 tab (its +$1.5M version): this player isn\'t matched to the model">' + U.m(x.v) + '*</span>' : U.m(x.v); } }; }))
        .concat([{ k: 'war', l: 'WAR ' + DP.sy(1).slice(2), cls: 'num', v: function (r) { return r.p ? r.p.yWar[1] : null; }, f: function (r) { return r.p ? U.fmt(r.p.yWar[1], 1) : '–'; } },
          { k: 'rec', l: 'Model call', v: function (r) { return r.p ? DP.resignCall(r.p, r.a).label : ''; }, f: function (r) { if (!r.p) return '–'; var c = DP.resignCall(r.p, r.a); return '<span class="badge ' + c.cls + '">' + esc(c.label) + '</span>'; } }])
    });
  };

  // best extension length (or drop) for a 2027 action player: discounted surplus vs market by term
  DP.resignCall = function (p, a) {
    var d0 = DP.E.nextDecision(p);
    if (d0 && d0.y === 1) {
      if (d0.why === 'age') return { label: 'UFA (27+)', cls: 'bad', s: 0 };
      if (!d0.pick) return { label: 'Drop / let walk', cls: 'bad', s: 0 };
      return { label: (d0.pick.label.indexOf('ELC extension') >= 0 ? '1-yr ELC ext' : 'Re-sign ' + d0.pick.L + 'yr') + ' @ ' + U.m(d0.pick.price), cls: d0.pick.v > 3 ? 'good' : 'warn', s: d0.pick.v, yrs: d0.pick.L, price: d0.pick.price };
    }
    var E = DP.E, S = a && a.sal ? a.sal / 1e6 : p.sal26, prices = E.extPrices(S, E.initFormula()), best = { i: -1, s: 0 };
    prices.forEach(function (pr, i) {
      var sur = 0;
      for (var y = 0; y <= i; y++) { var yi = Math.min(6, 1 + y), m = E.RULES.minSalary + Math.max(0, p.yWar[yi]) * E.dollarPerWAR; sur += Math.pow(E.DISCOUNT, yi) * (m - pr); }
      if (sur > best.s) best = { i: i, s: sur, price: pr };
    });
    if (best.i < 0) return { label: 'Drop / let walk', cls: 'bad', s: 0 };
    return { label: 'Re-sign ' + (best.i + 1) + 'yr @ ' + U.m(best.price), cls: best.s > 3 ? 'good' : 'warn', s: best.s, yrs: best.i + 1, price: best.price };
  };

  // 2027 auction market summary
  DP.marketHtml = function () {
    var E = DP.E, A = E.auction; if (!A) return '';
    return '<div class="u-mt0 u-mbs stats">' + DP.statTile(DP.yr(0) + ' auction', U.m(A.spent, 0), A.n + ' players · ' + U.m(A.space26, 0) + ' of space') +
      DP.statTile(DP.yr(1) + ' space (proj.)', U.m(A.space27, 0), 'cap $' + E.capY(1) + 'M × 14 − commitments − modeled ELC/RFA deals') +
      DP.statTile('Price level vs ' + DP.yr(0), '×' + U.fmt(A.scale27, 2), A.n27 + ' rostered players projected to hit the market') + '</div>' +
      '<p class="small muted">Price = $1M + ' + U.fmt(A.k, 3) + ' × (value over the next 3 seasons, in WAR, discounted) × price level. Fit on the ' + A.n + ' BID contracts signed in the ' + DP.yr(0) + ' auction: owners paid about 3–4× more per projected win for players under 27 than for 31+ veterans, which the 3-season value captures. Price level = (league cap space ÷ ' + DP.yr(0) + ' space) ÷ (value on the market ÷ ' + DP.yr(0) + ' market). Range = middle half of ' + DP.yr(0) + ' prices relative to the model. ' + E.auctionOff() + ' Checked on the 2025 auction, which the model hadn\'t seen: half its contracts landed inside the range too, but fewer among players estimated under $5M and more among the stars. The 2026 auction had no true stars, so projected star prices are likely low (the 2025 initial auction, when every team had full cap room, paid $17.4M for McDavid).</p>';
  };

  // ------------------------------------------------------------ 2027 Offseason planner
  // the summer-2027 tables; shown as the "Decisions & auction" tab of the Offseason Planner (pages-planner.js)
  DP.offseasonTables = {
    title: (DP.yr ? DP.yr(1) : '2027') + ' Offseason',
    render: function (el, hsh) {
      var E = DP.E, me = DP.state.team, t = hsh.q.team || me;
      var h = '<div class="page-head"><h1>' + ui.icon('offseason') + '' + DP.yr(1) + ' Offseason Planner</h1><p class="sub">Every contract decision coming next summer under the league rules (ELC menu, RFA formulas, the 27-and-over UFA cutoff), the model\'s call on each, MNR graduations and ELCs, the ' + DP.sy(1) + ' cap ($' + E.capY(1) + 'M), and a priced preview of the ' + DP.yr(1) + ' UFA auction.</p></div>';
      h += '<div class="controls"><label>Team ' + ui.teamSelect('os-team', t, 'All teams') + '</label></div>';
      h += '<div class="card"><h2>Decisions for summer ' + DP.yr(1) + '</h2><div class="hint">Players whose current deal ends after ' + DP.sy(0) + '. Model call = the option with the best projected surplus (market value − AAV, discounted); click a player for the full option table.<details class="fold-in"><summary class="small">How each option is priced</summary><div class="u-mts"><b>ELC up</b>: 2y $2.5M · 3y $4.0M · 4y $5.5M · 5y $7.0M · 6y $9.0M · 1 more ELC year at $1.75M (then UFA) · release. <b>RFA (auction formula)</b>: players on BID or RFA1 deals, priced with the league sheet formula (this past summer\'s +$1M version; the sheet\'s 2027 tab used +$1.5M). <b>RFA (post-ELC)</b>: 2-6 yrs at 1.5x/1.75x of a base that can\'t drop. Hometown discount: the team that has him continuously from the trade deadline until he becomes a free agent pays 10% less than its winning bid at the auction' + (U.htdIf() ? ' (until the deadline, ' + esc(E.deadlineText()) + ', the hometown prices here assume his current team keeps him)' : '') + '. <b>UFA (27+)</b>: 27 or older on June 30, ' + DP.yr(1) + ', so no RFA rights.</div></details></div><div id="os-dec"></div></div>';
      h += '<div class="u-mt grid g2"><div class="card"><h2>MNR graduations & ELCs</h2><div class="hint">Players who have reached, or are projected to reach, ' + E.RULES.gradSkater + ' career NHL GP (' + E.RULES.gradGoalie + ' for goalies) this season. They stay at $0 for the rest of ' + DP.sy(0) + ' and sign a $1.5M ELC this coming offseason (or are dropped). 🔒 = in an Active slot in Fantrax now: if he graduates there he can\'t be sent back to the minors (graduating in the minors he can stay down, but once promoted he can\'t return).</div><div id="os-elc"></div></div>';
      h += '<div class="card"><h2>' + DP.sy(1) + ' cap outlook</h2><div class="hint">Committed deals + new ELCs + the model\'s re-sign calls, against the $' + E.capY(1) + 'M cap.</div><div id="os-cap"></div></div></div>';
      h += '<div class="u-mt card"><h2>' + DP.yr(1) + ' UFA auction preview</h2><div class="hint">Rostered players whose rights end after this season (contract up, 27+, or projected to be let go), with a projected auction price and the band term that price implies. Plus the ' + E.P.filter(function (p) { return !p.gm && p.r; }).length + ' players unowned today, who are also in the pool.</div>' + DP.marketHtml() + '<div id="os-ufa"></div></div>';
      el.innerHTML = h;
      U.qs('#os-team', el).addEventListener('change', function (e) { DP.go('offseason', null, { team: e.target.value }); });
      var mine = function (p) { return p.gm && (!t || p.gm === t); };

      // decisions
      var dec = E.P.filter(function (p) { var d = E.nextDecision(p); return mine(p) && d && d.y === 1; });
      ui.table(U.qs('#os-dec', el), {
        rows: dec, sort: 'war', csv: DP.yr(1) + '-decisions.csv', search: function (p) { return p.n + ' ' + p.gm; },
        cols: [{ k: 'n', l: 'Player', v: function (p) { return p.n; }, f: function (p) { return ui.pcell(p); } }, { k: 'gm', l: 'GM', v: function (p) { return p.gm; }, f: function (p) { return U.teamLabel(p.gm); } },
          { k: 'now', l: 'Now', v: function (p) { return p.sal26; }, f: function (p) { return ui.pill(p.ct) + ' ' + U.m(p.sal26); } },
          { k: 'age', l: 'Age 6/30/' + DP.yr(1).slice(2), cls: 'num', v: function (p) { return E.ageJune30(p, 1); }, f: function (p) { var a = E.ageJune30(p, 1); return '<span class="' + (a >= 27 ? 'bad' : '') + '">' + U.fmt(a, 1) + '</span>'; } },
          { k: 'kind', l: 'Situation', v: function (p) { return DP.nextLabel(p).t; }, f: function (p) { var x = DP.nextLabel(p); return '<span class="badge ' + x.cls + '">' + esc(x.t) + '</span>'; } },
          { k: 'war', l: 'WAR ' + DP.sy(1).slice(2), cls: 'num', v: function (p) { return p.yWar[1]; }, f: function (p) { return U.fmt(p.yWar[1], 1); } },
          { k: 'call', ph: 1, l: 'Model call', v: function (p) { var d = E.nextDecision(p); return d.pick ? d.pick.v : -1; }, f: function (p) { var c = DP.resignCall(p); return '<span class="badge ' + c.cls + '">' + esc(c.label) + '</span>'; } },
          { k: 'sur', l: 'Surplus', cls: 'num', v: function (p) { var d = E.nextDecision(p); return d.pick ? d.pick.v : 0; }, f: function (p) { var d = E.nextDecision(p); return d.pick ? ui.delta(d.pick.v, 1) : '–'; } },
          { k: 'auc', ph: 1, l: 'If auctioned', cls: 'num', title: 'Projected ' + DP.yr(1) + ' auction price if he is let go (and what his team would pay with the 10% hometown discount)', v: function (p) { var a = E.auctionPrice(p, 1); return a ? a.mid : 0; }, f: function (p) { var a = E.auctionPrice(p, 1); return a ? U.m(a.mid) + ' <span class="faint small">' + a.term + 'y</span>' + (E.htdTeam(p) ? '<br><span class="small good" title="Hometown discount">HTD ' + U.m(E.htdPrice(a.mid)) + '</span>' + U.htdQ(p) : '') : '–'; } }]
      });

      // graduations
      var grads = E.P.filter(function (p) { return mine(p) && p.ct === 'MNR'; }).map(function (p) { return { p: p, g: E.graduation(p) }; }).filter(function (x) { return x.g.status === 'graduated' || x.g.week !== null; });
      ui.table(U.qs('#os-elc', el), {
        rows: grads, sort: 'wk', desc: false, page: 30,
        cols: [{ k: 'n', l: 'Player', v: function (x) { return x.p.n; }, f: function (x) { return ui.pcell(x.p) + (x.p.fs === 'A' ? ' <span title="Active in Fantrax now: locked to the active roster once he graduates">' + ui.icon('lock') + ' </span>' : ''); } }, { k: 'gm', l: 'GM', v: function (x) { return x.p.gm; }, f: function (x) { return U.teamLabel(x.p.gm); } },
          { k: 'gp', l: 'Career GP', cls: 'num', v: function (x) { return x.g.cgp; }, f: function (x) { return x.g.cgp + '/' + x.g.thr; } },
          { k: 'wk', l: 'Grad week', cls: 'num', v: function (x) { return x.g.week === null ? -1 : x.g.week; }, f: function (x) { return x.g.status === 'graduated' ? 'already' : 'wk ' + (x.g.week + 1); } },
          { k: 'w27', l: 'WAR ' + DP.sy(1).slice(2), cls: 'num', v: function (x) { return x.p.yWar[1]; }, f: function (x) { return U.fmt(x.p.yWar[1], 1); } },
          { k: 'call', l: 'Call', v: function (x) { return x.p.DV; }, f: function (x) { return x.p.DV > 0.5 || E.RULES.minSalary + Math.max(0, x.p.yWar[1]) * E.dpwY(1) >= E.RULES.elcSalary ? '<span class="badge good">Sign ELC</span>' : '<span class="badge warn">Borderline</span>'; } }]
      });

      // cap outlook
      var teams = t ? [t] : E.teams;
      var capRows = teams.map(function (tm) {
        var ros = E.rosters[tm], base = 0, elc = 0, re = 0;
        ros.forEach(function (p) {
          var c = p.yCost[1]; if (typeof c !== 'number') return;
          var st = p.yStatus[1];
          if (st === 'ELC' && p.ct === 'MNR') elc += c; else if (/^(RFA|ELC ext)/.test(st) && E.nextDecision(p) && E.nextDecision(p).y === 1) re += c; else base += c;
        });
        // dead cap from drops counts against 2027-28 too, as on the Roster planner and League outlook tabs (it was left
        // out here: three teams' totals ran $1.25M-$3.3M low. Cap audit 2026-12-13)
        var dead = E.sum(E.penaltiesOf(tm).map(function (d) { return d.amt[1] || 0; }));
        var tot = base + elc + re + dead;
        return { t: tm, base: base, elc: elc, re: re, dead: dead, tot: tot, space: (E.capOf ? E.capOf(tm, 1) : E.capY(1)) - tot };
      });
      U.qs('#os-cap', el).innerHTML = '<div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th class="num">Space</th><th class="num">Total</th><th class="num" title="Deals already signed for ' + DP.sy(1) + ' (the Team Hub and Contracts &amp; Cap pages\' &quot;committed&quot; also counts dead cap)">Signed deals</th><th class="num">+ ELCs</th><th class="num">+ re-signs</th><th class="num">+ dead cap</th></tr></thead><tbody>' + capRows.sort(function (a, b) { return b.space - a.space; }).map(function (r) {
        return '<tr class="' + (r.t === me ? 'mine' : '') + '"><td><b>' + esc(U.teamName(r.t)) + '</b></td><td class="num ' + (r.space < 0 ? 'bad' : 'good') + '"><b>' + U.m(r.space, 1) + '</b></td><td class="num">' + U.m(r.tot, 1) + '</td><td class="num">' + U.m(r.base, 1) + '</td><td class="num">' + U.m(r.elc, 1) + '</td><td class="num">' + U.m(r.re, 1) + '</td><td class="num">' + U.m(r.dead, 1) + '</td></tr>';
      }).join('') + '</tbody></table></div><p class="small muted">' + DP.sy(1) + ' cap $' + E.capY(1) + 'M (NHL/NHLPA agreement). ELCs follow this season\'s projected graduations; re-signs follow the model calls above; dead cap is what earlier drops still charge in ' + DP.sy(1) + '.</p>';

      // UFA preview
      var ufa = E.P.filter(function (p) { return mine(p) && p.yStatus && p.yStatus[1] === 'UFA'; });
      ui.table(U.qs('#os-ufa', el), {
        rows: ufa, sort: 'auc', csv: DP.yr(1) + '-ufa-preview.csv', search: function (p) { return p.n + ' ' + p.gm; },
        cols: [{ k: 'n', l: 'Player', v: function (p) { return p.n; }, f: function (p) { return ui.pcell(p); } }, { k: 'gm', l: 'Current GM', v: function (p) { return p.gm; }, f: function (p) { return U.teamLabel(p.gm); } }, { k: 'sal', l: DP.sy(0), cls: 'num', v: function (p) { return p.sal26; }, f: function (p) { return ui.pill(p.ct) + ' ' + U.m(p.sal26); } },
          { k: 'why', l: 'Why', v: function (p) { var d = E.nextDecision(p); return d ? (d.why === 'age' ? 'age' : 'walk') : 'ends'; }, f: function (p) { var d = E.nextDecision(p); return d && d.y === 1 ? (d.why === 'age' ? '<span class="small">27+</span>' : '<span class="small">model lets go</span>') : '<span class="small" title="' + (p.ct === 'FA' ? 'An FA contract ends in the UFA auction' : 'The contract sheet ends this deal in the UFA auction (its &quot;UFA | BID&quot; mark): no RFA rights at any age, as for the deals won at the 2026 auction') + '">' + (p.ct === 'FA' ? 'FA deal ends' : 'deal ends, no RFA rights') + '</span>'; } },
          { k: 'age', l: 'Age 6/30/' + DP.yr(1).slice(2), cls: 'num', title: 'Age on June 30, ' + DP.yr(1) + ', the date the RFA age limit is checked (under 27 keeps RFA rights)', v: function (p) { return E.ageJune30(p, 1); }, f: function (p) { return U.fmt(E.ageJune30(p, 1), 1); } },
          { k: 'w27', l: 'Proj WAR ' + DP.sy(1).slice(2), cls: 'num', v: function (p) { return p.yWar[1]; }, f: function (p) { return U.fmt(p.yWar[1], 1); } },
          { k: 'auc', l: 'Proj price', cls: 'num', v: function (p) { return E.auctionPrice(p, 1).mid; }, f: function (p) { var a = E.auctionPrice(p, 1); return '<b>' + U.m(a.mid) + '</b><br><span class="faint small">' + U.m(a.lo) + '–' + U.m(a.hi) + '</span>'; } },
          { k: 'term', l: 'Band', cls: 'num', v: function (p) { return E.auctionPrice(p, 1).term; }, f: function (p) { return E.auctionPrice(p, 1).term + ' yr'; } },
          { k: 'htd', l: 'Hometown price', cls: 'num', title: 'What his current team would pay for the same winning bid (10% hometown discount; the bid still sets the term)', v: function (p) { return E.htdTeam(p) ? E.htdPrice(E.auctionPrice(p, 1).mid) : null; }, f: function (p) { var t = E.htdTeam(p); return t ? U.m(E.htdPrice(E.auctionPrice(p, 1).mid)) + ' ' + U.teamLabel(t) + U.htdQ(p) : '–'; } }]
      });
    }
  };
})();
