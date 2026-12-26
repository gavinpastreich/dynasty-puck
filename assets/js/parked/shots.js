/* Dynasty Puck HQ - Shot Quality: put away (docs/wip/staging-pages.md), not loaded. Expected goals and chances (MoneyPuck) and NHL EDGE speed and zone time, as a page. The data and
   the player-page lines are still in pages-shots.js (load that one first). */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, C = DP.C;
  DP.pages = DP.pages || {};
  var MIN_GP = 10, CREDIT = DP.mpCredit;
  var ECREDIT = '<span class="mp-credit small">Data: <a href="https://edge.nhl.com" target="_blank" rel="noopener">NHL EDGE</a></span>';
  var sgn = function (d, dp) { return (d >= 0 ? '+' : '−') + U.fmt(Math.abs(d), dp === undefined ? 1 : dp); };
  var dCls = function (d, big) { return d >= big ? 'good' : d <= -big ? 'bad' : 'muted'; };
  var ep = function (v) { return Math.max(1, Math.min(99, Math.round(v * 100))) / 100; };   // the NHL's 0-1 percentile, shown 1st-99th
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
