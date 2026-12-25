/* Dynasty Puck HQ - Hot & Cold: every player's last 14 days of NHL games (real stats, published nightly as p.l14)
   against his own projection, valued in this league's categories. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var MIN_S = 3, MIN_G = 2;
  // green or red for a change as it is written: what reads "0.0" or "0%" is neither (Steven Stamkos, +0.04, stood in green on December 21, 2026)
  function tone(x, d) { var s = U.sgn(x, d); return s.charAt(0) === '+' ? 'good' : /^[-−]/.test(s) ? 'bad' : ''; }

  // category value of a skater's per-game rates [PtD, G, A, PIM, SOG, STP, Hit, Blk, Tk, Cor], with the weekly
  // category weights the lineup optimizer uses (so a hit and a goal are weighed the way this league scores them)
  function skValue(r) {
    var w = DP.E.W8;
    return w.PtD * r[0] + w.G * r[1] + w.A * r[2] + w.GA2 * (2 * r[1] + r[2]) + w.PIM * r[3] + w.SOG * r[4] + w.STP * r[5] + w.Hit * r[6] + w.Blk * r[7] + w.Tk * r[8] + w.Cor * r[9];
  }
  function rates(a) { var gp = a[0] || 0; return gp ? a.slice(1, 11).map(function (x) { return x / gp; }) : null; }
  // the projection he is measured against: the preseason one when the season has started (p.pre), else p26
  function projOf(p) { return p.pre || p.p26; }
  DP.formOf = function (p) {
    if (!p.l14) return null;
    var L = p.l14, P = projOf(p);
    if (p.G) {
      if (L[0] < MIN_G || !P || !P[0]) return null;
      // no usable projected save % (e.g. no projection this season): measure him against the league average instead
      var svP = P[3] > 1 ? P[3] / 1000 : P[3], lgAvg = !(svP > 0.8 && svP < 1), sa = L[6] || 0, sv = L[3], lv = ((DP.league.ros || {}).tk || {}).proj || {};
      if (lgAvg) svP = DP.E.lg.sv;
      // the preseason save % at this season's scoring level, as the Player Rater and the rest-of-season rates have it: goals go
      // in on more shots than the projections said, so every goalie was measured against a save % the league isn't reaching
      else if (p.pre) svP = 1 - (1 - svP) * (lv.GoalsPerShot || 1);
      return { kind: 'G', gp: L[0], w: L[1], gaa: L[2], sv: sv, sho: L[4], sa: sa, svP: svP, lgAvg: lgAvg, gaaP: P[2] > 0 ? P[2] * (p.pre ? lv.GAA || 1 : 1) : DP.E.lg.gaa, gsax: sa * (sv - svP), pct: sv - svP };
    }
    if (L[0] < MIN_S || !P || !P[0]) return null;
    var r14 = rates(L), rP = rates(P), v14 = skValue(r14), vP = skValue(rP);
    return { kind: 'S', gp: L[0], r14: r14, rP: rP, v14: v14, vP: vP, pct: vP > 0 ? v14 / vP - 1 : null, extra: (v14 - vP) * L[0] };
  };
  DP.formBadge = function (p) {
    var f = DP.formOf(p); if (!f) return '';
    if (f.kind === 'S') return f.gp >= 4 && f.pct >= 0.4 ? '<span class="badge warn" title="Last 14 days ' + U.pct(f.pct) + ' above his projection in our categories">' + ui.icon('flame') + ' hot</span>' : f.gp >= 4 && f.pct <= -0.4 && f.vP > 0 ? '<span class="badge info" title="Last 14 days ' + U.pct(-f.pct) + ' below his projection in our categories">' + ui.icon('snow') + ' cold</span>' : '';
    return f.gp >= 3 && f.gsax >= 4 ? '<span class="badge warn">' + ui.icon('flame') + ' hot</span>' : f.gp >= 3 && f.gsax <= -4 ? '<span class="badge info">' + ui.icon('snow') + ' cold</span>' : '';
  };
  DP.formLine = function (p) {
    var L = p.l14, F = DP.league.form; if (!L || !F) return '';
    var span = U.date(new Date(F.from + 'T12:00:00Z')) + ' – ' + U.date(new Date(F.to + 'T12:00:00Z')), f = DP.formOf(p);
    var line = p.G ? L[0] + ' GP, ' + L[1] + ' W, ' + (L[2] || 0).toFixed(2) + ' GAA, ' + U.rate(L[3]) + ' SV%, ' + L[4] + ' SO'
      : L[0] + ' GP, ' + L[2] + ' G, ' + L[3] + ' A, ' + L[5] + ' SOG, ' + L[7] + ' Hit, ' + L[8] + ' Blk, ' + L[4] + ' PIM' + (L[6] ? ', ' + L[6] + ' STP' : '');
    var vs = !f ? '' : f.kind === 'S' && f.pct !== null ? ' · <b class="' + tone(f.pct * 100, 0) + '">' + U.sgn(f.pct * 100, 0) + '%</b> vs his projection in our categories' : f.kind === 'G' ? ' · <b class="' + tone(f.gsax, 1) + '">' + U.sgn(f.gsax, 1) + '</b> goals saved vs his projected SV%' : '';
    return '<p class="u-mts small"><b>Last 14 days</b> (' + esc(span) + '): ' + line + vs + ' ' + DP.formBadge(p) + ' <a href="#/form">Hot & cold →</a></p>';
  };

  // goalies' quality starts from the nightly game logs (DP.streaks, tools/research/game_log.py); one who hasn't played in 7+ days is marked
  function starts(box, S, me) {
    var E = DP.E, d0 = Date.parse(S.day0 + 'T12:00:00Z'), lq = DP.lgQsPct(S);
    var date = function (d) { return new Date(d0 + d * 864e5).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }); };
    var gone = function (p, last) { var idle = DP.streakIdle(p, S, last); return idle !== null && idle > 7; };
    var rows = E.P.filter(function (p) { var v = p.G && S.gk[p.id]; return v && v[0] >= 3; }).map(function (p) { var v = S.gk[p.id]; return { p: p, v: v, pct: v[1] / v[0] }; });
    var h = '<div class="u-mt card flush"><h2>Quality starts</h2><div class="hint">' + esc(DP.qsDef(S)) + (lq ? ' League rate this season: ' + Math.round(100 * lq) + '% of starts.' : '') + ' Goalies with 3+ starts, through ' + esc(date(Math.max.apply(null, Object.keys(S.teamLast).map(function (t) { return S.teamLast[t]; })))) + '; one who hasn\'t played in 7+ days has the date of his last game.</div><div id="fm-qs" class="u-pad u-padb"></div></div>';
    box.innerHTML = h;
    ui.table(U.qs('#fm-qs', box), {
      rows: rows, sort: 'qs', csv: 'quality-starts.csv', keepQ: ['k'], search: function (r) { return r.p.n + ' ' + r.p.t; },
      rowCls: function (r) { return r.p.gm && r.p.gm === me ? 'mine' : ''; },
      filters: [{ l: 'Owner', opts: [['', 'Everyone'], ['mine', 'My team'], ['owned', 'Owned'], ['fa', 'Free agents']], fn: function (r, v) { return v === 'mine' ? r.p.gm === me : v === 'owned' ? !!r.p.gm : !r.p.gm; } }],
      cols: [
        { k: 'n', l: 'Goalie', v: function (r) { return r.p.n; }, f: function (r) { return ui.pcell(r.p, { pos: 1 }) + (!gone(r.p, r.v[8]) ? '' : ' <span class="faint small">last played ' + esc(date(r.v[8])) + '</span>'); } },
        { k: 'gm', l: 'Owner', v: function (r) { return r.p.gm || 'zz'; }, f: function (r) { return ui.owner(r.p); }, asc: true },
        { k: 'gs', l: 'GS', cls: 'num', v: function (r) { return r.v[0]; } },
        { k: 'qs', l: 'QS', cls: 'num', v: function (r) { return r.v[1]; } },
        { k: 'pct', l: 'QS%', cls: 'num', v: function (r) { return r.pct; }, f: function (r) { return '<b class="' + (lq && r.pct >= lq ? 'good' : 'bad') + '">' + Math.round(100 * r.pct) + '%</b>'; } },
        { k: 'rbs', l: 'RBS', cls: 'num', v: function (r) { return -r.v[2]; }, f: function (r) { return r.v[2]; }, title: 'Really bad starts (under .850)' },
        { k: 'l5', l: 'Last 5', cls: 'num', v: function (r) { return r.v[5] / (r.v[4] || 1); }, f: function (r) { return r.v[5] + '/' + r.v[4] + ' QS <span class="faint small">' + (r.v[6] ? U.rate((r.v[9] != null ? r.v[9] : r.v[6] - r.v[7]) / r.v[6]) : '–') + '</span>'; }, title: 'Quality starts in his last 5 starts, then his save % in them' },
        { k: 'ws', l: 'W streak', cls: 'num', v: function (r) { return r.v[3]; }, f: function (r) { return r.v[3] || '<span class="faint">–</span>'; }, title: 'Wins in a row in his latest starts' }
      ]
    });
  }
  // do streaks carry on? One sentence for the intro (DP.streaks.bt, streak_test() in tools/research/game_log.py): what happened the
  // night after the longest point streaks and goal droughts of this season, next to what the preseason projections said for those games
  function streakLine(S) {
    var B = S && S.bt, last = function (L) { var b = L && L[L.length - 1]; return b && b[2] >= 30 && b[5] ? b : null; }, pc = function (x) { return Math.round(100 * x) + '%'; };
    var t = B && last(B.pts), d = B && last(B.dry), out = [];
    if (t) out.push('after ' + t[0] + ' or more games in a row with a point, skaters got a point in the next one ' + pc(t[3] / t[2]) + ' of the time (' + pc(t[6] / t[5]) + ' projected)');
    if (d) out.push('after ' + d[0] + ' or more without a goal, scorers scored ' + pc(d[3] / d[2]) + ' of the time (' + pc(d[6] / d[5]) + ' projected)');
    return out.length ? 'This season, ' + out.join('; ') + '.' : '';
  }

  DP.pages.form = {
    title: 'Buy or Sell',
    render: function (el, hsh) {
      var E = DP.E, me = DP.state.team, F = DP.league.form, q = hsh.q, k = q.k === 'G' ? 'G' : 'S';
      var h = '<div class="page-head"><h1>' + DP.pageHead('form') + '</h1><p class="sub">Every player\'s last 14 days of NHL games against his own projection, in our 15 categories. What already happened, not a forecast: so far this season, a hot two weeks said no more about the next week than the season-long projection does.' + (k === 'S' ? ' <span id="fm-do">' + streakLine(DP.streaks) + '</span>' : '') + '</p></div>';
      if (!F) { el.innerHTML = h + '<div class="callout">No recent games published yet. This fills in every night once games are played.</div>'; return; }
      h += '<p class="small muted"><b>' + esc(U.date(new Date(F.from + 'T12:00:00Z'))) + ' – ' + esc(U.date(new Date(F.to + 'T12:00:00Z'))) + '</b>, ' + F.n + ' players with games. Is a scoring run luck? <a href="#/luck">Buy low, sell high</a> says.</p>';
      h += '<div class="controls">' + ui.choice('fm-k', 'Show', [['S', 'Skaters'], ['G', 'Goalies']], k) + '</div>';
      var rows = E.P.map(function (p) { var f = DP.formOf(p); return f && f.kind === k ? { p: p, f: f } : null; }).filter(Boolean);
      var line = function (r) {
        var f = r.f, p = r.p;
        if (k === 'G') return '<span class="small muted">' + f.gp + ' GP · ' + U.rate(f.sv) + ' SV% (' + (f.lgAvg ? 'league ' : 'proj ') + U.rate(f.svP) + ') · ' + (f.gaa || 0).toFixed(2) + ' GAA · ' + f.w + ' W</span>';
        var L = p.l14;
        return '<span class="small muted">' + f.gp + '\u00a0GP · ' + L[2] + 'G\u00a0' + L[3] + 'A · ' + L[5] + '\u00a0SOG · ' + L[7] + '\u00a0Hit · ' + L[8] + '\u00a0Blk</span>';
      };
      var score = function (r) { return k === 'G' ? r.f.gsax : r.f.extra; };
      var right = function (r) { return k === 'G' ? '<b class="' + tone(r.f.gsax, 1) + '">' + U.sgn(r.f.gsax, 1) + '</b><br><span class="small muted">goals saved</span>' : '<b class="' + tone(r.f.extra * 10, 1) + '">' + U.sgn(r.f.extra * 10, 1) + '</b><br><span class="small muted">' + (r.f.pct === null ? 'no projection' : U.sgn(r.f.pct * 100, 0) + '% vs projection') + '</span>'; };   // the number the lists go by first: +99%, +22%, +84% read like no order at all
      var li = function (n) { return function (r, i) { return '<li class="' + ui.xm(i, n) + '"><div class="fml">' + ui.pcell(r.p, { pos: 1 }) + '<div class="fmd">' + line(r) + (r.p.gm && r.p.gm !== me ? ' · ' + U.teamLabel(r.p.gm) : '') + '</div></div><span class="num fmr">' + right(r) + '</span></li>'; }; };
      var card = function (title, hint, list, n) { n = n || 5; return '<div class="card"><h2>' + title + '</h2><div class="hint">' + hint + '</div>' + (list.length ? '<ul class="list-plain fmlist">' + list.map(li(n)).join('') + '</ul>' + ui.xmore(list.length, n) : '<p class="small muted">Nobody yet.</p>') + '</div>'; };
      var meaningful = function (r) { return k === 'G' || r.f.vP >= 0.05; };
      var hot = rows.filter(function (r) { return score(r) > 0; }).sort(function (a, b) { return score(b) - score(a); });
      var cold = rows.filter(function (r) { return score(r) < 0 && meaningful(r) && r.f.gp >= (k === 'G' ? MIN_G : 4); }).sort(function (a, b) { return score(a) - score(b); });
      // (the "Form" of the table below)
      var FORM = 'By value above his own projection: a star\'s +20% can be worth more than a fourth-liner\'s +80%.';
      h += '<div class="grid g2">';
      if (me) {   // your own first: it stood under the two league lists, three screens down on a phone
        var mine = rows.filter(function (r) { return r.p.gm === me; }).sort(function (a, b) { return score(b) - score(a); });
        h += card(U.teamBadge(me) + ' Your hottest', 'With ' + (k === 'G' ? MIN_G : MIN_S) + '+ games.' + (k === 'S' ? ' ' + FORM : ''), mine.filter(function (r) { return score(r) > 0; }), 3) +
          card(U.teamBadge(me) + ' Your coldest', 'Coldest first. Who to sit goes by the projections, not by two weeks: <a href="#/team?at=tj-slots">your best lineup</a>.', mine.filter(function (r) { return score(r) <= 0; }).reverse(), 3);
      }
      h += card('Hottest', k === 'G' ? 'Goals saved above what his projected save % would allow on the shots he faced.' : me ? 'Everyone in the NHL, by the same number.' : FORM, hot.slice(0, 10));
      h += card('Coldest', k === 'G' ? 'Goals allowed above his projected save %.' : 'Furthest below his projection, among regulars (4+ games).', cold.slice(0, 10));
      // everybody, closed: the lists above answer the question (drawn when it is opened, or by a link to a view of the table)
      h += '</div><div id="fm-st"></div><details class="u-mt card flush fold" id="fm-all"' + (/(^|~~)fm-t~/.test(q.tv || '') ? ' open' : '') + '><summary><h2>Everyone <span class="small muted">' + rows.length + ' ' + (k === 'G' ? 'goalies' : 'skaters') + ', to search, filter and sort</span></h2></summary><div class="hint">Per-game numbers over the last 14 days next to his projection (the preseason projection once the season has started).</div><div id="fm-t" class="u-pad u-padb"></div></details>';
      el.innerHTML = h;
      U.qs('#fm-k', el).addEventListener('change', function (e) { DP.go('form', null, { k: e.target.value === 'G' ? 'G' : undefined }); });
      var ST = null, tbl, run = function (r) { var v = ST && ST.sk[r.p.id]; return !v ? null : v[1] >= 2 ? v[1] : v[6] >= 2 ? -v[6] : 0; };   // games in a row with a point (+) or without one (-)
      if (DP.loadStreaks) DP.loadStreaks(function (S) {
        if (!S || !document.body.contains(el)) return; ST = S;
        if (k === 'G') starts(U.qs('#fm-st', el), S, me); else { U.qs('#fm-do', el).textContent = streakLine(S); if (tbl) tbl.update(); }
      });
      var pg = function (r, i, d) { return U.fmt(r.f.r14[i], d === undefined ? 2 : d) + ' <span class="faint small">' + U.fmt(r.f.rP[i], d === undefined ? 2 : d) + '</span>'; };
      var colsS = [
        { k: 'n', l: 'Player', v: function (r) { return r.p.n; }, f: function (r) { return ui.pcell(r.p, { pos: 1 }); } },
        { k: 'gm', l: 'Owner', v: function (r) { return r.p.gm || 'zz'; }, f: function (r) { return ui.owner(r.p); }, asc: true },
        { k: 'gp', l: 'GP', cls: 'num', v: function (r) { return r.f.gp; } },
        { k: 'g', l: 'G/gp', cls: 'num', v: function (r) { return r.f.r14[1]; }, f: function (r) { return pg(r, 1); }, title: 'Last 14 days per game, then his projection per game' },
        { k: 'a', l: 'A/gp', cls: 'num', v: function (r) { return r.f.r14[2]; }, f: function (r) { return pg(r, 2); } },
        { k: 'sog', l: 'SOG/gp', cls: 'num', v: function (r) { return r.f.r14[4]; }, f: function (r) { return pg(r, 4, 1); } },
        { k: 'hit', l: 'Hit/gp', cls: 'num', v: function (r) { return r.f.r14[6]; }, f: function (r) { return pg(r, 6, 1); } },
        { k: 'blk', l: 'Blk/gp', cls: 'num', v: function (r) { return r.f.r14[7]; }, f: function (r) { return pg(r, 7, 1); } },
        { k: 'toi', l: 'TOI', cls: 'num', v: function (r) { return r.p.i14 ? r.p.i14[0] : -1; }, f: function (r) { var o = DP.iceOf ? DP.iceOf(r.p) : null; return o && o.toi14 !== null ? DP.mmss(o.toi14) + ' <span class="faint small">' + DP.mmss(o.toi) + '</span>' : '<span class="faint">–</span>'; }, title: 'Ice time per game, last 14 days, then his season average' },
        { k: 'run', l: 'Streak', cls: 'num', v: run, f: function (r) { var n = run(r); return n === null || n === 0 ? '<span class="faint">–</span>' : n > 0 ? '<span class="good">' + n + ' with a point</span>' : '<span class="bad">' + (-n) + ' without</span>'; }, title: 'Games in a row with a point, or without one, up to the player\'s latest game' },
        { k: 'pct', ph: 1, l: 'vs proj', cls: 'num', v: function (r) { return r.f.pct; }, f: function (r) { return r.f.pct === null ? '–' : '<b class="' + tone(r.f.pct * 100, 0) + '">' + U.sgn(r.f.pct * 100, 0) + '%</b>'; }, title: 'Category value per game, last 14 days vs his projection' },
        { k: 'extra', ph: 1, l: 'Form', cls: 'num', v: function (r) { return r.f.extra; }, f: function (r) { return ui.delta(r.f.extra * 10, 1); }, title: 'Category value above projection over the stretch (×10)' }
      ];
      var colsG = [
        { k: 'n', l: 'Goalie', v: function (r) { return r.p.n; }, f: function (r) { return ui.pcell(r.p, { pos: 1 }); } },
        { k: 'gm', l: 'Owner', v: function (r) { return r.p.gm || 'zz'; }, f: function (r) { return ui.owner(r.p); }, asc: true },
        { k: 'gp', l: 'GP', cls: 'num', v: function (r) { return r.f.gp; } },
        { k: 'w', l: 'W', cls: 'num', v: function (r) { return r.f.w; } },
        { k: 'gaa', l: 'GAA', cls: 'num', v: function (r) { return -r.f.gaa; }, f: function (r) { return (r.f.gaa || 0).toFixed(2) + ' <span class="faint small">' + (r.f.gaaP || 0).toFixed(2) + '</span>'; } },
        { k: 'sv', l: 'SV%', cls: 'num', v: function (r) { return r.f.sv; }, f: function (r) { return U.rate(r.f.sv) + ' <span class="faint small">' + U.rate(r.f.svP) + '</span>'; } },
        { k: 'gsax', l: 'Goals saved vs proj', cls: 'num', v: function (r) { return r.f.gsax; }, f: function (r) { return '<b>' + ui.delta(r.f.gsax, 1) + '</b>'; } }
      ];
      var all = U.qs('#fm-all', el), draw = function () { if (all.open && !tbl) tbl = ui.table(U.qs('#fm-t', el), {
        rows: rows, keepQ: ['k'], sort: k === 'G' ? 'gsax' : 'extra', csv: 'hot-cold-' + (k === 'G' ? 'goalies' : 'skaters') + '.csv', search: function (r) { return r.p.n + ' ' + r.p.t; },
        rowCls: function (r) { return r.p.gm && r.p.gm === me ? 'mine' : ''; },
        filters: [{ l: 'Owner', opts: [['', 'Everyone'], ['mine', 'My team'], ['owned', 'Owned'], ['fa', 'Free agents']], fn: function (r, v) { return v === 'mine' ? r.p.gm === me : v === 'owned' ? !!r.p.gm : !r.p.gm; } }]
          .concat(k === 'S' ? [{ l: 'Pos', opts: [['', 'All'], ['F', 'F'], ['D', 'D']], fn: function (r, v) { return v === 'D' ? r.p.D || r.p.fd : !r.p.D; } }] : []),
        cols: k === 'G' ? colsG : colsS
      }); };
      all.addEventListener('toggle', draw); draw();
    }
  };
})();
