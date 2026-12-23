/* Dynasty Puck HQ - Hot & Cold: every player's last 14 days of NHL games (real stats, published nightly as p.l14)
   against his own projection, valued in this league's categories. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var MIN_S = 3, MIN_G = 2;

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
  var LBL = ['Pt-D', 'G', 'A', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor'];
  DP.formLine = function (p) {
    var L = p.l14, F = DP.league.form; if (!L || !F) return '';
    var span = U.date(new Date(F.from + 'T12:00:00Z')) + ' – ' + U.date(new Date(F.to + 'T12:00:00Z')), f = DP.formOf(p);
    var line = p.G ? L[0] + ' GP, ' + L[1] + ' W, ' + (L[2] || 0).toFixed(2) + ' GAA, ' + U.rate(L[3]) + ' SV%, ' + L[4] + ' SO'
      : L[0] + ' GP, ' + L[2] + ' G, ' + L[3] + ' A, ' + L[5] + ' SOG, ' + L[7] + ' Hit, ' + L[8] + ' Blk, ' + L[4] + ' PIM' + (L[6] ? ', ' + L[6] + ' STP' : '');
    var vs = !f ? '' : f.kind === 'S' && f.pct !== null ? ' · <b class="' + (f.pct > 0 ? 'good' : 'bad') + '">' + U.sgn(f.pct * 100, 0) + '%</b> vs his projection in our categories' : f.kind === 'G' ? ' · <b class="' + (f.gsax > 0 ? 'good' : 'bad') + '">' + U.sgn(f.gsax, 1) + '</b> goals saved vs his projected SV%' : '';
    return '<p class="u-mts small"><b>Last 14 days</b> (' + esc(span) + '): ' + line + vs + ' ' + DP.formBadge(p) + ' <a href="#/form">Hot & Cold →</a></p>';
  };

  // Streaks from the nightly game logs (DP.streaks, tools/research/game_log.py): skaters' point streaks and goal
  // droughts, goalies' quality starts. A player who hasn't played in 7+ days (hurt, sent down) is left out of the lists.
  function streaks(box, S, k, me) {
    var E = DP.E, d0 = Date.parse(S.day0 + 'T12:00:00Z');
    var date = function (d) { return new Date(d0 + d * 864e5).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }); };
    var active = function (p, last) { var idle = DP.streakIdle(p, S, last); return idle !== null && idle <= 7; };
    var gone = function (p, last) { var idle = DP.streakIdle(p, S, last); return idle !== null && idle > 7; };
    var who = function (p) { return p.gm && p.gm !== me ? ' · ' + U.teamLabel(p.gm) : !p.gm ? ' · <span class="faint">free agent</span>' : ''; };
    // phones show 5 a list where the site has the "show all" helpers (ui.xm / ui.xmore)
    var li = function (p, sub, big, unit, i) { return '<li class="' + (ui.xm ? ui.xm(i || 0, 5) : '') + '"><div class="fml">' + ui.pcell(p, { pos: 1 }) + '<div class="fmd"><span class="small muted">' + sub + '</span>' + who(p) + '</div></div><span class="num fmr"><b>' + big + '</b><br><span class="small muted">' + unit + '</span></span></li>'; };
    var list = function (title, hint, L) { return '<div class="card"><h2>' + title + '</h2><div class="hint">' + hint + '</div>' + (L.length ? '<ul class="list-plain fmlist">' + L.join('') + '</ul>' + (ui.xmore ? ui.xmore(L.length, 5) : '') : '<p class="small muted">Nobody right now.</p>') + '</div>'; };
    var h = '<h2 style="margin:18px 0 4px">Streaks</h2><p class="u-mt0 u-mbs small muted">From every NHL game this season (the game logs on player pages), through ' + esc(date(Math.max.apply(null, Object.keys(S.teamLast).map(function (t) { return S.teamLast[t]; })))) + '. A streak says what happened, not what comes next: most end at random. ' + (k === 'G' ? 'Goalies who haven\'t played in 7+ days stay in the season table, marked with their last game.' : 'Players out 7+ days are left out.') + '</p>';
    if (k === 'G') {
      var rows = E.P.filter(function (p) { var v = p.G && S.gk[p.id]; return v && v[0] >= 3; }).map(function (p) { var v = S.gk[p.id]; return { p: p, v: v, pct: v[1] / v[0] }; });
      var lq = DP.lgQsPct(S);
      h += '<div class="card flush"><h2>Quality starts</h2><div class="hint">' + esc(DP.qsDef(S)) + (lq ? ' League rate this season: ' + Math.round(100 * lq) + '% of starts.' : '') + ' Goalies with 3+ starts.</div><div id="fm-qs" class="u-pad u-padb"></div></div>';
      box.innerHTML = h;
      ui.table(U.qs('#fm-qs', box), {
        rows: rows, sort: 'qs', csv: 'quality-starts.csv', search: function (r) { return r.p.n + ' ' + r.p.t; },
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
      return;
    }
    var sk = E.P.filter(function (p) { return !p.G && S.sk[p.id]; }).map(function (p) { return { p: p, v: S.sk[p.id] }; }).filter(function (r) { return active(r.p, r.v[8]); });
    var streak = sk.filter(function (r) { return r.v[1] >= 3; }).sort(function (a, b) { return b.v[1] - a.v[1] || (b.v[2] + b.v[3]) - (a.v[2] + a.v[3]); });
    var sline = function (r) { return r.v[2] + ' G, ' + r.v[3] + ' A in the run' + (r.v[4] >= 2 ? ' · goals in ' + r.v[4] + ' straight' : '') + (r.v[7] > r.v[1] ? ' · season best ' + r.v[7] : ''); };
    var gpg = function (p) { var y = p.ytd; return y && y[0] ? y[2] / y[0] : 0; };
    var dry = sk.filter(function (r) { return r.v[5] >= 6 && r.v[5] < r.v[0] && gpg(r.p) >= 0.25; }).sort(function (a, b) { return b.v[5] - a.v[5]; });
    h += '<div class="grid g2">';
    h += list('Point streaks', 'A point in 3+ straight games, up to his latest game.', streak.slice(0, 10).map(function (r, i) { return li(r.p, sline(r), r.v[1], 'games', i); }));
    h += list('Free agents on a roll', 'Unowned with a point in 2+ straight games.', sk.filter(function (r) { return !r.p.gm && r.v[1] >= 2; }).sort(function (a, b) { return b.v[1] - a.v[1] || (b.v[2] + b.v[3]) - (a.v[2] + a.v[3]); }).slice(0, 10).map(function (r, i) { return li(r.p, sline(r), r.v[1], 'games', i); }));
    h += list('Goal droughts', 'Scorers this season (a goal every 4 games or better) without one in 6+ games. Shooting slumps tend to end: see <a href="#/luck">Buy Low / Sell High</a> for his shooting %.', dry.slice(0, 10).map(function (r, i) { var y = r.p.ytd; return li(r.p, y[2] + ' G in ' + y[0] + ' GP this season', r.v[5], 'games', i); }));
    if (me) {
      var mine = sk.filter(function (r) { return r.p.gm === me && (r.v[1] >= 2 || r.v[6] >= 4); }).sort(function (a, b) { return (b.v[1] - b.v[6]) - (a.v[1] - a.v[6]); });
      h += list(U.teamBadge(me) + ' Your skaters', 'Point streaks of 2+ games and pointless runs of 4+ on ' + esc(U.teamName(me)) + '.', mine.map(function (r, i) { return r.v[1] >= 2 ? li(r.p, sline(r), r.v[1], 'pt streak', i) : li(r.p, 'no points in his last ' + r.v[6] + ' games', r.v[6], 'no pts', i); }));
    }
    box.innerHTML = h + '</div>' + streakTest(S);
  }
  // Do streaks carry on? (DP.streaks.bt, streak_test() in tools/research/game_log.py): this season's games grouped by
  // the streak a player brought in, the share that went on, and what his season rate and his projection expected
  function streakTest(S) {
    var B = S.bt; if (!B || !B.pts || !B.pts[0] || !B.pts[0][2]) return '';
    var pc = function (x) { return Math.round(100 * x) + '%'; };
    var lab = function (b, unit) { var x = b[1] >= 999 ? b[0] + '+' : b[0] === b[1] ? String(b[0]) : b[0] + '-' + b[1]; return unit ? x + ' ' + unit : x; };
    var tbl = function (rows, first, what) {
      return '<div class="tbl-wrap" tabindex="0" role="region" aria-label="' + esc(what) + '"><table class="t compact"><thead><tr><th>' + esc(first) + '</th><th class="num">Games</th><th class="num">' + esc(what) + '</th><th class="num">Projected</th><th class="num">Season rate</th></tr></thead><tbody>' +
        rows.filter(function (b) { return b[2]; }).map(function (b) { return '<tr><td class="nowrap">' + esc(lab(b)) + '</td><td class="num">' + U.fmt(b[2], 0) + '</td><td class="num"><b>' + pc(b[3] / b[2]) + '</b></td><td class="num">' + (b[5] ? pc(b[6] / b[5]) : '–') + '</td><td class="num">' + pc(b[4] / b[2]) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    };
    var top = B.pts[B.pts.length - 1], act = top[3] / top[2], prj = top[5] ? top[6] / top[5] : null, rate = top[4] / top[2];
    var take = top[2] >= 50 && prj !== null ? 'On a ' + lab(top, 'game') + ' point streak, the next game went ' + pc(act) + ': ' + (Math.abs(act - prj) < Math.abs(act - rate) ? 'closer to his projection (' + pc(prj) + ') than to his season rate with the streak in it (' + pc(rate) + ')' : 'closer to his season rate with the streak in it (' + pc(rate) + ') than to his projection (' + pc(prj) + ')') + '. ' : '';
    var dry = B.dry[B.dry.length - 1], dAct = dry[2] ? dry[3] / dry[2] : null, dPrj = dry[5] ? dry[6] / dry[5] : null;
    var dTake = dry[2] >= 30 && dAct !== null && dPrj !== null ? 'Scorers ' + lab(dry, 'games') + ' without a goal scored in the next one ' + pc(dAct) + ' of the time (projection ' + pc(dPrj) + ', ' + dry[2] + ' games)' + (dAct <= dPrj ? ': no sign they were "due".' : '.') : '';
    return '<div class="u-mt card"><h2>Do streaks carry on?</h2><div class="hint">Every skater game this season after his first ' + B.minGp + ', grouped by the streak he brought into it: how often he got a point (or, for scorers with a goal in ' + pc(B.scorer) + '+ of their games, a goal) that night, against his preseason projection (the chance of 1+ from his projected rate) and his rate so far this season. Updated nightly from the game logs.</div>' +
      (take || dTake ? '<p class="small">' + take + dTake + '</p>' : '') +
      '<div class="grid g2"><div>' + tbl(B.pts, 'Point streak', 'Got a point') + '</div><div>' + tbl(B.dry, 'Games w/o goal', 'Scored') + '</div></div></div>';
  }

  DP.pages.form = {
    title: 'Hot & Cold',
    render: function (el, hsh) {
      var E = DP.E, me = DP.state.team, F = DP.league.form, q = hsh.q, k = q.k === 'G' ? 'G' : 'S';
      var h = '<div class="page-head"><h1>' + ui.icon('form') + 'Hot & Cold</h1><p class="sub">Every player\'s last 14 days of NHL games against his own projection, weighed in this league\'s 15 categories (a hit and a goal count the way our categories score them). Real NHL stats; Cor counted from the NHL play-by-play (estimated from shot attempts if a day\'s games can\'t be counted). What already happened, not a forecast: on this season\'s weeks, the last 14 days (stats or ice time) predicted the next week no better than the season-long projection the matchup odds already use.</p></div>';
      if (!F) { el.innerHTML = h + '<div class="callout">No recent games published yet. This fills in with the nightly build once games are played.</div>'; return; }
      h += '<div class="callout small">Window: <b>' + esc(U.date(new Date(F.from + 'T12:00:00Z'))) + ' – ' + esc(U.date(new Date(F.to + 'T12:00:00Z'))) + '</b> (' + F.n + ' players with games). Two weeks is a small sample: most streaks fade. For whether a scoring run is shooting luck, see <a href="#/luck">Buy Low / Sell High</a>; for next week\'s adds, the <a href="#/pickup">Pickup Planner</a>.</div>';
      h += '<div class="controls"><div class="seg" role="group"><button data-k="S" class="' + (k === 'S' ? 'on' : '') + '">Skaters</button><button data-k="G" class="' + (k === 'G' ? 'on' : '') + '">Goalies</button></div></div>';
      var rows = E.P.map(function (p) { var f = DP.formOf(p); return f && f.kind === k ? { p: p, f: f } : null; }).filter(Boolean);
      var line = function (r) {
        var f = r.f, p = r.p;
        if (k === 'G') return '<span class="small muted">' + f.gp + ' GP · ' + U.rate(f.sv) + ' SV% (' + (f.lgAvg ? 'league ' : 'proj ') + U.rate(f.svP) + ') · ' + (f.gaa || 0).toFixed(2) + ' GAA · ' + f.w + ' W</span>';
        var L = p.l14;
        return '<span class="small muted">' + f.gp + ' GP · ' + L[2] + 'G ' + L[3] + 'A · ' + L[5] + ' SOG · ' + L[7] + ' Hit · ' + L[8] + ' Blk</span>';
      };
      var score = function (r) { return k === 'G' ? r.f.gsax : r.f.extra; };
      var right = function (r) { return k === 'G' ? '<b class="' + (r.f.gsax > 0 ? 'good' : 'bad') + '">' + U.sgn(r.f.gsax, 1) + '</b><br><span class="small muted">goals saved</span>' : (r.f.pct === null ? '<b>new</b><br><span class="small muted">no projection</span>' : '<b class="' + (r.f.pct > 0 ? 'good' : 'bad') + '">' + U.sgn(r.f.pct * 100, 0) + '%</b><br><span class="small muted">vs projection</span>'); };
      var li = function (r, i) { return '<li class="' + ui.xm(i, 5) + '"><div class="fml">' + ui.pcell(r.p, { pos: 1 }) + '<div class="fmd">' + line(r) + (r.p.gm && r.p.gm !== me ? ' · ' + U.teamLabel(r.p.gm) : '') + '</div></div><span class="num fmr">' + right(r) + '</span></li>'; };
      var card = function (title, hint, list, extra) { return '<div class="card"><h2>' + title + '</h2><div class="hint">' + hint + '</div>' + (list.length ? '<ul class="list-plain fmlist">' + list.map(li).join('') + '</ul>' + ui.xmore(list.length, 5) : '<p class="small muted">Nobody yet.</p>') + (extra || '') + '</div>'; };
      var meaningful = function (r) { return k === 'G' || r.f.vP >= 0.05; };
      var hot = rows.filter(function (r) { return score(r) > 0; }).sort(function (a, b) { return score(b) - score(a); });
      var cold = rows.filter(function (r) { return score(r) < 0 && meaningful(r) && r.f.gp >= (k === 'G' ? MIN_G : 4); }).sort(function (a, b) { return score(a) - score(b); });
      h += '<div class="grid g2">';
      h += card('Hottest', k === 'G' ? 'Goals saved above what his projected save % would allow on the shots he faced.' : 'Most category value above his own projection over the stretch (rate gap × games).', hot.slice(0, 10));
      h += card('Coldest', k === 'G' ? 'Goals allowed above his projected save %.' : 'Furthest below his projection, among regulars (4+ games).', cold.slice(0, 10));
      h += card('Hot free agents', 'Unowned and running above projection. Next week\'s best adds against your opponent are on the Pickup Planner.', hot.filter(function (r) { return !r.p.gm; }).slice(0, 10), '<p class="small"><a href="#/pickup">Pickup Planner →</a></p>');
      if (me) {
        var mine = rows.filter(function (r) { return r.p.gm === me; }).sort(function (a, b) { return score(b) - score(a); });
        h += card(U.teamBadge(me) + ' Your roster', 'Everyone on ' + esc(U.teamName(me)) + ' with ' + (k === 'G' ? MIN_G : MIN_S) + '+ games in the window, hottest first.', mine);
      }
      h += '</div><div id="fm-st"></div><div class="u-mt card flush"><h2>Everyone</h2><div class="hint">Per-game numbers over the last 14 days next to his projection (the preseason projection once the season has started).</div><div id="fm-t" class="u-pad u-padb"></div></div>';
      el.innerHTML = h;
      U.qsa('[data-k]', el).forEach(function (b) { b.addEventListener('click', function () { DP.go('form', null, { k: b.dataset.k === 'G' ? 'G' : undefined }); }); });
      if (DP.loadStreaks) DP.loadStreaks(function (S) { var box = U.qs('#fm-st', el); if (S && box && document.body.contains(box)) streaks(box, S, k, me); });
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
        { k: 'pct', l: 'vs proj', cls: 'num', v: function (r) { return r.f.pct; }, f: function (r) { return r.f.pct === null ? '–' : '<b class="' + (r.f.pct > 0 ? 'good' : 'bad') + '">' + U.sgn(r.f.pct * 100, 0) + '%</b>'; }, title: 'Category value per game, last 14 days vs his projection' },
        { k: 'extra', l: 'Form', cls: 'num', v: function (r) { return r.f.extra; }, f: function (r) { return ui.delta(r.f.extra * 10, 1); }, title: 'Category value above projection over the stretch (×10)' }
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
      ui.table(U.qs('#fm-t', el), {
        rows: rows, sort: k === 'G' ? 'gsax' : 'extra', csv: 'hot-cold-' + (k === 'G' ? 'goalies' : 'skaters') + '.csv', search: function (r) { return r.p.n + ' ' + r.p.t; },
        rowCls: function (r) { return r.p.gm && r.p.gm === me ? 'mine' : ''; },
        filters: [{ l: 'Owner', opts: [['', 'Everyone'], ['mine', 'My team'], ['owned', 'Owned'], ['fa', 'Free agents']], fn: function (r, v) { return v === 'mine' ? r.p.gm === me : v === 'owned' ? !!r.p.gm : !r.p.gm; } }]
          .concat(k === 'S' ? [{ l: 'Pos', opts: [['', 'All'], ['F', 'F'], ['D', 'D']], fn: function (r, v) { return v === 'D' ? r.p.D || r.p.fd : !r.p.D; } }] : []),
        cols: k === 'G' ? colsG : colsS
      });
    }
  };
})();
