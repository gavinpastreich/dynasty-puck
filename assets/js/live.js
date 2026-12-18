/* Dynasty Puck HQ - live Fantrax sync.
 * Fantrax's public league API allows cross-origin reads, so every visit pulls the current rosters (for the next
 * lineup lock) and standings straight from Fantrax and applies whatever changed since the nightly build:
 * owners, contracts, salaries, lineup slots, and each team's own cap (traded cap space). Values and sims recompute only
 * when ownership, contracts or a team's cap changed. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, esc = U.esc;
  var FX = DP.league && DP.league.fantrax;
  if (FX && FX.source === 'league-server') FX = null;   // the league lives on the app's league server: nothing to sync from Fantrax
  var BASE = 'https://www.fantrax.com/fxea/general/';
  var SLOT = { ACTIVE: 'A', RESERVE: 'R', MINORS: 'M', INJURED_RESERVE: 'IR' };
  DP.SLOT_NAME = { A: 'Active', R: 'Bench', M: 'Minors', IR: 'IR' };
  var live = DP.live = { state: FX ? 'idle' : 'off', changes: [], unknown: [], standings: null, at: null, period: null };

  function getJSON(ep, ms) {
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 8000);
    return fetch(BASE + ep, { signal: ctl ? ctl.signal : undefined, cache: 'no-store' })
      .then(function (r) { clearTimeout(timer); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      // Fantrax answers a refused request with 200 and {error: {message}} (since Dec 16, 2026: "This API requires an
      // API key"): that's a failure, never an empty league
      .then(function (j) { if (j && j.error) throw new Error((j.error && j.error.message) || 'Fantrax refused the request'); return j; });
  }

  function chip() {
    var b = U.qs('#livebtn'); if (!b) return;
    var st = live.state, t = live.at ? live.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
    var n = live.changes.length;
    b.className = 'livebtn ' + st;
    b.innerHTML = '<span class="dot" aria-hidden="true"></span><span class="lt">' +
      (st === 'ok' ? 'Live' : st === 'loading' ? 'Syncing' : st === 'off' ? 'Nightly' : 'Nightly') + '</span>';
    b.title = st === 'ok' ? 'Rosters, contracts, lineups and standings synced live from Fantrax at ' + t + '. ' +
      (n ? n + ' change' + (n > 1 ? 's' : '') + ' since the nightly build (click for details).' : 'No changes since the nightly build.')
      : st === 'loading' ? 'Syncing with Fantrax…'
      : st === 'fail' ? 'Could not sync with Fantrax' + (live.err ? ' (' + live.err + ')' : '') + '; showing Fantrax data from ' + (U.fxText() || U.builtText()) + '. Click to retry.'
      : 'Live sync is off; showing the nightly build. Click to turn it on.';
  }

  function teamCode(tid, name) {
    if (FX.teamIds && FX.teamIds[tid]) return FX.teamIds[tid];
    var g = DP.meta.gms.find(function (x) { return x.name === name; });
    return g ? g.code : null;
  }

  // apply a getTeamRosters response; returns {changes, slots}
  live.apply = function (ros) {
    // a feed without a whole league in it (an error, an outage, a half answer) changes nothing: otherwise every player
    // missing from it would be dropped (Dec 16, 2026: the key error dropped all 622 rostered players on every visit)
    var n = 0; Object.keys((ros && ros.rosters) || {}).forEach(function (tid) { n += ((ros.rosters[tid] || {}).rosterItems || []).length; });
    if (n < 100) throw new Error('Fantrax sent ' + n + ' rostered players, not a whole league' + (ros && ros.error ? ': ' + (ros.error.message || '') : ''));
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
        if (p.gm !== gm) { changes.push({ p: p, type: p.gm ? 'move' : 'add', from: p.gm, to: gm, ct: ct, sal: sal }); p.gm = gm; p.wv = 0; }
        else if (p.ct !== ct || p.sal !== sal) changes.push({ p: p, type: 'contract', to: gm, ct: ct, sal: sal, was: [p.ct, p.sal] });
        if (p.ct !== ct) p.ct = ct;
        if (p.sal !== sal) {
          p.sal = sal;
          if (p.c && p.c.y && typeof p.c.y[0] === 'number' && ct !== 'MNR') p.c.y[0] = sal / 1e6;
        }
        if (p.fs !== fs) { p.fs = fs; slots++; }
      });
    });
    DP.players.forEach(function (p) {
      if (p.gm && !seen[p.id]) { changes.push({ p: p, type: 'drop', from: p.gm, ct: p.ct, sal: p.sal }); p.gm = null; p.fs = null; }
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

  live.start = function (force) {
    if (!FX || !window.fetch) { live.state = 'off'; chip(); return; }
    if (!force && U.store.get('liveOff', false)) { live.state = 'off'; chip(); return; }
    live.state = 'loading'; chip();
    var E = DP.E, lw = E.lockWeek(), period = lw === null ? E.NW : lw + 1;
    Promise.all([
      getJSON('getTeamRosters?leagueId=' + FX.id + '&period=' + period),
      getJSON('getStandings?leagueId=' + FX.id).catch(function () { return null; })
    ]).then(function (res) {
      var r = live.apply(res[0]);
      live.period = res[0].period || period;
      if (Array.isArray(res[1])) {
        live.standings = res[1].map(function (x) {
          var w = String(x.points || '0-0-0').split('-').map(Number);
          return { t: teamCode(x.teamId, x.teamName), rank: x.rank, W: w[0] || 0, L: w[1] || 0, T: w[2] || 0, gb: x.gamesBack, pct: x.winPercentage };
        }).filter(function (x) { return x.t; });
      }
      live.changes = r.changes; live.unknown = r.unknown; live.at = new Date(); live.state = 'ok';
      var stChanged = live.standings && JSON.stringify(live.standings.map(function (x) { return [x.t, x.W, x.L, x.T]; })) !==
        JSON.stringify((DP.league.standings || []).map(function (x) { return [x.t, x.W, x.L, x.T]; }));
      if (r.changes.length || stChanged) { E.init(); DP._ts = null; DP.simCache = null; }
      chip();
      var route = U.parseHash().route;
      if (r.changes.length || stChanged || (r.slots && /^(home|team|matchup|preview|standings)$/.test(route || 'home'))) {
        if (!document.querySelector('.modal-bg.open') && !(document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))) DP.render();
      }
      if (r.changes.length) U.toast('Fantrax: ' + r.changes.length + ' change' + (r.changes.length > 1 ? 's' : '') + ' since last night applied');
    }).catch(function (e) {
      live.state = 'fail'; live.err = e && e.message; chip();
      if (window.console) console.info('Fantrax live sync unavailable:', e && e.message);
    });
  };

  live.describe = function (c) {
    if (c.type === 'cap') return '<span class="pos">$</span> ' + esc(U.teamName(c.to)) + (c.adj > c.was ? ' took in ' : ' sent ') + U.m(Math.abs(c.adj - c.was), 1) + ' of cap space: its 2026-27 cap is now ' + U.m(c.cap, 1);
    var p = c.p, money = function (s) { return c.ct === 'MNR' ? 'MNR' : c.ct + ' ' + U.m(s / 1e6); };
    if (c.type === 'add') return esc(c.to) + ' added ' + DP.ui.plink(p) + ' (' + money(c.sal) + ')';
    if (c.type === 'drop') return esc(c.from) + ' dropped ' + DP.ui.plink(p);
    if (c.type === 'move') return DP.ui.plink(p) + ': ' + esc(c.from) + ' → ' + esc(c.to);
    return DP.ui.plink(p) + ' (' + esc(c.to) + '): ' + esc(c.was[0]) + ' ' + U.m(c.was[1] / 1e6) + ' → ' + money(c.sal);
  };

  live.panel = function () {
    var h = '<h2>Fantrax live sync</h2>';
    if (live.state === 'ok') {
      h += '<p class="small">Synced ' + esc(live.at.toLocaleString()) + ' (lineups for Fantrax period ' + live.period + '). ' +
        (live.changes.length ? live.changes.length + ' change' + (live.changes.length > 1 ? 's' : '') + ' since the nightly build:' : 'Nothing changed since the nightly build.') + '</p>';
      if (live.changes.length) h += '<ul class="small">' + live.changes.map(function (c) { return '<li>' + live.describe(c) + '</li>'; }).join('') + '</ul>';
      if (live.unknown.length) h += '<p class="small muted">' + live.unknown.length + ' rostered player' + (live.unknown.length > 1 ? 's are' : ' is') + ' new to Fantrax since the nightly build; they appear after the next build.</p>';
    } else if (live.state === 'fail') h += '<p class="small bad">Fantrax could not be reached' + (live.err ? ' (' + esc(live.err) + ')' : '') + '. Showing the rosters and standings Fantrax last sent' + (U.fxText() ? ', on ' + esc(U.fxText()) : '') + '.</p>' +
      (U.fxLag() > 30 ? '<p class="small">Fantrax\'s league API has needed an API key since Dec 16, 2026. The commissioner gets one from the league owner\'s Fantrax account (fantrax.com/developer) and saves it as the GitHub secret <code>FANTRAX_API_KEY</code> (docs/COMMISSIONER.md); the next nightly build then brings everything up to date. A key can\'t go in the site itself (anyone could copy it), so the live sync on this page stays on the nightly data.</p>' : '');
    else if (live.state === 'off') h += '<p class="small">Live sync is off on this device.</p>';
    else h += '<p class="small muted">Syncing…</p>';
    h += '<p><button class="btn sm" data-live="sync">↻ Sync now</button> <button class="btn sm ghost" data-live="toggle">' + (U.store.get('liveOff', false) ? 'Turn live sync on' : 'Turn live sync off') + '</button> <a class="btn sm ghost" href="' + esc(FX.url) + '" target="_blank" rel="noopener">Open Fantrax ↗</a></p>';
    return h;
  };

  if (typeof document !== 'undefined') document.addEventListener('click', function (e) {
    var b = e.target.closest('#livebtn');
    if (b) { DP.ui.modal(live.panel()); return; }
    var a = e.target.closest('[data-live]'); if (!a) return;
    if (a.dataset.live === 'sync') { DP.ui.closeModal(); live.start(true); }
    if (a.dataset.live === 'toggle') { var off = !U.store.get('liveOff', false); U.store.set('liveOff', off); DP.ui.closeModal(); if (!off) live.start(true); else { live.state = 'off'; chip(); } }
  });
  live.chip = chip;
})();
