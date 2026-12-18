/* Dynasty Puck HQ (staging) - the Auction room: the league's own live free-agent auction, built to replace
   CouchManagers. Every manager signs in with their team's password and bids from any phone or computer; the auction
   server (tools/auction-server) keeps the one true copy, runs the clocks and pushes every bid to everyone at once.
   A practice room runs the same rules in this browser against bots. Rules engine: auction-core.js (window.DPA). */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, A = window.DPA;
  DP.pages = DP.pages || {};
  if (!A) return;
  var fm = A.fmtM;

  // ================================================================== the connection and the live copy of the auction
  var CK = 'aur_conn', PK = 'aur_practice';
  var AU = DP.AU = { conn: U.store.get(CK, null), v: null, pool: {}, pv: -1, log: [], seq: 0, off: 0, live: 'off', err: '', S: null };
  var subs = [], gen = 0, pollT = null, retryT = null, backoff = 1000, practT = null, saveT = null;
  AU.now = function () { return Date.now() + AU.off; };
  AU.on = function (fn) { subs.push(fn); };
  function emit() { AU.S = null; subs = subs.filter(function (f) { try { return f() !== false; } catch (e) { console.error(e); return true; } }); }
  // the auction as the rules engine sees it (other teams' max bids are never in it)
  AU.state = function () {
    if (!AU.v) return null;
    if (!AU.S) { AU.S = A.fromView(AU.v, AU.pool); AU.S.log = AU.log; }
    return AU.S;
  };
  AU.me = function () { return (AU.v && AU.v.me) || (AU.conn && AU.conn.me) || { t: null, c: false }; };
  AU.isCm = function () { return !!AU.me().c; };
  function saveConn() { if (AU.conn) U.store.set(CK, AU.conn); else U.store.del(CK); }
  function cleanUrl(u) {
    u = String(u || '').trim().replace(/\/+$/, '').replace(/\/api$/, '');
    if (!u) return '';
    if (!/^https?:\/\//i.test(u)) u = (/^(localhost|127\.|\[::1\]|\d+\.\d+\.\d+\.\d+)/.test(u) ? 'http://' : 'https://') + u;
    return u;
  }
  AU.cleanUrl = cleanUrl;

  function api(method, path, body, url, token) {
    var c = AU.conn || {}, base = url || c.url, tok = token === undefined ? c.token : token, h = {};
    if (!base) return Promise.resolve({ ok: false, http: 0, err: 'No auction server address yet' });
    if (tok) h.Authorization = 'Bearer ' + tok;
    if (body !== undefined) h['Content-Type'] = 'application/json';
    var ctl = window.AbortController ? new AbortController() : null, tm = ctl ? setTimeout(function () { ctl.abort(); }, 20000) : null;
    return fetch(base + path, { method: method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then(function (r) {
        clearTimeout(tm);
        var ct = r.headers.get('content-type') || '';
        return (/json/.test(ct) ? r.json() : r.text().then(function (t) { return { ok: r.ok, text: t }; })).then(function (j) {
          j = j && typeof j === 'object' ? j : { ok: r.ok };
          j.http = r.status;
          if (r.status === 401 && tok && !url && AU.conn && AU.conn.token === tok) signedOut(j.err);
          return j;
        });
      }, function () {
        clearTimeout(tm);
        var mixed = location.protocol === 'https:' && /^http:/.test(base) && !/^http:\/\/(localhost|127\.)/.test(base);
        return { ok: false, http: 0, err: mixed ? 'This page is on https, so the browser blocks an http:// server. The auction server needs an https address' : 'Can\'t reach the auction server at ' + base + '. Check your connection (or the address)' };
      });
  }
  AU.api = api;
  function signedOut(why) {
    if (!AU.conn) return;
    AU.conn.token = null; AU.conn.me = null; saveConn();
    stop(); AU.v = null; AU.live = 'out'; AU.err = why || 'Your sign-in ended';
    emit();
  }

  // a new copy of the auction from the server. Returns 'reset' when it's a different auction (set up again, or a
  // backup restored): the log and pool are then fetched again from the start
  function setView(v, log, live) {
    if (!v) return '';
    if (v.now) AU.off = v.now - Date.now();
    var pv = AU.v, same = !!pv && v.id === pv.id && v.created === pv.created;
    // an older copy of this auction that arrived late (your own move's reply after the live stream had moved on, with
    // 14 people bidding at once): keep any log lines it brings, ignore the rest. A restore always raises v, so only a
    // newer copy whose log went backwards is a reset (found by the 14-browser test: the late reply wiped the page)
    if (same && v.v < pv.v) { if (log) addLog(log); return ''; }
    var reset = !!pv && (!same || v.seq < AU.seq);
    if (reset) { AU.log = []; AU.seq = 0; AU.pv = -1; AU.pool = {}; }
    AU.v = v;
    if (log && !reset) addLog(log);
    if (live && pv && !reset) alerts(pv, v);
    return reset ? 'reset' : 'ok';
  }
  function addLog(list) {
    list.forEach(function (e) {
      if (e.s <= AU.seq) return;
      AU.log.push(e); AU.seq = e.s;
      if (e.us) A.markUndone(AU.log, e);
    });
  }
  function loadPool(my) {
    return api('GET', '/api/pool').then(function (j) { if (my === gen && j.ok) { AU.pool = j.pool || {}; AU.pv = j.pv; } return j.ok; });
  }
  function catchUp(my) {
    return api('GET', '/api/log?after=' + AU.seq).then(function (j) {
      if (my !== gen || !j.ok) return false;
      addLog(j.log || []);
      return j.more && j.log && j.log.length ? catchUp(my) : true;
    });
  }
  function refresh(my) {
    return api('GET', '/api/state').then(function (j) {
      if (my !== gen) return false;
      if (!j.ok) { if (j.http !== 401) { AU.live = 'down'; AU.err = j.err || 'The server didn\'t answer'; emit(); } return false; }
      setView(j.view);
      var steps = [];
      if (AU.pv !== j.view.pv) steps.push(loadPool(my));
      if (AU.seq < j.view.seq) steps.push(catchUp(my));
      return Promise.all(steps).then(function () { if (my !== gen) return false; if (AU.live !== 'live') AU.live = AU.es ? 'live' : 'polling'; AU.err = ''; emit(); return true; });
    });
  }
  function openStream(my) {
    if (!window.EventSource || my !== gen) return;
    api('POST', '/api/ticket', {}).then(function (j) {
      if (my !== gen) return;
      if (!j.ok) { retry(my); return; }
      var es = new EventSource(AU.conn.url + '/api/events?ticket=' + encodeURIComponent(j.ticket) + '&seq=' + AU.seq);
      AU.es = es;
      es.addEventListener('s', function (ev) {
        if (my !== gen) { es.close(); return; }
        var d; try { d = JSON.parse(ev.data); } catch (e) { return; }
        backoff = 1000;
        if (setView(d.view, d.log, true) === 'reset') { es.close(); AU.es = null; refresh(my).then(function (ok) { if (ok) openStream(my); }); return; }
        AU.live = 'live'; AU.err = '';
        var steps = [];
        if (d.more) steps.push(catchUp(my));
        if (AU.pv !== d.view.pv) steps.push(loadPool(my));
        if (steps.length) Promise.all(steps).then(function () { if (my === gen) emit(); });
        emit();
      });
      es.onerror = function () {
        es.close(); if (AU.es === es) AU.es = null;
        if (my !== gen) return;
        AU.live = 'reconnecting'; emit(); retry(my);
      };
    });
  }
  function retry(my) {
    clearTimeout(retryT);
    retryT = setTimeout(function () { if (my !== gen) return; refresh(my).then(function (ok) { if (ok && my === gen && !AU.es) openStream(my); else if (my === gen) retry(my); }); }, backoff);
    backoff = Math.min(30000, backoff * 2);
  }
  function stop() {
    gen++;
    if (AU.es) { AU.es.close(); AU.es = null; }
    clearInterval(pollT); clearTimeout(retryT); clearInterval(practT); pollT = practT = null;
  }
  AU.start = function () {
    stop();
    var c = AU.conn, my = gen;
    if (!c) { AU.v = null; AU.live = 'off'; emit(); return; }
    if (c.mode === 'practice') { practiceStart(); return; }
    if (!c.token) { AU.v = null; AU.live = 'out'; emit(); return; }
    AU.live = 'connecting'; emit();
    refresh(my).then(function (ok) { if (ok && my === gen) openStream(my); else if (my === gen) retry(my); });
    // a check every 20 s whatever happens: a phone that slept, a proxy that cut the stream without saying so
    pollT = setInterval(function () {
      if (my !== gen) return;
      if (!AU.es || AU.es.readyState === 2) refresh(my).then(function (ok) { if (ok && my === gen && !AU.es) openStream(my); });
      else if (Date.now() - (AU.lastFull || 0) > 60000) { AU.lastFull = Date.now(); refresh(my); }
    }, 20000);
  };
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible' || !AU.conn || AU.conn.mode !== 'server' || !AU.conn.token) return;
    if (!AU.es || AU.es.readyState === 2) AU.start(); else refresh(gen);
    if (document.title.charAt(0) === '•') document.title = document.title.replace(/^• /, '');
  });
  window.addEventListener('online', function () { if (AU.conn && AU.conn.mode === 'server' && AU.conn.token) AU.start(); });

  // a move: {type, ...}. Resolves {ok, err}
  AU.act = function (a) {
    var c = AU.conn;
    if (!c) return Promise.resolve({ ok: false, err: 'Sign in first' });
    if (c.mode === 'practice') {
      var P = AU.P; if (!P) return Promise.resolve({ ok: false, err: 'Start the practice room first' });
      var r = A.apply(P, { at: Date.now(), by: { t: c.me.t, c: 1 }, a: a });
      if (r.ok) { savePractice(); syncPractice(); emit(); }
      return Promise.resolve(r);
    }
    return api('POST', '/api/act', { a: a }).then(function (j) {
      if (j.view) { setView(j.view); if (AU.seq < j.view.seq && (!AU.es || AU.es.readyState !== 1)) catchUp(gen).then(emit); emit(); }
      if (j.http === 0) j.err = j.err + '. Your move was not sent';
      return { ok: !!j.ok, err: j.err };
    });
  };

  // ------------------------------------------------------------------ alerts: outbid, won, your turn
  AU.notify = function () { try { return U.store.get('aur_notify', false) && window.Notification && Notification.permission === 'granted'; } catch (e) { return false; } };
  function alerts(pv, v) {
    var me = v.me && v.me.t; if (!me || pv.id !== v.id) return;
    var msgs = [], lead = {};
    pv.lots.forEach(function (l) { if (l.by === me) lead[l.id] = 1; });
    v.lots.forEach(function (l) { if (lead[l.id] && l.by !== me) msgs.push('Outbid on ' + pn(l.pid) + ': ' + fm(l.bid) + ', ' + tname(l.by)); });
    var had = {}; pv.done.forEach(function (d) { had[d.id + ':' + d.soldAt] = 1; });
    v.done.forEach(function (d) { if (!had[d.id + ':' + d.soldAt] && d.by === me && !d.ret && !d.void) msgs.push('You won ' + pn(d.pid) + ' for ' + fm(d.bid) + ' (' + d.term + ' yr' + (d.term > 1 ? 's' : '') + ')'); });
    var was = pv.turn && pv.order[pv.turn.i] === me, is = v.turn && v.order[v.turn.i] === me;
    if (is && !was && v.status === 'live') msgs.push('Your turn to nominate');
    if (v.paused && !pv.paused) msgs.push('Auction paused: ' + v.paused.why);
    if (!v.paused && pv.paused) msgs.push('The auction is running again');
    if (v.status === 'live' && pv.status === 'setup') msgs.push('The auction is open');
    if (!msgs.length) return;
    U.toast(msgs[0] + (msgs.length > 1 ? ' (+' + (msgs.length - 1) + ' more)' : ''), 6000);
    if (document.hidden) {
      if (document.title.charAt(0) !== '•') document.title = '• ' + document.title;
      if (AU.notify()) msgs.slice(0, 3).forEach(function (m) { try { new Notification('Auction room', { body: m, tag: 'aur-' + m.slice(0, 30) }); } catch (e) { /* not on this phone */ } });
    }
  }

  // ------------------------------------------------------------------ the practice room: the same rules, in this browser, against bots
  function practiceStart() {
    var P = AU.P || U.store.get(PK, null);
    if (P && P.fmt !== A.FORMAT) P = null;
    AU.P = P; AU.live = 'practice'; AU.err = '';
    if (!P) { AU.v = null; emit(); return; }
    syncPractice(); emit();
    practT = setInterval(practiceTick, 500);
  }
  function syncPractice() {
    var P = AU.P, me = AU.conn.me, v = A.view(P, me.t);
    v.now = Date.now(); v.me = { t: me.t, c: true };
    var pv = AU.v; AU.v = v; AU.pool = P.pool; AU.pv = P.pv; AU.log = P.log; AU.seq = P.seq; AU.off = 0;
    if (pv && pv.id === v.id) alerts(pv, v);
  }
  function savePractice() {
    clearTimeout(saveT);
    saveT = setTimeout(flushPractice, 800);
  }
  // writes the practice auction now: after a pause, and whenever the page is hidden, closed or reloaded
  // (a bot's move a moment before a reload was lost when the only save was the timer)
  function flushPractice() {
    clearTimeout(saveT); saveT = null;
    if (AU.P && AU.conn && AU.conn.mode === 'practice' && !U.store.set(PK, AU.P)) U.toast('This browser is out of room: the practice room won\'t be kept after you close it');
  }
  window.addEventListener('pagehide', function () { if (saveT) flushPractice(); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden' && saveT) flushPractice(); });
  function practiceTick() {
    var P = AU.P; if (!P) return;
    var now = Date.now(), ch = A.tick(P, now);
    ch = bots(P, now) || ch;
    if (ch) { savePractice(); syncPractice(); emit(); }
  }
  function hash01(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; }
  // what a bot team would pay for him: HQ's estimate, give or take a quarter, its own taste
  function botVal(P, t, pid) {
    var p = P.pool[pid], base = p.v || P.settings.minBid;
    return Math.max(P.settings.minBid, Math.round(base * (0.72 + 0.56 * hash01(P.id + t + pid)) / 10) * 10);
  }
  function bots(P, now) {
    if (P.status !== 'live' || P.paused || now < (AU.botAt || 0)) return false;
    AU.botAt = now + 600 + Math.random() * 1400;
    var me = AU.conn.me.t, B = P.teams.filter(function (x) { return x.t !== me; }), did = false;
    // a lot that's been up a few seconds: a bot that likes him sets its max (the proxy does the rest)
    P.lots.forEach(function (L) {
      if (did) return;
      B.forEach(function (x) {
        if (did || L.by === x.t || now - L.at < 2500 + 9000 * hash01(x.t + L.id)) return;
        var val = botVal(P, x.t, L.pid), cur = A.myMax(P, x.t, L.pid);
        if (cur >= val || val < L.bid + P.settings.step || A.capFor(P, x.t, L.pid) < L.bid + P.settings.step) return;
        if (hash01(x.t + L.pid + 'w') < 0.55) return;       // not every team wants every player
        did = A.apply(P, { at: now, by: { t: x.t }, a: { type: 'max', pid: L.pid, amt: val } }).ok || did;
      });
    });
    if (did) return true;
    // a bot with a nomination puts up the best player left (by its own taste), now and then
    if (Math.random() < 0.35) {
      var x = B[Math.floor(Math.random() * B.length)];
      if (x && !A.canNominate(P, x.t, now)) {
        var best = null, bv = -1;
        Object.keys(P.pool).forEach(function (pid) { if (!A.available(P, pid)) return; var v0 = botVal(P, x.t, pid) * (0.8 + 0.4 * Math.random()); if (v0 > bv) { bv = v0; best = pid; } });
        if (best) return A.apply(P, { at: now, by: { t: x.t }, a: { type: 'nominate', pid: best, amt: P.settings.minBid } }).ok;
      } else if (x && P.settings.nomMode === 'turns' && P.turn && P.order[P.turn.i] === x.t) return A.apply(P, { at: now, by: { t: x.t }, a: { type: 'pass' } }).ok;
    }
    return false;
  }
  AU.practice = function (myTeam, opts) {
    opts = opts || {};
    var s = hqSetup({ all: opts.all });
    s.settings.name = 'Practice auction';
    s.settings.openSecs = opts.openSecs || 120; s.settings.extSecs = opts.extSecs || 30; s.settings.sleep.on = false; s.settings.nomPerTeam = 2;
    s.id = 'practice-' + Date.now().toString(36);
    var P = A.create(s, Date.now());
    A.apply(P, { at: Date.now(), by: { t: null, c: 1 }, a: { type: 'cm.start' } });
    AU.P = P; U.store.set(PK, P);
    AU.conn = { mode: 'practice', me: { t: myTeam || s.teams[0].t, c: true } }; saveConn();
    AU.v = null; AU.start();
  };

  // ------------------------------------------------------------------ an auction set up from HQ's data
  // budgets: each team's 2027-28 cap space after the contracts it already has, dead cap and traded cap (the same number
  // as the Offseason Planner and War Room); open spots: the roster limit minus next season's signed players (MNR
  // players don't count); the pool: players coming off contracts as UFAs plus unowned NHL players; the price shown is
  // HQ's auction model (an estimate, labeled so)
  function hqSetup(o) {
    o = o || {};
    var E = DP.E, space = E.leagueSpace(1).byTeam, rosterMax = ((DP.league.fantrax || {}).roster || {}).maxTotalPlayers || 23;
    var set = A.defaults();
    set.firstSeason = E.YEARS[1];
    if (E.RULES.minSalary) set.minBid = set.minSalary = Math.round(E.RULES.minSalary * 100);
    if (E.RULES.htdPct != null) set.htdPct = Math.round(E.RULES.htdPct * 100);
    try { var bd = E.bandsFor(+String(E.YEARS[1]).slice(0, 4)); if (bd && bd.length) set.bands = bd.map(function (b) { return [Math.round(b[0] * 100), b[1] == null ? null : Math.round(b[1] * 100), b[2]]; }); } catch (e) { /* defaults */ }
    var teams = DP.meta.gms.map(function (g) {
      var t = g.code, n = (E.rosters[t] || []).filter(function (p) { return p.yCost && typeof p.yCost[1] === 'number' && p.yStatus[1] !== 'MNR'; }).length;
      return { t: t, name: String(g.name || t).slice(0, 60), abbr: U.teamAbbr(t), color: /^#[0-9a-fA-F]{6}$/.test(U.teamColor(t)) ? U.teamColor(t) : '#555555', budget: Math.round((space[t] || 0) * 100), spots: Math.max(0, rosterMax - n) };
    });
    var pool = E.P.filter(function (p) {
      if (p.gm) return p.yStatus && p.yStatus[1] === 'UFA';
      return p.r && (o.all || E.auctionValue(p, 1) > 1);
    }).map(function (p) {
      var ap = E.auctionPrice(p, 1), x = { id: String(p.id), n: String(p.n).slice(0, 60), pos: String(p.pos || '').slice(0, 12), nhl: String(p.nt || p.t || '').slice(0, 12) };
      if (typeof p.age === 'number') x.age = Math.floor(p.age);
      if (ap) x.v = Math.round(ap.mid * 100);
      var h = E.htdTeam(p); if (h) x.htd = h;
      if (p.gm) x.from = p.gm;
      return x;
    }).sort(function (a, b) { return (b.v || 0) - (a.v || 0); });
    return { id: 'dp-' + set.firstSeason, settings: set, teams: teams, pool: pool };
  }
  AU.hqSetup = hqSetup;

  // ================================================================== drawing helpers
  function T(t) { var v = AU.v; if (!v) return null; for (var i = 0; i < v.teams.length; i++) if (v.teams[i].t === t) return v.teams[i]; return null; }
  function tname(t) { var x = T(t); return x ? x.name : t || 'the commissioner'; }
  function badge(t) { var x = T(t); return x ? '<span class="tbadge sm" style="--tc:' + esc(x.color) + '" aria-hidden="true">' + esc(x.abbr) + '</span>' : ''; }
  function chip(t, b) {
    var x = T(t); if (!x) return '<span class="muted">' + (t ? esc(t) : 'Commissioner') + '</span>';
    return '<span class="teamchip">' + badge(t) + '<span class="tn">' + (b ? '<b>' + esc(x.name) + '</b>' : esc(x.name)) + '</span></span>';
  }
  function pn(pid) { var p = AU.pool[pid]; return p ? p.n : pid; }
  function pline(pid) { var p = AU.pool[pid] || {}; return [p.pos, p.nhl, p.age ? 'age ' + p.age : ''].filter(Boolean).map(esc).join(' · '); }
  function parseM(s) {
    s = String(s == null ? '' : s).replace(/[\s$,]/g, '').replace(/m$/i, '');
    if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
    return Math.round(parseFloat(s) * 100);
  }
  function inM(c) { return (c / 100).toFixed(c % 10 ? 2 : 1); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function left(ms) {
    if (ms <= 0) return 'closing…';
    var s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    return d ? d + 'd ' + h + 'h' : h ? h + 'h ' + pad(m) + 'm' : m ? m + 'm ' + pad(x) + 's' : x + 's';
  }
  function when(ms) { return new Date(ms).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
  function clock(ms) { return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
  function tzName(tz) { return String(tz || '').replace(/^.*\//, '').replace(/_/g, ' '); }
  function years(n) { return n + ' yr' + (n === 1 ? '' : 's'); }
  // a clock that counts down on its own (the 1-second ticker below updates every .aur-clk on the page)
  function clk(ends, paused) {
    if (paused) return '<span class="aur-clk paused">paused</span>';
    return '<span class="aur-clk" data-ends="' + ends + '">' + left(ends - AU.now()) + '</span>';
  }
  setInterval(function () {
    var now = AU.now();
    U.qsa('.aur-clk[data-ends]').forEach(function (el) {
      var ms = +el.getAttribute('data-ends') - now;
      el.textContent = left(ms);
      el.classList.toggle('soon', ms < 3600e3 && ms >= 300e3);
      el.classList.toggle('now', ms < 300e3);
    });
  }, 1000);
  // a region that redraws on every change: what's typed in its boxes (data-keep) and the focus stay put
  function paint(box, html) {
    if (!box) return;
    var keep = {};
    U.qsa('[data-keep]', box).forEach(function (i) { if (i.value && i.value !== i.defaultValue) keep[i.getAttribute('data-keep')] = i.value; });
    DP.keepFocus(box, function () {
      box.innerHTML = html;
      U.qsa('[data-keep]', box).forEach(function (i) { var k = i.getAttribute('data-keep'); if (keep[k] != null) i.value = keep[k]; });
    });
  }
  // keep a page drawn while the auction changes; stops when the page is left
  function live(el, draw) { AU.on(function () { if (!document.body.contains(el)) return false; draw(); }); }
  function act(a, ok, btn) {
    if (btn) btn.disabled = true;
    return AU.act(a).then(function (r) {
      if (btn && document.body.contains(btn)) btn.disabled = false;
      if (r.ok) { if (ok) U.toast(ok); } else U.toast(r.err || 'That didn\'t go through', 6000);
      return r;
    });
  }
  function clearKeep(el, k) { U.qsa('[data-keep="' + k + '"]', el).forEach(function (i) { i.value = ''; i.defaultValue = ''; }); }
  function ensureStarted() { if (AU.conn && !AU.started) { AU.started = true; AU.start(); } }

  // the bar at the top of every auction page: connection, the auction's state, your team's numbers
  function barHtml() {
    var c = AU.conn, v = AU.v, S = AU.state(), now = AU.now(), me = AU.me(), h = '';
    if (!c || (c.mode === 'server' && !c.token)) {
      return '<div class="callout">' + (AU.err ? '<b>' + esc(AU.err) + '.</b> ' : '') + 'You\'re not in an auction yet. <a href="#/auction-setup">Sign in with your team\'s password</a>, or <a href="#/auction-setup">try the practice room</a> (bots, on this device only).</div>';
    }
    var dot = { live: ['good', 'Live'], polling: ['warn', 'Connected (checking every 20 s)'], connecting: ['warn', 'Connecting…'], reconnecting: ['warn', 'Reconnecting… (bids you made are safe on the server)'], down: ['bad', AU.err || 'Can\'t reach the server'], practice: ['info', 'Practice room: on this device only, bots bid against you'], out: ['bad', 'Signed out'] }[AU.live] || ['warn', AU.live];
    h += '<div class="aur-bar"><span class="aur-dot ' + dot[0] + '" aria-hidden="true"></span><span class="aur-conn">' + esc(dot[1]) + '</span>';
    if (v) {
      h += '<span class="aur-st">' + esc(v.settings.name) + ' · ';
      if (v.status === 'setup') h += '<b>Not open yet</b>' + (v.settings.startAt ? ': opens ' + esc(when(v.settings.startAt)) : '');
      else if (v.status === 'done') h += '<b>Over</b>';
      else if (v.paused) h += '<b class="bad">Paused</b>';
      else h += '<b class="good">Open</b>';
      h += '</span>';
    }
    h += '</div>';
    if (!v) return h + (AU.live === 'practice' ? '<div class="callout">No practice auction yet. <a href="#/auction-setup">Start one</a>.</div>' : '');
    if (v.paused) h += '<div class="callout warn"><b>Paused by the commissioner.</b> ' + esc(v.paused.why || '') + ' Clocks are stopped; nothing closes until it resumes.</div>';
    var set = v.settings;
    if (v.status === 'live' && A.asleep(set, now)) h += '<div class="callout"><b>🌙 Overnight pause.</b> Clocks are stopped until ' + esc(A.hhmm(set.sleep.to)) + ' ' + esc(tzName(set.sleep.tz)) + ' time (' + esc(clock(A.wakeAt(set, now))) + ' your time). ' + (set.sleepBids ? 'Bids still count; nothing closes overnight.' : 'Bidding is closed until then.') + '</div>';
    if (me.t && S) {
      var r = A.room(S, me.t), cap = A.capFor(S, me.t, ''), why = A.canNominate(S, me.t, now);
      h += '<div class="aur-me">' + chip(me.t, true) +
        '<span><span class="faint">Money left</span> <b>' + fm(r.money) + '</b></span>' +
        '<span><span class="faint">Max bid</span> <b>' + fm(Math.max(0, cap)) + '</b></span>' +
        '<span><span class="faint">Open spots</span> <b>' + r.spotsLeft + '</b></span>' +
        '<span><span class="faint">Leading</span> <b>' + r.leads + '</b>' + (r.leads ? ' (' + fm(r.lead) + ')' : '') + '</span>' +
        (set.nomMode === 'tokens' ? '<span><span class="faint">Nominations</span> <b>' + (v.tok[me.t] || 0) + '</b></span>' : '') +
        (!why && v.status === 'live' ? '<a class="btn sm primary" href="#/auction-room?nom=1">Nominate</a>' : '') + '</div>';
    } else if (me.c) h += '<div class="small muted">Signed in as the commissioner, without a team. <a href="#/auction-admin">Commissioner tools</a>.</div>';
    return h;
  }
  function pageHead(title, sub) { return '<div class="page-head"><h1>' + title + '</h1>' + (sub ? '<p class="sub">' + sub + '</p>' : '') + '</div><div id="aur-bar" aria-live="polite"></div>'; }

  // ================================================================== Room: the lots, bidding, nominating, chat
  DP.pages['auction-room'] = {
    title: 'Auction room',
    render: function (el, hsh) {
      ensureStarted();
      el.innerHTML = pageHead('🔨 Auction room', 'The league\'s own free-agent auction: bid from anywhere, set a private max and let it bid for you, nominate when it\'s your turn. Everyone sees every bid the moment it\'s made.') +
        '<div class="aur"><div class="aur-main"><div id="aur-turn"></div><div class="controls aur-filter" role="group" aria-label="Show lots"><span class="small muted">Show</span>' +
        ['all', 'mine', 'lead', 'soon'].map(function (k) { return '<button type="button" class="btn sm' + ((AU.filter || 'all') === k ? ' on' : '') + '" data-filter="' + k + '" aria-pressed="' + ((AU.filter || 'all') === k) + '">' + { all: 'All', mine: 'Bid on', lead: 'I lead', soon: 'Ending soon' }[k] + '</button>'; }).join('') +
        '<span class="grow"></span><button type="button" class="btn sm ghost" data-act="notify">🔔 Alerts</button></div><div id="aur-lots"></div><div id="aur-done"></div></div>' +
        '<aside class="aur-side"><div class="card" id="aur-nom"></div><div class="card" id="aur-mine"></div><div class="card" id="aur-feed"></div></aside></div>';
      var q = '';
      function draw() {
        paint(U.qs('#aur-bar', el), barHtml());
        var v = AU.v, S = AU.state(), me = AU.me().t, now = AU.now();
        if (!v || !S) { ['#aur-turn', '#aur-lots', '#aur-done', '#aur-nom', '#aur-mine', '#aur-feed'].forEach(function (s) { U.qs(s, el).innerHTML = ''; }); U.qsa('.aur-side .card', el).forEach(function (c) { c.hidden = true; }); return; }
        U.qsa('.aur-side .card', el).forEach(function (c) { c.hidden = false; });
        // turn-by-turn nominations: who's on the clock
        var th = '';
        if (v.settings.nomMode === 'turns' && v.status === 'live') {
          var cur = v.turn && v.order[v.turn.i];
          th = cur ? '<div class="callout' + (cur === me ? ' good' : '') + ' aur-turn">' + (cur === me ? '<b>Your turn to nominate.</b> ' : 'On the clock to nominate: ' + chip(cur, true) + ' ') + (v.turn.ends ? clk(v.turn.ends, v.paused) + ' left' : '') + (cur === me ? ' <button class="btn sm" data-act="pass">Pass</button>' : '') + '</div>' : '';
        }
        paint(U.qs('#aur-turn', el), th);
        // the lots, ending soonest first
        var f = AU.filter || 'all', mine = {};
        AU.log.forEach(function (e) { if (e.t === me && e.l) mine[e.l] = 1; });
        var lots = v.lots.slice().sort(function (a, b) { return a.ends - b.ends; }).filter(function (L) {
          if (f === 'mine') return mine[L.id] || (v.my && v.my.maxes[L.pid]);
          if (f === 'lead') return L.by === me;
          if (f === 'soon') return L.ends - now < 3600e3;
          return true;
        });
        var lh = '<h2 class="aur-h">Up for bids <span class="faint">(' + v.lots.length + ')</span></h2>';
        if (!v.lots.length) lh += '<div class="card muted">' + (v.status === 'setup' ? 'Nothing yet: nominations open when the auction starts.' : v.status === 'done' ? 'The auction is over.' : 'No players are up right now.' + (me && !A.canNominate(S, me, now) ? ' Put one up from <b>Nominate</b>.' : '')) + '</div>';
        else if (!lots.length) lh += '<div class="card muted">No lots match. <button class="btn sm" data-filter="all">Show all</button></div>';
        else lh += '<div class="aur-lots">' + lots.map(function (L) { return lotCard(S, v, L, me, now); }).join('') + '</div>';
        paint(U.qs('#aur-lots', el), lh);
        // the last sales
        var sold = v.done.filter(function (d) { return !d.ret && !d.void; }).slice(-8).reverse();
        paint(U.qs('#aur-done', el), sold.length ? '<h2 class="aur-h">Just sold</h2><div class="card"><ul class="aur-sold">' + sold.map(function (d) {
          return '<li>' + badge(d.by) + '<b>' + esc(pn(d.pid)) + '</b> <span class="faint">' + esc(tname(d.by)) + '</span> <span class="num">' + fm(d.bid) + (d.htd ? ' → pays ' + fm(d.pay) : '') + ' · ' + years(d.term) + '</span></li>';
        }).join('') + '</ul><a href="#/auction-log" class="small">All results and bid history</a></div>' : '');
        drawNom(S, v, me, now);
        drawMine(S, v, me);
        drawFeed(v);
      }
      function drawNom(S, v, me, now) {
        var box = U.qs('#aur-nom', el);
        if (!me) { paint(box, '<h2>Nominate</h2><p class="muted small">' + (AU.me().c ? 'Signed in as the commissioner: nominate or bid for a team from the Commissioner page.' : 'Sign in as your team to nominate.') + '</p>'); return; }
        var why = A.canNominate(S, me, now), avail = Object.keys(AU.pool).filter(function (pid) { return A.available(S, pid); });
        var ql = q.trim().toLowerCase(), list = avail.map(function (pid) { return AU.pool[pid]; }).filter(function (p) { return !ql || p.n.toLowerCase().indexOf(ql) >= 0 || (p.nhl || '').toLowerCase() === ql || (p.pos || '').toLowerCase() === ql; })
          .sort(function (a, b) { return (b.v || 0) - (a.v || 0) || a.n.localeCompare(b.n); });
        var h = '<h2>Nominate</h2>' + (why ? '<p class="small ' + (v.status === 'live' ? 'warn' : 'muted') + '">' + esc(why) + '.</p>' : '<p class="small good">You can put a player up now' + (v.settings.nomMode === 'tokens' ? ' (' + (v.tok[me] || 0) + ' left)' : '') + '.</p>') +
          '<input type="search" id="aur-q" placeholder="Find a player, NHL team or position" aria-label="Find a player to nominate" value="' + esc(q) + '" autocomplete="off">' +
          '<ul class="aur-pl">' + list.slice(0, 10).map(function (p) {
            var mx = v.my && v.my.maxes[p.id];
            return '<li><span class="aur-pn"><b>' + esc(p.n) + '</b> <span class="faint small">' + pline(p.id) + '</span>' + (p.htd ? ' <span class="badge" title="Hometown discount: ' + esc(tname(p.htd)) + ' pays ' + (100 - v.settings.htdPct) + '% of its winning bid">🏠 ' + esc((T(p.htd) || {}).abbr || p.htd) + '</span>' : '') +
              '<br><span class="small muted">HQ estimate ' + (p.v ? fm(p.v) : '–') + (mx ? ' · <span class="good">your max ' + fm(mx) + '</span>' : '') + '</span></span>' +
              '<span class="aur-pb">' + (!why ? '<button class="btn sm primary" data-nom="' + esc(p.id) + '">Nominate</button>' : '') + '<button class="btn sm" data-pre="' + esc(p.id) + '" title="A max bid that goes in as soon as he\'s nominated">' + (mx ? 'Max' : 'Set max') + '</button></span></li>';
          }).join('') + '</ul>' + (list.length > 10 ? '<p class="small faint">' + (list.length - 10) + ' more: type to narrow</p>' : !list.length ? '<p class="small muted">No available player matches.</p>' : '');
        paint(box, h);
      }
      function drawMine(S, v, me) {
        var box = U.qs('#aur-mine', el);
        if (!me) { paint(box, ''); box.hidden = true; return; }
        var won = v.done.filter(function (d) { return d.by === me && !d.ret && !d.void; }), maxes = v.my ? v.my.maxes : {};
        var pre = Object.keys(maxes).filter(function (pid) { return !A.openLot(S, pid) && !A.sale(S, pid); });
        var h = '<h2>My team</h2>' + (won.length ? '<table class="t aur-tt"><tbody>' + won.map(function (d) {
          return '<tr><td><b>' + esc(pn(d.pid)) + '</b></td><td class="num">' + fm(d.pay) + '</td><td class="num">' + years(d.term) + '</td></tr>';
        }).join('') + '</tbody></table>' : '<p class="small muted">No players won yet.</p>');
        if (pre.length) h += '<h3 class="aur-h3">Max bids waiting for a nomination</h3><ul class="aur-pl">' + pre.map(function (pid) {
          return '<li><span class="aur-pn">' + esc(pn(pid)) + ' <span class="num">' + fm(maxes[pid]) + '</span></span><span class="aur-pb"><button class="btn sm" data-pre="' + esc(pid) + '">Change</button></span></li>';
        }).join('') + '</ul>';
        paint(box, h);
      }
      function drawFeed(v) {
        var box = U.qs('#aur-feed', el), rows = AU.log.slice(-60).reverse();
        var h = '<h2>Activity & chat</h2><form class="aur-chat" data-form="chat"><input type="text" data-keep="chat" maxlength="500" placeholder="Say something to the league" aria-label="Chat message"><button class="btn sm">Send</button></form>' +
          '<ol class="aur-feed">' + rows.map(feedRow).join('') + '</ol><a href="#/auction-log" class="small">Full history</a>';
        paint(box, h);
      }
      draw(); live(el, draw);
      // clicks and forms on the page
      el.addEventListener('click', function (e) {
        var b = e.target.closest('button, a'); if (!b || !el.contains(b)) return;
        var d = b.dataset, v = AU.v;
        if (d.filter) { AU.filter = d.filter; U.qsa('[data-filter]', el).forEach(function (x) { var on = x.dataset.filter === d.filter && x.closest('.aur-filter'); x.classList.toggle('on', !!on); if (x.closest('.aur-filter')) x.setAttribute('aria-pressed', !!on); }); draw(); return; }
        if (d.quick) { act({ type: 'bid', lot: d.quick, amt: +d.amt }, null, b); return; }
        if (d.nom) { nominateModal(d.nom); return; }
        if (d.pre) { maxModal(d.pre); return; }
        if (d.hist) { lotHistory(d.hist); return; }
        if (d.clear) { act({ type: 'max', pid: d.clear, amt: 0 }, 'Max bid cleared', b); return; }
        if (d.act === 'pass') { if (confirm('Pass your turn to nominate?')) act({ type: 'pass' }, 'Passed', b); return; }
        if (d.act === 'notify') { notifySetup(); return; }
        if (v && d.act === 'nomhelp') { e.preventDefault(); var qi = U.qs('#aur-q', el); if (qi) qi.focus(); }
      });
      el.addEventListener('submit', function (e) {
        var f = e.target, d = f.dataset; e.preventDefault();
        if (d.form === 'bid') {
          var inp = U.qs('input', f), amt = parseM(inp.value), btn = U.qs('button', f);
          if (!(amt > 0)) { U.toast('Type a bid in $M, like 5.5'); inp.focus(); return; }
          act({ type: 'bid', lot: d.lot, amt: amt }, 'Bid in: ' + fm(amt), btn).then(function (r) { if (r.ok) clearKeep(el, inp.getAttribute('data-keep')); });
        } else if (d.form === 'max') {
          var mi = U.qs('input', f), mx = parseM(mi.value), mb = U.qs('button', f);
          if (!(mx >= 0)) { U.toast('Type a max in $M, like 8 (0 clears it)'); mi.focus(); return; }
          act({ type: 'max', pid: d.ap, amt: mx }, mx ? 'Max bid set: ' + fm(mx) + ' (only you can see it)' : 'Max bid cleared', mb).then(function (r) { if (r.ok) clearKeep(el, mi.getAttribute('data-keep')); });
        } else if (d.form === 'chat') {
          var ci = U.qs('input', f), txt = ci.value.trim(); if (!txt) return;
          act({ type: 'chat', text: txt }, null, U.qs('button', f)).then(function (r) { if (r.ok) clearKeep(el, 'chat'); });
        }
      });
      el.addEventListener('input', function (e) { if (e.target.id === 'aur-q') { q = e.target.value; var v = AU.v, S = AU.state(); if (v && S) drawNom(S, v, AU.me().t, AU.now()); } });
      if (hsh.q.nom) setTimeout(function () { var qi = U.qs('#aur-q', el); if (qi) { qi.focus(); qi.scrollIntoView({ block: 'center' }); } }, 50);
    }
  };
  function lotCard(S, v, L, me, now) {
    var set = v.settings, p = AU.pool[L.pid] || { n: L.pid }, lead = L.by === me, term = A.term(S, L.bid), mx = v.my && v.my.maxes[L.pid];
    var htd = p.htd, pay = A.payFor(S, L.by, L.pid, L.bid), next = L.bid + set.step, cap = me ? A.capFor(S, me, L.pid) : 0, closed = L.ends <= now;
    var h = '<div class="aur-lot' + (lead ? ' lead' : mx ? ' watch' : '') + '" style="--tc:' + esc((T(L.by) || {}).color || '#666') + '">';
    h += '<div class="aur-lh"><div class="aur-pn"><b>' + esc(p.n) + '</b> <span class="faint small">' + pline(L.pid) + '</span>' + (htd ? ' <span class="badge" title="Hometown discount: ' + esc(tname(htd)) + ' pays ' + (100 - set.htdPct) + '% of its winning bid (the bid still sets the years)">🏠 ' + esc((T(htd) || {}).abbr || htd) + '</span>' : '') + '</div>' +
      '<div class="aur-clkw">' + (closed ? '<span class="aur-clk now">closing…</span>' : clk(L.ends, v.paused || v.status !== 'live')) + '<div class="faint small">' + (v.paused ? '' : 'closes ' + esc(clock(L.ends))) + '</div></div></div>';
    h += '<div class="aur-lb"><div><div class="aur-bid">' + fm(L.bid) + '</div><div class="small">' + (lead ? '<span class="good"><b>✓ You lead</b></span>' : chip(L.by)) + '</div></div>' +
      '<div class="small aur-terms">' + years(term) + ' · through ' + esc(A.thru(S, term)) + (htd && htd === L.by && pay !== L.bid ? '<br>pays ' + fm(pay) + ' (hometown)' : '') + '<br><span class="faint">HQ estimate ' + (p.v ? fm(p.v) : '–') + '</span></div></div>';
    if (me && v.status === 'live' && !closed) {
      var can = cap >= next && !lead;
      h += '<div class="aur-act">';
      if (!lead) h += '<button class="btn primary aur-quick" data-quick="' + esc(L.id) + '" data-amt="' + next + '"' + (can ? '' : ' disabled title="Over your max bid (' + fm(Math.max(0, cap)) + ')"') + '>Bid ' + fm(next) + '</button>' +
        '<form class="aur-f" data-form="bid" data-lot="' + esc(L.id) + '"><label class="sr-only" for="b-' + esc(L.id) + '">Your bid on ' + esc(p.n) + ' in $M</label><input id="b-' + esc(L.id) + '" type="text" inputmode="decimal" data-keep="bid-' + esc(L.id) + '" placeholder="$M" autocomplete="off"><button class="btn">Bid</button></form>';
      h += '<form class="aur-f" data-form="max" data-ap="' + esc(L.pid) + '"><label class="sr-only" for="m-' + esc(L.id) + '">Your max bid on ' + esc(p.n) + ' in $M</label><input id="m-' + esc(L.id) + '" type="text" inputmode="decimal" data-keep="max-' + esc(L.id) + '" placeholder="max $M" autocomplete="off"><button class="btn">' + (mx ? 'Change max' : 'Set max') + '</button></form>';
      h += '</div><div class="small aur-meta">' + (mx ? '<span class="good">Your max: <b>' + fm(mx) + '</b></span> <span class="faint">(only you see it)</span> <button class="btn sm ghost" data-clear="' + esc(L.pid) + '">Clear</button> · ' : '') + 'You can bid up to ' + fm(Math.max(0, cap)) + '</div>';
    }
    h += '<div class="small faint aur-meta">' + L.n + ' bid' + (L.n === 1 ? '' : 's') + ' · nominated by ' + esc(tname(L.nomBy)) + ' · <button class="linkbtn" data-hist="' + esc(L.id) + '">bid history</button></div>';
    return h + '</div>';
  }
  var KIND = { open: 'opened at', bid: 'bid', auto: 'bid (max)', cm: 'bid (entered by the commissioner)', sold: 'won', unsold: 'sale given back', reopen: 'lot reopened', undo: 'bid undone', void: 'lot taken down' };
  function feedRow(e) {
    var who = e.t ? badge(e.t) + '<b>' + esc(tname(e.t)) + '</b> ' : e.cm ? '<b>Commissioner</b> ' : '';
    var u = e.u ? ' undone' : '', t = '<span class="faint small">' + esc(clock(e.at)) + '</span> ', x = '';
    switch (e.k) {
      case 'chat': x = who + '<span class="aur-msg">' + esc(e.x) + '</span>'; break;
      case 'note': x = '📣 <b>Commissioner:</b> ' + esc(e.x); break;
      case 'open': x = who + 'nominated <b>' + esc(pn(e.p)) + '</b> at ' + fm(e.a); break;
      case 'bid': case 'auto': case 'cm': x = who + 'bid ' + fm(e.a) + ' on <b>' + esc(pn(e.p)) + '</b>' + (e.k === 'auto' ? ' <span class="faint small">(max bid)</span>' : e.k === 'cm' ? ' <span class="faint small">(by the commissioner)</span>' : ''); break;
      case 'sold': x = '🔨 ' + who + 'won <b>' + esc(pn(e.p)) + '</b> for ' + fm(e.a) + ' · ' + years(e.term) + (e.pay !== e.a ? ' (pays ' + fm(e.pay) + ')' : '') + (e.cm ? ' <span class="faint small">' + esc(e.x || '') + '</span>' : ''); break;
      case 'turn': x = who + 'is on the clock to nominate'; break;
      case 'miss': x = who + 'ran out of time to nominate'; break;
      case 'pass': x = who + 'passed'; break;
      case 'start': x = '▶️ The auction ' + esc(e.x === 'opened on schedule' ? 'opened' : 'started'); break;
      case 'pause': x = '⏸️ Paused' + (e.x ? ': ' + esc(e.x) : ''); break;
      case 'resume': x = '▶️ Resumed'; break;
      case 'end': x = '🏁 The auction is over'; break;
      case 'undo': x = '↩️ Commissioner undid the last bid on <b>' + esc(pn(e.p)) + '</b>'; break;
      case 'void': x = '🚫 Commissioner took <b>' + esc(pn(e.p)) + '</b> down' + (e.x ? ': ' + esc(e.x) : ''); break;
      case 'unsold': x = '↩️ Commissioner gave back the sale of <b>' + esc(pn(e.p)) + '</b>' + (e.x ? ': ' + esc(e.x) : ''); break;
      case 'reopen': x = '🔁 <b>' + esc(pn(e.p)) + '</b> is back up at ' + fm(e.a); break;
      case 'clock': x = '⏱️ Commissioner set the clock on <b>' + esc(pn(e.p)) + '</b>'; break;
      case 'team': x = '🛠️ ' + who + esc(e.x || ''); break;
      case 'set': x = '⚙️ Commissioner changed the settings: ' + esc(e.x || ''); break;
      case 'order': x = '🔢 Nomination order: ' + esc(e.x || ''); break;
      case 'pool': x = '📋 Player pool: ' + esc(e.x || ''); break;
      case 'setup': x = 'Auction set up: ' + esc(e.x || ''); break;
      default: x = esc(e.k) + (e.x ? ': ' + esc(e.x) : '');
    }
    return '<li class="k-' + esc(e.k) + u + '">' + t + x + (e.u ? ' <span class="badge">undone</span>' : '') + '</li>';
  }
  function lotHistory(lid) {
    var v = AU.v, L = v && (v.lots.filter(function (x) { return x.id === lid; })[0] || v.done.filter(function (x) { return x.id === lid; }).slice(-1)[0]);
    var rows = AU.log.filter(function (e) { return e.l === lid; });
    ui.modal('<h2>' + esc(L ? pn(L.pid) : lid) + ': bid history</h2><p class="small muted">Every bid in order. "Max" bids were made for a team by its private max. Undone bids are struck out.</p><table class="t"><thead><tr><th>Time</th><th>Team</th><th class="num">Bid</th><th></th></tr></thead><tbody>' +
      rows.map(function (e) { return '<tr class="' + (e.u ? 'aur-undone' : '') + '"><td>' + esc(when(e.at)) + '</td><td>' + (e.t ? chip(e.t) : 'Commissioner') + '</td><td class="num">' + (e.a != null ? fm(e.a) : '') + '</td><td class="small">' + esc(KIND[e.k] || e.k) + (e.u ? ' (undone)' : '') + '</td></tr>'; }).join('') +
      '</tbody></table><p><button class="btn" onclick="DP.ui.closeModal()">Close</button></p>');
  }
  function nominateModal(pid) {
    var v = AU.v, S = AU.state(), me = AU.me().t, p = AU.pool[pid]; if (!v || !p || !me) return;
    var set = v.settings, cap = A.capFor(S, me, pid);
    ui.modal('<h2>Nominate ' + esc(p.n) + '</h2><p class="small muted">' + pline(pid) + ' · HQ estimate ' + (p.v ? fm(p.v) : '–') + (p.htd ? ' · hometown discount: ' + esc(tname(p.htd)) : '') + '</p>' +
      '<form id="aur-nomf" class="aur-form"><label>Opening bid ($M) <input type="text" inputmode="decimal" id="aur-nb" value="' + inM(set.minBid) + '"></label>' +
      '<label>Your max ($M, optional, private) <input type="text" inputmode="decimal" id="aur-nm" placeholder="e.g. ' + inM(Math.max(set.minBid, Math.round((p.v || set.minBid) / 10) * 10)) + '"></label>' +
      '<p class="small" id="aur-nt"></p><p class="small muted">You can bid up to ' + fm(Math.max(0, cap)) + '. The clock starts at ' + esc(left(set.openSecs * 1000)) + '.</p>' +
      '<p><button class="btn primary" id="aur-nok">Put him up</button> <button type="button" class="btn ghost" onclick="DP.ui.closeModal()">Cancel</button></p></form>');
    var nb = U.qs('#aur-nb'), nm = U.qs('#aur-nm'), nt = U.qs('#aur-nt');
    function upd() { var a = parseM(nb.value); nt.textContent = a > 0 ? 'At ' + fm(a) + ' he\'d sign for ' + years(A.term(S, a)) + ' (through ' + A.thru(S, A.term(S, a)) + ').' : ''; }
    nb.addEventListener('input', upd); upd(); nb.select();
    U.qs('#aur-nomf').addEventListener('submit', function (e) {
      e.preventDefault();
      var a = parseM(nb.value), m = nm.value.trim() ? parseM(nm.value) : null;
      if (!(a > 0)) { U.toast('Type an opening bid in $M'); return; }
      if (m !== null && !(m >= 0)) { U.toast('Type the max in $M, or leave it empty'); return; }
      var x = { type: 'nominate', pid: pid, amt: a }; if (m) x.max = m;
      act(x, p.n + ' is up at ' + fm(a), U.qs('#aur-nok')).then(function (r) { if (r.ok) ui.closeModal(); });
    });
  }
  function maxModal(pid) {
    var v = AU.v, p = AU.pool[pid], me = AU.me().t; if (!v || !p || !me) return;
    var cur = v.my && v.my.maxes[pid];
    ui.modal('<h2>Max bid on ' + esc(p.n) + '</h2><p class="small muted">The most you\'d pay. Nobody else sees it. When he\'s up, the room bids for you, one step at a time, only as high as it takes to lead, up to this number. Of two equal maxes, the one set first wins.' + (A.openLot(AU.state(), pid) ? '' : ' He isn\'t up yet: your max goes in the moment anyone nominates him.') + '</p>' +
      '<form id="aur-mxf" class="aur-form"><label>Max ($M; 0 clears it) <input type="text" inputmode="decimal" id="aur-mx" value="' + (cur ? inM(cur) : '') + '"></label><p class="small muted">HQ estimate ' + (p.v ? fm(p.v) : '–') + '</p>' +
      '<p><button class="btn primary" id="aur-mxok">Save max</button> <button type="button" class="btn ghost" onclick="DP.ui.closeModal()">Cancel</button></p></form>');
    var mi = U.qs('#aur-mx'); mi.focus();
    U.qs('#aur-mxf').addEventListener('submit', function (e) {
      e.preventDefault();
      var m = parseM(mi.value || '0'); if (!(m >= 0)) { U.toast('Type the max in $M'); return; }
      act({ type: 'max', pid: pid, amt: m }, m ? 'Max saved: ' + fm(m) + ' (only you can see it)' : 'Max cleared', U.qs('#aur-mxok')).then(function (r) { if (r.ok) ui.closeModal(); });
    });
  }
  function notifySetup() {
    var on = AU.notify();
    if (!window.Notification) { ui.modal('<h2>Alerts</h2><p>This browser can\'t show notifications. The room still shows a message at the bottom of the screen when you\'re outbid, win a player, or it\'s your turn, and a dot in the tab title.</p><p><button class="btn" onclick="DP.ui.closeModal()">OK</button></p>'); return; }
    if (on) { U.store.set('aur_notify', false); U.toast('Alerts off on this device'); return; }
    Notification.requestPermission().then(function (p) {
      if (p === 'granted') { U.store.set('aur_notify', true); U.toast('Alerts on: outbid, won, your turn (while this page is open)'); }
      else U.toast('The browser said no to notifications. You can allow them in its site settings.', 6000);
    });
  }

  // ================================================================== History: every bid, every sale
  DP.pages['auction-log'] = {
    title: 'Auction bid history',
    render: function (el, hsh) {
      ensureStarted();
      var f = { team: hsh.q.team || '', q: '', kind: 'bids', n: 300 };
      el.innerHTML = pageHead('📜 Bid history & results', 'Every bid, sale and commissioner change, in order, for everyone to see. Max bids show when they bid, never before. Download the results for the contract sheet.') + '<div id="aur-res"></div><div class="card"><h2>Bid history</h2><div class="controls" id="aur-lf"></div><div id="aur-lt"></div></div>';
      function draw() {
        paint(U.qs('#aur-bar', el), barHtml());
        var v = AU.v, S = AU.state();
        if (!v) { U.qs('#aur-res', el).innerHTML = ''; U.qs('#aur-lt', el).innerHTML = ''; return; }
        var sold = v.done.filter(function (d) { return !d.ret && !d.void; });
        var tot = sold.reduce(function (s, d) { return s + d.pay; }, 0);
        paint(U.qs('#aur-res', el), '<div class="card"><h2>Results <span class="faint">(' + sold.length + ' sold · ' + fm(tot) + ')</span></h2><div class="controls"><button class="btn sm" data-dl="results">⬇ Results CSV</button><button class="btn sm" data-dl="history">⬇ Full history CSV</button></div>' +
          (sold.length ? '<div class="tbl-wrap"><table class="t"><thead><tr><th>#</th><th>Player</th><th>Team</th><th class="num">Bid</th><th class="num">Pays</th><th class="num">Years</th><th>Through</th><th>Sold</th><th class="num">Bids</th></tr></thead><tbody>' +
          sold.slice().reverse().map(function (d, i) { return '<tr><td class="num">' + (sold.length - i) + '</td><td><b>' + esc(pn(d.pid)) + '</b> <span class="faint small">' + pline(d.pid) + '</span></td><td>' + chip(d.by) + '</td><td class="num">' + fm(d.bid) + '</td><td class="num">' + fm(d.pay) + (d.htd ? ' 🏠' : '') + '</td><td class="num">' + d.term + '</td><td>' + esc(A.thru(S, d.term)) + '</td><td class="small">' + esc(when(d.soldAt)) + '</td><td class="num"><button class="linkbtn" data-hist="' + esc(d.id) + '">' + (d.n || 0) + '</button></td></tr>'; }).join('') +
          '</tbody></table></div>' : '<p class="muted">Nothing sold yet.</p>') + '</div>');
        if (!U.qs('#aur-lf', el).innerHTML) {
          U.qs('#aur-lf', el).innerHTML = '<label>Team <select id="aur-ft"><option value="">Every team</option>' + v.teams.map(function (x) { return '<option value="' + esc(x.t) + '"' + (x.t === f.team ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></label>' +
            '<label>Show <select id="aur-fk"><option value="bids">Bids & sales</option><option value="all">Everything</option><option value="sales">Sales only</option><option value="cm">Commissioner changes</option><option value="chat">Chat</option></select></label>' +
            '<input type="search" id="aur-fq" placeholder="Player" aria-label="Filter by player">';
        }
        var BIDS = { open: 1, bid: 1, auto: 1, cm: 1, sold: 1, unsold: 1, reopen: 1, undo: 1, void: 1 }, ql = f.q.toLowerCase();
        var rows = AU.log.filter(function (e) {
          if (f.team && e.t !== f.team) return false;
          if (ql && !(e.p && pn(e.p).toLowerCase().indexOf(ql) >= 0)) return false;
          if (f.kind === 'bids') return BIDS[e.k];
          if (f.kind === 'sales') return e.k === 'sold' || e.k === 'unsold';
          if (f.kind === 'cm') return e.cm;
          if (f.kind === 'chat') return e.k === 'chat' || e.k === 'note';
          return true;
        }).reverse();
        paint(U.qs('#aur-lt', el), '<p class="small muted">' + rows.length + ' entries, newest first.</p><ol class="aur-feed aur-feed-l">' + rows.slice(0, f.n).map(feedRow).join('') + '</ol>' + (rows.length > f.n ? '<p class="tbl-more"><button class="btn sm" data-more="1">Show ' + Math.min(500, rows.length - f.n) + ' more</button></p>' : ''));
      }
      draw(); live(el, draw);
      el.addEventListener('change', function (e) { if (e.target.id === 'aur-ft') { f.team = e.target.value; f.n = 300; draw(); } if (e.target.id === 'aur-fk') { f.kind = e.target.value; f.n = 300; draw(); } });
      el.addEventListener('input', function (e) { if (e.target.id === 'aur-fq') { f.q = e.target.value; f.n = 300; draw(); } });
      el.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        if (b.dataset.more) { f.n += 500; draw(); }
        if (b.dataset.hist) lotHistory(b.dataset.hist);
        if (b.dataset.dl) download(b.dataset.dl);
      });
    }
  };
  function download(kind) {
    var S = AU.state(); if (!S) return;
    var nm = String(S.settings.name || 'auction').replace(/[^\w-]+/g, '-').toLowerCase();
    U.download(nm + '-' + kind + '.csv', kind === 'results' ? A.resultsCsv(S) : A.historyCsv(S), 'text/csv');
  }

  // ================================================================== Teams: budgets, spots, who has what
  DP.pages['auction-teams'] = {
    title: 'Auction teams',
    render: function (el, hsh) {
      ensureStarted();
      var open = hsh.q.team || AU.me().t || '';
      el.innerHTML = pageHead('🧾 Teams', 'Every team\'s money and roster spots, live. Max bid = money left, keeping the minimum bid for each other open spot.') + '<div id="aur-tt"></div><div id="aur-tp"></div>';
      function draw() {
        paint(U.qs('#aur-bar', el), barHtml());
        var v = AU.v, S = AU.state(); if (!v) { U.qs('#aur-tt', el).innerHTML = ''; U.qs('#aur-tp', el).innerHTML = ''; return; }
        var me = AU.me().t;
        paint(U.qs('#aur-tt', el), '<div class="card"><div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th class="num">Budget</th><th class="num">Won</th><th class="num">Leading</th><th class="num">Money left</th><th class="num">Open spots</th><th class="num">Max bid</th>' + (v.settings.nomMode === 'tokens' ? '<th class="num">Nominations</th>' : '') + '</tr></thead><tbody>' +
          v.teams.map(function (x) {
            return '<tr class="' + (x.t === me ? 'mine' : '') + '"><td><button class="linkbtn" data-team="' + esc(x.t) + '">' + chip(x.t, x.t === open) + '</button></td><td class="num">' + fm(x.budget) + '</td><td class="num">' + x.won + (x.paid ? ' · ' + fm(x.paid) : '') + '</td><td class="num">' + x.leads + (x.leads ? ' · ' + fm(x.lead) : '') + '</td><td class="num"><b>' + fm(x.money) + '</b></td><td class="num">' + x.spotsLeft + '</td><td class="num"><b>' + fm(Math.max(0, x.cap)) + '</b></td>' + (v.settings.nomMode === 'tokens' ? '<td class="num">' + (v.tok[x.t] || 0) + '</td>' : '') + '</tr>';
          }).join('') + '</tbody></table></div></div>');
        var tp = '';
        if (open && T(open)) {
          var won = v.done.filter(function (d) { return d.by === open && !d.ret && !d.void; }), leads = v.lots.filter(function (l) { return l.by === open; });
          tp = '<div class="card"><h2>' + chip(open, true) + '</h2><h3 class="aur-h3">Won</h3>' + (won.length ? '<table class="t"><thead><tr><th>Player</th><th class="num">Bid</th><th class="num">Pays</th><th class="num">Years</th><th>Through</th></tr></thead><tbody>' + won.map(function (d) { return '<tr><td><b>' + esc(pn(d.pid)) + '</b> <span class="faint small">' + pline(d.pid) + '</span></td><td class="num">' + fm(d.bid) + '</td><td class="num">' + fm(d.pay) + '</td><td class="num">' + d.term + '</td><td>' + esc(A.thru(S, d.term)) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="muted small">Nobody yet.</p>') +
            '<h3 class="aur-h3">Leading now</h3>' + (leads.length ? '<ul class="aur-sold">' + leads.map(function (l) { return '<li><b>' + esc(pn(l.pid)) + '</b> ' + fm(l.bid) + ' · ' + clk(l.ends, v.paused) + ' left</li>'; }).join('') + '</ul>' : '<p class="muted small">No lots.</p>') + '</div>';
        }
        paint(U.qs('#aur-tp', el), tp);
      }
      draw(); live(el, draw);
      el.addEventListener('click', function (e) { var b = e.target.closest('[data-team]'); if (b) { open = b.dataset.team; draw(); var tp = U.qs('#aur-tp', el); if (tp.firstChild) tp.scrollIntoView({ block: 'nearest' }); } });
    }
  };

  // ================================================================== Rules: in plain words, from the auction's own settings
  DP.pages['auction-rules'] = {
    title: 'Auction rules',
    render: function (el) {
      ensureStarted();
      el.innerHTML = pageHead('📖 How the auction works', 'The rules below come from this auction\'s settings, so they\'re always the ones in force.') + '<div id="aur-rl"></div>';
      function draw() {
        paint(U.qs('#aur-bar', el), barHtml());
        var set = AU.v ? AU.v.settings : hqSetup().settings, S = AU.state(), sl = set.sleep;
        var h = '<div class="grid g2"><div class="card"><h2>Bidding</h2><ul class="aur-rules">' +
          '<li>A nomination opens a player at the nominator\'s opening bid (at least <b>' + fm(set.minBid) + '</b>). The nominator leads.</li>' +
          '<li>Each bid is at least <b>' + fm(set.step) + '</b> over the current one. You can\'t outbid yourself.</li>' +
          '<li><b>Max bids</b> are private. Set one and the room bids for you, one step at a time, only as high as it takes to lead, up to your max. If two maxes are equal, the one set first wins. A max set before a player is nominated goes in the moment he is.</li>' +
          '<li>A player is sold when his clock runs out. The clock starts at <b>' + left(set.openSecs * 1000) + '</b>' + (set.extSecs ? '; any new high bid leaves at least <b>' + left(set.extSecs * 1000) + '</b> on it' : '') + '.</li>' +
          (sl.on ? '<li><b>Overnight pause:</b> clocks stop from ' + esc(A.hhmm(sl.from)) + ' to ' + esc(A.hhmm(sl.to)) + ' ' + esc(tzName(sl.tz)) + ' time. ' + (set.sleepBids ? 'Bids still count overnight; nothing closes until morning.' : 'No bids overnight.') + '</li>' : '') +
          '</ul></div><div class="card"><h2>Budgets and spots</h2><ul class="aur-rules">' +
          '<li>Each team\'s budget is its cap space for ' + esc(set.firstSeason) + '. Players won and lots you lead both count against it.</li>' +
          (set.reserve ? '<li>Your <b>max bid</b> keeps ' + fm(set.minBid) + ' for each of your other open roster spots, so you can always fill your roster.</li>' : '') +
          '<li>A team with no open spots left (counting lots it leads) can\'t nominate or bid.</li>' +
          (set.htdPct ? '<li><b>Hometown discount:</b> the team that held a player from the trade deadline to the end of the season pays ' + (100 - set.htdPct) + '% of its winning bid (never under ' + fm(set.minSalary) + '). The bid itself still sets the years. Marked 🏠.</li>' : '') +
          '</ul></div><div class="card"><h2>Nominations</h2><ul class="aur-rules">' +
          (set.nomMode === 'tokens' ? '<li>Each team starts with <b>' + set.nomPerTeam + '</b> nomination' + (set.nomPerTeam === 1 ? '' : 's') + '. One comes back to the <b>' + (set.tokenTo === 'winner' ? 'winner' : 'nominator') + '</b> when a lot closes.</li>' : '<li>Teams nominate in turn, in the order on the Commissioner page.' + (set.nomSecs ? ' A team has <b>' + left(set.nomSecs * 1000) + '</b> to nominate before its turn passes.' : '') + ' You can pass.</li>') +
          (set.maxLots ? '<li>At most <b>' + set.maxLots + '</b> players are up at once.</li>' : '') +
          '</ul></div><div class="card"><h2>Contract length</h2><p class="small muted">The winning bid sets the years:</p><table class="t"><thead><tr><th>Winning bid</th><th class="num">Years</th><th>Through</th></tr></thead><tbody>' +
          set.bands.map(function (b) { return '<tr><td>' + fm(b[0]) + (b[1] == null ? ' and up' : ' to ' + fm(b[1])) + '</td><td class="num">' + b[2] + '</td><td>' + (S ? esc(A.thru(S, b[2])) : '') + '</td></tr>'; }).join('') +
          '</tbody></table></div><div class="card"><h2>The commissioner</h2><ul class="aur-rules"><li>Can pause and resume (clocks keep their time), change any setting, edit budgets and spots, undo a bid, take a lot down, give a sale back, enter a sale by hand, bid or nominate for a team, and set a clock.</li><li>Every change is in the public history with the reason given.</li><li>The server saves every move as it happens and keeps backups; if it goes down, the auction pauses itself and nothing closes while it was out.</li></ul></div>' +
          '<div class="card"><h2>Why not CouchManagers</h2><ul class="aur-rules"><li>Budgets, open spots, the hometown discount and contract years are the league\'s own, worked out for you.</li><li>Max bids, overnight pause, nomination tokens or turns, the commissioner\'s fixes: all there.</li><li>Results download straight into the contract sheet format.</li><li>It\'s ours: no ads, and the history stays with the league.</li></ul></div></div>';
        paint(U.qs('#aur-rl', el), h);
      }
      draw(); live(el, draw);
    }
  };

  // ================================================================== Commissioner tools
  DP.pages['auction-admin'] = {
    title: 'Auction commissioner',
    render: function (el) {
      ensureStarted();
      el.innerHTML = pageHead('🧑‍⚖️ Commissioner', 'Run the auction: start, pause, fix mistakes, change settings, manage teams, passwords and backups. Every change is logged for the league to see.') + '<div id="aur-cm"></div>';
      var formsDrawn = false;
      function draw() {
        paint(U.qs('#aur-bar', el), barHtml());
        var box = U.qs('#aur-cm', el), v = AU.v, c = AU.conn;
        if (!v || !c) { box.innerHTML = ''; formsDrawn = false; return; }
        if (!AU.isCm()) {
          if (formsDrawn || !U.qs('#aur-elev', box)) { formsDrawn = false; box.innerHTML = '<div class="card"><h2>Commissioner sign-in</h2><p class="small muted">You\'re signed in as ' + esc(tname(AU.me().t)) + '. The commissioner password unlocks these tools on this device.</p><form id="aur-elev" class="aur-form"><label>Commissioner password <input type="password" id="aur-cpw" autocomplete="current-password"></label><p><button class="btn primary">Unlock</button></p></form></div>'; }
          return;
        }
        if (!formsDrawn) { box.innerHTML = adminHtml(); formsDrawn = true; fillSettings(); }
        paint(U.qs('#aur-cs', box), controlsHtml());
        paint(U.qs('#aur-cl', box), lotsAdminHtml());
        paint(U.qs('#aur-ct', box), teamsAdminHtml());
        paint(U.qs('#aur-cd', box), salesAdminHtml());
        paint(U.qs('#aur-co', box), orderHtml());
      }
      draw(); live(el, draw);
      el.addEventListener('submit', function (e) {
        var f = e.target, id = f.id; e.preventDefault();
        if (id === 'aur-elev') {
          api('POST', '/api/elevate', { password: U.qs('#aur-cpw', f).value }).then(function (j) {
            if (!j.ok) { U.toast(j.err || 'That didn\'t work', 5000); return; }
            AU.conn.me = j.me; saveConn(); AU.start();
          });
        } else if (id === 'aur-set') saveSettings(f);
        else if (id === 'aur-note') { var ni = U.qs('input', f); if (ni.value.trim()) act({ type: 'chat', text: ni.value.trim(), note: true }, 'Announced', U.qs('button', f)).then(function (r) { if (r.ok) ni.value = ''; }); }
        else if (id === 'aur-assign') {
          var pid = U.qs('[name=pid]', f).value, tm = U.qs('[name=team]', f).value, amt = parseM(U.qs('[name=amt]', f).value);
          if (!pid || !tm || !(amt > 0)) { U.toast('Pick a player and a team, and type the price'); return; }
          var mode = U.qs('[name=mode]', f).value;
          if (mode === 'sell') act({ type: 'cm.assign', pid: pid, team: tm, amt: amt, force: U.qs('[name=force]', f).checked, why: U.qs('[name=why]', f).value }, 'Sale entered', U.qs('button', f));
          else act({ type: 'cm.nominate', team: tm, pid: pid, amt: amt }, 'Nominated for ' + tname(tm), U.qs('button', f));
        } else if (id === 'aur-pool') poolAction(f);
      });
      el.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b || !el.contains(b)) return;
        var d = b.dataset, v = AU.v;
        if (d.cm === 'start') { if (confirm('Open the auction now? Nominations and bidding start immediately.')) act({ type: 'cm.start' }, 'The auction is open', b); }
        else if (d.cm === 'pause') { var why = prompt('Why pause? (Everyone sees this.)', 'Short break'); if (why !== null) act({ type: 'cm.pause', why: why || 'Paused by the commissioner' }, 'Paused: clocks stopped', b); }
        else if (d.cm === 'resume') { var mins = prompt('Resume. Give every lot at least this many minutes on its clock (0 = keep each clock where it was):', '60'); if (mins !== null) act({ type: 'cm.resume', minSecs: Math.max(0, Math.round((parseFloat(mins) || 0) * 60)) }, 'Running again', b); }
        else if (d.cm === 'end') { if (confirm('End the auction? Nothing more can be nominated. (You can reopen it.)')) act({ type: 'cm.end' }, 'The auction is over', b); }
        else if (d.cm === 'reopen') act({ type: 'cm.reopenAuction' }, 'Reopened', b);
        else if (d.undo) { if (confirm('Undo the last bid on ' + pn(d.ap) + '? The lot goes back to how it was before it.')) act({ type: 'cm.undo', lot: d.undo }, 'Bid undone', b); }
        else if (d.void) { var w = prompt('Take ' + pn(d.ap) + ' down (back to the pool, no sale)? Reason, for the history:', ''); if (w !== null) act({ type: 'cm.void', lot: d.void, why: w }, 'Taken down', b); }
        else if (d.clockl) { var m2 = prompt('Minutes left on ' + pn(d.ap) + '\'s clock (counting only awake time):', '60'); if (m2 !== null && parseFloat(m2) >= 0) act({ type: 'cm.clock', lot: d.clockl, secs: Math.max(10, Math.round(parseFloat(m2) * 60)) }, 'Clock set', b); }
        else if (d.bidfor) bidForModal(d.bidfor);
        else if (d.unsell) { var how = d.how, w2 = prompt((how === 'reopen' ? 'Put ' + pn(d.ap) + ' back up for bids at his winning bid' : 'Give back the sale of ' + pn(d.ap) + ' (he goes back to the pool)') + '. Reason, for the history:', ''); if (w2 !== null) act({ type: 'cm.unsell', lot: d.unsell, how: how, why: w2 }, 'Done', b); }
        else if (d.tsave) saveTeam(d.tsave, b);
        else if (d.tpw) newTeamPassword(d.tpw, b);
        else if (d.turn) act({ type: 'cm.turn', team: d.turn }, 'Turn set', b);
        else if (d.mv) { var o = v.order.slice(), i = o.indexOf(d.t), j = i + (+d.mv); if (j < 0 || j >= o.length) return; o[i] = o[j]; o[j] = d.t; act({ type: 'cm.order', order: o }, null, b); }
        else if (d.srv) serverTool(d.srv, b);
        else if (d.band === 'add') { var tb = U.qs('#aur-bands tbody', el); tb.insertAdjacentHTML('beforeend', bandRow(['', '', ''])); }
        else if (d.band === 'del') { var tr = b.closest('tr'); if (tr) tr.remove(); }
        else if (d.reload) { formsDrawn = false; draw(); }
      });
      el.addEventListener('input', function (e) { if (e.target.id === 'aur-pq' || e.target.id === 'aur-aq') poolSearch(e.target); });
    }
  };
  function adminHtml() {
    var c = AU.conn, v = AU.v;
    return '<div class="grid g2"><div class="card"><h2>Auction</h2><div id="aur-cs"></div><form id="aur-note" class="aur-chat"><input type="text" maxlength="500" placeholder="Announcement to every team" aria-label="Announcement"><button class="btn sm">Announce</button></form></div>' +
      '<div class="card"><h2>Players up</h2><div id="aur-cl"></div></div></div>' +
      '<div class="card"><h2>Teams</h2><p class="small muted">Change a budget or open spots (for a trade, a penalty, a mistake). A budget under what a team has already won and leads needs "anyway".' + (c.mode === 'server' ? ' <b>New password</b> makes a new one for that team and signs its devices out.' : '') + '</p><div id="aur-ct"></div></div>' +
      '<div class="card"><h2>Settings</h2><form id="aur-set" class="aur-form aur-setf"></form></div>' +
      '<div class="grid g2"><div class="card"><h2>Sales</h2><div id="aur-cd"></div></div><div class="card"><h2>Enter a sale or nominate for a team</h2>' +
      '<form id="aur-assign" class="aur-form"><input type="search" id="aur-aq" placeholder="Find a player in the pool" aria-label="Find a player" autocomplete="off"><select name="pid" aria-label="Player"><option value="">Pick a player above</option></select>' +
      '<select name="team" aria-label="Team"><option value="">Team</option>' + v.teams.map(function (x) { return '<option value="' + esc(x.t) + '">' + esc(x.name) + '</option>'; }).join('') + '</select>' +
      '<label>Price / opening bid ($M) <input type="text" name="amt" inputmode="decimal"></label><select name="mode" aria-label="What to do"><option value="sell">Enter as sold (a sale made outside the room)</option><option value="nom">Nominate for this team</option></select>' +
      '<label><input type="checkbox" name="force"> Anyway, over the team\'s max bid</label><input type="text" name="why" placeholder="Reason (for the history)" aria-label="Reason"><p><button class="btn primary">Do it</button></p></form></div></div>' +
      '<div class="card"><h2>Nomination order</h2><div id="aur-co"></div></div>' +
      '<div class="card"><h2>Player pool</h2><p class="small muted">Take a player out (retired, signed elsewhere), put one back, add one who\'s missing, or change who gets the hometown discount.</p><form id="aur-pool" class="aur-form"><input type="search" id="aur-pq" placeholder="Find a player (pool or HQ)" aria-label="Find a player" autocomplete="off"><div id="aur-pr"></div></form></div>' +
      (c.mode === 'server' ? '<div class="card"><h2>Server</h2><p class="small muted">Backups are taken on their own every few minutes while anything changes, and before any restore. Restoring puts the auction back to that moment and pauses it.</p><div class="controls"><button class="btn sm" data-srv="backups">Backups…</button><button class="btn sm" data-srv="backup">Back up now</button><button class="btn sm" data-srv="export">⬇ Download everything (JSON)</button><button class="btn sm" data-srv="devices">Signed-in devices</button><button class="btn sm" data-srv="cmpw">Change commissioner password</button></div><div id="aur-srv"></div></div>'
        : '<div class="card"><h2>Practice room</h2><p class="small muted">Everything here is on this device only.</p><button class="btn sm danger" data-srv="preset">Throw away this practice auction</button></div>');
  }
  function controlsHtml() {
    var v = AU.v, S = AU.state(), sold = v.done.filter(function (d) { return !d.ret && !d.void; }).length, h = '<p>';
    h += v.status === 'setup' ? '<b>Not open yet.</b> ' + (v.settings.startAt ? 'Opens on its own ' + esc(when(v.settings.startAt)) + '.' : 'Opens when you start it.') : v.status === 'done' ? '<b>Over.</b>' : v.paused ? '<b class="bad">Paused</b> since ' + esc(when(v.paused.at)) + ': ' + esc(v.paused.why || '') : '<b class="good">Open.</b>';
    h += ' ' + v.lots.length + ' up · ' + sold + ' sold · ' + Object.keys(AU.pool).filter(function (pid) { return A.available(S, pid); }).length + ' available</p><div class="controls">';
    if (v.status === 'setup') h += '<button class="btn primary" data-cm="start">Start the auction now</button>';
    if (v.status === 'live' && !v.paused) h += '<button class="btn" data-cm="pause">⏸ Pause</button>';
    if (v.paused) h += '<button class="btn primary" data-cm="resume">▶ Resume</button>';
    if (v.status === 'live') h += '<button class="btn ghost" data-cm="end"' + (v.lots.length ? ' disabled title="Close or take down every lot first"' : '') + '>End the auction</button>';
    if (v.status === 'done') h += '<button class="btn" data-cm="reopen">Reopen</button>';
    return h + '</div>';
  }
  function lotsAdminHtml() {
    var v = AU.v; if (!v.lots.length) return '<p class="muted small">No lots open.</p>';
    return '<ul class="aur-adm">' + v.lots.slice().sort(function (a, b) { return a.ends - b.ends; }).map(function (L) {
      return '<li><div><b>' + esc(pn(L.pid)) + '</b> ' + fm(L.bid) + ' ' + badge(L.by) + esc(tname(L.by)) + ' · ' + clk(L.ends, v.paused) + '</div><div class="controls">' +
        '<button class="btn sm" data-undo="' + esc(L.id) + '" data-ap="' + esc(L.pid) + '"' + (L.undo ? '' : ' disabled title="No bid to undo"') + '>Undo last bid</button>' +
        '<button class="btn sm" data-bidfor="' + esc(L.id) + '">Bid for a team</button><button class="btn sm" data-clockl="' + esc(L.id) + '" data-ap="' + esc(L.pid) + '">Clock</button>' +
        '<button class="btn sm danger" data-void="' + esc(L.id) + '" data-ap="' + esc(L.pid) + '">Take down</button></div></li>';
    }).join('') + '</ul>';
  }
  function teamsAdminHtml() {
    var v = AU.v, srv = AU.conn.mode === 'server';
    return '<div class="tbl-wrap"><table class="t aur-tedit"><thead><tr><th>Team</th><th class="num">Budget $M</th><th class="num">Open spots</th>' + (v.settings.nomMode === 'tokens' ? '<th class="num">Nominations</th>' : '') + '<th class="num">Money left</th><th></th></tr></thead><tbody>' +
      v.teams.map(function (x) {
        return '<tr><td>' + chip(x.t) + '</td><td class="num"><input type="text" inputmode="decimal" data-keep="tb-' + esc(x.t) + '" data-tb="' + esc(x.t) + '" value="' + inM(x.budget) + '" aria-label="' + esc(x.name) + ' budget"></td>' +
          '<td class="num"><input type="number" min="0" max="99" data-keep="ts-' + esc(x.t) + '" data-ts="' + esc(x.t) + '" value="' + x.spots + '" aria-label="' + esc(x.name) + ' open spots"></td>' +
          (v.settings.nomMode === 'tokens' ? '<td class="num"><input type="number" min="0" max="50" data-keep="tk-' + esc(x.t) + '" data-tk="' + esc(x.t) + '" value="' + (v.tok[x.t] || 0) + '" aria-label="' + esc(x.name) + ' nominations"></td>' : '') +
          '<td class="num">' + fm(x.money) + '</td><td class="aur-tbtn"><button class="btn sm" data-tsave="' + esc(x.t) + '">Save</button>' + (srv ? '<button class="btn sm ghost" data-tpw="' + esc(x.t) + '">New password</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  function salesAdminHtml() {
    var v = AU.v, sold = v.done.filter(function (d) { return !d.ret && !d.void; }).slice().reverse();
    if (!sold.length) return '<p class="muted small">Nothing sold yet.</p>';
    return '<ul class="aur-adm">' + sold.slice(0, 40).map(function (d) {
      return '<li><div><b>' + esc(pn(d.pid)) + '</b> ' + badge(d.by) + esc(tname(d.by)) + ' ' + fm(d.bid) + ' · ' + years(d.term) + '</div><div class="controls"><button class="btn sm" data-unsell="' + esc(d.id) + '" data-how="reopen" data-ap="' + esc(d.pid) + '">Back up for bids</button><button class="btn sm ghost" data-unsell="' + esc(d.id) + '" data-how="pool" data-ap="' + esc(d.pid) + '">Back to the pool</button></div></li>';
    }).join('') + '</ul>' + (sold.length > 40 ? '<p class="small faint">The 40 most recent. Older ones are on the history page.</p>' : '');
  }
  function orderHtml() {
    var v = AU.v, cur = v.turn && v.order[v.turn.i];
    return '<p class="small muted">' + (v.settings.nomMode === 'turns' ? 'Teams nominate in this order. Set whose turn it is with ▶.' : 'Used when nominations are by turns (Settings). Now: tokens.') + '</p><ol class="aur-order">' + v.order.map(function (t, i) {
      return '<li class="' + (t === cur ? 'on' : '') + '">' + chip(t, t === cur) + '<span class="aur-ob"><button class="btn sm ghost" data-mv="-1" data-t="' + esc(t) + '" aria-label="Move ' + esc(tname(t)) + ' up"' + (i ? '' : ' disabled') + '>↑</button><button class="btn sm ghost" data-mv="1" data-t="' + esc(t) + '" aria-label="Move ' + esc(tname(t)) + ' down"' + (i < v.order.length - 1 ? '' : ' disabled') + '>↓</button>' + (v.settings.nomMode === 'turns' ? '<button class="btn sm ghost" data-turn="' + esc(t) + '" aria-label="Make it ' + esc(U.poss(tname(t))) + ' turn">▶</button>' : '') + '</span></li>';
    }).join('') + '</ol>';
  }
  function saveTeam(t, b) {
    var row = b.closest('tr'), bud = parseM(U.qs('[data-tb]', row).value), sp = +U.qs('[data-ts]', row).value, tk = U.qs('[data-tk]', row);
    var x = T(t), a = { type: 'cm.team', team: t };
    if (!(Math.abs(bud) >= 0)) { U.toast('Type the budget in $M'); return; }
    if (bud !== x.budget) a.budget = bud;
    if (sp !== x.spots) a.spots = sp;
    if (tk && +tk.value !== (AU.v.tok[t] || 0)) a.tok = +tk.value;
    if (Object.keys(a).length === 2) { U.toast('Nothing changed for ' + x.name); return; }
    act(a, 'Saved', b).then(function (r) {
      if (!r.ok && /anyway/.test(r.err || '') && confirm(r.err + '\n\nDo it anyway?')) { a.force = true; act(a, 'Saved', b); }
      else if (r.ok) U.qsa('input', row).forEach(function (i) { i.defaultValue = i.value; });
    });
  }
  function newTeamPassword(t, b) {
    if (!confirm('Make a new password for ' + tname(t) + '? Its devices are signed out and the old password stops working.')) return;
    b.disabled = true;
    api('POST', '/api/team-password', { team: t }).then(function (j) {
      b.disabled = false;
      if (!j.ok) { U.toast(j.err || 'That didn\'t work', 5000); return; }
      ui.modal('<h2>New password for ' + esc(tname(t)) + '</h2><p class="aur-pw">' + esc(j.password) + '</p><p class="small muted">Send it to the manager privately. It\'s shown only now.</p><p><button class="btn" id="aur-pwc">Copy</button> <button class="btn ghost" onclick="DP.ui.closeModal()">Done</button></p>');
      U.qs('#aur-pwc').addEventListener('click', function () { U.copy(tname(t) + ' auction password: ' + j.password); });
    });
  }
  function bidForModal(lid) {
    var v = AU.v, L = v.lots.filter(function (x) { return x.id === lid; })[0]; if (!L) return;
    ui.modal('<h2>Bid for a team: ' + esc(pn(L.pid)) + '</h2><p class="small muted">For a manager who couldn\'t get in. It goes in the history as entered by the commissioner. Now ' + fm(L.bid) + ', ' + esc(tname(L.by)) + '.</p><form id="aur-bff" class="aur-form"><select id="aur-bft" aria-label="Team">' + v.teams.filter(function (x) { return x.t !== L.by; }).map(function (x) { return '<option value="' + esc(x.t) + '">' + esc(x.name) + '</option>'; }).join('') + '</select><label>Bid ($M) <input type="text" id="aur-bfa" inputmode="decimal" value="' + inM(L.bid + v.settings.step) + '"></label><p><button class="btn primary" id="aur-bfok">Bid</button> <button type="button" class="btn ghost" onclick="DP.ui.closeModal()">Cancel</button></p></form>');
    U.qs('#aur-bff').addEventListener('submit', function (e) {
      e.preventDefault();
      var a = parseM(U.qs('#aur-bfa').value); if (!(a > 0)) { U.toast('Type a bid in $M'); return; }
      act({ type: 'cm.bid', team: U.qs('#aur-bft').value, lot: lid, amt: a }, 'Bid entered', U.qs('#aur-bfok')).then(function (r) { if (r.ok) ui.closeModal(); });
    });
  }
  // ---------------- settings form
  function bandRow(b) { return '<tr><td><input type="text" inputmode="decimal" value="' + (b[0] === '' ? '' : inM(b[0])) + '" aria-label="From $M"></td><td><input type="text" inputmode="decimal" value="' + (b[1] == null || b[1] === '' ? '' : inM(b[1])) + '" placeholder="and up" aria-label="To $M"></td><td><input type="number" min="1" max="15" value="' + esc(b[2]) + '" aria-label="Years"></td><td><button type="button" class="btn sm ghost" data-band="del" aria-label="Remove this band">✕</button></td></tr>'; }
  function fillSettings() {
    var f = U.qs('#aur-set'), s = AU.v.settings, sl = s.sleep;
    var tm = function (m) { return pad(Math.floor(m / 60)) + ':' + pad(m % 60); };
    var dt = s.startAt ? new Date(s.startAt - new Date(s.startAt).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
    f.innerHTML = '<div class="aur-setg">' +
      '<label>Name <input type="text" name="name" maxlength="80" value="' + esc(s.name) + '"></label>' +
      '<label>Contracts start <input type="text" name="firstSeason" value="' + esc(s.firstSeason) + '" placeholder="2027-28"></label>' +
      '<label>Minimum bid ($M) <input type="text" name="minBid" inputmode="decimal" value="' + inM(s.minBid) + '"></label>' +
      '<label>Bid step ($M) <input type="text" name="step" inputmode="decimal" value="' + inM(s.step) + '"></label>' +
      '<label>Clock for a new lot (hours) <input type="text" name="openH" inputmode="decimal" value="' + +(s.openSecs / 3600).toFixed(3) + '"></label>' +
      '<label>Time left after a new high bid (hours) <input type="text" name="extH" inputmode="decimal" value="' + +(s.extSecs / 3600).toFixed(3) + '"></label>' +
      '<label><input type="checkbox" name="sleepOn"' + (sl.on ? ' checked' : '') + '> Overnight pause</label>' +
      '<label>Clocks stop at <input type="time" name="sleepFrom" value="' + tm(sl.from) + '"></label>' +
      '<label>and start again at <input type="time" name="sleepTo" value="' + tm(sl.to) + '"></label>' +
      '<label>Time zone <input type="text" name="tz" value="' + esc(sl.tz) + '" placeholder="America/New_York"></label>' +
      '<label><input type="checkbox" name="sleepBids"' + (s.sleepBids ? ' checked' : '') + '> Take bids overnight (clocks still wait)</label>' +
      '<label>Nominations <select name="nomMode"><option value="tokens"' + (s.nomMode === 'tokens' ? ' selected' : '') + '>Tokens (a slow auction over days)</option><option value="turns"' + (s.nomMode === 'turns' ? ' selected' : '') + '>Turns (one team at a time, a live night)</option></select></label>' +
      '<label>Tokens per team <input type="number" name="nomPerTeam" min="0" max="50" value="' + s.nomPerTeam + '"></label>' +
      '<label>A closed lot gives its token to the <select name="tokenTo"><option value="nominator"' + (s.tokenTo === 'nominator' ? ' selected' : '') + '>nominator</option><option value="winner"' + (s.tokenTo === 'winner' ? ' selected' : '') + '>winner</option></select></label>' +
      '<label>Most players up at once (0 = no limit) <input type="number" name="maxLots" min="0" max="500" value="' + s.maxLots + '"></label>' +
      '<label>Time to nominate on a turn (minutes, 0 = no limit) <input type="text" name="nomMin" inputmode="decimal" value="' + +(s.nomSecs / 60).toFixed(2) + '"></label>' +
      '<label><input type="checkbox" name="reserve"' + (s.reserve ? ' checked' : '') + '> Max bid keeps the minimum for each other open spot</label>' +
      '<label>Hometown discount (%) <input type="number" name="htdPct" min="0" max="100" value="' + s.htdPct + '"></label>' +
      '<label>Lowest salary after the discount ($M) <input type="text" name="minSalary" inputmode="decimal" value="' + inM(s.minSalary) + '"></label>' +
      '<label>Opens on its own at (your time; empty = when you start it) <input type="datetime-local" name="startAt" value="' + dt + '"></label></div>' +
      '<h3 class="aur-h3">Contract years by winning bid</h3><table class="t" id="aur-bands"><thead><tr><th>From $M</th><th>To $M</th><th>Years</th><th></th></tr></thead><tbody>' + s.bands.map(bandRow).join('') + '</tbody></table>' +
      '<p class="controls"><button type="button" class="btn sm ghost" data-band="add">+ Band</button></p>' +
      '<p class="controls"><button class="btn primary">Save settings</button><button type="button" class="btn ghost" data-reload="1">Reset form</button><span class="small muted">Clocks keep the time they have left when the timing changes.</span></p>';
  }
  function saveSettings(f) {
    var s = AU.v.settings, g = function (n) { return f.elements[n]; }, p = {}, err = '';
    var num = function (n, mul) { var x = parseFloat(g(n).value); if (!isFinite(x) || x < 0) { err = err || 'Check "' + g(n).closest('label').textContent.trim() + '"'; return 0; } return Math.round(x * mul); };
    var tmin = function (n) { var m = /^(\d{1,2}):(\d{2})/.exec(g(n).value); return m ? +m[1] * 60 + +m[2] : 0; };
    p.name = g('name').value; p.firstSeason = g('firstSeason').value.trim();
    p.minBid = parseM(g('minBid').value); p.step = parseM(g('step').value); p.minSalary = parseM(g('minSalary').value);
    p.openSecs = num('openH', 3600); p.extSecs = num('extH', 3600); p.nomSecs = num('nomMin', 60);
    p.sleep = { on: g('sleepOn').checked, from: tmin('sleepFrom'), to: tmin('sleepTo'), tz: g('tz').value.trim() || 'America/New_York' };
    p.sleepBids = g('sleepBids').checked; p.reserve = g('reserve').checked;
    p.nomMode = g('nomMode').value; p.tokenTo = g('tokenTo').value;
    p.nomPerTeam = +g('nomPerTeam').value; p.maxLots = +g('maxLots').value; p.htdPct = +g('htdPct').value;
    var st = g('startAt').value; p.startAt = st ? new Date(st).getTime() : 0;
    p.bands = U.qsa('#aur-bands tbody tr', f).map(function (tr) { var i = U.qsa('input', tr); return [parseM(i[0].value), i[1].value.trim() ? parseM(i[1].value) : null, +i[2].value]; });
    ['minBid', 'step', 'minSalary'].forEach(function (k) { if (!(p[k] >= 0)) err = err || 'Check the $M amounts'; });
    if (p.bands.some(function (b) { return !(b[0] >= 0) || (b[1] !== null && !(b[1] >= 0)); })) err = err || 'Check the contract bands';
    if (err) { U.toast(err, 5000); return; }
    var patch = {};
    Object.keys(p).forEach(function (k) { if (JSON.stringify(p[k]) !== JSON.stringify(s[k])) patch[k] = p[k]; });
    if (!Object.keys(patch).length) { U.toast('Nothing changed'); return; }
    act({ type: 'cm.settings', patch: patch }, 'Settings saved', U.qs('button.primary', f));
  }
  // ---------------- pool search (the pool editor and the assign form)
  function poolSearch(inp) {
    var q = inp.value.trim().toLowerCase(), S = AU.state(); if (!S) return;
    var hits = Object.keys(AU.pool).map(function (pid) { return AU.pool[pid]; }).filter(function (p) { return q && p.n.toLowerCase().indexOf(q) >= 0; }).sort(function (a, b) { return (b.v || 0) - (a.v || 0); }).slice(0, 12);
    if (inp.id === 'aur-aq') {
      var sel = U.qs('#aur-assign [name=pid]');
      sel.innerHTML = hits.length ? hits.map(function (p) { var st = A.available(S, p.id) ? '' : A.sale(S, p.id) ? ' (sold)' : A.openLot(S, p.id) ? ' (up now)' : ' (out of the pool)'; return '<option value="' + esc(p.id) + '">' + esc(p.n + ' · ' + (p.pos || '') + ' ' + (p.nhl || '') + st) + '</option>'; }).join('') : '<option value="">No match</option>';
      return;
    }
    var box = U.qs('#aur-pr'), E = DP.E, inPool = {};
    hits.forEach(function (p) { inPool[p.id] = 1; });
    var extra = q.length > 2 && E ? E.P.filter(function (p) { return !AU.pool[String(p.id)] && p.n.toLowerCase().indexOf(q) >= 0; }).slice(0, 6) : [];
    box.innerHTML = '<ul class="aur-adm">' + hits.map(function (p) {
      var st = A.sale(S, p.id) ? 'sold' : A.openLot(S, p.id) ? 'up now' : p.out ? 'out of the pool' : 'available';
      return '<li><div><b>' + esc(p.n) + '</b> <span class="faint small">' + pline(p.id) + ' · ' + st + (p.htd ? ' · 🏠 ' + esc(tname(p.htd)) : '') + '</span></div><div class="controls">' +
        (p.out ? '<button type="button" class="btn sm" data-pool="restore" data-ap="' + esc(p.id) + '">Put back</button>' : st === 'available' ? '<button type="button" class="btn sm ghost" data-pool="remove" data-ap="' + esc(p.id) + '">Take out</button>' : '') +
        '<select data-htd="' + esc(p.id) + '" aria-label="Hometown discount team for ' + esc(p.n) + '"><option value="">No hometown discount</option>' + AU.v.teams.map(function (x) { return '<option value="' + esc(x.t) + '"' + (p.htd === x.t ? ' selected' : '') + '>🏠 ' + esc(x.name) + '</option>'; }).join('') + '</select></div></li>';
    }).join('') + extra.map(function (p) {
      return '<li><div><b>' + esc(p.n) + '</b> <span class="faint small">' + esc([p.pos, p.nt || p.t].filter(Boolean).join(' · ')) + ' · not in the pool' + (p.gm ? ' (on ' + esc(U.teamName(p.gm)) + ')' : '') + '</span></div><div class="controls"><button type="button" class="btn sm" data-pool="add" data-hq="' + esc(String(p.id)) + '">Add to the pool</button></div></li>';
    }).join('') + '</ul>' + (q && !hits.length && !extra.length ? '<p class="small muted">No match. Add someone by hand:</p>' : '') +
      (q ? '<div class="controls"><input type="text" id="aur-addn" placeholder="Name" value="' + esc(inp.value.trim()) + '" aria-label="Name"><input type="text" id="aur-addp" placeholder="Pos" style="width:60px" aria-label="Position"><input type="text" id="aur-addt" placeholder="NHL team" style="width:80px" aria-label="NHL team"><button type="button" class="btn sm" data-pool="addnew">Add by hand</button></div>' : '');
    if (!box.dataset.wired) {
      box.dataset.wired = 1;
      box.addEventListener('click', function (e) {
        var b = e.target.closest('[data-pool]'); if (!b) return;
        var k = b.dataset.pool, pid = b.dataset.ap;
        if (k === 'remove') act({ type: 'cm.pool', pid: pid, remove: true }, 'Taken out', b).then(function () { poolSearch(inp); });
        if (k === 'restore') act({ type: 'cm.pool', pid: pid, restore: true }, 'Back in the pool', b).then(function () { poolSearch(inp); });
        if (k === 'add') {
          var hp = DP.E.P.filter(function (p) { return String(p.id) === b.dataset.hq; })[0]; if (!hp) return;
          var ap = DP.E.auctionPrice(hp, 1), x = { id: String(hp.id), n: hp.n, pos: String(hp.pos || '').slice(0, 12), nhl: String(hp.nt || hp.t || '').slice(0, 12) };
          if (typeof hp.age === 'number') x.age = Math.floor(hp.age); if (ap) x.v = Math.round(ap.mid * 100); if (hp.gm) x.from = hp.gm;
          act({ type: 'cm.pool', add: x }, hp.n + ' added', b).then(function () { poolSearch(inp); });
        }
        if (k === 'addnew') {
          var n = U.qs('#aur-addn').value.trim(); if (!n) { U.toast('Type a name'); return; }
          act({ type: 'cm.pool', add: { id: 'x' + Date.now().toString(36), n: n, pos: U.qs('#aur-addp').value.trim().slice(0, 12), nhl: U.qs('#aur-addt').value.trim().slice(0, 12) } }, n + ' added', b).then(function () { poolSearch(inp); });
        }
      });
      box.addEventListener('change', function (e) { var s = e.target.closest('[data-htd]'); if (s) act({ type: 'cm.pool', pid: s.dataset.htd, htd: s.value || null }, 'Hometown discount set'); });
    }
  }
  function poolAction() { /* the pool form's own buttons do the work */ }
  // ---------------- the server's tools
  function serverTool(k, b) {
    var box = U.qs('#aur-srv');
    if (k === 'preset') { if (confirm('Throw away this practice auction?')) { U.store.del(PK); AU.P = null; AU.v = null; AU.start(); location.hash = '#/auction-setup'; } return; }
    if (k === 'backup') { api('POST', '/api/backup-now', {}).then(function (j) { U.toast(j.ok ? 'Backed up: ' + j.file : j.err, 5000); }); return; }
    if (k === 'export') {
      api('GET', '/api/export').then(function (j) { if (j.http !== 200) { U.toast(j.err || 'That didn\'t work'); return; } delete j.http; U.download('auction-export-' + new Date().toISOString().slice(0, 16).replace(/:/g, '') + '.json', JSON.stringify(j, null, 1), 'application/json'); });
      return;
    }
    if (k === 'backups') {
      api('GET', '/api/backups').then(function (j) {
        if (!j.ok) { U.toast(j.err); return; }
        box.innerHTML = '<p class="small muted">' + j.records + ' moves saved since setup. Newest first.</p><ul class="aur-adm">' + j.backups.slice().reverse().slice(0, 60).map(function (f) { return '<li><div class="small">' + esc(f) + '</div><div class="controls"><button class="btn sm danger" data-srv="restore" data-file="' + esc(f) + '">Restore</button></div></li>'; }).join('') + '</ul>';
      });
      return;
    }
    if (k === 'restore') {
      var f = b.dataset.file;
      if (!confirm('Put the auction back to ' + f + '? Everything after it is undone for everyone (it\'s kept in a backup first), and the auction is paused.')) return;
      api('POST', '/api/restore', { file: f }).then(function (j) { U.toast(j.ok ? 'Restored. The auction is paused: check it, then resume.' : j.err, 6000); if (j.ok) AU.start(); });
      return;
    }
    if (k === 'devices') {
      api('GET', '/api/devices').then(function (j) {
        if (!j.ok) { U.toast(j.err); return; }
        box.innerHTML = '<div class="tbl-wrap"><table class="t"><thead><tr><th>Who</th><th>Signed in</th><th>Last used</th><th>Device</th></tr></thead><tbody>' + j.devices.map(function (d) { return '<tr><td>' + (d.c && !d.t ? 'Commissioner' : chip(d.t)) + (d.c && d.t ? ' + commissioner' : '') + '</td><td class="small">' + esc(when(d.at)) + '</td><td class="small">' + esc(when(d.used)) + '</td><td class="small faint">' + esc(d.ua || '') + '</td></tr>'; }).join('') + '</tbody></table></div>';
      });
      return;
    }
    if (k === 'cmpw') {
      ui.modal('<h2>Change the commissioner password</h2><form id="aur-cpf" class="aur-form"><label>Current <input type="password" id="aur-c0" autocomplete="current-password"></label><label>New (8+ characters) <input type="password" id="aur-c1" autocomplete="new-password"></label><p><button class="btn primary">Change</button> <button type="button" class="btn ghost" onclick="DP.ui.closeModal()">Cancel</button></p></form>');
      U.qs('#aur-cpf').addEventListener('submit', function (e) {
        e.preventDefault();
        api('POST', '/api/commish-password', { old: U.qs('#aur-c0').value, password: U.qs('#aur-c1').value }).then(function (j) { U.toast(j.ok ? 'Changed. Other commissioner devices were signed out.' : j.err, 5000); if (j.ok) ui.closeModal(); });
      });
    }
  }

  // ================================================================== Sign in & setup
  DP.pages['auction-setup'] = {
    title: 'Auction sign-in & setup',
    render: function (el, hsh) {
      ensureStarted();
      var url0 = cleanUrl(hsh.q.server || (AU.conn && AU.conn.url) || U.store.get('aur_url', '') || '');
      el.innerHTML = pageHead('🔑 Sign in & set up', 'Each team has its own password from the commissioner. Sign in once on each phone or computer; it stays signed in.') +
        '<div class="grid g2"><div class="card" id="aur-si"></div><div class="card" id="aur-pr0"></div></div><div class="card" id="aur-new"></div>';
      var hello = null;
      function drawSignIn() {
        var c = AU.conn, box = U.qs('#aur-si', el), h = '<h2>Sign in</h2>';
        if (c && c.mode === 'server' && c.token) {
          h += '<p>Signed in to <b>' + esc(c.url) + '</b> as ' + (c.me && c.me.t ? chip(c.me.t, true) : '<b>Commissioner</b>') + (c.me && c.me.c && c.me.t ? ' (with commissioner tools)' : '') + '.</p><p class="controls"><a class="btn primary" href="#/auction-room">Go to the room</a><button class="btn" data-si="out">Sign out</button><button class="btn ghost" data-si="outall">Sign out everywhere</button></p>';
          if (c.me && c.me.t) h += '<details><summary>Change my password</summary><form id="aur-pwf" class="aur-form"><label>Current password <input type="password" id="aur-p0" autocomplete="current-password"></label><label>New password (6+ characters) <input type="password" id="aur-p1" autocomplete="new-password"></label><label><input type="checkbox" id="aur-p2" checked> Sign out my other devices</label><p><button class="btn">Change</button></p></form></details>';
          paint(box, h); return;
        }
        h += '<form id="aur-cf" class="aur-form"><label>Auction server address <input type="url" id="aur-url" value="' + esc(url0) + '" placeholder="https://auction.example.com" autocomplete="url"></label><p><button class="btn">Check</button></p></form>';
        if (hello && hello.ok) {
          if (!hello.setup) h += '<p class="callout">This server has no auction set up yet. The commissioner sets it up below.</p>';
          else h += '<p class="small muted">' + esc(hello.name) + ' · ' + esc({ setup: 'not open yet', live: 'open', done: 'over' }[hello.status] || hello.status) + '</p><form id="aur-lf2" class="aur-form"><label>Team <select id="aur-lt">' + hello.teams.map(function (x) { return '<option value="' + esc(x.t) + '"' + (x.t === (hsh.q.team || DP.state.team) ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '<option value="*commish*">Commissioner (no team)</option></select></label><label>Password <input type="password" id="aur-lp" autocomplete="current-password" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX"></label><p><button class="btn primary">Sign in</button></p></form>';
        } else if (hello) h += '<p class="callout bad">' + esc(hello.err || 'That isn\'t an auction server') + '</p>';
        if (AU.err && AU.live === 'out') h += '<p class="small warn">' + esc(AU.err) + '.</p>';
        paint(box, h);
      }
      function drawPractice() {
        var c = AU.conn, P = AU.P || U.store.get(PK, null), h = '<h2>Practice room</h2><p class="small muted">The same rules and screens, on this device, with 13 bot teams bidding against you. Clocks are short (2 minutes, 30 seconds after a bid) and there\'s no overnight pause. Nothing is shared.</p>';
        h += '<form id="aur-pf" class="aur-form"><label>Play as <select id="aur-pt">' + U.teamOptions(DP.state.team || DP.meta.gms[0].code) + '</select></label><label><input type="checkbox" id="aur-pall"> Every unowned NHL player in the pool (bigger)</label><p class="controls"><button class="btn">' + (P ? 'Start a new practice auction' : 'Start a practice auction') + '</button>' + (P ? (c && c.mode === 'practice' ? '<a class="btn primary" href="#/auction-room">Back to it</a>' : '<button type="button" class="btn primary" data-si="resume">Go back to the practice auction</button>') : '') + '</p></form>';
        paint(U.qs('#aur-pr0', el), h);
      }
      function drawNew() {
        var box = U.qs('#aur-new', el);
        if (box.dataset.drawn) return;
        box.dataset.drawn = 1;
        var s = hqSetup();
        box.innerHTML = '<details' + (hsh.q.setup ? ' open' : '') + '><summary><b>Commissioner: set up the auction on a server</b></summary>' +
          '<p class="small muted">Budgets are each team\'s ' + esc(s.settings.firstSeason) + ' cap space after the contracts it already has, dead cap and traded cap (the Offseason Planner\'s numbers). Open spots are the roster limit minus next season\'s signed players. The pool is every UFA coming off a league contract plus unowned NHL players. Check and change any of it before you create the auction; budgets, spots and the pool can still be changed afterwards.</p>' +
          '<form id="aur-sf" class="aur-form"><label>Server address <input type="url" id="aur-surl" value="' + esc(url0) + '" placeholder="https://auction.example.com"></label><label>Setup key (printed by the server when it starts) <input type="text" id="aur-skey" autocomplete="off" spellcheck="false"></label>' +
          '<label>Commissioner password (8+ characters; empty = make one) <input type="password" id="aur-scp" autocomplete="new-password"></label><label>Auction name <input type="text" id="aur-sn" value="' + esc(s.settings.name) + '"></label>' +
          '<label><input type="checkbox" id="aur-sall"> Every unowned NHL player in the pool (not just those HQ values over the minimum)</label>' +
          '<div class="tbl-wrap"><table class="t aur-tedit"><thead><tr><th>Team</th><th class="num">Budget $M</th><th class="num">Open spots</th></tr></thead><tbody>' + s.teams.map(function (x) {
            return '<tr><td>' + U.teamChip(x.t) + '</td><td class="num"><input type="text" inputmode="decimal" data-sb="' + esc(x.t) + '" value="' + inM(x.budget) + '" aria-label="' + esc(x.name) + ' budget"></td><td class="num"><input type="number" min="0" max="99" data-ss="' + esc(x.t) + '" value="' + x.spots + '" aria-label="' + esc(x.name) + ' open spots"></td></tr>';
          }).join('') + '</tbody></table></div><p class="small muted" id="aur-spool"></p>' +
          '<p class="small muted">The rest of the settings (clocks, overnight pause, nominations, contract bands) start at the league defaults and are changed on the Commissioner page.</p>' +
          '<p class="controls"><button class="btn primary">Create the auction</button><button type="button" class="btn ghost" data-si="setupfile">⬇ Download this setup (JSON)</button></p></form></details>';
        var cnt = function () { var n = hqSetup({ all: U.qs('#aur-sall', box).checked }).pool; U.qs('#aur-spool', box).textContent = n.length + ' players in the pool (' + n.filter(function (p) { return p.from; }).length + ' coming off league contracts, ' + n.filter(function (p) { return p.htd; }).length + ' with a hometown discount).'; };
        cnt(); U.qs('#aur-sall', box).addEventListener('change', cnt);
      }
      function setupFromForm() {
        var box = U.qs('#aur-new', el), s = hqSetup({ all: U.qs('#aur-sall', box).checked });
        s.settings.name = U.qs('#aur-sn', box).value.trim() || s.settings.name;
        var bad = '';
        s.teams.forEach(function (x) {
          var b = parseM(String(U.qs('[data-sb="' + x.t + '"]', box).value).replace(/^-/, '')), neg = /^\s*-/.test(U.qs('[data-sb="' + x.t + '"]', box).value);
          if (!(b >= 0)) bad = bad || x.name + '\'s budget'; else x.budget = neg ? -b : b;
          var sp = +U.qs('[data-ss="' + x.t + '"]', box).value; if (!(sp >= 0 && sp <= 99)) bad = bad || x.name + '\'s open spots'; else x.spots = sp;
        });
        if (bad) { U.toast('Check ' + bad); return null; }
        return s;
      }
      function draw() { paint(U.qs('#aur-bar', el), barHtml()); drawSignIn(); drawPractice(); drawNew(); }
      function check(u) {
        u = cleanUrl(u); if (!u) { U.toast('Type the server address'); return; }
        url0 = u; U.store.set('aur_url', u);
        api('GET', '/api/hello', undefined, u, null).then(function (j) { hello = j.ok && j.server === 'dynasty-puck-auction' ? j : { ok: false, err: j.ok ? 'That address answers, but it isn\'t an auction server' : j.err }; drawSignIn(); var p = U.qs('#aur-lp', el); if (p) p.focus(); });
      }
      draw(); live(el, draw);
      // a link from the commissioner (…#/auction-setup?server=…) checks the server straight away
      if (url0 && !(AU.conn && AU.conn.token)) check(url0);
      else if (!url0 && !(AU.conn && AU.conn.token) && /^https?:$/.test(location.protocol) && !/\.github\.io$/.test(location.hostname)) api('GET', '/api/hello', undefined, location.origin, null).then(function (j) { if (j.ok && j.server === 'dynasty-puck-auction' && !url0) { url0 = location.origin; hello = j; drawSignIn(); var su = U.qs('#aur-surl', el); if (su && !su.value) su.value = url0; } });
      el.addEventListener('submit', function (e) {
        var f = e.target; e.preventDefault();
        if (f.id === 'aur-cf') check(U.qs('#aur-url', f).value);
        else if (f.id === 'aur-lf2') {
          var t = U.qs('#aur-lt', f).value, pw = U.qs('#aur-lp', f).value, btn = U.qs('button', f);
          btn.disabled = true;
          api('POST', '/api/login', { team: t, password: pw }, url0, null).then(function (j) {
            btn.disabled = false;
            if (!j.ok) { U.toast(j.err || 'That didn\'t work', 6000); return; }
            AU.conn = { mode: 'server', url: url0, token: j.token, me: j.me }; saveConn(); AU.err = '';
            if (j.me.t && !DP.state.team) { DP.state.team = j.me.t; U.store.set('team', j.me.t); }
            AU.v = null; AU.start(); location.hash = '#/auction-room';
          });
        } else if (f.id === 'aur-pwf') {
          api('POST', '/api/password', { old: U.qs('#aur-p0', f).value, password: U.qs('#aur-p1', f).value, others: U.qs('#aur-p2', f).checked }).then(function (j) { U.toast(j.ok ? 'Password changed' + (j.signedOut ? ', ' + j.signedOut + ' other device(s) signed out' : '') : j.err, 5000); if (j.ok) f.reset(); });
        } else if (f.id === 'aur-pf') {
          var P = AU.P || U.store.get(PK, null);
          if (P && !confirm('Start over? The practice auction you have now is thrown away.')) return;
          try { AU.practice(U.qs('#aur-pt', f).value, { all: U.qs('#aur-pall', f).checked }); location.hash = '#/auction-room'; } catch (er) { U.toast('Couldn\'t start it: ' + er.message, 6000); }
        } else if (f.id === 'aur-sf') {
          var s = setupFromForm(); if (!s) return;
          var u = cleanUrl(U.qs('#aur-surl', f).value), key = U.qs('#aur-skey', f).value.trim(), cp = U.qs('#aur-scp', f).value;
          if (!u || !key) { U.toast('Type the server address and the setup key'); return; }
          if (cp && cp.length < 8) { U.toast('The commissioner password is at least 8 characters'); return; }
          var body = { key: key, setup: s, commishPassword: cp || undefined }, tok = AU.conn && AU.conn.mode === 'server' && AU.conn.url === u ? AU.conn.token : null;
          var go = function () {
            api('POST', '/api/setup', body, u, tok).then(function (j) {
              if (j.http === 409 && /START OVER/.test(j.err || '')) {
                var typed = prompt('There\'s already an auction on this server. It will be kept in a backup, but everyone\'s sign-in ends and the new one starts from scratch. Type START OVER to replace it.');
                if (typed === 'START OVER') { body.confirm = 'START OVER'; go(); }
                return;
              }
              if (!j.ok) { U.toast(j.err || 'That didn\'t work', 6000); return; }
              AU.conn = { mode: 'server', url: u, token: j.token, me: j.me }; saveConn(); U.store.set('aur_url', u);
              AU.v = null; AU.start();
              passwordsModal(s, j, u);
            });
          };
          go();
        }
      });
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-si]'); if (!b) return;
        var k = b.dataset.si;
        if (k === 'out' || k === 'outall') {
          if (k === 'outall' && !confirm('Sign this team out on every device?')) return;
          api('POST', '/api/logout', { all: k === 'outall' }).then(function () { var u = AU.conn && AU.conn.url; stop(); AU.conn = null; saveConn(); AU.v = null; AU.live = 'off'; AU.err = ''; if (u) { url0 = u; } emit(); U.toast('Signed out'); });
        } else if (k === 'resume') { AU.conn = { mode: 'practice', me: { t: (AU.P || U.store.get(PK, {})).teams ? U.qs('#aur-pt', el).value : DP.state.team, c: true } }; var P0 = U.store.get(PK, null); if (P0 && !P0.teams.some(function (x) { return x.t === AU.conn.me.t; })) AU.conn.me.t = P0.teams[0].t; saveConn(); AU.v = null; AU.start(); location.hash = '#/auction-room'; }
        else if (k === 'setupfile') { var s = setupFromForm(); if (s) U.download('auction-setup.json', JSON.stringify(s, null, 1), 'application/json'); }
      });
    }
  };
  function passwordsModal(s, j, url) {
    var link = location.href.replace(/#.*$/, '') + '#/auction-setup?server=' + encodeURIComponent(url);
    var rows = s.teams.map(function (x) { return [x.name, j.passwords[x.t]]; });
    var text = 'Auction: ' + s.settings.name + '\nSign in: ' + link + '\n\n' + rows.map(function (r) { return r[0] + ': ' + r[1]; }).join('\n') + '\n\nCommissioner: ' + j.commishPassword + '\n';
    ui.modal('<h2>The auction is set up</h2><p>Send each manager their own password, privately. <b>This is the only time they\'re shown</b>; you can make a new one for any team later.</p><p class="small">Sign-in link for everyone: <code>' + esc(link) + '</code></p>' +
      '<div class="tbl-wrap"><table class="t"><tbody>' + rows.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td class="aur-pw">' + esc(r[1]) + '</td></tr>'; }).join('') + '<tr><td><b>Commissioner</b></td><td class="aur-pw">' + esc(j.commishPassword) + '</td></tr></tbody></table></div>' +
      '<p class="controls"><button class="btn primary" id="aur-pwcp">Copy all</button><button class="btn" id="aur-pwdl">⬇ Download</button><button class="btn ghost" onclick="DP.ui.closeModal()">Done</button></p><p class="small muted">The auction is not open yet: check the settings on the Commissioner page, then start it (or set a time for it to open on its own).</p>');
    U.qs('#aur-pwcp').addEventListener('click', function () { U.copy(text, 'Copied the passwords'); });
    U.qs('#aur-pwdl').addEventListener('click', function () { U.download('auction-passwords.txt', text, 'text/plain'); });
  }
})();
