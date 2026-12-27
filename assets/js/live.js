/* Dynasty Puck HQ - live Fantrax sync.
 * Each visit (and a tab looked at again after half an hour) reads the freshest Fantrax rosters (for the next lineup lock) and standings and applies whatever changed
 * since the nightly build: owners, contracts, salaries, lineup slots, and each team's own cap (traded cap space).
 * Values and sims recompute only when ownership, contracts or a team's cap changed.
 * Fantrax's API needs a key since Dec 16, 2026, and a key in a public page would be anyone's, so the page never calls
 * Fantrax: the live scoreboard job (which holds the key) reads it on game days (every 15 minutes while games are
 * on, every half hour before the first one) and publishes fx.json next to
 * score.json (tools/scoreboard.py fx_refresh, config live.url). No fx.json, or one no newer than the nightly build:
 * the page stays on the nightly data ("nightly"). */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, esc = U.esc;
  var FX = DP.league && DP.league.fantrax;
  if (FX && FX.source === 'league-server') FX = null;   // the league lives on the app's league server: nothing to sync from Fantrax
  var SLOT = { ACTIVE: 'A', RESERVE: 'R', MINORS: 'M', INJURED_RESERVE: 'IR' };
  DP.SLOT_NAME = { A: 'Active', R: 'Bench', M: 'Minors', IR: 'IR' };
  var OLD_MS = 30 * 36e5;   // the same 30 hours after which U.fxStale calls the nightly copy old
  var live = DP.live = { state: FX ? 'idle' : 'off', changes: [], unknown: [], standings: null, at: null, period: null };

  var seenBy = (FX && FX.fetched) || '';   // when Fantrax was last read before the changes that come next: the nightly's own read, then each live one

  // fx.json sits next to score.json on the live-data branch; GitHub serves it through a 5-minute cache, and the job
  // rewrites it at most every 15 minutes, so the cache costs little
  live.url = function (f) {   // (f: another file there, wjc.json in pages-wjcday.js)
    var u = ((DP.meta || {}).live || {}).url || '';
    return /\/score\.json$/.test(u) ? u.replace(/score\.json$/, f || 'fx.json') : null;
  };
  live.file = getFx;
  function getFx(url, ms) {
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 8000);
    return fetch(url + '?t=' + Math.floor(Date.now() / 120000), { signal: ctl ? ctl.signal : undefined, cache: 'no-store' })
      .then(function (r) {
        clearTimeout(timer); if (r.status === 404) return null; if (!r.ok) throw new Error('HTTP ' + r.status);
        timer = setTimeout(function () { if (ctl) ctl.abort(); }, 20000);   // (the file itself can stop halfway too)
        return r.json().then(function (x) { clearTimeout(timer); return x; });
      });
  }

  function chip() {
    var fp = U.qs('#fx-live'); if (fp) fp.innerHTML = live.panel();   // the Data page's copy of the panel follows the state
    var b = U.qs('#livebtn'); if (!b) return;
    var st = live.state, t = live.at ? U.tie(live.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })) : '';
    var n = live.lines().length;
    // Fantrax data days old (no key): the chip shows its date, on a phone too, where the other labels hide (fourth HQ
    // usability test: a bare dot said nothing)
    var old = st !== 'ok' && st !== 'loading' && U.fxStale() && U.fxDate();
    b.className = 'livebtn ' + st + (old ? ' stale' : '');
    var lab = st === 'ok' ? 'Live' : st === 'loading' ? 'Checking' : old ? 'Fantrax ' + U.fxDate().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'Nightly';
    // "Fantrax " hides on a phone, where the full label squeezed the search box to 18px (fifth HQ usability test)
    b.innerHTML = '<span class="dot" aria-hidden="true"></span><span class="lt">' + (old ? '<span class="lt-pre">Fantrax </span>' + esc(lab.replace(/^Fantrax /, '')) : esc(lab)) + '</span>';
    b.setAttribute('aria-label', old ? 'Fantrax data from ' + U.fxText() + ' (details)' : 'Rosters: ' + lab + ' (details)');
    b.title = st === 'ok' ? 'Rosters, contracts, lineups and standings as Fantrax had them at ' + t + '. ' +
      (n ? n + ' change' + (n > 1 ? 's' : '') + ' since the nightly update (click for details).' : 'No changes since the nightly update.')
      : st === 'loading' ? 'Looking for newer rosters…'
      : st === 'fail' ? 'Today\'s newest rosters didn\'t load; you see Fantrax as of ' + (U.fxText() || U.builtText()) + '. Click for details.'
      : st === 'nightly' ? 'Rosters, contracts, lineups and standings as Fantrax had them at ' + (U.fxText() || U.builtText()) + ' (read every night, more often on game days). Click for details.'
      : 'The rosters of the nightly update: this device doesn\'t look for newer ones. Click to change that.';
  }

  function teamCode(tid, name) {
    if (FX.teamIds && FX.teamIds[tid]) return FX.teamIds[tid];
    var g = DP.meta.gms.find(function (x) { return x.name === name; });
    return g ? g.code : null;
  }

  // Dead cap for a contract dropped since the nightly update, by the same rule as the build (cap_penalties): half of every
  // year left, for the team that dropped him. Until then that team read as having all of his salary back
  function owe(p, gm) {
    var a = DP.E && DP.E.deadCap && p.cy ? DP.E.deadCap(p) : [], L = DP.league.penalties = DP.league.penalties || [];
    if (!a.some(function (v) { return v > 0; }) || L.some(function (x) { return x.gm === gm && x.n === p.n; })) return;
    L.push({ gm: gm, n: p.n, amt: a.map(function (v) { return Math.round(v * 1e3) / 1e3; }), src: 'dropped since the nightly update', live: p.id, ct: p.ct, note: p.ct + ' ' + U.sal(p.sal / 1e6) + ' dropped' });
  }
  // back on a team with that same contract (the drop was undone, or a claim took it over): nobody pays
  function forgive(p, ct) { DP.league.penalties = (DP.league.penalties || []).filter(function (x) { return x.live !== p.id || x.ct !== ct; }); }

  // apply a getTeamRosters response; returns {changes, slots}
  live.apply = function (ros) {
    // a feed without a whole league in it (an error, an outage, a half answer) changes nothing: otherwise every player
    // missing from it would be dropped (Dec 16, 2026: the key error dropped all 622 rostered players on every visit)
    var n = 0; Object.keys((ros && ros.rosters) || {}).forEach(function (tid) { n += ((ros.rosters[tid] || {}).rosterItems || []).length; });
    if (n < 100) throw new Error('Fantrax sent ' + n + ' rostered players, not a whole league' + (ros && ros.error ? ': ' + (ros.error.message || '') : ''));
    // the same for one team left out: its whole roster would show as dropped
    var got = {}; Object.keys(ros.rosters).forEach(function (tid) { var t = ros.rosters[tid] || {}, gm = (t.rosterItems || []).length ? teamCode(tid, t.teamName) : null; if (gm) got[gm] = 1; });
    var gone = DP.meta.gms.filter(function (g) { return !got[g.code]; });
    if (gone.length) throw new Error('Fantrax sent no roster for ' + gone.map(function (g) { return g.name; }).join(', '));
    var byId = {}; DP.players.forEach(function (p) { byId[p.id] = p; });
    var seen = {}, changes = [], slots = 0, unknown = [];
    Object.keys(ros.rosters || {}).forEach(function (tid) {
      var t = ros.rosters[tid], gm = teamCode(tid, t.teamName);
      if (!gm) return;
      (t.rosterItems || []).forEach(function (it) {
        var id = '*' + it.id + '*', p = byId[id];
        if (!p) { unknown.push({ id: it.id, gm: gm }); return; }
        seen[id] = 1;
        var ct = (it.contract && it.contract.name) || p.ct, sal = Math.round(+it.salary || 0), fs = SLOT[it.status] || it.status;
        var fa = ct === 'FA' && p.ct !== 'FA';   // dropped and picked up as a free agent (or by his own team): the old deal is over
        if (fa && p.gm) owe(p, p.gm); else if (p.gm !== gm || p.ct !== ct) forgive(p, ct);
        if (p.gm !== gm) { changes.push({ p: p, type: p.gm ? 'move' : 'add', from: p.gm, to: gm, ct: ct, sal: sal }); p.gm = gm; p.wv = 0; }
        else if (p.ct !== ct || p.sal !== sal) changes.push({ p: p, type: 'contract', to: gm, ct: ct, sal: sal, was: [p.ct, p.sal] });
        if (p.ct !== ct) p.ct = ct;
        if (fa) p.c = { y: [sal / 1e6, 'UFA', null, null, null, null, null], signed: DP.E ? DP.E.Y0 : null, term: 1, src: 'fantrax' };
        if (p.sal !== sal) {
          p.sal = sal;
          if (p.c && p.c.y && typeof p.c.y[0] === 'number' && ct !== 'MNR') p.c.y[0] = sal / 1e6;
        }
        if (p.fs !== fs) { p.fs = fs; slots++; }
      });
    });
    DP.players.forEach(function (p) {
      if (p.gm && !seen[p.id]) { changes.push({ p: p, type: 'drop', from: p.gm, ct: p.ct, sal: p.sal }); owe(p, p.gm); p.gm = null; p.fs = null; }
    });
    live.caps(ros, changes);
    return { changes: changes, slots: slots, unknown: unknown };
  };

  // Traded cap space: Fantrax reports each team's own salary cap. A team above or below the league's figure (the one
  // most teams have) took in or sent cap in a trade; apply it now rather than waiting for the nightly build.
  live.caps = function (ros, changes) {
    var caps = {}, vals = [];
    Object.keys(ros.rosters || {}).forEach(function (tid) {
      var t = ros.rosters[tid], gm = teamCode(tid, t.teamName);
      if (gm && +t.salaryCap > 0) { caps[gm] = +t.salaryCap; vals.push(+t.salaryCap); }
    });
    if (vals.length < DP.meta.gms.length) return; // no caps in the response (or a team missing): keep the build's figures
    var mean = vals.reduce(function (a, b) { return a + b; }, 0) / vals.length, count = {}, base = vals[0];
    vals.forEach(function (v) { count[v] = (count[v] || 0) + 1; });
    vals.forEach(function (v) { if (count[v] > count[base] || (count[v] === count[base] && Math.abs(v - mean) < Math.abs(base - mean))) base = v; });
    var old = DP.league.capAdj || {}, next = {};
    Object.keys(caps).forEach(function (gm) {
      var a = Math.round((caps[gm] - base) / 1e3) / 1e3, was = (old[gm] || [])[0] || 0;
      if (Math.abs(a - was) > 0.0005) changes.push({ type: 'cap', to: gm, adj: a, was: was, cap: caps[gm] / 1e6 });
      if (a) next[gm] = [a].concat((old[gm] || [0]).slice(1));
    });
    DP.league.capAdj = next;
  };

  // Traded picks: fx.picks = the rounds Fantrax listed whole and the picks in them another team owns now (tools/scoreboard.py,
  // fx_picks). Every other pick of those rounds is with its first owner; rounds it doesn't list stay as the build has them
  live.picks = function (fx, changes) {
    var P = fx && fx.picks, now = {}; if (!P || !Array.isArray(P.rounds) || !Array.isArray(P.moved)) return;
    P.moved.forEach(function (m) { var o = teamCode(m[2]), w = teamCode(m[3]); if (o && w) now[m[0] + '-' + m[1] + '-' + o] = w; });
    (DP.league.picks || []).forEach(function (pk) {
      if (P.rounds.indexOf(pk.year + '-' + pk.round) < 0) return;
      var w = now[pk.year + '-' + pk.round + '-' + pk.orig] || pk.orig;
      if (w !== pk.owner) { changes.push({ type: 'pick', pk: pk, from: pk.owner, to: w }); pk.owner = w; }
    });
  };

  live.start = function (force) {
    if (!FX || !window.fetch) { live.state = 'off'; chip(); return; }
    if (!force && U.store.get('liveOff', false)) { live.state = 'off'; chip(); return; }
    var url = live.url();
    if (!url) { live.state = 'nightly'; live.why = 'off'; chip(); return; }
    // the nightly build hasn't read Fantrax with a key yet, so the live job (same key) has published nothing: no
    // request that can only answer 404 (a console error on every visit)
    if (!FX.keyed) { live.state = 'nightly'; live.why = 'nokey'; chip(); return; }
    var had = live.state === 'ok', run = live.run = (live.run || 0) + 1;   // had: newer rosters read earlier on this visit
    live.asked = Date.now(); if (!had || force) { live.state = 'loading'; chip(); }
    var stay = function (why) { if (had) live.state = 'ok'; else { live.state = 'nightly'; live.why = why; } chip(); };   // (nothing to use this time: what was read before is still on the page)
    var E = DP.E, lw = E.lockWeek(), period = lw === null ? E.NW : lw + 1;
    getFx(url).then(function (fx) {
      if (run !== live.run) return;   // asked again, or switched off meanwhile
      // nothing published (no Fantrax key yet), nothing newer than the nightly build, or rosters for a lock that has
      // passed since (the job catches up within half an hour on a game day): stay on the nightly data
      var at = fx && Date.parse(fx.at), built = Date.parse(FX.fetched || '') || 0;
      live.fxAt = at ? new Date(at) : null;
      if (!fx || !fx.rosters || !at) return stay('none');
      if (at <= built || (had && at <= +live.at)) return stay('older');
      if (fx.period && +fx.period !== period) return stay('period');
      var st0 = live.standings || DP.league.standings || [];
      var res = [fx, fx.standings];
      var r = live.apply(res[0]);
      if (!(fx.picksAt && !(Date.parse(fx.picksAt) > built))) live.picks(fx, r.changes);   // (carried over from an earlier read, like the standings below: only when newer than the build's)
      live.period = res[0].period || period;
      // standings carried over from an earlier read (the job's last standings call failed): only when newer than the build's
      if (Array.isArray(res[1]) && !(fx.standingsAt && !(Date.parse(fx.standingsAt) > built))) {
        live.standings = res[1].map(function (x) {
          var w = String(x.points || '0-0-0').split('-').map(Number);
          return { t: teamCode(x.teamId, x.teamName), rank: x.rank, W: w[0] || 0, L: w[1] || 0, T: w[2] || 0, gb: x.gamesBack, pct: x.winPercentage };
        }).filter(function (x) { return x.t; });
      }
      r.changes.forEach(function (c) { c.prev = seenBy; c.seen = new Date(at).toISOString(); }); seenBy = new Date(at).toISOString();   // (made some time between the two reads, as in the nightly log)
      live.changes = live.changes.concat(r.changes); live.unknown = r.unknown; live.at = new Date(at); live.state = 'ok';
      // the last read is days old (a key that expired, a job that stopped) and still the newest there is: use it, but
      // show its date like any other old Fantrax copy instead of "Live"
      if (Date.now() - at > OLD_MS) { FX.fetched = fx.at; live.state = 'nightly'; live.why = 'stale'; }
      var stChanged = live.standings && JSON.stringify(live.standings.map(function (x) { return [x.t, x.W, x.L, x.T]; })) !==
        JSON.stringify(st0.map(function (x) { return [x.t, x.W, x.L, x.T]; }));
      if (r.changes.length) live.log();
      if (r.changes.length || stChanged) E.init();
      if (r.changes.length || stChanged || r.slots) DP._ts = null;   // (a player on or off IR changes a team's cap space without a change of roster: DP.teamSummary)
      chip();
      var route = U.parseHash().route;
      if (r.changes.length || stChanged || (r.slots && /^(home|team|matchup|preview|standings|cap|deadline|commish|injuries|prospects)$/.test(route || 'home'))) {
        // the auction room runs on its own server: drawing the page again would only empty a sign-in or setup form being
        // filled in (the CI's manager check met the sign-in form gone for a moment, Dec 23, 2026)
        if (/^auction-/.test(route)) { if (DP.AU && DP.AU.fresh) DP.AU.fresh(); }
        else if (route === 'draft-room') { /* the same: its list is its own, and the setup form may be half filled in */ }
        else { var box = U.page; DP.getSim(function () { if (U.page === box) DP.renderSoon(); }); }   // the season simulated with the new rosters first, in slices (a page that needs it would do it in one piece); not under a dialog or while something is typed: right after. A page opened meanwhile has them already
      }
      var told = r.changes.length && live.lines().length;   // (a trade is one change, not one for every player in it)
      if (told) U.toast('Fantrax: ' + told + ' change' + (told > 1 ? 's' : '') + ' since the nightly update');
    }).catch(function (e) {
      if (run !== live.run) return; live.asked = Date.now() - live.every + 12e4;   // (again in two minutes, not in half an hour)
      if (had) { live.state = 'ok'; chip(); if (force) U.toast('Newer rosters couldn\'t be read just now.'); return; }
      live.state = 'fail'; live.err = e && e.message; chip();
      if (window.console) console.info('Latest Fantrax rosters unavailable:', e && e.message);
    });
  };

  // A tab left open: they are read again when somebody looks at it after half an hour. Not in the auction and draft rooms, which have a server of their own
  live.every = 18e5;
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', function () {
    if (!document.hidden && live.asked && Date.now() - live.asked >= live.every && navigator.onLine !== false && !/^(auction-|draft-room)/.test(U.parseHash().route || '')) live.start();
  });

  live.describe = function (c) {
    if (c.type === 'cap' && c.of) return '<span class="pos">$</span> ' + U.m(c.amt, 1) + ' of cap space: ' + esc(U.teamName(c.from)) + ' → ' + esc(U.teamName(c.to));
    if (c.type === 'cap') return '<span class="pos">$</span> ' + esc(U.teamName(c.to)) + (c.adj > c.was ? ' took in ' : ' sent ') + U.m(Math.abs(c.adj - c.was), 1) + ' of cap space: its ' + DP.sy(0) + ' cap is now ' + U.m(c.cap, 1);
    if (c.type === 'pick') return esc(DP.E.pickLabel(c.pk)) + ': ' + esc(U.teamName(c.from)) + ' → ' + esc(U.teamName(c.to));
    var p = c.p, money = function (s) { return c.ct === 'MNR' ? 'MNR' : c.ct + ' ' + U.m(s / 1e6); };
    if (c.type === 'add') return esc(U.teamName(c.to)) + ' added ' + DP.ui.plink(p) + ' (' + money(c.sal) + ')';
    if (c.type === 'drop') return esc(U.teamName(c.from)) + ' dropped ' + DP.ui.plink(p);
    if (c.type === 'move') return DP.ui.plink(p) + ': ' + esc(U.teamName(c.from)) + ' → ' + esc(U.teamName(c.to));
    return DP.ui.plink(p) + ' (' + esc(U.teamName(c.to)) + '): ' + esc(c.was[0]) + ' ' + U.m(c.was[1] / 1e6) + ' → ' + money(c.sal);
  };

  // the changes, a trade as one ("A got X, Y; B got Z") and not one for every player in it: [{ L: its changes, tr: the trade, null for
  // a change on its own }]. Assets going both ways between two teams are a trade; so are the ones left over among teams that each gave
  // and got something (three teams)
  live.group = function () {
    var C = live.changes || [], caps = capMoves(C), told = [], out = [];
    var mv = C.filter(function (c) { return c.type === 'move' || c.type === 'pick'; }).concat(caps), of = function (c) { return caps.filter(function (x) { return x.of.indexOf(c) >= 0; })[0] || c; };
    var trade = function (L) {
      return { teams: U.uniq(L.map(function (c) { return c.from; }).concat(L.map(function (c) { return c.to; }))).sort(), moves: L.map(function (c) {
        return c.type === 'cap' ? { kind: 'cap', amt: c.amt, label: 'Cap space', from: c.from, to: c.to } : c.pk ? { kind: 'pick', year: c.pk.year, round: c.pk.round, orig: c.pk.orig, label: c.pk.year + ' R' + c.pk.round + ' (' + c.pk.orig + ')', from: c.from, to: c.to }
          : { kind: 'player', id: c.p.id, label: c.p.n, from: c.from, to: c.to };
      }) };
    };
    var pair = function (c) { var L = mv.filter(function (x) { return (x.from === c.from && x.to === c.to) || (x.from === c.to && x.to === c.from); }); return L.some(function (x) { return x.from === c.to; }) ? L : null; };
    var rest = mv.filter(function (c) { return !pair(c); });
    var ring = function (c) {
      var L = [c], T = [c.from, c.to], n = 0; while (n !== L.length) { n = L.length; rest.forEach(function (x) { if (L.indexOf(x) < 0 && (T.indexOf(x.from) >= 0 || T.indexOf(x.to) >= 0)) { L.push(x); T.push(x.from, x.to); } }); }
      return L.length > 2 && T.every(function (t) { return L.some(function (x) { return x.from === t; }) && L.some(function (x) { return x.to === t; }); }) ? L : null;
    };
    C.forEach(function (c0) {
      var c = of(c0); if (told.indexOf(c) >= 0) return;
      var L = mv.indexOf(c) >= 0 ? pair(c) || ring(c) : null;
      if (L) told = told.concat(L); else told.push(c);
      out.push({ L: L || [c], tr: L ? trade(L) : null });
    });
    return out;
  };
  // cap space that changed hands: a team up by just as much as one other team is down (Fantrax gives every team's cap, not who sent it)
  function capMoves(C) {
    var L = C.filter(function (c) { return c.type === 'cap'; }), by = function (d) { return L.filter(function (b) { return Math.abs(b.adj - b.was - d) < 0.0005; }); };
    return L.filter(function (a) { var d = a.adj - a.was; return d > 0 && by(d).length === 1 && by(-d).length === 1; }).map(function (a) {
      var d = a.adj - a.was, b = by(-d)[0]; return { type: 'cap', from: b.to, to: a.to, amt: Math.round(d * 1e3) / 1e3, prev: a.prev, seen: a.seen, of: [a, b] };
    });
  }
  live.lines = function () {
    return live.group().map(function (x) { return x.tr && DP.tradeGot ? DP.tradeGot(x.tr, function (t) { return esc(U.teamName(t)); }) : x.L.map(live.describe).join('; '); });
  };

  // the changes as the log will have them after the next nightly build (add_logged_trades in tools/build_data.py), marked `live`: trades in
  // DP.league.trades, the rest in DP.league.moves too. The League Feed, Past trades with what each side is worth, a player's own page and
  // "since your last visit" know of a trade once Fantrax has it, not the morning after (2026-12-24: Hagel for Iginla, seen 09:28 UTC)
  live.log = function () {
    var L = DP.league, T = [], M = [], span = function (l) { var s = l.map(function (c) { return c.seen; }).sort(), p = l.map(function (c) { return c.prev; }).sort(); return { prev: p[0], seen: s[s.length - 1] }; };
    live.group().forEach(function (x) {
      if (x.tr) { var w = span(x.L), d = w.seen.slice(0, 10); T.push(Object.assign({ date: d, period: 0, obj: 0, season: DP.meta.season, src: 'Fantrax, since the nightly update', live: 1 }, w, x.tr)); }
      x.L.forEach(function (c) {
        var m = { d: c.seen.slice(0, 10), type: c.type, prev: c.prev, seen: c.seen, live: 1 };
        if (c.type === 'cap') Object.assign(m, c.of ? { from: c.from, to: c.to, amt: Math.round(c.amt * 1e6) } : c.adj > c.was ? { to: c.to, amt: Math.round((c.adj - c.was) * 1e6) } : { from: c.to, amt: Math.round((c.was - c.adj) * 1e6) });
        else if (c.type === 'pick') Object.assign(m, { from: c.from, to: c.to, year: c.pk.year, round: c.pk.round, orig: c.pk.orig, id: 'pick-' + c.pk.year + '-' + c.pk.round + '-' + c.pk.orig, n: c.pk.year + ' R' + c.pk.round + ' (' + c.pk.orig + ')' });
        else { Object.assign(m, { id: c.p.id, n: c.p.n, to: c.to, ct: c.ct, sal: c.sal }); if (c.from) m.from = c.from; if (c.was) m.was = c.was; }
        M.push(m);
      });
    });
    var old = function (x) { return !x.live; };
    L.trades = T.concat((L.trades || []).filter(old)); L.moves = (L.moves || []).filter(old).concat(M);
    // when this device first had each of them: the next nightly build has the same moves with a later time, and "since your last visit"
    // told a daily visitor every trade and pickup twice
    var K = told0(), now = Date.now(), O = {};
    Object.keys(K).forEach(function (k) { if (now - K[k] < 5 * 864e5) O[k] = K[k]; });
    L.trades.concat(L.moves).forEach(function (x) { if (x.live && !O[toldKey(x)]) O[toldKey(x)] = now; });
    U.store.set('liveTold', O);
  };
  function told0() { var K = U.store.get('liveTold', null), O = {}; if (K && typeof K === 'object') Object.keys(K).forEach(function (k) { if (typeof K[k] === 'number') O[k] = K[k]; }); return O; }
  function toldKey(x) {
    return x.teams ? ['trade', x.teams.slice().sort().join(), (x.moves || []).map(function (m) { return m.kind === 'player' ? String(m.id).replace(/\*/g, '') : m.kind === 'pick' ? m.year + '-' + m.round + '-' + m.orig : ''; }).filter(Boolean).sort().join()].join('|')
      : [x.type, String((x.type === 'cap' ? x.amt : x.id) || '').replace(/\*/g, ''), x.from || '', x.to || ''].join('|');
  }
  live.toldAt = function (x) { return told0()[toldKey(x)] || null; };

  // how long ago Fantrax was last read, from now (not from the build: Tue to Fri is 3 days, not "2 days")
  live.ago = function () {
    var d = U.fxDate(); if (!d) return '';
    var h = (DP.E && DP.E.now ? DP.E.now() : new Date()) - d; h /= 36e5;
    return h < 36 ? Math.max(1, Math.round(h)) + ' hours' : Math.round(h / 24) + ' days';
  };
  // what old Fantrax data means for a manager using the site (fourth HQ usability test: the notes spoke to the commissioner)
  live.meaning = function () {
    var d = esc(U.fxText());
    return '<p class="small" style="margin-bottom:4px"><b>What this means for you</b> (Fantrax last read ' + esc(live.ago()) + ' ago, ' + d + '):</p><ul class="small" style="margin-top:0">' +
      '<li>Rosters, lineups, contracts, cap space and the standings miss every move since then: check Fantrax itself for those.</li>' +
      '<li>A free agent picked up since then can still show as available here, and a player dropped since still shows on his old team.</li>' +
      '<li>Lineup advice and matchup odds use the rosters and lineups as of then; the live scoreboard scores the last lineups Fantrax showed (marked as an estimate once a newer week has locked).</li>' +
      '<li>NHL stats, games, injuries, line changes and the projections are current.</li></ul>';
  };
  live.panel = function () {
    var h = '<h2>How fresh are the rosters?</h2>';
    if (!FX) return h + '<p class="small">' + ((((DP.league || {}).fantrax) || {}).source === 'league-server' ? 'The league lives on the league server, so nothing comes from Fantrax.' : 'No Fantrax league is set up.') + '</p>';
    if (live.state === 'ok') {
      h += '<p class="small">Rosters, lineups and standings as Fantrax had them at <b>' + esc(U.leagueTime(live.at, { month: 'short', day: 'numeric' })) + '</b> (lineups for week ' + live.period + '). On game days they are read again every half hour, and every 15 minutes while games are on. ' +
        (live.changes.length ? live.lines().length + ' change' + (live.lines().length > 1 ? 's' : '') + ' since the nightly update:' : 'Nothing changed since the nightly update.') + '</p>';
      if (live.changes.length) h += '<ul class="small">' + live.lines().map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>';
      if (live.unknown.length) h += '<p class="small muted">' + live.unknown.length + ' rostered player' + (live.unknown.length > 1 ? 's are' : ' is') + ' new to Fantrax since the nightly update; they appear here after the next one.</p>';
    } else if (live.state === 'fail' || live.state === 'nightly') {
      h += live.state === 'fail' ? '<p class="small"' + (live.err ? ' title="' + esc(live.err) + '"' : '') + '><span class="bad">Today\'s newest rosters didn\'t load (no signal?).</span> You see the ones from ' + (U.fxText() ? '<b>' + esc(U.fxText()) + '</b>' : 'the nightly update') + '. "Check again" tries once more.</p>'
        : '<p class="small">Rosters, lineups and standings as Fantrax had them at <b>' + (U.fxText() ? esc(U.fxText()) : 'the nightly update') + '</b>. ' +
          (live.why === 'nokey' ? 'Newer ones during the day come once the commissioner has put the league\'s Fantrax key in place (below).' : live.why === 'stale' ? 'Nothing newer has come in since then.' : live.why === 'older' ? 'Fantrax is read every night, and on game days again every half hour (every 15 minutes while games are on).' : live.why === 'period' ? 'The new week\'s lineups come with the next read, within half an hour on a game day.' : 'They are read every night, and more often on game days.') + '</p>';
      if (U.fxStale()) h += live.meaning();
      h += '<details class="fine"' + (U.fxLag() > 30 ? ' open' : '') + '><summary>For the commissioner</summary><div class="small">Your visit never asks Fantrax anything: that needs the league\'s key, and a key on a public page would be everybody\'s. The key is saved on GitHub (the secret <code>FANTRAX_API_KEY</code>); the nightly update and the live scoreboard\'s job read Fantrax with it and publish what the site shows.' + (U.fxLag() > 30 ? ' The last Fantrax read is ' + esc(live.ago()) + ' old, so the key is probably missing or refused (steps in <a href="https://github.com/gavinpastreich/dynasty-puck/blob/main/docs/COMMISSIONER.md" target="_blank" rel="noopener">docs/COMMISSIONER.md</a>).' : '') + '</div></details>';
    }
    else if (live.state === 'off') h += '<p class="small">This device shows the rosters of the nightly update and doesn\'t look for newer ones during the day.</p>';
    else h += '<p class="small muted">Checking…</p>';
    h += '<p><button class="btn sm" data-live="sync">Check again</button> <button class="btn sm ghost" data-live="toggle">' + (U.store.get('liveOff', false) ? 'Look for newer rosters during the day' : 'Only use the nightly update') + '</button> <a class="btn sm ghost" href="' + esc(FX.url) + '" target="_blank" rel="noopener">Open Fantrax ↗</a></p>';
    return h;
  };

  // the panel closes by a step back in the browser's history, and Safari drops a reload asked for while that is under way: first
  // the step, then the reload (with no step to wait for, a moment later)
  function reload() {
    var t, go = function () { window.removeEventListener('popstate', go); clearTimeout(t); setTimeout(function () { location.reload(); }, 0); };
    window.addEventListener('popstate', go); t = setTimeout(go, 500);
  }
  if (typeof document !== 'undefined') document.addEventListener('click', function (e) {
    var b = e.target.closest('#livebtn');
    if (b) { DP.ui.modal(live.panel()); return; }
    var a = e.target.closest('[data-live]'); if (!a) return;
    if (a.dataset.live === 'sync') { DP.ui.closeModal(); live.start(true); }
    if (a.dataset.live === 'toggle') { var off = !U.store.get('liveOff', false); U.store.set('liveOff', off); DP.ui.closeModal(); if (!off) live.start(true); else { live.run = (live.run || 0) + 1; live.state = 'off'; chip(); if ((live.changes || []).length) reload(); } }   // (off: back to the nightly's rosters)
  });
  live.chip = chip;
})();
