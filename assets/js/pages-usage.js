/* Dynasty Puck HQ - Ice Time: how much each skater plays, from the NHL stats API "timeonice" report in the nightly
   build. p.ice = [TOI per game this season, PP TOI per game, last season's TOI per game, PP per game, GP] (minutes; last
   season only with 10+ GP), p.i14 = [TOI per game, PP per game] over the last 14 days (the Hot & Cold window). More ice
   time, and power-play time above all, usually comes before more points: the coach sees something. A record of usage,
   not a projection. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var MIN_GP = 5;

  // minutes -> "18:24"
  DP.mmss = function (m) {
    if (m === null || m === undefined || isNaN(m)) return '–';
    var s = Math.round(Math.abs(m) * 60), mm = Math.floor(s / 60), ss = s % 60;
    return (m < 0 ? '−' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss;
  };
  var dmm = function (d) { return d === null || d === undefined ? '' : (d >= 0 ? '+' : '−') + DP.mmss(Math.abs(d)); };
  var dcell = function (d, big) {
    if (d === null || d === undefined) return '<span class="faint">–</span>';
    var cls = d >= big ? 'good' : d <= -big ? 'bad' : 'muted';
    return '<span class="' + cls + '">' + dmm(d) + '</span>';
  };

  // { toi, pp, last, lastPp, lastGp, toi14, pp14, dS, dPp, d14, dPp14 } or null
  DP.iceOf = function (p) {
    var I = p && p.ice; if (!I || p.G || !p.ytd || p.ytd[0] < 1) return null;
    var o = { gp: p.ytd[0], toi: I[0], pp: I[1], last: I.length > 2 ? I[2] : null, lastPp: I.length > 3 ? I[3] : null, lastGp: I.length > 4 ? I[4] : null,
      toi14: p.i14 ? p.i14[0] : null, pp14: p.i14 ? p.i14[1] : null, gp14: p.l14 ? p.l14[0] : 0 };
    o.dS = o.last === null ? null : o.toi - o.last;
    o.dPp = o.lastPp === null ? null : o.pp - o.lastPp;
    o.d14 = o.toi14 === null ? null : o.toi14 - o.toi;
    o.dPp14 = o.pp14 === null ? null : o.pp14 - o.pp;
    return o;
  };

  // production per 60 minutes of ice time this season (10+ GP): points, goals, shots, hits + blocks. A player who scores a
  // lot in few minutes is the classic "if his minutes go up" candidate.
  var MIN_GP60 = 10;
  DP.per60 = function (p) {
    var o = DP.iceOf(p); if (!o || o.gp < MIN_GP60 || !(o.toi > 0)) return null;
    var y = p.ytd, min = o.gp * o.toi, r = function (x) { return x * 60 / min; };
    return { p60: r(y[2] + y[3]), g60: r(y[2]), sog60: r(y[5]), phys60: r(y[7] + y[8]), toi: o.toi, gp: o.gp };
  };
  // underused scorers: points per 60 in the top quarter of their position group (F or D, 10+ GP), ice time per game
  // below that group's median. Sorted by points per 60.
  DP.underused = function () {
    var R = DP.E.P.filter(function (p) { return !p.G && p.ice; }).map(function (p) { return { p: p, s: DP.per60(p) }; }).filter(function (x) { return x.s; }), out = [];
    ['F', 'D'].forEach(function (g) {
      var G = R.filter(function (x) { return (x.p.pos === 'D') === (g === 'D'); }); if (G.length < 8) return;
      var q = function (arr, k) { var s = arr.slice().sort(function (a, b) { return a - b; }); return DP.pctile ? DP.pctile(s, k) : s[Math.floor((s.length - 1) * k)]; };
      var p75 = q(G.map(function (x) { return x.s.p60; }), 0.75), med = q(G.map(function (x) { return x.s.toi; }), 0.5);
      G.forEach(function (x) { if (x.s.p60 >= p75 && x.s.toi < med) out.push(Object.assign({ grp: g, p75: p75, med: med }, x)); });
    });
    return out.sort(function (a, b) { return b.s.p60 - a.s.p60; });
  };

  // one line for the player page
  DP.iceLine = function (p) {
    var o = DP.iceOf(p); if (!o) return '';
    var bits = ['<b>' + DP.mmss(o.toi) + '</b> a game (power play ' + DP.mmss(o.pp) + ')'];
    if (o.toi14 !== null && o.gp14 >= 2) bits.push('last 14 days ' + DP.mmss(o.toi14) + ' ' + dcell(o.d14, 1) + ', PP ' + DP.mmss(o.pp14));
    if (o.last !== null) bits.push(U.season(DP.meta.seasonId - 10001) + ': ' + DP.mmss(o.last) + ' (PP ' + DP.mmss(o.lastPp) + ') ' + dcell(o.dS, 1));
    var s6 = DP.per60(p); if (s6) bits.push(U.fmt(s6.p60, 2) + ' points per 60 minutes');
    return '<p class="u-mts small"><b>' + ui.icon('clock') + ' Ice time</b>: ' + bits.join(' · ') + ' <a href="#/usage">Ice Time →</a></p>';
  };

  DP.usageData = function () {
    return DP.E.P.filter(function (p) { return !p.G && p.ice && p.ytd && p.ytd[0] >= MIN_GP; }).map(function (p) { return { p: p, o: DP.iceOf(p) }; }).filter(function (x) { return x.o; });
  };

  function topList(rows, key, n, fmt) {
    var R = rows.filter(function (x) { return x.o[key] !== null && x.o[key] !== undefined; }).sort(function (a, b) { return b.o[key] - a.o[key]; }).slice(0, n);
    if (!R.length) return '<p class="small muted">Nothing yet.</p>';
    return '<ol class="list-plain uslist">' + R.map(function (x, i) {
      return '<li class="' + (x.p.gm && x.p.gm === DP.state.team ? 'mine' : '') + ui.xm(i, 5) + '"><span class="us-p">' + ui.pcell(x.p, { pos: 1 }) + '</span><span class="us-o small">' + ui.owner(x.p) + '</span><span class="us-v num">' + fmt(x) + '</span></li>';
    }).join('') + '</ol>' + ui.xmore(R.length, 5);
  }

  DP.pages.usage = {
    title: 'Ice Time',
    render: function (el, hsh) {
      var me = DP.state.team, q = hsh.q, R = DP.usageData(), last = U.season(DP.meta.seasonId - 10001);
      var h = '<div class="page-head"><h1>' + ui.icon('usage') + 'Ice Time</h1><p class="sub">How much every skater plays: time on ice per game this season, on the power play, over the last 14 days and against last season. More minutes, and power-play minutes above all, often come before more points. From the NHL\'s time-on-ice report, updated nightly.</p></div>';
      if (!R.length) { el.innerHTML = h + '<div class="callout">Ice time arrives with the next nightly update.</div>'; return; }
      var fa = R.filter(function (x) { return !x.p.gm; }), young = R.filter(function (x) { return x.p.age && x.p.age < 26; });
      h += '<div class="grid g3">' +
        '<div class="card"><h3>More ice than last season</h3><div class="hint">Time on ice per game, this season minus ' + esc(last) + ' (10+ GP then).</div>' + topList(R, 'dS', 8, function (x) { return '<b class="good">' + dmm(x.o.dS) + '</b> <span class="faint small">' + DP.mmss(x.o.toi) + '</span>'; }) + '</div>' +
        '<div class="card"><h3>Rising in the last 14 days</h3><div class="hint">Last 14 days minus his season average (2+ games in the stretch).</div>' + topList(R.filter(function (x) { return x.o.gp14 >= 2; }), 'd14', 8, function (x) { return '<b class="good">' + dmm(x.o.d14) + '</b> <span class="faint small">' + DP.mmss(x.o.toi14) + '</span>'; }) + '</div>' +
        '<div class="card"><h3>Free agents on the power play</h3><div class="hint">Unowned skaters with the most power-play time per game, last 14 days (season if no games).</div>' + topList(fa.map(function (x) { return { p: x.p, o: Object.assign({}, x.o, { ppk: x.o.gp14 >= 2 && x.o.pp14 !== null ? x.o.pp14 : x.o.pp }) }; }), 'ppk', 8, function (x) { return '<b>' + DP.mmss(x.o.ppk) + '</b> <span class="faint small">PP/gp</span>'; }) + '</div>' +
        '</div>';
      var UU = DP.underused();
      h += '<div class="u-mb card"><h3>Underused scorers</h3><div class="hint">Points per 60 minutes in the top quarter of their position (forwards or defense, 10+ games) while playing less than the median ice time. If the minutes go up, the points usually follow: a record of this season, not a projection.</div>' +
        (UU.length ? '<ol class="list-plain uslist">' + UU.slice(0, 12).map(function (x, i) { return '<li class="' + (x.p.gm && x.p.gm === DP.state.team ? 'mine' : '') + ui.xm(i, 5) + '"><span class="us-p">' + ui.pcell(x.p, { pos: 1 }) + '</span><span class="us-o small">' + ui.owner(x.p) + '</span><span class="us-v num"><b>' + U.fmt(x.s.p60, 2) + '</b> <span class="faint small">P/60 · ' + DP.mmss(x.s.toi) + '</span></span></li>'; }).join('') + '</ol>' + ui.xmore(Math.min(12, UU.length), 5) : '<p class="small muted">Nobody yet (needs 10+ games).</p>') + '</div>';
      h += '<div class="card"><h3>Young players getting more power-play time</h3><div class="hint">25 and under: power-play time per game this season minus ' + esc(last) + '. One of the signals Breakout Watch adds up.</div>' + topList(young, 'dPp', 10, function (x) { return '<b class="good">' + dmm(x.o.dPp) + '</b> <span class="faint small">PP ' + DP.mmss(x.o.pp) + '</span>'; }) + '</div>';
      el.innerHTML = h + '<div id="us-t" class="u-mt"></div><p class="small muted">Minutes:seconds per game. Δ = change; green = up a minute or more (a game), red = down a minute or more. Last season needs 10+ games then; the last 14 days needs 2+ games. P/60 = goals + assists per 60 minutes on the ice (10+ games).</p>';
      ui.table(U.qs('#us-t', el), {
        rows: R, sort: q.sort || 'toi', csv: 'ice-time.csv', search: function (x) { return x.p.n + ' ' + (x.p.nt || '') + ' ' + (x.p.gm || ''); },
        rowCls: function (x) { return x.p.gm && x.p.gm === me ? 'mine' : ''; },
        filters: [{ l: 'Owner', opts: [['', 'Everyone'], ['mine', 'My team'], ['owned', 'Owned'], ['fa', 'Free agents']], def: q.owner || '', fn: function (x, v) { return v === 'mine' ? x.p.gm === me : v === 'owned' ? !!x.p.gm : !x.p.gm; } },
          { l: 'Position', opts: [['', 'All'], ['F', 'Forwards'], ['D', 'Defense']], fn: function (x, v) { return v === 'D' ? x.p.pos === 'D' : x.p.pos !== 'D'; } },
          { l: 'Age', opts: [['', 'Any age'], ['25', '25 and under']], def: q.age || '', fn: function (x, v) { return x.p.age && x.p.age < 26; } }],
        cols: [
          { k: 'n', l: 'Player', v: function (x) { return x.p.n; }, f: function (x) { return ui.pcell(x.p, { pos: 1 }); } },
          { k: 'own', l: 'Owner', v: function (x) { return x.p.gm || 'zz'; }, f: function (x) { return ui.owner(x.p); }, asc: true },
          { k: 'gp', l: 'GP', cls: 'num', v: function (x) { return x.o.gp; } },
          { k: 'toi', l: 'TOI/gp', cls: 'num', v: function (x) { return x.o.toi; }, f: function (x) { return '<b>' + DP.mmss(x.o.toi) + '</b>'; } },
          { k: 'dS', l: 'Δ ' + last.slice(-5), cls: 'num', v: function (x) { return x.o.dS === null ? -99 : x.o.dS; }, f: function (x) { return dcell(x.o.dS, 1); }, title: 'This season minus last season, per game' },
          // the last 14 days only with 2+ games in them, as the note under the table says (data audit, 2026-12-13)
          { k: 'toi14', l: '14 d', cls: 'num', v: function (x) { return x.o.toi14 === null || x.o.gp14 < 2 ? -1 : x.o.toi14; }, f: function (x) { return x.o.toi14 === null || x.o.gp14 < 2 ? '<span class="faint" title="' + (x.o.gp14 ? '1 game' : 'No games') + ' in the last 14 days">–</span>' : DP.mmss(x.o.toi14); }, title: 'Last 14 days, per game (2+ games)' },
          { k: 'd14', l: 'Δ 14 d', cls: 'num', v: function (x) { return x.o.d14 === null || x.o.gp14 < 2 ? -99 : x.o.d14; }, f: function (x) { return x.o.gp14 < 2 ? '<span class="faint">–</span>' : dcell(x.o.d14, 1); }, title: 'Last 14 days minus the season average' },
          { k: 'pp', l: 'PP/gp', cls: 'num', v: function (x) { return x.o.pp; }, f: function (x) { return DP.mmss(x.o.pp); } },
          { k: 'dPp', l: 'Δ PP', cls: 'num', v: function (x) { return x.o.dPp === null ? -99 : x.o.dPp; }, f: function (x) { return dcell(x.o.dPp, 0.5); }, title: 'Power-play time per game, this season minus last' },
          { k: 'pp14', l: 'PP 14 d', cls: 'num', v: function (x) { return x.o.pp14 === null || x.o.gp14 < 2 ? -1 : x.o.pp14; }, f: function (x) { return x.o.pp14 === null || x.o.gp14 < 2 ? '<span class="faint">–</span>' : DP.mmss(x.o.pp14); } },
          { k: 'p60', l: 'P/60', cls: 'num', v: function (x) { var s = DP.per60(x.p); return s ? s.p60 : -1; }, f: function (x) { var s = DP.per60(x.p); return s ? U.fmt(s.p60, 2) : '<span class="faint">–</span>'; }, title: 'Goals + assists per 60 minutes of ice time this season (10+ GP)' },
          { k: 'dv', l: 'Dynasty', cls: 'num', v: function (x) { return x.p.DV; }, f: function (x) { return U.fmt(x.p.DV, 1); } }
        ]
      });
    }
  };

  // My Page widget: the biggest jumps in ice time per game vs last season (your roster or everyone)
  (DP.regWidget || function (k, s) { (DP._wq = DP._wq || []).push([k, s]); })('ice', { name: 'Ice time risers', ic: '🕒', cat: 'players', team: 1, anyTeam: 1, ns: [5, 8, 12], n: 6, desc: 'Skaters playing the most extra minutes a game compared with last season, on your roster or anywhere.', link: function () { return '#/usage?sort=dS'; },
    render: function (box, o, t) {
      var H = DP.myWidgetHelpers, R = DP.usageData().filter(function (x) { return x.o.dS !== null && (o.team === '*' ? true : x.p.gm === t); }).sort(function (a, b) { return b.o.dS - a.o.dS; });
      box.innerHTML = R.length ? H.list(R.slice(0, o.n || 6).map(function (x) { return H.li(ui.plink(x.p) + ' <span class="faint small">' + (o.team === '*' ? esc(x.p.gm ? U.teamName(x.p.gm) : 'FA') + ' · ' : '') + DP.mmss(x.o.toi) + '</span>', '<b class="' + (x.o.dS >= 0 ? 'good' : 'bad') + '">' + dmm(x.o.dS) + '</b>'); })) : '<p class="small muted">No ice-time data yet.</p>';
    } });
})();
