/* Dynasty Puck HQ - League Feed: one timeline of what happened, newest first. Trades and adds/drops (Fantrax logs),
   line and power-play moves of owned players plus free agents promoted (Daily Faceoff depth charts, data/depthlog.js),
   the biggest dynasty value swings between nights on file (data/values.js) and every week's final results. Filters by
   team and kind. The depth log and value history load on demand. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var KINDS = [['trade', '🤝', 'Trades'], ['move', '🧾', 'Adds & drops'], ['line', '🔀', 'Line & PP'], ['value', '📈', 'Value swings'], ['result', '🏒', 'Results']];
  var KIC = {}; KINDS.forEach(function (k) { KIC[k[0]] = k[1]; });
  var PROMO = function (e) { return e.up && ((e.k === 'pp' && e.to === 'PP1') || (e.k === 'line' && (e.to === 'F1' || e.to === 'F2' || e.to === 'D1')) || (e.k === 'g' && e.to === 'G1')); };
  function chip(e) { var lab = function (x) { return x || (e.k === 'line' ? 'out' : e.k === 'pp' ? 'none' : '–'); }; return '<span class="lchip ' + (e.up ? 'up' : 'dn') + '">' + esc(lab(e.from)) + ' → <b>' + esc(lab(e.to)) + '</b></span>'; }
  function addDay(d, k) { return new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10); }

  // items: { d, k, teams: [codes], html, w (weight, for ordering inside a day) }
  DP.feedItems = function (opt) {
    opt = opt || {};
    var E = DP.E, out = [];
    // trades
    ((DP.league && DP.league.trades) || []).forEach(function (tr) {
      out.push({ d: U.moveDay(tr), k: 'trade', teams: tr.teams.slice(), w: 5, html: DP.tradeGot(tr, function (t) { return U.teamChip(t, { link: 1 }); }) + (U.moveSpan(tr) ? ' <span class="faint small">(some time ' + esc(U.moveDate(tr)) + ')</span>' : '') + '. <a href="' + DP.tradeHref(tr) + '" aria-label="What the trade between ' + esc(tr.teams.map(U.teamName).join(' and ')) + ' is worth today">What it is worth today →</a>' });
    });
    // adds and drops (one item per team per day)
    var md = {};
    (DP.league.moves || []).forEach(function (m) {
      if (m.type !== 'add' && m.type !== 'drop') return;
      var t = m.type === 'add' ? m.to : m.from, day = U.moveDay(m), k = day + '|' + t;
      (md[k] = md[k] || { d: day, t: t, gap: U.moveSpan(m) ? U.moveDate(m) : '', add: [], drop: [] })[m.type].push(m);
    });
    Object.keys(md).forEach(function (k) {
      var x = md[k], nm = function (m) { var p = E.byId[m.id]; return p ? ui.plink(p) : esc(m.n); };
      out.push({ d: x.d, k: 'move', teams: [x.t], w: 3, html: U.teamChip(x.t, { link: 1 }) + (x.add.length ? ' added ' + x.add.map(nm).join(', ') : '') + (x.add.length && x.drop.length ? ';' : '') + (x.drop.length ? ' dropped ' + x.drop.map(nm).join(', ') : '') + (x.gap ? ' <span class="faint small">(some time ' + esc(x.gap) + ')</span>' : '') + '.' });
    });
    // weekly results
    E.history().weeks.forEach(function (w) {
      if (!w.games || !w.games.length) return;
      var wk = E.weeks[w.n - 1], big = w.games.map(function (g) { return { g: g, m: Math.abs(g.sa.W - g.sb.W) }; }).sort(function (a, b) { return b.m - a.m; })[0];
      w.games.forEach(function (g) {
        var aw = g.sa.W > g.sa.L, bw = g.sb.W > g.sb.L, win = aw ? g.a : bw ? g.b : null, lose = aw ? g.b : bw ? g.a : null, s = aw ? g.sa : g.sb;
        out.push({ d: addDay(wk.end, 1), k: 'result', teams: [g.a, g.b], w: 1, html: 'Week ' + w.n + ': ' + (win ? U.teamChip(win, { link: 1 }) + ' beat ' + U.teamChip(lose, { link: 1 }) + ' <b class="num">' + s.W + '-' + s.L + (s.T ? '-' + s.T : '') + '</b>' : U.teamChip(g.a, { link: 1 }) + ' and ' + U.teamChip(g.b, { link: 1 }) + ' tied <b class="num">' + g.sa.W + '-' + g.sa.L + '-' + g.sa.T + '</b>') + (big && big.g === g && big.m >= 8 ? ' <span class="badge warn">blowout of the week</span>' : '') + (g === w.games[w.games.length - 1] ? ' <a href="#/weekly?w=' + w.n + '">The Weekly →</a>' : '') });
      });
    });
    // line and power-play moves (owned players by team and day; free agents promoted)
    var L = opt.lines;
    if (L && L.events) {
      var lm = {};
      DP.lineEvents(L, opt.lineDays || 400).forEach(function (e) {
        if (!e.p) return;
        var t = e.p.gm || (PROMO(e) ? 'FA' : null); if (!t) return;
        var k = e.d + '|' + t; (lm[k] = lm[k] || { d: e.d, t: t, ev: [] }).ev.push(e);
      });
      Object.keys(lm).forEach(function (k) {
        var x = lm[k];
        // a player who moved on the lines and on the power play the same day is named once, with both
        var ev = [], at = {}; x.ev.forEach(function (e) { var i = at[e.p.id]; if (i === undefined) { at[e.p.id] = ev.length; ev.push({ p: e.p, c: chip(e) }); } else ev[i].c += ' ' + chip(e); });
        out.push({ d: x.d, k: 'line', teams: x.t === 'FA' ? [] : [x.t], fa: x.t === 'FA', w: 2, html: (x.t === 'FA' ? '<b>Free agents moving up</b>: ' : U.teamChip(x.t, { link: 1 }) + ' line moves: ') + ev.slice(0, 6).map(function (e) { return ui.plink(e.p) + ' ' + e.c; }).join(', ') + (ev.length > 6 ? ' +' + (ev.length - 6) + ' more' : '') });
      });
    }
    // value swings between consecutive nights on file
    var V = opt.values;
    if (V && V.p && V.dates.length > 1) {
      for (var i = 1; i < V.dates.length; i++) {
        var sw = [];
        Object.keys(V.p).forEach(function (id) { var v = V.p[id].v, a = v[i - 1], b = v[i]; if (a !== null && b !== null && a !== undefined && b !== undefined && Math.abs(b - a) >= 1) sw.push({ id: id, d: b - a, b: b }); });
        if (!sw.length) continue;
        sw.sort(function (a, b) { return Math.abs(b.d) - Math.abs(a.d); });
        var top = sw.slice(0, 6).filter(function (x) { return E.byId[x.id]; }), gap = Math.round((Date.parse(V.dates[i]) - Date.parse(V.dates[i - 1])) / 864e5);
        if (!top.length) continue;
        out.push({ d: V.dates[i], k: 'value', teams: top.map(function (x) { return E.byId[x.id].gm; }).filter(Boolean), w: 0, html: '<b>Value swings</b>' + (gap > 1 ? ' over ' + gap + ' days' : '') + ': ' + top.map(function (x) { var p = E.byId[x.id]; return ui.plink(p) + ' <span class="nw">' + ui.delta(x.d, 1) + (p.gm ? ' ' + U.teamLabel(p.gm) : '') + '</span>'; }).join(', ') + '. <a href="#/movers">What moved →</a>' });
      }
    }
    out.sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : b.w - a.w; });
    return out;
  };
  DP.feedFilter = function (items, o) {
    return items.filter(function (x) {
      if (o.kinds && o.kinds.length && o.kinds.indexOf(x.k) < 0) return false;
      if (o.team && x.teams.indexOf(o.team) < 0) return false;
      if (o.since && x.d < o.since) return false;
      return true;
    });
  };
  // the whole league at once: other teams' line changes of a day in one line that opens (19 of the 25 newest lines were those, and the
  // trades and pickups got lost among them). The own team's stay as they are, and so do free agents who move up
  DP.feedFold = function (items) {
    var out = [], me = DP.state.team, by = {}, other = function (x) { return x.k === 'line' && !x.fa && x.teams[0] !== me; };
    items.forEach(function (x) { if (other(x)) (by[x.d] = by[x.d] || []).push(x); });
    var left = {}; Object.keys(by).forEach(function (d) { left[d] = by[d].length; });
    items.forEach(function (x, i) {
      var L = other(x) ? by[x.d] : null;
      if (!L || L.length < 3) return out.push(x);
      if (--left[x.d]) return;   // the day's last one stands for all of them, below the own team's
      out.push({ d: x.d, k: 'line', teams: [], w: x.w, n: L.length, html: '<details><summary>Line changes of ' + L.length + (me ? ' other' : '') + ' teams</summary><ul class="list-plain">' + L.map(function (y) { return '<li>' + y.html + '</li>'; }).join('') + '</ul></details>' });
    });
    // the own team's line first, then the free agents', then the folded one
    var rank = function (x) { return x.n ? 2 : x.fa ? 1 : 0; };
    return out.map(function (x, i) { return [x, i]; }).sort(function (a, b) { return a[0].d !== b[0].d || a[0].k !== 'line' || b[0].k !== 'line' ? a[1] - b[1] : rank(a[0]) - rank(b[0]) || a[1] - b[1]; }).map(function (x) { return x[0]; });
  };
  DP.feedHtml = function (items, max) {
    var h = '', last = null;
    items.slice(0, max || 999).forEach(function (x) {
      if (x.d !== last) { h += (last ? '</ul>' : '') + '<h2 class="feed-day">' + esc(U.date(new Date(x.d + 'T12:00:00Z'))) + '</h2><ul class="list-plain feed">'; last = x.d; }
      h += '<li class="feed-' + x.k + (x.teams.indexOf(DP.state.team) >= 0 ? ' mine' : '') + '"><span class="feed-ic" aria-hidden="true">' + ui.em(KIC[x.k]) + '</span>' + (x.n ? '<div class="small">' + x.html + '</div>' : '<span class="small">' + x.html + '</span>') + '</li>';
    });
    return h ? h + '</ul>' : '<p class="small muted">Nothing in this window.</p>';
  };
  DP.loadFeed = function (done) {
    DP.loadValues(function (V) { DP.loadDepthLog(function (L) { done(DP.feedItems({ values: V, lines: L })); }); });
  };

  DP.pages.feed = {
    title: 'League Feed',
    render: function (el, hsh) {
      var q = hsh.q, me = DP.state.team, V = ui.views([['all', 'Everything'], ['moves', 'Pickups & drops']], q.view || (q.team || q.k || q.days ? 'all' : ''), 'feedView', 'League Feed views'), team = q.team === 'all' ? '' : (q.team || ''), days = q.days === 'all' ? 0 : (+q.days || 14), kinds = q.k ? q.k.split(',') : [];
      var h = '<div class="page-head"><h1>' + ui.icon('feed') + 'League Feed</h1><p class="sub">Trades, adds and drops, line and power-play moves, the biggest value swings and every week\'s results, newest first.</p></div>';
      h += V.html + '<div data-tv="all"><div class="controls"><label>Team <select id="fd-team"><option value="all">Everyone</option>' + U.teamOptions(team) + '</select></label>' + (me && team !== me ? '<button class="btn sm" id="fd-me">Just my team</button>' : '') +
        '<div class="seg">' + [7, 14, 30, 'all'].map(function (d) { return '<button data-days="' + d + '" class="' + (String(d) === String(days || 'all') ? 'on' : '') + '">' + (d === 'all' ? 'All season' : d + ' days') + '</button>'; }).join('') + '</div></div>';
      h += '<div class="controls feed-kinds">' + KINDS.map(function (k) { var on = !kinds.length || kinds.indexOf(k[0]) >= 0; return '<label class="tog"><input type="checkbox" data-k="' + k[0] + '"' + (on ? ' checked' : '') + '> ' + ui.em(k[1]) + esc(k[2]) + '</label>'; }).join('') + '</div>';
      el.innerHTML = h + '<div class="lz"><p class="muted small">Loading the depth charts and the value history…</p></div></div><div data-tv="moves" id="fd-moves"></div>';
      var seen = 0;
      V.wire(el, function (v) { if (v === 'moves' && !seen++) DP.movesView(U.qs('#fd-moves', el), team); });
      var nav = function (o) { var Q = { view: q.view, team: team || undefined, days: days ? (days === 14 ? undefined : days) : 'all', k: kinds.length ? kinds.join(',') : undefined }; Object.keys(o).forEach(function (k) { Q[k] = o[k]; }); DP.go('feed', null, Q); };
      U.qs('#fd-team', el).addEventListener('change', function (e) { nav({ team: e.target.value === 'all' ? undefined : e.target.value }); });
      if (U.qs('#fd-me', el)) U.qs('#fd-me', el).addEventListener('click', function () { nav({ team: me }); });
      U.qsa('[data-days]', el).forEach(function (b) { b.addEventListener('click', function () { nav({ days: b.dataset.days === '14' ? undefined : b.dataset.days }); }); });
      U.qsa('[data-k]', el).forEach(function (c) { c.addEventListener('change', function () { var on = U.qsa('[data-k]', el).filter(function (x) { return x.checked; }).map(function (x) { return x.dataset.k; }); nav({ k: on.length === KINDS.length || !on.length ? undefined : on.join(',') }); }); });
      DP.loadFeed(function (items) {
        var box = U.qs('[data-tv="all"] .lz', el); if (!box) return;
        var last = items.length ? items[0].d : null, since = days && last ? addDay(last, -(days - 1)) : null;
        var F = DP.feedFilter(items, { team: team, kinds: kinds, since: since }), nAll = F.length; if (!team && !kinds.length) F = DP.feedFold(F);
        // the newest 60 (25 on a phone), then 100 more at a time
        var shown = DP.C.phone() ? 25 : 60, drawFeed = function () {
          box.innerHTML = '<p class="small muted">' + nAll + ' item' + (nAll === 1 ? '' : 's') + (since ? ' since ' + esc(U.date(new Date(since + 'T12:00:00Z'))) : ' this season') + '.' + (F.some(function (x) { return x.k === 'trade'; }) ? ' Where a trade\'s players and picks went next: <a href="#/history">Past trades →</a>' : '') + '</p>' + DP.feedHtml(F, shown) +
            (F.length > shown ? '<p><button type="button" class="btn" id="feed-more">Show ' + Math.min(100, F.length - shown) + ' more</button> <span class="small muted">of ' + (F.length - shown) + ' older</span></p>' : '');
          var mb = U.qs('#feed-more', box); if (mb) mb.addEventListener('click', function () { shown += 100; drawFeed(); });
        };
        drawFeed();
      });
    }
  };
})();
