/* Dynasty Puck HQ - "Potential fantasy app replacement": the shared league.
 * Connected to a league server (tools/app-server/server.js), the app stops being a sandbox on one device: every save is
 * sent to the server as a short list of changes (fx-sync.js), other managers' changes arrive live and redraw the page,
 * and a move that collides with someone else's (two claims on the same player, two bids on the same lot at once) is
 * refused for the second team with a message, never silently lost. Each manager joins with their team's code and acts
 * only as that team; the AI managers are off (every team is a person). The Shared league page (#/app-net) sets it up.
 * Kept on this device only: the watch list, which notifications you have seen, and the cache of the league. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, FX = DP.FX, SY = DP.FXSYNC;
  // what a server sends is drawn as text: numbers as numbers, links only to https (ntfy's app, a server on this computer)
  var num = function (x) { return +x || 0; };
  var href = function (u) { u = String(u || ''); return /^(https:|ntfy:)/i.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(u) ? u : '#'; };
  DP.pages = DP.pages || {};
  var CFG = 'fxnet';
  var NEWCODES = 'fxnet-newcodes';   // sessionStorage: the codes from "Start the league over", until the commissioner hides them
  var PERSONAL = { n: 1, watch: 1, seen: 1, msgN: 1 };
  var N = FX.net = { on: false, v: 0, synced: null, inflight: false, queued: false, buf: [], online: {}, status: 'off', err: '', changes: 0 };
  var cfg = U.store.get(CFG, null);
  var strip = function (d) { var o = {}; Object.keys(d || {}).forEach(function (k) { if (!PERSONAL[k]) o[k] = d[k]; }); return o; };
  var hash = function (s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
  var base = function () { return ((cfg && cfg.url) || '').replace(/\/+$/, ''); };
  function req(method, path, body, url) {
    // a signed-out device doesn't keep asking its server for what needs a sign-in (the cards, alerts, messages): the
    // answer would be 401 each time (twelfth usability test counted 16). Joining again reloads the page.
    if (method === 'GET' && url === undefined && N.status === 'signed out' && path !== '/api/status') return Promise.resolve({ s: 401, b: { error: 'This device is signed out: join again' } });
    var h = { 'Content-Type': 'application/json' };
    if (cfg && cfg.token) h.Authorization = 'Bearer ' + cfg.token;
    return fetch((url !== undefined ? url : base()) + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
      .then(function (r) { return r.json().then(function (j) { return { s: r.status, b: j }; }, function () { return { s: r.status, b: null }; }); });
  }
  FX.netReq = req;
  // the Shared league page's own requests: no connection is an answer like any other (status 0), not an error
  var reqp = function (m, p, b, u) { return req(m, p, b, u).catch(function () { return { s: 0, b: null }; }); };
  FX.netCfg = function () { return cfg; };

  // ------------------------------------------------------------------ drawing the page again after someone else's move
  var drawT = null, held = false;
  function busy() {
    var a = document.activeElement, m = U.qs('#main');
    if (U.qs('#modal-bg.open, #picker-bg.open')) return true;   // a dialog is up (both are always in the page, shown with .open)
    return !!(a && m && m.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox' && a.type !== 'radio');
  }
  function redraw() {
    clearTimeout(drawT);
    drawT = setTimeout(function () {
      var r = U.parseHash().route || '';
      paintStatus();
      if (FX.checkAlerts) { try { FX.checkAlerts(); } catch (e) { /* never break the sync */ } }
      if (r === 'app-msgs') return;   // the messages page doesn't hang on the league (and a half-typed message stays)
      if (!/^app/.test(r) || r === 'app-net') { if (r === 'app-net') DP.render(); return; }
      // the rooms repaint their own parts (the league as a whole was replaced after a resync: draw the page again)
      if (FX.repaint && !N.whole && (r === 'app-auction' || r === 'app-draft')) { FX.repaint(); return; }
      if (busy()) {
        held = true; paintStatus();
        // on the message board, say that new posts are waiting (they show once you leave the box, or with the button)
        var bd = U.qs('#fxboard'); if (bd && !U.qs('#fxheld', bd)) (U.qs('h2', bd) || bd).insertAdjacentHTML(U.qs('h2', bd) ? 'afterend' : 'afterbegin', '<p id="fxheld" class="callout small" role="status">New posts or moves came in while you were typing. <button class="btn sm" type="button" id="fxheld-go">Show them</button> <span class="faint">(what you typed stays)</span></p>');
        return;
      }
      held = false; N.whole = false; again();
    }, 120);
  }
  document.addEventListener('click', function (e) { if (e.target && e.target.id === 'fxheld-go') { held = false; N.whole = false; again(); } });
  // drawing the page again keeps what the manager had typed and not sent (a half-written post, a reply, an offer
  // message): someone else's move shouldn't wipe it
  function again() {
    var keep = {};
    U.qsa('#main input[id], #main textarea[id]').forEach(function (x) { if (/^(checkbox|radio|hidden|password|file|submit|button|range)$/.test(x.type)) return; if (x.value && x.value !== x.defaultValue) keep[x.id] = x.value; });
    DP.render();
    Object.keys(keep).forEach(function (id) { var x = document.getElementById(id); if (!x || x.value === keep[id] || (x.value && x.value !== x.defaultValue)) return; x.value = keep[id]; var f = x.closest('form[hidden]'); if (f) f.hidden = false; });
  }
  document.addEventListener('focusout', function () { if (held) setTimeout(function () { if (held && !busy()) { held = false; again(); } }, 200); }, true);

  // ------------------------------------------------------------------ taking the server's league
  function adopt(doc, v) {
    var cur = FX.st(), keep = {};
    Object.keys(PERSONAL).forEach(function (k) { if (cur && cur[k] !== undefined) keep[k] = cur[k]; });
    var s = FX._set(Object.assign(doc, keep));
    N.synced = SY.clone(strip(s)); N.v = v; N.buf = [];
  }
  function resync(extra) {
    var t0 = Date.now(); N.syncing = true;   // no sends until the fresh league is in
    return req('GET', '/api/doc').then(function (r) {
      N.syncing = false;
      if (r.s !== 200) {
        N.status = r.s === 401 ? 'signed out' : 'error'; N.err = (r.b && r.b.error) || 'HTTP ' + r.s;
        // signed out before the league came in: what this device shows now is what a move is taken back to
        if (r.s === 401 && !N.synced && FX.st()) N.synced = SY.clone(strip(FX.st()));
        paintStatus(); return;
      }
      if (r.b.now) N.skew = Math.round(r.b.now - (t0 + Date.now()) / 2);   // the server's clock, for the auction and draft clocks
      N.srvClock = r.b.clock === 'server';   // the server runs the league clock: this app doesn't (FX.clockHere)
      // who this device is comes from the server (its key), never from what this browser stored: a flag changed in the
      // browser can't make a manager the commissioner (and the server checks every change anyway)
      if (r.b.me) { var cm0 = N.commish; N.team = r.b.me.team; N.commish = !!r.b.me.commish; if (cfg && (cfg.commish !== N.commish || cfg.team !== N.team)) { cfg.commish = N.commish; cfg.team = N.team; U.store.set(CFG, cfg); } if (cm0 !== N.commish) N.whole = true; }
      // moves made on this device while it couldn't reach the server (opened offline, or the connection dropped): kept,
      // and sent now on top of the league as it stands (the server checks them like any other move)
      var off = offline();
      adopt(r.b.doc, r.b.v); N.status = 'live';
      var more = (extra || []).concat(off);
      if (more.length) { SY.apply(FX.st(), more); if (off.length) { N.loud = true; U.toast('Back online: sending the move' + (off.length > 1 ? 's' : '') + ' you made offline', 4000); } FX._quiet = !off.length; FX.save(); FX._quiet = false; }
      N.whole = true; redraw(); syncWatch();
      if (!es || es.readyState === 2) listen();
      if (N.queued) { N.queued = false; flush(); }
    }, function () { N.syncing = false; N.status = 'offline'; paintStatus(); setTimeout(function () { resync(extra); }, 4000); });
  }
  // ------------------------------------------------------------------ the watch list, shared by the team's devices
  // The server keeps each team's list (only that team's devices see it) so its alerts can say when a watched player is
  // dropped. The first time a device connects as a team, its own stars join the team's list; after that the server's list
  // is the one (a star or unstar on any device is sent at once; one that couldn't be sent is merged at the next connection).
  var WSYNC = function () { return (FX.netKey || 'fxnet') + '_wsync_' + (N.team || ''); };
  function syncWatch() {
    if (!N.on || !N.team) return;
    req('GET', '/api/watch').then(function (r) {
      var s = FX.st(); if (r.s !== 200 || !r.b || !Array.isArray(r.b.ids) || !s) return;
      var srv = {}, mine = s.watch || {}, add = [];
      r.b.ids.forEach(function (id) { srv[id] = 1; });
      if (!U.store.get(WSYNC(), false)) Object.keys(mine).forEach(function (id) { if (!srv[id]) { add.push(id); srv[id] = 1; } });
      if (add.length) req('POST', '/api/watch', { add: add }).then(function (x) { if (x.s === 200) U.store.set(WSYNC(), true); }, function () {});
      else U.store.set(WSYNC(), true);
      if (Object.keys(srv).sort().join() !== Object.keys(mine).sort().join()) { s.watch = srv; FX.saveQuiet(); redraw(); }
    }, function () {});
  }
  FX.netWatch = function (id, on) {
    if (!N.on || !N.team) return;
    var miss = function () { U.store.set(WSYNC(), false); };
    req('POST', '/api/watch', on ? { add: [id] } : { del: [id] }).then(function (x) { if (x.s !== 200) miss(); }, miss);
  };
  // ------------------------------------------------------------------ moves made offline
  // N.cache0: the league as this device last had it, before any move made since without the server. Unsent changes
  // are also kept in this browser (UNSENT), so closing the app offline doesn't lose them either.
  var UNSENT = function () { return (FX.netKey || 'fxnet') + '_unsent'; };
  function offline() {
    var out = [], un = U.store.get(UNSENT(), null);
    if (un && Array.isArray(un.ops)) out = out.concat(un.ops.filter(SY.okOp));
    if (N.cache0) { out = out.concat(SY.diff(N.cache0, strip(FX.st()))); N.cache0 = null; }
    U.store.del(UNSENT());
    return out;
  }
  function keepUnsent() {
    var base = N.synced || N.cache0; if (!base) return;
    var ops = SY.diff(base, strip(FX.st())); if (!ops.length) return;
    if (!N.synced) return;   // opened offline: N.cache0 holds them until the first sync
    U.store.set(UNSENT(), { v: N.v, at: new Date().toISOString(), ops: ops });
  }

  // ------------------------------------------------------------------ sending my changes
  function label(ops) {
    for (var i = 0; i < ops.length; i++) {
      var o = ops[i];
      if (o.p[0] === 'log' && o.o === 'unshift' && o.v[0] && o.v[0].t && !o.v[0].priv) return String(o.v[0].t).replace(/<[^>]+>/g, '').slice(0, 160);
      if (o.p[0] === 'board' && o.o === 'push' && o.v[0] && o.v[0].t) return 'Board: ' + String(o.v[0].t).replace(/<[^>]+>/g, '').slice(0, 140);
    }
    var tops = {}; ops.forEach(function (o) { tops[o.p[0]] = 1; });
    var W = { slot: 'lineup', own: 'roster', trades: 'trade', claims: 'waiver claim', au: 'auction', dr: 'draft', dq: 'draft queue', off: 'offseason decision', set: 'settings', k: 'contract', block: 'trading block', bnote: 'trading block note', capX: 'traded cap', board: 'message board' };
    return Object.keys(tops).map(function (k) { return W[k] || k; }).join(', ');
  }
  var flushT = null;
  // a save by the room's own clock (a lot closing, a pick at the buzzer) is "quiet": every open app tries it, one wins,
  // and the others take the winner's version without a message
  // once per spell offline: the move the manager just made is kept here, not saved for the league yet
  function warnOffline() { if (N.warned) return; N.warned = true; setTimeout(function () { var m = '📴 Offline: this move is kept on this device and sent to the league when the connection is back (until then the others don\'t see it)'; if (FX.toast) FX.toast(m, null, null, 7000); else U.toast(m, 6000); }, 400); }
  FX.onSave = function () {
    if (!N.on) return;
    // a signed-out device can't save anything: the move is taken back at once with one message (it showed "Saved",
    // then "Not saved" a moment later: eighth usability test)
    if (N.status === 'signed out' && N.synced && !FX._quiet) {
      if (N.undoT || !SY.diff(N.synced, strip(FX.st())).length) return;   // this device's own things (seen, watch list) stay
      N.undoT = setTimeout(function () {
        N.undoT = null; adopt(SY.clone(N.synced), N.v);
        if (FX.toast) FX.toast('🔒 Not saved: this device is signed out of the league. Join again with your team\'s join code (Shared league page).', 'Join', function () { DP.go('app-net'); }, 9000);
        redraw();
      }, 0);
      return;
    }
    if (!N.synced || N.status === 'offline') {
      if (!FX._quiet) warnOffline();
      if (!N.synced) return;
    }
    if (!FX._quiet) N.loud = true; N.due = true; clearTimeout(flushT); flushT = setTimeout(flush, 0);
  };
  // a move's message ("Viktor Arvidsson added") waits for the league server's answer: a move another team beat by a
  // moment showed "added", then "your last move wasn't saved" (tenth usability test). Refused: the message is dropped
  // and the refusal says why; saved, or the connection dropped (the move is kept and sent later), it shows. FX.toast
  // holds it while N.due; after 4 s it shows anyway.
  N.release = function (show) {
    clearTimeout(N.heldT); N.due = false;
    var h = N.held; N.held = null;
    if (show && h && FX.toast) FX.toast.apply(null, h);
  };
  var backoff = 1500;
  function flush() {
    if (!N.on || !N.synced) return;
    if (N.inflight || N.syncing) { N.queued = true; return; }
    var ops = SY.diff(N.synced, strip(FX.st()));
    if (!ops.length) { N.release(true); return; }
    N.inflight = true; N.status = 'saving'; paintStatus();
    var sent = ops, base0 = N.v, loud = N.loud; N.loud = false;
    req('POST', '/api/commit', { base: base0, ops: sent, label: label(sent), cid: N.cid }).then(function (r) {
      N.inflight = false;
      if (r.s === 200) {
        backoff = 1500; N.changes++; N.release(true);
        var after = SY.apply(SY.clone(N.synced), sent);
        if (r.b.rebased) {   // someone else's change landed first: take the server's league, keep what I did since
          var extra = SY.diff(after, strip(FX.st()));
          N.status = 'live'; resync(extra); return;
        }
        N.synced = after; N.v = r.b.v; N.status = 'live'; N.warned = false;
        if (!SY.diff(N.synced, strip(FX.st())).length) U.store.del(UNSENT());
        drain();
        if (N.queued) { N.queued = false; flush(); }
        paintStatus(); return;
      }
      if (r.s === 409 || r.s === 403) {
        var b = r.b || {}; N.release(false);
        var msg = r.s === 403 ? (b.error || 'Not allowed') : b.by ? (b.by === 'clock' ? 'The league clock (a lot closing, a pick at the buzzer, a waiver run)' : U.teamName(b.by)) + ' just changed that, so your last move wasn\'t saved' + (b.label ? '. Their change: ' + b.label : '') + '. Here is the league as it stands now: try again if it still makes sense.' : /own earlier change/.test(b.error || '') ? 'Your team changed this a moment ago from another device or tab, so this move wasn\'t saved. Here is the league as it stands now: try again if it still makes sense.': 'The league changed while you were away: here it is as it stands now.';
        N.queued = false; U.store.del(UNSENT());   // refused or overtaken: not sent again later
        if (loud || r.s === 403) { if (FX.toast) FX.toast(msg, null, null, 7000); else U.toast(msg); }
        resync(); return;
      }
      if (r.s === 401) { N.release(false); N.status = 'signed out'; N.err = 'This device was signed out (a new join code, or signed out from another device): join again. The move you just made wasn\'t saved.'; U.store.del(UNSENT()); if (es) es.close(); adopt(SY.clone(N.synced), N.v); redraw(); paintStatus(); if (FX.toast) FX.toast('🔒 Not saved: ' + N.err, null, null, 8000); return; }
      // the connection dropped as the move went out (the first move offline was toasted "Saved" with nothing else:
      // eighth usability test): say so now
      N.release(true); N.status = 'offline'; keepUnsent(); paintStatus(); if (loud) warnOffline(); setTimeout(flush, backoff); backoff = Math.min(20000, backoff * 2);
    }, function () {
      N.release(true); N.inflight = false; N.status = 'offline'; keepUnsent(); paintStatus(); if (loud) warnOffline();
      setTimeout(flush, backoff); backoff = Math.min(20000, backoff * 2);
    });
  }

  // ------------------------------------------------------------------ other managers' changes, live
  function take(c) {
    if (c.reset) { resync(); return; }
    if (c.v <= N.v) return;
    if (N.inflight) { N.buf.push(c); return; }
    if (c.v !== N.v + 1) { resync(); return; }
    N.synced = SY.apply(N.synced, c.ops);
    var s = FX.st(); SY.apply(s, c.ops); s.n = (s.n || 0) + 1; FX._idx = null;
    try { U.store.set(FX.netKey, s); } catch (e) { /* cache only */ }
    N.v = c.v; N.last = c;
    if (c.cid !== N.cid) redraw();
  }
  function drain() { var b = N.buf.sort(function (x, y) { return x.v - y.v; }); N.buf = []; b.forEach(take); }
  var es = null;
  // the live stream: a browser can't send the device key with it, so the app first asks for a one-use 60-second ticket
  // (the key itself never goes in an address, where it could end up in a log or the browser history)
  var asking = false;
  function listen() {
    if (asking || N.status === 'signed out') return;
    if (es) es.close();
    asking = true;
    req('POST', '/api/ticket').then(function (r) {
      asking = false;
      if (r.s === 401) { N.status = 'signed out'; N.err = 'This device was signed out (its key was revoked or expired): join again'; paintStatus(); return; }
      if (r.s !== 200) { N.status = 'offline'; paintStatus(); setTimeout(listen, 5000); return; }
      open(r.b.ticket);
    }, function () { asking = false; N.status = 'offline'; paintStatus(); setTimeout(listen, 5000); });
  }
  function open(ticket) {
    es = new EventSource(base() + '/api/events?since=' + N.v + '&ticket=' + encodeURIComponent(ticket));
    es.addEventListener('change', function (e) { try { take(JSON.parse(e.data)); } catch (x) { /* ignore a bad message */ } });
    es.addEventListener('resync', function () { resync(); });
    es.addEventListener('dm', function (e) { try { dmTake(JSON.parse(e.data)); } catch (x) { /* ignore a bad message */ } });
    es.addEventListener('who', function (e) { try { N.online = JSON.parse(e.data); N.joined = N.joined || {}; Object.keys(N.online).forEach(function (t) { N.joined[t] = 1; }); paintStatus(); var w = U.qs('#net-who'); if (w && FX.netWho) FX.netWho(w); var dv = U.qs('#net-devs'); if (dv) devices(dv); } catch (x) { /* ignore */ } });
    // the commissioner made a new code with "sign out every device", or the team signed its devices out: stop listening
    es.addEventListener('signedout', function () { es.close(); if (N.restarting) return; N.status = 'signed out'; N.err = 'This device was signed out (a new join code, or signed out from another device): join again'; paintStatus(); redraw(); if (FX.toast) FX.toast('🔒 This device was signed out of the league (a new join code, or signed out from another device). Join again on the Shared league page.', null, null, 10000); });
    es.onopen = function () { if (N.status === 'offline') { N.status = 'live'; paintStatus(); if (!N.inflight) flush(); } dmLoad(); };
    es.onerror = function () { if (N.status === 'signed out') { es.close(); return; } N.status = 'offline'; paintStatus(); es.close(); setTimeout(function () { resync(); }, 3000); };
  }

  // ------------------------------------------------------------------ the connection chip (top of every app page)
  function paintStatus() {
    if (N.status === 'signed out' && !N.forgot) forgetPrivate();
    U.qsa('.fxnet-chip').forEach(function (el) { el.outerHTML = netChip(); });
    dmPaint();
  }
  // signed out (from another device, a new code, a key that expired): what only this team may see leaves this device,
  // which may be a lost phone. Offers and claims in progress, max bids and targets, draft queues, private notices and the
  // conversations go; the rest of the league stays on screen as this device last saw it (twelfth usability test: a phone
  // signed out remotely still showed the team's offers and the open conversation, even after a reload)
  function forgetPrivate() {
    N.forgot = true;
    var s = FX.st();
    if (s && FX.netKey) {
      [['au', 'mxT'], ['au', 'tgT'], ['au', 'mxAtT'], ['au', 'lostT'], ['dr', 'qT'], ['dr', 'autoT'], ['dq', 'qT']].forEach(function (ab) { if (s[ab[0]] && s[ab[0]][ab[1]]) s[ab[0]][ab[1]] = {}; });
      var HIDE = { pending: 1, countered: 1, declined: 1, withdrawn: 1, expired: 1 };
      var gone = function (a, x) {
        if (!x || typeof x !== 'object' || x.hid) return x;
        if (a === 'claims') return { hid: 'gone', team: '', add: '', drop: null, d: '' };
        if (a === 'log') return x.priv ? { hid: 'gone', d: '', kind: 'hidden', team: '', t: '', priv: 1 } : x;
        return HIDE[x.status] ? { hid: 'gone', id: x.id, d: '', status: 'hidden', teams: [], give: [], get: [] } : x;
      };
      ['claims', 'log', 'trades'].forEach(function (a) { if (Array.isArray(s[a])) s[a] = s[a].map(function (x) { return gone(a, x); }); });
      s.n = (s.n || 0) + 1; FX._idx = null;
      try { U.store.set(FX.netKey, s); } catch (e) { /* cache only */ }
      N.synced = SY.clone(strip(s));
    }
    if (DMS) { DMS.threads = null; DMS.unread = 0; DMS.open = null; DMS.seenBy = {}; }
    try { U.store.del(UNSENT()); } catch (e) { /* storage off */ }
    if ((U.parseHash().route || '') === 'app-msgs') setTimeout(function () { DP.render(); }, 0); else redraw();
  }
  FX.netChip = function () { return netChip() + dmPill(); };
  function netChip() {
    if (!N.on) return N.here ? '<a class="fxpill fxnet-chip hot" href="#/app-net" title="This page comes from the league server of ' + esc(N.here.name) + ', but this device hasn\'t joined: what you see is a practice sandbox on this device only">🌐 Join the shared league</a>' :
      // every app page says which kind of league it is (eleventh usability test: after signing out, nothing did)
      '<a class="fxpill fxnet-chip" href="#/app-net" title="A practice league on this device only: nothing here reaches anyone else. The Shared league page joins a shared league.">🧪 Sandbox</a>';
    // who's online is only known while connected (a signed-out or offline device showed its last count)
    var st = N.status, on = st === 'live' || st === 'saving' ? Object.keys(N.online || {}).length : 0;
    var ic = st === 'live' ? '🟢' : st === 'saving' ? '⏳' : st === 'offline' ? '🔴' : '⚪', word = st === 'live' ? 'Shared league' : st === 'saving' ? 'Saving…' : st === 'offline' ? 'Offline: reconnecting' : st;
    return '<a class="fxpill fxnet-chip' + (st === 'offline' ? ' hot' : '') + '" href="#/app-net" title="' + (st === 'signed out' ? 'This device is signed out of the league server ' + esc(base()) + ': join again to make moves.' : 'Connected to the league server ' + esc(base()) + ': every move is saved for the whole league. ' + on + ' team' + (on === 1 ? '' : 's') + ' online now.') + '" aria-live="polite">' + ic + ' ' + esc(word) + (on ? ' · ' + on + ' online' : '') + (held ? ' · <b>updated</b>' : '') + '</a>';
  };

  // ------------------------------------------------------------------ private messages (shared league only)
  // conversations between two teams, kept on the league server outside the league document: only those two teams get
  // them (not the commissioner). The 💬 pill counts unread; a message arriving pops a toast unless that conversation is open.
  var DMS = { unread: 0, threads: null, open: null, seenBy: {} };
  function dmPill() {
    if (!N.on || N.status === 'signed out') return '<span class="fxdm" hidden></span>';
    var n = num(DMS.unread);
    return '<a class="fxpill fxdm' + (n ? ' hot' : '') + '" href="#/app-msgs" aria-label="Messages' + (n ? ', ' + n + ' unread' : '') + '">💬' + (n ? '<b>' + n + '</b>' : '') + '</a>';
  }
  function dmPaint() { U.qsa('.fxdm').forEach(function (el) { el.outerHTML = dmPill(); }); }
  function dmLoad() {
    if (!N.on) return Promise.resolve(null);
    return reqp('GET', '/api/dms').then(function (r) { if (r.s !== 200) return null; DMS.threads = Array.isArray(r.b.threads) ? r.b.threads : []; DMS.unread = num(r.b.unread); dmPaint(); return r.b; });
  }
  FX.dmUnread = function () { return DMS.unread; };
  // a toast for a message; while one of my own moves waits for the server its message is held for it, so this waits
  function dmToast(m, n) {
    if (N.due && n < 20) { setTimeout(function () { dmToast(m, n + 1); }, 300); return; }
    FX.toast('💬 ' + U.teamName(m.from) + ': ' + String(m.t).slice(0, 90) + (m.t.length > 90 ? '…' : ''), 'Open', function () { location.hash = U.hash('app-msgs', null, { with: m.from }); }, 8000);
  }
  // the live stream: a message to or from my team, or one of my conversations read
  function dmTake(d) {
    var me = N.team, cur = U.parseHash().route === 'app-msgs' && U.qs('#dm-msgs') ? DMS.open : null;
    if (d.m) {
      var other = d.m.from === me ? d.to : d.m.from;
      if (cur === other) { if (!U.qs('#dm-msgs [data-id="' + CSS.escape(String(d.m.id)) + '"]')) dmAppend(d.m); if (d.m.from !== me && !document.hidden) reqp('POST', '/api/dm/seen', { with: other }); }
      else if (d.m.from !== me && FX.toast) dmToast(d.m, 0);
    }
    if (d.seen && d.seen.by !== me && d.seen.of === me) { DMS.seenBy[d.seen.by] = d.seen.at; if (cur === d.seen.by) dmSeenLine(); }
    dmLoad().then(function () { var l = U.qs('#dm-list'); if (l) dmList(l); });
  }
  var dmTime = function (iso) { var d = new Date(iso), now = new Date(); return d.toDateString() === now.toDateString() ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); };
  function dmBubble(m) { var mine = m.from === N.team; return '<div class="fxdm-m' + (mine ? ' me' : '') + '" data-at="' + esc(m.at) + '" data-id="' + esc(m.id) + '"><div>' + esc(m.t) + '</div><div class="fxdm-t faint">' + (mine ? '' : esc(U.teamAbbr(m.from)) + ' · ') + esc(dmTime(m.at)) + '</div></div>'; }
  function dmAppend(m) {
    var box = U.qs('#dm-msgs'); if (!box) return;
    if (U.qs('[data-empty]', box)) box.innerHTML = '';
    box.insertAdjacentHTML('beforeend', dmBubble(m)); box.scrollTop = box.scrollHeight; dmSeenLine();
  }
  function dmSeenLine() {
    var box = U.qs('#dm-msgs'), w = DMS.open; if (!box || !w) return;
    var old = U.qs('.fxdm-seen', box); if (old) old.remove();
    var mine = U.qsa('.fxdm-m.me', box), last = mine[mine.length - 1], at = DMS.seenBy[w];
    if (last && at && at >= last.dataset.at) last.insertAdjacentHTML('afterend', '<div class="fxdm-seen faint small">Seen</div>');
  }
  function dmList(box, cur) {
    cur = cur || DMS.open;
    var T = (DMS.threads || []).slice().sort(function (a, b) { var x = a.last ? a.last.at : '', y = b.last ? b.last.at : ''; return x === y ? U.teamName(a.with).localeCompare(U.teamName(b.with)) : (x < y ? 1 : -1); });
    box.innerHTML = '<h2 class="small muted" style="margin:0 0 6px">Conversations</h2><ul class="list-plain">' + T.map(function (t) {
      return '<li><a class="fxdm-li' + (t.with === cur ? ' on" aria-current="true"' : '"') + ' href="' + U.hash('app-msgs', null, { with: t.with }) + '">' + U.teamBadge(t.with, 'sm') + '<span class="grow"><b>' + esc(U.teamName(t.with)) + '</b><br><span class="faint small">' + (t.last ? esc((t.last.from === N.team ? 'You: ' : '') + String(t.last.t).slice(0, 48)) : 'No messages yet') + '</span></span>' + (num(t.unread) ? '<span class="fxdm-n" aria-label="' + num(t.unread) + ' unread">' + num(t.unread) + '</span>' : '') + '</a></li>';
    }).join('') + '</ul>';
  }
  function dmThread(box, w, pre) {
    DMS.open = w;
    reqp('GET', '/api/dm?with=' + encodeURIComponent(w)).then(function (r) {
      if (DMS.open !== w) return;
      if (r.s !== 200) { box.innerHTML = '<p class="muted">' + (r.s === 404 ? 'This league server is an older version without messages.' : 'Couldn\'t load the conversation' + (r.b && r.b.error ? ': ' + esc(r.b.error) : '') + '.') + '</p>'; return; }
      DMS.seenBy[w] = r.b.seenBy || '';
      box.innerHTML = '<div class="fxdm-top"><a class="fxdm-back" href="#/app-msgs">← All</a> ' + FX.chip(w) + '<a class="btn sm ghost fxdm-tr" href="' + U.hash('app-trades', null, { with: w }) + '">🔁 Propose a trade</a></div>' +
        '<div class="fxdm-msgs" id="dm-msgs" role="log" aria-live="polite" aria-label="Conversation with ' + esc(U.teamName(w)) + '">' + (r.b.list.length ? r.b.list.map(dmBubble).join('') : '<p class="muted small" data-empty>No messages yet. Say hello, talk trade, or chirp about last week.</p>') + '</div>' +
        '<form novalidate id="dm-f" class="fxdm-f"><label for="dm-t" class="sr-only">Message to ' + esc(U.teamName(w)) + '</label><textarea id="dm-t" rows="2" maxlength="1000" enterkeyhint="send" placeholder="Message ' + esc(U.teamName(w)) + '…"></textarea><button class="btn primary" type="submit">Send</button></form><p id="dm-msg" class="small" role="status"></p>';
      var msgs = U.qs('#dm-msgs', box); msgs.scrollTop = msgs.scrollHeight; dmSeenLine();
      var ta = U.qs('#dm-t', box), f = U.qs('#dm-f', box);
      // from a trade offer's 💬 button: the message starts with what it's about (twelfth usability test)
      if (pre && !ta.value) { ta.value = String(pre).slice(0, 300); try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) { /* older browser */ } }
      // a team nobody has joined for yet gets the message when they first sign in: say so, rather than leave the
      // sender waiting for a reply that can't come (twelfth usability test)
      reqp('GET', '/api/who').then(function (x) {
        if (x.s !== 200 || DMS.open !== w || !x.b) return;
        N.joined = {}; (x.b.joined || []).forEach(function (t) { N.joined[t] = 1; });
        if (!N.joined[w] && !U.qs('.fxdm-nj', box)) f.insertAdjacentHTML('beforebegin', '<p class="small fxdm-nj" style="margin:8px 0 0">ℹ️ ' + esc(U.teamName(w)) + ' hasn\'t joined the shared league yet. They\'ll see your message when they first sign in, so a reply may take a while.</p>');
      });
      ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); f.requestSubmit ? f.requestSubmit() : f.dispatchEvent(new Event('submit', { cancelable: true })); } });
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var t = ta.value.trim(), msg = U.qs('#dm-msg', box); if (!t) return;
        ta.disabled = true;
        reqp('POST', '/api/dm', { to: w, t: t }).then(function (x) {
          ta.disabled = false;
          if (x.s !== 200) { msg.textContent = '⚠️ ' + ((x.b && x.b.error) || (x.s ? 'HTTP ' + x.s : 'No connection: not sent')); return; }
          msg.textContent = ''; ta.value = ''; ta.focus();
          if (!U.qs('[data-id="' + CSS.escape(String(x.b.m.id)) + '"]', msgs)) dmAppend(x.b.m);   // the live stream may have brought it first
        });
      });
      if (r.b.unread) reqp('POST', '/api/dm/seen', { with: w }).then(function () { dmLoad().then(function () { var l = U.qs('#dm-list'); if (l) dmList(l, w); }); });
    });
  }
  DP.pages['app-msgs'] = {
    title: 'Messages · app prototype',
    render: function (el) {
      var h = FX.head('💬 Messages', 'Private conversations with the other managers. Only the two teams see a conversation: not the other managers, not the commissioner.');
      DMS.open = null;
      if (!N.on || N.status === 'signed out') {
        el.innerHTML = h + '<div class="card fxempty"><h2>' + (N.on ? 'Signed out' : 'Messages are for the shared league') + '</h2><p class="muted">' + (N.on ? 'Join again on the <a href="#/app-net">Shared league</a> page to read and send messages.' : 'In this sandbox the other teams are AI managers. Join the shared league on the <a href="#/app-net">Shared league</a> page to message the other managers.') + '</p></div>' + FX.sandboxNote();
        FX.wire(el); return;
      }
      var w = (U.parseHash().q || {}).with;
      if (w && (w === N.team || DP.E.teams.indexOf(w) < 0)) w = null;
      el.innerHTML = h + '<div class="fxdm-wrap' + (w ? ' has-th' : '') + '"><div class="card fxdm-list" id="dm-list"><p class="muted">Loading…</p></div><div class="card fxdm-thread" id="dm-thread">' + (w ? '<p class="muted">Loading…</p>' : '<p class="muted">Pick a team to start or carry on a conversation.</p>') + '</div></div>' + FX.sandboxNote();
      FX.wire(el);
      var list = U.qs('#dm-list', el);
      dmLoad().then(function (b) { if (!b) { list.innerHTML = '<p class="muted">Couldn\'t reach the league server.</p>'; return; } if (U.qs('#dm-list') === list) dmList(list, w); });
      if (w) dmThread(U.qs('#dm-thread', el), w, (U.parseHash().q || {}).t);
    }
  };

  // ------------------------------------------------------------------ start
  if (cfg && cfg.url && cfg.token) {
    N.on = true; N.team = cfg.team; N.commish = false; N.cid = 'c' + Math.random().toString(36).slice(2, 10);
    FX.netKey = 'fxnet_' + hash(base() + '|' + cfg.team);
    N.status = 'connecting';
    var up = function () { return DP.E && DP.E.RULES && DP.E.teams && DP.E.teams.length && DP.meta; };
    // the league as this device has it, before any move: taken once the app has started (not yet, while this file loads)
    (function snap(tries) {
      if (N.synced || N.cache0) return;
      var ready = up();
      if (ready) { try { N.cache0 = SY.clone(strip(FX.st())); return; } catch (e) { /* try again */ } }
      if (tries < 200) setTimeout(function () { snap(tries + 1); }, 25);
    })(0);
    if (cfg.team && !U.store.get('team', null)) { U.store.set('team', cfg.team); if (DP.state) DP.state.team = cfg.team; }   // HQ reads it when it starts
    // asked for once the app has started: an answer that came in before that (the files still loading) stopped here for good, "connecting"
    (function ask(tries) { if (up() || tries > 1200) resync(); else setTimeout(function () { ask(tries + 1); }, 25); })(0);
  } else if (/^https?:$/.test(location.protocol) && !/\.github\.io$/i.test(location.hostname)) {
    // a device that isn't in a league, on a page the league server itself served (a link from the commissioner or a phone
    // alert): it would only see a practice sandbox, so the chip offers to join (eleventh usability test). GitHub Pages has
    // no league server; asked once a session.
    var here0 = null; try { here0 = JSON.parse(sessionStorage.getItem('fxnethere') || 'null'); } catch (e) { /* storage off */ }
    if (here0 !== null) N.here = here0 || null;
    else fetch(location.origin + '/api/status', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (b) {
      N.here = b && b.ok && b.setup ? { name: b.name || 'the league' } : null;
      try { sessionStorage.setItem('fxnethere', JSON.stringify(N.here || 0)); } catch (e) { /* storage off */ }
      if (N.here && /^app/.test(U.parseHash().route || '') && DP.render && DP.E.rosters) DP.render();   // (the answer can be here before the data: the page is drawn with it then)
      if (N.here && DP.pickerJoin) DP.pickerJoin();   // the picker may already be open (first visit)
    });
  }
  // a name for this device in the commissioner's list ("Safari on iPhone"): no more than the browser says anyway
  function device() {
    var u = navigator.userAgent || '', b = /Edg\//.test(u) ? 'Edge' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'Browser';
    var o = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Mac OS X/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : /Linux/.test(u) ? 'Linux' : 'device';
    return b + ' on ' + o;
  }
  // a league server address: http(s) only (a page opened from a file has no server to ask)
  var badUrl = function (url) { return /^https?:\/\/[^\s/]+/i.test(url) ? '' : 'Type the league server\'s address, like https://dp-league.example.com or http://localhost:8800'; };
  // an address typed without its scheme works too: http:// for this machine or the home network (localhost, 192.168.x.x,
  // 10.x.x.x), https:// for anything else
  var cleanUrl = function (u) {
    u = String(u || '').trim().replace(/\/+$/, '');
    if (u && !/^[a-z][a-z0-9+.-]*:\/\//i.test(u)) u = (/^(localhost|127\.|\[::1\]|0\.0\.0\.0|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(u) ? 'http://' : 'https://') + u;
    return u;
  };
  FX.netJoin = function (url, code, pin) {
    url = cleanUrl(url);
    if (badUrl(url)) return Promise.resolve(badUrl(url));
    if (!String(code || '').trim()) return Promise.resolve('Type your team\'s join code');
    return req('POST', '/api/join', { code: String(code || '').trim(), pin: pin ? String(pin) : undefined, device: device() }, url).then(function (r) {
      if (r.s !== 200) { var e = (r.b && r.b.error) || 'Could not join (HTTP ' + r.s + ')'; return r.b && r.b.needPin ? { needPin: true, error: e, team: r.b.team, left: r.b.left } : e; }
      return joined(url, r.b);
    }, function () { return 'No league server answered at ' + url; });
  };
  function joined(url, b) {
    U.store.set(CFG, { url: url, token: b.token, team: b.team, commish: b.commish, name: b.name || '' });
    try { sessionStorage.removeItem('fxnetleft'); sessionStorage.removeItem('fxnethere'); } catch (e) { /* storage off */ }
    U.store.set('team', b.team);   // HQ's team picker shows the same team
    location.reload(); return '';
  }
  // ------------------------------------------------------------------ passkeys (the server checks them: tools/app-server/passkey.js)
  // the device's own sign-in (Face ID, a fingerprint, Windows Hello, a security key) instead of the code and PIN. Browsers
  // offer passkeys only on https or localhost.
  var pkCan = function () { return !!(window.PublicKeyCredential && window.isSecureContext && navigator.credentials && navigator.credentials.create); };
  FX.netPasskeyCan = pkCan;
  var toBuf = function (s) { s = String(s || '').replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
  var toB64u = function (buf) { var u = new Uint8Array(buf), s = ''; for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  function pkWhy(e) {
    var n = e && e.name;
    if (n === 'NotAllowedError' || n === 'AbortError') return 'Cancelled (or the device said no): nothing changed';
    if (n === 'InvalidStateError') return 'This device already has a passkey for your team';
    if (n === 'SecurityError') return 'This address can\'t use passkeys (they need https, or localhost)';
    if (n === 'NotSupportedError') return 'This device can\'t make that kind of passkey';
    return (e && e.message) || 'The passkey didn\'t work';
  }
  FX.netPasskeyAdd = function (pin) {
    if (!pkCan()) return Promise.resolve({ err: 'This browser or address can\'t make passkeys (they need https, or localhost)' });
    return req('POST', '/api/passkey/new', { pin: pin ? String(pin) : undefined, label: U.teamName(N.team) || N.team }).then(function (r) {
      if (r.s !== 200) return { err: (r.b && r.b.error) || 'HTTP ' + r.s, needPin: !!(r.b && r.b.needPin) };
      var o = r.b.options;
      o.challenge = toBuf(o.challenge); o.user.id = toBuf(o.user.id);
      o.excludeCredentials = (o.excludeCredentials || []).map(function (c) { return { type: c.type, id: toBuf(c.id) }; });
      return navigator.credentials.create({ publicKey: o }).then(function (c) {
        return req('POST', '/api/passkey/add', { id: toB64u(c.rawId), clientDataJSON: toB64u(c.response.clientDataJSON), attestationObject: toB64u(c.response.attestationObject) })
          .then(function (x) { return x.s === 200 ? { ok: true, n: x.b.n } : { err: (x.b && x.b.error) || 'HTTP ' + x.s }; });
      }, function (e) { return { err: pkWhy(e) }; });
    }, function () { return { err: 'Couldn\'t reach the league server' }; });
  };
  // ------------------------------------------------------------------ sign-in by email link
  // a link from an email opens #/app-net?srv=<league server>&ml=<one-use token>&k=<c: confirm, s: sign in>: confirm the
  // address, or sign this device in (the team's PIN too, if it has one). The token leaves the address bar at once.
  // Anyone can make such a link, so: a server this device doesn't know (not the one it's signed in to, not this site's
  // own) is named and asked about before anything is sent to it, and a link that would replace this device's sign-in asks
  // first. The server refuses a link that isn't the kind it says (a "confirm" link can't sign a device in).
  function mailUse(srv, tok, k) {
    srv = String(srv || '').replace(/\/+$/, '');
    var other = cfg && cfg.url && cfg.url !== srv, kind = k === 'c' ? 'confirm' : k === 's' ? 'signin' : undefined;
    var known = (cfg && cfg.url === srv) || srv === location.origin, host = srv.replace(/^https?:\/\//i, '');
    var M = ui.modal('<h2 style="margin-top:0">✉️ Your email link</h2><p class="small faint">League server: <b>' + esc(srv || '(none in the link)') + '</b></p><p id="ml-msg" class="small" role="status">Checking the link…</p>' +
      '<p id="ml-ask" hidden><button class="btn primary" type="button" id="ml-yes">Continue</button></p>' +
      '<form novalidate id="ml-f" class="fxform" hidden><label class="small" for="ml-pin">Your team\'s PIN <span class="faint">(it goes to ' + esc(host) + ')</span></label><input id="ml-pin" type="password" autocomplete="current-password" style="width:100%"><p><button class="btn primary" type="submit">Sign in</button></p></form><p><button class="btn ghost" type="button" id="ml-no">Close</button></p>');
    var msg = U.qs('#ml-msg', M), f = U.qs('#ml-f', M), ask = U.qs('#ml-ask', M);
    U.qs('#ml-no', M).addEventListener('click', function () { ui.closeModal(); });
    if (badUrl(srv) || !tok) { msg.textContent = '⚠️ This link has no league server in it: ask for a new one'; return; }
    if (other) { msg.textContent = '⚠️ This link is for another league server than the one this device uses (' + cfg.url + '). Sign out here first if you meant to switch.'; return; }
    var go = function (pin) {
      ask.hidden = true;
      req('POST', '/api/email/use', { token: tok, pin: pin || undefined, device: device(), kind: kind }, srv).then(function (r) {
        if (r.s === 200 && r.b.confirmed) { f.hidden = true; msg.innerHTML = '✅ <b>' + esc(r.b.mask) + '</b> is confirmed for ' + esc(U.teamName(r.b.team)) + '. From now on, “Email me a sign-in link” on the Shared league page signs a new phone or computer in.'; if (N.on) { var b = U.qs('#net-ems'); if (b) emails(b); } return; }
        if (r.s === 200 && r.b.token && kind !== 'confirm') { msg.textContent = '✅ Signed in as ' + U.teamName(r.b.team) + '…'; joined(srv, r.b); return; }
        if (r.b && r.b.needPin) { f.hidden = false; msg.textContent = '🔒 ' + (U.teamName(r.b.team) || 'This team') + ' has a PIN: ' + (/wrong/.test(r.b.error) ? 'that one was wrong' + (r.b.left !== undefined ? ' (' + num(r.b.left) + ' more ' + (r.b.left === 1 ? 'try' : 'tries') + ' before a wait)' : '') : 'type it to finish signing in'); U.qs('#ml-pin', M).focus(); return; }
        f.hidden = true; msg.textContent = '⚠️ ' + ((r.b && r.b.error) || 'HTTP ' + r.s);
      }, function () { msg.textContent = '⚠️ No league server answered at ' + srv; });
    };
    f.addEventListener('submit', function (e) { e.preventDefault(); go(U.qs('#ml-pin', M).value); });
    U.qs('#ml-yes', M).addEventListener('click', function () { go(''); });
    if (!known) {   // a server this device has never used: say so, and send nothing until the manager says it's theirs
      msg.innerHTML = '⚠️ This link uses a league server this device hasn\'t used before: <b>' + esc(host) + '</b>. Only continue if that is your league\'s server (your commissioner told you its address). If you didn\'t ask for this email, close this: someone may be trying to get your team\'s PIN.';
      ask.hidden = false; U.qs('#ml-yes', M).focus(); return;
    }
    if (N.on && N.team && N.status !== 'signed out' && kind !== 'confirm') {   // signed in already: a sign-in link replaces that, so ask
      msg.innerHTML = 'This device is signed in as <b>' + esc(U.teamName(N.team)) + '</b>. ' + (kind === 'signin' ? 'This is a sign-in link: it signs this device in again, as the team the email was for.' : 'This link may sign this device in again, as another team.') + ' Continue only if you asked for it.';
      ask.hidden = false; U.qs('#ml-yes', M).focus(); return;
    }
    go('');
  }
  FX.netMailLink = function (url, email) {
    url = cleanUrl(url);
    if (badUrl(url)) return Promise.resolve({ err: badUrl(url) });
    if (!/^\S+@\S+\.\S+$/.test(String(email || '').trim())) return Promise.resolve({ err: 'Type your email address' });
    return req('POST', '/api/email/link', { email: String(email).trim() }, url).then(function (r) { return r.s === 200 ? { msg: r.b.msg } : { err: (r.b && r.b.error) || 'HTTP ' + r.s }; }, function () { return { err: 'No league server answered at ' + url }; });
  };
  FX.netPasskeySignIn = function (url) {
    url = cleanUrl(url);
    if (badUrl(url)) return Promise.resolve(badUrl(url));
    if (!pkCan()) return Promise.resolve('This browser or address can\'t use passkeys (they need https, or localhost)');
    return req('POST', '/api/passkey/begin', {}, url).then(function (r) {
      if (r.s !== 200) return (r.b && r.b.error) || 'HTTP ' + r.s;
      var o = r.b.options; o.challenge = toBuf(o.challenge); o.allowCredentials = [];
      return navigator.credentials.get({ publicKey: o }).then(function (c) {
        return req('POST', '/api/passkey/signin', { id: toB64u(c.rawId), clientDataJSON: toB64u(c.response.clientDataJSON), authenticatorData: toB64u(c.response.authenticatorData), signature: toB64u(c.response.signature), device: device() }, url)
          .then(function (x) { return x.s === 200 ? joined(url, x.b) : (x.b && x.b.error) || 'HTTP ' + x.s; });
      }, function (e) {
        // signing in, "not allowed" is mostly a device with no passkey for this league (twelfth usability test: it said
        // "Cancelled" to someone who hadn't cancelled anything)
        if (e && e.name === 'NotAllowedError') return 'No passkey was used: this device may not have one for this league (or the prompt was closed). Use “Email me a sign-in link” below, or your team\'s join code.';
        return pkWhy(e);
      });
    }, function () { return 'No league server answered at ' + url; });
  };
  FX.netLeave = function (all) {   // sign this device out on the server too (all: every device of my team), then forget it here
    var done = function () { try { sessionStorage.setItem('fxnetleft', JSON.stringify({ url: base(), team: N.team, all: !!all })); } catch (e) { /* storage off */ } U.store.del(CFG); if (FX.netKey) U.store.del(FX.netKey); location.hash = '#/app-net'; location.reload(); };
    // this browser's notifications end too, whatever the server answers (signing out while it's down or offline would
    // otherwise leave them coming until the device key expires; security review, 2026-12-13)
    var unsub = function () { try { return wpCan() ? wpSub().then(function (x) { return x && x.unsubscribe(); }).catch(function () { /* no subscription */ }) : Promise.resolve(); } catch (e) { return Promise.resolve(); } };
    if (!N.on) { unsub().then(done, done); return; }
    req('POST', '/api/signout', { all: !!all }).then(function () { return unsub(); }, function () { return unsub(); }).then(done, done);
  };
  FX.netSetup = function (url, key, name, restart, fresh, cm, src, savedAt) {
    url = cleanUrl(url);
    if (badUrl(url)) return Promise.resolve({ err: badUrl(url) });
    if (!String(key || '').trim()) return Promise.resolve({ err: 'Type the setup key (the server prints it when it starts)' });
    var me = cm || DP.state.team, doc = strip(SY.clone(src || (fresh ? FX.freshDoc() : FX.st())));
    // a league carried over or restored from a copy: an auction or draft that was running starts paused, its clocks
    // holding the time they had when the copy was made (a copy's deadlines are in the past: the server's clock closed
    // lots and made picks the moment it started. Eleventh usability test)
    var held = [], at = Date.parse(savedAt || '') || Date.now();
    if (doc.au && doc.au.run && !doc.au.done) { doc.au.run = 0; doc.au.pausedAt = at; held.push('auction'); }
    if (doc.dr && doc.dr.run && !doc.dr.done) { doc.dr.run = 0; doc.dr.over = 0; held.push('prospect draft'); }
    // the sandbox's welcome post said everything stays on the device: not in the shared league
    doc.board = (doc.board || []).map(function (b) { return b.sys && /stays on this device/.test(b.t || '') ? Object.assign({}, b, { t: String(b.t).replace(/Everything you do here stays on this device\.?/, 'This is the shared league: every move is saved for the whole league.') }) : b; });
    doc.board = doc.board.concat([{ id: 'b' + Date.now().toString(36), d: new Date().toISOString(), who: '', sys: 1, t: (src ? '🛟 The league was restored from the commissioner\'s saved copy: every manager joins again with their team\'s new code.' : '🏟️ The shared league is open: every manager joins with their team\'s code, every move is saved for the whole league.') + (held.length ? ' The ' + held.join(' and the ') + ' start' + (held.length > 1 ? '' : 's') + ' paused, the clocks where they stood; the commissioner resumes ' + (held.length > 1 ? 'them' : 'it') + '.' : '') }]);
    return req('POST', '/api/setup', { key: String(key || '').trim(), doc: doc, teams: DP.E.teams, commish: me, name: name || 'Dynasty Puck', restart: !!restart }, url)
      .then(function (r) { return r.s === 200 ? { codes: r.b.codes, url: url } : { err: (r.b && r.b.error) || 'HTTP ' + r.s }; }, function () { return { err: 'No league server answered at ' + url }; });
  };
  // ------------------------------------------------------------------ in a shared league: commissioner-only pages, the note under each page
  var CM_ONLY = { 'app-commish': 'League settings, trade review and waivers', 'app-cmtools': 'Roster and contract overrides', 'app-sched': 'Next season\'s schedule' };   // the season playout is read-only for managers (fx-season.js): everyone sees the same draw
  Object.keys(CM_ONLY).forEach(function (r) {
    var pg = DP.pages[r]; if (!pg) return;
    var orig = pg.render;
    pg.render = function (el, hsh) {
      if (FX.shared() && !FX.isCommish()) {
        el.innerHTML = FX.head('🔒 Commissioner only', '') + '<div class="card fxempty"><h2>' + esc(CM_ONLY[r]) + '</h2><p>In the shared league only the commissioner uses this page. Everything the commissioner changes is posted on the <a href="#/app">league home</a> with a reason, and the league\'s history is on the <a href="#/app-net">Shared league</a> page.</p></div>';
        FX.wire(el); return;
      }
      return orig.apply(this, arguments);
    };
  });
  var note0 = FX.sandboxNote;
  // a signed-out device joins the same league again with its team's (new) code, and the team PIN if it has one
  FX.netRejoin = function () {
    var M = ui.modal('<h2 style="margin-top:0">Join again</h2><p class="small">Type the join code the commissioner sent ' + esc(U.teamName(N.team)) + ' (a new code replaces the old one). Until then this device shows the league as it last saw it and can\'t make moves.</p>' +
      '<form novalidate id="rj-f" class="fxform"><label class="small" for="rj-code">Join code</label><input id="rj-code" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="e.g. K7MPQ-R3XTA" style="width:100%">' +
      '<div id="rj-pinw" hidden><label class="small" for="rj-pin">' + esc(U.teamName(N.team)) + '\'s PIN</label><input id="rj-pin" type="password" autocomplete="off" style="width:100%"></div>' +
      '<p style="margin-top:10px"><button class="btn primary" type="submit">Join</button> ' + (pkCan() ? '<button class="btn" type="button" id="rj-pk">🔑 Use a passkey</button> ' : '') + '<button class="btn ghost" type="button" id="rj-no">Cancel</button></p><p id="rj-msg" class="small" role="status"></p></form>' +
      // no code to hand: a sign-in link to an address confirmed for the team (twelfth usability test)
      '<details class="small" id="rj-ml"><summary>✉️ No code? Email me a sign-in link</summary><form novalidate id="rj-mlf" class="fxform"><label for="rj-mle">Your email <span class="faint">(one you confirmed in the app)</span></label><input id="rj-mle" type="email" autocomplete="email" style="width:100%"><p style="margin-top:8px"><button class="btn" type="submit">Send the link</button></p><p id="rj-mlm" class="small" role="status"></p></form></details>');
    var code = U.qs('#rj-code', M), msg = U.qs('#rj-msg', M), rpk = U.qs('#rj-pk', M);
    if (rpk) rpk.addEventListener('click', function () { msg.textContent = 'Follow your device\'s prompt…'; FX.netPasskeySignIn(base()).then(function (err) { if (err) msg.textContent = '⚠️ ' + err; }); });
    setTimeout(function () { code.focus(); }, 60);
    U.qs('#rj-no', M).addEventListener('click', function () { ui.closeModal(); });
    U.qs('#rj-mlf', M).addEventListener('submit', function (e) {
      e.preventDefault(); var mm = U.qs('#rj-mlm', M), em = U.qs('#rj-mle', M).value;
      if (!/@/.test(em)) { mm.textContent = '⚠️ Type the email you confirmed for ' + U.teamName(N.team) + '.'; return; }
      mm.textContent = 'Sending…';
      FX.netMailLink(base(), em).then(function (x) { mm.textContent = x.err ? '⚠️ ' + x.err : '✉️ ' + x.msg; });
    });
    U.qs('#rj-f', M).addEventListener('submit', function (e) {
      e.preventDefault(); msg.textContent = 'Joining…';
      var pinw = U.qs('#rj-pinw', M);
      FX.netJoin(base(), code.value, pinw.hidden ? '' : U.qs('#rj-pin', M).value).then(function (r) {
        if (!r) return;   // joined: the page reloads into the league
        if (typeof r === 'object' && r.needPin) { pinw.hidden = false; msg.textContent = '🔒 ' + r.error + (r.left !== undefined ? ' (' + r.left + ' more tr' + (r.left === 1 ? 'y' : 'ies') + ' before a wait)' : ''); U.qs('#rj-pin', M).focus(); return; }
        msg.textContent = '⚠️ ' + r;
      });
    });
  };
  FX.sandboxNote = function () {
    if (!FX.shared()) return note0();
    if (N.status === 'signed out') return '<p class="small faint fxnote">🔒 Shared league, signed out: this device shows the league as it last saw it (' + esc(base()) + ') and can\'t make moves until you join again on the <a href="#/app-net">Shared league</a> page.</p>';
    return '<p class="small faint fxnote">🌐 Shared league: every change here is saved for the whole league on the league server (' + esc(base()) + ') and shows up for everyone within a second or two, except what stays your team\'s own: waiver claims, max bids and the draft queue. You act as ' + esc(U.teamName(N.team)) + (N.commish ? ' (commissioner)' : '') + '. <a href="#/app-net">Shared league</a></p>';
  };

  // ------------------------------------------------------------------ the Shared league page
  var ago = function (iso) { return FX.ago ? FX.ago(iso) : iso; };
  // who's here: online from the live stream (the same count as the chip), redrawn when someone comes or goes
  FX.netWho = function (box) {
    var on = N.online || {}, joined = N.joined || {};
    box.innerHTML = '<ul class="list-plain">' + DP.E.teams.slice().sort(function (a, b) { return U.teamName(a).localeCompare(U.teamName(b)); }).map(function (t) {
      return '<li>' + U.teamBadge(t, 'sm') + ' ' + esc(U.teamName(t)) + '<span class="grow"></span>' + (on[t] ? '<span class="badge good">● online</span>' : joined[t] || on[t] === 0 ? '<span class="badge">joined</span>' : '<span class="faint">not joined yet</span>') + '</li>';
    }).join('') + '</ul>';
  };
  // the join codes, once, right after the league starts: for the commissioner to send out
  function showCodes(box, r, cm, joined) {   // joined: this device is already signed in with the new commissioner code
    var rows = DP.E.teams.slice().sort(function (a, b) { return U.teamName(a).localeCompare(U.teamName(b)); }).map(function (t) { return [U.teamName(t), r.codes[t], t]; });
    var txt = 'Dynasty Puck shared league: open ' + location.origin + location.pathname + '#/app-net, server ' + r.url + ', then your team\'s code (keep it to yourself: anyone with it acts as your team):\n' + rows.map(function (x) { return x[0] + ': ' + x[1]; }).join('\n');
    box.innerHTML = '<h3>Join codes</h3><p class="small">Send each manager their own code, privately (anyone with a code acts as that team; a team can add a PIN once it joins). The commissioner code joins as ' + esc(U.teamName(cm)) + ' with the commissioner\'s rights; your own team\'s code has them too. The codes aren\'t shown again: a lost one is replaced with New code on this page.</p><div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th>Code</th><th><span class="sr-only">Send</span></th></tr></thead><tbody>' +
      rows.map(function (x) { return '<tr><td>' + esc(x[0]) + '</td><td><code>' + esc(x[1]) + '</code></td><td><button class="btn sm ghost" type="button" data-copyone="' + esc(x[2]) + '">Copy message</button></td></tr>'; }).join('') + '<tr><td><b>Commissioner</b></td><td><code>' + esc(r.codes._commish) + '</code></td><td><span class="faint small">yours: don\'t send it</span></td></tr></tbody></table></div>' +
      '<p class="small">Each <b>Copy message</b> holds one team\'s code and the link: paste it in a private message to that manager, never in the group chat.</p>' +
      '<p>' + (joined ? '' : '<button class="btn sm primary" type="button" id="net-me">Join now as ' + esc(U.teamName(cm)) + '</button> ') + '<button class="btn sm ghost" type="button" id="net-copy">Copy every code (for your records)</button></p>';
    var copy = function (t, what) { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { U.toast('Copied ' + what); }, function () { ui.modal('<h2 style="margin-top:0">Copy ' + esc(what) + '</h2><textarea readonly rows="8" style="width:100%">' + esc(t) + '</textarea><p><button class="btn" type="button" onclick="DP.ui.closeModal()">Done</button></p>'); var ta = U.qs('#modal textarea'); if (ta) ta.select(); }); };
    U.qs('#net-copy', box).addEventListener('click', function () { if (confirm('Copy every team\'s code in one list? Keep it to yourself: anyone who sees a code can act as that team. To send managers their codes, use each team\'s own Copy button.')) copy(txt, 'every code'); });
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-copyone]'); if (!b) return;
      var t = b.dataset.copyone, one = 'Dynasty Puck shared league: open ' + location.origin + location.pathname + '#/app-net (server ' + r.url + ') and join as ' + U.teamName(t) + ' with this code: ' + r.codes[t] + '\nKeep it to yourself: anyone with it acts as your team. Add a PIN once you\'re in.';
      if (navigator.share && /iPhone|iPad|Android/.test(navigator.userAgent)) navigator.share({ text: one }).catch(function () { copy(one, U.poss(U.teamName(t)) + ' code'); });
      else copy(one, U.poss(U.teamName(t)) + ' code');
    });
    var jm = U.qs('#net-me', box); if (jm) jm.addEventListener('click', function () { U.store.del(CFG); FX.netJoin(r.url, r.codes._commish); });
  }
  // ------------------------------------------------------------------ sign-in safety (app-net page)
  function when(iso) { return iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '–'; }
  function whenT(iso) { return iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '–'; }
  function mySignIn(el) {
    reqp('GET', '/api/me').then(function (r) {
      var box = U.qs('#net-mine', el); if (!box) return;
      if (r.s !== 200) { box.innerHTML = '<p class="muted">Couldn\'t reach the server.</p>'; return; }
      var m = r.b; N.pinOn = !!m.pin;
      box.innerHTML = '<ul class="list-plain"><li><span>This device</span><span class="grow"></span>' + esc(m.dev || 'this browser') + '</li><li><span>Signed in since</span><span class="grow"></span>' + when(m.since) + '</li><li><span>Stays signed in until</span><span class="grow"></span>' + when(m.expires) + ' <span class="faint">(60 days from last use)</span></li><li><span>Team PIN</span><span class="grow"></span>' + (m.pin ? '<span class="badge good">on</span>' : '<span class="badge">off</span>') + '</li></ul>' +
        '<form novalidate id="net-pinf" class="fxform" style="margin-top:8px"><p class="small">' + (m.pin ? 'Your team needs this PIN, as well as its join code, to sign in on a new device. Change or remove it:' : 'Add a PIN so a leaked join code alone can\'t sign anyone in as your team (asked once per device):') + '</p>' +
        (m.pin ? '<label for="net-pold">Current PIN</label><input id="net-pold" type="password" autocomplete="current-password" style="width:100%">' : '') +
        '<label for="net-pnew">' + (m.pin ? 'New PIN (empty removes it)' : 'New PIN (4 to 12 characters)') + '</label><input id="net-pnew" type="password" autocomplete="new-password" style="width:100%">' +
        '<p><button class="btn sm" type="submit">' + (m.pin ? 'Save' : 'Set the PIN') + '</button> <span id="net-pmsg" role="status"></span></p></form>' +
        '<h3 style="margin:14px 0 4px;font-size:1em">📱 Devices signed in as ' + esc(U.teamAbbr(N.team)) + '</h3><div id="net-devs"><p class="muted">Loading…</p></div>' +
        '<h3 style="margin:14px 0 4px;font-size:1em">🔑 Passkeys</h3><div id="net-pks"><p class="muted">Loading…</p></div>' +
        '<h3 style="margin:14px 0 4px;font-size:1em">✉️ Sign-in emails</h3><div id="net-ems"><p class="muted">Loading…</p></div>' +
        '<p><button class="btn sm ghost" type="button" id="net-out">Sign out this device</button> <button class="btn sm ghost" type="button" id="net-outall">Sign out every ' + esc(U.teamAbbr(N.team)) + ' device</button></p>';
      passkeys(U.qs('#net-pks', box), m); devices(U.qs('#net-devs', box)); emails(U.qs('#net-ems', box));
      U.qs('#net-pinf', box).addEventListener('submit', function (e) {
        e.preventDefault();
        var msg = U.qs('#net-pmsg', box), nw = U.qs('#net-pnew', box).value, old = (U.qs('#net-pold', box) || {}).value;
        if (nw && (nw.length < 4 || nw.length > 12)) { msg.textContent = '⚠️ 4 to 12 characters'; return; }
        if (!nw && m.pin && !confirm('Remove ' + U.poss(U.teamName(N.team)) + ' PIN? Then the join code alone signs a new device in as your team.')) return;
        reqp('POST', '/api/pin', { pin: nw, old: old }).then(function (x) { if (x.s !== 200) { msg.textContent = '⚠️ ' + ((x.b && x.b.error) || 'HTTP ' + x.s); return; } U.toast(x.b.pin ? 'PIN saved: your devices stay signed in; new ones will need it' : 'PIN removed'); mySignIn(el); todo(U.qs('#main')); });
      });
      U.qs('#net-out', box).addEventListener('click', function () { if (confirm('Sign this device out of the league? Your team\'s moves stay in the league. This device goes back to a practice sandbox of its own until you join again with your team\'s code' + (m.pin ? ' and PIN' : '') + '.')) FX.netLeave(); });
      U.qs('#net-outall', box).addEventListener('click', function () { if (confirm('Sign out every device that is signed in as ' + U.teamName(N.team) + ', this one included? Use it if a phone was lost or a code was shared by mistake (then ask the commissioner for a new code). Phone alerts stop too (turn them on again for a new topic), and your team\'s passkeys and sign-in emails are removed' + (m.passkeys ? ' (' + m.passkeys + ' passkey' + (m.passkeys === 1 ? '' : 's') + ')' : '') + '.')) FX.netLeave(true); });
    });
  }
  // what to set up after joining (twelfth usability test: nothing said what to do next, and after a new code took the
  // team's passkeys and alerts away nothing said to set them up again): a team PIN, a passkey on this device, phone
  // alerts. Shown until they're done or the manager hides it (on this device).
  function todo(el) {
    var box = U.qs('#net-todo', el); if (!box || !N.team) return;
    var hk = 'fxnet_todo_' + N.team;
    if (U.store.get(hk, null)) { box.hidden = true; return; }
    Promise.all([reqp('GET', '/api/me'), reqp('GET', '/api/passkeys'), reqp('GET', '/api/alerts')]).then(function (a) {
      var me = a[0].s === 200 ? a[0].b : null; if (!me) return;
      var pkMine = a[1].s === 200 && (a[1].b.list || []).some(function (k) { return k.mine; });
      var al = a[2].s === 200 ? a[2].b : null;
      var items = [
        { done: !!me.pin, t: '🔒 A team PIN', why: 'a leaked join code alone can\'t sign anyone in', go: '#net-pnew' },
        pkCan() ? { done: pkMine, t: '🔑 A passkey on this device', why: 'sign in again with Face ID or a fingerprint, no code', go: '#net-pkadd' } : null,
        al && al.avail ? { done: !!al.on, t: '📲 Phone alerts', why: 'offers, outbids and your turn reach your phone with the app closed', go: '#net-alerts' } : null
      ].filter(Boolean);
      var left = items.filter(function (x) { return !x.done; }).length;
      if (!left) { box.hidden = true; return; }
      box.hidden = false;
      box.innerHTML = '<h2>✅ You\'re in as ' + esc(U.teamName(N.team)) + '</h2><p class="small">' + (items.length - left ? (items.length - left) + ' of ' + items.length + ' done. ' : '') + 'A minute now makes signing in safer and handier:</p><ul class="list-plain small">' + items.map(function (x) { return '<li><span>' + x.t + ' <span class="faint">(' + x.why + ')</span></span><span class="grow"></span>' + (x.done ? '<span class="badge good">✓ done</span>' : '<button class="btn sm" type="button" style="flex-shrink:0;white-space:nowrap" data-todo="' + x.go + '">Set up</button>') + '</li>'; }).join('') + '</ul><p class="small"><button class="btn sm ghost" type="button" id="net-todo-x">Hide this</button></p>';
    });
    if (box.dataset.wired) return; box.dataset.wired = 1;
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-todo]');
      if (b) { var t = U.qs(b.dataset.todo); if (t) { t.scrollIntoView({ block: 'center' }); setTimeout(function () { var f = t.matches('input, button') ? t : U.qs('button, input', t); if (f) f.focus(); }, 60); } return; }
      if (e.target.id === 'net-todo-x') { U.store.set(hk, 1); box.hidden = true; }
    });
  }
  // the sign-in cards keep up by themselves: when this tab comes back, or a device connects or leaves (twelfth usability
  // test: a new device and an email confirmed in another tab showed only after a reload)
  var cardsAt = 0;
  function refreshCards() {
    if ((U.parseHash().route || '') !== 'app-net' || !N.on || N.status === 'signed out' || Date.now() - cardsAt < 3000) return;
    var m = U.qs('#main'); if (!m || !U.qs('#net-mine', m)) return;
    cardsAt = Date.now();
    devices(U.qs('#net-devs', m)); emails(U.qs('#net-ems', m));
    var pk = U.qs('#net-pks', m); if (pk) passkeys(pk, {});
    if (N.commish && U.qs('#net-sec', m)) security(m);
    todo(m);
  }
  window.addEventListener('focus', refreshCards);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refreshCards(); });
  // my team's sign-in emails: an address confirmed here can get a sign-in link on a new device (no code needed)
  function emails(box) {
    if (!box) return;
    reqp('GET', '/api/emails').then(function (r) {
      if (r.s !== 200) { box.innerHTML = '<p class="muted">' + (r.s === 404 ? 'This league server is an older version without sign-in emails.' : 'Couldn\'t load them.') + '</p>'; return; }
      var L = r.b.list || [];
      var list = L.length ? '<ul class="list-plain">' + L.map(function (e) { return '<li style="flex-wrap:wrap;row-gap:4px"><span>' + esc(e.mask) + ' ' + (e.ok ? '<span class="badge good">confirmed</span>' : '<span class="badge warn">check your inbox</span>') + (e.commish ? ' <span class="badge">commissioner</span>' : '') + (e.alerts ? ' <span class="badge">🔔 alerts</span>' : '') + '</span><span class="grow"></span><span class="faint">added ' + when(e.at) + '</span> ' +
        (e.ok && r.b.alerts ? (e.alerts ? '<button class="btn sm ghost" type="button" data-emaoff="' + esc(e.h) + '" aria-label="Stop email alerts to ' + esc(e.mask) + '">Stop alerts</button> ' : '<button class="btn sm" type="button" data-emaon="' + esc(e.mask) + '" aria-label="Email alerts to ' + esc(e.mask) + '">Email me alerts</button> ') : '') +
        '<button class="btn sm ghost" type="button" data-emdel="' + esc(e.h) + '" aria-label="Remove ' + esc(e.mask) + '">Remove</button></li>'; }).join('') + '</ul>' : '';
      if (!r.b.on) { box.innerHTML = list + '<p class="faint">This league server doesn\'t send emails (whoever runs it can turn that on: docs/APP_GOING_LIVE.md).</p>'; }
      else box.innerHTML = '<p class="small">Add your email and confirm it from your inbox: then on a new phone or computer, “Email me a sign-in link” signs you in, no code needed' + (r.b.pin ? ' (your team\'s PIN is still asked)' : '') + '. The server keeps only a scrambled copy of the address' + (r.b.alerts ? ' (unless you turn on email alerts for it: it then keeps the address to write to it, until you stop them)' : '') + '.</p>' + list +
        '<form novalidate id="net-emf" class="fxform"><label for="net-eme">Email</label><input id="net-eme" type="email" autocomplete="email" style="width:100%">' +
        (r.b.pin ? '<label for="net-emp">Your team\'s PIN</label><input id="net-emp" type="password" autocomplete="current-password" style="width:100%">' : '') +
        '<p><button class="btn sm" type="submit">Send me a link to confirm it</button> <span id="net-emmsg" role="status"></span></p></form>';
      var f = U.qs('#net-emf', box);
      if (f) f.addEventListener('submit', function (e) {
        e.preventDefault();
        var msg = U.qs('#net-emmsg', box), em = U.qs('#net-eme', box).value.trim(), pin = (U.qs('#net-emp', box) || {}).value;
        if (!/^\S+@\S+\.\S+$/.test(em)) { msg.textContent = '⚠️ Type your email address'; return; }
        if (r.b.pin && !pin) { msg.textContent = '⚠️ Type your team\'s PIN too'; U.qs('#net-emp', box).focus(); return; }
        msg.textContent = 'Sending…';
        reqp('POST', '/api/email/add', { email: em, pin: pin || undefined }).then(function (x) {
          if (x.s !== 200) { msg.textContent = '⚠️ ' + ((x.b && x.b.error) || 'HTTP ' + x.s); return; }
          U.toast(x.b.already ? 'That address is already confirmed' : '✉️ Sent: open the link in the email to confirm ' + x.b.mask);
          emails(box);
        });
      });
      if (box.dataset.wired) return; box.dataset.wired = 1;
      box.addEventListener('click', function (e) {
        var on = e.target.closest('[data-emaon]'), off = e.target.closest('[data-emaoff]');
        if (off) {
          if (!confirm('Stop email alerts to this address? It stays a sign-in email.')) return;
          reqp('POST', '/api/email/alerts', { h: off.dataset.emaoff, on: false }).then(function (x) { if (x.s !== 200) { U.toast('⚠️ ' + ((x.b && x.b.error) || 'HTTP ' + x.s)); return; } U.toast('Email alerts stopped'); emails(box); phoneAlerts(U.qs('#main')); });
          return;
        }
        if (on) {
          // the server keeps only a scrambled copy of a sign-in address: to write to it, it needs the address itself
          var M = ui.modal('<h2 style="margin-top:0">✉️ Email alerts</h2><p class="small">What needs ' + esc(U.teamName(N.team)) + ' (offers, your turn, lineup problems…) comes to this address too, in batches: at most one email every 10 minutes, 24 a day. Choose which kinds under <b>Phone and email alerts</b>.</p>' +
            '<form novalidate id="ema-f" class="fxform"><label for="ema-e">Type the address (' + esc(on.dataset.emaon) + ') to confirm it</label><input id="ema-e" type="email" autocomplete="email" style="width:100%">' +
            '<p><button class="btn primary" type="submit">Email me alerts</button> <button class="btn ghost" type="button" id="ema-no">Cancel</button> <span id="ema-msg" role="status"></span></p></form>');
          var mf = U.qs('#ema-f', M), mm = U.qs('#ema-msg', M);
          U.qs('#ema-no', M).addEventListener('click', ui.closeModal);
          setTimeout(function () { var i = U.qs('#ema-e', M); if (i) i.focus(); }, 50);
          mf.addEventListener('submit', function (ev) {
            ev.preventDefault();
            var em = U.qs('#ema-e', M).value.trim();
            if (!/^\S+@\S+\.\S+$/.test(em)) { mm.textContent = '⚠️ Type the email address'; return; }
            mm.textContent = 'Turning them on…';
            reqp('POST', '/api/email/alerts', { email: em, on: true }).then(function (x) {
              if (x.s !== 200) { mm.textContent = '⚠️ ' + ((x.b && x.b.error) || 'HTTP ' + x.s); return; }
              ui.closeModal(); U.toast('✉️ Email alerts on for ' + x.b.mask + ': a first email is on its way', 6000); emails(box); phoneAlerts(U.qs('#main'));
            });
          });
          return;
        }
        var b = e.target.closest('[data-emdel]'); if (!b) return;
        if (!confirm('Remove this address? Sign-in links stop going to it.')) return;
        reqp('POST', '/api/email/remove', { h: b.dataset.emdel }).then(function (x) { if (x.s !== 200) { U.toast('⚠️ ' + ((x.b && x.b.error) || 'HTTP ' + x.s)); return; } U.toast('Address removed'); emails(box); });
      });
    });
  }
  // my team's signed-in devices: a phone left somewhere can be signed out from here, one at a time
  function devices(box) {
    if (!box) return;
    reqp('GET', '/api/devices').then(function (r) {
      if (r.s !== 200) { box.innerHTML = '<p class="muted">' + (r.s === 404 ? 'This league server is an older version without the device list.' : 'Couldn\'t load them.') + '</p>'; return; }
      var L = r.b.list || [], byH = {};
      L.forEach(function (d) { byH[d.h] = d; });
      box.dataset.n = L.length; box._byH = byH; box._alerts = !!r.b.alerts;
      box.innerHTML = '<ul class="list-plain">' + L.map(function (d) { return '<li><span>' + esc(d.dev || 'a browser') + (d.me ? ' <span class="badge good">this one</span>' : '') + (d.commish ? ' <span class="badge">commissioner</span>' : '') + (num(d.pk) ? ' <span title="a passkey came with it">🔑</span>' : '') + (d.wp ? ' <span title="notifications on">🔔</span>' : '') + '</span><span class="grow"></span><span class="faint">since ' + when(d.since) + ' · used ' + esc(ago(d.used || d.since)) + (d.from ? ' · from ' + esc(d.from) : '') + '</span>' + (d.me ? '' : ' <button class="btn sm ghost" type="button" data-devout="' + esc(d.h) + '" aria-label="Sign out ' + esc(d.dev || 'that browser') + '">Sign out</button>') + '</li>'; }).join('') + '</ul>' +
        '<p class="faint">Don\'t recognize one? Sign it out, and if a code got around, sign out every device below and ask the commissioner for a new code. With phone alerts on, your phone is told whenever a new device signs in as your team.</p>';
      if (box.dataset.wired) return; box.dataset.wired = 1;
      box.addEventListener('click', function (e) {
        var b = e.target.closest('[data-devout]'); if (!b) return;
        var d = box._byH[b.dataset.devout] || {}, alerts = box._alerts;
        // a lost or stolen phone: the passkey that came with it and the alerts topic it subscribed to go too (twelfth
        // usability test: the passkey still worked and the phone still got the team's alerts)
        var M = ui.modal('<h2 style="margin-top:0">Sign out ' + esc(d.dev || 'that device') + '?</h2><p class="small">It stops at once and can join again only with your team\'s code' + (N.pinOn ? ' and PIN' : '') + '. Lost or stolen? Tick these too:</p>' +
          '<p><label class="small"><input type="checkbox" id="do-pk"' + (num(d.pk) ? '' : ' disabled') + '> Remove the passkey that came with it' + (num(d.pk) ? ' (' + num(d.pk) + ')' : ' <span class="faint">(none)</span>') + '</label></p>' +
          '<p><label class="small"><input type="checkbox" id="do-top"' + (alerts ? '' : ' disabled') + '> A new phone-alerts topic' + (alerts ? ' <span class="faint">(that device stops getting your alerts; your other phones subscribe to the new topic)</span>' : ' <span class="faint">(alerts are off)</span>') + '</label></p>' +
          '<p><button class="btn primary" type="button" id="do-go">Sign it out</button> <button class="btn ghost" type="button" id="do-no">Cancel</button> <span id="do-msg" class="small" role="status"></span></p>');
        U.qs('#do-no', M).addEventListener('click', function () { ui.closeModal(); });
        U.qs('#do-go', M).addEventListener('click', function () {
          reqp('POST', '/api/device/out', { h: d.h, passkeys: U.qs('#do-pk', M).checked, topic: U.qs('#do-top', M).checked }).then(function (x) {
            if (x.s !== 200) { U.qs('#do-msg', M).textContent = '⚠️ ' + ((x.b && x.b.error) || 'HTTP ' + x.s); return; }
            ui.closeModal();
            U.toast('Signed out' + (x.b.passkeys ? ', its passkey removed' : '') + (x.b.topic ? ', a new alerts topic: subscribe your phone to it (Phone alerts)' : ''), 6000);
            devices(box); var pk = U.qs('#net-pks'); if (pk) passkeys(pk, {}); if (x.b.topic) phoneAlerts(U.qs('#main'));
          });
        });
      });
    });
  }
  // my team's passkeys: the list (which device added each, last used), add one on this device, remove one
  function passkeys(box, m) {
    if (!box) return;
    reqp('GET', '/api/passkeys').then(function (r) {
      if (r.s !== 200) { box.innerHTML = '<p class="muted">' + (r.s === 404 ? 'This league server is an older version without passkeys.' : 'Couldn\'t load them.') + '</p>'; return; }
      var L = r.b.list || [], can = pkCan();
      box.innerHTML = '<p class="small">Sign in with this device\'s own lock (Face ID, a fingerprint, Windows Hello or a security key) instead of the code and PIN. A passkey can\'t be guessed or typed into a fake site, and the server keeps only its public half.</p>' +
        (L.length ? '<ul class="list-plain">' + L.map(function (k) { return '<li><span>' + esc(k.dev || 'a device') + (k.mine ? ' <span class="badge good">this device</span>' : '') + (k.commish ? ' <span class="badge">commissioner</span>' : '') + (k.here ? '' : ' <span class="faint">(made on ' + esc(k.site) + ')</span>') + '</span><span class="grow"></span><span class="faint">added ' + when(k.at) + (k.used ? ' · used ' + esc(ago(k.used)) : '') + '</span> <button class="btn sm ghost" type="button" data-pkdel="' + esc(k.h) + '" aria-label="Remove the passkey added on ' + esc(k.dev || 'a device') + '">Remove</button></li>'; }).join('') + '</ul>' : '<p class="faint">None yet.</p>') +
        (can ? '<div id="net-pkpin" hidden><label for="net-pkp">Your team\'s PIN <span class="faint">(asked before adding a passkey)</span></label><input id="net-pkp" type="password" autocomplete="current-password" style="width:100%"></div>' +
          '<p><button class="btn sm" type="button" id="net-pkadd">Add a passkey on this device</button> <span id="net-pkmsg" role="status"></span></p>'
          : '<p class="faint">This browser or address can\'t make passkeys: they need the app opened over https (or at localhost).</p>');
      if (r.b.pin) { var pr = U.qs('#net-pkpin', box); if (pr) pr.hidden = false; }
      var add = U.qs('#net-pkadd', box);
      if (add) add.addEventListener('click', function () {
        var msg = U.qs('#net-pkmsg', box), pin = (U.qs('#net-pkp', box) || {}).value;
        if (r.b.pin && !pin) { msg.textContent = '⚠️ Type your team\'s PIN first'; U.qs('#net-pkp', box).focus(); return; }
        add.disabled = true; msg.textContent = 'Follow your device\'s prompt…';
        FX.netPasskeyAdd(pin).then(function (x) {
          add.disabled = false;
          if (x.err) { msg.textContent = '⚠️ ' + x.err; if (x.needPin) { var pr2 = U.qs('#net-pkpin', box); if (pr2) { pr2.hidden = false; U.qs('#net-pkp', box).focus(); } } return; }
          U.toast('🔑 Passkey added: next time, "Sign in with a passkey" on the Shared league page');
          passkeys(box, m); todo(U.qs('#main'));
        });
      });
      box._pin = !!r.b.pin;
      if (box.dataset.wired) return; box.dataset.wired = 1;   // one handler, however often the list is drawn again (a remove asked twice)
      box.addEventListener('click', function (e) {
        var b = e.target.closest('[data-pkdel]'); if (!b) return;
        if (!confirm('Remove this passkey? That device (and any device it syncs to) will need the join code' + (box._pin ? ' and PIN' : '') + ' to sign in again. Devices signed in now stay signed in.')) return;
        reqp('POST', '/api/passkey/remove', { h: b.dataset.pkdel }).then(function (x) { if (x.s !== 200) { U.toast('⚠️ ' + ((x.b && x.b.error) || 'HTTP ' + x.s)); return; } U.toast('Passkey removed'); passkeys(box, m); });
      });
    });
  }
  // phone alerts: the server sends what needs the team (the bell's "needs you" list, answers about its deals and claims)
  // to a secret ntfy topic, with the app closed. One topic per team, shared by its managers.
  function phoneAlerts(el) {
    var box = U.qs('#net-push', el); if (!box) return;
    var KL = { watch: 'Watch list: a player you star dropped by another team, put on a trading block, or called up, sent down or traded in the NHL', trade: 'Trades: offers, answers, reviews and votes', lineup: 'Lineup: problems, injured starters, starters with no games, near graduation, your players called up, sent down or traded in the NHL', auction: 'Auction: outbid, your turn to nominate, won and lost', draft: 'Prospect draft: on the clock, your picks', waiver: 'Waivers: claims you lost', league: 'League: the commissioner\'s notes and announcements, polls, replies to your posts', msg: 'Private messages' };
    var choices = function (a) {
      // one 'push' choice covers the ntfy app and this browser's own notifications
      var cols = [a.avail || a.wp ? ['push', a.avail && a.wp ? '📲 Phone, 🔔 devices' : a.wp ? '🔔 Notifications' : '📲 Phone'] : null, a.mail ? ['mail', '✉️ Email'] : null].filter(Boolean), mute = a.mute || {};
      if (!cols.length || !a.kinds) return '';
      // the choices are the team's (every device and email of it), "✓ Saved" next to them (it was below the table, off a
      // phone's screen), and nothing goes out before a channel is on (13th usability test)
      return '<details id="net-pkinds" class="small" style="margin-top:8px"' + (box.dataset.kopen ? ' open' : '') + '><summary><b>What gets sent</b></summary><p class="faint" style="margin:4px 0">For all of ' + esc(U.teamName(N.team)) + ': every device and email of the team follows these. ' + (!a.on && !a.mailTo ? 'Nothing is sent yet: these apply once you turn on phone alerts, notifications on a device, or email alerts. ' : '') + '<span id="net-akmsg" role="status"></span></p><table class="t"><thead><tr><th>Alert</th>' + cols.map(function (c) { return '<th class="c">' + c[1] + '</th>'; }).join('') + '</tr></thead><tbody>' +
        a.kinds.map(function (k) { return '<tr><td>' + esc(KL[k] || k) + '</td>' + cols.map(function (c) { return '<td class="c"><label class="fxak"><input type="checkbox" data-ak="' + esc(k) + '" data-ch="' + c[0] + '"' + ((mute[c[0]] || []).indexOf(k) < 0 ? ' checked' : '') + ' aria-label="' + esc(c[1].slice(c[1].indexOf(' ') + 1) + ': ' + (KL[k] || k)) + '"></label></td>'; }).join('') + '</tr>'; }).join('') +
        '</tbody></table><p class="faint">' + (a.avail && !a.on && !a.wp ? 'Phone: once alerts are on. ' : '') + (a.mail ? (a.mailTo ? 'Email: to ' + a.mailTo + ' address' + (a.mailTo > 1 ? 'es' : '') + ', in batches. ' : 'Email: turn it on for one of your confirmed sign-in emails (✉️ Sign-in emails, on this page). ') : '') + 'A new device signing in as your team always alerts.</p></details>';
    };
    var wireChoices = function (a) {
      var d = U.qs('#net-pkinds', box); if (!d) return;
      d.addEventListener('toggle', function () { if (d.open) box.dataset.kopen = 1; else delete box.dataset.kopen; });
      d.addEventListener('change', function () {
        var mute = {};   // only the channels shown here (the server keeps the other's choices)
        U.qsa('[data-ak]', d).forEach(function (c) { mute[c.dataset.ch] = mute[c.dataset.ch] || []; if (!c.checked) mute[c.dataset.ch].push(c.dataset.ak); });
        var pm = U.qs('#net-akmsg', d); pm.textContent = 'Saving…';
        reqp('POST', '/api/alerts', { mute: mute }).then(function (x) { if (x.s !== 200) { pm.textContent = '⚠️ ' + ((x.b && x.b.error) || 'Couldn\'t reach the server'); return; } a.mute = x.b.mute; pm.textContent = '✓ Saved'; });
      });
    };
    var paint = function (a) {
      if (a && !a.avail && (a.mail || a.wp)) { box.innerHTML = '<p class="muted">This league server doesn\'t send alerts through the ntfy app (whoever runs it starts it with <code>--ntfy</code> for that)' + (a.mail ? ', but it can email them: turn that on for one of your confirmed sign-in emails.' : '.') + '</p>' + choices(a); wireChoices(a); return; }
      if (!a || !a.avail) { box.innerHTML = '<p class="muted">This league server doesn\'t send phone alerts (whoever runs it starts it with <code>--ntfy</code> for that). The 🔔 alerts in the bell still pop up while the app is open in another tab.</p>'; return; }
      var what = '<p class="faint">What buzzes: trade offers and answers, reviews and votes, being outbid, your turn in the auction or draft, waiver results, lineup problems, NHL call-ups, send-downs and trades of your players, news of a player on your watch list (dropped, on a trading block, an NHL move), replies to your posts and the commissioner\'s notes, and a new device signing in as your team (choose below). Your own moves don\'t buzz your phone.</p>';
      if (!a.on) {
        box.innerHTML = '<p>Get what needs ' + esc(U.teamName(N.team)) + ' on your phone with the app closed, through the free <a href="https://ntfy.sh" target="_blank" rel="noopener">ntfy</a> app (no account).</p>' + what +
          '<p><button class="btn sm primary" type="button" id="net-pon">Turn on phone alerts</button> <span id="net-pmsg2" role="status"></span></p>' + choices(a);
      } else {
        // the steps for this phone only (twelfth usability test: an iPhone was shown both sets, and the orange Subscribe
        // button opens ntfy only on Android; on an iPhone the topic is pasted into the app)
        var ua = navigator.userAgent || '', ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), droid = /Android/.test(ua);
        var srvOwn = a.server && !/^https:\/\/ntfy\.sh\/?$/i.test(a.server);
        var topicLi = '<code style="word-break:break-all">' + esc(a.topic) + '</code> <button class="btn sm' + (ios ? ' primary' : ' ghost') + '" type="button" id="net-pcopy">Copy the topic</button>';
        var steps = ios ? '<li>Install <a href="https://apps.apple.com/app/ntfy/id1625396347" target="_blank" rel="noopener">ntfy from the App Store</a>.</li><li>Copy your team\'s topic: ' + topicLi + '</li><li>In ntfy tap <b>+</b>, paste the topic' + (srvOwn ? ', turn on <b>Use another server</b> and type <code>' + esc(a.server) + '</code>' : '') + ', then <b>Subscribe</b>.</li><li>Send a test.</li>'
          : droid ? '<li>Install <a href="https://play.google.com/store/apps/details?id=io.heckel.ntfy" target="_blank" rel="noopener">ntfy from Google Play</a>.</li><li>Tap <a class="btn sm primary" href="' + esc(href(a.app)) + '">Subscribe</a> (it opens ntfy with your team\'s topic).</li><li>Send a test.</li>'
          : '<li>On your phone, install ntfy: <a href="https://apps.apple.com/app/ntfy/id1625396347" target="_blank" rel="noopener">iPhone</a> · <a href="https://play.google.com/store/apps/details?id=io.heckel.ntfy" target="_blank" rel="noopener">Android</a>.</li><li>Open this page on the phone for one-tap steps, or add the topic in ntfy by hand' + (srvOwn ? ' (server <code>' + esc(a.server) + '</code>)' : '') + ': ' + topicLi + '</li><li>Send a test.</li>';
        box.innerHTML = '<p class="good">✓ On for ' + esc(U.teamName(N.team)) + ' since ' + esc(when(a.at)) + '.</p>' +
          '<ol style="padding-left:18px">' + steps + '</ol>' +
          (droid && !ios ? '<p class="small faint">Topic: ' + topicLi + '</p>' : '') +
          '<p>' + (ios || droid ? '' : '<a class="btn sm" href="' + esc(href(a.web)) + '" target="_blank" rel="noopener">Open on the web</a> ') + '<button class="btn sm" type="button" id="net-ptest">Send a test</button> <span id="net-pmsg2" role="status"></span></p>' + what +
          '<p class="faint">Anyone with the topic can read your alerts: keep it to ' + esc(U.teamAbbr(N.team)) + '\'s managers. <button class="btn sm ghost" type="button" id="net-pnewt">New topic</button> <button class="btn sm ghost" type="button" id="net-poff">Turn off</button></p>' + choices(a);
      }
      wireChoices(a);
      var msg = U.qs('#net-pmsg2', box), go = function (b, done) {
        reqp('POST', '/api/alerts', b).then(function (x) { if (x.s !== 200) { msg.textContent = '⚠️ ' + ((x.b && x.b.error) || 'Couldn\'t reach the server'); return; } done(x.b); });
      };
      var on = U.qs('#net-pon', box); if (on) on.addEventListener('click', function () { go({ on: true, site: location.origin + location.pathname }, function (b) { paint(b); todo(U.qs('#main')); U.toast('Phone alerts on: subscribe to the topic in ntfy'); }); });
      var off = U.qs('#net-poff', box); if (off) off.addEventListener('click', function () { if (confirm('Turn off phone alerts for ' + U.teamName(N.team) + '? Every phone subscribed to the topic stops getting them.')) go({ on: false }, function (b) { paint(b); U.toast('Phone alerts off'); }); });
      var nt = U.qs('#net-pnewt', box); if (nt) nt.addEventListener('click', function () { if (confirm('Make a new topic? Phones subscribed to the old one stop getting alerts: subscribe again with the new one.')) go({ renew: true, site: location.origin + location.pathname }, function (b) { paint(b); U.toast('New topic: subscribe to it in ntfy'); }); });
      var ts = U.qs('#net-ptest', box); if (ts) ts.addEventListener('click', function () { msg.textContent = 'Sending…'; go({ test: true }, function () { msg.textContent = '✓ Sent: it should show up on every phone subscribed to the topic.'; }); });
      var cp = U.qs('#net-pcopy', box); if (cp) cp.addEventListener('click', function () { U.copy(a.topic, 'Topic copied'); });
    };
    reqp('GET', '/api/alerts').then(function (r) { if (r.s === 200) paint(r.b); else box.innerHTML = '<p class="muted">Couldn\'t reach the server.</p>'; });
  }
  // notifications on this device (Web Push): the browser's own, no app to install. assets/push-sw.js shows them (a
  // scope of its own, so it never touches sw.js or the server's /api); the server encrypts each for this device only.
  var WP_SW = 'assets/push-sw.js', WP_SCOPE = 'assets/push/';
  var wpCan = function () { return typeof window !== 'undefined' && window.isSecureContext && 'serviceWorker' in navigator && typeof window.PushManager !== 'undefined' && typeof window.Notification !== 'undefined'; };
  var wpB64 = function (u8) { var s = ''; for (var i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  var wpU8 = function (b64) { var s = atob(String(b64).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(b64).length + 3) % 4)), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
  var wpReg = function () { return navigator.serviceWorker.getRegistration(WP_SCOPE).then(function (r) { return r && r.scope.indexOf('/' + WP_SCOPE) > 0 ? r : null; }); };
  function wpActive() {   // the helper registered and running (subscribing needs an active worker)
    return navigator.serviceWorker.register(WP_SW, { scope: WP_SCOPE }).then(function (reg) {
      if (reg.active) return reg;
      return new Promise(function (res, rej) {
        var w = reg.installing || reg.waiting; if (!w) return rej(new Error('the notification helper didn\'t start'));
        w.addEventListener('statechange', function () { if (w.state === 'activated') res(reg); else if (w.state === 'redundant') rej(new Error('the notification helper didn\'t install')); });
      });
    });
  }
  var wpSub = function () { return wpReg().then(function (r) { return r ? r.pushManager.getSubscription() : null; }); };
  // blocked or not: the Permissions API where there is one (some browsers' Notification.permission says "denied" for
  // a site that was never asked)
  var wpPerm = function () { try { return navigator.permissions.query({ name: 'notifications' }).then(function (x) { return x.state === 'prompt' ? 'default' : x.state; }, function () { return Notification.permission; }); } catch (e) { return Promise.resolve(Notification.permission); } };
  // a tap on a notification with the app already open: the helper says which page to show
  if (typeof navigator !== 'undefined' && navigator.serviceWorker && navigator.serviceWorker.addEventListener) navigator.serviceWorker.addEventListener('message', function (e) {
    var u = e.data && e.data.dpOpen; if (typeof u === 'string' && /^#\/[\w\-./?=&%+~,:]*$/.test(u)) location.hash = u;
  });
  var wpSeq = 0;   // the page redraws on live updates: an answer from before the latest action or load is dropped
  function devicePush(el) {
    var box = U.qs('#net-wpush', el); if (!box) return;
    var cur = function () { var b = U.qs('#net-wpush'); return b && document.contains(b) ? b : box; };
    var ua = navigator.userAgent || '', ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    var home = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    var head = '<h3 style="margin:0 0 4px">🔔 Notifications on this device</h3>';
    var say = function (t, cls) { var m = U.qs('#net-wpmsg', cur()); if (m) { m.className = cls || ''; m.textContent = t; } };
    var paint = function (w, local, perm) {
      box = cur();
      if (!w || !w.avail) { box.innerHTML = ''; return; }   // this server doesn't send them: the ntfy and email parts say what it does
      var devs = (w.devs || []).filter(function (d) { return !d.me; }), others = devs.length ? '<p class="faint">Also on for ' + devs.length + ' other device' + (devs.length > 1 ? 's' : '') + ' of your team: ' + devs.map(function (d) { return esc(d.dev || 'a browser'); }).join(', ') + '.</p>' : '';
      if (!wpCan()) {
        box.innerHTML = head + (ios && !home ? '<p>On an iPhone or iPad, notifications come to the app on the home screen: in Safari tap <b>Share</b>, then <b>Add to Home Screen</b>, open the app from the home screen and turn them on here.</p>'
          : '<p class="muted">This browser can\'t show notifications from the league' + (window.isSecureContext ? '' : ' (the page isn\'t on https)') + '. The ntfy app or email (below) can.</p>') + others;
        return;
      }
      var denied = perm === 'denied', on = w.on && !!local;
      box.innerHTML = head + (on ? '<p class="good">✓ On for this device: what needs ' + esc(U.teamName(N.team)) + ' shows up here with the app closed.</p>' +
          '<p><button class="btn sm" type="button" id="net-wptest">Send a test</button> <button class="btn sm ghost" type="button" id="net-wpoff">Turn off on this device</button> <span id="net-wpmsg" role="status"></span></p>'
        : denied ? '<p class="warn">Notifications are blocked for this site in this browser\'s settings. Allow them there (the site settings, Notifications), then reload this page.</p>'
        : '<p>The browser\'s own notifications, no app to install: what needs ' + esc(U.teamName(N.team)) + ' (the same choices as the phone alerts below), with the app closed. One device at a time: turn them on on each phone or computer you want them on.</p>' +
          '<p><button class="btn sm primary" type="button" id="net-wpon">Turn on for this device</button> <span id="net-wpmsg" role="status"></span></p>') + others +
        '<hr style="border:0;border-top:1px solid var(--line2);margin:12px 0">';
      var bOn = U.qs('#net-wpon', box), bOff = U.qs('#net-wpoff', box), bTest = U.qs('#net-wptest', box);
      if (bOn) bOn.addEventListener('click', function () {
        bOn.disabled = true; say('Asking the browser…'); ++wpSeq;
        Notification.requestPermission().then(function (p) {
          if (p !== 'granted') throw new Error(p === 'denied' ? 'Not allowed: the browser blocked notifications for this site' : 'Not turned on: the browser didn\'t allow notifications');
          return wpActive();
        }).then(function (reg) {
          return reg.pushManager.getSubscription().then(function (old) {   // one made with another league server's key can't be used
            var k = old && old.options && old.options.applicationServerKey;
            if (old && k && wpB64(new Uint8Array(k)) !== w.key) return old.unsubscribe().then(function () { return null; });
            return old;
          }).then(function (old) { return old || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: wpU8(w.key) }); });
        }).then(function (sub) {
          return reqp('POST', '/api/webpush', { sub: sub.toJSON() }).then(function (x) {
            if (x.s !== 200) { sub.unsubscribe(); throw new Error((x.b && x.b.error) || 'Couldn\'t reach the server'); }
            wpSeq++; paint(x.b, sub, 'granted'); U.toast('🔔 Notifications on for this device: send a test');
          });
        }).catch(function (e) { bOn.disabled = false; say('⚠️ ' + (e && e.message ? e.message : 'Couldn\'t turn them on'), 'bad'); });
      });
      if (bOff) bOff.addEventListener('click', function () {
        bOff.disabled = true; ++wpSeq;
        wpSub().then(function (s) { return s ? s.unsubscribe() : null; }).catch(function () { /* gone already */ }).then(function () {
          return reqp('POST', '/api/webpush', { off: true });
        }).then(function (x) { if (x.s !== 200) { bOff.disabled = false; say('⚠️ ' + ((x.b && x.b.error) || 'Couldn\'t reach the server'), 'bad'); return; } wpSeq++; paint(x.b, null, 'granted'); U.toast('Notifications off on this device'); });
      });
      if (bTest) bTest.addEventListener('click', function () {
        say('Sending…');
        reqp('POST', '/api/webpush', { test: true }).then(function (x) {
          if (x.s === 200) say('✓ Sent: it should show up on this device in a few seconds.', 'good');
          else if (x.s === 410) { load(); U.toast('⚠️ ' + x.b.error); }
          else say('⚠️ ' + ((x.b && x.b.error) || 'Couldn\'t reach the server'), 'bad');
        });
      });
    };
    var load = function () {
      var seq = ++wpSeq;
      reqp('GET', '/api/webpush').then(function (r) {
        if (seq !== wpSeq) return;
        if (r.s !== 200) { cur().innerHTML = ''; return; }
        if (!r.b.avail || !wpCan()) { paint(r.b, null); return; }
        Promise.all([wpSub().catch(function () { return null; }), wpPerm()]).then(function (a) {
          var local = a[0], perm = a[1];
          if (seq !== wpSeq) return;
          // the server has this device on but the browser no longer has the subscription (cleared, or notifications
          // blocked since): off on the server too, so nothing is sent into the void
          if (r.b.on && !local) reqp('POST', '/api/webpush', { off: true }).then(function (x) { paint(x.s === 200 ? x.b : r.b, null, perm); });
          else paint(r.b, local, perm);
        });
      });
    };
    load();
  }
  // the nightly build's feed (tools/app-server/feed.js): today the site's build reads the league from Fantrax; with
  // DP_LEAGUE_SERVER and DP_LEAGUE_KEY set it reads this server instead. The key is shown once and only reads the feed.
  function feedCard(el) {
    var box = U.qs('#net-feed', el); if (!box) return;
    var paint = function (f, key) {
      box.innerHTML = '<p>The site\'s nightly build reads every team\'s roster, contracts, lineup slots, picks, cap and the standings from Fantrax today. Once the league lives here, it reads them from this server instead: rosters, contracts and each week\'s locked lineups, nothing private (no max bids, queues, claims, offers or messages).</p>' +
        '<ul class="list-plain"><li><span>Feed key</span><span class="grow"></span>' + (f.on ? '✓ made ' + esc(ago(f.at)) + (f.used ? ' · last read ' + esc(ago(f.used)) : ' · <span class="faint">not read yet</span>') : '<span class="faint">none</span>') + '</li></ul>' +
        (key ? '<div class="callout good" role="status">The feed key: <code style="word-break:break-all">' + esc(key) + '</code> <button class="btn sm" type="button" id="net-fcopy">Copy</button><br>It isn\'t shown again. In the site\'s GitHub repository (Settings, Secrets and variables, Actions) add it as the secret <code>DP_LEAGUE_KEY</code>, and this server\'s address (<code>' + esc(base()) + '</code>) as the variable <code>DP_LEAGUE_SERVER</code>' + (/^https:/.test(base()) ? '' : ', once it runs on https (the build doesn\'t send the key over plain http)') + '. The next nightly build reads the league from here.</div>' : '') +
        '<p><button class="btn sm" type="button" id="net-fnew">' + (f.on ? 'New key' : 'Make a feed key') + '</button>' + (f.on ? ' <button class="btn sm ghost" type="button" id="net-foff">Remove the key</button>' : '') + ' <span id="net-fmsg" role="status"></span></p>' +
        '<p class="faint">A new key replaces the old one at once (update the secret). Without the secret and the variable the build keeps reading Fantrax.</p>';
      var msg = U.qs('#net-fmsg', box), go = function (b, done) {
        reqp('POST', '/api/feedkey', b).then(function (x) { if (x.s !== 200) { msg.textContent = '⚠️ ' + ((x.b && x.b.error) || 'Couldn\'t reach the server'); return; } done(x.b); });
      };
      U.qs('#net-fnew', box).addEventListener('click', function () {
        var doIt = function () { go({}, function (b) { paint({ on: true, at: b.at }, b.key); var cb = U.qs('#net-fcopy', box); if (cb) cb.focus(); }); };
        if (!f.on) return doIt();
        FX.ask('Make a new feed key?', '<p class="small">The old key stops working at once: the nightly build can\'t read the league until the secret DP_LEAGUE_KEY has the new one.</p>', 'Make the new key', doIt, { danger: true });
      });
      var off = U.qs('#net-foff', box); if (off) off.addEventListener('click', function () {
        FX.ask('Remove the feed key?', '<p class="small">The nightly build can\'t read the league from this server any more (it goes back to Fantrax once the variable DP_LEAGUE_SERVER is removed too).</p>', 'Remove it', function () { go({ off: true }, function () { paint({ on: false }); U.toast('Feed key removed'); }); }, { danger: true });
      });
      var cp = U.qs('#net-fcopy', box); if (cp) cp.addEventListener('click', function () { U.copy(key, 'Feed key copied'); });
    };
    reqp('GET', '/api/feedkey').then(function (r) { if (r.s === 200) paint(r.b); else box.innerHTML = '<p class="muted">Couldn\'t reach the server.</p>'; });
  }
  // a saved copy of the league: a commissioner's download, or a backup file from the server's backups folder (restore
  // drill 2026-12-13: a server backup was refused as "not a downloaded copy", so a new machine couldn't start from the
  // copy --backup-cmd had put somewhere safe)
  function readCopy(f, cb) {
    var rd = new FileReader();
    rd.onload = function () {
      var x = null; try { x = JSON.parse(rd.result); } catch (err) { /* not JSON */ }
      if (!x || !x.doc || !x.doc.slot || !(x.kind === 'dynasty-puck-league' || (typeof x.v === 'number' && 'setupAt' in x))) { cb('That file isn\'t a saved copy of the league (a download from 💾 Backups, or a file from the server\'s backups folder)'); return; }
      cb(null, { doc: x.doc, v: x.v, at: x.at || new Date(f.lastModified || Date.now()).toISOString() });
    };
    rd.onerror = function () { cb('Couldn\'t read the file'); };
    rd.readAsText(f);
  }
  // the commissioner goes back to one of the server's backups (the setup key too): every move since is undone for
  // everyone, nobody is signed out, and the league as it is now is kept in the backups first
  function restoreList(el) {
    var rbl = U.qs('#net-rbl', el); if (!rbl) return;
    reqp('GET', '/api/backups').then(function (r) {
      if (r.s !== 200) { rbl.innerHTML = '<p class="muted">' + esc((r.b && r.b.error) || 'Couldn\'t reach the server') + '</p>'; return; }
      var list = r.b.list || [], rs = r.b.restored;
      rbl.innerHTML = (rs ? '<p>Last restore: ' + esc(ago(rs.at)) + ', back to version ' + num(rs.v) + '.</p>' : '') +
        (list.length ? '<form novalidate id="net-rbf" class="fxform"><fieldset><legend>The server\'s backups, newest first</legend>' + list.map(function (b, i) {
          return '<label style="display:block;padding:5px 0"><input type="radio" name="net-rbp" value="' + esc(b.file) + '"' + (i === 0 ? ' checked' : '') + '> ' + esc(whenT(b.at)) + ' <span class="faint">(' + esc(ago(b.at)) + ', version ' + num(b.v) + (b.v === r.b.v ? ': the league as it is now' : '') + (b.before ? ': the league just before a restore' : '') + ')</span></label>';
        }).join('') + '</fieldset><label class="small" for="net-rbk">Setup key <span class="faint">(printed when the server was first started)</span></label><input id="net-rbk" type="password" autocomplete="off" style="width:100%"><p><button class="btn sm danger" type="submit">Go back to this copy</button> <span id="net-rbm" role="status"></span></p></form>' : '<p class="muted">No backups on the server yet.</p>') +
        '<p class="faint">If the app itself can\'t be opened, whoever runs the server can do the same with it stopped: <code>--restore latest</code> (docs/APP_GOING_LIVE.md).</p>';
      var fm = U.qs('#net-rbf', rbl); if (!fm) return;
      fm.addEventListener('submit', function (e) {
        e.preventDefault();
        var pick = (U.qs('input[name=net-rbp]:checked', fm) || {}).value, b = list.filter(function (x) { return x.file === pick; })[0], kin = U.qs('#net-rbk', fm), m = U.qs('#net-rbm', fm);
        if (!b) return;
        if (!kin.value.trim()) { m.textContent = '⚠️ Type the setup key'; kin.focus(); return; }
        FX.ask('Go back to the copy from ' + whenT(b.at) + '?', '<p class="small">The whole league goes back to version ' + num(b.v) + ': every move made since (lineups, adds and drops, claims, trades, bids, picks) is undone for everyone. Every team stays signed in, and the league as it is now is kept in the backups, so this can be undone too. A running auction or draft starts paused.</p>', 'Go back', function () {
          m.textContent = 'Going back…';
          reqp('POST', '/api/restore', { key: kin.value.trim(), file: b.file }).then(function (x) {
            if (x.s !== 200) { m.textContent = '⚠️ ' + ((x.b && x.b.error) || 'HTTP ' + x.s); return; }
            kin.value = '';
            var msg = '🛟 The league went back to version ' + num(x.b.from) + ' (the copy from ' + whenT(b.at) + ')' + (x.b.held && x.b.held.length ? '. The ' + x.b.held.join(' and the ') + ' start' + (x.b.held.length > 1 ? '' : 's') + ' paused' : '');
            m.textContent = '✅ ' + msg.replace(/^🛟 /, '');
            if (FX.toast) FX.toast(msg, null, null, 8000);
          });
        }, { danger: true });
      });
    });
  }
  function security(el, then) {   // then: once the table is drawn
    feedCard(el); restoreList(el);
    var dl = U.qs('#net-dl', el);
    if (dl) dl.onclick = function () {   // one handler, however often this runs
      var msg = U.qs('#net-dlmsg', el); msg.textContent = 'Getting it…';
      reqp('GET', '/api/export').then(function (x) {
        if (x.s !== 200) { msg.textContent = '⚠️ ' + ((x.b && x.b.error) || 'Couldn\'t reach the server'); return; }
        try {
          var a = document.createElement('a'), url = URL.createObjectURL(new Blob([JSON.stringify(x.b)], { type: 'application/json' }));
          a.href = url; a.download = 'dynasty-puck-league-v' + x.b.v + '-' + String(x.b.at).slice(0, 10) + '.json';
          document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
          msg.textContent = '✓ Saved (version ' + x.b.v + ')';
        } catch (err) { msg.textContent = '⚠️ This browser couldn\'t save the file'; }
      });
    };
    reqp('GET', '/api/security').then(function (r) {
      var bk = U.qs('#net-bk', el), b = r.s === 200 ? r.b.backup : null;
      if (bk && b) bk.innerHTML = '<ul class="list-plain"><li><span>Last backup on the server</span><span class="grow"></span>' + (b.last ? esc(ago(b.last)) + ' <span class="faint">(version ' + num(b.v) + ')</span>' : '<span class="faint">none yet</span>') + '</li>' +
        '<li><span>Copy off the machine</span><span class="grow"></span>' + (!b.cmd ? '<span class="faint">not set up</span>' : b.cmdOk === true ? '✓ ' + esc(ago(b.cmdAt)) : b.cmdOk === false ? '<span class="bad">⚠️ failed</span>' : '<span class="faint">waiting</span>') + '</li></ul>' +
        (b.cmdOk === false ? '<p class="bad">' + esc(b.cmdErr || '') + '</p>' : '') +
        '<p class="faint">The server keeps the last 30 (on setup, every 200 moves and once a day).' + (!b.cmd ? ' Whoever runs it can add <code>--backup-cmd</code> to copy each one elsewhere (docs/APP_GOING_LIVE.md).' : '') + '</p>';
      var box = U.qs('#net-sec', el), lg = U.qs('#net-signins', el); if (!box || r.s !== 200) { if (then) then(); return; }
      var T = r.b.teams || {};
      box.innerHTML = '<p class="hint">A new code replaces the team\'s old one at once (send it to the manager). Signing the team\'s devices out and clearing its PIN are for a lost phone or a forgotten PIN.</p><div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th>Devices</th><th>Last used</th><th>PIN, passkeys, emails</th><th></th></tr></thead><tbody>' +
        DP.E.teams.slice().sort(function (a, b) { return U.teamName(a).localeCompare(U.teamName(b)); }).map(function (t) {
          var x = T[t] || { devices: [] }, last = x.devices.map(function (d) { return d.used || d.since; }).sort().pop();
          var dv = (x.devices || []).slice().sort(function (p, q) { return String(q.used || q.since).localeCompare(String(p.used || p.since)); });
          return '<tr><td>' + FX.chip(t, { resp: true }) + '</td><td>' + (dv.length ? '<details class="fxdevs"><summary>' + dv.length + ' device' + (dv.length === 1 ? '' : 's') + '</summary><ul class="list-plain small">' + dv.map(function (d) { return '<li>' + esc(d.dev || 'a browser') + (d.commish ? ' <span class="badge">commissioner</span>' : '') + (d.wp ? ' <span title="notifications on">🔔</span>' : '') + '<br><span class="faint">used ' + esc(ago(d.used || d.since)) + (d.from ? ' · from ' + esc(d.from) : '') + '</span></li>'; }).join('') + '</ul></details>' : '<span class="faint">none</span>') + '</td><td class="small">' + (last ? esc(ago(last)) : '<span class="faint">never</span>') + '</td><td>' + (x.pin ? '<span title="team PIN on">🔒</span>' : '<span class="faint">–</span>') + (num(x.passkeys) ? ' <span title="' + num(x.passkeys) + ' passkey' + (x.passkeys === 1 ? '' : 's') + '">🔑' + num(x.passkeys) + '</span>' : '') + (num(x.emails) ? ' <span title="' + num(x.emails) + ' sign-in email' + (x.emails === 1 ? '' : 's') + '">✉️' + num(x.emails) + '</span>' : '') + '</td><td><button class="btn sm ghost" type="button" data-reissue="' + esc(t) + '" aria-label="New join code for ' + esc(U.teamName(t)) + '">New code</button></td></tr>';
        }).join('') + '<tr><td><b>Commissioner code</b></td><td></td><td></td><td></td><td><button class="btn sm ghost" type="button" data-reissue="_commish" aria-label="New commissioner code">New code</button></td></tr></tbody></table></div><div id="net-newcode"></div>';
      box.onclick = function (e) {   // one handler, however often the table is drawn again (after a new code, a tab coming back)
        var b = e.target.closest('[data-reissue]'); if (!b) return;
        var t = b.dataset.reissue, nm = t === '_commish' ? 'the commissioner code' : U.teamName(t);
        var M = ui.modal('<h2 style="margin-top:0">New join code: ' + esc(nm) + '</h2><p class="small">The old code stops working at once.</p><label class="small"><input type="checkbox" id="ri-out" checked> Also sign out every device signed in with it' + (t === N.team ? ' (not this one)' : '') + ' and remove ' + (t === '_commish' ? 'the commissioner\'s passkeys and sign-in emails' : 'the team\'s passkeys and sign-in emails, and turn off its phone alerts (its manager turns them on again, for a new topic)') + '</label><br>' + (t === '_commish' ? '' : '<label class="small"><input type="checkbox" id="ri-pin"> Also clear the team\'s PIN (a forgotten PIN)</label>') + '<p><button class="btn primary" type="button" id="ri-go">Make the new code</button> <button class="btn ghost" type="button" id="ri-no">Cancel</button></p>');
        U.qs('#ri-no', M).addEventListener('click', function () { ui.closeModal(); });
        U.qs('#ri-go', M).addEventListener('click', function () {
          reqp('POST', '/api/reissue', { team: t, signOut: U.qs('#ri-out', M).checked, clearPin: !!(U.qs('#ri-pin', M) || {}).checked }).then(function (x) {
            ui.closeModal();
            if (x.s !== 200) { U.toast('⚠️ ' + ((x.b && x.b.error) || 'HTTP ' + x.s)); return; }
            // the league hears about it (a lost phone, a new manager): the code itself, and how many of the team's devices
            // were signed in, never go on the board
            if (t !== '_commish' && FX.post) { FX.post('', '🛠️ The commissioner issued a new join code for ' + U.teamName(t) + ': its old code no longer works.', 1); FX.save(); }
            // (after the table is drawn again: a server that took longer than a moment wiped the new code away)
            security(el, function () {
              var nb = U.qs('#net-newcode', el); if (!nb) return;
              nb.innerHTML = '<div class="callout good small" role="status">New code for <b>' + esc(nm) + '</b>: <code>' + esc(x.b.code) + '</code> (' + num(x.b.signedOut) + ' device' + (x.b.signedOut === 1 ? '' : 's') + ' signed out' + (x.b.passkeysRemoved ? ', ' + num(x.b.passkeysRemoved) + ' passkey' + (x.b.passkeysRemoved === 1 ? '' : 's') + ' removed' : '') + (x.b.alertsOff ? ', phone alerts turned off' : '') + (x.b.emailsRemoved ? ', ' + num(x.b.emailsRemoved) + ' email' + (x.b.emailsRemoved === 1 ? '' : 's') + ' removed' : '') + '). ' + (t === '_commish' ? 'Keep it to yourself; it isn\'t shown again.' : 'Send it to the manager, privately; it isn\'t shown again. <button class="btn sm" type="button" id="net-ncopy">Copy message</button>') + '</div>';
              var cb = U.qs('#net-ncopy', nb); if (!cb) return;
              // the same message as the codes sent out when the league started: the link, the server, the code
              var one = 'Dynasty Puck shared league: open ' + location.origin + location.pathname + '#/app-net (server ' + base() + ') and join as ' + U.teamName(t) + ' with this new code: ' + x.b.code + '\nYour old code no longer works. Keep this one to yourself: anyone with it acts as your team. Add a PIN once you\'re in.';
              cb.addEventListener('click', function () {
                (navigator.clipboard ? navigator.clipboard.writeText(one) : Promise.reject()).then(function () { U.toast('Copied ' + U.poss(U.teamName(t)) + ' message'); }, function () { ui.modal('<h2 style="margin-top:0">Copy the message</h2><textarea readonly rows="6" style="width:100%" aria-label="Message with the new code">' + esc(one) + '</textarea><p><button class="btn" type="button" onclick="DP.ui.closeModal()">Done</button></p>'); var ta = U.qs('#modal textarea'); if (ta) ta.select(); });
              });
            });
          });
        });
      };
      if (lg) lg.innerHTML = (r.b.log || []).length ? '<div class="tbl-wrap"><table class="t"><thead><tr><th>When</th><th>What</th><th>Team</th><th>From</th></tr></thead><tbody>' + r.b.log.slice(0, 80).map(function (x) {
        var bad = /failed|blocked/.test(x.ev);
        return '<tr><td class="small nowrap">' + esc(ago(x.at)) + '</td><td class="small">' + (bad ? '⚠️ ' : '') + esc(x.ev) + (x.ev === 'joined' && x.how === 'passkey' ? ' with a passkey 🔑' : x.ev === 'joined' && x.how === 'email link' ? ' with an email link ✉️' : '') + (x.ev === 'joined' && x.commish ? ' <span class="badge">commissioner</span>' : '') + (x.passkeysRemoved || x.passkeys ? ' <span class="faint">(' + num(x.passkeysRemoved || x.passkeys) + ' passkey' + ((x.passkeysRemoved || x.passkeys) === 1 ? '' : 's') + ' removed)</span>' : '') + (x.cm ? ' (the commissioner code)' : '') + (x.why ? ' <span class="faint">(' + esc(x.why) + ')</span>' : '') + (x.ev === 'league restored' ? ' <span class="faint">(back to version ' + num(x.from) + ', now version ' + num(x.v) + ')</span>' : '') + (x.ev === 'new join code' ? ' <span class="faint">(' + num(x.signedOut) + ' device' + (x.signedOut === 1 ? '' : 's') + ' signed out' + (x.pinCleared ? ', PIN cleared' : '') + (x.alertsOff ? ', phone alerts off' : '') + ')</span>' : '') + (x.n !== undefined && /signed out/.test(x.ev) ? ' <span class="faint">(' + num(x.n) + ' device' + (x.n === 1 ? '' : 's') + ')</span>' : '') + (x.topic ? ' <span class="faint">(new alerts topic)</span>' : '') + (x.dev ? ' <span class="faint">' + esc(x.dev) + '</span>' : '') + (x.paths ? '<br><span class="faint">' + esc(x.paths) + '</span>' : '') + '</td><td>' + (x.team && DP.E.rosters[x.team] ? FX.chip(x.team, { short: true }) : '') + '</td><td class="small faint">' + esc(x.from || '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<p class="muted small">Nothing yet.</p>';
      if (then) then();
    });
  }
  DP.pages['app-net'] = {
    title: 'Shared league · app prototype',
    render: function (el) {
      var E = DP.E, me = DP.state.team, q = U.parseHash().q || {};
      if (q.ml) {
        try { history.replaceState(null, '', location.pathname + location.search + '#/app-net'); } catch (e) { /* old browser */ }
        setTimeout(function () { mailUse(q.srv, q.ml, q.k); }, 0);
      }
      var h = FX.head('🌐 Shared league', 'One shared league that every manager joins from their own phone or computer, instead of a sandbox on each device.');
      if (FX.shared()) {
        var on = N.online || {};
        if (N.status === 'signed out') {
          // the reason alone ("This device was signed out (…): join again" read twice next to the heading and the button)
          var why = String(N.err || '').replace(/^This device was signed out\s*/, '').replace(/:?\s*join again\b.*$/i, '').replace(/^\((.*)\)$/, '$1').trim();
          h += '<div class="callout warn" role="alert"><b>🔒 This device is signed out</b>' + (why ? ' (' + esc(why) + ')' : '') + '. Join again with your team\'s join code, a passkey, or an emailed sign-in link. <button class="btn sm" type="button" id="net-rejoin">Join again</button></div>';
        }
        // signed out: only what this device knows (no "Connected", no cards that need a sign-in to load)
        var so = N.status === 'signed out';
        var nc = null; try { nc = N.commish && JSON.parse(sessionStorage.getItem(NEWCODES) || 'null'); } catch (x) { nc = null; }
        if (nc && nc.codes && Date.now() - nc.at < 6 * 3600e3) h += '<div class="card" style="margin-top:0;border-color:var(--good)" id="net-newc"><h2>🔑 The new join codes</h2><p class="small">You started the league over: every team has a new code and every device was signed out. This device is signed back in as the commissioner. Send each manager their code now; once you hide this card the codes aren\'t shown again (a lost one is replaced with New code on this page).</p><div id="net-newcodes"></div><p><button class="btn sm" type="button" id="net-newhide">I\'ve sent them: hide the codes</button></p></div>';
        if (!so) h += '<div class="card" id="net-todo" hidden style="margin-top:0;border-color:var(--good)"></div>';
        h += '<div class="grid g2"><div class="card"><h2>' + (so ? 'This device' : 'Connected') + '</h2><ul class="list-plain small">' +
          '<li><span>League</span><span class="grow"></span><b>' + esc(cfg.name || 'Dynasty Puck') + '</b></li>' +
          '<li><span>Server</span><span class="grow"></span><code>' + esc(base()) + '</code></li>' +
          '<li><span>You are</span><span class="grow"></span>' + U.teamBadge(N.team, 'sm') + ' ' + esc(U.teamName(N.team)) + (N.commish ? ' <span class="badge good">commissioner</span>' : '') + '</li>' +
          '<li><span>Status</span><span class="grow"></span>' + FX.netChip() + '</li>' +
          '<li><span>League version</span><span class="grow"></span>' + num(N.v) + ' <span class="faint">(' + (so ? 'the last this device saw' : 'every saved move adds one') + ')</span></li>' +
          (so ? '' : '<li><span>Saved from this device</span><span class="grow"></span>' + N.changes + ' move' + (N.changes === 1 ? '' : 's') + ' this visit</li>') + '</ul>' +
          (so ? '<p class="small"><button class="btn sm ghost" type="button" id="net-leave">Leave this league on this device</button> <span class="faint">(goes back to your own sandbox; join again with your code)</span></p>' : '<p class="small faint">Signing out is under 🔒 Your sign-in.</p>') + '</div>' +
          (so ? '</div>' :
          '<div class="card"><h2>🔒 Your sign-in</h2><div id="net-mine" class="small"><p class="muted">Loading…</p></div></div></div>' +
          '<div class="grid g2" style="margin-top:14px"><div class="card" id="net-alerts"><h2>📲 Phone and email alerts</h2><div id="net-wpush" class="small"></div><div id="net-push" class="small"><p class="muted">Loading…</p></div></div>' +
          '<div class="card"><h2>Who\'s here</h2><div id="net-who" class="small"><p class="muted">Loading…</p></div></div></div>' +
          (N.commish ? '<div class="card" style="margin-top:14px"><h2>🔑 Teams\' access <span class="badge">commissioner</span></h2><div id="net-sec" class="small"><p class="muted">Loading…</p></div></div>' : '') +
          (N.commish ? '<div class="card" style="margin-top:14px"><h2>💾 Backups <span class="badge">commissioner</span></h2><div id="net-bk" class="small"><p class="muted">Loading…</p></div><p><button class="btn sm" type="button" id="net-dl">⬇️ Download a copy of the league</button> <span id="net-dlmsg" class="small" role="status"></span></p><p class="small faint">Keep one somewhere safe now and then: if the server\'s machine is lost, a new server starts from it (set the league up from a saved copy). Other teams\' max bids and draft queues aren\'t in it.</p><details id="net-rb" style="margin-top:8px"><summary><b>Go back to an earlier copy</b> <span class="small muted">(undoes every move made since; everyone stays signed in)</span></summary><div id="net-rbl" class="small" style="margin-top:8px"><p class="muted">Loading…</p></div></details></div>' : '') +
          (N.commish ? '<div class="card" style="margin-top:14px"><h2>📡 Nightly data build <span class="badge">commissioner</span></h2><div id="net-feed" class="small"><p class="muted">Loading…</p></div></div>' : '') +
          (N.commish ? '<details class="card" style="margin-top:14px"><summary><b>Start the league over</b> <span class="small muted">(new codes for every team; the old league is kept in the server\'s backups)</span></summary><form novalidate id="net-over" class="fxform" style="margin-top:8px"><label class="small" for="net-okey">Setup key <span class="faint">(printed when the server started)</span></label><input id="net-okey" type="password" autocomplete="off" style="width:100%"><fieldset class="small" style="margin-top:8px"><legend>Start from</legend><label><input type="radio" name="net-ofrom" value="fresh" checked> the real league as of ' + esc(U.builtText()) + '</label><br><label><input type="radio" name="net-ofrom" value="now"> the shared league as it is now (only the codes change)</label><br><label><input type="radio" name="net-ofrom" value="file"> a saved copy (downloaded under 💾 Backups, or a file from the server\'s backups folder)</label> <input type="file" id="net-ofile" accept=".json,application/json" aria-label="The saved copy of the league"></fieldset><p><button class="btn sm" type="submit">Start over</button> <span id="net-omsg" class="small" role="status"></span></p></form><div id="net-ocodes"></div></details>' : '') +
          (N.commish ? '<div class="card" style="margin-top:14px"><h2>Sign-in record</h2><div class="hint">Every join (with a code, a passkey or an email link), failed attempt, PIN change, passkey or email added or removed, new code and sign-out (newest first; addresses shortened).</div><div id="net-signins"><p class="muted small">Loading…</p></div></div>' : '') +
          '<div class="card" style="margin-top:14px"><h2>League activity</h2><div class="hint">Every saved move, newest first, with the team that made it. The server keeps them all, so any move can be traced and reversed.</div><div id="net-log"><p class="muted small">Loading…</p></div></div>');
        el.innerHTML = h + FX.sandboxNote(); FX.wire(el);
        if (U.qs('#net-leave', el)) U.qs('#net-leave', el).addEventListener('click', function () { if (confirm('Leave the shared league on this device? Your moves stay saved on the server; you can join again with your code.')) FX.netLeave(); });
        // join again right here: the device stays a (signed-out) member of this league until the new code works; it
        // never falls back to a private sandbox that looks like the league (tenth usability test)
        var rj = U.qs('#net-rejoin', el); if (rj) rj.addEventListener('click', function () { FX.netRejoin(); });
        mySignIn(el); devicePush(el); phoneAlerts(el); if (N.commish) security(el);
        if (!so) todo(el);
        // ?go=alerts (the bell's link): straight to the alerts card with its choices open; it sat 2,300 px down a phone,
        // under the sign-in cards (13th usability test). Again once the cards above have loaded and grown.
        if (q.go === 'alerts' && U.qs('#net-alerts', el)) {
          var pk = U.qs('#net-push', el); if (pk) pk.dataset.kopen = 1;
          var toAl = function () { var c = U.qs('#net-alerts', el); if (c && c.isConnected) c.scrollIntoView({ block: 'start' }); };
          setTimeout(toAl, 30); setTimeout(toAl, 900);
          try { history.replaceState(null, '', location.pathname + location.search + '#/app-net'); } catch (e) { /* old browser */ }
        }
        if (U.qs('#net-newcodes', el)) {
          showCodes(U.qs('#net-newcodes', el), nc, nc.cm, true);
          U.qs('#net-newhide', el).addEventListener('click', function () { if (!confirm('Hide the new codes? They aren\'t shown again.')) return; try { sessionStorage.removeItem(NEWCODES); } catch (x) { /* ignore */ } var c = U.qs('#net-newc', el); if (c) c.remove(); var f = U.qs('#main'); if (f) f.focus(); });
        }
        var of = U.qs('#net-over', el);
        if (of) of.addEventListener('submit', function (e) {
          e.preventDefault();
          var m = U.qs('#net-omsg', el), from = (U.qs('input[name=net-ofrom]:checked', el) || {}).value, fresh = from === 'fresh', f = (U.qs('#net-ofile', el).files || [])[0];
          if (from === 'file' && !f) { m.textContent = '⚠️ Choose the downloaded copy first'; return; }
          var go = function (src) {
            if (!confirm('Start the league over for everyone' + (src ? ' from the copy saved ' + when(src.at) + ' (version ' + src.v + ')' : '') + '? Every device is signed out and every team gets a new code.')) return;
            m.textContent = 'Starting over…';
            N.restarting = true;   // the server signs every device out: not a "you were signed out" screen for this one
            FX.netSetup(base(), U.qs('#net-okey', el).value, cfg.name, true, fresh, N.team, src ? src.doc : null, src ? src.at : null).then(function (r) {
              if (r.err) { N.restarting = false; m.textContent = '⚠️ ' + r.err; return; }
              // keep the new codes for this tab (they're shown once, on the Shared league page, until the commissioner
              // hides them), then sign this device back in with the commissioner code. The page used to redraw as signed
              // out at once and the codes were never seen: nobody could join. Eleventh usability test.
              try { sessionStorage.setItem(NEWCODES, JSON.stringify({ codes: r.codes, url: r.url, cm: N.team, at: Date.now() })); } catch (x) { /* private mode: shown below instead */ }
              m.textContent = '✅ Started over. Signing this device back in as the commissioner…';
              showCodes(U.qs('#net-ocodes', el), r, N.team);
              FX.netJoin(r.url, r.codes._commish).then(function (e) { if (e) { N.restarting = false; m.textContent = '✅ Started over. Join with the commissioner code below (' + (e.error || e) + ').'; } });
            });
          };
          if (from !== 'file') { go(null); return; }
          readCopy(f, function (err, x) { if (err) m.textContent = '⚠️ ' + err; else go(x); });
        });
        reqp('GET', '/api/who').then(function (r) {
          var box = U.qs('#net-who', el); if (!box || r.s !== 200) return;
          N.joined = {}; (r.b.joined || []).forEach(function (t) { N.joined[t] = 1; });
          if (!Object.keys(N.online || {}).length) N.online = r.b.online || {};
          FX.netWho(box);
        });
        reqp('GET', '/api/log?n=60').then(function (r) {
          var box = U.qs('#net-log', el); if (!box || r.s !== 200) return;
          box.innerHTML = r.b.length ? '<div class="tbl-wrap"><table class="t"><thead><tr><th>When</th><th>Team</th><th>What</th><th class="num">#</th></tr></thead><tbody>' + r.b.map(function (c) {
            return '<tr><td class="small nowrap">' + esc(ago(c.at)) + '</td><td>' + (DP.E.rosters[c.team] ? FX.chip(c.team, { short: true }) : c.team === 'clock' ? '🕐 League clock' : esc(c.team)) + '</td><td class="small">' + esc(c.label || '(a change)') + '</td><td class="num small faint">' + num(c.v) + '</td></tr>';
          }).join('') + '</tbody></table></div>' : '<p class="muted small">No moves yet.</p>';
        });
        return;
      }
      var here = location.protocol === 'file:' ? '' : location.origin;
      var how = '<details class="card" style="margin-top:14px"><summary><b>How a shared league works</b></summary><ol class="small">' +
        '<li>The commissioner runs the <b>league server</b>: a small program that keeps the one copy of the league everyone shares (<code>node tools/app-server/server.js</code>, nothing to install; a free web host can run the same file).</li>' +
        '<li>The commissioner starts the league from here and gets a <b>join code for each team</b>, sent to each manager privately.</li>' +
        '<li>Each manager opens this page once, types the server address and their code, and from then on acts as their team on any device.</li>' +
        '<li>Every lineup, add, drop, claim, trade, vote, bid and pick is saved on the server and shows up for everyone within a second or two. If two managers go for the same thing at the same moment (one free agent, one auction lot), the first one counts and the second gets a message, so nothing is silently overwritten.</li>' +
        '<li>The server checks every move against the league rules, runs the league clock (waivers, offer expiry, the auction and draft clocks) with nobody online, and keeps each team\'s waiver claims, trade offers, max bids and draft queue private.</li>' +
        '<li>No AI managers: every team is a person. The model\'s read on a trade still shows, labelled as the model\'s guess.</li></ol>' +
        '<p class="small faint">This is a working prototype. Before the league moved onto it for real it would need a host on https and a mail account for its sign-in emails (see docs/APP_GOING_LIVE.md).</p></details>';
      // just signed out (Sign out this device): say where that left this device (eleventh usability test)
      var left = null; try { left = JSON.parse(sessionStorage.getItem('fxnetleft') || 'null'); } catch (e) { left = null; }
      if (left) h += '<div class="callout info small" id="net-left" role="status">👋 ' + (left.all ? 'Every ' + esc(U.teamAbbr(left.team || '')) + ' device was signed out' : 'This device is signed out') + ' of the shared league' + (left.url ? ' (' + esc(left.url) + ')' : '') + '. Your team\'s moves are still in the league. What this device shows now is a <b>practice sandbox</b> of its own: nothing here reaches the league. Join again below with your team\'s code.</div>';
      h += '<div class="grid g2"><div class="card"><h2>Join your league</h2><form novalidate id="net-join" class="fxform">' +
        '<label class="small" for="net-url">League server address</label><input id="net-url" type="url" placeholder="https://… or http://localhost:8800" value="' + esc(here) + '" style="width:100%">' +
        '<label class="small" for="net-code">Your team\'s join code <span class="faint">(from the commissioner)</span></label><input id="net-code" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="e.g. K7MPQ-R3XTA" style="width:100%">' +
        '<div id="net-pinrow" hidden><label class="small" for="net-pin">Your team\'s PIN</label><input id="net-pin" type="password" autocomplete="current-password" inputmode="text" style="width:100%"></div>' +
        '<p><button class="btn primary" type="submit">Join</button> <span id="net-jmsg" class="small" role="status"></span></p></form>' +
        (pkCan() ? '<p class="small" id="net-pkrow">Added a passkey before? <button class="btn sm" type="button" id="net-pk">🔑 Sign in with a passkey</button> <span class="faint">(no code needed)</span><br><span id="net-pkmsg2" role="status"></span></p>' : '') +
        '<details class="small" id="net-mlbox" hidden><summary>✉️ Email me a sign-in link</summary><form novalidate id="net-mlf" class="fxform"><label for="net-mle">Your email <span class="faint">(one you confirmed in the app)</span></label><input id="net-mle" type="email" autocomplete="email" style="width:100%"><p><button class="btn sm" type="submit">Send the link</button> <span id="net-mlmsg" role="status"></span></p></form></details></div>' +
        '<details class="card" id="net-setupc" open><summary><b>Commissioner: start the shared league</b></summary><form novalidate id="net-setup" class="fxform" style="margin-top:8px">' +
        '<label class="small" for="net-surl">League server address</label><input id="net-surl" type="url" value="' + esc(here) + '" style="width:100%">' +
        '<label class="small" for="net-key">Setup key <span class="faint">(the server prints it when it starts)</span></label><input id="net-key" type="password" autocomplete="off" spellcheck="false" style="width:100%">' +
        '<label class="small" for="net-name">League name</label><input id="net-name" type="text" value="Dynasty Puck" style="width:100%">' +
        '<label class="small" for="net-cm">Your team (the commissioner\'s)</label><select id="net-cm"><option value=""' + (me ? '' : ' selected') + ' disabled>Pick your team</option>' + E.teams.slice().sort(function (a, b) { return U.teamName(a).localeCompare(U.teamName(b)); }).map(function (t) { return '<option value="' + esc(t) + '"' + (t === me ? ' selected' : '') + '>' + esc(U.teamName(t)) + '</option>'; }).join('') + '</select>' +
        '<fieldset class="small" style="margin-top:8px"><legend>Start from</legend><label><input type="radio" name="net-from" value="fresh" checked> the real league as of ' + esc(U.builtText()) + ' (rosters, contracts, picks)</label><br><label><input type="radio" name="net-from" value="mine"> this device\'s sandbox as it is now</label><br><label><input type="radio" name="net-from" value="file"> a saved copy of the league (a new server after the old machine was lost: a download from 💾 Backups, or a file from the old server\'s backups)</label> <input type="file" id="net-sfile" accept=".json,application/json" aria-label="The saved copy of the league"></fieldset>' +
        '<p><button class="btn" type="submit">Start the shared league</button> <span id="net-smsg" class="small" role="status"></span></p></form><div id="net-codes"></div></details></div>' + how;
      el.innerHTML = h + FX.sandboxNote(); FX.wire(el);
      if (here) req('GET', '/api/status', null, here).then(function (r) {
        // the email-link box: shown when this server sends emails, or when no league server answers here (one elsewhere may)
        var mb = U.qs('#net-mlbox', el); if (mb) mb.hidden = r.s === 200 && r.b && r.b.setup ? !r.b.mail : false;
        var c = U.qs('#net-setupc', el); if (!c || r.s !== 200 || !r.b || !r.b.setup) return;
        c.open = false;
        U.qs('summary', c).innerHTML = '<b>Commissioner</b> <span class="small muted">(this server already runs "' + esc(r.b.name || 'a league') + '": join with your code; to start it over, join as the commissioner and use "Start the league over")</span>';
      }, function () { var mb = U.qs('#net-mlbox', el); if (mb) mb.hidden = false; /* no server here: the setup form stays open */ });
      U.qs('#net-join', el).addEventListener('submit', function (e) {
        e.preventDefault();
        var m = U.qs('#net-jmsg', el); m.textContent = 'Joining…';
        FX.netJoin(U.qs('#net-url', el).value, U.qs('#net-code', el).value, U.qs('#net-pin', el).value).then(function (err) {
          if (err && err.needPin) { U.qs('#net-pinrow', el).hidden = false; U.qs('#net-pin', el).focus(); m.textContent = '🔒 ' + (U.teamName(err.team) || 'This team') + ' has a PIN: ' + (/wrong/.test(err.error) ? 'that one was wrong' + (err.left !== undefined ? ' (' + err.left + ' more ' + (err.left === 1 ? 'try' : 'tries') + ' before a wait)' : '') + '. Forgot it? The commissioner can clear it.' : 'type it and Join'); return; }
          if (err) m.textContent = '⚠️ ' + err;
        });
      });
      U.qs('#net-mlf', el).addEventListener('submit', function (e) {
        e.preventDefault();
        var m = U.qs('#net-mlmsg', el); m.textContent = 'Sending…';
        FX.netMailLink(U.qs('#net-url', el).value, U.qs('#net-mle', el).value).then(function (x) { m.textContent = x.err ? '⚠️ ' + x.err : '✉️ ' + x.msg; });
      });
      var pkb = U.qs('#net-pk', el);
      if (pkb) pkb.addEventListener('click', function () {
        var m = U.qs('#net-pkmsg2', el) || U.qs('#net-jmsg', el); m.textContent = 'Follow your device\'s prompt…'; pkb.disabled = true;
        FX.netPasskeySignIn(U.qs('#net-url', el).value).then(function (err) { pkb.disabled = false; if (err) m.textContent = '⚠️ ' + err; });
      });
      U.qs('#net-setup', el).addEventListener('submit', function (e) {
        e.preventDefault();
        var m = U.qs('#net-smsg', el), cm = U.qs('#net-cm', el).value, from = (U.qs('input[name=net-from]:checked', el) || {}).value, fresh = from === 'fresh', sf = (U.qs('#net-sfile', el).files || [])[0];
        if (!cm) { m.textContent = '⚠️ Pick your team first (the commissioner\'s)'; U.qs('#net-cm', el).focus(); return; }
        if (from === 'file' && !sf) { m.textContent = '⚠️ Choose the saved copy first'; return; }
        if (from === 'file') { readCopy(sf, function (err, x) { if (err) m.textContent = '⚠️ ' + err; else go(x); }); return; }
        go(null);
        function go(src) {
        m.textContent = 'Starting…';
        DP.state.team = cm;
        FX.netSetup(U.qs('#net-surl', el).value, U.qs('#net-key', el).value, U.qs('#net-name', el).value, false, fresh, cm, src ? src.doc : null, src ? src.at : null).then(function (r) {
          if (r.err) { m.textContent = '⚠️ ' + (/already set up/.test(r.err) ? 'This server already has a league. To replace it, join as the commissioner and use "Start the league over" on this page.' : r.err); return; }
          m.textContent = '✅ The league is open.';
          U.qs('#net-key', el).value = '';
          showCodes(U.qs('#net-codes', el), r, cm);
          var nt = U.qs('.fxnote', el); if (nt) nt.outerHTML = '<p class="small faint fxnote">🌐 The shared league is open on the server. This device is still in its own sandbox until you join: send each manager their code, then press "Join now".</p>';
        });
        }
      });
    }
  };
})();
