/* Dynasty Puck HQ - Shot Quality: expected goals and scoring chances from MoneyPuck.com (data/mp.js, DP.mp, written
   nightly by tools/research/moneypuck.py from MoneyPuck's public season summaries; non-commercial use, credited on
   every view). Information only: no model reads it (docs/BUILD_NOTES.md "Shot quality from MoneyPuck.com").
   DP.mp.sk[id] = [GP, ixG, G, SOG, HD shots, HD goals, HD ixG, on-ice xG% 5v5, PP ixG (5 on 4), on-ice GF, on-ice xGF, TOI min]
   DP.mp.gk[id] = [GP, shots on goal against, GA, xGA, HD shots, HD GA, HD xGA]
   Also NHL EDGE tracking (data/edge.js, DP.edge, written nightly by tools/research/nhl_edge.py from the NHL's public EDGE
   summaries; the NHL's own percentiles): the player-page line and the "Speed & zone time" view (#/shots?k=E).
   DP.edge.sk[id] = [GP, top speed mph, pct, bursts 20+ mph, pct, hardest shot mph, pct, OZ share of EV time, pct,
   HD shots on goal, pct, HD goals, pct, distance (mi), pct]; DP.edge.gk[id] = [GP, HD SV%, pct, HD shots, goal support/GP,
   pct, share of starts at .900+, pct, SV%, pct] */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var MIN_GP = 10;
  var CREDIT = '<span class="mp-credit small">Data: <a href="https://moneypuck.com" target="_blank" rel="noopener">MoneyPuck.com</a></span>';
  DP.mpCredit = CREDIT;

  // load data/mp.js once (not part of the app's first load); cb(DP.mp or null)
  var wait = null;
  DP.loadMP = function (cb) {
    if (DP.mp || DP._mpFailed) return cb(DP.mp || null);
    if (wait) { wait.push(cb); return; }
    wait = [cb];
    var end = function () { var w = wait || []; wait = null; w.forEach(function (f) { f(DP.mp || null); }); };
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
    var sk = [], gk = [];
    Object.keys(M.sk).forEach(function (id) {
      var p = DP.E.byId[id], r = M.sk[id]; if (!p || p.G) return;
      var min = r[11] || 0;
      sk.push({ p: p, gp: r[0], xg: r[1], g: r[2], sog: r[3], hd: r[4], hdg: r[5], hdxg: r[6], xgf: r[7], ppxg: r[8], ongf: r[9], onxgf: r[10], toi: r[0] ? min / r[0] : 0,
        d: r[2] - r[1], xg60: min > 0 ? r[1] * 60 / min : 0, hdpg: r[0] ? r[4] / r[0] : 0, onluck: r[9] - r[10] });
    });
    Object.keys(M.gk).forEach(function (id) {
      var p = DP.E.byId[id], r = M.gk[id]; if (!p || !p.G) return;
      gk.push({ p: p, gp: r[0], sa: r[1], ga: r[2], xga: r[3], hd: r[4], hdga: r[5], hdxga: r[6], gsax: r[3] - r[2],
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

  var sgn = function (d, dp) { return (d >= 0 ? '+' : '−') + U.fmt(Math.abs(d), dp === undefined ? 1 : dp); };
  var dCls = function (d, big) { return d >= big ? 'good' : d <= -big ? 'bad' : 'muted'; };
  var ord = function (v) { var n = Math.round(v * 100), s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'; return n + s; };
  var pc = function (v) { return v === null || v === undefined ? '' : ' <span class="faint">(' + ord(v) + ' pct)</span>'; };

  // when a file was fetched, for the player-page lines: they can be a game behind the rest of the page (the second data
  // audit, 2026-12-18: a fetch before the night's games ended is kept until the next one, 12-20 hours later)
  var asOf = function (X) { var d = X && X.fetched ? new Date(X.fetched) : null; return d && !isNaN(d) ? ' <span class="faint small">(as of ' + U.esc(d.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + ')</span>' : ''; };
  // the one-line summary on a player page / card
  DP.shotLine = function (p) {
    var R = DP.mpRows(), x = R && R.byId[p.id]; if (!x) return '';
    if (p.G) {
      return '<span class="pct-k">' + ui.icon('target') + ' Shot quality</span> <b class="' + dCls(x.gsax, 3) + '">' + sgn(x.gsax) + '</b> goals saved above expected on ' + x.sa + ' shots (' + x.ga + ' allowed, ' + U.fmt(x.xga, 1) + ' expected from where the shots came from)' + pc(x.pc_per100) +
        '; high-danger attempts against (MoneyPuck\'s count: unblocked, misses included): ' + x.hdga + ' goals on ' + U.fmt(x.hdxga, 1) + ' expected' + asOf(DP.mp) + '. ' + CREDIT;
    }
    var bits = ['<b>' + x.g + '</b> goals on <b>' + U.fmt(x.xg, 1) + '</b> expected (<b class="' + dCls(x.d, 3) + '">' + sgn(x.d) + '</b>)',
      U.fmt(x.xg60, 2) + ' expected goals per 60 min' + pc(x.pc_xg60),
      U.fmt(x.hdpg, 2) + ' high-danger attempts a game <span class="faint">(MoneyPuck\'s count: unblocked, misses included)</span>' + pc(x.pc_hdpg)];
    if (x.gp >= 5) bits.push('on-ice share of expected goals at 5 on 5 <b>' + U.pct(x.xgf) + '</b>');
    if (x.ppxg >= 0.5) bits.push('power play ' + U.fmt(x.ppxg, 1) + ' xG');
    return '<span class="pct-k">' + ui.icon('target') + ' Shot quality</span> ' + bits.join(' · ') + asOf(DP.mp) + '. ' + CREDIT;
  };
  DP.fillShots = function (root) {
    if (!root) return;
    var boxes = U.qsa('[data-shots]', root).filter(function (b) { return !b.dataset.done; }); if (!boxes.length) return;
    DP.loadMP(function (M) {
      boxes.forEach(function (box) {
        box.dataset.done = '1'; if (!M || !document.body.contains(box)) return;
        var p = DP.E.byId[box.dataset.shots], h = p ? DP.shotLine(p) : '';
        if (h) { box.innerHTML = h + ' <a href="#/shots' + (p.G ? '?k=G' : '') + '">Shot Quality →</a>'; box.classList.add('on'); }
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
    var end = function () { var w = ewait || []; ewait = null; w.forEach(function (f) { f(DP.edge || null); }); };
    var sc = document.createElement('script');
    sc.src = 'data/edge.js?v=' + encodeURIComponent((DP.meta && DP.meta.built) || '');
    sc.onload = end; sc.onerror = function () { DP._edgeFailed = true; end(); };
    document.head.appendChild(sc);
  };
  var ep = function (v) { return Math.max(1, Math.min(99, Math.round(v * 100))) / 100; };   // the NHL's 0-1 percentile, shown 1st-99th
  var epc = function (v) { return v === null || v === undefined ? '' : ' <span class="faint">(' + ord(ep(v)) + ' pct)</span>'; };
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
  DP.fillEdge = function (root) {
    if (!root) return;
    var boxes = U.qsa('[data-edge]', root).filter(function (b) { return !b.dataset.done; }); if (!boxes.length) return;
    DP.loadEdge(function (X) {
      boxes.forEach(function (box) {
        box.dataset.done = '1'; if (!X || !document.body.contains(box)) return;
        var p = DP.E.byId[box.dataset.edge], h = p ? DP.edgeLine(p) : '';
        if (h) { box.innerHTML = h + ' <a href="#/shots?k=E">Speed & zone time →</a>'; box.classList.add('on'); }
      });
    });
  };

  DP.pages.shots = {
    title: 'Shot Quality',
    render: function (el, hsh) {
      var q = hsh.q || {};
      if (q.k === 'E') {
        el.innerHTML = '<div class="page-head"><h1>' + ui.icon('shots') + 'Shot Quality</h1></div><p class="muted">Loading NHL EDGE…</p>';
        DP.loadEdge(function (X) {
          if (!document.body.contains(el)) return;
          if (!X) { el.innerHTML = '<div class="page-head"><h1>' + ui.icon('shots') + 'Shot Quality</h1></div><div class="callout">The NHL EDGE file (data/edge.js) could not be loaded. It is fetched nightly; try again later.</div>'; return; }
          renderEdge(el, q, X);
        });
        return;
      }
      el.innerHTML = '<div class="page-head"><h1>' + ui.icon('shots') + 'Shot Quality</h1><p class="sub">Expected goals and scoring chances from MoneyPuck.com\'s shot model, which rates every shot by where and how it was taken. Use it to tell a real scorer from a hot streak, and to spot free agents who are getting chances.</p></div><p class="muted">Loading MoneyPuck data…</p>';
      DP.loadMP(function (M) {
        if (!document.body.contains(el)) return;
        if (!M) { el.innerHTML = '<div class="page-head"><h1>' + ui.icon('shots') + 'Shot Quality</h1></div><div class="callout">The MoneyPuck file (data/mp.js) could not be loaded. It is fetched nightly; try again later.</div>'; return; }
        render(el, q, DP.mpRows());
      });
    }
  };

  function wireSeg(el) {
    U.qsa('.seg [data-k]', el).forEach(function (b) { b.addEventListener('click', function () { location.hash = b.dataset.k === 'S' ? '#/shots' : '#/shots?k=' + b.dataset.k; }); });
  }
  function segHtml(kind) {
    return '<div class="controls"><div class="seg" role="group" aria-label="View">' + [['S', 'Skaters'], ['G', 'Goalies'], ['E', 'Speed & zone time']].map(function (x) { return '<button type="button" data-k="' + x[0] + '" class="' + (kind === x[0] ? 'on' : '') + '" aria-pressed="' + (kind === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div></div>';
  }
  // the NHL EDGE view: skaters' speed, shot and zone numbers; goalies' high-danger saves and goal support
  function renderEdge(el, q, X) {
    var me = DP.state.team, E = DP.E, MIN = 10;
    var when = X.fetched ? new Date(X.fetched).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
    var sk = [], gk = [];
    Object.keys(X.sk).forEach(function (id) { var p = E.byId[id], r = X.sk[id]; if (!p || p.G || !r[0]) return; sk.push({ p: p, gp: r[0], spd: r[1], spdP: r[2], b20: r[3], b20g: r[3] / r[0], b20P: r[4], shot: r[5], shotP: r[6], oz: r[7], ozP: r[8], hd: r[9], hdg: r[9] / r[0], hdP: r[10], hdgo: r[11], hdgoP: r[12], dist: r[13] / r[0], distP: r[14] }); });
    Object.keys(X.gk).forEach(function (id) { var p = E.byId[id], r = X.gk[id]; if (!p || !p.G || !r[0]) return; gk.push({ p: p, gp: r[0], hdsv: r[1], hdsvP: r[2], hds: r[3], gs: r[4], gsP: r[5], q9: r[6], q9P: r[7], sv: r[8], svP: r[9] }); });
    var reg = sk.filter(function (x) { return x.gp >= MIN; });
    var li = function (x, i, v) { return '<li class="' + (x.p.gm && x.p.gm === me ? 'mine' : '') + ui.xm(i, 5) + '"><span class="us-p">' + ui.pcell(x.p, { pos: 1 }) + '</span><span class="us-o small">' + ui.owner(x.p) + '</span><span class="us-v num">' + v + '</span></li>'; };
    var faOZ = reg.filter(function (x) { return !x.p.gm && x.oz !== null; }).sort(function (a, b) { return b.oz - a.oz; });
    var faHD = reg.filter(function (x) { return !x.p.gm && x.hd !== null; }).sort(function (a, b) { return b.hdg - a.hdg; });
    var gsup = gk.filter(function (x) { return x.gp >= 5 && x.gs !== null; }).sort(function (a, b) { return b.gs - a.gs; });
    var L = X.lg || {}, lf = L.F || [], ld = L.D || [], lgk = L.G || [];
    var fwd = reg.filter(function (x) { return x.p.pos !== 'D' && x.hd !== null; }), hdF = E.sum(fwd.map(function (x) { return x.hd; })) / Math.max(1, E.sum(fwd.map(function (x) { return x.gp; })));
    var h = '<div class="page-head"><h1>' + ui.icon('shots') + 'Shot Quality</h1><p class="sub">The NHL\'s own player and puck tracking (NHL EDGE): how fast a player skates and shoots, where he spends his ice time, and how many of his shots come from the slot and the crease. The NHL rates each against every player at his position (percentiles).</p></div>';
    h += '<p class="small mp-src">' + ECREDIT + (when ? ' <span class="faint">· updated ' + esc(when) + '</span>' : '') + '</p>' + segHtml('E');
    h += '<div class="grid g3">' +
      '<div class="card"><h3>Free agents living in the offensive zone</h3><div class="hint">Unowned skaters (' + MIN + '+ GP) by share of even-strength time in the attacking zone (league ' + (lf[7] ? U.pct(lf[7]) : '–') + ' for forwards, ' + (ld[7] ? U.pct(ld[7]) : '–') + ' for D). Pucks in the offensive zone turn into shots and points.</div><ol class="list-plain uslist">' + faOZ.slice(0, 8).map(function (x, i) { return li(x, i, '<b>' + U.pct(x.oz) + '</b>'); }).join('') + '</ol>' + ui.xmore(Math.min(8, faOZ.length), 5) + '</div>' +
      '<div class="card"><h3>Free agents getting to the net</h3><div class="hint">Unowned skaters (' + MIN + '+ GP) by high-danger shots on goal a game (the slot and the crease; forwards with ' + MIN + '+ GP average ' + U.fmt(hdF, 2) + ').</div><ol class="list-plain uslist">' + faHD.slice(0, 8).map(function (x, i) { return li(x, i, '<b>' + U.fmt(x.hdg, 2) + '</b> <span class="faint">' + x.hdgo + ' G</span>'); }).join('') + '</ol>' + ui.xmore(Math.min(8, faHD.length), 5) + '</div>' +
      '<div class="card"><h3>Goalies with the most goal support</h3><div class="hint">Goals his team scores for him per game (5+ GP; league ' + (lgk[4] ? U.fmt(lgk[4], 2) : '–') + '). Wins need goals as well as saves.</div><ol class="list-plain uslist">' + gsup.slice(0, 8).map(function (x, i) { return li(x, i, '<b>' + U.fmt(x.gs, 2) + '</b>'); }).join('') + '</ol>' + ui.xmore(Math.min(8, gsup.length), 5) + '</div></div>';
    h += '<div class="u-mt card"><h2>Skaters</h2><div id="ed-t"></div><p class="small muted"><b>Top speed</b> = his fastest skating this season. <b>20+/GP</b> = bursts over 20 mph a game. <b>Shot</b> = hardest shot (mph). <b>OZ%</b> = share of his even-strength time in the offensive zone. <b>HD/GP</b> = high-danger shots on goal a game (the slot and the crease), <b>HD G</b> = goals from there. <b>Mi/GP</b> = miles skated a game. Small grey numbers: the NHL\'s percentile among players at his position. Information only: no HQ model uses these yet.</p></div>';
    h += '<div class="u-mt card"><h2>Goalies</h2><div id="ed-g"></div><p class="small muted"><b>HD SV%</b> = save % on high-danger shots (league ' + (lgk[1] ? U.rate(lgk[1]) : '–') + '). <b>Support</b> = goals his team scores per game he plays. <b>.900+</b> = share of his starts at .900 or better (league ' + (lgk[6] ? U.pct(lgk[6]) : '–') + ').</p></div>';
    el.innerHTML = h; wireSeg(el);
    var pcs = function (v) { return v === null || v === undefined ? '' : ' <span class="faint small">' + Math.round(ep(v) * 100) + '</span>'; };
    var ownF = { l: 'Owner', opts: [['', 'Everyone'], ['mine', 'My team'], ['owned', 'Owned'], ['fa', 'Free agents']], def: q.owner || '', fn: function (x, v) { return v === 'mine' ? x.p.gm === me : v === 'owned' ? !!x.p.gm : !x.p.gm; } };
    ui.table(U.qs('#ed-t', el), {
      rows: sk, sort: q.sort || 'oz', csv: 'nhl-edge-skaters.csv', search: function (x) { return x.p.n + ' ' + (x.p.nt || '') + ' ' + (x.p.gm || ''); },
      rowCls: function (x) { return x.p.gm && x.p.gm === me ? 'mine' : ''; },
      filters: [ownF, { l: 'Position', opts: [['', 'All'], ['F', 'Forwards'], ['D', 'Defense']], fn: function (x, v) { return v === 'D' ? x.p.pos === 'D' : x.p.pos !== 'D'; } },
        { l: 'Games', opts: [[String(MIN), MIN + '+ GP'], ['1', 'Any']], def: String(MIN), fn: function (x, v) { return x.gp >= +v; } }],
      cols: [
        { k: 'n', l: 'Player', v: function (x) { return x.p.n; }, f: function (x) { return ui.pcell(x.p, { pos: 1 }); } },
        { k: 'own', l: 'Owner', v: function (x) { return x.p.gm || 'zz'; }, f: function (x) { return ui.owner(x.p); }, asc: true },
        { k: 'gp', l: 'GP', cls: 'num', v: function (x) { return x.gp; } },
        { k: 'spd', l: 'Top speed', cls: 'num', v: function (x) { return x.spd || 0; }, f: function (x) { return x.spd ? U.fmt(x.spd, 1) + pcs(x.spdP) : '–'; }, title: 'Fastest skating speed this season (mph); the NHL\'s percentile in grey' },
        { k: 'b20g', l: '20+/GP', cls: 'num', v: function (x) { return x.b20g; }, f: function (x) { return U.fmt(x.b20g, 1) + pcs(x.b20P); }, title: 'Bursts over 20 mph per game' },
        { k: 'shot', l: 'Shot', cls: 'num', v: function (x) { return x.shot || 0; }, f: function (x) { return x.shot ? U.fmt(x.shot, 1) + pcs(x.shotP) : '–'; }, title: 'Hardest shot (mph)' },
        { k: 'oz', l: 'OZ%', cls: 'num', v: function (x) { return x.oz || 0; }, f: function (x) { return x.oz !== null ? '<b>' + U.pct(x.oz) + '</b>' + pcs(x.ozP) : '–'; }, title: 'Share of even-strength time in the offensive zone' },
        { k: 'hdg', l: 'HD/GP', cls: 'num', v: function (x) { return x.hdg; }, f: function (x) { return U.fmt(x.hdg, 2) + pcs(x.hdP); }, title: 'High-danger shots on goal per game' },
        { k: 'hdgo', l: 'HD G', cls: 'num', v: function (x) { return x.hdgo; }, f: function (x) { return x.hdgo + pcs(x.hdgoP); }, title: 'Goals from high-danger areas' },
        { k: 'dist', l: 'Mi/GP', cls: 'num', v: function (x) { return x.dist; }, f: function (x) { return U.fmt(x.dist, 2); }, title: 'Miles skated per game' },
        { k: 'dv', l: 'Dynasty', cls: 'num', v: function (x) { return x.p.DV; }, f: function (x) { return U.fmt(x.p.DV, 1); } }
      ]
    });
    ui.table(U.qs('#ed-g', el), {
      rows: gk, sort: 'gs', csv: 'nhl-edge-goalies.csv', search: function (x) { return x.p.n + ' ' + (x.p.nt || '') + ' ' + (x.p.gm || ''); },
      rowCls: function (x) { return x.p.gm && x.p.gm === me ? 'mine' : ''; },
      filters: [ownF],
      cols: [
        { k: 'n', l: 'Goalie', v: function (x) { return x.p.n; }, f: function (x) { return ui.pcell(x.p, { pos: 1 }); } },
        { k: 'own', l: 'Owner', v: function (x) { return x.p.gm || 'zz'; }, f: function (x) { return ui.owner(x.p); }, asc: true },
        { k: 'gp', l: 'GP', cls: 'num', v: function (x) { return x.gp; } },
        { k: 'sv', l: 'SV%', cls: 'num', v: function (x) { return x.sv || 0; }, f: function (x) { return x.sv !== null ? U.rate(x.sv) + pcs(x.svP) : '–'; } },
        { k: 'hdsv', l: 'HD SV%', cls: 'num', v: function (x) { return x.hdsv || 0; }, f: function (x) { return x.hdsv !== null ? '<b>' + U.rate(x.hdsv) + '</b>' + pcs(x.hdsvP) : '–'; }, title: 'Save % on high-danger shots' },
        { k: 'hds', l: 'HD shots', cls: 'num', v: function (x) { return x.hds; } },
        { k: 'gs', l: 'Support', cls: 'num', v: function (x) { return x.gs || 0; }, f: function (x) { return x.gs !== null ? '<b>' + U.fmt(x.gs, 2) + '</b>' + pcs(x.gsP) : '–'; }, title: 'Goals his team scores per game he plays' },
        { k: 'q9', l: '.900+', cls: 'num', v: function (x) { return x.q9 || 0; }, f: function (x) { return x.q9 !== null ? U.pct(x.q9) + pcs(x.q9P) : '–'; }, title: 'Share of his starts at .900 or better' },
        { k: 'dv', l: 'Dynasty', cls: 'num', v: function (x) { return x.p.DV; }, f: function (x) { return U.fmt(x.p.DV, 1); } }
      ]
    });
  }
  function render(el, q, R) {
    var me = DP.state.team, kind = q.k === 'G' ? 'G' : 'S', M = DP.mp;
    var when = M.fetched ? new Date(M.fetched).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
    var h = '<div class="page-head"><h1>' + ui.icon('shots') + 'Shot Quality</h1><p class="sub">Expected goals (xG) and scoring chances from MoneyPuck.com\'s shot model, which rates every shot by where and how it was taken. Use it to tell a real scorer from a hot streak, and to find free agents who are getting chances.</p></div>';
    h += '<p class="small mp-src">' + CREDIT + (when ? ' <span class="faint">· updated ' + esc(when) + '</span>' : '') + '</p>';
    h += segHtml(kind);
    if (kind === 'S') {
      var reg = R.sk.filter(function (x) { return x.gp >= MIN_GP; });
      var fa = reg.filter(function (x) { return !x.p.gm; }).sort(function (a, b) { return b.xg60 * Math.min(1, b.toi / 14) - a.xg60 * Math.min(1, a.toi / 14); });
      var hot = reg.filter(function (x) { return x.p.gm; }).sort(function (a, b) { return b.d - a.d; }), cold = hot.slice().reverse();
      var li = function (x, i, v) { return '<li class="' + (x.p.gm && x.p.gm === me ? 'mine' : '') + ui.xm(i, 5) + '"><span class="us-p">' + ui.pcell(x.p, { pos: 1 }) + '</span><span class="us-o small">' + ui.owner(x.p) + '</span><span class="us-v num">' + v + '</span></li>'; };
      h += '<div class="grid g3">' +
        '<div class="card"><h3>Free agents getting chances</h3><div class="hint">Unowned skaters (' + MIN_GP + '+ GP) by expected goals per 60 minutes, discounted for players under 14 minutes a game.</div><ol class="list-plain uslist">' + fa.slice(0, 8).map(function (x, i) { return li(x, i, '<b>' + U.fmt(x.xg60, 2) + '</b> <span class="faint">xG/60 · ' + DP.mmss(x.toi) + '</span>'); }).join('') + '</ol>' + ui.xmore(Math.min(8, fa.length), 5) + '</div>' +
        '<div class="card"><h3>Scoring above their chances</h3><div class="hint">Owned skaters with the most goals above their expected goals. Some of it is finishing skill (elite shooters beat xG year after year), most of a big gap is luck.</div><ol class="list-plain uslist">' + hot.slice(0, 8).map(function (x, i) { return li(x, i, '<b class="good">' + sgn(x.d) + '</b> <span class="faint">' + x.g + ' G / ' + U.fmt(x.xg, 1) + ' xG</span>'); }).join('') + '</ol>' + ui.xmore(Math.min(8, hot.length), 5) + '</div>' +
        '<div class="card"><h3>Due for goals</h3><div class="hint">Owned skaters with the most expected goals not yet scored: the chances are there.</div><ol class="list-plain uslist">' + cold.slice(0, 8).map(function (x, i) { return li(x, i, '<b class="bad">' + sgn(x.d) + '</b> <span class="faint">' + x.g + ' G / ' + U.fmt(x.xg, 1) + ' xG</span>'); }).join('') + '</ol>' + ui.xmore(Math.min(8, cold.length), 5) + '</div></div>';
      h += '<div class="u-mt card"><h2>All skaters</h2><div id="sq-t"></div>' +
        '<p class="small muted">xG = expected goals from his own shots (all situations). <b>G − xG</b> = finishing (positive: scoring more than his chances suggest). <b>xG/60</b> = expected goals per 60 minutes of ice time. <b>HD/GP</b> = high-danger shots a game (MoneyPuck\'s top tier of shot danger). <b>On-ice xG%</b> = his team\'s share of expected goals while he is on the ice at 5 on 5 (above 50%: his team creates more than it allows). <b>PP xG</b> = expected goals from his power-play (5-on-4) shots. Percentiles are among forwards or defensemen with ' + MIN_GP + '+ games. The <a href="#/luck">Buy Low / Sell High</a> page uses its own expected goals (shots × his normal shooting %), which predicted next season\'s goals better than xG alone in a test on 2018-2025 (Rules & Methods). ' + CREDIT + '</p></div>';
      el.innerHTML = h; wireSeg(el);
      ui.table(U.qs('#sq-t', el), {
        rows: R.sk, sort: q.sort || 'xg', csv: 'shot-quality.csv', search: function (x) { return x.p.n + ' ' + (x.p.nt || '') + ' ' + (x.p.gm || ''); },
        rowCls: function (x) { return x.p.gm && x.p.gm === me ? 'mine' : ''; },
        filters: [{ l: 'Owner', opts: [['', 'Everyone'], ['mine', 'My team'], ['owned', 'Owned'], ['fa', 'Free agents']], def: q.owner || '', fn: function (x, v) { return v === 'mine' ? x.p.gm === me : v === 'owned' ? !!x.p.gm : !x.p.gm; } },
          { l: 'Position', opts: [['', 'All'], ['F', 'Forwards'], ['D', 'Defense']], fn: function (x, v) { return v === 'D' ? x.p.pos === 'D' : x.p.pos !== 'D'; } },
          { l: 'Games', opts: [[String(MIN_GP), MIN_GP + '+ GP'], ['1', 'Any']], def: String(MIN_GP), fn: function (x, v) { return x.gp >= +v; } }],
        cols: [
          { k: 'n', l: 'Player', v: function (x) { return x.p.n; }, f: function (x) { return ui.pcell(x.p, { pos: 1 }); } },
          { k: 'own', l: 'Owner', v: function (x) { return x.p.gm || 'zz'; }, f: function (x) { return ui.owner(x.p); }, asc: true },
          { k: 'gp', l: 'GP', cls: 'num', v: function (x) { return x.gp; } },
          { k: 'toi', l: 'TOI/gp', cls: 'num', v: function (x) { return x.toi; }, f: function (x) { return DP.mmss ? DP.mmss(x.toi) : U.fmt(x.toi, 1); } },
          { k: 'g', l: 'G', cls: 'num', v: function (x) { return x.g; } },
          { k: 'xg', l: 'xG', cls: 'num', v: function (x) { return x.xg; }, f: function (x) { return '<b>' + U.fmt(x.xg, 1) + '</b>'; }, title: 'Expected goals from his shots (MoneyPuck), all situations' },
          { k: 'd', l: 'G − xG', cls: 'num', v: function (x) { return x.d; }, f: function (x) { return '<span class="' + dCls(x.d, 3) + '">' + sgn(x.d) + '</span>'; }, title: 'Goals minus expected goals' },
          { k: 'xg60', l: 'xG/60', cls: 'num', v: function (x) { return x.xg60; }, f: function (x) { return U.fmt(x.xg60, 2); }, title: 'Expected goals per 60 minutes of ice time' },
          { k: 'hdpg', l: 'HD/GP', cls: 'num', v: function (x) { return x.hdpg; }, f: function (x) { return U.fmt(x.hdpg, 2); }, title: 'High-danger shots per game' },
          { k: 'xgf', l: 'On-ice xG%', cls: 'num', v: function (x) { return x.xgf; }, f: function (x) { return '<span class="' + (x.xgf >= 0.55 ? 'good' : x.xgf <= 0.45 ? 'bad' : '') + '">' + U.pct(x.xgf) + '</span>'; }, title: 'Team share of expected goals with him on the ice, 5 on 5' },
          { k: 'ppxg', l: 'PP xG', cls: 'num', v: function (x) { return x.ppxg; }, f: function (x) { return x.ppxg ? U.fmt(x.ppxg, 1) : '<span class="faint">–</span>'; }, title: 'Expected goals from his 5-on-4 power-play shots' },
          { k: 'dv', l: 'Dynasty', cls: 'num', v: function (x) { return x.p.DV; }, f: function (x) { return U.fmt(x.p.DV, 1); } }
        ]
      });
      return;
    }
    var regG = R.gk.filter(function (x) { return x.gp >= 5; });
    var gli = function (x, i, v) { return '<li class="' + (x.p.gm && x.p.gm === me ? 'mine' : '') + ui.xm(i, 5) + '"><span class="us-p">' + ui.pcell(x.p, { pos: 1 }) + '</span><span class="us-o small">' + ui.owner(x.p) + '</span><span class="us-v num">' + v + '</span></li>'; };
    var best = regG.slice().sort(function (a, b) { return b.gsax - a.gsax; }), worst = best.slice().reverse();
    h += '<div class="grid g2">' +
      '<div class="card"><h3>Stopping more than expected</h3><div class="hint">Goals saved above expected (5+ GP): expected goals against minus goals allowed.</div><ol class="list-plain uslist">' + best.slice(0, 8).map(function (x, i) { return gli(x, i, '<b class="good">' + sgn(x.gsax) + '</b> <span class="faint">' + x.sa + ' shots</span>'); }).join('') + '</ol>' + ui.xmore(Math.min(8, best.length), 5) + '</div>' +
      '<div class="card"><h3>Allowing more than expected</h3><div class="hint">The other end of the same list.</div><ol class="list-plain uslist">' + worst.slice(0, 8).map(function (x, i) { return gli(x, i, '<b class="bad">' + sgn(x.gsax) + '</b> <span class="faint">' + x.sa + ' shots</span>'); }).join('') + '</ol>' + ui.xmore(Math.min(8, worst.length), 5) + '</div></div>';
    h += '<div class="u-mt card"><h2>All goalies</h2><div id="sq-t"></div><p class="small muted"><b>GSAx</b> = goals saved above expected: the expected goals of the shots he faced (MoneyPuck\'s shot model) minus the goals he allowed. <b>Expected SV%</b> = 1 − expected goals against ÷ shots on goal: the save % an average goalie would post on his shots, so it measures his defense; SV% minus it is his own part. <b>HD</b> = high-danger chances. A test on 2018-2025 found a goalie\'s GSAx predicts next season\'s save % only weakly, so the site\'s goalie values do not use it. ' + CREDIT + '</p></div>';
    el.innerHTML = h; wireSeg(el);
    ui.table(U.qs('#sq-t', el), {
      rows: R.gk, sort: q.sort || 'gsax', csv: 'goalie-shot-quality.csv', search: function (x) { return x.p.n + ' ' + (x.p.nt || '') + ' ' + (x.p.gm || ''); },
      rowCls: function (x) { return x.p.gm && x.p.gm === me ? 'mine' : ''; },
      filters: [{ l: 'Owner', opts: [['', 'Everyone'], ['mine', 'My team'], ['owned', 'Owned'], ['fa', 'Free agents']], def: q.owner || '', fn: function (x, v) { return v === 'mine' ? x.p.gm === me : v === 'owned' ? !!x.p.gm : !x.p.gm; } }],
      cols: [
        { k: 'n', l: 'Goalie', v: function (x) { return x.p.n; }, f: function (x) { return ui.pcell(x.p, { pos: 1 }); } },
        { k: 'own', l: 'Owner', v: function (x) { return x.p.gm || 'zz'; }, f: function (x) { return ui.owner(x.p); }, asc: true },
        { k: 'gp', l: 'GP', cls: 'num', v: function (x) { return x.gp; } },
        { k: 'sa', l: 'Shots', cls: 'num', v: function (x) { return x.sa; } },
        { k: 'sv', l: 'SV%', cls: 'num', v: function (x) { return x.sv || 0; }, f: function (x) { return x.sv === null ? '–' : U.rate(x.sv); } },
        { k: 'xsv', l: 'xSV%', cls: 'num', v: function (x) { return x.xsv || 0; }, f: function (x) { return x.xsv === null ? '–' : U.rate(x.xsv); }, title: 'Expected save %: 1 − expected goals against ÷ shots on goal' },
        { k: 'gsax', l: 'GSAx', cls: 'num', v: function (x) { return x.gsax; }, f: function (x) { return '<b class="' + dCls(x.gsax, 3) + '">' + sgn(x.gsax) + '</b>'; }, title: 'Goals saved above expected' },
        { k: 'per100', l: 'GSAx/100', cls: 'num', v: function (x) { return x.per100; }, f: function (x) { return sgn(x.per100, 2); }, title: 'Goals saved above expected per 100 shots' },
        { k: 'hdsax', l: 'HD GSAx', cls: 'num', v: function (x) { return x.hdsax; }, f: function (x) { return '<span class="' + dCls(x.hdsax, 2) + '">' + sgn(x.hdsax) + '</span>'; }, title: 'High-danger chances: expected goals minus goals allowed' },
        { k: 'dv', l: 'Dynasty', cls: 'num', v: function (x) { return x.p.DV; }, f: function (x) { return U.fmt(x.p.DV, 1); } }
      ]
    });
  }
})();
