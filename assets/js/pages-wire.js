/* Dynasty Puck HQ - Moves (a view of the League Feed): every move this season (Fantrax log: adds, drops, trades, picks, cap space), the
   best pickups (dynasty value when added vs now from data/values.js, and what they produced in the adding team's
   locked lineups from data/weeks/wNN.js), the drops that got away, and how active each GM has been. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var KIND = { add: ['Add', 'good'], drop: ['Drop', 'bad'], move: ['Trade', 'info'], pick: ['Pick', 'info'], cap: ['Cap space', 'warn'] };

  // value of a player on the first night on file on or after date d (null = not on file, or before the nights scored again so far)
  DP.valueAt = function (id, d) {
    var V = DP.values, o = V && V.p[id]; if (!o || (V.half && d < V.dates[0])) return null;
    for (var i = 0; i < V.dates.length; i++) if (V.dates[i] >= d) return i === V.dates.length - 1 ? DP.valueNow(id) : o.v[i];
    return DP.valueNow(id);
  };
  // a player's lines in one team's locked lineups over the finished weeks starting on or after `from`
  // (until: the day he left that team after this add; a later re-add counts its own weeks, not this one's: eighth data
  // audit, a week counted twice after a drop and a re-add)
  DP.startsFor = function (id, team, from, details, until) {
    var E = DP.E, out = { wk: 0, line: null };
    details.forEach(function (W) {
      var w = E.weeks[W.n - 1], T = W.teams && W.teams[team];
      if (!w || w.end < from || (until && w.start > until) || !T || (T.active || []).indexOf(id) < 0) return;
      out.wk++;
      var l = T.pl && T.pl[id]; if (!l) return;
      if (!out.line) out.line = l.map(function () { return 0; });
      l.forEach(function (v, i) { out.line[i] += v; });
    });
    return out;
  };
  function lineTxt(p, s) {
    if (!s.line) return s.wk ? 'no games' : '';
    var l = s.line;
    if (p && p.G) return l[0] + ' GP · ' + l[1] + ' W · ' + (l[3] ? U.rate(U.gSv(l)) : '–') + ' SV%' + (l[4] ? ' · ' + l[4] + ' SO' : '');
    return l[0] + ' GP · ' + l[1] + ' G · ' + l[2] + ' A · ' + l[4] + ' SOG · ' + (l[6] + l[7]) + (l[6] + l[7] === 1 ? ' hit or block' : ' hits+blocks');
  }
  DP.transactions = function (details) {
    var E = DP.E, M = (DP.league.moves || []).slice();
    var now = DP.valueNow;
    var left = function (m) {   // the first move that took him off m.to after this add (a drop or a trade)
      var i = M.indexOf(m), out = null;
      M.forEach(function (x, j) { if (x.id === m.id && x.from === m.to && (x.d > m.d || (x.d === m.d && j > i)) && (!out || x.d < out.d)) out = x; });
      return out;
    };
    var adds = M.filter(function (m) { return m.type === 'add'; }).map(function (m) {
      var p = E.byId[m.id], v0 = DP.valueAt(m.id, m.d), v1 = now(m.id), gone = left(m), st = DP.startsFor(m.id, m.to, m.d, details, gone && gone.d);
      return { gone: gone, m: m, p: p, v0: v0, v1: v1, d: v0 !== null && v1 !== null ? v1 - v0 : null, st: st, kept: p && p.gm === m.to };
    });
    var drops = M.filter(function (m) { return m.type === 'drop'; }).map(function (m) {
      var p = E.byId[m.id], v0 = DP.valueAt(m.id, m.d), v1 = now(m.id);
      return { m: m, p: p, v0: v0, v1: v1, d: v0 !== null && v1 !== null ? v1 - v0 : null, gm: p && p.gm };
    });
    var act = {}; E.teams.forEach(function (t) { act[t] = { t: t, add: 0, drop: 0, trade: 0, cap: 0 }; });
    var trades = E.tradeCount();
    M.forEach(function (m) {
      if (m.type === 'add' && act[m.to]) act[m.to].add++;
      else if (m.type === 'drop' && act[m.from]) act[m.from].drop++;
      else if (m.type === 'cap') { if (act[m.from]) act[m.from].cap -= m.amt / 1e6; if (act[m.to]) act[m.to].cap += m.amt / 1e6; }
    });
    E.teams.forEach(function (t) { act[t].trade = trades[t] || 0; act[t].total = act[t].add + act[t].drop + act[t].trade; });
    return { all: M, adds: adds, drops: drops, act: E.teams.map(function (t) { return act[t]; }) };
  };

  // a pickup who isn't on that team any more: whether he was dropped or traded, and when ('' while he is there)
  DP.pickupGone = function (a) { return a.kept ? '' : a.gone ? (a.gone.type === 'drop' ? 'dropped again ' : 'traded away ') + U.moveDate(a.gone) : 'not on the team any more'; };

  // the best pickups first: value gained since the add plus 0.6 for each week in the adding team's lineup. Only players worth
  // more now than on the night they were added (by what the page shows): "3.4 to 3.0" was called a best pickup until 2026-12-24
  DP.goodPickups = function (adds) {
    var score = function (a) { return a.d + 0.6 * a.st.wk; };
    return adds.filter(function (a) { return a.p && a.d !== null && +U.fmt(a.v1, 1) > +U.fmt(a.v0, 1); }).sort(function (a, b) { return score(b) - score(a); });
  };

  // the "Moves" view of the League Feed: best pickups, the ones that got away, the full log. team: the log's first filter
  DP.movesView = function (el, team) {
    var E = DP.E, me = DP.state.team;
    el.innerHTML = '<div class="lz"><p class="muted small">Loading the value history and the weekly lines…</p></div>';
    var weeks = E.history().weeks.map(function (w) { return w.n; });
    DP.loadValues(function () {
      DP.loadWeeks(weeks, function (details) {
        var box = U.qs('.lz', el); if (!box) return;
        var X = DP.transactions(details), hh = '';
        var best = DP.goodPickups(X.adds).slice(0, 10);
        var li = function (a) {
          return '<li><div class="fml">' + ui.pcell(a.p, { pos: 1 }) + '<div class="fmd small muted">' + esc(U.moveDate(a.m)) + ' · ' + U.teamLabel(a.m.to) + (a.kept ? '' : ' · ' + esc(DP.pickupGone(a))) + (a.st.wk ? ' · ' + a.st.wk + ' week' + (a.st.wk > 1 ? 's' : '') + ' started: ' + esc(lineTxt(a.p, a.st)) : ' · not started yet') + '</div></div>' +
            '<span class="fmr small">' + (a.v0 === null && a.v1 === null ? '–' : (a.v0 === null ? '–' : U.fmt(a.v0, 1)) + ' → <b>' + (a.v1 === null ? '–' : U.fmt(a.v1, 1)) + '</b><br>' + ui.delta(a.d, 1)) + '</span></li>';
        };
        var gone = X.drops.filter(function (d) { return d.p && d.d !== null && d.d > 0.3; }).sort(function (a, b) { return b.d - a.d; }).slice(0, 8);
        hh += '<div class="' + (gone.length > 3 ? 'grid g2' : 'grid') + '"><div class="card"><h2>Best pickups of the season</h2><div class="hint">Players worth more now than when they were added: value gained since plus weeks in the adding team\'s locked lineup. Value then → now (model estimate).</div>' + (best.length ? '<ul class="list-plain fmlist' + (gone.length > 3 ? '' : ' two') + '">' + best.map(li).join('') + '</ul>' : '<p class="small muted">' + (X.adds.length ? 'No pickup is worth more now than when he was added.' : 'No pickups yet.') + '</p>') + '</div>';
        hh += '<div class="card"><h2>The ones that got away</h2><div class="hint">Dropped players whose value has gone up most since.</div>' + (gone.length ? '<ul class="list-plain fmlist">' + gone.map(function (d) {
          return '<li><div class="fml">' + ui.pcell(d.p, { pos: 1 }) + '<div class="fmd small muted">dropped ' + esc(U.moveDate(d.m)) + ' by ' + U.teamLabel(d.m.from) + ' · now ' + (d.gm ? 'with ' + U.teamLabel(d.gm) : 'a free agent') + '</div></div><span class="fmr small">' + U.fmt(d.v0, 1) + ' → <b>' + U.fmt(d.v1, 1) + '</b><br>' + ui.delta(d.d, 1) + '</span></li>';
        }).join('') + '</ul>' : '<p class="small muted">No dropped player has gained much value since.</p>') + '</div></div>';
        hh += '<div class="u-mt card flush"><h2>Every move</h2><div id="mv-log" class="u-pad u-padb"></div></div>';
        box.innerHTML = hh;
        var byAdd = {}; X.adds.forEach(function (a) { byAdd[a.m.d + a.m.id] = a; });
        // on a phone a move is one entry: the player, under the name what happened, who did it and when, beside it the value
        // (a phone starts without the other columns: the button beside "Filters" brings them back)
        var PH = DP.C.phone(), did = function (m) {
          var k = KIND[m.type] || [m.type, ''], t = function (g) { return U.teamChip(g); };
          return '<span class="pmore small"><span class="badge ' + k[1] + '">' + esc(k[0]) + '</span> <span class="muted nw">' + esc(U.moveDate(m)) + '</span></span>' +
            (m.from || m.to ? '<span class="pmore small">' + (m.from && m.to ? t(m.from) + ' → ' + t(m.to) : t(m.to || m.from)) + '</span>' : '');
        };
        ui.table(U.qs('#mv-log', el), {
          rows: X.all.slice().reverse(), sort: 'd', csv: 'transactions.csv', empty: 'No moves yet this season.', search: function (m) { return m.n + ' ' + (m.from || '') + ' ' + (m.to || ''); },
          rowCls: function (m) { return me && (m.to === me || m.from === me) ? 'mine' : ''; },
          filters: [{ l: 'Type', opts: [['', 'All'], ['add', 'Adds'], ['drop', 'Drops'], ['move', 'Trades'], ['pick', 'Picks'], ['cap', 'Cap space']], fn: function (m, v) { return m.type === v; } },
            { l: 'Team', opts: [['', 'Everyone']].concat(E.teams.map(function (t) { return [t, U.teamName(t)]; })), fn: function (m, v) { return m.to === v || m.from === v; }, def: team || '' }],
          cols: [
            { k: 'd', off: PH, l: 'Date seen', title: 'The night the nightly sync saw the move (Fantrax\'s own time can be the day before). Two dates: Fantrax couldn\'t be read in between, so the move came some time from the first to the second', v: function (m) { return m.d; }, f: function (m) { return '<span class="small nw">' + esc(U.moveDate(m)) + '</span>'; } },
            { k: 'type', off: PH, l: 'Type', v: function (m) { return m.type; }, f: function (m) { var k = KIND[m.type] || [m.type, '']; return '<span class="badge ' + k[1] + '">' + esc(k[0]) + '</span>'; } },
            { k: 'n', lead: 1, l: 'What', v: function (m) { return m.n; }, f: function (m) { var p = DP.E.byId[m.id]; return (p ? ui.pcell(p, { pos: 1 }) : esc(U.fxLabel(m.n))) + (PH ? did(m) : ''); } },
            { k: 'from', off: PH, l: 'From', v: function (m) { return m.from || ''; }, f: function (m) { return m.from ? U.teamLabel(m.from) : '<span class="muted">FA</span>'; } },
            { k: 'to', off: PH, l: 'To', v: function (m) { return m.to || ''; }, f: function (m) { return m.to ? U.teamLabel(m.to) : '<span class="muted">FA</span>'; } },
            { k: 'ct', off: PH, l: 'Contract', v: function (m) { return m.sal || 0; }, f: function (m) { return m.type === 'cap' ? U.m(m.amt / 1e6, 2) : m.ct ? esc(m.ct) + (m.sal ? ' ' + U.m(m.sal / 1e6, 2) : '') : ''; } },
            { k: 'val', ph: 1, l: 'Value then → now', cls: 'num', v: function (m) { return DP.valueNow(m.id); }, f: function (m) { var v0 = DP.valueAt(m.id, m.d), o = DP.values && DP.values.p[m.id]; if (!o) return ''; var v1 = DP.valueNow(m.id); if (v0 === null && v1 === null) return '<span class="faint">–</span>'; return (v0 === null ? '–' : U.fmt(v0, 1)) + ' → ' + U.fmt(v1, 1); } },
            { k: 'st', off: PH, l: 'Since', v: function (m) { var a = byAdd[m.d + m.id]; return a ? a.st.wk : -1; }, f: function (m) { var a = byAdd[m.d + m.id]; return a && a.st.wk ? '<span class="small">' + a.st.wk + ' wk: ' + esc(lineTxt(a.p, a.st)) + '</span>' : ''; } }
          ].sort(function (a, b) { return PH ? (b.lead || 0) - (a.lead || 0) : 0; })
        });
      });
    });
  };
})();
