/* Dynasty Puck HQ - Shot Quality: expected goals and scoring chances from MoneyPuck.com (data/mp.js, DP.mp, written
   nightly by tools/research/moneypuck.py from MoneyPuck's public season summaries; non-commercial use, credited on
   every view). Information only: no model reads it (docs/BUILD_NOTES.md "Shot quality from MoneyPuck.com").
   DP.mp.sk[id] = [GP, ixG, G, SOG, HD shots, HD goals, HD ixG, on-ice xG% 5v5, PP ixG (5 on 4), on-ice GF, on-ice xGF, TOI min]
   DP.mp.gk[id] = [GP, shots on goal against, GA, xGA, HD shots, HD GA, HD xGA] */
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

  // the one-line summary on a player page / card
  DP.shotLine = function (p) {
    var R = DP.mpRows(), x = R && R.byId[p.id]; if (!x) return '';
    if (p.G) {
      return '<span class="pct-k">🎯 Shot quality</span> <b class="' + dCls(x.gsax, 3) + '">' + sgn(x.gsax) + '</b> goals saved above expected on ' + x.sa + ' shots (' + x.ga + ' allowed, ' + U.fmt(x.xga, 1) + ' expected from where the shots came from)' + pc(x.pc_per100) +
        '; high-danger chances: ' + x.hdga + ' goals on ' + U.fmt(x.hdxga, 1) + ' expected. ' + CREDIT;
    }
    var bits = ['<b>' + x.g + '</b> goals on <b>' + U.fmt(x.xg, 1) + '</b> expected (<b class="' + dCls(x.d, 3) + '">' + sgn(x.d) + '</b>)',
      U.fmt(x.xg60, 2) + ' expected goals per 60 min' + pc(x.pc_xg60),
      U.fmt(x.hdpg, 2) + ' high-danger shots a game' + pc(x.pc_hdpg)];
    if (x.gp >= 5) bits.push('on-ice share of expected goals at 5 on 5 <b>' + U.pct(x.xgf) + '</b>');
    if (x.ppxg >= 0.5) bits.push('power play ' + U.fmt(x.ppxg, 1) + ' xG');
    return '<span class="pct-k">🎯 Shot quality</span> ' + bits.join(' · ') + '. ' + CREDIT;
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

  DP.pages.shots = {
    title: 'Shot Quality',
    render: function (el, hsh) {
      var q = hsh.q || {};
      el.innerHTML = '<div class="page-head"><h1>🎯 Shot Quality</h1><p class="sub">Expected goals and scoring chances from MoneyPuck.com\'s shot model, which rates every shot by where and how it was taken. Use it to tell a real scorer from a hot streak, and to spot free agents who are getting chances.</p></div><p class="muted">Loading MoneyPuck data…</p>';
      DP.loadMP(function (M) {
        if (!document.body.contains(el)) return;
        if (!M) { el.innerHTML = '<div class="page-head"><h1>🎯 Shot Quality</h1></div><div class="callout">The MoneyPuck file (data/mp.js) could not be loaded. It is fetched nightly; try again later.</div>'; return; }
        render(el, q, DP.mpRows());
      });
    }
  };

  function wireSeg(el) {
    U.qsa('.seg [data-k]', el).forEach(function (b) { b.addEventListener('click', function () { location.hash = b.dataset.k === 'G' ? '#/shots?k=G' : '#/shots'; }); });
  }
  function render(el, q, R) {
    var me = DP.state.team, kind = q.k === 'G' ? 'G' : 'S', M = DP.mp;
    var when = M.fetched ? new Date(M.fetched).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
    var h = '<div class="page-head"><h1>🎯 Shot Quality</h1><p class="sub">Expected goals (xG) and scoring chances from MoneyPuck.com\'s shot model, which rates every shot by where and how it was taken. Use it to tell a real scorer from a hot streak, and to find free agents who are getting chances.</p></div>';
    h += '<p class="small mp-src">' + CREDIT + (when ? ' <span class="faint">· updated ' + esc(when) + '</span>' : '') + '</p>';
    h += '<div class="controls"><div class="seg" role="group" aria-label="Skaters or goalies"><button type="button" data-k="S" class="' + (kind === 'S' ? 'on' : '') + '" aria-pressed="' + (kind === 'S') + '">Skaters</button><button type="button" data-k="G" class="' + (kind === 'G' ? 'on' : '') + '" aria-pressed="' + (kind === 'G') + '">Goalies</button></div></div>';
    if (kind === 'S') {
      var reg = R.sk.filter(function (x) { return x.gp >= MIN_GP; });
      var fa = reg.filter(function (x) { return !x.p.gm; }).sort(function (a, b) { return b.xg60 * Math.min(1, b.toi / 14) - a.xg60 * Math.min(1, a.toi / 14); });
      var hot = reg.filter(function (x) { return x.p.gm; }).sort(function (a, b) { return b.d - a.d; }), cold = hot.slice().reverse();
      var li = function (x, i, v) { return '<li class="' + (x.p.gm && x.p.gm === me ? 'mine' : '') + ui.xm(i, 5) + '"><span class="us-p">' + ui.pcell(x.p, { pos: 1 }) + '</span><span class="us-o small">' + ui.owner(x.p) + '</span><span class="us-v num">' + v + '</span></li>'; };
      h += '<div class="grid g3">' +
        '<div class="card"><h3>🛒 Free agents getting chances</h3><div class="hint">Unowned skaters (' + MIN_GP + '+ GP) by expected goals per 60 minutes, discounted for players under 14 minutes a game.</div><ol class="list-plain uslist">' + fa.slice(0, 8).map(function (x, i) { return li(x, i, '<b>' + U.fmt(x.xg60, 2) + '</b> <span class="faint">xG/60 · ' + DP.mmss(x.toi) + '</span>'); }).join('') + '</ol>' + ui.xmore(Math.min(8, fa.length), 5) + '</div>' +
        '<div class="card"><h3>📉 Scoring above their chances</h3><div class="hint">Owned skaters with the most goals above their expected goals. Some of it is finishing skill (elite shooters beat xG year after year), most of a big gap is luck.</div><ol class="list-plain uslist">' + hot.slice(0, 8).map(function (x, i) { return li(x, i, '<b class="good">' + sgn(x.d) + '</b> <span class="faint">' + x.g + ' G / ' + U.fmt(x.xg, 1) + ' xG</span>'); }).join('') + '</ol>' + ui.xmore(Math.min(8, hot.length), 5) + '</div>' +
        '<div class="card"><h3>📈 Due for goals</h3><div class="hint">Owned skaters with the most expected goals not yet scored: the chances are there.</div><ol class="list-plain uslist">' + cold.slice(0, 8).map(function (x, i) { return li(x, i, '<b class="bad">' + sgn(x.d) + '</b> <span class="faint">' + x.g + ' G / ' + U.fmt(x.xg, 1) + ' xG</span>'); }).join('') + '</ol>' + ui.xmore(Math.min(8, cold.length), 5) + '</div></div>';
      h += '<div class="card" style="margin-top:14px"><h2>All skaters</h2><div id="sq-t"></div>' +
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
      '<div class="card"><h3>🧱 Stopping more than expected</h3><div class="hint">Goals saved above expected (5+ GP): expected goals against minus goals allowed.</div><ol class="list-plain uslist">' + best.slice(0, 8).map(function (x, i) { return gli(x, i, '<b class="good">' + sgn(x.gsax) + '</b> <span class="faint">' + x.sa + ' shots</span>'); }).join('') + '</ol>' + ui.xmore(Math.min(8, best.length), 5) + '</div>' +
      '<div class="card"><h3>🕳️ Allowing more than expected</h3><div class="hint">The other end of the same list.</div><ol class="list-plain uslist">' + worst.slice(0, 8).map(function (x, i) { return gli(x, i, '<b class="bad">' + sgn(x.gsax) + '</b> <span class="faint">' + x.sa + ' shots</span>'); }).join('') + '</ol>' + ui.xmore(Math.min(8, worst.length), 5) + '</div></div>';
    h += '<div class="card" style="margin-top:14px"><h2>All goalies</h2><div id="sq-t"></div><p class="small muted"><b>GSAx</b> = goals saved above expected: the expected goals of the shots he faced (MoneyPuck\'s shot model) minus the goals he allowed. <b>Expected SV%</b> = 1 − expected goals against ÷ shots on goal: the save % an average goalie would post on his shots, so it measures his defense; SV% minus it is his own part. <b>HD</b> = high-danger chances. A test on 2018-2025 found a goalie\'s GSAx predicts next season\'s save % only weakly, so the site\'s goalie values do not use it. ' + CREDIT + '</p></div>';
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
