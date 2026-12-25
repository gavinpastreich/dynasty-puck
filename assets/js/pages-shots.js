/* Dynasty Puck HQ - Shot Quality: expected goals and scoring chances from MoneyPuck.com (data/mp.js, DP.mp, written
   nightly by tools/research/moneypuck.py from MoneyPuck's public season summaries; non-commercial use, credited on
   every view). Information only: no model reads it (docs/BUILD_NOTES.md "Shot quality from MoneyPuck.com").
   DP.mp.sk[id] = [GP, ixG, G, SOG, HD shots, HD goals, HD ixG, on-ice xG% 5v5, PP ixG (5 on 4), on-ice GF, on-ice xGF, TOI min]
   DP.mp.gk[id] = [GP, shots on goal against, GA, xGA, HD shots, HD GA, HD xGA]
   Also NHL EDGE tracking (data/edge.js, DP.edge, written nightly by tools/research/nhl_edge.py from the NHL's public EDGE
   summaries; the NHL's own percentiles): the player-page line. (The Shot Quality page itself, with the "Speed & zone time"
   view, is put away in assets/js/parked/shots.js; Buy Low / Sell High shows the MoneyPuck numbers.)
   Also "Advanced" on a player's page: his lines or pairs, and a goalie's team's share of the shots (below).
   DP.edge.sk[id] = [GP, top speed mph, pct, bursts 20+ mph, pct, hardest shot mph, pct, OZ share of EV time, pct,
   HD shots on goal, pct, HD goals, pct, distance (mi), pct]; DP.edge.gk[id] = [GP, HD SV%, pct, HD shots, goal support/GP,
   pct, share of starts at .900+, pct, SV%, pct] */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui;
  DP.pages = DP.pages || {};
  var MIN_GP = 10;
  var CREDIT = '<span class="mp-credit small">Data: <a href="https://moneypuck.com" target="_blank" rel="noopener">MoneyPuck.com</a></span>';
  DP.mpCredit = CREDIT;   // must stand under every table or line that shows a MoneyPuck number

  // a file of the season before (a new season has none until its first games): nothing, rather than last season's numbers
  var now = function (X) { return X && +X.season === +DP.meta.seasonId ? X : null; };
  // load data/mp.js once (not part of the app's first load); cb(DP.mp or null)
  var wait = null;
  DP.loadMP = function (cb) {
    if (DP.mp || DP._mpFailed) return cb(DP.mp || null);
    if (wait) { wait.push(cb); return; }
    wait = [cb];
    var end = function () { var w = wait || []; wait = null; if (!(DP.mp = now(DP.mp))) DP._mpFailed = true; w.forEach(function (f) { f(DP.mp || null); }); };
    var s = document.createElement('script');
    s.src = 'data/mp.js?v=' + encodeURIComponent((DP.meta && DP.meta.built) || '');
    s.onload = end; s.onerror = function () { DP._mpFailed = true; end(); };
    document.head.appendChild(s);
  };

  // one row per skater / goalie with the derived numbers; percentiles within F / D / G with MIN_GP+ games
  var cache = null;
  DP.mpRows = function () {
    var M = DP.mp; if (!M) return null;
    if (cache && cache.M === M && cache.v === DP.E.version) return cache;
    // the difference (d, gsax) is taken from the expected goals as they stand beside it, with one decimal: 9 goals on 7.8 expected is +1.2, not +1.3 (7.75)
    var sk = [], gk = [], shown = function (v) { return +U.fmt(v, 1); };
    Object.keys(M.sk).forEach(function (id) {
      var p = DP.E.byId[id], r = M.sk[id]; if (!p || p.G) return;
      var min = r[11] || 0;
      sk.push({ p: p, gp: r[0], xg: r[1], g: r[2], sog: r[3], hd: r[4], hdg: r[5], hdxg: r[6], xgf: r[7], ppxg: r[8], ongf: r[9], onxgf: r[10], toi: r[0] ? min / r[0] : 0,
        d: r[2] - shown(r[1]), xg60: min > 0 ? r[1] * 60 / min : 0, hdpg: r[0] ? r[4] / r[0] : 0, onluck: r[9] - r[10] });
    });
    Object.keys(M.gk).forEach(function (id) {
      var p = DP.E.byId[id], r = M.gk[id]; if (!p || !p.G) return;
      gk.push({ p: p, gp: r[0], sa: r[1], ga: r[2], xga: r[3], hd: r[4], hdga: r[5], hdxga: r[6], gsax: shown(r[3]) - r[2],
        sv: r[1] ? 1 - r[2] / r[1] : null, xsv: r[1] ? 1 - r[3] / r[1] : null, per100: r[1] ? (r[3] - r[2]) / r[1] * 100 : 0, hdsax: r[6] - r[5] });
    });
    var pct = function (rows, key, grp) {
      var by = {};
      rows.forEach(function (x) { if (x.gp >= MIN_GP) (by[grp(x)] = by[grp(x)] || []).push(x[key]); });
      Object.keys(by).forEach(function (k) { by[k].sort(function (a, b) { return a - b; }); });
      rows.forEach(function (x) {
        var a = by[grp(x)]; if (!a || !a.length || x.gp < MIN_GP) { x['pc_' + key] = null; return; }
        var lo = 0, hi = a.length; while (lo < hi) { var m = (lo + hi) >> 1; if (a[m] < x[key]) lo = m + 1; else hi = m; }
        x['pc_' + key] = lo / Math.max(1, a.length - 1);
      });
    };
    var pos = function (x) { return x.p.pos === 'D' ? 'D' : 'F'; };
    ['xg60', 'hdpg', 'xgf'].forEach(function (k) { pct(sk, k, pos); });
    pct(gk, 'per100', function () { return 'G'; });
    cache = { M: M, v: DP.E.version, sk: sk, gk: gk, byId: {} };
    sk.concat(gk).forEach(function (x) { cache.byId[x.p.id] = x; });
    return cache;
  };

  var sgn = function (d, dp) { return U.chg(d, dp === undefined ? 1 : dp); };
  var dCls = function (d, big) { return d >= big ? 'good' : d <= -big ? 'bad' : 'muted'; };
  var ord = function (v) { var n = Math.round(v * 100), s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'; return n + s; };
  var ep = function (v) { return Math.max(1, Math.min(99, Math.round(v * 100))) / 100; };   // a 0-1 percentile, shown 1st-99th (there is no 0th or 100th)
  var pc = function (v) { return v === null || v === undefined ? '' : ' <span class="faint">(' + ord(ep(v)) + ' pct)</span>'; };

  // when a file was fetched, for the player-page lines: they can be a game behind the rest of the page (the second data
  // audit, 2026-12-18: a fetch before the night's games ended is kept until the next one, 12-20 hours later)
  var asOf = function (X) { var d = X && X.fetched ? new Date(X.fetched) : null; return d && !isNaN(d) ? ' <span class="faint small">(as of ' + U.esc(U.tie(d.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))) + ')</span>' : ''; };
  DP.mpAsOf = function () { return DP.mp ? asOf(DP.mp) : ''; };
  // the one-line summary on a player page / card
  DP.shotLine = function (p) {
    var R = DP.mpRows(), x = R && R.byId[p.id]; if (!x) return '';
    if (p.G) {
      return '<span class="pct-k">' + ui.icon('target') + ' Shot quality</span> <b class="' + dCls(x.gsax, 3) + '">' + sgn(x.gsax) + '</b> goals saved above expected on ' + x.sa + ' shots (' + x.ga + ' allowed, ' + U.fmt(x.xga, 1) + ' expected from where the shots came from)' + pc(x.pc_per100) +
        '; high-danger attempts against (MoneyPuck\'s count: a 20% chance or better, misses included): ' + x.hdga + (x.hdga === 1 ? ' goal on ' : ' goals on ') + U.fmt(x.hdxga, 1) + ' expected' + asOf(DP.mp) + '. ' + CREDIT;
    }
    var bits = ['<b>' + x.g + '</b> goal' + (x.g === 1 ? '' : 's') + ' on <b>' + U.fmt(x.xg, 1) + '</b> expected (<b class="' + dCls(x.d, 3) + '">' + sgn(x.d) + '</b>)',
      U.fmt(x.xg60, 2) + ' expected goals per 60 min' + pc(x.pc_xg60),
      U.fmt(x.hdpg, 2) + ' high-danger attempts a game <span class="faint">(MoneyPuck\'s count: a 20% chance or better, misses included)</span>' + pc(x.pc_hdpg)];
    if (x.gp >= 5) bits.push('on-ice share of expected goals at 5 on 5 <b>' + U.pct(x.xgf) + '</b>');
    if (x.ppxg >= 0.5) bits.push('power play ' + U.fmt(x.ppxg, 1) + ' xG');
    return '<span class="pct-k">' + ui.icon('target') + ' Shot quality</span> ' + bits.join(' · ') + asOf(DP.mp) + '. ' + CREDIT;
  };
  // the same as a small table, for the card "More numbers" on a player's page (one long paragraph is hard to read there):
  // rows of [what, number, percentile or null, what it means]
  var numTable = function (title, icon, rows, foot) {
    return '<h4 class="mn-h">' + ui.icon(icon) + ' ' + title + '</h4><table class="t mn"><thead class="sr-only"><tr><th>What</th><th>Number</th><th>Percentile</th></tr></thead><tbody>' + rows.map(function (r) {
      return '<tr><td' + (r[3] ? ' title="' + U.esc(r[3]) + '"' : '') + '>' + r[0] + '</td><td class="num">' + r[1] + '</td><td class="mn-p">' + (r[2] === null || r[2] === undefined ? '' : '<div class="pbar">' + ui.meter(r[2], r[2] >= 0.75 ? 'good' : r[2] < 0.25 ? 'bad' : '', ord(r[2]) + ' percentile') + '<span class="small muted num">' + ord(r[2]) + '</span></div>') + '</td></tr>';
    }).join('') + '</tbody></table><p class="small muted mn-f">' + foot + '</p>';
  };
  // (MoneyPuck's "high danger" is an attempt that goes in one time in five or more, the NHL's every shot on goal from the slot and crease: about three times as
  // many. Both stand on this card, so each says which it is, in the row itself: a phone shows no hover text)
  DP.shotTable = function (p) {
    var R = DP.mpRows(), x = R && R.byId[p.id], q = function (v) { return v === null || v === undefined ? null : ep(v); }; if (!x) return '';
    var rows = [];
    if (p.G) rows.push(['Goals saved above expected', '<b class="' + dCls(x.gsax, 3) + '">' + sgn(x.gsax) + '</b>', q(x.pc_per100), 'Expected goals from where the shots came from, minus the goals he allowed'],
      ['Goals allowed on ' + x.sa + ' shots, ' + U.fmt(x.xga, 1) + ' expected', '<b>' + x.ga + '</b>', null], ['High-danger goals allowed (20%+ chances), ' + U.fmt(x.hdxga, 1) + ' expected', '<b>' + x.hdga + '</b>', null, 'High danger as MoneyPuck counts it: unblocked attempts, misses included, each with a 20% chance of a goal or better']);
    else {
      rows.push(['Goals, ' + U.fmt(x.xg, 1) + ' expected', '<b>' + x.g + '</b> (<b class="' + dCls(x.d, 3) + '">' + sgn(x.d) + '</b>)', null, 'What his shots were worth, given where and how they were taken'],
        ['Expected goals per 60 minutes', '<b>' + U.fmt(x.xg60, 2) + '</b>', q(x.pc_xg60)], ['High-danger attempts a game (20%+ chances)', '<b>' + U.fmt(x.hdpg, 2) + '</b>', q(x.pc_hdpg), 'As MoneyPuck counts them: unblocked, misses included, each with a 20% chance of a goal or better']);
      if (x.gp >= 5) rows.push(['Share of expected goals with him on, 5 on 5', '<b>' + U.pct(x.xgf) + '</b>', q(x.pc_xgf), 'His team\'s expected goals, as a share of both teams\', while he is on the ice']);
      if (x.ppxg >= 0.5) rows.push(['Expected goals on the power play', '<b>' + U.fmt(x.ppxg, 1) + '</b>', null]);
    }
    return numTable('Shot quality', 'target', rows, 'Bars: among ' + (p.G ? 'goalies' : p.pos === 'D' ? 'defensemen' : 'forwards') + ' with ' + MIN_GP + '+ games' + asOf(DP.mp) + '. ' + CREDIT + ' · <a href="#/luck?sig=all' + (p.G ? '&k=G' : '') + '">Next to everyone else →</a>');
  };
  DP.fillShots = function (root) {
    if (!root) return;
    var boxes = U.qsa('[data-shots]', root).filter(function (b) { return !b.dataset.done; }); if (!boxes.length) return;
    DP.loadMP(function (M) {
      boxes.forEach(function (box) {
        box.dataset.done = '1'; if (!M || !document.body.contains(box)) return;
        var p = DP.E.byId[box.dataset.shots], t = box.dataset.as === 'table', h = !p ? '' : t ? DP.shotTable(p) : DP.shotLine(p);
        if (h) { box.innerHTML = t ? h : h + ' <a href="#/luck?sig=all' + (p.G ? '&k=G' : '') + '">Next to everyone else →</a>'; box.classList.add('on'); }
      });
    });
  };

  // ---- NHL EDGE: load data/edge.js once; the player-page line
  var ECREDIT = '<span class="mp-credit small">Data: <a href="https://edge.nhl.com" target="_blank" rel="noopener">NHL EDGE</a></span>';
  var ewait = null;
  DP.loadEdge = function (cb) {
    if (DP.edge || DP._edgeFailed) return cb(DP.edge || null);
    if (ewait) { ewait.push(cb); return; }
    ewait = [cb];
    var end = function () { var w = ewait || []; ewait = null; if (!(DP.edge = now(DP.edge))) DP._edgeFailed = true; w.forEach(function (f) { f(DP.edge || null); }); };
    var sc = document.createElement('script');
    sc.src = 'data/edge.js?v=' + encodeURIComponent((DP.meta && DP.meta.built) || '');
    sc.onload = end; sc.onerror = function () { DP._edgeFailed = true; end(); };
    document.head.appendChild(sc);
  };
  var epc = pc;   // the NHL's own percentiles, 0-1 as well
  DP.edgeLine = function (p) {
    var X = DP.edge; if (!X) return '';
    var r = p.G ? X.gk[p.id] : X.sk[p.id]; if (!r || !r[0]) return '';
    var bits = [];
    if (p.G) {
      if (r[1] !== null && r[3]) bits.push('high-danger save % <b>' + U.rate(r[1]) + '</b> on ' + r[3] + ' shots on goal from the slot and crease' + epc(r[2]));
      if (r[4] !== null) bits.push('goal support <b>' + U.fmt(r[4], 2) + '</b> a game' + epc(r[5]) + ' <span class="faint">= the goals his team scores for him, which drive Wins</span>');
      if (r[6] !== null) bits.push('<b>' + U.pct(r[6]) + '</b> of starts at .900 or better' + epc(r[7]));
    } else {
      if (r[1]) bits.push('top speed <b>' + U.fmt(r[1], 1) + ' mph</b>' + epc(r[2]));
      if (r[3] !== null) bits.push('<b>' + r[3] + '</b> bursts over 20 mph, ' + U.fmt(r[3] / r[0], 1) + ' a game' + epc(r[4]));
      if (r[5]) bits.push('hardest shot <b>' + U.fmt(r[5], 1) + ' mph</b>' + epc(r[6]));
      if (r[7] !== null) bits.push('<b>' + U.pct(r[7]) + '</b> of even-strength time in the offensive zone' + epc(r[8]));
      if (r[9] !== null) bits.push('<b>' + r[9] + '</b> high-danger shots on goal <span class="faint">(EDGE\'s count: the slot and crease, on goal only)</span>' + epc(r[10]) + ', <b>' + r[11] + '</b> goal' + (r[11] === 1 ? '' : 's') + ' from there');
    }
    return bits.length ? '<span class="pct-k">' + ui.icon('bolt') + ' NHL EDGE</span> ' + bits.join(' · ') + asOf(X) + '. ' + ECREDIT : '';
  };
  DP.edgeTable = function (p) {
    var X = DP.edge, r = X && (p.G ? X.gk[p.id] : X.sk[p.id]), rows = []; if (!r || !r[0]) return '';
    var row = function (l, v, q, t) { rows.push([l, v, q === null || q === undefined ? null : ep(q), t]); }, b = function (x) { return '<b>' + x + '</b>'; };
    if (p.G) {
      if (r[1] !== null && r[3]) row('High-danger save % (slot and crease), ' + r[3] + ' shots', b(U.rate(r[1])), r[2], 'As the NHL counts them: shots on goal from the slot and crease');
      if (r[4] !== null) row('Goal support a game', b(U.fmt(r[4], 2)), r[5], 'The goals his team scores for him, which drive Wins');
      if (r[6] !== null) row('Starts at .900 or better', b(U.pct(r[6])), r[7]);
    } else {
      if (r[1]) row('Top speed', b(U.fmt(r[1], 1) + ' mph'), r[2]);
      if (r[3] !== null) row('Bursts over 20 mph', b(r[3]) + ', ' + U.fmt(r[3] / r[0], 1) + ' a game', r[4]);
      if (r[5]) row('Hardest shot', b(U.fmt(r[5], 1) + ' mph'), r[6]);
      if (r[7] !== null) row('Even-strength time in the offensive zone', b(U.pct(r[7])), r[8]);
      if (r[9] !== null) row('High-danger shots on goal (slot and crease)', b(r[9]) + ', ' + r[11] + ' goal' + (r[11] === 1 ? '' : 's'), r[10], 'As the NHL counts them: on goal only');
    }
    return rows.length ? numTable(p.G ? 'Tracked by the NHL' : 'Speed, shot and zone time', 'bolt', rows, 'Bars: the NHL\'s own percentiles' + asOf(X) + '. ' + ECREDIT) : '';
  };
  DP.fillEdge = function (root) {
    if (!root) return;
    var boxes = U.qsa('[data-edge]', root).filter(function (b) { return !b.dataset.done; }); if (!boxes.length) return;
    DP.loadEdge(function (X) {
      boxes.forEach(function (box) {
        box.dataset.done = '1'; if (!X || !document.body.contains(box)) return;
        var p = DP.E.byId[box.dataset.edge], h = !p ? '' : box.dataset.as === 'table' ? DP.edgeTable(p) : DP.edgeLine(p);
        if (h) { box.innerHTML = h; box.classList.add('on'); }
      });
    });
  };

  // ---- "Advanced" on a player's page, closed (inside "More numbers" on a phone, which is closed itself): a skater's lines or pairs
  // with 100+ minutes at 5 on 5 (data/mplines.js, DP.mpl.u rows: ["F" or "D", NHL team, [NHL ids], games, minutes, goals for, expected,
  // goals against, expected], nightly from tools/research/mp_lines.py), a goalie's team's share of the shot attempts (data/nhlteams.js).
  // Nothing is loaded before somebody looks. Information only: no model reads either (Rules & Methods, section 67)
  var lwait = null;
  DP.loadMpl = function (cb) {
    if (DP.mpl || DP._mplFailed) return cb(DP.mpl || null);
    if (lwait) { lwait.push(cb); return; }
    lwait = [cb];
    var end = function () { var w = lwait || []; lwait = null; if (!(DP.mpl = now(DP.mpl))) DP._mplFailed = true; w.forEach(function (f) { f(DP.mpl || null); }); };
    var s = document.createElement('script');
    s.src = 'data/mplines.js?v=' + encodeURIComponent((DP.meta && DP.meta.built) || '');
    s.onload = end; s.onerror = end;
    document.head.appendChild(s);
  };
  var LATER = '<p class="muted">Nothing here yet: it comes with the nightly update.</p>';
  DP.linesText = function (p) {
    var X = DP.mpl, D = p.slot === 'D'; if (!X || !X.u) return LATER;
    var by = {}; DP.E.P.forEach(function (q) { if (q.nhl) by[q.nhl] = q; });
    var names = function (ids) { return ids.filter(function (i) { return i !== p.nhl; }).map(function (i) { return by[i] ? ui.plink(by[i]) : 'a player not on the site'; }).join(' and '); };
    var L = X.u.filter(function (u) { return u[2].indexOf(p.nhl) >= 0; });   // (the file has the most minutes first)
    if (!L.length) return '<p>' + (D ? 'No partner has' : 'No line of his has') + ' played ' + X.min + ' minutes at 5 on 5 with him' + asOf(X) + '. ' + CREDIT + '</p>';
    return L.map(function (u) {
      return '<p>With ' + names(u[2]) + (u[1] !== p.nt ? ' (for ' + U.esc(u[1]) + ')' : '') + ': <b>' + u[4] + '</b> minutes, <b>' + u[5] + '</b> goal' + (u[5] === 1 ? '' : 's') + ' for and <b>' + u[7] + '</b> against, on chances worth ' + U.fmt(u[6], 1) + ' and ' + U.fmt(u[8], 1) + '.</p>';
    }).join('') + '<p class="muted">' + (D ? 'His pairs' : 'His lines') + ' with ' + X.min + ' minutes or more together at 5 on 5' + asOf(X) + '. It tells you what happened, and little about what comes next: the lines that score the most come most of the way back to the others the year after. ' + CREDIT + '</p>';
  };
  DP.teamShotsText = function (p, N) {
    var t = N && N.t && p.nt ? N.t[p.nt] : null; if (!t || !t.sat) return LATER;
    var rank = 1 + Object.keys(N.t).filter(function (k) { return N.t[k].sat > t.sat; }).length;
    return '<p>His team, the ' + U.esc(t.n) + ', takes <b>' + U.pct(t.sat, 1) + '</b> of the shot attempts at 5 on 5 in its games, ' + U.ord(rank) + ' of the ' + Object.keys(N.t).length + ' teams. <span class="muted">Goalies of teams that shoot more than they allow won a little more than projected over nine past seasons. This season it isn\'t clear yet, so his projection leaves it out.</span> <span class="mp-credit small">Data: <a href="https://www.nhl.com/stats/teams" target="_blank" rel="noopener">NHL</a></span></p>';
  };
  DP.advBox = function (p, plain) {   // plain: it stands in a card that is closed already
    var name = 'Advanced: ' + (p.G ? 'his team\'s shots' : p.slot === 'D' ? 'how his pair has done' : 'how his line has done'), body = '<div class="small" aria-live="polite"></div>';
    return plain ? '<div class="pc-adv" data-adv="' + U.esc(p.id) + '"><p class="pct-k">' + name + '</p>' + body + '</div>' : '<details class="fold-in pc-adv" data-adv="' + U.esc(p.id) + '"><summary>' + name + '</summary>' + body + '</details>';
  };
  DP.fillAdv = function (root) {
    U.qsa('[data-adv]', root).forEach(function (box) {
      if (box.dataset.done) return; box.dataset.done = '1';
      var p = DP.E.byId[box.dataset.adv], to = U.qs('div', box), begun = false; if (!p) return;
      var go = function () {
        if (begun) return; begun = true; to.innerHTML = '<p class="muted">Loading…</p>';
        if (p.G) DP.loadNhlTeams(function (N) { to.innerHTML = DP.teamShotsText(p, N); }); else DP.loadMpl(function () { to.innerHTML = DP.linesText(p); });
      };
      if (box.tagName === 'DETAILS') box.addEventListener('toggle', function () { if (box.open) go(); });
      else if (!window.IntersectionObserver) go();
      else { var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); go(); } }); io.observe(box); }
    });
  };
})();
