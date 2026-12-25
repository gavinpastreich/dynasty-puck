/* Dynasty Puck HQ - personal touches kept on this device: the prospect watchlist (star a prospect, see how his stock
   moved since) and "since your last visit" on the Dashboard. Nothing leaves the browser (localStorage via U.store). */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;

  // ------------------------------------------------------------ watchlist: { radar key: { s: stock, r: rank, d: date starred } }
  // and since 2026-12-23, from the player quick view, players who aren't on the Radar: { site id: { dv: dynasty value, d, n } }
  // the player a key stands for when the Radar doesn't cover that player (a prospect starred earlier may have moved on
  // to a full NHL contract: found by NHL id), else null
  function watchedNhl(k) {
    var E = DP.E, p = E.byId[k] || (/^n\d+$/.test(k) ? E.P.filter(function (q) { return 'n' + q.nhl === k; })[0] : null);
    return p && !(DP.radarKey && DP.radarKey(p)) ? p : null;
  }
  DP.watch = {
    all: function () { return U.store.get('watch', {}) || {}; },
    has: function (k) { return !!DP.watch.all()[k]; },
    toggle: function (k) {
      var W = DP.watch.all(), q = W[k] ? null : watchedNhl(k), V = !W[k] && !q && DP.radarView ? DP.radarView() : null, row = V && V.by[k];
      if (W[k]) delete W[k];
      else if (q) W[k] = { d: U.today(), n: q.n, dv: +(q.DV || 0).toFixed(1) };   // an NHL player: his dynasty value that day
      else W[k] = { s: row ? +row.stock.toFixed(2) : null, r: row ? row.rank : null, d: U.today(), n: row ? row.p.n : k };
      return U.store.set('watch', W) ? !!W[k] : null;   // (null: the browser didn't keep it)
    },
    btn: function (k) { var on = DP.watch.has(k); return '<button type="button" class="btn sm star' + (on ? ' on' : '') + '" data-watch="' + esc(k) + '" aria-pressed="' + on + '" title="' + (on ? 'Remove from' : 'Add to') + ' your watchlist (kept on this device)">' + (on ? '★ Watching' : '☆ Watch') + '</button>'; }
  };
  // every star for the same player, on the page and on those kept for Back (app.js)
  function stars(k) { var on = DP.watch.has(k); (DP.keptPages ? DP.keptPages() : []).reduce(function (L, m) { return L.concat(U.qsa('[data-watch]', m)); }, U.qsa('[data-watch]')).forEach(function (x) { if (x.dataset.watch !== k) return; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); x.textContent = x.classList.contains('mini') ? (on ? '★' : '☆') : (on ? '★ Watching' : '☆ Watch'); }); }
  // on or off, said in a message; taking a player off can be undone (his stock and date from when he was starred come back)
  DP.watch.flip = function (k) {
    var was = DP.watch.all(), nm = (was[k] || {}).n, on = DP.watch.toggle(k), list = DP._navCur === 'radar' && (!!U.qs('#wl-n, #wl-t') || !U.qs('#main [data-watch]'));   // the watch list itself is on screen
    if (on === null) { U.notKept(); return DP.watch.has(k); }
    stars(k); if (list) DP.render();
    if (on) U.toastLink('Added to your watchlist', 'See the list', U.hash('radar', null, { tab: 'watch' }));
    else U.undo((nm && nm !== k ? nm + ' is off' : 'Removed from') + ' your watchlist', function () { var W = DP.watch.all(); W[k] = was[k]; U.store.set('watch', W); stars(k); if (list) DP.render(); });
    return on;
  };
  // one click handler for every star on the page
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-watch]'); if (b) DP.watch.flip(b.dataset.watch);
  });
  // the Radar's Watchlist tab
  DP.watchTab = function (body, page) {
    if (page) {   // on the Radar: your tags and notes under the stars
      body.innerHTML = '<div id="wl-body"></div><div class="u-mt card" id="my-notes"><h2>Your tags and notes</h2><div class="hint">Marked in a player\'s quick view or on the player\'s page. Trade ideas and best pickups leave out the players you\'re not interested in; your untouchables aren\'t offered in a trade and are the last ones named to drop. Kept on this device only.</div><div id="wl-notes"></div></div>';
      DP.watchTab(U.qs('#wl-body', body)); DP.notesList(U.qs('#wl-notes', body)); return;
    }
    var W = DP.watch.all(), V = DP.radarView(), keys = Object.keys(W);
    if (!keys.length) { body.innerHTML = '<div class="callout">No one on your watchlist yet. Tap any player\'s name and press <b>☆ Watch</b>, or use the ☆ in the Rankings table. The list is kept on this device.</div>'; return; }
    var nhl = keys.map(function (k) { var p = V.by[k] ? null : watchedNhl(k); return p ? { k: k, w: W[k], p: p } : null; }).filter(Boolean), isNhl = {}; nhl.forEach(function (r) { isNhl[r.k] = 1; });
    // the number kept with a star is that day's: a projection update since then is in the change too (tools/model_breaks.js)
    var updated = function (L) {
      var R = V.R || {}, D = (R.breaks || []).concat(R.rules || []).map(function (b) { return b.date; }).filter(function (d) { return L.some(function (r) { return r.w.d < d && typeof r.w.dv === 'number'; }); }).sort(), d = D[D.length - 1];
      return d ? ' The projections were updated on ' + esc(U.date(new Date(d + 'T12:00:00Z'))) + ': for anybody starred before that, part of the change is the new way of counting (Trade Values, What moved).' : '';
    };
    var rows = keys.filter(function (k) { return !isNhl[k]; }).map(function (k) { var row = V.by[k]; return { k: k, w: W[k], row: row }; });
    body.innerHTML = (nhl.length ? '<h3>NHL players</h3><div id="wl-n"></div><p class="small muted">Dynasty value when you starred them, and now. Kept on this device only.' + updated(nhl) + '</p>' + (rows.length ? '<h3>Prospects</h3>' : '') : '') +
      (rows.length ? '<div id="wl-t"></div><p class="small muted">Prospect value and rank now, and how far he has moved since the night you starred him, both nights by today\'s formulas. Kept on this device only.</p>' : '');
    if (nhl.length) ui.table(U.qs('#wl-n', body), {
      rows: nhl, sort: 'dv', csv: 'my-player-watchlist.csv',
      cols: [
        { k: 'n', l: 'Player', v: function (r) { return r.p.n; }, f: function (r) { return ui.pcell(r.p, { pos: 1 }); } },
        { k: 'own', l: 'Owner', v: function (r) { return r.p.gm || 'zz'; }, f: function (r) { return r.p.gm ? U.teamLabel(r.p.gm) : '<span class="muted">free agent</span>'; } },
        { k: 'since', l: 'Starred', v: function (r) { return r.w.d; }, f: function (r) { return '<span class="small">' + esc(U.date(new Date(r.w.d + 'T12:00:00Z'))) + '</span>'; } },
        { k: 'dv', l: 'Dynasty', cls: 'num', v: function (r) { return r.p.DV; }, f: function (r) { return U.fmt(r.p.DV, 1); } },
        { k: 'chg', l: 'Since starred', cls: 'num', v: function (r) { return typeof r.w.dv === 'number' ? +(r.p.DV - r.w.dv).toFixed(1) : null; }, f: function (r) { return typeof r.w.dv === 'number' ? ui.delta(+(r.p.DV - r.w.dv).toFixed(1) || 0, 1) : '–'; } },
        { k: 'war', l: 'WAR', cls: 'num', v: function (r) { return r.p.r ? r.p.WAR : null; }, f: function (r) { return r.p.r ? U.fmt(r.p.WAR, 1) : '–'; } },
        { k: 'x', l: '', v: null, csv: false, f: function (r) { return '<button type="button" class="btn sm star on mini" data-watch="' + esc(r.k) + '" aria-pressed="true" aria-label="Watch ' + esc(r.w.n || '') + '" title="Remove">★</button>'; } }
      ]
    });
    if (!rows.length) return;
    // how far he moved since the night he was starred, from the Radar's history: every night in it is in today's formulas. The number kept with
    // the star is that day's: after a projection update it said "+10.6" for a prospect starred the same day. (Kept for one without a history)
    var since = function (r) {
      var R = V.R, h = r.row && r.row.h, n = h ? h.v.length - 1 : 0, i = -1; if (!r.row) return null;
      if (h && r.w.d) R.dates.forEach(function (d, j) { if (d <= r.w.d && typeof h.v[j] === 'number') i = j; });
      if (i >= 0 && typeof h.v[n] === 'number') return { d: +(h.v[n] - h.v[i]).toFixed(1) || 0, dr: h.r[i] && h.r[n] ? h.r[i] - h.r[n] : 0 };
      return typeof r.w.s === 'number' ? { d: +(r.row.stock - r.w.s).toFixed(1) || 0, dr: r.w.r ? r.w.r - r.row.rank : 0 } : null;
    };
    ui.table(U.qs('#wl-t', body), {
      rows: rows, sort: 'chg', csv: 'my-prospect-watchlist.csv',
      cols: [
        { k: 'n', l: 'Prospect', v: function (r) { return r.w.n; }, f: function (r) { return r.row ? '<a class="plink" href="' + U.hash('radar', null, { p: r.k }) + '">' + esc(r.row.p.n) + '</a> <span class="faint small">' + esc(r.row.p.t || '') + '</span>' : esc(r.w.n) + ' <span class="faint small">no longer in the pool</span>'; } },
        { k: 'own', l: 'Owner', v: function (r) { return r.row && r.row.p.gm || 'zz'; }, f: function (r) { return r.row ? (r.row.x.owned ? U.teamLabel(r.row.p.gm) : '<span class="muted">' + (r.row.x.inPool ? 'unowned' : 'not in Fantrax') + '</span>') : '–'; } },
        { k: 'where', l: 'Playing', v: null, f: function (r) { return r.row && r.row.where ? esc(r.row.where.lg) + ' <span class="faint small">' + esc(r.row.where.team || '') + '</span>' : '–'; } },
        { k: 'since', l: 'Starred', v: function (r) { return r.w.d; }, f: function (r) { return '<span class="small">' + esc(U.date(new Date(r.w.d + 'T12:00:00Z'))) + '</span>'; } },
        { k: 'stock', l: 'Prospect value', cls: 'num hw1', title: 'His dynasty value as a prospect on a $0 minors contract, with a whole season counted: one scale for every prospect, owned or not', v: function (r) { return r.row ? r.row.stock : null; }, f: function (r) { return r.row ? U.fmt(r.row.stock, 1) + ' <span class="faint small">#' + r.row.rank + '</span>' : '–'; } },
        { k: 'chg', l: 'Since starred', cls: 'num', v: function (r) { var c = since(r); return c ? c.d : null; }, f: function (r) { var c = since(r); return !c ? '–' : ui.delta(c.d, 1) + (c.dr ? ' <span class="small ' + (c.dr > 0 ? 'good' : 'bad') + '">' + (c.dr > 0 ? '▲' : '▼') + Math.abs(c.dr) + '</span>' : ''); } },
        { k: 'news', l: 'Latest headline', v: null, f: function (r) { var it = r.row && r.row.news[0]; return it ? '<span class="small"><a target="_blank" rel="noopener" href="' + esc(it.u) + '">' + esc(it.t.slice(0, 70)) + (it.t.length > 70 ? '…' : '') + '</a> <span class="faint">' + esc(U.date(new Date(it.d + 'T12:00:00Z'))) + '</span></span>' : '<span class="faint small">–</span>'; } },
        { k: 'x', l: '', v: null, csv: false, f: function (r) { return '<button type="button" class="btn sm star on mini" data-watch="' + esc(r.k) + '" aria-pressed="true" aria-label="Watch ' + esc(r.w.n || '') + '" title="Remove">★</button>'; } }
      ]
    });
  };

  // ------------------------------------------------------------ since your last visit
  // visitAt = this device's last activity; when a visit starts more than 3 hours after it, that time becomes visitSince
  DP.noteVisit = function () {
    var now = Date.now(), last = U.store.get('visitAt', null);
    if (last && now - last > 3 * 3600e3) U.store.set('visitSince', last);
    U.store.set('visitAt', now);
  };
  DP.sinceData = function (me, since) {
    var E = DP.E, d0 = new Date(since).toISOString().slice(0, 10), out = { since: since, d0: d0, items: [] };
    // new since the visit: entries with snapshot times by the time they were seen (an hour for the build to publish), so a
    // second visit the same day doesn't list them again; older entries by day
    // (one this device already had from the day's live rosters, on that visit or before it, isn't new again after the nightly update)
    var fresh = function (x) { var s = Date.parse(x.rest || x.seen), t = DP.live && DP.live.toldAt ? DP.live.toldAt(x) : null; if (t && t < since + 3e5) return false; return isNaN(s) ? (x.d || x.date) >= d0 : s + 36e5 > since; };
    var trades = (DP.league.trades || []).filter(fresh);
    var moves = (DP.league.moves || []).filter(fresh);
    if (trades.length) out.items.push({ ic: '🔁', html: trades.length + ' trade' + (trades.length > 1 ? 's' : '') + ': ' + trades.slice(0, 3).map(function (t) { return t.teams.map(function (x) { return esc(U.teamName(x)); }).join(' / '); }).join('; '), href: '#/history' });
    var adds = moves.filter(function (m) { return m.type === 'add'; }), drops = moves.filter(function (m) { return m.type === 'drop'; });
    if (adds.length || drops.length) {
      var mine = me ? moves.filter(function (m) { return (m.to === me || m.from === me) && (m.type === 'add' || m.type === 'drop'); }).length : 0;
      // seen since the visit, but made in a gap that began before it: some may be older than the visit
      var gap = adds.concat(drops).filter(function (m) { var s = U.moveSpan(m); return s && +s[0] < since; })[0], gapTxt = gap ? ' <span class="faint small">(new here; made some time ' + esc(U.moveDate(gap)) + ', when Fantrax couldn\'t be read)</span>' : '';
      out.items.push({ ic: '📝', html: adds.length + ' pickup' + (adds.length === 1 ? '' : 's') + ' and ' + drops.length + ' drop' + (drops.length === 1 ? '' : 's') + ' around the league' + (mine ? ' (' + mine + ' yours)' : '') + gapTxt, href: '#/feed?view=moves' });
    }
    if (me) {
      var hurt = E.rosters[me].filter(function (p) { return p.inj && p.inj[3] >= d0; });
      if (hurt.length) out.items.push({ ic: '🩹', html: 'Injury news: ' + hurt.slice(0, 4).map(function (p) { return ui.plink(p) + ' (' + esc(p.inj[0]) + (p.inj[1] ? ', ' + esc(p.inj[1]) : '') + ')'; }).join(', ') + (hurt.length > 4 ? ' +' + (hurt.length - 4) : ''), href: '#/injuries' });
      var H = E.history(), wk = H.weeks.filter(function (w) { return w.games && w.games.length && w.to >= d0; });
      wk.forEach(function (w) {
        var g = w.games.filter(function (x) { return x.a === me || x.b === me; })[0]; if (!g) return;
        var s = g.a === me ? g.sa : g.sb, o = g.a === me ? g.b : g.a;
        out.items.push({ ic: s.W > s.L ? '✓' : s.W < s.L ? '✕' : '–', html: 'Week ' + w.n + ': ' + (s.W > s.L ? 'beat ' : s.W < s.L ? 'lost to ' : 'tied ') + esc(U.teamName(o)) + ' ' + s.W + '-' + s.L + '-' + s.T, href: U.hash('weekly', null, { w: w.n }) });
      });
      // the newest Power Rankings, if a week finished since the last visit
      var lastW = wk.length ? wk[wk.length - 1].n : null;
      if (lastW && DP.powerAfter) {
        var P1 = DP.powerAfter(lastW), P0 = lastW > 1 ? DP.powerAfter(lastW - 1) : null, r1 = P1 && P1.by[me];
        if (r1) { var dd = P0 && P0.by[me] ? P0.by[me].rank - r1.rank : 0; out.items.push({ ic: '⚡', html: 'Power Rankings after week ' + lastW + ': <b>' + U.ord(r1.rank) + '</b>' + (dd > 0 ? ' <span class="good">▲' + dd + '</span>' : dd < 0 ? ' <span class="bad">▼' + (-dd) + '</span>' : ''), href: U.hash('power', null, { w: lastW }) }); }
      }
    }
    // prospect stock: yours and your watchlist, from the nightly radar history
    var V = DP.radarView ? DP.radarView() : null, R = V && V.R;
    if (R && R.dates.length) {
      var i0 = R.dates.findIndex(function (d) { return d >= d0; }), last = R.dates.length - 1;
      if (i0 >= 0 && i0 < last) {
        var W = DP.watch.all();
        var moved = V.rows.filter(function (r) { return r.h && ((me && r.x.owned && r.p.gm === me) || W[r.key]) && r.h.r[i0] && r.h.r[last]; }).map(function (r) { return { r: r, dr: r.h.r[i0] - r.h.r[last] }; })
          .filter(function (x) { return Math.abs(x.dr) >= 5; }).sort(function (a, b) { return Math.abs(b.dr) - Math.abs(a.dr); }).slice(0, 4);
        if (moved.length) out.items.push({ ic: '📡', html: 'Prospect stock: ' + moved.map(function (x) { return '<a href="' + U.hash('radar', null, { p: x.r.key }) + '">' + esc(x.r.p.n) + '</a> <span class="' + (x.dr > 0 ? 'good' : 'bad') + '">' + (x.dr > 0 ? '▲' : '▼') + Math.abs(x.dr) + '</span>'; }).join(', '), href: me ? '#/radar?scope=mine' : '#/radar?tab=watch' });
        var news = V.rows.filter(function (r) { return (me && r.x.owned && r.p.gm === me) || W[r.key]; }).reduce(function (n, r) { return n + r.news.filter(function (it) { return it.d >= d0; }).length; }, 0);
        if (news) out.items.push({ ic: '📰', html: news + ' new headline' + (news > 1 ? 's' : '') + ' about your prospects', href: me ? '#/radar?tab=news&scope=mine' : '#/radar?tab=watch' });
      }
    }
    return out;
  };
  DP.sinceCard = function (me) {
    var since = U.store.get('visitSince', null); if (!since || isNaN(new Date(since))) return '';
    var X = DP.sinceData(me, since); if (!X.items.length) return '';
    var when = U.tie(new Date(since).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }));
    return '<div class="u-mb card since"><h2>Since your last visit <span class="small muted">' + esc(when) + '</span></h2><ul class="list-plain">' +
      X.items.map(function (it) { return '<li><span class="ic" aria-hidden="true">' + ui.em(it.ic) + '</span><span>' + it.html + '</span>' + (it.href ? '<a class="u-right small" href="' + it.href + '">→</a>' : '') + '</li>'; }).join('') + '<li data-since-lines="' + esc(new Date(since).toISOString().slice(0, 10)) + '" hidden></li></ul></div>';
  };
})();
