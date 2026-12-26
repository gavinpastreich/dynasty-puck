/* Dynasty Puck HQ - "Potential fantasy app replacement": News. Everything about the players you care about in one
 * timeline, newest first, like a fantasy app's player news: injuries (Daily Faceoff), line and power-play moves
 * (data/depthlog.js), headlines (the Prospect Radar's news wire, data/radar.js), last-14-day form, dynasty value
 * swings (data/values.js), MNR graduation and this week's schedule. Scope: your sandbox roster, your watch list, or
 * free agents (pickup news). A "needs attention" box up top lists what affects this week's lineup. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var FX = DP.FX;
  var KINDS = [['league', '🔁', 'League moves'], ['inj', '🩹', 'Injuries'], ['nhl', '🚌', 'NHL roster moves'], ['line', '🔀', 'Lines & PP'], ['news', '📰', 'Headlines'], ['form', '🔥', 'Hot & cold'], ['value', '📈', 'Value'], ['grad', '🌱', 'MNR']];
  var KIC = {}; KINDS.forEach(function (k) { KIC[k[0]] = k[1]; });
  var DAY = 864e5;
  function iso(t) { return new Date(t).toISOString().slice(0, 10); }
  function today() { return (DP.meta.built || '').slice(0, 10) || iso(Date.now()); }
  function lchip(e) { var lab = function (x) { return x || (e.k === 'line' ? 'out' : e.k === 'pp' ? 'no PP' : '–'); }; return '<span class="lchip ' + (e.up ? 'up' : 'dn') + '">' + esc(lab(e.from)) + ' → <b>' + esc(lab(e.to)) + '</b></span>'; }

  // which players: 'mine' (sandbox roster), 'watch' (watch list), 'fa' (free agents with a projection)
  function pool(scope, me) {
    var E = DP.E, s = FX.st();
    if (scope === 'watch') return E.P.filter(function (p) { return s.watch && s.watch[p.id]; });
    if (scope === 'fa') return E.P.filter(function (p) { return !FX.owner(p) && (p.r || p.rk); });
    return me ? FX.roster(me) : [];
  }

  // items: {d, k, p, w (order within a day), html}
  function items(players, L, V, scope, M, S) {
    var E = DP.E, out = [], ids = {}, t0 = today(), F = DP.league.form;
    players.forEach(function (p) { ids[p.id] = p; });
    var byName = {}; players.forEach(function (p) { byName[(p.nt || p.t || '') + '|' + p.n] = p; });
    // injuries (tonight's list)
    players.forEach(function (p) {
      if (!p.inj) return;
      // the badge already says DTD / OUT: the words say it in full (not "DTD DTD")
      var LONG = { DTD: 'Day to day', IR: 'Injured reserve', 'IR-LT': 'Long-term injured reserve', 'IR-NR': 'Injured reserve (non-roster)', OUT: 'Out', O: 'Out' };
      var st = p.inj[4] ? 'Contract holdout' : LONG[String(p.inj[0] || '').toUpperCase()] || p.inj[0], back = p.inj[2] && !/^day[- ]to[- ]day$/i.test(p.inj[2]) ? p.inj[2] : '';
      out.push({ d: t0, k: 'inj', p: p, w: 9, html: ui.plink(p) + ' ' + ui.injBadge(p) + ' <b>' + esc(st || 'Injured') + '</b>' + (p.inj[1] ? ' (' + esc(p.inj[1]) + ')' : '') + (back ? ' · expected back: ' + esc(back) : '') });
    });
    // line and power-play moves, last 14 days (free agents: moves up only)
    if (L && L.events && DP.lineEvents) {
      var by = {};
      DP.lineEvents(L, 14).forEach(function (e) {
        var p = e.p && ids[e.p.id] ? e.p : byName[e.t + '|' + e.n]; if (!p) return;
        if (scope === 'fa' && !e.up) return;
        var k = e.d + '|' + p.id; (by[k] = by[k] || { d: e.d, p: p, ev: [] }).ev.push(e);
      });
      Object.keys(by).forEach(function (k) {
        var x = by[k], up = x.ev.some(function (e) { return e.up; });
        out.push({ d: x.d, k: 'line', p: x.p, w: up ? 6 : 5, html: ui.plink(x.p) + ' ' + x.ev.map(function (e) { return '<span class="faint small">' + (e.k === 'pp' ? 'power play' : e.k === 'g' ? 'goalie' : 'line') + '</span> ' + lchip(e); }).join(' ') });
      });
    }
    // NHL roster moves (data/nhlmoves.js), last 30 days; free agents: added to a roster or traded only
    if (M && M.ev && DP.moveText) {
      var byNhl = {}; players.forEach(function (p) { if (p.nhl) byNhl[p.nhl] = p; });
      var cutM = iso(Date.parse(t0 + 'T12:00:00Z') - 30 * DAY);
      M.ev.forEach(function (m) {
        var p = byNhl[m[1]]; if (!p || m[0] < cutM || (scope === 'fa' && !m[5])) return;
        var mn = m.slice(); mn[4] = m[4] && FX.nhlName(m[4]); mn[5] = m[5] && FX.nhlName(m[5]);   // club names, as the bell says them (14th usability test: "MIN's roster")
        out.push({ d: m[0], k: 'nhl', p: p, w: 8, html: ui.plink(p) + ': ' + DP.moveText(mn) });
      });
    }
    // headlines from the news wire, last 30 days
    var N = (DP.radar && DP.radar.news) || {}, cut30 = iso(Date.parse(t0 + 'T12:00:00Z') - 30 * DAY);
    players.forEach(function (p) {
      var list = p.nhl && N['n' + p.nhl]; if (!list) return;
      list.filter(function (h) { return h.d >= cut30; }).slice(0, 4).forEach(function (h) {
        // a headline that starts with his name ("Jesper Wallstedt: Expected starter…") doesn't repeat it after the link
        var t = String(h.t || ''), sep = ': ', lead = t.slice(0, p.n.length).toLowerCase() === p.n.toLowerCase() ? t.slice(p.n.length) : null;
        if (lead !== null && /^\s*[:\u2013\u2014-]\s*\S/.test(lead)) t = lead.replace(/^\s*[:\u2013\u2014-]\s*/, '');
        else if (lead !== null && /^\s+\S/.test(lead)) { t = lead.replace(/^\s+/, ''); sep = ' '; }
        out.push({ d: h.d, k: 'news', p: p, w: 4, html: ui.plink(p) + sep + '<a href="' + esc(h.u) + '" target="_blank" rel="noopener">' + esc(t) + '</a> <span class="faint small">' + esc(h.s) + '</span>' + (h.k && h.k.length ? ' ' + h.k.map(function (t) { return '<span class="badge info">' + esc(t) + '</span>'; }).join(' ') : '') });
      });
    });
    // form over the last 14 days (hot or cold against his projection)
    if (F && DP.formOf) players.forEach(function (p) {
      var f = DP.formOf(p); if (!f) return;
      var hot = f.kind === 'S' ? f.gp >= 4 && f.pct >= 0.4 : f.gp >= 3 && f.gsax >= 4, cold = f.kind === 'S' ? f.gp >= 4 && f.pct <= -0.4 && f.vP > 0 : f.gp >= 3 && f.gsax <= -4;
      if (!hot && !cold) return;
      var L14 = p.l14, line = p.G ? L14[0] + ' GP, ' + (L14[2] || 0).toFixed(2) + ' GAA, ' + U.rate(L14[3]) + ' SV%' : L14[0] + ' GP, ' + L14[2] + ' G, ' + L14[3] + ' A, ' + L14[5] + ' SOG';
      out.push({ d: F.to, k: 'form', ic: hot ? '🔥' : '🧊', p: p, w: 3, html: ui.plink(p) + ' is <b class="' + (hot ? 'good' : 'bad') + '">' + (hot ? '🔥 hot' : '🧊 cold') + '</b>: ' + esc(line) + ' in the last 14 days' + (f.kind === 'S' && f.pct !== null ? ' (' + U.sgn(f.pct * 100, 0) + '% vs his projection in our categories)' : f.kind === 'G' ? ' (' + U.sgn(f.gsax, 1) + ' goals saved vs his projected save %)' : '') });
    });
    // streaks from the NHL game logs (data/streaks.js), dated at his latest game: point streaks (3+ games for free
    // agents, 4+ otherwise), goal droughts of 8+ games for scorers (a goal every 4 games or better), goalies' win runs
    // and quality-start runs (Hockey-Reference's definition). Left out once he hasn't played in 7+ days.
    if (S && S.sk && S.gk && DP.streakIdle) {
      var d0s = Date.parse(S.day0 + 'T12:00:00Z'), minPs = scope === 'fa' ? 3 : 4;
      players.forEach(function (p) {
        var v = p.G ? S.gk[p.id] : S.sk[p.id]; if (!v) return;
        var idle = DP.streakIdle(p, S, v[8]); if (idle === null || idle > 7) return;
        var d = iso(d0s + v[8] * DAY), y = p.ytd;
        if (p.G) {
          if (v[3] >= 4) out.push({ d: d, k: 'form', ic: '🧱', p: p, w: 3, html: ui.plink(p) + ' has <b class="good">won ' + v[3] + ' straight starts</b>' + (v[4] ? ' · quality starts in ' + v[5] + ' of his last ' + v[4] : '') });
          else if (v[4] >= 5 && v[5] >= 4) out.push({ d: d, k: 'form', ic: '🧱', p: p, w: 3, html: ui.plink(p) + ': <b class="good">quality starts in ' + v[5] + ' of his last ' + v[4] + '</b> (' + U.rate(1 - v[7] / (v[6] || 1)) + ' SV%)' });
          else if (v[4] >= 5 && v[5] <= 1) out.push({ d: d, k: 'form', ic: '🧊', p: p, w: 3, html: ui.plink(p) + ': <b class="bad">' + (v[5] ? 'one quality start' : 'no quality starts') + ' in his last ' + v[4] + '</b> (' + U.rate(1 - v[7] / (v[6] || 1)) + ' SV%)' });
          return;
        }
        if (v[1] >= minPs) out.push({ d: d, k: 'form', ic: '🔥', keep: 1, p: p, w: 3, html: ui.plink(p) + ' has <b class="good">a point in ' + v[1] + ' straight games</b>: ' + v[2] + ' G, ' + v[3] + ' A in the run' + (v[1] >= v[7] && v[1] >= 5 ? ' · his longest this season' : '') });
        else if (v[5] >= 8 && v[5] < v[0] && y && y[0] && y[2] / y[0] >= 0.25) out.push({ d: d, k: 'form', ic: '🧊', p: p, w: 3, html: ui.plink(p) + ' has <b class="bad">no goal in ' + v[5] + ' games</b> (' + y[2] + ' in ' + y[0] + ' this season)' });
      });
    }
    // dynasty value swings over the last 7 nights on file
    if (V && V.p && V.dates && V.dates.length > 1) {
      var last = V.dates.length - 1, from = 0;
      for (var i = last; i >= 0; i--) { if (Date.parse(V.dates[last]) - Date.parse(V.dates[i]) <= 7 * DAY) from = i; else break; }
      if (from < last) players.forEach(function (p) {
        var r = V.p[p.id]; if (!r) return;
        var a = r.v[from], b = r.v[last]; if (a === null || b === null || a === undefined || b === undefined) return;
        if (Math.abs(b - a) < 1) return;
        out.push({ d: V.dates[last], k: 'value', p: p, w: 2, html: ui.plink(p) + ': dynasty value ' + '<b class="' + (b > a ? 'good' : 'bad') + '">' + U.sgn(b - a, 1) + '</b> since ' + esc(U.date(new Date(V.dates[from] + 'T12:00:00Z'))) + ' (now ' + U.fmt(b, 1) + ') <a class="small" style="text-decoration:underline" href="#/movers">why?</a>' });
      });
    }
    // league moves (watch list and free agents): dropped by another team in the last 14 days and still free, and on
    // another team's trading block. The bell had them and News didn't (13th usability test)
    if (scope !== 'mine') {
      var st = FX.st(), me0 = FX.me(), ms = function (d) { return Date.parse(d) || 0; }, seenD = {};
      (st.log || []).filter(function (e) { return e.kind === 'drop' && e.id && ids[e.id] && e.team !== me0 && Date.now() - ms(e.d) < 14 * DAY; }).forEach(function (e) {
        var p = ids[e.id]; if (seenD[e.id] || FX.owner(p)) return; seenD[e.id] = 1;
        var wv = FX.onWaivers(p), wt = wv && FX.waiverText ? FX.waiverText(p).replace(/; dropped by .*$/, '') : '';
        var fa = FX.freeAct(p, me0);
        out.push({ d: iso(ms(e.d)), k: 'league', ic: '➖', p: p, w: 9, html: ui.plink(p) + ' was <b>dropped by ' + esc(U.teamName(e.team)) + '</b>: ' + (wv ? 'on waivers' + (wt ? ', ' + esc(wt) : '') : 'a free agent') + ' · ' + (fa.done ? '<a href="' + fa.href + '">' + fa.t + '</a> ✓' : '<a href="' + fa.href + '">' + fa.t + '</a>') });
      });
      if (scope === 'watch') Object.keys(st.block || {}).forEach(function (id) {
        var p = ids[id], t = p && FX.owner(p), b = st.block[id]; if (!p || !t || t === me0) return;
        out.push({ d: b && b.d ? iso(ms(b.d)) : t0, k: 'league', ic: '🏷️', p: p, w: 8, html: ui.plink(p) + ' is on <b>' + esc(U.poss(U.teamName(t))) + ' trading block</b>' + (b && b.note ? ': "' + esc(String(b.note).slice(0, 80)) + '"' : '') + ' · <a href="' + U.hash('app-trades', null, { with: t, get: id }) + '">make an offer</a>' });
      });
    }
    // MNR graduation
    players.forEach(function (p) {
      var k = FX.k(p); if (k.ct !== 'MNR' || FX.graduated(p)) return;
      var thr = p.G ? E.RULES.gradGoalie : E.RULES.gradSkater, left = thr - (p.cgp || 0);
      if (left > 0 && left <= 8) out.push({ d: t0, k: 'grad', p: p, w: 7, html: ui.plink(p) + ' is <b>' + left + '</b> NHL game' + (left > 1 ? 's' : '') + ' from graduating (' + thr + ')' + (FX.owner(p) && FX.slot(p) !== 'MIN' && FX.slot(p) !== 'IR' ? '; on the active roster he can\'t be sent down after that' : '') });
    });
    out.sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : b.w - a.w; });
    // a player dropped in the last 3 days who is still free goes first: it is the one item here you can act on before
    // someone else does (14th usability test: under "Everything" fresh drops sat below the day's injury notes)
    if (scope !== 'mine') {
      var hot = function (x) { return x.k === 'league' && x.ic === '➖' && Date.now() - (Date.parse(x.d) || 0) < 3 * DAY; };
      out = out.filter(hot).concat(out.filter(function (x) { return !hot(x); }));
    }
    return out;
  }

  // what affects the lineup being set now: injured or idle starters, empty slots, graduation on the active roster
  function attention(me) {
    var E = DP.E, wk = FX.week(), wi = wk.lock !== null ? wk.lock : wk.cur, out = [];
    FX.roster(me).forEach(function (p) {
      var sl = FX.slot(p), start = sl === 'F' || sl === 'D' || sl === 'G';
      if (start && p.inj && /IR|O|Injured/i.test(p.inj[0] || '')) out.push(ui.plink(p) + ' is in your lineup but listed <b>' + esc(p.inj[0]) + '</b>' + (p.inj[2] ? ' (back: ' + esc(p.inj[2]) + ')' : ''));
      else if (start && p.r && !(E.games(p, wi).N > 0)) out.push(ui.plink(p) + ' is in your lineup with <b>no games</b> in week ' + (wi + 1));
      else if (start && p.r && typeof p.av === 'number' && p.av < (p.G ? 0.4 : 0.5)) out.push(ui.plink(p) + ' is in your lineup but has ' + (p.G ? 'been in net for' : 'been playing') + ' only <b>' + U.pct(p.av) + '</b> of ' + esc(p.nt26 || p.nt || '') + '\'s games lately' + (p.inj ? ' (listed ' + esc(p.inj[0]) + ')' : p.G || (p.dep && p.dep.ln) ? '' : ' and is not in tonight\'s lineup'));
      if (sl === 'BN' && p.r && !p.inj && E.weeklyValue(p, wi) > 0 && E.games(p, wi).N >= 4) out.push(ui.plink(p) + ' is on your bench with <b>' + E.games(p, wi).N + ' games</b> in week ' + (wi + 1));
    });
    FX.issues(me).filter(function (x) { return x.lvl === 'bad' || /empty/.test(x.t); }).forEach(function (x) { out.push(x.t); });
    return { wi: wi, list: out };
  }

  DP.pages['app-news'] = {
    title: 'News (app)',
    render: function (el, hsh) {
      var me = FX.me(), q = hsh.q, scope = q.s === 'watch' || q.s === 'fa' ? q.s : 'mine', kind = q.k || '';
      if (scope === 'mine' && !me) return FX.needMe(el, '📰 News', 'Pick your team to see news about your players.');
      var h = FX.head('📰 News', 'Everything about your players in one place, newest first: injuries, NHL call-ups and send-downs, line and power-play moves, headlines, hot and cold streaks, dynasty value swings and MNR graduation. Switch to your watch list or to free agents for pickup news.');
      if (scope === 'mine') {
        var at = attention(me);
        h += '<div class="card fxattn"><h2>Needs attention for week ' + (at.wi + 1) + '</h2>' + (at.list.length ? '<ul class="small">' + at.list.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul><a class="btn sm primary" href="#/app-team">Fix my lineup</a>' : '<p class="small muted">Nothing: your lineup has no injured or idle starters and no empty slots.</p>') + '</div>';
      }
      h += '<div class="controls"><div class="seg" role="group" aria-label="Whose news">' + [['mine', 'My team'], ['watch', 'Watch list'], ['fa', 'Free agents']].map(function (x) { return '<button type="button" data-s="' + x[0] + '" class="' + (x[0] === scope ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>' +
        '<label>Show <select id="nw-k"><option value="">Everything</option>' + KINDS.map(function (k) { return '<option value="' + k[0] + '"' + (k[0] === kind ? ' selected' : '') + '>' + k[1] + ' ' + k[2] + '</option>'; }).join('') + '</select></label></div>';
      h += '<div id="nw-list"><p class="small muted">Loading…</p></div>';
      h += '<p class="small faint">Sources: injuries and depth charts from Daily Faceoff (nightly), headlines from the Prospect Radar\'s news wire (NHL.com and public RSS feeds), form from NHL game logs, values from the HQ model, league moves from this league. In a shared league the league server also sends the ones that need you (a watched player dropped or on a trading block, your players\' NHL moves) to your phone, devices or email: <a href="#/app-net?go=alerts">choose what</a>.</p>';
      el.innerHTML = h + FX.sandboxNote(); FX.wire(el);
      U.qsa('[data-s]', el).forEach(function (b) { b.addEventListener('click', function () { DP.go('app-news', null, { s: b.dataset.s, k: kind }); }); });
      U.qs('#nw-k', el).addEventListener('change', function (e) { DP.go('app-news', null, { s: scope, k: e.target.value }); });
      var box = U.qs('#nw-list', el), ver = DP.E.version;
      var paint = function (L, V) {
        if (!box.isConnected || DP.E.version !== ver) return;
        var players = pool(scope, me), all = items(players, L, V, scope, gotM, gotS).filter(function (x) { return !kind || x.k === kind; });
        // free agents: the 150 newest items, plus every NHL call-up or claim and every point streak (the pickup news that matters most)
        var cnt = 0;
        if (scope === 'fa') all = all.filter(function (x) { return x.k !== 'value' || x.html.indexOf('class="good"') >= 0; }).filter(function (x) { return x.k === 'nhl' || x.k === 'league' || x.keep || cnt++ < 150; });
        if (!players.length) { box.innerHTML = '<p class="muted">' + (scope === 'watch' ? 'Your watch list is empty: star players on the Players page to follow them here.' : 'No players.') + '</p>'; return; }
        var html = '', lastD = null;
        all.forEach(function (x) {
          if (x.d !== lastD) { html += (lastD ? '</ul>' : '') + '<h3 class="feed-day">' + esc(x.d === today() ? 'Today' : U.date(new Date(x.d + 'T12:00:00Z'))) + '</h3><ul class="list-plain feed">'; lastD = x.d; }
          html += '<li class="feed-' + x.k + '"><span class="feed-ic" aria-hidden="true">' + (x.ic || KIC[x.k]) + '</span><span class="small">' + x.html + '</span></li>';
        });
        box.innerHTML = html ? html + '</ul>' : '<p class="small muted">Nothing new about these players in the last two weeks.</p>';
      };
      var gotL = null, gotV = null, gotM = null, gotS = null, n = 0, done = function () { if (++n === 4) paint(gotL, gotV); };
      (DP.loadStreaks || function (cb) { cb(null); })(function (S) { gotS = S; done(); });
      (DP.loadMoves || function (cb) { cb(null); })(function (M) { gotM = M; done(); });
      (DP.loadDepthLog || function (cb) { cb(null); })(function (L) { gotL = L; done(); });
      (DP.loadValues || function (cb) { cb(null); })(function (V) { gotV = V; done(); });
    }
  };
})();
