/* Dynasty Puck HQ - Scoreboard: the fantasy week in progress (live) and every finished week.
 * Totals = each team's Fantrax-Active players (weekly lock) x their NHL stats that week. Finished days are exact
 * (NHL stats API); the game day in progress comes from the NHL live feeds via the "Live scoreboard" GitHub job, which
 * publishes a small score.json every few minutes on game nights. The nightly build carries the same numbers, so the
 * page works without the live file; it just moves less often. The rest of the week is simulated. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  // a matchup's heading: one line on a wide screen; on a phone a row per team with its score at the right, then the tag
  function title(a, b, wa, wb, tied, tag) {
    return '<h2 class="lv-h"><span class="lv-ta">' + U.teamBadge(a) + ' ' + esc(U.teamName(a)) + '</span> <span class="num lv-sa">' + wa + '</span><span class="muted lv-da">–</span><span class="num lv-sb">' + wb + '</span> <span class="lv-tb">' + esc(U.teamName(b)) + ' ' + U.teamBadge(b) + '</span>' +
      (tied || tag ? '<span class="lv-tag">' + (tied ? '<span class="small muted nw">(' + tied + ' tied)</span> ' : '') + (tag || '') + '</span>' : '') + '</h2>';
  }
  DP.pages = DP.pages || {};

  function fmt(c, v) {
    if (v === null || v === undefined) return '–';
    if (c === 12) return v.toFixed(2);
    if (c === 13) return U.rate(v);
    if (c === 10) return U.fmt(Math.round(v), 0);   // Cor is scored as a whole number
    return U.fmt(v, Math.abs(v) < 10 && v % 1 ? 1 : 0);
  }
  DP.liveOddsCache = {};
  var oddsKey = function (a, b, sc) { return a + '|' + b + '|' + DP.E.version + '|' + (sc && sc.asOf); };
  // the same matchup asked for the other way round (the home page puts your team first) is the same simulation, seen
  // from the other side: one run per matchup, in the schedule's order (seventh HQ usability test: home said 11% to win
  // while Live, the Playoff Picture and Scenarios said 12%, from two runs on different random draws)
  var flipOdds = function (o) {
    return Object.assign({}, o, {
      cats: o.cats.map(function (c) { return { a: c.b, b: c.a, pa: c.pb, pb: c.pa, pw: c.pl, pt: c.pt, pl: c.pw }; }),
      samp: o.samp.map(function (rv) { return rv.map(function (x) { return x === 1 ? -1 : x === -1 ? 1 : x; }); }),
      win: o.loss, loss: o.win, ggpA: o.ggpB, ggpB: o.ggpA, restA: o.restB, restB: o.restA, left: [o.left[1], o.left[0]]
    });
  };
  // nobody in this matchup has a game left this week: the score is the result
  DP.liveOver = function (o) { return !!o && (o.final || !!(o.left && o.left[0].sk <= 0 && o.left[1].sk <= 0 && o.left[0].g <= 0 && o.left[1].g <= 0)); };
  // an old copy: the week's days are over and the score is from the middle of it. Its odds were for games played since, so they are left out
  DP.oddsGone = function (sc, o) { return DP.scoreOld(sc) && !DP.liveOver(o); };
  // the favourite of a live matchup and the chance, in words; once nobody has a game left, who won ("100% to win" read as a
  // forecast). me: said to that team ("62% to win the week")
  DP.oddsText = function (a, b, o, me) {
    var over = DP.liveOver(o), t = o.win >= o.loss ? a : b;
    if (over && o.tie > 0.5) return me ? 'The week ended level' : 'ended level';
    var more = over ? 0 : DP.oddsMore(o);
    if (me) return over ? (o.win > o.loss ? 'You won the week' : 'You lost the week') : U.odds(o.win) + ' to win the week' + (!more ? '' : t === a ? ', with ' + more + ' more games left' : ': they have ' + more + ' more games left');
    return over ? U.teamName(t) + ' won' : U.teamName(t) + ' ' + U.odds(Math.max(o.win, o.loss)) + ' to win' + (more ? ', ' + more + ' more games left' : '');
  };
  // "nebsnave 51% to win" under a score of 4-9 looks like a mistake until you know that they have 25 player games left against 19:
  // how many more games the favourite has when it's behind (0: it isn't behind, or games aren't the reason)
  DP.oddsMore = function (o) {
    if (!o || !o.left || o.win === undefined) return 0;
    var f = o.win >= o.loss ? 0 : 1, ls = DP.E.liveScore(o), d = Math.round(o.left[f].sk) - Math.round(o.left[1 - f].sk);
    return ls[f] < ls[1 - f] && d >= 3 ? d : 0;
  };
  DP.liveOdds = function (a, b) {
    var sc = DP.league.score, E = DP.E, k = oddsKey(a, b, sc);
    if (!sc || !sc.teams) return null;
    var g = DP.E.weekGames(sc.week).filter(function (m) { return m[1] === b && m[2] === a; })[0];
    if (g) { if (!DP.liveOddsCache[k]) { var o = DP.liveOdds(b, a); DP.liveOddsCache[k] = o ? flipOdds(o) : null; } return DP.liveOddsCache[k]; }
    if (!DP.liveOddsCache[k]) {
      // a week that is over: who won it is Fantrax's official score where it is on file, not the count of our categories (the
      // two differ in 5 of 84 matchups), so the stakes and the playoff odds with the week in never name the other side
      var od = E.liveOdds(a, b, sc, 3000), s = od && DP.scoreNow(a, b);
      DP.liveOddsCache[k] = s ? Object.assign({}, od, { win: s[0] > s[1] ? 1 : 0, loss: s[1] > s[0] ? 1 : 0, tie: s[0] === s[1] ? 1 : 0 }) : od;
    }
    return DP.liveOddsCache[k];
  };
  // the odds of every matchup of the week worked out, a few a turn, and then then(): what is riding on each (DP.stakes) asks for all of
  // them at once, and in one piece a phone stood still for a quarter of a second. At once when they are there already
  DP.warmOdds = function (then, alive) {
    var sc = DP.league.score, todo = !sc || !sc.teams ? [] : DP.E.weekGames(sc.week).filter(function (m) { return !DP.liveOddsCache[oddsKey(m[1], m[2], sc)]; });
    if (!todo.length) return then();
    setTimeout(function () { U.inTurns(todo, function (m) { DP.liveOdds(m[1], m[2]); }, then, alive); }, 0);
  };
  // the score as it stands without the rest of the week simulated (instant): the full odds when they're already worked
  // out, otherwise E.liveNow (no .win). The home page draws this first and adds the odds a matchup per turn
  DP.liveNow = function (a, b) {
    var sc = DP.league.score, E = DP.E;
    if (!sc || !sc.teams) return null;
    return DP.liveOddsCache[oddsKey(a, b, sc)] || E.liveNow(a, b, sc);
  };

  // the week on the scoreboard once it is over: the same week as the standings and The Weekly have it (Fantrax's official score
  // where it is on file), or null while it is being played. On the Monday before the next lock this page and the Dashboard
  // still showed the score counted from the categories, a category off Fantrax's in 5 of 84 matchups
  DP.finalWeek = function () { var sc = DP.league.score; return sc && sc.final && !sc.est && DP.E.history().weeks.filter(function (w) { return w.n === sc.week; })[0] || null; };
  // the score of a matchup of that week, a's side first: [won, lost, tied]
  DP.scoreNow = function (a, b, o) {
    var g = DP.weekResults(DP.finalWeek()).filter(function (x) { return (x.a === a && x.b === b) || (x.a === b && x.b === a); })[0];
    return !g ? (o ? DP.E.liveScore(o) : null) : g.a === a ? [g.sa.W, g.sb.W, g.sa.T] : [g.sb.W, g.sa.W, g.sb.T];
  };

  // ------------------------------------------------------------ live feed (published by the GitHub job between builds)
  var feed = DP.scoreFeed = { state: 'idle', at: null, err: null };
  feed.url = function () { return ((DP.meta || {}).live || {}).url || null; };
  // games marked in progress in the newest numbers we have (nWas), and only while those numbers are fresh (nLive): the live
  // job publishes every 15 minutes, so numbers 40+ minutes old (feed down or not reachable) aren't live, even if they
  // caught a game mid-way (seventh HQ usability test: a red LIVE badge beside "7 h ago · live feed not reachable")
  feed.nWas = function () { var sc = DP.league.score; return sc && sc.live ? sc.live.games.filter(function (g) { return g.st === 'live'; }).length : 0; };
  feed.fresh = function () { var sc = DP.league.score, t = sc && Date.parse(sc.asOf); return !!t && Date.now() - t < 40 * 60000; };
  feed.nLive = function () { return feed.fresh() ? feed.nWas() : 0; };
  // The published file sits behind GitHub's 5-minute cache, which made the board trail the games by up to 8 minutes.
  // GitHub's API serves the same file about a minute fresh, but only ~60 requests an hour per visitor without signing
  // in. So: ask the API first; when it refuses (or fails), use the cached file and stay off the API for 20 minutes.
  feed.apiUrl = function () {
    var m = /^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/.exec(feed.url() || '');
    return m ? 'https://api.github.com/repos/' + m[1] + '/' + m[2] + '/contents/' + m[4] + '?ref=' + encodeURIComponent(m[3]) : null;
  };
  feed.apiOff = 0; feed.via = null;
  // whether a published score replaces the one on the page: a later week, or newer numbers for the same week. One scored
  // with estimated lineups (sc.est) never replaces one with the lineups Fantrax locked for the same week, even when it
  // covers more games (they would be the wrong players' games): on Dec 22 the nightly build had week 13's real lineups
  // and a live run started before the key existed put week 12's back
  feed.better = function (sc, cur) {
    if (!sc || !sc.week || !sc.teams || !Object.keys(sc.teams).length || sc.test || !DP.E.weeks[sc.week - 1] || sc.live && !Array.isArray(sc.live.games)) return false;
    // last season's final, on the live branch until the new season's first lock: week 27 would count as later than week 1
    if (String(sc.asOf).slice(0, 10) < DP.E.weeks[0].start) return false;
    // half a file: a team left out would read as a team with nothing in any category (and its odds with it)
    if (DP.E.weekGames(sc.week).some(function (g) { return !(sc.teams[g[1]] || {}).tot || !(sc.teams[g[2]] || {}).tot; })) return false;
    if (!cur || sc.week !== cur.week) return !cur || sc.week > cur.week;
    return Date.parse(sc.asOf) > Date.parse(cur.asOf) && !(sc.est && !cur.est);
  };
  feed.pull = function (done) {
    var url = feed.url();
    if (!url || typeof fetch === 'undefined') { if (done) done(false); return; }
    feed.state = 'loading';
    // (given up after 25 seconds: a phone that has changed networks can wait for minutes, and "Refresh" said "Checking…" all that time)
    var ask = function (u, head) {
      var ctl = window.AbortController ? new AbortController() : null, t = setTimeout(function () { if (ctl) ctl.abort(); }, 25e3), end = function () { clearTimeout(t); };
      var p = fetch(u, { cache: 'no-store', headers: head || {}, signal: ctl ? ctl.signal : undefined }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }); p.then(end, end); return p;
    };
    var file = function () { feed.via = 'file'; return ask(url + (url.indexOf('?') < 0 ? '?' : '&') + 't=' + Math.floor(Date.now() / 120000)); };
    var api = feed.apiUrl();
    (api && Date.now() > feed.apiOff
      ? ask(api, { Accept: 'application/vnd.github.raw+json' }).then(function (sc) { feed.via = 'api'; return sc; })
        .catch(function () { feed.apiOff = Date.now() + 20 * 60000; return file(); })
      : file())
      .then(function (sc) {
        feed.state = 'ok'; feed.at = new Date(); feed.err = null;
        var cur = DP.league.score, changed = false;
        if (feed.better(sc, cur)) {
          DP.league.score = sc; DP.liveOddsCache = {}; changed = true;
          if (sc.final && sc.week > DP.E.REG_WEEKS) DP.E.version++;   // a playoff week just ended: the bracket and the title odds are worked out again with it
        }
        if (done) done(changed);
      })
      .catch(function (e) { feed.state = 'err'; feed.err = String(e && e.message || e); if (done) done(false); });
  };
  // keep the scoreboard and the dashboard tile moving while someone is looking at them
  feed.tick = function () {
    if (typeof document === 'undefined' || document.hidden) return;
    var route = U.parseHash().route || 'home';
    if (route !== 'live' && route !== 'home' && route !== 'playoffs' && route !== 'race' && route !== 'app' && route !== 'app-match' && route !== 'rivals' && route !== 'team' && !(route === 'mypage' && !U.parseHash().q.edit)) return;   // My Page's matchup, Rivalries and the Team Hub's playoff tile show the live odds (they sat on the morning's score); the app's own scoring reads tonight's lines too; the Playoff Picture's "chance to win" uses the live odds (third HQ usability test)
    feed.pull(function (changed) {
      // (nothing newer has come for so long that the numbers aren't live any more: the red LIVE next to them goes)
      var was = feed.live0; feed.live0 = feed.nLive(); if (was && !feed.live0) changed = true;
      if ((U.parseHash().route || 'home') !== route) return;
      if (route === 'team') { if (changed && U.page && U.page._live) U.page._live(); }   // (only its live line: the week picked in the lineup card stays)
      else if (changed) DP.renderSoon(); else if (route === 'live') stamp();   // (soon: not under an open card or menu, nor while something is typed. It wasn't drawn at all then, until the next change)
    });
  };
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    setTimeout(feed.tick, 1200);
    setInterval(feed.tick, 150000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && (!feed.at || Date.now() - feed.at > 120000)) feed.tick(); });
    if (window.addEventListener) window.addEventListener('online', function () { if (feed.state === 'err') feed.tick(); });   // (it said "not reachable" for minutes after the signal was back)
  }

  function ago(iso) {
    var m = Math.round((Date.now() - Date.parse(iso)) / 60000);
    if (isNaN(m)) return '';   // (a minute or two "ahead": this device's clock is behind)
    return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 48 * 60 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago';
  }
  function stamp() {
    var el = document.getElementById('live-stamp'), sc = DP.league.score; if (!el || !sc) return;
    if (!el._at) el._at = sc.asOf;   // (the numbers on the page: newer ones can be waiting until a card is closed)
    el.textContent = 'Numbers as of ' + ago(el._at) + (feed.state === 'ok' && feed.at ? ' · checked ' + U.tie(feed.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })) : feed.state === 'err' ? ' · live feed not reachable' + (feed.at ? ' just now' : ', showing the last build') : '');
  }
  function weekLabel(w) { return U.wk(w); }
  function dateRange(a, b) { return U.date(new Date(a + 'T12:00:00Z')) + ' – ' + U.date(new Date(b + 'T12:00:00Z')); }

  var open = {};   // matchups whose player lines are expanded (kept across live refreshes)
  var cats = {};   // and the matchups unfolded to their categories, as long as the page is the same one: { h: its address, on: { a matchup: open or not } }
  function unfold(tg, on) { tg.closest('.lv-card').classList.toggle('lv-open', on); tg.setAttribute('aria-expanded', on); tg.textContent = on ? 'Categories ▴' : 'Categories ▾'; cats.on[tg.getAttribute('aria-label')] = on; }

  DP.pages.live = {
    title: 'Live Scoreboard',
    render: function (el, hsh) {
      var E = DP.E, sc = DP.league.score, me = DP.state.team, H = E.history(); if (!ui._again || cats.h !== location.hash) cats = { h: location.hash, on: {} };
      var h = '<div class="page-head"><h1>' + ui.icon('live') + 'Live Scoreboard</h1><p class="sub">Every category of every matchup, from the locked lineups and the NHL\'s stats, updated during games; the rest of the week is simulated. Fantrax is the official score.</p></div>';
      if ((!sc || !sc.week) && !H.n) {
        h += E.nowWeek() > 0 ? '<div class="callout warn">The weekly scores aren\'t in the data right now.</div>' : '<div class="callout">The scoreboard starts once Week 1 is underway. ' + esc(DP.lockText && DP.lockText(0) ? 'Week 1 ' + DP.lockText(0) + '.' : '') + ' Meanwhile, see the <a href="#/weekly?w=next">preview of every matchup</a>.</div>';
        el.innerHTML = h; return;
      }
      // the week that has locked isn't scored yet: the first hours after the lock, or a refresh that failed
      var nw = E.nowWeek(); if (!E.seasonOver() && nw >= 0 && (!sc || !(sc.week > nw))) h += '<div class="callout small" data-note="noscore">' + esc(DP.weekName(nw).charAt(0).toUpperCase() + DP.weekName(nw).slice(1)) + ' has locked, but its scores aren\'t in yet. ' + (U.buildOld() ? 'They come with the next refresh.' : 'They come with the week\'s first games.') + '</div>';
      // weeks to choose from: the one in progress (or just finished) + every archived week
      var curN = sc && sc.week ? sc.week : null, opts = [];
      if (curN) opts.push({ n: curN, cur: true, final: !!sc.final });
      H.weeks.slice().reverse().forEach(function (w) { if (w.n !== curN) opts.push({ n: w.n, final: true }); });
      var want = +hsh.q.w || (curN || opts[0].n), sel = opts.filter(function (o) { return o.n === want; })[0] || opts[0];
      var w = E.weeks[sel.n - 1], nLive = sel.cur ? feed.nLive() : 0, nWas = sel.cur && !nLive ? feed.nWas() : 0;
      h += '<div class="controls"><label>Week <select id="lv-week">' + opts.map(function (o) {
        var ww = E.weeks[o.n - 1];
        return '<option value="' + o.n + '"' + (o === sel ? ' selected' : '') + '>' + esc(weekLabel(ww) + ' · ' + dateRange(ww.start, ww.end) + (o.cur && !o.final ? DP.scoreOld(sc) ? ' · last score seen' : ' · in progress' : ' · final')) + '</option>';
      }).join('') + '</select></label>' + (sel.cur && feed.url() ? '<button class="btn sm" id="lv-refresh">↻ Refresh</button>' : '') + '<button class="btn sm" id="lv-img">' + ui.icon('image') + 'Image</button>' + (me ? '<button class="btn sm" data-lvall>Open all matchups</button>' : '') +
        (nLive ? '<span class="badge bad"><span class="livedot" aria-hidden="true"></span> LIVE · ' + nLive + ' NHL game' + (nLive > 1 ? 's' : '') + ' on</span>' : nWas ? '<span class="badge" title="The newest numbers caught ' + nWas + ' game' + (nWas > 1 ? 's' : '') + ' in progress, but they are ' + esc(ago(sc.asOf)) + ' old: not live">⏸ Not live · ' + esc(ago(sc.asOf)) + '</span>' : '') + '<span class="small muted" id="live-stamp"></span></div>';

      var done = sel.cur ? DP.finalWeek() : H.weeks.filter(function (x) { return x.n === sel.n; })[0] || null;   // a finished week's results; null: being played (or estimated)
      if (sel.cur && !done) h += currentWeek(sc, w, me);
      else h += '<div' + (me ? ' class="lv-fold"' : '') + '>' + pastWeek(done, w, me) + '</div>';
      el.innerHTML = h;
      stamp();
      U.qs('#lv-week', el).addEventListener('change', function (e) { DP.go('live', null, { w: e.target.value }); });
      U.qs('#lv-img', el).addEventListener('click', function () {
        var games = sel.cur && !done ? DP.E.weekGames(sel.n).map(function (m) {
          var od = DP.liveOdds(m[1], m[2]), ls = od ? E.liveScore(od) : [0, 0, E.NC];
          return { kind: 'game', a: m[1], b: m[2], sa: ls[0], sb: ls[1], win: ls[0] > ls[1] ? m[1] : ls[1] > ls[0] ? m[2] : null, note: [ls[2] ? ls[2] + ' tied' : '', od && !sc.final && !DP.oddsGone(sc, od) ? DP.oddsText(m[1], m[2], od) : ''].filter(Boolean).join(' · ') };
        }) : DP.weekResults(done).map(function (g) { return { kind: 'game', a: g.a, b: g.b, sa: g.sa.W, sb: g.sb.W, win: g.win || (g.sa.W > g.sb.W ? g.a : g.sb.W > g.sa.W ? g.b : null), note: g.sa.T ? g.sa.T + ' tied' : '' }; });
        var fin = !sel.cur || sel.final;
        DP.shareCard({ title: U.wkIs(weekLabel(w), fin, !fin && DP.scoreOld(sc)), sub: dateRange(w.start, w.end) + (fin ? '' : ' · categories each side leads now'), rows: games }, 'dynasty-puck-week-' + sel.n + (fin ? '-final' : '-live') + '.png');
      });
      var rf = U.qs('#lv-refresh', el);
      if (rf) rf.addEventListener('click', function () {
        if (rf.getAttribute('aria-disabled')) return;   // (not `disabled`: the keyboard would be nowhere while it looks)
        rf.setAttribute('aria-disabled', 'true'); rf.textContent = 'Checking…';
        feed.pull(function (changed) { if (changed) { DP.renderSoon(); U.say('The scores are new'); } else { rf.removeAttribute('aria-disabled'); rf.textContent = '↻ Refresh'; stamp(); U.toast(feed.state === 'err' ? 'The live scores can\'t be reached just now' : 'Already up to date'); } });
      });
      el.addEventListener('click', function (e) {
        var tg = e.target.closest('[data-lvtg]');
        if (tg) { unfold(tg, tg.getAttribute('aria-expanded') !== 'true'); return; }
        var all = e.target.closest('[data-lvall]');
        if (all) {
          everyone(!all.classList.contains('on-all')); return;
        }
        var b = e.target.closest('[data-lines]'); if (!b) return;
        var d = U.qs('#' + b.dataset.lines, el); if (!d) return;
        d.hidden = !d.hidden; open[b.dataset.key] = !d.hidden; b.setAttribute('aria-expanded', !d.hidden);
        if (!d.hidden && d.dataset.week) loadLines(d);
        if (!d.hidden) U.bringUp(d, b);
      });
      // the playoffs' round of four on a laptop: the one other matchup stands open beside your own, not as a line with nothing under it
      var others = function () { return U.qsa('.lv-card:not(.mine-card) [data-lvtg]', el); };
      var everyone = function (on) {
        var all = U.qs('[data-lvall]', el), fold = U.qs('.lv-fold', el); cats.all = on; others().forEach(function (t) { unfold(t, on); }); if (fold) fold.classList.toggle('lv-all', on);   // (all of them open: under each other, not in the column beside your own)
        if (all) { all.classList.toggle('on-all', on); all.textContent = on ? 'Fold the other matchups' : 'Open all matchups'; }
      };
      var two = function () {
        var was = Object.assign({}, cats.on), o = U.qsa('.lv-fold > .lv-card:not(.mine-card)', el); if (o.length === 1 && U.qs('.lv-fold > .mine-card', el) && window.matchMedia && matchMedia('(min-width: 1280px)').matches) unfold(U.qs('[data-lvtg]', o[0]), true);
        if (cats.all) everyone(true); others().forEach(function (t) { var k = t.getAttribute('aria-label'); if (k in was) unfold(t, was[k]); });   // as they stood before newer scores came
      };
      if (sel.cur && !done) {
        var games = DP.E.weekGames(w.n);
        games.sort(function (x, y) { return (y[1] === me || y[2] === me ? 1 : 0) - (x[1] === me || x[2] === me ? 1 : 0); });
        setTimeout(function () {
          var box = U.qs('#live-games', el); if (!box) return;
          // your matchup, then who is short of goalie games, then the rest of the league
          var cards = games.map(function (g) { return g[2] === me ? card(g[2], g[1], sc, me) : card(g[1], g[2], sc, me); }), mineN = games.length && (games[0][1] === me || games[0][2] === me) ? 1 : 0;
          cards.splice(mineN, 0, DP.goalieWatchHtml(DP.goalieWatch(sc)));
          box.innerHTML = cards.join('') || (w && !w.po ? '<p class="muted">No matchups are on the schedule for this week.</p>' : '') || '<p class="muted">The playoff pairings come from the final standings, which aren\'t in yet. The projected bracket is under <a href="#/playoffs">Playoff odds</a>.</p>';
          two();
          if (DP.flowOpen) DP.flowOpen(el, hsh);
        }, 20);
      } else { two(); U.qsa('[data-week]', el).forEach(function (d) { if (!d.hidden) loadLines(d); }); if (DP.flowOpen) DP.flowOpen(el, hsh); }
    }
  };

  // goalie minimum watch: teams in this week's matchups below the minimum, with the starts their projected goalies
  // still have scheduled (o.left[].g, the scoreboard's own count)
  DP.goalieWatch = function (sc) {
    var E = DP.E, min = E.RULES.goalieMinGP || 2; if (!sc || !sc.week || !sc.teams || sc.final || DP.scoreOld(sc)) return [];
    var out = [];
    DP.E.weekGames(sc.week).forEach(function (g) {
      var o = DP.liveOdds(g[1], g[2]); if (!o) return;
      [[g[1], o.ggpA, o.left && o.left[0]], [g[2], o.ggpB, o.left && o.left[1]]].forEach(function (x) {
        if (x[1] >= min) return;
        var need = min - x[1], left = x[2] ? x[2].g : 0;
        out.push({ t: x[0], gp: x[1], need: need, left: left, risk: left < need + 0.5 ? (left < need ? 'high' : 'some') : 'low' });
      });
    });
    // before a goalie has played, every team is under the minimum: only those the schedule leaves short are worth a line
    if (out.every(function (x) { return !x.gp; })) out = out.filter(function (x) { return x.risk !== 'low'; });
    return out.sort(function (a, b) { return (a.left - a.need) - (b.left - b.need); });
  };
  DP.goalieWatchHtml = function (W) {
    if (!W.length) return '';
    var nH = W.filter(function (x) { return x.risk === 'high'; }).length, nS = W.filter(function (x) { return x.risk === 'some'; }).length, me = DP.state.team;
    // your own team first, then by risk; a line each, closed until asked for (it was a wall of text above the scores)
    var L = W.slice().sort(function (a, b) { return (b.t === me ? 1 : 0) - (a.t === me ? 1 : 0); });
    return '<details id="gwatch" class="callout gwatch small ' + (nH ? 'warn' : '') + '"><summary>' + ui.icon('net') + '<b>Goalie minimum watch</b>' + (nH ? '<span class="badge bad">' + nH + ' at risk</span>' : '') + (nS ? '<span class="badge warn">' + nS + ' tight</span>' : '') +
      '<span class="muted">' + W.length + ' team' + (W.length === 1 ? '' : 's') + ' under ' + (DP.E.RULES.goalieMinGP || 2) + ' GP; under it at the end, ' + esc(DP.E.gMinLabel()) + (DP.E.nGMIN === 1 ? ' is' : ' are') + ' lost</span></summary><ul class="gw-l">' + L.map(function (x) {
        // "needs 1 more; about 0.9 more starts projected" (HQ model); not "about 0.0 more starts" (third HQ usability test)
        return '<li>' + U.teamBadge(x.t, 'sm') + '<b>' + esc(U.teamName(x.t)) + '</b>' + (x.risk === 'high' ? '<span class="badge bad">at risk</span>' : x.risk === 'some' ? '<span class="badge warn">tight</span>' : '<span class="badge good">on track</span>') +
          '<span class="small muted">' + x.gp + ' GP, needs ' + x.need + ' more · ' + (x.left < 0.05 ? 'no more starts projected this week' : 'about ' + U.fmt(x.left, 1) + ' more start' + (Math.abs(x.left - 1) < 0.05 ? '' : 's') + ' projected') + '</span></li>';
      }).join('') + '</ul></details>';
  };

  // ------------------------------------------------------------ the week in progress
  function ticker(sc) {
    var L = sc.live; if (!L || !L.games || !L.games.length) return '';
    var t = function (g) { return g.start ? U.tie(new Date(g.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })) : ''; };   // your time, with its zone (locks are in ET: third HQ usability test)
    return '<div class="ticker" aria-label="NHL games on ' + esc(L.date) + '">' + L.games.map(function (g) {
      var live = g.st === 'live';
      return '<span class="tk ' + g.st + '"><b>' + esc(g.a) + '</b> ' + (g.st === 'pre' ? '' : (g.as === null || g.as === undefined ? 0 : g.as)) + ' <span class="faint">@</span> <b>' + esc(g.h) + '</b> ' + (g.st === 'pre' ? '' : (g.hs === null || g.hs === undefined ? 0 : g.hs)) +
        ' <span class="' + (live ? 'bad' : 'faint') + ' small">' + esc(g.st === 'pre' ? t(g) : g.note || '') + '</span></span>';
    }).join('') + '</div>';
  }
  function currentWeek(sc, w, me) {
    if (!sc.teams || !Object.keys(sc.teams).length)
      return '<div class="callout warn small">' + ui.icon('alert') + ' <b>' + esc(weekLabel(w)) + ' can\'t be scored here yet</b>: Fantrax\'s locked lineups for it can\'t be read (its API needs a key). Fantrax has the score; the <a href="#/matchup">Matchup Simulator</a> still projects the week.</div>';
    var L = sc.live, nPre = L ? L.games.filter(function (g) { return g.st === 'pre'; }).length : 0, nLive = feed.nWas(), stale = nLive && !feed.fresh();
    var h = (sc.est ? '<div class="callout warn small">' + ui.icon('alert') + ' <b>Estimated lineups.</b> ' + esc(U.scEstText(sc)) + '</div>' : '') + ((sc.gap || []).length ? '<div class="callout warn small">' + ui.icon('alert') + ' <b>Some numbers are missing.</b> ' + esc(U.scGapText(sc)) + '</div>' : '') + '<div class="callout small"><b>' + esc(weekLabel(w)) + '</b> (' + esc(dateRange(w.start, w.end)) + ')' +
      (sc.final ? ' · <b>final</b>' : (sc.to ? ' · finished days through <b>' + esc(U.date(new Date(sc.to + 'T12:00:00Z'))) + '</b> are ' + ((sc.gap || []).length ? 'in, but for what is named above' : 'exact') : '') +
        (L ? ' · ' + esc(U.date(new Date(L.date + 'T12:00:00Z'))) + ': ' + (nLive ? '<b>' + nLive + ' game' + (nLive > 1 ? 's' : '') + (stale ? ' in progress at the last update, ' + esc(ago(sc.asOf)) : ' in progress') + '</b>' : '') + (nLive && nPre ? ', ' : '') + (nPre ? nPre + (nLive ? '' : ' game' + (nPre > 1 ? 's' : '')) + ' still to start' : '') + (!nLive && !nPre ? 'all games final' : '') + ' (counted from the NHL live feeds)' : '')) +
      (sc.test ? ' · <b class="bad">TEST DATA</b>' : '') + '.' + (DP.scoreOld(sc) && !(sc.to >= w.end || L && L.date >= w.end && !nPre && !nLive) ? ' The rest of the week isn\'t in here yet, so its odds are left out.' : '') +
      (L && !sc.final && L.corOk === false && nLive ? ' <b>Cor for tonight\'s games in progress isn\'t all in yet</b>: the NHL\'s record of who was on the ice can trail the play-by-play during a game, so Cor can trail the other categories.' : '') +
      '<details class="fine"><summary>How Cor is counted</summary><p>From the NHL play-by-play: on-ice shot attempts for minus against at 5-on-5 and with a goalie pulled, which lands within 7-8 attempts a season per player of Fantrax\'s own count (tested on 2025-26)' + (L && !sc.final ? ', the same way for games still being played' : '') + '.</p></details></div>';
    h += ticker(sc);
    return h + '<div id="live-games"' + (me ? ' class="lv-fold"' : '') + '><p class="muted">Simulating the rest of the week…</p></div>';
  }

  // the matchups of a finished week: the schedule's, or the playoff bracket's (E.history keeps those apart)
  DP.weekResults = function (w) { return w ? (w.games && w.games.length ? w.games : w.po || []) : []; };
  // who goes through from a playoff matchup in whichever order the two teams are asked for (level: the higher seed)
  DP.poThrough = function (a, b, n) { var g = DP.E.weekGames(n).filter(function (m) { return (m[1] === a && m[2] === b) || (m[1] === b && m[2] === a); })[0]; return g ? DP.E.poWinner(g[1], g[2], n - 1) : null; };
  // under a playoff matchup that ended level: why one of the two is through here (on the page, not only a title: phones show none)
  DP.levelNote = function (up) { return up ? '<p class="u-m0 small muted lv-level">Level on categories, so ' + esc(U.teamName(up)) + ' goes through as the higher seed. That is the site\'s assumption: Fantrax decides.</p>' : ''; };
  var LEADS = '<span class="sr-only"> (ahead)</span>';   // the green, bold number, for a screen reader
  function card(a, b, sc, me) {
    var E = DP.E, o = DP.liveOdds(a, b), sNow = E.liveScore(o), key = a + '|' + b, id = 'l' + key.replace(/[^A-Za-z0-9]/g, '_');
    var onA = playing(a, sc), onB = playing(b, sc), fin = !!sc.final, gone = !fin && DP.oddsGone(sc, o), ahead = !fin && !gone;   // ahead: there is something left to give odds for
    var po = sc.week > E.REG_WEEKS, up = fin && po && sNow[0] === sNow[1] ? DP.poThrough(a, b, sc.week) || a : null;
    var badge = fin ? (sNow[0] === sNow[1] ? '<span class="u-right badge warn">Final: tied' + (up ? ', ' + esc(U.teamName(up)) + ' through' : '') + '</span>' : '<span class="u-right badge good">Final: ' + esc(U.teamName(sNow[0] > sNow[1] ? a : b)) + ' won</span>')
      : gone ? '<span class="u-right badge">' + (sc.to ? 'Score through ' + esc(U.date(new Date(sc.to + 'T12:00:00Z'))) : 'Last score seen') + '</span>'
      : '<span class="badge ' + (Math.abs(o.win - o.loss) < 0.2 ? 'warn' : 'good') + '" style="margin-left:auto">' + esc(DP.oddsText(a, b, o)) + '</span>';
    var h = '<div class="u-mb card lv-card' + (a === me || b === me ? ' mine-card' : '') + '">' + title(a, b, sNow[0], sNow[1], sNow[2], badge) + DP.levelNote(up);
    // "now" only while the feed is fresh (eighth HQ usability test: "On the ice now" under "Not live · 7 h ago")
    if (onA || onB) h += '<p class="u-mt0 u-mbs small"><span class="' + (feed.fresh() ? 'bad' : 'faint') + '">●</span> ' + (feed.fresh() ? 'On the ice now' : 'On the ice at the last update' + (sc.asOf ? ', ' + esc(ago(sc.asOf)) : '')) + ': <span class="nw">' + esc(U.teamName(a)) + ' ' + onA + ',</span> <span class="nw">' + esc(U.teamName(b)) + ' ' + onB + ' players.</span></p>';
    // on a phone the other matchups start as their score line; the categories open with this button
    h += '<button type="button" class="btn sm ghost lv-tg" data-lvtg aria-expanded="false" aria-label="Categories: ' + esc(U.teamName(a) + ' and ' + U.teamName(b)) + '">Categories ▾</button><div class="lv-body">';
    // the categories still in the balance (25-75%), closest first, with the current gap in the counting ones. Before the table: under it, it was a screen further down on a phone
    var swing = !ahead ? [] : o.cats.map(function (x, c) { return { x: x, c: c }; }).filter(function (s) { return s.x.pw > 0.25 && s.x.pw < 0.75; }).sort(function (p, q) { return Math.abs(p.x.pw - 0.5) - Math.abs(q.x.pw - 0.5); });
    if (swing.length) h += '<p class="u-mt0 small lv-swing"><b>Up for grabs</b> (25–75%): ' + swing.map(function (s) {
      var cat = E.CATS[s.c], ratio = cat.k === 'GAA' || cat.k === 'SV', d = ratio || s.x.a === null || s.x.b === null ? null : s.x.a - s.x.b;
      return '<b>' + esc(cat.l) + '</b> <span class="muted">(' + U.teamShort(a) + ' ' + U.odds(s.x.pw) + (d === null ? '' : Math.abs(d) < 1e-9 ? ', level' : ', ' + U.teamShort(d > 0 ? a : b) + ' up ' + fmt(s.c, Math.abs(d))) + ')</span>';
    }).join(', ') + '.</p>';
    // each team's projected final sits under its number now (it had its own column): on a phone the table was 467px in a
    // 324px card and the second team's numbers needed a sideways scroll (third HQ usability test)
    var pj = function (c, v) { return !ahead ? '' : '<div class="faint small">→ ' + fmt(c, v) + '</div>'; };
    h += '<div class="tbl-wrap"><table class="t lv-cats"><thead><tr><th>Cat</th><th class="num">' + U.teamShort(a) + (!ahead ? '' : '<div class="faint small">now → proj</div>') + '</th>' + (!ahead ? '' : '<th class="lv-m">' + U.teamShort(a) + ' wins cat</th>') + '<th class="num">' + U.teamShort(b) + (!ahead ? '' : '<div class="faint small">now → proj</div>') + '</th></tr></thead><tbody>' +
      o.cats.map(function (x, c) {
        var cat = E.CATS[c], lead = x.a === null || x.b === null || x.a === x.b ? 0 : ((cat.low ? x.a < x.b : x.a > x.b) ? 1 : -1);
        return '<tr><td role="rowheader"><b title="' + esc(cat.name) + '">' + esc(cat.l) + '</b></td><td class="num ' + (lead > 0 ? 'good' : '') + '">' + (lead > 0 ? '<b>' + fmt(c, x.a) + '</b>' + LEADS : fmt(c, x.a)) + pj(c, x.pa) + '</td>' +
          (!ahead ? '' : '<td class="lv-m">' + ui.meter(x.pw, x.pw >= 0.6 ? 'good' : x.pw <= 0.4 ? 'bad' : '', U.odds(x.pw, 0, DP.liveOver(o))) + '<span class="num">' + U.odds(x.pw, 0, DP.liveOver(o)) + '</span></td>') +
          '<td class="num ' + (lead < 0 ? 'good' : '') + '">' + (lead < 0 ? '<b>' + fmt(c, x.b) + '</b>' + LEADS : fmt(c, x.b)) + pj(c, x.pb) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    var gm = E.RULES.goalieMinGP;
    // a team with no goalie games yet has no GAA or SV%: those count as even in the score above until it has one, and
    // the goalie minimum settles them when the week ends (fresh-eyes test: it read as a tie with no reason given)
    if (!fin && o.cats.some(function (x, c) { return E.GMIN[c] && (x.a === null || x.b === null); })) h += '<p class="u-mts u-mb0 small muted">GAA and SV% count as even while a team has no goalie games yet (–). At the end of the week the goalie minimum (' + gm + ' GP) decides them: a team short of it loses both.</p>';
    if (ahead && o.left) h += '<p class="u-mts u-mb0 small"><b>Games left this week</b>: ' + esc(U.teamName(a)) + ' ' + U.fmt(o.left[0].sk, 0) + ' skater games · ' + U.fmt(o.left[0].g, 1) + ' goalie starts; ' + esc(U.teamName(b)) + ' <span class="nw">' + U.fmt(o.left[1].sk, 0) + ' · ' + U.fmt(o.left[1].g, 1) + '</span>' + (Math.abs(o.left[0].sk - o.left[1].sk) >= 3 ? ' <span class="badge ' + (o.left[0].sk > o.left[1].sk ? 'good' : 'warn') + '">' + esc(U.teamAbbr(o.left[0].sk > o.left[1].sk ? a : b)) + ' +' + U.fmt(Math.abs(o.left[0].sk - o.left[1].sk), 0) + ' games</span>' : '') + '</p>';
    h += inNet(a, b, sc);
    h += '<p class="small muted">Goalie GP' + (fin ? '' : ' so far') + ': ' + esc(U.teamName(a)) + ' ' + o.ggpA + ', ' + esc(U.teamName(b)) + ' ' + o.ggpB + ' (minimum ' + gm + ').' + (!ahead ? '' : ' Tie odds ' + U.odds(o.tie, 0, DP.liveOver(o)) + (po ? ' (level at the end, the site sends the higher seed through; Fantrax decides)' : '') + '.') + '</p><p class="lv-btns"><button class="btn sm ghost" data-lines="' + id + '" data-key="' + esc(key) + '" aria-expanded="' + !!open[key] + '">Player lines</button> <button class="btn sm ghost" data-flowbtn="f' + id + '" aria-expanded="false">' + ui.icon('up') + 'Day by day</button> <a class="btn sm ghost" title="The Weekly Matchup page: the projection made before the week started, category by category' + (ahead ? ' (the odds above are live)' : '') + '" href="' + U.hash('matchup', null, { w: sc.week, a: a, b: b, set: '1' }) + '">Pre-week projection</a></p>';
    h += '<div id="' + id + '"' + (open[key] ? '' : ' hidden') + '>' + lines(a, sc.teams[a], sc) + lines(b, sc.teams[b], sc) + '</div>';
    h += '<div id="f' + id + '" data-week="' + sc.week + '" data-a="' + esc(a) + '" data-b="' + esc(b) + '" hidden></div>';
    return h + '</div></div>';
  }
  // the lineups' goalies with a game tonight and how Daily Faceoff lists them (sc.live.sg, from the live job)
  function inNet(a, b, sc) {
    var E = DP.E, L = sc.live; if (!L || !L.sg || sc.final) return '';
    var on = {}; (L.games || []).forEach(function (g) { if (g.st !== 'final') { on[g.a] = 1; on[g.h] = 1; } });
    var rows = [];
    [a, b].forEach(function (t) {
      var his = [];
      ((sc.teams[t] || {}).active || []).forEach(function (id) {
        var p = E.byId[id]; if (!p || !p.G || !p.nt26 || !on[p.nt26]) return;
        var h = L.sg[p.nt26], e = h && h.length ? h[h.length - 1] : null, him = e && e[3] !== null && e[3] !== undefined && String(e[3]) === String(p.nhl);
        var txt = !e ? '<span class="muted">no listing yet</span>'
          : him ? (e[2] === 'C' ? '<b class="good">confirmed starter</b>' : e[2] === 'L' ? 'likely starter' : 'projected to start, not confirmed')
          : (e[2] === 'C' ? '<b class="bad">' + esc(e[1]) + ' confirmed instead</b>' : esc(e[1]) + (e[2] === 'L' ? ' likely' : ' projected') + ' instead');
        his.push('<span class="nowrap">' + ui.plink(p) + ' <span class="faint">' + esc(p.nt26) + '</span>:</span> ' + txt);
      });
      if (his.length) rows.push('<span class="muted">' + esc(U.teamName(t)) + '</span>: ' + his.join(', '));
    });
    if (!rows.length) return '';
    return '<p class="u-mts u-mb0 small lv-net"><b>' + ui.icon('net') + ' In net tonight</b>: ' + rows.join(' · ') + ' <span class="faint">(starters as listed by Daily Faceoff; a confirmed one counts as a sure start in these odds' + (E.SG_HOLD ? ', a likely one as ' + Math.round(E.SG_HOLD.L * 100) + '%, one without a label as ' + Math.round(E.SG_HOLD[''] * 100) + '%' : '') + ')</span></p>';
  }
  function playing(t, sc) {
    var on = {}, T = sc.teams[t]; if (!sc.live || !T) return 0;
    var E = DP.E, n = 0;
    (T.active || []).forEach(function (id) { var p = E.byId[id]; if (p && p.nt26 && sc.live.left[p.nt26] > 0 && sc.live.left[p.nt26] < 1) n++; });
    void on; return n;
  }

  function lines(t, T, sc) {
    var E = DP.E; if (!T) return '';
    var rows = Object.keys(T.pl || {}).map(function (id) { return [E.byId[id], T.pl[id]]; }).filter(function (x) { return x[0]; });
    var sk = rows.filter(function (x) { return !x[0].G; }).sort(function (x, y) { return (2 * y[1][1] + y[1][2]) - (2 * x[1][1] + x[1][2]) || y[1][4] - x[1][4]; }), gk = rows.filter(function (x) { return x[0].G; });
    var idle = (T.active || []).map(function (id) { return E.byId[id]; }).filter(function (p) { return p && !(T.pl || {})[p.id]; });
    var dot = function (p) { var lf = sc && sc.live && p.nt26 ? sc.live.left[p.nt26] : undefined; return lf > 0 && lf < 1 ? ' <span class="bad" title="Playing right now">●</span>' : ''; };
    return '<h3 class="small">' + U.teamBadge(t) + ' ' + esc(U.teamName(t)) + '</h3><div class="tbl-wrap"><table class="t small"><thead><tr><th>Skater</th><th class="num">GP</th><th class="num">G</th><th class="num">A</th><th class="num">PIM</th><th class="num">SOG</th><th class="num">STP</th><th class="num">Hit</th><th class="num">Blk</th><th class="num">Tk</th><th class="num">Cor*</th></tr></thead><tbody>' +
      sk.map(function (x) { return '<tr><td>' + ui.plink(x[0]) + dot(x[0]) + '</td>' + x[1].map(function (v) { return '<td class="num">' + U.fmt(v, 0) + '</td>'; }).join('') + '</tr>'; }).join('') +
      '</tbody></table></div>' + (gk.length ? '<div class="tbl-wrap"><table class="t small"><thead><tr><th>Goalie</th><th class="num">GP</th><th class="num">W</th><th class="num">GA</th><th class="num">SA</th><th class="num">SHO</th><th class="num">Min</th></tr></thead><tbody>' +
      gk.map(function (x) { return '<tr><td>' + ui.plink(x[0]) + dot(x[0]) + '</td>' + x[1].map(function (v) { return '<td class="num">' + U.fmt(v, 0) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' : '') +
      // (no red dot: when his NHL team is on the ice, he isn't)
      (idle.length ? '<p class="small muted">In the lineup, no NHL game played yet: ' + idle.map(function (p) { return ui.plink(p) + ui.injBadge(p); }).join(', ') + '.</p>' : '');
  }

  // ------------------------------------------------------------ finished weeks
  // a matchup whose official score (Fantrax) differs from the rebuilt category lines: say so, with the closest call
  DP.offNote = function (W, g) {
    if (!g || !g.off || !g.rb) return '';
    var E = DP.E, q = E.offGuess(W, g), a = g.rb.a;
    var nm = function (x) { var cat = E.CATS[x.c]; return '<b>' + esc(cat.l) + '</b>' + (cat.k === 'Cor' && W && W.cor === 'model' ? ' (estimated)' : ''); };
    return '<p class="small callout warn" style="margin:8px 0">Official score (Fantrax): ' + g.sa.W + '-' + g.sa.L + '-' + g.sa.T + ' for ' + esc(U.teamName(g.a)) + '. The rebuilt categories below add up to ' + a.W + '-' + a.L + '-' + a.T + ': ' +
      (q ? 'one went the other way in Fantrax. The ' + (q.list.length > 1 ? 'closest calls here: ' + q.list.map(nm).join(' and ') : 'closest call here: ' + nm(q)) + '.' : 'Fantrax scored ' + (Math.abs(g.sa.W - a.W) + Math.abs(g.sa.L - a.L) + Math.abs(g.sa.T - a.T) > 2 ? 'more than one category' : 'a category') + ' differently (a stat correction or a close call in a category; Cor here is ' + (W && W.cor === 'model' ? 'estimated' : 'counted from the NHL play-by-play, not Fantrax\'s own records') + ').') + '</p>';
  };
  function pastWeek(W, w, me) {
    var E = DP.E;
    if (!W) return '<div class="callout warn">No category totals stored for this week.</div>';
    var corTxt = W.cor === 'model' ? 'Cor is estimated from shot attempts' : 'Cor counted from the NHL play-by-play, not Fantrax\'s own records';
    var h = '<div class="callout small"><b>' + esc(weekLabel(w)) + '</b> (' + esc(dateRange(w.start, w.end)) + ') · <b>final</b>' + (W.final ? '' : ' (stat corrections can still move a number for a day or two)') + '. ' + (W.fx ? 'Scores are Fantrax\'s official ones. The category numbers are rebuilt from the locked lineups and NHL stats (' + corTxt + '), so in a close call they can disagree with Fantrax; those matchups say so.' : 'Rebuilt from the locked lineups and NHL stats (' + corTxt + '), so a near-tie can differ from Fantrax.') + '</div>';
    var games = DP.weekResults(W).slice().sort(function (x, y) { return (y.a === me || y.b === me ? 1 : 0) - (x.a === me || x.b === me ? 1 : 0); });
    if (!games.length) return h + '<p class="muted">' + (w.po ? 'The playoff pairings for this week aren\'t settled here yet.' : 'No head-to-head schedule stored for this week.') + '</p>';
    games.forEach(function (g) {
      var va = W.vec[g.a], vb = W.vec[g.b], key = W.n + ':' + g.a + '|' + g.b, id = 'p' + key.replace(/[^A-Za-z0-9]/g, '_');
      var res = g.sa.W === g.sb.W ? '<span class="u-right badge warn">Tied' + (g.win ? ', ' + esc(U.teamName(g.win)) + ' through' : '') + '</span>' : '<span class="u-right badge good">' + esc(U.teamName(g.sa.W > g.sb.W ? g.a : g.b)) + ' won</span>';
      h += '<div class="u-mb card lv-card' + (g.a === me || g.b === me ? ' mine-card' : '') + '">' + title(g.a, g.b, g.sa.W, g.sb.W, g.sa.T, res) + DP.levelNote(g.win && g.sa.W === g.sb.W ? g.win : null) +
        '<button type="button" class="btn sm ghost lv-tg" data-lvtg aria-expanded="false" aria-label="Categories: ' + esc(U.teamName(g.a) + ' and ' + U.teamName(g.b)) + '">Categories ▾</button><div class="lv-body">' +
        '<div class="tbl-wrap"><table class="t"><thead><tr><th>Cat</th><th class="num">' + U.teamShort(g.a) + '</th><th class="num">' + U.teamShort(g.b) + '</th><th class="num" title="Share of the other ' + U.rule('others') + ' teams this number would have beaten that week">' + U.teamShort(g.a) + ' vs league</th><th class="num">' + U.teamShort(g.b) + ' vs league</th></tr></thead><tbody>' +
        E.CATS.map(function (cat, c) {
          var r = g.r[c];
          return '<tr><td role="rowheader"><b title="' + esc(cat.name) + '">' + esc(cat.l) + '</b></td><td class="num ' + (r === 1 ? 'good' : '') + '">' + (r === 1 ? '<b>' + fmt(c, va[c]) + '</b>' + LEADS : fmt(c, va[c])) + '</td><td class="num ' + (r === -1 ? 'good' : '') + '">' + (r === -1 ? '<b>' + fmt(c, vb[c]) + '</b>' + LEADS : fmt(c, vb[c])) + '</td><td class="num muted">' + U.pct(W.ap[g.a][c]) + '</td><td class="num muted">' + U.pct(W.ap[g.b][c]) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        DP.offNote(W, g) +
        '<p class="small muted">Goalie GP: ' + esc(U.teamName(g.a)) + ' ' + va.ggp + ', ' + esc(U.teamName(g.b)) + ' ' + vb.ggp + ' (minimum ' + E.RULES.goalieMinGP + ').</p><p class="lv-btns"><button class="btn sm ghost" data-lines="' + id + '" data-key="' + esc(key) + '" aria-expanded="' + !!open[key] + '">Player lines</button> <button class="btn sm ghost" data-flowbtn="f' + id + '" aria-expanded="false">' + ui.icon('up') + 'Day by day</button></p>' +
        '<div id="' + id + '" data-week="' + W.n + '" data-a="' + esc(g.a) + '" data-b="' + esc(g.b) + '"' + (open[key] ? '' : ' hidden') + '><p class="small muted">Loading…</p></div>' +
        '<div id="f' + id + '" data-week="' + W.n + '" data-a="' + esc(g.a) + '" data-b="' + esc(g.b) + '" hidden></div></div></div>';
    });
    return h;
  }
  // player lines of a finished week live in data/weeks/wNN.js (loaded on demand)
  DP.weekDetail = DP.weekDetail || {};
  function loadLines(d) {
    var n = +d.dataset.week, fill = function () {
      var W = DP.weekDetail[n];
      d.innerHTML = W && W.teams ? lines(d.dataset.a, W.teams[d.dataset.a]) + lines(d.dataset.b, W.teams[d.dataset.b]) : '<p class="small muted">Player lines for this week aren\'t published.</p>';
      d.removeAttribute('data-week');
    };
    if (DP.weekDetail[n]) return fill();
    if (DP.loadWeek) return DP.loadWeek(n, fill);   // also a week that ended tonight, with no file yet
    var s = document.createElement('script');
    s.src = 'data/weeks/w' + (n < 10 ? '0' : '') + n + '.js';
    s.onload = fill; s.onerror = fill;
    document.head.appendChild(s);
  }
})();
