/* Dynasty Puck HQ - Contracts & Cap, 2027 Offseason Planner. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, C = DP.C;
  DP.pages = DP.pages || {};

  function lastYear(p) { var i = p.cy.map(function (x) { return typeof x === 'number'; }).lastIndexOf(true); return i; }
  // the auction whose deals can be re-signed by the sheet's formula: the league's first (later ones go back to the auction)
  var firstAuction = function () { return Object.keys(DP.E.RULES.bands || {}).map(Number).sort()[0] || 'first'; };
  var KIND = { elcUp: 'ELC up', rfaInit: 'RFA (auction formula)', rfa: 'RFA (post-ELC)' };
  // the league's price lists in a sentence: "2y $2.5M, 3y $4M", "1.5x (2-4 yrs) or 1.75x (5-6 yrs)"
  function menuText(sep) { var M = DP.E.RULES.elcMenu; return Object.keys(M).map(function (n) { return n + 'y ' + U.usd(M[n]); }).join(sep); }
  function premText() {
    var g = [], P = DP.E.RULES.rfaPrem; [2, 3, 4, 5, 6].forEach(function (n) { var l = g[g.length - 1]; if (l && l.x === P[n - 1]) l.b = n; else g.push({ x: P[n - 1], a: n, b: n }); });
    return g.map(function (l) { return l.x + 'x (' + (l.a === l.b ? l.a : l.a + '-' + l.b) + ' yrs)'; }).join(', ').replace(/, ([^,]*)$/, ' or $1');
  }
  // what happens when a player's current deal ends, per league rules + the model's choice
  DP.nextLabel = function (p) {
    var d = DP.E.nextDecision(p);
    if (d && d.why === 'age') return { t: 'UFA (' + U.rule('age') + '+)', cls: 'bad', d: d };
    if (d) return { t: KIND[d.kind] || 'RFA', cls: 'warn', d: d };
    var i = lastYear(p);
    return i >= 0 && i < 6 && p.yStatus && p.yStatus[i + 1] === 'UFA' ? { t: 'UFA', cls: 'bad' } : { t: '', cls: '' };
  };
  // what a team (his own, unless one is named) would pay to win him back at the next auction, the hometown discount in it where it has one; null: no price yet.
  // And the flag beside a call that costs more than that, for every kind of call: an ELC, a re-signing, the ELC year (it was there for ELCs only,
  // as "less than ★": a re-signing at $5.05M beside an auction price of $3.12M said nothing)
  DP.winBack = function (p, t) { var E = DP.E, a = E.auctionPrice(p, 1); return !a ? null : E.htdTeam(p) === (t || p.gm) ? E.htdPrice(a.mid) : a.mid; };
  DP.cheaperBack = function (p, cost, t) { var w = DP.winBack(p, t); return w !== null && cost - w >= 0.005 ? '<span class="warn cheaper">cheaper to win back at the auction</span>' : ''; };
  DP.decisionHtml = function (p, opts) {
    var E = DP.E; if (!p.gm || !p.yDec) return '';
    var d = E.nextDecision(p), h = '', yr = function (y) { return 'summer ' + (E.Y0 + y); };
    // an MNR player's ELC signing comes first (it isn't an option menu, so it isn't in p.yDec)
    var gi = p.ct === 'MNR' && p.yStatus ? p.yStatus.indexOf('ELC') : -1;
    var gst = gi > 0 ? E.graduation(p) : null;
    var grad = gi > 0 && (!d || gi < d.y) ? '<div class="callout small">First, ' + esc(yr(gi)) + ': ' + (gst && gst.status === 'graduated' ? 'already past ' + gst.thr + ' career NHL games (the MNR graduation line; he has ' + gst.cgp + '),' : 'projected to have passed ' + (p.G ? E.RULES.gradGoalie : E.RULES.gradSkater) + ' career NHL games (the MNR graduation line) by then,') + ' so the ' + U.rule('elc') + ' ELC (1 or 2 years) gets signed, or the player is dropped.' + (gi === 1 && DP.cheaperBack(p, E.RULES.elcSalary) ? ' At ~' + U.m(DP.winBack(p)) + ' he should be ' + DP.cheaperBack(p, E.RULES.elcSalary) + ', if nobody outbids his team.' : '') + ' <a href="#/offseason">Offseason Planner →</a></div>' : '';
    h += grad;
    if (!d) {
      var i = p.yStatus.indexOf('UFA');
      if (i < 0) return h;
      var ap1 = i === 1 ? E.auctionPrice(p, 1) : null;
      return h + '<div class="callout small">Contract ends after ' + E.YEARS[i - 1] + ': goes back to the UFA auction in ' + yr(i) + '.' + (ap1 ? ' Projected auction price ~<b>' + U.m(ap1.mid) + '</b> (' + 'half the time ' + U.m(ap1.lo) + '–' + U.m(ap1.hi) + '; a ' + ap1.term + '-year band)' + (E.htdTeam(p) ? '; ' + esc(U.teamName(E.htdTeam(p))) + ' would pay ' + U.m(E.htdPrice(ap1.mid)) + ' with the hometown discount' + U.htdIf() + U.htdQ(p) : '') + '.' : '') + '</div>';
    }
    h += '<div class="u-mt card"><h3>Next contract decision · ' + esc(yr(d.y)) + '</h3>';
    if (d.why === 'age') {
      h += '<p class="small">He is ' + U.rule('age') + ' or older on June 30, ' + (E.Y0 + d.y) + ', so there are no RFA rights: he goes to the UFA auction.</p>';
    } else {
      h += '<div class="hint">' + (d.kind === 'elcUp' ? 'ELC expires. League options: ' + menuText(', ') + ', one more ELC year at ' + U.usd(E.RULES.elcExt) + ' (then UFA), or release.'
        : d.kind === 'rfa' ? 'RFA contract is up and he is under ' + U.rule('age') + ' on June 30: re-sign 2-6 years at ' + premText() + ' of the base; the base can\'t drop. Other teams can make offer sheets (offers or trade packages for his rights; no set compensation).'
          : 'His deal dates from the ' + firstAuction() + ' auction, so it is priced with the league sheet formula: premium × current salary + add-on by length (the +' + U.usd(E.initFormula().base[0]) + ' version).') + ' Surplus = projected market value − AAV over the term, discounted.</div>';
      // phones: the model's pick and the next-best options by surplus, the rest behind "Show all"
      var top = d.opts.slice().sort(function (a, b) { return b.v - a.v; }).slice(0, 3);
      h += '<div class="tbl-wrap"><table class="t"><thead><tr><th>Option</th><th class="num">AAV</th><th class="num">Total</th><th class="num">Surplus</th></tr></thead><tbody>' + d.opts.map(function (o) {
        var on = d.pick && d.pick === o, keep = !d.pick || on || top.indexOf(o) >= 0;
        return '<tr class="' + (on ? 'mine' : '') + (keep ? '' : ' xrowm') + '"><td>' + esc(o.label) + (on ? ' <span class="badge good">site\'s pick</span>' : '') + '</td><td class="num">' + U.m(o.price) + '</td><td class="num">' + U.m(o.price * o.L, 1) + '</td><td class="num">' + ui.delta(o.v, 1) + '</td></tr>';
      }).join('') + '</tbody></table></div>' + (d.pick && d.opts.length > 3 ? ui.xmore(d.opts.length, 3, 'options') : '');
      if (!d.pick) h += '<p class="small bad">No option projects positive surplus: the site\'s pick is to let him go.</p>';
    }
    var ap = d.y === 1 ? E.auctionPrice(p, 1) : null;
    if (ap) h += '<p class="small muted">If he reaches the ' + DP.yr(1) + ' UFA auction instead: ~<b>' + U.m(ap.mid) + '</b> (middle half of outcomes ' + U.m(ap.lo) + '–' + U.m(ap.hi) + ', a ' + ap.term + '-year band)' + (E.htdTeam(p) ? '; ' + esc(U.teamName(E.htdTeam(p))) + ' would pay ' + U.m(E.htdPrice(ap.mid)) + ' with the hometown discount' + U.htdIf() + U.htdQ(p) : '') + '.' + (d.pick && DP.cheaperBack(p, d.pick.price) ? ' Against the site\'s pick at ' + U.m(d.pick.price) + ' he should be ' + DP.cheaperBack(p, d.pick.price) + ', if nobody outbids his team.' : '') + '</p>';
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
      var E = DP.E, me = DP.state.team, t = hsh.q.team || me || E.teams[0], over = E.seasonOver() ? 1 : 0;   // over: the season is, so the page starts with the next one
      var h = '<div class="page-head"><h1>' + ui.icon('cap') + 'Contracts & Cap</h1><p class="sub">What every team is committed to, season by season, against a cap of ' + E.YEARS.slice(over, 3).map(function (y, i) { return '<b>$' + E.capY(i + over) + 'M</b> in ' + y; }).join(over ? ' and ' : ', ') + '.</p></div>';
      var V = ui.views([['cap', 'Cap space'], ['room', 'Make room'], ['tools', 'Calculators & dead cap']], hsh.q.view, 'capView', 'Contracts & Cap views');
      h += V.html;
      // the reader's own team first (errand test: its row was the last of the 14, with next season cut off on a phone, and the contracts themselves are on another page)
      // (the Dashboard's tile has both numbers and opens this: the space today, and what is left once the IR players are up again)
      var one = hsh.q.team || me, ir = one && E.lockWeek() !== null ? E.capWithIR(one) : null, irBack = ir && Math.abs(ir.low - ir.space) > 0.005 ? ', <b' + (ir.low < -0.0005 ? ' class="bad"' : '') + '>' + U.m(ir.low) + '</b> with IR back' : '';
      if (one) h += '<div class="u-mb callout" data-tv="cap" id="cap-me"><b>' + esc(U.teamName(one)) + ':</b> ' + ui.facts(E.teamCap(one).slice(0, 3).map(function (c, i) { return i < over ? '' : '<b' + (c.space < 0 ? ' class="bad"' : '') + '>' + U.m(c.space) + '</b> left in ' + E.YEARS[i] + (i ? '' : irBack); }).filter(Boolean)) + ', with the contracts signed today.<div class="yw-links">' + ['<a href="' + U.hash('team', one, { view: 'roster', at: 'tj-roster' }) + '">All ' + (one === me ? 'your' : 'its') + ' contracts →</a>', '<a href="' + U.hash('cap', null, { view: 'room', team: one === me ? undefined : one }) + '">Make room →</a>'].concat(one === me ? ['<a href="#/offseason">Plan ' + (over ? 'the' : 'next') + ' summer →</a>'] : []).join('') + '</div></div>';
      h += '<div id="cap-room-box" data-tv="room"></div>';   // (pages-makeroom.js, worked out when it is shown)
      h += '<div class="card flush" data-tv="cap"><h2>League cap table</h2><div class="hint">Committed salary, and what is left under the cap in the column\'s heading. ' + U.hue('Red') + ' = over it. IR and Minors slots don\'t count this season (the amount is under it). ⇄ = a team that traded cap space, so its own cap differs. Click a team for its chart.</div><div id="cap-league" class="u-pad"></div>' +
        '<details class="fine u-pad u-padb"><summary>Where the caps and salaries come from</summary><p>' + esc(DP.meta.capNote || '') + ' ' + DP.sy(0) + ' salaries from Fantrax, later seasons from the contract sheet. Contract types: BID, RFA1, ELC1 (' + U.rule('elc') + '), MNR ($0), FA. A dropped ' + U.rule('drop') + ' contract leaves ' + U.rule('dead') + ' dead cap for each remaining year; dropping an FA contract is free.</p></details></div>';
      h += '<div class="u-mt grid g2"><div class="card span2" data-tv="cap"><h2>Team cap by season</h2><div class="controls"><label>Team ' + ui.teamSelect('cap-team', t) + '</label></div><div id="cap-chart"></div></div>';
      var free = me ? E.rosters[me].filter(function (p) { return p.ct !== 'MNR' && p.sal26 > 0 && !E.deadCapCounts(p); }).sort(U.by(function (p) { return p.sal26; }, true)) : [];
      h += '<div class="card span2" data-tv="tools"><h2>Dead-cap calculator</h2><div class="controls"><label>Player <select id="dc-p" data-keep><option value="">Choose a contract…</option>' + E.P.filter(function (p) { return p.gm && p.sal26 > 0; }).sort(U.by(function (p) { return p.sal26; }, true)).map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.n + ' (' + U.teamName(p.gm) + ') ' + U.sal(p.sal26)) + '</option>'; }).join('') + '</select></label></div><div id="dc-out" class="small muted">Dropping a ' + U.rule('drop') + ' contract keeps ' + U.rule('dead') + ' of each remaining season\'s salary on your cap; dropping an FA contract costs nothing.</div>' + (free.length ? '<p class="small u-mb0" id="dc-free"><b>Free to drop on your team</b> (FA contracts, no dead cap): ' + free.map(function (p) { return ui.plink(p) + ' <span class="faint">' + U.sal(p.sal26) + '</span>'; }).join(', ') + '. MNR players are free to drop too.</p>' : '') + '</div>';
      h += '<div class="card span2" data-tv="tools"><h2>Cap hit penalties</h2><div class="hint">Dead cap already on the books, from the contract sheet, the drops seen in Fantrax and the commissioner\'s own list. It is counted in every cap-space number.</div><div id="cap-pen"></div></div>';
      h += '<details class="card fold span2" id="cap-opt" data-tv="tools"><summary><h2>Contract option calculator <span class="faint small">any player\'s next deal</span></h2></summary><div class="hint">' + (me ? 'Your own players: the <a href="#/offseason">Offseason Planner</a> has them all, with the cap space each choice leaves. ' : '') + 'Pick a player to see every option at his next decision (ELC up, RFA re-sign, or auction) with the model\'s pick. Or price a deal that dates from the ' + firstAuction() + ' auction by its salary, with the league formula (' + E.initFormula().base.map(function (b, i) { var x = E.initFormula().mult[i]; return (i + 1) + 'yr ' + (x === 1 ? '' : x) + 'S+' + b; }).join(', ') + ').</div>' +
        '<div class="controls"><label>Salary $M <input type="number" id="ext-s" data-keep step="0.1" min="0" value="3.0"></label><label>Formula <select id="ext-scale" data-keep><option value="ext2026">League formula (+' + U.usd(E.RULES.ext2026.base[0]) + ')</option><option value="ext2027">Sheet 2027 tab (+' + U.usd(E.RULES.ext2027.base[0]) + ')</option></select></label></div>' +
        '<div class="controls"><label>or player <select id="ext-p" data-keep><option value="">–</option>' + E.P.filter(function (p) { return p.gm && E.nextDecision(p); }).sort(U.by(function (p) { return p.n; })).map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.n + ' (' + U.teamName(p.gm) + ', ' + U.sal(p.sal26) + ')') + '</option>'; }).join('') + '</select></label></div><div id="ext-out"></div></details>';
      h += '</div>' + DP.sheetLink('cap');
      el.innerHTML = h;
      var roomQ = { team: hsh.q.team, need: hsh.q.need, for: hsh.q.for }, roomOn = false;
      var room = function (o) {
        if (o) { Object.assign(roomQ, o); U.setQuery(Object.assign({ view: 'room' }, roomQ)); }
        var rt = E.rosters[roomQ.team] ? roomQ.team : me, box = U.qs('#cap-room-box', el), was = document.activeElement && box.contains(document.activeElement) ? document.activeElement : null, C;
        if (!rt) { box.innerHTML = ui.teamAsk('the cheapest ways to free cap space'); return; }
        C = DP.makeRoom.card(rt, roomQ, rt === me); box.innerHTML = C.html; DP.makeRoom.wire(box, rt, C, rt === me, room);
        if (was) (was = was.id ? U.qs('#' + was.id, box) : was.dataset.mr ? U.qs('[data-mr="' + was.dataset.mr + '"]', box) : null) && was.focus({ preventScroll: true });
      };
      V.wire(el, function (v) { if (v === 'room' && !roomOn) { roomOn = true; room(); } });

      // league table
      // (on a phone narrower cells, so next season is on the screen too: a tester didn't know it was there)
      var PH = C.phone(), rows = E.teams.map(function (tm) { var c = E.teamCap(tm); return { t: tm, c: c }; });
      ui.table(U.qs('#cap-league', el), {
        rows: rows, sort: 'y' + over, csv: 'league-cap.csv', rowCls: function (r) { return r.t === me ? 'mine' : ''; },
        cols: [{ k: 't', l: 'Team', v: function (r) { return U.teamName(r.t); }, f: function (r) { return '<a href="' + U.hash('cap', null, { team: r.t }) + '">' + U.teamChip(r.t, { b: 1 }) + '</a>'; } }]
          .concat(E.YEARS.filter(function (_, i) { return i >= over && (i === over || rows.some(function (r) { return r.c[i].total > 0; })); }).map(function (y) {   // (a season nobody has signed anyone for is left out)
            var i = E.YEARS.indexOf(y), off = function (l, v, ps) { return v ? '<span title="' + esc(ps.map(function (p) { return p.n + ' ' + U.sal(p.cy[0]); }).join(', ')) + '">' + l + ' ' + U.m(v, 1) + '</span>' : ''; };
            return { k: 'y' + i, ph: i < 2 + over ? 1 : 0, l: (PH ? y.slice(2) : y) + ' · $' + E.capY(i) + 'M', cls: 'num', v: function (r) { return r.c[i].total; }, f: function (r) { var v = r.c[i].total; return '<span class="' + (r.c[i].space < 0 ? 'bad' : '') + '">' + U.m(v, 1) + '</span><br><span class="small faint">' + U.m(r.c[i].space) + ' left' + (r.c[i].adj ? (PH ? '<br>' : ' ') + 'of $' + r.c[i].cap + 'M <span title="' + esc(DP.capTradeNote(r.t).replace(/<[^>]+>/g, '')) + '">⇄</span>' : '') + '</span>' + (r.c[i].ir || r.c[i].mn ? '<br><span class="small faint">' + [off('IR', r.c[i].ir, r.c[i].irP), off('minors', r.c[i].mn, r.c[i].mnP)].filter(Boolean).join(PH ? '<br>' : ', ') + (PH ? '' : ' off') + '</span>' : ''); }, csv: function (r) { return r.c[i].total.toFixed(2); } };
          })).concat([{ k: 'n', l: 'Players', cls: 'num', v: function (r) { return E.rosters[r.t].length; } }])
      });
      // team chart
      function chart(tm) {
        var cap = E.teamCap(tm).slice(over), nx = cap[1 - over], types = ['BID', 'RFA1', 'ELC1', 'FA', 'MNR', 'Dead'];
        var series = types.map(function (ty) { return { name: ty === 'Dead' ? 'Dead cap' : ty, values: cap.map(function (y) { return y.byType[ty] || 0; }), color: C.CT[ty] }; }).filter(function (s) { return s.values.some(function (v) { return v > 0; }); });
        U.qs('#cap-chart', el).innerHTML = C.stacked(E.YEARS.slice(over).map(function (y) { return y.slice(2); }), series, { refLine: cap.map(function (y) { return y.cap; }), refLabel: 'cap', width: C.full(), height: 280, barW: 64, fmt: function (v) { return U.m(v); }, tickFmt: function (v) { return '$' + v + 'M'; }, title: 'Committed cap' }) +
          '<p class="small muted">' + esc(U.teamName(tm)) + ': ' + (over ? '' : U.m(cap[0].total) + ' committed in <span class="nw">' + DP.sy(0) + '</span>' + (cap[0].adj ? ' against its ' + DP.capTradeNote(tm) : '') + (cap[0].ir ? ' (plus ' + U.m(cap[0].ir) + ' on IR, off the cap)' : '') + ', ') + U.m(nx.total) + ' of $' + nx.cap + 'M in ' + DP.sy(1) + ' before re-signings and ELC graduations.</p>';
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
        if (p && best) hh += '<p class="small">' + (best.s > 0 ? 'Best value: <b>' + (best.i + 1) + '-year</b> extension (projected surplus ' + U.sm(best.s) + ', discounted).' : '<b class="bad">Every length projects negative surplus. Consider letting him go.</b>') + ' Market = ' + U.rule('min') + ' + projected WAR × ' + U.m(E.dollarPerWAR, 2) + '.</p>';
        U.qs('#ext-out', el).innerHTML = hh;
      }
      ['#ext-s', '#ext-scale', '#ext-p'].forEach(function (s) { U.qs(s, el).addEventListener('input', ext); U.qs(s, el).addEventListener('change', ext); });
      ext();
      var pen = (DP.league.penalties || []).filter(function (x) { return !me || true; });
      U.qs('#cap-pen', el).innerHTML = pen.length ? '<div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th>Player</th>' + E.YEARS.map(function (y) { return '<th class="num">' + y.slice(2) + '</th>'; }).join('') + '<th>Source</th></tr></thead><tbody>' + pen.map(function (x) {
        return '<tr class="' + (x.gm === me ? 'mine' : '') + '"><td>' + U.teamLabel(x.gm) + '</td><td>' + esc(x.n) + '</td>' + x.amt.map(function (a) { return '<td class="num bad">' + (a ? U.m(a) : '<span class="faint">–</span>') + '</td>'; }).join('') + '<td class="small muted cw-l">' + esc(x.src) + (x.note ? ': ' + esc(x.note.replace(/, no longer on the .* roster.*$/, ', no longer on that roster')) : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<p class="small muted">No cap hit penalties on record.</p>';
      U.qs('#dc-p', el).addEventListener('change', function (e) {
        var p = E.byId[e.target.value]; if (!p) return;
        // a player in an IR or Minors slot is already off this season's cap, so dropping him frees nothing now (the
        // calculator said "frees $0.50M" for a Minors player and "Cap saved $8.10M" for one on IR: cap audit 2026-12-13)
        // once the season is over the years that count start with the next one: its salary and dead cap aren't "this season" any more
        var y0 = E.seasonOver() ? 1 : 0, Y = E.YEARS.slice(y0), cy = p.cy.slice(y0), d = E.deadCap(p).slice(y0), off = !y0 && E.offCap(p), one = typeof cy[0] === 'number' && cy[0];
        U.qs('#dc-out', el).innerHTML = '<div class="tbl-wrap"><table class="t"><thead><tr><th><span class="sr-only">Season</span></th>' + Y.map(function (y) { return '<th class="num">' + y.slice(2) + '</th>'; }).join('') + '<th class="num">Total</th></tr></thead><tbody><tr><td>Salary</td>' + cy.map(function (v) { return '<td class="num">' + (typeof v === 'number' ? U.m(v) : '<span class="faint">' + esc(v || '–') + '</span>') + '</td>'; }).join('') + '<td></td></tr><tr><td><b>Dead cap if dropped</b></td>' + d.map(function (v) { return '<td class="num bad">' + (v ? U.m(v) : '–') + '</td>'; }).join('') + '<td class="num bad"><b>' + U.m(E.sum(d)) + '</b></td></tr><tr><td>Cap saved</td>' + cy.map(function (v, i) { var sv = typeof v === 'number' && v ? (i === 0 && off ? 0 : v) - d[i] : null; return sv === null ? '<td class="num">–</td>' : '<td class="num ' + (sv < 0 ? 'bad' : sv > 0 ? 'good' : '') + '">' + U.m(sv) + '</td>'; }).join('') + '<td></td></tr></tbody></table></div><p class="small muted">' + esc(p.n) + ' projects ' + U.fmt(p.WAR, 1) + ' WAR (market ' + U.m(p.mkt) + '). ' +
          (off ? 'He is ' + (off === 'IR' ? 'in an IR slot' : 'in a Minors slot') + ', so his salary is already off the ' + DP.sy(0) + ' cap: dropping him frees nothing this season' + (d[0] ? ' and adds ' + U.m(d[0]) + ' of dead cap.' : ' (no dead cap on his contract).') :
            !y0 ? 'Dropping frees ' + U.m(p.sal26 - d[0]) + ' this season.' :
            one ? 'The ' + DP.sy(0) + ' season is over, so the years left start with ' + DP.sy(1) + ': dropping frees ' + U.m(one - d[0]) + ' that season.' : 'His deal ended with the ' + DP.sy(0) + ' season: there is nothing left on it to drop.') + '</p>';
      });
    }
  };

  // the sheet's spelling of a name -> Fantrax's (as tools/build_data.py's aliases)
  var ALIAS = { matthewsavoie: 'mattsavoie' };
  // The contract sheet's own list of who needs a decision next summer against the decisions the site works out from the
  // league's rules (the Offseason Planner shows those). Both should name the same players; Commissioner Checks says when
  // they don't. A player dropped since the sheet was made has no decision and is left out.
  // players whose contract type isn't the same on Fantrax and on the contract sheet: [{ p, t: "Fantrax BID $0.00M, the sheet MNR" }].
  // The site follows Fantrax (tools/build_data.py marks them); Commissioner Checks and Data & Updates name them
  DP.typeClash = function () {
    var E = DP.E, mn = E.RULES.minSalary;
    return E.P.filter(function (p) { return p.gm && p.c && p.c.sct && p.c.sct !== p.ct; }).map(function (p) {
      return { p: p, t: 'Fantrax ' + p.ct + ' ' + U.sal(p.sal26) + ', the sheet ' + p.c.sct + (p.ct === 'BID' && p.sal26 < mn ? ' (a BID contract below the ' + U.m(mn) + ' minimum)' : '') };
    });
  };
  DP.sheetCalls = function () {
    var E = DP.E, acts = (DP.offseason || {}).act27 || [], on = {}, sheetOnly = [];
    var norm = function (s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, ''); };
    var has = function (p) { var d = E.nextDecision(p); return !!(p.gm && d && d.y === 1); };
    acts.forEach(function (a) {
      var k = norm(a.name), hit = E.P.filter(function (x) { var n = norm(x.n); return n === k || n === ALIAS[k]; }), p = hit.filter(function (x) { return x.gm; })[0];
      if (p) { on[p.id] = 1; if (!has(p)) sheetOnly.push(p); }
    });
    return { sheetOnly: sheetOnly, planOnly: acts.length ? E.P.filter(function (p) { return has(p) && !on[p.id]; }) : [] };
  };

  // best extension length (or drop) for a 2027 action player: discounted surplus vs market by term
  DP.resignCall = function (p, a) {
    var d0 = DP.E.nextDecision(p);
    if (d0 && d0.y === 1) {
      if (d0.why === 'age') return { label: 'UFA (' + U.rule('age') + '+)', cls: 'bad', s: 0 };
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

  // how the auction prices are worked out (Offseason Planner, Auction plan; how rough they are, E.auctionOff, stands over the player pool there)
  DP.priceNote = function () {
    var E = DP.E, A = E.auction, y = A && (A.y || E.Y0); if (!A) return '';   // (y: the auction the prices go by, engine.js calibrateAuction)
    if (A.none) return '<p class="small muted">' + E.auctionOff() + ' It takes at least ' + E.minSales() + ', two a team, on the contract sheet or on Fantrax; so far there ' + (A.sold === 1 ? 'is 1' : 'are ' + (A.sold || 'none')) + '.</p>';
    return '<p class="small muted">Price = ' + U.rule('min') + ' + ' + U.fmt(A.k, 3) + ' × (value over the next 3 seasons, in WAR, discounted) × price level. Fit on the ' + A.n + ' BID contracts signed in the ' + y + ' auction (' + U.m(A.spent, 0) + ' spent out of ' + U.m(A.space26, 0) + ' of space). In the 2026 auction owners paid about 3–4× more per projected win for players under 27 than for 31+ veterans, which the 3-season value captures. Price level = (league cap space ÷ ' + y + ' space) ÷ (value on the market ÷ ' + y + ' market). Range = middle half of ' + y + ' prices relative to the model.' + (y === 2026 ? ' Fitted to the 2026 auction and checked' : ' The method, fitted to the 2026 auction, was checked') + ' on the 2025 one at that summer\'s own price level: a little over half its contracts landed inside the range, but fewer among players estimated under $5M and more among the stars.' + (y === 2026 ? ' The 2026 auction had no true stars, so prices fitted to it are likely low for stars (the 2025 initial auction, when every team had full cap room, paid $17.4M for McDavid).' : '') + '</p>';
  };

  // ------------------------------------------------------------ next summer's decisions
  // the "Decisions" tab of the Offseason Planner (pages-planner.js): every call a team makes next summer, and who signs an ELC
  DP.decisionTables = function (el, t) {
    var E = DP.E;
    var h = '<div class="card"><h2>Decisions for summer ' + DP.yr(1) + '</h2><div class="hint">Players whose current deal ends after ' + DP.sy(0) + '. <b>Site\'s pick</b> = the option with the best projected surplus (market value − AAV, discounted), where that beats losing him. <b>Cheaper to win back at the auction</b> = his team\'s price there, with the hometown discount where it has one, is lower, if nobody outbids it. Click a player for the full option table.<details class="fold-in"><summary class="small">How each option is priced</summary><div class="u-mts"><b>ELC up</b>: ' + menuText(' · ') + ' · 1 more ELC year at ' + U.usd(E.RULES.elcExt) + ' (then UFA) · release. <b>RFA (auction formula)</b>: deals that date from the ' + firstAuction() + ' auction, priced with the league sheet formula (the +' + U.usd(E.initFormula().base[0]) + ' version; the sheet\'s 2027 tab used +' + U.usd(E.RULES.ext2027.base[0]) + '). <b>RFA (post-ELC)</b>: 2-6 yrs at ' + premText() + ' of a base that can\'t drop. Hometown discount: the team that has him continuously from the trade deadline until he becomes a free agent pays ' + U.rule('htd') + ' less than its winning bid at the auction' + (U.htdIf() ? ' (until the deadline, ' + esc(E.deadlineText()) + ', the hometown prices here assume his current team keeps him)' : '') + '. <b>UFA (' + U.rule('age') + '+)</b>: ' + U.rule('age') + ' or older on June 30, ' + DP.yr(1) + ', so no RFA rights.</div></details></div><div id="os-dec"></div></div>';
    h += '<div class="u-mt card"><h2>MNR graduations & ELCs</h2><div class="hint">Players who have reached, or are projected to reach, ' + E.RULES.gradSkater + ' career NHL GP (' + E.RULES.gradGoalie + ' for goalies) this season. They stay at $0 for the rest of ' + DP.sy(0) + ' and sign a ' + U.rule('elc') + ' ELC this coming offseason (or are dropped). ' + ui.icon('lock') + ' = in an Active slot in Fantrax now: if he graduates there he can\'t be sent back to the minors (graduating in the minors he can stay down, but once promoted he can\'t return).</div><div id="os-elc"></div></div>';
    el.innerHTML = h;
    var mine = function (p) { return p.gm && (!t || p.gm === t); };

    // decisions (grads: the graduates, in the table below. "No contract decisions next summer" stood over four ELCs to sign)
    var grads = E.P.filter(function (p) { return mine(p) && p.ct === 'MNR'; }).map(function (p) { return { p: p, g: E.graduation(p) }; }).filter(function (x) { return x.g.status === 'graduated' || x.g.week !== null; });
    var dec = E.P.filter(function (p) { var d = E.nextDecision(p); return mine(p) && d && d.y === 1; });
    ui.table(U.qs('#os-dec', el), {
      rows: dec, sort: 'war', csv: DP.yr(1) + '-decisions.csv', empty: grads.length ? 'No ELC or RFA deal comes up ' + (E.seasonOver() ? 'this' : 'next') + ' summer' + (t ? ' for this team' : '') + '. The prospects who graduate and need an ELC are in the next table.' : 'No contract decisions ' + (E.seasonOver() ? 'this' : 'next') + ' summer' + (t ? ' for this team' : '') + '.', search: function (p) { return p.n + ' ' + p.gm; },
      cols: [{ k: 'n', l: 'Player', v: function (p) { return p.n; }, f: function (p) { return ui.pcell(p); } }, { k: 'gm', l: 'GM', v: function (p) { return p.gm; }, f: function (p) { return U.teamLabel(p.gm); } },
        { k: 'now', l: 'Now', v: function (p) { return p.sal26; }, f: function (p) { return ui.pill(p.ct) + ' ' + U.sal(p.sal26); } },
        { k: 'age', l: 'Age 6/30/' + DP.yr(1).slice(2), cls: 'num', v: function (p) { return E.ageJune30(p, 1); }, f: function (p) { var a = E.ageJune30(p, 1); return '<span class="' + (a >= U.rule('age') ? 'bad' : '') + '">' + U.fmt(a, 1) + '</span>'; } },
        { k: 'kind', l: 'Situation', v: function (p) { return DP.nextLabel(p).t; }, f: function (p) { var x = DP.nextLabel(p); return '<span class="badge ' + x.cls + '">' + esc(x.t) + '</span>'; } },
        { k: 'war', l: 'WAR ' + DP.sy(1).slice(2), cls: 'num', v: function (p) { return p.yWar[1]; }, f: function (p) { return U.fmt(p.yWar[1], 1); } },
        { k: 'call', ph: 1, l: 'Site\'s pick', v: function (p) { var d = E.nextDecision(p); return d.pick ? d.pick.v : -1; }, f: function (p) { var c = DP.resignCall(p); var ch = c.price ? DP.cheaperBack(p, c.price) : ''; return '<span class="badge ' + c.cls + '">' + esc(c.label) + '</span>' + (ch ? '<br><span class="small">' + ch + '</span>' : ''); } },
        { k: 'sur', l: 'Surplus', cls: 'num', v: function (p) { var d = E.nextDecision(p); return d.pick ? d.pick.v : 0; }, f: function (p) { var d = E.nextDecision(p); return d.pick ? ui.delta(d.pick.v, 1) : '–'; } },
        { k: 'opt', l: 'Price by length', cls: 'cw-m', title: 'What each contract length costs a season under the league\'s rules', v: null, f: function (p) { var d = E.nextDecision(p); return d.why === 'age' || !(d.opts || []).length ? '<span class="faint">–</span>' : '<span class="yopts">' + d.opts.map(function (o) { return '<span><b>' + o.L + 'y</b> ' + U.m(o.price) + '</span>'; }).join(' ') + '</span>'; } },
        { k: 'auc', ph: 1, l: 'If auctioned', cls: 'num', title: 'Projected ' + DP.yr(1) + ' auction price if he is let go (and what his team would pay with the ' + U.rule('htd') + ' hometown discount)', v: function (p) { var a = E.auctionPrice(p, 1); return a ? a.mid : 0; }, f: function (p) { var a = E.auctionPrice(p, 1); return a ? U.m(a.mid) + ' <span class="faint small">' + a.term + 'y</span>' + (E.htdTeam(p) ? '<br><span class="small good" title="Hometown discount">HTD ' + U.m(E.htdPrice(a.mid)) + '</span>' + U.htdQ(p) : '') : '–'; } }]
    });

    // graduations
    ui.table(U.qs('#os-elc', el), {
      rows: grads, sort: 'wk', desc: false, page: 30, empty: 'Nobody has reached the limit, or is projected to this season.',
      cols: [{ k: 'n', l: 'Player', v: function (x) { return x.p.n; }, f: function (x) { return ui.pcell(x.p) + (x.p.fs === 'A' ? ' <span title="Active in Fantrax now: locked to the active roster once he graduates">' + ui.icon('lock') + ' </span>' : ''); } }, { k: 'gm', l: 'GM', v: function (x) { return x.p.gm; }, f: function (x) { return U.teamLabel(x.p.gm); } },
        { k: 'gp', l: 'Career GP', cls: 'num', v: function (x) { return x.g.cgp; }, f: function (x) { return x.g.cgp + '/' + x.g.thr; } },
        { k: 'wk', l: 'Grad week', cls: 'num', v: function (x) { return x.g.week === null ? -1 : x.g.week; }, f: function (x) { return x.g.status === 'graduated' ? 'already' : 'wk ' + (x.g.week + 1); } },
        { k: 'w27', l: 'WAR ' + DP.sy(1).slice(2), cls: 'num', v: function (x) { return x.p.yWar[1]; }, f: function (x) { return U.fmt(x.p.yWar[1], 1); } },
        { k: 'call', l: 'Call', v: function (x) { return x.p.DV; }, f: function (x) { var ch = DP.cheaperBack(x.p, E.RULES.elcSalary); return (x.p.DV > 0.5 || E.RULES.minSalary + Math.max(0, x.p.yWar[1]) * E.dpwY(1) >= E.RULES.elcSalary ? '<span class="badge good">Sign ELC</span>' : '<span class="badge" title="Projected a little below what an ELC costs. The cap numbers count him as signed all the same: teams have signed 16 of 17 graduates, and as a group they were worth it">Sign ELC, a close call</span>') + (ch ? '<br><span class="small">' + ch + '</span>' : ''); } }]
    });
  };
})();
