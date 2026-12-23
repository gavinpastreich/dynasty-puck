/* Dynasty Puck HQ - Line & PP changes: night-to-night moves in Daily Faceoff's depth charts (data/depthlog.js from
   tools/research/depth_log.py): power-play units, top-six / top-four lines, in and out of the lineup, goalie order. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var KIND = { pp: 'Power play', line: 'Lines', g: 'Goalies' };

  DP.loadDepthLog = function (done) {
    if (DP.depthLog) return done(DP.depthLog);
    var s = document.createElement('script');
    s.src = 'data/depthlog.js';
    s.onload = function () { done(DP.depthLog || null); }; s.onerror = function () { done(null); };
    document.head.appendChild(s);
  };
  // linemates from tonight's Daily Faceoff depth chart (p.dep): same NHL team and line (F1-F4 / D1-D3), same PP unit
  DP.linemates = function (p) {
    var d = p && p.dep, t = p && (p.nt || p.t); if (!d || !t || p.G || (!d.ln && !d.pp)) return null;
    var team = DP.E.P.filter(function (x) { return x !== p && !x.G && x.dep && (x.nt || x.t) === t; });
    return { ln: d.ln || null, line: d.ln ? team.filter(function (x) { return x.dep.ln === d.ln; }) : [], pp: d.pp || null, ppu: d.pp ? team.filter(function (x) { return x.dep.pp === d.pp; }) : [] };
  };
  DP.mateLine = function (p) {
    var M = DP.linemates(p); if (!M || (!M.line.length && !M.ppu.length)) return '';
    var nm = function (x) { return ui.plink(x) + ' <span class="faint small">' + (x.gm ? esc(U.teamAbbr(x.gm)) : 'FA') + '</span>'; }, bits = [];
    if (M.line.length) bits.push((M.ln[0] === 'D' ? 'Pair ' + M.ln : 'Line ' + M.ln.replace('F', '')) + ' with ' + M.line.map(nm).join(', '));
    if (M.ppu.length) bits.push('PP' + M.pp + ' with ' + M.ppu.map(nm).join(', '));
    return '<p class="u-mts small"><b>' + ui.icon('swap') + ' Linemates</b> (Daily Faceoff depth chart): ' + bits.join(' · ') + '</p>';
  };
  var norm = function (s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, ''); };
  // the last name and the first letter: Daily Faceoff's Ben Kindel and Matthew Kessel are Fantrax's Benjamin and Matt
  var near = function (n, team) { var w = String(n).trim().split(/\s+/); return norm(w[w.length - 1]) + '|' + norm(w[0]).charAt(0) + '|' + team; };
  var idx = null, idn = null;
  function who(name, team, e) {
    if (!idx) { idx = {}; idn = {}; DP.E.P.forEach(function (p) { var k = norm(p.n), q = near(p.n, p.nt || p.t); (idx[k] = idx[k] || []).push(p); (idn[q] = idn[q] || []).push(p); }); }
    var c = idx[norm(name)] || [], at = String((e && (e.to || e.from)) || '').charAt(0);
    // no player of that name: the one on that NHL team it can be, by position where the move says it (nobody when two fit)
    if (!c.length) { c = (idn[near(name, team)] || []).filter(function (p) { return e && e.k === 'g' ? p.G : !p.G && (at === 'D' ? p.pos === 'D' : at === 'F' ? p.pos !== 'D' : true); }); return c.length === 1 ? c[0] : null; }
    return c.filter(function (p) { return (p.nt || p.t) === team; })[0] || c[0] || null;
  }
  function chip(e) {
    var lab = function (x) { return x || (e.k === 'line' ? 'out' : e.k === 'pp' ? 'none' : '–'); };
    return '<span class="lchip ' + (e.up ? 'up' : 'dn') + '">' + esc(lab(e.from)) + ' → <b>' + esc(lab(e.to)) + '</b> ' + (e.up ? '▲' : '▼') + '</span>';
  }
  DP.lineEvents = function (L, days) {
    var last = L.events.length ? L.events[L.events.length - 1].d : null; if (!last) return [];
    var cut = new Date(new Date(last + 'T12:00:00Z').getTime() - (days - 1) * 864e5).toISOString().slice(0, 10);
    return L.events.filter(function (e) { return e.d >= cut; }).map(function (e) { return Object.assign({ p: who(e.n, e.t, e) }, e); });
  };

  // net change per player and kind over the window: where he started and where he is now (a flip-flop nets out)
  var RANK = { F1: 1, F2: 2, F3: 3, F4: 4, D1: 1, D2: 2, D3: 3, PP1: 1, PP2: 2, G1: 1, G2: 2 }, TOP = { F1: 1, F2: 1, D1: 1, D2: 1, F3: 0, F4: 0, D3: 0 };
  // all (optional, the whole log): a window that opens with a return from "out" (injury, healthy scratch) is measured
  // from where he was before he went out, so coming back to the same spot is no move and coming back higher is a
  // promotion. Breakout Watch passes it (eighth data audit: Sennecke's Nov 19 returns to F2 and PP1 undid a Nov 18
  // scratch just outside the 30 days and counted as two promotions); the Lines & Ice Time page shows the raw moves.
  DP.lineNet = function (evs, all) {
    var by = {}, out = [];
    evs.forEach(function (e) { var k = e.t + '|' + e.n + '|' + e.k; (by[k] = by[k] || []).push(e); });
    Object.keys(by).forEach(function (k) {
      var a = by[k], f = a[0], l = a[a.length - 1], from = f.from;
      if (all && !from && f.k !== 'g') {
        var pe = null; all.forEach(function (e) { if (e.d < f.d && e.t === f.t && e.n === f.n && e.k === f.k) pe = e; });
        if (pe && !pe.to && pe.from) from = pe.from;
      }
      if (from === l.to) return;
      if (f.k === 'line' && from && l.to && TOP[from] === TOP[l.to]) return;  // net shuffle inside the top six / top four, or inside the bottom
      out.push(Object.assign({}, l, { from: from, to: l.to, n0: a.length, d0: f.d, up: !!l.to && (!from || (RANK[l.to] || 9) < (RANK[from] || 9)) }));
    });
    return out.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
  };

  // "since your last visit" (Dashboard): your players' moves and free agents moving up since that day
  DP.fillSinceLines = function (root, me) {
    var li = U.qs('[data-since-lines]', root); if (!li) return;
    DP.loadDepthLog(function (L) {
      if (!L || !L.events.length || !document.body.contains(li)) return;
      var d0 = li.dataset.sinceLines, last = L.events[L.events.length - 1].d, days = Math.max(1, Math.round((Date.parse(last) - Date.parse(d0)) / 864e5) + 1);
      var net = DP.lineNet(DP.lineEvents(L, Math.min(days, 30)).filter(function (e) { return e.p && e.d >= d0; }));
      var promo = function (e) { return e.up && ((e.k === 'pp' && e.to === 'PP1') || (e.k === 'line' && (e.to === 'F1' || e.to === 'F2' || e.to === 'D1')) || (e.k === 'g' && e.to === 'G1')); };
      var mine = me ? net.filter(function (e) { return e.p.gm === me; }) : [], fa = net.filter(function (e) { return !e.p.gm && promo(e); }).sort(function (a, b) { return (b.p.WAR || 0) - (a.p.WAR || 0); });
      if (!mine.length && !fa.length) return;
      var one = function (e) { return ui.plink(e.p) + ' ' + chip(e); };
      li.hidden = false;
      li.innerHTML = '<span class="ic" aria-hidden="true">' + ui.icon('shuffle') + ' </span><span>' + (mine.length ? 'Your players\' line moves: ' + mine.slice(0, 4).map(one).join(', ') + (mine.length > 4 ? ' +' + (mine.length - 4) + ' more' : '') : '') +
        (mine.length && fa.length ? '. ' : '') + (fa.length ? 'Free agents moving up: ' + fa.slice(0, 3).map(one).join(', ') : '') + '</span><a class="u-right small" href="#/lines?view=moves">→</a>';
    });
  };

  // NHL roster moves (data/nhlmoves.js from tools/research/nhl_moves.py): [date, nhl id, name, pos, from, to, fantrax id]
  DP.loadMoves = function (done) {
    if (DP.nhlmoves) return done(DP.nhlmoves);
    var s = document.createElement('script');
    s.src = 'data/nhlmoves.js';
    s.onload = function () { done(DP.nhlmoves || null); }; s.onerror = function () { done(null); };
    document.head.appendChild(s);
  };
  DP.moveText = function (m) {
    return m[4] && m[5] ? esc(m[4]) + ' → ' + esc(m[5]) + ' <span class="faint">(traded or claimed)</span>'
      : m[5] ? 'Added to ' + esc(m[5]) + '\'s roster <span class="faint">(called up, claimed or signed)</span>'
      : 'Off ' + esc(m[4]) + '\'s roster <span class="faint">(sent down, waived or released)</span>';
  };
  function movesCard(box, days, me) {
    DP.loadMoves(function (M) {
      if (!box.isConnected) return;
      if (!M) { box.innerHTML = ''; return; }
      var cut = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10), byFx = {};
      DP.E.P.forEach(function (p) { byFx[p.id] = p; });
      var ev = (M.ev || []).filter(function (m) { return m[0] >= cut; }).map(function (m) { return { m: m, p: byFx[m[6]] || null }; });
      var owned = ev.filter(function (x) { return x.p && x.p.gm; }), mine = owned.filter(function (x) { return x.p.gm === me; });
      var rest = ev.filter(function (x) { return !(x.p && x.p.gm); });
      var li = function (x) {
        return '<li><div class="fml">' + (x.p ? ui.pcell(x.p, { pos: 1 }) : '<span>' + esc(x.m[2]) + ' <span class="faint small">' + esc(x.m[3]) + '</span></span>') +
          '<div class="fmd small muted">' + DP.moveText(x.m) + ' · seen ' + esc(U.date(new Date(x.m[0] + 'T12:00:00Z'))) + (x.p ? ' · ' + ui.owner(x.p) : '') + '</div></div></li>';
      };
      var h = '<div class="u-mt card" data-fold="Call-ups, send-downs and trades in the last ' + days + ' days' + (owned.length ? ': ' + owned.length + ' of our league\'s players' : '') + '"><h2>NHL roster moves</h2><div class="hint">Night-to-night changes in the 32 NHL rosters (NHL web API), last ' + days + ' days. The roster lists don\'t say why a player moved, so the wording covers the usual reasons. Each move carries the date of the refresh that first saw it; most run after midnight Eastern, so a move made in the afternoon or evening usually shows under the next day. ' +
        (M.since ? 'Tracked since ' + esc(U.date(new Date(M.since + 'T12:00:00Z'))) + '.' : '') + '</div>';
      if (!ev.length) h += '<p class="small muted">' + (M.since && M.since >= cut ? 'No moves logged yet: the first comparison comes with the next nightly refresh.' : 'No roster moves in this window.') + '</p>';
      else {
        if (me && mine.length) h += '<h3 class="small muted">Your players</h3><ul class="list-plain two fmlist">' + mine.map(li).join('') + '</ul>';
        var others = owned.filter(function (x) { return x.p.gm !== me; });
        if (others.length) h += '<h3 class="small muted">Owned in our league</h3><ul class="list-plain two fmlist">' + others.slice(0, 20).map(li).join('') + '</ul>';
        if (rest.length) h += '<details><summary>Everyone else (' + rest.length + ')</summary><ul class="list-plain two fmlist">' + rest.slice(0, 80).map(li).join('') + '</ul></details>';
      }
      box.innerHTML = h + '</div>';
    });
  }
  DP.pages.lines = {
    title: 'Lines & Ice Time',
    render: function (el, hsh) {
      var q = hsh.q, me = DP.state.team, days = +q.days || 7;
      var V = ui.views([['moves', 'Line changes'], ['ice', 'Ice time']], q.view || (q.days || q.all ? 'moves' : q.sort || q.owner || q.age ? 'ice' : ''), 'linesView', 'Lines & Ice Time views');
      var h = '<div class="page-head"><h1>' + ui.icon('lines') + 'Lines & Ice Time</h1><p class="sub">Who moved up or down in the lineup, on the power play and in net, and who is getting more minutes. A promotion is often the first sign of more points; a scratch means no games. Lines from Daily Faceoff\'s depth charts, minutes from the NHL, both nightly.</p></div>';
      el.innerHTML = h + V.html + '<div class="lz" data-tv="moves"><p class="muted small">Loading the depth-chart log…</p></div><div data-tv="ice" id="ln-ice"></div>';
      var ice = 0;
      V.wire(el, function (v) { if (v === 'ice' && !ice++) DP.iceView(U.qs('#ln-ice', el), q); });
      DP.loadDepthLog(function (L) {
        var box = U.qs('.lz', el); if (!box) return;
        if (!L) { box.innerHTML = '<div class="callout">The history of line changes didn\'t load.</div>'; return; }
        if (!L.events.length) { box.innerHTML = '<div class="callout">No depth-chart changes logged yet. They come with the nightly refresh.</div>'; return; }
        var all = DP.lineEvents(L, days), raw = all.filter(function (e) { return e.p; }), inLeague = DP.lineNet(raw), every = q.all === '1';
        var hh = '<div class="controls"><div class="seg" role="group">' + [3, 7, 14, 30].map(function (d) { return '<button data-days="' + d + '" class="' + (d === days ? 'on' : '') + '">' + d + ' days</button>'; }).join('') + '</div><span class="small muted">' + inLeague.length + ' changes for ' + Object.keys(inLeague.reduce(function (o, e) { o[e.p.id] = 1; return o; }, {})).length + ' players (' + raw.length + ' night-to-night moves) in the league\'s player pool · Daily Faceoff, compared night to night</span></div>';
        var li = function (e, i, a, n) { return '<li' + (i >= n ? ' class="xrowm"' : '') + '><div class="fml">' + ui.pcell(e.p, { pos: 1 }) + '<div class="fmd small muted">' + esc(KIND[e.k]) + ' · ' + esc(U.date(new Date(e.d + 'T12:00:00Z'))) + (e.n0 > 1 ? ' (' + e.n0 + ' moves)' : '') + '</div></div><span class="fmr">' + chip(e) + '</span></li>'; };
        var promo = function (e) { return e.up && ((e.k === 'pp' && e.to === 'PP1') || (e.k === 'line' && (e.to === 'F1' || e.to === 'F2' || e.to === 'D1')) || (e.k === 'g' && e.to === 'G1')); };
        var faUp = inLeague.filter(function (e) { return !e.p.gm && promo(e); }).sort(function (a, b) { return (b.p.WAR || 0) - (a.p.WAR || 0); });
        var mine = me ? inLeague.filter(function (e) { return e.p.gm === me; }).reverse() : [];
        hh += '<div class="grid g2"><div class="card"><h2>Free agents moving up</h2><div class="hint">Unowned players promoted to PP1, a top-six / top-pair spot or the starter\'s net. Next week\'s best adds are on the <a href="#/pickup">Pickup Planner</a>.</div>' +
          (faUp.length ? '<ul class="list-plain fmlist">' + faUp.slice(0, 12).map(function (e, i) { return li(e, i, 0, 6); }).join('') + '</ul>' + ui.xmore(Math.min(12, faUp.length), 6) : '<p class="small muted">None in this window.</p>') + '</div>';
        if (!me) hh += '<div class="card"><h2>Your players</h2><p class="small muted">Pick your team at the top of the page to see every move for your players here.</p></div>';
        else hh += '<div class="card"><h2>' + U.teamBadge(me) + ' Your players</h2><div class="hint">Every move for ' + esc(U.poss(U.teamName(me))) + ' players, newest first.</div>' + (mine.length ? '<ul class="list-plain fmlist">' + mine.slice(0, 15).map(function (e, i) { return li(e, i, 0, 6); }).join('') + '</ul>' + ui.xmore(Math.min(15, mine.length), 6) : '<p class="small muted">No changes for your players in this window.</p>') + '</div>';
        hh += '</div><div class="u-mt card flush"' + (every ? '' : ' data-fold="All ' + inLeague.length + ' changes, to search and sort"') + '><h2>' + (every ? 'Every nightly change' : 'Every player who moved') + '</h2><div class="hint">' + (every ? 'Each night\'s change on its own. <a href="#/lines?view=moves' + (days !== 7 ? '&days=' + days : '') + '">Show one row per player</a> (where he started the window and where he is now).' : 'One row per player and kind: where he was at the start of the window and where he is now (a move that was undone is left out). <a href="#/lines?all=1' + (days !== 7 ? '&days=' + days : '') + '">Show every nightly change</a>.') + '</div><div id="ln-t" class="u-pad u-padb"></div></div>';
        box.innerHTML = hh + '<div class="mvz"></div>';
        movesCard(U.qs('.mvz', box), days, me);
        U.qsa('[data-days]', el).forEach(function (b) { b.addEventListener('click', function () { DP.go('lines', null, { view: 'moves', days: b.dataset.days === '7' ? undefined : b.dataset.days, all: every ? '1' : undefined }); }); });
        ui.table(U.qs('#ln-t', el), {
          rows: (every ? raw : inLeague).slice().reverse(), sort: 'd', csv: 'line-changes.csv', search: function (e) { return e.n + ' ' + e.t; },
          rowCls: function (e) { return e.p.gm && e.p.gm === me ? 'mine' : ''; },
          filters: [{ l: 'Change', opts: [['', 'All'], ['pp', 'Power play'], ['line', 'Lines'], ['g', 'Goalies']], fn: function (e, v) { return e.k === v; } },
            { l: 'Direction', opts: [['', 'Both'], ['up', 'Moved up'], ['dn', 'Moved down']], fn: function (e, v) { return v === 'up' ? e.up : !e.up; } },
            { l: 'Owner', opts: [['', 'Everyone'], ['mine', 'My team'], ['owned', 'Owned'], ['fa', 'Free agents']], fn: function (e, v) { return v === 'mine' ? e.p.gm === me : v === 'owned' ? !!e.p.gm : !e.p.gm; } }],
          cols: [
            { k: 'd', l: 'Date', v: function (e) { return e.d; }, f: function (e) { return '<span class="small nw">' + esc(U.date(new Date(e.d + 'T12:00:00Z'))) + '</span>'; } },
            { k: 'n', lead: 1, l: 'Player', v: function (e) { return e.n; }, f: function (e) { return ui.pcell(e.p, { pos: 1 }); } },
            { k: 'own', l: 'Owner', v: function (e) { return e.p.gm || 'zz'; }, f: function (e) { return ui.owner(e.p); }, asc: true },
            { k: 'k', l: 'What', v: function (e) { return KIND[e.k]; } },
            { k: 'ch', l: 'Change', v: function (e) { return e.up ? 1 : 0; }, f: chip },
            { k: 'n0', l: 'Moves', cls: 'num', v: function (e) { return e.n0 || 1; }, f: function (e) { return String(e.n0 || 1); } },
            { k: 'war', l: 'WAR', cls: 'num', v: function (e) { return e.p.WAR; }, f: function (e) { return ui.warCell(e.p.WAR, e.p); } }
          ]
        });
      });
    }
  };
})();
